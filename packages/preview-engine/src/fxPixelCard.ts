/**
 * 简约演示 风格11–15「像素卡片」的视频效果：
 * - fx-er1-s11 … fx-er1-s15  整片：一条效果条盖住整段口播，按时间串 beats 逐段换块（主画面 / 关键词 / 重点词 / 并列词 / 素材 / MG 演示），
 *   块按内容自动分大小（pixelLayouts.ts），字幕效果自己画进字幕块（9:16 在离底部约 1/3，其他画幅在大卡底部）；
 * - fx-er1-px-layout  单独一种版式（c01–c20 主画面大块、m01–m20 主画面小窗）；
 * - fx-er1-px-words   单独一种关键词 / 重点词 / 并列词排法（w01–w22）；
 * - fx-er1-px-demo    单独一张 MG 演示（g01–g25）。
 * 风格11 的画法在 pixelScene.ts（paintPixelFrame），外框 / 页签 / 场景 / 演示格 / 配色可以换成原来五套主题里的任何一种；单独零件都是风格11 的。
 * 风格12–15 各是独立的设计（pxDesktop / pxRpg / pxBinder / pxChalk，入口 pxStyles.ts），整片效果的版式 / 词排法 / 动画 / 演示都是各自的表。
 */
import { boolParam, numParam, strParam, type MotionParamDef, type MotionValues } from './motionParams'
import type { Eb3EffectDef, Eb3Painter } from './fxEb3'
import { B, I, R, Sel, T, frameOf, pictOf, sec, timeOf } from './fxWgKit'
import { hostContent, hostFocus } from './fxEb7TfLayout'
import { parseSkChapters } from './fxSketchCard'
import { PX_DEMOS, PX_DEMO_SAMPLES, drawPxDemo, type PxDemoData } from './pixelDemos'
import { PX_FONT, pxPanel, pxUnit, type Box } from './pixelKit'
import { PX_LAYOUTS } from './pixelLayouts'
import { PX_ANIMS } from './pixelMotion'
import { type PxLook, type PxPict, type PxScene } from './pixelScene'
import { PX_STYLE_KITS, paintPxStyle, type PxStyleKit } from './pxStyles'
import { wordRoleOf } from './pxStyleKit'
import { iconPal, PX_THEMES, pxPalette, pxTheme, type PxRole, type PxTheme } from './pixelThemes'
import { PX_WORDS, PX_WORD_SAMPLES, drawPxWords } from './pixelWords'
import { drawScene, drawCard, drawPanel, type ChromeCtx } from './pixelChrome'

export const PX_WHOLE_IDS = PX_THEMES.map((t) => `fx-er1-s${t.style}`)
export const PX_PART_PREFIX = 'fx-er1-px-'
const LAYOUT_OPTS: Array<[string, string]> = [['auto', '按内容自动挑'], ...PX_LAYOUTS.map((l): [string, string] => [l.id, (l.kind === 'card' ? '主画面大块 · ' : '主画面小窗 · ') + l.id.toUpperCase() + ' ' + l.name])]
const WORD_OPTS: Array<[string, string]> = [['', '风格默认'], ...PX_WORDS.map(([id, n]): [string, string] => [id, id.toUpperCase() + ' ' + n])]
const DEMO_OPTS: Array<[string, string]> = PX_DEMOS.map(([id, n]) => [id, id.toUpperCase() + ' ' + n])
const FONTS: Array<[string, string, string]> = [
  ['sans', '思源黑体', '"Noto Sans SC", sans-serif'],
  ['pixel', '缝合像素', PX_FONT],
  ['kuaile', '站酷快乐体', '"ZCOOL KuaiLe", "Noto Sans SC", sans-serif'],
  ['marker', '霞鹜漫黑', '"LXGW Marker Gothic", "Noto Sans SC", sans-serif'],
  ['douyin', '抖音美好体', '"Douyin Sans", "Noto Sans SC", sans-serif']
]
const FONT_OPTS: Array<[string, string]> = FONTS.map(([id, n]) => [id, n])
const fontOf = (id: string, fallback: string): string => FONTS.find((f) => f[0] === id)?.[2] || fallback
/** 风格默认字体 → 选项 id */
function fontIdOf(family: string): string {
  return family.includes('Fusion Pixel') && family.startsWith('"Fusion') ? 'pixel' : family.includes('ZCOOL') ? 'kuaile' : family.includes('Marker') ? 'marker' : family.includes('Douyin') ? 'douyin' : 'sans'
}
const ROLE_LABELS: Array<[PxRole, string]> = [['H', '主画面'], ['C', '字幕'], ['K', '关键词'], ['E', '重点词'], ['L', '并列词'], ['P', '素材'], ['G', 'MG 演示'], ['N', '本期进度']]
const onLabels = (p: MotionParamDef): MotionParamDef => ({ ...p, when: [{ key: 'labels', is: [true] }] })

