/**
 * 三维动效 风格21「AI 剪辑大测评」的整片舞台效果 fx-eb7-arena（WebGL2，渲染在 fxEb7ArenaGl.ts）。
 *
 * 版式按 2026-12-06 用户给的「白色圆角内描边版」参考图（素材\技能完善\三维动效\风格21-AI剪辑大测评\分镜参考图\白色圆角内描边版\）：
 * 深色底上一张张白色圆角卡片（卡片里一圈细的深色内描边），每个分镜一张卡；所有卡片摆在同一块大画布上，
 * 镜头只在相邻两张卡之间平移（不跳过、不从别的分镜上空飞过），卡片里面只推近拉远。分镜表（隐藏参数 plan）由编排工具 编排工具 写：
 *
 *   open 开场：正面看的一圈成片卡片（下面 logo）像表针一样一格格转 → intro 模型介绍：点左边的 logo，右边弹出资料卡，下面排行截图
 *   → source 原片介绍（推近播前 30 秒原声）→ prompt 提示词打字、点发送
 *   → 每个模型一组 run 剪辑过程（剪辑软件、AI 客户端两路录屏 + 进度条 + 用时卡）、result 原片和成片对比（下面时间线录屏同步）
 *   → summary 小结表 → wall 同屏对比（从左到右，每条成片轮流放一段原声）→ ask 结尾问询 + 打分框（和 wall 同一张卡）
 *
 * 录屏、原片、成片都是时间线上的片段，按 plan 里写的素材位（m1… 隐藏的图片参数，值是 kb-material:片段id）收进来画；
 * logo 和排行截图是看得见的图片参数（logo1…、shot1…），文案都是文本参数（模型资料按行写在 models 里）。
 * 没有 plan 时（从效果窗口直接拖进来）按效果条时长排一版 3 个示例模型的演示，参数照样都能看出变化。
 */
import { boolParam, numParam as wnum, strParam as wstr, type MotionParamDef, type MotionValues } from './motionParams'
import type { Eb3EffectDef, Eb3Painter } from './fxEb3'
import { B, C, I, R, Sel, T, frameOf, sec, timeOf, type Ctx } from './fxWgKit'
import { ArenaCapture, markArenaQuad, mixArenaFrames, registerArenaText, type ArenaTracker } from './arenaObjects'
import { disposeArenaGl, renderArena, arenaLiveSize, type ArenaBg, type ArenaQuad, type Rgba } from './fxEb7ArenaGl'
import { drawPaperRoute, PAPER_PARAMS } from './fxEb7ArenaPaper'
import { fadeFrom, installArenaKit } from './fxEb7ArenaVarKit'
import { TOOLS_PARAMS, drawTools, toolsLogoPos } from './fxEb7ArenaTools'
import { INTRO_VARIANTS, OPEN_VARIANTS, SOURCE_VARIANTS, TOOLS_VARIANTS, V1_PARAMS, V1_USES } from './fxEb7ArenaV1'
import { PROMPT_VARIANTS, RESULT_VARIANTS, RUN_VARIANTS, V2_PARAMS, V2_USES } from './fxEb7ArenaV2'
import { ASK_VARIANTS, SUMMARY_VARIANTS, V3_PARAMS, V3_USES, WALL_VARIANTS } from './fxEb7ArenaV3'

export const ARENA_ID = 'fx-eb7-arena'

/** 素材位（隐藏）：plan 里按名字引用 */
/** 8 个模型时要约 10 × 8 + 6 路：开场、原片、录屏、对比、同屏、轮流原声、主播口播分段 */
export const ARENA_SLOT_COUNT = 96
export const ARENA_SLOTS: string[] = Array.from({ length: ARENA_SLOT_COUNT }, (_, i) => `m${i + 1}`)
export const ARENA_MAX_MODELS = 8

export const ARENA_BACKGROUNDS: Array<[string, string]> = [
  ['black', '纯色（默认深灰）'],
  ['dots', '点阵网格'],
  ['lines', '细线网格'],
  ['floor', '透视地面网格'],
  ['gradient', '暗色柔和渐变'],
  ['stars', '三层星点视差'],
  ['bokeh', '景深光斑'],
  ['beam', '顶部体积光 + 薄雾'],
  ['flow', '噪声流线'],
  ['hex', '暗色六边形网格'],
  ['grain', '胶片颗粒暗底'],
  ['canvas', '坐标画布（点格 + 坐标尺）']
]
const BG_MODE: Record<string, number> = Object.fromEntries(ARENA_BACKGROUNDS.map(([id], i) => [id, i]))
/** 用得上「图案密度」的背景 */
const BG_DENSE = ['dots', 'lines', 'floor', 'gradient', 'stars', 'bokeh', 'flow', 'hex', 'canvas']
/** 会自己动的背景 */
const BG_MOVING = ['floor', 'gradient', 'stars', 'bokeh', 'beam', 'flow', 'grain']
/** 跟着镜头走、有视差的背景 */
const BG_PARALLAX = ['dots', 'lines', 'floor', 'gradient', 'stars', 'bokeh', 'beam', 'flow', 'hex', 'canvas']

const DEMO_MODELS = [
  'DeepSeek|DeepSeek V4 Pro|未公开|2 元|8 元|128K|第 9 名|8 分 40 秒|52|免费|免费|1',
  '豆包|豆包 2.1 Pro|未公开|0.8 元|8 元|256K|第 12 名|6 分 12 秒|38|免费|免费|0',
  '通义千问|Qwen 4 Max|未公开|2.4 元|9.6 元|256K|第 7 名|5 分 03 秒|31|免费|免费|0'
].join('\n')

const when = (key: string, is: string[]): Pick<MotionParamDef, 'when'> => ({ when: [{ key, is }] })
const notBlack = { when: [{ key: 'bg', not: ['black'] }] }
const hidden = (def: MotionParamDef): MotionParamDef => ({ ...def, hidden: true })

const variantSel = (key: string, label: string, def: string, defLabel: string, table: Record<string, { label: string }>): MotionParamDef =>
  Sel(key, label, 'look', def, [[def, defLabel], ...Object.entries(table).map(([id, x]): [string, string] => [id, x.label])])

const PARAMS: MotionParamDef[] = [
  Sel('reviewStyle', '测评剪辑风格', 'look', 'cards', [['cards', '白色圆角卡片'], ['paperRoute', '豆包纸上漫游']]),
  ...PAPER_PARAMS,
  // 背景（卡片外面那一圈）
  Sel('bg', '背景（卡片外面那一圈）', 'look', 'black', ARENA_BACKGROUNDS),
  C('bgColor', '背景底色', '#15171C'),
  { ...C('bgLine', '背景图案颜色', '#ffffff'), ...notBlack },
  { ...R('bgOpacity', '背景图案浓度', 'look', 0, 1, 0.01, 0.18), ...notBlack },
  { ...R('bgDensity', '背景图案密度', 'look', 0.3, 3, 0.01, 1), ...when('bg', BG_DENSE) },
  { ...R('bgSpeed', '背景流动速度', 'anim', 0, 3, 0.01, 1), ...when('bg', BG_MOVING) },
  { ...R('bgParallax', '背景视差（随镜头移动的比例）', 'anim', 0, 2, 0.01, 1), ...when('bg', BG_PARALLAX) },
  // 卡片
  C('cardColor', '卡片底色', '#FFFFFF'),
  C('cardEdge', '卡片内描边颜色', '#1E2026'),
  R('cardEdgeW', '卡片内描边粗细（px，0 = 不描边）', 'look', 0, 8, 0.5, 2.5, 'px'),
  { ...R('cardInset', '内描边离卡片边（px）', 'look', 4, 60, 1, 20, 'px'), when: [{ key: 'cardEdgeW', not: [0] }] },
  R('cardRadius', '卡片圆角（px）', 'look', 0, 120, 1, 58, 'px'),
  R('cardMargin', '卡片离画面边（占短边）', 'transform', 0, 0.12, 0.002, 0.05),
  // 颜色和质感
  C('accent', '主强调色（标题、标签、进度条、高亮）', '#1554F5'),
  C('accent2', '副强调色（AI 客户端标签、成片标签）', '#FF6A13'),
  C('ink', '主字颜色', '#111318'),
  C('muted', '次字颜色', '#6B7080'),
  C('line', '分隔线 / 边框颜色', '#D5D8DF'),
  C('soft', '浅灰底（排行框、表头、用时卡）', '#F0F1F4'),
  C('hlColor', '高亮行 / 选中底色', '#DFE8FF'),
  R('glassBlur', '资料卡背景虚化（px）', 'look', 0, 80, 1, 24, 'px'),
  R('glassWhite', '资料卡磨砂白浓度', 'look', 0, 1, 0.01, 0.62),
  R('panelRadius', '画面窗圆角（px）', 'look', 0, 60, 1, 24, 'px'),
  R('shadow', '投影浓度', 'look', 0, 1, 0.01, 0.35),
  R('logoSize', 'logo 大小倍数', 'transform', 0.5, 1.8, 0.01, 1),
  R('textScale', '文字大小倍数', 'transform', 0.6, 1.6, 0.01, 1),
  // 镜头
  sec(R('transSec', '相邻分镜移镜用时', 'anim', 0.3, 2.5, 0.01, 0.9)),
  R('pullBack', '移镜时中途拉远', 'anim', 0, 0.4, 0.01, 0.08),
  R('motionBlur', '移镜运动模糊', 'anim', 0, 1, 0.01, 0.6),
  R('pushIn', '原片播放时推近', 'anim', 0, 0.6, 0.01, 0.22),
  // 每个分镜的呈现方式（第 1 种是默认编排，其余在 fxEb7ArenaV1/V2/V3.ts）
  variantSel('vOpen', '分镜 1 开场 · 呈现方式', 'ring', '时钟环（默认）', OPEN_VARIANTS),
  variantSel('vTools', '工具介绍 · 呈现方式', 'cards', '工具白卡 + 连接线（默认）', TOOLS_VARIANTS),
  variantSel('vIntro', '分镜 2 模型介绍 · 呈现方式', 'list', 'logo 竖列 + 点名弹资料卡（默认）', INTRO_VARIANTS),
  variantSel('vSource', '分镜 3 原片介绍 · 呈现方式', 'stack', '原片 + 资料栏，推近播放（默认）', SOURCE_VARIANTS),
  variantSel('vPrompt', '分镜 4 提示词 · 呈现方式', 'column', 'logo 一列 + 输入框打字（默认）', PROMPT_VARIANTS),
  variantSel('vRun', '分镜 5 剪辑过程 · 呈现方式', 'stack', '两路录屏 + 进度条 + 用时卡（默认）', RUN_VARIANTS),
  variantSel('vResult', '分镜 6 原片和成片对比 · 呈现方式', 'split', '原片 + 成片 + 时间线回放（默认）', RESULT_VARIANTS),
  variantSel('vSummary', '分镜 9 小结 · 呈现方式', 'table', '小结表（默认）', SUMMARY_VARIANTS),
  variantSel('vWall', '分镜 10 同屏对比 · 呈现方式', 'row', '一排成片轮流放原声（默认）', WALL_VARIANTS),
  variantSel('vAsk', '分镜 11 结尾问询 · 呈现方式', 'stars', '大字问题 + 打分框（默认）', ASK_VARIANTS),
  ...V1_PARAMS,
  ...V2_PARAMS,
  ...V3_PARAMS,
  // 开场环
  R('ringSize', '开场 · 环上卡片大小倍数', 'transform', 0.6, 1.4, 0.01, 1),
  R('ringBlur', '开场 · 侧面卡片模糊', 'look', 0, 1, 0.01, 0.55),
  R('ringFront', '开场 · 正前方那一张清楚多少', 'look', 0, 1, 0.01, 0.6),
  sec(R('ringStep', '开场 · 每一步转动用时', 'anim', 0.15, 1.5, 0.01, 0.45)),
  sec(R('ringHold', '开场 · 每一步停顿', 'anim', 0, 3, 0.01, 0.9)),
  R('ringOvershoot', '开场 · 转过头回弹', 'anim', 0, 0.6, 0.01, 0.18),
  R('ringTilt', '开场 · 俯视角度（0 = 正面平视）', 'look', 0, 30, 0.5, 0, '°'),
  R('ringSpread', '开场 · 两边卡片侧转角度', 'look', 10, 60, 1, 30, '°'),
  R('ringSide', '开场 · 两边卡片大小（相对正前方）', 'transform', 0.5, 1, 0.01, 0.82),
  Sel('ringDir', '开场 · 转动方向', 'anim', 'cw', [
    ['cw', '顺时针'],
    ['ccw', '逆时针']
  ]),
  B('cursor', '画鼠标光标（点 logo、点发送）', 'look', true),
  // 同屏对比、打分
  R('wallDim', '同屏对比 · 没轮到放原声的压暗', 'look', 0, 0.9, 0.01, 0.45),
  R('stars', '结尾打分框 · 每条几颗星', 'look', 3, 10, 1, 5),
  C('starColor', '结尾打分框 · 星星亮起的颜色', '#FFB020'),
  // 主播小窗
  R('hostSize', '主播小窗大小（占短边）', 'transform', 0.12, 0.45, 0.005, 0.22),
  Sel('hostCorner', '主播小窗位置', 'transform', 'bl', [
    ['bl', '左下角（默认）'],
    ['br', '右下角'],
    ['tl', '左上角'],
    ['tr', '右上角']
  ]),
  // 文案
  T('title', '片名（开头的英文词用主强调色斜体）', 'AI 剪辑大测评'),
  T('subtitle', '片名下面的小字（空着不显示）', ''),
  // 工具介绍（开场后面那一格）
  ...TOOLS_PARAMS,
  T('models', '参赛模型（一行一个：厂商|模型|参数量|输入价|输出价|上下文|排行|用时|调用次数|token|费用|被追问次数）', DEMO_MODELS),
  T('board', '排行榜名称', 'Arena 文本排行榜'),
  T('source', '资料来源说明（排行框下面的小字，空着不显示）', '数据来源：各家官方价格页 · 价格按每百万 tokens'),
  T('topic', '原片信息（主题|时长|比例）', '口播 · 招聘短片|1 分 12 秒|9:16 竖屏'),
  T('sourceTitle', '原片介绍 · 标题', '原始视频'),
  T('promptTitle', '提示词 · 标题', '剪辑提示词'),
  T('prompt', '提示词', '用剪辑高手9527 把素材库里这段口播剪成一条 60 秒内的竖屏短视频：去掉口误和停顿，加中文字幕，导出成片。中途要选的按你推荐的做，不用问我。'),
  T('editorLabel', '剪辑过程 · 剪辑软件标签', '剪辑高手 9527'),
  T('clientLabel', '剪辑过程 · AI 客户端标签', '豆包电脑版'),
  T('origLabel', '原片标签', '原片'),
  T('resLabel', '成片标签', '成片'),
  T('sumTitle', '小结 · 标题', '测评小结'),
  T('wallTitle', '同屏对比 · 标题（空着不显示）', ''),
  T('question', '结尾问题', '你觉得哪版剪得更好？'),
  // 图片（logo、排行截图）：看得见的图片参数，不从时间线收素材
  ...Array.from({ length: ARENA_MAX_MODELS }, (_, i): MotionParamDef => ({ ...I(`logo${i + 1}`, `第 ${i + 1} 个模型的厂商 logo`), material: false })),
  ...Array.from({ length: ARENA_MAX_MODELS }, (_, i): MotionParamDef => ({ ...I(`shot${i + 1}`, `第 ${i + 1} 个模型的排行榜截图`), material: false })),
  // 隐藏：分镜表、素材位
  hidden(T('plan', '分镜表（编排工具写）', '')),
  ...ARENA_SLOTS.map((key) => hidden({ ...I(key, `素材位 ${key}`), material: true }))
]

// 只有某几种呈现方式才用的参数：挂「选了这几种才显示」（默认编排用的那些，默认 id 写在列表里）
{
  const uses: Record<string, [string, string[]]> = { ...V1_USES, ...V2_USES, ...V3_USES }
  for (const p of PARAMS) {
    const paperShared = /^(reviewStyle|ink|shadow|logoSize|textScale|transSec|pullBack|motionBlur|pushIn|wallDim|hostSize|hostCorner|title|tools|toolIcon\d+|models|topic|sourceTitle|promptTitle|prompt|editorLabel|clientLabel|origLabel|resLabel|sumTitle|wallTitle|question|shot\d+|plan|m\d+)$/
    if (!p.hidden && !PAPER_PARAMS.includes(p) && !paperShared.test(p.key)) p.when = [...(p.when ?? []), { key: 'reviewStyle', is: ['cards'] }]
    const u = uses[p.key]
    if (u) p.when = [...(p.when ?? []), { key: u[0], is: u[1] }]
  }
}

