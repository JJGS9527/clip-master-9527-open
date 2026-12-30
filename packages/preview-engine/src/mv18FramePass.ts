import { screenVS } from './mv18Shaders'
import { shader } from './mv18WebGL'

const fs = `#version 300 es
precision highp float;
in vec2 uv;
out vec4 frag;
uniform sampler2D ink,haze;
uniform float measured;
uniform int preset;
uniform vec2 dim;
uniform vec3 base,nearGain,midGain,farGain;
uniform vec4 gridX,gridY;
uniform float radius,red,glow,alpha,dust,frame,rgbGain,gridGain,wear;
float noise(vec2 p){
  vec3 q=fract(p.xyx*vec3(.1031,.1030,.0973));
  q+=dot(q,q.yzx+33.33);
  return fract((q.x+q.y)*q.z);
}
vec3 gaussian(vec2 p,float level){
  vec2 d=exp2(level)*.65/dim;
  return (textureLod(ink,p,level).rgb*4.+textureLod(ink,p+d,level).rgb+
    textureLod(ink,p-d,level).rgb+textureLod(ink,p+vec2(d.x,-d.y),level).rgb+
    textureLod(ink,p+vec2(-d.x,d.y),level).rgb)*.125;
}
float rule(float q,vec4 grid){
 float d=abs(fract(q/grid.x+grid.y+.5)-.5)*grid.x*dim.x;
 return (1.-smoothstep(.36,2.3+radius,d))*grid.w;
}
void main(){
 vec2 p=vec2(uv.x,1.-uv.y);
 vec2 at=(p-.5)*dim/dim.x;
 vec4 fg=textureLod(ink,p,radius);
 vec3 bg=base, halo=vec3(0.);
 if(preset==12){
   float grid=max(rule(at.x*(1.+gridX.z*dot(at,at)),gridX),rule(at.y*(1.+gridY.z*dot(at,at)),gridY));
   bg-=vec3(grid*.017*gridGain);
 }
 if(preset==8)bg+=vec3(red,.002,.003)*max(0.,1.-1.79*dot(at,at));
 if((preset==13||preset==18)&&rgbGain>0.){
   vec2 u=vec2((preset==13?1.1:.48)/dim.x*rgbGain,0.);
   fg.r=textureLod(ink,p-u,radius).r;
   fg.b=textureLod(ink,p+u,radius).b;
   fg.a=max(fg.a,max(fg.r,fg.b));
 }
 if(preset==7||preset==8||preset==14||preset==16){
   float l=log2(dim.x/96.);
   halo=nearGain*gaussian(p,l+.82)+midGain*gaussian(p,l+2.45)+farGain*gaussian(p,l+3.88);
   if(preset==8&&red>0.)halo.r=min(halo.r,halo.g+.1);
   if(measured>0.){
     vec3 field=texture(haze,p).rgb;
     vec3 local=gaussian(p,l+.5);
     halo=field*(preset==14?.95:.87)+min(halo,vec3(.48))*.10+local*.09;
   }
 }
 vec2 px=floor(p*dim);
 float grain=noise(px+frame*7.)-.5;
 float streak=step(.997,noise(vec2(px.x,floor(frame/4.))))*smoothstep(.58,1.,noise(vec2(px.x,floor(px.y/69.)+frame)));
 float speck=step(.996,noise(floor(px*.49)+frame));
 vec3 rgb=fg.rgb+(bg+halo*glow)*(1.-fg.a)+halo*glow*fg.a*.09;
 rgb+=dust*(max(rgb.r,max(rgb.g,rgb.b))+.035)*(grain*.10+streak*.32+speck*.28);
 if(preset==16){
    float cell=noise(floor(px/vec2(5.,3.))+floor(frame*.25));
    float flecks=noise(floor(px/vec2(21.,14.))+floor(frame*.08));
    float nick=step(.959,cell)*step(.55,flecks)*step(.295,grain+.5);
    rgb+=wear*nick*(step(.977,cell)*.81-rgb)*smoothstep(.1,.5,length(rgb));
 }
 float a=fg.a+alpha*(1.-fg.a);
 frag=vec4(clamp(rgb,0.,a),a);
}`
let device: ReturnType<typeof start> | undefined
function start() {
  const out = document.createElement('canvas')
  const gl = out.getContext('webgl2', { preserveDrawingBuffer: true, premultipliedAlpha: true, antialias: false })
  if (!gl) throw Error('歌词影像 逐帧效果需要 WebGL2')
  gl.disable(gl.DITHER)
  const bind = shader(gl, screenVS, fs)
  const ink = gl.createTexture()
  const haze = gl.createTexture()
  gl.bindTexture(gl.TEXTURE_2D, ink)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
  for (const axis of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, axis, gl.CLAMP_TO_EDGE)
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true)
  gl.activeTexture(gl.TEXTURE1)
  gl.bindTexture(gl.TEXTURE_2D, haze)
  for (const axis of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, axis, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, 1, 1, 0, gl.RGB, gl.UNSIGNED_BYTE, null)
  gl.activeTexture(gl.TEXTURE0)
  return { out, gl, bind, ink, haze }
}

