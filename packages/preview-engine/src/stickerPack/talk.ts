/**
 * 口播：讲解类视频的强调 / 互动 / 节奏贴纸（划重点、敲黑板、关注、三连、倒计时、金句…）。
 * 坐标与时间约定见 kit.ts（100 单位 = 画面短边 30%，s.t = 片段内秒数）。
 */

import type { StickerAssetDef } from '../stickers'
import {
  PI,
  TAU,
  arcText,
  bez,
  block,
  bubble,
  burst,
  c01,
  chars,
  checkPts,
  chrome,
  circ,
  cloud,
  countUp,
  cut,
  gear,
  heart,
  shine,
  stripes,
  drop,
  ease,
  fill,
  glint,
  gloss,
  glow,
  gold,
  halftone,
  hand,
  lerp,
  lg,
  noShadow,
  noise,
  pColor,
  pText,
  pack,
  poly,
  popScale,
  rad,
  rays,
  rg,
  rgba,
  rim,
  ring,
  rnd,
  roundPoly,
  rr,
  rrc,
  scaleAt,
  scallop,
  seg,
  shade,
  shadow,
  softStar,
  spark,
  sparks,
  star,
  stroke,
  text,
  trim,
  twinkle,
  wobble,
  type PackSpec,
  type Pt,
  type S
} from './kit'

export const TALK_STICKERS: StickerAssetDef[] = []
const add = (spec: Omit<PackSpec, 'cat'>): void => {
  TALK_STICKERS.push(pack({ ...spec, cat: 'talk' }))
}

/** 荧光笔（笔尖在原点，笔身沿 +x），ang 旋转 */
function marker(s: S, x: number, y: number, ang: number, color: string): void {
  const c = s.c
  c.save()
  c.translate(x, y)
  c.rotate(ang)
  drop(s, 0.38, 9, 5)
  rr(c, 15, -12.5, 76, 25, 7)
  fill(c, lg(c, 0, -12.5, 0, 12.5, shade(color, 0.6), color, [0.75, shade(color, -0.12)], shade(color, -0.32)))
  noShadow(c)
  rr(c, 15, -12.5, 76, 25, 7)
  stroke(c, 'rgba(0,0,0,0.28)', 1.2)
  rr(c, 22, -7.5, 60, 3.2, 1.6)
  fill(c, 'rgba(255,255,255,0.55)')
  // 笔夹
  rr(c, 46, -16, 34, 5, 2.5)
  fill(c, lg(c, 0, -16, 0, -11, '#4A4F58', '#22252B'))
  // 笔尾
  rr(c, 88, -11, 12, 22, 4)
  fill(c, lg(c, 0, -11, 0, 11, '#4A4F58', '#1B1D22'))
  // 卡箍 + 斜切笔尖
  rr(c, 8, -9, 9, 18, 2)
  fill(c, lg(c, 0, -9, 0, 9, '#5A606A', '#24272D'))
  poly(c, [0, -4.5, 9, -7.5, 9, 7.5, 0, 2.5])
  fill(c, shade(color, -0.18))
  c.restore()
}

add({
  id: 'pk-talk-keypoint',
  name: '划重点',
  box: [300, 120],
  at: [0.5, 0.17],
  kw: '重点 荧光笔 标记 highlight 记住',
  note: '荧光笔从左往右划过去，字跟着笔尖一个个亮出来；划完笔抬起停在末端轻轻晃，荧光带上隔一会儿过一道光',
  params: [pText('text', '文字', '划重点'), pColor('hl', '荧光色', '#FFE14D')],
  draw: (s) => {
    const c = s.c
    const hl = s.col('hl', '#FFE14D')
    const L = -128
    const R = 86
    const sweep = ease.io2(s.in(0.62, 0.16))
    const tip = lerp(L, R, sweep)
    const band = (): void => {
      c.beginPath()
      const n = 16
      for (let i = 0; i <= n; i += 1) {
        const x = lerp(L, tip, i / n)
        const y = -25 + noise(i * 0.9, 3) * 2.4 - (x - L) * 0.03
        if (i === 0) c.moveTo(x, y)
        else c.lineTo(x, y)
      }
      for (let i = n; i >= 0; i -= 1) {
        const x = lerp(L, tip, i / n)
        c.lineTo(x, 23 + noise(i * 0.9, 7) * 2.4 - (x - L) * 0.03)
      }
      c.closePath()
    }
    if (tip > L + 2) {
      drop(s, 0.25, 10, 4)
      band()
      fill(c, rgba(hl, 0.95))
      noShadow(c)
      c.save()
      band()
      c.clip()
      c.strokeStyle = rgba(shade(hl, -0.3), 0.22)
      c.lineWidth = 1.5
      for (let i = 0; i < 6; i += 1) {
        const y = -18 + i * 7.5
        c.beginPath()
        c.moveTo(L, y + 3.4)
        c.lineTo(tip, y - (tip - L) * 0.03)
        c.stroke()
      }
      c.restore()
      if (sweep >= 1) glint(s, band, seg(s.ph(2.6, 0.3), 0, 0.42), 130, 18, 0.65)
    }
    chars(s, s.str('text', '划重点'), -21, -3, { size: 48, weight: 900, fill: '#15161A', st: [['#FFFFFF', 7]], maxW: 196 }, (_i, _n, cx) => {
      const u = seg(tip, cx - 28, cx + 6)
      if (u <= 0) return null
      return { sc: popScale(u, 0.35, 2.6), a: c01(u * 2), y: (1 - u) * 6 }
    })
    const lift = s.still ? 1 : ease.out3(seg(s.t, 0.8, 1.15))
    marker(s, tip + 3, 16 - lift * 12 + s.osc(1.8) * 1.8 * lift, rad(-54) + lift * rad(10), hl)
  }
})

add({
  id: 'pk-talk-chalkboard',
  name: '敲黑板',
  box: [230, 165],
  at: [0.5, 0.2],
  kw: '黑板 教鞭 重点 粉笔 老师',
  note: '小黑板从上面掉下来回弹，教鞭一下一下敲在板书上，敲中时黑板一震、粉笔灰溅开',
  params: [pText('text', '板书', '敲黑板！')],
  draw: (s) => {
    const c = s.c
    const enter = s.in(0.55)
    const by = lerp(-80, 0, ease.bounce(enter))
    const T0 = 0.6
    const P = 0.9
    const tt = s.t - T0
    const u = tt < 0 ? 0 : (tt / P) % 1
    let lift = 0
    if (tt < 0) lift = 0.9
    else if (u < 0.55) lift = ease.out2(u / 0.55)
    else if (u < 0.7) lift = 1 - ease.in3((u - 0.55) / 0.15)
    else lift = Math.sin(((u - 0.7) / 0.3) * PI) * 0.07
    const imp = tt >= 0 && u >= 0.7 ? 1 - seg(u, 0.7, 0.92) : 0
    const shake = imp * Math.sin(u * 90) * 1.8
    c.save()
    c.globalAlpha *= c01(enter * 4)
    c.translate(shake, by - 6)
    const frame = (): void => rr(c, -94, -64, 188, 118, 12)
    cut(s, frame, { w: 4.5 })
    frame()
    fill(c, lg(c, 0, -64, 0, 54, '#C68A4E', '#9A6331', '#7A4A22'))
    rim(s, frame, 'rgba(255,230,190,0.35)', 1.6, 2)
    const slate = (): void => rr(c, -84, -54, 168, 96, 6)
    slate()
    fill(c, lg(c, -84, -54, 84, 42, '#356B52', '#244C3A', '#1B3A2C'))
    c.save()
    slate()
    c.clip()
    for (let i = 0; i < 6; i += 1) {
      c.fillStyle = 'rgba(255,255,255,0.045)'
      c.beginPath()
      c.ellipse(-70 + rnd(i, 4) * 140, -40 + rnd(i, 5) * 80, 18 + rnd(i, 6) * 26, 7 + rnd(i, 7) * 8, rnd(i, 8) * 2, 0, TAU)
      c.fill()
    }
    const str = s.str('text', '敲黑板！')
    text(s, str, 0.8, -6.4, { size: 36, font: '"LXGW WenKai","KaiTi","STKaiti",serif', weight: 700, fill: 'rgba(255,255,255,0.32)', maxW: 150 })
    text(s, str, 0, -7, { size: 36, font: '"LXGW WenKai","KaiTi","STKaiti",serif', weight: 700, fill: 'rgba(250,252,248,0.94)', maxW: 150 })
    c.fillStyle = 'rgba(36,76,58,0.55)'
    for (let i = 0; i < 90; i += 1) {
      c.fillRect(-72 + rnd(i, 11) * 144, -26 + rnd(i, 12) * 40, 1.2, 1.2)
    }
    const under = wobble(bez([-56, 20], [-20, 26], [20, 14], [58, 21], 18), 1.1, 9)
    trim(c, under, ease.out2(seg(s.t, 0.45, 0.85)))
    stroke(c, 'rgba(255,214,90,0.9)', 3.2)
    c.restore()
    // 粉笔槽 + 一截粉笔
    rr(c, -70, 41, 140, 8, 3)
    fill(c, lg(c, 0, 41, 0, 49, '#8C5A2C', '#5E3A18'))
    rr(c, 30, 36.5, 22, 6, 3)
    fill(c, '#F4F1EA')
    c.restore()
    // 教鞭：支点在右下，敲在板书右侧
    const pv: Pt = [114, 74]
    const a0 = Math.atan2(-10 - pv[1], 50 - pv[0])
    const slide = 1 - ease.out3(seg(s.t, 0.35, 0.62))
    c.save()
    c.globalAlpha *= c01(seg(s.t, 0.35, 0.5) * 3)
    c.translate(pv[0] + slide * 50, pv[1] + slide * 40)
    c.rotate(a0 + lift * 0.42)
    drop(s, 0.35, 8, 5)
    c.beginPath()
    c.moveTo(-6, -4.6)
    c.lineTo(90, -1.8)
    c.lineTo(90, 1.8)
    c.lineTo(-6, 4.6)
    c.closePath()
    fill(c, lg(c, 0, -4.6, 0, 4.6, '#E7B77C', '#B9803F', '#87552A'))
    noShadow(c)
    rr(c, 88, -2.6, 13, 5.2, 2.6)
    fill(c, lg(c, 0, -2.6, 0, 2.6, '#FF6B5E', '#C9271B'))
    rr(c, -14, -5.8, 30, 11.6, 5)
    fill(c, lg(c, 0, -5.8, 0, 5.8, '#4A2C1A', '#24140B'))
    c.restore()
    if (imp > 0) {
      const hx = 50 + shake
      const hy = -16
      c.save()
      c.globalAlpha *= imp
      c.strokeStyle = '#FFFFFF'
      c.lineWidth = 3
      c.lineCap = 'round'
      for (const a of [-2.5, -1.9, -1.3]) {
        c.beginPath()
        c.moveTo(hx + Math.cos(a) * 12, hy + Math.sin(a) * 12)
        c.lineTo(hx + Math.cos(a) * (20 + (1 - imp) * 6), hy + Math.sin(a) * (20 + (1 - imp) * 6))
        c.stroke()
      }
      c.restore()
      sparks(s, { n: 9, x: hx, y: hy + 4, t0: s.t - (u - 0.7) * P, dur: 0.28, r1: 22, size: 1.8, colors: ['#FFFFFF', '#E9F5EE'] })
    }
  }
})

add({
  id: 'pk-talk-warning',
  name: '注意',
  box: [210, 170],
  at: [0.5, 0.22],
  kw: '警告 注意 提醒 感叹号 警示',
  note: '警示牌弹出来，之后每秒向两侧发一圈红色警报波，感叹号跟着一抖',
  params: [pText('text', '文字', '注意'), pColor('accent', '警示色', '#FFC21A')],
  draw: (s) => {
    const c = s.c
    const accent = s.col('accent', '#FFC21A')
    const e = s.in(0.42)
    const sc = popScale(e, 0.2, 2.2)
    const tri: Pt[] = [
      [0, -64],
      [-66, 46],
      [66, 46]
    ]
    const shape = (): void => roundPoly(c, tri, 16)
    const P = 1
    const ph = s.t < 0.5 ? 0 : ((s.t - 0.5) / P) % 1
    // 警报波（左右各两道）
    if (s.t >= 0.5) {
      for (let k = 0; k < 2; k += 1) {
        const u = seg(ph, k * 0.14, 0.55 + k * 0.14)
        if (u <= 0 || u >= 1) continue
        const r0 = 80 + k * 14 + ease.out2(u) * 10
        c.save()
        c.globalAlpha *= 1 - u
        c.strokeStyle = '#FF3B30'
        c.lineWidth = 6
        c.lineCap = 'round'
        for (const base of [0, PI]) {
          c.beginPath()
          c.arc(0, -4, r0, base - 0.42, base + 0.42)
          c.stroke()
        }
        c.restore()
      }
    }
    c.save()
    scaleAt(c, 0, 0, sc)
    c.rotate(rad(-14) * (1 - ease.out3(e)))
    cut(s, shape, { w: 5.5 })
    shape()
    fill(c, lg(c, 0, -64, 0, 46, shade(accent, 0.35), accent, shade(accent, -0.18)))
    gloss(s, shape, -64, -10, 0.42)
    roundPoly(
      c,
      tri.map(([x, y]) => [x * 0.78, (y - 9) * 0.78 + 9] as Pt),
      10
    )
    stroke(c, '#17181C', 6.5)
    const kick = s.t >= 0.5 ? (1 - seg(ph, 0, 0.35)) * Math.sin(ph * 60) * 0.22 : 0
    c.save()
    c.translate(0, 34)
    c.rotate(kick)
    c.translate(0, -34)
    rrc(c, 0, -7, 13, 38, 6.5)
    fill(c, '#17181C')
    circ(c, 0, 24, 7.5)
    fill(c, '#17181C')
    c.restore()
    c.restore()
    // 底部标签
    const le = ease.back(seg(s.t, 0.3, 0.62))
    if (le > 0) {
      c.save()
      c.globalAlpha *= c01(le * 2)
      scaleAt(c, 0, 76, Math.max(0, le))
      drop(s, 0.35, 8, 3)
      rrc(c, 0, 78, 120, 38, 19)
      fill(c, lg(c, 0, 59, 0, 97, '#2A2C32', '#141519'))
      noShadow(c)
      text(s, s.str('text', '注意'), 0, 78.5, { size: 23, weight: 900, fill: accent, sp: 5, maxW: 100 })
      c.restore()
    }
  }
})

