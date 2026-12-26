// node --test scripts/test-manual-upload.mjs。使用隔离文件夹和离线测试适配器，绝不打开平台。
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { basename, join, resolve } from 'node:path'
import { EventEmitter } from 'node:events'
import { build, transformSync } from 'esbuild'

const root = resolve('apps/desktop/src')
const work = resolve(process.env.DEVJOB || './临时文件/手动发布回归')
mkdirSync(work, { recursive: true })
const dir = mkdtempSync(join(work, 'manual-'))
process.on('exit', () => rmSync(dir, { recursive: true, force: true }))
const require = createRequire(import.meta.url)
const ffmpeg = process.env.KB_TEST_FFMPEG || 'ffmpeg'
const media = spawnSync(ffmpeg, ['-version'], { windowsHide: true }).status === 0
const editor = new EventEmitter()
const filename = join(dir, 'bundle.cjs')
const stubs = {
  electron: 'export const dialog={}',
  './paths': "export const registerMediaFiles=()=>{}; export function tempWorkDir(_,id){const folder=require('node:path').join(globalThis.tmpUploadDir,id);require('node:fs').mkdirSync(folder);return folder}",
  './ffmpeg': "export const runFfmpeg=async args=>require('node:child_process').execFileSync(globalThis.testFfmpeg,args,{stdio:'ignore',windowsHide:true})",
  './fileLog': 'export const mainError=()=>{}, mainCount=()=>{}, mainLog=()=>{}',
  './experimental': "export const isExperimentalOn=id=>id==='accountDesk'&&globalThis.deskOn===true",
  './coverAuto': 'export const exportAutoCoverSidecars=async()=>""'
}
await build({
  stdin: { resolveDir: root, contents: [
    "export * from './shared/manualUpload'",
    "export * from './shared/publishText'",
    "export * from './shared/experimentalFlags'",
    "export { buildMcpToolList, isMcpCallable, setMcpAccountTools, toMcpCallToolResult, mcpInstructions, mcpExtraToolsVersion } from './shared/mcp'",
    "export { rememberExportOutput, writeCoverOutput } from './main/coverFiles'",
    "export { bindExportEditor, prepareManualUpload } from './main/exportMaterials'",
    "export { copyForTimeline, readPublishCopies, prepareHandoff } from './renderer/src/lib/manualUpload'",
    "export { ManualUploadReply } from './renderer/src/components/ManualUploadReply'",
    "export { renderToStaticMarkup } from 'react-dom/server'",
    "export { EXPORT_VIEW_HTML } from './main/mcp/mcpAppsViews'"
  ].join('\n') },
  outfile: filename, bundle: true, platform: 'node', format: 'cjs', target: 'node22', jsx: 'automatic',
  alias: { '@kb/project-schema': resolve('packages/project-schema/src/index.ts') },
  plugins: [{ name: 'offline', setup(b) {
    b.onResolve({ filter: /.*/ }, a => {
      if (Object.hasOwn(stubs,a.path) && ['coverFiles.ts','exportMaterials.ts','manualUpload.ts'].includes(basename(a.importer)))
        return { path: a.path, namespace: 'fake' }
    })
    b.onLoad({ filter: /.*/, namespace: 'fake' }, a => ({contents:stubs[a.path]}))
  } }]
})
const api = require(filename)
globalThis.tmpUploadDir = dir
globalThis.testFfmpeg = ffmpeg
api.bindExportEditor(editor)
let received = 0
globalThis.window = {desktop:{
  prepareManualUpload: request => api.prepareManualUpload(editor,request),
  accountDesk: { exports: async () => { received++;return { videoIds:['only-when-enabled'] } } }
}}
const project = {
  name:'示例',assets:[{id:'t1',kind:'subtitle',name:'滑板为什么比人先飞？'},{id:'t2',kind:'subtitle',name:'隐藏字幕'}],
  timelines:[
    {id:'a',name:'谁把我滑板剪没了？',tracks:[{id:'a1'},{id:'hide',fxHidden:true}],
      clips:[{startFrame:0,assetId:'t2',trackId:'hide'},{startFrame:3,assetId:'t1',trackId:'a1'}]},
    {id:'b',name:'下一帧',clips:[],tracks:[]}
  ]
}
function fakeVideo(stem){
  const path=join(dir,stem+'.mp4')
  writeFileSync(path,stem)
  api.rememberExportOutput(path)
  return path
}
const doc = (videoPath,cover='existing')=>({videoPath,cover,title:'提前六帧会发生什么？', description:'今天，滑板先起飞。\n#剪辑高手9527'})
const asStep = (manualUpload,extra={}) => ({role:'tool',name:'export_video',
  content:JSON.stringify({ok:true,outputs:manualUpload.map(r=>r.videoPath),manualUpload,...extra})})
