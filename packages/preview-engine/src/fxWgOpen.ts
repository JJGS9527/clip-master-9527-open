import { withPaintObjects } from './paintObjects'
/**
 * 网感口播包装·第三辑：开场黄金三秒与空间招式（学自剪辑博主「Z嗯」教程的逐招复刻）。
 * 都在 work 阶段改写本层画面，预览与导出同一条管线。排版按人脸框（AppliedEffect.face，没有就按口播构图猜）避让 / 对准，
 * 本层是抠像（透明底人像）时背景和字垫到人身后。
 *
 * - fx-wg-noteburst 彩色便签：牛皮纸撕片标题在头顶 + 彩色便签方块在下巴以下逐个弹出；抠像时黑网格垫在人后（「黄金三秒 都得给我留」）
 * - fx-wg-surprise 出其不意跳窗：对准人脸的窗口按节拍在 大圆 / 小方 / 胶囊 / 全屏 间跳变，窗外压暗，窗口四角压大字
 * - fx-wg-shrinkcircle 蒙版缩圈开篇：粉色虚线圆从全屏缩到人脸 + 弧形字 + 下方黄字标题 + 麦克风贴纸；横屏整组按高度缩
 * - fx-wg-titlesplit 大标题+副标题：黄大字砸落（抠像时藏到头后）+ 红感叹号 + 胸前白字副标题
 * - fx-wg-arcmark 虚线圈焦点：脸上套流动虚线圈、圈外压暗 + 文字沿弧逐字 + 黄色小标签
 * - fx-wg-textdepth 多层错落字：大小 / 颜色 / 角度不一的词绕着人摆开（抠像时垫在人后），营造多层次
 * - fx-wg-stickercut 贴纸抠像+撕纸道具：白描边贴纸人 + 撕纸色块 + 人后大字 + 喇叭闪电道具（「分层加入 空间效果立刻拉满」）
 * - fx-wg-endcard 片尾关注卡：渐变圆环 logo + 角标「+」翻成「✓」+ 感谢关注 + 底部小标签
 */

import { boolParam, numParam, strParam, type MotionValues } from './motionParams'
import { rrPath } from './fxZen'
import {
  B,
  C,
  R,
  T,
  circlePath,
  clamp,
  clamp01,
  drawArc,
  drawRun,
  easeOutBack,
  easeOutCubic,
  emoji,
  faceRect,
  fitSize,
  frameOf,
  hash,
  isMatted,
  label,
  lerp,
  listOf,
  markup,
  paintBehindPerson,
  plain,
  runWidth,
  sec,
  timeOf,
  tornPath,
  wgBackdrop,
  type Box,
  type Ctx,
  type FxItem,
  type WgEffectDef
} from './fxWgKit'

export interface WgOpenTools {
  values: (item: FxItem) => MotionValues
  snapshot: (slot: string, work: HTMLCanvasElement) => HTMLCanvasElement | null
}