add({
  id: 'pk-talk-onair',
  name: '开讲啦',
  box: [250, 140],
  at: [0.5, 0.2],
  kw: '麦克风 开讲 直播 话筒 ON AIR 声音',
  note: '复古话筒发出一圈圈声波，「开讲啦」逐字弹出后跟着节奏起伏，ON AIR 灯一闪一闪',
  params: [pText('text', '文字', '开讲啦'), pColor('accent', '强调色', '#FF5A5F')],
  draw: (s) => {
    const c = s.c
    const accent = s.col('accent', '#FF5A5F')
    const e = ease.back(s.in(0.45), 1.6)
    const mx = -70
    // 声波
    for (let k = 0; k < 3; k += 1) {
      const u = s.still ? 0.35 + k * 0.2 : (s.t * 1.1 + k / 3) % 1
      const r0 = 34 + u * 34
      c.save()
      c.globalAlpha *= c01(s.in(0.3, 0.3)) * (1 - u) * 0.95
      c.strokeStyle = accent
      c.lineWidth = 4.5
      c.lineCap = 'round'
      c.beginPath()
      c.arc(mx, -20, r0, -0.62, 0.62)
      c.stroke()
      c.restore()
    }
    c.save()
    c.translate(mx, 0)
    scaleAt(c, 0, 40, Math.max(0, e))
    c.rotate(rad(-8))
    // 支架和底座
    drop(s, 0.35, 8, 4)
    c.beginPath()
    c.ellipse(0, 50, 24, 6.5, 0, 0, TAU)
    fill(c, lg(c, 0, 44, 0, 56, '#5A606A', '#1E2126'))
    noShadow(c)
    rr(c, -3, 22, 6, 28, 2)
    fill(c, chrome(c, 0, 0, -3, 3))
    c.beginPath()
    c.moveTo(-27, -12)
    c.quadraticCurveTo(-27, 24, 0, 24)
    c.quadraticCurveTo(27, 24, 27, -12)
    stroke(c, '#2A2E35', 5.5)
    // 话筒头
    const head = (): void => rr(c, -22, -54, 44, 66, 22)
    drop(s, 0.35, 9, 4)
    head()
    fill(c, lg(c, -22, 0, 22, 0, '#59616B', '#EEF1F5', [0.62, '#A3ABB5'], '#4B525B'))
    noShadow(c)
    c.save()
    head()
    c.clip()
    c.strokeStyle = 'rgba(25,28,34,0.55)'
    c.lineWidth = 1.7
    for (let y = -46; y <= 6; y += 4.6) {
      c.beginPath()
      c.moveTo(-22, y)
      c.lineTo(22, y)
      c.stroke()
    }
    c.restore()
    rr(c, -24, -14, 48, 9, 3.5)
    fill(c, gold(c, -14, -5))
    const blink = s.still ? 1 : 0.55 + 0.45 * Math.max(0, Math.sin(s.t * TAU * 1.2))
    circ(c, 0, -9.5, 2.6)
    glow(s, rgba(accent, 0.9 * blink), 6)
    fill(c, rgba(accent, 0.4 + 0.6 * blink))
    noShadow(c)
    c.restore()
    // ON AIR 牌
    const ox = 46
    const oe = seg(s.t, 0.2, 0.45)
    if (oe > 0) {
      c.save()
      c.globalAlpha *= c01(oe * 2)
      rrc(c, ox, -38, 78, 22, 6)
      fill(c, 'rgba(18,19,24,0.88)')
      rrc(c, ox, -38, 78, 22, 6)
      stroke(c, rgba(accent, 0.9), 2)
      circ(c, ox - 27, -38, 3.6)
      glow(s, rgba(accent, blink), 8)
      fill(c, rgba(accent, 0.35 + 0.65 * blink))
      noShadow(c)
      text(s, 'ON AIR', ox + 6, -37.5, { size: 12, font: '"Bahnschrift","Arial Black",sans-serif', weight: 700, fill: '#FFFFFF', sp: 1.6 })
      c.restore()
    }
    chars(
      s,
      s.str('text', '开讲啦'),
      ox,
      12,
      { size: 42, weight: 900, font: '"ZCOOL KuaiLe","YouYuan","Microsoft YaHei",sans-serif', fill: '#FFFFFF', st: [['#1C1E24', 12], [accent, 6.5]], sh: ['rgba(0,0,0,0.35)', 8, 4], maxW: 150 },
      (i) => {
        const u = seg(s.t, 0.3 + i * 0.09, 0.62 + i * 0.09)
        if (u <= 0) return null
        return { sc: popScale(u, 0.2, 2.6), y: s.osc(0.9, -i * 0.16) * 3.5, r: s.osc(1.8, i * 0.3) * 0.05 }
      }
    )
  }
})

/** 头像剪影 */
function avatar(s: S, x: number, y: number, r: number, a: string, b: string): void {
  const c = s.c
  circ(c, x, y, r)
  fill(c, lg(c, x - r, y - r, x + r, y + r, a, b))
  c.save()
  circ(c, x, y, r)
  c.clip()
  circ(c, x, y - r * 0.18, r * 0.36)
  fill(c, 'rgba(255,255,255,0.92)')
  c.beginPath()
  c.ellipse(x, y + r * 0.78, r * 0.68, r * 0.5, 0, 0, TAU)
  fill(c, 'rgba(255,255,255,0.92)')
  c.restore()
  circ(c, x, y, r)
  stroke(c, '#FFFFFF', 2.6)
}

add({
  id: 'pk-talk-follow',
  name: '点个关注',
  box: [230, 120],
  at: [0.5, 0.74],
  kw: '关注 订阅 点击 按钮 博主 频道',
  note: '频道卡片滑入，小手点一下「＋关注」，按钮变成「已关注 ✓」并荡开一圈波纹',
  params: [pText('text', '频道名', '我的频道'), pText('text2', '副标题', '点个关注不迷路'), pColor('accent', '按钮色', '#FF2C55')],
  draw: (s) => {
    const c = s.c
    const accent = s.col('accent', '#FF2C55')
    const e = ease.out3(s.in(0.4))
    c.save()
    c.globalAlpha *= e
    c.translate((1 - e) * -30, 0)
    const card = (): void => rrc(c, 0, 0, 226, 66, 33)
    drop(s, 0.4, 12, 5)
    card()
    fill(c, lg(c, 0, -33, 0, 33, 'rgba(40,43,52,0.94)', 'rgba(18,20,26,0.94)'))
    noShadow(c)
    card()
    stroke(c, 'rgba(255,255,255,0.16)', 1.4)
    avatar(s, -80, 0, 23, '#FF9A62', '#FF4F81')
    text(s, s.str('text', '我的频道'), -50, -9, { size: 16, weight: 800, align: 'left', fill: '#FFFFFF', maxW: 76 })
    text(s, s.str('text2', '点个关注不迷路'), -50, 11, { size: 11, weight: 500, align: 'left', fill: '#A9AFBB', maxW: 76 })
    c.restore()
    const tapAt = 0.82
    const done = s.still || s.t >= tapAt + 0.04
    const press = s.still ? 0 : Math.sin(seg(s.t, tapAt - 0.06, tapAt + 0.1) * PI)
    const pop = s.still ? 0 : Math.sin(seg(s.t, tapAt + 0.04, tapAt + 0.36) * PI)
    const bx = 70
    c.save()
    c.globalAlpha *= e
    scaleAt(c, bx, 0, 1 - press * 0.08 + pop * 0.08)
    const btn = (): void => rrc(c, bx, 0, 70, 36, 18)
    btn()
    if (done) {
      fill(c, lg(c, 0, -18, 0, 18, '#4A4E58', '#33363E'))
      text(s, '✓ 已关注', bx, 0.5, { size: 13, weight: 800, fill: '#D5D9E0', maxW: 58 })
    } else {
      shadow(s, rgba(accent, 0.6), 10, 2)
      fill(c, lg(c, 0, -18, 0, 18, shade(accent, 0.18), accent, shade(accent, -0.15)))
      noShadow(c)
      gloss(s, btn, -18, 0, 0.35)
      text(s, '＋ 关注', bx, 0.5, { size: 14, weight: 900, fill: '#FFFFFF', maxW: 58 })
    }
    c.restore()
    if (!s.still) {
      ring(s, bx, 0, tapAt, 12, 60, '#FFFFFF', 4, 0.5)
      // 小手：进场 → 点 → 离开
      const inU = ease.out3(seg(s.t, 0.35, 0.72))
      const outU = ease.in2(seg(s.t, 1.15, 1.5))
      if (inU > 0 && outU < 1) {
        const hx = lerp(130, bx + 6, inU) + outU * 50
        const hy = lerp(80, 8, inU) + outU * 50
        c.save()
        c.globalAlpha *= c01(inU * 3) * (1 - outU)
        hand(s, hx, hy, 0.95 * (1 - press * 0.1), rad(-18))
        c.restore()
      }
    }
  }
})

function thumbUp(c: CanvasRenderingContext2D, x: number, y: number, k: number): void {
  c.save()
  c.translate(x, y)
  c.scale(k, k)
  c.beginPath()
  rr(c, -15, -1, 7.5, 16, 2.5)
  c.fill()
  c.beginPath()
  c.moveTo(-5, 15)
  c.lineTo(-5, -1)
  c.lineTo(0, -6)
  c.lineTo(2.6, -14)
  c.quadraticCurveTo(7.5, -16.5, 7.8, -11)
  c.lineTo(6.6, -5)
  c.lineTo(12.5, -5)
  c.quadraticCurveTo(16.5, -4.6, 15.4, -0.5)
  c.lineTo(12.6, 12)
  c.quadraticCurveTo(11.6, 15, 8.5, 15)
  c.closePath()
  c.fill()
  c.restore()
}

add({
  id: 'pk-talk-triple',
  name: '一键三连',
  box: [250, 140],
  at: [0.5, 0.74],
  kw: '点赞 投币 收藏 三连 支持',
  note: '点赞、投币、收藏三个按钮依次点亮（每个都炸一圈光点），亮完标题弹出，之后三个按钮轮流跳一下',
  params: [pText('text', '标题', '一键三连')],
  draw: (s) => {
    const c = s.c
    const colors = ['#FB7299', '#00AEEC', '#FFB400']
    const xs = [-74, 0, 74]
    const y = 14
    const lit = [0.35, 0.67, 0.99]
    xs.forEach((x, i) => {
      const e = ease.back(s.in(0.32, i * 0.08))
      if (e <= 0) return
      const on = s.still || s.t >= lit[i]
      const pop = s.still ? 0 : Math.sin(seg(s.t, lit[i], lit[i] + 0.3) * PI)
      const wave = !s.still && s.t > 1.5 ? Math.max(0, Math.sin(((s.t - 1.5) / 1.6 - i * 0.12) * TAU)) ** 6 : 0
      c.save()
      scaleAt(c, x, y, Math.max(0, e) * (1 + pop * 0.22 + wave * 0.08))
      const disc = (): void => circ(c, x, y, 30)
      drop(s, 0.35, 10, 4)
      disc()
      fill(c, on ? lg(c, 0, y - 30, 0, y + 30, shade(colors[i], 0.25), colors[i], shade(colors[i], -0.2)) : 'rgba(34,37,45,0.92)')
      noShadow(c)
      disc()
      stroke(c, on ? 'rgba(255,255,255,0.9)' : 'rgba(255,255,255,0.22)', 2.4)
      if (on) gloss(s, disc, y - 30, y, 0.35)
      c.fillStyle = on ? '#FFFFFF' : '#7D838F'
      if (i === 0) thumbUp(c, x + 1, y, 1.15)
      else if (i === 1) {
        circ(c, x, y, 16)
        stroke(c, c.fillStyle as string, 3.2)
        text(s, '币', x, y + 0.5, { size: 17, weight: 900, fill: on ? '#FFFFFF' : '#7D838F' })
      } else {
        softStar(c, x, y + 1, 18, 8.5, 5)
        c.fill()
      }
      c.restore()
      if (!s.still) {
        ring(s, x, y, lit[i], 30, 54, colors[i], 4, 0.45)
        sparks(s, { n: 10, x, y, t0: lit[i], dur: 0.55, r0: 26, r1: 50, size: 2.6, colors: [colors[i], '#FFFFFF'], seed: i + 3 })
      }
    })
    const te = s.still ? 1 : seg(s.t, 1.2, 1.5)
    if (te > 0) {
      // 逐字排版时每个字都平移到自己的中心再画，渐变要按字的局部坐标给
      chars(s, s.str('text', '一键三连'), 0, -40, { size: 30, weight: 900, fill: lg(c, 0, -15, 0, 15, '#FFFFFF', '#FFE08A'), st: [['#1B1D23', 8]], sh: ['rgba(0,0,0,0.35)', 8, 3], sp: 2, maxW: 200 }, (i, n) => {
        const u = s.still ? 1 : seg(s.t, 1.2 + i * 0.05, 1.42 + i * 0.05)
        if (u <= 0) return null
        return { sc: popScale(u, 0.3, 2.4), y: (1 - u) * 10 + (s.t > 1.8 ? s.osc(1.6, -i / n) * 1.5 : 0) }
      })
    }
  }
})

