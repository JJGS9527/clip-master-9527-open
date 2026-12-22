import type {LipReply, NativeMouthBank} from './lipData'
import type {OralTexture} from './lipCavity'
import type {Calibration} from './lowerRig'
import {nativeSurfaces} from './nativeMouth'
import {numParam, type MotionValues} from './motionParams'
import type {DynamicPose} from './oralMotion'

const clamp=(n:number,a:number,b:number)=>Math.max(a,Math.min(b,n))
const sat=(x:number)=>clamp(x,0,1)
function ramp(x:number){const y=sat(x);return y*y*(3-2*y)}
const mix=(a:number,b:number,k:number)=>a+k*(b-a)
const MAX_X=192, HEIGHT=96
type Layers={
  rgb:Uint8Array; tongue:Uint8Array
  upper:Float32Array; lower:Float32Array; high:Float32Array; low:Float32Array
  upCenter:number;lowCenter:number;tipCenter:number;tipHeight:number;tissueConfidence:number;shade:Float32Array;valid:number;gap:number
  reveal:number;support:number;upperBias:number
  enamelRGB:Uint8Array;edgeGain:number
}
const layers=new WeakMap<NativeMouthBank,Layers|null>()

function meanAt(q:Float32Array,lo:number,hi:number) {
  let sum=0
  for(let i=lo;i<=hi;i++)sum+=q[i]
  return sum/(hi-lo+1)
}

type Photo=NonNullable<ReturnType<typeof nativeSurfaces>>['crown']

function enamelScore(p:Photo,x:number,y:number) {
  const i=3*(MAX_X*y+x),r=p.rgb[i],g=p.rgb[i+1]
  return ramp((g-85)/65)*ramp((66-r+g)/43)
}

// Register an independent exposure by the enamel centre of mass in
// each column. A bounded residual fills the crown interior. It tapers
// to zero near the incisal edge so the two photos cannot leave two
// moving edges. Never edit a cached source or borrow from another bank.
function registerCrown(wide:Photo,donor:Photo,upper:Float32Array,high:Float32Array) {
  const fallback={enamelRGB:wide.rgb,edgeGain:0}
  if(donor===wide)return fallback
  const edgeGain=.78*ramp((donor.peak-.32)/.26)*ramp((donor.upper-donor.lower+.08)/.34)*
    ramp((donor.gap-.08)/.054)*(1-ramp((donor.split-.10)/.18))*
    ramp((donor.bright-.39)/.34)*ramp((donor.upper-.17)/.27)
  if(!(edgeGain>0))return fallback
  const rgb=wide.rgb,enamelRGB=rgb.slice()
  let reliable=0
  for(let x=33;x<159;x++){
    const u=(x-95.5)/140
    const h=donor.gap*140*Math.max(.14,1.-4*u*u)**.65
    const y0=39.5-.28*h
    const row=Math.max(19,Math.round(y0+.05*h))
    const end=Math.min(73,Math.round(y0+.9*h))
    let sum=0,weight=0
    for(let j=row;j<=end;j++){
      const w=enamelScore(donor,x,j)
      sum+=w*j
      weight+=w
    }
    if(weight<.23*h)continue
    const cy=sum/weight
    const side=1-ramp((Math.abs(u)-.24)/.15)
    const confidence=side*edgeGain*ramp((weight/h-.23)/.39)
    if(x>=63&&x<=128&&weight>.47*h)reliable++
    for(let y=Math.floor(high[x])-1;y<=upper[x]+1;y++){
      const f=sat((y-high[x])/Math.max(1,upper[x]-high[x]))
      const top=clamp(Math.round(cy+(f-.52)*weight*.8),row,end)
      const src=(top*MAX_X+x)*3
      const dst=(y*MAX_X+x)*3,green=rgb[dst+1]
      const local=confidence*enamelScore(donor,x,top)*ramp((green-66)/54)*
        ramp((71-rgb[dst]+green)/42)*(1-ramp((f-.60)/.4)*.89)
      const l=src+1
      const relief=donor.rgb[l]-.25*(donor.rgb[l-9]+donor.rgb[l+9]+donor.rgb[l-15]+donor.rgb[l+15])
      const detail=clamp(relief,-17,13)*.36
      for(let c=0;c<3;c++){
        const reserve=clamp(donor.rgb[src+c]-rgb[dst+c]+9,-24,52)
        enamelRGB[dst+c]=clamp(Math.round(rgb[dst+c]+local*(reserve+detail)),0,255)
      }
    }
  }
  return reliable>=26 ? {enamelRGB,edgeGain} : fallback
}

