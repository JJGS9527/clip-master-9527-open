/**
 * 「多层版式」第六种剪辑风格（花爆海报）元件车间 · 第二批：海报版式和更多场合。和第一批同一套语言
 * （单色、肌理花瓣、白色模切边、网点影子、弹跳粗圆字、放射短线、六角星）。
 *
 * - fx-eb3s6-layout   海报版式：主画面从海报边框的窗口连续变形成别的排法，讲完变回去 ——
 *                     side 人在右边一张歪着的贴纸卡、左边一列弹跳大标题 / top 人在下半、上面一条网点斜带压大标题 /
 *                     circle 人缩成扇贝圆窗、背后一圈肌理花瓣、下面标题 / corner 素材铺成大贴纸、人缩成右下角小圆贴纸 /
 *                     duo 人和素材两张贴纸并排歪着 / collage 人在中间、两三张素材贴纸一张张掉下来围着
 * - fx-eb3s6-tag      标注：从画面里一个点（默认人脸旁边）拉出一条虚线 / 手绘箭头 / 扇贝圈，末端一个胶囊标签
 * - fx-eb3s6-steps    花瓣时间轴：几个扇贝圆节点排成一排，虚线一段段填满，讲到哪步哪步放大、炸一圈短线
 * - fx-eb3s6-marquee  跑马字带：一条（或交叉两条）网点斜带横穿画面，上面的字一直往一边跑
 * - fx-eb3s6-bubble   对话气泡：扇贝气泡从人旁边弹出来，字一个个打出来（评论 / 提问 / 心里话三种）
 * - fx-eb3s6-rating   评分花：几朵小花一朵朵开满（半朵也有），旁边弹跳大分数
 *
 * 眉头注释不 import 引擎（技能索引自检会把引擎换成桩），元件表照本文件写，改元件时一起改。
 */
import { numParam as wnum, strParam as wstr, type MotionParamDef } from './motionParams'
import { rrPath } from './fxZen'
import { easeBack, easeInOut, easeOut, type Eb3EffectDef, type Eb3Painter } from './fxEb3'
import { drawBloom, petalsOf, rand, rgbOf, sparks, tileOf, tint } from './fxEb3c'
import { bouncyLine, burstLines, drawSticker, lifeOf, zoneOf, type RGB } from './fxEb3d'
import { bouncyBlock, capsule, scallopCircle, stickerBase } from './fxEb3s6'
import { C, I, R, Sel, T, clamp, clamp01, faceRect, frameOf, lerp, sec, setFont, timeOf, type Box, type Ctx } from './fxWgKit'
import { picts } from './fxEb3s1Kit'
import { S_ANIMS, TAU, contentOf, cuesOfTimes, curAt, enter, inRect, lerpL, mainCover, morphOf, nearFace, typed, wrapLines, type LRect } from './fxEb3Lay'

const COLOR = (): MotionParamDef => C('color', '主色（一条片子只用一种，和海报边框一致）', '#ff1f8e')
const IN = (def: number, label = '入场用时'): MotionParamDef => sec(R('inSec', label, 'anim', 0.1, 2, 0.01, def))
const OUT = (def: number, label = '结尾收走（0 = 直接消失）'): MotionParamDef => sec(R('outSec', label, 'anim', 0, 1.5, 0.01, def))
const ANIM = (): MotionParamDef => Sel('anim', '内容怎么出来', 'anim', 'pop', S_ANIMS)
const SEED = (def: number): MotionParamDef => R('seed', '花样（换一个数换一种排法）', 'look', 1, 99, 1, def)
const POS = (): MotionParamDef =>
  Sel('pos', '放哪', 'transform', 'auto', [
    ['auto', '自动（脸上下哪边空放哪边，不压脸）'],
    ['top', '上方'],
    ['middle', '中间'],
    ['bottom', '下方']
  ])
const pipes = (raw: string): string[] => raw.split(/\s*[|\n]\s*/).map((x) => x.trim()).filter(Boolean)

export const S6_LAYOUTS: Array<[string, string]> = [
  ['side', '人在右边一张歪着的贴纸卡，左边一列弹跳大标题（默认）'],
  ['top', '人在下半，上面一条网点斜带压大标题'],
  ['circle', '人缩成扇贝圆窗，背后一圈肌理花瓣，下面标题'],
  ['corner', '素材铺成一张大贴纸，人缩成右下角的小圆贴纸'],
  ['duo', '人和素材两张贴纸并排歪着（各带小标签）'],
  ['collage', '人在中间，两三张素材贴纸一张张掉下来围着']
]

// ── 元件表 ────────────────────────────────────────────────────────────

