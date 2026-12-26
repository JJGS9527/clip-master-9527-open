/**
 * 科技：数码测评 / 开箱 / AI 工具教程里常用的小物件、状态标签和参数贴纸。
 * 不含任何真实品牌标识；坐标与时间约定见 kit.ts。
 */

import type { StickerAssetDef } from '../stickers'
import * as K from './kit'
import type { PackSpec, Pt, S } from './kit'

export const TECH_STICKERS: StickerAssetDef[] = []
const add = (spec: Omit<PackSpec, 'cat'>): void => {
  TECH_STICKERS.push(K.pack({ ...spec, cat: 'tech' }))
}

const INK = '#10131B'
const NAVY = '#111C32'
const PANEL = '#171C28'
const CYAN = '#28D8FF'
const BLUE = '#4F7BFF'
const PURPLE = '#9B6CFF'
const MINT = '#49F2A8'
const AMBER = '#FFC94A'
const RED = '#FF4D5F'
const WHITE = '#F5FAFF'

function glassPanel(s: S, x: number, y: number, w: number, h: number, r = 16, col = PANEL): void {
  const c = s.c
  const p = (): void => K.rrc(c, x, y, w, h, r)
  K.drop(s, 0.38, 12, 5)
  p()
  K.fill(c, K.lg(c, 0, y - h / 2, 0, y + h / 2, K.shade(col, 0.18), col, K.shade(col, -0.25)))
  K.noShadow(c)
  p()
  K.stroke(c, 'rgba(255,255,255,0.16)', 1.4)
  K.gloss(s, p, y - h / 2, y - h * 0.08, 0.22)
}

function neon(s: S, path: () => void, col: string, w = 2.4): void {
  const c = s.c
  c.save()
  K.glow(s, K.rgba(col, 0.85), 8)
  path()
  K.stroke(c, K.rgba(col, 0.45), w * 2.4)
  c.restore()
  path()
  K.stroke(c, K.shade(col, 0.35), w)
}

function labelPill(s: S, str: string, x: number, y: number, w: number, col: string, fs = 17): void {
  const c = s.c
  const p = (): void => K.rrc(c, x, y, w, 32, 16)
  K.drop(s, 0.34, 8, 3)
  p()
  K.fill(c, K.lg(c, 0, y - 16, 0, y + 16, K.shade(col, 0.18), col, K.shade(col, -0.22)))
  K.noShadow(c)
  K.text(s, str, x, y + 0.5, { size: fs, font: K.F.hei, weight: 900, fill: '#FFFFFF', st: [[K.shade(col, -0.45), 3]], maxW: w - 16 })
}

function chip(s: S, x: number, y: number, size: number, col: string, rot = 0): void {
  const c = s.c
  c.save()
  c.translate(x, y)
  c.rotate(rot)
  const p = (): void => K.rrc(c, 0, 0, size, size, 10)
  for (let i = -3; i <= 3; i += 1) {
    if (i === 0) continue
    K.rr(c, -size / 2 - 10, i * size / 8 - 2.5, 10, 5, 1.5)
    K.fill(c, K.chrome(c, -2, 3))
    K.rr(c, size / 2, i * size / 8 - 2.5, 10, 5, 1.5)
    K.fill(c, K.chrome(c, -2, 3))
    K.rr(c, i * size / 8 - 2.5, -size / 2 - 10, 5, 10, 1.5)
    K.fill(c, K.chrome(c, -2, 3))
    K.rr(c, i * size / 8 - 2.5, size / 2, 5, 10, 1.5)
    K.fill(c, K.chrome(c, -2, 3))
  }
  K.drop(s, 0.36, 9, 4)
  p()
  K.fill(c, K.lg(c, 0, -size / 2, 0, size / 2, K.shade(col, 0.12), '#121827', K.shade(col, -0.45)))
  K.noShadow(c)
  p()
  K.stroke(c, K.rgba(col, 0.8), 1.8)
  K.rrc(c, 0, 0, size * 0.48, size * 0.48, 5)
  K.fill(c, K.rgba(col, 0.2))
  K.rrc(c, 0, 0, size * 0.48, size * 0.48, 5)
  K.stroke(c, K.rgba(col, 0.9), 1.4)
  c.restore()
}

function bolt(c: CanvasRenderingContext2D, x: number, y: number, s: number): void {
  K.poly(c, [x + 4 * s, y - 33 * s, x - 17 * s, y + 1 * s, x - 1 * s, y + 1 * s, x - 7 * s, y + 33 * s, x + 19 * s, y - 6 * s, x + 2 * s, y - 6 * s])
}

function qrPattern(s: S, x: number, y: number, cell: number, modules: number): void {
  const c = s.c
  for (let j = 0; j < modules; j += 1) {
    for (let i = 0; i < modules; i += 1) {
      const finder =
        (i < 7 && j < 7) ||
        (i >= modules - 7 && j < 7) ||
        (i < 7 && j >= modules - 7)
      const ring = finder && (i === 0 || j === 0 || i === 6 || j === 6 || i === 1 || j === 1 || i === 5 || j === 5)
      const core = finder && i >= 2 && i <= 4 && j >= 2 && j <= 4
      const on = ring || core || (!finder && (K.rnd(i + j * modules, 9) > 0.58 || ((i * 3 + j * 5) % 11 === 0)))
      if (!on) continue
      K.rr(c, x + i * cell, y + j * cell, cell * 0.86, cell * 0.86, cell * 0.16)
      K.fill(c, INK)
    }
  }
}

// ── 动态 ─────────────────────────────────────────────────────────────

add({
  id: 'pk-tech-laptop-open',
  name: '电脑开盖',
  box: [220, 160],
  at: [0.5, 0.36],
  kw: '笔记本 电脑 开盖 办公 数码 laptop',
  note: '笔记本从闭合到开盖，屏幕亮出代码窗口，键盘高光一排排扫过',
  params: [K.pColor('accent', '屏幕色', BLUE)],
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', BLUE)
    const e = K.ease.out3(s.in(0.35))
    const open = s.still ? 1 : K.ease.back(K.seg(s.t, 0.2, 0.85), 1.5)
    c.save()
    c.globalAlpha *= e
    c.translate(0, (1 - e) * 16)
    const hingeY = 42
    c.save()
    c.translate(0, hingeY)
    c.scale(1, Math.max(0.08, open))
    c.translate(0, -hingeY)
    const scr = (): void => K.rrc(c, 0, -16, 142, 92, 10)
    K.cut(s, scr, { w: 3.5 })
    scr()
    K.fill(c, K.rg(c, -20, -36, 4, 92, K.rgba(col, 0.85), '#111827', '#05070D'))
    scr()
    K.stroke(c, K.rgba(col, 0.8), 1.2)
    c.save()
    c.globalAlpha *= open
    K.text(s, '</>', -38, -24, { size: 18, font: K.F.mono, weight: 800, fill: K.shade(col, 0.35) })
    for (let i = 0; i < 4; i += 1) {
      K.rr(c, -16, -38 + i * 14, 52 - i * 6, 3.2, 1.6)
      K.fill(c, i % 2 ? K.rgba(MINT, 0.65) : K.rgba(WHITE, 0.45))
    }
    c.restore()
    c.restore()
    const base = (): void => {
      c.beginPath()
      c.moveTo(-86, 40)
      c.lineTo(86, 40)
      c.lineTo(108, 78)
      c.lineTo(-108, 78)
      c.closePath()
    }
    K.drop(s, 0.34, 10, 5)
    base()
    K.fill(c, K.lg(c, 0, 40, 0, 78, '#D9DEE7', '#7E8795', '#3B414D'))
    K.noShadow(c)
    for (let r = 0; r < 3; r += 1) {
      for (let i = 0; i < 8; i += 1) {
        K.rr(c, -70 + i * 18, 50 + r * 8, 13, 4.5, 1.5)
        K.fill(c, K.rgba('#111827', 0.45 + 0.22 * Math.max(0, Math.sin(s.t * 5 - i * 0.4 - r))))
      }
    }
    K.rrc(c, 0, 70, 42, 8, 4)
    K.fill(c, 'rgba(255,255,255,0.28)')
    c.restore()
  }
})