add({
  id: 'pk-talk-question',
  name: '大问号',
  box: [170, 180],
  at: [0.72, 0.3],
  kw: '问号 疑问 为什么 不懂 问题',
  note: '立体问号从上面掉下来，落地压扁再弹起，之后一跳一跳地歪头；两个小问号绕着它转',
  params: [pColor('accent', '颜色', '#FF7A30')],
  draw: (s) => {
    const c = s.c
    const accent = s.col('accent', '#FF7A30')
    const e = s.in(0.7)
    let y = lerp(-110, 0, ease.bounce(e))
    let sx = 1
    let sy = 1
    let hop = 0
    if (!s.still && e >= 1) {
      const ph = ((s.t - 0.7) / 1.4) % 1
      hop = ph < 0.42 ? Math.sin((ph / 0.42) * PI) : 0
      y = -hop * 18
      const land = ph >= 0.42 ? 1 - seg(ph, 0.42, 0.62) : 0
      sx = 1 + land * 0.1 - hop * 0.04
      sy = 1 - land * 0.12 + hop * 0.06
    } else if (!s.still) {
      const land = e > 0.36 ? 1 - seg(e, 0.36, 0.6) : 0
      sx = 1 + land * 0.14
      sy = 1 - land * 0.16
    }
    const orbit = (front: boolean): void => {
      for (let k = 0; k < 2; k += 1) {
        const a = (s.still ? 0.6 : s.t * 2.1) + k * PI
        const z = Math.sin(a)
        if (front !== z >= 0) continue
        const ox = Math.cos(a) * 72
        const oy = -18 + z * 16
        const sc = 0.8 + z * 0.2
        c.save()
        c.globalAlpha *= c01(seg(s.t, 0.5, 0.8) * 2) * (front ? 1 : 0.7)
        c.translate(ox, oy)
        c.scale(sc, sc)
        c.rotate(Math.cos(a) * 0.3)
        text(s, '?', 0, 0, { size: 34, font: '"Arial Black","Segoe UI Black",sans-serif', weight: 900, fill: k ? '#5AC8FA' : '#FFFFFF', st: [['#1B1D23', 6]] })
        c.restore()
      }
    }
    // 地面影子
    c.save()
    c.globalAlpha *= c01(e * 3) * (0.3 - hop * 0.12)
    c.beginPath()
    c.ellipse(0, 76, 40 * (1 - hop * 0.25), 7, 0, 0, TAU)
    fill(c, '#000000')
    c.restore()
    orbit(false)
    c.save()
    c.translate(0, y + 66)
    c.rotate(s.osc(2.4) * rad(6))
    c.scale(sx, sy)
    c.translate(0, -66)
    block(
      s,
      '?',
      0,
      -2,
      { size: 140, font: '"Arial Black","Segoe UI Black",sans-serif', weight: 900, fill: lg(c, 0, -70, 0, 66, shade(accent, 0.45), accent, shade(accent, -0.3)), st: [['#FFFFFF', 11]], sh: ['rgba(0,0,0,0.35)', 12, 6] },
      7,
      shade(accent, -0.55),
      0.7,
      1
    )
    c.restore()
    orbit(true)
  }
})

add({
  id: 'pk-talk-idea',
  name: '灵感灯泡',
  box: [170, 200],
  at: [0.74, 0.24],
  kw: '灵感 想法 灯泡 点子 主意 idea',
  note: '灯泡先闪两下（像接触不良），然后「啪」地亮起，背后光芒缓缓转；下方弹出「有个想法」',
  params: [pText('text', '标签', '有个想法'), pColor('accent', '灯光色', '#FFD23A')],
  draw: (s) => {
    const c = s.c
    const accent = s.col('accent', '#FFD23A')
    const t = s.t
    let L = 1
    if (!s.still) {
      if (t < 0.3) L = 0
      else if (t < 0.36) L = 1
      else if (t < 0.45) L = 0.12
      else if (t < 0.51) L = 0.9
      else if (t < 0.64) L = 0.08
      else L = ease.out2(seg(t, 0.64, 0.8)) * (0.94 + 0.06 * Math.sin(t * 9))
    }
    const e = ease.back(s.in(0.3))
    const cy = -30
    c.save()
    scaleAt(c, 0, 0, Math.max(0, e))
    if (L > 0.02) {
      c.save()
      c.globalAlpha *= L
      circ(c, 0, cy, 100)
      fill(c, rg(c, 0, cy, 30, 100, rgba(accent, 0.5), rgba(accent, 0.12), rgba(accent, 0)))
      c.fillStyle = rgba(accent, 0.9)
      rays(c, 0, cy, 56, 84, 12, (s.still ? 0 : t * 0.35) + 0.13, 0.42, 3)
      c.fill()
      c.restore()
    }
    const glass = (): void => {
      c.beginPath()
      c.moveTo(-18, 20)
      c.bezierCurveTo(-20, 6, -45, -4, -45, cy)
      c.arc(0, cy, 45, PI, 0)
      c.bezierCurveTo(45, -4, 20, 6, 18, 20)
      c.closePath()
    }
    cut(s, glass, { w: 4.5 })
    glass()
    fill(c, lg(c, 0, cy - 45, 0, 20, '#E6EBF2', '#B9C2CE'))
    if (L > 0.02) {
      c.save()
      c.globalAlpha *= L
      glow(s, rgba(accent, 0.95), 26)
      glass()
      fill(c, rg(c, -10, cy - 12, 4, 62, '#FFFFFF', shade(accent, 0.55), accent))
      noShadow(c)
      c.restore()
    }
    // 灯丝
    c.save()
    c.beginPath()
    c.moveTo(-9, 18)
    c.lineTo(-9, -6)
    const zig = [-9, -4.5, 0, 4.5, 9]
    zig.forEach((x, i) => c.lineTo(x, -14 + (i % 2 ? -5 : 0)))
    c.lineTo(9, -6)
    c.lineTo(9, 18)
    if (L > 0.3) glow(s, '#FFFFFF', 8)
    stroke(c, L > 0.3 ? '#FFFFFF' : '#7B808A', 2.4)
    c.restore()
    // 玻璃高光
    c.beginPath()
    c.arc(0, cy, 33, PI * 1.08, PI * 1.42)
    stroke(c, 'rgba(255,255,255,0.85)', 5)
    // 螺口
    for (let i = 0; i < 3; i += 1) {
      rr(c, -18 + i * 1.5, 20 + i * 7.2, 36 - i * 3, 7.6, 3.5)
      fill(c, chrome(c, 20 + i * 7.2, 27.6 + i * 7.2))
    }
    poly(c, [-7, 41.5, 7, 41.5, 3, 48, -3, 48])
    fill(c, '#2A2D33')
    c.restore()
    if (L > 0.5) {
      twinkle(s, 58, -78, 7, '#FFFFFF', 1.2, 0.1)
      twinkle(s, -60, -60, 5.5, accent, 1.5, 0.5)
      twinkle(s, 64, -24, 4.5, '#FFFFFF', 1.1, 0.8)
    }
    const le = s.still ? 1 : ease.back(seg(t, 0.78, 1.08))
    if (le > 0) {
      c.save()
      scaleAt(c, 0, 76, le)
      drop(s, 0.38, 10, 4)
      rrc(c, 0, 78, 140, 40, 20)
      fill(c, lg(c, 0, 58, 0, 98, '#30343E', '#17191F'))
      noShadow(c)
      rrc(c, 0, 78, 140, 40, 20)
      stroke(c, rgba(accent, 0.55), 1.4)
      text(s, s.str('text', '有个想法'), 0, 78.5, { size: 20, weight: 900, fill: accent, sp: 1, maxW: 120 })
      c.restore()
    }
  }
})

add({
  id: 'pk-talk-shock',
  name: '震惊',
  box: [210, 170],
  at: [0.5, 0.22],
  kw: '震惊 惊讶 爆炸 吃惊 OMG 漫画',
  note: '漫画爆炸框猛地砸出来、带一阵剧烈抖动，之后随节拍一缩一放，外圈集中线闪烁',
  params: [pText('text', '文字', '震惊！'), pColor('accent', '底色', '#FF3B30')],
  draw: (s) => {
    const c = s.c
    const accent = s.col('accent', '#FF3B30')
    const t = s.t
    const e = s.in(0.3)
    let sc = e < 0.4 ? lerp(0.2, 1.28, ease.out3(e / 0.4)) : lerp(1.28, 1, ease.spring((e - 0.4) / 0.6, 1.6, 4))
    if (s.still) sc = 1
    const amp = s.still ? 0 : 6 * (1 - seg(t, 0.15, 0.9))
    const jx = noise(t * 32, 1) * amp
    const jy = noise(t * 32, 2) * amp
    const beat = s.still || t < 0.9 ? 0 : Math.max(0, Math.sin(((t - 0.9) / 0.6) * TAU)) ** 3
    c.save()
    c.translate(jx, jy)
    scaleAt(c, 0, 0, sc * (1 + beat * 0.04))
    const step = s.still ? 0 : Math.floor(t / 0.12)
    c.save()
    c.globalAlpha *= 0.9
    c.fillStyle = '#FFD23A'
    rays(c, 0, 0, 76, 104, 20, step * 0.07, 0.36, 9 + (step % 3))
    c.fill()
    c.restore()
    const rot = s.osc(3) * 0.03
    const shape = (): void => burst(c, 0, 0, 82, 60, 13, rot, 0.2, 4)
    cut(s, shape, { w: 5.5 })
    shape()
    fill(c, rg(c, -10, -16, 6, 90, shade(accent, 0.25), accent, shade(accent, -0.3)))
    halftone(s, shape, rgba(shade(accent, -0.45), 0.55), 7, 2.2, 0.6, -80, -70, 80, 70)
    burst(c, 0, 0, 64, 47, 13, rot, 0.2, 4)
    stroke(c, 'rgba(255,214,90,0.8)', 2.2)
    block(
      s,
      s.str('text', '震惊！'),
      0,
      2,
      { size: 44, weight: 900, fill: lg(c, 0, -20, 0, 22, '#FFFFFF', '#FFF0B8'), st: [['#2A0606', 9]], maxW: 128 },
      5,
      '#5A0909',
      0.6,
      1
    )
    c.restore()
  }
})

