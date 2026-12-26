/**
 * 拍摄：摄影摄像教学 / 器材测评 / 幕后花絮视频里常用的器材、拍摄 UI 和片场标签。
 * 坐标与时间约定见 kit.ts（100 单位 = 画面短边 30%，s.t = 片段内秒数）。
 */

import type { StickerAssetDef } from '../stickers'
import * as K from './kit'

export const SHOOT_STICKERS: StickerAssetDef[] = []
const add = (spec: Omit<K.PackSpec, 'cat'>): void => {
  SHOOT_STICKERS.push(K.pack({ ...spec, cat: 'shoot' }))
}

const INK = '#171A20'
const RED = '#FF2D2D'
const YELLOW = '#FFD23A'
const BLUE = '#5AC8FA'
const GREEN = '#34C759'
const ORANGE = '#FF8A2A'

function pillLabel(s: K.S, x: number, y: number, w: number, h: number, col: string, label: string, size = 17): void {
  const c = s.c
  const p = (): void => K.rrc(c, x, y, w, h, h / 2)
  K.cut(s, p, { w: 3.5, blur: 7, oy: 3 })
  p()
  K.fill(c, K.lg(c, 0, y - h / 2, 0, y + h / 2, K.shade(col, 0.18), col, K.shade(col, -0.18)))
  K.gloss(s, p, y - h / 2, y, 0.35)
  K.text(s, label, x, y + 0.5, { size, font: K.F.cond, weight: 800, fill: '#FFFFFF', sp: 1.4, maxW: w - 14 })
}

function cameraBody(s: K.S, x: number, y: number, w: number, h: number, col: string, lensR = 28): void {
  const c = s.c
  const body = (): void => {
    K.rr(c, x - w / 2, y - h / 2, w, h, 14)
    K.rrSub(c, x - w * 0.33, y - h / 2 - 16, w * 0.3, 20, 6)
    K.rrSub(c, x + w * 0.18, y - h / 2 - 10, w * 0.24, 14, 5)
  }
  K.cut(s, body, { w: 4.5 })
  body()
  K.fill(c, K.lg(c, x - w / 2, y - h / 2, x + w / 2, y + h / 2, K.shade(col, 0.22), col, K.shade(col, -0.24)))
  K.gloss(s, body, y - h / 2 - 18, y - 4, 0.32)
  K.rr(c, x - w / 2 + 12, y - h / 2 + 12, w - 24, 16, 6)
  K.fill(c, 'rgba(255,255,255,0.14)')
  K.rr(c, x + w * 0.22, y - h / 2 + 12, 28, 17, 4)
  K.fill(c, '#0C0E12')
  K.circ(c, x, y + 4, lensR + 11)
  K.fill(c, K.lg(c, 0, y - lensR, 0, y + lensR, '#505765', '#141821'))
  K.circ(c, x, y + 4, lensR)
  K.fill(c, K.rg(c, x - lensR * 0.35, y - lensR * 0.25, 2, lensR, '#8FD9FF', '#28405F', '#0A0D15'))
  K.circ(c, x - lensR * 0.32, y - lensR * 0.28, lensR * 0.18)
  K.fill(c, 'rgba(255,255,255,0.78)')
  K.circ(c, x + lensR * 0.2, y + lensR * 0.18, lensR * 0.08)
  K.fill(c, 'rgba(255,255,255,0.35)')
}

function bladePath(c: CanvasRenderingContext2D, r0: number, r1: number, rot: number): void {
  c.beginPath()
  for (let i = 0; i < 6; i += 1) {
    const a = rot + (i / 6) * K.TAU
    const b = a + K.TAU / 6
    const p0: K.Pt = [Math.cos(a) * r0, Math.sin(a) * r0]
    const p1: K.Pt = [Math.cos(a + 0.18) * r1, Math.sin(a + 0.18) * r1]
    const p2: K.Pt = [Math.cos(b) * r0, Math.sin(b) * r0]
    if (i === 0) c.moveTo(p0[0], p0[1])
    c.lineTo(p1[0], p1[1])
    c.lineTo(p2[0], p2[1])
  }
  c.closePath()
}

function clapBoard(s: K.S, open: number, text: string, accent: string): void {
  const c = s.c
  const board = (): void => K.rr(c, -70, -34, 140, 82, 8)
  K.cut(s, board, { w: 4.5 })
  board()
  K.fill(c, K.lg(c, 0, -34, 0, 48, '#F9FAFC', '#DCE1E8'))
  c.save()
  board()
  c.clip()
  c.strokeStyle = 'rgba(30,34,42,0.22)'
  c.lineWidth = 1.2
  for (let y = -5; y < 42; y += 16) {
    c.beginPath()
    c.moveTo(-60, y)
    c.lineTo(60, y)
    c.stroke()
  }
  c.restore()
  K.text(s, text, 0, 24, { size: 21, weight: 900, fill: INK, maxW: 118 })
  c.save()
  c.translate(-68, -38)
  c.rotate(-open * 0.85)
  K.rr(c, 0, -22, 142, 28, 5)
  K.fill(c, '#20242C')
  c.save()
  K.rr(c, 0, -22, 142, 28, 5)
  c.clip()
  K.stripes(s, () => K.rr(c, 0, -22, 142, 28, 5), '#FFFFFF', '#20242C', 12, -0.75)
  c.restore()
  K.rr(c, 0, 1, 142, 8, 3)
  K.fill(c, accent)
  c.restore()
}

function filmStrip(s: K.S, x: number, y: number, w: number, h: number, u = 1, frame = '#FFB35A'): void {
  const c = s.c
  c.save()
  c.translate(x, y)
  const ww = w * u
  const strip = (): void => K.rr(c, -ww / 2, -h / 2, ww, h, 8)
  K.cut(s, strip, { w: 3.5 })
  strip()
  K.fill(c, K.lg(c, 0, -h / 2, 0, h / 2, '#343944', '#111319'))
  c.save()
  strip()
  c.clip()
  for (let px = -w / 2 + 10; px < w / 2 - 6; px += 20) {
    if (px > -ww / 2 && px < ww / 2) {
      K.rr(c, px - 4, -h / 2 + 5, 8, 7, 2)
      K.fill(c, '#F4F5F8')
      K.rr(c, px - 4, h / 2 - 12, 8, 7, 2)
      K.fill(c, '#F4F5F8')
    }
  }
  for (let px = -w / 2 + 24; px < w / 2; px += 42) {
    if (px + 24 < -ww / 2 || px > ww / 2) continue
    K.rr(c, px - 15, -h / 2 + 17, 30, h - 34, 3)
    K.fill(c, K.lg(c, 0, -20, 0, 20, frame, '#6FCBFF'))
  }
  c.restore()
  c.restore()
}

add({
  id: 'pk-shoot-shutter',
  name: '快门咔嚓',
  box: [210, 170],
  at: [0.5, 0.23],
  kw: '相机 快门 拍照 单反 咔嚓 摄影',
  note: '单反相机弹入，快门按下时镜头一缩、白色闪光星和咔嚓字同时弹出，之后相机轻轻呼吸',
  params: [K.pText('text', '拟声词', '咔嚓'), K.pColor('accent', '机身色', '#2F3542')],
  draw: (s) => {
    const c = s.c
    const e = K.popScale(s.in(0.38), 0.2, 2)
    const click = s.still ? 0 : Math.exp(-Math.pow((s.t - 0.72) / 0.08, 2))
    c.save()
    K.scaleAt(c, 0, 10, Math.max(0.001, e) * (1 - click * 0.05 + s.osc(2.4) * 0.01))
    cameraBody(s, -12, 8, 140, 84, s.col('accent', '#2F3542'), 28 - click * 4)
    c.restore()
    if (!s.still) {
      K.ring(s, -12, 12, 0.72, 35, 88, '#FFFFFF', 5, 0.48)
      K.sparks(s, { n: 12, x: -12, y: 8, t0: 0.72, dur: 0.48, r0: 34, r1: 80, size: 3, colors: ['#FFFFFF', YELLOW, BLUE], kind: 'star', seed: 31 })
    }
    const te = s.still ? 1 : K.ease.back(K.seg(s.t, 0.62, 0.92), 2.4)
    if (te > 0) {
      c.save()
      K.scaleAt(c, 66, -46, Math.max(0.001, te))
      K.text(s, s.str('text', '咔嚓'), 66, -46, { size: 28, font: K.F.fun, weight: 900, fill: YELLOW, st: [[INK, 8], ['#FFFFFF', 4]], sh: ['rgba(0,0,0,0.35)', 7, 3], maxW: 90 })
      c.restore()
    }
  }
})

add({
  id: 'pk-shoot-aperture',
  name: '光圈叶片',
  box: [170, 170],
  at: [0.76, 0.28],
  kw: '光圈 镜头 叶片 aperture 摄影 参数',
  note: '镜头光圈从张开到收小再回弹，六片叶片旋转开合，中心蓝色玻璃有一道扫光',
  params: [K.pColor('accent', '叶片色', '#4B5563')],
  draw: (s) => {
    const c = s.c
    const e = K.popScale(s.in(0.34), 0.2, 1.8)
    const u = s.still ? 0.45 : 0.5 + 0.5 * Math.sin((s.t - 0.25) * K.TAU * 0.55)
    const open = K.lerp(17, 38, K.ease.io2(u))
    c.save()
    K.scaleAt(c, 0, 0, Math.max(0.001, e))
    const outer = (): void => K.circ(c, 0, 0, 68)
    K.cut(s, outer, { w: 4.5 })
    outer()
    K.fill(c, K.rg(c, -20, -22, 4, 72, '#727B88', '#232831', '#0C0E12'))
    K.circ(c, 0, 0, 54)
    K.stroke(c, K.chrome(c, -54, 54), 8)
    c.save()
    K.circ(c, 0, 0, 47)
    c.clip()
    bladePath(c, open, 60, s.t * 0.28)
    K.fill(c, K.lg(c, -45, -45, 45, 45, K.shade(s.col('accent', '#4B5563'), 0.18), s.col('accent', '#4B5563'), K.shade(s.col('accent', '#4B5563'), -0.35)))
    K.circ(c, 0, 0, Math.max(11, open * 0.8))
    K.fill(c, K.rg(c, -6, -6, 2, open, '#9DE4FF', '#224C7A', '#070A10'))
    c.restore()
    K.glint(s, outer, K.seg(s.ph(2.2, 0.25), 0, 0.45), 72, 13, 0.55)
    c.restore()
  }
})

add({
  id: 'pk-shoot-clapper',
  name: '打板',
  box: [190, 160],
  at: [0.5, 0.25],
  kw: '场记板 打板 开拍 幕后 clapper slate',
  note: '场记板弹出后上盖抬起又啪地合上，合上的瞬间冒出小星和啪字，适合幕后花絮开头',
  params: [K.pText('text', '板书', 'TAKE 1'), K.pColor('accent', '色条', '#FF3B30')],
  draw: (s) => {
    const c = s.c
    const e = K.popScale(s.in(0.35), 0.2, 2)
    const u = s.still ? 0.12 : s.t < 0.55 ? 1 : s.t < 0.78 ? 1 - K.ease.in3(K.seg(s.t, 0.55, 0.78)) : Math.max(0, Math.sin(K.seg(s.t, 0.78, 0.98) * K.PI)) * 0.08
    c.save()
    K.scaleAt(c, 0, 18, Math.max(0.001, e))
    clapBoard(s, u, s.str('text', 'TAKE 1'), s.col('accent', '#FF3B30'))
    c.restore()
    if (!s.still) {
      K.sparks(s, { n: 9, x: 20, y: -42, t0: 0.78, dur: 0.4, r0: 18, r1: 50, size: 2.8, colors: ['#FFFFFF', YELLOW], kind: 'line', seed: 33 })
      const pu = K.ease.back(K.seg(s.t, 0.74, 0.92), 2.2)
      if (pu > 0) {
        c.save()
        K.scaleAt(c, 66, -54, pu)
        K.text(s, '啪!', 66, -54, { size: 22, weight: 900, fill: YELLOW, st: [[INK, 7], ['#FFFFFF', 3]], maxW: 54 })
        c.restore()
      }
    }
  }
})

