/**
 * 情感：开心、大哭、生气、害羞、震惊、心碎、抱抱、困、晕 这类情绪表情贴纸。
 *
 * 统一调性：软萌果冻风——圆滚滚的果冻小脸，奶油粉彩渐变 + 大块柔光高光 + 软阴影，
 * 线条用深莓色而不是纯黑；动作是「Q 弹」：挤压回弹、抖动、心跳、飘起。坐标与时间约定见 kit.ts。
 */

import type { StickerAssetDef } from '../stickers'
import * as K from './kit'
import { F, PI, TAU, cut, ease, fill, lg, pColor, pText, pack, rgba, rr, rrc, seg, shade, stroke, text, type PackSpec, type Pt, type S } from './kit'

export const EMOTION_STICKERS: StickerAssetDef[] = []
const add = (spec: Omit<PackSpec, 'cat'>): void => {
  EMOTION_STICKERS.push(pack({ ...spec, cat: 'emotion' }))
}

const INK = '#3A2432'
const SUN = '#FFD45C'
const PEACH = '#FFB1A0'
const PINK = '#FF7FA8'
const LILAC = '#B7A2FF'
const MINT = '#7FE0C2'
const SKY = '#8CCBFF'
const RED = '#FF5B5B'
const WHITE = '#FFFFFF'

/** 果冻小脸底（sx/sy 挤压） */
function jelly(s: S, x: number, y: number, r: number, col: string, sx = 1, sy = 1): void {
  const c = s.c
  c.save()
  c.translate(x, y + r * (1 - sy))
  c.scale(sx, sy)
  const p = (): void => K.circ(c, 0, 0, r)
  cut(s, p, { w: 5, blur: 12, oy: 5 })
  p()
  fill(c, K.rg(c, -r * 0.3, -r * 0.4, r * 0.1, r * 1.15, shade(col, 0.55), col, shade(col, -0.18)))
  K.ell(c, -r * 0.32, -r * 0.5, r * 0.36, r * 0.2, -0.5)
  fill(c, rgba(WHITE, 0.6))
  K.circ(c, r * 0.1, -r * 0.62, r * 0.07)
  fill(c, rgba(WHITE, 0.7))
  c.restore()
}

/** 腮红 */
function blush(s: S, x: number, y: number, r: number, a = 0.55): void {
  const c = s.c
  for (const d of [-1, 1]) {
    K.ell(c, x + d * r * 0.55, y + r * 0.18, r * 0.2, r * 0.12)
    fill(c, rgba('#FF6F8E', a))
  }
}

/** 圆眼（带高光），open 0..1 */
function eyes(s: S, x: number, y: number, r: number, open = 1, look = 0): void {
  const c = s.c
  for (const d of [-1, 1]) {
    const ex = x + d * r * 0.34 + look
    K.ell(c, ex, y - r * 0.08, r * 0.11, r * 0.14 * Math.max(0.08, open))
    fill(c, INK)
    if (open > 0.4) {
      K.circ(c, ex - r * 0.035, y - r * 0.14, r * 0.04)
      fill(c, WHITE)
    }
  }
}

/** 弯弯笑眼 ^^ */
function happyEyes(s: S, x: number, y: number, r: number, w = 0.045): void {
  const c = s.c
  for (const d of [-1, 1]) {
    c.beginPath()
    c.arc(x + d * r * 0.34, y - r * 0.02, r * 0.13, PI * 1.1, PI * 1.9)
    stroke(c, INK, r * w)
  }
}

function label(s: S, str: string, x: number, y: number, size: number, col: string, maxW = 170): void {
  text(s, str, x, y, { size, font: F.fun, weight: 900, fill: col, st: [[INK, size * 0.34], [WHITE, size * 0.2]], sh: ['rgba(0,0,0,0.25)', 6, 3], maxW })
}

/**
 * 卡通小手：fingers = [根 x, 根 y, 尖 x, 尖 y, 粗]，palm = [cx, cy, rx, ry]。
 * 整只手先铺一圈白色刀模边，再逐根画手指（带深一点的描边分开指缝），最后盖上手掌。
 */
function toonHand(s: S, palm: [number, number, number, number], fingers: Array<[number, number, number, number, number]>, col: string): void {
  const c = s.c
  const line = (f: [number, number, number, number, number]): void => {
    c.beginPath()
    c.moveTo(f[0], f[1])
    c.lineTo(f[2], f[3])
  }
  K.drop(s, 0.28, 6, 3)
  K.ell(c, palm[0], palm[1], palm[2] + 4, palm[3] + 4)
  fill(c, WHITE)
  K.noShadow(c)
  for (const f of fingers) {
    line(f)
    stroke(c, WHITE, f[4] + 7)
  }
  for (const f of fingers) {
    line(f)
    stroke(c, shade(col, -0.3), f[4] + 2)
    stroke(c, col, f[4] - 1)
  }
  K.ell(c, palm[0], palm[1], palm[2], palm[3])
  fill(c, lg(c, 0, palm[1] - palm[3], 0, palm[1] + palm[3], shade(col, 0.2), col))
}

/** Q 弹入场：返回 [sx, sy] */
function squish(s: S, dur = 0.5, delay = 0): [number, number] {
  if (s.still) return [1, 1]
  const u = s.in(dur, delay)
  if (u <= 0) return [0.001, 0.001]
  const e = ease.back(u, 2.2)
  const w = Math.sin(u * PI * 2.5) * (1 - u) * 0.18
  return [Math.max(0.001, e * (1 + w)), Math.max(0.001, e * (1 - w))]
}

add({
  id: 'pk-emotion-love-eyes',
  name: '花痴',
  box: [200, 210],
  at: [0.8, 0.3],
  kw: '花痴 爱心眼 心动 喜欢 好爱 迷恋 犯花痴 太帅了 太美了',
  note: '桃色果冻小脸 Q 弹入场，双眼变成两颗红心随心跳一缩一放，嘴巴咧开傻笑、腮红加深，头顶小爱心一颗颗冒出飘走',
  params: [pText('text', '文字', '心动了'), pColor('accent', '脸色', PEACH)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', PEACH)
    const [sx, sy] = squish(s)
    const beat = s.still ? 0.5 : Math.max(0, Math.sin(t * 7)) ** 2
    c.save()
    c.translate(0, -12)
    jelly(s, 0, 0, 62, col, sx, sy)
    c.save()
    c.scale(sx, sy)
    blush(s, 0, 0, 62, 0.6 + beat * 0.25)
    for (const d of [-1, 1]) {
      c.save()
      K.scaleAt(c, d * 21, -6, 1 + beat * 0.22)
      K.heart(c, d * 21, -6, 15)
      fill(c, K.rg(c, d * 21 - 4, -10, 1, 16, '#FF9AA8', RED))
      c.restore()
    }
    c.beginPath()
    c.moveTo(-16, 18)
    c.quadraticCurveTo(0, 36, 16, 18)
    c.closePath()
    fill(c, '#8A2A3E')
    K.ell(c, 0, 26, 7, 4)
    fill(c, '#FF8FA0')
    c.restore()
    c.restore()
    if (!s.still) {
      for (let i = 0; i < 4; i += 1) {
        const u = (t * 0.6 + i / 4) % 1
        c.save()
        c.globalAlpha *= Math.sin(u * PI)
        K.heart(c, (i % 2 ? 1 : -1) * (30 + u * 20) + Math.sin(u * 6) * 6, -80 - u * 40, 6 + i % 2 * 3)
        fill(c, i % 2 ? PINK : RED)
        c.restore()
      }
    }
    label(s, s.str('text', '心动了'), 0, 80, 26, PINK, 160)
  }
})

