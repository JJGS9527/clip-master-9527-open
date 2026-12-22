/**
 * 联网视频素材的内容体检 + 裁剪（录屏 / yt-dlp / 直链下载回来的每一段都过一遍）。
 *
 * 判断逻辑在 footageScan.ts（纯函数）；这里负责用 ffmpeg 抽灰度小图、按结果把文件裁成干净的那一段。
 * 见 footageScan.ts 文件头：之前录进了 YouTube 片尾推荐、自动播放的下一条视频的色板，直接上了时间线。
 */
import { spawn } from 'node:child_process'
import { existsSync, statSync } from 'node:fs'
import { rename, rm } from 'node:fs/promises'
import { pickProxyEncoder, type VideoEncoderProfile } from './encoderProbe'
import { resolveBinaries } from './ffmpeg'
import { mainCount, mainLog } from './fileLog'
import { runLogged } from './runLog'
import { captionLikeFrame, planKeep, scanGrayFrames, type KeepPlan } from './footageScan'

const GRID_W = 96
const GRID_H = 54
const GRID_FPS = 5
/** 字幕带子：1080p 录屏的最下面 16%（173 像素高）缩到 1/3，笔画还分得清 */
const BAND_W = 640
const BAND_H = 58
const BAND_FPS = 2

/** 成片素材的编码参数（录屏、裁剪共用）：画质比预览代理高，速度要跟得上实时 30 帧 */
export function footageEncodeArgs(profile: VideoEncoderProfile): string[] {
  switch (profile.codec) {
    case 'h264_nvenc':
      return ['-preset', 'p4', '-tune', 'hq', '-rc', 'vbr', '-cq', '20', '-b:v', '0']
    case 'h264_qsv':
      return ['-preset', 'faster', '-global_quality', '22']
    case 'h264_amf':
      return ['-quality', 'speed', '-rc', 'cqp', '-qp_i', '20', '-qp_p', '22']
    case 'h264_mf':
      return ['-b:v', '12M']
    case 'libx264':
      return ['-preset', 'veryfast', '-crf', '20']
    case 'libopenh264':
      return ['-b:v', '10M', '-profile:v', 'constrained_baseline']
    default:
      return ['-b:v', '8M', '-deadline', 'realtime', '-cpu-used', '8']
  }
}

/** ffmpeg 解码成灰度小图，逐帧切开（footageOverlay 认台标也用它） */
export async function grayFrames(path: string, vf: string, w: number, h: number, timeoutMs = 60_000): Promise<Uint8Array[]> {
  const { ffmpeg } = await resolveBinaries()
  if (!ffmpeg) return []
  return new Promise((resolve) => {
    const child = spawn(ffmpeg, ['-hide_banner', '-loglevel', 'error', '-i', path, '-an', '-vf', `${vf},scale=${w}:${h}:flags=area,format=gray`, '-f', 'rawvideo', 'pipe:1'], {
      windowsHide: true
    })
    const chunks: Buffer[] = []
    let size = 0
    let settled = false
    const timer = setTimeout(() => child.kill('SIGKILL'), timeoutMs)
    child.stdout.on('data', (chunk: Buffer) => {
      // 上限：60 秒 × 5 帧 × 96×54 ≈ 1.5MB，再大说明传错了文件
      if (size < 32 * 1024 * 1024) {
        chunks.push(chunk)
        size += chunk.length
      }
    })
    child.stderr.on('data', () => undefined)
    const done = (): void => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      const all = Buffer.concat(chunks)
      const frame = w * h
      const out: Uint8Array[] = []
      for (let offset = 0; offset + frame <= all.length; offset += frame) out.push(new Uint8Array(all.subarray(offset, offset + frame)))
      resolve(out)
    }
    child.on('error', done)
    child.on('close', done)
  })
}

export type FootageCheck = KeepPlan & {
  durationSec: number
  /** 有字幕的抽样帧占比（只在 captions:true 时算） */
  captionShare?: number
}

/**
 * 体检一个视频文件：哪一段能用、有没有片尾推荐 / 黑场 / 空白 / 字幕。
 * recording：是不是 YouTube 录屏（录屏里出现片尾推荐 = 后面全是别的东西，整条尾巴都不要）。
 */