add({
  id: 'pk-shoot-rec',
  name: 'REC 红点',
  box: [210, 80],
  at: [0.5, 0.12],
  kw: 'REC 录像 录制 红点 摄像机 取景',
  note: '录像状态条从上方滑入，红点规律闪烁，时间码持续跳动，边框像监视器 OSD',
  params: [K.pText('text', '文字', 'REC'), K.pColor('accent', '录制色', RED)],
  draw: (s) => {
    const c = s.c
    const e = K.ease.out3(s.in(0.36))
    const accent = s.col('accent', RED)
    c.save()
    c.globalAlpha *= e
    c.translate(0, (1 - e) * -22)
    const plate = (): void => K.rrc(c, 0, 0, 188, 54, 14)
    K.cut(s, plate, { w: 3.5 })
    plate()
    K.fill(c, K.lg(c, 0, -27, 0, 27, 'rgba(28,31,39,0.96)', 'rgba(10,12,16,0.96)'))
    const blink = s.still ? 1 : 0.35 + 0.65 * (Math.sin(s.t * K.TAU * 1.2) > 0 ? 1 : 0.25)
    K.circ(c, -66, 0, 9)
    K.glow(s, K.rgba(accent, blink), 10)
    K.fill(c, K.rgba(accent, blink))
    K.noShadow(c)
    K.text(s, s.str('text', 'REC'), -30, 0.5, { size: 22, font: K.F.cond, weight: 800, fill: '#FFFFFF', sp: 2, maxW: 64 })
    const sec = Math.floor(s.t)
    const fr = Math.floor((s.t * 30) % 30)
    K.text(s, `00:${String(sec).padStart(2, '0')}:${String(fr).padStart(2, '0')}`, 50, 0.5, { size: 16, font: K.F.mono, weight: 700, fill: '#C9D2E2', maxW: 88 })
    c.restore()
  }
})

add({
  id: 'pk-shoot-softbox',
  name: '补光灯',
  box: [210, 185],
  at: [0.78, 0.28],
  kw: '补光灯 灯光 柔光箱 亮起 拍摄 布光',
  note: '柔光箱弹开后亮起，黄色光束向外呼吸，灯架轻轻摆动',
  params: [K.pColor('accent', '灯光色', '#FFE06A')],
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', '#FFE06A')
    const e = K.ease.back(s.in(0.38), 1.7)
    const on = s.still ? 1 : K.ease.out2(K.seg(s.t, 0.45, 0.75))
    c.save()
    c.globalAlpha *= K.c01(e * 2)
    c.translate(0, s.osc(3) * 1.5)
    if (on > 0) {
      c.save()
      c.globalAlpha *= on
      K.poly(c, [-42, -30, -150, -72, -150, 54, -42, 20])
      K.fill(c, K.lg(c, -42, 0, -150, 0, K.rgba(col, 0.45), K.rgba(col, 0)))
      c.restore()
    }
    c.save()
    K.scaleAt(c, -20, 0, Math.max(0.001, e))
    const lamp = (): void => K.roundPoly(c, [[-56, -54], [44, -38], [58, 34], [-42, 50]], 12)
    K.cut(s, lamp, { w: 4.5 })
    lamp()
    K.fill(c, K.lg(c, -50, -50, 60, 50, '#F7F9FC', K.shade(col, 0.25), col))
    c.save()
    lamp()
    c.clip()
    c.strokeStyle = 'rgba(60,50,10,0.18)'
    c.lineWidth = 1.5
    for (let x = -40; x <= 40; x += 20) {
      c.beginPath()
      c.moveTo(x, -50)
      c.lineTo(x + 8, 50)
      c.stroke()
    }
    c.restore()
    K.rr(c, -16, 42, 14, 28, 4)
    K.fill(c, '#2B3038')
    c.beginPath()
    c.moveTo(-9, 70)
    c.lineTo(-42, 104)
    c.moveTo(-9, 70)
    c.lineTo(20, 104)
    c.moveTo(-9, 70)
    c.lineTo(-10, 108)
    K.stroke(c, '#2B3038', 4)
    c.restore()
    c.restore()
  }
})

add({
  id: 'pk-shoot-reflector',
  name: '反光板',
  box: [190, 170],
  at: [0.24, 0.32],
  kw: '反光板 补光 反射 金银板 人像',
  note: '金银反光板翻转入场，表面一道高光循环扫过，边缘带柔软白边',
  params: [K.pColor('accent', '金面', '#FFD56A')],
  draw: (s) => {
    const c = s.c
    const e = K.ease.back(s.in(0.4), 1.6)
    const flip = s.still ? 1 : 0.9 + 0.1 * Math.cos(s.t * K.TAU * 0.5)
    c.save()
    K.scaleAt(c, 0, 0, Math.max(0.001, e) * flip, Math.max(0.001, e))
    c.rotate(-0.18 + s.osc(2.8) * 0.04)
    const disc = (): void => K.ell(c, 0, 0, 72, 52, -0.2)
    K.cut(s, disc, { w: 5 })
    disc()
    K.fill(c, K.lg(c, -72, 0, 72, 0, '#F3F5F8', s.col('accent', '#FFD56A'), '#FFFFFF'))
    K.rim(s, disc, 'rgba(60,40,0,0.25)', 2, 4)
    c.save()
    disc()
    c.clip()
    c.strokeStyle = 'rgba(255,255,255,0.7)'
    c.lineWidth = 5
    c.beginPath()
    c.moveTo(-45, -30)
    c.quadraticCurveTo(-10, -12, 44, -28)
    c.stroke()
    c.restore()
    K.glint(s, disc, K.seg(s.ph(2.1, 0.2), 0, 0.5), 78, 16, 0.7, -0.25)
    c.restore()
  }
})

add({
  id: 'pk-shoot-drone',
  name: '航拍无人机',
  box: [230, 160],
  at: [0.5, 0.25],
  kw: '无人机 航拍 螺旋桨 飞行 drone',
  note: '无人机飞入后悬停，四个螺旋桨高速旋转成半透明圆盘，机身轻轻上下浮动',
  params: [K.pColor('accent', '机身色', '#E8ECF4')],
  draw: (s) => {
    const c = s.c
    const e = K.ease.out3(s.in(0.45))
    const t = s.t
    c.save()
    c.globalAlpha *= e
    c.translate((1 - e) * -60, s.osc(1.8) * 4)
    const arms: Array<[number, number]> = [[-72, -32], [72, -32], [-72, 32], [72, 32]]
    for (const [x, y] of arms) {
      c.beginPath()
      c.moveTo(0, 0)
      c.lineTo(x, y)
      K.stroke(c, '#555D69', 5)
      c.save()
      c.translate(x, y)
      c.rotate(t * 18)
      K.ell(c, 0, 0, 28, 6)
      K.fill(c, 'rgba(255,255,255,0.55)')
      K.ell(c, 0, 0, 6, 28)
      K.fill(c, 'rgba(255,255,255,0.35)')
      K.circ(c, 0, 0, 7)
      K.fill(c, '#2B3038')
      c.restore()
    }
    const body = (): void => K.rrc(c, 0, 0, 78, 52, 18)
    K.cut(s, body, { w: 4 })
    body()
    K.fill(c, K.lg(c, 0, -26, 0, 26, '#FFFFFF', s.col('accent', '#E8ECF4'), '#B7C0CE'))
    K.circ(c, 0, 18, 14)
    K.fill(c, '#242832')
    K.circ(c, 0, 18, 8)
    K.fill(c, K.rg(c, -3, 15, 1, 9, '#8CE5FF', '#17304A'))
    c.restore()
  }
})

add({
  id: 'pk-shoot-focus',
  name: '对焦锁定',
  box: [210, 160],
  at: [0.5, 0.32],
  kw: '对焦 自动对焦 焦点 方框 锁定 AF',
  note: '对焦框从大到小锁定主体，四角与中心十字线发绿，锁定瞬间出现 AF LOCK 标签',
  params: [K.pText('text', '标签', 'AF LOCK'), K.pColor('accent', '对焦色', GREEN)],
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', GREEN)
    const u = s.still ? 1 : K.ease.out3(K.seg(s.t, 0.1, 0.72))
    const w = K.lerp(154, 104, u) + s.osc(1.6) * 1.5
    const h = K.lerp(102, 70, u)
    c.save()
    c.globalAlpha *= K.c01(s.in(0.3) * 2)
    c.lineWidth = 5
    c.strokeStyle = '#FFFFFF'
    const corner = (x: number, y: number, sx: number, sy: number): void => {
      c.beginPath()
      c.moveTo(x, y + sy * 24)
      c.lineTo(x, y)
      c.lineTo(x + sx * 24, y)
      c.stroke()
    }
    for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as Array<[number, number]>) corner((sx * w) / 2, (sy * h) / 2, -sx, -sy)
    c.strokeStyle = col
    c.lineWidth = 2.6
    for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as Array<[number, number]>) corner((sx * w) / 2, (sy * h) / 2, -sx, -sy)
    c.beginPath()
    c.moveTo(-14, 0)
    c.lineTo(14, 0)
    c.moveTo(0, -14)
    c.lineTo(0, 14)
    K.stroke(c, col, 2.2)
    c.restore()
    const le = s.still ? 1 : K.ease.back(K.seg(s.t, 0.72, 0.95), 2.4)
    if (le > 0) {
      c.save()
      K.scaleAt(c, 0, 58, le)
      pillLabel(s, 0, 58, 96, 28, col, s.str('text', 'AF LOCK'), 14)
      c.restore()
    }
  }
})

add({
  id: 'pk-shoot-battery',
  name: '电量提醒',
  box: [190, 130],
  at: [0.75, 0.16],
  kw: '电池 电量 充电 相机电池 低电量',
  note: '相机电池电量条从红色低电量充到绿色满格，闪电符号弹出，适合器材测评',
  params: [K.pText('text', '标签', 'BATTERY'), K.pColor('accent', '满电色', GREEN)],
  draw: (s) => {
    const c = s.c
    const e = K.ease.back(s.in(0.35), 1.8)
    const lvl = s.still ? 0.85 : K.ease.io2(K.seg(s.t, 0.35, 1.5))
    const col = lvl > 0.62 ? s.col('accent', GREEN) : lvl > 0.3 ? YELLOW : RED
    c.save()
    K.scaleAt(c, 0, 0, Math.max(0.001, e))
    const bat = (): void => K.rrc(c, 0, 0, 138, 70, 16)
    K.cut(s, bat, { w: 4 })
    bat()
    K.fill(c, '#1D2129')
    K.rr(c, 69, -15, 14, 30, 5)
    K.fill(c, '#1D2129')
    K.rr(c, -58, -22, 116 * lvl, 44, 10)
    K.fill(c, K.lg(c, 0, -22, 0, 22, K.shade(col, 0.25), col))
    K.poly(c, [-2, -20, -19, 4, -6, 4, -14, 24, 16, -6, 2, -6])
    K.fill(c, '#FFFFFF')
    K.text(s, s.str('text', 'BATTERY'), 0, 50, { size: 14, font: K.F.cond, weight: 800, fill: '#FFFFFF', st: [[INK, 5]], sp: 1.3, maxW: 120 })
    c.restore()
  }
})

