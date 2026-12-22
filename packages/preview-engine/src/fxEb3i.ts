/**
 * 视频效果「多层版式」第九批：第十二种剪辑风格「热像拼接」（fx-eb3-thermo）。
 *
 * 照一张视觉设计毕业展海报提炼：浅灰哑光纸上，几块大小不一的矩形照片错开着拼在一起（一张照片被切成几条、每条左右错开一点），
 * 有的条是热成像的伪彩色（深紫 → 蓝 → 青绿 → 黄 → 橙红），上面压着取景框、十字准星和温度读数；
 * 右边一条竖着的巨大字，左边一条温度色标尺，下面几块小字信息。
 *
 * 一个效果条盖住整段口播，所有东西都是拼在纸上的一块块矩形，每块有自己的位置和面积，谁也不压谁：
 * - 主画面：切成三条、左右错开（脸那条不错开），按人脸取景；**没有入场出场，只会平移**：版式变了它滑到新位置、变成新尺寸，平常慢慢地左右漂
 * - 热成像：主画面不含脸的那几条、素材的入场是热成像伪彩色（素材先「热」后「冷」：显影回原色）
 * - 素材（素材位 img…img4，B-roll / 截图 / MG 渲染视频）：**放大入场、缩小出场**，入场带一下故障
 * - 字幕：引擎把时间线上的字幕收进来（engine.ts cutSubtitles），拼在自己那块标签纸里，字幕层不再单独画
 * - 竖排大字、温度色标尺、取景框 + 温度读数、下面的信息块：各占一块
 * - 故障：主画面隔一阵抽一下（切片错位 + 色条），换版式时每块都抽一下
 * 纸：coated 铜版纸（冷灰带一点光泽）/ matte 哑光纸（暖灰细颗粒）/ oil 油纸（琥珀色半透明、纤维和蜡斑）
 *
 * 版式（shots「秒 版式 文字」| 分隔）：solo 主画面大块 + 竖排大字 / media 主画面滑到上面 + 一块素材 / pair 主画面 + 两块素材 /
 * word 主画面 + 一条竖着的热像大字 / list 主画面 + 一块清单 / temp 主画面 + 一块巨大温度读数（数字 / 数据）；
 * 第二批：full 主画面放到最大（角上一块黑标签）/ zoom 主画面 + 一块从脸上取的局部放大（先热后冷）/ chart 主画面 + 一块热像色柱状读数 /
 * quote 主画面 + 一块深色金句（热像色大引号、字一个个打出来）/ chapter 左边深色块巨大热像编号 + 章节名、右边竖长主画面 /
 * duo 主画面和一块素材并排错开（各带标签）/ end 主画面 + 一块白标签纸「下期见」+ 一排按钮
 * 眉头注释不 import 引擎（技能索引自检会把引擎换成桩），元件表照本文件写，改元件时一起改。
 */

import { boolParam, numParam as wnum, strParam as wstr, type MotionValues } from './motionParams'
import { easeBack, easeInOut, type Eb3EffectDef, type Eb3Painter } from './fxEb3'
import { rand } from './fxEb3c'
import { trySubFx } from './fxEb3Subs'
import { B, I, R, Sel, T, clamp, clamp01, faceRect, frameOf, hash, pictOf, sec, setFont, timeOf, type Box, type Ctx, type FxItem, type Pict } from './fxWgKit'

export const EB3I_EFFECT_ASSETS: Eb3EffectDef[] = [
  {
    id: 'fx-eb3-thermo',
    name: '热像拼接（整片：主画面切条错开只平移、素材放大入场缩小出场、热成像伪彩色 + 故障，字幕也拼在自己那块纸里）',
    category: 'eb3',
    durationFrames: 300,
    params: [
      T('shots', '镜头表（「秒 版式 文字」用 | 分隔；版式 solo / media / pair / word / list / temp / full / zoom / chart / quote / chapter / duo / end；list / chart 里 / 分条（chart 每条「标签 数值」），temp 写数字 / 说明，zoom 写标签 / 小字，chapter 写编号 / 章节名，duo 写人 / 素材的标签，end 写大字 / 按钮（空格分开））', '0 solo'),
      Sel('paper', '纸', 'look', 'matte', [
        ['matte', '哑光纸（暖灰细颗粒）'],
        ['coated', '铜版纸（冷灰带光泽）'],
        ['oil', '油纸（琥珀色、纤维和蜡斑）']
      ]),
      Sel('palette', '热像配色', 'look', 'rainbow', [
        ['rainbow', '彩虹（紫 → 蓝 → 青绿 → 黄 → 红）'],
        ['iron', '铁红（黑紫 → 红 → 橙 → 黄白）']
      ]),
      Sel('thermal', '主画面热像', 'look', 'side', [
        ['side', '不含脸的那几条是热像'],
        ['off', '不要'],
        ['all', '整块热像']
      ]),
      B('mediaHeat', '素材入场先是热像、再显影回原色', 'look', true),
      R('glitch', '故障多少', 'look', 0, 1, 0.01, 0.5),
      R('pan', '主画面左右漂的幅度', 'anim', 0, 1, 0.01, 0.5),
      T('title', '竖排大字（solo 版式右边那条）', 'IGNITE'),
      T('info', '左下角信息（| 分行）', ''),
      T('note', '右下角信息（| 分行）', ''),
      T('tag', '最下面一行（全大写最像海报）', ''),
      B('hud', '主画面上的取景框 + 温度读数', 'look', true),
      B('scale', '左边的温度色标尺', 'look', true),
      B('subs', '字幕拼进标签纸（收时间线上的字幕，字幕层不再单独画）', 'look', true),
      R('subSize', '字幕字号（占短边）', 'look', 0.025, 0.07, 0.001, 0.042),
      ...Array.from({ length: 4 }, (_, i) => I(i ? `img${i + 1}` : 'img', `素材 ${i + 1}（素材位：media / pair / duo 版式按出现顺序用）`)),
      sec(R('transSec', '换版式时主画面平移用时', 'anim', 0.2, 1.5, 0.01, 0.6)),
      sec(R('inSec', '素材放大入场用时', 'anim', 0.1, 1.5, 0.01, 0.45))
    ]
  }
]

export const EB3I_IDS: ReadonlySet<string> = new Set(EB3I_EFFECT_ASSETS.map((item) => item.id))

type Tools = { values: (i: FxItem) => MotionValues; snapshot: (s: string, w: HTMLCanvasElement) => HTMLCanvasElement | null; image: (p: string) => CanvasImageSource | null }

// ── 离屏画布 ────────────────────────────────────────────────────────

const pool = new Map<string, HTMLCanvasElement>()
function layer(name: string, W: number, H: number): { c: HTMLCanvasElement; g: Ctx } | null {
  if (typeof document === 'undefined') return null
  let c = pool.get(name)
  if (!c) {
    c = document.createElement('canvas')
    pool.set(name, c)
  }
  const w = Math.max(1, Math.round(W))
  const h = Math.max(1, Math.round(H))
  if (c.width !== w || c.height !== h) {
    c.width = w
    c.height = h
  }
  const g = c.getContext('2d', { willReadFrequently: name.startsWith('heat') }) as Ctx | null
  if (!g) return null
  g.setTransform(1, 0, 0, 1, 0, 0)
  g.globalCompositeOperation = 'source-over'
  g.globalAlpha = 1
  g.filter = 'none'
  g.clearRect(0, 0, w, h)
  return { c, g }
}

// ── 纸 ──────────────────────────────────────────────────────────────