add({
  id: 'pk-emotion-cry',
  name: '大哭',
  box: [220, 210],
  at: [0.5, 0.4],
  kw: '大哭 哭 哭了 泪目 呜呜 伤心 感动哭 泪流满面 破防',
  note: '奶黄果冻小脸张大嘴嚎哭，两道泪河从眼角淌到下巴、溅起水珠，脸随抽泣一抖一抖',
  params: [pText('text', '文字', '呜呜呜'), pColor('accent', '脸色', SUN), pColor('tear', '眼泪色', SKY)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', SUN)
    const tear = s.col('tear', SKY)
    const [sx, sy] = squish(s)
    const sob = s.still ? 0 : Math.abs(Math.sin(t * 9)) * 0.04
    c.save()
    c.translate(0, -14)
    jelly(s, 0, 0, 60, col, sx * (1 + sob), sy * (1 - sob))
    c.save()
    c.scale(sx, sy)
    for (const d of [-1, 1]) {
      c.beginPath()
      c.moveTo(d * 36, -9)
      c.quadraticCurveTo(d * 24, -20, d * 12, -9)
      stroke(c, INK, 4)
      c.beginPath()
      c.moveTo(d * 34, -30)
      c.lineTo(d * 12, -24)
      stroke(c, INK, 3.4)
    }
    K.ell(c, 0, 24, 15, 14 + (s.still ? 0 : Math.sin(t * 9) * 2))
    fill(c, '#7A2A3A')
    K.ell(c, 0, 32, 9, 5)
    fill(c, '#FF8FA0')
    // 泪河：眼角往下越淌越宽，底边随抽泣起伏
    const flow = s.still ? 0 : (t * 2.4) % 1
    for (const d of [-1, 1]) {
      const wave = s.still ? 0 : Math.sin(t * 9 + d) * 3
      const river = (): void => {
        c.beginPath()
        c.moveTo(d * 17, -8)
        c.lineTo(d * 33, -8)
        c.bezierCurveTo(d * 38, 14, d * 46, 30, d * 50, 52 + wave)
        c.quadraticCurveTo(d * 42, 64 + wave, d * 36, 54)
        c.quadraticCurveTo(d * 29, 46, d * 24, 56 - wave)
        c.bezierCurveTo(d * 24, 34, d * 19, 12, d * 17, -8)
        c.closePath()
      }
      cut(s, river, { w: 2.4, blur: 4, oy: 2 })
      river()
      fill(c, lg(c, 0, -8, 0, 60, shade(tear, 0.65), tear))
      c.beginPath()
      c.moveTo(d * 25, -2)
      c.bezierCurveTo(d * 29, 14, d * 34, 28, d * 37, 46)
      c.setLineDash([9, 7])
      c.lineDashOffset = -flow * 16
      stroke(c, rgba(WHITE, 0.95), 3.4)
      c.setLineDash([])
    }
    c.restore()
    for (const d of [-1, 1]) {
      for (let k = 0; k < 3; k += 1) {
        const u = s.still ? 0.3 + k * 0.2 : (t * 1.8 + k / 3) % 1
        c.save()
        c.globalAlpha *= 1 - u * 0.8
        K.circ(c, d * (52 + u * 22 + k * 4), 48 - Math.sin(u * PI) * 20 + u * 8, 4.2 - k * 0.6)
        fill(c, shade(tear, 0.25))
        stroke(c, WHITE, 1.4)
        c.restore()
      }
    }
    c.restore()
    label(s, s.str('text', '呜呜呜'), 0, 84, 24, SKY, 160)
  }
})

add({
  id: 'pk-emotion-angry',
  name: '生气',
  box: [210, 220],
  at: [0.2, 0.3],
  kw: '生气 愤怒 气死了 火大 发火 暴躁 炸毛 哼 不爽',
  note: '果冻小脸由黄慢慢涨红，眉毛倒竖、嘴角下撇，头顶两侧「噗噗」喷出白色蒸汽团，额头冒出漫画十字青筋并跳动，整体气得发抖',
  params: [pText('text', '文字', '气死了！'), pColor('accent', '涨红色', RED)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', RED)
    const [sx, sy] = squish(s, 0.4)
    const heat = s.still ? 1 : ease.io2(seg(t, 0.2, 1))
    const shake = s.still ? 0 : K.noise(t * 30, 3) * 2 * heat
    c.save()
    c.translate(shake, -6)
    jelly(s, 0, 0, 60, K.mix(SUN, col, heat), sx, sy)
    c.save()
    c.scale(sx, sy)
    for (const d of [-1, 1]) {
      c.beginPath()
      c.moveTo(d * 34, -24)
      c.lineTo(d * 10, -12)
      stroke(c, INK, 5)
      K.circ(c, d * 20, -2, 6)
      fill(c, INK)
    }
    c.beginPath()
    c.moveTo(-14, 28)
    c.quadraticCurveTo(0, 16, 14, 28)
    stroke(c, INK, 4.5)
    const vb = s.still ? 1 : 1 + Math.max(0, Math.sin(t * 8)) * 0.2
    c.save()
    K.scaleAt(c, 30, -36, vb * heat)
    for (let k = 0; k < 4; k += 1) {
      c.save()
      c.translate(30, -36)
      c.rotate(k * (PI / 2) + PI / 4)
      c.beginPath()
      c.moveTo(3, -3)
      c.quadraticCurveTo(8, -10, 3, -12)
      stroke(c, '#C41E2E', 3.4)
      c.restore()
    }
    c.restore()
    c.restore()
    c.restore()
    if (heat > 0.5) {
      for (const d of [-1, 1]) {
        for (let k = 0; k < 3; k += 1) {
          const u = s.still ? (k + 0.5) / 3 : ((t * 1.6 + k / 3 + (d > 0 ? 0.15 : 0)) % 1)
          c.save()
          c.globalAlpha *= (1 - u) * 0.95
          K.cloud(c, d * (52 + u * 30), -64 - u * 30, 22 + u * 18, 14 + u * 10)
          fill(c, WHITE)
          c.restore()
        }
      }
    }
    label(s, s.str('text', '气死了！'), 0, 86, 26, col, 170)
  }
})

add({
  id: 'pk-emotion-shy',
  name: '害羞',
  box: [200, 210],
  at: [0.8, 0.4],
  kw: '害羞 脸红 不好意思 羞羞 娇羞 捂脸 小鹿乱撞 嘿嘿',
  note: '粉色果冻小脸两只小手慢慢捂到脸颊上，腮红一层层晕开、眼睛眯成弯月，头顶冒出三道小波浪线和一颗小粉心，身体左右扭捏',
  params: [pText('text', '文字', '人家害羞'), pColor('accent', '脸色', '#FFC7D2')],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', '#FFC7D2')
    const [sx, sy] = squish(s)
    const sway = s.still ? 0.05 : Math.sin(t * 2.6) * 0.08
    const hu = s.still ? 1 : ease.out3(seg(t, 0.3, 0.8))
    c.save()
    c.translate(0, -10)
    K.rotAt(c, 0, 60, sway)
    jelly(s, 0, 0, 60, col, sx, sy)
    c.save()
    c.scale(sx, sy)
    for (let k = 0; k < 3; k += 1) blush(s, 0, 4, 62 - k * 4, 0.25 + hu * 0.25)
    happyEyes(s, 0, 0, 60)
    c.beginPath()
    c.arc(0, 18, 6, 0.2, PI - 0.2)
    stroke(c, INK, 3)
    for (const d of [-1, 1]) {
      const hx = d * K.lerp(70, 40, hu)
      const hy = K.lerp(50, 18, hu)
      const hand = (): void => K.ell(c, hx, hy, 15, 18, d * 0.4)
      cut(s, hand, { w: 3, blur: 4, oy: 2 })
      hand()
      fill(c, lg(c, 0, hy - 18, 0, hy + 18, shade(col, 0.4), col))
    }
    c.restore()
    c.restore()
    const ue = s.still ? 1 : ease.back(seg(t, 0.7, 1.0), 2.2)
    if (ue > 0) {
      for (let k = 0; k < 3; k += 1) {
        c.save()
        c.globalAlpha *= ue
        c.translate(-26 + k * 26, -84 - (k === 1 ? 6 : 0))
        c.beginPath()
        c.moveTo(0, 8)
        c.quadraticCurveTo(-5, 3, 0, -1)
        c.quadraticCurveTo(5, -5, 0, -10)
        stroke(c, '#FF6F8E', 3)
        c.restore()
      }
      K.heart(c, 58, -70 + (s.still ? 0 : Math.sin(t * 3) * 3), 9 * ue)
      fill(c, PINK)
    }
    label(s, s.str('text', '人家害羞'), 0, 86, 24, PINK, 160)
  }
})

add({
  id: 'pk-emotion-shock',
  name: '震惊',
  box: [200, 230],
  at: [0.5, 0.36],
  kw: '震惊 惊呆 吓到 不敢相信 什么 啊 目瞪口呆 惊讶',
  note: '果冻小脸被「吓」得猛地往上拉长、下巴掉下来变成长 O 形嘴，眼睛缩成小点，背后一圈锯齿惊吓线闪动，脸色从上往下变成青灰',
  params: [pText('text', '文字', '震惊！'), pColor('accent', '脸色', SUN)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', SUN)
    const hit = 0.35
    const u = s.still ? 1 : seg(t, hit, hit + 0.25)
    const stretch = s.still ? 1.18 : u < 1 ? 1 + ease.out3(u) * 0.3 : 1.18 + Math.sin((t - hit - 0.25) * 10) * 0.03 * Math.exp(-(t - hit) * 2)
    const pale = s.still ? 0.7 : u * 0.7
    if (u > 0) {
      const c2 = s.c
      c2.save()
      c2.globalAlpha *= 0.85
      K.burst(c2, 0, -10, 96, 76, 18, s.still ? 0 : Math.floor(t * 8) * 0.12, 0.2, 3)
      stroke(c2, WHITE, 3)
      c2.restore()
    }
    c.save()
    c.translate(0, -6)
    const face = (): void => K.ell(c, 0, -10, 58, 58 * stretch)
    cut(s, face, { w: 5, blur: 12, oy: 5 })
    face()
    fill(c, lg(c, 0, -10 - 58 * stretch, 0, -10 + 58 * stretch, '#9ED8E8', K.mix(col, '#BFE4EA', pale), col))
    K.ell(c, -18, -46 * stretch, 18, 10, -0.5)
    fill(c, rgba(WHITE, 0.55))
    for (let i = 0; i < 4; i += 1) {
      c.beginPath()
      c.moveTo(-20 + i * 13, -62 * stretch)
      c.lineTo(-20 + i * 13, -40 * stretch)
      stroke(c, rgba('#3A6A8A', 0.55 * pale), 2.4)
    }
    for (const d of [-1, 1]) {
      K.circ(c, d * 20, -18, u > 0 ? 4 : 7)
      fill(c, INK)
      K.circ(c, d * 20, -18, 13)
      stroke(c, INK, 2)
    }
    K.ell(c, 0, 18 * stretch, 12, 10 + 16 * (stretch - 1) * 3)
    fill(c, '#5A2030')
    c.restore()
    label(s, s.str('text', '震惊！'), 0, 96, 28, '#3A9AD8', 160)
  }
})

