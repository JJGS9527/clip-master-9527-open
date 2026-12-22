/**
 * 网感口播包装·橱窗 B（学自剪辑博主「Z嗯」《高级感口播包装系列14》的模板橱窗，逐帧量过版式与配色）。
 * 都在 work 阶段改写本层画面；素材位（img/img2…）从时间线轨道收图，没素材画占位。
 * 排版按人脸避让（脸框见 faceRect）：内容放在下巴以下 / 头顶以上，横屏放到脸旁边空得多的那侧；
 * 本层是抠像时，头顶后的元素垫在人后（人压住下沿）。字按实测宽度排、放不下就缩，小字不低于短边 3.4%。
 *
 * - fx-wg-pillstack 胶囊按钮堆叠：脸那头透明、往下变浓的橙叠层 + 下巴下的标题 + 奶白胶囊红字逐个弹出
 * - fx-wg-storycards 三卡飞入+三层字：9:16 手机卡扇形飞入（头顶上方，放不下改到胸前）+ create / YOUR / STORY 错位三层字
 * - fx-wg-whitecircle 白圆窗：纯黑底 + 白圆；抠像时白圆垫在头后、黑白人像压上，否则人像按脸取景收进白边圆窗；选框描边小标
 * - fx-wg-routine 胸前大字+图卡条：奶油色粗体大字压在胸前 + 英文小字 + 毛玻璃条里的图卡 + 底部中文字幕
 * - fx-wg-luxstrip LUXURY 图卡条：胸前一排小图卡缓移 + 卡下白色大字（抠像时大字垫在头顶后）+ 粉色手写小字
 * - fx-wg-magcard 杂志菜谱卡：斜置菜谱卡（头顶上方放得下就放上面，抠像时垫在头后；否则在胸前）+ 两侧竖排描边字 + HEALTHY 描边粗字
 * - fx-wg-teacards 图卡+衬线标题：米杏底 + 三张竖图卡 + 暗红衬线大字 + 宽字距英文 + 按脸取景的人像窗（横屏左人右卡）
 */

import { boolParam, numParam, strParam, type MotionParamDef, type MotionValues } from './motionParams'
import { rrPath } from './fxZen'
import { hexAlpha } from './talkPaint'
import {
  B,
  C,
  FRAMING,
  I,
  R,
  T,
  circlePath,
  clamp,
  clamp01,
  drawRun,
  easeOutBack,
  easeOutCubic,
  faceRect,
  faceWindow,
  fitSize,
  frameOf,
  framingOf,
  hash,
  isMatted,
  label,
  lerp,
  listOf,
  markup,
  mediaCard,
  paintBehindPerson,
  photoCard,
  pictOf,
  plain,
  popIn,
  runWidth,
  sec,
  timeOf,
  wgBackdrop,
  wrapText,
  type Box,
  type Ch,
  type Ctx,
  type FontOpt,
  type FxItem,
  type Pict,
  type WgEffectDef
} from './fxWgKit'

export interface WgPackBTools {
  values: (item: FxItem) => MotionValues
  snapshot: (slot: string, work: HTMLCanvasElement) => HTMLCanvasElement | null
  image: (path: string) => CanvasImageSource | null
}

const IN = (def: number): MotionParamDef => sec(R('inSec', '入场时长', 'anim', 0.05, 2, 0.05, def))
const STAGGER = (name: string, def: number): MotionParamDef => sec(R('stagger', name, 'anim', 0.02, 1, 0.01, def))
const DY = R('dy', '整组上下微调（画高比例）', 'transform', -0.3, 0.3, 0.005, 0)

export const WG_PACKB_ASSETS: WgEffectDef[] = [
  {
    id: 'fx-wg-pillstack',
    name: '胶囊按钮堆叠（the benefits）',
    category: 'wanggan',
    durationFrames: 150,
    params: [
      T('title', '标题', 'the benefits you get'),
      T('items', '按钮（| 分隔，2–5 个）', 'SOUND EFFECTS|RAW FILES|TEMPLATES'),
      R('titleSize', '标题字号上限（短边比例，放不下自动缩）', 'look', 0.03, 0.2, 0.002, 0.085),
      R('pillW', '按钮宽（短边比例）', 'transform', 0.2, 1, 0.005, 0.66),
      R('pillH', '按钮高（短边比例）', 'look', 0.04, 0.16, 0.002, 0.11),
      C('overlay', '叠层颜色', '#e8722a'),
      R('overlayAlpha', '叠层浓度', 'look', 0, 1, 0.01, 0.9),
      C('pillColor', '按钮颜色', '#fff4ea'),
      C('pillTextColor', '按钮字颜色', '#c8321f'),
      DY,
      IN(0.32),
      STAGGER('按钮间隔', 0.11)
    ]
  },
  {
    id: 'fx-wg-storycards',
    name: '三卡飞入+三层字（YOUR STORY）',
    category: 'wanggan',
    durationFrames: 150,
    params: [
      T('title1', '第一层字（白）', 'create'),
      T('title2', '第二层字（金斜体大字）', 'YOUR'),
      T('title3', '第三层字（白斜体）', 'STORY'),
      I('img', '手机卡 1'),
      I('img2', '手机卡 2'),
      I('img3', '手机卡 3'),
      R('cardSize', '手机卡大小', 'transform', 0.3, 1, 0.005, 1),
      R('textSize', '大字字号上限（短边比例，放不下自动缩）', 'look', 0.08, 0.32, 0.002, 0.2),
      C('c1', '第一层字颜色', '#ffffff'),
      C('c2', '第二层字颜色', '#d4a94f'),
      C('c3', '第三层字颜色', '#ffffff'),
      DY,
      IN(0.36),
      STAGGER('卡片/字层间隔', 0.1)
    ]
  },
  {
    id: 'fx-wg-whitecircle',
    name: '白圆窗（full black）',
    category: 'wanggan',
    durationFrames: 150,
    params: [
      T('label', '顶部小标（选框描边）', 'full black'),
      T('sub', '底部小字', 'less noise, more signal'),
      R('circleSize', '白圆大小', 'transform', 0.4, 1.4, 0.005, 1),
      R('labelSize', '小标字号上限（短边比例）', 'look', 0.04, 0.2, 0.002, 0.11),
      C('bg', '底色', '#0a0a0a'),
      C('circleColor', '圆的颜色', '#ffffff'),
      B('mono', '人像黑白', 'look', true),
      ...FRAMING,
      IN(0.4)
    ]
  },
  {
    id: 'fx-wg-routine',
    name: '胸前大字+图卡条（ROUTINE）',
    category: 'wanggan',
    durationFrames: 150,
    params: [
      T('word', '大字', 'ROUTINE'),
      T('en', '英文小字（大字下）', 'Video Presentation'),
      T('sub', '中文小字（图卡条下）', '只有不断练习才能达到理想高度'),
      I('img', '图卡 1'),
      I('img2', '图卡 2'),
      I('img3', '图卡 3'),
      I('img4', '图卡 4'),
      R('cardCount', '图卡数量', 'look', 0, 4, 1, 4),
      C('color', '大字颜色', '#f2e4cc'),
      R('wordSize', '大字字号上限（短边比例，放不下自动缩）', 'look', 0.06, 0.3, 0.002, 0.2),
      R('spread', '大字字距', 'look', 0.9, 2, 0.01, 1.04),
      DY,
      IN(0.32),
      STAGGER('图卡间隔', 0.08)
    ]
  },
  {
    id: 'fx-wg-luxstrip',
    name: 'LUXURY 图卡条',
    category: 'wanggan',
    durationFrames: 150,
    params: [
      T('text', '大字', 'LUXURY'),
      T('script', '手写小字（压在大字上）', 'home for you'),
      I('img', '图卡 1'),
      I('img2', '图卡 2'),
      I('img3', '图卡 3'),
      I('img4', '图卡 4'),
      R('cardCount', '图卡数量', 'look', 2, 5, 1, 4),
      R('cardW', '图卡宽上限（短边比例，4:3 卡）', 'transform', 0.08, 0.35, 0.005, 0.2),
      R('bigSize', '大字字号上限（短边比例，放不下自动缩）', 'look', 0.08, 0.45, 0.002, 0.26),
      C('textColor', '大字颜色', 'rgba(255,255,255,0.92)'),
      C('scriptColor', '手写字颜色', '#f06a8a'),
      R('speed', '图卡缓移（px/秒@1080）', 'anim', -120, 120, 1, 12),
      DY,
      IN(0.32),
      STAGGER('图卡间隔', 0.09)
    ]
  },
  {
    id: 'fx-wg-magcard',
    name: '杂志菜谱卡（HEALTHY）',
    category: 'wanggan',
    durationFrames: 150,
    params: [
      T('cardTitle', '图卡标题', 'simpler. FEIJOADA'),
      T('bgWord', '两侧竖排描边字', 'SAUCE MENU'),
      T('bigText', '描边粗字', 'HEALTHY'),
      T('sub', '小字', 'recommended'),
      I('img', '图卡照片'),
      C('cardBg', '图卡底色', '#2e8b84'),
      C('bigColor', '粗字颜色', '#e8447a'),
      C('bgWordColor', '竖排字颜色', 'rgba(46,139,132,0.55)'),
      R('tilt', '图卡旋转', 'look', -30, 30, 0.5, -5, '°'),
      R('cardW', '图卡宽上限（短边比例）', 'transform', 0.3, 0.95, 0.005, 0.78),
      R('bigSize', '粗字字号上限（短边比例，放不下自动缩）', 'look', 0.05, 0.3, 0.002, 0.18),
      DY,
      IN(0.32),
      STAGGER('元素间隔', 0.1)
    ]
  },
  {
    id: 'fx-wg-teacards',
    name: '图卡+衬线标题（TYPES OF TEA）',
    category: 'wanggan',
    durationFrames: 150,
    params: [
      T('title', '衬线大字', '茶叶品种'),
      T('en', '英文小字', 'TYPES OF TEA'),
      T('tea1', '图卡标签 1', 'White Tea'),
      T('tea2', '图卡标签 2', 'Green Tea'),
      T('tea3', '图卡标签 3', 'Black Tea'),
      I('img', '图卡 1'),
      I('img2', '图卡 2'),
      I('img3', '图卡 3'),
      C('bg', '底色', '#f7e6da'),
      C('titleColor', '大字颜色', '#a63a2b'),
      R('cardSize', '图卡宽上限（短边比例）', 'transform', 0.1, 0.4, 0.005, 0.27),
      R('titleSize', '大字字号上限（短边比例，放不下自动缩）', 'look', 0.06, 0.24, 0.002, 0.16),
      ...FRAMING,
      IN(0.32),
      STAGGER('图卡间隔', 0.09)
    ]
  }
]