// ───────── 风格11 的可换外观（原来风格12–15 第一版的外框、页眉、场景、演示格画法并进来，当风格11 的选项）─────────
const TH11 = PX_THEMES[0]!
const FRAME_OPTS: Array<[string, string]> = [['card', '米白大卡'], ['window', '系统窗口（三个按钮）'], ['banner', '金黄 + 藏青双线框'], ['binder', '多层资料夹 + 金属夹'], ['board', '白卡粗边 + 书本横幅']]
const HEADER_OPTS: Array<[string, string]> = [['tab', '图标页签'], ['titlebar', '小窗标题栏'], ['badge', '彩色图标徽章'], ['ribbon', '左侧箭头标签'], ['bare', '只有图标 + 字']]
const SCENE_OPTS: Array<[string, string]> = [['study', '书房（书架、绿萝、台灯、猫）'], ['desk', '书桌（显示器、窗外城市、咖啡）'], ['meadow', '蓝天白云草地'], ['field', '田野小花'], ['classroom', '教室（黑板、窗户、地球仪）']]
const STEP_OPTS: Array<[string, string]> = [['card', '图标格'], ['num', '编号格'], ['caption', '格子下面带说明胶囊'], ['tag', '箭头标签格'], ['film', '胶片格']]
const EXIT_OPTS: Array<[string, string]> = [['blocks', '碎成方块'], ['slide', '滑走'], ['blink', '闪烁消失'], ['fold', '折起来'], ['drop', '往下掉']]
const SET_OPTS: Array<[string, string]> = PX_THEMES.map((t) => [t.key, `${t.name}那一套`])
/** 风格11 能选的配色：原来五套主题的 20 种 */
const ALL_PALETTES = PX_THEMES.flatMap((t) => t.palettes)
const S11_LOOK: MotionParamDef[] = [
  Sel('frame', '大卡外框', 'look', TH11.frame, FRAME_OPTS),
  Sel('header', '分区页签样式', 'look', TH11.header, HEADER_OPTS),
  Sel('scene', '背景场景', 'look', TH11.scene, SCENE_OPTS),
  Sel('step', 'MG 演示里一步一格的画法', 'look', TH11.step, STEP_OPTS),
  R('notch', '块的阶梯缺角（档）', 'look', 0, 4, 1, TH11.notch),
  B('dashed', '块描边画成虚线', 'look', TH11.dashed),
  Sel('exitStyle', '块出场方式', 'anim', TH11.exit, EXIT_OPTS),
  Sel('iconSet', '页签图标组', 'look', TH11.key, SET_OPTS),
  { ...Sel('animSet', '没选入场动画时轮换哪一组', 'anim', TH11.key, SET_OPTS), when: [{ key: 'anim', is: ['auto'] }] }
]

