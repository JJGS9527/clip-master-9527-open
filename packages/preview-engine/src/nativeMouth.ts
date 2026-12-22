import type { NativeMouthBank } from './lipData'
import type { OralTexture } from './lipCavity'
import { numParam, type MotionValues } from './motionParams'

const sat=(x:number)=>Math.max(0,Math.min(1,x))
function smooth(x:number) { const y=sat(x);return y*y*(3-2*y) }
const stride=96*48
type Plate={gap:number;rgb:Uint8Array;bright:number;upper:number;lower:number;tissue:number;peak:number;split:number;joint:number}
type Anchors={upper:Plate;wide:Plate;round:Plate;crown:Plate;reveal:number;support:number}
const cache=new WeakMap<NativeMouthBank,Anchors|null>()

function rowProfile(rgb:Uint8Array,gap:number) {
  // The original masks can call a very narrow shadow "upper teeth".
  // Require two distinct enamel peaks separated by a real darker recess
  // before using an image as a reference for both rows.
  const rows:number[]=[]
  for(let j=0;j<=16;j++){
    const y=Math.round(39.5+140*gap*(.06*j-.26))
    let r=0,g=0
    for(let x=68;x<124;x++){
      const k=(192*y+x)*3
      r+=rgb[k];g+=rgb[k+1]
    }
    rows.push(g/(56*255)*smooth((76-(r-g)/56)/52))
  }
  let split=0,joint=.44
  for(let j=3;j<=10;j++){
    const hi=Math.max(...rows.slice(0,j)),lo=Math.max(...rows.slice(j+1))
    const dip=Math.min(hi,lo)-rows[j]
    if(dip>split){split=dip;joint=.02+.06*j}
  }
  return {peak:Math.max(...rows),split,joint}
}

// The registered reference is resampled twice before display. Compensate
// for that loss once, only within visible, nearly neutral tooth surfaces.
// Use the same limited luma residual for RGB to avoid coloured edge halos.
function retainEnamel(rgb:Uint8Array) {
  const src=rgb.slice()
  const g=(x:number,y:number)=>src[(y*192+x)*3+1]
  for(let y=12;y<=85;y++)for(let x=20;x<172;x++){
    const i=(192*y+x)*3
    const green=src[i+1],red=src[i]
    const enamel=smooth((green-43)/52)*smooth((64-(red-green))/38)
    if(!enamel)continue
    const coarse=(g(x-3,y)+g(x+3,y)+g(x,y-3)+g(x,y+3))*.125+
      (g(x-2,y-2)+g(x+2,y-2)+g(x-2,y+2)+g(x+2,y+2))*.125
    const fine=.25*(g(x-1,y)+g(x+1,y)+g(x,y+1)+g(x,y-1))
    const delta=Math.round(enamel*Math.max(-14,Math.min(11,.53*(green-coarse)+.34*(green-fine))))
    for(let c=0;c<3;c++)rgb[i+c]=Math.min(255,Math.max(0,src[i+c]+delta))
  }
}

