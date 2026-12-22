/**
 * ready = 可用；limited = 部分可用；unavailable = 不可用；
 * unverified = 引擎和模型文件都在、还没实际推理过（普通检测的结论，点「深度检测」才能变成可用 / 不可用）。
 */
export type HardwareCheckStatus = 'ready' | 'limited' | 'unavailable' | 'unverified'

export type HardwareCheckItem = {
  name: string
  status: HardwareCheckStatus
  detail: string
  action?: string
  /** 深度检测：这一项实际推理用了多久（毫秒） */
  ms?: number
}

/**
 * 深度检测覆盖的项目，按执行顺序排（名字和普通检测的行一致，界面按名字替换）。
 * 串行跑：几个 GPU 模型同时加载会爆显存。
 */
export const HARDWARE_DEEP_ITEMS = [
  '本地配音（audio.cpp）',
  'Whisper 本地转写',
  'Sherpa 本地转写',
  '本地音乐（audio.cpp）',
  '本地 AI 出图',
  'AI 视频抠像',
  'AI 对口型',
  '音效搜索与描述',
  '本地 AI 对话',
  'Blender 插件功能',
  '自动发布浏览器'
] as const

/** 深度检测进度：正在跑哪一项、已经出结果的各项 */
export type HardwareDeepProgress = {
  running: string | null
  items: HardwareCheckItem[]
  elapsedMs: number
}

export type HardwareDeepResult = {
  items: HardwareCheckItem[]
  elapsedMs: number
  cancelled: boolean
  /** 跑完后的收尾：临时目录删了没有、各推理服务关了没有 */
  cleanup: string
}
