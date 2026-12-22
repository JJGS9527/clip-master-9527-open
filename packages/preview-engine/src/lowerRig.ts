/** Per-speaker rig. Camera coordinates: right, down, away. Unit = neutral mouth width. */
export type HeadPose = {time:number;rot:number[][];scale:number;open:number;wide:number}
export type LowerRig = {
  version:number;mesh:string;indices:number[];triangles:number[][];basis:number[][][]
  innerMouth?:{time:number;gap:number;rgba:string}
  frames:HeadPose[];crowns:{lower:boolean;xyz:number[][];rgb:number[][]}[]
}
export const FACE_W=192, FACE_H=144, FIELD_W=48, FIELD_H=36
export type Calibration={rig:LowerRig; pose:HeadPose}
const clamp=(x:number,a=0,b=1)=>Math.min(b,Math.max(a,x))
const smooth=(x:number)=>{const t=clamp(x);return t*t*(3-2*t)}
export function calibration(rig:LowerRig|undefined,time:number):Calibration|undefined {
  if(!rig || time<0)return
  const pose=rig.frames.reduce((a,b)=>Math.abs(time-a.time)<=Math.abs(time-b.time)?a:b)
  if(Math.abs(pose.time-time)>.05)return
  return {rig,pose}
}

type Pixel=(q:number,u:number,v:number,w:number)=>void
function triangle(a:number[],b:number[],c:number[],width:number,height:number,put:Pixel) {
  const dx=b[0]-a[0],dy=b[1]-a[1],ex=c[0]-a[0],ey=c[1]-a[1]
  const det=dx*ey-dy*ex
  if(Math.abs(det)<1e-6)return
  const l=Math.max(0,Math.floor(Math.min(a[0],b[0],c[0]))),r=Math.min(width,Math.ceil(Math.max(a[0],b[0],c[0])))
  const t=Math.max(0,Math.floor(Math.min(a[1],b[1],c[1]))),end=Math.min(height,Math.ceil(Math.max(a[1],b[1],c[1])))
  for(let j=t;j<end;j++)for(let i=l;i<r;i++){
    const x=i+.5-a[0],y=j+.5-a[1]
    const v=(x*ey-y*ex)/det,w=(dx*y-dy*x)/det,u=1-v-w
    if(Math.min(u,v,w)>=-1e-5)put(j*width+i,u,v,w)
  }
}
function project(p:HeadPose,x:number,y:number,z:number,k:number) {
  return p.scale*(x*p.rot[0][k]+y*p.rot[1][k]+z*p.rot[2][k])
}