export const EB3S6B_EFFECT_ASSETS: Eb3EffectDef[] = [
  {
    id: 'fx-eb3s6-layout',
    name: '风格6·海报版式（主画面从边框窗口变形成 侧栏标题 / 上标题 / 圆窗 / 角落小圆 / 并排贴纸 / 拼贴，讲完变回去）',
    category: 'eb3',
    durationFrames: 150,
    params: [
      COLOR(),
      Sel('layout', '版式', 'look', 'side', S6_LAYOUTS),
      T('title', '标题（| 分行，**词** 放大加网点影子）', '三分钟|学会**选色**'),
      T('sub', '标题下面的小胶囊（空 = 不要）', ''),
      I('img', '素材 1（素材位：corner / duo / collage 用）'),
      I('img2', '素材 2（collage 用）'),
      I('img3', '素材 3（collage 用）'),
      { ...T('items', '素材 / 主画面的小标签（| 分隔；duo 是 人 | 素材）', ''), when: [{ key: 'layout', is: ['corner', 'duo', 'collage'] }] },
      { ...T('times', 'collage：第几张素材掉下来的秒数（逗号分隔；空 = 依次）', ''), when: [{ key: 'layout', is: ['collage'] }] },
      ANIM(),
      R('margin', '海报边框的白纸边宽（和边框一致）', 'look', 0, 0.08, 0.001, 0.03),
      SEED(5),
      IN(0.6, '从边框变过来的用时'),
      OUT(0.5, '变回边框的用时（0 = 不变回去）')
    ]
  },
  {
    id: 'fx-eb3s6-tag',
    name: '风格6·标注（从画面里一个点拉出虚线 / 手绘箭头 / 扇贝圈，末端胶囊标签）',
    category: 'eb3',
    durationFrames: 75,
    params: [
      COLOR(),
      T('text', '标签字', '豆沙色'),
      T('sub', '标签下面一行小字（空 = 不要）', ''),
      Sel('variant', '样式', 'look', 'pin', [
        ['pin', '圆点 + 弯弯的虚线 + 胶囊（默认）'],
        ['arrow', '手绘箭头 + 弹跳字'],
        ['ring', '扇贝圈圈住那个点 + 胶囊']
      ]),
      R('x', '指向的点·横（0 = 自动：人脸旁边）', 'transform', 0, 1, 0.005, 0),
      R('y', '指向的点·纵（0 = 自动）', 'transform', 0, 1, 0.005, 0),
      Sel('side', '标签在点的哪边', 'transform', 'auto', [
        ['auto', '自动（往画面空的一边）'],
        ['left', '左边'],
        ['right', '右边']
      ]),
      IN(0.5),
      OUT(0.25)
    ]
  },
  {
    id: 'fx-eb3s6-steps',
    name: '风格6·花瓣时间轴（扇贝圆节点排一排，虚线一段段填满，讲到哪步哪步放大炸短线）',
    category: 'eb3',
    durationFrames: 150,
    params: [COLOR(), T('items', '每一步（| 分隔，2–5 步）', '选色|试色|下单'), T('times', '讲到第几步的秒数（逗号分隔；空 = 平均分）', ''), T('title', '上面的小标题（空 = 不要）', ''), POS(), SEED(21), IN(0.45), OUT(0.3)]
  },
  {
    id: 'fx-eb3s6-marquee',
    name: '风格6·跑马字带（网点斜带横穿画面，上面的字一直往一边跑；可以交叉两条）',
    category: 'eb3',
    durationFrames: 120,
    params: [
      COLOR(),
      T('text', '带子上的字（会重复，* 隔开）', '必看 * 口红选色 * 不踩雷'),
      { ...T('text2', '第二条带子的字（cross 用；空 = 和第一条一样）', ''), when: [{ key: 'variant', is: ['cross'] }] },
      Sel('variant', '样式', 'look', 'band', [
        ['band', '一条斜带（默认）'],
        ['cross', '两条斜带交叉成 X'],
        ['flat', '一条平的']
      ]),
      Sel('pos', '放哪', 'transform', 'auto', [
        ['auto', '自动（避开脸）'],
        ['top', '上方'],
        ['middle', '中间'],
        ['bottom', '下方']
      ]),
      R('speed', '跑多快（每秒走几个字）', 'anim', 0, 6, 0.1, 2.2),
      R('tilt', '斜带角度', 'transform', -20, 20, 0.5, -8, '°'),
      IN(0.4),
      OUT(0.3)
    ]
  },
  {
    id: 'fx-eb3s6-bubble',
    name: '风格6·对话气泡（扇贝气泡从人旁边弹出来，字一个个打出来：评论 / 提问 / 心里话）',
    category: 'eb3',
    durationFrames: 105,
    params: [
      COLOR(),
      T('text', '气泡里的话', '这个色号黄皮能用吗？'),
      T('name', '评论人名字（comment 用）', '小鹿'),
      Sel('variant', '样式', 'look', 'comment', [
        ['comment', '评论（头像 + 名字 + 一段话，默认）'],
        ['question', '提问（大问号 + 一句话）'],
        ['think', '心里话（云朵气泡 + 三个小泡泡）']
      ]),
      Sel('side', '在人的哪边', 'transform', 'auto', [
        ['auto', '自动（空的一边）'],
        ['left', '左边'],
        ['right', '右边']
      ]),
      R('cps', '每秒打几个字', 'anim', 4, 40, 1, 14),
      IN(0.4),
      OUT(0.25)
    ]
  },
  {
    id: 'fx-eb3s6-rating',
    name: '风格6·评分花（几朵小花一朵朵开满，半朵也有，旁边弹跳大分数）',
    category: 'eb3',
    durationFrames: 105,
    params: [COLOR(), T('score', '分数', '4.5'), R('max', '满分（几朵花）', 'look', 3, 10, 1, 5), T('label', '下面一行说明', '显白程度'), POS(), SEED(27), IN(0.45), OUT(0.3)]
  }
]

export const EB3S6B_IDS: ReadonlySet<string> = new Set(EB3S6B_EFFECT_ASSETS.map((d) => d.id))
/** 版式重画整层 1（和海报边框同档）→ 时间轴 / 气泡 / 评分 5 → 标注 / 跑马字 7 */
export const EB3S6B_ORDER: Readonly<Record<string, number>> = {
  'fx-eb3s6-layout': 1,
  'fx-eb3s6-steps': 5,
  'fx-eb3s6-bubble': 5,
  'fx-eb3s6-rating': 5,
  'fx-eb3s6-tag': 7,
  'fx-eb3s6-marquee': 7
}

// ── 海报版式 ──────────────────────────────────────────────────────────

/** 一个版式的框：主画面去哪、圆不圆，内容区 */
type Plan = { main: LRect; circle: boolean; title: Box | null; mats: LRect[] }

