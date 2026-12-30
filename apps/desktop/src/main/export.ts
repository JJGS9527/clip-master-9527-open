import { existsSync, statSync } from 'node:fs'
import { mkdir, rm, writeFile } from 'node:fs/promises'
import { basename, join } from 'node:path'

import {
  buildEncoderArgs,
  buildExportArgs,
  planFfmpegExport,
  reconcileSettings,
  type EncoderMode,
  type ExportSettings,
  type SoftwareCodec
} from '@kb/export-ffmpeg'
import type { Project } from '@kb/project-schema'
import { ffmpegEncoderList, runFfmpeg } from './ffmpeg'
import { mainCount, mainError, mainLog, mainSpan } from './fileLog'
import { tempStampDir } from './paths'

/**
 * 按这台机器上 ffmpeg 真有的编码器挑一个软件 H.264。
 *
 * libx264 更快更好，但它是 GPL 组件，LGPL 构建里不存在。
 * 本项目默认用 LGPL 构建，所以实际会落到 libopenh264。
 */
/**
 * 从 `ffmpeg -encoders` 的整段文本里抽出编码器名字。
 *
 * 不能用 `text.includes('libx264')` 这种子串判断做白名单：
 * `libvpx-vp9` 的描述行里也含 `libvpx`，会把两者搞混。
 */
export function availableCodecNames(encoderListText: string): string[] {
  const names: string[] = []
  for (const line of encoderListText.split(/\r?\n/)) {
    // 形如 ` V....D libopenh264          OpenH264 ...`
    const match = /^\s*[A-Z.]{6}\s+(\S+)/.exec(line)
    if (match) names.push(match[1])
  }
  return names
}

async function pickSoftwareCodec(): Promise<SoftwareCodec> {
  const list = (await ffmpegEncoderList()) ?? ''
  if (list.includes('libx264')) return 'libx264'
  if (list.includes('libopenh264')) return 'libopenh264'
  // 两个都没有：还是返回 libopenh264 让 ffmpeg 自己报错，
  // 但先留一条日志，否则只会看到一句 Unknown encoder
  mainCount('export.noSoftwareCodec')
  mainError('export', '这个 FFmpeg 构建里既没有 libx264 也没有 libopenh264，软件编码会失败', undefined, {
    提示: '换一个带软件 H.264 的构建，或确保硬件编码可用'
  })
  return 'libopenh264'
}

export type ExportRequest = {
  project: Project
  outputPath: string
  encoder: EncoderMode
  videoBitrate?: string
  mode?: 'auto' | 'ffmpeg' | 'frame'
  timelineId?: string
  /** 完整导出设置。给了就按它走；没给则退回 encoder/videoBitrate 那套旧入参 */
  settings?: ExportSettings
}

/**
 * ffmpeg 的进度行形如 `frame=  123 fps= 30 q=28.0 size= 1024kB time=00:00:04.10 ...`。
 * 提取出来节流打点：导出卡住时能看出「卡在第几秒」还是「压根没动」。
 */
function parseProgress(text: string): { frame?: number; timeSec?: number; speed?: string } | null {
  const frame = /frame=\s*(\d+)/.exec(text)?.[1]
  const time = /time=\s*(\d+):(\d+):(\d+(?:\.\d+)?)/.exec(text)
  const speed = /speed=\s*([\d.]+x)/.exec(text)?.[1]
  if (!frame && !time) return null
  return {
    frame: frame ? Number(frame) : undefined,
    timeSec: time ? Number(time[1]) * 3600 + Number(time[2]) * 60 + Number(time[3]) : undefined,
    speed
  }
}

/** 每个分段单独包一层进度打点，避免几万行进度全进日志。 */
function progressLogger(tag: string, onLog?: (line: string) => void): (text: string) => void {
  let lastAt = 0
  let lastFrame = 0
  let stalledReported = false
  return (text: string) => {
    onLog?.(text)
    const progress = parseProgress(text)
    if (!progress) return
    const now = Date.now()
    if (progress.frame !== undefined) {
      // 帧号不再增长说明真的卡住了，这比「慢」更值得单独报一条
      if (progress.frame === lastFrame && now - lastAt > 30_000 && !stalledReported) {
        stalledReported = true
        mainLog('export:progress', 'warn', `${tag} 进度停滞超过 30s`, {
          frame: progress.frame,
          timeSec: progress.timeSec
        })
      } else if (progress.frame !== lastFrame) {
        stalledReported = false
      }
      lastFrame = progress.frame
    }
    if (now - lastAt < 5000) return
    lastAt = now
    mainLog('export:progress', 'debug', `${tag} 进度`, {
      frame: progress.frame,
      timeSec: progress.timeSec ? Number(progress.timeSec.toFixed(2)) : undefined,
      speed: progress.speed
    })
  }
}