add({
  id: 'pk-shoot-filter',
  name: '滤镜镜片',
  box: [180, 180],
  at: [0.24, 0.28],
  kw: '滤镜 镜片 ND UV CPL 旋入 镜头',
  note: '圆形滤镜旋转入场，玻璃色彩渐变慢慢转动，外圈刻度带金属高光',
  params: [K.pText('text', '标识', 'ND 8'), K.pColor('accent', '镀膜色', '#7DD3FC')],
  draw: (s) => {
    const c = s.c
    const e = K.ease.back(s.in(0.42), 1.7)
    c.save()
    K.scaleAt(c, 0, 0, Math.max(0.001, e))
    c.rotate((1 - e) * -1.1 + (s.still ? 0.2 : s.t * 0.5))
    const ring = (): void => K.circ(c, 0, 0, 66)
    K.cut(s, ring, { w: 4.5 })
    ring()
    K.fill(c, K.chrome(c, -66, 66))
    K.circ(c, 0, 0, 50)
    K.fill(c, K.rg(c, -16, -20, 2, 52, '#FFFFFF', s.col('accent', '#7DD3FC'), '#7C3AED'))
    c.save()
    K.circ(c, 0, 0, 50)
    c.clip()
    K.glint(s, () => K.circ(c, 0, 0, 50), K.seg(s.ph(2.4, 0.15), 0, 0.5), 70, 18, 0.65, -0.6)
    c.restore()
    c.strokeStyle = 'rgba(20,22,26,0.45)'
    c.lineWidth = 1.4
    for (let i = 0; i < 36; i += 1) {
      const a = (i / 36) * K.TAU
      c.beginPath()
      c.moveTo(Math.cos(a) * 58, Math.sin(a) * 58)
      c.lineTo(Math.cos(a) * 64, Math.sin(a) * 64)
      c.stroke()
    }
    c.restore()
    K.text(s, s.str('text', 'ND 8'), 0, 0, { size: 20, font: K.F.cond, weight: 800, fill: '#FFFFFF', st: [[INK, 5]], maxW: 70 })
  }
})

add({
  id: 'pk-shoot-colorcard',
  name: '色卡',
  box: [190, 150],
  at: [0.22, 0.72],
  kw: '色卡 白平衡 调色 色彩 校色 color checker',
  note: '色卡从旁边滑入后每个色块依次点亮，最后一道柔光扫过卡面',
  params: [K.pText('text', '标签', 'COLOR'), K.pColor('accent', '边框色', '#FFFFFF')],
  draw: (s) => {
    const c = s.c
    const e = K.ease.out3(s.in(0.35))
    c.save()
    c.globalAlpha *= e
    c.translate((1 - e) * -44, 0)
    c.rotate(-0.08)
    const card = (): void => K.rrc(c, 0, 0, 154, 104, 12)
    K.cut(s, card, { w: 4, edge: s.col('accent', '#FFFFFF') })
    card()
    K.fill(c, '#20242C')
    const cols = ['#B75A4A', '#D8A15F', '#E2CF6A', '#5FB56A', '#50A8D8', '#695BD7', '#FFFFFF', '#BFC4CC', '#7F858E', '#3D424A', '#E3445A', '#23B8A7']
    cols.forEach((col, i) => {
      const x = -60 + (i % 6) * 24
      const y = -30 + Math.floor(i / 6) * 34
      const u = s.still ? 1 : K.seg(s.t, 0.35 + i * 0.04, 0.55 + i * 0.04)
      K.rr(c, x - 9, y - 10, 18, 20, 3)
      K.fill(c, K.rgba(col, 0.25 + 0.75 * u))
    })
    K.text(s, s.str('text', 'COLOR'), 0, 40, { size: 12, font: K.F.cond, weight: 800, fill: s.col('accent', '#FFFFFF'), sp: 2, maxW: 90 })
    const scan = s.still ? 0 : K.seg(s.ph(2.3, 0.1), 0, 0.6)
    K.glint(s, card, scan, 80, 18, 0.45)
    c.restore()
  }
})

add({
  id: 'pk-shoot-action',
  name: 'Action喊话',
  box: [240, 160],
  at: [0.5, 0.22],
  kw: 'Action 开拍 扩音喇叭 导演 喊话',
  note: '扩音喇叭从左下抬起喊出 Action!，声波与字牌同步弹出并持续轻微脉冲',
  params: [K.pText('text', '喊话', 'Action!'), K.pColor('accent', '喇叭色', '#FF3B30')],
  draw: (s) => {
    const c = s.c
    const e = K.ease.back(s.in(0.4), 1.7)
    const col = s.col('accent', '#FF3B30')
    c.save()
    K.scaleAt(c, -58, 24, Math.max(0.001, e))
    c.rotate(-0.24 + s.osc(1.6) * 0.04)
    K.poly(c, [-94, 4, -58, -16, -58, 44, -94, 24])
    K.fill(c, K.lg(c, 0, -16, 0, 44, K.shade(col, 0.18), col, K.shade(col, -0.25)))
    K.ell(c, -56, 14, 10, 32)
    K.fill(c, K.shade(col, -0.42))
    K.rr(c, -112, 2, 24, 25, 6)
    K.fill(c, '#2A2E36')
    K.rr(c, -92, 22, 10, 40, 4)
    K.fill(c, '#2A2E36')
    c.restore()
    for (let k = 0; k < 3; k += 1) {
      const u = s.still ? 0.2 + k * 0.18 : (s.t * 0.9 + k / 3) % 1
      c.save()
      c.globalAlpha *= (1 - u) * e
      c.beginPath()
      c.arc(-18, 16, 34 + u * 58, -0.55, 0.55)
      K.stroke(c, YELLOW, 4)
      c.restore()
    }
    const te = s.still ? 1 : K.ease.back(K.seg(s.t, 0.45, 0.75), 2.2)
    if (te > 0) {
      c.save()
      K.scaleAt(c, 50, -24, te * (1 + Math.max(0, s.osc(0.8)) * 0.04))
      K.text(s, s.str('text', 'Action!'), 50, -24, { size: 38, font: K.F.black, weight: 900, fill: YELLOW, st: [[INK, 10], ['#FFFFFF', 4]], sh: ['rgba(0,0,0,0.35)', 8, 4], maxW: 150 })
      c.restore()
    }
  }
})

add({
  id: 'pk-shoot-cut',
  name: 'Cut牌',
  box: [190, 150],
  at: [0.76, 0.24],
  kw: 'Cut 停 停机 导演 牌子 收工',
  note: '红色 Cut 牌从侧面甩出，一条斜杠划过，停机时小红灯熄灭',
  params: [K.pText('text', '文字', 'CUT!'), K.pColor('accent', '牌子色', '#FF3B30')],
  draw: (s) => {
    const c = s.c
    const e = K.ease.back(s.in(0.38), 1.8)
    const col = s.col('accent', '#FF3B30')
    c.save()
    K.scaleAt(c, 0, 8, Math.max(0.001, e))
    c.rotate((1 - e) * 0.7 + s.osc(2.5) * 0.03)
    const sign = (): void => K.rrc(c, 0, 0, 138, 72, 12)
    K.cut(s, sign, { w: 4.5 })
    sign()
    K.fill(c, K.lg(c, 0, -36, 0, 36, K.shade(col, 0.2), col, K.shade(col, -0.22)))
    K.text(s, s.str('text', 'CUT!'), 0, 1, { size: 42, font: K.F.black, weight: 900, fill: '#FFFFFF', st: [[K.shade(col, -0.5), 5]], maxW: 110 })
    const slash = s.still ? 1 : K.ease.out2(K.seg(s.t, 0.55, 0.9))
    c.beginPath()
    c.moveTo(-54, -28)
    c.lineTo(K.lerp(-54, 58, slash), K.lerp(-28, 30, slash))
    K.stroke(c, YELLOW, 7)
    c.restore()
  }
})

add({
  id: 'pk-shoot-bulb',
  name: '布光灯泡',
  box: [175, 190],
  at: [0.23, 0.25],
  kw: '灯泡 布光 灯光 示意 灵感 光线',
  note: '片场灯泡闪两下后亮起，背后放射光线缓慢旋转，下方色温标签弹出',
  params: [K.pText('text', '标签', '5600K'), K.pColor('accent', '灯光色', '#FFD85A')],
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', '#FFD85A')
    const e = K.ease.back(s.in(0.34), 1.7)
    const on = s.still ? 1 : s.t < 0.35 ? 0 : s.t < 0.45 ? 1 : s.t < 0.55 ? 0.15 : K.ease.out2(K.seg(s.t, 0.55, 0.8))
    c.save()
    K.scaleAt(c, 0, -12, Math.max(0.001, e))
    if (on > 0) {
      c.save()
      c.globalAlpha *= on
      K.rays(c, 0, -28, 48, 78, 12, s.t * 0.25, 0.38, 5)
      K.fill(c, K.rgba(col, 0.55))
      K.circ(c, 0, -28, 72)
      K.fill(c, K.rg(c, 0, -28, 20, 72, K.rgba(col, 0.35), K.rgba(col, 0)))
      c.restore()
    }
    const bulb = (): void => {
      c.beginPath()
      c.moveTo(-18, 18)
      c.bezierCurveTo(-22, 4, -42, -4, -42, -31)
      c.arc(0, -31, 42, K.PI, 0)
      c.bezierCurveTo(42, -4, 22, 4, 18, 18)
      c.closePath()
    }
    K.cut(s, bulb, { w: 4.5 })
    bulb()
    K.fill(c, on > 0.2 ? K.rg(c, -8, -40, 3, 60, '#FFFFFF', K.shade(col, 0.35), col) : K.lg(c, 0, -70, 0, 20, '#EDF1F7', '#B8C0CC'))
    K.rr(c, -17, 18, 34, 10, 4)
    K.fill(c, K.chrome(c, 18, 28))
    K.rr(c, -14, 30, 28, 10, 4)
    K.fill(c, K.chrome(c, 30, 40))
    c.restore()
    pillLabel(s, 0, 68, 76, 28, '#262A33', s.str('text', '5600K'), 13)
  }
})

