export type MotionParamValue = number | string | boolean
export type MotionValues = Record<string, MotionParamValue>

export type MotionParamType = 'range' | 'color' | 'text' | 'toggle' | 'select' | 'image'

export type MotionParamGroup =
  | 'transform'
  | 'anim'
  | 'look'
  | 'text'
  | 'image'
  | 'top'
  | 'box'
  | 'tone'
  | 'hue'
  | 'curve'
  | 'skin'
  | 'shape'
  | 'makeup'
  /** 排版 / 分屏装饰里的「元件」和图片格：每个元件一节（section），显示 / 位置 / 大小 / 旋转 / 颜色（见 layoutMods.ts） */
  | 'mods'

export type MotionParamDef = {
  key: string
  label: string
  type: MotionParamType
  group: MotionParamGroup
  /**
   * 组里再分一节（属性面板按它出小标题、可折叠）：「元件」组里每个元件一节，节名 = 元件名。
   * 同一节的参数要挨着排。
   */
  section?: string
  /** 滑杆下限（**常用区间**，不是取值下限，见 `paramNumberBounds`） */
  min?: number
  /** 滑杆上限（同上） */
  max?: number
  step?: number
  /** 手动输入能到的下限。不写就按 `paramNumberBounds` 的规则从 min/max 推 */
  hardMin?: number
  /** 手动输入能到的上限。不写就按 `paramNumberBounds` 的规则从 min/max 推 */
  hardMax?: number
  unit?: string
  default: MotionParamValue
  options?: Array<{ value: string; label: string }>
  omitDefault?: boolean
  /**
   * image 参数默认是**素材位**：画面从时间线上来 —— 和这段包装时间重叠的图片 / 视频片段，
   * 按轨道从下到上依次填进空着的素材位（规则见 composition-graph 的 `materialClipsFor`）。
   * false = 普通图片资源（比如笔刷纹理），还在属性面板里从素材库选。
   */
  material?: boolean
  /**
   * 内部数据，不是给人调的：预览里框选 / 画出来的、「开始跟踪」算出来的（跟踪数据、智能遮罩、笔迹）。
   * 属性面板不显示，也不算「画面上的文字」（字幕审校之类的工具会把 text 参数当成上屏文案）。
   */
  hidden?: boolean
  /**
   * 只在这些条件**都满足**时才起作用：属性面板 / AI 看到的参数表据此显示或收起（存的值照常保存、照常渲染）。
   * `is` = 取值在其中，`not` = 取值不在其中。比如标题字号 `[{ key: 'showTitle', is: [true] }]`。
   *
   * 2026-11-28 参数体检：分屏的标题参数在「显示标题」关着时一直摆在面板上、拧了没反应，
   * 标题间距只在标题放在格子外时才有用 —— 用户看到的就是「很多参数调了没用」。见 `paramApplies`。
   */
  when?: MotionParamCond[]
  /**
   * 「或者」：这里面**任意一条**满足就起作用（和 when 同时写时两边都要过）。
   * 比如笔画粗细在毛笔字体、或者打开拖笔时都有用：`[{ key: 'face', is: ['brush'] }, { key: 'tail', is: [true] }]`。
   */
  whenAny?: MotionParamCond[]
}
/**
 * 一条显示条件：`is` = 取值在其中，`not` = 取值不在其中，`has` = 文字里含有这段（多行才有用的行距写 `has: '\n'`）。
 */
export type MotionParamCond = { key: string; is?: MotionParamValue[]; not?: MotionParamValue[]; has?: string }

function condHolds(cond: MotionParamCond, values: MotionValues | undefined): boolean {
  if (!values || !(cond.key in values)) return true
  const value = values[cond.key]
  if (cond.is && !cond.is.some((item) => item === value)) return false
  if (cond.not && cond.not.some((item) => item === value)) return false
  if (cond.has !== undefined && !String(value ?? '').includes(cond.has)) return false
  return true
}

/**
 * 这个参数在当前取值下起不起作用（`MotionParamDef.when`）。values 要传**合并过默认值**的那份；
 * 条件里的参数在 values 里没有（老工程 / 不同版本）时按满足算，宁可多显示也不藏起来。
 */
export function paramApplies(spec: MotionParamDef, values: MotionValues | undefined): boolean {
  if (spec.when?.length && !spec.when.every((cond) => condHolds(cond, values))) return false
  if (spec.whenAny?.length && !spec.whenAny.some((cond) => condHolds(cond, values))) return false
  return true
}
/** 这个参数是不是素材位（见 `MotionParamDef.material`） */
export function isMaterialSlot(spec: MotionParamDef): boolean {
  return spec.type === 'image' && spec.material !== false
}

