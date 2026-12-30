/**
 * 视频效果「多层版式」第五十种剪辑风格「定格拼贴」（fx-eb3-stopmo）—— 照参考（黄色横线便签纸上一颗抠出来的大头）做的定格动画口播：
 *
 * - 整片按低帧率走（fps，默认 8 帧 / 秒）：所有动画、连人像本身都一格一格地跳，像手摆的定格动画；入场 / 出场都是一跳一跳的（几格缩放），没有淡入淡出和过渡；
 * - 人像：把头抠出来（抠像层或抠好的照片按脸框裁成一颗头），以嘴为中心左右摇晃（说话时晃得大、停下来轻轻晃）；
 *   mode live = 视频里的头（跟着视频张嘴）/ still = 一张照片只摇晃 / talk2 = 闭嘴、张嘴两张照片按字幕一开一合；
 *   figure body = 全身（大头小身子，白边贴纸，站着一蹦一蹦）；
 * - 大字（beats 里的文字）：头上方一行行蹦出来，每行换一种字体（像素宋体黑 / 粉色毛笔 / 蓝色斜体 / 手写体）；
 * - 素材：@laptop 手绘笔记本电脑屏幕里（头缩小到下面）/ @window 头下面一张窗口卡 / @sticker 网点黑白贴纸带白边 / @photo 歪着贴的拍立得；
 * - #标题 = 一台粉色屏幕的手绘笔记本电脑，屏幕上大字（头先藏起来）；信息卡（%、>、"、=）在头下面，头挪上去；
 * - 字幕在头下面：黑色宋体 + 一圈黄边，每句蹦出来；金色闪粉星星散在空当里，一格一格地闪。
 *
 * 眉头注释不 import 引擎（技能索引自检会把引擎换成桩），元件表照本文件写，改元件时一起改。
 */

import { boolParam, numParam as wnum, strParam as wstr, type MotionParamDef, type MotionValues } from './motionParams'
import { effectFont } from './effectFonts'
import type { Eb3EffectDef, Eb3Painter } from './fxEb3'
import { withCards } from './fxEb3Cards'
import { autoSubMode, trySubFx } from './fxEb3Subs'
import { B, C, I, R, Sel, T, clamp, clamp01, faceRect, frameOf, hash, isMatted, markup, pictOf, sec, timeOf, type Box, type Ctx, type FxItem, type Pict } from './fxWgKit'

const ID = 'fx-eb3-stopmo'
const SLOTS = 6
const slotKey = (k: number): string => (k ? `img${k + 1}` : 'img')
/** 人像照片：路径参数，不是素材位（引擎不往里收上方轨的素材） */
const P = (key: string, label: string): MotionParamDef => ({ ...I(key, label), material: false })
const FRAMES = ['laptop', 'window', 'sticker', 'photo'] as const
type FrameKind = (typeof FRAMES)[number]

export const EB3STOPMO_EFFECT_ASSETS: Eb3EffectDef[] = [
  {
    id: ID,
    name: '定格拼贴（整片：黄色横线便签纸上一颗抠出来的大头以嘴为中心左右摇晃，低帧率一跳一跳的定格动画；大字一行行蹦出来，素材进手绘笔记本电脑 / 窗口卡 / 贴纸 / 拍立得）',
    category: 'eb3',
    durationFrames: 300,
    params: [
      T(
        'beats',
        '编排（「秒 内容」用 | 分隔：文字 = 头上方的大字（/ 分行，**词** 粉色毛笔）；@laptop / @window / @sticker / @photo = 素材进笔记本电脑 / 窗口卡 / 贴纸 / 拍立得（@ = window）；#文字 = 标题卡；!body / !head = 换全身 / 换回大头；信息卡 %93%/说明、>a/b/c、"金句、=左/右）',
        ''
      ),
      T('title', '没写 #文字 时标题卡上的字（/ 换行）', ''),
      T('tag', '标题卡屏幕下面的手写小字', ''),
      Sel('mode', '人像怎么动', 'look', 'live', [
        ['live', '视频里的头（抠像，跟着视频张嘴）'],
        ['still', '一张照片（只摇晃）'],
        ['talk2', '两张照片（闭嘴 / 张嘴按字幕一开一合）']
      ]),
      Sel('figure', '开场是大头还是全身', 'look', 'head', [
        ['head', '大头'],
        ['body', '全身（大头小身子）']
      ]),
      P('head', '人像照片：闭嘴（抠好的透明 PNG）'),
      P('headOpen', '人像照片：张嘴（talk2 用）'),
      T('headFace', '照片里的脸框（x,y,w,h 占图的比例；工具会自动填）', ''),
      T('headOpenFace', '张嘴照片里的脸框（不填 = 和闭嘴那张一样）', ''),
      P('body', '全身照（抠好的透明 PNG；不给就用人像本身）'),
      T('bodyFace', '全身照里的脸框', ''),
      Sel('paper', '纸', 'look', 'legal', [
        ['legal', '黄色横线便签纸'],
        ['note', '白色横线本'],
        ['grid', '方格纸'],
        ['kraft', '牛皮纸']
      ]),
      R('fps', '定格帧率（帧 / 秒）', 'anim', 4, 15, 1, 8),
      R('rock', '摇晃角度（度）', 'anim', 0, 15, 0.5, 6),
      R('boil', '抖动（手摆的定格感）', 'anim', 0, 1, 0.01, 0.5),
      R('headSize', '头多大', 'look', 0.5, 1.5, 0.01, 1),
      Sel('rim', '头的边', 'look', 'none', [
        ['none', '不加'],
        ['white', '白边（贴纸）'],
        ['dashed', '白色虚线圈']
      ]),
      B('mic', '下巴上别一个小麦克风', 'look', true),
      R('stars', '金色闪粉星星几颗', 'look', 0, 8, 1, 4),
      C('ink', '字色', '#141414'),
      C('accent', '强调色（粉色毛笔字）', '#e8508a'),
      C('accent2', '第二强调色（蓝色斜体字）', '#2f6fc0'),
      R('subSize', '字幕字号（占短边）', 'look', 0.03, 0.1, 0.001, 0.072),
      B('subs', '字幕画在头下面（收时间线上的字幕）', 'look', true),
      ...Array.from({ length: SLOTS }, (_, i) => I(slotKey(i), `素材 ${i + 1}（按素材起点，配 @laptop / @window / @sticker / @photo）`)),
      sec(R('hold', '一张素材 / 标题卡 / 一组大字最多停多久', 'anim', 1, 12, 0.1, 4)),
      sec(R('inSec', '开场：头一跳一跳蹦进来', 'anim', 0, 2, 0.01, 0.6))
    ]
  }
]

export const EB3STOPMO_IDS: ReadonlySet<string> = new Set(EB3STOPMO_EFFECT_ASSETS.map((d) => d.id))

type Tools = { values: (i: FxItem) => MotionValues; snapshot: (s: string, w: HTMLCanvasElement) => HTMLCanvasElement | null; image: (p: string) => CanvasImageSource | null }

// ── 定格的「跳」：入场 / 出场按格数走几档缩放（不是连续的缓动） ─────────────────

const IN_STEPS = [0.3, 1.2, 0.9, 1.06, 1]
const OUT_STEPS = [1.08, 0.72, 0.32]
/** 第 k 格（出现后数第几格）的大小；k < 0 还没出来 */
const jumpIn = (k: number): number => (k < 0 ? 0 : (IN_STEPS[k] ?? 1))
/** 离消失还剩 r 格时的大小（r ≥ 3 = 正常） */
const jumpOut = (r: number): number => (r >= OUT_STEPS.length ? 1 : r < 0 ? 0 : OUT_STEPS[OUT_STEPS.length - 1 - r])

// ── 小工具 ────────────────────────────────────────────────────────────

const hasCjk = (s: string): boolean => /[\u3400-\u9fff\uac00-\ud7af\uff00-\uffef]/.test(s)
const mk = (w: number, h: number): HTMLCanvasElement | null => {
  if (typeof document === 'undefined') return null
  const cv = document.createElement('canvas')
  cv.width = Math.max(2, Math.round(w))
  cv.height = Math.max(2, Math.round(h))
  return cv
}
const parseBox = (s: string): Box | null => {
  const a = s.split(',').map((x) => parseFloat(x))
  return a.length === 4 && a.every(Number.isFinite) && a[2] > 0.01 && a[3] > 0.01 ? { x: a[0], y: a[1], w: a[2], h: a[3] } : null
}
const isPng = (p: string): boolean => /\.png(\?|$)/i.test(p) || /^data:image\/png/i.test(p)

/** 透明图里有东西的那一块（源图像素），低分辨率读 alpha */
const boundsMemo = new Map<string, Box | null>()
function alphaBounds(img: CanvasImageSource, iw: number, ih: number, key: string): Box | null {
  if (key && boundsMemo.has(key)) return boundsMemo.get(key) ?? null
  const sw = 96
  const sh = Math.max(8, Math.round((sw * ih) / Math.max(1, iw)))
  const cv = mk(sw, sh)
  const c = cv?.getContext('2d', { willReadFrequently: true })
  let out: Box | null = null
  if (cv && c) {
    try {
      c.drawImage(img, 0, 0, sw, sh)
      const d = c.getImageData(0, 0, sw, sh).data
      let x0 = sw
      let y0 = sh
      let x1 = -1
      let y1 = -1
      for (let y = 0; y < sh; y += 1)
        for (let x = 0; x < sw; x += 1)
          if (d[(y * sw + x) * 4 + 3] > 40) {
            if (x < x0) x0 = x
            if (x > x1) x1 = x
            if (y < y0) y0 = y
            if (y > y1) y1 = y
          }
      // 顶行铺满 = 不是透明图
      if (x1 >= x0 && !(y0 === 0 && x1 - x0 > sw * 0.95 && y1 === sh - 1)) out = { x: (x0 / sw) * iw, y: (y0 / sh) * ih, w: ((x1 - x0 + 1) / sw) * iw, h: ((y1 - y0 + 1) / sh) * ih }
    } catch {
      out = null
    }
  }
  if (key) {
    if (boundsMemo.size > 40) boundsMemo.clear()
    boundsMemo.set(key, out)
  }
  return out
}