export const EB7A_EFFECT_ASSETS: Eb3EffectDef[] = [
  {
    id: ARENA_ID,
    name: '三维动效·AI 剪辑大测评（白色圆角卡片 / 豆包纸上漫游）',
    category: 'eb3',
    durationFrames: 30 * 60,
    params: PARAMS
  }
]
export const EB7A_IDS: ReadonlySet<string> = new Set([ARENA_ID])

// ── 数据 ──────────────────────────────────────────────────────────────

export type ArenaModel = {
  provider: string
  model: string
  params: string
  priceIn: string
  priceOut: string
  ctx: string
  rank: string
  time: string
  calls: string
  tokens: string
  cost: string
  asks: string
}

export function parseArenaModels(raw: string): ArenaModel[] {
  return raw
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .slice(0, ARENA_MAX_MODELS)
    .map((line) => {
      const f = line.split('|').map((s) => s.trim())
      return {
        provider: f[0] || '厂商',
        model: f[1] || f[0] || '模型',
        params: f[2] || '未公开',
        priceIn: f[3] || '—',
        priceOut: f[4] || '—',
        ctx: f[5] || '—',
        rank: f[6] || '未收录',
        time: f[7] || '—',
        calls: f[8] || '—',
        tokens: f[9] || '—',
        cost: f[10] || '免费',
        asks: f[11] || '0'
      }
    })
}

export type ArenaCue = { i: number; p: number; m: number; c: number; x: number }
/** 同屏对比里轮到第 i 条放原声的那一段：slot 是这一段带声音的那个片段（画面也从它取，和声音对得上） */
export type ArenaTurn = { i: number; t0: number; t1: number; slot: string }
export type ArenaScene =
  | { k: 'open'; t0: number; t1: number; faces: string[]; src?: string }
  /** 工具介绍（开场后面）：cues.a / b 第一、二张卡出来，cues.link 连接线画出来 */
  | { k: 'tools'; t0: number; t1: number; cues?: { a?: number; b?: number; link?: number } }
  | { k: 'intro'; t0: number; t1: number; cues: ArenaCue[]; bg?: string }
  | { k: 'source'; t0: number; t1: number; video: string; poster?: string; play: [number, number]; aspect?: number }
  | { k: 'prompt'; t0: number; t1: number; type: [number, number]; send: number; bg?: string }
  | { k: 'run'; i: number; t0: number; t1: number; a: string; b: string; bar: [number, number] }
  | { k: 'result'; i: number; t0: number; t1: number; orig: string; res: string; tl: string; portrait?: boolean }
  | { k: 'summary'; t0: number; t1: number; hl: Array<{ i: number; t: number }>; fade?: number; push?: number; res?: string[] }
  | { k: 'wall'; t0: number; t1: number; res: string[]; turns?: ArenaTurn[] }
  | { k: 'ask'; t0: number; t1: number; res: string[] }
/** hosts：主播口播按原声段切成几段，每段一个素材位和它在效果条里的起止；hostHide：主播小窗收起的时段（原声段） */
/** ar：每个素材位的画面宽高比（编排工具按素材写），画面窗按它定大小，不裁画面 */
export type ArenaPlan = { v: 1; scenes: ArenaScene[]; speech?: Array<{ start: number; end: number; beats: number[] }>; hosts?: Array<{ slot: string; t0: number; t1: number }>; hostHide?: Array<[number, number]>; ar?: Record<string, number> }

export function parseArenaPlan(raw: string): ArenaPlan | null {
  if (!raw.trim()) return null
  try {
    const p = JSON.parse(raw) as ArenaPlan
    return Array.isArray(p?.scenes) && p.scenes.length ? p : null
  } catch {
    return null
  }
}

/** 没有分镜表时的演示：按时长摊开 n 个示例模型的完整一遍 */
export function demoArenaPlan(dur: number, n: number): ArenaPlan {
  const D = Math.max(12, dur)
  const w = [8, 7, 18, 9, 8, ...Array.from({ length: n }, () => [5, 7]).flat(), 9, 9, 5]
  const sum = w.reduce((a, b) => a + b, 0)
  let t = 0
  const span = (k: number): [number, number] => {
    const a = t
    t += (w[k] / sum) * D
    return [a, t]
  }
  const scenes: ArenaScene[] = []
  /*
   * 演示也按编排工具的素材位约定引用 m1…（m1 原片、m2 / m3 两路录屏、m4… 每个模型的成片、m4+n 时间线录屏）：
   * 素材位没绑东西时照样是浅灰占位，绑了（用户手动拖、体检填测试画面）就能看到画面和「侧面卡片模糊」这类参数的效果。
   */
  const res = Array.from({ length: n }, (_, i) => `m${4 + i}`)
  const tl = `m${4 + n}`
  const [o0, o1] = span(0)
  scenes.push({ k: 'open', t0: o0, t1: o1, faces: res, src: 'm1' })
  const [w0, w1] = span(1)
  scenes.push({ k: 'tools', t0: w0, t1: w1, cues: { a: w0 + (w1 - w0) * 0.12, b: w0 + (w1 - w0) * 0.4, link: w0 + (w1 - w0) * 0.6 } })
  const [i0, i1] = span(2)
  const per = (i1 - i0 - 1) / n
  scenes.push({ k: 'intro', t0: i0, t1: i1, bg: 'm1', cues: Array.from({ length: n }, (_, i) => { const a = i0 + 1 + per * i; return { i, p: a + per * 0.08, m: a + per * 0.25, c: a + per * 0.4, x: a + per * 0.95 } }) })
  const [s0, s1] = span(3)
  scenes.push({ k: 'source', t0: s0, t1: s1, video: 'm1', play: [s0 + (s1 - s0) * 0.45, s1] })
  const [p0, p1] = span(4)
  scenes.push({ k: 'prompt', t0: p0, t1: p1, bg: 'm1', type: [p0 + (p1 - p0) * 0.25, p0 + (p1 - p0) * 0.75], send: p0 + (p1 - p0) * 0.82 })
  for (let i = 0; i < n; i += 1) {
    const [r0, r1] = span(5 + i * 2)
    scenes.push({ k: 'run', i, t0: r0, t1: r1, a: 'm2', b: 'm3', bar: [r0 + (r1 - r0) * 0.25, r0 + (r1 - r0) * 0.6] })
    const [q0, q1] = span(6 + i * 2)
    scenes.push({ k: 'result', i, t0: q0, t1: q1, orig: 'm1', res: res[i], tl })
  }
  const base = 5 + n * 2
  const [m0, m1] = span(base)
  scenes.push({ k: 'summary', t0: m0, t1: m1, hl: Array.from({ length: n }, (_, i) => ({ i, t: m0 + (m1 - m0) * (0.35 + 0.12 * i) })) })
  const [wl0, wl1] = span(base + 1)
  const turn = (wl1 - wl0 - 0.6) / n
  scenes.push({ k: 'wall', t0: wl0, t1: wl1, res, turns: res.map((slot, i) => ({ i, t0: wl0 + 0.6 + turn * i, t1: wl0 + 0.6 + turn * (i + 1), slot })) })
  const [a0, a1] = span(base + 2)
  scenes.push({ k: 'ask', t0: a0, t1: a1, res })
  return { v: 1, scenes }
}

// ── 小工具 ────────────────────────────────────────────────────────────

const clamp = (v: number, a: number, b: number): number => Math.min(b, Math.max(a, v))
const c01 = (v: number): number => clamp(v, 0, 1)
const lerp = (a: number, b: number, k: number): number => a + (b - a) * k
const seg = (t: number, a: number, b: number): number => c01((t - a) / Math.max(1e-6, b - a))
const easeInOut = (x: number): number => {
  const t = c01(x)
  return t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2
}
const easeOut = (x: number): number => 1 - (1 - c01(x)) ** 3
const backOut = (x: number, s = 1.7): number => {
  const t = c01(x) - 1
  return 1 + (s + 1) * t * t * t + s * t * t
}
/** 一下凸起再回落（0 → 1 → 0） */
const bump = (x: number): number => Math.sin(Math.PI * c01(x))

function hexRgb(hex: string): [number, number, number] {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim())
  if (!m) return [1, 1, 1]
  const n = parseInt(m[1], 16)
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]
}
const rgba = (hex: string, a = 1): Rgba => [...hexRgb(hex), a]

const SANS = '"Noto Sans SC","Source Han Sans SC","Microsoft YaHei",sans-serif'

export type TextOpts = { size: number; weight?: number; color: string; font?: string; maxW?: number; lines?: number; align?: 'left' | 'center' | 'right'; lineH?: number; italic?: boolean }
type TextTex = { canvas: HTMLCanvasElement; w: number; h: number; key: string }

const textCache = new Map<string, TextTex>()
const TEXT_SCALE = 2

/** 按宽度断行（中文逐字、英文按词），最多 lines 行，超出的最后一行加省略号 */
function wrap(ctx: CanvasRenderingContext2D, text: string, maxW: number, lines: number): string[] {
  const out: string[] = []
  for (const para of text.split('\n')) {
    const units = para.match(/[A-Za-z0-9_.%+\-/:]+\s*|\s+|./gu) ?? []
    let line = ''
    for (const u of units) {
      const next = line + u
      if (line && ctx.measureText(next.trimEnd()).width > maxW) {
        out.push(line.trimEnd())
        line = u.trimStart()
      } else line = next
    }
    out.push(line.trimEnd())
  }
  if (out.length > lines) {
    const kept = out.slice(0, lines)
    let last = kept[lines - 1]
    while (last && ctx.measureText(`${last}…`).width > maxW) last = last.slice(0, -1)
    kept[lines - 1] = `${last}…`
    return kept
  }
  return out
}

const fontOf = (o: TextOpts, size: number): string => `${o.italic ? 'italic ' : ''}${o.weight ?? 500} ${size}px ${o.font ?? SANS}`

/** 文字排成一张贴图（Canvas2D 只用在这里），按键缓存；w / h 是世界里的大小 */
function textTex(text: string, o: TextOpts): TextTex {
  const maxW = o.maxW ?? 100000
  const lines = o.lines ?? 1
  const lineH = o.lineH ?? 1.32
  const key = `t|${text}|${fontOf(o, Math.round(o.size * 10))}|${o.color}|${Math.round(maxW)}|${lines}|${o.align ?? 'left'}|${lineH}`
  const hit = textCache.get(key)
  if (hit) return hit
  const k = TEXT_SCALE
  const probe = document.createElement('canvas').getContext('2d', { willReadFrequently: true }) as CanvasRenderingContext2D
  probe.font = fontOf(o, o.size * k)
  const rows = wrap(probe, text, maxW * k, lines)
  const widest = Math.max(1, ...rows.map((r) => probe.measureText(r).width))
  const cw = Math.ceil(Math.min(widest, maxW * k) + o.size * k * (o.italic ? 0.35 : 0.2))
  const ch = Math.ceil(rows.length * o.size * k * lineH + o.size * k * 0.2)
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(2, cw)
  canvas.height = Math.max(2, ch)
  const c = canvas.getContext('2d', { willReadFrequently: true }) as CanvasRenderingContext2D
  c.font = probe.font
  c.fillStyle = o.color
  c.textBaseline = 'middle'
  c.textAlign = o.align ?? 'left'
  const ax = o.align === 'center' ? cw / 2 : o.align === 'right' ? cw - o.size * k * 0.1 : o.size * k * 0.1
  rows.forEach((r, i) => c.fillText(r, ax, o.size * k * (0.1 + lineH * (i + 0.5))))
  const made: TextTex = { canvas, w: cw / k, h: ch / k, key }
  if (textCache.size > 500) textCache.clear()
  registerArenaText(made,text,o.color,edit=>textTex(edit.text??text,{...o,color:edit.tint??o.color,size:o.size*(edit.fontSize??1)}))
  textCache.set(key, made)
  return made
}

/** 断好行的一段字：只留最后 maxLines 行（打字打到框底时往上滚） */
function typedRows(textAll: string, o: TextOpts, maxW: number, maxLines: number): string {
  const probe = document.createElement('canvas').getContext('2d', { willReadFrequently: true }) as CanvasRenderingContext2D
  probe.font = fontOf(o, o.size)
  const rows = wrap(probe, textAll, maxW, 999)
  return rows.slice(Math.max(0, rows.length - maxLines)).join('\n')
}

// ── 画布格子和镜头 ─────────────────────────────────────────────────────

export type Cell = { x: number; y: number }
export type Look = {
  W: number
  H: number
  S: number
  land: boolean
  ink: string
  muted: string
  accent: string
  accent2: string
  line: string
  soft: string
  hl: string
  cardColor: string
  cardEdge: string
  cardEdgeW: number
  cardInset: number
  cardR: number
  cardMargin: number
  panelR: number
  shadow: number
  glassWhite: number
  logoK: number
  ts: number
  cursor: boolean
}

/** 上一格到这一格往哪走：右 / 下 / 不动（结尾问询和同屏对比同一格） */
function stepDir(k: ArenaScene['k']): 'r' | 'd' | 'n' {
  if (k === 'ask') return 'n'
  if (k === 'tools' || k === 'intro' || k === 'prompt' || k === 'result' || k === 'summary') return 'r'
  return 'd'
}

/** 每个分镜格子的中心（世界坐标，y 向上）。x、y 只增不减，所以相邻两格之间的直线不会经过第三格 */
function cellsOf(plan: ArenaPlan, W: number, H: number): Cell[] {
  const gap = Math.max(W, H) * 0.06
  const cells: Cell[] = []
  let x = 0
  let y = 0
  plan.scenes.forEach((s, i) => {
    if (i > 0) {
      const d = stepDir(s.k)
      if (d === 'r') x += W + gap
      else if (d === 'd') y -= H + gap
    }
    cells.push({ x, y })
  })
  return cells
}

/** 现在在第几个分镜（最后一个之后停在最后一个） */
function sceneIndex(plan: ArenaPlan, t: number): number {
  let k = 0
  for (let i = 0; i < plan.scenes.length; i += 1) if (t >= plan.scenes[i].t0) k = i
  return k
}

export type CamState = { x: number; y: number; zoom: number; tilt: number; moving: number }

function cameraAt(plan: ArenaPlan, cells: Cell[], t: number, v: MotionValues, look: Look): CamState {
  const k = sceneIndex(plan, t)
  const s = plan.scenes[k]
  const trans = clamp(wnum(v, 'transSec', 0.9), 0.3, 2.5)
  const pull = clamp(wnum(v, 'pullBack', 0.08), 0, 0.4)
  let x = cells[k].x
  let y = cells[k].y
  let zoom = 1
  let moving = 0
  if (k > 0 && t < s.t0 + trans && stepDir(s.k) !== 'n') {
    const p = easeInOut((t - s.t0) / trans)
    x = lerp(cells[k - 1].x, cells[k].x, p)
    y = lerp(cells[k - 1].y, cells[k].y, p)
    zoom = 1 / (1 + pull * bump(p))
    moving = 1
  }
  // 原片播放：推近到原片窗口（推近只在这一张卡里）
  const vr = s.k === 'source' ? variantOf(v, 'source') : ''
  const focus = s.k === 'source' ? (vr === 'stack' ? sourceGeom(look, sourceAspect(s)) : SOURCE_VARIANTS[vr]?.focus?.(look, sourceAspect(s))) : null
  if (s.k === 'source' && focus) {
    const g0 = focus
    // 横屏的原片播放时自己滑到正中（drawSource），镜头不用再往它那边移
    const g = look.land && vr === 'stack' ? { ...g0, u: 0.5, v: 0.5 } : g0
    const push = clamp(wnum(v, 'pushIn', 0.22), 0, 0.6)
    const k2 = sourcePush(t, s)
    zoom *= 1 + push * k2
    // 推近时往原片窗口那边移，但不移出卡片：画面四边不露出卡片外的深色底和圆角（横屏原片在左边时会露出一角）
    const r = cardRect(look, cells[k])
    // 连内描边（和它的圆角）也留在画面外：画面边上不出现半截描边线
    const inset = (look.cardEdgeW > 0 ? look.cardInset + look.cardEdgeW : 0) + look.cardR * 0.3
    const maxX = Math.max(0, r.w / 2 - inset - look.W / (2 * zoom))
    const maxY = Math.max(0, r.h / 2 - inset - look.H / (2 * zoom))
    x += clamp((g.u - 0.5) * look.W * k2, -maxX, maxX)
    y -= clamp((g.v - 0.5) * look.H * k2, -maxY, maxY)
  }
  return { x, y, zoom, tilt: 0, moving }
}

/** 原片播放时推近的进度（0 → 1 → 0）：开播前 0.2 秒起推，放完前 0.6 秒退回 */
function sourcePush(t: number, s: Extract<ArenaScene, { k: 'source' }>): number {
  return easeInOut(seg(t, s.play[0] - 0.2, s.play[0] + 0.7)) * (1 - easeInOut(seg(t, s.play[1] - 0.6, s.play[1])))
}

