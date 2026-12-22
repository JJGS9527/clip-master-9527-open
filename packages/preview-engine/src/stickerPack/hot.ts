/**
 * 热门：爆款 / 热搜 / 必看 / 冲榜 / 秒杀这类「热度」标签。
 *
 * 统一调性：火焰红橙 + 金箔，电商爆款感——厚描边、立体字、火苗与金光，动作偏「燃」：窜、跳、炸、冲。
 * 坐标与时间约定见 kit.ts。
 */

import type { StickerAssetDef } from '../stickers'
import * as K from './kit'
import { F, PI, TAU, c01, cut, ease, fill, lg, pColor, pText, pack, rgba, rr, rrc, seg, shade, stroke, text, type PackSpec, type S } from './kit'

export const HOT_STICKERS: StickerAssetDef[] = []
const add = (spec: Omit<PackSpec, 'cat'>): void => {
  HOT_STICKERS.push(pack({ ...spec, cat: 'hot' }))
}

const INK = '#2A0E0A'
const RED = '#FF2A2A'
const FIRE = '#FF5A1F'
const ORANGE = '#FF9A1F'
const GOLDY = '#FFD23A'
const CREAM = '#FFF4DC'
const WINE = '#8A0F12'

/** 一簇火苗（原点在火底，h 高度，ph 相位） */
function fireTongue(s: S, x: number, y: number, h: number, ph = 0, a = 1): void {
  const c = s.c
  const t = s.still ? 0.4 : s.t
  const w = h * 0.42
  const sway = Math.sin(t * 9 + ph) * w * 0.25
  const sq = 1 + Math.sin(t * 13 + ph * 2) * 0.08
  c.save()
  c.globalAlpha *= a
  c.translate(x, y)
  c.scale(1, sq)
  const p = (k: number): void => {
    c.beginPath()
    c.moveTo(0, 0)
    c.bezierCurveTo(-w * k, -h * 0.05 * k, -w * 0.9 * k, -h * 0.55 * k, sway * k, -h * k)
    c.bezierCurveTo(w * 0.9 * k, -h * 0.55 * k, w * k, -h * 0.05 * k, 0, 0)
    c.closePath()
  }
  p(1)
  fill(c, lg(c, 0, -h, 0, 0, rgba(GOLDY, 0.9), FIRE, RED))
  p(0.62)
  fill(c, lg(c, 0, -h * 0.62, 0, 0, '#FFFFFF', GOLDY, ORANGE))
  c.restore()
}

/** 火圈：一圈火苗围着圆（r 半径，n 簇） */
function fireRing(s: S, r: number, n: number, h: number, cy = 0): void {
  for (let i = 0; i < n; i += 1) {
    const a = (i / n) * TAU - PI / 2
    const c = s.c
    c.save()
    c.translate(Math.cos(a) * r, cy + Math.sin(a) * r)
    c.rotate(a + PI / 2)
    fireTongue(s, 0, 0, h * (0.8 + 0.4 * K.rnd(i, 3)), i * 1.7)
    c.restore()
  }
}

/** 热门立体字（白刀模 + 酒红厚度） */
function hotWord(s: S, str: string, x: number, y: number, size: number, face: K.Paint = lg(s.c, 0, y - size / 2, 0, y + size / 2, '#FFFFFF', GOLDY, ORANGE), maxW = 200, family = F.fun): void {
  K.block(s, str, x, y, { size, font: family, weight: 900, fill: face, st: [['#FFFFFF', size * 0.3], [INK, size * 0.14]], sh: ['rgba(0,0,0,0.35)', 8, 4], maxW }, Math.max(2, size * 0.08), WINE, 0.7, 1)
}

/** 红底金边胶囊标签 */
function redPill(s: S, str: string, x: number, y: number, w: number, h: number, size = 15): void {
  const c = s.c
  const p = (): void => rrc(c, x, y, w, h, h / 2)
  cut(s, p, { w: 3 })
  p()
  fill(c, lg(c, 0, y - h / 2, 0, y + h / 2, '#FF5A4A', RED, WINE))
  rrc(c, x, y, w - 5, h - 5, (h - 5) / 2)
  stroke(c, K.gold(c, y - h / 2, y + h / 2), 1.6)
  K.gloss(s, p, y - h / 2, y, 0.35)
  text(s, str, x, y + 0.5, { size, font: F.hei, weight: 900, fill: '#FFF3C4', sp: 2, maxW: w - 16 })
}

/** 落下砸到位的缩放（大 → 1 带一下回弹） */
function slam(s: S, t0: number, dur = 0.22, from = 2.4): number {
  if (s.still) return 1
  const u = seg(s.t, t0, t0 + dur)
  if (u <= 0) return 0
  if (u < 1) return K.lerp(from, 1, ease.in3(u))
  return 1 - Math.sin(seg(s.t, t0 + dur, t0 + dur + 0.25) * PI) * 0.07
}

add({
  id: 'pk-hot-fire-badge',
  name: '火爆',
  box: [200, 210],
  at: [0.8, 0.22],
  kw: '火爆 火 热门 爆火 很火 火了 热度 燃 hot',
  note: '金边圆徽章弹出，一圈火苗沿着徽章边缘窜起、不停跳动，中间立体字「火爆」被热浪顶得轻轻颤，周围火星往上飘',
  params: [pText('text', '文字', '火爆'), pColor('accent', '徽章色', RED)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', RED)
    const e = s.still ? 1 : ease.back(s.in(0.4), 2)
    const fe = s.still ? 1 : ease.out3(seg(t, 0.25, 0.7))
    c.save()
    c.translate(0, 12)
    K.scaleAt(c, 0, 0, Math.max(0.001, e))
    if (fe > 0) {
      c.save()
      c.scale(fe, fe)
      fireRing(s, 58, 14, 34)
      c.restore()
    }
    const disc = (): void => K.circ(c, 0, 0, 62)
    cut(s, disc, { w: 5 })
    disc()
    fill(c, K.gold(c, -62, 62))
    K.circ(c, 0, 0, 54)
    fill(c, K.rg(c, -14, -18, 4, 64, shade(col, 0.4), col, shade(col, -0.45)))
    K.circ(c, 0, 0, 48)
    stroke(c, rgba('#FFE7A0', 0.7), 1.4)
    K.gloss(s, disc, -62, -10, 0.3)
    const jit = s.still ? 0 : K.noise(t * 18, 2) * 1.2
    hotWord(s, s.str('text', '火爆'), jit, 2, 38, undefined, 96)
    c.restore()
    if (!s.still) {
      for (let i = 0; i < 6; i += 1) {
        const u = (t * 0.7 + i / 6) % 1
        c.save()
        c.globalAlpha *= Math.sin(u * PI)
        K.circ(c, (K.rnd(i, 5) - 0.5) * 120 + Math.sin(u * 6 + i) * 6, -40 - u * 60, 2.4 * (1 - u) + 0.8)
        fill(c, i % 2 ? GOLDY : ORANGE)
        c.restore()
      }
    }
  }
})

add({
  id: 'pk-hot-search-top',
  name: '热搜第一',
  box: [260, 120],
  at: [0.5, 0.14],
  kw: '热搜 热搜第一 上热搜 榜首 第一名 微博热搜 爆 话题',
  note: '白色热搜条从右侧滑入，左边金色「1」号位弹出，右端红色「爆」角标砸下来并一跳一跳，热度数值从 0 涨到 999万，条面扫过一道光',
  params: [pText('text', '话题', '这条视频上热搜了'), pText('text2', '热度', '999万'), pColor('accent', '角标色', RED)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', RED)
    const e = s.still ? 1 : ease.out3(s.in(0.45))
    c.save()
    c.translate((1 - e) * 200, 0)
    c.globalAlpha *= c01(e * 2)
    const bar = (): void => rrc(c, 0, 0, 236, 56, 14)
    cut(s, bar, { w: 4.5 })
    bar()
    fill(c, lg(c, 0, -28, 0, 28, '#FFFFFF', '#FFF1EA'))
    K.glint(s, bar, s.still ? -1 : seg(s.ph(2.4, 0.3), 0, 0.35), 130, 14, 0.8)
    text(s, s.str('text', '这条视频上热搜了'), -2, -6, { size: 16, font: F.hei, weight: 900, fill: INK, maxW: 136 })
    const heat = K.countUp(s.str('text2', '999万'), s.still ? 1 : ease.out3(seg(t, 0.4, 1.4)))
    K.circ(c, -60, 15, 3.5)
    fill(c, FIRE)
    text(s, heat, -50, 15.5, { size: 11, font: F.cond, weight: 800, fill: shade(FIRE, -0.1), align: 'left', maxW: 90 })
    c.restore()
    const ne = s.still ? 1 : ease.back(seg(t, 0.3, 0.6), 2.6)
    if (ne > 0) {
      c.save()
      K.scaleAt(c, -96, 0, Math.max(0.001, ne))
      const sq = (): void => rrc(c, -96, 0, 42, 42, 10)
      cut(s, sq, { w: 3 })
      sq()
      fill(c, K.gold(c, -21, 21))
      text(s, '1', -96, 2, { size: 30, font: F.black, weight: 900, fill: WINE, maxW: 30 })
      c.restore()
    }
    const sc = slam(s, 0.65, 0.2, 2.6)
    if (sc > 0) {
      const hop = s.still ? 0 : Math.abs(Math.sin(Math.max(0, t - 1) * 4)) * -4
      c.save()
      c.translate(102, -22 + hop)
      c.scale(sc, sc)
      c.rotate(0.12)
      const tg = (): void => rrc(c, 0, 0, 34, 28, 7)
      cut(s, tg, { w: 3 })
      tg()
      fill(c, lg(c, 0, -14, 0, 14, shade(col, 0.3), col, shade(col, -0.3)))
      text(s, '爆', 0, 1, { size: 19, font: F.hei, weight: 900, fill: '#FFFFFF', maxW: 28 })
      c.restore()
    }
  }
})