/** 白边贴纸：把剪影往一圈方向挪一点涂成 color 叠在下面 */
function rimmed(src: HTMLCanvasElement, px: number, color: string): HTMLCanvasElement | null {
  const pad = Math.ceil(px) + 2
  const out = mk(src.width + pad * 2, src.height + pad * 2)
  const tint = mk(src.width, src.height)
  const g = out?.getContext('2d')
  const tg = tint?.getContext('2d')
  if (!out || !g || !tint || !tg) return null
  tg.drawImage(src, 0, 0)
  tg.globalCompositeOperation = 'source-in'
  tg.fillStyle = color
  tg.fillRect(0, 0, tint.width, tint.height)
  for (let i = 0; i < 16; i += 1) {
    const a = (i / 16) * Math.PI * 2
    g.drawImage(tint, pad + Math.cos(a) * px, pad + Math.sin(a) * px)
  }
  g.drawImage(src, pad, pad)
  return out
}

/** 嘴：按字幕一个字一个音节一张一合（标点闭嘴，一句最后 8% 闭上），0..1 */
const PUNCT = /[\s，,。.！!？?、；;：:…“”"'‘’（）()《》—\-]/
function mouthOf(sub: string, subT: number, subD: number): number {
  const chars = Array.from(sub)
  if (!chars.length) return 0
  const talk = subD * 0.92
  if (subT >= talk) return 0
  const per = talk / chars.length
  const i = Math.min(chars.length - 1, Math.floor(subT / per))
  if (PUNCT.test(chars[i])) return 0
  return Math.sin(Math.PI * clamp01((subT - i * per) / per))
}

// ── 纸 ───────────────────────────────────────────────────────────────

let paperMemo: { key: string; cv: HTMLCanvasElement } | null = null
function paperOf(kind: string, W: number, H: number, land: boolean): HTMLCanvasElement | null {
  const key = `${kind}:${W}x${H}`
  if (paperMemo?.key === key) return paperMemo.cv
  const cv = mk(W, H)
  const g = cv?.getContext('2d')
  if (!cv || !g) return null
  const S = Math.min(W, H)
  const base = kind === 'note' ? '#faf8f1' : kind === 'grid' ? '#f7f5ee' : kind === 'kraft' ? '#c9a77c' : '#f6e9a6'
  g.fillStyle = base
  g.fillRect(0, 0, W, H)
  // 纸上深浅不匀的几团
  for (let i = 0; i < 70; i += 1) {
    const x = hash(i * 3.1 + 1) * W
    const y = hash(i * 5.7 + 2) * H
    const r = S * (0.05 + hash(i * 1.9) * 0.18)
    const gr = g.createRadialGradient(x, y, 0, x, y, r)
    const dark = hash(i * 9.3) > 0.5
    gr.addColorStop(0, dark ? 'rgba(120,90,20,0.05)' : 'rgba(255,255,240,0.09)')
    gr.addColorStop(1, 'rgba(0,0,0,0)')
    g.fillStyle = gr
    g.fillRect(x - r, y - r, r * 2, r * 2)
  }
  // 细纤维 / 颗粒
  for (let i = 0; i < 2600; i += 1) {
    g.fillStyle = hash(i * 7.77) > 0.5 ? 'rgba(90,70,30,0.06)' : 'rgba(255,255,255,0.08)'
    g.fillRect(hash(i * 2.13) * W, hash(i * 4.71) * H, S * 0.0022, S * 0.0022)
  }
  if (kind === 'legal' || kind === 'note') {
    const gap = (land ? H : W) * (land ? 0.075 : 0.067)
    g.strokeStyle = kind === 'legal' ? 'rgba(110,140,118,0.55)' : 'rgba(90,130,205,0.42)'
    g.lineWidth = Math.max(1, S * 0.0024)
    for (let y = H * 0.1; y < H; y += gap) {
      g.beginPath()
      g.moveTo(0, y)
      g.lineTo(W, y)
      g.stroke()
    }
    const mx = land ? W * 0.12 : W * 0.19
    g.strokeStyle = 'rgba(200,62,62,0.72)'
    g.lineWidth = Math.max(1, S * 0.0022)
    for (const dx of [0, S * 0.006]) {
      g.beginPath()
      g.moveTo(mx + dx, 0)
      g.lineTo(mx + dx, H)
      g.stroke()
    }
  } else if (kind === 'grid') {
    const gap = S * 0.045
    g.strokeStyle = 'rgba(100,150,200,0.28)'
    g.lineWidth = Math.max(1, S * 0.0016)
    for (let x = 0; x < W; x += gap) {
      g.beginPath()
      g.moveTo(x, 0)
      g.lineTo(x, H)
      g.stroke()
    }
    for (let y = 0; y < H; y += gap) {
      g.beginPath()
      g.moveTo(0, y)
      g.lineTo(W, y)
      g.stroke()
    }
  }
  // 四角压暗一点
  const vg = g.createRadialGradient(W / 2, H / 2, S * 0.4, W / 2, H / 2, Math.hypot(W, H) * 0.62)
  vg.addColorStop(0, 'rgba(0,0,0,0)')
  vg.addColorStop(1, 'rgba(80,60,10,0.12)')
  g.fillStyle = vg
  g.fillRect(0, 0, W, H)
  paperMemo = { key, cv }
  return cv
}

// ── 金色闪粉星星 ──────────────────────────────────────────────────────

let starMemo: HTMLCanvasElement | null = null
function starSprite(): HTMLCanvasElement | null {
  if (starMemo) return starMemo
  const R0 = 64
  const cv = mk(R0 * 2, R0 * 2)
  const g = cv?.getContext('2d')
  if (!cv || !g) return null
  const path = new Path2D()
  for (let i = 0; i < 10; i += 1) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5
    const r = i % 2 ? R0 * 0.42 : R0 * 0.96
    const x = R0 + Math.cos(a) * r
    const y = R0 + Math.sin(a) * r
    if (i) path.lineTo(x, y)
    else path.moveTo(x, y)
  }
  path.closePath()
  g.save()
  g.clip(path)
  const gr = g.createRadialGradient(R0 * 0.8, R0 * 0.7, 0, R0, R0, R0)
  gr.addColorStop(0, '#f8e27a')
  gr.addColorStop(0.6, '#d6a93a')
  gr.addColorStop(1, '#a8781e')
  g.fillStyle = gr
  g.fillRect(0, 0, R0 * 2, R0 * 2)
  // 闪粉：一粒粒亮 / 暗的点
  for (let i = 0; i < 420; i += 1) {
    const v = hash(i * 3.7)
    g.fillStyle = v > 0.7 ? 'rgba(255,250,210,0.9)' : v > 0.4 ? 'rgba(120,80,10,0.5)' : 'rgba(250,215,110,0.8)'
    g.fillRect(hash(i * 1.3) * R0 * 2, hash(i * 2.9) * R0 * 2, 2.4, 2.4)
  }
  g.restore()
  starMemo = cv
  return cv
}

// ── 版面 ─────────────────────────────────────────────────────────────

type Scene = 'talk' | 'card' | 'title' | FrameKind
type Lay = {
  /** 头：中心、宽（头那一块的宽，含头发） */
  head: { cx: number; cy: number; hw: number } | null
  /** 全身：脚底中点、身高 */
  body: { cx: number; foot: number; h: number } | null
  words: Box
  sub: Box
  /** 素材 / 标题卡 / 信息卡那一块 */
  mat: Box | null
}
/** 头那一块的高 / 宽（裁头用的椭圆是脸宽 1.0、脸高 0.9 的半径，脸高 ≈ 1.25 脸宽） */
const HEAD_AR = 1.12

