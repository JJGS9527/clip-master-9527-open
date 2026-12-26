/**
 * 人像排版 风格29–33「头部跟踪 · 素净版」的视频效果（整片，手册 3.19.1）：fx-e2s-s29 留白细字、s30 宋体手札、s31 冷光细线、s32 淡彩手记、s33 编号极简。
 * 一条效果条盖住整段口播，时间串 beats（「秒 {json}」，| 分隔，由 编排工具…33 写）逐段换文字 / MG / B-roll。
 * 头的位置由编排工具隔 0.4 秒量一次写进 track（「整段秒,x,y,w,h;…」源画面 0–1，和 24–28 同一种写法）。
 * 画法在 trackScene.ts（paintTrackFrame）、机制 trackKit.ts、每种风格的笔和组件表 trackStyles.ts。字幕效果自己画（__sub，胸前）。
 * 本层是抠像（matte_layer 抠出的人像）时，原画从 __orig 来，人后文字 / 头后 MG 画在原画和人像之间；不是抠像就画在人前。
 */
import { effectFontDef, effectFontOptions } from './effectFonts'
import { boolParam, numParam, strParam, type MotionParamDef, type MotionValues } from './motionParams'
import { originalFrame, type Eb3EffectDef, type Eb3Painter } from './fxEb3'
import { contentRect, drawHostCrop, solveHostCrop } from './hostFraming'
import { B, C, I, R, Sel, T, faceRect, frameOf, isMatted, pictOf, sec, timeOf } from './fxWgKit'
import { MEDIA_MODES, type E19Visual } from './editor19Media'
import { filmEffects19, filmPaint19, overlayThumb19 } from './editor19Film/effects'
import { E19_RING_EFFECT, E19_RING_ID, E19_RING_PAINTER, paintRingThumb } from './editor19Ring'
import { E19_CIRCLE_EFFECT, E19_CIRCLE_FX, E19_CIRCLE_FX_PAINTER, E19_CIRCLE_PAINTER, paintCircleThumb } from './editor19Circle'
import { E19_SLOT_EFFECT, E19_SLOT_PAINTER, paintSlotThumb } from './editor19Slot'
import { E19_LOCK_EFFECT, E19_LOCK_ID, E19_LOCK_PAINTER, paintLockThumb } from './editor19Lock'
import { E19_SAND_EFFECT, E19_SAND_ID, E19_SAND_PAINTER, paintSandThumb } from './editor19Sandwich'
import { E19_DEEP_EFFECT, E19_DEEP_ID, E19_DEEP_PAINTER, paintDeepThumb } from './editor19Deep'
import { STORY_STYLES, ACTS } from './editor19Styles'
import { PREMIUM_STYLES } from './premiumStyles'
import { FULL_BG_NAME, TRACK_STYLES, tuneTrackStyle, type FullBg, type MgPlace, type TrackStyle } from './trackStyles'
import { paintTrackFrame, type TScene, type TrackHost } from './trackScene'
import { chestPos, chestSubExtent, dropTrackOutliers, headBoxOf, type HeadSample, type HeadTrack } from './trackKit'
import type { DemoData, Pict } from './pushKit'

/**
 * 同一套画法的两个技能：人像排版 风格29–33（fx-e2s-sN）和叙事排版「高级感口播」（fx-e15-sN，premiumStyles.ts）。
 * 叙事排版 风格2 没有全屏段（没有 B-roll、没有全屏 MG）：参数表里不出 B-roll 素材位和全屏 MG 那几项，编排里写了也按叠加画。
 */
type Fam = { styles: TrackStyle[]; prefix: string; label: string }
const FAMS: Fam[] = [
  { styles: STORY_STYLES, prefix: 'fx-e19-s', label: '人物叙事 · 风格' },
  { styles: TRACK_STYLES, prefix: 'fx-e2s-s', label: '人像排版 · 风格' },
  { styles: PREMIUM_STYLES, prefix: 'fx-e15-s', label: '叙事排版 · 风格' }
]
const ALL: Array<{ id: string; st: TrackStyle; fam: Fam }> = FAMS.flatMap((fam) => fam.styles.map((st) => ({ id: fam.prefix + st.number, st, fam })))
// 场景单独上轨时复用同一取景、人物分层和动作。不会接管原字幕。
const SCENES = STORY_STYLES.flatMap(st => [1, 2, 3].map(shot => ({
  id: 'fx-e19-act-' + st.number + '-' + shot, st, shot, name: ACTS[st.number - 1]![shot + 1]!
})))
const ACTIONS = new Map(SCENES.map(s => [s.id, s]))
const BY_ID = new Map(ALL.map((x) => [x.id, x]))
/** 这一种风格有没有全屏段（叙事排版 风格2 没有） */
const hasFull = (st: TrackStyle): boolean => st.mgs.some((m) => m.place === 'full')
export const TRACK_SOFT_IDS: ReadonlySet<string> = new Set([...ALL, ...SCENES, ...filmEffects19, E19_RING_EFFECT, E19_CIRCLE_EFFECT, E19_CIRCLE_FX, E19_SLOT_EFFECT, E19_LOCK_EFFECT, E19_SAND_EFFECT, E19_DEEP_EFFECT].map((x) => x.id))
const opts = (rows: ReadonlyArray<{ id: string; name: string }>, none?: string): Array<[string, string]> => [...(none ? [['', none] as [string, string]] : []), ...rows.map((r) => [r.id, `${r.id.toUpperCase()} ${r.name}`] as [string, string])]
const BG_OPTS = (Object.keys(FULL_BG_NAME) as FullBg[]).map((k) => [k, FULL_BG_NAME[k]] as [string, string])
const mgOn = [{ key: 'mg', not: [''] }]
const kwOn = [{ key: 'kw', not: [''] }]
const listOn = [{ key: 'list', not: [''] }]
const subOn = [{ key: 'subs', is: [true] }]

