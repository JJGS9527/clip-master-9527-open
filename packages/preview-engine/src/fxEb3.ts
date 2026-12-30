import { withPaintObjects } from './paintObjects'
/**
 * 视频效果「多层版式」分类（fx-eb3-*）：第一种剪辑风格的版式 —— 浅色方格纸底 + 顶部标题 + 中间素材 + 底部人物。
 * 都在 work 阶段改写本层画面（预览与导出同一条管线）。人像按人脸框（AppliedEffect.face，没有就从抠像 alpha 找头）取景。
 *
 * - fx-eb3-grid  方格纸背景（视频圆角窗）：浅紫→白方格纸底，视频放在圆角窗里；抠像时人头探出窗沿。
 *   这是上下分屏状态时的背景，可单独当背景用（配其他版式）。
 * - fx-eb3-split 上下分屏版式：顶标题（尾词 3D 蓝字）+ 中间素材区（缩略展示 / 单张 / 水平滑动三选一）+ 底部人物窗。
 *   素材区的三种动画对应参考图 2（缩略展示，几个内容先亮出来）、图 3（单个内容）、图 6（水平滑动）。
 *
 * 与「人像排版」是两套：人像排版 暗色科技、色块卡片；多层版式 浅色方格纸、清新亮面、素材卡轮播。
 * 声音不在效果里：音效 / 配乐在音画搭配表里（效果 + add_sfx 一起落）。
 *
 * 眉头注释不 import 引擎（技能索引自检会把引擎换成桩），元件表照本文件写，改元件时一起改。
 */

import { numParam as wnum, strParam as wstr, type MotionParamDef, type MotionValues } from './motionParams'
import { rrPath } from './fxZen'
import { contentRect, drawHostFramed } from './hostFraming'
import { previewLog } from './previewLog'
import {
  C,
  I,
  R,
  Sel,
  T,
  clamp,
  clamp01,
  faceRect,
  frameOf,
  isMatted,
  lerp,
  listOf,
  matteHead,
  pictOf,
  sec,
  setFont,
  timeOf,
  type Box,
  type Ctx,
  type FxItem,
  type Pict
} from './fxWgKit'

export type Eb3EffectDef = {
  id: string
  name: string
  category: 'eb3'
  durationFrames: number
  params: MotionParamDef[]
}

export interface Eb3Tools {
  values: (item: FxItem) => MotionValues
  snapshot: (slot: string, work: HTMLCanvasElement) => HTMLCanvasElement | null
  image: (path: string) => CanvasImageSource | null
}

const TAU = Math.PI * 2

// ── 参数简写 ────────────────────────────────────────────────────────

const IN_SEC = (def = 0.5): MotionParamDef => sec(R('inSec', '入场时长（0 = 直接出现）', 'anim', 0, 2, 0.01, def))

export const EB3_BG: Array<[string, string]> = [
  ['lavender', '浅紫方格纸（默认）'],
  ['blue', '淡蓝方格纸'],
  ['cream', '米白方格纸'],
  ['mint', '浅绿方格纸'],
  ['gray', '灰白方格纸']
]

export const EB3_MODES: Array<[string, string]> = [
  ['overview', '缩略展示（几张编号缩略卡依次弹出，表示有几个内容）'],
  ['one', '单张（讲到下一个内容时这张缩走、下一张弹进来）'],
  ['slide', '水平滑动（讲到下一个内容时当前这张往左滑出、下一张从右滑进）']
]

// ── 元件表（技能正文和面板缩略图都照这里） ──────────────────────────

export const EB3_EFFECT_ASSETS: Eb3EffectDef[] = [
  {
    id: 'fx-eb3-grid',
    name: '方格纸背景（视频圆角窗）',
    category: 'eb3',
    durationFrames: 150,
    params: [
      Sel('bg', '方格纸颜色', 'look', 'lavender', EB3_BG),
      C('gridColor', '格线颜色', '#ffffff'),
      R('gridSize', '格子密度', 'look', 12, 40, 1, 22),
      R('gridOpacity', '格线浓度', 'look', 0, 1, 0.01, 0.7),
      Sel('winPos', '视频窗位置', 'look', 'bottom', [
        ['bottom', '底部（上下分屏的下半）'],
        ['center', '居中'],
        ['top', '顶部']
      ]),
      R('winH', '视频窗高度（占画面）', 'look', 0.2, 0.85, 0.01, 0.42),
      R('winRound', '圆角', 'look', 0, 0.12, 0.005, 0.035),
      R('winShadow', '窗投影', 'look', 0, 1, 0.01, 0.5),
      R('earCut', '原画窗顶边落在脸的哪（脸高比例，0.45 ≈ 耳朵；抠像时生效）', 'look', 0, 1, 0.01, 0.45),
      R('personScale', '人物大小', 'transform', 0.5, 1.6, 0.01, 1),
      R('glow', '人物外发光', 'look', 0, 1, 0.01, 0.5),
      R('titleY', '标题纵向位置', 'transform', 0, 0.45, 0.005, 0.13),
      T('title', '标题（| 分行，**词** 上蓝色）', 'Plan A Month|in **60s**'),
      R('titleSize', '标题字号', 'look', 0.04, 0.14, 0.002, 0.082),
      R('openZoom', '开场放大倍数（1 = 无）', 'anim', 1, 1.4, 0.01, 1.1),
      sec(R('openSec', '开场缩小时长', 'anim', 0, 3, 0.05, 1.1)),
      IN_SEC(0.5)
    ]
  },
  {
    id: 'fx-eb3-split',
    name: '上下分屏版式（标题 + 素材区 + 人物）',
    category: 'eb3',
    durationFrames: 180,
    params: [
      Sel('bg', '方格纸颜色', 'look', 'lavender', EB3_BG),
      T('title', '顶部标题（| 分行，**词** 上蓝色）', 'Plan A Month|in **60s**'),
      R('titleSize', '标题字号', 'look', 0.04, 0.13, 0.002, 0.078),
      Sel('mode', '素材区动画', 'look', 'overview', EB3_MODES),
      T('items', '素材标题（| 分隔，1–6 个）', 'Leads|Engagement|No time'),
      T('tabs', '素材上方的标签条（| 分隔，空 = 不要；讲到第几个就亮第几个）', ''),
      I('img', '素材图 1（素材位）'),
      I('img2', '素材图 2（素材位）'),
      I('img3', '素材图 3（素材位）'),
      I('img4', '素材图 4（素材位）'),
      I('img5', '素材图 5（素材位）'),
      I('img6', '素材图 6（素材位）'),
      T('times', '讲到第几个内容的秒数（逗号分隔；缩略展示 = 依次弹出，单张 / 水平滑动 = 讲到第 N 个才切到第 N 张；空 = 按素材在轨道上的起点）', ''),
      // 只有水平滑动是滑过去的（参数体检 12-01）
      { ...sec(R('slideSec', '切到下一张的时长', 'anim', 0.15, 1.2, 0.01, 0.45)), when: [{ key: 'mode', is: ['slide'] }] },
      Sel('card', '素材卡样式', 'look', 'dark', [
        ['dark', '深灰便签卡'],
        ['light', '白色卡片'],
        ['glass', '半透明玻璃卡']
      ]),
      R('bounce', '素材入场弹跳幅度', 'anim', 0, 1, 0.01, 0.35),
      R('cardZone', '素材区高度（占画面）', 'look', 0.2, 0.6, 0.01, 0.34),
      R('winH', '人物窗高度（占画面）', 'look', 0.2, 0.6, 0.01, 0.3),
      R('earCut', '原画窗顶边落在脸的哪（脸高比例，0.45 ≈ 耳朵；抠像时生效）', 'look', 0, 1, 0.01, 0.45),
      R('personScale', '人物大小', 'transform', 0.5, 1.6, 0.01, 1),
      R('glow', '人物外发光', 'look', 0, 1, 0.01, 0.5),
      R('openZoom', '开场放大倍数（1 = 无）', 'anim', 1, 1.4, 0.01, 1.1),
      sec(R('openSec', '开场缩小时长', 'anim', 0, 3, 0.05, 1.1)),
      IN_SEC(0.5)
    ]
  }
]

