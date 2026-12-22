/**
 * 讲解板整片效果的编排：把参数里的时间串（beats 卡片 / looks 换外观 / moves 镜头 / marks 标记）解析成场景表，
 * 算每张卡的版式（A 叠在人物上 / B 上卡下人 / C 全屏；白板风的卡是 WA / WB），
 * 以及「上卡下人的底色」「全屏底 + 人物小窗」这两种状态在某一刻展开了多少（相邻的同版式卡之间不收起）。
 */
import type { BoardCardId, BoardMarkId } from '@kb/project-schema'
import { BOARD_MARKS } from '@kb/project-schema'
import { clamp } from './fxCleanKit'
import { eInOut } from './fxBoardTheme'
import { boardCardId, isWhiteCard, layoutOf } from './fxBoardCards'
import { normalizeLook } from './fxBoardLooks'

export type Mode = 'SA' | 'SB' | 'SC' | 'WA' | 'WB'
export type Scene = { t: number; end: number; id: BoardCardId; raw: Record<string, unknown>; mode: Mode; media?: number; cell: number }
export type Move = { t: number; kind: 'push' | 'shake' | 'overview'; sec: number }
export type Mark = { t: number; id: BoardMarkId; where: string; text: string }
export type Look = { t: number; set: Record<string, string> }
export type Plan = { scenes: Scene[]; moves: Move[]; marks: Mark[]; looks: Look[] }