/** 世界坐标：格子中心 + 画面比例坐标（u 0 左 – 1 右，v 0 上 – 1 下） */
const at = (c: Cell, look: Look, u: number, vv: number): [number, number] => [c.x + (u - 0.5) * look.W, c.y - (vv - 0.5) * look.H]

export type Box = { x: number; y: number; w: number; h: number }
/** 画面比例坐标的一块（u0, v0 左上 – u1, v1 右下）→ 世界里的中心和大小 */
function box(c: Cell, look: Look, u0: number, v0: number, u1: number, v1: number): Box {
  const [x0, y0] = at(c, look, u0, v0)
  const [x1, y1] = at(c, look, u1, v1)
  return { x: (x0 + x1) / 2, y: (y0 + y1) / 2, w: x1 - x0, h: y0 - y1 }
}

/** 原片窗口（画面比例坐标的中心和大小，镜头推近也用它）。竖的原片按高定、横的按宽定 */
function sourceGeom(look: Look, aspect: number): { u: number; v: number; w: number; h: number } {
  // 窗口按原片比例（不裁画面）：在给定的最大宽高里放下
  const tall = aspect < 0.9
  const fit = (u: number, v: number, maxW: number, maxH: number): { u: number; v: number; w: number; h: number } => {
    const [w, h] = fitBox(maxW, maxH, aspect)
    return { u, v, w, h }
  }
  if (look.land) {
    // 上面让出标题的位置（标题不压卡片的内描边）
    if (tall) return fit(0.36, 0.54, look.W * 0.4, look.H * 0.6)
    return fit(0.36, 0.5, look.W * 0.5, look.H * 0.66)
  }
  if (tall) return fit(0.5, 0.4575, look.W * 0.82, look.H * 0.573)
  return fit(0.5, 0.45, look.W * 0.82, look.H * 0.56)
}

/** 原片宽高比：编排工具写了就用它，不然看素材位画出来的大小 */
function sourceAspect(s: Extract<ArenaScene, { k: 'source' }>): number {
  return s.aspect && s.aspect > 0.1 && s.aspect < 10 ? s.aspect : aspectOf(s.video, aspectOf(s.poster ?? '', 9 / 16))
}

// ── 往清单里加东西 ─────────────────────────────────────────────────────

export type ImageFn = (path: string) => CanvasImageSource | null
export type Build = { tracker?: ArenaTracker; q: ArenaQuad[]; look: Look; v: MotionValues; models: ArenaModel[]; image: ImageFn; t: number; plan: ArenaPlan; cells: Cell[] }
export type PanelOpts = Partial<Pick<ArenaQuad, 'z' | 'rx' | 'ry' | 'rz' | 'fit' | 'focusY' | 'radius' | 'border' | 'borderColor' | 'opacity' | 'blur' | 'dim' | 'order' | 'fill'>>

function push(b: Build, q: ArenaQuad): void {
  markArenaQuad(b,q)
  if ((q.opacity ?? 1) <= 0.003 || q.w < 0.5 || q.h < 0.5) return
  b.q.push(q)
}

function shadowOf(b: Build, x: number, y: number, w: number, h: number, o: PanelOpts, k = 1): void {
  const a = b.look.shadow * (o.opacity ?? 1) * k
  if (a <= 0.01) return
  push(b, { kind: 'shadow', x, y: y - b.look.S * 0.01, z: (o.z ?? 0) - 0.5, w, h, rx: o.rx, ry: o.ry, rz: o.rz, radius: o.radius ?? b.look.panelR, soft: b.look.S * 0.035, opacity: a * 0.7, order: (o.order ?? 0) - 0.01 })
}

/** 一块画面窗：素材位（实时画面）；这一帧没有画面时画一块浅灰占位 */
function media(b: Build, slot: string, bx: Box, o: PanelOpts = {}, shadow = 1): void {
  const token = slot ? wstr(b.v, slot, '') : ''
  const src = token ? b.image(token) : null
  shadowOf(b, bx.x, bx.y, bx.w, bx.h, o, shadow)
  push(b, { kind: 'panel', x: bx.x, y: bx.y, w: bx.w, h: bx.h, fill: rgba(b.look.soft), radius: b.look.panelR, fit: 'cover', ...o, src, key: slot ? `live:${slot}` : undefined, live: Boolean(slot) })
}

/** 某一路画面的宽高比（拿到过画面才知道），没有就用 fb */
function aspectOf(slot: string, fb: number): number {
  const s = slot ? arenaLiveSize(`live:${slot}`) : null
  return s ? s[0] / Math.max(1, s[1]) : fb
}

/** 在 w × h 的框里按比例放一块（contain），返回实际宽高 */
function fitBox(w: number, h: number, aspect: number): [number, number] {
  return w / h > aspect ? [h * aspect, h] : [w, w / aspect]
}

/** 素材位的宽高比：分镜表里写了（编排工具按素材写）就用它，不然看画出来的大小，都没有用 fb */
function arOf(b: Build, slot: string, fb: number): number {
  const a = slot ? b.plan.ar?.[slot] : undefined
  return a && a > 0.05 && a < 20 ? a : aspectOf(slot, fb)
}

/** 在 bx 里按比例放一块（不裁画面）：ax / ay 是多出来的空往哪边靠（0 左 / 上，0.5 居中，1 右 / 下） */
function fitIn(bx: Box, aspect: number, ax = 0.5, ay = 0.5): Box {
  const [w, h] = fitBox(bx.w, bx.h, aspect)
  return { x: bx.x - bx.w / 2 + w / 2 + (bx.w - w) * ax, y: bx.y + bx.h / 2 - h / 2 - (bx.h - h) * ay, w, h }
}

export type Anchor = 'lc' | 'cc' | 'rc' | 'lt' | 'ct' | 'rt'
/** 文字：x, y 是锚点的世界坐标；返回文字块大小 */
function text(b: Build, s: string, o: TextOpts & { shrink?: boolean }, x: number, y: number, anchor: Anchor = 'lc', extra: PanelOpts = {}): { w: number; h: number } {
  if (!s) return { w: 0, h: 0 }
  let size = o.size * b.look.ts
  // shrink：一行放不下时把字缩小到正好放下（表格里的「15 分 1 秒」），不截成省略号
  if (o.shrink && o.maxW && (o.lines ?? 1) === 1) {
    const full = textTex(s, { ...o, size, maxW: undefined })
    if (full.w > o.maxW) size *= Math.max(0.5, o.maxW / full.w)
  }
  const tt = textTex(s, { ...o, size, ...(o.maxW ? { maxW: o.maxW } : {}) })
  const cx = anchor === 'lc' || anchor === 'lt' ? x + tt.w / 2 : anchor === 'rc' || anchor === 'rt' ? x - tt.w / 2 : x
  const cy = anchor === 'lt' || anchor === 'ct' || anchor === 'rt' ? y - tt.h / 2 : y
  push(b, { kind: 'panel', x: cx, y: cy, w: tt.w, h: tt.h, src: tt.canvas, key: tt.key, fit: 'stretch', order: 30, ...extra })
  return { w: tt.w, h: tt.h }
}

/** 实心圆角胶囊标签（「剪辑高手 9527」「成片」「A」）；x 是左边（lc）或中心（cc） */
function pill(b: Build, s: string, x: number, y: number, o: { size: number; fill: Rgba; color: string; anchor?: 'lc' | 'cc'; opacity?: number; order?: number; padX?: number; minW?: number }): { w: number; h: number } {
  const tt = textTex(s, { size: o.size * b.look.ts, weight: 800, color: o.color })
  const h = tt.h + o.size * 0.55
  const w = Math.max(o.minW ?? 0, tt.w + o.size * (o.padX ?? 1.2))
  const cx = o.anchor === 'cc' ? x : x + w / 2
  const opacity = o.opacity ?? 1
  push(b, { kind: 'panel', x: cx, y, w, h, fill: o.fill, radius: h / 2, opacity, order: o.order ?? 34 })
  push(b, { kind: 'panel', x: cx, y, w: tt.w, h: tt.h, src: tt.canvas, key: tt.key, fit: 'stretch', opacity, order: (o.order ?? 34) + 0.1 })
  return { w, h }
}

/** 一条细线（分隔线、表格线） */
function hline(b: Build, x0: number, x1: number, y: number, o: { color?: string; width?: number; opacity?: number; order?: number } = {}): void {
  const w = o.width ?? Math.max(1, b.look.S * 0.0015)
  push(b, { kind: 'panel', x: (x0 + x1) / 2, y, w: Math.abs(x1 - x0), h: w, fill: rgba(o.color ?? b.look.line), opacity: o.opacity ?? 1, order: o.order ?? 26 })
}
function vline(b: Build, x: number, y0: number, y1: number, o: { color?: string; width?: number; opacity?: number; order?: number } = {}): void {
  const w = o.width ?? Math.max(1, b.look.S * 0.0015)
  push(b, { kind: 'panel', x, y: (y0 + y1) / 2, w, h: Math.abs(y1 - y0), fill: rgba(o.color ?? b.look.line), opacity: o.opacity ?? 1, order: o.order ?? 26 })
}

/** 厂商 logo：图片参数 logoN；没给图时画一个圆底首字 */
const logoFallback = new Map<string, HTMLCanvasElement>()
function logoSrc(b: Build, i: number): { src: CanvasImageSource; key: string } {
  const path = wstr(b.v, `logo${i + 1}`, '').trim()
  const img = path ? b.image(path) : null
  if (img) return { src: img, key: `logo:${path}` }
  const name = b.models[i]?.provider ?? `${i + 1}`
  const key = `logo-fb:${name}:${b.look.accent}`
  let c = logoFallback.get(key)
  if (!c) {
    c = document.createElement('canvas')
    c.width = 256
    c.height = 256
    const g = c.getContext('2d', { willReadFrequently: true }) as CanvasRenderingContext2D
    let hsh = 0
    for (const ch of name) hsh = (hsh * 31 + (ch.codePointAt(0) ?? 0)) >>> 0
    g.fillStyle = `hsl(${(hsh % 80) + 200} 78% 52%)`
    g.beginPath()
    g.arc(128, 128, 124, 0, Math.PI * 2)
    g.fill()
    g.fillStyle = '#ffffff'
    g.font = `800 120px ${SANS}`
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.fillText(Array.from(name)[0] ?? '?', 128, 136)
    logoFallback.set(key, c)
  }
  return { src: c, key }
}

function logo(b: Build, i: number, x: number, y: number, size: number, o: PanelOpts = {}): void {
  const { src, key } = logoSrc(b, i)
  push(b, { kind: 'panel', x, y, w: size, h: size, src, key, fit: 'contain', fill: [0, 0, 0, 0], radius: 0, order: 20, ...o })
}

/** 磨砂白资料卡：取模糊后的背景再叠一层白；k 是出现进度（0 – 1） */
function glassCard(b: Build, bx: Box, k: number, order = 40): void {
  if (k <= 0.003) return
  const sc = lerp(0.94, 1, easeOut(k))
  const r = b.look.panelR
  push(b, { kind: 'shadow', x: bx.x, y: bx.y - b.look.S * 0.012, w: bx.w * sc, h: bx.h * sc, radius: r, soft: b.look.S * 0.045, opacity: b.look.shadow * 0.9 * k, order: order - 1 })
  push(b, { kind: 'glass', x: bx.x, y: bx.y, w: bx.w * sc, h: bx.h * sc, radius: r, border: Math.max(1, b.look.S * 0.0015), borderColor: [1, 1, 1, 0.75], tint: [1, 1, 1, b.look.glassWhite], opacity: k, order })
}

const cursorCanvas = (): HTMLCanvasElement => {
  const c = document.createElement('canvas')
  c.width = 96
  c.height = 128
  const g = c.getContext('2d', { willReadFrequently: true }) as CanvasRenderingContext2D
  g.beginPath()
  g.moveTo(8, 6)
  g.lineTo(8, 100)
  g.lineTo(32, 78)
  g.lineTo(48, 116)
  g.lineTo(64, 108)
  g.lineTo(48, 72)
  g.lineTo(82, 72)
  g.closePath()
  g.fillStyle = '#ffffff'
  g.strokeStyle = '#111111'
  g.lineWidth = 6
  g.lineJoin = 'round'
  g.stroke()
  g.fill()
  return c
}
let cursorImg: HTMLCanvasElement | null = null

/** 鼠标光标：从 from 移到 to（[t0, t1]），在 click 那一刻按下并出一圈波纹，之后淡出 */
function cursor(b: Build, from: [number, number], to: [number, number], t0: number, t1: number, click: number, out: number): void {
  if (!b.look.cursor) return
  const t = b.t
  if (t < t0 || t > out + 0.5) return
  if (!cursorImg) cursorImg = cursorCanvas()
  const p = easeInOut(seg(t, t0, t1))
  const x = lerp(from[0], to[0], p)
  const y = lerp(from[1], to[1], p) + Math.sin(p * Math.PI) * b.look.S * 0.03
  const press = 1 - 0.18 * bump(seg(t, click - 0.05, click + 0.18))
  const fade = 1 - seg(t, out, out + 0.4)
  const s = b.look.S * 0.05 * press
  push(b, { kind: 'panel', x: x + s * 0.32, y: y - s * 0.62, w: s * 0.75, h: s, src: cursorImg, key: 'cursor', fit: 'stretch', opacity: fade, order: 90 })
  const r = seg(t, click, click + 0.55)
  if (r > 0 && r < 1) {
    const d = b.look.S * (0.025 + 0.08 * easeOut(r))
    push(b, { kind: 'panel', x: to[0], y: to[1], w: d, h: d, fill: [0, 0, 0, 0], radius: d / 2, border: Math.max(2, b.look.S * 0.004), borderColor: rgba(b.look.accent), opacity: 1 - r, order: 89 })
  }
}

/** 每个分镜的底：一张白色圆角卡片，里面一圈细的深色内描边 */
function cardRect(look: Look, cell: Cell): Box {
  const m = look.cardMargin * look.S
  const mx = look.land ? m * 1.45 : m
  const my = look.land ? m : m * 1.45
  return { x: cell.x, y: cell.y, w: look.W - mx * 2, h: look.H - my * 2 }
}
function card(b: Build, cell: Cell): void {
  const L = b.look
  const r = cardRect(L, cell)
  if (L.shadow > 0.01) push(b, { kind: 'shadow', x: r.x, y: r.y - L.S * 0.01, w: r.w, h: r.h, radius: L.cardR, soft: L.S * 0.05, opacity: L.shadow * 0.6, order: 0.5 })
  push(b, { kind: 'panel', x: r.x, y: r.y, w: r.w, h: r.h, fill: rgba(L.cardColor), radius: L.cardR, order: 1 })
  if (L.cardEdgeW > 0) {
    const ins = L.cardInset
    push(b, { kind: 'panel', x: r.x, y: r.y, w: r.w - ins * 2, h: r.h - ins * 2, fill: [0, 0, 0, 0], radius: Math.max(0, L.cardR - ins * 0.7), border: L.cardEdgeW, borderColor: rgba(L.cardEdge), order: 1.2 })
  }
}

// ── 小图标（Canvas2D 画成贴图，按名字 + 颜色缓存） ────────────────────

