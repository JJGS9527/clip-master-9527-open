// Read the saved projects and capture glyph baselines from the very same caption renderer.
// Usage from the repo directory with ROOTGS, TEMP and OUTGS set to workspace folders.
const fs=require('node:fs'),path=require('node:path')
const {ROOTGS:root,TEMP:tmp,OUTGS:out}=process.env
if(!root||![out,tmp].every(p=>path.resolve(p).startsWith(path.resolve(root)+path.sep)))throw Error('请先设置工作区内的 ROOTGS、TEMP、OUTGS')
function verify(rows){
 const ctx=document.createElement('canvas').getContext('2d')
 const results=[]
 let units=[]
 const paint=ctx.fillText.bind(ctx)
 ctx.fillText=(s,x,y,...etc)=>{
   // The shadow pass deliberately paints the source glyph 100000 px off-canvas.
   if(ctx.shadowOffsetX===100000)return paint(s,x,y,...etc)
   const {x:cx,y:cy}=ctx.getTransform().transformPoint({x,y})
   const b=ctx.measureText(s)
   units.push({s,cx,cy,w:b.width,l:cx-b.actualBoundingBoxLeft,r:cx+b.actualBoundingBoxRight,t:cy-b.actualBoundingBoxAscent,b:cy+b.actualBoundingBoxDescent})
   paint(s,x,y,...etc)
 }
 for(const row of rows){
   const {file,width:w,height:h,captions}=row
   ctx.canvas.width=w;ctx.canvas.height=h
   const shots=[]
   for(const {text,params,start} of captions){
     units=[]
     ctx.clearRect(0,0,w,h)
     paintSubtitleText(ctx,text,w,h,1,params,1,2)
     const lines=[]
     for(const pt of units){
       let index=lines.findIndex(z=>Math.abs(z.at-pt.cy)<2)
       if(index<0){index=lines.length;lines.push({at:pt.cy,pts:[]})}
       let pts=lines[index].pts
       if(!pts.some(z=>Math.abs(z.cx-pt.cx)<.5&&z.s===pt.s))pts.push(pt)
     }
     const parts=lines.sort((a,b)=>a.at-b.at).map(r=>r.pts.sort((a,b)=>a.cx-b.cx).map(p=>p.s).join('').trim()).filter(Boolean)
     const outside=units.some(p=>p.l<-.5||p.r>w+.5||p.t<-.5||p.b>h+.5)
     const one=parts.length>1&&parts.some(s=>s.replace(/[,.?!。！？，、\s]/g,'').length<=1)
     const lost=parts.join('').replace(/\s/g,'')!==text.replace(/\s/g,'')
     const split=params.y<.60
     const max=+Math.max(...units.map(c=>c.b/h)).toFixed(4),min=+Math.min(...units.map(c=>c.t/h)).toFixed(4)
     const badY=Math.abs(w/h-.5625)<.002&&(split?(min<.425||max>.59):(min<.595||max>.77))
     shots.push({start,text,lines:parts,y:params.y,scale:params.scale,min,max,one,outside,lost,badY})
   }
   const failed=shots.filter(x=>x.one||x.outside||x.lost||x.badY)
   results.push({file,width:w,height:h,count:shots.length,failed,shots})
 }
 return results
}
if(!process.versions.electron){
 const base=path.resolve(process.argv[2]||out)
 const captures=[]
 for(const file of fs.readdirSync(base).filter(v=>/\.(?:jjgs9527|kbproj\.json)$/i.test(v))){
   const p=JSON.parse(fs.readFileSync(path.join(base,file),'utf8').replace(/^\uFEFF/,''))
   const timeline=p.timelines.find(t=>t.id===p.activeTimelineId)
   const lookup=new Map(p.assets.map(a=>[a.id,a.name]))
   const captions=timeline.clips.filter(c=>c.subtitle).map(c=>({text:lookup.get(c.assetId),params:c.subtitle.params,start:c.startFrame})).sort((a,b)=>a.start-b.start)
   if(!captions.length)throw Error('未找到字幕轨 '+file)
   captures.push({file,width:p.width,height:p.height,captions})
 }
 if(!captures.length)throw Error('没有工程')
 const contents="import {paintSubtitleText} from './packages/preview-engine/src/engine';window.verifyCaptions=()=>("+verify.toString()+")("+JSON.stringify(captures)+")"
 const raw={name:'raw',setup(b){
  b.onResolve({filter:/\?raw$/},v=>({path:require.resolve(v.path.slice(0,-4),{paths:[v.resolveDir]}),namespace:'raw'}))
  b.onLoad({filter:/.*/,namespace:'raw'},v=>({contents:fs.readFileSync(v.path,'utf8'),loader:'text'}))
 }}
 process.env.GOMAXPROCS='2'
 require('esbuild').build({plugins:[raw],stdin:{contents,resolveDir:process.cwd()},outfile:path.join(tmp,'baseline.js'),platform:'browser',bundle:true}).then(()=>{
 fs.writeFileSync(path.join(tmp,'baseline.html'),'<meta charset=utf-8><script src="baseline.js"></script>')
 const target=process.argv[3]||path.join(out,'验收','实测字幕分行.json')
 const proc=require('node:child_process').spawnSync(require('electron'),[__filename,target,'--user-data-dir='+path.join(tmp,'caption-renderer'),'--disable-renderer-backgrounding'],{stdio:'inherit',windowsHide:true})
 process.exitCode=proc.status??2
 }).catch(e=>{console.error(e.message);process.exitCode=2})
}else{
 const {app,BrowserWindow}=require('electron')
 app.whenReady().then(async()=>{
   const w=new BrowserWindow({show:false,webPreferences:{sandbox:true,contextIsolation:true,backgroundThrottling:false}})
   await w.loadFile(path.join(tmp,'baseline.html'))
   const r=await w.webContents.executeJavaScript('window.verifyCaptions()')
   fs.writeFileSync(process.argv[2],JSON.stringify(r,null,2))
   for(const c of r)console.log(c.file,c.count,c.failed.length,'异常',JSON.stringify(c.failed.slice(0,1)).slice(0,240))
   app.exit(r.some(v=>v.failed.length)?1:0)
 }).catch(e=>{console.error(e);app.exit(2)})
}