add({
  id: 'pk-tech-chip-glow',
  name: '发光芯片',
  box: [190, 190],
  at: [0.8, 0.28],
  kw: '芯片 CPU AI 算力 发光 半导体',
  note: '芯片弹出，四周线路依次点亮，中间核心像呼吸灯一样发光',
  params: [K.pText('text', '字样', 'AI'), K.pColor('accent', '发光色', CYAN)],
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', CYAN)
    const e = K.ease.back(s.in(0.42), 1.7)
    c.save()
    K.scaleAt(c, 0, 0, Math.max(0.001, e))
    const pulse = s.still ? 0.8 : 0.55 + 0.45 * Math.sin(s.t * 3.2)
    for (let i = 0; i < 10; i += 1) {
      const a = (i / 10) * K.TAU
      const u = s.still ? 1 : K.seg(s.t, 0.35 + i * 0.035, 0.72 + i * 0.035)
      c.beginPath()
      c.moveTo(Math.cos(a) * 36, Math.sin(a) * 36)
      c.lineTo(Math.cos(a) * K.lerp(38, 78, u), Math.sin(a) * K.lerp(38, 78, u))
      neon(s, () => c.stroke(), col, 1.6)
      K.circ(c, Math.cos(a) * 82, Math.sin(a) * 82, 2.6)
      K.fill(c, K.rgba(col, 0.25 + 0.75 * u))
    }
    c.save()
    K.glow(s, K.rgba(col, 0.55 + pulse * 0.35), 18)
    chip(s, 0, 0, 74, col, s.still ? 0.08 : s.osc(3.4) * 0.06)
    c.restore()
    K.text(s, s.str('text', 'AI'), 0, 2, { size: 28, font: K.F.black, weight: 900, fill: WHITE, sh: [K.rgba(col, 0.9), 10], maxW: 48 })
    c.restore()
  }
})

add({
  id: 'pk-tech-battery-charge',
  name: '电量充满',
  box: [220, 140],
  at: [0.5, 0.26],
  kw: '电池 充电 电量 满电 续航 数码',
  note: '电池外壳出现，绿色电量从左向右灌满，闪电亮一下后持续脉冲',
  params: [K.pText('text', '读数', '100%'), K.pColor('accent', '电量色', MINT)],
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', MINT)
    const e = K.ease.out3(s.in(0.35))
    const fillU = s.still ? 1 : K.ease.io2(K.seg(s.t, 0.35, 1.2))
    c.save()
    c.globalAlpha *= e
    c.translate(0, (1 - e) * 12)
    const body = (): void => K.rrc(c, -8, 0, 154, 68, 16)
    K.cut(s, body, { w: 4 })
    body()
    K.fill(c, K.lg(c, 0, -34, 0, 34, '#363E4F', '#151923'))
    K.rr(c, 76, -16, 18, 32, 6)
    K.fill(c, '#E6EBF2')
    c.save()
    body()
    c.clip()
    K.rr(c, -74, -26, 132 * fillU, 52, 12)
    K.glow(s, K.rgba(col, 0.75), 14)
    K.fill(c, K.lg(c, -74, -26, -74, 26, K.shade(col, 0.4), col, K.shade(col, -0.2)))
    c.restore()
    body()
    K.stroke(c, 'rgba(255,255,255,0.2)', 1.4)
    c.save()
    c.globalAlpha *= fillU
    bolt(c, -18, 0, 0.78)
    K.fill(c, '#FFFFFF')
    K.text(s, s.str('text', '100%'), 34, 1, { size: 22, font: K.F.cond, weight: 700, fill: '#FFFFFF', st: [[K.shade(col, -0.5), 4]], maxW: 70 })
    c.restore()
    c.restore()
  }
})

add({
  id: 'pk-tech-wifi-bars',
  name: 'Wi-Fi 满格',
  box: [180, 160],
  at: [0.78, 0.2],
  kw: 'WiFi 无线 信号 满格 网络 路由器',
  note: '三道 Wi-Fi 弧线从内到外依次亮起，之后像雷达一样循环脉冲',
  params: [K.pText('text', '标签', '满格'), K.pColor('accent', '信号色', CYAN)],
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', CYAN)
    const e = K.ease.back(s.in(0.35), 1.8)
    c.save()
    K.scaleAt(c, 0, -10, Math.max(0.001, e))
    for (let i = 0; i < 3; i += 1) {
      const u = s.still ? 1 : K.seg(s.t, 0.2 + i * 0.16, 0.46 + i * 0.16)
      const pulse = s.still ? 1 : 0.72 + 0.28 * Math.max(0, Math.sin((s.t * 1.7 - i * 0.18) * K.TAU))
      c.save()
      c.globalAlpha *= u * pulse
      const r = 28 + i * 24
      c.beginPath()
      c.arc(0, 18, r, -K.PI * 0.78, -K.PI * 0.22)
      neon(s, () => c.stroke(), col, 5 - i * 0.4)
      c.restore()
    }
    K.circ(c, 0, 18, 8)
    K.fill(c, WHITE)
    c.restore()
    labelPill(s, s.str('text', '满格'), 0, 66, 94, col, 18)
  }
})

add({
  id: 'pk-tech-bluetooth',
  name: '蓝牙配对',
  box: [170, 180],
  at: [0.78, 0.32],
  kw: '蓝牙 Bluetooth 配对 连接 耳机 设备',
  note: '蓝牙符号由两条折线描出来，两侧设备小点吸附连接并发出同步波',
  params: [K.pText('text', '标签', '已连接'), K.pColor('accent', '蓝牙色', '#36A3FF')],
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', '#36A3FF')
    const e = K.ease.out3(s.in(0.35))
    c.save()
    c.globalAlpha *= e
    c.translate(0, (1 - e) * 10)
    const pts1: Pt[] = [[0, -58], [34, -30], [0, 0], [34, 30], [0, 58]]
    const pts2: Pt[] = [[0, -58], [0, 0], [-28, -28]]
    const pts3: Pt[] = [[0, 0], [-28, 28], [0, 58]]
    const u = s.still ? 1 : K.ease.io2(K.seg(s.t, 0.2, 0.9))
    for (const pts of [pts1, pts2, pts3]) {
      K.trim(c, pts, u)
      c.save()
      K.glow(s, K.rgba(col, 0.9), 12)
      K.stroke(c, col, 6)
      c.restore()
    }
    for (const side of [-1, 1]) {
      const pu = s.still ? 1 : K.ease.out3(K.seg(s.t, 0.7, 1.05))
      const x = K.lerp(side * 92, side * 62, pu) + s.osc(2, side * 0.2) * 2
      K.circ(c, x, -4, 14)
      K.fill(c, K.rg(c, x - 4, -8, 1, 15, '#FFFFFF', col, K.shade(col, -0.45)))
      if (!s.still) K.ring(s, x, -4, 1.05, 14, 36, K.rgba(col, 0.7), 2.5, 0.55)
    }
    c.restore()
    labelPill(s, s.str('text', '已连接'), 0, 78, 108, col, 16)
  }
})

add({
  id: 'pk-tech-usbc-insert',
  name: 'C口插入',
  box: [240, 130],
  at: [0.5, 0.72],
  kw: 'USB-C 插头 接口 插入 充电 传输',
  note: 'USB-C 插头从左滑入接口，插上瞬间亮起一圈能量波和数据小点',
  params: [K.pColor('accent', '能量色', MINT)],
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', MINT)
    const e = K.ease.out3(s.in(0.3))
    const u = s.still ? 1 : K.ease.out3(K.seg(s.t, 0.35, 0.9))
    c.save()
    c.globalAlpha *= e
    glassPanel(s, 46, 0, 88, 62, 16, '#222834')
    K.rrc(c, 22, 0, 42, 16, 8)
    K.fill(c, '#05070D')
    K.rrc(c, 22, 0, 32, 8, 4)
    K.stroke(c, K.rgba(col, 0.7), 1.8)
    const px = K.lerp(-118, -12, u)
    c.save()
    c.translate(px, 0)
    K.drop(s, 0.32, 8, 3)
    K.rrc(c, -24, 0, 54, 22, 11)
    K.fill(c, K.chrome(c, -11, 11))
    K.noShadow(c)
    K.rr(c, -82, -15, 60, 30, 7)
    K.fill(c, K.lg(c, 0, -15, 0, 15, '#3C4350', '#171A21'))
    K.text(s, 'USB-C', -52, 0, { size: 10, font: K.F.mono, weight: 700, fill: WHITE })
    c.restore()
    if (!s.still) {
      K.ring(s, 18, 0, 0.9, 14, 62, K.rgba(col, 0.8), 3, 0.5)
      K.sparks(s, { n: 8, x: 18, y: 0, t0: 0.9, dur: 0.45, r0: 12, r1: 44, size: 2.5, colors: [col, WHITE], seed: 7 })
    }
    c.restore()
  }
})