function paramsOf(st: TrackStyle): MotionParamDef[] {
  const full = hasFull(st)
  // 只有全屏 MG 的风格（叙事排版 风格8）：没有「MG 放哪」「不用全屏 MG」可选（叠加不允许）
  const onlyFull = st.mgs.every((m) => m.place === 'full')
  const fonts = effectFontOptions().map(([v, l]) => [v, l] as [string, string])
  const behind = st.kws.find((k) => k.at === 'behind') ?? st.kws[0]!
  return [
    { ...T('beats', '整片编排（秒 {json}，| 分隔）', ''), hidden: true },
    { ...T('track', '头的位置（编排工具量好写进来：「秒,x,y,w,h;…」源画面 0–1）', ''), hidden: true },
    { ...R('trackBase', '头位置的时间偏移（这条效果从整段第几秒开始）', 'anim', 0, 36000, 0.01, 0, '秒'), hidden: true },
    { ...T('subKeys', '字幕里要强调的词（/ 分隔；编排工具按关键词写）', ''), hidden: true },
    ...(st.story ? [
      Sel('shot', '场景动作（未编排时）', 'look', '1', [['0', '只用口播'], ...[1, 2, 3].map(k => [String(k), ACTS[st.number - 1]![1 + k]!] as [string, string])]),
      R('strength', '场景动作强度', 'look', 0, 1, 0.01, 1),
      ...(st.number === 5 ? [{ ...T('headline', '画中标题', ''), when: [{ key: 'shot', not: ['0'] }] }] : [])
    ] : []),
    // 外观
    C('ink', '文字颜色（白色或偏淡的颜色）', st.cfg.text),
    C('accent', '重点词颜色', st.cfg.accent),
    R('glow', '文字发光强度（0 = 不发光；建议很淡）', 'look', 0, 0.6, 0.01, st.cfg.glowK),
    Sel('font', '文字字体', 'look', '', [['', '风格默认'], ...fonts]),
    ...(st.story ? [] : [B('autoShadow', '画面偏白时文字自动加淡阴影', 'look', true)]),
    // 字幕
    B('subs', '效果自己画字幕（胸前；收字幕轨的字）', 'text', true),
    { ...Sel('subLook', '字幕排法（一条片子用一种）', 'text', st.subDefault, opts(st.subs)), when: subOn },
    { ...R('subSize', '字幕字号（倍数）', 'text', 0.6, 1.6, 0.01, 1), when: subOn },
    ...(!st.story && [29,30,32,33].includes(st.number) ? [
      { ...R('subStartOpacity', '字幕入场起始不透明度', 'text', 0, 1, .01, 0), when: subOn },
      { ...R('subSmallScale', '字幕副行和小字倍率', 'text', 1, 1.28, .01, 1), when: subOn }
    ] : []),
    ...(st.story ? [{ ...R('subShiftY', '字幕上下微调（画面高度比例，正值下移）', 'text', -0.26, 0.15, 0.002, 0), when: subOn }] : []),
    // 动作
    sec(R('enterSec', st.story ? '场景和文字入场用时' : '文字 / MG 入场用时', 'anim', 0.15, 1.5, 0.01, 0.55)),
    sec(R('leaveSec', st.story ? '场景和文字出场用时' : '文字 / MG 出场用时', 'anim', 0.1, 1, 0.01, 0.3)),
    Sel('zoom', '关键词入场时主画面缩放（编排没写时）', 'anim', st.zooms[0]!.id, opts(st.zooms)),
    R('zoomAmt', '主画面缩放幅度（倍数，0 = 不缩放）', 'anim', 0, 2, 0.01, 1),
    ...(st.lock ? [
      R('shake', '居中跟踪强度（1 = 跟踪点一直在目标位置，0 = 画面不跟；要有头的位置）', 'anim', 0, 1, 0.01, 1),
      R('lockZoom', '居中跟踪的画面放大（越大越能把头拉到正中）', 'anim', 1, 1.8, 0.01, st.lock.zoom),
      R('lockX', '跟踪点在画面里的横向位置（0.5 = 正中）', 'anim', 0.3, 0.7, 0.01, st.lock.x),
      R('lockY', '跟踪点在画面里的高度（0.5 = 正中）', 'anim', 0.3, 0.7, 0.01, st.lock.y)
    ] : [R('shake', '跟头运镜强度（画面跟拍人头，倍数，0 = 不跟；要有头的位置）', 'anim', 0, 2.5, 0.01, 1)]),
    // 没有编排时（单独加这条效果）
    Sel('kw', '关键词排法（没有编排时）', 'look', st.story ? '' : behind.id, opts(st.kws, '不放关键词')),
    { ...T('words', '关键词（| 分隔，1–4 个）', '开场|决定一切'), when: kwOn },
    Sel('list', '并列词排法（没有编排时）', 'look', '', opts(st.lists, '不放并列词')),
    { ...T('listItems', '并列词（| 分隔，2–5 个）', '钩子|背景|反转|承诺'), when: listOn },
    Sel('mg', '透明 MG 演示（没有编排时）', 'look', '', opts(st.mgs, '不放 MG')),
    ...(onlyFull ? [] : [{ ...Sel('mgPlace', 'MG 放哪', 'look', '', [['', '按 MG 表'], ['top', '头顶 / 头后'], ['below', '字幕下'], ...(full ? [['full', '全屏'] as [string, string]] : []), ...(st.wins?.length ? [['win', '主画面缩成小窗 · MG 在旁边'] as [string, string]] : [])]), when: mgOn }]),
    ...(st.wins?.length ? [
      { ...Sel('win', '主画面小窗样式（圆 / 方，MG 放在旁边）', 'look', st.wins[0]!.id, st.wins.map((w) => [w.id, `${w.id.toUpperCase()} ${w.name}`] as [string, string])), when: [{ key: 'mg', not: [''] }, { key: 'mgPlace', is: ['win'] }] },
      { ...Sel('winBg', '小窗外面的底', 'look', '', [['', '风格默认（轮流）'], ...BG_OPTS.filter(([k]) => st.fullBgs.includes(k as FullBg))]), when: [{ key: 'mg', not: [''] }, { key: 'mgPlace', is: ['win'] }] }
    ] : []),
    { ...T('mgTitle', 'MG 标题', '四步开场'), when: mgOn },
    { ...T('mgItems', 'MG 条目（| 分隔；图表写「名称=数值」）', '钩子|背景|反转|承诺'), when: mgOn },
    ...(full ? [
      ...(onlyFull ? [] : [{ ...Sel('fullMg', '全屏 MG（看剪辑要求；编排工具按 fullMg 写）', 'look', 'on', [['on', '可以用'], ['off', '不用（全屏那几种改叠在字幕下）']]), when: [{ key: 'mg', not: [''] }, { key: 'mgPlace', is: ['full'] }] }]),
      { ...Sel('fullBg', '全屏 MG 的底', 'look', '', [['', '风格默认（轮流）'], ...BG_OPTS]), when: mgOn },
      I('img', '素材 1（B-roll 位，从时间线上收）'), I('img2', '素材 2'), I('img3', '素材 3'), I('img4', '素材 4')
    ] : [])
  ]
}
export const TRACK_SOFT_EFFECTS: Eb3EffectDef[] = ALL.map(({ id, st, fam }) => ({
  id,
  name: `${fam.label}${st.number} ${st.name}（整片：${st.story ? '高级口播2' : fam.prefix === 'fx-e15-s' ? '高级感口播' : '头部跟踪素净版'}，关键词 ${st.kws.length} 种、并列词 ${st.lists.length} 种、字幕 ${st.subs.length} 种、MG ${st.mgs.length} 种${hasFull(st) ? '' : '，没有全屏段'}）`,
  category: 'eb3',
  durationFrames: 600,
  params: paramsOf(st)
}))

