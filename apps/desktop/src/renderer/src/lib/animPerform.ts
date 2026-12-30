/**
 * 手绘动画窗口里「自动表演」的操作（AI 工具和设置面板共用）：对口型、自动眨眼、镜头关键帧。
 * 算法在 animLipsync.ts，这里负责拿时间线数据、写进文档（进撤销栈）。
 */
import { animDurationSec, animTotalTicks, animUid, type AnimCameraKey, type AnimDoc, type AnimPart } from '@kb/preview-engine'
import { clipEndFrame, getTimeline } from '@kb/project-schema'
import { playheadOf, toolEditor as useEditor } from '../store'
import { useAnimStudio } from '../store/animStudioStore'
import { anchorContext, sentencesOf, subtitleItems } from './agentPlanTools'
import { planBlinks, planLipsync, timelineEnvelope, timelineSyllables, timelineVoiceAt } from './animLipsync'

export type ScriptLine = { text: string; fromSec: number; toSec: number }

/** 时间线上 [fromSec, toSec) 的台词：有字幕用字幕（一条一句），没有就用口播转写断好的句子 */
export function readScript(fromSec = 0, toSec = Number.POSITIVE_INFINITY): { lines: ScriptLine[]; source: '字幕' | '口播转写' | '' } {
  const project = useEditor.getState().project
  const fps = Math.max(1, project.fps)
  const inRange = (l: ScriptLine): boolean => l.toSec > fromSec && l.fromSec < toSec
  const subs = subtitleItems(project)
    .map(({ clip, text }) => ({ text: text.trim(), fromSec: clip.startFrame / fps, toSec: clipEndFrame(clip) / fps }))
    .filter((l) => l.text && inRange(l))
  if (subs.length) return { lines: subs.sort((a, b) => a.fromSec - b.fromSec), source: '字幕' }
  const said = sentencesOf(anchorContext(project))
    .map((s) => ({ text: s.text.trim(), fromSec: s.startFrame / fps, toSec: s.endFrame / fps }))
    .filter((l) => l.text && inRange(l))
  return said.length ? { lines: said.sort((a, b) => a.fromSec - b.fromSec), source: '口播转写' } : { lines: [], source: '' }
}

/**
 * 按分镜铺帧（时间线秒）：每一镜一张画，停拍 = 到下一镜开始（镜和镜之间不留空），最后一镜到它的 toSec。
 * replace 时整份动画对齐到第一镜的时间线位置（之后对口型、放上时间线都按它）
 */
export function layoutStoryboard(
  shots: Array<{ fromSec: number; toSec: number; note?: string }>,
  opts: { template?: number; replace?: boolean } = {}
): { ok: true; first: number; count: number; t0: number; t1: number } | { ok: false; message: string } {
  const list = shots.filter((s) => Number.isFinite(s.fromSec) && Number.isFinite(s.toSec) && s.toSec > s.fromSec).sort((a, b) => a.fromSec - b.fromSec)
  if (!list.length) return { ok: false, message: '没有有效的分镜（每一镜要有 fromSec < toSec）' }
  const st = useAnimStudio.getState()
  const fps = Math.max(1, st.doc.fps)
  const t0 = list[0].fromSec
  // 按累计拍数取整，镜头多了也不会越铺越偏
  let acc = 0
  const holds = list.map((s, i) => {
    const end = i + 1 < list.length ? list[i + 1].fromSec : s.toSec
    const next = Math.max(acc + 1, Math.round((end - t0) * fps))
    const hold = next - acc
    acc = next
    return { hold, note: s.note }
  })
  const r = st.layoutShots(holds, { template: opts.template, replace: opts.replace })
  if (opts.replace) st.patchDoc({ audio: { path: 'timeline', offsetSec: Math.round(t0 * 100) / 100, name: `时间线 ${t0.toFixed(1)} 秒起（分镜）` } }, '分镜对齐时间线')
  return { ok: true, first: r.first, count: r.count, t0, t1: list[list.length - 1].toSec }
}

type Result = { ok: boolean; message: string; detail?: Record<string, unknown> }

