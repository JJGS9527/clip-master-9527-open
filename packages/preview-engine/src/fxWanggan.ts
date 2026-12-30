import { withPaintObjects } from './paintObjects'
/**
 * 网感口播包装·第二辑（续学自剪辑博主「Z嗯」五支教程：制造画面空间变化 / 开场黄金三秒 /
 * 画面处理方式 / 并列句排版 / 高级感包装）。第一辑 fxZen 做了聚焦虚线框 / 环绕文字 /
 * 出框相框 / 样机框，这里把教程里剩下那些「手工拼出来」的手法也做成现成效果。
 * 都在 work 阶段改写本层画面，预览与导出同一条管线。
 *
 * - fx-wg-torn 撕版缩图：撕纸照片卡斜放在画面里（按素材比例），外面套粉色虚线贴纸框，
 *   边上摆道具 emoji，下面压黄底黑描边大标题。（开场黄金三秒「撕版缩图」「开篇主题」）
 * - fx-wg-textfirst 文字先出再露脸：干货大字逐行弹出（关键词红色），到点后人像圆窗冒出来，
 *   竖屏字块缩小上推、圆窗占下半屏；横屏字块靠左、圆窗在右。
 * - fx-wg-badge 圆头像气泡：点阵底 + 白边圆窗人像（按脸取景）+ 斜贴纸标签「第N招」+ 拼音 + 大词；
 *   竖屏上下排，横屏左圆右字。
 * - fx-wg-bigtype 大字压人：超粗大字按画宽自动缩放；本层是抠像时字藏到人身后（人压字），
 *   否则压在下巴以下，不挡脸。
 * - fx-wg-cardsfan 旋转三卡：2–4 张斜卡绕人转（椭圆轨道在下巴以下 / 人两侧），
 *   抠像时转到后面的卡从人身后绕过，没抠像时挡脸的后排卡淡出。
 * - fx-wg-collage 拼贴空间：两条撕纸色条（带字）+ 撕边照片 + 道具贴纸绕人错落摆开；
 *   抠像时色条和照片垫在人身后，拉出前后景。
 *
 * 素材位（img / img2 / img3…）和并列句一样从时间线上收：图片 / 视频放在口播上方轨道、
 * 和效果条重叠，按轨道从下到上依次填进空着的素材位；没填的用本层画面或 emoji。
 */

import { boolParam, numParam, strParam, type MotionValues } from './motionParams'
import { rrPath } from './fxZen'
import {
  B,
  C,
  FRAMING,
  I,
  R,
  Sel as S,
  T,
  circlePath,
  clamp,
  clamp01,
  cover,
  drawRun,
  easeOutBack,
  easeOutCubic,
  emoji,
  faceRect,
  faceWindow,
  fitAspect,
  framingOf,
  fitLines,
  fitSize,
  frameOf,
  hash,
  isMatted,
  label,
  lerp,
  listOf,
  markup,
  paintBehindPerson,
  pictOf,
  runWidth,
  sec,
  timeOf,
  tornPath,
  wgBackdrop,
  whiteFlash,
  type Box,
  type Ctx,
  type FxItem,
  type Pict,
  type WgEffectDef
} from './fxWgKit'

export interface WgTools {
  values: (item: FxItem) => MotionValues
  snapshot: (slot: string, work: HTMLCanvasElement) => HTMLCanvasElement | null
  image: (path: string) => CanvasImageSource | null
}

const BG_KINDS: Array<[string, string]> = [
  ['grid', '黑底暗格'],
  ['dots', '点阵'],
  ['halftone', '网点纸'],
  ['paper', '皱纹纸'],
  ['color', '纯色'],
  ['blur', '同画面虚化压暗'],
  ['none', '透出下层']
]

const ENTER_POP: Array<[string, string]> = [
  ['pop', '弹出'],
  ['drop', '从上方落下'],
  ['flash', '闪现'],
  ['none', '直接出现']
]