export const WG_PACKB_IDS: ReadonlySet<string> = new Set(WG_PACKB_ASSETS.map((item) => item.id))

// ── 本辑小工具 ────────────────────────────────────────────────────────

/** 小字下限：短边 3.4% */
const minText = (S: number): number => S * 0.034
/** 顶边距 */
const topOf = (H: number, S: number): number => Math.max(H * 0.05, S * 0.04)

const pictsOf = (v: MotionValues, tools: WgPackBTools, keys: string[]): Array<Pict | null> => keys.map((key) => pictOf(tools.image(strParam(v, key, ''))))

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

function softShadow(ctx: Ctx, blur: number, alpha: number): void {
  ctx.shadowColor = `rgba(0,0,0,${alpha})`
  ctx.shadowBlur = blur
  ctx.shadowOffsetY = blur * 0.25
}

type Col = { x: number; w: number }

/** 横屏：脸左右两侧的空栏（离脸留 12% 脸宽、离画边 edge），返回 [空得多的那侧, 另一侧] */
function sideCols(W: number, face: Box, edge: number): [Col, Col] {
  const l = Math.max(0, face.x - face.w * 0.12 - edge)
  const r = Math.max(0, W - edge - face.x - face.w * 1.12)
  const left: Col = { x: edge + l / 2, w: l }
  const right: Col = { x: W - edge - r / 2, w: r }
  return r >= l ? [right, left] : [left, right]
}

/** 选区角标：四个 L 形角 */
function brackets(ctx: Ctx, cx: number, cy: number, w: number, h: number, len: number, color: string, lw: number): void {
  ctx.save()
  ctx.strokeStyle = color
  ctx.lineWidth = lw
  ctx.lineCap = 'square'
  ctx.beginPath()
  for (const [sx, sy] of [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1]
  ]) {
    const x = cx + (sx * w) / 2
    const y = cy + (sy * h) / 2
    ctx.moveTo(x - sx * len, y)
    ctx.lineTo(x, y)
    ctx.lineTo(x, y - sy * len)
  }
  ctx.stroke()
  ctx.restore()
}

/** 鼠标箭头（尖在 x,y） */
function cursorArrow(ctx: Ctx, x: number, y: number, s: number): void {
  const pts = [0, 0, 0, 1, 0.27, 0.76, 0.45, 1.12, 0.6, 1.05, 0.42, 0.7, 0.74, 0.68]
  ctx.beginPath()
  for (let i = 0; i < pts.length; i += 2) ctx.lineTo(x + pts[i] * s, y + pts[i + 1] * s)
  ctx.closePath()
  ctx.fillStyle = '#ffffff'
  ctx.fill()
  ctx.strokeStyle = '#111111'
  ctx.lineWidth = Math.max(1, s * 0.06)
  ctx.stroke()
}

// ── fx-wg-pillstack 胶囊按钮堆叠 ─────────────────────────────────────

function wgPillStack(work: HTMLCanvasElement, ctx: Ctx, box: Box, item: FxItem, v: MotionValues, tools: WgPackBTools): void {
  const { W, H, S, land } = frameOf(work)
  const t = timeOf(item)
  const inSec = Math.max(0.05, numParam(v, 'inSec', 0.32))
  const stagger = Math.max(0.02, numParam(v, 'stagger', 0.11))
  const face = faceRect(item, box, tools.snapshot('wg-packb-pillstack', work))
  const title = strParam(v, 'title', 'the benefits you get').trim()
  const items = listOf(strParam(v, 'items', 'SOUND EFFECTS|RAW FILES|TEMPLATES')).slice(0, 5)

  // 竖屏：下巴以下到底边一栏；横屏：脸旁边空得多的那侧整高一栏
  const [main] = sideCols(W, face, W * 0.04)
  const side = land && main.w >= W * 0.24 ? main : null
  const colX = side ? side.x : W / 2
  const colW = side ? Math.min(side.w * 0.92, W * 0.42) : W * 0.86
  const top = side ? H * 0.08 : face.y + face.h + S * 0.04
  const room = Math.max(S * 0.2, H * 0.93 - top)
  const titleOpt: FontOpt = { weight: 500 }
  const layout = (f: number): { lines: string[]; ts: number; ph: number; titleH: number; total: number } => {
    const w = title ? wrapText(ctx, title, numParam(v, 'titleSize', 0.085) * S * f, colW, 2, minText(S), titleOpt) : { lines: [], size: 0 }
    const ph = Math.max(minText(S) * 1.8, numParam(v, 'pillH', 0.11) * S * f)
    const titleH = w.lines.length * w.size * 1.12
    const pillsH = items.length ? items.length * ph * 1.38 - ph * 0.38 : 0
    return { lines: w.lines, ts: w.size, ph, titleH, total: titleH + (titleH && pillsH ? ph * 0.7 : 0) + pillsH }
  }
  let m = layout(1)
  if (m.total > room) m = layout(Math.max(0.6, room / m.total))
  const y0 = (side ? H / 2 - m.total / 2 : top + Math.max(0, room - m.total) * 0.3) + numParam(v, 'dy', 0) * H

  // 叠层：脸那头透明、内容那头浓（竖屏下浓上淡，横屏朝内容栏那侧浓），人不发灰
  const color = strParam(v, 'overlay', '#e8722a')
  const alpha = clamp01(numParam(v, 'overlayAlpha', 0.9)) * clamp01(t / 0.3)
  if (alpha > 0.01) {
    const fx = face.x + face.w / 2
    const g = side ? ctx.createLinearGradient(fx, 0, side.x > fx ? W : 0, 0) : ctx.createLinearGradient(0, face.y + face.h * 0.7, 0, H)
    g.addColorStop(0, hexAlpha(color, 0))
    g.addColorStop(0.45, hexAlpha(color, alpha * 0.6))
    g.addColorStop(1, hexAlpha(color, alpha))
    ctx.fillStyle = g
    ctx.fillRect(0, 0, W, H)
  }

  m.lines.forEach((line, i) =>
    label(ctx, line, colX, y0 + m.ts * (0.56 + i * 1.12), m.ts, 'rgba(255,255,255,0.92)', { ...titleOpt, reveal: clamp01((t - i * 0.15) / 0.35) })
  )
  // 按钮：统一宽度，字按实测宽度放不下就缩
  const pw = Math.min(numParam(v, 'pillW', 0.66) * S, colW)
  const p0 = y0 + m.titleH + (m.titleH ? m.ph * 0.7 : 0) + m.ph / 2
  const pillColor = strParam(v, 'pillColor', '#fff4ea')
  const textColor = strParam(v, 'pillTextColor', '#c8321f')
  items.forEach((text, i) => {
    const y = p0 + i * m.ph * 1.38
    popAt(ctx, colX, y, popIn(t, 0.25 + i * stagger, inSec), 0, () => {
      ctx.save()
      softShadow(ctx, m.ph * 0.35, 0.22)
      ctx.fillStyle = pillColor
      ctx.fill(rrPath(colX - pw / 2, y - m.ph / 2, pw, m.ph, m.ph / 2))
      ctx.restore()
      label(ctx, text, colX, y, m.ph * 0.46, textColor, { weight: 800, maxW: pw - m.ph * 0.9 })
    })
  })
}

