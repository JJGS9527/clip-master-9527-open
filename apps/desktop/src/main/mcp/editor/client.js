'use strict'
const $=s=>document.querySelector(s)
const view=$('main'), surface=$('#surface'), canvas=$('canvas'), ctx=canvas.getContext('2d',{alpha:false}), ime=$('#ime')
let ws, zoom=0, remoteW=1440, remoteH=900,  resizeTimer, first=false, pointer=null
function send(type, data={}) {
  if(ws?.readyState===1)ws.send(JSON.stringify({type,...data}))
}
function status(title,detail,retry=false){
  $('#live').className=title?'':'ok'
  $('#live').textContent=title?'未连接':'本机已连接'
  $('#veil').hidden=!title
  if(title){
    $('#veil strong').textContent=title
    $('#veil span').textContent=detail
    $('#retry').hidden=!retry
  }
}
let noticeTimer
function notice(message){
  clearTimeout(noticeTimer)
  const box=$('#notice')
  box.textContent=message
  box.hidden=false
  noticeTimer=setTimeout(()=>{box.hidden=true},5000)
}
function fit(){
  view.classList.toggle('zoomed',!!zoom)
  const box=view.getBoundingClientRect()
  const w=Math.floor(box.width), h=Math.floor(box.height)
  const scale=zoom || Math.min(w/remoteW,h/remoteH)
  surface.style.width=Math.round(remoteW*scale)+'px'
  surface.style.height=Math.round(remoteH*scale)+'px'
  $('#percent').textContent=Math.round(scale*100)+'%'
  $('#fit').classList.toggle('on',!zoom)
  return scale
}
let requestedSize=''
function resize(){
  clearTimeout(resizeTimer)
  fit()
  if(zoom)return
  resizeTimer=setTimeout(()=>{
    const box=view.getBoundingClientRect()
    const w=Math.floor(box.width), h=Math.floor(box.height)
    if(zoom||w<5||h<5||ws?.readyState!==1)return
    const k=Math.max(1,1100/w,720/h)
    const width=Math.round(w*k), height=Math.round(h*k)
    if(requestedSize===width+'x'+height)return
    requestedSize=width+'x'+height
    send('resize',{width,height})
  },100)
}
let resizeFrame=0
new ResizeObserver(()=>{cancelAnimationFrame(resizeFrame);resizeFrame=requestAnimationFrame(resize)}).observe(view,{box:'border-box'})
$('#fit').onclick=()=>{zoom=0;resize();focusEditor()}
for(const [id,step] of [['#plus',.125],['#minus',-.125]]) $(id).onclick=()=>{
  zoom=Math.max(.20,Math.min(2,fit()+step))
  fit();focusEditor()
}
$('#expand').onclick=async()=>{
  try {if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}
  catch {notice('当前面板无法切换全屏，可用 Codex 全视图或右上角的放大按钮。')}
  focusEditor()
}
document.onfullscreenchange=()=>{$('#expand').textContent=document.fullscreenElement?'还原':'全屏';resize()}
$('#help').onclick=()=>$('#tips').showModal()
$('#exit').onclick=()=>{
  if(ws?.readyState!==WebSocket.OPEN){notice('工作台已断开。');return}
  $('#leave').showModal()
}
$('#confirm').onclick=()=>send('exit')
$('#retry').onclick=()=>{connect()}
function focusEditor(){if(!$('dialog[open]'))ime.focus({preventScroll:true})}
for(const d of document.querySelectorAll('dialog'))d.onclose=focusEditor
let frameNo=0,drawn=0
const cursors={pointer:'default',hand:'pointer',ibeam:'text',cross:'crosshair',move:'move',grab:'grab',grabbing:'grabbing',wait:'wait','not-allowed':'not-allowed','column-resize':'col-resize','row-resize':'row-resize','east-west-resize':'ew-resize','north-south-resize':'ns-resize','east-resize':'e-resize','south-resize':'s-resize','west-resize':'w-resize','north-resize':'n-resize'}
function connect(){
  if(ws && ws.readyState<2)return
  first=false
  const s=ws=new WebSocket('ws://'+location.host+'/surface','clip-editor.v1')
  s.onopen=()=>{requestedSize='';resize()}
  s.onmessage=async e=>{
    if(ws!==s)return
    if(typeof e.data==='string'){
      const msg=JSON.parse(e.data)
      if(msg.compare)status('核对配对码  '+msg.compare,'确认是本人发起的连接，核对桌面软件上的数字后再允许。')
      if(msg.ready)send('visible',{value:!document.hidden})
      if(msg.paused){
        drawn=++frameNo
        first=false
        ctx.clearRect(0,0,canvas.width,canvas.height)
        status('请在桌面软件完成弹窗操作','关闭弹窗后自动恢复')
      }
      if(msg.notice)notice(msg.notice)
      if(msg.error)status('工作台中断',msg.error,true)
      if(msg.width&&msg.height){remoteW=msg.width;remoteH=msg.height;fit()}
      if(msg.cursor)canvas.style.cursor=cursors[msg.cursor]||'default'
      return
    }
    const seq=++frameNo
    try{
      const image=await createImageBitmap(e.data)
      if(ws===s&&s.readyState===WebSocket.OPEN&&seq>drawn){
        drawn=seq
        if(canvas.width!==image.width||canvas.height!==image.height){canvas.width=image.width;canvas.height=image.height}
        ctx.drawImage(image,0,0)
        if(!first){first=true;status();focusEditor()}
        send('ack')
      }
      image.close()
    } catch {
      if(ws===s)send('redraw')
    }
  }
  s.onclose=e=>{
    if(s!==ws)return
    pointer=null
    last=null
    ctx.clearRect(0,0,canvas.width,canvas.height)
    status('工作台已断开','如需再次连接，请让 Codex 重新打开剪辑工作台。')
  }
}
function mods(e){
  const v=[]
  for(const [input,name] of [['ctrlKey','control'],['metaKey','meta'],['altKey','alt'],['shiftKey','shift'],['repeat','isAutoRepeat']]) if(e[input])v.push(name)
  if(e.buttons&1)v.push('leftButtonDown')
  if(e.buttons&2)v.push('rightButtonDown')
  if(e.buttons&4)v.push('middleButtonDown')
  return v
}
function pos(e){
  const r=canvas.getBoundingClientRect()
  return {x:(e.clientX-r.left)/r.width,y:(e.clientY-r.top)/r.height,button:e.button,mods:mods(e)}
}
let last, count=1
canvas.onpointerdown=e=>{
  e.preventDefault()
  if(pointer!==null||!e.isPrimary||e.button!==0)return
  pointer=e.pointerId
  canvas.setPointerCapture(pointer)
  if(last&&last.button===e.button&&e.timeStamp-last.timeStamp<480&&Math.hypot(e.clientX-last.clientX,e.clientY-last.clientY)<5) count=count%3+1
  else count=1
  last=e
  ime.style.left=Math.max(0,e.offsetX-1)+'px'
  ime.style.top=Math.max(0,e.offsetY-1)+'px'
  focusEditor()
  send('mouseDown',{...pos(e),count})
}
canvas.onpointermove=e=>{
  if(e.isPrimary&&(pointer===null||pointer===e.pointerId))send('mouseMove',{...pos(e),button:last?.button||0})
}
canvas.onpointerup=e=>{
  if(pointer!==e.pointerId)return
  send('mouseUp',{...pos(e),count})
  pointer=null
}
canvas.onpointerleave=e=>{if(pointer===null)send('mouseLeave',pos(e))}
function releaseInput(){
  pointer=null
  last=null
  send('blur')
}
canvas.onpointercancel=window.onblur=releaseInput
canvas.onlostpointercapture=e=>{if(e.pointerId===pointer)releaseInput()}
canvas.oncontextmenu=e=>e.preventDefault()
canvas.addEventListener('wheel',e=>{
  if(zoom&&e.altKey)return
  e.preventDefault()
  const mul=e.deltaMode===1?28:e.deltaMode===2?300:1
  send('mouseWheel',{...pos(e),dx:-e.deltaX*mul,dy:-e.deltaY*mul})
},{passive:false})
const keyMap={' ':'Space',ArrowLeft:'Left',ArrowRight:'Right',ArrowUp:'Up',ArrowDown:'Down',Home:'Home',End:'End'}
function keyboard(e){
  if(e.isComposing||e.keyCode===229||e.key==='Process'||e.key==='Dead')return
  if(e.altKey||e.ctrlKey||e.metaKey||e.shiftKey)return
  const key=keyMap[e.key]||e.key
  if(!['Space','Left','Right','Up','Down','Home','End'].includes(key))return
  e.preventDefault()
  send(e.type==='keydown'?'keyDown':'keyUp',{key})
}
ime.onkeydown=ime.onkeyup=keyboard
ime.oninput=()=>{ime.value=''}
document.onvisibilitychange=()=>{
  if(document.hidden){pointer=null;last=null}
  send('visible',{value:!document.hidden})
  if(!document.hidden)resize()
}
connect()