export const WG_OPEN_ASSETS: WgEffectDef[] = [
  {
    id: 'fx-wg-noteburst',
    name: '彩色便签（黄金三秒爆点）',
    category: 'wanggan',
    durationFrames: 150,
    params: [
      T('title', '顶部撕片标题', '黄金三秒'),
      T('notes', '便签字（| 分隔）', '都|得|给|我|留'),
      R('noteSize', '便签边长上限（短边比例，一排放不下自动缩）', 'look', 0.05, 0.3, 0.002, 0.16),
      R('y', '便签中心·垂直（至少在下巴以下）', 'transform', 0.1, 0.95, 0.005, 0.64),
      R('tilt', '便签最大旋转', 'look', 0, 30, 0.5, 9, '°'),
      R('titleSize', '标题字号（短边比例）', 'look', 0.04, 0.2, 0.002, 0.1),
      R('titleY', '标题条垂直位置（在头顶以上）', 'transform', 0.02, 0.5, 0.005, 0.1),
      C('paperColor', '撕片颜色', '#c8a87e'),
      C('titleColor', '标题颜色', '#2c2318'),
      C('stroke', '便签字描边', '#111111'),
      B('grid', '抠像时人后垫黑网格', 'look', true),
      R('bgDim', '没抠像时本层亮度', 'look', 0.3, 1, 0.01, 0.82),
      sec(R('stagger', '逐个弹出间隔', 'anim', 0.02, 1, 0.01, 0.08)),
      sec(R('inSec', '弹出时长', 'anim', 0.05, 2, 0.05, 0.32))
    ]
  },
  {
    id: 'fx-wg-surprise',
    name: '出其不意跳窗（按节奏换窗口）',
    category: 'wanggan',
    durationFrames: 150,
    params: [
      T('corners', '四角大字（| 四段）', '出|其|不|意'),
      R('winSize', '窗口大小（脸的倍数）', 'transform', 0.8, 3, 0.01, 1.6),
      sec(R('beatSec', '跳变间隔', 'anim', 0.15, 3, 0.05, 0.7)),
      R('dim', '窗口外压暗', 'look', 0, 1, 0.01, 0.62),
      C('borderColor', '窗口描边', '#ffffff'),
      R('borderWidth', '描边宽（px@1080）', 'look', 0, 60, 1, 10),
      R('cornerSize', '四角字大小（短边比例）', 'look', 0.05, 0.3, 0.002, 0.17),
      C('color', '四角字颜色', '#ffd400'),
      C('stroke', '四角字描边', '#111111'),
      R('strokeWidth', '四角字描边宽（px@1080）', 'look', 0, 40, 0.5, 12),
      sec(R('inSec', '入场时长', 'anim', 0.05, 2, 0.05, 0.3))
    ]
  },
  {
    id: 'fx-wg-shrinkcircle',
    name: '蒙版缩圈开篇（粉虚线圆）',
    category: 'wanggan',
    durationFrames: 150,
    params: [
      T('arcText', '弧形字（**字**=强调色）', '蒙版缩小'),
      T('title', '下方大标题', '开篇主题'),
      T('props', '底部道具（| 分隔 emoji）', '🎙|✨|🎙'),
      R('size', '圆直径（短边比例）', 'transform', 0.15, 1, 0.005, 0.6),
      C('ringColor', '虚线圆颜色', '#ff4d8d'),
      R('ringWidth', '虚线粗细（px@1080）', 'look', 1, 30, 0.5, 7),
      R('arcSize', '弧形字大小（短边比例）', 'look', 0.02, 0.16, 0.002, 0.075),
      R('titleSize', '大标题字号（短边比例）', 'look', 0.04, 0.25, 0.002, 0.14),
      C('titleColor', '大标题颜色', '#ffd400'),
      C('titleStroke', '大标题描边', '#111111'),
      R('propSize', '道具大小（短边比例）', 'look', 0.02, 0.25, 0.002, 0.1),
      sec(R('inSec', '缩圈时长', 'anim', 0.1, 3, 0.05, 0.5)),
      sec(R('stagger', '道具间隔', 'anim', 0.02, 1, 0.01, 0.09)),
      R('flow', '虚线流动速度', 'anim', 0, 4, 0.05, 0.6),
      B('dim', '圈外压暗', 'look', true)
    ]
  },
  {
    id: 'fx-wg-titlesplit',
    name: '大标题+抠像副标题',
    category: 'wanggan',
    durationFrames: 150,
    params: [
      T('title', '顶部大标题', '大标题'),
      T('sub', '胸前副标题', '抠像阐述副标题'),
      R('titleSize', '大标题字号上限（短边比例）', 'look', 0.05, 0.35, 0.002, 0.2),
      R('subSize', '副标题字号（短边比例）', 'look', 0.02, 0.14, 0.002, 0.075),
      C('titleColor', '大标题颜色', '#ffd400'),
      C('titleStroke', '大标题描边', '#111111'),
      C('subColor', '副标题颜色', '#ffffff'),
      C('subStroke', '副标题描边', '#111111'),
      B('bar', '副标题垫深色底条', 'look', false),
      C('barColor', '副标题底条颜色', 'rgba(0,0,0,0.55)'),
      B('exclaim', '红色感叹号贴纸', 'look', true),
      R('subY', '副标题垂直位置', 'transform', 0.5, 0.98, 0.005, 0.8),
      R('bgDim', '没抠像时本层亮度', 'look', 0, 1, 0.01, 0.85),
      sec(R('inSec', '入场时长', 'anim', 0.05, 2, 0.05, 0.3)),
      sec(R('stagger', '逐字间隔', 'anim', 0, 0.5, 0.01, 0.05))
    ]
  },
  {
    id: 'fx-wg-arcmark',
    name: '虚线圈焦点+弧形字',
    category: 'wanggan',
    durationFrames: 150,
    params: [
      T('arcText', '弧形字（**字**=强调色）', '画面瞬间流动**起**来'),
      T('label', '圈旁小标签', '视觉焦点'),
      R('size', '圆直径（短边比例，至少盖住脸）', 'transform', 0.15, 1, 0.005, 0.56),
      C('ringColor', '虚线圆颜色', '#ffffff'),
      R('ringWidth', '虚线粗细（px@1080）', 'look', 1, 30, 0.5, 6),
      R('flow', '虚线流动速度', 'anim', 0, 4, 0.05, 0.8),
      R('arcSize', '弧形字大小（短边比例）', 'look', 0.02, 0.16, 0.002, 0.066),
      C('color', '弧形字颜色', '#ffffff'),
      C('accent', '强调色 / 标签底色', '#ffd400'),
      C('stroke', '字描边', '#111111'),
      R('strokeWidth', '字描边（px@1080）', 'look', 0, 30, 0.5, 7),
      R('zoom', '圈内放大（抠像时不放大）', 'transform', 1, 2.5, 0.01, 1.12),
      R('bgDim', '圈外亮度（1 = 不动）', 'look', 0, 1, 0.01, 0.55),
      sec(R('inSec', '入场时长', 'anim', 0.05, 2, 0.05, 0.35)),
      sec(R('letterStagger', '弧形字逐字间隔', 'anim', 0, 0.4, 0.01, 0.05))
    ]
  },
  {
    id: 'fx-wg-textdepth',
    name: '多层错落字（营造多层次）',
    category: 'wanggan',
    durationFrames: 150,
    params: [
      T('words', '词（| 分隔，2–6）', '营造|多|层次|视觉'),
      R('sizeMax', '首词字号（短边比例）', 'look', 0.05, 0.4, 0.002, 0.22),
      R('sizeMin', '末词字号（短边比例）', 'look', 0.02, 0.3, 0.002, 0.12),
      R('tilt', '最大旋转', 'look', 0, 40, 0.5, 10, '°'),
      C('color1', '词色 1', '#ffd400'),
      C('color2', '词色 2', '#ff4d8d'),
      C('color3', '词色 3', '#ffffff'),
      C('stroke', '字描边', '#111111'),
      R('strokeWidth', '字描边（px@1080）', 'look', 0, 40, 0.5, 10),
      R('bgDim', '没抠像时本层亮度', 'look', 0, 1, 0.01, 0.8),
      sec(R('stagger', '逐词滑入间隔', 'anim', 0.02, 1, 0.01, 0.11)),
      sec(R('inSec', '滑入时长', 'anim', 0.05, 2, 0.05, 0.32))
    ]
  },
  {
    id: 'fx-wg-stickercut',
    name: '贴纸抠像+撕纸道具（分层加入）',
    category: 'wanggan',
    durationFrames: 150,
    params: [
      T('word', '大字（抠像时在人后，可空）', '空间效果'),
      T('props', '道具（| 分隔 emoji）', '📢|⚡'),
      C('strip1', '撕纸色块 1', '#2c4a6e'),
      C('strip2', '撕纸色块 2', '#3e5641'),
      C('accent', '点缀色块', '#7a2e2e'),
      R('outlineW', '贴纸白边宽（px@1080）', 'look', 0, 60, 1, 14),
      C('outlineColor', '贴纸边颜色', '#ffffff'),
      R('propSize', '道具大小（短边比例）', 'look', 0.02, 0.3, 0.002, 0.12),
      R('wordSize', '大字字号上限（短边比例）', 'look', 0.04, 0.3, 0.002, 0.18),
      C('wordColor', '大字颜色', '#ffd400'),
      C('wordStroke', '大字描边', '#111111'),
      R('tilt', '撕纸条旋转', 'look', -40, 40, 0.5, -10, '°'),
      R('bgDim', '没抠像时本层亮度', 'look', 0, 1, 0.01, 0.78),
      sec(R('inSec', '入场时长', 'anim', 0.05, 2, 0.05, 0.32)),
      sec(R('stagger', '逐个间隔', 'anim', 0.02, 1, 0.01, 0.09))
    ]
  },
  {
    id: 'fx-wg-endcard',
    name: '片尾关注卡（logo + 感谢关注）',
    category: 'wanggan',
    durationFrames: 150,
    params: [
      T('logoText', 'logo 字母', 'Z'),
      T('sub', '下方文字', '感谢关注'),
      T('tags', '底部小标签（| 分隔，可空）', '点赞|收藏|关注'),
      R('logoSize', 'logo 直径（短边比例）', 'transform', 0.1, 0.9, 0.005, 0.44),
      R('cy', '整组中心·垂直', 'transform', 0.2, 0.8, 0.005, 0.5),
      C('ringColor', '圆环颜色', '#4a5fd0'),
      C('ringColor2', '圆环渐变尾色', '#7b5cf0'),
      C('faceColor', '内圆颜色', '#101018'),
      C('letterColor', '字母颜色', '#ffffff'),
      C('subColor', '文字颜色', '#ffffff'),
      R('subSize', '文字字号（短边比例）', 'look', 0.02, 0.14, 0.002, 0.09),
      C('checkColor', '角标颜色', '#ff4d8d'),
      B('grid', '黑网格底', 'look', true),
      sec(R('inSec', '入场时长', 'anim', 0.05, 2, 0.05, 0.4))
    ]
  }
]

export const WG_OPEN_IDS: ReadonlySet<string> = new Set(WG_OPEN_ASSETS.map((item) => item.id))

const NOTE_COLORS = ['#c84b8a', '#ffd400', '#d32f2f', '#7b4bc8', '#2e9e4f', '#e8912e']

// ── 本辑小工具 ────────────────────────────────────────────────────────

/** 本层整体压暗（没抠像时给前景字让出对比度） */
function dimLayer(ctx: Ctx, snap: HTMLCanvasElement | null, W: number, H: number, dim: number): void {
  if (!snap || dim >= 0.999) return
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.clearRect(0, 0, W, H)
  ctx.filter = `brightness(${clamp01(dim).toFixed(3)})`
  ctx.drawImage(snap, 0, 0)
  ctx.restore()
}

/**
 * 聚光：窗口外压暗 dark（0..1）、窗口里原样清晰（可绕 zx,zy 放大）。
 * 本层是抠像时也成立：压暗用整屏半透明黑（连下层背景一起压），窗口里先擦掉黑再画人，下层原画面透上来。
 */
