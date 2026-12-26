/**
 * 互动：点赞 / 关注 / 订阅 / 三连 / 投币 / 收藏 / 转发 / 评论 / 弹幕 这类引导互动的贴纸。
 *
 * 统一调性：App 图标风——圆角超椭圆按钮、粉蓝紫渐变、玻璃高光、白色线性图标，
 * 动作是「被点一下」：按下压扁、弹回、迸粒子、数字上涨。坐标与时间约定见 kit.ts。
 */

import type { StickerAssetDef } from '../stickers'
import * as K from './kit'
import { F, PI, TAU, c01, cut, ease, fill, lg, pColor, pText, pack, rgba, rr, rrc, seg, shade, stroke, text, type PackSpec, type S } from './kit'

export const SOCIAL_STICKERS: StickerAssetDef[] = []
const add = (spec: Omit<PackSpec, 'cat'>): void => {
  SOCIAL_STICKERS.push(pack({ ...spec, cat: 'social' }))
}

const INK = '#141824'
const PINK = '#FF3E7F'
const BLUE = '#2F8BFF'
const PURPLE = '#7A5CFF'
const CYAN = '#18C8F0'
const RED = '#FF2F45'
const YEL = '#FFC233'
const GREEN = '#22C77A'

type Glyph = (c: CanvasRenderingContext2D, k: number) => void

/** 点赞拇指（线性图标，k = 半尺寸） */
const gThumb: Glyph = (c, k) => {
  c.beginPath()
  c.moveTo(-k * 0.55, -k * 0.05)
  c.lineTo(-k * 0.2, -k * 0.05)
  c.lineTo(k * 0.02, -k * 0.62)
  c.quadraticCurveTo(k * 0.28, -k * 0.68, k * 0.22, -k * 0.3)
  c.lineTo(k * 0.16, -k * 0.08)
  c.lineTo(k * 0.52, -k * 0.08)
  c.quadraticCurveTo(k * 0.7, -k * 0.04, k * 0.62, k * 0.16)
  c.lineTo(k * 0.48, k * 0.56)
  c.quadraticCurveTo(k * 0.42, k * 0.66, k * 0.3, k * 0.66)
  c.lineTo(-k * 0.2, k * 0.66)
  c.lineTo(-k * 0.2, -k * 0.05)
  c.moveTo(-k * 0.55, -k * 0.05)
  c.lineTo(-k * 0.55, k * 0.66)
  c.lineTo(-k * 0.2, k * 0.66)
}
const gHeart: Glyph = (c, k) => K.heart(c, 0, k * 0.02, k * 0.62)
const gStar: Glyph = (c, k) => K.star(c, 0, k * 0.04, k * 0.66, k * 0.28)
const gPlus: Glyph = (c, k) => {
  c.beginPath()
  c.moveTo(-k * 0.45, 0)
  c.lineTo(k * 0.45, 0)
  c.moveTo(0, -k * 0.45)
  c.lineTo(0, k * 0.45)
}
const gShare: Glyph = (c, k) => {
  c.beginPath()
  c.moveTo(k * 0.6, -k * 0.1)
  c.lineTo(k * 0.05, -k * 0.6)
  c.lineTo(k * 0.05, -k * 0.32)
  c.quadraticCurveTo(-k * 0.6, -k * 0.24, -k * 0.62, k * 0.55)
  c.quadraticCurveTo(-k * 0.3, k * 0.08, k * 0.05, k * 0.12)
  c.lineTo(k * 0.05, k * 0.4)
  c.closePath()
}
const gBubble: Glyph = (c, k) => {
  c.beginPath()
  c.ellipse(0, -k * 0.06, k * 0.62, k * 0.5, 0, PI * 0.62, PI * 2.45)
  c.lineTo(-k * 0.5, k * 0.6)
  c.closePath()
}
const gBell: Glyph = (c, k) => {
  c.beginPath()
  c.moveTo(-k * 0.55, k * 0.36)
  c.quadraticCurveTo(-k * 0.42, k * 0.2, -k * 0.42, -k * 0.1)
  c.quadraticCurveTo(-k * 0.42, -k * 0.56, 0, -k * 0.58)
  c.quadraticCurveTo(k * 0.42, -k * 0.56, k * 0.42, -k * 0.1)
  c.quadraticCurveTo(k * 0.42, k * 0.2, k * 0.55, k * 0.36)
  c.closePath()
  c.moveTo(k * 0.14, k * 0.48)
  c.arc(0, k * 0.48, k * 0.14, 0, PI)
}

/** App 圆角按钮 + 白色图标（fillGlyph=true 实心，否则描线） */
function appBtn(s: S, x: number, y: number, size: number, c0: string, c1: string, glyph: Glyph, fillGlyph = true, gcol = '#FFFFFF'): void {
  const c = s.c
  const p = (): void => rrc(c, x, y, size, size, size * 0.3)
  cut(s, p, { w: 4 })
  p()
  fill(c, lg(c, x - size / 2, y - size / 2, x + size / 2, y + size / 2, c0, c1))
  K.gloss(s, p, y - size / 2, y, 0.3)
  c.save()
  c.translate(x, y)
  glyph(c, size * 0.42)
  if (fillGlyph) fill(c, gcol)
  else stroke(c, gcol, size * 0.075)
  c.restore()
}

/** 被点一下的缩放：按下 0.86 → 回弹过冲 */
function press(s: S, t0: number): number {
  if (s.still) return 1
  const t = s.t
  if (t < t0) return 1
  if (t < t0 + 0.1) return K.lerp(1, 0.84, (t - t0) / 0.1)
  return K.lerp(0.84, 1, ease.elastic(c01((t - t0 - 0.1) / 0.5)))
}

/** 卡通小手（点按），点在 (x, y) */
function tapHand(s: S, x: number, y: number, t0: number, sc = 0.9): void {
  if (s.still) return
  const t = s.t
  const show = seg(t, t0 - 0.45, t0 - 0.2) * (1 - seg(t, t0 + 0.4, t0 + 0.7))
  if (show <= 0) return
  const dip = t >= t0 - 0.08 && t < t0 + 0.12 ? 5 : 0
  const c = s.c
  c.save()
  c.globalAlpha *= show
  K.hand(s, x + 6, y + 4 + dip + (1 - show) * 30, sc, -0.3)
  c.restore()
}

function label(s: S, str: string, x: number, y: number, size: number, col = '#FFFFFF', maxW = 180): void {
  text(s, str, x, y, { size, font: F.hei, weight: 900, fill: col, st: [[col === '#FFFFFF' ? INK : '#FFFFFF', size * 0.24]], sh: ['rgba(0,0,0,0.3)', 5, 2], maxW })
}

add({
  id: 'pk-social-sanlian',
  name: '一键三连',
  box: [260, 160],
  at: [0.5, 0.82],
  kw: '一键三连 三连 点赞投币收藏 求三连 支持 B站 关注',
  note: '点赞、投币、收藏三个按钮依次弹出并被点亮，最后一圈彩色进度环把三个按钮串起来、爆出彩屑，下方「一键三连！」逐字弹出',
  params: [pText('text', '文字', '一键三连！'), pColor('accent', '主色', PINK)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', PINK)
    const btns: Array<[string, string, Glyph, string]> = [[col, shade(col, -0.25), gThumb, '点赞'], [YEL, '#FF8A1F', (cc, k) => { K.circ(cc, 0, 0, k * 0.6) }, '投币'], [CYAN, BLUE, gStar, '收藏']]
    btns.forEach(([c0, c1, g, name], i) => {
      const x = (i - 1) * 78
      const t0 = 0.15 + i * 0.25
      const e = s.still ? 1 : ease.back(seg(t, t0, t0 + 0.3), 2.2)
      if (e <= 0) return
      c.save()
      K.scaleAt(c, x, -14, Math.max(0.001, e) * press(s, t0 + 0.35))
      appBtn(s, x, -14, 62, c0, c1, g, i !== 0)
      if (i === 1) text(s, '币', x, -13, { size: 22, font: F.hei, weight: 900, fill: '#FF8A1F' })
      c.restore()
      text(s, name, x, 30, { size: 12, font: F.hei, weight: 800, fill: '#FFFFFF', st: [[INK, 3]] })
      K.sparks(s, { n: 6, x, y: -14, t0: t0 + 0.4, dur: 0.4, r0: 30, r1: 50, size: 2.6, colors: [c0, '#FFFFFF'], kind: 'star', seed: i + 2 })
    })
    const ru = s.still ? 1 : ease.io2(seg(t, 1.0, 1.4))
    if (ru > 0) {
      c.save()
      c.globalAlpha *= s.still ? 0.9 : 1 - seg(t, 1.6, 2.2) * 0.6
      rrc(c, 0, -14, 236, 82, 30)
      c.setLineDash([236 * 2 * ru + 82 * 2 * ru, 9999])
      stroke(c, lg(c, -118, 0, 118, 0, col, YEL, CYAN), 4)
      c.restore()
      K.confetti(s, { n: 18, x0: -120, x1: 120, y0: -70, y1: 70, colors: [col, YEL, CYAN, '#FFFFFF'], size: 3.6, seed: 4, alpha: s.still ? 0.8 : c01((t - 1.3) * 3) })
    }
    K.chars(s, s.str('text', '一键三连！'), 0, 62, { size: 26, font: F.fun, weight: 900, fill: '#FFFFFF', st: [[INK, 7]], sh: ['rgba(0,0,0,0.3)', 6, 3], maxW: 220 }, (i) => {
      const k = s.still ? 1 : seg(t, 1.1 + i * 0.06, 1.35 + i * 0.06)
      if (k <= 0) return null
      return { sc: K.popScale(k, 0.2, 2.4), fill: [col, YEL, CYAN][i % 3] }
    })
  }
})

