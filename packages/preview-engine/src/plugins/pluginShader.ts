/**
 * 把插件提供的着色器 / LUT 变成 GL 效果定义（GlEffectDef）。
 *
 * 插件只写片元着色器主体，不写任何 JS：
 * - 宿主在前面拼上公共头（FRAG_HEADER）和插件专用的前置声明（PLUGIN_SHADER_PRELUDE）；
 * - 参数按参数表自动绑成 uniform `u_<key>`（range → float，toggle → bool，color → vec3，select → int 选项序号）；
 * - 时间相关的 uTime / uDuration / uFrameSec 也由宿主设好。
 *
 * 色彩约定：输入输出都是 sRGB 编码、非预乘 alpha、0..1（和内置效果完全一样）。
 */

import { FRAG_HEADER, FULLSCREEN_VERT, uniformLoc, type GlProgram } from '../gl/glProgram'
import type { GlEffectContext, GlEffectDef } from '../gl/glEffects'
import type { MotionParamDef, MotionValues } from '../motionParams'

/** 插件着色器的前置声明（公共头里已有 uTex / uSize / uProgress；uCanvasSize / uBoxOrigin 由 GlStage 统一设） */
export const PLUGIN_SHADER_PRELUDE = `
/** 效果条内的秒数 */
uniform float uTime;
/** 效果条总长（秒） */
uniform float uDuration;
/** 一帧多少秒（1 / fps） */
uniform float uFrameSec;
/** 整块画布的像素尺寸（uSize 是这一层绘制框的尺寸） */
uniform vec2 uCanvasSize;
/** 这一层绘制框在画布里的左上角（像素） */
uniform vec2 uBoxOrigin;
`

/**
 * 插件着色器的完整源码。`#line 1` 让编译报错的行号对上插件自己的文件，开发者照着报错就能找到那一行。
 */
export function pluginFragmentSource(body: string): string {
  return `${FRAG_HEADER}\n${PLUGIN_SHADER_PRELUDE}\n#line 1\n${body}\n`
}

/** FNV-1a 32 位：给着色器缓存 key 用（源码一变 key 就变，热重载才拿得到新程序） */
export function hashText(text: string): string {
  let h = 0x811c9dc5
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  return (h >>> 0).toString(16).padStart(8, '0')
}

function hexRgb(value: unknown, fallback: unknown): [number, number, number] {
  const parse = (raw: unknown): [number, number, number] | null => {
    if (typeof raw !== 'string') return null
    const hex = raw.trim().replace('#', '')
    const full = hex.length === 3 ? hex.split('').map((ch) => ch + ch).join('') : hex
    if (!/^[0-9a-fA-F]{6}$/.test(full)) return null
    const n = Number.parseInt(full, 16)
    return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]
  }
  return parse(value) ?? parse(fallback) ?? [1, 1, 1]
}

function numberOf(value: unknown, fallback: unknown): number {
  const n = typeof value === 'number' ? value : typeof value === 'string' && value.trim() ? Number(value) : Number.NaN
  if (Number.isFinite(n)) return n
  const f = typeof fallback === 'number' ? fallback : Number(fallback)
  return Number.isFinite(f) ? f : 0
}

function boolOf(value: unknown, fallback: unknown): boolean {
  if (typeof value === 'boolean') return value
  if (value === 'true' || value === 1) return true
  if (value === 'false' || value === 0) return false
  return fallback === true
}

/** 按参数表把当前值绑成 uniform。着色器里没声明的 uniform 直接跳过（uniformLoc 返回 null） */
export function bindPluginParams(
  gl: WebGL2RenderingContext,
  program: GlProgram,
  params: readonly MotionParamDef[],
  values: MotionValues
): void {
  for (const param of params) {
    const loc = uniformLoc(gl, program, `u_${param.key}`)
    if (!loc) continue
    const value = values[param.key]
    switch (param.type) {
      case 'range':
        gl.uniform1f(loc, numberOf(value, param.default))
        break
      case 'toggle':
        gl.uniform1i(loc, boolOf(value, param.default) ? 1 : 0)
        break
      case 'color': {
        const [r, g, b] = hexRgb(value, param.default)
        gl.uniform3f(loc, r, g, b)
        break
      }
      case 'select': {
        const options = param.options ?? []
        const picked = String(value ?? param.default ?? '')
        gl.uniform1i(loc, Math.max(0, options.findIndex((option) => option.value === picked)))
        break
      }
      default:
        break
    }
  }
}

