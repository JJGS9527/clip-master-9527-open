/**
 * 文字遮罩（effects.ts 的 'textmask' 分类，和 fxFilmMask.ts 的东方标题放在一起）：现代字体的镂空大字一族。
 *
 * - 镂空大字：字里是画面，字外是纯色 / 渐变 / 毛玻璃 / 黑白画面 / 虚化画面 / 压暗画面 / 透出下层；
 *   字边可以描边、投影（像字是从纸上挖下去的）、发光。横排 / 竖排 / 环形三种排法。
 * - 入场：弹出、升起、擦出来、百叶窗、逐字落下、扫光；结尾：停着 / 字外淡掉露出整幅画面 / 推进穿过字铺满画面。
 * - 字里另一段画面：字里是上方轨道的 B-roll（素材位），字外还是口播。
 * - 满屏文字墙：一行行重复的字交错滚动，画面只从字里透出（或者反过来，字压在画面上）。
 * - 每个字一段画面：每个字各放一段素材（素材位 img…img6），按素材的起点一个个亮起来。
 * - 文字隧道：同一个词一圈圈往外长，层层透出画面，一直往里钻。
 * - 描边字窗口：只有字的描边透出画面，描边一笔笔画出来，画完可以再把字填满。
 * - 文字遮罩转场：transitions.ts 的 tr-text-mask 也用这里的排字和蒙版（paintTextMaskTransition）。
 *
 * 字体是随包的开源字体（effectFonts.ts），字号按画面短边归一化，放不下自动缩小。
 * 在 work 阶段整层改写：先按字的蒙版 destination-in 留下字里的画面，再 destination-over 垫字外的底，
 * 最后 source-over 画描边 / 发光 / 扫光。预览和导出同一条管线。
 *
 * id / 参数名 / 选项值会存进工程，发布后不能改。
 */
import { boolParam, numParam, strParam, type MotionParamDef, type MotionValues } from './motionParams'
import { effectFont, effectFontOptions } from './effectFonts'
import { B, C, I, R, Sel, T, sec, timeOf, type Box, type Ctx, type FxItem } from './fxWgKit'

export type KnockoutEffectDef = { id: string; name: string; category: 'textmask'; durationFrames: number; params: MotionParamDef[] }

export interface KnockoutTools {
  values: (item: FxItem) => MotionValues
  snapshot: (slot: string, work: HTMLCanvasElement) => HTMLCanvasElement | null
  scratch: (slot: string, w: number, h: number) => { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } | null
  /** 素材位 token / 图片路径 → 这一帧的画面 */
  image: (path: string) => CanvasImageSource | null
}

// ── 参数 ──────────────────────────────────────────────────────────────

const OUTSIDE: Array<[string, string]> = [
  ['solid', '纯色'],
  ['gradient', '渐变'],
  ['frost', '毛玻璃（画面虚化 + 提亮）'],
  ['gray', '黑白画面'],
  ['blur', '虚化的画面'],
  ['dim', '压暗的画面'],
  ['clear', '透出下层（不垫底）']
]

const EDGES: Array<[string, string]> = [
  ['none', '无'],
  ['stroke', '描边'],
  ['shadow', '投影（字像挖进去的）'],
  ['glow', '发光']
]

const ENTERS: Array<[string, string]> = [
  ['none', '直接出现'],
  ['pop', '弹出'],
  ['rise', '逐字升起'],
  ['wipe', '从左擦出来'],
  ['blinds', '百叶窗打开'],
  ['drop', '逐字落下'],
  ['sweep', '扫光揭示']
]

const OUTROS: Array<[string, string]> = [
  ['stay', '一直停着'],
  ['fade', '字外淡掉，露出整幅画面'],
  ['zoom', '推进穿过字，铺满画面']
]

type KoDefaults = {
  text: string
  font: string
  layout?: string
  outside: string
  color: string
  color2?: string
  edge: string
  edgeColor?: string
  edgeW?: number
  enter: string
  inSec?: number
  outro: string
  outSec?: number
  size: number
  spacing?: number
}

function knockoutParams(d: KoDefaults): MotionParamDef[] {
  return [
    T('text', '文字（换行 = 换行；竖排时换列）', d.text),
    Sel('font', '字体', 'look', d.font, effectFontOptions()),
    Sel('layout', '排法', 'look', d.layout ?? 'row', [
      ['row', '横排'],
      ['col', '竖排（从右往左换列）'],
      ['circle', '环形（沿着圆排一圈）']
    ]),
    Sel('outside', '字外', 'look', d.outside, OUTSIDE),
    C('color', '字外颜色', d.color),
    C('color2', '渐变的第二个颜色', d.color2 ?? '#7AF0FF'),
    R('plate', '字外不透明度', 'look', 0, 1, 0.01, 1),
    Sel('edge', '字边', 'look', d.edge, EDGES),
    C('edgeColor', '字边颜色', d.edgeColor ?? '#FFFFFF'),
    R('edgeW', '字边粗细', 'look', 0, 1, 0.01, d.edgeW ?? 0.45),
    R('size', '字号（画面短边比例；放不下自动缩小）', 'transform', 0.05, 0.9, 0.005, d.size),
    R('spacing', '字距', 'look', -0.1, 0.6, 0.005, d.spacing ?? 0.02),
    // 行距只在多行、而且不是环形排法时用得上（参数体检 12-01）
    { ...R('lineHeight', '行距', 'look', 0.7, 1.6, 0.01, 1), when: [{ key: 'layout', not: ['circle'] }, { key: 'text', has: '\n' }] },
    R('x', '水平位置', 'transform', 0, 1, 0.01, 0.5),
    R('y', '垂直位置', 'transform', 0, 1, 0.01, 0.5),
    R('rotate', '倾斜（度）', 'transform', -30, 30, 0.5, 0),
    R('spin', '环形：转动速度（圈 / 秒）', 'anim', -1, 1, 0.01, 0.08),
    B('ring', '环形：中间开一个圆窗（露出画面）', 'look', true),
    Sel('enter', '入场', 'anim', d.enter, ENTERS),
    sec(R('inSec', '入场用时', 'anim', 0, 4, 0.05, d.inSec ?? 0.6)),
    Sel('outro', '结尾', 'anim', d.outro, OUTROS),
    sec(R('outSec', '结尾用时', 'anim', 0.2, 4, 0.05, d.outSec ?? 1.1))
  ]
}

const BROLL_PARAMS: MotionParamDef[] = [
  T('text', '文字（换行 = 换行）', '出发'),
  I('img', '字里的画面（上方轨道、和效果条重叠的视频 / 图片）'),
  Sel('font', '字体', 'look', 'heavy', effectFontOptions()),
  Sel('fitTo', '字里的画面怎么铺', 'look', 'text', [
    ['text', '铺满字的范围（字里能看到整段画面）'],
    ['frame', '铺满整个画面（字像一扇窗）']
  ]),
  Sel('edge', '字边', 'look', 'stroke', EDGES),
  C('edgeColor', '字边颜色', '#FFFFFF'),
  R('edgeW', '字边粗细', 'look', 0, 1, 0.01, 0.4),
  R('dim', '字外的口播画面压暗', 'look', 0, 0.85, 0.01, 0.2),
  B('drop', '字下面垫投影', 'look', true),
  R('size', '字号（画面短边比例；放不下自动缩小）', 'transform', 0.05, 0.9, 0.005, 0.42),
  R('spacing', '字距', 'look', -0.1, 0.6, 0.005, 0.02),
  R('lineHeight', '行距', 'look', 0.7, 1.6, 0.01, 1),
  R('x', '水平位置', 'transform', 0, 1, 0.01, 0.5),
  R('y', '垂直位置', 'transform', 0, 1, 0.01, 0.62),
  R('rotate', '倾斜（度）', 'transform', -30, 30, 0.5, 0),
  Sel('enter', '入场', 'anim', 'pop', ENTERS),
  sec(R('inSec', '入场用时', 'anim', 0, 4, 0.05, 0.45)),
  Sel('outro', '结尾', 'anim', 'stay', OUTROS),
  sec(R('outSec', '结尾用时', 'anim', 0.2, 4, 0.05, 0.9))
]

const WALL_PARAMS: MotionParamDef[] = [
  T('text', '文字（「|」分隔几句，一行一句轮着来）', 'DREAM BIG | 热爱可抵岁月漫长 | STAY WILD'),
  Sel('font', '字体', 'look', 'anton', effectFontOptions()),
  R('rows', '行数', 'look', 3, 16, 1, 7),
  R('gap', '行间空隙', 'look', 0, 0.6, 0.01, 0.08),
  R('speed', '滚动速度', 'anim', 0, 3, 0.01, 0.6),
  B('alternate', '相邻两行反方向滚', 'anim', true),
  R('rotate', '倾斜（度）', 'transform', -30, 30, 0.5, -8),
  Sel('mode', '方式', 'look', 'inside', [
    ['inside', '画面只从字里透出'],
    ['over', '字压在画面上（字用字外颜色）']
  ]),
  Sel('outside', '字外', 'look', 'solid', OUTSIDE),
  C('color', '字外颜色（压在画面上时是字的颜色）', '#0E0E10'),
  C('color2', '渐变的第二个颜色', '#3A0CA3'),
  R('plate', '字外不透明度', 'look', 0, 1, 0.01, 1),
  sec(R('inSec', '入场用时（一行行滑进来）', 'anim', 0, 4, 0.05, 0.8)),
  Sel('outro', '结尾', 'anim', 'fade', [
    ['stay', '一直停着'],
    ['fade', '字外淡掉，露出整幅画面']
  ]),
  sec(R('outSec', '结尾用时', 'anim', 0.2, 4, 0.05, 1))
]