for (const { id, st, name } of SCENES) {
  TRACK_SOFT_EFFECTS.push({
    id, name: '高级口播2 · ' + st.name + ' · ' + name, category: 'eb3', durationFrames: 90,
    params: [R('strength', '场景动作强度', 'look', 0, 1, 0.01, 1),
    ...(([3, 4, 6].includes(st.number) || (st.number === 9 && !id.endsWith('-1'))) ? [C('accent', '强调颜色', st.cfg.accent)] : []),
    ...(st.number === 5 ? [T('headline', '画中标题', '')] : [])]
  })
}
TRACK_SOFT_EFFECTS.push(...filmEffects19, E19_RING_EFFECT, E19_CIRCLE_EFFECT, E19_CIRCLE_FX, E19_SLOT_EFFECT, E19_LOCK_EFFECT, E19_SAND_EFFECT, E19_DEEP_EFFECT)
// ── 编排时间串 ───────────────────────────────────────────────────────
const list = (x: unknown): string[] => (Array.isArray(x) ? x.map(String) : typeof x === 'string' ? x.split(/[|；;]/) : []).map((s) => s.trim()).filter(Boolean)
const dataOf = (o: Record<string, unknown>, itemsKey = 'items'): DemoData => {
  const items0 = list(o[itemsKey])
  const nums = items0.map((s) => Number(s.split('=')[1])).filter((n) => Number.isFinite(n))
  const items = items0.map((s) => s.split('=')[0]!.trim())
  const d: DemoData = { ...(o.title ? { title: String(o.title) } : {}), ...(items.length ? { items } : {}), ...(nums.length === items.length && nums.length ? { nums } : {}), ...(o.a ? { a: String(o.a) } : {}), ...(o.b ? { b: String(o.b) } : {}), ...(o.note ? { note: String(o.note) } : {}), ...(o.unit ? { unit: String(o.unit) } : {}), ...(Number.isInteger(o.hi) ? { hi: Number(o.hi) } : {}) }
  if (o.num !== undefined && Number.isFinite(Number(o.num))) d.nums = [Number(o.num)]
  return d
}
const PLACES = new Set(['top', 'below', 'full', 'win'])
const BGS = new Set(Object.keys(FULL_BG_NAME))
const beatCache = new Map<string, TScene[]>()
export function parseSoftBeats(raw: string): TScene[] {
  if (!raw) return []
  const hit = beatCache.get(raw)
  if (hit) return hit
  const out: TScene[] = []
  for (const row of raw.split('|')) {
    const m = /^\s*(\d+(?:\.\d+)?)\s+(\{.*\})\s*$/.exec(row)
    if (!m) continue
    try {
      const o = JSON.parse(m[2]!) as Record<string, unknown>
      const words = list(o.words)
      const items = list(o.listItems)
      out.push({
        t: Number(m[1]),
        ...(o.revision === 2 && Number.isInteger(o.film) && Number(o.film) > 0 && Number(o.film) <= 9 ? { film: Number(o.film) } : {}),
        ...(o.revision === 2 ? { revision: 2, role: typeof o.role === 'string' ? o.role : undefined } : {}),
        ...([1, 2, 3].includes(Number(o.shot)) ? { shot: Number(o.shot), headline: String(o.headline ?? '') } : {}),
        ...(typeof o.kw === 'string' && words.length ? { kw: o.kw, words } : {}),
        ...(typeof o.list === 'string' && items.length >= 2 ? { list: o.list, items } : {}),
        ...(typeof o.mg === 'string' ? { mg: o.mg, data: dataOf(o) } : {}),
        ...(typeof o.place === 'string' && PLACES.has(o.place) ? { place: o.place as MgPlace } : {}),
        ...(typeof o.bg === 'string' && BGS.has(o.bg) ? { bg: o.bg as FullBg } : {}),
        ...(o.mat ? { broll: -1 } : {}),
        ...(o.visual && typeof o.visual === 'object' && Object.hasOwn(MEDIA_MODES, String((o.visual as E19Visual).mode)) ? { visual: o.visual as E19Visual } : {}),
        ...(typeof o.zoom === 'string' ? { zoom: o.zoom } : {}),
        ...(typeof o.trans === 'string' ? { trans: o.trans } : {}),
        ...(typeof o.win === 'string' ? { win: o.win } : {})
      })
    } catch {
      continue
    }
  }
  out.sort((a, b) => a.t - b.t)
  if (beatCache.size > 24) beatCache.clear()
  beatCache.set(raw, out)
  return out
}
/** B-roll 段（broll = -1）按 __materialAt 找最近的素材位，找不到就按顺序 */
function assignPics(scenes: TScene[], v: MotionValues, n: number): TScene[] {
  const at = strParam(v, '__materialAt', '').split(',').map((x) => (x.trim() ? Number(x) : NaN))
  const ids: string[] = strParam(v, '__storyIds', '').split(',')
  let ord = 0
  return scenes.map((s) => {
    if (s.visual) {
      // 同一步同时上轨，按轨道次序取多机位。只认这个切点，不能借用下一个镜头。
      const candidates = at.flatMap((a, i) => Number.isFinite(a) && (Math.abs(a - s.t) < .055 || (s.t === 0 && a < 0)) ? [i] : [])
      const available = new Set(candidates)
      // 分镜同时打开的几个机位以脚本顺序为准。用户后来替换素材时，仍允许原切点的新素材接替。
      const slots = (s.visual.inputs ?? []).map(id => {
        const index = candidates.find(j => available.has(j) && ids[j] === id)
        if (index !== undefined) available.delete(index)
        return index
      })
      const rest = [...available]
      return { ...s, slots: (slots.length ? slots.map(i => i ?? rest.shift()) : rest).filter((k): k is number => k !== undefined).slice(0, s.visual.count ?? 1) }
    }
    if (s.broll !== -1) return s
    let i = at.findIndex((a) => Number.isFinite(a) && a >= s.t - 0.6 && a < s.t + 4)
    if (i < 0) i = Math.min(ord, Math.max(0, n - 1))
    ord += 1
    return { ...s, broll: n ? i : undefined }
  })
}
/** 不许全屏 MG：全屏那几种改叠在字幕下 */
const noFull = (scenes: TScene[], st: TrackStyle): TScene[] => scenes.map((s) => {
  if (!s.mg) return s
  const place = s.place ?? st.mgs.find((m) => m.id === s.mg)?.place
  return place === 'full' ? { ...s, place: 'below' } : s
})
function outerScene(v: MotionValues): TScene {
  const kw = strParam(v, 'kw', '')
  const lst = strParam(v, 'list', '')
  const mg = strParam(v, 'mg', '')
  const place = strParam(v, 'mgPlace', '')
  const bg = strParam(v, 'fullBg', '')
  return {
    t: 0,
    ...(kw ? { kw, words: list(strParam(v, 'words', '')) } : {}),
    ...(lst ? { list: lst, items: list(strParam(v, 'listItems', '')) } : {}),
    ...(mg ? { mg, data: dataOf({ title: strParam(v, 'mgTitle', ''), items: strParam(v, 'mgItems', '') }) } : {}),
    ...(mg && PLACES.has(place) ? { place: place as MgPlace } : {}),
    ...(mg && BGS.has(bg) ? { bg: bg as FullBg } : {}),
    ...(mg && place === 'win' ? { win: strParam(v, 'win', '') || undefined, ...(BGS.has(strParam(v, 'winBg', '')) ? { bg: strParam(v, 'winBg', '') as FullBg } : {}) } : {})
  }
}
const picsOf = (v: MotionValues, tools: Parameters<Eb3Painter>[5]): Array<Pict | null> => {
  const out: Array<Pict | null> = []
  const timelineSlots = strParam(v, '__materialAt', '').split(',').length
  const count = Math.max(24, timelineSlots)
  for (let i = 1; i <= count; i += 1) {
    const p = strParam(v, i === 1 ? 'img' : 'img' + i, '')
    if (!p && i > 4 && i > timelineSlots) break
    const pic = p ? pictOf(tools.image(p) ?? null) : null
    out.push(pic ? { img: pic.img, iw: pic.iw, ih: pic.ih } : null)
  }
  return out
}