add({
  id: 'pk-social-subscribe',
  name: '订阅按钮',
  box: [250, 140],
  at: [0.5, 0.84],
  kw: '订阅 subscribe 关注频道 订阅按钮 YouTube 小铃铛 求订阅',
  note: '红色「订阅」按钮弹出，小手点下去后按钮变灰写着「已订阅」，右侧小铃铛随即摇晃并亮起通知红点',
  params: [pText('text', '按钮', '订阅'), pText('text2', '已订阅', '已订阅'), pColor('accent', '按钮色', RED)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', RED)
    const tap = 0.8
    const done = s.still || t >= tap
    const e = s.still ? 1 : ease.back(s.in(0.35), 1.8)
    c.save()
    c.translate(-26, 0)
    K.scaleAt(c, 0, 0, Math.max(0.001, e) * press(s, tap))
    const b = (): void => rrc(c, 0, 0, 160, 56, 14)
    cut(s, b, { w: 4.5 })
    b()
    fill(c, done ? lg(c, 0, -28, 0, 28, '#5A6070', '#3A3F4C') : lg(c, 0, -28, 0, 28, shade(col, 0.3), col, shade(col, -0.25)))
    K.gloss(s, b, -28, 0, 0.3)
    c.save()
    c.translate(-52, 0)
    if (done) {
      K.trim(c, [[-9, 0], [-3, 7], [10, -8]], 1)
      stroke(c, '#FFFFFF', 3.5)
    } else {
      rrc(c, 0, 0, 26, 18, 5)
      fill(c, '#FFFFFF')
      K.poly(c, [-4, -5, -4, 5, 6, 0])
      fill(c, col)
    }
    c.restore()
    text(s, done ? s.str('text2', '已订阅') : s.str('text', '订阅'), 14, 1, { size: 22, font: F.hei, weight: 900, fill: '#FFFFFF', sp: 2, maxW: 100 })
    c.restore()
    tapHand(s, -6, 6, tap)
    const be = s.still ? 1 : ease.back(seg(t, tap + 0.1, tap + 0.4), 2.4)
    if (be > 0) {
      const sw = s.still ? 0.15 : Math.sin(seg(t, tap + 0.3, tap + 1.4) * PI * 6) * 0.35 * (1 - seg(t, tap + 0.3, tap + 1.4))
      c.save()
      c.translate(86, -2)
      c.scale(be, be)
      K.rotAt(c, 0, -22, sw)
      const bp = (): void => gBell(c, 30)
      cut(s, bp, { w: 3.5 })
      gBell(c, 30)
      fill(c, lg(c, 0, -18, 0, 18, '#FFE07A', YEL, '#E09A10'))
      c.restore()
      c.save()
      c.translate(100, -18)
      c.scale(be, be)
      K.circ(c, 0, 0, 7)
      fill(c, col)
      stroke(c, '#FFFFFF', 2)
      c.restore()
      if (!s.still) {
        for (const d of [-1, 1]) {
          c.save()
          c.globalAlpha *= Math.abs(sw) * 2
          c.beginPath()
          c.arc(86, -6, 28, d > 0 ? -0.5 : PI - 0.3, d > 0 ? 0.3 : PI + 0.5)
          stroke(c, YEL, 2.4)
          c.restore()
        }
      }
    }
  }
})

add({
  id: 'pk-social-bell',
  name: '开启小铃铛',
  box: [190, 200],
  at: [0.84, 0.3],
  kw: '小铃铛 通知 开启通知 更新提醒 铃铛 提醒 不错过',
  note: '金色铃铛左右大幅摇摆、铃舌来回敲，两侧弹出「叮」的声波弧，右上角红色数字角标从 1 跳到 99+，下方「开启小铃铛」',
  params: [pText('text', '文字', '开启小铃铛'), pColor('accent', '铃铛色', YEL)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', YEL)
    const e = s.still ? 1 : ease.back(s.in(0.35), 2)
    const sw = s.still ? 0.2 : Math.sin(t * 9) * 0.35 * (0.4 + 0.6 * Math.abs(Math.sin(t * 1.2)))
    c.save()
    c.translate(0, -14)
    c.scale(e, e)
    K.rotAt(c, 0, -60, sw)
    c.save()
    c.translate(-Math.sin(sw) * 40 * 0.5, 0)
    K.circ(c, 0, 44, 10)
    fill(c, K.rg(c, -3, 41, 1, 10, '#FFF3C4', shade(col, -0.3)))
    c.restore()
    const bp = (): void => gBell(c, 100)
    cut(s, bp, { w: 5 })
    gBell(c, 100)
    fill(c, lg(c, -50, -50, 50, 50, shade(col, 0.5), col, shade(col, -0.35)))
    c.save()
    gBell(c, 100)
    c.clip()
    K.ell(c, -18, -24, 10, 26, 0.3)
    fill(c, rgba('#FFFFFF', 0.45))
    c.restore()
    rrc(c, 0, -62, 18, 12, 5)
    fill(c, shade(col, -0.3))
    c.restore()
    if (!s.still) {
      for (const d of [-1, 1]) {
        const u = (t * 2 + (d > 0 ? 0.5 : 0)) % 1
        c.save()
        c.globalAlpha *= 1 - u
        c.beginPath()
        c.arc(0, -14, 64 + u * 20, d > 0 ? -0.6 : PI - 0.4, d > 0 ? 0.4 : PI + 0.6)
        stroke(c, '#FFFFFF', 4)
        c.restore()
      }
    }
    const nu = s.still ? 1 : ease.out3(seg(t, 0.3, 1.4))
    const n = Math.max(1, Math.round(nu * 99))
    const be = s.still ? 1 : ease.back(seg(t, 0.25, 0.5), 2.6)
    if (be > 0) {
      c.save()
      K.scaleAt(c, 46, -60, Math.max(0.001, be) * (1 + (s.still ? 0 : Math.max(0, Math.sin(t * 6)) * 0.08)))
      const str = n >= 99 ? '99+' : String(n)
      const w = 30 + (str.length - 1) * 9
      const tag = (): void => rrc(c, 46, -60, w, 28, 14)
      cut(s, tag, { w: 3 })
      tag()
      fill(c, RED)
      text(s, str, 46, -59, { size: 15, font: F.black, weight: 900, fill: '#FFFFFF', maxW: w - 6 })
      c.restore()
    }
    label(s, s.str('text', '开启小铃铛'), 0, 80, 22)
  }
})

add({
  id: 'pk-social-like-count',
  name: '点赞 +1',
  box: [220, 180],
  at: [0.82, 0.62],
  kw: '点赞 赞 like 大拇指 +1 支持 好评 双击 赞一个',
  note: '粉色点赞按钮被小手点下，拇指图标由线框变实心并向上竖一下，爆出一圈小爱心，「+1」往上飘走，旁边点赞数加一',
  params: [pText('text', '点赞数', '1.2w'), pColor('accent', '主色', PINK)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', PINK)
    const tap = 0.7
    const on = s.still || t >= tap
    const e = s.still ? 1 : ease.back(s.in(0.35), 1.8)
    c.save()
    c.translate(-30, -6)
    K.scaleAt(c, 0, 0, Math.max(0.001, e) * press(s, tap))
    const kick = s.still ? 0 : Math.sin(seg(t, tap + 0.05, tap + 0.35) * PI) * -0.3
    const p = (): void => K.circ(c, 0, 0, 52)
    cut(s, p, { w: 4.5 })
    p()
    fill(c, on ? K.rg(c, -14, -16, 4, 56, shade(col, 0.45), col, shade(col, -0.3)) : '#FFFFFF')
    K.gloss(s, p, -52, -8, 0.3)
    c.save()
    c.rotate(kick)
    gThumb(c, 46)
    if (on) fill(c, '#FFFFFF')
    else stroke(c, '#5A6070', 4)
    c.restore()
    c.restore()
    tapHand(s, -26, 6, tap)
    if (on) {
      for (let i = 0; i < 8; i += 1) {
        const u = s.still ? 0.5 : seg(t, tap, tap + 0.6)
        if (u <= 0 || u >= 1) continue
        const a = (i / 8) * TAU
        c.save()
        c.globalAlpha *= 1 - u
        K.heart(c, -30 + Math.cos(a) * (50 + u * 30), -6 + Math.sin(a) * (50 + u * 30), 5 * (1 - u * 0.5))
        fill(c, i % 2 ? col : YEL)
        c.restore()
      }
      const fu = s.still ? 0.3 : seg(t, tap + 0.05, tap + 1)
      if (fu < 1) {
        c.save()
        c.globalAlpha *= 1 - ease.in2(fu)
        label(s, '+1', 20, -60 - fu * 30, 26, col, 60)
        c.restore()
      }
    }
    const base = s.str('text', '1.2w')
    label(s, base, 60, 4, 22, '#FFFFFF', 80)
  }
})

