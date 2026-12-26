/**
 * 历史：讲史 / 文博 / 古风类贴纸（朝代时间轴、竹简、青铜鼎、圣旨、编钟、日晷、穿越、考古…）。
 *
 * 统一调性：水墨 + 宣纸 + 朱砂 + 青铜绿 + 描金，书法 / 宋体字，动作像墨在纸上化开、
 * 器物缓缓显现，沉稳有分量。坐标与时间约定见 kit.ts。
 */

import type { StickerAssetDef } from '../stickers'
import * as K from './kit'
import { F, PI, TAU, c01, cut, drop, ease, fill, lg, noShadow, pColor, pText, pack, rgba, rr, rrc, seg, shade, stroke, text, type PackSpec, type Pt, type S } from './kit'

export const HISTORY_STICKERS: StickerAssetDef[] = []
const add = (spec: Omit<PackSpec, 'cat'>): void => {
  HISTORY_STICKERS.push(pack({ ...spec, cat: 'history' }))
}

const XUAN = '#F2E8D5'
const INK = '#1E1E1E'
const ZHU = '#B5332E'
const BRONZE = '#4E7A6A'
const DARKRED = '#7A1F1A'
const JADE = '#7FB8A0'

/** 宣纸片：米黄底 + 纤维纹 + 轻落影 */
function xuan(s: S, path: () => void, x: number, y: number, w: number, h: number): void {
  const c = s.c
  drop(s, 0.35, 12, 5)
  path()
  fill(c, lg(c, 0, y, 0, y + h, '#F8F0DF', XUAN, '#E6D8BC'))
  noShadow(c)
  c.save()
  path()
  c.clip()
  c.strokeStyle = 'rgba(140,110,60,0.08)'
  c.lineWidth = 0.8
  for (let i = 0; i < 30; i += 1) {
    c.beginPath()
    const yy = y + K.rnd(i, 3) * h
    c.moveTo(x, yy)
    c.bezierCurveTo(x + w * 0.3, yy + K.noise(i, 2) * 6, x + w * 0.6, yy - K.noise(i, 5) * 6, x + w, yy)
    c.stroke()
  }
  c.restore()
}

/** 墨团（一团化开的墨，毛边），u 0..1 = 化开程度 */
function inkBlot(c: CanvasRenderingContext2D, x: number, y: number, r: number, u: number, seed = 3, col = INK): void {
  if (u <= 0) return
  const rr0 = r * ease.out3(u)
  c.save()
  c.globalAlpha *= 0.9
  K.blob(c, x, y, rr0, seed, 14, 0.22)
  fill(c, col)
  for (let i = 0; i < 9; i += 1) {
    const a = K.rnd(i, seed) * TAU
    const d = rr0 * (1.05 + K.rnd(i, seed + 1) * 0.5)
    K.circ(c, x + Math.cos(a) * d, y + Math.sin(a) * d, rr0 * (0.04 + K.rnd(i, seed + 2) * 0.08))
    fill(c, col)
  }
  c.restore()
}

/** 祥云纹（一朵，中心 (x,y)，尺寸 k） */
function cloudMotif(c: CanvasRenderingContext2D, x: number, y: number, k: number, col: string | CanvasGradient, w = 2): void {
  c.save()
  c.translate(x, y)
  c.scale(k, k)
  c.strokeStyle = col
  c.lineWidth = w / k
  c.lineCap = 'round'
  c.beginPath()
  c.arc(-8, 0, 6, PI * 0.2, PI * 1.9)
  c.moveTo(4, -2)
  c.arc(6, 0, 7, PI * 1.1, PI * 2.8)
  c.moveTo(-14, 6)
  c.quadraticCurveTo(0, 12, 14, 7)
  c.stroke()
  c.restore()
}

/** 书法标题字：墨色 + 宣纸色细描边 + 柔和落影 */
function brushText(s: S, str: string, x: number, y: number, size: number, col = INK, maxW = 200, sp = 2): void {
  text(s, str, x, y, { size, font: F.brush, weight: 400, fill: col, st: [[rgba(XUAN, 0.9), size * 0.12]], sh: ['rgba(0,0,0,0.3)', 6, 2], sp, maxW })
}

const DYNASTIES: Array<[string, string]> = [
  ['秦', '前221—前207'],
  ['汉', '前202—220'],
  ['唐', '618—907'],
  ['宋', '960—1279'],
  ['元', '1271—1368'],
  ['明', '1368—1644'],
  ['清', '1636—1912']
]

add({
  id: 'pk-history-timeline',
  name: '朝代时间轴',
  box: [260, 130],
  at: [0.5, 0.24],
  kw: '朝代 时间轴 历史 年代 秦汉唐宋元明清 年表 中国史',
  note: '一笔浓墨从左到右扫出时间轴，七个朝代圆点依次落下；朱砂色指针沿轴滑过去，停在你选的朝代上，那一颗放大描金、上方弹出年代',
  params: [
    K.pSelect(
      'pick',
      '停在哪个朝代',
      '2',
      DYNASTIES.map(([n], i) => [String(i), n] as [string, string])
    )
  ],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const pick = K.clamp(Math.round(Number(s.str('pick', '2')) || 0), 0, DYNASTIES.length - 1)
    const x0 = -112
    const x1 = 112
    const gap = (x1 - x0) / (DYNASTIES.length - 1)
    const lu = s.still ? 1 : ease.io2(seg(t, 0.1, 0.8))
    const y = 14
    if (lu > 0) {
      c.beginPath()
      const xe = K.lerp(x0 - 10, x1 + 10, lu)
      c.moveTo(x0 - 10, y)
      for (let x = x0 - 10; x <= xe; x += 4) c.lineTo(x, y + K.noise(x * 0.05, 3) * 1.5)
      for (let x = xe; x >= x0 - 10; x -= 4) c.lineTo(x, y + 6 - Math.abs(Math.sin((x - x0) * 0.02)) * 3 + K.noise(x * 0.05, 7) * 1.5)
      c.closePath()
      drop(s, 0.3, 6, 2)
      fill(c, INK)
      noShadow(c)
    }
    DYNASTIES.forEach(([name], i) => {
      const x = x0 + i * gap
      const u = s.still ? 1 : seg(lu, i / DYNASTIES.length, i / DYNASTIES.length + 0.15)
      if (u <= 0) return
      const sel = i === pick
      const mu = s.still ? 1 : ease.back(seg(t, 1.25, 1.55), 2)
      const k = K.popScale(u, 0.3, 2) * (sel ? 1 + 0.25 * mu : 1)
      c.save()
      K.scaleAt(c, x, y + 3, k)
      K.circ(c, x, y + 3, 15)
      drop(s, 0.3, 6, 2)
      fill(c, sel && mu > 0 ? ZHU : XUAN)
      noShadow(c)
      K.circ(c, x, y + 3, 15)
      stroke(c, sel && mu > 0 ? K.gold(c, y - 12, y + 18) : INK, sel ? 2.6 : 1.6)
      text(s, name, x, y + 4, { size: 15, font: F.song, weight: 900, fill: sel && mu > 0 ? '#FFF4E0' : INK })
      c.restore()
    })
    const pu = s.still ? 1 : ease.io3(seg(t, 0.75, 1.3))
    if (pu > 0) {
      const px = K.lerp(x0, x0 + pick * gap, pu)
      c.save()
      c.globalAlpha *= c01(pu * 4)
      K.poly(c, [px - 8, y - 28, px + 8, y - 28, px, y - 16])
      fill(c, ZHU)
      c.restore()
    }
    const le = s.still ? 1 : ease.back(seg(t, 1.3, 1.6), 2)
    if (le > 0) {
      const lx = x0 + pick * gap
      c.save()
      K.scaleAt(c, lx, y - 46, Math.max(0.001, le))
      const plate = (): void => rrc(c, lx, y - 46, 92, 26, 5)
      drop(s, 0.3, 6, 2)
      plate()
      fill(c, lg(c, 0, y - 59, 0, y - 33, '#2A2522', INK))
      noShadow(c)
      plate()
      stroke(c, K.gold(c, y - 59, y - 33), 1.4)
      text(s, DYNASTIES[pick][1], lx, y - 45.5, { size: 12, font: F.song, weight: 800, fill: '#F3D27A', maxW: 82 })
      c.restore()
    }
  }
})

add({
  id: 'pk-history-bamboo',
  name: '竹简',
  box: [240, 170],
  at: [0.5, 0.26],
  kw: '竹简 简牍 古书 文献 记载 先秦 典籍 古文',
  note: '一片片竹简从右往左翻开铺展，两道细麻绳把它们串起来，每片上竖着一行字（按古书习惯从右往左读）',
  params: [pText('text', '简上文字（逗号隔开，一片一句）', '学而时习之,不亦说乎,有朋自远方来,不亦乐乎'), pColor('accent', '竹色', '#C9B26E')],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', '#C9B26E')
    const lines = s
      .str('text', '学而时习之,不亦说乎,有朋自远方来,不亦乐乎')
      .split(/[,，、]+/)
      .filter(Boolean)
      .slice(0, 9)
    const n = Math.max(6, lines.length + 2)
    const SW = 22
    const H = 150
    const total = n * (SW + 2)
    const xr = total / 2
    const shown: number[] = []
    for (let i = 0; i < n; i += 1) {
      const u = s.still ? 1 : ease.out3(seg(t, 0.15 + i * 0.09, 0.4 + i * 0.09))
      shown.push(u)
    }
    c.save()
    for (let i = 0; i < n; i += 1) {
      const u = shown[i]
      if (u <= 0) continue
      const x = xr - (i + 1) * (SW + 2) + SW / 2 + 1
      c.save()
      c.translate(x, 0)
      c.scale(Math.max(0.02, u), 1)
      const slip = (): void => rrc(c, 0, 0, SW, H, 3)
      drop(s, 0.3, 8, 3)
      slip()
      fill(c, lg(c, -SW / 2, 0, SW / 2, 0, shade(col, -0.2), shade(col, 0.15), shade(col, -0.1)))
      noShadow(c)
      for (const yy of [-H * 0.28, H * 0.3]) {
        rr(c, -SW / 2, yy - 1.5, SW, 3, 1.5)
        fill(c, rgba(shade(col, -0.4), 0.45))
      }
      const line = lines[i - 1]
      if (line && i > 0) K.vtext(s, [...line].slice(0, 7).join(''), 0, 0, 17, { size: 14, font: F.kai, weight: 700, fill: '#2A2015' })
      c.restore()
    }
    const ropeTo = xr - shown.filter((u) => u > 0.5).length * (SW + 2)
    for (const yy of [-H * 0.38, H * 0.38]) {
      c.beginPath()
      c.moveTo(xr + 4, yy)
      c.lineTo(Math.min(xr, ropeTo), yy)
      stroke(c, '#7A5A36', 2.4)
    }
    c.restore()
  }
})

add({
  id: 'pk-history-ding',
  name: '国之重器',
  box: [220, 210],
  at: [0.5, 0.28],
  kw: '青铜鼎 鼎 青铜器 国宝 文物 商周 博物馆 重器',
  note: '青铜鼎从一团墨雾里慢慢升起显形，鼎身的纹饰带过一道金光，鼎口飘出两缕青烟；下方朱砂小印「国之重器」',
  params: [pText('text', '文字', '国之重器'), pColor('accent', '铜色', BRONZE)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', BRONZE)
    const rise = s.still ? 1 : ease.out3(seg(t, 0.1, 1.0))
    const mist = s.still ? 0 : 1 - seg(t, 0.2, 1.2)
    if (mist > 0) {
      c.save()
      c.globalAlpha *= mist * 0.7
      for (let i = 0; i < 4; i += 1) inkBlot(c, -40 + i * 26, 40 + (i % 2) * 8, 26, 1, i + 4, '#3A3A3A')
      c.restore()
    }
    c.save()
    c.globalAlpha *= rise
    c.translate(0, (1 - rise) * 30)
    const metal = (x0: number, x1: number): CanvasGradient => lg(c, x0, 0, x1, 0, shade(col, -0.45), shade(col, 0.1), '#9CC2A8', col, shade(col, -0.5))
    for (const [x, a] of [
      [-44, 0.12],
      [0, 0],
      [44, -0.12]
    ]) {
      c.save()
      c.translate(x, 34)
      c.rotate(a)
      drop(s, 0.35, 6, 3)
      K.poly(c, [-7, 0, 7, 0, 5, 44, -5, 44])
      fill(c, metal(-7, 7))
      noShadow(c)
      c.restore()
    }
    const body = (): void => {
      c.beginPath()
      c.moveTo(-74, -30)
      c.lineTo(74, -30)
      c.bezierCurveTo(74, 30, 40, 46, 0, 46)
      c.bezierCurveTo(-40, 46, -74, 30, -74, -30)
      c.closePath()
    }
    for (const d of [-1, 1]) {
      c.save()
      c.translate(d * 46, -30)
      rr(c, -12, -32, 24, 34, 6)
      stroke(c, metal(-12, 12), 7)
      c.restore()
    }
    cut(s, body, { w: 4, edge: rgba(XUAN, 0.9) })
    body()
    fill(c, metal(-74, 74))
    rr(c, -80, -36, 160, 10, 4)
    fill(c, metal(-80, 80))
    c.save()
    body()
    c.clip()
    c.strokeStyle = rgba('#1E3A30', 0.6)
    c.lineWidth = 1.6
    for (let i = 0; i < 9; i += 1) {
      const x = -64 + i * 16
      c.beginPath()
      c.moveTo(x, -6)
      c.lineTo(x, -20)
      c.lineTo(x + 10, -20)
      c.lineTo(x + 10, -10)
      c.lineTo(x + 4, -10)
      c.lineTo(x + 4, -14)
      c.stroke()
    }
    c.beginPath()
    c.moveTo(-74, -2)
    c.lineTo(74, -2)
    c.stroke()
    for (let i = 0; i < 18; i += 1) {
      K.circ(c, -70 + K.rnd(i, 4) * 140, -26 + K.rnd(i, 5) * 70, 1.4 + K.rnd(i, 6) * 3)
      fill(c, rgba('#A8D8B8', 0.25))
    }
    K.circ(c, 0, 16, 12)
    stroke(c, rgba('#1E3A30', 0.55), 2)
    K.circ(c, -6, 13, 2)
    fill(c, rgba('#1E3A30', 0.55))
    K.circ(c, 6, 13, 2)
    fill(c, rgba('#1E3A30', 0.55))
    c.restore()
    K.glint(s, body, s.still ? -1 : seg(s.ph(2.6, 0.4), 0, 0.4), 100, 14, 0.5)
    c.restore()
    if (rise > 0.6) {
      for (let k = 0; k < 2; k += 1) {
        const ph = s.still ? 0.4 + k * 0.3 : ((t * 0.4 + k * 0.5) % 1)
        c.save()
        c.globalAlpha *= Math.sin(ph * PI) * 0.6
        c.beginPath()
        for (let i = 0; i <= 14; i += 1) {
          const y = -44 - i * 4.5 - ph * 20
          const x = -16 + k * 30 + Math.sin(i * 0.5 + ph * 6 + k * 3) * 7
          if (i === 0) c.moveTo(x, y)
          else c.lineTo(x, y)
        }
        stroke(c, '#E8E3D8', 3)
        c.restore()
      }
    }
    const se = s.still ? 1 : ease.out3(seg(t, 0.9, 1.2))
    if (se > 0) {
      c.save()
      c.globalAlpha *= se
      rrc(c, 0, 92, 112, 28, 3)
      fill(c, ZHU)
      text(s, s.str('text', '国之重器'), 0, 92.5, { size: 15, font: F.song, weight: 900, fill: '#FFF4E0', sp: 6, maxW: 100 })
      c.restore()
    }
  }
})