export const WG_EFFECT_ASSETS: WgEffectDef[] = [
  {
    id: 'fx-wg-torn',
    name: '撕版缩图（撕纸卡 + 贴纸框 + 大标题）',
    category: 'wanggan',
    durationFrames: 150,
    params: [
      T('title', '大标题（**字**=强调色）', '开篇主题'),
      T('sub', '小字（卡片上沿）', ''),
      I('img', '卡片里的图（不填 = 本层画面）'),
      R('x', '卡片中心·水平', 'transform', 0, 1, 0.005, 0.5),
      R('y', '卡片中心·垂直', 'transform', 0.1, 0.9, 0.005, 0.44),
      R('size', '卡片大小（短边比例，按素材比例）', 'transform', 0.3, 1, 0.005, 0.76),
      R('tilt', '卡片旋转', 'transform', -30, 30, 0.5, -6, '°'),
      R('torn', '撕边幅度（px@1080）', 'look', 0, 60, 1, 14),
      R('paperEdge', '白纸边宽（px@1080）', 'look', 0, 80, 1, 18),
      B('stickerFrame', '粉色虚线贴纸框', 'look', true),
      C('frameColor', '贴纸框颜色', '#ff5d8f'),
      R('frameWidth', '贴纸框粗细（px@1080）', 'look', 1, 30, 0.5, 7),
      R('frameGap', '贴纸框离卡距离（px@1080）', 'look', -20, 120, 1, 26),
      T('props', '道具贴纸（| 分隔的 emoji）', '🎤|✨|⚡'),
      R('propSize', '道具大小（短边比例）', 'look', 0.02, 0.3, 0.002, 0.12),
      R('titleSize', '大标题字号（短边比例，放不下自动缩）', 'look', 0.04, 0.3, 0.002, 0.16),
      C('titleColor', '大标题颜色', '#ffe14d'),
      C('titleStroke', '大标题描边', '#111111'),
      R('titleStrokeWidth', '大标题描边（px@1080）', 'look', 0, 40, 0.5, 12),
      R('titleY', '大标题垂直位置（至少在卡片下方）', 'transform', 0.1, 0.95, 0.005, 0.74),
      S('bg', '背景', 'look', 'grid', BG_KINDS),
      C('bgColor', '背景主色', '#141018'),
      C('bgColor2', '背景花纹色', '#241a2c'),
      S('enter', '入场', 'anim', 'pop', ENTER_POP),
      sec(R('inSec', '入场时长', 'anim', 0.05, 3, 0.05, 0.45)),
      sec(R('propDelay', '道具出现延迟', 'anim', 0, 3, 0.05, 0.2))
    ]
  },
  {
    id: 'fx-wg-textfirst',
    name: '文字先出再露脸（干货大字 → 圆窗露脸）',
    category: 'wanggan',
    durationFrames: 180,
    params: [
      T('lines', '文字（换行分行，**字**=红色关键词）', '文字**干货**\n先出现\n找好**节奏**\n再露脸'),
      S('align', '对齐', 'look', 'center', [
        ['center', '居中'],
        ['left', '左对齐']
      ]),
      R('lineSize', '字号（短边比例，放不下自动缩）', 'look', 0.03, 0.25, 0.002, 0.13),
      R('lineGap', '行距（行高倍数）', 'look', 0.9, 2, 0.01, 1.3),
      C('color', '文字颜色', '#ffffff'),
      C('accent', '关键词颜色', '#ff3b3b'),
      C('stroke', '文字描边', '#000000'),
      R('strokeWidth', '文字描边（px@1080）', 'look', 0, 30, 0.5, 8),
      sec(R('stagger', '逐行弹出间隔', 'anim', 0.05, 2, 0.05, 0.2)),
      sec(R('delay', '第一行延迟', 'anim', 0, 3, 0.05, 0.1)),
      sec(R('personAt', '露脸时刻（0 = 文字出完自动）', 'anim', 0, 8, 0.05, 0)),
      S('personShape', '人像窗口', 'look', 'circle', [
        ['circle', '圆窗'],
        ['card', '圆角卡片'],
        ['none', '不露脸（纯文字）']
      ]),
      R('personSize', '人像窗口大小（占剩余空间）', 'transform', 0.3, 1, 0.005, 0.92),
      ...FRAMING,
      B('shrink', '露脸后文字让位（竖屏上推 / 横屏靠左）', 'look', true),
      S('bg', '背景', 'look', 'color', BG_KINDS),
      C('bgColor', '背景主色', '#0c0c10'),
      { ...C('bgColor2', '背景花纹色', '#1c1c26'), when: [{ key: 'bg', is: ['grid', 'dots', 'halftone', 'paper'] }] },
      S('enter', '露脸方式', 'anim', 'pop', [
        ['pop', '弹出'],
        ['slide', '从下滑入'],
        ['flash', '闪现'],
        ['none', '直接出现']
      ]),
      sec(R('inSec', '露脸时长', 'anim', 0.05, 3, 0.05, 0.35))
    ]
  },
  {
    id: 'fx-wg-badge',
    name: '圆头像气泡（第N招章节卡）',
    category: 'wanggan',
    durationFrames: 150,
    params: [
      T('badge', '贴纸标签', '第1招'),
      T('pinyin', '拼音小字（红色）', 'chong man wang gan'),
      T('word', '大词（**字**=强调色）', '充满**网感**'),
      R('size', '圆直径（短边比例）', 'transform', 0.1, 1, 0.005, 0.66),
      ...FRAMING,
      R('ringWidth', '白边宽（px@1080）', 'look', 0, 80, 1, 16),
      C('ringColor', '白边颜色', '#ffffff'),
      R('badgeTilt', '标签旋转', 'look', -30, 30, 0.5, -6, '°'),
      R('badgeSize', '标签字号（短边比例）', 'look', 0.02, 0.2, 0.002, 0.1),
      C('badgeColor', '标签颜色', '#ffffff'),
      C('badgeStroke', '标签描边', '#111111'),
      R('pinyinSize', '拼音字号（短边比例）', 'look', 0.02, 0.12, 0.002, 0.05),
      C('pinyinColor', '拼音颜色', '#ff4d4d'),
      R('wordSize', '大词字号（短边比例，放不下自动缩）', 'look', 0.02, 0.25, 0.002, 0.14),
      C('wordColor', '大词颜色', '#ffffff'),
      C('wordAccent', '大词强调色', '#ff4d4d'),
      C('wordStroke', '大词描边', '#111111'),
      S('bg', '背景', 'look', 'grid', BG_KINDS),
      C('bgColor', '背景主色', '#0d0d12'),
      C('bgColor2', '背景花纹色', '#23232e'),
      S('enter', '入场', 'anim', 'pop', ENTER_POP),
      sec(R('inSec', '入场时长', 'anim', 0.05, 3, 0.05, 0.4))
    ]
  },
  {
    id: 'fx-wg-bigtype',
    name: '大字压人（人前 / 人后巨字）',
    category: 'wanggan',
    durationFrames: 150,
    params: [
      T('text', '大字（**字**=强调色）', 'LUXURY'),
      S('mode', '层级', 'look', 'auto', [
        ['auto', '自动（抠像时藏到人后）'],
        ['front', '压在人身前'],
        ['behind', '藏到抠像人物身后']
      ]),
      R('size', '字高上限（短边比例，按画宽自动缩）', 'look', 0.04, 0.5, 0.002, 0.3),
      R('spread', '字距（字宽倍数）', 'look', 0.8, 2, 0.01, 1.08),
      R('x', '中心·水平', 'transform', 0, 1, 0.005, 0.5),
      R('dy', '垂直微调（人后在头部、人前在下巴以下）', 'transform', -0.4, 0.4, 0.005, 0),
      R('rotate', '旋转', 'transform', -30, 30, 0.5, 0, '°'),
      S('fill', '字面', 'look', 'solid', [
        ['solid', '实心'],
        ['outline', '空心描边']
      ]),
      C('color', '字面颜色', '#ffffff'),
      // 强调色只上在 **字** 那段、实心字面上（参数体检 12-01）
      { ...C('accent', '强调色', '#ffd23a'), when: [{ key: 'text', has: '**' }, { key: 'fill', not: ['outline'] }] },
      C('stroke', '描边颜色', '#111111'),
      R('strokeWidth', '描边（px@1080）', 'look', 0, 60, 1, 14),
      B('shadow', '硬投影', 'look', true),
      C('shadowColor', '投影颜色', '#000000'),
      S('enter', '入场', 'anim', 'pop', [
        ['pop', '逐字弹出'],
        ['left', '从左往右逐字'],
        ['flash', '闪现'],
        ['none', '直接出现']
      ]),
      sec(R('inSec', '入场时长', 'anim', 0.05, 3, 0.05, 0.35)),
      sec(R('stagger', '逐字间隔', 'anim', 0, 0.6, 0.01, 0.05))
    ]
  },
  {
    id: 'fx-wg-cardsfan',
    name: '旋转三卡（卡片绕人旋转）',
    category: 'wanggan',
    durationFrames: 180,
    params: [
      R('count', '卡片数', 'look', 2, 4, 1, 3),
      I('img', '第 1 张卡'),
      I('img2', '第 2 张卡'),
      I('img3', '第 3 张卡'),
      I('img4', '第 4 张卡'),
      T('labels', '卡片标签（| 分隔，可空）', ''),
      // 「没素材时的 emoji」不摆：没素材时卡里放的是本画面的人像窗（faceWindow），只有拿不到画面时才画 emoji（参数体检 12-01）
      R('flatten', '轨道压扁（卡高倍数）', 'look', 0, 1, 0.01, 0.32),
      R('cardW', '卡宽（短边比例）', 'transform', 0.1, 0.9, 0.005, 0.32),
      R('cardH', '卡高（短边比例）', 'transform', 0.1, 1.2, 0.005, 0.42),
      R('tilt', '卡片倾角', 'look', -30, 30, 0.5, 8, '°'),
      S('cardStyle', '卡片样式', 'look', 'polaroid', [
        ['polaroid', '宝丽来'],
        ['rect', '直角白框'],
        ['round', '圆角卡片']
      ]),
      C('borderColor', '边框颜色', '#ffffff'),
      R('borderWidth', '边框宽（px@1080）', 'look', 0, 60, 1, 14),
      B('shadow', '投影', 'look', true),
      R('speed', '转速（度/秒）', 'anim', -150, 150, 1, 18),
      sec(R('stagger', '逐卡弹出间隔', 'anim', 0, 1, 0.01, 0.12)),
      sec(R('inSec', '入场时长', 'anim', 0.05, 3, 0.05, 0.4))
    ]
  },
  {
    id: 'fx-wg-collage',
    name: '拼贴空间（撕纸条 + 照片 + 道具贴纸）',
    category: 'wanggan',
    durationFrames: 150,
    params: [
      T('title', '色条 1 上的字', '空间效果'),
      T('sub', '色条 2 上的字', '立刻拉满'),
      I('img', '撕边照片 1'),
      I('img2', '撕边照片 2'),
      T('props', '道具贴纸（| 分隔的 emoji）', '📢|📷|⚡|💥|🎬'),
      R('propSize', '道具大小（短边比例）', 'look', 0.02, 0.35, 0.002, 0.12),
      R('propSpread', '道具离脸距离（倍数）', 'transform', 0.6, 2, 0.01, 1),
      B('strips', '撕纸色条', 'look', true),
      C('strip1', '色条 1', '#2f6f4f'),
      C('strip2', '色条 2', '#e85d4a'),
      C('accent', '点缀色 / 条上字色', '#ffd23a'),
      R('stripWidth', '色条宽（短边比例）', 'look', 0.05, 0.4, 0.005, 0.15),
      R('tilt', '色条旋转', 'look', -40, 40, 0.5, -10, '°'),
      B('float', '道具轻微浮动', 'anim', true),
      R('floatAmp', '浮动幅度（px@1080）', 'anim', 0, 60, 1, 10),
      R('speed', '浮动速度', 'anim', 0.1, 4, 0.05, 0.7),
      S('enter', '入场', 'anim', 'pop', [
        ['pop', '逐个弹出'],
        ['drop', '逐个落下'],
        ['flash', '闪现'],
        ['none', '直接出现']
      ]),
      sec(R('inSec', '入场时长', 'anim', 0.05, 3, 0.05, 0.35)),
      sec(R('stagger', '逐个间隔', 'anim', 0, 1, 0.01, 0.08)),
      R('bgDim', '本层画面亮度（1 = 不动）', 'look', 0, 1, 0.01, 0.8)
    ]
  }
]

