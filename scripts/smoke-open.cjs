// SPDX-License-Identifier: GPL-3.0-only
// npm run smoke:open 验收 Windows 公开版；另传 --full-workspace 时核对完整本地素材库。
// 此文件运行两次，Node 建立独立目录，再由 Electron 加载真实构建与预加载脚本。
// 本地 MCP 仅绑定回环地址，在独立配置里临时开启，测试结束时关闭。
const fs=require('node:fs'),cp=require('node:child_process'),path=require('node:path')
const S=path.resolve(__dirname,'..'),O=path.dirname(S),A=path.join(S,'apps','desktop')
const root=path.resolve(process.env.KB_OPEN_TEST_TMP||path.join(O,'临时文件'),'开源版回归')
if(!process.versions.electron){
  const exe=require('electron')
  if(!fs.existsSync(path.join(A,'out/main/index.js')))throw Error('需要先运行 npm run build')
  fs.mkdirSync(root,{recursive:true})
  const scratch=fs.mkdtempSync(path.join(root,'run-'))
  const full=process.argv.includes('--full-workspace')
  const env={...process.env,KB_OPEN_CURRENT_ONLY:process.argv.includes('--current-only')?'1':'0',KB_OPEN_TEST_DIR:scratch,KB_OPEN_SMOKE_FULL:full?'1':'0',
    KB_OPEN_LIB_ROOT:path.resolve(process.env.KB_OPEN_LIB_ROOT||path.join(O,'库'))}
  for(const key of ['APPDATA','LOCALAPPDATA','USERPROFILE','TEMP']){
    env[key]=path.join(scratch,key)
    fs.mkdirSync(env[key],{recursive:true})
  }
  env.HOME=env.USERPROFILE
  env.TMPDIR=env.TMP=env.TEMP
  for(const k of ['ELECTRON_RUN_AS_NODE','NODE_OPTIONS','ELECTRON_RENDERER_URL','FFMPEG_PATH','FFPROBE_PATH','FFMPEG_BINARY',
    'KB_OPEN_SKILL_PREVIEW_DIR','KB_OPEN_FREE_MUSIC_DIR','KB_OPEN_FREE_SFX_DIR']) delete env[k]
  if(!full) {
    cp.execFileSync(process.execPath,[path.join(S,'scripts/stage-open-previews.mjs'),'--check'],{cwd:S,env,windowsHide:true,stdio:'inherit'})
    require('./ensure-open-previews.cjs')(env)
  }
  const fd=fs.openSync(path.join(scratch,'electron.log'),'w')
  console.log('回归测试目录',scratch)
  const run=cp.spawnSync(exe,[__filename,'--user-data-dir='+path.join(scratch,'profile')],{
    cwd:A,env,windowsHide:true,stdio:['ignore',fd,fd],timeout:305000
  })
  fs.closeSync(fd)
  if(run.error)throw run.error
  const summary=path.join(scratch,'qa.log')
  if(!fs.existsSync(summary))throw Error('未能启动测试，请检查测试目录内的 electron.log')
  const report=fs.readFileSync(summary,'utf8')
  console.log(report.trim().split(/\r?\n/).slice(-5).join('\n'))
  if(run.status!==0||!report.includes('END 0 OK'))process.exit(1)
  process.exit(0)
}
const {app,dialog}=require('electron')
const dir=process.env.KB_OPEN_TEST_DIR
if(!dir||path.dirname(dir)!==root||!path.basename(dir).startsWith('run-')) throw Error('需要专用的临时目录')
const log=(...args)=>fs.appendFileSync(path.join(dir,'qa.log'),args.join(' ')+'\n')
const save=(name,v)=>fs.writeFileSync(path.join(dir,name+'.json'),JSON.stringify(v,null,2))
const wait=ms=>new Promise(r=>setTimeout(r,ms))
let end=false,started=false,step=0,errors=0
function done(code,msg){if(end)return;end=true;log('END',code,msg?.stack||String(msg||'').slice(0,340));app.exit(code)}
process.on('uncaughtException',e=>done(10,e))
process.on('unhandledRejection',e=>done(11,e))
const assert=(ok,msg)=>{if(!ok)throw Error(msg)}
app.setAppPath(A)
app.setVersion?.(JSON.parse(fs.readFileSync(path.join(A,'package.json'),'utf8')).version)
process.chdir(A)
const profile=path.join(dir,'profile')
assert(app.commandLine.getSwitchValue('user-data-dir')===profile,'missing profile flag')
log('app',app.getAppPath(),app.getVersion())
dialog.showErrorBox=(title,content)=>log('dialog error', title,String(content).slice(0,190))
app.once('browser-window-created',(_e,win)=>{
 const wc=win.webContents
 win.show=()=>{}; win.showInactive=()=>{}; win.maximize=()=>{}
 wc.on('did-fail-load',(_e,c,s)=>log('did-fail',c,s))
 wc.on('console-message',event=>{if(event.level==='error') {errors++;log('renderer error',String(event.message).slice(0,160))}})
 wc.on('render-process-gone',(_e,details)=>log('renderer gone',details.reason))
 wc.once('did-finish-load',async()=>{
   if(started)return;started=true
   const js=s=>wc.executeJavaScript(s),api=(n,...args)=>js("window.desktop["+JSON.stringify(n)+"](..."+JSON.stringify(args)+")")
   const shot=async(name)=>{const pic=await wc.capturePage();fs.writeFileSync(path.join(dir,name+'.png'),pic.toPNG());log('screenshot',name,JSON.stringify(pic.getSize()))}
   let status
   const rpc=async(method,params={},authorized=true)=>{
    // 每次新建本地连接，避免同步生成素材时阻塞主线程并复用已过期的连接。
    const res=await fetch(status.url,{method:'POST',headers:{Connection:'close','Content-Type':'application/json',Accept:'application/json, text/event-stream',...(authorized?{Authorization:'Bearer '+status.token}:{})},body:JSON.stringify({jsonrpc:'2.0',id:++step,method,params})})
    if(!authorized)return res.status
    if(!res.ok)throw Error('MCP http '+res.status)
    const raw=await res.text();const data=raw.trim().startsWith('{')?JSON.parse(raw):raw.split(/\r?\n/).filter(s=>s.startsWith('data:')).map(s=>JSON.parse(s.slice(5))).find(row=>row.id===step); if(data.error)throw Error(method+' '+JSON.stringify(data.error).slice(0,350));return data.result
   }
   const call=async(name,args={},must=true)=>{
    const res=await rpc('tools/call',{name,arguments:args})
    const msg=(res.content||[]).filter(c=>c.type==='text').map(c=>c.text).join('\n')
    for(const [idx,c] of (res.content||[]).entries())if(c.type==='image')fs.writeFileSync(path.join(dir,'view-'+step+'-'+idx+(c.mimeType==='image/png'?'.png':'.jpg')),Buffer.from(c.data,'base64'))
    log('call',name,res.isError?'ERR':'ok',msg.slice(0,125).replace(/\s+/g,' '))
    fs.writeFileSync(path.join(dir,'action-'+step+'-'+name+'.txt'),msg)
    if(must&&res.isError)throw Error(name+' '+msg.slice(0,380));return {msg,failed:!!res.isError}
   }
   try{
    log('loaded',app.getPath('userData'),win.title)
    assert(app.getPath('userData')===profile,'wrong profile')
    for(let i=0;i<120;i++){if(await js('!!window.desktop && document.body.innerText.length>8'))break;await wait(220)}
    await wait(1450)
    const details=await js('({title:document.title,text:document.body.innerText.slice(0,600), APIs:Object.keys(window.desktop||{}).filter(k=>/license|activation|editorStyle|authKey|mv90s|remake/i.test(k)),total:Object.keys(window.desktop||{}).length})')
    save('details',details);log('startup',JSON.stringify(details).slice(0,290))
    assert(details.text.length>8,'empty UI');assert(details.total>80,'missing electron preload')
    assert(!/卡密|激活码|注册验证/.test(details.text),'unexpected activation prompt')
    assert(!details.APIs.filter(a=>a!=='openLicenses').length,'unexpected preload methods '+details.APIs)
    assert(await js("document.body.innerText.includes('.jjgs9527')"),'启动页工程后缀不正确')
    await shot('start')
    const openTab = async (label) => {
      const target=await js("(()=>{const hit=[...document.querySelectorAll('[class*=flexlayout__tab_button], [role=tab]')].find(n=>n.textContent.trim()==="+JSON.stringify(label)+"&&n.getBoundingClientRect().width>0);if(!hit)return null;const r=hit.getBoundingClientRect();return {x:Math.round(r.x+r.width/2),y:Math.round(r.y+r.height/2)}})()")
      if(!target)throw Error('没有面板 '+label)
      wc.sendInputEvent({type:'mouseDown',button:'left',clickCount:1,...target})
      await wait(70)
      wc.sendInputEvent({type:'mouseUp',button:'left',clickCount:1,...target})
      await wait(650)
    }
    // 使用该安装本身的启动页，避免遮住后续对时间线的检查。
    const enter=await js("(()=>{const button=[...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='直接开始');if(!button)return false;button.click();return true})()")
    assert(enter,'启动页缺少直接开始按钮')
    await wait(300)
    assert(!await js("document.body.innerText.includes('新建并开始')"),'startup dialog still open')

    const recents=await api('listRecentProjects')
    log('recent projects',recents.length)
    assert(recents.length===0,'profile has old projects')
    const resources={}
    for(const key of ['storageInfo','skillPreviewList','freeSfxList','freeMusicList','mgSceneExample']){
      const value=await api(key)
      const view=Object.fromEntries(Object.entries(value).map(([k,v])=>[k,Array.isArray(v)?v.length:typeof v==='object'?Object.keys(v||{}).slice(0,8):String(v).slice(0,92)]))
      resources[key]=view;log(key,JSON.stringify(view).slice(0,230))
      if(key==='skillPreviewList')save('previews',value)
      if(key==='storageInfo')save('storage',value)
    }
    save('resources',resources)
    assert(resources.mgSceneExample.list>100,'MG examples missing')
    if(process.env.KB_OPEN_SMOKE_FULL==='1'){
      assert(resources.skillPreviewList?.items>=52 && resources.freeMusicList.files>=5224 && resources.freeSfxList.files>=5000,'unexpected full media inventory')
    }else{
      assert(resources.skillPreviewList?.items===38,'expected 38 editing skills')
    }
    const previews=JSON.parse(fs.readFileSync(path.join(dir,'previews.json'),'utf8'))
    assert(JSON.stringify(previews).includes('bluepaper'),'missing Bluepaper preview')
    const samples=previews.items.flatMap(item=>item.styles||[]).filter(style=>style.video?.endsWith('.mp4'))
    assert(samples.length===659 && new Set(samples.map(s=>s.video)).size===659,'incomplete public previews')
    assert(samples.every(s=>s.bytes>0 && s.poster && fs.statSync(s.poster).size>0),'missing public preview cover')
    if(process.env.KB_OPEN_SMOKE_FULL!=='1')assert(path.resolve(previews.dir)===path.join(A,'out','open-previews'),'unexpected preview fallback')
    log('public previews',samples.length)
    for(const field of ['assetRoot','cacheRoot','projectCacheRoot'])assert(resources.storageInfo[field].startsWith(dir),'outside temp '+field)
    status=await api('mcpStatus')
    assert(!status.running && !status.settings.enabled,'MCP should be off in clean profile')
    assert(status.settings.port===39528,'unexpected default port')
    // Keep this isolated instance separate from the user's editor, even if both are running.
    const port=await new Promise((resolve,reject)=>{
      const socket=require('node:net').createServer()
      socket.once('error',reject)
      socket.listen(0,'127.0.0.1',()=>{
        const free=socket.address().port
        socket.close(error=>error?reject(error):resolve(free))
      })
    })
    status=await api('mcpSave',{enabled:true,port,toolMode:'all',longCallSec:0,autoRun:true,autoSpend:false})
    log('MCP',status.running,status.url,status.bridgeReady,status.error||'')
    assert(status.running&&status.token&&status.url.startsWith('http://127.0.0.1:'+port+'/'),'MCP not ready')
    const http=await rpc('tools/list',{},false)
    log('no bearer',http);assert(http===401,'MCP token enforcement')
    const init=await rpc('initialize',{protocolVersion:'2025-06-18',capabilities:{},clientInfo:{name:'open-local-qa',version:'1.0'}})
    log('initialize',init.serverInfo?.name,init.protocolVersion)
    const tools=(await rpc('tools/list')).tools, prompts=(await rpc('prompts/list')).prompts,res=(await rpc('resources/list')).resources
    save('tools',tools);save('prompts',prompts);save('resources-mcp',res)
    log('listed',tools.length,prompts.length,res.length)
    const banned=/make_editor\w*|editor-style-\d|editor-remake-|blogger-style-|make_mv90s|koubo-highlight|koubo-mv-90s|剪辑师\s*(?:系列|\d)/i
    assert(!banned.test(JSON.stringify([tools,prompts,res,init])),'obsolete MCP tool/prompt/resource')
    assert(!tools.some(t=>t.name.startsWith('account_')),'account management must be opt-in')
    const exportProps=tools.find(t=>t.name==='export_video')?.inputSchema?.properties
    assert(exportProps?.publishTitle && exportProps?.publishDescription && exportProps?.publishCopies && exportProps?.audioBitrate,'missing handoff fields')
    const styles=await call('list_styles')
    assert(!banned.test(styles.msg),'obsolete style list')
    await call('app_status')
    
    const ffroot=process.env.KB_OPEN_LIB_ROOT
    const ffdir=fs.readdirSync(ffroot).filter(d=>/^ffmpeg-/i.test(d)).map(d=>path.join(ffroot,d,'bin'))
      .find(d=>['ffmpeg.exe','ffprobe.exe'].every(file=>fs.existsSync(path.join(d,file))))
    assert(ffdir,'npm run setup:ffmpeg is required')
    const fixture=path.join(dir,'测试输入.mp4'),project=path.join(dir,'独立工程.jjgs9527'),exportsDir=path.join(dir,'导出')
    const run=(tool,...args)=>cp.execFileSync(path.join(ffdir,tool+'.exe'),args,{windowsHide:true,timeout:90000,encoding:'utf8'})
    run('ffmpeg','-hide_banner','-v','error','-f','lavfi','-i','testsrc2=s=640x360:r=24:d=3','-f','lavfi','-i','sine=f=440:sample_rate=48000:duration=3','-c:v','libopenh264','-b:v','1850k','-pix_fmt','yuv420p','-c:a','aac','-shortest',fixture)
    const chosen=await call('pick_style',{skill:'koubo-captions',style:'clean'})
    assert(!chosen.failed,'available style could not be selected')
    await call('pick_style',{clear:true})
    await call('new_project',{name:'开源版功能验收',width:640,height:360,fps:24})
    await wait(750)
    const unknown = await call('load_skill',{name:'editor-style-7'},false)
    assert(unknown.failed||/不存在|未找到|找不到|没有|未知|不认识|无效/.test(unknown.msg),'unexpected removed skill')
    const kept = await call('load_skill',{name:'koubo-captions'})
    assert(!banned.test(kept.msg),'reference to removed skill')
    const response=await call('import_media',{paths:[fixture]})
    const id=response.msg.match(/"assetId"\s*:\s*"([^"]+)"/)?.[1]
    assert(id,'no imported id')
    await call('place_asset',{assetId:id})
    await call('add_subtitle',{startFrame:7,durationFrames:55,text:'开源版 · 预览测试'})
    await call('read_timeline')
    await call('save_project',{path:project})
    assert(fs.existsSync(project),'file missing')
    await wait(1000)
    await call('capture_preview',{timesSec:[0.1,1.35,2.8]})
    await call('set_playhead',{seconds:1.35})
    await wait(1050)
    await openTab('节目预览')
    await wait(650)
    await shot('edit')
    const target=await api('exportDirInfo')
    log('default export',target.dir)
    assert(path.resolve(target.dir)===path.resolve(exportsDir),'unexpected export default')
    const delivery=await call('export_video',{name:'多轨与字幕合成测试',mode:'composite',publishTitle:'剪辑高手开源版预览',publishDescription:'本机多轨画面与字幕合成验收 https://example.invalid/media',audioBitrate:'192k',skipCover:true})
    log('export files',fs.readdirSync(exportsDir).join(', '))
    assert(fs.readdirSync(exportsDir).some(f=>f.endsWith('.publish.json')),'missing text sidecar')
    const mp4=fs.readdirSync(exportsDir).find(f=>f.endsWith('.mp4'))
    assert(mp4,'no movie')
    const movie=path.join(exportsDir,mp4)
    assert(['剪辑高手开源版预览','本机多轨画面与字幕合成验收','视频地址',movie].every(text=>delivery.msg.includes(text)),'missing manual upload summary')
    const copy=JSON.parse(fs.readFileSync(movie.slice(0,-4)+'.publish.json','utf8'))
    assert(!delivery.msg.includes('example.invalid') && !copy.description.includes('example.invalid'),'source URL leaked to upload fields')
    const report=JSON.parse(run('ffprobe','-v','error','-show_entries','stream=codec_type,codec_name,width,height,nb_frames,duration,sample_rate:format=duration,size','-of','json',movie))
    save('video',report);log('export',JSON.stringify(report))
    assert(report.streams.some(t=>t.codec_type==='video' && t.nb_frames==='72')&&report.streams.some(t=>t.codec_type==='audio'),'invalid streams')
    run('ffmpeg','-v','error','-xerror','-i',movie,'-f','null','-')
    run('ffmpeg','-v','error','-ss','1.35','-i',movie,'-frames:v','1',path.join(dir,'export.png'))
    await call('save_project',{path:project})
    await call('new_project',{name:'第二份空项目',width:1280,height:720,fps:30})
    await call('open_project',{path:project})
    const reopened=await call('read_timeline')
    assert(/开源版|预览测试|测试输入/.test(reopened.msg),'reopened timeline data missing')
    await wait(1200)
    await shot('reopened')

    const currentOnly=process.env.KB_OPEN_CURRENT_ONLY==='1'
    if (currentOnly) {
      await call('save_project')
    } else {
      // 用独立副本验证向前兼容，避免触碰已有工程或系统文件关联。
      const oldFile=path.join(dir,'旧工程.kbproj.json'),current=path.join(dir,'旧工程.jjgs9527')
      const original=fs.readFileSync(project,'utf8')
      fs.writeFileSync(oldFile,original)
      await call('open_project',{path:oldFile})
      const migrated=await call('save_project')
      assert(migrated.msg.includes('旧工程.jjgs9527') && fs.existsSync(current),'保存没有切换到新路径')
      const migratedBytes=fs.readFileSync(current,'utf8')
      assert(fs.readFileSync(oldFile,'utf8')===original,'旧工程被更改')
      assert(JSON.parse(migratedBytes).timelines[0].clips.length===JSON.parse(original).timelines[0].clips.length,'丢失片段')
      await call('open_project',{path:oldFile})
      const conflict=await call('save_project',{},false)
      assert(conflict.failed && conflict.msg.includes('未覆盖') && !conflict.msg.includes('Error invoking'),'同名覆盖提示异常')
      assert(fs.readFileSync(current,'utf8')===migratedBytes,'同名新工程被更改')
      const result=await call('save_project',{path:path.join(dir,'另存.第2版.kbproj.kbproj.json')})
      assert(result.msg.includes('另存.第2版.jjgs9527') && fs.existsSync(path.join(dir,'另存.第2版.jjgs9527')),'MCP 叠加了旧后缀')
      const raw=JSON.parse(original)
      const auto=await api('autosaveProject',raw,oldFile)
      assert(auto.path.endsWith('.jjgs9527')&&auto.originPath===oldFile,'草稿后缀或目标错误')
      const oldDraft=auto.path.replace(/\.jjgs9527$/,'.kbproj.json')
      fs.copyFileSync(auto.path,oldDraft)
      fs.writeFileSync(oldDraft+'.origin',oldFile)
      const drafts=await api('listAutosaves')
      assert([oldDraft,auto.path].every(f=>drafts.some(d=>d.path===f&&d.originPath===oldFile)),'恢复列表丢失草稿')
      assert((await api('openProjectPath',oldDraft)).originPath===oldFile,'旧草稿丢失原工程路径')
      const recent=await api('listRecentProjects')
      assert([oldFile,current].every(f=>recent.some(i=>i.path===f))&&!recent.some(i=>[oldDraft,auto.path].includes(i.path)),'最近工程列表错误')

      // 实际调用打开与另存为 IPC，只代替需要人在原生窗口内做的文件选择和取消动作。
      const savedDialogs={showOpenDialog:dialog.showOpenDialog,showSaveDialog:dialog.showSaveDialog,showMessageBox:dialog.showMessageBox}
      try {
        let openOpts,saveOpts,confirmed=false
        dialog.showOpenDialog=async(...args)=>{openOpts=args.at(-1);return {canceled:false,filePaths:[project]}}
        dialog.showSaveDialog=async(...args)=>{saveOpts=args.at(-1);return {canceled:false,filePath:path.join(dir,'对话框.jjgs9527.jjgs9527')}}
        const fromPicker=await api('openProject')
        assert(fromPicker.path===project && ['jjgs9527','kbproj.json'].every(ext=>openOpts.filters[0].extensions.includes(ext)),'打开工程过滤器不完整')
        const fromSave=await api('saveProjectAs',raw,oldFile)
        assert(saveOpts.defaultPath===current && saveOpts.filters[0].name==='剪辑高手9527 工程' && saveOpts.filters[0].extensions.join()==='jjgs9527','另存为默认后缀不正确')
        assert(fromSave.path===path.join(dir,'对话框.jjgs9527') && fs.existsSync(fromSave.path),'另存为叠加了后缀')
        dialog.showSaveDialog=async()=>({canceled:false,filePath:oldFile})
        dialog.showMessageBox=async(...args)=>{confirmed=args.at(-1).message.includes('旧工程.jjgs9527');return {response:1}}
        const canceled=await api('saveProjectAs',raw,oldFile)
        assert(canceled===null&&confirmed&&fs.readFileSync(current,'utf8')===migratedBytes,'取消另存为后改变了文件')
      } finally { Object.assign(dialog,savedDialogs) }
    }
    const projects=path.join(dir,'默认工程目录')
    await call('set_storage_settings',{projectDir:projects})
    await call('new_project',{name:'未指定路径',width:640,height:360,fps:24})
    const first=await call('save_project')
    assert(first.msg.includes('未指定路径.jjgs9527')&&fs.existsSync(path.join(projects,'未指定路径','未指定路径.jjgs9527')),'默认工程名错误')
    log('project extension OK',currentOnly?'新建、保存、重开与默认目录':'旧工程、同名保护、另存为、打开、自动保存、恢复和最近工程')

    for(const name of currentOnly?[]:['横屏字幕','竖屏动效']){
      const example=path.join(O,'验收','示例工程',name+'.jjgs9527')
      if(!fs.existsSync(example))continue
      const temp=path.join(dir,name+'.jjgs9527')
      fs.copyFileSync(example,temp)
      await call('open_project',{path:temp})
      const timeline=await call('read_timeline')
      assert(!timeline.failed,'示例无法读取 '+name)
      const shot=await call('capture_preview',{timesSec:[0.5,1.35]})
      assert(!shot.failed,'示例无法抓帧 '+name)
      log('sample OK',name)
    }

    const sample=await api('mgSceneExample','data-bars')
    assert(sample.ok&&sample.html,'missing mg example '+sample.message)
    const clip=await api('mgSceneSave',{name:'图表动画',html:sample.html,duration:7,width:1080,height:1920,fps:24,params:{title:'动效与数据',subtitle:'剪辑高手9527 · 开源版',source:'示例数据，仅供渲染测试'}})
    log('mg save',clip.ok,clip.message||'');assert(clip.ok,'save MG')
    const snap=await api('mgSceneFrames',{id:clip.meta.id,times:[0.8,5.9],format:'png',maxSide:480})
    log('mg frames',snap.ok,snap.message||'',snap.images?.length,JSON.stringify(snap.errors)?.slice(0,185))
    assert(snap.ok&&snap.images.length===2&&!snap.errors.length,'MG preview')
    for(const [i,v] of snap.images.entries())fs.writeFileSync(path.join(dir,'mg-'+i+'.png'),Buffer.from(v.data.replace(/^data:.*?,/,''),'base64'))
    assert(snap.images[1].data!==snap.images[0].data,'frozen rendering')
    const render=await api('mgSceneRender',{id:clip.meta.id,workers:1})
    log('mg render',render.ok,render.frames,render.width,render.height,render.message||'')
    assert(render.ok&&render.frames===168&&fs.statSync(render.path).size>1000,'MG render failed')
    const movieInfo=JSON.parse(run('ffprobe','-v','error','-show_entries','stream=codec_type,width,height,nb_frames,duration','-of','json',render.path))
    assert(movieInfo.streams.some(s=>s.codec_type==='video'&&s.width===1080&&s.height===1920&&s.nb_frames==='168'),'MG movie stream')
    run('ffmpeg','-v','error','-xerror','-i',render.path,'-f','null','-')
    fs.copyFileSync(render.path,path.join(dir,'mg-demo'+path.extname(render.path)))
    save('mginfo',{filename:path.basename(render.path),bytes:fs.statSync(render.path).size,frames:render.frames,errors:render.errors?.length})


    // 通过正常的媒体导入路径将渲染产物放回新的竖屏工程，检查旧工程中的手工特效仍可编辑。
    await call('new_project',{name:'动效与数据',width:1080,height:1920,fps:24})
    await call('rename_timeline',{name:'图表动画 · 竖屏'})
    const media=await call('import_media',{paths:[path.join(dir,'mg-demo.mp4')]})
    const chartId=media.msg.match(/"assetId"\s*:\s*"([^"]+)"/)?.[1]
    assert(chartId,'missing chart')
    const chart=await call('place_asset',{assetId:chartId})
    const clipId=chart.msg.match(/"clipId"\s*:\s*"([^"]+)"/)?.[1]
    assert(clipId,'missing chart clip')
    await call('describe_effect',{effectId:'fx-eb1-focus'})
    await call('set_playhead',{seconds:5.9})
    await wait(1900)
    await openTab('节目预览')
    await wait(650)
    await shot('chart')
    await call('add_effect',{clipId,effectId:'fx-eb1-focus',durationSeconds:0.8})
    const film=path.join(dir,'动效工程.jjgs9527')
    await call('save_project',{path:film})
    assert(fs.readFileSync(film,'utf8').includes('fx-eb1-focus'),'missing editable effect')
    await call('open_project',{path:film})
    const preview=await call('capture_preview',{timesSec:[0.4,5.6]})
    assert(!preview.failed,'manual effect preview')

    await openTab('节目预览')
    await call('set_playhead',{seconds:5.65})
    await wait(2000)
    await shot('effect')
    const close=await api('mcpSave',{enabled:false})
    assert(!close.running,'failed to close MCP')
    assert(!errors,'renderer error, see qa.log')
    done(0,'OK')
   }catch(e){if(status?.running) await api('mcpSave',{enabled:false}).catch(()=>{});done(12,e)}
 })
})
setTimeout(()=>done(20,'timeout'),290000)
require(path.join(A,'out/main/index.js'))
