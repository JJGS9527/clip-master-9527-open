/**
 * 科普：物理 / 化学 / 生物 / 天文类贴纸（原子、DNA、烧瓶、火箭、太阳系、电路、细胞分裂、牛顿摆…）。
 *
 * 统一调性：蓝图 + 实验室——深海蓝底、青色发光细线、紫和荧光绿点缀，窄体 / 等宽英文标注，
 * 动作讲「原理」：转、流、分裂、连线，像动态示意图。坐标与时间约定见 kit.ts。
 */

import type { StickerAssetDef } from '../stickers'
import * as K from './kit'
import { F, PI, TAU, c01, cut, drop, ease, fill, lg, noShadow, pColor, pText, pack, rgba, rr, rrc, seg, shade, stroke, text, type PackSpec, type Pt, type S } from './kit'

export const SCIENCE_STICKERS: StickerAssetDef[] = []
const add = (spec: Omit<PackSpec, 'cat'>): void => {
  SCIENCE_STICKERS.push(pack({ ...spec, cat: 'science' }))
}

const NAVY = '#0F2A4A'
const CYAN = '#2EC4E6'
const PURPLE = '#8B6CF0'
const MINT = '#6CF0B0'
const AMBER = '#FFC24A'
const WHITE = '#EAF6FF'

/** 发光细线（先粗的半透明光晕，再细亮线） */
function neon(s: S, path: () => void, col: string, w = 2.4): void {
  const c = s.c
  c.save()
  K.glow(s, rgba(col, 0.9), 8)
  path()
  stroke(c, rgba(col, 0.55), w * 2.4)
  c.restore()
  path()
  stroke(c, shade(col, 0.45), w)
}

/** 蓝图卡片：深蓝底 + 网格 + 青色描边 */
function blueprint(s: S, x: number, y: number, w: number, h: number, r = 14): void {
  const c = s.c
  const p = (): void => rr(c, x, y, w, h, r)
  drop(s, 0.4, 14, 6)
  p()
  fill(c, lg(c, 0, y, 0, y + h, '#16385E', NAVY))
  noShadow(c)
  c.save()
  p()
  c.clip()
  c.strokeStyle = 'rgba(46,196,230,0.12)'
  c.lineWidth = 1
  c.beginPath()
  for (let gx = x; gx <= x + w; gx += 12) {
    c.moveTo(gx, y)
    c.lineTo(gx, y + h)
  }
  for (let gy = y; gy <= y + h; gy += 12) {
    c.moveTo(x, gy)
    c.lineTo(x + w, gy)
  }
  c.stroke()
  c.restore()
  p()
  stroke(c, rgba(CYAN, 0.55), 1.4)
}

/** 小标签：等宽英文 + 中文，用在示意图旁边 */
function tagLabel(s: S, x: number, y: number, en: string, zh: string, col = CYAN, align: CanvasTextAlign = 'center'): void {
  if (en) text(s, en, x, y - 10, { size: 9, font: F.mono, weight: 700, fill: col, align, sp: 1.5, st: [[NAVY, 3]] })
  text(s, zh, x, y + 7, { size: 18, font: F.hei, weight: 900, fill: WHITE, align, st: [[NAVY, 5]], sh: [rgba(col, 0.7), 8], sp: 2, maxW: 150 })
}

/** 标题条：深色胶囊里发光字 */
function titlePill(s: S, str: string, x: number, y: number, col = CYAN, w = 120): void {
  const c = s.c
  const pill = (): void => rrc(c, x, y, w, 30, 15)
  drop(s, 0.35, 10, 4)
  pill()
  fill(c, rgba(NAVY, 0.92))
  noShadow(c)
  pill()
  stroke(c, rgba(col, 0.8), 1.4)
  text(s, str, x, y + 0.5, { size: 14, font: F.hei, weight: 800, fill: WHITE, sp: 3, sh: [rgba(col, 0.8), 8], maxW: w - 16 })
}

/** 3D 点投影：绕 y 轴转 ry、绕 x 轴转 rx，返回 [x, y, 深度] */
function proj(p: [number, number, number], ry: number, rx: number): [number, number, number] {
  const [x, y, z] = p
  const x1 = x * Math.cos(ry) + z * Math.sin(ry)
  const z1 = -x * Math.sin(ry) + z * Math.cos(ry)
  const y2 = y * Math.cos(rx) - z1 * Math.sin(rx)
  const z2 = y * Math.sin(rx) + z1 * Math.cos(rx)
  return [x1, y2, z2]
}

add({
  id: 'pk-science-atom',
  name: '原子',
  box: [210, 228],
  at: [0.8, 0.26],
  kw: '原子 原子核 电子 轨道 物理 化学 微观 量子',
  note: '原子核（质子中子小球团）在中间轻轻颤，三条倾斜的椭圆轨道上电子拖着光尾绕圈，转到后面时变暗、转到前面时变亮',
  params: [pText('text', '标签', '原子'), pColor('accent', '轨道色', CYAN)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', CYAN)
    const e = ease.back(s.in(0.45), 1.5)
    const tt = s.still ? 0.6 : t
    const cy = -12
    const orbits = [0, PI / 3, -PI / 3]
    c.save()
    K.scaleAt(c, 0, cy, Math.max(0.001, e))
    const electron = (k: number, front: boolean): void => {
      const rot = orbits[k]
      for (let j = 0; j < 6; j += 1) {
        const a = tt * (2.2 + k * 0.4) + k * 2 - j * 0.07
        const z = Math.sin(a)
        if (front !== z >= 0) continue
        const ex = Math.cos(a) * 78
        const ey = Math.sin(a) * 24
        const x = ex * Math.cos(rot) - ey * Math.sin(rot)
        const y = cy + ex * Math.sin(rot) + ey * Math.cos(rot)
        c.save()
        c.globalAlpha *= (j === 0 ? 1 : (1 - j / 6) * 0.5) * (front ? 1 : 0.45)
        if (j === 0) K.glow(s, rgba(col, 0.9), 10)
        K.circ(c, x, y, j === 0 ? 6 : 4 - j * 0.4)
        fill(c, j === 0 ? '#FFFFFF' : col)
        c.restore()
      }
    }
    for (let k = 0; k < 3; k += 1) electron(k, false)
    orbits.forEach((rot) => {
      neon(s, () => K.ell(c, 0, cy, 78, 24, rot), col, 1.6)
    })
    const jit = s.still ? 0 : Math.sin(tt * 30) * 0.6
    const balls: Array<[number, number, string]> = [
      [-7, -6, '#FF6B7A'],
      [7, -5, '#7ADBFF'],
      [0, 6, '#FF6B7A'],
      [-8, 7, '#7ADBFF'],
      [8, 7, '#FF6B7A'],
      [0, -10, '#7ADBFF'],
      [0, 0, '#FF6B7A']
    ]
    c.save()
    K.glow(s, 'rgba(255,120,140,0.6)', 14)
    K.circ(c, 0, cy, 18)
    fill(c, 'rgba(255,120,140,0.15)')
    c.restore()
    for (const [x, y, colB] of balls) {
      K.circ(c, x + jit * (x > 0 ? 1 : -1), cy + y, 7)
      fill(c, K.rg(c, x - 2, cy + y - 2, 1, 8, '#FFFFFF', colB, shade(colB, -0.4)))
    }
    for (let k = 0; k < 3; k += 1) electron(k, true)
    c.restore()
    const te = s.still ? 1 : ease.out3(seg(t, 0.4, 0.7))
    if (te > 0) {
      c.save()
      c.globalAlpha *= te
      tagLabel(s, 0, 88, 'ATOM', s.str('text', '原子'), col)
      c.restore()
    }
  }
})

add({
  id: 'pk-science-dna',
  name: 'DNA 双螺旋',
  box: [150, 230],
  scale: 0.8,
  at: [0.84, 0.3],
  kw: 'DNA 双螺旋 基因 遗传 生物 碱基 染色体 生命科学',
  note: '竖着的 DNA 双螺旋一直旋转：两条主链交替转到前后（前面亮、后面暗），中间的碱基对横杆跟着伸缩变色',
  params: [pText('text', '标签', 'DNA'), pColor('accent', '主链色', CYAN), pColor('accent2', '副链色', PURPLE)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const A = s.col('accent', CYAN)
    const B = s.col('accent2', PURPLE)
    const e = ease.out3(s.in(0.4))
    const rot = s.still ? 0.4 : t * 1.6
    const n = 18
    const H = 190
    const top = -H / 2 - 10
    const R = 36
    const shown = s.still ? n : Math.floor(n * ease.out2(seg(t, 0, 0.8)) + 0.001)
    const pts = (ph: number): Array<[number, number, number]> => {
      const out: Array<[number, number, number]> = []
      for (let i = 0; i <= 60; i += 1) {
        const v = i / 60
        const a = rot + v * TAU * 1.6 + ph
        out.push([Math.sin(a) * R, top + v * H, Math.cos(a)])
      }
      return out
    }
    const s1 = pts(0)
    const s2 = pts(PI)
    c.save()
    c.globalAlpha *= e
    for (const pass of [0, 1]) {
      for (let i = 0; i < n; i += 1) {
        if (i >= shown) continue
        const v = (i + 0.5) / n
        const a = rot + v * TAU * 1.6
        const z = Math.cos(a)
        if ((z >= 0) !== (pass === 1)) continue
        const y = top + v * H
        const x1 = Math.sin(a) * R
        const x2 = -x1
        c.save()
        c.globalAlpha *= 0.45 + 0.55 * ((z + 1) / 2)
        c.beginPath()
        c.moveTo(x1, y)
        c.lineTo(0, y)
        stroke(c, i % 2 ? MINT : AMBER, 3)
        c.beginPath()
        c.moveTo(0, y)
        c.lineTo(x2, y)
        stroke(c, i % 2 ? '#FF6B7A' : '#7ADBFF', 3)
        c.restore()
      }
      for (const [strand, col] of [
        [s1, A],
        [s2, B]
      ] as Array<[Array<[number, number, number]>, string]>) {
        for (let i = 0; i < strand.length - 1; i += 1) {
          const p = strand[i]
          const q = strand[i + 1]
          if ((p[2] >= 0) !== (pass === 1)) continue
          if (p[1] > top + (shown / n) * H) continue
          c.save()
          c.globalAlpha *= 0.4 + 0.6 * ((p[2] + 1) / 2)
          if (pass === 1) K.glow(s, rgba(col, 0.8), 6)
          c.beginPath()
          c.moveTo(p[0], p[1])
          c.lineTo(q[0], q[1])
          stroke(c, pass === 1 ? shade(col, 0.3) : col, 5.5)
          c.restore()
        }
      }
    }
    c.restore()
    const te = s.still ? 1 : ease.out3(seg(t, 0.7, 1.0))
    if (te > 0) {
      c.save()
      c.globalAlpha *= te
      titlePill(s, s.str('text', 'DNA'), 0, H / 2 + 6, A, 80)
      c.restore()
    }
  }
})

add({
  id: 'pk-science-microscope',
  name: '显微镜下',
  box: [240, 210],
  at: [0.5, 0.28],
  kw: '显微镜 细胞 细菌 微生物 生物 观察 放大 实验',
  note: '显微镜调焦旋钮转一下，右上方弹出放大视野：圆形视野里的细胞慢慢蠕动、杆状细菌转着游，视野边缘有一圈暗角',
  params: [pText('text', '标签', '显微镜下'), pColor('accent', '细胞色', MINT)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', MINT)
    const e = ease.out3(s.in(0.35))
    const tt = s.still ? 0.5 : t
    const mx = -54
    c.save()
    c.globalAlpha *= e
    c.translate(mx, 0)
    const metal = (x0: number, x1: number): CanvasGradient => lg(c, x0, 0, x1, 0, '#5A6A7A', '#DCE6F0', '#8A9AAA')
    drop(s, 0.4, 10, 5)
    rr(c, -44, 72, 88, 14, 6)
    fill(c, lg(c, 0, 72, 0, 86, '#3A4A5A', '#1E2A36'))
    noShadow(c)
    c.beginPath()
    c.moveTo(20, 74)
    c.quadraticCurveTo(34, 20, 14, -30)
    stroke(c, '#2E3E4E', 14)
    rr(c, -34, 30, 60, 8, 3)
    fill(c, metal(-34, 26))
    rr(c, -22, 27, 30, 3, 1)
    fill(c, rgba(CYAN, 0.7))
    c.save()
    c.translate(-4, -30)
    c.rotate(-0.45)
    rr(c, -9, -40, 18, 62, 5)
    fill(c, metal(-9, 9))
    rr(c, -12, -52, 24, 14, 4)
    fill(c, '#1E2A36')
    rr(c, -5, 22, 10, 20, 3)
    fill(c, metal(-5, 5))
    c.restore()
    const knob = s.still ? 0 : Math.sin(tt * 2) * 0.8
    c.save()
    c.translate(26, 20)
    c.rotate(knob)
    K.circ(c, 0, 0, 10)
    fill(c, '#3A4A5A')
    for (let i = 0; i < 8; i += 1) {
      c.save()
      c.rotate((i / 8) * TAU)
      rr(c, -1, -10, 2, 4, 1)
      fill(c, '#8A9AAA')
      c.restore()
    }
    c.restore()
    c.restore()
    const ve = s.still ? 1 : ease.back(seg(t, 0.4, 0.75), 1.6)
    if (ve > 0) {
      const vx = 50
      const vy = -26
      const R = 58
      c.save()
      K.scaleAt(c, vx, vy, Math.max(0.001, ve))
      c.beginPath()
      c.moveTo(mx + 8, -70)
      c.lineTo(vx - R * 0.7, vy - R * 0.7)
      c.moveTo(mx + 8, -70)
      c.lineTo(vx - R * 0.7, vy + R * 0.7)
      stroke(c, rgba(CYAN, 0.35), 1.2)
      const view = (): void => K.circ(c, vx, vy, R)
      cut(s, view, { w: 3.5, edge: rgba(CYAN, 0.9) })
      c.save()
      view()
      c.clip()
      c.fillStyle = K.rg(c, vx, vy, 4, R, '#F4FBF0', '#D6EED8', '#9CC2A8')
      c.fillRect(vx - R, vy - R, R * 2, R * 2)
      for (let i = 0; i < 5; i += 1) {
        const x = vx + Math.cos(i * 1.7 + tt * 0.3) * 28 + Math.sin(tt * 0.7 + i) * 4
        const y = vy + Math.sin(i * 2.3 + tt * 0.25) * 26
        K.blob(c, x, y, 12 + (i % 2) * 4, i + 2, 9, 0.12 + 0.05 * Math.sin(tt * 2 + i), tt * 0.2 + i)
        fill(c, rgba(col, 0.55))
        K.blob(c, x, y, 12 + (i % 2) * 4, i + 2, 9, 0.12 + 0.05 * Math.sin(tt * 2 + i), tt * 0.2 + i)
        stroke(c, rgba(shade(col, -0.45), 0.7), 1.4)
        K.circ(c, x + 2, y - 1, 3.6)
        fill(c, rgba(PURPLE, 0.7))
      }
      for (let i = 0; i < 4; i += 1) {
        const a = tt * (0.8 + i * 0.2) + i * 1.6
        const x = vx + Math.cos(a) * 34
        const y = vy + Math.sin(a * 1.3) * 30
        c.save()
        c.translate(x, y)
        c.rotate(a * 2)
        rrc(c, 0, 0, 16, 6, 3)
        fill(c, rgba(PURPLE, 0.75))
        c.restore()
      }
      c.fillStyle = K.rg(c, vx, vy, R * 0.6, R, 'rgba(0,0,0,0)', 'rgba(10,30,50,0.6)')
      c.fillRect(vx - R, vy - R, R * 2, R * 2)
      c.restore()
      c.restore()
    }
    const te = s.still ? 1 : ease.out3(seg(t, 0.7, 1.0))
    if (te > 0) {
      c.save()
      c.globalAlpha *= te
      titlePill(s, s.str('text', '显微镜下'), 56, 62, col, 110)
      c.restore()
    }
  }
})