function spotlight(ctx: Ctx, snap: HTMLCanvasElement, W: number, H: number, path: Path2D | null, dark: number, zoom = 1, zx = 0, zy = 0): void {
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.clearRect(0, 0, W, H)
  if (!path || dark <= 0.001) {
    ctx.drawImage(snap, 0, 0)
    if (!path) {
      ctx.restore()
      return
    }
  } else {
    const d = clamp01(dark)
    ctx.fillStyle = `rgba(6,8,14,${d.toFixed(3)})`
    ctx.fillRect(0, 0, W, H)
    ctx.filter = `brightness(${(1 - d).toFixed(3)})`
    ctx.drawImage(snap, 0, 0)
    ctx.filter = 'none'
  }
  ctx.clip(path)
  ctx.clearRect(0, 0, W, H)
  if (zoom !== 1) {
    ctx.translate(zx, zy)
    ctx.scale(zoom, zoom)
    ctx.translate(-zx, -zy)
  }
  ctx.drawImage(snap, 0, 0)
  ctx.restore()
}

/** 流动虚线圆 */
function dashedRing(ctx: Ctx, cx: number, cy: number, r: number, color: string, width: number, k: number, offset: number): void {
  ctx.save()
  ctx.strokeStyle = color
  ctx.lineWidth = width
  ctx.setLineDash([22 * k, 13 * k])
  ctx.lineDashOffset = offset
  ctx.stroke(circlePath(cx, cy, r))
  ctx.restore()
}

/** 白边贴纸轮廓：把快照染色按 8 方向各画一遍当底，本体由调用方随后画 */
function stickerRim(ctx: Ctx, snap: HTMLCanvasElement, outlineW: number, color: string): void {
  if (outlineW <= 0.5) return
  const step = Math.max(1, Math.round(outlineW))
  const tint = document.createElement('canvas')
  tint.width = snap.width
  tint.height = snap.height
  const t = tint.getContext('2d')
  if (!t) return
  t.drawImage(snap, 0, 0)
  t.globalCompositeOperation = 'source-in'
  t.fillStyle = color
  t.fillRect(0, 0, tint.width, tint.height)
  for (const [dx, dy] of [
    [-1, 0],
    [1, 0],
    [0, -1],
    [0, 1],
    [-0.7, -0.7],
    [0.7, -0.7],
    [-0.7, 0.7],
    [0.7, 0.7]
  ])
    ctx.drawImage(tint, dx * step, dy * step)
}

/** 红色感叹号贴纸（白边），size = 高 */
function exclaim(ctx: Ctx, x: number, y: number, size: number, rot: number): void {
  if (size < 2) return
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(rot)
  const bar = new Path2D()
  bar.moveTo(-size * 0.15, -size * 0.5)
  bar.lineTo(size * 0.15, -size * 0.5)
  bar.lineTo(size * 0.07, size * 0.18)
  bar.lineTo(-size * 0.07, size * 0.18)
  bar.closePath()
  bar.moveTo(size * 0.11, size * 0.38)
  bar.arc(0, size * 0.38, size * 0.11, 0, Math.PI * 2)
  ctx.lineJoin = 'round'
  ctx.strokeStyle = '#ffffff'
  ctx.lineWidth = size * 0.1
  ctx.stroke(bar)
  ctx.fillStyle = '#ff2a2a'
  ctx.fill(bar)
  ctx.restore()
}

// ── fx-wg-noteburst 彩色便签 ─────────────────────────────────────────

function wgNoteBurst(work: HTMLCanvasElement, ctx: Ctx, box: Box, item: FxItem, v: MotionValues, tools: WgOpenTools): void {
  const { W, H, S, k } = frameOf(work)
  const t = timeOf(item)
  const inSec = Math.max(0.05, numParam(v, 'inSec', 0.32))
  const stagger = Math.max(0.02, numParam(v, 'stagger', 0.08))
  const snap = tools.snapshot('wg-open-noteburst', work)
  const face = faceRect(item, box, snap)
  // 抠像：黑网格垫在人身后；没抠像：口播照常露出来、稍压暗，便签和标题压在脸外
  paintBehindPerson(work, ctx, box, item, snap, (matted) => {
    if (!matted) dimLayer(ctx, snap, W, H, numParam(v, 'bgDim', 0.82))
    else if (boolParam(v, 'grid', true)) wgBackdrop(ctx, W, H, 'grid', '#141414', '#0b0b0d')
  })

  // 牛皮纸撕片标题条（头顶以上）
  const title = markup(strParam(v, 'title', '黄金三秒').trim())
  if (title.length) {
    const size = fitSize(ctx, title, numParam(v, 'titleSize', 0.1) * S, W * 0.72, { spacing: 1.08 })
    const barW = runWidth(ctx, title, size, { spacing: 1.08 }) + size * 1.6
    const barH = size * 1.75
    const ty = Math.min(clamp(numParam(v, 'titleY', 0.1) * H, barH * 0.6, H - barH), Math.max(barH * 0.6, face.y - barH * 0.6))
    const pop = easeOutBack(clamp01(t / 0.3))
    if (pop > 0.04) {
      ctx.save()
      ctx.translate(W / 2, ty)
      ctx.rotate(-0.03)
      ctx.scale(pop, pop)
      ctx.save()
      ctx.shadowColor = 'rgba(0,0,0,0.35)'
      ctx.shadowBlur = 18 * k
      ctx.shadowOffsetY = 8 * k
      ctx.fillStyle = strParam(v, 'paperColor', '#c8a87e')
      ctx.fill(tornPath(-barW / 2, -barH / 2, barW, barH, 5, 8 * k))
      ctx.restore()
      drawRun(ctx, title, 0, 0, size, 'center', { fill: strParam(v, 'titleColor', '#2c2318'), spacing: 1.08, reveal: clamp01(t / 0.3) })
      ctx.restore()
    }
  }

  // 便签：一排放得下就一排（最多 5 个一排），整块放在下巴以下
  const notes = listOf(strParam(v, 'notes', '都|得|给|我|留')).slice(0, 8)
  if (!notes.length) return
  const perRow = notes.length <= 5 ? notes.length : Math.ceil(notes.length / 2)
  const rows = Math.ceil(notes.length / perRow)
  const size = Math.min(numParam(v, 'noteSize', 0.16) * S, (W * 0.92) / (perRow * 1.18))
  const gapY = size * 1.25
  const cy = clamp(Math.max(numParam(v, 'y', 0.64) * H, face.y + face.h + size * 0.7), size * 0.7, H * 0.97 - (rows - 1) * gapY - size / 2)
  const maxTilt = (numParam(v, 'tilt', 9) * Math.PI) / 180
  notes.forEach((note, i) => {
    const age = t - 0.12 - i * stagger
    const pop = age <= 0 ? 0 : easeOutBack(clamp01(age / inSec))
    if (pop <= 0.04) return
    const row = Math.floor(i / perRow)
    const col = i % perRow
    const rowCount = Math.min(perRow, notes.length - row * perRow)
    const x = W / 2 + (col - (rowCount - 1) / 2) * size * 1.18
    const y = cy + row * gapY + (hash(i * 4.1) - 0.5) * size * 0.16
    ctx.save()
    ctx.translate(x, y)
    ctx.rotate((hash(i * 9.3) - 0.5) * 2 * maxTilt + Math.sin(t * 2.1 + i) * 0.012)
    ctx.scale(pop, pop)
    ctx.save()
    ctx.shadowColor = 'rgba(0,0,0,0.35)'
    ctx.shadowBlur = 14 * k
    ctx.shadowOffsetY = 6 * k
    ctx.fillStyle = NOTE_COLORS[i % NOTE_COLORS.length]
    ctx.fill(rrPath(-size / 2, -size / 2, size, size, size * 0.1))
    ctx.restore()
    const chars = markup(note)
    drawRun(ctx, chars, 0, 0, fitSize(ctx, chars, size * 0.6, size * 0.84), 'center', {
      fill: '#ffffff',
      stroke: strParam(v, 'stroke', '#111111'),
      strokeW: size * 0.055
    })
    ctx.restore()
  })
}

