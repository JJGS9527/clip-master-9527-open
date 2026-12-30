/** 面板操作回归。仅在自检引擎里跑，所有改动使用本轮测试工程。 */
const fs=require('node:fs')
const path=require('node:path')
const {BrowserWindow, dialog}=require('electron')
module.exports=async function runLogic(t){
  const {win,url,p,ui,panel,browser,editor,state,until,snap,at,mouse,key,log,ready,project,getFrame,wait,call}=t
  if(!p.test || !project.startsWith(p.home+path.sep))throw Error('需要独立的测试工程')
  const results=[]
  const repeat=Math.min(12,Math.max(0,Number(process.env.KB_PANEL_RECONNECT_ROUNDS)||0))
  const test=async(name,run)=>{
    if(repeat&&!name.includes('关闭标签'))return
    const data={name}
    const inspect=value=>{data.detail=value}
    try{data.ok=!!(await run(inspect))}catch(error){data.error=String(error.message).slice(0,300);data.ok=false}
    results.push(data);log(name,data)
  }
  const disk=()=>JSON.parse(fs.readFileSync(project,'utf8'))
  // Splitting or duplicating a subtitle can leave its original asset in the bin.
  // Verify the subtitle actually referenced on the active timeline, including on disk.
  const activeSubtitleName=project=>{
    const current=project.timelines.find(item=>item.id===project.activeTimelineId)
    const clips=new Set(current?.clips.map(c=>c.assetId))
    return project.assets.find(asset=>asset.kind==='subtitle'&&clips.has(asset.id))?.name
  }
  const savedName=()=>activeSubtitleName(disk())
  const subName=()=>state('('+activeSubtitleName.toString()+')(s.project)')
  const dirty=async()=>JSON.parse((await call('app_status',{})).content[0].text).工程.有未保存修改
  const len=()=>state('t.clips.length')
  const selectSub=async()=>mouse(await at('document.querySelector(".clip.subtitle")'))
  const focusSub=async()=>{
    await selectSub()
    await mouse(await at('document.querySelector(".prop-text textarea")'))
    if(!await until(()=>editor('document.activeElement === document.querySelector(".prop-text textarea")'),1600))throw Error('无法聚焦字幕')
    await key('A',['control'])
  }
  const typeZh=async text=>{
    await browser('document.querySelector("#ime").dispatchEvent(new CompositionEvent("compositionend",{data:'+JSON.stringify(text)+'}))')
    await wait(170)
  }
  const leaveField=async()=>mouse(await at('document.querySelector(".prop-text span")'))
  const lockDialogs=dialog.showMessageBox
  const dialogs=[]
  let confirmSave=false
  dialog.showMessageBox=async(...args)=>{
    const payload=args[args.length-1]
    dialogs.push({title:payload.title,owned:args[0]===win})
    const accept=confirmSave&&payload.title==='还有未保存的修改'
    return {response:accept?0:(payload.cancelId??payload.buttons.length-1),checkboxChecked:false}
  }
  let aux
  try {
    await test('打开后立即显示节目预览',async detail=>{
      const selected=await editor('[...document.querySelectorAll(".flexlayout__tab_button--selected")].map(n=>n.textContent)')
      detail(selected)
      return selected.some(s=>s.includes('节目预览'))
    })
    await test('逐帧前进与后退',async detail=>{
      await mouse(await at('document.querySelector(".playhead-head")'),96)
      const a=await getFrame()
      await key('Right')
      const b=await getFrame()
      await key('Left')
      const c=await getFrame()
      detail([a,b,c])
      return a>0&&b===a+1&&c===a
    })
    await test('分割、撤销、重做',async detail=>{
      await selectSub()
      const a=await len()
      await key('S')
      const b=await len()
      await key('Z',['control'])
      const c=await len()
      await key('Y',['control'])
      const d=await len()
      if(d>a)await key('Z',['control'])
      detail([a,b,c,d])
      return b===a+1&&c===a&&d===b
    })
    await test('快捷键复制粘贴时间线片段',async detail=>{
      await selectSub()
      if(!await editor('document.activeElement.matches("section.tl")'))throw Error('焦点不在时间线上')
      const before=await len()
      await key('C',['control'])
      await key('V',['control'])
      const after=await len()
      if(after>before)await key('Z',['control'])
      detail([before,after])
      return after===before+1 && await len()===before
    })
    await test('中英文、数字和换行',async detail=>{
      await focusSub()
      await key('A')
      await key('2')
      await key('Return')
      await typeZh('试写')
      const text=await editor('document.querySelector(".prop-text textarea").value')
      detail(text)
      await leaveField()
      return text.toLowerCase()==='a2\n试写'
    })
    await test('输入后直接 Ctrl+S 并回读工程',async detail=>{
      await focusSub()
      await typeZh('键盘保存')
      await key('S',['control'])
      const written=await until(()=>savedName()==='键盘保存',2500)
      detail({written: savedName(),inMemory:await subName(),dirty:await dirty()})
      return written && !await dirty()
    })
    await test('输入后直接调用原生保存接口',async detail=>{
      await focusSub()
      await typeZh('接口保存')
      await call('save_project',{})
      detail({written:savedName(),inMemory:await subName(),dirty:await dirty()})
      const passed=savedName()==='接口保存' && !await dirty()
      await leaveField()
      return passed
    })
    await test('移出工作台焦点后提交最后一次输入',async detail=>{
      await focusSub()
      await typeZh('切到对话')
      await browser("window.dispatchEvent(new Event('blur'))")
      await wait(250)
      const name=await subName()
      detail(name)
      await leaveField()
      return name==='切到对话'
    })
    await test('只读查询保留正在输入的字幕和选区',async detail=>{
      await focusSub()
      await typeZh('保留选区')
      await key('A',['control'])
      await call('app_status',{})
      await call('read_timeline',{})
      const selection=await editor('(()=>{const e=document.activeElement;return [e.tagName,e.value,e.selectionStart,e.selectionEnd]})()')
      detail(selection)
      await leaveField()
      return selection.join('|')==='TEXTAREA|保留选区|0|4'
    })
    await test('快速全选、输入、保存按顺序生效',async detail=>{
      await focusSub()
      await browser(`(()=>{
        const el=document.querySelector('#ime')
        const ctrl=key=>{for(const type of ['keydown','keyup'])el.dispatchEvent(new KeyboardEvent(type,{key,code:'Key'+key.toUpperCase(),ctrlKey:true}))}
        for(const data of ['快速一','快速二','快速三']){
          ctrl('a')
          el.dispatchEvent(new CompositionEvent('compositionend',{data}))
        }
        ctrl('s')
      })()`)
      const written=await until(()=>savedName()==='快速三',3000)
      detail({file:savedName(),memory:await subName()})
      return written&&await subName()==='快速三'
    })
    await test('相同文字替换选区不会重复',async detail=>{
      await focusSub()
      const original=await subName()
      await typeZh(original)
      const text=await editor('document.querySelector(".prop-text textarea").value')
      await leaveField()
      detail({original,text})
      return text===original
    })
    await test('字幕未失焦时取消新建和打开仍保留原工程',async detail=>{
      await call('save_project',{})
      const initial=savedName(),start=dialogs.length
      await focusSub()
      await typeZh('取消切换')
      const reject=async(name,args)=>{
        try{await call(name,args);return false}catch{return true}
      }
      const refusedNew=await reject('new_project',{name:'不应切换'})
      const refusedOpen=refusedNew&&await reject('open_project',{path:project})
      const intact=await state('s.projectFilePath')===project&&await subName()==='取消切换'
      const prompts=dialogs.slice(start)
      detail({refusedNew,refusedOpen,intact,prompts})
      if(!intact)await call('open_project',{path:project})
      return refusedNew&&refusedOpen&&intact&&savedName()===initial&&await dirty()&&
        prompts.length===2&&prompts.every(d=>d.title==='还有未保存的修改'&&!d.owned)
    })
    await test('写入失败后原文件及未保存标记保持不变',async detail=>{
      const before=savedName()
      await focusSub()
      await typeZh('不能丢的字幕')
      // 把现有的隔离测试文件当目录，确定写入会失败，不改权限或用户文件。
      let rejected=false
      try{await call('save_project',{path:path.join(project,'测试写入失败.jjgs9527')})}catch{rejected=true}
      const intact=before===savedName()&&await state('s.projectFilePath')===project
      const kept=await subName()==='不能丢的字幕'&&await dirty()
      detail({rejected,intact,kept})
      return rejected&&intact&&kept
    })
    await test('属性下拉可用鼠标选择',async detail=>{
      await selectSub()
      const select=await at('document.querySelector(".prop-text select")')
      await mouse(select)
      const option=await at('document.querySelector("body>select option:nth-child(2)")')
      await mouse(option)
      const result=await editor('[!!document.querySelector("body>select"),document.querySelector(".prop-text select")?.selectedIndex]')
      detail(result)
      if(result[0])await key('Escape')
      return !result[0]&&result[1]===1
    })
    await test('面板放大、回到适应后拖动仍准确',async detail=>{
      await browser('document.querySelector("#plus").click()')
      await wait(250)
      const pt=await at('document.querySelector(".playhead-head")')
      const scale=await browser('document.querySelector("canvas").getBoundingClientRect().width/document.querySelector("canvas").width')
      const prev=await getFrame()
      await mouse(pt,Math.round(48*scale))
      const moved=await getFrame()-prev
      await browser('document.querySelector("#fit").click()')
      await wait(300)
      detail({scale,moved})
      return Math.abs(moved-24)<=1
    })
    await test('同一素材与目标位置允许正常落轨',async detail=>{
      const start=await at('document.querySelector(".motion-item[data-sel-key]")')
      const target=await at('document.querySelectorAll(".tl-lane")[1]')
      const before=await len()
      await mouse(start,930-start.x,target.y-start.y)
      const after=await len()
      if(after>before)await key('Z',['control'])
      detail({before,after})
      return after===before+1&&await len()===before
    })
    await test('取消素材拖放不会落轨',async detail=>{
      const start=await at('document.querySelector(".motion-item[data-sel-key]")')
      const target=await at('document.querySelectorAll(".tl-lane")[1]')
      const before=await len()
      const watchDrag=`(()=>{
        window.__dragCheck=[]
        window.__dragTrace={}
        const controller=window.__dragEvents=new AbortController()
        for(const name of ['mousedown','dragstart','pointermove','mousemove','dragover','drop','dragend']){
          window.addEventListener(name,e=>{
            if(!['pointermove','mousemove'].includes(name)&&!window.__dragCheck.includes(name))window.__dragCheck.push(name)
            const prev=window.__dragTrace[name]
            window.__dragTrace[name]={n:(prev?.n||0)+1,x:e.clientX,y:e.clientY,buttons:e.buttons}
          },{capture:true,signal:controller.signal})
        }
      })()`
      await editor(watchDrag)
      await browser(watchDrag)
      panel.sendInputEvent({type:'mouseMove',...start})
      await wait(65)
      panel.sendInputEvent({type:'mouseDown',...start,button:'left',clickCount:1})
      await until(()=>editor('window.__dragCheck.includes("mousedown")'),1000)
      // 先越过卡片内的拖放阈值，再跨面板移动，确保本次确实开始拖放。
      panel.sendInputEvent({type:'mouseMove',button:'left',modifiers:['leftButtonDown'],x:start.x+12,y:start.y})
      await until(()=>editor('window.__dragCheck.includes("dragstart")'),800)
      for(let i=1;i<=10;i++){
        await wait(28)
        panel.sendInputEvent({type:'mouseMove',button:'left',modifiers:['leftButtonDown'],x:Math.round(start.x+(930-start.x)*i/10),y:Math.round(start.y+(target.y-start.y)*i/10)})
      }
      // 隐藏的 Chromium 可能合并移动事件，等内层编辑器真正收到末端坐标。
      const arrived=await until(()=>editor('window.__dragTrace.dragover?.x===930'),3500)
      const beforeCancel=await editor('window.__dragCheck.slice()')
      const trace=await editor('window.__dragTrace')
      const outer=await browser('window.__dragTrace')
      // 还要等蓝色素材标签确实传回浏览器的画布，避免截到上一帧。
      const marker=await editor(`(()=>{
        const tag=[...document.body.children].find(el=>el.style.zIndex==='2147483647'&&el.style.pointerEvents==='none')
        const rect=tag?.getBoundingClientRect()
        return rect && {left:Math.round(rect.left),top:Math.round(rect.top)}
      })()`)
      const painted=!!marker&&await until(()=>browser(`(()=>{
        const ctx=document.querySelector('canvas').getContext('2d')
        const pixels=ctx.getImageData(${marker.left+3},${marker.top+1},50,4).data
        let blue=0
        for(let i=0;i<pixels.length;i+=4)if(pixels[i+2]-pixels[i]>65&&pixels[i+2]>100)blue++
        return blue>90
      })()`),4000)
      // capturePage 读的是已合成的窗口，隐藏时可能比画布迟一个合成周期。
      const captured=painted&&await until(async()=>{
        const shot=await panel.capturePage()
        const {width,height}=shot.getSize()
        const pixels=shot.toBitmap()
        const stride=Math.round(Math.sqrt(pixels.length/(4*width*height)))
        const px=Math.round((outer.pointermove.x+18)*stride)
        const py=Math.round((outer.pointermove.y+15)*stride)
        const offset=(py*width*stride+px)*4
        if(!(pixels[offset]>100 && pixels[offset]-pixels[offset+2]>65))return false
        fs.writeFileSync(path.join(p.temp,'素材落点.png'),shot.toPNG())
        return true
      },5000)
      const overLane=await browser('(()=>{const r=document.querySelector("canvas").getBoundingClientRect();return [(930-r.x)/r.width,('+target.y+'-r.y)/r.height]})()')
      const targetValid=await editor('!!document.elementFromPoint(innerWidth*'+overLane[0]+', innerHeight*'+overLane[1]+')?.closest(".tl-lane")')
      await browser("document.querySelector('canvas').dispatchEvent(new PointerEvent('pointercancel'))")
      await wait(180)
      panel.sendInputEvent({type:'mouseUp',x:930,y:target.y,button:'left',clickCount:1})
      await wait(300)
      const after=await len()
      const events=await editor('window.__dragCheck')
      await editor('window.__dragEvents.abort()')
      await browser('window.__dragEvents.abort()')
      detail({before,after,beforeCancel,targetValid,events,trace,outer,marker,painted,captured})
      if(after>before)await key('Z',['control'])
      return before===after&&beforeCancel.includes('dragstart')&&!beforeCancel.includes('dragend')&&
        arrived&&targetValid&&captured&&marker.left===trace.dragover.x+12&&marker.top===trace.dragover.y+12&&
        events.includes('dragend')&&!events.includes('drop')
    })
    await test('关闭标签后工程仍可查询，重新连接保留最后输入',async detail=>{
      await focusSub()
      await typeZh('关闭标签的输入')
      const frame=await getFrame()
      await ui.loadURL('about:blank')
      const released=await until(()=>!t.wc.isPainting(),3500)
      const submitted=await until(async()=>await subName()==='关闭标签的输入',2000)
      const pending=await dirty()
      await ui.loadURL(url)
      const connected=await until(ready,5500)
      const unchanged=await getFrame()===frame&&await subName()==='关闭标签的输入'
      const clicks=[]
      for(let round=0;round<(repeat||1);round++){
        if(round){
          await ui.loadURL('about:blank')
          await until(()=>!t.wc.isPainting(),3500)
          await ui.loadURL(url)
          await until(ready,5500)
        }
        // 界面收到图像后，隐藏测试窗口尚需把它合成一次，才能做真实指针命中测试。
        await browser('new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(true))))')
        const observe=`(()=>{
          const c=window.__checkFocus=new AbortController()
          window.__clicks=[]
          for(const type of ['pointerdown','pointerup','pointercancel','blur','focus']){
            window.addEventListener(type,e=>window.__clicks.push([e.type,e.target.tagName||'window',e.target.className||'',e.clientX,e.clientY]),{capture:true,signal:c.signal})
          }
        })()`
        await browser(observe)
        await editor(observe)
        const pt=await at('document.querySelector(".prop-text textarea")')
        await mouse(pt)
        const now=()=>editor('document.activeElement === document.querySelector(".prop-text textarea")')
        const immediate=await now(),focused=immediate||await until(now,1600)
        const trace="window.__checkFocus.abort();[document.activeElement?.tagName,window.__clicks]"
        const remote=await editor(trace),local=await browser(trace)
        clicks.push({pt,immediate,focused,remote,local})
        if(focused)await leaveField()
      }
      detail({released,submitted,pending,connected,unchanged,clicks})
      return released&&submitted&&pending&&connected&&unchanged&&clicks.every(item=>item.focused)
    })
    await test('手动重连与多标签接管',async detail=>{
      await focusSub()
      await typeZh('切换标签的输入')
      const frame=await getFrame()
      const alt=new BrowserWindow({show:false,width:1200,height:825,frame:false,webPreferences:{contextIsolation:true,sandbox:true,backgroundThrottling:false,partition:'codex-check-second'}})
      try{
        await alt.loadURL(url)
        const transferred=await until(()=>browser('document.querySelector("#veil").innerText.includes("另一个标签")'),3500)
        const ok=await until(()=>alt.webContents.executeJavaScript('document.querySelector("#veil").hidden'),3500)
        await browser('document.querySelector("#retry").click()')
        const returned=await until(ready,4000)
        const unchanged=await getFrame()===frame&&await subName()==='切换标签的输入'&&await dirty()
        detail({transferred,ok,returned,unchanged})
        return transferred&&ok&&returned&&unchanged
      }finally{alt.destroy()}
    })
    await until(()=>editor('innerWidth===1440'),6000)
    await test('接口停用和端口冲突时保留面板且不发布无效连接',async detail=>{
      const listener=require('node:net').createServer(socket=>socket.destroy())
      await new Promise((resolve,reject)=>listener.once('error',reject).listen(0,'127.0.0.1',resolve))
      const port=await editor('window.desktop.mcpStatus().then(s=>s.settings.port)')
      const connected=()=>fs.existsSync(p.connection)&&JSON.parse(fs.readFileSync(p.connection,'utf8')).enabled
      const set=patch=>editor('window.desktop.mcpSave('+JSON.stringify(patch)+').then(s=>({running:s.running,error:!!s.error}))')
      let disabled,unavailable
      try{
        const off=await set({enabled:false})
        let explanation=false
        try{await call('app_status',{})}catch(error){explanation=error.message.includes('接口已关闭')}
        disabled=!off.running&&!connected()&&await ready()&&explanation
        const busy=await set({enabled:true,port:listener.address().port})
        unavailable=busy.error&&!busy.running&&!connected()&&await ready()
      }finally{
        await set({enabled:true,port})
        listener.close()
      }
      const restored=connected()&&!!(await call('app_status',{})).content
      detail({disabled,unavailable,restored})
      return disabled&&unavailable&&restored
    })
    await test('最后一个文本框未失焦时退出也提示保存',async detail=>{
      await selectSub()
      await call('save_project',{})
      const original=savedName()
      if(await dirty())throw Error('测试前工程仍有未保存修改')
      await focusSub()
      await typeZh('退出前的编辑')
      let closes=0
      const hold=e=>{closes++;e.preventDefault()}
      win.on('close',hold)
      try{
        await browser('document.querySelector("#exit").click();document.querySelector("#confirm").click()')
        await until(()=>closes>0||dialogs.some(d=>d.title==='还有未保存的修改'),3000)
        await wait(300)
        const name=await subName()
        const box=dialogs.find(d=>d.title==='还有未保存的修改')
        const pending=await dirty()
        detail({closes,box,pending,name,original})
        return !!box&&!box.owned&&pending&&name==='退出前的编辑'&&original===savedName()
      }finally{win.removeListener('close',hold)}
    })
    await test('离屏辅助窗口不替换工作台',async detail=>{
      const primary=JSON.parse(fs.readFileSync(p.link,'utf8')).id
      aux=new BrowserWindow({width:320,height:240,show:false,webPreferences:{offscreen:true,sandbox:true,contextIsolation:true,partition:'codex-test-aux'}})
      await aux.loadURL('about:blank')
      await wait(400)
      const same=JSON.parse(fs.readFileSync(p.link,'utf8')).id===primary
      aux.destroy()
      aux=null
      await wait(300)
      const kept=fs.existsSync(p.link)&&JSON.parse(fs.readFileSync(p.link,'utf8')).id===primary
      detail({same,kept})
      return same&&kept&&!!(await call('app_status',{})).content
    })
    await test('选择保存并退出时先写入最后的编辑',async detail=>{
      await focusSub()
      await typeZh('确认保存并退出')
      confirmSave=true
      let closes=0,atClose
      const hold=e=>{
        e.preventDefault()
        if(++closes===2)atClose=savedName()
      }
      win.on('close',hold)
      try{
        await browser('document.querySelector("#exit").click();document.querySelector("#confirm").click()')
        await until(()=>closes===2,5000)
        detail({closes,atClose,file:savedName(),pending:await dirty()})
        return atClose==='确认保存并退出'&&!await dirty()
      }finally{
        confirmSave=false
        win.removeListener('close',hold)
      }
    })
  }finally{
    dialog.showMessageBox=lockDialogs
    if(aux&&!aux.isDestroyed())aux.destroy()
    if(!ui.isDestroyed())await snap('逻辑核对')
    fs.writeFileSync(path.join(p.temp,'操作回归.json'),JSON.stringify(results,null,2))
  }
  const failed=results.filter(r=>!r.ok)
  if(failed.length)throw Error('未通过：'+failed.map(r=>r.name).join('、'))
}