add({
  id: 'pk-science-flask',
  name: '化学反应',
  box: [180, 250],
  at: [0.8, 0.28],
  kw: '化学 烧瓶 实验 反应 试剂 冒泡 实验室 变色',
  note: '锥形烧瓶里的液体一直冒泡、液面晃动，颜色从青慢慢变紫再变绿（反应在进行），瓶口飘出一团团蒸汽；下方「化学反应」',
  params: [pText('text', '标签', '化学反应')],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const e = ease.back(s.in(0.4), 1.6)
    const tt = s.still ? 0.8 : t
    const k = s.still ? 0.5 : (tt * 0.35) % 1
    const liquid = k < 0.33 ? K.mix(CYAN, PURPLE, k / 0.33) : k < 0.66 ? K.mix(PURPLE, MINT, (k - 0.33) / 0.33) : K.mix(MINT, CYAN, (k - 0.66) / 0.34)
    // 整体下移，给瓶口的蒸汽留出往上飘的空间
    const cy = 8
    c.save()
    K.scaleAt(c, 0, cy + 60, Math.max(0.001, e))
    const flask = (): void => {
      c.beginPath()
      c.moveTo(-14, cy - 74)
      c.lineTo(-14, cy - 24)
      c.lineTo(-58, cy + 56)
      c.quadraticCurveTo(-62, cy + 66, -50, cy + 66)
      c.lineTo(50, cy + 66)
      c.quadraticCurveTo(62, cy + 66, 58, cy + 56)
      c.lineTo(14, cy - 24)
      c.lineTo(14, cy - 74)
      c.closePath()
    }
    drop(s, 0.4, 14, 6)
    flask()
    fill(c, 'rgba(200,235,255,0.14)')
    noShadow(c)
    c.save()
    flask()
    c.clip()
    const lvl = cy + 6
    c.beginPath()
    c.moveTo(-70, cy + 80)
    for (let x = -70; x <= 70; x += 5) c.lineTo(x, lvl + Math.sin(x * 0.12 + tt * 5) * 2.4)
    c.lineTo(70, cy + 80)
    c.closePath()
    c.save()
    K.glow(s, rgba(liquid, 0.8), 14)
    fill(c, lg(c, 0, lvl, 0, cy + 66, shade(liquid, 0.25), liquid, shade(liquid, -0.25)))
    c.restore()
    for (let i = 0; i < 12; i += 1) {
      const life = 0.9 + K.rnd(i, 3) * 0.7
      const ph = s.still ? K.rnd(i, 4) : ((tt / life + K.rnd(i, 4)) % 1)
      const x = (K.rnd(i, 5) - 0.5) * 80 * (1 - ph * 0.4)
      const y = cy + 62 - ph * (62 - 6)
      K.circ(c, x + Math.sin(ph * 8 + i) * 2, y, 2 + K.rnd(i, 6) * 3.5)
      stroke(c, 'rgba(255,255,255,0.85)', 1.2)
    }
    c.restore()
    flask()
    stroke(c, 'rgba(220,240,255,0.9)', 3)
    c.beginPath()
    c.moveTo(-40, cy + 40)
    c.lineTo(-10, cy - 18)
    stroke(c, 'rgba(255,255,255,0.55)', 3)
    rr(c, -18, cy - 80, 36, 8, 3)
    fill(c, 'rgba(220,240,255,0.95)')
    for (let i = 0; i < 4; i += 1) {
      c.beginPath()
      c.moveTo(14, cy + 30 + i * 10)
      c.lineTo(24 + i * 1.6, cy + 30 + i * 10)
      stroke(c, 'rgba(220,240,255,0.6)', 1.2)
    }
    for (let k2 = 0; k2 < 3; k2 += 1) {
      const ph = s.still ? 0.3 + k2 * 0.25 : ((tt * 0.5 + k2 / 3) % 1)
      c.save()
      c.globalAlpha *= Math.sin(ph * PI) * 0.8
      K.cloud(c, Math.sin(ph * 4 + k2) * 10, cy - 88 - ph * 30, 34 + ph * 30, 16 + ph * 14)
      fill(c, '#EAF2FA')
      c.restore()
    }
    c.restore()
    const te = s.still ? 1 : ease.out3(seg(t, 0.5, 0.8))
    if (te > 0) {
      c.save()
      c.globalAlpha *= te
      titlePill(s, s.str('text', '化学反应'), 0, 102, liquid, 120)
      c.restore()
    }
  }
})

/** 火箭（箭头朝上，中心在箭体中部） */
function rocket(s: S, flame: number, tt: number): void {
  const c = s.c
  if (flame > 0) {
    const fl = 1 + Math.sin(tt * 40) * 0.12
    c.save()
    K.glow(s, 'rgba(255,170,60,0.9)', 16)
    for (const [w, h, col] of [
      [16, 60, '#FF6A1A'],
      [11, 44, '#FFB020'],
      [6, 28, '#FFF3B0']
    ] as Array<[number, number, string]>) {
      c.beginPath()
      c.moveTo(-w, 40)
      c.quadraticCurveTo(-w * 0.6, 40 + h * flame * fl * 0.6, 0, 40 + h * flame * fl)
      c.quadraticCurveTo(w * 0.6, 40 + h * flame * fl * 0.6, w, 40)
      c.closePath()
      fill(c, col)
    }
    c.restore()
  }
  for (const d of [-1, 1]) {
    K.poly(c, [d * 14, 10, d * 34, 40, d * 34, 48, d * 14, 36])
    fill(c, lg(c, d * 14, 0, d * 34, 0, '#E8414F', '#A8141C'))
  }
  const body = (): void => {
    c.beginPath()
    c.moveTo(0, -62)
    c.bezierCurveTo(22, -40, 18, 10, 15, 40)
    c.lineTo(-15, 40)
    c.bezierCurveTo(-18, 10, -22, -40, 0, -62)
    c.closePath()
  }
  cut(s, body, { w: 3.5 })
  body()
  fill(c, lg(c, -18, 0, 18, 0, '#B9C4D2', '#FFFFFF', '#C9D2DE'))
  c.save()
  body()
  c.clip()
  c.fillStyle = '#E8414F'
  c.fillRect(-30, -66, 60, 22)
  c.restore()
  K.circ(c, 0, -14, 9)
  fill(c, '#3A4A5A')
  K.circ(c, 0, -14, 6.5)
  fill(c, K.rg(c, -2, -16, 1, 7, '#BFE8FF', '#2E7FD6'))
  rr(c, -10, 36, 20, 8, 2)
  fill(c, '#4A5664')
}

add({
  id: 'pk-science-rocket',
  name: '发射成功',
  box: [220, 240],
  at: [0.5, 0.3],
  kw: '火箭 发射 航天 升空 太空 点火 起飞 成功',
  note: '火箭立在发射台上，点火后底下翻起滚滚白烟，火箭抖着加速升空，升到半空保持飞行：尾焰一直喷、星星往下飞掠；下方「发射成功」',
  params: [pText('text', '文字', '发射成功')],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const ign = 0.45
    const tt = s.still ? 2 : t
    const up = s.still ? 1 : ease.in2(seg(t, ign + 0.3, ign + 1.2))
    const y = K.lerp(40, -26, up)
    const flame = s.still ? 1 : c01((t - ign) / 0.2)
    const shake = s.still ? 0 : t > ign ? Math.sin(t * 60) * (up < 1 ? 1.4 : 0.5) : 0
    if (up > 0.6) {
      c.save()
      c.globalAlpha *= (up - 0.6) / 0.4
      for (let i = 0; i < 12; i += 1) {
        const ph = s.still ? K.rnd(i, 3) : ((tt * 1.4 + K.rnd(i, 3)) % 1)
        const x = (K.rnd(i, 4) - 0.5) * 200
        const yy = -110 + ph * 220
        c.beginPath()
        c.moveTo(x, yy)
        c.lineTo(x, yy - 10 - K.rnd(i, 5) * 14)
        stroke(c, rgba(WHITE, 0.7 * Math.sin(ph * PI)), 1.6)
      }
      c.restore()
    }
    if (!s.still && t > ign) {
      for (let i = 0; i < 9; i += 1) {
        const ph = c01((t - ign - i * 0.05) / 1.4)
        if (ph <= 0) continue
        const side = i % 2 ? 1 : -1
        c.save()
        c.globalAlpha *= (1 - ph) * 0.9
        K.cloud(c, side * (14 + ph * 70) + (K.rnd(i, 6) - 0.5) * 10, 96 - ph * 12, 40 + ph * 50, 22 + ph * 26)
        fill(c, '#EEF2F6')
        c.restore()
      }
    }
    if (up < 1) {
      c.save()
      c.globalAlpha *= 1 - up
      rr(c, -40, 88, 80, 10, 3)
      fill(c, '#3A4A5A')
      rr(c, 30, 0, 6, 90, 2)
      fill(c, '#5A6A7A')
      c.restore()
    }
    c.save()
    c.translate(shake, y)
    rocket(s, flame, tt)
    c.restore()
    const te = s.still ? 1 : ease.back(seg(t, ign + 1.1, ign + 1.4), 2)
    if (te > 0) {
      c.save()
      K.scaleAt(c, 0, 104, Math.max(0.001, te))
      titlePill(s, s.str('text', '发射成功'), 0, 104, AMBER, 120)
      c.restore()
    }
  }
})

const PLANETS: Array<[number, number, number, string, boolean]> = [
  [34, 3.0, 4, '#C9B18A', false],
  [50, 2.1, 5.5, '#E8B06A', false],
  [68, 1.5, 6.5, '#4FA8E8', false],
  [86, 1.05, 5, '#E8694F', false],
  [108, 0.7, 9, '#E8C88A', true]
]

add({
  id: 'pk-science-solar',
  name: '太阳系',
  box: [250, 160],
  at: [0.5, 0.24],
  kw: '太阳系 行星 太阳 地球 天文 宇宙 轨道 公转',
  note: '发光的太阳在中间，五颗行星沿着倾斜的椭圆轨道各转各的（越外越慢），转到太阳后面时被挡住，最外面那颗带光环',
  params: [pText('text', '标签', '太阳系')],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const e = ease.out3(s.in(0.4))
    const tt = s.still ? 1.2 : t
    const k = 0.3
    c.save()
    c.globalAlpha *= e
    for (const [r] of PLANETS) {
      K.ell(c, 0, 0, r, r * k)
      stroke(c, rgba(CYAN, 0.28), 1)
    }
    const planet = (i: number, front: boolean): void => {
      const [r, sp, size, col, ring] = PLANETS[i]
      const a = tt * sp + i * 1.3
      const z = Math.sin(a)
      if ((z >= 0) !== front) return
      const x = Math.cos(a) * r
      const y = Math.sin(a) * r * k
      const sc = 0.85 + 0.15 * z
      c.save()
      c.translate(x, y)
      c.scale(sc, sc)
      if (ring) {
        c.beginPath()
        c.ellipse(0, 0, size * 1.9, size * 0.6, -0.3, PI, TAU)
        stroke(c, rgba('#F3E2B8', 0.85), 2)
      }
      K.circ(c, 0, 0, size)
      fill(c, K.rg(c, -size * 0.3, -size * 0.3, 0.5, size, shade(col, 0.4), col, shade(col, -0.45)))
      if (ring) {
        c.beginPath()
        c.ellipse(0, 0, size * 1.9, size * 0.6, -0.3, 0, PI)
        stroke(c, rgba('#F3E2B8', 0.85), 2)
      }
      c.restore()
    }
    for (let i = 0; i < PLANETS.length; i += 1) planet(i, false)
    c.save()
    K.glow(s, 'rgba(255,190,80,0.9)', 22)
    K.circ(c, 0, 0, 17)
    fill(c, K.rg(c, -4, -4, 2, 18, '#FFFBE0', '#FFC24A', '#FF8A2A'))
    c.restore()
    for (let i = 0; i < PLANETS.length; i += 1) planet(i, true)
    c.restore()
    const te = s.still ? 1 : ease.out3(seg(t, 0.5, 0.8))
    if (te > 0) {
      c.save()
      c.globalAlpha *= te
      tagLabel(s, 0, 54, 'SOLAR SYSTEM', s.str('text', '太阳系'), AMBER)
      c.restore()
    }
  }
})

