/**
 * 插件转场（gl-transitions 兼容的着色器，方案见 方案/插件系统方案.md 第 4 节）。
 *
 * - 登记表：transitions.ts 的 transitionAssetById / allTransitionAssets 先查内置，再查这里；
 * - 渲染：单独一个 WebGL 上下文（不碰效果用的那个），按 GLSL ES 1.00 编译（和 gl-transitions 一样）。
 *   两路输入就是 paintTransition 已经画好的底板 a / b（两侧各自带着效果），
 *   画完的结果交回 paintTransition 照常收尾（两侧都有画面时补不透明、按覆盖范围裁）。
 *
 * 这个文件只 import 类型：transitions.ts 要 import 它，反过来就成环了。
 */

import type { MotionParamDef, MotionValues } from '../motionParams'
import type { TransitionAssetDef } from '../transitions'
import { previewLog } from '../previewLog'
import type { PluginEffectOwner } from './pluginEffects'
import { isPluginEffectId, pluginIdOfEffect } from './pluginIds'

/** 和 @kb/plugin-sdk 的 TransitionUniform 同形（引擎不依赖 SDK） */
export type PluginTransitionUniform = { name: string; glslType: string; value: number[]; param?: string }

type Entry = {
  def: TransitionAssetDef
  owner: PluginEffectOwner
  source: string
  uniforms: PluginTransitionUniform[]
  /** 程序缓存键（源码变了就换） */
  key: string
}

const entries = new Map<string, Entry>()

const VERT = `attribute vec2 aPos;
varying vec2 vUv;
void main() {
  vUv = aPos * 0.5 + 0.5;
  gl_Position = vec4(aPos, 0.0, 1.0);
}
`

/** 宿主提供的部分：progress、ratio、getFromColor、getToColor（uv 原点在左下角） */
export const PLUGIN_TRANSITION_PRELUDE = `precision highp float;
varying vec2 vUv;
uniform sampler2D uFrom;
uniform sampler2D uTo;
uniform float progress;
uniform float ratio;
vec4 getFromColor(vec2 uv) { return texture2D(uFrom, uv); }
vec4 getToColor(vec2 uv) { return texture2D(uTo, uv); }
`

export function pluginTransitionFragment(source: string): string {
  return `${PLUGIN_TRANSITION_PRELUDE}\n// ---- 插件代码 ----\n${source}\n// ---- 插件代码结束 ----\nvoid main() { gl_FragColor = transition(vUv); }\n`
}

function hashText(text: string): string {
  let hash = 0x811c9dc5
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i)
    hash = Math.imul(hash, 0x01000193) >>> 0
  }
  return hash.toString(16)
}

// ---------------------------------------------------------------------------
// 登记
// ---------------------------------------------------------------------------

export function registerPluginTransition(input: {
  owner: PluginEffectOwner
  def: TransitionAssetDef
  source: string
  uniforms: PluginTransitionUniform[]
}): { ok: boolean; message: string } {
  const id = input.def.id
  if (!isPluginEffectId(id) || pluginIdOfEffect(id) !== input.owner.pluginId) {
    return { ok: false, message: `插件转场的 id 必须是「${input.owner.pluginId}/转场id」，收到的是「${id}」` }
  }
  entries.set(id, { def: input.def, owner: { ...input.owner }, source: input.source, uniforms: input.uniforms, key: `${id}:${hashText(input.source)}` })
  return { ok: true, message: `已登记插件转场「${input.def.name}」` }
}

/** 撤掉一个插件（不传 = 全部）的转场 */
export function unregisterPluginTransitions(pluginId?: string): number {
  let count = 0
  for (const [id, entry] of [...entries]) {
    if (pluginId && entry.owner.pluginId !== pluginId) continue
    entries.delete(id)
    count += 1
  }
  return count
}

export function pluginTransitionDef(id: string): TransitionAssetDef | undefined {
  return entries.get(id)?.def
}