test('关闭账号管理时，指定任意已导出目录的成片与两张真实封面均可复制', async()=>{
  const path = fakeVideo('我的 成片 (2)')
  const existing = path.replace('.mp4','-3x4.png')
  writeFileSync(existing,'保留已有图片')
  const covers=[]
  for(const ratio of ['3:4','4:3']){
    const saved=await api.writeCoverOutput({target:{kind:'sidecar',videoPath:path,ratio},format:'png',dataBase64:'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/a6cAAAAASUVORK5CYII='})
    assert(saved.ok)
    covers.push(saved.path)
  }
  assert.notEqual(existing,covers[0])
  assert.equal(readFileSync(existing,'utf8'),'保留已有图片')
  const copy=doc(path)
  const drafts=api.readPublishCopies({publishTitle:copy.title,publishDescription:copy.description},['a'])
  const handoff=await api.prepareHandoff(project,['a'],[path],drafts,false)
  assert.equal(received,0)
  assert(!('accountDesk'in handoff))
  const [record]=handoff.manualUpload
  assert.deepEqual(record.covers.map(c=>c.path),covers)
  assert.equal(record.videoPath,path)
  assert.equal(JSON.parse(readFileSync(record.copyPath,'utf8')).description,copy.description)
  const fields=api.uploadFields(record)
  assert.deepEqual(fields.map(v=>v.value),[copy.title,copy.description,...covers,path])
  const step=asStep([record])
  const materials=api.uploadsFromSteps([step,step])
  assert.equal(materials.length,1)
  const reply=api.appendManualUploads('已完成剪辑',materials)
  assert.equal(api.appendManualUploads(reply,materials),reply)
  const mc=api.toMcpCallToolResult({content:step.content},'export_video')
  assert.equal(JSON.parse(mc.content[0].text).outputs[0],path)
  for(const {value} of fields)assert(mc.content[1].text.includes('\n'+value))
  assert(!mc.content[1].text.includes('file:///'))
  const clicked=[]
  const card=api.ManualUploadReply({text:reply,items:materials,copy:async value=>clicked.push(value)})
  const traverse=v=>{if(Array.isArray(v))v.forEach(traverse);else if(v?.type==='button')v.props.onClick();else if(v?.props)traverse(v.props.children)}
  traverse(card)
  assert.deepEqual(clicked,fields.map(v=>v.value))
  const rendered=api.renderToStaticMarkup(card)
  assert.equal((rendered.match(/手动发布资料<\/strong>/g)||[]).length,1)
  assert(rendered.includes('视频地址'))
  assert(rendered.includes('我的 成片 (2)'))
  assert(api.EXPORT_VIEW_HTML.includes('navigator.clipboard.writeText(value)'))
  assert.doesNotThrow(() => new Function(api.EXPORT_VIEW_HTML.match(/<script>([\s\S]+?)<\/script>/)[1]))
})
test('批量逐条配标题和简介，保留真实顺序，取消和失败不制造文件地址',async()=>{
  const drafts=api.readPublishCopies({publishCopies:[
    {timelineId:'b',title:'第二个标题',description:'第二条文案'},
    {timelineId:'a',title:'第一个标题',description:'第一条文案'}]},['a','b'])
  const paths=[fakeVideo('版本 a'),fakeVideo('版本 b')]
  const {manualUpload}=await api.prepareHandoff(project,['a','b'],paths,drafts,true)
  assert.deepEqual(manualUpload.map(r=>r.title),['第一个标题','第二个标题'])
  assert(manualUpload.every(r=>!r.covers.length&&r.coverNote.includes('跳过')))
  assert.deepEqual(api.uploadsFromSteps([asStep(manualUpload,{ok:false})]),[])
  assert.deepEqual(api.uploadsFromSteps([asStep(manualUpload,{ok:false,canceled:true,outputs:[]})]),[])
  assert.deepEqual(api.uploadsFromSteps([asStep(manualUpload,{ok:false,canceled:true,outputs:[paths[1]]})]).map(r=>r.videoPath),[paths[1]])
  assert.throws(()=>api.readPublishCopies({publishTitle:'标题'},['a','b']))
  assert.throws(()=>api.readPublishCopies({publishCopies:[{timelineId:'c',title:'标题',description:'文案'}]},['a','b']))
  assert.equal(api.copyForTimeline(project,'a').description,'滑板为什么比人先飞？')
  assert.equal(api.copyForTimeline(project,'b').title,'下一帧')
  assert.equal(received,0)
})
test('拒绝不是当前编辑器完成的文件，重导不沿用旧图，不覆盖其他同名文案',async()=>{
  const path=fakeVideo('同名')
  const absent=join(dir,'未授权.mp4')
  writeFileSync(absent,'其他视频')
  await assert.rejects(api.prepareManualUpload(editor,doc(absent)))
  await assert.rejects(api.prepareManualUpload({},doc(path)))
  const sidecar=path.replace('.mp4','.publish.json')
  writeFileSync(sidecar,'{}')
  const result=await api.prepareManualUpload(editor,doc(path))
  assert(result.warning)
  assert.equal(readFileSync(sidecar,'utf8'),'{}')
  await api.writeCoverOutput({target:{kind:'sidecar',videoPath:path,ratio:'3:4'},format:'jpg',dataBase64:'eA=='})
  writeFileSync(path,'更换成另一个文件')
  await assert.rejects(api.prepareManualUpload(editor,doc(path)))
  api.rememberExportOutput(path)
  assert(!(await api.prepareManualUpload(editor,doc(path))).covers.length)
})
test('用 FFmpeg 实际视频生成可供手动上传的 JPG 备用封面',{skip:!media},async()=>{
  const path=join(dir,'帧封面.mp4')
  assert.equal(spawnSync(ffmpeg,['-v','error','-f','lavfi','-i','testsrc2=size=320x240:duration=0.5:rate=24','-c:v','mpeg4',path],{windowsHide:true}).status,0)
  api.rememberExportOutput(path)
  const result=await api.prepareManualUpload(editor,doc(path,'frameIfMissing'))
  assert(result.covers[0]?.frame,result.coverNote)
  assert(existsSync(result.covers[0].path))
  assert.equal(readFileSync(result.covers[0].path).readUInt16BE(0),0xffd8)
})
test('MCP 暴露与关闭，只有明确启用才会在本地收录',async()=>{
  const items=()=>api.buildMcpToolList('all').filter(t=>t.name.startsWith('account_'))
  assert.equal(items().length,0);assert(!api.isMcpCallable('account_publish'))
  const version=api.mcpExtraToolsVersion()
  api.setMcpAccountTools(true)
  assert(api.mcpExtraToolsVersion()>version);assert.equal(items().length,3)
  api.setMcpAccountTools(false)
  assert(!api.isMcpCallable('account_request_review'))
  assert(api.mcpInstructions().includes('手动上传'))
  globalThis.deskOn=true
  const data=await api.prepareHandoff(project,['b'],[fakeVideo('明确开启')],new Map(),true)
  assert(data.accountDesk);assert.equal(received,1)
  globalThis.deskOn=false
  await api.prepareHandoff(project,['b'],[fakeVideo('再次关闭')],new Map(),true)
  assert.equal(received,1)
})