const PERCHAR_PARAMS: MotionParamDef[] = [
  T('text', '文字（每个字放一段画面）', '旅行日记'),
  I('img', '第 1 个字的画面'),
  I('img2', '第 2 个字的画面'),
  I('img3', '第 3 个字的画面'),
  I('img4', '第 4 个字的画面'),
  I('img5', '第 5 个字的画面'),
  I('img6', '第 6 个字的画面'),
  Sel('font', '字体', 'look', 'heavy', effectFontOptions()),
  Sel('layout', '排法', 'look', 'row', [
    ['row', '横排'],
    ['col', '竖排（从右往左换列）']
  ]),
  Sel('outside', '字外', 'look', 'solid', OUTSIDE),
  C('color', '字外颜色', '#111114'),
  C('color2', '渐变的第二个颜色', '#3A0CA3'),
  R('plate', '字外不透明度', 'look', 0, 1, 0.01, 1),
  Sel('edge', '字边', 'look', 'stroke', EDGES),
  C('edgeColor', '字边颜色', '#FFFFFF'),
  R('edgeW', '字边粗细', 'look', 0, 1, 0.01, 0.3),
  R('size', '字号（画面短边比例；放不下自动缩小）', 'transform', 0.05, 0.9, 0.005, 0.36),
  R('spacing', '字距', 'look', -0.1, 0.6, 0.005, 0.06),
  R('lineHeight', '行距', 'look', 0.7, 1.6, 0.01, 1),
  R('x', '水平位置', 'transform', 0, 1, 0.01, 0.5),
  R('y', '垂直位置', 'transform', 0, 1, 0.01, 0.5),
  Sel('anim', '每个字怎么亮起来', 'anim', 'pop', [
    ['pop', '弹出'],
    ['drop', '落下'],
    ['fade', '淡入']
  ]),
  sec(R('stagger', '逐字间隔（素材起点挨在一起时用）', 'anim', 0, 2, 0.01, 0.35)),
  sec(R('perSec', '每个字亮起用时', 'anim', 0.05, 2, 0.01, 0.35)),
  Sel('outro', '结尾', 'anim', 'stay', [
    ['stay', '一直停着'],
    ['fade', '淡掉，露出整幅画面']
  ]),
  sec(R('outSec', '结尾用时', 'anim', 0.2, 4, 0.05, 0.9))
]

const TUNNEL_PARAMS: MotionParamDef[] = [
  T('text', '文字', 'GO'),
  Sel('font', '字体', 'look', 'anton', effectFontOptions()),
  R('layers', '层数', 'look', 4, 14, 1, 8),
  R('ratio', '每层放大多少', 'look', 1.2, 2.2, 0.01, 1.55),
  R('speed', '往里钻的速度（层 / 秒）', 'anim', 0, 4, 0.01, 1.1),
  R('twist', '每层转一点（度）', 'look', -20, 20, 0.5, 0),
  Sel('mode', '每一层', 'look', 'alt', [
    ['all', '都透出画面'],
    ['alt', '画面和纯色交替']
  ]),
  Sel('outside', '字外', 'look', 'solid', OUTSIDE),
  C('color', '字外颜色 / 交替那层的颜色', '#0B0B0F'),
  C('color2', '渐变的第二个颜色', '#FF3D7F'),
  C('altColor', '交替那层的字颜色', '#FFD43B'),
  R('x', '水平位置', 'transform', 0, 1, 0.01, 0.5),
  R('y', '垂直位置', 'transform', 0, 1, 0.01, 0.5),
  sec(R('inSec', '开头淡入', 'anim', 0, 3, 0.05, 0.3)),
  Sel('outro', '结尾', 'anim', 'zoom', OUTROS),
  sec(R('outSec', '结尾用时', 'anim', 0.2, 4, 0.05, 0.9))
]

const OUTLINE_PARAMS: MotionParamDef[] = [
  T('text', '文字（换行 = 换行）', 'STORY'),
  Sel('font', '字体', 'look', 'anton', effectFontOptions()),
  R('strokeW', '描边粗细（画面短边比例）', 'look', 0.003, 0.05, 0.001, 0.012),
  sec(R('drawSec', '描边画出来用时', 'anim', 0.2, 6, 0.05, 1.6)),
  sec(R('stagger', '逐字错开', 'anim', 0, 1, 0.01, 0.12)),
  B('fillAfter', '画完把字填满（字里透出整个画面）', 'anim', true),
  sec(R('fillSec', '填满用时', 'anim', 0.1, 3, 0.05, 0.6)),
  Sel('outside', '字外', 'look', 'solid', OUTSIDE),
  C('color', '字外颜色', '#0B0B0F'),
  C('color2', '渐变的第二个颜色', '#3A0CA3'),
  R('plate', '字外不透明度', 'look', 0, 1, 0.01, 1),
  B('glow', '描边发光', 'look', false),
  C('glowColor', '发光颜色', '#7AF0FF'),
  R('size', '字号（画面短边比例；放不下自动缩小）', 'transform', 0.05, 0.9, 0.005, 0.34),
  R('spacing', '字距', 'look', -0.1, 0.6, 0.005, 0.04),
  R('lineHeight', '行距', 'look', 0.7, 1.6, 0.01, 1),
  R('x', '水平位置', 'transform', 0, 1, 0.01, 0.5),
  R('y', '垂直位置', 'transform', 0, 1, 0.01, 0.5),
  Sel('outro', '结尾', 'anim', 'fade', OUTROS),
  sec(R('outSec', '结尾用时', 'anim', 0.2, 4, 0.05, 1))
]

/**
 * 只在某些设置下才有用的参数（2026-11-28 参数体检：文字遮罩这一组的渐变色 / 环形 / 结尾用时…在默认设置下拖了没反应）：
 * - 渐变的第二个颜色：字外选「渐变」；字外颜色：字外是纯色 / 渐变（毛玻璃、黑白、虚化、压暗、透出下层都不用它）
 * - 字外不透明度：字外不是「透出下层」
 * - 字边颜色：字边是描边 / 发光（投影是黑的）；字边粗细：有字边
 * - 环形的转速 / 圆窗：排法是环形
 * - 结尾用时：结尾不是「一直停着」；描边发光颜色：开了描边发光
 * 「字外颜色」在字墙（压在画面上时是字色）和隧道（交替那层的颜色）里另有用处，这两组不收。
 */
function koWhen(params: MotionParamDef[]): MotionParamDef[] {
  const has = (k: string): MotionParamDef | undefined => params.find((p) => p.key === k)
  const outside = has('outside')
  const plainColor = Boolean(outside) && !has('mode')
  const outroStay = has('outro')?.options?.some((o) => o.value === 'stay')
  return params.map((p): MotionParamDef => {
    const w: NonNullable<MotionParamDef['when']> = []
    if (outside && p.key === 'color2') w.push({ key: 'outside', is: ['gradient'] })
    if (plainColor && p.key === 'color') w.push({ key: 'outside', is: ['solid', 'gradient'] })
    if (outside && p.key === 'plate') w.push({ key: 'outside', not: ['clear'] })
    if (has('edge') && p.key === 'edgeColor') w.push({ key: 'edge', is: ['stroke', 'glow'] })
    if (has('edge') && p.key === 'edgeW') w.push({ key: 'edge', not: ['none'] })
    if (has('layout')?.options?.some((o) => o.value === 'circle') && (p.key === 'spin' || p.key === 'ring')) w.push({ key: 'layout', is: ['circle'] })
    if (outroStay && p.key === 'outSec') w.push({ key: 'outro', not: ['stay'] })
    if (has('glow')?.type === 'toggle' && p.key === 'glowColor') w.push({ key: 'glow', is: [true] })
    // 行距只在文字有换行时起作用
    if (has('text') && p.key === 'lineHeight') w.push({ key: 'text', has: '\n' })
    return w.length ? { ...p, when: [...(p.when ?? []), ...w] } : p
  })
}

function koDef(id: string, name: string, params: MotionParamDef[], durationFrames = 150): KnockoutEffectDef {
  return { id, name, category: 'textmask', durationFrames, params: koWhen(params) }
}