export const WG_IDS: ReadonlySet<string> = new Set(WG_EFFECT_ASSETS.map((item) => item.id))

// ── 本辑小工具 ────────────────────────────────────────────────────────

/** 入场系数：0 = 没出现，1 = 到位 */
function enterOf(t: number, v: MotionValues, inSecDef: number): number {
  if (strParam(v, 'enter', 'pop') === 'none') return 1
  return easeOutCubic(t / Math.max(0.05, numParam(v, 'inSec', inSecDef)))
}

/** 背景（暗格 / 点阵 / 网点纸 / 皱纹纸 / 纯色 / 同画面虚化 / 透出下层） */
function fillBg(ctx: Ctx, work: HTMLCanvasElement, kind: string, c1: string, c2: string, blurPx: number, dim: number): void {
  if (kind === 'none') return
  if (kind === 'blur') {
    ctx.save()
    ctx.filter = `blur(${Math.max(0, blurPx).toFixed(1)}px) brightness(${clamp01(dim).toFixed(3)})`
    ctx.drawImage(work, 0, 0)
    ctx.restore()
    return
  }
  wgBackdrop(ctx, work.width, work.height, kind, c1, c2)
}

function bgOf(ctx: Ctx, work: HTMLCanvasElement, v: MotionValues, def: string, c1: string, c2: string): void {
  const S0 = Math.min(work.width, work.height)
  fillBg(ctx, work, strParam(v, 'bg', def), strParam(v, 'bgColor', c1), strParam(v, 'bgColor2', c2), S0 * 0.04, 0.5)
}

/** 闪现的白闪叠层：在效果画完后调用（内容本身照常按入场系数弹出） */
function drawFlash(ctx: Ctx, t: number, v: MotionValues): void {
  if (strParam(v, 'enter', 'pop') === 'flash') whiteFlash(ctx, t)
}

function ringStroke(ctx: Ctx, path: Path2D, color: string, width: number): void {
  if (width <= 0.5) return
  ctx.strokeStyle = color
  ctx.lineWidth = width
  ctx.stroke(path)
}

// ── fx-wg-torn 撕版缩图 ───────────────────────────────────────────────

