/** 只传本实例主窗口的可见像素及编辑输入。浏览器无法访问 IPC、MCP 密钥和本地文件路径。 */
const fs = require('node:fs')
const path = require('node:path')
const http = require('node:http')
const {randomBytes,randomInt} = require('node:crypto')
const {WebSocketServer,WebSocket} = require('ws')
const {app} = require('electron')

function serve(win, paths) {
  const wc = win.webContents
  const key = randomBytes(32).toString('hex')
  const id = randomBytes(16).toString('hex')
  let origin, client, lastImage, timer, waiting = 0, alive = false, suspended = false
  let width=1440, height=900, pressed = null, cursor='default'
  const resources = new Map([['/',['panel.html','text/html']], ['/panel.css',['panel.css','text/css']], ['/client.js',['client.js','text/javascript']]])
  const server = http.createServer((req,res)=>{
    res.setHeader('Cache-Control','no-store')
    res.setHeader('X-Content-Type-Options','nosniff')
    res.setHeader('Referrer-Policy','no-referrer')
    res.setHeader('Content-Security-Policy',"default-src 'none'; script-src 'self'; img-src 'self' blob: data:; style-src 'self'; connect-src 'self' "+origin.replace('http:','ws:')+"; base-uri 'none'; form-action 'none'; frame-ancestors 'none'")
    if(req.method!=='GET'||'http://'+req.headers.host!==origin){res.writeHead(403).end();return}
    if(req.url==='/health'){res.writeHead(200,{'Content-Type':'text/plain'}).end('jjgs9527/'+id);return}
    const file=resources.get(req.url)
    if(!file){res.writeHead(404).end();return}
    res.writeHead(200,{'Content-Type':file[1]+'; charset=utf-8'}).end(fs.readFileSync(path.join(__dirname,file[0])))
  })
  const wss=new WebSocketServer({noServer:true,maxPayload:32768,perMessageDeflate:false})
  server.on('upgrade',(req,sock,head)=>{
    if(req.url!=='/surface'||req.headers.origin!==origin||'http://'+req.headers.host!==origin ||
       req.headers['sec-websocket-protocol']!=='editor.'+key){
      sock.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n');return
    }
    wss.handleUpgrade(req,sock,head,ws=>wss.emit('connection',ws))
  })
  function send(obj) {
    if(client?.readyState===WebSocket.OPEN) client.send(JSON.stringify(obj))
  }
  // 每次只保留尚未发出的最后一帧。后台页或解码落后时避免堆积，静止后补发无损帧。
  function flush() {
    if(!lastImage||suspended||!client||client.readyState!==WebSocket.OPEN||waiting>=2) return
    const image=lastImage
    lastImage=null
    if(image.isEmpty()) return
    waiting++
    client.send(image.toJPEG(92))
    clearTimeout(timer)
    timer=setTimeout(()=>{
      if(!waiting&&!suspended&&client?.readyState===WebSocket.OPEN&&!lastImage){
        waiting++
        client.send(image.toPNG())
      }
    },240)
  }
  wc.setFrameRate(30)
  wc.on('paint',(_event,_dirty,image)=>{ if (client && !suspended){lastImage=image; flush()} })
  wc.on('cursor-changed',(_e,value)=>{cursor=value;send({cursor})})
  wc.on('render-process-gone',()=>send({error:'编辑器渲染进程已停止，请退出工作台后重新启动。'}))
  wc.on('did-finish-load',()=>{
    wc.focus()
    wc.invalidate()
    send({ready:true})
  })
  // 不转发 HTML、任意 IPC 或脚本。坐标归一化后在引擎实际大小内映射。
  const clip=(v,max)=>Math.min(max,Math.max(0,Math.round(Number(v)||0)))
  const buttons=['left','middle','right']
  const keys=/^(?:[a-z0-9,.\x2f;'\x5b\x5d\x5c\x60=\x2d]|F(?:[1-9]|1[0-2])|Tab|Space|Return|Enter|Backspace|Delete|Insert|Escape|Home|End|PageUp|PageDown|Left|Right|Up|Down|Shift|Alt|Control|Meta)$/i
  const knownMods=new Set(['shift','alt','control','meta','leftButtonDown','rightButtonDown','middleButtonDown','isAutoRepeat'])
  const heldKeys=new Set()
  // 文本、剪贴板、失焦和关闭都能跨进程。严格按收到的顺序处理，避免输入落到下一个控件。
  let tasks=Promise.resolve()
  function enqueue(run) {
    tasks=tasks.then(run).catch(error=>{
      if(!wc.isDestroyed())console.warn('工作台输入处理失败',error.message)
    })
  }
  async function release(closing=false) {
    if(wc.isDestroyed()||wc.isCrashed())return
    try{
      const reason=await wc.executeJavaScript(closing?'window.kbReleaseInput?.(true)':'window.kbReleaseInput?.(false)')
      if(closing && reason!=='') return reason || '编辑器正在启动，请在载入后重试。'
    }catch{
      if(closing)return '无法确认工程状态，请先保存再退出。'
    }finally{
      if(!wc.isDestroyed()&&!wc.isCrashed()){
        if(pressed) wc.sendInputEvent({...pressed,type:'mouseUp',modifiers:[]})
        for(const keyCode of heldKeys)wc.sendInputEvent({type:'keyUp',keyCode,modifiers:[]})
      }
      heldKeys.clear()
      pressed=null
    }
  }
  async function input(m) {
    if(!m||wc.isDestroyed()) return
    const type=m.type
    if(type==='ack'){
      if(!client.displayed){client.displayed=true;console.log('工作台面板已显示首帧',width,height)}
      waiting=Math.max(0,waiting-1);flush();return
    }
    if(type==='redraw'){if(!suspended)wc.invalidate();return}
    if(type==='resize'){
      const w=Math.max(1100,clip(m.width,2560)),h=Math.max(720,clip(m.height,1800))
      if(w===width && h===height)return
      width=w
      height=h
      clearTimeout(timer)
      lastImage=null
      win.setContentSize(width,height)
      ;[width,height]=win.getContentSize()
      console.log('工作台画面尺寸',width,height)
      send({width,height,cursor})
      wc.invalidate()
      return
    }
    if(type==='visible'){
      suspended=!m.value
      if(suspended){
        lastImage=null
        clearTimeout(timer)
        wc.stopPainting()
        await release()
      } else {wc.startPainting();wc.focus();wc.invalidate()}
      return
    }
    if(type==='blur')return release()
    if(type==='exit'){
      const reason=await release(true)
      if(reason)send({notice:reason})
      else if(!win.isDestroyed())win.close()
      return
    }
    if(type==='text' && typeof m.value==='string'){
      // 离屏窗口没有系统 IME 焦点。仅向当前文本控件提交已选定的候选词，保留浏览器撤销栈。
      const commit = value => {
        const el=document.activeElement
        if(!el?.matches('textarea,input,[contenteditable=true]')||el.disabled||el.readOnly)return
        if(el.setRangeText && el.selectionStart!==null){
          const before=el.value,start=el.selectionStart,end=el.selectionEnd
          // 用同一个词替换选区，值不变也可能已成功。不能在选区折叠后再插入一遍。
          if(document.execCommand('insertText',false,value)||el.value!==before||
             el.selectionStart!==start||el.selectionEnd!==end)return
          el.setRangeText(value,start,end,'end')
          el.dispatchEvent(new InputEvent('input',{bubbles:true,data:value,inputType:'insertText'}))
        }else document.execCommand('insertText',false,value)
      }
      await wc.executeJavaScript('('+commit.toString()+')('+JSON.stringify(m.value)+')').catch(()=>send({notice:'文字提交失败，请重新选择输入框。'}))
      return
    }
    const modifiers=Array.isArray(m.mods)?m.mods.filter(v=>knownMods.has(v)).slice(0,9):[]
    if(type==='keyDown'||type==='keyUp'||type==='char'){
      if(typeof m.key!=='string'||!(type==='char'?m.key.length===1:keys.test(m.key))) return
      const down=type==='keyDown'
      if(down && modifiers.includes('control') && !modifiers.includes('shift') && !modifiers.includes('alt')){
        const op=({c:'copy',x:'cut',v:'paste',a:'selectAll'})[m.key.toLowerCase()]
        if(op) {
          // 时间线拥有自己的复制/粘贴；只有文本输入框使用系统剪贴板。
          const isText=await wc.executeJavaScript("document.activeElement?.matches('input,textarea,[contenteditable=true]')")
          if(wc.isDestroyed())return
          if(isText){wc[op]();return}
        }
      }
      if(down)heldKeys.add(m.key)
      if(type==='keyUp'&&!heldKeys.delete(m.key))return
      wc.sendInputEvent({type,keyCode:m.key,modifiers})
      return
    }
    const x=clip(m.x*width,width-1),y=clip(m.y*height,height-1)
    if(type==='mouseWheel'){
      wc.sendInputEvent({type,x,y,modifiers,deltaX:Math.trunc(Math.max(-3000,Math.min(3000,m.dx||0))),
        deltaY:Math.trunc(Math.max(-3000,Math.min(3000,m.dy||0))),canScroll:true})
    } else if(['mouseMove','mouseDown','mouseUp','mouseLeave'].includes(type)){
      const button=buttons[m.button]||'left'
      const evt={type,x,y,button,modifiers,clickCount:type==='mouseMove'?0:Math.min(3,Math.max(1,m.count|0))}
      if(type==='mouseDown'){wc.focus();pressed=evt}
      if(type==='mouseMove'&&pressed) pressed={...pressed,x,y}
      if(type==='mouseUp'){
        if(!pressed)return
        pressed=null
      }
      wc.sendInputEvent(evt)
    }
  }
  wss.on('connection',ws=>{
    clearTimeout(timer)
    if(client){enqueue(()=>release());client.close(4001,'moved')}
    client=ws
    waiting=0;lastImage=null;suspended=false;alive=true
    ws.on('message',(buf,binary)=>{
      if(client!==ws||binary)return
      let message
      try{message=JSON.parse(buf.toString())}catch{return}
      if(message?.type==='ack'){
        if(!wc.isDestroyed())void input(message)
        return
      }
      enqueue(()=>{
        if(client!==ws&&['resize','visible','exit'].includes(message?.type))return
        return input(message)
      })
    })
    ws.on('error',()=>ws.terminate())
    ws.on('pong',()=>{if(client===ws)alive=true})
    ws.on('close',()=>{
      if(client!==ws) return
      enqueue(()=>release())
      console.log('工作台标签已断开')
      client=null
      lastImage=null
      clearTimeout(timer)
      if(!wc.isDestroyed()) wc.stopPainting()
    })
    wc.startPainting()
    wc.focus()
    send({width,height,cursor,ready:!wc.isLoadingMainFrame()})
    wc.invalidate()
  })
  const pulse=setInterval(()=>{
    if(!client)return
    if(!alive)client.terminate()
    else{alive=false;client.ping()}
  },12000)
  // 有些系统会把 2049 等浏览器禁用端口分给 listen(0)。仅在动态高端口内分配。
  let retries=16
  function listen() {
    server.listen(randomInt(49152,65536),'127.0.0.1')
  }
  function failed(error) {
    if (['EADDRINUSE','EACCES'].includes(error.code) && retries-- > 0) return listen()
    console.error('无法启动本地工作台', error.code)
    app.exit(1)
  }
  server.on('error',failed)
  server.once('listening',()=>{
    server.off('error',failed)
    const port=server.address().port
    origin='http://127.0.0.1:'+port
    fs.writeFileSync(paths.link, JSON.stringify({port,key,id,pid:process.pid,protocol:paths.protocol,version:paths.version}),{mode:0o600})
    if(paths.test)require('./check.cjs').check(win,origin+'/#'+key,paths,id)
  })
  listen()
  win.once('closed',()=>{
    clearInterval(pulse)
    clearTimeout(timer)
    client?.close(4002,'shutdown')
    wss.close()
    server.close()
    try{if(JSON.parse(fs.readFileSync(paths.link,'utf8')).id===id)fs.unlinkSync(paths.link)}catch{}
    if(!paths.test)app.quit()
  })
}
module.exports={serve}