/** 卷轴的轴（竖放，中心 (x, y)，高 h） */
function roller(c: CanvasRenderingContext2D, x: number, y: number, h: number): void {
  rr(c, x - 6, y - h / 2, 12, h, 5)
  fill(c, lg(c, x - 6, 0, x + 6, 0, '#3A1C0A', '#9C5A28', '#C98A4E', '#5A2E12'))
  for (const yy of [y - h / 2 - 9, y + h / 2 + 1]) {
    rr(c, x - 7.5, yy, 15, 8, 3)
    fill(c, K.gold(c, 0, 0, x - 7.5, x + 7.5))
  }
}

add({
  id: 'pk-history-edict',
  name: '圣旨到',
  box: [250, 150],
  at: [0.5, 0.24],
  kw: '圣旨 圣旨到 奉天承运 皇帝 诏书 古装 宫廷 接旨',
  note: '明黄色织锦圣旨从右往左展开，左边的轴一路滚过去，绢面上的祥云暗纹和竖排的「奉天承运 皇帝诏曰」一列列露出来',
  params: [pText('text', '第一列', '奉天承运'), pText('text2', '第二列', '皇帝诏曰'), pText('text3', '第三列', '')],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const u = s.still ? 1 : ease.io2(seg(t, 0.25, 1.1))
    const H = 110
    const xr = 108
    const xl = K.lerp(xr - 4, -108, u)
    const e = ease.out3(s.in(0.25))
    c.save()
    c.globalAlpha *= e
    if (xr - xl > 4) {
      const silk = (): void => rr(c, xl, -H / 2, xr - xl, H, 2)
      drop(s, 0.4, 12, 5)
      silk()
      fill(c, lg(c, 0, -H / 2, 0, H / 2, '#FFE07A', '#F2C230', '#D9A21A'))
      noShadow(c)
      c.save()
      silk()
      c.clip()
      for (let i = 0; i < 10; i += 1) cloudMotif(c, -96 + (i % 5) * 46 + (i > 4 ? 22 : 0), -30 + (i > 4 ? 46 : 0), 1.1, 'rgba(190,130,20,0.35)', 1.6)
      c.fillStyle = lg(c, 0, -H / 2, 0, -H / 2 + 12, '#B5332E', '#8A1F1A')
      c.fillRect(xl, -H / 2, xr - xl, 9)
      c.fillRect(xl, H / 2 - 9, xr - xl, 9)
      const cols = [s.str('text', '奉天承运'), s.str('text2', '皇帝诏曰'), s.str('text3', '')].filter(Boolean)
      cols.forEach((col, i) => {
        K.vtext(s, [...col].slice(0, 5).join(''), xr - 34 - i * 40, 2, 17, { size: 17, font: F.brush, weight: 400, fill: '#2A1A08' })
      })
      c.restore()
    }
    roller(c, xr + 2, 0, H + 6)
    roller(c, xl - 2, 0, H + 6)
    c.restore()
  }
})

add({
  id: 'pk-history-brush',
  name: '笔走龙蛇',
  box: [230, 170],
  at: [0.5, 0.24],
  kw: '书法 毛笔 墨 字 史 写字 水墨 国风',
  note: '一大笔浓墨从左上扫到右下、甩出墨点，接着墨迹上一个大字按笔画方向被「写」出来，最后盖一方朱砂小印',
  params: [pText('text', '大字', '史'), pText('text2', '小印', '印'), pColor('accent', '墨色', INK)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const ink = s.col('accent', INK)
    const su = s.still ? 1 : ease.out3(seg(t, 0.1, 0.55))
    if (su > 0) {
      c.save()
      c.beginPath()
      const n = 30
      const pts: Pt[] = []
      for (let i = 0; i <= n; i += 1) {
        const k = (i / n) * su
        pts.push([K.lerp(-100, 96, k), K.lerp(-46, 34, k) + Math.sin(k * PI) * -18])
      }
      pts.forEach(([x, y], i) => {
        const w = 18 * Math.sin((i / n) * PI) + 4
        if (i === 0) c.moveTo(x, y - w)
        else c.lineTo(x, y - w + K.noise(i, 3) * 2)
      })
      for (let i = pts.length - 1; i >= 0; i -= 1) {
        const [x, y] = pts[i]
        const w = 14 * Math.sin((i / n) * PI) + 3
        c.lineTo(x, y + w + K.noise(i, 6) * 2)
      }
      c.closePath()
      fill(c, rgba(ink, 0.88))
      c.restore()
      for (let i = 0; i < 10; i += 1) {
        if (K.rnd(i, 4) > su) continue
        K.circ(c, -80 + K.rnd(i, 5) * 190, -50 + K.rnd(i, 6) * 100, 1 + K.rnd(i, 7) * 3.4)
        fill(c, rgba(ink, 0.85))
      }
    }
    const wu = s.still ? 1 : ease.io2(seg(t, 0.55, 1.25))
    if (wu > 0) {
      c.save()
      c.beginPath()
      c.moveTo(-90, -90)
      c.lineTo(-90 + 240 * wu, -90)
      c.lineTo(-90 + 240 * wu - 120, 90)
      c.lineTo(-90, 90)
      c.closePath()
      c.clip()
      text(s, s.str('text', '史'), 0, -2, { size: 110, font: F.brush, weight: 400, fill: XUAN, st: [[ink, 6]], sh: ['rgba(0,0,0,0.4)', 10, 3] })
      c.restore()
    }
    const se = s.still ? 1 : seg(t, 1.25, 1.42)
    if (se > 0) {
      c.save()
      c.translate(70, 56)
      c.rotate(K.rad(4))
      K.scaleAt(c, 0, 0, K.lerp(1.8, 1, ease.out3(se)))
      c.globalAlpha *= c01(se * 2)
      rrc(c, 0, 0, 26, 26, 2)
      fill(c, ZHU)
      text(s, [...s.str('text2', '印')][0] ?? '', 0, 1, { size: 17, font: F.song, weight: 900, fill: '#FFF4E0' })
      c.restore()
    }
  }
})

/** 长城沿山脊的路线 */
const WALL: Pt[] = [
  ...K.bez([-118, 40], [-90, 10], [-70, -26], [-40, -20], 14),
  ...K.bez([-40, -20], [-16, -14], [-6, 20], [24, 16], 14).slice(1),
  ...K.bez([24, 16], [52, 12], [70, -40], [100, -34], 14).slice(1),
  ...K.bez([100, -34], [110, -32], [116, -24], [120, -18], 4).slice(1)
]

add({
  id: 'pk-history-greatwall',
  name: '万里长城',
  box: [260, 160],
  at: [0.5, 0.24],
  kw: '长城 烽火台 烽火 古代 边塞 万里长城 防御 历史',
  note: '城墙顺着水墨山脊一段段修过去，四座烽火台的火一座接一座点燃（像传递军情），每座都冒起一缕狼烟；下方「万里长城」',
  params: [pText('text', '文字', '万里长城')],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const e = ease.out3(s.in(0.3))
    c.save()
    c.globalAlpha *= e
    c.beginPath()
    c.moveTo(-130, 60)
    for (const [x, y] of WALL) c.lineTo(x, y + 14)
    c.lineTo(130, 60)
    c.closePath()
    fill(c, lg(c, 0, -40, 0, 60, 'rgba(60,70,66,0.85)', 'rgba(30,30,30,0.1)'))
    c.beginPath()
    c.moveTo(-130, 60)
    for (const [x, y] of WALL) c.lineTo(x * 0.9 - 6, y * 0.6 + 34)
    c.lineTo(130, 60)
    c.closePath()
    fill(c, 'rgba(90,100,95,0.45)')
    c.restore()
    const u = s.still ? 1 : ease.io2(seg(t, 0.2, 1.1))
    if (u > 0) {
      K.trim(c, WALL, u)
      stroke(c, '#8A7A62', 9, 'butt')
      K.trim(c, WALL, u)
      stroke(c, '#C9B58E', 5, 'butt')
      const total = K.polyLen(WALL)
      for (let d = 6; d < total * u; d += 9) {
        const p = K.along(WALL, d / total)
        c.save()
        c.translate(p.x, p.y)
        c.rotate(p.a)
        c.fillStyle = '#8A7A62'
        c.fillRect(-2, -8, 4, 4)
        c.restore()
      }
    }
    const towers = [0.12, 0.38, 0.62, 0.9]
    towers.forEach((k, i) => {
      if (u < k) return
      const p = K.along(WALL, k)
      c.save()
      c.translate(p.x, p.y)
      rr(c, -8, -20, 16, 20, 2)
      drop(s, 0.3, 5, 2)
      fill(c, lg(c, -8, 0, 8, 0, '#8A7A62', '#D9C8A2', '#8A7A62'))
      noShadow(c)
      for (let j = 0; j < 3; j += 1) {
        c.fillStyle = '#8A7A62'
        c.fillRect(-8 + j * 6, -24, 4, 4)
      }
      const lit = s.still ? 1 : seg(t, 1.0 + i * 0.25, 1.2 + i * 0.25)
      if (lit > 0) {
        const fl = s.still ? 1 : 1 + Math.sin(t * 13 + i) * 0.15
        c.save()
        K.glow(s, 'rgba(255,140,40,0.9)', 10)
        c.beginPath()
        c.moveTo(-5, -24)
        c.quadraticCurveTo(-6, -32 * fl * lit, 0, -40 * fl * lit)
        c.quadraticCurveTo(6, -32 * fl * lit, 5, -24)
        c.closePath()
        fill(c, '#FF8A2A')
        c.restore()
        for (let k2 = 0; k2 < 1; k2 += 1) {
          const ph = s.still ? 0.5 : ((t * 0.5 + i * 0.2) % 1)
          c.save()
          c.globalAlpha *= Math.sin(ph * PI) * 0.6 * lit
          c.beginPath()
          for (let j = 0; j <= 10; j += 1) {
            const yy = -42 - j * 5 - ph * 14
            const xx = Math.sin(j * 0.6 + ph * 5 + i) * 4 + j * 1.2
            if (j === 0) c.moveTo(xx, yy)
            else c.lineTo(xx, yy)
          }
          stroke(c, '#CFC8BA', 3)
          c.restore()
        }
      }
      c.restore()
    })
    const te = s.still ? 1 : ease.out3(seg(t, 1.3, 1.7))
    if (te > 0) {
      c.save()
      c.globalAlpha *= te
      brushText(s, s.str('text', '万里长城'), 0, 66, 30, INK, 200, 6)
      c.restore()
    }
  }
})

/** 方孔圆钱（正面），sx = 水平压缩（翻转），chars = 四个字（上下右左） */
function coin(s: S, x: number, y: number, r: number, sx: number, chars: string): void {
  const c = s.c
  c.save()
  c.translate(x, y)
  c.scale(Math.max(0.04, Math.abs(sx)), 1)
  const front = sx >= 0
  K.circ(c, 0, 0, r)
  drop(s, 0.35, 6, 3)
  fill(c, lg(c, -r, -r, r, r, '#C9A060', '#8A6A30', '#5E7A5A'))
  noShadow(c)
  K.circ(c, 0, 0, r * 0.88)
  stroke(c, rgba('#3A2A10', 0.5), r * 0.06)
  rrc(c, 0, 0, r * 0.62, r * 0.62, r * 0.05)
  stroke(c, rgba('#3A2A10', 0.5), r * 0.06)
  rrc(c, 0, 0, r * 0.5, r * 0.5, r * 0.04)
  fill(c, 'rgba(0,0,0,0.75)')
  if (front) {
    const ch = [...chars]
    const pos: Pt[] = [
      [0, -r * 0.6],
      [0, r * 0.62],
      [r * 0.6, 0],
      [-r * 0.6, 0]
    ]
    ch.slice(0, 4).forEach((h, i) => text(s, h, pos[i][0], pos[i][1] + r * 0.02, { size: r * 0.34, font: F.song, weight: 900, fill: '#3A2A10' }))
  }
  for (let i = 0; i < 6; i += 1) {
    K.circ(c, (K.rnd(i, 3) - 0.5) * r * 1.4, (K.rnd(i, 4) - 0.5) * r * 1.4, r * (0.05 + K.rnd(i, 5) * 0.08))
    fill(c, 'rgba(120,170,140,0.35)')
  }
  c.restore()
}

add({
  id: 'pk-history-coins',
  name: '开元通宝',
  box: [220, 190],
  at: [0.78, 0.3],
  kw: '古钱币 铜钱 开元通宝 钱币 货币 古代经济 方孔钱 通宝',
  note: '三枚方孔铜钱转着圈落下来叠在一起，最上面那枚一直慢慢翻转；钱文「开元通宝」按上下右左排，带一点铜绿锈',
  params: [pText('text', '钱文（四字：上下右左）', '开元通宝'), pText('text2', '标签', '古钱币')],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const chars = s.str('text', '开元通宝')
    const drops: Array<[number, number, number, number]> = [
      [-38, 40, 30, 0.1],
      [34, 34, 30, 0.3],
      [-4, -16, 46, 0.5]
    ]
    drops.forEach(([x, y, r, t0], i) => {
      const u = s.still ? 1 : seg(t, t0, t0 + 0.45)
      if (u <= 0) return
      const yy = y - (1 - ease.bounce(u)) * 140
      // 最上面那枚落定后轻轻左右翻一点，钱文一直看得清（相位让缩略图停在正面）
      const spin = s.still ? 1 : i === 2 && u >= 1 ? 0.8 + 0.2 * Math.cos((t - 2.2) * 2.4) : Math.cos((1 - u) * TAU * 2)
      coin(s, x, yy, r, spin, chars)
    })
    const le = s.still ? 1 : ease.out3(seg(t, 1.0, 1.3))
    if (le > 0) {
      c.save()
      c.globalAlpha *= le
      rrc(c, 0, 86, 88, 26, 3)
      fill(c, INK)
      text(s, s.str('text2', '古钱币'), 0, 86.5, { size: 14, font: F.song, weight: 900, fill: '#F3D27A', sp: 6, maxW: 80 })
      c.restore()
    }
  }
})