add({
  id: 'pk-talk-flipnum',
  name: '翻牌序号',
  box: [160, 190],
  at: [0.18, 0.28],
  kw: '第一 第二 序号 编号 翻牌 数字 要点',
  note: '翻牌钟那样「啪」地翻出数字，下方滑出要点标签。数字和标签都能改（第二点、第三点…）',
  params: [pText('num', '数字', '1'), pText('text', '标签', '第一点'), pColor('accent', '标签色', '#FF4D4F')],
  draw: (s) => {
    const c = s.c
    const accent = s.col('accent', '#FF4D4F')
    const num = s.str('num', '1')
    const e = ease.out3(s.in(0.3))
    const u = s.still ? 1 : ease.io2(seg(s.t, 0.28, 0.72))
    const hinge = -14
    const fy = s.osc(2.4) * 1.5
    /** 画上半 / 下半张牌；lim 再限定一段可见的高度（被翻页盖住的部分不画，淡入时就不会透出来） */
    const half = (top: boolean, withNum: boolean, darken = 0, lim?: [number, number]): void => {
      c.save()
      c.beginPath()
      if (top) c.rect(-60, -80, 120, 80 + hinge)
      else c.rect(-60, hinge, 120, 80)
      c.clip()
      if (lim) {
        if (lim[1] <= lim[0]) {
          c.restore()
          return
        }
        c.beginPath()
        c.rect(-60, lim[0], 120, lim[1] - lim[0])
        c.clip()
      }
      rrc(c, 0, hinge, 104, 120, 14)
      fill(c, top ? lg(c, 0, hinge - 60, 0, hinge, '#3A3F4D', '#272B35') : lg(c, 0, hinge, 0, hinge + 60, '#22252E', '#171920'))
      if (withNum) {
        text(s, num, 0, hinge + 4, { size: 98, font: '"Bahnschrift","DIN Alternate","Arial Narrow",sans-serif', weight: 700, fill: lg(c, 0, hinge - 44, 0, hinge + 44, '#FFFFFF', '#D7DCE6'), maxW: 90 })
      }
      if (darken > 0) {
        rrc(c, 0, hinge, 104, 120, 14)
        fill(c, `rgba(0,0,0,${darken})`)
      }
      c.restore()
    }
    c.save()
    c.globalAlpha *= e
    c.translate(0, fy + (1 - e) * 16)
    drop(s, 0.42, 14, 6)
    rrc(c, 0, hinge, 104, 120, 14)
    fill(c, '#1D2028')
    noShadow(c)
    const HH = 60
    if (u < 0.5) {
      // 旧的上半页往下折：新数字的上半只露出翻页上沿以上那一截
      const k = Math.cos(u * PI)
      half(true, true, 0, [-90, hinge - HH * k])
      half(false, false)
      c.save()
      c.translate(0, hinge)
      c.scale(1, Math.max(0.001, k))
      c.translate(0, -hinge)
      half(true, false, u * 0.6)
      c.restore()
    } else {
      // 新的下半页展开：旧的下半只剩翻页下沿以下那一截
      const k = -Math.cos(u * PI)
      half(true, true)
      half(false, false, 0, [hinge + HH * k, 90])
      c.save()
      c.translate(0, hinge)
      c.scale(1, Math.max(0.001, k))
      c.translate(0, -hinge)
      half(false, true, (1 - u) * 0.6)
      c.restore()
    }
    c.fillStyle = 'rgba(0,0,0,0.55)'
    c.fillRect(-52, hinge - 1, 104, 2)
    circ(c, -52, hinge, 4)
    fill(c, '#0E0F13')
    circ(c, 52, hinge, 4)
    fill(c, '#0E0F13')
    rrc(c, 0, hinge, 104, 120, 14)
    stroke(c, 'rgba(255,255,255,0.12)', 1.4)
    c.restore()
    const le = s.still ? 1 : ease.back(seg(s.t, 0.62, 0.95))
    if (le > 0) {
      c.save()
      c.globalAlpha *= c01(le * 2)
      c.translate(0, (1 - le) * 18)
      drop(s, 0.35, 8, 3)
      rrc(c, 0, 68, 128, 38, 10)
      fill(c, lg(c, 0, 49, 0, 87, shade(accent, 0.15), shade(accent, -0.12)))
      noShadow(c)
      text(s, s.str('text', '第一点'), 0, 68.5, { size: 22, weight: 900, fill: '#FFFFFF', sp: 2, maxW: 110 })
      c.restore()
    }
  }
})

add({
  id: 'pk-talk-countdown',
  name: '倒计时 3-2-1',
  sec: 4,
  box: [150, 150],
  at: [0.5, 0.3],
  kw: '倒数 倒计时 321 开始 计时',
  note: '圆盘倒数 3、2、1：每秒一圈进度条走空、数字弹一下，颜色从蓝到黄到红，最后迸出结束词',
  params: [pText('text', '结束词', 'GO!')],
  exit: 'none',
  draw: (s) => {
    const c = s.c
    const t = s.still ? 0.5 : s.t
    const e = ease.back(s.in(0.3))
    const out = s.out(0.3)
    const cols = ['#4FD1FF', '#FFC94A', '#FF5A5A']
    const sec = Math.floor(t)
    c.save()
    c.globalAlpha *= 1 - out
    scaleAt(c, 0, 0, Math.max(0, e) * (1 - out * 0.2))
    const disc = (): void => circ(c, 0, 0, 62)
    drop(s, 0.42, 14, 6)
    disc()
    fill(c, rg(c, -14, -18, 6, 70, '#363C4A', '#1C1F27', '#121419'))
    noShadow(c)
    disc()
    stroke(c, 'rgba(255,255,255,0.14)', 1.6)
    c.strokeStyle = 'rgba(255,255,255,0.28)'
    for (let i = 0; i < 60; i += 1) {
      const a = (i / 60) * TAU
      const r1 = i % 5 === 0 ? 50 : 53
      c.lineWidth = i % 5 === 0 ? 1.8 : 1
      c.beginPath()
      c.moveTo(Math.cos(a) * r1, Math.sin(a) * r1)
      c.lineTo(Math.cos(a) * 56, Math.sin(a) * 56)
      c.stroke()
    }
    c.beginPath()
    c.arc(0, 0, 42, 0, TAU)
    stroke(c, 'rgba(255,255,255,0.08)', 8)
    if (sec < 3) {
      const col = cols[sec]
      const frac = 1 - (t - sec)
      c.save()
      glow(s, rgba(col, 0.8), 10)
      c.beginPath()
      c.arc(0, 0, 42, -PI / 2, -PI / 2 + frac * TAU)
      stroke(c, col, 8)
      c.restore()
      const local = t - sec
      const pop = 1 + 0.4 * (1 - ease.out3(seg(local, 0, 0.28)))
      const fade = 1 - seg(local, 0.82, 1)
      c.save()
      c.globalAlpha *= fade
      scaleAt(c, 0, 0, pop)
      text(s, String(3 - sec), 0, 2, { size: 66, font: '"Bahnschrift","DIN Alternate","Arial Narrow",sans-serif', weight: 700, fill: '#FFFFFF', sh: [rgba(col, 0.7), 14] })
      c.restore()
    } else {
      const u = seg(t, 3, 3.3)
      c.save()
      scaleAt(c, 0, 0, popScale(u, 0.3, 2.8))
      text(s, s.str('text', 'GO!'), 0, 2, { size: 40, font: '"Arial Black","Segoe UI Black","Microsoft YaHei",sans-serif', weight: 900, fill: '#FFD23A', st: [['#2A1C00', 6]], maxW: 96 })
      c.restore()
    }
    c.restore()
    if (!s.still) {
      ring(s, 0, 0, 3, 50, 96, '#FFD23A', 5, 0.5)
      sparks(s, { n: 14, t0: 3, dur: 0.6, r0: 52, r1: 92, size: 3, colors: ['#FFD23A', '#FF5A5A', '#4FD1FF'], kind: 'star' })
    }
  }
})

add({
  id: 'pk-talk-lookhere',
  name: '看这里',
  box: [230, 140],
  at: [0.36, 0.56],
  kw: '箭头 指向 看这里 注意 手绘',
  note: '手写「看这里」，一条手绘弧线箭头一笔画出去，画完箭头往前轻轻一顶一顶',
  params: [pText('text', '文字', '看这里'), pColor('accent', '颜色', '#FF3B30')],
  draw: (s) => {
    const c = s.c
    const accent = s.col('accent', '#FF3B30')
    const pts = wobble(bez([-98, 40], [-40, -60], [28, 52], [92, -10], 44), 1.2, 5)
    const u = ease.io2(s.in(0.55, 0.3))
    const end = pts[pts.length - 1]
    const prev = pts[pts.length - 4]
    const ang = Math.atan2(end[1] - prev[1], end[0] - prev[0])
    const nudge = s.t > 1 ? Math.max(0, s.osc(0.7)) * 4 : 0
    c.save()
    c.translate(Math.cos(ang) * nudge, Math.sin(ang) * nudge)
    if (u > 0) {
      drop(s, 0.3, 6, 3)
      trim(c, pts, u)
      stroke(c, '#FFFFFF', 14)
      noShadow(c)
      trim(c, pts, u)
      stroke(c, accent, 6.5)
    }
    const he = s.still ? 1 : ease.back(seg(s.t, 0.82, 1.02), 2.4)
    if (he > 0) {
      c.save()
      c.translate(end[0], end[1])
      c.rotate(ang)
      c.scale(he, he)
      c.beginPath()
      c.moveTo(-18, -14)
      c.lineTo(2, 0)
      c.lineTo(-18, 14)
      stroke(c, '#FFFFFF', 14)
      c.beginPath()
      c.moveTo(-18, -14)
      c.lineTo(2, 0)
      c.lineTo(-18, 14)
      stroke(c, accent, 6.5)
      c.restore()
    }
    c.restore()
    c.save()
    c.translate(-52, -40)
    c.rotate(rad(-9))
    chars(s, s.str('text', '看这里'), 0, 0, { size: 36, font: '"LXGW WenKai","KaiTi","STKaiti",serif', weight: 700, fill: '#FFFFFF', st: [['#1A1B20', 8]], sh: ['rgba(0,0,0,0.3)', 6, 3], maxW: 130 }, (i) => {
      const k = s.still ? 1 : seg(s.t, 0.08 + i * 0.12, 0.26 + i * 0.12)
      if (k <= 0) return null
      return { sc: popScale(k, 0.5, 2), r: (1 - k) * 0.3 }
    })
    c.restore()
  }
})

// ── 静态 ─────────────────────────────────────────────────────────────

add({
  id: 'pk-talk-drygoods',
  name: '干货满满',
  still: true,
  box: [220, 150],
  at: [0.26, 0.2],
  kw: '干货 满满 实用 有用 知识',
  note: '橙色模切贴纸：立体「干货」大字 + 右上角黄色爆炸角标',
  params: [pText('text', '大字', '干货'), pText('text2', '角标', '满满')],
  draw: (s) => {
    const c = s.c
    const plate = (): void => rrc(c, 0, 8, 184, 108, 24)
    cut(s, plate, { w: 6 })
    plate()
    fill(c, lg(c, -92, -46, 92, 62, '#FFB23E', '#FF7A1F', '#F24E1E'))
    halftone(s, plate, 'rgba(255,255,255,0.2)', 7, 2.2, 0.5, -92, -46, 92, 62)
    gloss(s, plate, -46, 4, 0.38)
    rim(s, plate, 'rgba(120,30,0,0.35)', 2.2, 4)
    block(s, s.str('text', '干货'), 0, 10, { size: 66, weight: 900, fill: lg(c, 0, -22, 0, 40, '#FFFFFF', '#FFF0CC'), st: [['#7A2A00', 9]], maxW: 150 }, 6, '#7A2A00', 0.7, 1)
    c.save()
    c.translate(74, -44)
    c.rotate(rad(14))
    const badge = (): void => burst(c, 0, 0, 33, 27, 16, 0, 0.06, 2)
    cut(s, badge, { w: 3.6, blur: 6, oy: 2 })
    badge()
    fill(c, lg(c, 0, -33, 0, 33, '#FFF27A', '#FFC928'))
    text(s, s.str('text2', '满满'), 0, 1, { size: 17, weight: 900, fill: '#7A2A00', maxW: 44 })
    c.restore()
    spark(c, -82, -48, 9, 0.2)
    fill(c, '#FFFFFF')
    spark(c, -66, -62, 5, 0.2)
    fill(c, '#FFF27A')
  }
})

add({
  id: 'pk-talk-tested',
  name: '亲测有效',
  still: true,
  box: [160, 160],
  at: [0.78, 0.3],
  kw: '亲测 有效 推荐 认证 真实 好用',
  note: '绿色花边圆章：中间一个大勾，上下弧形排字',
  params: [pText('text', '上弧字', '亲测有效'), pText('text2', '下弧字', 'REAL TEST'), pColor('accent', '颜色', '#16A34A')],
  draw: (s) => {
    const c = s.c
    const accent = s.col('accent', '#16A34A')
    c.rotate(rad(-8))
    const seal = (): void => scallop(c, 0, 0, 68, 22, 0.075)
    cut(s, seal, { w: 5 })
    seal()
    fill(c, rg(c, -18, -22, 6, 74, shade(accent, 0.42), accent, shade(accent, -0.3)))
    gloss(s, seal, -68, -8, 0.3)
    c.save()
    c.setLineDash([4.2, 3.2])
    circ(c, 0, 0, 53)
    stroke(c, 'rgba(255,255,255,0.85)', 2)
    c.restore()
    circ(c, 0, 0, 27)
    fill(c, rgba(shade(accent, -0.35), 0.5))
    const ck = checkPts(1, 1, 30)
    c.save()
    shadow(s, rgba(shade(accent, -0.6), 0.7), 0, 2.5)
    c.beginPath()
    c.moveTo(ck[0][0], ck[0][1])
    c.lineTo(ck[1][0], ck[1][1])
    c.lineTo(ck[2][0], ck[2][1])
    stroke(c, '#FFFFFF', 8)
    c.restore()
    arcText(s, s.str('text', '亲测有效'), 0, 0, 40, -PI / 2, { size: 15, weight: 900, fill: '#FFFFFF' }, 1.12)
    arcText(s, s.str('text2', 'REAL TEST'), 0, 0, 41, PI / 2, { size: 10, font: '"Bahnschrift","Arial Black",sans-serif', weight: 700, fill: 'rgba(255,255,255,0.9)' }, 1.25, -1)
    for (const a of [PI * 0.08, PI * 0.92]) {
      star(c, Math.cos(a) * 41, Math.sin(a) * 41, 3.6, 1.6)
      fill(c, '#FFFFFF')
    }
  }
})