function wgTorn(work: HTMLCanvasElement, ctx: Ctx, box: Box, item: FxItem, v: MotionValues, tools: WgTools): void {
  const { W, H, S, k, land } = frameOf(work)
  const t = timeOf(item)
  const inSec = Math.max(0.05, numParam(v, 'inSec', 0.45))
  const snap = tools.snapshot('wg-torn', work)
  const img = pictOf(tools.image(strParam(v, 'img', '')))
  const face = faceRect(item, box, snap)
  const u = enterOf(t, v, 0.45)
  bgOf(ctx, work, v, 'grid', '#141018', '#241a2c')

  // 卡片按素材比例放进卡片区；没素材 = 本层画面（竖屏收成 3:4、按脸取景）
  // 竖屏卡片最扁 4:3（16:9 素材 cover 裁一点），不然竖屏上下空一大截
  const pict: Pict | null = img ?? pictOf(snap)
  const torn = numParam(v, 'torn', 14) * k
  const edge = numParam(v, 'paperEdge', 18) * k
  const frameOn = boolParam(v, 'stickerFrame', true)
  const gap = Math.max(edge, frameOn ? numParam(v, 'frameGap', 26) * k : 0)
  const tilt = (numParam(v, 'tilt', -6) * Math.PI) / 180
  // 卡宽连同贴纸框、旋转后的外接框都要留在画宽 90% 以内（角上的道具才不出画）
  const cos = Math.abs(Math.cos(tilt))
  const sin = Math.abs(Math.sin(tilt))
  const maxH = land ? H * 0.46 : H * 0.42
  const roomW = (W * 0.9 - 2 * gap * (cos + sin) - maxH * sin) / Math.max(0.3, cos)
  const size = Math.min(numParam(v, 'size', 0.76) * S * (land ? 0.9 : 1), roomW)
  const { w: cw, h: ch } = fitAspect(pict, size, maxH, 4 / 3, 0.75, land ? 1.78 : 1.34)
  const halfW = cw / 2 + gap
  const halfH = ch / 2 + gap

  const title = markup(strParam(v, 'title', '开篇主题'))
  const titleSize = fitSize(ctx, title, numParam(v, 'titleSize', 0.16) * S, W * 0.88)
  const cx = clamp(numParam(v, 'x', 0.5) * W, halfW, W - halfW)
  let cy0 = clamp(numParam(v, 'y', 0.44) * H, halfH + H * 0.03, H - halfH - H * 0.03)
  // 标题至少压在卡片下面；放不下就把卡片往上让
  if (title.length) cy0 = Math.max(halfH + H * 0.03, Math.min(cy0, H * 0.97 - titleSize * 1.55 - halfH))
  const titleY = clamp(Math.max(numParam(v, 'titleY', 0.74) * H, cy0 + halfH + titleSize * 0.85), titleSize * 0.7, H - titleSize * 0.7)

  const enter = strParam(v, 'enter', 'pop')
  let cy = cy0
  let scale = 1
  let alpha = 1
  if (enter === 'drop') cy = lerp(cy0 - H * 0.35, cy0, easeOutBack(u))
  else if (enter === 'pop') scale = easeOutBack(u)
  else if (enter === 'flash') alpha = u

  if (scale > 0.04 && alpha > 0.01) {
    ctx.save()
    ctx.translate(cx, cy)
    ctx.rotate(tilt)
    ctx.scale(scale, scale)
    ctx.globalAlpha = alpha
    // 白纸边（撕边更外一层，带一层投影）
    ctx.save()
    ctx.shadowColor = 'rgba(0,0,0,0.4)'
    ctx.shadowBlur = 24 * k
    ctx.shadowOffsetY = 12 * k
    ctx.fillStyle = '#fdfcf8'
    ctx.fill(tornPath(-cw / 2 - edge, -ch / 2 - edge, cw + edge * 2, ch + edge * 2, 11, torn))
    ctx.restore()
    // 卡面
    ctx.save()
    ctx.clip(tornPath(-cw / 2, -ch / 2, cw, ch, 11, torn * 0.6))
    if (pict) {
      const own = !img
      cover(ctx, pict, -cw / 2, -ch / 2, cw, ch, own ? (face.x + face.w / 2) / W : 0.5, own ? clamp01((face.y + face.h * 0.7) / H) : 0.5)
    } else {
      ctx.fillStyle = '#334155'
      ctx.fillRect(-cw / 2, -ch / 2, cw, ch)
    }
    ctx.restore()
    // 卡上沿小字
    const sub = strParam(v, 'sub', '').trim()
    if (sub) {
      const chars = markup(sub)
      const s = fitSize(ctx, chars, S * 0.055, cw * 0.9)
      drawRun(ctx, chars, 0, -ch / 2 + s * 0.9, s, 'center', { fill: '#ffffff', accent: '#ffd23a', stroke: '#111111', strokeW: s * 0.12 })
    }
    // 粉色虚线贴纸框
    if (frameOn) {
      ctx.setLineDash([26 * k, 16 * k])
      ringStroke(ctx, rrPath(-halfW, -halfH, halfW * 2, halfH * 2, 18 * k), strParam(v, 'frameColor', '#ff5d8f'), numParam(v, 'frameWidth', 7) * k)
      ctx.setLineDash([])
    }
    ctx.restore()
  }

  // 道具贴纸（卡片四角外侧，夹在画面里）
  const props = listOf(strParam(v, 'props', '🎤|✨|⚡'))
  const propSize = numParam(v, 'propSize', 0.12) * S
  const propDelay = Math.max(0, numParam(v, 'propDelay', 0.2))
  const slots: Array<[number, number]> = [
    [-1, -1],
    [1, -0.9],
    [-1.02, 0.86],
    [1, 0.92],
    [0, -1.12]
  ]
  const m = propSize * 0.6
  props.slice(0, slots.length).forEach((prop, i) => {
    const age = t - propDelay - i * 0.07
    const pop = age <= 0 ? 0 : easeOutBack(clamp01(age / 0.28))
    if (pop <= 0.04) return
    const [ox, oy] = slots[i]
    const px = clamp(cx + ox * halfW, m, W - m)
    const py = clamp(cy + oy * halfH + Math.sin(t * 1.6 + i) * S * 0.006, m, H - m)
    emoji(ctx, prop, px, py, propSize * pop, (hash(i * 9.3) - 0.5) * 0.5)
  })

  // 大标题
  if (title.length) {
    ctx.save()
    ctx.translate(W / 2, titleY)
    ctx.rotate(-0.04)
    drawRun(ctx, title, 0, 0, titleSize, 'center', {
      fill: strParam(v, 'titleColor', '#ffe14d'),
      stroke: strParam(v, 'titleStroke', '#111111'),
      strokeW: numParam(v, 'titleStrokeWidth', 12) * k,
      reveal: clamp01((t - inSec * 0.7) / 0.32)
    })
    ctx.restore()
  }
  drawFlash(ctx, t, v)
}

// ── fx-wg-textfirst 文字先出再露脸 ────────────────────────────────────

function wgTextFirst(work: HTMLCanvasElement, ctx: Ctx, box: Box, item: FxItem, v: MotionValues, tools: WgTools): void {
  const { W, H, S, k, land } = frameOf(work)
  const t = timeOf(item)
  const lines = strParam(v, 'lines', '文字**干货**\n先出现\n找好**节奏**\n再露脸')
    .split('\n')
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 6)
  if (!lines.length) return
  const snap = tools.snapshot('wg-textfirst', work)
  bgOf(ctx, work, v, 'color', '#0c0c10', '#1c1c26')

  const stagger = Math.max(0.05, numParam(v, 'stagger', 0.2))
  const delay = Math.max(0, numParam(v, 'delay', 0.1))
  // 自动露脸：最后一行弹出后马上跟人（「先出干货，找好节奏再露脸」，黄金三秒里要快）
  const personAt = numParam(v, 'personAt', 0) > 0 ? numParam(v, 'personAt', 0) : delay + (lines.length - 1) * stagger + 0.25
  // 字先让位（0.4 秒），让到八成多人像再弹出来，弹出时不压字
  const shape = strParam(v, 'personShape', 'circle')
  const shrink = shape !== 'none' && boolParam(v, 'shrink', true)
  const sh = shrink ? easeOutCubic((t - personAt) / 0.4) : 0
  const showAt = personAt + (shrink ? 0.2 : 0)
  const pU = shape === 'none' ? 0 : enterOf(t - showAt, v, 0.35)

  // 两个阶段的字号 / 字块位置：先整块居中放大；露脸后竖屏缩小上推、横屏靠左
  const chars = lines.map(markup)
  const n = chars.length
  const gapK = numParam(v, 'lineGap', 1.3)
  const blockOf = (s: number): number => s * (1 + gapK * (n - 1))
  const base = numParam(v, 'lineSize', 0.13) * S
  const size1 = Math.min(fitLines(ctx, chars, base, W * (land ? 0.8 : 0.88)), (H * 0.8) / (1 + gapK * (n - 1)))
  const size2 = land
    ? Math.min(fitLines(ctx, chars, base, W * 0.42), (H * 0.82) / (1 + gapK * (n - 1)))
    : Math.min(fitLines(ctx, chars, base * 0.9, W * 0.88), (H * 0.36) / (1 + gapK * (n - 1)))
  const top1 = H * 0.46 - blockOf(size1) / 2
  const top2 = land ? H * 0.5 - blockOf(size2) / 2 : H * 0.07
  const size = lerp(size1, size2, sh)
  const top = lerp(top1, top2, sh)
  const leftAlign = strParam(v, 'align', 'center') === 'left'
  const style = {
    fill: strParam(v, 'color', '#ffffff'),
    accent: strParam(v, 'accent', '#ff3b3b'),
    stroke: strParam(v, 'stroke', '#000000'),
    strokeW: numParam(v, 'strokeWidth', 8) * k
  }
  chars.forEach((line, i) => {
    const age = t - delay - i * stagger
    if (age <= 0) return
    const pop = easeOutBack(clamp01(age / 0.3))
    // 横屏露脸后字块居中在左半边（左对齐时靠左边距）
    const left1 = leftAlign ? W * 0.08 : (W - runWidth(ctx, line, size1)) / 2
    const half = land ? W * 0.52 : W
    const left2 = leftAlign ? W * 0.08 : (half - runWidth(ctx, line, size2)) / 2
    const lineW = runWidth(ctx, line, size)
    const y = top + size / 2 + i * size * gapK + (1 - pop) * size * 0.5
    drawRun(ctx, line, lerp(left1, left2, sh) + lineW / 2, y, size * lerp(0.7, 1, pop), 'center', style)
  })

  // 圆窗 / 卡片露脸：竖屏占字块下面的剩余空间，横屏在右半边
  if (shape === 'none' || pU <= 0.001) return
  const fill = clamp(numParam(v, 'personSize', 0.92), 0.3, 1)
  let px = W / 2
  let py = H / 2
  let d = 0
  if (land) {
    px = W * 0.74
    d = Math.min(H * 0.84, W * 0.42) * fill
  } else {
    const areaTop = top2 + blockOf(size2) + H * 0.03
    const areaH = H * 0.96 - areaTop
    d = Math.min(W * 0.8, areaH) * fill
    py = areaTop + areaH / 2
  }
  const pw = shape === 'circle' ? d : d * 0.8
  const enter = strParam(v, 'enter', 'pop')
  let scale = 1
  if (enter === 'slide') py = lerp(py + H * 0.25, py, easeOutBack(pU))
  else if (enter === 'pop') scale = easeOutBack(pU)
  if (scale <= 0.04) return
  ctx.save()
  ctx.translate(px, py)
  ctx.scale(scale, scale)
  faceWindow(ctx, snap, item, box, 0, 0, pw, d, { circle: shape === 'circle', round: 0.06 * S, faceFrac: 0.5, ...framingOf(v) })
  ringStroke(ctx, shape === 'circle' ? circlePath(0, 0, d / 2) : rrPath(-pw / 2, -d / 2, pw, d, 0.06 * S), '#ffffff', Math.max(2, S * 0.014))
  ctx.restore()
  drawFlash(ctx, t - showAt, v)
}

