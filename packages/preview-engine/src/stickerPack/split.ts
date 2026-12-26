/**
 * 分屏元素：从「排版参考1/分屏」14 张合集图里拆出来的装饰件——霓虹手写英文、REC 取景框、
 * LIVE 角标、播放器进度条、TikTok 侧栏、Before/After 拖柄、VS、定位胶囊、聊天气泡、拍立得、
 * 胶带标签、撕纸清单、胶片条、时间轴、播放数、涂鸦、纸飞机、猫耳、指南针、话题标签、分页点……
 *
 * 统一调性：社媒 vlog 风——白细线 + 霓虹粉 / 青、手写英文、轻阴影；动作是「写出来」「点亮」「弹出」。
 * 坐标与时间约定见 kit.ts。
 */
import type { StickerAssetDef } from '../stickers'
import * as K from './kit'
import { F, PI, TAU, ease, fill, pColor, pText, pack, rgba, rr, stroke, text, type PackSpec, type Pt, type S } from './kit'

export const SPLIT_STICKERS: StickerAssetDef[] = []
const add = (spec: Omit<PackSpec, 'cat'>): void => {
  SPLIT_STICKERS.push(pack({ ...spec, cat: 'split' }))
}

const PINK = '#FF5FC8'
const CYAN = '#4FE3FF'
const SUN = '#FFE34D'
const RED = '#FF2D3D'
const INK = '#1B1D22'
const WHITE = '#FFFFFF'
const NAVY = '#2F5D8A'

// ── 公共件 ──────────────────────────────────────────────────────────

/** 入场进度（静态恒 1） */
const inn = (s: S, dur = 0.5, delay = 0): number => (s.still ? 1 : s.in(dur, delay))
/** 霓虹灯管闪烁：偶尔跳暗一下 */
function flicker(s: S, seed = 0): number {
  if (s.still) return 1
  const t = s.t * 9 + seed * 3.7
  const n = Math.sin(t) * Math.sin(t * 2.3 + 1.1)
  return n > 0.82 ? 0.45 : 1
}

/** 霓虹手写字：从左往右写出 + 光晕 + 白芯，返回字宽 */
function neon(s: S, str: string, x: number, y: number, size: number, col: string, rot = -8, u = 1, family = F.script): number {
  const c = s.c
  c.save()
  c.translate(x, y)
  c.rotate((rot * PI) / 180)
  c.font = K.font(size, family, 700)
  const w = c.measureText(str).width
  if (u < 1) {
    c.beginPath()
    c.rect(-w / 2 - size, -size * 1.5, (w + size * 2) * u, size * 3)
    c.clip()
  }
  const f = flicker(s, size)
  c.globalAlpha *= f
  text(s, str, 0, 0, { size, font: family, weight: 700, fill: col, sh: [col, size * 0.9] })
  text(s, str, 0, 0, { size, font: family, weight: 700, fill: rgba(WHITE, 0.92), sh: [col, size * 0.3] })
  c.restore()
  return w
}

/** 手写下划线笔触 */
function swoosh(s: S, x0: number, y0: number, x1: number, y1: number, col: string, u: number, lw = 4): void {
  if (u <= 0) return
  const c = s.c
  const pts = K.bez([x0, y0], [x0 + (x1 - x0) * 0.3, y0 + 8], [x0 + (x1 - x0) * 0.7, y1 + 6], [x1, y1], 24)
  c.save()
  K.glow(s, col, 8)
  K.trim(c, pts, u)
  stroke(c, col, lw)
  c.restore()
}

/** 线稿小心 */
function lineHeart(s: S, x: number, y: number, r: number, col: string, u = 1, lw = 3): void {
  if (u <= 0) return
  const c = s.c
  c.save()
  c.translate(x, y)
  c.scale(u, u)
  c.rotate(0.2)
  K.heart(c, 0, 0, r)
  c.restore()
  c.save()
  K.glow(s, col, 6)
  stroke(c, col, lw)
  c.restore()
}

/** 线稿小图标（与 splitRef 的一套同源，贴纸这边按单位画） */
type Ico = 'pin' | 'clock' | 'sun' | 'heart' | 'face' | 'brush' | 'eye' | 'lip' | 'home' | 'user' | 'chat' | 'share' | 'music' | 'plus' | 'image' | 'star'
function ico(s: S, kind: Ico, x: number, y: number, r: number, col: string, lw = 2.4): void {
  const c = s.c
  c.save()
  c.translate(x, y)
  c.beginPath()
  switch (kind) {
    case 'pin':
      c.moveTo(0, r)
      c.bezierCurveTo(-r * 1.1, -r * 0.1, -r * 0.7, -r, 0, -r)
      c.bezierCurveTo(r * 0.7, -r, r * 1.1, -r * 0.1, 0, r)
      c.moveTo(r * 0.3, -r * 0.3)
      c.arc(0, -r * 0.3, r * 0.3, 0, TAU)
      break
    case 'clock':
      c.arc(0, 0, r, 0, TAU)
      c.moveTo(0, -r * 0.6)
      c.lineTo(0, 0)
      c.lineTo(r * 0.45, r * 0.25)
      break
    case 'sun':
      c.arc(0, 0, r * 0.45, 0, TAU)
      for (let i = 0; i < 8; i += 1) {
        const a = (i / 8) * TAU
        c.moveTo(Math.cos(a) * r * 0.72, Math.sin(a) * r * 0.72)
        c.lineTo(Math.cos(a) * r, Math.sin(a) * r)
      }
      break
    case 'heart':
      K.heart(c, 0, r * 0.05, r * 1.05)
      break
    case 'face':
      c.arc(0, 0, r, 0, TAU)
      c.moveTo(-r * 0.45, r * 0.25)
      c.quadraticCurveTo(0, r * 0.65, r * 0.45, r * 0.25)
      c.moveTo(-r * 0.3, -r * 0.2)
      c.arc(-r * 0.35, -r * 0.2, r * 0.05, 0, TAU)
      c.moveTo(r * 0.4, -r * 0.2)
      c.arc(r * 0.35, -r * 0.2, r * 0.05, 0, TAU)
      break
    case 'brush':
      c.moveTo(-r * 0.9, r * 0.9)
      c.quadraticCurveTo(-r * 0.75, r * 0.2, -r * 0.25, r * 0.25)
      c.lineTo(r * 0.85, -r * 0.85)
      c.moveTo(-r * 0.25, r * 0.25)
      c.quadraticCurveTo(-r * 0.2, r * 0.75, -r * 0.9, r * 0.9)
      break
    case 'eye':
      c.moveTo(-r, 0)
      c.quadraticCurveTo(0, -r * 0.95, r, 0)
      c.quadraticCurveTo(0, r * 0.95, -r, 0)
      c.moveTo(r * 0.35, 0)
      c.arc(0, 0, r * 0.35, 0, TAU)
      break
    case 'lip':
      c.moveTo(-r, 0)
      c.quadraticCurveTo(-r * 0.5, -r * 0.7, 0, -r * 0.25)
      c.quadraticCurveTo(r * 0.5, -r * 0.7, r, 0)
      c.quadraticCurveTo(0, r * 0.9, -r, 0)
      c.moveTo(-r, 0)
      c.lineTo(r, 0)
      break
    case 'home':
      c.moveTo(-r, -r * 0.05)
      c.lineTo(0, -r * 0.9)
      c.lineTo(r, -r * 0.05)
      c.moveTo(-r * 0.7, -r * 0.3)
      c.lineTo(-r * 0.7, r * 0.85)
      c.lineTo(r * 0.7, r * 0.85)
      c.lineTo(r * 0.7, -r * 0.3)
      break
    case 'user':
      c.arc(0, -r * 0.4, r * 0.45, 0, TAU)
      c.moveTo(-r * 0.85, r * 0.9)
      c.quadraticCurveTo(0, -r * 0.2, r * 0.85, r * 0.9)
      break
    case 'chat':
      rr(c, -r, -r * 0.8, r * 2, r * 1.4, r * 0.5)
      c.moveTo(-r * 0.4, r * 0.6)
      c.lineTo(-r * 0.6, r)
      c.lineTo(0, r * 0.6)
      break
    case 'share':
      c.moveTo(r * 0.9, -r * 0.1)
      c.lineTo(r * 0.1, -r * 0.8)
      c.lineTo(r * 0.1, -r * 0.4)
      c.quadraticCurveTo(-r * 0.9, -r * 0.3, -r * 0.9, r * 0.8)
      c.quadraticCurveTo(-r * 0.4, r * 0.1, r * 0.1, r * 0.2)
      c.lineTo(r * 0.1, r * 0.6)
      c.closePath()
      break
    case 'music':
      c.moveTo(-r * 0.3, r * 0.6)
      c.lineTo(-r * 0.3, -r * 0.8)
      c.lineTo(r * 0.7, -r)
      c.lineTo(r * 0.7, r * 0.4)
      c.moveTo(-r * 0.3 + r * 0.32, r * 0.6)
      c.arc(-r * 0.62, r * 0.6, r * 0.32, 0, TAU)
      c.moveTo(r * 0.7 + r * 0.32, r * 0.4)
      c.arc(r * 0.38, r * 0.4, r * 0.32, 0, TAU)
      break
    case 'plus':
      c.moveTo(-r * 0.7, 0)
      c.lineTo(r * 0.7, 0)
      c.moveTo(0, -r * 0.7)
      c.lineTo(0, r * 0.7)
      break
    case 'image':
      rr(c, -r, -r * 0.8, r * 2, r * 1.6, r * 0.3)
      c.moveTo(-r, r * 0.5)
      c.lineTo(-r * 0.3, -r * 0.1)
      c.lineTo(r * 0.2, r * 0.35)
      c.lineTo(r * 0.5, r * 0.1)
      c.lineTo(r, r * 0.5)
      break
    case 'star':
      K.star(c, 0, 0, r, r * 0.45, 5)
      break
  }
  c.restore()
  stroke(c, col, lw)
}

