// 地图演示 · 地球、地图和实拍共用的体积云。时间直接求值，预览跳帧和导出使用相同的采样。
const bound = (v, min, max, def) => (Number.isFinite(Number(v)) ? Math.max(min, Math.min(max, Number(v))) : def)
export function flightOptions(source) {
  if (!source) return null
  return {
    approach: bound(source.approach, 0.4, 1.1, 0.76),
    reveal: bound(source.reveal, 0.4, 1.2, 0.84),
    density: bound(source.density, 0, 1.6, 1),
    size: bound(source.size, 0.55, 2, 1),
    wind: bound(source.wind, -1, 1, 0.18),
    blur: bound(source.blur, 0, 15, 5),
    arc: bound(source.arc, 0, 1.8, 1),
    daylight: bound(source.daylight, 0, 1, 0.6),
    cloudOpacity: bound(source.cloudOpacity, 0, 1.5, 0.88),
    halo: bound(source.halo, 0, 1.6, 0.82)
  }
}
export function phaseAt(events, t, flight) {
  let best = null
  for (const e of events) {
    const dt = t - e.peak
    const k = dt / (dt < 0 ? flight.approach : flight.reveal)
    if (Math.abs(k) >= 1 || (best && Math.abs(best.k) <= Math.abs(k))) continue
    best = { k, q: 0.5 + 0.5 * (e.dir === 'out' ? -k : k), peak: e.peak }
  }
  return best
}
// A ray crosses a bank of clouds in world space. Sample the same volume towards
// the light to shade the crests. The fog core covers the cut even between frames.
const FS = `#version 300 es
precision highp float;
precision highp sampler3D;
uniform sampler3D volume;
uniform vec2 res;
uniform float phase,center,cloudSize,density,wind,offset;
out vec4 outputColor;
float n(vec3 p){return texture(volume,p/64.).r;}
float field(vec3 p){
 vec3 s=p*4.5/cloudSize;
 float f=n(s)*.51+n(s*2.06+1.9)*.255+n(s*4.21+4.)*.135+n(s*8.63)*.07+n(s*17.2)*.03;
 return f;
}
float mass(vec3 p){
 float cap=1.-smoothstep(.15,.92,abs(p.z));
 float shape=field(p+vec3(offset,wind*phase,0.));
 return cap*smoothstep(.32,.67,shape);
}
void main(){
 vec2 uv=gl_FragCoord.xy/res;
 vec2 screen=(uv-vec2(.5,1.-center))*res/min(res.x,res.y);
 // Keep the perspective vanishing point on the geographic target.
 vec3 ray=normalize(vec3(screen*1.62,1.));
 float z=mix(-2.15,1.15,phase);
 float start=max(.012,(-.92-z)/ray.z);
 float end=(.92-z)/ray.z;
 if(end<=start){outputColor=vec4(0.);return;}
 vec3 origin=vec3((phase-.5)*wind*.8,(phase-.5)*.26,z);
 float stepLen=(end-start)/36.;
 vec3 sun=normalize(vec3(-.7,1.,-.5));
 float tr=1.;
 vec3 rgb=vec3(0.);
 float jitter=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.005838))));
 float core=1.-smoothstep(.036,.18,abs(phase-.5));
 float env=smoothstep(.015,.38,phase)*(1.-smoothstep(.64,.97,phase));
 float edge=smoothstep(.03,.82,length(screen));
 float opening=smoothstep(.51,.81,phase);
 float ramp=1.-smoothstep(.27,.51,phase);
 float vault=clamp(1.-ramp*.88-opening*.92,.04,1.);
 // Backlit edges thin out earlier than clumps. The hole appears at the point of focus.
 float grain=field(vec3(screen*1.22,phase*1.1)+offset);
 float push=(grain-.5)*.33+edge*.19;
 float reveal=1.-smoothstep(.515+push,.686+push,phase);
 float arrive=smoothstep(.23-push,.46-push,phase);
 for(int i=0;i<36;i++){
   vec3 p=origin+ray*(start+(float(i)+.25+.5*jitter)*stepLen);
   float d=mass(p);
   float a=1.-exp(-(d*d*(1.5+3.4*vault)+core*3.05)*density*stepLen);
   float light=clamp(.53+1.32*(d-mass(p+sun*.135))+.45*(d-mass(p+sun*.36)),0.,1.);
   vec3 col=mix(vec3(.37,.52,.69),vec3(.973,.968,.952),light);
   col+=vec3(.035,.03,.023)*dot(ray,sun);
   col=mix(col,vec3(.64,.75,.86)+.25*(grain-.5),core*.28);
   rgb+=tr*col*a;
   tr*=1.-a;
   if(tr<.003)break;
 }
 // Let the first strands enter from the edges and open the centre on exit.
 float roll=mix(max(arrive,.2)*reveal,1.,core);
 outputColor=vec4(rgb,1.-tr)*env*roll;
}`
export function createCloudPass(W, H, events, flight, center, seed = 23) {
  const canvas = document.createElement('canvas')
  const scale = Math.min(1, 930 / Math.max(W, H))
  canvas.width = Math.round(W * scale)
  canvas.height = Math.round(H * scale)
  canvas.style.display = 'none'
  if (!events.length || !flight.density) return { canvas, draw() {} }
  const gl = canvas.getContext('webgl2', {
    alpha: true,
    premultipliedAlpha: true,
    preserveDrawingBuffer: true,
    depth: false,
    antialias: false
  })
  if (!gl) throw Error('WebGL2 unavailable')
  const program = gl.createProgram()
  function compile(type, source) {
    const shader = gl.createShader(type)
    gl.shaderSource(shader, source)
    gl.compileShader(shader)
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader))
    gl.attachShader(program, shader)
    gl.deleteShader(shader)
  }
  compile(
    gl.VERTEX_SHADER,
    `#version 300 es
 void main(){gl_Position=vec4(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.,0.,1.);}`
  )
  compile(gl.FRAGMENT_SHADER, FS)
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program))
  gl.useProgram(program)
  const noise = new Uint8Array(64 ** 3)
  let state = Number(seed) >>> 0
  for (let i = 0; i < noise.length; i++) {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0
    noise[i] = state >>> 24
  }
  gl.bindTexture(gl.TEXTURE_3D, gl.createTexture())
  gl.texImage3D(gl.TEXTURE_3D, 0, gl.R8, 64, 64, 64, 0, gl.RED, gl.UNSIGNED_BYTE, noise)
  gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
  const loc = (name) => gl.getUniformLocation(program, name)
  const phase = loc('phase'),
    offset = loc('offset')
  gl.uniform2f(loc('res'), canvas.width, canvas.height)
  gl.uniform1f(loc('center'), center)
  gl.uniform1f(loc('wind'), flight.wind)
  gl.uniform1f(loc('density'), flight.density)
  gl.uniform1f(loc('cloudSize'), flight.size)
  const draw = (t) => {
    const pass = phaseAt(events, t, flight)
    canvas.style.display = pass ? '' : 'none'
    if (!pass) return
    gl.uniform1f(phase, pass.q)
    gl.uniform1f(offset, (pass.peak * 1.72) % 17)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
  }
  return { canvas, draw }
}
