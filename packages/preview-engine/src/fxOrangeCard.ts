/**
 * 律动图文 风格8「橙色章节卡」的视频效果：
 * - fx-er2-s8         整片：一条效果条盖住整段口播，按时间串 beats 逐段换版式 / 演示卡 / 关键词摆放 / 动画；
 * - fx-er2-oc-layout  单独一种版式（42 种：主画面卡片 C01–C21、主画面小窗 M01–M21）；
 * - fx-er2-oc-words   单独一种关键词摆放（K01–K22）；
 * - fx-er2-oc-demo    单独一张演示卡（E01–E40）。
 * 画法在 orangeCardScene.ts（paintOrangeFrame）。字幕效果自己画（__sub），9:16 在离底部约 1/3 处，其他画幅在底部。全程没有放大动画。
 */
import { boolParam, numParam, strParam, type MotionParamDef, type MotionValues } from './motionParams'
import type { Eb3EffectDef, Eb3Painter } from './fxEb3'
import { B, C, I, R, Sel, T, frameOf, pictOf, sec, timeOf } from './fxWgKit'
import { hostContent, hostFocus } from './fxEb7TfLayout'
import { inset, ocCard, ocFontOf, ocPaper, ocText, OC_FONTS, OC_PALETTES, OC_PAPERS, ocTheme, prog } from './orangeCardKit'
import { OC_LAYOUTS } from './orangeCardLayouts'
import { OC_WORDS, OC_WORD_DEFAULT, OC_WORD_SAMPLES } from './orangeCardWords'
import { OC_ANIMS, ocAnimSec, ocPose, withOcPose } from './orangeCardMotion'
import { drawOcDemo, OC_DEMOS, ocDemoSample, type OcPict } from './orangeCardDemos'
import { paintOrangeFrame, type OcLook, type OcScene } from './orangeCardScene'
import { parseSkChapters } from './fxSketchCard'

export const OC_WHOLE_ID = 'fx-er2-s8'
export const OC_PART_PREFIX = 'fx-er2-oc-'
const LAYOUT_OPTS: Array<[string, string]> = OC_LAYOUTS.map((l) => [l.id, (l.kind === 'card' ? '主画面卡片 · ' : '主画面小窗 · ') + l.id.toUpperCase() + ' ' + l.name])
const WORD_OPTS: Array<[string, string]> = OC_WORDS.map(([id, n]) => [id, id.toUpperCase() + ' ' + n])
const DEMO_OPTS: Array<[string, string]> = OC_DEMOS.map(([id, n]) => [id, id.toUpperCase() + ' ' + n])
const ANIM_OPTS: Array<[string, string]> = OC_ANIMS.map(([id, n]) => [id, id.toUpperCase() + ' ' + n])
const has = (r: string): string[] => OC_LAYOUTS.filter((l) => l.land[0].includes(r) || l.port[0].includes(r)).map((l) => l.id)
const onLay = (p: MotionParamDef, r: string): MotionParamDef => ({ ...p, when: [{ key: 'layout', is: has(r) }] })
/** 演示卡里用到 a / b / note 的那几款 */
const DEMO_A = ['e04', 'e05', 'e06', 'e11', 'e12', 'e16', 'e18', 'e22', 'e23', 'e25', 'e28', 'e30', 'e31', 'e32', 'e34', 'e35', 'e38', 'e39']
const DEMO_B = ['e05', 'e06', 'e11', 'e12', 'e16', 'e18', 'e22', 'e23', 'e25', 'e28', 'e30', 'e32', 'e38', 'e39']
const DEMO_NOTE = ['e04', 'e05', 'e12', 'e13', 'e20', 'e27', 'e31', 'e35', 'e38']

