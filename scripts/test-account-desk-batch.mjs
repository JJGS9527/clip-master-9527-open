// 离线测试账号管理批次。窗口、对话框、目标应用全部使用内存替身。
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { setTimeout as sleep } from 'node:timers/promises'
import { build } from 'esbuild'

const source = resolve('apps/desktop/src/main/accountDesk')
const root = resolve('./临时文件/账号管理回归')
mkdirSync(root, {recursive:true})
const folder = mkdtempSync(join(root, 'batch-'))
process.on('exit', () => rmSync(folder, { recursive:true, force:true }))
const bundle = join(folder, 'offline.mjs')
const stub = `
export const state = { dialogs:[], submitted:[], answers:[], commands:{}, dir: ${JSON.stringify(folder)} }
export const ipcMain = { handle: (key,f)=>{ state.commands[key]=f } }
export const dialog = { showMessageBox: async (_,args)=>{
  state.dialogs.push(args)
  return { response: state.answers.shift() || 0 }
}}
export const app = {setAppUserModelId(){}}, shell = {}
export class BrowserWindow {
  webContents = {send(){},setWindowOpenHandler(){},on(){}}
  constructor() { state.sender=this.webContents }
  close(){} isDestroyed(){return false}
  isVisible(){return true}
  isFocused(){return true}
  isMinimized(){return false}
  once(){} show(){} focus(){} minimize(){} restore(){}
  loadURL(){return Promise.resolve()}
}
export const finishedExport=()=>undefined
export const setMcpAccountTools=on=>{state.mcp=on}
export const mainLog=()=>{}, mainError=(...args)=>state.error=args
export const userDataRoot=()=>state.dir, cacheBaseInfo=()=>({dir:state.dir})
export const registerMediaFiles=()=>{}, rendererEntryUrl=()=>{}, RENDERER_ORIGIN='mock://app'
export const hideMenuBar=()=>{}, labelWebContents=()=>{}, IS_HARDENED_BUILD=false, hardenedWebPreferences=()=>({})
export const runSession=()=>{}, openEdgeCreator=async(_,name)=>{state.edge=name}, SwitchLoginRequired=class extends Error {}, exportDirInfo=()=>({})
export const desktopTask=job=>({ ...job, landscape:job.covers['4:3'] })
export const withDesktopUi=(_,signal,work)=>work({})
export const recoverReceipt=async()=>Boolean(state.proof)
export async function fillDesktop(ui,task,signal,step,submit,confirm) {
  if (state.issueOnce) { state.issueOnce=false; throw Error('读取抖音窗口超时') }
  step('上传视频')
  if(task.copy.title===state.breakBefore) throw Error('上传后断开')
  if(!await confirm()) return {submitted:false,message:'已取消'}
  submit()
  state.submittedAt=Date.now()
  state.submitted.push(task.copy.title)
  if(task.copy.title===state.breakAfter) throw Error('回执中断')
  return {submitted:true,message:'离线模拟回执'}
}`
await build({
  stdin:{resolveDir:source,contents:"export * from './ipc'; export {AccountBook} from './book'; export {state} from 'electron'"},
  plugins:[{name:'offline-only',setup(b){
    b.onResolve({filter:/^electron$|^\.\.\/\.\.\/shared\/mcp$|^\.\.\/(autoPublish\/|security\/|coverFiles|editMenu|exportDir|fileLog|paths|rendererOrigin)/},()=>({path:'offline',namespace:'mock'}))
    b.onLoad({filter:/.*/,namespace:'mock'},()=>({contents:stub}))
  }}],
  banner:{js:'const __dirname = "."'}, platform:'node', format:'esm', bundle:true, outfile:bundle
})
const { AccountBook, registerAccountDesk, attachDeskEditor, state } = await import(pathToFileURL(bundle))
registerAccountDesk()
const editor={once(){}}
attachDeskEditor(editor)
const sender={sender:editor}
assert.throws(()=>state.commands['accountDesk:open'](sender), /账号管理/)
assert.equal(state.mcp, false)
state.commands['accountDesk:enable'](sender,true)
assert.equal(state.mcp, true)
state.commands['accountDesk:open'](sender)
const run = cmd => state.commands['accountDesk:run']({sender:state.sender},cmd)
const ref = ({id,revision})=>({id,revision})
const batch = rows=>run({type:'batch',items:rows.map(ref)})
async function waitForDesk() {
  for(let i=0;i<450;i++) {
    const d=await run({type:'read'})
    if(!d.working) return d.videos
    await sleep(10)
  }
  throw Error('离线测试超时')
}