function bindTiming(gl: WebGL2RenderingContext, program: GlProgram, ctx: GlEffectContext): void {
  const time = uniformLoc(gl, program, 'uTime')
  if (time) gl.uniform1f(time, ctx.time)
  const duration = uniformLoc(gl, program, 'uDuration')
  if (duration) gl.uniform1f(duration, ctx.duration ?? 0)
  const frameSec = uniformLoc(gl, program, 'uFrameSec')
  if (frameSec) gl.uniform1f(frameSec, ctx.frameSec ?? 0)
}

/** 插件着色器效果 → GlEffectDef */
export function buildPluginShaderEffect(input: { id: string; source: string; params: readonly MotionParamDef[] }): GlEffectDef {
  const frag = pluginFragmentSource(input.source)
  return {
    frag,
    programKey: `${input.id}#${hashText(frag)}`,
    bind: (gl, program, values, ctx) => {
      bindPluginParams(gl, program, input.params, values)
      bindTiming(gl, program, ctx)
    }
  }
}

// ---------------------------------------------------------------------------
// LUT（.cube 3D LUT，解析在 @kb/plugin-sdk 的 parseCubeLut）
// ---------------------------------------------------------------------------

export type PluginLutData = {
  size: number
  /** size³ × 3，RGB 交错，红最快 */
  data: Float32Array
  domainMin: [number, number, number]
  domainMax: [number, number, number]
}

/** LUT 用的纹理单元：0 是输入、1 是多 pass 的 uOrig、2–4 是人脸遮罩（glFace.ts） */
const LUT_TEXTURE_UNIT = 5

const LUT_BODY = `
uniform highp sampler3D uLut;
uniform float uLutSize;
uniform vec3 uLutMin;
uniform vec3 uLutMax;
uniform float u_amount;

void main() {
  vec4 src = texture(uTex, vUv);
  vec3 n = clamp((src.rgb - uLutMin) / max(uLutMax - uLutMin, vec3(1.0e-6)), 0.0, 1.0);
  // 采样点落在格子中心：0 → 第一格中心，1 → 最后一格中心
  vec3 coord = n * ((uLutSize - 1.0) / uLutSize) + 0.5 / uLutSize;
  vec3 graded = clamp(texture(uLut, coord).rgb, 0.0, 1.0);
  fragColor = vec4(mix(src.rgb, graded, clamp(u_amount, 0.0, 1.0)), src.a);
}
`

/**
 * 每个 GL 上下文各自一份 LUT 纹理（预览、导出、复合片段的子引擎各有自己的上下文）。
 * 上下文丢失后 GlStage 会建新上下文，新的 gl 对象在 WeakMap 里没有记录，自然就重建。
 */
const lutTextures = new WeakMap<WebGL2RenderingContext, Map<string, WebGLTexture>>()

function lutTexture(gl: WebGL2RenderingContext, key: string, lut: PluginLutData): WebGLTexture | null {
  let perGl = lutTextures.get(gl)
  if (!perGl) {
    perGl = new Map()
    lutTextures.set(gl, perGl)
  }
  const hit = perGl.get(key)
  if (hit) return hit
  const texture = gl.createTexture()
  if (!texture) return null
  gl.activeTexture(gl.TEXTURE0 + LUT_TEXTURE_UNIT)
  gl.bindTexture(gl.TEXTURE_3D, texture)
  // texImage3D 传数组时这两个 unpack 参数必须是 false，否则 INVALID_OPERATION
  const flip = gl.getParameter(gl.UNPACK_FLIP_Y_WEBGL) as boolean
  const premul = gl.getParameter(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL) as boolean
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false)
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false)
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4)
  // RGB16F 在 WebGL2 里可以线性过滤，数据直接传 FLOAT
  gl.texImage3D(gl.TEXTURE_3D, 0, gl.RGB16F, lut.size, lut.size, lut.size, 0, gl.RGB, gl.FLOAT, lut.data)
  gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_WRAP_R, gl.CLAMP_TO_EDGE)
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, flip)
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, premul)
  gl.activeTexture(gl.TEXTURE0)
  perGl.set(key, texture)
  return texture
}