EB3_EFFECT_ASSETS.push({
  id: 'fx-eb3-dock',
  name: '人下方叠加区（素材 / 重点 / 并列词连线，叠在主画面上）',
  category: 'eb3',
  durationFrames: 150,
  params: [
    Sel('kind', '叠什么', 'look', 'media', [
      ['media', '素材卡（图片 / 视频 / 演示，讲到第几个切第几张）'],
      ['keyword', '重点（一句大字卡，**词** 上蓝色）'],
      ['chain', '并列词连线（几个词依次出现、用线连起来）']
    ]),
    Sel('mode', '素材卡怎么换', 'look', 'slide', EB3_MODES),
    T('items', '素材标题 / 并列词（| 分隔，1–6 个）', '选题|拍摄|剪辑'),
    { ...T('text', '重点那句（kind = 重点时用，**词** 上蓝色）', '一周只解决**一个问题**'), when: [{ key: 'kind', is: ['keyword'] }] },
    I('img', '素材图 1（素材位）'),
    I('img2', '素材图 2（素材位）'),
    I('img3', '素材图 3（素材位）'),
    I('img4', '素材图 4（素材位）'),
    T('times', '讲到第几个的秒数（逗号分隔；空 = 按素材在轨道上的起点，再没有就平均分）', ''),
    sec(R('slideSec', '切到下一张的时长', 'anim', 0.15, 1.2, 0.01, 0.45)),
    Sel('card', '卡片样式', 'look', 'light', [
      ['light', '白色卡片'],
      ['dark', '深灰便签卡'],
      ['glass', '半透明玻璃卡']
    ]),
    R('dockH', '叠加区高度（竖屏，占画面）', 'transform', 0.12, 0.45, 0.01, 0.24),
    R('dockW', '叠加区宽度（横屏，占画面）', 'transform', 0.2, 0.5, 0.01, 0.34),
    R('shift', '上下微调（竖屏往下为正）', 'transform', -0.2, 0.2, 0.005, 0),
    Sel('side', '横屏放在人的哪边', 'transform', 'auto', [
      ['auto', '自动（空的那边）'],
      ['left', '左边'],
      ['right', '右边']
    ]),
    R('bounce', '入场弹跳幅度', 'anim', 0, 1, 0.01, 0.35),
    sec(R('outSec', '结尾淡出', 'anim', 0, 1, 0.01, 0.25)),
    IN_SEC(0.45)
  ]
})

export const EB3_IDS: ReadonlySet<string> = new Set(EB3_EFFECT_ASSETS.map((item) => item.id))
/** 带人物窗的两款（窗里要原画）：引擎给它们挂抠像层下面的原画（engine.ts attachOriginalPlates） */
export const EB3_WINDOW_IDS: ReadonlySet<string> = new Set([...Array.from({length:15},(_,i)=>'fx-e19-s'+(i+1)), 'fx-e15-s1', 'fx-e15-s2', 'fx-e15-s3', 'fx-e15-s4', 'fx-e15-s5', 'fx-e15-s6', 'fx-e15-s7', 'fx-e15-s8', 'fx-e15-s9', 'fx-e15-s10', 'fx-e15-s11', 'fx-e15-s12', 'fx-e15-s13', 'fx-e15-s14', 'fx-e15-s15', 'fx-e15-s16', 'fx-e15-s17', 'fx-e2s-s29', 'fx-e2s-s30', 'fx-e2s-s31', 'fx-e2s-s32', 'fx-e2s-s33', 'fx-e2t-s24', 'fx-e2t-s25', 'fx-e2t-s26', 'fx-e2t-s27', 'fx-e2t-s28', 'fx-eb3-grid', 'fx-eb3-split', 'fx-eb3s1-page', 'fx-eb3s3-stage', 'fx-eb3s3-opener', 'fx-eb3s3-chapter', 'fx-eb3s3-ending', 'fx-eb3-rcut', 'fx-eb3-doodle', 'fx-eb3-hatch', 'fx-eb3-shear', 'fx-eb3-print', 'fx-eb3-sketch', 'fx-eb3-duotone', 'fx-eb3-oilpaint', 'fx-eb5-frenzy', 'fx-er1-s2', 'fx-er1-s3', 'fx-er1-s4'])
/**
 * 自己画字幕的几款（红版镂空：字幕要刻进红版里）：引擎把这一帧时间线上的字幕收进来交给参数
 * __sub（字）/ __subT（这条字幕出现了几秒）/ __subD（这条字幕多长），字幕层不再单独画（engine.ts cutSubtitles）。
 * 参数 subs = false 时不收。
 */
export const EB3_SUBCUT_IDS: ReadonlySet<string> = new Set([...Array.from({length:15},(_,i)=>'fx-e19-s'+(i+1)), 'fx-e15-s1', 'fx-e15-s2', 'fx-e15-s3', 'fx-e15-s4', 'fx-e15-s5', 'fx-e15-s6', 'fx-e15-s7', 'fx-e15-s8', 'fx-e15-s9', 'fx-e15-s10', 'fx-e15-s11', 'fx-e15-s12', 'fx-e15-s13', 'fx-e15-s14', 'fx-e15-s15', 'fx-e15-s16', 'fx-e15-s17', 'fx-e2s-s29', 'fx-e2s-s30', 'fx-e2s-s31', 'fx-e2s-s32', 'fx-e2s-s33', 'fx-e2t-s24', 'fx-e2t-s25', 'fx-e2t-s26', 'fx-e2t-s27', 'fx-e2t-s28', 'fx-er2-s9', 'fx-er2-s10', 'fx-er2-s11', 'fx-er2-s12', 'fx-er2-s13', 'fx-eb3-rcut', 'fx-eb3-thermo', 'fx-eb3-city', 'fx-eb3-folder', 'fx-eb3-domino', 'fx-eb3-hatch', 'fx-eb3-shear', 'fx-eb3-print', 'fx-eb3-panels', 'fx-eb3-cpanels', 'fx-eb3-inlay', 'fx-eb3-calendar', 'fx-eb3-mposter', 'fx-eb3-caution', 'fx-eb3-sketch', 'fx-eb3-duotone', 'fx-eb3-cloudcut', 'fx-eb3-oilpaint', 'fx-eb3-vinyl', 'fx-eb3-ceramic', 'fx-eb3-envelope', 'fx-eb3-pixmap', 'fx-eb3-popdoodle', 'fx-eb3-halftone', 'fx-eb4-fish', 'fx-eb3-stopmo', 'fx-er1-s1', 'fx-er1-s2', 'fx-er1-s3', 'fx-er1-s4', 'fx-er1-s11', 'fx-er1-s12', 'fx-er1-s13', 'fx-er1-s14', 'fx-er1-s15', 'fx-er2-s1', 'fx-er2-s2', 'fx-er2-s3', 'fx-er2-s4', 'fx-er2-s5', 'fx-er2-s6', 'fx-er2-s7', 'fx-er2-s8', 'fx-er2-wcard-caption', 'fx-er2-board-caption', 'fx-eb3-snackbox', 'fx-eb3-sweetwin', 'fx-eb3-tide', 'fx-eb3-draft', 'fx-eb3-nord-metro', 'fx-eb3-nord-tunnel', 'fx-eb3-nord-list', 'fx-eb3-nord-xerox', 'fx-eb3-nord-wave', 'fx-eb3-nord-slice', 'fx-eb3-nord-ticker', 'fx-eb3-nord-slash', 'fx-eb3-nord-wheel', 'fx-eb3-engrave', 'fx-eb3-cutmat', 'fx-eb3-floathead', 'fx-eb7s-sketch', 'fx-e10h-s10', 'fx-e10h-s11', 'fx-e10h-s12', 'fx-e10h-s13', 'fx-e10h-s14'])

// ── 小工具 ──────────────────────────────────────────────────────────