function planOf(layout: string, W: number, H: number, S: number, land: boolean): Plan {
  const R0 = (x: number, y: number, w: number, h: number, r: number, rot = 0): LRect => ({ x, y, w, h, r, rot })
  if (land) {
    switch (layout) {
      case 'top':
        return { main: R0(W * 0.3, H * 0.34, W * 0.4, H * 0.56, S * 0.05), circle: false, title: { x: W * 0.08, y: H * 0.05, w: W * 0.84, h: H * 0.26 }, mats: [] }
      case 'circle':
        return { main: R0(W * 0.12, H * 0.14, H * 0.66, H * 0.66, H * 0.33), circle: true, title: { x: W * 0.52, y: H * 0.22, w: W * 0.42, h: H * 0.5 }, mats: [] }
      case 'corner':
        return { main: R0(W * 0.78, H * 0.56, H * 0.36, H * 0.36, H * 0.18), circle: true, title: { x: W * 0.06, y: H * 0.74, w: W * 0.66, h: H * 0.2 }, mats: [R0(W * 0.06, H * 0.08, W * 0.7, H * 0.62, S * 0.05, -0.02)] }
      case 'duo':
        return { main: R0(W * 0.06, H * 0.2, W * 0.42, H * 0.58, S * 0.05, -0.04), circle: false, title: { x: W * 0.1, y: H * 0.02, w: W * 0.8, h: H * 0.16 }, mats: [R0(W * 0.52, H * 0.2, W * 0.42, H * 0.58, S * 0.05, 0.04)] }
      case 'collage':
        return {
          main: R0(W * 0.32, H * 0.2, W * 0.36, H * 0.6, S * 0.05, -0.02),
          circle: false,
          title: { x: W * 0.1, y: H * 0.02, w: W * 0.8, h: H * 0.16 },
          mats: [R0(W * 0.04, H * 0.22, W * 0.26, H * 0.34, S * 0.04, -0.12), R0(W * 0.7, H * 0.2, W * 0.26, H * 0.34, S * 0.04, 0.1), R0(W * 0.08, H * 0.6, W * 0.24, H * 0.3, S * 0.04, 0.08)]
        }
      default:
        return { main: R0(W * 0.5, H * 0.1, W * 0.44, H * 0.78, S * 0.05, 0.03), circle: false, title: { x: W * 0.05, y: H * 0.2, w: W * 0.42, h: H * 0.6 }, mats: [] }
    }
  }
  switch (layout) {
    case 'top':
      return { main: R0(W * 0.06, H * 0.36, W * 0.88, H * 0.45, S * 0.05), circle: false, title: { x: W * 0.06, y: H * 0.08, w: W * 0.88, h: H * 0.24 }, mats: [] }
    case 'circle':
      return { main: R0(W * 0.16, H * 0.2, W * 0.68, W * 0.68, W * 0.34), circle: true, title: { x: W * 0.06, y: H * 0.62, w: W * 0.88, h: H * 0.18 }, mats: [] }
    case 'corner':
      return { main: R0(W * 0.6, H * 0.58, W * 0.34, W * 0.34, W * 0.17), circle: true, title: { x: W * 0.06, y: H * 0.07, w: W * 0.88, h: H * 0.14 }, mats: [R0(W * 0.06, H * 0.23, W * 0.88, H * 0.4, S * 0.05, -0.025)] }
    case 'duo':
      return { main: R0(W * 0.05, H * 0.27, W * 0.44, H * 0.4, S * 0.05, -0.05), circle: false, title: { x: W * 0.06, y: H * 0.07, w: W * 0.88, h: H * 0.16 }, mats: [R0(W * 0.51, H * 0.3, W * 0.44, H * 0.4, S * 0.05, 0.05)] }
    case 'collage':
      return {
        // 人在左边偏中，素材两张叠在右边一列、一张在左下，彼此只压一个角（标签都露出来）
        main: R0(W * 0.05, H * 0.22, W * 0.54, H * 0.42, S * 0.05, -0.02),
        circle: false,
        title: { x: W * 0.06, y: H * 0.06, w: W * 0.88, h: H * 0.13 },
        mats: [R0(W * 0.6, H * 0.21, W * 0.36, H * 0.19, S * 0.04, 0.08), R0(W * 0.57, H * 0.43, W * 0.39, H * 0.19, S * 0.04, -0.06), R0(W * 0.12, H * 0.62, W * 0.46, H * 0.15, S * 0.04, 0.05)]
      }
    default:
      return { main: R0(W * 0.4, H * 0.2, W * 0.56, H * 0.56, S * 0.05, 0.04), circle: false, title: { x: W * 0.04, y: H * 0.22, w: W * 0.4, h: H * 0.5 }, mats: [] }
  }
}