add({
  id: 'pk-hot-must-see',
  name: '必看',
  box: [220, 180],
  at: [0.22, 0.2],
  kw: '必看 一定要看 强烈推荐 重点 不看后悔 必须看 推荐',
  note: '红色爆炸框从天而降「砸」到位，画面一震、冲击环扩散，框上立体大字「必看！」，框后集中线一格格跳，右上角小眼睛图标眨眼',
  params: [pText('text', '文字', '必看！'), pColor('accent', '框色', RED)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', RED)
    const sc = slam(s, 0.1, 0.22, 2.8)
    if (sc <= 0) return
    const amp = s.still ? 0 : 5 * (1 - seg(t, 0.32, 0.8))
    c.save()
    c.translate(K.noise(t * 30, 1) * amp, K.noise(t * 30, 2) * amp)
    c.scale(sc, sc)
    const step = s.still ? 0 : Math.floor(t / 0.1)
    c.save()
    c.globalAlpha *= 0.8
    K.rays(c, 0, 0, 64, 106, 22, step * 0.1, 0.4, 3 + (step % 3))
    fill(c, GOLDY)
    c.restore()
    const p = (): void => K.burst(c, 0, 0, 82, 60, 12, 0.1, 0.16, 7)
    cut(s, p, { w: 6 })
    p()
    fill(c, K.rg(c, -14, -18, 6, 90, shade(col, 0.4), col, shade(col, -0.4)))
    K.halftone(s, p, rgba(WINE, 0.35), 7, 2, 0.5, -82, -64, 82, 64)
    K.gloss(s, p, -64, -10, 0.3)
    c.save()
    c.rotate(-0.08)
    hotWord(s, s.str('text', '必看！'), 0, 4, 44, undefined, 140)
    c.restore()
    c.restore()
    K.ring(s, 0, 0, 0.32, 40, 120, '#FFFFFF', 7, 0.45)
    const blink = s.still ? 1 : Math.abs(Math.cos(Math.max(0, t - 0.6) * 1.6)) > 0.08 ? 1 : 0.15
    c.save()
    c.translate(76, -58)
    const eye = (): void => K.ell(c, 0, 0, 18, 12)
    cut(s, eye, { w: 3 })
    K.ell(c, 0, 0, 18, 12 * blink)
    fill(c, '#FFFFFF')
    K.circ(c, 2, 0, 7 * blink)
    fill(c, INK)
    c.restore()
  }
})

add({
  id: 'pk-hot-top1',
  name: 'TOP1',
  box: [200, 220],
  at: [0.8, 0.2],
  kw: 'TOP1 第一 冠军 榜首 No.1 排名第一 销冠 最强',
  note: '金色月桂花环从两侧合拢，中间「TOP」与巨大的金属「1」弹出，数字上一道光反复扫过，下方红缎带「全网第一」，周围金星闪',
  params: [pText('text', '缎带字', '全网第一'), pColor('accent', '缎带色', RED)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', RED)
    const we = s.still ? 1 : ease.out3(seg(t, 0, 0.55))
    for (const d of [-1, 1]) {
      for (let i = 0; i < 7; i += 1) {
        const k = i / 6
        if (k > we) continue
        const a = PI / 2 - d * (0.35 + k * 2.1)
        c.save()
        c.translate(Math.cos(a) * 64, -6 + Math.sin(a) * 70)
        c.rotate(a - d * 0.45)
        K.ell(c, 0, 0, 7, 15)
        fill(c, K.gold(c, -15, 15))
        stroke(c, rgba('#6E4A12', 0.7), 1.2)
        c.restore()
      }
    }
    const ne = s.still ? 1 : ease.back(seg(t, 0.35, 0.7), 2.4)
    if (ne > 0) {
      c.save()
      K.scaleAt(c, 0, 0, Math.max(0.001, ne))
      text(s, 'TOP', 0, -50, { size: 18, font: F.black, weight: 900, fill: K.gold(c, -60, -40), st: [[INK, 4]], sp: 3, maxW: 80 })
      text(s, '1', 0, 6, { size: 96, font: F.black, weight: 900, fill: K.gold(c, -40, 52), st: [['#FFFFFF', 12], [INK, 6]], sh: ['rgba(0,0,0,0.4)', 10, 5], maxW: 90 })
      const u = s.still ? -1 : seg(s.ph(2, 0.2), 0, 0.4)
      if (u > 0) {
        const sx = K.lerp(-50, 50, u)
        text(s, '1', 0, 6, { size: 96, font: F.black, weight: 900, fill: lg(c, sx - 16, -40, sx + 16, 50, 'rgba(255,255,255,0)', 'rgba(255,255,255,0.9)', 'rgba(255,255,255,0)'), maxW: 90 })
      }
      c.restore()
    }
    const be = s.still ? 1 : ease.back(seg(t, 0.6, 0.9), 2)
    if (be > 0) {
      c.save()
      K.scaleAt(c, 0, 78, Math.max(0.001, be), 1)
      for (const d of [-1, 1]) {
        K.poly(c, [d * 62, 70, d * 92, 70, d * 82, 84, d * 92, 98, d * 62, 98])
        fill(c, shade(col, -0.35))
      }
      const rib = (): void => rrc(c, 0, 80, 140, 30, 4)
      cut(s, rib, { w: 3 })
      rib()
      fill(c, lg(c, 0, 65, 0, 95, shade(col, 0.3), col, shade(col, -0.2)))
      text(s, s.str('text', '全网第一'), 0, 80.5, { size: 16, font: F.hei, weight: 900, fill: '#FFF3C4', sp: 4, maxW: 124 })
      c.restore()
    }
    K.twinkle(s, 70, -70, 7, GOLDY, 1.2, 0)
    K.twinkle(s, -74, -50, 5, '#FFFFFF', 1.5, 0.5)
    K.twinkle(s, 60, 40, 5, GOLDY, 1.1, 0.8)
  }
})

add({
  id: 'pk-hot-soaring',
  name: '飙升',
  box: [230, 210],
  at: [0.78, 0.3],
  kw: '飙升 上涨 暴涨 涨粉 增长 冲 起飞 热度上升 数据',
  note: '折线一路往右上猛冲、末端箭头拖着火焰尾巴冲出图表框，箭头每冲一下线下面积变亮，右上弹出「飙升」与「↑ 300%」',
  params: [pText('text', '文字', '飙升'), pText('text2', '数值', '↑ 300%'), pColor('accent', '线色', FIRE)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', FIRE)
    const pts: K.Pt[] = [[-90, 60], [-58, 46], [-34, 54], [-6, 20], [18, 30], [46, -16], [78, -64]]
    const u = s.still ? 1 : ease.io2(seg(t, 0.15, 1.1))
    const card = (): void => rrc(c, -6, 4, 210, 150, 16)
    cut(s, card, { w: 4.5 })
    card()
    fill(c, lg(c, 0, -71, 0, 79, '#3A1410', '#1E0A08'))
    for (let i = 1; i < 4; i += 1) {
      c.beginPath()
      c.moveTo(-100, -71 + i * 37)
      c.lineTo(88, -71 + i * 37)
      stroke(c, rgba('#FFFFFF', 0.08), 1)
    }
    K.trim(c, pts, u)
    stroke(c, '#FFFFFF', 8)
    K.trim(c, pts, u)
    stroke(c, lg(c, -90, 0, 80, 0, GOLDY, col, RED), 4.5)
    const tip = K.along(pts, Math.max(0.001, u))
    // 面积
    c.save()
    c.globalAlpha *= 0.35
    c.beginPath()
    c.moveTo(pts[0][0], 70)
    for (const p of pts) if (p[0] <= tip.x) c.lineTo(p[0], p[1])
    c.lineTo(tip.x, tip.y)
    c.lineTo(tip.x, 70)
    c.closePath()
    fill(c, lg(c, 0, -60, 0, 70, col, rgba(col, 0)))
    c.restore()
    // 箭头 + 火焰
    c.save()
    c.translate(tip.x, tip.y)
    c.rotate(tip.a)
    c.save()
    c.rotate(-PI / 2)
    fireTongue(s, 0, -2, 30, 1)
    c.restore()
    cut(s, () => K.poly(c, [16, 0, -6, -12, -2, 0, -6, 12]), { w: 2.5, blur: 4, oy: 2 })
    K.poly(c, [16, 0, -6, -12, -2, 0, -6, 12])
    fill(c, K.gold(c, -12, 12))
    c.restore()
    const te = s.still ? 1 : ease.back(seg(t, 1.0, 1.3), 2.4)
    if (te > 0) {
      c.save()
      K.scaleAt(c, -40, -40, Math.max(0.001, te))
      hotWord(s, s.str('text', '飙升'), -40, -44, 34, undefined, 110)
      text(s, s.str('text2', '↑ 300%'), -40, -12, { size: 15, font: F.cond, weight: 800, fill: GOLDY, maxW: 90 })
      c.restore()
    }
  }
})

add({
  id: 'pk-hot-viral',
  name: '刷屏',
  box: [240, 210],
  at: [0.5, 0.3],
  kw: '刷屏 疯传 转发 病毒式传播 朋友圈 刷爆 出圈 全网',
  note: '一张视频卡片被「复制」出一张又一张，像扑克一样呈扇形甩开铺满，每张卡上一个红色播放键，最后中间盖一枚「刷屏了」立体字',
  params: [pText('text', '文字', '刷屏了'), pColor('accent', '卡片色', RED)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', RED)
    const N = 7
    for (let i = 0; i < N; i += 1) {
      const k = i - (N - 1) / 2
      const u = s.still ? 1 : ease.back(seg(t, 0.1 + Math.abs(k) * 0.09, 0.45 + Math.abs(k) * 0.09), 1.8)
      if (u <= 0) continue
      c.save()
      c.translate(k * 26 * u, 30 + Math.abs(k) * 6 * u)
      c.rotate(k * 0.16 * u)
      const cd = (): void => rrc(c, 0, -34, 74, 100, 10)
      cut(s, cd, { w: 3, blur: 6, oy: 3 })
      cd()
      fill(c, '#FFFFFF')
      rr(c, -31, -78, 62, 50, 6)
      fill(c, lg(c, 0, -78, 0, -28, shade(col, 0.4), shade(col, -0.2)))
      K.poly(c, [-7, -62, -7, -44, 9, -53])
      fill(c, '#FFFFFF')
      rr(c, -31, -20, 46, 5, 2.5)
      fill(c, rgba(INK, 0.25))
      rr(c, -31, -10, 32, 5, 2.5)
      fill(c, rgba(INK, 0.15))
      K.heart(c, 22, 6, 5)
      fill(c, col)
      c.restore()
    }
    const sc = slam(s, 0.85, 0.2, 2.4)
    if (sc > 0) {
      c.save()
      c.translate(0, 68)
      c.scale(sc, sc)
      c.rotate(-0.06)
      hotWord(s, s.str('text', '刷屏了'), 0, 0, 40, undefined, 200)
      c.restore()
      K.ring(s, 0, 68, 1.05, 30, 120, '#FFFFFF', 6, 0.45)
    }
  }
})