function layoutOf(scene: Scene, body: boolean, W: number, H: number, S: number, land: boolean, hs: number): Lay {
  const hb = (cx: number, cy: number, hw: number) => ({ cx, cy, hw: hw * hs })
  if (!land) {
    if (scene === 'title') return { head: null, body: null, words: { x: W * 0.08, y: H * 0.08, w: W * 0.84, h: H * 0.16 }, sub: { x: W * 0.06, y: H * 0.84, w: W * 0.88, h: H * 0.1 }, mat: { x: W * 0.04, y: H * 0.3, w: W * 0.92, h: W * 0.92 * 0.8 } }
    if (body && scene === 'talk') return { head: null, body: { cx: W / 2, foot: H * 0.95, h: H * 0.6 }, words: { x: W * 0.08, y: H * 0.07, w: W * 0.84, h: H * 0.17 }, sub: { x: W * 0.06, y: H * 0.245, w: W * 0.88, h: H * 0.08 }, mat: null }
    if (scene === 'laptop') {
      const m: Box = { x: -W * 0.02, y: H * 0.17, w: W * 1.04, h: W * 1.04 * 0.74 }
      const hw = Math.min(W * 0.34, H * 0.19) * hs
      const cy = Math.min(H * 0.8, m.y + m.h * 0.86 + hw * HEAD_AR * 0.4)
      return { head: { cx: W / 2, cy, hw }, body: null, words: { x: W * 0.06, y: H * 0.03, w: W * 0.88, h: m.y - H * 0.04 }, sub: { x: W * 0.06, y: cy + (hw * HEAD_AR) / 2, w: W * 0.88, h: H * 0.09 }, mat: m }
    }
    if (scene === 'window' || scene === 'card') {
      const hw = Math.min(W * 0.44, H * 0.24) * hs
      const cy = H * 0.34
      const hh = hw * HEAD_AR
      const sub: Box = { x: W * 0.06, y: cy + hh / 2, w: W * 0.88, h: H * 0.08 }
      return { head: { cx: W / 2, cy, hw }, body: null, words: { x: W * 0.06, y: H * 0.05, w: W * 0.88, h: cy - hh / 2 - H * 0.06 }, sub, mat: { x: W * 0.07, y: sub.y + sub.h + S * 0.01, w: W * 0.86, h: H * 0.95 - (sub.y + sub.h + S * 0.01) } }
    }
    if (scene === 'sticker') {
      const hw = W * 0.32 * hs
      return { head: hb(W * 0.27, H * 0.79, W * 0.32), body: null, words: { x: W * 0.06, y: H * 0.1, w: W * 0.88, h: H * 0.2 }, sub: { x: W * 0.27 + hw * 0.55, y: H * 0.74, w: W * 0.94 - (W * 0.27 + hw * 0.55), h: H * 0.1 }, mat: { x: W * 0.2, y: H * 0.32, w: W * 0.6, h: H * 0.34 } }
    }
    if (scene === 'photo') {
      const hw = W * 0.32 * hs
      return { head: hb(W * 0.73, H * 0.8, W * 0.32), body: null, words: { x: W * 0.06, y: H * 0.04, w: W * 0.88, h: H * 0.13 }, sub: { x: W * 0.04, y: H * 0.8, w: W * 0.73 - hw * 0.55 - W * 0.04, h: H * 0.1 }, mat: { x: W * 0.1, y: H * 0.18, w: W * 0.8, h: H * 0.5 } }
    }
    const hw = Math.min(W * 0.6, H * 0.34) * hs
    const cy = H * 0.55
    const hh = hw * HEAD_AR
    return { head: { cx: W / 2, cy, hw }, body: null, words: { x: W * 0.07, y: H * 0.16, w: W * 0.86, h: cy - hh / 2 - H * 0.16 - S * 0.01 }, sub: { x: W * 0.05, y: cy + hh / 2 + S * 0.005, w: W * 0.9, h: H * 0.13 }, mat: null }
  }
  // 横屏：内容在左、头在右；大字 / 字幕跟着头
  if (scene === 'title') return { head: null, body: null, words: { x: W * 0.1, y: H * 0.02, w: W * 0.8, h: H * 0.1 }, sub: { x: W * 0.1, y: H * 0.86, w: W * 0.8, h: H * 0.12 }, mat: { x: W / 2 - H * 0.6, y: H * 0.06, w: H * 1.2, h: H * 0.8 } }
  if (body && scene === 'talk') return { head: null, body: { cx: W * 0.3, foot: H * 0.98, h: H * 0.9 }, words: { x: W * 0.5, y: H * 0.12, w: W * 0.45, h: H * 0.42 }, sub: { x: W * 0.5, y: H * 0.6, w: W * 0.45, h: H * 0.2 }, mat: null }
  if (scene === 'talk') {
    const hw = Math.min(H * 0.5, W * 0.3) * hs
    const cy = H * 0.56
    const hh = hw * HEAD_AR
    return { head: { cx: W / 2, cy, hw }, body: null, words: { x: W * 0.1, y: H * 0.03, w: W * 0.8, h: cy - hh / 2 - H * 0.04 }, sub: { x: W * 0.08, y: cy + hh / 2, w: W * 0.84, h: H - (cy + hh / 2) - H * 0.01 }, mat: null }
  }
  if (scene === 'card') {
    const hw = H * 0.42 * hs
    const cy = H * 0.52
    const hh = hw * HEAD_AR
    return { head: { cx: W * 0.25, cy, hw }, body: null, words: { x: W * 0.03, y: H * 0.02, w: W * 0.44, h: cy - hh / 2 - H * 0.03 }, sub: { x: W * 0.03, y: cy + hh / 2, w: W * 0.44, h: H * 0.98 - (cy + hh / 2) }, mat: { x: W * 0.5, y: H * 0.12, w: W * 0.46, h: H * 0.76 } }
  }
  const hw = H * 0.36 * hs
  const cx = W * 0.8
  const cy = H * 0.5
  const hh = hw * HEAD_AR
  const mat: Box =
    scene === 'laptop'
      ? { x: W * 0.03, y: H * 0.08, w: Math.min(W * 0.6, H * 1.15), h: Math.min(W * 0.6, H * 1.15) * 0.74 }
      : scene === 'sticker'
        ? { x: W * 0.14, y: H * 0.16, w: H * 0.68, h: H * 0.68 }
        : scene === 'photo'
          ? { x: W * 0.08, y: H * 0.08, w: H * 0.76, h: H * 0.84 }
          : { x: W * 0.04, y: H * 0.14, w: W * 0.58, h: H * 0.72 }
  return { head: { cx, cy, hw }, body: null, words: { x: W * 0.64, y: H * 0.03, w: W * 0.34, h: cy - hh / 2 - H * 0.04 }, sub: { x: W * 0.64, y: cy + hh / 2, w: W * 0.34, h: H * 0.98 - (cy + hh / 2) }, mat }
}

// ── 编排（beats）──────────────────────────────────────────────────────

type Row = { t: number; body: string }
type SceneEv = { t: number; end: number; kind: 'mat'; frame: FrameKind; slot: number } | { t: number; end: number; kind: 'title'; text: string }
type WordEv = { t: number; end: number; text: string; idx: number }
type Plan = { scenes: SceneEv[]; words: WordEv[]; figs: Array<{ t: number; body: boolean }> }

const planMemo = new Map<string, Plan>()
function planOf(v: MotionValues, dur: number, hold: number, slotsOn: boolean[]): Plan {
  const raw = wstr(v, 'beats', '')
  const matAt = wstr(v, '__materialAt', '')
  const key = `${raw}#${matAt}#${dur}#${hold}#${slotsOn.join('')}`
  const hit = planMemo.get(key)
  if (hit) return hit
  const rows: Row[] = []
  for (const part of raw.split('|')) {
    const m = part.trim().match(/^(\d+(?:\.\d+)?)\s*(.+)$/)
    if (m) rows.push({ t: parseFloat(m[1]), body: m[2].trim() })
  }
  rows.sort((a, b) => a.t - b.t)
  const at = matAt.split(',').map((s) => (s.trim() ? parseFloat(s) : Number.NaN))
  const order = Array.from({ length: SLOTS }, (_, k) => k).filter((k) => slotsOn[k] && Number.isFinite(at[k])).sort((a, b) => at[a] - at[b])
  const scenes: SceneEv[] = []
  const words: WordEv[] = []
  const figs: Array<{ t: number; body: boolean }> = []
  let mi = 0
  let wi = 0
  for (const r of rows) {
    if (r.body.startsWith('@')) {
      const f = r.body.slice(1).trim().toLowerCase()
      scenes.push({ t: r.t, end: 0, kind: 'mat', frame: (FRAMES as readonly string[]).includes(f) ? (f as FrameKind) : 'window', slot: order[mi] ?? -1 })
      mi += 1
    } else if (r.body.startsWith('#') || r.body.startsWith('＃')) scenes.push({ t: r.t, end: 0, kind: 'title', text: r.body.slice(1).trim() })
    else if (r.body.startsWith('!')) figs.push({ t: r.t, body: /body|全身/i.test(r.body) })
    else words.push({ t: r.t, end: 0, text: r.body, idx: wi++ })
  }
  // 没写 @ 的素材：按起点自动出，框轮着换
  if (!scenes.some((s) => s.kind === 'mat')) {
    order.forEach((k, i) => scenes.push({ t: Math.max(0, at[k]), end: 0, kind: 'mat', frame: (['window', 'laptop', 'photo', 'sticker'] as const)[i % 4], slot: k }))
  }
  scenes.sort((a, b) => a.t - b.t)
  scenes.forEach((s, i) => (s.end = Math.min(s.t + hold, scenes[i + 1]?.t ?? Infinity, dur)))
  // 标题卡上不放大字：大字到下一行 / 下一个场景为止，最多 hold + 1 秒
  words.forEach((w, i) => (w.end = Math.min(w.t + hold + 1, words[i + 1]?.t ?? Infinity, dur, scenes.find((s) => s.t > w.t + 0.3 && s.kind === 'title')?.t ?? Infinity)))
  const plan = { scenes, words, figs }
  if (planMemo.size > 30) planMemo.clear()
  planMemo.set(key, plan)
  return plan
}

// ── 人像（裁头 / 全身），每一格只做一次 ──────────────────────────────

type Src = { img: CanvasImageSource; iw: number; ih: number; face: Box; alpha: boolean; key: string }
type HeadSprite = { cv: HTMLCanvasElement; k: number; x0: number; y0: number; face: Box; rx: number; ry: number }

const spriteMemo = new Map<string, { n: number; sp: HeadSprite | null; body?: HTMLCanvasElement | null; bodyK?: number; bodyBox?: Box }>()

// Replacing a photo can reuse its path. Keep its identity separate without
// holding the image itself alive. Video frames remain quantised per clip.
const photoIds = new WeakMap<object, number>()
let nextPhotoId = 0
function photoKey(path: string, image: CanvasImageSource): string {
  let id = photoIds.get(image)
  if (id === undefined) photoIds.set(image, id = ++nextPhotoId)
  return path + ':' + id
}