export type IconName = 'play' | 'pause' | 'list' | 'clock' | 'phone' | 'send' | 'star' | 'starFill' | 'speaker'
const iconCache = new Map<string, HTMLCanvasElement>()
function starPath(g: CanvasRenderingContext2D, cx: number, cy: number, r0: number, r1: number): void {
  g.beginPath()
  for (let k = 0; k < 10; k += 1) {
    const a = -Math.PI / 2 + (k * Math.PI) / 5
    const r = k % 2 ? r1 : r0
    if (k) g.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r)
    else g.moveTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r)
  }
  g.closePath()
}
function iconTex(name: IconName, color: string): { canvas: HTMLCanvasElement; key: string } {
  const key = `icon:${name}:${color}`
  const hit = iconCache.get(key)
  if (hit) return { canvas: hit, key }
  const c = document.createElement('canvas')
  c.width = 256
  c.height = 256
  const g = c.getContext('2d', { willReadFrequently: true }) as CanvasRenderingContext2D
  g.fillStyle = color
  g.strokeStyle = color
  g.lineCap = 'round'
  g.lineJoin = 'round'
  if (name === 'play') {
    g.beginPath()
    g.moveTo(92, 62)
    g.lineTo(200, 128)
    g.lineTo(92, 194)
    g.closePath()
    g.fill()
  } else if (name === 'pause') {
    g.fillRect(80, 66, 34, 124)
    g.fillRect(142, 66, 34, 124)
  } else if (name === 'list') {
    g.lineWidth = 22
    for (const [y, x1] of [[70, 220], [128, 190], [186, 220]]) {
      g.beginPath()
      g.moveTo(36, y)
      g.lineTo(x1, y)
      g.stroke()
    }
  } else if (name === 'clock') {
    g.lineWidth = 20
    g.beginPath()
    g.arc(128, 128, 96, 0, Math.PI * 2)
    g.stroke()
    g.beginPath()
    g.moveTo(128, 72)
    g.lineTo(128, 132)
    g.lineTo(170, 160)
    g.stroke()
  } else if (name === 'phone') {
    g.lineWidth = 20
    g.beginPath()
    g.roundRect(64, 24, 128, 208, 26)
    g.stroke()
    g.beginPath()
    g.arc(128, 196, 11, 0, Math.PI * 2)
    g.fill()
  } else if (name === 'send') {
    g.beginPath()
    g.moveTo(30, 120)
    g.lineTo(226, 40)
    g.lineTo(160, 222)
    g.lineTo(124, 140)
    g.closePath()
    g.fill()
  } else if (name === 'star' || name === 'starFill') {
    starPath(g, 128, 134, 112, 48)
    if (name === 'starFill') g.fill()
    else {
      g.lineWidth = 16
      g.stroke()
    }
  } else if (name === 'speaker') {
    g.beginPath()
    g.moveTo(30, 96)
    g.lineTo(78, 96)
    g.lineTo(136, 44)
    g.lineTo(136, 212)
    g.lineTo(78, 160)
    g.lineTo(30, 160)
    g.closePath()
    g.fill()
    g.lineWidth = 18
    for (const r of [44, 82]) {
      g.beginPath()
      g.arc(140, 128, r, -0.85, 0.85)
      g.stroke()
    }
  }
  iconCache.set(key, c)
  return { canvas: c, key }
}
function icon(b: Build, name: IconName, color: string, x: number, y: number, size: number, o: PanelOpts = {}): void {
  const { canvas, key } = iconTex(name, color)
  push(b, { kind: 'panel', x, y, w: size, h: size, src: canvas, key, fit: 'stretch', order: 36, ...o })
}

/** 片名：开头的英文词（「AI」）用主强调色斜体，后面用主字颜色，整体居中 */
function title(b: Build, s: string, x: number, y: number, size: number, opacity: number, order = 50): void {
  const m = /^([A-Za-z0-9]+)\s+(.+)$/.exec(s.trim())
  if (!m) {
    text(b, s, { size, weight: 900, color: b.look.ink, maxW: b.look.W * 0.86 }, x, y, 'cc', { opacity, order })
    return
  }
  const a = textTex(m[1], { size: size * b.look.ts, weight: 900, color: b.look.accent, italic: true })
  const z = textTex(m[2], { size: size * b.look.ts, weight: 900, color: b.look.ink })
  const gap = size * 0.28
  const total = a.w + gap + z.w
  const x0 = x - total / 2
  push(b, { kind: 'panel', x: x0 + a.w / 2, y, w: a.w, h: a.h, src: a.canvas, key: a.key, fit: 'stretch', opacity, order })
  push(b, { kind: 'panel', x: x0 + a.w + gap + z.w / 2, y, w: z.w, h: z.h, src: z.canvas, key: z.key, fit: 'stretch', opacity, order })
}

// ── 分镜 1：开场成片环（正面平视，像表针一样一格格转） ────────────────

type RingFace = { x: number; y: number; z: number; ry: number; rx: number; front: number; fade: number; fw: number; fh: number }
/** 环上卡片：下面放 logo 的白边占卡片高、四周留白占卡片高、成片占卡片高 */
const OPEN_STRIP = 0.22
const OPEN_PAD = 0.024
const OPEN_VID = 1 - OPEN_STRIP - OPEN_PAD

function ringLayout(b: Build, s: Extract<ArenaScene, { k: 'open' }>, cell: Cell, t: number): RingFace[] {
  const { H, land } = b.look
  const n = Math.max(1, b.models.length)
  const F = Math.max(3, n)
  const size = clamp(wnum(b.v, 'ringSize', 1), 0.6, 1.4)
  let fh = (land ? H * 0.56 : H * 0.4) * size
  // 卡片宽跟着成片的比例：上面是完整的成片（不裁），下面一条白边放 logo；横的成片卡片太宽时整张缩小
  const a0 = arOf(b, s.faces[0] || s.src || '', 9 / 16)
  let fw = fh * (OPEN_VID * a0 + OPEN_PAD * 2)
  const maxW = fh * (land ? 1.5 : 1.05)
  if (fw > maxW) {
    fh *= maxW / fw
    fw = maxW
  }
  // 正面看的一段弧：正前方一张 + 左右各一张（侧着转开 spread 度），再往后的转到背面前淡出（不会看到卡片背面、镜像的字）
  const spread = (clamp(wnum(b.v, 'ringSpread', 30), 10, 60) * Math.PI) / 180
  const side = clamp(wnum(b.v, 'ringSide', 0.82), 0.5, 1)
  // 两边那张缩小了，离正中留一点缝：正中半宽 + 侧卡（转开后）半宽 + 缝
  const R = (fw * (0.5 + side * 0.5 * Math.cos(spread) + 0.07)) / Math.sin(spread)
  const step = clamp(wnum(b.v, 'ringStep', 0.45), 0.15, 1.5)
  const hold = clamp(wnum(b.v, 'ringHold', 0.9), 0, 3)
  const over = clamp(wnum(b.v, 'ringOvershoot', 0.18), 0, 0.6)
  const tilt = (clamp(wnum(b.v, 'ringTilt', 0), 0, 30) * Math.PI) / 180
  const dir = wstr(b.v, 'ringDir', 'cw') === 'ccw' ? -1 : 1
  const a = (2 * Math.PI) / F
  const lt = Math.max(0, t - s.t0 - 0.9)
  const P = step + hold
  const idx = Math.floor(lt / P)
  const ph = lt - idx * P
  const k = ph < step ? backOut(ph / step, over * 9) : 1
  const rot = (idx + k) * a * dir
  const cy = cell.y - H * (land ? 0.07 : 0.025)
  return Array.from({ length: F }, (_, i) => {
    // 环上的角度折到 -π..π，再按「一格 = spread」换成看得见的那段弧上的角度
    const raw = i * a - rot
    const th = raw - 2 * Math.PI * Math.round(raw / (2 * Math.PI))
    const phi = (th / a) * spread
    const zl = R * Math.cos(phi) - R
    const fade = 1 - seg(Math.abs(th), a, Math.min(Math.PI, a * 1.5))
    const front = c01(1 - Math.abs(th) / a)
    // 正前方原大，转到两边缩到 side 倍
    const sc = lerp(side, 1, front)
    return { x: cell.x + R * Math.sin(phi), y: cy + (zl + R) * Math.sin(tilt) * 0.35, z: zl, ry: phi, rx: tilt, front, fade, fw: fw * sc, fh: fh * sc }
  })
}

/** 开场第 i 个 logo 在哪（模型介绍那一格的 logo 从这里起飞），按开场选的呈现方式 */
function openLogoPos(b: Build, s: Extract<ArenaScene, { k: 'open' }>, cell: Cell, i: number, t: number): [number, number] {
  const vr = variantOf(b.v, 'open')
  if (vr === 'ring') return ringLogoPos(b, s, cell, i, t)
  return OPEN_VARIANTS[vr]?.logoPos?.(b, s, cell, i, t) ?? [cell.x, cell.y - b.look.H * 0.3]
}

/**
 * 选手介绍的 logo 从上一格哪里飞过来：上一格是开场就从环上（按开场的呈现方式），
 * 是工具介绍就从下面那排参赛模型里；别的分镜不飞，返回 null。
 */
function handoffLogoPos(b: Build, prev: ArenaScene | undefined, prevCell: Cell | undefined, i: number, t: number): [number, number] | null {
  if (!prev || !prevCell) return null
  if (prev.k === 'open') return openLogoPos(b, prev, prevCell, i, t)
  if (prev.k === 'tools') {
    const vr = variantOf(b.v, 'tools')
    return (vr !== 'cards' ? TOOLS_VARIANTS[vr]?.logoPos?.(b, prev, prevCell, i, t) : undefined) ?? toolsLogoPos(b, prevCell, i)
  }
  return null
}

/** 环上第 i 张卡片的 logo 在哪 */
function ringLogoPos(b: Build, s: Extract<ArenaScene, { k: 'open' }>, cell: Cell, i: number, t: number): [number, number] {
  const f = ringLayout(b, s, cell, t)[i]
  return f ? [f.x, f.y - f.fh / 2 + f.fh * 0.11] : [cell.x, cell.y]
}

function drawOpen(b: Build, s: Extract<ArenaScene, { k: 'open' }>, cell: Cell, next: ArenaScene | undefined): void {
  const { S, muted, land } = b.look
  const t = b.t
  const n = Math.max(1, b.models.length)
  const faces = ringLayout(b, s, cell, t)
  const blur = clamp(wnum(b.v, 'ringBlur', 0.55), 0, 1)
  const front = clamp(wnum(b.v, 'ringFront', 0.6), 0, 1)
  const logoGone = next?.k === 'intro' && t >= next.t0
  faces
    .map((f, i) => ({ f, i }))
    .sort((p, q) => p.f.z - q.f.z)
    .forEach(({ f, i }) => {
      const pop = backOut(seg(t, s.t0 + 0.12 * i, s.t0 + 0.12 * i + 0.6), 1.4)
      if (pop <= 0.01 || f.fade <= 0.01) return
      const order = 10 + f.front * 8
      const own = i < n
      const slot = own ? s.faces[i] ?? '' : s.src ?? s.faces[i % n] ?? ''
      const w = f.fw * pop
      const h = f.fh * pop
      const pad = h * OPEN_PAD
      const strip = h * OPEN_STRIP
      const o3 = { z: f.z, ry: f.ry, rx: f.rx, opacity: f.fade }
      // 白卡片（下面一条白边放 logo），里面上半是成片
      const cr = Math.min(w, h) * 0.1
      shadowOf(b, f.x, f.y, w, h, { ...o3, radius: cr, order })
      push(b, { kind: 'panel', x: f.x, y: f.y, w, h, ...o3, fill: rgba(b.look.cardColor), radius: cr, border: Math.max(1, S * 0.0018), borderColor: rgba(b.look.line), order })
      const vh = h - strip - pad
      // 成片按自己的比例放进上面那块（不裁；和第一条比例不同时四周露白卡片）
      const area = { x: f.x, y: f.y + h / 2 - pad - vh / 2, w: w - pad * 2, h: vh }
      media(b, slot, fitIn(area, arOf(b, slot, area.w / area.h)), { ...o3, radius: cr * 0.75, blur: blur * (1 - front * f.front ** 4), order: order + 0.2 }, 0)
      const ly = f.y - h / 2 + strip / 2
      if (own && !logoGone) logo(b, i, f.x, ly, strip * 0.62, { ...o3, order: order + 0.4 })
      else if (!own) text(b, wstr(b.v, 'origLabel', '原片'), { size: strip * 0.32, weight: 800, color: muted }, f.x, ly, 'cc', { ...o3, order: order + 0.4 })
    })
  const k = easeOut(seg(t, s.t0 + 0.3, s.t0 + 1.2))
  const [tx, ty] = at(cell, b.look, 0.5, land ? 0.15 : 0.165)
  title(b, wstr(b.v, 'title', 'AI 剪辑大测评'), tx, ty + (1 - k) * S * 0.03, S * (land ? 0.08 : 0.088), k)
  text(b, wstr(b.v, 'subtitle', ''), { size: S * 0.032, weight: 600, color: muted, maxW: b.look.W * 0.8 }, tx, ty - S * 0.075, 'cc', { opacity: k, order: 50 })
}

// ── 分镜 2：模型介绍（点左边的 logo → 右边弹出资料卡，下面排行截图） ──

function introGeom(b: Build, cell: Cell): { video: Box; logoU: number; top: number; span: number; card: Box; board: Box; noteU: number; noteV: number; ls: number } {
  const L = b.look
  const ls = L.S * (L.land ? 0.085 : 0.092) * L.logoK
  return L.land
    ? // logo 一列离卡片内描边留出选中方块的位置
    { video: box(cell, L, 0.17, 0.1, 0.6, 0.82), logoU: 0.1, top: 0.16, span: 0.62, card: box(cell, L, 0.385, 0.15, 0.59, 0.72), board: box(cell, L, 0.625, 0.1, 0.925, 0.82), noteU: 0.925, noteV: 0.86, ls }
    : { video: box(cell, L, 0.237, 0.092, 0.912, 0.596), logoU: 0.164, top: 0.185, span: 0.43, card: box(cell, L, 0.565, 0.15, 0.895, 0.53), board: box(cell, L, 0.089, 0.617, 0.912, 0.844), noteU: 0.912, noteV: 0.86, ls }
}
function introRowV(g: { top: number; span: number }, n: number, i: number, land: boolean): number {
  const step = Math.min(land ? 0.14 : 0.112, g.span / Math.max(1, n))
  return g.top + step * (i + 0.5)
}

function drawIntro(b: Build, s: Extract<ArenaScene, { k: 'intro' }>, cell: Cell, prev: ArenaScene | undefined, prevCell: Cell | undefined): void {
  const L = b.look
  const { S } = L
  const t = b.t
  const n = b.models.length
  const g = introGeom(b, cell)
  const trans = clamp(wnum(b.v, 'transSec', 0.9), 0.3, 2.5)
  const k0 = easeOut(seg(t, s.t0 + trans * 0.3, s.t0 + trans + 0.3))
  // 大画面（原片，静音）：按原片比例放在这一块正中，不裁画面
  const vb = fitIn(g.video, arOf(b, s.bg ?? '', 9 / 16))
  media(b, s.bg ?? '', { ...vb, y: vb.y - (1 - k0) * S * 0.03 }, { opacity: k0, order: 12 })
  // 选中哪一个：最近一次点下去的那个（下一次点之前一直亮着）
  const clicked = s.cues.filter((c) => t >= c.c).sort((p, q) => q.c - p.c)[0]
  const pos = (i: number): [number, number] => at(cell, L, g.logoU, introRowV(g, n, i, L.land))
  for (let i = 0; i < n; i += 1) {
    const cue = s.cues.find((c) => c.i === i)
    let [x, y] = pos(i)
    // 从开场环上逐个飞过来
    const f0 = s.t0 + 0.1 * i
    const f1 = f0 + trans + 0.3
    const from = handoffLogoPos(b, prev, prevCell, i, s.t0)
    if (from && t < f1) {
      const [sx, sy] = from
      const p = easeInOut(seg(t, f0, f1))
      x = lerp(sx, x, p)
      y = lerp(sy, y, p) + bump(p) * S * 0.05
    } else if (!from && t < s.t0 + 0.1 * i) continue
    // 选中：浅蓝底方块 + 左边一道主强调色竖条
    if (clicked?.i === i) {
      const hk = easeOut(seg(t, clicked.c, clicked.c + 0.25))
      const side = g.ls * 1.42
      push(b, { kind: 'panel', x, y, w: side, h: side, fill: rgba(L.hl), radius: S * 0.024, opacity: hk, order: 18 })
      push(b, { kind: 'panel', x: x - side / 2 - S * 0.014, y, w: Math.max(3, S * 0.007), h: side * 0.62, fill: rgba(L.accent), radius: S * 0.004, opacity: hk, order: 18.5 })
    }
    let rz = 0
    let sc = 1
    if (cue) {
      // 念到厂商名时 logo 晃一下
      const w = seg(t, cue.p, cue.p + 0.7)
      rz = w > 0 && w < 1 ? 0.3 * Math.sin(w * Math.PI * 2) * (1 - w) : 0
      sc = 1 + 0.22 * bump(seg(t, cue.p, cue.p + 0.45))
    }
    logo(b, i, x, y, g.ls * sc, { rz, order: 22 })
  }
  // 光标：从上一个 logo 移到这一个，点下去
  s.cues.forEach((cue, j) => {
    const [lx, ly] = pos(cue.i)
    const prevCue = s.cues[j - 1]
    const from: [number, number] = prevCue ? [pos(prevCue.i)[0] + g.ls * 0.2, pos(prevCue.i)[1] - g.ls * 0.2] : at(cell, L, 0.64, L.land ? 0.8 : 0.76)
    cursor(b, from, [lx + g.ls * 0.18, ly - g.ls * 0.18], cue.c - 0.85, cue.c - 0.08, cue.c, cue.c + 0.45)
  })
  for (const cue of s.cues) drawIntroCard(b, cue, g)
  drawBoard(b, g, clicked ?? null, k0)
  const note = wstr(b.v, 'source', '')
  if (note) {
    const [nx, ny] = at(cell, L, g.noteU, g.noteV)
    text(b, note, { size: S * 0.017, weight: 500, color: L.muted, maxW: L.W * 0.8 }, nx, ny, 'rc', { opacity: k0, order: 30 })
  }
}