// ── fx-wg-storycards 三卡飞入+三层字 ─────────────────────────────────

type Word = { chars: Ch[]; o: FontOpt; color: string; size: number; w: number; lh: number }

function wgStoryCards(work: HTMLCanvasElement, ctx: Ctx, box: Box, item: FxItem, v: MotionValues, tools: WgPackBTools): void {
  const { W, H, S, k, land } = frameOf(work)
  const t = timeOf(item)
  const inSec = Math.max(0.05, numParam(v, 'inSec', 0.36))
  const stagger = Math.max(0.02, numParam(v, 'stagger', 0.1))
  const snap = tools.snapshot('wg-packb-storycards', work)
  const face = faceRect(item, box, snap)
  const matted = Boolean(snap) && isMatted(work, ctx, box, item)
  const cards = pictsOf(v, tools, ['img', 'img2', 'img3'])
  const top = topOf(H, S)
  const dy = numParam(v, 'dy', 0) * H
  const [main, other] = sideCols(W, face, W * 0.04)
  const side = land && main.w >= W * 0.24

  // 三层字：第二层（金斜体）最大；第一层左对齐第二层、第三层右对齐第二层（错位），行与行不压
  const defs: Array<[string, string, FontOpt, string, string, number, number]> = [
    ['title1', 'create', { weight: 600 }, 'c1', '#ffffff', 0.46, 1.04],
    ['title2', 'YOUR', { family: 'serif', weight: 800, italic: true }, 'c2', '#d4a94f', 1, 1],
    ['title3', 'STORY', { weight: 500, italic: true }, 'c3', '#ffffff', 0.34, 1.3]
  ]
  const lockup = (s2: number): Word[] =>
    defs.map(([key, def, o, ck, cd, f, lh]) => {
      const chars = markup(strParam(v, key, def))
      const size = f === 1 ? s2 : Math.max(minText(S), s2 * f)
      return { chars, o, color: strParam(v, ck, cd), size, w: runWidth(ctx, chars, size, o), lh: chars.length ? size * lh : 0 }
    })
  const extent = (ws: Word[]): { left: number; width: number; height: number } => {
    const left = Math.min(0, ws[1].w - ws[2].w)
    return { left, width: Math.max(ws[1].w, ws[0].w) - left, height: ws.reduce((a, w) => a + w.lh, 0) }
  }
  const colW = side ? Math.min(main.w * 0.92, W * 0.42) : W * 0.84
  let words = lockup(numParam(v, 'textSize', 0.2) * S)
  let ext = extent(words)
  if (ext.width > colW) {
    words = lockup((words[1].size * colW) / ext.width)
    ext = extent(words)
  }

  // 扇形三卡（9:16，中卡在前，两侧错开 0.78 卡宽、缩到 0.86）：总宽 ≈ 3.3 卡宽、总高 ≈ 1.12 卡高
  const AR = 9 / 16
  const cardK = clamp(numParam(v, 'cardSize', 1), 0.3, 1)
  const fit = (h: number, w: number): number => Math.max(0, Math.min(h / 1.12, w / 3.3 / AR))
  const gap = S * 0.03
  let fanX = W / 2
  let fanY: number
  let ch: number
  let textX = W / 2
  let textTop: number
  let behindCards = false
  let fromAbove = true
  if (side) {
    // 横屏：字在空得多的那侧，卡在另一侧（另一侧太窄就叠在字上方）
    textX = main.x
    if (other.w >= W * 0.2) {
      fanX = other.x
      ch = fit(H * 0.66, other.w * 0.96) * cardK
      fanY = H / 2
      textTop = H / 2 - ext.height / 2 + dy
    } else {
      fanX = main.x
      ch = fit(H * 0.86 - ext.height - gap, main.w * 0.96) * cardK
      const y0 = H / 2 - (ch * 1.12 + gap + ext.height) / 2
      fanY = y0 + ch * 0.56
      textTop = y0 + ch * 1.12 + gap + dy
    }
  } else {
    // 竖屏：头顶上方放得下（抠像时卡可以压到头发后）就放上面，字在胸前；否则卡和字都放下巴以下
    const regionTop = face.y + face.h + S * 0.04
    const room = H * 0.93 - regionTop
    const bandBottom = matted ? face.y + face.h * 0.18 : face.y - face.h * 0.12
    const chA = fit(bandBottom - top, W * 0.92) * cardK
    const chB = fit(room - ext.height - gap, W * 0.92) * cardK
    if (chA >= H * 0.17 || chA >= chB) {
      ch = chA
      fanY = bandBottom - ch * 0.56
      behindCards = matted
      textTop = regionTop + Math.max(S * 0.02, (room - ext.height) * 0.3) + dy
    } else {
      ch = Math.max(S * 0.12, chB)
      fromAbove = false
      fanY = regionTop + ch * 0.56 + dy
      textTop = regionTop + ch * 1.12 + gap + dy
    }
  }

  const paintCards = (): void => {
    const cw = ch * AR
    // 两侧先画、中卡压最上；中卡先飞入
    for (const i of [0, 2, 1]) {
      const off = i - 1
      const e = easeOutBack(clamp01((t - (i === 1 ? 0 : i === 0 ? 1 : 2) * stagger) / inSec))
      if (e <= 0.02) continue
      const x = fanX + off * cw * 0.78
      const y = fanY + Math.abs(off) * ch * 0.06 + (1 - e) * (fromAbove ? -1 : 1) * ch * 0.5
      popAt(ctx, x, y, (off ? 0.86 : 1) * lerp(0.6, 1, e), off * 0.12, () =>
        photoCard(ctx, cards[i], x - cw / 2, y - ch / 2, cw, ch, { round: cw * 0.12, border: Math.max(2, cw * 0.035), borderColor: '#141414', shadow: 20 * k, placeholder: '📱' })
      )
    }
  }
  const paintWords = (): void => {
    const x2 = textX - ext.width / 2 - ext.left
    let y = textTop
    ctx.save()
    softShadow(ctx, 12 * k, 0.35)
    words.forEach((w, i) => {
      if (!w.lh) return
      drawRun(ctx, w.chars, i === 2 ? x2 + words[1].w : x2, y + w.lh / 2, w.size, i === 2 ? 'right' : 'left', {
        ...w.o,
        fill: w.color,
        reveal: clamp01((t - 0.15 - i * stagger * 1.5) / 0.3)
      })
      y += w.lh
    })
    ctx.restore()
  }
  if (behindCards) paintBehindPerson(work, ctx, box, item, snap, () => paintCards())
  else paintCards()
  paintWords()
}

