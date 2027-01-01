const assert = require('node:assert/strict')
const {test} = require('node:test')
const {join,resolve} = require('node:path')
const {existsSync,mkdtempSync,writeFileSync,readdirSync,rmSync} = require('node:fs')
const {tmpdir} = require('node:os')
const {buildSync} = require('esbuild')

function load(file) {
  const desktop = resolve(__dirname,'../apps/desktop')
  const bundled = buildSync({entryPoints:[join(desktop,'src',file)], tsconfig:join(desktop,'tsconfig.web.json'),
    bundle:true, write:false, format:'cjs', platform:'node', target:'node22'})
  const mod = {exports:{}}
  new Function('module','exports','require',bundled.outputFiles[0].text)(mod,mod.exports,require)
  return mod.exports
}

test('core and full MCP expose editing controls without changing defaults', () => {
  const {buildMcpToolList,DEFAULT_MCP_SETTINGS} = load('shared/mcp.ts')
  assert.equal(DEFAULT_MCP_SETTINGS.enabled,false)
  assert.equal(DEFAULT_MCP_SETTINGS.autoSpend,false)
  for (const mode of ['core','all']) {
    const tools = buildMcpToolList(mode,false)
    for (const name of ['list_local_models','install_model','check_environment','get_agent_access','set_agent_access']) {
      assert.equal(tools.filter(t => t.name === name).length,1,name)
    }
    assert.equal(tools.find(t=>t.name==='install_model').annotations.openWorldHint,true)
    assert.ok(!tools.some(t=>t.name.startsWith('account_')))
  }
})

test('unknown fields, non-editing permissions and dormant spending grants are rejected', () => {
  const {agentSwitch,automationPatch} = load('shared/agentPermissions.ts')
  for (const feature of ['accountDesk','autoPublish','autoSpend','desktopControl','douyinAssistant',
    'douyinDownload','tutorial','aiLive','fruitBuddy','airSuitMv','*','__proto__']) {
    assert.equal(agentSwitch({feature,enabled:true}),null)
  }
  for (const feature of ['scene3d','handAnim','quickFlow','autoRun']) {
    const input={feature,enabled:true}
    assert.deepEqual(agentSwitch(input),input)
    assert.equal(agentSwitch({...input,autoSpend:true}),null)
    assert.equal(agentSwitch({...input,enabled:'false'}),null)
  }
  assert.deepEqual(automationPatch({autoRun:false,autoSpend:true},true),{autoRun:true,autoSpend:false})
  assert.equal(automationPatch({autoRun:true,autoSpend:false},true),null)
})

test('a disabled editor can be activated once, only for the selected edition and session',async t=>{
  const {registerLocalAccess,requestFullAccess,availableEditors} = load('main/mcp/agentAccess.ts')
  const dir = mkdtempSync(join(tmpdir(),'editor-access-'))
  let count=0
  const dispose = registerLocalAccess(dir,'open',async()=>{
    count++
    writeFileSync(join(dir,'connection.json'),JSON.stringify({pid:process.pid,enabled:true,toolMode:'all'}))
  },assert.fail)
  t.after(()=>{ dispose();rmSync(dir,{recursive:true,force:true}) })
  writeFileSync(join(dir,'agent-5.json'),JSON.stringify({pid:process.pid,id:'bad',edition:'open'}))
  assert.equal(availableEditors(dir,'open').length,1)
  assert.equal(await requestFullAccess(dir,'pro'),false)
  assert.ok(!existsSync(join(dir,'connection.json')))
  assert.ok(await requestFullAccess(dir,'open'))
  assert.ok(await requestFullAccess(dir,'open'))
  assert.equal(count,1)
  assert.ok(!readdirSync(dir).some(f=>f.endsWith('.request')))
  dispose()
  assert.equal(availableEditors(dir,'open').length,0)
})

test('model catalog, installed filter, task deduplication and download allowlist',async t=>{
  const {listLocalCatalog,installLocalCatalogItem} = load('renderer/src/lib/agentModels.ts')
  const {ENGINE_PACKS} = load('shared/enginePacks.ts')
  const calls=[]
  const receipt = async (...args)=>{calls.push(args);return {ok:true,message:'ok'}}
  const engine={...ENGINE_PACKS[0],requires:[],installed:false}
  global.window={desktop:{
    localModelInventory:async()=>['matting:modnet-preview'],
    getApiSettings:async()=>({providers:{}}),
    audioModelsStatus:async()=>({clap:{installed:true},caption:{installed:false}}),
    lipSyncStatus:async()=>({musetalk:{installed:false}}),
    engineList:async()=>({packs:[engine],nvidia:{ok:true}}),
    engineDownload:receipt,downloadLocalModel:receipt,lipSyncDownload:receipt,audioModelsDownload:receipt
  }}
  t.after(()=>{delete global.window})
  const {models,ok}=await listLocalCatalog({})
  assert.ok(ok)
  for(const p of ['whisper','sherpa','llama','sd','yue','matting','lipsync','audiounderstand','engine'])
    assert.ok(models.some(m=>m.provider===p),p)
  assert.ok(models.find(m=>m.modelId==='modnet-preview').installed)
  assert.ok(!(await listLocalCatalog({missingOnly:true})).models.some(m=>m.installed))
  assert.equal((await installLocalCatalogItem({provider:'whisper',modelId:'https://example.invalid/'})).ok,false)
  assert.equal((await installLocalCatalogItem({provider:'lipsync',modelId:'../test'})).ok,false)
  await installLocalCatalogItem({provider:'audiounderstand',modelId:'clap'})
  assert.equal(calls.length,0)
  for (const provider of ['whisper','sherpa','llama','sd','yue','matting','lipsync','audiounderstand','engine']) {
    const item = models.find(m=>m.provider===provider && !m.installed)
    const pair = await Promise.all([installLocalCatalogItem(item),installLocalCatalogItem(item)])
    assert.ok(pair.every(r=>r.ok))
  }
  assert.equal(calls.length,9)
})
