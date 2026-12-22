import type { ChildProcess } from 'node:child_process'
import { unlink, writeFile } from 'node:fs/promises'
import { basename, dirname } from 'node:path'
import type { RepairCorner } from './douyinDownload'
import { pickProxyEncoder } from './encoderProbe'
import { resolveBinaries } from './ffmpeg'
import { footageEncodeArgs } from './footageCheck'
import { runLogged } from './runLog'

/** 仅供手动选择的修复模式调用。输出到独立临时文件，下载文件始终只读。 */
export const repairDouyinCorner: RepairCorner = async (input, output, patch, height, duration, signal, onFraction) => {
  signal.throwIfAborted()
  const { ffmpeg } = await resolveBinaries()
  if (!ffmpeg) throw new Error('局部修复需要 FFmpeg')
  const profile = await pickProxyEncoder(height)
  signal.throwIfAborted()
  if (profile?.ext !== '.mp4') throw new Error('本机缺少可用的 H.264 编码器，无法修复固定角标')
  const { x, y, width: w, height: h, mask, template } = patch
  const maskFile = input + '.pgm'
  const templateFile = input + '.gray'
  let running: ChildProcess | undefined
  const abort = () => running?.kill()
  signal.addEventListener('abort', abort, { once: true })
  try {
    await writeFile(maskFile, Buffer.concat([Buffer.from('P5\n' + w + ' ' + h + '\n255\n'), mask]), { flag: 'wx' })
    await writeFile(templateFile, template, { flag: 'wx' })
    signal.throwIfAborted()
    // 仅在角标范围内插值。使用 UUID 文件名，避免把用户路径拼进滤镜表达式。
    // 逐帧核对笔画边缘，减少对遮住标志的运动前景的影响。grainextract 的中性值是 128。
    const blur = (divisor: number) => 'gblur=sigma=' + Math.max(1, h / divisor).toFixed(2)
    const graph = [
      '[0:v]split[base][corner]',
      '[corner]crop=' + [w, h, x, y].join(':') + ',split[patch][current]',
      '[patch]removelogo=f=' + basename(maskFile) + ',' + blur(27) + '[clean]',
      '[current]extractplanes=y,split[a][b]', '[b]' + blur(23) + '[low]',
      '[a][low]blend=all_mode=grainextract[dx]',
      '[1:v]split[p][q]', '[q]' + blur(23) + '[ref]',
      '[p][ref]blend=all_mode=grainextract[dy]',
      "[dx][dy]lut2=c0='128+0.5*(abs(x+y-256)-abs(x-y))'," + blur(7.25) +
        ",lut=y='clip((val-130)*85,0,255)',dilation,dilation,dilation," + blur(29) + '[alpha]',
      '[clean][alpha]alphamerge[fixed]',
      '[base][fixed]overlay=' + x + ':' + y + '[result]'
    ].join(';')
    const encode = await runLogged('douyin:repair', ffmpeg, [
      '-nostdin', '-v', 'error', '-xerror', '-progress', 'pipe:2', '-nostats', '-i', input,
      '-f', 'rawvideo', '-pix_fmt', 'gray', '-s:v', w + 'x' + h, '-i', templateFile,
      '-filter_complex', graph, '-map', '[result]', '-map', '0:a?',
      '-fps_mode', 'passthrough', '-c:v', profile.codec, ...footageEncodeArgs(profile),
      '-pix_fmt', 'yuv420p', '-c:a', 'copy', '-movflags', '+faststart', '-f', 'mp4', output
    ], {
      spawn: { cwd: dirname(input) }, timeoutMs: 12 * 60_000, cancelled: () => signal.aborted,
      onChild: (child) => {
        running = child
        if (signal.aborted) abort()
      },
      onStderr: (text) => {
        const us = /out_time_us=(\d+)/.exec(text)?.[1]
        if (us) onFraction(Math.min(1, Number(us) / 1e6 / duration))
      }
    })
    signal.throwIfAborted()
    if (!encode.ok) throw new Error('固定角标修复失败，请检查磁盘空间与 H.264 编码器')
  } finally {
    signal.removeEventListener('abort', abort)
    await unlink(maskFile).catch(() => {})
    await unlink(templateFile).catch(() => {})
  }
}