const paperCache = new Map<string, HTMLCanvasElement>()
function paperOf(kind: string, W: number, H: number): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null
  const key = `${kind}|${W}x${H}`
  const hit = paperCache.get(key)
  if (hit) return hit
  if (paperCache.size > 4) paperCache.clear()
  const c = document.createElement('canvas')
  c.width = W
  c.height = H
  const g = c.getContext('2d')
  if (!g) return null
  const S = Math.min(W, H)
  const base = kind === 'oil' ? [232, 214, 176] : kind === 'coated' ? [233, 234, 235] : [222, 219, 213]
  g.fillStyle = `rgb(${base.join(',')})`
  g.fillRect(0, 0, W, H)
  // 颗粒：小块噪点（哑光最明显，铜版最细）
  const tileN = 256
  const t = document.createElement('canvas')
  t.width = tileN
  t.height = tileN
  const tg = t.getContext('2d')
  if (tg) {
    const img = tg.createImageData(tileN, tileN)
    const r = rand(kind.length * 31 + 7)
    const amp = kind === 'coated' ? 10 : kind === 'oil' ? 16 : 22
    for (let i = 0; i < tileN * tileN; i += 1) {
      const v = (r() - 0.5) * amp
      img.data[i * 4] = base[0] + v
      img.data[i * 4 + 1] = base[1] + v
      img.data[i * 4 + 2] = base[2] + v
      img.data[i * 4 + 3] = 255
    }
    tg.putImageData(img, 0, 0)
    const pat = g.createPattern(t, 'repeat')
    if (pat) {
      g.globalAlpha = 0.85
      g.fillStyle = pat
      g.fillRect(0, 0, W, H)
      g.globalAlpha = 1
    }
  }
  const r = rand(53)
  if (kind === 'oil') {
    // 油纸：纤维 + 几块更透的蜡斑 + 边缘深一点
    g.lineCap = 'round'
    for (let i = 0; i < 260; i += 1) {
      const x = r() * W
      const y = r() * H
      const a = r() * Math.PI * 2
      const len = S * (0.02 + r() * 0.06)
      g.strokeStyle = `rgba(150,110,50,${0.05 + r() * 0.07})`
      g.lineWidth = Math.max(1, S * 0.0012)
      g.beginPath()
      g.moveTo(x, y)
      g.quadraticCurveTo(x + Math.cos(a) * len * 0.5 + (r() - 0.5) * len * 0.3, y + Math.sin(a) * len * 0.5, x + Math.cos(a) * len, y + Math.sin(a) * len)
      g.stroke()
    }
    for (let i = 0; i < 9; i += 1) {
      const x = r() * W
      const y = r() * H
      const rr = S * (0.08 + r() * 0.2)
      const gg = g.createRadialGradient(x, y, 0, x, y, rr)
      gg.addColorStop(0, 'rgba(255,240,200,0.35)')
      gg.addColorStop(1, 'rgba(255,240,200,0)')
      g.fillStyle = gg
      g.fillRect(x - rr, y - rr, rr * 2, rr * 2)
    }
    const vg = g.createRadialGradient(W / 2, H / 2, S * 0.3, W / 2, H / 2, Math.hypot(W, H) * 0.6)
    vg.addColorStop(0, 'rgba(120,80,30,0)')
    vg.addColorStop(1, 'rgba(120,80,30,0.25)')
    g.fillStyle = vg
    g.fillRect(0, 0, W, H)
  } else if (kind === 'coated') {
    // 铜版纸：一道斜着的柔光（像纸面反光）
    const sheen = g.createLinearGradient(0, 0, W, H)
    sheen.addColorStop(0, 'rgba(255,255,255,0)')
    sheen.addColorStop(0.42, 'rgba(255,255,255,0.35)')
    sheen.addColorStop(0.5, 'rgba(255,255,255,0.05)')
    sheen.addColorStop(1, 'rgba(120,125,130,0.12)')
    g.fillStyle = sheen
    g.fillRect(0, 0, W, H)
  } else {
    const vg = g.createRadialGradient(W * 0.4, H * 0.35, S * 0.2, W / 2, H / 2, Math.hypot(W, H) * 0.65)
    vg.addColorStop(0, 'rgba(255,255,255,0.12)')
    vg.addColorStop(1, 'rgba(60,55,50,0.14)')
    g.fillStyle = vg
    g.fillRect(0, 0, W, H)
  }
  paperCache.set(key, c)
  return c
}

// ── 热成像伪彩色 ─────────────────────────────────────────────────────

const PALETTES: Record<string, Array<[number, string]>> = {
  rainbow: [
    [0, '#14002e'],
    [0.14, '#2a0a8c'],
    [0.28, '#0057ff'],
    [0.42, '#00c2c7'],
    [0.55, '#3ee07a'],
    [0.68, '#e6e800'],
    [0.8, '#ffae00'],
    [0.9, '#ff4a00'],
    [1, '#ff0048']
  ],
  iron: [
    [0, '#07001a'],
    [0.2, '#3b0a6e'],
    [0.38, '#9a1b8f'],
    [0.55, '#e3254a'],
    [0.7, '#ff6a00'],
    [0.85, '#ffc400'],
    [1, '#fffbe0']
  ]
}
const lutCache = new Map<string, Uint8ClampedArray>()
function lutOf(name: string): Uint8ClampedArray {
  const hit = lutCache.get(name)
  if (hit) return hit
  const stops = PALETTES[name] ?? PALETTES.rainbow
  const lut = new Uint8ClampedArray(256 * 3)
  const rgb = (hex: string): number[] => {
    const n = parseInt(hex.slice(1), 16)
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
  }
  for (let i = 0; i < 256; i += 1) {
    const u = i / 255
    let j = 0
    while (j < stops.length - 2 && u > stops[j + 1][0]) j += 1
    const [u0, c0] = stops[j]
    const [u1, c1] = stops[j + 1]
    const k = clamp01((u - u0) / Math.max(1e-6, u1 - u0))
    const a = rgb(c0)
    const b = rgb(c1)
    for (let ch = 0; ch < 3; ch += 1) lut[i * 3 + ch] = a[ch] + (b[ch] - a[ch]) * k
  }
  lutCache.set(name, lut)
  return lut
}

/**
 * 把 src 的 (sx, sy, sw, sh) 那块做成热像（缩到宽 ≤ 300 再按亮度查色表：自动拉伸亮度范围，像热像仪自动调温标）。
 * 返回小图，调用方放大画（平滑放大，色块边缘是糊的，正像热像）。
 */
export function heat(src: CanvasImageSource, sx: number, sy: number, sw: number, sh: number, palette: string, name: string): HTMLCanvasElement | null {
  const k = Math.min(1, 300 / Math.max(1, sw))
  const w = Math.max(4, Math.round(sw * k))
  const h = Math.max(4, Math.round(sh * k))
  const l = layer(`heat-${name}`, w, h)
  if (!l) return null
  l.g.drawImage(src, sx, sy, sw, sh, 0, 0, w, h)
  let data: ImageData
  try {
    data = l.g.getImageData(0, 0, w, h)
  } catch {
    return null
  }
  const d = data.data
  const lut = lutOf(palette)
  let lo = 255
  let hi = 0
  for (let i = 0; i < d.length; i += 16) {
    const y = d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11
    if (y < lo) lo = y
    if (y > hi) hi = y
  }
  const span = Math.max(30, hi - lo)
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] < 8) continue
    const y = d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11
    const u = Math.round(clamp(((y - lo) / span) * 255, 0, 255))
    d[i] = lut[u * 3]
    d[i + 1] = lut[u * 3 + 1]
    d[i + 2] = lut[u * 3 + 2]
  }
  l.g.putImageData(data, 0, 0)
  return l.c
}

// ── 镜头表 + 版面 ────────────────────────────────────────────────────

const LAYOUTS = ['solo', 'media', 'pair', 'word', 'list', 'temp', 'full', 'zoom', 'chart', 'quote', 'chapter', 'duo', 'end'] as const
type Layout = (typeof LAYOUTS)[number]
type Shot = { t: number; layout: Layout; text: string; media: number[] }

function parseShots(raw: string): Shot[] {
  const out: Shot[] = []
  let m = 0
  for (const part of raw.split('|')) {
    const mm = part.trim().match(/^(\d+(?:\.\d+)?)\s+([a-z]+)\s*(.*)$/i)
    if (!mm) continue
    const layout = mm[2].toLowerCase() as Layout
    if (!LAYOUTS.includes(layout)) continue
    const need = layout === 'media' || layout === 'duo' ? 1 : layout === 'pair' ? 2 : 0
    const media = Array.from({ length: need }, () => m++)
    out.push({ t: parseFloat(mm[1]), layout, text: mm[3].trim(), media })
  }
  out.sort((a, b) => a.t - b.t)
  return out.length ? out : [{ t: 0, layout: 'solo', text: '', media: [] }]
}