export const easeOut = (t: number): number => 1 - (1 - clamp01(t)) ** 3
export const easeInOut = (t: number): number => {
  const x = clamp01(t)
  return x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2
}
export const easeBack = (t: number, over = 1.2): number => {
  const x = clamp01(t)
  return 1 + (over + 1) * Math.pow(x - 1, 3) + over * Math.pow(x - 1, 2)
}

const BG_TINT: Record<string, [string, string]> = {
  lavender: ['#c9c8ea', '#f7f6fb'],
  blue: ['#b9cdea', '#f2f7fc'],
  cream: ['#e8ddc4', '#fbf8f0'],
  mint: ['#bfe0cf', '#f1faf4'],
  gray: ['#c9cbd2', '#f4f5f7']
}

export function gridPaper(ctx: Ctx, W: number, H: number, v: MotionValues): void {
  const kind = wstr(v, 'bg', 'lavender')
  const [tint, base] = BG_TINT[kind] ?? BG_TINT.lavender
  const g = ctx.createLinearGradient(0, 0, W * 0.12, H)
  g.addColorStop(0, tint)
  g.addColorStop(1, base)
  ctx.fillStyle = g
  ctx.fillRect(0, 0, W, H)
  const step = Math.max(16, W / clamp(wnum(v, 'gridSize', 22), 6, 80))
  const gridColor = wstr(v, 'gridColor', '#ffffff')
  const op = clamp01(wnum(v, 'gridOpacity', 0.55))
  if (op > 0.004) {
    ctx.save()
    ctx.globalAlpha = op
    ctx.strokeStyle = gridColor
    ctx.lineWidth = Math.max(1, W * 0.0013)
    ctx.beginPath()
    for (let x = step * 0.5; x < W; x += step) {
      ctx.moveTo(Math.round(x) + 0.5, 0)
      ctx.lineTo(Math.round(x) + 0.5, H)
    }
    for (let y = step * 0.5; y < H; y += step) {
      ctx.moveTo(0, Math.round(y) + 0.5)
      ctx.lineTo(W, Math.round(y) + 0.5)
    }
    ctx.stroke()
    ctx.restore()
  }
  // 四角压暗，纸面更稳
  const vg = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.32, W / 2, H / 2, Math.max(W, H) * 0.72)
  vg.addColorStop(0, 'rgba(20,20,30,0)')
  vg.addColorStop(1, 'rgba(20,20,30,0.1)')
  ctx.fillStyle = vg
  ctx.fillRect(0, 0, W, H)
}

/** 标题：黑字 + **加粗词** 上蓝色 3D 字（参考图里 "in 60s" 的 60s、"Problems"） */
function titleBlock(ctx: Ctx, W: number, H: number, S: number, v: MotionValues, enter: number, land: boolean): void {
  const raw = wstr(v, 'title', '')
  if (!raw.trim()) return
  const lines = raw.split('|').map((s) => s.trim()).filter(Boolean)
  const size = clamp(wnum(v, 'titleSize', land ? 0.078 : 0.082), 0.02, 0.2) * S
  const yBase = clamp(wnum(v, 'titleY', 0.13), 0, 0.45) * H
  const k = easeBack(enter, 1.05)
  const totalH = lines.length * size * 1.22
  let y = yBase - totalH / 2 + size * 0.5
  for (const line of lines) {
    // 拆 **加粗词**
    const parts = line.split('**')
    const tokens: Array<{ t: string; on: boolean }> = []
    parts.forEach((seg, i) => {
      if (!seg) return
      tokens.push({ t: seg, on: i % 2 === 1 })
    })
    const widths = tokens.map((tok) => {
      setFont(ctx, size, { family: 'sans', weight: 900 })
      return ctx.measureText(tok.t).width
    })
    const total = widths.reduce((a, b) => a + b, 0)
    let x = W / 2 - total / 2
    ctx.save()
    ctx.translate(0, (1 - k) * S * 0.06)
    tokens.forEach((tok, i) => {
      setFont(ctx, size, { family: 'sans', weight: 900 })
      if (tok.on) {
        // 蓝色 3D：先深色偏移底，再亮蓝面
        ctx.fillStyle = '#1c2a86'
        ctx.fillText(tok.t, x + size * 0.045, y + size * 0.055)
        const gg = ctx.createLinearGradient(0, y - size * 0.6, 0, y + size * 0.3)
        gg.addColorStop(0, '#8fc0ff')
        gg.addColorStop(1, '#2b3fd6')
        ctx.fillStyle = gg
      } else {
        ctx.fillStyle = '#12131a'
      }
      ctx.fillText(tok.t, x, y)
      x += widths[i]
    })
    ctx.restore()
    y += size * 1.22
  }
}

export type CardLook = 'dark' | 'light' | 'glass'

export function cardRect(ctx: Ctx, x: number, y: number, w: number, h: number, look: CardLook, round: number, shadow = true): void {
  const r = Math.min(w, h) * round
  const path = rrPath(x, y, w, h, r)
  ctx.save()
  if (shadow) {
    ctx.shadowColor = 'rgba(28,28,48,0.18)'
    ctx.shadowBlur = Math.min(w, h) * 0.06
    ctx.shadowOffsetY = Math.min(w, h) * 0.028
  }
  if (look === 'dark') {
    const g = ctx.createLinearGradient(x, y, x, y + h)
    g.addColorStop(0, '#2b2e38')
    g.addColorStop(1, '#1b1e26')
    ctx.fillStyle = g
  } else if (look === 'light') {
    ctx.fillStyle = '#fbfbfe'
  } else {
    ctx.fillStyle = 'rgba(255,255,255,0.55)'
  }
  ctx.fill(path)
  ctx.restore()
  if (look === 'glass') {
    ctx.save()
    ctx.strokeStyle = 'rgba(255,255,255,0.7)'
    ctx.lineWidth = Math.min(w, h) * 0.012
    ctx.stroke(path)
    ctx.restore()
  }
}

export function pictFit(ctx: Ctx, pict: Pict | null, x: number, y: number, w: number, h: number, round: number, label = ''): void {
  const r = Math.min(w, h) * round
  ctx.save()
  ctx.clip(rrPath(x, y, w, h, r))
  if (pict) {
    const s = Math.max(w / pict.iw, h / pict.ih)
    const dw = pict.iw * s
    const dh = pict.ih * s
    ctx.drawImage(pict.img, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh)
    // 图上压一层柔光，卡片统一色调
    const g = ctx.createLinearGradient(x, y, x, y + h)
    g.addColorStop(0, 'rgba(120,120,180,0.12)')
    g.addColorStop(1, 'rgba(20,20,40,0.18)')
    ctx.fillStyle = g
    ctx.fillRect(x, y, w, h)
  } else {
    const g = ctx.createLinearGradient(x, y, x + w, y + h)
    g.addColorStop(0, '#4b5262')
    g.addColorStop(1, '#2b2f3a')
    ctx.fillStyle = g
    ctx.fillRect(x, y, w, h)
    if (label) {
      // 没图时把素材标题写在卡上（参考图里的便签卡）
      const size = Math.min(h * 0.22, w / Math.max(4, label.length) * 1.7)
      setFont(ctx, size, { family: 'sans', weight: 800 })
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillStyle = 'rgba(255,255,255,0.92)'
      ctx.fillText(label, x + w / 2, y + h / 2, w * 0.86)
    }
  }
  ctx.restore()
}

export function numBadge(ctx: Ctx, x: number, y: number, r: number, n: number): void {
  ctx.save()
  const g = ctx.createLinearGradient(x, y - r, x, y + r)
  g.addColorStop(0, '#8fc0ff')
  g.addColorStop(1, '#2b3fd6')
  ctx.fillStyle = g
  ctx.beginPath()
  ctx.arc(x, y, r, 0, TAU)
  ctx.fill()
  ctx.fillStyle = '#ffffff'
  setFont(ctx, r * 1.25, { family: 'sans', weight: 900 })
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(String(n), x, y + r * 0.04)
  ctx.restore()
}

