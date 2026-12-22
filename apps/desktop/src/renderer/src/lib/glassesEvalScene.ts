/**
 * 黑框眼镜球 · 风格2「AI 剪辑大测评」的 3D合成节点图（make_glasses_ball_style2 用，见 glassesEvalTools.ts）。
 *
 * 场景同风格1（白色影棚办公室），左边换成立式竖屏（放原片 / 成片 / 排行截图 / 数据页），笔记本屏幕放剪辑过程录屏和提示词；
 * 测评的东西做成独立的 3D 物件，按分镜弹出、收起：
 *   3D 标题横幅（开场）· 两张工具卡（工具介绍）· 每位一枚奖牌（选手登场排开 → 小结时飞到数据柱顶 → 颁奖时落到领奖台）·
 *   每位一张选手卡（模型介绍）· 头顶评分牌（点评）· 数据柱（小结）· 领奖台 + 奖杯（颁奖）。
 * 每个镜头按物件的包围盒和画面比例算（fitPoints），3:4 / 16:9 / 9:16 都框得住。分镜时间见 glassesEvalPlan.ts。
 */
import { OFFICE_CARD, OFFICE_PODIUM, type ModelAsset } from '@kb/preview-engine'
import type { Scene3dParam } from '@kb/project-schema'
import { secondsLike, type EvalTimingData } from './evalTiming'
import { GLASSES_BALL_HOST } from './glassesBallSkill'
import { rankByScore, scoreText, type EvalLayout, type EvalReview, type EvalSeg } from './glassesEvalPlan'
import {
  BALL_AT,
  DISPLAYS,
  OFFICE_BOXES,
  OFFICE_PROP_FILE,
  buildGlassesOfficeGraph,
  buildPicture,
  fitPoints,
  officeKeys,
  rectCorners,
  type OfficeBeat,
  type OfficeBuilt,
  type OfficeCam,
  type OfficeEmotion,
  type OfficeGesture,
  type OfficeItem,
  type OfficeKey,
  type Pose,
  type ScreenLayer,
  type ScreenPicture,
  type Vec3
} from './glassesOfficeScene'
import { buildModelImport } from './scene3dModelBuild'
import { setParam } from './scene3dGraph'

export type EvalProp = keyof typeof OFFICE_PROP_FILE
/** 3D合成内部时间线上的一条画面轨：id + 素材宽 / 高 */
export type EvalTrack = { id: string; aspect: number }

export type EvalSceneInput = {
  fps: number
  width: number
  height: number
  layout: EvalLayout
  assets: Record<OfficeItem, ModelAsset>
  props: Partial<Record<EvalProp, ModelAsset>>
  models: EvalTimingData[]
  reviews: EvalReview[]
  texts: {
    title: string
    topic: string
    duration: string
    aspect: string
    prompt: string
    board: string
    client: string
    tools: Array<{ name: string; desc: string; points: string[] }>
    /** 主持人的名字（竖屏上的「××打分」「××的排名」；默认小讲师） */
    host?: string
  }
  /** 内部时间线上的画面轨（没有的是 null / 空）：原片、成片、两路录屏、时间线回放、排行截图、AI 客户端的第一帧、每位的 logo、工具图标 */
  tracks: {
    source: EvalTrack | null
    result: EvalTrack | null
    recA: EvalTrack | null
    recB: EvalTrack | null
    tl: EvalTrack | null
    shot: EvalTrack | null
    clientStill: EvalTrack | null
    logos: Array<EvalTrack | null>
    toolIcons: Array<EvalTrack | null>
  }
  accent?: string
}

export type EvalBuilt = OfficeBuilt & {
  /** 3D 物件的根节点（返回给 AI 看） */
  propRoots: Record<string, string[]>
  /** 每个分镜的镜头（抓帧用） */
  segShots: Array<{ k: string; i: number; t0: number; t1: number; cam: OfficeCam }>
}

const PALETTE = ['#4b7bec', '#f39c3d', '#2ecc8f', '#e5527a', '#9b6cf0', '#20b8c9', '#f2c94c', '#8a96ab']
const LETTERS = 'ABCDEFGH'
const r1 = (v: number): number => Math.round(v * 10) / 10
const DEG = Math.PI / 180

// ── 3D 物件摆在哪（毫米） ──

/** 右边空地：选手卡、工具卡、数据柱轮流用 */
const CARD_AT: Vec3 = [1480, 1150, -380]
const CARD_YAW = -28
const TOOL_AT: Vec3[] = [
  [1180, 1100, -330],
  [2000, 1100, -170]
]
/** 3D 标题横幅：在角色后上方 */
const TITLE_AT: Vec3 = [0, 1680, -1150]
const TITLE_SCALE = OFFICE_CARD.titleScale
/** 评分牌：头顶 */
const SIGN_AT: Vec3 = [BALL_AT[0], 1470, BALL_AT[2] + 40]
const SIGN_SCALE = OFFICE_CARD.scoreScale
/** 领奖台：桌子前面 */
const PODIUM_AT: Vec3 = [0, 0, 1050]
const BAR_X0 = 1120
const BAR_STEP = 430
const BAR_Z = -220

const normal = (yaw: number): Vec3 => [Math.sin(yaw * DEG), 0, Math.cos(yaw * DEG)]
/** 卡片（展示卡按轴缩放后）的四个角 */
const cardCorners = (at: Vec3, yaw: number, sx = 1, sy = 1, margin = 60): Vec3[] =>
  rectCorners(at, normal(yaw), OFFICE_CARD.width * 1000 * sx + margin, OFFICE_CARD.height * 1000 * sy + margin)
/** 卡片正面画面的宽 / 高（按轴缩放后） */
const faceAspect = (sx = 1, sy = 1): number => (OFFICE_CARD.faceW * sx) / (OFFICE_CARD.faceH * sy)