// ── fx-wg-surprise 出其不意跳窗 ──────────────────────────────────────

function wgSurprise(work: HTMLCanvasElement, ctx: Ctx, box: Box, item: FxItem, v: MotionValues, tools: WgOpenTools): void {
  const { W, H, S, k } = frameOf(work)
  const t = timeOf(item)
  const inSec = Math.max(0.05, numParam(v, 'inSec', 0.3))
  const beat = Math.max(0.15, numParam(v, 'beatSec', 0.7))
  const snap = tools.snapshot('wg-open-surprise', work)
  if (!snap) return
  const face = faceRect(item, box, snap)
  const cx = face.x + face.w / 2
  const cy = face.y + face.h * 0.55
  const big = Math.max(face.w, face.h) * numParam(v, 'winSize', 1.6)

  // 入场：窗口从全屏收到大圆；之后按节拍 大圆 → 小方 → 胶囊 → 全屏 … 跳变
  let path: Path2D | null = null
  let ww = big
  let wh = big
  if (t < inSec) {
    ww = wh = lerp(Math.hypot(W, H), big, easeOutCubic(t / inSec))
    path = circlePath(cx, cy, ww / 2)
  } else {
    const step = Math.floor((t - inSec) / beat) % 4
    if (step === 0) path = circlePath(cx, cy, big / 2)
    else if (step === 1) {
      ww = big * 0.74
      wh = ww * 1.14
      path = rrPath(cx - ww / 2, cy - wh / 2, ww, wh, 14 * k)
    } else if (step === 2) {
      ww = big * 0.8
      path = rrPath(cx - ww / 2, cy - wh / 2, ww, wh, ww / 2)
    }
  }
  spotlight(ctx, snap, W, H, path, numParam(v, 'dim', 0.62))
  const bw = numParam(v, 'borderWidth', 10) * k
  if (path && bw > 0.5) {
    ctx.strokeStyle = strParam(v, 'borderColor', '#ffffff')
    ctx.lineWidth = bw
    ctx.stroke(path)
  }

  // 四角大字：压在大圆外接方框的四个角上（夹在画面里）
  const corners = listOf(strParam(v, 'corners', '出|其|不|意')).slice(0, 4)
  const cs = numParam(v, 'cornerSize', 0.17) * S
  const hx = big / 2
  const slots: Array<[number, number]> = [
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1]
  ]
  corners.forEach((word, i) => {
    const pop = easeOutBack(clamp01((t - 0.12 - i * 0.07) / 0.28))
    if (pop <= 0.04) return
    const chars = markup(word)
    const size = fitSize(ctx, chars, cs, W * 0.4)
    const half = runWidth(ctx, chars, size) / 2
    const [sx, sy] = slots[i]
    const x = clamp(cx + sx * (hx - size * 0.1), half + S * 0.03, W - half - S * 0.03)
    const y = clamp(cy + sy * (hx - size * 0.2), size * 0.62, H - size * 0.62)
    drawRun(ctx, chars, x, y, size, 'center', {
      fill: strParam(v, 'color', '#ffd400'),
      stroke: strParam(v, 'stroke', '#111111'),
      strokeW: numParam(v, 'strokeWidth', 12) * k,
      pop: () => pop
    })
  })
}

// ── fx-wg-shrinkcircle 蒙版缩圈开篇 ──────────────────────────────────

function wgShrinkCircle(work: HTMLCanvasElement, ctx: Ctx, box: Box, item: FxItem, v: MotionValues, tools: WgOpenTools): void {
  const { W, H, S, k, land } = frameOf(work)
  const t = timeOf(item)
  const snap = tools.snapshot('wg-open-shrinkcircle', work)
  if (!snap) return
  const u = easeOutCubic(t / Math.max(0.1, numParam(v, 'inSec', 0.5)))
  const face = faceRect(item, box, snap)

  // 整组（弧形字 + 圆 + 标题 + 道具）放不下画面高就一起缩；圆心尽量对准脸
  const arc = markup(strParam(v, 'arcText', '蒙版缩小'))
  const title = markup(strParam(v, 'title', '开篇主题'))
  const props = listOf(strParam(v, 'props', '🎙|✨|🎙')).slice(0, 5)
  let d = Math.max(numParam(v, 'size', 0.6) * S, face.h * 1.25)
  let arcSize = numParam(v, 'arcSize', 0.075) * S
  let titleSize = fitSize(ctx, title, numParam(v, 'titleSize', 0.14) * S, W * 0.9)
  let propSize = numParam(v, 'propSize', 0.1) * S
  // 横屏：道具挂在圆左右两侧（不另占一行），整组底边让出字幕区
  const propRow = !land && props.length > 0
  const bottom = land ? H * 0.86 : H * 0.97
  const total = (): number => (arc.length ? arcSize * 2.1 : 0) + d + (title.length ? titleSize * 1.55 : 0) + (propRow ? propSize * 1.3 : 0)
  const fit = Math.min(1, (bottom - H * 0.03) / total())
  d *= fit
  arcSize *= fit
  titleSize *= fit
  propSize *= fit
  const above = arc.length ? arcSize * 2.1 : 0
  const below = total() - above - d
  const cx = clamp(face.x + face.w / 2, d / 2 + S * 0.02, W - d / 2 - S * 0.02)
  const cy = clamp(face.y + face.h * 0.52, H * 0.03 + above + d / 2, bottom - below - d / 2)
  const r = (d / 2) * lerp(3.2, 1, u)

  spotlight(ctx, snap, W, H, circlePath(cx, cy, r), boolParam(v, 'dim', true) ? 0.55 : 0)
  dashedRing(ctx, cx, cy, r, strParam(v, 'ringColor', '#ff4d8d'), numParam(v, 'ringWidth', 7) * k, k, -t * numParam(v, 'flow', 0.6) * 60 * k)

  // 弧形字沿圆上沿（圆缩到位后再出）
  drawArc(ctx, arc, cx, cy, d / 2 + arcSize * 0.95, -Math.PI / 2, arcSize, {
    fill: '#ffffff',
    accent: strParam(v, 'ringColor', '#ff4d8d'),
    stroke: '#111111',
    strokeW: arcSize * 0.13,
    spacing: 1.12,
    reveal: clamp01((t - 0.3) / 0.4)
  })

  // 下方黄字标题 + 道具
  const titleY = cy + d / 2 + titleSize * 0.95
  drawRun(ctx, title, W / 2, titleY, titleSize, 'center', {
    fill: strParam(v, 'titleColor', '#ffd400'),
    stroke: strParam(v, 'titleStroke', '#111111'),
    strokeW: titleSize * 0.1,
    reveal: clamp01((t - 0.4) / 0.3)
  })
  const stagger = Math.max(0.02, numParam(v, 'stagger', 0.09))
  const m = propSize * 0.6
  props.forEach((prop, i) => {
    const age = t - 0.5 - i * stagger
    const pop = age <= 0 ? 0 : easeOutBack(clamp01(age / 0.28))
    if (pop <= 0.04) return
    let x = W / 2 + (i - (props.length - 1) / 2) * propSize * 1.6
    let y = titleY + titleSize * 0.6 + propSize * 0.68
    if (!propRow) {
      // 横屏：偶数号挂圆左、奇数号挂圆右，同侧的沿圆往下排
      const a = -0.2 + Math.floor(i / 2) * 0.62
      const angle = i % 2 === 0 ? Math.PI - a : a
      x = cx + Math.cos(angle) * (d / 2 + propSize * 0.8)
      y = cy + Math.sin(angle) * (d / 2 + propSize * 0.8)
    }
    emoji(ctx, prop, clamp(x, m, W - m), clamp(y, m, H - m), propSize * pop, (hash(i * 3.7) - 0.5) * 0.4)
  })
}

