/**
 * 「多层版式」第四种剪辑风格（主画面让位）的元件车间。不抠像，主画面平时整屏，插内容时主画面整块让开，讲完回来。
 *
 * - fx-eb3s4-out     移出：主画面滑出 / 像门一样转开 / 歪着掉下去 / 缩到一角飞走 / 从中间劈开两扇门，露出后面铺满的素材
 * - fx-eb3s4-push    推移：素材把主画面推走 / 盖上去 / 主画面往后退成一张卡 / 3D 立方体转过去，交界可羽化
 * - fx-eb3s4-window  收进窗口：主画面缩进圆角窗，旁边排标题 + 要点（或素材），背后垫一行淡大字
 * - fx-eb3s4-split   让出半屏：主画面挤到一半，另一半放素材（上下 / 左右 / 斜切）
 * - fx-eb3s4-peek    缩到角落：素材铺满，主画面缩成角落的小圆窗 / 圆角窗 / 手机，人还在讲
 * - fx-eb3s4-zoom    穿进去：镜头往画面里一点（手里的东西 / 屏幕）冲进去，素材从那一点长出来铺满
 * - fx-eb3s4-flip    翻过去：主画面像卡片一样翻面，背面是素材 / 标题卡，讲完翻回来
 * - fx-eb3s4-title   整屏标题卡：主画面让开，露出大标题 / 章节号 / 金句 / 大数字
 * - fx-eb3s4-opener  片头：标题卡上开一扇窗长成整屏 / 两扇标题门打开 / 标题卡被主画面推走
 * - fx-eb3s4-ending  片尾：主画面收进窗口，旁边回顾几条 + 关注按钮被鼠标点一下
 *
 * 素材都走素材位（素材放在口播上方轨、和效果条重叠，讲到第几个换第几个：times 或素材在轨道上的起点）。
 * 眉头注释不 import 引擎（技能索引自检会把引擎换成桩），元件表照本文件写，改元件时一起改。
 */
import { numParam as wnum, strParam as wstr, type MotionParamDef, type MotionValues } from './motionParams'
import { rrPath } from './fxZen'
import type { Eb3EffectDef, Eb3Painter } from './fxEb3'
import { I, R, Sel, T, clamp, clamp01, faceRect, frameOf, lerp, sec, setFont, timeOf, type Box, type Ctx, type Pict } from './fxWgKit'
import { S1_ACCENTS, accentOf, check, drawMarkupLine, eBack, eIn, eInOut, eOut, picts, sparkle, text3d, toks, type Accent } from './fxEb3s1Kit'
import { cursor, pill } from './fxEb3s2Kit'
import {
  S4_BGS,
  TAU,
  backWord,
  bullets,
  coverInto,
  cuesFrom,
  curOf,
  dirVec,
  inOut,
  lerpRect,
  mainInto,
  materialsInto,
  placeholder,
  stageBg,
  tagPill,
  titleBand,
  yieldK,
  type Rect
} from './fxEb3s4Kit'

const pipes = (raw: string): string[] => raw.split(/\s*[|\n]\s*/).map((x) => x.trim()).filter(Boolean)
const P_ACCENT = (): MotionParamDef => Sel('accent', '强调色（一条片子只用一种）', 'look', 'blue', S1_ACCENTS)
const P_IN = (def = 0.55): MotionParamDef => sec(R('inSec', '让开的时长', 'anim', 0, 2, 0.01, def))
const P_OUT = (def = 0.45): MotionParamDef => sec(R('outSec', '回来的时长（0 = 不回来，直接接下一段）', 'anim', 0, 2, 0.01, def))
const IMGS = (n: number): MotionParamDef[] => ['img', 'img2', 'img3', 'img4', 'img5', 'img6'].slice(0, n).map((key, i) => I(key, `素材 ${i + 1}（素材位：图片 / 视频 / MG 动画）`))
const TIMES = (): MotionParamDef => T('times', '讲到第几个素材 / 要点的秒数（逗号分隔，效果条里第几秒；空 = 按素材在轨道上的起点 / 平均分）', '')
const DIRS: Array<[string, string]> = [
  ['left', '往左'],
  ['right', '往右'],
  ['up', '往上'],
  ['down', '往下']
]
const MAT_PARAMS = (): MotionParamDef[] => [
  ...IMGS(4),
  T('items', '每个素材左上角的小标签（| 分隔；没素材时是占位字）', ''),
  T('title', '素材铺满时压在下面的大标题（| 分行，**词** 强调；空 = 不要）', ''),
  TIMES(),
  sec(R('slideSec', '换下一个素材的时长', 'anim', 0.15, 1.2, 0.01, 0.45))
]

// ── 元件表 ────────────────────────────────────────────────────────────