// ── fx-wg-whitecircle 白圆窗 ─────────────────────────────────────────

function wgWhiteCircle(work: HTMLCanvasElement, ctx: Ctx, box: Box, item: FxItem, v: MotionValues, tools: WgPackBTools): void {
  const { W, H, S, k, land } = frameOf(work)
  const t = timeOf(item)
  const u = easeOutCubic(t / Math.max(0.05, numParam(v, 'inSec', 0.4)))
  const snap = tools.snapshot('wg-packb-whitecircle', work)
  const face = faceRect(item, box, snap)
  const matted = Boolean(snap) && isMatted(work, ctx, box, item)
  const size = clamp(numParam(v, 'circleSize', 1), 0.3, 1.5)
  const top = topOf(H, S)
  const gap = S * 0.045

  // 小标（选框 + 斜体衬线）和底部小字先量好
  const text = strParam(v, 'label', 'full black').trim()
  const lOpt: FontOpt = { family: 'serif', weight: 600, italic: true }
  const colW = land ? W * 0.4 : W * 0.8
  const ls = text ? fitSize(ctx, plain(text), numParam(v, 'labelSize', 0.11) * S, colW * 0.78, lOpt) : 0
  const lw = text ? runWidth(ctx, plain(text), ls, lOpt) + ls * 1.1 : 0
  const lh = text ? ls * 1.5 : 0
  const sub = strParam(v, 'sub', '').trim()
  const st = sub ? wrapText(ctx, sub, S * 0.04, colW, 2, minText(S), { weight: 400 }) : { lines: [], size: 0 }
  const subH = st.lines.length * st.size * 1.35

  let cx = W / 2
  let cy = H / 2
  let r = S * 0.3
  let lx = W / 2
  let ly = top
  let sx = W / 2
  let sy = H * 0.9
  const column = (x: number): void => {
    // 小标 + 小字竖排成一组，在 x 处垂直居中
    lx = sx = x
    ly = H / 2 - (lh + (subH ? gap + subH : 0)) / 2 + lh / 2
    sy = ly + lh / 2 + (lh ? gap : 0) + st.size * 0.6
  }
  if (matted) {
    // 抠像：白圆垫在头后（圆心在头部中间）
    cx = face.x + face.w / 2
    cy = face.y + face.h * 0.38
    r = (clamp(face.w * 2.5, S * 0.36, Math.min(W * 0.9, H * 0.62)) * size) / 2
    if (land) column(sideCols(W, face, W * 0.04)[0].x)
    else {
      // 圆上方放得下就放上面；放不下压到胸前（框里垫半透明底色，压在人身上也读得清）
      sy = H * 0.93 - subH + st.size * 0.6
      const room = cy - r - gap - top
      ly = room >= lh ? top + lh / 2 + (room - lh) / 2 : Math.min(cy + r + gap + lh / 2, sy - st.size * 0.6 - gap - lh / 2)
    }
  } else if (land) {
    // 横屏：圆窗在左、字在右
    r = (Math.min(H * 0.78, W * 0.44) * size) / 2
    cx = W * 0.3
    cy = H / 2
    column(Math.min(W * 0.96 - colW / 2, cx + r + gap + colW / 2))
  } else {
    // 竖屏：小标 → 圆窗 → 小字，整组垂直居中
    r = (Math.min(W * 0.82, H * 0.5) * size) / 2
    const total = (lh ? lh + gap : 0) + r * 2 + (subH ? gap + subH : 0)
    const y0 = Math.max(top, H * 0.48 - total / 2)
    ly = y0 + lh / 2
    cy = y0 + (lh ? lh + gap : 0) + r
    sy = cy + r + gap + st.size * 0.6
  }

  const bg = strParam(v, 'bg', '#0a0a0a')
  const mono = boolParam(v, 'mono', true) ? 'grayscale(1) contrast(1.06)' : 'none'
  ctx.save()
  if (matted && snap) ctx.clearRect(0, 0, W, H)
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, W, H)
  ctx.fillStyle = strParam(v, 'circleColor', '#ffffff')
  if (matted && snap) {
    // 白圆在头后，人像（黑白）整幅压上
    ctx.fill(circlePath(cx, cy, r * lerp(0.5, 1, u)))
    ctx.filter = mono
    ctx.drawImage(snap, 0, 0)
  } else {
    // 白边圆窗：人像按脸取景收进圆里
    const rr = r * lerp(0.82, 1, u)
    const inner = (rr - Math.max(3, r * 0.045)) * 2
    ctx.fill(circlePath(cx, cy, rr))
    ctx.filter = mono
    faceWindow(ctx, snap, item, box, cx, cy, inner, inner, { circle: true, faceFrac: 0.4, backing: '#3a3a3a', ...framingOf(v) })
  }
  ctx.restore()

  const la = clamp01((t - 0.12) / 0.3)
  if (text && la > 0.01) {
    ctx.save()
    ctx.globalAlpha = la
    const x0 = lx - lw / 2
    const y0 = ly - lh / 2
    ctx.fillStyle = hexAlpha(bg, 0.55)
    ctx.fillRect(x0, y0, lw, lh)
    ctx.strokeStyle = 'rgba(255,255,255,0.92)'
    ctx.lineWidth = Math.max(1, S * 0.0022)
    ctx.strokeRect(x0, y0, lw, lh)
    // 四角小方柄 + 右下角鼠标箭头（像设计软件里选中的文字框）
    const hs = Math.max(3, S * 0.011)
    ctx.fillStyle = '#ffffff'
    for (const [px, py] of [
      [x0, y0],
      [x0 + lw, y0],
      [x0, y0 + lh],
      [x0 + lw, y0 + lh]
    ])
      ctx.fillRect(px - hs / 2, py - hs / 2, hs, hs)
    drawRun(ctx, plain(text), lx, ly, ls, 'center', { ...lOpt, fill: '#ffffff', reveal: clamp01((t - 0.2) / 0.35) })
    cursorArrow(ctx, x0 + lw + hs * 0.6, y0 + lh + hs * 0.6, S * 0.032)
    ctx.restore()
  }
  const sa = clamp01((t - 0.4) / 0.3)
  if (st.lines.length && sa > 0.01) {
    ctx.save()
    ctx.globalAlpha = sa
    // 抠像时小字压在黑白人像身上：提亮 + 暗色柔影，避免灰字叠灰衣服
    if (matted) softShadow(ctx, 10 * k, 0.75)
    const subColor = matted ? 'rgba(255,255,255,0.95)' : 'rgba(255,255,255,0.78)'
    st.lines.forEach((line, i) => label(ctx, line, sx, sy + i * st.size * 1.35, st.size, subColor, { weight: matted ? 500 : 400 }))
    ctx.restore()
  }
}

// ── fx-wg-routine 胸前大字+图卡条 ────────────────────────────────────