/** 资料卡：点完 logo 从左边滑出来，盖在大画面右半边（卡片顶上就是模型名，和资料一体） */
function drawIntroCard(b: Build, cue: ArenaCue, g: ReturnType<typeof introGeom>): void {
  const L = b.look
  const { S } = L
  const t = b.t
  const m = b.models[cue.i]
  if (!m) return
  const k = easeOut(seg(t, cue.c + 0.02, cue.c + 0.4)) * (1 - seg(t, cue.x, cue.x + 0.3))
  if (k <= 0.003) return
  const bx = { ...g.card, x: g.card.x - (1 - k) * S * 0.05 }
  glassCard(b, bx, k)
  const pad = S * 0.03
  const left = bx.x - bx.w / 2 + pad
  const right = bx.x + bx.w / 2 - pad
  let y = bx.y + bx.h / 2 - pad
  const o = { opacity: k, order: 45 }
  // 模型名长（「DeepSeek V4.1 Flash」）时折成两行，不截成省略号
  y -= text(b, m.model, { size: S * 0.042, weight: 900, color: L.ink, maxW: bx.w - pad * 2, lines: 2, lineH: 1.12 }, left, y, 'lt', o).h
  y -= text(b, m.provider, { size: S * 0.022, weight: 600, color: L.muted, maxW: bx.w - pad * 2 }, left, y - S * 0.002, 'lt', o).h + S * 0.014
  hline(b, left, right, y, { opacity: k * 0.9, order: 45 })
  const rows: Array<[string, string]> = [
    ['参数量', m.params],
    ['上下文', m.ctx],
    ['输入价格', m.priceIn],
    ['输出价格', m.priceOut]
  ]
  const bottom = bx.y - bx.h / 2 + pad * 0.6
  const rowH = (y - bottom) / rows.length
  rows.forEach(([label, value], r) => {
    const rk = easeOut(seg(t, cue.c + 0.2 + r * 0.1, cue.c + 0.55 + r * 0.1)) * k
    const ry = y - rowH * (r + 0.5)
    text(b, label, { size: S * 0.03, weight: 700, color: L.ink }, left, ry, 'lc', { opacity: rk, order: 45 })
    text(b, value, { size: S * 0.03, weight: 800, color: L.ink, maxW: bx.w * 0.5 }, right, ry, 'rc', { opacity: rk, order: 45 })
    if (r < rows.length - 1) hline(b, left, right, ry - rowH / 2, { opacity: rk * 0.7, order: 45 })
  })
}

/** 排行截图框：没点之前是占位条，点了哪个模型换成它的排行截图（名次写在右上） */
function drawBoard(b: Build, g: ReturnType<typeof introGeom>, clicked: ArenaCue | null, k0: number, lift = 0): void {
  const L = b.look
  const { S } = L
  const t = b.t
  const pad = S * 0.035
  const m = clicked ? b.models[clicked.i] : null
  const hk = clicked ? easeOut(seg(t, clicked.c + 0.15, clicked.c + 0.5)) : 1
  const shot = clicked ? wstr(b.v, `shot${clicked.i + 1}`, '').trim() : ''
  const img = shot ? b.image(shot) : null
  // 框的高度跟着内容：截图是扁的（横屏时排行框又窄又高），按截图比例收矮，不留一大片空白；占位条时按三行的高度
  const g0 = g.board
  const headH = textTex('排行', { size: S * 0.03 * L.ts, weight: 700, color: L.muted }).h
  const iw = g0.w - pad * 2
  const sz = img as unknown as { naturalWidth?: number; naturalHeight?: number; width?: number; height?: number } | null
  const ia = sz ? (sz.naturalWidth || sz.width || 0) / Math.max(1, sz.naturalHeight || sz.height || 0) : 0
  const fixed = pad + headH + S * 0.015 + pad * 0.8
  const want = ia > 0.2 ? fixed + iw / ia : fixed + S * 0.2
  const holder = Math.min(g0.h, fixed + S * 0.2)
  const bh = Math.min(g0.h, lerp(holder, Math.min(g0.h, want), img ? hk : 0))
  const bx = L.land ? { ...g0, h: bh } : { ...g0, y: g0.y + g0.h / 2 - bh / 2, h: bh }
  push(b, { kind: 'panel', x: bx.x, y: bx.y, w: bx.w, h: bx.h, fill: rgba(L.soft), radius: S * 0.028, opacity: k0, order: 14 + lift })
  const left = bx.x - bx.w / 2 + pad
  const right = bx.x + bx.w / 2 - pad
  const top = bx.y + bx.h / 2 - pad
  const rank = m ? text(b, m.rank, { size: S * 0.032, weight: 900, color: L.accent, maxW: bx.w * 0.3 }, right, top - headH / 2, 'rc', { opacity: k0 * hk, order: 16 + lift }) : { w: 0, h: 0 }
  // 榜名放不下时缩小（「Artificial Analysis 智能指数榜」在横屏的窄框里），不截成省略号
  const head = text(b, m ? wstr(b.v, 'board', '排行榜') : '排行截图', { size: S * 0.03, weight: 700, color: L.muted, maxW: bx.w - pad * 2 - rank.w - S * 0.02, shrink: true }, left, top - headH / 2, 'lc', { opacity: k0 * hk, order: 16 + lift })
  const headUsed = Math.max(head.h, headH)
  const inner = { x: bx.x, y: (top - headUsed - S * 0.015 + (bx.y - bx.h / 2 + pad * 0.8)) / 2, w: bx.w - pad * 2, h: top - headUsed - S * 0.015 - (bx.y - bx.h / 2 + pad * 0.8) }
  if (img) {
    push(b, { kind: 'panel', x: inner.x, y: inner.y, w: inner.w, h: inner.h, src: img, key: `shot:${shot}`, fit: 'contain', fill: [1, 1, 1, 1], radius: S * 0.014, opacity: k0 * hk, order: 16 + lift })
    return
  }
  // 占位：三行灰条（一长两短）
  const bar = (x0: number, x1: number, y: number): void => push(b, { kind: 'panel', x: (x0 + x1) / 2, y, w: x1 - x0, h: S * 0.022, fill: [0.75, 0.77, 0.81, 1], radius: S * 0.011, opacity: k0 * 0.9, order: 15 + lift })
  for (let r = 0; r < 3; r += 1) {
    const y = inner.y + inner.h / 2 - inner.h * (r + 0.5) / 3
    bar(inner.x - inner.w / 2, inner.x - inner.w / 2 + inner.w * (0.5 - (r % 2) * 0.04), y)
    bar(inner.x + inner.w * 0.08, inner.x + inner.w * 0.22, y)
    bar(inner.x + inner.w * 0.32, inner.x + inner.w / 2, y)
  }
}

// ── 分镜 3：原片介绍（标题 + 原片 + 主题 / 时长 / 比例，推近播前 30 秒） ──

function drawSource(b: Build, s: Extract<ArenaScene, { k: 'source' }>, cell: Cell): void {
  const L = b.look
  const { S, W, land } = L
  const t = b.t
  const trans = clamp(wnum(b.v, 'transSec', 0.9), 0.3, 2.5)
  const playing = t >= s.play[0] && t < s.play[1]
  const slot = playing || !s.poster ? s.video : s.poster
  const aspect = sourceAspect(s)
  const g = sourceGeom(L, aspect)
  // 横屏：播放时信息卡淡掉，原片滑到卡片正中（镜头只推近不横移，画面左右对称）
  const slide = land ? sourcePush(t, s) : 0
  const [x, y] = at(cell, L, lerp(g.u, 0.5, slide), lerp(g.v, 0.5, slide))
  const k = easeOut(seg(t, s.t0 + trans * 0.4, s.t0 + trans + 0.3))
  // 开播前淡掉标题和信息（镜头推近时它们会被推出画面），放完再淡回
  const away = easeInOut(seg(t, s.play[0] - 0.4, s.play[0])) * (1 - easeInOut(seg(t, s.play[1] - 0.6, s.play[1])))
  const [tx, ty] = at(cell, L, 0.5, land ? 0.135 : 0.11)
  text(b, wstr(b.v, 'sourceTitle', '原始视频'), { size: S * (land ? 0.058 : 0.068), weight: 900, color: L.accent, maxW: W * 0.8 }, tx, ty + (1 - k) * S * 0.02, 'cc', { opacity: k * (1 - away), order: 30 })
  media(b, slot, { x, y, w: g.w * lerp(0.95, 1, k), h: g.h * lerp(0.95, 1, k) }, { opacity: k, order: 12, focusY: 0.35 })
  // 播放按钮：圆环 + 三角；按下 → 变暂停 → 淡出；放完回来
  const press = seg(t, s.play[0] - 0.25, s.play[0] + 0.1)
  const gone = seg(t, s.play[0] + 0.35, s.play[0] + 0.9)
  const back = seg(t, s.play[1] - 0.1, s.play[1] + 0.3)
  const iconA = k * c01(1 - gone + back)
  if (iconA > 0.01) {
    const d = S * 0.14 * (1 - 0.12 * bump(press))
    push(b, { kind: 'panel', x, y, w: d, h: d, fill: [0, 0, 0, 0.22], radius: d / 2, border: Math.max(2, S * 0.004), borderColor: [1, 1, 1, 0.95], opacity: iconA, order: 60 })
    const useStop = t >= s.play[0] && t < s.play[1] - 0.1
    icon(b, useStop ? 'pause' : 'play', '#ffffff', x + (useStop ? 0 : d * 0.03), y, d * 0.5, { opacity: iconA, order: 61 })
  }
  // 信息框：竖画幅三栏横排、横画幅三行竖排
  const info = wstr(b.v, 'topic', '').split('|').map((x2) => x2.trim())
  const cols: Array<[IconName, string]> = [
    ['list', '主题'],
    ['clock', '时长'],
    ['phone', '比例']
  ]
  const bx = land ? box(cell, L, 0.6, 0.27, 0.9, 0.73) : box(cell, L, 0.102, 0.763, 0.898, 0.86)
  const ik = easeOut(seg(t, s.t0 + trans + 0.2, s.t0 + trans + 0.7)) * (1 - away)
  if (ik <= 0.01) return
  push(b, { kind: 'panel', x: bx.x, y: bx.y, w: bx.w, h: bx.h, fill: rgba(L.cardColor), radius: S * 0.022, border: Math.max(1.5, S * 0.0018), borderColor: rgba(L.line), opacity: ik, order: 20 })
  cols.forEach(([ic, label], r) => {
    const rk = easeOut(seg(t, s.t0 + trans + 0.3 + r * 0.25, s.t0 + trans + 0.8 + r * 0.25)) * (1 - away)
    const value = info[r] || '—'
    if (land) {
      const cy = bx.y + bx.h / 2 - (bx.h * (r + 0.5)) / 3
      const lx = bx.x - bx.w / 2 + S * 0.04
      icon(b, ic, L.accent, lx + S * 0.016, cy + S * 0.025, S * 0.032, { opacity: rk, order: 22 })
      text(b, label, { size: S * 0.028, weight: 700, color: L.ink }, lx + S * 0.045, cy + S * 0.025, 'lc', { opacity: rk, order: 22 })
      text(b, value, { size: S * 0.034, weight: 800, color: L.ink, maxW: bx.w - S * 0.08 }, lx, cy - S * 0.028, 'lc', { opacity: rk, order: 22 })
      if (r) hline(b, bx.x - bx.w / 2 + S * 0.03, bx.x + bx.w / 2 - S * 0.03, bx.y + bx.h / 2 - (bx.h * r) / 3, { opacity: ik, order: 21 })
      return
    }
    const cx = bx.x - bx.w / 2 + (bx.w * (r + 0.5)) / 3
    const top = bx.y + bx.h * 0.2
    const lab = textTex(label, { size: S * 0.03 * L.ts, weight: 700, color: L.ink })
    const isz = S * 0.034
    const gx = cx - (isz + S * 0.012 + lab.w) / 2
    icon(b, ic, L.accent, gx + isz / 2, top, isz, { opacity: rk, order: 22 })
    push(b, { kind: 'panel', x: gx + isz + S * 0.012 + lab.w / 2, y: top, w: lab.w, h: lab.h, src: lab.canvas, key: lab.key, fit: 'stretch', opacity: rk, order: 22 })
    text(b, value, { size: S * 0.034, weight: 800, color: L.ink, maxW: bx.w / 3 - S * 0.03 }, cx, bx.y - bx.h * 0.2, 'cc', { opacity: rk, order: 22 })
    if (r) vline(b, bx.x - bx.w / 2 + (bx.w * r) / 3, bx.y - bx.h * 0.36, bx.y + bx.h * 0.36, { opacity: ik, order: 21 })
  })
}

// ── 分镜 4：提示词（宽画面 + 左边一列 logo + 输入框打字、点发送） ──────

/** 小标题：一道主强调色竖条 + 粗体字（左对齐） */
function barTitle(b: Build, s: string, x: number, y: number, size: number, opacity: number): void {
  const L = b.look
  push(b, { kind: 'panel', x: x + size * 0.07, y, w: Math.max(3, size * 0.14), h: size * 0.95, fill: rgba(L.accent), radius: size * 0.05, opacity, order: 30 })
  text(b, s, { size, weight: 900, color: L.ink, maxW: L.W * 0.7 }, x + size * 0.45, y, 'lc', { opacity, order: 30 })
}

function drawPrompt(b: Build, s: Extract<ArenaScene, { k: 'prompt' }>, cell: Cell): void {
  const L = b.look
  const { S, W, land } = L
  const t = b.t
  const n = b.models.length
  const trans = clamp(wnum(b.v, 'transSec', 0.9), 0.3, 2.5)
  const k = easeOut(seg(t, s.t0 + trans * 0.3, s.t0 + trans + 0.3))
  const [hx, hy] = at(cell, L, land ? 0.07 : 0.11, land ? 0.125 : 0.117)
  barTitle(b, wstr(b.v, 'promptTitle', '剪辑提示词'), hx, hy, S * 0.042, k)
  media(b, s.bg ?? '', land ? box(cell, L, 0.07, 0.185, 0.52, 0.84) : box(cell, L, 0.092, 0.161, 0.909, 0.552), { opacity: k, order: 12, focusY: 0.3 })
  // logo 一列从左边进来（不画拖影）
  const ls = S * (land ? 0.085 : 0.1) * L.logoK
  const colU = land ? 0.585 : 0.204
  const midV = land ? 0.5 : 0.708
  const step = Math.min(land ? 0.15 : 0.082, (land ? 0.6 : 0.26) / Math.max(1, n))
  const sent = seg(t, s.send, s.send + 0.5)
  for (let i = 0; i < n; i += 1) {
    const [tx, ty] = at(cell, L, colU, midV + (i - (n - 1) / 2) * step)
    const p = easeOut(seg(t, s.t0 + 0.3 + i * 0.12, s.t0 + trans + 0.2 + i * 0.12))
    if (p <= 0) continue
    // 发送后 logo 依次跳一下（同一条提示词发给了每一个）
    const hop = bump(seg(t, s.send + 0.15 + i * 0.12, s.send + 0.55 + i * 0.12))
    logo(b, i, lerp(cell.x - W * 0.6, tx, p), ty + hop * S * 0.015, ls * (1 + 0.12 * hop), { order: 22 })
  }
  // 输入框
  const bx = land ? box(cell, L, 0.64, 0.3, 0.93, 0.7) : box(cell, L, 0.285, 0.598, 0.904, 0.82)
  const ek = easeOut(seg(t, s.t0 + trans * 0.5, s.t0 + trans + 0.4))
  shadowOf(b, bx.x, bx.y, bx.w, bx.h, { radius: S * 0.03, order: 24, opacity: ek })
  push(b, { kind: 'panel', x: bx.x, y: bx.y, w: bx.w, h: bx.h, fill: rgba(L.cardColor), radius: S * 0.03, border: Math.max(1.5, S * 0.002), borderColor: rgba(L.line), opacity: ek, order: 24 })
  const all = wstr(b.v, 'prompt', '')
  const p = seg(t, s.type[0], s.type[1])
  const chars = Array.from(all)
  const shown = chars.slice(0, Math.round(chars.length * p)).join('')
  const pad = S * 0.04
  const size = S * 0.036
  const maxW = bx.w - pad * 2
  const tOpts: TextOpts = { size, weight: 800, color: L.ink, lineH: 1.4 }
  const rows = typedRows(shown, { ...tOpts, size: size * L.ts }, maxW, 4)
  const textA = ek * (1 - easeOut(sent) * 0.85)
  const tt = text(b, rows || ' ', { ...tOpts, maxW, lines: 4 }, bx.x - bx.w / 2 + pad, bx.y + bx.h / 2 - pad, 'lt', { opacity: textA, order: 26 })
  // 光标竖线（打字时常亮、打完闪）
  if (t < s.send && (t < s.type[1] || Math.floor(t * 2.2) % 2 === 0)) {
    const lastRow = rows.split('\n').pop() ?? ''
    const lw = lastRow ? textTex(lastRow, { ...tOpts, size: size * L.ts }).w : 0
    push(b, { kind: 'panel', x: bx.x - bx.w / 2 + pad + lw + S * 0.006, y: bx.y + bx.h / 2 - pad - tt.h + size * L.ts * 0.72, w: Math.max(2, S * 0.005), h: size * L.ts * 1.05, fill: rgba(L.accent), opacity: ek, order: 27 })
  }
  // 发送键（右下角主强调色圆角方块 + 纸飞机），光标过去点一下
  const bs = S * 0.08
  const [sx, sy] = [bx.x + bx.w / 2 - pad * 0.6 - bs / 2, bx.y - bx.h / 2 + pad * 0.6 + bs / 2]
  const press = 1 - 0.12 * bump(seg(t, s.send - 0.05, s.send + 0.2))
  push(b, { kind: 'panel', x: sx, y: sy, w: bs * press, h: bs * press, fill: rgba(L.accent), radius: S * 0.02, opacity: ek, order: 28 })
  icon(b, 'send', '#ffffff', sx - bs * 0.02, sy, bs * 0.5 * press, { opacity: ek, order: 29 })
  cursor(b, at(cell, L, land ? 0.8 : 0.7, land ? 0.86 : 0.95), [sx + bs * 0.1, sy - bs * 0.1], s.send - 0.9, s.send - 0.08, s.send, s.send + 0.5)
}

