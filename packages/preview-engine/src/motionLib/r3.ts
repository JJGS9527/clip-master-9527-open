/**
 * 动效「双色海报」五个分类（r3-）：简约演示 风格3 的零件，单独拿出来也能用（拖到时间线上自己改字 / 换素材）。
 * - r3sub 字幕动画 c01–c50：一句话当一小块海报字来排、来动（不是字幕轨那种一行字）；
 * - r3list 并列词 l01–l50：2–6 个并列的词怎么排、怎么一个个出来；
 * - r3text 文字入场 t01–t50：关键词 / 标题这种大字的进场；
 * - r3mat 素材入场 m01–m50：图片 / 视频素材以什么形状、什么方式出现（图片位默认收同时间轨道上的素材）；
 * - r3mg MG 动画 g01–g50：太阳、三角旗、爪印、闪光短线、爱心、闪电…小图形动画。
 * 画法都在引擎的 fxR3*.ts（风格3 整片效果 fx-er1-s3 用的同一套），这里只是包成动效：给区域、读参数、转时间。
 */
import type { MotionAssetDef } from '../motion'
import type { MotionSoundCue } from '../motionSound'
import { motionPicture } from '../motionImages'
import { mkCanvas } from '../fxCleanKit'
import { R3_PALETTES, env3, itemsOf, pal3Of, sun, type Box, type Pict } from '../fxR3Kit'
import { CAP_DESIGNS, drawCap } from '../fxR3Caps'
import { LIST_DESIGNS, drawList } from '../fxR3Lists'
import { TEXT_DESIGNS, drawText } from '../fxR3Texts'
import { MAT_DESIGNS, drawMat } from '../fxR3Mats'
import { MG_DESIGNS, drawMg } from '../fxR3Mg'
import { P, motion, type M, type MotionSpec } from './kit'

const PAL = P.pick('pal', '配色', 'riso', R3_PALETTES.map((p) => [p.id, p.name]))
const POS_Y = (def: number): ReturnType<typeof P.num> => P.num('posY', '竖向位置（0 顶 / 1 底）', def, 0.05, 0.95, 0.01)
const SIZE = P.num('size', '大小', 1, 0.4, 1.8, 0.02)
const short = (name: string): string => name.split('（')[0] ?? name
const explain = (name: string): string => /（(.*)）/.exec(name)?.[1] ?? name

function withSound(spec: MotionSpec, sounds: MotionSoundCue[]): MotionAssetDef {
  return { ...motion(spec), sounds }
}

/** 区域：宽 fw × 高 fh（按画面比例），中心在 posY 那一高度 */
function zoneOf(m: M, fw: number, fh: number, landW = fw, landH = fh): Box {
  const sz = m.n('size', 1)
  const w = Math.min(m.w * 0.98, m.w * (m.L ? landW : fw) * sz)
  const h = Math.min(m.h * 0.98, m.h * (m.L ? landH : fh) * sz)
  const cy = m.h * m.n('posY', 0.5)
  return { x: (m.w - w) / 2, y: Math.max(0, Math.min(m.h - h, cy - h / 2)), w, h }
}
const envOf = (m: M) => env3(m.c, m.w, m.h, m.t, pal3Of(m.s('pal', 'riso')))

// ── 没放素材时的示意图（一张小风景：天、太阳、山） ───────────────────

let sample: Pict | null = null
function samplePict(): Pict | null {
  if (sample) return sample
  const cv = mkCanvas(640, 480)
  const g = cv?.getContext('2d')
  if (!cv || !g) return null
  const sky = g.createLinearGradient(0, 0, 0, 480)
  sky.addColorStop(0, '#8fc3e8')
  sky.addColorStop(1, '#f6e3c4')
  g.fillStyle = sky
  g.fillRect(0, 0, 640, 480)
  sun({ ctx: g, W: 640, H: 480, S: 480, land: true, t: 0, pal: pal3Of('riso'), seed: 0 }, 470, 140, 54, 1, '#f5a33a', 0, 12)
  g.fillStyle = '#5f9a6e'
  g.beginPath()
  g.moveTo(0, 360)
  g.quadraticCurveTo(160, 250, 330, 340)
  g.quadraticCurveTo(470, 280, 640, 330)
  g.lineTo(640, 480)
  g.lineTo(0, 480)
  g.fill()
  g.fillStyle = '#3f7656'
  g.beginPath()
  g.moveTo(0, 420)
  g.quadraticCurveTo(250, 340, 640, 420)
  g.lineTo(640, 480)
  g.lineTo(0, 480)
  g.fill()
  sample = { img: cv, iw: 640, ih: 480 }
  return sample
}
function pictOf(m: M): Pict | null {
  const key = m.s('img', '')
  const pic = key ? motionPicture(key) : null
  if (pic) return { img: pic.image, iw: pic.width, ih: pic.height }
  return key ? null : samplePict()
}

// ── 五个分类 ─────────────────────────────────────────────────────────

const SUBS: MotionAssetDef[] = CAP_DESIGNS.map((d) =>
  withSound(
    {
      id: `r3-sub-${d.id}`,
      name: `${d.id} ${short(d.name)}`,
      cat: 'r3sub',
      sec: 2.6,
      build: 0.5,
      exit: 0.14,
      exitMode: 'self',
      note: `双色海报·字幕动画：${explain(d.name)}。一句话一条（字幕文字填进「这一句」），配简约演示 风格3 用；整片风格里会自动按时间线字幕逐句换着用。`,
      params: [P.text('text', '这一句', '其实选口红只看三点'), PAL, POS_Y(0.8), SIZE],
      draw: (m) => drawCap(envOf(m), d.id, { text: m.s('text'), t: m.t, d: m.D, zone: zoneOf(m, 0.94, 0.22, 0.74, 0.3), idx: 0 })
    },
    [{ at: 0.01, sfx: 'subtitle', gain: -18 }]
  )
)

