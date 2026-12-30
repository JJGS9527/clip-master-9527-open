import type { ObjectChange } from '@kb/preview-engine'

// Pose, rotation/squash, expression and prop animation, sampled from the
// original authoring rig. A stage and each of its actors are separate draws.
type Vector=number[]
export type Rig=[number,number,Vector[][],Vector,number,number,Vector,Vector,Vector[]]

const radians=Math.PI/180
const rgb=(s?:string)=>s&&/^#[a-f0-9]{6}$/i.test(s)
  ? [1,3,5].map(i=>(parseInt(s.slice(i,i+2),16)/255)**2.2):[1,1,1]
const vertex=`#version 300 es
void main(){
  vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);
  gl_Position=vec4(p*2.-1.,0.,1.);
}`

function actorShader(source:string){
  // The first library uses a fixed paint colour, the others have per-actor dye.
  const fixed=!source.includes('uniform vec3 dye[')
  return source.replace('#version 330',`#version 300 es
precision highp float;
precision highp int;
uniform int kbPick;
uniform vec3 kbLight;
uniform vec3 kbPosition;
uniform vec3 kbDye;
uniform vec3 kbAngle;
mat2 kbTurn(float r){float c=cos(r),s=sin(r);return mat2(c,s,-s,c);}
`)
    .replace('vec3 l=normalize(vec3(-.61,.94,.64));','vec3 l=normalize(vec3(-.61,.94,.64)+kbPosition);')
    .replace('vec3 c=vec3(1.,.006,.013)*(.31+.81*ndl);',fixed?'vec3 c=kbDye*(.31+.81*ndl);':'vec3 c=vec3(1.,.006,.013)*(.31+.81*ndl);')
    .replace(/vec3 d=normalize\(f\*cam\.w[^;]*;/,s=>s+'d.xy=kbTurn(kbAngle.x)*d.xy;d.yz=kbTurn(kbAngle.y)*d.yz;d.xz=kbTurn(kbAngle.z)*d.xz;')
    .replaceAll('base(o,d,i,z,c);','if(i==kbPick)base(o,d,i,z,c);')
    .replaceAll('character(o,d,i,z,c,q*size.x);','if(i==kbPick)character(o,d,i,z,c,q*size.x);')
    .replace('if(mode==2)c=coast(q,o,d,z);','if(mode==2){c=coast(q,o,d,z);if(kbPick>=0)z=1000.;}')
    .replace('c=pow(max(c,0.),vec3(.45455));','if(kbPick>=0)c*=kbLight;c=pow(max(c,0.),vec3(.45455));')
    .replace(/fragColor=vec4\(c,[^;]+;/,'fragColor=vec4(c,kbPick<0||z<999.?1.:0.);')
}

export function openBallRig(source:string){
  const canvas=document.createElement('canvas')
  const gl=canvas.getContext('webgl2',{alpha:true,premultipliedAlpha:false,antialias:false,depth:false,preserveDrawingBuffer:true})
  if(!gl)throw Error('眼镜球分层预览需要 WebGL 2')
  const program=gl.createProgram()
  if(!program)throw Error('创建三维角色渲染程序失败')
  const locations=new Map<string,WebGLUniformLocation|null>()
  const uniform=(key:string)=>{
    if(!locations.has(key))locations.set(key,gl.getUniformLocation(program,key))
    return locations.get(key)??null
  }
  function dispose(){
    gl!.useProgram(null)
    gl!.deleteProgram(program)
    locations.clear()
    gl!.getExtension('WEBGL_lose_context')?.loseContext()
    canvas.width=canvas.height=0
  }
  const compile=(kind:number,text:string)=>{
    const shader=gl.createShader(kind)
    if(!shader)throw Error('创建着色器失败')
    try{
      gl.shaderSource(shader,text)
      gl.compileShader(shader)
      if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error('角色着色器 '+gl.getShaderInfoLog(shader))
      gl.attachShader(program,shader)
    }finally{gl.deleteShader(shader)}
  }
  try{
    compile(gl.VERTEX_SHADER,vertex)
    compile(gl.FRAGMENT_SHADER,actorShader(source))
    gl.linkProgram(program)
    if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error('三维舞台链接失败 '+gl.getProgramInfoLog(program))
    gl.useProgram(program)
  }catch(error){dispose();throw error}
  const width=source.includes('poses[6]')?6:3
  function draw(ctx:CanvasRenderingContext2D,rig:Rig,pick:number,change:ObjectChange,
      camera:ObjectChange|undefined,light:ObjectChange|undefined){
    const [w,h,actors,original,clock,mode,shift,params,colors]=rig
    const matrix=ctx.getTransform()
    const scale=Math.max(.42,Math.min(1.25,Math.hypot(matrix.a,matrix.b)*1.4))
    const x=Math.max(2,Math.round(w*scale)),y=Math.max(2,Math.round(h*scale))
    if(canvas.width!==x||canvas.height!==y){canvas.width=x;canvas.height=y}
    gl!.viewport(0,0,x,y)
    gl!.uniform2f(uniform('size'),x,y)
    gl!.uniform1i(uniform('mode'),mode)
    gl!.uniform1i(uniform('kbPick'),pick)
    gl!.uniform1i(uniform('count'),actors.length)
    gl!.uniform1f(uniform('t'),clock)
    gl!.uniform2fv(uniform('shift'),shift)
    gl!.uniform4fv(uniform('params'),params)
    const cam=camera?[...original]:[1.7,24,1.2,2.34]
    cam[1]=Math.max(.2,cam[1]+(camera?.z??0))
    cam[3]*=camera?.size??1
    gl!.uniform2f(uniform('jitter'),-(camera?.x??0)*x,(camera?.y??0)*x)
    gl!.uniform3f(uniform('kbAngle'),(camera?.angle??0)*radians,(camera?.tilt??0)*radians,(camera?.turn??0)*radians)
    gl!.uniform4fv(uniform('cam'),cam)
    gl!.uniform3fv(uniform('kbLight'),rgb(light?.tint).map(v=>v*(light?(light.alpha??1):.23)))
    gl!.uniform3f(uniform('kbPosition'),light?.x??0,light?.y??0,light?.z??0)
    const dye=new Float32Array(width*3)
    for(let i=0;i<width;i++)dye.set(i===pick&&change.tint?rgb(change.tint):colors[i]??[1,.006,.013],3*i)
    gl!.uniform3fv(uniform('dye[0]'),dye)
    gl!.uniform3fv(uniform('kbDye'),change.tint?rgb(change.tint):[1,.006,.013])
    for(const [band,key] of ['poses','move','face','act'].entries()){
      const values=new Float32Array(width*4)
      for(const [i,actor] of actors.entries()){
        const vec=[...actor[band]]
        if(i===pick){
          if(band===0){
            vec[0]+=change.x??0
            vec[1]+=change.y??0
            const depth=cam[1]/Math.max(.05,cam[1]-(change.z??0))
            vec[0]*=depth
            vec[1]=cam[2]+(vec[1]-cam[2])*depth
            vec[2]*=(change.size??1)*depth
          }else if(band===1){
            vec[0]+=(change.turn??0)*radians
            vec[1]+=(change.tilt??0)*radians
            vec[2]+=(change.angle??0)*radians
          }else if(band===2){
            vec[0]=Math.min(1,Math.max(0,vec[0]+(change.blink??0)))
            vec[1]=Math.min(1,Math.max(0,vec[1]+(change.shock??0)))
            vec[2]+=change.look??0
            vec[3]+=change.gaze??0
          }else{
            vec[0]=Math.min(1,Math.max(0,vec[0]+(change.slide??0)))
            vec[1]=Math.min(1,Math.max(0,vec[1]+(change.talk??0)))
          }
        }
        values.set(vec,i*4)
      }
      gl!.uniform4fv(uniform(key+'[0]'),values)
    }
    gl!.drawArrays(gl!.TRIANGLES,0,3)
    const code=gl!.getError()
    if(code!==gl!.NO_ERROR||gl!.isContextLost())throw Error('眼镜球 WebGL 绘制失败 '+code)
    // The original author read the framebuffer starting at the bottom row.
    ctx.save()
    ctx.translate(0,h)
    ctx.scale(1,-1)
    ctx.drawImage(canvas,0,0,w,h)
    ctx.restore()
  }
  return {draw,dispose}
}