add({
  id: 'pk-hot-new-burst',
  name: 'NEW 上新',
  box: [190, 190],
  at: [0.84, 0.16],
  kw: 'NEW 上新 新品 新款 首发 新上市 最新 尝鲜',
  note: '锯齿爆炸星缓慢自转，外圈一层金色虚线反向转，中间「NEW」立体字和下方「上新」小字，每隔一会儿整颗星「啵」地鼓一下并迸出星点',
  params: [pText('text', '英文', 'NEW'), pText('text2', '中文', '上新'), pColor('accent', '星色', FIRE)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', FIRE)
    const e = s.still ? 1 : ease.back(s.in(0.4), 2.2)
    const cyc = Math.max(0, t - 0.8) % 1.8
    const pump = s.still || t < 0.8 ? 0 : Math.sin(c01(cyc / 0.3) * PI) * 0.1
    c.save()
    c.scale(e * (1 + pump), e * (1 + pump))
    c.save()
    c.rotate(s.still ? 0 : -t * 0.5)
    c.setLineDash([3, 6])
    K.circ(c, 0, 0, 84)
    stroke(c, K.gold(c, -84, 84), 2.4)
    c.restore()
    c.save()
    c.rotate(s.still ? 0.1 : t * 0.3)
    const p = (): void => K.star(c, 0, 0, 78, 62, 20)
    cut(s, p, { w: 5 })
    p()
    fill(c, K.rg(c, -12, -16, 4, 84, shade(col, 0.45), col, shade(col, -0.35)))
    K.star(c, 0, 0, 66, 54, 20)
    stroke(c, rgba('#FFFFFF', 0.6), 1.6)
    c.restore()
    K.gloss(s, () => K.circ(c, 0, 0, 62), -62, -10, 0.25)
    hotWord(s, s.str('text', 'NEW'), 0, -6, 38, undefined, 110, F.black)
    text(s, s.str('text2', '上新'), 0, 28, { size: 15, font: F.hei, weight: 900, fill: '#FFF3C4', sp: 6, maxW: 80 })
    c.restore()
    if (!s.still && t > 0.8) K.sparks(s, { n: 10, t0: 0.8 + Math.floor((t - 0.8) / 1.8) * 1.8, dur: 0.5, r0: 70, r1: 96, size: 3, colors: [GOLDY, '#FFFFFF'], kind: 'star', seed: 4 })
  }
})

add({
  id: 'pk-hot-limited',
  name: '限时',
  box: [220, 200],
  at: [0.2, 0.26],
  kw: '限时 倒计时 抢购 截止 最后机会 限时优惠 赶紧 手慢无',
  note: '红色秒表弹出，外圈进度环一格格被吃掉、秒针咔咔走，表冠上的按钮随每一秒按下一下，表盘显示倒计时数字，旁边斜贴黄条「限时」',
  params: [pText('text', '标签', '限时'), pText('text2', '起始秒', '10'), pColor('accent', '表壳色', RED)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', RED)
    const e = s.still ? 1 : ease.back(s.in(0.4), 1.8)
    const total = Math.max(1, Number(s.str('text2', '10')) || 10)
    const el = s.still ? total * 0.35 : Math.max(0, t - 0.4)
    const left = Math.max(0, total - Math.floor(el))
    const frac = s.still ? 0.65 : c01(1 - el / total)
    const tick = s.still ? 0 : Math.max(0, 1 - (el % 1) / 0.12)
    c.save()
    c.translate(-14, 10)
    K.scaleAt(c, 0, 0, Math.max(0.001, e))
    rr(c, -10, -82 + tick * 3, 20, 14, 4)
    fill(c, K.chrome(c, -82, -68))
    rr(c, -6, -72, 12, 10, 2)
    fill(c, '#5A606C')
    c.save()
    c.translate(48, -50)
    c.rotate(0.8)
    rr(c, -6, -8 + tick * 2, 12, 12, 3)
    fill(c, K.chrome(c, -8, 4))
    c.restore()
    const body = (): void => K.circ(c, 0, 0, 66)
    cut(s, body, { w: 5 })
    body()
    fill(c, K.rg(c, -16, -20, 6, 70, shade(col, 0.4), col, shade(col, -0.4)))
    K.circ(c, 0, 0, 52)
    fill(c, '#FFFFFF')
    c.beginPath()
    c.arc(0, 0, 46, -PI / 2, -PI / 2 + TAU * frac)
    stroke(c, frac < 0.3 ? RED : FIRE, 7, 'butt')
    for (let i = 0; i < 12; i += 1) {
      const a = (i / 12) * TAU
      c.beginPath()
      c.moveTo(Math.cos(a) * 37, Math.sin(a) * 37)
      c.lineTo(Math.cos(a) * 33, Math.sin(a) * 33)
      stroke(c, rgba(INK, 0.5), 1.6)
    }
    text(s, String(left).padStart(2, '0'), 0, 6, { size: 32, font: F.cond, weight: 800, fill: left <= 3 ? RED : INK, maxW: 60 })
    text(s, 'SEC', 0, -18, { size: 8, font: F.mono, weight: 700, fill: rgba(INK, 0.6) })
    const sa = -PI / 2 + Math.floor(el) * (TAU / 12)
    c.beginPath()
    c.moveTo(0, 0)
    c.lineTo(Math.cos(sa) * 30, Math.sin(sa) * 30)
    stroke(c, RED, 2)
    K.circ(c, 0, 0, 3)
    fill(c, INK)
    K.gloss(s, body, -66, -20, 0.3)
    c.restore()
    const le = s.still ? 1 : ease.back(seg(t, 0.3, 0.6), 2)
    if (le > 0) {
      c.save()
      c.translate(60, 54)
      c.rotate(-0.18)
      c.scale(le, le)
      const bar = (): void => rrc(c, 0, 0, 82, 34, 5)
      cut(s, bar, { w: 3 })
      bar()
      fill(c, GOLDY)
      K.stripes(s, bar, rgba(INK, 0), rgba(INK, 0.12), 9, -0.8)
      text(s, s.str('text', '限时'), 0, 1, { size: 20, font: F.hei, weight: 900, fill: WINE, sp: 4, maxW: 70 })
      c.restore()
    }
  }
})

add({
  id: 'pk-hot-price-tag',
  name: '爆款价签',
  box: [230, 200],
  at: [0.76, 0.6],
  kw: '爆款 价签 价格 吊牌 特价 优惠 折扣 到手价 划算 ￥',
  note: '红色吊牌挂在绳上荡进来、左右摆几下停住，原价被一道斜线划掉，下面金色到手价从 0 数上来，牌角贴着「爆款」火焰小标',
  params: [pText('text', '到手价', '¥99'), pText('text2', '原价', '¥299'), pColor('accent', '吊牌色', RED)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', RED)
    const sw = s.still ? -0.12 : -0.12 + Math.sin(t * 4.5) * 0.5 * Math.exp(-t * 1.6)
    const e = s.still ? 1 : ease.out3(s.in(0.35))
    c.save()
    c.translate(-80, -66 + (1 - e) * -60)
    c.beginPath()
    c.moveTo(0, 0)
    c.quadraticCurveTo(10, 14, 20 + Math.sin(sw) * 20, 26)
    stroke(c, '#FFFFFF', 2)
    c.rotate(sw * 0.6 + 0.08)
    c.translate(80, 58)
    const tg = (): void => K.tag(c, 0, 0, 170, 96, 14)
    cut(s, tg, { w: 5 })
    tg()
    fill(c, lg(c, 0, -48, 0, 48, shade(col, 0.35), col, shade(col, -0.3)))
    K.circ(c, -66, 0, 7)
    fill(c, '#FFFFFF')
    K.circ(c, -66, 0, 7)
    stroke(c, K.gold(c, -7, 7), 2)
    K.gloss(s, tg, -48, -6, 0.3)
    const old = s.str('text2', '¥299')
    text(s, old, 14, -24, { size: 16, font: F.cond, weight: 700, fill: rgba('#FFFFFF', 0.75), maxW: 90 })
    const ow = Math.min(90, K.measure(s, old, 16, F.cond, 700))
    const strike = s.still ? 1 : seg(t, 0.6, 0.85)
    c.beginPath()
    c.moveTo(14 - ow / 2 - 4, -20)
    c.lineTo(14 - ow / 2 - 4 + (ow + 8) * strike, -28)
    stroke(c, GOLDY, 2.6)
    const nu = s.still ? 1 : ease.out3(seg(t, 0.75, 1.4))
    text(s, K.countUp(s.str('text', '¥99'), nu), 14, 14, { size: 44, font: F.black, weight: 900, fill: K.gold(c, -8, 36), st: [[WINE, 5]], sh: ['rgba(0,0,0,0.3)', 6, 3], maxW: 120 })
    c.restore()
    const be = s.still ? 1 : ease.back(seg(t, 1.0, 1.3), 2.6)
    if (be > 0) {
      c.save()
      c.translate(76, -50)
      c.rotate(0.2)
      c.scale(be, be)
      fireTongue(s, 0, 10, 34, 2, 0.95)
      redPill(s, '爆款', 0, 12, 56, 24, 13)
      c.restore()
    }
  }
})

add({
  id: 'pk-hot-views',
  name: '播放量破10万',
  box: [250, 130],
  at: [0.5, 0.86],
  kw: '播放量 10万+ 10w+ 浏览量 破万 数据 爆了 阅读量 观看',
  note: '深色胶囊里，红色播放键脉冲一下，数字滚轮一位位往上翻、从 0 跑到 100000+，到点时整条闪金光、右侧弹出火苗「破10万」',
  params: [pText('text', '数字', '100000+'), pText('text2', '徽标', '破10万'), pColor('accent', '播放键色', RED)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', RED)
    const e = s.still ? 1 : ease.back(s.in(0.4), 1.6)
    const nu = s.still ? 1 : ease.out3(seg(t, 0.3, 1.6))
    const done = nu >= 1
    c.save()
    c.translate(-20, 0)
    K.scaleAt(c, 0, 0, Math.max(0.001, e))
    const bar = (): void => rrc(c, 0, 0, 200, 62, 31)
    cut(s, bar, { w: 4.5 })
    bar()
    fill(c, lg(c, 0, -31, 0, 31, '#3A2220', '#1A0E0C'))
    if (done) {
      c.save()
      c.globalAlpha *= s.still ? 0.6 : 0.4 + 0.3 * Math.sin(t * 5)
      bar()
      stroke(c, K.gold(c, -31, 31), 3)
      c.restore()
    }
    const pulse = s.still ? 0 : Math.max(0, Math.sin(t * 4)) * 0.08
    c.save()
    K.scaleAt(c, -70, 0, 1 + pulse)
    K.circ(c, -70, 0, 22)
    fill(c, K.rg(c, -76, -6, 2, 24, shade(col, 0.4), col, shade(col, -0.3)))
    K.poly(c, [-77, -10, -77, 10, -59, 0])
    fill(c, '#FFFFFF')
    c.restore()
    const str = s.str('text', '100000+')
    const m = str.match(/^(\D*)(\d+)(.*)$/)
    const digits = m ? m[2] : str
    const n = digits.length
    const W = 15
    const x0 = 22 - ((n - 1) * W) / 2
    for (let i = 0; i < n; i += 1) {
      const target = Number(digits[i]) || 0
      const roll = s.still ? target : (target + 10 * (n - i)) * nu
      const cur = roll % 10
      const base = Math.floor(cur)
      const fr = cur - base
      const x = x0 + i * W
      c.save()
      rr(c, x - 7, -16, 14, 32, 3)
      c.clip()
      for (const [d, off] of [[base, 0], [(base + 1) % 10, 1]] as const) {
        text(s, String(d), x, (off - fr) * 26, { size: 24, font: F.cond, weight: 800, fill: done ? K.gold(c, -14, 14) : '#FFFFFF', maxW: 14 })
      }
      c.restore()
    }
    text(s, m ? m[3] : '', x0 + n * W - 2, 0, { size: 20, font: F.cond, weight: 800, fill: GOLDY, align: 'left', maxW: 20 })
    c.restore()
    const be = s.still ? 1 : ease.back(seg(t, 1.6, 1.9), 2.6)
    if (be > 0) {
      c.save()
      c.translate(98, -24)
      c.rotate(0.15)
      c.scale(be, be)
      fireTongue(s, 0, 4, 30, 0.5)
      redPill(s, s.str('text2', '破10万'), 0, 8, 64, 24, 12)
      c.restore()
      if (!s.still) K.sparks(s, { n: 10, x: 60, t0: 1.6, dur: 0.6, r0: 20, r1: 90, size: 3, colors: [GOLDY, '#FFFFFF'], kind: 'star', seed: 8 })
    }
  }
})

