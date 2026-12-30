/**
 * 实验功能「Blender 角色唱歌」：Blender 里的 Rigify 角色站在舞台上唱一首歌（插件「角色主播」kb_character_host）。
 *
 * 一句话出片（make_blender_singer）：
 * 1. 歌词和表演：用户 / AI 给了歌词就用；没给就用 API 配置里的对话模型按要求写一首（顺带每句配表情、手势，定律动、景别、舞台）；
 * 2. 歌：本软件的音乐生成（本地 YuE2 等 / 云端），或者素材库里现成的歌（audioAssetId）；
 * 3. 歌词对齐（分离人声 + Qwen3 对齐器，逐字时间）+ AI 节拍 → 整理成表演方案（plan）；
 * 4. 主进程后台 Blender 按方案生成口型 / 表情 / 律动 / 手势 / 环绕运镜 / 舞台 → 渲染 → MP4（main/blenderSingerService.ts）；
 * 5. 成片导入素材库（place:true 才放上时间线）。
 *
 * plan_blender_singer 只做 1–3，把方案交回去：Blender 侧边栏的对话框通过 MCP 调它，拿到方案在打开着的 Blender 里直接生成动画。
 */
import { getTimeline } from '@kb/project-schema'
import { toolEditor as useEditor } from '../store'
import type { AgentToolResult } from './agentTools'
import { currentAgentModel } from './agentModelRef'
import { pickCapability } from './capabilityPick'
import { completeAssets } from './completeAsset'
import { experimentalOffMessage, isExperimentalOn } from './experimental'
import { pickModel } from './modelPick'
import { toolSignal } from './toolSignal'
import { clamp, fail, json, num, r2, str, type Raw } from './windowBeatKit'
import {
  SINGER_EXPRESSIONS,
  SINGER_GESTURES,
  SINGER_GROOVES,
  SINGER_SHOTS,
  SINGER_SPEEDS,
  SINGER_STAGES,
  type BlenderSingerLine,
  type BlenderSingerPlan,
  type BlenderSingerWord
} from '../../../shared/blenderSinger'

export const BLENDER_SINGER_TOOL_NAMES: ReadonlySet<string> = new Set(['make_blender_singer', 'plan_blender_singer', 'blender_singer_status', 'install_blender_singer'])
export type BlenderSingerDeps = { runTool: (name: string, rawArgs: string) => Promise<AgentToolResult> }

const parse = (r: AgentToolResult): Raw => {
  try {
    return JSON.parse(r.content) as Raw
  } catch {
    return { ok: false, message: r.content }
  }
}
const pick = <T extends string>(v: unknown, list: readonly T[]): T | undefined => (list.includes(v as T) ? (v as T) : undefined)
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : [])
const CJK = /[\u3400-\u9fff]/g
/** 唱多少「字」：中文按字，英文按元音组 */
const syllables = (s: string): number => Math.max(1, (s.match(CJK)?.length ?? 0) + (s.replace(CJK, '').match(/[aeiouy]+/gi)?.length ?? 0))
const normText = (s: string): string => s.replace(/[\s\p{P}\p{S}]/gu, '').toLowerCase()
const SECTION = /^\s*\[[^\]]*\]\s*$/

type LinePerf = { expression?: string; gesture?: string; side?: 'L' | 'R' | 'both' }
type Written = {
  title: string
  lyrics: string
  style: string
  perf: LinePerf[]
  groove?: string
  stage?: string
  shot?: string
  speed?: string
  note: string
}

/** 歌词里要唱的行（去掉 [verse] 这类段落标记） */
function singable(lyrics: string): string[] {
  return lyrics
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l && !SECTION.test(l))
}

// ── 1. 歌词 + 表演（大模型写）────────────────────────────────────────────