function lookParams(th: PxTheme, merged: boolean): MotionParamDef[] {
  const pals = merged ? ALL_PALETTES : th.palettes
  return [
    Sel('palette', '配色', 'look', th.palettes[0]!.id, pals.map((p) => [p.id, p.name])),
    Sel('font', '正文字体（词、字幕、演示）', 'look', fontIdOf(th.bodyFont), FONT_OPTS),
    Sel('titleFont', '标题和分区标题字体', 'look', fontIdOf(th.titleFont), FONT_OPTS),
    R('pxScale', '像素格大小（1 = 短边 / 270）', 'look', 0.6, 1.6, 0.05, 1),
    R('decor', '背景装饰（0 = 不画）', 'look', 0, 1.6, 0.05, 1),
    B('labels', '显示分区标题', 'look', true),
    ...ROLE_LABELS.map(([r, n]) => {
      const p = onLabels(T('label' + r, `分区标题 · ${n}`, th.labels[r]))
      if (r === 'L') return { ...p, whenAny: [{ key: 'list', not: [''] }, { key: 'beats', not: [''] }] }
      if (r === 'P') return { ...p, whenAny: [{ key: 'showMats', is: [true] }, { key: 'beats', not: [''] }] }
      return p
    }),
    B('player', '主画面带播放器控件（进度条 / 暂停 / 全屏）', 'look', true),
    R('pixelate', '主画面像素化（0 = 清楚）', 'look', 0, 1, 0.05, 0),
    R('faceFrac', '主画面取景（脸高占窗口，0 = 铺满）', 'look', 0, 0.6, 0.01, 0.3),
    { ...B('matLine', '素材格描边', 'look', true), whenAny: [{ key: 'showMats', is: [true] }, { key: 'beats', not: [''] }] },
    Sel('wk', '关键词排法', 'look', '', WORD_OPTS),
    Sel('we', '重点词排法', 'look', '', WORD_OPTS),
    { ...Sel('wl', '并列词排法', 'look', '', WORD_OPTS), whenAny: [{ key: 'list', not: [''] }, { key: 'beats', not: [''] }] },
    ...(merged ? S11_LOOK : [])
  ]
}
const CAP: MotionParamDef[] = [
  B('subs', '显示字幕块', 'look', true),
  { ...R('capSize', '字幕字号', 'look', 0.5, 1.5, 0.01, 1), when: [{ key: 'subs', is: [true] }] },
  { ...R('capBand', '字幕条高度', 'look', 0.6, 1.6, 0.01, 1), when: [{ key: 'subs', is: [true] }] }
]
const CHROME: MotionParamDef[] = [
  T('title', '标题横幅', '短视频内容策划参考卡'),
  T('subtitle', '横幅副标题（空 = 当前章节）', ''),
  T('chapters', '章节（秒 名字，| 分隔；没写秒就平均分）', ''),
  Sel('progress', '本期进度块', 'look', 'auto', [['auto', '内容少时补上'], ['always', '一直显示'], ['never', '不显示']]),
  ...CAP
]
const MORPH: MotionParamDef = sec(R('morph', '换版式用时（也是片头主画面入场用时）', 'anim', 0.1, 1.5, 0.01, 0.5))
const motion = (anims: Array<[string, string]>): MotionParamDef[] => [
  Sel('anim', '块入场 / 出场动画', 'anim', 'auto', [['auto', '按风格轮换'], ...anims.map(([id, n]): [string, string] => [id, id.toUpperCase() + ' ' + n])]),
  sec(R('stagger', '块依次入场间隔', 'anim', 0, 0.3, 0.01, 0.06)),
  R('idleAmp', '块的轻微摇晃（格，0 = 不动）', 'anim', 0, 3, 1, 1),
  { ...sec(R('idlePeriod', '摇晃周期', 'anim', 0.6, 6, 0.1, 2.4)), when: [{ key: 'idleAmp', not: [0] }] }
]
const content = (layouts: Array<[string, string]>, demos: Array<[string, string]>): MotionParamDef[] => [
  Sel('layout', '版式（没有编排时）', 'look', 'auto', layouts),
  T('kw', '关键词（| 分隔，1–3 个；空 = 不出这一块）', '选题|运营'),
  T('em', '重点词（空 = 不出这一块）', '内容策划'),
  T('list', '并列词（| 分隔，2–5 个；空 = 不出这一块）', ''),
  Sel('demo', 'MG 演示（没有编排时）', 'look', 'g01', demos),
  T('items', 'MG 演示条目（| 分隔；数据写「名称=数值」；空 = 用示例）', ''),
  B('showMats', '没有编排时出素材块（素材从时间线收，没有素材时画占位图标）', 'look', false),
  { ...T('picCap', '素材图注（没有编排时）', ''), when: [{ key: 'showMats', is: [true] }] }
]
const IMGS: MotionParamDef[] = [I('img', '素材 1（素材位）'), I('img2', '素材 2（素材位）'), I('img3', '素材 3（素材位）'), I('img4', '素材 4（素材位）')]
const opts = (rows: Array<[string, string]>): Array<[string, string]> => rows.map(([id, n]) => [id, id.toUpperCase() + ' ' + n])
/** 风格12–15：主画面边框上的那套控件各是什么 */
const PLAYER_LABEL: Record<number, string> = { 12: '播放器窗口带控制条（进度条 / 播放 / 音量）', 13: '游戏屏带勇者名牌和心形血量', 14: '照片上钉「主画面」箭头标签', 15: '电视机带旋钮和喇叭' }
/** 风格12–15 自己的参数：版式 / 词排法 / 动画 / 演示都是这一风格自己的表 */
function kitParams(th: PxTheme, kit: PxStyleKit): MotionParamDef[] {
  const words = (pre: 'K' | 'E' | 'L'): Array<[string, string]> => [['', '风格默认'], ...opts(kit.words.filter(([id]) => wordRoleOf(id) === pre))]
  const layouts: Array<[string, string]> = [['auto', '按内容轮换'], ...kit.layouts.map(([id, n]): [string, string] => [id, (id.startsWith('c') ? '主画面大 · ' : '主画面小窗 · ') + id.toUpperCase() + ' ' + n])]
  const labelled = th.style === 14 || th.style === 15
  return [
    Sel('palette', '配色', 'look', th.palettes[0]!.id, th.palettes.map((p) => [p.id, p.name])),
    Sel('font', '正文字体（词、字幕、演示）', 'look', fontIdOf(th.bodyFont), FONT_OPTS),
    Sel('titleFont', '标题和界面小字字体', 'look', fontIdOf(th.titleFont), FONT_OPTS),
    R('pxScale', '像素格大小（1 = 短边 / 270）', 'look', 0.6, 1.6, 0.05, 1),
    R('decor', '背景装饰（0 = 不画）', 'look', 0, 1.6, 0.05, 1),
    ...(labelled
      ? [
          B('labels', '显示分区标题', 'look', true),
          ...ROLE_LABELS.filter(([r]) => r !== 'C').map(([r, n]) => {
            const p = onLabels(T('label' + r, `分区标题 · ${n}`, th.labels[r]))
            if (r === 'H') return { ...p, when: [{ key: 'labels', is: [true] }, ...(th.style === 14 ? [{ key: 'player', is: [true] }] : [])] }
            if (r === 'L') return { ...p, whenAny: [{ key: 'list', not: [''] }, { key: 'beats', not: [''] }] }
            if (r === 'P') return { ...p, whenAny: [{ key: 'showMats', is: [true] }, { key: 'beats', not: [''] }] }
            return p
          }).filter((p) => th.style === 14 || p.key !== 'labelH')
        ]
      : []),
    B('player', PLAYER_LABEL[th.style] ?? '主画面带控件', 'look', true),
    R('faceFrac', '主画面取景（脸高占窗口，0 = 铺满）', 'look', 0, 0.6, 0.01, 0.3),
    Sel('wk', '关键词排法', 'look', '', words('K')),
    Sel('we', '重点词排法', 'look', '', words('E')),
    { ...Sel('wl', '并列词排法', 'look', '', words('L')), whenAny: [{ key: 'list', not: [''] }, { key: 'beats', not: [''] }] },
    ...CHROME,
    ...motion(kit.anims.map((a): [string, string] => [a.id, a.name])),
    MORPH,
    ...content(layouts, opts(kit.demos)),
    { ...T('beats', '整片编排（秒 {json}，| 分隔）', ''), hidden: true },
    B('mg', '纯配音（主画面位放 MG 演示）', 'look', false),
    { ...Sel('altDemo', '纯配音时主画面位的演示', 'look', 'g25', opts(kit.demos)), when: [{ key: 'mg', is: [true] }] },
    ...IMGS
  ]
}
const PALETTE_ALL = Sel('palette', '配色', 'look', TH11.palettes[0]!.id, ALL_PALETTES.map((p) => [p.id, p.name]))

