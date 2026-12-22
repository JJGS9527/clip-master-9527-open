const path=require('node:path'),fs=require('node:fs'),out=process.env.OUTGS,tmp=process.env.TEMP
if(!process.versions.electron){
 const {buildSync}=require('esbuild')
 const run=(data)=>{
   const rows=[]
   for(const {name,stage,bindings} of data){
     const asset=stageAsset('probe','v',150,stage,bindings)
     const c=document.createElement('canvas')
     const w=c.width=432,h=c.height=243,ctx=c.getContext('2d',{willReadFrequently:true})
     const params=Object.fromEntries(asset.ownParams.map(x=>[x.key,x.default]))
     const draw=(p,v)=>{ctx.clearRect(0,0,w,h);ctx.save();asset.draw(ctx,p,w,h,v);ctx.restore();return new Uint32Array(ctx.getImageData(0,0,w,h).data.buffer)}
     const times=[.04,.15,.28,.37,.51,.63,.78,.94]
     const orig=times.map(t=>draw(t,params))
     const hidden=[]
     for(const f of asset.ownParams){
       const mut=f.type==='range'?[f.min,f.max]:f.type==='select'?['mono','serif']:f.type==='color'?['#EE00AD']:['A1Demo']
       const works=mut.some(v=>times.some((t,i)=>draw(t,{...params,[f.key]:v}).some((px,k)=>px!==orig[i][k])))
       if(!works)hidden.push(f.key)
     }
     // Retest off-canvas particles at a visible layer scale and full resolution.
     const inactive=[]
     for(const key of hidden){
       const m=/^o_([a-z][a-z0-9_]*)_([0-9]+)_fill$/.exec(key)
       if(!m){inactive.push(key);continue}
       const group=stage.objects.find(o=>o.id===m[1])
       const spot=group.draw[Number(m[2])]
       const v={...params,['o_'+group.id+'_x']:.23-spot.x/1778*.41,['o_'+group.id+'_y']:.24-spot.y/1000*.41,['o_'+group.id+'_size']:.41}
       c.width=1920;c.height=1080
       const pixel=values=>{ctx.clearRect(0,0,1920,1080);ctx.save();asset.draw(ctx,.36,1920,1080,values);ctx.restore();return new Uint32Array(ctx.getImageData(0,0,1920,1080).data.buffer)}
       const before=pixel(v),after=pixel({...v,[key]:'#FE00EF'})
       if(!after.some((px,z)=>px!==before[z]))inactive.push(key)
     }
     rows.push({name,parameters:asset.ownParams.length,hiddenAtDefault:hidden,inactive})
   }
   return rows
 }
 const data=['真话印社·影子','光迹实验室·卫星','真话印社·鸡蛋','光迹实验室·鸡蛋'].map((name,i)=>{
   const a=JSON.parse(fs.readFileSync(path.join(out,name+(fs.existsSync(path.join(out,name+'.jjgs9527'))?'.jjgs9527':'.kbproj.json')),'utf8')).assets.filter(x=>x.gsDesign)
   return {name,...JSON.parse(a[i<2?0:1].gsDesign)}
 })
 buildSync({stdin:{contents:"import {stageAsset} from './packages/preview-engine/src/gsStage';window.exec=()=>("+run.toString()+")("+JSON.stringify(data)+")",resolveDir:process.cwd()},platform:'browser',bundle:true,outfile:path.join(tmp,'modtest.js')})
 fs.writeFileSync(path.join(tmp,'modtest.html'),'<meta charset=utf-8><script src=modtest.js></script>')
 const result=require('node:child_process').spawnSync(require('electron'),[__filename,'--user-data-dir='+path.join(tmp,'probe-user')],{stdio:'inherit',windowsHide:true})
 process.exitCode=result.status??2
}else{
 const {app,BrowserWindow}=require('electron')
 app.whenReady().then(async()=>{
   const w=new BrowserWindow({show:false,webPreferences:{sandbox:true,contextIsolation:true}})
   await w.loadFile(path.join(tmp,'modtest.html'))
   const res=await w.webContents.executeJavaScript('window.exec()')
   console.log(JSON.stringify(res).slice(0,850))
   fs.writeFileSync(path.join(out,'验收','参数像素检查.json'),JSON.stringify(res,null,2))
   app.exit()
 }).catch(e=>{console.error(e);app.exit(1)})
}