add({
  id: 'pk-tech-headphone-wave',
  name: '耳机音波',
  box: [220, 165],
  at: [0.5, 0.72],
  kw: '耳机 音波 降噪 音频 声音 蓝牙耳机',
  note: '耳机悬浮，左右声波柱随节奏跳动，外圈隔一会儿扩散一圈音浪',
  params: [K.pText('text', '标签', '降噪 ON'), K.pColor('accent', '声波色', PURPLE)],
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', PURPLE)
    const e = K.ease.back(s.in(0.36), 1.6)
    c.save()
    K.scaleAt(c, 0, 8, Math.max(0.001, e))
    c.translate(0, s.osc(2.5) * 2)
    K.circ(c, -46, 0, 24)
    K.fill(c, K.lg(c, -70, 0, -22, 0, '#FFFFFF', '#BFC7D4'))
    K.circ(c, 46, 0, 24)
    K.fill(c, K.lg(c, 22, 0, 70, 0, '#BFC7D4', '#FFFFFF'))
    c.beginPath()
    c.arc(0, 0, 58, K.PI * 1.05, K.PI * 1.95)
    K.stroke(c, '#D9DFEA', 12)
    c.beginPath()
    c.arc(0, 0, 58, K.PI * 1.08, K.PI * 1.92)
    K.stroke(c, '#343B48', 6)
    for (const side of [-1, 1]) {
      for (let i = 0; i < 6; i += 1) {
        const h = 10 + Math.abs(K.noise(s.t * 3 + i * 0.4, side + 4)) * 34
        const x = side * (76 + i * 7)
        K.rr(c, x - 2, -h / 2, 4, h, 2)
        K.fill(c, K.lg(c, 0, -h / 2, 0, h / 2, K.shade(col, 0.35), col))
      }
    }
    c.restore()
    if (!s.still) K.ring(s, 0, 2, 0.6 + Math.floor(Math.max(0, s.t - 0.6) / 1.1) * 1.1, 46, 94, K.rgba(col, 0.7), 3, 0.7)
    labelPill(s, s.str('text', '降噪 ON'), 0, 64, 116, col, 15)
  }
})

add({
  id: 'pk-tech-watch-heart',
  name: '手表心率',
  box: [180, 190],
  at: [0.78, 0.36],
  kw: '智能手表 心率 运动 健康 BPM 心跳',
  note: '智能手表弹出，屏幕里的心电线持续滚动，每次峰值心形图标跳一下',
  params: [K.pText('num', '心率', '86'), K.pColor('accent', '心率色', RED)],
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', RED)
    const e = K.ease.back(s.in(0.38), 1.6)
    const bpm = K.clamp(Number(s.str('num', '86')) || 86, 40, 180)
    const per = 60 / bpm
    const ph = s.still ? 0.42 : (s.t / per) % 1
    const beat = Math.exp(-Math.pow((ph - 0.2) / 0.06, 2))
    c.save()
    K.scaleAt(c, 0, 0, Math.max(0.001, e))
    K.rrc(c, 0, -78, 42, 54, 11)
    K.fill(c, K.lg(c, 0, -105, 0, -51, '#48515F', '#161A22'))
    K.rrc(c, 0, 78, 42, 54, 11)
    K.fill(c, K.lg(c, 0, 51, 0, 105, '#161A22', '#48515F'))
    const face = (): void => K.rrc(c, 0, 0, 92, 108, 24)
    K.cut(s, face, { w: 4 })
    face()
    K.fill(c, K.lg(c, 0, -54, 0, 54, '#242B38', '#06080D'))
    c.save()
    face()
    c.clip()
    c.beginPath()
    for (let i = 0; i <= 64; i += 1) {
      const x = -38 + i * 1.2
      const u = (i / 24 + (s.still ? 0.1 : s.t * 1.8)) % 1
      const y = -2 + (u > 0.16 && u < 0.25 ? -26 * Math.sin(((u - 0.16) / 0.09) * K.PI) : Math.sin(u * K.TAU) * 5)
      if (i === 0) c.moveTo(x, y)
      else c.lineTo(x, y)
    }
    c.save()
    K.glow(s, K.rgba(col, 0.9), 8)
    K.stroke(c, col, 2.4)
    c.restore()
    c.restore()
    K.text(s, `${s.str('num', '86')} BPM`, 0, 34, { size: 16, font: K.F.cond, weight: 700, fill: WHITE, sh: [K.rgba(col, 0.6), 8] })
    c.save()
    K.scaleAt(c, 0, -30, 1 + beat * 0.16)
    K.heart(c, 0, -30, 15)
    K.fill(c, K.rg(c, -5, -36, 1, 18, '#FFB0BA', col, K.shade(col, -0.4)))
    c.restore()
    c.restore()
  }
})

add({
  id: 'pk-tech-keyboard-tap',
  name: '敲键盘',
  box: [240, 130],
  at: [0.5, 0.72],
  kw: '键盘 按键 打字 快捷键 教程',
  note: '一排键帽依次下沉并亮起，像敲快捷键一样节奏循环',
  params: [K.pText('text', '按键', 'CTRL + K'), K.pColor('accent', '高亮色', CYAN)],
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', CYAN)
    const e = K.ease.out3(s.in(0.28))
    c.save()
    c.globalAlpha *= e
    glassPanel(s, 0, 12, 214, 82, 18, '#222733')
    const keys = ['CTRL', '+', 'K']
    const widths = [56, 30, 42]
    let x = -64
    keys.forEach((k, i) => {
      const ph = s.still ? 0 : (s.t * 1.6 - i * 0.18) % 1
      const press = Math.max(0, Math.sin(ph * K.TAU)) ** 5
      const y = 8 + press * 5
      K.drop(s, 0.25, 5, 2 + press * 2)
      K.rrc(c, x, y, widths[i], 34, 7)
      K.fill(c, K.lg(c, 0, y - 17, 0, y + 17, press ? K.shade(col, 0.25) : '#E7ECF4', press ? col : '#AAB3C0'))
      K.noShadow(c)
      K.text(s, k, x, y + 1, { size: i === 1 ? 18 : 15, font: K.F.cond, weight: 700, fill: press ? '#FFFFFF' : INK })
      x += widths[i] / 2 + widths[Math.min(i + 1, 2)] / 2 + 10
    })
    K.text(s, s.str('text', 'CTRL + K'), 0, -34, { size: 16, font: K.F.mono, weight: 800, fill: WHITE, sh: [K.rgba(col, 0.8), 8], maxW: 180 })
    c.restore()
  }
})

add({
  id: 'pk-tech-robot-blink',
  name: '机器人',
  box: [190, 190],
  at: [0.78, 0.28],
  kw: '机器人 AI 助手 智能 眨眼 教程',
  note: '机器人头像从下方弹出，两只电子眼会眨眼，天线小灯呼吸闪烁',
  params: [K.pText('text', '标签', 'AI 助手'), K.pColor('accent', '眼睛色', CYAN)],
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', CYAN)
    const e = K.ease.back(s.in(0.4), 1.8)
    const blink = s.still ? 1 : Math.abs(((s.t * 0.8) % 2) - 1) < 0.08 ? 0.12 : 1
    c.save()
    K.scaleAt(c, 0, 0, Math.max(0.001, e))
    c.translate(0, s.osc(2.4) * 2)
    c.beginPath()
    c.moveTo(0, -68)
    c.lineTo(0, -48)
    K.stroke(c, '#C7D0DE', 3)
    K.circ(c, 0, -74, 7)
    K.glow(s, K.rgba(col, 0.9), 8)
    K.fill(c, col)
    K.noShadow(c)
    const head = (): void => K.rrc(c, 0, 2, 116, 94, 24)
    K.cut(s, head, { w: 4.2 })
    head()
    K.fill(c, K.lg(c, 0, -45, 0, 49, '#EEF4FA', '#AEB8C8'))
    K.rrc(c, 0, -3, 90, 42, 16)
    K.fill(c, '#151A24')
    for (const x of [-26, 26]) {
      K.rrc(c, x, -3, 18, 18 * blink, 8)
      K.fill(c, col)
    }
    K.rr(c, -26, 28, 52, 5, 2.5)
    K.fill(c, 'rgba(17,24,38,0.45)')
    c.restore()
    labelPill(s, s.str('text', 'AI 助手'), 0, 76, 112, col, 15)
  }
})