add({
  id: 'pk-shoot-iso',
  name: '曝光参数',
  box: [230, 96],
  at: [0.5, 0.84],
  kw: '曝光参数 ISO 快门 光圈 标签 摄影教学',
  note: '黑色参数条从下方滑入，ISO、快门、光圈三组数值依次翻亮，像相机屏幕 OSD',
  params: [K.pText('text', 'ISO', 'ISO 100'), K.pText('text2', '参数', '1/50  F2.8'), K.pColor('accent', '高亮色', '#FFD23A')],
  draw: (s) => {
    const c = s.c
    const e = K.ease.out3(s.in(0.35))
    c.save()
    c.globalAlpha *= e
    c.translate(0, (1 - e) * 28)
    const bar = (): void => K.rrc(c, 0, 0, 210, 54, 14)
    K.cut(s, bar, { w: 3.5 })
    bar()
    K.fill(c, K.lg(c, 0, -27, 0, 27, 'rgba(33,36,44,0.96)', 'rgba(9,10,14,0.96)'))
    const acc = s.col('accent', '#FFD23A')
    K.text(s, s.str('text', 'ISO 100'), -58, 0.5, { size: 18, font: K.F.mono, weight: 800, fill: acc, maxW: 86 })
    K.text(s, s.str('text2', '1/50  F2.8'), 48, 0.5, { size: 17, font: K.F.mono, weight: 800, fill: '#FFFFFF', maxW: 112 })
    const scan = s.still ? 1 : K.seg(s.ph(2, 0.1), 0, 0.45)
    K.glint(s, bar, scan, 114, 14, 0.5)
    c.restore()
  }
})

add({
  id: 'pk-shoot-filmstrip',
  name: '胶片齿孔',
  box: [240, 130],
  at: [0.5, 0.18],
  kw: '胶片 齿孔 胶卷 复古 电影 film',
  note: '胶片条从左往右抽出，齿孔和画格依次出现，随后像真实胶片一样轻微波动',
  params: [K.pColor('accent', '画格色', '#FFB35A')],
  draw: (s) => {
    const c = s.c
    const u = s.still ? 1 : K.ease.out3(s.in(0.8, 0.1))
    c.save()
    c.rotate(-0.08 + s.osc(2.8) * 0.015)
    filmStrip(s, 0, 0, 220, 72, u, s.col('accent', '#FFB35A'))
    c.restore()
  }
})

add({
  id: 'pk-shoot-selfie',
  name: '自拍杆',
  box: [210, 190],
  at: [0.26, 0.55],
  kw: '自拍杆 自拍 手机 vlog 点赞 相机',
  note: '自拍杆从下方伸出，手机屏幕里出现点赞相机图标，杆头随手持动作轻微晃动',
  params: [K.pText('text', '小字', 'LIKE'), K.pColor('accent', '手机色', '#2F6BFF')],
  draw: (s) => {
    const c = s.c
    const e = K.ease.out3(s.in(0.45))
    c.save()
    c.translate((1 - e) * -30, (1 - e) * 60)
    c.rotate(0.35 + s.osc(2.1) * 0.04)
    c.beginPath()
    c.moveTo(-40, 92)
    c.lineTo(30, -10)
    K.stroke(c, '#E8EDF5', 9)
    c.beginPath()
    c.moveTo(-40, 92)
    c.lineTo(30, -10)
    K.stroke(c, '#596270', 4)
    K.rr(c, -54, 82, 28, 28, 8)
    K.fill(c, '#252A32')
    c.save()
    c.translate(34, -24)
    c.rotate(-0.22)
    const phone = (): void => K.rr(c, -34, -58, 68, 116, 14)
    K.cut(s, phone, { w: 4 })
    phone()
    K.fill(c, K.lg(c, 0, -58, 0, 58, K.shade(s.col('accent', '#2F6BFF'), 0.2), s.col('accent', '#2F6BFF'), '#11131A'))
    cameraBody(s, 0, -10, 48, 30, '#F7F8FB', 10)
    K.text(s, s.str('text', 'LIKE'), 0, 36, { size: 15, font: K.F.cond, weight: 800, fill: '#FFFFFF', sp: 1.2, maxW: 54 })
    c.restore()
    c.restore()
  }
})

// ── 升级版器材（三脚架 / 防风麦 / 云台 / 取景 / 拍立得 / 闪光灯 / 焦距环）──────────

const METAL0 = '#5B6372'

/** 金属管（竖直，x 中心，y0 → y1） */
function tube(c: CanvasRenderingContext2D, x: number, y0: number, y1: number, w: number, col = METAL0): void {
  K.rr(c, x - w / 2, Math.min(y0, y1), w, Math.abs(y1 - y0), w / 2)
  K.fill(c, K.lg(c, x - w / 2, 0, x + w / 2, 0, K.shade(col, -0.35), K.shade(col, 0.45), col, K.shade(col, -0.4)))
}

/** 小摄像机侧影（带红色 tally 灯），原点在机身底部中心 */
function camcorder(s: K.S, tally: boolean, col = '#2F3542'): void {
  const c = s.c
  const body = (): void => {
    K.rr(c, -38, -44, 66, 40, 9)
    K.rrSub(c, 26, -38, 22, 28, 6)
    K.rrSub(c, -30, -54, 30, 12, 4)
  }
  K.cut(s, body, { w: 4 })
  body()
  K.fill(c, K.lg(c, 0, -54, 0, -4, K.shade(col, 0.3), col, K.shade(col, -0.3)))
  K.gloss(s, body, -54, -30, 0.3)
  K.rr(c, 44, -36, 10, 24, 3)
  K.fill(c, K.lg(c, 44, 0, 54, 0, '#1A1E26', '#5D6676'))
  K.circ(c, 52, -24, 5)
  K.fill(c, K.rg(c, 51, -25, 0.5, 5, '#9FDFFF', '#1F3A5A'))
  K.rr(c, -32, -36, 26, 18, 3)
  K.fill(c, '#0E1117')
  K.rr(c, -30, -34, 22, 14, 2)
  K.fill(c, K.lg(c, 0, -34, 0, -20, '#4AA8FF', '#1B3E6E'))
  if (tally) {
    c.save()
    K.glow(s, 'rgba(255,45,45,0.9)', 8)
    K.circ(c, -24, -48, 3.4)
    K.fill(c, RED)
    c.restore()
  } else {
    K.circ(c, -24, -48, 3.4)
    K.fill(c, '#5A2020')
  }
}

add({
  id: 'pk-shoot-tripod',
  name: '三脚架',
  box: [150, 210],
  // 内容从云台上的摄像机一直到底部标签，中心偏下；缩略图按这个中心摆
  thumbCy: 23,
  at: [0.82, 0.62],
  kw: '三脚架 脚架 机位 摄像机 架机位 稳定 拍摄 片场 就位',
  note: '三脚架腿一节一节伸出来撑开站稳，云台上的摄像机左右摇一下镜头，红色 tally 灯开始闪，底下胶囊标签「机位就绪」',
  params: [K.pText('text', '标签', '机位就绪'), K.pColor('accent', '机身色', '#2F3542')],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', '#2F3542')
    const ext = s.still ? 1 : K.ease.out3(K.seg(t, 0.05, 0.7))
    const spread = s.still ? 1 : K.ease.back(K.seg(t, 0.4, 0.8), 2)
    const pan = s.still ? 0 : Math.sin(K.seg(t, 0.95, 2.2) * K.TAU) * 0.12
    const tally = s.still || (t > 1 && Math.floor(t * 2.2) % 2 === 0)
    const hy = -24
    const leg = (a: number, back: boolean): void => {
      c.save()
      c.translate(0, hy + 8)
      c.rotate(a * spread)
      const L1 = 50
      const L2 = 46 * ext
      tube(c, 0, 0, L1, back ? 7 : 9, back ? K.shade(METAL0, -0.25) : METAL0)
      K.rr(c, back ? -4.5 : -5.5, L1 - 4, back ? 9 : 11, 8, 2)
      K.fill(c, '#14171D')
      tube(c, 0, L1, L1 + L2, back ? 5 : 6.5, back ? K.shade('#8A93A3', -0.25) : '#8A93A3')
      K.rr(c, -4, L1 + L2 - 2, 8, 7, 3)
      K.fill(c, '#14171D')
      c.restore()
    }
    leg(0, true)
    leg(0.42, false)
    leg(-0.42, false)
    K.rr(c, -14, hy, 28, 14, 4)
    K.fill(c, K.lg(c, 0, hy, 0, hy + 14, '#4B5360', '#1E2229'))
    c.beginPath()
    c.moveTo(14, hy + 6)
    c.lineTo(52, hy + 24)
    K.stroke(c, '#1E2229', 5)
    K.circ(c, 52, hy + 24, 4)
    K.fill(c, '#3A404C')
    c.save()
    K.rotAt(c, 0, hy, pan)
    c.translate(-6, hy)
    camcorder(s, tally, col)
    c.restore()
    const le = s.still ? 1 : K.ease.back(K.seg(t, 0.8, 1.1), 2)
    if (le > 0) {
      c.save()
      K.scaleAt(c, 0, 112, Math.max(0.001, le))
      pillLabel(s, 0, 112, 100, 26, tally ? RED : '#3A404C', s.str('text', '机位就绪'), 13)
      c.restore()
    }
  }
})

add({
  id: 'pk-shoot-micwind',
  name: '防风麦',
  box: [240, 180],
  at: [0.24, 0.24],
  kw: '防风麦 毛毛麦 防风罩 枪麦 收音 录音 挑杆 采访 声音',
  note: '挑杆上的毛毛防风罩被风吹得绒毛一层层翻动，风线从左往右掠过，下方电平表随声音跳动、峰值红格偶尔亮',
  params: [K.pText('text', '标签', 'AUDIO'), K.pColor('accent', '毛色', '#8C8F98')],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', '#8C8F98')
    const e = s.still ? 1 : K.ease.back(s.in(0.4), 1.6)
    const tt = s.still ? 0.7 : t
    c.save()
    K.scaleAt(c, 0, 0, Math.max(0.001, e))
    c.translate(0, -12 + Math.sin(tt * 1.4) * 2)
    // 挑杆：从麦尾斜着往右下伸
    c.beginPath()
    c.moveTo(62, 0)
    c.lineTo(112, 34)
    K.stroke(c, '#FFFFFF', 12)
    K.stroke(c, '#4A525F', 7)
    // 麦克风尾和减震圈
    const tail = (): void => K.rr(c, 36, -10, 32, 20, 6)
    K.cut(s, tail, { w: 3 })
    tail()
    K.fill(c, K.lg(c, 0, -10, 0, 10, '#4B5360', '#14171D'))
    const mount = (): void => K.rr(c, 34, -20, 11, 40, 4)
    K.cut(s, mount, { w: 2.5 })
    mount()
    K.fill(c, '#1E2229')
    // 防风毛罩：圆头胶囊形，表面和边缘都是往右下飘的细绒
    const cx = -20
    const L = 58
    const R = 29
    const fur = (): void => {
      const pts: K.Pt[] = []
      for (let i = 0; i < 56; i += 1) {
        const a = (i / 56) * K.TAU - Math.PI / 2 + 0.01
        const end = Math.cos(a) >= 0 ? cx + (L - R) : cx - (L - R)
        const jag = i % 2 ? 1.035 : 0.99
        pts.push([end + Math.cos(a) * R * jag, Math.sin(a) * R * jag])
      }
      K.smoothClosed(c, pts)
    }
    K.cut(s, fur, { w: 3.5 })
    fur()
    K.fill(c, K.lg(c, 0, -R, 0, R, K.shade(col, 0.3), col, K.shade(col, -0.45)))
    c.lineCap = 'round'
    for (let i = 0; i < 300; i += 1) {
      const a = K.rnd(i, 1) * K.TAU
      const q = Math.sqrt(K.rnd(i, 2))
      const bx = cx + (K.rnd(i, 3) * 2 - 1) * (L - R)
      const x = bx + Math.cos(a) * R * q
      const y = Math.sin(a) * R * q
      const dir = 0.45 + (K.rnd(i, 4) - 0.5) * 1.1 + Math.sin(tt * 7 + i * 0.37) * 0.2
      const len = 5 + K.rnd(i, 5) * 7
      const tone = 0.35 - ((y + R) / (R * 2)) * 0.6 + (K.rnd(i, 6) - 0.5) * 0.5
      c.beginPath()
      c.moveTo(x, y)
      c.quadraticCurveTo(x + Math.cos(dir - 0.5) * len * 0.55, y + Math.sin(dir - 0.5) * len * 0.55, x + Math.cos(dir) * len, y + Math.sin(dir) * len)
      K.stroke(c, K.shade(col, Math.max(-0.5, Math.min(0.7, tone))), 1.3)
    }
    c.restore()
    // 风线
    if (!s.still) {
      for (let i = 0; i < 4; i += 1) {
        const u = (t * 0.9 + i * 0.27) % 1
        const y = -60 + i * 22
        const x = K.lerp(-130, 110, u)
        c.save()
        c.globalAlpha *= Math.sin(u * K.PI) * 0.8
        c.beginPath()
        c.moveTo(x - 36, y)
        c.quadraticCurveTo(x - 10, y - 6, x, y + 2)
        K.stroke(c, '#FFFFFF', 2.4)
        c.restore()
      }
    }
    // 电平表
    const panel = (): void => K.rrc(c, 0, 60, 170, 30, 8)
    K.cut(s, panel, { w: 3 })
    panel()
    K.fill(c, '#14171D')
    K.text(s, s.str('text', 'AUDIO'), -64, 61, { size: 10, font: K.F.mono, weight: 700, fill: '#9AA3B2', maxW: 36 })
    const lvl = s.still ? 0.72 : 0.45 + 0.35 * Math.abs(Math.sin(t * 5.3) * Math.sin(t * 2.1 + 1)) + 0.15 * K.noise(t * 8, 4)
    for (let i = 0; i < 16; i += 1) {
      const on = i / 16 < lvl
      const cc = i >= 14 ? RED : i >= 11 ? YELLOW : GREEN
      K.rr(c, -40 + i * 7.6, 53, 5.4, 14, 1.5)
      K.fill(c, on ? cc : K.rgba(cc, 0.16))
    }
  }
})