export const PX_EFFECTS: Eb3EffectDef[] = [
  ...PX_THEMES.map((th): Eb3EffectDef => {
    const kit = PX_STYLE_KITS[th.style]
    return {
      id: `fx-er1-s${th.style}`,
      name: `简约演示 · ${th.name}（整片）`,
      category: 'eb3',
      durationFrames: 450,
      params: kit
        ? kitParams(th, kit)
        : [
            ...lookParams(th, true),
            ...CHROME,
            ...motion(PX_ANIMS),
            MORPH,
            ...content(LAYOUT_OPTS, DEMO_OPTS),
            { ...T('beats', '整片编排（秒 {json}，| 分隔）', ''), hidden: true },
            B('mg', '纯配音（主画面位放 MG 演示）', 'look', false),
            { ...Sel('altDemo', '纯配音时主画面位的演示', 'look', 'g25', DEMO_OPTS), when: [{ key: 'mg', is: [true] }] },
            ...IMGS
          ]
    }
  }),
  {
    id: PX_PART_PREFIX + 'layout',
    name: '像素策划卡 · 版式（主画面大块 20 种 / 小窗 20 种）',
    category: 'eb3',
    durationFrames: 180,
    // 单独一种版式只有一段，没有换段：出场方式、轮换组用不上
    params: [...lookParams(TH11, true).filter((p) => p.key !== 'exitStyle' && p.key !== 'animSet'), ...CHROME, ...motion(PX_ANIMS), MORPH, ...content(LAYOUT_OPTS, DEMO_OPTS), ...IMGS]
  },
  {
    id: PX_PART_PREFIX + 'words',
    name: '像素策划卡 · 关键词 / 重点词 / 并列词排法（22 种）',
    category: 'eb3',
    durationFrames: 150,
    params: [
      PALETTE_ALL,
      Sel('look', '排法', 'look', 'w01', PX_WORDS.map(([id, n]) => [id, id.toUpperCase() + ' ' + n])),
      T('words', '词（| 分隔，1–6 个）', '选题|运营|脚本'),
      Sel('role', '分区', 'look', 'K', [['K', '关键词'], ['E', '重点词'], ['L', '并列词']]),
      B('labels', '显示分区标题', 'look', true),
      onLabels(T('label', '分区标题', '关键词')),
      Sel('font', '字体', 'look', 'sans', FONT_OPTS),
      R('pxScale', '像素格大小', 'look', 0.6, 1.6, 0.05, 1),
      R('decor', '背景装饰（0 = 不画）', 'look', 0, 1.6, 0.05, 1),
      ...S11_LOOK.filter((p) => !['step', 'exitStyle', 'animSet'].includes(p.key))
    ]
  },
  {
    id: PX_PART_PREFIX + 'demo',
    name: '像素策划卡 · MG 演示（37 种）',
    category: 'eb3',
    durationFrames: 150,
    params: [
      PALETTE_ALL,
      Sel('demo', '演示', 'look', 'g01', DEMO_OPTS),
      T('dtitle', '演示标题', ''),
      T('items', '条目（| 分隔；数据写「名称=数值」；空 = 用示例）', ''),
      { ...T('value', '数值（进度 / 计数 / 评分 / 新顺序「2,3,4,1」/ 前几条是避免 / 骨头数）', ''), when: [{ key: 'demo', is: ['g04', 'g06', 'g10', 'g11', 'g12', 'g20', 'g22', 'g23', 'g30', 'g36', 'g37'] }] },
      { ...T('da', '小标题 / 左标题 / 主题 / 要找的词', ''), when: [{ key: 'demo', is: ['g04', 'g06', 'g08', 'g10', 'g11', 'g12', 'g14', 'g17', 'g18', 'g20', 'g22', 'g23', 'g25', 'g26', 'g28', 'g30', 'g31', 'g32', 'g33', 'g34', 'g36', 'g37'] }] },
      { ...T('db', '右标题 / 含义（对比、象征类用）', ''), when: [{ key: 'demo', is: ['g08', 'g17', 'g30', 'g34', 'g36'] }] },
      B('labels', '显示分区标题', 'look', true),
      onLabels(T('label', '分区标题', 'MG演示动画')),
      Sel('font', '字体', 'look', 'sans', FONT_OPTS),
      R('pxScale', '像素格大小', 'look', 0.6, 1.6, 0.05, 1),
      R('decor', '背景装饰（0 = 不画）', 'look', 0, 1.6, 0.05, 1),
      I('img', '素材图（前后对照 / 播放器预览用）'),
      ...S11_LOOK.filter((p) => !['exitStyle', 'animSet'].includes(p.key))
    ]
  }
]
export const PX_EFFECT_IDS = new Set(PX_EFFECTS.map((d) => d.id))
const styleOfId = (id: string): number => {
  const m = /^fx-er1-s(\d+)$/.exec(id)
  return m ? Number(m[1]) : 11
}