function rememberSprite(key: string, value: NonNullable<ReturnType<typeof spriteMemo.get>>) {
  if (spriteMemo.size >= 16 && !spriteMemo.has(key)) {
    const oldest = spriteMemo.keys().next().value
    if (oldest !== undefined) spriteMemo.delete(oldest)
  }
  spriteMemo.set(key, value)
}

/** 按脸框把头裁成一颗：椭圆（脸宽 1.0、脸高 0.9 的半径，中心在脸高 0.4），透明图里外面本来就是透明的 */
function headSprite(src: Src, rim: string, S: number): HeadSprite | null {
  const f = src.face
  const rx = f.w * 1.0
  const ry = f.h * 0.9
  const cx = f.x + f.w / 2
  const cy = f.y + f.h * 0.4
  const x0 = cx - rx
  const y0 = cy - ry
  const k = Math.min(1, 640 / (rx * 2))
  const cv = mk(rx * 2 * k, ry * 2 * k)
  const g = cv?.getContext('2d')
  if (!cv || !g) return null
  g.save()
  g.beginPath()
  g.ellipse(cv.width / 2, cv.height / 2, cv.width / 2, cv.height / 2, 0, 0, Math.PI * 2)
  g.clip()
  g.drawImage(src.img, x0, y0, rx * 2, ry * 2, 0, 0, cv.width, cv.height)
  g.restore()
  // 不是透明图（没抠像）：椭圆剪下来的照片，加一圈白边才像剪下来贴上去的
  const want = rim === 'white' || !src.alpha
  // 白边宽：头在画面上大约占短边一半，边宽 ≈ 短边 0.8% ≈ 头宽 1.6%
  void S
  const out = want ? rimmed(cv, Math.max(3, cv.width * 0.018), '#ffffff') : cv
  const pad = out && out !== cv ? (out.width - cv.width) / 2 : 0
  return out ? { cv: out, k, x0: x0 - pad / k, y0: y0 - pad / k, face: f, rx, ry } : null
}

/** 全身：脸下巴往下那一截身子（大头另外画），白边贴纸 */
function bodySprite(src: Src): { cv: HTMLCanvasElement; k: number; box: Box } | null {
  const b = alphaBounds(src.img, src.iw, src.ih, src.key.startsWith('live:') ? '' : src.key)
  if (!b) return null
  const neck = src.face.y + src.face.h * 0.95
  const box: Box = { x: b.x, y: neck, w: b.w, h: b.y + b.h - neck }
  if (box.h < 4 || box.w < 4) return null
  const k = Math.min(1, 900 / Math.max(box.w, box.h))
  const cv = mk(box.w * k, box.h * k)
  const g = cv?.getContext('2d')
  if (!cv || !g) return null
  g.drawImage(src.img, box.x, box.y, box.w, box.h, 0, 0, cv.width, cv.height)
  const out = rimmed(cv, Math.max(4, cv.width * 0.018), '#ffffff')
  if (!out) return null
  const pad = (out.width - cv.width) / 2
  return { cv: out, k, box: { x: box.x - pad / k, y: box.y - pad / k, w: out.width / k, h: out.height / k } }
}

/** 小麦克风（毛茸茸的防风罩 + 黑色机身），原点在机身中心，size = 宽 */
function drawMic(g: Ctx, size: number, n: number): void {
  const w = size
  g.save()
  g.fillStyle = '#1b1b1d'
  g.beginPath()
  g.roundRect(-w * 0.36, -w * 0.05, w * 0.72, w * 0.62, w * 0.14)
  g.fill()
  g.fillStyle = 'rgba(255,255,255,0.75)'
  g.font = `900 ${Math.round(w * 0.16)}px sans-serif`
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.fillText('dji', 0, w * 0.27)
  // 防风毛：一团灰白的短毛
  for (let i = 0; i < 70; i += 1) {
    const a = hash(i * 1.7 + n * 0.01) * Math.PI * 2
    const r = w * 0.34 * Math.sqrt(hash(i * 3.3))
    const x = Math.cos(a) * r
    const y = -w * 0.18 + Math.sin(a) * r * 0.85
    g.strokeStyle = hash(i * 5.1) > 0.5 ? '#bdbdbd' : '#ececec'
    g.lineWidth = Math.max(1, w * 0.03)
    g.beginPath()
    g.moveTo(x, y)
    g.lineTo(x + Math.cos(a) * w * 0.08, y + Math.sin(a) * w * 0.08)
    g.stroke()
  }
  g.restore()
}

// ── 字 ────────────────────────────────────────────────────────────────

type Look = { cjk: string; lat: string; color: 'ink' | 'accent' | 'accent2'; skew?: number; tilt?: number; pixel?: boolean }
/** 每行换一种：像素宋体黑 / 粉色毛笔 / 蓝色斜体 / 手写体 */
const LOOKS: Look[] = [
  { cjk: 'serif', lat: 'fraunces', color: 'ink', pixel: true },
  { cjk: 'longcang', lat: 'luckiest', color: 'accent', tilt: -0.04 },
  { cjk: 'serif', lat: 'fraunces', color: 'accent2', skew: -0.22 },
  { cjk: 'marker', lat: 'poppins', color: 'ink' }
]
const ACCENT_LOOK: Look = { cjk: 'longcang', lat: 'luckiest', color: 'accent' }

/** 像素字：先在小画布上写，再不平滑地放大（参考里那种锯齿边的粗宋体） */
let pixCv: HTMLCanvasElement | null = null
function pixelText(g: Ctx, text: string, font: string, f: number, x: number, y: number, color: string): void {
  const q = 0.32
  g.save()
  g.font = font
  const w = g.measureText(text).width
  g.restore()
  pixCv ??= mk(8, 8)
  if (!pixCv) return
  const cw = Math.ceil(w * q) + 4
  const ch = Math.ceil(f * 1.4 * q) + 4
  if (pixCv.width < cw || pixCv.height < ch) {
    pixCv.width = Math.max(pixCv.width, cw)
    pixCv.height = Math.max(pixCv.height, ch)
  }
  const pc = pixCv.getContext('2d')
  if (!pc) return
  pc.clearRect(0, 0, pixCv.width, pixCv.height)
  pc.font = font.replace(/(\d+)px/, (_, n: string) => `${Math.max(4, Math.round(parseFloat(n) * q))}px`)
  pc.fillStyle = color
  pc.textAlign = 'left'
  pc.textBaseline = 'middle'
  pc.fillText(text, 2, ch / 2)
  g.save()
  g.imageSmoothingEnabled = false
  g.drawImage(pixCv, 0, 0, cw, ch, x - 2 / q, y - ch / 2 / q, cw / q, ch / q)
  g.restore()
}

// ── 素材框 ────────────────────────────────────────────────────────────

/** 按比例铺满 b（裁掉多的） */
function cover(g: Ctx, p: Pict, b: Box): void {
  const s = Math.max(b.w / p.iw, b.h / p.ih)
  g.drawImage(p.img, b.x + (b.w - p.iw * s) / 2, b.y + (b.h - p.ih * s) / 2, p.iw * s, p.ih * s)
}
/** 铅笔勾两遍的线（每格抖一点） */
function sketchRect(g: Ctx, b: Box, r: number, n: number, seed: number, S: number, color = '#3a3a3e'): void {
  g.save()
  g.strokeStyle = color
  for (let pass = 0; pass < 2; pass += 1) {
    const j = (q: number): number => (hash(n * 3.1 + seed + q + pass * 17) - 0.5) * S * 0.004
    g.lineWidth = Math.max(1, S * (pass ? 0.0018 : 0.003))
    g.beginPath()
    g.roundRect(b.x + j(1), b.y + j(2), b.w + j(3), b.h + j(4), r)
    g.stroke()
  }
  g.restore()
}

