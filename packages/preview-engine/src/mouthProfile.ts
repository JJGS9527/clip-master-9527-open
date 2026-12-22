import type {FaceMeshFile} from './faceMeshCodec'

export type MouthProfile = {coupling?:Coupling; width:number; spreadWidth?:number; roundGap?:number; gap:number; parted:number; height:number; baseline:number; lift:number; top:number; bottom:number}
const shots = new WeakMap<FaceMeshFile,Map<number,MouthProfile|null>>()
const clamp = (x:number, lo:number, hi:number) => Math.max(lo,Math.min(hi,x))

type Coupling = {
  open:number; wide:number; cornerOpen:number; cornerWide:number
  upperOpen:number; upperWide:number; meanGap:number; meanWidth:number; meanHeight:number; meanUpper:number
}

/** Partial regression on the current shot. Removing head pitch and turn from
 * the measurements keeps a nod from becoming a jaw-opening instruction.
 * Shrink the slopes toward mild values for people with little variation. */
function fitCoupling(rows:number[][]):Coupling|undefined {
  if(rows.length<36)return
  // Gap, width, pitch, turn, chin, corner height, upper inner edge.
  const samples=rows.map(r=>[r[1],r[0],r[7],r[8],r[6],r[2],r[3]])
  const mean=samples[0].map((_,j)=>samples.reduce((v,x)=>v+x[j],0)/samples.length)
  const origin=[.16,-.12,.072,-.32,-.12,-.19]
  const ridge=[.057,.017,.012,.023]
  const m=ridge.map((k,i)=>[...ridge.map((_,j)=>i===j?k:0),
    ...[0,1,2].map(j=>i<=1?k*origin[j*2+i]:0)])
  for(const row of samples){
    const d=row.map((x,j)=>x-mean[j])
    const w=Math.min(1,.09/Math.max(.001,Math.abs(d[4])),.085/Math.max(.001,Math.abs(d[5])))
    for(let i=0;i<4;i++)for(let j=0;j<7;j++)m[i][j]+=w*d[i]*d[j]
  }
  for(let i=0;i<4;i++){
    const pivot=m[i][i]
    if(!(pivot>1e-8))return
    for(let j=i;j<7;j++)m[i][j]/=pivot
    for(let k=0;k<4;k++)if(k!==i){
      const x=m[k][i]
      for(let j=i;j<7;j++)m[k][j]-=x*m[i][j]
    }
  }
  return {
    open:clamp(m[0][4],.065,.32),wide:clamp(m[1][4],-.34,.075),
    cornerOpen:clamp(m[0][5],-.04,.17),cornerWide:clamp(m[1][5],-.56,.06),
    upperOpen:clamp(m[0][6],-.24,-.036),upperWide:clamp(m[1][6],-.46,.15),
    meanGap:mean[0],meanWidth:mean[1],meanHeight:mean[5],meanUpper:mean[6]
  }
}

/** Infer the neutral mouth from this shot alone. Each fit uses a fixed sample
 * of the track, so reverse playback and direct seeks produce identical poses.
 * All lengths except aperture are relative to the outer eye span. */
export function measureMouth(file:FaceMeshFile,index:number):MouthProfile|undefined {
  const {header:h,coords,weights}=file
  if(h.points!==478||!(h.w>0&&h.h>0&&h.scale>0)||!Number.isFinite(index)||index<0||index>=h.count)return
  let first=0,end=h.count
  for(const cut of h.cuts??[]){
    if(!Number.isInteger(cut)||cut<=0||cut>=h.count)continue
    if(cut>index)end=Math.min(cut,end)
    else first=Math.max(cut,first)
  }
  let cache=shots.get(file)
  if(!cache){cache=new Map();shots.set(file,cache)}
  if(cache.has(first))return cache.get(first)??undefined
  const values:number[][]=[]
  const step=Math.max(1,Math.ceil((end-first)/420))
  for(let i=first;i<end;i+=step){
    if(!(weights[i]>=185)||coords.length<(i+1)*956)continue
    const at=i*956
    const x=(k:number)=>coords[at+2*k]*h.w/h.scale
    const y=(k:number)=>coords[at+2*k+1]*h.h/h.scale
    const dx=x(263)-x(33),dy=y(263)-y(33),eye=Math.hypot(dx,dy)
    const width=Math.hypot(x(308)-x(78),y(308)-y(78))
    if(eye<10||width<.25*eye||width>.79*eye)continue
    const down=(k:number)=>((y(k)-y(2))*dx-(x(k)-x(2))*dy)/(eye*eye)
    const g=clamp((down(14)-down(13))*eye/width,0,.65)
    const level=(down(78)+down(308))*.5
    const turn=((x(4)-x(33))*dx+(y(4)-y(33))*dy)/(eye*eye)
    if(Math.abs(turn-.5)>.32||level<.055||level>.52)continue
    const chin=down(152),pitch=-down(33)
    values.push([width/eye,g,level,down(13),down(13)-down(0),down(17)-down(14),chin,pitch,turn-.5])
  }
  const percentile=(rows:number[][],j:number,q:number)=>rows.map(r=>r[j]).sort((a,b)=>a-b)[Math.floor((rows.length-1)*q)]
  if(values.length<12){cache.set(first,null);return}
  const g=percentile(values,1,.92),w=percentile(values,0,.69)
  const spread=g-percentile(values,1,.12)
  const closed=values.filter(v=>v[1]<Math.min(.05,.25*g))
  const open=values.filter(v=>v[1]>g*.52&&v[1]<g*1.16)
  const height=percentile(values,2,.5)
  const baseline=closed.length>=5 ? percentile(closed,3,.5) : height+.045*w
  const lift=(open.length>=5&&closed.length>=5) ?
    clamp((baseline-percentile(open,3,.5))/(Math.max(.09,percentile(open,1,.5))*w),.16,.54) : .32
  // A small relaxed aperture is appropriate only on shots where the
  // speaker usually keeps the lips apart. Closed portraits stay at zero.
  const parted=g>.14&&spread>.08?clamp(percentile(values,1,.26),0,.116)*
    clamp((percentile(values,1,.15)-.022)/.046,0,1):0
  const coupling=g>.14&&spread>.08?fitCoupling(values.filter(r=>r[6]>.37&&r[6]<1.22)):undefined
  // Only speakers with a broad range of smiles need extra lateral travel.
  // Ignore the last few percent of widths (tracking noise and extreme poses).
  const spreadWidth=coupling&&values.length>=55?clamp((percentile(values,0,.92)-w-.024)*.86,0,.04):0
  // Narrow poses are ambiguous. Only infer an aperture when the speaker
  // consistently leaves a small slit. Discard turns and wide-open vowels.
  const narrow=coupling?values.filter(r=>r[0]<.875*w&&Math.abs(r[8])<.18):[]
  const slit=narrow.length>=18?percentile(narrow,1,.24):0
  const roundGap=Math.min(slit,.04)*clamp((slit-.019)/.01,0,1)*clamp((.095-slit)/.045,0,1)
  const model={width:w,spreadWidth,roundGap,parted,coupling,gap:g>.14&&spread>.08?clamp(g,.195,.35):0,height,baseline,lift,
    top:clamp(percentile(values,4,.5),.035,.145),
    bottom:clamp(percentile(values,5,.5),.055,.18)}
  cache.set(first,model)
  return model
}