const LOOK: MotionParamDef[] = [
  Sel('palette', '配色（橙色系）', 'look', 'orange', OC_PALETTES.map(([id, n]) => [id, n])),
  B('customAccent', '自定义强调色', 'look', false),
  { ...C('accent', '强调色', '#2F6FED'), when: [{ key: 'customAccent', is: [true] }] },
  C('ink', '正文墨色', '#141416'),
  C('card', '卡片底色', '#FFFFFF'),
  Sel('paper', '底色', 'look', 'mist', OC_PAPERS),
  Sel('font', '标题与正文字体', 'look', 'sans', OC_FONTS.map(([id, n]) => [id, n])),
  R('radius', '卡片圆角（占短边）', 'look', 0, 0.06, 0.001, 0.024),
  R('shadow', '卡片投影', 'look', 0, 2, 0.01, 1),
  R('edge', '卡片细边（0 = 没有，和参考图一样）', 'look', 0, 2, 0.01, 0),
  R('idle', '卡片轻微浮动', 'anim', 0, 3, 0.01, 0.6),
  R('faceFrac', '主画面取景（脸高占窗口，0 = 铺满）', 'look', 0, 0.6, 0.01, 0.3)
]
const CHROME: MotionParamDef[] = [
  T('agendaTitle', '目录标题', '本期目录'),
  T('chapters', '目录章节（秒 名字，| 分隔；没写秒就平均分）', '构图|灯光|运动|配乐'),
  B('timer', '显示计时', 'look', true),
  B('subs', '显示时间线字幕', 'look', true),
  { ...R('capSize', '字幕字号', 'look', 0.5, 1.6, 0.01, 1), when: [{ key: 'subs', is: [true] }] },
  { ...Sel('capStyle', '字幕卡样式', 'look', 'card', [['card', '白卡黑字'], ['dark', '黑卡白字']]), when: [{ key: 'subs', is: [true] }] }
]
const TIMING: MotionParamDef[] = [
  Sel('anim', '卡片入场动画', 'anim', 'o01', ANIM_OPTS),
  sec(R('morph', '换版式用时（也是主画面窗入场用时）', 'anim', 0.15, 1.5, 0.01, 0.55)),
  sec(R('stagger', '卡片依次入场间隔', 'anim', 0, 0.4, 0.01, 0.08))
]
const IMGS: MotionParamDef[] = [I('img', '素材 1（素材位）'), I('img2', '素材 2（素材位）'), I('img3', '素材 3（素材位）'), I('img4', '素材 4（素材位）')]
const CONTENT: MotionParamDef[] = [
  onLay(T('tag', '主卡标签', '规则 1 · 构图'), 'M'),
  onLay(T('title', '主卡标题第一行', '一个人拍出电影感，'), 'M'),
  onLay(T('title2', '主卡标题第二行（橙色）', '靠的是三件事'), 'M'),
  onLay(Sel('demo', '主卡里的演示', 'look', 'e21', DEMO_OPTS), 'M'),
  onLay(T('items', '演示条目（| 分隔；数据写「名称=数值」；空 = 用示例）', ''), 'M'),
  { ...T('dtitle', '演示词条 / 左标题（a）', ''), when: [{ key: 'layout', is: has('M') }, { key: 'demo', is: DEMO_A }] },
  { ...T('dnote', '演示注释（note）', ''), when: [{ key: 'layout', is: has('M') }, { key: 'demo', is: DEMO_NOTE }] },
  onLay(T('side', '要点卡条目（| 分隔；空 = 用目录章节）', ''), 'S'),
  { ...onLay(T('sideTitle', '要点卡标题', '要点'), 'S'), whenAny: [{ key: 'side', not: [''] }, { key: 'chapters', not: [''] }] },
  onLay(T('kw', '关键词卡的词', '反差和方向'), 'K'),
  onLay(T('quote', '大字卡的句子', '好的灯光，能让便宜手机拍出电影感。'), 'Q'),
  onLay(Sel('statDemo', '数据卡里的演示', 'look', 'e05', DEMO_OPTS), 'N'),
  onLay(T('picCap', '素材卡图注', ''), 'P')
]
export const OC_EFFECTS: Eb3EffectDef[] = [
  {
    id: OC_WHOLE_ID,
    name: '律动图文 · 橙色章节卡（整片）',
    category: 'eb3',
    durationFrames: 450,
    params: [...LOOK, ...CHROME.map((p) => (p.key === 'chapters' ? { ...p, default: '' } : p)), ...TIMING, Sel('layout', '没有编排时的版式', 'look', 'c01', LAYOUT_OPTS), ...CONTENT, { ...T('beats', '整片编排（秒 {json}，| 分隔）', ''), hidden: true }, B('mg', '纯配音（主画面位放 MG）', 'look', false), ...IMGS]
  },
  { id: OC_PART_PREFIX + 'layout', name: '橙色章节卡 · 版式（主画面卡片 / 小窗，42 种）', category: 'eb3', durationFrames: 180, params: [Sel('layout', '版式', 'look', 'c01', LAYOUT_OPTS), Sel('shape', '主画面窗形状（空 = 版式默认）', 'look', '', [['', '版式默认'], ['round', '圆角矩形'], ['circle', '圆形'], ['arch', '拱形'], ['phone', '手机竖屏']]), ...LOOK, ...CHROME, ...TIMING.slice(0, 2), ...CONTENT, ...IMGS] },
  { id: OC_PART_PREFIX + 'words', name: '橙色章节卡 · 关键词摆放（22 种）', category: 'eb3', durationFrames: 150, params: [Sel('word', '摆放方式', 'look', 'k01', WORD_OPTS), T('words', '关键词（| 分隔，1–6 个；**词** 上强调色；空 = 用示例）', ''), ...LOOK, ...CHROME.filter((p) => !['agendaTitle', 'timer'].includes(p.key)), ...TIMING.slice(0, 2), T('side', '要点卡条目（竖屏下方，| 分隔）', '')] },
  {
    id: OC_PART_PREFIX + 'demo',
    name: '橙色章节卡 · 演示卡（40 种）',
    category: 'eb3',
    durationFrames: 150,
    params: [Sel('demo', '演示卡', 'look', 'e01', DEMO_OPTS), T('title', '卡片标题', ''), T('items', '条目（| 分隔；数据写「名称=数值」；空 = 用示例）', ''), { ...T('dtitle', '词条 / 左标题（a）', ''), when: [{ key: 'demo', is: DEMO_A }] }, { ...T('db', '右标题（b）', ''), when: [{ key: 'demo', is: DEMO_B }] }, { ...T('dnote', '注释（note）', ''), when: [{ key: 'demo', is: DEMO_NOTE }] }, R('hi', '高亮第几条（0 起，-1 = 默认）', 'look', -1, 9, 1, -1), ...LOOK.filter((p) => !['faceFrac', 'idle'].includes(p.key)), ...TIMING.slice(0, 1), I('img', '素材图（素材图卡用）')]
  }
]
export const OC_EFFECT_IDS = new Set(OC_EFFECTS.map((d) => d.id))

