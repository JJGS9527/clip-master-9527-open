/**
 * 「多层版式」第一种剪辑风格（方格纸上下分屏）的元件车间：版式、片头、片尾、章节卡、整屏重点、点缀。
 * 素材区里放的内容（素材卡、清单、对比、大数字、图表、时间轴、金句、问答、设备框、并列词）在 fxEb3s1Zone.ts。
 *
 * 一条风格 1 的片子 = 这些元件按讲的内容编排出来：
 *   片头 fx-eb3s1-opener → 整屏口播（重点处 fx-eb3s1-hit 推近 + 字）→ 硬切进上下分屏
 *   （fx-eb3s1-page 加在抠好的那层上 + 素材区元件叠在它上面）→ 硬切回整屏 → 换章节 fx-eb3s1-chapter → … → 片尾 fx-eb3s1-ending。
 * 每个元件的版式、动画、样式都在这里写死成代码，参数（文字、颜色、时间点、变体）由剪辑的人 / 模型按内容填。
 *
 * 画法共用 fxEb3s1Kit.ts（纸面、强调色、3D 字、手绘小件、人物窗），所以换哪个元件都还是同一个风格。
 * 眉头注释不 import 引擎（技能索引自检会把引擎换成桩），元件表照本文件写，改元件时一起改。
 */
import { boolParam, numParam as wnum, strParam as wstr, type MotionParamDef, type MotionValues } from './motionParams'
import { rrPath } from './fxZen'
import type { Eb3EffectDef, Eb3Painter } from './fxEb3'
import { B, R, Sel, T, clamp, clamp01, faceRect, faceWindow, frameOf, hash, isMatted, lerp, sec, setFont, timeOf, type Box, type Ctx } from './fxWgKit'
import {
  S1_ACCENTS,
  S1_PAPERS,
  S1_TITLE_ANIMS,
  S1_TITLE_STYLES,
  S1_WINDOWS,
  TAU,
  accentOf,
  arrow,
  check,
  drawMarkupLine,
  drawPaper,
  drawPersonWindow,
  drawTitleBlock,
  eBack,
  eIn,
  eInOut,
  eOut,
  eSpring,
  originalFrame,
  paperOf,
  scribbleCircle,
  sparkle,
  star,
  tape,
  text3d,
  wave,
  windowGeom,
  wobbly,
  type Accent,
  type LineStyle
} from './fxEb3s1Kit'
import { pipes } from './fxEb3s1Zone'

// ── 共用参数 ──────────────────────────────────────────────────────────

export const S1_FONTS: Array<[string, string]> = [
  ['sans', '粗黑体（默认）'],
  ['douyin', '抖音美好体（圆润粗体）'],
  ['kuaile', '站酷快乐体（可爱圆体）'],
  ['marker', '手写漫黑（手写感）'],
  ['unbounded', '西文宽粗（英文标题用）']
]

export const P_PAPER = (): MotionParamDef => Sel('paper', '纸面', 'look', 'lavender', S1_PAPERS)
export const P_ACCENT = (): MotionParamDef => Sel('accent', '强调色（一条片子只用一种）', 'look', 'blue', S1_ACCENTS)
export const P_DRIFT = (def = 0.15): MotionParamDef => R('drift', '格子慢慢漂移（0 = 不动）', 'anim', 0, 1, 0.01, def)
export const P_DOODLE = (): MotionParamDef => B('doodle', '四角淡淡的手绘涂鸦', 'look', false)
export const P_IN = (def = 0.5): MotionParamDef => sec(R('inSec', '入场时长', 'anim', 0, 2, 0.01, def))
export const P_OUT = (def = 0.35): MotionParamDef => sec(R('outSec', '退场时长', 'anim', 0, 2, 0.01, def))

const TITLE_PARAMS = (def: string, size = 0.1): MotionParamDef[] => [
  T('title', '标题（| 分行，**词** 是强调词）', def),
  Sel('titleStyle', '强调词写法', 'look', '3d', S1_TITLE_STYLES),
  Sel('titleAnim', '标题入场', 'anim', 'drop', S1_TITLE_ANIMS),
  Sel('titleFont', '标题字体', 'look', 'sans', S1_FONTS),
  R('titleSize', '标题字号（占短边）', 'look', 0.04, 0.16, 0.002, size),
  R('titleY', '标题纵向位置（中线，占画面高）', 'transform', 0.04, 0.5, 0.005, 0.12)
]

function titleStyle(v: MotionValues, acc: Accent, ink: string, t: number, inSec: number): Omit<LineStyle, 'row'> {
  return {
    style: wstr(v, 'titleStyle', '3d'),
    anim: wstr(v, 'titleAnim', 'drop'),
    family: wstr(v, 'titleFont', 'sans'),
    ink,
    acc,
    t,
    inSec: Math.max(0.2, inSec)
  }
}

/** 小标签（kicker）：强调色描边胶囊 + 字，入场跟着标题 */
function kickerPill(ctx: Ctx, text: string, cx: number, cy: number, size: number, acc: Accent, dark: boolean, k: number): void {
  if (!text.trim() || k <= 0.001) return
  setFont(ctx, size, { family: 'sans', weight: 800 })
  const w = ctx.measureText(text).width + size * 1.5
  const h = size * 1.8
  ctx.save()
  ctx.globalAlpha *= clamp01(k * 1.5)
  ctx.translate(cx, cy)
  const s = clamp(eBack(k, 1.4), 0.4, 1.1)
  ctx.scale(s, s)
  ctx.fillStyle = dark ? 'rgba(255,255,255,0.12)' : '#ffffff'
  ctx.fill(rrPath(-w / 2, -h / 2, w, h, h / 2))
  ctx.strokeStyle = acc.solid
  ctx.lineWidth = Math.max(2, size * 0.12)
  ctx.stroke(rrPath(-w / 2, -h / 2, w, h, h / 2))
  ctx.fillStyle = dark ? '#ffffff' : acc.lo
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(text, 0, size * 0.05)
  ctx.restore()
}

/** 进度点（pager = "2/5"）：第几个亮强调色、拉长 */
function pagerDots(ctx: Ctx, raw: string, cx: number, cy: number, S: number, acc: Accent, dark: boolean): void {
  const m = raw.match(/^\s*(\d+)\s*\/\s*(\d+)\s*$/)
  if (!m) return
  const cur = clamp(parseInt(m[1], 10), 1, 12)
  const n = clamp(parseInt(m[2], 10), 1, 12)
  const r = S * 0.009
  const gap = S * 0.03
  const widths = Array.from({ length: n }, (_, i) => (i + 1 === cur ? r * 5 : r * 2))
  const total = widths.reduce((a, b) => a + b, 0) + gap * 0.4 * (n - 1)
  let x = cx - total / 2
  ctx.save()
  for (let i = 0; i < n; i += 1) {
    ctx.fillStyle = i + 1 === cur ? acc.solid : dark ? 'rgba(255,255,255,0.35)' : 'rgba(30,30,60,0.2)'
    ctx.fill(rrPath(x, cy - r, widths[i], r * 2, r))
    x += widths[i] + gap * 0.4
  }
  ctx.restore()
}

// ── 元件表 ────────────────────────────────────────────────────────────