add({
  id: 'pk-hot-thermometer',
  name: '热度爆表',
  box: [200, 230],
  at: [0.2, 0.5],
  kw: '热度 爆表 温度计 沸腾 升温 太热了 热度飙升 火热',
  note: '玻璃温度计里红色液柱一路往上涨，刻度从「温」「热」到「爆」逐个点亮，涨到顶时管顶「噗」地冒出火苗和蒸汽，温度计被烧得抖起来',
  params: [pText('text', '文字', '热度爆表'), pColor('accent', '液柱色', RED)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', RED)
    const e = s.still ? 1 : ease.back(s.in(0.35), 1.6)
    const lvl = s.still ? 1 : ease.in2(seg(t, 0.3, 1.4))
    const boil = lvl >= 1
    const amp = boil && !s.still ? 1.6 : 0
    const top = -90
    const bot = 38
    c.save()
    c.translate(-26 + K.noise(t * 30, 3) * amp, 0)
    K.scaleAt(c, 0, bot, Math.max(0.001, e))
    if (boil) {
      fireTongue(s, 0, top - 2, 40, 0)
      if (!s.still) {
        for (let i = 0; i < 3; i += 1) {
          const u = (t * 0.8 + i / 3) % 1
          c.save()
          c.globalAlpha *= (1 - u) * 0.7
          K.circ(c, Math.sin(u * 6 + i) * 10, top - 40 - u * 40, 6 + u * 8)
          fill(c, '#FFFFFF')
          c.restore()
        }
      }
    }
    const tube = (): void => {
      c.beginPath()
      K.rrSub(c, -14, top, 28, bot - top, 14)
      c.moveTo(26, bot + 18)
      c.arc(0, bot + 18, 26, 0, TAU)
    }
    cut(s, tube, { w: 5 })
    tube()
    fill(c, lg(c, -26, 0, 26, 0, '#E6ECF4', '#FFFFFF', '#CBD3DE'))
    const ly = K.lerp(bot, top + 10, lvl)
    rr(c, -7, ly, 14, bot - ly + 10, 7)
    fill(c, lg(c, -7, 0, 7, 0, shade(col, -0.25), shade(col, 0.35), col))
    K.circ(c, 0, bot + 18, 19)
    fill(c, K.rg(c, -6, bot + 12, 2, 20, shade(col, 0.5), col, shade(col, -0.3)))
    rr(c, -9, top + 10, 4, bot - top - 30, 2)
    fill(c, rgba('#FFFFFF', 0.7))
    const marks = ['温', '热', '爆']
    marks.forEach((m, i) => {
      const y = K.lerp(bot - 20, top + 20, i / 2)
      const on = s.still || ly <= y + 4
      c.beginPath()
      c.moveTo(16, y)
      c.lineTo(26, y)
      stroke(c, '#FFFFFF', 2.4)
      c.save()
      if (on) K.scaleAt(c, 44, y, 1 + (i === 2 && boil && !s.still ? Math.sin(t * 8) * 0.06 : 0))
      const b = (): void => K.circ(c, 44, y, 14)
      cut(s, b, { w: 2.5, blur: 4, oy: 2 })
      b()
      fill(c, on ? [ORANGE, FIRE, RED][i] : '#5A4A48')
      text(s, m, 44, y + 1, { size: 14, font: F.hei, weight: 900, fill: on ? '#FFFFFF' : '#9A8A88' })
      c.restore()
    })
    c.restore()
    const te = s.still ? 1 : ease.back(seg(t, 1.4, 1.7), 2.2)
    if (te > 0) {
      c.save()
      K.scaleAt(c, 0, 100, Math.max(0.001, te))
      hotWord(s, s.str('text', '热度爆表'), 0, 100, 26, undefined, 180)
      c.restore()
    }
  }
})

add({
  id: 'pk-hot-bomb',
  name: '炸裂',
  box: [240, 220],
  at: [0.5, 0.4],
  kw: '炸裂 爆炸 炸了 震撼 太炸了 惊艳 BOOM 燃爆',
  note: '黑色圆炸弹抖着出场，引信火花「滋滋」一路烧短，烧到底「轰」地炸开：白闪、火球翻滚、碎片四射，烟团里蹦出立体字「炸裂」',
  params: [pText('text', '文字', '炸裂'), pColor('accent', '火球色', FIRE)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', FIRE)
    const hit = 1.05
    const boom = s.still || t >= hit
    if (!boom) {
      const e = ease.back(s.in(0.3), 1.8)
      const burn = seg(t, 0.25, hit)
      const amp = 1 + burn * 2.5
      c.save()
      c.translate(K.noise(t * 25, 1) * amp, 10 + K.noise(t * 25, 2) * amp)
      K.scaleAt(c, 0, 0, Math.max(0.001, e))
      const fuse: K.Pt[] = K.bez([18, -52], [30, -76], [56, -70], [60, -96], 20)
      K.trim(c, fuse, 1 - burn)
      stroke(c, '#C9A26A', 4)
      const tip = K.along(fuse, Math.max(0.001, 1 - burn))
      K.sparks(s, { n: 8, x: tip.x, y: tip.y, t0: t - 0.02, dur: 0.18, r0: 2, r1: 18, size: 2.4, colors: [GOLDY, '#FFFFFF', ORANGE], kind: 'line', seed: Math.floor(t * 20) })
      K.circ(c, tip.x, tip.y, 4)
      fill(c, '#FFFFFF')
      rr(c, 6, -58, 22, 14, 3)
      fill(c, '#5A606C')
      const ball = (): void => K.circ(c, 0, 0, 52)
      cut(s, ball, { w: 5 })
      ball()
      fill(c, K.rg(c, -18, -18, 4, 56, '#5A606C', '#22252C', '#0C0D10'))
      K.ell(c, -18, -20, 12, 7, -0.6)
      fill(c, rgba('#FFFFFF', 0.4))
      c.restore()
      return
    }
    const u = s.still ? 0.6 : seg(t, hit, hit + 1.2)
    const fu = s.still ? 1 : seg(t, hit, hit + 0.25)
    if (fu < 1) {
      c.save()
      c.globalAlpha *= 1 - fu
      K.circ(c, 0, 0, K.lerp(30, 160, ease.out3(fu)))
      fill(c, '#FFFFFF')
      c.restore()
    }
    const r = K.lerp(30, 86, ease.out3(c01(u * 2)))
    for (let i = 0; i < 9; i += 1) {
      const a = (i / 9) * TAU + 0.3
      const d = r * 0.55
      const rr0 = r * (0.42 + K.rnd(i, 7) * 0.2) * (s.still ? 1 : 1 - seg(u, 0.7, 1) * 0.4)
      const x = Math.cos(a) * d
      const y = Math.sin(a) * d * 0.85 - u * 10
      K.circ(c, x, y, rr0)
      fill(c, K.rg(c, x, y - rr0 * 0.3, 0, rr0, i % 2 ? GOLDY : ORANGE, col, shade(RED, -0.2)))
    }
    K.circ(c, 0, -4, r * 0.5)
    fill(c, K.rg(c, 0, -4, 0, r * 0.5, '#FFFFFF', GOLDY))
    K.sparks(s, { n: 16, t0: hit, dur: 0.8, r0: 30, r1: 120, size: 4, colors: ['#22252C', GOLDY, '#FFFFFF', col], kind: 'line', seed: 12 })
    K.ring(s, 0, 0, hit, 40, 130, '#FFFFFF', 8, 0.45)
    const sc = slam(s, hit + 0.12, 0.2, 2.6)
    if (sc > 0) {
      c.save()
      c.scale(sc, sc)
      c.rotate(-0.08 + (s.still ? 0 : Math.sin(t * 6) * 0.03))
      hotWord(s, s.str('text', '炸裂'), 0, 4, 52, undefined, 170)
      c.restore()
    }
  }
})

add({
  id: 'pk-hot-chart-rocket',
  name: '冲榜',
  box: [220, 240],
  at: [0.8, 0.5],
  kw: '冲榜 冲刺 上榜 排名上升 火箭 起飞 冲啊 打榜 逆袭',
  note: '小火箭从下方点火升空，尾焰喷出、烟团往两边散，旁边的排名数字随着高度从 99 一路往上刷到 1，冲顶瞬间爆出金星，「冲榜」字从下方弹起',
  params: [pText('text', '文字', '冲榜'), pColor('accent', '火箭色', RED)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', RED)
    const u = s.still ? 1 : ease.in2(seg(t, 0.3, 1.5))
    const y = K.lerp(70, -30, u)
    const shake = s.still ? 0 : K.noise(t * 40, 5) * 1.5
    // 烟
    if (!s.still) {
      for (let i = 0; i < 8; i += 1) {
        const k = (t * 1.4 + i / 8) % 1
        const sy = K.lerp(y + 50, 96, k)
        c.save()
        c.globalAlpha *= (1 - k) * 0.7 * c01(t * 3)
        K.circ(c, -40 + (i % 2 ? 1 : -1) * k * 40, sy, 8 + k * 12)
        fill(c, '#F2E8E4')
        c.restore()
      }
    }
    c.save()
    c.translate(-40 + shake, y)
    c.save()
    c.scale(1, -1)
    fireTongue(s, 0, -40, 44 + (s.still ? 0 : Math.sin(t * 20) * 6), 0)
    c.restore()
    for (const d of [-1, 1]) {
      K.poly(c, [d * 12, 18, d * 26, 40, d * 12, 36])
      fill(c, shade(col, -0.2))
    }
    const body = (): void => {
      c.beginPath()
      c.moveTo(0, -48)
      c.bezierCurveTo(18, -30, 16, 10, 12, 38)
      c.lineTo(-12, 38)
      c.bezierCurveTo(-16, 10, -18, -30, 0, -48)
      c.closePath()
    }
    cut(s, body, { w: 4 })
    body()
    fill(c, lg(c, -16, 0, 16, 0, '#C9CFD8', '#FFFFFF', '#AEB6C2'))
    c.save()
    body()
    c.clip()
    rr(c, -20, -50, 40, 20, 0)
    fill(c, col)
    c.restore()
    K.circ(c, 0, -6, 7)
    fill(c, K.rg(c, -2, -8, 1, 8, '#BFEFFF', '#2A6EB8'))
    stroke(c, '#5A606C', 2)
    c.restore()
    const rank = Math.max(1, Math.round(K.lerp(99, 1, u)))
    const top = rank === 1
    c.save()
    c.translate(46, -6)
    const plate = (): void => rrc(c, 0, 0, 74, 52, 12)
    cut(s, plate, { w: 4 })
    plate()
    fill(c, top ? K.gold(c, -26, 26) : lg(c, 0, -26, 0, 26, '#3A2220', '#1A0E0C'))
    text(s, 'NO.', 0, -14, { size: 10, font: F.mono, weight: 800, fill: top ? WINE : GOLDY })
    text(s, String(rank), 0, 8, { size: 28, font: F.cond, weight: 800, fill: top ? WINE : '#FFFFFF', maxW: 64 })
    c.restore()
    K.sparks(s, { n: 12, x: 46, y: -6, t0: 1.5, dur: 0.7, r0: 30, r1: 80, size: 3.6, colors: [GOLDY, '#FFFFFF'], kind: 'star', seed: 3 })
    const te = s.still ? 1 : ease.back(seg(t, 1.5, 1.8), 2.4)
    if (te > 0) {
      c.save()
      K.scaleAt(c, 40, 76, Math.max(0.001, te))
      hotWord(s, s.str('text', '冲榜'), 40, 76, 34, undefined, 120)
      c.restore()
    }
  }
})