export type MotionParamHost = {
  id: string
  category: string
  keepFace?: boolean
  behind?: boolean
  transparent?: boolean
  animated?: boolean
  images?: number
  /** 见 `MotionAssetDef.ownParams`：资产自带参数清单时直接用它。 */
  ownParams?: MotionParamDef[]
}

export const MOTION_PARAM_GROUPS: Array<{ id: MotionParamGroup; label: string }> = [
  { id: 'transform', label: '位置' },
  { id: 'anim', label: '动画' },
  { id: 'look', label: '外观' },
  { id: 'text', label: '文案' },
  { id: 'image', label: '素材（来自轨道）' },
  /** 自制动效里每个带 id 的图层一节（显示 / 位移 / 缩放 / 旋转 / 不透明度 / 文字 / 颜色），见 motionDocElements.ts */
  { id: 'mods', label: '元件' }
]

export const FACE_PARAM_DEFAULT = { x: 0.5, y: 0.4, r: 0.27 }

function range(
  key: string,
  label: string,
  group: MotionParamGroup,
  min: number,
  max: number,
  step: number,
  fallback: number,
  unit?: string,
  omitDefault = false
): MotionParamDef {
  return { key, label, type: 'range', group, min, max, step, default: fallback, unit, omitDefault }
}

function text(key: string, label: string, fallback = ''): MotionParamDef {
  return { key, label, type: 'text', group: 'text', default: fallback }
}

function color(key: string, label: string, fallback = ''): MotionParamDef {
  return { key, label, type: 'color', group: 'look', default: fallback }
}

function image(key: string, label: string): MotionParamDef {
  return { key, label, type: 'image', group: 'image', default: '' }
}

function imageSlots(count: number): MotionParamDef[] {
  const labels = ['配图 1', '配图 2', '配图 3', '配图 4', '配图 5', '配图 6']
  return Array.from({ length: count }, (_, index) =>
    image(index === 0 ? 'img' : `img${index + 1}`, labels[index] ?? `配图 ${index + 1}`)
  )
}

/**
 * 所有动效共有的外层控制：由 `drawMotionAsset` 统一施加，不属于元件内部。
 *
 * 旋转是后加的（以前只有平移和缩放，用户反馈「属性里连旋转都没有」）：绕平移后的画面中心转，
 * 和缩放的中心是同一个点。手动输入放宽到 ±3600°，打关键帧可以转好几圈。默认 0，老工程不变。
 */
const PLACE_PARAMS: MotionParamDef[] = [
  range('intensity', '强度', 'transform', 0, 2, 0.01, 1),
  range('scale', '缩放', 'transform', 0.2, 2.5, 0.01, 1),
  range('x', '水平位移', 'transform', -0.5, 0.5, 0.005, 0),
  range('y', '垂直位移', 'transform', -0.5, 0.5, 0.005, 0),
  { ...range('rotate', '旋转', 'transform', -180, 180, 1, 0, '°'), hardMin: -3600, hardMax: 3600 }
]

const SPEED_PARAM = range('speed', '速度', 'anim', 0.15, 3, 0.05, 1)
const COLOR_PARAM = color('color', '主色')
const TEXT_SIZE_PARAM = range('textSize', '字号', 'text', 0.5, 2.2, 0.01, 1)
/**
 * 着色强度（背景类用）。
 *
 * 默认值必须大于 0。drawMotionAsset 里判定是否要做调色的条件是
 * `Boolean(color) && tint > 0` —— 默认 0 的话，用户选了主色画面一点不变，
 * 得再去把这根滑杆拉起来才有反应。
 */
const TINT_PARAM = range('tint', '着色', 'look', 0, 1, 0.01, 0.35)
const BRIGHT_PARAM = range('brightness', '亮度', 'look', -0.45, 0.45, 0.01, 0)

const TEXT_LABELS = ['主文案', '文案 2', '文案 3', '文案 4'] as const

/**
 * 带文案的分类。这些元件默认给文案槽、字号和主色；
 * 背景与光效装饰类不需要（它们没有文字）。
 */
const COPY_CATEGORIES = new Set<string>([
  'chart',
  'title',
  'lower',
  'chapter',
  'social',
  'info',
  'callout',
  'text',
  'pic'
])

function textSlots(count: number, labels: string[] = [...TEXT_LABELS]): MotionParamDef[] {
  return Array.from({ length: count }, (_, index) => text(`text${index === 0 ? '' : index + 1}`, labels[index] ?? `文案 ${index + 1}`))
}