add({
  id: 'pk-history-lantern',
  name: '宫灯',
  box: [150, 230],
  at: [0.82, 0.24],
  kw: '灯笼 宫灯 长安 夜 古风 元宵 上元 红灯笼',
  note: '红纱宫灯挂在钩上轻轻摇，流苏慢半拍跟着甩，灯里的光一明一暗地呼吸；灯面上写着「长安」',
  params: [pText('text', '灯面字', '长安'), pColor('accent', '灯色', '#C8322A')],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', '#C8322A')
    const e = s.still ? 1 : ease.out3(seg(t, 0, 0.4))
    const sw = s.still ? 0.03 : Math.sin(t * TAU * 0.5) * 0.09
    const lag = s.still ? 0.05 : Math.sin(t * TAU * 0.5 - 0.8) * 0.16
    const glow0 = s.still ? 1 : 0.8 + 0.2 * Math.sin(t * 5) * Math.sin(t * 3.1)
    const top = -110
    c.save()
    c.globalAlpha *= e
    c.translate(0, (1 - e) * -40)
    K.rotAt(c, 0, top, sw)
    c.beginPath()
    c.moveTo(0, top)
    c.lineTo(0, top + 26)
    stroke(c, '#3A2A1A', 2)
    const cy = top + 84
    c.save()
    K.glow(s, rgba('#FF9A3A', 0.7 * glow0), 26)
    K.ell(c, 0, cy, 52, 58)
    fill(c, K.rg(c, 0, cy - 6, 6, 60, K.mix('#FFD08A', col, 0.2), col, shade(col, -0.35)))
    c.restore()
    c.save()
    K.ell(c, 0, cy, 52, 58)
    c.clip()
    c.strokeStyle = rgba(shade(col, -0.5), 0.5)
    c.lineWidth = 1.6
    for (let i = -3; i <= 3; i += 1) {
      c.beginPath()
      c.ellipse(0, cy, Math.abs(i) * 15 + 0.5, 58, 0, 0, TAU)
      c.stroke()
    }
    K.circ(c, 0, cy, 34)
    fill(c, rgba('#FFE2A0', 0.18 * glow0))
    c.restore()
    for (const yy of [cy - 58, cy + 50]) {
      rr(c, -24, yy, 48, 9, 3)
      fill(c, K.gold(c, yy, yy + 9))
    }
    K.vtext(s, s.str('text', '长安'), 0, cy, 30, { size: 26, font: F.brush, weight: 400, fill: '#FFE9B8', sh: ['rgba(80,0,0,0.5)', 4, 1] })
    c.save()
    K.rotAt(c, 0, cy + 59, lag - sw)
    rr(c, -4, cy + 59, 8, 10, 2)
    fill(c, K.gold(c, cy + 59, cy + 69))
    for (let i = 0; i < 9; i += 1) {
      c.beginPath()
      c.moveTo(-4 + i, cy + 68)
      c.lineTo(-6 + i * 1.5, cy + 100)
      stroke(c, i % 2 ? col : shade(col, -0.25), 1.6)
    }
    c.restore()
    c.restore()
  }
})

add({
  id: 'pk-history-gate',
  name: '宫门开启',
  box: [230, 210],
  at: [0.5, 0.28],
  kw: '宫门 城门 开门 故宫 紫禁城 开启 穿越 大门',
  note: '朱红宫门上一排排金色门钉，两扇门缓缓向两边打开，门缝里涌出金光和光芒线，金光里浮出「开启历史」',
  params: [pText('text', '光里的字', '开启历史'), pText('text2', '匾额', '紫禁城')],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const e = ease.out3(s.in(0.3))
    const op = s.still ? 1 : ease.io2(seg(t, 0.5, 1.4))
    const W = 150
    const H = 150
    const top = -64
    c.save()
    c.globalAlpha *= e
    drop(s, 0.4, 14, 6)
    rr(c, -W / 2 - 14, top - 6, W + 28, H + 12, 4)
    fill(c, lg(c, 0, top, 0, top + H, '#7A2A22', '#4A1612'))
    noShadow(c)
    c.save()
    rr(c, -W / 2, top, W, H, 2)
    c.clip()
    c.fillStyle = K.rg(c, 0, top + H / 2, 4, W, '#FFF6D8', '#FFD27A', '#C98A2E')
    c.fillRect(-W / 2, top, W, H)
    c.fillStyle = 'rgba(255,250,220,0.6)'
    K.rays(c, 0, top + H / 2, 10, 120, 14, s.still ? 0 : t * 0.2, 0.3)
    c.fill()
    for (const d of [-1, 1]) {
      const w = (W / 2) * (1 - op * 0.92)
      const x0 = d < 0 ? -W / 2 : W / 2 - w
      c.save()
      c.beginPath()
      c.rect(x0, top, w, H)
      c.clip()
      c.fillStyle = lg(c, x0, 0, x0 + w, 0, d < 0 ? '#B8322A' : '#9A2620', d < 0 ? '#9A2620' : '#B8322A')
      c.fillRect(x0, top, w, H)
      const k = 1 - op * 0.92
      for (let r = 0; r < 7; r += 1) {
        for (let q = 0; q < 4; q += 1) {
          const lx = d < 0 ? -W / 2 + (10 + q * 17) * k : W / 2 - (10 + q * 17) * k
          K.ell(c, lx, top + 14 + r * 20, 4.6 * k + 0.4, 4.6)
          fill(c, K.gold(c, top + 10 + r * 20, top + 19 + r * 20))
        }
      }
      if (op < 0.9) {
        K.circ(c, d < 0 ? -W / 2 + (W / 2 - 10) * k : W / 2 - (W / 2 - 10) * k, top + H / 2 + 6, 7)
        stroke(c, K.gold(c, top + H / 2, top + H / 2 + 12), 2.4)
      }
      c.restore()
    }
    c.restore()
    K.poly(c, [-W / 2 - 34, top - 6, -W / 2 - 20, top - 30, W / 2 + 20, top - 30, W / 2 + 34, top - 6])
    fill(c, lg(c, 0, top - 30, 0, top - 6, '#3A4A44', '#1E2622'))
    rrc(c, 0, top - 44, 78, 26, 3)
    fill(c, '#1E3A5A')
    rrc(c, 0, top - 44, 78, 26, 3)
    stroke(c, K.gold(c, top - 57, top - 31), 2)
    text(s, s.str('text2', '紫禁城'), 0, top - 43.5, { size: 13, font: F.song, weight: 900, fill: '#F3D27A', sp: 4, maxW: 70 })
    c.restore()
    const te = s.still ? 1 : ease.out3(seg(t, 1.1, 1.5))
    if (te > 0) {
      c.save()
      c.globalAlpha *= te
      K.scaleAt(c, 0, top + H / 2, K.lerp(0.85, 1, te))
      brushText(s, s.str('text', '开启历史'), 0, top + H / 2, 28, DARKRED, 130, 4)
      c.restore()
    }
  }
})

add({
  id: 'pk-history-territory',
  name: '疆域扩张',
  box: [240, 180],
  at: [0.5, 0.28],
  kw: '疆域 地图 版图 扩张 征战 战役 进军 势力',
  note: '羊皮纸古地图上，都城红星先亮，一片朱红疆域从都城向外慢慢漫开，三支进军箭头沿弧线冲出去；左上角「疆域扩张」',
  params: [pText('text', '标题', '疆域扩张'), pColor('accent', '疆域色', ZHU)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', ZHU)
    const e = ease.out3(s.in(0.3))
    const W = 224
    const H = 160
    const map = (): void => {
      c.beginPath()
      const n = 24
      for (let i = 0; i <= n; i += 1) c.lineTo(-W / 2 + (i / n) * W, -H / 2 + K.rnd(i, 3) * 3)
      for (let i = 0; i <= n; i += 1) c.lineTo(W / 2 - K.rnd(i, 4) * 3, -H / 2 + (i / n) * H)
      for (let i = n; i >= 0; i -= 1) c.lineTo(-W / 2 + (i / n) * W, H / 2 - K.rnd(i, 5) * 3)
      for (let i = n; i >= 0; i -= 1) c.lineTo(-W / 2 + K.rnd(i, 6) * 3, -H / 2 + (i / n) * H)
      c.closePath()
    }
    c.save()
    c.globalAlpha *= e
    xuan(s, map, -W / 2, -H / 2, W, H)
    c.save()
    map()
    c.clip()
    c.strokeStyle = 'rgba(90,70,40,0.35)'
    c.lineWidth = 1.2
    for (let i = 0; i < 3; i += 1) {
      c.beginPath()
      c.moveTo(-W / 2, -30 + i * 34)
      c.bezierCurveTo(-40, -50 + i * 40, 30, -10 + i * 30, W / 2, -40 + i * 36)
      c.stroke()
    }
    for (let i = 0; i < 6; i += 1) {
      const x = -90 + i * 34
      const y = -46 + (i % 2) * 70
      K.poly(c, [x - 8, y + 6, x, y - 8, x + 8, y + 6])
      stroke(c, 'rgba(90,70,40,0.4)', 1.2)
    }
    const g = s.still ? 1 : ease.out2(seg(t, 0.4, 1.4))
    if (g > 0) {
      c.save()
      c.globalAlpha *= 0.55
      K.blob(c, -14, 6, 20 + 46 * g, 9, 16, 0.25)
      fill(c, col)
      c.restore()
      K.blob(c, -14, 6, 20 + 46 * g, 9, 16, 0.25)
      c.save()
      c.setLineDash([4, 3])
      stroke(c, shade(col, -0.3), 1.6)
      c.restore()
    }
    c.restore()
    const arrows: Array<[Pt, Pt, Pt]> = [
      [[-14, 6], [40, -40], [86, -34]],
      [[-14, 6], [-60, -20], [-92, -46]],
      [[-14, 6], [30, 40], [84, 52]]
    ]
    arrows.forEach(([a, b, d], i) => {
      const u = s.still ? 1 : ease.out2(seg(t, 0.9 + i * 0.18, 1.5 + i * 0.18))
      if (u <= 0) return
      const pts = K.bez(a, b, b, d, 20)
      const tip = K.trim(c, pts, u)
      stroke(c, shade(col, -0.2), 4.4)
      if (tip) {
        const p = K.along(pts, Math.max(0.01, u))
        c.save()
        c.translate(tip[0], tip[1])
        c.rotate(p.a)
        K.poly(c, [8, 0, -6, -7, -6, 7])
        fill(c, shade(col, -0.2))
        c.restore()
      }
    })
    const st = s.still ? 1 : ease.back(seg(t, 0.2, 0.45), 2.4)
    if (st > 0) {
      K.star(c, -14, 6, 9 * st, 4 * st)
      fill(c, '#FFD24A')
      K.star(c, -14, 6, 9 * st, 4 * st)
      stroke(c, DARKRED, 1.4)
    }
    rrc(c, -66, -60, 80, 24, 3)
    fill(c, INK)
    text(s, s.str('text', '疆域扩张'), -66, -59.5, { size: 13, font: F.song, weight: 900, fill: '#F3D27A', sp: 3, maxW: 72 })
    c.restore()
  }
})

add({
  id: 'pk-history-banner',
  name: '战旗猎猎',
  box: [200, 230],
  at: [0.78, 0.28],
  kw: '战旗 旗帜 军旗 出征 将军 古战场 汉 大将军',
  note: '长杆上的战旗迎风猎猎地翻动（旗面一直起伏，锯齿边一起摆），旗心圆里一个大字，旁边几道风线',
  params: [pText('text', '旗上的字', '汉'), pColor('accent', '旗色', '#2B2B2B'), pColor('accent2', '边色', ZHU)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const cloth = s.col('accent', '#2B2B2B')
    const edge = s.col('accent2', ZHU)
    const e = ease.out3(s.in(0.35))
    const px = -60
    const top = -100
    c.save()
    c.globalAlpha *= e
    c.translate(0, (1 - e) * 30)
    rr(c, px - 3.5, top - 6, 7, 214, 3)
    fill(c, lg(c, px - 3.5, 0, px + 3.5, 0, '#4A2C14', '#9C6A3A', '#4A2C14'))
    K.poly(c, [px - 6, top - 6, px, top - 22, px + 6, top - 6])
    fill(c, K.gold(c, top - 22, top - 6))
    const W = 130
    const H = 100
    const tt = s.still ? 0.3 : t
    const wave = (u: number, v: number): Pt => {
      const amp = 8 * u
      return [px + u * W, top + v * H + Math.sin(u * 5 - tt * 6 + v * 1.2) * amp + u * u * 8]
    }
    const outline: Pt[] = []
    const N = 20
    for (let i = 0; i <= N; i += 1) outline.push(wave(i / N, 0))
    for (let j = 1; j <= 10; j += 1) {
      const v = j / 10
      const p = wave(1, v)
      outline.push([p[0] - (j % 2 ? 10 : 0), p[1]])
    }
    for (let i = N; i >= 0; i -= 1) outline.push(wave(i / N, 1))
    const path = (): void => K.poly(c, outline.flat())
    drop(s, 0.4, 12, 5)
    path()
    fill(c, edge)
    noShadow(c)
    const inner: Pt[] = []
    for (let i = 0; i <= N; i += 1) inner.push(wave((i / N) * 0.86, 0.1))
    for (let i = N; i >= 0; i -= 1) inner.push(wave((i / N) * 0.86, 0.9))
    K.poly(c, inner.flat())
    fill(c, cloth)
    c.save()
    K.poly(c, inner.flat())
    c.clip()
    for (let i = 0; i < 8; i += 1) {
      const u = i / 8
      const p0 = wave(u, 0)
      const shadeA = 0.18 * Math.sin(u * 5 - tt * 6)
      c.fillStyle = shadeA > 0 ? `rgba(255,255,255,${shadeA})` : `rgba(0,0,0,${-shadeA * 1.4})`
      c.fillRect(p0[0], top - 20, W / 8 + 1, H + 40)
    }
    c.restore()
    const cc = wave(0.45, 0.5)
    K.circ(c, cc[0], cc[1], 28)
    fill(c, XUAN)
    K.circ(c, cc[0], cc[1], 28)
    stroke(c, edge, 2.4)
    text(s, [...s.str('text', '汉')][0] ?? '', cc[0], cc[1] + 1, { size: 36, font: F.brush, weight: 400, fill: INK })
    c.restore()
    if (!s.still) {
      c.save()
      c.globalAlpha *= 0.7
      for (let k = 0; k < 3; k += 1) {
        const ph = (t * 1.2 + k / 3) % 1
        const y = -70 + k * 34
        c.beginPath()
        c.moveTo(-100 + ph * 60, y)
        c.lineTo(-70 + ph * 60, y)
        stroke(c, rgba('#FFFFFF', 1 - ph), 2.4)
      }
      c.restore()
    }
  }
})