export function disposeMvFramePass() {
  if (!device) return
  const { out, gl, bind, ink, haze } = device
  device = undefined
  gl.useProgram(null)
  bind.dispose()
  gl.deleteTexture(ink)
  gl.deleteTexture(haze)
  out.width = out.height = 0
  if (!gl.isContextLost()) gl.getExtension('WEBGL_lose_context')?.loseContext()
}
export function framePass(
  ink: HTMLCanvasElement,
  n: number,
  f: number,
  base: number,
  fit: number[],
  glow: number,
  alpha: number,
  dust: number,
  gains: {rgb:number; grid:number; blur:number; flecks:number},
  original: boolean
) {
  if (device?.gl.isContextLost()) disposeMvFramePass()
  device ??= start()
  const { out, gl, bind } = device
  const { width: w, height: h } = ink
  if (out.width !== w || out.height !== h) {
    out.width = w
    out.height = h
  }
  gl.viewport(0, 0, w, h)
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, ink)
  gl.generateMipmap(gl.TEXTURE_2D)
  const measured = original && typeof fit[10] === 'string'
  if (measured) {
    const bytes = Uint8Array.from(atob(String(fit[10])), (c) => c.charCodeAt(0))
    gl.activeTexture(gl.TEXTURE1)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, 24, bytes.length / 72, 0, gl.RGB, gl.UNSIGNED_BYTE, bytes)
    gl.activeTexture(gl.TEXTURE0)
  }
  const gain = (i: number) => [fit[i] || 0, fit[i + 3] || 0, fit[i + 6] || 0]
  bind({
    preset: n,
    haze: 1,
    measured: measured ? 1 : 0,
    dim: [w, h],
    base: [base >> 16, (base >> 8) & 255, base & 255].map((c) => c / 255),
    frame: f,
    glow,
    alpha,
    dust,
    rgbGain:gains.rgb,
    gridGain:gains.grid,
    wear:gains.flecks,
    red: n === 8 ? fit[0] / 255 : 0,
    radius:gains.blur*(
      n === 12
        ? Math.max(1, fit[8])
        : n === 13 || n === 18
          ? Math.max(0.9, fit[0])
          : n === 14
            ? 0.68
            : n === 8
              ? 0.7
              : 0),
    gridX: n === 12 ? fit.slice(0, 4) : [1, 0, 0, 0],
    gridY: n === 12 ? fit.slice(4, 8) : [1, 0, 0, 0],
    nearGain: gain(1),
    midGain: gain(2),
    farGain: gain(3)
  })
  gl.drawArrays(gl.TRIANGLES, 0, 3)
  return out
}
