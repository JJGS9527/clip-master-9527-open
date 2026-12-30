import type { AiMattingEffectId } from '../../../../packages/project-schema/src/matting'
export { AI_MATTING_EFFECT_IDS, type AiMattingEffectId, isMattingEffectId } from '../../../../packages/project-schema/src/matting'

export type MattingProgress = {
  phase: 'extract' | 'infer' | 'encode' | 'done' | 'error'
  percent: number
  message: string
  /** 请求带了 jobId 就原样带回来（几个界面同时听进度时认是不是自己的） */
  jobId?: string
}

/** 自定义抠像的交互提示（都使用归一化坐标，0~1）。 */
export type MattingStroke = {
  /** 一笔的采样点（归一化） */
  points: Array<[number, number]>
}

export type MattingHints = {
  /** 前景笔（保留区域） */
  fg?: MattingStroke[]
  /** 背景笔（擦除区域） */
  bg?: MattingStroke[]
  /** 矩形框选：只保留框内（自动框选） */
  box?: { x: number; y: number; w: number; h: number } | null
  /** 笔刷半径（相对画面短边，0~1） */
  brush?: number
}

/** AI 自动剪辑才使用，手工添加的模型效果仍按效果条本身处理。 */
export const AI_MATTING_METHODS = ['custom', 'algorithm', 'modnet', 'birefnet'] as const
export type AiMattingMethod = (typeof AI_MATTING_METHODS)[number]
export type CustomMattingQuality = 'adaptive' | 'precise'
export const normalizeMattingMethod = (method: unknown): AiMattingMethod =>
  method === 'algorithm' || method === 'modnet' || method === 'birefnet' ? method : 'custom'
export const normalizeMattingQuality = (mode: unknown): CustomMattingQuality =>
  mode === 'precise' ? 'precise' : 'adaptive'

/** 纯 CPU 分割。色差等阈值均为 0 至 1 范围，旧工程省略时取稳定默认值。 */
export type AlgorithmMatting = {
  mode: 'auto' | 'portrait' | 'color' | 'grabcut' | 'mog2' | 'knn'
  keyColor: string
  tolerance: number
  softness: number
  despill: number
  stability: number
}

export function normalizeAlgorithm(value?: unknown): AlgorithmMatting {
  const obj = (value && typeof value === 'object' ? value : {}) as Record<string, unknown>
  const n = (key: string, fallback: number) => {
    const v = obj[key]
    return (typeof v === 'number' || (typeof v === 'string' && v.trim())) && Number.isFinite(Number(v))
      ? Math.min(1, Math.max(0, Number(v))) : fallback
  }
  return {
    mode: obj.mode === 'color' || obj.mode === 'portrait' || obj.mode === 'grabcut' ||
      obj.mode === 'mog2' || obj.mode === 'knn' ? obj.mode : 'auto',
    keyColor: typeof obj.keyColor === 'string' && /^#[\da-f]{6}$/i.test(obj.keyColor) ? obj.keyColor.toLowerCase() : '#00ff00',
    tolerance: n('tolerance', 0.18), softness: n('softness', 0.12),
    despill: n('despill', 0.65), stability: n('stability', 0.5)
  }
}

/** 参数面板中的边距是相对原图的裁切范围，四边为零时仍可自动识别主体。 */
export function algorithmParams(effectId: string, params?: Record<string, unknown>): { algorithm?: AlgorithmMatting; hints?: MattingHints } {
  if (effectId !== 'fx-algorithm-matte') return {}
  const edge = (k: string) => Math.max(0, Math.min(0.98, Number(params?.[k]) || 0))
  const x = edge('insetLeft'), y = edge('insetTop'), w = 1 - x - edge('insetRight'), h = 1 - y - edge('insetBottom')
  return {
    algorithm: normalizeAlgorithm(params),
    ...(x > 0 || y > 0 || w < 1 || h < 1 ? { hints: { box: { x, y, w, h } } } : {})
  }
}

export function matteSignature(method: string, quality: string, options?: Partial<AlgorithmMatting>): string {
  if (method === 'algorithm') return 'ai:algorithm:' + JSON.stringify(normalizeAlgorithm(options))
  return method === 'custom' ? 'ai:custom:' + quality : 'ai:' + method
}

export type MattingApplyRequest = {
  algorithm?: Partial<AlgorithmMatting>
  /** 物体不使用口播头肩先验。 */
  algorithmTarget?: 'person' | 'object'
  /** 底层默认自定义抠像。手动模型效果、明确指定的 3D 节点通过 explicitModel 锁定模型。 */
  explicitModel?: boolean
  aiMethod?: AiMattingMethod
  customQuality?: CustomMattingQuality
  /** GSmotion 只使用透明度，像素颜色直接取原始视频 */
  alphaPlate?: boolean
  /** 幕后推场只借人像透明度遮字，按源画面细化发丝。与快速透明底片分开。 */
  depthOcclusion?: boolean
  /** 仅人像排版「工业说明书」在原片上合成人物时使用，遮罩按源画幅推理。 */
  posterAspect?: number
  effectId: AiMattingEffectId
  sourcePath: string
  startSec: number
  durationSec: number
  fps: number
  projectDir?: string
  sourceName: string
  hasAudio?: boolean
  /** 自定义抠像：画笔与框选提示 */
  hints?: MattingHints
  /**
   * 出什么：video = 带透明通道的视频素材（剪辑页，默认）；
   * roto = 只要逐帧遮罩（.kbroto，按素材时间存 alpha，和智能跟踪同一个格式）—— 3D合成的「AI 抠像」节点用，
   * 不编码视频、不占素材库，片段挪位置 / 变速也对得上
   */
  output?: 'video' | 'roto'
  /** 这次任务的 id：进度带回来、取消（matting:cancel）认它 */
  jobId?: string
  /** roto：写进遮罩文件头的资产 id 和签名（引擎据此判断遮罩是不是这段素材的） */
  assetId?: string
  key?: string
  /** 抠出来的边缘再修一修（抠像效果条上的参数，见 mattingRefineFromParams）；不给 = 模型原样 */
  refine?: MattingRefine
}