function boundaries(bank:NativeMouthBank) {
  if(layers.has(bank))return layers.get(bank)
  const ref=nativeSurfaces(bank)
  if(!ref)return
  const {wide}=ref
  // Without two credible enamel peaks, keep the existing speaker renderer.
  // This is also the fallback for portraits enrolled without visible teeth.
  const valid=ramp((wide.split-.058)/.19)*ramp((wide.gap-.10)/.085)
  if(valid<.015){layers.set(bank,null);return}
  const rgb=wide.rgb,gap=wide.gap
  const upper=new Float32Array(MAX_X),lower=upper.slice(),high=upper.slice(),low=upper.slice()
  const score=new Float32Array(HEIGHT)
  const center=39.5+140*gap*(wide.joint-.28)
  // Recover each visible incisal edge in the measured reference. Keep
  // the scalloping in x instead of painting a horizontal gap across it.
  for(let x=17;x<=174;x++){
    const u=(x-95.5)/140
    const h=gap*140*Math.max(.13,1-4*u*u)**.65
    const top=39.5-.28*h,bot=39.5+.72*h
    const joint=clamp(Math.round(39.5+h*(wide.joint-.28)),25,72)
    const j0=clamp(Math.round(top),3,joint-2),j1=clamp(Math.round(bot),joint+2,91)
    for(let j=j0;j<=j1;j++){
      const i=3*(MAX_X*j+x)
      const g=.5*rgb[i+1]+.25*(rgb[i-2]+rgb[i+4])
      const r=.5*rgb[i]+.25*(rgb[i-3]+rgb[i+3])
      score[j]=g*ramp((74-(r-g))/50)
    }
    let a=j0,b=j1
    for(let j=j0+1;j<joint;j++)if(score[j]>score[a])a=j
    for(let j=joint+1;j<j1;j++)if(score[j]>score[b])b=j
    let valley=joint
    for(let j=Math.max(a+1,joint-4);j<Math.min(b,joint+5);j++)if(score[j]<score[valley])valley=j
    const evidence=ramp((Math.min(score[a],score[b])-score[valley]-6)/42)
    const edge=(p:number,step:number,prior:number)=>{
      const th=score[valley]*.46+score[p]*.54
      let j=p
      while((valley-j)*step>0&&score[j+step]>th)j+=step
      const interp=j+step*sat((score[j]-th)/Math.max(1,score[j]-score[j+step]))
      return mix(prior,interp,evidence)
    }
    upper[x]=edge(a,1,joint-.106*h)
    lower[x]=edge(b,-1,joint+.106*h)
    high[x]=Math.min(upper[x]-.5,mix(top+.5,a,.21))
    low[x]=Math.max(lower[x]+.5,mix(bot-1,b,.24))
  }
  for(const r of [upper,lower,high,low]) {
    const copy=r.slice()
    for(let x=19;x<=172;x++)r[x]=.43*copy[x]+.19*(copy[x-1]+copy[x+1])+.095*(copy[x-2]+copy[x+2])
  }
  const upCenter=meanAt(upper,73,118),lowCenter=meanAt(lower,73,118)
  if(!(lowCenter>upCenter+1.3)){layers.set(bank,null);return}
  // Choose an exposed, tooth-free tissue surface. A nearly closed lip
  // is a poor tongue sample even if it has a red hue.
  let tongue=rgb,tipCenter=clamp(center,upCenter+.6,lowCenter-.6)
  let tipHeight=clamp((lowCenter-upCenter)*.27,1,5.5),tissueConfidence=0
  for(const p of [wide,ref.round,ref.upper]) {
    if(p.gap<.073)continue
    const margin=140*p.gap
    const height=clamp(.125*margin,1.4,5.5)
    // Search only inside the central aperture. Reject neutral enamel,
    // specular points and lip paint, even in the dark, rounded reference.
    for(let j=Math.ceil(39.5-.13*margin);j<39.5+.52*margin;j++){
      let confidence=0,n=0
      for(let v=-1;v<=1;v++)for(let u=73;u<=118;u+=2) {
        const k=3*(MAX_X*Math.round(j+height*v)+u)
        const r=p.rgb[k],g=p.rgb[k+1],b=p.rgb[k+2]
        const hue=ramp((r-g-13)/22)*(1-ramp((r-g-69)/31))
        const lit=ramp((g-20)/35)*(1-ramp((g-112)/39))
        confidence+=hue*lit*(1-ramp((b-g-29)/22))
        n++
      }
      confidence*=ramp((p.gap-.064)/.066)/n
      if(confidence>tissueConfidence){
        tongue=p.rgb
        tipCenter=j;tipHeight=height;tissueConfidence=confidence
      }
    }
  }
  // The middle of an otherwise good tongue reference can include a
  // partial incisor near the sides. Measure this actor's tissue colour
  // robustly and reject bright/chalky samples as the tongue advances.
  const shade=new Float32Array(3)
  let samples=0
  for(let y=-1;y<=1;y++)for(let x=71;x<=120;x++){
    const q=3*(MAX_X*Math.round(tipCenter+y)+x)
    const r=tongue[q],g=tongue[q+1],b=tongue[q+2]
    const w=ramp((r-g-11)/25)*(1-ramp((g-99)/55))*ramp((g-14)/32)
    shade[0]+=w*r;shade[1]+=w*g;shade[2]+=w*b;samples+=w
  }
  if(samples>2)for(let j=0;j<3;j++)shade[j]/=samples
  else for(let j=0;j<3;j++)shade[j]=tongue[3*(MAX_X*Math.round(tipCenter)+96)+j]
  const coating=registerCrown(wide,ref.crown,upper,high)
  const data={rgb,tongue,upper,lower,high,low,upCenter,lowCenter,tipCenter,tipHeight,tissueConfidence,shade,valid,gap,...coating,
    reveal:ref.reveal,support:ref.support,upperBias:ramp((ref.upper.upper-ref.upper.lower+.01)/.68)}
  layers.set(bank,data)
  return data
}