const paintLayout: Eb3Painter = (work, ctx, box, item, v, tools) => {
  const { W, H, S, land } = frameOf(work)
  const t = timeOf(item)
  const dur = Math.max(0.5, item.duration ?? 5)
  const snap = tools.snapshot('eb3s6-layout', work)
  if (!snap) return
  const rgb = rgbOf(wstr(v, 'color', '#ff1f8e'))
  const face = faceRect(item, box, null)
  const layout = wstr(v, 'layout', 'side')
  const anim = wstr(v, 'anim', 'pop')
  const seed = Math.round(wnum(v, 'seed', 5))
  const inSec = clamp(wnum(v, 'inSec', 0.6), 0, 2)
  const outSec = clamp(wnum(v, 'outSec', 0.5), 0, 2)
  const e = morphOf(t, dur, inSec, outSec)
  const cK = contentOf(t, dur, inSec, outSec)
  const m = clamp(wnum(v, 'margin', 0.03), 0, 0.1) * S
  const from: LRect = { x: m, y: m, w: W - m * 2, h: H - m * 2, r: S * 0.035, rot: 0 }
  const plan = planOf(layout, W, H, S, land)
  const mainR = lerpL(from, plan.main, e)
  const mats = picts(v, tools.image, 3)
  const labels = pipes(wstr(v, 'items', ''))
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.clearRect(0, 0, W, H)
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, W, H)
  // 纸上的花和短线：变过来的时候长出来
  const ck = cK()
  if (ck > 0.01) {
    sparks(ctx, W / 2, H / 2, S * 0.5, rgb, ck, t, S, seed, W, H)
    if (layout !== 'circle') drawBloom(ctx, layout === 'side' ? W * 0.08 : W * 0.92, land ? H * 0.9 : H * 0.88, S * 0.2, t * 0.12, petalsOf(9, seed + 3), rgb, ck, 0, Math.max(2, S * 0.01), S, t, true)
  }
  // 圆窗：背后一圈肌理花瓣
  if (plan.circle && ck > 0.01) drawBloom(ctx, mainR.x + mainR.w / 2, mainR.y + mainR.h / 2, Math.max(mainR.w, mainR.h) * 0.78, t * 0.2, petalsOf(12, seed), rgb, ck, 0, Math.max(2, S * 0.012), S, t, false)
  // 上标题版式：一条网点斜带垫在标题后面
  if (layout === 'top' && plan.title && ck > 0.01) {
    const tb = plan.title
    const tile = tileOf('halftone', tint(rgb, 1), S * 0.02)
    ctx.save()
    ctx.translate(W / 2, tb.y + tb.h / 2)
    ctx.rotate(-0.06)
    const bw = W * 1.2 * easeOut(ck)
    ctx.fillStyle = tint(rgb, 0.18)
    ctx.fillRect(-W * 0.6, -tb.h * 0.42, bw, tb.h * 0.84)
    if (tile) {
      ctx.globalAlpha *= 0.5
      ctx.fillStyle = ctx.createPattern(tile, 'repeat') ?? tint(rgb, 0.4)
      ctx.fillRect(-W * 0.6, tb.h * 0.2, bw, tb.h * 0.22)
    }
    ctx.restore()
  }
  // 素材贴纸（在主画面后面先画；collage 一张张掉下来）
  const cues = cuesOfTimes(wstr(v, 'times', ''), plan.mats.length, dur, 0)
  plan.mats.forEach((mr, i) => {
    const k = layout === 'collage' ? clamp01(Math.min(cK(i, 0.12), (t - cues[i] + 0.6) / 0.5)) : cK(i)
    const cx = mr.x + mr.w / 2
    const cy = mr.y + mr.h / 2
    enter(ctx, layout === 'collage' ? 'drop' : anim, k, cx, cy, S, i % 2 ? 1 : -1, () =>
      inRect(ctx, mr, () => drawSticker(ctx, rgb, 'blob', mats[i] ?? null, mr.x, mr.y, mr.w, mr.h, S, mats[i] ? '' : labels[layout === 'duo' ? 1 : layout === 'collage' ? i + 1 : i] ?? '素材'))
    )
    const lab = labels[layout === 'duo' ? 1 : layout === 'collage' ? i + 1 : i]
    if (lab && mats[i]) capsule(ctx, rgb, lab, cx, mr.y + mr.h + S * 0.02, S * 0.032, clamp(easeBack(k * 1.2 - 0.2, 1.6), 0, 1.2))
  })
  // 主画面窗：网点影子 + 白色模切边 + 画面（圆窗外面一圈扇贝）
  const rad = plan.circle ? lerp(from.r, Math.min(mainR.w, mainR.h) / 2, e) : mainR.r
  inRect(ctx, mainR, () => {
    const path = plan.circle && e > 0.97 ? scallopCircle(mainR.x + mainR.w / 2, mainR.y + mainR.h / 2, Math.min(mainR.w, mainR.h) / 2, 22, 0.03) : rrPath(mainR.x, mainR.y, mainR.w, mainR.h, rad)
    if (e > 0.02) stickerBase(ctx, path, rgb, S * clamp01(e * 1.5), '#ffffff')
    ctx.save()
    ctx.clip(path)
    mainCover(ctx, snap, W, H, box, face, mainR)
    ctx.restore()
    if (e < 0.98) {
      ctx.strokeStyle = tint(rgb, 1, 0.9 * (1 - e))
      ctx.lineWidth = Math.max(1.5, S * 0.004)
      ctx.stroke(path)
    }
  })
  // duo / collage：第一个标签给人
  const mainLab = layout === 'duo' || layout === 'collage' ? labels[0] : ''
  if (mainLab) capsule(ctx, rgb, mainLab, mainR.x + mainR.w / 2, mainR.y + mainR.h + S * 0.02, S * 0.032, clamp(easeBack(ck * 1.2 - 0.2, 1.6), 0, 1.2))
  // 标题
  const lines = pipes(wstr(v, 'title', ''))
  if (plan.title && lines.length) {
    const tb = plan.title
    const tk = cK(1)
    const sub = wstr(v, 'sub', '').trim()
    const subH = sub ? S * 0.07 : 0
    if (layout === 'side' && tk > 0.01) drawBloom(ctx, tb.x + tb.w / 2, tb.y + tb.h * 0.45, Math.min(tb.w, tb.h) * 0.48, t * 0.25, petalsOf(8, seed + 9), rgb, tk, 0, Math.max(2, S * 0.008), S, t, false)
    enter(ctx, anim, tk, tb.x + tb.w / 2, tb.y + tb.h / 2, S, -1, () => {
      bouncyBlock(ctx, rgb, lines, tb.x + tb.w / 2, tb.y + (tb.h - subH) / 2, S * (land ? 0.11 : 0.13), tb.w * 0.94, tb.h - subH, Math.max(0, t - 0.35))
      if (sub) capsule(ctx, rgb, sub, tb.x + tb.w / 2, tb.y + tb.h - subH * 0.45, S * 0.036, 1)
    })
  }
  ctx.restore()
}

// ── 标注 ──────────────────────────────────────────────────────────────