export const EB3S1_EFFECT_ASSETS: Eb3EffectDef[] = [
  {
    id: 'fx-eb3s1-page',
    name: '风格1·分屏版式（方格纸 + 顶部标题 + 底部人物窗，人头探出窗沿；素材区的内容用风格1的其他元件叠上去）',
    category: 'eb3',
    durationFrames: 180,
    params: [
      P_PAPER(),
      P_ACCENT(),
      P_DRIFT(),
      P_DOODLE(),
      R('gridSize', '格子密度（一行几格）', 'look', 12, 40, 1, 22),
      T('kicker', '标题上方的小标签（例：PART 01 / 第一步；空 = 不要）', ''),
      ...TITLE_PARAMS('Plan A Month|in **60s**'),
      T('pager', '标题下的进度点（例：2/5 = 一共 5 个、讲到第 2 个；空 = 不要）', ''),
      Sel('win', '人物窗样式', 'look', 'full', S1_WINDOWS),
      R('winH', '人物窗高度（占画面高）', 'look', 0.15, 0.6, 0.01, 0.3),
      R('winRound', '人物窗圆角', 'look', 0, 0.12, 0.005, 0.035),
      Sel('winBorder', '人物窗描边', 'look', 'soft', [
        ['soft', '细亮边（默认）'],
        ['accent', '强调色粗边']
      ]),
      // 竖屏才有拍立得窗（横屏被 windowGeom 改成 full / circle / none）
      { ...T('winCaption', '拍立得下边的手写字（人物窗 = 拍立得时用）', ''), when: [{ key: 'win', is: ['polaroid'] }] },
      Sel('winAnim', '人物窗入场', 'anim', 'rise', [
        ['rise', '从下面升上来（默认）'],
        ['pop', '弹出来'],
        ['fade', '淡入'],
        ['none', '直接出现']
      ]),
      R('earCut', '窗顶边落在脸的哪（脸高比例，0.45 ≈ 耳朵；抠像时生效，越大头探出越多）', 'look', 0, 1, 0.01, 0.45),
      R('personScale', '人物大小', 'transform', 0.5, 1.6, 0.01, 1),
      R('glow', '探出窗沿那截头的外发光', 'look', 0, 1, 0.01, 0.5),
      R('openZoom', '开场先放大再缩到位的倍数（只有第一处分屏用，1 = 不要）', 'anim', 1, 1.4, 0.01, 1),
      { ...sec(R('openSec', '开场缩到位的时长', 'anim', 0, 3, 0.05, 1.1)), when: [{ key: 'openZoom', not: [1] }] },
      P_IN(0.5)
    ]
  },
  {
    id: 'fx-eb3s1-hit',
    name: '风格1·整屏重点（整屏口播时讲到重点：画面硬切推近到脸 + 一行重点字）',
    category: 'eb3',
    durationFrames: 75,
    params: [
      P_ACCENT(),
      R('zoom', '推近倍数', 'transform', 1, 1.6, 0.01, 1.15),
      Sel('move', '怎么推', 'anim', 'cut', [
        ['cut', '硬切推近（一下到位，默认）'],
        ['smooth', '平滑推近（0.25 秒推上去）'],
        ['pulse', '推近再缩回（这条效果结尾缩回去）']
      ]),
      Sel('focus', '往哪推', 'transform', 'face', [
        ['face', '对准脸（默认）'],
        ['center', '画面中心']
      ]),
      B('flash', '推近那一下白闪', 'anim', false),
      B('shake', '推近那一下轻震', 'anim', true),
      Sel('caption', '重点字样式', 'look', 'chip', [
        ['none', '不要字'],
        ['chip', '白色胶囊卡（**词** 3D 强调色）'],
        ['word', '大字（白描边粗字，**词** 3D）'],
        ['marker', '荧光笔（黑字压一道黄荧光笔）'],
        ['sticker', '贴纸（强调词印在歪着的白贴纸上）']
      ]),
      T('text', '重点字（**词** 是强调词）', '效率提高**九倍**'),
      Sel('pos', '字放哪', 'transform', 'chest', [
        ['chest', '胸前（脸下方，默认）'],
        ['top', '画面上方'],
        ['bottom', '画面下方（字幕上面）']
      ]),
      R('textSize', '字号（占短边）', 'look', 0.04, 0.16, 0.002, 0.09),
      P_IN(0.3)
    ]
  },
  {
    id: 'fx-eb3s1-chapter',
    name: '风格1·章节卡（换章节：一张方格纸盖过来，大号章节编号 + 章节名，再揭开到下一段）',
    category: 'eb3',
    durationFrames: 54,
    params: [
      P_PAPER(),
      P_ACCENT(),
      Sel('variant', '怎么盖过来', 'anim', 'slide', [
        ['slide', '整张纸从下往上推过来、再往上推走（默认）'],
        ['grid', '格子一块块翻过来、再一块块翻走'],
        ['iris', '从中间一个圆放大盖满、再从中间开个圆洞揭开'],
        ['wipe', '斜着擦过来、再斜着擦走']
      ]),
      T('kicker', '编号上方的小字', 'PART'),
      T('num', '章节编号（大号 3D 字）', '02'),
      T('text', '章节名（**词** 强调）', '剪辑**风格**'),
      T('sub', '章节名下面一行小字（空 = 不要）', ''),
      Sel('titleStyle', '章节名强调词写法', 'look', '3d', S1_TITLE_STYLES),
      P_IN(0.4),
      P_OUT(0.4)
    ]
  },
  {
    id: 'fx-eb3s1-opener',
    name: '风格1·片头（方格纸上的开场：标题弹出来再揭开进正片；笔记本 / 便利贴 / 倒数 / 杂志封面四种）',
    category: 'eb3',
    durationFrames: 90,
    params: [
      P_PAPER(),
      P_ACCENT(),
      P_DOODLE(),
      Sel('variant', '片头样式', 'look', 'notebook', [
        ['notebook', '笔记本（小字打出来 + 大标题逐词弹出 + 荧光笔划重点，纸往上卷走）'],
        ['stickies', '便利贴（几张便利贴啪啪贴上来、每张一个词，再一起飞走）'],
        ['countdown', '倒数（3 2 1 盖章，标题砸下来，圆洞揭开进正片）'],
        ['cover', '杂志封面（大标题 + 人在圆窗里，镜头推进圆窗进正片）']
      ]),
      T('kicker', '小字（期数 / 栏目，例：VOL.01 / 第 1 期）', 'VOL.01'),
      T('title', '大标题（| 分行，**词** 强调）', '剪辑高手|**9527**'),
      T('sub', '标题下面一行小字', '一个人也能剪出一支团队的片子'),
      { ...T('items', '便利贴上的词（| 分隔，空 = 拆标题）', ''), when: [{ key: 'variant', is: ['stickies'] }] },
      Sel('titleStyle', '强调词写法', 'look', '3d', S1_TITLE_STYLES),
      Sel('titleFont', '标题字体', 'look', 'sans', S1_FONTS),
      P_OUT(0.5)
    ]
  },
  {
    id: 'fx-eb3s1-ending',
    name: '风格1·片尾（方格纸上：回顾清单逐条打勾 + 人像圆头像 + 关注 / 点赞按钮，鼠标点一下关注）',
    category: 'eb3',
    durationFrames: 150,
    params: [
      P_PAPER(),
      P_ACCENT(),
      P_DOODLE(),
      T('title', '标题（**词** 强调）', '今天就聊到**这**'),
      T('items', '回顾清单（| 分隔，0–5 条）', '粗剪|字幕|抠像|包装|AI 对话'),
      T('cta', '按钮（| 分隔，第一个是会被点的那个）', '关注|点赞|收藏'),
      T('done', '点完之后第一个按钮上的字', '已关注'),
      sec(R('clickAt', '鼠标点下去的时间（效果条里第几秒，0 = 自动）', 'anim', 0, 10, 0.05, 0)),
      B('avatar', '左上角人像圆头像（从画面里取）', 'look', true),
      P_IN(0.5)
    ]
  },
  {
    id: 'fx-eb3s1-decor',
    name: '风格1·手绘点缀（星星 / 闪光 / 箭头 / 圈 / 下划线 / 爆炸贴 / 胶带，指一下、圈一下、点个睛）',
    category: 'eb3',
    durationFrames: 60,
    params: [
      P_ACCENT(),
      Sel('kind', '画什么', 'look', 'sparkle', [
        ['sparkle', '闪光（三颗 ✦ 一闪一闪）'],
        ['star', '星星（一颗实心星 + 两颗小的）'],
        ['arrow', '手绘箭头（从起点弯着画到终点）'],
        ['circle', '手绘圈（圈住一块）'],
        ['underline', '手绘下划线'],
        ['burst', '爆炸贴（锯齿圆 + 一两个字，例：NEW / 重点）'],
        ['tape', '胶带（贴在一个角上）'],
        ['wave', '波浪线']
      ]),
      R('x', '位置·横（0 左 – 1 右）', 'transform', 0, 1, 0.005, 0.8),
      R('y', '位置·纵（0 上 – 1 下）', 'transform', 0, 1, 0.005, 0.25),
      R('x2', '箭头终点·横', 'transform', 0, 1, 0.005, 0.6),
      R('y2', '箭头终点·纵', 'transform', 0, 1, 0.005, 0.4),
      R('size', '大小（占短边）', 'transform', 0.02, 0.4, 0.005, 0.08),
      R('rot', '旋转（度）', 'transform', -45, 45, 1, 0),
      Sel('color', '颜色', 'look', 'accent', [
        ['accent', '强调色'],
        ['ink', '墨黑'],
        ['white', '白'],
        ['yellow', '荧光黄']
      ]),
      { ...T('text', '爆炸贴上的字', 'NEW'), when: [{ key: 'kind', is: ['burst'] }] },
      Sel('anim', '出现方式', 'anim', 'draw', [
        ['draw', '画出来（线条一笔画出，默认）'],
        ['pop', '弹出来'],
        ['wiggle', '弹出来后一直轻轻晃']
      ]),
      P_IN(0.45),
      P_OUT(0.2)
    ]
  }
]

