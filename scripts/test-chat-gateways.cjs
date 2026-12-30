// SPDX-License-Identifier: GPL-3.0-only
// No network access. Exercise production request builders and readers with
// byte-fragmented SSE and complete JSON from deterministic local transports.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const esbuild=require('esbuild')
const root=path.resolve(__dirname,'..'),dir=path.resolve(process.argv[2])
fs.mkdirSync(dir,{recursive:true})
async function bundle(){
  const stubs={
    fileLog:'export const mainCount=()=>{},mainLog=()=>{}',
    apiSettingsStore:'export const loadApiSettings=()=>globalThis.qaSettings',
    llamaChat:'export const llamaDefaultModel=()=>"",prepareLlama=()=>{throw Error("no llama")}',
    localAgentChat:'export const runLocalAgent=()=>{throw Error("no live agent")}'
  }
  const outfile=path.join(dir,'api.cjs')
  await esbuild.build({stdin:{contents:"export * from './llmChatStream';export * from './llmChat'",resolveDir:path.join(root,'apps/desktop/src/main'),loader:'ts'},
    platform:'node',bundle:true,outfile,plugins:[{name:'fixtures',setup(build){
      build.onResolve({filter:/^\.\/(fileLog|apiSettingsStore|llamaChat|localAgentChat)$/},a=>({path:a.path.slice(2),namespace:'fixtures'}))
      build.onLoad({filter:/.*/,namespace:'fixtures'},a=>({contents:stubs[a.path]}))
    }}]})
  return require(outfile)
}
const providers={deepseek:'deepseek-flash',doubao:'ep-dialog',kimi:'kimi-k2.6',qwen:'qwen3.6-plus',glm:'glm-5',openai:'example',claude:'test-claude',gemini:'gemini-3-pro',mimo:'mimo-v2-pro',minimax:'minimax-m3',hunyuan:'hunyuan',grok:'grok'}
global.qaSettings={providers:Object.fromEntries(Object.entries(providers).map(([id,model])=>[id,{id,enabled:true,models:[],fields:{defaultModel:model,apiKey:'test',baseUrl:'https://invalid.invalid/v1',openaiBaseUrl:'https://invalid.invalid/v1'}}]))}
const tests={},tool=name=>({name,description:'编辑器工具',parameters:{type:'object',properties:{query:{type:'string'}}}})
const available=['search_tools','read_timeline','add_motion','place_asset'].map(tool)
const input=(providerId,more={})=>({providerId,streamId:Math.random().toString(36),modelId:providers[providerId],messages:[{role:'user',content:'时间线'}],tools:available,...more})
const call=(args='',name='read_timeline',id='ab',index=0)=>({id,index,function:{name,arguments:args}})
const packet=(tools,finish,more)=>({choices:[{delta:{tool_calls:tools,...more},finish_reason:finish}]})
const sse=(list)=>list.map(v=>'data: '+JSON.stringify(v)+'\r\n\r\n').join('')+'data: [DONE]\r\n\r\n'
function reply(content,kind='text/event-stream',status=200){
  const raw=Buffer.from(content)
  return new Response(new ReadableStream({start(controller){
    for(let i=0;i<raw.length;i+=7)controller.enqueue(raw.subarray(i,i+7))
    controller.close()
  }}),{headers:{'Content-Type':kind},status})
}
async function test(name,fn){
  try {const more=await fn();tests[name]={pass:true,...more}}
  catch(e){tests[name]={pass:false,error:e.message.slice(0,170)}}
}
async function main(){
  const llm=await bundle()
  async function request(data,provider='doubao',extra={}){
    const wire=[],events=[]
    global.fetch=async(_url,opts)=>{
      const body=JSON.parse(opts.body)
      wire.push(body)
      return typeof data==='function'?data(body,wire.length):Array.isArray(data)?reply(sse(data)):reply(JSON.stringify(data),'application/json')
    }
    const res=await llm.runAgentChatStream(input(provider,extra),evt=>events.push(evt))
    return {res,wire,events}
  }
  function verify(res,expected){
    assert.ok(res.ok,res.message)
    assert.deepEqual(res.toolCalls.map(t=>[t.name,JSON.parse(t.arguments)]),expected)
    assert.equal(new Set(res.toolCalls.map(t=>t.id)).size,expected.length)
  }
  const ok=[['read_timeline',{query:'图层'}]]
  for (const id of Object.keys(providers).filter(v=>!['gemini','claude'].includes(v))){
    await test(id+'-delta',async()=>{
      const {res,wire}=await request([packet([call('{"query":"')]),packet([call('图层"}','','')],'tool_calls')],id)
      verify(res,ok)
      assert.equal(wire[0].tools.length,4)
    })
    await test(id+'-json',async()=>{
      const {res}=await request({choices:[{message:{tool_calls:[call({query:'图层'})]},finish_reason:'tool_calls'}]},id)
      verify(res,ok)
    })
  }
  for (const [name,packets] of Object.entries({
    cumulative:[packet([call('{"que')]),packet([call('{"query":"图层"}')],'tool_calls')],
    snapshot:[packet([call('{"query":"图层"}')]),packet([call('{"query":"图层"}')],'tool_calls')],
    placeholder:[packet([call('{}')]),packet([call('{"query":"图层"}','','')],'tool_calls')],
    names:[packet([call('','read_')]),packet([call('{"query":"图层"}','timeline','')],'tool_calls')],
    legacy:[packet(undefined,'function_call',{function_call:{name:'read_timeline',arguments:'{"query":"图层"}'}})],
    deferred:[packet([call('{"query":"图层"}','','')]),packet([call('')],'tool_calls')]
  }))await test(name,async()=>verify((await request(packets)).res,ok))
  for(const [name,indexA,indexB] of [['parallel',0,1],['string-index','0','1'],['ids-only',null,null]]){
    await test(name,async()=>{
      const a=call('{"query":"','read_timeline','ab',indexA),b=call('{"query":"','search_tools','cd',indexB)
      const {res}=await request([packet([a]),packet([b]),packet([call('图层"}','','ab',indexA)]),packet([call('素材"}','','cd',indexB)],'tool_calls')],'glm')
      verify(res,[...ok,['search_tools',{query:'素材'}]])
    })
  }
  await test('claude-input',async()=>{
    const {res}=await request([{type:'content_block_start',index:0,content_block:{type:'tool_use',id:'aa',name:'read_timeline',input:{query:'图层'}}},{type:'message_delta',delta:{stop_reason:'tool_use'}}],'claude')
    verify(res,ok)
  })
  await test('claude-json',async()=>{
    const {res}=await request({type:'message',stop_reason:'tool_use',content:[{type:'tool_use',name:'read_timeline',id:'aa',input:{query:'图层'}}]},'claude')
    verify(res,ok)
  })
  await test('gemini-parallel',async()=>{
    const parts=[{functionCall:{name:'read_timeline',id:'T1',args:{query:'图层'}},thoughtSignature:'test-sig'},{functionCall:{name:'search_tools',id:'T2',args:{query:'图片'}}}]
    const {res}=await request([{candidates:[{content:{parts},finishReason:'STOP'}]}],'gemini')
    verify(res,[...ok,['search_tools',{query:'图片'}]])
    const back=llm.geminiContents([{role:'assistant',content:'',toolCalls:res.toolCalls},...res.toolCalls.map(t=>({role:'tool',toolCallId:t.id,name:t.name,content:'ok'}))]).contents
    assert.equal(back[0].parts[0].thoughtSignature,'test-sig')
    assert.equal(back[0].parts[0].functionCall.id,'T1')
    assert.equal(back[1].parts.length,2)
    assert.equal(back[1].parts[1].functionResponse.id,'T2')
  })
  await test('optional-fields',async()=>{
    const {res,wire}=await request(body=>body.stream_options?reply('{"error":{"message":"unsupported parameter: stream_options"}}','application/json',400):reply(sse([packet([call({query:'图层'})],'tool_calls')])),'doubao')
    verify(res,ok)
    assert.equal(wire.length,2)
    assert.ok(wire[1].tools.length)
  })
  await test('no-stream',async()=>{
    const {res,wire}=await request(body=>body.stream?reply('{"error":{"message":"streaming not supported with tools"}}','application/json',400):reply(JSON.stringify({choices:[{message:{tool_calls:[call({query:'图层'})]},finish_reason:'tool_calls'}]}),'application/json'),'glm')
    verify(res,ok)
    assert.equal(wire.length,2)
  })
  for(const code of [401,403,429]){
    await test('no-immediate-retry-'+code,async()=>{
      const {res,wire}=await request(()=>reply('{"error":{"message":"account unavailable"}}','application/json',code))
      assert.equal(res.ok,false)
      assert.equal(wire.length,1)
    })
  }
  for(const id of ['kimi','deepseek','doubao','qwen','glm','openai']){
    await test('limit-'+id,async()=>{
      const tools=[...available,...Array.from({length:196},(_,i)=>tool('tool_'+i))]
      const {res,wire}=await request([packet([],'stop',{content:'测试通过'})],id,{tools,
        messages:[{role:'system',content:tools.map(v=>v.name).join(' ')},{role:'tool',toolCallId:'found',content:'{"name":"tool_190"}'},{role:'user',content:'请用 tool_195'}]})
      assert.equal(res.ok,true)
      const names=wire[0].tools.map(d=>d.function.name)
      assert.ok(names.length<=128&&names.includes('search_tools')&&names.includes('tool_190')&&names.includes('tool_195'))
    })
  }
  await test('stop-before-settings',async()=>{
    const v=input('kimi')
    let hits=0
    global.fetch=async()=>{hits++;return reply('test')}
    const pending=llm.runAgentChatStream(v,()=>{})
    assert.ok(llm.abortAgentStream(v.streamId))
    assert.ok((await pending).aborted)
    assert.equal(hits,0)
  })
  const failed=Object.keys(tests).filter(v=>!tests[v].pass)
  const report={total:Object.keys(tests).length,failed,tests}
  fs.writeFileSync(path.join(dir,'tests.json'),JSON.stringify(report,null,2))
  console.log(report.total,JSON.stringify(failed))
  if(failed.length)process.exitCode=1
}
main().catch(err=>{console.error(err);process.exitCode=1})