// ── 分镜 5：剪辑过程（两路录屏 + 下面一排 logo、进度条、用时卡）─────

/** 深色录屏窗：录屏按原比例放在里面（contain），四周深色 */
/**
 * mode：fit = 深色框缩到录屏的比例（录屏占满框，录得窄的窗口不会两边一大片黑）；contain = 框不变、录屏按比例放在里面；
 * top = 框不变、录屏铺满按顶上对齐（时间线回放：轨道在最上面）。返回深色框实际的位置大小。
 */
function recPanel(b: Build, slot: string, bx: Box, k: number, order = 12, mode: 'fit' | 'contain' | 'top' = 'contain'): Box {
  const a = arOf(b, slot, 16 / 10)
  const pad = b.look.S * 0.008
  const [w, h] = fitBox(bx.w - pad * 2, bx.h - pad * 2, a)
  const panel = mode === 'fit' ? { x: bx.x, y: bx.y, w: w + pad * 2, h: h + pad * 2 } : bx
  shadowOf(b, panel.x, panel.y, panel.w, panel.h, { radius: b.look.S * 0.022, order, opacity: k })
  push(b, { kind: 'panel', x: panel.x, y: panel.y, w: panel.w, h: panel.h, fill: [0.09, 0.098, 0.12, 1], radius: b.look.S * 0.022, opacity: k, order })
  if (mode === 'top') media(b, slot, { x: panel.x, y: panel.y, w: panel.w - pad * 2, h: panel.h - pad * 2 }, { opacity: k, order: order + 0.2, fit: 'cover', focusY: 0, radius: b.look.S * 0.014, fill: [0.09, 0.098, 0.12, 1] }, 0)
  else media(b, slot, { x: panel.x, y: panel.y, w, h }, { opacity: k, order: order + 0.2, fit: 'stretch', radius: b.look.S * 0.014, fill: [0.09, 0.098, 0.12, 1] }, 0)
  return panel
}

function drawRun(b: Build, s: Extract<ArenaScene, { k: 'run' }>, cell: Cell): void {
  const L = b.look
  const { S, land } = L
  const t = b.t
  const m = b.models[s.i]
  if (!m) return
  const trans = clamp(wnum(b.v, 'transSec', 0.9), 0.3, 2.5)
  const k = easeOut(seg(t, s.t0 + trans * 0.3, s.t0 + trans + 0.3))
  const ps = S * 0.03
  const labels: Array<[string, Rgba]> = [
    [wstr(b.v, 'editorLabel', '剪辑高手 9527'), rgba(L.accent)],
    [wstr(b.v, 'clientLabel', '豆包电脑版'), rgba(L.accent2)]
  ]
  // 两路录屏的框一样大（两个窗口都是最大化录的，比例一样，画出来就一样大）
  const boxes = land
    ? [box(cell, L, 0.07, 0.17, 0.495, 0.72), box(cell, L, 0.505, 0.17, 0.93, 0.72)]
    : [box(cell, L, 0.095, 0.135, 0.908, 0.42), box(cell, L, 0.095, 0.49, 0.908, 0.775)]
  boxes.forEach((bx, j) => {
    const kk = easeOut(seg(t, s.t0 + trans * 0.3 + j * 0.12, s.t0 + trans + 0.3 + j * 0.12))
    // 深色框按录屏比例缩（窗口录得窄时框也窄、居中），标签贴在框的左上方
    const panel = recPanel(b, j ? s.b : s.a, { ...bx, y: bx.y - (1 - kk) * S * 0.03 }, kk, 12, 'fit')
    const px = panel.x - panel.w / 2
    const py = panel.y + panel.h / 2 + L.H * (land ? 0.045 : 0.026)
    pill(b, labels[j][0], px, py, { size: ps, fill: labels[j][1], color: '#ffffff', opacity: kk, order: 34 })
  })
  // 下面一排：logo + 厂商名（模型名小字）+ 进度条 + 百分比 | 用时卡
  const rowV = land ? 0.8 : 0.826
  const [lx, ly] = at(cell, L, land ? 0.1 : 0.145, rowV)
  const ls = S * (land ? 0.085 : 0.095) * L.logoK
  logo(b, s.i, lx, ly, ls, { opacity: k, order: 22 })
  const nx = lx + ls * 0.62
  const [b0] = at(cell, L, land ? 0.33 : 0.37, rowV)
  // 厂商名、模型名不能伸进进度条（「DeepSeek」在 3:4 里会压到条上）
  const nameW = Math.max(S * 0.06, b0 - nx - S * 0.02)
  text(b, m.provider, { size: S * 0.04, weight: 900, color: L.accent, maxW: nameW, shrink: true }, nx, ly + S * 0.012, 'lc', { opacity: k, order: 30 })
  text(b, m.model, { size: S * 0.019, weight: 600, color: L.muted, maxW: nameW, shrink: true }, nx, ly - S * 0.026, 'lc', { opacity: k, order: 30 })
  const [b1] = at(cell, L, land ? 0.55 : 0.53, rowV)
  const bh = Math.max(6, S * 0.014)
  const p = easeInOut(seg(t, s.bar[0], s.bar[1]))
  push(b, { kind: 'panel', x: (b0 + b1) / 2, y: ly, w: b1 - b0, h: bh, fill: rgba(L.soft), radius: bh / 2, opacity: k, order: 20 })
  if (p > 0) push(b, { kind: 'panel', x: b0 + ((b1 - b0) * p) / 2, y: ly, w: (b1 - b0) * p, h: bh, fill: rgba(L.accent), radius: bh / 2, opacity: k, order: 21 })
  const [dx] = at(cell, L, land ? 0.645 : 0.64, rowV)
  text(b, `${Math.round(p * 100)}%`, { size: S * 0.03, weight: 800, color: L.accent, maxW: dx - b1 - S * 0.024, shrink: true }, b1 + S * 0.012, ly, 'lc', { opacity: k, order: 30 })
  vline(b, dx, ly - S * 0.04, ly + S * 0.04, { opacity: k, order: 20 })
  // 用时卡：浅灰底三行（进度条走完后数字一行行出来，之前是「—」）
  const cb = land ? box(cell, L, 0.66, 0.745, 0.93, 0.855) : box(cell, L, 0.655, 0.785, 0.908, 0.868)
  push(b, { kind: 'panel', x: cb.x, y: cb.y, w: cb.w, h: cb.h, fill: rgba(L.soft), radius: S * 0.02, opacity: k, order: 20 })
  const rows: Array<[string, string]> = [
    ['总用时', m.time],
    ['Token', m.tokens],
    ['费用', m.cost]
  ]
  const pad = S * 0.022
  const fs = S * 0.024
  rows.forEach(([label, value], r) => {
    const ry = cb.y + cb.h / 2 - (cb.h * (r + 0.5)) / rows.length
    const vk = easeOut(seg(t, s.bar[1] + 0.2 + r * 0.15, s.bar[1] + 0.55 + r * 0.15))
    const lw = text(b, label, { size: fs, weight: 700, color: L.ink }, cb.x - cb.w / 2 + pad, ry, 'lc', { opacity: k, order: 30 }).w
    // 数字放不下时缩小，不压到左边的标签
    text(b, vk > 0.5 ? value : '—', { size: fs, weight: 800, color: L.ink, maxW: Math.max(S * 0.04, cb.w - pad * 2 - lw - S * 0.014), shrink: true }, cb.x + cb.w / 2 - pad, ry, 'rc', { opacity: k * (vk > 0.5 ? vk : 1), order: 30 })
  })
}

// ── 分镜 6：原片和成片对比（logo 在空白处正中，下面时间线录屏同步） ───

type ResultGeom = { logo: Box; orig: Box; res: Box; tl: Box }
/** 横竖按成片本身定：竖的成片原片小、成片大并排；横的成片在上、原片和 logo 在下 */
function resultGeom(b: Build, cell: Cell, portrait: boolean): ResultGeom {
  const L = b.look
  if (L.land) {
    return portrait
      ? // 横屏放竖成片：原片、成片两条竖的在左边，右边一列上面是空白里正中的 logo、下面时间线回放（扁一点，只露轨道）
      { logo: box(cell, L, 0.56, 0.1, 0.93, 0.44), orig: box(cell, L, 0.07, 0.1, 0.27, 0.84), res: box(cell, L, 0.29, 0.1, 0.53, 0.84), tl: box(cell, L, 0.56, 0.5, 0.93, 0.78) }
      : { logo: box(cell, L, 0.07, 0.1, 0.28, 0.34), orig: box(cell, L, 0.07, 0.36, 0.28, 0.6), res: box(cell, L, 0.3, 0.1, 0.93, 0.73), tl: box(cell, L, 0.07, 0.63, 0.28, 0.84) }
  }
  return portrait
    ? { logo: box(cell, L, 0.092, 0.09, 0.405, 0.295), orig: box(cell, L, 0.092, 0.295, 0.405, 0.664), res: box(cell, L, 0.425, 0.09, 0.91, 0.664), tl: box(cell, L, 0.092, 0.678, 0.91, 0.853) }
    : { logo: box(cell, L, 0.6, 0.45, 0.91, 0.664), orig: box(cell, L, 0.092, 0.45, 0.58, 0.664), res: box(cell, L, 0.092, 0.09, 0.91, 0.435), tl: box(cell, L, 0.092, 0.678, 0.91, 0.853) }
}

function drawResult(b: Build, s: Extract<ArenaScene, { k: 'result' }>, cell: Cell): void {
  const L = b.look
  const { S } = L
  const t = b.t
  const m = b.models[s.i]
  if (!m) return
  const trans = clamp(wnum(b.v, 'transSec', 0.9), 0.3, 2.5)
  const ra = arOf(b, s.res, arOf(b, s.orig, 9 / 16))
  const k = (d: number): number => easeOut(seg(t, s.t0 + trans * 0.3 + d, s.t0 + trans + 0.3 + d))
  if (s.portrait ?? ra < 1) {
    drawResultAligned(b, s, cell, ra, k)
    return
  }
  const g = resultGeom(b, cell, false)
  // 原片、成片都按自己的比例放进各自那一块（不裁画面）；原片贴着成片那一边、下沿和成片对齐
  const res = fitIn(g.res, ra, 0.5, 0)
  const orig = fitIn(g.orig, arOf(b, s.orig, ra), L.land ? 1 : 0.5, 1)
  // logo 在原片上面那块空白的正中（原片按比例变矮时空白变大，logo 跟着居中）
  const blankTop = g.logo.y + g.logo.h / 2
  const blankBot = orig.y + orig.h / 2
  const above = Math.abs(g.logo.x - g.orig.x) < g.orig.w * 0.25 && g.logo.y > g.orig.y
  const lb = above && blankTop > blankBot ? { ...g.logo, y: (blankTop + blankBot) / 2, h: blankTop - blankBot } : g.logo
  const ls = Math.min(lb.w, lb.h) * 0.62 * L.logoK
  logo(b, s.i, lb.x, lb.y, ls * lerp(0.8, 1, k(0)), { opacity: k(0), order: 22 })
  const ps = S * 0.03
  const inset = S * 0.018
  const k1 = k(0.08)
  media(b, s.orig, { ...orig, y: orig.y - (1 - k1) * S * 0.03 }, { opacity: k1, order: 12 })
  pill(b, wstr(b.v, 'origLabel', '原片'), orig.x - orig.w / 2 + inset, orig.y + orig.h / 2 - inset - ps * 0.75, { size: ps, fill: [0.23, 0.2, 0.17, 0.85], color: '#ffffff', opacity: k1, order: 34 })
  const k2 = k(0.16)
  media(b, s.res, { ...res, y: res.y - (1 - k2) * S * 0.03 }, { opacity: k2, order: 13 })
  pill(b, wstr(b.v, 'resLabel', '成片'), res.x - res.w / 2 + inset, res.y + res.h / 2 - inset - ps * 0.75, { size: ps, fill: rgba(L.accent2), color: '#ffffff', opacity: k2, order: 34 })
  // 时间线回放：深色框缩到录屏的比例，整幅都看得到（不裁）
  recPanel(b, s.tl, { ...g.tl, y: g.tl.y - (1 - k(0.24)) * S * 0.03 }, k(0.24), 12, 'fit')
}

/**
 * 竖的成片：原片（矮一点）+ 成片并排，时间线回放和它们对齐，都不裁画面。
 * 竖屏画幅：时间线在下面，宽度正好等于上面一行（原片左边到成片右边）的总宽；
 * 横屏画幅：时间线在右边一列，宽度就是这一列的宽，下沿和成片下沿对齐。logo 在原片上面（竖屏）/ 时间线上面（横屏）那块空白正中。
 */
function drawResultAligned(b: Build, s: Extract<ArenaScene, { k: 'result' }>, cell: Cell, ra: number, k: (d: number) => number): void {
  const L = b.look
  const { S } = L
  const oa = arOf(b, s.orig, ra)
  const ta = arOf(b, s.tl, 16 / 10)
  const gap = S * 0.022
  const c = 0.72
  const pad = S * 0.008
  const area = box(cell, L, L.land ? 0.07 : 0.09, 0.09, L.land ? 0.93 : 0.91, 0.86)
  const perH = ra + c * oa
  let hr: number
  let yTop: number
  let tlBox: Box
  let blank: Box
  const x0 = (w: number): number => (L.land ? area.x - area.w / 2 : cell.x - w / 2)
  if (!L.land) {
    hr = Math.min((area.h - gap - 2 * pad - (gap - 2 * pad) / ta) / (1 + perH / ta), (area.w - gap) / perH)
    const W = hr * perH + gap
    const th = (W - 2 * pad) / ta + 2 * pad
    const total = hr + gap + th
    yTop = area.y + area.h / 2 - (area.h - total) / 2
    tlBox = { x: cell.x, y: yTop - hr - gap - th / 2, w: W, h: th }
    const ow = c * hr * oa
    blank = { x: x0(W) + ow / 2, y: yTop - (hr * (1 - c)) / 2, w: ow, h: hr * (1 - c) }
  } else {
    hr = Math.min(area.h, (area.w * 0.68 - gap * 2) / perH)
    const leftW = hr * perH + gap
    const colW = area.w - leftW - gap
    const th = Math.min(hr * 0.62, (colW - 2 * pad) / ta + 2 * pad)
    const tw = (th - 2 * pad) * ta + 2 * pad
    yTop = area.y + hr / 2
    const colX = area.x - area.w / 2 + leftW + gap + colW / 2
    tlBox = { x: colX, y: yTop - hr + th / 2, w: tw, h: th }
    blank = { x: colX, y: (yTop + (yTop - hr + th)) / 2, w: colW, h: hr - th - gap }
  }
  const left = x0(hr * perH + gap)
  const orig = { x: left + (c * hr * oa) / 2, y: yTop - hr + (c * hr) / 2, w: c * hr * oa, h: c * hr }
  const res = { x: left + c * hr * oa + gap + (hr * ra) / 2, y: yTop - hr / 2, w: hr * ra, h: hr }
  const ls = Math.min(blank.w, blank.h) * 0.62 * L.logoK
  logo(b, s.i, blank.x, blank.y, ls * lerp(0.8, 1, k(0)), { opacity: k(0), order: 22 })
  const ps = S * 0.03
  const inset = S * 0.018
  const k1 = k(0.08)
  media(b, s.orig, { ...orig, y: orig.y - (1 - k1) * S * 0.03 }, { opacity: k1, order: 12 })
  pill(b, wstr(b.v, 'origLabel', '原片'), orig.x - orig.w / 2 + inset, orig.y + orig.h / 2 - inset - ps * 0.75, { size: ps, fill: [0.23, 0.2, 0.17, 0.85], color: '#ffffff', opacity: k1, order: 34 })
  const k2 = k(0.16)
  media(b, s.res, { ...res, y: res.y - (1 - k2) * S * 0.03 }, { opacity: k2, order: 13 })
  pill(b, wstr(b.v, 'resLabel', '成片'), res.x - res.w / 2 + inset, res.y + res.h / 2 - inset - ps * 0.75, { size: ps, fill: rgba(L.accent2), color: '#ffffff', opacity: k2, order: 34 })
  // 时间线回放：深色框正好是录屏的比例（不裁），宽度和上面对齐
  recPanel(b, s.tl, { ...tlBox, y: tlBox.y - (1 - k(0.24)) * S * 0.03 }, k(0.24), 12, 'fit')
}

