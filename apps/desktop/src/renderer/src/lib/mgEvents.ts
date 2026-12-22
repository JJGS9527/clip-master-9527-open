/**
 * MG 场景的「动作 ↔ 声音」：拿运行时读出来的动画事件（__mg.events()，见 resources/mg/runtime.js）做两件事：
 *
 * 1. **对齐检查**（write / preview 的返回里）：每个 MG.sfx 附近有没有动作、差了多少，
 *    显眼的动作（大元素弹出、标题砸下、整屏飞入）有没有声音。给出能直接照抄的 MG.sfx(…, { at }) 写法。
 * 2. **自动配音效**（render_mg_scene audio:'auto'）：按音效设计的常规做法从动作生成音效点 ——
 *    弹出配 pop、砸下配 title-hit 对在到位那一帧、飞入飞出配气流对在动得最快的时候、数字滚动 / 打字 / 描线从开始响；
 *    逐个错开的一串只给第一下配主音效、后面用轻的点击声逐个升调；主次分明（越显眼越响），
 *    同一时刻只留一个，太密的删掉。已经写了 MG.sfx 的动作不重复配。
 *
 * 这是「专业做法写进程序」的一部分：模型写不好音效时间点（尤其是能力弱一些的模型），
 * 程序按画面里真实的动作时间来配，比让模型猜秒数稳得多。
 */
import type { MgAnimEvent, MgSoundCue, MgSoundDecl } from '../../../shared/mgScene'
import { resolveSfx } from './mgSound'

export type SoundPalette = 'clean' | 'tech' | 'playful' | 'cinematic'
export type SoundDensity = 'sparse' | 'normal' | 'rich'

const KIND_LABEL: Record<MgAnimEvent['kind'], string> = {
  pop: '弹出',
  slam: '砸下',
  enter: '飞入',
  exit: '出场',
  move: '位移',
  spin: '旋转',
  move3d: '运动',
  recolor: '换色',
  count: '数字滚动',
  type: '打字',
  draw: '描线',
  reveal: '展开',
  'fade-in': '淡入',
  scale: '缩放',
  style: '变色'
}

/** 值得配声音的动作（淡入、缩放、只变颜色这类细碎的不配） */
const SOUNDED = new Set<MgAnimEvent['kind']>(['pop', 'slam', 'enter', 'exit', 'move', 'spin', 'move3d', 'recolor', 'count', 'type', 'draw', 'reveal'])

/** 每种动作用什么声音（按风格） */
const PALETTES: Record<SoundPalette, Partial<Record<MgAnimEvent['kind'], string>> & { tick: string }> = {
  clean: { pop: 'pop', slam: 'title-hit', enter: 'whoosh-soft', exit: 'whoosh-soft', move: 'swipe', spin: 'whip', move3d: 'whoosh-soft', recolor: 'bling', count: 'number-roll', type: 'keyboard', draw: 'light-sweep', reveal: 'light-sweep', tick: 'tap' },
  tech: { pop: 'data', slam: 'glitch-cut', enter: 'swipe', exit: 'swipe', move: 'swipe', spin: 'whip', move3d: 'whoosh-soft', recolor: 'data', count: 'number-roll', type: 'type', draw: 'data', reveal: 'light-sweep', tick: 'click' },
  playful: { pop: 'bubble', slam: 'stamp', enter: 'whoosh', exit: 'whoosh-down', move: 'whoosh', spin: 'whip', move3d: 'whoosh', recolor: 'sparkle', count: 'number-roll', type: 'typewriter', draw: 'sparkle', reveal: 'sparkle', tick: 'pop' },
  cinematic: { pop: 'hit', slam: 'cinematic-hit', enter: 'whoosh-heavy', exit: 'whoosh', move: 'whoosh', spin: 'whoosh', move3d: 'whoosh-heavy', recolor: 'reveal', count: 'number-roll', type: 'type', draw: 'light-sweep', reveal: 'light-sweep', tick: 'tap' }
}

const r2 = (v: number): number => Math.round(v * 100) / 100

type SfxFamily = 'impact' | 'whoosh' | 'pop' | 'other'

const IMPACT_IDS = new Set(['title-hit', 'impact', 'hit', 'punch', 'stamp', 'thud', 'snap', 'boom', 'cinematic-hit', 'braam', 'bass-drop', 'beat-kick', 'glitch-cut'])
const WHOOSH_IDS = new Set(['whoosh', 'whoosh-soft', 'swipe', 'whip', 'whoosh-up', 'whoosh-down', 'whoosh-heavy', 'zoom', 'zoom-out', 'flyby', 'swipe-text'])
const POP_IDS = new Set(['pop', 'bubble', 'popup', 'poof', 'data', 'click', 'tap', 'toggle'])