add({
  id: 'pk-emotion-laugh-roll',
  name: '笑到打滚',
  box: [220, 210],
  at: [0.5, 0.5],
  kw: '笑到打滚 爆笑 笑死 哈哈哈 笑哭 太好笑了 笑疯 xswl',
  note: '笑出眼泪的果冻小脸在地上来回打滚（滚动 + 挤压），眼角泪珠甩出去，周围蹦出「哈」字，地面有滚动的小阴影',
  params: [pText('text', '文字', '哈'), pColor('accent', '脸色', SUN)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', SUN)
    const roll = s.still ? 0.4 : Math.sin(t * 3) * 1.2
    const x = roll * 26
    const gy = 50
    c.save()
    c.globalAlpha *= 0.25
    K.ell(c, x, gy + 4, 50, 8)
    fill(c, '#000000')
    c.restore()
    c.save()
    c.translate(x, gy - 54)
    c.rotate(roll)
    jelly(s, 0, 0, 54, col)
    happyEyes(s, 0, -4, 54, 0.07)
    c.beginPath()
    c.moveTo(-24, 10)
    c.quadraticCurveTo(0, 46, 24, 10)
    c.closePath()
    fill(c, '#7A2A3A')
    K.ell(c, 0, 30, 10, 5)
    fill(c, '#FF8FA0')
    for (const d of [-1, 1]) {
      K.ell(c, d * 34, 6, 6, 9)
      fill(c, SKY)
    }
    c.restore()
    const str = s.str('text', '哈')
    const pos: Array<[number, number, number, number]> = [[-80, -60, 26, 0], [70, -74, 32, 0.3], [86, 0, 22, 0.6], [-90, 10, 20, 0.9]]
    pos.forEach(([px, py, sz, off]) => {
      const u = s.still ? 0.5 : (t * 1.2 + off) % 1
      c.save()
      c.globalAlpha *= Math.sin(u * PI)
      K.scaleAt(c, px, py, 0.6 + u * 0.5)
      c.translate(px, py - u * 10)
      c.rotate((px > 0 ? 1 : -1) * 0.2)
      label(s, str, 0, 0, sz, '#FF8A1F', 40)
      c.restore()
    })
  }
})

add({
  id: 'pk-emotion-sleepy',
  name: '困了',
  box: [210, 200],
  at: [0.8, 0.3],
  kw: '困 困了 睡觉 想睡 打瞌睡 晚安 犯困 zzz 累',
  note: '淡紫果冻小脸眼皮半耷拉、头一点一点地打瞌睡，鼻子吹出一个忽大忽小的鼻涕泡，Z 字一个接一个从头顶飘起变大淡出',
  params: [pText('text', '文字', '困了…'), pColor('accent', '脸色', LILAC)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', LILAC)
    const [sx, sy] = squish(s)
    const nod = s.still ? 0.1 : Math.max(0, Math.sin(t * 1.8)) * 0.18
    c.save()
    c.translate(-10, -4)
    K.rotAt(c, 0, 60, nod)
    jelly(s, 0, 0, 58, col, sx, sy)
    c.save()
    c.scale(sx, sy)
    for (const d of [-1, 1]) {
      c.beginPath()
      c.arc(d * 20, -6, 10, 0.15, PI - 0.15)
      stroke(c, INK, 3.6)
    }
    K.ell(c, 0, 24, 6, 4)
    fill(c, '#7A2A3A')
    const b = s.still ? 0.7 : 0.4 + 0.6 * (0.5 + 0.5 * Math.sin(t * 2.4))
    K.circ(c, 14, 12, 8 + b * 12)
    fill(c, rgba('#D9F2FF', 0.7))
    stroke(c, rgba(WHITE, 0.9), 1.6)
    K.circ(c, 10, 6, 3)
    fill(c, rgba(WHITE, 0.9))
    c.restore()
    c.restore()
    for (let i = 0; i < 3; i += 1) {
      const u = s.still ? (i + 0.3) / 3 : (t * 0.5 + i / 3) % 1
      c.save()
      c.globalAlpha *= Math.sin(u * PI)
      label(s, 'Z', 40 + u * 40, -50 - u * 50, 16 + u * 18, LILAC, 40)
      c.restore()
    }
    label(s, s.str('text', '困了…'), 0, 84, 24, LILAC, 160)
  }
})

add({
  id: 'pk-emotion-dizzy',
  name: '晕了',
  box: [210, 210],
  at: [0.5, 0.4],
  kw: '晕 晕了 头晕 转圈圈 懵 蒙圈 眼冒金星 绕晕了',
  note: '薄荷果冻小脸摇摇晃晃，双眼变成旋转的螺旋圈，头顶三颗小星星绕着转圈，嘴巴歪成波浪线',
  params: [pText('text', '文字', '晕了'), pColor('accent', '脸色', MINT)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', MINT)
    const [sx, sy] = squish(s)
    const wob = s.still ? 0.08 : Math.sin(t * 3) * 0.14
    c.save()
    c.translate(0, -4)
    K.rotAt(c, 0, 60, wob)
    jelly(s, 0, 0, 58, col, sx, sy)
    c.save()
    c.scale(sx, sy)
    for (const d of [-1, 1]) {
      c.save()
      c.translate(d * 20, -8)
      c.rotate((s.still ? 0 : t * 8) * d)
      c.beginPath()
      for (let i = 0; i <= 40; i += 1) {
        const a = i * 0.45
        const r = i * 0.32
        if (i === 0) c.moveTo(0, 0)
        else c.lineTo(Math.cos(a) * r, Math.sin(a) * r)
      }
      stroke(c, INK, 2.6)
      c.restore()
    }
    const pts: Pt[] = []
    for (let i = 0; i <= 12; i += 1) pts.push([-16 + i * 2.7, 24 + Math.sin(i * 1.4) * 3])
    K.smoothOpen(c, pts)
    stroke(c, INK, 3)
    c.restore()
    c.restore()
    for (let i = 0; i < 3; i += 1) {
      const a = (s.still ? 0 : t * 2.4) + (i / 3) * TAU
      const x = Math.cos(a) * 56
      const y = -66 + Math.sin(a) * 14
      K.star(c, x, y, 10, 4.4)
      fill(c, K.rg(c, x - 2, y - 2, 1, 10, WHITE, SUN))
      stroke(c, WHITE, 1.6)
    }
    label(s, s.str('text', '晕了'), 0, 86, 26, '#2FB89A', 160)
  }
})

add({
  id: 'pk-emotion-heartbreak',
  name: '心碎',
  box: [200, 210],
  at: [0.5, 0.4],
  kw: '心碎 伤心 失恋 难过 破碎 emo 心痛 碎了 分手',
  note: '果冻红心先扑通跳两下，接着一道闪电裂纹从上往下劈开，两半往两边裂开、歪斜下坠并变灰，碎屑往下掉',
  params: [pText('text', '文字', '心碎了'), pColor('accent', '爱心色', RED)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', RED)
    const crack = 1.0
    const beat = s.still || t > crack ? 0 : Math.max(0, Math.sin(t * 9)) * 0.1
    const u = s.still ? 0.7 : seg(t, crack, crack + 0.9)
    const zig: Pt[] = [[2, -46], [-9, -24], [10, -8], [-9, 10], [8, 28], [0, 52]]
    const half = (d: number): void => {
      c.beginPath()
      c.moveTo(zig[0][0], zig[0][1])
      zig.forEach(([x, y]) => c.lineTo(x, y))
      if (d < 0) {
        c.bezierCurveTo(-40, 30, -80, 0, -70, -36)
        c.bezierCurveTo(-60, -70, -14, -66, 2, -46)
      } else {
        c.bezierCurveTo(40, 30, 80, 0, 70, -36)
        c.bezierCurveTo(60, -70, 14, -66, 2, -46)
      }
      c.closePath()
    }
    c.save()
    c.translate(0, -12)
    c.scale(1 + beat, 1 + beat)
    for (const d of [-1, 1]) {
      c.save()
      c.translate(d * u * 26, ease.in2(u) * 20)
      c.rotate(d * u * 0.34)
      cut(s, () => half(d), { w: 4.5 })
      half(d)
      fill(c, K.rg(c, d * 30, -30, 4, 80, shade(K.mix(col, '#9AA0AE', u * 0.55), 0.45), K.mix(col, '#8A6E7E', u * 0.55), shade(K.mix(col, '#6A4E5E', u * 0.55), -0.2)))
      K.ell(c, d * 40, -36, 12, 7, d * -0.5)
      fill(c, rgba(WHITE, 0.5 * (1 - u * 0.6)))
      c.restore()
    }
    c.restore()
    if (u > 0 && u < 1 && !s.still) {
      for (let i = 0; i < 6; i += 1) {
        c.save()
        c.globalAlpha *= 1 - u
        rrc(c, (K.rnd(i, 3) - 0.5) * 30, -10 + u * 80 + i * 6, 5, 5, 1)
        fill(c, col)
        c.restore()
      }
    }
    if (u > 0.3 || s.still) label(s, s.str('text', '心碎了'), 0, 84, 24, '#7A808E', 150)
  }
})