/**
 * 每段用哪几张素材：按素材在轨道上的起点（引擎填的 __materialAt，相对效果条）——
 * 起点落在这一段里（段起点前 0.25 秒到下一段起点）的素材归这一段，按素材位顺序取够 media / pair 要的张数。
 * 素材位的顺序跟轨道上下有关，按起点认就不怕放在哪条轨；没有起点（参数里直接写的图）就按出现顺序依次分。
 */
function assignMedia(shots: Shot[], rawAt: string, dur: number): Shot[] {
  const at = rawAt.split(',').map((s) => (s.trim() ? parseFloat(s) : Number.NaN))
  if (!at.some((x) => Number.isFinite(x))) return shots
  const used = new Set<number>()
  return shots.map((s, i) => {
    const need = s.media.length
    if (!need) return s
    const end = i + 1 < shots.length ? shots[i + 1].t : dur
    const mine = at
      .map((x, k) => ({ x, k }))
      .filter(({ x, k }) => Number.isFinite(x) && !used.has(k) && x >= s.t - 0.25 && x < end - 0.05)
      .slice(0, need)
      .map(({ k }) => k)
    mine.forEach((k) => used.add(k))
    return { ...s, media: mine.length ? mine : s.media }
  })
}

/** 一块矩形（占画面的比例） */
type Frac = { x: number; y: number; w: number; h: number }
/** 这一版式里每块在哪：main 主画面、media 素材块、side 竖条（竖排大字 / 热像大字）、box 清单 / 温度读数块 */
type Plan = { main: Frac; strips: number[]; media: Frac[]; side: Frac | null; box: Frac | null }

/**
 * 竖屏版面（横屏同一套比例，块会变宽：看着依然错落）。
 * 每块的范围都算上了主画面切条的错位：主画面最左（x + 最小错位）≥ 0.075（左边是温度色标尺 0.018–0.068），
 * 最右（x + w + 最大错位）不碰到同一高度的别的块；所有块下沿 ≤ 0.70（0.72 往下是字幕、0.83 往下是信息）。
 */
function planOf(layout: Layout): Plan {
  switch (layout) {
    case 'media':
      return { main: { x: 0.1, y: 0.1, w: 0.56, h: 0.3 }, strips: [0, 0.05, -0.025], media: [{ x: 0.3, y: 0.425, w: 0.64, h: 0.27 }], side: null, box: null }
    case 'pair':
      return {
        main: { x: 0.24, y: 0.09, w: 0.62, h: 0.29 },
        strips: [-0.04, 0, 0.04],
        media: [
          { x: 0.08, y: 0.405, w: 0.4, h: 0.25 },
          { x: 0.52, y: 0.44, w: 0.42, h: 0.25 }
        ],
        side: null,
        box: null
      }
    case 'word':
      return { main: { x: 0.1, y: 0.11, w: 0.56, h: 0.56 }, strips: [0, 0.04, -0.025], media: [], side: { x: 0.72, y: 0.07, w: 0.22, h: 0.62 }, box: null }
    case 'list':
      return { main: { x: 0.44, y: 0.12, w: 0.5, h: 0.5 }, strips: [0, -0.04, -0.02], media: [], side: null, box: { x: 0.08, y: 0.2, w: 0.3, h: 0.46 } }
    case 'temp':
      return { main: { x: 0.1, y: 0.08, w: 0.68, h: 0.4 }, strips: [0, 0.05, -0.025], media: [], side: null, box: { x: 0.28, y: 0.505, w: 0.66, h: 0.19 } }
    case 'full':
      return { main: { x: 0.1, y: 0.07, w: 0.82, h: 0.62 }, strips: [0, 0.025, -0.015], media: [], side: null, box: null }
    case 'zoom':
      return { main: { x: 0.1, y: 0.08, w: 0.62, h: 0.42 }, strips: [0, 0.04, -0.02], media: [], side: null, box: { x: 0.34, y: 0.53, w: 0.6, h: 0.17 } }
    case 'chart':
      return { main: { x: 0.4, y: 0.09, w: 0.54, h: 0.37 }, strips: [0, -0.03, 0.02], media: [], side: { x: 0.1, y: 0.09, w: 0.22, h: 0.37 }, box: { x: 0.08, y: 0.49, w: 0.86, h: 0.21 } }
    case 'quote':
      return { main: { x: 0.1, y: 0.08, w: 0.8, h: 0.35 }, strips: [0, 0.03, -0.02], media: [], side: null, box: { x: 0.08, y: 0.46, w: 0.86, h: 0.24 } }
    case 'chapter':
      return { main: { x: 0.56, y: 0.1, w: 0.36, h: 0.6 }, strips: [0, -0.02, 0.015], media: [], side: null, box: { x: 0.08, y: 0.13, w: 0.42, h: 0.54 } }
    case 'duo':
      return { main: { x: 0.1, y: 0.1, w: 0.4, h: 0.5 }, strips: [0, 0.02, -0.015], media: [{ x: 0.54, y: 0.17, w: 0.4, h: 0.5 }], side: null, box: null }
    case 'end':
      return { main: { x: 0.2, y: 0.08, w: 0.6, h: 0.42 }, strips: [0, 0.03, -0.03], media: [], side: null, box: { x: 0.12, y: 0.53, w: 0.76, h: 0.17 } }
    default:
      return { main: { x: 0.12, y: 0.11, w: 0.6, h: 0.56 }, strips: [0, 0.05, -0.04], media: [], side: { x: 0.8, y: 0.07, w: 0.14, h: 0.62 }, box: null }
  }
}

const px = (f: Frac, W: number, H: number): Box => ({ x: f.x * W, y: f.y * H, w: f.w * W, h: f.h * H })
const lerpF = (a: Frac, b: Frac, t: number): Frac => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, w: a.w + (b.w - a.w) * t, h: a.h + (b.h - a.h) * t })

// ── 故障 ────────────────────────────────────────────────────────────

/** 这一刻在不在抽：隔 2–3.5 秒抽 0.18 秒（按时间和 seed 定死）；force = 换版式那一下 */
function glitchAt(t: number, amount: number, seed: number): number {
  if (amount <= 0.01) return 0
  const period = 3.2 - amount * 1.4
  const n = Math.floor(t / period)
  const at = n * period + hash(n * 3.3 + seed) * period * 0.7
  const d = t - at
  return d >= 0 && d < 0.18 ? (1 - d / 0.18) * amount : 0
}

/** 一块矩形抽一下：切成几条横向错开 + 两条热像色条扫过（只动这块自己，不出块） */
function glitchBox(ctx: Ctx, b: Box, k: number, t: number, S: number, palette: string): void {
  if (k <= 0.01 || b.w < 4 || b.h < 4) return
  const src = layer('glitch-src', b.w, b.h)
  if (!src) return
  src.g.drawImage(ctx.canvas, b.x, b.y, b.w, b.h, 0, 0, b.w, b.h)
  const r = rand(Math.floor(t * 30) + 1)
  ctx.save()
  ctx.beginPath()
  ctx.rect(b.x, b.y, b.w, b.h)
  ctx.clip()
  const n = 6
  for (let i = 0; i < n; i += 1) {
    const y0 = r() * b.h
    const hh = b.h * (0.03 + r() * 0.12)
    const dx = (r() - 0.5) * b.w * 0.14 * k
    ctx.drawImage(src.c, 0, y0, b.w, hh, b.x + dx, b.y + y0, b.w, hh)
  }
  const stops = PALETTES[palette] ?? PALETTES.rainbow
  for (let i = 0; i < 2; i += 1) {
    ctx.globalAlpha = 0.55 * k
    ctx.fillStyle = stops[Math.floor(r() * stops.length)][1]
    ctx.fillRect(b.x, b.y + r() * b.h, b.w, Math.max(2, S * 0.006))
  }
  ctx.restore()
}

// ── 主画面（切条错开，按人脸取景，只平移） ───────────────────────────