add({
  id: 'pk-social-follow',
  name: '关注 +',
  box: [180, 200],
  at: [0.86, 0.5],
  kw: '关注 加关注 +关注 follow 关注我 头像 粉丝 点关注',
  note: '圆形头像带渐变描边环弹出，底部红色「+」小圆被点一下，转一圈变成白底绿勾，头像环亮起一圈光，下方「已关注」',
  params: [pText('text', '文字', '已关注'), pColor('accent', '描边色', PINK)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', PINK)
    const tap = 0.75
    const on = s.still || t >= tap + 0.15
    const e = s.still ? 1 : ease.back(s.in(0.35), 1.8)
    c.save()
    c.translate(0, -20)
    c.scale(e, e)
    K.circ(c, 0, 0, 58)
    fill(c, lg(c, -58, -58, 58, 58, YEL, col, PURPLE))
    if (on && !s.still) {
      const g = seg(t, tap + 0.15, tap + 0.7)
      c.save()
      c.globalAlpha *= 1 - g
      K.circ(c, 0, 0, 58 + g * 20)
      stroke(c, col, 4)
      c.restore()
    }
    K.circ(c, 0, 0, 51)
    fill(c, '#FFFFFF')
    K.circ(c, 0, 0, 47)
    fill(c, lg(c, 0, -47, 0, 47, '#BFE4FF', '#6FA8FF'))
    c.save()
    K.circ(c, 0, 0, 47)
    c.clip()
    K.circ(c, 0, -10, 18)
    fill(c, '#FFFFFF')
    K.ell(c, 0, 36, 34, 26)
    fill(c, '#FFFFFF')
    c.restore()
    const spin = s.still ? 0 : seg(t, tap, tap + 0.3) * TAU
    c.save()
    c.translate(0, 52)
    c.scale(press(s, tap), press(s, tap))
    c.rotate(spin)
    const b = (): void => K.circ(c, 0, 0, 16)
    cut(s, b, { w: 3 })
    b()
    fill(c, on ? '#FFFFFF' : RED)
    if (on) {
      K.trim(c, [[-7, 0], [-2, 6], [8, -6]], 1)
      stroke(c, GREEN, 3.5)
    } else {
      gPlus(c, 20)
      stroke(c, '#FFFFFF', 3.5)
    }
    c.restore()
    c.restore()
    tapHand(s, 0, 32, tap, 0.8)
    if (on) {
      const te = s.still ? 1 : ease.back(seg(t, tap + 0.2, tap + 0.5), 2)
      c.save()
      K.scaleAt(c, 0, 82, Math.max(0.001, te))
      label(s, s.str('text', '已关注'), 0, 82, 22)
      c.restore()
    }
  }
})

add({
  id: 'pk-social-share-plane',
  name: '转发分享',
  box: [240, 190],
  at: [0.8, 0.4],
  kw: '转发 分享 share 分享给朋友 纸飞机 发送 扩散 安利给',
  note: '蓝色分享按钮被点一下，一只白色纸飞机从按钮里飞出，沿弧线绕一圈带出虚线轨迹飞向右上，途中留下一串小点，下方「转发给好友」',
  params: [pText('text', '文字', '转发给好友'), pColor('accent', '按钮色', BLUE)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', BLUE)
    const tap = 0.5
    const e = s.still ? 1 : ease.back(s.in(0.35), 1.8)
    c.save()
    K.scaleAt(c, -50, 20, Math.max(0.001, e) * press(s, tap))
    appBtn(s, -50, 20, 76, shade(col, 0.3), shade(col, -0.2), gShare)
    c.restore()
    tapHand(s, -46, 26, tap)
    const route = K.bez([-50, 0], [-10, -110], [80, 30], [100, -70], 48)
    const u = s.still ? 0.85 : ease.io2(seg(t, tap + 0.1, tap + 1.2))
    if (u > 0) {
      c.save()
      c.setLineDash([3, 7])
      K.trim(c, route, u)
      stroke(c, rgba('#FFFFFF', 0.85), 2.4)
      c.restore()
      const p = K.along(route, Math.max(0.001, u))
      c.save()
      c.translate(p.x, p.y)
      c.rotate(p.a)
      const plane = (): void => K.poly(c, [22, 0, -16, -14, -8, 0, -16, 14])
      cut(s, plane, { w: 3 })
      plane()
      fill(c, lg(c, 0, -14, 0, 14, '#FFFFFF', '#DCE8FF'))
      K.poly(c, [22, 0, -8, 0, -16, 14])
      fill(c, '#B8CCF5')
      c.restore()
    }
    label(s, s.str('text', '转发给好友'), 10, 80, 20)
  }
})

add({
  id: 'pk-social-comment-stack',
  name: '评论刷屏',
  box: [240, 210],
  at: [0.24, 0.5],
  kw: '评论 评论区 留言 评论刷屏 网友评论 热评 聊天 讨论',
  note: '一条条评论气泡从下往上冒出、把前面的挤上去，每条带彩色头像和短句，最上面的淡出；左下评论按钮上的数字跟着涨',
  params: [pText('text', '评论1', '太好看了！'), pText('text2', '评论2', '马住学习'), pText('text3', '评论3', '求下一期'), pColor('accent', '按钮色', PURPLE)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', PURPLE)
    const msgs = [s.str('text', '太好看了！'), s.str('text2', '马住学习'), s.str('text3', '求下一期'), '哈哈哈哈', '已三连', '666']
    const av = [PINK, CYAN, YEL, GREEN, PURPLE, BLUE]
    const P = 0.55
    const k = s.still ? 4 : t / P
    c.save()
    c.beginPath()
    c.rect(-120, -105, 240, 170)
    c.clip()
    for (let i = 0; i < 12; i += 1) {
      const age = k - i
      if (age < 0) continue
      const fl = Math.floor(age)
      const step = age < 1 ? 0 : fl - 1 + ease.out3(c01((age - fl) / 0.4))
      const ty = 44 - step * 40
      if (ty < -120) continue
      const a = c01((ty + 110) / 40) * c01(age * 4)
      c.save()
      c.globalAlpha *= a
      K.scaleAt(c, -90, ty, K.popScale(c01(age / 0.3), 0.5, 1.6))
      const x0 = -90
      const m = msgs[i % msgs.length]
      const w = Math.min(160, K.measure(s, m, 15, F.hei, 800) + 30)
      const b = (): void => rr(c, x0 + 24, ty - 16, w, 32, 12)
      cut(s, b, { w: 3, blur: 5, oy: 2 })
      b()
      fill(c, '#FFFFFF')
      K.circ(c, x0, ty, 14)
      fill(c, av[i % av.length])
      K.circ(c, x0, ty - 3, 5)
      fill(c, '#FFFFFF')
      text(s, m, x0 + 38, ty + 0.5, { size: 15, font: F.hei, weight: 800, fill: INK, align: 'left', maxW: 140 })
      c.restore()
    }
    c.restore()
    const n = Math.floor(Math.max(0, k)) + 128
    c.save()
    c.translate(-80, 84)
    appBtn(s, 0, 0, 40, shade(col, 0.3), shade(col, -0.2), gBubble)
    c.restore()
    label(s, String(n), -46, 84, 18, '#FFFFFF', 80)
  }
})