export const EB3S4_EFFECT_ASSETS: Eb3EffectDef[] = [
  {
    id: 'fx-eb3s4-out',
    name: '风格4·移出（主画面整块让开，露出后面铺满的素材，讲完回来）',
    category: 'eb3',
    durationFrames: 120,
    params: [
      P_ACCENT(),
      Sel('variant', '怎么让开', 'anim', 'slide', [
        ['slide', '滑出去（默认）'],
        ['swing', '像门一样绕一边转开'],
        ['fall', '歪着掉下去'],
        ['shrink', '缩小飞到一角'],
        ['doors', '从中间劈开，两扇门往两边打开']
      ]),
      Sel('dir', '往哪边让', 'transform', 'left', DIRS),
      ...MAT_PARAMS(),
      P_IN(),
      P_OUT()
    ]
  },
  {
    id: 'fx-eb3s4-push',
    name: '风格4·推移（素材从一边进来把主画面推走 / 盖上去 / 把它压成后面一张卡 / 立方体转过去）',
    category: 'eb3',
    durationFrames: 120,
    params: [
      P_ACCENT(),
      Sel('variant', '怎么推', 'anim', 'push', [
        ['push', '推走（主画面和素材一起滑，默认）'],
        ['cover', '盖上去（主画面不动，素材滑上来盖住）'],
        ['stack', '叠卡（主画面往后退成一张小卡，素材从前面滑进来）'],
        ['cube', '立方体（像转一个方块，主画面转到侧面去）']
      ]),
      Sel('dir', '素材从哪边进来（主画面往反方向走）', 'transform', 'left', [
        ['left', '从右边进来、往左推'],
        ['right', '从左边进来、往右推'],
        ['up', '从下面进来、往上推'],
        ['down', '从上面进来、往下推']
      ]),
      R('feather', '交界羽化（0 = 硬边）', 'look', 0, 0.4, 0.01, 0.12),
      ...MAT_PARAMS(),
      P_IN(),
      P_OUT()
    ]
  },
  {
    id: 'fx-eb3s4-window',
    name: '风格4·收进窗口（主画面缩进圆角窗，旁边排标题 + 要点或素材，背后垫一行淡大字）',
    category: 'eb3',
    durationFrames: 150,
    params: [
      P_ACCENT(),
      Sel('layout', '版式', 'look', 'top', [
        ['top', '窗在上、字在下（竖屏默认）'],
        ['bottom', '窗在下、字在上'],
        ['side', '窗在一侧、字在另一侧（横屏默认）'],
        ['corner', '窗缩到右下角，中间大标题 + 要点']
      ]),
      Sel('bg', '底', 'look', 'blur', S4_BGS),
      T('title', '标题（| 分行，**词** 强调）', '剪辑的**三个步骤**'),
      T('items', '要点（| 分隔，讲到哪条出哪条）', '粗剪去气口|字幕和重点|包装和配乐'),
      Sel('list', '要点样式', 'look', 'number', [
        ['number', '编号圆章（默认）'],
        ['dot', '圆点'],
        ['check', '打勾'],
        ['plain', '只有字']
      ]),
      T('backText', '背后的淡大字（空 = 不要）', 'STEP'),
      ...IMGS(2),
      R('round', '窗口圆角', 'look', 0, 0.3, 0.005, 0.06),
      TIMES(),
      P_IN(),
      P_OUT()
    ]
  },
  {
    id: 'fx-eb3s4-split',
    name: '风格4·让出半屏（主画面挤到一半，另一半放素材：上下 / 左右 / 斜切）',
    category: 'eb3',
    durationFrames: 150,
    params: [
      P_ACCENT(),
      Sel('orient', '怎么分', 'look', 'auto', [
        ['auto', '自动（竖屏上下、横屏左右）'],
        ['tb', '上下'],
        ['lr', '左右'],
        ['slant', '斜切（中间一道斜缝）']
      ]),
      Sel('mainAt', '主画面在哪一半', 'transform', 'end', [
        ['end', '下 / 右（默认）'],
        ['start', '上 / 左']
      ]),
      R('ratio', '主画面占多少', 'transform', 0.3, 0.7, 0.01, 0.5),
      Sel('divider', '中间的缝', 'look', 'gap', [
        ['gap', '留一道缝（默认）'],
        ['line', '强调色细线'],
        ['none', '直接接上']
      ]),
      ...MAT_PARAMS(),
      P_IN(),
      P_OUT()
    ]
  },
  {
    id: 'fx-eb3s4-peek',
    name: '风格4·缩到角落（素材铺满，主画面缩成角落的小窗，人还在讲）',
    category: 'eb3',
    durationFrames: 150,
    params: [
      P_ACCENT(),
      Sel('shape', '小窗样子', 'look', 'circle', [
        ['circle', '圆窗（默认）'],
        ['round', '圆角窗'],
        ['phone', '手机']
      ]),
      Sel('corner', '放哪个角', 'transform', 'br', [
        ['br', '右下（默认）'],
        ['bl', '左下'],
        ['tr', '右上'],
        ['tl', '左上']
      ]),
      R('size', '小窗大小（占画面宽）', 'transform', 0.18, 0.5, 0.01, 0.34),
      ...MAT_PARAMS(),
      P_IN(),
      P_OUT()
    ]
  },
  {
    id: 'fx-eb3s4-zoom',
    name: '风格4·穿进去（镜头往画面里一点冲进去，素材从那一点长出来铺满，讲完退出来）',
    category: 'eb3',
    durationFrames: 120,
    params: [
      P_ACCENT(),
      R('x', '往哪冲·横（0 左 – 1 右）', 'transform', 0, 1, 0.005, 0.6),
      R('y', '往哪冲·纵（0 上 – 1 下）', 'transform', 0, 1, 0.005, 0.62),
      Sel('reveal', '素材怎么长出来', 'anim', 'circle', [
        ['circle', '圆形扩开（默认）'],
        ['rect', '圆角框扩开'],
        ['blur', '主画面冲糊、素材淡进来']
      ]),
      ...MAT_PARAMS(),
      P_IN(0.6),
      P_OUT(0.5)
    ]
  },
  {
    id: 'fx-eb3s4-flip',
    name: '风格4·翻过去（主画面像卡片一样翻面，背面是素材 / 标题卡，讲完翻回来）',
    category: 'eb3',
    durationFrames: 120,
    params: [
      P_ACCENT(),
      Sel('axis', '怎么翻', 'anim', 'y', [
        ['y', '左右翻（默认）'],
        ['x', '上下翻']
      ]),
      Sel('back', '背面是什么', 'look', 'media', [
        ['media', '素材（默认）'],
        ['card', '标题卡（title 写字）']
      ]),
      Sel('bg', '翻的时候后面的底 / 标题卡的底', 'look', 'dark', S4_BGS),
      { ...T('kicker', '标题卡上面的小字（背面 = 标题卡时）', ''), when: [{ key: 'back', is: ['card'] }] },
      ...MAT_PARAMS(),
      P_IN(0.6),
      P_OUT(0.6)
    ]
  },
  {
    id: 'fx-eb3s4-title',
    name: '风格4·整屏标题卡（主画面让开，露出大标题 / 章节号 / 金句 / 大数字，讲完回来）',
    category: 'eb3',
    durationFrames: 75,
    params: [
      P_ACCENT(),
      Sel('variant', '卡片内容', 'look', 'headline', [
        ['headline', '大标题（kicker + 两行大字，默认）'],
        ['chapter', '章节（巨大编号 + 章节名）'],
        ['quote', '金句（大引号 + 一句话 + 署名）'],
        ['number', '大数字（数字滚上去 + 一行说明）']
      ]),
      Sel('dir', '主画面往哪边让', 'transform', 'up', DIRS),
      Sel('bg', '卡片底', 'look', 'color', S4_BGS),
      T('kicker', '小字（标题上面 / 署名）', 'PART 02'),
      T('text', '主要的字（| 分行，**词** 强调；章节名 / 金句 / 数字）', '怎么**剪**'),
      { ...T('num', '章节号 / 数字后面的说明', '02'), when: [{ key: 'variant', is: ['chapter', 'number'] }] },
      P_IN(0.45),
      P_OUT(0.45)
    ]
  },
  {
    id: 'fx-eb3s4-opener',
    name: '风格4·片头（标题卡上开一扇窗长成整屏 / 两扇标题门打开 / 标题卡被主画面推走）',
    category: 'eb3',
    durationFrames: 90,
    params: [
      P_ACCENT(),
      Sel('variant', '样式', 'look', 'expand', [
        ['expand', '开窗（标题卡中间一扇小窗里是人，小窗长成整屏，默认）'],
        ['doors', '开门（标题印在两扇门上，门往两边打开露出人）'],
        ['push', '推走（主画面从下面推上来，把标题卡推走）']
      ]),
      Sel('bg', '标题卡的底', 'look', 'color', S4_BGS),
      T('kicker', '小字（栏目 / 期数）', 'VOL.01'),
      T('title', '标题（| 分行，**词** 强调）', '剪辑高手|**9527**'),
      T('sub', '一行小字', '一个人也能剪出一支团队的片子'),
      P_OUT(0.6)
    ]
  },
  {
    id: 'fx-eb3s4-ending',
    name: '风格4·片尾（主画面收进窗口，旁边回顾几条打勾 + 关注按钮被鼠标点一下）',
    category: 'eb3',
    durationFrames: 150,
    params: [
      P_ACCENT(),
      Sel('bg', '底', 'look', 'color', S4_BGS),
      T('title', '标题（**词** 强调）', '下期**见**'),
      T('items', '回顾（| 分隔，0–4 条）', '粗剪|字幕|包装|AI 对话'),
      T('cta', '按钮（| 分隔，第一个是会被点的那个）', '关注|点赞|收藏'),
      T('done', '点完之后第一个按钮上的字', '已关注'),
      sec(R('clickAt', '鼠标点下去的时间（效果条里第几秒，0 = 自动）', 'anim', 0, 10, 0.05, 0)),
      P_IN(0.6)
    ]
  }
]

export const EB3S4_IDS: ReadonlySet<string> = new Set(EB3S4_EFFECT_ASSETS.map((d) => d.id))
/** 都会重画整层：同一层上先画它们，叠在上面的字（推近 / 重点卡）后画 */
export const EB3S4_ORDER: Readonly<Record<string, number>> = Object.fromEntries([...EB3S4_IDS].map((id) => [id, 2]))

// ── 共用 ──────────────────────────────────────────────────────────────

type Base = {
  W: number
  H: number
  S: number
  land: boolean
  t: number
  dur: number
  snap: HTMLCanvasElement
  face: Box
  acc: Accent
  box: Box
}

function base(work: HTMLCanvasElement, ctx: Ctx, box: Box, item: Parameters<Eb3Painter>[3], v: MotionValues, tools: Parameters<Eb3Painter>[5], slot: string): Base | null {
  const { W, H, S, land } = frameOf(work)
  const snap = tools.snapshot(slot, work)
  if (!snap) return null
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.clearRect(0, 0, W, H)
  return { W, H, S, land, t: timeOf(item), dur: Math.max(0.4, item.duration ?? 4), snap, face: faceRect(item, box, null), acc: accentOf(v), box }
}

type Mats = { list: Array<Pict | null>; labels: string[]; n: number; cues: number[]; cur: number; since: number; slideSec: number }