/** 直接运行主进程的 IPC 处理器和定时器。测试环境没有账号、浏览器或系统计时器。 */
function isolatedModule(path, imports, globals = {}) {
  const { code } = transformSync(readFileSync(join(root, path), 'utf8'), {
    loader: 'ts', format: 'cjs', target: 'node22'
  })
  const entry = { exports: {} }
  const load = id => {
    if (Object.hasOwn(imports, id)) return imports[id]
    if (id.startsWith('node:')) return require(id)
    return {}
  }
  new Function('module', 'exports', 'require', ...Object.keys(globals), code)(
    entry, entry.exports, load, ...Object.values(globals)
  )
  return entry.exports
}

test('开发版、正式版均默认关闭，旧版已开的设置不恢复权限，用户可以重新选择', () => {
  const settings = { experimental: {} }
  const useSettings = Object.assign(fn => fn(settings), { getState: () => settings })
  const exp = isolatedModule('renderer/src/lib/experimental.ts', { '../store/settingsStore': { useSettings } })
  for (const packaged of [true, false]) {
    window.desktop.isPackaged = packaged
    for (const id of ['accountDesk', 'autoPublish']) {
      assert.equal(exp.isExperimentalOn(id), false)
      assert.equal(exp.useExperimental(id), false)
      settings.experimental[id] = true
      assert.equal(exp.isExperimentalOn(id), true)
      delete settings.experimental[id]
    }
  }
  const old = { accountDesk:true, autoPublish:true, scene3d:true, blockLive:false }
  assert.deepEqual(api.readExperimentalFlags(old), { scene3d:true, aiLive:false })
  assert.deepEqual(api.readExperimentalFlags({ ...old, manualUploadVersion:1 }), {
    accountDesk:true, autoPublish:true, scene3d:true, aiLive:false
  })
  assert.deepEqual(api.readExperimentalFlags(null), {})
})