const LISTS: MotionAssetDef[] = LIST_DESIGNS.map((d) =>
  withSound(
    {
      id: `r3-list-${d.id}`,
      name: `${d.id} ${short(d.name)}`,
      cat: 'r3list',
      sec: 4.5,
      build: 1.6,
      exit: 0.3,
      exitMode: 'self',
      note: `双色海报·并列词：${explain(d.name)}。词用顿号分开（2–6 个），标题可空。`,
      params: [P.text('items', '并列词（用、分隔，2–6 个）', '肤色、场合、质地'), P.text('title', '标题（可空）', '选口红看三点'), PAL, POS_Y(0.68), SIZE],
      draw: (m) => drawList(envOf(m), d.id, { items: itemsOf(m.s('items')), title: m.s('title'), age: m.t, life: m.D, zone: zoneOf(m, 0.92, 0.4, 0.62, 0.62), idx: 0 })
    },
    [
      { at: 0.05, sfx: 'pop', gain: -13 },
      { at: 0.45, sfx: 'pop', gain: -14 },
      { at: 0.85, sfx: 'pop', gain: -14 }
    ]
  )
)

const TEXTS: MotionAssetDef[] = TEXT_DESIGNS.map((d) =>
  withSound(
    {
      id: `r3-text-${d.id}`,
      name: `${d.id} ${short(d.name)}`,
      cat: 'r3text',
      sec: 3.2,
      build: 0.9,
      exit: 0.35,
      exitMode: 'self',
      note: `双色海报·文字入场：${explain(d.name)}。主字 2–10 个字（超过 5 个自动拆两行），小字用英文短语更像海报。`,
      params: [P.text('text', '主字', '选口红只看三点'), P.text('note', '小字（窄长大写，可空）', 'THREE POINTS'), PAL, POS_Y(0.68), SIZE],
      draw: (m) => drawText(envOf(m), d.id, { text: m.s('text'), note: m.s('note'), age: m.t, life: m.D, zone: zoneOf(m, 0.88, 0.3, 0.6, 0.5), idx: 0 })
    },
    [{ at: 0.04, sfx: 'title-hit', gain: -13 }]
  )
)

const MATS: MotionAssetDef[] = MAT_DESIGNS.map((d) =>
  withSound(
    {
      id: `r3-mat-${d.id}`,
      name: `${d.id} ${short(d.name)}`,
      cat: 'r3mat',
      sec: 4,
      build: 0.9,
      exit: 0.3,
      exitMode: 'self',
      note: `双色海报·素材入场：${explain(d.name)}。图片位默认收同时间轨道上的图片 / 视频（也可以直接选一张图），说明文字挂在卡片左下角。`,
      params: [P.image('img', '素材'), P.text('label', '说明（可空）', ''), PAL, POS_Y(0.68), SIZE],
      draw: (m) => drawMat(envOf(m), d.id, { pict: pictOf(m), age: m.t, life: m.D, zone: zoneOf(m, 0.84, 0.4, 0.56, 0.66), idx: 0, label: m.s('label') })
    },
    [{ at: 0.02, sfx: 'swipe', gain: -12 }]
  )
)

/**
 * 会把「图形上的字」画出来的几款（旗子 / 横幅 / 气泡 / 吊牌 / 印章…，fxR3Mg.ts 里读 s.text 的那几个）。
 * 其余 43 款是纯图形，这个参数拖了没反应（2026-11-28 参数体检），不给它们开。
 */
const MG_WITH_TEXT: ReadonlySet<string> = new Set(['g02', 'g06', 'g21', 'g22', 'g25', 'g42', 'g50'])

const MGS: MotionAssetDef[] = MG_DESIGNS.map((d) =>
  withSound(
    {
      id: `r3-mg-${d.id}`,
      name: `${d.id} ${short(d.name)}`,
      cat: 'r3mg',
      sec: 3,
      build: 0.6,
      exit: 0.25,
      exitMode: 'self',
      note: `双色海报·MG 动画：${explain(d.name)}。放在人头旁边点缀，进场后一直在动。`,
      params: [...(MG_WITH_TEXT.has(d.id) ? [P.text('text', '图形上的字（可空 = 用这一款的默认字）', '')] : []), PAL, P.num('posX', '横向位置（0 左 / 1 右）', 0.75, 0.05, 0.95, 0.01), POS_Y(0.22), SIZE],
      draw: (m) => {
        const S = Math.min(m.w, m.h) * 0.3 * m.n('size', 1)
        const cx = m.w * m.n('posX', 0.75)
        const cy = m.h * m.n('posY', 0.22)
        drawMg(envOf(m), d.id, { age: m.t, life: m.D, box: { x: cx - S / 2, y: cy - S / 2, w: S, h: S }, text: m.s('text'), idx: 0 })
      }
    },
    [{ at: 0.02, sfx: 'pop', gain: -14 }]
  )
)

export const R3_MOTIONS: MotionAssetDef[] = [...SUBS, ...LISTS, ...TEXTS, ...MATS, ...MGS]
