/**
 * 导出目录（导出窗口顶部那一行）。主进程决定目录、拼文件名、处理同名文件；渲染进程只显示和触发。
 */

/** custom = 用户选的；default = 程序目录下的「导出」；fallback = 前两者写不进去，临时改用别处 */
export type ExportDirSource = 'custom' | 'default' | 'fallback'

export type ExportDirInfo = {
  /** 这次导出实际会写到的目录 */
  dir: string
  source: ExportDirSource
  /** 默认目录（程序目录下的「导出」），界面上「恢复默认」用 */
  defaultDir: string
  /** fallback 时说明原因 */
  reason?: string
}

export type ExportDirChangeResult = {
  ok: boolean
  /** 用户在选目录的对话框里点了取消 */
  canceled?: boolean
  message: string
  info: ExportDirInfo
}

/** 按时间线名字在导出目录里定好每条成品的路径（同名文件会先问用户覆盖还是改名） */
export type ExportTargetsRequest = {
  /** 单次覆盖，不修改全局首选项。 */
  outputDir?: string
  names: string[]
  /** 容器扩展名（mp4 / mov / mkv / webm …） */
  container: string
  /**
   * 目录里已经有同名文件时怎么办：ask（默认）= 弹框问用户自动改名 / 覆盖 / 取消；
   * rename = 不问，直接在名字后面加「-2」「-3」…（外部 AI 开着「自动执行」时用：没人在软件前面点框，旧文件也不动）
   */
  onClash?: 'ask' | 'rename'
}

export type ExportTargetsResult =
  | { canceled: true; message: string }
  | {
    canceled: false
    dir: string
    /** 和 names 一一对应 */
    paths: string[]
    /** 因为目录里已有同名文件而自动加了序号的条数 */
    renamed: number
    /** 用户选了覆盖的条数 */
    overwritten: number
    /** 导出目录是临时改用的（设定的目录写不进去）时的说明 */
    note?: string
  }
