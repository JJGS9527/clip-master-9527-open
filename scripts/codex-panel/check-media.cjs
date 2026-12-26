/** 自检使用程序生成的移动色卡与测试音，全部文件写入隔离目录。 */
const fs=require('node:fs')
const path=require('node:path')
const {spawnSync}=require('node:child_process')

function ffmpegBin(p) {
  const root=process.env.KB_OPEN_LIB_ROOT || path.join(p.root,'库')
  const dirs=fs.existsSync(root) ? fs.readdirSync(root).filter(d=>/^ffmpeg-/i.test(d)).map(d=>path.join(root,d,'bin')) : []
  const bin=dirs.find(d=>['ffmpeg.exe','ffprobe.exe'].every(f=>fs.existsSync(path.join(d,f))))
  if(!bin)throw Error('请在仓库根目录执行 npm run setup:ffmpeg，然后重试')
  return bin
}
function makeClip(p) {
  const file=path.join(p.temp,'open-testsrc.mp4')
  const r=spawnSync(path.join(ffmpegBin(p),'ffmpeg.exe'),[
    '-nostdin','-v','error','-y','-f','lavfi','-i','testsrc2=size=1280x720:rate=30:duration=16',
    '-f','lavfi','-i','sine=frequency=440:sample_rate=48000:duration=16',
    '-c:v','libopenh264','-b:v','4M','-g','30','-pix_fmt','yuv420p','-c:a','aac','-ac','2',file
  ],{cwd:p.temp,windowsHide:true,timeout:120000})
  if(r.error||r.status!==0)throw r.error||Error(r.stderr.toString().slice(0,300))
  return file
}

async function source({at,mouse,editor,key,until,snap,assert,log,state,getFrame,wait}){
  const tab=name=>at('[...document.querySelectorAll(".flexlayout__tab_button")].find(b=>b.textContent.includes("'+name+'"))')
  const initial=await getFrame()
  await mouse(await at('document.querySelector(".motion-item[data-sel-key][title*=\'open-testsrc\']")'))
  await mouse(await tab('源预览'))
  const time=()=>editor('document.querySelector(".monitor--source .tc--scrub")?.textContent')
  assert('源预览已打开',await until(()=>editor('document.querySelector(".monitor--source")?.offsetWidth>0'),4000))
  await mouse(await at('document.querySelector(".monitor--source canvas")'))
  const start=await time()
  await key('Right')
  const step=await time()
  await key('Space')
  const moved=await until(async()=>step!==await time(),3000)
  await wait(600)
  await snap('源预览')
  const playing=await time()
  await key('Space')
  const paused=await time()
  await wait(350)
  const stopped=await time()
  log('源预览时间码',{start,step,playing,paused,stopped,program:await getFrame()})
  assert('源预览逐帧、播放和暂停独立于节目时间线',step!==start && moved && stopped===paused &&
      await getFrame()===initial && await state('!s.playing'))
  const markers=()=>state('s.project.assets.find(a=>a.kind==="video").sourceMarkers?.length||0')
  const before=await markers()
  await key('M',['shift'])
  const after=await markers()
  if(after>before)await key('Delete')
  log('素材标记',[before,after,await markers()])
  assert('添加及删除素材标记不影响轨道',after===before+1 && await markers()===before && await state('t.clips.length===3'))
  await mouse(await tab('节目预览'))
}