add({
  id: 'pk-social-coin-drop',
  name: '投币',
  thumbAt: 1.75,
  box: [200, 220],
  at: [0.5, 0.4],
  kw: '投币 硬币 打赏 支持 投个币 币 B站 赞赏',
  note: '金币一枚接一枚翻转着从上方落下，「叮」地掉进小猪存钱罐背上的投币口，小猪每接一枚就压扁回弹一下，投币数从 1 加到 2，上方冒出「+1 币」',
  params: [pText('text', '文字', '投币'), pColor('accent', '罐子色', PINK)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', PINK)
    const drops = [0.35, 0.95]
    let got = 0
    let squash = 0
    for (const d0 of drops) {
      const u = s.still ? 1 : seg(t, d0, d0 + 0.45)
      if (u >= 1) got += 1
      if (!s.still && t > d0 + 0.45 && t < d0 + 0.75) squash = Math.max(squash, Math.sin(seg(t, d0 + 0.45, d0 + 0.75) * PI))
      if (u > 0 && u < 1) {
        const y = K.lerp(-110, 0, ease.in2(u))
        const flip = Math.abs(Math.cos(u * PI * 3))
        c.save()
        c.translate(-6, y)
        c.scale(Math.max(0.15, flip), 1)
        K.circ(c, 0, 0, 18)
        fill(c, K.rg(c, -5, -5, 1, 19, '#FFF3B0', YEL, '#D08A10'))
        K.circ(c, 0, 0, 13)
        stroke(c, '#D08A10', 2)
        text(s, '币', 0, 1, { size: 14, font: F.hei, weight: 900, fill: '#B06A00' })
        c.restore()
      }
    }
    const e = s.still ? 1 : ease.back(s.in(0.3), 1.8)
    c.save()
    c.translate(0, 50)
    K.scaleAt(c, 0, 40, Math.max(0.001, e) * (1 + squash * 0.1), Math.max(0.001, e) * (1 - squash * 0.1))
    const dark = shade(col, -0.3)
    const ear = (pts: number[]): void => {
      c.moveTo(pts[0], pts[1])
      c.quadraticCurveTo(pts[2], pts[3], pts[4], pts[5])
      c.quadraticCurveTo(pts[6], pts[7], pts[8], pts[9])
      c.closePath()
    }
    const farEar = [2, -40, 6, -62, 16, -66, 30, -56, 32, -40]
    const nearEar = [24, -36, 32, -62, 46, -66, 56, -52, 52, -28]
    const legs: Array<[number, boolean]> = [[-46, false], [-24, true], [12, false], [34, true]]
    const tail = (): void => {
      c.beginPath()
      c.moveTo(-60, -6)
      c.bezierCurveTo(-78, -4, -86, -26, -75, -27)
      c.bezierCurveTo(-66, -28, -68, -13, -83, -14)
    }
    tail()
    stroke(c, '#FFFFFF', 11)
    tail()
    stroke(c, dark, 5)
    cut(s, () => {
      c.beginPath()
      for (const [x] of legs) K.rrSub(c, x, 28, 18, 28, 7)
      ear(farEar)
      ear(nearEar)
      c.moveTo(64, 0)
      c.ellipse(0, 0, 64, 46, 0, 0, TAU)
      c.moveTo(78, 2)
      c.ellipse(62, 2, 16, 19, 0, 0, TAU)
    }, { w: 5 })
    for (const [x, front] of legs) {
      rr(c, x, 28, 18, 28, 7)
      fill(c, front ? col : dark)
      stroke(c, shade(col, -0.45), 2)
    }
    c.beginPath()
    ear(farEar)
    fill(c, dark)
    const body = (): void => K.ell(c, 0, 0, 64, 46)
    body()
    fill(c, K.rg(c, -20, -16, 4, 70, shade(col, 0.5), col, shade(col, -0.22)))
    K.gloss(s, body, -46, -10, 0.35)
    body()
    stroke(c, shade(col, -0.45), 2)
    c.beginPath()
    ear(nearEar)
    fill(c, shade(col, 0.05))
    stroke(c, shade(col, -0.45), 2)
    K.poly(c, [33, -40, 44, -55, 48, -36])
    fill(c, shade(col, 0.45))
    K.ell(c, 62, 2, 16, 19)
    fill(c, shade(col, 0.3))
    stroke(c, shade(col, -0.45), 2)
    for (const x of [57, 68]) {
      K.ell(c, x, 2, 3, 5.5)
      fill(c, shade(col, -0.5))
    }
    K.circ(c, 32, -13, 5.5)
    fill(c, INK)
    K.circ(c, 34, -15, 1.8)
    fill(c, '#FFFFFF')
    K.ell(c, 36, 12, 8, 4.5)
    fill(c, rgba('#FFFFFF', 0.35))
    rrc(c, -6, -38, 36, 8, 4)
    fill(c, shade(col, -0.6))
    text(s, s.str('text', '投币'), -14, 8, { size: 22, font: F.hei, weight: 900, fill: '#FFFFFF', st: [[shade(col, -0.4), 4]], maxW: 70 })
    c.restore()
    if (got > 0) {
      const last = drops[got - 1] + 0.45
      const fu = s.still ? 0.3 : seg(t, last, last + 0.8)
      if (fu < 1) {
        c.save()
        c.globalAlpha *= 1 - ease.in2(fu)
        text(s, `+${got} 币`, 56, -34 - fu * 30, { size: 24, font: F.hei, weight: 900, fill: YEL, st: [[INK, 5]], sh: ['rgba(0,0,0,0.3)', 5, 2], maxW: 80 })
        c.restore()
      }
    }
  }
})

add({
  id: 'pk-social-favorite',
  name: '收藏',
  box: [190, 190],
  at: [0.82, 0.5],
  kw: '收藏 星标 收藏夹 喜欢 保存 加入收藏 star',
  note: '空心星按钮被点下，星星从中心向外「充满」金色、转半圈弹大再落回，周围一圈小星星和光点炸开，下方「已收藏」',
  params: [pText('text', '文字', '已收藏'), pColor('accent', '星色', YEL)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', YEL)
    const tap = 0.6
    const fu = s.still ? 1 : ease.out3(seg(t, tap, tap + 0.3))
    const spin = s.still ? 0 : ease.back(seg(t, tap, tap + 0.5), 1.6) * PI * 0.4
    const e = s.still ? 1 : ease.back(s.in(0.35), 1.8)
    c.save()
    c.translate(0, -14)
    K.scaleAt(c, 0, 0, Math.max(0.001, e) * press(s, tap) * (1 + Math.sin(fu * PI) * 0.15))
    c.rotate(spin)
    const st = (): void => K.softStar(c, 0, 0, 60, 28, 5)
    cut(s, st, { w: 5 })
    st()
    fill(c, '#FFFFFF')
    if (fu > 0) {
      c.save()
      st()
      c.clip()
      K.circ(c, 0, 0, 64 * fu)
      fill(c, K.rg(c, -10, -14, 2, 64, '#FFF8D0', col, shade(col, -0.3)))
      c.restore()
    }
    K.softStar(c, 0, 0, 60, 28, 5)
    stroke(c, fu > 0 ? shade(col, -0.3) : '#C9CED8', 3)
    c.restore()
    tapHand(s, 4, -4, tap)
    for (let i = 0; i < 8; i += 1) {
      const u = s.still ? 0.5 : seg(t, tap + 0.1, tap + 0.7)
      if (u <= 0 || u >= 1) continue
      const a = (i / 8) * TAU + 0.2
      c.save()
      c.globalAlpha *= 1 - u
      K.star(c, Math.cos(a) * (60 + u * 30), -14 + Math.sin(a) * (60 + u * 30), 6, 2.6)
      fill(c, i % 2 ? col : '#FFFFFF')
      c.restore()
    }
    if (s.still || t > tap + 0.2) label(s, s.str('text', '已收藏'), 0, 74, 22)
  }
})

add({
  id: 'pk-social-double-tap',
  name: '双击爱心',
  thumbAt: 0.95,
  box: [220, 220],
  at: [0.5, 0.5],
  kw: '双击 双击点赞 爱心 喜欢 小红心 点赞 抖音 心动',
  note: '手指在屏幕上「哒哒」点两下，点击处冒出两圈波纹，一颗大红心带着白描边歪着蹦出、放大到过冲再缩小，停一下往上飘散，周围溅出小心心；关掉「结尾淡出」爱心就一直留在画面上',
  params: [pColor('accent', '爱心色', RED)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', RED)
    const taps = [0.4, 0.58]
    for (const k of taps) K.ring(s, 0, 20, k, 6, 46, rgba('#FFFFFF', 0.9), 4, 0.4)
    tapHand(s, 4, 26, 0.5)
    const u = s.still ? 0.45 : seg(t, 0.62, 1.8)
    if (u <= 0) return
    const sc = u < 0.25 ? K.lerp(0.2, 1.25, ease.out3(u / 0.25)) : u < 0.4 ? K.lerp(1.25, 1, ease.io2((u - 0.25) / 0.15)) : 1
    // 爱心飘走：关掉「结尾淡出」时留在画面上
    const gone = s.still || !s.on('fadeOut', true) ? 0 : seg(t, 1.7, 2.3)
    c.save()
    c.globalAlpha *= 1 - gone
    c.translate(0, -10 - ease.in2(gone) * 60)
    c.rotate(-0.18)
    c.scale(sc, sc)
    const hp = (): void => K.heart(c, 0, 0, 60)
    cut(s, hp, { w: 6 })
    hp()
    fill(c, K.rg(c, -20, -24, 4, 70, shade(col, 0.5), col, shade(col, -0.3)))
    K.ell(c, -24, -22, 12, 7, -0.6)
    fill(c, rgba('#FFFFFF', 0.7))
    c.restore()
    for (let i = 0; i < 7; i += 1) {
      const v = s.still ? 0.5 : seg(t, 0.65, 1.25)
      if (v <= 0 || v >= 1) continue
      const a = -PI / 2 + (i - 3) * 0.45
      c.save()
      c.globalAlpha *= 1 - v
      K.heart(c, Math.cos(a) * (40 + v * 60), -10 + Math.sin(a) * (40 + v * 60), 7)
      fill(c, i % 2 ? PINK : col)
      c.restore()
    }
  }
})

add({
  id: 'pk-social-danmaku',
  name: '弹幕飘过',
  box: [280, 160],
  at: [0.5, 0.2],
  kw: '弹幕 飘过 前方高能 哈哈哈 评论 B站 刷屏 弹幕护体',
  note: '四条轨道上的彩色描边弹幕从右往左以不同速度飘过，有的带「高能」小标签、有的是大号加粗，循环不断',
  params: [pText('text', '弹幕1', '哈哈哈哈哈'), pText('text2', '弹幕2', '前方高能！'), pText('text3', '弹幕3', '弹幕护体'), pColor('accent', '强调色', PINK)],
  draw: (s) => {
    const c = s.c
    const t = s.still ? 1.3 : s.t
    const col = s.col('accent', PINK)
    const lines: Array<[string, string, number, number, number]> = [
      [s.str('text', '哈哈哈哈哈'), '#FFFFFF', 18, 70, 0],
      [s.str('text2', '前方高能！'), col, 22, 54, 0.4],
      [s.str('text3', '弹幕护体'), CYAN, 17, 80, 0.15],
      ['awsl', YEL, 16, 62, 0.7],
      ['名场面打卡', '#FFFFFF', 15, 90, 0.55],
      ['泪目', GREEN, 18, 74, 0.25]
    ]
    c.save()
    c.beginPath()
    c.rect(-140, -80, 280, 160)
    c.clip()
    lines.forEach(([str, cc, size, spd, off], i) => {
      const lane = i % 4
      const y = -54 + lane * 36
      const w = K.measure(s, str, size, F.hei, 900) + 30
      const span = 280 + w
      const x = 140 + w / 2 - (((t + off * 4) * spd + i * 97) % span)
      const strong = cc === col
      if (strong) {
        rrc(c, x, y, w + 12, size + 14, (size + 14) / 2)
        stroke(c, col, 2)
        rrc(c, x - w / 2 - 2, y, 28, 18, 5)
        fill(c, col)
        text(s, '高能', x - w / 2 - 2, y + 0.5, { size: 10, font: F.hei, weight: 900, fill: '#FFFFFF' })
      }
      text(s, str, x + (strong ? 14 : 0), y, { size, font: F.hei, weight: 900, fill: cc, st: [[rgba('#000000', 0.7), 4]], maxW: 200 })
    })
    c.restore()
  }
})