add({
  id: 'pk-history-bianzhong',
  name: '编钟',
  box: [250, 180],
  at: [0.5, 0.26],
  kw: '编钟 青铜 礼乐 音乐 曾侯乙 古乐 敲钟 钟',
  note: '木架上挂着五口由大到小的青铜编钟，小槌从左到右一口口敲过去，被敲的钟晃起来、荡出一圈声纹',
  params: [pText('text', '标签', '编钟'), pColor('accent', '铜色', BRONZE)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', BRONZE)
    const e = ease.out3(s.in(0.3))
    const beam = -64
    c.save()
    c.globalAlpha *= e
    for (const x of [-112, 112]) {
      rr(c, x - 6, beam - 6, 12, 150, 3)
      drop(s, 0.3, 6, 3)
      fill(c, lg(c, x - 6, 0, x + 6, 0, '#3A1C0A', '#8A4A1E', '#3A1C0A'))
      noShadow(c)
    }
    rr(c, -124, beam - 12, 248, 14, 4)
    fill(c, lg(c, 0, beam - 12, 0, beam + 2, '#8A4A1E', '#4A2410'))
    for (const x of [-124, 112]) {
      rr(c, x, beam - 14, 12, 18, 3)
      fill(c, K.gold(c, beam - 14, beam + 4))
    }
    const bells: Array<[number, number]> = [
      [-84, 1.15],
      [-42, 1.0],
      [0, 0.88],
      [40, 0.76],
      [76, 0.64]
    ]
    const P = 0.42
    const T0 = 0.5
    bells.forEach(([x, k], i) => {
      const hit = T0 + i * P
      const dt = t - hit
      const sw = s.still ? 0 : dt > 0 ? Math.sin(dt * 18) * Math.exp(-dt * 3.5) * 0.2 : 0
      c.save()
      c.translate(x, beam + 2)
      c.rotate(sw)
      c.beginPath()
      c.moveTo(0, 0)
      c.lineTo(0, 10)
      stroke(c, '#3A2A1A', 2)
      c.scale(k, k)
      const bell = (): void => {
        c.beginPath()
        c.moveTo(-14, 12)
        c.lineTo(14, 12)
        c.quadraticCurveTo(22, 40, 24, 62)
        c.quadraticCurveTo(0, 54, -24, 62)
        c.quadraticCurveTo(-22, 40, -14, 12)
        c.closePath()
      }
      drop(s, 0.35, 6, 3)
      bell()
      fill(c, lg(c, -24, 0, 24, 0, shade(col, -0.45), shade(col, 0.15), '#9CC2A8', shade(col, -0.4)))
      noShadow(c)
      for (let r = 0; r < 3; r += 1) {
        for (let q = 0; q < 3; q += 1) {
          K.circ(c, -9 + q * 9, 22 + r * 9, 2)
          fill(c, rgba('#1E3A30', 0.6))
        }
      }
      rr(c, -4, 4, 8, 9, 2)
      fill(c, shade(col, -0.3))
      c.restore()
      if (!s.still && dt > 0 && dt < 0.8) {
        const u = dt / 0.8
        c.save()
        c.globalAlpha *= (1 - u) * 0.8
        K.ell(c, x, beam + 2 + 50 * k, 20 + u * 34, 8 + u * 12)
        stroke(c, '#E8F0E6', 2)
        c.restore()
      }
    })
    if (!s.still) {
      const k = K.clamp(Math.floor((t - T0 + 0.2) / P), 0, bells.length - 1)
      const ph = ((t - T0 + 0.2) % P) / P
      const [bx, bk] = bells[k]
      const back = Math.sin(ph * PI) * 0.6
      c.save()
      c.translate(bx - 30 * bk, beam + 64 * bk)
      c.rotate(-0.9 - back)
      rr(c, -2, -46, 4, 46, 2)
      fill(c, '#8A5A2B')
      rrc(c, 0, -48, 14, 9, 3)
      fill(c, '#5A3A1E')
      c.restore()
    }
    c.restore()
    const te = s.still ? 1 : ease.out3(seg(t, 0.2, 0.5))
    if (te > 0) {
      c.save()
      c.globalAlpha *= te
      brushText(s, s.str('text', '编钟'), 0, 80, 26, INK, 120, 8)
      c.restore()
    }
  }
})

const SHICHEN = ['子', '丑', '寅', '卯', '辰', '巳', '午', '未', '申', '酉', '戌', '亥']

add({
  id: 'pk-history-sundial',
  name: '日晷',
  box: [230, 190],
  at: [0.5, 0.28],
  kw: '日晷 时辰 古代计时 午时 时间 古代 时刻 子丑寅卯',
  note: '石质日晷盘上，晷针的影子从辰时慢慢扫到你设的时辰，经过的刻度依次亮起；上方大字写出当前时辰（默认午时）',
  params: [K.pSelect('pick', '停在哪个时辰', '6', SHICHEN.map((n, i) => [String(i), `${n}时`] as [string, string])), pColor('accent', '高亮色', ZHU)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', ZHU)
    const pick = K.clamp(Math.round(Number(s.str('pick', '6')) || 0), 0, 11)
    const e = ease.back(s.in(0.35), 1.4)
    const from = (pick + 10) % 12
    const u = s.still ? 1 : ease.io2(seg(t, 0.4, 1.5))
    const idx = from + ((pick - from + 12) % 12) * u
    const ang = (idx / 12) * TAU - PI / 2
    const cy = 18
    const RX = 96
    const RY = 52
    c.save()
    K.scaleAt(c, 0, cy, Math.max(0.001, e))
    drop(s, 0.4, 14, 6)
    K.ell(c, 0, cy + 10, RX + 4, RY + 4)
    fill(c, '#6A6458')
    noShadow(c)
    K.ell(c, 0, cy, RX, RY)
    fill(c, K.rg(c, -20, cy - 16, 6, RX, '#E6DFD0', '#C9C0AE', '#A39A88'))
    K.ell(c, 0, cy, RX - 16, RY - 9)
    stroke(c, 'rgba(60,50,40,0.35)', 1.2)
    SHICHEN.forEach((n, i) => {
      const a = (i / 12) * TAU - PI / 2
      const x = Math.cos(a) * (RX - 8)
      const y = cy + Math.sin(a) * (RY - 5)
      const passed = ((i - from + 12) % 12) <= ((pick - from + 12) % 12) * u + 0.001
      const cur = i === pick && u >= 1
      text(s, n, x, y, { size: cur ? 15 : 11, font: F.song, weight: 900, fill: cur ? col : passed ? '#3A2A1A' : 'rgba(60,50,40,0.45)' })
      c.beginPath()
      c.moveTo(Math.cos(a) * (RX - 24), cy + Math.sin(a) * (RY - 14))
      c.lineTo(Math.cos(a) * (RX - 32), cy + Math.sin(a) * (RY - 18))
      stroke(c, 'rgba(60,50,40,0.45)', 1.4)
    })
    c.save()
    c.globalAlpha *= 0.55
    c.beginPath()
    c.moveTo(0, cy)
    c.lineTo(Math.cos(ang - 0.06) * (RX - 26), cy + Math.sin(ang - 0.06) * (RY - 16))
    c.lineTo(Math.cos(ang + 0.06) * (RX - 26), cy + Math.sin(ang + 0.06) * (RY - 16))
    c.closePath()
    fill(c, '#2A241E')
    c.restore()
    c.beginPath()
    c.moveTo(0, cy)
    c.lineTo(0, cy - 54)
    stroke(c, K.chrome(c, cy - 54, cy, -2, 2), 3.4)
    K.circ(c, 0, cy, 4)
    fill(c, '#5A5048')
    c.restore()
    const te = s.still ? 1 : ease.back(seg(t, 1.4, 1.7), 2)
    if (te > 0) {
      c.save()
      K.scaleAt(c, 0, -62, Math.max(0.001, te))
      brushText(s, `${SHICHEN[pick]}时`, 0, -62, 34, col, 120, 6)
      c.restore()
    }
  }
})

add({
  id: 'pk-history-portal',
  name: '穿越回古代',
  box: [230, 200],
  at: [0.5, 0.3],
  kw: '穿越 时空 回到古代 时光机 时间隧道 历史 如果 假如',
  note: '一个水墨漩涡越转越快，古钱、时辰字和金点被一圈圈卷进中心，中心亮起金光，「穿越回古代」从光里浮出来',
  params: [pText('text', '文字', '穿越回古代'), pColor('accent', '光色', '#F3D27A')],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', '#F3D27A')
    const e = ease.out3(s.in(0.4))
    const sp = s.still ? 0 : t * (1.2 + Math.min(1, t) * 1.8)
    const cy = -10
    c.save()
    c.globalAlpha *= e
    // 漩涡底：一块宣纸色的旋涡光晕，墨线压在上面（深色视频上也看得见）
    K.ell(c, 0, cy, 100, 74)
    fill(c, K.rg(c, 0, cy, 10, 100, rgba(XUAN, 0.75), rgba(XUAN, 0.35), rgba(XUAN, 0)))
    for (let k = 0; k < 5; k += 1) {
      c.beginPath()
      const pts: Pt[] = []
      for (let i = 0; i <= 60; i += 1) {
        const u = i / 60
        const a = sp + k * (TAU / 5) + u * TAU * 1.2
        const r = 8 + u * 86
        pts.push([Math.cos(a) * r, cy + Math.sin(a) * r * 0.72])
      }
      K.smoothOpen(c, pts)
      stroke(c, rgba(INK, 0.8 - k * 0.1), 7 - k)
    }
    for (let i = 0; i < 14; i += 1) {
      const ph = s.still ? K.rnd(i, 3) : ((t * 0.45 + K.rnd(i, 3)) % 1)
      const r = 90 * (1 - ph)
      const a = sp * 1.3 + K.rnd(i, 4) * TAU + ph * 3
      const x = Math.cos(a) * r
      const y = cy + Math.sin(a) * r * 0.72
      c.save()
      c.globalAlpha *= Math.sin(ph * PI)
      if (i % 3 === 0) text(s, SHICHEN[i % 12], x, y, { size: 12 * (1 - ph * 0.6), font: F.song, weight: 900, fill: col })
      else {
        K.circ(c, x, y, 2.4 * (1 - ph * 0.5))
        fill(c, col)
      }
      c.restore()
    }
    const glowU = s.still ? 1 : c01(t / 1.2)
    K.circ(c, 0, cy, 40)
    fill(c, K.rg(c, 0, cy, 0, 40, rgba('#FFF6D8', 0.95 * glowU), rgba(col, 0.5 * glowU), rgba(col, 0)))
    c.restore()
    const te = s.still ? 1 : ease.out3(seg(t, 0.9, 1.4))
    if (te > 0) {
      c.save()
      c.globalAlpha *= te
      K.scaleAt(c, 0, cy, K.lerp(0.4, 1, ease.back(te, 1.4)))
      brushText(s, s.str('text', '穿越回古代'), 0, cy, 30, DARKRED, 200, 4)
      c.restore()
    }
  }
})

add({
  id: 'pk-history-year',
  name: '公元纪年',
  box: [240, 130],
  at: [0.5, 0.2],
  kw: '公元 年份 公元前 年代 纪年 历史事件 那一年 时间',
  note: '「公元前」小字先出，年份数字从 0 滚到 221，一笔朱砂下划线扫过，下面一行事件说明；都能改',
  params: [pText('text', '前缀', '公元前'), pText('num', '年份', '221'), pText('text2', '事件', '秦统一六国')],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const e = ease.out3(s.in(0.3))
    const nu = s.still ? 1 : ease.out3(seg(t, 0.25, 1.2))
    c.save()
    c.globalAlpha *= e
    text(s, s.str('text', '公元前'), -70, -16, { size: 18, font: F.song, weight: 900, fill: XUAN, st: [[INK, 5]], align: 'right' })
    const w = text(s, `${K.countUp(s.str('num', '221'), nu)}`, -62, -10, { size: 62, font: F.song, weight: 900, fill: XUAN, st: [[INK, 8]], sh: ['rgba(0,0,0,0.4)', 8, 3], align: 'left', maxW: 150 })
    text(s, '年', -62 + w + 18, -2, { size: 22, font: F.song, weight: 900, fill: XUAN, st: [[INK, 5]] })
    const lu = s.still ? 1 : ease.out2(seg(t, 1.1, 1.5))
    if (lu > 0) {
      c.beginPath()
      const x0 = -110
      const x1 = K.lerp(x0, 110, lu)
      c.moveTo(x0, 26)
      for (let x = x0; x <= x1; x += 4) c.lineTo(x, 26 + K.noise(x * 0.06, 2) * 1.2 - (x - x0) * 0.015)
      for (let x = x1; x >= x0; x -= 4) c.lineTo(x, 32 + K.noise(x * 0.06, 9) * 1.2 - (x - x0) * 0.015 - Math.sin(((x - x0) / 220) * PI) * 2)
      c.closePath()
      fill(c, ZHU)
    }
    const te = s.still ? 1 : ease.out3(seg(t, 1.3, 1.6))
    if (te > 0) {
      c.save()
      c.globalAlpha *= te
      text(s, s.str('text2', '秦统一六国'), 0, 50, { size: 16, font: F.song, weight: 900, fill: XUAN, st: [[INK, 5]], sp: 4, maxW: 200 })
      c.restore()
    }
    c.restore()
  }
})

/** 古人半身剪影（冠 + 发髻 + 交领），原点在头像框中心 */
function ancient(c: CanvasRenderingContext2D, r: number, ink: string): void {
  c.save()
  c.beginPath()
  c.arc(0, 0, r, 0, TAU)
  c.clip()
  c.fillStyle = ink
  c.beginPath()
  c.ellipse(0, r * 0.95, r * 0.95, r * 0.6, 0, 0, TAU)
  c.fill()
  c.beginPath()
  c.ellipse(0, -r * 0.08, r * 0.3, r * 0.36, 0, 0, TAU)
  c.fill()
  rr(c, -r * 0.42, -r * 0.62, r * 0.84, r * 0.12, r * 0.04)
  c.fill()
  rr(c, -r * 0.14, -r * 0.6, r * 0.28, r * 0.2, r * 0.05)
  c.fill()
  for (let i = 0; i < 4; i += 1) {
    rr(c, -r * 0.34 + i * r * 0.2, -r * 0.5, r * 0.04, r * 0.26, r * 0.02)
    c.fill()
  }
  c.strokeStyle = XUAN
  c.lineWidth = r * 0.05
  c.beginPath()
  c.moveTo(-r * 0.3, r * 0.42)
  c.lineTo(0, r * 0.78)
  c.lineTo(r * 0.3, r * 0.42)
  c.stroke()
  c.restore()
}