add({
  id: 'pk-emotion-hug',
  name: '抱抱',
  box: [240, 200],
  at: [0.5, 0.5],
  kw: '抱抱 拥抱 抱一下 安慰 温暖 治愈 hug 抱紧 陪伴',
  note: '一粉一蓝两只果冻小团子从两边蹭过来紧紧抱在一起、互相挤压变形，小手搂到对方身侧，闭眼微笑，头顶冒出一颗大爱心，上下轻轻摇',
  params: [pText('text', '文字', '抱抱～'), pColor('accent', '左边色', '#FFC7D2'), pColor('right', '右边色', '#BFE2FF')],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', '#FFC7D2')
    const col2 = s.col('right', '#BFE2FF')
    const u = s.still ? 1 : ease.out3(seg(t, 0.1, 0.7))
    const sq = s.still ? 0.12 : u >= 1 ? 0.12 + Math.sin(t * 3) * 0.04 : u * 0.12
    const bob = s.still ? 0 : Math.sin(t * 3) * 3
    const pairs: Array<[number, string]> = [[-1, col], [1, col2]]
    for (const [d, cc] of pairs) {
      const x = d * K.lerp(110, 38, u)
      c.save()
      c.translate(x, -4 + bob)
      jelly(s, 0, 0, 46, cc, 1 - sq, 1 + sq * 0.6)
      happyEyes(s, d * 4, 0, 46)
      c.beginPath()
      c.arc(d * 4, 14, 5, 0.2, PI - 0.2)
      stroke(c, INK, 2.6)
      blush(s, d * 4, 6, 46, 0.5)
      c.restore()
    }
    // 对方的小手从背后搂到自己身侧
    const hold = s.still ? 1 : ease.back(seg(t, 0.6, 0.85), 2)
    if (hold > 0) {
      for (const [d] of pairs) {
        const other = d < 0 ? col2 : col
        c.save()
        c.translate(d * 76, 14 + bob)
        c.scale(Math.max(0.001, hold), Math.max(0.001, hold))
        c.rotate(-d * 0.35)
        const palm = (): void => K.ell(c, 0, 0, 14, 11)
        cut(s, palm, { w: 3, blur: 5, oy: 2 })
        palm()
        fill(c, shade(other, -0.06))
        stroke(c, shade(other, -0.35), 1.8)
        for (let i = -1; i <= 1; i += 1) {
          c.beginPath()
          c.moveTo(-d * 4, i * 5)
          c.lineTo(-d * 12, i * 6)
          stroke(c, shade(other, -0.35), 1.6)
        }
        c.restore()
      }
    }
    const he = s.still ? 1 : ease.back(seg(t, 0.7, 1.0), 2.4)
    if (he > 0) {
      const hb = s.still ? 1 : 1 + Math.max(0, Math.sin(t * 6)) * 0.1
      c.save()
      K.scaleAt(c, 0, -64, he * hb)
      cut(s, () => K.heart(c, 0, -64, 18), { w: 3.5 })
      K.heart(c, 0, -64, 18)
      fill(c, K.rg(c, -4, -70, 1, 20, '#FFB3C6', PINK))
      c.restore()
    }
    label(s, s.str('text', '抱抱～'), 0, 78, 24, PINK, 160)
  }
})

add({
  id: 'pk-emotion-cheer',
  name: '加油',
  box: [210, 220],
  at: [0.8, 0.4],
  kw: '加油 冲鸭 努力 奋斗 打气 鼓励 fighting 你可以 坚持',
  note: '橙黄果冻小脸戴一条红色运动发带（上下两道白边、中间「冲鸭」），一只小拳头用力往上挥一下又一下，眼睛闪着星星光，周围迸出小火花，下方「加油！」',
  params: [pText('text', '文字', '加油！'), pText('text2', '发带字', '冲鸭'), pColor('accent', '发带色', RED), pColor('face', '脸色', '#FFC85C')],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', RED)
    const face = s.col('face', '#FFC85C')
    const [sx, sy] = squish(s)
    const ph = s.still ? 0.25 : (t * 1.6) % 1
    const pump = Math.sin(ph * TAU)
    c.save()
    c.translate(-8, -4 - Math.max(0, pump) * 4)
    jelly(s, 0, 0, 56, face, sx, sy)
    c.save()
    c.scale(sx, sy)
    // 运动发带：一圈红色毛巾带、上下两道白边，不打结。原来是绑成结的「必胜」头巾（日式必胜鉢卷的样子），换掉了
    rr(c, -55, -43, 110, 24, 8)
    fill(c, lg(c, 0, -43, 0, -19, shade(col, 0.2), col))
    for (const y of [-40.6, -21.6]) {
      rr(c, -52, y - 0.8, 104, 1.6, 0.8)
      fill(c, rgba(WHITE, 0.85))
    }
    text(s, s.str('text2', '冲鸭'), 0, -30.6, { size: 14, font: F.hei, weight: 900, fill: WHITE, sp: 4, maxW: 72 })
    for (const d of [-1, 1]) {
      K.star(c, d * 20, 0, 11, 4.5)
      fill(c, INK)
      K.circ(c, d * 20 - 2, -2, 2.2)
      fill(c, WHITE)
    }
    c.beginPath()
    c.moveTo(-14, 17)
    c.quadraticCurveTo(0, 34, 14, 17)
    c.closePath()
    fill(c, '#7A2A3A')
    c.restore()
    c.restore()
    const fy = -10 - pump * 30
    c.save()
    c.translate(66, fy)
    c.rotate(-0.25)
    const skin = shade(face, 0.18)
    rr(c, -11, 12, 22, 18, 6)
    fill(c, shade(face, -0.08))
    const fist = (): void => rrc(c, 0, 0, 36, 34, 12)
    cut(s, fist, { w: 3 })
    fist()
    fill(c, lg(c, 0, -17, 0, 17, shade(skin, 0.3), skin))
    // 四个卷起的指节 + 横压在上面的拇指
    for (let i = 0; i < 4; i += 1) {
      rr(c, -18, -17 + i * 8.5, 17, 8.5, 4.2)
      fill(c, skin)
      stroke(c, rgba(INK, 0.45), 1.5)
    }
    c.beginPath()
    c.moveTo(12, 8)
    c.quadraticCurveTo(2, 0, -5, -2)
    stroke(c, rgba(INK, 0.45), 12.4)
    stroke(c, shade(skin, 0.15), 9.4)
    c.restore()
    if (!s.still && pump > 0.8) K.sparks(s, { n: 6, x: 66, y: fy - 20, t0: s.t - 0.05, dur: 0.3, r0: 6, r1: 26, size: 3, colors: [SUN, WHITE, col], kind: 'star', seed: 3 })
    label(s, s.str('text', '加油！'), 0, 86, 28, '#FF8A1F', 160)
  }
})

add({
  id: 'pk-emotion-nervous',
  name: '紧张',
  box: [200, 210],
  at: [0.2, 0.4],
  kw: '紧张 慌 心虚 尴尬 冒汗 害怕 忐忑 手心出汗 救命',
  note: '果冻小脸咬着牙瑟瑟发抖、眼珠左右乱瞟，额头一大颗汗珠慢慢滑下，脸侧两道发抖线，下方「好紧张…」',
  params: [pText('text', '文字', '好紧张…'), pColor('accent', '脸色', SUN)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', SUN)
    const [sx, sy] = squish(s)
    const sh = s.still ? 0 : K.noise(t * 40, 1) * 1.6
    const look = s.still ? 4 : Math.sin(t * 5) * 6
    c.save()
    c.translate(sh, -6)
    jelly(s, 0, 0, 58, col, sx, sy)
    c.save()
    c.scale(sx, sy)
    for (const d of [-1, 1]) {
      K.circ(c, d * 20, -6, 11)
      fill(c, WHITE)
      stroke(c, INK, 2)
      K.circ(c, d * 20 + look, -6, 4.5)
      fill(c, INK)
      c.beginPath()
      c.moveTo(d * 30, -24)
      c.lineTo(d * 12, -20)
      stroke(c, INK, 3)
    }
    rrc(c, 0, 22, 34, 14, 5)
    fill(c, WHITE)
    stroke(c, INK, 2.4)
    for (let i = -1; i <= 1; i += 1) {
      c.beginPath()
      c.moveTo(i * 9, 15)
      c.lineTo(i * 9, 29)
      stroke(c, INK, 1.6)
    }
    c.beginPath()
    c.moveTo(-17, 22)
    c.lineTo(17, 22)
    stroke(c, INK, 1.6)
    c.restore()
    const du = s.still ? 0.4 : (t * 0.5) % 1
    c.save()
    c.globalAlpha *= 1 - seg(du, 0.8, 1)
    c.translate(40, -40 + du * 30)
    const dp = (): void => {
      c.beginPath()
      c.moveTo(0, -14)
      c.bezierCurveTo(8, -2, 10, 4, 0, 10)
      c.bezierCurveTo(-10, 4, -8, -2, 0, -14)
      c.closePath()
    }
    cut(s, dp, { w: 2.5, blur: 4, oy: 1 })
    dp()
    fill(c, lg(c, 0, -14, 0, 10, '#DFF4FF', SKY))
    c.restore()
    c.restore()
    // 发抖线：脸两侧一里一外两道短弧
    for (const d of [-1, 1]) {
      const jit = s.still ? 0 : K.noise(t * 24 + d * 7, 5) * 2.5
      const a = d > 0 ? 0 : PI
      for (let i = 0; i < 2; i += 1) {
        c.beginPath()
        c.arc(sh + jit * d, -6, 69 + i * 10, a - 0.3 + i * 0.07, a + 0.3 - i * 0.07)
        stroke(c, rgba(WHITE, 1 - i * 0.4), 3.4)
      }
    }
    label(s, s.str('text', '好紧张…'), 0, 84, 24, SKY, 160)
  }
})

