import type {GsPackage,GsStage} from '@kb/project-schema'
import type {GsDecision} from '../../../shared/gsArt'
type Director=NonNullable<GsPackage['rules']['director']>
type Brush=NonNullable<Director['atelier']>
type Atom=GsStage['objects'][number]['draw'][number]
type Path=Extract<Atom,{op:'path'}>
type XY=[number,number]
export type Artwork={name:string;draw:Atom[];origin:'generated'|'catalog';prompt?:string;seed?:number;model?:string}
export type ArtMap=Map<string,Artwork>
const side=256
const at=(x:number,y:number)=>y*side+x
const round=(x:number)=>Math.round(x*10)/10

/** Follow clockwise pixel edges. Interior holes get opposite winding, so nonzero fill preserves them. */
function contours(data:Uint8Array, id:number){
  const lines=new Map<number,number[]>()
  const edge=(a:number,b:number)=>{
    const prev=lines.get(a)
    if(prev)prev.push(b)
    else lines.set(a,[b])
  }
  const inside=(v:number)=>id===0?v>0:v===id
  for(let y=1;y<side-1;y++)for(let x=1;x<side-1;x++){
    const i=at(x,y)
    if(!inside(data[i]))continue
    if(!inside(data[i-side]))edge(i,i+1)
    if(!inside(data[i+1]))edge(i+1,i+side+1)
    if(!inside(data[i+side]))edge(i+side+1,i+side)
    if(!inside(data[i-1]))edge(i+side,i)
  }
  const rings:{area:number;points:XY[]}[]=[]
  for(const start of lines.keys()){
    while(lines.has(start)){
      let i=start,area=0
      const points:XY[]=[]
      do{
        const x=i%side,y=Math.floor(i/side)
        points.push([x,y])
        const next=lines.get(i)!
        i=next.pop()!
        if(!next.length)lines.delete(at(x,y))
        area+=x*Math.floor(i/side)-y*(i%side)
      }while(i!==start)
      if(Math.abs(area)>=20)rings.push({points,area:Math.abs(area)/2})
    }
  }
  return rings.sort((a,b)=>b.area-a.area)
}

function reduce(points:XY[],eps:number){
  const ends=[...points,points[0]]
  const selected=new Uint8Array(ends.length)
  selected[0]=1
  const queue=[[0,points.length]]
  while(queue.length){
    const [a,b]=queue.pop()!,[x,y]=ends[a]
    const dx=ends[b][0]-x,dy=ends[b][1]-y
    let best=eps*eps,split=0
    for(let i=a+1;i<b;i++){
      const u=ends[i][0]-x,v=ends[i][1]-y
      const t=Math.max(0,Math.min(1,(u*dx+v*dy)/(dx*dx+dy*dy||1)))
      const e=(u-t*dx)**2+(v-t*dy)**2
      if(e>best){best=e;split=i}
    }
    if(split){selected[split]=1;queue.push([a,split],[split,b])}
  }
  return points.filter((_,i)=>selected[i])
}

// Zero is background, 1..6 are ink, paper, accent, signal, cool and shade. White enclosed by ink stays paper.
function separate(rgba:Uint8ClampedArray){
  const data=new Uint8Array(side*side)
  let borders=0
  const q:number[]=[]
  for(let i=0;i<data.length;i++){
    const r=rgba[4*i],g=rgba[4*i+1],b=rgba[4*i+2]
    const max=Math.max(r,g,b),min=Math.min(r,g,b)
    const edge=i%side===0||i%side===side-1||i<side||i>=data.length-side
    const bg=rgba[4*i+3]<100||(min>208&&max-min<36)
    if(edge){q.push(i);if(!bg)borders++;continue}
    data[i]=bg?7:max<90?1:max-min<33?(max<135?1:2):b>r||g>r+8?(max<160?6:5):g>r*.59?3:4
  }
  if(borders>14)throw Error('轮廓触边或背景复杂')
  for(let j=0;j<q.length;j++){
    const i=q[j]
    for(const m of [i-side,i-1,i+1,i+side])if(data[m]===7){data[m]=0;q.push(m)}
  }
  const copy=data.slice()
  for(let i=side+1;i<data.length-side-1;i++){
    const v=copy[i]
    const a=copy[i-1],b=copy[i+1],c=copy[i-side],d=copy[i+side]
    const fill=a===b&&(a===c||a===d)?a:c===d&&(c===a||c===b)?c:v
    data[i]=fill===7?2:fill
  }
  return data
}

