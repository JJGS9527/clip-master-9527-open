/**
 * 旁人说话检测工具 find_other_speakers（技能「去掉旁人说话」，slug other-speakers）。
 *
 * 只有用户要求时才用：大部分单人口播不会录进别人的声音，平常的转写、粗剪、字幕都不跑它（用户 2026-12-10 定）。
 * 单人口播里混进了镜头外的人说话（提词、导演喊、旁边的人插话）时，软件原来会把这些当成口播内容：出字幕、进编排、粗剪也留着。
 *
 * 做法（两种一起，method 可以只用一种）：
 * 1. 听声音：主进程 sherpa-onnx 说话人分离（window.desktop.speakerDiarize），把声音分成几个说话人；
 * 2. 看嘴：五官识别（478 点，每秒 5 帧，window.desktop.faceMeshTrack）量画面里的人嘴有没有在动（上下唇内侧距离 ÷ 脸高，0.6 秒窗口里的起伏）；
 * 3. 每个词：嘴看得清时按嘴定（嘴在动 = 主讲人，嘴一直闭着 = 别人）；嘴看不清（没脸、转头）按它那个说话人整体的判断定
 *    （这个说话人的词里大多数嘴在动 = 主讲人）。只有声音没有嘴时，说话时间最长的那个人算主讲人。
 * 4. 结果写进转写：每个词 speaker = main / other（转写的 otherSpeakers 记摘要）。标成 other 的词不出字幕、不进编排（agentTools 的 speechRunCues）。
 *    mode = cut 时再把别人说的那几段从时间线上剪掉（removeTalkingRanges，自动靠拢）。
 *
 * 实测（2026-12-10，Video 9 6 分 20 秒竖屏）：听声音约 67 秒（CPU 8 线程），看嘴约 28 秒，两个同时跑。
 */
import { clipEndFrame, getTimeline, type Asset, type AssetTranscript, type Clip } from '@kb/project-schema'
import { parseFaceMeshFile } from '@kb/preview-engine'
import { toolEditor as useEditor } from '../store'
import type { AgentToolResult } from './agentTools'
import { fail, json, r2, str, type Raw } from './windowBeatKit'

export const OTHER_SPEAKER_TOOL_NAMES: ReadonlySet<string> = new Set(['find_other_speakers'])

type Word = AssetTranscript['words'][number]
type Method = 'voice' | 'mouth' | 'both'
type Seg = { startMs: number; endMs: number; speaker: number }
type Mouth = { times: number[]; act: Array<number | null>; seen: number }

/** 时间线上用这条素材的片段（主画面那条轨；选中的优先） */
function hostClips(clipId: string): { asset: Asset; clips: Clip[] } | { error: string } {
  const state = useEditor.getState()
  const project = state.project
  const tl = getTimeline(project)
  const pickId = clipId || state.selectedClipId || ''
  const talk = (c: Clip): boolean => {
    const a = project.assets.find((x) => x.id === c.assetId)
    return Boolean(a && (a.kind === 'video' || a.kind === 'audio') && a.transcript?.words?.length)
  }
  let seed = tl.clips.find((c) => c.id === pickId && talk(c))
  if (!seed && clipId) return { error: '指定的片段不存在或没有转写，请重新选择口播片段' }
  if (!seed) {
    // 没点名：带转写、在时间线上最长的那条素材
    const byAsset = new Map<string, number>()
    for (const c of tl.clips) if (talk(c)) byAsset.set(c.assetId, (byAsset.get(c.assetId) ?? 0) + (clipEndFrame(c) - c.startFrame))
    const best = [...byAsset.entries()].sort((a, b) => b[1] - a[1])[0]?.[0]
    seed = tl.clips.find((c) => c.assetId === best)
  }
  if (!seed) return { error: '时间线上没有带转写的口播片段：先把口播放上时间线并 transcribe_media' }
  const asset = project.assets.find((a) => a.id === seed!.assetId) as Asset
  const clips = clipId ? [seed] : tl.clips.filter((c) => c.assetId === asset.id && c.trackId === seed!.trackId).sort((a, b) => a.startFrame - b.startFrame)
  return { asset, clips }
}