/** 3D 蓝色大数字（缩略展示里压在每张卡中间，参考图 2） */
function bigNumber(ctx: Ctx, cx: number, cy: number, size: number, n: number): void {
  ctx.save()
  setFont(ctx, size, { family: 'sans', weight: 900 })
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = '#1c2a86'
  ctx.fillText(String(n), cx + size * 0.05, cy + size * 0.06)
  const g = ctx.createLinearGradient(0, cy - size * 0.5, 0, cy + size * 0.4)
  g.addColorStop(0, '#8f9dff')
  g.addColorStop(1, '#3a3fe0')
  ctx.fillStyle = g
  ctx.fillText(String(n), cx, cy)
  ctx.restore()
}

/**
 * 每个内容「讲到」的秒数（相对效果条）：times 参数 → 素材在轨道上的起点（引擎填的 __materialAt）→ 缺省值。
 * 缺省：缩略展示每张隔 gap 秒依次弹出；单张 / 水平滑动按效果条时长平均分。结果保证不倒退。
 */
export function cueTimes(v: MotionValues, n: number, dur: number, overview: boolean): number[] {
  const parse = (raw: string): number[] => raw.split(',').map((s) => (s.trim() ? parseFloat(s.trim()) : NaN))
  const own = parse(wstr(v, 'times', ''))
  const mat = parse(wstr(v, '__materialAt', ''))
  const out: number[] = []
  for (let i = 0; i < n; i += 1) {
    const a = own[i]
    const b = mat[i]
    const fallback = overview ? i * 0.35 : (i * Math.max(0.5, dur)) / Math.max(1, n)
    const at = Number.isFinite(a) ? a : Number.isFinite(b) ? b : fallback
    out.push(Math.max(i ? out[i - 1] : 0, i === 0 ? Math.max(0, Math.min(at, dur)) : at))
  }
  return out
}

/** 现在讲到第几个（最后一个 cue ≤ t 的那个） */
export function cueIndex(cues: number[], t: number): number {
  let c = 0
  for (let i = 1; i < cues.length; i += 1) if (t >= cues[i]) c = i
  return c
}

type Card = { pict: Pict | null; label: string; index: number }

/** 一张素材卡（底卡 + 画面 / 便签字）；shadow = false 用在滑动拖影上（投影每次都要模糊，拖影画好几遍太贵） */
function drawCard(ctx: Ctx, card: Card, x: number, y: number, w: number, h: number, look: CardLook, S: number, badge: boolean, shadow = true): void {
  const round = 0.08
  cardRect(ctx, x, y, w, h, look, round, shadow)
  pictFit(ctx, card.pict, x + w * 0.02, y + h * 0.02, w * 0.96, h * 0.96, round, card.label)
  if (badge) numBadge(ctx, x + w * 0.085, y + h * 0.14, S * 0.026, card.index + 1)
}

/** 单张 / 滑动时卡片的尺寸：有图按图的比例，没图按 1.35:1 便签 */
function cardSize(W: number, zoneH: number, pict: Pict | null): [number, number] {
  const aspect = pict ? clamp(pict.iw / Math.max(1, pict.ih), 0.6, 2.4) : 1.35
  let w = W * 0.8
  let h = w / aspect
  if (h > zoneH * 0.92) {
    h = zoneH * 0.92
    w = h * aspect
  }
  return [w, h]
}

/** 标签条（参考图 2 / 3 的 MON TUE WED…）：深色圆角条，讲到第几个就有白色胶囊滑到第几个 */
function tabBar(ctx: Ctx, CX: number, W: number, S: number, labels: string[], y: number, h: number, active: number, enter: number): void {
  const n = labels.length
  if (!n) return
  const w = Math.min(W * 0.78, W * 0.16 * n + W * 0.06)
  const x = CX - w / 2
  const k = easeBack(enter, 1.1)
  ctx.save()
  ctx.globalAlpha = clamp01(enter * 1.5)
  ctx.translate(CX, y + h / 2)
  ctx.scale(clamp(k, 0.5, 1.1), clamp(k, 0.5, 1.1))
  ctx.translate(-CX, -(y + h / 2))
  ctx.save()
  ctx.shadowColor = 'rgba(28,28,48,0.25)'
  ctx.shadowBlur = h * 0.4
  ctx.shadowOffsetY = h * 0.12
  ctx.fillStyle = 'rgba(32,34,40,0.94)'
  ctx.fill(rrPath(x, y, w, h, h * 0.24))
  ctx.restore()
  const cell = w / n
  if (active >= 0) {
    const pos = clamp(active, 0, n - 1)
    ctx.fillStyle = '#ffffff'
    ctx.fill(rrPath(x + cell * pos + h * 0.1, y + h * 0.1, cell - h * 0.2, h * 0.8, h * 0.2))
  }
  setFont(ctx, h * 0.38, { family: 'sans', weight: 800 })
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  labels.forEach((label, i) => {
    const on = active >= 0 && Math.abs(i - active) < 0.5
    ctx.fillStyle = on ? '#111318' : 'rgba(255,255,255,0.72)'
    ctx.fillText(label, x + cell * (i + 0.5), y + h * 0.53, cell * 0.9)
    if (i > 0) {
      ctx.fillStyle = 'rgba(255,255,255,0.18)'
      ctx.fillRect(x + cell * i - 0.5, y + h * 0.3, Math.max(1, S * 0.0015), h * 0.4)
    }
  })
  ctx.restore()
}

/**
 * 素材区：缩略展示 / 单张 / 水平滑动。
 *
 * - overview（图 2）：几张缩略卡按 times 依次弹出，每张中间压一个 3D 蓝色编号，表示「有几个内容要讲」；
 * - one（图 3）：一次只放一张，讲到第 N 个内容（times[N]）时这一张缩走、下一张弹进来；
 * - slide（图 4→5→6）：一次只放一张，讲到第 N 个内容时当前这张往左滑出、下一张从右边滑进来（带横向拖影），
 *   中间不讲的时候卡片停着不动 —— 不是一直转的轮播。
 * 标签条（tabs）跟着讲到第几个亮第几个。
 */