/** 手绘笔记本电脑：屏幕里 fill(screen)；tilt 是整台转一点 */
function drawLaptop(g: Ctx, b: Box, S: number, n: number, screen: (sb: Box) => void, pink: boolean): void {
  const lidH = b.h * 0.68
  const lid: Box = { x: b.x + b.w * 0.05, y: b.y, w: b.w * 0.9, h: lidH }
  const r = S * 0.03
  g.save()
  g.shadowColor = 'rgba(60,50,20,0.25)'
  g.shadowBlur = S * 0.03
  g.shadowOffsetY = S * 0.01
  g.fillStyle = '#cfd2d8'
  g.beginPath()
  g.roundRect(lid.x, lid.y, lid.w, lid.h, r)
  g.fill()
  g.restore()
  // 铅笔排线
  g.save()
  g.beginPath()
  g.roundRect(lid.x, lid.y, lid.w, lid.h, r)
  g.clip()
  g.strokeStyle = 'rgba(90,92,100,0.16)'
  g.lineWidth = Math.max(1, S * 0.0015)
  for (let x = lid.x - lid.h; x < lid.x + lid.w; x += S * 0.014) {
    g.beginPath()
    g.moveTo(x, lid.y + lid.h)
    g.lineTo(x + lid.h, lid.y)
    g.stroke()
  }
  g.restore()
  sketchRect(g, lid, r, n, 1, S)
  const sb: Box = { x: lid.x + lid.w * 0.07, y: lid.y + lid.h * 0.08, w: lid.w * 0.86, h: lid.h * 0.8 }
  g.save()
  g.beginPath()
  g.roundRect(sb.x, sb.y, sb.w, sb.h, S * 0.008)
  g.clip()
  if (pink) {
    g.fillStyle = '#f2b7c4'
    g.fillRect(sb.x, sb.y, sb.w, sb.h)
    // 蜡笔涂出来的纹
    g.strokeStyle = 'rgba(255,255,255,0.22)'
    g.lineWidth = Math.max(1, S * 0.004)
    for (let i = 0; i < 40; i += 1) {
      const y = sb.y + hash(i * 2.3) * sb.h
      g.beginPath()
      g.moveTo(sb.x, y)
      g.lineTo(sb.x + sb.w, y + (hash(i * 4.1) - 0.5) * sb.h * 0.2)
      g.stroke()
    }
  } else {
    g.fillStyle = '#1d1f24'
    g.fillRect(sb.x, sb.y, sb.w, sb.h)
  }
  screen(sb)
  g.restore()
  sketchRect(g, sb, S * 0.008, n, 2, S)
  // 底座：梯形 + 键盘格 + 触控板
  const by = lid.y + lid.h
  const bh = b.h - lidH
  g.save()
  g.fillStyle = '#dadde2'
  g.beginPath()
  g.moveTo(lid.x, by)
  g.lineTo(lid.x + lid.w, by)
  g.lineTo(b.x + b.w, by + bh)
  g.lineTo(b.x, by + bh)
  g.closePath()
  g.fill()
  g.strokeStyle = '#3a3a3e'
  g.lineWidth = Math.max(1, S * 0.003)
  g.stroke()
  const rows = 4
  const cols = 13
  for (let rr = 0; rr < rows; rr += 1) {
    const yy = by + bh * (0.1 + rr * 0.15)
    const inset = (b.w * 0.05 * (rows - rr)) / rows
    const x0 = lid.x + inset * 0.3 + b.w * 0.04
    const wRow = lid.w - inset * 0.6 - b.w * 0.08 + (b.w - lid.w) * (rr / rows)
    const kw = wRow / cols
    for (let c = 0; c < cols; c += 1) {
      g.strokeStyle = 'rgba(60,60,66,0.55)'
      g.lineWidth = Math.max(1, S * 0.0015)
      g.strokeRect(x0 + c * kw - (b.w - lid.w) * 0.5 * (rr / rows) + kw * 0.1, yy, kw * 0.8, bh * 0.11)
    }
  }
  g.strokeRect(b.x + b.w * 0.42, by + bh * 0.72, b.w * 0.16, bh * 0.2)
  g.restore()
  // 贴纸：一颗小心、一颗小星
  g.save()
  g.fillStyle = '#5fc2c8'
  const hx = lid.x + lid.w * 0.9
  const hy = lid.y + lid.h * 0.92
  const hs2 = S * 0.018
  g.beginPath()
  g.moveTo(hx, hy + hs2 * 0.6)
  g.bezierCurveTo(hx - hs2, hy - hs2 * 0.2, hx - hs2 * 0.4, hy - hs2, hx, hy - hs2 * 0.3)
  g.bezierCurveTo(hx + hs2 * 0.4, hy - hs2, hx + hs2, hy - hs2 * 0.2, hx, hy + hs2 * 0.6)
  g.fill()
  g.restore()
}

/** 窗口卡：深色圆角卡 + 三个圆点的标题栏 */
function drawWindow(g: Ctx, b: Box, S: number, p: Pict | null): void {
  const r = S * 0.03
  g.save()
  g.shadowColor = 'rgba(40,30,0,0.3)'
  g.shadowBlur = S * 0.03
  g.shadowOffsetY = S * 0.012
  g.fillStyle = '#26272b'
  g.beginPath()
  g.roundRect(b.x, b.y, b.w, b.h, r)
  g.fill()
  g.restore()
  const bar = Math.min(b.h * 0.14, S * 0.06)
    ;['#ff5f57', '#febc2e', '#28c840'].forEach((c, i) => {
      g.fillStyle = c
      g.beginPath()
      g.arc(b.x + bar * (0.7 + i * 0.55), b.y + bar / 2, bar * 0.17, 0, Math.PI * 2)
      g.fill()
    })
  const inner: Box = { x: b.x + S * 0.012, y: b.y + bar, w: b.w - S * 0.024, h: b.h - bar - S * 0.012 }
  g.save()
  g.beginPath()
  g.roundRect(inner.x, inner.y, inner.w, inner.h, r * 0.6)
  g.clip()
  g.fillStyle = '#3a3b40'
  g.fillRect(inner.x, inner.y, inner.w, inner.h)
  if (p) cover(g, p, inner)
  g.restore()
}

/** 拍立得：白框（下边宽）+ 两条胶带 */
function drawPhoto(g: Ctx, b: Box, S: number, p: Pict | null): void {
  const ar = p ? clamp(p.iw / p.ih, 0.6, 1.8) : 1
  const padX = b.w * 0.05
  let w = b.w
  let ph = (w - padX * 2) / ar
  let h = ph + padX + b.w * 0.16
  if (h > b.h) {
    const s = b.h / h
    w *= s
    ph *= s
    h = b.h
  }
  const x = b.x + (b.w - w) / 2
  const y = b.y + (b.h - h) / 2
  const px = w * 0.05
  g.save()
  g.shadowColor = 'rgba(40,30,0,0.28)'
  g.shadowBlur = S * 0.025
  g.shadowOffsetY = S * 0.01
  g.fillStyle = '#fbfaf6'
  g.fillRect(x, y, w, h)
  g.restore()
  g.save()
  g.fillStyle = '#2b2b2b'
  g.fillRect(x + px, y + px, w - px * 2, ph)
  if (p) {
    g.beginPath()
    g.rect(x + px, y + px, w - px * 2, ph)
    g.clip()
    cover(g, p, { x: x + px, y: y + px, w: w - px * 2, h: ph })
  }
  g.restore()
  // 胶带
  g.fillStyle = 'rgba(236,222,180,0.75)'
  for (const [tx, a] of [
    [x + w * 0.12, -0.5],
    [x + w * 0.88, 0.5]
  ] as const) {
    g.save()
    g.translate(tx, y)
    g.rotate(a)
    g.fillRect(-S * 0.06, -S * 0.016, S * 0.12, S * 0.032)
    g.restore()
  }
}

/** 网点黑白贴纸：素材缩小读灰度，按亮度画黑点，外面一圈白边 */
const stickerMemo = new Map<string, HTMLCanvasElement | null>()
function stickerOf(p: Pict, size: number, key: string): HTMLCanvasElement | null {
  const hit = stickerMemo.get(key)
  if (hit !== undefined) return hit
  const cols = 64
  const ar = clamp(p.iw / p.ih, 0.6, 1.7)
  const rows = Math.round(cols / ar)
  const probe = mk(cols, rows)
  const pc = probe?.getContext('2d', { willReadFrequently: true })
  const w = Math.round(size)
  const h = Math.round(size / ar)
  const cv = mk(w, h)
  const g = cv?.getContext('2d')
  let out: HTMLCanvasElement | null = null
  if (probe && pc && cv && g) {
    try {
      cover(pc, p, { x: 0, y: 0, w: cols, h: rows })
      const d = pc.getImageData(0, 0, cols, rows).data
      // 自动拉开亮度（暗的素材不会印成一整块黑）
      // 用 5%/95% 分位拉伸（夜景里几盏亮灯不会把范围撑开），再按中位数做伽马，让中间调落在半灰
      const ls: number[] = []
      for (let i = 0; i < d.length; i += 4) ls.push((d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11) / 255)
      const sorted = ls.slice().sort((a, b) => a - b)
      const at = (q: number) => sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))] ?? 0
      const lo = at(0.05)
      const span = Math.max(0.12, at(0.95) - lo)
      const mid = clamp((at(0.5) - lo) / span, 0.08, 0.92)
      const gam = Math.log(0.55) / Math.log(mid)
      const tone = (l: number) => Math.pow(clamp01((l - lo) / span), gam)
      // 剪成一块圆角、边上有点不齐的形状
      const path = new Path2D()
      const steps = 40
      for (let i = 0; i <= steps; i += 1) {
        const a = (i / steps) * Math.PI * 2
        const rr = 0.47 + (hash(i * 7.1) - 0.5) * 0.035
        const sx = Math.cos(a)
        const sy = Math.sin(a)
        // 圆角方块：超椭圆
        const ex = Math.sign(sx) * Math.pow(Math.abs(sx), 0.45)
        const ey = Math.sign(sy) * Math.pow(Math.abs(sy), 0.45)
        const X = w / 2 + ex * w * rr
        const Y = h / 2 + ey * h * rr
        if (i) path.lineTo(X, Y)
        else path.moveTo(X, Y)
      }
      path.closePath()
      g.save()
      g.clip(path)
      g.fillStyle = '#f4f4f2'
      g.fillRect(0, 0, w, h)
      g.fillStyle = '#151515'
      const cw = w / cols
      const ch = h / rows
      for (let y = 0; y < rows; y += 1)
        for (let x = 0; x < cols; x += 1) {
          const i = (y * cols + x) * 4
          const lum = tone(ls[i / 4] ?? 0)
          const r = Math.min(cw, ch) * 0.54 * Math.sqrt(clamp01(1 - lum))
          if (r < 0.35) continue
          g.beginPath()
          g.arc((x + 0.5) * cw + (y % 2 ? cw / 2 : 0), (y + 0.5) * ch, r, 0, Math.PI * 2)
          g.fill()
        }
      g.restore()
      out = rimmed(cv, Math.max(4, size * 0.03), '#ffffff')
    } catch {
      out = null
    }
  }
  if (stickerMemo.size > 24) stickerMemo.clear()
  stickerMemo.set(key, out)
  return out
}

// 素材最后一帧留着（素材片段结束 / 帧没解出来时还有图）
let frameCache = new Map<string, { cv: HTMLCanvasElement; n: number }>()
function stillOf(path: string, p: Pict, n: number): Pict {
  const hit = frameCache.get(path)
  if (hit && hit.n === n) return { img: hit.cv, iw: hit.cv.width, ih: hit.cv.height }
  if (!hit && frameCache.size > 24) frameCache = new Map()
  const s = Math.min(1, 900 / Math.max(p.iw, p.ih))
  const cv = hit?.cv ?? mk(p.iw * s, p.ih * s)
  if (!cv) return p
  cv.width = Math.max(2, Math.round(p.iw * s))
  cv.height = Math.max(2, Math.round(p.ih * s))
  cv.getContext('2d')?.drawImage(p.img, 0, 0, cv.width, cv.height)
  frameCache.set(path, { cv, n })
  return { img: cv, iw: cv.width, ih: cv.height }
}