// ── fx-wg-titlesplit 大标题+副标题 ───────────────────────────────────

function wgTitleSplit(work: HTMLCanvasElement, ctx: Ctx, box: Box, item: FxItem, v: MotionValues, tools: WgOpenTools): void {
  const { W, H, S } = frameOf(work)
  const t = timeOf(item)
  const inSec = Math.max(0.05, numParam(v, 'inSec', 0.3))
  const stagger = Math.max(0, numParam(v, 'stagger', 0.05))
  const snap = tools.snapshot('wg-open-titlesplit', work)
  const face = faceRect(item, box, snap)
  const title = markup(strParam(v, 'title', '大标题'))
  let titleSize = fitSize(ctx, title, numParam(v, 'titleSize', 0.2) * S, W * 0.92)

  // 抠像：标题压在头顶后面（头顶 ≈ face.y - 0.13h，只挡标题下三分之一，中间的字还认得出）；
  // 没抠像：放进头顶上方的空位，空位不够就缩；上边至少留 5% 画高
  const top = Math.max(H * 0.05, S * 0.04)
  paintBehindPerson(work, ctx, box, item, snap, (behind) => {
    if (!behind) {
      dimLayer(ctx, snap, W, H, numParam(v, 'bgDim', 0.85))
      titleSize = Math.max(S * 0.08, Math.min(titleSize, (face.y - top) / 1.02))
    }
    const y = Math.max(top + titleSize * 0.5, behind ? face.y - face.h * 0.13 - titleSize * 0.18 : face.y - titleSize * 0.56)
    drawRun(ctx, title, W / 2, y, titleSize, 'center', {
      fill: strParam(v, 'titleColor', '#ffd400'),
      stroke: strParam(v, 'titleStroke', '#111111'),
      strokeW: titleSize * 0.09,
      pop: (i, n) => easeOutBack(clamp01((t - (n - 1 - i) * stagger) / inSec))
    })
  })

  // 红感叹号：脸的左侧（在人前）
  if (boolParam(v, 'exclaim', true)) {
    const pop = easeOutBack(clamp01((t - 0.25) / 0.3))
    const size = Math.min(face.h * 0.62, S * 0.2)
    if (pop > 0.04) {
      const x = Math.max(size * 0.4, face.x - size * 0.42)
      exclaim(ctx, x, face.y + face.h * 0.42, size * pop, -0.3)
      exclaim(ctx, x - size * 0.42, face.y + face.h * 0.62, size * 0.62 * pop, -0.5)
    }
  }

  // 胸前副标题：白字黑描边（可选深色底条）
  const sub = markup(strParam(v, 'sub', '抠像阐述副标题'))
  if (!sub.length) return
  const subSize = fitSize(ctx, sub, numParam(v, 'subSize', 0.075) * S, W * 0.88)
  const subY = clamp(Math.max(numParam(v, 'subY', 0.8) * H, face.y + face.h + subSize), subSize, H - subSize * 1.1)
  const reveal = clamp01((t - 0.3) / 0.3)
  if (boolParam(v, 'bar', false)) {
    const barW = runWidth(ctx, sub, subSize) + subSize * 1.6
    const barH = subSize * 1.7
    ctx.save()
    ctx.globalAlpha = reveal
    ctx.fillStyle = strParam(v, 'barColor', 'rgba(0,0,0,0.55)')
    ctx.fill(rrPath(W / 2 - barW / 2, subY - barH / 2, barW, barH, barH / 2))
    ctx.restore()
  }
  drawRun(ctx, sub, W / 2, subY, subSize, 'center', {
    fill: strParam(v, 'subColor', '#ffffff'),
    accent: strParam(v, 'titleColor', '#ffd400'),
    stroke: strParam(v, 'subStroke', '#111111'),
    strokeW: subSize * 0.12,
    reveal
  })
}

// ── fx-wg-arcmark 虚线圈焦点+弧形字 ──────────────────────────────────

function wgArcMark(work: HTMLCanvasElement, ctx: Ctx, box: Box, item: FxItem, v: MotionValues, tools: WgOpenTools): void {
  const { W, H, S, k } = frameOf(work)
  const t = timeOf(item)
  const snap = tools.snapshot('wg-open-arcmark', work)
  if (!snap) return
  const u = easeOutCubic(t / Math.max(0.05, numParam(v, 'inSec', 0.35)))
  const face = faceRect(item, box, snap)
  const matted = isMatted(work, ctx, box, item)

  // 圈对准脸（至少盖住脸），弧形字要放得进圈上方
  const arc = markup(strParam(v, 'arcText', '画面瞬间流动**起**来'))
  const arcSize = numParam(v, 'arcSize', 0.066) * S
  const cx = face.x + face.w / 2
  const cy = face.y + face.h * 0.55
  const room = 2 * (cy - H * 0.03 - (arc.length ? arcSize * 1.7 : 0))
  const d = clamp(numParam(v, 'size', 0.56) * S, face.h * 1.15, Math.max(face.h * 1.15, room))
  const r = (d / 2) * lerp(1.5, 1, u)
  const zoom = matted ? 1 : clamp(numParam(v, 'zoom', 1.12), 1, 2.5)
  spotlight(ctx, snap, W, H, circlePath(cx, cy, r), 1 - clamp01(numParam(v, 'bgDim', 0.55)), lerp(1, zoom, u), cx, cy)
  dashedRing(ctx, cx, cy, r, strParam(v, 'ringColor', '#ffffff'), numParam(v, 'ringWidth', 6) * k, k, -t * numParam(v, 'flow', 0.8) * 60 * k)

  const strokeW = numParam(v, 'strokeWidth', 7) * k
  drawArc(ctx, arc, cx, cy, d / 2 + arcSize * 0.9, -Math.PI / 2, arcSize, {
    fill: strParam(v, 'color', '#ffffff'),
    accent: strParam(v, 'accent', '#ffd400'),
    stroke: strParam(v, 'stroke', '#111111'),
    strokeW,
    spacing: 1.06,
    reveal: clamp01((t - 0.2) / Math.max(0.2, arc.length * numParam(v, 'letterStagger', 0.05)))
  })

  // 黄色小标签：圈右下（夹在画面里）
  const text = strParam(v, 'label', '视觉焦点').trim()
  const pop = easeOutBack(clamp01((t - 0.5) / 0.28))
  if (!text || pop <= 0.04) return
  const size = Math.max(S * 0.045, arcSize * 0.82)
  const tw = runWidth(ctx, markup(text), size) + size * 1.2
  const th = size * 1.6
  const lx = clamp(cx + d * 0.36, tw / 2 + S * 0.02, W - tw / 2 - S * 0.02)
  const ly = clamp(cy + d * 0.44, th, H - th)
  ctx.save()
  ctx.translate(lx, ly)
  ctx.rotate(-0.08)
  ctx.scale(pop, pop)
  ctx.fillStyle = strParam(v, 'accent', '#ffd400')
  ctx.fill(rrPath(-tw / 2, -th / 2, tw, th, th * 0.3))
  label(ctx, text, 0, 0, size, '#111111', { weight: 900 })
  ctx.restore()
}

