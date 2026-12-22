/**
 * 封面落盘（导出封面 / 随视频导出的同名封面）—— 主进程与渲染进程共用的类型。
 *
 * 写盘位置只有两种来源：
 * - `picked`：用户刚在「导出封面」保存对话框里亲手选的位置（主进程记着，一次性、限时）；
 * - `sidecar`：本次运行里导出过的某个视频旁边，文件名跟视频同名（主进程在导出通道里登记导出过哪些视频）。
 *   注意批量合成导出的文件名是渲染进程拼的（选目录后逐条传给 export:composite-begin），
 *   所以这一路的边界和「合成导出能写到哪」一样宽 —— 不比导出视频本身多放开什么。
 *   同名位置已有别的文件时改写成「视频名-封面.xxx」，不覆盖。
 *
 * 渲染进程里还跑着 AI 工具驱动的操作，所以不开放「写任意路径」的通用通道。
 */

/** png / jpg 是静态图（贴纸取各自的静帧时刻）；gif 是动图（贴纸动画按循环播放） */
export type CoverFormat = 'png' | 'jpg' | 'gif'

export const COVER_FORMAT_LABEL: Record<CoverFormat, string> = {
  png: 'PNG',
  jpg: 'JPG',
  gif: 'GIF 动图'
}

export type CoverPickSaveRequest = {
  /** 默认文件名（不带扩展名） */
  defaultName: string
  /** 封面里有会动的图层：保存类型里多一个 GIF 动图 */
  animated: boolean
  title?: string
}

export type CoverPickSaveResult = { canceled: true } | { canceled: false; path: string; format: CoverFormat }

export type CoverSidecarRatio = '9:16' | '3:4' | '4:3' | '16:9'
export const COVER_SIDECAR_RATIOS: readonly CoverSidecarRatio[] = ['9:16', '3:4', '4:3', '16:9']

/** 比例版本的同名封面文件名后缀：4:3 → `-4x3`（冒号不能进 Windows 文件名） */
export function coverRatioSuffix(ratio: CoverSidecarRatio): string {
  return `-${ratio.replace(':', 'x')}`
}

export type CoverWriteRequest = {
  /**
   * sidecar 的 ratio：封面比例版本（自动封面的 4:3 / 3:4…）写成 `视频名-4x3.<格式>`；不给就是 `视频名.<格式>`。
   * 只认 {@link COVER_SIDECAR_RATIOS} 里的值（主进程再校验一次，文件名里不会混进别的东西）
   */
  target: { kind: 'picked'; path: string } | { kind: 'sidecar'; videoPath: string; ratio?: CoverSidecarRatio }
  format: CoverFormat
  /** png / jpg：整张图的 base64（不带 data: 前缀） */
  dataBase64?: string
  /** gif：逐帧图（JPEG base64） */
  frames?: string[]
  /** gif：帧率 */
  fps?: number
  /**
   * 排版提示词：非空时在封面图旁边另写一份同名 .txt（UTF-8）。
   * 只认 `picked`（用户在对话框里选的位置）；随视频导出的同名封面不带
   */
  promptText?: string
}

export type CoverWriteResult = {
  ok: boolean
  path: string
  message: string
  /** 提示词 .txt 写到了哪（没写 = 没给提示词 / 写失败，失败原因拼在 message 里） */
  promptPath?: string
}