export async function checkFootage(path: string, options: { recording: boolean; captions?: boolean }): Promise<FootageCheck> {
  const frames = await grayFrames(path, `fps=${GRID_FPS}`, GRID_W, GRID_H)
  const scan = scanGrayFrames(frames, GRID_W, GRID_H, GRID_FPS)
  const plan = planKeep(scan, { recording: options.recording })
  let captionShare: number | undefined
  if (options.captions) {
    // 字幕在画面最下面 16%（控制条藏起来以后 YouTube 把字幕放在这里）
    const band = await grayFrames(path, `fps=${BAND_FPS},crop=iw:ih*0.16:0:ih*0.84`, BAND_W, BAND_H)
    if (band.length) captionShare = band.filter((px) => captionLikeFrame(px, BAND_W, BAND_H)).length / band.length
  }
  mainLog('webMedia', 'info', '视频素材体检', {
    file: path.split(/[\\/]/).pop(),
    秒: Number(scan.durationSec.toFixed(1)),
    留下: plan.keep ? `${plan.keep.fromSec.toFixed(1)}–${plan.keep.toSec.toFixed(1)}` : '(无)',
    片尾推荐: plan.endscreenAt,
    字幕帧占比: captionShare,
    说明: plan.notes
  })
  return { ...plan, durationSec: scan.durationSec, ...(captionShare !== undefined ? { captionShare } : {}) }
}

/**
 * 把文件裁成 keep 这一段（顺手去黑边），写成新文件后替换原文件。
 * 重新编码（帧级精确；流复制只能切在关键帧上，会多出或少掉零点几秒）。
 * 扩展名可能变（webm → mp4），返回最终路径；没有编码器 / 编码失败返回 null，原文件不动。
 */
export async function trimFootageTo(
  path: string,
  keep: { fromSec: number; toSec: number },
  /** 裁切 / 滤镜：单输入单输出的 -vf（去黑边的 crop，或者 overlayScan 拼的去台标滤镜图） */
  crop = '',
  /** 输出到哪（不含扩展名，扩展名按编码器定）；不传 = 原地替换 */
  outStem?: string,
  /** 输出到别处时保留原文件（时间线上的素材换副本：撤销还要用原文件） */
  options: { keepSource?: boolean } = {}
): Promise<{ path: string; durationSec: number } | null> {
  const { ffmpeg } = await resolveBinaries()
  const profile = await pickProxyEncoder(1080)
  if (!ffmpeg || !profile) return null
  const dot = path.lastIndexOf('.')
  const stem = outStem ?? (dot > 0 ? path.slice(0, dot) : path)
  const target = `${stem}.trim${profile.ext}`
  const length = Math.max(0.2, keep.toSec - keep.fromSec)
  const filters = [crop, 'format=yuv420p'].filter(Boolean).join(',')
  const run = await runLogged(
    'webmedia:trim',
    ffmpeg,
    [
      '-hide_banner',
      '-loglevel',
      'error',
      '-y',
      '-ss',
      keep.fromSec.toFixed(3),
      '-i',
      path,
      '-t',
      length.toFixed(3),
      '-vf',
      filters,
      '-c:v',
      profile.codec,
      ...footageEncodeArgs(profile),
      ...(profile.ext === '.mp4' ? ['-c:a', 'aac', '-b:a', '128k', '-movflags', '+faststart'] : ['-an']),
      target
    ],
    { timeoutMs: 180_000, captureStdout: false, data: { from: keep.fromSec, length, crop } }
  )
  if (!run.ok || !existsSync(target) || statSync(target).size < 2048) {
    await rm(target, { force: true }).catch(() => undefined)
    mainCount('webMedia.trim.failed')
    return null
  }
  const final = `${stem}${profile.ext}`
  if (final !== path && !options.keepSource) await rm(path, { force: true }).catch(() => undefined)
  await rm(final, { force: true }).catch(() => undefined)
  await rename(target, final)
  return { path: final, durationSec: length }
}