// ── fx-wg-badge 圆头像气泡 ────────────────────────────────────────────

function wgBadge(work: HTMLCanvasElement, ctx: Ctx, box: Box, item: FxItem, v: MotionValues, tools: WgTools): void {
  const { W, H, S, k, land } = frameOf(work)
  const t = timeOf(item)
  const inSec = Math.max(0.05, numParam(v, 'inSec', 0.4))
  const snap = tools.snapshot('wg-badge', work)
  const u = enterOf(t, v, 0.4)
  bgOf(ctx, work, v, 'grid', '#0d0d12', '#23232e')

  const ring = numParam(v, 'ringWidth', 16) * k
  const badge = markup(strParam(v, 'badge', '第1招').trim())
  const pinyin = strParam(v, 'pinyin', '').trim()
  const word = markup(strParam(v, 'word', '充满**网感**'))
  // 横屏：左圆右字，字列从圆的右边开始；右侧整列更宽裕，字号放大 1.3 倍
  let d = numParam(v, 'size', 0.66) * S
  let cx = W / 2
  let colX = W / 2
  let colW = W * 0.88
  if (land) {
    d = Math.min(d * 1.12, H * 0.74)
    cx = Math.max(W * 0.28, d / 2 + W * 0.06)
    const colLeft = cx + d / 2 + W * 0.04
    colW = W * 0.95 - colLeft
    colX = colLeft + colW / 2
  }
  const boost = land ? 1.3 : 1
  const badgeSize = fitSize(ctx, badge, numParam(v, 'badgeSize', 0.1) * S * boost, colW)
  const pinyinSize = Math.max(S * 0.03, numParam(v, 'pinyinSize', 0.05) * S * boost)
  const wordSize = fitSize(ctx, word, numParam(v, 'wordSize', 0.14) * S * boost, colW)
  // 文字列：标签 → 拼音 → 大词
  const rows = [badge.length ? badgeSize * 1.4 : 0, pinyin ? pinyinSize * 1.7 : 0, word.length ? wordSize * 1.3 : 0]
  const colH = rows[0] + rows[1] + rows[2]

  // 竖屏：圆在上、字在下，整组居中偏上
  let cy = H / 2
  let colTop = H / 2 - colH / 2
  if (!land) {
    d = Math.min(d, H * 0.9 - colH - ring - H * 0.03)
    const total = d + ring + H * 0.025 + colH
    cy = H * 0.47 - total / 2 + d / 2
    colTop = cy + d / 2 + ring / 2 + H * 0.025
  }

  const enter = strParam(v, 'enter', 'pop')
  let scale = 1
  let y = cy
  if (enter === 'drop') y = lerp(cy - H * 0.3, cy, easeOutBack(u))
  else if (enter === 'pop') scale = easeOutBack(u)
  if (scale > 0.04) {
    ctx.save()
    ctx.translate(cx, y)
    ctx.scale(scale, scale)
    faceWindow(ctx, snap, item, box, 0, 0, d, d, { circle: true, faceFrac: 0.52, ...framingOf(v) })
    ringStroke(ctx, circlePath(0, 0, d / 2), strParam(v, 'ringColor', '#ffffff'), ring)
    ctx.restore()
  }

  // 斜贴纸标签（第N招）
  let rowY = colTop
  if (badge.length) {
    ctx.save()
    ctx.translate(colX, rowY + rows[0] / 2)
    ctx.rotate((numParam(v, 'badgeTilt', -6) * Math.PI) / 180)
    drawRun(ctx, badge, 0, 0, badgeSize, 'center', {
      fill: strParam(v, 'badgeColor', '#ffffff'),
      accent: '#ffd23a',
      stroke: strParam(v, 'badgeStroke', '#111111'),
      strokeW: badgeSize * 0.14,
      reveal: clamp01((t - inSec * 0.6) / 0.25)
    })
    ctx.restore()
  }
  rowY += rows[0]
  if (pinyin) {
    ctx.save()
    ctx.globalAlpha = clamp01((t - inSec * 0.7) / 0.25)
    label(ctx, pinyin, colX, rowY + rows[1] / 2, pinyinSize, strParam(v, 'pinyinColor', '#ff4d4d'), { weight: 700, maxW: colW, spacing: 1.05 })
    ctx.restore()
  }
  rowY += rows[1]
  if (word.length) {
    drawRun(ctx, word, colX, rowY + rows[2] / 2, wordSize, 'center', {
      fill: strParam(v, 'wordColor', '#ffffff'),
      accent: strParam(v, 'wordAccent', '#ff4d4d'),
      stroke: strParam(v, 'wordStroke', '#111111'),
      strokeW: wordSize * 0.1,
      reveal: clamp01((t - inSec * 0.75) / 0.3)
    })
  }
  drawFlash(ctx, t, v)
}

// ── fx-wg-bigtype 大字压人 ────────────────────────────────────────────