add({
  id: 'pk-social-gift-rocket',
  name: '礼物火箭',
  thumbAt: 1.2,
  box: [240, 230],
  at: [0.78, 0.4],
  kw: '礼物 送礼 火箭 打赏 直播 刷礼物 感谢老板 大气',
  note: '直播间礼物条从左滑入写着「送出 火箭 x1」，随后一枚紫粉渐变火箭从底部喷着火冲上来、尾焰拖出彩虹烟，飞过时洒下金币，礼物数 x1 → x10 连击跳动',
  params: [pText('text', '昵称', '神秘老板'), pColor('accent', '火箭色', PURPLE), pColor('accent2', '尾翼色', YEL)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', PURPLE)
    const finCol = s.col('accent2', YEL)
    const be = s.still ? 1 : ease.out3(s.in(0.4))
    c.save()
    c.translate((1 - be) * -240, 70)
    const bar = (): void => rrc(c, -20, 0, 200, 46, 23)
    cut(s, bar, { w: 3.5 })
    bar()
    fill(c, lg(c, -120, 0, 80, 0, rgba(col, 0.95), rgba(PINK, 0.85)))
    K.circ(c, -98, 0, 18)
    fill(c, '#FFFFFF')
    K.circ(c, -98, -4, 7)
    fill(c, col)
    text(s, s.str('text', '神秘老板'), -74, -8, { size: 13, font: F.hei, weight: 900, fill: '#FFFFFF', align: 'left', maxW: 90 })
    text(s, '送出 火箭', -74, 10, { size: 11, font: F.hei, weight: 700, fill: YEL, align: 'left', maxW: 90 })
    const combo = s.still ? 10 : Math.min(10, 1 + Math.floor(Math.max(0, t - 0.6) * 6))
    const pop = s.still ? 1 : K.popScale(c01(((t - 0.6) * 6) % 1 * 2), 0.6, 1.6)
    c.save()
    K.scaleAt(c, 52, 0, pop)
    text(s, `x${combo}`, 52, 0, { size: 26, font: F.black, weight: 900, italic: true, fill: K.gold(c, -14, 14), st: [[INK, 4]], maxW: 52 })
    c.restore()
    c.restore()
    const u = s.still ? 0.55 : ease.io2(seg(t, 0.5, 1.8))
    const fly = s.still ? 1 : 1 - seg(t, 1.8, 2.05)
    if (u > 0 && fly > 0) {
      const x = K.lerp(-60, 66, u)
      const y = K.lerp(60, -76, u)
      const ang = Math.atan2(-136, 126)
      const dx = Math.cos(ang)
      const dy = Math.sin(ang)
      c.save()
      c.globalAlpha *= fly
      // 彩虹烟：从尾焰往后拖
      const rain = [PINK, YEL, CYAN, GREEN]
      const tail = 130 * Math.min(u, 0.6)
      for (let i = 0; i < 4; i += 1) {
        const off = (i - 1.5) * 5.5
        c.beginPath()
        c.moveTo(x - dx * 46 - dy * off, y - dy * 46 + dx * off)
        c.lineTo(x - dx * (46 + tail) - dy * off * 1.6, y - dy * (46 + tail) + dx * off * 1.6)
        stroke(c, rgba(rain[i], 0.75), 5.5)
      }
      for (let i = 0; i < 5; i += 1) {
        const v = (u * 5 + i * 0.2) % 1
        c.save()
        c.globalAlpha *= 1 - v
        K.circ(c, x - 66 + i * 18, y + 34 + v * 60, 5)
        fill(c, YEL)
        c.restore()
      }
      c.translate(x, y)
      c.rotate(ang + PI / 2)
      // 尾焰
      const flick = s.still ? 0 : Math.sin(t * 40) * 5
      for (const [w, len, paint] of [[11, 34 + flick, '#FF7A1A'], [6, 20 + flick * 0.6, '#FFF3B0']] as Array<[number, number, string]>) {
        c.beginPath()
        c.moveTo(-w, 26)
        c.quadraticCurveTo(-w, 26 + len * 0.6, 0, 26 + len)
        c.quadraticCurveTo(w, 26 + len * 0.6, w, 26)
        c.closePath()
        fill(c, paint)
      }
      const body = (): void => {
        c.moveTo(0, -46)
        c.bezierCurveTo(20, -32, 22, -4, 15, 22)
        c.lineTo(-15, 22)
        c.bezierCurveTo(-22, -4, -20, -32, 0, -46)
        c.closePath()
      }
      const fin = (d: number): void => {
        c.moveTo(d * 14, -2)
        c.bezierCurveTo(d * 28, 6, d * 31, 20, d * 30, 36)
        c.lineTo(d * 13, 21)
        c.closePath()
      }
      cut(s, () => {
        c.beginPath()
        body()
        fin(1)
        fin(-1)
        K.rrSub(c, -11, 20, 22, 10, 3)
      }, { w: 3.5 })
      rr(c, -11, 20, 22, 10, 3)
      fill(c, '#5C6072')
      c.beginPath()
      body()
      fill(c, lg(c, -18, 0, 18, 0, shade(col, -0.22), shade(col, 0.55), col))
      c.save()
      c.beginPath()
      body()
      c.clip()
      c.fillStyle = PINK
      c.fillRect(-24, -50, 48, 22)
      c.fillStyle = '#FFFFFF'
      c.fillRect(-24, -28, 48, 3)
      c.restore()
      for (const d of [-1, 1]) {
        c.beginPath()
        fin(d)
        fill(c, finCol)
        stroke(c, shade(finCol, -0.3), 1.6)
      }
      rr(c, -2.5, 6, 5, 22, 2.5)
      fill(c, shade(finCol, -0.15))
      K.circ(c, 0, -10, 9)
      fill(c, K.rg(c, -3, -13, 1, 10, '#FFFFFF', '#BFEFFF', '#4FA8E8'))
      stroke(c, '#FFFFFF', 3.5)
      c.restore()
    }
  }
})

add({
  id: 'pk-social-fans',
  name: '涨粉',
  box: [240, 140],
  at: [0.5, 0.84],
  kw: '涨粉 粉丝 粉丝数 关注者 破万粉 感谢关注 里程碑 粉丝增长',
  note: '一排重叠头像一个个弹进来，右边粉丝数从 0 滚到 10000，绿色「↑」箭头不停往上跳，数字到点时整条闪光',
  params: [pText('text', '粉丝数', '10000'), pText('text2', '单位', '粉丝'), pColor('accent', '主色', GREEN)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', GREEN)
    const e = s.still ? 1 : ease.back(s.in(0.35), 1.6)
    c.save()
    K.scaleAt(c, 0, 0, Math.max(0.001, e))
    const bar = (): void => rrc(c, 0, 0, 220, 70, 35)
    cut(s, bar, { w: 4.5 })
    bar()
    fill(c, lg(c, 0, -35, 0, 35, '#2A3142', INK))
    const avc = [PINK, CYAN, YEL, PURPLE]
    avc.forEach((cc, i) => {
      const k = s.still ? 1 : ease.back(seg(t, 0.2 + i * 0.12, 0.45 + i * 0.12), 2)
      if (k <= 0) return
      const x = -82 + i * 20
      c.save()
      K.scaleAt(c, x, 0, Math.max(0.001, k))
      K.circ(c, x, 0, 17)
      fill(c, '#FFFFFF')
      K.circ(c, x, 0, 14.5)
      fill(c, cc)
      K.circ(c, x, -3, 5)
      fill(c, '#FFFFFF')
      K.ell(c, x, 10, 9, 6)
      fill(c, '#FFFFFF')
      c.restore()
    })
    const nu = s.still ? 1 : ease.out3(seg(t, 0.4, 1.6))
    text(s, K.countUp(s.str('text', '10000'), nu), 34, -6, { size: 30, font: F.cond, weight: 800, fill: nu >= 1 ? col : '#FFFFFF', maxW: 100 })
    text(s, s.str('text2', '粉丝'), 34, 20, { size: 11, font: F.hei, weight: 800, fill: rgba('#FFFFFF', 0.6), sp: 4 })
    const hop = s.still ? 0 : Math.abs(Math.sin(t * 5)) * -6
    c.save()
    c.translate(92, -4 + hop)
    K.poly(c, [0, -14, 11, 0, 4, 0, 4, 12, -4, 12, -4, 0, -11, 0])
    fill(c, col)
    c.restore()
    if (nu >= 1) K.glint(s, bar, s.still ? -1 : seg(t, 1.6, 2.1), 120, 14, 0.6)
    c.restore()
  }
})

