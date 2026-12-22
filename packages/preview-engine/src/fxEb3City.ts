/**
 * 视频效果「多层版式」第二十五种剪辑风格「城市插画海报」（fx-eb3-city）。
 *
 * 照一组扁平矢量的城市插画海报提炼：白纸上一张大圆角插画卡，卡下面一行巨大的正红窄粗体字（名字 / 标题），再下面一行小字「Batch: GD01」。
 * 插画是纯色块拼出来的：橙色天空和一团团云、几只飞鸟、电线杆；歪歪扭扭叠起来的蓝橙盒子楼；藏青夜空下的红色拱桥和单轨列车；
 * 青蓝天空下的红橙黄几栋方楼；落日、城市剪影和栏杆上的一瓶小黄花。整张卡上一层很细的纸颗粒。
 *
 * 一个效果条盖住整段口播：
 * - 插画卡：场景（sunset 蓝橙盒子楼 / metro 红色拱桥列车 / towers 红橙黄方楼 / dusk 落日城市剪影）按镜头表切换，新场景像幕布一样从下往上升起来
 * - 人：抠了像（透明底）就站在插画前面（像海报里看城市的那个人）；没抠就装在楼正面一扇粗框大窗里
 * - billboard：讲到素材，楼前立起一块广告牌，素材印在上面（人那扇窗挪到左下角、变小）
 * - 卡下面的红色大字：平常是标题，讲到重点词时翻上去换成它，停 hold 秒翻回标题
 * - 字幕：引擎把时间线上的字幕收进来，拼在插画卡下沿的一块白色胶囊里
 * - 云慢慢漂、鸟一扇一扇飞过、列车从桥上开过去
 * 镜头表（shots「秒 场景[@] 文字」| 分隔）：场景 sunset / metro / towers / dusk；后面加 @ = 这一段立广告牌（素材按起点认）；文字 = 广告牌角上的小标签
 * 眉头注释不 import 引擎（技能索引自检会把引擎换成桩），元件表照本文件写，改元件时一起改。
 */

import { boolParam, numParam as wnum, strParam as wstr, type MotionValues } from './motionParams'
import { easeBack, easeInOut, type Eb3EffectDef, type Eb3Painter } from './fxEb3'
import { rand } from './fxEb3c'
import { B, I, R, Sel, T, clamp, clamp01, faceRect, frameOf, hash, isMatted, pictOf, sec, setFont, timeOf, type Box, type Ctx, type FxItem, type Pict } from './fxWgKit'
import { mainCover } from './fxEb3Lay'
import { withCards } from './fxEb3Cards'
import { trySubFx } from './fxEb3Subs'

const SCENES = ['sunset', 'metro', 'towers', 'dusk'] as const
type Scene = (typeof SCENES)[number]

export const EB3CITY_EFFECT_ASSETS: Eb3EffectDef[] = [
  {
    id: 'fx-eb3-city',
    name: '城市插画海报（整片：白纸上一张圆角扁平插画卡 + 下面巨大的红色窄粗体字；场景按镜头表升起来换，人站在插画前 / 装在楼的大窗里，讲到素材立广告牌）',
    category: 'eb3',
    durationFrames: 300,
    params: [
      T('shots', '镜头表（「秒 场景[@] 文字」用 | 分隔；场景 sunset 蓝橙盒子楼 / metro 红拱桥列车 / towers 红橙黄方楼 / dusk 落日剪影；@ = 立广告牌放素材，文字是广告牌的小标签）', '0 sunset'),
      T('words', '重点词（「秒 文字」用 | 分隔：卡下面的红色大字翻上去换成它，停 hold 秒翻回标题；字前面加 % = 大数字卡、> = 清单卡、" = 金句卡、= = 对比卡）', ''),
      T('title', '卡下面的红色大字（名字 / 标题）', 'CITY STORIES'),
      T('sub', '红字下面一行小字', 'Batch: GD01'),
      Sel('person', '人怎么放', 'look', 'auto', [
        ['auto', '自动（抠了像就站在插画前，没抠装进楼的大窗）'],
        ['front', '站在插画前（要抠像）'],
        ['window', '装在楼的大窗里']
      ]),
      R('grain', '纸颗粒', 'look', 0, 1, 0.01, 0.5),
      // 只管重点词翻上来停多久：没填重点词就用不上
    { ...sec(R('hold', '重点词停多久', 'anim', 0.8, 8, 0.1, 2.6)), when: [{ key: 'words', not: [''] }] },
      B('subs', '字幕拼进插画卡下沿的白胶囊（收时间线上的字幕，字幕层不再单独画）', 'look', true),
      R('subSize', '字幕字号（占短边）', 'look', 0.025, 0.07, 0.001, 0.056),
      ...Array.from({ length: 4 }, (_, i) => I(i ? `img${i + 1}` : 'img', `素材 ${i + 1}（素材位：带 @ 的段按出现顺序用）`)),
      sec(R('transSec', '换场景的用时', 'anim', 0.2, 1.5, 0.01, 0.7))
    ]
  }
]

export const EB3CITY_IDS: ReadonlySet<string> = new Set(EB3CITY_EFFECT_ASSETS.map((d) => d.id))

type Tools = { values: (i: FxItem) => MotionValues; snapshot: (s: string, w: HTMLCanvasElement) => HTMLCanvasElement | null; image: (p: string) => CanvasImageSource | null }

// ── 镜头表 ───────────────────────────────────────────────────────────

type Shot = { t: number; scene: Scene; board: boolean; text: string; media: number }

