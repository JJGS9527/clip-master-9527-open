// Executed only in a hidden, sandboxed MG window. Never loaded into the editor.
// A key addresses an element within this version of the scene, never a CSS selector.
export async function install() {
  if (window.__mgObjects) return true
  const nodes = new Map()
  const undo = []
  const MAX = 20000
  const width = MG.config.width, height = MG.config.height
  let drawing = false, inspect = false, isolated = false, reordered = false, truncated = false
  const keys = new Set(), edits = new Map(), rank = new Map()
  const visited = new Set(), canvases = new Map(), models = new Set()
  function path(el) {
    const parts = []
    for (let n=el; n && n!==document.body; n=n.parentElement) {
      let i=0
      for(let v=n.previousElementSibling;v;v=v.previousElementSibling) i++
      parts.push(i.toString(36))
    }
    return parts.reverse().join('-')
  }
  function idOf(el) {
    const hint = el.dataset?.mgElement
    return hint && /^[a-zA-Z0-9_-]{1,46}$/.test(hint) ? 'e'+hint : path(el)
  }
  function hex(v) {
    if (typeof v !== 'string') return
    if (/^#[a-f0-9]{6}$/i.test(v)) return v
    const rgb = /^rgb(?:a)?\((\d+),\s*(\d+),\s*(\d+)/i.exec(v)
    if (rgb) return '#'+rgb.slice(1).map(x=>Number(x).toString(16).padStart(2,'0')).join('')
  }
  function note(key,kind,label,text,color) {
    if (!inspect || key.length>100) return
    const existing=nodes.get(key)
    if (existing && (text==null || (existing.text??'').length >= text.length)) return
    if (!existing && nodes.size>=MAX) { truncated=true; return }
    const name=String(label || key).replace(/\s+/g,' ').trim().slice(0,95)
    nodes.set(key,{key,kind,name,text:text?.slice(0,4096),color:hex(color),children:[]})
  }
  const missing = []
  function changes(key) {
    if(inspect) return null
    const batch = key.split('/')[0]+'/*'
    const group = keys.has(key) ? key : keys.has(batch) ? batch : null
    if (!group) return isolated ? missing : null
    return edits.get(group) || missing
  }
  function altered(item) {
    return item && Object.keys(item).some(k=>k!=='key' && k!=='time')
  }
  const num=(v,fallback=0)=>Number.isFinite(v) ? v : fallback
  const alpha = e=>Math.min(1,Math.max(0,num(e.alpha,1)))
  const color = e => /^#[0-9a-f]{6}$/i.test(e?.tint) ? e.tint : null

  // Only paintable leaves are selectable. A container with its own background
  // gets a separate surface so hiding a card doesn't also remove its caption.
  const labels={box:'底板',text:'文字',image:'图片',video:'视频',shape:'矢量',surface:'图层',canvas:'画布'}
  function dom() {
    if (isolated) {
      const rule=document.createElement('style')
      rule.textContent='html,body{background:transparent!important}body *{visibility:hidden!important}'
      document.head.appendChild(rule)
      undo.push(()=>rule.remove())
    }
    for(const el of document.body.querySelectorAll('*')){
      const tag=el.localName
      if (!el.isConnected || /^(script|style|link|defs|mask|clipPath|noscript|template|source|filter|title|desc|option|audio)$/i.test(tag)) continue
      if(el.closest('defs,clipPath,mask,filter,pattern,symbol')) continue
      const svg=el instanceof SVGElement
      if (tag==='canvas' && (canvases.has(el)||models.has(el))) {
        if (isolated) {
          const old=el.style.cssText
          el.style.setProperty('visibility','visible','important')
          undo.push(()=>{el.style.cssText=old})
        }
        continue
      }
      const shape=svg && /^(path|line|polygon|polyline|circle|ellipse|rect|use)$/i.test(tag)
      const img=/^(img|image|picture|video|canvas)$/i.test(tag)
      const parts=[...el.childNodes].filter(n=>n.nodeType===Node.TEXT_NODE && n.textContent.trim())
      const text=parts.length===1?parts[0]:null
      let kind=shape?'shape':img?tag==='video'?'video':tag==='canvas'?'canvas':'image':text?'text':'box'
      let css
      if(kind==='box'){
        if(svg) continue
        css=getComputedStyle(el)
        const bg=css.backgroundColor
        const painted=bg!=='rgba(0, 0, 0, 0)' && bg!=='transparent' || css.backgroundImage!=='none' ||
          css.boxShadow!=='none' || ['Top','Bottom','Left','Right'].some(k=>parseFloat(css['border'+k+'Width'])>0)
        if(!painted && !el.dataset?.mgElement) continue
        if(el.children.length)kind='surface'
      }
      const key='dom-'+kind+'/'+idOf(el)
      if(inspect){
        css ||= getComputedStyle(el)
        const value=text?.textContent
        const name=el.getAttribute('aria-label')||el.dataset?.mgName||value||el.alt||el.id||el.classList[0]||tag
        note(key,kind==='video'||kind==='canvas'?'image':kind,labels[kind]+' · '+name,value,
          svg?(css.fill==='none'?css.stroke:css.fill):text?css.color:css.backgroundColor)
        continue
      }
      const list=changes(key)
      if (!list || !isolated&&!reordered&&list.length===1&&!altered(list[0])) continue
      const style=el.style, prev=style.cssText, original=text?.textContent
      undo.push(()=>{style.cssText=prev;if(text)text.textContent=original})
      const put=(k,v)=>style.setProperty(k,String(v),'important')
      if (!list.length) {
        if (kind==='surface') {
          put('background','transparent')
          put('box-shadow','none')
          put('border-color','transparent')
        } else put('visibility','hidden')
        continue
      }
      // Clones are transient and never written back into the user's scene.
      css ||= getComputedStyle(el)
      const opacity=Number(css.opacity), pos=css.position, baseFill=css.fill, baseStroke=css.stroke
      const liveColor=css.color
      const box=el.getBoundingClientRect()
      const originFont=parseFloat(css.fontSize)
      for (let i=list.length-1; i>=0; i--) {
        const e=list[i]
        const layer=i?el.cloneNode(true):el
        if (i) {
          layer.removeAttribute('id')
          if (svg) el.parentNode.insertBefore(layer,el.nextSibling)
          else {
            document.body.appendChild(layer)
            layer.style.cssText=Array.from(css).map(k=>k+':'+css.getPropertyValue(k)).join(';')
            Object.assign(layer.style,{position:'fixed',left:box.left+'px',top:box.top+'px',margin:'0',width:box.width+'px',height:box.height+'px',transform:'none'})
            if(tag==='canvas')layer.getContext('2d')?.drawImage(el,0,0)
          }
          undo.push(()=>layer.remove())
        }
        const set=(k,v)=>layer.style.setProperty(k,String(v),'important')
        if(isolated)set('visibility','visible')
        if (e.x || e.y) set('translate',num(e.x)*width+'px '+num(e.y)*height+'px')
        if (e.size!=null) set('scale',num(e.size,1))
        if (e.angle!=null) set('rotate',num(e.angle)+'deg')
        if (e.alpha!=null) set('opacity',opacity*alpha(e))
        if (reordered) {
          if(pos==='static')set('position','relative')
          set('z-index',10+rank.get(e))
        }
        const tint=color(e)
        if(tint) {
          if(svg){
            if(baseFill!=='none')set('fill',tint)
            if(baseStroke!=='none')set('stroke',tint)
          } else if(text) {
            set('color',tint)
            if(liveColor!==tint)set('-webkit-text-fill-color',tint)
          } else set('background',tint)
        }
        if (text) {
          if (typeof e.text==='string') {
            const target=i?[...layer.childNodes].find(n=>n.nodeType===Node.TEXT_NODE&&n.textContent.trim()):text
            if(target)target.textContent=e.text
          }
          if (e.fontSize!=null) set('font-size',originFont*num(e.fontSize,1)+'px')
          if (e.bold!=null) set('font-weight',num(e.bold,400))
          if (e.spacing!=null) set('letter-spacing',num(e.spacing)+'px')
        }
      }
    }
  }

  // The hooks below live only in this sandbox. Original drawing methods are
  // used on offscreen texture builders, mask buffers and all untargeted paints.
  const proto=CanvasRenderingContext2D.prototype
  const original={}
  const queues=new Map(), paths=new WeakMap(), clips=new WeakMap(), saves=new WeakMap()
  const methods=['fill','stroke','fillRect','strokeRect','drawImage','fillText','strokeText']
  const verbs=['beginPath','moveTo','lineTo','closePath','rect','roundRect','arc','arcTo','bezierCurveTo','quadraticCurveTo','ellipse']
  const fields=['globalAlpha','globalCompositeOperation','filter','font','fontKerning','letterSpacing','textAlign','textBaseline','direction','shadowColor',
    'shadowBlur','shadowOffsetX','shadowOffsetY','lineWidth','lineCap','lineJoin','lineDashOffset','miterLimit','fillStyle','strokeStyle','imageSmoothingEnabled']
  const names={fill:'图形',stroke:'线条',fillRect:'色块',strokeRect:'边框',drawImage:'图像',fillText:'文字',strokeText:'描边文字'}
  const invoke=(ctx,method,args)=>Reflect.apply(original[method],ctx,args)
  const coord=(ctx,e)=>new DOMMatrix().translate(ctx.canvas.width*(.5+num(e.x)),ctx.canvas.height*(.5+num(e.y))).rotate(num(e.angle)).scale(num(e.size,1)).translate(-ctx.canvas.width/2,-ctx.canvas.height/2)
  function redraw(ctx,commands,m) {
    invoke(ctx,'beginPath',[])
    for(const c of commands){
      ctx.setTransform(m.multiply(c.matrix))
      invoke(ctx,c.name,c.args)
    }
  }
  function flush(ctx) {
    const q=queues.get(ctx)
    if (!q || !q.length) return
    const commands=paths.get(ctx)
    queues.delete(ctx)
    q.sort((a,b)=>a.rank-b.rank)
    for(const entry of q)entry.draw()
    if(commands){
      const matrix=ctx.getTransform()
      redraw(ctx,commands,new DOMMatrix())
      ctx.setTransform(matrix)
    }
  }
  function paint(ctx,method,args) {
    const canvas=ctx.canvas
    let record=canvases.get(canvas)
    // onFrame advances once per simulation tick, including skipped ticks on seek.
    // Number paints within their own tick so a cold seek uses the same keys as playback.
    if(!record||record.frame!==MG.frame){
      record={id:idOf(canvas),frame:MG.frame,counts:Object.create(null)}
      canvases.set(canvas,record)
    }
    const index=record.counts[method]||0
    record.counts[method]=index+1
    // Very large particle systems stay together. Text and media always get their own keys.
    const glyph=method.endsWith('Text'), picture=method==='drawImage'
    const ix=(!glyph&&!picture&&index>=128)?'tail':index
    const key='cv-'+method+'/'+record.id+'_'+ix
    if(inspect){
      if(index<=128||glyph||picture){
        const text=glyph?String(args[0]):undefined
        const label=names[method]+' · '+(text || (ix==='tail'?'粒子组':(index+1)))
        note(key,glyph?'text':picture?'image':'shape',label,text,ctx[method.startsWith('stroke')?'strokeStyle':'fillStyle'])
      }
      return invoke(ctx,method,args)
    }
    const active=changes(key)
    if (!active) return invoke(ctx,method,args)
    if (!active.length) return
    if (!reordered && active.length===1 && !altered(active[0])) return invoke(ctx,method,args)
    const matrix=ctx.getTransform()
    const implicit=(method==='fill'||method==='stroke')&&!(args[0] instanceof Path2D)
    const commands=implicit?(paths.get(ctx)||[]).slice():null
    const masks=reordered?(clips.get(ctx)||[]):null
    const dash=reordered?ctx.getLineDash():null
    const props=reordered?Object.fromEntries(fields.map(k=>[k,ctx[k]])):null
    for(const e of active){
      const draw=()=>{
        const m=coord(ctx,e)
        invoke(ctx,'save',[])
        try{
          if (props) { Object.assign(ctx,props);ctx.setLineDash(dash) }
          if (masks) for(const mask of masks){
            if(mask.commands)redraw(ctx,mask.commands,new DOMMatrix())
            ctx.setTransform(mask.matrix)
            invoke(ctx,'clip',mask.args)
          }
          if(commands)redraw(ctx,commands,m)
          ctx.setTransform(m.multiply(matrix))
          ctx.globalAlpha*=alpha(e)
          const tint=color(e)
          if(tint) ctx.strokeStyle=ctx.fillStyle=tint
          if(glyph){
            if(e.spacing!=null)ctx.letterSpacing=num(e.spacing)+'px'
            if(e.fontSize!=null)ctx.font=ctx.font.replace(/([\d.]+)px/,(_,n)=>(Number(n)*num(e.fontSize,1))+'px')
            if(e.bold!=null)ctx.font=String(num(e.bold,400))+' '+ctx.font.replace(/\b(?:bold|normal|[1-9]00)\s+/,'')
          }
          invoke(ctx,method,glyph&&typeof e.text==='string'?[e.text,...args.slice(1)]:args)
          if(commands)redraw(ctx,commands,new DOMMatrix())
        }finally{invoke(ctx,'restore',[])}
      }
      if(reordered){
        const q=queues.get(ctx)||[]
        q.push({rank:rank.get(e),draw})
        queues.set(ctx,q)
      }else draw()
    }
  }
  for(const method of [...methods,...verbs,'save','restore','reset','clearRect','clip']){
    if(typeof proto[method]!=='function')continue
    original[method]=proto[method]
    proto[method]=function(...args){
      if(!drawing || !this.canvas?.isConnected)return invoke(this,method,args)
      if(methods.includes(method))return paint(this,method,args)
      if(method==='reset'||method==='clearRect'&&args[0]===0&&args[1]===0&&args[2]>=this.canvas.width&&args[3]>=this.canvas.height){
        const record=canvases.get(this.canvas)
        if(record)record.counts=Object.create(null)
      }
      if(!inspect){
        if(method==='beginPath'||method==='reset')paths.set(this,[])
        else if(verbs.includes(method)){
          const list=paths.get(this)??[]
          list.push({name:method,args,matrix:this.getTransform()})
          paths.set(this,list)
        }
        if(reordered){
          if(method==='reset'||method==='clearRect')flush(this)
          if(method==='reset'){clips.delete(this);saves.delete(this)}
          if(method==='save'){
            const stack=saves.get(this)??[]
            stack.push(clips.get(this)??[])
            saves.set(this,stack)
          }
          if(method==='restore')clips.set(this,saves.get(this)?.pop()??[])
          if(method==='clip')clips.set(this,[...(clips.get(this)??[]),{args,matrix:this.getTransform(),
            commands:args[0] instanceof Path2D?null:(paths.get(this)??[]).slice()}])
        }
      }
      return invoke(this,method,args)
    }
  }

  // Three.js invokes scene hooks just before traversing meshes. Changes are
  // temporary and materials shared by unrelated meshes are never modified.
  const scenes=new WeakMap()
  let sequence=0
  function installThree(THREE){
    const proto=THREE?.Scene?.prototype
    if (!proto || visited.has(proto))return
    visited.add(proto)
    const old=proto.onBeforeRender
    const done=proto.onAfterRender
    const restorers=new WeakMap()
    proto.onBeforeRender=function(renderer,scene,camera,...extra){
      old?.call(this,renderer,scene,camera,...extra)
      if(!drawing || !renderer.domElement?.isConnected || !scene?.isScene)return
      models.add(renderer.domElement)
      if(!scenes.has(scene))scenes.set(scene,sequence++)
      const prefix=idOf(renderer.domElement)+'_'+scenes.get(scene)+'_'
      let index=0
      const list=[]
      if(camera)list.push(camera)
      scene.traverse(o=>{
        if(o.isLight || o.isMesh || o.isPoints || o.isLine || o.isSprite)list.push(o)
      })
      const cleanup=[]
      restorers.set(scene,cleanup)
      for(const o of list){
        const kind=o===camera?'camera':o.isLight?'light':'model'
        const key='gl-'+kind+'/'+prefix+index++
        if(inspect){
          const label=kind==='camera'?'镜头':kind==='light'?'灯光':'模型'
          const mat=Array.isArray(o.material)?o.material[0]:o.material
          const ink=(o.color||mat?.color)?.getHexString?.()
          note(key,kind,label+' · '+(o.name||o.geometry?.name||o.type)+' '+index,undefined,ink&&'#'+ink)
          continue
        }
        const list=changes(key)
        if (!list||!reordered&&list.length===1&&!altered(list[0]))continue
        if(!list.length) {
          // A camera still needs a projection for the remaining geometry.
          if(o===camera)continue
          const visible=o.visible
          o.visible=false
          cleanup.push(()=>{o.visible=visible})
          continue
        }
        const pos=o.position.clone(), rotation=o.rotation.clone(), q=o.quaternion.clone(), scale=o.scale.clone(), order=o.renderOrder
        const oldColor=o.color?.clone?.(), oldDistance=o.distance, oldIntensity=o.intensity, oldZoom=o.zoom, original=o.material
        const changed=[]
        cleanup.push(()=>{
          o.position.copy(pos);o.scale.copy(scale);o.renderOrder=order
          // Keep authored Euler components for partial-axis animation.
          if(!o.rotation.equals(rotation))o.rotation.copy(rotation)
          if(Math.abs(o.quaternion.dot(q))<1-1e-12)o.quaternion.copy(q)
          if(original)o.material=original
          if(o.isLight) {o.intensity=oldIntensity;if(oldDistance!=null)o.distance=oldDistance;if(oldColor)o.color.copy(oldColor)}
          if(o===camera){o.zoom=oldZoom;o.updateProjectionMatrix()}
          o.updateMatrixWorld(true)
          for(const m of changed){m.dispose()}
        })
        for(let i=list.length-1;i>=0;i--){
          const e=list[i]
          const obj=i&&o!==camera?o.clone(false):o
          if(obj!==o){o.parent?.add(obj);cleanup.push(()=>obj.removeFromParent())}
          obj.position.x+=num(e.x);obj.position.y+=num(e.y);obj.position.z+=num(e.z)
          obj.rotateZ(num(e.angle)*Math.PI/180)
          obj.rotateX(num(e.tilt)*Math.PI/180)
          obj.rotateY(num(e.turn)*Math.PI/180)
          if(reordered)obj.renderOrder=rank.get(e)
          const tint=color(e)
          if(o===camera){
            obj.zoom=oldZoom*num(e.size,1)
            obj.updateProjectionMatrix()
          }else if(obj.isLight){
            obj.intensity*=Math.max(0,num(e.alpha,1))
            if(tint)obj.color?.set(tint)
            if(obj.distance>0)obj.distance*=num(e.size,1)
          }else{
            obj.scale.multiplyScalar(num(e.size,1))
            if(original && (tint || e.alpha!=null || e.roughness!=null || e.metalness!=null)){
              const patch=m=>{
                const copy=m.clone()
                changed.push(copy)
                if(tint)copy.color?.set(tint)
                if(e.alpha!=null){copy.opacity*=alpha(e);copy.transparent=true}
                if(e.roughness!=null&&'roughness' in copy)copy.roughness=num(e.roughness)
                if(e.metalness!=null&&'metalness' in copy)copy.metalness=num(e.metalness)
                return copy
              }
              obj.material=Array.isArray(original)?original.map(patch):patch(original)
            }
          }
          obj.updateMatrixWorld(true)
        }
      }
    }
    proto.onAfterRender=function(renderer,scene,...rest){
      const cleanup=restorers.get(scene)
      if(cleanup){
        for(let i=cleanup.length-1;i>=0;i--)cleanup[i]()
        restorers.delete(scene)
      }
      return done?.call(this,renderer,scene,...rest)
    }
  }
  installThree(window.THREE)
  if (document.querySelector('canvas') || performance.getEntriesByType('resource').some(e=>/three(?:\.module|\.core)?(?:\.min)?\.js/i.test(e.name))) {
    try { installThree(await import('three')) } catch { /* optional runtime */ }
  }

  window.__mgObjects={
    before(state){
      drawing=false
      while(undo.length)undo.pop()()
      canvases.clear();queues.clear();keys.clear();edits.clear();rank.clear()
      inspect=!state
      isolated=!!state?.isolated
      reordered=!!state?.reordered
      for (const key of state?.keys||[])keys.add(key)
      for (const [i,item] of (state?.items||[]).entries()){
        const list=edits.get(item.key)||[]
        list.push(item);edits.set(item.key,list);rank.set(item,i)
      }
      drawing=true
      return true
    },
    after(){
      drawing=false
      for(const ctx of queues.keys())flush(ctx)
      dom()
      return true
    },
    list(){return {nodes:[...nodes.values()],truncated}}
  }
  return true
}