export function pluginTransitionAssets(): TransitionAssetDef[] {
  return [...entries.values()].map((entry) => entry.def)
}

export function pluginTransitionOwner(id: string): PluginEffectOwner | null {
  return entries.get(id)?.owner ?? null
}

// ---------------------------------------------------------------------------
// 渲染
// ---------------------------------------------------------------------------

type Program = { program: WebGLProgram; locations: Map<string, WebGLUniformLocation | null> }

type GlState = {
  canvas: HTMLCanvasElement
  gl: WebGLRenderingContext | WebGL2RenderingContext
  buffer: WebGLBuffer
  from: WebGLTexture
  to: WebGLTexture
  programs: Map<string, Program | null>
  lost: boolean
}

let state: GlState | null = null
let unavailable = ''

function compile(gl: WebGLRenderingContext, type: number, source: string): { shader: WebGLShader } | { error: string } {
  const shader = gl.createShader(type)
  if (!shader) return { error: '建不了着色器' }
  gl.shaderSource(shader, source)
  gl.compileShader(shader)
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const error = gl.getShaderInfoLog(shader) || '编译失败'
    gl.deleteShader(shader)
    return { error }
  }
  return { shader }
}

function link(gl: WebGLRenderingContext, fragment: string): { program: WebGLProgram } | { error: string } {
  const vs = compile(gl, gl.VERTEX_SHADER, VERT)
  if ('error' in vs) return vs
  const fs = compile(gl, gl.FRAGMENT_SHADER, fragment)
  if ('error' in fs) {
    gl.deleteShader(vs.shader)
    return fs
  }
  const program = gl.createProgram()
  if (!program) return { error: '建不了程序' }
  gl.attachShader(program, vs.shader)
  gl.attachShader(program, fs.shader)
  gl.bindAttribLocation(program, 0, 'aPos')
  gl.linkProgram(program)
  gl.deleteShader(vs.shader)
  gl.deleteShader(fs.shader)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    const error = gl.getProgramInfoLog(program) || '链接失败'
    gl.deleteProgram(program)
    return { error }
  }
  return { program }
}

function texture(gl: WebGLRenderingContext): WebGLTexture | null {
  const tex = gl.createTexture()
  if (!tex) return null
  gl.bindTexture(gl.TEXTURE_2D, tex)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
  return tex
}

function ensureGl(): GlState | null {
  if (state && !state.lost) return state
  if (unavailable) return null
  if (typeof document === 'undefined') {
    unavailable = '没有 DOM'
    return null
  }
  const canvas = document.createElement('canvas')
  canvas.width = 2
  canvas.height = 2
  const options: WebGLContextAttributes = { alpha: true, premultipliedAlpha: true, preserveDrawingBuffer: true, antialias: false, depth: false, stencil: false }
  const gl = (canvas.getContext('webgl2', options) ?? canvas.getContext('webgl', options)) as WebGLRenderingContext | WebGL2RenderingContext | null
  if (!gl) {
    unavailable = '这台电脑拿不到 WebGL'
    previewLog.warnOnce('plugin.transition.noGl', 'plugin', '插件转场拿不到 WebGL，退回叠化')
    return null
  }
  const buffer = gl.createBuffer()
  const from = texture(gl)
  const to = texture(gl)
  if (!buffer || !from || !to) {
    unavailable = '建不了 GL 资源'
    return null
  }
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW)
  const next: GlState = { canvas, gl, buffer, from, to, programs: new Map(), lost: false }
  canvas.addEventListener('webglcontextlost', (event) => {
    event.preventDefault()
    next.lost = true
    previewLog.log('plugin', 'warn', '插件转场的 GL 上下文丢了，下一帧重建')
  })
  state = next
  return next
}

