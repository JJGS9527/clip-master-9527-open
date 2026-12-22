/**
 * 网感口播包装·橱窗 A（学自剪辑博主「Z嗯」《高级感口播包装系列14》的模板橱窗，逐帧量过版式与配色）。
 * 每个效果 = 一款完整包装模板：背景风格 + 排版 + 素材位图卡 + 人像处理，都在 work 阶段改写本层画面。
 * 整屏换底不会把口播整屏盖掉：本层是抠像 → 人像整幅压在新底上（巨字垫在人后）；不是抠像 → 人像收进按脸取景的窗口 / 相框。
 * 排版按实测字宽，放不下就缩、小字不低于短边 3.4%；横屏改左字右图。
 *
 * - fx-wg-luxprem 高级感紫波纹：紫渐变等高线底 + 宽字距大字 + 斜体英文 + 相框人像（或素材）+ 双语胶囊条
 * - fx-wg-foodcard healthy 巨字人后：白底橙巨字（抠像时压在人后）+ 胶囊标签 + 三张产品图卡
 * - fx-wg-bignumber 数字大字：琥珀橙渐变 + $200K 式巨字（抠像时压在人后）+ 胶囊 + 引言色块
 * - fx-wg-photocross 十字照片墙：蜜桃渐变 + 人像居中、四张素材十字排开 + 粗体 / 斜体混排标题
 * - fx-wg-uistrip 大字+进度条：白色大字横穿画面（抠像时垫在头顶后，否则在下巴下）+ 第二段字 + 蓝色 UI 进度条（避开脸）
 * - fx-wg-designsel 设计软件选区：粉点阵底 + 两色排版 + 斜线贴纸 + 人像选区框（虚线 + 角柄 + 尺寸签）+ 圆头像插入
 * - fx-wg-halftonecard 半调网点照片卡：蜜桃网点纸底 + 倾斜黑白照片卡（素材或人像）+ 宽字距字
 * - fx-wg-avatarcluster 头像星座簇：白网格底 + 人像大圆居中、素材小圆环绕 + 粗黑 / 蓝斜体混排 + 卷角
 *
 * 素材位（img/img2/img3…）从时间线轨道收图（与并列句一样），没素材时画占位图。
 */

import { boolParam, numParam, strParam, type MotionValues } from './motionParams'
import { rrPath } from './fxZen'
import {
  B,
  C,
  FRAMING,
  I,
  R,
  T,
  capsule,
  clamp,
  clamp01,
  drawRun,
  easeOutBack,
  easeOutCubic,
  faceRect,
  fitAspect,
  fitLines,
  fitSize,
  frameOf,
  framingOf,
  hash,
  isMatted,
  label,
  lerp,
  markup,
  mediaCard,
  paintBehindPerson,
  pictOf,
  plain,
  popIn,
  runWidth,
  sec,
  timeOf,
  wgBackdrop,
  wrapText,
  type Box,
  type CardLook,
  type Ch,
  type Ctx,
  type FontOpt,
  type FxItem,
  type Pict,
  type RunDraw,
  type WgEffectDef
} from './fxWgKit'

export interface WgPackTools {
  values: (item: FxItem) => MotionValues
  snapshot: (slot: string, work: HTMLCanvasElement) => HTMLCanvasElement | null
  image: (path: string) => CanvasImageSource | null
}

const IN = (def: number): ReturnType<typeof sec> => sec(R('inSec', '入场时长', 'anim', 0.05, 2, 0.05, def))
const STAGGER = (name: string, def: number): ReturnType<typeof sec> => sec(R('stagger', name, 'anim', 0.02, 1, 0.01, def))
const BIG_Y = R('bigY', '巨字高低（抠像时相对头顶，字高倍数）', 'transform', -1, 1, 0.01, 0)

export const WG_PACKA_ASSETS: WgEffectDef[] = [
  {
    id: 'fx-wg-luxprem',
    name: '高级感紫波纹（衬线大字+相框人像）',
    category: 'wanggan',
    durationFrames: 150,
    params: [
      T('title', '大标题', '高级感'),
      T('en', '英文副标', 'Premium Real Feel'),
      T('pillL', '胶囊条左字', 'a moment of your work'),
      T('pillR', '胶囊条右字', '来相见用茶表达工作'),
      I('img', '相框里的图（不填 = 本层人像）'),
      R('titleSize', '大标题字号上限（短边比例，放不下自动缩）', 'look', 0.05, 0.3, 0.002, 0.15),
      C('titleColor', '大标题颜色', '#ffffff'),
      C('c1', '底色渐变头', '#6a3aae'),
      C('c2', '底色渐变尾', '#150a26'),
      C('waveColor', '波纹线颜色', '#9a6fe0'),
      C('pillColor', '胶囊条颜色', '#233156'),
      R('cardSize', '相框大小', 'transform', 0.4, 1, 0.005, 1),
      ...FRAMING,
      IN(0.35),
      STAGGER('元素间隔', 0.09)
    ]
  },
  {
    id: 'fx-wg-foodcard',
    name: 'healthy 巨字人后+产品图卡',
    category: 'wanggan',
    durationFrames: 150,
    params: [
      T('bigText', '人后巨字', 'FOOD'),
      T('pill', '顶部胶囊', 'healthy'),
      T('sub', '底部小标', 'recommendations'),
      I('img', '产品图卡 1'),
      I('img2', '产品图卡 2'),
      I('img3', '产品图卡 3'),
      R('bigSize', '巨字字号上限（短边比例，按画宽自动缩）', 'look', 0.1, 0.55, 0.005, 0.3),
      C('bigColor', '巨字颜色', '#e8541f'),
      C('pillColor', '胶囊颜色', '#e8541f'),
      C('accent', '小标颜色', '#e8541f'),
      R('cardW', '图卡宽（短边比例，3:4 卡）', 'transform', 0.08, 0.4, 0.005, 0.24),
      BIG_Y,
      ...FRAMING,
      IN(0.32),
      STAGGER('图卡间隔', 0.1)
    ]
  },
  {
    id: 'fx-wg-bignumber',
    name: '数字大字（$200K 式）',
    category: 'wanggan',
    durationFrames: 150,
    params: [
      T('bigText', '巨字', '$200K'),
      T('pill', '中间胶囊', 'each month'),
      T('quote', '底部引言', 'create something that will benefit you and generates income'),
      R('bigSize', '巨字字号上限（短边比例，按画宽自动缩）', 'look', 0.1, 0.55, 0.005, 0.28),
      C('c1', '底色渐变头', '#e8912e'),
      C('c2', '底色渐变尾', '#c46a18'),
      C('bigColor', '巨字颜色', '#ffffff'),
      C('pillColor', '胶囊颜色', '#e8541f'),
      C('quoteBg', '引言色块', '#c4421e'),
      C('quoteColor', '引言颜色', '#ffffff'),
      BIG_Y,
      ...FRAMING,
      IN(0.32),
      STAGGER('元素间隔', 0.1)
    ]
  },
  {
    id: 'fx-wg-photocross',
    name: '十字照片墙（join our team）',
    category: 'wanggan',
    durationFrames: 150,
    params: [
      T('title1', '标题·粗字', 'join our'),
      T('title2', '标题·斜体', 'team'),
      T('sub', '底部小字', 'we are hiring creative minds this season'),
      I('img', '照片·上'),
      I('img2', '照片·下'),
      I('img3', '照片·左'),
      I('img4', '照片·右'),
      C('c1', '底色中心', '#fdf6ee'),
      C('c2', '底色边缘', '#f3c29a'),
      C('titleColor', '粗字颜色', '#8b5a2b'),
      C('titleColor2', '斜体颜色', '#a0673c'),
      R('cardSize', '照片墙大小（中间是本层人像）', 'transform', 0.4, 1, 0.005, 1),
      ...FRAMING,
      IN(0.32),
      STAGGER('照片间隔', 0.09)
    ]
  },
  {
    id: 'fx-wg-uistrip',
    name: '大字横穿+进度条 UI',
    category: 'wanggan',
    durationFrames: 150,
    params: [
      T('text', '大字', 'AI users'),
      T('sub', '第二段字', 'today.'),
      R('bigSize', '大字字号上限（短边比例，按画宽自动缩）', 'look', 0.08, 0.4, 0.002, 0.22),
      C('color', '大字颜色', '#ffffff'),
      C('barColor', '进度条颜色', '#2f6bf0'),
      R('barCount', '进度条数量', 'look', 0, 3, 1, 2),
      R('barW', '进度条长（短边比例）', 'look', 0.08, 0.6, 0.005, 0.32),
      R('y', '大字高低微调（画面高比例；抠像时默认垫在头顶后，否则在下巴下）', 'transform', -0.3, 0.3, 0.005, 0),
      R('speed', '跑条速度（条/秒）', 'anim', 0.1, 3, 0.05, 0.7),
      IN(0.3),
      sec(R('stagger', '逐字间隔', 'anim', 0, 0.5, 0.01, 0.05))
    ]
  },
  {
    id: 'fx-wg-designsel',
    name: '设计软件选区（TUTORIAL&premium）',
    category: 'wanggan',
    durationFrames: 150,
    params: [
      T('title1', '标题·粗黑', 'TUTORIAL&'),
      T('title2', '标题·手写斜体', 'premium'),
      I('img', '圆头像 1'),
      I('img2', '圆头像 2'),
      I('img3', '圆头像 3'),
      C('c1', '粗黑颜色', '#6b4ee6'),
      C('c2', '手写颜色', '#f06aa0'),
      C('accent', '斜线贴纸', '#e63946'),
      C('dotColor', '点阵颜色', '#f0a8c8'),
      C('selColor', '选区框颜色', '#2f80ff'),
      B('sizeTag', '选区尺寸标签', 'look', true),
      R('avatarSize', '圆头像直径（短边比例）', 'transform', 0.04, 0.3, 0.002, 0.15),
      ...FRAMING,
      IN(0.32),
      STAGGER('元素间隔', 0.1)
    ]
  },
  {
    id: 'fx-wg-halftonecard',
    name: '半调网点+倾斜照片卡',
    category: 'wanggan',
    durationFrames: 150,
    params: [
      T('title', '宽字距字', 'WORK SMART'),
      T('sub', '卡下小字（可空）', ''),
      I('img', '照片卡（不填 = 本层人像）'),
      C('c1', '底色渐变头', '#f8ddb4'),
      C('c2', '底色渐变尾', '#e8944a'),
      C('titleColor', '字颜色', '#2b2b2b'),
      B('mono', '照片黑白', 'look', true),
      R('tilt', '照片卡旋转', 'look', -30, 30, 0.5, -6, '°'),
      R('cardSize', '照片卡大小', 'transform', 0.4, 1, 0.005, 1),
      R('titleSize', '字号上限（短边比例，放不下自动缩 / 横屏折两行）', 'look', 0.03, 0.2, 0.002, 0.1),
      R('spread', '字距（字宽倍数）', 'look', 0.8, 3, 0.01, 1.45),
      ...FRAMING,
      IN(0.35)
    ]
  },
  {
    id: 'fx-wg-avatarcluster',
    name: '头像星座簇（BEYOND design）',
    category: 'wanggan',
    durationFrames: 150,
    params: [
      T('title1', '标题·粗黑', 'BEYOND'),
      T('title2', '标题·蓝斜体', 'design'),
      T('sub', '小字', 'push the boundary of what you can create'),
      I('img', '头像 1'),
      I('img2', '头像 2'),
      I('img3', '头像 3'),
      C('ringColor', '中心头像环', '#7b5cf0'),
      C('titleColor2', '斜体颜色', '#3b5bdb'),
      C('gridColor', '网格线颜色', '#e3e3e3'),
      R('clusterSize', '头像簇大小（中间是本层人像）', 'transform', 0.4, 1, 0.005, 1),
      ...FRAMING,
      IN(0.32),
      STAGGER('头像间隔', 0.08)
    ]
  }
]