// ── fx-eb3-stopmo ────────────────────────────────────────────────────

function paintStopmo(work: HTMLCanvasElement, ctx: Ctx, box: Box, item: FxItem, v: MotionValues, tools: Tools): void {
  const { W, H, S, land } = frameOf(work)
  const fps = clamp(wnum(v, 'fps', 8), 3, 24)
  // 外层已经按定格帧率取整过时间（stopmoPainter）；这里的 t 就是这一格
  const t = timeOf(item)
  const n = Math.round(t * fps)
  const dur = Math.max(0.5, item.duration ?? 5)
  const hold = clamp(wnum(v, 'hold', 4), 0.8, 30)
  const boil = clamp01(wnum(v, 'boil', 0.5))
  const ink = wstr(v, 'ink', '#141414')
  const accent = wstr(v, 'accent', '#e8508a')
  const accent2 = wstr(v, 'accent2', '#2f6fc0')
  const colorOf = (c: Look['color']): string => (c === 'accent' ? accent : c === 'accent2' ? accent2 : ink)
  /** 每格每个元素抖一点（手摆的定格） */
  const jit = (seed: number): { dx: number; dy: number; da: number } => ({
    dx: (hash(n * 13.1 + seed * 7.3) - 0.5) * S * 0.006 * boil,
    dy: (hash(n * 5.9 + seed * 3.1) - 0.5) * S * 0.006 * boil,
    da: (hash(n * 9.7 + seed * 1.7) - 0.5) * 0.03 * boil
  })
  const matted = isMatted(work, ctx, box, item)
  const snap = tools.snapshot('eb3-stopmo', work)

  // 素材
  const slotsOn = Array.from({ length: SLOTS }, (_, k) => !!wstr(v, slotKey(k), '').trim())
  const plan = planOf(v, dur, hold, slotsOn)
  const pictAt = (k: number): Pict | null => {
    if (k < 0) return null
    const path = wstr(v, slotKey(k), '')
    const live = pictOf(tools.image(path) ?? null)
    if (live) return stillOf(path, live, n)
    const hit = frameCache.get(path)
    return hit ? { img: hit.cv, iw: hit.cv.width, ih: hit.cv.height } : null
  }

  // 现在是哪个场景：素材 / 标题卡 / 信息卡 / 讲话
  const curS = [...plan.scenes].reverse().find((s) => s.t <= t + 1e-6 && t < s.end)
  const cardK = clamp01(wnum(v, '__cardK', 0))
  let scene: Scene = curS ? (curS.kind === 'title' ? 'title' : curS.frame) : 'talk'
  if (cardK > 0.5 && scene === 'talk') scene = 'card'
  const figRow = [...plan.figs].reverse().find((f) => f.t <= t + 1e-6)
  const bodyOn = figRow ? figRow.body : wstr(v, 'figure', 'head') === 'body'
  const L = layoutOf(scene, bodyOn, W, H, S, land, clamp(wnum(v, 'headSize', 1), 0.4, 2))
  if (L.mat && scene === 'card') v.__cardSlot = `${L.mat.x},${L.mat.y},${L.mat.w},${L.mat.h}`
  // 场景开头几格：新换上来的东西一跳一跳蹦进来
  const sceneT = curS ? curS.t : Math.max(0, ...plan.scenes.filter((s) => s.end <= t).map((s) => s.end), 0)
  const kScene = Math.floor((t - sceneT) * fps + 1e-6)
  const inSec = clamp(wnum(v, 'inSec', 0.6), 0, 3)

  // 字幕 / 嘴
  const sub = boolParam(v, 'subs', true) ? wstr(v, '__sub', '').trim() : ''
  const subT = Math.max(0, wnum(v, '__subT', 0))
  const subD = Math.max(0.2, wnum(v, '__subD', 2))
  const plain = sub.replace(/\*\*/g, '')
  const speaking = !!plain && subT < subD * 0.92
  const open = speaking ? mouthOf(plain, subT, subD) : 0

  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalAlpha = 1
  ctx.globalCompositeOperation = 'source-over'

  // ① 纸
  const paper = paperOf(wstr(v, 'paper', 'legal'), W, H, land)
  if (paper) ctx.drawImage(paper, 0, 0)
  else {
    ctx.fillStyle = '#f6e9a6'
    ctx.fillRect(0, 0, W, H)
  }

  // ② 人像源
  const mode = wstr(v, 'mode', 'live')
  const pathHead = wstr(v, 'head', '')
  const pathOpen = wstr(v, 'headOpen', '')
  const usePhoto = (mode === 'still' || mode === 'talk2') && !!pathHead
  const usePath = usePhoto && mode === 'talk2' && pathOpen && open > 0.35 ? pathOpen : pathHead
  let src: Src | null = null
  if (usePhoto) {
    const p = pictOf(tools.image(usePath) ?? null)
    if (p) {
      const imageKey = photoKey(usePath, p.img)
      const nf = parseBox(wstr(v, usePath === pathOpen ? 'headOpenFace' : 'headFace', '')) ?? parseBox(wstr(v, 'headFace', ''))
      let face: Box
      if (nf) face = { x: nf.x * p.iw, y: nf.y * p.ih, w: nf.w * p.iw, h: nf.h * p.ih }
      else {
        // 没给脸框：按透明图里人的那一块估（头顶往下，宽一半）
        const b = alphaBounds(p.img, p.iw, p.ih, imageKey) ?? { x: 0, y: 0, w: p.iw, h: p.ih }
        const fw = Math.min(b.w * 0.5, b.h * 0.42)
        face = { x: b.x + b.w / 2 - fw / 2, y: b.y + fw * 0.35, w: fw, h: fw * 1.3 }
      }
      src = { img: p.img, iw: p.iw, ih: p.ih, face, alpha: isPng(usePath), key: imageKey }
    }
  }
  if (!src && snap) src = { img: snap, iw: snap.width, ih: snap.height, face: faceRect(item, box, matted ? snap : null), alpha: matted, key: `live:${item.id}` }
  const rim = wstr(v, 'rim', 'none')

  // 头的精灵：每一格只裁一次（视频里的头也一格一格地跳）
  const memoKey = JSON.stringify([item.clipId, item.targetAssetId, src?.key, src?.iw, src?.ih, src?.face, src?.alpha, rim, S])
  let memo = spriteMemo.get(memoKey)
  if (src && (!memo || (src.key.startsWith('live:') && memo.n !== n))) {
    memo = { n, sp: headSprite(src, rim, S) }
    rememberSprite(memoKey, memo)
  }
  const sp = memo?.sp ?? null

  // 摇晃：以嘴为中心，说话时晃得大（一格一个角度），不说话轻轻晃
  const rockDeg = clamp(wnum(v, 'rock', 6), 0, 30)
  const SEQ_TALK = [-1, -0.4, 0.4, 1, 0.4, -0.4]
  const SEQ_IDLE = [-0.25, -0.25, 0.25, 0.25]
  const seq = speaking ? SEQ_TALK : SEQ_IDLE
  const rockA = ((rockDeg * Math.PI) / 180) * seq[((n % seq.length) + seq.length) % seq.length]
  // 开场：头一跳一跳蹦进来；片尾一跳一跳缩没
  const kOpen = inSec > 0 ? Math.floor(t * fps) - 1 : 99
  const outR = Math.floor((dur - t) * fps)
  const lifeS = jumpIn(kOpen) * jumpOut(outR - 1)

  const drawHeadAt = (cx: number, cy: number, hw: number, sc: number, ang: number, seed: number): void => {
    if (!sp || sc <= 0.01) return
    const f = sp.face
    const s = (hw / (sp.rx * 2)) * sc
    // 嘴（旋转中心）在源图里的位置
    const mx = f.x + f.w / 2
    const my = f.y + f.h * 0.8
    const hcx = f.x + f.w / 2
    const hcy = f.y + f.h * 0.4
    const j = jit(seed)
    const px = cx + (mx - hcx) * s + j.dx
    const py = cy + (my - hcy) * s + j.dy
    ctx.save()
    ctx.translate(px, py)
    ctx.rotate(ang + j.da)
    ctx.save()
    ctx.shadowColor = 'rgba(60,40,0,0.22)'
    ctx.shadowBlur = S * 0.02
    ctx.shadowOffsetY = S * 0.008
    ctx.drawImage(sp.cv, (sp.x0 - mx) * s, (sp.y0 - my) * s, sp.cv.width * (s / sp.k), sp.cv.height * (s / sp.k))
    ctx.restore()
    if (rim === 'dashed') {
      ctx.save()
      ctx.strokeStyle = '#ffffff'
      ctx.lineWidth = Math.max(2, S * 0.006)
      ctx.setLineDash([S * 0.03, S * 0.02])
      ctx.beginPath()
      ctx.ellipse((hcx - mx) * s, (hcy - my) * s, sp.rx * s * 1.06, sp.ry * s * 1.06, 0, 0, Math.PI * 2)
      ctx.stroke()
      ctx.restore()
    }
    if (boolParam(v, 'mic', true)) {
      ctx.save()
      ctx.translate(f.w * 0.16 * s, f.h * 0.28 * s)
      ctx.rotate(-0.12)
      drawMic(ctx, f.w * 0.36 * s, 0)
      ctx.restore()
    }
    ctx.restore()
  }

  // ③ 素材 / 标题卡（在头后面）
  const kSceneOut = curS ? Math.floor((curS.end - t) * fps) - 1 : 99
  const sceneS = jumpIn(kScene) * jumpOut(kSceneOut)
  if (curS && L.mat && sceneS > 0.01) {
    const m = L.mat
    const j = jit(31)
    const tilt = curS.kind === 'mat' && curS.frame === 'photo' ? (hash(curS.t * 3.3) - 0.5) * 0.14 : curS.kind === 'mat' && curS.frame === 'sticker' ? (hash(curS.t * 5.1) - 0.5) * 0.18 : 0
    ctx.save()
    ctx.translate(m.x + m.w / 2 + j.dx, m.y + m.h / 2 + j.dy)
    ctx.rotate(tilt + j.da)
    ctx.scale(sceneS, sceneS)
    ctx.translate(-(m.x + m.w / 2), -(m.y + m.h / 2))
    if (curS.kind === 'title') {
      const text = curS.text || wstr(v, 'title', '')
      drawLaptop(ctx, m, S, n, (sb) => {
        const lines = text.split('/').map((s) => s.trim()).filter(Boolean)
        if (!lines.length) return
        let f = Math.min((sb.h * 0.62) / lines.length / 1.1, S * 0.16)
        ctx.font = effectFont(hasCjk(text) ? 'serif' : 'fraunces', f)
        const tw = Math.max(...lines.map((l) => ctx.measureText(l).width), 1)
        if (tw > sb.w * 0.86) f *= (sb.w * 0.86) / tw
        ctx.font = effectFont(hasCjk(text) ? 'serif' : 'fraunces', f)
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.lineJoin = 'round'
        const tag = wstr(v, 'tag', '')
        const cy0 = sb.y + sb.h * (tag ? 0.45 : 0.5)
        lines.forEach((l, i) => {
          // 一行一行蹦出来
          const kk = jumpIn(kScene - 1 - i * 2)
          if (kk <= 0.01) return
          const y = cy0 + (i - (lines.length - 1) / 2) * f * 1.1
          ctx.save()
          ctx.translate(sb.x + sb.w / 2, y)
          ctx.scale(kk, kk)
          ctx.lineWidth = f * 0.16
          ctx.strokeStyle = '#141414'
          ctx.strokeText(l, 0, 0)
          ctx.fillStyle = '#ffffff'
          ctx.fillText(l, 0, 0)
          ctx.restore()
        })
        if (tag && jumpIn(kScene - 2 - lines.length * 2) > 0.01) {
          ctx.font = effectFont('marker', f * 0.36)
          ctx.fillStyle = '#141414'
          ctx.fillText(tag, sb.x + sb.w / 2, cy0 + ((lines.length + 1) / 2) * f * 1.1)
        }
      }, true)
    } else {
      const p = pictAt(curS.slot)
      if (curS.frame === 'laptop') drawLaptop(ctx, m, S, n, (sb) => p && cover(ctx, p, sb), false)
      else if (curS.frame === 'window') drawWindow(ctx, m, S, p)
      else if (curS.frame === 'photo') drawPhoto(ctx, m, S, p)
      else if (p) {
        const size = Math.min(m.w, m.h * clamp(p.iw / p.ih, 0.6, 1.7)) * 0.92
        // 贴纸按屏幕像素做（size 就是画面上的宽）；视频素材每两格重印一次
        const st = stickerOf(p, size, `${wstr(v, slotKey(curS.slot), '')}:${Math.round(size)}:${Math.floor(n / 2)}`)
        if (st) {
          const sw = st.width
          const sh = st.height
          ctx.save()
          ctx.shadowColor = 'rgba(40,30,0,0.25)'
          ctx.shadowBlur = S * 0.02
          ctx.shadowOffsetY = S * 0.008
          ctx.drawImage(st, m.x + (m.w - sw) / 2, m.y + (m.h - sh) / 2, sw, sh)
          ctx.restore()
        }
      }
    }
    ctx.restore()
  }

  // ④ 人像：大头 / 全身（大头小身子）
  // 换场景（进素材 / 回到讲话）那几格头也跳一下：跳切，不是挪过去
  const headJump = curS || cardK > 0.5 || (sceneT > 0 && kScene < IN_STEPS.length) ? Math.max(0.6, jumpIn(kScene)) : 1
  if (L.head) drawHeadAt(L.head.cx, L.head.cy, L.head.hw, lifeS * headJump, rockA, 1)
  else if (L.body && src && sp) {
    const bodyPath = wstr(v, 'body', '')
    let bsrc: Src | null = src
    if (bodyPath) {
      const p = pictOf(tools.image(bodyPath) ?? null)
      const nf = parseBox(wstr(v, 'bodyFace', ''))
      if (p) {
        const imageKey = photoKey(bodyPath, p.img)
        const bb = alphaBounds(p.img, p.iw, p.ih, imageKey)
        const face = nf ? { x: nf.x * p.iw, y: nf.y * p.ih, w: nf.w * p.iw, h: nf.h * p.ih } : bb ? { x: bb.x + bb.w / 2 - bb.w * 0.14, y: bb.y + bb.h * 0.02, w: bb.w * 0.28, h: bb.w * 0.36 } : null
        if (face) bsrc = { img: p.img, iw: p.iw, ih: p.ih, face, alpha: true, key: imageKey }
      }
    }
    const bodyKey = JSON.stringify(['body', item.clipId, bsrc?.key, bsrc?.iw, bsrc?.ih, bsrc?.face, bsrc?.alpha])
    let bm = spriteMemo.get(bodyKey)
    if (bsrc && (!bm || (bsrc.key.startsWith('live:') && bm.n !== n))) {
      const b = bsrc.alpha ? bodySprite(bsrc) : null
      bm = { n, sp: null, body: b?.cv ?? null, bodyK: b?.k, bodyBox: b?.box }
      rememberSprite(bodyKey, bm)
    }
    if (bm?.body && bm.bodyBox && bsrc) {
      // 身子占 body.h 的六成，大头放大一圈压在脖子上（大头小身子）
      const bb = bm.bodyBox
      // 先定大头（占身高四成多），身子缩到比头宽一点、塞进剩下的高度（半身的口播也是小身子，不会比头大）
      const hw = Math.min((L.body.h * 0.44) / HEAD_AR, W * 0.62)
      const s = Math.min((L.body.h - hw * HEAD_AR * 0.62) / bb.h, (hw * 1.25) / bb.w)
      // 一蹦一蹦：说话时每格高低不一样；整个人以脚为中心晃
      const HOP = [0, -1, -1.6, -1, 0, 0]
      const hop = speaking ? HOP[n % HOP.length] * S * 0.012 : 0
      const ang = rockA * 0.5
      const footX = L.body.cx
      const footY = L.body.foot + hop
      const j = jit(5)
      ctx.save()
      ctx.translate(footX + j.dx, footY + j.dy)
      ctx.rotate(ang + j.da)
      ctx.scale(lifeS, lifeS)
      const bw = bb.w * s
      const bh = bb.h * s
      // 身子在脚上，脸中心对着身子的脖子
      const neckX = (bsrc.face.x + bsrc.face.w / 2 - bb.x) * s - bw / 2
      ctx.save()
      ctx.shadowColor = 'rgba(60,40,0,0.22)'
      ctx.shadowBlur = S * 0.02
      ctx.drawImage(bm.body, -bw / 2, -bh, bw, bh)
      ctx.restore()
      ctx.restore()
      // 大头：脖子那儿，跟着身子转，自己再以嘴为中心晃
      const neckY = -bh
      const ca = Math.cos(ang)
      const sa = Math.sin(ang)
      const hx = footX + (neckX * ca - neckY * sa) * lifeS
      const hy = footY + (neckX * sa + neckY * ca) * lifeS
      // 头中心在下巴上面约 0.36 头宽（裁头椭圆的中心到下巴）
      drawHeadAt(hx, hy - hw * 0.36 * lifeS, hw, lifeS, rockA, 2)
    } else drawHeadAt(L.body.cx, L.body.foot - L.body.h * 0.55, Math.min(W, H) * 0.5, lifeS, rockA, 1)
  }

  // ⑤ 大字：一行行蹦出来，每行一种字体
  const curW = [...plan.words].reverse().find((w) => w.t <= t + 1e-6 && t < w.end)
  if (curW && L.words.h > S * 0.04) {
    const r = L.words
    const lines = curW.text.split('/').map((s) => s.trim()).filter(Boolean)
    const kW = Math.floor((t - curW.t) * fps + 1e-6)
    const outW = Math.floor((curW.end - t) * fps) - 1
    let f = Math.min(r.h / (lines.length * 1.18), S * (land ? 0.13 : 0.15))
    const looks = lines.map((_, i) => LOOKS[(curW.idx + i) % LOOKS.length])
    const fontFor = (lk: Look, s: string, px: number): string => effectFont(hasCjk(s) ? lk.cjk : lk.lat, px)
    for (const [i, l] of lines.entries()) {
      ctx.font = fontFor(looks[i], l, f)
      const tw = ctx.measureText(l.replace(/\*\*/g, '')).width
      if (tw > r.w * 0.94) f *= (r.w * 0.94) / tw
    }
    const total = lines.length * f * 1.12
    const y0 = r.y + r.h - total + f * 0.56
    lines.forEach((l, i) => {
      const kk = jumpIn(kW - i * 2) * jumpOut(outW)
      if (kk <= 0.01) return
      const lk = looks[i]
      const runs = markup(l)
      // 一行里按 **强调** 分段：强调用粉色毛笔
      const segs: Array<{ text: string; lk: Look }> = []
      for (const c of runs) {
        const want = c.accent ? ACCENT_LOOK : lk
        const last = segs[segs.length - 1]
        if (last && last.lk === want) last.text += c.ch
        else segs.push({ text: c.ch, lk: want })
      }
      const widths = segs.map((sg) => {
        ctx.font = fontFor(sg.lk, sg.text, f)
        return ctx.measureText(sg.text).width
      })
      const lw = widths.reduce((a, b) => a + b, 0)
      const y = y0 + i * f * 1.12
      const j = jit(40 + i)
      ctx.save()
      ctx.translate(r.x + r.w / 2 + j.dx, y + j.dy)
      ctx.rotate((lk.tilt ?? 0) + j.da)
      ctx.scale(kk, kk)
      let x = -lw / 2
      segs.forEach((sg, si) => {
        const font = fontFor(sg.lk, sg.text, f)
        const color = colorOf(sg.lk.color)
        ctx.save()
        if (sg.lk.skew) ctx.transform(1, 0, sg.lk.skew, 1, 0, 0)
        if (sg.lk.pixel) pixelText(ctx, sg.text, font, f, x, 0, color)
        else {
          ctx.font = font
          ctx.textAlign = 'left'
          ctx.textBaseline = 'middle'
          // 花体 / 毛笔：外面一圈深色描边更像贴上去的字
          if (sg.lk.color !== 'ink') {
            ctx.lineJoin = 'round'
            ctx.lineWidth = f * 0.08
            ctx.strokeStyle = 'rgba(20,20,20,0.85)'
            ctx.strokeText(sg.text, x, 0)
          }
          ctx.fillStyle = color
          ctx.fillText(sg.text, x, 0)
        }
        ctx.restore()
        x += widths[si]
      })
      ctx.restore()
    })
  }

  // ⑥ 字幕：头下面，黑色宋体 + 一圈黄边，每句蹦出来（字幕动画 subFx 也按这一格的时间走）
  const subFs = clamp(wnum(v, 'subSize', 0.072), 0.02, 0.12) * S
  if (sub && L.sub.h > S * 0.03 && scene !== 'title') {
    const zone = L.sub
    // 字幕动画是两行的样子（two / stack）时，字号按框高放得下两行算，不然上下溢出压到头和大字
    const fxMode = wstr(v, 'subFx', 'native')
    const fxReal = fxMode === 'auto' ? autoSubMode(sub) : fxMode
    const fxFs = Math.min(subFs, zone.h * (fxReal === 'two' || fxReal === 'stack' ? 0.4 : 0.62))
    if (!trySubFx(ctx, v, zone, { fg: ink, hl: accent, stroke: '#f5d84a', strokeW: 0.2, family: 'serif', weight: 900, size: fxFs })) {
      const kk = jumpIn(Math.floor(subT * fps + 1e-6)) * (subT > subD - 1 / fps ? 0 : 1)
      if (kk > 0.01) {
        const chars = Array.from(plain)
        let lines = [plain]
        let f = Math.min(subFs, zone.h * 0.62)
        ctx.font = effectFont('serif', f)
        if (ctx.measureText(plain).width > zone.w * 0.94 && chars.length >= 6) {
          const mid = Math.ceil(chars.length / 2)
          lines = [chars.slice(0, mid).join(''), chars.slice(mid).join('')]
          f = Math.min(f, zone.h / 2.5)
        }
        ctx.font = effectFont('serif', f)
        const tw = Math.max(...lines.map((l) => ctx.measureText(l).width))
        if (tw > zone.w * 0.94) f *= (zone.w * 0.94) / tw
        const j = jit(60)
        ctx.save()
        ctx.translate(zone.x + zone.w / 2 + j.dx, zone.y + f * 0.75 + j.dy)
        ctx.scale(kk, kk)
        ctx.font = effectFont('serif', f)
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.lineJoin = 'round'
        lines.forEach((l, i) => {
          const y = i * f * 1.15
          ctx.lineWidth = f * 0.22
          ctx.strokeStyle = '#141414'
          ctx.strokeText(l, 0, y)
          ctx.lineWidth = f * 0.13
          ctx.strokeStyle = '#f5d84a'
          ctx.strokeText(l, 0, y)
          ctx.fillStyle = ink
          ctx.fillText(l, 0, y)
        })
        ctx.restore()
      }
    }
  }

  // ⑦ 金色闪粉星星：散在空当里，一格一格地闪
  const nStars = Math.round(clamp(wnum(v, 'stars', 4), 0, 8))
  const star = nStars ? starSprite() : null
  if (star) {
    const spots = land
      ? [[0.08, 0.2], [0.93, 0.15], [0.06, 0.82], [0.95, 0.85], [0.47, 0.08], [0.6, 0.93], [0.36, 0.9], [0.62, 0.14]]
      : [[0.16, 0.28], [0.84, 0.24], [0.1, 0.6], [0.9, 0.66], [0.78, 0.1], [0.22, 0.92], [0.9, 0.44], [0.12, 0.44]]
    const block: Box[] = []
    if (L.head) block.push({ x: L.head.cx - L.head.hw * 0.6, y: L.head.cy - L.head.hw * 0.65, w: L.head.hw * 1.2, h: L.head.hw * 1.35 })
    if (L.mat && (curS || scene === 'card')) block.push(L.mat)
    if (curW) block.push(L.words)
    if (sub) block.push(L.sub)
    let shown = 0
    spots.forEach(([nx, ny], i) => {
      if (shown >= nStars) return
      const x = nx * W
      const y = ny * H
      const r = S * (0.032 + hash(i * 4.4) * 0.022)
      if (block.some((b) => x + r > b.x && x - r < b.x + b.w && y + r > b.y && y - r < b.y + b.h)) return
      shown += 1
      const kk = jumpIn(Math.floor(t * fps) - 3 - i) * jumpOut(outR - 1)
      if (kk <= 0.01) return
      const tw = Math.floor(n / 2 + i) % 2 ? 0.16 : -0.16
      ctx.save()
      ctx.translate(x, y)
      ctx.rotate(tw)
      ctx.scale(kk * (Math.floor(n / 2 + i) % 3 ? 1 : 0.88), kk)
      ctx.shadowColor = 'rgba(90,60,0,0.3)'
      ctx.shadowBlur = S * 0.008
      ctx.drawImage(star, -r, -r, r * 2, r * 2)
      ctx.restore()
    })
  }
  ctx.restore()
}