add({
  id: 'pk-hot-top-star',
  name: '顶流',
  box: [210, 220],
  at: [0.5, 0.2],
  kw: '顶流 流量 明星 顶级流量 人气王 当红 爆红 C位',
  note: '镶红宝石的金色皇冠落到一颗旋转的金星上，星星外圈两道光环交错转动，下方立体字「顶流」，人气值小牌心跳般闪',
  params: [pText('text', '文字', '顶流'), pColor('accent', '宝石色', RED)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', RED)
    const e = s.still ? 1 : ease.back(s.in(0.4), 2)
    const tt = s.still ? 0.5 : t
    c.save()
    c.translate(0, -16)
    c.scale(e, e)
    for (const [rx, ry, rot, sp] of [[86, 22, -0.3, 1.2], [80, 20, 0.35, -1]] as const) {
      c.save()
      c.rotate(rot)
      c.beginPath()
      c.ellipse(0, 0, rx, ry, 0, 0, TAU)
      stroke(c, rgba(GOLDY, 0.55), 2)
      const a = tt * sp * 2
      K.circ(c, Math.cos(a) * rx, Math.sin(a) * ry, 4)
      fill(c, '#FFFFFF')
      c.restore()
    }
    c.save()
    c.rotate(s.still ? 0 : Math.sin(t * 1.2) * 0.15)
    const st = (): void => K.softStar(c, 0, 0, 52, 24, 5)
    cut(s, st, { w: 5 })
    st()
    fill(c, K.gold(c, -52, 52))
    K.softStar(c, 0, 0, 40, 18, 5)
    fill(c, K.rg(c, -8, -10, 2, 40, '#FFF8D0', GOLDY, '#C99A2E'))
    c.restore()
    const ce = s.still ? 1 : ease.back(seg(t, 0.4, 0.75), 2)
    if (ce > 0) {
      c.save()
      c.translate(0, (1 - ce) * -60 - 54)
      c.rotate(-0.12)
      const cr = (): void => K.roundPoly(c, [[-30, 12], [-36, -18], [-16, -4], [0, -26], [16, -4], [36, -18], [30, 12]], 3)
      cut(s, cr, { w: 3.5 })
      cr()
      fill(c, K.gold(c, -26, 12))
      K.poly(c, [0, -6, 6, 1, 0, 8, -6, 1])
      fill(c, lg(c, -6, -6, 6, 8, shade(col, 0.5), col, shade(col, -0.35)))
      c.restore()
    }
    c.restore()
    const te = s.still ? 1 : ease.back(seg(t, 0.6, 0.9), 2.2)
    if (te > 0) {
      c.save()
      K.scaleAt(c, 0, 66, Math.max(0.001, te))
      hotWord(s, s.str('text', '顶流'), 0, 66, 40, undefined, 150)
      c.restore()
      const beat = s.still ? 0 : Math.max(0, Math.sin(t * 7)) * 0.08
      c.save()
      K.scaleAt(c, 0, 98, 1 + beat)
      redPill(s, '人气 99+', 0, 98, 86, 22, 11)
      c.restore()
    }
    K.twinkle(s, 80, -70, 7, '#FFFFFF', 1.3, 0)
    K.twinkle(s, -84, -40, 5, GOLDY, 1.5, 0.5)
  }
})

add({
  id: 'pk-hot-burn',
  name: '燃',
  box: [200, 220],
  at: [0.5, 0.36],
  kw: '燃 燃起来 热血 燃爆 激情 沸腾 冲 战斗 高燃',
  note: '书法大字「燃」从下往上被火焰点燃：先是一道火线沿字底扫过，接着整字被一层层火苗包住，字面泛着橙红热光，火星不断往上蹿',
  params: [pText('text', '文字', '燃'), pColor('accent', '字色', ORANGE)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', ORANGE)
    const ig = s.still ? 1 : ease.out3(seg(t, 0.2, 0.9))
    const e = s.still ? 1 : ease.back(s.in(0.3), 1.6)
    c.save()
    c.translate(0, 10)
    c.scale(e, e)
    if (ig > 0) {
      for (let i = 0; i < 9; i += 1) {
        const x = -60 + i * 15
        const h = (40 + K.rnd(i, 4) * 50) * ig
        fireTongue(s, x, 66, h, i * 1.3, 0.9)
      }
      c.save()
      K.glow(s, rgba(FIRE, 0.9), 26)
      K.circ(c, 0, 0, 30)
      fill(c, rgba(FIRE, 0.01))
      c.restore()
    }
    const word = s.str('text', '燃')
    c.save()
    K.glow(s, rgba(ig > 0.5 ? FIRE : '#000000', 0.9), 18 * ig + 4)
    text(s, word, 0, 0, { size: 120, font: F.brush, weight: 900, fill: lg(c, 0, -60, 0, 60, '#FFF6C8', GOLDY, col, RED), st: [[WINE, 8]], maxW: 170 })
    c.restore()
    const sweep = s.still ? -1 : seg(t, 0.05, 0.5)
    if (sweep > 0 && sweep < 1) {
      c.save()
      c.globalAlpha *= Math.sin(sweep * PI)
      rr(c, -80 + sweep * 160 - 14, 50, 28, 8, 4)
      fill(c, K.rg(c, -80 + sweep * 160, 54, 0, 16, '#FFFFFF', rgba(GOLDY, 0)))
      c.restore()
    }
    c.restore()
    if (!s.still) {
      for (let i = 0; i < 10; i += 1) {
        const u = (t * 0.9 + i / 10) % 1
        c.save()
        c.globalAlpha *= Math.sin(u * PI) * ig
        K.circ(c, (K.rnd(i, 9) - 0.5) * 140 + Math.sin(u * 7 + i) * 8, 60 - u * 160, 2.6 * (1 - u) + 0.6)
        fill(c, i % 3 ? GOLDY : '#FFFFFF')
        c.restore()
      }
    }
  }
})

add({
  id: 'pk-hot-flash-sale',
  name: '秒杀',
  box: [240, 160],
  at: [0.5, 0.2],
  kw: '秒杀 限时秒杀 抢购 闪购 特价 手慢无 抢 秒没',
  note: '一道金色闪电「劈」下来，红色斜切横幅随之甩进画面，横幅上「秒杀」字被闪电照亮，右边小钟表的指针飞快狂转，速度线从左往右划过',
  params: [pText('text', '文字', '秒杀'), pText('text2', '小字', 'FLASH SALE'), pColor('accent', '横幅色', RED)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', RED)
    const be = s.still ? 1 : ease.out3(seg(t, 0.2, 0.5))
    const flash = s.still ? 0 : 1 - seg(t, 0.15, 0.45)
    c.save()
    c.translate((1 - be) * -240, 0)
    c.transform(1, 0, -0.18, 1, 0, 0)
    if (!s.still) {
      for (let i = 0; i < 4; i += 1) {
        const u = (t * 2 + i / 4) % 1
        c.save()
        c.globalAlpha *= Math.sin(u * PI) * 0.7
        rr(c, -150 + u * 60, -30 + i * 18, 40, 3, 1.5)
        fill(c, '#FFFFFF')
        c.restore()
      }
    }
    const ban = (): void => rrc(c, 0, 4, 190, 76, 8)
    cut(s, ban, { w: 5 })
    ban()
    fill(c, lg(c, 0, -34, 0, 42, shade(col, 0.35), col, shade(col, -0.35)))
    K.stripes(s, ban, rgba('#FFFFFF', 0), rgba('#FFFFFF', 0.08), 12, -0.8)
    rr(c, -95, 28, 190, 14, 0)
    fill(c, rgba(WINE, 0.6))
    c.restore()
    c.save()
    c.translate((1 - be) * -240, 0)
    hotWord(s, s.str('text', '秒杀'), -14, -2, 44, undefined, 130)
    text(s, s.str('text2', 'FLASH SALE'), -10, 35, { size: 10, font: F.black, weight: 900, fill: GOLDY, sp: 3, maxW: 150 })
    c.restore()
    // 钟
    const ce = s.still ? 1 : ease.back(seg(t, 0.45, 0.75), 2.4)
    if (ce > 0) {
      c.save()
      c.translate(88, -28)
      c.scale(ce, ce)
      const cl = (): void => K.circ(c, 0, 0, 22)
      cut(s, cl, { w: 3 })
      cl()
      fill(c, '#FFFFFF')
      K.circ(c, 0, 0, 22)
      stroke(c, GOLDY, 3)
      const a = s.still ? -0.6 : t * 14
      c.beginPath()
      c.moveTo(0, 0)
      c.lineTo(Math.cos(a) * 15, Math.sin(a) * 15)
      stroke(c, RED, 2.2)
      c.beginPath()
      c.moveTo(0, 0)
      c.lineTo(Math.cos(a / 12) * 10, Math.sin(a / 12) * 10)
      stroke(c, INK, 2.6)
      c.restore()
    }
    // 闪电
    c.save()
    c.translate(-80, -10)
    c.rotate(0.15)
    if (!s.still) c.globalAlpha *= c01(t * 6)
    const bolt = (): void => K.poly(c, [6, -60, -16, 0, -2, 0, -12, 46, 18, -12, 4, -12, 16, -60])
    cut(s, bolt, { w: 3.5 })
    c.save()
    K.glow(s, rgba(GOLDY, 0.9), 12 + flash * 20)
    bolt()
    fill(c, lg(c, 0, -60, 0, 46, '#FFFFFF', GOLDY, ORANGE))
    c.restore()
    c.restore()
    if (flash > 0) {
      c.save()
      c.globalAlpha *= flash * 0.6
      K.circ(c, -80, -10, 120)
      fill(c, K.rg(c, -80, -10, 0, 120, '#FFFFFF', rgba('#FFFFFF', 0)))
      c.restore()
    }
  }
})