// ── fx-wg-textdepth 多层错落字 ───────────────────────────────────────

function wgTextDepth(work: HTMLCanvasElement, ctx: Ctx, box: Box, item: FxItem, v: MotionValues, tools: WgOpenTools): void {
  const { W, H, S, k, land } = frameOf(work)
  const t = timeOf(item)
  const inSec = Math.max(0.05, numParam(v, 'inSec', 0.32))
  const stagger = Math.max(0.02, numParam(v, 'stagger', 0.11))
  const snap = tools.snapshot('wg-open-textdepth', work)
  const face = faceRect(item, box, snap)
  const words = listOf(strParam(v, 'words', '营造|多|层次|视觉')).slice(0, 6)
  const colors = [strParam(v, 'color1', '#ffd400'), strParam(v, 'color2', '#ff4d8d'), strParam(v, 'color3', '#ffffff')]
  const sizeMax = numParam(v, 'sizeMax', 0.22) * S
  const sizeMin = numParam(v, 'sizeMin', 0.12) * S
  const maxTilt = (numParam(v, 'tilt', 10) * Math.PI) / 180
  const strokeW = numParam(v, 'strokeWidth', 10) * k
  const fcx = face.x + face.w / 2
  const left = face.x
  const right = face.x + face.w
  const chin = face.y + face.h
  const top = Math.max(H * 0.05, S * 0.04)
  // 摆位（中心 x, 中心 y, 可用宽, 滑入方向）：头顶 → 脸左 → 脸右 → 胸前 → 左下 → 右下；头词的 y 按字号在 paintWord 里算
  const slots: Array<[number, number, number, number]> = land
    ? [
      [fcx, 0, W * 0.8, -1],
      [left / 2, face.y + face.h * 0.35, left * 0.9, -1],
      [(right + W) / 2, face.y + face.h * 0.6, (W - right) * 0.9, 1],
      [fcx, chin + sizeMin * 0.9, W * 0.7, 1],
      [left / 2, H * 0.84, left * 0.9, -1],
      [(right + W) / 2, H * 0.86, (W - right) * 0.9, 1]
    ]
    : [
      [fcx, 0, W * 0.9, -1],
      [W * 0.27, chin + sizeMax * 0.45, W * 0.5, -1],
      [W * 0.72, chin + sizeMax * 1.25, W * 0.52, 1],
      [W * 0.5, chin + sizeMax * 2.15, W * 0.86, 1],
      [W * 0.2, face.y + face.h * 0.3, Math.max(W * 0.18, left * 0.9), -1],
      [W * 0.8, face.y + face.h * 0.45, Math.max(W * 0.18, (W - right) * 0.9), 1]
    ]
  const paintWord = (i: number, behind: boolean): void => {
    const age = t - i * stagger
    const pop = age <= 0 ? 0 : easeOutBack(clamp01(age / inSec))
    if (pop <= 0.04) return
    const [x, y0, room, dir] = slots[i % slots.length]
    const chars = markup(words[i])
    let size = fitSize(ctx, chars, lerp(sizeMax, sizeMin, words.length > 1 ? i / (words.length - 1) : 0), room)
    let y = y0
    if (i === 0) {
      // 头词：人后压到头顶（头顶 ≈ face.y - 0.13h，只挡字的下三分之一 = 层次）；人前放进头顶上方，放不下就缩
      if (!behind) size = Math.max(sizeMin * 0.8, Math.min(size, (face.y - top) / 0.96))
      y = Math.max(top + size * 0.5, behind ? face.y - face.h * 0.13 - size * 0.18 : face.y - size * 0.5)
    }
    const half = runWidth(ctx, chars, size) / 2
    ctx.save()
    ctx.translate(clamp(x, half + S * 0.02, W - half - S * 0.02) + (1 - pop) * dir * S * 0.3, clamp(y, size * 0.62, H - size * 0.62))
    ctx.rotate((hash(i * 7.7) - 0.5) * 2 * maxTilt)
    drawRun(ctx, chars, 0, 0, size, 'center', {
      fill: colors[i % colors.length],
      accent: colors[(i + 1) % colors.length],
      stroke: strParam(v, 'stroke', '#111111'),
      strokeW,
      pop: () => lerp(0.6, 1, pop)
    })
    ctx.restore()
  }
  // 抠像：只有头词藏在人后（其余词摆在身体两侧 / 胸前，藏到人后会整个被挡住），其余盖在人前
  const behind = paintBehindPerson(work, ctx, box, item, snap, (matted) => {
    if (!matted) dimLayer(ctx, snap, W, H, numParam(v, 'bgDim', 0.8))
    words.forEach((_, i) => {
      if (!matted || i === 0) paintWord(i, matted)
    })
  })
  if (behind) for (let i = 1; i < words.length; i += 1) paintWord(i, false)
}

// ── fx-wg-stickercut 贴纸抠像+撕纸道具 ───────────────────────────────