/**
 * 没有自带参数清单（`ownParams`）的资产，按分类给一套通用控件。
 *
 * 原来这里还有一大套按内置动效 id 反查的硬编码表（文案槽位名、图表数据槽、光效外观……），
 * 已随内置动效一起删除。新资产要什么参数就用 `ownParams` 声明，不要再往这里加 id 表。
 */
function uniqueFor(def: MotionParamHost): MotionParamDef[] {
  if (def.category === 'bg') return [COLOR_PARAM, TINT_PARAM, BRIGHT_PARAM]
  const extra: MotionParamDef[] = []
  if (COPY_CATEGORIES.has(def.category)) extra.push(...textSlots(2), TEXT_SIZE_PARAM, COLOR_PARAM)
  if (def.images && def.images > 0) extra.push(...imageSlots(Math.min(6, def.images)))
  return extra
}

function uniqueParams(list: MotionParamDef[]): MotionParamDef[] {
  const seen = new Set<string>()
  const next: MotionParamDef[] = []
  for (const item of list) {
    if (seen.has(item.key)) continue
    seen.add(item.key)
    next.push(item)
  }
  return next
}

export function motionControls(def: MotionParamHost): MotionParamDef[] {
  /**
   * 自带参数清单的资产（自定义动效）直接用它自己声明的那份。
   *
   * 仍然拼上 `PLACE_PARAMS` 与速度：位置 / 缩放 / 强度 / 速度是所有动效共有的外层控制，
   * 由 `drawMotionAsset` 统一施加，不属于元件内部。
   */
  if (def.ownParams) {
    return uniqueParams([...PLACE_PARAMS, SPEED_PARAM, ...def.ownParams])
  }
  return uniqueParams([
    ...PLACE_PARAMS,
    ...(def.category === 'bg' && !def.transparent ? [] : def.animated === false ? [] : [SPEED_PARAM]),
    ...uniqueFor(def)
  ])
}

export function defaultMotionParams(def: MotionParamHost): MotionValues {
  return Object.fromEntries(
    motionControls(def).filter((item) => !item.omitDefault).map((item) => [item.key, item.default])
  )
}

export function mergeMotionParams(def: MotionParamHost, stored?: MotionValues | null): MotionValues {
  return { ...defaultMotionParams(def), ...(stored ?? {}) }
}

export function sameMotionValue(a: MotionParamValue, b: MotionParamValue): boolean {
  if (typeof a === 'number' && typeof b === 'number') return Math.abs(a - b) < 1e-6
  return a === b
}

export function compactMotionParams(def: MotionParamHost, values: MotionValues): MotionValues {
  const defaults = defaultMotionParams(def)
  const next: MotionValues = {}
  for (const [key, value] of Object.entries(values)) {
    if (key.startsWith('obj') && value!==undefined) {next[key]=value;continue}
    if (value === undefined || sameMotionValue(value, defaults[key] ?? (typeof value === 'string' ? '' : 0))) continue
    next[key] = value
  }
  return next
}

export function numParam(values: MotionValues | undefined, key: string, fallback: number): number {
  const value = values?.[key]
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback
}

export function strParam(values: MotionValues | undefined, key: string, fallback = ''): string {
  const value = values?.[key]
  return typeof value === 'string' ? value : fallback
}

export function boolParam(values: MotionValues | undefined, key: string, fallback: boolean): boolean {
  const value = values?.[key]
  return typeof value === 'boolean' ? value : fallback
}

export function faceFromParams(values?: MotionValues | null): { x: number; y: number; r: number } {
  return {
    x: numParam(values ?? undefined, 'faceX', FACE_PARAM_DEFAULT.x),
    y: numParam(values ?? undefined, 'faceY', FACE_PARAM_DEFAULT.y),
    r: numParam(values ?? undefined, 'faceR', FACE_PARAM_DEFAULT.r)
  }
}

export function motionProgress(raw: number, values: MotionValues): number {
  if (!boolParam(values, 'follow', true)) return Math.min(1, Math.max(0, numParam(values, 'pose', 0)))
  return Math.min(1, Math.max(0, raw * numParam(values, 'speed', 1) + numParam(values, 'offset', 0)))
}

export function motionFade(raw: number, values: MotionValues): number {
  const fadeIn = numParam(values, 'fadeIn', 0)
  const fadeOut = numParam(values, 'fadeOut', 0)
  let alpha = 1
  if (fadeIn > 0.0001) alpha *= Math.min(1, Math.max(0, raw / fadeIn))
  if (fadeOut > 0.0001) alpha *= Math.min(1, Math.max(0, (1 - raw) / fadeOut))
  return alpha
}