add({
  id: 'pk-shoot-gimbal',
  name: '稳定云台',
  box: [200, 230],
  at: [0.78, 0.5],
  kw: '稳定器 云台 手持云台 防抖 运镜 手机拍摄 vlog 增稳',
  note: '手柄被手抖得晃来晃去，三轴电机臂跟着反向补偿，顶上的手机始终保持水平；屏幕里的水平仪居中变绿，下方「防抖 ON」',
  params: [K.pText('text', '标签', '防抖 ON'), K.pColor('accent', '机身色', '#2B2F38')],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', '#2B2F38')
    const e = s.still ? 1 : K.ease.back(s.in(0.4), 1.6)
    const shake = s.still ? 0 : K.noise(t * 3.2, 1) * 0.22
    const sx = s.still ? 0 : K.noise(t * 2.6, 5) * 8
    c.save()
    K.scaleAt(c, 0, 80, Math.max(0.001, e))
    // 手机（不受抖动）
    const py = -64
    const phone = (): void => K.rrc(c, 0, py, 120, 58, 10)
    K.cut(s, phone, { w: 4 })
    phone()
    K.fill(c, '#0F1116')
    K.rrc(c, 0, py, 110, 48, 6)
    K.fill(c, K.lg(c, 0, py - 24, 0, py + 24, '#5AA9E6', '#BFE3FF', '#7FBF7A'))
    c.beginPath()
    c.moveTo(-55, py + 8)
    c.lineTo(-20, py - 4)
    c.lineTo(0, py + 4)
    c.lineTo(30, py - 10)
    c.lineTo(55, py + 6)
    c.lineTo(55, py + 24)
    c.lineTo(-55, py + 24)
    c.closePath()
    K.fill(c, K.rgba('#3F7D4A', 0.85))
    const level = Math.abs(shake) < 0.06 || s.still
    c.beginPath()
    c.moveTo(-30, py)
    c.lineTo(30, py)
    K.stroke(c, level ? GREEN : '#FFFFFF', 2)
    K.circ(c, 0, py, 6)
    K.stroke(c, level ? GREEN : '#FFFFFF', 1.6)
    // 手柄（抖）
    c.save()
    c.translate(sx, 0)
    K.rotAt(c, 0, 70, shake)
    // 电机臂：从手柄顶到手机，反向补偿
    c.beginPath()
    c.moveTo(0, 0)
    c.lineTo(0, -16)
    c.lineTo(44, -16)
    c.lineTo(44, py + 6)
    K.stroke(c, '#FFFFFF', 13)
    c.beginPath()
    c.moveTo(0, 0)
    c.lineTo(0, -16)
    c.lineTo(44, -16)
    c.lineTo(44, py + 6)
    K.stroke(c, col, 8)
    for (const [x, y] of [[0, -4], [44, -16], [44, py + 10]] as const) {
      K.circ(c, x, y, 9)
      K.fill(c, K.lg(c, x - 9, y - 9, x + 9, y + 9, '#6B7384', col))
      K.circ(c, x, y, 3.5)
      K.fill(c, '#9AA3B2')
    }
    const handle = (): void => K.rr(c, -15, 4, 30, 82, 13)
    K.cut(s, handle, { w: 4 })
    handle()
    K.fill(c, K.lg(c, -15, 0, 15, 0, K.shade(col, -0.3), K.shade(col, 0.35), col))
    K.circ(c, 0, 26, 7)
    K.fill(c, '#4A505E')
    K.circ(c, 0, 26, 3)
    K.fill(c, '#9AA3B2')
    K.rrc(c, 0, 44, 10, 6, 3)
    K.fill(c, RED)
    for (let i = 0; i < 5; i += 1) {
      K.rr(c, -11, 56 + i * 5, 22, 2.2, 1)
      K.fill(c, K.rgba('#000000', 0.35))
    }
    c.restore()
    c.restore()
    if (!s.still) {
      for (const d of [-1, 1]) {
        c.save()
        c.globalAlpha *= 0.5 + 0.5 * Math.abs(shake) * 4
        K.speedLines(c, d * 30 + sx, 60, 10, 8, 2, '#FFFFFF', 2)
        c.restore()
      }
    }
    pillLabel(s, 0, 104, 92, 26, level ? GREEN : '#3A404C', s.str('text', '防抖 ON'), 13)
  }
})

