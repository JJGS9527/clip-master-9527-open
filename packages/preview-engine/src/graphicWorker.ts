import type { Graphic } from '@kb/project-schema'

// Only this fixed relay runs in the DOM. Never interpolate project values into HTML.
// The opaque sandbox owns the Blob URL. Its CSP is inherited by the dedicated worker.
export const graphicRelay = `<!doctype html>
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline' blob:; worker-src blob:; connect-src 'none'; object-src 'none'; base-uri 'none'">
<script>
addEventListener('message', e => {
  if (e.source !== parent || e.ports.length !== 1) return
  const port = e.ports[0]
  const fail = error => port.postMessage({error:String(error).slice(0,1000)})
  try {
    const url = URL.createObjectURL(new Blob([e.data], {type:'text/javascript'}))
    const worker = new Worker(url)
    URL.revokeObjectURL(url)
    worker.onerror = event => fail(event.message + ' @' + event.lineno)
    worker.onmessage = ({data}) => {
      if (data instanceof ImageBitmap) port.postMessage(data,[data])
      else fail(typeof data === 'string' ? data : '绘图线程返回的数据无效')
    }
    port.onmessage = ({data}) => {
      if (data === null) { worker.terminate(); port.close() }
      else worker.postMessage(data,data.input?[data.input.data.buffer]:[])
    }
  } catch (error) { fail(error) }
}, {once:true})
</script>`

declare const __KB_GRAPHICS_LIBS__: string

// The only dynamic source is compiled as part of a Worker script, never via eval in a privileged realm.
export function workerSource(spec: Graphic): string {
  const js = spec.mode !== 'glsl'
  const usesLibs = spec.mode === 'three' || /\b(?:THREE|Matter)\b/.test(spec.source)
  const libs = js && usesLibs && typeof __KB_GRAPHICS_LIBS__ !== 'undefined' ? __KB_GRAPHICS_LIBS__ : ''
  return libs + '\n"use strict";\n' + (js ? spec.source : '') + '\n;{\nconst mode=' + JSON.stringify(spec.mode) +
    ', fragment=' + JSON.stringify(js ? '' : spec.source) + ', controls=' + JSON.stringify(spec.controls) + '\n' + driver + '\n}'
}

const driver = `
const canvas = new OffscreenCanvas(1,1)
// Use CPU raster for 2D workers. GPU glyph blending can change several boundary
// pixels when a worker is recreated on a seek. WebGL and Three.js stay accelerated.
const ctx = mode === 'canvas2d' ? canvas.getContext('2d', { willReadFrequently: true }) : null
// A fullscreen fragment pass has no geometry edges or depth test. Do not
// allocate multisample colour and depth buffers for every 4K shader layer.
// Three's renderer draws premultiplied pixels. Custom shaders and raw
// WebGL draw straight RGBA. Let the browser premultiply those once when
// transferring the canvas, so RGB at zero opacity cannot tint other layers.
const gl = ctx ? null : canvas.getContext('webgl2', {
  alpha:true, antialias:mode!=='glsl', depth:mode!=='glsl', premultipliedAlpha:mode==='three'
})
if (!ctx && !gl) throw Error('当前设备无法创建 WebGL2 上下文')
let program, renderer, rendererSize, state, inputTexture, ready = false
function shader(type, source) {
  const sh = gl.createShader(type)
  gl.shaderSource(sh,source)
  gl.compileShader(sh)
  if (!gl.getShaderParameter(sh,gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(sh))
  return sh
}
function compile(vertex, pixel) {
  const p = gl.createProgram()
  for (const sh of [shader(gl.VERTEX_SHADER,vertex),shader(gl.FRAGMENT_SHADER,pixel)]) {
    gl.attachShader(p,sh)
    gl.deleteShader(sh)
  }
  gl.linkProgram(p)
  if (!gl.getProgramParameter(p,gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(p))
  return p
}
function drawShader({width,height,time,frame,progress,duration,fps,params,input}) {
  if (!program) program = compile('#version 300 es\\nvoid main(){vec2 q=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(q*2.-1.,0.,1.);}',fragment)
  gl.useProgram(program)
  const loc = k => gl.getUniformLocation(program,k)
  gl.uniform2f(loc('resolution'),width,height)
  if(input) {
    if(!inputTexture) inputTexture=gl.createTexture()
    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_2D,inputTexture)
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR)
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,input)
    gl.uniform1i(loc('sourceImage'),0)
  }
  for (const [k,v] of Object.entries({time,frame,progress,duration,fps})) gl.uniform1f(loc(k),v)
  for (const c of controls) {
    const l = loc(c.key), v = params[c.key]
    if (l === null) throw Error('着色器没有使用参数 '+c.key)
    if (c.type === 'color') gl.uniform3f(l,...[1,3,5].map(i=>parseInt(v.slice(i,i+2),16)/255))
    else if (c.type === 'toggle') gl.uniform1i(l,Number(v))
    else gl.uniform1f(l,v)
  }
  gl.drawArrays(gl.TRIANGLES,0,3)
}
onmessage = async ({data}) => {
  try {
    if (data.input && mode !== 'glsl') data.input = await createImageBitmap(data.input)
    const {width,height} = data
    // Setting a canvas dimension reallocates the drawing buffer, even when
    // the number did not change. Resize once on a real size change.
    if (renderer) {
      const size = renderer.getSize(rendererSize)
      if (size.x !== width || size.y !== height || canvas.width !== width || canvas.height !== height) {
        if (renderer.getPixelRatio() !== 1) renderer.setPixelRatio(1)
        renderer.setSize(width,height,false)
      }
      renderer.setRenderTarget(null)
    } else {
      if (canvas.width !== width) canvas.width=width
      if (canvas.height !== height) canvas.height=height
    }
    if (ctx) ctx.reset()
    if (gl) {
      if (gl.isContextLost()) throw Error('WebGL2 上下文丢失')
      gl.bindFramebuffer(gl.FRAMEBUFFER,null)
      gl.viewport(0,0,width,height)
      gl.clearColor(0,0,0,0)
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
    }
    if (mode === 'three' && !renderer) {
      renderer = new THREE.WebGLRenderer({canvas,context:gl,alpha:true,antialias:true})
      rendererSize = new THREE.Vector2()
      renderer.debug.onShaderError = (gl,p,v,f) => { throw Error(gl.getShaderInfoLog(v)+gl.getShaderInfoLog(f)+gl.getProgramInfoLog(p)) }
    }
    const env = {...data,canvas,ctx,gl,renderer,compile,THREE:self.THREE,Matter:self.Matter}
    if (mode === 'glsl') drawShader(env)
    else {
      if (!ready) {
        if (typeof setup === 'function') {
          state = setup(env)
          if (state && typeof state.then === 'function') throw Error('setup 必须同步完成')
        }
        ready = true
      }
      const result = draw({...env,state})
      if (result && typeof result.then === 'function') throw Error('draw 必须同步完成')
    }
    const error = gl && gl.getError()
    if (error) throw Error('WebGL 错误 '+error)
    if (gl && gl.isContextLost()) throw Error('WebGL2 上下文丢失')
    const image=canvas.transferToImageBitmap()
    postMessage(image,[image])
  } catch (err) { postMessage(String(err).slice(0,1000)) }
  finally { data.input?.close?.() }
}
`