export const KNOCKOUT_ASSETS: KnockoutEffectDef[] = [
  koDef('fx-tm-knockout-white', '镂空大字·白底', knockoutParams({ text: 'VLOG', font: 'anton', outside: 'solid', color: '#F7F5F0', edge: 'shadow', enter: 'pop', outro: 'fade', size: 0.5 })),
  koDef('fx-tm-knockout-black', '镂空大字·黑底（推进穿字）', knockoutParams({ text: '2026', font: 'anton', outside: 'solid', color: '#0B0B0D', edge: 'glow', edgeColor: '#FFC977', enter: 'pop', outro: 'zoom', size: 0.5 }), 120),
  koDef(
    'fx-tm-knockout-gradient',
    '镂空大字·渐变底',
    knockoutParams({ text: '夏日\n限定', font: 'heavy', outside: 'gradient', color: '#FF7EB3', color2: '#7AF0FF', edge: 'stroke', enter: 'rise', outro: 'stay', size: 0.34, spacing: 0.04 })
  ),
  koDef('fx-tm-knockout-frost', '镂空大字·毛玻璃', knockoutParams({ text: '周末去哪儿', font: 'douyin', outside: 'frost', color: '#FFFFFF', edge: 'stroke', enter: 'pop', outro: 'fade', size: 0.22 })),
  // 字里字外都是画面，只差颜色 / 清晰度：画面本身颜色淡、细节少的地方字就认不出来，描一圈细边
  koDef('fx-tm-color-gray', '字内彩色·字外黑白', knockoutParams({ text: 'COLOR', font: 'anton', outside: 'gray', color: '#FFFFFF', edge: 'stroke', edgeW: 0.22, enter: 'wipe', outro: 'stay', size: 0.42 })),
  koDef(
    'fx-tm-sharp-blur',
    '字内清晰·字外虚化',
    knockoutParams({ text: '焦点', font: 'heavy', outside: 'blur', color: '#FFFFFF', edge: 'stroke', edgeW: 0.22, enter: 'pop', outro: 'stay', size: 0.42, spacing: 0.06 })
  ),
  koDef('fx-tm-reveal-wipe', '文字揭示·擦出来', knockoutParams({ text: 'HELLO', font: 'bebas', outside: 'solid', color: '#111114', edge: 'none', enter: 'wipe', inSec: 0.9, outro: 'fade', size: 0.5, spacing: 0.04 })),
  koDef(
    'fx-tm-reveal-blinds',
    '文字揭示·百叶窗',
    knockoutParams({ text: '新品上市', font: 'heavy', outside: 'solid', color: '#F4F1EA', edge: 'shadow', enter: 'blinds', inSec: 0.9, outro: 'fade', size: 0.3, spacing: 0.04 })
  ),
  koDef(
    'fx-tm-reveal-drop',
    '文字揭示·逐字落下',
    knockoutParams({ text: '开箱时间', font: 'douyin', outside: 'gradient', color: '#FFB703', color2: '#FB5607', edge: 'stroke', enter: 'drop', inSec: 1.1, outro: 'stay', size: 0.28 })
  ),
  koDef(
    'fx-tm-reveal-sweep',
    '文字揭示·扫光',
    knockoutParams({ text: 'LUXURY', font: 'unbounded', outside: 'solid', color: '#0E0E10', edge: 'glow', edgeColor: '#E9C46A', enter: 'sweep', inSec: 1.2, outro: 'stay', size: 0.24, spacing: 0.06 })
  ),
  koDef(
    'fx-tm-transition',
    '文字遮罩转场（下一段从字里出来）',
    knockoutParams({ text: '精彩继续', font: 'heavy', outside: 'clear', color: '#000000', edge: 'stroke', enter: 'pop', inSec: 0.35, outro: 'zoom', outSec: 0.9, size: 0.3 }),
    60
  ),
  koDef('fx-tm-broll', '字里另一段画面（B-roll 在字里）', BROLL_PARAMS),
  koDef('fx-tm-wall', '满屏文字墙', WALL_PARAMS),
  koDef('fx-tm-perchar', '每个字一段画面', PERCHAR_PARAMS),
  koDef('fx-tm-tunnel', '文字隧道（层层往里钻）', TUNNEL_PARAMS, 120),
  koDef('fx-tm-outline', '描边字窗口（描边一笔笔画出来）', OUTLINE_PARAMS),
  koDef(
    'fx-tm-circle',
    '环形文字遮罩',
    knockoutParams({ text: 'SUMMER VIBES · 夏日限定 ·', font: 'anton', layout: 'circle', outside: 'solid', color: '#101014', edge: 'stroke', edgeW: 0.35, enter: 'pop', outro: 'stay', size: 0.12, spacing: 0.04 })
  ),
  koDef(
    'fx-tm-vertical',
    '竖排文字遮罩',
    knockoutParams({ text: '人间烟火\n山河远阔', font: 'serif', layout: 'col', outside: 'solid', color: '#F2EEE3', edge: 'shadow', enter: 'drop', inSec: 1, outro: 'stay', size: 0.2, spacing: 0.04 })
  )
]

export const KNOCKOUT_IDS: ReadonlySet<string> = new Set(KNOCKOUT_ASSETS.map((item) => item.id))

// ── 小工具 ────────────────────────────────────────────────────────────

const clamp = (v: number, a: number, b: number): number => Math.min(b, Math.max(a, v))
const clamp01 = (v: number): number => clamp(v, 0, 1)
const smooth = (a: number, b: number, v: number): number => {
  const x = clamp01((v - a) / Math.max(1e-6, b - a))
  return x * x * (3 - 2 * x)
}
const easeOutCubic = (t: number): number => 1 - (1 - clamp01(t)) ** 3
const easeInOut = (v: number): number => {
  const x = clamp01(v)
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2
}
function easeOutBack(t: number): number {
  const c1 = 1.70158
  const p = clamp01(t) - 1
  return 1 + (c1 + 1) * p * p * p + c1 * p * p
}
function easeOutBounce(t: number): number {
  const x = clamp01(t)
  const n1 = 7.5625
  const d1 = 2.75
  if (x < 1 / d1) return n1 * x * x
  if (x < 2 / d1) return n1 * (x - 1.5 / d1) * (x - 1.5 / d1) + 0.75
  if (x < 2.5 / d1) return n1 * (x - 2.25 / d1) * (x - 2.25 / d1) + 0.9375
  return n1 * (x - 2.625 / d1) * (x - 2.625 / d1) + 0.984375
}

type Pict = { img: CanvasImageSource; iw: number; ih: number }
function pictOf(src: CanvasImageSource | null | undefined): Pict | null {
  if (!src) return null
  const o = src as unknown as Record<string, unknown>
  const pick = (...keys: string[]): number => {
    for (const key of keys) {
      const x = o[key]
      if (typeof x === 'number' && x > 0) return x
    }
    return 0
  }
  const iw = pick('videoWidth', 'naturalWidth', 'displayWidth', 'width')
  const ih = pick('videoHeight', 'naturalHeight', 'displayHeight', 'height')
  return iw > 0 && ih > 0 ? { img: src, iw, ih } : null
}

/** 素材按 cover 铺进 (x, y, w, h) */
function cover(ctx: Ctx, p: Pict, x: number, y: number, w: number, h: number): void {
  if (w <= 0 || h <= 0) return
  const s = Math.max(w / p.iw, h / p.ih)
  const sw = w / s
  const sh = h / s
  ctx.drawImage(p.img, (p.iw - sw) / 2, (p.ih - sh) / 2, sw, sh, x, y, w, h)
}

// ── 排字 ──────────────────────────────────────────────────────────────

/** 一个字：块坐标里的中心 (x, y)、基线 by（alphabetic 基线，画字用）、旋转、宽 */
type Glyph = { ch: string; x: number; y: number; by: number; rot: number; w: number; i: number; line: number }

/** 排好的一块字：中心 (cx, cy)、整块转 rot；bw / bh 是块的宽高（块坐标）；circle 时 radius > 0 */
type Layout = { glyphs: Glyph[]; px: number; font: string; cx: number; cy: number; rot: number; bw: number; bh: number; radius: number; count: number }

type LayoutOpts = {
  text: string
  font: string
  layout: string
  px: number
  spacing: number
  lineHeight: number
  cx: number
  cy: number
  rot: number
  W: number
  H: number
  /** 环形时整圈转了多少（弧度） */
  spin?: number
}

/**
 * 排字：横排按行、竖排按列（从右往左）、环形沿圆一圈。放不下就整体缩小（横排 92% 画宽 / 86% 画高）。
 * 字号、字距都按实测字宽算（拉丁字母宽窄差很多，不能按等宽排）。
 */
function layoutText(ctx: Ctx, o: LayoutOpts): Layout | null {
  const raw = o.text.replace(/\r/g, '')
  if (!raw.trim()) return null
  const measure = (px: number): void => {
    ctx.font = effectFont(o.font, px)
  }
  if (o.layout === 'circle') {
    const chars = Array.from(raw.replace(/\n+/g, ' '))
    let px = o.px
    let R = 0
    const maxR = Math.min(o.W, o.H) * 0.4
    measure(px)
    let widths = chars.map((ch) => ctx.measureText(ch).width)
    let total = widths.reduce((a, b) => a + b, 0) + o.spacing * px * chars.length
    // 半径按字号定（一圈至少放得下一遍字），放不下画面就缩字号
    R = Math.max(px * 2.2, total / (Math.PI * 2))
    if (R > maxR) {
      const k = maxR / R
      px *= k
      measure(px)
      widths = chars.map((ch) => ctx.measureText(ch).width)
      total = widths.reduce((a, b) => a + b, 0) + o.spacing * px * chars.length
      R = maxR
    }
    // 一圈放几遍：放得下几遍放几遍，再把字距摊匀让首尾正好接上
    const circ = Math.PI * 2 * R
    const reps = Math.max(1, Math.floor(circ / Math.max(1, total)))
    const k = circ / (reps * Math.max(1, total))
    const glyphs: Glyph[] = []
    let along = 0
    const spin = o.spin ?? 0
    for (let r = 0; r < reps; r += 1) {
      chars.forEach((ch, i) => {
        const adv = (widths[i] + o.spacing * px) * k
        const mid = along + adv / 2
        along += adv
        const a = -Math.PI / 2 + mid / R + spin
        const m = ctx.measureText(ch)
        const y = Math.sin(a) * R
        glyphs.push({
          ch,
          x: Math.cos(a) * R,
          y,
          // by 和横排 / 竖排一样是块坐标（paintGlyphs 按 by − y 在字自己的坐标里往下挪，让墨迹上下居中）
          by: y + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2,
          rot: a + Math.PI / 2,
          w: widths[i],
          i: glyphs.length,
          line: 0
        })
      })
    }
    return { glyphs, px, font: ctx.font, cx: o.cx, cy: o.cy, rot: o.rot, bw: R * 2 + px, bh: R * 2 + px, radius: R, count: glyphs.length }
  }
  const lines = raw.split('\n').map((line) => line.replace(/\s+$/g, ''))
  const vertical = o.layout === 'col'
  const build = (px: number): Layout => {
    measure(px)
    const glyphs: Glyph[] = []
    let bw = 0
    let bh = 0
    if (vertical) {
      // 每行一列，从右往左；字从上往下，字距 = 字号 ×（1 + spacing）
      const colGap = px * Math.max(0.7, o.lineHeight) * 1.12
      const n = lines.length
      const step = px * (1 + o.spacing)
      const longest = Math.max(...lines.map((line) => Array.from(line).length), 1)
      bw = (n - 1) * colGap + px
      bh = longest * step
      lines.forEach((line, li) => {
        const chars = Array.from(line)
        const x = ((n - 1) / 2 - li) * colGap
        chars.forEach((ch, k) => {
          const m = ctx.measureText(ch)
          const y = (k - (chars.length - 1) / 2) * step
          glyphs.push({ ch, x, y, by: y + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2, rot: 0, w: m.width, i: glyphs.length, line: li })
        })
      })
    } else {
      const lh = px * o.lineHeight
      const rows = lines.map((line) => {
        const chars = Array.from(line)
        const widths = chars.map((ch) => ctx.measureText(ch).width)
        const width = widths.reduce((a, b) => a + b, 0) + o.spacing * px * Math.max(0, chars.length - 1)
        const m = ctx.measureText(line || ' ')
        return { chars, widths, width, asc: m.actualBoundingBoxAscent, desc: m.actualBoundingBoxDescent }
      })
      bw = Math.max(...rows.map((r) => r.width), px * 0.5)
      bh = lines.length * lh
      rows.forEach((row, li) => {
        const yc = (li - (lines.length - 1) / 2) * lh
        // 整行按实际墨迹的上下居中（拉丁大写字母不按 em 框居中，看着才不偏下）
        const by = yc + (row.asc - row.desc) / 2
        let x = -row.width / 2
        row.chars.forEach((ch, k) => {
          const w = row.widths[k]
          glyphs.push({ ch, x: x + w / 2, y: yc, by, rot: 0, w, i: glyphs.length, line: li })
          x += w + o.spacing * px
        })
      })
    }
    return { glyphs, px, font: ctx.font, cx: o.cx, cy: o.cy, rot: o.rot, bw, bh, radius: 0, count: glyphs.length }
  }
  let L = build(o.px)
  const fit = Math.min(1, (o.W * 0.92) / Math.max(1, L.bw), (o.H * 0.86) / Math.max(1, L.bh))
  if (fit < 0.999) L = build(o.px * fit)
  return L.glyphs.length ? L : null
}

