/**
 * 着色器转场（兼容 gl-transitions 的写法，https://gl-transitions.com）的静态解析。
 *
 * 开发者只写一个函数：
 *   vec4 transition(vec2 uv) { return mix(getFromColor(uv), getToColor(uv), progress); }
 * 宿主提供 progress（0→1）、ratio（宽 / 高）、getFromColor(uv)、getToColor(uv)，uv 原点在左下角。
 * 写成 GLSL ES 1.00（和 gl-transitions 一样，不写 #version，用 texture2D 的写法也不需要：取色只走 getFromColor / getToColor）。
 *
 * 参数照 gl-transitions 的约定写在 uniform 后面的注释里：
 *   uniform float amplitude; // = 30.0
 *   uniform bool reverse;    // = false
 *   uniform vec3 color;      // = vec3(0.0, 0.0, 0.0)
 * float / int / bool 和名字里带 color / colour 的 vec3 / vec4 会出现在属性面板里；
 * 其它 vec2 / vec3 / vec4 / ivec2 固定用注释里的默认值。
 */

const IDENT_RE = /^[A-Za-z_][A-Za-z0-9_]{0,31}$/
const HOST_NAMES = new Set(['progress', 'ratio', 'getFromColor', 'getToColor', 'from', 'to', 'uFrom', 'uTo'])
const TYPE_SIZE: Record<string, number> = { float: 1, int: 1, bool: 1, vec2: 2, vec3: 3, vec4: 4, ivec2: 2, ivec3: 3, ivec4: 4 }

export type TransitionShaderParam =
  | { key: string; label: string; type: 'range'; default: number; min: number; max: number; step?: number }
  | { key: string; label: string; type: 'toggle'; default: boolean }
  | { key: string; label: string; type: 'color'; default: string }

export type TransitionUniform = {
  name: string
  glslType: string
  /** 默认值（展开成数字；bool 是 0 / 1） */
  value: number[]
  /** 对应的面板参数 key（没出现在面板里的是 undefined） */
  param?: string
}

export type TransitionShaderInfo = {
  ok: boolean
  errors: string[]
  warnings: string[]
  uniforms: TransitionUniform[]
  params: TransitionShaderParam[]
}

function parseNumbers(text: string, glslType: string): number[] | null {
  const raw = text.trim().replace(/;$/, '')
  if (glslType === 'bool') {
    if (raw === 'true') return [1]
    if (raw === 'false') return [0]
    return null
  }
  const size = TYPE_SIZE[glslType] ?? 0
  if (size === 1) {
    const n = Number(raw)
    return Number.isFinite(n) ? [n] : null
  }
  const call = /^[a-z0-9]+\s*\(([^)]*)\)$/i.exec(raw)
  if (!call) return null
  const parts = call[1].split(',').map((item) => Number(item.trim()))
  if (parts.some((item) => !Number.isFinite(item))) return null
  if (parts.length === 1) return Array.from({ length: size }, () => parts[0])
  return parts.length === size ? parts : null
}

function hexOf(values: number[]): string {
  const to = (value: number): string =>
    Math.round(Math.min(1, Math.max(0, value)) * 255)
      .toString(16)
      .padStart(2, '0')
  return `#${to(values[0] ?? 0)}${to(values[1] ?? 0)}${to(values[2] ?? 0)}`
}

/** 参数名 → 面板上显示的名字：snake / camel 拆成空格 */
function labelOf(name: string): string {
  return name
    .replace(/_/g, ' ')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .trim()
    .slice(0, 24)
}

/** 解析一份 gl-transitions 风格的转场着色器：查宿主保留名、找 transition 函数、把 uniform 注释解析成参数 */
export function parseTransitionShader(source: string): TransitionShaderInfo {
  const errors: string[] = []
  const warnings: string[] = []
  const uniforms: TransitionUniform[] = []
  const params: TransitionShaderParam[] = []
  const text = String(source ?? '')
  const code = text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '')

  if (/^\s*#version\b/m.test(code)) errors.push('不要写 #version：宿主按 GLSL ES 1.00 编译（和 gl-transitions 一样）')
  if (/\bvoid\s+main\s*\(/.test(code)) errors.push('不要写 main()：只写 vec4 transition(vec2 uv)')
  if (!/\bvec4\s+transition\s*\(\s*vec2\s+\w+\s*\)/.test(code)) errors.push('缺少 vec4 transition(vec2 uv) 函数')
  if (/\bgl_FragColor\b/.test(code)) warnings.push('不用给 gl_FragColor 赋值：宿主会把 transition(uv) 的返回值写出去')

  const seen = new Set<string>()
  // 逐行找 uniform（注释要留着读默认值）
  for (const line of text.split(/\r?\n/)) {
    const match = /^\s*uniform\s+(?:(?:lowp|mediump|highp)\s+)?(\w+)\s+(\w+)\s*;\s*(?:\/\/\s*=\s*(.+?))?\s*$/.exec(line)
    if (!match) {
      if (/^\s*uniform\b/.test(line)) warnings.push(`看不懂这一行 uniform（一行只写一个，默认值写成 // = 值）：${line.trim().slice(0, 80)}`)
      continue
    }
    const [, glslType, name, defaultText] = match
    if (HOST_NAMES.has(name)) {
      errors.push(`uniform ${name} 由宿主提供，不要再声明`)
      continue
    }
    if (!IDENT_RE.test(name)) {
      errors.push(`uniform 名字「${name}」太长或不合法`)
      continue
    }
    if (seen.has(name)) {
      errors.push(`uniform ${name} 声明了两次`)
      continue
    }
    seen.add(name)
    if (glslType.startsWith('sampler')) {
      errors.push(`uniform ${name}：转场暂不支持贴图参数（${glslType}）`)
      continue
    }
    if (!(glslType in TYPE_SIZE)) {
      errors.push(`uniform ${name}：不支持的类型 ${glslType}`)
      continue
    }
    const fallback = Array.from({ length: TYPE_SIZE[glslType] }, () => 0)
    const value = defaultText ? parseNumbers(defaultText, glslType) : null
    if (defaultText && !value) warnings.push(`uniform ${name}：默认值「${defaultText.trim()}」看不懂，按 0 处理`)
    if (!defaultText) warnings.push(`uniform ${name}：没写默认值（// = 值），按 0 处理`)
    const uniform: TransitionUniform = { name, glslType, value: value ?? fallback }
    const label = labelOf(name)
    if (glslType === 'float' || glslType === 'int') {
      const v = uniform.value[0]
      const isInt = glslType === 'int'
      // gl-transitions 只给默认值：按默认值估一个够用的范围（用户在属性面板里还能直接输入数字）
      const span = Math.abs(v) <= 1 && !isInt ? 1 : Math.max(1, Math.abs(v) * 2)
      const min = v < 0 ? -span : 0
      params.push({ key: name, label, type: 'range', default: v, min, max: span, ...(isInt ? { step: 1 } : {}) })
      uniform.param = name
    } else if (glslType === 'bool') {
      params.push({ key: name, label, type: 'toggle', default: uniform.value[0] !== 0 })
      uniform.param = name
    } else if ((glslType === 'vec3' || glslType === 'vec4') && /colou?r/i.test(name)) {
      params.push({ key: name, label, type: 'color', default: hexOf(uniform.value) })
      uniform.param = name
    }
    uniforms.push(uniform)
  }
  if (params.length > 32) errors.push('参数太多（最多 32 个）')
  return { ok: errors.length === 0, errors, warnings, uniforms, params }
}