// Rasterize the posed triangles. The inverse field only transports the source
// actor's skin. The lips keep the more detailed column constraints.
export function muscleField({rig,pose}:Calibration,points:number[][],delta:number,stretch:number,amount:number,chinControl=0) {
  const {basis}=rig
  const shift=clamp(delta/pose.scale,-.32,.32),w=clamp(-stretch,-.16,.16)
  const projected=points.map(([x,y],i)=>{
    // The lower central vertices follow the mandible. Applying the full
    // smile basis to them as well makes the chin jump on short round vowels.
    const spread=w*(1-chinControl*smooth((y-.29)/.46)*(1-smooth((Math.abs(x)-.23)/.53)))
    const component=(k:number)=>basis[1][i][k]*shift+basis[2][i][k]*spread+basis[3][i][k]*shift*(2*pose.open+shift)
    const neutral=(k:number)=>basis[0][i][k]+basis[1][i][k]*pose.open+basis[2][i][k]*pose.wide+basis[3][i][k]*pose.open**2
    const a=component(0),b=component(1),c=component(2)
    const dx=.09*Math.tanh(project(pose,a,b,c,0)/.09)
    const dy=.145*Math.tanh(project(pose,a,b,c,1)/.145)
    const z=project(pose,neutral(0)+a,neutral(1)+b,neutral(2)+c,2)
    return [((x+dx)*70+96)/4,((y+dy)*70+46)/4,z,dx,dy]
  })
  const size=FIELD_W*FIELD_H, tmp=new Float32Array(size*3),depth=new Float32Array(size).fill(Infinity)
  for(const [i,j,k] of rig.triangles) {
    const a=projected[i],b=projected[j],c=projected[k]
    triangle(a,b,c,FIELD_W,FIELD_H,(q,u,v,w)=>{
      const z=a[2]*u+b[2]*v+c[2]*w
      if(z>=depth[q])return
      depth[q]=z
      const x=(q%FIELD_W*4+2-96)/70, y=(Math.floor(q/FIELD_W)*4+2-46)/70
      const f=amount*smooth((y+.62)/.36)*smooth((1.36-Math.abs(x))/.31)*
        smooth((1.37-y)/.21)*smooth((Math.hypot(x,y*1.08)-.49)/.29)
      tmp[q*3]=(a[3]*u+b[3]*v+c[3]*w)*f
      tmp[q*3+1]=(a[4]*u+b[4]*v+c[4]*w)*f
      tmp[q*3+2]=f
    })
  }
  // 2-tap radius smoothing also feathers the silhouette.
  const field=new Uint8Array(size*4)
  for(let q=0;q<size;q++)for(let k=0;k<3;k++){
    let sum=0
    for(let dy=-2;dy<=2;dy++)for(let dx=-2;dx<=2;dx++){
      const t=q+dx+dy*FIELD_W
      if(t>=0 && t<size && Math.abs(t%FIELD_W-q%FIELD_W)<=2)
        sum+=tmp[t*3+k]*(3-Math.abs(dx))*(3-Math.abs(dy))
    }
    const radius=Math.hypot((q%FIELD_W*4-94)/70,(Math.floor(q/FIELD_W)*4-44)/70)
    sum*=1-smooth((radius-1.31)/.245)
    if(q%FIELD_W===0 || q%FIELD_W===FIELD_W-1 || q<FIELD_W || q>=size-FIELD_W)sum=0
    field[q*4+k]=Math.round(k===2?255*sum/81:128+800*sum/81)
  }
  return field
}

type MuscleDriver={
  chin:number; chinY:number; left:number; right:number; jawDrop:number; cheek:number; pull:number
  lipFloor:number; lowerShift:number; effort:number
}

/** Move the chin pad and the cheek around the posed jaw, in the same
 * inverse field as the personal rig. Do not apply a second subtraction to
 * the same vertex. All displacements and falloffs use measured mouth units. */
export function recruitMuscles(previous:Uint8Array|undefined,p:MuscleDriver,blend:number){
  const field=previous??new Uint8Array(FIELD_W*FIELD_H*4)
  for(let j=0;j<FIELD_H;j++)for(let i=0;i<FIELD_W;i++){
    const x=(4*i+2-96)/70,y=(4*j+2-46)/70
    const k=4*(j*FIELD_W+i)
    if(!previous)field[k]=field[k+1]=128
    if(i===0||j===0||i===FIELD_W-1||j===FIELD_H-1)continue
    const dist=Math.abs(x-p.chin*clamp(y/p.chinY))/(x<0?p.left:p.right)
    const rim=1-smooth((dist-.49)/.52)
    const stem=smooth((y-p.lipFloor+.024)/.39)*(1-smooth((y-p.chinY-.022)/.25))
    const jaw=stem*(1-smooth((dist-.245)/.81))
    const lip=smooth((y-p.lipFloor+.046)/.175)*(1-smooth((y-p.lipFloor-.19)/.26))
    const chinPad=lip*(1-smooth((dist-.13)/.41))
    const band=smooth((Math.abs(x)-.39)/.23)*(1-smooth((dist-.665)/.355))
    const rise=y+.057+.36*(Math.abs(x)-.57)
    const lift=band*(1-smooth((Math.abs(rise)-.10)/.456))*smooth((y+.64)/.19)
    const side=smooth((dist-.34)/.36)*(1-smooth((dist-.7)/.32))
    const flex=side*smooth((y-.09)/.21)*(1-smooth((y-.33)/.44))
    const influence=blend*Math.max(stem*rim,lift,chinPad,flex)
    if(influence<.001)continue
    // Carry the lower lip into the chin pad with less travel than the lip
    // itself. The outside cheek contracts with effort and the mandibular
    // angle rotates toward the midline during the syllable.
    const dx=jaw*p.jawDrop*(p.chin*.35-x*.138)+Math.sign(x)*(p.pull*lift+flex*p.effort*.0062)
    const dy=p.jawDrop*(jaw+.55*flex)+chinPad*clamp(.24*p.lowerShift-.14*p.jawDrop,-.021,.021)+p.cheek*lift
    field[k]=Math.round(clamp(field[k]+influence*(128+800*dx-field[k]),1,254))
    field[k+1]=Math.round(clamp(field[k+1]+influence*(128+800*dy-field[k+1]),1,254))
    field[k+2]=Math.round(field[k+2]+influence*(255-field[k+2]))
  }
  return field
}