function drawMain(ctx: Ctx, snap: HTMLCanvasElement, face: Box, box: Box, mb: Box, strips: number[], W: number, H: number, panX: number, thermal: string, palette: string, S: number): void {
  // 取景：脸放在主画面块 38% 高处，铺满块（再多放一点给平移留余量）
  const cover = Math.max(mb.w / box.w, mb.h / box.h) * 1.08
  const s = clamp((mb.h * 0.36) / Math.max(1, face.h), cover, cover * 2.2)
  const fcx = face.x + face.w / 2
  const fcy = face.y + face.h / 2
  const room = Math.max(0, box.w * s - mb.w) / 2
  const dx0 = clamp(mb.x + mb.w / 2 - fcx * s + panX * room * 0.6, mb.x + mb.w - (box.x + box.w) * s, mb.x - box.x * s)
  const dy0 = clamp(mb.y + mb.h * 0.38 - fcy * s, mb.y + mb.h - (box.y + box.h) * s, mb.y - box.y * s)
  const faceY = dy0 + fcy * s
  const n = strips.length
  const sh = mb.h / n
  for (let i = 0; i < n; i += 1) {
    const y0 = mb.y + sh * i
    const off = strips[i] * W
    const hasFace = faceY >= y0 && faceY < y0 + sh
    const sb: Box = { x: mb.x + off, y: y0, w: mb.w, h: sh }
    ctx.save()
    ctx.beginPath()
    ctx.rect(sb.x, sb.y, sb.w, sb.h)
    ctx.clip()
    // 这一条里的画面跟着条错开（照片被切开、左右错位的样子）
    ctx.drawImage(snap, dx0 + off, dy0, W * s, H * s)
    const hot = thermal === 'all' || (thermal === 'side' && !hasFace)
    if (hot) {
      // 只把这一条看得见的那块做热像
      const srcX = (sb.x - dx0 - off) / s
      const srcY = (sb.y - dy0) / s
      const hm = heat(snap, srcX, srcY, sb.w / s, sb.h / s, palette, `main${i}`)
      if (hm) {
        ctx.imageSmoothingEnabled = true
        ctx.drawImage(hm, sb.x, sb.y, sb.w, sb.h)
      }
    }
    ctx.restore()
  }
  void S
}

/** 取景框 + 十字 + 温度读数（压在主画面块上，只在块的角上，不压脸那一条的中间） */
function hud(ctx: Ctx, mb: Box, t: number, S: number, k: number, faceY: number): void {
  if (k <= 0.01) return
  ctx.save()
  ctx.globalAlpha = k
  ctx.strokeStyle = 'rgba(255,255,255,0.9)'
  ctx.fillStyle = 'rgba(255,255,255,0.95)'
  ctx.lineWidth = Math.max(1, S * 0.0018)
  const fs = S * 0.016
  setFont(ctx, fs, { family: 'mono', weight: 600 })
  ctx.textBaseline = 'top'
  const temp = (seed: number): string => `${(20 + hash(seed) * 18 + Math.sin(t * 1.3 + seed) * 0.6).toFixed(1)}°C`
  // 左下角一个取景框 + 十字，右上角一个小框
  const boxes: Array<[Box, number]> = [
    [{ x: mb.x + mb.w * 0.05, y: mb.y + mb.h * 0.7, w: mb.w * 0.22, h: mb.h * 0.16 }, 3],
    [{ x: mb.x + mb.w * 0.66, y: mb.y + mb.h * 0.08, w: mb.w * 0.26, h: mb.h * 0.14 }, 7]
  ]
  for (const [b, seed] of boxes) {
    if (faceY > b.y - mb.h * 0.08 && faceY < b.y + b.h + mb.h * 0.08 && b.x < mb.x + mb.w * 0.6 && b.x + b.w > mb.x + mb.w * 0.4) continue
    ctx.strokeRect(b.x, b.y, b.w, b.h)
    const cx = b.x + b.w / 2
    const cy = b.y + b.h / 2
    const a = Math.min(b.w, b.h) * 0.18
    ctx.beginPath()
    ctx.moveTo(cx - a, cy)
    ctx.lineTo(cx + a, cy)
    ctx.moveTo(cx, cy - a)
    ctx.lineTo(cx, cy + a)
    ctx.stroke()
    ctx.textAlign = 'left'
    ctx.fillText(temp(seed), b.x + fs * 0.3, b.y + fs * 0.25)
  }
  ctx.textAlign = 'left'
  ctx.fillText('[ VIEW 01 ]', mb.x + fs * 0.5, mb.y + fs * 0.5)
  ctx.textAlign = 'right'
  ctx.fillText('[ VIEW 02 ]', mb.x + mb.w - fs * 0.5, mb.y + mb.h - fs * 1.6)
  ctx.restore()
}

/** 温度色标尺：一条竖的色带 + 刻度数字 + 一个跟着时间上下走的指针 */
function scaleBar(ctx: Ctx, b: Box, palette: string, t: number, S: number, k: number): void {
  if (k <= 0.01) return
  const stops = PALETTES[palette] ?? PALETTES.rainbow
  ctx.save()
  ctx.globalAlpha = k
  const bw = b.w * 0.42
  const g = ctx.createLinearGradient(0, b.y + b.h, 0, b.y)
  for (const [u, c] of stops) g.addColorStop(u, c)
  ctx.fillStyle = g
  ctx.fillRect(b.x, b.y, bw, b.h)
  ctx.fillStyle = '#1a1a1a'
  setFont(ctx, Math.min(S * 0.013, b.w * 0.36), { family: 'mono', weight: 500 })
  ctx.textAlign = 'left'
  ctx.textBaseline = 'middle'
  const ticks = [380, 450, 495, 570, 590, 620, 750]
  ticks.forEach((v, i) => {
    const y = b.y + b.h * (1 - i / (ticks.length - 1))
    ctx.fillRect(b.x + bw, y, b.w * 0.12, Math.max(1, S * 0.0012))
    ctx.fillText(String(v), b.x + bw + b.w * 0.16, y)
  })
  const py = b.y + b.h * (0.5 + 0.35 * Math.sin(t * 0.7))
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(b.x - b.w * 0.08, py - Math.max(1, S * 0.002), bw + b.w * 0.16, Math.max(2, S * 0.004))
  ctx.restore()
}

// ── 字 ──────────────────────────────────────────────────────────────

/** 竖排大字：字转 90°，铺满竖条；hotK > 0 时字里填热像色带（word 版式） */
function verticalWord(ctx: Ctx, text: string, b: Box, S: number, k: number, palette: string, hot: boolean, t: number): void {
  if (!text || k <= 0.01) return
  ctx.save()
  ctx.beginPath()
  ctx.rect(b.x, b.y, b.w, b.h)
  ctx.clip()
  ctx.translate(b.x + b.w / 2, b.y + b.h / 2)
  ctx.rotate(Math.PI / 2)
  let size = b.w * 0.92
  setFont(ctx, size, { family: 'anton', weight: 400 })
  const tw = ctx.measureText(text).width
  if (tw > b.h * 0.96) size *= (b.h * 0.96) / tw
  setFont(ctx, size, { family: 'anton', weight: 400 })
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  // 入场：从下往上（竖着就是从左往右）一档档露出来
  const reveal = k < 0.35 ? 0.35 : k < 0.7 ? 0.7 : 1
  ctx.beginPath()
  ctx.rect(-b.h / 2, -b.w / 2, b.h * reveal, b.w)
  ctx.clip()
  if (hot) {
    const stops = PALETTES[palette] ?? PALETTES.rainbow
    const g = ctx.createLinearGradient(-b.h / 2, 0, b.h / 2, 0)
    stops.forEach(([u, c]) => g.addColorStop(clamp01((u + t * 0.08) % 1), c))
    ctx.fillStyle = g
  } else ctx.fillStyle = '#141414'
  ctx.fillText(text, 0, size * 0.04)
  ctx.restore()
  void S
}

function fitLines(ctx: Ctx, lines: string[], b: Box, size0: number, family: string, weight: number, lineK = 1.25): number {
  let size = size0
  setFont(ctx, size, { family, weight })
  const wide = Math.max(1, ...lines.map((l) => ctx.measureText(l).width))
  if (wide > b.w) size *= b.w / wide
  if (lines.length * size * lineK > b.h) size = b.h / (lines.length * lineK)
  return size
}

// ── 素材块：放大入场、缩小出场 ───────────────────────────────────────