function wgRoutine(work: HTMLCanvasElement, ctx: Ctx, box: Box, item: FxItem, v: MotionValues, tools: WgPackBTools): void {
  const { W, H, S, k, land } = frameOf(work)
  const t = timeOf(item)
  const inSec = Math.max(0.05, numParam(v, 'inSec', 0.32))
  const stagger = Math.max(0.02, numParam(v, 'stagger', 0.08))
  const snap = tools.snapshot('wg-packb-routine', work)
  const face = faceRect(item, box, snap)
  const word = markup(strParam(v, 'word', 'ROUTINE'))
  const en = strParam(v, 'en', 'Video Presentation').trim()
  const n = clamp(Math.round(numParam(v, 'cardCount', 4)), 0, 4)
  const picts = pictsOf(v, tools, ['img', 'img2', 'img3', 'img4'])

  // 大字 + 英文 + 图卡条 + 中文小字一组：竖屏放下巴以下，横屏放脸旁边那一栏（都不进底部字幕区，不和原片字幕打架）
  const [main] = sideCols(W, face, W * 0.04)
  const side = land && main.w >= W * 0.24
  const colX = side ? main.x : W / 2
  const colW = side ? Math.min(main.w * 0.92, W * 0.42) : W * 0.86
  const sub = strParam(v, 'sub', '').trim()
  const sl = sub ? wrapText(ctx, sub, S * 0.042, colW, 2, minText(S), { weight: 500 }) : { lines: [], size: 0 }
  const subH = sl.lines.length ? S * 0.03 + sl.lines.length * sl.size * 1.3 : 0
  const top = side ? H * 0.08 : face.y + face.h + S * 0.04
  const room = Math.max(S * 0.2, (side ? H * 0.92 : H * 0.86) - subH - top)
  const wOpt = { weight: 900, spacing: numParam(v, 'spread', 1.04) }
  const layout = (f: number) => {
    const ws = fitSize(ctx, word, numParam(v, 'wordSize', 0.2) * S * f, colW, wOpt)
    const wordW = runWidth(ctx, word, ws, wOpt)
    const enW = Math.max(wordW, colW * 0.5)
    const e = en ? wrapText(ctx, en, Math.max(minText(S), ws * 0.17), enW, 2, minText(S), { weight: 500 }) : { lines: [], size: 0 }
    const enH = e.lines.length * e.size * 1.3
    const stripW = n ? clamp(wordW * 0.94, Math.min(colW, W * 0.5), colW) : 0
    const pad = stripW * 0.035
    const tw = n ? (stripW - pad * (n + 1)) / n : 0
    const th = Math.min(tw * 1.25, H * 0.2 * f)
    const stripH = n ? th + pad * 2 : 0
    return { ws, wordW, enW, e, enH, stripW, pad, tw, th, stripH, total: ws * 0.84 + (enH ? S * 0.012 + enH : 0) + (stripH ? S * 0.03 + stripH : 0) }
  }
  let m = layout(1)
  if (m.total > room) m = layout(Math.max(0.55, room / m.total))
  const y0 = top + Math.max(0, room - m.total) * (side ? 0.5 : 0.3) + numParam(v, 'dy', 0) * H

  // 大字：奶油色粗体 + 软投影（压在衣服上也清楚）
  const wy = y0 + m.ws * 0.42
  ctx.save()
  softShadow(ctx, 16 * k, 0.4)
  drawRun(ctx, word, colX, wy, m.ws, 'center', { ...wOpt, fill: strParam(v, 'color', '#f2e4cc'), reveal: clamp01(t / inSec) })
  ctx.restore()
  // 英文小字：左对齐大字
  let y = wy + m.ws * 0.42
  if (m.enH) {
    ctx.save()
    ctx.globalAlpha = clamp01((t - 0.2) / 0.3)
    softShadow(ctx, 8 * k, 0.35)
    m.e.lines.forEach((line, i) =>
      label(ctx, line, colX - m.enW / 2, y + S * 0.012 + m.e.size * (0.65 + i * 1.3), m.e.size, 'rgba(255,255,255,0.9)', { weight: 500, align: 'left' })
    )
    ctx.restore()
    y += S * 0.012 + m.enH
  }
  // 毛玻璃条 + 图卡
  if (m.stripH) {
    const sx = colX - m.stripW / 2
    const sy = y + S * 0.03
    const path = rrPath(sx, sy, m.stripW, m.stripH, m.pad * 1.6)
    ctx.save()
    ctx.globalAlpha = clamp01((t - 0.15) / 0.3)
    ctx.save()
    ctx.clip(path)
    if (snap) {
      const b = 12 * k
      ctx.filter = `blur(${(10 * k).toFixed(1)}px)`
      ctx.drawImage(snap, sx - b, sy - b, m.stripW + b * 2, m.stripH + b * 2, sx - b, sy - b, m.stripW + b * 2, m.stripH + b * 2)
      ctx.filter = 'none'
    }
    ctx.fillStyle = 'rgba(255,255,255,0.26)'
    ctx.fillRect(sx, sy, m.stripW, m.stripH)
    ctx.restore()
    ctx.strokeStyle = 'rgba(255,255,255,0.6)'
    ctx.lineWidth = Math.max(1, S * 0.002)
    ctx.stroke(path)
    ctx.restore()
    for (let i = 0; i < n; i += 1) {
      const x = sx + m.pad + i * (m.tw + m.pad) + m.tw / 2
      const cy = sy + m.stripH / 2
      popAt(ctx, x, cy, popIn(t, 0.3 + i * stagger, inSec), 0, () =>
        photoCard(ctx, picts[i], x - m.tw / 2, cy - m.th / 2, m.tw, m.th, { round: m.tw * 0.08, border: Math.max(1.5, m.tw * 0.03), shadow: 8 * k, placeholder: '🖼' })
      )
    }
    y = sy + m.stripH
  }
  // 中文小字：接在图卡条下面
  const sa = clamp01((t - 0.5) / 0.3)
  if (sl.lines.length && sa > 0.01) {
    ctx.save()
    ctx.globalAlpha = sa
    softShadow(ctx, 8 * k, 0.5)
    sl.lines.forEach((line, i) => label(ctx, line, colX, y + S * 0.03 + sl.size * (0.65 + i * 1.3), sl.size, '#ffffff', { weight: 500 }))
    ctx.restore()
  }
}

// ── fx-wg-luxstrip LUXURY 图卡条 ─────────────────────────────────────

function wgLuxStrip(work: HTMLCanvasElement, ctx: Ctx, box: Box, item: FxItem, v: MotionValues, tools: WgPackBTools): void {
  const { W, H, S, k, land } = frameOf(work)
  const t = timeOf(item)
  const inSec = Math.max(0.05, numParam(v, 'inSec', 0.32))
  const stagger = Math.max(0.02, numParam(v, 'stagger', 0.09))
  const snap = tools.snapshot('wg-packb-luxstrip', work)
  const face = faceRect(item, box, snap)
  const matted = Boolean(snap) && isMatted(work, ctx, box, item)
  const big = markup(strParam(v, 'text', 'LUXURY'))
  const count = clamp(Math.round(numParam(v, 'cardCount', 4)), 2, 5)
  const picts = pictsOf(v, tools, ['img', 'img2', 'img3', 'img4'])
  const top = topOf(H, S)
  const headTop = face.y - face.h * 0.13
  const dy = numParam(v, 'dy', 0) * H
  const gap = S * 0.03

  // 抠像且头顶上方放得下：大字垫在头顶后（只挡下三分之一），图卡条在胸前；
  // 否则图卡条 + 大字（字在卡下）放下巴以下，横屏放脸旁边一栏（下巴下太矮，会压到底部字幕）
  const mast = matted && (headTop - top) / 0.68 >= S * 0.12
  const [main] = sideCols(W, face, W * 0.04)
  const side = land && !mast && main.w >= W * 0.24
  const colX = side ? main.x : W / 2
  const colW = side ? Math.min(main.w * 0.94, W * 0.44) : W * 0.9
  const regionTop = side ? H * 0.08 : face.y + face.h + S * 0.04
  const room = Math.max(S * 0.16, (side ? H * 0.92 : H * 0.93) - regionTop)
  const bigOpt = { weight: 900, spacing: 1.06 }
  let bs = fitSize(ctx, big, numParam(v, 'bigSize', 0.26) * S, colW, bigOpt)
  let cw = Math.min(numParam(v, 'cardW', 0.2) * S, colW / (count + (count - 1) * 0.14))
  let ch = cw * 0.75
  let bigY: number
  let rowY: number
  if (mast) {
    bs = Math.min(bs, (headTop - top) / 0.68)
    bigY = Math.max(top + bs * 0.5, headTop - bs * 0.18)
    const f = Math.min(1, (room * 0.85) / ch)
    cw *= f
    ch *= f
    rowY = regionTop + Math.max(0, room - ch) * 0.35 + ch / 2 + dy
  } else {
    const f = Math.min(1, room / (ch + gap + bs * 0.92))
    cw *= f
    ch *= f
    bs *= f
    const y0 = regionTop + Math.max(0, room - (ch + gap + bs * 0.92)) * (side ? 0.5 : 0.45) + dy
    rowY = y0 + ch / 2
    bigY = y0 + ch + gap + bs * 0.46
  }

  // 图卡条整体缓移，走到栏边就停
  const rowW = count * cw + (count - 1) * cw * 0.14
  const slack = Math.max(0, ((side ? colW : W * 0.94) - rowW) / 2)
  const drift = clamp(numParam(v, 'speed', 12) * k * t, -slack, slack)
  const paintRow = (): void => {
    for (let i = 0; i < count; i += 1) {
      const x = colX - rowW / 2 + cw / 2 + i * cw * 1.14 + drift
      popAt(ctx, x, rowY, popIn(t, 0.15 + i * stagger, inSec), 0, () => {
        photoCard(ctx, picts[i % picts.length], x - cw / 2, rowY - ch / 2, cw, ch, { round: 4 * k, border: Math.max(1.5, 3 * k), shadow: 14 * k, placeholder: '🏛' })
        if (i === 1) brackets(ctx, x, rowY, cw + 12 * k, ch + 12 * k, Math.min(cw, ch) * 0.22, '#f5c542', Math.max(1.5, 2.5 * k))
      })
    }
  }
  const paintBig = (shadow: boolean): void => {
    ctx.save()
    if (shadow) softShadow(ctx, 16 * k, 0.3)
    drawRun(ctx, big, colX, bigY, bs, 'center', { ...bigOpt, fill: strParam(v, 'textColor', 'rgba(255,255,255,0.92)'), reveal: clamp01((t - 0.1) / 0.35) })
    ctx.restore()
  }
  if (mast) paintBehindPerson(work, ctx, box, item, snap, () => paintBig(false))
  paintRow()
  if (!mast) paintBig(true)

  // 手写小字：斜跨在大字右下沿（一半压字、一半露在字下，读得清）；大字垫在头后时挪到大字右上，不压头发
  const script = strParam(v, 'script', '').trim()
  const sa = clamp01((t - 0.45) / 0.3)
  if (script && sa > 0.01) {
    const bw = runWidth(ctx, big, bs, bigOpt)
    ctx.save()
    ctx.globalAlpha = sa
    ctx.translate(colX + bw * (mast ? 0.22 : 0.18), bigY + bs * (mast ? -0.36 : 0.4))
    ctx.rotate(-0.08)
    label(ctx, script, 0, 0, Math.max(minText(S), bs * 0.3), strParam(v, 'scriptColor', '#f06a8a'), { family: 'serif', weight: 700, italic: true, maxW: bw * 0.8 })
    ctx.restore()
  }
}