/** 信息卡：白纸卡黑框，粉色强调；卡片在的时候头挪上去（竖屏）/ 挪到左边（横屏），卡片放进空出来那一块 */
const withInfo: Eb3Painter = withCards(
  paintStopmo,
  { paper: '#fffdf6', edge: '#141414', fg: '#141414', accent: '#e8508a', onAccent: '#ffffff', radius: 0.02, shadow: 'rgba(60,40,0,0.25)', tilt: -0.025 },
  'beats',
  // 卡片和素材框用同一块地方：beats 里下一行（素材 / 大字 / 标题卡）一到卡片就收，不会叠在素材上
  { endAtAny: true }
)

/**
 * 外层：整片按定格帧率取整时间（卡片、字幕动画、所有入场 / 出场都一格一格地跳），
 * 字幕的 __subT 也取整，嘴型、字幕动画跟着一格一格地走。
 */
const stopmoPainter: Eb3Painter = (work, ctx, box, item, v, tools) => {
  const fps = clamp(wnum(v, 'fps', 8), 3, 24)
  const tq = Math.floor(timeOf(item) * fps + 1e-6) / fps
  const subT = wnum(v, '__subT', 0)
  const vq: MotionValues = { ...v, __subT: Math.floor(subT * fps + 1e-6) / fps }
  withInfo(work, ctx, box, { ...item, time: tq, frameSec: 0 }, vq, tools)
}

