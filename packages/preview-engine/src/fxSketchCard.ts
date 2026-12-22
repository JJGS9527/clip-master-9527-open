/**
 * 律动图文 风格7「手绘卡片」的视频效果：
 * - fx-er2-s7         整片：一条效果条盖住整段口播，按时间串 beats 逐段换版式 / 演示卡 / 关键词摆放 / 动画；
 * - fx-er2-sk-layout  单独一种版式（44 种：主画面卡片 F01–F22、主画面小窗 P01–P22）；
 * - fx-er2-sk-words   单独一种关键词摆放（W01–W25）；
 * - fx-er2-sk-demo    单独一张演示卡（D01–D38）。
 * 画法都在 sketchCardScene.ts（paintSketchFrame）。字幕效果自己画（__sub），9:16 在离底部约 1/3 处，其他画幅在底部。
 */
import { boolParam, numParam, strParam, type MotionParamDef, type MotionValues } from './motionParams'
import type { Eb3EffectDef, Eb3Painter } from './fxEb3'
import { B, C, I, R, Sel, T, faceRect, frameOf, pictOf, sec, timeOf } from './fxWgKit'
import { hostContent, hostFocus } from './fxEb7TfLayout'
import { drawCard, drawPaper, fontOf, inset, prog, setFont, SK_FONTS, SK_HOST_SHAPES, SK_PALETTES, SK_PAPERS, skTheme } from './sketchCardKit'
import { SK_LAYOUTS } from './sketchCardLayouts'
import { SK_WORDS, SK_WORD_SAMPLES, SK_WORD_DEFAULT } from './sketchCardWords'
import { SK_ANIMS, skAnimSec, skPose, withPose } from './sketchCardMotion'
import { drawSkDemo, SK_DEMOS, skDemoSample, type SkPict } from './sketchCardDemos'
import { paintSketchFrame, type SkLook, type SkScene } from './sketchCardScene'

export const SK_WHOLE_ID = 'fx-er2-s7'
export const SK_PART_PREFIX = 'fx-er2-sk-'
const LAYOUT_OPTS: Array<[string, string]> = SK_LAYOUTS.map((l) => [l.id, (l.kind === 'frame' ? '主画面卡片 · ' : '主画面小窗 · ') + l.id.toUpperCase() + ' ' + l.name])
const WORD_OPTS: Array<[string, string]> = SK_WORDS.map(([id, n]) => [id, id.toUpperCase() + ' ' + n])
const DEMO_OPTS: Array<[string, string]> = SK_DEMOS.map(([id, n]) => [id, id.toUpperCase() + ' ' + n])
const ANIM_OPTS: Array<[string, string]> = SK_ANIMS.map(([id, n]) => [id, id.toUpperCase() + ' ' + n])
/** 有某种块（M 主卡 / N 便签 / K 关键词 / P 素材 / S 要点）的版式：这些块的文字参数只在这些版式下显示 */
const withRole = (r: string): string[] => SK_LAYOUTS.filter((l) => l.land[0].includes(r) || l.port[0].includes(r)).map((l) => l.id)
const POLAROID = SK_LAYOUTS.filter((l) => l.shape === 'polaroid').map((l) => l.id)
/** 演示卡里用到 a / b / note 的那几款 */
const DEMO_A = ['d06', 'd07', 'd13', 'd16', 'd17', 'd18', 'd19', 'd22', 'd23', 'd24', 'd25', 'd28', 'd29', 'd32', 'd35', 'd36', 'd37']
const DEMO_B = ['d07', 'd13', 'd16', 'd17', 'd18', 'd23', 'd32', 'd35', 'd37']
const DEMO_NOTE = ['d03', 'd04', 'd06', 'd12', 'd13', 'd16', 'd24', 'd25', 'd27', 'd29', 'd32']
const onLayout = (p: MotionParamDef, ids: string[]): MotionParamDef => ({ ...p, when: [{ key: 'layout', is: ids }] })