export function hasDentalLayers(bank:NativeMouthBank) {
  return !!boundaries(bank)
}

function read(rgb:Uint8Array,x:number,y:number,c:number) {
  const i=Math.floor(x),j=Math.floor(y),u=x-i,v=y-j
  const a=3*(j*MAX_X+i)+c,b=a+3*MAX_X
  return mix(mix(rgb[a],rgb[a+3],u),mix(rgb[b],rgb[b+3],u),v)
}

function interp(edge:Float32Array,x:number){
  const i=Math.floor(x)
  return mix(edge[i],edge[i+1],x-i)
}

// Camera coordinates in neutral mouth widths. The two ribbons have
// independent depth and radius. Invert the projected curved arch for a
// pixel column. Translate the lower row by rotating it about a posterior
// hinge, so it recedes slightly as well as dropping in image space.
function toothRay(x:number,yaw:number,pitch:number,hinge:number,lower:boolean,bank:Layers,shape:number) {
  const theta=lower?hinge:0
  const c=Math.cos(theta),s=Math.sin(theta)
  const radius=lower?.5:.55
  const initial=lower?.061:.038
  const arch=(u:number)=>initial+radius-Math.sqrt(Math.max(.014,radius*radius-u*u*.84))
  const cos=Math.sqrt(1-yaw*yaw)
  let u=x
  for(let j=0;j<3;j++){
    const depth=arch(clamp(u,-.45,.45))
    const z=1.28+(depth-1.28)*c+.31*s
    u=clamp((x-yaw*z)/cos,-.49,.49)
  }
  const z0=arch(clamp(u,-.45,.45))
  const depth=1.28+(z0-1.28)*c+.31*s-u*yaw
  const drop=.31*(c-1)-(z0-1.28)*s
  const pos=clamp(95.5+u*140*(1+.08*bank.edgeGain),20.5,170.5)
  const e=interp(lower?bank.lower:bank.upper,pos)
  const limit=interp(lower?bank.low:bank.high,pos)
  const dy=clamp((e-(lower?bank.lowCenter:bank.upCenter))/140,-.035,.035)
  const offset=drop+dy*shape+pitch*depth
  return {depth,offset,pos,edge:e,limit,side:1-ramp((Math.abs(u)-.29)/.145)}
}