test('关闭账号管理后，旧客户端的收片、查询、发布请求在读台账前被拒绝', async () => {
  const handlers = new Map()
  let books = 0
  const desk = isolatedModule('main/accountDesk/ipc.ts', {
    electron: { ipcMain: { handle: (name, fn) => handlers.set(name, fn) }, app: { isPackaged: true } },
    './book': { AccountBook: class { constructor() { books++ } } },
    '../paths': { userDataRoot: () => dir },
    '../../shared/mcp': { setMcpAccountTools: api.setMcpAccountTools }
  })
  const host = new EventEmitter()
  desk.attachDeskEditor(host)
  desk.registerAccountDesk()
  const call = (method, arg, sender=host) => handlers.get('accountDesk:'+method)({ sender }, arg)
  assert.throws(() => call('enable', true, {}))
  const verify = async () => {
    assert.throws(() => call('exports', []), /账号管理/)
    assert.throws(() => call('open'), /账号管理/)
    for (const type of ['list','review','publish']) {
      await assert.rejects(call('agent', { type }), /账号管理/)
    }
    assert.equal(books, 0)
    assert(!api.isMcpCallable('account_publish'))
  }
  await verify()
  call('enable', true)
  assert(api.isMcpCallable('account_publish'))
  call('enable', false)
  await verify()
  call('enable', true)
  host.emit('destroyed')
  await verify()
})

test('自动发布关闭后，启动延时、旧定时器、立即唤醒及旧 IPC 均不读取或运行队列', () => {
  const handlers = new Map()
  const timers = []
  const timer = fn => timers.push(fn)
  let reads = 0
  const store = { allJobs: () => { reads++; return [] } }
  const runner = isolatedModule('main/autoPublish/runner.ts', { './store':store }, {
    setTimeout:timer, setInterval:timer, clearInterval:()=>{}
  })
  const ipc = isolatedModule('main/autoPublish/ipc.ts', {
    './runner': runner,
    '../../shared/autoPublish': { PUBLISH_PLATFORMS: [] },
    '../fileLog': { mainLog:()=>{} },
    './store': store,
    './windows': { closeAllPublishWindows:()=>{} },
    '../douyinCli/ipc': { registerDouyinCliIpc:()=>{} },
    '../ipcLog': { handleLogged:(name,fn)=>handlers.set(name,fn) }
  })
  const host = new EventEmitter()
  ipc.attachPublishEditor(host)
  ipc.registerAutoPublishIpc()
  const call = (method, arg, sender=host) => handlers.get('autoPublish:'+method)({ sender }, arg)
  assert.throws(()=>call('enable',true,{}))
  runner.kickScheduler()
  assert.equal(timers.length,0)
  for (const method of ['save','saveCourses','retry','open','login','douyinAct','state']) {
    assert.throws(()=>call(method), /未开启/)
  }
  call('enable', true)
  runner.kickScheduler()
  assert.equal(timers.length,3)
  call('enable', false)
  timers.forEach(fn=>fn())
  assert.equal(reads,0)
  call('enable', true)
  timers.at(-1)()
  assert(reads>0)
  const previous = reads
  host.emit('destroyed')
  timers.forEach(fn=>fn())
  assert.equal(reads,previous)
})

test('发布字段去掉来源网址、下载链接和素材本机路径，保留署名、许可、数字和话题', () => {
  const clean = api.cleanPublishText
  const before = '地球贴图由 Solar System Scope 提供 https://www.example.org/textures/ ，按 CC BY 4.0 重新打光并合成动画 https://example.org/licenses/by/4.0/ 。月面来自 [NASA SVS](https://example.gov/svs/cgi-moon-kit/) #剪辑高手9527'
  const after = '地球贴图由 Solar System Scope 提供，按 CC BY 4.0 重新打光并合成动画。月面来自 NASA SVS #剪辑高手9527'
  assert.equal(clean(before), after)
  assert.equal(clean(after), after)
  for (const line of [
    '素材来源：https://example.org/s/123.mp4?type=direct',
    '图片来源：www.example.org/scene.jpg',
    '资料出处：example.gov/film?mode=hd',
    '[贴图来源](https://example.org/v_(1).png)',
    '授权链接：<https://example.org/by/4.0/>',
    '来源：D:\\本地素材\\镜头 1.png',
    '下载地址：file:///media/movie.mp4'
  ]) assert.equal(clean(line), '', line)
  const natural = '3:4 还是 4:3？CC BY 4.0，版本 2.3.1，#剪辑 #MCP'
  assert.equal(clean(natural), natural)
  assert.equal(clean('月面 [NASA](https://example.gov/abc)（网址：https://example.gov/a.jpg）'), '月面 NASA')
  assert.equal(clean('镜头 https://example.org/a.jpg#剪辑高手9527'), '镜头 #剪辑高手9527')
})

