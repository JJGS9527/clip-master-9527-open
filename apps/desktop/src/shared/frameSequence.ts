/**
 * 长素材的密集抽帧。
 *
 * ## 和 `ExtractFramesRequest` 的分工
 *
 * `asr.ts` 里那套是「给一个片段抽三帧看看画面」：帧数固定很少，直接把 base64 带回来最省事。
 * 这里是「把一条长镜头按秒铺开」：10 分钟素材按 1 秒 1 帧就是 600 张，
 * 两个地方都不能照抄对方的做法 ——
 *
 * - 抽的方式不同：那边逐帧起 ffmpeg 进程（600 个进程光启动就要几分钟），
 *   这里用一次 `fps` 滤镜顺序解码出整个序列。
 * - **传的东西不同：这里返回磁盘路径，不返回 base64。** 600 张 720 宽的 JPEG
 *   base64 之后约 48MB，一次穿过 IPC 会把渲染进程顶住，而且那 48MB 里
 *   绝大部分当次请求根本用不到（模型单次能吃的图片数有限，必须分批送）。
 *   路径列表只有几十 KB，要哪几张再调 `readFrameBatch` 取。
 */

export type FrameSequenceRequest = {
  assetId: string
  filePath: string
  /** 每隔几秒抽一帧。1 = 每秒一帧 */
  everySec: number
  /**
   * 从第几秒开始。
   *
   * 取「每秒的中间帧」就传 0.5（配合 everySec=1 得到 0.5/1.5/2.5…）。
   * 不加偏移会取到每秒的第一帧，而镜头切换点常常就压在整秒附近。
   */
  startSec?: number
  /** 输出宽度（高度等比）。默认 720 */
  width?: number
  /** 最多抽几张，防止误传一个超长文件把磁盘写满 */
  maxFrames?: number
}

export type SequenceFrame = {
  /** 从 0 开始的序号 */
  index: number
  timestampSec: number
  /** 磁盘路径。用 readFrameBatch 按批读成 base64 */
  path: string
}

export type FrameSequenceResult = {
  ok: boolean
  message: string
  assetId: string
  /** 帧所在目录。用完调 `clearFrameSequence` 清掉 */
  dir: string
  frames: SequenceFrame[]
  /** 素材总时长（秒），从抽到的帧数反推，用于给模型描述时间轴 */
  spanSec: number
}

export type FrameBatchRequest = {
  paths: string[]
  /** 单批 base64 总量上限（字节）。超了就截断并在结果里说明，避免请求体过大被厂商拒 */
  maxBytes?: number
}

export type FrameBatchResult = {
  ok: boolean
  message: string
  images: Array<{ path: string; base64: string }>
  /** 因为超出 maxBytes 而没读的那些 */
  skipped: number
}