// ── fx-wg-magcard 杂志菜谱卡 ─────────────────────────────────────────

function wgMagCard(work: HTMLCanvasElement, ctx: Ctx, box: Box, item: FxItem, v: MotionValues, tools: WgPackBTools): void {
  const { W, H, S, k, land } = frameOf(work)
  const t = timeOf(item)
  const inSec = Math.max(0.05, numParam(v, 'inSec', 0.32))
  const stagger = Math.max(0.02, numParam(v, 'stagger', 0.1))
  const snap = tools.snapshot('wg-packb-magcard', work)
  const face = faceRect(item, box, snap)
  const matted = Boolean(snap) && isMatted(work, ctx, box, item)
  const pict = pictOf(tools.image(strParam(v, 'img', '')))
  const tilt = (numParam(v, 'tilt', -5) * Math.PI) / 180
  const top = topOf(H, S)
  const dy = numParam(v, 'dy', 0) * H

  // 两侧竖排描边字：贴着左右画边，宽度不进脸
  const bgWord = plain(strParam(v, 'bgWord', 'SAUCE MENU').trim())
  const bgOpt = { weight: 900 }
  const room0 = Math.min(face.x, W - face.x - face.w) - S * 0.06
  const es = bgWord.length ? Math.min(fitSize(ctx, bgWord, S * 0.12, H * 0.9, bgOpt), Math.max(S * 0.05, room0)) : 0
  const edge = es ? S * 0.025 + es * 1.05 : W * 0.04

  const big = markup(strParam(v, 'bigText', 'HEALTHY'))
  const sub = strParam(v, 'sub', '').trim()
  const bigOpt = { weight: 900, spacing: 1.02 }
  const [main] = sideCols(W, face, edge)
  const side = land && main.w >= W * 0.24
  const colX = side ? main.x : W / 2
  const colW = side ? Math.min(main.w * 0.94, W * 0.44) : W - edge * 2 - S * 0.02
  const bs = fitSize(ctx, big, numParam(v, 'bigSize', 0.18) * S, colW, bigOpt)
  const subSize = Math.max(minText(S), bs * 0.3)
  const gap = S * 0.035
  const textH = bs * 0.9 + (sub ? gap * 0.4 + subSize * 1.2 : 0)

  // 卡：宽 cw、高 0.56cw，转 tilt 后的外接高
  const cosT = Math.abs(Math.cos(tilt))
  const sinT = Math.abs(Math.sin(tilt))
  const boxH = (w: number): number => w * (0.56 * cosT + sinT)
  let cw = Math.min(numParam(v, 'cardW', 0.78) * S, colW / (cosT + 0.56 * sinT))
  let cardY: number
  let bigY: number
  let above = false
  if (side) {
    // 横屏：卡 + 粗字 + 小字一栏，放脸旁边，垂直居中
    cw *= Math.min(1, (H * 0.84 - textH - gap) / boxH(cw))
    const y0 = H / 2 - (boxH(cw) + gap + textH) / 2 + dy
    cardY = y0 + boxH(cw) / 2
    bigY = y0 + boxH(cw) + gap + bs * 0.45
  } else {
    // 竖屏：头顶上方放得下（抠像时可以压到头发后，人在卡前）就放上面，粗字在胸前；否则卡和字都在下巴以下
    const bandBottom = matted ? face.y + face.h * 0.15 : face.y - face.h * 0.12
    const regionTop = face.y + face.h + S * 0.04
    const room = H * 0.93 - regionTop
    const wAbove = Math.min(cw, (bandBottom - top) / (0.56 * cosT + sinT))
    if (wAbove >= Math.min(cw, W * 0.62)) {
      above = true
      cw = wAbove
      cardY = matted ? bandBottom - boxH(cw) / 2 : (top + bandBottom) / 2
      bigY = regionTop + Math.max(0, room - textH) * 0.3 + bs * 0.45 + dy
    } else {
      cw *= clamp((room - textH - gap) / boxH(cw), 0.5, 1)
      const y0 = regionTop + Math.max(0, room - (boxH(cw) + gap + textH)) * 0.35 + dy
      cardY = y0 + boxH(cw) / 2
      bigY = y0 + boxH(cw) + gap + bs * 0.45
    }
  }
  const ch = cw * 0.56

  const paintEdges = (): void => {
    if (!es) return
    const stroke = strParam(v, 'bgWordColor', 'rgba(46,139,132,0.55)')
    for (const [x, rot] of [
      [S * 0.025 + es * 0.55, -Math.PI / 2],
      [W - S * 0.025 - es * 0.55, Math.PI / 2]
    ]) {
      ctx.save()
      ctx.translate(x, H / 2)
      ctx.rotate(rot)
      drawRun(ctx, bgWord, 0, 0, es, 'center', { ...bgOpt, fill: 'rgba(0,0,0,0)', stroke, strokeW: Math.max(0.6, es * 0.016), reveal: clamp01(t / 0.5) })
      ctx.restore()
    }
  }
  const paintCard = (): void => {
    popAt(ctx, colX, cardY, popIn(t, 0, inSec), tilt, () => {
      const x = colX - cw / 2
      const y = cardY - ch / 2
      ctx.save()
      softShadow(ctx, 22 * k, 0.35)
      ctx.fillStyle = strParam(v, 'cardBg', '#2e8b84')
      ctx.fill(rrPath(x, y, cw, ch, 8 * k))
      ctx.restore()
      // 右 54% 放照片，左栏放标题（折行，放不下缩字）
      const inset = ch * 0.07
      photoCard(ctx, pict, x + cw * 0.46, y + inset, cw * 0.54 - inset, ch - inset * 2, { round: 6 * k, placeholder: '🥘' })
      const tw = cw * 0.46 - inset * 2
      const tt = wrapText(ctx, strParam(v, 'cardTitle', 'simpler. FEIJOADA'), ch * 0.17, tw, 3, S * 0.028, { weight: 800 })
      tt.lines.forEach((line, i) =>
        label(ctx, line, x + inset * 1.3, cardY + (i - (tt.lines.length - 1) / 2) * tt.size * 1.15, tt.size, '#ffffff', { weight: 800, align: 'left', maxW: tw })
      )
    })
  }
  // 抠像：竖排字（和头顶上方的卡）垫在人后
  const behind = matted
    ? paintBehindPerson(work, ctx, box, item, snap, () => {
      paintEdges()
      if (above) paintCard()
    })
    : false
  if (!behind) paintEdges()
  if (!(behind && above)) paintCard()

  ctx.save()
  softShadow(ctx, 14 * k, 0.3)
  drawRun(ctx, big, colX, bigY, bs, 'center', { ...bigOpt, fill: strParam(v, 'bigColor', '#e8447a'), stroke: '#ffffff', strokeW: bs * 0.055, reveal: clamp01((t - stagger) / 0.3) })
  ctx.restore()
  const sa = clamp01((t - stagger * 2 - 0.1) / 0.3)
  if (sub && sa > 0.01) {
    ctx.save()
    ctx.globalAlpha = sa
    label(ctx, sub, colX, bigY + bs * 0.45 + gap * 0.4 + subSize * 0.6, subSize, '#ffffff', {
      family: 'serif',
      weight: 600,
      italic: true,
      stroke: 'rgba(0,0,0,0.4)',
      strokeW: subSize * 0.08,
      maxW: colW
    })
    ctx.restore()
  }
}