/** 音效属于哪一类（写中文名 / 关键词的先按音效库解析成 id） */
function familyOf(id: string): SfxFamily {
  const resolved = resolveSfx(id)?.entry.id ?? id
  if (IMPACT_IDS.has(resolved)) return 'impact'
  if (WHOOSH_IDS.has(resolved)) return 'whoosh'
  if (POP_IDS.has(resolved)) return 'pop'
  return 'other'
}

/**
 * 事件里「声音可以对上」的时刻。family 给了就只取这类声音该对的那几处：
 * 砸下类只对到位那一下（不对开始）、气流类对动得最快 / 开始、弹出类对刚出现，其它声音哪一处都行。
 */
function anchorsOf(ev: MgAnimEvent, family: SfxFamily = 'other'): Array<{ t: number; what: string }> {
  const name = `${ev.target || '元素'}${KIND_LABEL[ev.kind]}`
  const main = (): Array<{ t: number; what: string }> =>
    ev.hits?.length ? ev.hits.map((t, i) => ({ t, what: `${name}（第 ${i + 1}/${ev.n} 个）` })) : [{ t: ev.at, what: name }]
  const land = ev.land !== undefined ? [{ t: ev.land, what: `${name}到位` }] : []
  const start = ev.t0 !== ev.at ? [{ t: ev.t0, what: `${name}开始` }] : []
  if (family === 'impact') return ev.kind === 'slam' ? main() : land
  if (family === 'whoosh') return ['enter', 'exit', 'move', 'spin', 'move3d', 'reveal'].includes(ev.kind) ? [...main(), ...start] : []
  if (family === 'pop') return ['pop', 'enter', 'fade-in', 'reveal'].includes(ev.kind) ? [...main(), ...start] : []
  return ev.kind === 'slam' ? [...main(), ...land] : [...main(), ...land, ...start]
}

export type SoundSyncReport = {
  /** 写了几个音效、对上动作的几个 */
  对上: string
  /** 离动作差了一点的：挪到哪 */
  要挪?: string[]
  /** 附近根本没有动作的音效 */
  没有动作?: string[]
  /** 显眼的动作却没有声音 */
  缺声音?: string[]
  说明?: string
}

/**
 * 声明的音效 vs 画面里的动作。
 * 对上 = 离最近的动作时刻 ≤ 80ms；差 80–300ms = 要挪；300ms 内都没有动作 = 没有动作。
 */
export function soundSync(decl: MgSoundDecl | null | undefined, events: MgAnimEvent[] | null | undefined, duration: number): SoundSyncReport | undefined {
  const evs = (events ?? []).filter((ev) => ev.t0 <= duration + 0.05)
  if (!evs.length) return undefined
  const cues = [...(decl?.cues ?? [])].sort((a, b) => a.at - b.at)
  const visible = evs.filter((ev) => ev.weight >= 0.1 && ev.kind !== 'style')
  const move: string[] = []
  const lonely: string[] = []
  let aligned = 0
  for (const cue of cues) {
    // 先找这类声音该对的动作时刻（砸下声对到位、气流声对动得最快…），0.3 秒内没有再放宽到任何动作
    const nearest = (anchors: Array<{ t: number; what: string }>): { t: number; what: string } | null => {
      let best: { t: number; what: string } | null = null
      for (const a of anchors) if (!best || Math.abs(a.t - cue.at) < Math.abs(best.t - cue.at)) best = a
      return best
    }
    // 时间都是三位小数，比较留 1ms 余量（0.9 − 0.6 在浮点里是 0.30000000000000004）
    const typed = nearest(visible.flatMap((ev) => anchorsOf(ev, familyOf(cue.id))))
    const best = typed && Math.abs(typed.t - cue.at) <= 0.301 ? typed : nearest(visible.flatMap((ev) => anchorsOf(ev)))
    const d = best ? best.t - cue.at : Infinity
    if (Math.abs(d) <= 0.081) aligned += 1
    else if (best && Math.abs(d) <= 0.301) move.push(`MG.sfx('${cue.id}') 在 ${cue.at}s，${best.what}在 ${best.t}s（差 ${Math.round(Math.abs(d) * 1000)}ms）→ 改成 at: ${best.t}`)
    else lonely.push(`MG.sfx('${cue.id}') 在 ${cue.at}s，前后 0.3 秒里没有动作${best ? `（最近的是 ${best.t}s ${best.what}）` : ''} → 对到动作上，或者删掉`)
  }
  const silent: string[] = []
  const important = evs.filter((ev) => SOUNDED.has(ev.kind) && ev.weight >= 0.5 && !ev.repeat).sort((a, b) => b.weight - a.weight)
  for (const ev of important) {
    // 砸下只算「到位那一下」有声音；其它动作开始、最快、到位哪一处有声音都算
    const times = (ev.kind === 'slam' ? anchorsOf(ev, 'impact') : anchorsOf(ev)).map((a) => a.t)
    if (cues.some((cue) => times.some((t) => Math.abs(t - cue.at) <= 0.2))) continue
    const id = PALETTES.clean[ev.kind] ?? 'pop'
    silent.push(`${ev.at}s ${ev.target || '元素'}${KIND_LABEL[ev.kind]}（显眼度 ${ev.weight}）没有声音 → MG.sfx('${id}', { at: ${ev.at}${ev.kind === 'count' || ev.kind === 'type' ? `, dur: ${r2(Math.min(3, ev.dur))}` : ''} })`)
    if (silent.length >= 5) break
  }
  return {
    对上: cues.length ? `${aligned}/${cues.length} 个音效对上了动作` : '还没有音效',
    要挪: move.length ? move.slice(0, 8) : undefined,
    没有动作: lonely.length ? lonely.slice(0, 6) : undefined,
    缺声音: silent.length ? silent : undefined,
    说明: move.length || lonely.length || silent.length ? '音效要对在画面动作的那一帧上（弹出 = 刚出现、砸下 = 到位、飞入飞出 = 动得最快时）；不想自己算就 render_mg_scene 传 audio:"auto"，程序按动作补齐' : undefined
  }
}