const paintTag: Eb3Painter = (work, ctx, box, item, v) => {
  const { W, H, S } = frameOf(work)
  const { tin: t, kOut } = lifeOf(v, item, 0.5, 0.25)
  if (kOut <= 0.001) return
  const rgb = rgbOf(wstr(v, 'color', '#ff1f8e'))
  const face = faceRect(item, box, null)
  const sideArg = wstr(v, 'side', 'auto')
  const side = sideArg === 'left' ? -1 : sideArg === 'right' ? 1 : face.x + face.w / 2 < W / 2 ? 1 : -1
  const x0 = wnum(v, 'x', 0)
  const y0 = wnum(v, 'y', 0)
  const [px, py] = x0 > 0.001 || y0 > 0.001 ? [x0 * W, y0 * H] : nearFace(face, W, side)
  const text = wstr(v, 'text', '').trim()
  const sub = wstr(v, 'sub', '').trim()
  const variant = wstr(v, 'variant', 'pin')
  const lx = clamp(px + side * S * 0.28, W * 0.2, W * 0.8)
  // 标签落在脸上就挪到头顶上方（标签不压脸）
  const onFace = lx > face.x - S * 0.1 && lx < face.x + face.w + S * 0.1 && py - S * 0.14 > face.y - S * 0.06 && py - S * 0.14 < face.y + face.h
  const ly = clamp(onFace ? face.y - S * 0.09 : py - S * 0.14, H * 0.1, H * 0.8)
  const draw = easeOut(clamp01(t / 0.45))
  const lk = clamp(easeBack((t - 0.3) / 0.35, 1.7), 0, 1.2)
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalAlpha = kOut
  ctx.strokeStyle = tint(rgb, 1)
  ctx.fillStyle = tint(rgb, 1)
  ctx.lineCap = 'round'
  if (variant === 'ring') {
    const r = S * 0.07
    ctx.save()
    ctx.lineWidth = Math.max(3, S * 0.008)
    ctx.setLineDash([S * 0.016, S * 0.012])
    ctx.beginPath()
    ctx.arc(px, py, r * (0.9 + 0.1 * Math.sin(t * 3)), -Math.PI / 2, -Math.PI / 2 + TAU * draw)
    ctx.stroke()
    ctx.restore()
  } else {
    ctx.beginPath()
    ctx.arc(px, py, S * 0.012 * clamp(easeBack(t / 0.3, 2), 0, 1.3), 0, TAU)
    ctx.fill()
    ctx.lineWidth = S * 0.006
    ctx.strokeStyle = '#ffffff'
    ctx.stroke()
    ctx.strokeStyle = tint(rgb, 1)
  }
  // 线：虚线弧（pin / ring）或手绘箭头（arrow）
  const mx = (px + lx) / 2
  const my = Math.min(py, ly) - S * 0.06
  const N = 24
  ctx.save()
  ctx.lineWidth = Math.max(2.5, S * (variant === 'arrow' ? 0.008 : 0.005))
  if (variant !== 'arrow') ctx.setLineDash([S * 0.012, S * 0.01])
  ctx.beginPath()
  const sx = variant === 'ring' ? px + side * S * 0.07 : px
  for (let i = 0; i <= N * draw; i += 1) {
    const u = i / N
    const x = (1 - u) * (1 - u) * sx + 2 * (1 - u) * u * mx + u * u * lx
    const y = (1 - u) * (1 - u) * py + 2 * (1 - u) * u * my + u * u * ly
    if (i === 0) ctx.moveTo(x, y)
    else ctx.lineTo(x, y)
  }
  ctx.stroke()
  ctx.restore()
  if (variant === 'arrow' && draw > 0.98) {
    // 箭头头朝点
    const a = Math.atan2(py - my, px - mx)
    const hs = S * 0.03
    ctx.lineWidth = Math.max(2.5, S * 0.008)
    ctx.beginPath()
    ctx.moveTo(px - Math.cos(a - 0.5) * hs, py - Math.sin(a - 0.5) * hs)
    ctx.lineTo(px, py)
    ctx.lineTo(px - Math.cos(a + 0.5) * hs, py - Math.sin(a + 0.5) * hs)
    ctx.stroke()
  }
  if (text) {
    if (variant === 'arrow') {
      ctx.save()
      ctx.translate(lx, ly - S * 0.02)
      ctx.rotate(-side * 0.06)
      bouncyLine(ctx, rgb, text, 0, 0, S * 0.07, t - 0.3, 0)
      ctx.restore()
    } else capsule(ctx, rgb, text, lx, ly, S * 0.056, lk)
    if (sub) capsule(ctx, rgb, sub, lx, ly + S * 0.095, S * 0.034, clamp(easeBack((t - 0.45) / 0.35, 1.6), 0, 1.2), '#ffffff', tint(rgb, 1))
  }
  ctx.restore()
}

// ── 花瓣时间轴 ────────────────────────────────────────────────────────