export const WG_PACKA_IDS: ReadonlySet<string> = new Set(WG_PACKA_ASSETS.map((item) => item.id))

// ── 本辑小工具 ────────────────────────────────────────────────────────

/** 小字下限：短边 3.4% */
const minText = (S: number): number => S * 0.034

const pictsOf = (v: MotionValues, tools: WgPackTools, keys: string[]): Array<Pict | null> => keys.map((key) => pictOf(tools.image(strParam(v, key, ''))))

/** 以 (cx,cy) 为中心缩放 / 旋转后画；缩放太小（入场头几帧）不画，免得留残点 */
function popAt(ctx: Ctx, cx: number, cy: number, s: number, rot: number, paint: () => void): void {
  if (s <= 0.05) return
  ctx.save()
  ctx.translate(cx, cy)
  if (rot) ctx.rotate(rot)
  ctx.scale(s, s)
  ctx.translate(-cx, -cy)
  paint()
  ctx.restore()
}

/** 没抠像时的人像窗：按脸取景，入场从 94% 缓到 100%（口播第一帧就在，不闪没） */
function personWin(ctx: Ctx, snap: HTMLCanvasElement | null, item: FxItem, box: Box, r: Box | null, u: number, look: CardLook & { backing?: string; faceFrac?: number; zoom?: number; panX?: number; panY?: number }): void {
  if (!r || r.w < 8 || r.h < 8) return
  const cx = r.x + r.w / 2
  const cy = r.y + r.h / 2
  popAt(ctx, cx, cy, lerp(0.94, 1, u), 0, () => mediaCard(ctx, null, snap, item, box, cx, cy, r.w, r.h, look))
}

type Mixed = { size: number; two: boolean; w1: number; w2: number; h: number }

/** 粗体 + 斜体混排标题：一行放得下（字号不低于 minOne）就一行，否则上下两行 */
function mixedLayout(ctx: Ctx, t1: Ch[], t2: Ch[], size0: number, maxW: number, o1: FontOpt, o2: FontOpt, two: boolean, minOne: number): Mixed {
  const both = t1.length > 0 && t2.length > 0
  if (!two || !both) {
    const w = runWidth(ctx, t1, size0, o1) + runWidth(ctx, t2, size0, o2) + (both ? size0 * 0.28 : 0)
    const s = w > maxW ? (size0 * maxW) / w : size0
    if (s >= minOne || !both) return { size: s, two: false, w1: runWidth(ctx, t1, s, o1), w2: runWidth(ctx, t2, s, o2), h: s * 1.1 }
  }
  const s = Math.min(fitSize(ctx, t1, size0, maxW, o1), fitSize(ctx, t2, size0, maxW, o2))
  return { size: s, two: true, w1: runWidth(ctx, t1, s, o1), w2: runWidth(ctx, t2, s, o2), h: s * 2.1 }
}

function drawMixed(ctx: Ctx, m: Mixed, t1: Ch[], t2: Ch[], cx: number, cy: number, d1: RunDraw, d2: RunDraw): void {
  if (m.two) {
    drawRun(ctx, t1, cx, cy - m.size * 0.5, m.size, 'center', d1)
    drawRun(ctx, t2, cx, cy + m.size * 0.58, m.size, 'center', d2)
    return
  }
  const total = m.w1 + m.w2 + (m.w1 && m.w2 ? m.size * 0.28 : 0)
  drawRun(ctx, t1, cx - total / 2, cy, m.size, 'left', d1)
  drawRun(ctx, t2, cx + total / 2, cy, m.size, 'right', d2)
}

/** 折好的几行小字（居中，行高 1.38） */
function drawLines(ctx: Ctx, lines: string[], cx: number, cy: number, size: number, color: string, o: FontOpt = {}): void {
  const lh = size * 1.38
  lines.forEach((line, i) => label(ctx, line, cx, cy + (i - (lines.length - 1) / 2) * lh, size, color, o))
}

// ── fx-wg-luxprem 高级感紫波纹 ───────────────────────────────────────

type PillLay = { left: string; right: string; size: number; h: number; two: boolean }

/** 双语胶囊条：一行放得下（左右两头对齐）就一行；放不下先缩字（不小于 3.4% 短边），再不行改上下两行 */
function pillLayout(ctx: Ctx, left0: string, right0: string, w: number, S: number): PillLay {
  const left = left0.trim()
  const right = right0.trim()
  const o = { weight: 500 }
  const base = S * 0.04
  const need = runWidth(ctx, plain(left), base, o) + runWidth(ctx, plain(right), base, o) + base * (left && right ? 4 : 2.4)
  const size = need <= w ? base : (base * w) / need
  if (!left || !right || size >= minText(S)) return { left, right, size, h: size * 2.1, two: false }
  const s2 = fitLines(ctx, [plain(left), plain(right)], base, w - base * 2.4, o)
  return { left, right, size: s2, h: s2 * 3.7, two: true }
}

