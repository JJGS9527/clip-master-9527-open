/// <reference types="@webgpu/types" />
import type {Scene} from '../../../../shared/visualScene'
import {time} from './geometry'
const rgb=(s:string)=>[1,3,5].map(i=>parseInt(s.slice(i,i+2),16)/255)
export type Layer={draw:(frame:number)=>void|Promise<void>;dispose:()=>void}
export const surface=(n:number)=>{const c=document.createElement('canvas');c.width=c.height=n;return c}

export async function particles(s:Scene,ctx:CanvasRenderingContext2D,n:number):Promise<Layer>{
 const adapter=await navigator.gpu?.requestAdapter()
 if(!adapter)throw Error('当前设备没有可用的 WebGPU 适配器')
 const device=await adapter.requestDevice()
 try{
  const canvas=surface(n),gpu=canvas.getContext('webgpu')
  if(!gpu)throw Error('WebGPU 画布不可用')
  const format=navigator.gpu.getPreferredCanvasFormat()
  gpu.configure({device,format,alphaMode:'premultiplied'})
  const module=device.createShaderModule({code:[
   'struct Params{v:vec4f,c1:vec4f,c2:vec4f}; @group(0) @binding(0) var<uniform> u:Params;',
   'struct V{@builtin(position) pos:vec4f,@location(0) uv:vec2f,@location(1) rgb:vec3f};',
   '@vertex fn vs(@builtin(vertex_index) j:u32,@builtin(instance_index) k:u32)->V{',
   'let pts=array<vec2f,6>(vec2f(-1,-1),vec2f(1,-1),vec2f(-1,1),vec2f(-1,1),vec2f(1,-1),vec2f(1,1));',
   'let i=f32(k);let t=abs(u.v.x);let stepNo=min(96.,t*96.);',
   'var center=vec2f(sin(i*17.21),cos(i*4.11))*.052;',
   'for(var a=0u;a<96u;a++){if(f32(a)>=stepNo){break;}',
   'let theta=fract(sin(f32(a)*71.3+i*18.1+1.7)*43758.54)*6.283185;',
   'center+=vec2f(cos(theta),sin(theta))*.051*min(1.,stepNo-f32(a));}',
   'center=sign(center)*(vec2f(.8)-abs(vec2f(.8)-abs(center)));',
   'let p=pts[j];var v:V;',
   'v.pos=vec4f(center+p*(0.009+fract(i*.425)*.016)*u.v.y,0,1);v.uv=p;',
   'v.rgb=mix(u.c1.rgb,u.c2.rgb,step(.68,fract(i*.172)));return v;}',
   '@fragment fn fs(in:V)->@location(0) vec4f{let d=length(in.uv);let a=1.-smoothstep(.6,1.,d);return vec4f(in.rgb*a,a);}'
  ].join('\n')})
  const info=await module.getCompilationInfo()
  const fail=info.messages.find(x=>x.type==='error')
  if(fail)throw Error(fail.message)
  const pipeline=await device.createRenderPipelineAsync({layout:'auto',vertex:{module,entryPoint:'vs'},
   fragment:{module,entryPoint:'fs',targets:[{format,blend:{color:{srcFactor:'one',dstFactor:'one-minus-src-alpha'},alpha:{srcFactor:'one',dstFactor:'one-minus-src-alpha'}}}]}})
  const buf=device.createBuffer({size:48,usage:GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST})
  const group=device.createBindGroup({layout:pipeline.getBindGroupLayout(0),entries:[{binding:0,resource:{buffer:buf}}]})
  let lost=false;void device.lost.then(()=>{lost=true})
  return {draw(frame){
   if(lost)throw Error('GPU 设备已断开')
   device.queue.writeBuffer(buf,0,new Float32Array([time(s,frame),s.stroke,0,0,...rgb(s.secondary),1,...rgb(s.accent),1]))
   const encoder=device.createCommandEncoder(),pass=encoder.beginRenderPass({colorAttachments:[{view:gpu.getCurrentTexture().createView(),loadOp:'clear',clearValue:[0,0,0,0],storeOp:'store'}]})
   pass.setPipeline(pipeline);pass.setBindGroup(0,group);pass.draw(6,s.count);pass.end()
   device.queue.submit([encoder.finish()]);ctx.drawImage(canvas,0,0)
  },dispose(){buf.destroy();gpu.unconfigure();device.destroy()}}
 }catch(e){device.destroy();throw e}
}