const WRITE_SYSTEM = [
  '你是流行歌曲词作者和舞台表演导演。按用户的要求写一首能唱的歌，并给台上的卡通角色（一个圆滚滚的秃顶胖大叔，戴眼镜，站在舞台中央唱，不走动）设计表演。',
  '只输出一个 JSON 对象，不要解释、不要代码块围栏。格式：',
  '{"title":"歌名","style":"给音乐模型的英文风格标签","groove":"idle|sway|bounce","stage":"concert|studio","shot":"full|medium|close","speed":"slow|normal|fast",',
  '"sections":[{"tag":"verse|chorus|bridge|outro","lines":[{"text":"一句歌词","expression":"","gesture":"","side":""}]}]}',
  '规则：',
  '- 歌词用用户说的语言（没说就中文），口语、好唱、押韵；每句 5–12 个字，句子里不要标点；2–4 段，副歌可以重复一次。',
  '- style 用英文逗号分隔的标签：曲风、人声性别（这个角色是男声 male vocal）、情绪、主奏乐器、速度（如 "Chinese pop, male vocal, warm, upbeat, acoustic guitar, 108 bpm"）。',
  `- expression 只能是 ${SINGER_EXPRESSIONS.join(' / ')} 之一或空串（smile 微笑 / laugh 开心大笑 / bliss 陶醉闭眼 / surprise 惊讶 / sad 难过 / angry 生气 / wink 眨眼 / pucker 嘟嘴）。`,
  `- gesture 只能是 ${SINGER_GESTURES.join(' / ')} 之一或空串（reach 单手前伸 / open 张开双臂 / chest 手放胸口 / raise 举手 / wave 挥手 / beat 随拍摆手）；side 是 L / R / both（open 用 both）。`,
  '- 不是每句都要动作：大约一半的句子 gesture 留空；副歌用大动作（open / raise / wave），抒情的句子用 chest、表情 bliss；同一个动作别连着用三句以上。',
  '- groove：抒情慢歌 idle 或 sway，一般流行 sway，欢快 / 舞曲 bounce。stage：热闹的歌 concert，安静温暖的 studio。'
].join('\n')

async function writeSong(prompt: string, durationSec: number): Promise<{ ok: true; w: Written } | { ok: false; message: string }> {
  const settings = await window.desktop.getApiSettings().catch(() => null)
  const model = pickModel(settings, { prefer: currentAgentModel() })
  if (!model) return { ok: false, message: '没有可用的对话模型写歌词：先到「API配置」里启用一家并填好密钥，或者直接给 lyrics' }
  const chars = Math.round(clamp(durationSec * 1.25, 30, 320))
  const user = `要求：${prompt}\n歌的长度大约 ${Math.round(durationSec)} 秒，唱词总共大约 ${chars} 个字（不算重复的副歌可以少一点）。`
  const reply = await window.desktop.agentChat({
    providerId: model.providerId,
    modelId: model.modelId,
    messages: [
      { role: 'system', content: WRITE_SYSTEM },
      { role: 'user', content: user }
    ],
    jsonOutput: true,
    thinking: false
  })
  if (!reply.ok) return { ok: false, message: `写歌词的模型请求失败：${reply.message}` }
  const text = (reply.content ?? '').trim()
  let raw: Raw
  try {
    raw = JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1)) as Raw
  } catch {
    return { ok: false, message: '写歌词的模型回的不是合法 JSON，再试一次或者直接给 lyrics' }
  }
  const out: string[] = []
  const perf: LinePerf[] = []
  for (const sec of arr(raw.sections)) {
    const s = sec as Raw
    const tag = str(s.tag).replace(/[^a-z]/gi, '') || 'verse'
    const lines = arr(s.lines)
    if (!lines.length) continue
    if (out.length) out.push('')
    out.push(`[${tag}]`)
    for (const ln of lines) {
      const l = ln as Raw
      const t = str(l.text).replace(/[，。！？、,.!?;；:：]+/g, ' ').trim()
      if (!t) continue
      out.push(t)
      perf.push({
        expression: pick(str(l.expression), SINGER_EXPRESSIONS),
        gesture: pick(str(l.gesture), SINGER_GESTURES),
        side: pick(str(l.side), ['L', 'R', 'both'] as const)
      })
    }
  }
  if (!perf.length) return { ok: false, message: '模型没写出歌词，再试一次或者直接给 lyrics' }
  return {
    ok: true,
    w: {
      title: str(raw.title) || '角色唱歌',
      lyrics: out.join('\n'),
      style: str(raw.style),
      perf,
      groove: pick(str(raw.groove), SINGER_GROOVES),
      stage: pick(str(raw.stage), SINGER_STAGES),
      shot: pick(str(raw.shot), SINGER_SHOTS),
      speed: pick(str(raw.speed), SINGER_SPEEDS),
      note: `歌词和表演由 ${model.modelName || model.modelId} 写`
    }
  }
}