type Fine={data:Uint8Array;start:number;phase:number;scale0:number;scale1:number;gain:number}
function imageSignal(reply:LipReply|undefined,v:MotionValues):Fine|undefined {
  if(!reply?.referenceUsed||!reply.cavityRGB||reply.cavityRGB.length!==12*192*96||reply.faceGaps?.length!==4)return
  const p=clamp(numParam(v,'__speechPos',0)*.6,0,3),i=Math.min(2,Math.floor(p))
  const gain=sat(numParam(v,'oralFidelity',0))*sat(numParam(v,'oralPixels',0))
  if(!gain)return
  return {data:reply.cavityRGB,start:i*3*192*96,phase:p-i,scale0:140*reply.faceGaps[i],
    scale1:140*reply.faceGaps[i+1],gain}
}

// Re-register the 192x96 temporal decoder's colour and detail on the
// currently visible surface. Neither a previous frame's tongue nor a
// prediction through a closed lip may put enamel in the recess.
function refine(f:Fine,x:number,rel:number,c:number,base:number,soft:boolean) {
  const ix=Math.round(x)
  const a=f.start+c*18432+ix+192*clamp(Math.round(39.5+rel*f.scale0),2,93)
  const b=f.start+c*18432+ix+55296+192*clamp(Math.round(39.5+rel*f.scale1),2,93)
  const data=f.data
  const value=mix(data[a],data[b],f.phase)
  const ga=a+(1-c)*18432,gb=b+(1-c)*18432
  const g=mix(data[ga],data[gb],f.phase)
  const r=mix(data[ga-18432],data[gb-18432],f.phase)
  const enamel=ramp((g-54)/67)*ramp((62-r+g)/42)
  const valid=soft?1-enamel:enamel
  const detail=value-.25*mix(data[a-2]+data[a+2]+data[a-384]+data[a+384],
    data[b-2]+data[b+2]+data[b-384]+data[b+384],f.phase)
  return base+f.gain*valid*(clamp(value-base,-38,38)*(soft?.4:.29)+clamp(detail,-15,15)*.8)
}

export type AnatomySample={
  opening:number;upperEdge:number;lowerEdge:number;hinge:number;tip:number;
  upperPixels:number;lowerPixels:number;tonguePixels:number;recessPixels:number;
  foregroundTongue:number
}
type ArchArgs={
  bank:NativeMouthBank;v:MotionValues;pose:DynamicPose;face?:Calibration;gap:number;turn:number;
  pitch:number;crown:number;draft:boolean;reply?:LipReply;pixelWidth:number;rows:Float32Array;
  observe?:(summary:AnatomySample)=>void
}

/** Light the two posed dental arches and the convex tongue separately.
 * The same lip opening clips the material buffers for playback and export.
 * Small pose changes never select a new set of teeth. */