add({
  id: 'pk-shoot-viewfinder',
  name: '取景框',
  box: [260, 170],
  at: [0.5, 0.5],
  kw: '取景框 取景器 录制界面 REC 九宫格 对焦框 时间码 相机界面 拍摄中',
  note: '四个白色取景角从中心向外弹开定位，九宫格虚线淡入，左上 REC 红点闪烁、时间码一帧帧跳，右上电量格，中间对焦框收缩锁定变绿',
  params: [K.pText('text', '左上', 'REC'), K.pText('text2', '右下', '4K 60P'), K.pColor('accent', '锁定色', GREEN)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', GREEN)
    const e = s.still ? 1 : K.ease.back(s.in(0.45), 1.8)
    const W = 118 * e
    const H = 74 * e
    const L = 22
    c.save()
    K.shadow(s, 'rgba(0,0,0,0.5)', 6, 1)
    for (const [dx, dy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) {
      c.beginPath()
      c.moveTo(dx * W, dy * (H - L))
      c.lineTo(dx * W, dy * H)
      c.lineTo(dx * (W - L), dy * H)
      K.stroke(c, '#FFFFFF', 4.5, 'square')
    }
    c.restore()
    const ga = s.still ? 1 : K.seg(t, 0.35, 0.8)
    if (ga > 0) {
      c.save()
      c.globalAlpha *= ga * 0.55
      c.setLineDash([4, 5])
      for (const k of [-1, 1]) {
        c.beginPath()
        c.moveTo(k * W / 3, -H + 6)
        c.lineTo(k * W / 3, H - 6)
        c.moveTo(-W + 6, k * H / 3)
        c.lineTo(W - 6, k * H / 3)
        K.stroke(c, '#FFFFFF', 1.3)
      }
      c.restore()
    }
    if (e > 0.9) {
      const blink = s.still || Math.floor(t * 2) % 2 === 0
      c.save()
      K.glow(s, 'rgba(255,45,45,0.9)', 6)
      K.circ(c, -W + 16, -H + 16, 5)
      K.fill(c, blink ? RED : '#6A1E1E')
      c.restore()
      K.text(s, s.str('text', 'REC'), -W + 38, -H + 16.5, { size: 12, font: K.F.mono, weight: 800, fill: '#FFFFFF', sh: ['rgba(0,0,0,0.6)', 3], maxW: 34 })
      const ft = s.still ? 754 : Math.floor(t * 30) + 30 * 12
      const sec = Math.floor(ft / 30)
      const tc = `00:${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}:${String(ft % 30).padStart(2, '0')}`
      K.text(s, tc, 0, -H + 16.5, { size: 12, font: K.F.mono, weight: 700, fill: '#FFFFFF', sh: ['rgba(0,0,0,0.6)', 3], maxW: 90 })
      K.rr(c, W - 36, -H + 10, 22, 12, 2.5)
      K.stroke(c, '#FFFFFF', 1.6)
      K.rr(c, W - 13.5, -H + 13.5, 2.5, 5, 1)
      K.fill(c, '#FFFFFF')
      for (let i = 0; i < 3; i += 1) {
        K.rr(c, W - 33.5 + i * 6, -H + 12.5, 4.6, 7, 1)
        K.fill(c, '#FFFFFF')
      }
      K.text(s, s.str('text2', '4K 60P'), W - 28, H - 14, { size: 11, font: K.F.mono, weight: 800, fill: '#FFFFFF', sh: ['rgba(0,0,0,0.6)', 3], maxW: 60 })
      K.text(s, 'F2.8  1/120  ISO400', -W + 54, H - 14, { size: 9, font: K.F.mono, weight: 700, fill: K.rgba('#FFFFFF', 0.85), sh: ['rgba(0,0,0,0.6)', 3], maxW: 100 })
    }
    const fu = s.still ? 1 : K.ease.out3(K.seg(t, 0.6, 1.1))
    if (fu > 0) {
      const lock = fu >= 1
      const pulse = lock && !s.still ? Math.sin(K.seg(t, 1.1, 1.35) * K.PI) * 4 : 0
      const r = K.lerp(54, 24, fu) + pulse
      const cc = lock ? col : '#FFFFFF'
      c.save()
      K.shadow(s, 'rgba(0,0,0,0.5)', 5, 1)
      for (const [dx, dy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) {
        c.beginPath()
        c.moveTo(dx * r, dy * (r - 8))
        c.lineTo(dx * r, dy * r)
        c.lineTo(dx * (r - 8), dy * r)
        K.stroke(c, cc, 2.6, 'square')
      }
      c.restore()
      K.circ(c, 0, 0, 2)
      K.fill(c, cc)
    }
  }
})

add({
  id: 'pk-shoot-polaroidout',
  name: '吐出相片',
  box: [210, 260],
  at: [0.76, 0.42],
  kw: '拍立得 吐出相片 相片 即时成像 显影 照片 回忆 咔嚓 polaroid',
  note: '奶白拍立得「咔」地按下快门、闪光一亮，相纸从出片口一点点吐出来，画面从深褐色慢慢显影成蓝天、太阳与山的小风景，最后相纸轻轻晃一下',
  params: [K.pText('text', '相纸字', 'memories'), K.pColor('accent', '机身色', '#F4EFE6')],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', '#F4EFE6')
    const e = s.still ? 1 : K.ease.back(s.in(0.35), 1.6)
    const shot = 0.45
    const out = s.still ? 1 : K.ease.io2(K.seg(t, 0.6, 1.5))
    const dev = s.still ? 1 : K.ease.io2(K.seg(t, 1.3, 2.4))
    const cy = -60
    c.save()
    K.scaleAt(c, 0, cy, Math.max(0.001, e))
    // 相片（在机身后面先画）
    const py = cy + 32 + out * 96
    c.save()
    K.rotAt(c, 0, cy + 32, s.still ? 0.04 : Math.sin(K.seg(t, 1.5, 2.3) * K.TAU) * 0.05 * (1 - K.seg(t, 1.5, 2.3)))
    c.beginPath()
    c.rect(-80, cy + 30, 160, 240)
    c.clip()
    const card = (): void => K.rrc(c, 0, py - 46, 92, 104, 3)
    K.cut(s, card, { w: 2, blur: 6, oy: 3, edge: '#FFFFFF' })
    card()
    K.fill(c, '#FBFAF6')
    const img = (): void => K.rr(c, -38, py - 92, 76, 74, 1)
    img()
    K.fill(c, '#3A2A22')
    c.save()
    img()
    c.clip()
    c.globalAlpha *= dev
    c.fillStyle = K.lg(c, 0, py - 92, 0, py - 18, '#6EC3FF', '#FFE4B8')
    c.fillRect(-38, py - 92, 76, 74)
    K.circ(c, 14, py - 66, 9)
    K.fill(c, '#FFD23A')
    K.poly(c, [-38, py - 32, -14, py - 60, 6, py - 38, 20, py - 52, 38, py - 30, 38, py - 18, -38, py - 18])
    K.fill(c, '#4E8F5A')
    c.restore()
    K.text(s, s.str('text', 'memories'), 0, py - 6, { size: 12, font: K.F.hand, weight: 700, fill: '#5A4A40', maxW: 80 })
    c.restore()
    c.restore()
    // 机身
    c.save()
    K.scaleAt(c, 0, cy, Math.max(0.001, e))
    const body = (): void => K.rrc(c, 0, cy, 150, 104, 20)
    K.cut(s, body, { w: 5 })
    body()
    K.fill(c, K.lg(c, 0, cy - 52, 0, cy + 52, '#FFFFFF', col, K.shade(col, -0.12)))
    K.gloss(s, body, cy - 52, cy - 10, 0.4)
    const rainbow = ['#FF5A5A', '#FF9F2A', '#FFD23A', '#34C759', '#5AC8FA']
    c.save()
    body()
    c.clip()
    rainbow.forEach((cc, i) => {
      c.fillStyle = cc
      c.fillRect(-75, cy - 18 + i * 5, 150, 5)
    })
    c.restore()
    K.circ(c, 0, cy + 4, 32)
    K.fill(c, K.lg(c, 0, cy - 28, 0, cy + 36, '#F2F2F2', '#BFC4CC'))
    K.circ(c, 0, cy + 4, 24)
    K.fill(c, '#1A1D24')
    K.circ(c, 0, cy + 4, 16)
    K.fill(c, K.rg(c, -5, cy - 2, 1, 16, '#9FDFFF', '#1F3A5A', '#0A0D15'))
    K.circ(c, -6, cy - 3, 4)
    K.fill(c, 'rgba(255,255,255,0.8)')
    const flashOn = !s.still && t > shot && t < shot + 0.18
    c.save()
    if (flashOn) K.glow(s, 'rgba(255,255,255,1)', 18)
    K.rrc(c, 46, cy - 32, 30, 16, 4)
    K.fill(c, flashOn ? '#FFFFFF' : K.lg(c, 0, cy - 40, 0, cy - 24, '#E8EEF5', '#9AA6B4'))
    c.restore()
    const press = !s.still && t > shot - 0.1 && t < shot + 0.1 ? 3 : 0
    K.circ(c, -52, cy - 54 + press, 8)
    K.fill(c, RED)
    K.rrc(c, -46, cy - 30, 16, 12, 3)
    K.fill(c, '#1A1D24')
    K.rrc(c, 0, cy + 46, 110, 6, 3)
    K.fill(c, '#2A2D33')
    c.restore()
    if (!s.still && t > shot && t < shot + 0.4) {
      c.save()
      c.globalAlpha *= 1 - K.seg(t, shot, shot + 0.4)
      K.burst(c, 46, cy - 32, 60, 26, 12, 0, 0.1, 3)
      K.fill(c, K.rg(c, 46, cy - 32, 4, 60, '#FFFFFF', 'rgba(255,255,255,0)'))
      c.restore()
    }
  }
})

add({
  id: 'pk-shoot-flash',
  name: '闪光灯',
  box: [220, 230],
  at: [0.24, 0.3],
  kw: '闪光灯 机顶闪 补光 闪一下 拍照 快门 打闪 摄影',
  note: '机顶闪光灯的充电指示灯由红变绿，「啪」地打一次闪：菲涅尔灯面全白、强光放射 + 镜头光晕横向拉开，然后重新充电循环',
  params: [K.pText('text', '标签', 'READY'), K.pColor('accent', '机身色', '#22262E')],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', '#22262E')
    const P = 1.8
    const ph = s.still ? 0.02 : ((t - 0.5) % P + P) % P
    const fired = !s.still && t >= 0.5
    const f = s.still ? 0.35 : fired && ph < 0.4 ? 1 - ph / 0.4 : 0
    const charge = s.still ? 1 : fired ? K.c01(ph / 1.4) : K.c01(t / 0.5)
    const e = s.still ? 1 : K.ease.back(s.in(0.35), 1.6)
    c.save()
    K.scaleAt(c, 0, 90, Math.max(0.001, e))
    c.translate(0, 10)
    // 机身
    const body = (): void => K.rr(c, -32, -6, 64, 82, 10)
    K.cut(s, body, { w: 4 })
    body()
    K.fill(c, K.lg(c, -32, 0, 32, 0, K.shade(col, -0.2), K.shade(col, 0.35), col))
    K.rr(c, -22, 6, 44, 30, 4)
    K.fill(c, '#0C0E12')
    K.text(s, '1/1', -8, 15, { size: 9, font: K.F.mono, weight: 700, fill: '#7FD8FF', maxW: 20 })
    K.text(s, 'TTL', 10, 15, { size: 8, font: K.F.mono, weight: 700, fill: '#7FD8FF', maxW: 20 })
    K.rr(c, -16, 24, 32 * charge, 5, 2)
    K.fill(c, charge >= 1 ? GREEN : ORANGE)
    const ready = charge >= 1
    c.save()
    if (ready) K.glow(s, 'rgba(52,199,89,0.9)', 6)
    K.circ(c, 0, 52, 6)
    K.fill(c, ready ? GREEN : RED)
    c.restore()
    K.rr(c, -26, 76, 52, 10, 2)
    K.fill(c, K.chrome(c, 76, 86))
    // 颈
    K.rr(c, -18, -18, 36, 14, 3)
    K.fill(c, '#14171D')
    // 灯头
    const head = (): void => K.rrc(c, 0, -42, 104, 50, 10)
    K.cut(s, head, { w: 4 })
    head()
    K.fill(c, K.lg(c, 0, -67, 0, -17, K.shade(col, 0.35), col, K.shade(col, -0.25)))
    const lens = (): void => K.rrc(c, 0, -42, 88, 36, 5)
    lens()
    K.fill(c, f > 0 ? '#FFFFFF' : K.lg(c, 0, -60, 0, -24, '#F4F7FA', '#B8C2CE'))
    c.save()
    lens()
    c.clip()
    for (let i = -5; i <= 5; i += 1) {
      c.beginPath()
      c.moveTo(i * 8, -60)
      c.lineTo(i * 8, -24)
      K.stroke(c, K.rgba('#7A8696', f > 0 ? 0.15 : 0.45), 1.2)
    }
    c.restore()
    c.restore()
    if (f > 0) {
      c.save()
      c.globalAlpha *= f
      c.translate(0, -32)
      K.rays(c, 0, 0, 40, 130, 16, 0.1, 0.35, 5)
      K.fill(c, K.rg(c, 0, 0, 20, 130, 'rgba(255,255,255,0.95)', 'rgba(255,248,220,0.4)', 'rgba(255,255,255,0)'))
      K.ell(c, 0, 0, 130, 6)
      K.fill(c, K.lg(c, -130, 0, 130, 0, 'rgba(120,200,255,0)', 'rgba(200,235,255,0.9)', 'rgba(120,200,255,0)'))
      K.circ(c, 0, 0, 46)
      K.fill(c, K.rg(c, 0, 0, 0, 46, '#FFFFFF', 'rgba(255,255,255,0)'))
      for (const [d, r] of [[0.5, 8], [0.85, 5], [1.2, 11]] as const) {
        K.circ(c, -d * 60, d * 40, r)
        K.stroke(c, 'rgba(160,220,255,0.6)', 1.6)
      }
      c.restore()
    }
    c.save()
    c.translate(0, 120)
    pillLabel(s, 0, 0, 80, 24, ready ? GREEN : '#3A404C', ready ? s.str('text', 'READY') : 'CHARGE', 12)
    c.restore()
  }
})