/** 这份动画对应时间线的哪一秒：放上时间线了 = 那个片段的起点；对过口型 = 上次对的那秒；否则播放头 */
export function animTimelineStart(doc: AnimDoc): { sec: number; from: string } {
  const editor = useEditor.getState()
  const fps = Math.max(1, editor.project.fps)
  const clip = getTimeline(editor.project).clips.find((c) => c.motion?.id === doc.id)
  if (clip) return { sec: clip.startFrame / fps, from: '时间线上这个动画片段的起点' }
  if (doc.audio?.path === 'timeline') return { sec: doc.audio.offsetSec, from: '上次对口型的位置' }
  return { sec: playheadOf(editor) / fps, from: '剪辑时间线的播放头' }
}

export function findPart(doc: AnimDoc, key: string | undefined, kind: 'mouth' | 'eyes'): AnimPart | undefined {
  if (key) return doc.parts.find((p) => p.id === key || p.name === key)
  return doc.parts.find((p) => p.kind === kind) ?? doc.parts.find((p) => (kind === 'mouth' ? /嘴|mouth/i : /眼|eye/i).test(p.name))
}

/** 画里有没有用到这个部件（没有的话对口型 / 眨眼看不见效果） */
function partUsed(doc: AnimDoc, partId: string): boolean {
  const used = (items: AnimDoc['frames'][number]['cels'][string]): boolean => items.some((i) => i.t === 'i' && i.part === partId)
  return doc.layers.some((l) => l.shared && used(l.items)) || doc.frames.some((f) => Object.values(f.cels).some(used))
}

const r2 = (n: number): number => Math.round(n * 100) / 100

/**
 * 按时间线上那段口播给嘴部件写对口型轨。fromSec / toSec = 时间线秒（默认：这个动画在时间线上的位置起、动画时长）。
 * pinyin = 和识别出的字一一对应的拼音（AI 给）；extend = 动画比这段话短时把最后一张画拉长到说完
 */
export async function autoLipsync(opts: { fromSec?: number; toSec?: number; part?: string; pinyin?: string[]; extend?: boolean }): Promise<Result> {
  const doc0 = useAnimStudio.getState().doc
  const part = findPart(doc0, opts.part, 'mouth')
  if (!part) return { ok: false, message: opts.part ? `没有部件「${opts.part}」` : '没有嘴的部件：先导入角色，或把几个嘴型存成部件（kind=mouth）' }
  if (part.variants.length < 2) return { ok: false, message: `部件「${part.name}」只有一个变体，换不了嘴型：至少画 rest / A / O / M 几个` }
  const base = animTimelineStart(doc0)
  const start = Math.max(0, opts.fromSec ?? base.sec)
  const end = opts.toSec ?? start + Math.max(1, animDurationSec(doc0))
  if (!(end > start + 0.1)) return { ok: false, message: 'toSec 要比 fromSec 晚' }
  const project = useEditor.getState().project
  const syllables = timelineSyllables(project, start, end)
  if (!syllables.length) {
    return { ok: false, message: `时间线 ${start.toFixed(2)}–${end.toFixed(2)} 秒没有识别出来的字：先在剪辑里给这段口播做语音识别（转写）再对口型` }
  }
  const rate = 100
  const env = await timelineEnvelope(project, start, end, rate)
  const plan = planLipsync(syllables, env, start, rate, doc0.fps, part, opts.pinyin)
  const st = useAnimStudio.getState()
  const doc = st.doc
  let next: AnimDoc = {
    ...doc,
    tracks: [...doc.tracks.filter((t) => !(t.kind === 'mouth' && t.part === part.id)), { id: animUid('T'), kind: 'mouth', part: part.id, keys: plan.keys }],
    audio: { path: 'timeline', offsetSec: r2(start), name: `时间线 ${start.toFixed(1)}–${end.toFixed(1)} 秒` }
  }
  const lastTick = plan.keys.length ? plan.keys[plan.keys.length - 1].tick + 2 : 0
  const total = animTotalTicks(next)
  let extended = 0
  if (opts.extend !== false && lastTick > total) {
    extended = lastTick - total
    const frames = next.frames.slice()
    const last = frames[frames.length - 1]
    frames[frames.length - 1] = { ...last, hold: Math.min(600, last.hold + extended) }
    next = { ...next, frames }
  }
  st.commit(next, '对口型')
  const heard = env.some((v) => v > 0)
  return {
    ok: true,
    message:
      `已按时间线 ${start.toFixed(2)}–${end.toFixed(2)} 秒（${opts.fromSec !== undefined ? '指定的' : base.from}）的配音给「${part.name}」排了 ${plan.keys.length} 个口型关键点` +
      `${extended ? `，最后一张画拉长了 ${extended} 拍到说完` : ''}${heard ? '' : '（没读到这段的声音，只按字的时间排）'}` +
      `${partUsed(next, part.id) ? '' : `。注意：画里还没有「${part.name}」的实例，看不到效果`}。放上时间线时会默认放回 ${start.toFixed(2)} 秒，嘴才对得上`,
    detail: {
      识别的字: syllables.map((s) => s.text).join(''),
      音节数: syllables.length,
      用了拼音: plan.usedPinyin,
      嘴型统计: plan.shapes
    }
  }
}