// ── fx-wg-teacards 图卡+衬线标题 ─────────────────────────────────────

function wgTeaCards(work: HTMLCanvasElement, ctx: Ctx, box: Box, item: FxItem, v: MotionValues, tools: WgPackBTools): void {
  const { W, H, S, k, land } = frameOf(work)
  const t = timeOf(item)
  const inSec = Math.max(0.05, numParam(v, 'inSec', 0.32))
  const stagger = Math.max(0.02, numParam(v, 'stagger', 0.09))
  const snap = tools.snapshot('wg-packb-teacards', work)
  const picts = pictsOf(v, tools, ['img', 'img2', 'img3'])
  const names = ['White Tea', 'Green Tea', 'Black Tea'].map((def, i) => strParam(v, `tea${i + 1}`, def).trim())
  const titleColor = strParam(v, 'titleColor', '#a63a2b')
  const title = markup(strParam(v, 'title', '茶叶品种'))
  const en = plain(strParam(v, 'en', 'TYPES OF TEA').trim())
  const tOpt = { family: 'serif', weight: 900, spacing: 1.12 }
  const eOpt = { weight: 600, spacing: 1.5 }
  const top = topOf(H, S)
  const gap = S * 0.035

  // 图卡 / 标签 / 衬线大字 / 英文一栏：竖屏在上半整宽，横屏在右半；人像窗竖屏在下面、横屏在左半
  const colX = land ? W * 0.73 : W / 2
  const colW = land ? W * 0.44 : W * 0.88
  const layout = (f: number) => {
    const cw = Math.min(numParam(v, 'cardSize', 0.27) * S * f, (colW - gap * 2) / 3)
    const ch = cw * 1.38
    const ls = Math.max(minText(S), cw * 0.12)
    const ts = fitSize(ctx, title, numParam(v, 'titleSize', 0.16) * S * f, colW, tOpt)
    const es = en.length ? fitSize(ctx, en, Math.max(minText(S), ts * 0.22), colW, eOpt) : 0
    return { cw, ch, ls, ts, es, h: ch + gap * 0.4 + ls * 1.2 + gap * 1.2 + ts * 0.96 + (es ? gap * 0.5 + es * 1.2 : 0) }
  }
  let m = layout(1)
  // 竖屏人像窗至少留 40% 画高（脸能完整露出来）
  if (!land && H * 0.965 - top - m.h - gap < H * 0.4) m = layout(clamp((H * 0.565 - top - gap) / m.h, 0.6, 1))
  const y0 = land ? Math.max(top, H / 2 - m.h / 2) : top
  const cardY = y0 + m.ch / 2
  const labelY = y0 + m.ch + gap * 0.4 + m.ls * 0.6
  const titleY = labelY + m.ls * 0.6 + gap * 1.2 + m.ts * 0.48
  const enY = titleY + m.ts * 0.48 + gap * 0.5 + m.es * 0.6
  const winTop = y0 + m.h + gap
  const win: Box = land ? { x: W * 0.04, y: H * 0.07, w: W * 0.42, h: H * 0.86 } : { x: W * 0.06, y: winTop, w: W * 0.88, h: H * 0.965 - winTop }

  wgBackdrop(ctx, W, H, 'paper', strParam(v, 'bg', '#f7e6da'), '#fdf7f2', { ink: '#8a6a50', inkAlpha: 0.05 })
  // 人像窗：按脸取景，第一帧就在（94% → 100% 缓入）
  const u = easeOutCubic(t / inSec)
  popAt(ctx, win.x + win.w / 2, win.y + win.h / 2, lerp(0.94, 1, u), 0, () =>
    mediaCard(ctx, null, snap, item, box, win.x + win.w / 2, win.y + win.h / 2, win.w, win.h, {
      round: 22 * k,
      shadow: 26 * k,
      backing: '#ead8c8',
      faceFrac: 0.4,
      ...framingOf(v)
    })
  )
  picts.forEach((pict, i) => {
    const x = colX + (i - 1) * (m.cw + gap)
    const y = cardY + (i === 1 ? m.ch * 0.04 : 0)
    const s = popIn(t, 0.1 + i * stagger, inSec)
    popAt(ctx, x, y, s, (hash(i * 3.7) - 0.5) * 0.08, () =>
      photoCard(ctx, pict, x - m.cw / 2, y - m.ch / 2, m.cw, m.ch, { round: 6 * k, border: 5 * k, shadow: 16 * k, placeholder: '🍵' })
    )
    if (names[i] && s > 0.05) {
      ctx.save()
      ctx.globalAlpha = clamp01(s)
      label(ctx, names[i], x, labelY + (i === 1 ? m.ch * 0.04 : 0), m.ls, '#6b5444', { weight: 600, maxW: m.cw + gap * 0.8 })
      ctx.restore()
    }
  })
  drawRun(ctx, title, colX, titleY, m.ts, 'center', { ...tOpt, fill: titleColor, reveal: clamp01((t - 0.2) / 0.35) })
  if (m.es) {
    ctx.save()
    ctx.globalAlpha = 0.85 * clamp01((t - 0.35) / 0.3)
    drawRun(ctx, en, colX, enY, m.es, 'center', { ...eOpt, fill: titleColor })
    ctx.restore()
  }
}

// ── 入口 ──────────────────────────────────────────────────────────────

export function applyWgPackBWork(work: HTMLCanvasElement, ctx: Ctx, box: Box, effects: FxItem[], tools: WgPackBTools): void {
  for (const item of effects) {
    if (!WG_PACKB_IDS.has(item.id)) continue
    const v = tools.values(item)
    ctx.save()
    try {
      if (item.id === 'fx-wg-pillstack') wgPillStack(work, ctx, box, item, v, tools)
      else if (item.id === 'fx-wg-storycards') wgStoryCards(work, ctx, box, item, v, tools)
      else if (item.id === 'fx-wg-whitecircle') wgWhiteCircle(work, ctx, box, item, v, tools)
      else if (item.id === 'fx-wg-routine') wgRoutine(work, ctx, box, item, v, tools)
      else if (item.id === 'fx-wg-luxstrip') wgLuxStrip(work, ctx, box, item, v, tools)
      else if (item.id === 'fx-wg-magcard') wgMagCard(work, ctx, box, item, v, tools)
      else if (item.id === 'fx-wg-teacards') wgTeaCards(work, ctx, box, item, v, tools)
    } finally {
      ctx.restore()
    }
  }
}

// ── 面板缩略图 ────────────────────────────────────────────────────────