/** 半透明胶带 */
function tapeStrip(s: S, x: number, y: number, w: number, h: number, rot: number, col = 'rgba(246,234,204,0.85)'): void {
  const c = s.c
  c.save()
  c.translate(x, y)
  c.rotate(rot)
  c.beginPath()
  c.moveTo(-w / 2, -h / 2)
  for (let i = 0; i <= 4; i += 1) c.lineTo(-w / 2 + (i % 2) * h * 0.14, -h / 2 + (h * i) / 4)
  c.lineTo(w / 2, h / 2)
  for (let i = 4; i >= 0; i -= 1) c.lineTo(w / 2 - (i % 2) * h * 0.14, -h / 2 + (h * i) / 4)
  c.closePath()
  K.shadow(s, 'rgba(0,0,0,0.2)', 4, 1)
  fill(c, col)
  K.noShadow(c)
  c.restore()
}

/** 白卡片（阴影） */
function card(s: S, x: number, y: number, w: number, h: number, r: number, col = WHITE): void {
  const c = s.c
  rr(c, x, y, w, h, r)
  K.shadow(s, 'rgba(0,0,0,0.28)', 10, 4)
  fill(c, col)
  K.noShadow(c)
}

/** 风景小图占位（贴纸里拍立得 / 胶片格子用）：天空 + 山 + 太阳 */
function scene(s: S, x: number, y: number, w: number, h: number, hue: 0 | 1 | 2 = 0, pan = 0): void {
  const c = s.c
  const skies: Array<[string, string]> = [
    ['#8FD3FF', '#FCE3B8'],
    ['#FFB38A', '#8A5A9E'],
    ['#A9E7D2', '#4E9C8A']
  ]
  const [a, b] = skies[hue]
  c.save()
  c.beginPath()
  c.rect(x, y, w, h)
  c.clip()
  c.fillStyle = K.lg(c, 0, y, 0, y + h, a, b)
  c.fillRect(x, y, w, h)
  K.circ(c, x + w * 0.72 + pan, y + h * 0.32, h * 0.12)
  fill(c, 'rgba(255,255,255,0.85)')
  c.beginPath()
  c.moveTo(x - 4, y + h)
  c.lineTo(x + w * 0.28 + pan * 0.4, y + h * 0.5)
  c.lineTo(x + w * 0.5 + pan * 0.4, y + h * 0.75)
  c.lineTo(x + w * 0.72 + pan * 0.4, y + h * 0.45)
  c.lineTo(x + w + 4, y + h)
  c.closePath()
  fill(c, 'rgba(30,50,70,0.45)')
  c.restore()
}

// ═══════════════════════════════════════════════════════════════════
// 霓虹手写英文（参考图里每格必有的那种）
// ═══════════════════════════════════════════════════════════════════

add({
  id: 'pk-split-good-vibes',
  name: '霓虹手写 Good Vibes',
  box: [230, 150],
  at: [0.32, 0.12],
  kw: 'good vibes 霓虹 手写 英文 分屏 vlog 好心情',
  note: '粉色霓虹灯管手写两行字从左往右写出，写完下划线一笔扫过、尾巴弹出小爱心，灯管偶尔轻闪',
  params: [pText('l1', '第一行', 'Good'), pText('l2', '第二行', 'Vibes'), pColor('accent', '灯管色', PINK)],
  draw: (s) => {
    const col = s.col('accent', PINK)
    neon(s, s.str('l1', 'Good'), -38, -32, 50, col, -8, inn(s, 0.6))
    const w = neon(s, s.str('l2', 'Vibes'), 18, 22, 54, col, -8, inn(s, 0.6, 0.45))
    swoosh(s, 18 - w / 2, 66, 18 + w / 2, 52, col, inn(s, 0.4, 1))
    lineHeart(s, 18 + w / 2 + 18, 30, 11, col, ease.back(inn(s, 0.35, 1.3)))
  }
})

add({
  id: 'pk-split-better-together',
  name: '双色手写 Better Together',
  box: [260, 150],
  at: [0.36, 0.86],
  kw: 'better together 一起 手写 霓虹 情侣 闺蜜 分屏',
  note: '蓝紫渐变手写字两行依次写出，下划线是粉蓝双色笔触，结尾空心爱心一跳一跳',
  params: [pText('l1', '第一行', 'Better'), pText('l2', '第二行', 'Together'), pColor('accent', '主色', '#6B8CFF'), pColor('accent2', '副色', PINK)],
  draw: (s) => {
    const a = s.col('accent', '#6B8CFF')
    const b = s.col('accent2', PINK)
    neon(s, s.str('l1', 'Better'), -50, -30, 46, a, -7, inn(s, 0.6))
    const w = neon(s, s.str('l2', 'Together'), 10, 22, 48, a, -7, inn(s, 0.7, 0.4))
    swoosh(s, 10 - w / 2, 62, 10 + w / 2, 48, b, inn(s, 0.45, 1.1), 5)
    const beat = s.still ? 0 : Math.max(0, Math.sin(s.t * 5)) * 0.15
    lineHeart(s, 10 + w / 2 + 20, -6, 13 * (1 + beat), b, ease.back(inn(s, 0.35, 1.3)))
  }
})

add({
  id: 'pk-split-travel-vlog',
  name: '霓虹 Travel Vlog + 航线',
  box: [260, 160],
  at: [0.5, 0.15],
  kw: 'travel vlog 旅行 旅游 霓虹 飞机 航线 手写',
  note: '青色霓虹 Travel 写出后，下面一行粗体 VLOG 点亮，一架小飞机拖着虚线从左下飞到右上',
  params: [pText('l1', '手写', 'Travel'), pText('l2', '粗体', 'VLOG'), pColor('accent', '灯管色', CYAN)],
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', CYAN)
    neon(s, s.str('l1', 'Travel'), -10, -26, 58, col, -6, inn(s, 0.7))
    const k = inn(s, 0.3, 0.7)
    c.save()
    c.globalAlpha *= k
    text(s, s.str('l2', 'VLOG'), 0, 38, { size: 30, font: F.black, weight: 900, fill: WHITE, sp: 10, sh: [col, 16] })
    c.restore()
    const pts = K.bez([-120, 60], [-60, 90], [60, -90], [118, -60], 40)
    const u = s.still ? 1 : ((s.t * 0.4) % 1.2) / 1.2
    c.save()
    c.setLineDash([5, 6])
    K.trim(c, pts, u)
    stroke(c, rgba(WHITE, 0.8), 2)
    c.restore()
    const p = K.along(pts, u)
    c.save()
    c.translate(p.x, p.y)
    c.rotate(p.a)
    c.beginPath()
    c.moveTo(12, 0)
    c.lineTo(-10, -9)
    c.lineTo(-5, 0)
    c.lineTo(-10, 9)
    c.closePath()
    fill(c, WHITE)
    c.restore()
  }
})

add({
  id: 'pk-split-ootd',
  name: '白色笔刷 OOTD',
  box: [230, 130],
  at: [0.28, 0.9],
  kw: 'ootd 今日穿搭 穿搭 outfit 手写 分屏',
  note: '白色斜体手写 OOTD 一笔写出，粉色下划线扫过，四周三颗星星依次闪亮',
  params: [pText('text', '文字', 'OOTD'), pColor('accent', '下划线', '#FF8BD0')],
  draw: (s) => {
    const col = s.col('accent', '#FF8BD0')
    const w = neon(s, s.str('text', 'OOTD'), -4, 0, 64, col, -10, inn(s, 0.7))
    swoosh(s, -w / 2, 44, w / 2, 26, col, inn(s, 0.4, 0.7), 6)
    lineHeart(s, w / 2 + 16, -24, 14, WHITE, ease.back(inn(s, 0.3, 1)))
    for (let i = 0; i < 3; i += 1) if (inn(s, 0.2, 0.9 + i * 0.15) > 0) K.twinkle(s, [-w / 2 - 10, 20, w / 2 + 30][i], [-44, -54, 30][i], 7 - i, WHITE, 1.2, i * 0.3)
  }
})

add({
  id: 'pk-split-summer-vibes',
  name: '黄色霓虹 Summer Vibes ☀',
  box: [250, 160],
  at: [0.5, 0.2],
  kw: 'summer vibes 夏日 夏天 太阳 霓虹 海边',
  note: '暖黄霓虹两行手写，右上角线稿太阳慢慢转、光芒一伸一缩',
  params: [pText('l1', '第一行', 'Summer'), pText('l2', '第二行', 'Vibes'), pColor('accent', '灯管色', SUN)],
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', SUN)
    neon(s, s.str('l1', 'Summer'), -20, -26, 52, col, -8, inn(s, 0.6))
    neon(s, s.str('l2', 'Vibes'), 30, 30, 52, col, -8, inn(s, 0.6, 0.4))
    const k = ease.back(inn(s, 0.4, 0.8))
    c.save()
    c.translate(96, -52)
    c.scale(k, k)
    c.rotate(s.t * 0.6)
    c.beginPath()
    c.arc(0, 0, 13, 0, TAU)
    const g = 1 + 0.25 * s.osc(1.6)
    for (let i = 0; i < 10; i += 1) {
      const a = (i / 10) * TAU
      c.moveTo(Math.cos(a) * 19, Math.sin(a) * 19)
      c.lineTo(Math.cos(a) * 19 * g * 1.35, Math.sin(a) * 19 * g * 1.35)
    }
    K.glow(s, col, 8)
    stroke(c, col, 3.4)
    c.restore()
  }
})

add({
  id: 'pk-split-night-vibes',
  name: '紫色霓虹灯管 Night Vibes',
  box: [250, 150],
  at: [0.5, 0.85],
  kw: 'night vibes 夜景 夜晚 城市 霓虹灯 月亮',
  note: '紫色灯管字通电时先闪两下再常亮，左上弯月和两颗小星星，灯管背后一圈淡淡的光晕呼吸',
  params: [pText('l1', '第一行', 'Night'), pText('l2', '第二行', 'Vibes'), pColor('accent', '灯管色', '#B061FF')],
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', '#B061FF')
    const on = s.still ? 1 : s.t < 0.15 ? 0.2 : s.t < 0.25 ? 1 : s.t < 0.35 ? 0.25 : 1
    c.save()
    c.globalAlpha *= on
    c.fillStyle = K.rg(c, 0, 0, 10, 140, rgba(col, 0.22 + 0.06 * s.osc(2.4)), rgba(col, 0))
    c.fillRect(-130, -80, 260, 160)
    neon(s, s.str('l1', 'Night'), -26, -22, 54, col, -6, 1)
    neon(s, s.str('l2', 'Vibes'), 28, 30, 54, '#FF6FD8', -6, 1)
    c.restore()
    c.save()
    c.translate(-100, -46)
    c.beginPath()
    c.arc(0, 0, 18, 0.6, TAU - 0.6)
    c.arc(8, -4, 14, TAU - 0.9, 0.9, true)
    c.closePath()
    K.glow(s, SUN, 10)
    fill(c, SUN)
    c.restore()
    K.twinkle(s, -66, -66, 5, WHITE, 1.4)
    K.twinkle(s, 104, -40, 4, WHITE, 1.7, 0.5)
  }
})

