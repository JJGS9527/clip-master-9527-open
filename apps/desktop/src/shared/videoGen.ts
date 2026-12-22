import type { ApiProviderId } from './apiSettings'
import type { VideoGenMode } from './cloudMedia'

/**
 * 云端生视频的请求 / 进度 / 结果。
 *
 * 流程（三家都是异步任务）：本地图转 base64 → 创建任务 → 轮询 → 下载 mp4 → 搬进工程缓存「AI视频」。
 * 一次 `videoGen:generate` 调用从头跑到尾（几十秒到十几分钟），进度从 `videoGen:progress` 单向推回发起的窗口。
 * 中途关软件的话，厂商那边的任务照跑、照收费，但本地拿不到结果 —— 所以返回里带着厂商任务 id，
 * 界面上记下来，之后能用 `videoGen:resume` 接着取。
 */
export type VideoGenRequest = {
  /** 渲染进程生成，用它取消、对进度 */
  requestId: string
  providerId: ApiProviderId
  modelId: string
  mode: VideoGenMode
  prompt: string
  /** 反向提示词（只有万相 2.7 收） */
  negative?: string
  /** 首帧图（本地路径）：i2v / flf2v 必填 */
  firstFrame?: string
  /** 尾帧图（本地路径）：flf2v 必填 */
  lastFrame?: string
  /** 参考图（本地路径）：r2v 用 */
  referenceImages?: string[]
  /** 秒；不传用模型默认，传了会夹到模型能收的值 */
  durationSec?: number
  /** 分辨率档位，写法照模型规格（720P / 1080P / 768P / 720p…） */
  resolution?: string
  /** 宽高比（16:9…）；模型跟随首帧时忽略 */
  aspectRatio?: string
  seed?: number
  /** 有声视频（只有能开关的模型认，见 VideoModelSpec.audio） */
  withAudio?: boolean
}

export type VideoGenPhase = 'prepare' | 'submit' | 'queued' | 'running' | 'download' | 'done' | 'failed'

export type VideoGenProgress = {
  requestId: string
  phase: VideoGenPhase
  /** 0~1；排队 / 生成中厂商不报进度时按已等待时间粗估 */
  ratio: number
  label: string
  /** 厂商任务 id（创建成功后才有） */
  vendorTaskId?: string
  elapsedSec: number
}

export type VideoGenResult = {
  ok: boolean
  /** 下载好的 mp4（已搬进当前工程缓存） */
  path?: string
  message: string
  /** 失败时的可执行建议 */
  hint?: string
  providerId: ApiProviderId
  modelId: string
  /** 厂商任务 id：失败 / 取消时也尽量带上，方便去控制台对账、或之后 resume */
  vendorTaskId?: string
  /** 用户点了取消 */
  cancelled?: boolean
  /** 实际时长 / 尺寸（厂商回传的，拿不到就没有） */
  durationSec?: number
  width?: number
  height?: number
  /** 厂商改写后的提示词（万相开了 prompt_extend 时） */
  actualPrompt?: string
}

/** 接着取一个之前创建过的任务（软件中途关了、或者网络断了） */
export type VideoGenResumeRequest = {
  requestId: string
  providerId: ApiProviderId
  modelId: string
  vendorTaskId: string
}