function matsOf(v: MotionValues, tools: Parameters<Eb3Painter>[5], t: number, dur: number, offset: number): Mats {
  const list = picts(v, tools.image, 4)
  const labels = pipes(wstr(v, 'items', ''))
  const last = list.reduce((a, p, i) => (p ? i : a), -1)
  const n = clamp(Math.max(last + 1, labels.length, 1), 1, 4)
  // 第一个素材在主画面让开之后才算「讲到」；之后的按 times / 素材起点
  const cues = cuesFrom(v, n, dur).map((c, i) => (i === 0 ? 0 : Math.max(c, offset)))
  const cur = curOf(cues, t)
  return { list, labels, n, cues, cur, since: t - cues[cur], slideSec: clamp(wnum(v, 'slideSec', 0.45), 0.1, 1.5) }
}

/** 素材铺满整屏 + 标签 + 底部大标题（out / push / peek / zoom / flip 背面共用） */
function fullMaterials(ctx: Ctx, b: Base, v: MotionValues, m: Mats, area: Box, ux: number, uy: number, k: number, titleAt = 0.74, tagX = 0.05): void {
  materialsInto(ctx, m.list, m.labels, area, b.S, m.cur, m.since, m.slideSec, ux || -1, uy, b.acc)
  // 素材上下压一点暗，标签和标题看得清
  ctx.save()
  const g = ctx.createLinearGradient(0, area.y + area.h * 0.55, 0, area.y + area.h)
  g.addColorStop(0, 'rgba(0,0,0,0)')
  g.addColorStop(1, 'rgba(0,0,0,0.55)')
  ctx.fillStyle = g
  ctx.fillRect(area.x, area.y, area.w, area.h)
  ctx.restore()
  if (m.labels[m.cur] && m.list[m.cur]) tagPill(ctx, m.labels[m.cur], area.x + area.w * tagX, area.y + b.S * 0.06, b.S, b.acc, clamp01((m.cur === 0 ? k : 1) * clamp01(m.since / 0.3 + (m.cur === 0 ? 1 : 0))))
  const title = wstr(v, 'title', '').trim()
  if (title) titleBand(ctx, title, area.x + area.w / 2, area.y + area.h * titleAt, area.w * 0.88, b.S * 0.1, b.acc, clamp01((k - 0.6) / 0.4))
}

const fullRect = (b: Base): Rect => ({ x: 0, y: 0, w: b.W, h: b.H, r: 0 })

/** 强调色底上的强调字：换成白色系 3D（强调色字压在强调色底上看不清） */
const onBg = (acc: Accent, bg: string): Accent => (bg === 'color' ? { ...acc, hi: '#ffffff', lo: '#cfd9ff', ext: '#0b1550' } : acc)

// ── 移出 ──────────────────────────────────────────────────────────────

const paintOut: Eb3Painter = (work, ctx, box, item, v, tools) => {
  const b = base(work, ctx, box, item, v, tools, 'eb3s4-out')
  if (!b) return
  const { W, H, S, t, dur, snap, face } = b
  const { inSec, outSec } = inOut(v)
  const { k } = yieldK(t, dur, inSec, outSec)
  const variant = wstr(v, 'variant', 'slide')
  const [ux, uy] = dirVec(wstr(v, 'dir', 'left'))
  const m = matsOf(v, tools, t, dur, inSec)
  ctx.save()
  fullMaterials(ctx, b, v, m, { x: 0, y: 0, w: W, h: H }, ux, uy, k)
  if (k < 0.999) {
    if (variant === 'doors') {
      // 两扇门：主画面从中间劈开，左右（或上下）两半往外打开
      const vert = uy !== 0
      for (const side of [-1, 1]) {
        ctx.save()
        const off = side * k * (vert ? H : W) * 0.55
        ctx.beginPath()
        if (vert) ctx.rect(0, side < 0 ? 0 : H / 2, W, H / 2)
        else ctx.rect(side < 0 ? 0 : W / 2, 0, W / 2, H)
        ctx.clip()
        ctx.translate(vert ? 0 : off, vert ? off : 0)
        ctx.shadowColor = 'rgba(0,0,0,0.5)'
        ctx.shadowBlur = S * 0.05 * k
        ctx.drawImage(snap, 0, 0)
        ctx.restore()
      }
    } else if (variant === 'swing') {
      // 门：绕让出那一边的边转开（横向压扁 + 往那边挪，远的一边变暗）
      const e = eIn(k)
      const vert = uy !== 0
      const sx = vert ? 1 : Math.max(0.01, Math.cos(e * Math.PI * 0.5))
      const sy = vert ? Math.max(0.01, Math.cos(e * Math.PI * 0.5)) : 1
      const px = ux < 0 ? 0 : ux > 0 ? W : W / 2
      const py = uy < 0 ? 0 : uy > 0 ? H : H / 2
      ctx.save()
      ctx.translate(px, py)
      ctx.scale(sx, sy)
      ctx.translate(-px, -py)
      ctx.shadowColor = 'rgba(0,0,0,0.5)'
      ctx.shadowBlur = S * 0.06 * k
      ctx.drawImage(snap, 0, 0)
      ctx.fillStyle = `rgba(0,0,0,${0.55 * e})`
      ctx.fillRect(0, 0, W, H)
      ctx.restore()
    } else if (variant === 'fall') {
      const e = eIn(k)
      mainInto(ctx, snap, W, H, S, box, face, { x: ux * e * W * 0.3, y: e * H * 1.1, w: W, h: H, r: S * 0.04 * k, rot: (ux >= 0 ? 1 : -1) * e * 0.35 }, { shadow: k, border: 'none' })
    } else if (variant === 'shrink') {
      const e = eInOut(k)
      const tw = W * 0.18
      const th = H * 0.18
      const tx = ux < 0 ? -tw : ux > 0 ? W : W / 2 - tw / 2
      const ty = uy < 0 ? -th : uy > 0 ? H : H * 0.04
      mainInto(ctx, snap, W, H, S, box, face, lerpRect(fullRect(b), { x: tx, y: ty, w: tw, h: th, r: S * 0.03 }, e), { shadow: k, faceY: 0.5 })
    } else {
      const e = eInOut(k)
      ctx.save()
      ctx.translate(ux * e * W, uy * e * H)
      ctx.shadowColor = 'rgba(0,0,0,0.5)'
      ctx.shadowBlur = S * 0.05 * Math.min(1, k * 4)
      ctx.drawImage(snap, 0, 0)
      ctx.restore()
    }
  }
  ctx.restore()
}

// ── 推移 ──────────────────────────────────────────────────────────────

