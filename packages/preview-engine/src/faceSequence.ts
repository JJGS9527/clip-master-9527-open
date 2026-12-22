import {numParam,type MotionValues} from './motionParams'
import type {LipReply} from './lipData'
import type {LipPlan} from './fxLiveLips'
import {FACE_W as W,FACE_H as H} from './lowerRig'

const plane=W*H
const sat=(x:number)=>Math.min(1,Math.max(0,x))
const clampDepth=(v:number,t:number)=>Math.max(-.7*t,Math.min(.7*(1-t),v))
function smooth(x:number){const a=sat(x);return a*a*(3-2*a)}
const byte=(x:number)=>Math.max(0,Math.min(255,Math.round(x)))


// Sample the 2x oral tile at the same subpixel location as the reprojected
// face. Interpolate in space and time before rounding to display bytes.
function sampleTile(pixels:Uint8Array,frame:number,x:number,y:number,c:number){
  const i=Math.floor(x),j=Math.floor(y),u=x-i,v=y-j
  const a=(3*frame+c)*192*96+j*192+i
  return (pixels[a]*(1-u)+pixels[a+1]*u)*(1-v)+(pixels[a+192]*(1-u)+pixels[a+193]*u)*v
}

// The 30 Hz network predicts a moving aperture. A pixel at a fixed height
// can be lip in one frame and enamel in the next. Match depth within the
// opening before blending, with a bounded shift at near-contact.
export function alignedInterior(pixels:Uint8Array,frame:number,t:number,x:number,y:number,c:number,
                                from:number,to:number){
  const offset=y-39.5
  const y0=Math.min(94.999,Math.max(0,y+Math.max(-5,Math.min(5,offset*from))))
  const y1=Math.min(94.999,Math.max(0,y+Math.max(-5,Math.min(5,offset*to))))
  const s=sampleTile(pixels,frame,x,y0,c)
  if(!t)return s
  const e=sampleTile(pixels,frame+1,x,y1,c)
  return s+(e-s)*t
}