add({
  id: 'pk-emotion-kiss',
  name: '亲亲',
  box: [210, 200],
  at: [0.8, 0.36],
  kw: '亲亲 么么哒 飞吻 mua 啵 爱你 亲一个 kiss',
  note: '果冻小脸嘟起小嘴、眨一只眼，「啵」地吹出一颗爱心，爱心旋转着往右上飞并留下小心心轨迹，嘴边冒出「mua~」',
  params: [pText('text', '文字', 'mua~'), pColor('accent', '爱心色', PINK)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', PINK)
    const [sx, sy] = squish(s)
    const P = 1.6
    const ph = s.still ? 0.5 : (t % P) / P
    const pucker = ph < 0.3 ? 1 + Math.sin(ph / 0.3 * PI) * 0.4 : 1
    c.save()
    c.translate(-24, 0)
    jelly(s, 0, 0, 54, PEACH, sx, sy)
    c.save()
    c.scale(sx, sy)
    blush(s, 0, 2, 54, 0.6)
    K.circ(c, -18, -8, 5)
    fill(c, INK)
    c.beginPath()
    c.arc(18, -8, 7, PI * 1.1, PI * 1.9)
    stroke(c, INK, 3)
    c.save()
    K.scaleAt(c, 8, 18, pucker)
    K.heart(c, 8, 18, 9)
    fill(c, '#D8304A')
    c.restore()
    c.restore()
    c.restore()
    const u = s.still ? 0.55 : seg(ph, 0.25, 1)
    if (u > 0 && u < 1) {
      for (let i = 1; i <= 3; i += 1) {
        const v = u - i * 0.07
        if (v <= 0) continue
        c.save()
        c.globalAlpha *= 0.5 * (1 - i / 4)
        K.heart(c, -10 + v * 110, -10 - v * 80 + Math.sin(v * 8) * 8, 5)
        fill(c, col)
        c.restore()
      }
      const x = -10 + u * 110
      const y = -10 - u * 80 + Math.sin(u * 8) * 8
      c.save()
      c.globalAlpha *= 1 - seg(u, 0.75, 1)
      c.translate(x, y)
      c.rotate(Math.sin(u * 10) * 0.4)
      c.scale(0.6 + u * 0.6, 0.6 + u * 0.6)
      cut(s, () => K.heart(c, 0, 0, 16), { w: 3 })
      K.heart(c, 0, 0, 16)
      fill(c, K.rg(c, -4, -6, 1, 18, '#FFB3C6', col))
      c.restore()
    }
    label(s, s.str('text', 'mua~'), 30, 70, 26, col, 120)
  }
})

add({
  id: 'pk-emotion-think',
  name: '思考',
  box: [210, 210],
  at: [0.2, 0.36],
  kw: '思考 想想 沉思 琢磨 嗯 让我想想 疑惑 考虑 摸下巴',
  note: '果冻小脸一只手托下巴、眼睛往右上看，嘴巴抿成一边，头顶思考泡泡一颗颗冒出，最大的泡泡里三个点轮流亮起',
  params: [pText('text', '文字', '让我想想'), pColor('accent', '脸色', SKY)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', SKY)
    const [sx, sy] = squish(s)
    c.save()
    c.translate(-16, 10)
    K.rotAt(c, 0, 50, -0.08)
    jelly(s, 0, 0, 54, col, sx, sy)
    c.save()
    c.scale(sx, sy)
    eyes(s, 0, -4, 54, 1, 5)
    c.beginPath()
    c.moveTo(-6, 22)
    c.quadraticCurveTo(8, 18, 16, 22)
    stroke(c, INK, 3)
    const hand = (): void => K.ell(c, 18, 44, 16, 12, -0.3)
    cut(s, hand, { w: 3, blur: 4, oy: 2 })
    hand()
    fill(c, lg(c, 0, 32, 0, 56, shade(col, 0.4), col))
    c.beginPath()
    c.moveTo(14, 36)
    c.quadraticCurveTo(10, 26, 14, 18)
    stroke(c, shade(col, -0.2), 7)
    c.restore()
    c.restore()
    const bubbles: Array<[number, number, number, number]> = [[40, -46, 6, 0.2], [56, -62, 9, 0.35]]
    bubbles.forEach(([x, y, r, t0]) => {
      const e = s.still ? 1 : ease.back(seg(t, t0, t0 + 0.25), 2.4)
      if (e <= 0) return
      c.save()
      K.scaleAt(c, x, y, Math.max(0.001, e))
      cut(s, () => K.circ(c, x, y, r), { w: 2.5, blur: 4, oy: 2 })
      K.circ(c, x, y, r)
      fill(c, WHITE)
      c.restore()
    })
    const be = s.still ? 1 : ease.back(seg(t, 0.5, 0.8), 2)
    if (be > 0) {
      c.save()
      K.scaleAt(c, 64, -88, Math.max(0.001, be))
      const cl = (): void => K.cloud(c, 64, -88, 76, 40)
      cut(s, cl, { w: 3 })
      cl()
      fill(c, WHITE)
      for (let i = 0; i < 3; i += 1) {
        const lit = s.still ? i === 2 : Math.floor(t * 3) % 3 === i
        K.circ(c, 48 + i * 16, -88, 5)
        fill(c, lit ? col : rgba(INK, 0.25))
      }
      c.restore()
    }
    label(s, s.str('text', '让我想想'), 10, 86, 22, shade(col, -0.25), 160)
  }
})

add({
  id: 'pk-emotion-melt',
  name: '融化了',
  box: [220, 210],
  at: [0.5, 0.6],
  kw: '融化 化了 热化了 太热 被萌化 心都化了 瘫 无力 软',
  note: '果冻小脸从下往上慢慢融成一滩，下巴流下几道液滴、地上摊开一片，脸上眯眼傻笑，最后变成扁扁一坨轻轻起伏',
  params: [pText('text', '文字', '心都化了'), pColor('accent', '脸色', '#FFB86B')],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', '#FFB86B')
    const m = s.still ? 0.8 : ease.io2(seg(t, 0.2, 1.6))
    const breathe = s.still ? 0 : Math.sin(t * 2.4) * 0.02
    const gy = 56
    const pool = (): void => K.ell(c, 0, gy, 40 + m * 50, 6 + m * 10)
    pool()
    fill(c, lg(c, 0, gy - 16, 0, gy + 16, shade(col, 0.3), col))
    const sy = 1 - m * 0.45 + breathe
    const sx = 1 + m * 0.35 - breathe
    const r = 52
    const cy = gy - r * sy
    c.save()
    c.translate(0, cy)
    c.scale(sx, sy)
    const body = (): void => {
      c.beginPath()
      c.arc(0, 0, r, PI, 0)
      c.lineTo(r, r * 0.6)
      for (let i = 0; i <= 8; i += 1) {
        const x = r - (i / 8) * 2 * r
        const drip = (i % 2 ? 1 : 0.4) * m * 22 * (0.6 + K.rnd(i, 4) * 0.8)
        c.quadraticCurveTo(x + r / 8, r * 0.6 + drip, x, r * 0.6)
      }
      c.lineTo(-r, 0)
      c.closePath()
    }
    cut(s, body, { w: 4.5 })
    body()
    fill(c, K.rg(c, -r * 0.3, -r * 0.4, 4, r * 1.3, shade(col, 0.55), col, shade(col, -0.15)))
    K.ell(c, -r * 0.32, -r * 0.5, r * 0.3, r * 0.16, -0.5)
    fill(c, rgba(WHITE, 0.55))
    c.restore()
    c.save()
    c.translate(0, cy)
    happyEyes(s, 0, 0, 52)
    c.beginPath()
    c.arc(0, 12, 8, 0.2, PI - 0.2)
    stroke(c, INK, 3)
    blush(s, 0, 4, 52, 0.5)
    c.restore()
    label(s, s.str('text', '心都化了'), 0, 90, 24, '#FF8A1F', 170)
  }
})