const paintPush: Eb3Painter = (work, ctx, box, item, v, tools) => {
  const b = base(work, ctx, box, item, v, tools, 'eb3s4-push')
  if (!b) return
  const { W, H, S, t, dur, snap, face } = b
  const { inSec, outSec } = inOut(v)
  const { k } = yieldK(t, dur, inSec, outSec)
  const variant = wstr(v, 'variant', 'push')
  const [ux, uy] = dirVec(wstr(v, 'dir', 'left'))
  const m = matsOf(v, tools, t, dur, inSec)
  const L = uy !== 0 ? H : W
  const off = (1 - k) * L
  const scratch = (draw: () => void, dx: number, dy: number, feather: number): void => {
    // 素材层（带羽化边）：先画到离屏，再用渐变把迎着主画面的那一边擦软
    ctx.save()
    ctx.translate(dx, dy)
    draw()
    if (feather > 0.001 && k < 0.999) {
      ctx.globalCompositeOperation = 'destination-out'
      const f = feather * L
      const g = uy !== 0 ? ctx.createLinearGradient(0, uy < 0 ? 0 : H, 0, uy < 0 ? f : H - f) : ctx.createLinearGradient(ux < 0 ? 0 : W, 0, ux < 0 ? f : W - f, 0)
      g.addColorStop(0, 'rgba(0,0,0,1)')
      g.addColorStop(1, 'rgba(0,0,0,0)')
      ctx.fillStyle = g
      ctx.fillRect(0, 0, W, H)
    }
    ctx.restore()
  }
  const drawMats = (): void => fullMaterials(ctx, b, v, m, { x: 0, y: 0, w: W, h: H }, ux, uy, k)
  const feather = clamp(wnum(v, 'feather', 0.12), 0, 0.5)
  ctx.save()
  if (variant === 'cover') {
    ctx.drawImage(snap, 0, 0)
    ctx.fillStyle = `rgba(0,0,0,${0.4 * k})`
    ctx.fillRect(0, 0, W, H)
    scratch(drawMats, -ux * off, -uy * off, feather)
  } else if (variant === 'stack') {
    // 主画面往后退成一张卡（缩小、变暗、往让开的方向挪一点），素材从前面滑进来
    const e = eInOut(k)
    stageBg(ctx, W, H, S, snap, 'dark', b.acc, t)
    mainInto(ctx, snap, W, H, S, box, face, lerpRect(fullRect(b), { x: W * 0.12 + ux * W * 0.08, y: H * 0.1 + uy * H * 0.05, w: W * 0.76, h: H * 0.76, r: S * 0.05 }, e), { shadow: 1, alpha: 1 - e * 0.35 })
    scratch(drawMats, -ux * off, -uy * off, 0)
  } else if (variant === 'cube') {
    // 立方体：主画面往让开的方向压扁转走，素材从另一边展开（近似透视：按转角压扁 + 暗面）
    const e = eInOut(k)
    const vert = uy !== 0
    const a = e * Math.PI * 0.5
    const mainW = Math.cos(a)
    const matW = Math.sin(a)
    const draw = (fn: () => void, frac: number, startEdge: boolean, shade: number): void => {
      if (frac <= 0.003) return
      ctx.save()
      const size = (vert ? H : W) * frac
      if (vert) {
        const y0 = startEdge ? (uy < 0 ? 0 : H - size) : uy < 0 ? H - size : 0
        ctx.translate(0, y0)
        ctx.scale(1, frac)
      } else {
        const x0 = startEdge ? (ux < 0 ? 0 : W - size) : ux < 0 ? W - size : 0
        ctx.translate(x0, 0)
        ctx.scale(frac, 1)
      }
      fn()
      if (shade > 0.01) {
        ctx.fillStyle = `rgba(0,0,0,${shade})`
        ctx.fillRect(0, 0, W, H)
      }
      ctx.restore()
    }
    draw(() => ctx.drawImage(snap, 0, 0), mainW, true, e * 0.55)
    draw(drawMats, matW, false, (1 - e) * 0.55)
  } else {
    ctx.save()
    ctx.translate(ux * k * (uy !== 0 ? 0 : W), uy * k * (uy !== 0 ? H : 0))
    ctx.drawImage(snap, 0, 0)
    ctx.restore()
    scratch(drawMats, -ux * off, -uy * off, feather)
  }
  ctx.restore()
}

// ── 收进窗口 ──────────────────────────────────────────────────────────

const paintWindow: Eb3Painter = (work, ctx, box, item, v, tools) => {
  const b = base(work, ctx, box, item, v, tools, 'eb3s4-window')
  if (!b) return
  const { W, H, S, land, t, dur, snap, face, acc } = b
  const { inSec, outSec } = inOut(v)
  const { k } = yieldK(t, dur, inSec, outSec)
  let layout = wstr(v, 'layout', 'top')
  if (land && (layout === 'top' || layout === 'bottom')) layout = 'side'
  const wbg = wstr(v, 'bg', 'blur')
  const dark = stageBg(ctx, W, H, S, snap, wbg, acc, t)
  const ink = dark ? '#ffffff' : '#12131a'
  const tacc = onBg(acc, wbg)
  let win: Rect
  let zone: Box
  const rr = clamp(wnum(v, 'round', 0.06), 0, 0.3)
  if (layout === 'side') {
    const ww = land ? W * 0.46 : W * 0.56
    const wh = land ? H * 0.72 : H * 0.5
    win = { x: W * 0.05, y: (H - wh) / 2, w: ww, h: wh, r: Math.min(ww, wh) * rr }
    zone = { x: win.x + ww + W * 0.05, y: H * 0.2, w: W * 0.9 - ww - W * 0.05, h: H * 0.62 }
  } else if (layout === 'corner') {
    const ww = W * 0.34
    const wh = ww * 1.25
    win = { x: W * 0.95 - ww, y: H * 0.78 - wh, w: ww, h: wh, r: ww * rr * 1.5 }
    zone = { x: W * 0.08, y: H * 0.16, w: W * 0.84, h: win.y - H * 0.2 }
  } else {
    const wh = H * 0.42
    const top = layout === 'bottom' ? H * 0.5 : H * 0.07
    win = { x: W * 0.07, y: top, w: W * 0.86, h: wh, r: W * 0.86 * rr * 0.5 }
    zone = layout === 'bottom' ? { x: W * 0.09, y: H * 0.07, w: W * 0.82, h: H * 0.4 } : { x: W * 0.09, y: H * 0.53, w: W * 0.82, h: H * 0.3 }
  }
  backWord(ctx, wstr(v, 'backText', '').trim(), W / 2, win.y + win.h / 2, W, S, ink, k, -t * S * 0.02)
  mainInto(ctx, snap, W, H, S, box, face, lerpRect(fullRect(b), win, eInOut(k)), { shadow: k, border: k > 0.05 ? (dark ? 'rgba(255,255,255,0.9)' : acc.solid) : 'none' })
  // 字：主画面收好以后出来，结尾回去前先收
  const kt = clamp01((t - inSec * 0.8) / 0.35) * clamp01((dur - t - outSec * 0.6) / 0.25)
  if (kt <= 0.001) return
  ctx.save()
  ctx.globalAlpha *= kt
  const title = wstr(v, 'title', '').trim()
  const items = pipes(wstr(v, 'items', '')).slice(0, 5)
  const imgs = picts(v, tools.image, 2)
  const size = Math.min(S * (layout === 'corner' ? 0.11 : 0.095), zone.w / 6)
  let y = zone.y
  if (title) {
    const lines = title.split('|').filter((s) => s.trim()).length
    const align = layout === 'side'
    const lh = size * 1.22
    title.split('|').map((s) => s.trim()).filter(Boolean).forEach((line, row) => {
      setFont(ctx, size, { family: 'sans', weight: 900 })
      const w = toks(line).reduce((a, tk) => a + ctx.measureText(tk.t).width, 0)
      const sz = w > zone.w ? (size * zone.w) / w : size
      const cx = align ? zone.x + Math.min(zone.w, w * (sz / size)) / 2 : zone.x + zone.w / 2
      drawMarkupLine(ctx, line, cx, y + lh * (row + 0.5), sz, { style: '3d', anim: 'drop', family: 'sans', ink, acc: tacc, t: t - inSec * 0.8, row, inSec: 0.35 })
    })
    y += lines * lh + size * 0.4
    ctx.fillStyle = acc.solid
    ctx.fillRect(layout === 'side' ? zone.x : zone.x + zone.w / 2 - S * 0.05, y - size * 0.25, S * 0.1 * eOut(kt), Math.max(3, S * 0.006))
    y += size * 0.3
  }
  const rest: Box = { x: zone.x, y, w: zone.w, h: zone.y + zone.h - y }
  if (imgs.some(Boolean)) {
    // 有素材：要点区换成素材（一张铺满、两张并排）
    const n = imgs[1] ? 2 : 1
    const gap = S * 0.02
    const cw = (rest.w - gap * (n - 1)) / n
    const ch = Math.min(rest.h, cw * 0.75)
    for (let i = 0; i < n; i += 1) {
      const e = clamp(eBack(clamp01((t - inSec * 0.9 - i * 0.15) / 0.4), 1.2), 0, 1.1)
      if (e <= 0.001) continue
      const x = rest.x + i * (cw + gap)
      ctx.save()
      ctx.globalAlpha *= clamp01(e * 2)
      ctx.translate(x + cw / 2, rest.y + ch / 2)
      ctx.scale(e, e)
      ctx.translate(-(x + cw / 2), -(rest.y + ch / 2))
      ctx.shadowColor = 'rgba(0,0,0,0.35)'
      ctx.shadowBlur = S * 0.03
      ctx.fillStyle = '#fff'
      ctx.fill(rrPath(x, rest.y, cw, ch, S * 0.02))
      ctx.shadowColor = 'transparent'
      ctx.save()
      ctx.clip(rrPath(x + S * 0.006, rest.y + S * 0.006, cw - S * 0.012, ch - S * 0.012, S * 0.016))
      const p = imgs[i]
      if (p) coverInto(ctx, p, x, rest.y, cw, ch)
      else placeholder(ctx, x, rest.y, cw, ch, S, items[i] ?? '', acc)
      ctx.restore()
      ctx.restore()
    }
  } else if (items.length) {
    const cues = cuesFrom(v, items.length, dur, 0.5).map((c) => Math.max(c, inSec + 0.2) + 0.1)
    bullets(ctx, items, rest, S, t, cues, acc, ink, wstr(v, 'list', 'number'), S * 0.062)
  }
  ctx.restore()
}

