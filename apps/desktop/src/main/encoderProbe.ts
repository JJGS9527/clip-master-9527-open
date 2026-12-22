import { existsSync, rmSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { ffmpegEncoderList, resolveBinaries } from './ffmpeg'
import { mainError, mainLog, registerDiagnosticsSection } from './fileLog'
import { tempWorkDir } from './paths'
import { runLogged } from './runLog'

/**
 * 编码器可用性探测。
 *
 * 为什么必须实测：`ffmpeg -encoders` 只说「这个构建里编进了该编码器」，
 * **不代表它在这台机器上能打开**。实测本机踩过这些：
 * - h264_qsv：`Error creating a MFX session: -9`（没有可用的 Intel iGPU）
 * - h264_amf：`DLL amfrt64.dll failed to open`（没有 AMD 运行时）
 * - h264_nvenc：曾报 `Driver does not support the required nvenc API version. Required: 13.1 Found: 13.0`
 *   —— 那是 ffmpeg 构建选错了（master 按 13.1 头文件编译，要求驱动 ≥610），
 *   已通过换用 8.1 分支的构建解决，见 ffmpeg.ts 的 PREFERRED_FFMPEG_DIRS。
 * 它们都在 `-encoders` 清单里，全部打不开。只查清单的代码会一路失败到底。
 *
 * 除了「能不能打开」，还有「尺寸合不合法」这道坑，见下面的 PROBE_SIZE。
 *
 * 所以这里的判据是「真的编出几帧并写成文件」。结果缓存在内存里，一次会话只探一遍。
 */

export type VideoEncoderProfile = {
  codec: string
  /** 容器扩展名。必须和编码匹配，而且要是 Chromium 能解的（H.264 / VP8 / VP9）。 */
  ext: '.mp4' | '.webm'
  hardware: boolean
  label: string
  /** 质量/码率参数，按目标高度给。 */
  args: (height: number) => string[]
  /** 关键帧间隔控制。每种编码器写法不同，不能一套参数打天下。 */
  gopArgs: (gop: number) => string[]
}

/** 预览代理的码率：够看清就行，越低解码越快。 */
function previewBitrate(height: number): string {
  if (height <= 360) return '800k'
  if (height <= 540) return '1500k'
  if (height <= 720) return '2500k'
  return '4500k'
}

/**
 * 候选顺序：硬件编码在前（快），软件编码兜底（一定能用）。
 *
 * 注意这里**没有 mpeg4**：MPEG-4 Part 2 虽然 ffmpeg 能编，但 Chromium 解不了，
 * 拿它当代理等于预览直接黑屏。能进这张表的只有 H.264 / VP8 / VP9。
 */
export const PROXY_ENCODERS: VideoEncoderProfile[] = [
  {
    codec: 'h264_nvenc',
    ext: '.mp4',
    hardware: true,
    label: 'NVIDIA NVENC（硬件）',
    args: () => ['-preset', 'p4', '-rc', 'vbr', '-cq', '30', '-b:v', '0'],
    // nvenc 没有 sc_threshold，用它自己的 no-scenecut 关掉场景切换插帧
    gopArgs: (gop) => ['-g', String(gop), '-keyint_min', String(gop), '-no-scenecut', '1']
  },
  {
    codec: 'h264_qsv',
    ext: '.mp4',
    hardware: true,
    label: 'Intel Quick Sync（硬件）',
    args: () => ['-preset', 'veryfast', '-global_quality', '28'],
    gopArgs: (gop) => ['-g', String(gop), '-keyint_min', String(gop)]
  },
  {
    codec: 'h264_amf',
    ext: '.mp4',
    hardware: true,
    label: 'AMD AMF（硬件）',
    args: () => ['-quality', 'speed', '-rc', 'cqp', '-qp_i', '28', '-qp_p', '30'],
    gopArgs: (gop) => ['-g', String(gop), '-keyint_min', String(gop)]
  },
  {
    codec: 'h264_mf',
    ext: '.mp4',
    hardware: true,
    label: 'Windows MediaFoundation（硬件）',
    args: (height) => ['-b:v', previewBitrate(height)],
    gopArgs: (gop) => ['-g', String(gop)]
  },
  {
    codec: 'libx264',
    ext: '.mp4',
    hardware: false,
    label: 'libx264（软件）',
    args: () => ['-preset', 'veryfast', '-crf', '26'],
    // libx264 的场景切换开关在 x264-params 里，-sc_threshold 在新版 ffmpeg 已失效
    gopArgs: (gop) => ['-g', String(gop), '-keyint_min', String(gop), '-x264-params', 'scenecut=0']
  },
  {
    codec: 'libopenh264',
    ext: '.mp4',
    hardware: false,
    label: 'OpenH264（软件，LGPL 构建自带）',
    // OpenH264 只支持 Constrained Baseline，不显式写就会有一条 "change to UNSPECIFIC profile" 警告。
    // 这个 profile 没有 B 帧，对随机 seek 反而更友好，而且 Chromium 硬解支持最广。
    args: (height) => ['-b:v', previewBitrate(height), '-profile:v', 'constrained_baseline'],
    gopArgs: (gop) => ['-g', String(gop)]
  },
  {
    codec: 'libvpx',
    ext: '.webm',
    hardware: false,
    label: 'VP8 / libvpx（软件，最后兜底）',
    args: (height) => [
      '-b:v',
      previewBitrate(height),
      '-deadline',
      'realtime',
      '-cpu-used',
      '8',
      // 关掉 alt-ref 与前瞻，随机 seek 才便宜
      '-auto-alt-ref',
      '0',
      '-lag-in-frames',
      '0'
    ],
    gopArgs: (gop) => ['-g', String(gop), '-keyint_min', String(gop)]
  }
]

/** 探测过程留痕，进诊断报告——「为什么用了软编」要能解释。 */
const trace: string[] = []
let picked: VideoEncoderProfile | null = null
let probed = false

/**
 * 探测用的画面尺寸。
 *
 * 必须固定成一个**所有硬件编码器都接受**的尺寸，不能跟着目标档位缩小。
 * 硬件编码器有最小分辨率限制，低于它会在 InitializeEncoder 阶段失败：
 *   - NVENC H.264：最小 145x49
 *   - NVENC HEVC：最小 129x33
 * 之前这里是 `128x{64..128}`，宽度 128 < 145，于是 h264_nvenc 一律报
 * "InitializeEncoder failed: invalid param (8): Frame Dimension less than the minimum supported value."
 * 被误判成「这台机器不支持硬件编码」→ 全程退软编。
 *
 * 320x240 对所有候选都安全，而且 0.2 秒的黑场编起来只要几十毫秒，不值得为省这点时间冒风险。
 * 探测尺寸和实际使用尺寸无关：选中的 profile 之后照样用在任何档位上。
 */
const PROBE_SIZE = '320x240'

/** 真的编几帧看能不能成。写到临时文件（而不是 -f null），顺带验证容器。 */
async function canEncode(profile: VideoEncoderProfile, height: number): Promise<boolean> {
  const { ffmpeg } = await resolveBinaries()
  if (!ffmpeg) return false
  // 探测产物落在登记过的临时目录里，这样它一定会被启动清理扫到
  const target = join(tempWorkDir('kb-enc-probe'), `${profile.codec}-${Date.now()}${profile.ext}`)
  const args = [
    '-y',
    '-hide_banner',
    '-f',
    'lavfi',
    '-i',
    `color=black:s=${PROBE_SIZE}:r=25:d=0.2`,
    '-c:v',
    profile.codec,
    ...profile.args(height),
    ...profile.gopArgs(25),
    '-pix_fmt',
    'yuv420p',
    '-an',
    target
  ]
  const result = await runLogged(`enc:probe:${profile.codec}`, ffmpeg, args, {
    timeoutMs: 30_000,
    slowMs: 10_000,
    captureStdout: false,
    // 探测失败是正常流程（候选就是拿来试错的），不该记成 error
    failOnNonZero: false
  })
  let bytes = 0
  try {
    bytes = existsSync(target) ? statSync(target).size : 0
  } catch {
    /* 读不到就按 0 处理 */
  }
  try {
    if (existsSync(target)) rmSync(target, { force: true })
  } catch {
    /* 临时文件删不掉不影响判断 */
  }
  if (result.spawnError) {
    trace.push(`${profile.codec} 启不动：${result.spawnError}`)
    return false
  }
  if (result.code !== 0 || bytes <= 0) {
    // stderr 里第一条 [codec @ ...] 行基本就是根因（驱动版本、缺 DLL、没有 MFX 会话…）
    const reason =
      result.stderr
        .replace(/\r/g, '')
        .split('\n')
        .map((line) => line.trim())
        .find((line) => /^\[/.test(line) && !/^\[out#|^\[in#/.test(line)) ?? `退出码 ${result.code}`
    trace.push(`${profile.codec} 打不开：${reason.slice(0, 180)}`)
    return false
  }
  trace.push(`${profile.codec} 可用（${profile.label}，产物 ${bytes} 字节，${result.ms}ms）`)
  return true
}

/**
 * 挑一个这台机器上真正能用的编码器。
 * height 只影响探测时的码率参数，选中的 profile 之后可以用在任何档位上。
 */
export async function pickProxyEncoder(height: number): Promise<VideoEncoderProfile | null> {
  if (probed) return picked
  probed = true
  trace.length = 0
  trace.push(`探测时间 ${new Date().toISOString()}，探测档位 ${height}p`)
  const list = await ffmpegEncoderList()
  if (!list) {
    mainError('proxy:encoder', '读不到 ffmpeg 编码器清单，无法生成代理')
    trace.push('ffmpeg -encoders 读不到，放弃')
    return null
  }
  for (const profile of PROXY_ENCODERS) {
    if (!list.includes(profile.codec)) {
      trace.push(`${profile.codec} 不在这个 ffmpeg 构建里，跳过`)
      continue
    }
    if (await canEncode(profile, height)) {
      picked = profile
      mainLog('proxy:encoder', 'info', '代理编码器已选定（经过实测，不是只看清单）', {
        编码器: profile.codec,
        说明: profile.label,
        容器: profile.ext,
        硬件编码: profile.hardware,
        过程: trace
      })
      return picked
    }
  }
  mainError('proxy:encoder', '没有任何编码器能在这台机器上打开，代理无法生成', undefined, {
    过程: trace,
    提示:
      '预览会继续解原始素材（拖动会明显更慢）。常见原因：显卡驱动过旧导致硬件编码不可用，' +
      '而这个 ffmpeg 构建又没带软件 H.264 编码器（libx264 / libopenh264）'
  })
  return null
}

/** 换 ffmpeg 或换驱动后重新探测（诊断用，不在正常路径上调）。 */
export function resetEncoderProbe(): void {
  probed = false
  picked = null
  trace.length = 0
  mainLog('proxy:encoder', 'info', '编码器探测已重置，下次生成代理时会重新实测')
}

registerDiagnosticsSection('代理编码器探测', () => {
  const lines: string[] = []
  lines.push(picked ? `当前采用 ${picked.codec}（${picked.label}，容器 ${picked.ext}）` : '当前没有可用编码器')
  lines.push(`候选顺序 ${PROXY_ENCODERS.map((item) => item.codec).join(' → ')}`)
  lines.push('判据是「真的编几帧并写成文件」，不是只看 ffmpeg -encoders 清单')
  if (!trace.length) lines.push('（本次会话还没探测过）')
  else lines.push(...trace)
  return lines.join('\n')
})
