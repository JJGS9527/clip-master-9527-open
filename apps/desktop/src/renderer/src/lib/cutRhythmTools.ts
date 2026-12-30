/**
 * check_cut_rhythm：切镜节奏体检（只读）。算法在 cutRhythm.ts（纯函数），这里只取当前工程、整理参数。
 *
 * 为什么要程序量：模型自己数切点和镜头时长很不准（剪过几十刀之后，时间线上的片段、上层 B-roll、源帧连续的分割片段混在一起），
 * 而「比参考片快还是慢、哪一刀切断了词、判断句是不是被素材盖住」都需要逐帧对齐台词才判断得了。
 */
import type { AgentToolResult } from './agentTools'
import { analyzeCutRhythm } from './cutRhythm'
import { toolEditor as useEditor } from '../store'

export const CUT_RHYTHM_TOOL_NAMES = new Set(['check_cut_rhythm'])

const num = (v: unknown): number | undefined => {
  if (typeof v === 'number' && Number.isFinite(v)) return v
  if (typeof v === 'string' && v.trim() && Number.isFinite(Number(v))) return Number(v)
  return undefined
}

export function runCutRhythmTool(name: string, args: Record<string, unknown>): AgentToolResult | null {
  if (name !== 'check_cut_rhythm') return null
  const project = useEditor.getState().project
  const fromSec = num(args.fromSec)
  const toSec = num(args.toSec)
  if (fromSec !== undefined && toSec !== undefined && toSec <= fromSec) {
    return { content: JSON.stringify({ ok: false, message: `toSec（${toSec}）要大于 fromSec（${fromSec}）` }) }
  }
  const result = analyzeCutRhythm(project, {
    style: typeof args.style === 'string' ? args.style.trim() : undefined,
    fromSec,
    toSec,
    longest: num(args.longest),
    listCuts: args.listCuts === true || args.listCuts === 'true'
  })
  return { content: JSON.stringify(result) }
}