/** 用户 / AI 直接给的表演：[{ line: 第几句（从 1 数）, expression, gesture, side }] */
function perfFromArgs(v: unknown, count: number): LinePerf[] | null {
  const list = arr(v)
  if (!list.length) return null
  const out: LinePerf[] = Array.from({ length: count }, () => ({}))
  for (const item of list) {
    const r = item as Raw
    const i = Math.round(num(r.line) ?? 0) - 1
    if (i < 0 || i >= count) continue
    out[i] = {
      expression: pick(str(r.expression), SINGER_EXPRESSIONS),
      gesture: pick(str(r.gesture), SINGER_GESTURES),
      side: pick(str(r.side), ['L', 'R', 'both'] as const)
    }
  }
  return out
}

// ── 2–3. 歌、对齐、节拍 → 方案 ──────────────────────────────────────────

function parseLrc(lrc: string): Array<{ t: number; text: string }> {
  const rows: Array<{ t: number; text: string }> = []
  for (const line of lrc.split(/\r?\n/)) {
    const m = /^\[(\d+):(\d+(?:\.\d+)?)\](.*)$/.exec(line.trim())
    if (!m) continue
    const text = (m[3] as string).trim()
    if (!text || SECTION.test(text)) continue
    rows.push({ t: Number(m[1]) * 60 + Number(m[2]), text })
  }
  return rows
}

/** 每一句开唱时间：对齐结果里按顺序找同一句；没对上的在前后对上的两句之间按字数插 */
function lineTimes(lines: string[], lrc: string | undefined, songSec: number): Array<{ start: number; matched: boolean }> {
  const times: Array<number | undefined> = lines.map(() => undefined)
  if (lrc) {
    const rows = parseLrc(lrc)
    let cur = 0
    lines.forEach((l, i) => {
      const key = normText(l)
      for (let j = cur; j < Math.min(rows.length, cur + 4); j += 1) {
        if (normText((rows[j] as { text: string }).text) === key) {
          times[i] = (rows[j] as { t: number }).t
          cur = j + 1
          return
        }
      }
    })
  }
  const intro = Math.min(6, Math.max(0.8, songSec * 0.06))
  const tail = Math.max(intro + 1, songSec - Math.min(6, songSec * 0.05))
  const known = times.map((t, i) => (t === undefined ? -1 : i)).filter((i) => i >= 0)
  return lines.map((_, i) => {
    if (times[i] !== undefined) return { start: times[i] as number, matched: true }
    const a = [...known].reverse().find((k) => k < i)
    const b = known.find((k) => k > i)
    const ta = a === undefined ? intro : (times[a] as number)
    const tb = b === undefined ? tail : (times[b] as number)
    const from = a === undefined ? 0 : a
    const to = b === undefined ? lines.length : b
    const wAll = lines.slice(from, to).reduce((s, l) => s + syllables(l), 0) || 1
    const wTo = lines.slice(from, i).reduce((s, l) => s + syllables(l), 0)
    return { start: ta + ((tb - ta) * wTo) / wAll, matched: false }
  })
}

type Prepared = {
  plan: BlenderSingerPlan
  notes: string[]
  songPath: string
  lyrics: string
  style: string
  title: string
}