export function renderArches(tex:OralTexture,o:ArchArgs) {
  const {v,pose,gap,turn,crown,pixelWidth}=o
  const gain=sat(numParam(v,'archMotion',0))*ramp((gap-.045)/.047)*(1-ramp((Math.abs(turn-.5)-.095)/.16))
  if(!(gain>0))return 0
  const m=boundaries(o.bank)
  if(!m)return 0
  const amount=gain*m.valid
  const aperture=clamp(numParam(v,'__archScale',1),.76,1.2)
  const g=aperture*gap
  const poseWeight=sat(numParam(v,'portrait3D',0))
  const rot=o.face?.pose.rot
  const turnHint=clamp((turn-.5)*1.55,-.44,.44)
  const yaw=rot?mix(turnHint,clamp(rot[2][0],-.44,.44),.68*poseWeight):turnHint
  const pitch=rot ? clamp(rot[2][1],-.20,.20)*poseWeight : clamp((o.pitch-.23)*.8,-.14,.14)
  const shape=.51+.48*sat(numParam(v,'dentition3D',.65))
  const oral=sat(numParam(v,'occlusion',.76))
  const art=sat(numParam(v,'lingualMotion',0))
  const travel=sat(numParam(v,'tongueTravel',.84))
  const tipDrive=sat(numParam(v,'tongueTip',.75))
  const tone=sat(numParam(v,'tongueSurface',.86))
  const toothTravel=sat(numParam(v,'toothTravel',.85))
  const show=numParam(v,'teethShow',.52)-.52
  const accent=sat(numParam(v,'archOpening',.6))
  const voice=sat(.49*numParam(v,'__teeth',.5)+.29*numParam(v,'__spokenTeeth',.55)+.22*pose.enamel+show)
  const rise=sat((numParam(v,'__tongue',.14)-.064)*2.87+.49*pose.tongue+.76*(pose.tip-.38))
  const front=sat(art*(.265*pose.tongue+.9*rise)*(.69+.46*travel))
  const rest=clamp(numParam(v,'__restGap',0)||m.gap,.19,.36)
  const wide=ramp((g-.35*rest)/(.72*rest))
  const purse=sat(.65*ramp((numParam(v,'__spokenWidth',0)-.035)/.104)+
      .77*ramp((numParam(v,'__lipRound',0)-.048)/.36))
  const rounded=sat(.76*purse+.76*ramp((.385-voice)/.26))
  const display=(1-rounded)*ramp((g-.049)/.068)
  const advance=clamp(.68*pose.jaw+.047*(pose.cavity-.32)+.013*(.56-voice),-.026,.049)
  // A variable hinge opening leaves the edge of the upper row in skull
  // coordinates. Some voiced contacts really are tooth-on-tooth.
  const contact=clamp((.84-.221*accent)*rest,.103,.193)
  const margin=(g-contact)+advance*.89+.012*(.55-voice)
  // The lip aperture and the jaw estimate can carry the same transient.
  // The calibrated audio envelope contains a symmetric 120 ms context.
  // Bound the correction by available travel so it cannot release a
  // stop. There is no dependency on the previously displayed frame.
  const support=Number.isFinite(v.__spokenGap)?sat(numParam(v,'response',54)/96):0
  const settling=rest*(.88*numParam(v,'__spokenGap',0)+.104-
    .19*(numParam(v,'__spokenTeeth',.37)-.37))-contact+.14*advance
  const free=Math.max(0,margin)
  const trim=clamp(settling-margin,-Math.min(.036,.69*free),Math.min(.036,.76*free))
  const effort=clamp(margin+.47*support*trim,0,.205)
  const distance=clamp((.28+.50*accent)*effort*(.68+.39*toothTravel),0,.145)
  // Around contact the measured one-row plate is better conditioned
  // than two separately traced edges less than one image pixel apart.
  const separation=ramp((distance+.001)/.043)
  const hinge=Math.asin(distance/1.219)
  const edge=clamp(.029+.185*g+.022*(voice-.45)+.029*show+.009*wide+
    (.42*clamp(crown-.36,-.20,.28))*g-.032*purse,.009,Math.max(.015,.6*g))
  // When few references show both rows, use the subject's reveal
  // threshold to estimate how much of the lower row stays behind the
  // lip. Both projected edges move together. The hinge is unchanged.
  const covered=(1.-ramp((g-.69*m.reveal)/(.55*m.reveal)))*(.28+.72*(1.-m.support))*
    (.43+.57*m.upperBias)*display*(.49+.51*oral)
  const upperCoverage=.093*covered*(.73+.36*voice-.12*front)*(.38+.62*ramp((g-.38*m.reveal)/(.52*m.reveal)))
  // Use the second exposure most at a clear opening. Both projected
  // edges share the same offset. Neither hinge travel nor head pitch
  // depends on the colour of the teeth.
  const visibility=ramp((distance-.001)/.034)
  const enamelStrength=(.03+.97*visibility)*m.edgeGain
  const recovery=(.10+.03*(1-visibility))*enamelStrength*display*(1-.35*purse)
  const top=clamp(edge-.108*distance+g*(upperCoverage+recovery),.02*g,.61*g)
  const edgeConfidence=ramp(m.edgeGain/.64)
  const contactLight=ramp(distance/.016)
  const upperShape=shape*(1-.28*enamelStrength-.19*m.edgeGain*(1-visibility))
  const lowerLight=1-.055*m.edgeGain*(1-.65*visibility)
  // Limit the red bounce to cool, observed tissue. A dark neutral
  // recess or an already warm tongue must not acquire a red cast.
  const bounce=28*tone*m.tissueConfidence*ramp((m.shade[2]-m.shade[1]-7)/7)*ramp((m.shade[1]-38)/39)
  const lowerShade=clamp(.964-.030*wide-.068*front+.057*(voice-.46)-.192*covered,.63,1)
  const light=clamp(numParam(v,'oralLight',1),.35,1.55)
  const fine=!o.draft?imageSignal(o.reply,v):undefined
  const old=tex.pixels,oldW=tex.width,oldH=tex.height
  const W=o.draft?96:160,H=o.draft?40:64
  const pixels=new Uint8Array(4*W*H)
  const aa=clamp(1.65/Math.max(40,pixelWidth),.008,.035)
  const transition=.012+.7*aa
  const tip=clamp(g*(.866-.52*front-.142*tipDrive*rise*art),.055*g,1.15*g)
  const f0=.237+.055*front+.036*pose.tongue
  const rz=.079+.031*front
  // A tongue can rise behind closed incisors. It cannot pass through
  // them. Limit its forward surface in jaw space, then check the local
  // clearance of the projected edges near each incisor.
  const clearance=ramp((distance-.003)/.026)
  const innerDepth=.218-.186*front+.014*purse
  const tongueDepth=mix(Math.max(innerDepth,.093+rz),innerDepth,clearance)
  const n=o.rows.length/4-1
  const summary={opening:g,upperEdge:top,lowerEdge:top+distance,hinge,tip,upperPixels:0,lowerPixels:0,
    tonguePixels:0,recessPixels:0,foregroundTongue:0}
  const archWeight=sat(numParam(v,'nativeDetail',.9))
  const heightRef=Math.max(.005,o.rows[n*2+3]-o.rows[n*2+2])
  const tiltRef=o.rows[n*2+2]
  // Rasterise in lip coordinates. One camera ray per surface and column
  // suffices for the enamel. Only the tongue has curvature in both axes.
  for(let i=0;i<W;i++){
    const u=(i+.5)/W-.5,x=u*aperture
    const a=toothRay(x,yaw,pitch,hinge,false,m,upperShape)
    const b=toothRay(x,yaw,pitch,hinge,true,m,shape)
    const pos=(u+.5)*n,index=Math.min(n-1,Math.floor(pos)),w=pos-index
    const j=4*index
    const y0=mix(o.rows[j+2],o.rows[j+6],w),y1=mix(o.rows[j+3],o.rows[j+7],w)
    const span=Math.max(.001,(y1-y0)*g/heightRef)
    const base=clamp((y0-tiltRef)*g/heightRef,-.09,.09)
    const center=1-ramp((Math.abs(u)-.31)/.165)
    const projection=Math.max(separation,rounded*.92)
    const baseWeight=amount*center*archWeight*(.39+.61*projection)
    const crownWeight=amount*center*archWeight*.088*edgeConfidence*(1-projection)*contactLight
    const upperY=top+a.offset,lowerY=Math.max(upperY-.008,top+b.offset)
    const corridor=clearance*ramp((lowerY-upperY-.001)/.022)
    const inside=1-ramp((Math.abs(u)-.26)/.18)
    const oralX=clamp(95.5+140*u,23,168)
    const originalCol=clamp((i+.5)*oldW/W-.5,0,oldW-1.001)
    const ix=Math.floor(originalCol)
    const phase=originalCol-ix
    const profile=Math.max(.01,1-4*u*u)**.65
    const wall=.45+.55*inside
    const xp=x-yaw*tongueDepth
    const enclosure=1.-xp*xp/(f0*f0)
    const groove=.026*Math.exp(-.5*(xp/.027)**2)
    const radial=.91-.31*(1.-sat(enclosure))
    const wet=Math.exp(-.5*((Math.abs(xp)-.093)/.056)**2)
    const hold=clamp(95.5+(x-yaw*tongueDepth)*109,58,133)
    const gapEdgeA=interp(m.upper,hold)
    const gapEdgeB=interp(m.lower,hold)
    const common=m.tongue===m.rgb
    const small=common?clamp(.31*(gapEdgeB-gapEdgeA),.75,m.tipHeight):m.tipHeight
    const centerY=common?clamp((gapEdgeA+gapEdgeB)*.5,m.tipCenter-1.3,m.tipCenter+1.3):m.tipCenter
    const aLum=clamp(.954+.155*covered-.41*Math.max(0,a.depth-.043),.73,1.065)
    const bLum=clamp(lowerShade-.51*Math.max(0,b.depth-.068),.64,.96)
    // The front row casts a soft shadow on the lower incisors near
    // contact. Estimate its footprint from local depth, then filter it
    // at the actual pixel scale. The upper edge and the visible portion
    // of the lower tooth bound the shadow, even on a raised tongue.
    const relief=clamp(b.depth-a.depth,0,.056)
    const shadowShift=.15*edgeConfidence*Math.max(0,lowerY-upperY)*ramp(relief/.022)
    const shadowSpan=clamp(.62*relief+.68*aa,.012,.037)
    const nearLight=.53+.44*(1-ramp((span-.133)/.041))
    const shadeScale=1+edgeConfidence*(mix(nearLight,1.03,contactLight)-1)
    const shadowMax=shadeScale*(.117+.174*oral+.24*covered+.29*m.edgeGain*display)*
      amount*center*archWeight*display*a.side*b.side*
      ramp((span-.046)/.096)*(.79+.21*voice)*
      ramp(relief/.022)*(1-ramp((lowerY-upperY-.005)/.036))
    const lowerVisibility=1-.025*a.side*b.side*ramp((lowerY-upperY)/.021)*covered
    const interior=.61+enamelStrength*Math.min(1.22,.33*Math.max(0,a.edge-a.limit))
    const sideLight=1+.106*enamelStrength*ramp((Math.abs(u)-.094)/.16)
    const aCrown=clamp((a.edge-a.limit)/140,.052,.128)
    const bCrown=clamp((b.limit-b.edge)/140,.055,.132)
    for(let j=0;j<H;j++){
      const frac=(j+.5)/H
      const y=base+frac*span
      const relY=(y-tip)/(.062+.032*wide+.018*front)
      const sphere=enclosure-relY*relY
      const tz=tongueDepth-rz*Math.sqrt(Math.max(0,sphere))-x*yaw
      const soft=art*ramp(sphere/.34)*(.82+.18*ramp(1.-purse))
      const frontLow=soft*corridor*ramp((b.depth-tz+.017)/.051)*(.4+.6*oral)*(.57+.43*m.tissueConfidence)
      const aaTop=ramp(.5+(upperY-y)/(aa+transition*.62))
      const aaLow=ramp(.5+(y-lowerY)/(aa+transition*.82))
      // Keep extra projection on the incisal band. The lower lip
      // still casts its own shadow on the crown at the bottom.
      const mixAt=baseWeight+crownWeight*(1-ramp((frac-.59)/.21))
      const lipShadow=ramp((frac-.54)/.42)*covered*.41
      const enamel=display*a.side*aaTop
      const lower=display*b.side*aaLow*(1-frontLow)*(1-.48*purse)*lowerVisibility
      const topV=sat((upperY-y)/aCrown)
      const baseV=sat((y-lowerY)/bCrown)
      const yu=mix(a.edge-interior,a.limit,topV)
      const yl=mix(b.edge+.56,b.limit,baseV)
      const tissueY=centerY+clamp(relY-.44*front+.13*groove,-.97,.86)*small
      const ty=common&&gapEdgeB>gapEdgeA+1.3?clamp(tissueY,gapEdgeA+.6,gapEdgeB-.6):clamp(tissueY,21,78)
      const r0=read(m.tongue,hold,ty,0),g0=read(m.tongue,hold,ty,1)
      const confidence=ramp((r0-g0-9)/18)*(1-ramp((g0-113)/48))
      const rim=ramp(Math.min(frac,1-frac)/.196)
      const lum=(.78+.22*wall)*(.73+.27*rim)*light
      const roll=ramp((relY+.98)/.68)*(1-ramp((relY-.045)/1.19))
      const tipLum=(.88+.19*front+.08*rise*tipDrive)*radial*(.62+.28*sat(sphere)+.26*roll-groove)
      const wallLum=(.50+.16*(1.-wide)+.05*voice)*wall
      const X=(i+W*j)*4
      const yy=clamp(frac*oldH-.5,0,oldH-1.001)
      const oldIx=4*(Math.floor(yy)*oldW+ix),oldLo=oldIx+4*oldW
      const tx=95.5+(hold-95.5)*.55
      const down=y-upperY-shadowShift
      // At contact opposite edge coverages within a pixel are
      // correlated. Correct source-over blending for the part of the
      // lower tooth that occludes the recess.
      const jointCoverage=edgeConfidence*(Math.min(1-enamel,lower)-(1-enamel)*lower)
      const shade=shadowMax*rim*(1-frontLow)*aaLow*ramp((down+.9*aa)/(1.65*aa))*
        (1-ramp((down-.004)/shadowSpan))
      const mixDepth=sat(soft*tone*(.52+.65*m.tissueConfidence))
      const warmth=clamp((m.shade[0]-m.shade[1])*.57,0,29)*tone*m.tissueConfidence
      const glint=wet*roll*roll*front*8.5
      const reflected=bounce*roll*(.53+.47*wet)*mixDepth
      for(let c=0;c<3;c++) {
        const yL=mix(m.shade[c],c===0?r0:c===1?g0:read(m.tongue,hold,ty,c),confidence)
        // Preserve the speaker's hue. A surface in direct light has
        // more local contrast than tissue seen in the posterior recess.
        const rear=mix(m.shade[c],read(m.tongue,tx,m.tipCenter,c),.32)*wallLum
        const chroma=warmth*(c===0?.82:c===1?-.48:-.39)
        const tissue=mix(rear,(yL+chroma)*tipLum+glint,mixDepth)+reflected*(c===0?1:c===1?.18:-.08)
        const low=read(m.rgb,b.pos,yl,c)*bLum*(1-.108*baseV*baseV)*(1.-lipShadow)*lowerLight
        const high=read(m.enamelRGB,a.pos,yu,c)*aLum*(1-.082*topV*topV)*sideLight
        let color=mix(mix(tissue,low,lower),high,enamel)+jointCoverage*(low-tissue)
        if(fine)color=refine(fine,oralX,(frac-.28)*profile,c,color,enamel+lower<.55)
        const z=oldIx+c,r=oldLo+c
        const background=mix(mix(old[z],old[z+4],phase),mix(old[r],old[r+4],phase),yy-Math.floor(yy))
        pixels[X+c]=clamp(Math.round(mix(background,color*lum,mixAt)*(1-shade)),0,255)
      }
      pixels[X+3]=255
      if(o.observe) {
        if(enamel>.5)summary.upperPixels++
        else if(lower>.5)summary.lowerPixels++
        else if(soft>.45)summary.tonguePixels++
        else summary.recessPixels++
        if(frontLow>.3&&aaLow>.5&&enamel<.5)summary.foregroundTongue++
      }
    }
  }
  tex.width=W
  tex.height=H
  tex.pixels=pixels
  o.observe?.(summary)
  return amount
}