// ── 分镜 9：小结表（念到谁谁那一行亮） ────────────────────────────────

function secondsOf(raw: string): number {
  const s = raw.replace(/\s+/g, '')
  const h = /(\d+(?:\.\d+)?)(?:小时|h)/i.exec(s)
  const m = /(\d+(?:\.\d+)?)(?:分|min|m(?!s))/i.exec(s)
  const sec2 = /(\d+(?:\.\d+)?)(?:秒|s)/i.exec(s)
  if (h || m || sec2) return (h ? Number(h[1]) * 3600 : 0) + (m ? Number(m[1]) * 60 : 0) + (sec2 ? Number(sec2[1]) : 0)
  const c = /^(\d+):(\d{1,2})$/.exec(s)
  if (c) return Number(c[1]) * 60 + Number(c[2])
  const n = Number(s)
  return Number.isFinite(n) && s ? n : Number.NaN
}
function costOf(raw: string): number {
  if (/免费|free/i.test(raw)) return 0
  const m = /(\d+(?:\.\d+)?)/.exec(raw)
  return m ? Number(m[1]) : Number.NaN
}
const SUM_COLS: Array<[keyof ArenaModel, string]> = [
  ['time', '总用时'],
  ['calls', '调用'],
  ['tokens', 'Token'],
  ['cost', '费用']
]
/** 最快 / 最省：并列最小的都标；人人一样（比如都免费）就不标 */
function bestOf(vals: number[]): Set<number> {
  const ok = vals.filter((v2) => Number.isFinite(v2))
  if (ok.length < 2) return new Set()
  const lo = Math.min(...ok)
  const hits = vals.flatMap((v2, i) => (v2 === lo ? [i] : []))
  return hits.length === ok.length ? new Set() : new Set(hits)
}

function drawSummary(b: Build, s: Extract<ArenaScene, { k: 'summary' }>, cell: Cell): void {
  const L = b.look
  const { S, land } = L
  const t = b.t
  const n = b.models.length
  const trans = clamp(wnum(b.v, 'transSec', 0.9), 0.3, 2.5)
  const k = easeOut(seg(t, s.t0 + trans * 0.3, s.t0 + trans + 0.3))
  const [tx, ty] = at(cell, L, land ? 0.1 : 0.118, land ? 0.15 : 0.197)
  text(b, wstr(b.v, 'sumTitle', '测评小结'), { size: S * (land ? 0.064 : 0.072), weight: 900, color: L.ink, maxW: L.W * 0.7 }, tx, ty + (1 - k) * S * 0.02, 'lc', { opacity: k, order: 30 })
  const tb = land ? box(cell, L, 0.1, 0.26, 0.9, 0.82) : box(cell, L, 0.097, 0.31, 0.903, 0.8)
  const headH = Math.min(L.H * (land ? 0.1 : 0.077), tb.h * 0.2)
  // 模型少时每行更高（两个模型时表格不缩在上半截）
  const rowCap = L.H * (land ? (n <= 2 ? 0.2 : 0.16) : n <= 2 ? 0.15 : 0.12)
  const rowH = Math.min(rowCap, (tb.h - headH) / Math.max(1, n))
  const tableH = headH + rowH * n
  const top = tb.y + tb.h / 2
  const left = tb.x - tb.w / 2
  const right = tb.x + tb.w / 2
  const c0 = tb.w * 0.2
  // 「总用时」一栏宽一点（「15 分 1 秒」比数字长）
  const colWs = SUM_COLS.map(([key]) => (key === 'time' ? 1.45 : 1))
  const unitW = (tb.w - c0) / colWs.reduce((a2, c) => a2 + c, 0)
  const colX = (j: number): number => left + c0 + unitW * colWs.slice(0, j).reduce((a2, c) => a2 + c, 0)
  const colW = (j: number): number => unitW * colWs[j]
  const r = S * 0.024
  shadowOf(b, tb.x, top - tableH / 2, tb.w, tableH, { radius: r, order: 14, opacity: k }, 0.6)
  push(b, { kind: 'panel', x: tb.x, y: top - tableH / 2, w: tb.w, h: tableH, fill: rgba(L.cardColor), radius: r, border: Math.max(1.5, S * 0.0018), borderColor: rgba(L.line), opacity: k, order: 14 })
  push(b, { kind: 'panel', x: tb.x, y: top - headH / 2, w: tb.w - 2, h: headH - 2, fill: rgba(L.soft), radius: r * 0.8, opacity: k, order: 14.2 })
  push(b, { kind: 'panel', x: tb.x, y: top - headH + r / 2, w: tb.w - 2, h: r, fill: rgba(L.soft), opacity: k, order: 14.2 })
  SUM_COLS.forEach(([, label], j) => {
    const cx = colX(j) + colW(j) / 2
    text(b, label, { size: S * 0.032, weight: 800, color: L.ink, maxW: colW(j) * 0.92, shrink: true }, cx, top - headH / 2, 'cc', { opacity: k, order: 30 })
  })
  // 表格线
  hline(b, left, right, top - headH, { opacity: k, order: 16 })
  for (let i = 1; i < n; i += 1) hline(b, left, right, top - headH - rowH * i, { opacity: k, order: 16 })
  for (let j = 0; j < SUM_COLS.length; j += 1) vline(b, colX(j), top, top - tableH, { opacity: k, order: 16 })
  const fastest = bestOf(b.models.map((m) => secondsOf(m.time)))
  const cheapest = bestOf(b.models.map((m) => costOf(m.cost)))
  // 高亮：最近一次念到的那一行（念到下一位时换过去）
  const said = s.hl.filter((h) => t >= h.t).sort((p, q) => q.t - p.t)[0]
  for (let i = 0; i < n; i += 1) {
    const cy = top - headH - rowH * (i + 0.5)
    const rk = easeOut(seg(t, s.t0 + trans + 0.1 + i * 0.15, s.t0 + trans + 0.55 + i * 0.15))
    if (rk <= 0.01) continue
    if (said?.i === i) {
      const hk = easeOut(seg(t, said.t, said.t + 0.3))
      push(b, { kind: 'panel', x: tb.x, y: cy, w: tb.w - 3, h: rowH - 3, fill: rgba(L.hl), opacity: hk * rk, order: 15, ...(i === n - 1 ? { radius: r * 0.5 } : {}) })
    }
    const m = b.models[i]
    logo(b, i, left + c0 / 2 + (1 - rk) * S * 0.03, cy, Math.min(c0 * 0.66, rowH * 0.66) * L.logoK, { opacity: rk, order: 22 })
    SUM_COLS.forEach(([key], j) => {
      const cx = colX(j) + colW(j) / 2
      const tag = j === 0 && fastest.has(i) ? '最快' : j === 3 && cheapest.has(i) ? '最省' : ''
      // 有「最快 / 最省」小标签时数字往下让一点，标签在上面
      const vy = tag ? cy - rowH * 0.08 : cy
      text(b, String(m[key]), { size: S * 0.036, weight: 800, color: L.ink, maxW: colW(j) * 0.88, shrink: true }, cx + (1 - rk) * S * 0.03, vy, 'cc', { opacity: rk, order: 30 })
      if (tag) pill(b, tag, cx, cy + rowH * 0.24, { size: S * 0.02, fill: rgba(j === 0 ? L.accent : L.accent2), color: '#ffffff', anchor: 'cc', opacity: rk, order: 32 })
    })
  }
}

// ── 分镜 10、11：同屏对比（从左到右轮流放一段原声）+ 结尾问询打分 ─────

type WallSlot = { x: number; y: number; w: number; h: number; pillY: number; logoY: number; ls: number }
/** 一排成片的框；ask 0 = 同屏对比的位置，1 = 结尾问询（整排上移缩小，下面腾出打分框） */
function wallBoxes(b: Build, cell: Cell, aspect: number, ask: number): WallSlot[] {
  const L = b.look
  const n = Math.max(1, b.models.length)
  // 横屏：同屏对比时成片放大些；结尾问询时让出上面的问题（不压卡片内描边）和下面的打分框
  const v0 = lerp(L.land ? 0.19 : 0.302, L.land ? 0.25 : 0.247, ask)
  const v1 = lerp(L.land ? 0.74 : 0.664, L.land ? 0.62 : 0.562, ask)
  const [ux0, ux1] = L.land ? [0.15, 0.85] : [0.09, 0.91]
  const rowW = (ux1 - ux0) * L.W
  const gap = L.S * 0.012
  const hMax = (v1 - v0) * L.H
  const colW = (rowW - gap * (n - 1)) / n
  // 每一格按成片的比例（不裁画面）
  const [w, h] = fitBox(colW, hMax, aspect)
  const gap2 = n > 1 ? Math.min((rowW - n * w) / (n - 1), w * 0.15 + gap) : 0
  const [cx, cy] = at(cell, L, (ux0 + ux1) / 2, (v0 + v1) / 2)
  const ls = Math.min(L.S * (L.land ? 0.1 : 0.13), w * 0.5) * L.logoK
  // 编号胶囊在成片框上面，留出一点空（轮到的那条会放大 4%，也不压到它）
  const pillY = cy + h / 2 + L.S * 0.07
  const logoY = at(cell, L, 0.5, lerp(L.land ? 0.835 : 0.735, L.land ? 0.685 : 0.64, ask))[1]
  return Array.from({ length: n }, (_, i) => ({ x: cx + (i - (n - 1) / 2) * (w + gap2), y: cy, w, h, pillY, logoY, ls }))
}

function drawWall(b: Build, s: Extract<ArenaScene, { k: 'wall' }> | Extract<ArenaScene, { k: 'ask' }>, cell: Cell, askScene: Extract<ArenaScene, { k: 'ask' }> | null, turns: ArenaTurn[]): void {
  const L = b.look
  const { S, W } = L
  const t = b.t
  const n = b.models.length
  const trans = clamp(wnum(b.v, 'transSec', 0.9), 0.3, 2.5)
  const ask = askScene ? easeInOut(seg(t, askScene.t0, askScene.t0 + 0.8)) : 0
  const aspect = arOf(b, s.res[0] ?? '', 9 / 16)
  const slots = wallBoxes(b, cell, aspect, ask)
  const k = easeOut(seg(t, s.t0 + trans * 0.3, s.t0 + trans + 0.3))
  const active = askScene && t >= askScene.t0 ? undefined : turns.find((u) => t >= u.t0 && t < u.t1)
  const dimAll = clamp(wnum(b.v, 'wallDim', 0.45), 0, 0.9)
  const wallTitle = wstr(b.v, 'wallTitle', '')
  if (wallTitle) {
    const [tx, ty] = at(cell, L, 0.5, L.land ? 0.1 : 0.16)
    text(b, wallTitle, { size: S * 0.05, weight: 900, color: L.ink, maxW: W * 0.8 }, tx, ty, 'cc', { opacity: k * (1 - ask), order: 30 })
  }
  slots.forEach((sl, i) => {
    const kk = easeOut(seg(t, s.t0 + trans * 0.3 + i * 0.1, s.t0 + trans + 0.3 + i * 0.1))
    const on = active?.i === i
    // 轮到的那条：取带声音的那一段（画面和声音对得上），放大一点、描主强调色边，别的压暗
    const focus = active ? easeOut(seg(t, active.t0, active.t0 + 0.35)) * (1 - seg(t, active.t1 - 0.25, active.t1)) : 0
    const slot = on && active?.slot ? active.slot : s.res[i] ?? ''
    const sc = on ? 1 + 0.04 * focus : 1 - 0.02 * focus
    // 和第一条比例不同的成片在自己那一格里按比例放（不裁）
    const bx = fitIn({ x: sl.x, y: sl.y - (1 - kk) * S * 0.04, w: sl.w * sc, h: sl.h * sc }, arOf(b, slot, aspect))
    media(b, slot, bx, { opacity: kk, order: on ? 15 : 13, dim: on ? 0 : dimAll * focus, ...(on ? { border: Math.max(2, S * 0.005) * focus, borderColor: rgba(L.accent) } : {}) })
    if (on && focus > 0.01) {
      // 右上角喇叭 + 底下这一段放到哪了
      const d = S * 0.05
      push(b, { kind: 'panel', x: bx.x + bx.w / 2 - d * 0.8, y: bx.y + bx.h / 2 - d * 0.8, w: d, h: d, fill: rgba(L.accent), radius: d / 2, opacity: focus * kk, order: 17 })
      icon(b, 'speaker', '#ffffff', bx.x + bx.w / 2 - d * 0.8, bx.y + bx.h / 2 - d * 0.8, d * 0.58, { opacity: focus * kk, order: 18 })
      const p = seg(t, active!.t0, active!.t1)
      const bh = Math.max(4, S * 0.008)
      push(b, { kind: 'panel', x: bx.x - bx.w / 2 + (bx.w * p) / 2, y: bx.y - bx.h / 2 - S * 0.018, w: bx.w * p, h: bh, fill: rgba(L.accent), radius: bh / 2, opacity: focus * kk, order: 17 })
    }
    // 编号胶囊（结尾问询时收起，换成打分框里的编号）
    pill(b, String.fromCharCode(65 + i), sl.x, sl.pillY, { size: S * 0.034, fill: rgba(i % 2 ? L.accent2 : L.accent), color: '#ffffff', anchor: 'cc', minW: S * 0.105, opacity: kk * (1 - ask), order: 34 })
    logo(b, i, sl.x, sl.logoY - (1 - kk) * S * 0.03, sl.ls, { opacity: kk, order: 22 })
  })
  if (!askScene || ask <= 0) return
  // 结尾问询：大字问题 + 打分框（每条一栏，和上面的成片对齐）
  const [qx, qy] = at(cell, L, 0.5, L.land ? 0.15 : 0.172)
  text(b, wstr(b.v, 'question', ''), { size: S * (L.land ? 0.06 : 0.066), weight: 900, color: L.ink, maxW: W * 0.88, lines: 2, align: 'center' }, qx, qy + (1 - ask) * S * 0.03, 'cc', { opacity: ask, order: 50 })
  const rk = easeOut(seg(t, askScene.t0 + 0.5, askScene.t0 + 1.1))
  if (rk <= 0.01) return
  const rb = L.land ? box(cell, L, 0.15, 0.75, 0.85, 0.86) : box(cell, L, 0.093, 0.737, 0.907, 0.835)
  push(b, { kind: 'panel', x: rb.x, y: rb.y - (1 - rk) * S * 0.02, w: rb.w, h: rb.h, fill: rgba(L.soft), radius: S * 0.03, border: Math.max(1.5, S * 0.002), borderColor: rgba(L.line), opacity: rk, order: 40 })
  const stars = Math.round(clamp(wnum(b.v, 'stars', 5), 3, 10))
  const starOn = wstr(b.v, 'starColor', '#FFB020')
  slots.forEach((sl, i) => {
    // 这一栏的左右边界：相邻两条成片的中点
    const xl = i ? (slots[i - 1].x + sl.x) / 2 : rb.x - rb.w / 2
    const xr = i < n - 1 ? (slots[i + 1].x + sl.x) / 2 : rb.x + rb.w / 2
    if (i) vline(b, xl, rb.y - rb.h * 0.32, rb.y + rb.h * 0.32, { opacity: rk, order: 41 })
    const colW = xr - xl
    const ps = Math.min(S * 0.03, colW * 0.12)
    const tag = textTex(String.fromCharCode(65 + i), { size: ps * L.ts, weight: 800, color: '#ffffff' })
    const pw = tag.w + ps * 1.1
    const sz = Math.min(S * 0.042, (colW * 0.86 - pw - S * 0.012) / (stars * 1.12))
    const total = pw + S * 0.012 + stars * sz * 1.12
    const x0 = (xl + xr) / 2 - total / 2
    pill(b, String.fromCharCode(65 + i), x0, rb.y, { size: ps, fill: rgba(i % 2 ? L.accent2 : L.accent), color: '#ffffff', opacity: rk, order: 42 })
    // 星星一颗颗亮起再一起熄掉，一栏接一栏（提示观众给每一条打分）
    const cycle = 2.6
    const local = (((t - askScene.t0 - 1.2 - i * 0.45) % cycle) + cycle) % cycle
    const lit = t < askScene.t0 + 1.2 + i * 0.45 ? -1 : Math.floor((local / cycle) * (stars + 3)) - 1
    for (let j = 0; j < stars; j += 1) {
      const sx = x0 + pw + S * 0.012 + sz * 1.12 * (j + 0.5)
      const on = j <= lit && lit < stars
      icon(b, on ? 'starFill' : 'star', on ? starOn : L.muted, sx, rb.y, sz, { opacity: rk * (on ? 1 : 0.55), order: 42 })
    }
  })
}