/** 看嘴：每秒 5 帧的 478 点 → 每帧张嘴度在 0.6 秒窗口里的起伏（标准差，按脸高归一） */
async function mouthOf(asset: Asset, durSec: number): Promise<Mouth | { error: string }> {
  if (asset.kind !== 'video') return { error: '素材没有画面' }
  const res = await window.desktop.faceMeshTrack({ jobId: `spk-${asset.id}-${Date.now()}`, path: asset.path, assetId: asset.id, startSec: 0, endSec: Math.max(0.5, durSec), fps: 5 })
  if (!res.ok) return { error: res.message }
  const buf = await (await fetch(window.desktop.toMediaUrl(res.path))).arrayBuffer()
  const file = parseFaceMeshFile(buf)
  if (!file) return { error: '五官点文件读不出来' }
  const { count, points } = file.header
  const times = file.header.times?.length === count ? file.header.times : Array.from({ length: count }, (_, i) => res.t0 + i / Math.max(1, file.header.fps))
  const open: Array<number | null> = []
  let seen = 0
  for (let i = 0; i < count; i += 1) {
    if (file.weights[i]! < 128) { open.push(null); continue }
    const o = i * points * 2
    const P = (k: number): [number, number] => [file.coords[o + k * 2]!, file.coords[o + k * 2 + 1]!]
    const d = (a: number, b: number): number => { const p = P(a); const q = P(b); return Math.hypot(p[0] - q[0], p[1] - q[1]) }
    const face = d(10, 152)
    open.push(face > 1 ? d(13, 14) / face : null)
    seen += 1
  }
  const fps = count > 1 ? (count - 1) / Math.max(0.1, times[count - 1]! - times[0]!) : 5
  const r = Math.max(1, Math.round(fps * 0.3))
  const act = open.map((_, i) => {
    const w = open.slice(Math.max(0, i - r), i + r + 1).filter((x): x is number => x !== null)
    if (w.length < 2) return null
    const m = w.reduce((s, x) => s + x, 0) / w.length
    return Math.sqrt(w.reduce((s, x) => s + (x - m) ** 2, 0) / w.length)
  })
  return { times, act, seen }
}
/** 一个时间段里嘴的动作：均值；看不清（没脸的帧多于一半）返回 null */
function mouthIn(m: Mouth, a: number, b: number): number | null {
  let sum = 0
  let n = 0
  let all = 0
  for (let i = 0; i < m.times.length; i += 1) {
    const t = m.times[i]!
    if (t < a - 0.1 || t > b + 0.1) continue
    all += 1
    const v = m.act[i]
    if (v === null || v === undefined) continue
    sum += v
    n += 1
  }
  return n && n * 2 >= all ? sum / n : null
}