add({
  id: 'pk-tech-ai-spark',
  name: 'AI 星芒',
  box: [190, 180],
  at: [0.72, 0.26],
  kw: 'AI 星芒 智能 生成 魔法 工具',
  note: '多颗星芒围绕 AI 字样旋转闪烁，中心字有紫蓝渐变和柔光',
  params: [K.pText('text', '文字', 'AI'), K.pColor('accent', '主色', PURPLE)],
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', PURPLE)
    const e = K.ease.back(s.in(0.35), 2)
    c.save()
    K.scaleAt(c, 0, 0, Math.max(0.001, e))
    for (let i = 0; i < 9; i += 1) {
      const a = (i / 9) * K.TAU + (s.still ? 0.2 : s.t * 0.65)
      const r = 40 + (i % 3) * 18 + Math.sin(s.t * 2 + i) * 4
      K.twinkle(s, Math.cos(a) * r, Math.sin(a) * r, 5 + (i % 4), i % 2 ? CYAN : AMBER, 1.1 + i * 0.08, i * 0.13)
    }
    const blob = (): void => K.blob(c, 0, 0, 56, 11, 9, 0.08, s.still ? 0.2 : s.t * 0.15)
    K.cut(s, blob, { w: 5 })
    blob()
    K.fill(c, K.rg(c, -16, -18, 4, 70, K.shade(col, 0.35), col, BLUE))
    K.text(s, s.str('text', 'AI'), 0, 2, { size: 52, font: K.F.black, weight: 900, fill: WHITE, sh: [K.rgba(CYAN, 0.8), 14] })
    c.restore()
  }
})

add({
  id: 'pk-tech-gear-spin',
  name: '设置齿轮',
  box: [190, 180],
  at: [0.78, 0.28],
  kw: '齿轮 设置 转动 参数 工具 配置',
  note: '两个齿轮互相咬合反向旋转，下方参数胶囊条闪过一段高光',
  params: [K.pText('text', '标签', '设置中'), K.pColor('accent', '主色', CYAN)],
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', CYAN)
    const e = K.ease.back(s.in(0.36), 1.7)
    c.save()
    K.scaleAt(c, 0, -10, Math.max(0.001, e))
    const rot = s.still ? 0.4 : s.t * 1.7
    c.save()
    c.translate(-22, -8)
    K.gear(c, 0, 0, 42, 32, 12, rot, 13)
    K.fill(c, K.lg(c, 0, -42, 0, 42, '#E8EEF6', '#7E8A9A'))
    c.restore()
    c.save()
    c.translate(36, 28)
    K.gear(c, 0, 0, 28, 21, 10, -rot * 1.35, 8)
    K.fill(c, K.lg(c, 0, -28, 0, 28, K.shade(col, 0.35), col, K.shade(col, -0.3)))
    c.restore()
    c.restore()
    labelPill(s, s.str('text', '设置中'), 0, 68, 112, col, 16)
  }
})

add({
  id: 'pk-tech-cloud-upload',
  name: '云端上传',
  box: [220, 170],
  at: [0.5, 0.24],
  kw: '云 上传 云端 同步 备份 文件',
  note: '云朵浮出，上传箭头从底部钻入云中，数据小点沿箭头持续上行',
  params: [K.pText('text', '标签', '上传中'), K.pColor('accent', '云色', CYAN)],
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', CYAN)
    const e = K.ease.out3(s.in(0.35))
    c.save()
    c.globalAlpha *= e
    c.translate(0, s.osc(2.8) * 2)
    const cl = (): void => K.cloud(c, 0, -16, 164, 100)
    K.cut(s, cl, { w: 4.5 })
    cl()
    K.fill(c, K.lg(c, 0, -66, 0, 40, '#FFFFFF', '#DCEBFF'))
    c.save()
    K.glow(s, K.rgba(col, 0.75), 10)
    c.beginPath()
    c.moveTo(0, 58)
    c.lineTo(0, -26)
    K.stroke(c, col, 8)
    K.poly(c, [-24, -16, 0, -42, 24, -16])
    K.fill(c, col)
    c.restore()
    for (let i = 0; i < 5; i += 1) {
      const u = s.still ? i / 5 : (s.t * 0.8 + i / 5) % 1
      K.circ(c, 0, K.lerp(58, -26, u), 2.4)
      K.fill(c, WHITE)
    }
    c.restore()
    labelPill(s, s.str('text', '上传中'), 0, 70, 112, col, 15)
  }
})

add({
  id: 'pk-tech-download-arrow',
  name: '下载完成',
  box: [190, 180],
  at: [0.78, 0.26],
  kw: '下载 箭头 文件 完成 保存',
  note: '下载箭头向下落入托盘，命中后箭头收进托盘，换成圆形完成勾弹出',
  params: [K.pText('text', '标签', '下载完成'), K.pColor('accent', '颜色', MINT)],
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', MINT)
    const e = K.ease.out3(s.in(0.3))
    const u = s.still ? 1 : K.ease.in2(K.seg(s.t, 0.25, 0.9))
    c.save()
    c.globalAlpha *= e
    glassPanel(s, 0, 8, 132, 126, 20, '#1D2431')
    const done = s.still ? 1 : K.seg(s.t, 0.98, 1.3)
    if (done < 1) {
      const y = K.lerp(-52, 8, u) + done * 20
      c.save()
      c.globalAlpha *= 1 - K.seg(done, 0, 0.6)
      K.glow(s, K.rgba(col, 0.8), 10)
      c.beginPath()
      c.moveTo(0, y - 42)
      c.lineTo(0, y + 6)
      K.stroke(c, col, 9)
      K.poly(c, [-24, y - 4, 0, y + 24, 24, y - 4])
      K.fill(c, col)
      c.restore()
    }
    K.rr(c, -48, 44, 96, 14, 7)
    K.fill(c, K.lg(c, 0, 44, 0, 58, '#D7E0EC', '#7E8898'))
    if (!s.still) K.ring(s, 0, 44, 0.9, 18, 56, K.rgba(col, 0.75), 3, 0.5)
    if (done > 0.2) {
      const k = K.ease.back(K.seg(done, 0.2, 1), 2.2)
      c.save()
      K.scaleAt(c, 0, 0, Math.max(0.001, k))
      c.save()
      K.glow(s, K.rgba(col, 0.75), 12)
      K.circ(c, 0, 0, 32)
      K.fill(c, K.lg(c, 0, -32, 0, 32, K.shade(col, 0.2), K.shade(col, -0.2)))
      c.restore()
      const ck = K.checkPts(0, 0, 34)
      c.beginPath()
      c.moveTo(...ck[0])
      c.lineTo(...ck[1])
      c.lineTo(...ck[2])
      K.stroke(c, WHITE, 7.5)
      c.restore()
    }
    c.restore()
    labelPill(s, s.str('text', '下载完成'), 0, 82, 130, col, 14)
  }
})

add({
  id: 'pk-tech-loading',
  name: '加载中',
  box: [160, 160],
  at: [0.78, 0.32],
  kw: '加载 loading 转圈 等待 缓冲 进度',
  note: '十二段加载环顺时针追光，中心数字从 0 到 100 滚动后变成完成状态',
  params: [K.pText('text', '完成文案', 'OK'), K.pColor('accent', '颜色', CYAN)],
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', CYAN)
    const e = K.ease.back(s.in(0.32), 1.7)
    const u = s.still ? 1 : K.seg(s.t, 0.25, 1.6)
    c.save()
    K.scaleAt(c, 0, 0, Math.max(0.001, e))
    for (let i = 0; i < 12; i += 1) {
      const a = (i / 12) * K.TAU + (s.still ? 0 : s.t * 2.4)
      const hot = s.still ? (i < 10 ? 0 : 0.85) : (i / 12 + s.t * 1.8) % 1
      c.save()
      c.rotate(a)
      c.globalAlpha *= 0.22 + 0.78 * (1 - hot)
      K.rr(c, 42, -4, 24, 8, 4)
      K.fill(c, col)
      c.restore()
    }
    const str = u >= 1 ? s.str('text', 'OK') : `${Math.round(u * 100)}%`
    K.text(s, str, 0, 2, { size: 26, font: K.F.cond, weight: 700, fill: WHITE, sh: [K.rgba(col, 0.9), 10], maxW: 70 })
    c.restore()
  }
})

add({
  id: 'pk-tech-code-brackets',
  name: '代码括号',
  box: [220, 140],
  at: [0.5, 0.22],
  kw: '代码 编程 括号 教程 开发 </>',
  note: '左右尖括号滑入，中间斜杠一笔画出，下面代码行逐条出现',
  params: [K.pText('text', '文字', '</>'), K.pColor('accent', '代码色', MINT)],
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', MINT)
    const e = K.ease.out3(s.in(0.3))
    c.save()
    c.globalAlpha *= e
    glassPanel(s, 0, 10, 196, 104, 16, '#101722')
    const u = s.still ? 1 : K.ease.out3(K.seg(s.t, 0.25, 0.8))
    c.save()
    c.globalAlpha *= u
    K.text(s, s.str('text', '</>'), 0, -10, { size: 44, font: K.F.mono, weight: 900, fill: col, sh: [K.rgba(col, 0.8), 12] })
    c.restore()
    for (let i = 0; i < 4; i += 1) {
      const lu = s.still ? 1 : K.seg(s.t, 0.55 + i * 0.08, 0.78 + i * 0.08)
      K.rr(c, -68, 24 + i * 10, (64 + i * 12) * lu, 3, 1.5)
      K.fill(c, i % 2 ? K.rgba(BLUE, 0.65) : K.rgba(WHITE, 0.42))
    }
    c.restore()
  }
})