/** 每个字这一帧的样子：位移（块坐标）、缩放、不透明度；null = 还没出来 */
type GlyphAnim = (g: Glyph) => { dx: number; dy: number; s: number; a: number } | null

/**
 * 把一块字画到 c 上（白字，或描边）。整块：先绕 (zx, zy) 放大 Z（穿字），再挪到中心、转 rot。
 * 每个字绕自己的中心缩放（弹出 / 落下），按 alphabetic 基线画。
 */
function paintGlyphs(c: Ctx, L: Layout, anim: GlyphAnim | null, mode: 'fill' | 'stroke', Z = 1, zx = L.cx, zy = L.cy): void {
  c.save()
  // 调用方给的整体不透明度（描边淡出）乘到每个字自己的不透明度上，别被覆盖掉
  const baseA = c.globalAlpha
  c.setTransform(1, 0, 0, 1, 0, 0)
  if (Z !== 1) {
    c.translate(zx, zy)
    c.scale(Z, Z)
    c.translate(-zx, -zy)
  }
  c.translate(L.cx, L.cy)
  if (L.rot) c.rotate(L.rot)
  c.font = L.font
  c.textAlign = 'center'
  c.textBaseline = 'alphabetic'
  c.lineJoin = 'round'
  for (const g of L.glyphs) {
    if (!g.ch.trim()) continue
    const st = anim ? anim(g) : { dx: 0, dy: 0, s: 1, a: 1 }
    if (!st || st.a <= 0.002 || st.s <= 0.01) continue
    c.save()
    c.globalAlpha = baseA * st.a
    c.translate(g.x + st.dx, g.y + st.dy)
    if (g.rot) c.rotate(g.rot)
    if (st.s !== 1) c.scale(st.s, st.s)
    if (mode === 'fill') c.fillText(g.ch, 0, g.by - g.y)
    else c.strokeText(g.ch, 0, g.by - g.y)
    c.restore()
  }
  c.restore()
}

/** 入场动画（每个字的位移 / 缩放 / 不透明度）；擦除 / 百叶窗 / 扫光是整块的裁切，见 enterClip */
function enterAnim(kind: string, p: number, L: Layout, t: number, inSec: number): GlyphAnim | null {
  if (kind === 'none' || p >= 1) return null
  const n = Math.max(1, L.count)
  if (kind === 'pop') {
    const s = easeOutBack(p)
    return () => ({ dx: 0, dy: 0, s: Math.max(0.01, s), a: clamp01(p * 3) })
  }
  if (kind === 'rise' || kind === 'drop') {
    // 逐字：前一半时间里依次开始，每个字用 45% 的入场时长走完
    const each = 0.45
    return (g) => {
      const start = (g.i / Math.max(1, n - 1)) * (1 - each)
      const q = clamp01((p - start) / each)
      if (q <= 0) return null
      if (kind === 'rise') return { dx: 0, dy: (1 - easeOutCubic(q)) * L.px * 0.7, s: 1, a: clamp01(q * 2.5) }
      return { dx: 0, dy: -(1 - easeOutBounce(q)) * L.px * 2.2, s: 1, a: clamp01(q * 4) }
    }
  }
  void t
  void inSec
  return null
}

/** 擦除 / 百叶窗 / 扫光在字块外多留的边（只要盖住字形出框的那一点；留太多，入场前一段时间都在擦空白） */
const clipPad = (L: Layout): number => L.px * 0.12

/** 擦除类入场的进度曲线（smoothstep：起步比三次缓动快，0.25 秒时第一个字已经露出来） */
const revealEase = (p: number): number => {
  const q = clamp01(p)
  return q * q * (3 - 2 * q)
}

/** 整块的入场裁切（块坐标里画白色，destination-in） */
function enterClip(c: Ctx, kind: string, p: number, L: Layout, Z: number): void {
  if (p >= 1 || (kind !== 'wipe' && kind !== 'blinds' && kind !== 'sweep')) return
  const pad = clipPad(L)
  const x0 = -L.bw / 2 - pad
  const y0 = -L.bh / 2 - pad
  const w = L.bw + pad * 2
  const h = L.bh + pad * 2
  c.save()
  c.setTransform(1, 0, 0, 1, 0, 0)
  if (Z !== 1) {
    c.translate(L.cx, L.cy)
    c.scale(Z, Z)
    c.translate(-L.cx, -L.cy)
  }
  c.translate(L.cx, L.cy)
  if (L.rot) c.rotate(L.rot)
  c.globalCompositeOperation = 'destination-in'
  c.fillStyle = '#fff'
  c.beginPath()
  if (kind === 'wipe') {
    c.rect(x0, y0, w * revealEase(p), h)
  } else if (kind === 'blinds') {
    const n = 7
    const band = h / n
    const e = revealEase(p)
    for (let i = 0; i < n; i += 1) {
      const cy = y0 + band * (i + 0.5)
      // 一条条依次打开（从上往下错开一点）
      const q = clamp01(e * 1.5 - (i / n) * 0.5)
      c.rect(x0, cy - (band / 2) * q, w, band * q)
    }
  } else {
    // 扫光：一条斜边从左扫到右，扫过的地方露出来（亮带在 renderKnockout 里按同一条边画）
    const e = revealEase(p)
    const slant = h * 0.35
    const edge = x0 - slant + (w + slant * 2) * e
    c.moveTo(x0 - slant, y0)
    c.lineTo(edge + slant, y0)
    c.lineTo(edge - slant, y0 + h)
    c.lineTo(x0 - slant, y0 + h)
    c.closePath()
  }
  c.fill()
  c.restore()
}

// ── 字外的底 ──────────────────────────────────────────────────────────

const PICTURE_PLATES = new Set(['frost', 'gray', 'blur', 'dim'])

/** 字外的底画成一张整幅图（画面类的要用改写前的 snap） */
function plateCanvas(kind: string, W: number, H: number, v: MotionValues, snap: HTMLCanvasElement | null, tools: KnockoutTools): HTMLCanvasElement | null {
  const p = tools.scratch('ko-plate', W, H)
  if (!p) return null
  const c = p.ctx
  if (kind === 'solid') {
    c.fillStyle = strParam(v, 'color', '#FFFFFF')
    c.fillRect(0, 0, W, H)
  } else if (kind === 'gradient') {
    const g = c.createLinearGradient(0, 0, W, H)
    g.addColorStop(0, strParam(v, 'color', '#FF7EB3'))
    g.addColorStop(1, strParam(v, 'color2', '#7AF0FF'))
    c.fillStyle = g
    c.fillRect(0, 0, W, H)
  } else if (snap && PICTURE_PLATES.has(kind)) {
    if (kind === 'frost' || kind === 'blur') {
      // 缩小再放大 = 便宜的大半径模糊（逐帧 filter: blur 很贵）
      const k = kind === 'frost' ? 14 : 18
      const sw = Math.max(2, Math.round(W / k))
      const sh = Math.max(2, Math.round(H / k))
      const small = tools.scratch('ko-plate-small', sw, sh)
      if (small) {
        small.ctx.imageSmoothingEnabled = true
        small.ctx.imageSmoothingQuality = 'high'
        small.ctx.drawImage(snap, 0, 0, sw, sh)
        c.imageSmoothingEnabled = true
        c.imageSmoothingQuality = 'high'
        c.drawImage(small.canvas, 0, 0, W, H)
      } else c.drawImage(snap, 0, 0)
      c.fillStyle = kind === 'frost' ? 'rgba(255,255,255,0.34)' : 'rgba(0,0,0,0.14)'
      c.fillRect(0, 0, W, H)
    } else {
      c.drawImage(snap, 0, 0)
      if (kind === 'gray') {
        // 饱和度合成：画一层灰（饱和度 0）= 去色，明暗不变
        c.globalCompositeOperation = 'saturation'
        c.fillStyle = '#808080'
        c.fillRect(0, 0, W, H)
        c.globalCompositeOperation = 'source-over'
      } else {
        c.fillStyle = 'rgba(0,0,0,0.56)'
        c.fillRect(0, 0, W, H)
      }
    }
  } else return null
  return p.canvas
}

/** 垫底：只落在 work 透明（字外）的地方 */
function underlay(ctx: Ctx, plate: HTMLCanvasElement | null, alpha: number): void {
  if (!plate || alpha <= 0.002) return
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalCompositeOperation = 'destination-over'
  ctx.globalAlpha = clamp01(alpha)
  ctx.drawImage(plate, 0, 0)
  ctx.restore()
}