export async function runOtherSpeakerTool(name: string, args: Raw): Promise<AgentToolResult | null> {
  if (name !== 'find_other_speakers') return null
  const mode = (['check', 'cut', 'keep'].includes(str(args.mode)) ? str(args.mode) : 'check') as 'check' | 'cut' | 'keep'
  const method = (['voice', 'mouth', 'both'].includes(str(args.method)) ? str(args.method) : 'both') as Method
  const found = hostClips(str(args.clipId))
  if ('error' in found) return fail(found.error)
  const { asset, clips } = found
  const tx = asset.transcript
  if (!tx?.words?.length) return fail('这条素材还没有转写：先 transcribe_media')
  const durSec = Math.max(asset.durationSec ?? 0, (tx.words[tx.words.length - 1]?.endMs ?? 0) / 1000 + 0.5)
  const t0 = Date.now()
  // 查过了（转写里有标记）而且这次是剪 / 保留：直接用存下的标记，不重算（recheck:true 才重查）
  if (mode !== 'check' && tx.otherSpeakers && args.recheck !== true && tx.words.some((w) => w.speaker)) {
    const labels = tx.words.map((w) => (w.speaker === 'other' ? 'other' : 'main') as 'main' | 'other')
    return finish(asset, clips, tx.words, labels, mode, tx.otherSpeakers.method, t0, ['用的是上次查好的标记（要重查传 recheck:true）'], null)
  }
  useEditor.getState().setStatus('正在查旁人说话：听声音、看嘴…')
  const notes: string[] = []
  const [voiceRes, mouthRes] = await Promise.all([
    method === 'mouth' ? Promise.resolve(null) : window.desktop.speakerDiarize({ path: asset.path, assetId: asset.id, threshold: typeof args.threshold === 'number' ? args.threshold : undefined }),
    method === 'voice' ? Promise.resolve(null) : mouthOf(asset, durSec)
  ])
  let segs: Seg[] = []
  if (voiceRes && voiceRes.ok) segs = voiceRes.segments
  else if (voiceRes && !voiceRes.ok) notes.push(`听声音没做成：${voiceRes.message}${method === 'both' ? '（只按嘴判断）' : ''}`)
  let mouth: Mouth | null = null
  if (mouthRes && 'error' in mouthRes) notes.push(`看嘴没做成：${mouthRes.error}${method === 'both' ? '（只按声音判断）' : ''}`)
  else if (mouthRes) {
    mouth = mouthRes
    if (mouth.seen < mouth.times.length * 0.3) { notes.push(`画面里大多数时候认不到脸（${mouth.seen}/${mouth.times.length} 帧），嘴的判断只用在认得到的那几段`) }
  }
  if (!segs.length && !mouth) return fail('听声音和看嘴都没做成，判断不了谁在说话', { 说明: notes })

  // 嘴的门槛按这条视频自己算：嘴动的帧（起伏大的 30%）和闭嘴的帧（起伏小的 30%）中间
  const acts = mouth ? mouth.act.filter((x): x is number => x !== null).sort((a, b) => a - b) : []
  const q = (p: number): number => acts[Math.min(acts.length - 1, Math.max(0, Math.floor(acts.length * p)))] ?? 0
  const onTh = acts.length ? Math.max(0.004, (q(0.25) + q(0.75)) / 2) : 0
  const offTh = onTh * 0.55
  const words = tx.words
  const speakerOf = (w: Word): number => {
    const mid = (w.startMs + w.endMs) / 2
    let best = -1
    let over = 0
    for (const s of segs) {
      const o = Math.min(w.endMs, s.endMs) - Math.max(w.startMs, s.startMs)
      if (o > over || (o === over && s.startMs <= mid && mid <= s.endMs)) { over = o; best = s.speaker }
    }
    return best
  }
  // 每个词：嘴的判断（1 = 在动，0 = 闭着，null = 看不清）、属于哪个说话人
  const per = words.map((w) => {
    const m = mouth ? mouthIn(mouth, w.startMs / 1000, w.endMs / 1000) : null
    return { spk: segs.length ? speakerOf(w) : -1, mouth: m === null ? null : m >= onTh ? 1 : m <= offTh ? 0 : null }
  })
  // 每个说话人：嘴在动的词占多少（看得清的词里）；只有声音时按说话时长
  const stat = new Map<number, { on: number; off: number; ms: number }>()
  per.forEach((p, i) => {
    const s = stat.get(p.spk) ?? { on: 0, off: 0, ms: 0 }
    if (p.mouth === 1) s.on += 1
    if (p.mouth === 0) s.off += 1
    s.ms += words[i]!.endMs - words[i]!.startMs
    stat.set(p.spk, s)
  })
  const longest = [...stat.entries()].filter(([k]) => k >= 0).sort((a, b) => b[1].ms - a[1].ms)[0]?.[0] ?? -1
  const isMainSpk = (k: number): boolean | null => {
    const s = stat.get(k)
    if (!s || k < 0) return null
    if (s.on + s.off >= 3) return s.on >= s.off
    return mouth ? null : k === longest
  }
  const labels: Array<'main' | 'other'> = per.map((p) => {
    if (p.mouth === 1) return 'main'
    if (p.mouth === 0) return 'other'
    const v = isMainSpk(p.spk)
    return v === false ? 'other' : 'main'
  })
  // 去毛刺：前后都是同一种、自己只有一两个词的，跟着前后走（嘴的判断在词边上容易抖）
  for (let i = 1; i < labels.length - 1; i += 1) {
    if (labels[i] !== labels[i - 1] && labels[i - 1] === labels[i + 1]) {
      const span = words[i]!.endMs - words[i]!.startMs
      if (span < 600) labels[i] = labels[i - 1]!
    }
  }
  const usedMethod: Method = segs.length && mouth ? 'both' : segs.length ? 'voice' : 'mouth'
  const voice = segs.length ? [...stat.entries()].filter(([k]) => k >= 0).map(([k, st]) => ({ 说话人: k, 秒: r2(st.ms / 1000), 嘴在动的词: st.on, 嘴闭着的词: st.off, 判断: isMainSpk(k) === false ? '旁人' : '主讲人' })) : null
  return finish(asset, clips, words, labels, mode, usedMethod, t0, notes, voice)
}

