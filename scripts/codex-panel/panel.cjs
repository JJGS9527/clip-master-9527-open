/** 本地开发工作台。普通桌面版的 out、偏好、端口和账号均不参与。 */
const fs = require('node:fs')
const path = require('node:path')
const {spawn, spawnSync} = require('node:child_process')
const {setTimeout: sleep} = require('node:timers/promises')
const p = require('./paths.cjs')
const action = process.argv[2] || 'start'

async function live(link=p.link) {
  try {
    const data = JSON.parse(fs.readFileSync(link, 'utf8'))
    if (!Number.isInteger(data.port) || data.port < 1024 || data.port > 65535 || !/^[a-f0-9]{64}$/.test(data.key)) return
    const origin = 'http://127.0.0.1:' + data.port
    const result = await fetch(origin+'/health',{signal:AbortSignal.timeout(2000),redirect:'error'})
    if (result.ok && (await result.text()) === 'jjgs9527/'+data.id) return { ...data, panel_url:origin+'/#'+data.key }
  } catch(error) {
    if (error.name==='TimeoutError')throw Error('本机工作台响应超时，已保留原有实例。请稍后重试。')
    if (['EPERM','EACCES'].includes(error.cause?.code||error.code))throw Error('当前进程不能连接本机工作台，无法判断运行状态。')
    if (error.code!=='ENOENT' && error.cause?.code!=='ECONNREFUSED' && !(error instanceof SyntaxError))throw error
  }
}
const sameBuild = state => state?.protocol === p.protocol && state?.version === p.version
async function build() {
  // 自检和正式工作台使用同一份引擎。运行中不能覆盖还会按需加载的模块。
  if(p.test && sameBuild(await live(p.regularLink)))throw Error('工作台正在使用这份构建，请保存并退出后再重建。')
  const bin = path.join(p.repo,'node_modules/electron-vite/bin/electron-vite.js')
  const r = spawnSync(process.execPath, ['--max-old-space-size=8192',bin,'build','--mode','codex-panel','--outDir',p.out],
    {cwd:p.desktop, windowsHide:true, env:{...process.env, KB_OPEN_CODEX_PANEL:'1'}, stdio:['ignore',2,2]})
  if (r.status !== 0) throw r.error || new Error('工作台构建失败，未启动。')
}
async function launch() {
  if (!['main/index.js','preload/index.js','renderer/index.html'].every(f=>fs.existsSync(path.join(p.out,f)))) await build()
  require('../ensure-open-previews.cjs')()
  const fd = fs.openSync(p.log,'a')
  const args = [path.join(__dirname,'host.cjs'),'--kb-codex-panel','--user-data-dir='+p.profile, '--force-device-scale-factor=1']
  if (p.test) args.push('--check','--enable-automation')
  const env = {...process.env}
  delete env.ELECTRON_RENDERER_URL
  delete env.ELECTRON_RUN_AS_NODE
  const child = spawn(require('electron'),args,{env,cwd:p.desktop,windowsHide:true,detached:true,stdio:['ignore',fd,fd]})
  fs.closeSync(fd)
  child.unref()
  for(let n=0;n<180;n++){
    await sleep(250)
    const state = await live()
    if (state) return state
    if(child.exitCode !== null) break
  }
  throw new Error('未能启动剪辑窗口。请查阅 '+p.log)
}
async function connectionFor(current) {
  // 面板会比命令接口先就绪。只等待连接文件，绝不重发已提交的编辑命令。
  const settings=path.join(p.profile,'mcp-settings.json')
  for(let i=0;i<40;i++){
    try{
      const cfg=JSON.parse(fs.readFileSync(settings,'utf8'))
      if(!cfg.enabled)throw Error('工作台的 MCP 接口已关闭，仍可在面板里手动操作。')
      const c=JSON.parse(fs.readFileSync(p.connection,'utf8'))
      if(c.enabled && c.pid===current.pid && typeof c.token==='string' && c.token &&
          Number.isInteger(cfg.port) && c.url==='http://127.0.0.1:'+cfg.port+'/mcp')return c
    }catch(error){
      if(error.code!=='ENOENT'&&!(error instanceof SyntaxError))throw error
    }
    await sleep(125)
  }
  throw Error('工作台已打开，MCP 接口还未就绪。请查看“设置 → MCP 接口”是否提示端口占用。')
}
async function call(tool, args, state) {
  if(!tool)throw Error('请指定工具名，例如 call app_status。')
  const current = state || await live()
  if(!current) throw new Error('工作台尚未启动。')
  const c = await connectionFor(current)
  const r = await fetch(c.url,{method:'POST',redirect:'error', headers:{'content-type':'application/json',accept:'application/json',authorization:'Bearer '+c.token},
    body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/call',params:{name:tool,arguments:args}})})
  if(!r.ok)throw Error('本机接口未完成请求（HTTP '+r.status+'），请先核对工作台状态再重试。')
  const value=await r.json()
  if(value.error || value.result?.isError) throw new Error(value.error?.message || value.result?.content?.[0]?.text || '调用失败')
  return value.result
}
async function main() {
  const current = await live()
  if (action==='status') return {running:!!current, pid:current?.pid,updatePending:!!current&&!sameBuild(current)}
  if (action==='build') {
    if (current) throw new Error('请先保存并退出工作台。')
    p.prepare()
    await build()
    return {out:p.out}
  }
  if (action==='call') {
    const arg=process.argv[4] || '{}'
    return call(process.argv[3],JSON.parse(arg==='-'?fs.readFileSync(0,'utf8').replace(/^\uFEFF/,''):arg),current)
  }
  if (action!=='start') throw new Error('用法：node panel.cjs start | status | build | call 工具名 JSON')
  if(p.test&&current)throw Error('隔离自检正在进行，请等待本轮结束。')
  if(!current)p.prepare()
  if(p.test&&process.argv.includes('--logic'))process.env.KB_PANEL_LOGIC='1'
  const state = current || await launch()
  if(p.test) {
    const file=path.join(p.temp,'工作台自检.json')
    for(let n=0;n<600;n++){
      await sleep(500)
      let result
      try{
        result=JSON.parse(fs.readFileSync(file,'utf8'))
        if(result.runId!==state.id)continue
      }catch{continue}
      if(result.error)throw Error(result.error)
      if(result.passed)return {passed:true, file}
    }
    throw Error('自检超时，请检查 '+file)
  }
  return {panel_url:state.panel_url,pid:state.pid,reused:!!current,updatePending:!sameBuild(state)}
}
if (require.main===module) main().then(v=>console.log(JSON.stringify(v))).catch(err=>{console.error(err.message);process.exitCode=1})
module.exports={live,call}