add({
  id: 'pk-split-just-go',
  name: '霓虹 Just Go + 箭头',
  box: [240, 130],
  at: [0.5, 0.5],
  kw: 'just go 出发 冲 go 霓虹 箭头 行动',
  note: '青粉双色霓虹 Just Go 写出，一支手绘箭头从字后面画出并向右推进，像在催你出发',
  params: [pText('text', '文字', 'Just Go'), pColor('accent', '字色', CYAN), pColor('accent2', '箭头色', PINK)],
  draw: (s) => {
    const c = s.c
    const a = s.col('accent', CYAN)
    const b = s.col('accent2', PINK)
    const w = neon(s, s.str('text', 'Just Go'), -14, -8, 58, a, -6, inn(s, 0.7))
    const u = inn(s, 0.5, 0.7)
    const push = s.still ? 0 : s.osc(1.2) * 4
    const pts: Pt[] = K.bez([-w / 2, 40], [-20, 58], [60, 50], [w / 2 + 30 + push, 30], 24)
    c.save()
    K.glow(s, b, 8)
    K.trim(c, pts, u)
    stroke(c, b, 4.5)
    if (u >= 1) {
      const p = K.along(pts, 1)
      c.beginPath()
      c.moveTo(p.x - Math.cos(p.a - 0.5) * 16, p.y - Math.sin(p.a - 0.5) * 16)
      c.lineTo(p.x, p.y)
      c.lineTo(p.x - Math.cos(p.a + 0.5) * 16, p.y - Math.sin(p.a + 0.5) * 16)
      stroke(c, b, 4.5)
    }
    c.restore()
  }
})

add({
  id: 'pk-split-good-music',
  name: '黑底斜条 Good Music ♡',
  box: [300, 90],
  at: [0.5, 0.5],
  kw: 'good music 音乐 反应 分屏 中间 斜条 横幅',
  note: '一条斜黑带从左滑入横在两格之间，粉色手写 Good Music 写出，左侧音符跟着节拍上下跳',
  params: [pText('text', '文字', 'Good Music'), pColor('accent', '字色', PINK)],
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', PINK)
    const k = ease.out3(inn(s, 0.4))
    c.save()
    c.rotate(-0.05)
    c.beginPath()
    c.rect(-150, -34, 300 * k, 68)
    fill(c, '#0B0B0D')
    c.restore()
    neon(s, s.str('text', 'Good Music'), 20, -2, 36, col, -4, inn(s, 0.6, 0.35))
    const bounce = s.still ? 0 : Math.abs(Math.sin(s.t * 4)) * 6
    ico(s, 'music', -128, -bounce, 12, WHITE, 2.6)
  }
})

// ═══════════════════════════════════════════════════════════════════
// 拍摄 / 直播 / 播放器 UI
// ═══════════════════════════════════════════════════════════════════

add({
  id: 'pk-split-rec-frame',
  name: 'REC 取景框',
  box: [300, 200],
  at: [0.5, 0.5],
  kw: 'rec 录制 取景框 相机 vlog 录像 拍摄 角标 时间码',
  note: '四个直角从中心向外展开到取景框位置，左上 REC 红点闪烁、右上电池格，下方时间码真实走秒，中心十字准星',
  params: [pColor('accent', '红点', RED)],
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', RED)
    const k = ease.out3(inn(s, 0.5))
    const W = 130 * (0.6 + 0.4 * k)
    const H = 86 * (0.6 + 0.4 * k)
    const L = 26
    c.beginPath()
    for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) {
      c.moveTo(sx * W, sy * (H - L))
      c.lineTo(sx * W, sy * H)
      c.lineTo(sx * (W - L), sy * H)
    }
    K.shadow(s, 'rgba(0,0,0,0.35)', 4)
    stroke(c, WHITE, 4)
    K.noShadow(c)
    c.beginPath()
    c.moveTo(-10, 0)
    c.lineTo(10, 0)
    c.moveTo(0, -10)
    c.lineTo(0, 10)
    stroke(c, rgba(WHITE, 0.8), 2)
    const blink = s.still || s.ph(1) < 0.6 ? 1 : 0.15
    K.circ(c, -W + 22, -H + 22, 7)
    K.glow(s, col, 10 * blink)
    fill(c, rgba(col, blink))
    K.noShadow(c)
    text(s, 'REC', -W + 36, -H + 22, { size: 18, font: F.cond, weight: 700, fill: WHITE, align: 'left' })
    rr(c, W - 52, -H + 13, 32, 17, 3)
    stroke(c, WHITE, 2)
    rr(c, W - 20, -H + 18, 4, 7, 1)
    fill(c, WHITE)
    for (let i = 0; i < 3; i += 1) {
      rr(c, W - 49 + i * 9.5, -H + 16, 7.5, 11, 1)
      fill(c, WHITE)
    }
    const sec = s.still ? 12 : Math.floor(s.t)
    text(s, `00:00:${String(sec % 60).padStart(2, '0')}`, 0, H - 18, { size: 16, font: F.mono, weight: 600, fill: WHITE, sh: ['rgba(0,0,0,0.5)', 4] })
  }
})

add({
  id: 'pk-split-live-badge',
  name: 'LIVE 直播角标 + 在线人数',
  box: [220, 60],
  at: [0.25, 0.06],
  kw: 'live 直播 直播中 在线 观看 人数 角标',
  note: '红色 LIVE 胶囊弹出，前面白点呼吸闪烁，右侧半透明胶囊里观看人数从 0 滚到目标值',
  params: [pText('num', '人数', '12.8w'), pColor('accent', '主色', RED)],
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', RED)
    const k = ease.back(inn(s, 0.4))
    c.save()
    c.scale(k, k)
    rr(c, -100, -20, 80, 40, 8)
    K.shadow(s, rgba(col, 0.6), 10)
    fill(c, col)
    K.noShadow(c)
    K.circ(c, -84, 0, 5 * (0.8 + 0.25 * s.osc(1.1)))
    fill(c, WHITE)
    text(s, 'LIVE', -52, 1, { size: 20, font: F.cond, weight: 700, fill: WHITE })
    rr(c, -14, -18, 112, 36, 18)
    fill(c, 'rgba(0,0,0,0.5)')
    ico(s, 'user', 6, 0, 8, WHITE, 2)
    text(s, K.countUp(s.str('num', '12.8w'), inn(s, 1.2, 0.3)), 24, 1, { size: 18, font: F.cond, weight: 700, fill: WHITE, align: 'left' })
    c.restore()
  }
})

add({
  id: 'pk-split-player-wave',
  name: '播放器进度条 + 声波',
  box: [320, 110],
  at: [0.5, 0.9],
  kw: '播放器 进度条 声波 音频 波形 播放 时间',
  note: '一排声波柱随节奏起伏，下方红色进度条匀速走、圆点拖柄跟着走，左侧 ▶ 右侧时间码',
  params: [pColor('accent', '进度色', '#FF3D5A'), pColor('accent2', '声波色', CYAN)],
  draw: (s) => {
    const c = s.c
    const a = s.col('accent', '#FF3D5A')
    const b = s.col('accent2', CYAN)
    const k = inn(s, 0.4)
    for (let i = 0; i < 34; i += 1) {
      const h = (0.25 + 0.75 * Math.abs(Math.sin(i * 0.8 + (s.still ? 0 : s.t * 6)) * Math.sin(i * 0.37 + 1))) * 30 * k
      rr(c, -150 + i * 9, -18 - h, 4.5, h * 2, 2)
      fill(c, i % 3 === 0 ? b : rgba(WHITE, 0.85))
    }
    const p = s.still ? 0.4 : (s.t / Math.max(1, s.d)) % 1
    rr(c, -120, 34, 240, 4, 2)
    fill(c, rgba(WHITE, 0.35))
    rr(c, -120, 34, 240 * p, 4, 2)
    fill(c, a)
    K.circ(c, -120 + 240 * p, 36, 7)
    K.shadow(s, 'rgba(0,0,0,0.4)', 4)
    fill(c, WHITE)
    K.noShadow(c)
    c.beginPath()
    c.moveTo(-150, 28)
    c.lineTo(-136, 36)
    c.lineTo(-150, 44)
    c.closePath()
    fill(c, WHITE)
    const sec = Math.floor(p * 30)
    text(s, `00:${String(sec).padStart(2, '0')}`, 150, 36, { size: 13, font: F.mono, weight: 600, fill: WHITE, align: 'right' })
  }
})

add({
  id: 'pk-split-tiktok-side',
  name: 'TikTok 侧栏（头像/点赞/评论/分享）',
  box: [90, 330],
  // 原来 1.2 倍放在 0.62：横屏里分享数字整个掉到画面外
  scale: 0.85,
  at: [0.9, 0.55],
  kw: 'tiktok 抖音 侧栏 点赞 评论 分享 头像 关注 ui',
  note: '头像带红色加号，下面红心周期性被点亮放大并飘出小心，评论分享图标和数字依次弹出',
  params: [pText('n1', '点赞', '124.6K'), pText('n2', '评论', '2,341'), pText('n3', '分享', '6,078'), pColor('accent', '主色', '#FE2C55')],
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', '#FE2C55')
    const pop = (i: number): number => ease.back(inn(s, 0.35, i * 0.12))
    c.save()
    K.scaleAt(c, 0, -130, pop(0))
    K.circ(c, 0, -130, 28)
    fill(c, K.lg(c, 0, -158, 0, -102, '#E8D9CF', '#B9A79A'))
    stroke(c, WHITE, 3)
    ico(s, 'user', 0, -128, 14, rgba(INK, 0.5), 2.4)
    K.circ(c, 0, -102, 10)
    fill(c, col)
    text(s, '+', 0, -103, { size: 18, weight: 900, fill: WHITE })
    c.restore()
    const liked = s.still ? 1 : s.ph(2.4) < 0.5 ? 1 : 0
    const beat = s.still ? 1 : 1 + 0.25 * Math.max(0, Math.sin(s.ph(2.4) * TAU * 2)) * liked
    c.save()
    K.scaleAt(c, 0, -50, pop(1) * beat)
    K.heart(c, 0, -52, 26)
    K.shadow(s, 'rgba(0,0,0,0.3)', 4)
    fill(c, liked ? col : WHITE)
    K.noShadow(c)
    c.restore()
    if (!s.still && liked) {
      const u = (s.ph(2.4) * 2) % 1
      c.save()
      c.globalAlpha *= 1 - u
      K.heart(c, 16 + u * 10, -72 - u * 30, 8)
      fill(c, col)
      c.restore()
    }
    const nums = [s.str('n1', '124.6K'), s.str('n2', '2,341'), s.str('n3', '6,078')]
    nums.forEach((n, i) => {
      const y = -50 + i * 80
      if (i > 0) {
        c.save()
        K.scaleAt(c, 0, y, pop(i + 1))
        ico(s, i === 1 ? 'chat' : 'share', 0, y, 20, WHITE, 3.4)
        c.restore()
      }
      c.save()
      c.globalAlpha *= inn(s, 0.3, 0.2 + i * 0.12)
      text(s, n, 0, y + 36, { size: 15, font: F.en, weight: 700, fill: WHITE, sh: ['rgba(0,0,0,0.5)', 3] })
      c.restore()
    })
  }
})