test('桌面批量审批仅提交本批，成功逐条登记，取消、重复和回执不明时停止', async ()=>{
  const book = new AccountBook(join(folder,'account-desk','ledger.json'))
  const media = join(folder,'series')
  mkdirSync(media)
  const account = book.account({id:'', name:'测试作者',platform:'抖音',channel:'desktop',note:''})
  const series = await book.series({id:'', accountId:account.id,name:'测试合集',remote:'远端合集',folder:media})
  const cover = name => {const p=join(media,name+'.jpg');writeFileSync(p,name);return p}
  const portrait=cover('竖'),landscape=cover('横')
  const fixture=[]
  for(const name of ['A','B','C','D']) {
    const path=join(media,name+'.mp4')
    writeFileSync(path,name)
    const [v]=await book.receive([path],'测试')
    book.edit(v,series.id,{title:name,description:'测试',portrait,landscape,ai:true})
    fixture.push(v)
  }
  book.save()
  await assert.rejects(batch([fixture[0],fixture[0]]),/不同作品/)
  await assert.rejects(batch([]),/不同作品/)
  await assert.rejects(batch(Array.from({length:11},(_,i)=>({id:String(i),revision:1}))),/不同作品/)
  await batch(fixture)
  assert.deepEqual((await waitForDesk()).map(v=>v.status),['ready','ready','ready','ready'])
  assert.deepEqual(state.submitted,[])
  state.breakAfter='C'
  state.answers.push(1)
  await batch(fixture)
  const videos = await waitForDesk()
  assert.deepEqual(state.error,undefined)
  assert.deepEqual(state.submitted,['A','B','C'])
  assert.deepEqual(videos.map(v=>v.status),['published','published','verify','approved'])
  assert.equal(videos[2].resumable,false)
  assert.equal(videos[2].seal,undefined)
  await assert.rejects(batch(videos),/排除/)
  await assert.rejects(batch(videos.slice(2)),/排除/)
  state.answers.push(1)
  state.breakBefore='D'
  await batch(videos.slice(3))
  const pending=(await waitForDesk())[3]
  assert.equal(pending.resumable,true)
  assert.equal(pending.status,'verify')
  assert(pending.seal)
  state.breakBefore=null
  state.answers.push(1,1)
  await run({type:'resume',...ref(pending)})
  assert.equal((await waitForDesk())[3].status,'published')
  assert.deepEqual(state.submitted,['A','B','C','D'])
  assert.equal(state.answers.length,0)
  assert.equal(state.error,undefined)
})
test('单条直发不弹审批，不接受旧资料、错误目的地、重复稿及待核实稿', async () => {
  state.breakAfter = null
  state.breakBefore = null
  state.dialogs.length = 0
  state.submitted.length = 0
  const book = new AccountBook(join(folder,'account-desk','ledger.json'))
  const dir = join(folder,'direct')
  mkdirSync(dir)
  const account = book.account({id:'',name:'直发测试',platform:'抖音',channel:'desktop',note:''})
  const series = await book.series({id:'',accountId:account.id,name:'演示',remote:'演示',folder:dir})
  const add = async title => {
    const file=join(dir,title+'.mp4')
    writeFileSync(file,title)
    const v=await book.add(file,series.id,'直发回归')
    const portrait=join(dir,title+'p.jpg'), landscape=join(dir,title+'l.jpg')
    writeFileSync(portrait,'p')
    writeFileSync(landscape,'l')
    book.edit(v,series.id,{title,description:'测试',portrait,landscape,ai:true})
    return {type:'publish',videoId:v.id,revision:v.revision,accountId:account.id,accountName:account.name,
      seriesId:series.id,collection:series.remote,title}
  }
  const first=await add('第一条'), second=await add('第二条'), third=await add('第三条')
  book.save()
  for(const entry of [{revision:0},{revision:undefined},{channel:'edge'},{notBefore:-1},{notBefore:Date.now()+3600000},{accountName:'错号'},{collection:'错合集'},{seriesId:'变更'},{title:'错误标题'},{accountId:'错号'}]) {
    await assert.rejects(run({...first,...entry}))
  }
  assert.deepEqual(state.submitted,[])
  state.issueOnce=true
  state.proof=true
  state.breakAfter=first.title
  await run(first)
  const one=(await waitForDesk()).find(x=>x.id===first.videoId)
  assert.equal(one.status,'published')
  assert(one.history.some(h=>h.what.includes('上传前恢复连接')))
  assert(one.history.some(h=>h.what.includes('只核对账号和作品记录')))
  state.proof=false
  assert(!one.history.some(h=>/提交审批|用户已批准/.test(h.what)))
  await assert.rejects(run({...first,revision:one.revision}))
  assert.deepEqual(state.submitted,['第一条'])
  state.breakAfter=second.title
  const gate=Date.now()+450
  await run({...second,notBefore:gate})
  const two=(await waitForDesk()).find(x=>x.id===second.videoId)
  assert.equal(two.status,'verify')
  assert(state.submittedAt>=gate)
  assert.equal(two.submissionPending,true)
  await assert.rejects(run({...second,revision:two.revision}))
  const restarted = new AccountBook(join(folder,'account-desk','ledger.json'))
  const saved = restarted.video(second.videoId)
  assert.equal(saved.submissionPending,true)
  await assert.rejects(run({type:'receipt',...ref(saved)}),/没有核实唯一/)
  state.proof=true
  const checked = (await run({type:'receipt',...ref(saved)})).videos.find(v=>v.id===saved.id)
  assert.equal(checked.status,'published')
  assert.equal(checked.submissionPending,undefined)
  await assert.rejects(run({type:'receipt',...ref(checked)}),/只能复核/)
  await assert.rejects(run({...second,revision:checked.revision}))
  assert.deepEqual(state.submitted,['第一条','第二条'])
  state.proof=false
  state.breakBefore=third.title
  await run(third)
  const three=(await waitForDesk()).find(x=>x.id===third.videoId)
  assert.equal(three.status,'verify')
  assert.equal(three.resumable,true)
  assert.deepEqual(state.submitted,['第一条','第二条'])
  assert.deepEqual(state.dialogs,[])
})
test('MCP 查回执跨进程重读台账，不会再次投稿，禁止把续填或普通查阅当作回执',async()=>{
  const agent=cmd=>state.commands['accountDesk:agent']({sender:editor},cmd)
  const book=new AccountBook(join(folder,'account-desk','ledger.json'))
  const media=join(folder,'receipt')
  mkdirSync(media)
  const account=book.account({id:'',name:'网页回执',platform:'抖音',channel:'edge',note:''})
  const s=await book.series({id:'',accountId:account.id,name:'测试合集',remote:'测试合集',folder:media})
  const path=join(media,'离线回执.mp4')
  writeFileSync(path,'verify-agent')
  const v=await book.add(path,s.id,'模拟任务')
  await book.request(v,s.id,'Agent')
  await book.approve(v)
  await book.beginFill(v)
  book.markSubmitting(v.id,v.revision)
  book.save()
  const before=state.submitted.slice()
  const look={type:'list',videoId:v.id}
  const first=await agent(look)
  assert.equal(first.videos[0].submissionPending,true)
  const verify={...look,verifyReceipt:true}
  await assert.rejects(agent({...verify,refresh:true}),/不能同时扫描/)
  await assert.rejects(agent({...verify,videoId:undefined}),/指定一个/)
  state.proof=false
  await assert.rejects(agent(verify),/未再次发布/)
  state.proof=true
  const result=await agent(verify)
  assert.equal(result.videos[0].status,'published')
  assert.match(result.videos[0].receipt,/唯一匹配/)
  state.proof=false
  assert.equal((await agent(verify)).videos[0].status,'published')
  assert.deepEqual(state.submitted,before)
})