// ── 让出半屏 ──────────────────────────────────────────────────────────

const paintSplit: Eb3Painter = (work, ctx, box, item, v, tools) => {
  const b = base(work, ctx, box, item, v, tools, 'eb3s4-split')
  if (!b) return
  const { W, H, S, land, t, dur, snap, face, acc } = b
  const { inSec, outSec } = inOut(v)
  const { k } = yieldK(t, dur, inSec, outSec)
  const e = eInOut(k)
  let orient = wstr(v, 'orient', 'auto')
  if (orient === 'auto') orient = land ? 'lr' : 'tb'
  const mainEnd = wstr(v, 'mainAt', 'end') !== 'start'
  const ratio = clamp(wnum(v, 'ratio', 0.5), 0.2, 0.8)
  const divider = wstr(v, 'divider', 'gap')
  const gap = divider === 'gap' ? S * 0.012 : 0
  const m = matsOf(v, tools, t, dur, inSec)
  ctx.fillStyle = '#0d0e12'
  ctx.fillRect(0, 0, W, H)
  if (orient === 'slant') {
    // 斜切：一道斜缝，主画面在下 / 右，素材在上 / 左；缝从画外扫进来
    const cut = lerp(mainEnd ? -0.2 : 1.2, 1 - ratio, e)
    const slope = H * 0.12
    const yA = H * cut - slope
    const yB = H * cut + slope
    const matPath = new Path2D()
    matPath.moveTo(0, 0)
    matPath.lineTo(W, 0)
    matPath.lineTo(W, yA)
    matPath.lineTo(0, yB)
    matPath.closePath()
    const mainPath = new Path2D()
    mainPath.moveTo(0, yB + gap)
    mainPath.lineTo(W, yA + gap)
    mainPath.lineTo(W, H)
    mainPath.lineTo(0, H)
    mainPath.closePath()
    ctx.save()
    ctx.clip(mainPath)
    // 主画面按露出来的那块（斜缝以下）取景，脸放在这块偏上，不会被斜缝切掉
    const top = Math.max(0, Math.min(yA, yB))
    mainInto(ctx, snap, W, H, S, box, face, { x: 0, y: top, w: W, h: H - top, r: 0 }, { shadow: 0, border: 'none', faceY: 0.38 })
    ctx.restore()
    ctx.save()
    ctx.clip(matPath)
    fullMaterials(ctx, b, { ...v, title: '' }, m, { x: 0, y: 0, w: W, h: Math.max(yA, yB) }, -1, 0, k)
    ctx.restore()
    if (divider === 'line') {
      ctx.strokeStyle = acc.solid
      ctx.lineWidth = Math.max(4, S * 0.01)
      ctx.beginPath()
      ctx.moveTo(0, yB)
      ctx.lineTo(W, yA)
      ctx.stroke()
    }
    const title = wstr(v, 'title', '').trim()
    if (title) titleBand(ctx, title, W / 2, Math.min(yA, yB) - S * 0.12, W * 0.86, S * 0.08, acc, clamp01((k - 0.6) / 0.4))
    return
  }
  const vert = orient === 'tb'
  const total = vert ? H : W
  const mainSize = lerp(total, total * ratio, e)
  const matSize = total - mainSize - gap * e
  const mainR: Rect = vert ? { x: 0, y: mainEnd ? total - mainSize : 0, w: W, h: mainSize, r: 0 } : { x: mainEnd ? total - mainSize : 0, y: 0, w: mainSize, h: H, r: 0 }
  const matArea: Box = vert ? { x: 0, y: mainEnd ? 0 : mainSize + gap * e, w: W, h: matSize } : { x: mainEnd ? 0 : mainSize + gap * e, y: 0, w: matSize, h: H }
  if (matSize > 1) fullMaterials(ctx, b, v, m, matArea, vert ? 0 : -1, vert ? -1 : 0, k)
  mainInto(ctx, snap, W, H, S, box, face, mainR, { shadow: 0, border: 'none', faceY: 0.4 })
  if (divider === 'line' && e > 0.01) {
    ctx.fillStyle = acc.solid
    const lw = Math.max(4, S * 0.008)
    if (vert) ctx.fillRect(0, (mainEnd ? mainR.y : mainR.h) - lw / 2, W, lw)
    else ctx.fillRect((mainEnd ? mainR.x : mainR.w) - lw / 2, 0, lw, H)
  }
}

// ── 缩到角落 ──────────────────────────────────────────────────────────

const paintPeek: Eb3Painter = (work, ctx, box, item, v, tools) => {
  const b = base(work, ctx, box, item, v, tools, 'eb3s4-peek')
  if (!b) return
  const { W, H, S, t, dur, snap, face } = b
  const { inSec, outSec } = inOut(v)
  const { k } = yieldK(t, dur, inSec, outSec)
  const e = eInOut(k)
  const m = matsOf(v, tools, t, dur, inSec)
  const shape = wstr(v, 'shape', 'circle')
  const corner = wstr(v, 'corner', 'br')
  fullMaterials(ctx, b, v, m, { x: 0, y: 0, w: W, h: H }, -1, 0, k, corner.startsWith('b') ? 0.22 : 0.74, corner === 'tl' ? 0.62 : 0.05)
  const ww = clamp(wnum(v, 'size', 0.34), 0.1, 0.6) * W
  const wh = shape === 'circle' ? ww : shape === 'phone' ? ww * 1.9 : ww * 1.25
  const mx = W * 0.05
  const tx = corner.endsWith('l') ? mx : W - mx - ww
  // 下面的角让开字幕带（0.8H 以上）
  const ty = corner.startsWith('t') ? H * 0.08 : H * 0.78 - wh
  const target: Rect = { x: tx, y: ty, w: ww, h: wh, r: shape === 'phone' ? ww * 0.16 : ww * 0.12 }
  const rc = lerpRect(fullRect(b), target, e)
  if (shape === 'phone' && e > 0.02) {
    ctx.save()
    ctx.globalAlpha = clamp01(e * 2)
    ctx.shadowColor = 'rgba(0,0,0,0.5)'
    ctx.shadowBlur = S * 0.05
    ctx.fillStyle = '#121318'
    const pad = S * 0.012 * e
    ctx.fill(rrPath(rc.x - pad, rc.y - pad, rc.w + pad * 2, rc.h + pad * 2, rc.r + pad))
    ctx.restore()
  }
  const circle = shape === 'circle' && e > 0.98
  if (shape === 'circle') rc.r = lerp(0, Math.min(rc.w, rc.h) / 2, e)
  mainInto(ctx, snap, W, H, S, box, face, rc, { shadow: e, border: shape === 'phone' ? 'none' : e > 0.05 ? '#ffffff' : 'none', borderW: 0.008, faceY: 0.48, circle, zoom: lerp(1, shape === 'phone' ? 1.15 : shape === 'round' ? 1.3 : 1.7, e) })
  // 小窗边上一个说话的小波纹
  if (e > 0.95 && shape === 'circle') {
    const p = (t * 1.2) % 1
    ctx.strokeStyle = `rgba(255,255,255,${(1 - p) * 0.7})`
    ctx.lineWidth = Math.max(2, S * 0.004)
    ctx.beginPath()
    ctx.arc(rc.x + rc.w / 2, rc.y + rc.h / 2, rc.w / 2 + S * (0.01 + p * 0.03), 0, TAU)
    ctx.stroke()
  }
}