/** 外观：所有效果共用 */
const LOOK: MotionParamDef[] = [
  Sel('palette', '配色（强调色）', 'look', 'lilac', SK_PALETTES.map(([id, n]) => [id, n])),
  B('customAccent', '自定义强调色', 'look', false),
  { ...C('accent', '强调色', '#D9735A'), when: [{ key: 'customAccent', is: [true] }] },
  C('ink', '正文墨色', '#18181C'),
  C('card', '卡片底色', '#FFFFFF'),
  Sel('paper', '纸面', 'look', 'mist', SK_PAPERS),
  Sel('font', '标题与正文字体', 'look', 'sans', SK_FONTS.map(([id, n]) => [id, n])),
  R('radius', '卡片圆角（占短边）', 'look', 0, 0.06, 0.001, 0.022),
  R('shadow', '卡片投影', 'look', 0, 2, 0.01, 1),
  R('sketch', '铅笔描边手抖', 'look', 0, 2, 0.01, 1),
  { ...R('lineW', '铅笔描边粗细', 'look', 0.5, 5, 0.1, 1.8, 'px'), when: [{ key: 'sketch', not: [0] }] },
  R('doodles', '边角涂鸦大小（0 = 不画）', 'look', 0, 2, 0.01, 1),
  R('idle', '卡片呼吸浮动', 'anim', 0, 3, 0.01, 1),
  R('camera', '镜头慢推（每段推近多少，0 = 不推）', 'anim', 0, 0.08, 0.001, 0),
  R('faceFrac', '主画面取景（脸高占窗口，0 = 铺满）', 'look', 0, 0.6, 0.01, 0.3)
]
const CHROME: MotionParamDef[] = [
  T('agendaTitle', '目录条标题', '本期目录'),
  T('chapters', '目录章节（秒 名字，| 分隔；没写秒就平均分）', '开场|离群值|为什么有效|千篇一律|怎么做'),
  B('timer', '目录条显示计时', 'look', true),
  { ...T('hostLabel', '拍立得窗口下方手写字', ''), whenAny: [{ key: 'shape', is: ['polaroid'] }, { key: 'layout', is: POLAROID }] },
  B('subs', '显示时间线字幕', 'look', true),
  { ...R('capSize', '字幕字号', 'look', 0.5, 1.6, 0.01, 1), when: [{ key: 'subs', is: [true] }] },
  { ...B('capMark', '字幕重点词刷马克笔', 'look', true), when: [{ key: 'subs', is: [true] }] }
]
const TIMING: MotionParamDef[] = [
  Sel('anim', '卡片入场动画', 'anim', 'a01', ANIM_OPTS),
  sec(R('morph', '换版式用时（也是主画面窗入场用时）', 'anim', 0.15, 1.5, 0.01, 0.55)),
  sec(R('stagger', '卡片依次入场间隔', 'anim', 0, 0.4, 0.01, 0.08))
]
const IMGS: MotionParamDef[] = [I('img', '素材 1（素材位）'), I('img2', '素材 2（素材位）'), I('img3', '素材 3（素材位）'), I('img4', '素材 4（素材位）')]
/** 单段内容（独立效果用；整片效果在 beats 里每段写） */
const CONTENT: MotionParamDef[] = [
  onLayout(T('tag', '主卡标签', '第 2 章 · 离群值'), withRole('M')),
  onLayout(T('title', '主卡标题第一行', '离群值理论，'), withRole('M')),
  onLayout(T('title2', '主卡标题第二行（强调色）', '正在让视频变得一样'), withRole('M')),
  onLayout(Sel('demo', '主卡里的演示', 'look', 'd25', DEMO_OPTS), withRole('M')),
  onLayout(T('items', '演示条目（| 分隔；数据写「名称=数值」；空 = 用示例）', ''), withRole('M')),
  { ...T('dtitle', '演示小标题 / 词条（a）', ''), when: [{ key: 'layout', is: withRole('M') }, { key: 'demo', is: DEMO_A }] },
  { ...T('dnote', '演示注释（note）', ''), when: [{ key: 'layout', is: withRole('M') }, { key: 'demo', is: DEMO_NOTE }] },
  onLayout(T('side', '要点卡条目（| 分隔；空 = 用目录章节）', ''), withRole('S')),
  { ...onLayout(T('sideTitle', '要点卡标题', '要点'), withRole('S')), whenAny: [{ key: 'side', not: [''] }, { key: 'chapters', not: [''] }] },
  onLayout(T('kw', '关键词卡的词', '千篇一律'), withRole('K')),
  onLayout(T('note', '便签卡手写字', '先有观点，再借包装'), withRole('N')),
  onLayout(T('picCap', '素材卡图注', ''), withRole('P'))
]