add({
  id: 'pk-social-poll',
  name: '投票 PK',
  box: [250, 170],
  at: [0.5, 0.5],
  kw: '投票 PK 选择 站队 你选哪个 评论区投票 二选一 互动',
  note: '投票卡标题弹出，两条选项进度条从左往右涨，比例你追我赶交替领先，最后定格在 62% 对 38%，领先那条亮起小皇冠',
  params: [pText('text', '标题', '你站哪边？'), pText('text2', '选项A', 'A 方'), pText('text3', '选项B', 'B 方'), pColor('accent', 'A 方色', PINK)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', PINK)
    const e = s.still ? 1 : ease.back(s.in(0.35), 1.6)
    c.save()
    K.scaleAt(c, 0, 0, Math.max(0.001, e))
    const card = (): void => rrc(c, 0, 0, 226, 148, 18)
    cut(s, card, { w: 4.5 })
    card()
    fill(c, '#FFFFFF')
    text(s, s.str('text', '你站哪边？'), 0, -48, { size: 18, font: F.hei, weight: 900, fill: INK, maxW: 190 })
    const u = s.still ? 1 : seg(t, 0.3, 1.8)
    const wob = s.still ? 0 : Math.sin(u * PI * 3) * 0.14 * (1 - u)
    const a = 0.62 * ease.out3(u) + wob
    const b = 0.38 * ease.out3(u) - wob
    const rows: Array<[string, number, string]> = [[s.str('text2', 'A 方'), a, col], [s.str('text3', 'B 方'), b, BLUE]]
    rows.forEach(([name, v, cc], i) => {
      const y = -10 + i * 44
      rrc(c, 0, y, 196, 34, 12)
      fill(c, '#EEF1F6')
      c.save()
      rrc(c, 0, y, 196, 34, 12)
      c.clip()
      rr(c, -98, y - 17, 196 * c01(v), 34, 0)
      fill(c, lg(c, -98, 0, 98, 0, shade(cc, 0.3), cc))
      c.restore()
      text(s, name, -84, y + 0.5, { size: 15, font: F.hei, weight: 900, fill: '#FFFFFF', st: [[shade(cc, -0.4), 3]], align: 'left', maxW: 80 })
      text(s, `${Math.round(c01(v) * 100)}%`, 84, y + 0.5, { size: 15, font: F.cond, weight: 800, fill: INK, align: 'right' })
      if (u >= 1 && i === 0) {
        c.save()
        c.translate(-98 + 196 * v - 4, y - 18)
        K.roundPoly(c, [[-9, 4], [-11, -8], [-4, -3], [0, -11], [4, -3], [11, -8], [9, 4]], 1.5)
        fill(c, K.gold(c, -11, 4))
        c.restore()
      }
    })
    c.restore()
  }
})

add({
  id: 'pk-social-mention',
  name: '@ 你',
  box: [220, 140],
  at: [0.3, 0.3],
  kw: '@ 艾特 提到你 @你 召唤 圈出 快来看 叫朋友',
  note: '蓝色「@」符号像陀螺一样旋转弹入，旁边气泡里打出「@你的好朋友」，结尾一个小手指着气泡，@ 符号外圈持续发出信号波',
  params: [pText('text', '文字', '@你的好朋友'), pColor('accent', '主色', BLUE)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', BLUE)
    const e = s.still ? 1 : ease.back(s.in(0.45), 1.8)
    const rot = s.still ? 0 : (1 - ease.out3(s.in(0.6))) * -TAU
    c.save()
    c.translate(-70, 0)
    if (!s.still) {
      const p = (t * 0.8) % 1
      c.save()
      c.globalAlpha *= 1 - p
      K.circ(c, 0, 0, 36 + p * 22)
      stroke(c, col, 3)
      c.restore()
    }
    c.scale(e, e)
    c.rotate(rot)
    disc(s, 0, 0, 36, col)
    text(s, '@', 0, 1, { size: 44, font: F.black, weight: 900, fill: '#FFFFFF' })
    c.restore()
    const str = s.str('text', '@你的好朋友')
    const list = [...str]
    const n = s.still ? list.length : Math.floor(seg(t, 0.5, 0.5 + list.length * 0.08) * list.length)
    const w = Math.min(150, K.measure(s, str, 16, F.hei, 900) + 26)
    c.save()
    const bx = -24
    const b = (): void => K.bubble(c, bx, -20, w, 40, 14, bx - 8, 6, 10)
    cut(s, b, { w: 3.5 })
    b()
    fill(c, '#FFFFFF')
    text(s, list.slice(0, n).join(''), bx + 13, 0.5, { size: 16, font: F.hei, weight: 900, fill: col, align: 'left', maxW: w - 20 })
    c.restore()
  }
})

/** 圆形 UI 徽章（mention 用） */
function disc(s: S, x: number, y: number, r: number, col: string): void {
  const c = s.c
  const p = (): void => K.circ(c, x, y, r)
  cut(s, p, { w: 4 })
  p()
  fill(c, K.rg(c, x - r * 0.3, y - r * 0.35, r * 0.1, r * 1.1, shade(col, 0.45), col, shade(col, -0.25)))
  K.gloss(s, p, y - r, y - r * 0.15, 0.35)
}

add({
  id: 'pk-social-dm-typing',
  name: '私信我',
  box: [230, 150],
  at: [0.76, 0.76],
  kw: '私信 私聊 DM 联系我 发消息 聊天 对方正在输入 找我',
  note: '聊天气泡弹出，里面三个点「对方正在输入」一上一下地跳，跳几轮后变成消息「私信我领取资料」，气泡下方显示已送达小勾',
  params: [pText('text', '消息', '私信我领取资料'), pColor('accent', '气泡色', GREEN)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', GREEN)
    const e = s.still ? 1 : ease.back(s.in(0.35), 1.8)
    const typed = s.still || t > 1.5
    const str = s.str('text', '私信我领取资料')
    const w = typed ? Math.min(200, K.measure(s, str, 17, F.hei, 900) + 34) : 80
    c.save()
    K.scaleAt(c, 90, 30, Math.max(0.001, e))
    const b = (): void => K.bubble(c, 90 - w, -24, w, 48, 18, 98, 34, 12)
    cut(s, b, { w: 4 })
    b()
    fill(c, lg(c, 0, -24, 0, 24, shade(col, 0.3), col))
    K.gloss(s, b, -24, 0, 0.3)
    if (!typed) {
      for (let i = 0; i < 3; i += 1) {
        const hop = Math.max(0, Math.sin(t * 9 - i * 0.9)) * -6
        K.circ(c, 90 - w / 2 + (i - 1) * 16, hop, 5)
        fill(c, '#FFFFFF')
      }
    } else {
      const k = s.still ? 1 : ease.out3(seg(t, 1.5, 1.7))
      c.save()
      c.globalAlpha *= k
      text(s, str, 90 - w / 2, 1, { size: 17, font: F.hei, weight: 900, fill: '#FFFFFF', maxW: w - 24 })
      c.restore()
      text(s, '已送达 ✓', 90 - 30, 38, { size: 10, font: F.hei, weight: 700, fill: rgba('#FFFFFF', 0.8), st: [[INK, 3]] })
    }
    c.restore()
  }
})

add({
  id: 'pk-social-share-sheet',
  name: '分享到',
  box: [260, 150],
  at: [0.5, 0.84],
  kw: '分享到 分享面板 转发 发给朋友 朋友圈 分享渠道 外链',
  note: '底部分享面板向上滑出，五个彩色圆形渠道图标依次弹跳出现，最后高亮中间一个并被小手点中，标题「分享到」',
  params: [pText('text', '标题', '分享到'), pColor('accent', '高亮色', GREEN)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', GREEN)
    const e = s.still ? 1 : ease.out3(s.in(0.4))
    c.save()
    c.translate(0, (1 - e) * 120)
    const sheet = (): void => rrc(c, 0, 8, 244, 120, 22)
    cut(s, sheet, { w: 4 })
    sheet()
    fill(c, '#FFFFFF')
    rrc(c, 0, -44, 36, 5, 2.5)
    fill(c, '#D5DAE3')
    text(s, s.str('text', '分享到'), -100, -26, { size: 14, font: F.hei, weight: 900, fill: INK, align: 'left' })
    const icons: Array<[string, Glyph, string]> = [[col, gBubble, '好友'], [PINK, gHeart, '收藏'], [BLUE, gShare, '转发'], [YEL, gStar, '星标'], [PURPLE, gPlus, '更多']]
    icons.forEach(([cc, g, name], i) => {
      const x = -92 + i * 46
      const k = s.still ? 1 : ease.back(seg(t, 0.3 + i * 0.08, 0.55 + i * 0.08), 2.4)
      if (k <= 0) return
      c.save()
      K.scaleAt(c, x, 12, Math.max(0.001, k) * (i === 0 ? press(s, 1.2) : 1))
      K.circ(c, x, 12, 18)
      fill(c, lg(c, x, -6, x, 30, shade(cc, 0.3), cc))
      c.save()
      c.translate(x, 12)
      g(c, 16)
      if (g === gPlus) stroke(c, '#FFFFFF', 3)
      else fill(c, '#FFFFFF')
      c.restore()
      c.restore()
      text(s, name, x, 44, { size: 10, font: F.hei, weight: 700, fill: rgba(INK, 0.7) })
    })
    c.restore()
    tapHand(s, -92, 16, 1.2, 0.75)
  }
})