export const EB3S1_IDS: ReadonlySet<string> = new Set(EB3S1_EFFECT_ASSETS.map((d) => d.id))
/** 会清空本层重画整屏的元件：同一层上要先画它，再画叠在上面的素材区元件（applyEb3Work 按这个排序） */
export const EB3S1_BASE_IDS: ReadonlySet<string> = new Set(['fx-eb3s1-page'])

// ── 版式 ──────────────────────────────────────────────────────────────

function openZoom(v: MotionValues, t: number): number {
  const z = clamp(wnum(v, 'openZoom', 1), 1, 1.4)
  const s = clamp(wnum(v, 'openSec', 1.1), 0, 3)
  return z > 1.001 && s > 0.01 ? lerp(z, 1, eOut(t / s)) : 1
}

const paintPage: Eb3Painter = (work, ctx, box, item, v, tools) => {
  const { W, H, S, land } = frameOf(work)
  const t = timeOf(item)
  const inSec = clamp(wnum(v, 'inSec', 0.5), 0, 2)
  const matted = isMatted(work, ctx, box, item)
  const snap = tools.snapshot('eb3s1-page', work)
  const face = faceRect(item, box, snap)
  const orig = matted ? originalFrame(tools.image, v, box, W, H) : null
  const acc = accentOf(v)
  const paper = paperOf(v)
  const zoom = openZoom(v, t)
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.clearRect(0, 0, W, H)
  ctx.translate(W / 2, H / 2)
  ctx.scale(zoom, zoom)
  ctx.translate(-W / 2, -H / 2)
  drawPaper(ctx, W, H, v, t)
  // 标题
  const titleCX = land ? W * 0.31 : W / 2
  const titleMaxW = land ? W * 0.52 : W * 0.88
  const titleY = land ? H * 0.15 : clamp(wnum(v, 'titleY', 0.12), 0.04, 0.5) * H
  const size = clamp(wnum(v, 'titleSize', 0.1), 0.03, 0.2) * S
  const raw = wstr(v, 'title', '')
  let [top, bottom] = [titleY, titleY]
  if (raw.trim()) [top, bottom] = drawTitleBlock(ctx, raw, titleCX, titleY, size, titleMaxW, titleStyle(v, acc, paper.ink, wstr(v, 'titleAnim', 'drop') === 'none' ? 99 : t, inSec))
  const kicker = wstr(v, 'kicker', '')
  if (kicker.trim()) kickerPill(ctx, kicker, titleCX, top - size * 0.42, size * 0.3, acc, paper.dark, inSec > 0.01 ? eOut(t / (inSec * 0.8)) : 1)
  const pager = wstr(v, 'pager', '')
  if (pager.trim()) pagerDots(ctx, pager, titleCX, bottom + size * 0.25, S, acc, paper.dark)
  // 人物窗
  if (snap) {
    const g = windowGeom(W, H, S, v, land)
    const winAnim = wstr(v, 'winAnim', 'rise')
    const k = inSec > 0.01 ? clamp01(t / inSec) : 1
    ctx.save()
    if (winAnim === 'rise') ctx.translate(0, (1 - eOut(k)) * g.h * 0.55)
    else if (winAnim === 'pop') {
      const s = clamp(eBack(k, 1.3), 0.2, 1.1)
      ctx.translate(g.x + g.w / 2, g.y + g.h * 0.5)
      ctx.scale(s, s)
      ctx.translate(-(g.x + g.w / 2), -(g.y + g.h * 0.5))
    }
    if (winAnim !== 'none') ctx.globalAlpha = clamp01(k * 1.6)
    drawPersonWindow(ctx, W, H, S, v, acc, snap, orig, box, face, matted, g, item.clipId ?? '')
    ctx.restore()
  }
  ctx.restore()
}

// ── 整屏重点 ──────────────────────────────────────────────────────────

const paintHit: Eb3Painter = (work, ctx, box, item, v, tools) => {
  const { W, H, S } = frameOf(work)
  const t = timeOf(item)
  const dur = Math.max(0.2, item.duration ?? 2)
  const snap = tools.snapshot('eb3s1-hit', work)
  if (!snap) return
  const face = faceRect(item, box, null)
  const acc = accentOf(v)
  const zoomTo = clamp(wnum(v, 'zoom', 1.15), 1, 2)
  const move = wstr(v, 'move', 'cut')
  let k = 1
  if (move === 'smooth') k = eOut(t / 0.25)
  else if (move === 'pulse') k = Math.min(eOut(t / 0.2), eInOut((dur - t) / 0.35))
  const z = lerp(1, zoomTo, k)
  const fx = wstr(v, 'focus', 'face') === 'face' ? face.x + face.w / 2 : W / 2
  const fy = wstr(v, 'focus', 'face') === 'face' ? face.y + face.h * 0.55 : H / 2
  // 轻震：推近后 0.25 秒衰减
  const shake = boolParam(v, 'shake', true) && move !== 'smooth' ? Math.exp(-t * 16) * S * 0.008 : 0
  const sx = Math.sin(t * 90) * shake
  const sy = Math.cos(t * 77) * shake
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.clearRect(0, 0, W, H)
  // 以焦点为中心放大，但画面始终铺满（焦点靠边时往里收）
  const ox = clamp(fx - fx * z, W - W * z, 0)
  const oy = clamp(fy - fy * z, H - H * z, 0)
  ctx.drawImage(snap, ox + sx, oy + sy, W * z, H * z)
  ctx.restore()
  if (boolParam(v, 'flash', false) && t < 0.12) {
    ctx.save()
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.globalAlpha = (1 - t / 0.12) * 0.75
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, W, H)
    ctx.restore()
  }
  const kind = wstr(v, 'caption', 'chip')
  const text = wstr(v, 'text', '').trim()
  if (kind === 'none' || !text) return
  const inSec = Math.max(0.12, clamp(wnum(v, 'inSec', 0.3), 0, 2))
  const size = clamp(wnum(v, 'textSize', 0.09), 0.03, 0.2) * S
  const pos = wstr(v, 'pos', 'chest')
  const faceBottom = oy + (face.y + face.h) * z
  let cy = pos === 'top' ? H * 0.16 : pos === 'bottom' ? H * 0.74 : clamp(faceBottom + size * 1.3, H * 0.3, H * 0.76)
  // 风格 1 的字幕在 0.585 左右：重点字压到那一带就挪到字幕下面，不叠在一起
  const subY = clamp(wnum(v, 'subY', 0.585), 0, 1) * H
  if (Math.abs(cy - subY) < size * 1.5) cy = subY + size * 1.7
  const cx = W / 2
  const outK = clamp01((dur - t) / 0.2)
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalAlpha = outK
  const plain = text.replace(/\*\*/g, '')
  setFont(ctx, size, { family: 'sans', weight: 900 })
  let fs = size
  const tw = ctx.measureText(plain).width
  if (tw > W * 0.82) fs = (size * W * 0.82) / tw
  if (kind === 'chip') {
    const kk = eBack(t / inSec, 1.5)
    if (kk > 0.01) {
      setFont(ctx, fs, { family: 'sans', weight: 900 })
      const w = ctx.measureText(plain).width + fs * 1.4
      const h = fs * 1.75
      ctx.translate(cx, cy)
      ctx.scale(clamp(kk, 0.3, 1.12), clamp(kk, 0.3, 1.12))
      ctx.translate(-cx, -cy)
      ctx.shadowColor = 'rgba(20,20,40,0.3)'
      ctx.shadowBlur = fs * 0.5
      ctx.shadowOffsetY = fs * 0.15
      ctx.fillStyle = '#ffffff'
      ctx.fill(rrPath(cx - w / 2, cy - h / 2, w, h, h * 0.3))
      ctx.shadowColor = 'transparent'
      drawMarkupLine(ctx, text, cx, cy + fs * 0.03, fs, { style: '3d', anim: 'none', family: 'sans', ink: '#12131a', acc, t: 99, row: 0, inSec: 0.3 })
    }
  } else if (kind === 'word') {
    // 白描边粗字：先描一圈白边
    const kk = eBack(t / inSec, 1.4)
    if (kk > 0.01) {
      ctx.translate(cx, cy)
      ctx.scale(clamp(kk, 0.3, 1.12), clamp(kk, 0.3, 1.12))
      ctx.translate(-cx, -cy)
      ctx.save()
      setFont(ctx, fs * 1.15, { family: 'sans', weight: 900 })
      ctx.lineJoin = 'round'
      ctx.strokeStyle = '#ffffff'
      ctx.lineWidth = fs * 0.32
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.shadowColor = 'rgba(0,0,0,0.3)'
      ctx.shadowBlur = fs * 0.3
      ctx.strokeText(plain, cx, cy)
      ctx.restore()
      drawMarkupLine(ctx, text, cx, cy, fs * 1.15, { style: '3d', anim: 'none', family: 'sans', ink: '#12131a', acc, t: 99, row: 0, inSec: 0.3 })
    }
  } else if (kind === 'marker') {
    // 荧光笔：先垫一条白底（压在画面上更清楚），黑字 + 强调词底下刷黄荧光笔
    const kk = eBack(t / inSec, 1.3)
    if (kk > 0.01) {
      setFont(ctx, fs, { family: 'sans', weight: 900 })
      const w = ctx.measureText(plain).width + fs * 0.9
      const h = fs * 1.5
      ctx.translate(cx, cy)
      ctx.rotate(-0.02)
      ctx.scale(clamp(kk, 0.3, 1.1), clamp(kk, 0.3, 1.1))
      ctx.translate(-cx, -cy)
      ctx.fillStyle = 'rgba(255,255,255,0.96)'
      ctx.fill(rrPath(cx - w / 2, cy - h / 2, w, h, fs * 0.12))
      drawMarkupLine(ctx, text, cx, cy, fs, { style: 'marker', anim: 'none', family: 'sans', ink: '#12131a', acc, t: t + 99, row: 0, inSec })
    }
  } else {
    // 贴纸：白字带深色投影，强调词印在歪着的白贴纸上；整行弹出
    const kk = eBack(t / inSec, 1.5)
    if (kk > 0.01) {
      ctx.translate(cx, cy)
      ctx.scale(clamp(kk, 0.3, 1.12), clamp(kk, 0.3, 1.12))
      ctx.translate(-cx, -cy)
      ctx.shadowColor = 'rgba(0,0,0,0.55)'
      ctx.shadowBlur = fs * 0.25
      ctx.shadowOffsetY = fs * 0.06
      drawMarkupLine(ctx, text, cx, cy, fs * 1.1, { style: 'sticker', anim: 'none', family: 'sans', ink: '#ffffff', acc, t: t + 99, row: 0, inSec })
    }
  }
  ctx.restore()
}

