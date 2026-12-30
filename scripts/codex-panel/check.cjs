/** 仅运行在 --check 的隔离应用数据中。鼠标和键盘发给面板，再从剪辑器读取编辑结果。 */
const {BrowserWindow,app}=require('electron')
const {setTimeout:wait}=require('node:timers/promises')
const path=require('node:path')
const fs=require('node:fs')
const {call}=require('./panel.cjs')
let active=false
async function check(win,url,p,runId){
  if(active)return
  active=true
  const report={runId,suite:process.env.KB_PANEL_LOGIC==='1'?'logic':'full',checks:[]}
  const file=path.join(p.temp,'工作台自检.json')
  const save=()=>fs.writeFileSync(file,JSON.stringify(report,null,2))
  const log=(name,actual)=>{report.checks.push({name,actual});save()}
  const assert=(name,value)=>{log(name,value);if(!value)throw Error(name)}
  const wc=win.webContents
  wc.setAudioMuted(true)
  const ui=new BrowserWindow({show:false,width:1440,height:936,frame:false,webPreferences:{sandbox:true,contextIsolation:true,backgroundThrottling:false,partition:'codex-test'}})
  const panel=ui.webContents
  panel.on('console-message',e=>console.log('面板',e.message.slice(0,200)))
  const browser=js=>panel.executeJavaScript(js,true)
  const editor=js=>wc.executeJavaScript(js,true)
  const state=js=>editor('(()=>{const s=window.__kbPreview.state();const t=s.project.timelines.find(t=>t.id===s.project.activeTimelineId);return ('+js+')})()')
  async function until(fn,ms=15000){
    const end=Date.now()+ms
    while(Date.now()<end){try{if(await fn())return true}catch{}await wait(130)}
    return false
  }
  async function snap(name){
    const img=await panel.capturePage()
    fs.writeFileSync(path.join(p.temp,name+'.png'),img.toPNG())
  }
  const at=async expr=>{
    // A tall properties panel can put the select below the timeline separator.
    // Bring the real control into view before calculating the click coordinates.
    if (expr.includes('.prop-text')) {
      const moved=await editor('(()=>{const el=('+expr+');if(!el)return false;const r=el.getBoundingClientRect();if(el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)))return false;el.scrollIntoView({behavior:"instant",block:"center",inline:"nearest"});return true})()')
      if(moved)await wait(80)
    }
    const value=await editor('(()=>{const r=('+expr+')?.getBoundingClientRect(); return r&&[(r.x+r.width/2)/innerWidth,(r.y+r.height/2)/innerHeight]})()')
    if(!value)throw Error('未找到 '+expr)
    return browser('(()=>{const r=document.querySelector("canvas").getBoundingClientRect();return {x:Math.round(r.x+r.width*'+value[0]+'),y:Math.round(r.y+r.height*'+value[1]+')}})()')
  }
  async function mouse(pt,dx=0,dy=0){
    panel.sendInputEvent({type:'mouseMove',...pt})
    await wait(40)
    panel.sendInputEvent({type:'mouseDown',...pt,button:'left',clickCount:1})
    if(dx||dy)for(let i=1;i<=12;i++){
      await wait(22)
      panel.sendInputEvent({type:'mouseMove',x:pt.x+Math.round(dx*i/12),y:pt.y+Math.round(dy*i/12),button:'left',modifiers:['leftButtonDown']})
    }
    await wait(45)
    panel.sendInputEvent({type:'mouseUp',x:pt.x+dx,y:pt.y+dy,button:'left',clickCount:1})
    await wait(260)
  }
  async function key(keyCode,modifiers=[]){
    for(const type of ['keyDown','keyUp']) panel.sendInputEvent({type,keyCode,modifiers})
    await wait(350)
  }
  const ready=()=>browser('document.querySelector("#veil").hidden')
  try{
    save()
    if(process.env.KB_PANEL_POSITION==='1'){
      report.suite='preview'
      await require('./check-media.cjs').verifyPosition({p,editor,state,browser,ui,ready,wait,until,log,assert,snap,url,call})
      report.passed=true
      return
    }
    await ui.loadURL(url)
    assert('编辑器与浏览器首帧',await until(async()=>await ready() && await editor('!!window.__kbPreview && !!document.querySelector(".tl")'),35000))
    await wait(800)
    await snap('启动')
    log('分辨率',await editor('[innerWidth,innerHeight,document.hasFocus()]'))
    if(await state('s.startupOpen')){
      const pt=await at('[...document.querySelectorAll("button")].find(b=>b.textContent.includes("直接开始"))')
      log('开始页位置',pt)
      await mouse(pt)
      assert('面板点击进入编辑器',await until(()=>state('!s.startupOpen'),1800))
    }
    await snap('空工程')
    const project=path.join(p.home,'工程','多轨验收-'+runId.slice(0,10)+'.jjgs9527')
    const clip=require('./check-media.cjs').makeClip(p)
    const native=async(name,args)=>{const value=await call(name,args);log(name,value.content[0].text.slice(0,280))}
    await native('new_project',{width:1920,height:1080,fps:30,name:'多轨验收'})
    await native('import_media',{paths:[clip]})
    const assetId=await state('s.project.assets.find(a=>a.kind==="video")?.id')
    assert('原片入库',assetId)
    await native('place_asset',{assetId,mode:'at',startSec:0,durationSec:12})
    await native('call_tool',{name:'separate_audio',arguments:{clipIds:[await state('t.clips[0].id')],keep:'both'}})
    await native('call_tool',{name:'add_subtitle',arguments:{text:'多轨剪辑测试',startSeconds:1,durationSeconds:4}})
    await native('save_project',{path:project})
    await native('open_project',{path:project})
    if(process.env.KB_PANEL_LOGIC!=='1'){
      await call('call_tool',{name:'set_playhead',arguments:{frame:90}})
      await wait(1100)
      const match=()=>editor('(()=>{const e=window.__kbPreview.engine();return e.clock.frame===90&&e.lastPaintedFrame===90})()')
      assert('刚打开工程即定位，预览显示目标帧',await until(match,5000))
      await call('call_tool',{name:'set_playhead',arguments:{frame:0}})
    }
    await wait(1100)
    await snap('原始多轨')
    const getFrame=()=>state('s.playheads[t.id]||0')
    if(process.env.KB_PANEL_LOGIC==='1'){
      const run=require('./check-logic.cjs')
      await run({win,url,p,ui,panel,browser,editor,state,until,snap,at,mouse,key,log,ready,wc,project,getFrame,wait,call})
      report.passed=true
      return
    }
    assert('音频、画面、字幕三轨重开',await state('new Set(t.clips.map(c=>c.trackId)).size===3'))
    const media=require('./check-media.cjs')
    await media.source({at,mouse,editor,key,until,snap,assert,log,state,getFrame,wait})
    await wait(500)
    for(const run of [editor,browser])await run('window.__checkKeys=[];window.addEventListener("keydown",e=>window.__checkKeys.push([e.key,e.code,e.target.tagName]),true);null')
    const head=await at('document.querySelector(".playhead-head")')
    await mouse(head,78)
    log('拖动后帧号',await getFrame())
    assert('播放头拖动',await getFrame()>0)
    await snap('拖动')
    await key('Space')
    const from=await getFrame()
    const paints=[]
    const measure=()=>paints.push(Date.now())
    wc.on('paint',measure)
    await browser(`(()=>{
      const ctx=document.querySelector('canvas').getContext('2d')
      const orig=ctx.drawImage
      window.__frames=[]
      ctx.drawImage=function(...args){orig.apply(this,args);window.__frames.push(performance.now())}
    })()`)
    const began=Date.now()
    await wait(2400)
    const to=await getFrame()
    const elapsed=Date.now()-began
    wc.removeListener('paint',measure)
    const displayed=await browser("delete document.querySelector('canvas').getContext('2d').drawImage;window.__frames")
    const gaps=displayed.slice(1).map((value,i)=>Math.round(value-displayed[i]))
    log('节目预览帧传输测量',{elapsed,paints:paints.length,displayed:displayed.length,maxGap:Math.max(0,...gaps),fps:Math.round(displayed.length*10000/elapsed)/10})
    assert('节目播放期间面板持续收到新画面',displayed.length>2)
    await snap('播放中')
    log('播放时帧号',[from,to,await state('s.playing')])
    for(const run of [browser,editor])log('按键',await run('[document.activeElement.tagName,window.__checkKeys]'))
    assert('按空格播放',to>from && await state('s.playing'))
    await key('Space')
    assert('按空格暂停',await state('!s.playing'))
    await key('Space')
    assert('外部跳转前处于播放中',await state('s.playing'))
    const moved=await call('call_tool',{name:'set_playhead',arguments:{frame:90}})
    await wait(750)
    assert('播放中从 Codex 跳转到指定帧并停稳',JSON.parse(moved.content[0].text).frame===90&&await getFrame()===90&&
      await state('!s.playing')&&await editor('window.__kbPreview.engine().lastPaintedFrame===90'))
    const before=await state('t.clips.map(c=>c.startFrame)')
    const sub=await at('document.querySelector(".clip.subtitle")')
    await mouse(sub,44)
    const after=await state('t.clips.map(c=>c.startFrame)')
    log('移动字幕前后',[before,after])
    assert('拖片段',String(before)!==String(after))
    await key('Z',['control'])
    assert('撤销移动',String(before)===String(await state('t.clips.map(c=>c.startFrame)')))
    await mouse(sub)
    const field=await at('document.querySelector(".prop-text textarea")')
    await mouse(field)
    await key('A',['control'])
    await browser('document.querySelector("#ime").dispatchEvent(new CompositionEvent("compositionend",{data:"编排示例"}))')
    await wait(200)
    log('输入结果',await editor('[document.activeElement.tagName,document.querySelector(".prop-text textarea")?.value]'))
    assert('中文输入提交',await editor('document.querySelector(".prop-text textarea")?.value==="编排示例"'))
    const select=await at('document.querySelector(".prop-text select")')
    await mouse(select)
    assert('属性下拉可见',await editor('!!document.querySelector("body>select")'))
    await key('Down')
    await key('Return')
    assert('下拉选择',await editor('!document.querySelector("body>select")&&document.querySelector(".prop-text select").selectedIndex>0'))
    assert('中文写入工程',await state('s.project.assets.some(a=>a.kind==="subtitle"&&a.name==="编排示例")'))
    await snap('中文与样式')
    const card=await at('document.querySelector(".motion-item[data-sel-key]")')
    const drop=await at('document.querySelectorAll(".tl-lane")[1]')
    await mouse(card,930-card.x,drop.y-card.y)
    await wait(300)
    await snap('素材拖入')
    assert('拖素材入轨',await state('t.clips.length===4'))
    await key('Z',['control'])
    assert('撤销素材',await state('t.clips.length===3'))
    await native('save_project',{path:project})
    const expected=await getFrame()
    // Windows 分数缩放时，取整后溢出一个像素曾让滚动条反复出现。
    for(const [width,height] of [[938,974],[1042,974],[820,900]]){
      ui.setContentSize(width,height)
      // 隐藏窗口可能只有 1 Hz 的合成时钟，先等新尺寸的引擎帧真正到达，
      // 再用独立计时器采样稳定期，避免把从宽屏切到窄屏的正常过渡算成振荡。
      const h=Math.round((height-36)*1100/width)
      assert('收到目标尺寸 '+width,await until(()=>browser('document.querySelector("canvas").width===1100&&document.querySelector("canvas").height==='+h)))
      const samples=await browser(`new Promise(resolve=>{
        const all=new Set(), main=document.querySelector('main'), c=document.querySelector('canvas')
        let n=0
        function read(){
          const r=c.getBoundingClientRect()
          all.add([r.left,r.top,r.width,r.height,main.scrollWidth-main.clientWidth,main.scrollHeight-main.clientHeight].join(','))
          if(++n===45)resolve([...all]);else setTimeout(read,32)
        }
        read()
      })`)
      log('尺寸采样 '+width,samples)
      assert('适应模式连续45次采样不抖动 '+width,samples.length===1&&samples[0].endsWith(',0,0'))
    }
    await wait(800)
    await snap('窄屏')
    await browser('location.reload()').catch(()=>{})
    await wait(1100)
    assert('重连保留现场',await until(ready)&&await getFrame()===expected&&await state('s.project.name==="多轨验收"'))
    await snap('重连')
    const name='工作台合成验收-'+Date.now()
    // 只测离屏合成，不创建任何发布任务或封面。仅作用于隔离自检配置。
    await editor('window.__kbPreview.settings().setAi({autoCover:false,autoCoverPicked:true})')
    const preview=await call('capture_preview',{timesSec:[3,6]})
    const frames=preview.content.filter(item=>item.type==='image')
    assert('合成预览返回两帧',frames.length===2)
    frames.forEach((item,i)=>fs.writeFileSync(path.join(p.temp,'节目预览'+(i?6:3)+'.jpg'),Buffer.from(item.data,'base64')))
    const exporting=call('export_video',{outputDir:path.join(p.home,'导出'),mode:'composite',name})
    // 记录任务失败，防止自检查看进度时出现未处理的异步拒绝。
    exporting.catch(()=>{})
    const running=await until(async()=>JSON.parse((await call('app_status',{})).content[0].text).正在导出,8000)
    assert('导出中可并行查询工作台状态',running)
    let closeAttempts=0
    const hold=e=>{closeAttempts++;e.preventDefault()}
    win.on('close',hold)
    try{
      await browser('document.querySelector("#exit").click();document.querySelector("#confirm").click()')
      const warned=await until(()=>browser('document.querySelector("#notice").textContent.includes("正在导出")'),3000)
      assert('导出时点退出会提醒且不会关闭引擎',warned&&closeAttempts===0)
    }finally{win.removeListener('close',hold)}
    let result=await exporting
    for(let i=0;i<10;i++){
      const info=JSON.parse(result.content[0].text)
      if(!info.running||!info.jobId)break
      result=await call('wait_job',{jobId:info.jobId})
    }
    log('export_video',result.content[0].text.slice(0,400))
    const file=path.join(p.home,'导出',name+'.mp4')
    assert('合成生成文件',fs.existsSync(file))
    media.verifyExport(p,file,log,assert)
    report.passed=true
  }catch(err){
    report.error=String(err.stack)
    await snap('错误时面板').catch(()=>{})
    log('面板状态',await browser('[document.visibilityState,document.querySelector("#veil")?.innerText,document.querySelector("canvas")?.width]').catch(()=>null))
  }finally{
    save()
    ui.destroy()
    win.destroy()
    app.exit(report.passed?0:1)
  }
}
module.exports={check}