add({
  id: 'pk-science-telescope',
  name: '观星',
  box: [240, 200],
  at: [0.5, 0.28],
  kw: '望远镜 观星 天文 星空 彗星 夜空 宇宙 天文学',
  note: '三脚架上的黄铜望远镜对着右上方的夜空，星星一颗颗亮起闪烁，隔一会儿一颗彗星拖着长尾巴划过；下方「观星」',
  params: [pText('text', '标签', '观星')],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const e = ease.out3(s.in(0.35))
    const tt = s.still ? 1.2 : t
    const stars: Array<[number, number, number]> = [
      [30, -80, 5],
      [70, -60, 3.5],
      [96, -90, 4.5],
      [52, -30, 3],
      [110, -40, 3.5],
      [-10, -70, 3],
      [84, -10, 2.6]
    ]
    stars.forEach(([x, y, r], i) => {
      const on = s.still ? 1 : seg(t, 0.2 + i * 0.1, 0.4 + i * 0.1)
      if (on <= 0) return
      c.save()
      c.globalAlpha *= on
      K.twinkle(s, x, y, r, i % 3 ? WHITE : AMBER, 1.2 + i * 0.2, i * 0.13)
      c.restore()
    })
    const cp = s.still ? 0.5 : ((tt - 0.6) / 2.4) % 1
    if (cp > 0 && cp < 0.6) {
      const u = cp / 0.6
      const x = K.lerp(-30, 130, u)
      const y = K.lerp(-110, -50, u)
      c.save()
      c.globalAlpha *= Math.sin(u * PI)
      c.beginPath()
      c.moveTo(x, y)
      c.lineTo(x - 60, y - 24)
      c.lineWidth = 3
      c.strokeStyle = lg(c, x, y, x - 60, y - 24, 'rgba(255,255,255,0.95)', 'rgba(160,220,255,0)')
      c.lineCap = 'round'
      c.stroke()
      K.glow(s, 'rgba(200,240,255,0.9)', 8)
      K.circ(c, x, y, 3.4)
      fill(c, '#FFFFFF')
      c.restore()
    }
    c.save()
    c.globalAlpha *= e
    c.translate(-50, 40)
    for (const [a, l] of [
      [-0.35, 70],
      [0.35, 70],
      [0.02, 62]
    ]) {
      c.save()
      c.rotate(a)
      rr(c, -2.5, 0, 5, l, 2)
      fill(c, '#6B4A2A')
      c.restore()
    }
    K.circ(c, 0, 0, 6)
    fill(c, '#3A2A1A')
    c.rotate(-0.62)
    const tube = (): void => {
      c.beginPath()
      c.moveTo(-34, -8)
      c.lineTo(70, -13)
      c.lineTo(70, 13)
      c.lineTo(-34, 8)
      c.closePath()
    }
    drop(s, 0.4, 10, 5)
    tube()
    fill(c, K.gold(c, -13, 13))
    noShadow(c)
    for (const x of [-10, 30]) {
      rr(c, x, -12, 6, 24, 2)
      fill(c, '#5A3A12')
    }
    rr(c, 64, -16, 14, 32, 4)
    fill(c, K.gold(c, -16, 16, 64, 78))
    K.ell(c, 78, 0, 4, 14)
    fill(c, K.rg(c, 77, -4, 1, 14, '#BFE8FF', '#2E6FB8'))
    rr(c, -46, -5, 14, 10, 3)
    fill(c, '#3A2A1A')
    c.restore()
    const te = s.still ? 1 : ease.out3(seg(t, 0.6, 0.9))
    if (te > 0) {
      c.save()
      c.globalAlpha *= te
      titlePill(s, s.str('text', '观星'), 40, 84, CYAN, 90)
      c.restore()
    }
  }
})

add({
  id: 'pk-science-circuit',
  name: '电路接通',
  box: [240, 170],
  at: [0.5, 0.28],
  kw: '电路 电流 灯泡 电池 开关 物理 通电 电学',
  note: '蓝图上的简单电路：开关「咔」地合上，电流光点沿着导线一圈圈流动，小灯泡随之亮起发光',
  params: [pText('text', '标签', '电路接通'), pColor('accent', '电流色', AMBER)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', AMBER)
    const e = ease.out3(s.in(0.35))
    const close = s.still ? 1 : ease.back(seg(t, 0.55, 0.75), 2)
    const on = s.still || t >= 0.72
    const tt = s.still ? 1.2 : t
    c.save()
    c.globalAlpha *= e
    blueprint(s, -114, -78, 228, 156, 16)
    const loop: Pt[] = [
      [-80, -40],
      [80, -40],
      [80, 44],
      [-80, 44],
      [-80, -40]
    ]
    c.save()
    c.beginPath()
    c.moveTo(-80, -40)
    c.lineTo(-24, -40)
    c.moveTo(18, -40)
    c.lineTo(80, -40)
    c.lineTo(80, 2)
    c.moveTo(80, 30)
    c.lineTo(80, 44)
    c.lineTo(-80, 44)
    c.lineTo(-80, 18)
    c.moveTo(-80, -6)
    c.lineTo(-80, -40)
    stroke(c, rgba(CYAN, 0.9), 2.4)
    c.restore()
    K.circ(c, -24, -40, 3)
    fill(c, CYAN)
    K.circ(c, 18, -40, 3)
    fill(c, CYAN)
    c.save()
    c.translate(-24, -40)
    c.rotate(-0.6 * (1 - c01(close)))
    c.beginPath()
    c.moveTo(0, 0)
    c.lineTo(42, 0)
    stroke(c, WHITE, 2.8)
    c.restore()
    for (let i = 0; i < 4; i += 1) {
      const y = -6 + i * 6
      c.beginPath()
      c.moveTo(-80 - (i % 2 ? 6 : 12), y)
      c.lineTo(-80 + (i % 2 ? 6 : 12), y)
      stroke(c, WHITE, i % 2 ? 2 : 3)
    }
    text(s, '+', -98, -6, { size: 10, font: F.mono, weight: 700, fill: WHITE })
    const bulbY = 16
    c.save()
    if (on) K.glow(s, rgba(col, 0.95), 20)
    K.circ(c, 80, bulbY, 14)
    fill(c, on ? K.rg(c, 78, bulbY - 3, 2, 15, '#FFFFFF', col) : 'rgba(234,246,255,0.18)')
    c.restore()
    K.circ(c, 80, bulbY, 14)
    stroke(c, WHITE, 1.6)
    c.beginPath()
    c.moveTo(74, bulbY + 4)
    c.lineTo(77, bulbY - 4)
    c.lineTo(80, bulbY + 2)
    c.lineTo(83, bulbY - 4)
    c.lineTo(86, bulbY + 4)
    stroke(c, on ? '#FFFFFF' : rgba(WHITE, 0.6), 1.4)
    if (on) {
      for (let i = 0; i < 12; i += 1) {
        const u = ((tt * 0.35 + i / 12) % 1)
        const p = K.along(loop, u)
        const skip = (p.x > -24 && p.x < 18 && p.y < -38) || (p.x > 78 && p.y > 0 && p.y < 32) || (p.x < -78 && p.y > -8 && p.y < 20)
        if (skip) continue
        c.save()
        K.glow(s, rgba(col, 0.9), 6)
        K.circ(c, p.x, p.y, 2.6)
        fill(c, '#FFFFFF')
        c.restore()
      }
    }
    c.restore()
    text(s, s.str('text', '电路接通'), 0, 4, { size: 15, font: F.hei, weight: 800, fill: on ? WHITE : rgba(WHITE, 0.5), sp: 3, sh: on ? [rgba(col, 0.8), 8] : undefined, alpha: e })
  }
})

add({
  id: 'pk-science-magnet',
  name: '磁场',
  box: [230, 230],
  at: [0.5, 0.28],
  kw: '磁铁 磁场 磁力 吸引 物理 N极 S极 磁感线',
  note: '红蓝马蹄形磁铁，两极之间的磁感线一圈圈向外扩散流动，一枚回形针被吸过来「啪」地贴上、还颤了两下',
  params: [pText('text', '标签', '磁场'), pColor('accent', '磁感线色', CYAN)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', CYAN)
    const e = ease.back(s.in(0.35), 1.6)
    const tt = s.still ? 0.8 : t
    // 磁铁底部弧线最低点在 my + 42，标签放在它下面
    const my = 26
    c.save()
    K.scaleAt(c, 0, my, Math.max(0.001, e))
    for (let k = 1; k <= 4; k += 1) {
      const ph = ((tt * 0.4 + k / 4) % 1)
      c.save()
      c.globalAlpha *= 0.25 + 0.55 * (1 - Math.abs(ph - 0.5) * 2)
      c.beginPath()
      c.ellipse(0, my - 52, 22 + k * 16, 10 + k * 13, 0, PI, TAU)
      c.setLineDash([4, 5])
      c.lineDashOffset = -tt * 20
      stroke(c, col, 1.8)
      c.restore()
    }
    const mag = (): void => {
      c.beginPath()
      c.arc(0, my - 6, 48, PI, 0, true)
      c.lineTo(48, my - 52)
      c.lineTo(22, my - 52)
      c.lineTo(22, my - 6)
      c.arc(0, my - 6, 22, 0, PI)
      c.lineTo(-22, my - 52)
      c.lineTo(-48, my - 52)
      c.closePath()
    }
    cut(s, mag, { w: 4 })
    c.save()
    mag()
    c.clip()
    c.fillStyle = lg(c, -48, 0, 0, 0, '#E8414F', '#C81E2E')
    c.fillRect(-60, my - 60, 60, 120)
    c.fillStyle = lg(c, 0, 0, 48, 0, '#2E6FD6', '#4F8FF0')
    c.fillRect(0, my - 60, 60, 120)
    c.fillStyle = '#DCE3EC'
    c.fillRect(-60, my - 60, 120, 18)
    c.restore()
    text(s, 'N', -35, my - 52 + 9, { size: 13, font: F.black, weight: 900, fill: '#C81E2E' })
    text(s, 'S', 35, my - 52 + 9, { size: 13, font: F.black, weight: 900, fill: '#2E6FD6' })
    const pull = s.still ? 1 : ease.in3(seg(t, 0.5, 0.95))
    const after = s.still ? 1 : seg(t, 0.95, 1.4)
    const shiver = s.still ? 0 : t > 0.95 ? Math.sin((t - 0.95) * 70) * (1 - after) * 0.15 : 0
    const cx = K.lerp(90, 0, pull)
    const cyy = K.lerp(-70, my - 70, pull)
    c.save()
    c.translate(cx, cyy)
    c.rotate(K.lerp(0.8, 0, pull) + shiver)
    c.beginPath()
    c.moveTo(-6, 16)
    c.lineTo(-6, -10)
    c.arc(0, -10, 6, PI, 0)
    c.lineTo(6, 12)
    c.arc(1.5, 12, 4.5, 0, PI)
    c.lineTo(-3, -8)
    stroke(c, '#FFFFFF', 4)
    c.beginPath()
    c.moveTo(-6, 16)
    c.lineTo(-6, -10)
    c.arc(0, -10, 6, PI, 0)
    c.lineTo(6, 12)
    c.arc(1.5, 12, 4.5, 0, PI)
    c.lineTo(-3, -8)
    stroke(c, K.chrome(c, -16, 16, -6, 6), 2)
    c.restore()
    c.restore()
    const te = s.still ? 1 : ease.out3(seg(t, 0.9, 1.2))
    if (te > 0) {
      c.save()
      c.globalAlpha *= te
      tagLabel(s, 0, 94, 'MAGNETIC FIELD', s.str('text', '磁场'), col)
      c.restore()
    }
  }
})