// ── 章节卡 ────────────────────────────────────────────────────────────

/** 章节卡 / 片头共用：在一张纸上画「小字 + 大号 3D 编号 + 名字 + 小字」 */
function chapterContent(ctx: Ctx, W: number, H: number, S: number, v: MotionValues, acc: Accent, t: number): void {
  const paper = paperOf(v)
  const cx = W / 2
  const cy = H * 0.46
  const numSize = S * 0.36
  const kicker = wstr(v, 'kicker', 'PART')
  const num = wstr(v, 'num', '02')
  const k1 = eBack(t / 0.35, 1.3)
  if (kicker.trim()) {
    ctx.save()
    ctx.globalAlpha *= clamp01(t / 0.2)
    setFont(ctx, S * 0.045, { family: 'sans', weight: 800 })
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillStyle = paper.sub
    ctx.fillText(kicker.split('').join(' '), cx, cy - numSize * 0.66)
    ctx.restore()
  }
  if (num.trim() && k1 > 0.01) {
    ctx.save()
    ctx.translate(cx, cy)
    const s = clamp(k1, 0.2, 1.12)
    ctx.scale(s, s)
    ctx.rotate(-0.04 * (1 - clamp01(t / 0.4)))
    text3d(ctx, num, 0, 0, numSize, acc, 'center', 'sans', 1.6)
    ctx.restore()
  }
  const text = wstr(v, 'text', '')
  if (text.trim())
    drawTitleBlock(ctx, text, cx, cy + numSize * 0.75, S * 0.115, W * 0.86, {
      style: wstr(v, 'titleStyle', '3d'),
      anim: 'pop',
      family: 'sans',
      ink: paper.ink,
      acc,
      t: t - 0.15,
      inSec: 0.35
    })
  const sub = wstr(v, 'sub', '')
  if (sub.trim()) {
    ctx.save()
    ctx.globalAlpha *= clamp01((t - 0.4) / 0.3)
    setFont(ctx, S * 0.046, { family: 'sans', weight: 700 })
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillStyle = paper.sub
    ctx.fillText(sub, cx, cy + numSize * 0.75 + S * 0.15, W * 0.86)
    ctx.restore()
  }
  // 编号旁边的手绘小件
  ctx.save()
  ctx.globalAlpha *= clamp01((t - 0.3) / 0.25)
  ctx.fillStyle = acc.solid
  ctx.strokeStyle = acc.solid
  ctx.lineWidth = Math.max(3, S * 0.006)
  ctx.lineCap = 'round'
  sparkle(ctx, cx + numSize * 0.72, cy - numSize * 0.42, S * 0.03 * (1 + Math.sin(t * 6) * 0.15))
  sparkle(ctx, cx + numSize * 0.86, cy - numSize * 0.2, S * 0.016)
  ctx.restore()
}

const paintChapter: Eb3Painter = (work, ctx, _box, item, v) => {
  const { W, H, S } = frameOf(work)
  const t = timeOf(item)
  const dur = Math.max(0.3, item.duration ?? 1.8)
  const inS = clamp(wnum(v, 'inSec', 0.4), 0.05, Math.max(0.05, dur / 2))
  const outS = clamp(wnum(v, 'outSec', 0.4), 0.05, Math.max(0.05, dur / 2))
  const pin = eInOut(t / inS)
  const pout = eInOut((t - (dur - outS)) / outS)
  const variant = wstr(v, 'variant', 'slide')
  const acc = accentOf(v)
  const clip = new Path2D()
  if (variant === 'grid') {
    const cols = 6
    const rows = Math.round((cols * H) / W)
    const cw = W / cols
    const rh = H / rows
    for (let r = 0; r < rows; r += 1)
      for (let c = 0; c < cols; c += 1) {
        const d = (c + r) / (cols + rows)
        const a = clamp01((t / inS) * 1.8 - d)
        const b = clamp01(((t - (dur - outS)) / outS) * 1.8 - d)
        const s = eOut(a) * (1 - eIn(b))
        if (s <= 0.001) continue
        const w = cw * s
        const h = rh * s
        clip.rect(c * cw + (cw - w) / 2, r * rh + (rh - h) / 2, w + 0.5, h + 0.5)
      }
  } else if (variant === 'iris') {
    const R0 = Math.hypot(W, H) / 2
    if (t < dur - outS) clip.arc(W / 2, H / 2, R0 * pin, 0, TAU)
    else {
      // 揭开：整张纸上开一个越来越大的圆洞（evenodd）
      clip.rect(0, 0, W, H)
      clip.arc(W / 2, H / 2, R0 * pout, 0, TAU, true)
    }
  } else if (variant === 'wipe') {
    const span = W + H * 0.5
    const a = -H * 0.5 + span * pin
    const b = -H * 0.5 + span * pout
    clip.moveTo(b, 0)
    clip.lineTo(a + H * 0.5, 0)
    clip.lineTo(a, H)
    clip.lineTo(b - H * 0.5, H)
    clip.closePath()
  } else {
    const y = H * (1 - pin) - H * pout
    clip.rect(0, y, W, H)
  }
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  // 纸边投影
  ctx.save()
  ctx.shadowColor = 'rgba(20,20,40,0.35)'
  ctx.shadowBlur = S * 0.05
  ctx.fillStyle = 'rgba(0,0,0,0.001)'
  ctx.fill(clip)
  ctx.restore()
  ctx.clip(clip)
  if (variant === 'slide') {
    const y = H * (1 - pin) - H * pout
    ctx.translate(0, y)
  }
  drawPaper(ctx, W, H, v, t)
  chapterContent(ctx, W, H, S, v, acc, t - inS * 0.6)
  ctx.restore()
}