async function preparePlan(args: Raw): Promise<{ ok: true; p: Prepared } | { ok: false; res: AgentToolResult }> {
  const notes: string[] = []
  const state = useEditor.getState()
  // 歌词 + 表演
  let lyrics = str(args.lyrics)
  let style = str(args.style)
  let title = str(args.title)
  let perf: LinePerf[] | null = null
  let written: Written | null = null
  const wantSec = clamp(num(args.durationSec) ?? 60, 20, 240)
  const prompt = str(args.prompt)
  if (!lyrics) {
    if (!prompt) return { ok: false, res: fail('给 prompt（想唱什么歌：主题、情绪、风格），或者直接给 lyrics（歌词）') }
    if (str(args.audioAssetId) || str(args.audioPath)) return { ok: false, res: fail('用现成的歌要给 lyrics（这首歌的歌词），对口型要用') }
    const w = await writeSong(prompt, wantSec)
    if (!w.ok) return { ok: false, res: fail(w.message) }
    written = w.w
    lyrics = written.lyrics
    style = style || written.style
    title = title || written.title
    perf = written.perf
    notes.push(written.note)
  }
  const lines = singable(lyrics)
  if (!lines.length) return { ok: false, res: fail('歌词里没有要唱的句子') }
  perf = perfFromArgs(args.performance, lines.length) ?? perf
  title = title || lines[0]?.slice(0, 12) || '角色唱歌'

  // 歌：现成的（素材库 / 文件）或者生成
  let songPath = ''
  const assetId = str(args.audioAssetId)
  if (assetId) {
    const asset = state.project.assets.find((a) => a.id === assetId)
    if (!asset) return { ok: false, res: fail(`素材库里没有音频「${assetId}」`) }
    songPath = asset.path
  } else if (str(args.audioPath)) {
    songPath = str(args.audioPath)
  } else {
    const picked = await pickCapability('music', { modelId: str(args.modelId) || undefined })
    if (!picked.ok)
      return {
        ok: false,
        res: fail(picked.message, { 现在能用的配乐模型: picked.available, 怎么办: '「API 配置 → audio.cpp（本地音频）」下载 YuE2-3B（12GB 显卡推荐 Q8_0），或配云端 MiniMax 音乐；也可以给 audioAssetId 用现成的歌 + lyrics' })
      }
    const tags = style || 'Chinese pop, male vocal, warm, upbeat, acoustic guitar, drums, 104 bpm'
    style = tags
    useEditor.getState().setStatus(`Blender 角色唱歌：生成歌曲（${picked.modelId}，要几分钟）…`)
    const r = picked.local
      ? await window.desktop.generateMusic({ lyrics, style: tags, modelId: picked.modelId, durationSec: Math.round(wantSec + 10), exactDuration: false, seed: num(args.seed) })
      : await window.desktop.generateCloudMusic({ providerId: picked.providerId, modelId: picked.modelId, lyrics, prompt: tags, instrumental: false })
    if (!r.ok || !r.path) return { ok: false, res: fail(`歌没生成出来：${r.message || '音乐模型没返回文件'}`, { 模型: `${picked.providerId}/${picked.modelId}`, 歌词: lyrics.split('\n') }) }
    songPath = r.path
    notes.push(`歌由 ${picked.modelId} 生成`)
  }
  const song = await window.desktop.blenderSingerPrepareAudio(songPath)
  if (!song.ok || !song.wav) return { ok: false, res: fail(song.message) }
  const songSec = song.durationSec ?? wantSec

  // 对齐：逐字时间 + 人声
  useEditor.getState().setStatus('Blender 角色唱歌：歌词对齐（分离人声 + 逐字对齐）…')
  let words: BlenderSingerWord[] | undefined
  let vocal: string | undefined
  let lrc: string | undefined
  if (args.align !== false) {
    const al = await window.desktop.alignLyrics({ audioPath: songPath, lyrics, separate: true })
    if (al.ok && al.lrc) {
      lrc = al.lrc
      words = al.words?.length ? al.words : undefined
      if (al.vocalPath && al.detail?.separated) {
        const v = await window.desktop.blenderSingerPrepareAudio(al.vocalPath)
        if (v.ok) vocal = v.wav
      }
      notes.push(`歌词对齐：${al.message}`)
    } else notes.push(`歌词对齐没做成（${al.message}），口型按字数估的时间，可能对不太准`)
  }
  const starts = lineTimes(lines, lrc, songSec)
  const planLines: BlenderSingerLine[] = lines.map((text, i) => {
    const s = (starts[i] as { start: number }).start
    const next = i + 1 < lines.length ? (starts[i + 1] as { start: number }).start : songSec
    let end = Math.min(next - 0.12, s + syllables(text) * 0.55 + 1.2)
    if (words?.length) {
      const mine = words.filter((w) => w.start >= s - 0.05 && w.start < next - 0.05)
      if (mine.length) end = Math.min(next - 0.05, Math.max(...mine.map((w) => w.end)) + 0.15)
    }
    return { text, start: r2(s), end: r2(Math.max(s + 0.4, end)) }
  })

  // 节拍
  useEditor.getState().setStatus('Blender 角色唱歌：找节拍…')
  let beats: number[] | undefined
  let bpm: number | undefined
  try {
    const { detectBeats } = await import('./beatDetect')
    const b = await detectBeats(window.desktop.toMediaUrl(songPath), { method: 'ai', sensitivity: 1, minInterval: 0.28, bpm: 120, path: songPath })
    if (b.ok && b.times.length >= 4) {
      beats = b.times.map((t) => r2(t))
      bpm = b.bpm
    } else notes.push(`没找到节拍（${b.message}），律动按 100 BPM`)
  } catch (error) {
    notes.push(`找节拍出错（${error instanceof Error ? error.message : String(error)}），律动按 100 BPM`)
  }

  // 成片时长：最后一句唱完留 4 秒尾奏（模型常常唱完还要奏很久）
  const lastEnd = planLines[planLines.length - 1]?.end ?? songSec
  const duration = args.trimTail === false ? songSec : Math.min(songSec, lastEnd + 4)
  if (duration < songSec - 3) notes.push(`歌 ${r2(songSec)} 秒，唱完后的 ${r2(songSec - duration)} 秒伴奏截掉了（trimTail:false 保留整首）`)

  // 表演：每句的表情 / 手势落到时间上
  let expressions: BlenderSingerPlan['expressions']
  let gestures: BlenderSingerPlan['gestures']
  if (perf) {
    expressions = []
    gestures = []
    const negative: Array<[number, number]> = []
    planLines.forEach((ln, i) => {
      const p = perf?.[i]
      if (!p) return
      if (p.expression) {
        expressions?.push({ name: p.expression, start: r2(ln.start - 0.15), end: r2((ln.end ?? ln.start + 2) + 0.4), weight: p.expression === 'bliss' ? 0.9 : 0.85 })
        if (p.expression === 'sad' || p.expression === 'angry') negative.push([ln.start - 0.6, (ln.end ?? ln.start) + 0.8])
      }
      if (p.gesture) {
        const prev = gestures?.[gestures.length - 1]
        const side = p.side ?? (p.gesture === 'open' ? 'both' : i % 2 ? 'L' : 'R')
        // 连着两句同一个动作：合成一段，手不在中间放下来
        if (prev && prev.name === p.gesture && prev.side === side && ln.start - prev.end < 1.2) prev.end = r2((ln.end ?? ln.start) + 0.35)
        else gestures?.push({ name: p.gesture, side, start: r2(ln.start + 0.1), end: r2((ln.end ?? ln.start + 2) + 0.35) })
      }
    })
    // 全程带一点微笑（难过 / 生气的句子那里让开，不然两种嘴角抵消）
    let from = 0
    for (const [a, b] of [...negative, [duration + 10, duration + 10] as [number, number]]) {
      if (a - from > 1) expressions.push({ name: 'smile', start: r2(from), end: r2(a), weight: 0.3, fade: 0.6 })
      from = Math.max(from, b)
    }
  }

  const W = state.project.width
  const H = state.project.height
  const portrait = str(args.orientation) === 'portrait' || (!str(args.orientation) && H > W * 1.1)
  const res: [number, number] = portrait ? [1080, 1920] : [1920, 1080]
  const fps = clamp(Math.round(num(args.fps) ?? Math.min(30, Math.max(24, state.project.fps || 24))), 12, 60)
  const plan: BlenderSingerPlan = {
    mode: 'singer',
    title,
    fps,
    duration: r2(duration),
    audio: songPath,
    song_wav: song.wav,
    ...(vocal ? { vocal_path: vocal } : {}),
    lyrics,
    lines: planLines,
    ...(words ? { words: words.map((w) => ({ text: w.text, start: r2(w.start), end: r2(w.end) })) } : {}),
    ...(beats ? { beats } : {}),
    ...(bpm ? { bpm: r2(bpm) } : {}),
    groove: { style: pick(str(args.groove), SINGER_GROOVES) ?? written?.groove ?? 'sway', energy: clamp(num(args.energy) ?? 0.7, 0.1, 1.2) },
    ...(expressions ? { expressions } : {}),
    ...(gestures ? { gestures } : {}),
    camera: {
      shot: pick(str(args.shot), SINGER_SHOTS) ?? written?.shot ?? 'medium',
      speed: pick(str(args.speed), SINGER_SPEEDS) ?? written?.speed ?? 'normal',
      direction: num(args.direction) === -1 ? -1 : 1
    },
    stage: pick(str(args.stage), SINGER_STAGES) ?? written?.stage ?? 'concert',
    render: { width: res[0], height: res[1], engine: str(args.engine3d) === 'CYCLES' ? 'CYCLES' : 'EEVEE', samples: clamp(Math.round(num(args.samples) ?? 32), 4, 512) },
    mouth_gain: clamp(num(args.mouth) ?? 1, 0.3, 1.6),
    seed: Math.round(num(args.seed) ?? 7)
  }
  return { ok: true, p: { plan, notes, songPath, lyrics, style, title } }
}