// ── 头的位置 ─────────────────────────────────────────────────────────
type Box = { x: number; y: number; w: number; h: number }
type Crop = { sx: number; sy: number; sw: number; sh: number }
type Sample = { t: number; x: number; y: number; w: number; h: number }
const trackCache = new Map<string, Sample[]>()
function parseTrack(s: string): Sample[] {
  let hit = trackCache.get(s)
  if (hit) return hit
  hit = s.split(';').map((p) => p.split(',').map(Number)).filter((a) => a.length === 5 && a.every(Number.isFinite) && a[3]! > 0.005)
    .map(([t, x, y, w, h]) => ({ t: t!, x: x!, y: y!, w: w!, h: h! })).sort((a, b) => a.t - b.t)
  // 量错的点（脸框忽然变大一倍、中心乱跳）丢掉，按前后的点插值：跟头运镜和文字位置都不会被拽一下
  hit = dropTrackOutliers(hit)
  if (trackCache.size > 30) trackCache.clear()
  trackCache.set(s, hit)
  return hit
}
/**
 * 取景框：片段在画布上的可见部分（box 和画布相交）里，按画布的宽高比取一块、按头居中（横拍放进竖屏时左右裁，头留在构图里）。
 * 可见部分已经铺满画布就不裁。
 */
function cropOf(box: Box, W: number, H: number, face: Box): Crop | undefined {
  const x0 = Math.max(0, box.x)
  const y0 = Math.max(0, box.y)
  const x1 = Math.min(W, box.x + box.w)
  const y1 = Math.min(H, box.y + box.h)
  if (x0 <= 0.5 && y0 <= 0.5 && x1 >= W - 0.5 && y1 >= H - 0.5) return undefined
  const cw0 = x1 - x0
  const ch0 = y1 - y0
  if (cw0 < 4 || ch0 < 4) return undefined
  const ar = W / H
  const sw = Math.min(cw0, ch0 * ar)
  const sh = sw / ar
  const fx = face.x + face.w / 2
  const fy = face.y + face.h * 0.4
  const sx = Math.min(x1 - sw, Math.max(x0, fx - sw / 2))
  const sy = Math.min(y1 - sh, Math.max(y0, fy - sh * 0.4))
  return { sx, sy, sw, sh }
}
const FPS = 10
const headCache = new Map<string, HeadTrack>()
/** 量好的头（源画面 0–1，整段秒）→ 这条效果的本地时间、取景后的画布像素，按 10 帧 / 秒线性插值 */
function headTrackOf(ss: Sample[], base: number, dur: number, box: Box, crop: Crop | undefined, W: number, H: number, face0: Box, key: string): HeadTrack {
  const hit = headCache.get(key)
  if (hit) return hit
  const map = (b: Box): HeadSample => {
    const x = box.x + b.x * box.w
    const y = box.y + b.y * box.h
    const w = b.w * box.w
    const h = b.h * box.h
    if (!crop) return { x, y, w, h, roll: 0 }
    const k = W / crop.sw
    return { x: (x - crop.sx) * k, y: (y - crop.sy) * (H / crop.sh), w: w * k, h: h * (H / crop.sh), roll: 0 }
  }
  const n = Math.max(1, Math.ceil(dur * FPS) + 1)
  const frames: Array<HeadSample | null> = []
  const still = map({ x: (face0.x - box.x) / box.w, y: (face0.y - box.y) / box.h, w: face0.w / box.w, h: face0.h / box.h })
  let j = 0
  for (let i = 0; i < n; i += 1) {
    const t = base + i / FPS
    if (!ss.length) { frames.push(still); continue }
    while (j < ss.length - 2 && ss[j + 1]!.t <= t) j += 1
    const a = ss[j]!
    const b = ss[Math.min(ss.length - 1, j + 1)]!
    const u = b.t > a.t ? Math.min(1, Math.max(0, (t - a.t) / (b.t - a.t))) : 0
    // 两个量点隔太远（中间没认到脸）就停在近的那个，不硬插
    const p = b.t - a.t > 3 ? (u < 0.5 ? a : b) : { t, x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u, w: a.w + (b.w - a.w) * u, h: a.h + (b.h - a.h) * u }
    frames.push(map(p))
  }
  const out = { fps: FPS, frames }
  if (headCache.size > 12) headCache.clear()
  headCache.set(key, out)
  return out
}
/** 字幕标重点：字幕本来没有 **…** 时，按 subKeys 标第一个出现的词 */
function markSub(raw: string, keys: string[], noEcho=false): string {
  if (!raw || raw.includes('**')) return raw
  const k = keys.find((w) => w && raw.includes(w))
  if (noEcho && k && raw.trim()===k) return raw
  return k ? raw.replace(k, `**${k}**`) : raw
}
const tunedOf = (st: TrackStyle, v: MotionValues): TrackStyle => tuneTrackStyle(st, {
  text: strParam(v, 'ink', st.cfg.text),
  accent: strParam(v, 'accent', st.cfg.accent),
  glowK: numParam(v, 'glow', st.cfg.glowK),
  font: strParam(v, 'font', '') ? effectFontDef(strParam(v, 'font', '')).family : '',
  shake: numParam(v, 'shake', 1),
  zoomAmt: numParam(v, 'zoomAmt', 1),
  ...(st.lock ? { lockZoom: numParam(v, 'lockZoom', st.lock.zoom), lockX: numParam(v, 'lockX', st.lock.x), lockY: numParam(v, 'lockY', st.lock.y) } : {}),
  autoShadow: boolParam(v, 'autoShadow', true)
})
let personCanvas: HTMLCanvasElement | null = null
/** 人像（抠好的透明视频那一层这一帧的画面）按原画的位置画进一张整屏画布，和原画对齐 */
function personFrame(tools: Parameters<Eb3Painter>[5], token: string, box: Box, W: number, H: number): HTMLCanvasElement | null {
  if (!token || typeof document === 'undefined') return null
  const pict = pictOf(tools.image(token) ?? null)
  if (!pict) return null
  personCanvas ??= document.createElement('canvas')
  if (personCanvas.width !== W || personCanvas.height !== H) {
    personCanvas.width = W
    personCanvas.height = H
  }
  const g = personCanvas.getContext('2d')
  if (!g) return null
  g.setTransform(1, 0, 0, 1, 0, 0)
  g.clearRect(0, 0, W, H)
  g.drawImage(pict.img, box.x, box.y, box.w, box.h)
  return personCanvas
}
const paint: Eb3Painter = (work, c, box, item, v, tools) => {
  const act = ACTIONS.get(item.id)
  const st0 = act?.st ?? BY_ID.get(item.id)?.st
  if (!st0) return
  const st = tunedOf(st0, v)
  const { W, H } = frameOf(work)
  const t = timeOf(item)
  const dur = Math.max(0.1, item.duration ?? 6)
  const matted = isMatted(work, c, box, item)
  const snap = tools.snapshot('e2s', work)
  const orig = matted ? originalFrame(tools, v, box, W, H) : null
  // 只抠了一部分时间：效果条加在原画上，这一帧在场的人像由引擎按 __depthMattes 交进来（__person）
  const person = matted ? null : personFrame(tools, strParam(v, '__person', ''), box, W, H)
  const pics = picsOf(v, tools)
  let scenes = parseSoftBeats(strParam(v, 'beats', ''))
  if (act) scenes = [{ t: 0, shot: act.shot, headline: strParam(v, 'headline', '') }]
  if (!scenes.length) scenes = [{ ...outerScene(v), ...(st.story ? { shot: Number(strParam(v, 'shot', '1')), headline: strParam(v, 'headline', '') } : {}) }]
  if (st.story) scenes = scenes.map(s => ({ ...s, strength: numParam(v, 'strength', 1) }))
  scenes = assignPics(scenes, v, pics.filter(Boolean).length)
  if (!hasFull(st0)) scenes = noFull(scenes.map((s) => (s.broll !== undefined ? { ...s, broll: undefined } : s)), st)
  else if (strParam(v, 'fullMg', 'on') === 'off') scenes = noFull(scenes, st)
  const zoom = strParam(v, 'zoom', '')
  if (zoom) scenes = scenes.map((s) => (s.zoom ? s : { ...s, zoom }))
  const face0 = faceRect(item, box, snap)
  const crop = cropOf(box, W, H, face0)
  const trackRaw = strParam(v, 'track', '')
  const base = numParam(v, 'trackBase', 0)
  const track = headTrackOf(parseTrack(trackRaw), base, dur, box, crop, W, H, face0, [trackRaw.length, trackRaw.slice(0, 40), base, dur.toFixed(2), box.x, box.y, box.w, box.h, W, H, crop ? 1 : 0, Math.round(face0.x), Math.round(face0.y)].join('|'))
  const base0 = orig ?? snap
  const host: TrackHost | null = base0 ? {
    img: base0, cut: matted ? snap : person, iw: W, ih: H, track, tt: t, ...(crop ? { crop } : {}),
    sourceHead: face0,
    fixedHead: crop ? { x: (face0.x - crop.sx) * W / crop.sw, y: (face0.y - crop.sy) * H / crop.sh, w: face0.w * W / crop.sw, h: face0.h * H / crop.sh } : face0,
    fixedTile(ctx, win, room, circle = false, progress = 1) {
      const source = contentRect(box, W, H)
      const area = solveHostCrop(source, win, face0, { headroom: room, headFrac: .53, circle })
      // 仅在从全屏缩入或离开时插值，窗口停留期间始终原样使用平均框。
      if (progress < 1) {
        const mix = (a: number, b: number) => a + (b - a) * progress
        area.x = mix(crop?.sx ?? 0, area.x)
        area.y = mix(crop?.sy ?? 0, area.y)
        area.w = mix(crop?.sw ?? W, area.w)
        area.h = mix(crop?.sh ?? H, area.h)
      }
      drawHostCrop(ctx, base0, source, area, win)
    }
  } : null
  c.save()
  c.setTransform(1, 0, 0, 1, 0, 0)
  c.globalAlpha = 1
  c.globalCompositeOperation = 'source-over'
  c.filter = 'none'
  if (matted) c.clearRect(0, 0, W, H)
  const keys = strParam(v, 'subKeys', '').split('/').map((s) => s.trim()).filter(Boolean)
  const subOn2 = !act && boolParam(v, 'subs', true)
  paintTrackFrame(c, {
    W, H, t, style: st, scenes, host, pics,
    sub: subOn2 ? markSub(strParam(v, '__sub', ''), keys, numParam(v,'subStartOpacity',0)>0 && [29,30,32,33].includes(st.number)) : '',
    subT: numParam(v, '__subT', 1),
    subKind: strParam(v, 'subLook', st.subDefault),
    subScale: numParam(v, 'subSize', 1),
    subStartOpacity: numParam(v,'subStartOpacity',0),
    subSmallScale: numParam(v,'subSmallScale',1),
    ...(st0.story ? {
      subShiftY: numParam(v, 'subShiftY', 0),
      // 整片字幕有自己的亮底和暗底配色。只有显式改动才覆盖，恢复默认后继续自动适应纸面和现场。
      filmText: {
        ink: st.cfg.text !== st0.cfg.text ? st.cfg.text : undefined,
        accent: st.cfg.accent !== st0.cfg.accent ? st.cfg.accent : undefined,
        family: strParam(v, 'font', '') ? effectFontDef(strParam(v, 'font', '')).family : undefined,
        glow: st.cfg.glowK !== st0.cfg.glowK ? st.cfg.glowK : undefined
      }
    } : {}),
    dur,
    inSec: numParam(v, 'enterSec', 0.55),
    outSec: numParam(v, 'leaveSec', 0.3)
  })
  c.restore()
}
export const TRACK_SOFT_PAINTERS: Record<string, Eb3Painter> = { ...Object.fromEntries([...ALL, ...SCENES].map((x) => [x.id, paint])), ...filmPaint19, [E19_RING_ID]: E19_RING_PAINTER, [E19_CIRCLE_EFFECT.id]: E19_CIRCLE_PAINTER, [E19_CIRCLE_FX.id]: E19_CIRCLE_FX_PAINTER, [E19_SLOT_EFFECT.id]: E19_SLOT_PAINTER, [E19_LOCK_ID]: E19_LOCK_PAINTER, [E19_SAND_ID]: E19_SAND_PAINTER, [E19_DEEP_ID]: E19_DEEP_PAINTER }