add({
  id: 'pk-science-mitosis',
  name: '细胞分裂',
  box: [240, 170],
  at: [0.5, 0.28],
  kw: '细胞 分裂 有丝分裂 生物 生命 繁殖 细胞核 增殖',
  note: '一个半透明细胞里的细胞核先变成两团，细胞慢慢拉长、中间收出细腰，最后「啵」地一分为二，两个新细胞各自轻轻浮动',
  params: [pText('text', '标签', '细胞分裂'), pColor('accent', '细胞色', MINT)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', MINT)
    const e = ease.back(s.in(0.4), 1.5)
    const u = s.still ? 1 : ease.io2(seg(t, 0.4, 1.6))
    const tt = s.still ? 1 : t
    const sep = u * 54
    const pinch = Math.sin(Math.min(1, u * 1.15) * PI * 0.5)
    c.save()
    K.scaleAt(c, 0, 0, Math.max(0.001, e))
    /** 花生形：左右两段圆弧，中间上下两道贝塞尔收成细腰（nh = 腰的半高） */
    const peanut = (d: number, R: number, nh: number): void => {
      const th = PI * 0.62
      const rx = d / 2
      const lx = -d / 2
      const co = R * Math.cos(th)
      const si = R * Math.sin(th)
      c.beginPath()
      c.arc(rx, 0, R, -th, th)
      c.bezierCurveTo(rx + co - 10, si, 12, nh, 0, nh)
      c.bezierCurveTo(-12, nh, lx - co + 10, si, lx - co, si)
      c.arc(lx, 0, R, PI - th, PI + th)
      c.bezierCurveTo(lx - co + 10, -si, -12, -nh, 0, -nh)
      c.bezierCurveTo(12, -nh, rx + co - 10, -si, rx + co, -si)
      c.closePath()
    }
    const shape = (): void => {
      c.beginPath()
      if (u < 0.92) {
        const R = 44 * (1 + 0.03 * Math.sin(tt * 2))
        peanut(sep, R, R * (1 - pinch * 0.78) * 0.96)
      } else {
        for (const d of [-1, 1]) {
          const fy = s.still ? 0 : Math.sin(tt * 1.5 + d) * 2
          c.moveTo(d * (sep / 2 + 6) + 42, fy)
          c.arc(d * (sep / 2 + 6), fy, 42, 0, TAU)
        }
      }
    }
    c.save()
    K.glow(s, rgba(col, 0.5), 14)
    shape()
    fill(c, rgba(col, 0.28))
    c.restore()
    shape()
    stroke(c, shade(col, 0.2), 2.6)
    const ns = u < 0.25 ? 0 : ease.out2(seg(u, 0.25, 0.7))
    for (const d of [-1, 1]) {
      const x = d * (sep / 2 + (u >= 0.92 ? 6 : 0)) * (u < 0.25 ? 0 : 1) * (0.6 + 0.4 * ns)
      K.circ(c, x, 0, u < 0.25 ? 16 : 11 + 3 * ns)
      fill(c, rgba(PURPLE, 0.75))
      K.circ(c, x - 3, -3, 3)
      fill(c, rgba(WHITE, 0.6))
      if (u < 0.25) break
    }
    for (let i = 0; i < 10; i += 1) {
      const d = i % 2 ? 1 : -1
      const x = d * (sep / 2) + Math.cos(i * 1.7 + tt) * 26
      const y = Math.sin(i * 2.1 + tt * 0.8) * 26
      K.circ(c, x, y, 2)
      fill(c, rgba(WHITE, 0.6))
    }
    c.restore()
    if (!s.still) K.sparks(s, { n: 8, t0: 1.45, dur: 0.5, r0: 6, r1: 30, size: 2.4, colors: [col, WHITE], seed: 51 })
    const te = s.still ? 1 : ease.out3(seg(t, 1.4, 1.7))
    if (te > 0) {
      c.save()
      c.globalAlpha *= te
      titlePill(s, s.str('text', '细胞分裂'), 0, 66, col, 120)
      c.restore()
    }
  }
})

add({
  id: 'pk-science-formula',
  name: '质能方程',
  box: [240, 150],
  at: [0.5, 0.2],
  kw: '公式 方程 E=mc² 物理 爱因斯坦 相对论 定律 推导',
  note: '发光的「E = mc²」一个符号一个符号点亮，等号最后亮；周围三个小粒子沿椭圆轨道绕着公式转，下方一行公式说明',
  params: [pText('text', '公式', 'E = mc²'), pText('text2', '说明', '质能方程 · 质量即能量'), pColor('accent', '发光色', CYAN)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', CYAN)
    const tt = s.still ? 1 : t
    const str = s.str('text', 'E = mc²')
    K.chars(s, str, 0, -8, { size: 50, font: F.serif, weight: 700, italic: true, fill: '#FFFFFF', sh: [rgba(col, 0.95), 16], maxW: 210 }, (i) => {
      const u = s.still ? 1 : seg(t, 0.2 + i * 0.1, 0.35 + i * 0.1)
      if (u <= 0) return null
      // 点亮那一下像灯管启辉：先闪两下再稳定
      const flick = s.still ? 1 : u < 1 ? (Math.sin(t * 80 + i) > 0 ? 1 : 0.4) : 1
      return { a: flick, y: (1 - ease.out3(u)) * 6, sc: 0.9 + 0.1 * u }
    })
    for (let k = 0; k < 3; k += 1) {
      const a = tt * (1.4 + k * 0.3) + k * 2.1
      const x = Math.cos(a) * 110
      const y = -8 + Math.sin(a) * 34
      c.save()
      c.globalAlpha *= 0.5 + 0.5 * ((Math.sin(a) + 1) / 2)
      K.glow(s, rgba([col, PURPLE, MINT][k], 0.9), 8)
      K.circ(c, x, y, 3.6)
      fill(c, '#FFFFFF')
      c.restore()
    }
    c.save()
    c.globalAlpha *= 0.35
    K.ell(c, 0, -8, 110, 34)
    c.setLineDash([3, 6])
    stroke(c, col, 1.2)
    c.restore()
    const le = s.still ? 1 : ease.out3(seg(t, 1.0, 1.3))
    if (le > 0) {
      c.save()
      c.globalAlpha *= le
      text(s, s.str('text2', '质能方程 · 质量即能量'), 0, 44, { size: 13, font: F.hei, weight: 800, fill: WHITE, st: [[NAVY, 5]], sp: 2, maxW: 210 })
      c.restore()
    }
  }
})

add({
  id: 'pk-science-wave',
  name: '声波示波器',
  box: [240, 150],
  at: [0.5, 0.26],
  kw: '声波 波形 示波器 频率 振动 物理 声音 波',
  note: '示波器屏幕上一条正弦波一直往前推，振幅一会儿大一会儿小，屏幕右上读数显示频率，屏幕有扫描线和网格',
  params: [pText('text', '读数', '440 Hz'), pText('text2', '标签', '声波'), pColor('accent', '波形色', MINT)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', MINT)
    const e = ease.out3(s.in(0.35))
    const tt = s.still ? 0.6 : t
    c.save()
    c.globalAlpha *= e
    const body = (): void => rrc(c, 0, 0, 228, 134, 16)
    cut(s, body, { w: 3.5, edge: '#3A4A5A' })
    body()
    fill(c, lg(c, 0, -67, 0, 67, '#4A5664', '#2A323C'))
    const scr = (): void => rrc(c, -14, -4, 176, 104, 8)
    scr()
    fill(c, '#06140E')
    c.save()
    scr()
    c.clip()
    c.strokeStyle = rgba(col, 0.15)
    c.lineWidth = 1
    c.beginPath()
    for (let x = -102; x <= 74; x += 22) {
      c.moveTo(x, -56)
      c.lineTo(x, 48)
    }
    for (let y = -56; y <= 48; y += 21) {
      c.moveTo(-102, y)
      c.lineTo(74, y)
    }
    c.stroke()
    const amp = 30 * (0.6 + 0.4 * Math.sin(tt * 1.3))
    const reveal = s.still ? 1 : ease.out2(seg(t, 0.2, 0.8))
    c.beginPath()
    for (let x = -102; x <= -102 + 176 * reveal; x += 2) {
      const y = -4 + Math.sin(x * 0.09 - tt * 8) * amp * (0.8 + 0.2 * Math.sin(x * 0.02))
      if (x === -102) c.moveTo(x, y)
      else c.lineTo(x, y)
    }
    c.save()
    K.glow(s, rgba(col, 0.9), 10)
    stroke(c, col, 2.4)
    c.restore()
    c.fillStyle = 'rgba(255,255,255,0.03)'
    for (let y = -56; y < 48; y += 3) c.fillRect(-102, y, 176, 1)
    c.restore()
    text(s, s.str('text', '440 Hz'), 64, -44, { size: 11, font: F.mono, weight: 700, fill: col, align: 'right' })
    for (let i = 0; i < 3; i += 1) {
      K.circ(c, 94, -36 + i * 26, 8)
      fill(c, lg(c, 86, 0, 102, 0, '#8A96A4', '#3A4450'))
      c.save()
      c.translate(94, -36 + i * 26)
      c.rotate(i + (s.still ? 0 : Math.sin(tt + i) * 0.4))
      rr(c, -1, -7, 2, 6, 1)
      fill(c, '#FFFFFF')
      c.restore()
    }
    text(s, s.str('text2', '声波'), 94, 46, { size: 10, font: F.hei, weight: 800, fill: WHITE })
    c.restore()
  }
})

add({
  id: 'pk-science-thermo',
  name: '温度计',
  box: [180, 210],
  at: [0.82, 0.28],
  kw: '温度 温度计 升温 高温 天气 发烧 测温 摄氏度',
  note: '玻璃温度计里的红色液柱从低处一路往上爬，读数跟着从 0 滚到你设的度数，到顶后液柱轻轻上下浮；旁边刻度和数字',
  params: [pText('num', '温度', '38.5'), pText('text', '单位', '°C'), pColor('accent', '液柱色', '#FF4D4D')],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', '#FF4D4D')
    const target = Number.parseFloat(s.str('num', '38.5'))
    const tv = Number.isFinite(target) ? target : 38.5
    const e = ease.back(s.in(0.35), 1.6)
    const u = s.still ? 1 : ease.out3(seg(t, 0.3, 1.4))
    const bob = s.still ? 0 : Math.sin(t * 2.5) * 0.015 * c01((t - 1.4) / 0.3)
    const lv = K.clamp((tv / 50) * u + bob, 0.04, 1)
    const x = -26
    const top = -86
    const bot = 52
    c.save()
    K.scaleAt(c, x, 0, Math.max(0.001, e))
    const tube = (): void => {
      c.beginPath()
      c.arc(x, top + 12, 12, PI, 0)
      c.lineTo(x + 12, bot)
      c.arc(x, bot + 14, 22, -PI * 0.35, PI * 1.35)
      c.lineTo(x - 12, top + 12)
      c.closePath()
    }
    cut(s, tube, { w: 4 })
    tube()
    fill(c, 'rgba(220,240,255,0.25)')
    const ly = K.lerp(bot, top + 10, lv)
    rr(c, x - 6, ly, 12, bot - ly + 10, 6)
    c.save()
    K.glow(s, rgba(col, 0.8), 10)
    fill(c, lg(c, x - 6, 0, x + 6, 0, shade(col, 0.2), col, shade(col, -0.25)))
    c.restore()
    K.circ(c, x, bot + 14, 17)
    fill(c, K.rg(c, x - 5, bot + 9, 2, 18, shade(col, 0.4), col, shade(col, -0.3)))
    tube()
    stroke(c, 'rgba(220,240,255,0.9)', 2.4)
    c.beginPath()
    c.moveTo(x - 7, top + 14)
    c.lineTo(x - 7, bot - 6)
    stroke(c, 'rgba(255,255,255,0.6)', 2.4)
    for (let i = 0; i <= 10; i += 1) {
      const y = K.lerp(bot, top + 10, i / 10)
      c.beginPath()
      c.moveTo(x + 16, y)
      c.lineTo(x + (i % 2 ? 22 : 28), y)
      stroke(c, rgba(WHITE, 0.8), 1.4)
      if (i % 2 === 0) text(s, String(i * 5), x + 34, y, { size: 8, font: F.mono, weight: 700, fill: rgba(WHITE, 0.8), align: 'left' })
    }
    c.restore()
    const ne = s.still ? 1 : ease.out3(seg(t, 0.3, 0.6))
    if (ne > 0) {
      c.save()
      c.globalAlpha *= ne
      const shown = s.still ? tv : tv * u
      const digits = (String(tv).split('.')[1] ?? '').length
      text(s, `${shown.toFixed(digits)}${s.str('text', '°C')}`, 40, ly - 6, { size: 22, font: F.cond, weight: 700, fill: '#FFFFFF', st: [[NAVY, 5]], sh: [rgba(col, 0.6), 8], maxW: 90 })
      c.restore()
    }
  }
})

/** 心电图一个周期（P 波、QRS 波群、T 波），x ∈ [0, 1) → y（向上为负） */
function ecg(x: number): number {
  const u = ((x % 1) + 1) % 1
  const g = (m: number, w: number, a: number): number => a * Math.exp(-Math.pow((u - m) / w, 2))
  return -g(0.18, 0.03, 6) + g(0.36, 0.012, 8) - g(0.4, 0.015, 34) + g(0.44, 0.014, 12) - g(0.66, 0.05, 9)
}

add({
  id: 'pk-science-heartbeat',
  name: '心跳',
  box: [240, 160],
  at: [0.5, 0.26],
  kw: '心跳 心电图 心脏 医学 生命 健康 脉搏 ECG',
  note: '心电图绿线一直往右扫，每到 QRS 尖峰时左边的心脏就「咚」地缩一下并发光；右上角心率数字',
  params: [pText('num', '心率', '72'), pText('text', '单位', 'BPM'), pColor('accent', '线色', MINT)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', MINT)
    const e = ease.out3(s.in(0.35))
    const bpm = K.clamp(Number(s.str('num', '72')) || 72, 30, 200)
    const per = 60 / bpm
    const tt = s.still ? per * 0.4 : t
    c.save()
    c.globalAlpha *= e
    blueprint(s, -114, -64, 228, 128, 16)
    const x0 = -40
    const x1 = 100
    const span = 2.2
    const head = (tt / per) % span
    c.save()
    rr(c, -114, -64, 228, 128, 16)
    c.clip()
    c.beginPath()
    let started = false
    for (let i = 0; i <= 140; i += 1) {
      const xx = x0 + (i / 140) * (x1 - x0)
      const ph = (i / 140) * span
      const behind = (head - ph + span) % span
      if (behind > span * 0.82) {
        started = false
        continue
      }
      const y = 10 + ecg(ph)
      if (!started) {
        c.moveTo(xx, y)
        started = true
      } else c.lineTo(xx, y)
    }
    c.save()
    K.glow(s, rgba(col, 0.9), 8)
    stroke(c, col, 2.4)
    c.restore()
    const hx = x0 + (head / span) * (x1 - x0)
    K.circ(c, hx, 10 + ecg(head), 3.4)
    fill(c, '#FFFFFF')
    c.restore()
    const beat = s.still ? 0.4 : Math.exp(-Math.pow((((tt / per) % 1) - 0.42) / 0.06, 2))
    c.save()
    K.scaleAt(c, -78, 4, 1 + beat * 0.14)
    c.save()
    K.glow(s, rgba('#FF4D6A', 0.5 + beat * 0.5), 10 + beat * 10)
    K.heart(c, -78, 4, 24)
    fill(c, K.rg(c, -86, -4, 2, 30, '#FF8A9A', '#FF4D6A', '#C81E3E'))
    c.restore()
    c.restore()
    text(s, s.str('num', '72'), 72, -40, { size: 22, font: F.cond, weight: 700, fill: col, align: 'right' })
    text(s, s.str('text', 'BPM'), 76, -38, { size: 8, font: F.mono, weight: 700, fill: rgba(col, 0.8), align: 'left' })
    c.restore()
  }
})

