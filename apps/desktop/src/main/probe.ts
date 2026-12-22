import { app } from 'electron'
import type { ChromiumGpu, GpuStatus } from '../shared/gpu'
import { ffmpegEncoderList, resolveBinaries } from './ffmpeg'
import { mainCount, mainError, mainLog, mainSpan, registerDiagnosticsSection } from './fileLog'
import { runLogged } from './runLog'

export type { GpuStatus }

/** 上一次探测结果，供诊断报告直接引用（不必再跑一次探测）。 */
let lastStatus: GpuStatus | null = null

function chromiumGpu(): ChromiumGpu {
  try {
    // getGPUFeatureStatus 的类型是固定字段的对象，先过 unknown 再当字典读
    const features = app.getGPUFeatureStatus() as unknown as Record<string, string>
    const result: ChromiumGpu = {
      canvas: features['2d_canvas'] ?? 'unknown',
      compositing: features.gpu_compositing ?? 'unknown',
      videoDecode: features.video_decode ?? 'unknown',
      rasterization: features.rasterization ?? 'unknown',
      webgl: features.webgl ?? 'unknown'
    }
    // 全量特性表写一次：预览发黑/发卡时，第一眼要看的就是哪几项被 disabled 了
    mainLog('gpu:chromium', 'info', 'Chromium GPU 特性', {
      ...result,
      全部特性: features
    })
    for (const [key, value] of Object.entries(result)) {
      if (typeof value === 'string' && /disabled|unavailable|software/i.test(value)) {
        mainLog('gpu:chromium', 'warn', `${key} 未走硬件加速：${value}`)
        mainCount(`gpu.degraded.${key}`)
      }
    }
    return result
  } catch (error) {
    // 拿不到特性表本身就是异常信号（通常是 GPU 进程还没起来或已崩）
    mainError('gpu:chromium', '读取 GPU 特性表失败', error)
    return {
      canvas: 'unknown',
      compositing: 'unknown',
      videoDecode: 'unknown',
      rasterization: 'unknown',
      webgl: 'unknown'
    }
  }
}

/**
 * 这个编码器在这台机器上能不能真的打开（编几帧黑场丢给 null 输出）。
 * 清单里有 ≠ 能用：驱动版本、缺 DLL、没有 MFX 会话都会让它在打开时才失败。
 *
 * 尺寸必须 ≥ 硬件编码器的最小分辨率（NVENC H.264 是 145x49），
 * 之前用 128x128 会让 nvenc 报 "Frame Dimension less than the minimum supported value"，
 * 被误判成「这张卡不支持硬件编码」。详见 encoderProbe.ts 的 PROBE_SIZE。
 */
async function encoderOpens(codec: string): Promise<{ ok: boolean; reason: string }> {
  const { ffmpeg } = await resolveBinaries()
  if (!ffmpeg) return { ok: false, reason: '没有可用的 ffmpeg' }
  const result = await runLogged(`gpu:encProbe:${codec}`, ffmpeg, [
    '-hide_banner',
    '-f',
    'lavfi',
    '-i',
    'color=black:s=320x240:r=25:d=0.2',
    '-c:v',
    codec,
    '-f',
    'null',
    '-'
  ], {
    timeoutMs: 30_000,
    slowMs: 10_000,
    captureStdout: false,
    // 打不开是要判定的结果之一，不是异常
    failOnNonZero: false
  })
  if (result.code === 0) return { ok: true, reason: '' }
  const reason =
    result.stderr
      .replace(/\r/g, '')
      .split('\n')
      .map((line) => line.trim())
      .find((line) => line.startsWith(`[${codec}`)) ?? `退出码 ${result.code}`
  mainLog('gpu:probe', 'warn', `${codec} 打不开`, { 原因: reason.slice(0, 200) })
  return { ok: false, reason: reason.slice(0, 200) }
}

async function detectNvidia(): Promise<{ hasNvidia: boolean; name: string | null }> {
  const result = await runLogged('gpu:nvidia-smi', 'nvidia-smi', [
    '--query-gpu=name',
    '--format=csv,noheader'
  ], {
    timeoutMs: 15_000,
    slowMs: 5000,
    // 没装 NVIDIA 驱动是正常情况，不该记成 error
    failOnNonZero: false
  })
  if (result.spawnError || !result.ok) {
    mainLog('gpu:nvidia', 'info', '没有检测到 NVIDIA（nvidia-smi 不可用）', {
      spawnError: result.spawnError,
      code: result.code
    })
    return { hasNvidia: false, name: null }
  }
  const name = result.stdout.trim().split(/\r?\n/)[0] ?? ''
  mainLog('gpu:nvidia', 'info', 'NVIDIA 探测完成', { name, ms: result.ms })
  return { hasNvidia: Boolean(name), name: name || null }
}

