/** 转场缩略预览：素材来源、缓存目录、缓存条目。主进程与渲染进程共用。 */

export type TransitionPreviewInfo = {
  /** 「前一段」素材的绝对路径，空字符串表示没找到 */
  from: string
  /** 「后一段」素材的绝对路径，空字符串表示没找到 */
  to: string
  /** 生成好的小视频缓存目录 */
  cacheDir: string
  /** 两段素材都在，可以生成预览 */
  ready: boolean
  /** 给界面提示用的一句话 */
  message: string
}

export type TransitionPreviewEntry = {
  /** 转场 id（缓存文件名去掉扩展名） */
  id: string
  /** 缓存文件绝对路径 */
  path: string
}

/** 效果预览素材：multi = 多轨（分屏）效果用，single = 其它单层效果用 */
export type EffectPreviewSources = {
  multi: string[]
  single: string[]
}