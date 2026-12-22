/**
 * 量一张图里「不完全不透明」的像素占比（alpha < 250），0~1。
 *
 * 为什么要量：Qwen-Image 2.1 出不出透明**只看提示词**，偶尔照样给一张满底的图 ——
 * 引擎退出码 0、文件也是 RGBA PNG，光看结果发现不了。上层（generate_asset）拿这个数
 * 决定要不要把素材标成透明叠加层：标错了就是一张方图盖在口播画面上。导入素材库时（media.ts）也靠它，
 * 因为像素格式不可信：截图、海报常是全不透明的 RGBA PNG，无损 WebP 在 ffprobe 里一律报 argb。
 *
 * 用 ffmpeg 子进程量（以前用 Electron 的 nativeImage 在主进程里整张解码）：
 * - nativeImage 解不了 WebP / TIFF，只能退回按像素格式猜 —— 无损 WebP 的普通照片就被当成透明叠加层；
 * - 一批导入几十张大 PNG 时，主进程逐张整图解码会卡住 IPC。
 * 先最近邻缩到 {@link SAMPLE_EDGE} 以内（取点不平均：平均会把一个透明像素摊进一整块，占比量多），
 * 再按 8 位 RGBA 原始像素读回来，数每个像素的第 4 个字节。
 *
 * 量不出来（没有 ffmpeg、解码失败、超时）返回 undefined —— 和「量出来是 0」要分开。
 */
import { spawn } from 'node:child_process'
import { basename } from 'node:path'
import { resolveBinaries } from './ffmpeg'
import { mainLog } from './fileLog'

/** 缩到这么大以内再数：512×512 ≈ 26 万个点，和以前隔点采样的量级一样 */
const SAMPLE_EDGE = 512
/** 一张图量这么久还没完就不等了（超大 TIFF / 坏文件） */
const MEASURE_TIMEOUT_MS = 20_000

export async function measureAlphaCoverage(path: string): Promise<number | undefined> {
  let ffmpeg: string | null = null
  try {
    ffmpeg = (await resolveBinaries()).ffmpeg
  } catch {
    ffmpeg = null
  }
  if (!ffmpeg) return undefined
  const bin = ffmpeg
  const args = [
    '-v',
    'error',
    '-nostdin',
    '-i',
    path,
    '-frames:v',
    '1',
    '-vf',
    // format=rgba 先统一：调色板 PNG（tRNS）、16 位 / 灰度带 alpha、WebP、TIFF 都换成 8 位 RGBA 再缩。
    // 不用 alphaextract：新版 ffmpeg 里它只认平面格式，和 rgba 协商不出来（实测 8.1 直接报错）
    `format=rgba,scale='min(${SAMPLE_EDGE},iw)':'min(${SAMPLE_EDGE},ih)':force_original_aspect_ratio=decrease:flags=neighbor,format=rgba`,
    '-f',
    'rawvideo',
    '-pix_fmt',
    'rgba',
    'pipe:1'
  ]
  return new Promise<number | undefined>((resolve) => {
    let settled = false
    const finish = (value: number | undefined, why?: string): void => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      if (why) mainLog('imageAlpha', 'warn', '透明像素占比没量出来', { file: basename(path), 原因: why })
      resolve(value)
    }
    let child: ReturnType<typeof spawn>
    try {
      child = spawn(bin, args, { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] })
    } catch (error) {
      resolve(undefined)
      mainLog('imageAlpha', 'warn', '起 ffmpeg 失败', { file: basename(path), error: String(error) })
      return
    }
    const timer = setTimeout(() => {
      child.kill()
      finish(undefined, `超过 ${MEASURE_TIMEOUT_MS / 1000} 秒`)
    }, MEASURE_TIMEOUT_MS)
    // RGBA 逐字节流过来：每 4 个字节的第 4 个是 alpha（数据块的边界可能切在像素中间，按全局偏移算）
    let offset = 0
    let total = 0
    let clear = 0
    let stderr = ''
    child.stdout?.on('data', (chunk: Buffer) => {
      for (let index = (3 - (offset % 4) + 4) % 4; index < chunk.length; index += 4) {
        total += 1
        if ((chunk[index] as number) < 250) clear += 1
      }
      offset += chunk.length
    })
    child.stderr?.on('data', (chunk: Buffer) => {
      if (stderr.length < 1200) stderr += chunk.toString('utf8')
    })
    child.on('error', (error) => finish(undefined, String(error)))
    child.on('close', (code) => {
      if (code !== 0) finish(undefined, `ffmpeg 退出码 ${code}：${stderr.trim().slice(-300)}`)
      else if (!total) finish(undefined, 'ffmpeg 没输出像素')
      else finish(clear / total)
    })
  })
}