export const EB3STOPMO_PAINTERS: Record<string, Eb3Painter> = { [ID]: stopmoPainter }

/** 效果面板缩略图：黄色横线纸 + 一颗蹦出来的头（剪影）+ 两颗星 */
export function paintEb3StopmoThumb(ctx: Ctx, id: string, width: number, height: number): boolean {
  if (!EB3STOPMO_IDS.has(id)) return false
  const W = width
  const H = height
  const S = Math.min(W, H)
  ctx.save()
  ctx.fillStyle = '#f6e9a6'
  ctx.fillRect(0, 0, W, H)
  ctx.strokeStyle = 'rgba(110,140,118,0.6)'
  ctx.lineWidth = 1
  for (let y = H * 0.12; y < H; y += H * 0.09) {
    ctx.beginPath()
    ctx.moveTo(0, y)
    ctx.lineTo(W, y)
    ctx.stroke()
  }
  ctx.strokeStyle = 'rgba(200,62,62,0.8)'
  ctx.beginPath()
  ctx.moveTo(W * 0.18, 0)
  ctx.lineTo(W * 0.18, H)
  ctx.stroke()
  ctx.save()
  ctx.translate(W / 2, H * 0.62)
  ctx.rotate(-0.1)
  ctx.fillStyle = '#1d1a18'
  ctx.beginPath()
  ctx.ellipse(0, -S * 0.04, S * 0.2, S * 0.22, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = '#e9b99a'
  ctx.beginPath()
  ctx.ellipse(0, 0, S * 0.12, S * 0.15, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()
  ctx.fillStyle = '#141414'
  ctx.font = `900 ${Math.round(S * 0.16)}px serif`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText('STOP', W / 2, H * 0.24)
  const st = starSprite()
  if (st) {
    ctx.drawImage(st, W * 0.74, H * 0.36, S * 0.14, S * 0.14)
    ctx.drawImage(st, W * 0.14, H * 0.72, S * 0.1, S * 0.1)
  }
  ctx.restore()
  return true
}