add({
  id: 'pk-split-original-sound',
  name: '旋转唱片 + Original Sound 跑马灯',
  box: [330, 70],
  at: [0.45, 0.9],
  kw: 'original sound 原声 音乐 唱片 跑马灯 抖音 tiktok',
  note: '左边小唱片持续旋转，中间音符一个个飘出，右侧歌名在窄条里从右往左循环滚动',
  params: [pText('text', '歌名', 'Original Sound - vlog_daily'), pColor('accent', '唱片中心', '#FE2C55')],
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', '#FE2C55')
    c.save()
    c.translate(-136, 0)
    c.rotate(s.t * 2)
    K.circ(c, 0, 0, 24)
    fill(c, K.rg(c, 0, 0, 4, 24, '#333', '#0A0A0A'))
    for (let r = 10; r < 24; r += 4) {
      c.beginPath()
      c.arc(0, 0, r, 0, TAU)
      stroke(c, 'rgba(255,255,255,0.12)', 1)
    }
    K.circ(c, 0, 0, 8)
    fill(c, col)
    K.circ(c, 0, 0, 2)
    fill(c, WHITE)
    c.restore()
    if (!s.still) {
      for (let i = 0; i < 3; i += 1) {
        const u = (s.t * 0.7 + i / 3) % 1
        c.save()
        c.globalAlpha *= Math.sin(u * PI)
        ico(s, 'music', -136 + 18 + u * 22, -20 - u * 22, 6, WHITE, 1.6)
        c.restore()
      }
    }
    ico(s, 'music', -96, 0, 9, WHITE, 2.2)
    c.save()
    c.beginPath()
    c.rect(-70, -20, 236, 40)
    c.clip()
    const str = s.str('text', 'Original Sound - vlog_daily')
    c.font = K.font(18, F.en, 700)
    const w = c.measureText(str).width + 50
    const off = s.still ? 0 : (s.t * 40) % w
    // 跑马灯两头淡入淡出，滚出去的半个字不会硬贴着音符图标
    const fade = K.lg(c, -70, 0, 166, 0, [0, 'rgba(255,255,255,0)'], [0.12, WHITE], [0.9, WHITE], [1, 'rgba(255,255,255,0)'])
    for (let k = 0; k < 3; k += 1) text(s, str, -70 - off + k * w, 1, { size: 18, font: F.en, weight: 700, fill: fade, align: 'left' })
    c.restore()
  }
})

add({
  id: 'pk-split-play-count',
  name: '▶ 播放数（滚动计数）',
  box: [180, 60],
  at: [0.18, 0.95],
  kw: '播放数 播放量 浏览 小红书 封面 数据 计数',
  note: '白色描边 ▶ 弹出，后面的播放量数字从 0 快速滚到目标值，滚完轻轻一跳',
  params: [pText('num', '播放量', '236.4K')],
  draw: (s) => {
    const c = s.c
    const k = ease.back(inn(s, 0.35))
    c.save()
    K.scaleAt(c, -70, 0, k)
    c.beginPath()
    c.moveTo(-80, -15)
    c.lineTo(-56, 0)
    c.lineTo(-80, 15)
    c.closePath()
    c.lineJoin = 'round'
    K.shadow(s, 'rgba(0,0,0,0.4)', 4)
    stroke(c, WHITE, 4)
    K.noShadow(c)
    c.restore()
    const u = inn(s, 1, 0.2)
    const hop = s.still ? 0 : Math.max(0, Math.sin(K.clamp((s.t - 1.2) / 0.3, 0, 1) * PI)) * 4
    text(s, K.countUp(s.str('num', '236.4K'), u), -40, -hop, { size: 30, font: F.en, weight: 700, fill: WHITE, align: 'left', sh: ['rgba(0,0,0,0.5)', 5] })
  }
})

add({
  id: 'pk-split-shutter-bar',
  name: '录制按钮栏',
  box: [320, 90],
  at: [0.5, 0.93],
  kw: '录制 拍摄 快门 按钮 相机 ui 底栏 直播',
  note: '底部半透明栏里四个图标依次亮起，中间红色录制键外圈呼吸、按下时内芯变圆角方块',
  params: [pColor('accent', '录制键', RED)],
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', RED)
    rr(c, -160, -40, 320, 80, 40)
    fill(c, 'rgba(0,0,0,0.45)')
    const icons: Ico[] = ['home', 'image', 'star', 'user']
    const xs = [-125, -70, 70, 125]
    icons.forEach((ic, i) => {
      c.save()
      c.globalAlpha *= inn(s, 0.3, 0.1 + i * 0.1)
      ico(s, ic, xs[i], 0, 12, WHITE, 2.4)
      c.restore()
    })
    const pulse = 1 + 0.06 * s.osc(1.2)
    c.beginPath()
    c.arc(0, 0, 30 * pulse, 0, TAU)
    stroke(c, WHITE, 4)
    const rec = s.still ? 1 : K.clamp((s.ph(3) - 0.3) * 6, 0, 1)
    const r = 22 - rec * 8
    rr(c, -r, -r, r * 2, r * 2, r * (1 - rec * 0.7))
    K.glow(s, col, 8)
    fill(c, col)
    K.noShadow(c)
  }
})