function wgStickerCut(work: HTMLCanvasElement, ctx: Ctx, box: Box, item: FxItem, v: MotionValues, tools: WgOpenTools): void {
  const { W, H, S, k, land } = frameOf(work)
  const t = timeOf(item)
  const inSec = Math.max(0.05, numParam(v, 'inSec', 0.32))
  const stagger = Math.max(0.02, numParam(v, 'stagger', 0.09))
  const snap = tools.snapshot('wg-open-stickercut', work)
  const face = faceRect(item, box, snap)
  const word = markup(strParam(v, 'word', '空间效果'))
  let wordSize = fitSize(ctx, word, numParam(v, 'wordSize', 0.18) * S, W * 0.9)
  const top = Math.max(H * 0.05, S * 0.04)

  // 撕纸色条：左上一长条、右下一长条、右上一小块点缀
  // front = 没抠像、色条压在画面前：右下那条躲开底部字幕区（竖屏压到最底，横屏缩短贴在右边）
  const paintStrips = (front: boolean): void => {
    const u = easeOutCubic(t / inSec)
    if (u <= 0.02) return
    const tilt = (numParam(v, 'tilt', -10) * Math.PI) / 180
    const len = land ? W * 0.5 : W * 0.8
    const [lowY, lowLen] = !front ? [H * 0.8, len] : land ? [H * 0.8, W * 0.27] : [H * 0.9, len]
    const strips: Array<[number, number, number, number, number, string, number]> = [
      [-W * 0.04, H * 0.2, 0, len, S * 0.17, strParam(v, 'strip1', '#2c4a6e'), 7],
      [W * 1.04, lowY, Math.PI, lowLen, S * 0.17, strParam(v, 'strip2', '#3e5641'), 23],
      [W * 1.03, H * 0.08, Math.PI + 0.2, len * 0.45, S * 0.1, strParam(v, 'accent', '#7a2e2e'), 41]
    ]
    for (const [x, y, flip, l, thick, color, seed] of strips) {
      ctx.save()
      ctx.translate(x, y)
      ctx.rotate(tilt + flip)
      ctx.scale(u, 1)
      ctx.globalAlpha = 0.9
      ctx.fillStyle = color
      ctx.fill(tornPath(0, -thick / 2, l, thick, seed, 12 * k))
      ctx.restore()
    }
  }
  const paintWord = (y: number): void => {
    drawRun(ctx, word, W / 2, y, wordSize, 'center', {
      fill: strParam(v, 'wordColor', '#ffd400'),
      stroke: strParam(v, 'wordStroke', '#111111'),
      strokeW: wordSize * 0.1,
      reveal: clamp01(t / 0.3)
    })
  }

  let wordY = 0
  paintBehindPerson(work, ctx, box, item, snap, (matted) => {
    if (matted && snap) {
      // 抠像：皱纹纸深底 + 撕纸 + 大字都在人后（人挡字 = 分层），白描边贴纸人盖上来
      wgBackdrop(ctx, W, H, 'paper', '#1e2734', '#0f1318')
      paintStrips(false)
      // 头顶 ≈ face.y - 0.13h：只挡大字的下三分之一，中间的字还认得出
      wordY = Math.max(top + wordSize * 0.5, face.y - face.h * 0.13 - wordSize * 0.18)
      paintWord(wordY)
      stickerRim(ctx, snap, numParam(v, 'outlineW', 14) * k, strParam(v, 'outlineColor', '#ffffff'))
    } else {
      // 没抠像：整幅画面压暗当底，撕纸和字压在人前（字放进头顶上方，放不下就缩，不挡脸）
      dimLayer(ctx, snap, W, H, numParam(v, 'bgDim', 0.78))
      paintStrips(true)
      wordSize = Math.max(S * 0.09, Math.min(wordSize, (face.y - top) / 0.96))
      wordY = Math.max(top + wordSize * 0.5, Math.min(face.y - wordSize * 0.6, H * 0.18))
      paintWord(wordY)
    }
  })

  // 道具贴纸：脸的左侧 / 右侧 / 左下 / 右下（夹在画面里；撞上大字就挪到字下面）
  const props = listOf(strParam(v, 'props', '📢|⚡')).slice(0, 5)
  const propSize = numParam(v, 'propSize', 0.12) * S
  const m = propSize * 0.6
  const wordHalf = runWidth(ctx, word, wordSize) / 2
  // 脸框不含两侧头发（约 0.12 脸宽），左右两个道具再往外让一点，不压头发
  const slots: Array<[number, number]> = [
    [face.x - face.w * 0.12 - propSize * 0.6, face.y + face.h * 0.3],
    [face.x + face.w * 1.12 + propSize * 0.6, face.y + face.h * 0.6],
    [face.x - propSize * 0.9, face.y + face.h * 1.5],
    [face.x + face.w + propSize * 0.9, face.y + face.h * 1.7],
    [face.x + face.w / 2, face.y + face.h * 2.3]
  ]
  props.forEach((prop, i) => {
    const age = t - 0.15 - i * stagger
    const pop = age <= 0 ? 0 : easeOutBack(clamp01(age / inSec))
    if (pop <= 0.04) return
    const x = clamp(slots[i % slots.length][0], m, W - m)
    let y = slots[i % slots.length][1]
    if (Math.abs(x - W / 2) < wordHalf + propSize * 0.45 && Math.abs(y - wordY) < wordSize * 0.6 + propSize * 0.5) y = wordY + wordSize * 0.62 + propSize * 0.55
    emoji(ctx, prop, x, clamp(y + Math.sin(t * 1.8 + i) * S * 0.006, m, H - m), propSize * pop, (hash(i * 5.1) - 0.5) * 0.5)
  })
}

// ── fx-wg-endcard 片尾关注卡 ─────────────────────────────────────────

function wgEndCard(work: HTMLCanvasElement, ctx: Ctx, item: FxItem, v: MotionValues): void {
  const { W, H, S } = frameOf(work)
  const t = timeOf(item)
  const u = easeOutCubic(t / Math.max(0.05, numParam(v, 'inSec', 0.4)))
  wgBackdrop(ctx, W, H, boolParam(v, 'grid', true) ? 'grid' : 'gradient', '#0e0e12', '#08080a')

  const sub = markup(strParam(v, 'sub', '感谢关注').trim())
  const tags = listOf(strParam(v, 'tags', '点赞|收藏|关注')).slice(0, 4)
  let d = numParam(v, 'logoSize', 0.44) * S
  const subSize = fitSize(ctx, sub, numParam(v, 'subSize', 0.09) * S, W * 0.86)
  const tagSize = fitSize(ctx, plain(tags.join('')), Math.max(S * 0.044, subSize * 0.52), W * 0.86 - tags.length * S * 0.1, { weight: 700 })
  // logo 和文字整组放不下就缩 logo
  const below = d * 0.18 + (sub.length ? subSize * 1.6 : 0) + (tags.length ? tagSize * 2.6 : 0)
  d = Math.min(d, H * 0.86 - below)
  // cy 是 logo + 文字整组的中心（横屏整组占 ~0.8H，按 logo 中心摆会压到底边）
  const cy = clamp(numParam(v, 'cy', 0.5) * H - below / 2, H * 0.07 + d / 2, H * 0.93 - below - d / 2)

  const pop = easeOutBack(u)
  if (pop > 0.04) {
    ctx.save()
    ctx.translate(W / 2, cy)
    ctx.rotate(lerp(-0.14, 0, u))
    ctx.scale(pop, pop)
    const ring = ctx.createLinearGradient(-d / 2, -d / 2, d / 2, d / 2)
    ring.addColorStop(0, strParam(v, 'ringColor', '#4a5fd0'))
    ring.addColorStop(1, strParam(v, 'ringColor2', '#7b5cf0'))
    ctx.fillStyle = ring
    ctx.fill(circlePath(0, 0, d / 2))
    ctx.fillStyle = strParam(v, 'faceColor', '#101018')
    ctx.fill(circlePath(0, 0, d / 2 - d * 0.075))
    const letter = markup(strParam(v, 'logoText', 'Z'))
    drawRun(ctx, letter, 0, d * 0.02, fitSize(ctx, letter, d * 0.56, d * 0.66), 'center', { fill: strParam(v, 'letterColor', '#ffffff') })
    ctx.restore()
  }

  // 角标：logo 底边的粉色圆，先「+」再翻成「✓」
  const badge = easeOutBack(clamp01((t - 0.35) / 0.3))
  if (badge > 0.04) {
    const r = d * 0.13
    const bx = W / 2
    const by = cy + d * 0.46
    const flip = clamp01((t - 1.1) / 0.24)
    const sx = Math.abs(Math.cos(flip * Math.PI)) * badge
    ctx.save()
    ctx.translate(bx, by)
    ctx.scale(Math.max(0.02, sx), badge)
    ctx.fillStyle = strParam(v, 'checkColor', '#ff4d8d')
    ctx.fill(circlePath(0, 0, r))
    ctx.strokeStyle = '#ffffff'
    ctx.lineWidth = Math.max(2, r * 0.28)
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    ctx.beginPath()
    if (flip < 0.5) {
      ctx.moveTo(-r * 0.48, 0)
      ctx.lineTo(r * 0.48, 0)
      ctx.moveTo(0, -r * 0.48)
      ctx.lineTo(0, r * 0.48)
    } else {
      ctx.moveTo(-r * 0.46, r * 0.02)
      ctx.lineTo(-r * 0.1, r * 0.36)
      ctx.lineTo(r * 0.5, -r * 0.34)
    }
    ctx.stroke()
    ctx.restore()
  }

  let y = cy + d / 2 + d * 0.18
  if (sub.length) {
    y += subSize * 0.8
    drawRun(ctx, sub, W / 2, y, subSize, 'center', { fill: strParam(v, 'subColor', '#ffffff'), spacing: 1.08, reveal: clamp01((t - 0.3) / 0.3) })
    y += subSize * 0.8
  }
  // 底部小标签：描边胶囊一排
  if (tags.length) {
    const alpha = clamp01((t - 0.6) / 0.3)
    if (alpha <= 0.01) return
    const ws = tags.map((tag) => runWidth(ctx, markup(tag), tagSize, { weight: 700 }) + tagSize * 1.6)
    const gap = tagSize * 0.6
    let x = W / 2 - (ws.reduce((a, b) => a + b, 0) + gap * (tags.length - 1)) / 2
    const ty = y + tagSize * 1.5
    ctx.save()
    ctx.globalAlpha = alpha
    ctx.strokeStyle = 'rgba(255,255,255,0.55)'
    ctx.lineWidth = Math.max(1, tagSize * 0.08)
    tags.forEach((tag, i) => {
      ctx.stroke(rrPath(x, ty - tagSize * 0.8, ws[i], tagSize * 1.6, tagSize * 0.8))
      label(ctx, tag, x + ws[i] / 2, ty, tagSize, 'rgba(255,255,255,0.9)', { weight: 700 })
      x += ws[i] + gap
    })
    ctx.restore()
  }
}