/** 试编译一段转场着色器（加载插件时调，报错显示在插件管理器里）。拿不到 WebGL 时 unavailable=true */
export function checkPluginTransition(source: string): { ok: boolean; error?: string; unavailable?: boolean } {
  const gl = ensureGl()
  if (!gl) return { ok: false, unavailable: true, error: unavailable || '拿不到 WebGL' }
  const linked = link(gl.gl, pluginTransitionFragment(source))
  if ('error' in linked) return { ok: false, error: linked.error }
  gl.gl.deleteProgram(linked.program)
  return { ok: true }
}

function programFor(gl: GlState, entry: Entry): Program | null {
  if (gl.programs.has(entry.key)) return gl.programs.get(entry.key) ?? null
  const linked = link(gl.gl, pluginTransitionFragment(entry.source))
  if ('error' in linked) {
    previewLog.warnOnce(`plugin.transition.compile.${entry.key}`, 'plugin', '插件转场编译失败，退回叠化', { id: entry.def.id, error: linked.error })
    gl.programs.set(entry.key, null)
    return null
  }
  const program: Program = { program: linked.program, locations: new Map() }
  gl.programs.set(entry.key, program)
  return program
}

function loc(gl: WebGLRenderingContext, program: Program, name: string): WebGLUniformLocation | null {
  if (!program.locations.has(name)) program.locations.set(name, gl.getUniformLocation(program.program, name))
  return program.locations.get(name) ?? null
}

function hexToRgb(hex: unknown): [number, number, number] | null {
  if (typeof hex !== 'string') return null
  const hit = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex.trim())
  return hit ? [parseInt(hit[1], 16) / 255, parseInt(hit[2], 16) / 255, parseInt(hit[3], 16) / 255] : null
}

function uniformValue(uniform: PluginTransitionUniform, params: MotionValues | undefined): number[] {
  const raw = uniform.param ? params?.[uniform.param] : undefined
  if (raw === undefined || raw === null) return uniform.value
  if (uniform.glslType === 'bool') return [raw === true || raw === 1 ? 1 : 0]
  if (uniform.glslType === 'vec3' || uniform.glslType === 'vec4') {
    const rgb = hexToRgb(raw)
    return rgb ? (uniform.glslType === 'vec4' ? [...rgb, uniform.value[3] ?? 1] : rgb) : uniform.value
  }
  const n = typeof raw === 'number' ? raw : Number(raw)
  return Number.isFinite(n) ? [uniform.glslType === 'int' ? Math.round(n) : n] : uniform.value
}

function setUniform(gl: WebGLRenderingContext, location: WebGLUniformLocation, type: string, value: number[]): void {
  switch (type) {
    case 'float':
      gl.uniform1f(location, value[0] ?? 0)
      break
    case 'int':
    case 'bool':
      gl.uniform1i(location, Math.round(value[0] ?? 0))
      break
    case 'vec2':
      gl.uniform2f(location, value[0] ?? 0, value[1] ?? 0)
      break
    case 'vec3':
      gl.uniform3f(location, value[0] ?? 0, value[1] ?? 0, value[2] ?? 0)
      break
    case 'vec4':
      gl.uniform4f(location, value[0] ?? 0, value[1] ?? 0, value[2] ?? 0, value[3] ?? 0)
      break
    case 'ivec2':
      gl.uniform2i(location, Math.round(value[0] ?? 0), Math.round(value[1] ?? 0))
      break
    case 'ivec3':
      gl.uniform3i(location, Math.round(value[0] ?? 0), Math.round(value[1] ?? 0), Math.round(value[2] ?? 0))
      break
    case 'ivec4':
      gl.uniform4i(location, Math.round(value[0] ?? 0), Math.round(value[1] ?? 0), Math.round(value[2] ?? 0), Math.round(value[3] ?? 0))
      break
  }
}

/**
 * 画一帧插件转场到 dest（mix plate）上。画不了（不是插件转场 / 没 GL / 编译失败）返回 false，
 * 调用方退回叠化。progress 是线性的 0→1（gl-transitions 自己做缓动）。
 */