/**
 * 数值参数的两套边界 + 精度。
 *
 * `min/max` 是**滑杆区间**（为手感服务的常用范围），以前它同时充当取值上限 —— 于是
 * 「我就要 300% 缩放」「量程要 12345」只能去改代码。现在把两件事分开：
 * - **soft**：滑杆能拖到的范围，就是定义里的 min/max；
 * - **hard**：手动输入能到的范围。默认在 soft 之外留三倍余量。
 *
 * 唯一不放宽的是归一化参数（0..1 / -1..1）：不透明度、混合量、进度比例超出 1 的语义是
 * 未定义的，放宽只会让人调出一帧坏画面。角度按「允许多圈」处理。
 * 参数自己声明了 `hardMin/hardMax` 时一律以声明为准。
 *
 * `step` 缺省按 0.01 兜底 —— HTML `<input type="range">` 的默认 step 是 1，
 * 定义里漏写 step 的参数会直接退化成「只能整数」，这是「有些参数只能整数调节」的主因之一。
 */
export function paramNumberBounds(def: MotionParamDef): {
  softMin: number
  softMax: number
  hardMin: number
  hardMax: number
  step: number
  /** 手输 / 细调时保留几位小数 */
  decimals: number
} {
  const softMin = typeof def.min === 'number' ? def.min : 0
  const softMax = typeof def.max === 'number' ? def.max : 1
  const step = typeof def.step === 'number' && def.step > 0 ? def.step : 0.01
  const span = Math.max(step, softMax - softMin)
  const normalized = (softMin === 0 || softMin === -1) && softMax === 1
  const auto = normalized
    ? { hardMin: softMin, hardMax: softMax }
    : def.unit === '°'
      ? { hardMin: -3600, hardMax: 3600 }
      : {
        hardMin: softMin < 0 ? softMin - span * 3 : Math.min(0, softMin),
        hardMax: softMax + span * 3
      }
  const hardMin = typeof def.hardMin === 'number' ? def.hardMin : auto.hardMin
  const hardMax = typeof def.hardMax === 'number' ? def.hardMax : auto.hardMax
  // 比滑杆再精一档：滑杆按 step 走，手输/Alt 细调要能落在两格之间
  const decimals = Math.min(4, (String(step).split('.')[1] ?? '').length + 1)
  return {
    softMin,
    softMax,
    hardMin: Math.min(hardMin, softMin),
    hardMax: Math.max(hardMax, softMax),
    step,
    decimals
  }
}

/** 去掉小数末尾多余的 0（`1.50` → `1.5`，`2.00` → `2`） */
function trimDecimals(value: number, digits: number): string {
  const fixed = value.toFixed(Math.max(0, Math.min(6, digits)))
  return fixed.includes('.') ? fixed.replace(/\.?0+$/, '') : fixed
}

export function formatMotionValue(def: MotionParamDef, value: MotionParamValue): string {
  if (def.type === 'toggle') return value ? '开' : '关'
  if (def.type === 'text') return String(value)
  if (def.type === 'image') {
    const path = String(value || '')
    if (!path) return '占位图'
    const slash = Math.max(path.lastIndexOf('/'), path.lastIndexOf('\\'))
    return path.slice(slash + 1) || path
  }
  if (def.type === 'color') return String(value || '原色')
  if (def.type === 'select') {
    return def.options?.find((item) => item.value === value)?.label ?? String(value)
  }
  const n = typeof value === 'number' ? value : Number(value)
  if (!Number.isFinite(n)) return '—'
  const step = typeof def.step === 'number' && def.step > 0 ? def.step : 0.01
  if (def.unit === '°') return `${trimDecimals(n, n % 1 === 0 ? 0 : 1)}°`
  if (def.max !== undefined && def.max <= 2 && def.min !== undefined && def.min >= -1) {
    /**
     * 百分比的小数位跟着 step 走。
     * 原来一律 `Math.round(n * 100)`：step=0.005 的参数（水平/垂直位移）拖动好几格
     * 界面上的数字一点不变，看起来像「拖了没反应」。
     */
    const pct = step * 100
    return `${trimDecimals(n * 100, pct >= 1 ? 0 : pct >= 0.1 ? 1 : 2)}%`
  }
  // 小数位同样跟着 step，而不是固定两位：step=0.005 的参数固定两位会把第三位抹掉
  return trimDecimals(n, (String(step).split('.')[1] ?? '').length)
}