add({
  id: 'pk-science-prism',
  name: '光的色散',
  box: [250, 160],
  at: [0.5, 0.26],
  kw: '三棱镜 色散 光 彩虹 折射 光谱 物理 牛顿',
  note: '一束白光从左边射进三棱镜，在里面折一下，从另一边散成七色光扇形展开，光带一直微微闪动',
  params: [pText('text', '标签', '光的色散')],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const e = ease.out3(s.in(0.3))
    const beam = s.still ? 1 : ease.out2(seg(t, 0.3, 0.7))
    const spread = s.still ? 1 : ease.out3(seg(t, 0.7, 1.3))
    const tt = s.still ? 0.4 : t
    const cols = ['#FF3B3B', '#FF8A2A', '#FFD23A', '#4FD06A', '#2EC4E6', '#3C6CF0', '#8B6CF0']
    const tri: Pt[] = [
      [0, -52],
      [-50, 34],
      [50, 34]
    ]
    const entry: Pt = [-26, -6]
    const exit: Pt = [24, -4]
    c.save()
    c.globalAlpha *= e
    if (beam > 0) {
      const sx = -126
      const sy = -36
      c.save()
      K.glow(s, 'rgba(255,255,255,0.9)', 8)
      c.beginPath()
      c.moveTo(sx, sy)
      c.lineTo(K.lerp(sx, entry[0], beam), K.lerp(sy, entry[1], beam))
      stroke(c, '#FFFFFF', 4)
      c.restore()
    }
    if (spread > 0) {
      cols.forEach((col, i) => {
        const a = -0.12 + i * 0.07
        const len = 110 * spread
        const fl = s.still ? 1 : 0.85 + 0.15 * Math.sin(tt * 6 + i)
        c.save()
        c.globalAlpha *= fl * 0.9
        c.beginPath()
        c.moveTo(exit[0], exit[1] - 3)
        c.lineTo(exit[0] + Math.cos(a) * len, exit[1] + Math.sin(a) * len - 4)
        c.lineTo(exit[0] + Math.cos(a + 0.06) * len, exit[1] + Math.sin(a + 0.06) * len + 2)
        c.lineTo(exit[0], exit[1] + 3)
        c.closePath()
        fill(c, col)
        c.restore()
      })
    }
    const prism = (): void => K.roundPoly(c, tri, 5)
    drop(s, 0.35, 12, 5)
    prism()
    fill(c, lg(c, -50, -52, 50, 34, 'rgba(220,240,255,0.45)', 'rgba(160,200,240,0.25)', 'rgba(220,240,255,0.4)'))
    noShadow(c)
    if (beam >= 1) {
      c.beginPath()
      c.moveTo(entry[0], entry[1])
      c.lineTo(exit[0], exit[1])
      stroke(c, 'rgba(255,255,255,0.8)', 3)
    }
    prism()
    stroke(c, 'rgba(230,245,255,0.95)', 2.4)
    c.beginPath()
    c.moveTo(-8, -38)
    c.lineTo(-34, 22)
    stroke(c, 'rgba(255,255,255,0.6)', 2.4)
    c.restore()
    const te = s.still ? 1 : ease.out3(seg(t, 1.1, 1.4))
    if (te > 0) {
      c.save()
      c.globalAlpha *= te
      titlePill(s, s.str('text', '光的色散'), -40, 62, CYAN, 120)
      c.restore()
    }
  }
})

add({
  id: 'pk-science-gravity',
  name: '万有引力',
  box: [220, 210],
  at: [0.5, 0.28],
  kw: '万有引力 重力 苹果 牛顿 物理 自由落体 加速度 引力',
  note: '红苹果从树枝上掉下来，越落越快（旁边的残影间距越拉越大），落地弹两下；旁边标注「g = 9.8 m/s²」和下落箭头',
  params: [pText('text', '标签', '万有引力'), pText('text2', '标注', 'g = 9.8 m/s²')],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const e = ease.out3(s.in(0.3))
    const T0 = 0.45
    const fallT = 0.6
    const gy = 64
    const top = -70
    const ft = Math.max(0, t - T0)
    let y = top
    if (s.still) y = gy - 16
    else if (ft < fallT) y = top + (gy - 16 - top) * Math.pow(ft / fallT, 2)
    else {
      const bt = ft - fallT
      y = gy - 16 - Math.abs(Math.sin(bt * 9) * 18 * Math.exp(-bt * 4.5))
    }
    const apple = (x: number, yy: number, a = 1): void => {
      c.save()
      c.globalAlpha *= a
      c.translate(x, yy)
      c.beginPath()
      c.moveTo(0, -10)
      c.bezierCurveTo(8, -18, 22, -12, 20, 4)
      c.bezierCurveTo(18, 16, 6, 20, 0, 15)
      c.bezierCurveTo(-6, 20, -18, 16, -20, 4)
      c.bezierCurveTo(-22, -12, -8, -18, 0, -10)
      c.closePath()
      fill(c, K.rg(c, -6, -6, 2, 24, '#FF8A7A', '#E8263A', '#9A1020'))
      c.beginPath()
      c.moveTo(0, -10)
      c.lineTo(2, -18)
      stroke(c, '#6B3A17', 2.4)
      c.restore()
    }
    c.save()
    c.globalAlpha *= e
    c.beginPath()
    c.moveTo(-110, top - 30)
    c.quadraticCurveTo(-40, top - 24, 20, top - 18)
    stroke(c, '#6B4A2A', 7)
    for (const [x, yy, a] of [
      [-60, top - 30, -0.5],
      [-20, top - 16, 0.6],
      [10, top - 30, -0.3]
    ]) {
      c.save()
      c.translate(x, yy)
      c.rotate(a)
      K.ell(c, 0, 0, 14, 7)
      fill(c, '#3FA34D')
      c.restore()
    }
    c.beginPath()
    c.moveTo(-110, gy)
    c.lineTo(110, gy)
    stroke(c, rgba(CYAN, 0.6), 2)
    c.restore()
    if (!s.still && ft > 0 && ft < fallT) {
      for (let k = 1; k <= 3; k += 1) {
        const pt = Math.max(0, ft - k * 0.08)
        const py = top + (gy - 16 - top) * Math.pow(pt / fallT, 2)
        apple(0, py, 0.18 * (4 - k))
      }
    }
    apple(0, y)
    if (!s.still && ft > fallT && ft < fallT + 0.2) {
      K.sparks(s, { n: 6, y: gy, t0: T0 + fallT, dur: 0.3, r0: 6, r1: 26, size: 2, colors: [WHITE], kind: 'line', seed: 61 })
    }
    const ae = s.still ? 1 : ease.out3(seg(t, 0.2, 0.5))
    if (ae > 0) {
      c.save()
      c.globalAlpha *= ae
      c.beginPath()
      c.moveTo(46, -40)
      c.lineTo(46, 30)
      stroke(c, AMBER, 3)
      K.poly(c, [38, 26, 54, 26, 46, 40])
      fill(c, AMBER)
      text(s, s.str('text2', 'g = 9.8 m/s²'), 58, -6, { size: 12, font: F.mono, weight: 700, fill: WHITE, align: 'left', st: [[NAVY, 4]] })
      c.restore()
    }
    const te = s.still ? 1 : ease.out3(seg(t, 1.1, 1.4))
    if (te > 0) {
      c.save()
      c.globalAlpha *= te
      titlePill(s, s.str('text', '万有引力'), 0, 90, AMBER, 120)
      c.restore()
    }
  }
})

add({
  id: 'pk-science-virus',
  name: '病毒',
  box: [200, 222],
  at: [0.8, 0.26],
  kw: '病毒 细菌 微生物 感染 防疫 免疫 冠状 显微',
  note: '带一圈蛋白刺突的病毒球在空中慢慢自转、上下漂，刺突一伸一缩地抖动，周围几个小病毒颗粒绕着飘；下方「病毒」',
  params: [pText('text', '标签', '病毒'), pColor('accent', '颜色', '#FF6B7A')],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', '#FF6B7A')
    const e = ease.back(s.in(0.4), 1.6)
    const tt = s.still ? 0.5 : t
    const cy = -10 + (s.still ? 0 : Math.sin(tt * 1.4) * 4)
    const virus = (x: number, y: number, R: number, rot: number, seed: number): void => {
      const n = 14
      for (let i = 0; i < n; i += 1) {
        const a = rot + (i / n) * TAU
        const L = R * (0.32 + 0.06 * Math.sin(tt * 4 + i + seed))
        const bx = x + Math.cos(a) * R
        const by = y + Math.sin(a) * R
        c.beginPath()
        c.moveTo(bx, by)
        c.lineTo(bx + Math.cos(a) * L, by + Math.sin(a) * L)
        stroke(c, shade(col, -0.25), R * 0.08)
        K.circ(c, bx + Math.cos(a) * L, by + Math.sin(a) * L, R * 0.12)
        fill(c, shade(col, 0.2))
      }
      K.circ(c, x, y, R)
      fill(c, K.rg(c, x - R * 0.3, y - R * 0.3, 1, R, shade(col, 0.4), col, shade(col, -0.35)))
      for (let i = 0; i < 6; i += 1) {
        const a = rot * 1.3 + i * 1.1 + seed
        K.circ(c, x + Math.cos(a) * R * 0.5, y + Math.sin(a) * R * 0.45, R * 0.12)
        fill(c, rgba(shade(col, -0.45), 0.5))
      }
    }
    c.save()
    K.scaleAt(c, 0, cy, Math.max(0.001, e))
    for (let k = 0; k < 3; k += 1) {
      const a = tt * 0.6 + k * 2.1
      virus(Math.cos(a) * 76, cy + Math.sin(a) * 46, 10, tt * 0.8 + k, k + 3)
    }
    c.save()
    K.glow(s, rgba(col, 0.5), 14)
    virus(0, cy, 40, tt * 0.3, 1)
    c.restore()
    c.restore()
    const te = s.still ? 1 : ease.out3(seg(t, 0.5, 0.8))
    if (te > 0) {
      c.save()
      c.globalAlpha *= te
      tagLabel(s, 0, 84, 'VIRUS', s.str('text', '病毒'), col)
      c.restore()
    }
  }
})

add({
  id: 'pk-science-molecule',
  name: '分子结构',
  box: [220, 218],
  at: [0.8, 0.28],
  kw: '分子 分子结构 球棍模型 化学 化学键 原子 水分子 结构',
  note: '球棍模型的分子在三维空间里慢慢转（前面的球大而亮、后面的小而暗），化学键跟着透视伸缩；下方分子式（默认 H₂O）',
  params: [pText('text', '分子式', 'H₂O'), pText('text2', '名称', '水分子')],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const e = ease.back(s.in(0.4), 1.5)
    const ry = s.still ? 0.6 : t * 1.1
    const rx = 0.35 + (s.still ? 0 : Math.sin(t * 0.7) * 0.15)
    const atoms: Array<[[number, number, number], number, string]> = [
      [[0, 0, 0], 26, '#FF5A5A'],
      [[-46, 30, 10], 17, '#EAF6FF'],
      [[46, 30, -10], 17, '#EAF6FF'],
      [[0, -46, 30], 12, '#8B6CF0'],
      [[-30, -30, -36], 10, '#6CF0B0'],
      [[34, -24, -30], 10, '#6CF0B0']
    ]
    const bonds: Array<[number, number]> = [
      [0, 1],
      [0, 2],
      [0, 3],
      [3, 4],
      [3, 5]
    ]
    const cy = -10
    const P = atoms.map(([p]) => proj(p, ry, rx))
    c.save()
    K.scaleAt(c, 0, cy, Math.max(0.001, e))
    const order = atoms.map((_, i) => i).sort((a, b) => P[a][2] - P[b][2])
    const drawn = new Set<number>()
    for (const i of order) {
      for (const [a, b] of bonds) {
        if ((a !== i && b !== i) || drawn.has(a * 10 + b)) continue
        const other = a === i ? b : a
        if (P[other][2] > P[i][2]) continue
        drawn.add(a * 10 + b)
        const z = (P[a][2] + P[b][2]) / 2
        c.beginPath()
        c.moveTo(P[a][0], cy + P[a][1])
        c.lineTo(P[b][0], cy + P[b][1])
        stroke(c, rgba('#C9D6E6', 0.55 + 0.4 * c01((z + 50) / 100)), 7)
      }
      const [x, y, z] = P[i]
      const k = 1 + z / 160
      const [, r, col] = atoms[i]
      c.save()
      c.globalAlpha *= 0.55 + 0.45 * c01((z + 50) / 100)
      K.circ(c, x, cy + y, r * k)
      fill(c, K.rg(c, x - r * 0.35 * k, cy + y - r * 0.35 * k, 1, r * k * 1.1, '#FFFFFF', col, shade(col, -0.45)))
      c.restore()
    }
    for (const [a, b] of bonds) {
      if (drawn.has(a * 10 + b)) continue
      c.beginPath()
      c.moveTo(P[a][0], cy + P[a][1])
      c.lineTo(P[b][0], cy + P[b][1])
      stroke(c, 'rgba(201,214,230,0.9)', 7)
    }
    c.restore()
    const te = s.still ? 1 : ease.out3(seg(t, 0.5, 0.8))
    if (te > 0) {
      c.save()
      c.globalAlpha *= te
      tagLabel(s, 0, 82, s.str('text', 'H₂O'), s.str('text2', '水分子'), CYAN)
      c.restore()
    }
  }
})