// ── 片头 ──────────────────────────────────────────────────────────────

const paintOpener: Eb3Painter = (work, ctx, box, item, v, tools) => {
  const { W, H, S } = frameOf(work)
  const t = timeOf(item)
  const dur = Math.max(0.5, item.duration ?? 3)
  const outS = clamp(wnum(v, 'outSec', 0.5), 0.05, dur / 2)
  const pout = eInOut((t - (dur - outS)) / outS)
  const variant = wstr(v, 'variant', 'notebook')
  const acc = accentOf(v)
  const paper = paperOf(v)
  const snap = variant === 'cover' ? tools.snapshot('eb3s1-opener', work) : null
  const face = faceRect(item, box, null)
  const title = wstr(v, 'title', '')
  const sub = wstr(v, 'sub', '')
  const kicker = wstr(v, 'kicker', '')
  const family = wstr(v, 'titleFont', 'sans')
  const tstyle = wstr(v, 'titleStyle', '3d')
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)

  if (variant === 'cover') {
    // 杂志封面：纸面 + 大标题 + 人像圆窗；结尾圆窗放大到满屏（镜头推进窗里）
    const r0 = Math.min(W * 0.36, H * 0.22)
    const cx = W / 2
    const cy = H * 0.6
    const Rmax = Math.hypot(W, H)
    const r = lerp(r0, Rmax, eIn(pout))
    const outside = new Path2D()
    outside.rect(0, 0, W, H)
    outside.arc(cx, cy, r, 0, TAU, true)
    // 圆窗里：正片（本层原样）
    if (snap) {
      ctx.save()
      ctx.clearRect(0, 0, W, H)
      const inside = new Path2D()
      inside.arc(cx, cy, r, 0, TAU)
      ctx.clip(inside)
      // 圆窗里取景：脸在圆心，越往后越接近原画（推进去时自然接到正片）
      const zs = lerp(clamp((r0 * 1.15) / Math.max(1, face.h * 2.1), 1, 3), 1, eIn(pout))
      const fx = face.x + face.w / 2
      const fy = face.y + face.h * 0.75
      // 圆窗放大到满屏时画面要铺满（不露黑边）
      const ox = clamp(lerp(cx - fx * zs, 0, eIn(pout)), W - W * zs, 0)
      const oy = clamp(lerp(cy - fy * zs, 0, eIn(pout)), H - H * zs, 0)
      ctx.drawImage(snap, ox, oy, W * zs, H * zs)
      ctx.restore()
    }
    ctx.save()
    ctx.clip(outside, 'evenodd')
    ctx.globalAlpha = 1 - clamp01(pout * 1.4)
    drawPaper(ctx, W, H, v, t)
    // 期数
    if (kicker.trim()) {
      setFont(ctx, S * 0.04, { family: 'sans', weight: 900 })
      ctx.textAlign = 'left'
      ctx.textBaseline = 'middle'
      ctx.fillStyle = paper.ink
      ctx.fillText(kicker, W * 0.07, H * 0.055)
      ctx.fillStyle = acc.solid
      ctx.fillRect(W * 0.07, H * 0.072, S * 0.12, S * 0.008)
    }
    drawTitleBlock(ctx, title, W / 2, H * 0.2, S * 0.17, W * 0.9, { style: tstyle, anim: 'drop', family, ink: paper.ink, acc, t, inSec: 0.45 })
    if (sub.trim()) {
      ctx.globalAlpha *= clamp01((t - 0.5) / 0.3)
      setFont(ctx, S * 0.042, { family: 'sans', weight: 700 })
      ctx.textAlign = 'center'
      ctx.fillStyle = paper.sub
      ctx.fillText(sub, W / 2, H * 0.355, W * 0.86)
    }
    ctx.restore()
    // 圆窗描边
    ctx.save()
    ctx.globalAlpha = 1 - clamp01(pout * 2)
    ctx.strokeStyle = '#ffffff'
    ctx.lineWidth = S * 0.012
    ctx.beginPath()
    ctx.arc(cx, cy, r, 0, TAU)
    ctx.stroke()
    ctx.strokeStyle = acc.solid
    ctx.lineWidth = S * 0.006
    ctx.setLineDash([S * 0.02, S * 0.016])
    ctx.lineDashOffset = -t * S * 0.06
    ctx.beginPath()
    ctx.arc(cx, cy, r + S * 0.03, 0, TAU)
    ctx.stroke()
    ctx.restore()
    ctx.restore()
    return
  }

  // 其它三种：一张纸盖住整屏，结尾揭开
  const clip = new Path2D()
  if (variant === 'countdown') {
    const R0 = Math.hypot(W, H) / 2
    clip.rect(0, 0, W, H)
    if (pout > 0) clip.arc(W / 2, H / 2, R0 * pout, 0, TAU, true)
  } else if (variant === 'stickies') clip.rect(0, 0, W, H)
  else clip.rect(0, -H * eIn(pout), W, H)
  ctx.save()
  ctx.clip(clip, 'evenodd')
  if (variant === 'notebook') ctx.translate(0, -H * eIn(pout))
  ctx.globalAlpha = variant === 'stickies' ? 1 - clamp01((pout - 0.4) / 0.6) : 1
  drawPaper(ctx, W, H, v, t)
  ctx.globalAlpha = 1

  if (variant === 'notebook') {
    // 小字打出来 → 大标题逐词弹出 → 强调词划重点 → 小字淡入；纸往上卷走
    if (kicker.trim()) {
      const n = Array.from(kicker).length
      const shown = Array.from(kicker).slice(0, Math.floor(clamp01(t / 0.45) * n)).join('')
      setFont(ctx, S * 0.062, { family: 'mono', weight: 700 })
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillStyle = acc.solid
      ctx.fillText(shown + (t < 0.8 && Math.floor(t * 4) % 2 === 0 ? '▍' : ''), W / 2, H * 0.3)
    }
    const [, bottom] = drawTitleBlock(ctx, title, W / 2, H * 0.44, S * 0.2, W * 0.9, { style: tstyle === '3d' ? 'marker' : tstyle, anim: 'pop', family, ink: paper.ink, acc, t: t - 0.4, inSec: 0.4 })
    if (sub.trim()) {
      ctx.save()
      ctx.globalAlpha = clamp01((t - 1.1) / 0.3)
      setFont(ctx, S * 0.045, { family: 'sans', weight: 700 })
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillStyle = paper.sub
      ctx.fillText(sub, W / 2, bottom + S * 0.08, W * 0.86)
      ctx.restore()
    }
    // 闪光 + 手绘圈
    ctx.save()
    ctx.fillStyle = acc.solid
    ctx.strokeStyle = acc.solid
    ctx.lineWidth = Math.max(3, S * 0.006)
    ctx.lineCap = 'round'
    const pk = clamp01((t - 0.9) / 0.3)
    if (pk > 0) {
      sparkle(ctx, W * 0.9, H * 0.27, S * 0.045 * eBack(pk))
      sparkle(ctx, W * 0.1, H * 0.5, S * 0.028 * eBack(clamp01((t - 1.05) / 0.3)))
      const uy = bottom + S * 0.15
      wobbly(ctx, [[W * 0.22, uy], [W * 0.5, uy + S * 0.01], [W * 0.78, uy - S * 0.006]], 3, S * 0.004, clamp01((t - 1.2) / 0.4))
    }
    ctx.restore()
  } else if (variant === 'stickies') {
    // 便利贴：每张一个词，啪啪贴上来，结尾往四面飞走
    const words = (wstr(v, 'items', '').trim() ? pipes(wstr(v, 'items', '')) : title.replace(/\*\*/g, '').split(/[|\s]+/).filter(Boolean)).slice(0, 5)
    const n = Math.max(1, words.length)
    const cols = ['#ffe873', '#ffc2dc', '#b9e6ff', '#c8f2c2', '#ffd6a8']
    words.forEach((word, i) => {
      const at = 0.1 + i * 0.28
      const k = eSpring((t - at) / 0.45, 6)
      if (t < at) return
      const row = n <= 3 ? 0 : i < Math.ceil(n / 2) ? 0 : 1
      const inRow = n <= 3 ? n : row === 0 ? Math.ceil(n / 2) : n - Math.ceil(n / 2)
      const col = n <= 3 ? i : row === 0 ? i : i - Math.ceil(n / 2)
      const sw = Math.min(W * 0.42, (W * 0.98) / inRow)
      const cx = W / 2 + (col - (inRow - 1) / 2) * sw * 0.98
      // 一排时上下错开一点，像随手贴上去的
      const cy = H * (n <= 3 ? 0.4 + (col % 2 ? 0.035 : -0.01) : row === 0 ? 0.33 : 0.53)
      const rot = (hash(i * 3.3) - 0.5) * 0.2
      const fly = eIn(pout)
      const dir = (hash(i * 7.1) - 0.5) * 2
      ctx.save()
      ctx.translate(cx + dir * W * fly, cy - H * 0.9 * fly * (0.6 + hash(i)))
      ctx.rotate(rot + dir * fly * 1.2)
      const s = clamp(lerp(1.6, 1, clamp01(k)), 0.9, 1.6) * (k < 1 ? 1 : 1)
      ctx.scale(s, s)
      ctx.globalAlpha = clamp01((t - at) / 0.08)
      const w = sw * 0.92
      const h = w * 0.92
      ctx.shadowColor = 'rgba(30,30,50,0.25)'
      ctx.shadowBlur = S * 0.03
      ctx.shadowOffsetY = S * 0.012
      ctx.fillStyle = cols[i % cols.length]
      ctx.fillRect(-w / 2, -h / 2, w, h)
      ctx.shadowColor = 'transparent'
      // 右下角卷边
      ctx.fillStyle = 'rgba(0,0,0,0.08)'
      ctx.beginPath()
      ctx.moveTo(w / 2, h / 2 - h * 0.16)
      ctx.lineTo(w / 2 - w * 0.16, h / 2)
      ctx.lineTo(w / 2, h / 2)
      ctx.closePath()
      ctx.fill()
      tape(ctx, 0, -h / 2, w * 0.42, h * 0.12, -0.04)
      let fs = h * 0.34
      setFont(ctx, fs, { family: family === 'sans' ? 'douyin' : family, weight: 900 })
      const tw = ctx.measureText(word).width
      if (tw > w * 0.84) fs *= (w * 0.84) / tw
      setFont(ctx, fs, { family: family === 'sans' ? 'douyin' : family, weight: 900 })
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillStyle = '#16161c'
      ctx.fillText(word, 0, h * 0.04)
      ctx.restore()
    })
    if (sub.trim()) {
      ctx.save()
      ctx.globalAlpha = clamp01((t - (0.1 + n * 0.28)) / 0.3) * (1 - pout)
      setFont(ctx, S * 0.045, { family: 'sans', weight: 800 })
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillStyle = paper.ink
      ctx.fillText(sub, W / 2, H * 0.66, W * 0.86)
      ctx.restore()
    }
  } else {
    // 倒数：3 2 1 每个 0.38 秒（盖章 + 外圈进度），然后标题砸下来
    const step = 0.38
    const idx = Math.floor(t / step)
    const cx = W / 2
    const cy = H * 0.45
    if (idx < 3) {
      const u = (t - idx * step) / step
      const s = lerp(1.9, 1, eIn(clamp01(u / 0.35)))
      ctx.save()
      ctx.strokeStyle = 'rgba(40,40,80,0.15)'
      ctx.lineWidth = S * 0.02
      ctx.beginPath()
      ctx.arc(cx, cy, S * 0.3, 0, TAU)
      ctx.stroke()
      ctx.strokeStyle = acc.solid
      ctx.lineCap = 'round'
      ctx.beginPath()
      ctx.arc(cx, cy, S * 0.3, -Math.PI / 2, -Math.PI / 2 + TAU * clamp01(u))
      ctx.stroke()
      ctx.translate(cx, cy)
      ctx.scale(s, s)
      ctx.globalAlpha = clamp01(u * 4)
      text3d(ctx, String(3 - idx), 0, 0, S * 0.36, acc, 'center', 'sans', 1.5)
      ctx.restore()
    } else {
      const u = t - 3 * step
      drawTitleBlock(ctx, title, cx, cy, S * 0.2, W * 0.9, { style: tstyle, anim: 'stamp', family, ink: paper.ink, acc, t: u, inSec: 0.4 })
      if (sub.trim()) {
        ctx.save()
        ctx.globalAlpha = clamp01((u - 0.35) / 0.3)
        setFont(ctx, S * 0.045, { family: 'sans', weight: 700 })
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.fillStyle = paper.sub
        ctx.fillText(sub, cx, cy + S * 0.24, W * 0.86)
        ctx.restore()
      }
      // 落地的冲击线
      const hitK = clamp01((u - 0.22) / 0.25)
      if (hitK > 0 && hitK < 1) {
        ctx.save()
        ctx.strokeStyle = acc.solid
        ctx.lineWidth = S * 0.008
        ctx.lineCap = 'round'
        ctx.globalAlpha = 1 - hitK
        for (let i = 0; i < 10; i += 1) {
          const a = (i / 10) * TAU
          const r0 = S * (0.34 + hitK * 0.12)
          ctx.beginPath()
          ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0 * 0.7)
          ctx.lineTo(cx + Math.cos(a) * (r0 + S * 0.05), cy + Math.sin(a) * (r0 + S * 0.05) * 0.7)
          ctx.stroke()
        }
        ctx.restore()
      }
    }
  }
  ctx.restore()
  // 纸边投影（往上卷 / 圆洞）
  if (pout > 0 && pout < 1 && variant === 'notebook') {
    ctx.save()
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    const y = H - H * eIn(pout)
    const g = ctx.createLinearGradient(0, y, 0, y + S * 0.06)
    g.addColorStop(0, 'rgba(20,20,40,0.35)')
    g.addColorStop(1, 'rgba(20,20,40,0)')
    ctx.fillStyle = g
    ctx.fillRect(0, y, W, S * 0.06)
    ctx.restore()
  }
  ctx.restore()
}