/** 逐字弹出：left = 从左往右；pop / flash = 从中间往两边 */
function charPop(enter: string, t: number, inSec: number, stagger: number, i: number, n: number): number {
  if (enter === 'none' || enter === 'flash') return 1
  const start = enter === 'left' ? i * stagger : Math.abs(i - (n - 1) / 2) * stagger
  return lerp(0.35, 1, easeOutBack(clamp01((t - start) / inSec)))
}

function wgBigType(work: HTMLCanvasElement, ctx: Ctx, box: Box, item: FxItem, v: MotionValues, tools: WgTools): void {
  const { W, H, S, k } = frameOf(work)
  const t = timeOf(item)
  const chars = markup(strParam(v, 'text', 'LUXURY'))
  if (!chars.length) return
  const inSec = Math.max(0.05, numParam(v, 'inSec', 0.35))
  const stagger = Math.max(0, numParam(v, 'stagger', 0.05))
  const mode = strParam(v, 'mode', 'auto')
  const snap = mode === 'front' ? null : tools.snapshot('wg-bigtype', work)
  const enter = strParam(v, 'enter', 'pop')
  const face = faceRect(item, box, snap)

  const spread = numParam(v, 'spread', 1.08)
  const size = fitSize(ctx, chars, numParam(v, 'size', 0.3) * S, W * 0.9, { spacing: spread })
  const total = runWidth(ctx, chars, size, { spacing: spread })
  const outline = strParam(v, 'fill', 'solid') === 'outline'
  const cx = clamp(numParam(v, 'x', 0.5) * W, total / 2, W - total / 2)

  const paint = (behind: boolean): void => {
    // 人后：字心略高于头顶（头顶 ≈ face.y - 0.13h，只挡中间几个字的下三分之一，像杂志刊头）；人前：放到下巴以下，不挡脸
    const auto = behind ? face.y - face.h * 0.13 - size * 0.16 : Math.max(H * 0.5, face.y + face.h + size * 0.58)
    const y = clamp(auto + numParam(v, 'dy', 0) * H, size * 0.62, H - size * 0.62)
    ctx.save()
    ctx.translate(cx, y)
    ctx.rotate((numParam(v, 'rotate', 0) * Math.PI) / 180)
    if (boolParam(v, 'shadow', true)) {
      ctx.shadowColor = strParam(v, 'shadowColor', '#000000')
      ctx.shadowOffsetX = 8 * k
      ctx.shadowOffsetY = 8 * k
    }
    drawRun(ctx, chars, 0, 0, size, 'center', {
      fill: outline ? 'rgba(0,0,0,0)' : strParam(v, 'color', '#ffffff'),
      accent: outline ? 'rgba(0,0,0,0)' : strParam(v, 'accent', '#ffd23a'),
      stroke: strParam(v, 'stroke', '#111111'),
      strokeW: numParam(v, 'strokeWidth', 14) * k,
      spacing: spread,
      pop: (i, n) => charPop(enter, t, inSec, stagger, i, n)
    })
    ctx.restore()
  }
  paintBehindPerson(work, ctx, box, item, snap, paint)
  drawFlash(ctx, t, v)
}

// ── fx-wg-cardsfan 旋转三卡 ───────────────────────────────────────────

function wgCardsFan(work: HTMLCanvasElement, ctx: Ctx, box: Box, item: FxItem, v: MotionValues, tools: WgTools): void {
  const { W, H, S, k } = frameOf(work)
  const t = timeOf(item)
  const n = clamp(Math.round(numParam(v, 'count', 3)), 2, 4)
  const inSec = Math.max(0.05, numParam(v, 'inSec', 0.4))
  const stagger = Math.max(0, numParam(v, 'stagger', 0.12))
  const snap = tools.snapshot('wg-cardsfan', work)
  const matted = Boolean(snap) && isMatted(work, ctx, box, item)
  const icons = listOf(strParam(v, 'icons', '📱|📸|🎬'))
  const labels = strParam(v, 'labels', '')
    .split('|')
    .map((s) => s.trim())
  const imgKeys = ['img', 'img2', 'img3', 'img4']

  // 椭圆轨道绕着人：中心对准脸，竖屏整圈落在下巴以下，横屏放不下就贴底、两侧绕开脸
  const face = faceRect(item, box, snap)
  const fcx = face.x + face.w / 2
  const chin = face.y + face.h * 0.92
  let cardW = numParam(v, 'cardW', 0.32) * S
  let cardH = numParam(v, 'cardH', 0.42) * S
  const fit = Math.min(1, (H * 0.96) / (cardH * 1.9))
  cardW *= fit
  cardH *= fit
  const ry = cardH * clamp01(numParam(v, 'flatten', 0.32))
  const backScale = 0.78
  const cyMin = chin + ry + (cardH * backScale) / 2
  // 前排卡转正后的外接框（含倾角、弹入过冲）离底边留 4% 短边
  const cyMax = H - S * 0.04 - ry - cardH * 0.56
  const cy = cyMin <= cyMax ? lerp(cyMin, cyMax, 0.3) : cyMax
  const rx = clamp(face.w * 0.95 + cardW * 0.5, cardW * 0.6, Math.min(fcx, W - fcx) - cardW * 0.56)
  const baseTilt = (numParam(v, 'tilt', 8) * Math.PI) / 180
  const style = strParam(v, 'cardStyle', 'polaroid')
  const borderC = strParam(v, 'borderColor', '#ffffff')
  const borderW = numParam(v, 'borderWidth', 14) * k
  const spin = (numParam(v, 'speed', 18) * Math.PI) / 180
  const radius = style === 'round' ? 18 * k : 2 * k

  const cards = Array.from({ length: n }, (_, i) => {
    const age = t - i * stagger
    const u = age <= 0 ? 0 : easeOutBack(clamp01(age / inSec))
    const angle = Math.PI / 2 + (i * Math.PI * 2) / n + spin * t
    const depth = Math.sin(angle)
    const s = lerp(backScale, 1, (depth + 1) / 2)
    const x = fcx + Math.cos(angle) * rx
    const y = cy + depth * ry
    // 没抠像时转到后排、又挡着脸的卡淡出（像绕到人身后去了）
    const hitsFace = Math.abs(x - fcx) < face.w / 2 + (cardW * s) / 2 && y - (cardH * s) / 2 < face.y + face.h
    const alpha = !matted && hitsFace && depth < 0 ? clamp01((depth + 0.55) / 0.45) : 1
    return { i, u, x, y, s, depth, alpha, rot: baseTilt * Math.cos(angle) }
  }).sort((a, b) => a.depth - b.depth)

  const drawCard = (card: (typeof cards)[number]): void => {
    if (card.u <= 0.04 || card.alpha <= 0.01) return
    const pict = pictOf(tools.image(strParam(v, imgKeys[card.i] ?? 'img', '')))
    const sc = card.s * lerp(0.6, 1, card.u)
    ctx.save()
    ctx.globalAlpha = card.alpha
    ctx.translate(card.x, card.y)
    ctx.rotate(card.rot)
    ctx.scale(sc, sc)
    const outer = rrPath(-cardW / 2, -cardH / 2, cardW, cardH, radius)
    ctx.save()
    if (boolParam(v, 'shadow', true)) {
      ctx.shadowColor = 'rgba(0,0,0,0.45)'
      ctx.shadowBlur = 26 * k
      ctx.shadowOffsetY = 14 * k
    }
    ctx.fillStyle = borderC
    ctx.fill(outer)
    ctx.restore()
    const pad = style === 'polaroid' ? borderW : borderW * 0.5
    const px = -cardW / 2 + pad
    const py = -cardH / 2 + pad
    const pw = cardW - pad * 2
    const ph = cardH - pad * 2 - (style === 'polaroid' ? cardH * 0.16 : 0)
    ctx.save()
    ctx.clip(rrPath(px, py, pw, ph, style === 'round' ? 12 * k : 2 * k))
    if (pict) cover(ctx, pict, px, py, pw, ph)
    else if (snap) faceWindow(ctx, snap, item, box, px + pw / 2, py + ph / 2, pw, ph, { faceFrac: 0.42 })
    else {
      ctx.fillStyle = '#1f2937'
      ctx.fillRect(px, py, pw, ph)
      emoji(ctx, icons[card.i] ?? '✨', px + pw / 2, py + ph / 2, Math.min(pw, ph) * 0.5)
    }
    ctx.restore()
    const text = labels[card.i] ?? ''
    if (text) {
      const room = style === 'polaroid' ? cardH * 0.16 + pad : pad
      label(ctx, text, 0, cardH / 2 - room / 2 - (style === 'polaroid' ? 0 : pad), Math.min(cardH * 0.1, room * 0.62), '#111111', {
        weight: 800,
        maxW: pw
      })
    }
    ctx.restore()
  }

  if (matted && snap) {
    // 后排卡 → 人 → 前排卡：卡从人身后绕过去
    ctx.save()
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.clearRect(0, 0, W, H)
    ctx.restore()
    cards.filter((card) => card.depth < 0).forEach(drawCard)
    ctx.drawImage(snap, 0, 0)
    cards.filter((card) => card.depth >= 0).forEach(drawCard)
  } else {
    cards.forEach(drawCard)
  }
}