add({
  id: 'pk-talk-ribbon',
  name: '99%的人不知道',
  still: true,
  box: [260, 100],
  at: [0.5, 0.18],
  kw: '横幅 丝带 不知道 冷门 揭秘 标题',
  note: '红色立体飘带横幅，两端折进去带燕尾，文字可改',
  params: [pText('text', '文字', '99%的人不知道'), pColor('accent', '颜色', '#E8242F')],
  draw: (s) => {
    const c = s.c
    const accent = s.col('accent', '#E8242F')
    const body = (): void => {
      c.beginPath()
      c.moveTo(-100, -26)
      c.lineTo(100, -26)
      c.lineTo(100, 16)
      c.lineTo(-100, 16)
      c.closePath()
      for (const k of [-1, 1]) {
        c.moveTo(k * 86, -10)
        c.lineTo(k * 126, -10)
        c.lineTo(k * 112, 12)
        c.lineTo(k * 126, 32)
        c.lineTo(k * 86, 32)
        c.closePath()
      }
    }
    cut(s, body, { w: 5 })
    for (const k of [-1, 1]) {
      poly(c, [k * 86, -10, k * 126, -10, k * 112, 12, k * 126, 32, k * 86, 32])
      fill(c, lg(c, 0, -10, 0, 32, shade(accent, -0.2), shade(accent, -0.42)))
      poly(c, [k * 86, 16, k * 100, 16, k * 86, 32])
      fill(c, shade(accent, -0.62))
    }
    const band = (): void => rr(c, -100, -26, 200, 42, 2)
    band()
    fill(c, lg(c, 0, -26, 0, 16, shade(accent, 0.22), accent, shade(accent, -0.18)))
    gloss(s, band, -26, -8, 0.4)
    c.fillStyle = 'rgba(255,255,255,0.35)'
    c.fillRect(-100, -22, 200, 1.4)
    c.fillRect(-100, 11, 200, 1.4)
    text(s, s.str('text', '99%的人不知道'), 0, -4.5, { size: 26, weight: 900, fill: '#FFFFFF', st: [[shade(accent, -0.55), 5]], maxW: 184 })
  }
})

// ── 第二批：动态 ─────────────────────────────────────────────────────

add({
  id: 'pk-talk-surge',
  name: '暴涨',
  box: [230, 160],
  at: [0.5, 0.2],
  kw: '上涨 增长 涨幅 数据 图表 飙升 业绩',
  note: '柱子依次长高，红色折线一路冲上去、箭头一跳一跳；涨幅数字从 0 滚到目标值',
  params: [pText('text', '标题', '暴涨'), pText('text2', '涨幅', '+128%'), pColor('accent', '颜色', '#FF3B3B')],
  draw: (s) => {
    const c = s.c
    const accent = s.col('accent', '#FF3B3B')
    const e = ease.out3(s.in(0.35))
    c.save()
    c.globalAlpha *= e
    c.translate(0, (1 - e) * 14)
    const panel = (): void => rrc(c, 0, 12, 206, 120, 18)
    drop(s, 0.42, 14, 6)
    panel()
    fill(c, lg(c, 0, -48, 0, 72, 'rgba(32,36,46,0.94)', 'rgba(14,16,21,0.94)'))
    noShadow(c)
    panel()
    stroke(c, 'rgba(255,255,255,0.14)', 1.4)
    c.strokeStyle = 'rgba(255,255,255,0.07)'
    c.lineWidth = 1
    for (const y of [-14, 14, 42]) {
      c.beginPath()
      c.moveTo(-88, y)
      c.lineTo(88, y)
      c.stroke()
    }
    const hs = [14, 22, 17, 30, 38, 50, 66]
    const base = 60
    const tops: Pt[] = []
    hs.forEach((h, i) => {
      const x = -78 + i * 26
      const g = ease.back(seg(s.t, 0.22 + i * 0.06, 0.5 + i * 0.06), 1.4)
      const hh = Math.max(0, h * g)
      tops.push([x, base - h - 8])
      if (hh <= 0) return
      rr(c, x - 7, base - hh, 14, hh, 3)
      fill(c, lg(c, 0, base - hh, 0, base, rgba(accent, i === hs.length - 1 ? 0.75 : 0.38), rgba(accent, 0.08)))
    })
    const lu = ease.io2(seg(s.t, 0.35, 1.05))
    if (lu > 0) {
      const head = trim(c, tops, lu)
      c.save()
      glow(s, rgba(accent, 0.8), 10)
      stroke(c, accent, 4.5)
      c.restore()
      if (head) {
        const prev = tops[Math.max(0, Math.min(tops.length - 2, Math.floor(lu * (tops.length - 1))))]
        const ang = Math.atan2(head[1] - prev[1], head[0] - prev[0])
        const bump = s.t > 1.1 ? Math.max(0, s.osc(0.8)) * 3 : 0
        c.save()
        c.translate(head[0] + Math.cos(ang) * bump, head[1] + Math.sin(ang) * bump)
        c.rotate(ang)
        poly(c, [9, 0, -7, -8, -3, 0, -7, 8])
        glow(s, rgba(accent, 0.9), 8)
        fill(c, '#FFFFFF')
        c.restore()
      }
    }
    c.restore()
    // 标题压在面板上沿
    const te = s.still ? 1 : ease.back(seg(s.t, 0.12, 0.42), 2)
    c.save()
    scaleAt(c, -52, -48, Math.max(0, te))
    block(s, s.str('text', '暴涨'), -52, -48, { size: 38, weight: 900, fill: lg(c, 0, -66, 0, -30, shade(accent, 0.3), accent), st: [['#FFFFFF', 8]], sh: ['rgba(0,0,0,0.35)', 8, 3], maxW: 110 }, 3, shade(accent, -0.5))
    c.restore()
    const ne = s.still ? 1 : seg(s.t, 0.4, 1.2)
    if (ne > 0) {
      const str = countUp(s.str('text2', '+128%'), s.still ? 1 : ease.out3(ne))
      c.save()
      c.globalAlpha *= c01(ne * 4)
      drop(s, 0.35, 8, 3)
      rrc(c, 56, -46, 92, 32, 16)
      fill(c, lg(c, 0, -62, 0, -30, shade(accent, 0.15), shade(accent, -0.15)))
      noShadow(c)
      text(s, str, 56, -45.5, { size: 19, font: '"Bahnschrift","DIN Alternate","Arial Narrow",sans-serif', weight: 700, fill: '#FFFFFF', maxW: 80 })
      c.restore()
    }
  }
})

add({
  id: 'pk-talk-collect',
  name: '建议收藏',
  box: [190, 185],
  at: [0.78, 0.28],
  kw: '收藏 星星 建议收藏 码住 保存',
  note: '空星星里金色液面晃着往上涨，灌满后过一道光、周围闪星；下方是「建议收藏」标签',
  params: [pText('text', '标签', '建议收藏'), pColor('accent', '颜色', '#FFC21A')],
  draw: (s) => {
    const c = s.c
    const accent = s.col('accent', '#FFC21A')
    const e = ease.back(s.in(0.38), 2)
    const cy = -18
    const starP = (): void => softStar(c, 0, cy, 60, 29, 5)
    c.save()
    scaleAt(c, 0, cy, Math.max(0, e))
    c.rotate(s.osc(3) * 0.04)
    cut(s, starP, { w: 5.5 })
    starP()
    fill(c, lg(c, 0, cy - 60, 0, cy + 50, '#F1F3F7', '#D9DDE5'))
    const u = s.still ? 1 : ease.io2(seg(s.t, 0.35, 1.25))
    if (u > 0) {
      const top = lerp(cy + 52, cy - 64, u)
      const amp = 4 * (1 - u * 0.7)
      c.save()
      starP()
      c.clip()
      c.beginPath()
      c.moveTo(-70, cy + 70)
      for (let x = -70; x <= 70; x += 7) c.lineTo(x, top + Math.sin(x * 0.11 + s.t * 7) * amp)
      c.lineTo(70, cy + 70)
      c.closePath()
      fill(c, lg(c, 0, top, 0, cy + 50, shade(accent, 0.45), accent, shade(accent, -0.25)))
      c.restore()
    }
    starP()
    stroke(c, rgba(shade(accent, -0.4), 0.45), 1.6)
    gloss(s, starP, cy - 60, cy - 6, 0.5)
    if (u >= 1) glint(s, starP, seg(s.ph(2.4, 0.5), 0, 0.4), 80, 14, 0.8)
    c.restore()
    if (u >= 1) {
      twinkle(s, 64, -70, 8, '#FFFFFF', 1.3, 0)
      twinkle(s, -66, -46, 6, accent, 1.6, 0.4)
      twinkle(s, 58, 24, 5, '#FFFFFF', 1.1, 0.7)
    }
    const le = s.still ? 1 : ease.back(seg(s.t, 0.2, 0.5))
    if (le > 0) {
      c.save()
      scaleAt(c, 0, 66, Math.max(0, le))
      drop(s, 0.38, 10, 4)
      rrc(c, 0, 68, 150, 40, 20)
      fill(c, lg(c, 0, 48, 0, 88, '#33363F', '#18191E'))
      noShadow(c)
      text(s, s.str('text', '建议收藏'), 0, 68.5, { size: 21, weight: 900, fill: accent, sp: 2, maxW: 128 })
      c.restore()
    }
  }
})

add({
  id: 'pk-talk-comment',
  name: '评论区见',
  box: [210, 175],
  at: [0.5, 0.62],
  kw: '评论 留言 评论区 互动 聊天 对话框',
  note: '白色对话框里先是「正在输入」三个点，然后蹦出「评论区见」；下方两道箭头一闪一闪往下指',
  params: [pText('text', '文字', '评论区见'), pColor('accent', '箭头色', '#FFD23A')],
  draw: (s) => {
    const c = s.c
    const accent = s.col('accent', '#FFD23A')
    const e = ease.back(s.in(0.4), 1.8)
    const shape = (): void => bubble(c, -92, -78, 184, 74, 24, -54, 10, 18)
    c.save()
    scaleAt(c, -54, 10, Math.max(0, e))
    drop(s, 0.38, 14, 6)
    shape()
    fill(c, lg(c, 0, -78, 0, 0, '#FFFFFF', '#EEF0F4'))
    noShadow(c)
    shape()
    stroke(c, 'rgba(0,0,0,0.08)', 1.2)
    const swap = 1.0
    const dotsA = s.still ? 0 : 1 - seg(s.t, swap - 0.1, swap + 0.05)
    if (dotsA > 0) {
      for (let i = 0; i < 3; i += 1) {
        const b = Math.max(0, Math.sin((s.t * 2.4 - i * 0.18) * TAU))
        circ(c, -18 + i * 18, -41 - b * 6, 6)
        fill(c, rgba('#8E95A3', dotsA))
      }
    }
    if (s.still || s.t >= swap) {
      chars(s, s.str('text', '评论区见'), 0, -41, { size: 32, weight: 900, fill: '#1B1D23', maxW: 160 }, (i) => {
        const u = s.still ? 1 : seg(s.t, swap + i * 0.06, swap + 0.24 + i * 0.06)
        if (u <= 0) return null
        return { sc: popScale(u, 0.3, 2.4) }
      })
    }
    c.restore()
    // 往下指的双箭头
    const ae = s.still ? 1 : seg(s.t, swap + 0.2, swap + 0.45)
    if (ae > 0) {
      for (let k = 0; k < 2; k += 1) {
        const a = s.still ? 1 - k * 0.35 : 0.35 + 0.65 * Math.max(0, Math.sin((s.t * 1.6 - k * 0.22) * TAU))
        const y = 36 + k * 20 + (s.still ? 0 : Math.max(0, s.osc(0.8)) * 4)
        c.save()
        c.globalAlpha *= ae * a
        c.beginPath()
        c.moveTo(32, y)
        c.lineTo(48, y + 13)
        c.lineTo(64, y)
        drop(s, 0.35, 5, 2)
        stroke(c, '#1B1D23', 12)
        noShadow(c)
        c.beginPath()
        c.moveTo(32, y)
        c.lineTo(48, y + 13)
        c.lineTo(64, y)
        stroke(c, accent, 6)
        c.restore()
      }
    }
  }
})

add({
  id: 'pk-talk-doubletap',
  name: '双击爱心',
  box: [170, 185],
  at: [0.5, 0.45],
  kw: '点赞 双击 爱心 喜欢 支持 心',
  note: '两下点击波纹之后，大爱心「嘭」地弹出来，之后像心跳一样「咚咚」两下一组地跳，小爱心不停往上飘',
  params: [pText('text', '文字', '双击支持'), pColor('accent', '颜色', '#FF2D55')],
  draw: (s) => {
    const c = s.c
    const accent = s.col('accent', '#FF2D55')
    const cy = -10
    if (!s.still) {
      ring(s, 0, cy, 0.1, 10, 48, '#FFFFFF', 4, 0.35)
      ring(s, 0, cy, 0.32, 10, 48, '#FFFFFF', 4, 0.35)
    }
    // 往上飘的小爱心
    if (s.t > 0.6 || s.still) {
      for (let i = 0; i < 6; i += 1) {
        const life = 1.3 + rnd(i, 3) * 0.6
        const u = s.still ? 0.2 + i * 0.12 : ((s.t - 0.6) / life + rnd(i, 4)) % 1
        const x = (rnd(i, 5) - 0.5) * 70 + Math.sin(u * TAU + i) * 8
        const y = cy - 20 - u * 80
        c.save()
        c.globalAlpha *= Math.sin(u * PI) * 0.9
        heart(c, x, y, 7 + rnd(i, 6) * 5)
        fill(c, i % 2 ? '#FFFFFF' : shade(accent, 0.3))
        c.restore()
      }
    }
    const pu = s.still ? 1 : seg(s.t, 0.48, 0.86)
    if (pu > 0) {
      const ph = s.t > 1 ? ((s.t - 1) / 1.1) % 1 : 1
      const beat = s.still ? 0 : Math.max(Math.exp(-Math.pow((ph - 0.05) / 0.05, 2)), 0.7 * Math.exp(-Math.pow((ph - 0.22) / 0.05, 2)))
      const sc = popScale(pu, 0.2, 3) * (1 + beat * 0.1)
      const hp = (): void => heart(c, 0, cy, 50)
      c.save()
      scaleAt(c, 0, cy, sc)
      cut(s, hp, { w: 5.5 })
      hp()
      fill(c, rg(c, -16, cy - 22, 4, 70, shade(accent, 0.45), accent, shade(accent, -0.3)))
      gloss(s, hp, cy - 50, cy - 8, 0.45)
      c.beginPath()
      c.ellipse(-22, cy - 22, 10, 6, -0.7, 0, TAU)
      fill(c, 'rgba(255,255,255,0.55)')
      c.restore()
      if (!s.still) sparks(s, { n: 12, y: cy, t0: 0.5, dur: 0.6, r0: 44, r1: 82, size: 3, colors: [accent, '#FFFFFF', '#FFD23A'], kind: 'star', seed: 6 })
    }
    const te = s.still ? 1 : ease.back(seg(s.t, 0.75, 1.05))
    if (te > 0) {
      c.save()
      scaleAt(c, 0, 68, Math.max(0, te))
      text(s, s.str('text', '双击支持'), 0, 68, { size: 24, weight: 900, fill: '#FFFFFF', st: [[shade(accent, -0.45), 9], [accent, 5]], sh: ['rgba(0,0,0,0.35)', 6, 3], sp: 2, maxW: 150 })
      c.restore()
    }
  }
})