function mediaTile(ctx: Ctx, p: Pict | null, b: Box, inK: number, outK: number, heatOn: boolean, palette: string, S: number, name: string, label: string, t: number): void {
  // 这一格没收到素材（轨道上没放够）：不画空块，纸面留白
  if (inK <= 0 || outK >= 1 || !p) return
  const grow = inK < 1 ? clamp(easeBack(inK, 1.6), 0, 1.08) : 1
  const shrink = outK > 0 ? 1 - easeInOut(outK) : 1
  const sc = Math.max(0.01, grow * shrink)
  const cx = b.x + b.w / 2
  const cy = b.y + b.h / 2
  const w = b.w * sc
  const h = b.h * sc
  const r: Box = { x: cx - w / 2, y: cy - h / 2, w, h }
  ctx.save()
  ctx.beginPath()
  ctx.rect(r.x, r.y, r.w, r.h)
  ctx.clip()
  {
    const s = Math.max(b.w / p.iw, b.h / p.ih) * sc
    const dw = p.iw * s
    const dh = p.ih * s
    ctx.drawImage(p.img, cx - dw / 2, cy - dh / 2, dw, dh)
    // 先热后冷：入场前 70% 是热像，后面一道竖线从左往右扫回原色
    const cool = clamp01((inK - 0.55) / 0.45)
    if (heatOn && cool < 1) {
      const hm = heat(p.img, 0, 0, p.iw, p.ih, palette, name)
      if (hm) {
        const x0 = r.x + r.w * easeInOut(cool)
        ctx.save()
        ctx.beginPath()
        ctx.rect(x0, r.y, r.x + r.w - x0, r.h)
        ctx.clip()
        ctx.drawImage(hm, cx - dw / 2, cy - dh / 2, dw, dh)
        ctx.restore()
        if (cool > 0) {
          ctx.fillStyle = '#ffffff'
          ctx.fillRect(x0 - Math.max(1, S * 0.002), r.y, Math.max(2, S * 0.004), r.h)
        }
      }
    }
  }
  ctx.restore()
  // 入场那一下抽一下故障
  if (inK > 0.05 && inK < 0.45) glitchBox(ctx, r, (0.45 - inK) / 0.4, t, S, palette)
  if (label && sc > 0.9) {
    const fs = S * 0.016
    setFont(ctx, fs, { family: 'mono', weight: 700 })
    ctx.fillStyle = 'rgba(255,255,255,0.95)'
    ctx.textAlign = 'left'
    ctx.textBaseline = 'top'
    ctx.fillText(`[ ${label} ]`, r.x + fs * 0.6, r.y + fs * 0.6)
    ctx.strokeStyle = 'rgba(255,255,255,0.9)'
    ctx.lineWidth = Math.max(1, S * 0.0016)
    const a = Math.min(r.w, r.h) * 0.06
    ctx.beginPath()
    ctx.moveTo(r.x + r.w / 2 - a, r.y + r.h / 2)
    ctx.lineTo(r.x + r.w / 2 + a, r.y + r.h / 2)
    ctx.moveTo(r.x + r.w / 2, r.y + r.h / 2 - a)
    ctx.lineTo(r.x + r.w / 2, r.y + r.h / 2 + a)
    ctx.stroke()
  }
}

// ── 第二批版式的块：局部放大 / 柱状读数 / 金句 / 章节 / 片尾 + 主画面角上的标签 ──────────────

/** 主画面左上角一块黑底标签（full / duo 用）：左边一条热像色，白色等宽字 */
function mainLabel(ctx: Ctx, mb: Box, text: string, S: number, palette: string, k: number): void {
  if (!text || k <= 0) return
  const fs = S * 0.03
  setFont(ctx, fs, { family: 'sans', weight: 900 })
  const tw = Math.min(mb.w * 0.8, ctx.measureText(text).width + fs * 1.6)
  const h = fs * 1.7
  const x = mb.x + S * 0.02
  const y = mb.y + S * 0.02
  const w = tw * (k < 0.5 ? 0.45 : 1)
  ctx.fillStyle = '#141414'
  ctx.fillRect(x, y, w, h)
  const stops = PALETTES[palette] ?? PALETTES.rainbow
  const g = ctx.createLinearGradient(0, y + h, 0, y)
  stops.forEach(([u, col]) => g.addColorStop(u, col))
  ctx.fillStyle = g
  ctx.fillRect(x, y, fs * 0.3, h)
  if (k < 0.5) return
  ctx.fillStyle = '#ffffff'
  ctx.textAlign = 'left'
  ctx.textBaseline = 'middle'
  ctx.fillText(text, x + fs * 0.75, y + h / 2 + fs * 0.04, tw - fs * 1.1)
}

/** 块按中心放大进来（带一点回弹），fn 里按块原本的位置画 */
function scaleIn(ctx: Ctx, b: Box, k: number, fn: () => void): void {
  if (k <= 0) return
  const sc = clamp(easeBack(k, 1.4), 0, 1.06)
  ctx.save()
  ctx.translate(b.x + b.w / 2, b.y + b.h / 2)
  ctx.scale(sc, sc)
  ctx.translate(-(b.x + b.w / 2), -(b.y + b.h / 2))
  fn()
  ctx.restore()
}

/** 热像色横向渐变（文字 / 色条用） */
function heatGrad(ctx: Ctx, x0: number, x1: number, palette: string): CanvasGradient {
  const stops = PALETTES[palette] ?? PALETTES.rainbow
  const g = ctx.createLinearGradient(x0, 0, x1, 0)
  stops.forEach(([u, col]) => g.addColorStop(u, col))
  return g
}

/** 色表里 u（0..1）那一档的颜色 */
function heatAt(palette: string, u: number): string {
  const lut = lutOf(palette)
  const i = Math.round(clamp01(u) * 255) * 3
  return `rgb(${lut[i]},${lut[i + 1]},${lut[i + 2]})`
}

type ExtraCtx = {
  layout: Layout
  b: Box
  text: string
  /** 块入场进度 0..1（等主画面挪完才开始） */
  k: number
  /** 块开始出来之后过了几秒 */
  st: number
  /** 这一段多长（秒） */
  span: number
  snap: HTMLCanvasElement
  face: Box
  palette: string
  S: number
  t: number
  heatOn: boolean
}

