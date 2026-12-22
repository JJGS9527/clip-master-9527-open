const fs=require('fs'),path=require('path'),{spawnSync}=require('child_process')
const dir=path.resolve(__dirname,'../..'),tmp=process.env.TEMP,out=path.join(process.env.OUTGS,'验收')
const write=(f,d)=>fs.writeFileSync(path.join(out,f),d)
if(!process.versions.electron){
 const {buildSync}=require('esbuild')
 buildSync({entryPoints:[path.join(dir,'apps/desktop/src/main/gsArchive.ts')],bundle:true,platform:'node',outfile:path.join(tmp,'decoder.cjs')})
 const pack=require(path.join(tmp,'decoder.cjs')).decodeGsArchive(fs.readFileSync(process.argv[2])).data
 const data=JSON.stringify(pack).replace(/\$(accent|signal|paper|ink)/g,(_,k)=>pack.theme[k])
 const run=function(){
   const make=(w,h)=>{const c=document.createElement('canvas');c.width=w;c.height=h;return c.getContext('2d',{willReadFrequently:true})}
   const image=c=>c.canvas.toDataURL('image/jpeg',.95).split(',')[1]
   const sheet=make(1400,6*188),sample=make(4*410,4*315),d=pack.rules.director
   const src=make(225,400),alpha=make(225,400)
   src.fillStyle='#876660';src.fillRect(0,0,225,400);src.fillStyle='#1e262d';src.fillRect(67,81,90,278);alpha.fillRect(67,81,90,278)
   const pic=c=>({image:c.canvas,width:225,height:400})
   setLivePictures(new Map([['id:source',pic(src)],['id:matte',pic(alpha)],['id:speaker:0',pic(src)]]))
   sheet.fillStyle='#F5E3C8';sheet.fillRect(0,0,1400,1128)
   for(const [i,g] of d.catalog.entries()){
    let c=make(170,170);c.translate(85,85);c.scale(.76,.76);c.lineCap='round';c.lineJoin='round'
    const mat=stageAsset('art',g.name,180,{subject:'none',events:[],objects:[{name:'g',id:'a',x:0,y:0,z:0,keys:[{at:0}],draw:g.draw.concat(g.detail||[])}]}, {duration:6,inSec:0,slots:[]})
    mat.draw(c,.5,1000,1000,{})
    const x=i%8*175,y=Math.floor(i/8)*188
    sheet.drawImage(c.canvas,x,y);sheet.fillStyle='#000';sheet.font='15px Microsoft YaHei';sheet.textAlign='center';sheet.fillText(g.name,x+87,y+184)
   }
   const cases=[],dead=[],counts=[],created=[]
   sample.fillStyle='#354350';sample.fillRect(0,0,1640,1260)
   for(const [ri,r] of pack.manifest.aspectRatios.entries()){
    const [w,h]=r.split(':').map(Number),ratio=w/h
    const cc=groupDirector(Array.from({length:50},(_,i)=>({start:i*42,end:(i+1)*42,text:'测试文字'})),0,2100,30,d.seconds,256)
    const project={version:2,name:'测',fps:30,width:Math.round(1000*ratio),height:1000,activeTimelineId:'z',assets:[{id:'s',kind:'video',hasAudio:true,name:'口播',width:540,height:960,transcript:{words:Array.from({length:200},(_,i)=>({word:'中文',startMs:i*350,endMs:i*350+330}))}}],timelines:[{id:'z',tracks:[{id:'a',kind:'mixed'}],clips:[{id:'b',assetId:'s',hasAudio:true,hasVideo:true,startFrame:0,inFrame:0,outFrame:2100,trackId:'a'}]}]}
    for(const mode of ['auto','animation']){
      const direction=probe&&d.atelier?{model:'fixture',decisions:Array.from({length:32},()=>({concept:{...probe.concept,staging:'pass'},headline:'测试',detail:'文字',action:'flow',presenter:false,art:-1,next:-1})),
        art:new Map([[probe.main.name,probe.main],[probe.other.name,probe.other]])}:undefined
      const result=planGs(project,{data:pack,key:'sample',manifest:pack.manifest,digest:'7'.repeat(64)},{key:'sample',mode},undefined,direction)
      const clips=result.motionClips
      if(!clips.length||clips[0].startFrame!==0||clips.at(-1).startFrame+clips.at(-1).outFrame!==2100||clips.some((c,i)=>i&&c.startFrame!==clips[i-1].startFrame+clips[i-1].outFrame))throw Error('gap '+r)
      const cap=result.project.timelines[0].clips.filter(c=>c.subtitle)
      const y=[...new Set(cap.map(c=>c.subtitle.params.y))]
      for(const c of cap){
        const j=clips.findIndex(m=>m.startFrame<=c.startFrame&&m.startFrame+m.outFrame>c.startFrame)
        const split=result.stages[j].stage.objects.some(o=>o.id==='speaker')
        const expected=ratio<.65?(split&&d.atelier ? .526 : .677):pack.theme.captions.y
        if(j<0||Math.abs(c.subtitle.params.y-expected)>.001)throw Error('subtitle '+r+' '+mode+' '+c.startFrame)
      }
      for(const a of result.project.assets.filter(v=>v.gsDesign)){
        const sn=gsSnapshot.parse(JSON.parse(a.gsDesign))
        if(mode==='animation'&&(sn.bindings.source||sn.bindings.slots.length||sn.stage.subject!=='none'||!sn.stage.objects.some(g=>g.id==='paper'&&g.keys[0].alpha===1)))throw Error('leak '+r)
      }
      let joins=0
      if(direction&&mode==='auto'&&ratio<.65){
        const full=i=>!!result.stages[i]&&result.stages[i].stage.subject!=='none'
        for(const [i,entry] of result.stages.entries()){
          const inset=entry.stage.objects.find(o=>o.id==='speaker')
          const blend=entry.stage.objects.find(o=>o.id==='portrait_bridge')
          const before=full(i-1),after=full(i+1)
          if(!!blend!==(!!inset&&(before||after)))throw Error('unexpected portrait transition '+r)
          if(!blend)continue
          const cover=entry.stage.objects.find(o=>o.id==='paper_bridge')
          if(!cover||cover.z>=blend.z||cover.keys[0].alpha!==+before||cover.keys.at(-1).alpha!==+after)
            throw Error('portrait art occlusion '+r)
          if(blend.draw[0].start!==inset.draw[0].start||blend.draw[0].slot!==inset.draw[0].slot||
             blend.keys[0].alpha!==+before||blend.keys.at(-1).alpha!==+after||
             inset.keys[0].alpha!==+!before||inset.keys.at(-1).alpha!==+!after)throw Error('portrait timing '+r)
          joins+=+before + +after
        }
        if(r==='9:16'&&!joins)throw Error('no portrait transitions tested')
      }
      cases.push({r,mode,count:clips.length,caps:cap.length,y,joins})
    }
    if(d.atelier&&probe){
      const {subject,prop}=probe.concept
      const art=new Map([[subject,probe.main],[prop,probe.other]])
      for(const [i,staging] of ['pass','circle','apart','inspect','approach','exchange'].entries()){
        const concept={...probe.concept,staging,trail:true}
        const shot=arrange(pack,cc,ratio,.5625,'animation',{decisions:[{concept,headline:'试验',detail:'位置',action:'flow',presenter:false,art:-1,next:-1}],art})[0]
        const {stage}=gsSnapshot.parse({stage:shot.stage,bindings:{duration:6,inSec:0,slots:[]}})
        const primary=stage.objects.find(o=>o.id==='primary')
        if(!primary||primary.name!==subject||primary.keys.length<10||stage.subject!=='none')throw Error('creative: '+r)
        const asset=stageAsset('print','print',180,stage,{duration:6,inSec:0,slots:[]})
        const values=Object.fromEntries(asset.ownParams.map(a=>[a.key,a.default]))
        const c=make(Math.ceil(324*ratio),324)
        const draw=(p,v)=>{c.clearRect(0,0,c.canvas.width,324);c.save();asset.draw(c,p,c.canvas.width,324,v);c.restore();return new Uint32Array(c.getImageData(0,0,c.canvas.width,324).data.buffer)}
        const times=[0,.12,.23,.36,.43,.56,.69,.76,.85,.94,1],refs=times.map(t=>draw(t,values))
        if(refs.some(ref=>ref.some(px=>px>>>24!==255)))throw Error('leak '+r+' '+staging)
        if(ri===0&&i===0){
          let tested=0
          for(const f of asset.ownParams.filter(f=>/^(o_(primary|landmark|trace_\d+|print)_|cameraGain)/.test(f.key))){
            const keys=f.type==='range'?[f.min,f.max]:['#0099f9']
            if(!keys.some(v=>times.some((time,j)=>draw(time,{...values,[f.key]:v}).some((px,z)=>px!==refs[j][z]))))dead.push(r+':new:'+f.key)
            tested++
          }
          counts.push({r,kind:'new',tested})
        }
        created.push({r,staging,subject,prop,frames:times.length})
      }
    }
    let index=0
    for(const kind of ['solo','pair','flow','scale','swap','host','inset']){
      const a=arrange(pack,cc,ratio,kind==='host'?ratio:.8,kind==='host'||kind==='inset'?'auto':'animation',
        {decisions:[{art:20,next:7,headline:'形状与运动',detail:'画面完整度测试',action:kind,presenter:true}]})[0]
      if(a.shot.action!==kind)continue
      const stage=a.stage
      const asset=stageAsset(kind==='host'?'id':'ink','s',180,stage,{source:kind==='host'?'s':undefined,matte:kind==='host'?'m':undefined,inSec:0,duration:6,slots:[]})
      setLivePictures(new Map([['id:source',pic(src)],['id:matte',pic(alpha)],['ink:speaker:0',pic(src)]]))
      const values=Object.fromEntries(asset.ownParams.map(a=>[a.key,a.default]))
      for(const f in values)if(typeof values[f]==='string'&&values[f].includes('{{'))values[f]=f.includes('lead')?'为什么会这样？':'画面与动作'
      const hh=Math.round(Math.min(280,384/ratio)),ww=Math.round(hh*ratio)
      const c=make(ww,hh)
      const draw=(p,v)=>{c.clearRect(0,0,ww,hh);c.save();asset.draw(c,p,ww,hh,v);c.restore();return new Uint32Array(c.getImageData(0,0,ww,hh).data.buffer)}
      if(kind==='flow'){
        draw(.66,values)
        const x=(ri%4)*410+205,y=Math.floor(ri/4)*315
        sample.drawImage(c.canvas,x-ww/2,y+5+(280-hh)/2)
        sample.font='bold 16px Arial';sample.fillStyle='#FFF';sample.textAlign='center';sample.fillText(r,x,y+305)
      }
      if([0,1,2].includes(ri)){
        const times=[.03,.13,.26,.38,.51,.68,.8,.95],refs=times.map(p=>draw(p,values))
        if(kind!=='host'&&refs.some(ref=>ref.some(px=>px>>>24!==255)))throw Error('uncovered '+r+' '+kind)
        let tested=0
        for(const f of asset.ownParams){
          if(f.key==='maskSoft'||f.key==='maskLeft'||f.key==='maskRight')continue
          const keys=f.type==='range'?[f.min,f.max]:f.type==='color'?['#E400ED']:f.type==='select'?['serif','mono']:['Demo']
          if(!keys.some(v=>times.some((time,j)=>draw(time,{...values,[f.key]:v}).some((px,z)=>px!==refs[j][z]))))dead.push(r+':'+kind+':'+f.key)
          tested++
        }
        counts.push({r,kind,tested})
      }
      index++
    }
   }
   return {cases,created,counts,dead,art:image(sheet),sheet:image(sample)}
 }
 let probe=null
 if(process.argv[3]){
   const project=JSON.parse(fs.readFileSync(process.argv[3],'utf8'))
   const layers=project.assets.filter(a=>a.gsDesign).map(a=>JSON.parse(a.gsDesign).stage.objects).find(objects=>objects.some(o=>o.id==='landmark'))
   const main=layers.find(o=>o.id==='primary'),other=layers.find(o=>o.id==='landmark')
   probe={main,other,concept:{subject:main.name,prop:other.name,path:[6,9,50,91,94,50,94,91],camera:'follow',pace:'middle'}}
 }
 const contents="import {stageAsset} from './packages/preview-engine/src/gsStage';import {setLivePictures} from './packages/preview-engine/src/motionImages';import {arrange,groupDirector} from './apps/desktop/src/renderer/src/lib/gsDirector';import {planGs} from './apps/desktop/src/renderer/src/lib/gsPlan';import {gsSnapshot} from './packages/project-schema/src/gsMotion';const pack="+data+";window.test="+run.toString()
 fs.writeFileSync(path.join(tmp,'unrelated-catalog.js'),'export const BUILTIN_DOC_CATALOG=[]')
 buildSync({stdin:{contents:'const probe='+JSON.stringify(probe)+';'+contents,resolveDir:dir},platform:'browser',alias:{'@kb/preview-engine':path.join(tmp,'unrelated-catalog.js')},bundle:true,outfile:path.join(tmp,'verify.js')})
 fs.writeFileSync(path.join(tmp,'verify.html'),'<meta charset=utf-8><script src=verify.js></script>')
 const res=spawnSync(require('electron'),[__filename,'--user-data-dir='+path.join(tmp,'verifyProfile')],{stdio:'inherit',windowsHide:true})
 process.exitCode=res.status??2
}else{
 const {app,BrowserWindow}=require('electron')
 app.whenReady().then(async()=>{const win=new BrowserWindow({show:false,webPreferences:{sandbox:true,contextIsolation:true}})
 win.webContents.on('console-message',e=>console.log(e.message?.slice(0,280)))
 await win.loadFile(path.join(tmp,'verify.html'))
 const {art,sheet,...report}=await win.webContents.executeJavaScript('(()=>{try{return window.test()}catch(e){console.log(e.stack);throw e}})()')
 write('画幅检查.jpg',Buffer.from(sheet,'base64'));write('图案检查.jpg',Buffer.from(art,'base64'))
 write('画幅与参数.json',JSON.stringify(report,null,2))
 console.log(report.cases.length,report.counts.reduce((n,x)=>n+x.tested,0),report.dead.slice(0,18),report.dead.length)
 app.exit(0)}).catch(e=>{console.error(e);app.exit(1)})
}