// ── 入口 ──────────────────────────────────────────────────────────────

export function applyWgOpenWork(work: HTMLCanvasElement, ctx: Ctx, box: Box, effects: FxItem[], tools: WgOpenTools): void {
  for (const item of effects) {
    if (!WG_OPEN_IDS.has(item.id)) continue
    const v = tools.values(item)
    ctx.save()
    try {
      withPaintObjects(ctx,v,(surface,at)=>{
        const ctx=surface
        const timed=at==null?item:{...item,time:at,progress:at/Math.max(.001,item.duration??1)}
        if (timed.id === 'fx-wg-noteburst') wgNoteBurst(work, ctx, box, timed, v, tools)
        else if (timed.id === 'fx-wg-surprise') wgSurprise(work, ctx, box, timed, v, tools)
        else if (timed.id === 'fx-wg-shrinkcircle') wgShrinkCircle(work, ctx, box, timed, v, tools)
        else if (timed.id === 'fx-wg-titlesplit') wgTitleSplit(work, ctx, box, timed, v, tools)
        else if (timed.id === 'fx-wg-arcmark') wgArcMark(work, ctx, box, timed, v, tools)
        else if (timed.id === 'fx-wg-textdepth') wgTextDepth(work, ctx, box, timed, v, tools)
        else if (timed.id === 'fx-wg-stickercut') wgStickerCut(work, ctx, box, timed, v, tools)
        else if (timed.id === 'fx-wg-endcard') wgEndCard(work, ctx, timed, v)
      },item.time??0)
    } finally {
      ctx.restore()
    }
  }
}

export function paintWgOpenThumb(ctx: Ctx, id: string, width: number, height: number): boolean {
  if (!WG_OPEN_IDS.has(id)) return false
  const g = ctx.createLinearGradient(0, 0, 0, height)
  g.addColorStop(0, '#24242e')
  g.addColorStop(1, '#101014')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, width, height)
  const cx = width / 2
  const cy = height / 2
  const s = Math.min(width, height)
  const bold = (text: string, x: number, y: number, size: number, fill: string, stroke = true): void => {
    drawRun(ctx, markup(text), x, y, size, 'center', { fill, stroke: '#111111', strokeW: stroke ? size * 0.1 : 0 })
  }
  if (id === 'fx-wg-noteburst') {
    for (let i = 0; i < 5; i += 1) {
      ctx.fillStyle = NOTE_COLORS[i]
      ctx.fill(rrPath(cx - s * 0.4 + i * s * 0.17, cy + s * 0.02, s * 0.14, s * 0.14, s * 0.02))
    }
    ctx.fillStyle = '#c8a87e'
    ctx.fill(tornPath(cx - s * 0.32, cy - s * 0.36, s * 0.64, s * 0.16, 5, s * 0.01))
    bold('黄金三秒', cx, cy - s * 0.28, s * 0.1, '#2c2318', false)
  } else if (id === 'fx-wg-surprise') {
    ctx.fillStyle = '#ffffff'
    ctx.fill(circlePath(cx, cy, s * 0.2))
    bold('出', cx - s * 0.28, cy - s * 0.24, s * 0.16, '#ffd400')
    bold('其', cx + s * 0.28, cy - s * 0.24, s * 0.16, '#ffd400')
    bold('不', cx - s * 0.28, cy + s * 0.26, s * 0.16, '#ffd400')
    bold('意', cx + s * 0.28, cy + s * 0.26, s * 0.16, '#ffd400')
  } else if (id === 'fx-wg-shrinkcircle') {
    ctx.strokeStyle = '#ff4d8d'
    ctx.lineWidth = s * 0.02
    ctx.setLineDash([s * 0.05, s * 0.03])
    ctx.stroke(circlePath(cx, cy - s * 0.06, s * 0.26))
    ctx.setLineDash([])
    bold('开篇主题', cx, cy + s * 0.36, s * 0.15, '#ffd400')
  } else if (id === 'fx-wg-titlesplit') {
    bold('大标题', cx, cy - s * 0.2, s * 0.24, '#ffd400')
    bold('副标题', cx, cy + s * 0.28, s * 0.12, '#ffffff')
  } else if (id === 'fx-wg-arcmark') {
    ctx.strokeStyle = '#ffffff'
    ctx.lineWidth = s * 0.02
    ctx.setLineDash([s * 0.05, s * 0.03])
    ctx.stroke(circlePath(cx, cy, s * 0.24))
    ctx.setLineDash([])
    ctx.fillStyle = '#ffd400'
    ctx.fill(rrPath(cx + s * 0.04, cy + s * 0.2, s * 0.36, s * 0.13, s * 0.03))
    bold('焦点', cx + s * 0.22, cy + s * 0.265, s * 0.09, '#111111', false)
  } else if (id === 'fx-wg-textdepth') {
    bold('多', cx - s * 0.25, cy - s * 0.15, s * 0.22, '#ffd400')
    bold('层次', cx + s * 0.22, cy + s * 0.1, s * 0.15, '#ff4d8d')
    bold('视觉', cx - s * 0.05, cy + s * 0.32, s * 0.11, '#ffffff')
  } else if (id === 'fx-wg-stickercut') {
    ctx.fillStyle = '#2c4a6e'
    ctx.fill(tornPath(0, s * 0.1, width * 0.55, s * 0.14, 7, s * 0.015))
    ctx.fillStyle = '#3e5641'
    ctx.fill(tornPath(width * 0.45, s * 0.6, width * 0.55, s * 0.14, 23, s * 0.015))
    emoji(ctx, '📢', cx - s * 0.28, cy - s * 0.18, s * 0.16, -0.2)
    emoji(ctx, '⚡', cx + s * 0.28, cy + s * 0.12, s * 0.15, 0.15)
    bold('空间效果', cx, cy - s * 0.34, s * 0.14, '#ffd400')
  } else {
    const ring = ctx.createLinearGradient(cx - s * 0.2, cy - s * 0.2, cx + s * 0.2, cy + s * 0.2)
    ring.addColorStop(0, '#4a5fd0')
    ring.addColorStop(1, '#7b5cf0')
    ctx.fillStyle = ring
    ctx.fill(circlePath(cx, cy - s * 0.08, s * 0.2))
    ctx.fillStyle = '#101018'
    ctx.fill(circlePath(cx, cy - s * 0.08, s * 0.165))
    bold('Z', cx, cy - s * 0.08, s * 0.2, '#ffffff', false)
    ctx.fillStyle = '#ff4d8d'
    ctx.fill(circlePath(cx, cy + s * 0.11, s * 0.05))
    bold('感谢关注', cx, cy + s * 0.3, s * 0.11, '#ffffff', false)
  }
  return true
}