add({
  id: 'pk-history-figure',
  name: '人物介绍',
  box: [250, 130],
  at: [0.5, 0.78],
  kw: '人物 历史人物 介绍 皇帝 名人 生卒年 名牌 字幕条',
  note: '描金圆框里一个水墨古人剪影先弹出，右边的介绍条从剪影后面滑出来：名字、生卒年、一句称号，像博物馆的人物铭牌',
  params: [pText('text', '名字', '秦始皇 · 嬴政'), pText('text2', '生卒年', '前259 — 前210'), pText('text3', '称号', '千古一帝')],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const pe = s.still ? 1 : ease.back(seg(t, 0, 0.4), 1.8)
    const ce = s.still ? 1 : ease.out3(seg(t, 0.3, 0.8))
    const px = -78
    if (ce > 0) {
      c.save()
      c.beginPath()
      c.rect(px, -60, 220, 120)
      c.clip()
      c.translate((1 - ce) * -150, 0)
      const bar = (): void => rr(c, px, -40, 200, 80, 10)
      drop(s, 0.4, 12, 5)
      bar()
      fill(c, lg(c, 0, -40, 0, 40, '#2A2420', INK))
      noShadow(c)
      bar()
      stroke(c, K.gold(c, -40, 40), 1.4)
      text(s, s.str('text', '秦始皇 · 嬴政'), px + 56, -14, { size: 19, font: F.song, weight: 900, fill: XUAN, align: 'left', maxW: 140 })
      text(s, s.str('text2', '前259 — 前210'), px + 56, 10, { size: 11, font: F.song, weight: 700, fill: rgba(XUAN, 0.65), align: 'left', maxW: 140 })
      rrc(c, px + 172, 22, 50, 18, 2)
      fill(c, ZHU)
      text(s, s.str('text3', '千古一帝'), px + 172, 22.5, { size: 10, font: F.song, weight: 900, fill: '#FFF4E0', maxW: 46 })
      c.restore()
    }
    c.save()
    K.scaleAt(c, px, 0, Math.max(0.001, pe))
    const disc = (): void => K.circ(c, px, 0, 46)
    cut(s, disc, { w: 3, edge: K.gold(c, -50, 50) })
    disc()
    fill(c, K.rg(c, px - 10, -12, 4, 48, '#FBF4E4', XUAN, '#DCCBA8'))
    c.save()
    c.translate(px, 2)
    ancient(c, 40, rgba(INK, 0.88))
    c.restore()
    K.circ(c, px, 0, 46)
    stroke(c, K.gold(c, -46, 46), 3)
    c.restore()
  }
})

add({
  id: 'pk-history-sword',
  name: '剑出鞘',
  box: [260, 120],
  at: [0.5, 0.26],
  kw: '宝剑 剑 出鞘 侠客 武侠 剑气 江湖 兵器',
  note: '剑鞘横着，长剑「锵」地往右拔出来，剑身上一道寒光从剑格滑到剑尖、带出几道剑气线，剑穗跟着甩',
  params: [pText('text', '文字', '剑出鞘'), pColor('accent', '剑鞘色', DARKRED)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', DARKRED)
    const e = ease.out3(s.in(0.3))
    const out = s.still ? 1 : ease.out3(seg(t, 0.4, 0.75))
    const sx = -120
    const hiltX = K.lerp(-40, 8, out)
    const sw = s.still ? 0.3 : Math.sin(t * TAU * 1.4) * 0.35 * (0.4 + 0.6 * (1 - seg(t, 0.8, 2)))
    c.save()
    c.globalAlpha *= e
    c.translate(0, 6)
    const sheath = (): void => {
      c.beginPath()
      c.moveTo(sx, -7)
      c.lineTo(-40, -8)
      c.lineTo(-40, 8)
      c.lineTo(sx, 7)
      c.quadraticCurveTo(sx - 8, 0, sx, -7)
      c.closePath()
    }
    drop(s, 0.4, 8, 4)
    sheath()
    fill(c, lg(c, 0, -8, 0, 8, shade(col, 0.25), col, shade(col, -0.35)))
    noShadow(c)
    for (const x of [sx + 8, -78, -46]) {
      rr(c, x - 4, -9, 8, 18, 2)
      fill(c, K.gold(c, -9, 9))
    }
    const bladeL = 150
    c.save()
    c.beginPath()
    c.rect(-40, -20, 200, 40)
    c.clip()
    c.beginPath()
    c.moveTo(hiltX + 8, -5)
    c.lineTo(hiltX + 8 + bladeL - 14, -4)
    c.lineTo(hiltX + 8 + bladeL, 0)
    c.lineTo(hiltX + 8 + bladeL - 14, 4)
    c.lineTo(hiltX + 8, 5)
    c.closePath()
    fill(c, K.chrome(c, -5, 5))
    c.beginPath()
    c.moveTo(hiltX + 8, 0)
    c.lineTo(hiltX + 8 + bladeL - 4, 0)
    stroke(c, 'rgba(90,100,110,0.6)', 0.8)
    if (out >= 1 || s.still) {
      const g = s.still ? 0.6 : seg(t, 0.75, 1.15)
      if (g > 0 && g < 1) {
        const gx = hiltX + 8 + bladeL * g
        c.fillStyle = K.rg(c, gx, 0, 0, 16, 'rgba(255,255,255,0.95)', 'rgba(255,255,255,0)')
        c.fillRect(gx - 16, -8, 32, 16)
      }
    }
    c.restore()
    rr(c, hiltX - 3, -16, 10, 32, 3)
    fill(c, K.gold(c, -16, 16))
    rr(c, hiltX - 46, -4.5, 44, 9, 4)
    fill(c, lg(c, 0, -4.5, 0, 4.5, '#3A2A1A', '#1A120A'))
    c.strokeStyle = rgba(XUAN, 0.35)
    c.lineWidth = 1
    for (let i = 0; i < 7; i += 1) {
      c.beginPath()
      c.moveTo(hiltX - 42 + i * 6, -4.5)
      c.lineTo(hiltX - 39 + i * 6, 4.5)
      c.stroke()
    }
    K.circ(c, hiltX - 48, 0, 6)
    fill(c, K.gold(c, -6, 6))
    c.save()
    c.translate(hiltX - 52, 2)
    c.rotate(sw)
    for (let i = 0; i < 7; i += 1) {
      c.beginPath()
      c.moveTo(-1 + i * 0.4, 0)
      c.lineTo(-6 + i * 1.6, 30)
      stroke(c, i % 2 ? ZHU : shade(ZHU, -0.25), 1.6)
    }
    c.restore()
    if (!s.still && out > 0.2 && t < 1.4) {
      c.save()
      c.globalAlpha *= 1 - seg(t, 0.9, 1.4)
      for (const [dy, l] of [
        [-18, 70],
        [16, 54],
        [-30, 40]
      ]) {
        c.beginPath()
        c.moveTo(hiltX + 30, dy)
        c.lineTo(hiltX + 30 + l * out, dy * 0.6)
        stroke(c, rgba('#DDEBFF', 0.8), 1.8)
      }
      c.restore()
    }
    c.restore()
    const te = s.still ? 1 : ease.out3(seg(t, 0.8, 1.1))
    if (te > 0) {
      c.save()
      c.globalAlpha *= te
      brushText(s, s.str('text', '剑出鞘'), 30, -36, 26, INK, 140, 6)
      c.restore()
    }
  }
})

add({
  id: 'pk-history-taiji',
  name: '太极八卦',
  box: [210, 210],
  at: [0.5, 0.28],
  kw: '太极 八卦 阴阳 道家 易经 周易 玄学 国学',
  note: '水墨太极图缓缓顺时针转，外圈八个卦象反方向慢慢转，整体像在呼吸一样微微明暗；下方「道法自然」',
  params: [pText('text', '文字', '道法自然')],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const e = ease.back(s.in(0.4), 1.4)
    const rot = s.still ? 0.3 : t * 0.6
    const cy = -10
    const R = 46
    c.save()
    K.scaleAt(c, 0, cy, Math.max(0.001, e))
    const bg = (): void => K.circ(c, 0, cy, 90)
    drop(s, 0.35, 14, 6)
    bg()
    fill(c, K.rg(c, -20, cy - 24, 6, 92, '#FBF4E4', XUAN, '#D9C9A6'))
    noShadow(c)
    const tri = [7, 6, 5, 4, 3, 2, 1, 0]
    tri.forEach((code, i) => {
      const a = -rot * 0.5 + (i / 8) * TAU - PI / 2
      c.save()
      c.translate(Math.cos(a) * 70, cy + Math.sin(a) * 70)
      c.rotate(a + PI / 2)
      for (let k = 0; k < 3; k += 1) {
        const solid = (code >> (2 - k)) & 1
        const y = -6 + k * 6
        if (solid) {
          rr(c, -11, y - 1.8, 22, 3.6, 1)
          fill(c, INK)
        } else {
          rr(c, -11, y - 1.8, 9, 3.6, 1)
          fill(c, INK)
          rr(c, 2, y - 1.8, 9, 3.6, 1)
          fill(c, INK)
        }
      }
      c.restore()
    })
    c.save()
    c.translate(0, cy)
    c.rotate(rot)
    K.circ(c, 0, 0, R + 3)
    fill(c, INK)
    c.beginPath()
    c.arc(0, 0, R, -PI / 2, PI / 2)
    c.arc(0, R / 2, R / 2, PI / 2, -PI / 2, true)
    c.arc(0, -R / 2, R / 2, PI / 2, -PI / 2)
    c.closePath()
    fill(c, XUAN)
    K.circ(c, 0, -R / 2, R * 0.13)
    fill(c, INK)
    K.circ(c, 0, R / 2, R * 0.13)
    fill(c, XUAN)
    c.restore()
    c.restore()
    const te = s.still ? 1 : ease.out3(seg(t, 0.6, 1.0))
    if (te > 0) {
      c.save()
      c.globalAlpha *= te
      brushText(s, s.str('text', '道法自然'), 0, 96, 24, INK, 170, 6)
      c.restore()
    }
  }
})

add({
  id: 'pk-history-porcelain',
  name: '国宝青花',
  box: [200, 230],
  at: [0.78, 0.3],
  kw: '青花瓷 国宝 文物 瓷器 博物馆 展品 元青花 收藏',
  note: '展台上的青花梅瓶，顶上的射灯「啪」地打开照下来，瓷面过一道高光；旁边铭牌「国宝 · 元青花」滑出来',
  params: [pText('text', '铭牌大字', '国宝'), pText('text2', '铭牌小字', '元 · 青花缠枝牡丹纹梅瓶'), pColor('accent', '青花色', '#2B4C9A')],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const blue = s.col('accent', '#2B4C9A')
    const light = s.still ? 1 : t < 0.35 ? 0 : t < 0.4 ? 1 : t < 0.46 ? 0.25 : ease.out2(seg(t, 0.46, 0.7))
    const e = ease.out3(s.in(0.3))
    c.save()
    c.globalAlpha *= e
    if (light > 0) {
      c.save()
      c.globalAlpha *= light * 0.8
      K.poly(c, [-14, -112, 14, -112, 70, 80, -70, 80])
      fill(c, lg(c, 0, -112, 0, 80, 'rgba(255,246,220,0.55)', 'rgba(255,246,220,0)'))
      K.ell(c, 0, 74, 70, 10)
      fill(c, 'rgba(255,246,220,0.35)')
      c.restore()
    }
    rr(c, -18, -118, 36, 10, 4)
    fill(c, '#2A2D33')
    rr(c, -44, 62, 88, 12, 3)
    drop(s, 0.35, 8, 3)
    fill(c, lg(c, 0, 62, 0, 74, '#5A2E12', '#3A1C0A'))
    noShadow(c)
    rr(c, -36, 74, 72, 8, 2)
    fill(c, '#3A1C0A')
    const vase = (): void => {
      c.beginPath()
      c.moveTo(-10, -86)
      c.lineTo(10, -86)
      c.lineTo(10, -76)
      c.bezierCurveTo(44, -70, 50, -36, 40, 4)
      c.bezierCurveTo(32, 36, 22, 54, 18, 62)
      c.lineTo(-18, 62)
      c.bezierCurveTo(-22, 54, -32, 36, -40, 4)
      c.bezierCurveTo(-50, -36, -44, -70, -10, -76)
      c.closePath()
    }
    vase()
    fill(c, lg(c, -50, 0, 50, 0, '#DCE3EC', '#FFFFFF', '#E8EDF3', '#B9C4D2'))
    c.save()
    vase()
    c.clip()
    c.strokeStyle = blue
    c.fillStyle = blue
    c.lineWidth = 2.4
    for (const y of [-62, -56, 40, 46]) {
      c.beginPath()
      c.moveTo(-50, y)
      c.lineTo(50, y)
      c.stroke()
    }
    for (let i = 0; i < 5; i += 1) {
      const x = -36 + i * 18
      c.beginPath()
      c.moveTo(x, -56)
      c.lineTo(x + 9, -48)
      c.lineTo(x + 18, -56)
      c.stroke()
    }
    c.beginPath()
    c.moveTo(-46, -10)
    c.bezierCurveTo(-24, -40, -6, 10, 12, -16)
    c.bezierCurveTo(24, -34, 36, -6, 48, -20)
    c.stroke()
    for (const [x, y, r] of [
      [-18, -6, 11],
      [22, -14, 9],
      [-2, 20, 8]
    ]) {
      for (let k = 0; k < 6; k += 1) {
        const a = (k / 6) * TAU
        K.ell(c, x + Math.cos(a) * r * 0.6, y + Math.sin(a) * r * 0.6, r * 0.5, r * 0.3, a)
        c.fill()
      }
      K.circ(c, x, y, r * 0.3)
      fill(c, '#FFFFFF')
    }
    for (let i = 0; i < 4; i += 1) {
      K.ell(c, -30 + i * 20, 26 + (i % 2) * 6, 6, 3, 0.6)
      c.fill()
    }
    c.restore()
    K.glint(s, vase, s.still ? -1 : seg(s.ph(2.6, 0.5), 0, 0.4), 60, 10, 0.5)
    c.restore()
    const pe = s.still ? 1 : ease.out3(seg(t, 0.8, 1.1))
    if (pe > 0) {
      c.save()
      c.globalAlpha *= pe
      c.translate((1 - pe) * 20, 0)
      const plaque = (): void => rr(c, 34, 0, 64, 50, 4)
      drop(s, 0.35, 8, 3)
      plaque()
      fill(c, lg(c, 0, 0, 0, 50, '#2A2420', INK))
      noShadow(c)
      plaque()
      stroke(c, K.gold(c, 0, 50), 1.2)
      text(s, s.str('text', '国宝'), 66, 16, { size: 15, font: F.song, weight: 900, fill: '#F3D27A', sp: 4, maxW: 56 })
      text(s, s.str('text2', '元 · 青花缠枝牡丹纹梅瓶'), 66, 36, { size: 6.5, font: F.song, weight: 700, fill: rgba(XUAN, 0.8), maxW: 58 })
      c.restore()
    }
  }
})

