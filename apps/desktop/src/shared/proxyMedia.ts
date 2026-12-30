/**
 * 代理素材（预览用低分辨率副本）的共享类型。
 *
 * 为什么需要代理：预览走的是 <video> 元素，它只能「设 currentTime 然后等」。
 * 原始素材如果是长 GOP 的 4K VP9，一次随机 seek 要从上一个关键帧解起，
 * 实测 P90 已经到 554ms（拖动时 81% 的目标会被丢弃）。
 * 代理把分辨率降下来、GOP 缩到 1 秒、编码换成 H.264，seek 就回到几十毫秒。
 *
 * 注意：代理**只用于预览**。导出永远读 asset.path 原始文件，画质不受影响。
 */

/** 代理分辨率档位：数字是短边像素数。最低 360p，最高 1080p。 */
export const PROXY_HEIGHTS = [360, 540, 720, 1080] as const

export type ProxyHeight = (typeof PROXY_HEIGHTS)[number]

export const PROXY_HEIGHT_LABEL: Record<ProxyHeight, string> = {
  360: '360p（最流畅，画质最低）',
  540: '540p（推荐，流畅与清晰兼顾）',
  720: '720p（清晰，多轨时略吃力）',
  1080: '1080p（最清晰，多轨可能仍卡）'
}

export const DEFAULT_PROXY_HEIGHT: ProxyHeight = 540

export function normalizeProxyHeight(value: unknown): ProxyHeight {
  const num = Number(value)
  return (PROXY_HEIGHTS as readonly number[]).includes(num) ? (num as ProxyHeight) : DEFAULT_PROXY_HEIGHT
}

export type ProxySettings = {
  /** 关掉就完全不生成、不使用代理（预览直接解原文件）。 */
  enabled: boolean
  height: ProxyHeight
}

export const DEFAULT_PROXY_SETTINGS: ProxySettings = {
  enabled: true,
  height: DEFAULT_PROXY_HEIGHT
}

/** 一个素材要不要代理，以及要生成成什么样。 */
export type ProxyRequestItem = {
  assetId: string
  /** 原始文件路径。 */
  path: string
  /** 只有 video 需要代理；audio/image/subtitle 不需要（调用方过滤，这里再兜一层）。 */
  kind: string
  /** 源高度，用来判断「本来就比代理还小」这种不值得转的情况。 */
  height?: number
  /**
   * 源宽度。和 height 一起决定横竖：档位按**短边**算，竖屏素材的短边是宽。
   * 两个都给了就能在不跑 ffprobe 的情况下算出缓存文件名（打开旧工程时的快路径）。
   */
  width?: number
}

export type ProxyRequest = {
  /** 由派发窗口提供，标识本次批任务。 */
  requestId?: string
  items: ProxyRequestItem[]
  height: ProxyHeight
  /**
   * 把代理也 conform 到这个帧率（时间线帧率）。0 / undefined = 保持源帧率。
   *
   * 预览本身是按时间取帧的，不 conform 也对；conform 的收益是代理的帧栅格和时间线
   * 对齐，seek 落点更准。开关在「设置 → 时间线 → 素材处理」，默认关。
   */
  conformFps?: number
}

export type ProxyItemState = 'reused' | 'built' | 'skipped' | 'failed'

export type ProxyResultItem = {
  assetId: string
  state: ProxyItemState
  /** 成功时是代理文件路径；skipped / failed 时为空字符串。 */
  proxyPath: string
  /** skipped / failed 的原因，直接可以显示给用户。 */
  message: string
  bytes?: number
  ms?: number
  /**
   * 源文件带透明通道（skipped 时）。调用方要把素材标成 `alpha: true` 并清掉代理路径：
   * 代理是不透明的 H.264，透明区会变成实心画面（旧版抠像产物漏了标记就是这么被转坏的）。
   */
  alpha?: boolean
}

export type ProxyResult = {
  items: ProxyResultItem[]
  /** 复用了几个已有代理、新建了几个、跳过几个、失败几个。 */
  reused: number
  built: number
  skipped: number
  failed: number
}

export type ProxyProgress = {
  requestId?: string
  assetId: string
  name: string
  /** 队列里的第几个 / 共几个。 */
  index: number
  total: number
  phase: 'queued' | 'probe' | 'encode' | 'done' | 'error' | 'reused' | 'skipped'
  /** 当前这一个的完成度 0~100（ffmpeg 有时报不出来，那就一直是 0）。 */
  percent: number
  message: string
  /** skipped 且原因是源带透明通道：渲染进程收到就立刻改标记，不必等整批转完。 */
  alpha?: boolean
}

export type ProxyStats = {
  dir: string
  /** 缓存里有多少个代理文件。 */
  files: number
  bytes: number
  /** 当前正在转码的素材名（空 = 空闲）。 */
  running: string
  queued: number
  builtTotal: number
  failedTotal: number
}