add({
  id: 'pk-split-subtitle-blocks',
  name: '竖屏字幕块（逐条拉出）',
  box: [200, 200],
  at: [0.78, 0.4],
  kw: '字幕 字幕条 竖屏 文案 色块 逐行 文艺',
  note: '三条蓝色字幕块从右往左依次拉开，楷体白字随色块显出，像一句一句说出来',
  params: [pText('l1', '第一行', '有些风景'), pText('l2', '第二行', '只适合'), pText('l3', '第三行', '一个人看'), pColor('accent', '色块', '#2F6FD6')],
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', '#2F6FD6')
      ;[s.str('l1', '有些风景'), s.str('l2', '只适合'), s.str('l3', '一个人看')].forEach((str, i) => {
        if (!str) return
        const k = ease.out3(inn(s, 0.35, i * 0.45))
        c.font = K.font(30, F.kai, 700)
        const w = c.measureText(str).width + 24
        const y = -60 + i * 50
        c.save()
        c.beginPath()
        c.rect(90 - w * k, y - 21, w * k, 42)
        fill(c, rgba(col, 0.9))
        c.clip()
        text(s, str, 90 - w / 2, y + 1, { size: 30, font: F.kai, weight: 700, fill: WHITE })
        c.restore()
      })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 对比 / 标签
// ═══════════════════════════════════════════════════════════════════

add({
  id: 'pk-split-ba-slider',
  name: 'Before/After 滑动拖柄',
  box: [300, 220],
  at: [0.5, 0.5],
  kw: 'before after 对比 滑动 拖柄 前后 效果 改造 分屏',
  note: '一条竖白线从上往下画出，中间圆形拖柄带左右箭头来回滑动示意可拖，两侧 Before / After 胶囊标签',
  params: [pText('l1', '左标签', 'Before'), pText('l2', '右标签', 'After')],
  draw: (s) => {
    const c = s.c
    const x = s.still ? 0 : s.osc(2.6) * 40
    const k = ease.out3(inn(s, 0.4))
    c.beginPath()
    c.moveTo(x, -105)
    c.lineTo(x, -105 + 210 * k)
    K.shadow(s, 'rgba(0,0,0,0.4)', 6)
    stroke(c, WHITE, 4)
    const p = ease.back(inn(s, 0.35, 0.3))
    c.save()
    K.scaleAt(c, x, 0, p)
    K.circ(c, x, 0, 24)
    fill(c, WHITE)
    K.noShadow(c)
    c.beginPath()
    c.moveTo(x - 5, -9)
    c.lineTo(x - 13, 0)
    c.lineTo(x - 5, 9)
    c.moveTo(x + 5, -9)
    c.lineTo(x + 13, 0)
    c.lineTo(x + 5, 9)
    stroke(c, INK, 3.4)
    c.restore()
    const tag = (str: string, tx: number, dark: boolean, d: number): void => {
      const u = inn(s, 0.3, d)
      c.save()
      c.globalAlpha *= u
      c.font = K.font(18, F.en, 700)
      const w = c.measureText(str).width + 26
      rr(c, tx - w / 2, -96, w, 30, 15)
      fill(c, dark ? 'rgba(0,0,0,0.6)' : 'rgba(255,255,255,0.92)')
      text(s, str, tx, -80, { size: 18, font: F.en, weight: 700, fill: dark ? WHITE : INK })
      c.restore()
    }
    tag(s.str('l1', 'Before'), x - 80, true, 0.5)
    tag(s.str('l2', 'After'), x + 80, false, 0.6)
  }
})

add({
  id: 'pk-split-vs-bolt',
  name: 'VS 描边闪电徽',
  box: [200, 170],
  at: [0.5, 0.5],
  kw: 'vs 对比 pk 对决 比较 闪电 分屏 中间',
  note: 'VS 斜体大字砸进画面带回弹，背后一道黄色闪电劈下，两侧火花四溅，之后轻微抖动',
  params: [pColor('accent', '描边色', '#4C8DFF'), pColor('accent2', '闪电色', SUN)],
  draw: (s) => {
    const c = s.c
    const a = s.col('accent', '#4C8DFF')
    const b = s.col('accent2', SUN)
    const bolt = inn(s, 0.2)
    c.save()
    c.globalAlpha *= bolt
    c.beginPath()
    c.moveTo(18, -80)
    c.lineTo(-14, -6)
    c.lineTo(10, -6)
    c.lineTo(-18, 80)
    c.lineTo(30, -16)
    c.lineTo(6, -16)
    c.lineTo(30, -80)
    c.closePath()
    K.glow(s, b, 14)
    fill(c, b)
    c.restore()
    const k = s.still ? 1 : ease.back(inn(s, 0.35, 0.15), 3)
    const shake = s.still ? 0 : s.osc(0.2) * 1.2
    c.save()
    c.translate(shake, 0)
    K.scaleAt(c, 0, 0, 2 - k)
    c.globalAlpha *= Math.min(1, k)
    c.rotate(-0.12)
    text(s, 'VS', 0, 0, { size: 96, font: F.black, weight: 900, italic: true, fill: WHITE, st: [[INK, 22], [a, 14]], sh: ['rgba(0,0,0,0.4)', 10, 4] })
    c.restore()
    if (!s.still) K.sparks(s, { n: 14, t0: 0.3, r0: 30, r1: 95, colors: [b, WHITE, a], kind: 'star', size: 5 })
  }
})

add({
  id: 'pk-split-location-pill',
  name: '定位胶囊标签',
  box: [230, 70],
  at: [0.7, 0.9],
  kw: '定位 地点 位置 旅行日记 打卡 胶囊 标签 地名',
  note: '白色胶囊从左拉开，定位针掉下来落进胶囊里弹两下，地名逐字出现',
  params: [pText('text', '地点', '旅行日记'), pColor('accent', '定位针', '#FF5B5B'), pColor('accent2', '胶囊', WHITE)],
  draw: (s) => {
    const c = s.c
    const pin = s.col('accent', '#FF5B5B')
    const bg = s.col('accent2', WHITE)
    const str = s.str('text', '旅行日记')
    c.font = K.font(24, F.hei, 800)
    const w = c.measureText(str).width + 72
    const k = ease.out3(inn(s, 0.4))
    rr(c, -w / 2, -24, w * k, 48, 24)
    K.shadow(s, 'rgba(0,0,0,0.25)', 8, 3)
    fill(c, bg)
    K.noShadow(c)
    const drop = s.still ? 0 : (1 - ease.bounce(inn(s, 0.6, 0.3))) * -60
    c.save()
    c.translate(-w / 2 + 26, drop)
    K.pin(c, 0, -2, 12)
    fill(c, pin)
    K.circ(c, 0, -6, 4)
    fill(c, WHITE)
    c.restore()
    const n = [...str].length
    const shown = s.still ? str : [...str].slice(0, Math.ceil(n * inn(s, 0.5, 0.6))).join('')
    text(s, shown, -w / 2 + 46, 1, { size: 24, weight: 800, fill: K.inkOn(bg), align: 'left' })
  }
})

add({
  id: 'pk-split-number-card',
  name: '编号说明卡',
  box: [260, 100],
  at: [0.7, 0.3],
  kw: '编号 说明 卡片 01 步骤 要点 三分法 注释',
  note: '白卡从右滑入，左侧深蓝编号块里数字翻牌，标题加粗、下面灰色说明一行慢慢写出',
  params: [pText('num', '编号', '01'), pText('title', '标题', '人物特写'), pText('sub', '说明', '展示人物情绪表情'), pColor('accent', '编号色', '#1F4E8C')],
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', '#1F4E8C')
    const k = ease.out3(inn(s, 0.45))
    c.save()
    c.translate((1 - k) * 60, 0)
    c.globalAlpha *= k
    card(s, -125, -44, 250, 88, 14)
    rr(c, -110, -32, 40, 34, 8)
    fill(c, col)
    const flip = s.still ? 1 : ease.back(inn(s, 0.3, 0.35))
    c.save()
    c.translate(-90, -15)
    c.scale(1, Math.max(0.05, flip))
    text(s, s.str('num', '01'), 0, 0, { size: 20, font: F.cond, weight: 700, fill: WHITE })
    c.restore()
    text(s, s.str('title', '人物特写'), -60, -15, { size: 26, weight: 900, fill: '#14243A', align: 'left', maxW: 170 })
    const sub = s.str('sub', '展示人物情绪表情')
    const n = [...sub].length
    text(s, s.still ? sub : [...sub].slice(0, Math.ceil(n * inn(s, 0.6, 0.6))).join(''), -110, 22, { size: 18, weight: 500, fill: '#5B6678', align: 'left', maxW: 225 })
    c.restore()
  }
})

add({
  id: 'pk-split-tape-label',
  name: '胶带手写标签',
  box: [200, 70],
  at: [0.25, 0.9],
  kw: '胶带 标签 before after casual chic 手写 和纸胶带 穿搭',
  note: '一截彩色和纸胶带从左撕开贴上，半透明纹理，手写英文随胶带出现，贴好后轻微翘一下',
  params: [pText('text', '文字', 'Before'), pColor('accent', '胶带色', '#6FB8FF'), pColor('accent2', '字色', WHITE)],
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', '#6FB8FF')
    const str = s.str('text', 'Before')
    c.font = K.font(34, F.script, 700)
    const w = c.measureText(str).width + 50
    const k = ease.out3(inn(s, 0.4))
    const lift = s.still ? 0 : Math.max(0, Math.sin(K.clamp((s.t - 0.5) / 0.4, 0, 1) * PI)) * 0.05
    c.save()
    c.rotate(-0.12 + lift)
    c.beginPath()
    c.rect(-w / 2 - 10, -40, (w + 20) * k, 80)
    c.clip()
    tapeStrip(s, 0, 0, w, 46, 0, rgba(col, 0.9))
    for (let i = 0; i < 6; i += 1) {
      c.fillStyle = 'rgba(255,255,255,0.12)'
      c.fillRect(-w / 2 + i * (w / 6), -23, w / 12, 46)
    }
    text(s, str, 0, 2, { size: 34, font: F.script, weight: 700, fill: s.col('accent2', WHITE), sh: ['rgba(0,0,0,0.2)', 3, 1] })
    c.restore()
  }
})

add({
  id: 'pk-split-brush-label',
  name: '粉色笔刷标签',
  box: [240, 110],
  at: [0.72, 0.9],
  kw: '笔刷 标签 makeup tutorial 美妆 教程 小红书 封面 涂抹',
  note: '一笔粉色马克笔从左往右刷出（两头不齐、带飞白），两行手写黑字随笔刷显现',
  params: [pText('l1', '第一行', 'Makeup ♡'), pText('l2', '第二行', 'Tutorial'), pColor('accent', '笔刷色', '#FF9AD0')],
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', '#FF9AD0')
    const k = ease.out3(inn(s, 0.45))
    c.save()
    c.rotate(-0.16)
    c.beginPath()
    c.moveTo(-110, -40)
    c.lineTo(-110 + 225 * k, -48)
    c.lineTo(-110 + 215 * k, 42)
    c.lineTo(-104, 46)
    c.closePath()
    fill(c, col)
    c.globalAlpha *= 0.5
    for (let i = 0; i < 3; i += 1) {
      c.fillRect(-100, 46 + i * 4, 180 * k * (1 - i * 0.2), 2)
    }
    c.restore()
    c.save()
    c.rotate(-0.16)
    c.beginPath()
    c.rect(-112, -60, 230 * k, 120)
    c.clip()
    text(s, s.str('l1', 'Makeup ♡'), 0, -16, { size: 34, font: F.script, weight: 700, fill: INK })
    text(s, s.str('l2', 'Tutorial'), 6, 22, { size: 34, font: F.script, weight: 700, fill: INK })
    c.restore()
  }
})

add({
  id: 'pk-split-hashtags',
  name: '彩色话题标签串',
  box: [200, 260],
  at: [0.78, 0.35],
  kw: '话题 标签 hashtag # 关键词 旅行 美食 生活 日常',
  note: '四枚彩色 # 胶囊从右侧逐个弹入并轻微错位，弹完各自上下浮动',
  params: [pText('t1', '标签1', '旅行'), pText('t2', '标签2', '美食'), pText('t3', '标签3', '生活'), pText('t4', '标签4', '日常')],
  draw: (s) => {
    const c = s.c
    const cols = ['#FF7BA6', '#FFD84D', '#5DDC9A', '#58B4FF']
      ;['t1', 't2', 't3', 't4'].forEach((key, i) => {
        const str = s.str(key, ['旅行', '美食', '生活', '日常'][i])
        if (!str) return
        const k = ease.back(inn(s, 0.35, i * 0.15))
        const y = -96 + i * 64 + s.osc(2.2, i * 0.25) * 3
        const x = (i % 2 ? 14 : -6) + (1 - k) * 80
        c.font = K.font(28, F.hei, 900)
        const w = c.measureText(`# ${str}`).width + 34
        c.save()
        c.globalAlpha *= Math.min(1, k)
        rr(c, x - w / 2, y - 24, w, 48, 24)
        K.shadow(s, 'rgba(0,0,0,0.22)', 8, 3)
        fill(c, cols[i])
        K.noShadow(c)
        text(s, `# ${str}`, x, y + 1, { size: 28, weight: 900, fill: i === 1 ? '#3A2A00' : WHITE })
        c.restore()
      })
  }
})

add({
  id: 'pk-split-info-pills',
  name: '信息胶囊组（地点/时间/天气/心情）',
  box: [220, 250],
  at: [0.78, 0.45],
  kw: '信息 胶囊 地点 时间 天气 心情 旅行 vlog 记录',
  note: '四枚白色胶囊从左依次滑入，每枚前面一个线稿图标（定位/时钟/太阳/爱心）点亮成主色',
  params: [pText('t1', '地点', '大理·洱海'), pText('t2', '时间', '2026.10.04'), pText('t3', '天气', '晴 24°C'), pText('t4', '心情', '心情超好'), pColor('accent', '图标色', NAVY)],
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', NAVY)
    const icons: Ico[] = ['pin', 'clock', 'sun', 'heart']
      ;['t1', 't2', 't3', 't4'].forEach((key, i) => {
        const str = s.str(key, ['大理·洱海', '2026.10.04', '晴 24°C', '心情超好'][i])
        const k = ease.out3(inn(s, 0.4, i * 0.15))
        const y = -90 + i * 60
        c.save()
        c.globalAlpha *= k
        c.translate(-(1 - k) * 50, 0)
        c.font = K.font(22, F.hei, 700)
        const w = c.measureText(str).width + 64
        rr(c, -100, y - 22, w, 44, 22)
        K.shadow(s, 'rgba(0,0,0,0.2)', 6, 2)
        fill(c, WHITE)
        K.noShadow(c)
        ico(s, icons[i], -76, y, 10, inn(s, 0.2, 0.3 + i * 0.15) >= 1 ? col : '#A0A8B4', 2.4)
        text(s, str, -58, y + 1, { size: 22, weight: 700, fill: col, align: 'left' })
        c.restore()
      })
  }
})