function materialZone(
  ctx: Ctx,
  X0: number,
  W: number,
  S: number,
  v: MotionValues,
  tools: Eb3Tools,
  t: number,
  dur: number,
  zoneY: number,
  zoneH: number
): void {
  const CX = X0 + W / 2
  const labels = listOf(wstr(v, 'items', '')).slice(0, 6)
  const picts = ['img', 'img2', 'img3', 'img4', 'img5', 'img6'].map((key) => pictOf(tools.image(wstr(v, key, '')) ?? null))
  let lastPict = -1
  picts.forEach((p, i) => {
    if (p) lastPict = i
  })
  const mode = wstr(v, 'mode', 'overview')
  const overview = mode !== 'one' && mode !== 'slide'
  const n = clamp(Math.max(labels.length, lastPict + 1, overview ? 2 : 1), 1, 6)
  const cards: Card[] = Array.from({ length: n }, (_, i) => ({ pict: picts[i] ?? null, label: labels[i] ?? '', index: i }))
  const look = (wstr(v, 'card', 'dark') as CardLook) || 'dark'
  const bounce = clamp01(wnum(v, 'bounce', 0.35))
  const inSec = Math.max(0.15, clamp(wnum(v, 'inSec', 0.5), 0, 2))
  const cues = cueTimes(v, n, dur, overview)
  const c = cueIndex(cues, t)
  const slideSec = clamp(wnum(v, 'slideSec', 0.45), 0.15, 1.2)

  // 标签条
  const tabs = listOf(wstr(v, 'tabs', '')).slice(0, 7)
  if (tabs.length) {
    const barH = zoneH * 0.14
    let active = -1
    if (!overview) {
      active = c
      const p = c > 0 ? clamp01((t - cues[c]) / slideSec) : 1
      if (p < 1) active = lerp(c - 1, c, easeInOut(p))
    }
    tabBar(ctx, CX, W, S, tabs, zoneY, barH, active, clamp01(t / inSec))
    zoneY += barH * 1.45
    zoneH -= barH * 1.45
  }

  if (overview) {
    const cols = n <= 3 ? n : 3
    const rows = Math.ceil(n / cols)
    const gapX = W * 0.032
    const gapY = zoneH * 0.06
    const w = (W * 0.86 - gapX * (cols - 1)) / cols
    const h = Math.min((zoneH * 0.94 - gapY * (rows - 1)) / rows, w / 1.0)
    const startY = zoneY + (zoneH - (rows * h + gapY * (rows - 1))) / 2
    for (let i = 0; i < n; i += 1) {
      const row = Math.floor(i / cols)
      const inRow = Math.min(cols, n - row * cols)
      const col = i - row * cols
      const k = easeBack((t - cues[i]) / inSec, bounce)
      if (k <= 0.001) continue
      // 最后一行不满时居中（参考图 2：3 + 2）
      const rowW = inRow * w + (inRow - 1) * gapX
      const x = CX - rowW / 2 + col * (w + gapX)
      const y = startY + row * (h + gapY) + (1 - clamp01(k)) * S * 0.04
      ctx.save()
      ctx.globalAlpha = clamp01(k * 1.4)
      ctx.translate(x + w / 2, y + h / 2)
      ctx.scale(clamp(k, 0.3, 1.12), clamp(k, 0.3, 1.12))
      ctx.translate(-(x + w / 2), -(y + h / 2))
      drawCard(ctx, cards[i], x, y, w, h, look, S, false)
      bigNumber(ctx, x + w / 2, y + h * 0.52, Math.min(w, h) * 0.62, i + 1)
      ctx.restore()
    }
    return
  }

  const place = (card: Card): [number, number, number, number] => {
    const [w, h] = cardSize(W, zoneH, card.pict)
    return [CX - w / 2, zoneY + (zoneH - h) / 2, w, h]
  }
  const badge = (card: Card): boolean => !card.pict && Boolean(card.label)
  const popIn = (card: Card, k: number): void => {
    if (k <= 0.001) return
    const [x, y, w, h] = place(card)
    const s = clamp(k, 0.3, 1.12)
    ctx.save()
    ctx.globalAlpha = clamp01(k * 1.4)
    ctx.translate(CX, y + h / 2 + (1 - clamp01(k)) * S * 0.04)
    ctx.scale(s, s)
    ctx.translate(-CX, -(y + h / 2))
    drawCard(ctx, card, x, y, w, h, look, S, badge(card))
    ctx.restore()
  }
  const since = t - cues[c]

  if (mode === 'one') {
    // 上一张缩小淡出（0.22 秒），这一张弹进来
    if (c > 0 && since < 0.22) {
      const q = 1 - since / 0.22
      const prev = cards[c - 1]
      const [x, y, w, h] = place(prev)
      ctx.save()
      ctx.globalAlpha = q
      ctx.translate(CX, y + h / 2)
      ctx.scale(0.85 + 0.15 * q, 0.85 + 0.15 * q)
      ctx.translate(-CX, -(y + h / 2))
      drawCard(ctx, prev, x, y, w, h, look, S, badge(prev))
      ctx.restore()
    }
    popIn(cards[c], easeBack(since / inSec, bounce))
    return
  }

  // slide：第一张弹进来；之后每讲到下一个内容，当前这张往左滑出、下一张从右边滑进来
  if (c === 0 || since >= slideSec) {
    if (c === 0) popIn(cards[0], easeBack(since / inSec, bounce))
    else {
      const [x, y, w, h] = place(cards[c])
      drawCard(ctx, cards[c], x, y, w, h, look, S, badge(cards[c]))
    }
    return
  }
  const p = clamp01(since / slideSec)
  const e = easeInOut(p)
  const span = W * 0.5 + W * 0.42 + W * 0.04
  // 速度（每秒多少像素）→ 拖影长度：中段最快，两头停稳
  const speed = Math.sin(Math.PI * p)
  const smear = S * 0.09 * speed
  const slideCard = (card: Card, offset: number): void => {
    const [x, y, w, h] = place(card)
    const cx = x + offset
    if (cx + w < X0 - W * 0.6 || cx > X0 + W * 1.6) return
    if (smear > 1) {
      // 横向拖影：往运动反方向（右边，卡往左走）叠几层淡的
      for (let g = 4; g >= 1; g -= 1) {
        ctx.save()
        ctx.globalAlpha = 0.16 * (1 - g / 5)
        drawCard(ctx, card, cx + (smear * g) / 4, y, w, h, look, S, badge(card), false)
        ctx.restore()
      }
    }
    drawCard(ctx, card, cx, y, w, h, look, S, badge(card))
  }
  slideCard(cards[c - 1], -e * span)
  slideCard(cards[c], (1 - e) * span)
}

// ── 人物窗：原画（带原背景）在窗里，抠像人整身叠在上面，人头探出窗沿 ──────────

type Win = { x: number; y: number; w: number; h: number }

let origCanvas: HTMLCanvasElement | null = null

/**
 * 抠像层下面那段原画（引擎按 matte_layer 的三明治找到、交给参数 __orig，见 engine.ts 的 attachOriginalPlates），
 * 画成和本层快照一样的坐标（源画面落在 box 里），这样两者套同一个变换就能逐像素对齐。
 */
export function originalFrame(tools: Eb3Tools, v: MotionValues, box: Box, W: number, H: number): HTMLCanvasElement | null {
  const token = wstr(v, '__orig', '')
  if (!token) return null
  const pict = pictOf(tools.image(token) ?? null)
  if (!pict || typeof document === 'undefined') return null
  origCanvas ??= document.createElement('canvas')
  if (origCanvas.width !== W || origCanvas.height !== H) {
    origCanvas.width = W
    origCanvas.height = H
  }
  const g = origCanvas.getContext('2d')
  if (!g) return null
  g.setTransform(1, 0, 0, 1, 0, 0)
  g.clearRect(0, 0, W, H)
  g.drawImage(pict.img, box.x, box.y, box.w, box.h)
  return origCanvas
}

/**
 * 人在窗里怎么摆（work 坐标 → 窗坐标：p' = p * s + d）。
 * - 抠像：窗顶边落在脸上 earCut 那条线（默认 0.45 ≈ 耳朵），以上的头由抠像人探出窗沿；
 * - 没抠像：窗顶边留在头顶上方，整个头都在窗里。
 * 缩放取「脸宽 ≈ 画宽 24% × personScale」，再保证原画把窗铺满（左右、到窗底都不露底）；脸水平居中，铺不满时贴边。
 */
function placeInWindow(W: number, H: number, box0: Box, face: Box, matted: boolean, v: MotionValues, win: Win, headTop: number | null): { s: number; dx: number; dy: number; win: Win } {
  // 只在源画面真正有画的那块里取景：本层超出画布的部分快照里是空的，拉进窗里就是一块没画面
  const box = contentRect(box0, W, H)
  const earCut = clamp01(wnum(v, 'earCut', 0.45))
  const cut = matted ? face.y + face.h * earCut : face.y - face.h * 0.42
  const bottom = box.y + box.h
  const pScale = clamp(wnum(v, 'personScale', 1), 0.5, 1.6)
  // 大小按「探出窗沿那截头有多高」定：参考图里头顶到窗沿约占画面 10%（personScale 乘上去）；没抠像时按脸宽（脸宽 ≈ 画宽 24%）
  const top0 = headTop ?? face.y - face.h * 0.3
  const want = matted
    ? (H * 0.1 * pScale) / Math.max(1, cut - top0)
    : (W * 0.24 * pScale) / Math.max(1, face.w)
  // 原画要铺到窗底；横向允许比窗窄一点（竖拍素材放进宽窗时人会被放得太大）——窄了就把窗收窄到原画的宽度，不露底
  const sCoverW = win.w / Math.max(1, box.w)
  const sCoverV = win.h / Math.max(1, bottom - Math.max(box.y, cut))
  const s = Math.max(want, sCoverV, sCoverW * 0.68)
  let fit: Win = win
  if (box.w * s < win.w) {
    const w = box.w * s
    fit = { x: W / 2 - w / 2, y: win.y, w, h: win.h }
  }
  const top = Math.max(box.y, cut)
  const dy = fit.y - top * s
  const fcx = face.x + face.w / 2
  const dx = clamp(W / 2 - fcx * s, fit.x + fit.w - (box.x + box.w) * s, fit.x - box.x * s)
  return { s, dx, dy, win: fit }
}