// ── fx-wg-collage 拼贴空间 ────────────────────────────────────────────

function wgCollage(work: HTMLCanvasElement, ctx: Ctx, box: Box, item: FxItem, v: MotionValues, tools: WgTools): void {
  const { W, H, S, k, land } = frameOf(work)
  const t = timeOf(item)
  const inSec = Math.max(0.05, numParam(v, 'inSec', 0.35))
  const stagger = Math.max(0, numParam(v, 'stagger', 0.08))
  const enter = strParam(v, 'enter', 'pop')
  const snap = tools.snapshot('wg-collage', work)
  const face = faceRect(item, box, snap)
  const dim = clamp01(numParam(v, 'bgDim', 0.8))
  const popAt = (i: number): number => {
    const age = t - i * stagger
    return age <= 0 ? 0 : enter === 'none' ? 1 : easeOutBack(clamp01(age / inSec))
  }

  // 撕纸色条（左上 / 右下，条上压字）+ 撕边照片（人两侧）；pick = 这一遍画哪几个（0 = 上面那组，1 = 下面那组）
  const stripW = numParam(v, 'stripWidth', 0.15) * S
  const tilt = (numParam(v, 'tilt', -10) * Math.PI) / 180
  const len = land ? W * 0.5 : W * 0.86
  const strips: Array<[number, number, number, string, string, number]> = [
    [-W * 0.04, H * (land ? 0.13 : 0.1), 0, strParam(v, 'strip1', '#2f6f4f'), strParam(v, 'title', '空间效果'), 7],
    [W * 1.04, H * (land ? 0.87 : 0.9), Math.PI, strParam(v, 'strip2', '#e85d4a'), strParam(v, 'sub', '立刻拉满'), 23]
  ]
  const photos = [pictOf(tools.image(strParam(v, 'img', ''))), pictOf(tools.image(strParam(v, 'img2', '')))]
  const layer = (pick: number[]): void => {
    if (boolParam(v, 'strips', true)) {
      strips.forEach(([x0, y0, flip, color, text, seed], i) => {
        if (!pick.includes(i)) return
        const u = easeOutCubic((t - i * 0.12) / inSec)
        if (u <= 0.02) return
        ctx.save()
        ctx.translate(x0, y0)
        ctx.rotate(tilt + flip)
        ctx.scale(u, 1)
        ctx.fillStyle = color
        ctx.globalAlpha = 0.95
        ctx.fill(tornPath(0, -stripW / 2, len, stripW, seed, 10 * k))
        ctx.restore()
        const chars = markup(text.trim())
        if (!chars.length || u < 0.6) return
        // 字沿条摆正（不跟着 flip 倒过来），落在画面里那一段的中间
        const mid = flip ? -len * 0.5 : len * 0.52
        const tx = x0 + Math.cos(tilt) * mid
        const ty = y0 + Math.sin(tilt) * mid
        const size = fitSize(ctx, chars, stripW * 0.62, len * 0.8)
        ctx.save()
        ctx.translate(tx, ty)
        ctx.rotate(tilt)
        drawRun(ctx, chars, 0, 0, size, 'center', {
          fill: strParam(v, 'accent', '#ffd23a'),
          stroke: '#111111',
          strokeW: size * 0.12,
          reveal: clamp01((u - 0.6) / 0.4)
        })
        ctx.restore()
      })
    }
    photos.forEach((pict, i) => {
      if (!pict || !pick.includes(i)) return
      const u = popAt(i + 1)
      if (u <= 0.04) return
      const { w, h } = fitAspect(pict, S * (land ? 0.44 : 0.36), S * (land ? 0.36 : 0.32))
      // 竖屏：右上 / 左下；横屏：人两侧
      const side = i === 0 ? 1 : -1
      const px = clamp(side > 0 ? face.x + face.w + w * 0.42 : face.x - w * 0.42, w * 0.55, W - w * 0.55)
      const py = land ? H * (i === 0 ? 0.36 : 0.64) : i === 0 ? face.y + h * 0.2 : face.y + face.h + h * 0.7
      ctx.save()
      ctx.translate(px, clamp(py, h * 0.6, H - h * 0.6))
      ctx.rotate((i === 0 ? 6 : -5) * (Math.PI / 180))
      ctx.scale(u, u)
      ctx.save()
      ctx.shadowColor = 'rgba(0,0,0,0.35)'
      ctx.shadowBlur = 18 * k
      ctx.shadowOffsetY = 8 * k
      ctx.fillStyle = '#fbfaf5'
      ctx.fill(tornPath(-w / 2 - 12 * k, -h / 2 - 12 * k, w + 24 * k, h + 24 * k, 31 + i, 8 * k))
      ctx.restore()
      ctx.clip(tornPath(-w / 2, -h / 2, w, h, 31 + i, 5 * k))
      cover(ctx, pict, -w / 2, -h / 2, w, h)
      ctx.restore()
    })
  }
  // 抠像时：上面那组藏到头后面；下面那组压在人身前（放人后会被身体整条挡没）
  const matted = paintBehindPerson(work, ctx, box, item, snap, (behind) => {
    if (!behind && snap && dim < 0.999) {
      ctx.save()
      ctx.setTransform(1, 0, 0, 1, 0, 0)
      ctx.clearRect(0, 0, W, H)
      ctx.filter = `brightness(${dim.toFixed(3)})`
      ctx.drawImage(snap, 0, 0)
      ctx.restore()
    }
    layer(behind ? [0] : [0, 1])
  })
  if (matted) layer([1])

  // 前景：道具贴纸绕着脸摆开（避开脸、夹在画面里）
  const props = listOf(strParam(v, 'props', '📢|📷|⚡|💥|🎬'))
  const propSize = numParam(v, 'propSize', 0.12) * S
  const spread = numParam(v, 'propSpread', 1)
  const fcx = face.x + face.w / 2
  const fcy = face.y + face.h / 2
  const rx = (face.w / 2 + propSize * 0.75) * spread * (land ? 1.5 : 1.1)
  const ry = (face.h / 2 + propSize * 0.6) * spread
  const floatAmp = boolParam(v, 'float', true) ? numParam(v, 'floatAmp', 10) * k : 0
  const speed = numParam(v, 'speed', 0.7)
  const m = propSize * 0.6
  props.slice(0, 8).forEach((prop, i) => {
    const u = popAt(i + 2)
    if (u <= 0.04) return
    const angle = -Math.PI * 0.85 + (i / Math.max(1, props.length - 1)) * Math.PI * 1.7 + (hash(i * 3.7) - 0.5) * 0.3
    const px = clamp(fcx + Math.cos(angle) * rx, m, W - m)
    const py = clamp(fcy + Math.sin(angle) * ry + Math.sin(t * speed * Math.PI * 2 + i) * floatAmp, m, H - m)
    const drop = enter === 'drop' ? lerp(-S * 0.12, 0, u) : 0
    emoji(ctx, prop, px, py + drop, propSize * lerp(0.4, 1, u), (hash(i * 5.1) - 0.5) * 0.6)
  })
  drawFlash(ctx, t, v)
}