add({
  id: 'pk-split-role-tag',
  name: '角色方块标签（我/风景/出发）',
  box: [220, 70],
  at: [0.2, 0.1],
  kw: '角色 标签 我 风景 出发 方块 黑白 分屏 说明',
  note: '三枚白底黑字方块标签依次盖章式落下（先放大再压实），带一点倾斜',
  params: [pText('t1', '标签1', '我'), pText('t2', '标签2', '风景'), pText('t3', '标签3', '出发')],
  draw: (s) => {
    const c = s.c
      ;['t1', 't2', 't3'].forEach((key, i) => {
        const str = s.str(key, ['我', '风景', '出发'][i])
        if (!str) return
        const u = inn(s, 0.3, i * 0.2)
        const sc = s.still ? 1 : u < 1 ? 1.8 - 0.8 * ease.out3(u) : 1
        c.font = K.font(28, F.hei, 900)
        const w = c.measureText(str).width + 26
        const x = -72 + i * 72
        c.save()
        c.globalAlpha *= Math.min(1, u * 2)
        c.translate(x, 0)
        c.rotate((i - 1) * 0.06)
        c.scale(sc, sc)
        rr(c, -w / 2, -22, w, 44, 6)
        K.shadow(s, 'rgba(0,0,0,0.3)', 6, 3)
        fill(c, WHITE)
        K.noShadow(c)
        text(s, str, 0, 1, { size: 28, weight: 900, fill: INK })
        c.restore()
      })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 纸张 / 胶片 / 时间轴 / 涂鸦
// ═══════════════════════════════════════════════════════════════════

add({
  id: 'pk-split-chat-bubbles',
  name: '聊天气泡组（带正在输入）',
  box: [280, 220],
  at: [0.5, 0.3],
  kw: '聊天 对话 气泡 微信 消息 正在输入 对话框 分屏',
  note: '先出现「…」正在输入跳动，随后左侧白气泡弹出，再右侧绿气泡回话，最后一条小的再接一句',
  params: [pText('l1', '第1句', '今天去哪里玩呀？'), pText('l2', '第2句', '去海边！'), pText('l3', '第3句', '拍很多照片哦~'), pColor('accent', '回复色', '#C8F0B8')],
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', '#C8F0B8')
    const rows: Array<[string, boolean, number]> = [
      [s.str('l1', '今天去哪里玩呀？'), true, 0.5],
      [s.str('l2', '去海边！'), false, 1.1],
      [s.str('l3', '拍很多照片哦~'), true, 1.7]
    ]
    rows.forEach(([str, left, at], i) => {
      if (!str) return
      const y = -80 + i * 66
      const u = s.still ? 1 : K.clamp((s.t - at) / 0.35, 0, 1)
      if (!s.still && s.t > at - 0.5 && u <= 0) {
        rr(c, left ? -130 : 70, y - 16, 60, 32, 16)
        fill(c, rgba(WHITE, 0.9))
        for (let d = 0; d < 3; d += 1) {
          K.circ(c, (left ? -112 : 88) + d * 12, y - Math.max(0, Math.sin((s.t * 3 - d * 0.25) * TAU)) * 4, 3.4)
          fill(c, '#9AA0B4')
        }
        return
      }
      if (u <= 0) return
      c.font = K.font(22, F.hei, 600)
      const w = Math.min(250, c.measureText(str).width + 34)
      const x0 = left ? -130 : 130 - w
      const k = ease.back(u)
      c.save()
      K.scaleAt(c, left ? x0 : x0 + w, y, k)
      K.bubble(c, x0, y - 22, w, 44, 18, left ? x0 - 8 : x0 + w + 8, y + 16, 10)
      K.shadow(s, 'rgba(0,0,0,0.18)', 6, 2)
      fill(c, left ? WHITE : col)
      K.noShadow(c)
      text(s, str, x0 + w / 2, y + 1, { size: 22, weight: 600, fill: INK, maxW: w - 20 })
      c.restore()
    })
  }
})

add({
  id: 'pk-split-happy-note',
  name: '黄色对话贴·今天也要开心呀',
  box: [240, 130],
  at: [0.65, 0.8],
  kw: '今天也要开心呀 开心 对话贴 黄色 可爱 治愈 便签',
  note: '黄色圆角对话贴弹出，黑色粗描边，字逐个蹦出，末尾小红心跳动',
  params: [pText('text', '文字', '今天也要开心呀'), pColor('accent', '底色', '#FFE34D')],
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', '#FFE34D')
    const k = ease.back(inn(s, 0.4), 2.2)
    c.save()
    K.scaleAt(c, 0, 0, k)
    c.rotate(-0.06)
    K.bubble(c, -110, -44, 220, 82, 26, -60, 62, 18)
    K.shadow(s, 'rgba(0,0,0,0.25)', 8, 3)
    fill(c, col)
    K.noShadow(c)
    stroke(c, INK, 4)
    const str = s.str('text', '今天也要开心呀')
    const chars = [...str]
    c.font = K.font(28, F.fun, 900)
    const w = c.measureText(str).width
    let x = -w / 2 - 10
    chars.forEach((ch, i) => {
      const cw = c.measureText(ch).width
      const u = s.still ? 1 : ease.back(K.clamp((s.t - 0.3 - i * 0.07) / 0.25, 0, 1))
      c.save()
      K.scaleAt(c, x + cw / 2, -2, u)
      text(s, ch, x + cw / 2, -2, { size: 28, font: F.fun, weight: 900, fill: INK })
      c.restore()
      x += cw
    })
    const beat = s.still ? 1 : 1 + 0.2 * Math.max(0, Math.sin(s.t * 6))
    c.save()
    K.scaleAt(c, x + 16, -4, beat * inn(s, 0.2, 0.3 + chars.length * 0.07))
    K.heart(c, x + 16, -4, 12)
    fill(c, '#FF4D6D')
    c.restore()
    c.restore()
  }
})

add({
  id: 'pk-split-polaroid-clip',
  name: '拍立得 + 回形针 + 小雏菊',
  box: [210, 250],
  at: [0.5, 0.45],
  kw: '拍立得 相框 回形针 雏菊 复古 memories 回忆 照片',
  note: '拍立得从上方落下微微晃动停稳，回形针夹在右上，左下两朵小雏菊依次绽开，底边手写 Memories',
  params: [pText('text', '手写', 'Memories'), pColor('accent', '字色', '#8A6A4A')],
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', '#8A6A4A')
    const u = inn(s, 0.6)
    const sway = s.still ? 0 : (1 - u) * Math.sin(u * 12) * 0.12
    c.save()
    c.translate(0, -(1 - ease.out3(u)) * 80)
    c.rotate(-0.05 + sway)
    card(s, -90, -110, 180, 220, 6, '#FFFDF8')
    scene(s, -76, -96, 152, 150, 0)
    text(s, s.str('text', 'Memories'), 0, 82, { size: 28, font: F.script, weight: 700, fill: col })
    // 回形针
    c.save()
    c.translate(56, -114)
    c.rotate(0.15)
    c.beginPath()
    c.moveTo(-6, 26)
    c.lineTo(-6, -10)
    c.arc(0, -10, 6, PI, 0)
    c.lineTo(6, 20)
    c.arc(-1, 20, 7, 0, PI)
    c.lineTo(-8, -6)
    stroke(c, '#9AA3AE', 2.6)
    c.restore()
    c.restore()
    const daisy = (x: number, y: number, r: number, d: number): void => {
      const k = ease.back(inn(s, 0.4, d))
      if (k <= 0) return
      for (let i = 0; i < 10; i += 1) {
        const a = (i / 10) * TAU + (s.still ? 0 : s.t * 0.3)
        K.ell(c, x + Math.cos(a) * r * 0.9 * k, y + Math.sin(a) * r * 0.9 * k, r * 0.6 * k, r * 0.24 * k, a)
        fill(c, WHITE)
      }
      K.circ(c, x, y, r * 0.38 * k)
      fill(c, '#F2C94C')
    }
    daisy(-84, 92, 14, 0.6)
    daisy(-58, 112, 10, 0.75)
  }
})

add({
  id: 'pk-split-torn-checklist',
  name: '撕纸清单（逐条打勾）',
  box: [200, 230],
  at: [0.75, 0.35],
  kw: '清单 打勾 checklist 撕纸 待办 步骤 美妆 护肤 购物',
  note: '一张撕边便签纸展开，五条项目依次被手写勾勾上，勾是一笔画出来的',
  params: [pText('list', '清单（/分隔）', 'Foundation/Eyeshadow/Blush/Lipstick/Brush'), pColor('accent', '纸色', '#F5F1E8')],
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', '#F5F1E8')
    const k = ease.out3(inn(s, 0.4))
    c.save()
    c.rotate(0.04)
    c.scale(1, Math.max(0.05, k))
    c.beginPath()
    const n = 16
    for (let i = 0; i <= n; i += 1) c.lineTo(-90 + (180 * i) / n, -108 + (K.rnd(i, 3) - 0.5) * 8)
    for (let i = 0; i <= n; i += 1) c.lineTo(90 + (K.rnd(i, 4) - 0.5) * 6, -108 + (216 * i) / n)
    for (let i = n; i >= 0; i -= 1) c.lineTo(-90 + (180 * i) / n, 108 + (K.rnd(i, 5) - 0.5) * 8)
    c.closePath()
    K.shadow(s, 'rgba(0,0,0,0.25)', 10, 4)
    fill(c, col)
    K.noShadow(c)
    c.restore()
    const items = s.str('list', 'Foundation/Eyeshadow/Blush/Lipstick/Brush').split('/').filter(Boolean).slice(0, 6)
    items.forEach((it, i) => {
      const y = -80 + i * (170 / Math.max(1, items.length - 1 || 1))
      const u = inn(s, 0.3, 0.4 + i * 0.25)
      c.save()
      c.globalAlpha *= Math.min(1, u * 3)
      K.trim(c, K.checkPts(-74, y, 14), u)
      stroke(c, INK, 3)
      text(s, it, -50, y, { size: 22, font: F.hand, weight: 700, fill: INK, align: 'left', maxW: 130 })
      c.restore()
    })
  }
})