const lineupAt = (k: number, n: number): Vec3 => [(k - (n - 1) / 2) * 460, 560, 820]
const barAt = (k: number): Vec3 => [BAR_X0 + k * BAR_STEP, 0, BAR_Z + k * 70]
const podiumSpot = (rank: number): Vec3 => [PODIUM_AT[0] + (OFFICE_PODIUM.x[rank] ?? 0) * 1000, (OFFICE_PODIUM.tops[rank] ?? 0.2) * 1000, PODIUM_AT[2]]

/** 弹出 / 收起：spans 里在（缩放 100，进场带一点过冲），外面 0 */
function popScale(fps: number, spans: Array<[number, number]>, base = 100, pop = 0.4): Scene3dParam {
  const list: OfficeKey[] = [[0, 0]]
  for (const [a, b] of spans) {
    list.push([Math.max(0, a - 0.02), 0, 'easeOut'], [a + pop * 0.7, base * 1.12, 'ease'], [a + pop, base, 'ease'], [Math.max(a + pop, b - 0.3), base, 'easeIn'], [b, 0, 'hold'])
  }
  return officeKeys(fps, list)
}

/** 用文字估一行能放几个字，按字数折成几行 */
function wrap(text: string, perLine: number, maxLines = 6): string[] {
  const out: string[] = []
  // 原文的换行照留（每位一条提示词时一位一段）
  for (const para of text.split(/\n+/)) {
    let line = ''
    for (const ch of para.replace(/\s+/g, ' ')) {
      line += ch
      const w = [...line].reduce((n, c) => n + (/[\x00-\xff]/.test(c) ? 0.55 : 1), 0)
      if (w >= perLine) {
        out.push(line.trim())
        line = ''
        if (out.length >= maxLines) return out
      }
    }
    if (line.trim()) out.push(line.trim())
    if (out.length >= maxLines) return out.slice(0, maxLines)
  }
  return out
}

/**
 * 一个分镜在屏幕上亮的那一段：两头各缩 0.3 秒（= 淡入淡出的时长），上一页淡完了下一页才淡进来，
 * 两页的字不会叠在一起（挨着的两段放同一个素材的会连成一段，见 spanOpacity）
 */
const segSpan = (s: EvalSeg): [number, number] => (s.t1 - s.t0 > 1.4 ? [s.t0 + 0.3, s.t1 - 0.3] : [s.t0, s.t1])