const DIPPER: Pt[] = [
  [-96, -38],
  [-60, -30],
  [-30, -14],
  [2, 2],
  [12, 40],
  [60, 46],
  [70, 8]
]

add({
  id: 'pk-science-constellation',
  name: '北斗七星',
  box: [240, 160],
  at: [0.5, 0.22],
  kw: '星座 北斗七星 星空 天文 星星 连线 夜空 北极星',
  note: '七颗星一颗颗亮起，细线按顺序把它们连成勺子形，最后勺口方向延长出虚线指向北极星，北极星一闪；标签「北斗七星」',
  params: [pText('text', '标签', '北斗七星')],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const e = ease.out3(s.in(0.3))
    c.save()
    c.globalAlpha *= e
    for (let i = 0; i < 18; i += 1) {
      const x = (K.rnd(i, 3) - 0.5) * 230
      const y = (K.rnd(i, 4) - 0.5) * 140
      c.save()
      c.globalAlpha *= 0.3 + 0.4 * (s.still ? 0.6 : (Math.sin(t * 2 + i) + 1) / 2)
      K.circ(c, x, y, 1 + K.rnd(i, 5))
      fill(c, WHITE)
      c.restore()
    }
    const lu = s.still ? 1 : ease.io2(seg(t, 0.6, 1.4))
    if (lu > 0) {
      K.trim(c, [...DIPPER, DIPPER[3]], lu)
      c.save()
      K.glow(s, rgba(CYAN, 0.8), 6)
      stroke(c, rgba(CYAN, 0.85), 1.8)
      c.restore()
    }
    DIPPER.forEach(([x, y], i) => {
      const u = s.still ? 1 : ease.back(seg(t, 0.1 + i * 0.07, 0.3 + i * 0.07), 2.4)
      if (u <= 0) return
      c.save()
      K.scaleAt(c, x, y, Math.max(0.001, u))
      K.twinkle(s, x, y, 7 + (i % 3), '#FFFFFF', 1.6 + i * 0.1, i * 0.2)
      c.restore()
    })
    const pu = s.still ? 1 : ease.out2(seg(t, 1.4, 1.8))
    if (pu > 0) {
      const a = DIPPER[5]
      const b = DIPPER[6]
      const dx = b[0] - a[0]
      const dy = b[1] - a[1]
      const end: Pt = [b[0] + dx * 2.4, b[1] + dy * 2.4]
      c.save()
      c.setLineDash([3, 5])
      c.beginPath()
      c.moveTo(b[0], b[1])
      c.lineTo(K.lerp(b[0], end[0], pu), K.lerp(b[1], end[1], pu))
      stroke(c, rgba(AMBER, 0.8), 1.6)
      c.restore()
      if (pu >= 1) {
        K.twinkle(s, end[0], end[1], 10, AMBER, 1.1, 0)
        text(s, '北极星', end[0] + 16, end[1] + 2, { size: 10, font: F.hei, weight: 800, fill: AMBER, align: 'left' })
      }
    }
    c.restore()
    const te = s.still ? 1 : ease.out3(seg(t, 1.2, 1.5))
    if (te > 0) {
      c.save()
      c.globalAlpha *= te
      text(s, s.str('text', '北斗七星'), -60, 54, { size: 16, font: F.hei, weight: 800, fill: WHITE, sp: 4, sh: [rgba(CYAN, 0.8), 8] })
      c.restore()
    }
  }
})

add({
  id: 'pk-science-blackhole',
  name: '黑洞',
  box: [240, 170],
  at: [0.5, 0.26],
  kw: '黑洞 宇宙 天体 引力 吸积盘 视界 天文 时空',
  note: '漆黑的黑洞外面一圈橙金色吸积盘高速旋转（前半圈亮、后半圈被引力弯到黑洞顶上），周围的星点被一点点吸进去',
  params: [pText('text', '标签', '黑洞'), pColor('accent', '吸积盘色', '#FF9A3A')],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', '#FF9A3A')
    const e = ease.out3(s.in(0.5))
    const tt = s.still ? 0.8 : t
    const R = 30
    c.save()
    c.globalAlpha *= e
    for (let i = 0; i < 14; i += 1) {
      const ph = s.still ? K.rnd(i, 3) : ((tt * 0.25 + K.rnd(i, 3)) % 1)
      const a = K.rnd(i, 4) * TAU + ph * 4
      const r = 120 * (1 - ph) + R
      c.save()
      c.globalAlpha *= (1 - ph) * 0.9
      K.circ(c, Math.cos(a) * r, Math.sin(a) * r * 0.55, 1.4 + K.rnd(i, 5))
      fill(c, WHITE)
      c.restore()
    }
    const disk = (front: boolean): void => {
      for (let k = 0; k < 4; k += 1) {
        const rx = R * 2.2 + k * 10
        const ry = rx * 0.22
        c.save()
        c.globalAlpha *= 0.9 - k * 0.18
        c.beginPath()
        if (front) c.ellipse(0, 0, rx, ry, 0, 0, PI)
        else c.ellipse(0, 0, rx, ry, 0, PI, TAU)
        c.lineWidth = 7 - k
        c.setLineDash([18, 8])
        c.lineDashOffset = -tt * (60 - k * 8)
        c.strokeStyle = k === 0 ? '#FFF0C8' : K.mix(col, '#FFF0C8', 0.4 - k * 0.1)
        K.glow(s, rgba(col, 0.9), 12)
        c.stroke()
        c.restore()
      }
    }
    disk(false)
    c.save()
    c.globalAlpha *= 0.85
    for (let k = 0; k < 3; k += 1) {
      c.beginPath()
      c.ellipse(0, -R * 0.15, R * 1.35 + k * 5, R * 1.15 + k * 5, 0, PI * 1.08, PI * 1.92)
      K.glow(s, rgba(col, 0.9), 10)
      stroke(c, k === 0 ? '#FFE6A8' : rgba(col, 0.7 - k * 0.2), 4 - k)
    }
    c.restore()
    K.circ(c, 0, 0, R)
    fill(c, '#000000')
    K.circ(c, 0, 0, R + 1.5)
    stroke(c, rgba('#FFE6A8', 0.9), 1.6)
    disk(true)
    c.restore()
    const te = s.still ? 1 : ease.out3(seg(t, 0.7, 1.0))
    if (te > 0) {
      c.save()
      c.globalAlpha *= te
      tagLabel(s, 0, 66, 'BLACK HOLE', s.str('text', '黑洞'), col)
      c.restore()
    }
  }
})

add({
  id: 'pk-science-sprout',
  name: '光合作用',
  box: [200, 210],
  at: [0.8, 0.28],
  kw: '光合作用 植物 发芽 生长 种子 生物 叶子 阳光',
  note: '土里的种子顶出嫩芽，茎往上长、两片叶子先后展开，右上角太阳的光线照下来，叶子边冒出小气泡（O₂）往上飘',
  params: [pText('text', '标签', '光合作用'), pColor('accent', '叶子色', '#4FD06A')],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', '#4FD06A')
    const e = ease.out3(s.in(0.3))
    const g = s.still ? 1 : ease.out2(seg(t, 0.3, 1.3))
    const tt = s.still ? 1 : t
    const gy = 54
    c.save()
    c.globalAlpha *= e
    c.save()
    c.translate(62, -70)
    c.rotate(tt * 0.3)
    c.fillStyle = rgba(AMBER, 0.9)
    K.rays(c, 0, 0, 20, 32, 10, 0, 0.5)
    c.fill()
    c.restore()
    K.circ(c, 62, -70, 16)
    fill(c, K.rg(c, 58, -74, 2, 17, '#FFF6C8', AMBER))
    for (let k = 0; k < 3; k += 1) {
      const ph = s.still ? 0.5 : ((tt * 0.8 + k / 3) % 1)
      c.save()
      c.globalAlpha *= 0.6 * Math.sin(ph * PI)
      c.beginPath()
      c.moveTo(50 - k * 6, -56 + k * 4)
      c.lineTo(K.lerp(50 - k * 6, 8, ph), K.lerp(-56 + k * 4, 0, ph))
      stroke(c, AMBER, 2)
      c.restore()
    }
    K.ell(c, 0, gy + 8, 90, 18)
    fill(c, lg(c, 0, gy - 10, 0, gy + 26, '#8A5A2B', '#5A3A1E'))
    const sh = 70 * g
    c.beginPath()
    c.moveTo(0, gy)
    c.quadraticCurveTo(-6, gy - sh * 0.5, 2, gy - sh)
    stroke(c, '#3E9A4A', 5)
    const leaf = (side: number, at: number, size: number): void => {
      const lu = s.still ? 1 : ease.back(seg(g, at, at + 0.35), 1.8)
      if (lu <= 0) return
      const y = gy - sh * (at + 0.3)
      c.save()
      c.translate(side * 2, y)
      c.rotate(side * (0.6 + (s.still ? 0 : Math.sin(tt * 2 + side) * 0.06)))
      c.scale(side * lu, lu)
      c.beginPath()
      c.moveTo(0, 0)
      c.bezierCurveTo(size * 0.3, -size * 0.5, size, -size * 0.4, size * 1.1, 0)
      c.bezierCurveTo(size, size * 0.3, size * 0.3, size * 0.3, 0, 0)
      fill(c, lg(c, 0, 0, size, 0, shade(col, -0.2), col, shade(col, 0.3)))
      c.beginPath()
      c.moveTo(0, 0)
      c.quadraticCurveTo(size * 0.5, -size * 0.1, size, 0)
      stroke(c, rgba('#FFFFFF', 0.5), 1.2)
      c.restore()
    }
    leaf(-1, 0.25, 34)
    leaf(1, 0.5, 30)
    if (g >= 1 || s.still) {
      for (let k = 0; k < 4; k += 1) {
        const ph = s.still ? 0.2 + k * 0.2 : ((tt * 0.5 + k / 4) % 1)
        c.save()
        c.globalAlpha *= Math.sin(ph * PI)
        const bx = (k % 2 ? 30 : -34) + Math.sin(ph * 6 + k) * 4
        const by = gy - 40 - ph * 50
        K.circ(c, bx, by, 6)
        stroke(c, WHITE, 1.4)
        text(s, 'O₂', bx, by + 0.5, { size: 5.5, font: F.en, weight: 800, fill: WHITE })
        c.restore()
      }
    }
    c.restore()
    const te = s.still ? 1 : ease.out3(seg(t, 1.2, 1.5))
    if (te > 0) {
      c.save()
      c.globalAlpha *= te
      titlePill(s, s.str('text', '光合作用'), 0, 92, col, 120)
      c.restore()
    }
  }
})

const ELEMENTS: Array<[string, string, number, string]> = [
  ['H', '氢', 1, '1.008'],
  ['He', '氦', 2, '4.003'],
  ['Li', '锂', 3, '6.94'],
  ['C', '碳', 6, '12.011'],
  ['O', '氧', 8, '15.999'],
  ['Au', '金', 79, '196.97']
]

add({
  id: 'pk-science-element',
  name: '元素周期表',
  box: [190, 200],
  at: [0.8, 0.26],
  kw: '元素 元素周期表 化学 原子序数 碳 氧 金 化学元素',
  note: '元素格子像老虎机一样一格格翻：氢 → 氦 → 锂 → 碳 → 氧，最后停在你选的元素上，格子描边亮一下',
  params: [K.pSelect('pick', '停在哪个元素', '3', ELEMENTS.map(([sym, zh], i) => [String(i), `${sym} ${zh}`] as [string, string])), pColor('accent', '主色', PURPLE)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', PURPLE)
    const pick = K.clamp(Math.round(Number(s.str('pick', '3')) || 0), 0, ELEMENTS.length - 1)
    const e = ease.back(s.in(0.35), 1.6)
    const steps = pick + ELEMENTS.length
    const u = s.still ? 1 : ease.out3(seg(t, 0.3, 1.4))
    const pos = u * steps
    const cur = Math.floor(pos)
    const frac = pos - cur
    const W = 140
    const H = 160
    c.save()
    K.scaleAt(c, 0, 0, Math.max(0.001, e))
    const tile = (): void => rrc(c, 0, 0, W, H, 16)
    drop(s, 0.4, 14, 6)
    tile()
    fill(c, lg(c, 0, -H / 2, 0, H / 2, shade(col, 0.15), shade(col, -0.35)))
    noShadow(c)
    c.save()
    tile()
    c.clip()
    const face = (idx: number, dy: number): void => {
      const [sym, zh, num, mass] = ELEMENTS[((idx % ELEMENTS.length) + ELEMENTS.length) % ELEMENTS.length]
      c.save()
      c.translate(0, dy)
      text(s, String(num), -W / 2 + 14, -H / 2 + 20, { size: 15, font: F.cond, weight: 700, fill: WHITE, align: 'left' })
      text(s, sym, 0, -6, { size: 62, font: F.en, weight: 800, fill: '#FFFFFF', sh: ['rgba(0,0,0,0.3)', 6, 2] })
      text(s, zh, 0, 40, { size: 17, font: F.hei, weight: 800, fill: WHITE })
      text(s, mass, 0, 62, { size: 10, font: F.mono, weight: 700, fill: rgba(WHITE, 0.7) })
      c.restore()
    }
    if (u >= 1) face(pick, 0)
    else {
      face(cur, -frac * H)
      face(cur + 1, (1 - frac) * H)
    }
    c.restore()
    const done = s.still || u >= 1
    c.save()
    if (done && !s.still) K.glow(s, rgba(CYAN, 0.9 * (1 - seg(t, 1.4, 2.0))), 12)
    tile()
    stroke(c, done ? CYAN : rgba(CYAN, 0.5), 2.4)
    c.restore()
    c.restore()
  }
})