/**
 * 字里的投影（字像是从字外那层纸上挖下去的）：字外那块的影子往右下落进字里。
 * 半尺寸上算（全尺寸 shadowBlur 一帧几十毫秒），只落在字里（destination-in 蒙版）。
 */
function innerShadow(ctx: Ctx, mask: HTMLCanvasElement, W: number, H: number, px: number, k: number, tools: KnockoutTools): void {
  if (k <= 0.01) return
  const q = 2
  const w = Math.max(2, Math.ceil(W / q))
  const h = Math.max(2, Math.ceil(H / q))
  const outside = tools.scratch('ko-shadow-a', w, h)
  const shadow = tools.scratch('ko-shadow-b', w, h)
  if (!outside || !shadow) return
  outside.ctx.fillStyle = '#000'
  outside.ctx.fillRect(0, 0, w, h)
  outside.ctx.globalCompositeOperation = 'destination-out'
  outside.ctx.drawImage(mask, 0, 0, w, h)
  outside.ctx.globalCompositeOperation = 'source-over'
  const off = w * 2
  const sc = shadow.ctx
  sc.shadowColor = `rgba(0,0,0,${(0.62 * k).toFixed(3)})`
  sc.shadowBlur = (px * 0.1) / q
  sc.shadowOffsetX = off + (px * 0.035) / q
  sc.shadowOffsetY = (px * 0.05) / q
  sc.drawImage(outside.canvas, -off, 0)
  sc.shadowColor = 'transparent'
  sc.globalCompositeOperation = 'destination-in'
  sc.drawImage(mask, 0, 0, w, h)
  sc.globalCompositeOperation = 'source-over'
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalCompositeOperation = 'source-atop'
  ctx.imageSmoothingEnabled = true
  ctx.drawImage(shadow.canvas, 0, 0, W, H)
  ctx.restore()
}

/** 字边发光：蒙版在四分之一尺寸上模糊、染色，加色叠上去 */
function outerGlow(ctx: Ctx, mask: HTMLCanvasElement, W: number, H: number, px: number, color: string, k: number, tools: KnockoutTools): void {
  if (k <= 0.01) return
  const q = 4
  const w = Math.max(2, Math.ceil(W / q))
  const h = Math.max(2, Math.ceil(H / q))
  const halo = tools.scratch('ko-glow', w, h)
  if (!halo) return
  const off = w * 2
  const hc = halo.ctx
  hc.shadowColor = color
  hc.shadowBlur = (px * 0.22) / q
  hc.shadowOffsetX = off
  hc.drawImage(mask, -off, 0, w, h)
  hc.shadowColor = 'transparent'
  hc.globalCompositeOperation = 'source-in'
  hc.fillStyle = color
  hc.fillRect(0, 0, w, h)
  hc.globalCompositeOperation = 'source-over'
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalCompositeOperation = 'lighter'
  ctx.globalAlpha = clamp01(k)
  ctx.imageSmoothingEnabled = true
  ctx.drawImage(halo.canvas, 0, 0, W, H)
  ctx.restore()
}

/** 白字蒙版画布（scratch），已经清空 */
function maskCanvas(tools: KnockoutTools, slot: string, W: number, H: number): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } | null {
  const m = tools.scratch(slot, W, H)
  if (!m) return null
  m.ctx.fillStyle = '#fff'
  m.ctx.strokeStyle = '#fff'
  return m
}

/** 字里留画面（destination-in） */
function keepInside(ctx: Ctx, mask: HTMLCanvasElement): void {
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalCompositeOperation = 'destination-in'
  ctx.drawImage(mask, 0, 0)
  ctx.restore()
}

/** 结尾的时间：o = 0…1（stay 恒 0），穿字的放大倍数 Z、补满 fill */
function outroOf(v: MotionValues, t: number, dur: number): { o: number; Z: number; fill: number; outro: string } {
  const outro = strParam(v, 'outro', 'stay')
  if (outro === 'stay') return { o: 0, Z: 1, fill: 0, outro }
  const outSec = Math.min(Math.max(0.2, numParam(v, 'outSec', 1)), dur * 0.45)
  const o = easeInOut((t - (dur - outSec)) / outSec)
  if (outro === 'zoom') return { o, Z: Math.exp(o * Math.log(26)), fill: smooth(0.4, 0.95, o), outro }
  return { o, Z: 1, fill: o, outro }
}

// ── 镂空大字（白底 / 黑底 / 渐变 / 毛玻璃 / 黑白 / 虚化 / 揭示 / 转场 / 环形 / 竖排） ───────────

function layoutOf(ctx: Ctx, v: MotionValues, W: number, H: number, t: number, defLayout = 'row'): Layout | null {
  const S = Math.min(W, H)
  const layout = strParam(v, 'layout', defLayout)
  return layoutText(ctx, {
    text: strParam(v, 'text', ''),
    font: strParam(v, 'font', 'heavy'),
    layout,
    px: Math.max(6, numParam(v, 'size', 0.4) * S),
    spacing: numParam(v, 'spacing', 0.02),
    lineHeight: Math.max(0.5, numParam(v, 'lineHeight', 1)),
    cx: numParam(v, 'x', 0.5) * W,
    cy: numParam(v, 'y', 0.5) * H,
    rot: (numParam(v, 'rotate', 0) * Math.PI) / 180,
    W,
    H,
    spin: layout === 'circle' ? numParam(v, 'spin', 0.08) * t * Math.PI * 2 : 0
  })
}

function renderKnockout(work: HTMLCanvasElement, ctx: Ctx, item: FxItem, v: MotionValues, tools: KnockoutTools): void {
  const W = work.width
  const H = work.height
  const t = timeOf(item)
  const dur = item.duration && item.duration > 0 ? item.duration : 5
  const L = layoutOf(ctx, v, W, H, t)
  if (!L) return
  const enter = strParam(v, 'enter', 'pop')
  const inSec = Math.max(0, numParam(v, 'inSec', 0.6))
  const pIn = inSec > 0.01 ? clamp01(t / inSec) : 1
  const { Z, fill } = outroOf(v, t, dur)
  const outside = strParam(v, 'outside', 'solid')
  const edge = strParam(v, 'edge', 'none')
  const edgeW = clamp01(numParam(v, 'edgeW', 0.45))
  const anim = enterAnim(enter, pIn, L, t, inSec)
  // 1) 蒙版：白字（+ 环形中间的圆窗）+ 入场裁切 + 结尾补满
  const m = maskCanvas(tools, 'ko-mask', W, H)
  if (!m) return
  paintGlyphs(m.ctx, L, anim, 'fill', Z)
  if (L.radius > 0 && boolParam(v, 'ring', true)) {
    const s = enter === 'pop' && pIn < 1 ? easeOutBack(pIn) : 1
    m.ctx.save()
    m.ctx.translate(L.cx, L.cy)
    m.ctx.scale(Z * s, Z * s)
    m.ctx.beginPath()
    m.ctx.arc(0, 0, Math.max(1, L.radius - L.px * 0.9), 0, Math.PI * 2)
    m.ctx.fill()
    m.ctx.restore()
  }
  enterClip(m.ctx, enter, pIn, L, Z)
  // 字的形状（不含补满）留一份：描边 / 发光 / 扫光只认字本身
  const letters = fill > 0 || enter === 'sweep' ? tools.snapshot('ko-letters', m.canvas) : m.canvas
  if (fill > 0) {
    m.ctx.save()
    m.ctx.globalAlpha = fill
    m.ctx.fillRect(0, 0, W, H)
    m.ctx.restore()
  }
  // 2) 画面类的底要用改写之前的画面
  const snap = PICTURE_PLATES.has(outside) ? tools.snapshot('ko-snap', work) : null
  // 3) 字里留画面；4) 字里的投影；5) 字外垫底
  keepInside(ctx, m.canvas)
  if (edge === 'shadow' && letters) innerShadow(ctx, letters, W, H, L.px * Z, edgeW * (1 - fill), tools)
  if (outside !== 'clear') underlay(ctx, plateCanvas(outside, W, H, v, snap, tools), clamp01(numParam(v, 'plate', 1)))
  // 6) 字边：描边 / 发光（结尾补满时淡掉）
  const edgeA = 1 - fill
  if (edge === 'stroke' && edgeA > 0.01 && edgeW > 0.01) {
    ctx.save()
    ctx.globalAlpha = edgeA
    ctx.strokeStyle = strParam(v, 'edgeColor', '#FFFFFF')
    // 线宽除以推进倍数：穿字时描边保持屏幕上的粗细（跟着放大二十几倍就成了满屏的白带）
    ctx.lineWidth = Math.max(1, L.px * 0.05 * edgeW) / Z
    paintGlyphs(ctx, L, anim, 'stroke', Z)
    ctx.restore()
  } else if (edge === 'glow' && letters) {
    outerGlow(ctx, letters, W, H, L.px * Z, strParam(v, 'edgeColor', '#FFC977'), edgeW * 1.4 * edgeA, tools)
  }
  // 7) 扫光：扫过的那条亮带只落在字上
  if (enter === 'sweep' && pIn < 1 && pIn > 0 && letters) {
    const band = tools.scratch('ko-sheen', W, H)
    if (band) {
      const bc = band.ctx
      bc.translate(L.cx, L.cy)
      if (L.rot) bc.rotate(L.rot)
      // 和 enterClip 的扫光同一条斜边：边的中点 edgeX，斜率 -0.7（往下每一像素往左 0.7）
      const pad = clipPad(L)
      const w = L.bw + pad * 2
      const slant = (L.bh + pad * 2) * 0.35
      const edgeX = -L.bw / 2 - pad - slant + (w + slant * 2) * revealEase(pIn)
      const g = bc.createLinearGradient(edgeX - L.px * 0.9, 0, edgeX + L.px * 0.1, 0)
      g.addColorStop(0, 'rgba(255,255,255,0)')
      g.addColorStop(0.8, 'rgba(255,255,255,0.85)')
      g.addColorStop(1, 'rgba(255,255,255,0)')
      bc.fillStyle = g
      bc.transform(1, 0, -0.7, 1, 0, 0)
      bc.fillRect(-L.bw - L.px * 4, -L.bh, L.bw * 2 + L.px * 8, L.bh * 2)
      bc.setTransform(1, 0, 0, 1, 0, 0)
      bc.globalCompositeOperation = 'destination-in'
      bc.drawImage(letters, 0, 0)
      ctx.save()
      ctx.setTransform(1, 0, 0, 1, 0, 0)
      ctx.globalCompositeOperation = 'lighter'
      ctx.drawImage(band.canvas, 0, 0)
      ctx.restore()
    }
  }
}