function paintExtra(ctx: Ctx, x: ExtraCtx): void {
  const { layout, b, text, k, st, span, palette, S, t } = x
  const parts = text.split('/').map((s) => s.trim())
  if (layout === 'zoom') {
    // 局部放大：从主画面里取嘴唇那一块（人脸框下半）放大成一块，先热后冷显影
    const f = x.face
    const cw = Math.max(8, f.w * 1.15)
    const ch = Math.max(8, (cw * b.h) / Math.max(1, b.w))
    const sx = f.x + f.w / 2 - cw / 2
    const sy = clamp(f.y + f.h * 0.8 - ch / 2, 0, Math.max(0, x.snap.height - ch))
    const l = layer('zoom-src', cw, ch)
    if (!l) return
    l.g.drawImage(x.snap, sx, sy, cw, ch, 0, 0, cw, ch)
    const p = pictOf(l.c)
    const inK = clamp01(st / 0.45)
    mediaTile(ctx, p, b, inK, 0, x.heatOn, palette, S, 'zoom', parts[0] || 'ZOOM', t)
    if (inK >= 1) {
      const z = (b.w / cw).toFixed(1)
      setFont(ctx, S * 0.05, { family: 'anton', weight: 400 })
      ctx.fillStyle = '#ffffff'
      ctx.textAlign = 'right'
      ctx.textBaseline = 'bottom'
      ctx.fillText(`×${z}`, b.x + b.w - S * 0.02, b.y + b.h - S * 0.012)
      if (parts[1]) {
        setFont(ctx, S * 0.02, { family: 'mono', weight: 700 })
        ctx.textAlign = 'left'
        ctx.fillText(parts[1], b.x + S * 0.02, b.y + b.h - S * 0.02, b.w * 0.6)
      }
    }
    return
  }
  if (layout === 'chart') {
    // 柱状读数：深色块，每行「标签 数值」，热像色横条一根根长出来、数字跟着滚
    const rows = parts
      .filter(Boolean)
      .slice(0, 5)
      .map((s) => {
        const m = s.match(/^(.*?)\s*(-?\d+(?:\.\d+)?)\s*(\S*)$/)
        return m ? { label: m[1].trim(), v: parseFloat(m[2]), unit: m[3], dec: (m[2].split('.')[1] ?? '').length } : { label: s, v: 0, unit: '', dec: 0 }
      })
    if (!rows.length) return
    const max = Math.max(1e-6, ...rows.map((r) => Math.abs(r.v)))
    scaleIn(ctx, b, k, () => {
      ctx.fillStyle = '#141414'
      ctx.fillRect(b.x, b.y, b.w, b.h)
      const pad = b.h * 0.1
      const rh = (b.h - pad * 2) / rows.length
      const fs = Math.min(rh * 0.42, S * 0.034)
      setFont(ctx, fs, { family: 'sans', weight: 800 })
      const lw = Math.min(b.w * 0.3, Math.max(...rows.map((r) => ctx.measureText(r.label).width)) + fs)
      const bx = b.x + pad + lw
      const bwMax = b.w - pad * 2 - lw - fs * 3.6
      rows.forEach((r, i) => {
        const ki = clamp01((st - (i * span * 0.45) / rows.length) / 0.5)
        const y = b.y + pad + rh * i
        setFont(ctx, fs, { family: 'sans', weight: 800 })
        ctx.fillStyle = '#ffffff'
        ctx.textAlign = 'left'
        ctx.textBaseline = 'middle'
        ctx.fillText(r.label, b.x + pad, y + rh / 2, lw - fs * 0.5)
        if (ki <= 0) return
        const e = easeInOut(ki)
        const frac = Math.abs(r.v) / max
        const w = bwMax * frac * e
        ctx.fillStyle = heatGrad(ctx, bx, bx + bwMax, palette)
        ctx.fillRect(bx, y + rh * 0.22, w, rh * 0.56)
        setFont(ctx, fs * 1.15, { family: 'anton', weight: 400 })
        ctx.fillStyle = heatAt(palette, 0.35 + frac * 0.65)
        ctx.fillText(`${(r.v * e).toFixed(r.dec)}${r.unit}`, bx + w + fs * 0.4, y + rh / 2)
      })
    })
    glitchBox(ctx, b, k < 0.4 ? (0.4 - k) * 2 : 0, t, S, palette)
    return
  }
  if (layout === 'quote' || layout === 'chapter') {
    scaleIn(ctx, b, k, () => {
      ctx.fillStyle = '#141414'
      ctx.fillRect(b.x, b.y, b.w, b.h)
      const pad = Math.min(b.w, b.h) * 0.1
      if (layout === 'quote') {
        // 金句：左上一个热像色大引号，字一个个打出来
        const lines = parts.filter(Boolean).slice(0, 3)
        const qs = b.h * 0.34
        setFont(ctx, qs * 1.7, { family: 'anton', weight: 400 })
        ctx.fillStyle = heatGrad(ctx, b.x, b.x + qs, palette)
        ctx.textAlign = 'left'
        ctx.textBaseline = 'top'
        ctx.fillText('“', b.x + pad * 0.4, b.y - qs * 0.05)
        const area: Box = { x: b.x + pad * 0.6 + qs * 0.55, y: b.y + pad, w: b.w - pad * 1.6 - qs * 0.55, h: b.h - pad * 2 }
        const size = fitLines(ctx, lines, area, S * 0.075, 'sans', 900, 1.3)
        let shown = Math.floor(Math.max(0, st - 0.15) * 14)
        setFont(ctx, size, { family: 'sans', weight: 900 })
        ctx.fillStyle = '#ffffff'
        const y0 = area.y + (area.h - lines.length * size * 1.3) / 2
        lines.forEach((ln, i) => {
          const chars = Array.from(ln)
          const vis = clamp(shown, 0, chars.length)
          shown -= chars.length
          const by = ln.startsWith('—')
          setFont(ctx, by ? size * 0.6 : size, { family: 'sans', weight: by ? 700 : 900 })
          ctx.fillStyle = by ? 'rgba(255,255,255,0.72)' : '#ffffff'
          ctx.fillText(chars.slice(0, vis).join(''), area.x, y0 + i * size * 1.3 + (by ? size * 0.2 : 0))
        })
      } else {
        // 章节：上面一个巨大的热像色编号，下面白色章节名，角上一行等宽小字
        const num = parts[0] || '01'
        const title = parts.slice(1).filter(Boolean)
        const nb: Box = { x: b.x + pad, y: b.y + pad, w: b.w - pad * 2, h: b.h * 0.46 }
        const nsize = fitLines(ctx, [num], nb, nb.h, 'anton', 400, 1.05)
        setFont(ctx, nsize, { family: 'anton', weight: 400 })
        ctx.fillStyle = heatGrad(ctx, nb.x, nb.x + nb.w, palette)
        ctx.textAlign = 'left'
        ctx.textBaseline = 'top'
        ctx.fillText(num, nb.x, nb.y)
        const tb: Box = { x: b.x + pad, y: b.y + b.h * 0.56, w: b.w - pad * 2, h: b.h * 0.34 }
        if (title.length && st > 0.25) {
          const size = fitLines(ctx, title, tb, S * 0.08, 'sans', 900, 1.2)
          setFont(ctx, size, { family: 'sans', weight: 900 })
          ctx.fillStyle = '#ffffff'
          const show = st < 0.45 ? 1 : title.length
          title.slice(0, show).forEach((ln, i) => ctx.fillText(ln, tb.x, tb.y + i * size * 1.2))
        }
        setFont(ctx, S * 0.018, { family: 'mono', weight: 700 })
        ctx.fillStyle = 'rgba(255,255,255,0.75)'
        ctx.textAlign = 'right'
        ctx.textBaseline = 'bottom'
        ctx.fillText(`CHAPTER ${num}`, b.x + b.w - pad * 0.6, b.y + b.h - pad * 0.4)
      }
    })
    glitchBox(ctx, b, k < 0.4 ? (0.4 - k) * 2 : 0, t, S, palette)
    return
  }
  if (layout === 'end') {
    // 片尾：白标签纸，一行大字 + 一排黑块按钮，第一个过一会儿变成热像色（点了）
    const big = parts[0] || '下期见'
    const cta = (parts[1] || '关注 点赞 收藏').split(/\s+/).filter(Boolean).slice(0, 4)
    scaleIn(ctx, b, k, () => {
      ctx.fillStyle = 'rgba(252,252,250,0.97)'
      ctx.fillRect(b.x, b.y, b.w, b.h)
      ctx.fillStyle = heatGrad(ctx, b.x, b.x + b.w, palette)
      ctx.fillRect(b.x, b.y, b.w, b.h * 0.06)
      const pad = b.h * 0.12
      const size = fitLines(ctx, [big], { x: b.x + pad, y: b.y + pad, w: b.w - pad * 2, h: b.h * 0.42 }, b.h * 0.4, 'sans', 900)
      setFont(ctx, size, { family: 'sans', weight: 900 })
      ctx.fillStyle = '#141414'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'top'
      ctx.fillText(big, b.x + b.w / 2, b.y + pad * 1.1)
      const gap = b.w * 0.03
      const bw = (b.w - pad * 2 - gap * (cta.length - 1)) / cta.length
      const bh = b.h * 0.26
      const by = b.y + b.h - pad - bh
      cta.forEach((c, i) => {
        if (st < 0.2 + i * 0.12) return
        const on = i === 0 && st > 1.4
        const bx = b.x + pad + i * (bw + gap)
        ctx.fillStyle = on ? heatGrad(ctx, bx, bx + bw, palette) : '#141414'
        ctx.fillRect(bx, by, bw, bh)
        const fs = fitLines(ctx, [c], { x: bx, y: by, w: bw * 0.8, h: bh * 0.6 }, bh * 0.55, 'sans', 900)
        setFont(ctx, fs, { family: 'sans', weight: 900 })
        ctx.fillStyle = '#ffffff'
        ctx.textBaseline = 'middle'
        ctx.fillText(on ? `✓ ${c}` : c, bx + bw / 2, by + bh / 2 + fs * 0.04)
      })
    })
    glitchBox(ctx, b, k < 0.4 ? (0.4 - k) * 2 : 0, t, S, palette)
  }
}

// ── fx-eb3-thermo ───────────────────────────────────────────────────