add({
  id: 'pk-hot-chili',
  name: '辣到爆',
  box: [210, 220],
  at: [0.78, 0.4],
  kw: '辣 辣椒 太辣了 辣到爆 美食 火辣 麻辣 辣妹 劲爆',
  note: '一根红亮辣椒左右扭动着冒汗，头顶喷出两股火、嘴里吐火舌，辣度三颗小辣椒从左往右逐个点亮，下方「辣到爆」字抖一抖',
  params: [pText('text', '文字', '辣到爆'), pColor('accent', '辣椒色', RED)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', RED)
    const e = s.still ? 1 : ease.back(s.in(0.35), 2)
    const wig = s.still ? 0 : Math.sin(t * 7) * 0.08
    const pep = (k: number): void => {
      c.beginPath()
      c.moveTo(-18 * k, -40 * k)
      c.bezierCurveTo(-36 * k, -10 * k, -30 * k, 40 * k, 14 * k, 66 * k)
      c.bezierCurveTo(4 * k, 30 * k, 24 * k, -10 * k, 20 * k, -40 * k)
      c.quadraticCurveTo(0, -50 * k, -18 * k, -40 * k)
      c.closePath()
    }
    c.save()
    c.translate(-10, -14)
    c.scale(e, e)
    c.rotate(wig)
    for (const d of [-1, 1]) {
      c.save()
      c.translate(d * 14, -50)
      c.rotate(d * 0.5)
      fireTongue(s, 0, 0, 30, d)
      c.restore()
    }
    const p = (): void => pep(1)
    cut(s, p, { w: 5 })
    p()
    fill(c, lg(c, -30, 0, 24, 0, shade(col, -0.3), shade(col, 0.3), col, shade(col, -0.35)))
    c.beginPath()
    c.moveTo(-10, -30)
    c.bezierCurveTo(-22, -6, -16, 26, 6, 50)
    stroke(c, rgba('#FFFFFF', 0.45), 4)
    rr(c, -20, -50, 40, 14, 7)
    fill(c, lg(c, 0, -50, 0, -36, '#5ED36B', '#1E8A3A'))
    c.beginPath()
    c.moveTo(0, -50)
    c.quadraticCurveTo(4, -64, 14, -66)
    stroke(c, '#1E8A3A', 5)
    // 脸
    for (const d of [-1, 1]) {
      c.beginPath()
      c.moveTo(d * 10 - 5, -14)
      c.lineTo(d * 10 + 5, -10 - d * 2)
      stroke(c, INK, 3)
    }
    K.ell(c, -2, 6, 7, 6)
    fill(c, '#5A0A0A')
    if (!s.still) {
      c.save()
      c.translate(-2, 10)
      c.rotate(PI)
      fireTongue(s, 0, 0, 26 + Math.sin(t * 15) * 4, 2)
      c.restore()
    }
    const dropU = s.still ? 0.5 : (t * 1.2) % 1
    c.save()
    c.globalAlpha *= 1 - dropU
    K.ell(c, 22, -20 + dropU * 18, 4, 6)
    fill(c, '#7FD8FF')
    c.restore()
    c.restore()
    for (let i = 0; i < 3; i += 1) {
      const on = s.still || t > 0.5 + i * 0.25
      c.save()
      c.translate(-30 + i * 30, 66)
      c.rotate(0.6)
      pep(0.28)
      fill(c, on ? RED : '#5A4A48')
      c.restore()
    }
    const sh = s.still ? 0 : K.noise(t * 20, 6) * 1.5
    hotWord(s, s.str('text', '辣到爆'), sh, 98, 26, undefined, 170)
  }
})

add({
  id: 'pk-hot-comment',
  name: '热评',
  box: [250, 150],
  at: [0.5, 0.74],
  kw: '热评 神评论 热门评论 评论区 高赞 神回复 网友说 置顶',
  note: '评论卡片从下方弹上来，头像旁的「热评」火焰角标先跳出，评论一个字一个字打出，右下点赞数伴随小拇指一下下往上涨',
  params: [pText('text', '评论', '这个视频我能看一百遍'), pText('text2', '赞数', '2.3w'), pColor('accent', '角标色', RED)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', RED)
    const e = s.still ? 1 : ease.back(s.in(0.4), 1.6)
    c.save()
    c.translate(0, (1 - e) * 60)
    c.globalAlpha *= c01(e * 2)
    const card = (): void => rrc(c, 0, 0, 230, 104, 16)
    cut(s, card, { w: 4.5 })
    card()
    fill(c, lg(c, 0, -52, 0, 52, '#FFFFFF', CREAM))
    K.circ(c, -88, -22, 16)
    fill(c, lg(c, 0, -38, 0, -6, '#FFB36B', FIRE))
    K.circ(c, -88, -26, 6)
    fill(c, '#FFFFFF')
    K.ell(c, -88, -14, 10, 6)
    fill(c, '#FFFFFF')
    rr(c, -66, -32, 44, 8, 4)
    fill(c, rgba(INK, 0.3))
    const be = s.still ? 1 : ease.back(seg(t, 0.3, 0.55), 2.6)
    if (be > 0) {
      c.save()
      K.scaleAt(c, -2, -28, Math.max(0.001, be))
      fireTongue(s, -22, -24, 18, 1)
      redPill(s, '热评', 0, -28, 44, 20, 11)
      c.restore()
    }
    const str = s.str('text', '这个视频我能看一百遍')
    const list = [...str]
    const n = s.still ? list.length : Math.floor(seg(t, 0.5, 0.5 + list.length * 0.07) * list.length)
    text(s, list.slice(0, n).join(''), -66, 4, { size: 15, font: F.hei, weight: 800, fill: INK, align: 'left', maxW: 170 })
    const lu = s.still ? 1 : ease.out3(seg(t, 1.2, 2))
    const hop = s.still ? 0 : Math.abs(Math.sin(t * 5)) * -2 * c01(t - 1.2)
    K.hand(s, 66, 34 + hop, 0.36, 0, '#FFFFFF', col)
    text(s, K.countUp(s.str('text2', '2.3w'), lu), 98, 32, { size: 13, font: F.cond, weight: 800, fill: col, maxW: 40 })
    c.restore()
  }
})

add({
  id: 'pk-hot-podium',
  name: '排行榜',
  box: [240, 210],
  at: [0.5, 0.6],
  kw: '排行榜 排名 前三 领奖台 金银铜 冠亚季 榜单 TOP3',
  note: '金银铜三根立体柱从地面依次长高，柱顶的奖牌翻转着落下、冠军柱最后长出并迸出金星，柱身上「1 2 3」立体数字，顶上一条「排行榜」横幅',
  params: [pText('text', '横幅', '排行榜'), pColor('accent', '横幅色', RED)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', RED)
    const cols: Array<[string, string, string]> = [['#E2E6EE', '#9AA3B2', '2'], ['#FFE27A', '#C99A2E', '1'], ['#F2B27A', '#A8683A', '3']]
    const hs = [70, 100, 52]
    const order = [1, 0, 2]
    const gy = 80
    cols.forEach(([c0, c1, num], i) => {
      const k = order[i]
      const u = s.still ? 1 : ease.back(seg(t, 0.15 + k * 0.25, 0.55 + k * 0.25), 1.4)
      if (u <= 0) return
      const x = (i - 1) * 70
      const h = hs[i] * u
      const pil = (): void => rr(c, x - 32, gy - h, 64, h, 6)
      cut(s, pil, { w: 3.5 })
      pil()
      fill(c, lg(c, x - 32, 0, x + 32, 0, c1, c0, c1))
      rr(c, x - 32, gy - h, 64, 10, 6)
      fill(c, c0)
      if (h > 30) text(s, num, x, gy - h + 34, { size: 34, font: F.black, weight: 900, fill: '#FFFFFF', st: [[shade(c1, -0.3), 5]], maxW: 50 })
      const me = s.still ? 1 : seg(t, 0.5 + k * 0.25, 0.8 + k * 0.25)
      if (me > 0) {
        const my = gy - hs[i] - 20 - (1 - ease.out3(me)) * 40
        const flip = s.still ? 1 : Math.cos((1 - me) * PI * 3)
        c.save()
        c.translate(x, my)
        c.scale(Math.max(0.1, Math.abs(flip)), 1)
        const md = (): void => K.circ(c, 0, 0, 14)
        cut(s, md, { w: 2.5, blur: 4, oy: 2 })
        md()
        fill(c, K.rg(c, -4, -4, 1, 15, '#FFFFFF', c0, c1))
        K.star(c, 0, 0, 7, 3)
        fill(c, shade(c1, -0.2))
        c.restore()
      }
    })
    K.sparks(s, { n: 12, y: gy - 120, t0: 0.95, dur: 0.7, r0: 16, r1: 70, size: 3.4, colors: [GOLDY, '#FFFFFF'], kind: 'star', seed: 14 })
    const be = s.still ? 1 : ease.back(seg(t, 0.9, 1.2), 2)
    if (be > 0) {
      c.save()
      K.scaleAt(c, 0, -80, Math.max(0.001, be), 1)
      for (const d of [-1, 1]) {
        K.poly(c, [d * 54, -92, d * 84, -92, d * 74, -80, d * 84, -68, d * 54, -68])
        fill(c, shade(col, -0.35))
      }
      const rib = (): void => rrc(c, 0, -84, 120, 28, 4)
      cut(s, rib, { w: 3 })
      rib()
      fill(c, lg(c, 0, -98, 0, -70, shade(col, 0.3), col, shade(col, -0.2)))
      text(s, s.str('text', '排行榜'), 0, -83.5, { size: 16, font: F.hei, weight: 900, fill: '#FFF3C4', sp: 5, maxW: 106 })
      c.restore()
    }
  }
})