add({
  id: 'pk-social-hashtag',
  name: '#话题',
  box: [250, 120],
  at: [0.3, 0.16],
  kw: '话题 # 标签 hashtag 参与话题 带话题 热门话题 tag',
  note: '紫色「#」方块翻转弹出，右侧话题名逐字滑入，下方小字「参与人数」数字跳动，整个标签轻轻呼吸',
  params: [pText('text', '话题', '今天吃什么'), pText('text2', '参与', '12.6万人参与'), pColor('accent', '主色', PURPLE)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', PURPLE)
    const fl = s.still ? 1 : ease.out3(seg(t, 0.05, 0.45))
    const br = s.still ? 1 : 1 + Math.sin(t * 2.4) * 0.015
    c.save()
    c.scale(br, br)
    const str = s.str('text', '今天吃什么')
    const w = Math.min(160, K.measure(s, str, 22, F.hei, 900) + 24)
    const pill = (): void => rr(c, -80, -30, w + 76, 60, 30)
    cut(s, pill, { w: 4 })
    pill()
    fill(c, '#FFFFFF')
    c.save()
    c.translate(-50, 0)
    c.scale(Math.max(0.05, Math.abs(Math.cos((1 - fl) * PI))), 1)
    const sq = (): void => K.circ(c, 0, 0, 24)
    sq()
    fill(c, lg(c, -24, -24, 24, 24, shade(col, 0.4), col))
    text(s, '#', 0, 1, { size: 30, font: F.black, weight: 900, fill: '#FFFFFF' })
    c.restore()
    K.chars(s, str, -16 + w / 2, -7, { size: 22, font: F.hei, weight: 900, fill: INK, maxW: 160 }, (i) => {
      const k = s.still ? 1 : seg(t, 0.3 + i * 0.05, 0.5 + i * 0.05)
      if (k <= 0) return null
      return { x: (1 - ease.out3(k)) * 20, a: k }
    })
    const nu = s.still ? 1 : ease.out3(seg(t, 0.6, 1.5))
    text(s, K.countUp(s.str('text2', '12.6万人参与'), nu), -20, 15, { size: 11, font: F.hei, weight: 700, fill: col, align: 'left', maxW: 150 })
    c.restore()
  }
})

add({
  id: 'pk-social-link',
  name: '链接在简介',
  box: [240, 140],
  at: [0.5, 0.84],
  kw: '链接 简介 主页链接 点击链接 link 评论区置顶 购买链接 传送门',
  note: '两节链环从两侧靠拢「咔」地扣上并转一下，链环发出蓝光，右侧胶囊按钮「链接在简介」扫过一道光，按钮右端箭头往右轻推',
  params: [pText('text', '文字', '链接在简介'), pColor('accent', '主色', BLUE)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', BLUE)
    const u = s.still ? 1 : ease.back(seg(t, 0.1, 0.5), 2)
    c.save()
    c.translate(-78, 0)
    c.rotate(-0.7 + (s.still ? 0 : seg(t, 0.5, 0.8) * 0.2))
    for (const d of [-1, 1]) {
      c.save()
      c.translate(d * K.lerp(36, 13, u), 0)
      rrc(c, 0, 0, 40, 22, 11)
      stroke(c, '#FFFFFF', 12)
      rrc(c, 0, 0, 40, 22, 11)
      stroke(c, lg(c, -20, 0, 20, 0, shade(col, 0.4), col), 7)
      c.restore()
    }
    c.restore()
    const be = s.still ? 1 : ease.back(seg(t, 0.4, 0.7), 1.8)
    if (be > 0) {
      c.save()
      K.scaleAt(c, 34, 0, Math.max(0.001, be))
      const p = (): void => rrc(c, 34, 0, 156, 52, 26)
      cut(s, p, { w: 4 })
      p()
      fill(c, lg(c, 0, -26, 0, 26, shade(col, 0.3), col, shade(col, -0.2)))
      K.glint(s, p, s.still ? -1 : seg(s.ph(2.2, 0.3), 0, 0.4), 90, 12, 0.7)
      text(s, s.str('text', '链接在简介'), 22, 1, { size: 18, font: F.hei, weight: 900, fill: '#FFFFFF', maxW: 110 })
      const nudge = s.still ? 0 : Math.max(0, Math.sin(t * 5)) * 4
      K.poly(c, [92 + nudge, -8, 102 + nudge, 0, 92 + nudge, 8])
      fill(c, '#FFFFFF')
      c.restore()
    }
  }
})

add({
  id: 'pk-social-online',
  name: '在线人数',
  box: [220, 90],
  at: [0.82, 0.08],
  kw: '在线人数 观看人数 直播 实时 人气 在线 正在观看 围观',
  note: '红色 LIVE 点脉冲闪烁，旁边眼睛图标眨眼，在线人数小幅随机上下跳动（像真实直播），胶囊轻微呼吸',
  params: [pText('text', '人数', '8,642'), pText('text2', '后缀', '人正在看'), pColor('accent', '直播点色', RED)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', RED)
    const p = (): void => rrc(c, 0, 0, 200, 46, 23)
    cut(s, p, { w: 3.5 })
    p()
    fill(c, rgba(INK, 0.86))
    const pulse = s.still ? 0.5 : (t * 1.4) % 1
    c.save()
    c.globalAlpha *= 1 - pulse
    K.circ(c, -78, 0, 6 + pulse * 8)
    fill(c, rgba(col, 0.5))
    c.restore()
    K.circ(c, -78, 0, 6)
    fill(c, col)
    const blink = s.still ? 1 : Math.abs(Math.cos(t * 1.3)) > 0.06 ? 1 : 0.1
    K.ell(c, -52, 0, 11, 7 * blink)
    fill(c, '#FFFFFF')
    K.circ(c, -52, 0, 3.5 * blink)
    fill(c, INK)
    const base = Number(s.str('text', '8,642').replace(/,/g, '')) || 0
    const n = s.still ? base : base + Math.round(K.noise(Math.floor(t * 3), 9) * 40)
    text(s, n.toLocaleString('en-US'), -32, -1, { size: 18, font: F.cond, weight: 800, fill: '#FFFFFF', align: 'left', maxW: 70 })
    text(s, s.str('text2', '人正在看'), 46, 0.5, { size: 12, font: F.hei, weight: 700, fill: rgba('#FFFFFF', 0.7), align: 'left', maxW: 50 })
  }
})

// ── 静态 ─────────────────────────────────────────────────────────────

add({
  id: 'pk-social-like-icon',
  name: '点赞图标',
  still: true,
  box: [140, 140],
  at: [0.88, 0.6],
  kw: '点赞 图标 大拇指 赞 like 按钮 支持',
  note: '粉红渐变圆角 App 图标，白色实心大拇指，顶部玻璃高光，右上角白边小红点',
  params: [pColor('accent', '主色', PINK)],
  draw: (s) => {
    const col = s.col('accent', PINK)
    appBtn(s, 0, 0, 100, shade(col, 0.35), shade(col, -0.25), gThumb)
    const c = s.c
    K.circ(c, 40, -40, 11)
    fill(c, RED)
    stroke(c, '#FFFFFF', 3)
  }
})

add({
  id: 'pk-social-follow-me',
  name: '关注我',
  still: true,
  box: [220, 100],
  at: [0.5, 0.86],
  kw: '关注我 求关注 关注 follow me 点关注 不迷路',
  note: '粉紫渐变长胶囊，左侧白圆加号，右侧「关注我 不迷路」两行字，胶囊下方一层彩色错位投影',
  params: [pText('text', '大字', '关注我'), pText('text2', '小字', '不迷路'), pColor('accent', '主色', PINK)],
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', PINK)
    rrc(c, 6, 6, 196, 64, 32)
    fill(c, CYAN)
    const p = (): void => rrc(c, 0, 0, 196, 64, 32)
    cut(s, p, { w: 4.5 })
    p()
    fill(c, lg(c, -98, 0, 98, 0, col, PURPLE))
    K.gloss(s, p, -32, 0, 0.3)
    K.circ(c, -66, 0, 22)
    fill(c, '#FFFFFF')
    c.save()
    c.translate(-66, 0)
    gPlus(c, 24)
    stroke(c, col, 5)
    c.restore()
    text(s, s.str('text', '关注我'), 18, -9, { size: 22, font: F.hei, weight: 900, fill: '#FFFFFF', sp: 3, maxW: 120 })
    text(s, s.str('text2', '不迷路'), 18, 15, { size: 12, font: F.hei, weight: 700, fill: rgba('#FFFFFF', 0.85), sp: 4, maxW: 120 })
  }
})

add({
  id: 'pk-social-comment-ask',
  name: '评论区告诉我',
  still: true,
  box: [230, 140],
  at: [0.5, 0.8],
  kw: '评论区 告诉我 留言 评论 你怎么看 说说看 互动提问',
  note: '白色对话气泡带紫色描边，左上紫色评论图标，气泡里粗体「评论区告诉我」，尾巴朝左下，旁边两个小省略点',
  params: [pText('text', '文字', '评论区告诉我'), pColor('accent', '主色', PURPLE)],
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', PURPLE)
    const b = (): void => K.bubble(c, -100, -40, 200, 76, 22, -70, 60, 16)
    cut(s, b, { w: 4.5 })
    b()
    fill(c, '#FFFFFF')
    b()
    stroke(c, col, 3)
    text(s, s.str('text', '评论区告诉我'), 10, -2, { size: 20, font: F.hei, weight: 900, fill: INK, maxW: 150 })
    c.save()
    c.translate(-92, -40)
    appBtn(s, 0, 0, 36, shade(col, 0.3), shade(col, -0.2), gBubble)
    c.restore()
    for (let i = 0; i < 3; i += 1) {
      K.circ(c, 60 + i * 10, 22, 2.6)
      fill(c, rgba(col, 0.6))
    }
  }
})