// Recover the original 2x RGB from the same registered references used by
// the conditional decoder. The last planes are upper/lower/tooth-free tissue.
export function nativeSurfaces(bank:NativeMouthBank) {
  if(cache.has(bank))return cache.get(bank)
  if(bank.keys.length!==144||bank.packed.length!==24*15*stride)return
  const list:Plate[]=[]
  for(let k=0;k<24;k++){
    const gap=bank.keys[6*k]
    if(!(gap>.043&&gap<.51)||bank.keys[6*k+5]>.75)continue
    const data=bank.packed, start=k*stride*15
    const rgb=new Uint8Array(192*96*3)
    let upper=0,lower=0,tissue=0
    for(let i=0;i<stride;i++){
      upper+=data[start+12*stride+i]
      lower+=data[start+13*stride+i]
      tissue+=data[start+14*stride+i]
      const at=3*(Math.floor(i/96)*384+2*(i%96))
      for(let c=0;c<3;c++){
        const src=start+i+4*c*stride
        rgb[at+c]=data[src]
        rgb[at+3+c]=data[src+stride]
        rgb[at+576+c]=data[src+2*stride]
        rgb[at+579+c]=data[src+3*stride]
      }
    }
    let n=0,bright=0
    for(let j=Math.round(40-gap*32);j<40+gap*83;j++)for(let x=59;x<133;x++){
      const at=3*(j*192+x),r=rgb[at],g=rgb[at+1]
      bright+=smooth((g-64)/64)*smooth((50-(r-g))/33)
      n++
    }
    const norm=1/(255*3100*gap)
    list.push({gap,rgb,...rowProfile(rgb,gap),bright:bright/n,upper:sat(upper*norm),lower:sat(lower*norm),tissue:sat(tissue*norm)})
  }
  if(list.length<5){cache.set(bank,null);return}
  // Select identities of the surfaces once, never on a frame-by-frame KNN.
  // This prevents a nearest-sample boundary from changing the person's teeth.
  const best=(score:(p:Plate)=>number)=>list.reduce((a,b)=>score(b)>score(a)?b:a)
  const g=Math.min(.34,Math.max(...list.map(p=>p.gap)))
  const upper=best(p=>.38*p.upper+p.peak+.2*p.bright-.42*p.lower-.34*Math.abs(p.gap/g-.68)-.24*p.split)
  const wide=best(p=>1.25*p.split+.6*p.peak+.45*Math.min(p.upper,p.lower)+.14*p.upper-
    .48*Math.abs(p.gap/g-.91)-.28*Math.abs(p.joint-.43))
  const round=best(p=>-.92*p.peak-.27*p.upper-.23*p.lower-.26*p.bright+.15*p.tissue-.3*Math.abs(p.gap/g-.76))
  // Estimate when a second row first becomes visible for this person.
  // A wide smile often shows just one row even with the lips apart.
  const gaps=list.filter(p=>p.peak>.26&&p.split>Math.max(.034,p.peak*.071))
    .map(p=>p.gap).sort((a,b)=>a-b)
  const firstReveal=gaps.length>=3?Math.max(.55*wide.gap,Math.min(wide.gap,gaps[Math.floor((gaps.length-1)*.32)])):.92*wide.gap
  // A single broad smile in the bank does not make two arches typical.
  // Ease the transition toward the speaker's clearly separated examples.
  const distinct=list.filter(p=>p.peak>.26&&p.split>.12).map(p=>p.gap).sort((a,b)=>a-b)
  const support=smooth((distinct.length-2)/5)
  const typical=distinct.length>=2 ? distinct[Math.floor((distinct.length-1)/2)] : firstReveal
  const reveal=firstReveal+.4*Math.min(.035,Math.max(0,typical-firstReveal))
  // A broad, uninterrupted view of the maxillary row can retain the
  // tooth surface where the open-mouth frame only recorded a shadow.
  // Pick it once per bank. The split frame still owns both cutting edges.
  const crown=best(p=>p.peak+.53*p.bright+.31*p.upper-.18*p.lower-
    .22*Math.abs(p.gap/g-.76)-1.6*p.split-.2*p.tissue)
  for(const p of new Set([upper,wide]))if(p!==round&&p.peak>.26)retainEnamel(p.rgb)
  const result={upper,wide,round,crown,reveal,support}
  cache.set(bank,result)
  return result
}

function sample(p:Plate,x:number,y:number,c:number) {
  const i=Math.floor(x),j=Math.floor(y),u=x-i,v=y-j
  const a=(j*192+i)*3+c,b=a+576
  return (p.rgb[a]*(1-u)+p.rgb[a+3]*u)*(1-v)+(p.rgb[b]*(1-u)+p.rgb[b+3]*u)*v
}

/** Reproject a fixed set of the speaker's real oral surfaces through the
 * current measured aperture. Teeth stay anchored to the upper arch; the
 * lower arch follows the jaw. No skin or outer lip pixels are replaced. */