function personWindow(
  ctx: Ctx,
  W: number,
  H: number,
  S: number,
  v: MotionValues,
  snap: HTMLCanvasElement,
  orig: HTMLCanvasElement | null,
  box: Box,
  face: Box,
  matted: boolean,
  win0: Win,
  clipId: string
): void {
  const round = clamp01(wnum(v, 'winRound', 0.035)) * 1.6
  const shadow = clamp01(wnum(v, 'winShadow', 0.5))
  const glow = clamp01(wnum(v, 'glow', 0.5))
  const head = matted ? matteHead(snap, box) : null
  const { s, dx, dy, win } = placeInWindow(W, H, box, face, matted, v, win0, head ? head.top : null)
  const path = rrPath(win.x, win.y, win.w, win.h, Math.min(win.w, win.h) * round)
  const dw = W * s
  const dh = H * s

  // 窗投影（先画，压在窗下面）
  if (shadow > 0.01) {
    ctx.save()
    ctx.shadowColor = `rgba(30,28,60,${0.45 * shadow})`
    ctx.shadowBlur = S * 0.05 * shadow
    ctx.shadowOffsetY = S * 0.012 * shadow
    ctx.fillStyle = '#2a2d36'
    ctx.fill(path)
    ctx.restore()
  }

  // 窗里：抠像时画原画（带原背景），没抠像时就是本层画面
  ctx.save()
  ctx.clip(path)
  if (matted) {
    if (orig) ctx.drawImage(orig, dx, dy, dw, dh)
    else {
      // 单层抠像（apply_matting 直接换了素材）拿不到原画：先垫一层深色，日志里提示改用 matte_layer
      const g = ctx.createLinearGradient(0, win.y, 0, win.y + win.h)
      g.addColorStop(0, '#4a4f5e')
      g.addColorStop(1, '#262a33')
      ctx.fillStyle = g
      ctx.fillRect(win.x, win.y, win.w, win.h)
      previewLog.warnOnce(
        `eb3-no-orig:${clipId}`,
        'effects',
        '多层版式 的人物窗里没有原画：这段是直接抠像（apply_matting）换了素材，原画面不在下面。要窗里是原背景，改用 matte_layer 抠出一层（原画面留在下面），效果加在抠好的那层上',
        { clipId }
      )
    }
  } else {
    // 人物框下方的圆角出血不计入可见高度。
    const visible = { ...win, h: Math.min(win.h, H - win.y) }
    drawHostFramed(ctx, snap, box, W, H, face, visible, .5, .1, wnum(v, 'personScale', 1))
  }
  ctx.restore()

  // 窗沿描一圈细亮边，窗在方格纸上更立体
  ctx.save()
  ctx.strokeStyle = 'rgba(255,255,255,0.35)'
  ctx.lineWidth = Math.max(1, S * 0.002)
  ctx.stroke(path)
  ctx.restore()

  if (!matted) return
  // 抠像人：窗那一竖条里整身画上去，窗沿以上就是探出来的头（外发光只给探出来那截）
  const strip = new Path2D()
  strip.rect(win.x, -H, win.w, win.y + win.h + H)
  if (glow > 0.01) {
    ctx.save()
    const above = new Path2D()
    above.rect(win.x - S * 0.2, -H, win.w + S * 0.4, win.y + H + S * 0.01)
    ctx.clip(above)
    ctx.shadowColor = `rgba(236,232,255,${0.9 * glow})`
    ctx.shadowBlur = S * 0.045 * glow
    ctx.drawImage(snap, dx, dy, dw, dh)
    ctx.restore()
  }
  ctx.save()
  ctx.clip(strip)
  ctx.drawImage(snap, dx, dy, dw, dh)
  ctx.restore()
}

/** 开场缩小：画面先放大，播放时缩小到位 */
function openZoomOf(v: MotionValues, t: number): number {
  const openZoom = clamp(wnum(v, 'openZoom', 1.1), 1, 1.4)
  const openSec = clamp(wnum(v, 'openSec', 1.1), 0, 3)
  return openZoom > 1.001 && openSec > 0.01 ? lerp(openZoom, 1, easeOut(t / openSec)) : 1
}

// ── 两个效果的绘制 ──────────────────────────────────────────────────

function paintGrid(work: HTMLCanvasElement, ctx: Ctx, box: Box, item: FxItem, v: MotionValues, tools: Eb3Tools): void {
  const { W, H, S, land } = frameOf(work)
  const t = timeOf(item)
  const inSec = clamp(wnum(v, 'inSec', 0.5), 0, 2)
  const enter = inSec > 0.01 ? easeOut(t / inSec) : 1
  const zoom = openZoomOf(v, t)
  // 抠像判断读本层像素：要在动本层之前
  const matted = isMatted(work, ctx, box, item)
  const snap = tools.snapshot('eb3-grid', work)
  const face = faceRect(item, box, snap)
  const orig = matted ? originalFrame(tools, v, box, W, H) : null
  const winPos = wstr(v, 'winPos', 'bottom')
  const winH = clamp(wnum(v, 'winH', 0.42), 0.2, 0.85) * H
  const w = W * 0.89
  const x = (W - w) / 2
  const win: Win =
    winPos === 'center'
      ? { x, y: (H - winH) / 2, w, h: winH }
      : winPos === 'top'
        ? { x, y: H * 0.04, w, h: winH }
        : { x, y: H - winH, w, h: winH + S * 0.08 }
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.clearRect(0, 0, W, H)
  ctx.translate(W / 2, H / 2)
  ctx.scale(zoom, zoom)
  ctx.translate(-W / 2, -H / 2)
  gridPaper(ctx, W, H, v)
  if (snap) {
    ctx.save()
    ctx.globalAlpha = enter
    personWindow(ctx, W, H, S, v, snap, orig, box, face, matted, win, item.clipId ?? '')
    ctx.restore()
  }
  titleBlock(ctx, W, H, S, v, enter, land)
  ctx.restore()
}

function paintSplit(work: HTMLCanvasElement, ctx: Ctx, box: Box, item: FxItem, v: MotionValues, tools: Eb3Tools): void {
  const { W, H, S, land } = frameOf(work)
  const t = timeOf(item)
  const dur = Math.max(0.5, item.duration ?? 6)
  const inSec = clamp(wnum(v, 'inSec', 0.5), 0, 2)
  const enter = inSec > 0.01 ? easeOut(t / inSec) : 1
  const zoom = openZoomOf(v, t)
  const matted = isMatted(work, ctx, box, item)
  const snap = tools.snapshot('eb3-split', work)
  const face = faceRect(item, box, snap)
  const orig = matted ? originalFrame(tools, v, box, W, H) : null
  const winH = clamp(wnum(v, 'winH', 0.3), 0.2, 0.6) * H
  const cardZone = clamp(wnum(v, 'cardZone', 0.34), 0.2, 0.6)
  const titleZone = clamp(wnum(v, 'titleY', 0.13), 0.08, 0.28) + 0.07
  const w = W * 0.89
  const win: Win = { x: (W - w) / 2, y: H - winH, w, h: winH + S * 0.08 }

  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.clearRect(0, 0, W, H)
  ctx.translate(W / 2, H / 2)
  ctx.scale(zoom, zoom)
  ctx.translate(-W / 2, -H / 2)
  gridPaper(ctx, W, H, v)
  titleBlock(ctx, W, H, S, v, enter, land)
  materialZone(ctx, 0, W, S, v, tools, t, dur, H * titleZone, H * cardZone)
  // 人物窗最后画：探出来的头压在素材区下沿前面
  if (snap) {
    ctx.save()
    ctx.globalAlpha = enter
    personWindow(ctx, W, H, S, v, snap, orig, box, face, matted, win, item.clipId ?? '')
    ctx.restore()
  }
  ctx.restore()
}