// ── 主播小窗（不随镜头动） ─────────────────────────────────────────────

function drawHost(b: Build): void {
  const t = b.t
  const pieces = b.plan.hosts ?? []
  if (!pieces.length) return
  // 这一刻在播哪一段；两段之间（原声段）用最近的那一段（小窗本来就收着）
  const slot = (pieces.find((p) => t >= p.t0 && t < p.t1) ?? pieces.reduce((best, p) => (Math.abs(p.t1 - t) < Math.abs(best.t1 - t) ? p : best), pieces[0])).slot
  const { S, W, H } = b.look
  // 原声段（原片前 30 秒、成片整条、同屏对比）收起，前后 0.3 秒淡入淡出
  let k = 1
  for (const [a, z] of b.plan.hostHide ?? []) k = Math.min(k, 1 - Math.min(seg(t, a - 0.3, a), 1 - seg(t, z, z + 0.3)))
  if (k <= 0.01) return
  const size = clamp(wnum(b.v, 'hostSize', 0.22), 0.12, 0.45) * S
  const [w, h] = fitBox(size, size * 1.35, arOf(b, slot, 3 / 4))
  const m = S * 0.03 + b.look.cardMargin * S
  const corner = wstr(b.v, 'hostCorner', 'bl')
  const x = corner.endsWith('r') ? W - m - w : m
  const safeBottom = wstr(b.v, 'reviewStyle', 'cards') === 'paperRoute' ? (1 - wnum(b.v, 'paperCaptionY', .874)) * H + S * .06 : m
  const y = corner.startsWith('t') ? m : H - safeBottom - h
  const token = wstr(b.v, slot, '')
  const src = token ? b.image(token) : null
  push(b, { kind: 'panel', hud: true, x, y, w, h, src, key: `live:${slot}`, live: true, fill: rgba(b.look.soft), radius: S * 0.03, border: Math.max(2, S * 0.004), borderColor: [1, 1, 1, 1], opacity: k, order: 95 })
}

// ── 每帧 ──────────────────────────────────────────────────────────────

function lookOf(work: HTMLCanvasElement, v: MotionValues): Look {
  const { W, H, S, land } = frameOf(work)
  const k = S / 1080
  return {
    W,
    H,
    S,
    land,
    ink: wstr(v, 'ink', '#111318'),
    muted: wstr(v, 'muted', '#6B7080'),
    accent: wstr(v, 'accent', '#1554F5'),
    accent2: wstr(v, 'accent2', '#FF6A13'),
    line: wstr(v, 'line', '#D5D8DF'),
    soft: wstr(v, 'soft', '#F0F1F4'),
    hl: wstr(v, 'hlColor', '#DFE8FF'),
    cardColor: wstr(v, 'cardColor', '#FFFFFF'),
    cardEdge: wstr(v, 'cardEdge', '#1E2026'),
    cardEdgeW: clamp(wnum(v, 'cardEdgeW', 2.5), 0, 8) * k,
    cardInset: clamp(wnum(v, 'cardInset', 20), 4, 60) * k,
    cardR: clamp(wnum(v, 'cardRadius', 58), 0, 120) * k,
    cardMargin: clamp(wnum(v, 'cardMargin', 0.05), 0, 0.12),
    panelR: clamp(wnum(v, 'panelRadius', 24), 0, 60) * k,
    shadow: clamp(wnum(v, 'shadow', 0.35), 0, 1),
    glassWhite: clamp(wnum(v, 'glassWhite', 0.62), 0, 1),
    logoK: clamp(wnum(v, 'logoSize', 1), 0.5, 1.8),
    ts: clamp(wnum(v, 'textScale', 1), 0.6, 1.6),
    cursor: boolParam(v, 'cursor', true)
  }
}

function bgOf(v: MotionValues, t: number): ArenaBg {
  return {
    mode: BG_MODE[wstr(v, 'bg', 'black')] ?? 0,
    color: hexRgb(wstr(v, 'bgColor', '#15171C')),
    line: hexRgb(wstr(v, 'bgLine', '#ffffff')),
    accent: hexRgb(wstr(v, 'accent', '#1554F5')),
    density: clamp(wnum(v, 'bgDensity', 1), 0.3, 3),
    opacity: clamp(wnum(v, 'bgOpacity', 0.18), 0, 1),
    speed: clamp(wnum(v, 'bgSpeed', 1), 0, 3),
    parallax: clamp(wnum(v, 'bgParallax', 1), 0, 2),
    time: t
  }
}

/** 这一帧要画哪几格：当前这格，移镜时加上一格（结尾问询和同屏对比同一张卡） */
function drawScenes(b: Build): void {
  const { plan, cells, t } = b
  const k = sceneIndex(plan, t)
  const trans = clamp(wnum(b.v, 'transSec', 0.9), 0.3, 2.5)
  const list = new Set<number>([k])
  if (k > 0 && t < plan.scenes[k].t0 + trans + 0.3) list.add(k - 1)
  for (const i of [...list].sort((a, z) => a - z)) {
    if(b.tracker)b.tracker.scope=String(i)
    const s = plan.scenes[i]
    const cell = cells[i]
    const prev = plan.scenes[i - 1]
    const next = plan.scenes[i + 1]
    // 同屏对比和结尾问询在同一张卡上：卡片只画一次
    if (!(s.k === 'ask' && prev?.k === 'wall') && !(s.k === 'wall' && next?.k === 'ask' && t >= next.t0)) card(b, cell)
    const vr = variantOf(b.v, s.k)
    if (s.k === 'open') (vr === 'ring' ? drawOpen(b, s, cell, next) : OPEN_VARIANTS[vr]?.draw(b, s, cell, next))
    else if (s.k === 'tools') (vr === 'cards' ? drawTools(b, s, cell, next) : TOOLS_VARIANTS[vr]?.draw(b, s, cell, next))
    else if (s.k === 'intro') (vr === 'list' ? drawIntro(b, s, cell, prev, cells[i - 1]) : INTRO_VARIANTS[vr]?.draw(b, s, cell, prev, cells[i - 1]))
    else if (s.k === 'source') (vr === 'stack' ? drawSource(b, s, cell) : SOURCE_VARIANTS[vr]?.draw(b, s, cell))
    else if (s.k === 'prompt') (vr === 'column' ? drawPrompt(b, s, cell) : PROMPT_VARIANTS[vr]?.draw(b, s, cell))
    else if (s.k === 'run') (vr === 'stack' ? drawRun(b, s, cell) : RUN_VARIANTS[vr]?.draw(b, s, cell))
    else if (s.k === 'result') (vr === 'split' ? drawResult(b, s, cell) : RESULT_VARIANTS[vr]?.draw(b, s, cell))
    else if (s.k === 'summary') (vr === 'table' ? drawSummary(b, s, cell) : SUMMARY_VARIANTS[vr]?.draw(b, s, cell))
    else if (s.k === 'wall') {
      if (next?.k === 'ask' && t >= next.t0) continue
      drawWallAs(b, s, cell, s.turns ?? [])
    } else if (s.k === 'ask') {
      const wall = prev?.k === 'wall' ? prev : null
      if (wall) card(b, cell)
      const va = vr
      const vw = variantOf(b.v, 'wall')
      if (va === 'stars' && (vw === 'row' || !wall)) {
        drawWall(b, wall ? { ...s, t0: wall.t0 } : s, cell, s, wall?.turns ?? [])
        continue
      }
      // 同屏对比和结尾问询用的呈现方式不一样：前 0.6 秒同屏对比那一版淡出、结尾问询这一版淡入
      const f = wall ? easeInOut(seg(t, s.t0, s.t0 + 0.6)) : 1
      if (wall && f < 1) {
        const at0 = b.q.length
        drawWallAs(b, wall, cell, wall.turns ?? [])
        fadeFrom(b, at0, 1 - f)
      }
      const at1 = b.q.length
      if (va === 'stars') drawWall(b, wall ? { ...s, t0: wall.t0 } : s, cell, s, [])
      else ASK_VARIANTS[va]?.draw(b, s, cell, wall)
      fadeFrom(b, at1, f)
    }
  }
}

/** 同屏对比按选的呈现方式画（没到结尾问询时） */
function drawWallAs(b: Build, s: Extract<ArenaScene, { k: 'wall' }>, cell: Cell, turns: ArenaTurn[]): void {
  const vw = variantOf(b.v, 'wall')
  if (vw === 'row') drawWall(b, s, cell, null, turns)
  else WALL_VARIANTS[vw]?.draw(b, s, cell, turns)
}

/** 每个分镜选的是第几种呈现方式（参数 vOpen…；没有这一种时用默认） */
const VARIANT_KEY: Record<ArenaScene['k'], [string, string, Record<string, unknown>]> = {
  open: ['vOpen', 'ring', OPEN_VARIANTS],
  tools: ['vTools', 'cards', TOOLS_VARIANTS],
  intro: ['vIntro', 'list', INTRO_VARIANTS],
  source: ['vSource', 'stack', SOURCE_VARIANTS],
  prompt: ['vPrompt', 'column', PROMPT_VARIANTS],
  run: ['vRun', 'stack', RUN_VARIANTS],
  result: ['vResult', 'split', RESULT_VARIANTS],
  summary: ['vSummary', 'table', SUMMARY_VARIANTS],
  wall: ['vWall', 'row', WALL_VARIANTS],
  ask: ['vAsk', 'stars', ASK_VARIANTS]
}
function variantOf(v: MotionValues, k: ArenaScene['k']): string {
  const [key, def, table] = VARIANT_KEY[k]
  const id = wstr(v, key, def)
  return id === def || id in table ? id : def
}

function arenaContext(work:HTMLCanvasElement,v:MotionValues,duration:number,image:ImageFn) {
  const look = lookOf(work,v)
  const models=parseArenaModels(wstr(v,'models',DEMO_MODELS))
  if(!models.length)models.push(...parseArenaModels(DEMO_MODELS))
  const plan=parseArenaPlan(wstr(v,'plan',''))??demoArenaPlan(Math.max(1,duration),models.length)
  const cells=cellsOf(plan,look.W,look.H)
  return {look,v,models,image,plan,cells}
}

type ArenaContext=ReturnType<typeof arenaContext>

function arenaFrame(context:ArenaContext,t:number,dt:number,track:boolean) {
  const {look,v,plan,cells}=context
  const b:Build={...context,t,q:[],tracker:track?{scope:'0',counts:new Map()}:undefined}
  const paper=wstr(v,'reviewStyle','cards')==='paperRoute'?drawPaperRoute(b,KIT):null
  const camera=(sec:number)=>paper?paper.camera(sec):cameraAt(plan,cells,sec,v,look)
  const cam=camera(t)
  const c1=camera(t+dt/2)
  const c0=camera(Math.max(0,t-dt/2))
  const mb=clamp(wnum(v,'motionBlur',.6),0,1)*.5
  const blurDir:[number,number]=[(c1.x-c0.x)*cam.zoom*mb,(c1.y-c0.y)*cam.zoom*mb]
  if(!paper)drawScenes(b)
  if(b.tracker)b.tracker.scope='host'
  drawHost(b)
  return {W:look.W,H:look.H,cam,blurDir,bg:paper?.bg??bgOf(v,t),
    glassBlur:clamp(wnum(v,'glassBlur',24),0,80)*(look.S/1080),quads:b.q}
}

export function arenaElements(v:MotionValues,frames:number,fps:number,width:number,height:number) {
  const work=document.createElement('canvas')
  work.width=width
  work.height=height
  const image=document.createElement('canvas')
  image.width=16
  image.height=9
  const context=arenaContext(work,v,frames/fps,key=>key?image:null)
  const capture=new ArenaCapture(context.plan)
  // Enumerate the actual schedule, including the brief transitions between
  // cards. No WebGL context, video decoder or frame buffer is opened here.
  try{
    for(let frame=0;frame<frames;frame++){
      const view=arenaFrame(context,(frame+.5)/fps,1/fps,true)
      capture.record(view.quads,frame)
    }
    return capture.elements()
  }finally{
    work.width=work.height=image.width=image.height=0
  }
}

const paintArena: Eb3Painter = (work, ctx, _box, item, v, tools) => {
  const t=timeOf(item)
  const context=arenaContext(work,v,item.duration??60,tools.image)
  const dt=Math.max(1/120,item.frameSec??1/30)
  const tracked=typeof v.__objectState==='string'&&v.__objectState.includes('"ar-')
  const build=(time:number)=>arenaFrame(context,time,dt,tracked)
  const out=renderArena(tracked?mixArenaFrames({...v,__sampleCenter:(item.frameSec??0)/2},t,build):build(t))
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalAlpha = 1
  ctx.globalCompositeOperation = 'source-over'
  if (out) ctx.drawImage(out, 0, 0, work.width, work.height)
  else {
    ctx.fillStyle = wstr(v, 'bgColor', '#15171C')
    ctx.fillRect(0, 0, work.width, work.height)
  }
  ctx.restore()
}

export function disposeArena(): void {
  textCache.clear()
  logoFallback.clear()
  iconCache.clear()
  disposeArenaGl()
}

export const EB7A_PAINTERS: Record<string, Eb3Painter> = { [ARENA_ID]: paintArena }

/** 给各分镜其余呈现方式（fxEb7ArenaV1/V2/V3.ts）用的画法基本件 */
const KIT = {
  openLogoPos,
  handoffLogoPos,
  push,
  shadowOf,
  media,
  arOf,
  fitIn,
  fitBox,
  box,
  at,
  text,
  textTex,
  typedRows,
  pill,
  hline,
  vline,
  logo,
  logoSrc,
  glassCard,
  cursor,
  icon,
  title,
  barTitle,
  recPanel,
  drawBoard,
  introGeom,
  cardRect,
  sourceAspect,
  sourcePush,
  wallBoxes,
  secondsOf,
  costOf,
  bestOf,
  SUM_COLS,
  clamp,
  c01,
  lerp,
  seg,
  easeInOut,
  easeOut,
  backOut,
  bump,
  rgba,
  hexRgb,
  wstr,
  wnum,
  boolParam,
  SANS
}
export type ArenaKit = typeof KIT
installArenaKit(KIT)

/** 效果面板缩略图：深灰底 + 白色圆角卡片 + 三张正面的成片卡 */
export function paintEb7aThumb(ctx: Ctx, id: string, width: number, height: number): boolean {
  if (id !== ARENA_ID) return false
  const W = width
  const H = height
  const S = Math.min(W, H)
  ctx.fillStyle = '#15171C'
  ctx.fillRect(0, 0, W, H)
  ctx.fillStyle = '#ffffff'
  ctx.beginPath()
  ctx.roundRect(W * 0.08, H * 0.06, W * 0.84, H * 0.88, S * 0.08)
  ctx.fill()
  ctx.strokeStyle = '#1E2026'
  ctx.lineWidth = Math.max(1, S * 0.008)
  ctx.beginPath()
  ctx.roundRect(W * 0.1, H * 0.085, W * 0.8, H * 0.83, S * 0.065)
  ctx.stroke()
  const tones = ['#C9B7A6', '#B8A390', '#C9B7A6']
  tones.forEach((c, i) => {
    const cw = S * (i === 1 ? 0.26 : 0.2)
    const ch = cw * 1.6
    const x = W * (0.3 + i * 0.2) - cw / 2
    const y = H * 0.56 - ch / 2
    ctx.fillStyle = '#ffffff'
    ctx.strokeStyle = '#D5D8DF'
    ctx.beginPath()
    ctx.roundRect(x, y, cw, ch, S * 0.02)
    ctx.fill()
    ctx.stroke()
    ctx.fillStyle = c
    ctx.fillRect(x + cw * 0.06, y + cw * 0.06, cw * 0.88, ch * 0.72)
  })
  ctx.fillStyle = '#111318'
  ctx.font = `900 ${Math.round(S * 0.1)}px ${SANS}`
  ctx.textAlign = 'center'
  ctx.fillText('AI 剪辑大测评', W / 2, H * 0.24)
  return true
}