function fileSizeMB(path: string): number | undefined {
  try {
    return existsSync(path) ? Number((statSync(path).size / 1048576).toFixed(2)) : undefined
  } catch {
    return undefined
  }
}

export async function exportProject(
  request: ExportRequest,
  onLog?: (line: string) => void
): Promise<void> {
  return mainSpan(
    'export:project',
    async () => {
      if (request.mode === 'frame') {
        // 逐帧导出确实存在了，但它跨进程：画面在渲染进程画、编码在主进程。
        // 所以入口不是这里，而是 export:composite-begin / -frame / -finish 那一组通道。
        mainLog('export', 'warn', '请求了逐帧导出，但这条函数只负责 FFmpeg 快路径', {
          正确入口: 'export:composite-begin（导出弹窗里的「完整合成」）'
        })
        throw new Error('逐帧导出请走「完整合成」导出（导出弹窗里选），这条路径只做 FFmpeg 快拼接')
      }

      const plan = planFfmpegExport(
        request.project,
        request.encoder,
        request.videoBitrate,
        request.timelineId
      )
      /**
       * 参数有两条来源：
       * - 新的完整 settings（导出弹窗给的）：容器/分辨率/缩放/帧率/码率模式/音频全都生效
       * - 旧的 encoder + videoBitrate：给还没迁移的调用方（AI 的 export_video 工具）兜底
       */
      const available = await ffmpegEncoderList()
      const settings = request.settings
        ? reconcileSettings(request.settings, availableCodecNames(available))
        : null
      if (request.settings?.pixelFormat === 'yuv444p' && settings?.pixelFormat !== 'yuv444p') {
        throw new Error('可用编码器不支持所选的 4:4:4 色度，未导出。请切换编码器或改用 4:2:0。')
      }
      if (request.settings?.rateMode === 'constqp' && settings?.rateMode !== 'constqp') {
        throw new Error('当前编码器已不可用，不能按固定量化模式导出。请重新选择编码器或码率模式。')
      }
      const resolved = {
        // 分辨率此前完全没生效（plan.width/height 算了没人用），现在由 settings 决定，
        // 没给 settings 时退回工程尺寸 —— 至少让输出跟工程画幅一致，而不是跟素材
        width: settings?.width ?? plan.width,
        height: settings?.height ?? plan.height,
        fps: settings?.fps ?? plan.fps
      }
      const softwareCodec = await pickSoftwareCodec()
      const compiled = settings ? buildExportArgs(settings, resolved) : null
      const encoderArgs = compiled?.videoArgs ?? buildEncoderArgs(plan.encoder, plan.videoBitrate, softwareCodec)
      const audioArgs = compiled?.audioArgs ?? ['-c:a', 'aac', '-b:a', '192k']
      const scaleFilter = compiled?.filter ?? ''
      const outputFps = compiled?.fps ?? plan.fps
      // 分段的容器必须和最终输出一致：concat demuxer 走 -c copy，
      // 用 mp4 分段去拼 webm 会直接失败
      const partExt = settings?.container ?? 'mp4'
      const totalSec = plan.clips.reduce((sum, clip) => sum + clip.durationSec, 0)

      /** 每个分段共用的一段参数：滤镜 + 帧率 + 视频 + 音频 */
      const encodeArgsFor = (outPath: string): string[] => [
        ...(scaleFilter ? ['-vf', scaleFilter] : []),
        '-r',
        String(outputFps),
        ...encoderArgs,
        ...audioArgs,
        outPath
      ]

      // 导出计划是整条链路的分界点：往前查是时间线/工程数据问题，往后查是 ffmpeg 问题
      mainLog('export', 'info', '导出计划已生成', {
        输出: request.outputPath,
        时间线: request.timelineId ?? request.project.activeTimelineId,
        请求编码器: request.encoder,
        实际编码器: plan.encoder,
        软编编码器: plan.encoder === 'software' ? softwareCodec : '(未使用)',
        码率: plan.videoBitrate,
        // 有 settings 时这几项才真的生效，出问题时先看这里对不对
        容器: settings?.container ?? '(旧入参，跟输出扩展名)',
        输出尺寸: `${resolved.width}x${resolved.height}`,
        缩放方式: settings?.scaleMode ?? '(未缩放)',
        输出帧率: outputFps,
        视频编码: settings?.videoCodec ?? '(旧入参)',
        码率模式: settings?.rateMode ?? '(旧入参)',
        质量值: settings?.rateMode === 'quality' || settings?.rateMode === 'constqp' ? settings.quality : undefined,
        音频: settings ? `${settings.audioCodec} ${settings.audioBitrate} ${settings.audioSampleRate}Hz ${settings.audioChannels}ch` : 'aac 192k',
        缩放滤镜: scaleFilter || '(无)',
        fps: plan.fps,
        分段数: plan.clips.length,
        总时长秒: Number(totalSec.toFixed(3)),
        编码器参数: encoderArgs.join(' ')
      })
      if (request.encoder !== plan.encoder) {
        // 请求 nvenc 但计划落到 software 说明被降级了，用户会觉得「怎么这么慢」
        mainLog('export', 'warn', `编码器被降级：${request.encoder} → ${plan.encoder}`)
        mainCount('export.encoder.downgraded')
      }
      if (!plan.clips.length) {
        mainCount('export.emptyPlan')
        mainError('export', '导出计划里没有任何片段，产出会是空文件', undefined, {
          时间线: request.timelineId,
          工程片段数: request.project.timelines.reduce((sum, tl) => sum + tl.clips.length, 0)
        })
      }
      for (const [index, clip] of plan.clips.entries()) {
        mainLog('export', 'debug', `分段 ${index + 1}/${plan.clips.length}`, {
          输入: basename(clip.inputPath),
          path: clip.inputPath,
          起点秒: Number(clip.startSec.toFixed(3)),
          时长秒: Number(clip.durationSec.toFixed(3)),
          输入存在: existsSync(clip.inputPath)
        })
        if (!existsSync(clip.inputPath)) {
          // 素材被移动/删除是导出失败的头号原因，提前点名比让 ffmpeg 报 No such file 清楚
          mainError('export', '分段素材文件不存在，这一段一定会失败', undefined, {
            index,
            path: clip.inputPath
          })
          mainCount('export.missingInput')
        }
      }

      const workDir = tempStampDir('kb-export')
      await mkdir(workDir, { recursive: true })
      mainLog('export', 'debug', '临时目录已建', { workDir })

      try {
        if (plan.clips.length === 1) {
          const clip = plan.clips[0]
          await mainSpan(
            'export:single',
            () =>
              runFfmpeg(
                [
                  '-y',
                  '-ss',
                  clip.startSec.toFixed(3),
                  '-t',
                  clip.durationSec.toFixed(3),
                  '-i',
                  clip.inputPath,
                  ...encodeArgsFor(request.outputPath)
                ],
                progressLogger('单段导出', onLog),
                { 阶段: '单段导出', 输入: clip.inputPath, 输出: request.outputPath }
              ),
            { slowMs: 300_000, data: { 时长秒: clip.durationSec } }
          )
          mainLog('export', 'info', '单段导出完成', {
            输出: request.outputPath,
            大小MB: fileSizeMB(request.outputPath)
          })
          return
        }

        const parts: string[] = []
        for (const [index, clip] of plan.clips.entries()) {
          const partPath = join(workDir, `part-${String(index).padStart(3, '0')}.${partExt}`)
          await mainSpan(
            'export:part',
            () =>
              runFfmpeg(
                [
                  '-y',
                  '-ss',
                  clip.startSec.toFixed(3),
                  '-t',
                  clip.durationSec.toFixed(3),
                  '-i',
                  clip.inputPath,
                  ...encodeArgsFor(partPath)
                ],
                progressLogger(`分段 ${index + 1}/${plan.clips.length}`, onLog),
                { 阶段: '分段导出', index, 输入: clip.inputPath, 输出: partPath }
              ),
            { slowMs: 300_000, data: { index, 时长秒: clip.durationSec } }
          )
          mainLog('export', 'debug', `分段 ${index + 1} 完成`, {
            part: basename(partPath),
            大小MB: fileSizeMB(partPath)
          })
          parts.push(partPath)
        }

        const listPath = join(workDir, 'concat.txt')
        const listBody = parts.map((file) => `file '${file.replace(/\\/g, '/').replace(/'/g, "'\\''")}'`).join('\n')
        await writeFile(listPath, listBody, 'utf8')
        mainLog('export', 'info', '开始拼接分段', { 分段数: parts.length, listPath })
        await mainSpan(
          'export:concat',
          () =>
            runFfmpeg(
              ['-y', '-f', 'concat', '-safe', '0', '-i', listPath, '-c', 'copy', request.outputPath],
              progressLogger('拼接', onLog),
              { 阶段: '拼接', 分段数: parts.length, 输出: request.outputPath }
            ),
          { slowMs: 120_000 }
        )
        mainLog('export', 'info', '多段导出完成', {
          输出: request.outputPath,
          分段数: parts.length,
          大小MB: fileSizeMB(request.outputPath)
        })
      } finally {
        // 清理失败会持续占磁盘，之前是完全静默的
        try {
          await rm(workDir, { recursive: true, force: true })
          mainLog('export', 'debug', '临时目录已清理', { workDir })
        } catch (error) {
          mainError('export', '临时目录清理失败，磁盘上会残留分段文件', error, { workDir })
          mainCount('export.tmpCleanupFailed')
        }
      }
    },
    { slowMs: 600_000, data: { 输出: basename(request.outputPath) } }
  )
}