const MARK_IDS = new Set<string>(BOARD_MARKS.map(([id]) => id))
/** 加效果时（没经过编排工具）先放一套示例：干货风开场重话 → 分步指引 → 核心数字 → 结尾划重点 */
export const BOARD_DEMO_BEATS = [
  '0.2 {"id":"hook","fam":"studio","title":"装修先别急着**交定金**","note":"准备装修的看过来"}',
  '2.4 {"id":"steps","fam":"studio","title":"手机进水了，按这 **3** 步来","note":"数码急救","items":["立刻关机｜别再按键试开机","擦干后静置｜开口朝下放通风处","送修检测｜24 小时内处理最好"]}',
  '4.6 {"id":"number","fam":"studio","title":"一套小户型翻新，要多久","note":"小户型翻新","items":["工期=45 天","拆改","水电","★软装进场"],"source":"示例数据"}',
  '6.8 {"id":"end","fam":"studio","title":"新手学游泳，记住 **3** 件事","items":["先学憋气再学换气","每次下水先热身","不在深水区单独练"],"saveAt":1.2}'
].join('|')
/** 白板风的示例：顶部横幅（人物全屏）→ 便签阵 → 改写一笔 → 主题发散（整板运镜时镜头在三格之间移动） */
export const BOARD_DEMO_WHITE = [
  '0.2 {"id":"top-card","fam":"board","title":"问题**不在设备**","hlAt":0.6}',
  '2.2 {"id":"note-wall","fam":"board","title":"背单词的 **4 个小招**","items":[{"text":"每天固定时间","mark":"tick","at":0.3,"markAt":0.9},{"text":"例句比释义重要","at":0.5},{"text":"出声读","mark":"circle","at":0.7,"markAt":1.3},{"text":"隔天复习","at":0.9}],"stamp":{"text":"试过","at":1.4,"pos":"bl"}}',
  '4.6 {"id":"strike","fam":"board","title":"拍好照片的**诀窍**","items":[{"text":"换器材","at":0.2,"markAt":0.7},{"text":"+ 练构图","at":1.1},{"text":"诀窍从来不是换器材，而是多练构图","at":0.5}]}',
  '7.0 {"id":"mindmap","fam":"board","title":"好习惯","note":"少一样都难坚持","handAt":0.8,"items":[{"text":"容易开始","at":0.2},{"text":"看得见进步","at":0.4},{"text":"有人监督","at":0.6}]}'
].join('|')
const rec = (v: unknown): Record<string, unknown> => (v !== null && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {})
const txt = (x: unknown): string => (typeof x === 'string' ? x : '')
function timed<T>(raw: string, convert: (t: number, value: Record<string, unknown>) => T | null): T[] {
  return raw.split('|').flatMap((part) => {
    const m = /^\s*(\d+(?:\.\d+)?)\s+(\{.*\})\s*$/.exec(part)
    if (!m) return []
    try {
      const row = convert(Number(m[1]), rec(JSON.parse(m[2]!)))
      return row ? [row] : []
    } catch {
      return []
    }
  })
}
const cache = new Map<string, Plan>()
export function planOf(beats: string, looks: string, moves: string, marks: string, hold: number, dur: number): Plan {
  const key = JSON.stringify([beats, looks, moves, marks, hold, dur])
  const hit = cache.get(key)
  if (hit) return hit
  const rows = timed(beats, (t, d) => {
    const id = boardCardId(txt(d.id))
    return id ? { t, id, d } : null
  }).sort((a, b) => a.t - b.t)
  let cells = 0
  const scenes: Scene[] = rows.map((r, i) => {
    // 没写时长时：至少放到最后一条（按原话定的时刻）出来后 2 秒，别话没说完卡就收了
    const times: number[] = []
    for (const [k, v] of Object.entries(r.d)) if (/At$/.test(k) && typeof v === 'number') times.push(v)
    if (Array.isArray(r.d.items))
      for (const x of r.d.items) for (const k of ['at', 'markAt', 'out']) if (typeof rec(x)[k] === 'number') times.push(rec(x)[k] as number)
    const h = typeof r.d.hold === 'number' ? clamp(r.d.hold, 0.65, 18) : Math.max(hold, Math.min(16, Math.max(0, ...times) + 2))
    const end = Math.min(rows[i + 1]?.t ?? dur, r.t + h, dur)
    const items = Array.isArray(r.d.items) ? r.d.items.length : txt(r.d.items).split(/[；;]/).filter(Boolean).length
    const longSub = Array.isArray(r.d.items) && r.d.items.some((x) => (typeof x === 'string' ? (x.split(/[｜|]/)[1] ?? '') : txt(rec(x).sub)).length > 18)
    const L = layoutOf(r.id, txt(r.d.layout), items, longSub)
    const white = isWhiteCard(r.id)
    const mode: Mode = white ? (L === 'A' ? 'WA' : 'WB') : L === 'A' ? 'SA' : L === 'C' ? 'SC' : 'SB'
    return { t: r.t, end, id: r.id, raw: r.d, mode, media: typeof r.d.media === 'number' ? r.d.media : undefined, cell: mode === 'WB' ? cells++ : -1 }
  })
  const plan: Plan = {
    scenes,
    moves: timed<Move>(moves, (t, d) =>
      d.kind === 'push' || d.kind === 'shake' || d.kind === 'overview' ? { t, kind: d.kind, sec: typeof d.sec === 'number' ? clamp(d.sec, 0.3, 6) : d.kind === 'overview' ? 2.5 : 1 } : null
    ).sort((a, b) => a.t - b.t),
    marks: timed<Mark>(marks, (t, d) => (MARK_IDS.has(txt(d.id)) ? { t, id: d.id as BoardMarkId, where: txt(d.where), text: txt(d.text) } : null)),
    looks: timed<Look>(looks, (t, d) => ({
      t,
      set: normalizeLook(Object.fromEntries(Object.entries(d).flatMap(([k, v]) => (typeof v === 'string' ? [[k, v]] : typeof v === 'number' ? [[k, String(v)]] : []))))
    })).sort((a, b) => a.t - b.t)
  }
  if (cache.size >= 20) cache.delete(cache.keys().next().value!)
  cache.set(key, plan)
  return plan
}
/** 这一刻在显示的卡（下标），没有就 -1 */
export function sceneAt(p: Plan, t: number): number {
  for (let i = p.scenes.length - 1; i >= 0; i--) {
    const s = p.scenes[i]!
    if (s.t <= t + 1e-6) return t < s.end ? i : -1
  }
  return -1
}
/**
 * 某类版式（一组 mode）在 t 时刻展开了多少：0 收起 … 1 展开。相邻两张同类卡相隔不到 0.35 秒就当成一段，中间不收起。
 * 返回展开量、这一段的起止。
 */
export function openness(p: Plan, t: number, modes: ReadonlySet<Mode>, d = 0.42): { k: number; from: number; to: number } {
  const segs: Array<{ from: number; to: number }> = []
  for (const s of p.scenes) {
    if (!modes.has(s.mode)) continue
    const last = segs[segs.length - 1]
    if (last && s.t - last.to < 0.35) last.to = Math.max(last.to, s.end)
    else segs.push({ from: s.t, to: s.end })
  }
  const seg = segs.find((g) => t >= g.from && t < g.to)
  if (!seg) return { k: 0, from: -1, to: -1 }
  return { k: Math.min(eInOut((t - seg.from) / d), eInOut((seg.to - t) / d)), from: seg.from, to: seg.to }
}
export const ACTIVE = { SB: new Set<Mode>(['SB']), FILL: new Set<Mode>(['SC', 'WB']), SC: new Set<Mode>(['SC']), WB: new Set<Mode>(['WB']) }