add({
  id: 'pk-hot-sold-out',
  name: '已售罄',
  box: [240, 160],
  at: [0.5, 0.5],
  kw: '售罄 卖光了 抢光 已抢完 断货 库存 秒空 爆单',
  note: '「已抢 xx%」进度条火焰般往右烧满，百分比数到 100% 时一枚红色圆章「已售罄」砸在进度条上，冲击环扩散、进度条被震得一抖',
  params: [pText('text', '印章字', '已售罄'), pColor('accent', '印章色', RED)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', RED)
    const p = s.still ? 1 : ease.in2(seg(t, 0.2, 1.2))
    const hit = 1.25
    const shake = s.still ? 0 : Math.sin(seg(t, hit, hit + 0.3) * PI * 4) * 4 * (1 - seg(t, hit, hit + 0.3))
    c.save()
    c.translate(0, 20 + shake)
    const tr = (): void => rrc(c, 0, 0, 210, 34, 17)
    cut(s, tr, { w: 4 })
    tr()
    fill(c, '#3A1A16')
    c.save()
    tr()
    c.clip()
    rr(c, -105, -17, 210 * p, 34, 0)
    fill(c, lg(c, -105, 0, 105, 0, GOLDY, FIRE, RED))
    for (let i = 0; i < 8; i += 1) {
      const x = -105 + 210 * p - 6 - i * 6
      if (x < -105) break
      fireTongue(s, x, 17, 14 + (i % 3) * 4, i, 0.6)
    }
    K.stripes(s, tr, rgba('#FFFFFF', 0), rgba('#FFFFFF', 0.12), 10, -0.8, s.still ? 0 : t * 30)
    c.restore()
    text(s, `已抢 ${Math.round(p * 100)}%`, 0, 1, { size: 15, font: F.hei, weight: 900, fill: '#FFFFFF', st: [[rgba(WINE, 0.8), 3]], maxW: 140 })
    c.restore()
    const sc = slam(s, hit - 0.2, 0.2, 2.6)
    if (sc > 0) {
      c.save()
      c.translate(78, -30)
      c.rotate(-0.25)
      c.scale(sc, sc)
      const st = (): void => K.circ(c, 0, 0, 40)
      cut(s, st, { w: 3, a: 0.2 })
      c.beginPath()
      c.arc(0, 0, 40, 0, TAU)
      c.arc(0, 0, 34, 0, TAU, true)
      c.fillStyle = col
      c.fill('evenodd')
      K.circ(c, 0, 0, 33.5)
      fill(c, rgba('#FFFFFF', 0.85))
      K.circ(c, 0, 0, 30)
      stroke(c, col, 1.6)
      text(s, s.str('text', '已售罄'), 0, 1, { size: 18, font: F.hei, weight: 900, fill: col, maxW: 56 })
      c.restore()
      K.ring(s, 78, -30, hit, 30, 90, col, 5, 0.4)
    }
  }
})

// ── 静态 ─────────────────────────────────────────────────────────────

add({
  id: 'pk-hot-corner-hot',
  name: 'HOT 角标',
  still: true,
  box: [170, 170],
  at: [0.12, 0.12],
  kw: 'HOT 热 角标 热门 爆款 左上角 封面 标签',
  note: '左上角三角折角标：红色渐变底、金色细边、斜排白字「HOT」，折角内侧一簇小火苗，适合放封面角落',
  params: [pText('text', '文字', 'HOT'), pColor('accent', '底色', RED)],
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', RED)
    const tri = (): void => K.poly(c, [-76, -76, 70, -76, -76, 70])
    cut(s, tri, { w: 4 })
    tri()
    fill(c, lg(c, -76, -76, 0, 0, shade(col, 0.35), col, shade(col, -0.3)))
    K.poly(c, [-68, -68, 50, -68, -68, 50])
    stroke(c, K.gold(c, -68, 50), 1.6)
    c.save()
    c.translate(-26, -26)
    c.rotate(-PI / 4)
    fireTongue(s, -34, 6, 22, 1, 0.9)
    text(s, s.str('text', 'HOT'), 6, 0, { size: 34, font: F.black, weight: 900, fill: '#FFFFFF', st: [[WINE, 5]], sp: 3, maxW: 90 })
    c.restore()
    K.poly(c, [70, -76, 76, -70, 76, -76])
    fill(c, WINE)
  }
})

add({
  id: 'pk-hot-recommend',
  name: '强烈推荐',
  still: true,
  box: [240, 120],
  at: [0.5, 0.16],
  kw: '推荐 强烈推荐 安利 种草 好物推荐 值得 推荐指数',
  note: '酒红丝带横幅，两端燕尾折回，中间金色描边「强烈推荐」，下面一排五颗金星推荐指数',
  params: [pText('text', '文字', '强烈推荐'), pColor('accent', '丝带色', RED)],
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', RED)
    for (const d of [-1, 1]) {
      K.poly(c, [d * 86, -16, d * 116, -16, d * 104, 4, d * 116, 24, d * 86, 24])
      fill(c, shade(col, -0.4))
      K.poly(c, [d * 86, 24, d * 98, 24, d * 98, 14])
      fill(c, shade(col, -0.6))
    }
    const rib = (): void => {
      c.beginPath()
      c.moveTo(-98, -26)
      c.quadraticCurveTo(0, -38, 98, -26)
      c.lineTo(98, 14)
      c.quadraticCurveTo(0, 2, -98, 14)
      c.closePath()
    }
    cut(s, rib, { w: 4 })
    rib()
    fill(c, lg(c, 0, -34, 0, 14, shade(col, 0.3), col, shade(col, -0.25)))
    K.gloss(s, rib, -34, -12, 0.3)
    text(s, s.str('text', '强烈推荐'), 0, -12, { size: 26, font: F.hei, weight: 900, fill: K.gold(c, -26, 2), st: [[WINE, 3]], sp: 5, maxW: 170 })
    for (let i = 0; i < 5; i += 1) {
      const x = -48 + i * 24
      K.star(c, x, 34, 10, 4.2)
      cut(s, () => K.star(c, x, 34, 10, 4.2), { w: 2.2, blur: 3, oy: 1 })
      K.star(c, x, 34, 10, 4.2)
      fill(c, K.gold(c, 24, 44))
    }
  }
})

add({
  id: 'pk-hot-champion-seal',
  name: '销量冠军',
  still: true,
  box: [180, 200],
  at: [0.82, 0.24],
  kw: '销量冠军 销冠 卖爆 热销 冠军 第一 品质保证 认证',
  note: '金色扇贝边徽章挂着两条红色飘带，中间红底环形字「BEST SELLER」，内圈立体字「销量冠军」与一枚小皇冠',
  params: [pText('text', '文字', '销量冠军'), pColor('accent', '内圈色', RED)],
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', RED)
    for (const d of [-1, 1]) {
      c.save()
      c.translate(d * 22, 40)
      c.rotate(d * 0.25)
      K.poly(c, [-14, 0, 14, 0, 14, 56, 0, 46, -14, 56])
      cut(s, () => K.poly(c, [-14, 0, 14, 0, 14, 56, 0, 46, -14, 56]), { w: 3 })
      K.poly(c, [-14, 0, 14, 0, 14, 56, 0, 46, -14, 56])
      fill(c, lg(c, -14, 0, 14, 0, shade(col, -0.3), col, shade(col, -0.3)))
      c.restore()
    }
    const sc = (): void => K.scallop(c, 0, -14, 70, 24, 0.07)
    cut(s, sc, { w: 4 })
    sc()
    fill(c, K.gold(c, -84, 56))
    K.circ(c, 0, -14, 56)
    fill(c, lg(c, 0, -70, 0, 42, shade(col, 0.3), col, shade(col, -0.35)))
    K.circ(c, 0, -14, 40)
    fill(c, K.rg(c, -8, -24, 2, 44, '#FFF6D8', CREAM, '#F2D9A8'))
    K.arcText(s, 'BEST SELLER ★ BEST SELLER ★', 0, -14, 48, -PI / 2, { size: 8.5, font: F.black, weight: 900, fill: GOLDY }, 1.4)
    K.roundPoly(c, [[-12, -30], [-14, -42], [-6, -36], [0, -46], [6, -36], [14, -42], [12, -30]], 1.5)
    fill(c, K.gold(c, -46, -30))
    text(s, s.str('text', '销量冠军'), 0, -6, { size: 17, font: F.hei, weight: 900, fill: WINE, maxW: 66 })
    text(s, 'No.1', 0, 12, { size: 12, font: F.black, weight: 900, fill: col })
  }
})

add({
  id: 'pk-hot-bao',
  name: '爆',
  still: true,
  box: [180, 180],
  at: [0.82, 0.18],
  kw: '爆 爆款 爆了 大爆 火爆 爆火 爆点',
  note: '橙黄爆炸星里一个漫画网点立体大字「爆」，外圈白色刀模边，背后一层红色锯齿，几颗火星点缀',
  params: [pText('text', '文字', '爆'), pColor('accent', '星色', GOLDY)],
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', GOLDY)
    K.burst(c, 0, 0, 84, 66, 16, 0.18, 0.12, 11)
    fill(c, RED)
    const p = (): void => K.burst(c, 0, 0, 74, 56, 13, 0, 0.14, 5)
    cut(s, p, { w: 5 })
    p()
    fill(c, K.rg(c, -14, -16, 4, 80, '#FFFBE0', col, ORANGE))
    K.halftone(s, p, rgba(FIRE, 0.4), 7, 2.2, 0.5, -74, -60, 74, 60)
    hotWord(s, s.str('text', '爆'), 0, 4, 70, lg(c, 0, -32, 0, 36, '#FFFFFF', '#FFE1D8', RED), 110)
    for (const [x, y, r] of [[64, -60, 6], [-70, 50, 5], [-60, -64, 4]] as const) {
      K.spark(c, x, y, r, 0.24, 0)
      fill(c, '#FFFFFF')
    }
  }
})