/** LUT 效果的参数表：只有一个强度 */
export const LUT_PARAMS: MotionParamDef[] = [
  { key: 'amount', label: '强度', type: 'range', group: 'look', min: 0, max: 1, step: 0.01, default: 1 }
]

/** .cube LUT → GlEffectDef（参数只有 amount） */
export function buildLutEffect(input: { id: string; lut: PluginLutData; contentKey: string }): GlEffectDef {
  const frag = pluginFragmentSource(LUT_BODY)
  const key = `${input.id}#${input.contentKey}`
  return {
    frag,
    programKey: `__plugin-lut#${hashText(frag)}`,
    bind: (gl, program, values) => {
      const texture = lutTexture(gl, key, input.lut)
      const loc = uniformLoc(gl, program, 'uLut')
      if (texture && loc) {
        gl.activeTexture(gl.TEXTURE0 + LUT_TEXTURE_UNIT)
        gl.bindTexture(gl.TEXTURE_3D, texture)
        gl.uniform1i(loc, LUT_TEXTURE_UNIT)
        gl.activeTexture(gl.TEXTURE0)
      }
      const size = uniformLoc(gl, program, 'uLutSize')
      if (size) gl.uniform1f(size, input.lut.size)
      const min = uniformLoc(gl, program, 'uLutMin')
      if (min) gl.uniform3f(min, ...input.lut.domainMin)
      const max = uniformLoc(gl, program, 'uLutMax')
      if (max) gl.uniform3f(max, ...input.lut.domainMax)
      bindPluginParams(gl, program, LUT_PARAMS, values)
    }
  }
}

// ---------------------------------------------------------------------------
// 编译检查（开发者模式 / 安装后加载时跑一次，把报错显示给开发者）
// ---------------------------------------------------------------------------

let checkGl: WebGL2RenderingContext | null = null

function checkContext(): WebGL2RenderingContext | null {
  if (checkGl && !checkGl.isContextLost()) return checkGl
  checkGl = null
  try {
    const canvas = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(1, 1) : document.createElement('canvas')
    checkGl = (canvas.getContext('webgl2') as WebGL2RenderingContext | null) ?? null
  } catch {
    checkGl = null
  }
  return checkGl
}

export type ShaderCheckResult = { ok: true } | { ok: false; error: string; unavailable?: boolean }

/**
 * 在一个单独的小上下文里编译、链接一遍（不影响预览用的上下文）。
 * 失败时返回驱动给的编译日志：行号对得上插件源码（见 pluginFragmentSource 的 #line）。
 */
export function checkPluginFragment(fullSource: string): ShaderCheckResult {
  const gl = checkContext()
  if (!gl) return { ok: false, error: '这台电脑拿不到 WebGL2，插件效果没法运行（画面会原样通过）', unavailable: true }
  const vs = gl.createShader(gl.VERTEX_SHADER)
  const fs = gl.createShader(gl.FRAGMENT_SHADER)
  const program = gl.createProgram()
  if (!vs || !fs || !program) return { ok: false, error: '创建着色器对象失败', unavailable: true }
  try {
    gl.shaderSource(vs, FULLSCREEN_VERT)
    gl.compileShader(vs)
    gl.shaderSource(fs, fullSource)
    gl.compileShader(fs)
    if (!gl.getShaderParameter(fs, gl.COMPILE_STATUS)) {
      return { ok: false, error: (gl.getShaderInfoLog(fs) ?? '编译失败（驱动没有给出日志）').trim() }
    }
    gl.attachShader(program, vs)
    gl.attachShader(program, fs)
    gl.bindAttribLocation(program, 0, 'aPos')
    gl.linkProgram(program)
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      return { ok: false, error: (gl.getProgramInfoLog(program) ?? '链接失败（驱动没有给出日志）').trim() }
    }
    return { ok: true }
  } finally {
    gl.deleteProgram(program)
    gl.deleteShader(vs)
    gl.deleteShader(fs)
  }
}