function drawPill(ctx: Ctx, p: PillLay, cx: number, cy: number, w: number, color: string, alpha: number): void {
  if (alpha <= 0.01 || (!p.left && !p.right)) return
  ctx.save()
  ctx.globalAlpha = alpha
  ctx.fillStyle = color
  ctx.fill(rrPath(cx - w / 2, cy - p.h / 2, w, p.h, p.two ? p.size * 0.9 : p.h / 2))
  const pad = p.size * 1.2
  const dim = 'rgba(255,255,255,0.72)'
  const lit = 'rgba(255,255,255,0.95)'
  if (p.two) {
    label(ctx, p.left, cx, cy - p.size * 0.68, p.size, dim, { weight: 500, italic: true })
    label(ctx, p.right, cx, cy + p.size * 0.68, p.size, lit, { weight: 500 })
  } else if (p.left && p.right) {
    label(ctx, p.left, cx - w / 2 + pad, cy, p.size, dim, { weight: 500, italic: true, align: 'left' })
    label(ctx, p.right, cx + w / 2 - pad, cy, p.size, lit, { weight: 500, align: 'right' })
  } else label(ctx, p.left || p.right, cx, cy, p.size, lit, { weight: 500 })
  ctx.restore()
}

function wgLuxPrem(work: HTMLCanvasElement, ctx: Ctx, box: Box, item: FxItem, v: MotionValues, tools: WgPackTools): void {
  const { W, H, S, k, land } = frameOf(work)
  const t = timeOf(item)
  const inSec = Math.max(0.05, numParam(v, 'inSec', 0.35))
  const stagger = Math.max(0.02, numParam(v, 'stagger', 0.09))
  const snap = tools.snapshot('wg-packa-luxprem', work)
  const img = pictOf(tools.image(strParam(v, 'img', '')))
  wgBackdrop(ctx, W, H, 'waves', strParam(v, 'c1', '#6a3aae'), strParam(v, 'c2', '#150a26'), {
    ink: strParam(v, 'waveColor', '#9a6fe0'),
    inkAlpha: 0.42,
    drift: t * S * 0.025
  })

  // 文字栏（竖屏整宽 / 横屏左半）+ 相框（竖屏在标题下 / 横屏右半）：素材按素材比例，本层人像竖 4:5
  const title = markup(strParam(v, 'title', '高级感'))
  const en = plain(strParam(v, 'en', 'Premium Real Feel').trim())
  const colW = land ? W * 0.42 : W * 0.86
  const titleOpt = { weight: 700, spacing: 1.35 }
  const titleSize = fitSize(ctx, title, numParam(v, 'titleSize', 0.15) * S, colW, titleOpt)
  const enSize = fitSize(ctx, en, Math.max(minText(S), titleSize * 0.3), colW, { weight: 500 })
  const size = clamp(numParam(v, 'cardSize', 1), 0.3, 1)
  const card = land ? fitAspect(img, W * 0.42 * size, H * 0.8 * size, 0.8, 0.62, 1.78) : fitAspect(img, W * 0.76 * size, H * 0.44 * size, 0.8, 0.62, 1.5)
  const pillW = land ? colW : Math.max(card.w, W * 0.72)
  const pill = pillLayout(ctx, strParam(v, 'pillL', 'a moment of your work'), strParam(v, 'pillR', '来相见用茶表达工作'), pillW, S)
  const headH = titleSize * 1.1 + (en.length ? enSize * 1.7 : 0)
  const gap = S * 0.05
  const textX = land ? W * 0.27 : W / 2
  let titleY: number
  let cardX: number
  let cardY: number
  let pillY: number
  if (land) {
    titleY = H / 2 - (headH + gap + pill.h) / 2 + titleSize * 0.55
    pillY = titleY - titleSize * 0.55 + headH + gap + pill.h / 2
    cardX = W * 0.72
    cardY = H / 2
  } else {
    const top = Math.max(H * 0.05, H * 0.47 - (headH + gap + card.h + gap * 0.8 + pill.h) / 2)
    titleY = top + titleSize * 0.55
    cardX = W / 2
    cardY = top + headH + gap + card.h / 2
    pillY = cardY + card.h / 2 + gap * 0.8 + pill.h / 2
  }

  drawRun(ctx, title, textX, titleY, titleSize, 'center', { ...titleOpt, fill: strParam(v, 'titleColor', '#ffffff'), reveal: clamp01(t / 0.3) })
  if (en.length) {
    ctx.save()
    ctx.globalAlpha = clamp01((t - stagger) / 0.3)
    drawRun(ctx, en, textX, titleY + titleSize * 0.55 + enSize * 0.95, enSize, 'center', { fill: 'rgba(255,255,255,0.82)', weight: 500, italic: true })
    ctx.restore()
  }
  // 相框：半透明玻璃边 + 投影
  popAt(ctx, cardX, cardY, easeOutBack(clamp01((t - stagger * 2) / inSec)), 0, () =>
    mediaCard(ctx, img, snap, item, box, cardX, cardY, card.w, card.h, {
      round: 14 * k,
      border: 10 * k,
      borderColor: 'rgba(255,255,255,0.2)',
      shadow: 34 * k,
      backing: '#3b2463',
      faceFrac: 0.4,
      ...framingOf(v)
    })
  )
  drawPill(ctx, pill, textX, pillY, pillW, strParam(v, 'pillColor', '#233156'), clamp01((t - 0.3) / 0.3))
}

// ── fx-wg-foodcard healthy 巨字人后 ──────────────────────────────────

function wgFoodCard(work: HTMLCanvasElement, ctx: Ctx, box: Box, item: FxItem, v: MotionValues, tools: WgPackTools): void {
  const { W, H, S, k, land } = frameOf(work)
  const t = timeOf(item)
  const inSec = Math.max(0.05, numParam(v, 'inSec', 0.32))
  const stagger = Math.max(0.02, numParam(v, 'stagger', 0.1))
  const snap = tools.snapshot('wg-packa-foodcard', work)
  const face = faceRect(item, box, snap)
  const matted = Boolean(snap) && isMatted(work, ctx, box, item)
  const big = markup(strParam(v, 'bigText', 'FOOD'))
  const pillText = strParam(v, 'pill', 'healthy').trim()
  const sub = plain(strParam(v, 'sub', 'recommendations').trim())
  const cards = pictsOf(v, tools, ['img', 'img2', 'img3'])

  // 横屏没抠像：左栏（胶囊 / 巨字 / 图卡 / 小字）+ 右栏人像窗；其余整宽：胶囊 → 巨字 → 人（窗）→ 图卡 → 小字
  const split = land && !matted
  const colX = split ? W * 0.28 : W / 2
  const colW = split ? W * 0.46 : W * 0.92
  const bigOpt = { spacing: 1.04 }
  const bigSize = fitSize(ctx, big, numParam(v, 'bigSize', 0.3) * S, colW, bigOpt)
  const pillSize = S * 0.05
  const pillH = pillText ? pillSize * 1.75 : 0
  const pillW = pillText ? runWidth(ctx, plain(pillText), pillSize, { weight: 700 }) + pillSize * 1.6 : 0
  const subSize = fitSize(ctx, sub, S * (land ? 0.045 : 0.052), colW, { weight: 600 })
  const n = cards.length
  const cw = Math.min(numParam(v, 'cardW', 0.24) * S, colW / (n + (n - 1) * 0.12), (split ? H * 0.3 : land ? H * 0.26 : H * 0.18) * 0.75)
  const ch = (cw * 4) / 3
  const gap = S * 0.035
  // 横屏抠像：胶囊挪到左上角，给头顶后的巨字让位
  const pillX = land && matted ? W * 0.05 + pillW / 2 : colX
  let pillY: number
  let bigY: number
  let cardY: number
  let subY: number
  if (split) {
    let y = H / 2 - (pillH + gap + bigSize * 0.8 + gap + ch + gap * 0.7 + subSize * 1.2) / 2
    pillY = y + pillH / 2
    y += pillH + gap
    bigY = y + bigSize * 0.4
    y += bigSize * 0.8 + gap
    cardY = y + ch / 2
    subY = y + ch + gap * 0.7 + subSize * 0.6
  } else {
    pillY = H * 0.045 + pillH / 2
    const bigTop = land && matted ? H * 0.04 : pillY + pillH / 2 + gap * 0.6
    // 抠像：巨字中线在头顶附近（人挡住字的下沿）；没抠像：紧跟胶囊
    bigY = matted ? clamp(face.y - face.h * 0.22 + numParam(v, 'bigY', 0) * bigSize, bigTop + bigSize * 0.4, H * 0.6) : bigTop + bigSize * 0.4
    subY = H * 0.955 - subSize * 0.6
    cardY = subY - subSize * 0.6 - gap * 0.7 - ch / 2
  }
  const winTop = bigY + bigSize * 0.42 + gap * 0.6
  const win: Box | null = matted ? null : split ? { x: W * 0.54, y: H * 0.07, w: W * 0.41, h: H * 0.86 } : { x: W * 0.12, y: winTop, w: W * 0.76, h: cardY - ch / 2 - gap * 0.7 - winTop }

  paintBehindPerson(work, ctx, box, item, snap, (behind) => {
    wgBackdrop(ctx, W, H, 'gradient', '#ffffff', '#fff1e6')
    drawRun(ctx, big, colX, bigY, bigSize, 'center', { ...bigOpt, fill: strParam(v, 'bigColor', '#e8541f'), reveal: clamp01(t / 0.28) })
    if (!behind) personWin(ctx, snap, item, box, win, easeOutCubic(t / inSec), { round: 24 * k, shadow: 30 * k, backing: '#fde7da', ...framingOf(v) })
  })

  const pa = clamp01(t / 0.22)
  if (pillText && pa > 0.01) {
    ctx.save()
    ctx.globalAlpha = pa
    capsule(ctx, pillText, pillX, pillY, pillSize, strParam(v, 'pillColor', '#e8541f'), '#ffffff', { weight: 700, maxW: colW })
    ctx.restore()
  }
  cards.forEach((pict, i) => {
    const x = colX + (i - (n - 1) / 2) * cw * 1.12
    popAt(ctx, x, cardY, popIn(t, 0.3 + i * stagger, inSec), (hash(i * 4.1) - 0.5) * 0.06, () =>
      mediaCard(ctx, pict, snap, item, box, x, cardY, cw, ch, { round: 12 * k, border: 6 * k, shadow: 18 * k, placeholder: '🍽' })
    )
  })
  // 抠像时小标压在衣服上，加白描边才读得清
  if (sub.length)
    drawRun(ctx, sub, colX, subY, subSize, 'center', {
      fill: strParam(v, 'accent', '#e8541f'),
      weight: 600,
      reveal: clamp01((t - 0.5) / 0.3),
      ...(matted ? { stroke: '#ffffff', strokeW: subSize * 0.16 } : {})
    })
}

