export type FfprobeStream = {
  codec_type?: string
  codec_name?: string
  width?: number
  height?: number
  avg_frame_rate?: string
  duration?: string
  pix_fmt?: string
  color_space?: string
  bit_rate?: string
  sample_rate?: string
  channels?: number
  tags?: Record<string, string>
  side_data_list?: Array<{ rotation?: number | string }>
}
/**
 * 手机竖拍的视频常常是「1920×1080 + 显示矩阵转 -90°」：播放器（Chromium、ffmpeg 默认 autorotate）按转正后的样子出画面。
 * 素材表上的宽高要记转正后的，不然 AI 和版式按横屏去排（2026-12-10：9:16 的口播被剪成了 16:9）。
 * 和 proxyMedia.ts 的 quarterTurned 同一个判法（这里不能 import 它，proxyMedia 反过来引用本文件）。
 */
export function streamQuarterTurned(stream: FfprobeStream | undefined): boolean {
  if (!stream) return false
  const fromSide = stream.side_data_list?.find((entry) => entry.rotation !== undefined)?.rotation
  const deg = Number(fromSide ?? stream.tags?.rotate ?? 0)
  return Number.isFinite(deg) && Math.abs(Math.round(deg)) % 180 === 90
}

/**
 * 视频流带不带透明通道。
 *
 * VP9 alpha 的 WebM 在 ffprobe 里像素格式报的是 yuv420p（原生解码器不解 alpha），
 * 只有 Matroska 标签 alpha_mode=1 能看出来；ProRes 4444 / PNG / QuickTime Animation 这类直接体现在像素格式上。
 */
export function streamHasAlpha(stream: FfprobeStream | undefined): boolean {
  if (!stream) return false
  const tags = stream.tags ?? {}
  if (tags.alpha_mode === '1' || tags.ALPHA_MODE === '1') return true
  return /^(yuva|rgba|bgra|argb|abgr|gbrap|ya\d)/.test(stream.pix_fmt ?? '')
}