const paintSteps: Eb3Painter = (work, ctx, box, item, v) => {
  const { W, H, S, land } = frameOf(work)
  // 入场（虚线铺开、节点一个个弹出）走按「入场用时」伸缩的时钟 tin；讲到第几步照常按 t
  const { t, tin, dur, kOut } = lifeOf(v, item, 0.45, 0.3)
  if (kOut <= 0.001) return
  const rgb = rgbOf(wstr(v, 'color', '#ff1f8e'))
  const face = faceRect(item, box, null)
  const items = pipes(wstr(v, 'items', '')).slice(0, 5)
  const n = Math.max(1, items.length)
  const title = wstr(v, 'title', '').trim()
  const zone = zoneOf(wstr(v, 'pos', 'auto'), W, H, face, land, 0.24)
  const seed = Math.round(wnum(v, 'seed', 21))
  const cues = cuesOfTimes(wstr(v, 'times', ''), n, dur, 0.2)
  const cur = curAt(cues, t)
  const titleH = title ? Math.min(zone.h * 0.28, S * 0.07) : 0
  const r = Math.min((zone.w / n) * 0.26, (zone.h - titleH) * 0.26)
  const cy = zone.y + titleH + (zone.h - titleH) * 0.38
  const xs = items.map((_, i) => zone.x + (zone.w * (i + 0.5)) / n)
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalAlpha = kOut
  if (title) bouncyLine(ctx, rgb, title, zone.x + zone.w / 2, zone.y + titleH * 0.5, titleH * 0.7, t, 0)
  // 虚线底 + 已经走到的实线
  if (n > 1) {
    ctx.save()
    ctx.lineCap = 'round'
    ctx.lineWidth = Math.max(3, r * 0.16)
    ctx.strokeStyle = tint(rgb, 0.3)
    ctx.setLineDash([r * 0.25, r * 0.22])
    ctx.beginPath()
    ctx.moveTo(xs[0], cy)
    ctx.lineTo(lerp(xs[0], xs[n - 1], easeOut(clamp01(tin / 0.6))), cy)
    ctx.stroke()
    ctx.setLineDash([])
    if (cur >= 0) {
      const at = cur === 0 ? 0 : cur - 1 + easeInOut(clamp01((t - cues[cur]) / 0.4))
      ctx.strokeStyle = tint(rgb, 1)
      ctx.lineWidth = Math.max(4, r * 0.22)
      ctx.beginPath()
      ctx.moveTo(xs[0], cy)
      ctx.lineTo(lerp(xs[0], xs[n - 1], clamp01(at / (n - 1))), cy)
      ctx.stroke()
    }
    ctx.restore()
  }
  items.forEach((label, i) => {
    const k = clamp(easeBack((tin - i * 0.1) / 0.4, 1.6), 0, 1.15)
    if (k <= 0.001) return
    const reached = i <= cur
    const active = i === cur
    const since = active ? t - cues[i] : 9
    const pulse = active ? 1 + 0.15 * Math.sin(Math.PI * clamp01(since / 0.35)) : 1
    ctx.save()
    ctx.translate(xs[i], cy)
    ctx.scale(k * pulse * (active ? 1.12 : 1), k * pulse * (active ? 1.12 : 1))
    stickerBase(ctx, scallopCircle(0, 0, r, 12, 0.07), rgb, S * 0.8, reached ? tint(rgb, 1) : '#ffffff')
    setFont(ctx, r * 0.9, { family: 'douyin', weight: 900 })
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillStyle = reached ? '#ffffff' : tint(rgb, 0.55)
    ctx.fillText(String(i + 1), 0, r * 0.05)
    ctx.restore()
    if (active && since < 0.7) burstLines(ctx, rgb, xs[i], cy, r * 1.3, 1 - since / 0.7, t, S, seed + i)
    let fs = Math.min(r * 0.62, S * 0.05)
    setFont(ctx, fs, { family: 'douyin', weight: 900 })
    const tw = ctx.measureText(label).width
    if (tw > (zone.w / n) * 0.95) fs *= ((zone.w / n) * 0.95) / tw
    setFont(ctx, fs, { family: 'douyin', weight: 900 })
    ctx.save()
    ctx.globalAlpha *= clamp01(k) * (reached || cur < 0 ? 1 : 0.55)
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.lineJoin = 'round'
    ctx.lineWidth = fs * 0.22
    ctx.strokeStyle = '#ffffff'
    ctx.strokeText(label, xs[i], cy + r * 1.65)
    ctx.fillStyle = tint(rgb, 1)
    ctx.fillText(label, xs[i], cy + r * 1.65)
    ctx.restore()
  })
  ctx.restore()
}

// ── 跑马字带 ──────────────────────────────────────────────────────────

const paintMarquee: Eb3Painter = (work, ctx, box, item, v) => {
  const { W, H, S, land } = frameOf(work)
  const { t, kOut } = lifeOf(v, item, 0.4, 0.3)
  if (kOut <= 0.001) return
  const rgb = rgbOf(wstr(v, 'color', '#ff1f8e'))
  const face = faceRect(item, box, null)
  const variant = wstr(v, 'variant', 'band')
  const pos = wstr(v, 'pos', 'auto')
  const text = wstr(v, 'text', '必看').trim() || '必看'
  const text2 = wstr(v, 'text2', '').trim() || text
  const speed = clamp(wnum(v, 'speed', 2.2), 0, 10)
  const tilt = (clamp(wnum(v, 'tilt', -8), -30, 30) * Math.PI) / 180
  const zone = zoneOf(pos === 'auto' ? 'auto' : pos, W, H, face, land, 0.16)
  const cy = pos === 'middle' ? H * 0.5 : zone.y + zone.h / 2
  const bh = S * 0.1
  const sweep = easeOut(clamp01(t / clamp(wnum(v, 'inSec', 0.4), 0.05, 2)))
  const L = Math.hypot(W, H) * 1.1
  const band = (y: number, rot: number, raw: string, dir: number, fill: string, ink: string): void => {
    ctx.save()
    ctx.translate(W / 2, y)
    ctx.rotate(rot)
    const bw = L * sweep
    // 网点影子 + 白边 + 带子
    const tile = tileOf('halftone', tint(rgb, 1), S * 0.016)
    ctx.fillStyle = tile ? (ctx.createPattern(tile, 'repeat') ?? tint(rgb, 0.5)) : tint(rgb, 0.5)
    ctx.fillRect(-L / 2 + S * 0.01, -bh / 2 + S * 0.018, bw, bh)
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(-L / 2, -bh / 2 - S * 0.008, bw, bh + S * 0.016)
    ctx.fillStyle = fill
    ctx.fillRect(-L / 2, -bh / 2, bw, bh)
    ctx.beginPath()
    ctx.rect(-L / 2, -bh / 2, bw, bh)
    ctx.clip()
    const unit = `${raw.replace(/\*/g, '✦')}  ✦  `
    const fs = bh * 0.56
    setFont(ctx, fs, { family: 'douyin', weight: 900 })
    const uw = Math.max(1, ctx.measureText(unit).width)
    const off = ((t * speed * fs * dir) % uw + uw) % uw
    ctx.fillStyle = ink
    ctx.textAlign = 'left'
    ctx.textBaseline = 'middle'
    for (let x = -L / 2 - uw + off; x < L / 2 + uw; x += uw) ctx.fillText(unit, x, fs * 0.05)
    ctx.restore()
  }
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalAlpha = kOut
  if (variant === 'cross') {
    band(cy, tilt, text, 1, tint(rgb, 1), '#ffffff')
    band(cy, -tilt, text2, -1, '#ffffff', tint(rgb, 1))
  } else band(cy, variant === 'flat' ? 0 : tilt, text, 1, tint(rgb, 1), '#ffffff')
  ctx.restore()
}