/** 效果窗口缩略图：灰色人像剪影当主画面 + 这一种风格的人后大字 */
export function paintTrackSoftThumb(c: CanvasRenderingContext2D, id: string, w: number, h: number): boolean {
  if (id.startsWith('fx-e19-film-')) return overlayThumb19(c, id, w, h)
  if (id === E19_RING_ID) return paintRingThumb(c, id, w, h)
  if (id === E19_CIRCLE_EFFECT.id || id === E19_CIRCLE_FX.id) return paintCircleThumb(c, id, w, h)
  if (id === E19_SLOT_EFFECT.id) return paintSlotThumb(c, id, w, h)
  if (id === E19_LOCK_ID) return paintLockThumb(c, id, w, h)
  if (id === E19_SAND_ID) return paintSandThumb(c, id, w, h)
  if (id === E19_DEEP_ID) return paintDeepThumb(c, id, w, h)
  const act = ACTIONS.get(id)
  const st = act?.st ?? BY_ID.get(id)?.st
  if (!st || typeof document === 'undefined') return false
  const fake = document.createElement('canvas')
  fake.width = w
  fake.height = h
  const g = fake.getContext('2d')!
  g.fillStyle = '#5f6670'
  g.fillRect(0, 0, w, h)
  g.fillStyle = '#c9b8a6'
  g.beginPath()
  g.arc(w * 0.5, h * 0.42, Math.min(w, h) * 0.14, 0, Math.PI * 2)
  g.fill()
  g.fillStyle = '#3d4552'
  g.beginPath()
  g.ellipse(w * 0.5, h * 1.02, Math.min(w, h) * 0.36, Math.min(w, h) * 0.4, 0, Math.PI, 0)
  g.fill()
  const S = Math.min(w, h)
  const face = { x: w / 2 - S * 0.1, y: h * 0.42 - S * 0.13, w: S * 0.2, h: S * 0.26, roll: 0 }
  const behind = st.kws.find((k) => k.at === 'behind') ?? st.kws[0]!
  c.save()
  paintTrackFrame(c, { W: w, H: h, t: 1.6, style: st, scenes: st.story ? [{ t: 0, shot: act?.shot ?? 1, headline: st.name }] : [{ t: 0, kw: behind.id, words: ['开场'] }], host: { img: fake, cut: null, iw: w, ih: h, track: { fps: 10, frames: [face] }, tt: 0 }, pics: [], sub: st.story ? '' : '开场的第一句话，就要给出**承诺**', subT: 1, dur: 6 })
  c.restore()
  return true
}