add({
  id: 'pk-split-film-strip',
  name: '胶片条（三帧滚动）',
  box: [320, 130],
  at: [0.5, 0.5],
  kw: '胶片 胶卷 电影 齿孔 film kodak 复古 横向 底片',
  note: '黑色胶片横穿画面，上下齿孔和三格画面持续向左滚动，片边印着橙色 KODAK 400 和帧号',
  params: [pColor('accent', '片边字色', '#FFB13D')],
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', '#FFB13D')
    const k = ease.out3(inn(s, 0.5))
    c.save()
    c.beginPath()
    c.rect(-160 * k, -70, 320 * k, 140)
    c.clip()
    rr(c, -170, -58, 340, 116, 4)
    fill(c, '#0E0F12')
    const off = s.still ? 0 : (s.t * 30) % 22
    for (let x = -176 - off; x < 176; x += 22) {
      rr(c, x, -52, 12, 9, 2)
      fill(c, rgba(WHITE, 0.9))
      rr(c, x, 43, 12, 9, 2)
      fill(c, rgba(WHITE, 0.9))
    }
    const foff = s.still ? 0 : (s.t * 30) % 108
    for (let i = -1; i < 4; i += 1) {
      const x = -162 + i * 108 - foff
      scene(s, x, -36, 98, 72, ((i + 3) % 3) as 0 | 1 | 2, 0)
      text(s, `${12 + i}A`, x + 49, 44, { size: 8, font: F.cond, weight: 700, fill: col })
    }
    text(s, 'KODAK 400', -120, -62, { size: 9, font: F.cond, weight: 700, fill: col })
    c.restore()
  }
})

add({
  id: 'pk-split-timeline',
  name: '竖向时间轴（出发→返程）',
  box: [160, 300],
  at: [0.15, 0.5],
  kw: '时间轴 时间线 行程 出发 抵达 游玩 返程 节点 步骤 旅行',
  note: '竖线从上往下画出，经过每个节点时圆点弹出并放一圈波纹，编号和文字跟着滑入',
  params: [pText('list', '节点（/分隔）', '01 出发/02 抵达/03 游玩/04 返程'), pColor('accent', '节点色', '#7CC4FF')],
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', '#7CC4FF')
    const items = s.str('list', '01 出发/02 抵达/03 游玩/04 返程').split('/').filter(Boolean).slice(0, 6)
    const n = Math.max(1, items.length)
    const gap = 260 / Math.max(1, n - 1)
    const k = inn(s, 0.4 * n)
    c.beginPath()
    c.moveTo(-60, -130)
    c.lineTo(-60, -130 + 260 * k)
    stroke(c, rgba(WHITE, 0.8), 3)
    items.forEach((it, i) => {
      const y = -130 + i * gap
      const u = s.still ? 1 : K.clamp((k * (n - 1) - i) * 3 + 1, 0, 1)
      if (u <= 0) return
      c.save()
      K.scaleAt(c, -60, y, ease.back(u))
      K.circ(c, -60, y, 8)
      fill(c, WHITE)
      c.beginPath()
      c.arc(-60, y, 14, 0, TAU)
      stroke(c, col, 2)
      c.restore()
      if (!s.still) K.ring(s, -60, y, 0.4 * i * (n > 1 ? 1 : 0) + 0.1, 8, 26, col, 2, 0.5)
      const [num, ...rest] = it.split(' ')
      c.save()
      c.globalAlpha *= u
      c.translate((1 - u) * 20, 0)
      text(s, num ?? '', -36, y - 12, { size: 22, font: F.cond, weight: 700, fill: WHITE, align: 'left' })
      text(s, rest.join(' '), -36, y + 14, { size: 20, weight: 700, fill: rgba(WHITE, 0.85), align: 'left' })
      c.restore()
    })
  }
})

add({
  id: 'pk-split-doodle-set',
  name: '手绘涂鸦组（心/星/太阳/皇冠/箭头）',
  box: [260, 200],
  at: [0.5, 0.5],
  kw: '涂鸦 手绘 爱心 星星 太阳 皇冠 箭头 可爱 装饰 白线',
  note: '五个白色线稿涂鸦依次一笔画出：皇冠、爱心、太阳、星星、弯箭头，画完各自轻轻摆动',
  params: [pColor('accent', '线色', WHITE), pColor('accent2', '点缀色', '#FF8BC8')],
  draw: (s) => {
    const c = s.c
    const a = s.col('accent', WHITE)
    const b = s.col('accent2', '#FF8BC8')
    const draw = (d: number, fn: () => void, x: number, y: number, col: string): void => {
      const u = inn(s, 0.35, d)
      if (u <= 0) return
      c.save()
      c.translate(x, y)
      c.rotate(s.osc(2, d) * 0.08)
      c.scale(u, u)
      fn()
      K.glow(s, col, 5)
      stroke(c, col, 3.4)
      c.restore()
    }
    draw(0, () => {
      c.beginPath()
      c.moveTo(-22, 12)
      c.lineTo(-22, -10)
      c.lineTo(-10, 2)
      c.lineTo(0, -16)
      c.lineTo(10, 2)
      c.lineTo(22, -10)
      c.lineTo(22, 12)
      c.closePath()
    }, -90, -60, '#FFD95A')
    draw(0.2, () => {
      c.beginPath()
      K.heart(c, 0, 0, 22)
    }, 0, -66, b)
    draw(0.4, () => {
      c.beginPath()
      c.arc(0, 0, 12, 0, TAU)
      for (let i = 0; i < 8; i += 1) {
        const t = (i / 8) * TAU
        c.moveTo(Math.cos(t) * 18, Math.sin(t) * 18)
        c.lineTo(Math.cos(t) * 26, Math.sin(t) * 26)
      }
    }, 92, -54, a)
    draw(0.6, () => {
      c.beginPath()
      K.star(c, 0, 0, 22, 10, 5)
    }, -70, 50, a)
    draw(0.8, () => {
      c.beginPath()
      c.moveTo(-34, 10)
      c.quadraticCurveTo(0, -30, 34, 0)
      c.moveTo(20, -12)
      c.lineTo(34, 0)
      c.lineTo(18, 10)
    }, 60, 56, a)
  }
})

add({
  id: 'pk-split-paper-plane',
  name: '纸飞机 + 虚线轨迹',
  box: [300, 180],
  at: [0.6, 0.2],
  kw: '纸飞机 飞机 虚线 轨迹 出发 旅行 梦想 远方 路线',
  note: '纸飞机沿 S 形虚线轨迹飞行，身后虚线一段段画出，飞到终点后绕个小圈再停下',
  params: [pColor('accent', '线色', WHITE)],
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', WHITE)
    const pts = [
      ...K.bez([-140, 70], [-80, 100], [-40, -20], [20, 0], 30),
      ...K.bez([20, 0], [80, 20], [90, -70], [130, -60], 30).slice(1)
    ]
    const u = s.still ? 1 : ease.io2(K.clamp(s.t / 2.2, 0, 1))
    c.save()
    c.setLineDash([6, 7])
    K.trim(c, pts, u)
    stroke(c, rgba(col, 0.85), 2.4)
    c.restore()
    const p = K.along(pts, Math.max(0.001, u))
    c.save()
    c.translate(p.x, p.y + (u >= 1 ? s.osc(1.6) * 4 : 0))
    c.rotate(p.a)
    c.beginPath()
    c.moveTo(22, 0)
    c.lineTo(-18, -14)
    c.lineTo(-8, 0)
    c.lineTo(-18, 14)
    c.closePath()
    K.shadow(s, 'rgba(0,0,0,0.3)', 5, 2)
    fill(c, WHITE)
    K.noShadow(c)
    c.beginPath()
    c.moveTo(22, 0)
    c.lineTo(-8, 0)
    stroke(c, '#C9D3E0', 2)
    c.restore()
  }
})

add({
  id: 'pk-split-cat-ears',
  name: '猫耳贴纸',
  box: [220, 120],
  at: [0.5, 0.15],
  kw: '猫耳 猫咪 可爱 头饰 萌 卖萌 喵 胡须 自拍',
  note: '两只粉色猫耳从下往上冒出、左右交替轻抖，两侧三根胡须跟着弹，中间小鼻子',
  params: [pColor('accent', '耳朵', '#FFB6CF')],
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', '#FFB6CF')
    const u = ease.back(inn(s, 0.45))
    for (const d of [-1, 1]) {
      c.save()
      c.translate(d * 62, 30 - u * 30)
      c.rotate(d * 0.22 + (s.still ? 0 : Math.sin(s.t * 6 + d) * 0.06 * (Math.sin(s.t * 1.3) > 0.7 ? 1 : 0)))
      c.beginPath()
      c.moveTo(-34, 28)
      c.quadraticCurveTo(-30, -30, -4, -46)
      c.quadraticCurveTo(26, -24, 34, 28)
      c.closePath()
      K.shadow(s, 'rgba(0,0,0,0.25)', 6, 2)
      fill(c, WHITE)
      K.noShadow(c)
      stroke(c, INK, 3)
      c.beginPath()
      c.moveTo(-20, 20)
      c.quadraticCurveTo(-16, -16, -4, -28)
      c.quadraticCurveTo(14, -12, 20, 20)
      c.closePath()
      fill(c, col)
      c.restore()
    }
    const w = inn(s, 0.3, 0.4)
    for (const d of [-1, 1]) {
      for (let i = 0; i < 3; i += 1) {
        const wob = s.still ? 0 : Math.sin(s.t * 5 + i) * 1.5
        c.beginPath()
        c.moveTo(d * 30, 44 + i * 8)
        c.lineTo(d * (30 + 50 * w), 38 + i * 12 + wob)
        stroke(c, rgba(WHITE, 0.95), 2.2)
      }
    }
    c.beginPath()
    c.moveTo(-6, 44)
    c.lineTo(6, 44)
    c.lineTo(0, 51)
    c.closePath()
    fill(c, col)
  }
})