add({
  id: 'pk-shoot-zoomring',
  name: '焦距环',
  box: [260, 160],
  at: [0.5, 0.78],
  kw: '焦距环 变焦 镜头 焦段 mm 24-70 推镜头 拉镜头 zoom',
  note: '侧面的变焦镜头，橡胶防滑纹的变焦环来回转动、刻度 24-35-50-70 跟着滑过指示点，镜筒随焦段伸缩，上方读数「50mm」实时变化',
  params: [K.pColor('accent', '指示色', RED)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', RED)
    const marks = [24, 35, 50, 70]
    const u = s.still ? 0.5 : 0.5 - 0.5 * Math.cos(K.seg(t, 0.3, 3.3) * K.TAU)
    const fl = Math.round(K.lerp(24, 70, u))
    const ext = u * 26
    const e = s.still ? 1 : K.ease.out3(s.in(0.4))
    c.save()
    c.translate((1 - e) * -60, 12)
    c.globalAlpha *= K.c01(e * 2)
    // 卡口 / 机身边
    K.rr(c, -122, -40, 18, 80, 4)
    K.fill(c, K.lg(c, 0, -40, 0, 40, '#3A404C', '#14171D'))
    K.rr(c, -106, -34, 8, 68, 2)
    K.fill(c, K.chrome(c, -34, 34))
    // 镜筒
    const barrel = (): void => K.rr(c, -98, -34, 150, 68, 6)
    K.cut(s, barrel, { w: 4 })
    barrel()
    K.fill(c, K.lg(c, 0, -34, 0, 34, '#2A2F3A', '#5B6372', '#1A1D24'))
    // 伸出的内筒
    K.rr(c, 52, -28, 14 + ext, 56, 4)
    K.fill(c, K.lg(c, 0, -28, 0, 28, '#2A2F3A', '#6B7384', '#1A1D24'))
    K.rr(c, 62 + ext, -32, 10, 64, 3)
    K.fill(c, K.lg(c, 0, -32, 0, 32, '#14171D', '#3A404C', '#14171D'))
    K.rr(c, 64 + ext, -32, 3, 64, 1)
    K.fill(c, col)
    // 变焦环（防滑纹随转动移动）
    const ring = (): void => K.rr(c, -50, -36, 74, 72, 5)
    ring()
    K.fill(c, K.lg(c, 0, -36, 0, 36, '#14171D', '#3A3F48', '#0C0E12'))
    c.save()
    ring()
    c.clip()
    const off = (u * 60) % 6
    for (let y = -40; y < 40; y += 6) {
      const yy = y + off
      K.rr(c, -50, yy, 74, 3, 1)
      K.fill(c, K.rgba('#000000', 0.45))
      K.rr(c, -50, yy + 3, 74, 1, 0)
      K.fill(c, K.rgba('#FFFFFF', 0.08))
    }
    K.gloss(s, ring, -36, -10, 0.12)
    c.restore()
    // 刻度带
    K.rr(c, -94, -30, 40, 60, 2)
    K.fill(c, '#1E2229')
    c.save()
    K.rr(c, -94, -30, 40, 60, 2)
    c.clip()
    marks.forEach((m, i) => {
      const y = (i / 3 - u) * 60
      K.text(s, String(m), -74, y, { size: 13, font: K.F.mono, weight: 800, fill: m === fl ? '#FFFFFF' : '#9AA3B2', maxW: 30 })
    })
    c.restore()
    K.poly(c, [-100, -4, -100, 4, -95, 0])
    K.fill(c, col)
    K.text(s, '24-70mm F2.8', 0, 46, { size: 9, font: K.F.mono, weight: 700, fill: '#9AA3B2', maxW: 120 })
    c.restore()
    // 读数
    const tag = (): void => K.rrc(c, -12, -54, 92, 30, 8)
    K.cut(s, tag, { w: 3 })
    tag()
    K.fill(c, '#0F1116')
    K.text(s, `${fl}mm`, -12, -53, { size: 18, font: K.F.mono, weight: 800, fill: '#FFFFFF', maxW: 80 })
    K.poly(c, [-18, -39, -6, -39, -12, -32])
    K.fill(c, '#0F1116')
  }
})

// ── 静态 ─────────────────────────────────────────────────────────────

add({
  id: 'pk-shoot-filmcan',
  name: '胶卷盒',
  still: true,
  box: [170, 150],
  at: [0.78, 0.25],
  kw: '胶卷 35mm 胶卷盒 胶片 复古 静物',
  note: '复古 35mm 胶卷暗盒，金属盖与彩色标签清晰可见，适合胶片教程角落装饰',
  params: [K.pText('text', '标签', '35mm'), K.pColor('accent', '标签色', ORANGE)],
  draw: (s) => {
    const c = s.c
    c.rotate(-0.12)
    const can = (): void => K.rrc(c, 0, 0, 92, 112, 15)
    K.cut(s, can, { w: 5 })
    can()
    K.fill(c, K.lg(c, -46, 0, 46, 0, '#4A4F58', '#15181F', '#3A404A'))
    K.rr(c, -48, -62, 96, 18, 8)
    K.fill(c, K.chrome(c, -62, -44))
    K.rr(c, -34, -26, 68, 54, 6)
    K.fill(c, K.lg(c, 0, -26, 0, 28, K.shade(s.col('accent', ORANGE), 0.22), s.col('accent', ORANGE), K.shade(s.col('accent', ORANGE), -0.22)))
    K.text(s, s.str('text', '35mm'), 0, -2, { size: 26, font: K.F.black, weight: 900, fill: '#FFFFFF', st: [[INK, 5]], maxW: 58 })
    K.text(s, 'FILM', 0, 22, { size: 10, font: K.F.cond, weight: 800, fill: '#FFFFFF', sp: 1.2 })
  }
})

add({
  id: 'pk-shoot-sdcard',
  name: '存储卡',
  still: true,
  box: [160, 160],
  at: [0.24, 0.25],
  kw: '存储卡 SD卡 内存卡 器材 64GB',
  note: 'SD 存储卡静物贴纸，金手指和容量标识都有立体描边',
  params: [K.pText('text', '容量', '128GB'), K.pColor('accent', '标签色', '#1F2937')],
  draw: (s) => {
    const c = s.c
    c.rotate(0.08)
    const card = (): void => {
      c.beginPath()
      c.moveTo(-48, -64)
      c.lineTo(22, -64)
      c.lineTo(48, -38)
      c.lineTo(48, 64)
      c.lineTo(-48, 64)
      c.closePath()
    }
    K.cut(s, card, { w: 5 })
    card()
    K.fill(c, K.lg(c, 0, -64, 0, 64, '#3A404C', '#11141B'))
    K.rr(c, -32, -44, 64, 58, 5)
    K.fill(c, K.lg(c, 0, -44, 0, 14, K.shade(s.col('accent', '#1F2937'), 0.2), s.col('accent', '#1F2937')))
    K.text(s, 'SD', 0, -18, { size: 30, font: K.F.black, weight: 900, fill: '#FFFFFF' })
    K.text(s, s.str('text', '128GB'), 0, 36, { size: 17, font: K.F.cond, weight: 800, fill: '#FFFFFF', maxW: 74 })
    for (let i = 0; i < 5; i += 1) {
      K.rr(c, -36 + i * 15, 54, 9, 17, 2)
      K.fill(c, K.gold(c, 54, 71))
    }
  }
})

add({
  id: 'pk-shoot-bts',
  name: 'BTS 幕后',
  still: true,
  box: [220, 120],
  at: [0.5, 0.16],
  kw: 'BTS 幕后 花絮 behind the scenes 标签',
  note: '黑黄警示风幕后标签，左侧 REC 小红点与右侧 BTS 大字一眼能看清',
  params: [K.pText('text', '主字', 'BTS'), K.pText('text2', '副字', '幕后花絮')],
  draw: (s) => {
    const c = s.c
    const tag = (): void => K.rrc(c, 0, 0, 190, 68, 16)
    K.cut(s, tag, { w: 5 })
    K.stripes(s, tag, '#FFD21F', '#1B1D23', 12, -0.72)
    K.rrc(c, 18, 0, 132, 46, 10)
    K.fill(c, 'rgba(15,16,20,0.9)')
    K.circ(c, -72, 0, 9)
    K.fill(c, RED)
    K.text(s, s.str('text', 'BTS'), 18, -4, { size: 32, font: K.F.black, weight: 900, fill: '#FFFFFF', maxW: 86 })
    K.text(s, s.str('text2', '幕后花絮'), 18, 21, { size: 12, weight: 900, fill: YELLOW, sp: 2, maxW: 100 })
  }
})

add({
  id: 'pk-shoot-sample',
  name: '样片角标',
  still: true,
  box: [170, 150],
  at: [0.82, 0.12],
  kw: '样片 角标 sample 试拍 成片 标签',
  note: '可贴在画面右上角的斜切样片角标，青色胶片感底色和白色大字',
  params: [K.pText('text', '文字', '样片'), K.pColor('accent', '底色', '#00B8D9')],
  draw: (s) => {
    const c = s.c
    c.rotate(0.35)
    const flag = (): void => K.roundPoly(c, [[-70, -26], [62, -26], [78, 0], [62, 26], [-70, 26]], 8)
    K.cut(s, flag, { w: 4.5 })
    flag()
    K.fill(c, K.lg(c, -70, -26, 78, 26, K.shade(s.col('accent', '#00B8D9'), 0.25), s.col('accent', '#00B8D9'), '#006E88'))
    K.text(s, s.str('text', '样片'), -2, 0.5, { size: 34, weight: 900, fill: '#FFFFFF', st: [['rgba(0,0,0,0.22)', 4]], sp: 4, maxW: 110 })
    K.text(s, 'SAMPLE', 45, 19, { size: 8, font: K.F.cond, weight: 800, fill: 'rgba(255,255,255,0.85)', sp: 1 })
  }
})

add({
  id: 'pk-shoot-album',
  name: '相册',
  still: true,
  box: [190, 170],
  at: [0.23, 0.3],
  kw: '相册 照片 合集 作品集 portfolio',
  note: '一叠三张小照片压成相册，顶层是山景样张，底部手写相册标签',
  params: [K.pText('text', '标签', '相册'), K.pColor('accent', '封面色', '#8FD3F4')],
  draw: (s) => {
    const c = s.c
    const photo = (x: number, y: number, rot: number, col: string): void => {
      c.save()
      c.translate(x, y)
      c.rotate(rot)
      const p = (): void => K.rr(c, -50, -58, 100, 116, 4)
      K.cut(s, p, { w: 3.5, blur: 6, oy: 2 })
      p()
      K.fill(c, '#FFFFFF')
      K.rr(c, -40, -48, 80, 72, 2)
      K.fill(c, K.lg(c, 0, -48, 0, 24, col, '#FFE9B8'))
      K.poly(c, [-40, 24, -40, 0, -8, -14, 12, 2, 40, -10, 40, 24])
      K.fill(c, '#65B56D')
      c.restore()
    }
    photo(-12, 2, -0.18, '#B4C7FF')
    photo(16, 8, 0.14, '#FFD1E8')
    photo(0, -4, 0, s.col('accent', '#8FD3F4'))
    K.text(s, s.str('text', '相册'), 0, 66, { size: 24, font: K.F.kai, weight: 700, fill: '#FFFFFF', st: [[INK, 6]], maxW: 100 })
  }
})

add({
  id: 'pk-shoot-ndfilter',
  name: 'ND滤镜',
  still: true,
  box: [180, 150],
  at: [0.76, 0.34],
  kw: 'ND滤镜 滤镜 减光镜 镜片 器材',
  note: '带包装纸卡的 ND 滤镜静物，滤镜圈斜放在卡片上，适合器材测评封面',
  params: [K.pText('text', '型号', 'ND VAR'), K.pColor('accent', '卡片色', '#7C3AED')],
  draw: (s) => {
    const c = s.c
    const card = (): void => K.rrc(c, -12, 6, 112, 94, 10)
    K.cut(s, card, { w: 4 })
    card()
    K.fill(c, K.lg(c, 0, -41, 0, 53, K.shade(s.col('accent', '#7C3AED'), 0.25), s.col('accent', '#7C3AED')))
    K.text(s, s.str('text', 'ND VAR'), -12, -18, { size: 18, font: K.F.cond, weight: 800, fill: '#FFFFFF', maxW: 84 })
    K.text(s, 'FILTER', -12, 8, { size: 10, font: K.F.cond, weight: 800, fill: 'rgba(255,255,255,0.78)', sp: 1.2 })
    c.save()
    c.translate(34, 32)
    c.rotate(-0.35)
    K.circ(c, 0, 0, 36)
    K.fill(c, K.chrome(c, -36, 36))
    K.circ(c, 0, 0, 25)
    K.fill(c, K.rg(c, -8, -8, 2, 26, '#9DEBFF', '#334155', '#070A10'))
    c.restore()
  }
})