/**
 * 边缘修整（2026-12-11 给 MODNet / BiRefNet 抠像补的参数，原来一个都没有）：都按抠像帧的像素算，0 = 不动。
 * 顺序：收缩 / 外扩 → 硬度 → 羽化（羽化放最后，边缘才是软的）。
 */
export type MattingRefine = {
  /** 边缘收缩（正）/ 往外扩（负），像素，-10..10 */
  choke?: number
  /** 边缘硬度 0..1：0 = 模型原样的半透明边，1 = 几乎一刀切 */
  hardness?: number
  /** 边缘羽化半径，像素，0..20 */
  feather?: number
}

/** 抠像效果条的参数 → 边缘修整（全是 0 时返回 undefined：和原来一模一样，缓存签名也不变） */
export function mattingRefineFromParams(params: Record<string, unknown> | undefined): MattingRefine | undefined {
  const num = (key: string, min: number, max: number): number => {
    const n = Number(params?.[key])
    return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : 0
  }
  const refine: MattingRefine = { choke: Math.round(num('choke', -10, 10)), hardness: num('hardness', 0, 1), feather: Math.round(num('feather', 0, 20)) }
  return refine.choke || refine.hardness || refine.feather ? refine : undefined
}

/** output = roto 时的结果：遮罩文件和它覆盖的素材时间 */
export type MattingRotoResult = {
  path: string
  count: number
  /** 第一帧、最后一帧的素材时间（秒） */
  t0: number
  t1: number
  fps: number
  w: number
  h: number
  /** 一点主体都没有的帧数 */
  lost: number
}

export type MattingApplyResult = {
  /** 实际使用的算法，可和请求不同（例如模型未安装）。 */
  method?: AiMattingMethod
  fallback?: string
  cacheHit?: boolean
  ok: boolean
  message: string
  /** 用户取消了（不算失败） */
  cancelled?: boolean
  roto?: MattingRotoResult
  asset?: {
    path: string
    name: string
    durationSec: number
    durationFrames: number
    width?: number
    height?: number
    nativeFps?: number
    hasAudio: boolean
    /**
     * 产物带透明通道（抠像结果永远是 yuva420p 的 VP9，恒为 true）。
     * 必须带到素材上：没有这个标记，代理队列会把它转成不透明的 H.264 代理，
     * 预览解代理时透明区变成实心画面 —— 背景抠不掉，抠像描边也没有边可描。
     */
    alpha?: boolean
    mattingMethod?: AiMattingMethod
  }
}

export const AI_SETTINGS_KEY = 'kb.settings.ai.v1'
export const MATTING_NAMES = { algorithm: '纯算法抠像（无需模型）', custom: '自定义抠像（SAM 2.1）', modnet: 'MODNet', birefnet: 'BiRefNet' } as const

/** 读取与设置页相同的本机存档。每个 IPC 请求在入队前取一次快照，中途切换不改变正在运行的任务。 */
export function aiMattingPreferences(read: () => string | null = () => localStorage.getItem(AI_SETTINGS_KEY)) {
  let saved: Record<string, unknown> | null = null
  try { saved = JSON.parse(read() || '{}') } catch { /* 未初始化或存档损坏时用底层默认值 */ }
  const aiMethod = normalizeMattingMethod(saved?.mattingMethod)
  return { aiMethod, customQuality: normalizeMattingQuality(saved?.customMattingQuality),
    ...(aiMethod === 'algorithm' ? { algorithm: normalizeAlgorithm(saved?.algorithmMatting) } : {}) }
}

export function resolveMattingRequest(req: MattingApplyRequest, prefs?: ReturnType<typeof aiMattingPreferences>): MattingApplyRequest {
  const hasSelection = Boolean(req.hints?.box || req.hints?.fg?.length || req.hints?.bg?.length)
  const preferred = normalizeMattingMethod(req.aiMethod ?? prefs?.aiMethod)
  const method = req.effectId === 'fx-algorithm-matte' ? 'algorithm'
    : req.explicitModel && req.effectId !== 'fx-auto-matte'
      ? (req.effectId === 'fx-birefnet' ? 'birefnet' : 'modnet')
      : preferred === 'algorithm' ? 'algorithm' : hasSelection ? 'custom' : preferred
  return {
    ...req,
    aiMethod: method,
    ...(method === 'algorithm' ? { algorithm: normalizeAlgorithm({ ...prefs?.algorithm, ...req.algorithm }) } : {}),
    customQuality: normalizeMattingQuality(req.customQuality ?? prefs?.customQuality),
    effectId: method === 'algorithm' ? 'fx-algorithm-matte' : method === 'birefnet' ? 'fx-birefnet' : method === 'modnet' ? 'fx-modnet' : 'fx-auto-matte'
  }
}
