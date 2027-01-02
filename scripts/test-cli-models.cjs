// Local-only tests. No credentials, third party config, remote prompts or billed generations.
const {test,after}=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path'),os=require('node:os')
const temp=fs.mkdtempSync(path.join(os.tmpdir(),'cli-model-test-'))
after(()=>fs.rmSync(temp,{recursive:true,force:true,maxRetries:3}))
const load=name=>{
  const outfile=path.join(temp,path.basename(name)+'.cjs')
  require('esbuild').buildSync({entryPoints:[path.join(__dirname,'../apps/desktop/src',name+'.ts')],platform:'node',bundle:true,outfile})
  return require(outfile)
}
const {agentProvider,agentSelection,isAgentProvider}=load('shared/localAgents')
const {codexModels,queryAgentModels}=load('main/localAgentModels')
const {acpSession}=load('main/localAgentAcp')
const {prepareTurn,runProcessTurn}=load('main/localAgentProcess')
const fixture=path.join(temp,'mock CLI.cjs')
fs.writeFileSync(fixture,[
  "const argv = process.argv.slice(2)",
  "const output = value => console.log(JSON.stringify(value))",
  "if (argv[0] === 'debug') {",
  "  require('node:assert/strict').deepEqual(argv,['debug','models','--bundled'])",
  "  output({models:[{slug:'test-one',display_name:'Demo',visibility:'list'}]})",
  "} else {",
  "  const user = require('node:fs').readFileSync(0,'utf8')",
  "  const value = JSON.stringify({argv, received:user.includes('UNIQUE_PROMPT')})",
  "  if (argv[0] === 'exec') output({type:'item.completed',item:{type:'agent_message',text:value}})",
  "  else output({type:'result',subtype:'success',result:value})",
  "}"
].join('\n'))
const agent=protocol=>({id:'local-123',name:'Test',command:process.execPath,argv:[fixture],available:true,protocol})
const prompt={text:'UNIQUE_PROMPT',images:[]}
test('CLI identity, model, legacy selection and API remain distinct',()=>{
  assert.deepEqual(agentSelection('agent-cli','local-123'),{id:'local-123',model:''})
  assert.deepEqual(agentSelection(agentProvider('local-123'),'vendor/demo:1'),{id:'local-123',model:'vendor/demo:1'})
  assert.equal(isAgentProvider('qwen'),false)
  assert.equal(isAgentProvider('agent-client'),false)
  assert.deepEqual(agentSelection('qwen','qwen-chat'),{id:'',model:''})
})
test('local catalog has only public models and never sends a prompt',async()=>{
  assert.deepEqual((await queryAgentModels(agent('codex'))).items,[{id:'test-one',name:'Demo'}])
  const list=codexModels(JSON.stringify({models:[{slug:'hidden',visibility:'hide'},{slug:'shown'},{slug:'shown'},{slug:'--bad'}]}))
  assert.deepEqual(list.items.map(x=>x.id),['shown'])
  assert.ok((await queryAgentModels(agent('claude'))).items.some(m=>m.id==='sonnet'))
  assert.equal((await queryAgentModels(agent('stdin'))).items.length,0)
})
for(const protocol of ['codex','claude']) for(const model of ['','provider/foo:2.0','demo-v2[1m]']) {
  test(protocol+' transmits the selected model as exactly one argument: '+(model||'default'),async()=>{
    const dir=fs.mkdtempSync(path.join(temp,'turn-'))
    const {argv,received}=JSON.parse(await runProcessTurn(agent(protocol),dir,AbortSignal.timeout(10000),prompt,{model}))
    assert.ok(received)
    assert.equal(argv.includes('UNIQUE_PROMPT'),false)
    assert.equal(argv.filter(x=>x==='--model').length,model?1:0)
    if (model) assert.equal(argv[argv.indexOf('--model')+1],model)
    if(protocol==='codex') {
      assert.equal(argv.at(-1),'-')
      assert.equal(argv[argv.indexOf('--sandbox')+1],'read-only')
    }else assert.ok(argv.includes('--strict-mcp-config'))
  })
}
test('reject unsupported protocols and invalid model names',async()=>{
  await assert.rejects(prepareTurn(agent('stdin'),temp,prompt,'unknown'))
  for(const value of ['--flag','', 'ok\nbad', 'a'.repeat(201), ['not a string']].filter(v=>v!==''))
    await assert.rejects(prepareTurn(agent('codex'),temp,prompt,value))
})
const labels=[{value:'lite',name:'Lite'},{value:'advanced',name:'Advanced'}]
const choices=(currentValue='lite')=>[{id:'mode',category:'mode',options:labels},
  {id:'engine',category:'model',type:'select',currentValue,options:[{group:'core',name:'Core',options:labels}]}]
function flow(opts,session={configOptions:choices()}){
  let result,error
  const sent=[]
  const client=acpSession({send:m=>sent.push(m),done:s=>{result=s},fail:e=>{error=e}},temp,opts.listModels?undefined:prompt,opts)
  const reply=(id,value)=>client.accept(JSON.stringify({jsonrpc:'2.0',id,result:value}))
  client.start()
  reply(1,{protocolVersion:1})
  reply(2,{sessionId:'test-session',...session})
  return {sent,reply,client,get result(){return result},get error(){return error}}
}
test('model discovery never sends session/prompt or selects mode',()=>{
  const f=flow({listModels:true})
  assert.deepEqual(f.sent.map(x=>x.method),['initialize','session/new'])
  assert.deepEqual(JSON.parse(f.result).items.map(m=>m.id),['lite','advanced'])
})
test('ACP waits for model selection to be acknowledged before sending',()=>{
  const f=flow({model:'advanced'})
  assert.equal(f.sent.at(-1).method,'session/set_config_option')
  assert.deepEqual(f.sent.at(-1).params,{sessionId:'test-session',configId:'engine',value:'advanced'})
  f.reply(4,{configOptions:choices('advanced')})
  assert.equal(f.sent.at(-1).method,'session/prompt')
  assert.equal(f.sent.at(-1).params.prompt[0].text,prompt.text)
  f.reply(3,{stopReason:'end_turn'})
  assert.equal(f.result,'')
})
test('ACP supports older session models, unchanged and default models',()=>{
  const f=flow({model:'advanced'},{models:{currentModelId:'lite',availableModels:[{modelId:'advanced',name:'Advanced'}]}})
  assert.equal(f.sent.at(-1).method,'session/set_model')
  assert.equal(f.sent.at(-1).params.modelId,'advanced')
  f.reply(4,{})
  assert.equal(f.sent.at(-1).method,'session/prompt')
  for (const model of ['','lite'])assert.equal(flow({model}).sent[2].method,'session/prompt')
})
test('stale or refused selection never falls back to a different model',()=>{
  const wrong=flow({model:'advanced'})
  wrong.reply(4,{configOptions:choices('lite')})
  for (const f of [wrong,flow({model:'removed'}),flow({model:'advanced'},{})]) {
    assert.ok(f.error)
    assert.equal(f.sent.some(t=>t.method==='session/prompt'),false)
  }
})