export async function probeGpu(): Promise<GpuStatus> {
  return mainSpan(
    'gpu:probe',
    async () => {
      const binaries = await resolveBinaries()
      const nvidia = await detectNvidia()
      const encoders = await ffmpegEncoderList()
      const nvencListed = encoders.includes('h264_nvenc')
      /**
       * 只看清单会撒谎。实测过的例子：清单里有 h264_nvenc，但打开时报
       * `Driver does not support the required nvenc API version. Required: 13.1 Found: 13.0`
       * —— ffmpeg 太新、驱动太旧。之前这里报 hasNvenc:true，导致状态栏说「导出 NVENC」，
       * 而真导出时才失败。现在改成真的编几帧验证。
       */
      const nvencProbe = nvencListed ? await encoderOpens('h264_nvenc') : { ok: false, reason: '不在编码器清单里' }
      const nvencWorks = nvencProbe.ok
      const hasNvenc = nvidia.hasNvidia && nvencWorks
      const encoder = hasNvenc ? 'nvenc' : 'software'
      const chromium = chromiumGpu()
      const decodeOn = chromium.videoDecode.includes('enabled')
      const canvasOn = chromium.canvas.includes('enabled')

      // 为什么最终落到软编/软解，把判定依据一次说清，省得靠猜
      if (nvidia.hasNvidia && !nvencListed) {
        mainLog('gpu:probe', 'warn', '有 NVIDIA 卡但 FFmpeg 里没有 h264_nvenc，导出将走软编', {
          nvidia: nvidia.name,
          编码器清单字节: encoders.length
        })
        mainCount('gpu.nvenc.missingInFfmpeg')
      }
      if (nvidia.hasNvidia && nvencListed && !nvencWorks) {
        // 把 ffmpeg 的原话带上。以前这里写死一句「升级显卡驱动即可」，
        // 结果真实原因是探测尺寸小于 NVENC 最低分辨率，照着提示去升驱动完全没用。
        mainLog('gpu:probe', 'error', 'h264_nvenc 在清单里但打不开，导出会退软编', {
          nvidia: nvidia.name,
          ffmpeg原话: nvencProbe.reason,
          可能原因: /nvenc API/i.test(nvencProbe.reason)
            ? 'ffmpeg 构建要求的 NVENC API 版本高于驱动 —— 换 FFmpeg 构建（见 ffmpeg.ts 的 PREFERRED_FFMPEG_DIRS）或升驱动'
            : /Frame Dimension/i.test(nvencProbe.reason)
              ? '探测画面小于 NVENC 最低分辨率（这是探测代码的 bug，不是机器的问题）'
              : '看上面的 ffmpeg 原话',
          详细过程: '见诊断报告的「代理编码器探测」分区'
        })
        mainCount('gpu.nvenc.openFailed')
      }

      let message = ''
      if (!binaries.ffmpeg) {
        message = '未找到 FFmpeg，导入和导出都不可用'
      } else if (hasNvenc && decodeOn) {
        message = `硬件加速：预览硬解 + 导出 NVENC（${nvidia.name ?? 'NVIDIA'}）`
      } else if (hasNvenc) {
        message = `导出 NVENC 可用（${nvidia.name ?? 'NVIDIA'}），预览硬解：${chromium.videoDecode}`
      } else if (decodeOn && canvasOn) {
        message = `预览硬件加速已开（解码 ${chromium.videoDecode}），导出将用软编`
      } else if (nvidia.hasNvidia && nvencListed) {
        // 这一条是「清单里有但打不开」，和「压根没有」要分开说，否则用户会去找错方向。
        // 不再替用户猜原因——日志里有 ffmpeg 原话，猜错了反而把人引向升驱动那条死路。
        message = `${nvidia.name} 已检测到，但 NVENC 打不开，导出将软编（原因见日志 gpu:probe）`
      } else if (nvidia.hasNvidia) {
        message = `${nvidia.name} 已检测到，但 FFmpeg 没有 NVENC，导出将软编`
      } else {
        message = `预览解码 ${chromium.videoDecode}，导出将使用软件编码`
      }

      const status: GpuStatus = {
        ...binaries,
        hasNvidia: nvidia.hasNvidia,
        nvidiaName: nvidia.name,
        hasNvenc,
        encoder,
        message,
        chromium
      }
      lastStatus = status
      mainLog('gpu:probe', 'info', '探测结论', {
        ffmpeg: binaries.ffmpeg,
        ffprobe: binaries.ffprobe,
        hasNvidia: nvidia.hasNvidia,
        hasNvenc,
        encoder,
        canvas: chromium.canvas,
        compositing: chromium.compositing,
        videoDecode: chromium.videoDecode,
        message
      })
      return status
    },
    { slowMs: 10_000 }
  )
}

registerDiagnosticsSection('GPU / 编解码能力', () => {
  if (!lastStatus) return '（本次会话还没探测过；渲染进程启动时会调 gpu:status）'
  const s = lastStatus
  return [
    `ffmpeg=${s.ffmpeg ?? '未找到'}`,
    `ffprobe=${s.ffprobe ?? '未找到'}`,
    `NVIDIA=${s.hasNvidia ? s.nvidiaName : '无'} NVENC=${s.hasNvenc} 导出编码器=${s.encoder}`,
    `Chromium canvas=${s.chromium.canvas} compositing=${s.chromium.compositing} decode=${s.chromium.videoDecode} raster=${s.chromium.rasterization} webgl=${s.chromium.webgl}`,
    `结论：${s.message}`
  ].join('\n')
})