// ── 对话气泡 ──────────────────────────────────────────────────────────

const paintBubble: Eb3Painter = (work, ctx, box, item, v) => {
  const { W, H, S } = frameOf(work)
  const { t, kOut } = lifeOf(v, item, 0.4, 0.25)
  if (kOut <= 0.001) return
  const rgb = rgbOf(wstr(v, 'color', '#ff1f8e'))
  const face = faceRect(item, box, null)
  const variant = wstr(v, 'variant', 'comment')
  const sideArg = wstr(v, 'side', 'auto')
  const side = sideArg === 'left' ? -1 : sideArg === 'right' ? 1 : face.x + face.w / 2 < W / 2 ? 1 : -1
  const text = wstr(v, 'text', '').trim()
  const cps = clamp(wnum(v, 'cps', 14), 2, 60)
  const k = clamp(easeBack(t / clamp(wnum(v, 'inSec', 0.4), 0.05, 2), 1.7), 0, 1.15)
  const bw = Math.min(W * 0.66, S * 0.68)
  // 气泡放在脸旁边空的那边，上沿和脸上沿差不多高
  const bx = side > 0 ? clamp(face.x + face.w * 0.9, W * 0.05, W * 0.93 - bw) : clamp(face.x + face.w * 0.1 - bw, W * 0.05, W * 0.93 - bw)
  const fs = S * 0.05
  setFont(ctx, fs, { family: 'douyin', weight: 800 })
  // 折行（每行均分，标点不放行首）
  const chars = Array.from(text)
  const lines = wrapLines(ctx, text, bw * (variant === 'comment' ? 0.7 : variant === 'question' ? 0.66 : 0.72))
  const shown = typed(text, t - 0.25, cps)
  const bh = Math.max(S * 0.14, lines.length * fs * 1.4 + S * (variant === 'comment' ? 0.1 : 0.07))
  // 气泡底边（尾巴尖）落在头顶旁边，不压脸
  const by = clamp(face.y - face.h * 0.05 - bh, H * 0.08, H * 0.6)
  const tailX = side > 0 ? bx + bw * 0.12 : bx + bw * 0.88
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalAlpha = kOut
  const ox = side > 0 ? bx : bx + bw
  ctx.translate(ox, by + bh)
  ctx.scale(k, k)
  ctx.translate(-ox, -(by + bh))
  // 气泡形状
  let path: Path2D
  if (variant === 'think') {
    path = new Path2D()
    const n = 9
    for (let i = 0; i < n; i += 1) {
      const a = (i / n) * TAU
      path.ellipse(bx + bw / 2 + Math.cos(a) * bw * 0.4, by + bh / 2 + Math.sin(a) * bh * 0.36, bw * 0.16, bh * 0.26, 0, 0, TAU)
    }
    path.addPath(rrPath(bx + bw * 0.1, by + bh * 0.16, bw * 0.8, bh * 0.68, bh * 0.3))
  } else {
    path = rrPath(bx, by, bw, bh, Math.min(bh * 0.4, S * 0.05))
    const tail = new Path2D()
    tail.moveTo(tailX - side * S * 0.03, by + bh - 2)
    tail.lineTo(tailX - side * S * 0.06, by + bh + S * 0.05)
    tail.lineTo(tailX + side * S * 0.03, by + bh - 2)
    tail.closePath()
    path.addPath(tail)
  }
  stickerBase(ctx, path, rgb, S, '#ffffff')
  if (variant === 'think')
    for (let i = 0; i < 3; i += 1) {
      ctx.fillStyle = '#ffffff'
      ctx.strokeStyle = tint(rgb, 0.4)
      ctx.lineWidth = Math.max(2, S * 0.004)
      ctx.beginPath()
      ctx.arc(tailX - side * S * (0.02 + i * 0.03), by + bh + S * (0.03 + i * 0.03), S * (0.016 - i * 0.004), 0, TAU)
      ctx.fill()
      ctx.stroke()
    }
  let tx = bx + bw * 0.08
  let ty = by + S * 0.05
  if (variant === 'comment') {
    const ar = S * 0.038
    const ax = bx + bw * 0.08 + ar
    const ay = by + S * 0.025 + ar
    ctx.fillStyle = tint(rgb, 1)
    ctx.beginPath()
    ctx.arc(ax, ay, ar, 0, TAU)
    ctx.fill()
    const name = wstr(v, 'name', '网友').trim() || '网友'
    setFont(ctx, ar * 1.05, { family: 'douyin', weight: 900 })
    ctx.fillStyle = '#ffffff'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(Array.from(name)[0] ?? '友', ax, ay + ar * 0.06)
    setFont(ctx, fs * 0.8, { family: 'douyin', weight: 800 })
    ctx.fillStyle = tint(rgb, 0.7)
    ctx.textAlign = 'left'
    ctx.fillText(name, ax + ar * 1.4, ay)
    tx = ax + ar * 1.4
    ty = ay + ar * 1.2
  } else if (variant === 'question') {
    ctx.save()
    ctx.translate(bx + bw * 0.14, by + bh / 2)
    ctx.rotate(-0.12)
    bouncyLine(ctx, rgb, '?', 0, 0, Math.min(bh * 0.8, S * 0.13), 9, 0)
    ctx.restore()
    tx = bx + bw * 0.27
    ty = by + bh / 2 - ((lines.length - 1) * fs * 1.4) / 2 - fs * 0.5
  } else {
    tx = bx + bw * 0.14
    ty = by + bh / 2 - ((lines.length - 1) * fs * 1.4) / 2 - fs * 0.5
  }
  // 打出来的字
  setFont(ctx, fs, { family: 'douyin', weight: 800 })
  ctx.fillStyle = '#2a1020'
  ctx.textAlign = 'left'
  ctx.textBaseline = 'top'
  let left = Array.from(shown).length
  lines.forEach((l, i) => {
    if (left <= 0) return
    const part = Array.from(l).slice(0, left).join('')
    left -= Array.from(l).length
    ctx.fillText(part, tx, ty + i * fs * 1.4)
  })
  if (Array.from(shown).length < chars.length && Math.floor(t * 4) % 2 === 0) {
    ctx.fillStyle = tint(rgb, 1)
    ctx.fillRect(tx, ty + (lines.length - 1) * fs * 1.4 + fs * 1.1, fs * 0.5, Math.max(2, fs * 0.1))
  }
  ctx.restore()
}