add({
  id: 'pk-talk-siren',
  name: '避坑预警',
  box: [230, 175],
  at: [0.5, 0.2],
  kw: '避坑 预警 警报 警灯 踩雷 注意 危险',
  note: '警灯旋转，两束红光左右扫；下方黄黑警示条牌子上写「避坑预警」',
  params: [pText('text', '文字', '避坑预警'), pColor('accent', '灯色', '#FF2B2B')],
  draw: (s) => {
    const c = s.c
    const accent = s.col('accent', '#FF2B2B')
    const e = ease.back(s.in(0.4), 1.8)
    const ph = s.still ? 0.2 : s.t * 1.5
    const sx = Math.sin(ph * TAU)
    // 光束
    c.save()
    c.globalAlpha *= c01(e)
    for (const side of [-1, 1]) {
      const a = Math.max(0, side * sx)
      if (a <= 0.02) continue
      c.save()
      c.globalAlpha *= a * 0.75
      poly(c, [0, -22, side * 120, -64, side * 120, 18])
      fill(c, lg(c, 0, 0, side * 120, 0, rgba(accent, 0.85), rgba(accent, 0)))
      c.restore()
    }
    c.restore()
    c.save()
    scaleAt(c, 0, 20, Math.max(0, e))
    // 灯罩
    const dome = (): void => {
      c.beginPath()
      c.moveTo(-36, 14)
      c.lineTo(-36, -18)
      c.arc(0, -18, 36, PI, 0)
      c.lineTo(36, 14)
      c.closePath()
    }
    cut(s, dome, { w: 4.5 })
    dome()
    fill(c, lg(c, -36, 0, 36, 0, shade(accent, -0.4), accent, shade(accent, -0.4)))
    c.save()
    dome()
    c.clip()
    const bx = sx * 22
    circ(c, bx, -12, 34)
    fill(c, rg(c, bx, -12, 2, 34, 'rgba(255,255,255,0.95)', rgba(shade(accent, 0.4), 0.6), rgba(accent, 0)))
    c.strokeStyle = 'rgba(0,0,0,0.18)'
    c.lineWidth = 1.4
    for (let y = -40; y < 14; y += 7) {
      c.beginPath()
      c.moveTo(-36, y)
      c.lineTo(36, y)
      c.stroke()
    }
    c.restore()
    c.beginPath()
    c.arc(-12, -26, 18, PI * 1.1, PI * 1.45)
    stroke(c, 'rgba(255,255,255,0.7)', 4)
    rr(c, -46, 12, 92, 16, 6)
    fill(c, lg(c, 0, 12, 0, 28, '#5A606A', '#24272D'))
    c.restore()
    // 警示牌
    const pe = s.still ? 1 : ease.out3(seg(s.t, 0.25, 0.6))
    if (pe > 0) {
      c.save()
      c.globalAlpha *= pe
      c.translate(0, (1 - pe) * 16)
      const plate = (): void => rrc(c, 0, 56, 160, 42, 10)
      cut(s, plate, { w: 4 })
      stripes(s, plate, '#FFD21F', '#17181C', 9, -0.75, s.still ? 0 : s.t * 18)
      rrc(c, 0, 56, 142, 28, 6)
      fill(c, '#17181C')
      text(s, s.str('text', '避坑预警'), 0, 56.5, { size: 18, weight: 900, fill: '#FFD21F', sp: 4, maxW: 124 })
      c.restore()
    }
  }
})

add({
  id: 'pk-talk-thinking',
  name: '思考中',
  box: [210, 165],
  at: [0.74, 0.22],
  kw: '思考 想 琢磨 加载 齿轮 想想',
  note: '小气泡一个个冒出来连到思考云，云里两个齿轮咬着转，「思考中」后面的省略号一点点变长',
  params: [pText('text', '文字', '思考中')],
  draw: (s) => {
    const c = s.c
    const pops = [0.05, 0.16, 0.3].map((t0) => (s.still ? 1 : ease.back(seg(s.t, t0, t0 + 0.28), 2.2)))
    const dots: Array<[number, number, number]> = [
      [-82, 66, 6],
      [-66, 46, 10]
    ]
    dots.forEach(([x, y, r], i) => {
      if (pops[i] <= 0) return
      c.save()
      scaleAt(c, x, y, pops[i])
      drop(s, 0.3, 6, 2)
      circ(c, x, y, r)
      fill(c, '#FFFFFF')
      c.restore()
    })
    if (pops[2] <= 0) return
    c.save()
    scaleAt(c, -40, 30, pops[2])
    c.translate(0, s.osc(2.6) * 2)
    const cl = (): void => cloud(c, 6, -14, 176, 104)
    drop(s, 0.38, 14, 6)
    cl()
    fill(c, '#FFFFFF')
    noShadow(c)
    c.save()
    cl()
    c.clip()
    c.fillStyle = lg(c, 0, -60, 0, 40, 'rgba(255,255,255,0)', 'rgba(170,180,200,0.35)')
    c.fillRect(-100, -70, 200, 120)
    c.restore()
    const rot = s.still ? 0.3 : s.t * 1.8
    gear(c, -40, -14, 19, 14.5, 9, rot, 5)
    fill(c, lg(c, 0, -33, 0, 5, '#7AA2FF', '#3F6BEA'))
    gear(c, -14.5, 3, 12.5, 9.2, 6, -rot * 1.5 + 0.3, 3.4)
    fill(c, lg(c, 0, -10, 0, 16, '#FFC94A', '#F29A0A'))
    const str = s.str('text', '思考中')
    const w = text(s, str, 4, -12, { size: 22, weight: 900, align: 'left', fill: '#262A33', maxW: 76 })
    const n = s.still ? 3 : Math.floor((s.t * 2.5) % 4)
    for (let i = 0; i < n; i += 1) {
      circ(c, 4 + w + 6 + i * 7, -6, 2.4)
      fill(c, '#262A33')
    }
    c.restore()
  }
})

add({
  id: 'pk-talk-voice',
  name: '语音解说',
  box: [240, 80],
  at: [0.5, 0.8],
  kw: '语音 声音 波形 解说 录音 音频 说话',
  note: '深色胶囊条：左边红色话筒按钮一圈圈扩散，中间声波柱随「说话」起伏，右边是文字',
  params: [pText('text', '文字', '语音解说'), pColor('accent', '按钮色', '#FF4D6D')],
  draw: (s) => {
    const c = s.c
    const accent = s.col('accent', '#FF4D6D')
    const e = ease.out3(s.in(0.4))
    c.save()
    c.globalAlpha *= e
    scaleAt(c, 0, 0, 0.9 + 0.1 * e)
    const cap = (): void => rrc(c, 0, 0, 232, 60, 30)
    drop(s, 0.42, 14, 6)
    cap()
    fill(c, lg(c, 0, -30, 0, 30, 'rgba(38,41,50,0.95)', 'rgba(16,18,23,0.95)'))
    noShadow(c)
    cap()
    stroke(c, lg(c, -116, 0, 116, 0, 'rgba(80,220,255,0.7)', 'rgba(170,110,255,0.7)'), 1.6)
    if (!s.still) {
      const u = (s.t / 1.1) % 1
      c.save()
      c.globalAlpha *= (1 - u) * 0.8
      circ(c, -90, 0, 21 + u * 14)
      stroke(c, accent, 2.4)
      c.restore()
    }
    circ(c, -90, 0, 21)
    fill(c, lg(c, 0, -21, 0, 21, shade(accent, 0.25), shade(accent, -0.15)))
    rr(c, -95, -12, 10, 16, 5)
    fill(c, '#FFFFFF')
    c.beginPath()
    c.arc(-90, -2, 9, 0.15 * PI, 0.85 * PI)
    stroke(c, '#FFFFFF', 2.2)
    c.beginPath()
    c.moveTo(-90, 7)
    c.lineTo(-90, 12)
    stroke(c, '#FFFFFF', 2.2)
    const n = 15
    for (let i = 0; i < n; i += 1) {
      const x = -58 + i * 6.8
      const env = Math.sin(((i + 0.5) / n) * PI)
      const v = s.still ? 0.35 + 0.6 * Math.abs(Math.sin(i * 1.7)) : Math.abs(noise(s.t * 3.2 + i * 0.37, 5)) * 0.8 + 0.2 * Math.abs(Math.sin(s.t * 9 + i))
      const h = 4 + 30 * env * v
      rr(c, x - 1.9, -h / 2, 3.8, h, 1.9)
      fill(c, lg(c, 0, -h / 2, 0, h / 2, '#5BE3FF', '#A97BFF'))
    }
    text(s, s.str('text', '语音解说'), 78, 0.5, { size: 15, weight: 800, fill: '#FFFFFF', maxW: 62 })
    c.restore()
  }
})

add({
  id: 'pk-talk-goldquote',
  name: '金句',
  box: [240, 130],
  at: [0.5, 0.18],
  kw: '金句 名言 引用 语录 引号 经典',
  note: '一对金色大引号从两边滑进来，中间「金句」两字落定，金线展开，字面上隔一会儿走过一道光',
  params: [pText('text', '文字', '金句')],
  draw: (s) => {
    const c = s.c
    const qe = s.still ? 1 : ease.out3(seg(s.t, 0, 0.42))
    const quote = (ch: string, x: number, y: number): void => {
      text(s, ch, x, y, { size: 128, font: 'Georgia,"Times New Roman",serif', weight: 700, fill: gold(c, y - 46, y + 20), sh: ['rgba(0,0,0,0.4)', 10, 4] })
    }
    c.save()
    c.globalAlpha *= qe
    quote('“', -90 - (1 - qe) * 40, 8)
    quote('”', 90 + (1 - qe) * 40, 40)
    c.restore()
    const te = s.still ? 1 : seg(s.t, 0.22, 0.55)
    if (te > 0) {
      const sh = s.still ? 0 : seg(s.ph(2.4, 0.2), 0, 0.5)
      c.save()
      c.globalAlpha *= c01(te * 2)
      scaleAt(c, 0, 0, lerp(1.35, 1, ease.out3(te)))
      text(s, s.str('text', '金句'), 0, -2, { size: 58, font: '"Noto Serif SC","Source Han Serif SC","SimSun",serif', weight: 900, fill: shine(c, -70, 70, sh, '#FFF3CF'), st: [['#3A2706', 9], ['#C99A2E', 4]], sh: ['rgba(0,0,0,0.4)', 10, 4], sp: 6, maxW: 150 })
      c.restore()
    }
    const le = s.still ? 1 : ease.out3(seg(s.t, 0.5, 0.85))
    if (le > 0) {
      rr(c, -66 * le, 38, 132 * le, 3.4, 1.7)
      fill(c, gold(c, 38, 41.4))
      for (const k of [-1, 1]) {
        c.save()
        c.translate(k * 66 * le, 39.7)
        c.rotate(PI / 4)
        c.fillStyle = '#F6E27A'
        c.fillRect(-3, -3, 6, 6)
        c.restore()
      }
    }
    twinkle(s, 106, -44, 6.5, '#FFF3B0', 1.4, 0.2)
    twinkle(s, -104, 44, 5, '#FFFFFF', 1.7, 0.6)
  }
})