export function lowerSample(data:Uint8Array,u:number,v:number,w:number,h:number,out:Float64Array,base:number) {
  const x=clamp((u*70+96)*w/FACE_W-.5,0,w-1),y=clamp((v*70+46)*h/FACE_H-.5,0,h-1)
  const ix=Math.min(w-2,Math.floor(x)),iy=Math.min(h-2,Math.floor(y))
  const i=4*(iy*w+ix),j=i+4*w,a=x-ix,b=y-iy
  for(let k=0;k<3;k++)out[base+k]=(data[i+k]*(1-a)+data[i+4+k]*a)*(1-b)+(data[j+k]*(1-a)+data[j+4+k]*a)*b
}

type Surface={material:Uint8Array;enamel:Uint8Array;depth:Float32Array}
export function projectCrowns({rig,pose}:Calibration,top:Float32Array,span:Float32Array,
  upper:number,lower:number,dx:number,stretch:number,old:Surface) {
  const W=96,H=40,depth=new Float32Array(W*H).fill(-1)
  const surface:Surface={material:new Uint8Array(W*H),enamel:new Uint8Array(W*H*4),depth}
  for(let q=0;q<depth.length;q++)if(old.material[q]===3){
    depth[q]=old.depth[q];surface.material[q]=3
  }
  for(const tooth of rig.crowns) {
    const {rgb}=tooth,down=tooth.lower
    const verts=tooth.xyz.map(([x,y,z])=>{
      const u=(project(pose,x,y,z,0)-dx)*(1+stretch)+.5
      const j=clamp(u*W-.5,0,W-1.001),i=Math.floor(j)
      const y0=top[i]+(top[i+1]-top[i])*(j-i)
      const height=Math.max(.018,span[i]+(span[i+1]-span[i])*(j-i))
      const v=project(pose,x,y,z,1)+(down?lower:upper)
      return [u*W,H*(v-y0)/height,-project(pose,x,y,z,2)]
    })
    function face(i:number,j:number,k:number) {
      const a=verts[i],b=verts[j],c=verts[k]
      triangle(a,b,c,W,H,(q,u,v,w)=>{
        const z=a[2]*u+b[2]*v+c[2]*w
        if(z<=depth[q])return
        depth[q]=z
        surface.material[q]=down?2:1
        const light=clamp(1+z*1.5,.48,1.02)*(down?.73:1)
        for(let m=0;m<3;m++)surface.enamel[4*q+m]=Math.round(light*(rgb[i][m]*u+rgb[j][m]*v+rgb[k][m]*w))
      })
    }
    for(let k=7;k<66;k++) if(k%6){face(k-7,k-6,k);face(k-7,k,k-1)}
  }
  return surface
}