export const SK_EFFECTS: Eb3EffectDef[] = [
  {
    id: SK_WHOLE_ID,
    name: '律动图文 · 手绘卡片（整片）',
    category: 'eb3',
    durationFrames: 450,
    params: [
      ...LOOK,
      // 整片的目录章节由编排写（chapter 步骤），默认空着，不带示例章节
      ...CHROME.map((p) => (p.key === 'chapters' ? { ...p, default: '' } : p)),
      ...TIMING,
      Sel('layout', '没有编排时的版式', 'look', 'f01', LAYOUT_OPTS),
      ...CONTENT,
      { ...T('beats', '整片编排（秒 {json}，| 分隔）', ''), hidden: true },
      B('mg', '纯配音（主画面位放 MG）', 'look', false),
      ...IMGS
    ]
  },
  {
    id: SK_PART_PREFIX + 'layout',
    name: '手绘卡片 · 版式（主画面卡片 / 小窗，44 种）',
    category: 'eb3',
    durationFrames: 180,
    params: [Sel('layout', '版式', 'look', 'f01', LAYOUT_OPTS), Sel('shape', '主画面窗形状（空 = 版式默认）', 'look', '', [['', '版式默认'], ...SK_HOST_SHAPES]), ...LOOK, ...CHROME, ...TIMING.slice(0, 1), ...CONTENT, ...IMGS]
  },
  {
    id: SK_PART_PREFIX + 'words',
    name: '手绘卡片 · 关键词摆放（25 种）',
    category: 'eb3',
    durationFrames: 150,
    params: [Sel('word', '摆放方式', 'look', 'w01', WORD_OPTS), T('words', '关键词（| 分隔，1–6 个；**词** 上强调色；空 = 用示例）', ''), ...LOOK, ...CHROME.filter((p) => !['agendaTitle', 'timer', 'hostLabel'].includes(p.key)), ...TIMING.slice(0, 1), T('side', '要点卡条目（竖屏下方，| 分隔）', '')]
  },
  {
    id: SK_PART_PREFIX + 'demo',
    name: '手绘卡片 · 演示卡（38 种）',
    category: 'eb3',
    durationFrames: 150,
    params: [Sel('demo', '演示卡', 'look', 'd01', DEMO_OPTS), T('title', '卡片标题', ''), T('items', '条目（| 分隔；数据写「名称=数值」；空 = 用示例）', ''), { ...T('dtitle', '词条 / 左侧标题（a）', ''), when: [{ key: 'demo', is: DEMO_A }] }, { ...T('db', '右侧标题（b）', ''), when: [{ key: 'demo', is: DEMO_B }] }, { ...T('dnote', '注释（note）', ''), when: [{ key: 'demo', is: DEMO_NOTE }] }, R('hi', '高亮第几条（0 起，-1 = 默认）', 'look', -1, 9, 1, -1), ...LOOK.filter((p) => !['faceFrac', 'doodles', 'idle', 'camera'].includes(p.key)), ...TIMING.slice(0, 1), I('img', '素材图（素材图卡用）')]
  }
]
export const SK_EFFECT_IDS = new Set(SK_EFFECTS.map((d) => d.id))