// ── fx-wg-bignumber 数字大字 ─────────────────────────────────────────

function wgBigNumber(work: HTMLCanvasElement, ctx: Ctx, box: Box, item: FxItem, v: MotionValues, tools: WgPackTools): void {
  const { W, H, S, k, land } = frameOf(work)
  const t = timeOf(item)
  const inSec = Math.max(0.05, numParam(v, 'inSec', 0.32))
  const stagger = Math.max(0.02, numParam(v, 'stagger', 0.1))
  const snap = tools.snapshot('wg-packa-bignumber', work)
  const face = faceRect(item, box, snap)
  const matted = Boolean(snap) && isMatted(work, ctx, box, item)
  const big = markup(strParam(v, 'bigText', '$200K'))
  const pillText = strParam(v, 'pill', 'each month').trim()
  const quote = strParam(v, 'quote', '').trim()

  // 横屏没抠像：左栏（巨字 / 胶囊 / 引言）+ 右栏人像窗；其余整宽：巨字 → 胶囊 → 人（窗）→ 引言
  const split = land && !matted
  const colX = split ? W * 0.28 : W / 2
  const colW = split ? W * 0.46 : W * 0.92
  const bigOpt = { spacing: 1.02 }
  const bigSize = fitSize(ctx, big, numParam(v, 'bigSize', 0.28) * S, colW, bigOpt)
  const pillSize = S * 0.05
  const pillH = pillText ? pillSize * 1.75 : 0
  const qOpt = { weight: 500 }
  const qPad = S * 0.035
  const qMaxW = split ? colW : land ? W * 0.6 : W * 0.86
  const q = quote ? wrapText(ctx, quote, S * 0.042, qMaxW - qPad * 2, 3, minText(S), qOpt) : { lines: [], size: 0 }
  const qH = q.lines.length ? q.lines.length * q.size * 1.38 + qPad * 1.3 : 0
  const qW = q.lines.length ? Math.max(...q.lines.map((line) => runWidth(ctx, plain(line), q.size, qOpt))) + qPad * 2 : 0
  const gap = S * 0.035
  let bigY: number
  let pillY: number
  let qY: number
  if (split) {
    let y = H / 2 - (bigSize * 0.8 + (pillH ? gap + pillH : 0) + (qH ? gap * 1.4 + qH : 0)) / 2
    bigY = y + bigSize * 0.4
    y += bigSize * 0.8 + gap
    pillY = y + pillH / 2
    y += pillH + gap * 1.4
    qY = y + qH / 2
  } else {
    qY = H * (land ? 0.95 : 0.93) - qH / 2
    if (matted) {
      bigY = clamp(face.y - face.h * 0.22 + numParam(v, 'bigY', 0) * bigSize, H * 0.04 + bigSize * 0.4, H * 0.55)
      // 抠像：胶囊放到胸前（下巴下再空出脖子，不贴脸）
      pillY = Math.min(face.y + face.h + Math.max(gap, face.h * 0.25) + pillH / 2, qY - qH / 2 - gap - pillH / 2)
    } else {
      bigY = H * 0.05 + bigSize * 0.4
      pillY = bigY + bigSize * 0.42 + gap * 0.8 + pillH / 2
    }
  }
  const winTop = pillY + pillH / 2 + gap
  const win: Box | null = matted ? null : split ? { x: W * 0.54, y: H * 0.07, w: W * 0.41, h: H * 0.86 } : { x: W * 0.12, y: winTop, w: W * 0.76, h: qY - qH / 2 - gap - winTop }

  paintBehindPerson(work, ctx, box, item, snap, (behind) => {
    wgBackdrop(ctx, W, H, 'gradient', strParam(v, 'c1', '#e8912e'), strParam(v, 'c2', '#c46a18'))
    drawRun(ctx, big, colX, bigY, bigSize, 'center', { ...bigOpt, fill: strParam(v, 'bigColor', '#ffffff'), reveal: clamp01(t / 0.28) })
    if (!behind) personWin(ctx, snap, item, box, win, easeOutCubic(t / inSec), { round: 24 * k, shadow: 30 * k, backing: '#d9802c', ...framingOf(v) })
  })

  const pu = clamp01((t - stagger) / inSec)
  if (pillText && pu > 0.01) {
    ctx.save()
    ctx.globalAlpha = pu
    capsule(ctx, pillText, colX, pillY, pillSize, strParam(v, 'pillColor', '#e8541f'), '#ffffff', { weight: 700, maxW: colW })
    ctx.restore()
  }
  const qu = clamp01((t - stagger * 2) / inSec)
  if (qH && qu > 0.01) {
    ctx.save()
    ctx.globalAlpha = qu
    ctx.fillStyle = strParam(v, 'quoteBg', '#c4421e')
    ctx.fill(rrPath(colX - qW / 2, qY - qH / 2, qW, qH, 10 * k))
    drawLines(ctx, q.lines, colX, qY, q.size, strParam(v, 'quoteColor', '#ffffff'), qOpt)
    ctx.restore()
  }
}

// ── fx-wg-photocross 十字照片墙 ──────────────────────────────────────

