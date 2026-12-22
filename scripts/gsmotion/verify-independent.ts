import {readGsArchive} from '../../apps/desktop/src/main/gsArchive'
import {openGsProgram} from '../../apps/desktop/src/renderer/src/lib/gsSandbox'
import {gsProgramFrame,checkGsCamera} from '../../packages/project-schema/src/gsMotion'
import {strict as assert} from 'node:assert'

async function check(path:string){
  const {loaded:p}=await readGsArchive(path)
  if(!p.program)throw Error('仅支持 2.0 的程序包')
  const d=p.data.rules.director!
  let total=0, count=0
  const cues=Array.from({length:21},(_,j)=>({text:'新物体经过参照物',start:j*48,end:j*48+46}))
  for(const mode of ['auto','animation'])for(const r of p.manifest.aspectRatios){
    const [w,h]=r.split(':').map(Number)
    const vm=await openGsProgram(p.program,p.data)
    try{
      const args={mode,fps:30,start:0,end:1008,hostRatio:mode==='auto'?.5625:0,ratio:w/h,progress:false}
      const edges=vm.call('divide',{...args,cues}) as number[]
      assert.ok(Array.isArray(edges)&&edges.length>1&&edges.length<=p.data.rules.maxShots+1&&edges[0]===0&&edges.at(-1)===args.end)
      assert.ok(edges.every((n,i)=>Number.isInteger(n)&&(!i||n>edges[i-1]&&n-edges[i-1]<=args.fps*12)))
      const cuts=edges.slice(1).map((end,i)=>{
        const start=edges[i],rows=cues.filter(c=>c.start>=start&&c.start<end)
        const first=rows[0]??cues.filter(c=>c.start<=start).at(-1)??cues[0]
        return {cue:cues.indexOf(first)+1,start,end,text:rows.map(c=>c.text).join(' ')||first.text}
      })
      const concepts=['pass','circle','approach','apart','exchange','inspect']
      const data=cuts.map((c,i)=>({headline:'新的观察',detail:'参照物',art:-1,next:-1,presenter:i%2===0,action:['flow','pair','swap','solo','scale'][i%5],
        concept:{subject:'新物体',prop:i%3?'参照物':'',appearance:'object',propAppearance:'reference',path:[6,50,50,9,94,50,94,50],
          staging:concepts[i%6],pace:'middle',camera:'follow',trail:true}}))
      vm.feed('cuts',cuts);vm.feed('decisions',d.analysis?cuts.map((c,i)=>{
        const fields:Record<string,string>={headline:'新的观察',detail:'参照物',hero:i===0?'圆球':'新物体',hero_en:'object',other:i%3?'参照物':'',other_en:'reference'}
        return Object.fromEntries(d.analysis!.fields.map(f=>[f.name,f.values?.[i%f.values.length]??fields[f.name]??c.text]))
      }):data)
      const req=vm.call('prepare',args) as {name:string;description:string}[]
      assert.ok(Array.isArray(req)&&req.length<=512)
      for(const item of req){
        assert.ok(typeof item.name==='string'&&item.name.trim().length>0&&item.name.length<=48&&typeof item.description==='string'&&item.description.length<=260)
      }
      vm.feed('art',Object.fromEntries(req.map(x=>[x.name,{name:x.name,origin:'generated',draw:d.catalog.find(entry=>entry.name===x.name)?.draw||[{op:'oval',x:0,y:0,w:120,h:100,fill:'#FFAA00'}]}])))
      for(const [index,cut] of cuts.entries()){
        const x=vm.call('compose',{...args,index,ratio:w/h}) as any
        assert.ok(p.data.scenes.find(s=>s.id===x.scene))
        const result=gsProgramFrame.safeParse(x)
        if(!result.success)throw Error(r+' '+mode+' '+index+' '+result.error.message.slice(0,420))
        const {stage,frameFace}=result.data
        assert.ok(p.data.rules.rules.some(v=>v.scene===x.scene))
        if(frameFace)assert.ok(stage.objects.find(v=>v.id===frameFace.object)?.draw[0].op==='media')
        for(const a of stage.objects.flatMap(o=>o.draw))if(a.op==='media')assert.ok(a.slot==='presenter'&&mode!=='animation')
        checkGsCamera(stage,(cut.end-cut.start)/30)
        if(mode==='animation')assert.equal(stage.subject,'none')
        count++
      }
      total++
    }finally{vm.dispose()}
  }
  console.log(JSON.stringify({key:p.key,sha256:p.digest,modesAndRatios:total,framesPlanned:count}))
}
async function main(){
  if(process.argv.length<3)throw Error('node verify.mjs 风格包.GSmotion')
  for(const f of process.argv.slice(2))await check(f)
}
main().catch(e=>{console.error(e);process.exitCode=1})