// ── 穿进去 ────────────────────────────────────────────────────────────

const paintZoom: Eb3Painter = (work, ctx, box, item, v, tools) => {
  const b = base(work, ctx, box, item, v, tools, 'eb3s4-zoom')
  if (!b) return
  const { W, H, S, t, dur, snap } = b
  const { inSec, outSec } = inOut(v, 0.6, 0.5)
  const { k } = yieldK(t, dur, inSec, outSec)
  const px = clamp01(wnum(v, 'x', 0.6)) * W
  const py = clamp01(wnum(v, 'y', 0.62)) * H
  const reveal = wstr(v, 'reveal', 'circle')
  const m = matsOf(v, tools, t, dur, inSec)
  // 主画面往那一点冲进去（放大到 6 倍），素材从那一点长出来
  const z = Math.pow(6, eIn(clamp01(k / 0.85)))
  ctx.save()
  ctx.translate(px, py)
  ctx.scale(z, z)
  ctx.translate(-px, -py)
  if (reveal === 'blur' && k > 0.05) ctx.filter = `blur(${(S * 0.004 * k * 4).toFixed(1)}px)`
  ctx.drawImage(snap, 0, 0)
  ctx.restore()
  const g = clamp01((k - 0.25) / 0.75)
  if (g <= 0.001) return
  const e = eOut(g)
  ctx.save()
  if (reveal === 'blur') ctx.globalAlpha = e
  else {
    const R = Math.hypot(Math.max(px, W - px), Math.max(py, H - py)) * e
    ctx.beginPath()
    if (reveal === 'rect') {
      const w = lerp(S * 0.05, W * 1.05, e)
      const h = lerp(S * 0.05, H * 1.05, e)
      ctx.roundRect(lerp(px, W / 2, e) - w / 2, lerp(py, H / 2, e) - h / 2, w, h, S * 0.05 * (1 - e))
    } else ctx.arc(px, py, R, 0, TAU)
    ctx.clip()
  }
  ctx.translate(px, py)
  const s = lerp(1.25, 1, e)
  ctx.scale(s, s)
  ctx.translate(-px, -py)
  fullMaterials(ctx, b, v, m, { x: 0, y: 0, w: W, h: H }, -1, 0, k)
  ctx.restore()
  if (reveal === 'circle' && e < 0.98) {
    ctx.strokeStyle = 'rgba(255,255,255,0.9)'
    ctx.lineWidth = Math.max(3, S * 0.008)
    ctx.beginPath()
    ctx.arc(px, py, Math.hypot(Math.max(px, W - px), Math.max(py, H - py)) * e, 0, TAU)
    ctx.stroke()
  }
}

// ── 翻过去 ────────────────────────────────────────────────────────────

/** 一张标题卡（翻面 / 整屏标题用）：kicker + 大字 */
function titleCard(ctx: Ctx, b: Base, v: MotionValues, area: Box, k: number): void {
  const bgKind = wstr(v, 'bg', 'color') === 'blur' ? 'color' : wstr(v, 'bg', 'color')
  const dark = stageBg(ctx, b.W, b.H, b.S, b.snap, bgKind, b.acc, b.t)
  const ink = dark ? '#ffffff' : '#12131a'
  const kicker = wstr(v, 'kicker', '').trim()
  if (kicker) pill(ctx, kicker, area.x + area.w / 2, area.y + area.h * 0.36, b.S * 0.032, dark ? 'light' : 'accent', b.acc, 'unbounded')
  const text = wstr(v, 'title', '').trim() || wstr(v, 'text', '').trim()
  if (text) titleBand(ctx, text, area.x + area.w / 2, area.y + area.h * 0.5, area.w * 0.86, b.S * 0.14, onBg(b.acc, bgKind), k, ink)
}

const paintFlip: Eb3Painter = (work, ctx, box, item, v, tools) => {
  const b = base(work, ctx, box, item, v, tools, 'eb3s4-flip')
  if (!b) return
  const { W, H, S, t, dur, snap } = b
  const { inSec, outSec } = inOut(v, 0.6, 0.6)
  const { k } = yieldK(t, dur, inSec, outSec)
  const xAxis = wstr(v, 'axis', 'y') === 'x'
  const back = wstr(v, 'back', 'media')
  const m = matsOf(v, tools, t, dur, inSec)
  stageBg(ctx, W, H, S, snap, wstr(v, 'bg', 'dark'), b.acc, t)
  const a = eInOut(k) * Math.PI
  const sc = Math.abs(Math.cos(a))
  const showBack = a > Math.PI / 2
  // 翻的时候整张卡缩一点（像拿起来翻）
  const lift = 1 - 0.12 * Math.sin(a)
  ctx.save()
  ctx.translate(W / 2, H / 2)
  ctx.scale(lift * (xAxis ? 1 : Math.max(0.005, sc)), lift * (xAxis ? Math.max(0.005, sc) : 1))
  ctx.translate(-W / 2, -H / 2)
  ctx.shadowColor = 'rgba(0,0,0,0.5)'
  ctx.shadowBlur = S * 0.05 * Math.sin(a)
  ctx.save()
  ctx.beginPath()
  ctx.roundRect(0, 0, W, H, S * 0.05 * Math.sin(a))
  ctx.clip()
  if (showBack) {
    if (back === 'card') titleCard(ctx, b, v, { x: 0, y: 0, w: W, h: H }, clamp01((k - 0.6) / 0.4))
    else fullMaterials(ctx, b, v, m, { x: 0, y: 0, w: W, h: H }, -1, 0, k)
  } else ctx.drawImage(snap, 0, 0)
  ctx.fillStyle = `rgba(0,0,0,${0.4 * Math.sin(a)})`
  ctx.fillRect(0, 0, W, H)
  ctx.restore()
  ctx.restore()
}

// ── 整屏标题卡 ────────────────────────────────────────────────────────