function wgPhotoCross(work: HTMLCanvasElement, ctx: Ctx, box: Box, item: FxItem, v: MotionValues, tools: WgPackTools): void {
  const { W, H, S, k, land } = frameOf(work)
  const t = timeOf(item)
  const inSec = Math.max(0.05, numParam(v, 'inSec', 0.32))
  const stagger = Math.max(0.02, numParam(v, 'stagger', 0.09))
  const snap = tools.snapshot('wg-packa-photocross', work)
  wgBackdrop(ctx, W, H, 'radial', strParam(v, 'c1', '#fdf6ee'), strParam(v, 'c2', '#f3c29a'))
  const arms = pictsOf(v, tools, ['img', 'img2', 'img3', 'img4'])

  // 十字：臂卡 a × 1.25a，中心卡（本层人像）1.3 倍；竖屏放标题下，横屏放右半
  const size = clamp(numParam(v, 'cardSize', 1), 0.4, 1)
  const g0 = 0.08
  // 横屏十字高 ≤ 0.8H：卡片带倾角 + 弹入回弹，上下各留 ~8%
  const a = Math.min(((land ? W * 0.44 : W * 0.9) * size) / (1.3 + 2 * (1 + g0)), ((land ? H * 0.8 : H * 0.6) * size) / (1.625 + 2 * (1.25 + g0)))
  const g = a * g0
  const cw = a * 1.3
  const ch = a * 1.625
  const crossH = ch + 2 * (a * 1.25 + g)

  const t1 = markup(strParam(v, 'title1', 'join our'))
  const t2 = markup(strParam(v, 'title2', 'team'))
  const o1 = { weight: 800 }
  const o2 = { weight: 500, italic: true }
  const colW = land ? W * 0.42 : W * 0.88
  const m = mixedLayout(ctx, t1, t2, S * (land ? 0.15 : 0.12), colW, o1, o2, land, S * 0.08)
  const sub = strParam(v, 'sub', '').trim()
  const s = sub ? wrapText(ctx, sub, S * (land ? 0.04 : 0.048), colW, 2, minText(S), { weight: 500 }) : { lines: [], size: 0 }
  const subH = s.lines.length * s.size * 1.38
  const gap = S * 0.055
  let cx: number
  let cy: number
  let tx: number
  let ty: number
  let sy: number
  if (land) {
    cx = W * 0.71
    cy = H / 2
    tx = W * 0.27
    ty = H / 2 - (m.h + (subH ? gap * 0.6 + subH : 0)) / 2 + m.h / 2
    sy = ty + m.h / 2 + gap * 0.6 + subH / 2
  } else {
    const top = Math.max(H * 0.05, H * 0.48 - (m.h + gap + crossH + (subH ? gap * 0.8 + subH : 0)) / 2)
    tx = W / 2
    ty = top + m.h / 2
    cx = W / 2
    cy = top + m.h + gap + crossH / 2
    sy = cy + crossH / 2 + gap * 0.8 + subH / 2
  }

  // 出场：中心人像 → 上 → 右 → 下 → 左
  const dx = cw / 2 + g + a / 2
  const dy = ch / 2 + g + (a * 1.25) / 2
  const slots: Array<[number, number, Pict | null, string]> = [
    [0, 0, null, ''],
    [0, -dy, arms[0], '💼'],
    [dx, 0, arms[3], '🎯'],
    [0, dy, arms[1], '🖥'],
    [-dx, 0, arms[2], '📋']
  ]
  slots.forEach(([ox, oy, pict, ph], i) => {
    const x = cx + ox
    const y = cy + oy
    const center = i === 0
    popAt(ctx, x, y, popIn(t, i * stagger, inSec), (hash(i * 2.3) - 0.5) * 0.07, () =>
      center
        ? mediaCard(ctx, null, snap, item, box, x, y, cw, ch, { round: 8 * k, border: 8 * k, shadow: 24 * k, backing: '#e9d5c0', ...framingOf(v) })
        : mediaCard(ctx, pict, snap, item, box, x, y, a, a * 1.25, { round: 8 * k, border: 6 * k, shadow: 16 * k, placeholder: ph })
    )
  })

  drawMixed(
    ctx,
    m,
    t1,
    t2,
    tx,
    ty,
    { ...o1, fill: strParam(v, 'titleColor', '#8b5a2b'), reveal: clamp01((t - 0.15) / 0.3) },
    { ...o2, fill: strParam(v, 'titleColor2', '#a0673c'), reveal: clamp01((t - 0.3) / 0.3) }
  )
  if (s.lines.length) {
    ctx.save()
    ctx.globalAlpha = clamp01((t - 0.55) / 0.3)
    drawLines(ctx, s.lines, tx, sy, s.size, 'rgba(120,86,58,0.9)', { weight: 500 })
    ctx.restore()
  }
}

// ── fx-wg-uistrip 大字横穿+进度条 ────────────────────────────────────