// ── 字里另一段画面 ────────────────────────────────────────────────────

function renderBroll(work: HTMLCanvasElement, ctx: Ctx, item: FxItem, v: MotionValues, tools: KnockoutTools): void {
  const W = work.width
  const H = work.height
  const t = timeOf(item)
  const dur = item.duration && item.duration > 0 ? item.duration : 5
  const L = layoutOf(ctx, v, W, H, t)
  if (!L) return
  const enter = strParam(v, 'enter', 'pop')
  const inSec = Math.max(0, numParam(v, 'inSec', 0.45))
  const pIn = inSec > 0.01 ? clamp01(t / inSec) : 1
  const { Z, fill } = outroOf(v, t, dur)
  const anim = enterAnim(enter, pIn, L, t, inSec)
  const m = maskCanvas(tools, 'ko-broll-mask', W, H)
  const layer = tools.scratch('ko-broll', W, H)
  if (!m || !layer) return
  paintGlyphs(m.ctx, L, anim, 'fill', Z)
  enterClip(m.ctx, enter, pIn, L, Z)
  const letters = fill > 0 ? tools.snapshot('ko-broll-letters', m.canvas) : m.canvas
  if (fill > 0) {
    m.ctx.save()
    m.ctx.globalAlpha = fill
    m.ctx.fillRect(0, 0, W, H)
    m.ctx.restore()
  }
  // 字里的画面：上方轨道的素材（没有素材时给一块渐变，看得出字里该放东西）
  const pic = pictOf(tools.image(strParam(v, 'img', '').trim()))
  const lc = layer.ctx
  if (pic) {
    // 铺满字块的外接框（字里能看到整段画面），或者铺满整个画面（字像一扇窗）；
    // 穿字时字在变大、画面不跟着放大（像从窗户钻进去），补满的过程中慢慢过渡到铺满整个画面
    const frame = strParam(v, 'fitTo', 'text') === 'frame'
    const bw = frame ? W : L.bw + L.px * 0.4
    const bh = frame ? H : L.bh + L.px * 0.2
    const x1 = frame ? 0 : L.cx - bw / 2
    const y1 = frame ? 0 : L.cy - bh / 2
    const k = fill
    cover(lc, pic, x1 * (1 - k), y1 * (1 - k), bw + (W - bw) * k, bh + (H - bh) * k)
  } else {
    const g = lc.createLinearGradient(0, L.cy - L.bh / 2, 0, L.cy + L.bh / 2)
    g.addColorStop(0, '#FFB703')
    g.addColorStop(1, '#FB5607')
    lc.fillStyle = g
    lc.fillRect(0, 0, W, H)
  }
  lc.globalCompositeOperation = 'destination-in'
  lc.drawImage(m.canvas, 0, 0)
  lc.globalCompositeOperation = 'source-over'
  // 字外：口播画面压暗一点，字下面垫一层投影
  const dim = clamp(numParam(v, 'dim', 0.2), 0, 0.9) * (1 - fill)
  if (dim > 0.005) {
    ctx.save()
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.globalCompositeOperation = 'source-atop'
    ctx.fillStyle = `rgba(0,0,0,${dim.toFixed(3)})`
    ctx.fillRect(0, 0, W, H)
    ctx.restore()
  }
  if (boolParam(v, 'drop', true) && letters && fill < 0.99) {
    const q = 2
    const w = Math.max(2, Math.ceil(W / q))
    const h = Math.max(2, Math.ceil(H / q))
    const sh = tools.scratch('ko-broll-drop', w, h)
    if (sh) {
      const off = w * 2
      sh.ctx.shadowColor = `rgba(0,0,0,${(0.5 * (1 - fill)).toFixed(3)})`
      sh.ctx.shadowBlur = (L.px * Z * 0.12) / q
      sh.ctx.shadowOffsetX = off + (L.px * Z * 0.02) / q
      sh.ctx.shadowOffsetY = (L.px * Z * 0.05) / q
      sh.ctx.drawImage(letters, -off, 0, w, h)
      ctx.save()
      ctx.setTransform(1, 0, 0, 1, 0, 0)
      ctx.drawImage(sh.canvas, 0, 0, W, H)
      ctx.restore()
    }
  }
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.drawImage(layer.canvas, 0, 0)
  ctx.restore()
  const edge = strParam(v, 'edge', 'stroke')
  const edgeW = clamp01(numParam(v, 'edgeW', 0.4))
  if (edge === 'stroke' && edgeW > 0.01 && fill < 0.99) {
    ctx.save()
    ctx.globalAlpha = 1 - fill
    ctx.strokeStyle = strParam(v, 'edgeColor', '#FFFFFF')
    ctx.lineWidth = Math.max(1, L.px * 0.05 * edgeW) / Z
    paintGlyphs(ctx, L, anim, 'stroke', Z)
    ctx.restore()
  } else if (edge === 'glow' && letters) {
    outerGlow(ctx, letters, W, H, L.px * Z, strParam(v, 'edgeColor', '#FFFFFF'), edgeW * 1.4 * (1 - fill), tools)
  } else if (edge === 'shadow' && letters) {
    innerShadow(ctx, letters, W, H, L.px * Z, edgeW * (1 - fill), tools)
  }
}

// ── 满屏文字墙 ────────────────────────────────────────────────────────

function renderWall(work: HTMLCanvasElement, ctx: Ctx, item: FxItem, v: MotionValues, tools: KnockoutTools): void {
  const W = work.width
  const H = work.height
  const t = timeOf(item)
  const dur = item.duration && item.duration > 0 ? item.duration : 5
  const words = strParam(v, 'text', '')
    .split('|')
    .map((s) => s.trim())
    .filter(Boolean)
  if (!words.length) return
  const rows = Math.round(clamp(numParam(v, 'rows', 7), 2, 24))
  const rot = (numParam(v, 'rotate', -8) * Math.PI) / 180
  // 转过的画面要盖满：在一个外接正方形里排
  const D = Math.hypot(W, H)
  const rowH = D / rows
  const gap = clamp(numParam(v, 'gap', 0.08), 0, 0.8)
  const px = rowH / (1 + gap) / 1.02
  const font = strParam(v, 'font', 'anton')
  const speed = numParam(v, 'speed', 0.6)
  const alt = boolParam(v, 'alternate', true)
  const inSec = Math.max(0, numParam(v, 'inSec', 0.8))
  const { fill } = outroOf(v, t, dur)
  const over = strParam(v, 'mode', 'inside') === 'over'
  const target = over ? tools.scratch('ko-wall-text', W, H) : maskCanvas(tools, 'ko-wall-mask', W, H)
  if (!target) return
  const c = target.ctx
  c.save()
  c.translate(W / 2, H / 2)
  c.rotate(rot)
  c.font = effectFont(font, px)
  c.textAlign = 'left'
  c.textBaseline = 'alphabetic'
  c.fillStyle = over ? strParam(v, 'color', '#0E0E10') : '#fff'
  for (let r = 0; r < rows; r += 1) {
    const phrase = `${words[r % words.length]}  ·  `
    const m = c.measureText(phrase)
    const pw = Math.max(1, m.width)
    const dir = alt && r % 2 === 1 ? -1 : 1
    const yc = -D / 2 + rowH * (r + 0.5)
    const by = yc + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2
    // 入场：一行行从两边滑进来
    const q = inSec > 0.01 ? easeOutCubic(clamp01((t - (r / rows) * inSec * 0.5) / (inSec * 0.5))) : 1
    if (q <= 0) continue
    const slide = (1 - q) * D * dir
    const scroll = ((dir * speed * t * px * 1.6) % pw + pw) % pw
    for (let x = -D / 2 - pw * 2 + scroll + slide; x < D / 2 + pw; x += pw) c.fillText(phrase, x, by)
  }
  c.restore()
  if (over) {
    // 字压在画面上：字外不变，字用字外颜色画（结尾淡掉）
    ctx.save()
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.globalAlpha = 1 - fill
    ctx.drawImage(target.canvas, 0, 0)
    ctx.restore()
    return
  }
  if (fill > 0) {
    c.save()
    c.globalAlpha = fill
    c.fillRect(0, 0, W, H)
    c.restore()
  }
  const outside = strParam(v, 'outside', 'solid')
  const snap = PICTURE_PLATES.has(outside) ? tools.snapshot('ko-snap', work) : null
  keepInside(ctx, target.canvas)
  if (outside !== 'clear') underlay(ctx, plateCanvas(outside, W, H, v, snap, tools), clamp01(numParam(v, 'plate', 1)))
}

// ── 每个字一段画面 ────────────────────────────────────────────────────

const SLOT_KEYS = ['img', 'img2', 'img3', 'img4', 'img5', 'img6']