add({
  id: 'pk-split-compass',
  name: '复古指南针',
  box: [150, 160],
  at: [0.85, 0.88],
  kw: '指南针 罗盘 方向 地图 旅行 探险 路线 north',
  note: '米色表盘弹出，指针先大幅乱摆再阻尼回正指北，刻度一圈，N 字母在顶上',
  params: [pColor('accent', '北针', '#E25B45'), pColor('accent2', '表盘', '#F5EAD3')],
  draw: (s) => {
    const c = s.c
    const a = s.col('accent', '#E25B45')
    const b = s.col('accent2', '#F5EAD3')
    const k = ease.back(inn(s, 0.4))
    c.save()
    c.scale(k, k)
    K.circ(c, 0, 6, 58)
    K.shadow(s, 'rgba(0,0,0,0.3)', 10, 4)
    fill(c, '#7A5A3A')
    K.noShadow(c)
    K.circ(c, 0, 6, 50)
    fill(c, b)
    for (let i = 0; i < 24; i += 1) {
      const t = (i / 24) * TAU
      const r0 = i % 6 === 0 ? 38 : 43
      c.beginPath()
      c.moveTo(Math.cos(t) * r0, 6 + Math.sin(t) * r0)
      c.lineTo(Math.cos(t) * 47, 6 + Math.sin(t) * 47)
      stroke(c, '#7A5A3A', i % 6 === 0 ? 2.4 : 1.2)
    }
    text(s, 'N', 0, -24, { size: 16, font: F.serif, weight: 700, fill: '#7A5A3A' })
    const sw = s.still ? 0 : Math.exp(-s.t * 1.6) * Math.sin(s.t * 9) * 1.2 + Math.sin(s.t * 1.3) * 0.04
    c.save()
    c.translate(0, 6)
    c.rotate(sw)
    c.beginPath()
    c.moveTo(0, -36)
    c.lineTo(7, 0)
    c.lineTo(-7, 0)
    c.closePath()
    fill(c, a)
    c.beginPath()
    c.moveTo(0, 36)
    c.lineTo(7, 0)
    c.lineTo(-7, 0)
    c.closePath()
    fill(c, '#3E5A78')
    K.circ(c, 0, 0, 4)
    fill(c, WHITE)
    c.restore()
    c.restore()
  }
})

add({
  id: 'pk-split-page-dots',
  name: '轮播分页点 ① ② ③',
  box: [200, 60],
  at: [0.5, 0.82],
  kw: '分页 页码 轮播 圆点 指示器 第几页 切换 滑动',
  note: '三枚编号圆点，当前页实心白底黑字、其余空心，按节奏轮流切换，切换时有个弹一下',
  params: [pText('num', '页数', '3'), pColor('accent', '颜色', WHITE)],
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', WHITE)
    const n = Math.max(2, Math.min(6, Math.round(Number(s.str('num', '3')) || 3)))
    const per = 1.2
    const cur = s.still ? 0 : Math.floor(s.t / per) % n
    const pop = s.still ? 1 : ease.back(K.clamp(((s.t % per) / per) * 4, 0, 1))
    for (let i = 0; i < n; i += 1) {
      const x = (i - (n - 1) / 2) * 50
      const on = i === cur
      c.save()
      c.globalAlpha *= inn(s, 0.3, i * 0.08)
      if (on) K.scaleAt(c, x, 0, 0.8 + 0.2 * pop)
      K.circ(c, x, 0, 16)
      if (on) fill(c, col)
      else stroke(c, col, 2.4)
      text(s, String(i + 1), x, 1, { size: 18, font: F.en, weight: 700, fill: on ? INK : col })
      c.restore()
    }
  }
})

add({
  id: 'pk-split-step-icons',
  name: '步骤图标栏（Clean/Base/Eye/Lip）',
  box: [320, 110],
  at: [0.5, 0.86],
  kw: '步骤 流程 图标 美妆 化妆 护肤 教程 clean base eye lip',
  note: '四个圆形线稿图标从左到右依次点亮成粉色并放大一下，下方英文小字，图标之间虚线连接',
  params: [pText('list', '步骤（/分隔）', 'Clean/Base/Eye/Lip'), pColor('accent', '点亮色', '#FF8BC8')],
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', '#FF8BC8')
    const items = s.str('list', 'Clean/Base/Eye/Lip').split('/').filter(Boolean).slice(0, 5)
    const icons: Ico[] = ['face', 'brush', 'eye', 'lip', 'star']
    const n = Math.max(1, items.length)
    const gap = 300 / n
    const cur = s.still ? n - 1 : Math.floor(s.t / 0.8) % n
    items.forEach((it, i) => {
      const x = -150 + gap * (i + 0.5)
      const u = ease.back(inn(s, 0.3, i * 0.12))
      const on = i <= cur
      if (i < n - 1) {
        c.save()
        c.setLineDash([3, 5])
        c.beginPath()
        c.moveTo(x + 30, -10)
        c.lineTo(x + gap - 30, -10)
        stroke(c, rgba(WHITE, 0.5), 2)
        c.restore()
      }
      c.save()
      K.scaleAt(c, x, -10, u * (i === cur && !s.still ? 1.12 : 1))
      K.circ(c, x, -10, 26)
      fill(c, on ? rgba(col, 0.25) : 'rgba(0,0,0,0.25)')
      c.beginPath()
      c.arc(x, -10, 26, 0, TAU)
      stroke(c, on ? col : WHITE, 2.4)
      ico(s, icons[i] ?? 'star', x, -10, 12, on ? col : WHITE, 2.4)
      c.restore()
      text(s, it, x, 34, { size: 15, font: F.en, weight: 600, fill: rgba(WHITE, 0.9) })
    })
  }
})

add({
  id: 'pk-split-circle-note',
  name: '手绘椭圆圈注',
  box: [200, 110],
  at: [0.8, 0.07],
  kw: '圈注 圈起来 椭圆 手绘 重点 1 day 强调 标记',
  note: '一笔手绘椭圆绕字圈一圈多（首尾不闭合），里面手写字随后写出',
  params: [pText('text', '文字', '1 Day'), pColor('accent', '线色', WHITE)],
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', WHITE)
    const ring = K.scribbleRing(0, 0, 86, 40, 5, 1.15)
    c.save()
    K.glow(s, rgba(col, 0.6), 4)
    K.trim(c, ring, inn(s, 0.6))
    stroke(c, col, 3.4)
    c.restore()
    const u = inn(s, 0.5, 0.45)
    c.save()
    c.beginPath()
    c.rect(-80, -40, 160 * u, 80)
    c.clip()
    text(s, s.str('text', '1 Day'), 0, 2, { size: 40, font: F.script, weight: 700, fill: col, sh: ['rgba(0,0,0,0.3)', 4] })
    c.restore()
  }
})

add({
  id: 'pk-split-neon-frame',
  name: '手绘抖动霓虹边框',
  box: [240, 320],
  at: [0.5, 0.5],
  kw: '边框 霓虹 手绘 抖动 动态边框 画框 描边 黄色',
  note: '黄白两层手绘边框逐帧抖动（像定格动画重描），左上角小皇冠，四角带闪光',
  params: [pColor('accent', '外框', SUN), pColor('accent2', '内框', WHITE)],
  draw: (s) => {
    const c = s.c
    const a = s.col('accent', SUN)
    const b = s.col('accent2', WHITE)
    const seed = s.still ? 1 : Math.floor(s.t * 6)
    const k = inn(s, 0.5)
    const sk = (pad: number, sd: number, amp: number): void => {
      const j = (i: number): number => (K.rnd(sd * 13 + i, sd) - 0.5) * amp
      c.beginPath()
      c.moveTo(-110 - pad + j(1), -150 - pad + j(2))
      c.lineTo(110 + pad + j(3), -150 - pad + j(4))
      c.lineTo(110 + pad + j(5), 150 + pad + j(6))
      c.lineTo(-110 - pad + j(7), 150 + pad + j(8))
      c.closePath()
    }
    c.save()
    c.setLineDash([1040 * k, 2000])
    sk(6, seed, 7)
    K.glow(s, a, 10)
    stroke(c, a, 4)
    K.noShadow(c)
    sk(0, seed + 9, 5)
    stroke(c, b, 2.4)
    c.restore()
    if (k >= 1) {
      c.save()
      c.translate(-96, -170)
      c.rotate(-0.15)
      c.beginPath()
      c.moveTo(-16, 10)
      c.lineTo(-16, -8)
      c.lineTo(-6, 2)
      c.lineTo(0, -12)
      c.lineTo(6, 2)
      c.lineTo(16, -8)
      c.lineTo(16, 10)
      c.closePath()
      stroke(c, b, 3)
      c.restore()
      for (const [x, y] of [[112, -152], [-112, 152], [112, 152]] as Array<[number, number]>) K.twinkle(s, x, y, 7, WHITE, 1.4, x * 0.01)
    }
  }
})

add({
  id: 'pk-split-mid-title',
  name: '中间标题条 TRAVEL VLOG',
  box: [320, 90],
  at: [0.5, 0.5],
  kw: '标题条 中间 横幅 travel vlog my journey 分屏 两格之间 片头',
  note: '黑色横条从中间向两侧展开，粗体英文字距由宽收紧落定，下面手写副标题淡入，两侧细线延伸',
  params: [pText('l1', '标题', 'TRAVEL VLOG'), pText('l2', '副标题', '— My Journey —'), pColor('accent', '条色', '#0E0F12')],
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', '#0E0F12')
    const k = ease.out3(inn(s, 0.4))
    rr(c, -160 * k, -40, 320 * k, 80, 6)
    fill(c, col)
    const u = ease.out3(inn(s, 0.6, 0.2))
    c.save()
    c.globalAlpha *= u
    text(s, s.str('l1', 'TRAVEL VLOG'), 0, -8, { size: 34, font: F.black, weight: 900, fill: K.inkOn(col), sp: 4 + (1 - u) * 14, maxW: 290 })
    c.restore()
    c.save()
    c.globalAlpha *= inn(s, 0.4, 0.6)
    text(s, s.str('l2', '— My Journey —'), 0, 22, { size: 18, font: F.script, weight: 700, fill: rgba(K.inkOn(col), 0.85) })
    c.restore()
  }
})