function paintThermo(work: HTMLCanvasElement, ctx: Ctx, box: Box, item: FxItem, v: MotionValues, tools: Tools): void {
  const { W, H, S } = frameOf(work)
  const t = timeOf(item)
  const snap = tools.snapshot('eb3-thermo', work)
  if (!snap) return
  const face = faceRect(item, box, null)
  const shots = assignMedia(parseShots(wstr(v, 'shots', '')), wstr(v, '__materialAt', ''), item.duration ?? 99)
  const trans = clamp(wnum(v, 'transSec', 0.6), 0.1, 2)
  const inSec = clamp(wnum(v, 'inSec', 0.45), 0.05, 2)
  const palette = wstr(v, 'palette', 'rainbow')
  const glitch = clamp01(wnum(v, 'glitch', 0.5))
  let c = 0
  for (let i = 1; i < shots.length; i += 1) if (t >= shots[i].t) c = i
  const cur = shots[c]
  const prev = c > 0 ? shots[c - 1] : null
  const since = t - cur.t
  const m = prev ? easeInOut(since / trans) : 1
  const pCur = planOf(cur.layout)
  const pPrev = prev ? planOf(prev.layout) : null
  const mainF = pPrev ? lerpF(pPrev.main, pCur.main, m) : pCur.main
  const strips = pPrev ? pCur.strips.map((s, i) => (pPrev.strips[i] ?? 0) + (s - (pPrev.strips[i] ?? 0)) * m) : pCur.strips
  const mb = px(mainF, W, H)
  const pan = Math.sin(t * 0.35) * clamp01(wnum(v, 'pan', 0.5))
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalAlpha = 1
  const paper = paperOf(wstr(v, 'paper', 'matte'), W, H)
  if (paper) ctx.drawImage(paper, 0, 0)
  else {
    ctx.fillStyle = '#dedbd5'
    ctx.fillRect(0, 0, W, H)
  }
  // ① 主画面（一直在，只平移）
  drawMain(ctx, snap, face, box, mb, strips, W, H, pan, wstr(v, 'thermal', 'side'), palette, S)
  const faceY = mb.y + mb.h * 0.38
  if (boolParam(v, 'hud', true)) hud(ctx, mb, t, S, clamp01(t / 0.6), faceY)
  // 主画面隔一阵抽一下故障；换版式的前 0.2 秒也抽一下
  const gk = Math.max(glitchAt(t, glitch, 3), prev && since < 0.2 ? (1 - since / 0.2) * Math.max(0.5, glitch) : 0)
  const mbFull: Box = { x: mb.x + Math.min(0, ...strips) * W, y: mb.y, w: mb.w + (Math.max(0, ...strips) - Math.min(0, ...strips)) * W, h: mb.h }
  glitchBox(ctx, mbFull, gk, t, S, palette)
  if (cur.layout === 'full' || cur.layout === 'duo') mainLabel(ctx, mb, cur.text.split('/')[0]?.trim() ?? '', S, palette, clamp01((since - (prev ? trans * 0.85 : 0.2)) / 0.3))

  // ② 这一版式的其他块：素材（放大入场；上一段的素材缩小出场）、竖条字、清单 / 温度块
  const pick = (i: number): Pict | null => pictOf(tools.image(wstr(v, i ? `img${i + 1}` : 'img', '')) ?? null)
  const heatOn = boolParam(v, 'mediaHeat', true)
  const outDur = 0.3
  if (prev && pPrev && since < outDur) {
    prev.media.forEach((mi, j) => {
      const f = pPrev.media[j]
      if (f) mediaTile(ctx, pick(mi), px(f, W, H), 1, since / outDur, false, palette, S, `out${j}`, '', t)
    })
  }
  const labels = cur.text.split('/').map((s) => s.trim())
  cur.media.forEach((mi, j) => {
    const f = pCur.media[j]
    if (!f) return
    // 等主画面平移得差不多了再放大进来（主画面还在挪的时候新块会和它叠在一起）
    const k = clamp01((since - (prev ? trans * 0.85 : 0) - j * 0.15) / inSec)
    mediaTile(ctx, pick(mi), px(f, W, H), k, 0, heatOn, palette, S, `in${j}`, (cur.layout === 'duo' ? labels[j + 1] : labels[j]) ?? '', t)
  })
  const blockK = clamp01((since - (prev ? trans * 0.85 : 0.2)) / 0.4)
  // 竖条：上一段也有（solo ↔ word 之间）就留着不重放；新出现的跟着别的块一起等主画面挪完
  const side = pCur.side
  const sideK = side && pPrev?.side ? 1 : blockK
  // 上一段有竖条、这一段没有：先收掉（一档档缩回去）
  if (!side && pPrev?.side && since < 0.3) verticalWord(ctx, prev?.layout === 'word' ? prev.text.replace(/\//g, ' ') : wstr(v, 'title', 'IGNITE'), px(pPrev.side, W, H), S, 1 - since / 0.3, palette, prev?.layout === 'word', t)
  if (side) {
    const word = cur.layout === 'word' ? cur.text.replace(/\//g, ' ') : wstr(v, 'title', 'IGNITE')
    verticalWord(ctx, word, px(side, W, H), S, sideK, palette, cur.layout === 'word', t)
  }
  if (pCur.box) {
    const b = px(pCur.box, W, H)
    ctx.save()
    if (cur.layout === 'temp') {
      // 温度读数：深色块里一个巨大的数字（热像色），下面一行说明
      const sc = clamp(easeBack(blockK, 1.4), 0, 1.06)
      ctx.translate(b.x + b.w / 2, b.y + b.h / 2)
      ctx.scale(sc, sc)
      ctx.translate(-(b.x + b.w / 2), -(b.y + b.h / 2))
      ctx.fillStyle = '#141414'
      ctx.fillRect(b.x, b.y, b.w, b.h)
      const [num, note] = cur.text.split('/').map((s) => s.trim())
      const size = fitLines(ctx, [num || '36.6°C'], { x: b.x, y: b.y, w: b.w * 0.9, h: b.h * 0.62 }, b.h * 0.6, 'anton', 400)
      const stops = PALETTES[palette] ?? PALETTES.rainbow
      const g = ctx.createLinearGradient(b.x, 0, b.x + b.w, 0)
      stops.forEach(([u, col]) => g.addColorStop(u, col))
      setFont(ctx, size, { family: 'anton', weight: 400 })
      ctx.fillStyle = g
      ctx.textAlign = 'left'
      ctx.textBaseline = 'top'
      ctx.fillText(num || '36.6°C', b.x + b.w * 0.05, b.y + b.h * 0.08)
      if (note) {
        setFont(ctx, b.h * 0.13, { family: 'sans', weight: 700 })
        ctx.fillStyle = '#ffffff'
        ctx.fillText(note, b.x + b.w * 0.05, b.y + b.h * 0.76, b.w * 0.9)
      }
      ctx.restore()
      glitchBox(ctx, b, blockK < 0.4 ? (0.4 - blockK) * 2 : 0, t, S, palette)
    } else if (cur.layout !== 'list') {
      ctx.restore()
      const span = (c + 1 < shots.length ? shots[c + 1].t : Math.max(cur.t + 2, item.duration ?? cur.t + 3)) - cur.t
      const delay = prev ? trans * 0.85 : 0.2
      paintExtra(ctx, { layout: cur.layout, b, text: cur.text, k: blockK, st: Math.max(0, since - delay), span, snap, face, palette, S, t, heatOn })
    } else {
      // 清单：白纸块，每条前面一个热像色小方块，一条条出来
      const items = cur.text.split('/').map((s) => s.trim()).filter(Boolean)
      if (blockK <= 0) items.length = 0
      ctx.fillStyle = blockK > 0 ? 'rgba(250,250,248,0.96)' : 'rgba(0,0,0,0)'
      const hk = blockK < 0.4 ? 0.4 : 1
      ctx.fillRect(b.x, b.y, b.w, b.h * hk)
      const stops = PALETTES[palette] ?? PALETTES.rainbow
      const size = fitLines(ctx, items.map((s, i) => `0${i + 1} ${s}`), { x: b.x + b.w * 0.24, y: b.y, w: b.w * 0.7, h: b.h * 0.8 }, S * 0.05, 'sans', 900, 1.9)
      const span = (c + 1 < shots.length ? shots[c + 1].t : Math.max(cur.t + 2, item.duration ?? cur.t + 3)) - cur.t
      items.forEach((s, i) => {
        const k = clamp01((since - (prev ? trans * 0.85 : 0.2) - (i * span * 0.6) / Math.max(1, items.length)) / 0.25)
        if (k <= 0 || hk < 1) return
        const y = b.y + b.h * 0.1 + i * size * 1.9
        ctx.fillStyle = stops[Math.round(((i + 1) / (items.length + 1)) * (stops.length - 1))][1]
        ctx.fillRect(b.x + b.w * 0.08, y, size * 0.9 * (k < 0.5 ? 0.5 : 1), size * 0.9)
        setFont(ctx, size, { family: 'sans', weight: 900 })
        ctx.fillStyle = '#141414'
        ctx.textAlign = 'left'
        ctx.textBaseline = 'top'
        ctx.fillText(`0${i + 1}`, b.x + b.w * 0.24, y - size * 0.02)
        setFont(ctx, size * 0.78, { family: 'sans', weight: 800 })
        ctx.fillText(s, b.x + b.w * 0.24 + size * 1.5, y + size * 0.08, b.w * 0.7 - size * 1.5)
      })
      ctx.restore()
    }
  }
  if (boolParam(v, 'scale', true)) scaleBar(ctx, { x: W * 0.018, y: H * 0.1, w: W * 0.05, h: H * 0.42 }, palette, t, S, clamp01(t / 0.6))

  // ③ 字幕：一块白标签纸（左边一条热像色），位置每条错开一点（不规整）；字幕从时间线收进来
  const sub = boolParam(v, 'subs', true) ? wstr(v, '__sub', '').trim().replace(/\*\*/g, '') : ''
  const subZone: Box = { x: W * 0.06, y: H * 0.72, w: W * 0.82, h: H * 0.085 }
  // 选了别的字幕动画：白标签纸色当底、热像色里偏热的一档当强调色；区域按字幕带中线往上下撑到放得下两行
  const subSz = clamp(wnum(v, 'subSize', 0.042), 0.02, 0.08) * S
  const fxH = Math.max(subZone.h, subSz * 3)
  const hotStops = PALETTES[palette] ?? PALETTES.rainbow
  const hot = hotStops.reduce((a, b) => (Math.abs(b[0] - 0.85) < Math.abs(a[0] - 0.85) ? b : a))[1]
  const fxDone = trySubFx(ctx, v, { x: subZone.x, y: subZone.y + subZone.h / 2 - fxH / 2, w: subZone.w, h: fxH }, { fg: '#141414', hl: hot, pill: 'rgba(252,252,250,0.97)', family: 'sans', weight: 800, size: subSz })
  if (sub && !fxDone) {
    const st = Math.max(0, wnum(v, '__subT', 0))
    const sd = Math.max(0.2, wnum(v, '__subD', 2))
    const shift = (hash(sub.length * 1.7 + sub.charCodeAt(0)) - 0.5) * W * 0.12
    let size = clamp(wnum(v, 'subSize', 0.042), 0.02, 0.08) * S
    setFont(ctx, size, { family: 'sans', weight: 800 })
    let tw = ctx.measureText(sub).width
    if (tw > subZone.w - size * 2) {
      size *= (subZone.w - size * 2) / tw
      setFont(ctx, size, { family: 'sans', weight: 800 })
      tw = ctx.measureText(sub).width
    }
    const bw = tw + size * 2.2
    const bh = size * 2
    const bx = clamp(subZone.x + (subZone.w - bw) / 2 + shift, subZone.x, subZone.x + subZone.w - bw)
    const by = subZone.y + (subZone.h - bh) / 2
    // 入场：放大弹进来 + 抽一下；出场：缩小
    const k = clamp01(st / 0.22)
    const ko = clamp01((st - (sd - 0.15)) / 0.15)
    const sc = clamp(easeBack(k, 1.5), 0, 1.06) * (1 - easeInOut(ko))
    if (sc > 0.01) {
      ctx.save()
      ctx.translate(bx + bw / 2, by + bh / 2)
      ctx.scale(sc, sc)
      ctx.translate(-(bx + bw / 2), -(by + bh / 2))
      ctx.fillStyle = 'rgba(252,252,250,0.97)'
      ctx.fillRect(bx, by, bw, bh)
      const stops = PALETTES[palette] ?? PALETTES.rainbow
      const g = ctx.createLinearGradient(0, by + bh, 0, by)
      stops.forEach(([u, col]) => g.addColorStop(u, col))
      ctx.fillStyle = g
      ctx.fillRect(bx, by, size * 0.35, bh)
      ctx.fillStyle = '#141414'
      ctx.textAlign = 'left'
      ctx.textBaseline = 'middle'
      ctx.fillText(sub, bx + size * 1.1, by + bh / 2 + size * 0.04)
      ctx.restore()
      if (k < 1) glitchBox(ctx, { x: bx, y: by, w: bw, h: bh }, 1 - k, t, S, palette)
    }
  }

  // ④ 下面的信息块：左下几行、右下几行、最下面一行大写
  const infoK = clamp01((t - 0.3) / 0.5)
  if (infoK > 0) {
    ctx.save()
    ctx.globalAlpha = infoK
    ctx.fillStyle = '#141414'
    const fs = S * 0.022
    const info = wstr(v, 'info', '').split('|').map((s) => s.trim()).filter(Boolean)
    ctx.textAlign = 'left'
    ctx.textBaseline = 'top'
    info.forEach((s, i) => {
      setFont(ctx, i === 0 ? fs * 1.25 : fs, { family: 'sans', weight: i === 0 ? 900 : 600 })
      ctx.fillText(s, W * 0.06, H * 0.83 + i * fs * 1.45, W * 0.42)
    })
    const note = wstr(v, 'note', '').split('|').map((s) => s.trim()).filter(Boolean)
    ctx.textAlign = 'left'
    note.forEach((s, i) => {
      setFont(ctx, fs, { family: 'sans', weight: i === note.length - 1 ? 900 : 600 })
      ctx.fillText(s, W * 0.56, H * 0.83 + i * fs * 1.45, W * 0.4)
    })
    const tag = wstr(v, 'tag', '').trim()
    if (tag) {
      const size = fitLines(ctx, [tag], { x: W * 0.06, y: 0, w: W * 0.88, h: S * 0.05 }, S * 0.036, 'anton', 400)
      setFont(ctx, size, { family: 'anton', weight: 400 })
      ctx.textAlign = 'center'
      ctx.textBaseline = 'bottom'
      ctx.fillText(tag, W / 2, H * 0.975)
    }
    ctx.restore()
  }
  ctx.restore()
}

export const EB3I_PAINTERS: Record<string, Eb3Painter> = {
  'fx-eb3-thermo': paintThermo
}

/** 效果面板缩略图：灰纸上两条错开的热像色块 + 一条竖字 */
export function paintEb3iThumb(ctx: Ctx, id: string, width: number, height: number): boolean {
  if (!EB3I_IDS.has(id)) return false
  const W = width
  const H = height
  ctx.save()
  ctx.fillStyle = '#dedbd5'
  ctx.fillRect(0, 0, W, H)
  const stops = PALETTES.rainbow
  const band = (x: number, y: number, w: number, h: number): void => {
    const g = ctx.createLinearGradient(x, y, x + w, y + h)
    stops.forEach(([u, c]) => g.addColorStop(u, c))
    ctx.fillStyle = g
    ctx.fillRect(x, y, w, h)
  }
  band(W * 0.1, H * 0.25, W * 0.6, H * 0.18)
  band(W * 0.16, H * 0.43, W * 0.6, H * 0.18)
  ctx.fillStyle = '#6b6b6b'
  ctx.fillRect(W * 0.08, H * 0.61, W * 0.6, H * 0.14)
  ctx.save()
  ctx.translate(W * 0.86, H * 0.5)
  ctx.rotate(Math.PI / 2)
  setFont(ctx, W * 0.16, { family: 'anton', weight: 400 })
  ctx.fillStyle = '#141414'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText('IGNITE', 0, 0)
  ctx.restore()
  ctx.restore()
  return true
}