/** 每个素材相对效果条起点的秒数（引擎写进 __materialAt，逗号分隔）；挨在一起（都从开头起）时按逐字间隔排 */
function charTimes(item: FxItem, v: MotionValues, n: number): number[] {
  const raw = String(v.__materialAt ?? item.params?.__materialAt ?? '')
  const at = raw
    .split(',')
    .map((s) => Number(s))
    .filter((x) => Number.isFinite(x))
  const stagger = Math.max(0, numParam(v, 'stagger', 0.35))
  const spread = at.length > 1 && Math.max(...at) - Math.min(...at) > 0.1
  return Array.from({ length: n }, (_x, i) => (spread && i < at.length ? Math.max(0, at[i]) : i * stagger))
}

function renderPerChar(work: HTMLCanvasElement, ctx: Ctx, item: FxItem, v: MotionValues, tools: KnockoutTools): void {
  const W = work.width
  const H = work.height
  const t = timeOf(item)
  const dur = item.duration && item.duration > 0 ? item.duration : 5
  const L = layoutOf(ctx, v, W, H, t)
  if (!L) return
  const visible = L.glyphs.filter((g) => g.ch.trim())
  const times = charTimes(item, v, visible.length)
  const perSec = Math.max(0.05, numParam(v, 'perSec', 0.35))
  const kind = strParam(v, 'anim', 'pop')
  const { fill } = outroOf(v, t, dur)
  const snap = tools.snapshot('ko-perchar-snap', work)
  const acc = tools.scratch('ko-perchar', W, H)
  const one = tools.scratch('ko-perchar-one', W, H)
  if (!acc || !one || !snap) return
  const order = new Map(visible.map((g, k) => [g.i, k]))
  const animOf = (g: Glyph): { dx: number; dy: number; s: number; a: number } | null => {
    const k = order.get(g.i) ?? 0
    const q = clamp01((t - times[k]) / perSec)
    if (q <= 0) return null
    if (kind === 'drop') return { dx: 0, dy: -(1 - easeOutBounce(q)) * L.px * 1.8, s: 1, a: clamp01(q * 4) }
    if (kind === 'fade') return { dx: 0, dy: 0, s: 1, a: q }
    return { dx: 0, dy: 0, s: Math.max(0.01, easeOutBack(q)), a: clamp01(q * 3) }
  }
  // 一个字一个字画：字的形状 source-in 它那段素材（铺满这个字的外接框），没有素材的字透出口播画面
  for (const g of visible) {
    const st = animOf(g)
    if (!st) continue
    const k = order.get(g.i) ?? 0
    const pic = pictOf(tools.image(strParam(v, SLOT_KEYS[k] ?? '', '').trim()))
    one.ctx.setTransform(1, 0, 0, 1, 0, 0)
    one.ctx.globalCompositeOperation = 'source-over'
    one.ctx.clearRect(0, 0, W, H)
    one.ctx.fillStyle = '#fff'
    paintGlyphs(one.ctx, { ...L, glyphs: [g] }, () => st, 'fill')
    one.ctx.globalCompositeOperation = 'source-in'
    if (pic) {
      const bw = Math.max(g.w, L.px * 0.6) * st.s * 1.1
      const bh = L.px * st.s * 1.15
      const cos = Math.cos(L.rot)
      const sin = Math.sin(L.rot)
      const gx = L.cx + (g.x + st.dx) * cos - (g.y + st.dy) * sin
      const gy = L.cy + (g.x + st.dx) * sin + (g.y + st.dy) * cos
      cover(one.ctx, pic, gx - bw / 2, gy - bh / 2, bw, bh)
    } else one.ctx.drawImage(snap, 0, 0)
    one.ctx.globalCompositeOperation = 'source-over'
    acc.ctx.drawImage(one.canvas, 0, 0)
  }
  // 结尾淡掉：整幅口播画面盖回来
  const outside = strParam(v, 'outside', 'solid')
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.clearRect(0, 0, W, H)
  ctx.drawImage(acc.canvas, 0, 0)
  ctx.restore()
  const edge = strParam(v, 'edge', 'stroke')
  const edgeW = clamp01(numParam(v, 'edgeW', 0.3))
  if (outside !== 'clear') underlay(ctx, plateCanvas(outside, W, H, v, snap, tools), clamp01(numParam(v, 'plate', 1)))
  if (edge === 'stroke' && edgeW > 0.01) {
    ctx.save()
    ctx.strokeStyle = strParam(v, 'edgeColor', '#FFFFFF')
    ctx.lineWidth = Math.max(1, L.px * 0.05 * edgeW)
    paintGlyphs(ctx, L, animOf, 'stroke')
    ctx.restore()
  }
  if (fill > 0) {
    ctx.save()
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.globalAlpha = fill
    ctx.drawImage(snap, 0, 0)
    ctx.restore()
  }
}

// ── 文字隧道 ──────────────────────────────────────────────────────────

function renderTunnel(work: HTMLCanvasElement, ctx: Ctx, item: FxItem, v: MotionValues, tools: KnockoutTools): void {
  const W = work.width
  const H = work.height
  const t = timeOf(item)
  const dur = item.duration && item.duration > 0 ? item.duration : 5
  const text = strParam(v, 'text', 'GO').replace(/\n+/g, ' ').trim()
  if (!text) return
  const font = strParam(v, 'font', 'anton')
  const n = Math.round(clamp(numParam(v, 'layers', 8), 2, 20))
  const ratio = clamp(numParam(v, 'ratio', 1.55), 1.1, 3)
  const speed = numParam(v, 'speed', 1.1)
  const twist = (numParam(v, 'twist', 0) * Math.PI) / 180
  const alt = strParam(v, 'mode', 'alt') === 'alt'
  const cx = numParam(v, 'x', 0.5) * W
  const cy = numParam(v, 'y', 0.5) * H
  const inSec = Math.max(0, numParam(v, 'inSec', 0.3))
  const fadeIn = inSec > 0.01 ? clamp01(t / inSec) : 1
  const { Z, fill } = outroOf(v, t, dur)
  // 最外一层（指数 n − 1）刚好铺满画宽；往里每层缩 ratio 倍
  ctx.font = effectFont(font, 100)
  const m100 = ctx.measureText(text)
  const w100 = Math.max(1, m100.width)
  const pxMax = (W * 1.05 * 100) / w100
  const c = t * speed
  const frac = c - Math.floor(c)
  const mask = maskCanvas(tools, 'ko-tunnel-mask', W, H)
  const altLayer = alt ? tools.scratch('ko-tunnel-alt', W, H) : null
  if (!mask) return
  const drawLayer = (target: Ctx, k: number, color: string, op: GlobalCompositeOperation): void => {
    const e = k + frac - (n - 1)
    const px = pxMax * Math.pow(ratio, e)
    if (px < 2 || px > pxMax * ratio * 2.2) return
    // 太小的（刚冒出来）淡入，最外一层往外长时淡出
    const a = smooth(2, 10, px) * (1 - smooth(pxMax * 1.1, pxMax * ratio * 1.6, px))
    if (a <= 0.01) return
    const id = k - Math.floor(c)
    target.save()
    target.globalCompositeOperation = op
    target.globalAlpha = a * fadeIn
    target.translate(cx, cy)
    target.scale(Z, Z)
    target.rotate(id * twist)
    target.font = effectFont(font, px)
    target.textAlign = 'center'
    target.textBaseline = 'alphabetic'
    target.fillStyle = color
    const mm = target.measureText(text)
    target.fillText(text, 0, (mm.actualBoundingBoxAscent - mm.actualBoundingBoxDescent) / 2)
    target.restore()
  }
  // 由外往里画（大的先画、小的盖在上面）：每个像素最后露出的是盖住它的最里面那一层，才像一层层往里钻。
  // 两张蒙版（透画面的层 / 纯色的层）：画一层，就从另一张里把这个字形擦掉
  const altColor = strParam(v, 'altColor', '#FFD43B')
  for (let k = n - 1; k >= 0; k -= 1) {
    const id = k - Math.floor(c)
    if (alt && altLayer && ((id % 2) + 2) % 2 === 1) {
      drawLayer(altLayer.ctx, k, altColor, 'source-over')
      drawLayer(mask.ctx, k, '#fff', 'destination-out')
    } else {
      drawLayer(mask.ctx, k, '#fff', 'source-over')
      if (altLayer) drawLayer(altLayer.ctx, k, '#fff', 'destination-out')
    }
  }
  if (fill > 0) {
    mask.ctx.save()
    mask.ctx.globalAlpha = fill
    mask.ctx.fillRect(0, 0, W, H)
    mask.ctx.restore()
  }
  const outside = strParam(v, 'outside', 'solid')
  const snap = PICTURE_PLATES.has(outside) ? tools.snapshot('ko-snap', work) : null
  keepInside(ctx, mask.canvas)
  if (outside !== 'clear') underlay(ctx, plateCanvas(outside, W, H, v, snap, tools), 1)
  if (altLayer) {
    ctx.save()
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.globalAlpha = 1 - fill
    ctx.drawImage(altLayer.canvas, 0, 0)
    ctx.restore()
  }
}

// ── 描边字窗口 ────────────────────────────────────────────────────────