export type DesignedSound = { cues: MgSoundCue[]; notes: string[] }

/**
 * 按动作自动配音效。existing = 场景里已经写了的音效点（这些动作不重复配）。
 *
 * 规则（音效设计的常规做法）：
 * - 只给「看得见的动作」配：弹出 / 砸下 / 飞入 / 出场 / 大位移 / 旋转 / 数字滚动 / 打字 / 描线 / 展开；淡入、变色、小幅缩放、循环装饰不配
 * - 主次：最显眼的那下 0 dB，其余按显眼度降到 -12 dB；出场、位移再低 3 dB（不抢入场）
 * - 一串逐个错开的：间隔 ≥ 60ms 的前 8 个逐个配（第一下主音效，后面轻点击声逐个升半音），更密的只配第一下
 * - 同一时刻（±120ms）只留一个，任意 1 秒里最多 4 个；总数按时长封顶（normal 每秒 1.5 个）
 */
export function designSound(
  events: MgAnimEvent[] | null | undefined,
  duration: number,
  options: { palette?: SoundPalette; density?: SoundDensity; existing?: MgSoundCue[] } = {}
): DesignedSound {
  const palette = PALETTES[options.palette ?? 'clean'] ?? PALETTES.clean
  const density = options.density ?? 'normal'
  const existing = options.existing ?? []
  const notes: string[] = []
  const evs = (events ?? []).filter((ev) => SOUNDED.has(ev.kind) && ev.t0 < duration - 0.02 && !(ev.repeat && (ev.repeat < 0 || ev.repeat > 2)))
  const minWeight = density === 'sparse' ? 0.4 : density === 'rich' ? 0.18 : 0.28
  const cap = Math.max(2, Math.round(duration * (density === 'sparse' ? 0.8 : density === 'rich' ? 2.2 : 1.5)))
  const maxWeight = Math.max(0.01, ...evs.map((ev) => ev.weight))
  type Candidate = MgSoundCue & { weight: number; why: string }
  const candidates: Candidate[] = []
  for (const ev of evs) {
    if (ev.weight < minWeight) continue
    const id = palette[ev.kind]
    if (!id) continue
    const rel = ev.weight / maxWeight
    let gain = Math.round(-12 * (1 - rel))
    if (ev.kind === 'exit' || ev.kind === 'move' || ev.kind === 'move3d') gain -= 3
    const why = `${ev.target || '元素'}${KIND_LABEL[ev.kind]}`
    if (ev.kind === 'count' || ev.kind === 'type' || ev.kind === 'draw') {
      candidates.push({ id, at: ev.t0, gain: Math.min(gain, -2), dur: ev.kind === 'count' ? undefined : r2(Math.min(3, Math.max(0.3, ev.dur))), align: 'start', timed: true, weight: ev.weight, why })
      continue
    }
    if (ev.hits && ev.hits.length > 1) {
      const step = ev.step ?? 0
      if (step >= 0.06) {
        ev.hits.slice(0, 8).forEach((t, i) => {
          if (i === 0) candidates.push({ id, at: t, gain, timed: true, weight: ev.weight, why: `${why}（第 1 个）` })
          else candidates.push({ id: palette.tick, at: t, gain: gain - 10, pitch: Math.min(12, i), timed: true, weight: ev.weight * 0.5, why: `${why}（第 ${i + 1} 个）` })
        })
        if (ev.hits.length > 8) notes.push(`${why}一共 ${ev.hits.length} 个，只给前 8 个配了声音`)
      } else {
        // 很密的一串（逐字、粒子）：一下气流 / 划过就够了
        candidates.push({ id: ev.kind === 'pop' ? 'swipe-text' : id, at: ev.hits[0], gain, timed: true, weight: ev.weight, why: `${why}（${ev.hits.length} 个一串）` })
      }
      continue
    }
    candidates.push({ id, at: ev.at, gain, timed: true, weight: ev.weight, why })
    // 飞入 / 弹出到位时砸停（ease 结尾很快、回弹），又很显眼：到位那一下再补一声轻的落定
    if (ev.land !== undefined && ev.land - ev.at >= 0.15 && ev.weight >= 0.6 && (ev.kind === 'enter' || ev.kind === 'move')) {
      candidates.push({ id: 'thud', at: ev.land, gain: gain - 6, timed: true, weight: ev.weight * 0.6, why: `${why}到位` })
    }
  }
  // 挑：显眼的先上，已经写了音效的动作不重复，±120ms 只留一个，任意 1 秒最多 4 个
  candidates.sort((a, b) => b.weight - a.weight || a.at - b.at)
  const picked: Candidate[] = []
  let skippedExisting = 0
  let skippedDense = 0
  for (const c of candidates) {
    if (existing.some((e) => Math.abs(e.at - c.at) <= 0.15)) {
      skippedExisting += 1
      continue
    }
    if (picked.some((p) => Math.abs(p.at - c.at) < 0.12)) continue
    const window = picked.filter((p) => Math.abs(p.at - c.at) < 0.5).length + existing.filter((e) => Math.abs(e.at - c.at) < 0.5).length
    if (window >= 4 || picked.length >= cap) {
      skippedDense += 1
      continue
    }
    picked.push(c)
  }
  if (skippedExisting) notes.push(`${skippedExisting} 个动作场景里已经写了音效，没重复配`)
  if (skippedDense) notes.push(`${skippedDense} 个次要动作没配（太密会糊成一团）`)
  if (!evs.length) notes.push('没读到能配声音的动作（动画不是 GSAP / CSS 写的，或者只有淡入、变色这类细碎变化）')
  const cues = picked
    .sort((a, b) => a.at - b.at)
    .map(({ weight: _w, why: _why, ...cue }) => ({ ...cue, at: r2(Math.max(0, cue.at)) }))
  return { cues, notes }
}