function planBrief(plan: BlenderSingerPlan): Raw {
  return {
    时长: `${plan.duration} 秒`,
    歌词句数: plan.lines.length,
    逐字时间: plan.words ? `${plan.words.length} 个字` : '没有（按字数估）',
    节拍: plan.beats ? `${plan.beats.length} 拍${plan.bpm ? `，约 ${Math.round(plan.bpm)} BPM` : ''}` : '没有（按 100 BPM）',
    律动: plan.groove?.style,
    景别: plan.camera?.shot,
    转速: plan.camera?.speed,
    舞台: plan.stage,
    手势: plan.gestures ? plan.gestures.map((g) => `${g.start}s ${g.name}${g.side ? `(${g.side})` : ''}`) : '插件自动安排',
    表情: plan.expressions ? plan.expressions.filter((e) => e.name !== 'smile').map((e) => `${e.start}s ${e.name}`) : '插件自动安排'
  }
}

// ── 工具 ──────────────────────────────────────────────────────────────

let cancelId = ''
export function cancelBlenderSingerRender(): void {
  if (cancelId) void window.desktop.blenderSingerCancel(cancelId)
}

async function planTool(args: Raw): Promise<AgentToolResult> {
  const got = await preparePlan(args)
  if (!got.ok) return got.res
  const { plan, notes, lyrics, style, title } = got.p
  const planPath = await window.desktop.blenderSingerSavePlan(plan)
  useEditor.getState().setStatus(`Blender 角色唱歌：方案好了（${plan.duration} 秒）`)
  return json({
    ok: true,
    message: `方案好了：《${title}》${plan.duration} 秒，${plan.lines.length} 句`,
    planPath,
    plan,
    歌名: title,
    歌词: lyrics.split('\n'),
    风格: style,
    概要: planBrief(plan),
    ...(notes.length ? { 说明: notes } : {}),
    下一步: '在 Blender 的「角色主播」面板里会直接用这份方案生成动画；要在软件里直接出片用 make_blender_singer（同样的参数）'
  })
}