export function restoreNative(tex:OralTexture,bank:NativeMouthBank,v:MotionValues,gap:number,yaw:number,crown:number,draft=false) {
  const amount=sat(numParam(v,'nativeDetail',0))*smooth((gap-.013)/.033)*
    (1-smooth((Math.abs(yaw-.5)-.12)/.18))
  if(!amount&&(!draft||Math.abs(yaw-.5)>.30))return 0
  const set=nativeSurfaces(bank)
  if(!set)return 0
  const {upper,wide,round,reveal,support}=set
  const {width:w,height:h,pixels}=tex
  const archScale=Math.max(.78,Math.min(1.15,numParam(v,'__archScale',1)))
  const relative=gap*archScale/Math.max(.16,wide.gap)
  const rounding=numParam(v,'__lipRound',0)
  const voice=numParam(v,'__teeth',.5)
  const show=sat(.73*voice+.27*numParam(v,'__spokenTeeth',voice)+numParam(v,'teethShow',.52)-.52)
  const purse=Math.max(0,numParam(v,'__spokenWidth',0))
  // During a short breath a relaxed smile can still expose enamel.
  // A pursed vowel occludes the incisors even at the same aperture.
  const smile=(1-smooth((purse-.03)/.085))*(1-smooth((rounding-.03)/.37))*
    smooth((gap-.05)/.064)*smooth(numParam(v,'__restPart',0)/.1)
  const dark=sat((.94-.56*smile)*smooth((.47-show)/.33)+.7*smooth((rounding-.08)/.41)+
    .35*smooth((purse-.04)/.11)+.77*(1-smooth((gap-.037)/.066)))
  const span=gap*archScale
  const spread=Math.max(.075,.35*wide.gap)
  const openness=span+(.48-show)*.033+(crown-.45)*.026
  const phase=(openness-reveal)/spread+.32
  const open=smooth(phase)
  const tooth=1-dark
  const light=numParam(v,'oralLight',1)
  const tongue=numParam(v,'__tongue',.12)
  const physical=.42*smooth((gap-.045)/.07)
  const top=.26+.41*sat((.46+.36*(show-.44)-.21*(relative-.78)+physical*(crown-.45)-.26)/.41)
  const confidence=smooth((wide.split-.036)/.13)
  const joint=.44+confidence*(wide.joint-.44)
  const recess=.115+.27*smooth((relative-.77)/.5)+.158*(1-show)+.085*smooth((tongue-.18)/.47)
  const upperEnd=Math.max(.07,top-.48*recess),lowerStart=Math.min(.89,top+.52*recess)
  const upperEdge=joint-.067,lowerEdge=joint+.067
  const exposure=.63+.37*smooth((span-.025)/.148)
  // Geometry is constant across a row. Precompute the vertical map once
  // per output scanline, including the inter-dental shadow.
  const rows=Array.from({length:h},(_,j)=>{
    const a=(j+.5)/h,edge=Math.min(a,1-a)
    const base=sat(a+4*a*(1-a)*(.44-top))
    const segmented=a<upperEnd ? upperEdge*a/upperEnd : a<lowerStart ?
      upperEdge+(lowerEdge-upperEdge)*(a-upperEnd)/(lowerStart-upperEnd):
      lowerEdge+(1-lowerEdge)*(a-lowerStart)/(1-lowerStart)
    // The dark line between the rows enters along an occluding edge.
    // It is not a second full-sized row fading through the first.
    const revealEdge=confidence*(1-open)
    const incisor=(.55-.42*support)*revealEdge*lowerEdge
    // Clear the dark band first, then uncover the two arches. Move a
    // single smooth transition in space so its temporal slope stays bounded.
    const recessCenter=sat(1-Math.abs(a-top)/.42)
    const visible=open+support*confidence*(smooth(phase+.18*(recessCenter-.47))-open)
    const depth=base+confidence*(segmented-base)+incisor*(1-segmented)
    const shift=(base-.5)*(.035+.08*smooth((tongue-.15)/.32))
    const focus=light*(.82+.16*smooth(edge/.17))*exposure
    const lower=smooth((a-top+.03)/.24)
    const shade=1-.17*lower*smooth((relative-.72)/.49)*(1-.5*show)
    return {base,depth,visible,edge,darkDepth:a+shift,focus:focus*shade}
  })
  for(let i=0;i<w;i++){
    const u=(i+.5)/w-.5
    const width=1-smooth((Math.abs(u)-.31)/.17)
    if(!width&&!draft)continue
    const x=95.5+140*u*archScale
    const lipX=95.5+140*u
    const shape=140*Math.pow(Math.max(0,1-4*u*u),.65)
    for(let j=0;j<h;j++){
      const {base,depth,visible,edge,darkDepth,focus}=rows[j]
      const f=draft?1:amount*width*(.6+.4*smooth(edge/.14))
      const y0=39.5+(base-.28)*shape*upper.gap
      const y1=39.5+(depth-.28)*shape*wide.gap
      const y2=Math.min(94.999,39.5+(darkDepth-.28)*shape*round.gap)
      const at=4*(j*w+i)
      if(draft)pixels[at+3]=255
      for(let c=0;c<3;c++){
        const toothRGB=sample(upper,x,y0,c)*(1-visible)+sample(wide,x,y1,c)*visible
        const interior=(toothRGB*tooth+sample(round,lipX,y2,c)*dark)*focus
        pixels[at+c]=Math.round(Math.min(255,Math.max(0,pixels[at+c]+(interior-pixels[at+c])*f)))
      }
    }
  }
  return draft?1:amount
}

// Only used for moving playback. Reuse the same registered surface controls
// without the 3D cavity rasterizer and full sequence decoder on every frame.
export function nativePreview(bank:NativeMouthBank,v:MotionValues,gap:number,yaw:number,mix:number,crown:number) {
  const tex:OralTexture={width:96,height:40,amount:sat(mix*1.45),pixels:new Uint8Array(96*40*4)}
  return restoreNative(tex,bank,v,gap,yaw,crown,true)?tex:undefined
}