// ── 片尾 ──────────────────────────────────────────────────────────────

/** 鼠标箭头（尖在 x,y） */
function cursorArrow(ctx: Ctx, x: number, y: number, s: number, press: number): void {
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(1 - press * 0.12, 1 - press * 0.12)
  ctx.beginPath()
  ctx.moveTo(0, 0)
  ctx.lineTo(0, s * 1.0)
  ctx.lineTo(s * 0.27, s * 0.76)
  ctx.lineTo(s * 0.46, s * 1.12)
  ctx.lineTo(s * 0.6, s * 1.05)
  ctx.lineTo(s * 0.42, s * 0.7)
  ctx.lineTo(s * 0.74, s * 0.7)
  ctx.closePath()
  ctx.shadowColor = 'rgba(0,0,0,0.3)'
  ctx.shadowBlur = s * 0.2
  ctx.shadowOffsetY = s * 0.06
  ctx.fillStyle = '#ffffff'
  ctx.fill()
  ctx.shadowColor = 'transparent'
  ctx.strokeStyle = '#111111'
  ctx.lineWidth = Math.max(2, s * 0.07)
  ctx.lineJoin = 'round'
  ctx.stroke()
  ctx.restore()
}

const paintEnding: Eb3Painter = (work, ctx, box, item, v, tools) => {
  const { W, H, S } = frameOf(work)
  const t = timeOf(item)
  const dur = Math.max(1, item.duration ?? 5)
  const acc = accentOf(v)
  const paper = paperOf(v)
  const snap = boolParam(v, 'avatar', true) ? tools.snapshot('eb3s1-ending', work) : null
  const inSec = Math.max(0.2, clamp(wnum(v, 'inSec', 0.5), 0, 2))
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalAlpha = clamp01(t / 0.25)
  drawPaper(ctx, W, H, v, t)
  ctx.globalAlpha = 1
  // 头像
  let titleY = H * 0.17
  if (snap) {
    const r = S * 0.2
    const cx = W / 2
    const cy = H * 0.16
    const k = eBack(t / inSec, 1.3)
    if (k > 0.01) {
      ctx.save()
      ctx.translate(cx, cy)
      ctx.scale(clamp(k, 0.2, 1.1), clamp(k, 0.2, 1.1))
      ctx.translate(-cx, -cy)
      ctx.fillStyle = '#ffffff'
      ctx.beginPath()
      ctx.arc(cx, cy, r + S * 0.012, 0, TAU)
      ctx.fill()
      faceWindow(ctx, snap, item, box, cx, cy, r * 2, r * 2, { circle: true, faceFrac: 0.62 })
      ctx.strokeStyle = acc.solid
      ctx.lineWidth = S * 0.008
      ctx.setLineDash([S * 0.018, S * 0.014])
      ctx.lineDashOffset = -t * S * 0.05
      ctx.beginPath()
      ctx.arc(cx, cy, r + S * 0.035, 0, TAU)
      ctx.stroke()
      ctx.restore()
    }
    titleY = H * 0.34
  }
  drawTitleBlock(ctx, wstr(v, 'title', ''), W / 2, titleY, S * 0.11, W * 0.86, { style: '3d', anim: 'pop', family: 'sans', ink: paper.ink, acc, t: t - 0.2, inSec: 0.35 })
  // 回顾清单
  const items = pipes(wstr(v, 'items', '')).slice(0, 5)
  const listTop = titleY + S * 0.13
  const rowH = S * 0.14
  const listW = W * 0.78
  const lx = W / 2 - listW / 2
  items.forEach((text, i) => {
    const at = 0.6 + i * 0.32
    const k = eOut((t - at) / 0.3)
    if (k <= 0.001) return
    const y = listTop + rowH * (i + 0.5)
    ctx.save()
    ctx.globalAlpha = k
    ctx.translate((1 - k) * -S * 0.06, 0)
    ctx.fillStyle = paper.dark ? 'rgba(255,255,255,0.1)' : '#ffffff'
    ctx.shadowColor = 'rgba(20,20,40,0.12)'
    ctx.shadowBlur = S * 0.02
    ctx.shadowOffsetY = S * 0.006
    ctx.fill(rrPath(lx, y - rowH * 0.4, listW, rowH * 0.8, rowH * 0.2))
    ctx.shadowColor = 'transparent'
    // 勾框
    const bx = lx + rowH * 0.45
    ctx.strokeStyle = acc.solid
    ctx.lineWidth = Math.max(2, S * 0.005)
    ctx.strokeRect(bx - rowH * 0.18, y - rowH * 0.18, rowH * 0.36, rowH * 0.36)
    ctx.lineWidth = Math.max(3, S * 0.008)
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    check(ctx, bx, y, rowH * 0.24, (t - at - 0.15) / 0.25)
    setFont(ctx, rowH * 0.36, { family: 'sans', weight: 800 })
    ctx.textAlign = 'left'
    ctx.textBaseline = 'middle'
    ctx.fillStyle = paper.ink
    ctx.fillText(text, bx + rowH * 0.42, y + rowH * 0.02, listW - rowH)
    ctx.restore()
  })
  // 按钮
  const ctas = pipes(wstr(v, 'cta', '')).slice(0, 3)
  const btnY = Math.min(H * 0.88, listTop + rowH * Math.max(1, items.length) + S * 0.2)
  const btnAt = 0.6 + items.length * 0.32 + 0.1
  const clickAt = wnum(v, 'clickAt', 0) > 0 ? wnum(v, 'clickAt', 0) : Math.min(dur - 0.8, btnAt + 0.9)
  const bw = Math.min(W * 0.29, (W * 0.9) / Math.max(1, ctas.length) - S * 0.02)
  const bh = S * 0.125
  let firstBtn: Box | null = null
  ctas.forEach((label, i) => {
    const k = eBack((t - btnAt - i * 0.12) / 0.35, 1.5)
    if (k <= 0.01) return
    const cx = W / 2 + (i - (ctas.length - 1) / 2) * (bw + S * 0.025)
    const pressed = i === 0 && t >= clickAt
    ctx.save()
    ctx.translate(cx, btnY)
    const press = i === 0 ? Math.exp(-Math.max(0, t - clickAt) * 12) * (t >= clickAt ? 1 : 0) : 0
    const s = clamp(k, 0.3, 1.12) * (1 - press * 0.08)
    ctx.scale(s, s)
    const x = -bw / 2
    const y = -bh / 2
    if (pressed || i === 0) {
      const g = ctx.createLinearGradient(0, y, 0, y + bh)
      g.addColorStop(0, pressed ? '#c7c9d6' : acc.hi)
      g.addColorStop(1, pressed ? '#9a9db0' : acc.lo)
      ctx.fillStyle = pressed ? '#7c7f93' : acc.ext
      ctx.fill(rrPath(x, y + bh * 0.08, bw, bh, bh / 2))
      ctx.fillStyle = g
      ctx.fill(rrPath(x, y, bw, bh, bh / 2))
    } else {
      ctx.fillStyle = '#ffffff'
      ctx.shadowColor = 'rgba(20,20,40,0.15)'
      ctx.shadowBlur = S * 0.02
      ctx.fill(rrPath(x, y, bw, bh, bh / 2))
      ctx.shadowColor = 'transparent'
      ctx.strokeStyle = acc.solid
      ctx.lineWidth = Math.max(2, S * 0.005)
      ctx.stroke(rrPath(x, y, bw, bh, bh / 2))
    }
    const text = pressed ? `${wstr(v, 'done', '已关注')} ✓` : i === 0 ? `+ ${label}` : label
    setFont(ctx, bh * 0.42, { family: 'sans', weight: 900 })
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillStyle = i === 0 ? '#ffffff' : acc.lo
    ctx.fillText(text, 0, bh * 0.03, bw * 0.88)
    ctx.restore()
    if (i === 0) firstBtn = { x: cx - bw / 2, y: btnY - bh / 2, w: bw, h: bh }
  })
  // 鼠标从右下角滑到第一个按钮、点一下（点的位置冒一圈涟漪 + 闪光）
  const fb = firstBtn as Box | null
  if (fb && t > btnAt + 0.2) {
    const tx = fb.x + fb.w * 0.62
    const ty = fb.y + fb.h * 0.62
    const m = eInOut((t - (clickAt - 0.65)) / 0.6)
    const x = lerp(W * 0.95, tx, m)
    const y = lerp(H * 1.02, ty, m)
    const press = t >= clickAt && t < clickAt + 0.15 ? 1 : 0
    if (t >= clickAt) {
      const u = (t - clickAt) / 0.5
      if (u < 1) {
        ctx.save()
        ctx.strokeStyle = acc.solid
        ctx.globalAlpha = 1 - u
        ctx.lineWidth = S * 0.006
        ctx.beginPath()
        ctx.arc(tx, ty, S * (0.02 + u * 0.08), 0, TAU)
        ctx.stroke()
        ctx.restore()
      }
      const sp = clamp01((t - clickAt) / 0.3)
      ctx.save()
      ctx.fillStyle = acc.solid
      ctx.globalAlpha = 1 - clamp01((t - clickAt - 0.6) / 0.4)
      for (let i = 0; i < 3; i += 1) {
        const a = -Math.PI / 2 + (i - 1) * 0.7
        sparkle(ctx, fb.x + fb.w / 2 + Math.cos(a) * fb.w * 0.62 * eOut(sp), fb.y + Math.sin(a) * fb.h * 0.9 * eOut(sp), S * 0.022 * eBack(sp))
      }
      ctx.restore()
    }
    cursorArrow(ctx, x, y, S * 0.07, press)
  }
  ctx.restore()
}