function parseShots(raw: string, rawAt: string, dur: number): Shot[] {
  const out: Shot[] = []
  for (const part of raw.split('|')) {
    const m = part.trim().match(/^(\d+(?:\.\d+)?)\s+([a-z]+)(@?)\s*(.*)$/i)
    if (!m) continue
    const scene = m[2].toLowerCase() as Scene
    if (!SCENES.includes(scene)) continue
    out.push({ t: parseFloat(m[1]), scene, board: m[3] === '@', text: m[4].trim(), media: -1 })
  }
  out.sort((a, b) => a.t - b.t)
  if (!out.length) out.push({ t: 0, scene: 'sunset', board: false, text: '', media: -1 })
  // 素材归哪一段：素材起点（引擎填的 __materialAt）落在这一段里的那一张；没有起点就按出现顺序
  const at = rawAt.split(',').map((s) => (s.trim() ? parseFloat(s) : Number.NaN))
  const has = at.some((x) => Number.isFinite(x))
  const used = new Set<number>()
  let seq = 0
  out.forEach((s, i) => {
    if (!s.board) return
    const end = i + 1 < out.length ? out[i + 1].t : dur
    if (has) {
      const k = at.findIndex((x, j) => Number.isFinite(x) && !used.has(j) && x >= s.t - 0.3 && x < end - 0.05)
      if (k >= 0) {
        used.add(k)
        s.media = k
      }
    } else s.media = seq++
  })
  return out
}

type Word = { t: number; end: number; text: string }