test('单条和批量文案、字幕兜底、同名资料与 MCP 两个文本块都不展示来源网址', async () => {
  const link = 'https://example.org/source'
  const title = '这单有点远'
  const raw = { title: title+' '+link, description:'[NASA SVS]('+link+') 重新合成。\n#剪辑' }
  const drafts=api.readPublishCopies({publishTitle:raw.title,publishDescription:raw.description},['a'])
  assert.equal(drafts.get('a').title,title)
  const copies=api.readPublishCopies({publishCopies:[
    { timelineId:'b',title:'配乐',description:'来源：'+link },
    { timelineId:'a',...raw }
  ]},['a','b'])
  assert.equal(copies.get('a').description,'NASA SVS 重新合成。\n#剪辑')
  assert.equal(api.copyForTimeline(project,'b',copies.get('b')).description,'《下一帧》')
  const named = structuredClone(project)
  named.timelines[0].name += ' '+link
  named.assets[0].name += ' '+link
  assert(!JSON.stringify(api.copyForTimeline(named,'a')).includes('example.org'))
  const path = fakeVideo('本地 完整路径')
  const {manualUpload}=await api.prepareHandoff(project,['a'],[path],drafts,true)
  const item=manualUpload[0]
  assert.equal(item.videoPath,path)
  assert.equal(JSON.parse(readFileSync(item.copyPath,'utf8')).description,copies.get('a').description)
  const {content}=api.toMcpCallToolResult({content:asStep(manualUpload).content},'export_video')
  assert.equal(content.length,2)
  assert.equal(JSON.parse(content[0].text).manualUpload[0].videoPath,path)
  assert(content[1].text.includes('\n'+path))
  assert(!content.some(c=>c.text.includes('example.org')))
  assert(api.mcpInstructions().includes('不附素材来源地址'))
})

test('旧会话逐字段和整段复制均无网址，实际视频与封面路径逐字保留', () => {
  const old={title:'这单有点远',description:'画面由 NASA 提供 https://example.gov/moon/',videoPath:join(dir,'成片','www.example.org','短片.mp4'),
    covers:[{ratio:'3:4',path:join(dir,'封面','竖版 3x4.jpg')}]}
  const reply=['已剪完','手动发布资料','标题\n'+old.title,'简介\n'+old.description,'封面地址（3:4）\n'+old.covers[0].path,'视频地址\n'+old.videoPath].join('\n\n')
  const copied=api.appendManualUploads(reply,[old])
  assert.equal((copied.match(/手动发布资料/g)||[]).length,1)
  assert(!copied.includes('https://'))
  assert(copied.includes(old.videoPath))
  assert.equal(api.manualUploadSummary(reply,[old]),'已剪完')
  const fields=api.uploadFields(old)
  assert.deepEqual(fields.map(v=>v.value),[old.title,'画面由 NASA 提供',old.covers[0].path,old.videoPath])
  const card=api.ManualUploadReply({text:reply,items:[old],copy:async()=>{}})
  assert(!api.renderToStaticMarkup(card).includes('https://'))
  assert(old.description.includes('https://'))
})

test('AI 写发布文案会清理通用稿、抖音单独稿和标签，不用真实模型', async () => {
  const raw={title:'披萨 https://example.org/a',description:'[NASA](https://example.org/a) #MCP',tags:['#剪辑','https://example.org/a','www.example.org']}
  const clean={title:'披萨',description:'NASA #MCP',tags:['剪辑']}
  const ai=isolatedModule('renderer/src/publish/publishAi.ts', {
    '../../../shared/publishText':api,
    '../../../shared/autoPublish':{publishPlatform:()=>({name:'抖音',titleMax:30,descMax:1000,tagMax:5})},
    '../lib/modelPick':{pickModel:()=>({modelId:'offline'})}
  },{window:{desktop:{
    getApiSettings:async()=>({}),
    agentChat:async req=>{
      assert(req.messages[0].content.includes('不附素材来源地址'))
      return {ok:true,content:JSON.stringify({common:raw,platforms:{douyin:raw}})}
    }
  }}})
  const result = await ai.writePublishCopy({videoName:'披萨',brief:'飞向月球',platforms:['douyin']})
  assert.deepEqual(result.common,clean)
  assert.deepEqual(result.perPlatform.douyin,clean)
})