add({
  id: 'pk-talk-mallet',
  name: '敲重点',
  box: [230, 160],
  at: [0.5, 0.22],
  kw: '锤子 敲 重点 强调 砸 锤',
  note: '木槌抡起来「咚」地砸在「重点」字牌上，字牌被砸扁再弹回，迸出一圈小星星；一下接一下',
  params: [pText('text', '字牌', '重点'), pColor('accent', '字牌色', '#FFD23A')],
  draw: (s) => {
    const c = s.c
    const accent = s.col('accent', '#FFD23A')
    const P = 1.15
    const T0 = 0.45
    const tt = s.t - T0
    const u = tt < 0 ? 0 : (tt / P) % 1
    let raise = 0
    if (s.still) raise = 0.15
    else if (tt < 0) raise = 1
    else if (u < 0.5) raise = ease.out2(u / 0.5)
    else if (u < 0.62) raise = 1 - ease.in3((u - 0.5) / 0.12)
    else raise = Math.sin(((u - 0.62) / 0.38) * PI) * 0.06
    const imp = !s.still && tt >= 0 && u >= 0.62 ? 1 - seg(u, 0.62, 0.86) : 0
    const pe = ease.back(s.in(0.35), 2)
    // 字牌
    c.save()
    const bottom = 61
    scaleAt(c, -6, bottom, Math.max(0, pe))
    scaleAt(c, -6, bottom, 1 + imp * 0.1, 1 - imp * 0.16)
    const plate = (): void => rrc(c, -6, 34, 132, 54, 14)
    cut(s, plate, { w: 5 })
    plate()
    fill(c, lg(c, 0, 7, 0, 61, shade(accent, 0.4), accent, shade(accent, -0.2)))
    gloss(s, plate, 7, 30, 0.45)
    text(s, s.str('text', '重点'), -6, 35, { size: 36, weight: 900, fill: '#1B1D23', sp: 6, maxW: 110 })
    c.restore()
    if (imp > 0) sparks(s, { n: 10, x: 30, y: 6, t0: s.t - (u - 0.62) * P, dur: 0.32, r0: 8, r1: 46, size: 3.2, colors: ['#FFFFFF', accent, '#FF8A3D'], kind: 'star', seed: 9 })
    // 木槌：支点在右上，槌头砸在字牌右侧
    const pv: Pt = [106, -16]
    const me = s.still ? 1 : ease.out3(seg(s.t, 0.1, 0.45))
    c.save()
    c.globalAlpha *= c01(me * 2)
    c.translate(pv[0] + (1 - me) * 30, pv[1] - (1 - me) * 20)
    c.rotate(-0.95 * raise)
    drop(s, 0.38, 9, 5)
    rr(c, -76, -3.6, 78, 7.2, 3.6)
    fill(c, lg(c, 0, -3.6, 0, 3.6, '#E2B47A', '#9C6631'))
    noShadow(c)
    rr(c, -8, -5, 16, 10, 4)
    fill(c, lg(c, 0, -5, 0, 5, '#4A2C1A', '#24140B'))
    const head = (): void => rr(c, -92, -24, 34, 48, 10)
    drop(s, 0.38, 9, 5)
    head()
    fill(c, lg(c, -92, 0, -58, 0, '#B97A3F', '#E8B57A', '#9A5E2B'))
    noShadow(c)
    for (const y of [-15, 11]) {
      rr(c, -93, y, 36, 5, 2)
      fill(c, chrome(c, y, y + 5))
    }
    c.restore()
    if (imp > 0.3) {
      c.save()
      c.globalAlpha *= imp
      text(s, '咚!', 64, 10, { size: 20, weight: 900, fill: '#FFFFFF', st: [['#1B1D23', 6]] })
      c.restore()
    }
  }
})

add({
  id: 'pk-talk-reveal',
  name: '揭秘',
  box: [240, 140],
  thumbCy: 18,
  at: [0.5, 0.2],
  kw: '揭秘 真相 放大镜 原来 揭晓 秘密 打码',
  note: '答案先打着马赛克，放大镜从左往右扫过去：扫过的地方揭开、镜片里是放大的清晰字，扫完停到答案右下方',
  params: [pText('text', '答案', '原来如此'), pText('text2', '眉题', '真相是'), pColor('accent', '眉题色', '#FFD23A')],
  draw: (s) => {
    const c = s.c
    const accent = s.col('accent', '#FFD23A')
    const e = ease.out3(s.in(0.35))
    const str = s.str('text', '原来如此')
    const lu = s.still ? 1 : ease.io2(seg(s.t, 0.4, 1.5))
    const lx = lerp(-112, 100, lu)
    // 扫完往右下让开，不压最后一个字
    const ly = 12 + 24 * ease.io2(seg(lu, 0.72, 1)) + (lu >= 1 ? s.osc(2, 0.25) * 2 : 0)
    const content = (k: number, cx: number, cy: number): void => {
      c.save()
      if (k !== 1) scaleAt(c, cx, cy, k)
      text(s, str, 0, 12, { size: 34, weight: 900, fill: '#FFFFFF', maxW: 170 })
      c.restore()
    }
    c.save()
    c.globalAlpha *= e
    const plate = (): void => rrc(c, 0, 0, 212, 92, 18)
    drop(s, 0.42, 14, 6)
    plate()
    fill(c, lg(c, 0, -46, 0, 46, 'rgba(36,40,50,0.95)', 'rgba(15,17,22,0.95)'))
    noShadow(c)
    plate()
    stroke(c, 'rgba(255,255,255,0.14)', 1.4)
    text(s, s.str('text2', '真相是'), 0, -26, { size: 14, weight: 800, fill: accent, sp: 4, maxW: 120 })
    // 已揭开（放大镜左边）
    c.save()
    c.beginPath()
    c.rect(-110, -10, lx + 110, 44)
    c.clip()
    content(1, 0, 0)
    c.restore()
    // 马赛克（放大镜右边）
    c.save()
    c.beginPath()
    c.rect(lx, -10, 120, 44)
    c.clip()
    for (let y = -6; y < 30; y += 8) {
      for (let x = -84; x < 84; x += 8) {
        const v = 70 + Math.floor(rnd(x * 0.37 + y, 3) * 90)
        c.fillStyle = `rgb(${v},${v + 6},${v + 18})`
        c.fillRect(x, y, 7.4, 7.4)
      }
    }
    c.restore()
    c.restore()
    // 放大镜
    c.save()
    c.globalAlpha *= e
    c.save()
    // 手柄接在镜圈上，停下时转向更朝下
    const ha = lerp(PI / 4, PI / 3, ease.io2(seg(lu, 0.72, 1)))
    c.translate(lx + Math.cos(ha) * 31, ly + Math.sin(ha) * 31)
    c.rotate(ha)
    drop(s, 0.4, 8, 4)
    rr(c, 1, -6, 42, 12, 6)
    fill(c, lg(c, 0, -6, 0, 6, '#3A3F48', '#15171B'))
    c.restore()
    c.save()
    circ(c, lx, ly, 30)
    c.clip()
    fill(c, 'rgba(26,30,38,0.98)')
    content(1.32, lx, ly)
    circ(c, lx, ly, 30)
    fill(c, rg(c, lx - 10, ly - 12, 2, 34, 'rgba(255,255,255,0.22)', 'rgba(160,210,255,0.06)'))
    c.restore()
    drop(s, 0.4, 8, 4)
    circ(c, lx, ly, 31)
    stroke(c, chrome(c, ly - 31, ly + 31), 6.5)
    noShadow(c)
    c.beginPath()
    c.arc(lx, ly, 23, PI * 1.1, PI * 1.42)
    stroke(c, 'rgba(255,255,255,0.75)', 3)
    c.restore()
  }
})

add({
  id: 'pk-talk-twist',
  name: '反转',
  box: [220, 150],
  at: [0.5, 0.2],
  kw: '反转 其实 以为 真相 翻转 但是',
  note: '灰色卡片写着「以为…」，转圈箭头一转，卡片翻过来变成橙红色的「其实…」，翻完弹一下',
  params: [pText('text', '翻转前', '你以为…'), pText('text2', '翻转后', '其实是…'), pColor('accent', '翻转后颜色', '#FF5A3D')],
  draw: (s) => {
    const c = s.c
    const accent = s.col('accent', '#FF5A3D')
    const e = ease.back(s.in(0.38), 1.8)
    const fu = s.still ? 1 : ease.io2(seg(s.t, 0.75, 1.15))
    const back = fu >= 0.5
    const sx = Math.max(0.02, Math.abs(Math.cos(fu * PI)))
    const settle = s.still ? 0 : Math.sin(seg(s.t, 1.15, 1.45) * PI)
    // 转圈箭头 + 「反转」
    c.save()
    c.globalAlpha *= c01(e * 2)
    c.translate(-26, -50)
    c.rotate(fu * TAU)
    c.beginPath()
    c.arc(0, 0, 13, -0.3, PI * 1.45)
    drop(s, 0.35, 5, 2)
    stroke(c, '#FFFFFF', 5)
    noShadow(c)
    const ax = Math.cos(-0.3) * 13
    const ay = Math.sin(-0.3) * 13
    poly(c, [ax - 6, ay - 2, ax + 6, ay - 3, ax + 1, ay + 8])
    fill(c, '#FFFFFF')
    c.restore()
    text(s, '反转', 12, -50, { size: 22, weight: 900, fill: '#FFD23A', st: [['#1B1D23', 7]], align: 'left', sp: 2, alpha: c01(e * 2) })
    c.save()
    scaleAt(c, 0, 14, Math.max(0, e) * (1 + settle * 0.07))
    c.translate(0, -Math.sin(fu * PI) * 8)
    scaleAt(c, 0, 14, sx, 1)
    const card = (): void => rrc(c, 0, 14, 184, 76, 18)
    cut(s, card, { w: 5 })
    card()
    fill(c, back ? lg(c, -92, -24, 92, 52, shade(accent, 0.25), accent, shade(accent, -0.2)) : lg(c, 0, -24, 0, 52, '#5A606C', '#353A44'))
    gloss(s, card, -24, 10, back ? 0.4 : 0.25)
    if (fu > 0.42 && fu < 0.58) {
      card()
      fill(c, `rgba(0,0,0,${0.35 * (1 - Math.abs(fu - 0.5) / 0.08)})`)
    }
    text(s, back ? s.str('text2', '其实是…') : s.str('text', '你以为…'), 0, 15, { size: back ? 32 : 28, weight: 900, fill: '#FFFFFF', st: back ? [[shade(accent, -0.5), 5]] : undefined, maxW: 160 })
    c.restore()
    if (!s.still) sparks(s, { n: 10, y: 14, t0: 1.15, dur: 0.5, r0: 70, r1: 104, size: 2.6, colors: [accent, '#FFD23A', '#FFFFFF'], kind: 'star', seed: 12 })
  }
})

// ── 第二批：静态 ─────────────────────────────────────────────────────

add({
  id: 'pk-talk-mustsee',
  name: '必看',
  still: true,
  box: [140, 175],
  at: [0.18, 0.2],
  kw: '必看 火 热门 重要 推荐 火焰',
  note: '火焰形模切贴纸，外红内黄，中间白色「必看」',
  params: [pText('text', '文字', '必看')],
  draw: (s) => {
    const c = s.c
    const flame = (k: number, dy: number): void => {
      c.save()
      c.translate(0, dy)
      c.scale(k, k)
      c.beginPath()
      c.moveTo(0, 64)
      c.bezierCurveTo(-42, 64, -58, 30, -52, 2)
      c.bezierCurveTo(-48, -20, -32, -30, -28, -52)
      c.bezierCurveTo(-14, -40, -10, -30, -9, -22)
      c.bezierCurveTo(-4, -48, 10, -62, 6, -84)
      c.bezierCurveTo(32, -62, 48, -36, 42, -12)
      c.bezierCurveTo(50, -16, 54, -24, 54, -32)
      c.bezierCurveTo(64, -8, 62, 40, 0, 64)
      c.closePath()
      c.restore()
    }
    const outer = (): void => flame(1, 0)
    cut(s, outer, { w: 6 })
    outer()
    fill(c, lg(c, 0, 64, 0, -84, '#E5141F', '#FF4A1A', [0.75, '#FF8A00'], '#FFC21A'))
    const inner = (): void => flame(0.58, 26)
    inner()
    fill(c, lg(c, 0, 64, 0, -30, '#FFD84A', '#FFF3B0'))
    gloss(s, outer, -84, -20, 0.3)
    text(s, s.str('text', '必看'), 0, 26, { size: 42, weight: 900, fill: '#FFFFFF', st: [['#9E1010', 8]], sh: ['rgba(120,0,0,0.4)', 6, 3], maxW: 92 })
  }
})