add({
  id: 'pk-tech-terminal-cursor',
  name: '终端光标',
  box: [240, 135],
  at: [0.5, 0.24],
  kw: '终端 命令行 光标 代码 shell 教程',
  note: '终端窗口弹出，命令字符逐个打出，末尾方块光标持续闪烁',
  params: [K.pText('text', '命令', 'npm run demo'), K.pColor('accent', '光标色', MINT)],
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', MINT)
    const e = K.ease.out3(s.in(0.28))
    const str = `$ ${s.str('text', 'npm run demo')}`
    const n = s.still ? str.length : Math.floor(K.seg(s.t, 0.35, 1.35) * str.length)
    c.save()
    c.globalAlpha *= e
    glassPanel(s, 0, 0, 220, 96, 14, '#0B1018')
    K.rr(c, -110, -48, 220, 18, 14)
    K.fill(c, '#252B36')
    for (let i = 0; i < 3; i += 1) {
      K.circ(c, -92 + i * 14, -39, 4)
      K.fill(c, [RED, AMBER, MINT][i])
    }
    K.text(s, str.slice(0, n), -88, 4, { size: 17, font: K.F.mono, weight: 700, fill: WHITE, align: 'left', maxW: 176 })
    const tw = K.measure(s, str.slice(0, n), 17, K.F.mono, 700)
    const blink = s.still ? 1 : Math.sin(s.t * K.TAU * 1.6) > 0 ? 1 : 0.15
    K.rr(c, -88 + tw + 4, -6, 10, 21, 1)
    K.fill(c, K.rgba(col, blink))
    c.restore()
  }
})

add({
  id: 'pk-tech-cpu-thermo',
  name: 'CPU 温度',
  box: [240, 160],
  at: [0.5, 0.24],
  kw: 'CPU 温度 温控 散热 性能 测评',
  note: '芯片旁温度计液柱升高，温度数字滚动到目标值，过热时有热浪线',
  params: [K.pText('num', '温度', '72°C'), K.pColor('accent', '温度色', RED)],
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', RED)
    const e = K.ease.back(s.in(0.35), 1.6)
    const target = Number.parseFloat(s.str('num', '72°C')) || 72
    const u = s.still ? 1 : K.ease.out3(K.seg(s.t, 0.35, 1.2))
    c.save()
    K.scaleAt(c, 0, 0, Math.max(0.001, e))
    chip(s, -46, 0, 72, CYAN, s.osc(3) * 0.05)
    const top = -54
    const bot = 44
    K.rrc(c, 36, -4, 22, 112, 11)
    K.fill(c, 'rgba(230,240,255,0.3)')
    const ly = K.lerp(bot, top, K.clamp((target / 100) * u, 0.05, 0.96))
    K.rr(c, 30, ly, 12, bot - ly + 10, 6)
    K.fill(c, K.lg(c, 30, 0, 42, 0, K.shade(col, 0.25), col))
    K.circ(c, 36, 54, 18)
    K.fill(c, K.rg(c, 31, 49, 2, 18, K.shade(col, 0.35), col, K.shade(col, -0.35)))
    K.text(s, `${Math.round(target * u)}°C`, 88, -8, { size: 26, font: K.F.cond, weight: 700, fill: WHITE, st: [[NAVY, 5]], sh: [K.rgba(col, 0.8), 8], maxW: 66 })
    for (let i = 0; i < 3; i += 1) {
      c.beginPath()
      const x = -94 + i * 14
      c.moveTo(x, -44)
      c.bezierCurveTo(x + 10, -34, x - 8, -22, x + 4, -12)
      K.stroke(c, K.rgba(col, 0.35 + 0.2 * Math.sin(s.t * 3 + i)), 2)
    }
    c.restore()
  }
})

add({
  id: 'pk-tech-benchmark-rocket',
  name: '跑分起飞',
  box: [230, 190],
  at: [0.5, 0.26],
  kw: '跑分 性能 火箭 起飞 benchmark 分数 测评',
  note: '分数条从低到高冲刺，火箭沿着曲线飞上去，末尾炸出星星',
  params: [K.pText('num', '分数', '128万'), K.pText('text', '标签', '跑分'), K.pColor('accent', '主色', AMBER)],
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', AMBER)
    const e = K.ease.out3(s.in(0.3))
    const u = s.still ? 1 : K.ease.io2(K.seg(s.t, 0.35, 1.35))
    const path: Pt[] = K.bez([-82, 54], [-32, 28], [22, -48], [82, -68], 32)
    const p = K.along(path, u)
    c.save()
    c.globalAlpha *= e
    glassPanel(s, 0, 8, 210, 136, 18, '#161B25')
    K.trim(c, path, u)
    neon(s, () => c.stroke(), col, 3)
    for (let i = 0; i < 5; i += 1) {
      K.rr(c, -82 + i * 32, 48 - i * 18, 18, 24 + i * 12, 4)
      K.fill(c, K.rgba(col, 0.16 + i * 0.09))
    }
    c.save()
    c.translate(p.x, p.y)
    c.rotate(p.a - K.PI / 2)
    c.scale(0.55, 0.55)
    if (u > 0.12) {
      K.poly(c, [-9, 34, 0, 58, 9, 34])
      K.fill(c, RED)
    }
    K.poly(c, [0, -54, 20, -12, 12, 32, -12, 32, -20, -12])
    K.fill(c, K.lg(c, -20, 0, 20, 0, '#FFFFFF', '#BFD0E6'))
    K.circ(c, 0, -12, 8)
    K.fill(c, CYAN)
    c.restore()
    if (!s.still) K.sparks(s, { n: 10, x: 82, y: -68, t0: 1.35, dur: 0.55, r0: 10, r1: 52, size: 2.8, colors: [col, WHITE, RED], kind: 'star', seed: 8 })
    K.text(s, s.str('text', '跑分'), -70, -44, { size: 18, weight: 900, fill: WHITE, st: [[NAVY, 5]] })
    K.text(s, s.str('num', '128万'), 42, 42, { size: 26, font: K.F.cond, weight: 700, fill: col, sh: [K.rgba(col, 0.8), 8], maxW: 86 })
    c.restore()
  }
})

add({
  id: 'pk-tech-5g-badge',
  name: '5G 信号',
  box: [190, 165],
  at: [0.78, 0.22],
  kw: '5G 信号 网络 高速 移动 数码',
  note: '5G 标识弹出，背景无线电波向外扩散，字面有一道蓝色扫光',
  params: [K.pText('text', '文字', '5G'), K.pColor('accent', '颜色', CYAN)],
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', CYAN)
    const e = K.ease.back(s.in(0.32), 2)
    if (!s.still) {
      for (let i = 0; i < 3; i += 1) {
        const u = (s.t * 0.75 + i / 3) % 1
        c.save()
        c.globalAlpha *= (1 - u) * 0.7
        K.circ(c, 0, 0, 48 + u * 48)
        K.stroke(c, col, 3 * (1 - u * 0.7))
        c.restore()
      }
    }
    c.save()
    K.scaleAt(c, 0, 0, Math.max(0.001, e))
    const p = (): void => K.rrc(c, 0, 0, 122, 76, 18)
    K.cut(s, p, { w: 5 })
    p()
    K.fill(c, K.lg(c, -61, -38, 61, 38, K.shade(col, 0.2), BLUE, PURPLE))
    K.text(s, s.str('text', '5G'), 0, 2, { size: 48, font: K.F.black, weight: 900, fill: WHITE, sh: [K.rgba(col, 0.9), 12] })
    K.glint(s, p, K.seg(s.ph(2, 0.2), 0, 0.45), 70, 14, 0.55)
    c.restore()
  }
})

