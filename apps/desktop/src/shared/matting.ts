export const AI_MATTING_EFFECT_IDS = ['fx-modnet', 'fx-birefnet'] as const

export type AiMattingEffectId = (typeof AI_MATTING_EFFECT_IDS)[number]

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

export type MattingApplyRequest = {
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
  }
}