const paintTitle: Eb3Painter = (work, ctx, box, item, v, tools) => {
  const b = base(work, ctx, box, item, v, tools, 'eb3s4-title')
  if (!b) return
  const { W, H, S, t, dur, snap, acc } = b
  const { inSec, outSec } = inOut(v, 0.45, 0.45)
  const { k } = yieldK(t, dur, inSec, outSec)
  const variant = wstr(v, 'variant', 'headline')
  const [ux, uy] = dirVec(wstr(v, 'dir', 'up'))
  const bgKind = wstr(v, 'bg', 'color')
  const dark = stageBg(ctx, W, H, S, snap, bgKind, acc, t)
  const ink = dark ? '#ffffff' : '#12131a'
  const tacc = onBg(acc, bgKind)
  const kt = clamp01((t - inSec * 0.6) / 0.4) * clamp01((dur - t - outSec * 0.5) / 0.25)
  const kicker = wstr(v, 'kicker', '').trim()
  const text = wstr(v, 'text', '').trim()
  const num = wstr(v, 'num', '').trim()
  ctx.save()
  ctx.globalAlpha *= kt
  if (variant === 'chapter') {
    const size = Math.min(S * 0.55, (W * 0.9) / Math.max(1, num.length * 0.75))
    ctx.save()
    ctx.translate(0, (1 - eOut(kt)) * size * 0.3)
    setFont(ctx, size, { family: 'unbounded', weight: 900 })
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.lineWidth = Math.max(3, size * 0.025)
    ctx.strokeStyle = dark ? 'rgba(255,255,255,0.9)' : acc.solid
    ctx.strokeText(num, W / 2, H * 0.4)
    ctx.restore()
    if (kicker) pill(ctx, kicker, W / 2, H * 0.4 - size * 0.62, S * 0.032, dark ? 'light' : 'accent', acc, 'unbounded')
    if (text) titleBand(ctx, text, W / 2, H * 0.4 + size * 0.62, W * 0.86, S * 0.11, tacc, kt, ink)
  } else if (variant === 'quote') {
    setFont(ctx, S * 0.4, { family: 'serif', weight: 900 })
    ctx.textAlign = 'left'
    ctx.textBaseline = 'top'
    ctx.fillStyle = dark ? 'rgba(255,255,255,0.3)' : acc.soft
    ctx.fillText('“', W * 0.07, H * 0.2)
    if (text) titleBand(ctx, text, W / 2, H * 0.45, W * 0.84, S * 0.095, tacc, kt, ink)
    if (kicker) {
      setFont(ctx, S * 0.034, { family: 'sans', weight: 700 })
      ctx.textAlign = 'right'
      ctx.textBaseline = 'middle'
      ctx.fillStyle = dark ? 'rgba(255,255,255,0.75)' : '#5b5f6e'
      ctx.fillText(`— ${kicker}`, W * 0.9, H * 0.6)
    }
  } else if (variant === 'number') {
    const mm = text.replace(/\*\*/g, '').match(/^(\D*?)(\d+(?:\.\d+)?)(.*)$/)
    const ck = eOut(clamp01((t - inSec * 0.6) / 1))
    const shown = mm ? `${mm[1]}${(parseFloat(mm[2]) * ck).toFixed((mm[2].split('.')[1] ?? '').length)}${mm[3]}` : text.replace(/\*\*/g, '')
    let size = S * 0.34
    setFont(ctx, size, { family: 'unbounded', weight: 900 })
    const full = mm ? `${mm[1]}${mm[2]}${mm[3]}` : shown
    const w = ctx.measureText(full).width
    if (w > W * 0.9) size *= (W * 0.9) / w
    text3d(ctx, shown, W / 2, H * 0.42, size, dark ? { ...acc, hi: '#ffffff', lo: '#dfe6ff', ext: acc.ext } : acc, 'center', 'unbounded', 1.6)
    if (kicker) pill(ctx, kicker, W / 2, H * 0.42 - size * 0.8, S * 0.032, dark ? 'light' : 'accent', acc)
    if (num) {
      setFont(ctx, S * 0.05, { family: 'sans', weight: 800 })
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillStyle = ink
      ctx.fillText(num, W / 2, H * 0.42 + size * 0.75, W * 0.86)
    }
  } else {
    if (kicker) pill(ctx, kicker, W / 2, H * 0.36, S * 0.034, dark ? 'light' : 'accent', acc, 'unbounded')
    if (text) titleBand(ctx, text, W / 2, H * 0.47, W * 0.9, S * 0.16, tacc, kt, ink)
    ctx.fillStyle = dark ? '#ffffff' : acc.solid
    ctx.fillRect(W / 2 - S * 0.06 * eOut(kt), H * 0.6, S * 0.12 * eOut(kt), Math.max(3, S * 0.007))
  }
  ctx.restore()
  // 主画面：往 dir 滑走，回来时从同一边回来
  if (k < 0.999) {
    const e = eInOut(k)
    ctx.save()
    ctx.translate(ux * e * W, uy * e * H)
    ctx.shadowColor = 'rgba(0,0,0,0.5)'
    ctx.shadowBlur = S * 0.05
    ctx.drawImage(snap, 0, 0)
    ctx.restore()
  }
}

// ── 片头 ──────────────────────────────────────────────────────────────

const paintOpener: Eb3Painter = (work, ctx, box, item, v, tools) => {
  const b = base(work, ctx, box, item, v, tools, 'eb3s4-opener')
  if (!b) return
  const { W, H, S, t, dur, snap, face, acc } = b
  const outSec = Math.max(0.2, clamp(wnum(v, 'outSec', 0.6), 0, 2))
  const variant = wstr(v, 'variant', 'expand')
  const open = eInOut(clamp01((t - (dur - outSec)) / outSec))
  const kicker = wstr(v, 'kicker', '').trim()
  const title = wstr(v, 'title', '').trim()
  const sub = wstr(v, 'sub', '').trim()
  const bgKind = wstr(v, 'bg', 'color')
  const card = (dy = 0, dx = 0): boolean => {
    ctx.save()
    ctx.translate(dx, dy)
    const dark = stageBg(ctx, W, H, S, snap, bgKind, acc, t)
    const ink = dark ? '#ffffff' : '#12131a'
    const kk = clamp01((t - 0.1) / 0.4)
    if (kicker) pill(ctx, kicker, W / 2, H * 0.13, S * 0.036, dark ? 'light' : 'accent', acc, 'unbounded')
    if (title) titleBand(ctx, title, W / 2, H * 0.25, W * 0.9, S * 0.18, onBg(acc, bgKind), kk, ink)
    if (sub) {
      const sk = clamp01((t - 0.6) / 0.5)
      const shown = Array.from(sub).slice(0, Math.ceil(sk * Array.from(sub).length)).join('')
      setFont(ctx, S * 0.04, { family: 'sans', weight: 700 })
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillStyle = dark ? 'rgba(255,255,255,0.85)' : '#4d5260'
      ctx.fillText(shown, W / 2, H * 0.37, W * 0.86)
    }
    ctx.restore()
    return dark
  }
  if (variant === 'doors') {
    ctx.drawImage(snap, 0, 0)
    for (const side of [-1, 1]) {
      ctx.save()
      ctx.beginPath()
      ctx.rect(side < 0 ? 0 : W / 2, 0, W / 2, H)
      ctx.clip()
      ctx.translate(side * open * W * 0.55, 0)
      ctx.shadowColor = 'rgba(0,0,0,0.5)'
      card()
      ctx.fillStyle = 'rgba(255,255,255,0.7)'
      ctx.fillRect(side < 0 ? W / 2 - S * 0.004 : W / 2, 0, S * 0.004, H)
      ctx.restore()
    }
    return
  }
  if (variant === 'push') {
    card(-open * H)
    ctx.save()
    ctx.translate(0, (1 - open) * H)
    ctx.shadowColor = 'rgba(0,0,0,0.5)'
    ctx.shadowBlur = S * 0.05
    ctx.drawImage(snap, 0, 0)
    ctx.restore()
    return
  }
  // expand：标题卡下半部一扇小窗（人在里面讲），结尾小窗长成整屏
  card()
  const pop = clamp(eBack(clamp01((t - 0.3) / 0.5), 1.3), 0, 1.1)
  const ww = W * 0.7
  const wh = H * 0.46
  const win: Rect = { x: (W - ww) / 2, y: H * 0.44, w: ww, h: wh, r: S * 0.05 }
  const scaled: Rect = { x: win.x + (win.w * (1 - pop)) / 2, y: win.y + (win.h * (1 - pop)) / 2, w: win.w * pop, h: win.h * pop, r: win.r }
  if (pop > 0.01) mainInto(ctx, snap, W, H, S, box, face, lerpRect(scaled, fullRect(b), open), { shadow: 1 - open, border: open < 0.95 ? '#ffffff' : 'none', borderW: 0.008 })
}

// ── 片尾 ──────────────────────────────────────────────────────────────

