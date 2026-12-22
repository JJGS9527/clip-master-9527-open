import type { ChildProcess } from 'node:child_process'
import type { ScanCorner } from './douyinDownload'
import { detectDouyinMark } from './douyinMark'
import { resolveBinaries } from './ffmpeg'
import { runLogged } from './runLog'

/** 只读抽帧。灰度条写到内存管道，不生成或修改视频文件。 */
export const scanDouyinCorner: ScanCorner = async (input, width, height, duration, signal) => {
  const { ffmpeg } = await resolveBinaries()
  if (!ffmpeg) throw new Error('角标检查需要 FFmpeg')
  const band = Math.floor(Math.min(height * 0.16, width * 0.2) / 2) * 2
  const plane = width * band
  if (width < 240 || band < 16 || plane > 1024 * 1024 || width % 2 || height % 2) throw new Error('暂不支持这条视频的画幅，请下载分享版')
  let running: ChildProcess | undefined
  const abort = () => running?.kill()
  const onChild = (child: ChildProcess) => {
    running = child
    if (signal.aborted) abort()
  }
  const control = { onChild, cancelled: () => signal.aborted, captureStdout: false }
  signal.throwIfAborted()
  signal.addEventListener('abort', abort, { once: true })
  try {
    // 只解出顶部灰度条，24 个采样点，避免把整段视频读进内存。
    const frames = Buffer.alloc(plane * 24)
    let offset = 0
    const sample = await runLogged('douyin:scan', ffmpeg, [
      '-nostdin', '-v', 'error', '-xerror', '-i', input, '-map', '0:v:0', '-an', '-vf',
      'fps=' + (24 / duration).toFixed(6) + ',crop=' + width + ':' + band + ':0:0,format=gray',
      '-frames:v', '24', '-f', 'rawvideo', 'pipe:1'
    ], {
      ...control, timeoutMs: 120_000,
      onStdout: (chunk) => { offset += chunk.copy(frames, offset) }
    })
    running = undefined
    signal.throwIfAborted()
    if (!sample.ok || offset !== frames.length) throw new Error('无法完成角标检查，可以改为下载分享版')
    const cuts = Array.from({ length: Math.floor(offset / plane) }, (_, i) => frames.subarray(i * plane, (i + 1) * plane))
    return detectDouyinMark(cuts, width, band)
  } finally {
    signal.removeEventListener('abort', abort)
  }
}