export function paintWgPackBThumb(ctx: Ctx, id: string, width: number, height: number): boolean {
  if (!WG_PACKB_IDS.has(id)) return false
  const cx = width / 2
  const cy = height / 2
  const s = Math.min(width, height)
  const txt = (text: string, x: number, y: number, size: number, fill: string, o: FontOpt & { spacing?: number; stroke?: string; strokeW?: number } = {}): void => {
    drawRun(ctx, markup(text), x, y, size, 'center', { ...o, fill })
  }
  // 人物剪影（头 + 肩）
  const person = (x: number, y: number, r: number, color: string): void => {
    ctx.fillStyle = color
    ctx.fill(circlePath(x, y, r))
    ctx.fill(rrPath(x - r * 1.9, y + r * 1.25, r * 3.8, r * 2.6, r * 1.3))
  }
  const tile = (x: number, y: number, w: number, h: number, fill: string, border: number): void => {
    ctx.fillStyle = '#ffffff'
    ctx.fill(rrPath(x - w / 2 - border, y - h / 2 - border, w + border * 2, h + border * 2, s * 0.012))
    ctx.fillStyle = fill
    ctx.fillRect(x - w / 2, y - h / 2, w, h)
  }
  if (id === 'fx-wg-pillstack') {
    wgBackdrop(ctx, width, height, 'gradient', '#6f5b52', '#e8722a')
    person(cx, cy - s * 0.3, s * 0.1, 'rgba(255,230,210,0.55)')
    txt('the benefits', cx, cy - s * 0.04, s * 0.09, '#ffffff', { weight: 500 })
    for (let i = 0; i < 3; i += 1) {
      const y = cy + s * (0.1 + i * 0.12)
      ctx.fillStyle = '#fff4ea'
      ctx.fill(rrPath(cx - s * 0.3, y - s * 0.045, s * 0.6, s * 0.09, s * 0.045))
      txt(['SOUND EFFECTS', 'RAW FILES', 'TEMPLATES'][i], cx, y, s * 0.045, '#c8321f', { weight: 800 })
    }
  } else if (id === 'fx-wg-storycards') {
    wgBackdrop(ctx, width, height, 'gradient', '#56606e', '#262b33')
    person(cx, cy + s * 0.02, s * 0.1, '#8d97a6')
    for (const i of [0, 2, 1]) {
      const w = s * (i === 1 ? 0.15 : 0.13)
      const h = (w * 16) / 9
      ctx.save()
      ctx.translate(cx + (i - 1) * s * 0.16, cy - s * 0.27 + Math.abs(i - 1) * s * 0.02)
      ctx.rotate((i - 1) * 0.12)
      ctx.fillStyle = '#141414'
      ctx.fill(rrPath(-w / 2, -h / 2, w, h, w * 0.14))
      ctx.fillStyle = ['#3a2f8c', '#e8a44a', '#2e8b84'][i]
      ctx.fill(rrPath(-w / 2 + s * 0.008, -h / 2 + s * 0.008, w - s * 0.016, h - s * 0.016, w * 0.1))
      ctx.restore()
    }
    txt('create', cx - s * 0.1, cy + s * 0.25, s * 0.08, '#ffffff', { weight: 600 })
    txt('YOUR', cx + s * 0.03, cy + s * 0.36, s * 0.15, '#d4a94f', { family: 'serif', weight: 800, italic: true })
  } else if (id === 'fx-wg-whitecircle') {
    ctx.fillStyle = '#0a0a0a'
    ctx.fillRect(0, 0, width, height)
    ctx.fillStyle = '#ffffff'
    ctx.fill(circlePath(cx, cy + s * 0.1, s * 0.28))
    ctx.save()
    ctx.clip(circlePath(cx, cy + s * 0.1, s * 0.255))
    ctx.fillStyle = '#9a9a9a'
    ctx.fillRect(0, 0, width, height)
    person(cx, cy + s * 0.04, s * 0.09, '#4a4a4a')
    ctx.restore()
    const lw = s * 0.5
    const lh = s * 0.13
    const ly = cy - s * 0.33
    ctx.strokeStyle = '#ffffff'
    ctx.lineWidth = Math.max(1, s * 0.006)
    ctx.strokeRect(cx - lw / 2, ly - lh / 2, lw, lh)
    txt('full black', cx, ly, s * 0.085, '#ffffff', { family: 'serif', weight: 600, italic: true })
  } else if (id === 'fx-wg-routine') {
    wgBackdrop(ctx, width, height, 'gradient', '#4a3a2e', '#1f1914')
    person(cx, cy - s * 0.28, s * 0.1, '#7a6352')
    txt('ROUTINE', cx, cy + s * 0.02, s * 0.15, '#f2e4cc')
    ctx.fillStyle = 'rgba(255,255,255,0.25)'
    ctx.fill(rrPath(cx - s * 0.36, cy + s * 0.14, s * 0.72, s * 0.22, s * 0.03))
    for (let i = 0; i < 4; i += 1) tile(cx + (i - 1.5) * s * 0.17, cy + s * 0.25, s * 0.13, s * 0.16, ['#7b8fa8', '#c98f7a', '#8aa07a', '#a08cc0'][i], s * 0.006)
  } else if (id === 'fx-wg-luxstrip') {
    wgBackdrop(ctx, width, height, 'gradient', '#9a948c', '#55504a')
    person(cx, cy - s * 0.3, s * 0.1, '#d9d2c8')
    for (let i = 0; i < 4; i += 1) tile(cx + (i - 1.5) * s * 0.2, cy + s * 0.04, s * 0.16, s * 0.12, ['#7d93a8', '#a89a7d', '#8aa38a', '#b08a8a'][i], s * 0.006)
    txt('LUXURY', cx, cy + s * 0.27, s * 0.2, '#ffffff')
    ctx.save()
    ctx.translate(cx + s * 0.12, cy + s * 0.33)
    ctx.rotate(-0.08)
    txt('home', 0, 0, s * 0.07, '#f06a8a', { family: 'serif', weight: 600, italic: true })
    ctx.restore()
  } else if (id === 'fx-wg-magcard') {
    wgBackdrop(ctx, width, height, 'gradient', '#f7efe2', '#efd9c4')
    for (const [x, rot] of [
      [s * 0.07, -Math.PI / 2],
      [width - s * 0.07, Math.PI / 2]
    ]) {
      ctx.save()
      ctx.translate(x, cy)
      ctx.rotate(rot)
      drawRun(ctx, plain('SAUCE MENU'), 0, 0, s * 0.1, 'center', { weight: 900, fill: 'rgba(0,0,0,0)', stroke: 'rgba(46,139,132,0.6)', strokeW: s * 0.004 })
      ctx.restore()
    }
    ctx.save()
    ctx.translate(cx, cy - s * 0.12)
    ctx.rotate(-0.09)
    ctx.fillStyle = '#2e8b84'
    ctx.fill(rrPath(-s * 0.3, -s * 0.17, s * 0.6, s * 0.34, s * 0.02))
    ctx.fillStyle = '#c87b4a'
    ctx.fillRect(-s * 0.02, -s * 0.14, s * 0.29, s * 0.28)
    drawRun(ctx, plain('simpler.'), -s * 0.16, 0, s * 0.05, 'center', { weight: 800, fill: '#ffffff' })
    ctx.restore()
    txt('HEALTHY', cx, cy + s * 0.26, s * 0.17, '#e8447a', { stroke: '#ffffff', strokeW: s * 0.01 })
  } else {
    wgBackdrop(ctx, width, height, 'gradient', '#f7e6da', '#fdf7f2')
    for (let i = 0; i < 3; i += 1) tile(cx + (i - 1) * s * 0.22, cy - s * 0.33, s * 0.17, s * 0.2, ['#b9c7a0', '#7f9b6a', '#6b4a3a'][i], s * 0.008)
    txt('茶叶品种', cx, cy - s * 0.1, s * 0.15, '#a63a2b', { family: 'serif', weight: 900, spacing: 1.1 })
    txt('TYPES OF TEA', cx, cy + s * 0.02, s * 0.05, '#a63a2b', { weight: 600, spacing: 1.5 })
    const win = rrPath(cx - s * 0.4, cy + s * 0.1, s * 0.8, s * 0.38, s * 0.04)
    ctx.fillStyle = '#ead8c8'
    ctx.fill(win)
    ctx.save()
    ctx.clip(win)
    person(cx, cy + s * 0.24, s * 0.08, '#b89a86')
    ctx.restore()
  }
  return true
}