add({
  id: 'pk-tech-vr-goggles',
  name: 'VR 眼镜',
  box: [230, 150],
  at: [0.5, 0.28],
  kw: 'VR 眼镜 头显 虚拟现实 科技 游戏',
  note: 'VR 眼镜从前方弹出，镜片里两道霓虹网格左右流动，旁边星点缓慢漂浮',
  params: [K.pText('text', '标签', 'VR'), K.pColor('accent', '霓虹色', PURPLE)],
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', PURPLE)
    const e = K.ease.back(s.in(0.4), 1.6)
    c.save()
    K.scaleAt(c, 0, 0, Math.max(0.001, e))
    for (let i = 0; i < 8; i += 1) {
      K.twinkle(s, -100 + K.rnd(i, 2) * 200, -60 + K.rnd(i, 3) * 120, 3 + K.rnd(i, 4) * 3, i % 2 ? CYAN : AMBER, 1.4, i * 0.1)
    }
    const body = (): void => K.rrc(c, 0, 0, 176, 70, 28)
    K.cut(s, body, { w: 4 })
    body()
    K.fill(c, K.lg(c, 0, -35, 0, 35, '#F0F4FA', '#98A3B5'))
    for (const x of [-42, 42]) {
      K.rrc(c, x, 0, 64, 46, 16)
      K.fill(c, K.rg(c, x - 12, -8, 3, 50, K.rgba(col, 0.55), '#101827', '#05070D'))
      for (let i = 0; i < 4; i += 1) {
        const yy = -16 + i * 10
        c.beginPath()
        c.moveTo(x - 26, yy)
        c.lineTo(x + 26, yy + Math.sin(s.t * 2 + i) * 4)
        K.stroke(c, K.rgba(CYAN, 0.36), 1)
      }
    }
    K.text(s, s.str('text', 'VR'), 0, 1, { size: 20, font: K.F.black, weight: 900, fill: WHITE, st: [[INK, 5]], sh: [K.rgba(col, 0.8), 8] })
    c.restore()
  }
})

add({
  id: 'pk-tech-drone-hover',
  name: '无人机',
  box: [230, 180],
  at: [0.5, 0.28],
  kw: '无人机 航拍 飞行 螺旋桨 科技',
  note: '无人机悬停，四个螺旋桨高速旋转成半透明圆盘，机身轻微上下浮动',
  params: [K.pText('text', '标签', '航拍'), K.pColor('accent', '灯色', CYAN)],
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', CYAN)
    const e = K.ease.out3(s.in(0.36))
    c.save()
    c.globalAlpha *= e
    c.translate(0, s.osc(2) * 4)
    const arms: Pt[] = [[-62, -36], [62, -36], [-62, 36], [62, 36]]
    arms.forEach(([x, y]) => {
      c.beginPath()
      c.moveTo(0, 0)
      c.lineTo(x, y)
      K.stroke(c, '#C8D2E0', 6)
      const a = s.still ? 0 : s.t * 18
      c.save()
      c.translate(x, y)
      c.rotate(a)
      K.ell(c, 0, 0, 30, 7)
      K.fill(c, 'rgba(210,230,255,0.34)')
      c.rotate(K.PI / 2)
      K.ell(c, 0, 0, 30, 7)
      K.fill(c, 'rgba(210,230,255,0.34)')
      K.circ(c, 0, 0, 7)
      K.fill(c, '#3C4655')
      c.restore()
    })
    const body = (): void => K.rrc(c, 0, 0, 74, 48, 18)
    K.cut(s, body, { w: 3.5 })
    body()
    K.fill(c, K.lg(c, 0, -24, 0, 24, '#FFFFFF', '#98A4B5'))
    K.circ(c, 0, 2, 16)
    K.fill(c, K.rg(c, -4, -2, 1, 17, '#AEEBFF', '#2468B8'))
    K.circ(c, -26, 14, 4)
    K.fill(c, col)
    K.circ(c, 26, 14, 4)
    K.fill(c, RED)
    c.restore()
    labelPill(s, s.str('text', '航拍'), 0, 78, 86, col, 15)
  }
})

// ── 升级版（亮屏手机 / 鼠标点击）──────────────────────────────────────────

add({
  id: 'pk-tech-phone-wake',
  name: '亮屏手机',
  box: [200, 250],
  at: [0.78, 0.4],
  kw: '手机 亮屏 解锁 通知 新消息 锁屏 智能手机 来消息 提醒',
  note: '全面屏手机从黑屏「叮」地亮起：渐变壁纸铺开、锁屏时间浮出，通知卡片一条条从顶部滑下叠好，边框泛起一圈霓虹描边光，侧边按键被按一下',
  params: [K.pText('text', '通知', '你有 3 条新消息'), K.pText('text2', '时间', '09:41'), K.pColor('accent', '壁纸色', BLUE)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', BLUE)
    const e = s.still ? 1 : K.ease.back(s.in(0.4), 1.6)
    const wake = s.still ? 1 : K.ease.out3(K.seg(t, 0.45, 0.85))
    const W = 108
    const H = 210
    c.save()
    K.scaleAt(c, 0, 0, Math.max(0.001, e))
    c.rotate(-0.06)
    const press = !s.still && t > 0.3 && t < 0.5 ? 2.5 : 0
    K.rr(c, W / 2 - 1 - press, -50, 5, 30, 2)
    K.fill(c, '#3A404C')
    const body = (): void => K.rrc(c, 0, 0, W, H, 22)
    K.cut(s, body, { w: 4.5 })
    body()
    K.fill(c, K.lg(c, -W / 2, 0, W / 2, 0, '#2A2F3A', '#5B6372', '#1A1D24'))
    const scr = (): void => K.rrc(c, 0, 0, W - 8, H - 8, 18)
    scr()
    K.fill(c, '#05070A')
    c.save()
    scr()
    c.clip()
    c.globalAlpha *= wake
    c.fillStyle = K.lg(c, -W / 2, -H / 2, W / 2, H / 2, K.shade(col, 0.35), col, PURPLE, '#FF6FA8')
    c.fillRect(-W, -H, W * 2, H * 2)
    for (let i = 0; i < 3; i += 1) {
      K.circ(c, -30 + i * 40, -30 + i * 50, 40 + i * 6)
      K.fill(c, K.rg(c, -30 + i * 40, -30 + i * 50, 0, 46, K.rgba('#FFFFFF', 0.22), K.rgba('#FFFFFF', 0)))
    }
    K.text(s, s.str('text2', '09:41'), 0, -58, { size: 34, font: K.F.en, weight: 700, fill: WHITE, sh: ['rgba(0,0,0,0.25)', 6, 2], maxW: 90 })
    K.text(s, '星期日 10月4日', 0, -34, { size: 9, font: K.F.hei, weight: 700, fill: K.rgba(WHITE, 0.85), maxW: 90 })
    const notes: Array<[string, string, string]> = [
      ['微信', s.str('text', '你有 3 条新消息'), MINT],
      ['日历', '10:00 选题会', AMBER],
      ['邮件', '已收到合同', CYAN]
    ]
    notes.forEach(([app, msg, cc], i) => {
      const k = s.still ? 1 : K.ease.out3(K.seg(t, 0.85 + i * 0.22, 1.2 + i * 0.22))
      if (k <= 0) return
      const y = -2 + i * 38 - (1 - k) * 40
      c.save()
      c.globalAlpha *= k
      const nc = (): void => K.rrc(c, 0, y, W - 22, 32, 9)
      K.drop(s, 0.25, 6, 2)
      nc()
      K.fill(c, K.rgba('#FFFFFF', 0.82))
      K.noShadow(c)
      K.rrc(c, -W / 2 + 22, y, 18, 18, 5)
      K.fill(c, cc)
      K.text(s, app, -W / 2 + 22, y + 0.5, { size: 7, font: K.F.hei, weight: 900, fill: '#FFFFFF', maxW: 16 })
      K.text(s, msg, 8, y + 0.5, { size: 9, font: K.F.hei, weight: 800, fill: INK, maxW: 62 })
      c.restore()
    })
    K.rrc(c, 0, H / 2 - 14, 36, 4, 2)
    K.fill(c, K.rgba(WHITE, 0.85))
    c.restore()
    K.rrc(c, 0, -H / 2 + 14, 30, 9, 4.5)
    K.fill(c, '#000000')
    if (wake > 0) {
      c.save()
      c.globalAlpha *= wake * (s.still ? 0.8 : 0.6 + 0.4 * Math.sin(t * 3))
      neon(s, () => K.rrc(c, 0, 0, W + 4, H + 4, 24), CYAN, 1.6)
      c.restore()
    }
    c.restore()
    if (!s.still) K.ring(s, 0, 0, 0.5, 60, 140, K.rgba(CYAN, 0.8), 4, 0.6)
  }
})