const list = (s: string): string[] => s.split('|').map((x) => x.trim()).filter(Boolean)
const cache = new Map<string, PxScene[]>()
export function parsePxBeats(raw: string): PxScene[] {
  if (!raw) return []
  const hit = cache.get(raw)
  if (hit) return hit
  const out: PxScene[] = []
  for (const row of raw.split('|')) {
    const m = /^\s*(\d+(?:\.\d+)?)\s+(\{.*\})\s*$/.exec(row)
    if (!m) continue
    try {
      const o = JSON.parse(m[2]!) as Partial<PxScene>
      out.push({ ...o, t: Number(m[1]) })
    } catch {
      continue
    }
  }
  out.sort((a, b) => a.t - b.t)
  if (cache.size > 24) cache.clear()
  cache.set(raw, out)
  return out
}

export function pxLookOf(v: MotionValues, style: number, W: number, H: number, dur: number): PxLook {
  const th = pxTheme(style)
  const palId = strParam(v, 'palette', th.palettes[0]!.id)
  // 风格11 能用原来五套主题的全部配色和外观
  const pal = style === 11 ? ALL_PALETTES.find((p) => p.id === palId) ?? th.palettes[0]! : pxPalette(th, palId)
  const titleFont = fontOf(strParam(v, 'titleFont', fontIdOf(th.titleFont)), th.titleFont)
  const setOf = (key: string): PxTheme => PX_THEMES.find((t) => t.key === strParam(v, key, th.key)) ?? th
  const thx: PxTheme =
    style === 11
      ? {
          ...th,
          titleFont,
          frame: strParam(v, 'frame', th.frame) as PxTheme['frame'],
          header: strParam(v, 'header', th.header) as PxTheme['header'],
          scene: strParam(v, 'scene', th.scene) as PxTheme['scene'],
          step: strParam(v, 'step', th.step) as PxTheme['step'],
          notch: numParam(v, 'notch', th.notch),
          dashed: boolParam(v, 'dashed', th.dashed),
          exit: strParam(v, 'exitStyle', th.exit) as PxTheme['exit'],
          icons: setOf('iconSet').icons,
          anims: setOf('animSet').anims
        }
      : { ...th, titleFont }
  const labelText = Object.fromEntries(ROLE_LABELS.map(([r]) => [r, strParam(v, 'label' + r, th.labels[r])])) as Record<PxRole, string>
  return {
    th: thx,
    pal,
    ip: iconPal(pal),
    p: pxUnit(W, H, numParam(v, 'pxScale', 1)),
    idleAmp: numParam(v, 'idleAmp', 1),
    idlePeriod: numParam(v, 'idlePeriod', 2.4),
    morph: numParam(v, 'morph', 0.5),
    stagger: numParam(v, 'stagger', 0.06),
    labels: boolParam(v, 'labels', true),
    labelText,
    decor: numParam(v, 'decor', 1),
    // 横幅不能空着：没写标题就用第一章的名字
    title: strParam(v, 'title', '短视频内容策划参考卡') || parseSkChapters(strParam(v, 'chapters', ''), dur)[0]?.name || '本期内容',
    subtitle: strParam(v, 'subtitle', ''),
    chapters: parseSkChapters(strParam(v, 'chapters', ''), dur),
    player: boolParam(v, 'player', true),
    pixelate: numParam(v, 'pixelate', 0),
    faceFrac: numParam(v, 'faceFrac', 0.3),
    capSize: numParam(v, 'capSize', 1),
    capBand: numParam(v, 'capBand', 1),
    sub: boolParam(v, 'subs', true),
    matLine: boolParam(v, 'matLine', true),
    bodyFont: fontOf(strParam(v, 'font', fontIdOf(th.bodyFont)), th.bodyFont)
  }
}
/** 没有编排时：按外层参数拼一段 */
function outer(v: MotionValues): PxScene {
  const items = list(strParam(v, 'items', ''))
  return {
    t: 0,
    layout: strParam(v, 'layout', 'auto') === 'auto' ? undefined : strParam(v, 'layout', 'auto'),
    kw: list(strParam(v, 'kw', '选题|运营')).slice(0, 3),
    em: strParam(v, 'em', '内容策划'),
    list: list(strParam(v, 'list', '')).slice(0, 5),
    demo: strParam(v, 'demo', 'g01'),
    data: items.length ? { items } : {},
    pics: boolParam(v, 'showMats', false) ? [0, 1, 2] : [],
    picCap: strParam(v, 'picCap', '')
  }
}
const picsOf = (v: MotionValues, tools: Parameters<Eb3Painter>[5]): Array<PxPict | null> => {
  const out: Array<PxPict | null> = []
  for (let i = 1; i <= 24; i += 1) {
    const path = strParam(v, i === 1 ? 'img' : 'img' + i, '')
    if (!path && i > 4) break
    const pic = path ? pictOf(tools.image(path) ?? null) : null
    out.push(pic ? { img: pic.img, iw: pic.iw, ih: pic.ih } : null)
  }
  return out
}
/** 编排里写了要几格素材的段：按 __materialAt（每个素材位的起点秒）分素材位，没有就按先后 */
function assignPics(scenes: PxScene[], v: MotionValues, n: number): PxScene[] {
  const at = strParam(v, '__materialAt', '').split(',').map((x) => (x.trim() ? Number(x) : NaN))
  let ord = 0
  return scenes.map((s, i) => {
    const want = Math.min(3, Math.max(0, Math.round(s.mats ?? 0)))
    if (!want || s.pics?.length) return s
    const end = scenes[i + 1]?.t ?? Infinity
    let ids = at.map((a, k) => [a, k] as const).filter(([a]) => Number.isFinite(a) && a >= s.t - 0.6 && a < end).map(([, k]) => k).slice(0, want)
    if (!ids.length) ids = Array.from({ length: want }, (_, k) => Math.min(ord + k, Math.max(0, n - 1)))
    ord = Math.max(ord, ...ids) + 1
    return { ...s, pics: ids }
  })
}
function applyProgressMode(scenes: PxScene[], mode: string): PxScene[] {
  // auto 由 presentOf 判断（内容少时补）；always / never 写进每一段
  if (mode === 'auto') return scenes
  return scenes.map((s) => ({ ...s, progress: mode }) as PxScene)
}