/** 白鸽（朝右飞），flap -1..1 = 翅膀位置 */
function dove(s: S, flap: number): void {
  const c = s.c
  const edge = 'rgba(70,82,104,0.55)'
  // 翅膀：前缘一道弧到翅尖，后缘几瓣羽毛收回肩膀
  const wing = (front: boolean): void => {
    c.save()
    c.translate(front ? 2 : 6, front ? -5 : -8)
    c.rotate(front ? 0.05 - flap * 0.55 : 0.4 - flap * 0.45)
    c.beginPath()
    c.moveTo(7, 0)
    c.bezierCurveTo(6, -20, -6, -40, -28, -48)
    c.quadraticCurveTo(-30, -36, -19, -35)
    c.quadraticCurveTo(-27, -25, -15, -24)
    c.quadraticCurveTo(-21, -13, -10, -13)
    c.quadraticCurveTo(-12, -3, -8, 2)
    c.closePath()
    fill(c, front ? lg(c, -28, -48, 6, 0, '#E7ECF3', '#FFFFFF') : '#C9D1DE')
    stroke(c, edge, 1.3)
    c.restore()
  }
  wing(false)
  // 扇形尾羽
  for (const [a, col] of [[-0.34, '#DCE2EC'], [0.02, '#EFF2F7'], [0.36, '#FFFFFF']] as Array<[number, string]>) {
    c.save()
    c.translate(-12, 4)
    c.rotate(a)
    c.beginPath()
    c.moveTo(0, -5)
    c.quadraticCurveTo(-18, -7, -28, -4)
    c.quadraticCurveTo(-32, 0, -28, 4)
    c.quadraticCurveTo(-18, 5, 0, 5)
    c.closePath()
    fill(c, col)
    stroke(c, edge, 1.1)
    c.restore()
  }
  // 身子和头
  c.beginPath()
  c.moveTo(20, -18)
  c.bezierCurveTo(30, -18, 33, -8, 29, -3)
  c.bezierCurveTo(27, 8, 16, 15, 2, 14)
  c.bezierCurveTo(-8, 13, -16, 9, -17, 4)
  c.bezierCurveTo(-12, -4, 0, -5, 9, -8)
  c.bezierCurveTo(10, -14, 14, -18, 20, -18)
  c.closePath()
  drop(s, 0.3, 8, 4)
  fill(c, lg(c, 0, -18, 0, 15, '#FFFFFF', '#E6EAF1'))
  noShadow(c)
  stroke(c, edge, 1.3)
  K.circ(c, 23, -11, 2)
  fill(c, INK)
  K.poly(c, [30, -10, 39, -7, 30, -5])
  fill(c, '#EFA23C')
  wing(true)
}

add({
  id: 'pk-history-dove',
  name: '飞鸽传书',
  box: [240, 180],
  at: [0.5, 0.26],
  kw: '飞鸽传书 信鸽 书信 消息 传信 古代通信 家书 鸽子',
  note: '白鸽扑着翅膀从左边飞进来，腿上系着一小卷信笺随着飞行晃荡，飞到中间悬停扑翅；下方「飞鸽传书」',
  params: [pText('text', '文字', '飞鸽传书')],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const u = s.still ? 1 : ease.out3(seg(t, 0, 1.1))
    const x = K.lerp(-200, 10, u)
    const y = K.lerp(30, -10, u) + (s.still ? 0 : Math.sin(t * TAU * 1.6) * 5)
    const flap = s.still ? 0.3 : Math.sin(t * TAU * (u < 1 ? 3.2 : 2.4))
    c.save()
    c.translate(x, y)
    c.rotate((1 - u) * -0.18)
    c.scale(1.4, 1.4)
    c.save()
    c.translate(-2, 8)
    c.rotate(s.still ? 0.2 : Math.sin(t * TAU * 1.6 - 0.8) * 0.3)
    c.beginPath()
    c.moveTo(0, 0)
    c.lineTo(0, 10)
    stroke(c, '#8A6A4A', 1.2)
    rr(c, -4, 9, 8, 16, 3)
    fill(c, lg(c, -4, 0, 4, 0, '#E9DCC0', '#FBF4E4', '#D9C8A2'))
    rr(c, -4.5, 15, 9, 3, 1)
    fill(c, ZHU)
    c.restore()
    dove(s, flap)
    c.restore()
    const te = s.still ? 1 : ease.out3(seg(t, 1.0, 1.4))
    if (te > 0) {
      c.save()
      c.globalAlpha *= te
      brushText(s, s.str('text', '飞鸽传书'), 0, 64, 28, INK, 180, 6)
      c.restore()
    }
  }
})

add({
  id: 'pk-history-auspicious',
  name: '盛世祥云',
  box: [250, 140],
  at: [0.5, 0.2],
  kw: '祥云 盛世 吉祥 古风 装饰 云纹 国潮 大唐',
  note: '描金的祥云纹一朵朵从两边飘出来、慢慢浮动，中间朱红底金字「盛世」，周围点点金光闪烁',
  params: [pText('text', '中间字', '盛世'), pColor('accent', '底色', ZHU)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', ZHU)
    const clouds: Array<[number, number, number, number]> = [
      [-96, -20, 2.2, 0.2],
      [-72, 26, 1.6, 0.35],
      [96, -24, 2.0, 0.3],
      [74, 24, 1.7, 0.45],
      [-110, 4, 1.2, 0.55],
      [112, 6, 1.3, 0.6]
    ]
    clouds.forEach(([x, y, k, t0], i) => {
      const u = s.still ? 1 : ease.out3(seg(t, t0, t0 + 0.5))
      if (u <= 0) return
      const fx = s.still ? 0 : Math.sin(t * 1.2 + i) * 4
      c.save()
      c.globalAlpha *= u
      c.translate((1 - u) * (x > 0 ? 40 : -40) + fx, Math.cos(t * 1.1 + i) * 2)
      cloudMotif(c, x, y, k, rgba('#3A2A10', 0.5), 7)
      cloudMotif(c, x, y, k, K.gold(c, y - 20, y + 20), 3.4)
      c.restore()
    })
    const pe = s.still ? 1 : ease.back(seg(t, 0, 0.4), 1.8)
    c.save()
    K.scaleAt(c, 0, 0, Math.max(0.001, pe))
    const plate = (): void => rrc(c, 0, 0, 100, 56, 6)
    cut(s, plate, { w: 3, edge: K.gold(c, -28, 28) })
    plate()
    fill(c, lg(c, 0, -28, 0, 28, shade(col, 0.15), col, shade(col, -0.25)))
    rrc(c, 0, 0, 90, 46, 4)
    stroke(c, K.gold(c, -23, 23), 1.4)
    text(s, s.str('text', '盛世'), 0, 1, { size: 30, font: F.brush, weight: 400, fill: K.gold(c, -16, 16), sh: ['rgba(60,0,0,0.5)', 3, 1.5], sp: 6, maxW: 84 })
    c.restore()
    for (const [x, y, o] of [
      [-40, -44, 0],
      [44, 40, 0.4],
      [-18, 48, 0.7],
      [60, -40, 0.2]
    ]) {
      K.twinkle(s, x, y, 4.5, '#FFE9A8', 1.3, o)
    }
  }
})

add({
  id: 'pk-history-dig',
  name: '考古发掘',
  box: [230, 170],
  at: [0.5, 0.28],
  kw: '考古 发掘 出土 文物 遗址 挖掘 发现 历史真相',
  note: '一把小刷子在土层上来回扫，沙粒被扫开飞散，底下一点点露出一枚玉璧；露全后玉璧亮一下，标签「出土」',
  params: [pText('text', '标签', '出土'), pColor('accent', '玉色', JADE)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const jade = s.col('accent', JADE)
    const e = ease.out3(s.in(0.3))
    const rev = s.still ? 1 : ease.io2(seg(t, 0.4, 1.6))
    const bx = 0
    const by = 10
    c.save()
    c.globalAlpha *= e
    const ground = (): void => rrc(c, 0, 20, 210, 120, 16)
    drop(s, 0.35, 12, 5)
    ground()
    fill(c, lg(c, 0, -40, 0, 80, '#B8946A', '#8A6A44'))
    noShadow(c)
    c.save()
    ground()
    c.clip()
    c.strokeStyle = 'rgba(70,50,30,0.35)'
    c.lineWidth = 2
    for (const y of [-14, 46, 66]) {
      c.beginPath()
      c.moveTo(-110, y)
      c.bezierCurveTo(-40, y - 6, 30, y + 6, 110, y - 2)
      c.stroke()
    }
    const disc = (): void => {
      c.beginPath()
      c.arc(bx, by, 42, 0, TAU)
      c.moveTo(bx + 14, by)
      c.arc(bx, by, 14, 0, TAU, true)
    }
    disc()
    fill(c, K.rg(c, bx - 12, by - 14, 4, 46, shade(jade, 0.45), jade, shade(jade, -0.3)))
    c.strokeStyle = rgba(shade(jade, -0.45), 0.5)
    c.lineWidth = 1.2
    for (let i = 0; i < 16; i += 1) {
      const a = (i / 16) * TAU
      c.beginPath()
      c.arc(bx + Math.cos(a) * 28, by + Math.sin(a) * 28, 4, 0, TAU)
      c.stroke()
    }
    for (let i = 0; i < 110; i += 1) {
      const a = K.rnd(i, 3) * TAU
      const r = Math.sqrt(K.rnd(i, 4)) * 56
      const x = bx + Math.cos(a) * r
      const y = by + Math.sin(a) * r
      const cleared = (x - bx + 60) / 120 < rev * 1.15 - K.rnd(i, 5) * 0.15
      if (cleared) continue
      K.circ(c, x, y, 3 + K.rnd(i, 6) * 4)
      fill(c, K.rnd(i, 7) > 0.5 ? '#9C7A50' : '#B08A5E')
    }
    c.restore()
    if (!s.still && rev > 0 && rev < 1) {
      const fx = bx - 60 + rev * 130
      const bxx = fx + Math.sin(t * 22) * 10
      for (let i = 0; i < 8; i += 1) {
        const ph = ((t * 3 + i / 8) % 1)
        c.save()
        c.globalAlpha *= 1 - ph
        K.circ(c, bxx + 10 + ph * 40 * (0.5 + K.rnd(i, 9)), by - 20 - ph * 30 + K.rnd(i, 8) * 30, 2)
        fill(c, '#C9A57A')
        c.restore()
      }
      c.save()
      c.translate(bxx, by - 30)
      c.rotate(0.5 + Math.sin(t * 22) * 0.15)
      rr(c, -3, -46, 6, 40, 3)
      fill(c, '#8A5A2B')
      rr(c, -10, -8, 20, 10, 3)
      fill(c, '#5A3A1E')
      for (let k = 0; k < 7; k += 1) {
        c.beginPath()
        c.moveTo(-9 + k * 3, 2)
        c.lineTo(-10 + k * 3.4, 14)
        stroke(c, '#E9DCC0', 1.6)
      }
      c.restore()
    }
    c.restore()
    const le = s.still ? 1 : ease.back(seg(t, 1.6, 1.9), 2.2)
    if (le > 0) {
      c.save()
      K.glow(s, rgba(jade, 0.6 * (s.still ? 0 : 1 - seg(t, 1.6, 2.4))), 18)
      K.scaleAt(c, 78, -42, Math.max(0.001, le))
      rrc(c, 78, -42, 56, 26, 3)
      fill(c, ZHU)
      text(s, s.str('text', '出土'), 78, -41.5, { size: 14, font: F.song, weight: 900, fill: '#FFF4E0', sp: 4 })
      c.restore()
    }
  }
})

add({
  id: 'pk-history-exam',
  name: '金榜题名',
  box: [240, 190],
  at: [0.5, 0.26],
  kw: '金榜题名 科举 状元 放榜 考中 高中 及第 上榜',
  note: '红底黄榜从上往下展开，「金榜」两个大字先出，名字一行行写上去，最后「状元」那一行描金放大、闪一下',
  params: [pText('text', '榜首名字', '张三'), pText('text2', '称号', '状元'), pText('text3', '榜头', '金榜')],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const u = s.still ? 1 : ease.out3(seg(t, 0.1, 0.7))
    const W = 200
    const H = 160
    const top = -84
    const h = H * u
    c.save()
    drop(s, 0.4, 14, 6)
    rr(c, -W / 2, top, W, Math.max(2, h), 4)
    fill(c, lg(c, 0, top, 0, top + H, '#C8322A', '#8A1F1A'))
    noShadow(c)
    c.save()
    rr(c, -W / 2, top, W, Math.max(2, h), 4)
    c.clip()
    rr(c, -W / 2 + 10, top + 10, W - 20, H - 20, 3)
    fill(c, lg(c, 0, top, 0, top + H, '#FBE7A8', '#F2D27A'))
    text(s, s.str('text3', '金榜'), 0, top + 32, { size: 26, font: F.brush, weight: 400, fill: DARKRED, sp: 10 })
    const rows = [`${s.str('text2', '状元')} ${s.str('text', '张三')}`, '榜眼 李四', '探花 王五']
    rows.forEach((row, i) => {
      const ru = s.still ? 1 : ease.out3(seg(t, 0.75 + i * 0.25, 1.0 + i * 0.25))
      if (ru <= 0) return
      const y = top + 66 + i * 26
      c.save()
      c.globalAlpha *= ru
      if (i === 0) {
        const pop = s.still ? 1 : 1 + Math.sin(seg(t, 1.5, 1.8) * PI) * 0.12
        K.scaleAt(c, 0, y, pop)
        rrc(c, 0, y, 150, 26, 3)
        fill(c, lg(c, 0, y - 13, 0, y + 13, '#C8322A', DARKRED))
        text(s, row, 0, y + 0.5, { size: 17, font: F.song, weight: 900, fill: K.gold(c, y - 9, y + 9), sp: 2, maxW: 140 })
      } else text(s, row, 0, y, { size: 15, font: F.song, weight: 900, fill: DARKRED, maxW: 160 })
      c.restore()
    })
    c.restore()
    c.save()
    c.translate(0, top - 2)
    c.rotate(PI / 2)
    roller(c, 0, 0, W + 14)
    c.restore()
    c.restore()
    if (!s.still) K.sparks(s, { n: 10, y: top + 66, t0: 1.5, dur: 0.6, r0: 40, r1: 90, size: 3, colors: ['#FFE9A8', '#FFFFFF'], kind: 'star', seed: 41 })
  }
})

