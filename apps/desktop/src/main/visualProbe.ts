import { existsSync } from 'node:fs'
import { basename } from 'node:path'
import { runFfmpeg } from './ffmpeg'
import { mainLog } from './fileLog'

/**
 * 画面变化有多大：判断一条视频是不是「镜头基本不切」的口播（素材识别按句子抽帧的前提）。
 *
 * 只解**关键帧**（`-skip_frame nokey`）、缩到 96 宽，读每个关键帧和上一个关键帧的 scene 分数。
 * 实测 4K 素材 75 秒 / 10 分钟都在 1–2 秒内跑完，不花 token。
 * 标定（本机素材）：单机位固定镜头（人脸近景、空镜）中位分数 0.02–0.04；
 * 混剪 / 带大量插入镜头的成片中位 0.11–0.13、每分钟有好几个 >0.3 的硬切。
 *
 * 只回原始统计，判不判成口播由渲染进程决定（那边还要看有没有人声）。
 */
export type VisualChangeRequest = { path: string; maxSec?: number }
export type VisualChangeResult = {
  ok: boolean
  message: string
  /** 读到的关键帧数 */
  keyframes: number
  /** 覆盖到的秒数（最后一个关键帧的时刻） */
  spanSec: number
  /** scene 分数的中位数 / 90 分位（0–1） */
  median: number
  p90: number
  /** 分数 > 0.3 的关键帧时刻（≈ 硬切） */
  cuts: number[]
}

const empty = (message: string): VisualChangeResult => ({ ok: false, message, keyframes: 0, spanSec: 0, median: 0, p90: 0, cuts: [] })

export async function probeVisualChange(request: VisualChangeRequest): Promise<VisualChangeResult> {
  const source = (request?.path ?? '').trim()
  if (!source || !existsSync(source)) return empty('素材文件不存在')
  const maxSec = Math.max(5, Math.min(1800, Math.round(request.maxSec ?? 600)))
  const scores: number[] = []
  const times: number[] = []
  let rest = ''
  const eat = (line: string): void => {
    const time = /pts_time:([0-9.]+)/.exec(line)
    if (time) times.push(Number(time[1]))
    const score = /lavfi\.scene_score=([0-9.]+)/.exec(line)
    if (score) scores.push(Number(score[1]))
  }
  try {
    await runFfmpeg(
      [
        '-hide_banner',
        '-nostdin',
        '-skip_frame',
        'nokey',
        '-i',
        source,
        '-t',
        String(maxSec),
        '-an',
        '-sn',
        '-dn',
        '-vf',
        "scale=96:-2,select='gte(scene\\,0)',metadata=print:key=lavfi.scene_score",
        '-f',
        'null',
        '-'
      ],
      // stderr 按块来，不是按行：攒成整行再解析
      (chunk) => {
        const lines = (rest + chunk).split(/\r?\n/)
        rest = lines.pop() ?? ''
        for (const line of lines) eat(line)
      },
      { tag: 'visualProbe', src: basename(source) }
    )
    if (rest) eat(rest)
  } catch (error) {
    mainLog('visualProbe', 'warn', '画面变化检测失败', { src: basename(source), detail: error instanceof Error ? error.message : String(error) })
    return empty('画面变化检测失败')
  }
  if (!scores.length) return empty('没读到关键帧')
  // 第一个关键帧没有「上一帧」，分数恒为 0，不参与统计
  const sorted = (scores.length > 1 ? scores.slice(1) : scores).sort((a, b) => a - b)
  const at = (p: number): number => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * p))] ?? 0
  // 第一个关键帧没有「上一帧」，它的分数没有意义
  const cuts = scores
    .map((score, index) => ({ score, time: times[index] ?? 0 }))
    .slice(1)
    .filter((item) => item.score > 0.3)
    .map((item) => Number(item.time.toFixed(2)))
  const result: VisualChangeResult = {
    ok: true,
    message: `读了 ${scores.length} 个关键帧`,
    keyframes: scores.length,
    spanSec: Number((times.length ? Math.max(...times) : 0).toFixed(2)),
    median: Number(at(0.5).toFixed(4)),
    p90: Number(at(0.9).toFixed(4)),
    cuts
  }
  mainLog('visualProbe', 'info', '画面变化检测', { src: basename(source), 关键帧: result.keyframes, 中位: result.median, P90: result.p90, 硬切: cuts.length })
  return result
}
