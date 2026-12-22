import type { GsStage } from '@kb/project-schema'

type Field=Extract<GsStage['objects'][number]['draw'][number],{op:'field'}>
type Surface={canvas:HTMLCanvasElement;gl:WebGLRenderingContext;program:WebGLProgram}
let surface:Surface|null|undefined
const rgb=(hex:string)=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255)

// A fixed interpreter, not shader source from an archive. One bounded shared context.
function create():Surface|null{
  const canvas=document.createElement('canvas')
  canvas.width=512;canvas.height=288
  const gl=canvas.getContext('webgl',{alpha:false,antialias:false,depth:false,preserveDrawingBuffer:true})
  if(!gl)return null
  const program=gl.createProgram()!
  function compile(type:number,src:string){
    const shader=gl!.createShader(type)!
    gl!.shaderSource(shader,src);gl!.compileShader(shader)
    gl!.attachShader(program,shader);gl!.deleteShader(shader)
  }
  compile(gl.VERTEX_SHADER,'attribute vec2 p; varying vec2 uv; void main(){uv=p*vec2(.5,-.5)+.5;gl_Position=vec4(p,0.,1.);}')
  compile(gl.FRAGMENT_SHADER,`precision highp float;
    varying vec2 uv;
    uniform vec4 wave[6];
    uniform vec3 lo,hi;
    uniform float t,grain,count;
    void main(){
      float v=0.;
      for(int i=0;i<6;i++)if(float(i)<count){
        vec4 w=wave[i]; v+=sin(dot(uv,w.xy)+w.z*t+w.w);
      }
      float g=fract(sin(dot(floor(uv*vec2(512.,288.)),vec2(12.9898,78.233)))*43758.5453)-.5;
      gl_FragColor=vec4(mix(lo,hi,clamp(.5+.5*v/count+g*grain,0.,1.)),1.);
    }`)
  gl.linkProgram(program)
  if(!gl.getProgramParameter(program,gl.LINK_STATUS))return null
  gl.useProgram(program)
  gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer())
  gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW)
  const p=gl.getAttribLocation(program,'p')
  gl.vertexAttribPointer(p,2,gl.FLOAT,false,0,0);gl.enableVertexAttribArray(p)
  return {canvas,gl,program}
}
let cpu:CanvasRenderingContext2D|null|undefined
export function fieldTexture(a:Field,t:number,low:string,high:string,grain:number){
  if(surface===undefined)surface=create()
  const lo=rgb(low),hi=rgb(high)
  if(surface&&!surface.gl.isContextLost()){
    const {gl,program,canvas}=surface
    const loc=(key:string)=>gl.getUniformLocation(program,key)
    gl.uniform3fv(loc('lo'),lo);gl.uniform3fv(loc('hi'),hi)
    gl.uniform1f(loc('count'),a.waves.length);gl.uniform1f(loc('grain'),grain);gl.uniform1f(loc('t'),t)
    const waves=new Float32Array(24);waves.set(a.waves.flat())
    gl.uniform4fv(loc('wave[0]'),waves);gl.drawArrays(gl.TRIANGLES,0,3)
    return canvas
  }
  if(!cpu){
    const c=document.createElement('canvas');c.width=256;c.height=144
    cpu=c.getContext('2d')!
  }
  const data=cpu.createImageData(256,144)
  for(let i=0;i<256*144;i++){
    const x=i%256,y=i>>8
    let v=0
    for(const [kx,ky,f,b] of a.waves)v+=Math.sin(kx*(x+.5)/256+ky*(y+.5)/144+f*t+b)
    const g=Math.sin(x*12.9898+y*78.233)*43758.5453
    const k=Math.min(1,Math.max(0,.5+.5*v/a.waves.length+(g-Math.floor(g)-.5)*grain))
    for(let j=0;j<3;j++)data.data[4*i+j]=255*(lo[j]+(hi[j]-lo[j])*k)
    data.data[4*i+3]=255
  }
  cpu.putImageData(data,0,0);return cpu.canvas
}