add({
  id: 'pk-history-xiangqi',
  name: '将军',
  box: [210, 170],
  at: [0.5, 0.28],
  kw: '象棋 将军 棋子 博弈 对决 帅 兵 楚河汉界',
  note: '一枚红色象棋子「帅」高高落下，「啪」地拍在棋盘上，棋盘震出裂纹和一圈冲击波，上方弹出「将军！」',
  params: [pText('text', '棋子字', '帅'), pText('text2', '喊话', '将军！')],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const hit = 0.55
    const fu = s.still ? 1 : ease.in3(seg(t, 0.1, hit))
    const after = s.still ? 1 : seg(t, hit, hit + 0.35)
    const shake = s.still ? 0 : t > hit ? Math.sin((t - hit) * 70) * (1 - after) * 3 : 0
    c.save()
    c.translate(shake, 0)
    const board = (): void => K.poly(c, [-100, 30, 100, 30, 80, 70, -80, 70])
    drop(s, 0.4, 12, 5)
    board()
    fill(c, lg(c, 0, 30, 0, 70, '#E8C88E', '#C9A060'))
    noShadow(c)
    c.strokeStyle = 'rgba(90,50,20,0.55)'
    c.lineWidth = 1.2
    c.beginPath()
    for (let i = 0; i <= 4; i += 1) {
      const y = 30 + i * 10
      const k = i / 4
      c.moveTo(-100 + k * 20, y)
      c.lineTo(100 - k * 20, y)
    }
    for (let i = 0; i <= 8; i += 1) {
      const xt = -100 + i * 25
      const xb = -80 + i * 20
      c.moveTo(xt, 30)
      c.lineTo(xb, 70)
    }
    c.stroke()
    if (after > 0) {
      c.strokeStyle = 'rgba(60,30,10,0.7)'
      c.lineWidth = 1.6
      c.beginPath()
      for (let i = 0; i < 5; i += 1) {
        const a = PI * 0.1 + (i / 4) * PI * 0.8
        let x = 0
        let y = 46
        c.moveTo(x, y)
        for (let k = 1; k <= 3; k += 1) {
          x += Math.cos(a + K.noise(k + i * 3, 4) * 0.5) * 12 * after
          y += Math.sin(a) * 4 * after
          c.lineTo(x * 1.6, y)
        }
      }
      c.stroke()
    }
    c.restore()
    if (!s.still) K.ring(s, 0, 46, hit, 20, 110, '#FFFFFF', 4, 0.45)
    const y = K.lerp(-160, 34, fu)
    c.save()
    c.translate(shake, y)
    K.scaleAt(c, 0, 0, 1, s.still || t < hit ? 1 : 1 - (1 - after) * 0.15)
    K.ell(c, 0, 8, 40, 14)
    fill(c, '#8A5A2B')
    K.ell(c, 0, 0, 40, 14)
    fill(c, lg(c, -40, 0, 40, 0, '#E8C88E', '#FFF0CC', '#D9B072'))
    K.ell(c, 0, 0, 32, 10.5)
    stroke(c, '#C8322A', 2)
    c.save()
    c.scale(1, 0.4)
    text(s, [...s.str('text', '帅')][0] ?? '', 0, 2, { size: 40, font: F.kai, weight: 700, fill: '#C8322A' })
    c.restore()
    c.restore()
    const te = s.still ? 1 : ease.back(seg(t, hit + 0.05, hit + 0.35), 2.4)
    if (te > 0) {
      c.save()
      K.scaleAt(c, 0, -42, Math.max(0.001, te))
      text(s, s.str('text2', '将军！'), 0, -42, { size: 38, font: F.brush, weight: 400, fill: '#C8322A', st: [[XUAN, 7]], sh: ['rgba(0,0,0,0.4)', 8, 3], maxW: 180 })
      c.restore()
    }
  }
})

// ── 静态 ─────────────────────────────────────────────────────────────

add({
  id: 'pk-history-hangscroll',
  name: '以史为鉴',
  still: true,
  box: [110, 230],
  scale: 0.75,
  at: [0.12, 0.32],
  kw: '以史为鉴 立轴 书法 挂轴 古风 题字 名言 竖幅',
  note: '竖挂的书法立轴：上下木轴、绫边、宣纸心，四个毛笔大字竖排，落款处一方小红印',
  params: [pText('text', '题字（竖排）', '以史为鉴'), pText('text2', '印', '史')],
  draw: (s) => {
    const c = s.c
    c.beginPath()
    c.moveTo(-20, -112)
    c.lineTo(0, -126)
    c.lineTo(20, -112)
    stroke(c, '#5A3A1E', 1.6)
    const mount = (): void => rr(c, -42, -108, 84, 214, 3)
    drop(s, 0.4, 12, 6)
    mount()
    fill(c, lg(c, -42, 0, 42, 0, '#5E7A6A', '#7E9A8A', '#5E7A6A'))
    noShadow(c)
    const paperP = (): void => rr(c, -32, -86, 64, 166, 1)
    xuan(s, paperP, -32, -86, 64, 166)
    K.vtext(s, s.str('text', '以史为鉴'), 4, -6, 34, { size: 32, font: F.brush, weight: 400, fill: INK })
    rr(c, -22, 52, 11, 11, 1.5)
    fill(c, ZHU)
    text(s, [...s.str('text2', '史')][0] ?? '', -16.5, 58, { size: 7.5, font: F.song, weight: 900, fill: '#FFF4E0' })
    for (const y of [-114, 104]) {
      rr(c, -48, y, 96, 10, 4)
      fill(c, lg(c, 0, y, 0, y + 10, '#9C5A28', '#3A1C0A'))
      for (const x of [-52, 46]) {
        rr(c, x, y - 1, 6, 12, 2)
        fill(c, K.gold(c, y - 1, y + 11))
      }
    }
  }
})

add({
  id: 'pk-history-dynasty',
  name: '大唐',
  still: true,
  box: [170, 170],
  at: [0.82, 0.14],
  kw: '大唐 朝代 盛唐 唐朝 徽章 国潮 长安 宋 明',
  note: '朱红圆徽：外圈描金回纹、内圈一圈祥云，中间毛笔「大唐」，可以改成大宋、大明…',
  params: [pText('text', '中间字', '大唐'), pText('text2', '外圈小字', '贞观 · 开元 · 盛世'), pColor('accent', '底色', ZHU)],
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', ZHU)
    const disc = (): void => K.circ(c, 0, 0, 76)
    cut(s, disc, { w: 3, edge: K.gold(c, -80, 80) })
    disc()
    fill(c, K.rg(c, -20, -20, 6, 80, shade(col, 0.25), col, shade(col, -0.3)))
    K.circ(c, 0, 0, 68)
    stroke(c, K.gold(c, -68, 68), 2)
    c.save()
    c.strokeStyle = K.gold(c, -60, 60)
    c.lineWidth = 1.6
    for (let i = 0; i < 24; i += 1) {
      const a = (i / 24) * TAU
      c.save()
      c.translate(Math.cos(a) * 61, Math.sin(a) * 61)
      c.rotate(a + PI / 2)
      c.beginPath()
      c.moveTo(-4, 2)
      c.lineTo(-4, -2)
      c.lineTo(4, -2)
      c.lineTo(4, 2)
      c.lineTo(0, 2)
      c.stroke()
      c.restore()
    }
    c.restore()
    K.circ(c, 0, 0, 54)
    stroke(c, K.gold(c, -54, 54), 1.2)
    K.arcText(s, s.str('text2', '贞观 · 开元 · 盛世'), 0, 0, 46, PI / 2, { size: 8.5, font: F.song, weight: 900, fill: '#F3D27A' }, 1.2, -1)
    for (const [x, y] of [
      [-30, -34],
      [30, -34]
    ]) cloudMotif(c, x, y, 0.9, K.gold(c, y - 10, y + 10), 1.6)
    text(s, s.str('text', '大唐'), 0, 2, { size: 40, font: F.brush, weight: 400, fill: K.gold(c, -20, 22), sh: ['rgba(60,0,0,0.5)', 4, 2], maxW: 90 })
  }
})

add({
  id: 'pk-history-titleframe',
  name: '历史小课堂',
  still: true,
  box: [250, 110],
  at: [0.5, 0.14],
  kw: '历史小课堂 标题框 古风边框 片头 讲史 课堂 标题',
  note: '古风标题框：墨色底、四角描金云头、两侧回纹，中间宋体「历史小课堂」和一行小字',
  params: [pText('text', '标题', '历史小课堂'), pText('text2', '小字', '以史为鉴 · 可以知兴替')],
  draw: (s) => {
    const c = s.c
    const fr = (): void => {
      c.beginPath()
      c.moveTo(-100, -38)
      c.lineTo(100, -38)
      c.quadraticCurveTo(116, -38, 116, -22)
      c.lineTo(116, 22)
      c.quadraticCurveTo(116, 38, 100, 38)
      c.lineTo(-100, 38)
      c.quadraticCurveTo(-116, 38, -116, 22)
      c.lineTo(-116, -22)
      c.quadraticCurveTo(-116, -38, -100, -38)
      c.closePath()
    }
    cut(s, fr, { w: 3, edge: K.gold(c, -42, 42) })
    fr()
    fill(c, lg(c, 0, -38, 0, 38, '#2A2420', INK))
    rrc(c, 0, 0, 216, 62, 8)
    stroke(c, K.gold(c, -31, 31), 1.2)
    for (const [x, y, sx, sy] of [
      [-104, -26, 1, 1],
      [104, -26, -1, 1],
      [-104, 26, 1, -1],
      [104, 26, -1, -1]
    ]) {
      c.save()
      c.translate(x, y)
      c.scale(sx, sy)
      c.beginPath()
      c.moveTo(0, 12)
      c.lineTo(0, 0)
      c.lineTo(12, 0)
      c.moveTo(4, 8)
      c.arc(8, 8, 4, PI, PI * 1.5)
      stroke(c, K.gold(c, -6, 14), 2)
      c.restore()
    }
    text(s, s.str('text', '历史小课堂'), 0, -6, { size: 26, font: F.song, weight: 900, fill: K.gold(c, -20, 8), sp: 6, maxW: 190 })
    text(s, s.str('text2', '以史为鉴 · 可以知兴替'), 0, 20, { size: 10.5, font: F.song, weight: 700, fill: rgba(XUAN, 0.7), sp: 2, maxW: 190 })
  }
})

add({
  id: 'pk-history-token',
  name: '令牌',
  still: true,
  box: [120, 200],
  scale: 0.8,
  at: [0.82, 0.3],
  kw: '令牌 令 将令 军令 古代 兵符 命令 圣令',
  note: '乌木令牌：上圆下方、描金双边，中间一个大大的「令」字，顶上系着红穗子',
  params: [pText('text', '大字', '令'), pText('text2', '小字', '如朕亲临')],
  draw: (s) => {
    const c = s.c
    const tok = (): void => {
      c.beginPath()
      c.moveTo(-44, -40)
      c.arc(0, -40, 44, PI, 0)
      c.lineTo(44, 80)
      c.lineTo(-44, 80)
      c.closePath()
    }
    cut(s, tok, { w: 3, edge: K.gold(c, -90, 90) })
    tok()
    fill(c, lg(c, -44, 0, 44, 0, '#1A120C', '#3A2A1E', '#1A120C'))
    c.save()
    c.scale(0.86, 0.9)
    tok()
    stroke(c, K.gold(c, -80, 80), 2)
    c.restore()
    text(s, [...s.str('text', '令')][0] ?? '', 0, 4, { size: 64, font: F.song, weight: 900, fill: K.gold(c, -28, 34) })
    text(s, s.str('text2', '如朕亲临'), 0, 58, { size: 11, font: F.song, weight: 900, fill: rgba('#F3D27A', 0.85), sp: 3, maxW: 76 })
    K.circ(c, 0, -66, 6)
    stroke(c, K.gold(c, -72, -60), 2)
    for (let i = 0; i < 9; i += 1) {
      c.beginPath()
      c.moveTo(-3 + i * 0.8, -72)
      c.quadraticCurveTo(-20 + i * 2, -88, -26 + i * 3, -104)
      stroke(c, i % 2 ? ZHU : shade(ZHU, -0.25), 1.6)
    }
  }
})

add({
  id: 'pk-history-mirror',
  name: '铜镜',
  still: true,
  box: [170, 170],
  at: [0.8, 0.26],
  kw: '铜镜 青铜 文物 镜子 古代 纹饰 汉镜 唐镜',
  note: '青铜镜背：中间圆钮、一圈乳钉、外圈连弧纹和铭文带，带一点铜绿锈和描金高光',
  params: [pText('text', '铭文', '长宜子孙 · 见日之光'), pColor('accent', '铜色', BRONZE)],
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', BRONZE)
    const R = 76
    const disc = (): void => K.circ(c, 0, 0, R)
    cut(s, disc, { w: 3, edge: rgba(XUAN, 0.9) })
    disc()
    fill(c, K.rg(c, -22, -24, 6, R + 6, '#9CC2A8', col, shade(col, -0.45)))
    K.circ(c, 0, 0, R - 6)
    stroke(c, rgba('#1E3A30', 0.6), 2)
    c.save()
    c.strokeStyle = rgba('#1E3A30', 0.55)
    c.lineWidth = 2
    c.beginPath()
    for (let i = 0; i < 16; i += 1) {
      const a0 = (i / 16) * TAU
      const a1 = ((i + 1) / 16) * TAU
      const mx = Math.cos((a0 + a1) / 2) * 58
      const my = Math.sin((a0 + a1) / 2) * 58
      if (i === 0) c.moveTo(Math.cos(a0) * 64, Math.sin(a0) * 64)
      c.quadraticCurveTo(mx, my, Math.cos(a1) * 64, Math.sin(a1) * 64)
    }
    c.stroke()
    c.restore()
    K.arcText(s, s.str('text', '长宜子孙 · 见日之光'), 0, 0, 47, -PI / 2, { size: 9, font: F.song, weight: 900, fill: rgba('#1E3A30', 0.75) }, 1.25)
    for (let i = 0; i < 8; i += 1) {
      const a = (i / 8) * TAU + PI / 8
      K.circ(c, Math.cos(a) * 32, Math.sin(a) * 32, 4.5)
      fill(c, K.rg(c, Math.cos(a) * 32 - 1.5, Math.sin(a) * 32 - 1.5, 0.5, 5, '#C9E6D2', shade(col, -0.2)))
    }
    K.circ(c, 0, 0, 22)
    stroke(c, rgba('#1E3A30', 0.5), 1.6)
    K.circ(c, 0, 0, 13)
    fill(c, K.rg(c, -4, -4, 1, 14, '#C9E6D2', col, shade(col, -0.4)))
    for (let i = 0; i < 26; i += 1) {
      K.circ(c, (K.rnd(i, 3) - 0.5) * 140, (K.rnd(i, 4) - 0.5) * 140, 1 + K.rnd(i, 5) * 3.6)
      if (Math.hypot((K.rnd(i, 3) - 0.5) * 140, (K.rnd(i, 4) - 0.5) * 140) < R - 4) fill(c, rgba('#B8E0C8', 0.3))
    }
    c.beginPath()
    c.arc(0, 0, R - 3, PI * 1.1, PI * 1.45)
    stroke(c, rgba('#F3D27A', 0.6), 3)
  }
})