const paint: Eb3Painter = (work, c, box, item, v, tools) => {
  const { W, H } = frameOf(work)
  const t = timeOf(item)
  const dur = Math.max(0.1, item.duration ?? 6)
  const style = styleOfId(item.id)
  const look = pxLookOf(v, style, W, H, dur)
  const pics = picsOf(v, tools)
  c.save()
  c.setTransform(1, 0, 0, 1, 0, 0)
  c.globalAlpha = 1
  c.globalCompositeOperation = 'source-over'
  c.filter = 'none'
  if (item.id === PX_PART_PREFIX + 'words' || item.id === PX_PART_PREFIX + 'demo') {
    paintPart(c, W, H, t, item.id, v, look, pics)
    c.restore()
    return
  }
  const whole = PX_WHOLE_IDS.includes(item.id)
  const mg = whole && boolParam(v, 'mg', false)
  const snap = mg ? null : tools.snapshot('er1-px', work)
  const content = snap ? hostContent(snap, 'er1-px') : null
  const focus = hostFocus(item.face, content ?? { x: 0, y: 0, w: W, h: H }, box)
  let scenes = whole ? parsePxBeats(strParam(v, 'beats', '')) : []
  if (!scenes.length) scenes = [outer(v)]
  scenes = assignPics(scenes, v, pics.length)
  const anim = strParam(v, 'anim', 'auto')
  const wk = strParam(v, 'wk', ''),
    we = strParam(v, 'we', ''),
    wl = strParam(v, 'wl', '')
  const alt = mg ? strParam(v, 'altDemo', 'g25') : ''
  scenes = applyProgressMode(
    scenes.map((s) => ({ ...s, anim: s.anim || (anim === 'auto' ? undefined : anim), wk: s.wk || wk || undefined, we: s.we || we || undefined, wl: s.wl || wl || undefined, alt: s.alt || alt || undefined })),
    strParam(v, 'progress', 'auto')
  )
  paintPxStyle(style, c, { W, H, t, dur, scenes, look, host: snap ? { snap, content, focus } : null, pics, sub: look.sub ? strParam(v, '__sub', '') : '', subT: numParam(v, '__subT', 1) })
  c.restore()
}