// Reproject the generated video onto this frame's measured inner contours.
// Geometry follows the existing jaw and cheek deformation. Keep skin blending
// weak and inside the jaw silhouette, and never paint teeth across a closure.
export function sequencePatch(v:MotionValues,reply:LipReply|undefined,p:LipPlan,mix:number,yaw:number){
  const frames=reply?.faceRGB,gaps=reply?.faceGaps
  const amt=sat(numParam(v,'facePixels',0))*mix
  if(!amt||frames?.length!==plane*12||gaps?.length!==4)return
  const pos=Math.min(3,Math.max(0,numParam(v,'__speechPos',0)*.6))
  const frame=Math.min(2,Math.floor(pos)),t=pos-frame
  const g=(1-t)*gaps[frame]+t*gaps[frame+1]
  if(!Number.isFinite(g)||g<0||g>.6)return
  const skin=sat(numParam(v,'faceSkin',0)),edge=sat(numParam(v,'faceEdge',0))
  // The recommended range is entirely neural. In the upper part of the
  // texture controls restore local contrast lost during reprojection.
  const lipDetail=v.speakerParts===true?smooth((numParam(v,'lipSurface',0)-.84)/.16):0
  const cheekDetail=v.speakerParts===true?smooth((numParam(v,'cheekSurface',0)-.74)/.26):0
  const shade=sat(numParam(v,'faceShade',0))
  const layers=v.speakerOcclusion===true&&v.speakerParts===true&&reply?.oralLayers?.length===4*16*4608
    ? reply.oralLayers:undefined
  const tile=layers&&v.speakerPixels===true&&reply?.cavityRGB?.length===4*3*96*192?reply.cavityRGB:undefined
  const strength=tile?sat(numParam(v,'oralPixels',0)):0
  const motion=sat(numParam(v,'rowMotion',0)),rowEdge=sat(numParam(v,'rowEdge',0))
  const guard=sat(numParam(v,'surfaceGuard',0))
  const exposure=numParam(v,'__enamel',0)
  const tongue=numParam(v,'__showTongue',0)
  const rise=numParam(v,'__tongueRise',0)
  const columns=p.rows.length/4-1
  const fidelity=strength&&reply?.referenceUsed&&v.useReference===true?sat(numParam(v,'oralFidelity',0)):0
  // Keep sub-pixel information through both the GL and software paths.
  // Old projects, non-reference models and disabled detail keep the 1x grid.
  // Store a 2x mouth inset below the normal face. Cheeks and chin keep
  // their native sampling density, with three pixels of overlap at the seam.
  const inset=fidelity>0 && p.width>70
  const slope=fidelity*(gaps[frame+1]-gaps[frame])/Math.max(.06,g)
  const vis0=smooth((gaps[frame]-.022)/.06),vis1=smooth((gaps[frame+1]-.022)/.06)
  const wt=(1-t)*vis0+t*vis1
  const tileT=wt>1e-5?t+fidelity*(t*vis1/wt-t):t
  const height=H+(inset?76:0)
  const result=new Uint8Array(W*height*4)
  const start=frame*plane*3
  const pix=new Uint8Array(plane*3)
  for(let i=0;i<pix.length;i++)pix[i]=Math.round(frames[start+i]*(1-t)+frames[start+pix.length+i]*t)
  const pose=1-smooth((Math.abs(yaw-.5)-.13)/.22)
  if(!pose)return
  const mid=2*columns
  const gap=Math.max(0,p.rows[mid+3]-p.rows[mid+2])
  const opened=smooth((Math.min(gap,g)-.025)/.064)
  const distance=smooth((p.width-8)/18)
  const k=amt*pose*distance
  if(!k)return
  for(let j=9;j<height;j++){
    if(j>=H-4&&j<H)continue
    const hd=j>=H
    const y=(hd?30+(j-H+.5)*.5-46:j+.5-46)/70
    const end=hd?W:W-6
    for(let i=hd?0:6;i<end;i++){
      if(inset&&j>=34&&j<64&&i>=52&&i<140)continue
      const x=(i+.5-96)*(hd?.5:1)/70
      const border=Math.abs(x-p.chin*sat(y/p.chinY))/(x<0?p.left:p.right)
      const cheek=(1-smooth((border-.52)/.32))*(1-smooth((y/p.chinY-.64)/.25))*smooth((y+.33)/.26)
      const follow=1-smooth((Math.sqrt(x*x+1.3*y*y)-.38)/.54)
      let u=x-p.moveX*follow
      let r=y-(p.moveY+x*p.tilt)*follow
      const radius=Math.sqrt(u*u+1.6*r*r)
      let taper=smooth((radius-.32)/.46)
      if(p.adapt)taper+=p.adapt*(smooth((radius-.52)/.49)-taper)
      u*=1+p.stretch*(1-taper)
      const ax=Math.abs(u)
      const lipX=1-smooth((ax-.35)/.19)
      let mouth=0,borderGain=0,enamel=0,floor=0,relief=0,occlusionShade=0,paint=0,detailTrust=0
      if(ax<.55){
        const at=sat(u+.5)*columns
        const off=Math.min(columns-1,Math.floor(at))*4
        const f=at-off*.25
        const a=p.rows[off+2]*(1-f)+p.rows[off+6]*f
        const b=p.rows[off+3]*(1-f)+p.rows[off+7]*f
        const height=b-a
        const dist=Math.max(0,a-r,r-b)
        const out=1-smooth((dist-.025)/.126)
        const visible=smooth((height-.008)/.04)
        mouth=lipX*(1-smooth(dist/.043))*opened*visible
        borderGain=lipX*out*opened
        // Convert the curved live aperture to the registered shape used in
        // training. The correction tapers away from the vermilion border.
        const profile=Math.pow(Math.max(0,1-4*u*u),.65)*g
        const alpha=sat((r-a)/Math.max(.002,height))
        const dy=(1-alpha)*(-.28*profile-a)+alpha*(.72*profile-b)
        r+=dy*lipX*(1-smooth(dist/.26))
        if((exposure||tongue||rise)&&alpha>0&&alpha<1&&mouth>0){
          // Change sampling depth only inside the visible cavity. Both ends
          // stay anchored. A retracted surface reveals the dark recess.
          const window=4*alpha*(1-alpha)*mouth
          enamel=window*(1-smooth((alpha-.32)/.33))
          floor=window*smooth((alpha-.28)/.31)*(1-smooth((ax-.2)/.2))
        }
        if(layers&&alpha>0&&alpha<1&&mouth>0&&profile>0){
          const x0=47.5+70*u,y0=19.5+70*r
          if(x0>=0&&y0>=0&&x0<95&&y0<47){
            const ix=Math.floor(x0),iy=Math.floor(y0),dx=x0-ix,dy=y0-iy
            const at=(frame*16)*4608+iy*96+ix
            const read=(id:number)=>{
              const b=at+id*4608,h=b+16*4608
              const a=(layers[b]*(1-dx)+layers[b+1]*dx)*(1-dy)+(layers[b+96]*(1-dx)+layers[b+97]*dx)*dy
              const c=(layers[h]*(1-dx)+layers[h+1]*dx)*(1-dy)+(layers[h+96]*(1-dx)+layers[h+97]*dx)*dy
              return (a*(1-t)+c*t)/255
            }
            // Use the centre and both neighbours to preserve steady teeth.
            // A row hidden behind the lips or tongue cannot borrow enamel.
            const up=read(2)*(1-read(7)),lo=read(3)*(1-read(8))
            const prevU=read(12),prevL=read(13),nextU=read(14),nextL=read(15)
            const upper=up*(.56+.22*(prevU+nextU))
            const lower=lo*(.56+.22*(prevL+nextL))
            const window=4*alpha*(1-alpha)*mouth
            // The decoder has no authority outside the measured inner lips.
            // Suppress blending on ambiguous borders, profile shots and closures.
            paint=strength*mouth*smooth(Math.min(alpha,1-alpha)/.18)*(1-read(1))
            const top=upper*(1-smooth((alpha-.55)/.35)),bottom=lower*smooth((alpha-.15)/.42)
            const tooth=sat(top+bottom)
            const tip=read(5)*smooth((read(11)-.65)/.2)*(1-read(10))
            const tissue=sat(read(4)*(1-read(9))+tip)
            const cover=guard*window*sat(tissue+.6*read(1)+.38*read(6))
            // Only reinforce the row that remains visible in adjacent frames.
            // Fine tongue texture is treated more conservatively than teeth.
            detailTrust=fidelity*window*sat(tooth*(1-cover)+.26*tissue*(1-tooth))*(1-read(6))
            paint+=detailTrust*paint*(1-paint)
            enamel*=1-cover
            floor*=1-guard*tooth
            // Shift each row independently, retracting the sampled edge into
            // the recess as it disappears. Never extend a row past the lips.
            const travel=top*(nextU-prevU)-bottom*(nextL-prevL)
            const bias=.07*(bottom-top)-.11*travel
            r+=profile*clampDepth(window*motion*bias*(1-cover),alpha)
            relief=rowEdge*window*tooth*(1-cover)
            occlusionShade=cover*(1-tooth)*(.55+.45*read(6))
          }
        }
        if(enamel||floor)r+=profile*clampDepth(-.24*exposure*enamel+.28*rise*floor,alpha)
      }
      const safe=1-(1-opened)*lipX*(1-smooth((Math.abs(r)-.17)/.16))
      const side=cheekDetail*cheek*smooth((ax-.42)/.22)*(1-smooth((ax-.84)/.22))
      // Native teeth occupy the measured opening. Keep the low-resolution
      // face decoder for the surrounding skin, not a second set of incisors.
      const protect=p.native ? p.native*Math.max(mouth,borderGain*.76) : 0
      const opacity=k*safe*Math.max(.88*mouth,.48*borderGain,(.19+.14*side)*skin*cheek)*(1-protect)
      if(opacity<.002)continue
      const sx=95.5+70*u,sy=45.5+70*r
      if(sx<1||sy<1||sx>=W-2||sy>=H-2)continue
      const ix=Math.floor(sx),iy=Math.floor(sy),fx=sx-ix,fy=sy-iy
      const tileX=2*(sx-48)+.5,tileY=2*(sy-26)+.5
      if(tileX<0||tileX>=191||tileY<0||tileY>=95)paint=0
      const q=iy*W+ix,n=4*(j*W+i)
      const luma=.28*pix[q]+.59*pix[q+plane]+.13*pix[q+plane*2]
      const shadow=shade*mouth*(1-smooth((luma-56)/83))*Math.min(28,luma*.36)
      for(let c=0;c<3;c++){
        const a=q+plane*c,b=a+W
        const val=(pix[a]*(1-fx)+pix[a+1]*fx)*(1-fy)+(pix[b]*(1-fx)+pix[b+1]*fx)*fy
        const restored=tile&&paint>0?alignedInterior(tile,frame,tileT,tileX,tileY,c,-t*slope,(1-t)*slope):val
        const low=.25*(pix[a-1]+pix[a+1]+pix[a-W]+pix[b])
        const sharpen=edge*borderGain*Math.max(-24,Math.min(24,(val-low)*1.7))
        let grain=0
        if((lipDetail||side)&&ix>1&&iy>1&&ix<W-3&&iy<H-3){
          // Differentiate at a wider radius to avoid amplifying block noise.
          const mid=.25*(pix[a-2]+pix[a+2]+pix[a-W*2]+pix[a+W*2])
          const gain=lipDetail*borderGain*(1-mouth)*1.9+side*skin*3.4
          grain=Math.max(-20,Math.min(20,(val-mid)*gain))
        }
        const shadeTooth=enamel*exposure*Math.min(66,val*.52)
        const shadeTongue=floor*tongue*Math.min(c===0?59:33,val*.55)
        const dental=relief*Math.max(-17,Math.min(24,2.6*(val-low)+.13*val))
        // Limit outliers and back off prior edge compensation on restored pixels.
        // Use a continuous contrast residual from the same location in the
        // low-res face. Suppress the old unregistered edge near tooth borders.
        const bound=42+18*detailTrust
        const fine=detailTrust*Math.max(-11,Math.min(11,(restored-val)*.35))
        const change=paint*Math.min(bound,Math.max(-bound,restored-val+fine-(.48+.44*detailTrust)*sharpen-(.25+.4*detailTrust)*dental))
        result[n+c]=byte(val+sharpen+grain-shadow+shadeTooth+shadeTongue+dental-occlusionShade*Math.min(14,.17*val)+change)
      }
      result[n+3]=byte(opacity*255)
    }
  }
  p.oralInset=inset
  return result
}