add({
  id: 'pk-emotion-star-eyes',
  name: '星星眼',
  box: [200, 210],
  at: [0.8, 0.3],
  kw: '星星眼 崇拜 羡慕 好厉害 期待 兴奋 闪闪 哇塞 想要',
  note: '果冻小脸眼睛变成两颗金色星星、一闪一闪地转动，嘴巴张成兴奋的 O，周围闪光点和小星星随机闪现',
  params: [pText('text', '文字', '好厉害！'), pColor('accent', '星星色', SUN)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', SUN)
    const [sx, sy] = squish(s)
    c.save()
    c.translate(0, -10)
    jelly(s, 0, 0, 58, '#FFC7D2', sx, sy)
    c.save()
    c.scale(sx, sy)
    for (const d of [-1, 1]) {
      const tw = s.still ? 1 : 1 + Math.sin(t * 8 + d) * 0.15
      c.save()
      c.translate(d * 21, -6)
      c.rotate((s.still ? 0 : t * 1.5) * d)
      c.scale(tw, tw)
      K.star(c, 0, 0, 16, 7)
      fill(c, K.rg(c, -3, -3, 1, 16, WHITE, col, shade(col, -0.25)))
      stroke(c, shade(col, -0.35), 1.6)
      c.restore()
    }
    K.ell(c, 0, 22, 9, 10)
    fill(c, '#7A2A3A')
    blush(s, 0, 6, 58, 0.5)
    c.restore()
    c.restore()
    for (const [x, y, r, off] of [[-74, -50, 8, 0], [70, -66, 10, 0.4], [80, 10, 6, 0.7], [-80, 20, 6, 0.2]] as const) K.twinkle(s, x, y, r, off > 0.3 ? col : WHITE, 1.1, off)
    label(s, s.str('text', '好厉害！'), 0, 84, 26, '#FF8A1F', 160)
  }
})

add({
  id: 'pk-emotion-sad-rain',
  name: '难过',
  box: [210, 230],
  at: [0.5, 0.4],
  kw: '难过 伤心 失落 郁闷 下雨 委屈 心情不好 emo 丧',
  note: '头顶一朵小乌云跟着淡蓝果冻小脸不停下雨，小脸垂着眉毛、嘴角下撇、眼里含泪，雨滴落在头上溅开',
  params: [pText('text', '文字', '难过…'), pColor('accent', '脸色', '#BFD8FF')],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', '#BFD8FF')
    const [sx, sy] = squish(s)
    c.save()
    c.translate(0, 14)
    jelly(s, 0, 0, 54, col, sx, sy)
    c.save()
    c.scale(sx, sy)
    for (const d of [-1, 1]) {
      c.beginPath()
      c.moveTo(d * 30, -18)
      c.lineTo(d * 10, -24)
      stroke(c, INK, 3)
      K.circ(c, d * 20, -4, 6)
      fill(c, INK)
      K.circ(c, d * 18, -6, 2)
      fill(c, WHITE)
    }
    K.ell(c, 24, 8, 4, 6)
    fill(c, SKY)
    c.beginPath()
    c.moveTo(-12, 26)
    c.quadraticCurveTo(0, 16, 12, 26)
    stroke(c, INK, 3.4)
    c.restore()
    c.restore()
    const bob = s.still ? 0 : Math.sin(t * 2) * 3
    const cl = (): void => K.cloud(c, 0, -76 + bob, 96, 40)
    cut(s, cl, { w: 3.5 })
    cl()
    fill(c, lg(c, 0, -96, 0, -56, '#9AA3B5', '#6A7488'))
    for (let i = 0; i < 6; i += 1) {
      const u = s.still ? (i + 0.5) / 6 : (t * 1.6 + i / 6) % 1
      const x = -36 + (i % 3) * 36 + (i > 2 ? 18 : 0)
      const y = -56 + u * 46
      c.save()
      c.globalAlpha *= 1 - seg(u, 0.85, 1)
      c.beginPath()
      c.moveTo(x, y)
      c.lineTo(x - 2, y + 9)
      stroke(c, '#5AB8FF', 3)
      c.restore()
    }
    label(s, s.str('text', '难过…'), 0, 96, 24, '#5A8AD8', 160)
  }
})

add({
  id: 'pk-emotion-cool',
  name: '酷',
  box: [210, 200],
  at: [0.8, 0.3],
  kw: '酷 墨镜 帅 拽 有型 cool 淡定 稳 大佬',
  note: '一副黑色墨镜从画面上方「唰」地落到果冻小脸上，镜片上闪过一道白光，嘴角一歪露出得意笑，旁边弹出「酷」',
  params: [pText('text', '文字', '酷'), pColor('accent', '脸色', SUN)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', SUN)
    const [sx, sy] = squish(s, 0.4)
    const gu = s.still ? 1 : ease.out3(seg(t, 0.4, 0.75))
    c.save()
    c.translate(0, -6)
    jelly(s, 0, 0, 58, col, sx, sy)
    c.save()
    c.scale(sx, sy)
    c.beginPath()
    c.moveTo(-10, 22)
    c.quadraticCurveTo(6, 30, 20, 16)
    stroke(c, INK, 3.4)
    c.restore()
    c.save()
    c.translate(0, K.lerp(-120, -8, gu))
    c.rotate((1 - gu) * 0.3)
    const lens = (d: number): void => {
      c.beginPath()
      c.moveTo(d * 6, -12)
      c.lineTo(d * 44, -12)
      c.quadraticCurveTo(d * 46, 12, d * 26, 12)
      c.quadraticCurveTo(d * 8, 12, d * 6, -12)
      c.closePath()
    }
    for (const d of [-1, 1]) {
      lens(d)
      fill(c, lg(c, 0, -12, 0, 12, '#3A3F4C', '#0C0E12'))
    }
    rr(c, -50, -14, 100, 5, 2)
    fill(c, '#0C0E12')
    const sh = s.still ? -1 : seg(t, 0.8, 1.2)
    if (sh > 0 && sh < 1) {
      for (const d of [-1, 1]) {
        c.save()
        lens(d)
        c.clip()
        const x = K.lerp(-50, 50, sh)
        c.fillStyle = 'rgba(255,255,255,0.8)'
        c.beginPath()
        c.moveTo(x, -14)
        c.lineTo(x + 8, -14)
        c.lineTo(x - 4, 14)
        c.lineTo(x - 12, 14)
        c.fill()
        c.restore()
      }
    }
    c.restore()
    c.restore()
    const te = s.still ? 1 : ease.back(seg(t, 0.8, 1.1), 2.4)
    if (te > 0) {
      c.save()
      K.scaleAt(c, 70, -64, Math.max(0.001, te))
      c.translate(70, -64)
      c.rotate(0.15)
      label(s, s.str('text', '酷'), 0, 0, 34, INK, 60)
      c.restore()
    }
  }
})

add({
  id: 'pk-emotion-heartbeat',
  name: '心跳加速',
  box: [240, 180],
  at: [0.5, 0.5],
  kw: '心跳加速 心跳 心动 紧张 怦然心动 小鹿乱撞 心电图',
  note: '果冻红心按心跳节奏「扑通扑通」双跳，每跳一次背后泛起一圈粉光，下方一条心电图折线从左往右扫描、尖峰与心跳同步',
  params: [pText('text', '文字', '怦然心动'), pColor('accent', '爱心色', RED)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', RED)
    const P = 0.9
    const ph = s.still ? 0.08 : (t % P) / P
    const beat = Math.max(0, Math.sin(ph * PI * 6)) * (ph < 0.34 ? 1 : 0)
    if (!s.still) K.ring(s, 0, -24, Math.floor(t / P) * P, 30, 80, rgba(PINK, 0.7), 5, 0.5)
    c.save()
    K.scaleAt(c, 0, -24, 1 + beat * 0.14)
    cut(s, () => K.heart(c, 0, -24, 50), { w: 5, blur: 12, oy: 5 })
    K.heart(c, 0, -24, 50)
    fill(c, K.rg(c, -16, -40, 4, 60, '#FFB3C6', col, shade(col, -0.2)))
    K.ell(c, -20, -40, 12, 7, -0.6)
    fill(c, rgba(WHITE, 0.6))
    c.restore()
    const pts: Pt[] = []
    const scan = s.still ? 1 : (t / (P * 2)) % 1
    for (let i = 0; i <= 60; i += 1) {
      const x = -110 + i * (220 / 60)
      const k = (i / 60) * 2
      const f = k % 1
      const y = f > 0.4 && f < 0.5 ? -18 * Math.sin((f - 0.4) / 0.1 * PI) : f > 0.5 && f < 0.56 ? 8 : 0
      pts.push([x, 50 + y])
    }
    c.save()
    K.trim(c, pts, scan)
    stroke(c, WHITE, 6)
    K.trim(c, pts, scan)
    stroke(c, col, 3)
    c.restore()
    label(s, s.str('text', '怦然心动'), 0, 80, 20, PINK, 170)
  }
})