// ── 评分花 ────────────────────────────────────────────────────────────

const paintRating: Eb3Painter = (work, ctx, box, item, v) => {
  const { W, H, S, land } = frameOf(work)
  const { tin: t, kOut } = lifeOf(v, item, 0.45, 0.3)
  if (kOut <= 0.001) return
  const rgb = rgbOf(wstr(v, 'color', '#ff1f8e'))
  const face = faceRect(item, box, null)
  const zone = zoneOf(wstr(v, 'pos', 'auto'), W, H, face, land, 0.24)
  const max = Math.round(clamp(wnum(v, 'max', 5), 3, 10))
  const score = clamp(parseFloat(wstr(v, 'score', '4.5')) || 0, 0, max)
  const label = wstr(v, 'label', '').trim()
  const seed = Math.round(wnum(v, 'seed', 27))
  const scoreW = zone.w * 0.3
  const r = Math.min(((zone.w - scoreW) / max) * 0.4, zone.h * 0.22)
  const cy = zone.y + zone.h * (label ? 0.4 : 0.5)
  const x0 = zone.x + scoreW + r
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalAlpha = kOut
  const rr = rand(seed)
  for (let i = 0; i < max; i += 1) {
    const x = x0 + i * r * 2.3
    const fill = clamp01(score - i)
    const k = clamp(easeBack((t - 0.2 - i * 0.12) / 0.35, 1.8), 0, 1.2)
    ctx.save()
    ctx.translate(x, cy)
    ctx.rotate(rr() * 0.6 - 0.3 + t * 0.2)
    ctx.scale(k, k)
    // 空的花：白底 + 主色描边
    const petals = 6
    const flower = new Path2D()
    for (let p = 0; p < petals; p += 1) {
      const a = (p / petals) * TAU
      flower.ellipse(Math.cos(a) * r * 0.5, Math.sin(a) * r * 0.5, r * 0.5, r * 0.32, a, 0, TAU)
    }
    ctx.lineWidth = Math.max(2, r * 0.16)
    ctx.strokeStyle = '#ffffff'
    ctx.stroke(flower)
    ctx.fillStyle = tint(rgb, 0.15)
    ctx.fill(flower)
    // 开到几成：右边裁掉
    if (fill > 0 && k > 0.5) {
      ctx.save()
      ctx.beginPath()
      ctx.rect(-r * 1.1, -r * 1.1, r * 2.2 * fill * clamp01((k - 0.5) * 2), r * 2.2)
      ctx.clip()
      ctx.fillStyle = tint(rgb, 1)
      ctx.fill(flower)
      ctx.restore()
    }
    ctx.fillStyle = fill > 0.5 ? '#ffe36b' : '#ffffff'
    ctx.beginPath()
    ctx.arc(0, 0, r * 0.28, 0, TAU)
    ctx.fill()
    ctx.restore()
  }
  // 大分数
  const sk = t - 0.2 - max * 0.12
  // 分数按字数定字号，整块放在左边那一栏里，不压到花
  const scoreText = score % 1 ? score.toFixed(1) : String(score)
  const ssz = Math.min(zone.h * 0.42, (scoreW * 0.8) / Math.max(1, Array.from(scoreText).length * 0.8))
  bouncyLine(ctx, rgb, `**${scoreText}**`, zone.x + scoreW * 0.45, cy, ssz, sk, 0)
  if (sk > 0 && sk < 0.7) burstLines(ctx, rgb, zone.x + scoreW * 0.45, cy, ssz * 0.9, 1 - sk / 0.7, t, S, seed)
  if (label) capsule(ctx, rgb, label, zone.x + zone.w / 2, zone.y + zone.h * 0.84, Math.min(S * 0.038, zone.h * 0.13), clamp(easeBack((sk - 0.1) / 0.35, 1.6), 0, 1.2))
  ctx.restore()
}

// ── 工作入口 / 缩略图 ─────────────────────────────────────────────────

export const EB3S6B_PAINTERS: Record<string, Eb3Painter> = {
  'fx-eb3s6-layout': paintLayout,
  'fx-eb3s6-tag': paintTag,
  'fx-eb3s6-steps': paintSteps,
  'fx-eb3s6-marquee': paintMarquee,
  'fx-eb3s6-bubble': paintBubble,
  'fx-eb3s6-rating': paintRating
}

const THUMB: Record<string, string> = {
  'fx-eb3s6-layout': '版式',
  'fx-eb3s6-tag': '标注',
  'fx-eb3s6-steps': '步骤',
  'fx-eb3s6-marquee': '字带',
  'fx-eb3s6-bubble': '气泡',
  'fx-eb3s6-rating': '评分'
}

export function paintEb3s6bThumb(ctx: Ctx, id: string, width: number, height: number): boolean {
  if (!EB3S6B_IDS.has(id)) return false
  const W = width
  const H = height
  const S = Math.min(W, H)
  const rgb: RGB = [255, 31, 142]
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, W, H)
  ctx.fillStyle = tint(rgb, 0.25)
  ctx.fill(rrPath(W * 0.12, H * 0.14, W * 0.76, H * 0.5, S * 0.06))
  ctx.fillStyle = tint(rgb, 1)
  ctx.fill(scallopCircle(W * 0.72, H * 0.6, S * 0.2, 12, 0.07))
  setFont(ctx, S * 0.18, { family: 'douyin', weight: 900 })
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = tint(rgb, 1)
  ctx.fillText(THUMB[id] ?? '风格6', W * 0.4, H * 0.84, W * 0.7)
  return true
}