// ── fx-eb3-dock：人下方叠加区（第二种剪辑风格） ─────────────────────────

/** 一行字，**词** 上蓝色 3D；返回宽度。align = 'center' 时以 cx 居中 */
export function markupLine(ctx: Ctx, raw: string, cx: number, cy: number, size: number, fill = '#12131a'): number {
  const tokens: Array<{ t: string; on: boolean }> = []
  raw.split('**').forEach((seg, i) => {
    if (seg) tokens.push({ t: seg, on: i % 2 === 1 })
  })
  setFont(ctx, size, { family: 'sans', weight: 900 })
  const widths = tokens.map((tok) => ctx.measureText(tok.t).width)
  const total = widths.reduce((a, b) => a + b, 0)
  let x = cx - total / 2
  ctx.textAlign = 'left'
  ctx.textBaseline = 'middle'
  tokens.forEach((tok, i) => {
    if (tok.on) {
      ctx.fillStyle = '#1c2a86'
      ctx.fillText(tok.t, x + size * 0.045, cy + size * 0.055)
      const g = ctx.createLinearGradient(0, cy - size * 0.6, 0, cy + size * 0.3)
      g.addColorStop(0, '#8fc0ff')
      g.addColorStop(1, '#2b3fd6')
      ctx.fillStyle = g
    } else ctx.fillStyle = fill
    ctx.fillText(tok.t, x, cy)
    x += widths[i]
  })
  return total
}

/**
 * 叠加区放在哪（work 坐标）：
 * - 竖屏：人头下方，上沿不高于肩膀（下巴往下约 0.3 个脸高），横向居中，高 dockH；
 * - 横屏：人的左边或右边（auto = 离脸远、空的那边），纵向在画面中段。
 */
function dockZone(W: number, H: number, face: Box, land: boolean, v: MotionValues): Box {
  if (land) {
    const zw = clamp(wnum(v, 'dockW', 0.34), 0.15, 0.6) * W
    const fcx = face.x + face.w / 2
    const sideP = wstr(v, 'side', 'auto')
    const right = sideP === 'right' || (sideP === 'auto' && fcx < W / 2)
    const gap = face.w * 0.75
    const x = right ? clamp(face.x + face.w + gap, W * 0.5, W * 0.96 - zw) : clamp(face.x - gap - zw, W * 0.04, W * 0.5 - zw)
    const zh = H * 0.56
    return { x, y: H * 0.22 + clamp(wnum(v, 'shift', 0), -0.2, 0.2) * H, w: zw, h: zh }
  }
  // 上沿：肩膀（下巴往下一点），不往上越；下沿：留出字幕那一带（字幕放在 0.86–0.9）。脸很大、地方不够时先收矮，再贴着下沿放
  const shoulder = face.y + face.h * 1.15
  const floor = H * 0.82
  const top = Math.max(H * 0.3, shoulder) + clamp(wnum(v, 'shift', 0), -0.2, 0.2) * H
  const zh = clamp(Math.min(clamp(wnum(v, 'dockH', 0.24), 0.1, 0.5) * H, floor - top), H * 0.12, H * 0.5)
  const y = clamp(top, H * 0.25, floor - zh)
  return { x: W * 0.07, y, w: W * 0.86, h: zh }
}

function paintDock(work: HTMLCanvasElement, ctx: Ctx, box: Box, item: FxItem, v: MotionValues, tools: Eb3Tools): void {
  const { W, H, S, land } = frameOf(work)
  const t = timeOf(item)
  const dur = Math.max(0.5, item.duration ?? 5)
  const face = faceRect(item, box, null)
  const zone = dockZone(W, H, face, land, v)
  const outSec = clamp(wnum(v, 'outSec', 0.25), 0, 1)
  const fade = outSec > 0.01 ? clamp01((dur - t) / outSec) : 1
  if (fade <= 0.001) return
  const kind = wstr(v, 'kind', 'media')
  const inSec = Math.max(0.15, clamp(wnum(v, 'inSec', 0.45), 0, 2))
  const bounce = clamp01(wnum(v, 'bounce', 0.35))
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalAlpha = fade
  if (kind === 'keyword') {
    const text = wstr(v, 'text', '').trim()
    if (text) {
      const k = easeBack(t / inSec, bounce)
      const plain = text.replace(/\*\*/g, '')
      let size = Math.min(zone.h * 0.34, S * 0.075)
      setFont(ctx, size, { family: 'sans', weight: 900 })
      const tw = ctx.measureText(plain).width
      if (tw > zone.w * 0.84) size *= (zone.w * 0.84) / tw
      setFont(ctx, size, { family: 'sans', weight: 900 })
      const cw = Math.min(zone.w, ctx.measureText(plain).width + size * 1.4)
      const ch = size * 1.9
      const cx = zone.x + zone.w / 2
      const cy = zone.y + zone.h / 2
      if (k > 0.001) {
        ctx.save()
        ctx.globalAlpha = fade * clamp01(k * 1.4)
        ctx.translate(cx, cy + (1 - clamp01(k)) * S * 0.04)
        ctx.scale(clamp(k, 0.3, 1.12), clamp(k, 0.3, 1.12))
        ctx.translate(-cx, -cy)
        cardRect(ctx, cx - cw / 2, cy - ch / 2, cw, ch, (wstr(v, 'card', 'light') as CardLook) || 'light', 0.22)
        markupLine(ctx, text, cx, cy + size * 0.04, size, wstr(v, 'card', 'light') === 'dark' ? '#ffffff' : '#12131a')
        ctx.restore()
      }
    }
  } else if (kind === 'chain') {
    const words = listOf(wstr(v, 'items', '')).slice(0, 6)
    const n = words.length
    if (n) {
      const cues = cueTimes(v, n, dur, false)
      const rows = n > 4 ? 2 : 1
      const perRow = Math.ceil(n / rows)
      const size = Math.min(zone.h / (rows * 2.4), S * 0.062)
      const look = (wstr(v, 'card', 'light') as CardLook) || 'light'
      const pos = words.map((_, i) => {
        const r = Math.floor(i / perRow)
        const inRow = Math.min(perRow, n - r * perRow)
        const c = i - r * perRow
        // 第二行反着排（蛇形），连线不用横穿整行
        const col = r % 2 === 1 ? inRow - 1 - c : c
        const cellW = zone.w / inRow
        return [zone.x + cellW * (col + 0.5), zone.y + zone.h * (rows === 1 ? 0.5 : r === 0 ? 0.3 : 0.72)] as [number, number]
      })
      // 先画连线（压在胶囊下面）：讲到第 i 个之前 0.3 秒，线从上一个长过来
      ctx.save()
      ctx.strokeStyle = '#3a4bdc'
      ctx.lineWidth = Math.max(2, S * 0.005)
      ctx.lineCap = 'round'
      for (let i = 1; i < n; i += 1) {
        const p = clamp01((t - (cues[i] - 0.3)) / 0.3)
        if (p <= 0) continue
        const [x0, y0] = pos[i - 1]
        const [x1, y1] = pos[i]
        ctx.beginPath()
        ctx.moveTo(x0, y0)
        ctx.lineTo(lerp(x0, x1, easeOut(p)), lerp(y0, y1, easeOut(p)))
        ctx.stroke()
      }
      ctx.restore()
      words.forEach((word, i) => {
        const k = easeBack((t - cues[i]) / inSec, bounce)
        if (k <= 0.001) return
        const [cx, cy] = pos[i]
        setFont(ctx, size, { family: 'sans', weight: 900 })
        const pw = Math.min(zone.w / perRow - S * 0.02, ctx.measureText(word).width + size * 1.3)
        const ph = size * 1.75
        const active = cueIndex(cues, t) === i
        ctx.save()
        ctx.globalAlpha = fade * clamp01(k * 1.4)
        ctx.translate(cx, cy)
        const sc = clamp(k, 0.3, 1.12) * (active ? 1.06 : 1)
        ctx.scale(sc, sc)
        ctx.translate(-cx, -cy)
        cardRect(ctx, cx - pw / 2, cy - ph / 2, pw, ph, look, 0.45)
        if (active) {
          ctx.save()
          ctx.strokeStyle = '#3a4bdc'
          ctx.lineWidth = Math.max(2, S * 0.004)
          ctx.stroke(rrPath(cx - pw / 2, cy - ph / 2, pw, ph, ph * 0.45))
          ctx.restore()
        }
        setFont(ctx, size, { family: 'sans', weight: 900 })
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.fillStyle = look === 'dark' ? '#ffffff' : active ? '#2b3fd6' : '#12131a'
        ctx.fillText(word, cx, cy + size * 0.04, pw * 0.9)
        ctx.restore()
      })
    }
  } else {
    // 素材卡：只在叠加区里滑（不从人脸前面横穿过去）
    ctx.save()
    const clipR = new Path2D()
    clipR.rect(zone.x - S * 0.04, zone.y - S * 0.04, zone.w + S * 0.08, zone.h + S * 0.08)
    ctx.clip(clipR)
    materialZone(ctx, zone.x, zone.w, S, v, tools, t, dur, zone.y, zone.h)
    ctx.restore()
  }
  ctx.restore()
}