const cache = new Map<string, OcScene[]>()
export function parseOcBeats(raw: string): OcScene[] {
  if (!raw) return []
  const hit = cache.get(raw)
  if (hit) return hit
  const out: OcScene[] = []
  for (const row of raw.split('|')) {
    const m = /^\s*(\d+(?:\.\d+)?)\s+(\{.*\})\s*$/.exec(row)
    if (!m) continue
    try {
      const o = JSON.parse(m[2]!) as Record<string, unknown>
      out.push({ ...(o as Partial<OcScene>), t: Number(m[1]), kind: o.kind === 'word' ? 'word' : 'layout' } as OcScene)
    } catch {
      continue
    }
  }
  out.sort((a, b) => a.t - b.t)
  if (cache.size > 24) cache.clear()
  cache.set(raw, out)
  return out
}
const list = (s: string): string[] => s.split('|').map((x) => x.trim()).filter(Boolean)
export function ocLookOf(v: MotionValues, dur: number): OcLook {
  return {
    th: ocTheme(strParam(v, 'palette', 'orange'), strParam(v, 'paper', 'mist'), { accent: boolParam(v, 'customAccent', false) ? strParam(v, 'accent', '') : '', ink: strParam(v, 'ink', '#141416'), card: strParam(v, 'card', '#FFFFFF') }),
    family: ocFontOf(strParam(v, 'font', 'sans')),
    radius: numParam(v, 'radius', 0.024),
    shadow: numParam(v, 'shadow', 1),
    edge: numParam(v, 'edge', 0),
    idle: numParam(v, 'idle', 0.6),
    morph: numParam(v, 'morph', 0.55),
    stagger: numParam(v, 'stagger', 0.08),
    agendaTitle: strParam(v, 'agendaTitle', '本期目录'),
    chapters: parseSkChapters(strParam(v, 'chapters', ''), dur),
    timer: boolParam(v, 'timer', true),
    capSize: numParam(v, 'capSize', 1),
    capStyle: strParam(v, 'capStyle', 'card'),
    faceFrac: numParam(v, 'faceFrac', 0.3),
    sub: boolParam(v, 'subs', true)
  }
}
function outer(v: MotionValues, kind: 'layout' | 'word'): OcScene {
  const items = list(strParam(v, 'items', ''))
  const side = list(strParam(v, 'side', ''))
  return {
    t: 0,
    kind,
    layout: strParam(v, 'layout', 'c01'),
    shape: strParam(v, 'shape', '') || undefined,
    word: strParam(v, 'word', 'k01'),
    words: list(strParam(v, 'words', '')),
    tag: strParam(v, 'tag', ''),
    title: strParam(v, 'title', ''),
    title2: strParam(v, 'title2', ''),
    demo: strParam(v, 'demo', 'e21'),
    data: { ...(items.length ? { items } : {}), ...(strParam(v, 'dtitle', '') ? { a: strParam(v, 'dtitle', '') } : {}), ...(strParam(v, 'dnote', '') ? { note: strParam(v, 'dnote', '') } : {}) },
    side: side.length ? side : undefined,
    sideTitle: strParam(v, 'sideTitle', '要点'),
    kw: strParam(v, 'kw', ''),
    quote: strParam(v, 'quote', ''),
    statDemo: strParam(v, 'statDemo', 'e05'),
    picCap: strParam(v, 'picCap', ''),
    anim: strParam(v, 'anim', 'o01')
  }
}
const picsOf = (v: MotionValues, tools: Parameters<Eb3Painter>[5]): Array<OcPict | null> => {
  const out: Array<OcPict | null> = []
  for (let i = 1; i <= 24; i += 1) {
    const p = strParam(v, i === 1 ? 'img' : 'img' + i, '')
    if (!p && i > 4) break
    const pic = p ? pictOf(tools.image(p) ?? null) : null
    out.push(pic ? { img: pic.img, iw: pic.iw, ih: pic.ih } : null)
  }
  return out
}
function assignPics(scenes: OcScene[], v: MotionValues, n: number): OcScene[] {
  const at = strParam(v, '__materialAt', '').split(',').map((x) => (x.trim() ? Number(x) : NaN))
  let ord = 0
  return scenes.map((s) => {
    const lay = s.kind === 'layout' ? OC_LAYOUTS.find((l) => l.id === s.layout) : undefined
    const uses = s.demo === 'e18' || Boolean(lay && (lay.land[0].includes('P') || lay.port[0].includes('P')))
    if (!uses || s.pic !== undefined) return s
    let i = at.findIndex((a) => Number.isFinite(a) && Math.abs(a - s.t) < 0.6)
    if (i < 0) i = Math.min(ord, Math.max(0, n - 1))
    ord += 1
    return { ...s, pic: i }
  })
}
/** 单张演示卡：底色上一张大白卡，卡里是标题 + 演示 */
export function paintOcDemoOnly(c: CanvasRenderingContext2D, W: number, H: number, s: OcScene, t: number, look: OcLook, pics: Array<OcPict | null>): void {
  const S = Math.min(W, H),
    u = S / 1080
  ocPaper(c, W, H, look.th)
  const b = { x: W * 0.06, y: H * 0.07, w: W * 0.88, h: H * 0.86 }
  const pose = ocPose(s.anim ?? 'o01', prog(t, 0.05, ocAnimSec(s.anim ?? 'o01')), b, S)
  withOcPose(c, pose, b, { accent: look.th.accent, soft: look.th.soft, r: look.radius * S }, () => ocCard(c, b, look.th, { r: look.radius * S, shadow: look.shadow, edge: look.edge }))
  const pad = S * 0.05
  let top = b.y + pad
  if (s.title) {
    ocText(c, s.title, b.x + pad, top + S * 0.03, Math.min(S * 0.06, b.w * 0.06), look.th, { family: look.family, weight: 900 })
    top += S * 0.09
  }
  drawOcDemo(c, s.demo ?? 'e01', inset({ x: b.x, y: top, w: b.w, h: b.y + b.h - top }, pad, pad * 0.6), s.data ?? {}, t - 0.2, look.th, u * 1.5, { family: look.family, pics })
}
const paint: Eb3Painter = (work, c, box, item, v, tools) => {
  const { W, H } = frameOf(work)
  const t = timeOf(item)
  const dur = Math.max(0.1, item.duration ?? 6)
  const look = ocLookOf(v, dur)
  const whole = item.id === OC_WHOLE_ID
  const pics = picsOf(v, tools)
  c.save()
  c.setTransform(1, 0, 0, 1, 0, 0)
  c.globalAlpha = 1
  c.globalCompositeOperation = 'source-over'
  c.filter = 'none'
  if (item.id === OC_PART_PREFIX + 'demo') {
    const id = strParam(v, 'demo', 'e01')
    const items = list(strParam(v, 'items', ''))
    const hi = numParam(v, 'hi', -1)
    const sm = ocDemoSample(id)
    paintOcDemoOnly(c, W, H, { t: 0, kind: 'layout', demo: id, title: strParam(v, 'title', '') || sm.title, anim: strParam(v, 'anim', 'o01'), data: { ...(items.length ? { items } : {}), ...(strParam(v, 'dtitle', '') ? { a: strParam(v, 'dtitle', '') } : {}), ...(strParam(v, 'db', '') ? { b: strParam(v, 'db', '') } : {}), ...(strParam(v, 'dnote', '') ? { note: strParam(v, 'dnote', '') } : {}), ...(hi >= 0 ? { hi } : {}) } }, t, look, pics)
    c.restore()
    return
  }
  const mg = whole && boolParam(v, 'mg', false)
  const snap = mg ? null : tools.snapshot('er2-s8', work)
  const content = snap ? hostContent(snap, 'er2-s8') : null
  const focus = hostFocus(item.face, content ?? { x: 0, y: 0, w: W, h: H }, box)
  let scenes = whole ? parseOcBeats(strParam(v, 'beats', '')) : []
  if (!scenes.length) scenes = [outer(v, item.id === OC_PART_PREFIX + 'words' ? 'word' : 'layout')]
  scenes = assignPics(scenes, v, pics.length)
  paintOrangeFrame(c, { W, H, t, dur, scenes, look, host: snap ? { snap, content, focus } : null, pics, sub: look.sub ? strParam(v, '__sub', '') : '', subT: numParam(v, '__subT', 1) })
  c.restore()
}
export const OC_PAINTERS: Record<string, Eb3Painter> = Object.fromEntries(OC_EFFECTS.map((d) => [d.id, paint]))
export function paintOrangeThumb(c: CanvasRenderingContext2D, id: string, w: number, h: number): boolean {
  if (!OC_EFFECT_IDS.has(id)) return false
  const look = ocLookOf({}, 6)
  look.chapters = parseSkChapters('构图|灯光|运动|配乐', 6)
  c.save()
  if (id === OC_PART_PREFIX + 'demo') paintOcDemoOnly(c, w, h, { t: 0, kind: 'layout', demo: 'e21', title: '三要素' }, 4, look, [])
  else
    paintOrangeFrame(c, {
      W: w, H: h, t: 4, dur: 6, look, host: null, pics: [], sub: '电影感的秘密在**反差和方向**', subT: 1,
      scenes: [id === OC_PART_PREFIX + 'words' ? { t: 0, kind: 'word', word: 'k03', words: OC_WORD_SAMPLES.k04 ?? OC_WORD_DEFAULT } : { t: 0, kind: 'layout', layout: 'c01', demo: 'e21', tag: '规则 1', title: '一个人拍出电影感，', title2: '靠的是三件事' }]
    })
  c.restore()
  return true
}