// ── 给编排工具报位置：字幕和脸在画面上的高度 ─────────────────────────
export type SoftLayoutFacts = {
  /** 用到的字幕排法 */
  subLook: string
  /** 字幕（含放大的关键词、上下小字）的上沿、中线、下沿：画面高度的比例（0 = 顶，1 = 底），取中位数 */
  sub: { top: number; mid: number; bottom: number }
  /** 脸（额头到下巴）：中位数和量到的最低下巴 */
  face: { top: number; chin: number; chinMax: number }
  /** 下巴到字幕上沿最小的距离（画面高度的比例，负数 = 有重叠） */
  minGap: number
  /** 量到脸的点数、其中下巴压进字幕的点数 */
  samples: number
  overlap: number
  /** 字幕下沿到画面底的空地（画面高度的比例） */
  roomBelow: number
}
const median = (a: number[]): number => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)]! : 0 }
/**
 * 按量到的头（源画面 0–1）和字幕排法，算 29–33 胸前字幕和脸在画面上的位置（和 paintTrackFrame 同一套取景、chestPos、chestSubExtent；
 * 不含跟头晃动和关键词缩放那一点点变化）。编排工具把它报给 AI：AI 不用猜「字幕会不会压到脸」。
 */
export function softLayoutFacts(o: { style: number; W: number; H: number; srcW: number; srcH: number; faces: Box[]; subLook?: string; subSize?: number; family?: 'e2s' | 'e15' | 'e19' }): SoftLayoutFacts | null {
  const st = (o.family === 'e19' ? STORY_STYLES : o.family === 'e15' ? PREMIUM_STYLES : TRACK_STYLES).find((s) => s.number === o.style)
  const { W, H } = o
  if (!st || !o.faces.length || W <= 0 || H <= 0) return null
  const compact = !o.family || o.family === 'e2s'
  const samples = compact ? dropTrackOutliers(o.faces) : o.faces
  if (!samples.length) return null
  const look = st.subs.find((x) => x.id === o.subLook) ? o.subLook! : st.subDefault
  const kind = (st.subs.find((x) => x.id === look) ?? st.subs[0]!).kind
  const sc = o.srcW > 0 && o.srcH > 0 ? Math.min(W / o.srcW, H / o.srcH) : 0
  const box: Box = sc ? { x: (W - o.srcW * sc) / 2, y: (H - o.srcH * sc) / 2, w: o.srcW * sc, h: o.srcH * sc } : { x: 0, y: 0, w: W, h: H }
  const px = (b: Box): Box => ({ x: box.x + b.x * box.w, y: box.y + b.y * box.h, w: b.w * box.w, h: b.h * box.h })
  const mid0 = { x: median(samples.map((f) => f.x)), y: median(samples.map((f) => f.y)), w: median(samples.map((f) => f.w)), h: median(samples.map((f) => f.h)) }
  const crop = cropOf(box, W, H, px(mid0))
  const S = Math.min(W, H)
  const size = S * (H > W ? 0.058 : 0.05) * (o.subSize ?? 1)
  const ext = chestSubExtent(kind)
  const tops: number[] = [], mids: number[] = [], bots: number[] = [], fTop: number[] = [], chins: number[] = [], gaps: number[] = []
  for (const f of samples) {
    const p = px(f)
    const k = crop ? W / crop.sw : 1
    const kh = crop ? H / crop.sh : 1
    const p1 = crop ? { x: (p.x - crop.sx) * k, y: (p.y - crop.sy) * kh, w: p.w * k, h: p.h * kh } : p
    // 跟头运镜的固定放大（以画面中心放大 1 + 2 × 能挪的范围，见 trackKit headCamera）：脸跟着放大、离中心远一点
    const z = 1 + 2 * st.shake.amp
    const hb = headBoxOf({ x: W / 2 + (p1.x - W / 2) * z, y: H / 2 + (p1.y - H / 2) * z, w: p1.w * z, h: p1.h * z })
    const y = chestPos(W, H, hb, compact).y
    const top = y - ext.up * size
    tops.push(top / H); mids.push(y / H); bots.push((y + ext.down * size) / H)
    fTop.push(hb.y / H); chins.push((hb.y + hb.h) / H); gaps.push((top - (hb.y + hb.h)) / H)
  }
  const r3 = (n: number): number => Math.round(n * 1000) / 1000
  return {
    subLook: look,
    sub: { top: r3(median(tops)), mid: r3(median(mids)), bottom: r3(median(bots)) },
    face: { top: r3(median(fTop)), chin: r3(median(chins)), chinMax: r3(Math.max(...chins)) },
    minGap: r3(Math.min(...gaps)),
    samples: samples.length,
    overlap: gaps.filter((g) => g < 0).length,
    roomBelow: r3(1 - median(bots))
  }
}