export function tracePrint(rgba:Uint8ClampedArray,brush:Brush):Atom[]{
  if(rgba.length!==side*side*4)throw Error('画板尺寸异常')
  const pixels=separate(rgba)
  const base=contours(pixels,0).filter(r=>r.area>=38)
  if(!base.length||base[0].area<700||base[0].area>side*side*.87)throw Error('主体轮廓过小或未分离')
  let l=side,r=0,t=side,b=0
  for(const ring of base)for(const [x,y] of ring.points){l=Math.min(l,x);r=Math.max(r,x);t=Math.min(t,y);b=Math.max(b,y)}
  const scale=181/Math.max(r-l,b-t)
  const paths=[base,...[2,3,4,5,6].map(id=>contours(pixels,id))]
  const colors=['$ink','$paper','$accent','$signal',brush.cool,brush.shade]
  for(const tolerance of [.88,1.22,1.72,2.38,3.3]){
    const atoms:Atom[]=[]
    for(let i=0;i<paths.length;i++){
      const commands:Path['commands']=[]
      for(const ring of paths[i]){
        let eps=tolerance
        let points=reduce(ring.points,eps)
        while(points.length>190)points=reduce(ring.points,eps*=1.3)
        if(points.length<3)continue
        if(commands.length+points.length>252)break
        const ps=points.map(([x,y])=>[round((x-(r+l)/2)*scale),round((y-(t+b)/2)*scale)] as XY)
        const mid=(a:XY,c:XY):XY=>[round((a[0]+c[0])/2),round((a[1]+c[1])/2)]
        commands.push(['M',...mid(ps.at(-1)!,ps[0])])
        for(const [j,p] of ps.entries())commands.push(['Q',...p,...mid(p,ps[(j+1)%ps.length])])
        commands.push(['Z'])
      }
      if(!commands.length)continue
      const path:Path={op:'path',x:0,y:0,fill:colors[i],commands}
      if(i===0){
        if(brush.offset)atoms.push({...path,x:brush.offset,y:brush.offset*1.45,fill:brush.shade})
        if(brush.outline)Object.assign(path,{stroke:brush.edge??'$paper',width:brush.outline*2})
      }
      atoms.push(path)
    }
    if(atoms.length<(brush.offset?3:2))throw Error('没有提取到套色层')
    if(JSON.stringify(atoms).length<25900)return atoms
  }
  throw Error('图形轮廓超过镜头预算')
}

function seedOf(word:string){
  let n=12377
  for(const c of word)n=(Math.imul(n,31)+c.charCodeAt(0))>>>0
  return n%2147483000
}

async function drawObject(name:string,description:string,brush:Brush,attempt:number):Promise<Artwork>{
  // Unlike imported artwork, generation has no reference image, user-supplied file, custom model or network endpoint.
  const prompt=brush.prompt?[description||name,brush.style,brush.prompt,attempt?'Full object inside wide white margins.':''].join('. '):['Single centered '+(description||name)+'.',brush.style+'.',
    'High contrast flat vector die-cut illustration, thick closed black outlines, solid fills, full object isolated on pure white, large empty white margins on every side. No letters or text, no other objects, no shadow, no border.',
    attempt?'Small icon completely visible in the middle third of a blank white page.':''].join(' ')
  const seed=seedOf(name)+attempt
  const model='flux2-klein-4b'
  const result=await window.desktop.generateImage({engine:'server',modelId:model,prompt,
    seed,steps:4,cfgScale:1,width:512,height:512,previewMode:'none',requestId:'gsmotion-'+crypto.randomUUID()})
  if(!result.ok||!result.path)throw Error('本机绘制失败 '+result.message.slice(0,160))
  const img=new Image()
  img.src=window.desktop.toMediaUrl(result.path)
  await img.decode()
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=side
  const ctx=canvas.getContext('2d')!
  ctx.drawImage(img,0,0,side,side)
  const draw=tracePrint(ctx.getImageData(0,0,side,side).data,brush)
  return {name,draw,origin:'generated',prompt,seed,model}
}

export async function illustrate(decisions:GsDecision[],d:Director,progress?:(s:string)=>void,requests?:{name:string;description:string}[]){
  const art:ArtMap=new Map()
  const subjects=new Map<string,string>()
  for(const role of ['subject','prop'] as const)for(const {concept:c} of decisions){
    if(!c||!c[role]||subjects.has(c[role]))continue
    subjects.set(c[role],role==='subject'?c.appearance:c.propAppearance)
  }
  for(const item of requests??[])subjects.set(item.name,item.description)
  const brush=d.atelier!
  let created=0
  const omitted:string[]=[]
  for(const [name,desc] of subjects){
    const known=d.catalog.find(a=>a.name===name)
    if(known){
      art.set(name,{name,origin:'catalog',draw:[...known.draw,...(known.detail||[])].slice(0,48)})
      continue
    }
    if(!desc){omitted.push(name);continue}
    if(created>=brush.maxNew){omitted.push(name);continue}
    progress?.('正在绘制「'+name+'」 '+(art.size+1)+' / '+subjects.size)
    for(let attempt=0;attempt<2;attempt++){
      try{
        art.set(name,await drawObject(name,desc,brush,attempt))
        created++
        break
      }catch(e){
        if(String(e).includes('本机绘制失败'))throw e
        if(attempt)omitted.push(name)
      }
    }
  }
  return {art,warning:omitted.length?'未取得完整轮廓，改用原词或省略次图。'+omitted.join('、'):undefined}
}