add({
  id: 'pk-tech-mouse-ripple',
  name: '鼠标点击',
  box: [230, 200],
  at: [0.6, 0.6],
  kw: '鼠标 点击 单击 双击 光标 按钮 click 操作 教程 点这里',
  note: '箭头光标滑到「立即体验」按钮上，变成小手、连点两下：按钮按下变深、点击处一圈圈波纹扩散，旁边的无线鼠标左键同步压下、滚轮发光',
  params: [K.pText('text', '按钮字', '立即体验'), K.pColor('accent', '按钮色', BLUE)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', BLUE)
    const clicks = [0.95, 1.2]
    const down = !s.still && clicks.some((k) => t >= k && t < k + 0.1)
    const be = s.still ? 1 : K.ease.back(s.in(0.35), 1.8)
    // 按钮
    c.save()
    K.scaleAt(c, -20, -30, Math.max(0.001, be) * (down ? 0.95 : 1))
    const btn = (): void => K.rrc(c, -20, -30, 150, 46, 23)
    K.cut(s, btn, { w: 4 })
    btn()
    K.fill(c, K.lg(c, 0, -53, 0, -7, K.shade(col, down ? 0 : 0.35), K.shade(col, down ? -0.25 : 0), K.shade(col, -0.3)))
    if (!down) K.gloss(s, btn, -53, -30, 0.35)
    K.text(s, s.str('text', '立即体验'), -20, -29, { size: 19, font: K.F.hei, weight: 900, fill: '#FFFFFF', sp: 2, maxW: 120 })
    c.restore()
    // 点在按钮右下角，光标不压按钮字
    const px = 36
    const py = -13
    // 波纹
    for (const k of clicks) {
      K.ring(s, px, py, k, 4, 60, '#FFFFFF', 4, 0.55)
      K.ring(s, px, py, k + 0.08, 4, 40, K.rgba(CYAN, 0.9), 3, 0.5)
    }
    if (s.still) {
      for (const r of [20, 34]) {
        K.circ(c, px, py, r)
        K.stroke(c, K.rgba('#FFFFFF', r > 30 ? 0.35 : 0.7), 2.6)
      }
    }
    // 光标
    const mu = s.still ? 1 : K.ease.io3(K.seg(t, 0.2, 0.85))
    const cx = K.lerp(-110, px, mu)
    const cy = K.lerp(60, py, mu)
    c.save()
    c.translate(cx, cy)
    if (mu >= 1) {
      c.scale(down ? 0.9 : 1, down ? 0.9 : 1)
      K.hand(s, 4, 0, 0.75, -0.25)
    } else {
      K.drop(s, 0.35, 5, 2)
      K.poly(c, [0, 0, 0, 30, 8, 23, 14, 36, 20, 33, 14, 21, 24, 21])
      K.fill(c, '#FFFFFF')
      K.noShadow(c)
      K.stroke(c, INK, 2)
    }
    c.restore()
    // 鼠标
    c.save()
    c.translate(82, 62)
    c.rotate(0.18)
    const mouse = (): void => K.rrc(c, 0, 0, 52, 78, 26)
    K.cut(s, mouse, { w: 3.5 })
    mouse()
    K.fill(c, K.lg(c, -26, 0, 26, 0, '#C9CFD8', '#FFFFFF', '#B8C0CC'))
    c.save()
    mouse()
    c.clip()
    K.rr(c, -26, -39, 26, 34, 0)
    K.fill(c, down ? K.rgba(col, 0.55) : K.rgba('#000000', 0.04))
    c.restore()
    c.beginPath()
    c.moveTo(0, -39)
    c.lineTo(0, -5)
    c.moveTo(-26, -5)
    c.lineTo(26, -5)
    K.stroke(c, K.rgba('#5A6272', 0.5), 1.4)
    c.save()
    K.glow(s, K.rgba(CYAN, 0.9), 6)
    K.rrc(c, 0, -24, 6, 14, 3)
    K.fill(c, CYAN)
    c.restore()
    K.gloss(s, mouse, -39, -10, 0.4)
    c.restore()
  }
})

// ── 静态 ─────────────────────────────────────────────────────────────

add({
  id: 'pk-tech-new-corner',
  name: '新品角标',
  still: true,
  box: [180, 130],
  at: [0.8, 0.16],
  kw: 'NEW 新品 角标 首发 数码 开箱',
  note: '斜切的渐变新品角标，适合压在画面右上角标出新品发布',
  params: [K.pText('text', '大字', 'NEW'), K.pText('text2', '小字', '新品首发'), K.pColor('accent', '颜色', RED)],
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', RED)
    c.rotate(K.rad(-12))
    const p = (): void => {
      c.beginPath()
      c.moveTo(-74, -36)
      c.lineTo(54, -36)
      c.lineTo(78, 0)
      c.lineTo(54, 36)
      c.lineTo(-74, 36)
      c.closePath()
    }
    K.cut(s, p, { w: 5 })
    p()
    K.fill(c, K.lg(c, -74, -36, 78, 36, K.shade(col, 0.22), col, PURPLE))
    K.gloss(s, p, -36, 0, 0.35)
    K.text(s, s.str('text', 'NEW'), -10, -4, { size: 38, font: K.F.black, weight: 900, fill: WHITE, st: [[K.shade(col, -0.45), 5]], maxW: 118 })
    K.text(s, s.str('text2', '新品首发'), -10, 22, { size: 13, weight: 800, fill: '#FFE6EA', sp: 2, maxW: 116 })
  }
})

add({
  id: 'pk-tech-unbox-label',
  name: '开箱标签',
  still: true,
  box: [220, 130],
  at: [0.26, 0.18],
  kw: '开箱 unboxing 包装 盒子 数码 新品',
  note: '纸箱造型的开箱横幅，左右胶带与立体纸箱折线增强开箱氛围',
  params: [K.pText('text', '文字', '开箱'), K.pText('text2', '英文', 'UNBOXING'), K.pColor('accent', '颜色', AMBER)],
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', AMBER)
    const box = (): void => K.rrc(c, 0, 12, 180, 78, 16)
    K.cut(s, box, { w: 5 })
    box()
    K.fill(c, K.lg(c, 0, -27, 0, 51, K.shade(col, 0.35), col, K.shade(col, -0.25)))
    K.poly(c, [-90, -4, -28, -38, 0, -20, 28, -38, 90, -4, 0, 20])
    K.fill(c, 'rgba(255,255,255,0.22)')
    K.rr(c, -10, -27, 20, 78, 4)
    K.fill(c, 'rgba(255,255,255,0.25)')
    K.text(s, s.str('text', '开箱'), 0, 11, { size: 42, weight: 900, fill: '#442C00', st: [[WHITE, 5]], maxW: 120 })
    K.text(s, s.str('text2', 'UNBOXING'), 0, 42, { size: 10, font: K.F.mono, weight: 800, fill: '#6A4500', sp: 3, maxW: 130 })
  }
})

add({
  id: 'pk-tech-five-stars',
  name: '五星好评',
  still: true,
  box: [240, 110],
  at: [0.5, 0.82],
  kw: '评分 五星 好评 推荐 星星 测评',
  note: '五颗金色立体星星搭配深色胶囊评分条，适合测评结论',
  params: [K.pText('text', '文字', '五星好评'), K.pColor('accent', '星星色', AMBER)],
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', AMBER)
    const p = (): void => K.rrc(c, 0, 0, 218, 72, 36)
    K.cut(s, p, { w: 4 })
    p()
    K.fill(c, K.lg(c, 0, -36, 0, 36, '#2A303C', '#11151E'))
    for (let i = 0; i < 5; i += 1) {
      const x = -72 + i * 36
      K.softStar(c, x, -8, 15, 7, 5)
      K.fill(c, K.lg(c, 0, -23, 0, 7, K.shade(col, 0.45), col, K.shade(col, -0.25)))
    }
    K.text(s, s.str('text', '五星好评'), 0, 24, { size: 17, weight: 900, fill: WHITE, sp: 3, maxW: 180 })
  }
})

add({
  id: 'pk-tech-price-tag',
  name: '价格标签',
  still: true,
  box: [210, 130],
  at: [0.28, 0.72],
  kw: '价格 价签 优惠 到手价 多少钱 数码',
  note: '吊牌式价格标签，左侧圆孔和小绳子，价格数字醒目可改',
  params: [K.pText('text', '价格', '¥1999'), K.pText('text2', '小字', '到手价'), K.pColor('accent', '颜色', MINT)],
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', MINT)
    c.rotate(K.rad(-6))
    const p = (): void => K.tag(c, 0, 0, 168, 78, 14)
    K.cut(s, p, { w: 4.5 })
    p()
    K.fill(c, K.lg(c, -84, -39, 84, 39, K.shade(col, 0.3), col, K.shade(col, -0.25)))
    K.circ(c, -58, 0, 7)
    K.fill(c, '#FFFFFF')
    K.text(s, s.str('text2', '到手价'), -18, -18, { size: 13, weight: 800, fill: K.shade(col, -0.55), maxW: 90 })
    K.text(s, s.str('text', '¥1999'), 12, 10, { size: 34, font: K.F.cond, weight: 700, fill: '#FFFFFF', st: [[K.shade(col, -0.45), 5]], maxW: 128 })
  }
})