// ── 入口 ──────────────────────────────────────────────────────────────

/** work 阶段：按效果条顺序逐个改写本层画面 */
export function applyWgWork(work: HTMLCanvasElement, ctx: Ctx, box: Box, effects: FxItem[], tools: WgTools): void {
  for (const item of effects) {
    if (!WG_IDS.has(item.id)) continue
    const v = tools.values(item)
    ctx.save()
    try {
      withPaintObjects(ctx,v,(surface,at)=>{
        const ctx=surface
        const timed=at==null?item:{...item,time:at,progress:at/Math.max(.001,item.duration??1)}
        if (timed.id === 'fx-wg-torn') wgTorn(work, ctx, box, timed, v, tools)
        else if (timed.id === 'fx-wg-textfirst') wgTextFirst(work, ctx, box, timed, v, tools)
        else if (timed.id === 'fx-wg-badge') wgBadge(work, ctx, box, timed, v, tools)
        else if (timed.id === 'fx-wg-bigtype') wgBigType(work, ctx, box, timed, v, tools)
        else if (timed.id === 'fx-wg-cardsfan') wgCardsFan(work, ctx, box, timed, v, tools)
        else if (timed.id === 'fx-wg-collage') wgCollage(work, ctx, box, timed, v, tools)
      },item.time??0)
    } finally {
      ctx.restore()
    }
  }
}

/** 面板缩略图 */
export function paintWgThumb(ctx: Ctx, id: string, width: number, height: number): boolean {
  if (!WG_IDS.has(id)) return false
  const g = ctx.createLinearGradient(0, 0, 0, height)
  g.addColorStop(0, '#2b2138')
  g.addColorStop(1, '#120d1a')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, width, height)
  const cx = width / 2
  const cy = height / 2
  const s = Math.min(width, height)
  const bold = (text: string, x: number, y: number, size: number, fill: string, accent = '#ff3b3b'): void => {
    drawRun(ctx, markup(text), x, y, size, 'center', { fill, accent, stroke: '#111111', strokeW: size * 0.1 })
  }
  ctx.save()
  if (id === 'fx-wg-torn') {
    ctx.save()
    ctx.translate(cx, cy - s * 0.06)
    ctx.rotate(-0.12)
    ctx.fillStyle = '#fdfcf8'
    ctx.fill(tornPath(-s * 0.34, -s * 0.2, s * 0.68, s * 0.4, 11, s * 0.02))
    ctx.fillStyle = '#7c5cff'
    ctx.fill(tornPath(-s * 0.3, -s * 0.16, s * 0.6, s * 0.3, 11, s * 0.015))
    ctx.strokeStyle = '#ff5d8f'
    ctx.lineWidth = s * 0.022
    ctx.setLineDash([s * 0.05, s * 0.03])
    ctx.stroke(rrPath(-s * 0.42, -s * 0.28, s * 0.84, s * 0.56, s * 0.03))
    ctx.restore()
    bold('开篇', cx, cy + s * 0.38, s * 0.2, '#ffe14d')
  } else if (id === 'fx-wg-textfirst') {
    bold('文字**干货**', cx, cy - s * 0.2, s * 0.17, '#ffffff')
    bold('**再露脸**', cx, cy + s * 0.02, s * 0.17, '#ffffff')
    ctx.beginPath()
    ctx.arc(cx, cy + s * 0.3, s * 0.13, 0, Math.PI * 2)
    ctx.fillStyle = '#64748b'
    ctx.fill()
    ctx.strokeStyle = '#ffffff'
    ctx.lineWidth = s * 0.02
    ctx.stroke()
  } else if (id === 'fx-wg-badge') {
    ctx.beginPath()
    ctx.arc(cx, cy - s * 0.08, s * 0.28, 0, Math.PI * 2)
    ctx.fillStyle = '#64748b'
    ctx.fill()
    ctx.strokeStyle = '#ffffff'
    ctx.lineWidth = s * 0.035
    ctx.stroke()
    bold('第1招', cx, cy + s * 0.32, s * 0.15, '#ffffff')
  } else if (id === 'fx-wg-bigtype') {
    bold('LUXURY', cx, cy, s * 0.22, '#ffffff')
  } else if (id === 'fx-wg-cardsfan') {
    ;[-1, 0, 1].forEach((i) => {
      ctx.save()
      ctx.translate(cx + i * s * 0.26, cy + Math.abs(i) * s * 0.03)
      ctx.rotate(i * 0.22)
      ctx.fillStyle = '#ffffff'
      ctx.fill(rrPath(-s * 0.12, -s * 0.17, s * 0.24, s * 0.34, s * 0.01))
      ctx.fillStyle = '#334155'
      ctx.fillRect(-s * 0.09, -s * 0.13, s * 0.18, s * 0.22)
      ctx.restore()
    })
  } else {
    ctx.fillStyle = '#2f6f4f'
    ctx.fill(tornPath(0, s * 0.1, width * 0.6, s * 0.14, 7, s * 0.015))
    ctx.fillStyle = '#e85d4a'
    ctx.fill(tornPath(width * 0.4, s * 0.74, width * 0.6, s * 0.14, 23, s * 0.015))
    emoji(ctx, '📢', cx - s * 0.26, cy - s * 0.08, s * 0.16, -0.2)
    emoji(ctx, '⚡', cx + s * 0.26, cy + s * 0.06, s * 0.15, 0.15)
  }
  ctx.restore()
  return true
}