add({
  id: 'pk-talk-coldfact',
  name: '冷知识',
  still: true,
  box: [190, 150],
  at: [0.24, 0.2],
  kw: '冷知识 知识 科普 冰 雪花 小知识',
  note: '冰块质感模切贴纸：通透的蓝色冰面、斜向反光和小气泡，右上角雪花圆标',
  params: [pText('text', '文字', '冷知识')],
  draw: (s) => {
    const c = s.c
    const ice = (): void => rrc(c, -6, 6, 164, 104, 20)
    cut(s, ice, { w: 5.5 })
    ice()
    fill(c, lg(c, -88, -46, 76, 58, '#F2FDFF', '#AEE6FF', '#5FC0F0'))
    rim(s, ice, 'rgba(30,110,170,0.45)', 3, 6)
    rrc(c, -6, 6, 146, 86, 14)
    stroke(c, 'rgba(255,255,255,0.75)', 2)
    c.save()
    ice()
    c.clip()
    c.globalAlpha = 0.85
    c.strokeStyle = '#FFFFFF'
    c.lineCap = 'round'
    c.lineWidth = 6
    c.beginPath()
    c.moveTo(-74, -6)
    c.lineTo(-50, -34)
    c.stroke()
    c.lineWidth = 3
    c.beginPath()
    c.moveTo(-70, 10)
    c.lineTo(-40, -26)
    c.stroke()
    c.globalAlpha = 0.6
    for (const [x, y, r] of [
      [52, 36, 4],
      [62, 24, 2.6],
      [40, 44, 2]
    ]) {
      circ(c, x, y, r)
      stroke(c, '#FFFFFF', 1.4)
    }
    c.restore()
    text(s, s.str('text', '冷知识'), -6, 8, { size: 38, weight: 900, fill: '#0B4F8A', st: [['#FFFFFF', 6]], sp: 2, maxW: 136 })
    // 雪花圆标
    const disc = (): void => circ(c, 70, -44, 24)
    cut(s, disc, { w: 3.5, blur: 6, oy: 2 })
    disc()
    fill(c, rg(c, 64, -50, 2, 26, '#5FC8FF', '#1E7FD6'))
    c.save()
    c.translate(70, -44)
    c.strokeStyle = '#FFFFFF'
    c.lineWidth = 2.6
    c.lineCap = 'round'
    for (let i = 0; i < 6; i += 1) {
      c.save()
      c.rotate((i * PI) / 3)
      c.beginPath()
      c.moveTo(0, 0)
      c.lineTo(0, -15)
      c.moveTo(0, -9)
      c.lineTo(-5, -13)
      c.moveTo(0, -9)
      c.lineTo(5, -13)
      c.stroke()
      c.restore()
    }
    c.restore()
  }
})

add({
  id: 'pk-talk-oneminute',
  name: '1分钟看懂',
  still: true,
  box: [240, 130],
  at: [0.3, 0.18],
  kw: '一分钟 看懂 秒懂 快速 计时 秒表 速览',
  note: '蓝色标签 + 压在左边的秒表（红色扇区表示用时），两行字「1分钟 / 看懂」',
  params: [pText('text', '大字', '1分钟'), pText('text2', '小字', '看懂'), pColor('accent', '颜色', '#2F6BFF')],
  draw: (s) => {
    const c = s.c
    const accent = s.col('accent', '#2F6BFF')
    const label = (): void => rr(c, -44, -34, 160, 68, 16)
    cut(s, label, { w: 5 })
    label()
    fill(c, lg(c, -44, -34, 116, 34, shade(accent, 0.2), shade(accent, -0.18)))
    gloss(s, label, -34, 0, 0.32)
    text(s, s.str('text', '1分钟'), 42, -9, { size: 32, weight: 900, fill: '#FFFFFF', maxW: 116 })
    text(s, s.str('text2', '看懂'), 42, 20, { size: 18, weight: 900, fill: '#FFE14D', sp: 8, maxW: 110 })
    // 秒表
    const cx = -66
    rr(c, cx - 7, -60, 14, 12, 3)
    fill(c, lg(c, 0, -60, 0, -48, '#5A606A', '#24272D'))
    c.save()
    c.translate(cx, 0)
    c.rotate(PI / 4)
    rr(c, -4, -54, 8, 10, 2)
    fill(c, '#24272D')
    c.restore()
    const face = (): void => circ(c, cx, 0, 47)
    cut(s, face, { w: 4.5 })
    face()
    fill(c, rg(c, cx - 12, -14, 4, 50, '#FFFFFF', '#E3E8F0'))
    circ(c, cx, 0, 41)
    stroke(c, accent, 6)
    c.beginPath()
    c.moveTo(cx, 0)
    c.arc(cx, 0, 33, -PI / 2, -PI / 2 + TAU / 6)
    c.closePath()
    fill(c, 'rgba(255,59,59,0.85)')
    c.strokeStyle = '#2A2F3A'
    for (let i = 0; i < 12; i += 1) {
      const a = (i / 12) * TAU
      c.lineWidth = i % 3 === 0 ? 2.4 : 1.4
      c.beginPath()
      c.moveTo(cx + Math.cos(a) * 29, Math.sin(a) * 29)
      c.lineTo(cx + Math.cos(a) * 35, Math.sin(a) * 35)
      c.stroke()
    }
    c.beginPath()
    c.moveTo(cx, 0)
    c.lineTo(cx + Math.cos(-PI / 2 + TAU / 6) * 30, Math.sin(-PI / 2 + TAU / 6) * 30)
    stroke(c, '#C81E1E', 3)
    circ(c, cx, 0, 4.5)
    fill(c, '#1B1D23')
  }
})

add({
  id: 'pk-talk-thrice',
  name: '重要的事说三遍',
  still: true,
  box: [240, 176],
  thumbCy: 4,
  at: [0.5, 0.2],
  kw: '重要 说三遍 强调 对话框 重复',
  note: '蓝、黄、红三个对话框由小到大依次错开，每个都喊「重要！」，下面一行小标题',
  params: [pText('text', '对话框', '重要！'), pText('text2', '标题', '重要的事说三遍')],
  draw: (s) => {
    const c = s.c
    const word = s.str('text', '重要！')
    const items: Array<{ x: number; y: number; w: number; h: number; tx: number; ty: number; col: string; size: number }> = [
      { x: -118, y: -82, w: 92, h: 40, tx: -100, ty: -28, col: '#4F7BFF', size: 19 },
      { x: -68, y: -40, w: 108, h: 46, tx: -48, ty: 20, col: '#FFB020', size: 24 },
      { x: -4, y: 6, w: 122, h: 54, tx: 22, ty: 74, col: '#FF3B5C', size: 30 }
    ]
    items.forEach((b) => {
      const path = (): void => bubble(c, b.x, b.y, b.w, b.h, b.h * 0.34, b.tx, b.ty, 12)
      cut(s, path, { w: 4.5, blur: 8, oy: 3 })
      path()
      fill(c, lg(c, 0, b.y, 0, b.y + b.h, shade(b.col, 0.25), b.col, shade(b.col, -0.15)))
      gloss(s, path, b.y, b.y + b.h * 0.45, 0.3)
      text(s, word, b.x + b.w / 2, b.y + b.h / 2 + 0.5, { size: b.size, weight: 900, fill: '#FFFFFF', st: [[shade(b.col, -0.45), b.size * 0.16]], maxW: b.w - 14 })
    })
    text(s, s.str('text2', '重要的事说三遍'), 0, 90, { size: 19, weight: 900, fill: '#FFFFFF', st: [['#1B1D23', 7]], sh: ['rgba(0,0,0,0.35)', 6, 3], sp: 1, maxW: 220 })
  }
})

add({
  id: 'pk-talk-pinit',
  name: '码住',
  still: true,
  box: [165, 175],
  at: [0.8, 0.26],
  kw: '码住 便利贴 收藏 记下 备忘 图钉',
  note: '黄色便利贴被红图钉钉住，右下角卷起，手写体「码住！」',
  params: [pText('text', '大字', '码住！'), pText('text2', '小字', '先收藏 再细看')],
  draw: (s) => {
    const c = s.c
    c.rotate(rad(4))
    const note = (): void => {
      c.beginPath()
      c.moveTo(-60, -54)
      c.lineTo(60, -54)
      c.lineTo(60, 44)
      c.lineTo(42, 66)
      c.lineTo(-60, 66)
      c.closePath()
    }
    c.save()
    shadow(s, 'rgba(0,0,0,0.35)', 12, 6, 2)
    note()
    fill(c, '#FFE25A')
    c.restore()
    note()
    fill(c, lg(c, 0, -54, 0, 66, '#FFF59A', '#FFE45C', '#FFD43A'))
    c.save()
    note()
    c.clip()
    c.strokeStyle = 'rgba(170,130,0,0.22)'
    c.lineWidth = 1.2
    for (let y = -22; y < 60; y += 15) {
      c.beginPath()
      c.moveTo(-52, y)
      c.lineTo(56, y)
      c.stroke()
    }
    c.restore()
    poly(c, [60, 44, 42, 66, 44, 46])
    fill(c, lg(c, 60, 44, 44, 60, '#F4C21F', '#C99A0A'))
    c.save()
    c.rotate(rad(-6))
    text(s, s.str('text', '码住！'), -2, 2, { size: 40, font: '"LXGW WenKai","KaiTi","STKaiti",serif', weight: 700, fill: '#2B2B2B', maxW: 108 })
    c.restore()
    text(s, s.str('text2', '先收藏 再细看'), 0, 38, { size: 13, weight: 700, fill: '#7A6400', maxW: 104 })
    // 图钉
    c.save()
    shadow(s, 'rgba(0,0,0,0.35)', 4, 5, 3)
    circ(c, 0, -54, 12)
    fill(c, '#D7262E')
    c.restore()
    circ(c, 0, -54, 12)
    fill(c, rg(c, -4, -58, 1, 13, '#FF8A8A', '#E5242C', '#9E1016'))
    c.beginPath()
    c.ellipse(-4, -58, 4, 2.6, -0.6, 0, TAU)
    fill(c, 'rgba(255,255,255,0.75)')
  }
})

add({
  id: 'pk-talk-noad',
  name: '无广告',
  still: true,
  box: [210, 120],
  at: [0.78, 0.13],
  kw: '无广 没有广告 真实 纯分享 自费 不是广告',
  note: '红色禁止圈划掉「AD」，右边深色标签「无广告 · 纯分享」',
  params: [pText('text', '大字', '无广告'), pText('text2', '小字', '纯分享 · 放心看')],
  draw: (s) => {
    const c = s.c
    const tagP = (): void => rr(c, -20, -30, 138, 60, 16)
    cut(s, tagP, { w: 4.5 })
    tagP()
    fill(c, lg(c, 0, -30, 0, 30, '#353944', '#17191F'))
    text(s, s.str('text', '无广告'), 58, -8, { size: 24, weight: 900, fill: '#FFFFFF', sp: 2, maxW: 96 })
    text(s, s.str('text2', '纯分享 · 放心看'), 58, 15, { size: 11.5, weight: 700, fill: '#B8BECA', maxW: 100 })
    const cx = -52
    const disc = (): void => circ(c, cx, 0, 44)
    cut(s, disc, { w: 4.5 })
    disc()
    fill(c, '#FFFFFF')
    text(s, 'AD', cx, 2, { size: 32, font: '"Arial Black","Segoe UI Black",sans-serif', weight: 900, fill: '#1B1D23' })
    circ(c, cx, 0, 36)
    stroke(c, '#E5242C', 9)
    c.beginPath()
    c.moveTo(cx - 25, -25)
    c.lineTo(cx + 25, 25)
    stroke(c, '#E5242C', 9, 'butt')
  }
})

add({
  id: 'pk-talk-megaphone',
  name: '听我说',
  still: true,
  box: [240, 140],
  at: [0.5, 0.2],
  kw: '喇叭 听我说 喊话 大声 通知 宣布',
  note: '红白喇叭朝右喊出声波线，右边黄色爆炸对话框「听我说！」',
  params: [pText('text', '文字', '听我说！')],
  draw: (s) => {
    const c = s.c
    // 喊话框
    c.save()
    c.translate(56, -10)
    const shout = (): void => {
      c.save()
      c.scale(1.4, 1)
      burst(c, 0, 0, 46, 37, 15, 0.1, 0.12, 6)
      c.restore()
    }
    cut(s, shout, { w: 4.5 })
    shout()
    fill(c, lg(c, 0, -46, 0, 46, '#FFF27A', '#FFC928'))
    text(s, s.str('text', '听我说！'), 0, 1, { size: 26, weight: 900, fill: '#1B1D23', maxW: 100 })
    c.restore()
    // 喇叭
    c.save()
    c.translate(-70, 18)
    c.rotate(rad(-16))
    const horn = (): void => {
      c.beginPath()
      rr(c, -44, -13, 22, 26, 6)
      c.moveTo(-26, -11)
      c.lineTo(30, -36)
      c.lineTo(30, 36)
      c.lineTo(-26, 11)
      c.closePath()
      c.moveTo(-14, 8)
      c.lineTo(-6, 8)
      c.lineTo(-6, 32)
      c.lineTo(-14, 32)
      c.closePath()
    }
    cut(s, horn, { w: 4.5 })
    poly(c, [-26, -11, 30, -36, 30, 36, -26, 11])
    fill(c, lg(c, 0, -36, 0, 36, '#FF6B6B', '#E5242C', '#A3121A'))
    poly(c, [-6, -19.5, 6, -24.8, 6, 24.8, -6, 19.5])
    fill(c, '#FFFFFF')
    c.beginPath()
    c.ellipse(30, 0, 8, 36, 0, 0, TAU)
    fill(c, lg(c, 0, -36, 0, 36, '#C81E1E', '#7A0C12'))
    c.beginPath()
    c.ellipse(31, 0, 4.5, 26, 0, 0, TAU)
    fill(c, '#3A0508')
    rr(c, -44, -13, 22, 26, 6)
    fill(c, lg(c, 0, -13, 0, 13, '#4A4F58', '#1B1D22'))
    rr(c, -14, 8, 8, 24, 3)
    fill(c, '#1B1D22')
    c.strokeStyle = '#FFFFFF'
    c.lineWidth = 4
    c.lineCap = 'round'
    for (const a of [-0.55, 0, 0.55]) {
      c.beginPath()
      c.moveTo(44 + Math.cos(a) * 4, Math.sin(a) * 30)
      c.lineTo(44 + Math.cos(a) * 18, Math.sin(a) * 30 + Math.sin(a) * 14)
      c.stroke()
    }
    c.restore()
  }
})