async function makeTool(args: Raw, deps: BlenderSingerDeps): Promise<AgentToolResult> {
  const status = await window.desktop.blenderSingerStatus(str(args.blend) || undefined)
  if (!status.ok) return fail(`Blender 角色唱歌还不能用：${status.message}`, { 检查: status })
  const got = await preparePlan(args)
  if (!got.ok) return got.res
  const { plan, notes, lyrics, title } = got.p
  const planPath = await window.desktop.blenderSingerSavePlan(plan)
  const id = `singer-${Date.now()}`
  cancelId = id
  const stop = window.desktop.onBlenderSingerProgress((p) => {
    if (p.id === id) useEditor.getState().setStatus(`Blender 角色唱歌：${p.message}（${Math.round(p.percent * 100)}%）`)
  })
  const signal = toolSignal()
  const onAbort = (): void => void window.desktop.blenderSingerCancel(id)
  signal?.addEventListener('abort', onAbort, { once: true })
  let res
  try {
    res = await window.desktop.blenderSingerRender({ id, plan, blend: str(args.blend) || undefined, name: str(args.name) || title })
  } finally {
    signal?.removeEventListener('abort', onAbort)
    stop()
    cancelId = ''
  }
  if (!res.ok || !res.path) return fail(res.cancelled ? '出片已取消' : res.message, { 方案: planPath })
  // 成片导入素材库；place:true 才放上时间线
  const fps = Math.max(1, useEditor.getState().project.fps)
  const raw = await window.desktop.importMediaPaths([res.path], fps)
  const imported = await completeAssets(raw.assets, fps)
  if (!imported.length) return fail(`成片出好了但导入素材库失败：${raw.errors[0] ?? res.path}`, { 成片: res.path })
  const videoAsset = { ...imported[0], synthesized: 'video' as const }
  useEditor.getState().addAssets([videoAsset])
  let placedNote = '已导入素材库（没放上时间线；要放就 place_asset，或者下次传 place:true）'
  let clipId: string | undefined
  if (args.place === true) {
    const placed = parse(
      await deps.runTool('place_asset', JSON.stringify({ assetId: videoAsset.id, ...(num(args.startSec) !== undefined ? { mode: 'at', startSec: num(args.startSec) } : { mode: 'playhead' }) }))
    )
    clipId = str(placed.clipId) || undefined
    placedNote = placed.ok === false ? `已导入素材库，但放上时间线失败：${str(placed.message)}` : '已导入素材库并放上时间线'
  }
  useEditor.getState().setStatus(`Blender 角色唱歌出好了：${res.message}`)
  const start = clipId ? (getTimeline(useEditor.getState().project).clips.find((c) => c.id === clipId)?.startFrame ?? 0) / fps : 0
  return json({
    ok: true,
    message: `《${title}》出好了（${res.message}，用时 ${Math.round((res.ms ?? 0) / 1000)} 秒），${placedNote}`,
    成片: res.path,
    assetId: videoAsset.id,
    ...(clipId ? { 片段: clipId } : {}),
    歌词: lyrics.split('\n'),
    概要: planBrief(plan),
    方案: planPath,
    ...(notes.length ? { 说明: notes } : {}),
    ...(clipId
      ? { 抓帧: { timesSec: [1, (res.durationSec ?? 4) / 2, Math.max(1, (res.durationSec ?? 4) - 2)].map((x) => r2(start + x)), 看什么: '角色在画面里、嘴跟着唱、相机在绕着转、正面时头和眼睛看镜头' } }
      : {}),
    怎么改: '同一首歌重出：传 audioAssetId（或方案里的 audio 路径给 audioPath）+ 同样的 lyrics，换 shot / speed / groove / stage / performance；Blender 里打开角色文件，侧边栏「角色主播」→「导入方案」选上面的方案文件可以手动细调'
  })
}

