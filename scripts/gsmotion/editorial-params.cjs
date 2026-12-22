// Exercise the editor's generated parameters, using the exact saved stage and real draw().
// Run from the repository root. OUTGS and TEMP must be set to the delivery and scratch folders.
const path=require('node:path'),fs=require('node:fs')
const {OUTGS:out,TEMP:tmp,ROOTGS:root}=process.env
if(!root||![out,tmp].every(p=>p&&path.resolve(p).startsWith(path.resolve(root)+path.sep)))throw Error('请先设置 B 盘工作区的 ROOTGS、TEMP、OUTGS')
function run(probes){
  const answer=[]
  const media=new Map()
  for(const matte of [false,true]){
    const tile=document.createElement('canvas')
    const width=tile.width=360,height=tile.height=360
    const g=tile.getContext('2d')
    const ramp=g.createLinearGradient(0,0,width,height)
    ramp.addColorStop(0,matte?'transparent':'#9424b5')
    ramp.addColorStop(.52,matte?'#fff':'#d3e63a')
    ramp.addColorStop(1,matte?'transparent':'#af703a')
    g.fillStyle=ramp;g.fillRect(0,0,width,height)
    for(let k=0;k<10;k++){g.fillStyle=matte?'rgba(0,0,0,.39)':'#ee0099';g.fillRect(k*36+7,11,10,320)}
    media.set('p:'+(matte?'matte':'source'),{image:tile,width,height})
  }
  for(const {name,index,stage,bindings,aspect} of probes){
    let asset=stageAsset('p','test',150,stage,bindings)
    for(const slot of asset.media(.4,300,300,{}))if(!media.has(slot.key))media.set(slot.key,media.get('p:source'))
    setLivePictures(media)
    const c=document.createElement('canvas')
    c.width=Math.round(248*aspect);c.height=248
    const ctx=c.getContext('2d',{willReadFrequently:true})
    const params=Object.fromEntries(asset.ownParams.map(f=>[f.key,f.default]))
    const draw=(p,values)=>{ctx.clearRect(0,0,c.width,c.height);ctx.save();asset.draw(ctx,p,c.width,c.height,values);ctx.restore();return new Uint32Array(ctx.getImageData(0,0,c.width,c.height).data.buffer)}
    const times=[.50,.17,.78,.29,.035,.635,.396,.936,.865,.54,.099,.707]
    const orig=times.map(t=>draw(t,params))
    const hidden=[],inactive=[],conditional=[]
    const fields=asset.ownParams
    const compare=(a,b)=>{for(let j=0;j<a.length;j++)if(a[j]!==b[j])return true;return false}
    for(const f of fields){
      const values=f.type==='range'?[f.default===f.max?f.min:f.max,f.min,(f.min+f.max)*.5]:f.type==='select'?['mono','serif','impact']:f.type==='color'?['#D409CF']:['Test A1']
      if(values.some(m=>m!==f.default&&times.some((p,i)=>compare(draw(p,{...params,[f.key]:m}),orig[i]))))continue
      hidden.push(f.key)
      const g=stage.objects.find(o=>f.key.startsWith('o_'+o.id+'_')&&/^([0-9]+_)?[a-z]+$/.test(f.key.slice(o.id.length+3)))
      let active=false
      const saved=asset,w=c.width,h=c.height
      // The editor lets users recenter, resize, mute siblings and replace a text run.
      // Re-test non-visible controls at those settings without changing or flattening the project.
      const v={...params}
      if(g){
        const k='o_'+g.id+'_'
        const drawing=f.key.slice(k.length)
        const index=Number(drawing.split('_')[0]),op=g.draw[index]
        const z=v[k+'z']
        if(z<0){v.maskLeft=.48;v.maskRight=.48}
        v[k+'size']=.43
        v[k+'x']=.5-(op?.x||0)*.43/(aspect*1000)
        v[k+'y']=.5-(op?.y||0)*.43/1000
        v[k+'alpha']=1
        if(drawing.endsWith('font'))v[k+index+'_text']='AaXY 123'
        if(drawing.endsWith('width'))v[k+index+'_stroke']='#DF31DB'
        for(const other of stage.objects)if(other.id!==g.id)v['o_'+other.id+'_alpha']=0
      }else if(f.key==='maskSoft'){
        v.maskLeft=.3;v.maskRight=.29
      }
      v[f.key]=f.default
      c.width=Math.round(584*aspect);c.height=584
      const samples=g?[...new Set([...times,...g.keys.map(k=>k.at).filter(p=>typeof p==='number'&&p>0&&p<1)])]:times
      for(const t of samples){
        const start=draw(t,v)
        if(values.some(m=>m!==f.default&&compare(draw(t,{...v,[f.key]:m}),start))){active=true;break}
      }
      if(active)conditional.push(f.key)
      else inactive.push(f.key)
      c.width=w;c.height=h;asset=saved
    }
    answer.push({name,index,parameters:fields.length,hiddenAtDefault:hidden,conditional,inactive})
  }
  return answer
}
if(!process.versions.electron){
 const defaults=['真话印社·鸡蛋@1,3,5','光迹实验室·卫星@1,3,12','光迹实验室·纸巾@2,7,9','真话印社·水位长测·竖屏@1,7,17,28,38,56','真话印社·品牌@2,4']
 const args=process.argv.slice(2)
 const probes=[]
 for(const str of args.length?args:defaults){
   const [name,list]=str.split('@')
   const p=JSON.parse(fs.readFileSync(path.join(out,name+(fs.existsSync(path.join(out,name+'.jjgs9527'))?'.jjgs9527':'.kbproj.json')),'utf8').replace(/^\uFEFF/,''))
   const layers=p.assets.filter(a=>a.gsDesign)
   for(let index of list?list.split(',').map(Number):layers.map((_,i)=>i+1)){
     if(index<1||index>layers.length)throw Error('无对应镜头 '+name+' #'+index)
     probes.push({name,index,aspect:p.width/p.height,...JSON.parse(layers[index-1].gsDesign)})
   }
 }
 require('esbuild').buildSync({stdin:{contents:"import {stageAsset} from './packages/preview-engine/src/gsStage';import {setLivePictures} from './packages/preview-engine/src/motionImages';window.execute=()=>("+run.toString()+")("+JSON.stringify(probes)+")",resolveDir:process.cwd()},platform:'browser',bundle:true,outfile:path.join(tmp,'gs-controls.js')})
 fs.writeFileSync(path.join(tmp,'gs-controls.html'),'<meta charset=utf-8><script src="gs-controls.js"></script>')
 const result=require('node:child_process').spawnSync(require('electron'),[__filename,'--user-data-dir='+path.join(tmp,'controls-user'),'--disable-renderer-backgrounding','--disable-background-timer-throttling'],{stdio:'inherit',windowsHide:true})
 process.exitCode=result.status??2
}else{
 const {app,BrowserWindow}=require('electron')
 app.whenReady().then(async()=>{
   const w=new BrowserWindow({show:false,webPreferences:{sandbox:true,contextIsolation:true,backgroundThrottling:false}})
   await w.loadFile(path.join(tmp,'gs-controls.html'))
   const res=await w.webContents.executeJavaScript('window.execute()')
   console.log('sample',res.length,'parameters',res.reduce((a,z)=>a+z.parameters,0),'conditional',res.reduce((a,z)=>a+z.conditional.length,0))
   for(const row of res)if(row.inactive.length)console.log(row.name,row.index,row.inactive.join(',').slice(0,250))
   fs.writeFileSync(path.join(out,'验收','参数像素检查.json'),JSON.stringify(res,null,2))
   app.exit(res.some(row=>row.inactive.length)?1:0)
 }).catch(e=>{console.error(e);app.exit(1)})
}