add({
  id: 'pk-emotion-wave-hi',
  name: '打招呼',
  box: [210, 210],
  at: [0.2, 0.3],
  kw: '打招呼 你好 嗨 hi hello 挥手 欢迎 嘿 早上好',
  note: '薄荷果冻小脸笑眯眯地张开小手左右用力挥，手边划出两道挥动弧线，头顶对话泡弹出「Hi~」',
  params: [pText('text', '文字', 'Hi~'), pColor('accent', '脸色', MINT)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', MINT)
    const [sx, sy] = squish(s)
    const wv = s.still ? 0.3 : Math.sin(t * 9) * 0.45
    c.save()
    c.translate(-14, 10)
    jelly(s, 0, 0, 54, col, sx, sy)
    c.save()
    c.scale(sx, sy)
    happyEyes(s, 0, -2, 54)
    c.beginPath()
    c.moveTo(-14, 14)
    c.quadraticCurveTo(0, 30, 14, 14)
    c.closePath()
    fill(c, '#7A2A3A')
    blush(s, 0, 4, 54, 0.5)
    c.restore()
    c.save()
    c.translate(62, 18)
    c.rotate(wv)
    toonHand(s, [0, -38, 15, 16], [
      [0, 2, 0, -30, 12],
      [-9, -44, -17, -62, 10],
      [-3, -48, -5, -70, 10],
      [5, -48, 8, -69, 10],
      [11, -42, 20, -58, 9.5],
      [-9, -34, -24, -40, 10]
    ], shade(col, 0.12))
    c.restore()
    for (const d of [-1, 1]) {
      c.save()
      c.globalAlpha *= s.still ? 0.85 : Math.min(1, Math.abs(wv) * 2)
      c.beginPath()
      c.arc(62, 18, 86, -PI / 2 + Math.min(d * 0.45, d * 0.68), -PI / 2 + Math.max(d * 0.45, d * 0.68))
      stroke(c, WHITE, 3.4)
      c.restore()
    }
    c.restore()
    const be = s.still ? 1 : ease.back(seg(t, 0.4, 0.7), 2.4)
    if (be > 0) {
      c.save()
      K.scaleAt(c, -40, -74, Math.max(0.001, be))
      const b = (): void => K.bubble(c, -82, -96, 84, 40, 16, -40, -46, 12)
      cut(s, b, { w: 3 })
      b()
      fill(c, WHITE)
      text(s, s.str('text', 'Hi~'), -40, -75, { size: 22, font: F.fun, weight: 900, fill: shade(col, -0.35), maxW: 70 })
      c.restore()
    }
  }
})

// ── 静态 ─────────────────────────────────────────────────────────────

add({
  id: 'pk-emotion-happy',
  name: '开心',
  still: true,
  box: [180, 190],
  at: [0.8, 0.3],
  kw: '开心 高兴 快乐 笑 哈哈 嘻嘻 好开心 愉快',
  note: '奶黄果冻小脸弯弯笑眼、张嘴大笑露出小舌头，粉色腮红，头侧两颗小闪光',
  params: [pText('text', '文字', '开心'), pColor('accent', '脸色', SUN)],
  draw: (s) => {
    const c = s.c
    jelly(s, 0, -14, 60, s.col('accent', SUN))
    happyEyes(s, 0, -16, 60)
    c.beginPath()
    c.moveTo(-20, 0)
    c.quadraticCurveTo(0, 32, 20, 0)
    c.closePath()
    fill(c, '#7A2A3A')
    K.ell(c, 0, 14, 9, 5)
    fill(c, '#FF8FA0')
    blush(s, 0, -10, 60, 0.6)
    K.spark(c, 66, -60, 8, 0.22, 0)
    fill(c, WHITE)
    K.spark(c, -68, -40, 6, 0.22, 0)
    fill(c, WHITE)
    label(s, s.str('text', '开心'), 0, 72, 24, '#FF8A1F', 140)
  }
})

add({
  id: 'pk-emotion-wronged',
  name: '委屈',
  still: true,
  box: [180, 190],
  at: [0.8, 0.3],
  kw: '委屈 可怜 呜 小可怜 求安慰 泪汪汪 瘪嘴 心酸',
  note: '淡紫果冻小脸水汪汪的大眼睛里噙着泪光、嘴巴瘪成波浪，八字眉，眼角挂着一滴泪',
  params: [pText('text', '文字', '委屈'), pColor('accent', '脸色', LILAC)],
  draw: (s) => {
    const c = s.c
    jelly(s, 0, -14, 60, s.col('accent', LILAC))
    for (const d of [-1, 1]) {
      K.ell(c, d * 22, -16, 13, 15)
      fill(c, INK)
      K.circ(c, d * 22 - 4, -21, 5)
      fill(c, WHITE)
      K.circ(c, d * 22 + 4, -11, 2.4)
      fill(c, WHITE)
      K.ell(c, d * 22, -6, 11, 4)
      fill(c, rgba(SKY, 0.8))
      c.beginPath()
      c.moveTo(d * 32, -40)
      c.lineTo(d * 12, -34)
      stroke(c, INK, 3)
    }
    const pts: Pt[] = []
    for (let i = 0; i <= 8; i += 1) pts.push([-12 + i * 3, 14 + (i % 2 ? -3 : 1)])
    K.smoothOpen(c, pts)
    stroke(c, INK, 3)
    K.ell(c, 34, 4, 5, 8)
    fill(c, lg(c, 0, -4, 0, 12, '#DFF4FF', SKY))
    label(s, s.str('text', '委屈'), 0, 72, 24, shade(LILAC, -0.3), 140)
  }
})

add({
  id: 'pk-emotion-love-you',
  name: '爱你',
  still: true,
  box: [200, 180],
  at: [0.5, 0.4],
  kw: '爱你 love 爱心 喜欢你 告白 表白 520 比心',
  note: '果冻质感大红心带白色刀模边，心上压着白色圆体「爱你」，周围三颗小心心',
  params: [pText('text', '文字', '爱你'), pColor('accent', '爱心色', RED)],
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', RED)
    cut(s, () => K.heart(c, 0, -6, 66), { w: 6, blur: 12, oy: 5 })
    K.heart(c, 0, -6, 66)
    fill(c, K.rg(c, -22, -26, 6, 80, '#FFB3C6', col, shade(col, -0.2)))
    K.ell(c, -28, -28, 16, 9, -0.6)
    fill(c, rgba(WHITE, 0.6))
    text(s, s.str('text', '爱你'), 0, 0, { size: 36, font: F.fun, weight: 900, fill: WHITE, st: [[shade(col, -0.4), 5]], maxW: 110 })
    for (const [x, y, r] of [[78, -60, 10], [-80, -50, 8], [70, 48, 7]] as const) {
      K.heart(c, x, y, r)
      fill(c, PINK)
    }
  }
})

add({
  id: 'pk-emotion-wink-ok',
  name: '好的 OK',
  still: true,
  box: [200, 190],
  at: [0.8, 0.3],
  kw: '好的 OK 收到 没问题 眨眼 wink 了解 安排',
  note: '薄荷果冻小脸一只眼眨着、一只眼笑，旁边小手比出 OK 手势，下方「好哒」',
  params: [pText('text', '文字', '好哒'), pColor('accent', '脸色', MINT)],
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', MINT)
    jelly(s, -14, -14, 58, col)
    K.circ(c, -34, -18, 6)
    fill(c, INK)
    c.beginPath()
    c.moveTo(-4, -18)
    c.lineTo(8, -22)
    c.moveTo(-4, -18)
    c.lineTo(8, -12)
    stroke(c, INK, 3.4)
    c.beginPath()
    c.arc(-14, 2, 10, 0.2, PI - 0.2)
    stroke(c, INK, 3.4)
    blush(s, -14, -10, 58, 0.5)
    // OK 手：拇指食指扣成圈，另外三指往上张开
    c.save()
    c.translate(62, 4)
    const skin = shade(col, 0.12)
    const sleeve = (): void => K.poly(c, [-4, 24, 24, 20, 32, 42, 4, 46])
    cut(s, sleeve, { w: 3, blur: 6, oy: 2 })
    sleeve()
    fill(c, lg(c, 0, 20, 0, 46, shade(col, -0.05), shade(col, -0.25)))
    toonHand(s, [6, 10, 17, 18], [
      [0, 2, -5, -38, 10],
      [9, 0, 12, -38, 10],
      [16, 6, 28, -29, 9.5]
    ], skin)
    const ring = (): void => {
      c.beginPath()
      c.ellipse(-13, 4, 11, 13, -0.5, 0, TAU)
    }
    ring()
    stroke(c, WHITE, 16)
    ring()
    stroke(c, shade(skin, -0.3), 12)
    ring()
    stroke(c, skin, 9)
    c.restore()
    label(s, s.str('text', '好哒'), 0, 72, 24, shade(col, -0.35), 140)
  }
})

add({
  id: 'pk-emotion-speechless',
  name: '无语',
  still: true,
  box: [180, 190],
  at: [0.8, 0.3],
  kw: '无语 无言 呵呵 尴尬 服了 一言难尽 不想说话 省略号',
  note: '灰蓝果冻小脸两只平直死鱼眼、一字嘴，头顶三道竖黑线和一个「…」对话泡',
  params: [pText('text', '文字', '无语'), pColor('accent', '脸色', '#C9D6E8')],
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', '#C9D6E8')
    jelly(s, 0, -10, 58, col)
    for (const d of [-1, 1]) {
      rr(c, d * 22 - 10, -16, 20, 5, 2.5)
      fill(c, INK)
    }
    rr(c, -12, 10, 24, 4, 2)
    fill(c, INK)
    for (let i = 0; i < 3; i += 1) {
      rr(c, -18 + i * 12, -64, 3, 18 + (i === 1 ? 4 : 0), 1.5)
      fill(c, rgba(INK, 0.6))
    }
    const b = (): void => K.bubble(c, 34, -92, 52, 30, 12, 40, -60, 10)
    cut(s, b, { w: 3 })
    b()
    fill(c, WHITE)
    text(s, '…', 60, -80, { size: 22, font: F.black, weight: 900, fill: INK })
    label(s, s.str('text', '无语'), 0, 76, 24, '#6A7A90', 140)
  }
})

