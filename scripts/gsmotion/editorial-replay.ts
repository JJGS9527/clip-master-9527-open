// Offline replay for developers. Execute the archive through the same isolated WASM VM as the editor.
// Input contains only timed cues and model observations. No cut boundaries or hand-set shot list.
import {readFileSync,statSync} from 'node:fs'
import {strict as assert} from 'node:assert'
import {readGsArchive} from '../../apps/desktop/src/main/gsArchive'
import {openGsProgram} from '../../apps/desktop/src/renderer/src/lib/gsSandbox'
import {gsProgramFrame,checkGsCamera} from '../../packages/project-schema/src/gsMotion'
type Cue={text:string;start:number;end:number}
async function main(){
 const [archive,file,ratioArg]=process.argv.slice(2)
 if(!archive||!file)throw Error('node replay.mjs <风格包.GSmotion> <输入.json> [9:16 或 all]')
 assert.ok(statSync(file).size<=8*1024*1024,'请把测试输入控制在 8 MiB 内')
 const data=JSON.parse(readFileSync(file,'utf8').replace(/^\uFEFF/,''))
 const {loaded:p}=await readGsArchive(archive)
 if(!p.program)throw Error('只接受 2.0 格式的独立风格包')
 const director=p.data.rules.director!
 const {fps,start,end,mode,hostRatio}=data.common
 assert.ok([fps,start,end,hostRatio].every(Number.isFinite)&&fps>0&&fps<=120&&start>=0&&end>start)
 assert.ok(mode==='animation'||mode==='auto')
 const cues:Cue[]=data.cues
 assert.ok(Array.isArray(cues)&&cues.length>0&&cues.length<=5000)
 for(let i=0;i<cues.length;i++){
   const c=cues[i]
   assert.ok(c&&Number.isInteger(c.start)&&Number.isInteger(c.end)&&c.end>c.start&&c.start>=start&&c.start<end&&(!i||c.start>=cues[i-1].start))
   assert.ok(typeof c.text==='string'&&c.text.trim()&&c.text.length<=4096)
 }
 const ratios=ratioArg==='all'?p.manifest.aspectRatios:[ratioArg||data.aspect||'16:9']
 const reports=[]
 for(const ratio of ratios){
   if(!p.manifest.aspectRatios.includes(ratio))throw Error('包没有声明 '+ratio)
   const [w,h]=ratio.split(':').map(Number)
   const common={fps,start,end,hostRatio,mode,ratio:w/h,progress:false}
   const vm=await openGsProgram(p.program,p.data)
   const began=performance.now()
   try{
     const edges=vm.call('divide',{...common,cues}) as number[]
     assert.ok(Array.isArray(edges)&&edges[0]===start&&edges.at(-1)===end&&edges.length>=2&&edges.length<=p.data.rules.maxShots+1)
     assert.ok(edges.every((n,i)=>Number.isInteger(n)&&(!i||n>edges[i-1]&&n-edges[i-1]<=fps*12)))
     const cuts=edges.slice(1).map((stop,i)=>{
       const a=edges[i],rows=cues.filter(c=>c.start>=a&&c.start<stop)
       const first=rows[0]??cues.filter(c=>c.start<=a).at(-1)??cues[0]
       return {cue:cues.indexOf(first)+1,start:a,end:stop,text:rows.map(x=>x.text).join(' ')||first.text}
     })
     assert.ok(Array.isArray(data.decisions)&&cuts.length===data.decisions.length,
       '新分句得到 '+cuts.length+' 镜，请为这个包生成相应数量的语义观察，当前有 '+(data.decisions?.length??0)+' 项')
     if(director.analysis)for(const [i,decision] of data.decisions.entries()){
        for(const f of director.analysis.fields){
          const s=decision?.[f.name]
          assert.ok(typeof s==='string'&&(!f.values||f.values.includes(s)),'镜头 '+(i+1)+' 的 '+f.name+' 不符合当前包声明')
        }
     }
     vm.feed('cuts',cuts);vm.feed('decisions',data.decisions)
     const req=vm.call('prepare',common) as {name:string;description:string}[]
     assert.ok(Array.isArray(req)&&req.length<=512)
     for(const q of req)assert.ok(typeof q.name==='string'&&q.name.trim()&&q.name.length<=48&&typeof q.description==='string'&&q.description.length<=260)
     const missing:string[]=[]
     const art=Object.fromEntries(req.map(q=>{
        let found=data.art&&Object.hasOwn(data.art,q.name)?data.art[q.name]:director.catalog.find(x=>x.name===q.name)
        if(!found){missing.push(q.name);found={name:q.name,origin:'generated',draw:[{op:'oval',x:0,y:0,w:144,h:137,fill:'#CC4949'}]}}
        return [q.name,found]
     }))
     vm.feed('art',art)
     const results=[]
     for(const [index,c] of cuts.entries()){
       const payload=vm.call('compose',{...common,index})
       const frame=gsProgramFrame.parse(payload)
       assert.ok(p.data.scenes.some(q=>q.id===frame.scene))
       checkGsCamera(frame.stage,(c.end-c.start)/fps)
       if(mode==='animation'){
          assert.equal(frame.stage.subject,'none')
          assert.ok(frame.stage.objects.every(o=>!o.anchor&&o.draw.every(z=>z.op!=='media')))
       }
       const objects=frame.stage.objects,visible=[...new Set(objects.flatMap(o=>o.draw.flatMap(z=>z.op==='text'?[z.text]:[])))]
       const maxChars=JSON.stringify(frame.stage).length
       const actualNames=objects.map(o=>o.id)
       const motion=objects.filter(o=>o.keys.some(k=>['x','y','angle','scale','alpha','reveal','depth'].some(key=>k[key as keyof typeof k]!==o.keys[0][key as keyof typeof k]))).map(o=>o.id)
       const sampled:Record<string,unknown>[]=[]
       if(Array.isArray(data.requirements))for(const rule of data.requirements.filter((x:any)=>x.shot===index+1&&(!x.ratios||x.ratios.includes(ratio)))){
         if(rule.count){
           const n=actualNames.filter(k=>k.startsWith(rule.count.prefix)).length
           assert.equal(n,rule.count.equals,'第 '+(index+1)+' 镜对象数量 '+rule.count.prefix)
         }
         if(rule.has)for(const id of rule.has)assert.ok(actualNames.includes(id),'第 '+(index+1)+' 镜缺 '+id)
         if(rule.excludes)for(const id of rule.excludes)assert.ok(!actualNames.includes(id),'第 '+(index+1)+' 镜不应有 '+id)
         if(rule.moves)for(const id of rule.moves)assert.ok(motion.includes(id),'第 '+(index+1)+' 镜没有安排运动 '+id)
         if(rule.text)for(const txt of rule.text)assert.ok(visible.includes(txt),'第 '+(index+1)+' 镜缺文字 '+txt)
         // Exact keyframe samples, after synchronization. A pan of the whole
         // stage must not be mistaken for an actual change of a pendulum angle.
         for(const check of rule.channels??[]){
           const prop=String(check.key)
           assert.ok(['x','y','angle','alpha','scale','reveal','depth'].includes(prop))
           const record=objects.find(o=>o.id===check.id)
           const desc='第 '+(index+1)+' 镜 '+check.id+'.'+prop
           assert.ok(record,desc+' 缺少对应对象')
           const a=check.from??0,b=check.to??1
           assert.ok(Number.isFinite(a)&&Number.isFinite(b)&&a>=0&&a<=b&&b<=1,desc+' 时间窗')
           const values=record.keys.filter(k=>typeof k.at==='number'&&k.at>=a&&k.at<=b)
            .map(k=>Number(k[prop as keyof typeof k]??(['scale','alpha','reveal'].includes(prop)?1:0)))
           assert.ok(values.length&&values.every(Number.isFinite),desc+' 区间缺少数值关键帧')
           const peak=Math.max(...values),floor=Math.min(...values)
           const measures={peak,floor,range:peak-floor,first:values[0],last:values[values.length-1]}
           for(const item of ['min','max'] as const)for(const [metric,target] of Object.entries(check[item]??{})){
             assert.ok(Object.hasOwn(measures,metric)&&typeof target==='number'&&Number.isFinite(target))
             const actual=measures[metric as keyof typeof measures]
             assert.ok(item==='min'?actual>=target:actual<=target,desc+' '+metric+' 实际 '+actual+' 期望 '+item+' '+target)
           }
           sampled.push({id:check.id,key:prop,from:a,to:b,...measures})
         }
         if(rule.sounds)for(const id of rule.sounds){
           assert.ok(frame.stage.events?.some(e=>e.id.startsWith(id)&&!!e.sound),'第 '+(index+1)+' 镜缺少声音 '+id)
         }
         if(rule.silent)for(const id of rule.silent){
           assert.ok(!frame.stage.events?.some(e=>e.id.startsWith(id)&&!!e.sound),'第 '+(index+1)+' 镜出现多余声音 '+id)
         }
       }
       results.push({shot:index+1,from:c.start,to:c.end,focus:frame.focus,action:frame.action,subject:frame.stage.subject,captionY:frame.caption?.y,
         objects:actualNames,motion,visible,maxChars,...(sampled.length?{sampled}:{})})
     }
     reports.push({ratio,mode,shots:results.length,computedMs:Math.round(performance.now()-began),maxFrameChars:Math.max(...results.map(r=>r.maxChars)),placeholder:missing,results})
   }finally{vm.dispose()}
 }
 console.log(JSON.stringify({key:p.key,sha256:p.digest,offline:true,reports},null,2))
}
main().catch(err=>{console.error(String(err?.message||err).slice(0,1800));process.exitCode=1})