// ── 点缀 ──────────────────────────────────────────────────────────────

const paintDecor: Eb3Painter = (work, ctx, _box, item, v) => {
  const { W, H, S } = frameOf(work)
  const t = timeOf(item)
  const dur = Math.max(0.2, item.duration ?? 2)
  const acc = accentOf(v)
  const inSec = Math.max(0.1, clamp(wnum(v, 'inSec', 0.45), 0, 2))
  const outSec = clamp(wnum(v, 'outSec', 0.2), 0, 1)
  const fade = outSec > 0.01 ? clamp01((dur - t) / outSec) : 1
  if (fade <= 0.001) return
  const kind = wstr(v, 'kind', 'sparkle')
  const anim = wstr(v, 'anim', 'draw')
  const x = clamp01(wnum(v, 'x', 0.8)) * W
  const y = clamp01(wnum(v, 'y', 0.25)) * H
  const x2 = clamp01(wnum(v, 'x2', 0.6)) * W
  const y2 = clamp01(wnum(v, 'y2', 0.4)) * H
  const size = clamp(wnum(v, 'size', 0.08), 0.01, 0.6) * S
  const rot = (clamp(wnum(v, 'rot', 0), -90, 90) * Math.PI) / 180
  const colorKey = wstr(v, 'color', 'accent')
  const col = colorKey === 'ink' ? '#16161c' : colorKey === 'white' ? '#ffffff' : colorKey === 'yellow' ? '#ffe14d' : acc.solid
  const k = anim === 'draw' ? clamp01(t / inSec) : eBack(t / inSec, 1.5)
  const wig = anim === 'wiggle' ? Math.sin(t * 7) * 0.08 : 0
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalAlpha = fade
  ctx.strokeStyle = col
  ctx.fillStyle = col
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.lineWidth = Math.max(3, size * 0.09)
  const popAt = (cx: number, cy: number, fn: () => void, delay = 0): void => {
    const kk = anim === 'draw' ? eBack((t - delay) / inSec, 1.5) : eBack((t - delay) / inSec, 1.5)
    if (kk <= 0.01) return
    ctx.save()
    ctx.translate(cx, cy)
    ctx.rotate(rot + wig)
    ctx.scale(clamp(kk, 0.1, 1.2), clamp(kk, 0.1, 1.2))
    ctx.translate(-cx, -cy)
    fn()
    ctx.restore()
  }
  if (kind === 'sparkle') {
    const tw = (i: number): number => 0.75 + 0.25 * Math.sin(t * 5 + i * 2)
    popAt(x, y, () => sparkle(ctx, x, y, size * 0.5 * tw(0)))
    popAt(x + size * 0.62, y - size * 0.45, () => sparkle(ctx, x + size * 0.62, y - size * 0.45, size * 0.24 * tw(1)), 0.1)
    popAt(x - size * 0.5, y + size * 0.5, () => sparkle(ctx, x - size * 0.5, y + size * 0.5, size * 0.18 * tw(2)), 0.18)
  } else if (kind === 'star') {
    popAt(x, y, () => star(ctx, x, y, size * 0.5, 0.1, true))
    popAt(x + size * 0.7, y - size * 0.3, () => star(ctx, x + size * 0.7, y - size * 0.3, size * 0.2, -0.2, true), 0.12)
    popAt(x - size * 0.6, y + size * 0.42, () => star(ctx, x - size * 0.6, y + size * 0.42, size * 0.16, 0.3, true), 0.2)
  } else if (kind === 'arrow') {
    arrow(ctx, x, y, x2, y2, 0.22, size * 0.35, anim === 'draw' ? eOut(k) : 1)
  } else if (kind === 'circle') {
    ctx.save()
    ctx.translate(x, y)
    ctx.rotate(rot)
    ctx.translate(-x, -y)
    scribbleCircle(ctx, x, y, size, size * 0.62, 7, anim === 'draw' ? eOut(k) : 1)
    ctx.restore()
  } else if (kind === 'underline') {
    ctx.save()
    ctx.translate(x, y)
    ctx.rotate(rot)
    ctx.translate(-x, -y)
    wobbly(ctx, [[x - size, y], [x, y + size * 0.05], [x + size, y - size * 0.03]], 5, size * 0.04, anim === 'draw' ? eOut(k) : 1)
    ctx.restore()
  } else if (kind === 'wave') {
    ctx.save()
    ctx.beginPath()
    ctx.rect(x - size, y - size, size * 2 * (anim === 'draw' ? eOut(k) : 1), size * 2)
    ctx.clip()
    wave(ctx, x - size, y, size * 2, size * 0.12, 3, t * 3)
    ctx.restore()
  } else if (kind === 'burst') {
    popAt(x, y, () => {
      ctx.beginPath()
      const n = 14
      for (let i = 0; i <= n * 2; i += 1) {
        const a = (i / (n * 2)) * TAU
        const r = i % 2 ? size * 0.5 : size * 0.62
        const px = x + Math.cos(a) * r
        const py = y + Math.sin(a) * r
        if (i === 0) ctx.moveTo(px, py)
        else ctx.lineTo(px, py)
      }
      ctx.closePath()
      ctx.shadowColor = 'rgba(0,0,0,0.2)'
      ctx.shadowBlur = size * 0.15
      ctx.fill()
      ctx.shadowColor = 'transparent'
      const text = wstr(v, 'text', 'NEW')
      let fs = size * 0.36
      setFont(ctx, fs, { family: 'sans', weight: 900 })
      const tw = ctx.measureText(text).width
      if (tw > size * 0.78) fs *= (size * 0.78) / tw
      setFont(ctx, fs, { family: 'sans', weight: 900 })
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillStyle = colorKey === 'white' || colorKey === 'yellow' ? '#16161c' : '#ffffff'
      ctx.fillText(text, x, y + fs * 0.05)
    })
  } else if (kind === 'tape') {
    popAt(x, y, () => tape(ctx, x, y, size * 1.6, size * 0.42, rot))
  }
  ctx.restore()
}