export function shader(s:Scene,ctx:CanvasRenderingContext2D,n:number):Layer{
 const canvas=surface(n)
 const gl=canvas.getContext('webgl2',{alpha:true,preserveDrawingBuffer:true,premultipliedAlpha:false})
 if(!gl)throw Error('WebGL2 不可用')
 const program=gl.createProgram()!
 function stage(type:number,src:string){
  const sh=gl!.createShader(type)!
  gl!.shaderSource(sh,src);gl!.compileShader(sh)
  if(!gl!.getShaderParameter(sh,gl!.COMPILE_STATUS))throw Error(gl!.getShaderInfoLog(sh)||'着色器编译失败')
  gl!.attachShader(program,sh);gl!.deleteShader(sh)
 }
 stage(gl.VERTEX_SHADER,'#version 300 es\nout vec2 uv;void main(){uv=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(uv*2.-1.,0.,1.);}')
 stage(gl.FRAGMENT_SHADER,['#version 300 es','precision highp float;in vec2 uv;out vec4 col;uniform float t;uniform vec3 ink,hot,light;uniform float amp;',
 'float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.54);}',
 'float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1)),f.x),f.y);}',
 'void main(){vec2 p=uv-vec2(.5,.16);float m=.48-abs(p.x);float wall=min(.46,m*1.16)+noise(uv*41.)*.008;float k=smoothstep(0.,.62,t);',
 'float a=abs(p.x-.015*sin(p.y*23.));float strata=.5+.5*sin((p.y+.18*abs(p.x)+.018*noise(uv*16.))*95.);',
 'float h=noise(uv*22.-vec2(0,t*11.))*.63+noise(uv*59.-vec2(0,t*15.))*.37;',
 'vec3 rock=mix(ink,light,.1+.22*strata+.14*noise(uv*81.));vec3 lava=mix(hot,vec3(1.,.85,.29),h);',
 'float tube=smoothstep(.042,.019,a)*step(p.y,.06+.421*k);float pool=1.-smoothstep(.9,1.,length(vec2(p.x*5.,(p.y-.055)*10.)));',
 'float mask=max(pool,step(0.,p.y)*step(p.y,wall));vec3 c=mix(rock,lava,max(tube,pool));',
 'float steam=smoothstep(.48,.75,t)*smoothstep(.43,.54,p.y)*(1.-smoothstep(.66,.77,p.y))*(1.-smoothstep(.02,.14+amp*.13*max(0.,p.y-.42),abs(p.x+.026*sin(p.y*47.-t*17.))))*h;',
 'c=mix(c,lava,step(.48,p.y));col=vec4(c,max(mask,steam));}'].join('\n').replace('smoothstep(.042,.019,a)','(1.-smoothstep(.019,.042,a))'))
 gl.linkProgram(program)
 if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program)||'链接失败')
 gl.useProgram(program)
 for(const [k,v] of [['hot',s.accent],['ink',s.ink],['light',s.secondary]] as const)gl.uniform3fv(gl.getUniformLocation(program,k),rgb(v))
 gl.uniform1f(gl.getUniformLocation(program,'amp'),s.amplitude)
 const uniform=gl.getUniformLocation(program,'t')
 return {draw(f){if(gl.isContextLost())throw Error('WebGL 上下文丢失');gl.uniform1f(uniform,time(s,f));gl.drawArrays(gl.TRIANGLES,0,3);ctx.drawImage(canvas,0,0)},
  dispose(){gl.deleteProgram(program);gl.getExtension('WEBGL_lose_context')?.loseContext()}}
}
export async function globe(s:Scene,ctx:CanvasRenderingContext2D,n:number):Promise<Layer>{
 const T=await import('three')
 const renderer=new T.WebGLRenderer({canvas:surface(n),alpha:true,antialias:true,preserveDrawingBuffer:true})
 renderer.setSize(n,n,false)
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(39,1,.1,40);camera.position.z=4.45
 const tilt=new T.Group();tilt.rotation.z=-.409;scene.add(tilt)
 const planet=new T.Group();tilt.add(planet)
 const ball=new T.Mesh(new T.SphereGeometry(1,48,28),new T.MeshPhongMaterial({color:s.secondary,shininess:37}));planet.add(ball)
 const grid=new T.LineBasicMaterial({color:s.paper,transparent:true,opacity:.62})
 for(let i=-5;i<6;i++){
  const a=i*Math.PI/12
  planet.add(new T.LineLoop(new T.BufferGeometry().setFromPoints(Array.from({length:96},(_,j)=>new T.Vector3(Math.cos(a)*Math.cos(j*Math.PI/48),Math.sin(a),Math.cos(a)*Math.sin(j*Math.PI/48)).multiplyScalar(1.003))),grid))
 }
 for(let j=0;j<12;j++){
  const a=j*Math.PI/12
  planet.add(new T.LineLoop(new T.BufferGeometry().setFromPoints(Array.from({length:96},(_,k)=>new T.Vector3(Math.cos(a)*Math.cos(k*Math.PI/48),Math.sin(k*Math.PI/48),Math.sin(a)*Math.cos(k*Math.PI/48)).multiplyScalar(1.003))),grid))
 }
 const axis=new T.Mesh(new T.CylinderGeometry(.012*s.stroke,.012*s.stroke,2.41,12),new T.MeshBasicMaterial({color:s.ink}));tilt.add(axis)
 const pin=new T.Mesh(new T.SphereGeometry(.058,16,12),new T.MeshBasicMaterial({color:s.accent}));pin.position.set(0,.46,.91);planet.add(pin)
 const sun=new T.DirectionalLight(0xffffff,3.4);sun.position.set(3,2,1);scene.add(sun,new T.AmbientLight(0xffffff,.5))
 return {draw(f){planet.rotation.y=time(s,f)*Math.PI*2;renderer.render(scene,camera);ctx.drawImage(renderer.domElement,0,0)},dispose(){
  scene.traverse(o=>{if(o instanceof T.Mesh||o instanceof T.Line){o.geometry.dispose();o.material.dispose()}})
  renderer.dispose();renderer.forceContextLoss()
 }}
}