/** 给眼睛部件写自动眨眼轨（每隔 min~max 秒眨一次） */
export function autoBlink(opts: { part?: string; min?: number; max?: number; seed?: number }): Result {
  const st = useAnimStudio.getState()
  const doc = st.doc
  const part = findPart(doc, opts.part, 'eyes')
  if (!part) return { ok: false, message: opts.part ? `没有部件「${opts.part}」` : '没有眼睛的部件：先导入角色，或把眼睛存成部件（kind=eyes，带一个 closed 变体）' }
  const plan = planBlinks(animTotalTicks(doc), doc.fps, part, opts)
  if ('error' in plan) return { ok: false, message: plan.error }
  st.commit({ ...doc, tracks: [...doc.tracks.filter((t) => !(t.kind === 'blink' && t.part === part.id)), { id: animUid('T'), kind: 'blink', part: part.id, keys: plan.keys }] }, '自动眨眼')
  return {
    ok: true,
    message: `给「${part.name}」排了 ${plan.blinks} 次眨眼（${animDurationSec(doc).toFixed(1)} 秒里）${partUsed(doc, part.id) ? '' : `。注意：画里还没有「${part.name}」的实例`}`
  }
}

export function clearTracks(kind: 'mouth' | 'blink' | 'all'): number {
  const st = useAnimStudio.getState()
  const doc = st.doc
  const keep = doc.tracks.filter((t) => kind !== 'all' && t.kind !== kind)
  const n = doc.tracks.length - keep.length
  if (n) st.commit({ ...doc, tracks: keep }, kind === 'mouth' ? '清除口型' : kind === 'blink' ? '清除眨眼' : '清除表演轨')
  return n
}

/** 播放手绘动画时把对口型的那段配音一起放出来（从 fromTick 对应的那一秒起）；返回停止函数 */
export function startVoicePreview(doc: AnimDoc, fromTick: number): () => void {
  if (doc.audio?.path !== 'timeline') return () => undefined
  const voice = timelineVoiceAt(useEditor.getState().project, doc.audio.offsetSec + fromTick / Math.max(1, doc.fps))
  if (!voice) return () => undefined
  const audio = new Audio()
  let stopped = false
  audio.preload = 'auto'
  audio.addEventListener(
    'loadedmetadata',
    () => {
      if (stopped) return
      audio.currentTime = voice.sourceSec
      void audio.play().catch(() => undefined)
    },
    { once: true }
  )
  audio.src = voice.url
  return () => {
    stopped = true
    audio.pause()
    audio.removeAttribute('src')
    audio.load()
  }
}

/** 写镜头关键帧（整组替换；tick 按动画拍） */
export function setCamera(keys: AnimCameraKey[]): void {
  const st = useAnimStudio.getState()
  st.patchDoc({ camera: keys }, keys.length ? '设镜头' : '清除镜头')
}
