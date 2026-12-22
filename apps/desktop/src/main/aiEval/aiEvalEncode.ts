/**
 * 测评产物（录屏、延时视频、铺满的人物底片、配上声音的对口型视频）用哪个 H.264 编码器。
 *
 * 随包的 FFmpeg 是 LGPL 构建，没有 libx264（2026-12-06 实测「Unknown encoder 'libx264'」），
 * 所以和预览代理一样用 pickProxyEncoder 实测出来的那个（NVENC / QSV / AMF / 系统 Media Foundation…）。
 * 它挑出来的是 WebM（VP8 / VP9）时也照用，产物扩展名跟着换。
 */
import { pickProxyEncoder } from '../encoderProbe'

export type EvalEncoder = { ext: '.mp4' | '.webm'; args: string[] }

export async function evalEncoder(height = 1080, recording?: {width: number; fps: number}): Promise<EvalEncoder> {
  const p = await pickProxyEncoder(height)
  if (!p) return { ext: '.mp4', args: ['-c:v', 'h264_nvenc', '-cq', recording ? '17' : '21'] }
  const args = p.args(height)
  // 沿用已探测可用的编码器，但界面小字不沿用轻量预览代理的量化和码率。
  if (recording) {
    const rate = Math.round(Math.min(96e6, Math.max(4e6, recording.width * height * Math.max(12,recording.fps) * 0.23)))
    for (const [flag, value] of Object.entries({
      '-cq': '17', '-global_quality':'18', '-qp_i':'16', '-qp_p':'18', '-crf':'17', '-b:v': String(rate)
    })) {
      const i = args.indexOf(flag)
      if (i >= 0 && !(flag === '-b:v' && args[i+1] === '0')) args[i + 1] = value
    }
  }
  return { ext: p.ext, args: ['-c:v', p.codec, ...args, ...p.gopArgs(60)] }
}

/** 把输出路径的扩展名换成编码器对应的 */
export const withExt = (path: string, ext: string): string => path.replace(/\.[a-z0-9]+$/i, ext)