/** agentTools 分派进来：不是这组工具返回 null */
export async function runBlenderSingerTool(name: string, args: Raw, deps: BlenderSingerDeps): Promise<AgentToolResult | null> {
  if (!BLENDER_SINGER_TOOL_NAMES.has(name)) return null
  if (!isExperimentalOn('blenderSinger')) return fail(`${experimentalOffMessage('blenderSinger')}。告诉用户怎么打开，别的工具替代不了它`)
  try {
    if (name === 'blender_singer_status') {
      const s = await window.desktop.blenderSingerStatus(str(args.blend) || undefined)
      return json({ ...s, 说明: s.ok ? '都齐了，可以 make_blender_singer' : '缺的东西告诉用户怎么装；装好再查一次' })
    }
    if (name === 'install_blender_singer') {
      useEditor.getState().setStatus('Blender 角色唱歌：正在把「角色主播」插件装进 Blender…')
      const r = await window.desktop.blenderSingerInstall(args.force === true)
      useEditor.getState().setStatus(r.message)
      return json(r)
    }
    if (name === 'plan_blender_singer') return await planTool(args)
    return await makeTool(args, deps)
  } catch (error) {
    return fail(`Blender 角色唱歌出错：${error instanceof Error ? error.message : String(error)}`)
  }
}
