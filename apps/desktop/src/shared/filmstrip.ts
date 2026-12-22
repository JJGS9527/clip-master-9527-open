/**
 * 时间线片段上的「胶片条」缩略图 —— 雪碧图（sprite sheet）方案。
 *
 * ## 为什么是一张雪碧图，而不是逐帧抽
 *
 * 之前的做法是在渲染进程建一个隐藏 `<video>`，按时间点逐个 `seek` 抓帧。那是错的：
 *
 * - **方向错**。解码器只能顺序向前读，每次 seek 都要重建解码状态；抽 N 帧就是 N 次随机访问。
 *   一次 ffmpeg pass 用 `fps` 滤镜是**顺序解码一遍**就把所有帧拿到，差一个数量级。
 * - **缓存错**。按「片段源区间 + 缩放档位」做键，于是裁剪、缩放都会让缓存失效重抽；
 *   而且只在内存里，重启就没了。
 *
 * 通用做法（各家剪辑器、播放器的进度条预览都是这套）：
 * `-vf fps=1/间隔,scale=W:H,tile=列x行` 一次出一张网格图落盘，之后一切显示都是从这张图上
 * 按格号 blit。裁剪、缩放、重开工程都不需要重抽。
 *
 * ## 格号怎么算
 *
 * `fps=1/intervalSec` 产出的第 i 帧对应源时间 `i × intervalSec`，所以：
 *   `格号 = clamp(round(源秒 / intervalSec), 0, cells - 1)`
 * 格子在网格里的位置：`col = 格号 % cols`、`row = floor(格号 / cols)`。
 *
 * ## 密度是怎么定的
 *
 * 间隔不是固定值，而是 `max(最小间隔, 时长 / 最多格数)` —— 短素材拿到最密的采样，
 * 长素材把格数压在上限内（一张图不能无限大，也不能无限占显存）。具体数值见主进程实现。
 */

export type FilmstripSheetRequest = {
  /** 素材文件（传代理文件更快，画质对缩略图足够） */
  filePath: string
  /** 每格高度（像素）。宽度按素材宽高比算 */
  cellHeight?: number
  /** 最多几格 */
  maxCells?: number
}

export type FilmstripSheetResult = {
  ok: boolean
  message: string
  /** 网格图在磁盘上的路径。渲染端用 `toMediaUrl()` 转成可加载的 URL */
  path: string
  /** 网格列数 / 行数 */
  cols: number
  rows: number
  /** 实际有内容的格数（网格右下角可能有空格，别去取） */
  cells: number
  /** 每格宽高（像素） */
  cellW: number
  cellH: number
  /** 第 i 格对应的源时间 = i × intervalSec */
  intervalSec: number
  /** 素材时长（秒） */
  durationSec: number
}

export const EMPTY_FILMSTRIP_SHEET: FilmstripSheetResult = {
  ok: false,
  message: '',
  path: '',
  cols: 0,
  rows: 0,
  cells: 0,
  cellW: 0,
  cellH: 0,
  intervalSec: 1,
  durationSec: 0
}