// ── 工作入口 ────────────────────────────────────────────────────────

const PAINTERS: Record<string, (work: HTMLCanvasElement, ctx: Ctx, box: Box, item: FxItem, v: MotionValues, tools: Eb3Tools) => void> = {
  'fx-eb3-grid': paintGrid,
  'fx-eb3-split': paintSplit,
  'fx-eb3-dock': paintDock
}

/**
 * work 阶段：按效果条顺序逐个改写本层画面。
 * 同一层叠多条 fx-eb3-* 时按效果条顺序画，后面盖前面（和人像排版 同规则）。
 */
export type Eb3Painter = (work: HTMLCanvasElement, ctx: Ctx, box: Box, item: FxItem, v: MotionValues, tools: Eb3Tools) => void

export function applyEb3Work(work: HTMLCanvasElement, ctx: Ctx, box: Box, effects: FxItem[], tools: Eb3Tools, extra?: Record<string, Eb3Painter>): void {
  for (const item of effects) {
    const paint = PAINTERS[item.id] ?? extra?.[item.id]
    if (!paint) continue
    const v = tools.values(item)
    ctx.save()
    try {
      if((item.id==='fx-eb5-frenzy'&&String(v.__objectState).includes('fz-back'))||item.id.startsWith('fx-e18-')||item.id==='fx-eb3-duotone'||item.id==='fx-eb5-filterbeat'||item.id==='fx-eb5-paintframe')paint(work,ctx,box,item,v,tools)
      else withPaintObjects(ctx,v,(surface,at)=>paint(at==null?work:surface.canvas,surface,box,at==null?item:{
        ...item,time:at,progress:at/Math.max(.0001,item.duration??1)
      },v,tools),item.time??0)
    } catch (error) {
      previewLog.error('effects', `「${item.id}」绘制失败`, error)
    } finally {
      ctx.restore()
    }
  }
}

// ── 面板缩略图（没有示例素材时的兜底示意图） ──────────────────────────

export function paintEb3Thumb(ctx: Ctx, id: string, width: number, height: number): boolean {
  if (!EB3_IDS.has(id)) return false
  const W = width
  const H = height
  const S = Math.min(W, H)
  if (id === 'fx-eb3-dock') {
    // 主画面（示意的人）+ 头下方一张白卡
    const bg = ctx.createLinearGradient(0, 0, 0, H)
    bg.addColorStop(0, '#5b6274')
    bg.addColorStop(1, '#2b2f3a')
    ctx.fillStyle = bg
    ctx.fillRect(0, 0, W, H)
    ctx.fillStyle = '#e8c4a8'
    ctx.beginPath()
    ctx.ellipse(W / 2, H * 0.3, S * 0.12, S * 0.15, 0, 0, TAU)
    ctx.fill()
    ctx.fillStyle = '#3a3f4c'
    ctx.fill(rrPath(W / 2 - S * 0.32, H * 0.46, S * 0.64, H * 0.6, S * 0.12))
    cardRect(ctx, W * 0.16, H * 0.6, W * 0.68, H * 0.24, 'light', 0.12)
    setFont(ctx, S * 0.08, { family: 'sans', weight: 900 })
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillStyle = '#2b3fd6'
    ctx.fillText('KEY POINT', W / 2, H * 0.72)
    return true
  }
  // 方格纸
  const g = ctx.createLinearGradient(0, 0, W * 0.12, H)
  g.addColorStop(0, '#c9c8ea')
  g.addColorStop(1, '#f7f6fb')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, W, H)
  ctx.save()
  ctx.globalAlpha = 0.5
  ctx.strokeStyle = '#ffffff'
  ctx.lineWidth = Math.max(1, W * 0.003)
  const step = W / 12
  ctx.beginPath()
  for (let x = step / 2; x < W; x += step) {
    ctx.moveTo(x, 0)
    ctx.lineTo(x, H)
  }
  for (let y = step / 2; y < H; y += step) {
    ctx.moveTo(0, y)
    ctx.lineTo(W, y)
  }
  ctx.stroke()
  ctx.restore()
  // 标题
  const word = (text: string, x: number, y: number, size: number, fill: string): void => {
    setFont(ctx, size, { family: 'sans', weight: 900 })
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillStyle = fill
    ctx.fillText(text, x, y)
  }
  word('PLAN A MONTH', W / 2, H * 0.16, S * 0.11, '#12131a')
  word('IN 60s', W / 2, H * 0.3, S * 0.11, '#2b3fd6')

  if (id === 'fx-eb3-grid') {
    // 视频窗
    const x = W * 0.08
    const y = H * 0.52
    const w = W * 0.84
    const h = H * 0.4
    ctx.save()
    ctx.shadowColor = 'rgba(30,28,60,0.3)'
    ctx.shadowBlur = S * 0.03
    ctx.shadowOffsetY = S * 0.012
    const gg = ctx.createLinearGradient(x, y, x, y + h)
    gg.addColorStop(0, '#4b5262')
    gg.addColorStop(1, '#2b2f3a')
    ctx.fillStyle = gg
    ctx.fill(rrPath(x, y, w, h, S * 0.03))
    ctx.restore()
    return true
  }
  // split：标题 + 三张素材卡 + 人物窗
  const cw = W * 0.24
  const ch = H * 0.16
  const cy = H * 0.46
  for (let i = 0; i < 3; i += 1) {
    const x = W * 0.08 + i * (cw + W * 0.055)
    ctx.save()
    ctx.shadowColor = 'rgba(28,28,48,0.18)'
    ctx.shadowBlur = S * 0.02
    ctx.shadowOffsetY = S * 0.01
    ctx.fillStyle = '#2b2e38'
    ctx.fill(rrPath(x, cy, cw, ch, S * 0.02))
    ctx.restore()
    numBadge(ctx, x + cw * 0.16, cy + ch * 0.28, S * 0.032, i + 1)
  }
  const x = W * 0.08
  const y = H * 0.7
  const w = W * 0.84
  const h = H * 0.24
  ctx.save()
  ctx.shadowColor = 'rgba(30,28,60,0.3)'
  ctx.shadowBlur = S * 0.03
  ctx.shadowOffsetY = S * 0.012
  const gg = ctx.createLinearGradient(x, y, x, y + h)
  gg.addColorStop(0, '#4b5262')
  gg.addColorStop(1, '#2b2f3a')
  ctx.fillStyle = gg
  ctx.fill(rrPath(x, y, w, h, S * 0.03))
  ctx.restore()
  return true
}