add({
  id: 'pk-science-cradle',
  name: '牛顿摆',
  box: [230, 245],
  at: [0.5, 0.28],
  kw: '牛顿摆 动量守恒 碰撞 物理 钟摆 能量 惯性 力学',
  note: '五颗金属球挂成一排，最左边那颗被拉起放下，「咔」地撞上去，力传到另一头把最右边那颗弹起来，来回一直敲',
  params: [pText('text', '标签', '动量守恒')],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const e = ease.out3(s.in(0.35))
    const top = -64
    const L = 92
    const r = 15
    const xs = [-60, -30, 0, 30, 60]
    // 一个周期：左球从最高点落下（ph 0.25→0.5 撞上），右球弹出再落回（ph 0.5→1.0 撞上），循环
    const P = 1.2
    const amp = 0.6
    const tt = Math.max(0, t - 0.4)
    const ph = (tt / P + 0.25) % 1
    const angLeft = s.still ? -0.5 : t < 0.4 ? -amp * ease.out2(c01(t / 0.4)) : ph < 0.5 ? -amp * Math.sin((ph / 0.5) * PI) : 0
    const angRight = s.still || t < 0.4 ? 0 : ph >= 0.5 ? amp * Math.sin(((ph - 0.5) / 0.5) * PI) : 0
    c.save()
    c.globalAlpha *= e
    const frameP = (): void => {
      c.beginPath()
      c.moveTo(-96, 74)
      c.lineTo(-96, top - 8)
      c.lineTo(96, top - 8)
      c.lineTo(96, 74)
    }
    frameP()
    stroke(c, '#5A6A7A', 6)
    frameP()
    stroke(c, K.chrome(c, top - 8, 74, -96, 96), 3)
    rr(c, -110, 72, 220, 12, 4)
    drop(s, 0.35, 8, 3)
    fill(c, lg(c, 0, 72, 0, 84, '#3A4A5A', '#1E2A36'))
    noShadow(c)
    xs.forEach((x, i) => {
      const a = i === 0 ? angLeft : i === 4 ? angRight : 0
      const bx = x + Math.sin(a) * L
      const by = top + Math.cos(a) * L
      c.beginPath()
      c.moveTo(x - 6, top - 8)
      c.lineTo(bx, by - r)
      c.moveTo(x + 6, top - 8)
      c.lineTo(bx, by - r)
      stroke(c, rgba(WHITE, 0.7), 1)
      K.circ(c, bx, by, r)
      fill(c, K.rg(c, bx - r * 0.35, by - r * 0.35, 1, r * 1.1, '#FFFFFF', '#B9C4D2', '#4A5664'))
    })
    if (!s.still && t > 0.4) {
      const hitL = ph > 0.48 && ph < 0.54
      const hitR = ph > 0.98 || ph < 0.04
      if (hitL || hitR) {
        const hx = hitL ? -45 : 45
        c.save()
        c.strokeStyle = '#FFFFFF'
        c.lineWidth = 2
        c.lineCap = 'round'
        c.beginPath()
        for (const a of [-0.8, 0, 0.8]) {
          c.moveTo(hx + Math.sin(a) * 6, top + L - 20 + Math.cos(a) * -6)
          c.lineTo(hx + Math.sin(a) * 14, top + L - 20 + Math.cos(a) * -14)
        }
        c.stroke()
        c.restore()
      }
    }
    c.restore()
    const te = s.still ? 1 : ease.out3(seg(t, 0.6, 0.9))
    if (te > 0) {
      c.save()
      c.globalAlpha *= te
      titlePill(s, s.str('text', '动量守恒'), 0, 104, CYAN, 120)
      c.restore()
    }
  }
})

add({
  id: 'pk-science-astronaut',
  name: '太空漂浮',
  box: [210, 210],
  at: [0.78, 0.28],
  kw: '宇航员 太空 失重 漂浮 航天员 宇宙 太空行走 探索',
  note: '宇航员在失重状态下慢慢翻转、上下漂，脐带软管弯弯地飘在身后，面罩里映着一抹星光，周围星点缓缓后退',
  params: [pText('text', '标签', '太空漂浮'), pColor('accent', '面罩反光色', AMBER)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', AMBER)
    const e = ease.out3(s.in(0.5))
    const tt = s.still ? 0.6 : t
    const rot = Math.sin(tt * 0.6) * 0.5 + tt * 0.12
    const fy = Math.sin(tt * 0.9) * 6
    c.save()
    c.globalAlpha *= e
    for (let i = 0; i < 14; i += 1) {
      const x = ((((K.rnd(i, 3) * 240 - tt * (6 + K.rnd(i, 4) * 8)) % 240) + 240) % 240) - 120
      const y = (K.rnd(i, 5) - 0.5) * 200
      K.circ(c, x, y, 0.8 + K.rnd(i, 6) * 1.4)
      fill(c, rgba(WHITE, 0.6))
    }
    c.beginPath()
    c.moveTo(-110, -80)
    c.bezierCurveTo(-60, -40 + Math.sin(tt) * 10, -60, 40, -18 + Math.cos(rot) * 10, fy + 10)
    stroke(c, rgba(WHITE, 0.85), 3)
    c.save()
    c.translate(0, fy)
    c.rotate(rot)
    const suit = '#F2F5F9'
    const part = (fn: () => void): void => {
      fn()
      fill(c, lg(c, -40, -40, 40, 40, '#FFFFFF', suit, '#C9D2DE'))
      fn()
      stroke(c, rgba('#5A6A7A', 0.6), 1.4)
    }
    rr(c, -30, -16, 22, 40, 6)
    fill(c, '#C9D2DE')
    part(() => rr(c, -26, -20, 52, 56, 18))
    part(() => rr(c, -42, -12, 16, 40, 8))
    part(() => rr(c, 26, -16, 16, 40, 8))
    part(() => rr(c, -22, 30, 18, 34, 8))
    part(() => rr(c, 4, 30, 18, 34, 8))
    rr(c, -14, 2, 28, 16, 4)
    fill(c, '#5A6A7A')
    K.circ(c, -6, 10, 3)
    fill(c, '#FF5A5A')
    K.circ(c, 6, 10, 3)
    fill(c, '#4FD06A')
    part(() => K.circ(c, 0, -40, 26))
    K.ell(c, 0, -40, 18, 15)
    fill(c, lg(c, -18, -55, 18, -25, '#1E2A44', '#0A1020'))
    c.save()
    K.ell(c, 0, -40, 18, 15)
    c.clip()
    c.beginPath()
    c.ellipse(-6, -48, 10, 4, -0.5, 0, TAU)
    fill(c, rgba(col, 0.75))
    K.circ(c, 8, -34, 1.6)
    fill(c, WHITE)
    c.restore()
    c.restore()
    c.restore()
    const te = s.still ? 1 : ease.out3(seg(t, 0.6, 0.9))
    if (te > 0) {
      c.save()
      c.globalAlpha *= te
      titlePill(s, s.str('text', '太空漂浮'), 0, 92, CYAN, 120)
      c.restore()
    }
  }
})

// ── 静态 ─────────────────────────────────────────────────────────────

add({
  id: 'pk-science-title',
  name: '科普时间',
  still: true,
  box: [250, 120],
  at: [0.5, 0.14],
  kw: '科普时间 科普 片头 标题 蓝图 知识 课堂 讲解',
  note: '蓝图风格标题卡：网格底、四角标尺刻度，发光大字「科普时间」，左边一个小原子图标',
  params: [pText('text', '标题', '科普时间'), pText('text2', '英文', 'SCIENCE TIME')],
  draw: (s) => {
    const c = s.c
    blueprint(s, -118, -48, 236, 96, 12)
    for (const [x, y, sx, sy] of [
      [-110, -40, 1, 1],
      [110, -40, -1, 1],
      [-110, 40, 1, -1],
      [110, 40, -1, -1]
    ]) {
      c.beginPath()
      c.moveTo(x, y + sy * 14)
      c.lineTo(x, y)
      c.lineTo(x + sx * 14, y)
      stroke(c, CYAN, 2)
    }
    c.save()
    c.translate(-78, -2)
    for (const r of [0, PI / 3, -PI / 3]) {
      K.ell(c, 0, 0, 22, 8, r)
      stroke(c, rgba(CYAN, 0.9), 1.4)
    }
    K.circ(c, 0, 0, 5)
    fill(c, '#FF6B7A')
    c.restore()
    text(s, s.str('text', '科普时间'), 18, -8, { size: 30, font: F.hei, weight: 900, fill: WHITE, sp: 4, sh: [rgba(CYAN, 0.9), 12], maxW: 150 })
    text(s, s.str('text2', 'SCIENCE TIME'), 18, 20, { size: 10, font: F.mono, weight: 700, fill: rgba(CYAN, 0.9), sp: 3, maxW: 150 })
  }
})

add({
  id: 'pk-science-funfact',
  name: '你知道吗',
  still: true,
  box: [200, 120],
  at: [0.3, 0.16],
  kw: '你知道吗 fun fact 冷知识 小知识 有趣 科学 百科',
  note: '紫色对话框角标：大问号圆标 +「你知道吗？」+ 英文 FUN FACT，适合引出一个小知识点',
  params: [pText('text', '文字', '你知道吗？'), pText('text2', '英文', 'FUN FACT')],
  draw: (s) => {
    const c = s.c
    const b = (): void => K.bubble(c, -90, -36, 180, 64, 22, -60, 42, 14)
    cut(s, b, { w: 4 })
    b()
    fill(c, lg(c, -90, -36, 90, 28, shade(PURPLE, 0.2), PURPLE, shade(PURPLE, -0.2)))
    K.gloss(s, b, -36, -6, 0.3)
    K.circ(c, -54, -4, 20)
    fill(c, AMBER)
    text(s, '?', -54, -3, { size: 28, font: F.black, weight: 900, fill: NAVY })
    text(s, s.str('text', '你知道吗？'), 16, -12, { size: 20, font: F.hei, weight: 900, fill: '#FFFFFF', maxW: 110 })
    text(s, s.str('text2', 'FUN FACT'), 16, 12, { size: 10, font: F.mono, weight: 700, fill: rgba(WHITE, 0.85), sp: 3, maxW: 110 })
  }
})

add({
  id: 'pk-science-fossil',
  name: '菊石化石',
  still: true,
  box: [170, 230],
  at: [0.8, 0.28],
  kw: '化石 菊石 古生物 恐龙时代 远古 地质 考古 亿年前',
  note: '岩石里嵌着一枚螺旋菊石化石（一圈圈隔室纹路），下方标签「4 亿年前」',
  params: [pText('text', '标签', '4 亿年前'), pText('text2', '名称', '菊石化石')],
  draw: (s) => {
    const c = s.c
    const ry = -22
    const rock = (): void => K.blob(c, 0, ry, 72, 8, 10, 0.12)
    cut(s, rock, { w: 3.5, edge: '#D9CFC0' })
    rock()
    fill(c, K.rg(c, -20, ry - 20, 6, 80, '#B8AA94', '#8A7A64', '#5A4E40'))
    c.save()
    c.translate(0, ry)
    const pts: Pt[] = []
    for (let i = 0; i <= 120; i += 1) {
      const a = (i / 120) * TAU * 3.2
      const r = 4 + Math.pow(i / 120, 1.2) * 50
      pts.push([Math.cos(a) * r, Math.sin(a) * r])
    }
    K.circ(c, 0, 0, 54)
    fill(c, K.rg(c, -12, -12, 4, 56, '#E8D8B8', '#C9B08A', '#8A6E4A'))
    c.beginPath()
    c.moveTo(pts[0][0], pts[0][1])
    for (const p of pts) c.lineTo(p[0], p[1])
    stroke(c, '#5A4630', 2.6)
    for (let i = 8; i < 120; i += 5) {
      const a = (i / 120) * TAU * 3.2
      const r0 = 4 + Math.pow(i / 120, 1.2) * 50
      const r1 = 4 + Math.pow(Math.max(0, i - 37) / 120, 1.2) * 50
      c.beginPath()
      c.moveTo(Math.cos(a) * r0, Math.sin(a) * r0)
      c.quadraticCurveTo(Math.cos(a + 0.15) * (r0 + r1) / 2, Math.sin(a + 0.15) * (r0 + r1) / 2, Math.cos(a) * r1, Math.sin(a) * r1)
      stroke(c, 'rgba(90,70,48,0.55)', 1.2)
    }
    c.restore()
    const pill = (): void => rrc(c, 0, 72, 112, 30, 15)
    drop(s, 0.35, 8, 3)
    pill()
    fill(c, NAVY)
    noShadow(c)
    pill()
    stroke(c, rgba(AMBER, 0.7), 1.4)
    text(s, s.str('text', '4 亿年前'), 0, 72.5, { size: 15, font: F.hei, weight: 900, fill: AMBER, maxW: 100 })
    text(s, s.str('text2', '菊石化石'), 0, 100, { size: 15, font: F.hei, weight: 900, fill: WHITE, st: [[NAVY, 5]], sp: 3 })
  }
})