// ── 时间串 ─────────────────────────────────────────────────────────
const parseCache = new Map<string, SkScene[]>()
export function parseSkBeats(raw: string): SkScene[] {
  if (!raw) return []
  const hit = parseCache.get(raw)
  if (hit) return hit
  const out: SkScene[] = []
  for (const row of raw.split('|')) {
    const m = /^\s*(\d+(?:\.\d+)?)\s+(\{.*\})\s*$/.exec(row)
    if (!m) continue
    try {
      const o = JSON.parse(m[2]!) as Record<string, unknown>
      if (!o || typeof o !== 'object') continue
      out.push({ ...(o as Partial<SkScene>), t: Number(m[1]), kind: o.kind === 'word' ? 'word' : 'layout' } as SkScene)
    } catch {
      continue
    }
  }
  out.sort((a, b) => a.t - b.t)
  if (parseCache.size > 24) parseCache.clear()
  parseCache.set(raw, out)
  return out
}
export function parseSkChapters(raw: string, dur: number): Array<{ t: number; name: string }> {
  const rows = raw.split('|').map((s) => s.trim()).filter(Boolean)
  if (!rows.length) return []
  const timed = rows.map((r) => /^(\d+(?:\.\d+)?)\s+(.+)$/.exec(r))
  if (timed.every(Boolean)) return timed.map((m) => ({ t: Number(m![1]), name: m![2]! })).sort((a, b) => a.t - b.t)
  return rows.map((r, i) => ({ t: (dur * i) / rows.length, name: r.replace(/^\d+(?:\.\d+)?\s+/, '') }))
}
const list = (s: string): string[] => s.split('|').map((x) => x.trim()).filter(Boolean)

export function skLookOf(v: MotionValues, dur: number): SkLook {
  const th = skTheme(strParam(v, 'palette', 'lilac'), strParam(v, 'paper', 'mist'), { accent: boolParam(v, 'customAccent', false) ? strParam(v, 'accent', '') : '', ink: strParam(v, 'ink', '#18181C'), card: strParam(v, 'card', '#FFFFFF') })
  return {
    th,
    family: fontOf(strParam(v, 'font', 'sans')),
    radius: numParam(v, 'radius', 0.022),
    shadow: numParam(v, 'shadow', 1),
    sketch: numParam(v, 'sketch', 1),
    lineW: numParam(v, 'lineW', 1.8),
    idle: numParam(v, 'idle', 1),
    camera: numParam(v, 'camera', 0),
    morph: numParam(v, 'morph', 0.55),
    stagger: numParam(v, 'stagger', 0.08),
    agendaTitle: strParam(v, 'agendaTitle', '本期目录'),
    chapters: parseSkChapters(strParam(v, 'chapters', ''), dur),
    timer: boolParam(v, 'timer', true),
    capSize: numParam(v, 'capSize', 1),
    capMark: boolParam(v, 'capMark', true),
    doodles: numParam(v, 'doodles', 1),
    faceFrac: numParam(v, 'faceFrac', 0.3),
    hostLabel: strParam(v, 'hostLabel', ''),
    sub: boolParam(v, 'subs', true)
  }
}
function outerScene(v: MotionValues, kind: 'layout' | 'word'): SkScene {
  const demo = strParam(v, 'demo', 'd25')
  const items = list(strParam(v, 'items', ''))
  const side = list(strParam(v, 'side', ''))
  return {
    t: 0,
    kind,
    layout: strParam(v, 'layout', 'f01'),
    shape: strParam(v, 'shape', '') || undefined,
    word: strParam(v, 'word', 'w01'),
    words: list(strParam(v, 'words', '')),
    tag: strParam(v, 'tag', ''),
    title: strParam(v, 'title', ''),
    title2: strParam(v, 'title2', ''),
    demo,
    data: { ...(items.length ? { items } : {}), ...(strParam(v, 'dtitle', '') ? { a: strParam(v, 'dtitle', '') } : {}), ...(strParam(v, 'dnote', '') ? { note: strParam(v, 'dnote', '') } : {}) },
    side: side.length ? side : undefined,
    sideTitle: strParam(v, 'sideTitle', '要点'),
    kw: strParam(v, 'kw', ''),
    note: strParam(v, 'note', ''),
    picCap: strParam(v, 'picCap', ''),
    anim: strParam(v, 'anim', 'a01')
  }
}