add({
  id: 'pk-history-fan',
  name: '江山如画',
  still: true,
  box: [250, 150],
  at: [0.5, 0.22],
  kw: '折扇 扇子 江山如画 山水 水墨 古风 文人 国画',
  note: '展开的水墨折扇：扇骨一根根清楚，扇面是远山、近水和一叶小舟，右上角竖排题字和小红印',
  params: [pText('text', '题字', '江山如画')],
  draw: (s) => {
    const c = s.c
    const cx = 0
    const cy = 60
    const R1 = 118
    const R0 = 40
    const a0 = PI * 1.12
    const a1 = PI * 1.88
    const face = (): void => {
      c.beginPath()
      c.arc(cx, cy, R1, a0, a1)
      c.arc(cx, cy, R0, a1, a0, true)
      c.closePath()
    }
    cut(s, face, { w: 3.5 })
    face()
    fill(c, lg(c, 0, cy - R1, 0, cy - R0, '#FBF4E4', XUAN, '#E6D6B4'))
    c.save()
    face()
    c.clip()
    c.globalAlpha = 0.85
    for (const [x, h, col] of [
      [-60, 54, 'rgba(60,60,60,0.35)'],
      [-10, 70, 'rgba(40,40,40,0.55)'],
      [50, 50, 'rgba(60,60,60,0.4)']
    ] as Array<[number, number, string]>) {
      c.beginPath()
      c.moveTo(x - 50, cy - 46)
      c.quadraticCurveTo(x - 10, cy - 46 - h, x, cy - 46 - h * 0.9)
      c.quadraticCurveTo(x + 14, cy - 46 - h * 0.7, x + 50, cy - 46)
      c.closePath()
      fill(c, col)
    }
    c.strokeStyle = 'rgba(40,40,40,0.4)'
    c.lineWidth = 1.2
    for (let i = 0; i < 3; i += 1) {
      c.beginPath()
      c.moveTo(-60 + i * 10, cy - 52 + i * 4)
      c.lineTo(-20 + i * 14, cy - 52 + i * 4)
      c.stroke()
    }
    c.beginPath()
    c.moveTo(14, cy - 58)
    c.quadraticCurveTo(22, cy - 54, 30, cy - 58)
    c.closePath()
    stroke(c, 'rgba(30,30,30,0.7)', 1.6)
    c.restore()
    for (let i = 0; i <= 14; i += 1) {
      const a = a0 + (i / 14) * (a1 - a0)
      c.beginPath()
      c.moveTo(cx + Math.cos(a) * 8, cy + Math.sin(a) * 8)
      c.lineTo(cx + Math.cos(a) * R1, cy + Math.sin(a) * R1)
      stroke(c, i === 0 || i === 14 ? '#5A3A1E' : 'rgba(140,100,60,0.45)', i === 0 || i === 14 ? 3.4 : 1)
    }
    K.circ(c, cx, cy, 6)
    fill(c, K.gold(c, cy - 6, cy + 6))
    K.vtext(s, s.str('text', '江山如画'), 66, cy - 76, 14, { size: 13, font: F.brush, weight: 400, fill: INK })
    rr(c, 52, cy - 52, 9, 9, 1)
    fill(c, ZHU)
  }
})

add({
  id: 'pk-history-pagoda',
  name: '古城',
  still: true,
  box: [200, 190],
  at: [0.8, 0.26],
  kw: '古城 古建筑 城楼 城门 屋檐 古镇 中式建筑',
  note: '圆窗里一座中式城楼：青砖城墙开着拱门，上面两层飞檐歇山顶楼阁、红柱金窗，背后淡金色天空和远山，窗下一行「古城」',
  params: [
    pText('text', '文字', '古城'),
    pColor('accent', '夕阳色', '#F0A64A'),
    pColor('wall', '城墙色', '#9A7A62'),
    pColor('roof', '瓦色', '#2F554C')
  ],
  draw: (s) => {
    const c = s.c
    const sun = s.col('accent', '#F0A64A')
    const wall = s.col('wall', '#9A7A62')
    const roofCol = s.col('roof', '#2F554C')
    const cy = -10
    const R = 72
    const win = (): void => K.circ(c, 0, cy, R)
    cut(s, win, { w: 4, edge: rgba(XUAN, 0.95) })
    c.save()
    win()
    c.clip()
    c.fillStyle = lg(c, 0, cy - R, 0, cy + R, '#BFD6E6', '#F6E3C0', '#F2CF9E')
    c.fillRect(-R, cy - R, R * 2, R * 2)
    K.circ(c, 46, cy - 40, 11)
    fill(c, sun)
    c.beginPath()
    c.moveTo(-R, cy + 26)
    c.quadraticCurveTo(-46, cy - 6, -20, cy + 18)
    c.quadraticCurveTo(24, cy - 14, R, cy + 16)
    c.lineTo(R, cy + R)
    c.lineTo(-R, cy + R)
    c.closePath()
    fill(c, 'rgba(110,130,120,0.35)')
    // 城墙 + 垛口 + 拱门
    const base = cy + 38
    rr(c, -R, base, R * 2, R, 1)
    fill(c, lg(c, 0, base, 0, base + 34, shade(wall, 0.12), shade(wall, -0.18)))
    for (let x = -R; x < R; x += 14) {
      rr(c, x + 2, base - 7, 9, 8, 1)
      fill(c, shade(wall, 0.05))
    }
    c.strokeStyle = 'rgba(60,35,20,0.28)'
    c.lineWidth = 1
    for (let row = 0; row < 3; row += 1) {
      const y = base + 7 + row * 8
      c.beginPath()
      c.moveTo(-R, y)
      c.lineTo(R, y)
      for (let x = -R + (row % 2 ? 7 : 0); x < R; x += 14) {
        c.moveTo(x, y - 8)
        c.lineTo(x, y)
      }
      c.stroke()
    }
    c.beginPath()
    c.moveTo(-13, base + 36)
    c.lineTo(-13, base + 18)
    c.arc(0, base + 18, 13, PI, 0)
    c.lineTo(13, base + 36)
    c.closePath()
    fill(c, '#3A2418')
    stroke(c, shade(wall, 0.25), 2.4)
    // 楼阁两层：红柱 + 金窗格
    const hall = (y0: number, y1: number, half: number): void => {
      rr(c, -half, y0, half * 2, y1 - y0, 1)
      fill(c, '#E8B96A')
      for (let i = 0; i <= 6; i += 1) {
        const x = -half + (i / 6) * half * 2
        rr(c, x - 2, y0, 4, y1 - y0, 1)
        fill(c, '#A62E24')
      }
      rr(c, -half, y1 - 4, half * 2, 4, 1)
      fill(c, '#7E1F18')
    }
    // 歇山顶：檐角上翘
    const eave = (y: number, half: number, h: number): void => {
      c.beginPath()
      c.moveTo(-half - 12, y - 8)
      c.quadraticCurveTo(-half - 2, y + 1, -half + 10, y)
      c.lineTo(half - 10, y)
      c.quadraticCurveTo(half + 2, y + 1, half + 12, y - 8)
      c.quadraticCurveTo(half - 6, y - 5, half * 0.6, y - h)
      c.lineTo(-half * 0.6, y - h)
      c.quadraticCurveTo(-half + 6, y - 5, -half - 12, y - 8)
      c.closePath()
      fill(c, lg(c, 0, y - h, 0, y, shade(roofCol, 0.2), shade(roofCol, -0.15)))
      c.strokeStyle = 'rgba(255,255,255,0.18)'
      c.lineWidth = 1
      for (let x = -half * 0.55; x <= half * 0.55; x += 6) {
        c.beginPath()
        c.moveTo(x, y - h + 2)
        c.lineTo(x * 1.35, y - 2)
        c.stroke()
      }
      rr(c, -half * 0.6 - 3, y - h - 3, half * 1.2 + 6, 4, 2)
      fill(c, '#D9A441')
      for (const d of [-1, 1]) {
        K.circ(c, d * (half * 0.6 + 2), y - h - 4, 3)
        fill(c, '#D9A441')
      }
    }
    hall(base - 24, base - 6, 38)
    eave(base - 24, 44, 13)
    hall(base - 52, base - 37, 24)
    eave(base - 52, 30, 14)
    c.restore()
    win()
    stroke(c, '#5A3A1E', 3)
    brushText(s, s.str('text', '古城'), 0, cy + R + 22, 24, INK, 120, 10)
  }
})

add({
  id: 'pk-history-threadbook',
  name: '史记',
  still: true,
  box: [150, 190],
  at: [0.2, 0.3],
  kw: '史记 线装书 古籍 典籍 古书 二十四史 资治通鉴 书',
  note: '蓝布封面的线装古籍，右侧一排白线装订孔，左上贴一条题签写着书名，书角略有磨损',
  params: [pText('text', '书名（竖排）', '史记'), pColor('accent', '封面色', '#2E4A6A')],
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', '#2E4A6A')
    c.rotate(K.rad(-4))
    drop(s, 0.4, 14, 7)
    rr(c, -56, -78, 116, 160, 3)
    fill(c, '#EADFC6')
    noShadow(c)
    for (let i = 0; i < 4; i += 1) {
      rr(c, -56 + i * 0.6, 80 + i * 1.2, 116, 2, 1)
      fill(c, i % 2 ? '#EADFC6' : '#D9CBAA')
    }
    const cover = (): void => rr(c, -60, -80, 116, 160, 3)
    cover()
    fill(c, lg(c, -60, -80, 56, 80, shade(col, 0.15), col, shade(col, -0.25)))
    c.save()
    cover()
    c.clip()
    c.fillStyle = 'rgba(255,255,255,0.04)'
    for (let i = 0; i < 60; i += 1) c.fillRect(-60 + K.rnd(i, 3) * 116, -80 + K.rnd(i, 4) * 160, 1.4, 1.4)
    c.restore()
    for (let i = 0; i < 5; i += 1) {
      const y = -66 + i * 33
      K.circ(c, 44, y, 2)
      fill(c, '#1A2A3A')
      c.beginPath()
      c.moveTo(44, y)
      c.lineTo(56, y)
      stroke(c, '#F1ECE2', 1.6)
      if (i < 4) {
        c.beginPath()
        c.moveTo(56, y)
        c.lineTo(56, y + 33)
        stroke(c, '#F1ECE2', 1.6)
      }
    }
    rr(c, -46, -66, 30, 92, 2)
    fill(c, '#F6EED8')
    rr(c, -46, -66, 30, 92, 2)
    stroke(c, rgba('#5A4A30', 0.4), 1)
    K.vtext(s, s.str('text', '史记'), -31, -20, 30, { size: 22, font: F.song, weight: 900, fill: INK })
  }
})

add({
  id: 'pk-history-chronicle',
  name: '年表卡',
  still: true,
  box: [230, 110],
  at: [0.5, 0.8],
  kw: '年表 大事记 年代 事件 历史节点 时间 字幕条',
  note: '宣纸底的大事记卡：左边朱砂竖条写年份，右边事件标题和一行补充说明，适合放在讲解的画面下方',
  params: [pText('num', '年份', '618'), pText('text', '事件', '李渊称帝 · 唐朝建立'), pText('text2', '补充', '定都长安，年号武德')],
  draw: (s) => {
    const c = s.c
    const cardP = (): void => rr(c, -110, -40, 220, 80, 6)
    xuan(s, cardP, -110, -40, 220, 80)
    c.save()
    cardP()
    c.clip()
    c.fillStyle = lg(c, 0, -40, 0, 40, shade(ZHU, 0.1), shade(ZHU, -0.2))
    c.fillRect(-110, -40, 66, 80)
    c.restore()
    text(s, '公元', -77, -18, { size: 10, font: F.song, weight: 900, fill: rgba('#FFF4E0', 0.85), sp: 2 })
    text(s, s.str('num', '618'), -77, 4, { size: 26, font: F.song, weight: 900, fill: '#FFF4E0', maxW: 58 })
    text(s, '年', -77, 26, { size: 10, font: F.song, weight: 900, fill: rgba('#FFF4E0', 0.85) })
    text(s, s.str('text', '李渊称帝 · 唐朝建立'), -32, -10, { size: 15, font: F.song, weight: 900, fill: INK, align: 'left', maxW: 134 })
    K.pline(c, -32, 6, 30, ZHU, 2)
    text(s, s.str('text2', '定都长安，年号武德'), -32, 20, { size: 10.5, font: F.song, weight: 700, fill: 'rgba(30,30,30,0.65)', align: 'left', maxW: 134 })
  }
})

add({
  id: 'pk-history-jade',
  name: '君子如玉',
  still: true,
  box: [160, 265],
  thumbCy: 8,
  scale: 0.85,
  at: [0.82, 0.3],
  kw: '玉佩 玉 君子 古风 配饰 和田玉 玉璧 温润',
  note: '一枚系着红绳和流苏的青白玉佩，中间圆孔、刻着云纹，下方书法字「君子如玉」',
  params: [pText('text', '文字', '君子如玉'), pColor('accent', '玉色', JADE)],
  draw: (s) => {
    const c = s.c
    const jade = s.col('accent', JADE)
    const cy = -10
    c.beginPath()
    c.moveTo(0, -110)
    c.lineTo(0, cy - 46)
    stroke(c, ZHU, 2.4)
    for (const y of [-96, -84]) {
      K.ell(c, 0, y, 5, 4)
      fill(c, ZHU)
    }
    const bi = (): void => {
      c.beginPath()
      c.arc(0, cy, 46, 0, TAU)
      c.moveTo(14, cy)
      c.arc(0, cy, 14, 0, TAU, true)
    }
    cut(s, bi, { w: 3.5 })
    bi()
    fill(c, K.rg(c, -14, cy - 16, 4, 50, shade(jade, 0.55), jade, shade(jade, -0.25)))
    c.save()
    bi()
    c.clip()
    for (let i = 0; i < 6; i += 1) {
      const a = (i / 6) * TAU
      cloudMotif(c, Math.cos(a) * 30, cy + Math.sin(a) * 30, 0.7, rgba(shade(jade, -0.5), 0.45), 1.4)
    }
    c.fillStyle = 'rgba(255,255,255,0.22)'
    c.beginPath()
    c.ellipse(-16, cy - 22, 16, 7, -0.6, 0, TAU)
    c.fill()
    c.restore()
    c.beginPath()
    c.moveTo(0, cy + 46)
    c.lineTo(0, cy + 58)
    stroke(c, ZHU, 2.4)
    K.circ(c, 0, cy + 62, 5)
    fill(c, K.gold(c, cy + 57, cy + 67))
    for (let i = 0; i < 9; i += 1) {
      c.beginPath()
      c.moveTo(-3 + i * 0.7, cy + 66)
      c.lineTo(-6 + i * 1.5, cy + 100)
      stroke(c, i % 2 ? ZHU : shade(ZHU, -0.25), 1.4)
    }
    text(s, s.str('text', '君子如玉'), 0, cy + 124, { size: 28, font: F.brush, weight: 400, fill: INK, st: [[rgba(XUAN, 0.96), 7]], sh: ['rgba(0,0,0,0.3)', 6, 2], sp: 4, maxW: 150 })
  }
})