add({
  id: 'pk-science-hazard',
  name: '实验区',
  still: true,
  box: [160, 190],
  at: [0.82, 0.28],
  kw: '警示 危险 实验室 辐射 生物危害 安全 注意 实验区',
  note: '黄底黑框的三角警示牌，中间辐射三叶标志，下面黑底黄字「实验区 · 注意安全」',
  params: [pText('text', '文字', '实验区 · 注意安全')],
  draw: (s) => {
    const c = s.c
    const tri: Pt[] = [
      [0, -86],
      [-72, 34],
      [72, 34]
    ]
    const sign = (): void => K.roundPoly(c, tri, 12)
    cut(s, sign, { w: 4.5 })
    sign()
    fill(c, lg(c, 0, -86, 0, 34, '#FFE04A', '#FFC21A'))
    K.roundPoly(
      c,
      tri.map(([x, y]) => [x * 0.84, (y + 26) * 0.84 - 26] as Pt),
      8
    )
    stroke(c, '#17181C', 5)
    const cy = -6
    for (let i = 0; i < 3; i += 1) {
      const a = -PI / 2 + (i / 3) * TAU
      c.beginPath()
      c.moveTo(Math.cos(a - 0.5) * 8, cy + Math.sin(a - 0.5) * 8)
      c.arc(0, cy, 30, a - 0.5, a + 0.5)
      c.arc(0, cy, 8, a + 0.5, a - 0.5, true)
      c.closePath()
      fill(c, '#17181C')
    }
    K.circ(c, 0, cy, 5)
    fill(c, '#17181C')
    rrc(c, 0, 62, 140, 30, 5)
    fill(c, '#17181C')
    text(s, s.str('text', '实验区 · 注意安全'), 0, 62.5, { size: 13, font: F.hei, weight: 900, fill: '#FFD21F', maxW: 128 })
  }
})

add({
  id: 'pk-science-encyclopedia',
  name: '科学百科',
  still: true,
  box: [150, 190],
  at: [0.2, 0.3],
  kw: '百科 科学 书 知识 百科全书 读物 科普书',
  note: '深蓝封面的百科全书，封面上一个发光地球线框和书名「科学百科」，书脊烫金',
  params: [pText('text', '书名', '科学百科')],
  draw: (s) => {
    const c = s.c
    c.rotate(K.rad(-5))
    drop(s, 0.42, 14, 7)
    rr(c, -52, -78, 112, 160, 6)
    fill(c, '#E9E3D6')
    noShadow(c)
    const cover = (): void => rr(c, -58, -80, 112, 160, 6)
    cover()
    fill(c, lg(c, -58, -80, 54, 80, '#1E4A7A', NAVY))
    rr(c, -58, -80, 14, 160, 4)
    fill(c, lg(c, -58, 0, -44, 0, '#0A1A30', '#16385E'))
    for (const y of [-64, 60]) {
      rr(c, -58, y, 14, 3, 1)
      fill(c, K.gold(c, y, y + 3))
    }
    c.save()
    c.translate(4, -20)
    K.circ(c, 0, 0, 30)
    c.save()
    K.glow(s, rgba(CYAN, 0.8), 8)
    stroke(c, rgba(CYAN, 0.9), 1.6)
    c.restore()
    for (const r of [0.35, 0.7]) {
      K.ell(c, 0, 0, 30 * r, 30)
      stroke(c, rgba(CYAN, 0.6), 1)
      K.ell(c, 0, 0, 30, 30 * r)
      stroke(c, rgba(CYAN, 0.6), 1)
    }
    c.beginPath()
    c.moveTo(-30, 0)
    c.lineTo(30, 0)
    stroke(c, rgba(CYAN, 0.6), 1)
    c.restore()
    text(s, s.str('text', '科学百科'), 4, 36, { size: 18, font: F.hei, weight: 900, fill: WHITE, sp: 3, maxW: 90 })
    text(s, 'ENCYCLOPEDIA', 4, 56, { size: 7, font: F.mono, weight: 700, fill: rgba(CYAN, 0.9), sp: 1.5 })
  }
})

add({
  id: 'pk-science-saturn',
  name: '土星',
  still: true,
  box: [220, 150],
  at: [0.8, 0.16],
  kw: '土星 星球 行星 光环 宇宙 天文 太空 星系',
  note: '带着倾斜光环的土星（光环前半圈压在星球前面、后半圈被挡住），旁边两颗小星星',
  params: [pText('text', '标签', '土星'), pColor('accent', '星球色', '#E8C88A')],
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', '#E8C88A')
    const tilt = -0.32
    c.save()
    c.rotate(tilt)
    c.beginPath()
    c.ellipse(0, 0, 100, 26, 0, PI, TAU)
    stroke(c, rgba('#F3E2B8', 0.85), 9)
    c.beginPath()
    c.ellipse(0, 0, 84, 20, 0, PI, TAU)
    stroke(c, rgba('#C9A87A', 0.75), 5)
    c.restore()
    const ball = (): void => K.circ(c, 0, 0, 50)
    cut(s, ball, { w: 3.5 })
    ball()
    fill(c, K.rg(c, -16, -18, 4, 54, shade(col, 0.4), col, shade(col, -0.35)))
    c.save()
    ball()
    c.clip()
    c.rotate(tilt)
    for (const [y, h, a] of [
      [-26, 8, 0.25],
      [-8, 6, 0.18],
      [12, 10, 0.22],
      [30, 6, 0.15]
    ]) {
      c.fillStyle = rgba(shade(col, -0.35), a)
      c.fillRect(-60, y, 120, h)
    }
    c.restore()
    c.save()
    c.rotate(tilt)
    c.beginPath()
    c.ellipse(0, 0, 100, 26, 0, 0, PI)
    stroke(c, rgba('#F3E2B8', 0.95), 9)
    c.beginPath()
    c.ellipse(0, 0, 84, 20, 0, 0, PI)
    stroke(c, rgba('#C9A87A', 0.85), 5)
    c.restore()
    K.spark(c, 92, -50, 7, 0.2)
    fill(c, WHITE)
    K.spark(c, -96, 46, 5, 0.2)
    fill(c, AMBER)
    text(s, s.str('text', '土星'), 0, 66, { size: 14, font: F.hei, weight: 800, fill: WHITE, st: [[NAVY, 4]], sp: 6 })
  }
})

add({
  id: 'pk-science-newton2',
  name: '牛顿第二定律',
  still: true,
  box: [230, 110],
  at: [0.5, 0.2],
  kw: '公式 F=ma 牛顿 定律 力学 物理 加速度 公式卡',
  note: '蓝图公式卡：衬线斜体大公式「F = ma」，下面中文名称和三个量的含义',
  params: [pText('text', '公式', 'F = ma'), pText('text2', '名称', '牛顿第二定律'), pText('text3', '注释', 'F 力 · m 质量 · a 加速度')],
  draw: (s) => {
    const c = s.c
    blueprint(s, -108, -46, 216, 92, 14)
    text(s, s.str('text', 'F = ma'), 0, -12, { size: 36, font: F.serif, weight: 700, italic: true, fill: WHITE, sh: [rgba(CYAN, 0.9), 12], maxW: 190 })
    // 公式和名称之间一道细分隔线，两端是小圆点（蓝图标注的样式）
    c.beginPath()
    c.moveTo(-60, 5)
    c.lineTo(60, 5)
    stroke(c, rgba(CYAN, 0.45), 1)
    for (const x of [-60, 60]) {
      K.circ(c, x, 5, 2)
      fill(c, CYAN)
    }
    text(s, s.str('text2', '牛顿第二定律'), 0, 17, { size: 13, font: F.hei, weight: 800, fill: AMBER, sp: 3, maxW: 190 })
    text(s, s.str('text3', 'F 力 · m 质量 · a 加速度'), 0, 33, { size: 9, font: F.hei, weight: 700, fill: rgba(WHITE, 0.7), maxW: 190 })
  }
})

add({
  id: 'pk-science-verified',
  name: '科学验证',
  still: true,
  box: [160, 160],
  at: [0.8, 0.3],
  kw: '验证 证实 实验证明 科学 靠谱 可信 已验证 研究',
  note: '青色描边的圆形印章：中间烧瓶图标和对勾，外圈「SCIENTIFICALLY VERIFIED」，下方「科学验证」',
  params: [pText('text', '中文', '科学验证'), pText('text2', '外圈', 'SCIENTIFICALLY VERIFIED')],
  draw: (s) => {
    const c = s.c
    c.rotate(K.rad(-8))
    const disc = (): void => K.circ(c, 0, 0, 72)
    cut(s, disc, { w: 3.5 })
    disc()
    fill(c, NAVY)
    K.circ(c, 0, 0, 64)
    stroke(c, CYAN, 2.6)
    K.circ(c, 0, 0, 44)
    stroke(c, rgba(CYAN, 0.6), 1.2)
    K.arcText(s, s.str('text2', 'SCIENTIFICALLY VERIFIED'), 0, 0, 54, -PI / 2, { size: 8, font: F.mono, weight: 700, fill: CYAN }, 1.25)
    // 烧瓶（内圈上半），瓶里一层绿液；对勾压在瓶身右下角，字在内圈下半
    c.save()
    c.translate(-4, -12)
    const flask = (): void => {
      c.beginPath()
      c.moveTo(-6, -20)
      c.lineTo(-6, -9)
      c.lineTo(-16, 8)
      c.quadraticCurveTo(-18, 13, -13, 13)
      c.lineTo(13, 13)
      c.quadraticCurveTo(18, 13, 16, 8)
      c.lineTo(6, -9)
      c.lineTo(6, -20)
    }
    c.save()
    flask()
    c.closePath()
    c.clip()
    c.fillStyle = rgba(MINT, 0.6)
    c.fillRect(-20, 2, 40, 14)
    c.restore()
    flask()
    stroke(c, WHITE, 2.4)
    c.beginPath()
    c.moveTo(-9, -20)
    c.lineTo(9, -20)
    stroke(c, WHITE, 2.4)
    c.restore()
    K.circ(c, 18, 2, 10)
    fill(c, MINT)
    const ck = K.checkPts(18, 2.5, 12)
    c.beginPath()
    c.moveTo(...ck[0])
    c.lineTo(...ck[1])
    c.lineTo(...ck[2])
    stroke(c, NAVY, 2.6)
    text(s, s.str('text', '科学验证'), 0, 24, { size: 13, font: F.hei, weight: 900, fill: WHITE, sp: 2, maxW: 70 })
  }
})

add({
  id: 'pk-science-explore',
  name: '探索未知',
  still: true,
  box: [200, 120],
  at: [0.3, 0.14],
  kw: '探索 未知 火箭 航天 梦想 科学精神 冒险 宇宙',
  note: '紫色胶囊徽章，左边一枚斜飞的小火箭带尾焰，右边「探索未知」和英文 EXPLORE',
  params: [pText('text', '中文', '探索未知'), pText('text2', '英文', 'EXPLORE THE UNKNOWN')],
  draw: (s) => {
    const c = s.c
    const pill = (): void => rrc(c, 0, 0, 192, 70, 35)
    cut(s, pill, { w: 4.5 })
    pill()
    fill(c, lg(c, -96, -35, 96, 35, shade(PURPLE, 0.15), shade(PURPLE, -0.3), NAVY))
    for (let i = 0; i < 6; i += 1) {
      K.circ(c, -60 + K.rnd(i, 3) * 150, -26 + K.rnd(i, 4) * 52, 1 + K.rnd(i, 5))
      fill(c, rgba(WHITE, 0.7))
    }
    c.save()
    c.translate(-62, 2)
    c.rotate(0.75)
    c.scale(0.42, 0.42)
    rocket(s, 0.8, 0)
    c.restore()
    text(s, s.str('text', '探索未知'), 22, -8, { size: 20, font: F.hei, weight: 900, fill: WHITE, sp: 3, maxW: 110 })
    text(s, s.str('text2', 'EXPLORE THE UNKNOWN'), 22, 14, { size: 7.5, font: F.mono, weight: 700, fill: rgba(CYAN, 0.9), sp: 1, maxW: 112 })
  }
})

add({
  id: 'pk-science-lightyear',
  name: '距离光年',
  still: true,
  box: [240, 110],
  at: [0.5, 0.82],
  kw: '光年 距离 恒星 比邻星 天文 宇宙 数据 信息卡',
  note: '左边小地球、右边发光恒星，中间一条带刻度的虚线，上面写距离「4.24 光年」，下面写目标名「比邻星」',
  params: [pText('num', '距离', '4.24 光年'), pText('text', '目标', '比邻星'), pText('text2', '起点', '地球')],
  draw: (s) => {
    const c = s.c
    blueprint(s, -116, -44, 232, 88, 16)
    K.circ(c, -86, 0, 16)
    fill(c, K.rg(c, -90, -4, 2, 17, '#7FD0FF', '#2E7FD6', '#1A3A70'))
    c.save()
    K.circ(c, -86, 0, 16)
    c.clip()
    K.blob(c, -90, -4, 7, 3, 7, 0.3)
    fill(c, '#4FD06A')
    K.blob(c, -80, 8, 5, 5, 7, 0.3)
    fill(c, '#4FD06A')
    c.restore()
    c.save()
    K.glow(s, 'rgba(255,200,120,0.9)', 14)
    K.circ(c, 86, 0, 13)
    fill(c, K.rg(c, 84, -2, 2, 14, '#FFFFFF', AMBER, '#FF8A2A'))
    c.restore()
    c.save()
    c.setLineDash([4, 4])
    c.beginPath()
    c.moveTo(-64, 0)
    c.lineTo(66, 0)
    stroke(c, rgba(CYAN, 0.8), 1.6)
    c.restore()
    for (let i = 0; i <= 8; i += 1) {
      const x = -64 + i * 16.25
      c.beginPath()
      c.moveTo(x, -3)
      c.lineTo(x, 3)
      stroke(c, rgba(CYAN, 0.8), 1.2)
    }
    text(s, s.str('num', '4.24 光年'), 0, -18, { size: 17, font: F.cond, weight: 700, fill: WHITE, sh: [rgba(CYAN, 0.8), 8], maxW: 120 })
    text(s, s.str('text2', '地球'), -86, 28, { size: 10, font: F.hei, weight: 800, fill: rgba(WHITE, 0.8) })
    text(s, s.str('text', '比邻星'), 86, 28, { size: 10, font: F.hei, weight: 800, fill: AMBER })
  }
})