/** 素材位 img、img2…（引擎按时间线上的素材数往后补位，最多看 24 个） */
const picsOf = (v: MotionValues, tools: Parameters<Eb3Painter>[5]): Array<SkPict | null> => {
  const out: Array<SkPict | null> = []
  for (let i = 1; i <= 24; i += 1) {
    const p = strParam(v, i === 1 ? 'img' : 'img' + i, '')
    if (!p && i > 4) break
    const pic = p ? pictOf(tools.image(p) ?? null) : null
    out.push(pic ? { img: pic.img, iw: pic.iw, ih: pic.ih } : null)
  }
  return out
}
/** 用到素材的段（版式里有素材卡 P、或主卡是素材图卡 D18）：按素材起点（__materialAt）对上这一段；对不上就按顺序取 */
function assignPics(scenes: SkScene[], v: MotionValues, n: number): SkScene[] {
  const at = strParam(v, '__materialAt', '')
    .split(',')
    .map((x) => (x.trim() ? Number(x) : NaN))
  let ord = 0
  return scenes.map((s) => {
    const lay = s.kind === 'layout' ? SK_LAYOUTS.find((l) => l.id === s.layout) : undefined
    const uses = s.demo === 'd18' || Boolean(lay && (lay.land[0].includes('P') || lay.port[0].includes('P')))
    if (!uses || s.pic !== undefined) return s
    let i = at.findIndex((a) => Number.isFinite(a) && Math.abs(a - s.t) < 0.6)
    if (i < 0) i = Math.min(ord, Math.max(0, n - 1))
    ord += 1
    return { ...s, pic: i }
  })
}

const paint: Eb3Painter = (work, c, box, item, v, tools) => {
  const { W, H } = frameOf(work)
  const t = timeOf(item)
  const dur = Math.max(0.1, item.duration ?? 6)
  const look = skLookOf(v, dur)
  const whole = item.id === SK_WHOLE_ID
  const mg = whole && boolParam(v, 'mg', false)
  const snap = mg ? null : tools.snapshot('er2-s7', work)
  const content = snap ? hostContent(snap, 'er2-s7') : null
  const focus = hostFocus(item.face, content ?? { x: 0, y: 0, w: W, h: H }, box)
  void faceRect
  let scenes: SkScene[]
  if (whole) {
    scenes = parseSkBeats(strParam(v, 'beats', ''))
    if (!scenes.length) scenes = [outerScene(v, 'layout')]
  } else if (item.id === SK_PART_PREFIX + 'words') scenes = [outerScene(v, 'word')]
  else if (item.id === SK_PART_PREFIX + 'demo') {
    const id = strParam(v, 'demo', 'd01')
    const items = list(strParam(v, 'items', ''))
    const hi = numParam(v, 'hi', -1)
    const sm = skDemoSample(id)
    scenes = [{ t: 0, kind: 'layout', layout: 'f03', demo: id, title: strParam(v, 'title', '') || sm.title, data: { ...(items.length ? { items } : {}), ...(strParam(v, 'dtitle', '') ? { a: strParam(v, 'dtitle', '') } : {}), ...(strParam(v, 'db', '') ? { b: strParam(v, 'db', '') } : {}), ...(strParam(v, 'dnote', '') ? { note: strParam(v, 'dnote', '') } : {}), ...(hi >= 0 ? { hi } : {}) }, anim: strParam(v, 'anim', 'a01') }]
    c.save()
    c.setTransform(1, 0, 0, 1, 0, 0)
    paintDemoOnly(c, W, H, scenes[0]!, t, look, picsOf(v, tools))
    c.restore()
    return
  } else scenes = [outerScene(v, 'layout')]
  const sub = look.sub ? strParam(v, '__sub', '') : ''
  const pics = picsOf(v, tools)
  scenes = assignPics(scenes, v, pics.length)
  c.save()
  c.setTransform(1, 0, 0, 1, 0, 0)
  c.globalAlpha = 1
  c.globalCompositeOperation = 'source-over'
  c.filter = 'none'
  paintSketchFrame(c, { W, H, t, dur, scenes, look, host: snap ? { snap, content, focus } : null, pics, sub, subT: numParam(v, '__subT', 1) })
  c.restore()
}