function wgUiStrip(work: HTMLCanvasElement, ctx: Ctx, box: Box, item: FxItem, v: MotionValues, tools: WgPackTools): void {
  const { W, H, S, k, land } = frameOf(work)
  const t = timeOf(item)
  const inSec = Math.max(0.05, numParam(v, 'inSec', 0.3))
  const stagger = Math.max(0, numParam(v, 'stagger', 0.05))
  const snap = tools.snapshot('wg-packa-uistrip', work)
  const face = faceRect(item, box, snap)
  const color = strParam(v, 'color', '#ffffff')
  const text = markup(strParam(v, 'text', 'AI users'))
  const sub = markup(strParam(v, 'sub', 'today.'))
  const maxW = W * 0.92

  // 横屏第二段字接在大字右边（放得下的话），竖屏放大字下一行、右对齐大字
  let bigSize = numParam(v, 'bigSize', 0.22) * S
  let subSize = Math.max(S * 0.045, bigSize * 0.42)
  const sgap = bigSize * 0.22
  let inline = false
  if (land && sub.length) {
    const need = runWidth(ctx, text, bigSize) + sgap + runWidth(ctx, sub, subSize)
    const f = Math.min(1, maxW / need)
    if (f >= 0.8) {
      bigSize *= f
      subSize *= f
      inline = true
    }
  }
  if (!inline) {
    bigSize = fitSize(ctx, text, bigSize, maxW)
    subSize = fitSize(ctx, sub, Math.max(S * 0.045, bigSize * 0.42), maxW)
  }
  const wb = runWidth(ctx, text, bigSize)
  const ws = runWidth(ctx, sub, subSize)
  const x0 = W / 2 - (inline ? wb + sgap + ws : wb) / 2
  const matted = Boolean(snap) && isMatted(work, ctx, box, item)
  // 抠像：字垫在头顶后（头挡住字的下沿；放到脖子后会被头发肩膀挡掉大半）；没抠像：字压在下巴下面，不挡脸
  const chin = face.y + face.h
  const y = clamp((matted ? face.y - face.h * 0.2 : chin + bigSize * 0.62) + numParam(v, 'y', 0) * H, bigSize * 0.6, H - bigSize * (inline ? 0.62 : 1.5))
  const subY = inline ? y + (bigSize - subSize) * 0.28 : y + bigSize * 0.5 + subSize * 0.75
  const shadow = (on: boolean): void => {
    ctx.shadowColor = on ? 'rgba(0,0,0,0.35)' : 'transparent'
    ctx.shadowBlur = on ? 18 * k : 0
    ctx.shadowOffsetY = on ? 4 * k : 0
  }
  const paintBig = (): void => {
    ctx.save()
    shadow(!matted)
    drawRun(ctx, text, x0, y, bigSize, 'left', { fill: color, pop: (i, n) => easeOutBack(clamp01((t - (n - 1 - i) * stagger) / inSec)) })
    ctx.restore()
  }
  const behind = paintBehindPerson(work, ctx, box, item, snap, (m) => {
    if (m) paintBig()
  })
  if (!behind) paintBig()

  ctx.save()
  shadow(true)
  if (sub.length) drawRun(ctx, sub, inline ? x0 + wb + sgap : x0 + wb, subY, subSize, inline ? 'left' : 'right', { fill: color, reveal: clamp01((t - 0.3) / 0.25) })
  ctx.restore()

  // 蓝色进度条：横屏脸左边放得下就放脸左（眼睛高度），否则排在字下面
  const count = clamp(Math.round(numParam(v, 'barCount', 2)), 0, 3)
  if (!count) return
  const barW = numParam(v, 'barW', 0.32) * S
  const barH = Math.max(6 * k, S * 0.03)
  const blockW = barW + barH * 3
  const blockH = count * barH * 2.2
  let bx = inline ? x0 : Math.max(W * 0.05, x0)
  let by = (inline ? y + bigSize * 0.55 : subY + subSize * 0.7) + barH
  if (land && face.x - W * 0.08 >= blockW) {
    bx = face.x - W * 0.04 - blockW
    by = face.y + face.h * 0.3
  }
  // 压到脸上（抠像时字在头顶，条会落在脸旁）就挪到下巴下面，留出脖子的距离
  if (bx < face.x + face.w * 1.1 && bx + blockW > face.x - face.w * 0.1 && by < chin && by + blockH > face.y) by = chin + Math.max(S * 0.06, face.h * 0.25)
  by = Math.min(by, H * 0.93 - blockH)
  const speed = numParam(v, 'speed', 0.7)
  const appear = clamp01((t - 0.35) / 0.3)
  if (appear <= 0.01) return
  ctx.save()
  ctx.globalAlpha = appear
  shadow(true)
  for (let i = 0; i < count; i += 1) {
    const y0 = by + i * barH * 2.2
    ctx.fillStyle = 'rgba(255,255,255,0.42)'
    ctx.fill(rrPath(bx, y0, barW, barH, barH / 2))
    const phase = t * speed - i * 0.35
    const w = barW * (0.15 + 0.85 * (0.5 - 0.5 * Math.cos(phase * Math.PI * 2)))
    ctx.fillStyle = strParam(v, 'barColor', '#2f6bf0')
    ctx.fill(rrPath(bx, y0, Math.max(barH, w), barH, barH / 2))
    ctx.beginPath()
    ctx.arc(bx + barW + barH * 1.6, y0 + barH / 2, barH * 0.75, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.restore()
}

// ── fx-wg-designsel 设计软件选区 ─────────────────────────────────────

function wgDesignSel(work: HTMLCanvasElement, ctx: Ctx, box: Box, item: FxItem, v: MotionValues, tools: WgPackTools): void {
  const { W, H, S, k, land } = frameOf(work)
  const t = timeOf(item)
  const inSec = Math.max(0.05, numParam(v, 'inSec', 0.32))
  const stagger = Math.max(0.02, numParam(v, 'stagger', 0.1))
  const snap = tools.snapshot('wg-packa-designsel', work)
  wgBackdrop(ctx, W, H, 'dots', '#ffffff', '#fff6fa', { ink: strParam(v, 'dotColor', '#f0a8c8'), inkAlpha: 0.9 })

  // 标题：第一行紫粗黑，第二行粉斜体右对齐第一行（台阶错位），下面压红斜线
  const t1 = markup(strParam(v, 'title1', 'TUTORIAL&'))
  const t2 = markup(strParam(v, 'title2', 'premium'))
  const colW = land ? W * 0.42 : W * 0.86
  const o1 = { weight: 900 }
  const o2 = { weight: 600, italic: true }
  const s1 = fitSize(ctx, t1, S * 0.13, colW, o1)
  const s2 = fitSize(ctx, t2, s1 * 0.95, colW * 0.8, o2)
  const w1 = runWidth(ctx, t1, s1, o1)
  const w2 = runWidth(ctx, t2, s2, o2)
  const blockH = s1 * 0.95 + (t2.length ? s2 * 1.45 : 0)
  const bx = land ? W * 0.27 : W / 2
  const top = land ? H / 2 - blockH / 2 : H * 0.05
  const y1 = top + s1 * 0.47
  const y2 = y1 + s1 * 0.5 + s2 * 0.55
  const x2 = Math.min(bx + Math.max(w1, w2) / 2 + s2 * 0.15, bx + colW / 2)
  drawRun(ctx, t1, bx, y1, s1, 'center', { ...o1, fill: strParam(v, 'c1', '#6b4ee6'), reveal: clamp01(t / 0.28) })
  drawRun(ctx, t2, x2, y2, s2, 'right', { ...o2, fill: strParam(v, 'c2', '#f06aa0'), reveal: clamp01((t - stagger) / 0.28) })
  const su = easeOutCubic(clamp01((t - stagger * 2) / 0.28))
  if (t2.length && su > 0.02) {
    ctx.save()
    ctx.translate(x2 - w2 / 2, y2 + s2 * 0.5)
    ctx.rotate(-0.06)
    ctx.scale(su, 1)
    ctx.fillStyle = strParam(v, 'accent', '#e63946')
    ctx.fill(rrPath(-w2 * 0.56, -S * 0.012, w2 * 1.12, S * 0.024, S * 0.012))
    ctx.restore()
  }

  // 人像窗 + 选区框（虚线 + 四角柄 + 尺寸签）
  const winY = land ? H * 0.06 : top + blockH + S * 0.07
  // 竖屏窗口略偏左：右边线上还要压一列圆头像，窗口 + 头像整组居中，头像离画面右边 ≥ 8%；横屏窗口下方给尺寸签留位
  const win: Box = land ? { x: W * 0.52, y: winY, w: W * 0.36, h: H * 0.76 } : { x: W * 0.08, y: winY, w: W * 0.78, h: H * 0.89 - winY }
  personWin(ctx, snap, item, box, win, easeOutCubic(t / inSec), { round: 6 * k, shadow: 24 * k, backing: '#fde8f1', ...framingOf(v) })
  const sa = clamp01((t - 0.2) / 0.25)
  if (sa > 0.01) {
    const pad = S * 0.012
    const sx = win.x - pad
    const sy = win.y - pad
    const sw = win.w + pad * 2
    const sh = win.h + pad * 2
    const sel = strParam(v, 'selColor', '#2f80ff')
    ctx.save()
    ctx.globalAlpha = sa
    ctx.strokeStyle = sel
    ctx.lineWidth = Math.max(1.5, S * 0.0028)
    ctx.setLineDash([10 * k, 7 * k])
    ctx.strokeRect(sx, sy, sw, sh)
    ctx.setLineDash([])
    const hs = S * 0.024
    for (const [hx, hy] of [
      [sx, sy],
      [sx + sw, sy],
      [sx, sy + sh],
      [sx + sw, sy + sh]
    ]) {
      ctx.fillStyle = '#ffffff'
      ctx.fillRect(hx - hs / 2, hy - hs / 2, hs, hs)
      ctx.strokeRect(hx - hs / 2, hy - hs / 2, hs, hs)
    }
    if (boolParam(v, 'sizeTag', true)) capsule(ctx, `${Math.round(win.w / k)} × ${Math.round(win.h / k)}`, sx + sw / 2, sy + sh + S * 0.05, minText(S), sel, '#ffffff', { weight: 700 })
    ctx.restore()
  }

  // 圆头像：压在选区右边线上，一个个插进来
  const d = numParam(v, 'avatarSize', 0.15) * S
  pictsOf(v, tools, ['img', 'img2', 'img3']).forEach((pict, i) => {
    const x = win.x + win.w - d * 0.1
    const y = win.y + win.h * 0.2 + i * d * 1.18
    popAt(ctx, x, y, popIn(t, 0.4 + i * stagger, 0.3), 0, () =>
      mediaCard(ctx, pict, snap, item, box, x, y, d, d, { circle: true, border: Math.max(2, d * 0.06), shadow: 12 * k, placeholder: ['🎨', '✏️', '🖼'][i] })
    )
  })
}

// ── fx-wg-halftonecard 半调网点照片卡 ────────────────────────────────

/** 卡面网点：卡里叠一层细密黑点，印刷半调的质感 */
function dotOverlay(ctx: Ctx, x: number, y: number, w: number, h: number, step: number, alpha: number): void {
  ctx.save()
  ctx.beginPath()
  ctx.rect(x, y, w, h)
  ctx.clip()
  ctx.globalAlpha = alpha
  ctx.fillStyle = '#1a1a1a'
  ctx.beginPath()
  const r = step * 0.2
  for (let yy = y + step / 2; yy < y + h; yy += step)
    for (let xx = x + step / 2; xx < x + w; xx += step) {
      ctx.moveTo(xx + r, yy)
      ctx.arc(xx, yy, r, 0, Math.PI * 2)
    }
  ctx.fill()
  ctx.restore()
}

function wgHalftoneCard(work: HTMLCanvasElement, ctx: Ctx, box: Box, item: FxItem, v: MotionValues, tools: WgPackTools): void {
  const { W, H, S, k, land } = frameOf(work)
  const t = timeOf(item)
  const inSec = Math.max(0.05, numParam(v, 'inSec', 0.35))
  const snap = tools.snapshot('wg-packa-halftonecard', work)
  const img = pictOf(tools.image(strParam(v, 'img', '')))
  wgBackdrop(ctx, W, H, 'halftone', strParam(v, 'c1', '#f8ddb4'), strParam(v, 'c2', '#e8944a'), { inkAlpha: 0.3 })

  // 宽字距字：竖屏一行，横屏左栏窄、放不下就按词折两行（不硬缩成小字；横屏 S 取的是高，字号放大一档撑满左栏）
  const colW = land ? W * 0.4 : W * 0.86
  const tOpt = { weight: 600, spacing: numParam(v, 'spread', 1.45) }
  const tl = wrapText(ctx, strParam(v, 'title', 'WORK SMART').replace(/\*\*/g, ''), numParam(v, 'titleSize', 0.1) * S * (land ? 1.35 : 1), colW, land ? 2 : 1, minText(S), tOpt)
  const titleSize = tl.size
  const titleH = tl.lines.length * titleSize * 1.25
  const sub = strParam(v, 'sub', '').trim()
  const s = sub ? wrapText(ctx, sub, S * 0.04, colW, 2, minText(S), { weight: 500 }) : { lines: [], size: 0 }
  const subH = s.lines.length * s.size * 1.38
  // 照片卡：素材按素材比例，本层人像竖 4:5；旋转后的外接框收进画宽（横屏右半栏）
  const tilt = (numParam(v, 'tilt', -6) * Math.PI) / 180
  const cos = Math.abs(Math.cos(tilt))
  const sin = Math.abs(Math.sin(tilt))
  const size = clamp(numParam(v, 'cardSize', 1), 0.4, 1)
  const card = land ? fitAspect(img, W * 0.46 * size, H * 0.74 * size, 0.8, 0.62, 1.78) : fitAspect(img, W * 0.8 * size, H * 0.5 * size, 0.8, 0.62, 1.25)
  const border = 12 * k
  const fit = Math.min(1, (land ? W * 0.48 : W * 0.92) / ((card.w + border * 2) * cos + (card.h + border * 2) * sin))
  card.w *= fit
  card.h *= fit
  const bh = (card.h + border * 2) * cos + (card.w + border * 2) * sin
  const gap = S * 0.07
  let tx: number
  let ty: number
  let cx: number
  let cy: number
  let sy: number
  if (land) {
    cx = W * 0.71
    cy = H / 2
    tx = W * 0.25
    ty = H / 2 - (titleH + (subH ? gap * 0.5 + subH : 0)) / 2
    sy = ty + titleH + gap * 0.5 + subH / 2
  } else {
    ty = Math.max(H * 0.05, H * 0.48 - (titleH + gap + bh + (subH ? gap * 0.7 + subH : 0)) / 2)
    tx = W / 2
    cx = W / 2
    cy = ty + titleH + gap + bh / 2
    sy = cy + bh / 2 + gap * 0.7 + subH / 2
  }

  // ty = 字块上沿；逐行打字
  tl.lines.forEach((line, i) =>
    drawRun(ctx, plain(line), tx, ty + titleSize * (0.62 + i * 1.25), titleSize, 'center', {
      ...tOpt,
      fill: strParam(v, 'titleColor', '#2b2b2b'),
      reveal: clamp01((t - 0.15 - i * 0.25) / 0.45)
    })
  )
  popAt(ctx, cx, cy, easeOutBack(clamp01(t / inSec)), tilt, () => {
    mediaCard(ctx, img, snap, item, box, cx, cy, card.w, card.h, {
      round: 4 * k,
      border,
      shadow: 30 * k,
      backing: '#d9c3a5',
      filter: boolParam(v, 'mono', true) ? 'grayscale(1) contrast(1.08)' : undefined,
      ...framingOf(v)
    })
    dotOverlay(ctx, cx - card.w / 2, cy - card.h / 2, card.w, card.h, Math.max(3, S * 0.011), 0.14)
  })
  if (s.lines.length) {
    ctx.save()
    ctx.globalAlpha = clamp01((t - 0.5) / 0.3)
    drawLines(ctx, s.lines, tx, sy, s.size, 'rgba(43,43,43,0.85)', { weight: 500 })
    ctx.restore()
  }
}

// ── fx-wg-avatarcluster 头像星座簇 ───────────────────────────────────

/** 四角卷角（翻起的纸角 + 一道折痕） */
function curls(ctx: Ctx, W: number, H: number, S: number): void {
  const c = S * 0.085
  for (const [x, y, rot] of [
    [0, 0, 0],
    [W, 0, Math.PI / 2],
    [W, H, Math.PI],
    [0, H, -Math.PI / 2]
  ]) {
    ctx.save()
    ctx.translate(x, y)
    ctx.rotate(rot)
    ctx.fillStyle = '#eeeeee'
    ctx.beginPath()
    ctx.moveTo(0, c)
    ctx.lineTo(c, 0)
    ctx.lineTo(0, 0)
    ctx.closePath()
    ctx.fill()
    ctx.strokeStyle = 'rgba(0,0,0,0.09)'
    ctx.lineWidth = Math.max(1, S * 0.002)
    ctx.beginPath()
    ctx.moveTo(0, c)
    ctx.lineTo(c, 0)
    ctx.stroke()
    ctx.restore()
  }
}

/** 卫星头像（中心直径 = 1）：角度°、直径 */
const SATS: Array<[number, number]> = [
  [-160, 0.34],
  [-108, 0.38],
  [-42, 0.32],
  [8, 0.38],
  [62, 0.3],
  [128, 0.35]
]
const SAT_UNITS = SATS.map(([deg, d]) => {
  const r = 0.5 + d / 2 + 0.05
  const a = (deg * Math.PI) / 180
  return { x: Math.cos(a) * r, y: Math.sin(a) * r, d }
})
const SAT_BOUNDS = SAT_UNITS.reduce(
  (b, u) => ({ x0: Math.min(b.x0, u.x - u.d / 2), x1: Math.max(b.x1, u.x + u.d / 2), y0: Math.min(b.y0, u.y - u.d / 2), y1: Math.max(b.y1, u.y + u.d / 2) }),
  { x0: -0.5, x1: 0.5, y0: -0.5, y1: 0.5 }
)

function wgAvatarCluster(work: HTMLCanvasElement, ctx: Ctx, box: Box, item: FxItem, v: MotionValues, tools: WgPackTools): void {
  const { W, H, S, k, land } = frameOf(work)
  const t = timeOf(item)
  const inSec = Math.max(0.05, numParam(v, 'inSec', 0.32))
  const stagger = Math.max(0.02, numParam(v, 'stagger', 0.08))
  const snap = tools.snapshot('wg-packa-avatarcluster', work)
  wgBackdrop(ctx, W, H, 'grid', '#ffffff', '#fafafa', { ink: strParam(v, 'gridColor', '#e3e3e3'), inkAlpha: 1 })
  curls(ctx, W, H, S)

  // 头像簇按外接框放进可用区（竖屏上半 / 横屏左栏）；横屏文字栏从簇的右沿往后排，卫星不会压字
  const b = SAT_BOUNDS
  const size = clamp(numParam(v, 'clusterSize', 1), 0.4, 1)
  const d0 = Math.min((land ? W * 0.48 : W * 0.9) / (b.x1 - b.x0), (land ? H * 0.86 : H * 0.5) / (b.y1 - b.y0)) * size
  const gap = S * 0.06
  const colL = W * 0.05 + (b.x1 - b.x0) * d0 + gap
  const t1 = markup(strParam(v, 'title1', 'BEYOND'))
  const t2 = markup(strParam(v, 'title2', 'design'))
  const o1 = { weight: 900 }
  const o2 = { weight: 600, italic: true }
  const colW = land ? W * 0.95 - colL : W * 0.88
  const m = mixedLayout(ctx, t1, t2, S * 0.13, colW, o1, o2, land, S * 0.085)
  const sub = strParam(v, 'sub', '').trim()
  const s = sub ? wrapText(ctx, sub, S * 0.04, colW, 2, minText(S), { weight: 500 }) : { lines: [], size: 0 }
  const subH = s.lines.length * s.size * 1.38
  let ccx: number
  let ccy: number
  let tx: number
  let ty: number
  if (land) {
    ccx = W * 0.05 - b.x0 * d0
    ccy = H / 2 - ((b.y0 + b.y1) / 2) * d0
    tx = colL + colW / 2
    ty = H / 2 - (m.h + (subH ? gap * 0.5 + subH : 0)) / 2 + m.h / 2
  } else {
    const clusterH = (b.y1 - b.y0) * d0
    const top = Math.max(H * 0.05, H * 0.47 - (clusterH + gap + m.h + (subH ? gap * 0.5 + subH : 0)) / 2)
    ccx = W / 2 - ((b.x0 + b.x1) / 2) * d0
    ccy = top - b.y0 * d0
    tx = W / 2
    ty = top + clusterH + gap + m.h / 2
  }

  const avs = pictsOf(v, tools, ['img', 'img2', 'img3'])
  const marks = ['🎨', '💻', '📷', '🎧', '✏️', '🎬']
  SAT_UNITS.forEach((u, i) => {
    const x = ccx + u.x * d0
    const y = ccy + u.y * d0
    const d = u.d * d0
    popAt(ctx, x, y, popIn(t, 0.12 + i * stagger, inSec), 0, () =>
      mediaCard(ctx, avs[i % avs.length], snap, item, box, x, y, d, d, { circle: true, border: Math.max(2, d * 0.06), shadow: 10 * k, placeholder: marks[i] })
    )
  })
  popAt(ctx, ccx, ccy, popIn(t, 0, inSec), 0, () =>
    mediaCard(ctx, null, snap, item, box, ccx, ccy, d0, d0, {
      circle: true,
      border: Math.max(3, d0 * 0.045),
      borderColor: strParam(v, 'ringColor', '#7b5cf0'),
      shadow: 20 * k,
      backing: '#ece8fb',
      faceFrac: 0.5,
      ...framingOf(v)
    })
  )

  drawMixed(
    ctx,
    m,
    t1,
    t2,
    tx,
    ty,
    { ...o1, fill: '#161616', reveal: clamp01((t - 0.25) / 0.3) },
    { ...o2, fill: strParam(v, 'titleColor2', '#3b5bdb'), reveal: clamp01((t - 0.4) / 0.3) }
  )
  if (s.lines.length) {
    ctx.save()
    ctx.globalAlpha = clamp01((t - 0.55) / 0.28)
    drawLines(ctx, s.lines, tx, ty + m.h / 2 + gap * 0.5 + subH / 2, s.size, '#7a7a84', { weight: 500 })
    ctx.restore()
  }
}

// ── 入口 ──────────────────────────────────────────────────────────────

export function applyWgPackAWork(work: HTMLCanvasElement, ctx: Ctx, box: Box, effects: FxItem[], tools: WgPackTools): void {
  for (const item of effects) {
    if (!WG_PACKA_IDS.has(item.id)) continue
    const v = tools.values(item)
    ctx.save()
    try {
      if (item.id === 'fx-wg-luxprem') wgLuxPrem(work, ctx, box, item, v, tools)
      else if (item.id === 'fx-wg-foodcard') wgFoodCard(work, ctx, box, item, v, tools)
      else if (item.id === 'fx-wg-bignumber') wgBigNumber(work, ctx, box, item, v, tools)
      else if (item.id === 'fx-wg-photocross') wgPhotoCross(work, ctx, box, item, v, tools)
      else if (item.id === 'fx-wg-uistrip') wgUiStrip(work, ctx, box, item, v, tools)
      else if (item.id === 'fx-wg-designsel') wgDesignSel(work, ctx, box, item, v, tools)
      else if (item.id === 'fx-wg-halftonecard') wgHalftoneCard(work, ctx, box, item, v, tools)
      else if (item.id === 'fx-wg-avatarcluster') wgAvatarCluster(work, ctx, box, item, v, tools)
    } finally {
      ctx.restore()
    }
  }
}

// ── 面板缩略图 ────────────────────────────────────────────────────────

export function paintWgPackAThumb(ctx: Ctx, id: string, width: number, height: number): boolean {
  if (!WG_PACKA_IDS.has(id)) return false
  const cx = width / 2
  const cy = height / 2
  const s = Math.min(width, height)
  const txt = (text: string, x: number, y: number, size: number, fill: string, o: FontOpt & { spacing?: number } = {}): void => {
    drawRun(ctx, markup(text), x, y, size, 'center', { ...o, fill })
  }
  const card = (x: number, y: number, w: number, h: number, fill: string): void => {
    ctx.fillStyle = '#ffffff'
    ctx.fill(rrPath(x - w / 2 - s * 0.012, y - h / 2 - s * 0.012, w + s * 0.024, h + s * 0.024, s * 0.016))
    ctx.fillStyle = fill
    ctx.fillRect(x - w / 2, y - h / 2, w, h)
  }
  if (id === 'fx-wg-luxprem') {
    wgBackdrop(ctx, width, height, 'waves', '#6a3aae', '#150a26', { ink: '#9a6fe0', inkAlpha: 0.5 })
    txt('高级感', cx, cy - s * 0.3, s * 0.15, '#ffffff', { weight: 700, spacing: 1.3 })
    ctx.fillStyle = 'rgba(255,255,255,0.2)'
    ctx.fill(rrPath(cx - s * 0.2, cy - s * 0.17, s * 0.4, s * 0.42, s * 0.03))
    ctx.fillStyle = '#4a3577'
    ctx.fill(rrPath(cx - s * 0.18, cy - s * 0.15, s * 0.36, s * 0.38, s * 0.02))
    ctx.fillStyle = '#233156'
    ctx.fill(rrPath(cx - s * 0.3, cy + s * 0.32, s * 0.6, s * 0.08, s * 0.04))
  } else if (id === 'fx-wg-foodcard') {
    wgBackdrop(ctx, width, height, 'gradient', '#ffffff', '#fff1e6')
    capsule(ctx, 'healthy', cx, cy - s * 0.36, s * 0.06, '#e8541f', '#ffffff', { weight: 700 })
    txt('FOOD', cx, cy - s * 0.14, s * 0.3, '#e8541f')
    for (let i = 0; i < 3; i += 1) card(cx + (i - 1) * s * 0.24, cy + s * 0.24, s * 0.18, s * 0.24, ['#7b5a44', '#c0567a', '#5f7f99'][i])
  } else if (id === 'fx-wg-bignumber') {
    wgBackdrop(ctx, width, height, 'gradient', '#e8912e', '#c46a18')
    txt('$200K', cx, cy - s * 0.12, s * 0.3, '#ffffff')
    capsule(ctx, 'each month', cx, cy + s * 0.08, s * 0.06, '#e8541f', '#ffffff', { weight: 700 })
    ctx.fillStyle = '#c4421e'
    ctx.fill(rrPath(cx - s * 0.36, cy + s * 0.22, s * 0.72, s * 0.16, s * 0.02))
  } else if (id === 'fx-wg-photocross') {
    wgBackdrop(ctx, width, height, 'radial', '#fdf6ee', '#f3c29a')
    for (const [ox, oy] of [
      [0, -1],
      [-1, 0],
      [1, 0],
      [0, 1]
    ])
      card(cx + ox * s * 0.21, cy + s * 0.08 + oy * s * 0.22, s * 0.15, s * 0.18, '#b58a62')
    card(cx, cy + s * 0.08, s * 0.19, s * 0.22, '#8a6a52')
    txt('join team', cx, cy - s * 0.36, s * 0.13, '#8b5a2b', { weight: 800 })
  } else if (id === 'fx-wg-uistrip') {
    wgBackdrop(ctx, width, height, 'gradient', '#2b2138', '#14101c')
    txt('AI users', cx, cy - s * 0.08, s * 0.24, '#ffffff')
    for (let i = 0; i < 2; i += 1) {
      ctx.fillStyle = 'rgba(255,255,255,0.35)'
      ctx.fill(rrPath(cx - s * 0.34, cy + s * 0.18 + i * s * 0.1, s * 0.5, s * 0.035, s * 0.017))
      ctx.fillStyle = '#2f6bf0'
      ctx.fill(rrPath(cx - s * 0.34, cy + s * 0.18 + i * s * 0.1, s * (0.3 - i * 0.1), s * 0.035, s * 0.017))
    }
  } else if (id === 'fx-wg-designsel') {
    wgBackdrop(ctx, width, height, 'dots', '#ffffff', '#fff6fa', { ink: '#f0a8c8', inkAlpha: 0.9 })
    txt('TUTORIAL&', cx, cy - s * 0.32, s * 0.14, '#6b4ee6')
    txt('premium', cx + s * 0.14, cy - s * 0.18, s * 0.12, '#f06aa0', { weight: 600, italic: true })
    ctx.fillStyle = '#f7d5e3'
    ctx.fillRect(cx - s * 0.28, cy - s * 0.06, s * 0.56, s * 0.42)
    ctx.strokeStyle = '#2f80ff'
    ctx.lineWidth = Math.max(1, s * 0.008)
    ctx.setLineDash([s * 0.03, s * 0.02])
    ctx.strokeRect(cx - s * 0.3, cy - s * 0.08, s * 0.6, s * 0.46)
    ctx.setLineDash([])
  } else if (id === 'fx-wg-halftonecard') {
    wgBackdrop(ctx, width, height, 'halftone', '#f8ddb4', '#e8944a', { inkAlpha: 0.3 })
    txt('WORK SMART', cx, cy - s * 0.32, s * 0.08, '#2b2b2b', { weight: 600, spacing: 1.4 })
    ctx.save()
    ctx.translate(cx, cy + s * 0.06)
    ctx.rotate(-0.1)
    card(0, 0, s * 0.42, s * 0.48, '#555555')
    ctx.restore()
  } else {
    wgBackdrop(ctx, width, height, 'grid', '#ffffff', '#fafafa', { ink: '#e3e3e3', inkAlpha: 1 })
    for (const [ox, oy, r] of [
      [-0.26, -0.3, 0.06],
      [0.24, -0.32, 0.055],
      [-0.3, -0.06, 0.05],
      [0.3, -0.08, 0.06]
    ]) {
      ctx.fillStyle = '#9aa8c8'
      ctx.beginPath()
      ctx.arc(cx + ox * s, cy + oy * s, r * s, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.fillStyle = '#7b5cf0'
    ctx.beginPath()
    ctx.arc(cx, cy - s * 0.18, s * 0.16, 0, Math.PI * 2)
    ctx.fill()
    txt('BEYOND', cx - s * 0.12, cy + s * 0.22, s * 0.15, '#161616')
    txt('design', cx + s * 0.26, cy + s * 0.22, s * 0.13, '#3b5bdb', { weight: 600, italic: true })
  }
  return true
}