// 检查真正编码出的成片，避免只有空文件或只生成视频而缺少原声也判作成功。
function verifyExport(p,file,log,assert){
  const bin=ffmpegBin(p)
  function run(cmd,args){
    const r=spawnSync(path.join(bin,cmd+'.exe'),['-v','error',...args],{cwd:p.temp,windowsHide:true,timeout:60000,maxBuffer:1024*1024})
    if(r.error||r.status!==0)throw r.error||Error(r.stderr.toString().slice(0,300))
    return r.stdout
  }
  const probe=JSON.parse(run('ffprobe',['-show_entries','format=duration,size:stream=codec_name,codec_type,width,height,nb_frames,avg_frame_rate,sample_rate,channels,duration','-of','json',file]))
  const v=probe.streams.find(s=>s.codec_type==='video'),a=probe.streams.find(s=>s.codec_type==='audio')
  log('成片参数',{file,...probe})
  assert('导出 1920×1080、30 fps、360 帧',v?.width===1920&&v?.height===1080&&v?.avg_frame_rate==='30/1'&&Number(v?.nb_frames)===360)
  assert('音视频均为 12 秒且时长一致',!!a&&Math.abs(Number(v.duration)-12)<0.034&&Math.abs(Number(a.duration)-12)<0.06)
  const pcm=run('ffmpeg',['-nostdin','-i',file,'-vn','-ac','1','-ar','8000','-f','s16le','pipe:1'])
  let energy=0
  for(let i=0;i<pcm.length;i+=2)energy+=pcm.readInt16LE(i)**2
  const rms=Math.round(Math.sqrt(energy/(pcm.length/2)))
  const decoded=run('ffmpeg',['-nostdin','-i',file,'-an','-vf','fps=1,scale=32:18','-pix_fmt','gray','-f','rawvideo','pipe:1'])
  const size=32*18
  let delta=0
  for(let k=size;k<decoded.length;k++)delta+=Math.abs(decoded[k]-decoded[k-size])
  const change=Math.round(delta/Math.max(1,decoded.length-size)*100)/100
  const samples={rms,decodedFrames:decoded.length/size,averageDifference:change}
  log('逐秒解码检测',samples)
  assert('导出画面持续变化且原声音轨非静音',rms>10&&change>1&&decoded.length===12*size)
  fs.writeFileSync(path.join(p.temp,'合成验收.json'),JSON.stringify({file,...probe,samples},null,2))
}

async function verifyPosition({p,editor,state,ui,ready,wait,until,log,assert,snap,url,call}){
  const file=path.join(p.home,'工程','重连定位测试.jjgs9527')
  if(!p.test||!fs.existsSync(file))throw Error('请先在隔离自检的工程目录放置重连定位测试工程')
  const observe=()=>editor(`(()=>{
    const probe=window.__kbPreview, engine=probe.engine(), s=probe.state()
    return {store:s.playheads[s.project.activeTimelineId],clock:engine.clock.frame,last:engine.lastPaintedFrame,
      draws:probe.paints().slice(-5).map(p=>[p.frame,p.clock,p.reason])}
  })()`)
  assert('编辑器就绪',await until(()=>editor('!!window.__kbPreview?.engine()'),30000))
  await call('open_project',{path:file})
  await call('call_tool',{name:'set_playhead',arguments:{frame:152}})
  await wait(2200)
  const initial=await observe()
  log('连接前',initial)
  await ui.loadURL(url)
  assert('连接后显示首帧',await until(ready,10000))
  await wait(2000)
  const connected=await observe()
  log('连接后',connected)
  await snap('接管后暂停画面')
  const rounds=[]
  for(const frame of [152,84,103,152]){
    // 同一事件循环内完成替换和定位，稳定覆盖 React 的工程恢复副作用还没有执行的时序。
    await editor(`(()=>{
      const probe=window.__kbPreview,s=probe.state()
      probe.clearPaints()
      s.setProject(s.project)
      probe.state().setPlayhead(${frame})
    })()`)
    await wait(1600)
    const sample=await observe()
    rounds.push(sample)
    log('重新载入后跳转 '+frame,sample)
  }
  await snap('快速定位后暂停画面')
  assert('播放头、预览时钟及合成帧一致',[initial,connected,...rounds].every((s,i)=>s.store===[152,152,152,84,103,152][i]&&s.store===s.clock&&s.store===s.last))
  await state('s.requestPlay(true)')
  assert('节目开始播放',await until(()=>editor('window.__kbPreview.engine().clock.playing'),3500))
  await wait(400)
  const response=await call('call_tool',{name:'set_playhead',arguments:{frame:84}})
  await wait(1150)
  const after=await observe()
  const playing=await state('s.playing')
  if(playing)await state('s.requestPlay(false)')
  log('播放中由外部定位',{response:response.content[0].text.slice(0,120),playing,after})
  assert('播放中定位保持指定画面',!playing&&after.store===84&&after.clock===84&&after.last===84)
}

module.exports={makeClip,source,verifyExport,verifyPosition}