/** 单独的词排法 / 演示零件：像素背景 + 大卡 + 一块 */
function paintPart(c: CanvasRenderingContext2D, W: number, H: number, t: number, id: string, v: MotionValues, look: PxLook, pics: Array<PxPict | null>): void {
  const { p, pal, th } = look
  const card: Box = { x: W * 0.05, y: H * 0.08, w: W * 0.9, h: H * 0.86 }
  const cc: ChromeCtx = { g: c, W, H, p, pal, ip: look.ip, th, t, decor: look.decor, labels: look.labels, labelText: { ...look.labelText, K: strParam(v, 'label', '关键词'), E: strParam(v, 'label', '重点词'), L: strParam(v, 'label', '并列词'), G: strParam(v, 'label', 'MG演示动画') } }
  c.imageSmoothingEnabled = false
  drawScene(cc, card)
  drawCard(cc, card)
  const S = Math.min(W, H)
  const pb: Box = { x: card.x + S * 0.05, y: card.y + S * 0.08, w: card.w - S * 0.1, h: card.h - S * 0.12 }
  if (id === PX_PART_PREFIX + 'words') {
    const role = (strParam(v, 'role', 'K') as 'K' | 'E' | 'L') || 'K'
    const inner = drawPanel(cc, role, pb)
    const words = list(strParam(v, 'words', '')).length ? list(strParam(v, 'words', '')) : PX_WORD_SAMPLES[role]
    drawPxWords({ g: c, p, pal, ip: look.ip, font: look.bodyFont, t, notch: th.notch, icon: th.icons[role] }, strParam(v, 'look', 'w01'), words, { x: inner.x + p * 3, y: inner.y + p * 3, w: inner.w - p * 6, h: inner.h - p * 6 })
    return
  }
  const demo = strParam(v, 'demo', 'g01')
  const items = list(strParam(v, 'items', ''))
  const data: PxDemoData = { ...(items.length ? { items } : {}), ...(strParam(v, 'value', '') ? { value: strParam(v, 'value', '') } : {}), ...(strParam(v, 'da', '') ? { a: strParam(v, 'da', '') } : {}), ...(strParam(v, 'db', '') ? { b: strParam(v, 'db', '') } : {}), ...(strParam(v, 'dtitle', '') ? { title: strParam(v, 'dtitle', '') } : {}) }
  const inner = drawPanel(cc, 'G', pb)
  drawPxDemo({ g: c, p, pal, ip: look.ip, font: look.bodyFont, th, t, pics }, demo, { x: inner.x + p * 3, y: inner.y + p * 3, w: inner.w - p * 6, h: inner.h - p * 6 }, data)
}

export const PX_PAINTERS: Record<string, Eb3Painter> = Object.fromEntries(PX_EFFECTS.map((d) => [d.id, paint]))
export function paintPixelThumb(c: CanvasRenderingContext2D, id: string, w: number, h: number): boolean {
  if (!PX_EFFECT_IDS.has(id)) return false
  const style = styleOfId(id)
  const look = pxLookOf({}, style, w, h, 6)
  c.save()
  if (id === PX_PART_PREFIX + 'words' || id === PX_PART_PREFIX + 'demo') paintPart(c, w, h, 4, id, {}, look, [])
  else paintPxStyle(PX_WHOLE_IDS.includes(id) ? style : 11, c, { W: w, H: h, t: 4, dur: 6, look, host: null, pics: [], sub: '这里是**口播**的字幕示例', subT: 1, scenes: [outer({})] })
  c.restore()
  return true
}
void pxPanel
void PX_DEMO_SAMPLES