function parseWords(raw: string, hold: number): Word[] {
  const out: Word[] = []
  for (const part of raw.split('|')) {
    const m = part.trim().match(/^(\d+(?:\.\d+)?)\s+(.+)$/)
    if (m && !/^[%>"=]/.test(m[2].trim())) out.push({ t: parseFloat(m[1]), end: parseFloat(m[1]) + hold, text: m[2].trim() })
  }
  out.sort((a, b) => a.t - b.t)
  out.forEach((w, i) => {
    if (out[i + 1]) w.end = Math.min(w.end, out[i + 1].t)
  })
  return out
}

// ── 小画法 ───────────────────────────────────────────────────────────

let noise: HTMLCanvasElement | null = null
/** 一块平铺的纸颗粒（灰色噪点，叠 overlay） */
function grainTile(): HTMLCanvasElement | null {
  if (noise || typeof document === 'undefined') return noise
  const c = document.createElement('canvas')
  c.width = 192
  c.height = 192
  const g = c.getContext('2d')
  if (!g) return null
  const img = g.createImageData(192, 192)
  const r = rand(25)
  for (let i = 0; i < 192 * 192; i += 1) {
    const v = Math.round(128 + (r() - 0.5) * 120)
    img.data[i * 4] = v
    img.data[i * 4 + 1] = v
    img.data[i * 4 + 2] = v
    img.data[i * 4 + 3] = 255
  }
  g.putImageData(img, 0, 0)
  noise = c
  return c
}

const lin = (ctx: Ctx, x0: number, y0: number, x1: number, y1: number, stops: Array<[number, string]>): CanvasGradient => {
  const g = ctx.createLinearGradient(x0, y0, x1, y1)
  stops.forEach(([u, c]) => g.addColorStop(u, c))
  return g
}

/** 一团云：几个圆叠起来，下面平一点；底下一层深一点的影子 */
function cloud(ctx: Ctx, x: number, y: number, w: number, top: string, shade: string): void {
  const blobs: Array<[number, number, number]> = [
    [-0.36, 0.06, 0.2],
    [-0.14, -0.08, 0.26],
    [0.12, -0.14, 0.3],
    [0.36, 0.02, 0.22],
    [0.02, 0.08, 0.24]
  ]
  const path = (dy: number): void => {
    ctx.beginPath()
    for (const [bx, by, br] of blobs) {
      ctx.moveTo(x + bx * w + br * w, y + by * w + dy)
      ctx.arc(x + bx * w, y + by * w + dy, br * w, 0, Math.PI * 2)
    }
  }
  ctx.fillStyle = shade
  path(w * 0.05)
  ctx.fill()
  ctx.fillStyle = top
  path(0)
  ctx.fill()
}

/** 一只鸟：两道弧，扇翅膀（k 0..1 一个周期） */
function bird(ctx: Ctx, x: number, y: number, s: number, k: number, color: string): void {
  const flap = Math.sin(k * Math.PI * 2) * 0.5
  ctx.save()
  ctx.strokeStyle = color
  ctx.lineWidth = Math.max(1.5, s * 0.16)
  ctx.lineCap = 'round'
  ctx.beginPath()
  ctx.moveTo(x - s, y - s * (0.2 + flap))
  ctx.quadraticCurveTo(x - s * 0.45, y - s * (0.55 + flap * 0.6), x, y)
  ctx.quadraticCurveTo(x + s * 0.45, y - s * (0.55 + flap * 0.6), x + s, y - s * (0.2 + flap))
  ctx.stroke()
  ctx.restore()
}

function birds(ctx: Ctx, r: Box, t: number, S: number, color: string, seed: number, n = 4): void {
  for (let i = 0; i < n; i += 1) {
    const sp = 0.02 + hash(seed + i) * 0.02
    const x = r.x + (((hash(seed + i * 3.1) + t * sp) % 1.2) - 0.1) * r.w
    const y = r.y + r.h * (0.18 + hash(seed + i * 5.7) * 0.2) + Math.sin(t * 1.3 + i) * S * 0.004
    bird(ctx, x, y, S * (0.012 + hash(seed + i * 2.3) * 0.006), (t * 2.4 + hash(i * 9.1)) % 1, color)
  }
}

/** 窗：浅蓝玻璃 + 一道竖框；dark = 背光那一面（深色玻璃） */
function windowAt(ctx: Ctx, x: number, y: number, w: number, h: number, glass: string, frame: string): void {
  ctx.fillStyle = frame
  ctx.fillRect(x - w * 0.08, y - h * 0.05, w * 1.16, h * 1.1)
  ctx.fillStyle = glass
  ctx.fillRect(x, y, w, h)
  ctx.fillStyle = frame
  ctx.fillRect(x + w * 0.47, y, w * 0.06, h)
  ctx.fillStyle = 'rgba(255,255,255,0.35)'
  ctx.fillRect(x + w * 0.08, y + h * 0.06, w * 0.12, h * 0.6)
}

/** 一个盒子（楼的一层）：正面 + 右侧面 + 顶面，带窗 */
function boxStorey(ctx: Ctx, x: number, y: number, w: number, h: number, front: string, side: string, top: string, glass: string, flip: boolean): void {
  const d = w * 0.18
  ctx.fillStyle = top
  ctx.beginPath()
  ctx.moveTo(x, y)
  ctx.lineTo(x + w, y)
  ctx.lineTo(x + w + (flip ? -d : d) * 0.6, y - d * 0.4)
  ctx.lineTo(x + (flip ? -d : d) * 0.6, y - d * 0.4)
  ctx.closePath()
  ctx.fill()
  ctx.fillStyle = front
  ctx.fillRect(x, y, w, h)
  ctx.fillStyle = side
  if (flip) ctx.fillRect(x - d * 0.6, y - d * 0.4, d * 0.6, h + d * 0.4)
  else ctx.fillRect(x + w, y - d * 0.4, d * 0.6, h + d * 0.4)
  ctx.fillStyle = 'rgba(0,0,0,0.28)'
  ctx.fillRect(x, y + h - h * 0.1, w, h * 0.1)
  windowAt(ctx, x + w * 0.16, y + h * 0.18, w * 0.26, h * 0.6, glass, 'rgba(20,24,60,0.6)')
  windowAt(ctx, x + w * 0.58, y + h * 0.18, w * 0.26, h * 0.6, glass, 'rgba(20,24,60,0.6)')
}

// ── 四个场景（都画在卡 r 里，r 已经裁好） ─────────────────────────────

function sceneSunset(ctx: Ctx, r: Box, t: number, S: number): void {
  ctx.fillStyle = lin(ctx, 0, r.y, 0, r.y + r.h, [[0, '#f7a83c'], [1, '#ec6a1d']])
  ctx.fillRect(r.x, r.y, r.w, r.h)
  const drift = (t * 0.008) % 1
  cloud(ctx, r.x + r.w * (0.18 + drift * 0.2), r.y + r.h * 0.12, r.w * 0.42, '#f9bb5c', '#f39b3c')
  cloud(ctx, r.x + r.w * (0.82 - drift * 0.15), r.y + r.h * 0.2, r.w * 0.5, '#f9bb5c', '#f39b3c')
  cloud(ctx, r.x + r.w * 0.3, r.y + r.h * 0.42, r.w * 0.36, '#f7ad4a', '#f1923a')
  birds(ctx, r, t, S, '#3a2410', 11, 5)
  // 电线杆 + 电线
  const px = r.x + r.w * 0.86
  ctx.strokeStyle = '#2a1608'
  ctx.lineWidth = Math.max(1, S * 0.002)
  ctx.beginPath()
  ctx.moveTo(r.x, r.y + r.h * 0.8)
  ctx.quadraticCurveTo(r.x + r.w * 0.45, r.y + r.h * 0.86, px, r.y + r.h * 0.78)
  ctx.moveTo(px, r.y + r.h * 0.78)
  ctx.quadraticCurveTo(r.x + r.w * 0.95, r.y + r.h * 0.82, r.x + r.w, r.y + r.h * 0.84)
  ctx.stroke()
  ctx.fillStyle = '#2a1608'
  ctx.fillRect(px - S * 0.006, r.y + r.h * 0.74, S * 0.012, r.h * 0.3)
  ctx.fillRect(px - S * 0.03, r.y + r.h * 0.765, S * 0.06, S * 0.008)
  // 叠起来的盒子楼（蓝 / 橙交替、左右错开）
  const bw = r.w * 0.34
  const bh = r.h * 0.17
  const cx = r.x + r.w * 0.52
  const tones: Array<[string, string, string]> = [
    ['#2554d6', '#173a9e', '#4a7cf0'],
    ['#e88a2e', '#a8521a', '#f2a654']
  ]
  for (let i = 0; i < 6; i += 1) {
    const y = r.y + r.h * 0.98 - (i + 1) * bh * 0.96
    const off = (i % 2 ? -1 : 1) * bw * 0.22
    const [f, s, tp] = tones[i % 2]
    boxStorey(ctx, cx - bw / 2 + off, y, bw, bh, f, s, tp, i % 2 ? '#bfe6f6' : '#a5d8f0', i % 2 === 0)
  }
  // 顶上一块屋顶板
  ctx.fillStyle = '#5a2e10'
  ctx.fillRect(cx - bw * 0.62, r.y + r.h * 0.98 - 6 * bh * 0.96 - S * 0.012, bw * 1.2, S * 0.014)
}

function sceneMetro(ctx: Ctx, r: Box, t: number, S: number): void {
  ctx.fillStyle = '#10297a'
  ctx.fillRect(r.x, r.y, r.w, r.h)
  // 塔
  const tx = r.x + r.w * 0.78
  ctx.fillStyle = '#3ec7e8'
  ctx.fillRect(tx - S * 0.006, r.y + r.h * 0.03, S * 0.012, r.h * 0.14)
  ctx.fillStyle = '#1f4fbf'
  ctx.fillRect(tx - S * 0.018, r.y + r.h * 0.16, S * 0.036, r.h * 0.6)
  ctx.fillStyle = '#18337f'
  ctx.fillRect(tx - S * 0.07, r.y + r.h * 0.26, S * 0.14, r.h * 0.07)
  ctx.fillStyle = '#f3e6c6'
  for (let i = 0; i < 4; i += 1) ctx.fillRect(tx - S * 0.06 + i * S * 0.031, r.y + r.h * 0.272, S * 0.024, r.h * 0.035)
  // 桥：从左上斜到右下，下面一排拱
  const y0 = r.y + r.h * 0.34
  const y1 = r.y + r.h * 0.62
  const deck = r.h * 0.05
  const yAt = (x: number): number => y0 + ((x - r.x) / r.w) * (y1 - y0)
  ctx.fillStyle = '#e8241b'
  ctx.beginPath()
  ctx.moveTo(r.x, yAt(r.x) + deck)
  ctx.lineTo(r.x + r.w, yAt(r.x + r.w) + deck)
  ctx.lineTo(r.x + r.w, r.y + r.h)
  ctx.lineTo(r.x, r.y + r.h)
  ctx.closePath()
  ctx.fill()
  // 拱洞（里面是夜空 + 下半是蓝）
  for (let i = 0; i < 4; i += 1) {
    const ax = r.x + r.w * (0.06 + i * 0.3)
    const aw = r.w * 0.22
    const top = yAt(ax + aw / 2) + deck + r.h * 0.12
    ctx.fillStyle = '#10297a'
    ctx.beginPath()
    ctx.moveTo(ax, r.y + r.h)
    ctx.lineTo(ax, top + aw / 2)
    ctx.arc(ax + aw / 2, top + aw / 2, aw / 2, Math.PI, 0)
    ctx.lineTo(ax + aw, r.y + r.h)
    ctx.closePath()
    ctx.fill()
    ctx.fillStyle = '#1e5fbf'
    ctx.fillRect(ax, top + aw * 0.9, aw * 0.55, r.y + r.h - top)
    ctx.fillStyle = '#a8170f'
    ctx.fillRect(ax + aw, top - r.h * 0.04, r.w * 0.025, r.y + r.h - top)
  }
  // 桥面（橙色）
  ctx.fillStyle = '#f26a1b'
  ctx.beginPath()
  ctx.moveTo(r.x, yAt(r.x))
  ctx.lineTo(r.x + r.w, yAt(r.x + r.w))
  ctx.lineTo(r.x + r.w, yAt(r.x + r.w) + deck)
  ctx.lineTo(r.x, yAt(r.x) + deck)
  ctx.closePath()
  ctx.fill()
  // 列车：沿桥面从左往右开过去（9 秒一趟）
  const k = (t / 9) % 1
  const len = r.w * 0.9
  const head = r.x - len * 0.2 + k * (r.w + len * 1.2)
  const th = r.h * 0.07
  ctx.save()
  ctx.beginPath()
  ctx.rect(r.x, r.y, r.w, r.h)
  ctx.clip()
  const ang = Math.atan2(y1 - y0, r.w)
  ctx.translate(head, yAt(head) - th * 0.95)
  ctx.rotate(ang)
  ctx.fillStyle = '#ff5a1f'
  ctx.beginPath()
  ctx.roundRect(-len, 0, len, th, [th * 0.2, th * 0.9, th * 0.2, th * 0.2])
  ctx.fill()
  ctx.fillStyle = '#3ad6f0'
  ctx.fillRect(-len, th * 0.72, len, th * 0.1)
  ctx.fillStyle = '#f6e7c8'
  for (let x = -len + th * 0.4; x < -th * 0.8; x += th * 0.42) ctx.fillRect(x, th * 0.2, th * 0.26, th * 0.38)
  ctx.fillStyle = '#10297a'
  ctx.beginPath()
  ctx.roundRect(-th * 0.75, th * 0.12, th * 0.55, th * 0.4, th * 0.2)
  ctx.fill()
  ctx.restore()
}

function sceneTowers(ctx: Ctx, r: Box, _t: number, S: number): void {
  ctx.fillStyle = '#2ec6e6'
  ctx.fillRect(r.x, r.y, r.w, r.h)
  const glass = '#3fd0ee'
  const win = (x: number, y: number, w: number, h: number): void => {
    ctx.fillStyle = '#4a2a1a'
    ctx.fillRect(x - w * 0.1, y - h * 0.1, w * 1.2, h * 1.25)
    ctx.fillStyle = glass
    ctx.fillRect(x, y, w, h)
    ctx.fillStyle = '#4a2a1a'
    ctx.fillRect(x + w * 0.46, y, w * 0.08, h)
    ctx.fillRect(x, y + h * 0.46, w, h * 0.08)
  }
  // 红橙方楼（左边暗面 + 右边亮面）
  const ax = r.x + r.w * 0.14
  const aw = r.w * 0.44
  const atop = r.y + r.h * 0.3
  ctx.fillStyle = '#c8321b'
  ctx.fillRect(ax, atop, aw * 0.45, r.h)
  ctx.fillStyle = '#f0661d'
  ctx.fillRect(ax + aw * 0.45, atop, aw * 0.55, r.h)
  ctx.fillStyle = '#2a1a12'
  ctx.fillRect(ax - aw * 0.06, atop - r.h * 0.025, aw * 1.12, r.h * 0.028)
  for (let i = 0; i < 6; i += 1) ctx.fillRect(ax + aw * (0.1 + i * 0.15), atop + r.h * 0.03, aw * 0.03, r.h * 0.02)
  for (let i = 0; i < 4; i += 1) {
    win(ax + aw * 0.1, atop + r.h * (0.12 + i * 0.14), aw * 0.16, r.h * 0.06)
    win(ax + aw * 0.6, atop + r.h * (0.1 + i * 0.14), aw * 0.16, r.h * 0.06)
  }
  // 黄楼（右边，矮一点）
  const bx = r.x + r.w * 0.55
  const bw = r.w * 0.3
  const btop = r.y + r.h * 0.44
  ctx.fillStyle = '#c49a10'
  ctx.fillRect(bx - bw * 0.1, btop, bw * 0.1, r.h)
  ctx.fillStyle = '#f2c21b'
  ctx.fillRect(bx, btop, bw, r.h)
  ctx.fillStyle = '#2a1a12'
  ctx.fillRect(bx - bw * 0.12, btop - r.h * 0.025, bw * 1.3, r.h * 0.028)
  for (let i = 0; i < 4; i += 1) win(bx + bw * 0.38, btop + r.h * (0.08 + i * 0.13), bw * 0.22, r.h * 0.06)
  // 前面一栋米色矮楼 + 栏杆
  const cy = r.y + r.h * 0.66
  ctx.fillStyle = '#e9dcae'
  ctx.fillRect(r.x, cy, r.w * 0.44, r.h)
  ctx.fillStyle = '#4a2a1a'
  ctx.fillRect(r.x, cy - r.h * 0.012, r.w * 0.46, r.h * 0.014)
  ctx.fillStyle = '#f6efd2'
  ctx.fillRect(r.x, cy + r.h * 0.06, r.w * 0.42, r.h * 0.012)
  for (let i = 0; i < 14; i += 1) {
    ctx.fillStyle = i % 2 ? '#e9dcae' : '#2a1a12'
    ctx.fillRect(r.x + r.w * (0.01 + i * 0.029), cy + r.h * 0.075, r.w * 0.018, r.h * 0.07)
  }
  ctx.fillStyle = '#f6efd2'
  ctx.fillRect(r.x + r.w * 0.44, cy - r.h * 0.12, r.w * 0.06, r.h)
  void S
}

function sceneDusk(ctx: Ctx, r: Box, t: number, S: number): void {
  ctx.fillStyle = lin(ctx, 0, r.y, 0, r.y + r.h * 0.7, [[0, '#f39220'], [1, '#f7b938']])
  ctx.fillRect(r.x, r.y, r.w, r.h)
  // 太阳（黄 → 红的斜渐变）
  const sx = r.x + r.w * 0.24
  const sy = r.y + r.h * 0.12
  const sr = r.w * 0.13
  ctx.fillStyle = lin(ctx, sx - sr, sy, sx + sr, sy, [[0, '#ffd23a'], [1, '#e8241b']])
  ctx.beginPath()
  ctx.arc(sx, sy, sr, 0, Math.PI * 2)
  ctx.fill()
  birds(ctx, { x: r.x, y: r.y - r.h * 0.04, w: r.w * 0.5, h: r.h * 0.5 }, t, S, '#2a1608', 31, 3)
  // 城市剪影（两层，淡一点）
  const sil = (base: number, color: string, seed: number, hk: number): void => {
    ctx.fillStyle = color
    const rr = rand(seed)
    let x = r.x
    while (x < r.x + r.w) {
      const w = r.w * (0.05 + rr() * 0.07)
      const h = r.h * (0.12 + rr() * 0.22) * hk
      ctx.fillRect(x, base - h, w, h + 2)
      if (rr() > 0.6) ctx.fillRect(x + w * 0.4, base - h - r.h * 0.04, w * 0.14, r.h * 0.04)
      x += w + r.w * 0.004
    }
  }
  const base = r.y + r.h * 0.66
  sil(base, '#f8b44a', 7, 1.4)
  sil(base, '#f5a637', 9, 1)
  ctx.fillStyle = '#ffe9a8'
  ctx.fillRect(r.x, base, r.w, Math.max(2, r.h * 0.006))
  // 栏杆 / 墙（下面一整块灰蓝）
  ctx.fillStyle = '#4b5268'
  ctx.fillRect(r.x, base + r.h * 0.006, r.w, r.h * 0.03)
  ctx.fillStyle = '#3d4457'
  ctx.fillRect(r.x, base + r.h * 0.036, r.w, r.h)
  // 一瓶小黄花（左下）
  const vx = r.x + r.w * 0.2
  const vy = r.y + r.h * 0.88
  ctx.fillStyle = '#c8561d'
  ctx.beginPath()
  ctx.ellipse(vx, vy, r.w * 0.045, r.h * 0.07, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.strokeStyle = '#3e7d34'
  ctx.lineWidth = Math.max(2, S * 0.004)
  const petals = [
    [-0.06, -0.2],
    [0.0, -0.26],
    [0.06, -0.2],
    [-0.02, -0.14]
  ]
  for (const [dx, dy] of petals) {
    const fx = vx + dx * r.w
    const fy = vy + dy * r.h
    ctx.beginPath()
    ctx.moveTo(vx, vy - r.h * 0.05)
    ctx.quadraticCurveTo(vx + dx * r.w * 0.5, vy + dy * r.h * 0.5, fx, fy)
    ctx.stroke()
    const sway = Math.sin(t * 1.2 + dx * 30) * 0.08
    ctx.fillStyle = '#ffd21f'
    for (let p = 0; p < 6; p += 1) {
      const a = (p / 6) * Math.PI * 2 + sway
      ctx.beginPath()
      ctx.ellipse(fx + Math.cos(a) * r.w * 0.018, fy + Math.sin(a) * r.w * 0.018, r.w * 0.016, r.w * 0.009, a, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.fillStyle = '#5a2a10'
    ctx.beginPath()
    ctx.arc(fx, fy, r.w * 0.009, 0, Math.PI * 2)
    ctx.fill()
  }
}

const DRAW: Record<Scene, (ctx: Ctx, r: Box, t: number, S: number) => void> = { sunset: sceneSunset, metro: sceneMetro, towers: sceneTowers, dusk: sceneDusk }

// ── 版面 ────────────────────────────────────────────────────────────

type Layout = { card: Box; titleY: number; titleH: number; subY: number }

function layoutOf(W: number, H: number, S: number, land: boolean, hasSub: boolean): Layout {
  if (land) {
    const card = { x: W * 0.04, y: H * 0.05, w: W * 0.58, h: H * 0.9 }
    return { card, titleY: H * 0.34, titleH: H * 0.2, subY: H * 0.6 }
  }
  const pad = W * 0.045
  const card = { x: pad, y: pad, w: W - pad * 2, h: H * (hasSub ? 0.76 : 0.79) }
  return { card, titleY: card.y + card.h + S * 0.02, titleH: H * 0.1, subY: card.y + card.h + S * 0.02 + H * 0.1 + S * 0.005 }
}

/**
 * 抠了像的人站在插画前：平常按人脸 cover 进整张卡；make 0..1 = 后面立了广告牌 / 弹了信息卡，
 * 人缩小到 0.68、往下沉（脸落在卡 0.7 高处），把卡的上半让给后面的东西，下沿始终贴着卡底。
 */
function frontPerson(ctx: Ctx, snap: HTMLCanvasElement, W: number, H: number, box: Box, face: Box, card: Box, make: number): void {
  const e = easeInOut(clamp01(make))
  if (e <= 0.001) {
    mainCover(ctx, snap, W, H, box, face, card, 0.4)
    return
  }
  const fcx = face.x + face.w / 2
  const fcy = face.y + face.h / 2
  // 平常的位置（和 mainCover 一样的算法）
  const s0 = Math.max(card.w / box.w, card.h / box.h)
  const dx0 = clamp(card.x + card.w / 2 - fcx * s0, card.x + card.w - (box.x + box.w) * s0, card.x - box.x * s0)
  const dy0 = clamp(card.y + card.h * 0.4 - fcy * s0, card.y + card.h - (box.y + box.h) * s0, card.y - box.y * s0)
  // 让位以后：缩小、脸沉到 0.7，下沿不离开卡底
  const s1 = s0 * 0.68
  const dx1 = card.x + card.w / 2 - fcx * s1
  const dy1 = Math.max(card.y + card.h * 0.7 - fcy * s1, card.y + card.h - (box.y + box.h) * s1)
  const s = s0 + (s1 - s0) * e
  ctx.drawImage(snap, dx0 + (dx1 - dx0) * e, dy0 + (dy1 - dy0) * e, W * s, H * s)
}

/** 人没抠：装进楼正面的粗框大窗；make = 讲到素材 / 弹信息卡时窗挪到左下角变小 */
function personBox(card: Box, board: number): Box {
  const big: Box = { x: card.x + card.w * 0.16, y: card.y + card.h * 0.2, w: card.w * 0.68, h: card.h * 0.5 }
  const small: Box = { x: card.x + card.w * 0.06, y: card.y + card.h * 0.52, w: card.w * 0.44, h: card.h * 0.34 }
  const e = easeInOut(board)
  return { x: big.x + (small.x - big.x) * e, y: big.y + (small.y - big.y) * e, w: big.w + (small.w - big.w) * e, h: big.h + (small.h - big.h) * e }
}

function framedWindow(ctx: Ctx, snap: HTMLCanvasElement, W: number, H: number, box: Box, face: Box, b: Box, S: number): void {
  const fw = S * 0.014
  ctx.save()
  ctx.shadowColor = 'rgba(30,20,10,0.35)'
  ctx.shadowBlur = S * 0.02
  ctx.shadowOffsetY = S * 0.008
  ctx.fillStyle = '#1b1b2a'
  ctx.fillRect(b.x - fw, b.y - fw, b.w + fw * 2, b.h + fw * 2)
  ctx.restore()
  ctx.save()
  ctx.beginPath()
  ctx.rect(b.x, b.y, b.w, b.h)
  ctx.clip()
  mainCover(ctx, snap, W, H, box, face, b, 0.42)
  // 玻璃上一道斜反光
  ctx.fillStyle = 'rgba(255,255,255,0.08)'
  ctx.beginPath()
  ctx.moveTo(b.x + b.w * 0.62, b.y)
  ctx.lineTo(b.x + b.w * 0.78, b.y)
  ctx.lineTo(b.x + b.w * 0.42, b.y + b.h)
  ctx.lineTo(b.x + b.w * 0.26, b.y + b.h)
  ctx.closePath()
  ctx.fill()
  ctx.restore()
  // 窗台
  ctx.fillStyle = '#f3e6c6'
  ctx.fillRect(b.x - fw * 2, b.y + b.h + fw, b.w + fw * 4, fw * 1.4)
}

/** 广告牌：两根柱子 + 白边牌面，素材 cover 进去，角上一块小标签；k 0..1 立起来（从下往上长） */
function billboard(ctx: Ctx, p: Pict | null, card: Box, k: number, label: string, S: number): void {
  if (k <= 0 || !p) return
  const b: Box = { x: card.x + card.w * 0.36, y: card.y + card.h * 0.07, w: card.w * 0.58, h: card.h * 0.4 }
  const rise = clamp(easeBack(k, 1.5), 0, 1.06)
  ctx.save()
  ctx.translate(0, (1 - rise) * card.h * 0.5)
  ctx.fillStyle = '#2a2a3a'
  ctx.fillRect(b.x + b.w * 0.2, b.y + b.h, S * 0.012, card.h)
  ctx.fillRect(b.x + b.w * 0.78, b.y + b.h, S * 0.012, card.h)
  ctx.save()
  ctx.shadowColor = 'rgba(0,0,0,0.3)'
  ctx.shadowBlur = S * 0.02
  ctx.shadowOffsetY = S * 0.008
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(b.x - S * 0.01, b.y - S * 0.01, b.w + S * 0.02, b.h + S * 0.02)
  ctx.restore()
  ctx.save()
  ctx.beginPath()
  ctx.rect(b.x, b.y, b.w, b.h)
  ctx.clip()
  const s = Math.max(b.w / p.iw, b.h / p.ih)
  ctx.drawImage(p.img, b.x + (b.w - p.iw * s) / 2, b.y + (b.h - p.ih * s) / 2, p.iw * s, p.ih * s)
  ctx.restore()
  if (label) {
    const fs = S * 0.026
    setFont(ctx, fs, { family: 'anton', weight: 400 })
    const tw = ctx.measureText(label).width + fs * 1.2
    ctx.fillStyle = '#e8241b'
    ctx.fillRect(b.x, b.y + b.h - fs * 1.6, tw, fs * 1.6)
    ctx.fillStyle = '#ffffff'
    ctx.textAlign = 'left'
    ctx.textBaseline = 'middle'
    ctx.fillText(label, b.x + fs * 0.6, b.y + b.h - fs * 0.78)
  }
  ctx.restore()
}

/** 卡下面的红色大字：flip 0..1 = 旧字往上翻走、新字从下翻上来 */
function bigTitle(ctx: Ctx, text: string, cx: number, y: number, h: number, maxW: number, flipFrom: string, flip: number): void {
  const draw = (s: string, dy: number, sy: number, a: number): void => {
    if (!s || a <= 0.01 || sy <= 0.01) return
    let size = h * 0.92
    setFont(ctx, size, { family: 'anton', weight: 400 })
    const w = ctx.measureText(s).width
    if (w > maxW) size *= maxW / w
    setFont(ctx, size, { family: 'anton', weight: 400 })
    ctx.save()
    ctx.globalAlpha *= a
    ctx.translate(cx, y + h / 2 + dy)
    ctx.scale(1, sy)
    ctx.fillStyle = '#ee1c1c'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(s, 0, 0)
    ctx.restore()
  }
  ctx.save()
  ctx.beginPath()
  ctx.rect(cx - maxW, y - h * 0.05, maxW * 2, h * 1.1)
  ctx.clip()
  if (flip < 1) draw(flipFrom, -easeInOut(flip) * h * 0.6, 1 - easeInOut(flip) * 0.7, 1 - flip)
  draw(text, (1 - easeBack(flip, 1.4)) * h * 0.6, 0.3 + 0.7 * clamp01(flip * 1.4), clamp01(flip * 2))
  ctx.restore()
}

// ── fx-eb3-city ─────────────────────────────────────────────────────

function paintCity(work: HTMLCanvasElement, ctx: Ctx, box: Box, item: FxItem, v: MotionValues, tools: Tools): void {
  const { W, H, S, land } = frameOf(work)
  const t = timeOf(item)
  const dur = Math.max(0.5, item.duration ?? 10)
  const snap = tools.snapshot('eb3-city', work)
  if (!snap) return
  const face = faceRect(item, box, null)
  const trans = clamp(wnum(v, 'transSec', 0.7), 0.1, 2)
  const hold = clamp(wnum(v, 'hold', 2.6), 0.5, 10)
  const shots = parseShots(wstr(v, 'shots', ''), wstr(v, '__materialAt', ''), dur)
  const words = parseWords(wstr(v, 'words', ''), hold)
  const title = wstr(v, 'title', '').trim()
  const sub = wstr(v, 'sub', '').trim()
  const mode = wstr(v, 'person', 'auto')
  const front = mode === 'front' || (mode === 'auto' && isMatted(work, ctx, box, item))
  let c = 0
  for (let i = 1; i < shots.length; i += 1) if (t >= shots[i].t) c = i
  const cur = shots[c]
  const prev = c > 0 ? shots[c - 1] : null
  const since = t - cur.t
  const k = prev ? clamp01(since / trans) : 1
  const L = layoutOf(W, H, S, land, Boolean(sub))
  const card = L.card
  const rad = S * 0.035
  const pick = (i: number): Pict | null => (i >= 0 ? pictOf(tools.image(wstr(v, i ? `img${i + 1}` : 'img', '')) ?? null) : null)

  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalAlpha = 1
  ctx.clearRect(0, 0, W, H)
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, W, H)
  // ① 插画卡（圆角裁好）：上一场景 + 新场景像幕布一样从下往上升起来
  ctx.save()
  ctx.beginPath()
  ctx.roundRect(card.x, card.y, card.w, card.h, rad)
  ctx.clip()
  const sceneChanged = prev && prev.scene !== cur.scene
  if (sceneChanged && k < 1) {
    DRAW[prev.scene](ctx, card, t, S)
    const e = easeInOut(k)
    const top = card.y + card.h * (1 - e)
    ctx.save()
    ctx.beginPath()
    // 幕布上沿带一点弧（像卷起来的纸）
    ctx.moveTo(card.x, card.y + card.h)
    ctx.lineTo(card.x, top + card.h * 0.04 * (1 - e))
    ctx.quadraticCurveTo(card.x + card.w / 2, top - card.h * 0.05 * (1 - e), card.x + card.w, top + card.h * 0.04 * (1 - e))
    ctx.lineTo(card.x + card.w, card.y + card.h)
    ctx.closePath()
    ctx.clip()
    DRAW[cur.scene](ctx, card, t, S)
    ctx.restore()
  } else DRAW[cur.scene](ctx, card, t, S)
  // ② 广告牌（这一段带 @）
  const boardK = cur.board ? clamp01((since - (prev ? trans * 0.6 : 0.1)) / 0.5) : 0
  const prevBoard = prev?.board && !cur.board ? 1 - clamp01(since / 0.4) : 0
  if (prev?.board && !cur.board && prevBoard > 0) billboard(ctx, pick(prev.media), card, prevBoard, '', S)
  billboard(ctx, pick(cur.media), card, boardK, cur.text, S)
  // ③ 人：后面立了广告牌 / 弹了信息卡（withCards 给的 __cardK）就缩小下沉，把卡的上半让出来
  const boardFor = cur.board ? clamp01(since / trans) : prev?.board ? 1 - clamp01(since / trans) : 0
  const make = Math.max(boardFor, clamp01(wnum(v, '__cardK', 0)))
  if (front) {
    ctx.save()
    frontPerson(ctx, snap, W, H, box, face, card, make)
    ctx.restore()
  } else framedWindow(ctx, snap, W, H, box, face, personBox(card, make), S)
  // ④ 纸颗粒
  const tile = grainTile()
  const grain = clamp01(wnum(v, 'grain', 0.5))
  if (tile && grain > 0.01) {
    const pat = ctx.createPattern(tile, 'repeat')
    if (pat) {
      ctx.globalCompositeOperation = 'overlay'
      ctx.globalAlpha = 0.25 * grain
      ctx.fillStyle = pat
      ctx.fillRect(card.x, card.y, card.w, card.h)
      ctx.globalCompositeOperation = 'source-over'
      ctx.globalAlpha = 1
    }
  }
  // ⑤ 字幕：卡下沿一块白胶囊
  const subSize = clamp(wnum(v, 'subSize', 0.056), 0.02, 0.08) * S
  const subZone: Box = { x: card.x + card.w * 0.04, y: card.y + card.h - subSize * 3.4 - S * 0.03, w: card.w * 0.92, h: subSize * 3.4 }
  const fxDone = trySubFx(ctx, v, subZone, { fg: '#1b1b2a', hl: '#ee1c1c', pill: '#ffffff', size: subSize })
  const subText = !fxDone && boolParam(v, 'subs', true) ? wstr(v, '__sub', '').trim().replace(/\*\*/g, '') : ''
  if (subText) {
    const st = Math.max(0, wnum(v, '__subT', 0))
    const sd = Math.max(0.2, wnum(v, '__subD', 2))
    let size = subSize
    setFont(ctx, size, { family: 'douyin', weight: 900 })
    let tw = ctx.measureText(subText).width
    if (tw > card.w * 0.84) {
      size *= (card.w * 0.84) / tw
      setFont(ctx, size, { family: 'douyin', weight: 900 })
      tw = ctx.measureText(subText).width
    }
    const bw = tw + size * 1.6
    const bh = size * 1.8
    const bx = card.x + (card.w - bw) / 2
    const by = card.y + card.h - bh - S * 0.035
    const ki = clamp01(st / 0.2)
    const ko = clamp01((st - (sd - 0.12)) / 0.12)
    ctx.save()
    ctx.globalAlpha = ki * (1 - ko)
    ctx.translate(0, (1 - easeBack(ki, 1.6)) * size * 0.6)
    ctx.shadowColor = 'rgba(0,0,0,0.2)'
    ctx.shadowBlur = S * 0.015
    ctx.shadowOffsetY = S * 0.005
    ctx.fillStyle = '#ffffff'
    ctx.beginPath()
    ctx.roundRect(bx, by, bw, bh, bh / 2)
    ctx.fill()
    ctx.shadowColor = 'transparent'
    ctx.fillStyle = '#1b1b2a'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(subText, card.x + card.w / 2, by + bh / 2 + size * 0.04)
    ctx.restore()
  }
  ctx.restore()
  // ⑥ 卡下面：红色大字（重点词翻上来换掉标题）+ 一行小字
  const wi = words.findIndex((w) => t >= w.t && t < w.end)
  const wNow = wi >= 0 ? words[wi] : null
  let text = title
  let from = ''
  let flip = 1
  if (wNow) {
    text = wNow.text.replace(/\//g, ' ')
    from = wi > 0 && words[wi - 1].end >= wNow.t - 0.05 ? words[wi - 1].text : title
    flip = clamp01((t - wNow.t) / 0.35)
  } else {
    const last = [...words].reverse().find((w) => w.end <= t)
    if (last && t - last.end < 0.35) {
      from = last.text
      flip = clamp01((t - last.end) / 0.35)
    }
  }
  const tx = land ? card.x + card.w + (W - card.x - card.w) / 2 : W / 2
  const maxW = land ? (W - card.x - card.w) * 0.86 : W * 0.9
  bigTitle(ctx, text, tx, L.titleY, L.titleH, maxW, from.replace(/\//g, ' '), flip)
  if (sub) {
    setFont(ctx, S * 0.034, { family: 'sans', weight: 500 })
    ctx.fillStyle = '#222222'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'top'
    ctx.fillText(sub, tx, L.subY, maxW)
  }
  ctx.restore()
}

export const EB3CITY_PAINTERS: Record<string, Eb3Painter> = {
  // 信息卡放在插画卡的上半（人这时缩小沉到下面），不压卡下沿的字幕胶囊
  'fx-eb3-city': withCards(paintCity, {
    paper: '#ffffff',
    fg: '#1b1b2a',
    accent: '#ee1c1c',
    radius: 0.03,
    zone: (W, H, S, _face, land, aspect) => {
      const card = layoutOf(W, H, S, land, true).card
      const w = card.w * (land ? 0.8 : 0.86)
      const h = Math.min(card.h * 0.42, w * aspect)
      return { x: card.x + (card.w - w) / 2, y: card.y + card.h * 0.05, w, h }
    }
  }, 'words')
}

/** 效果面板缩略图：橙色天空 + 蓝橙盒子楼 + 红色大字 */
export function paintEb3CityThumb(ctx: Ctx, id: string, width: number, height: number): boolean {
  if (!EB3CITY_IDS.has(id)) return false
  const W = width
  const H = height
  const S = Math.min(W, H)
  ctx.save()
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, W, H)
  const card = { x: W * 0.06, y: H * 0.05, w: W * 0.88, h: H * 0.7 }
  ctx.save()
  ctx.beginPath()
  ctx.roundRect(card.x, card.y, card.w, card.h, S * 0.05)
  ctx.clip()
  sceneSunset(ctx, card, 0, S)
  ctx.restore()
  setFont(ctx, H * 0.14, { family: 'anton', weight: 400 })
  ctx.fillStyle = '#ee1c1c'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText('CITY', W / 2, H * 0.86)
  ctx.restore()
  return true
}