export function paintPluginTransition(
  dest: CanvasRenderingContext2D,
  a: HTMLCanvasElement,
  b: HTMLCanvasElement,
  width: number,
  height: number,
  id: string,
  progress: number,
  params: MotionValues | undefined
): boolean {
  const entry = entries.get(id)
  if (!entry) return false
  const gl = ensureGl()
  if (!gl) return false
  const program = programFor(gl, entry)
  if (!program) return false
  const ctx = gl.gl
  if (gl.canvas.width !== width || gl.canvas.height !== height) {
    gl.canvas.width = width
    gl.canvas.height = height
  }
  ctx.viewport(0, 0, width, height)
  ctx.useProgram(program.program)
  ctx.pixelStorei(ctx.UNPACK_FLIP_Y_WEBGL, true)
  ctx.pixelStorei(ctx.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true)
  ctx.activeTexture(ctx.TEXTURE0)
  ctx.bindTexture(ctx.TEXTURE_2D, gl.from)
  ctx.texImage2D(ctx.TEXTURE_2D, 0, ctx.RGBA, ctx.RGBA, ctx.UNSIGNED_BYTE, a)
  ctx.activeTexture(ctx.TEXTURE1)
  ctx.bindTexture(ctx.TEXTURE_2D, gl.to)
  ctx.texImage2D(ctx.TEXTURE_2D, 0, ctx.RGBA, ctx.RGBA, ctx.UNSIGNED_BYTE, b)
  const fromLoc = loc(ctx, program, 'uFrom')
  const toLoc = loc(ctx, program, 'uTo')
  if (fromLoc) ctx.uniform1i(fromLoc, 0)
  if (toLoc) ctx.uniform1i(toLoc, 1)
  const progressLoc = loc(ctx, program, 'progress')
  const ratioLoc = loc(ctx, program, 'ratio')
  if (progressLoc) ctx.uniform1f(progressLoc, Math.min(1, Math.max(0, progress)))
  if (ratioLoc) ctx.uniform1f(ratioLoc, width / Math.max(1, height))
  for (const uniform of entry.uniforms) {
    const location = loc(ctx, program, uniform.name)
    if (location) setUniform(ctx, location, uniform.glslType, uniformValue(uniform, params))
  }
  ctx.bindBuffer(ctx.ARRAY_BUFFER, gl.buffer)
  ctx.enableVertexAttribArray(0)
  ctx.vertexAttribPointer(0, 2, ctx.FLOAT, false, 0, 0)
  ctx.disable(ctx.BLEND)
  ctx.clearColor(0, 0, 0, 0)
  ctx.clear(ctx.COLOR_BUFFER_BIT)
  ctx.drawArrays(ctx.TRIANGLE_STRIP, 0, 4)
  dest.save()
  dest.setTransform(1, 0, 0, 1, 0, 0)
  dest.globalAlpha = 1
  dest.globalCompositeOperation = 'source-over'
  dest.filter = 'none'
  dest.drawImage(gl.canvas, 0, 0, width, height)
  dest.restore()
  return true
}

/** 插件转场参数 → 面板参数（transitions.ts 的 TransitionAssetDef.params） */
export function pluginTransitionParams(
  params: Array<
    | { key: string; label: string; type: 'range'; default: number; min: number; max: number; step?: number }
    | { key: string; label: string; type: 'toggle'; default: boolean }
    | { key: string; label: string; type: 'color'; default: string }
  >
): MotionParamDef[] {
  return params.map((param): MotionParamDef => {
    if (param.type === 'range') {
      return { key: param.key, label: param.label, type: 'range', group: 'look', min: param.min, max: param.max, step: param.step ?? 0.01, default: param.default }
    }
    if (param.type === 'toggle') return { key: param.key, label: param.label, type: 'toggle', group: 'look', default: param.default }
    return { key: param.key, label: param.label, type: 'color', group: 'look', default: param.default }
  })
}