add({
  id: 'pk-social-sub-tag',
  name: '订阅',
  still: true,
  box: [180, 90],
  at: [0.84, 0.88],
  kw: '订阅 subscribe 订阅频道 关注 YouTube 红色按钮',
  note: '红色圆角订阅按钮，左边白色播放三角小框，右边白字「订阅」，底部深一号的厚度阴影',
  params: [pText('text', '文字', '订阅'), pColor('accent', '按钮色', RED)],
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', RED)
    rrc(c, 0, 6, 160, 56, 14)
    fill(c, shade(col, -0.45))
    const b = (): void => rrc(c, 0, 0, 160, 56, 14)
    cut(s, b, { w: 4.5 })
    b()
    fill(c, lg(c, 0, -28, 0, 28, shade(col, 0.3), col))
    K.gloss(s, b, -28, 0, 0.3)
    rrc(c, -48, 0, 32, 22, 6)
    fill(c, '#FFFFFF')
    K.poly(c, [-53, -6, -53, 6, -42, 0])
    fill(c, col)
    text(s, s.str('text', '订阅'), 20, 1, { size: 22, font: F.hei, weight: 900, fill: '#FFFFFF', sp: 4, maxW: 90 })
  }
})

add({
  id: 'pk-social-share-icon',
  name: '分享',
  still: true,
  box: [140, 150],
  at: [0.88, 0.7],
  kw: '分享 转发 share 图标 分享按钮 扩散',
  note: '蓝青渐变圆角图标，白色弯箭头分享符号，下方白字「分享」',
  params: [pText('text', '文字', '分享'), pColor('accent', '主色', BLUE)],
  draw: (s) => {
    const col = s.col('accent', BLUE)
    appBtn(s, 0, -12, 96, CYAN, col, gShare)
    label(s, s.str('text', '分享'), 0, 56, 18)
  }
})

add({
  id: 'pk-social-sanlian-row',
  name: '三连图标',
  still: true,
  box: [240, 100],
  at: [0.5, 0.88],
  kw: '三连 点赞投币收藏 图标 一键三连 支持 B站',
  note: '深色胶囊里并排三枚图标：粉色点赞、金色投币、蓝色收藏，每枚下方小字，中间细分隔线',
  params: [pColor('accent', '主色', PINK)],
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', PINK)
    const p = (): void => rrc(c, 0, 0, 220, 80, 24)
    cut(s, p, { w: 4 })
    p()
    fill(c, lg(c, 0, -40, 0, 40, '#2A3142', INK))
    const items: Array<[string, string]> = [[col, '点赞'], [YEL, '投币'], [CYAN, '收藏']]
    items.forEach(([cc, name], i) => {
      const x = (i - 1) * 70
      c.save()
      c.translate(x, -8)
      if (i === 0) {
        gThumb(c, 24)
        fill(c, cc)
      } else if (i === 1) {
        K.circ(c, 0, 0, 15)
        fill(c, K.rg(c, -4, -4, 1, 16, '#FFF3B0', cc, '#D08A10'))
        text(s, '币', 0, 1, { size: 13, font: F.hei, weight: 900, fill: '#9A5A00' })
      } else {
        gStar(c, 24)
        fill(c, cc)
      }
      c.restore()
      text(s, name, x, 24, { size: 11, font: F.hei, weight: 800, fill: rgba('#FFFFFF', 0.8) })
      if (i < 2) {
        rr(c, x + 34, -20, 1.4, 40, 0.7)
        fill(c, rgba('#FFFFFF', 0.15))
      }
    })
  }
})

add({
  id: 'pk-social-qr-group',
  name: '扫码进群',
  still: true,
  box: [180, 210],
  at: [0.84, 0.66],
  kw: '扫码 二维码 进群 粉丝群 加群 社群 交流群 扫一扫',
  note: '白色圆角卡上示意二维码（定位角 + 随机码点），中间小圆 Logo，卡顶绿色标题条「扫码进群」，卡底小字',
  params: [pText('text', '标题', '扫码进群'), pText('text2', '小字', '一起交流'), pColor('accent', '主色', GREEN)],
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', GREEN)
    const card = (): void => rrc(c, 0, 0, 150, 190, 16)
    cut(s, card, { w: 4.5 })
    card()
    fill(c, '#FFFFFF')
    c.save()
    card()
    c.clip()
    rr(c, -75, -95, 150, 34, 0)
    fill(c, lg(c, -75, 0, 75, 0, shade(col, 0.2), col))
    c.restore()
    text(s, s.str('text', '扫码进群'), 0, -77, { size: 16, font: F.hei, weight: 900, fill: '#FFFFFF', sp: 3, maxW: 130 })
    const N = 21
    const cell = 5
    const x0 = -(N * cell) / 2
    const y0 = -50
    for (let r = 0; r < N; r += 1) {
      for (let q = 0; q < N; q += 1) {
        const corner = (r < 7 && q < 7) || (r < 7 && q >= N - 7) || (r >= N - 7 && q < 7)
        if (corner) continue
        if (K.rnd(r * 31 + q, 7) > 0.52) {
          c.fillStyle = INK
          c.fillRect(x0 + q * cell, y0 + r * cell, cell, cell)
        }
      }
    }
    for (const [q, r] of [[0, 0], [N - 7, 0], [0, N - 7]] as const) {
      const x = x0 + q * cell
      const y = y0 + r * cell
      rr(c, x, y, cell * 7, cell * 7, 4)
      fill(c, INK)
      rr(c, x + cell, y + cell, cell * 5, cell * 5, 3)
      fill(c, '#FFFFFF')
      rr(c, x + cell * 2, y + cell * 2, cell * 3, cell * 3, 2)
      fill(c, INK)
    }
    rrc(c, 0, y0 + (N * cell) / 2, 24, 24, 6)
    fill(c, '#FFFFFF')
    rrc(c, 0, y0 + (N * cell) / 2, 18, 18, 5)
    fill(c, col)
    text(s, s.str('text2', '一起交流'), 0, 76, { size: 12, font: F.hei, weight: 800, fill: rgba(INK, 0.6), sp: 3 })
  }
})

add({
  id: 'pk-social-at-you',
  name: '@ 你',
  still: true,
  box: [180, 100],
  at: [0.2, 0.2],
  kw: '@ 艾特 @你 提到 召唤 标记好友',
  note: '蓝色圆角标签，大号白色「@」后接「你」，标签右上角一颗小红点通知',
  params: [pText('text', '文字', '@你'), pColor('accent', '主色', BLUE)],
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', BLUE)
    const p = (): void => rrc(c, 0, 0, 150, 66, 20)
    cut(s, p, { w: 4.5 })
    p()
    fill(c, lg(c, -75, -33, 75, 33, shade(col, 0.4), col, PURPLE))
    K.gloss(s, p, -33, 0, 0.3)
    text(s, s.str('text', '@你'), 0, 1, { size: 34, font: F.black, weight: 900, fill: '#FFFFFF', st: [[shade(col, -0.4), 3]], maxW: 120 })
    K.circ(c, 68, -28, 9)
    fill(c, RED)
    stroke(c, '#FFFFFF', 2.5)
  }
})

add({
  id: 'pk-social-dm',
  name: '私信',
  still: true,
  box: [160, 140],
  at: [0.86, 0.8],
  kw: '私信 DM 信封 消息 联系 私聊 邮件 找我',
  note: '紫粉渐变圆角图标里一只白色信封（翻盖压出 V 形折线），右上红色数字角标「1」，下方白字「私信」',
  params: [pText('text', '文字', '私信'), pColor('accent', '主色', PURPLE)],
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', PURPLE)
    appBtn(s, 0, -10, 92, shade(col, 0.3), PINK, (cc, k) => {
      K.rrc(cc, 0, 0, k * 1.3, k * 0.9, k * 0.12)
    })
    c.beginPath()
    c.moveTo(-27, -27)
    c.lineTo(0, -6)
    c.lineTo(27, -27)
    stroke(c, col, 3.4)
    K.circ(c, 38, -48, 12)
    fill(c, RED)
    stroke(c, '#FFFFFF', 2.5)
    text(s, '1', 38, -47, { size: 13, font: F.black, weight: 900, fill: '#FFFFFF' })
    label(s, s.str('text', '私信'), 0, 54, 18)
  }
})

add({
  id: 'pk-social-thanks',
  name: '感谢关注',
  still: true,
  box: [230, 120],
  at: [0.5, 0.5],
  kw: '感谢关注 谢谢 感谢支持 thanks 比心 感恩 粉丝',
  note: '奶白圆角卡片，左侧粉红爱心，右侧粗体「感谢关注」和小字「THANK YOU」，卡片两角各点缀一颗小星',
  params: [pText('text', '文字', '感谢关注'), pText('text2', '英文', 'THANK YOU'), pColor('accent', '爱心色', PINK)],
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', PINK)
    const p = (): void => rrc(c, 0, 0, 210, 84, 22)
    cut(s, p, { w: 4.5 })
    p()
    fill(c, lg(c, 0, -42, 0, 42, '#FFFFFF', '#FFF0F5'))
    const hp = (): void => K.heart(c, -66, 0, 28)
    cut(s, hp, { w: 3, blur: 5, oy: 2 })
    hp()
    fill(c, K.rg(c, -74, -8, 2, 30, shade(col, 0.5), col, shade(col, -0.25)))
    K.ell(c, -76, -8, 6, 4, -0.6)
    fill(c, rgba('#FFFFFF', 0.7))
    text(s, s.str('text', '感谢关注'), 22, -8, { size: 24, font: F.hei, weight: 900, fill: INK, sp: 2, maxW: 130 })
    text(s, s.str('text2', 'THANK YOU'), 22, 18, { size: 11, font: F.black, weight: 900, fill: col, sp: 4, maxW: 130 })
    K.star(c, 94, -32, 6, 2.6)
    fill(c, YEL)
    K.star(c, -96, 32, 5, 2.2)
    fill(c, CYAN)
  }
})