/** 自动配出来的音效点，写成给人 / 模型看的一行一个 */
export function describeDesigned(designed: DesignedSound, events: MgAnimEvent[] | null | undefined): string[] {
  const evs = events ?? []
  return designed.cues.map((cue) => {
    const ev = evs.find((item) => Math.abs(item.at - cue.at) < 0.01 || item.hits?.some((t) => Math.abs(t - cue.at) < 0.01) || (item.land !== undefined && Math.abs(item.land - cue.at) < 0.01))
    return `${cue.at}s ${cue.id}${cue.gain ? ` ${cue.gain}dB` : ''}${ev ? ` ← ${ev.target || '元素'}${KIND_LABEL[ev.kind]}` : ''}`
  })
}

/** 事件清单的简短摘要（给模型看画面里有哪些动作） */
export function summarizeEvents(events: MgAnimEvent[] | null | undefined, limit = 10): string[] {
  return [...(events ?? [])]
    .filter((ev) => ev.kind !== 'style')
    .sort((a, b) => b.weight - a.weight)
    .slice(0, limit)
    .sort((a, b) => a.at - b.at)
    .map((ev) => `${ev.at}s ${ev.target || '元素'}${KIND_LABEL[ev.kind]}${ev.n > 1 ? `×${ev.n}` : ''}（${r2(ev.t0)}–${r2(ev.t1)}s，显眼度 ${ev.weight}）`)
}