/** 标好每个词以后：连成段、写进转写、按 mode 剪掉 / 保留、回话 */
async function finish(asset: Asset, clips: Clip[], words: Word[], labels: Array<'main' | 'other'>, mode: 'check' | 'cut' | 'keep', usedMethod: Method, t0: number, notes: string[], voice: Raw[] | null): Promise<AgentToolResult> {
  // 连成段：同是 other、中间空不到 0.6 秒的连起来
  type Range = { startMs: number; endMs: number; text: string; n: number }
  const ranges: Range[] = []
  labels.forEach((lab, i) => {
    if (lab !== 'other') return
    const w = words[i]!
    const last = ranges[ranges.length - 1]
    const prevOther = i > 0 && labels[i - 1] === 'other'
    if (last && prevOther && w.startMs - last.endMs < 600) { last.endMs = w.endMs; last.text += (/^[A-Za-z0-9]/.test(w.word) && /[A-Za-z0-9]$/.test(last.text) ? ' ' : '') + w.word; last.n += 1 }
    else ranges.push({ startMs: w.startMs, endMs: w.endMs, text: w.word, n: 1 })
  })
  const otherWords = labels.filter((l) => l === 'other').length
  const otherMs = ranges.reduce((s, r) => s + (r.endMs - r.startMs), 0)
  const current = useEditor.getState().project
  const currentTl = getTimeline(current)
  if (!current.assets.some(a => a.id === asset.id && a.transcript === asset.transcript && a.path === asset.path) ||
      !clips.every(c => currentTl.clips.some(other => other.id === c.id && other.assetId === c.assetId && other.trackId === c.trackId &&
        other.inFrame === c.inFrame && other.outFrame === c.outFrame && other.startFrame === c.startFrame))) {
    return fail('检测期间素材、转写或时间线发生变化，未写入标记或剪切。请重新检测')
  }
  const nextTx: AssetTranscript = {
    ...asset.transcript!,
    words: words.map((w, i) => ({ ...w, speaker: labels[i] })),
    otherSpeakers: { checkedAt: new Date().toISOString(), method: usedMethod, otherWords, otherMs }
  }
  useEditor.getState().patchAssetTranscript(asset.id, nextTx)
  const out: Raw = {
    ok: true,
    method: usedMethod,
    耗时秒: Math.round((Date.now() - t0) / 1000),
    词: { 主讲人: words.length - otherWords, 旁人: otherWords },
    旁人说话: `${ranges.length} 段、共 ${r2(otherMs / 1000)} 秒`,
    段: ranges.slice(0, 30).map((r) => ({ startMs: Math.round(r.startMs), endMs: Math.round(r.endMs), 说的: r.text.slice(0, 60) })),
    ...(voice ? { 声音: voice } : {}),
    ...(notes.length ? { 说明: notes } : {})
  }
  if (mode === 'cut' && ranges.length) {
    // 剪掉别人说的那几段：前后各让 0.05 秒，不切进主讲人的词
    const cut = ranges.map((r, k) => {
      const prevMain = [...words].reverse().find((w, j) => labels[words.length - 1 - j] === 'main' && w.endMs <= r.startMs)
      const nextMain = words.find((w, j) => labels[j] === 'main' && w.startMs >= r.endMs)
      return { startMs: Math.max(prevMain ? prevMain.endMs + 30 : 0, r.startMs - 50), endMs: Math.min(nextMain ? nextMain.startMs - 30 : r.endMs + 50, r.endMs + 50), reason: 'other-speaker', k }
    }).filter((r) => r.endMs - r.startMs > 120)
    // 只修改检测时选中的范围。倒序靠拢，以免影响同轨还未处理的片段。
    const targets = clips.filter(c => cut.some(r => r.startMs * current.fps < c.outFrame * 1000 &&
      r.endMs * current.fps > c.inFrame * 1000)).reverse()
    const results = []
    for (const c of targets) {
      const applied = await useEditor.getState().removeTalkingRanges(c.id, cut)
      results.push({ clipId: c.id, ok: applied.ok && applied.removedMs > 0, message: applied.message, removedMs: applied.removedMs })
      if (!applied.ok) break
    }
    const removedMs = results.reduce((sum, item) => sum + item.removedMs, 0)
    const ok = removedMs > 0 && results.every(item => item.ok)
    const message = !cut.length ? '插话太短，无法在保留主讲人声音的同时安全剪切'
      : !targets.length ? '插话不在所选片段内，时间线未改变'
      : results.map(r => r.message).join('、')
    out.ok = ok
    out.剪掉 = { ok, message, removedMs, results }
    out.message = `检测到 ${ranges.length} 段插话，已标记旁人用词。${message}`
  } else if (mode === 'keep') {
    out.message = `查到旁人说话 ${ranges.length} 段（${r2(otherMs / 1000)} 秒）：声音保留，这些词标成了旁人，之后落字幕、写编排都会跳过（已经落好的字幕要重新 add_subtitles_from_transcript）`
  } else {
    out.message = ranges.length
      ? `查到旁人说话 ${ranges.length} 段（${r2(otherMs / 1000)} 秒），已在转写里标出来（之后落字幕、写编排会跳过）。要剪掉就用 mode:"cut" 再调一次，或者先把「段」读给用户确认`
      : '没查到旁人说话：整条都是画面里这个人在说'
  }
  useEditor.getState().setStatus(String(out.message))
  return json(out)
}