add({
  id: 'pk-tech-value-medal',
  name: '性价比王',
  still: true,
  box: [190, 190],
  at: [0.78, 0.32],
  kw: '性价比 王 奖牌 推荐 值得买 测评',
  note: '金色扇贝奖牌，中心写性价比王，底部双飘带用于测评推荐',
  params: [K.pText('text', '文字', '性价比王'), K.pText('text2', '英文', 'BEST VALUE')],
  draw: (s) => {
    const c = s.c
    const seal = (): void => K.scallop(c, 0, -12, 66, 22, 0.075)
    K.cut(s, seal, { w: 5 })
    seal()
    K.fill(c, K.gold(c, -78, 54))
    K.circ(c, 0, -12, 48)
    K.stroke(c, 'rgba(90,55,0,0.45)', 3)
    K.softStar(c, 0, -26, 19, 8, 5)
    K.fill(c, '#FFF3B0')
    K.text(s, s.str('text', '性价比王'), 0, 8, { size: 19, weight: 900, fill: '#4A3000', maxW: 92 })
    K.text(s, s.str('text2', 'BEST VALUE'), 0, 30, { size: 8, font: K.F.mono, weight: 800, fill: '#6A4500', sp: 1, maxW: 88 })
    K.poly(c, [-48, 42, -20, 34, -6, 76, -28, 66])
    K.fill(c, '#C82436')
    K.poly(c, [48, 42, 20, 34, 6, 76, 28, 66])
    K.fill(c, '#B41C2C')
  }
})

add({
  id: 'pk-tech-vs-plate',
  name: '对比 VS',
  still: true,
  box: [230, 140],
  at: [0.5, 0.2],
  kw: '对比 VS 横评 测评 PK 参数',
  note: '左右双色对比牌，中间立体 VS，适合两款设备横评',
  params: [K.pText('left', '左侧', 'A款'), K.pText('right', '右侧', 'B款'), K.pText('text', '中间', 'VS')],
  draw: (s) => {
    const c = s.c
    const p = (): void => K.rrc(c, 0, 0, 198, 84, 18)
    K.cut(s, p, { w: 5 })
    c.save()
    p()
    c.clip()
    K.fill(c, '#1C2230')
    K.poly(c, [-99, -42, -10, -42, -38, 42, -99, 42])
    K.fill(c, K.lg(c, -99, 0, -10, 0, BLUE, K.shade(BLUE, -0.25)))
    K.poly(c, [99, -42, 10, -42, 38, 42, 99, 42])
    K.fill(c, K.lg(c, 10, 0, 99, 0, RED, K.shade(RED, -0.25)))
    c.restore()
    K.text(s, s.str('left', 'A款'), -58, 4, { size: 22, weight: 900, fill: WHITE, maxW: 70 })
    K.text(s, s.str('right', 'B款'), 58, 4, { size: 22, weight: 900, fill: WHITE, maxW: 70 })
    K.block(s, s.str('text', 'VS'), 0, 3, { size: 42, font: K.F.black, weight: 900, fill: K.gold(c, -22, 22), st: [[INK, 7]] }, 4, '#5A3500')
  }
})

add({
  id: 'pk-tech-pitfall-sign',
  name: '避坑警示',
  still: true,
  box: [210, 160],
  at: [0.5, 0.2],
  kw: '避坑 警示 注意 别买 踩雷 数码',
  note: '黄黑警示牌，中间大字避坑，适合提示购买注意事项',
  params: [K.pText('text', '文字', '避坑'), K.pText('text2', '小字', '谨慎入手')],
  draw: (s) => {
    const c = s.c
    const p = (): void => K.rrc(c, 0, 0, 172, 92, 14)
    K.cut(s, p, { w: 5 })
    K.stripes(s, p, '#FFD21F', '#17181C', 11, -0.75, 0)
    K.rrc(c, 0, 0, 126, 58, 10)
    K.fill(c, '#17181C')
    K.text(s, s.str('text', '避坑'), 0, -6, { size: 38, weight: 900, fill: '#FFD21F', sp: 8, maxW: 108 })
    K.text(s, s.str('text2', '谨慎入手'), 0, 26, { size: 13, weight: 800, fill: WHITE, sp: 2, maxW: 100 })
  }
})

add({
  id: 'pk-tech-qr-code',
  name: '二维码',
  still: true,
  box: [180, 210],
  at: [0.8, 0.36],
  kw: '二维码 QR 扫码 关注 链接 下载',
  note: '带科技蓝边框的二维码牌，中心可写扫码提示（图案为装饰用途）',
  params: [K.pText('text', '提示', '扫码查看'), K.pColor('accent', '边框色', CYAN)],
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', CYAN)
    const card = (): void => K.rrc(c, 0, -8, 142, 166, 18)
    K.cut(s, card, { w: 4.5 })
    card()
    K.fill(c, '#FFFFFF')
    K.rrc(c, 0, -24, 112, 112, 10)
    K.fill(c, '#F5FAFF')
    qrPattern(s, -52, -76, 5, 21)
    K.rrc(c, 0, -24, 112, 112, 10)
    K.stroke(c, K.rgba(col, 0.8), 2.2)
    K.circ(c, 0, -24, 14)
    K.fill(c, col)
    K.text(s, 'QR', 0, -23, { size: 9, font: K.F.mono, weight: 800, fill: WHITE })
    K.text(s, s.str('text', '扫码查看'), 0, 58, { size: 15, weight: 900, fill: INK, maxW: 110 })
  }
})

add({
  id: 'pk-tech-fastcharge-badge',
  name: '闪电快充',
  still: true,
  box: [190, 170],
  at: [0.78, 0.24],
  kw: '快充 闪电 充电 功率 电源 数码',
  note: '蓝紫电光徽章，中间闪电和快充字样，突出充电速度卖点',
  params: [K.pText('text', '文字', '闪电快充'), K.pText('text2', '功率', '120W'), K.pColor('accent', '颜色', PURPLE)],
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', PURPLE)
    const p = (): void => K.burst(c, 0, -8, 72, 60, 14, 0.1, 0.08, 5)
    K.cut(s, p, { w: 5 })
    p()
    K.fill(c, K.rg(c, -18, -28, 4, 86, K.shade(col, 0.25), col, BLUE))
    bolt(c, 0, -33, 0.72)
    K.fill(c, AMBER)
    K.text(s, s.str('text2', '120W'), 0, 6, { size: 24, font: K.F.cond, weight: 700, fill: WHITE, st: [[INK, 5]], maxW: 80 })
    K.text(s, s.str('text', '闪电快充'), 0, 31, { size: 15, weight: 900, fill: WHITE, st: [[INK, 4]], maxW: 84 })
  }
})

add({
  id: 'pk-tech-game-mode',
  name: '游戏模式',
  still: true,
  box: [220, 140],
  at: [0.5, 0.82],
  kw: '游戏 手柄 模式 电竞 性能 game',
  note: '游戏手柄图标叠在霓虹胶囊牌上，适合展示游戏体验/性能模式',
  params: [K.pText('text', '文字', '游戏模式'), K.pColor('accent', '颜色', '#36D399')],
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', '#36D399')
    const p = (): void => K.rrc(c, 0, 0, 190, 70, 35)
    K.cut(s, p, { w: 4.5 })
    p()
    K.fill(c, K.lg(c, -95, -35, 95, 35, '#202839', '#111722'))
    c.save()
    c.translate(-58, 0)
    const pad = (): void => {
      c.beginPath()
      c.moveTo(-34, -8)
      c.quadraticCurveTo(-28, -28, -8, -22)
      c.lineTo(8, -22)
      c.quadraticCurveTo(28, -28, 34, -8)
      c.quadraticCurveTo(44, 28, 18, 22)
      c.lineTo(-18, 22)
      c.quadraticCurveTo(-44, 28, -34, -8)
      c.closePath()
    }
    pad()
    K.fill(c, K.lg(c, 0, -24, 0, 24, '#FFFFFF', '#B9C4D2'))
    K.rr(c, -25, -4, 18, 5, 2)
    K.fill(c, INK)
    K.rr(c, -18, -11, 5, 18, 2)
    K.fill(c, INK)
    K.circ(c, 17, -4, 4)
    K.fill(c, col)
    K.circ(c, 28, 6, 4)
    K.fill(c, RED)
    c.restore()
    K.text(s, s.str('text', '游戏模式'), 36, -2, { size: 21, weight: 900, fill: WHITE, sh: [K.rgba(col, 0.8), 8], maxW: 100 })
  }
})