add({
  id: 'pk-emotion-smug',
  name: '得意',
  still: true,
  box: [180, 190],
  at: [0.8, 0.3],
  kw: '得意 嘚瑟 骄傲 哼哼 傲娇 臭美 牛 厉害吧',
  note: '橙色果冻小脸半眯眼斜睨、嘴角一边上扬，鼻孔朝天，头侧一颗闪亮小星，像在说「厉害吧」',
  params: [pText('text', '文字', '厉害吧'), pColor('accent', '脸色', '#FFB86B')],
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', '#FFB86B')
    c.save()
    c.rotate(-0.12)
    jelly(s, 0, -14, 58, col)
    for (const d of [-1, 1]) {
      c.beginPath()
      c.moveTo(d * 30, -18)
      c.lineTo(d * 10, -18)
      stroke(c, INK, 3.4)
      K.ell(c, d * 14, -14, 4, 3)
      fill(c, INK)
    }
    c.beginPath()
    c.moveTo(-14, 6)
    c.quadraticCurveTo(6, 12, 20, 0)
    stroke(c, INK, 3.4)
    blush(s, 0, -12, 58, 0.4)
    c.restore()
    K.star(c, 70, -54, 12, 5)
    fill(c, K.rg(c, 68, -56, 1, 12, WHITE, SUN))
    label(s, s.str('text', '厉害吧'), 0, 72, 24, '#FF8A1F', 140)
  }
})

add({
  id: 'pk-emotion-thanks',
  name: '谢谢',
  still: true,
  box: [200, 190],
  at: [0.5, 0.4],
  kw: '谢谢 感谢 感恩 多谢 谢谢你 thanks 拜托 合十',
  note: '粉色果冻小脸闭眼微笑、双手在胸前合十，背后一圈柔和光晕，头顶一颗小爱心',
  params: [pText('text', '文字', '谢谢你'), pColor('accent', '脸色', '#FFC7D2'), pColor('skin', '手的颜色', '#FFD3B0'), pColor('cuff', '袖口色', '#FF8FAF')],
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', '#FFC7D2')
    const skin = s.col('skin', '#FFD3B0')
    const cuff = s.col('cuff', '#FF8FAF')
    K.circ(c, 0, -14, 84)
    fill(c, K.rg(c, 0, -14, 40, 84, rgba(SUN, 0.45), rgba(SUN, 0)))
    jelly(s, 0, -22, 56, col)
    happyEyes(s, 0, -26, 56)
    c.beginPath()
    c.arc(0, -12, 7, 0.2, PI - 0.2)
    stroke(c, INK, 3)
    blush(s, 0, -22, 56, 0.6)
    // 合十：两只手掌并在一起，指尖朝上、拇指在外侧，下面接两截袖口
    for (const d of [-1, 1]) {
      const sleeve = (): void => K.poly(c, [0, 40, d * 19, 36, d * 32, 56, d * 8, 62, 0, 56])
      cut(s, sleeve, { w: 3, blur: 6, oy: 2 })
      sleeve()
      fill(c, lg(c, 0, 36, 0, 62, shade(cuff, 0.2), cuff))
    }
    for (const d of [-1, 1]) {
      const palm = (): void => {
        c.beginPath()
        c.moveTo(0, -2)
        c.bezierCurveTo(d * 9, -2, d * 11, 8, d * 13, 18)
        c.lineTo(d * 22, 28)
        c.quadraticCurveTo(d * 25, 35, d * 18, 35)
        c.lineTo(d * 15, 33)
        c.lineTo(d * 17, 41)
        c.lineTo(0, 46)
        c.closePath()
      }
      cut(s, palm, { w: 3, blur: 6, oy: 2 })
      palm()
      fill(c, lg(c, d * 20, 0, 0, 46, shade(skin, 0.3), skin, shade(skin, -0.1)))
      c.beginPath()
      c.moveTo(d * 4, 6)
      c.lineTo(d * 7, 24)
      c.moveTo(d * 8, 12)
      c.lineTo(d * 11, 27)
      stroke(c, rgba(INK, 0.28), 1.5)
    }
    c.beginPath()
    c.moveTo(0, 0)
    c.lineTo(0, 45)
    stroke(c, rgba(INK, 0.45), 2)
    K.heart(c, 0, -94, 10)
    fill(c, PINK)
    label(s, s.str('text', '谢谢你'), 0, 77, 24, PINK, 150)
  }
})

add({
  id: 'pk-emotion-sorry',
  name: '对不起',
  still: true,
  box: [200, 190],
  at: [0.5, 0.4],
  kw: '对不起 抱歉 sorry 道歉 我错了 不好意思 求原谅',
  note: '淡蓝果冻小脸低着头、眼睛紧闭成两道弧、额角一滴汗，头顶一个小创可贴，下方「对不起」',
  params: [pText('text', '文字', '对不起'), pColor('accent', '脸色', '#BFE2FF')],
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', '#BFE2FF')
    c.save()
    c.rotate(0.12)
    jelly(s, 0, -10, 58, col)
    for (const d of [-1, 1]) {
      c.beginPath()
      c.arc(d * 20, -10, 9, PI * 0.15, PI * 0.85)
      stroke(c, INK, 3.4)
    }
    c.beginPath()
    c.arc(0, 18, 7, PI * 1.15, PI * 1.85)
    stroke(c, INK, 3)
    c.save()
    c.translate(18, -56)
    c.rotate(0.6)
    rrc(c, 0, 0, 40, 14, 6)
    fill(c, '#FFD9B8')
    stroke(c, '#E0A880', 1.4)
    rrc(c, 0, 0, 12, 14, 0)
    fill(c, '#F2C49C')
    c.restore()
    c.restore()
    K.ell(c, -50, -30, 6, 9)
    fill(c, lg(c, 0, -40, 0, -20, '#DFF4FF', SKY))
    label(s, s.str('text', '对不起'), 0, 74, 24, '#5A8AD8', 150)
  }
})

add({
  id: 'pk-emotion-hold-heart',
  name: '抱紧爱心',
  still: true,
  box: [200, 200],
  at: [0.5, 0.4],
  kw: '抱紧 爱心 珍惜 心 宝贝 守护 送你小心心 爱',
  note: '奶黄果冻团子张开小短手紧紧抱着一颗比自己还大的红心，闭眼满足地蹭着，爱心上有柔光高光',
  params: [pText('text', '文字', '送你小心心'), pColor('accent', '爱心色', RED)],
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', RED)
    jelly(s, 0, -46, 40, SUN)
    happyEyes(s, 0, -48, 40)
    blush(s, 0, -42, 40, 0.6)
    cut(s, () => K.heart(c, 0, 14, 54), { w: 5, blur: 10, oy: 4 })
    K.heart(c, 0, 14, 54)
    fill(c, K.rg(c, -18, -2, 4, 64, '#FFB3C6', col, shade(col, -0.2)))
    K.ell(c, -22, -2, 12, 7, -0.6)
    fill(c, rgba(WHITE, 0.6))
    for (const d of [-1, 1]) {
      K.ell(c, d * 34, 8, 12, 9, d * 0.6)
      fill(c, lg(c, 0, 0, 0, 16, '#FFE7A0', SUN))
      stroke(c, shade(SUN, -0.2), 1.4)
    }
    label(s, s.str('text', '送你小心心'), 0, 82, 20, PINK, 170)
  }
})

add({
  id: 'pk-emotion-emo',
  name: 'emo 了',
  still: true,
  box: [190, 190],
  at: [0.8, 0.3],
  kw: 'emo emo了 丧 低落 心情不好 不开心 抑郁 烦 down',
  note: '灰紫果冻小脸蜷着、眼神放空，头顶一团乱糟糟的毛线涂鸦，旁边歪歪扭扭的手写「emo了」',
  params: [pText('text', '文字', 'emo了'), pColor('accent', '脸色', '#B9AFCF')],
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', '#B9AFCF')
    jelly(s, 0, -6, 56, col)
    for (const d of [-1, 1]) {
      K.circ(c, d * 20, -8, 9)
      stroke(c, INK, 2.4)
      K.circ(c, d * 20, -4, 3)
      fill(c, INK)
    }
    rr(c, -10, 18, 20, 3, 1.5)
    fill(c, INK)
    const pts: Pt[] = []
    for (let i = 0; i <= 50; i += 1) {
      const a = i * 0.7
      pts.push([Math.cos(a) * (14 + K.rnd(i, 3) * 14) + i * 0.2 - 5, -82 + Math.sin(a) * (8 + K.rnd(i, 4) * 8)])
    }
    K.smoothOpen(c, pts)
    stroke(c, rgba(WHITE, 0.92), 6.5)
    K.smoothOpen(c, pts)
    stroke(c, rgba(INK, 0.9), 2.4)
    c.save()
    c.translate(10, 74)
    c.rotate(-0.08)
    text(s, s.str('text', 'emo了'), 0, 0, { size: 26, font: F.hand, weight: 900, fill: '#6A5A8A', st: [[WHITE, 7]], maxW: 140 })
    c.restore()
  }
})
