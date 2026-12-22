import { screenVS, textVS, textFS, backFS, finishFS } from './mv18Shaders'
import { effectFont } from './effectFonts'
type V3 = [number, number, number]
export type Plane = {
  label: string
  x: number
  y: number
  w: number
  h: number
  color: string
  font: string
  z?: number
  spin?: number
  yaw?: number
  pitch?: number
  alpha?: number
  to?: string
  stroke?: number
  arc?: number
  curve?: number
  skew?: number
  bulge?: number
  wipe?: number
  chrome?: boolean
  orbit?: V3
  zoom?: number
  stretch?: boolean
}
export type Shot = {
  overlay?: (c: CanvasRenderingContext2D) => void
  n: number
  width: number
  height: number
  base: string
  hot: string
  cold: string
  t: number
  beat: number
  phase: number
  rot: number
  blur: number
  lens: number
  glow: number
  grain: number
  rgb: number
  vignette: number
  opacity: number
  planes: Plane[]
}
const color = (s: string): V3 => {
  const v = parseInt(s.slice(1), 16)
  return [((v >> 16) & 255) / 255, ((v >> 8) & 255) / 255, (v & 255) / 255]
}
function canvas() {
  return document.createElement('canvas')
}
let art: HTMLCanvasElement
export function artLayer(w: number, h: number) {
  art ??= canvas()
  if (art.width !== w || art.height !== h) {
    art.width = w
    art.height = h
  }
  const c = art.getContext('2d')!
  c.resetTransform()
  c.clearRect(0, 0, w, h)
  c.save()
  c.translate(w / 2, h / 2)
  c.scale(Math.min(w, h) / 1000, Math.min(w, h) / 1000)
  return c
}
export function shader(gl: WebGL2RenderingContext, v: string, f: string) {
  const p = gl.createProgram()!
  for (const [kind, src] of [
    [gl.VERTEX_SHADER, v],
    [gl.FRAGMENT_SHADER, f]
  ] as const) {
    const s = gl.createShader(kind)!
    gl.shaderSource(s, src)
    gl.compileShader(s)
    gl.attachShader(p, s)
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw Error(String(gl.getShaderInfoLog(s)))
    gl.deleteShader(s)
  }
  gl.linkProgram(p)
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw Error(String(gl.getProgramInfoLog(p)))
  const cache = new Map<string, WebGLUniformLocation | null>()
  return (fields: Record<string, number | number[]>) => {
    gl.useProgram(p)
    for (const [k, x] of Object.entries(fields)) {
      if (!cache.has(k)) cache.set(k, gl.getUniformLocation(p, k))
      const u = cache.get(k)!
      if (typeof x === 'number') {
        if (k === 'preset' || k === 'haze') gl.uniform1i(u, x)
        else gl.uniform1f(u, x)
      } else if (x.length === 2) gl.uniform2fv(u, x)
      else if (x.length === 3) gl.uniform3fv(u, x)
      else gl.uniform4fv(u, x)
    }
  }
}
function renderer() {
  const out = canvas(),
    gl = out.getContext('webgl2', { premultipliedAlpha: true, preserveDrawingBuffer: true, antialias: false })
  if (!gl) return null
  const background = shader(gl, screenVS, backFS),
    foreground = shader(gl, textVS, textFS),
    finish = shader(gl, screenVS, finishFS)
  const vao = gl.createVertexArray(),
    vbo = gl.createBuffer(),
    verts: number[] = []
  gl.bindVertexArray(vao)
  for (let i = 0; i < 40; i++)
    for (let j = 0; j < 8; j++) for (const k of [0, 1, 2, 2, 1, 3]) verts.push((i + (k & 1)) / 40, (j + (k >> 1)) / 8)
  gl.bindBuffer(gl.ARRAY_BUFFER, vbo)
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(verts), gl.STATIC_DRAW)
  gl.enableVertexAttribArray(0)
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)
  const fb = gl.createFramebuffer(),
    depth = gl.createRenderbuffer()
  const tex = (mip: boolean) => {
    const a = gl.createTexture()!
    gl.bindTexture(gl.TEXTURE_2D, a)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR)
    for (const d of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, d, gl.CLAMP_TO_EDGE)
    return a
  }
  const overlay = shader(
    gl,
    screenVS,
    `#version 300 es
precision highp float;
in vec2 uv;
uniform sampler2D img;
out vec4 frag;
void main(){frag=texture(img,vec2(uv.x,1.-uv.y));}`
  )
  const scene = tex(true),
    paper = tex(false)
  const raster = canvas(),
    r = raster.getContext('2d')!
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true)
  const atlas = new Map<string, { texture: WebGLTexture; aspect: number; bytes: number }>()
  let bytes = 0
  document.fonts?.addEventListener(
    'loadingdone',
    () => {
      for (const g of atlas.values()) gl.deleteTexture(g.texture)
      atlas.clear()
      bytes = 0
    },
    { once: true }
  )
  const glyph = (p: Plane) => {
    const key = [p.font, p.stroke, p.label].join('/')
    const found = atlas.get(key)
    if (found) {
      atlas.delete(key)
      atlas.set(key, found)
      return found
    }
    r.font = effectFont(p.font, 240)
    const m = r.measureText(p.label)
    const pad = (p.stroke ?? 0) * 120 + 6
    const w = Math.max(4, m.actualBoundingBoxLeft + m.actualBoundingBoxRight) + 2 * pad,
      h = Math.max(4, m.actualBoundingBoxAscent + m.actualBoundingBoxDescent) + 2 * pad
    const s = Math.min(1, 2048 / w)
    raster.width = Math.ceil(w * s)
    raster.height = Math.ceil(h * s)
    r.scale(s, s)
    r.font = effectFont(p.font, 240)
    r.fillStyle = r.strokeStyle = '#ffffff'
    r.lineJoin = 'round'
    r.lineWidth = (p.stroke ?? 0) * 240
    const x = m.actualBoundingBoxLeft + pad,
      y = m.actualBoundingBoxAscent + pad
    if (p.stroke) r.strokeText(p.label, x, y)
    r.fillText(p.label, x, y)
    const texture = tex(true)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, raster)
    gl.generateMipmap(gl.TEXTURE_2D)
    const entry = { texture, aspect: w / h, bytes: raster.width * raster.height * 5.34 }
    bytes += entry.bytes
    atlas.set(key, entry)
    while (bytes > 56e6 && atlas.size > 1) {
      const [id, g] = atlas.entries().next().value!
      gl.deleteTexture(g.texture)
      atlas.delete(id)
      bytes -= g.bytes
    }
    return entry
  }
  let width = 0,
    height = 0
  out.addEventListener('webglcontextlost', (e) => {
    e.preventDefault()
    driver = undefined
  })
  return (c: CanvasRenderingContext2D, f: Shot) => {
    const W = f.width,
      H = f.height,
      view = [W, H].map((n) => (1000 * n) / Math.min(W, H))
    if (gl.isContextLost()) return false
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb)
    if (W !== width || H !== height) {
      out.width = width = W
      out.height = height = H
      gl.bindTexture(gl.TEXTURE_2D, scene)
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, W, H, 0, gl.RGBA, gl.UNSIGNED_BYTE, null)
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, scene, 0)
      gl.bindRenderbuffer(gl.RENDERBUFFER, depth)
      gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, W, H)
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depth)
      if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) throw Error('MV framebuffer')
    }
    gl.viewport(0, 0, W, H)
    gl.bindVertexArray(null)
    gl.clear(gl.DEPTH_BUFFER_BIT)
    gl.bindTexture(gl.TEXTURE_2D, paper)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, art)
    const common = { res: [W, H], preset: f.n, t: f.t }
    background({
      ...common,
      base: color(f.base),
      hot: color(f.hot),
      cold: color(f.cold),
      rot: f.rot,
      beat: f.beat,
      phase: f.phase,
      opacity: f.opacity
    })
    gl.drawArrays(gl.TRIANGLES, 0, 3)
    gl.enable(gl.BLEND)
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
    if (f.n === 13 || f.n === 18) {
      gl.enable(gl.DEPTH_TEST)
      gl.depthFunc(gl.LEQUAL)
    }
    gl.bindVertexArray(vao)
    for (const p of f.planes) {
      if (!p.label.trim() || !p.w || !p.h || (p.alpha ?? 1) <= 0) continue
      const g = glyph(p),
        h = p.stretch ? p.h : Math.min(p.h, p.w / g.aspect),
        w = p.stretch ? p.w : h * g.aspect
      gl.bindTexture(gl.TEXTURE_2D, g.texture)
      foreground({
        view,
        extent: [w, h],
        center: [p.x, p.y, p.z ?? 0],
        turns: [p.pitch ?? 0, p.yaw ?? 0, p.spin ?? 0],
        orbit: p.orbit ?? [0, 0, 0],
        zoom: p.zoom ?? 1,
        curve: [p.curve ?? 0, p.arc ?? 0, p.skew ?? 0, p.bulge ?? 0],
        a: color(p.color),
        b: color(p.to ?? p.color),
        opts: [p.alpha ?? 1, p.chrome ? 1 : 0, p.wipe ?? 1.02, f.t]
      })
      gl.drawArrays(gl.TRIANGLES, 0, verts.length / 2)
    }
    gl.disable(gl.DEPTH_TEST)
    gl.bindVertexArray(null)
    if (f.overlay) {
      const top = artLayer(W, H)
      f.overlay(top)
      top.restore()
      gl.bindTexture(gl.TEXTURE_2D, paper)
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, art)
      overlay({})
      gl.drawArrays(gl.TRIANGLES, 0, 3)
    }
    gl.disable(gl.BLEND)
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    gl.bindTexture(gl.TEXTURE_2D, scene)
    gl.generateMipmap(gl.TEXTURE_2D)
    finish({ ...common, glow: f.glow, lens: f.lens, amount: f.rgb, phase: f.blur, grain: f.grain, density: f.vignette })
    gl.drawArrays(gl.TRIANGLES, 0, 3)
    c.drawImage(out, 0, 0)
    return true
  }
}
let driver: ReturnType<typeof renderer> | undefined
let warned = false
export function composite(c: CanvasRenderingContext2D, f: Shot) {
  try {
    if (driver === undefined) driver = renderer()
    if (driver?.(c, f)) return
  } catch (err) {
    driver = null
    console.error('MV18 WebGL2', err)
  }
  if (!warned) {
    warned = true
    console.warn('MV18 WebGL2 unavailable, using simplified 2D')
  }
  c.save()
  c.globalAlpha *= f.opacity
  c.fillStyle = f.base
  c.fillRect(0, 0, f.width, f.height)
  c.drawImage(art, 0, 0)
  c.restore()
  c.save()
  c.translate(f.width / 2, f.height / 2)
  const k = Math.min(f.width, f.height) / 1000
  c.scale(k, k)
  for (const p of f.planes) {
    c.save()
    c.translate(p.x, p.y)
    c.rotate(p.spin ?? 0)
    c.font = effectFont(p.font, p.h)
    c.fillStyle = p.color
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.globalAlpha *= p.alpha ?? 1
    if (p.wipe != null) {
      c.beginPath()
      c.rect(-p.w / 2, -p.h, p.w * p.wipe, 2 * p.h)
      c.clip()
    }
    c.fillText(p.label, 0, 0, p.w)
    c.restore()
  }
  f.overlay?.(c)
  c.restore()
}