const paintEnding: Eb3Painter = (work, ctx, box, item, v, tools) => {
  const b = base(work, ctx, box, item, v, tools, 'eb3s4-ending')
  if (!b) return
  const { W, H, S, land, t, dur, snap, face, acc } = b
  const inSec = Math.max(0.2, clamp(wnum(v, 'inSec', 0.6), 0, 2))
  const k = eInOut(t / inSec)
  const bgKind = wstr(v, 'bg', 'color')
  const dark = stageBg(ctx, W, H, S, snap, bgKind, acc, t)
  const ink = dark ? '#ffffff' : '#12131a'
  const win: Rect = land ? { x: W * 0.05, y: H * 0.14, w: W * 0.46, h: H * 0.72, r: S * 0.04 } : { x: W * 0.08, y: H * 0.06, w: W * 0.84, h: H * 0.42, r: S * 0.05 }
  mainInto(ctx, snap, W, H, S, box, face, lerpRect(fullRect(b), win, k), { shadow: k, border: k > 0.05 ? '#ffffff' : 'none' })
  const after = t - inSec
  if (after <= 0) return
  const zone: Box = land ? { x: W * 0.56, y: H * 0.16, w: W * 0.39, h: H * 0.7 } : { x: W * 0.1, y: H * 0.52, w: W * 0.8, h: H * 0.42 }
  const title = wstr(v, 'title', '').trim()
  const items = pipes(wstr(v, 'items', '')).slice(0, 4)
  const cta = pipes(wstr(v, 'cta', '')).slice(0, 3)
  let y = zone.y + S * 0.06
  if (title) {
    titleBand(ctx, title, zone.x + zone.w / 2, y, zone.w, S * 0.13, onBg(acc, bgKind), clamp01(after / 0.4), ink)
    y += S * 0.13
  }
  if (items.length) {
    const fs = S * 0.042
    items.forEach((s, i) => {
      const e = clamp(eBack(clamp01((after - 0.3 - i * 0.15) / 0.35), 1.3), 0, 1.1)
      if (e <= 0.001) return
      const ly = y + i * fs * 1.7
      ctx.save()
      ctx.globalAlpha *= clamp01(e * 2)
      ctx.translate((1 - clamp01(e)) * S * 0.05, 0)
      ctx.strokeStyle = dark ? '#ffffff' : acc.solid
      ctx.lineWidth = Math.max(3, fs * 0.12)
      ctx.lineCap = 'round'
      ctx.lineJoin = 'round'
      check(ctx, zone.x + zone.w * 0.28, ly, fs * 0.45, clamp01((after - 0.45 - i * 0.15) / 0.3))
      setFont(ctx, fs, { family: 'sans', weight: 800 })
      ctx.fillStyle = ink
      ctx.textAlign = 'left'
      ctx.textBaseline = 'middle'
      ctx.fillText(s, zone.x + zone.w * 0.28 + fs * 0.9, ly + fs * 0.04)
      ctx.restore()
    })
    y += items.length * S * 0.042 * 1.7 + S * 0.04
  }
  if (cta.length) {
    const clickAt0 = clamp(wnum(v, 'clickAt', 0), 0, 30)
    const clickAt = clickAt0 > 0.01 ? clickAt0 : Math.min(dur - 0.8, inSec + 1.6 + items.length * 0.15)
    const clicked = t >= clickAt
    const bs = S * 0.05
    const by = Math.min(y + bs, zone.y + zone.h - bs)
    setFont(ctx, bs, { family: 'sans', weight: 900 })
    const labels = cta.map((s, i) => (i === 0 && clicked ? wstr(v, 'done', '已关注') : s))
    const ws = labels.map((s) => ctx.measureText(s).width + bs * 2)
    const gap = bs * 0.6
    const total = ws.reduce((a, c) => a + c, 0) + gap * (cta.length - 1)
    let x = zone.x + zone.w / 2 - total / 2
    let first: [number, number] = [x, by]
    labels.forEach((s, i) => {
      const bk = clamp(eBack(clamp01((after - 0.8 - i * 0.12) / 0.35), 1.5), 0, 1.1)
      const w = ws[i]
      const bx = x + w / 2
      if (i === 0) first = [bx, by]
      if (bk > 0.01) {
        const press = i === 0 && t >= clickAt && t < clickAt + 0.15 ? 0.9 : 1
        ctx.save()
        ctx.translate(bx, by)
        ctx.scale(bk * press, bk * press)
        ctx.translate(-bx, -by)
        ctx.shadowColor = 'rgba(0,0,0,0.3)'
        ctx.shadowBlur = bs * 0.5
        ctx.fillStyle = i === 0 ? (clicked ? 'rgba(20,22,30,0.6)' : '#ff3b5c') : '#ffffff'
        ctx.fill(rrPath(bx - w / 2, by - bs * 0.95, w, bs * 1.9, bs * 0.95))
        ctx.shadowColor = 'transparent'
        setFont(ctx, bs, { family: 'sans', weight: 900 })
        ctx.fillStyle = i === 0 ? '#ffffff' : acc.lo
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.fillText(s, bx, by + bs * 0.05)
        ctx.restore()
      }
      x += w + gap
    })
    const mStart = clickAt - 0.7
    if (t > mStart && t < clickAt + 0.9) {
      const p = eInOut(clamp01((t - mStart) / 0.6))
      const leave = eInOut(clamp01((t - clickAt - 0.3) / 0.5))
      cursor(ctx, lerp(W * 0.9, first[0] + bs * 0.4, p) + leave * W * 0.2, lerp(H * 1.02, first[1] + bs * 0.2, p) + leave * H * 0.05, S * 0.055, t >= clickAt && t < clickAt + 0.15 ? 1 : 0)
    }
    if (clicked && t < clickAt + 0.8) {
      const p = (t - clickAt) / 0.8
      for (let i = 0; i < 6; i += 1) {
        const a = (i / 6) * TAU
        ctx.globalAlpha = 1 - p
        ctx.fillStyle = i % 2 ? '#ffe873' : '#ffffff'
        sparkle(ctx, first[0] + Math.cos(a) * S * (0.06 + p * 0.08), first[1] + Math.sin(a) * S * (0.04 + p * 0.06), S * 0.014)
      }
      ctx.globalAlpha = 1
    }
  }
}

// ── 工作入口 / 缩略图 ─────────────────────────────────────────────────

export const EB3S4_PAINTERS: Record<string, Eb3Painter> = {
  'fx-eb3s4-out': paintOut,
  'fx-eb3s4-push': paintPush,
  'fx-eb3s4-window': paintWindow,
  'fx-eb3s4-split': paintSplit,
  'fx-eb3s4-peek': paintPeek,
  'fx-eb3s4-zoom': paintZoom,
  'fx-eb3s4-flip': paintFlip,
  'fx-eb3s4-title': paintTitle,
  'fx-eb3s4-opener': paintOpener,
  'fx-eb3s4-ending': paintEnding
}

const THUMB: Record<string, string> = {
  'fx-eb3s4-out': '移出',
  'fx-eb3s4-push': '推移',
  'fx-eb3s4-window': '窗口',
  'fx-eb3s4-split': '半屏',
  'fx-eb3s4-peek': '角落',
  'fx-eb3s4-zoom': '穿进去',
  'fx-eb3s4-flip': '翻面',
  'fx-eb3s4-title': '标题卡',
  'fx-eb3s4-opener': '片头',
  'fx-eb3s4-ending': '片尾'
}

/** 面板缩略图：深色底、一张主画面小卡往一边让开、后面一块强调色 */
export function paintEb3s4Thumb(ctx: Ctx, id: string, width: number, height: number): boolean {
  if (!EB3S4_IDS.has(id)) return false
  const W = width
  const H = height
  const S = Math.min(W, H)
  const g = ctx.createLinearGradient(0, 0, W * 0.4, H)
  g.addColorStop(0, '#5a7dff')
  g.addColorStop(1, '#1c2a86')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, W, H)
  ctx.save()
  ctx.shadowColor = 'rgba(0,0,0,0.4)'
  ctx.shadowBlur = S * 0.06
  ctx.fillStyle = '#3a3f4c'
  ctx.fill(rrPath(W * 0.08, H * 0.12, W * 0.5, H * 0.62, S * 0.05))
  ctx.restore()
  ctx.fillStyle = '#e8c4a8'
  ctx.beginPath()
  ctx.ellipse(W * 0.33, H * 0.36, S * 0.09, S * 0.11, 0, 0, TAU)
  ctx.fill()
  setFont(ctx, S * 0.16, { family: 'sans', weight: 900 })
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = '#ffffff'
  ctx.fillText(THUMB[id] ?? '风格4', W * 0.62, H * 0.85, W * 0.7)
  return true
}