add({
  id: 'pk-hot-top10',
  name: '榜单 TOP10',
  still: true,
  box: [200, 230],
  at: [0.82, 0.4],
  kw: '榜单 TOP10 排行 前十 盘点 合集 必看清单 推荐榜',
  note: '深红竖版榜单卡：顶部金色「TOP10」大字，下面三行条目，前三名分别配金银铜序号圆，其余淡色，卡底火焰纹',
  params: [pText('text', '标题', 'TOP10'), pText('text2', '副标题', '本周热榜'), pColor('accent', '卡片色', WINE)],
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', WINE)
    const card = (): void => rrc(c, 0, 0, 170, 210, 16)
    cut(s, card, { w: 5 })
    card()
    fill(c, lg(c, 0, -105, 0, 105, shade(col, 0.25), col, shade(col, -0.35)))
    c.save()
    card()
    c.clip()
    for (let i = 0; i < 7; i += 1) fireTongue(s, -78 + i * 26, 112, 40 + K.rnd(i, 2) * 24, i, 0.5)
    c.restore()
    text(s, s.str('text', 'TOP10'), 0, -72, { size: 38, font: F.black, weight: 900, fill: K.gold(c, -90, -54), st: [[shade(col, -0.5), 5]], sh: ['rgba(0,0,0,0.35)', 6, 3], maxW: 150 })
    text(s, s.str('text2', '本周热榜'), 0, -44, { size: 12, font: F.hei, weight: 800, fill: rgba('#FFF3C4', 0.85), sp: 6, maxW: 140 })
    const med: Array<[string, string]> = [['#FFE27A', '#C99A2E'], ['#E2E6EE', '#9AA3B2'], ['#F2B27A', '#A8683A']]
    for (let i = 0; i < 4; i += 1) {
      const y = -14 + i * 30
      rrc(c, 0, y, 146, 24, 12)
      fill(c, rgba('#FFFFFF', i < 3 ? 0.14 : 0.07))
      K.circ(c, -60, y, 10)
      fill(c, i < 3 ? K.rg(c, -63, y - 3, 1, 11, '#FFFFFF', med[i][0], med[i][1]) : rgba('#FFFFFF', 0.25))
      text(s, String(i + 1), -60, y + 0.5, { size: 11, font: F.black, weight: 900, fill: i < 3 ? WINE : '#FFFFFF' })
      rr(c, -42, y - 3, 70 - i * 8, 6, 3)
      fill(c, rgba('#FFFFFF', 0.6))
      if (i === 0) {
        rrc(c, 52, y, 24, 14, 4)
        fill(c, RED)
        text(s, '爆', 52, y + 0.5, { size: 10, font: F.hei, weight: 900, fill: '#FFFFFF' })
      }
    }
  }
})

add({
  id: 'pk-hot-pick',
  name: '精选',
  still: true,
  box: [150, 180],
  at: [0.88, 0.14],
  kw: '精选 优选 严选 编辑推荐 好物 甄选 挑选 品质',
  note: '书签形挂旗：上方金色圆环扣，红色旗面竖排书法「精选」，底部燕尾剪口，旗面细金边',
  params: [pText('text', '文字', '精选'), pColor('accent', '旗面色', RED)],
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', RED)
    const flag = (): void => K.poly(c, [-40, -70, 40, -70, 40, 80, 0, 56, -40, 80])
    cut(s, flag, { w: 4 })
    flag()
    fill(c, lg(c, -40, 0, 40, 0, shade(col, -0.25), shade(col, 0.2), col, shade(col, -0.3)))
    K.poly(c, [-33, -63, 33, -63, 33, 68, 0, 47, -33, 68])
    stroke(c, K.gold(c, -63, 68), 1.6)
    K.circ(c, 0, -76, 14)
    stroke(c, K.gold(c, -90, -62), 5)
    rrc(c, 0, -66, 50, 10, 3)
    fill(c, K.gold(c, -71, -61))
    K.vtext(s, s.str('text', '精选'), 0, -4, 48, { size: 42, font: F.brush, weight: 900, fill: '#FFF3C4', st: [[WINE, 4]] })
  }
})

add({
  id: 'pk-hot-breakout-stamp',
  name: '出圈',
  still: true,
  box: [190, 190],
  at: [0.8, 0.7],
  kw: '出圈 破圈 火出圈 全网爆火 走红 爆红 名场面',
  note: '一个红圈印章被「出」字顶破：圆环在右上断开并崩出碎片，书法大字「出圈」压在章面，带斑驳缺墨',
  params: [pText('text', '文字', '出圈'), pColor('accent', '印章色', RED)],
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', RED)
    c.save()
    c.rotate(-0.15)
    cut(s, () => K.circ(c, 0, 0, 74), { w: 3, a: 0.18 })
    c.beginPath()
    c.arc(0, 0, 72, -0.3, TAU - 1.3)
    stroke(c, col, 10, 'butt')
    c.beginPath()
    c.arc(0, 0, 58, -0.3, TAU - 1.3)
    stroke(c, col, 2.4, 'butt')
    for (const [a, d, r] of [[-0.75, 86, 7], [-0.6, 98, 5], [-0.95, 94, 4], [-0.45, 82, 3]] as const) {
      c.save()
      c.translate(Math.cos(a) * d, Math.sin(a) * d)
      c.rotate(a * 3)
      rrc(c, 0, 0, r * 1.6, r, 1)
      fill(c, col)
      c.restore()
    }
    text(s, s.str('text', '出圈'), 6, 4, { size: 56, font: F.brush, weight: 900, fill: col, maxW: 140 })
    c.save()
    c.globalCompositeOperation = 'destination-out'
    for (let i = 0; i < 50; i += 1) {
      K.circ(c, (K.rnd(i, 31) - 0.5) * 160, (K.rnd(i, 32) - 0.5) * 160, 0.8 + K.rnd(i, 33) * 2)
      fill(c, rgba('#000000', 0.6))
    }
    c.restore()
    c.restore()
  }
})

add({
  id: 'pk-hot-neon',
  name: 'HOT 霓虹',
  still: true,
  box: [230, 130],
  at: [0.5, 0.16],
  kw: 'HOT 霓虹 灯牌 夜店 氛围 潮 酷 热门 发光',
  note: '深色底板上红色霓虹管「HOT」与一簇火苗灯管，外发光柔和，灯管有高光白芯和固定卡扣',
  params: [pText('text', '文字', 'HOT'), pColor('accent', '灯管色', '#FF3B5C')],
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', '#FF3B5C')
    const board = (): void => rrc(c, 0, 0, 210, 110, 18)
    cut(s, board, { w: 4 })
    board()
    fill(c, lg(c, 0, -55, 0, 55, '#2A1418', '#120709'))
    for (const [x, y] of [[-94, -44], [94, -44], [-94, 44], [94, 44]] as const) {
      K.circ(c, x, y, 3.4)
      fill(c, K.chrome(c, y - 3, y + 3))
    }
    c.save()
    K.glow(s, rgba(col, 0.95), 18)
    text(s, s.str('text', 'HOT'), 18, 4, { size: 54, font: F.black, weight: 900, fill: rgba(col, 0.01), st: [[col, 6]], sp: 4, maxW: 140 })
    c.restore()
    text(s, s.str('text', 'HOT'), 18, 4, { size: 54, font: F.black, weight: 900, fill: rgba(col, 0.01), st: [['#FFE0E6', 2]], sp: 4, maxW: 140 })
    c.save()
    c.translate(-68, 26)
    const fl = (): void => {
      c.beginPath()
      c.moveTo(0, 0)
      c.bezierCurveTo(-18, -6, -16, -34, 4, -54)
      c.bezierCurveTo(4, -36, 18, -30, 16, -12)
      c.bezierCurveTo(14, -4, 8, 0, 0, 0)
    }
    c.save()
    K.glow(s, rgba(ORANGE, 0.95), 16)
    fl()
    stroke(c, ORANGE, 5)
    c.restore()
    fl()
    stroke(c, '#FFF2D0', 1.8)
    c.restore()
  }
})

add({
  id: 'pk-hot-must-buy',
  name: '闭眼入',
  still: true,
  box: [220, 130],
  at: [0.3, 0.8],
  kw: '闭眼入 闭眼买 必买 无脑入 冲 值得买 种草 买它',
  note: '奶油色吊牌，左侧红孔金环，牌面上闭着眼的笑脸 + 大字「闭眼入」，右下红色小章「买它」',
  params: [pText('text', '文字', '闭眼入'), pText('text2', '小章', '买它'), pColor('accent', '强调色', RED)],
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', RED)
    const tg = (): void => K.tag(c, 0, 0, 200, 96, 14)
    cut(s, tg, { w: 5 })
    tg()
    fill(c, lg(c, 0, -48, 0, 48, '#FFFDF6', CREAM))
    K.circ(c, -78, 0, 7)
    fill(c, col)
    K.circ(c, -78, 0, 7)
    stroke(c, K.gold(c, -7, 7), 2.2)
    K.circ(c, -40, 0, 22)
    fill(c, K.rg(c, -46, -6, 2, 24, '#FFF6C8', GOLDY, ORANGE))
    for (const d of [-1, 1]) {
      c.beginPath()
      c.arc(-40 + d * 8, -4, 5, PI * 0.1, PI * 0.9)
      stroke(c, INK, 2.4)
    }
    c.beginPath()
    c.arc(-40, 4, 9, 0.15, PI - 0.15)
    stroke(c, INK, 2.4)
    K.ell(c, -55, 6, 4, 2.6)
    fill(c, rgba(RED, 0.4))
    K.ell(c, -25, 6, 4, 2.6)
    fill(c, rgba(RED, 0.4))
    text(s, s.str('text', '闭眼入'), 34, -4, { size: 32, font: F.fun, weight: 900, fill: col, st: [['#FFFFFF', 6]], maxW: 110 })
    c.save()
    c.translate(70, 28)
    c.rotate(-0.2)
    rrc(c, 0, 0, 44, 22, 4)
    stroke(c, col, 2.4)
    text(s, s.str('text2', '买它'), 0, 1, { size: 13, font: F.hei, weight: 900, fill: col, maxW: 38 })
    c.restore()
  }
})

add({
  id: 'pk-hot-classic',
  name: '经典',
  still: true,
  box: [180, 190],
  at: [0.18, 0.2],
  kw: '经典 永恒经典 名作 神作 老片 回顾 必看经典 殿堂',
  note: '金色八角勋章，外圈细密放射刻纹，红色内圈烫金书法「经典」，上方一枚小星，下方两段桂叶',
  params: [pText('text', '文字', '经典'), pColor('accent', '内圈色', WINE)],
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', WINE)
    c.save()
    c.translate(0, -6)
    const oct = (): void => K.star(c, 0, 0, 74, 66, 16, -PI / 2)
    cut(s, oct, { w: 4 })
    oct()
    fill(c, K.gold(c, -74, 74))
    for (let i = 0; i < 48; i += 1) {
      const a = (i / 48) * TAU
      c.beginPath()
      c.moveTo(Math.cos(a) * 52, Math.sin(a) * 52)
      c.lineTo(Math.cos(a) * 62, Math.sin(a) * 62)
      stroke(c, rgba('#6E4A12', 0.45), 1)
    }
    K.circ(c, 0, 0, 50)
    fill(c, K.rg(c, -12, -14, 4, 54, shade(col, 0.4), col, shade(col, -0.4)))
    K.circ(c, 0, 0, 44)
    stroke(c, K.gold(c, -44, 44), 1.4)
    text(s, s.str('text', '经典'), 0, 4, { size: 36, font: F.brush, weight: 900, fill: K.gold(c, -18, 22), st: [[shade(col, -0.5), 3]], maxW: 80 })
    K.star(c, 0, -30, 7, 3)
    fill(c, K.gold(c, -37, -23))
    c.restore()
    for (const d of [-1, 1]) {
      for (let i = 0; i < 4; i += 1) {
        c.save()
        c.translate(d * (24 + i * 13), 74 - i * 7)
        c.rotate(d * (1.1 + i * 0.25))
        K.ell(c, 0, 0, 5, 11)
        fill(c, K.gold(c, -11, 11))
        c.restore()
      }
    }
  }
})