add({
  id: 'pk-shoot-shotlist',
  name: '分镜卡',
  still: true,
  box: [210, 150],
  at: [0.5, 0.18],
  kw: '分镜 shot list 拍摄清单 镜头 表格',
  note: '拍摄分镜清单小卡片，带勾选框、镜头行和右上角彩色贴签',
  params: [K.pText('text', '标题', 'SHOT LIST'), K.pColor('accent', '贴签色', '#34C759')],
  draw: (s) => {
    const c = s.c
    c.rotate(-0.04)
    const card = (): void => K.rrc(c, 0, 0, 172, 108, 12)
    K.cut(s, card, { w: 4.5 })
    card()
    K.fill(c, K.lg(c, 0, -54, 0, 54, '#FFFFFF', '#ECEFF5'))
    K.text(s, s.str('text', 'SHOT LIST'), -70, -34, { size: 17, font: K.F.cond, weight: 800, fill: INK, align: 'left', maxW: 112 })
    K.rr(c, 50, -48, 34, 22, 6)
    K.fill(c, s.col('accent', GREEN))
    for (let i = 0; i < 3; i += 1) {
      const y = -12 + i * 26
      K.rr(c, -70, y - 8, 14, 14, 3)
      K.stroke(c, s.col('accent', GREEN), 2)
      const pts = K.checkPts(-63, y - 1, 10)
      c.beginPath()
      c.moveTo(pts[0][0], pts[0][1])
      c.lineTo(pts[1][0], pts[1][1])
      c.lineTo(pts[2][0], pts[2][1])
      K.stroke(c, s.col('accent', GREEN), 2.4)
      K.rr(c, -48, y - 7, 92 - i * 12, 5, 2.5)
      K.fill(c, 'rgba(24,28,36,0.2)')
      K.rr(c, -48, y + 3, 66 + i * 10, 5, 2.5)
      K.fill(c, 'rgba(24,28,36,0.12)')
    }
  }
})

add({
  id: 'pk-shoot-directorchair',
  name: '导演椅',
  still: true,
  box: [200, 220],
  at: [0.8, 0.66],
  kw: '导演椅 导演 片场 幕后 DIRECTOR 椅子 拍摄现场 剧组',
  note: '原木色交叉腿导演椅，深红帆布靠背印着白字「DIRECTOR」，扶手上搭着一个小喇叭，椅前斜靠一块场记板',
  params: [K.pText('text', '靠背字', 'DIRECTOR'), K.pColor('accent', '帆布色', '#B3202A')],
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', '#B3202A')
    const wood = (x0: number, y0: number, x1: number, y1: number, w: number): void => {
      c.beginPath()
      c.moveTo(x0, y0)
      c.lineTo(x1, y1)
      K.stroke(c, '#FFFFFF', w + 6)
      c.beginPath()
      c.moveTo(x0, y0)
      c.lineTo(x1, y1)
      K.stroke(c, '#7A4A22', w)
      c.beginPath()
      c.moveTo(x0 - 1, y0 - 1)
      c.lineTo(x1 - 1, y1 - 1)
      K.stroke(c, K.rgba('#E9B77A', 0.7), w * 0.35)
    }
    c.save()
    K.drop(s, 0.35, 10, 5)
    wood(-50, -80, -50, 30, 8)
    wood(50, -80, 50, 30, 8)
    c.restore()
    wood(-52, 30, 48, 92, 8)
    wood(52, 30, -48, 92, 8)
    wood(-56, 30, 56, 30, 9)
    wood(-62, -10, 62, -10, 7)
    wood(-50, 92, -60, 96, 6)
    wood(50, 92, 60, 96, 6)
    // 靠背
    const back = (): void => K.rr(c, -54, -78, 108, 40, 3)
    K.cut(s, back, { w: 3 })
    back()
    K.fill(c, K.lg(c, 0, -78, 0, -38, K.shade(col, 0.2), col, K.shade(col, -0.3)))
    for (const y of [-74, -42]) {
      c.beginPath()
      c.moveTo(-50, y)
      c.lineTo(50, y)
      c.setLineDash([3, 3])
      K.stroke(c, K.rgba('#FFFFFF', 0.4), 1)
      c.setLineDash([])
    }
    K.text(s, s.str('text', 'DIRECTOR'), 0, -57, { size: 18, font: K.F.cond, weight: 800, fill: '#FFFFFF', sp: 2, maxW: 96 })
    // 坐垫
    c.beginPath()
    c.moveTo(-52, 20)
    c.quadraticCurveTo(0, 34, 52, 20)
    c.lineTo(52, 30)
    c.quadraticCurveTo(0, 44, -52, 30)
    c.closePath()
    K.fill(c, K.shade(col, -0.2))
    // 小喇叭
    c.save()
    c.translate(48, -24)
    c.rotate(-0.4)
    K.poly(c, [0, -6, 30, -16, 30, 16, 0, 6])
    K.fill(c, K.lg(c, 0, -16, 0, 16, '#FFE27A', '#F0A81C'))
    K.ell(c, 30, 0, 5, 16)
    K.fill(c, '#C97E10')
    K.rr(c, -10, -6, 12, 12, 3)
    K.fill(c, '#2A2D33')
    c.restore()
    // 场记板
    c.save()
    c.translate(-66, 74)
    c.rotate(-0.2)
    const board = (): void => K.rrc(c, 0, 0, 50, 36, 3)
    K.cut(s, board, { w: 3 })
    board()
    K.fill(c, '#1A1D24')
    for (let i = 0; i < 3; i += 1) {
      c.beginPath()
      c.moveTo(-25, -6 + i * 9)
      c.lineTo(25, -6 + i * 9)
      K.stroke(c, K.rgba('#FFFFFF', 0.4), 0.8)
    }
    K.rr(c, -25, -26, 50, 9, 1)
    K.fill(c, '#1A1D24')
    K.stripes(s, () => K.rr(c, -25, -26, 50, 9, 1), '#1A1D24', '#FFFFFF', 7, -0.8)
    c.restore()
  }
})

add({
  id: 'pk-shoot-eyecup',
  name: '取景眼罩',
  still: true,
  box: [200, 170],
  at: [0.5, 0.5],
  kw: '取景眼罩 取景器 EVF 眼罩 目镜 看取景 相机 观景窗',
  note: '橡胶目镜眼罩（带细纹和高光），镜片里能看到微型取景界面：对焦点、曝光标尺、快门光圈读数',
  params: [K.pColor('accent', '读数色', '#7FD8FF')],
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', '#7FD8FF')
    const cup = (): void => K.rrc(c, 0, 0, 180, 140, 60)
    K.cut(s, cup, { w: 4 })
    cup()
    K.fill(c, K.rg(c, -20, -30, 10, 120, '#4A4F5A', '#1E2128', '#0C0E12'))
    for (let i = 0; i < 30; i += 1) {
      const a = (i / 30) * K.TAU
      c.beginPath()
      c.moveTo(Math.cos(a) * 82, Math.sin(a) * 62)
      c.lineTo(Math.cos(a) * 72, Math.sin(a) * 54)
      K.stroke(c, K.rgba('#FFFFFF', 0.08), 2)
    }
    K.gloss(s, cup, -70, -30, 0.18)
    const win = (): void => K.rrc(c, 0, 0, 120, 82, 14)
    win()
    K.fill(c, '#05070A')
    K.rim(s, win, 'rgba(0,0,0,0.9)', 5, 8)
    c.save()
    win()
    c.clip()
    const scr = (): void => K.rrc(c, 0, 0, 104, 66, 4)
    scr()
    K.fill(c, K.lg(c, 0, -33, 0, 33, '#2C4A66', '#5E7E8E', '#3A4A3A'))
    for (const [dx, dy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) {
      c.beginPath()
      c.moveTo(dx * 12, dy * 6)
      c.lineTo(dx * 12, dy * 10)
      c.lineTo(dx * 8, dy * 10)
      K.stroke(c, GREEN, 1.6, 'square')
    }
    K.rr(c, -52, 22, 104, 11, 0)
    K.fill(c, 'rgba(0,0,0,0.65)')
    K.text(s, '1/250  F4.0  ISO200', -8, 27.5, { size: 7, font: K.F.mono, weight: 700, fill: col, maxW: 80 })
    for (let i = -4; i <= 4; i += 1) {
      K.rr(c, 38 + i * 1.6, i % 2 ? 26 : 24, 0.9, i % 2 ? 3 : 6, 0)
      K.fill(c, '#FFFFFF')
    }
    K.circ(c, -44, -25, 2.4)
    K.fill(c, RED)
    K.text(s, '4K', 42, -25, { size: 7, font: K.F.mono, weight: 800, fill: '#FFFFFF' })
    c.restore()
    K.ell(c, -32, -24, 18, 8, -0.4)
    K.fill(c, 'rgba(255,255,255,0.12)')
  }
})

add({
  id: 'pk-shoot-lenscap',
  name: '镜头盖',
  still: true,
  box: [170, 170],
  at: [0.2, 0.2],
  kw: '镜头盖 镜头 前盖 保护 记得摘镜头盖 相机 器材',
  note: '黑色磨砂镜头盖：外圈细密防滑齿纹、两侧按压卡扣、中间浮雕「LENS CAP」与口径「Ø67mm」，一道弧形高光',
  params: [K.pText('text', '中字', 'LENS CAP'), K.pText('text2', '口径', 'Ø67mm')],
  draw: (s) => {
    const c = s.c
    const R = 70
    const disc = (): void => K.circ(c, 0, 0, R)
    K.cut(s, disc, { w: 4 })
    disc()
    K.fill(c, K.rg(c, -20, -24, 10, R * 1.2, '#3A3F48', '#1A1D24', '#0C0E12'))
    for (let i = 0; i < 96; i += 1) {
      const a = (i / 96) * K.TAU
      c.beginPath()
      c.moveTo(Math.cos(a) * (R - 1), Math.sin(a) * (R - 1))
      c.lineTo(Math.cos(a) * (R - 7), Math.sin(a) * (R - 7))
      K.stroke(c, K.rgba('#FFFFFF', i % 2 ? 0.12 : 0.04), 1.4)
    }
    K.circ(c, 0, 0, R - 9)
    K.stroke(c, K.rgba('#000000', 0.6), 2)
    K.circ(c, 0, 0, R - 10)
    K.stroke(c, K.rgba('#FFFFFF', 0.08), 1)
    for (const d of [-1, 1]) {
      c.save()
      c.translate(d * 46, 0)
      const tab = (): void => K.rrc(c, 0, 0, 14, 40, 5)
      tab()
      K.fill(c, K.lg(c, -7, 0, 7, 0, '#0C0E12', '#3A3F48', '#0C0E12'))
      for (let k = -2; k <= 2; k += 1) {
        c.beginPath()
        c.moveTo(-4, k * 6)
        c.lineTo(4, k * 6)
        K.stroke(c, K.rgba('#FFFFFF', 0.18), 1.2)
      }
      c.restore()
    }
    K.circ(c, 0, 0, 34)
    K.stroke(c, K.rgba('#FFFFFF', 0.07), 1.4)
    K.text(s, s.str('text', 'LENS CAP'), 0, -4, { size: 14, font: K.F.cond, weight: 800, fill: K.rgba('#FFFFFF', 0.82), sh: ['rgba(0,0,0,0.8)', 2, 1], sp: 2, maxW: 64 })
    K.text(s, s.str('text2', 'Ø67mm'), 0, 14, { size: 10, font: K.F.mono, weight: 700, fill: K.rgba('#FFFFFF', 0.55), maxW: 60 })
    c.beginPath()
    c.arc(0, 0, R - 14, K.PI * 1.1, K.PI * 1.45)
    K.stroke(c, K.rgba('#FFFFFF', 0.25), 3)
  }
})
