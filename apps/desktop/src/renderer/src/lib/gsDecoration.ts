import type { GsPackage, GsStage } from '@kb/project-schema'

type Layer=NonNullable<GsPackage['scenes'][number]['layers']>[number]
type Obj=GsStage['objects'][number]
type Draw=Obj['draw'][number]

// Reserved component names are part of the authoring convention. This pass only
// touches a new plan, never the project renderer, user edits, or existing clips.
const meter=/(?:^|[_ -])(?:progress(?:bar)?|seekbar|loadingbar|timebar|playback_bar)(?:[_ \d-]|$)|进度条|进度环/i
const banned=/(?:^|[_ -])(?:cursor|caret|textcursor|typing_cursor|starburst|burst|explosion|item_?count|count_?badge|index_?badge|pager)(?:[_ \d-]|$)|光标线?|插入符|爆炸贴|爆炸星|放射线|数量标签|计数标签|项数标签/i
const count=/^(?:(?:共|总共|合计)?\s*\d+\s*(?:项|条|个项目)|(?:第\s*)?\d+\s*[/／]\s*\d+(?:\s*项)?|\d+\s+items?|(?:项数|数量|总计|items?)\s*[:：]?\s*\d+)$/i
const index=/\{\{(?:ordinal|index)\}\}/g
export function cleanGsText(template:string){
  if(template==='{{cue}}')return template
  let v=template.trim().replace(/^[|｜▎▏│┃▌▍_▁]+|[|｜▎▏│┃▌▍_▁]+$/g,'').trim()
  if(count.test(v.replace(index,'1')))return ''
  if(/\{\{(?:ordinal|index)\}\}/.test(v))v=v.replace(index,'').replace(/^[\s./／·#—:-]+|[\s./／·#—:-]+$/g,'')
  return v
}

function progressObject(o:Obj){
  if(meter.test(o.id+' '+o.name))return true
  // A thin horizontal filled track that grows by revealing its width. Leave data columns alone.
  return o.draw.every(d=>d.op==='box'&&d.w>=10*d.h&&d.h<=30)&&
    o.keys.some(k=>(k.reveal??1)<1)&&o.keys.some(k=>(k.reveal??1)===1)
}

export function hasGsProgress(pack:GsPackage){
  return pack.scenes.some(s=>s.stage?.objects.some(progressObject)||
    [...s.layers??[],...s.portrait??[]].some(l=>meter.test(l.id)))
}

// Catch unlabeled, filled, alternating-radius starbursts such as the old press artwork.
function spiked(d:Draw){
  if(d.op!=='path'||!d.fill||d.commands.at(-1)?.[0]!=='Z')return false
  const pts=d.commands.flatMap(c=>c[0]==='M'||c[0]==='L'?[{x:c[1],y:c[2]}]:[])
  const n=pts.length
  if(n<12||n%2||n!==d.commands.length-1)return false
  const x=pts.reduce((s,p)=>s+p.x,0)/n,y=pts.reduce((s,p)=>s+p.y,0)/n
  const r=pts.map(p=>Math.hypot(p.x-x,p.y-y))
  const peaks=r.filter((v,i)=>v>r[(i+n-1)%n]*1.2&&v>r[(i+1)%n]*1.2)
  return peaks.length===n/2
}

function cursor(d:Draw,draw:Draw[]){
  let w=0,h=0
  if(d.op==='box'){w=d.w;h=d.h}
  else if(d.op==='path'&&d.commands.length===2){
    const [a,b]=d.commands
    if(a[0]!=='M'||b[0]!=='L')return false
    w=Math.abs(a[1]-b[1])+(d.width??0);h=Math.abs(a[2]-b[2])+(d.width??0)
  }else return false
  return draw.some(t=>t.op==='text'&&Math.min(w,h)<=.12*t.size&&Math.max(w,h)>=.45*t.size&&Math.max(w,h)<=1.5*t.size)
}

export function cleanGsObjects(objects:Obj[],includeProgress=false):Obj[]{
  return objects.flatMap(o=>{
    const name=o.id+' '+o.name
    if(banned.test(name))return []
    if(progressObject(o)&&!includeProgress)return []
    const draw:Draw[]=[]
    for(const d of o.draw){
      if(d.op==='text'){
        const text=cleanGsText(d.text)
        if(text)draw.push({...d,text})
      }else if(!spiked(d)&&!cursor(d,o.draw))draw.push(d)
    }
    if(!draw.length||(!draw.some(d=>d.op==='text')&&o.draw.some(d=>d.op==='text')&&draw.every(d=>d.op==='box'||d.op==='oval')))return []
    return [{...o,draw}]
  })
}

export function cleanGsLayers(layers:Layer[],includeProgress=false):Layer[]{
  const removedCounter=layers.some(l=>l.type==='text'&&!cleanGsText(l.text))
  const out:Layer[]=[]
  for(const l of layers){
    if(banned.test(l.id)||(!includeProgress&&meter.test(l.id)))continue
    if(removedCounter&&/^(badge|tab|counter_bg|index_bg)$/.test(l.id))continue
    if(l.type!=='text'){out.push(l);continue}
    const text=cleanGsText(l.text)
    if(text)out.push({...l,text})
  }
  return out
}