function renderOutline(work: HTMLCanvasElement, ctx: Ctx, item: FxItem, v: MotionValues, tools: KnockoutTools): void {
  const W = work.width
  const H = work.height
  const S = Math.min(W, H)
  const t = timeOf(item)
  const dur = item.duration && item.duration > 0 ? item.duration : 5
  const L = layoutOf(ctx, v, W, H, t)
  if (!L) return
  const drawSec = Math.max(0.1, numParam(v, 'drawSec', 1.6))
  const stagger = Math.max(0, numParam(v, 'stagger', 0.12))
  const strokePx = Math.max(1, numParam(v, 'strokeW', 0.012) * S)
  const fillAfter = boolParam(v, 'fillAfter', true)
  const fillSec = Math.max(0.05, numParam(v, 'fillSec', 0.6))
  const { Z, fill } = outroOf(v, t, dur)
  const visible = L.glyphs.filter((g) => g.ch.trim())
  const n = Math.max(1, visible.length)
  const order = new Map(visible.map((g, k) => [g.i, k]))
  // 每个字的描边按 setLineDash 画出来：一段长 dash 的偏移从整段长度走到 0（每个轮廓各自从头画）
  const dashLen = L.px * 9
  const mask = maskCanvas(tools, 'ko-outline-mask', W, H)
  if (!mask) return
  const mc = mask.ctx
  mc.lineWidth = strokePx
  mc.lineCap = 'round'
  for (const g of visible) {
    const k = order.get(g.i) ?? 0
    const each = Math.max(0.1, drawSec - stagger * (n - 1))
    const q = clamp01((t - k * stagger) / each)
    if (q <= 0) continue
    mc.setLineDash([dashLen, dashLen])
    mc.lineDashOffset = dashLen * (1 - easeInOut(q))
    paintGlyphs(mc, { ...L, glyphs: [g] }, null, 'stroke', Z)
  }
  mc.setLineDash([])
  const filled = fillAfter ? smooth(0, 1, (t - drawSec) / fillSec) : 0
  if (filled > 0) {
    mc.save()
    mc.globalAlpha = filled
    paintGlyphs(mc, L, null, 'fill', Z)
    mc.restore()
  }
  const letters = boolParam(v, 'glow', false) ? tools.snapshot('ko-outline-letters', mask.canvas) : null
  if (fill > 0) {
    mc.save()
    mc.globalAlpha = fill
    mc.fillRect(0, 0, W, H)
    mc.restore()
  }
  const outside = strParam(v, 'outside', 'solid')
  const snap = PICTURE_PLATES.has(outside) ? tools.snapshot('ko-snap', work) : null
  keepInside(ctx, mask.canvas)
  if (outside !== 'clear') underlay(ctx, plateCanvas(outside, W, H, v, snap, tools), clamp01(numParam(v, 'plate', 1)))
  if (letters) outerGlow(ctx, letters, W, H, L.px * 0.5, strParam(v, 'glowColor', '#7AF0FF'), 1.2 * (1 - fill), tools)
}

// ── 分发 ──────────────────────────────────────────────────────────────

/** 文字遮罩（现代字体一族）：取这一层最后一个（同一层叠两个镂空字没有意义） */
export function applyKnockoutWork(work: HTMLCanvasElement, ctx: Ctx, box: Box, effects: FxItem[], tools: KnockoutTools): void {
  let item: FxItem | undefined
  for (const e of effects) if (KNOCKOUT_IDS.has(e.id)) item = e
  if (!item) return
  const W = work.width
  const H = work.height
  if (W < 2 || H < 2) return
  const v = tools.values(item)
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalAlpha = 1
  ctx.globalCompositeOperation = 'source-over'
  ctx.filter = 'none'
  try {
    if (item.id === 'fx-tm-broll') renderBroll(work, ctx, item, v, tools)
    else if (item.id === 'fx-tm-wall') renderWall(work, ctx, item, v, tools)
    else if (item.id === 'fx-tm-perchar') renderPerChar(work, ctx, item, v, tools)
    else if (item.id === 'fx-tm-tunnel') renderTunnel(work, ctx, item, v, tools)
    else if (item.id === 'fx-tm-outline') renderOutline(work, ctx, item, v, tools)
    else renderKnockout(work, ctx, item, v, tools)
  } finally {
    ctx.restore()
  }
  void box
}

// ── 文字遮罩转场（transitions.ts 的 tr-text-mask 画在这里） ─────────────

/** 转场面板里这个转场的参数（transitions.ts 的定义直接用它） */
export const TEXT_MASK_TRANSITION_PARAMS: MotionParamDef[] = [
  T('text', '文字（下一段从字里出来）', 'NEXT'),
  Sel('font', '字体', 'look', 'anton', effectFontOptions()),
  R('size', '字号（画面短边比例）', 'look', 0.1, 0.9, 0.005, 0.5),
  C('edgeColor', '字边颜色（刚出现时）', '#FFFFFF'),
  R('amount', '推进的狠劲', 'look', 0.3, 1.6, 0.01, 1)
]

let scratchA: HTMLCanvasElement | null = null
let scratchB: HTMLCanvasElement | null = null

function ownScratch(which: 'a' | 'b', w: number, h: number): CanvasRenderingContext2D | null {
  if (typeof document === 'undefined') return null
  let c = which === 'a' ? scratchA : scratchB
  if (!c) {
    c = document.createElement('canvas')
    if (which === 'a') scratchA = c
    else scratchB = c
  }
  if (c.width !== w || c.height !== h) {
    c.width = w
    c.height = h
  }
  const g = c.getContext('2d')
  if (!g) return null
  g.setTransform(1, 0, 0, 1, 0, 0)
  g.globalAlpha = 1
  g.globalCompositeOperation = 'source-over'
  g.filter = 'none'
  g.clearRect(0, 0, w, h)
  return g
}

/**
 * 文字遮罩转场：上一段（a）照常播，下一段（b）从字里透出来 —— 前 35% 字弹出来（带一圈字边），
 * 之后推进穿过字，最后补满，正好整幅换成下一段。t = 已缓动的转场进度。
 */
export function paintTextMaskTransition(
  dest: CanvasRenderingContext2D,
  a: HTMLCanvasElement,
  b: HTMLCanvasElement,
  W: number,
  H: number,
  t: number,
  params?: MotionValues
): void {
  const v: MotionValues = { ...Object.fromEntries(TEXT_MASK_TRANSITION_PARAMS.map((p) => [p.key, p.default])), ...(params ?? {}) }
  dest.drawImage(a, 0, 0)
  const m = ownScratch('a', W, H)
  const lb = ownScratch('b', W, H)
  if (!m || !lb) {
    dest.globalAlpha = clamp01(t)
    dest.drawImage(b, 0, 0)
    dest.globalAlpha = 1
    return
  }
  const S = Math.min(W, H)
  const L = layoutText(m, {
    text: strParam(v, 'text', 'NEXT'),
    font: strParam(v, 'font', 'anton'),
    layout: 'row',
    px: Math.max(6, numParam(v, 'size', 0.5) * S),
    spacing: 0.02,
    lineHeight: 1,
    cx: W / 2,
    cy: H / 2,
    rot: 0,
    W,
    H
  })
  const amp = clamp(numParam(v, 'amount', 1), 0.3, 1.8)
  const pop = easeOutBack(clamp01(t / 0.32))
  const push = clamp01((t - 0.38) / 0.62)
  const Z = Math.exp(push * push * Math.log(14 + 18 * amp))
  const fill = smooth(0.55, 0.98, push)
  m.fillStyle = '#fff'
  if (L) paintGlyphs(m, L, () => ({ dx: 0, dy: 0, s: Math.max(0.01, 0.9 + 0.1 * pop), a: clamp01(t / 0.08) }), 'fill', Z)
  if (fill > 0) {
    m.globalAlpha = fill
    m.fillRect(0, 0, W, H)
    m.globalAlpha = 1
  }
  lb.drawImage(b, 0, 0)
  lb.globalCompositeOperation = 'destination-in'
  lb.drawImage(m.canvas, 0, 0)
  lb.globalCompositeOperation = 'source-over'
  dest.drawImage(lb.canvas, 0, 0)
  const edgeA = (1 - push) * clamp01(t / 0.1)
  if (L && edgeA > 0.01) {
    dest.save()
    dest.globalAlpha = edgeA
    dest.strokeStyle = strParam(v, 'edgeColor', '#FFFFFF')
    dest.lineWidth = Math.max(1.5, L.px * 0.025) / Z
    paintGlyphs(dest, L, () => ({ dx: 0, dy: 0, s: Math.max(0.01, 0.9 + 0.1 * pop), a: 1 }), 'stroke', Z)
    dest.restore()
  }
}

// ── 缩略图（没有示例素材时） ──────────────────────────────────────────

export function paintKnockoutThumb(ctx: Ctx, id: string, width: number, height: number): boolean {
  if (!KNOCKOUT_IDS.has(id)) return false
  const asset = KNOCKOUT_ASSETS.find((item) => item.id === id)
  const v: MotionValues = Object.fromEntries((asset?.params ?? []).map((p) => [p.key, p.default]))
  const s = Math.min(width, height)
  ctx.save()
  const outside = strParam(v, 'outside', 'solid')
  if (outside === 'gradient') {
    const g = ctx.createLinearGradient(0, 0, width, height)
    g.addColorStop(0, strParam(v, 'color', '#FF7EB3'))
    g.addColorStop(1, strParam(v, 'color2', '#7AF0FF'))
    ctx.fillStyle = g
  } else ctx.fillStyle = outside === 'solid' ? strParam(v, 'color', '#111111') : '#3a4252'
  ctx.fillRect(0, 0, width, height)
  // 字里的「画面」：一块天空 + 夕阳的渐变
  const scene = ctx.createLinearGradient(0, height * 0.2, 0, height * 0.85)
  scene.addColorStop(0, '#5BC0F8')
  scene.addColorStop(0.55, '#FFC371')
  scene.addColorStop(1, '#2E7D5B')
  const text = (strParam(v, 'text', 'TEXT').split(/[|\n]/)[0] || 'TEXT').trim().slice(0, 6)
  const shown = id === 'fx-tm-wall' ? `${text} ${text}` : text
  const font = strParam(v, 'font', 'anton')
  let px = s * (text.length > 3 ? 0.36 : 0.5)
  ctx.font = effectFont(font, px)
  // 宽字体（Unbounded）、文字墙的两遍字：放不下就缩到画宽的 88%
  const tw = ctx.measureText(shown).width
  if (tw > width * 0.88) {
    px *= (width * 0.88) / tw
    ctx.font = effectFont(font, px)
  }
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = scene
  ctx.fillText(shown, width / 2, height / 2)
  if (id === 'fx-tm-outline') {
    ctx.strokeStyle = '#7AF0FF'
    ctx.lineWidth = Math.max(1, s * 0.012)
    ctx.strokeText(text, width / 2, height / 2)
  }
  ctx.restore()
  return true
}