export const EB3S1_PAINTERS: Record<string, Eb3Painter> = {
  'fx-eb3s1-page': paintPage,
  'fx-eb3s1-hit': paintHit,
  'fx-eb3s1-chapter': paintChapter,
  'fx-eb3s1-opener': paintOpener,
  'fx-eb3s1-ending': paintEnding,
  'fx-eb3s1-decor': paintDecor
}

const THUMB_LABELS: Record<string, string> = {
  'fx-eb3s1-page': '分屏版式',
  'fx-eb3s1-hit': '整屏重点',
  'fx-eb3s1-chapter': '章节卡',
  'fx-eb3s1-opener': '片头',
  'fx-eb3s1-ending': '片尾',
  'fx-eb3s1-decor': '手绘点缀',
  'fx-eb3s1-cards': '素材卡',
  'fx-eb3s1-list': '清单',
  'fx-eb3s1-compare': '对比',
  'fx-eb3s1-number': '大数字',
  'fx-eb3s1-chart': '图表',
  'fx-eb3s1-timeline': '时间轴',
  'fx-eb3s1-quote': '金句',
  'fx-eb3s1-chat': '问答',
  'fx-eb3s1-device': '设备框',
  'fx-eb3s1-chain': '并列词'
}

/** 效果面板缩略图（没有示例素材时的兜底）：方格纸 + 元件短名 */
export function paintEb3s1Thumb(ctx: Ctx, id: string, width: number, height: number): boolean {
  const label = THUMB_LABELS[id]
  if (!label) return false
  paintS1Card(ctx, width, height, label)
  return true
}

/** 方格纸 + 一行 3D 字 */
function paintS1Card(ctx: Ctx, width: number, height: number, label: string): void {
  const W = width
  const H = height
  const S = Math.min(W, H)
  drawPaper(ctx, W, H, { paper: 'lavender' }, 0)
  const acc = accentOf({})
  ctx.save()
  ctx.fillStyle = acc.solid
  sparkle(ctx, W * 0.86, H * 0.16, S * 0.07)
  ctx.restore()
  let fs = S * 0.2
  setFont(ctx, fs, { family: 'sans', weight: 900 })
  const tw = ctx.measureText(label).width
  if (tw > W * 0.84) fs *= (W * 0.84) / tw
  text3d(ctx, label, W / 2, H * 0.52, fs, acc)
}