export function buildEvalGraph(input: EvalSceneInput): EvalBuilt {
  const { fps, layout, models, reviews } = input
  const host = input.texts.host || GLASSES_BALL_HOST
  const n = models.length
  const comp = { width: input.width, height: input.height }
  const aspect = input.width / input.height
  const accent = input.accent ?? '#3b6ff5'
  const segs = layout.segs
  const segsOf = (k: string): EvalSeg[] => segs.filter((s) => s.k === k)
  const seg1 = (k: string): EvalSeg | undefined => segs.find((s) => s.k === k)
  const T = input.tracks
  const color = (i: number): string => PALETTE[i % PALETTE.length] as string

  // ── 竖屏画面 ──
  const D = DISPLAYS.portrait
  const dAspect = D.w / D.h
  const top: ScreenLayer[] = []
  const media: ScreenLayer[] = []
  const under: ScreenLayer[] = []
  const text = (name: string, t: string, size: number, y: number, spans: Array<[number, number]>, o: Partial<Extract<ScreenLayer, { kind: 'text' }>> = {}): void => {
    if (t) top.push({ kind: 'text', name, text: t, size, y, spans, ...o })
  }
  const panel = (name: string, w: number, h: number, y: number, spans: Array<[number, number]>, c = '#ffffff', x = 0): void => {
    under.push({ kind: 'solid', name, color: c, w, h, x, y, spans })
  }
  {
    const s = seg1('open')
    if (s) {
      const sp = [segSpan(s)]
      text('开场 · 片名', input.texts.title, 0.13, -0.1, sp, { weight: '900' })
      text('开场 · 副标题', `同一段素材 · ${n} 个 AI 来剪`, 0.055, 0.04, sp, { color: '#4a5878' })
      text('开场 · 主题', input.texts.topic, 0.048, 0.13, sp, { color: '#6a7895', weight: '500' })
      panel('开场 · 色条', 0.5, 0.008, -0.015, sp, accent)
    }
  }
  {
    const s = seg1('hook')
    if (s) {
      const sp = [segSpan(s)]
      text('看点 · 标题', '本期看点', 0.095, -0.3, sp, { weight: '900' })
        ;['① 谁剪得最快', '② 谁花得最少', '③ 谁剪得最好'].forEach((t, k) => {
          const a = s.t0 + 0.4 + k * 0.5
          text(`看点 · 第 ${k + 1} 条`, t, 0.068, -0.1 + k * 0.15, [[a, segSpan(s)[1]]], { weight: '800' })
          panel(`看点 · 第 ${k + 1} 条底`, 0.84, 0.11, -0.1 + k * 0.15, [[a, segSpan(s)[1]]])
        })
    }
  }
  {
    const s = seg1('tools')
    if (s) {
      const sp = [segSpan(s)]
      text('工具 · 标题', '本期工具', 0.09, -0.2, sp, { weight: '900' })
      text('工具 · 名字', input.texts.tools.map((t) => t.name).join('\n×\n'), 0.07, 0.06, sp, { weight: '800', lineHeight: 1.5 })
    }
  }
  {
    const s = seg1('lineup')
    if (s) {
      text('选手 · 标题', '选手登场', 0.095, -0.34, [segSpan(s)], { weight: '900' })
      models.forEach((m, k) => {
        const a = s.t0 + 0.6 + k * 0.45
        text(`选手 · ${k + 1}`, `${LETTERS[k]}  ${m.model}`, 0.058, -0.14 + k * 0.12, [[a, segSpan(s)[1]]], { weight: '800', color: color(k) })
      })
    }
  }
  for (const s of segsOf('intro')) {
    const m = models[s.i]
    if (!m) continue
    const sp = [segSpan(s)]
    text(`介绍 ${s.i + 1} · 模型名`, m.model, 0.075, -0.41, sp, { weight: '900' })
    text(`介绍 ${s.i + 1} · 排行`, input.texts.board ? `${input.texts.board} 排名` : '排行', 0.04, -0.34, sp, { color: '#6a7895' })
    text(`介绍 ${s.i + 1} · 名次`, /未收录|—|^$/.test(m.rank) ? '未收录' : m.rank, 0.11, 0.3, sp, { weight: '900', color: accent })
  }
  if (T.shot) media.push({ kind: 'media', name: '排行截图', trackId: T.shot.id, aspect: T.shot.aspect, box: { w: 0.94, h: 0.5, y: -0.03 }, spans: segsOf('intro').map(segSpan) })
  {
    const s = seg1('rules')
    if (s) {
      text('规则 · 标题', '评分规则', 0.095, -0.34, [segSpan(s)], { weight: '900' })
        ;['用时 · 看数据', '调用次数 · 看数据', '花费 · 看数据', `成片 · ${host}打分（满分 10）`].forEach((t, k) => {
          const a = s.t0 + 0.5 + k * 0.45
          text(`规则 · 第 ${k + 1} 条`, t, k === 3 ? 0.05 : 0.058, -0.15 + k * 0.14, [[a, segSpan(s)[1]]], { weight: '800', color: k === 3 ? accent : '#1f2a44' })
          panel(`规则 · 第 ${k + 1} 条底`, 0.88, 0.1, -0.15 + k * 0.14, [[a, segSpan(s)[1]]])
        })
    }
  }
  {
    const spans = [...segsOf('source'), ...segsOf('sourcePlay')].map(segSpan)
    if (spans.length) {
      text('原片 · 标题', '原始视频', 0.06, -0.455, spans, { weight: '900' })
      text('原片 · 资料', `${input.texts.topic} · ${input.texts.duration} · ${input.texts.aspect}`, 0.034, 0.455, spans, { color: '#4a5878', weight: '600' })
      if (T.source) media.push({ kind: 'media', name: '原片', trackId: T.source.id, aspect: T.source.aspect, box: { w: 1, h: 0.84, y: 0 }, spans })
    }
  }
  {
    const s = seg1('prompt')
    if (s) {
      text('提示词 · 标题', '提示词', 0.085, -0.38, [segSpan(s)], { weight: '900' })
      wrap(input.texts.prompt, 14, 7).forEach((line, k, all) => {
        const a = s.t0 + 0.4 + ((s.t1 - s.t0 - 1.2) * k) / Math.max(1, all.length)
        text(`提示词 · 第 ${k + 1} 行`, line, 0.055, -0.22 + k * 0.085, [[a, segSpan(s)[1]]], { weight: '600' })
      })
    }
  }
  for (const s of segsOf('run')) {
    const m = models[s.i]
    if (!m) continue
    const sp = [segSpan(s)]
    text(`剪辑 ${s.i + 1} · 模型名`, `${LETTERS[s.i]} · ${m.model}`, 0.062, -0.44, sp, { weight: '900', color: color(s.i) })
    text(`剪辑 ${s.i + 1} · 状态`, `${input.texts.client}正在剪…`, 0.038, -0.375, sp, { color: '#6a7895' })
    const rows = [`用时 ${m.time}`, `调用 ${m.calls} 次`, `Token ${m.tokens}`, `费用 ${m.cost}`]
    rows.forEach((t, k) => {
      const a = s.t0 + 0.8 + k * 0.5
      text(`剪辑 ${s.i + 1} · ${t.split(' ')[0]}`, t, 0.056, 0.17 + k * 0.085, [[a, segSpan(s)[1]]], { weight: '800' })
    })
    under.push({ kind: 'solid', name: `剪辑 ${s.i + 1} · 进度`, color: color(s.i), w: 0.86, h: 0.016, y: 0.09, spans: sp, grow: [s.t0 + 0.5, s.t1 - 0.6] })
    panel(`剪辑 ${s.i + 1} · 进度槽`, 0.86, 0.016, 0.09, sp, '#d5dbe6')
  }
  if (T.recB) media.push({ kind: 'media', name: 'AI 客户端录屏', trackId: T.recB.id, aspect: T.recB.aspect, box: { w: 0.96, h: 0.4, y: -0.14 }, spans: segsOf('run').map(segSpan) })
  // 成片：整屏放；上面一条深色标签（编号 + 模型名）
  for (const s of [...segsOf('result'), ...segsOf('wall')]) {
    const m = models[s.i]
    if (!m) continue
    const sp = [segSpan(s)]
    text(`成片 ${s.k === 'wall' ? '回看' : ''}${s.i + 1} · 标签`, `${LETTERS[s.i]} · ${m.model}`, 0.042, -0.465, sp, { color: '#ffffff', weight: '800' })
  }
  {
    const spans = [...segsOf('result'), ...segsOf('wall')].map(segSpan)
    if (spans.length) top.push({ kind: 'solid', name: '成片 · 标签底', color: '#1d2027', w: 1, h: 0.07, y: -0.465, spans })
    if (T.result) media.push({ kind: 'media', name: '成片', trackId: T.result.id, aspect: T.result.aspect, box: { w: 1, h: 1 }, spans })
  }
  for (const s of segsOf('review')) {
    const r = reviews[s.i]
    const m = models[s.i]
    if (!r || !m) continue
    const sp = [segSpan(s)]
    text(`点评 ${s.i + 1} · 模型名`, `${LETTERS[s.i]} · ${m.model}`, 0.06, -0.36, sp, { weight: '900', color: color(s.i) })
    text(`点评 ${s.i + 1} · 分数`, `${scoreText(r.score)} 分`, 0.17, -0.16, sp, { weight: '900', color: accent })
    r.good.slice(0, 2).forEach((g, k) => text(`点评 ${s.i + 1} · 优点 ${k + 1}`, `＋ ${g}`, 0.048, 0.04 + k * 0.075, sp, { color: '#1f8a5a', weight: '700' }))
    r.bad.slice(0, 2).forEach((g, k) => text(`点评 ${s.i + 1} · 不足 ${k + 1}`, `－ ${g}`, 0.048, 0.2 + k * 0.075, sp, { color: '#c0473f', weight: '700' }))
  }
  {
    const s = seg1('summary')
    if (s) {
      const sp = [segSpan(s)]
      text('小结 · 标题', '数据小结', 0.09, -0.4, sp, { weight: '900' })
      models.forEach((m, k) => {
        const a = s.t0 + 0.6 + k * 0.5
        const y = -0.22 + k * Math.min(0.17, 0.62 / Math.max(1, n))
        text(`小结 · ${k + 1} · 名字`, `${LETTERS[k]} · ${m.model}`, 0.05, y - 0.025, [[a, segSpan(s)[1]]], { weight: '800', color: color(k) })
        text(`小结 · ${k + 1} · 数据`, `用时 ${m.time} · 调用 ${m.calls} 次 · 费用 ${m.cost}`, 0.034, y + 0.035, [[a, segSpan(s)[1]]], { color: '#4a5878', weight: '600' })
        panel(`小结 · ${k + 1} · 底`, 0.92, Math.min(0.15, 0.58 / Math.max(1, n)), y, [[a, segSpan(s)[1]]])
      })
    }
  }
  const order = rankByScore(models, reviews)
  {
    const s = seg1('verdict')
    if (s) {
      text('颁奖 · 标题', `${host}的排名`, 0.085, -0.38, [segSpan(s)], { weight: '900' })
      order.forEach((i, k) => {
        const a = s.t0 + 0.6 + (order.length - 1 - k) * 0.6
        const y = -0.2 + k * Math.min(0.13, 0.6 / Math.max(1, n))
        text(`颁奖 · 第 ${k + 1} 名`, `第 ${k + 1} 名  ${models[i]?.model ?? ''}  ${scoreText(reviews[i]?.score ?? 0)} 分`, k === 0 ? 0.058 : 0.048, y, [[a, segSpan(s)[1]]], { weight: k === 0 ? '900' : '700', color: k === 0 ? '#c9952c' : '#1f2a44' })
      })
    }
  }
  {
    const s = seg1('ask')
    if (s) {
      const sp = [segSpan(s)]
      text('结尾 · 问题', '你觉得哪条剪得最好？', 0.068, -0.3, sp, { weight: '900' })
      models.forEach((m, k) => text(`结尾 · ${k + 1}`, `${LETTERS[k]}  ${m.model}  ☆☆☆☆☆`, 0.046, -0.12 + k * 0.11, sp, { weight: '700' }))
      text('结尾 · 评论区', '评论区打出编号', 0.045, 0.38, sp, { color: accent, weight: '800' })
    }
  }
  const displayPicture: ScreenPicture = { aspect: dAspect, layers: [...top, ...media, ...under], bg: { colorA: '#f6f8fc', colorB: '#dfe6f3', angle: 165 } }

  // ── 笔记本屏幕 ──
  const LAP = 0.302 / 0.188
  const lap: ScreenLayer[] = []
  const lapMedia: ScreenLayer[] = []
  const lapUnder: ScreenLayer[] = []
  {
    const s = seg1('prompt')
    if (s) {
      const sp = [segSpan(s)]
      lap.push({ kind: 'text', name: '提示词 · 标题', text: `发给${input.texts.client}的提示词`, size: 0.045, y: -0.34, color: '#e8eefb', weight: '700', spans: sp })
      wrap(input.texts.prompt, 24, 5).forEach((line, k, all) => {
        const a = s.t0 + 0.4 + ((s.t1 - s.t0 - 1.4) * k) / Math.max(1, all.length)
        lap.push({ kind: 'text', name: `提示词 · 第 ${k + 1} 行`, text: line, size: 0.04, y: -0.14 + k * 0.08, color: '#1f2a44', weight: '600', spans: [[a, segSpan(s)[1]]] })
      })
      const send = s.t1 - 0.9
      lap.push({ kind: 'text', name: '提示词 · 发送', text: '发送', size: 0.035, x: 0.37, y: 0.34, color: '#ffffff', weight: '800', spans: [[send, segSpan(s)[1]]] })
      lapUnder.push({ kind: 'solid', name: '提示词 · 发送键', color: accent, w: 0.14, h: 0.09, x: 0.37, y: 0.34, spans: [[send, segSpan(s)[1]]] })
      lapUnder.push({ kind: 'solid', name: '提示词 · 输入框', color: '#ffffff', w: 0.9, h: 0.5, y: 0.02, spans: sp })
    }
  }
  {
    const spans = segsOf('result').map(segSpan)
    if (spans.length && T.tl) {
      lap.push({ kind: 'text', name: '时间线回放 · 标题', text: '时间线回放', size: 0.05, y: -0.38, color: '#e8eefb', weight: '800', spans })
      lapMedia.push({ kind: 'media', name: '时间线回放', trackId: T.tl.id, aspect: T.tl.aspect, box: { w: 1, h: 0.62, y: 0.06 }, spans })
    }
  }
  if (T.recA) lapMedia.push({ kind: 'media', name: '剪辑高手9527 录屏', trackId: T.recA.id, aspect: T.recA.aspect, box: { w: 1, h: 1 }, spans: segsOf('run').map(segSpan) })
  {
    const s = seg1('tools')
    if (s && T.clientStill) lapMedia.push({ kind: 'media', name: 'AI 客户端', trackId: T.clientStill.id, aspect: T.clientStill.aspect, box: { w: 1, h: 1 }, spans: [segSpan(s)] })
  }
  lapUnder.push({ kind: 'text', name: '待机', text: `${input.texts.client} × 剪辑高手9527`, size: 0.05, y: 0, color: '#c9d4ea', weight: '700' } as ScreenLayer)
  const laptopPicture: ScreenPicture = { aspect: LAP, layers: [...lap, ...lapMedia, ...lapUnder], bg: { colorA: '#1e2433', colorB: '#2c3650', angle: 160 } }

  // ── 镜头 ──
  const BALL = OFFICE_BOXES.BALL_BOX
  const DESK = OFFICE_BOXES.DESK_BOX
  const shots: Record<string, Pose> = {}
  const titleCorners = cardCorners(TITLE_AT, 0, TITLE_SCALE[0], TITLE_SCALE[1], 120)
  // 竖画幅的办公室全景同时框住左侧投屏，卡片特写仍只跟自己的主体。
  const wideScreen = aspect < 1 ? [...rectCorners(D.center, D.normal, D.w + 80, D.h + 80), D.at] : []
  shots.title = fitPoints([...wideScreen, ...titleCorners, ...BALL, ...DESK], [-0.08, 0.16, 1], aspect, 36, 0.88)
  // 卡片下面留一截（卡片高的 20%）给字幕，字幕不压卡片最下面那几行
  const underCard = (at: Vec3, yaw: number): Vec3[] => rectCorners([at[0], at[1] - OFFICE_CARD.height * 1000 * 0.72, at[2]], normal(yaw), OFFICE_CARD.width * 1000, 1)
  shots.tools = fitPoints(
    [...cardCorners(TOOL_AT[0] as Vec3, CARD_YAW), ...cardCorners(TOOL_AT[1] as Vec3, CARD_YAW), ...underCard(TOOL_AT[0] as Vec3, CARD_YAW)],
    [Math.sin(CARD_YAW * DEG), 0.08, Math.cos(CARD_YAW * DEG)],
    aspect,
    40,
    0.88
  )
  shots.card = fitPoints([...cardCorners(CARD_AT, CARD_YAW, 1, 1, 160), ...underCard(CARD_AT, CARD_YAW)], [Math.sin((CARD_YAW + 6) * DEG), 0.06, Math.cos((CARD_YAW + 6) * DEG)], aspect, 42, 0.88)
  const medalPts = (c: Vec3): Vec3[] => [
    [c[0] - 200, c[1] - 200, c[2]],
    [c[0] + 200, c[1] + 200, c[2]]
  ]
  shots.lineup = fitPoints([...wideScreen, ...models.flatMap((_, k) => medalPts(lineupAt(k, n))), [lineupAt(0, n)[0], 200, 820], ...BALL], [0, 0.2, 1], aspect, 40, 0.84)
  const signCorners = cardCorners(SIGN_AT, 0, SIGN_SCALE[0], SIGN_SCALE[1], 60)
  shots.review = fitPoints([...BALL, ...signCorners], [-0.06, 0.06, 1], aspect, 45, 0.88)
  const times = models.map((m) => secondsLike(m.time))
  const metric = times.every((v) => Number.isFinite(v) && v > 0) ? times : models.map((m) => Number(m.calls) || 1)
  const maxV = Math.max(...metric, 1e-6)
  const barH = metric.map((v) => 250 + 1050 * (v / maxV))
  shots.chart = fitPoints(
    models.flatMap((_, k) => {
      const b = barAt(k)
      return [
        [b[0] - 200, 0, b[2]],
        [b[0] + 200, (barH[k] as number) + 460, b[2]]
      ] as Vec3[]
    }),
    [-0.32, 0.16, 1],
    aspect,
    40,
    0.84
  )
  const podiumN = Math.min(3, n)
  shots.podium = fitPoints(
    [
      ...wideScreen,
      [PODIUM_AT[0] - 820, 0, PODIUM_AT[2] + 260],
      [PODIUM_AT[0] + 820, 0, PODIUM_AT[2] + 260],
      [PODIUM_AT[0], (OFFICE_PODIUM.tops[0] as number) * 1000 + 1050, PODIUM_AT[2]]
    ],
    [0, 0.22, 1],
    aspect,
    40,
    0.86
  )

  // ── 角色：每个分镜一两句（beats） ──
  const beats: OfficeBeat[] = []
  const segShots: EvalBuilt['segShots'] = []
  const beat = (s: EvalSeg, cam: OfficeCam, o: Partial<OfficeBeat> & { from?: number; to?: number } = {}): void => {
    const a = o.from ?? (s.voice ? s.voice.at : s.t0 + 0.35)
    const b = o.to ?? (s.voice ? s.voice.at + s.voice.dur : s.t1 - 0.2)
    const { from: _f, to: _t, ...rest } = o
    void _f
    void _t
    beats.push({ t0: a, t1: Math.max(a + 0.3, b), text: '', cam, cut: true, emotion: null, gestures: [], type: false, show: false, ...rest })
    segShots.push({ k: s.k, i: s.i, t0: s.t0, t1: s.t1, cam })
  }
  const g = (at: number, sec: number, gesture: OfficeGesture, side: 'left' | 'right' = 'right'): OfficeBeat['gestures'][number] => ({ at, sec, gesture, side })
  const reviewMood = (score: number): { emotion: OfficeEmotion; gesture: OfficeGesture } =>
    score >= 8.5 ? { emotion: 'proud', gesture: 'cheer' } : score >= 7 ? { emotion: 'happy', gesture: 'clap' } : score >= 5 ? { emotion: 'think', gesture: 'think' } : { emotion: 'worry', gesture: 'shrug' }
  for (const s of segs) {
    const v = s.voice
    const at = v ? v.at : s.t0
    const mid = v ? v.at + v.dur * 0.5 : (s.t0 + s.t1) / 2
    switch (s.k) {
      case 'open':
        beat(s, 'wide', { to: mid, emotion: 'happy', gestures: [g(at + 0.1, 1.8, 'wave')] })
        beat(s, 'x:title', { from: mid, cut: false })
        break
      case 'hook':
        beat(s, 'presenter', { cut: false, gestures: [g(at + 0.2, 1.8, 'present')] })
        break
      case 'tools':
        beat(s, 'x:tools', { cut: false, face: TOOL_AT[0] as Vec3, gestures: [g(at + 0.2, 1.8, 'point', 'right')] })
        break
      case 'lineup':
        beat(s, 'x:lineup', { emotion: 'happy', gestures: [g(at + 0.3, 2, 'clap')] })
        break
      case 'intro':
        beat(s, 'x:card', { cut: s.i > 0, face: CARD_AT, gestures: [g(at + 0.15, 1.8, 'point', 'right')] })
        break
      case 'rules':
        beat(s, 'display', { cut: false, gestures: [g(at + 0.2, 2, 'present')] })
        break
      case 'source':
        beat(s, 'display', { cut: false, gestures: [g(at + 0.1, 1.8, 'point', 'left')] })
        break
      case 'sourcePlay':
        beat(s, 'display', { silent: true, gestures: [g(mid, 0.9, 'nod')] })
        break
      case 'prompt':
        beat(s, 'screen', { type: true })
        break
      case 'run':
        beat(s, 'screen', { to: mid, emotion: 'think' })
        beat(s, 'display', { from: mid, cut: false, gestures: [g(mid + 0.2, 1.6, 'think')] })
        break
      case 'result':
        beat(s, 'display', { silent: true, gestures: [g(s.t0 + Math.min(6, (s.t1 - s.t0) * 0.4), 0.9, 'nod')] })
        break
      case 'review': {
        const r = reviews[s.i]
        const mood = reviewMood(r?.score ?? 6)
        beat(s, 'x:review', { emotion: mood.emotion, gestures: [g(at + Math.min(1.2, (v?.dur ?? 2) * 0.3), 1.8, mood.gesture)] })
        break
      }
      case 'summary':
        beat(s, 'x:chart', { cut: false, face: barAt(0), gestures: [g(at + 0.3, 1.8, 'present', 'right')] })
        break
      case 'wall':
        beat(s, 'display', { cut: s.i === 0 ? false : true, silent: true })
        break
      case 'verdict':
        beat(s, 'x:podium', { emotion: 'laugh', gestures: [g(at + Math.min(2.5, (v?.dur ?? 3) * 0.5), 2, 'cheer')] })
        break
      case 'ask':
        beat(s, 'medium', { cut: false, gestures: [g(at + Math.max(0.2, (v?.dur ?? 2) - 1.8), 1.8, 'wave')] })
        break
    }
  }
  // 轮流回看、同一个镜头的几段连成一个
  const built = buildGlassesOfficeGraph({
    fps,
    width: input.width,
    height: input.height,
    duration: layout.total,
    beats,
    assets: input.assets,
    props: true,
    palette: {},
    intro: 0,
    outroWave: false,
    displayKind: 'portrait',
    pictures: { display: displayPicture, laptop: laptopPicture },
    shots
  })
  let graph = built.graph
  const notes = [...built.notes]
  const propRoots: Record<string, string[]> = {}
  let row = 0
  /**
   * 放一个 3D 物件：返回根节点和这次新建的节点。span = 它出现的那一段（秒）：节点组只在这段里「在」，
   * 段外整组不求值、不渲染，正面那张画也不合成、不上传（一整条十几个物件，不这样每帧都要画十几张图，导出慢得不能用）
   */
  const place = (kind: EvalProp, name: string, position: Vec3, yaw: number, span: [number, number]): { root: string; created: string[] } | null => {
    const asset = input.props[kind]
    if (!asset) {
      notes.push(`内置模型 ${OFFICE_PROP_FILE[kind]} 没读出来，场景里少了${name}`)
      return null
    }
    const r = buildModelImport(graph, asset, { x: 2200, y: row * 240 }, null, comp, { position, rotationY: yaw, name })
    row += 1
    graph = r.graph
    const holder = r.group ?? r.root
    graph = setParam(graph, holder, 'timeIn', Math.max(0, Math.floor((span[0] - 0.1) * fps)))
    graph = setParam(graph, holder, 'timeOut', Math.ceil((span[1] + 0.15) * fps) + 1)
    const list = propRoots[kind] ?? []
    list.push(r.root)
    propRoots[kind] = list
    return { root: r.root, created: r.created }
  }
  /** 这次放的物件里，某一块（part）基础色口接的纹理节点 */
  const faceTex = (created: string[], part = 'face'): string | null => {
    const set = new Set(created)
    const model = graph.nodes.find((nd) => set.has(nd.id) && nd.type === 'model' && nd.params?.part === part)
    return model ? (graph.links.find((l) => l.to[0] === model.id && l.to[1] === 'baseColor')?.from[0] ?? null) : null
  }
  const paint = (created: string[], picture: ScreenPicture, title: string): void => {
    const tex = faceTex(created)
    if (!tex) {
      notes.push(`${title}的正面没找到纹理节点`)
      return
    }
    graph = buildPicture(graph, picture, tex, comp, fps, title, { x: 2600, y: row * 240 }).graph
  }
  const set = (id: string, key: string, value: Scene3dParam): void => {
    graph = setParam(graph, id, key, value)
  }
  const recolor = (created: string[], part: string, c: string): void => {
    const s = new Set(created)
    graph = { ...graph, nodes: graph.nodes.map((nd) => (s.has(nd.id) && nd.type === 'model' && nd.params?.part === part ? { ...nd, params: { ...nd.params, color: c } } : nd)) }
  }
  const logoLayer = (i: number, box: { w: number; h: number; y?: number }): ScreenLayer[] => {
    const t = T.logos[i]
    if (t) return [{ kind: 'media', name: `logo ${i + 1}`, trackId: t.id, aspect: t.aspect, box }]
    const m = models[i]
    return [{ kind: 'text', name: `首字 ${i + 1}`, text: (m?.provider || m?.model || '?').slice(0, 1), size: box.w * 0.6, y: box.y ?? 0, weight: '900', color: color(i) }]
  }

  // 3D 标题横幅（开场）
  {
    const s = seg1('open')
    const p = s ? place('titleCard', '3D 标题', TITLE_AT, 0, [s.t0, s.t1 + 0.2]) : null
    if (s && p) {
      const mid = s.voice ? s.voice.at + s.voice.dur * 0.5 : s.t0 + 1
      set(p.root, 'scale', popScale(fps, [[Math.max(0.2, mid - 0.6), s.t1 + 0.2]]))
      paint(
        p.created,
        {
          aspect: faceAspect(...TITLE_SCALE),
          layers: [
            { kind: 'text', name: '片名', text: input.texts.title, size: 0.11, y: -0.1, weight: '900', color: '#1f2a44' },
            { kind: 'text', name: '副标题', text: `${n} 个 AI · 同一段素材 · ${host}打分`, size: 0.035, y: 0.3, weight: '700', color: '#4a5878' },
            { kind: 'solid', name: '色条', color: accent, w: 0.36, h: 0.035, y: 0.14 }
          ],
          bg: { colorA: '#ffffff', colorB: '#eef2fa', angle: 180 }
        },
        '3D 标题画面'
      )
    }
  }
  // 两张工具卡
  {
    const s = seg1('tools')
    if (s) {
      input.texts.tools.slice(0, 2).forEach((tool, k) => {
        const p = place('toolCard', `工具卡 ${k + 1}`, TOOL_AT[k] as Vec3, CARD_YAW, [s.t0, s.t1 + 0.1])
        if (!p) return
        const a = s.t0 + 0.3 + k * 0.5
        set(p.root, 'scale', popScale(fps, [[a, s.t1 + 0.1]]))
        const icon = T.toolIcons[k]
        paint(
          p.created,
          {
            aspect: faceAspect(),
            layers: [
              ...(icon ? [{ kind: 'media' as const, name: '图标', trackId: icon.id, aspect: icon.aspect, box: { w: 0.4, h: 0.28, y: -0.28 } }] : []),
              { kind: 'text', name: '名字', text: tool.name, size: 0.1, y: -0.04, weight: '900', color: '#1f2a44' },
              ...wrap(tool.desc, 11, 3).map((line, j): ScreenLayer => ({ kind: 'text', name: `介绍 ${j + 1}`, text: line, size: 0.058, y: 0.1 + j * 0.07, weight: '600', color: '#4a5878' })),
              ...tool.points.slice(0, 2).map((pt, j): ScreenLayer => ({ kind: 'text', name: `要点 ${j + 1}`, text: `· ${pt}`, size: 0.05, y: 0.34 + j * 0.065, weight: '700', color: accent })),
              { kind: 'solid', name: '顶条', color: k === 0 ? accent : '#22c3a6', w: 1, h: 0.025, y: -0.4875 }
            ],
            bg: { colorA: '#ffffff', colorB: '#f1f4fa', angle: 180 }
          },
          `工具卡 ${k + 1} 画面`
        )
      })
    }
  }
  // 选手卡：每位一张，同一个位置，介绍到谁谁的卡弹出来
  for (const s of segsOf('intro')) {
    const m = models[s.i]
    if (!m) continue
    const p = place('contestantCard', `选手卡 ${s.i + 1}`, CARD_AT, CARD_YAW, [s.t0, s.t1 + 0.05])
    if (!p) continue
    set(p.root, 'scale', popScale(fps, [[s.t0 + 0.15, s.t1 + 0.05]]))
    // 进场从右边滑一点过来
    set(p.root, 'positionX', officeKeys(fps, [[0, CARD_AT[0] + 260], [s.t0 + 0.1, CARD_AT[0] + 260, 'easeOut'], [s.t0 + 0.6, CARD_AT[0]]]))
    const rows: Array<[string, string]> = [
      ['参数量', m.params],
      ['上下文', m.ctx],
      ['输入价', m.priceIn],
      ['输出价', m.priceOut]
    ]
    paint(
      p.created,
      {
        aspect: faceAspect(),
        layers: [
          { kind: 'text', name: '编号', text: `选手 ${LETTERS[s.i]}`, size: 0.06, y: -0.44, weight: '800', color: '#ffffff' },
          ...logoLayer(s.i, { w: 0.42, h: 0.3, y: -0.22 }),
          { kind: 'text', name: '模型名', text: m.model, size: m.model.length > 12 ? 0.07 : 0.09, y: 0.0, weight: '900', color: '#1f2a44' },
          { kind: 'text', name: '厂商', text: m.provider, size: 0.055, y: 0.08, weight: '600', color: '#6a7895' },
          ...rows.map(([k, val], j): ScreenLayer => ({ kind: 'text', name: k, text: `${k}  ${val || '—'}`, size: 0.05, y: 0.18 + j * 0.075, weight: '700', color: '#26324f' })),
          { kind: 'solid', name: '顶条', color: color(s.i), w: 1, h: 0.1, y: -0.45 }
        ],
        bg: { colorA: '#ffffff', colorB: '#eef2fa', angle: 180 }
      },
      `选手卡 ${s.i + 1} 画面`
    )
  }
  // 评分牌：每位点评时在头顶弹出
  for (const s of segsOf('review')) {
    const r = reviews[s.i]
    if (!r) continue
    const p = place('scoreCard', `评分牌 ${s.i + 1}`, SIGN_AT, 0, [s.t0, s.t1 + 0.05])
    if (!p) continue
    const at = s.voice ? s.voice.at + Math.min(1.2, s.voice.dur * 0.3) : s.t0 + 0.8
    set(p.root, 'scale', popScale(fps, [[at, s.t1 + 0.05]]))
    const stars = Math.max(0, Math.min(5, Math.round(r.score / 2)))
    const tone = r.score >= 8.5 ? '#c9952c' : r.score >= 7 ? '#2e9e62' : r.score >= 5 ? '#3b6ff5' : '#c0473f'
    paint(
      p.created,
      {
        aspect: faceAspect(...SIGN_SCALE),
        layers: [
          { kind: 'text', name: '分数', text: scoreText(r.score), size: 0.3, y: -0.13, weight: '900', color: tone },
          { kind: 'text', name: '星', text: '★'.repeat(stars) + '☆'.repeat(5 - stars), size: 0.11, y: 0.14, weight: '700', color: '#e3a21a' },
          { kind: 'text', name: '一句话', text: r.verdict.slice(0, 12), size: r.verdict.length > 8 ? 0.065 : 0.08, y: 0.33, weight: '800', color: '#1f2a44' },
          { kind: 'solid', name: '顶条', color: color(s.i), w: 1, h: 0.05, y: -0.475 }
        ],
        bg: { colorA: '#ffffff', colorB: '#f3f5fa', angle: 180 }
      },
      `评分牌 ${s.i + 1} 画面`
    )
  }
  // 数据柱（小结）
  const summary = seg1('summary')
  if (summary) {
    models.forEach((_, k) => {
      const p = place('bar', `数据柱 ${k + 1}`, barAt(k), 0, [summary.t0, summary.t1 + 0.05])
      if (!p) return
      recolor(p.created, 'bar', color(k))
      const a = summary.t0 + 0.6 + k * 0.5
      set(p.root, 'scale', popScale(fps, [[summary.t0 + 0.2, summary.t1 + 0.05]], 100, 0.25))
      set(p.root, 'scaleY', officeKeys(fps, [[0, 2], [a, 2, 'easeOut'], [a + 1.1, r1(((barH[k] as number) / 1000) * 100)]]))
    })
  }
  // 领奖台 + 奖杯（颁奖）
  const verdict = seg1('verdict')
  if (verdict) {
    const p = place('podium', '领奖台', PODIUM_AT, 0, [verdict.t0, verdict.t1 + 0.05])
    if (p) set(p.root, 'scale', popScale(fps, [[verdict.t0 + 0.15, verdict.t1 + 0.05]], 100, 0.35))
    const winAt = verdict.t0 + 0.6 + (podiumN - 1) * 0.6 + 0.5
    const top0 = podiumSpot(0)
    const t = place('trophy', '奖杯', [top0[0] - 230, top0[1], top0[2] + 60], 0, [winAt, verdict.t1 + 0.05])
    if (t) set(t.root, 'scale', popScale(fps, [[winAt, verdict.t1 + 0.05]], 100, 0.45))
  }
  // 奖牌：每位一枚，登场时排开 → 小结时在柱顶 → 颁奖时在领奖台
  {
    const lineup = seg1('lineup')
    models.forEach((m, k) => {
      const spots: Array<{ span: [number, number]; at: Vec3; yaw: number; drop?: number }> = []
      if (lineup) spots.push({ span: [lineup.t0 + 0.6 + k * 0.45, lineup.t1 + 0.05], at: lineupAt(k, n), yaw: 0 })
      if (summary) {
        const b = barAt(k)
        spots.push({ span: [summary.t0 + 0.6 + k * 0.5, summary.t1 + 0.05], at: [b[0], (barH[k] as number) + 240, b[2]], yaw: -18, drop: (barH[k] as number) - 20 })
      }
      const rank = order.indexOf(k)
      if (verdict && rank >= 0 && rank < podiumN) {
        const spot = podiumSpot(rank)
        spots.push({ span: [verdict.t0 + 0.6 + (podiumN - 1 - rank) * 0.6, verdict.t1 + 0.05], at: [spot[0], spot[1] + 240, spot[2]], yaw: 0, drop: -650 })
      }
      // 每个位置一枚（各自只在自己那一段在）：一枚奖牌横跨整条片子的话，正面那张画每帧都要合成
      spots.forEach((s, j) => {
        const where = j === 0 && lineup ? '登场' : s.drop && s.drop > 0 ? '柱顶' : '领奖台'
        const p = place('medal', `奖牌 ${k + 1} · ${where} · ${m.model}`, s.at, 0, s.span)
        if (!p) return
        const [a] = s.span
        set(p.root, 'scale', popScale(fps, [s.span]))
        // drop：从下面跟着柱子升上来（正数）/ 从上面落下来（负数）；进场转一圈
        if (s.drop) set(p.root, 'positionY', officeKeys(fps, [[a - 0.05, s.at[1] - s.drop, 'easeOut'], [a + 1.1, s.at[1]]]))
        set(p.root, 'rotationY', officeKeys(fps, [[a - 0.05, s.yaw + 360, 'easeOut'], [a + 0.9, s.yaw]]))
        paint(p.created, { aspect: 1, layers: logoLayer(k, { w: 0.74, h: 0.74 }), bg: { colorA: '#ffffff' } }, `奖牌 ${k + 1} · ${where} 正面`)
      })
    })
  }
  return { ...built, graph, notes, propRoots, segShots }
}