/** 单张演示卡：纸面上一张大白卡，卡里是标题 + 演示 */
export function paintDemoOnly(c: CanvasRenderingContext2D, W: number, H: number, s: SkScene, t: number, look: SkLook, pics: Array<SkPict | null>): void {
  const S = Math.min(W, H)
  const u = S / 1080
  drawPaper(c, W, H, look.th, t)
  const b = { x: W * 0.06, y: H * 0.07, w: W * 0.88, h: H * 0.86 }
  const pose = skPose(s.anim ?? 'a01', prog(t, 0.05, skAnimSec(s.anim ?? 'a01')), b, S)
  withPose(c, pose, b, () => drawCard(c, b, look.th, { r: look.radius * S, shadow: look.shadow, sketch: look.sketch, lineW: look.lineW * u, seed: 3, draw: pose.draw, fillA: pose.fill, dash: pose.dash }))
  const pad = S * 0.05
  let top = b.y + pad
  if (s.title) {
    setFont(c, Math.min(S * 0.06, b.w * 0.06), 900, look.family)
    c.fillStyle = look.th.ink
    c.textBaseline = 'top'
    c.fillText(s.title, b.x + pad, top)
    top += S * 0.09
  }
  // 整屏一张卡：内容区比版式里的主卡大得多，线宽和字号上限跟着放大 1.5 倍
  drawSkDemo(c, s.demo ?? 'd01', inset({ x: b.x, y: top, w: b.w, h: b.y + b.h - top }, pad, pad * 0.6), s.data ?? {}, t - 0.2, look.th, u * 1.5, { family: look.family, pics })
}

export const SK_PAINTERS: Record<string, Eb3Painter> = Object.fromEntries(SK_EFFECTS.map((d) => [d.id, paint]))

export function paintSketchThumb(c: CanvasRenderingContext2D, id: string, w: number, h: number): boolean {
  if (!SK_EFFECT_IDS.has(id)) return false
  const look = skLookOf({}, 6)
  look.chapters = parseSkChapters('开场|离群值|为什么|怎么做', 6)
  c.save()
  if (id === SK_PART_PREFIX + 'demo') paintDemoOnly(c, w, h, { t: 0, kind: 'layout', demo: 'd25', title: '离群值' }, 4, look, [])
  else
    paintSketchFrame(c, {
      W: w,
      H: h,
      t: 4,
      dur: 6,
      look: { ...look, sub: true },
      host: null,
      pics: [],
      sub: '这个原因叫**离群值理论**',
      subT: 1,
      scenes: [id === SK_PART_PREFIX + 'words' ? { t: 0, kind: 'word', word: 'w01', words: SK_WORD_SAMPLES.w01 ?? SK_WORD_DEFAULT } : { t: 0, kind: 'layout', layout: 'f01', demo: 'd25', tag: '离群值', title: '离群值理论，', title2: '让视频变得一样' }]
    })
  c.restore()
  return true
}
