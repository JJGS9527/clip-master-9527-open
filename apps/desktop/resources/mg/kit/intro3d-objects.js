// Runtime identities use the deterministic construction path, never WebGL ids or object UUIDs.
export function timelineObjects(fam, title, finish, ctx, main) {
  const objects = []
  const byKey = new Map()
  const add = (key, obj, name, kind, depth=0) => {
    if (!obj) return
    byKey.set(key,obj)
    const row = {key, name: String(name).slice(0,80), kind, children: []}
    objects.push(row)
    if (depth >= 8 || obj.isLight || obj.isCamera || kind==='title') return
    for (const [i,child] of obj.children.entries()) {
      if (child.isCamera) continue
      const id=key+'.'+i
      row.children.push(id)
      add(id,child,child.name || name+' / '+(i+1),child.isLight?'light':child.isGroup?'group':'model',depth+1)
    }
  }
  const scene=fam.scene
  for (const [i,child] of scene.children.entries()){
    if (child.isCamera) continue
    const name=child.name || (child.isLight?'灯光':child.isGroup?'模型组':child.isPoints?'粒子':'模型')+' '+(i+1)
    add('s'+i, child, name, child.isLight?'light':child.isGroup?'group':'model')
  }
  add('camera',fam.camera,'摄像机','camera')
  if(title){
    add('title',title.scene.children[0],ctx.P.title || '标题','title')
    if(title.scene.children[1])add('subtitle',title.scene.children[1],ctx.P.subtitle || '副标题','title')
  }
  objects.push({key:'finish',name:'后期合成',kind:'finish',children:[]})
  // Quaternion -> Euler conversion chooses a different branch past 90°.
  // Animators that only write rotation.y on the next frame must see their
  // original x/z and rotation order, including at the singularity.
  function pose(o) {
    return {visible:o.visible,p:o.position.clone(),r:o.rotation.clone(),q:o.quaternion.clone(),s:o.scale.clone(),order:o.renderOrder}
  }
  function restore(o,b) {
    o.visible=b.visible
    o.position.copy(b.p); o.scale.copy(b.s); o.renderOrder=b.order
    if(!o.rotation.equals(b.r))o.rotation.copy(b.r)
    if(Math.abs(o.quaternion.dot(b.q))<1-1e-12)o.quaternion.copy(b.q)
  }
  function paint(t, edits, render) {
    const undo=[]
    const materialCopies=[]
    const shifted=new Map()
    try{
      // Read all distinct local clocks before applying any user transform to the shared scene.
      for (const e of edits.items) {
        const o=byKey.get(e.key)
        if (!o || !Number.isFinite(e.time) || Math.abs(e.time-t)<1e-6) continue
        fam.update(e.time)
        title?.update(e.time)
        shifted.set(e,pose(o))
      }
      if(shifted.size){fam.update(t);title?.update(t)}
      const visible=new Set(edits.items.map(e=>e.key))
      for(const key of edits.keys) {
        if (visible.has(key))continue
        const o=byKey.get(key)
        if (key==='finish') {
          const enabled=finish.enabled
          finish.enabled=false;undo.push(()=>{finish.enabled=enabled})
        } else if(o?.isCamera){
          const base=pose(o)
          undo.push(()=>restore(o,base))
          fam.update(0)
          const initial=pose(o)
          fam.update(t)
          restore(o,initial)
        } else if(o) {
          const before=o.visible
          undo.push(()=>{o.visible=before})
          o.visible=false
        }
      }
      const seen=new Set()
      const originals=new Map()
      for(const e of edits.items){
        if(!byKey.has(e.key))continue
        if(seen.has(e.key)&&!originals.has(e.key))originals.set(e.key,byKey.get(e.key).clone())
        seen.add(e.key)
      }
      seen.clear()
      for(const [idx,e] of edits.items.entries()){
        const {key,x=0,y=0,z=0,angle=0,tilt=0,turn=0,size=1,alpha=1,tint}=e
        if(key==='finish'){
          const U=finish.uniforms
          for(const [k,mult] of [['uGrain',e.grain],['uContrast',e.contrast],['uSat',e.saturation]]){
            if(mult==null)continue
            const prev=U[k].value
            undo.push(()=>{U[k].value=prev})
            U[k].value=prev*mult
          }
          continue
        }
        let o=byKey.get(key)
        if(!o)continue
        if(seen.has(key)){
          const parent=o.parent
          if(!parent) continue
          o=originals.get(key).clone()
          parent.add(o);undo.push(()=>parent.remove(o))
        }
        seen.add(key)
        const before=pose(o)
        undo.push(()=>restore(o,before))
        if(shifted.has(e))restore(o,shifted.get(e))
        if(edits.reordered && !o.isLight)o.renderOrder=idx
        const r=Math.PI/180
        if((key==='title'||key==='subtitle')&&e.text!=null&&!e.text.trim())o.visible=false
        if(key==='title'||key==='subtitle') o.position.set(o.position.x+x*ctx.W,o.position.y-y*ctx.H,o.position.z+z)
        else {o.position.x+=x; o.position.y-=y;o.position.z+=z}
        if(angle)o.rotateZ(-angle*r)
        if(turn)o.rotateY(turn*r)
        if(tilt)o.rotateX(tilt*r)
        if(o.isCamera) {
          const zoom=o.zoom
          if(size!==1) {o.zoom*=size; o.updateProjectionMatrix(); undo.push(()=>{o.zoom=zoom;o.updateProjectionMatrix()})}
        }else if(o.isLight){
          const power=o.intensity,color=o.color.clone()
          undo.push(()=>{o.intensity=power;o.color.copy(color)})
          o.intensity*=alpha*size
          if(tint)o.color.set(tint)
        }else {
          if(size!==1)o.scale.multiplyScalar(size)
          if(alpha<=0) o.visible=false
          else if(alpha!==1 || tint) o.traverse(m=>{
            if(!m.material)return
            const old=m.material
            const copy=mat=>{
              const v=mat.clone()
              materialCopies.push(v)
              if(tint)v.color?.set(tint)
              if(alpha!==1){v.transparent=true;v.opacity*=alpha}
              return v
            }
            m.material=Array.isArray(old)?old.map(copy):copy(old)
            undo.push(()=>{m.material=old})
          })
        }
      }
      render()
    }finally{
      for(const reset of undo.reverse())reset()
      for(const mat of materialCopies)mat.dispose()
    }
  }
  return {objects,paint}
}
export function disposeScene(scenes,media){
  const disposed=new Set()
  const drop=obj=>{
    if(!obj || disposed.has(obj))return
    disposed.add(obj)
    obj.dispose?.()
  }
  for(const scene of scenes)scene?.traverse(o=>{
    drop(o.geometry)
    drop(o.shadow)
    for (const mat of Array.isArray(o.material)?o.material:[o.material]) {
      if (!mat)continue
      for(const prop of Object.values(mat))if(prop?.isTexture)drop(prop)
      for(const prop of Object.values(mat.uniforms||{}))if(prop?.value?.isTexture)drop(prop.value)
      drop(mat)
    }
  })
  for (const m of media){
    for(const tex of m.copies??[])drop(tex)
    m.copies?.clear()
    drop(m.tex)
  }
}