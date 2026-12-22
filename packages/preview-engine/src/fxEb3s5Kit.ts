/**
 * 「多层版式」第五种剪辑风格（动效剪辑）的元件车间 —— 共用画法。
 *
 * 风格 5 不抠像：整条口播被一个「舞台」接管，主画面、文字、素材都是画面里的图层，按镜头表一段段换版式，
 * 所有图层的位置 / 大小 / 圆角 / 角度连续地变形过去；背景一直在流动、镜头一直在轻轻漂，换版式时往前推一下。
 * 舞台每帧把这一帧的镜头（相机）、主画面框、素材位、文字框记下来（setS5），
 * 叠在上面的 MG 演示 / 装饰元件照着画，所以它们跟着素材位一起变形、跟着镜头一起漂。
 * 这一层画完 endEb3s5Layer 清掉（下一层 / 下一帧重新记）。
 *
 * 眉头注释不 import 引擎（技能索引自检会把引擎换成桩），元件表照本文件写，改元件时一起改。
 */
import { paintSpeaker } from './hostFraming'
import { rrPath } from './fxZen'
import { clamp, clamp01, hash, lerp, setFont, type Box, type Ctx } from './fxWgKit'
import { drawPaper, eBack, eInOut, eOut } from './fxEb3s1Kit'

export const TAU = Math.PI * 2

// ── 配色 ──────────────────────────────────────────────────────────────

export type Pal = {
  bg: [string, string]
  /** 底上的字 */
  ink: string
  /** 底上的次要字 / 线 */
  sub: string
  accent: string
  accent2: string
  /** MG 面板底和面板上的字 */
  panel: string
  panelInk: string
  blob: string
  dark: boolean
  paper?: boolean
}

export const S5_PALS: Array<[string, string]> = [
  ['cream', '奶油白 + 橙红（默认，清爽）'],
  ['ink', '墨黑 + 薄荷绿（科技）'],
  ['pop', '电光蓝紫 + 柠檬黄（年轻）'],
  ['lavender', '浅紫方格纸 + 宝蓝（和第一种风格同系）'],
  ['mint', '薄荷绿 + 珊瑚橙（生活 / 健康）']
]

const PALS: Record<string, Pal> = {
  cream: { bg: ['#f6f1e7', '#e8dfcf'], ink: '#1a1a1f', sub: '#857b6c', accent: '#ff5a36', accent2: '#2f6bff', panel: '#fffaf2', panelInk: '#1a1a1f', blob: 'rgba(255,170,120,0.35)', dark: false },
  ink: { bg: ['#101217', '#1d2230'], ink: '#ffffff', sub: '#8d97ab', accent: '#6ff0c2', accent2: '#8a7dff', panel: '#1b2131', panelInk: '#ffffff', blob: 'rgba(90,120,255,0.28)', dark: true },
  pop: { bg: ['#2338ff', '#7a2cff'], ink: '#ffffff', sub: '#c9cdff', accent: '#ffe14d', accent2: '#ff5ac8', panel: '#ffffff', panelInk: '#151a5c', blob: 'rgba(255,90,200,0.35)', dark: true },
  lavender: { bg: ['#d8d6f3', '#f6f5fb'], ink: '#12131a', sub: '#7c7aa3', accent: '#2b3fd6', accent2: '#ff7a3d', panel: '#ffffff', panelInk: '#12131a', blob: 'rgba(150,140,255,0.3)', dark: false, paper: true },
  mint: { bg: ['#e4f6ed', '#c9eadb'], ink: '#0f2a22', sub: '#5d8576', accent: '#ff6b4a', accent2: '#13a37a', panel: '#ffffff', panelInk: '#0f2a22', blob: 'rgba(255,190,150,0.35)', dark: false }
}

/** 配色；accent 写了颜色就换掉主强调色 */
export function palOf(name: string, accent = ''): Pal {
  const p = PALS[name] ?? PALS.cream
  const a = accent.trim()
  return /^#[0-9a-f]{3,8}$/i.test(a) ? { ...p, accent: a } : p
}

// ── 动态背景 ──────────────────────────────────────────────────────────

export const S5_BGS: Array<[string, string]> = [
  ['flow', '流动光团 + 点阵（默认）'],
  ['grid', '慢慢平移的网格线'],
  ['stripes', '斜条纹慢慢滑'],
  ['rays', '放射光芒慢慢转'],
  ['wave', '一层层波浪线起伏'],
  ['plain', '纯渐变（只留光团）']
]

/** 背景（画大一圈，镜头漂的时候不露边） */
export function drawBg(ctx: Ctx, W: number, H: number, S: number, pal: Pal, kind: string, t: number): void {
  const X0 = -W * 0.1
  const Y0 = -H * 0.1
  const BW = W * 1.2
  const BH = H * 1.2
  if (pal.paper) {
    ctx.save()
    ctx.translate(X0, Y0)
    drawPaper(ctx, BW, BH, { paper: 'lavender', drift: 0.25 }, t)
    ctx.restore()
  } else {
    const g = ctx.createLinearGradient(0, 0, W * 0.4, H)
    g.addColorStop(0, pal.bg[0])
    g.addColorStop(1, pal.bg[1])
    ctx.fillStyle = g
    ctx.fillRect(X0, Y0, BW, BH)
  }
  // 几团慢慢游的光
  for (let b = 0; b < 3; b += 1) {
    const bx = W * (0.2 + 0.6 * ((Math.sin(t * (0.21 + b * 0.07) + b * 2.1) + 1) / 2))
    const by = H * (0.15 + 0.7 * ((Math.cos(t * (0.17 + b * 0.05) + b * 1.3) + 1) / 2))
    const br = S * (0.45 + b * 0.12)
    const rg = ctx.createRadialGradient(bx, by, 0, bx, by, br)
    rg.addColorStop(0, pal.blob)
    rg.addColorStop(1, 'rgba(0,0,0,0)')
    ctx.fillStyle = rg
    ctx.fillRect(bx - br, by - br, br * 2, br * 2)
  }
  ctx.save()
  ctx.strokeStyle = pal.ink
  ctx.fillStyle = pal.ink
  if (kind === 'grid') {
    ctx.globalAlpha = 0.08
    ctx.lineWidth = Math.max(1, S * 0.0015)
    const step = S * 0.09
    const ox = (t * S * 0.012) % step
    const oy = (t * S * 0.008) % step
    ctx.beginPath()
    for (let x = X0 - step + ox; x < X0 + BW + step; x += step) {
      ctx.moveTo(x, Y0)
      ctx.lineTo(x, Y0 + BH)
    }
    for (let y = Y0 - step + oy; y < Y0 + BH + step; y += step) {
      ctx.moveTo(X0, y)
      ctx.lineTo(X0 + BW, y)
    }
    ctx.stroke()
  } else if (kind === 'stripes') {
    ctx.globalAlpha = 0.06
    const step = S * 0.12
    const off = (t * S * 0.03) % step
    ctx.translate(W / 2, H / 2)
    ctx.rotate(-0.5)
    const L = Math.hypot(W, H)
    for (let x = -L - step + off; x < L; x += step) ctx.fillRect(x, -L, step * 0.45, L * 2)
  } else if (kind === 'rays') {
    ctx.globalAlpha = 0.07
    ctx.translate(W / 2, H * 0.42)
    ctx.rotate(t * 0.08)
    const L = Math.hypot(W, H)
    const n = 16
    for (let i = 0; i < n; i += 1) {
      const a = (i / n) * TAU
      ctx.beginPath()
      ctx.moveTo(0, 0)
      ctx.arc(0, 0, L, a, a + TAU / n / 2)
      ctx.closePath()
      ctx.fill()
    }
  } else if (kind === 'wave') {
    ctx.globalAlpha = 0.1
    ctx.lineWidth = Math.max(1.5, S * 0.003)
    const rows = 9
    for (let r = 0; r < rows; r += 1) {
      const y0 = Y0 + (BH * (r + 0.5)) / rows
      ctx.beginPath()
      for (let i = 0; i <= 48; i += 1) {
        const x = X0 + (BW * i) / 48
        const y = y0 + Math.sin(i * 0.38 + t * 0.9 + r * 0.7) * S * 0.018
        if (i === 0) ctx.moveTo(x, y)
        else ctx.lineTo(x, y)
      }
      ctx.stroke()
    }
  } else if (kind !== 'plain') {
    ctx.globalAlpha = 0.12
    const step = S * 0.06
    const off = (t * S * 0.01) % step
    const d = Math.max(1, S * 0.003)
    for (let y = Y0; y < Y0 + BH; y += step) for (let x = X0 - step; x < X0 + BW; x += step) ctx.fillRect(x + off, y, d, d)
  }
  ctx.restore()
}

// ── 版式表 ────────────────────────────────────────────────────────────

/** 画面比例坐标（0–1）；r ≥ 0.5 = 圆 / 胶囊 */
export type FR = { x: number; y: number; w: number; h: number; r: number; rot: number; a: number }
export type Layout = { main: FR; slot: FR | null; text: Box; size: number; align: 'center' | 'left'; /** 字压在画面上（白字带投影） */ onPict: boolean }

export const S5_LAYOUTS: Array<[string, string]> = [
  ['full', '主画面整屏，字压在下方（开场、情绪句）'],
  ['card', '主画面收成一张微微歪的卡片，字在下面（最常用）'],
  ['circle', '主画面缩成圆窗，大字在上（讲到一个观点）'],
  ['top', '主画面在上半，字在下半（解释、展开）'],
  ['bottom', '主画面在下半，字在上半'],
  ['left', '主画面在左，字在右（对比、并列）'],
  ['right', '主画面在右，字在左'],
  ['mat', '素材 / MG 大卡在上，主画面缩成右下小圆，字在下（插素材、MG 演示）'],
  ['split', '素材 / MG 在上半，主画面在下半（边看边讲）'],
  ['pip', '素材铺满整屏，主画面缩成右下圆窗，字在顶上（长一点的演示）'],
  ['word', '主画面缩成左上角小圆，大字占满中间（金句、结论、数字）']
]
export const S5_LAYOUT_IDS: ReadonlySet<string> = new Set(S5_LAYOUTS.map(([k]) => k))
/** 有素材位的版式 */
export const S5_SLOT_LAYOUTS: ReadonlySet<string> = new Set(['mat', 'split', 'pip'])

export const fr = (x: number, y: number, w: number, h: number, r = 0.06, rot = 0, a = 1): FR => ({ x, y, w, h, r, rot, a })

/**
 * 版式（竖屏按 9:16 设计，横屏一套；底部 0.9 以下都空着给小字幕）。
 * 圆窗的宽高按画面比例算好了，竖屏 h = w × 9/16 才是正圆。
 */
export function layoutOf(name: string, land: boolean): Layout {
  const P = (main: FR, text: Box, size: number, slot: FR | null = null, align: 'center' | 'left' = 'center', onPict = false): Layout => ({ main, slot, text, size, align, onPict })
  if (land) {
    switch (name) {
      case 'full':
        return P(fr(0, 0, 1, 1, 0), { x: 0.1, y: 0.62, w: 0.8, h: 0.24 }, 0.085, null, 'center', true)
      case 'circle':
        return P(fr(0.08, 0.16, 0.36, 0.64, 0.5), { x: 0.5, y: 0.22, w: 0.44, h: 0.5 }, 0.1, null, 'left')
      case 'card':
      case 'left':
        return P(fr(0.05, 0.1, 0.52, 0.76, 0.05, -0.02), { x: 0.61, y: 0.2, w: 0.35, h: 0.56 }, 0.09, null, 'left')
      case 'right':
        return P(fr(0.43, 0.1, 0.52, 0.76, 0.05, 0.02), { x: 0.04, y: 0.2, w: 0.35, h: 0.56 }, 0.09, null, 'left')
      case 'top':
        return P(fr(0.2, 0.05, 0.6, 0.6, 0.04), { x: 0.1, y: 0.68, w: 0.8, h: 0.2 }, 0.085)
      case 'bottom':
        return P(fr(0.2, 0.3, 0.6, 0.58, 0.04), { x: 0.1, y: 0.05, w: 0.8, h: 0.22 }, 0.085)
      case 'mat':
        return P(fr(0.72, 0.52, 0.22, 0.391, 0.5), { x: 0.06, y: 0.7, w: 0.6, h: 0.18 }, 0.07, fr(0.05, 0.07, 0.62, 0.6, 0.04, -0.01), 'left')
      case 'split':
        return P(fr(0.53, 0.1, 0.42, 0.76, 0.04), { x: 0.05, y: 0.7, w: 0.44, h: 0.18 }, 0.065, fr(0.05, 0.1, 0.44, 0.56, 0.04), 'left')
      case 'pip':
        return P(fr(0.76, 0.56, 0.2, 0.356, 0.5), { x: 0.05, y: 0.05, w: 0.66, h: 0.16 }, 0.07, fr(0, 0, 1, 1, 0), 'left', true)
      default:
        return P(fr(0.8, 0.06, 0.16, 0.284, 0.5), { x: 0.08, y: 0.2, w: 0.68, h: 0.6 }, 0.17)
    }
  }
  switch (name) {
    case 'full':
      return P(fr(0, 0, 1, 1, 0), { x: 0.08, y: 0.66, w: 0.84, h: 0.2 }, 0.11, null, 'center', true)
    case 'card':
      return P(fr(0.09, 0.12, 0.82, 0.5, 0.05, -0.025), { x: 0.08, y: 0.66, w: 0.84, h: 0.22 }, 0.13)
    case 'circle':
      return P(fr(0.15, 0.36, 0.7, 0.394, 0.5), { x: 0.08, y: 0.08, w: 0.84, h: 0.26 }, 0.14)
    case 'top':
      return P(fr(0.05, 0.05, 0.9, 0.52, 0.04), { x: 0.08, y: 0.6, w: 0.84, h: 0.28 }, 0.13)
    case 'bottom':
      return P(fr(0.05, 0.38, 0.9, 0.5, 0.04), { x: 0.08, y: 0.07, w: 0.84, h: 0.28 }, 0.13)
    case 'left':
      return P(fr(0.04, 0.2, 0.56, 0.5, 0.05, -0.03), { x: 0.62, y: 0.24, w: 0.34, h: 0.42 }, 0.1, null, 'left')
    case 'right':
      return P(fr(0.4, 0.2, 0.56, 0.5, 0.05, 0.03), { x: 0.04, y: 0.24, w: 0.34, h: 0.42 }, 0.1, null, 'left')
    case 'mat':
      return P(fr(0.6, 0.5, 0.34, 0.191, 0.5), { x: 0.08, y: 0.72, w: 0.84, h: 0.16 }, 0.12, fr(0.06, 0.08, 0.88, 0.4, 0.04, 0.015))
    case 'split':
      return P(fr(0.05, 0.53, 0.9, 0.36, 0.04), { x: 0.08, y: 0.44, w: 0.84, h: 0.08 }, 0.085, fr(0.05, 0.05, 0.9, 0.38, 0.04))
    case 'pip':
      return P(fr(0.6, 0.66, 0.34, 0.191, 0.5), { x: 0.06, y: 0.05, w: 0.88, h: 0.15 }, 0.1, fr(0, 0, 1, 1, 0), 'center', true)
    default:
      // word：人缩成左上角小圆，大字占满中间
      return P(fr(0.06, 0.05, 0.28, 0.1575, 0.5), { x: 0.06, y: 0.28, w: 0.88, h: 0.44 }, 0.24)
  }
}

export const lerpFR = (a: FR, b: FR, e: number): FR => ({ x: lerp(a.x, b.x, e), y: lerp(a.y, b.y, e), w: lerp(a.w, b.w, e), h: lerp(a.h, b.h, e), r: lerp(a.r, b.r, e), rot: lerp(a.rot, b.rot, e), a: lerp(a.a, b.a, e) })

/** 从无到有 / 从有到无：在原位从 0.8 倍长到 1 倍、淡入（e = 1 是完全在场） */
export const growFR = (b: FR, e: number): FR => ({ ...b, a: b.a * e, w: b.w * (0.8 + 0.2 * e), h: b.h * (0.8 + 0.2 * e), x: b.x + b.w * 0.1 * (1 - e), y: b.y + b.h * 0.1 * (1 - e) })

/** 动效缓动：先慢后快再慢，末尾带一点过冲（「落位」那一下） */
export function flowEase(p: number): number {
  const x = clamp01(p)
  return eInOut(x) + Math.sin(Math.PI * Math.min(1, x * 1.15)) * 0.06 * x
}

// ── 画面上的图层 ──────────────────────────────────────────────────────

/** 像素坐标的图层框 */
export type PR = { x: number; y: number; w: number; h: number; rad: number; rot: number; a: number }

export function toPR(r: FR, W: number, H: number): PR {
  const w = r.w * W
  const h = r.h * H
  return { x: r.x * W, y: r.y * H, w, h, rad: r.r >= 0.5 ? Math.min(w, h) / 2 : Math.min(w, h) * r.r, rot: r.rot, a: r.a }
}

export const S5_FRAMES: Array<[string, string]> = [
  ['soft', '柔和投影（默认）'],
  ['white', '白边 + 投影'],
  ['flat', '扁平：墨色描边 + 错开的实色投影块（MG 贴纸感）'],
  ['none', '不要边和投影']
]

/** 绕框中心转好、裁进圆角后执行 paint（不画边） */
export function inPR(ctx: Ctx, r: PR, paint: () => void): void {
  if (r.a <= 0.003 || r.w < 2 || r.h < 2) return
  ctx.save()
  ctx.globalAlpha *= r.a
  ctx.translate(r.x + r.w / 2, r.y + r.h / 2)
  ctx.rotate(r.rot)
  ctx.translate(-(r.x + r.w / 2), -(r.y + r.h / 2))
  ctx.clip(rrPath(r.x, r.y, r.w, r.h, r.rad))
  paint()
  ctx.restore()
}

/** 一个图层：边 / 投影（按 frame 样式）+ 裁进圆角的内容 */
export function drawLayer(ctx: Ctx, r: PR, S: number, frame: string, pal: Pal, paint: () => void): void {
  if (r.a <= 0.003 || r.w < 2 || r.h < 2) return
  const full = r.w >= ctx.canvas.width - 1 && r.h >= ctx.canvas.height - 1 && r.rad < 0.5
  ctx.save()
  ctx.globalAlpha *= r.a
  ctx.translate(r.x + r.w / 2, r.y + r.h / 2)
  ctx.rotate(r.rot)
  ctx.translate(-(r.x + r.w / 2), -(r.y + r.h / 2))
  if (!full && frame !== 'none') {
    const bw = frame === 'white' ? Math.max(3, S * 0.008) : frame === 'flat' ? Math.max(3, S * 0.006) : 0
    const outer = rrPath(r.x - bw, r.y - bw, r.w + bw * 2, r.h + bw * 2, r.rad + bw)
    ctx.save()
    if (frame === 'flat') {
      ctx.fillStyle = pal.accent2
      ctx.translate(S * 0.018, S * 0.018)
      ctx.fill(outer)
      ctx.translate(-S * 0.018, -S * 0.018)
      ctx.fillStyle = pal.dark ? '#ffffff' : pal.ink
      ctx.fill(outer)
    } else {
      ctx.shadowColor = 'rgba(0,0,0,0.3)'
      ctx.shadowBlur = S * 0.05
      ctx.shadowOffsetY = S * 0.015
      ctx.fillStyle = frame === 'white' ? '#ffffff' : '#000000'
      ctx.fill(outer)
    }
    ctx.restore()
  }
  ctx.save()
  ctx.clip(rrPath(r.x, r.y, r.w, r.h, r.rad))
  paint()
  ctx.restore()
  ctx.restore()
}

/** 主画面按人脸取景铺进框里（框小的时候推近到脸，脸在框里偏上） */
export function paintMain(ctx: Ctx, snap: HTMLCanvasElement, W: number, H: number, box: Box, face: Box, r: PR): void {
  const small = Math.min(r.w / W, r.h / H) < 0.45
  paintSpeaker(ctx, snap, box, face, r, small ? .48 : .42, small ? .66 : 0)
}

// ── 镜头 ──────────────────────────────────────────────────────────────

/** 镜头：绕画面中心缩放 s、转 rot、平移 (dx, dy) */
export type Cam = { s: number; rot: number; dx: number; dy: number }
export const CAM0: Cam = { s: 1, rot: 0, dx: 0, dy: 0 }

/** 一直缓慢地漂（drift 0–1）+ 换版式时往前推一下（kick 0–1，push = 推多少） */
export function camOf(t: number, S: number, drift: number, kick: number, push: number): Cam {
  return {
    s: 1 + drift * 0.012 * Math.sin(t * 0.7) + Math.sin(Math.PI * clamp01(kick)) * push * (kick > 0 && kick < 1 ? 1 : 0),
    rot: drift * 0.006 * Math.sin(t * 0.5),
    dx: drift * Math.sin(t * 0.43) * S * 0.006,
    dy: drift * Math.cos(t * 0.37) * S * 0.006
  }
}

export function applyCam(ctx: Ctx, cam: Cam, W: number, H: number): void {
  ctx.translate(W / 2 + cam.dx, H / 2 + cam.dy)
  ctx.rotate(cam.rot)
  ctx.scale(cam.s, cam.s)
  ctx.translate(-W / 2, -H / 2)
}

// ── 这一帧的舞台（舞台记、叠加元件读） ─────────────────────────────────

export type S5Frame = {
  cam: Cam
  main: PR
  /** 当前素材位（没有 = null）和它在场的程度 */
  slot: PR | null
  slotA: number
  /** 当前文字框（版式给的区域）和字实际画出来的范围 */
  zone: Box
  textBox: Box | null
  pal: Pal
  frame: string
  land: boolean
}

let frameNow: S5Frame | null = null

export function setS5(f: S5Frame | null): void {
  frameNow = f
}
export function s5Now(): S5Frame | null {
  return frameNow
}
/** 这一层画完：记下的舞台清掉 */
export function endEb3s5Layer(): void {
  frameNow = null
}

/**
 * MG 演示画在哪：舞台给了素材位就画在素材位里（整屏的素材位让开右下的人和顶上的字）；
 * 没舞台就按版式 mat 的素材位自己垫一块面板。
 */
export function mgAreaOf(W: number, H: number, land: boolean): { slot: PR; inner: Box; own: boolean; cam: Cam; a: number } {
  const f = frameNow
  if (f && f.slot) {
    const sl = f.slot
    const fullSlot = sl.w >= W * 0.98 && sl.h >= H * 0.98
    const inner = fullSlot
      ? land
        ? { x: W * 0.05, y: H * 0.24, w: W * 0.62, h: H * 0.62 }
        : { x: W * 0.06, y: H * 0.22, w: W * 0.88, h: H * 0.4 }
      : { x: sl.x + sl.w * 0.06, y: sl.y + sl.h * 0.08, w: sl.w * 0.88, h: sl.h * 0.84 }
    return { slot: sl, inner, own: false, cam: f.cam, a: f.slotA * sl.a }
  }
  const sl = toPR(layoutOf('mat', land).slot as FR, W, H)
  return { slot: sl, inner: { x: sl.x + sl.w * 0.06, y: sl.y + sl.h * 0.08, w: sl.w * 0.88, h: sl.h * 0.84 }, own: true, cam: CAM0, a: 1 }
}

// ── 逐字动效 ──────────────────────────────────────────────────────────

export const S5_ANIMS: Array<[string, string]> = [
  ['rise', '逐字升起（默认）'],
  ['pop', '逐字弹出'],
  ['slide', '逐字从右边滑进来'],
  ['type', '打字（带光标）'],
  ['mask', '整行从下面的缝里升出来'],
  ['stamp', '整句从大砸下来，落地一抖']
]
export const S5_ANIM_IDS: ReadonlySet<string> = new Set(S5_ANIMS.map(([k]) => k))

export const S5_EMPHS: Array<[string, string]> = [
  ['color', '强调词换强调色、大一圈（默认）'],
  ['block', '强调词垫一块强调色色块'],
  ['under', '强调词底下画一道强调色粗线']
]

type Ch = { ch: string; on: boolean }

function rowsOf(raw: string): Ch[][] {
  return raw
    .split('/')
    .map((s) => s.trim())
    .filter(Boolean)
    .map((line) => {
      const chars: Ch[] = []
      line.split('**').forEach((seg, i) => {
        for (const ch of Array.from(seg)) chars.push({ ch, on: i % 2 === 1 })
      })
      return chars
    })
}

export type KineticOpt = {
  zone: Box
  size: number
  align: 'center' | 'left'
  ink: string
  pal: Pal
  /** 入场后经过的秒数（< 0 还没出来） */
  tIn: number
  /** 离退场还有几秒（< 0.28 开始往上飘走） */
  tOut: number
  anim: string
  emph: string
  /** 字压在画面上：加投影 */
  shadow: boolean
  family?: string
}

/** 逐字动效标题（/ 换行，**词** 强调）。返回字落定后占的范围（没字 = null） */
export function kineticText(ctx: Ctx, raw: string, o: KineticOpt): Box | null {
  if (!raw.trim() || o.tIn < 0) return null
  const rows = rowsOf(raw)
  if (!rows.length) return null
  const fam = o.family ?? 'sans'
  const big = o.emph === 'color' ? 1.18 : 1.06
  const widthOf = (row: Ch[], s: number): number => {
    let w = 0
    for (const c of row) {
      setFont(ctx, c.on ? s * big : s, { family: fam, weight: 900 })
      w += ctx.measureText(c.ch).width
    }
    return w + (o.emph === 'block' ? s * 0.3 : 0)
  }
  let size = o.size
  for (const row of rows) {
    const w = widthOf(row, size)
    if (w > o.zone.w) size *= o.zone.w / w
  }
  if (size * 1.28 * rows.length > o.zone.h) size *= o.zone.h / (size * 1.28 * rows.length)
  const lineH = size * 1.28
  const total = lineH * rows.length
  const out = clamp01(o.tOut / 0.28)
  const outY = (1 - out) * size * 0.8
  let idx = 0
  const nAll = rows.reduce((a, r) => a + r.length, 0)
  const typeN = o.anim === 'type' ? Math.floor(o.tIn / 0.055) : nAll
  // 砸下：整句从 2.2 倍砸到 1，落地抖一下
  const stampK = o.anim === 'stamp' ? clamp01(o.tIn / 0.22) : 1
  const stampS = o.anim === 'stamp' ? lerp(1.7, 1, eOut(stampK)) : 1
  const shake = o.anim === 'stamp' && o.tIn > 0.22 && o.tIn < 0.5 ? Math.sin((o.tIn - 0.22) * 70) * (1 - (o.tIn - 0.22) / 0.28) * size * 0.04 : 0
  let minX = Infinity
  let maxX = -Infinity
  const cx0 = o.zone.x + o.zone.w / 2
  const cy0 = o.zone.y + o.zone.h / 2
  ctx.save()
  if (o.shadow) {
    ctx.shadowColor = 'rgba(0,0,0,0.55)'
    ctx.shadowBlur = size * 0.18
    ctx.shadowOffsetY = size * 0.04
  }
  if (o.anim === 'stamp') {
    ctx.globalAlpha *= clamp01(stampK * 2)
    ctx.translate(cx0 + shake, cy0)
    ctx.scale(stampS, stampS)
    ctx.translate(-cx0, -cy0)
  }
  ctx.globalAlpha *= out
  ctx.translate(0, -outY)
  rows.forEach((row, r) => {
    const w = widthOf(row, size)
    const x0 = o.align === 'center' ? o.zone.x + (o.zone.w - w) / 2 : o.zone.x
    const y = o.zone.y + (o.zone.h - total) / 2 + lineH * (r + 0.5)
    minX = Math.min(minX, x0)
    maxX = Math.max(maxX, x0 + w)
    // 整行从缝里升出来：这一行裁在自己的行高里
    const maskK = o.anim === 'mask' ? eOut(clamp01((o.tIn - r * 0.12) / 0.45)) : 1
    ctx.save()
    if (o.anim === 'mask') {
      ctx.beginPath()
      ctx.rect(o.zone.x - size, y - lineH * 0.62, o.zone.w + size * 2, lineH * 1.24)
      ctx.clip()
      ctx.translate(0, (1 - maskK) * lineH * 1.1)
    }
    // 先量好每个字的位置，强调词连成一段好垫色块 / 画线
    const pos: Array<{ c: Ch; x: number; cw: number; s: number; k: number; i: number }> = []
    let x = x0 + (o.emph === 'block' ? size * 0.15 : 0)
    for (const c of row) {
      const s = c.on ? size * big : size
      setFont(ctx, s, { family: fam, weight: 900 })
      const cw = ctx.measureText(c.ch).width
      let k = 1
      if (o.anim === 'rise' || o.anim === 'slide') k = eBack((o.tIn - idx * 0.035) / 0.38, 1.4)
      else if (o.anim === 'pop') k = eBack((o.tIn - idx * 0.05) / 0.32, 2.2)
      else if (o.anim === 'type') k = idx < typeN ? 1 : 0
      pos.push({ c, x, cw, s, k, i: idx })
      x += cw
      idx += 1
    }
    // 强调段
    const runs: Array<{ a: number; b: number; k: number }> = []
    for (let i = 0; i < pos.length; i += 1) {
      if (!pos[i].c.on) continue
      let j = i
      while (j + 1 < pos.length && pos[j + 1].c.on) j += 1
      runs.push({ a: i, b: j, k: clamp01(pos[j].k) })
      i = j
    }
    if (o.emph === 'block')
      for (const run of runs) {
        const a = pos[run.a]
        const b = pos[run.b]
        const e = eOut(clamp01((run.k - 0.2) / 0.8))
        if (e <= 0.001) continue
        const bx = a.x - size * 0.12
        const bw = (b.x + b.cw - a.x + size * 0.24) * e
        ctx.save()
        ctx.shadowColor = 'transparent'
        ctx.fillStyle = o.pal.accent
        ctx.fill(rrPath(bx, y - size * 0.64, bw, size * 1.24, size * 0.16))
        ctx.restore()
      }
    for (const p of pos) {
      if (p.k <= 0.001) continue
      setFont(ctx, p.s, { family: fam, weight: 900 })
      ctx.save()
      const kk = clamp(p.k, 0, 1.2)
      ctx.globalAlpha *= clamp01(kk * 2)
      if (o.anim === 'slide') ctx.translate(p.x + p.cw / 2 + (1 - clamp01(kk)) * size * 1.6, y)
      else if (o.anim === 'pop') {
        ctx.translate(p.x + p.cw / 2, y)
        ctx.scale(clamp(kk, 0.01, 1.3), clamp(kk, 0.01, 1.3))
      } else if (o.anim === 'rise') {
        ctx.translate(p.x + p.cw / 2, y + (1 - clamp01(kk)) * p.s * 0.6)
        ctx.scale(clamp(kk, 0.3, 1.15), clamp(kk, 0.3, 1.15))
      } else ctx.translate(p.x + p.cw / 2, y)
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      const ink = p.c.on ? (o.emph === 'block' ? (o.pal.dark && o.pal.accent !== '#ffffff' ? '#111111' : '#ffffff') : o.emph === 'color' ? o.pal.accent : o.ink) : o.ink
      if (p.c.on && o.emph === 'color' && !o.shadow) {
        ctx.fillStyle = 'rgba(0,0,0,0.16)'
        ctx.fillText(p.c.ch, p.s * 0.04, p.s * 0.06)
      }
      ctx.fillStyle = ink
      ctx.fillText(p.c.ch, 0, 0)
      ctx.restore()
    }
    if (o.emph === 'under')
      for (const run of runs) {
        const a = pos[run.a]
        const b = pos[run.b]
        const e = eOut(clamp01((o.tIn - pos[run.b].i * (o.anim === 'type' ? 0.055 : 0.035) - 0.3) / 0.3))
        if (e <= 0.001) continue
        ctx.save()
        ctx.shadowColor = 'transparent'
        ctx.fillStyle = o.pal.accent
        const lh = Math.max(3, size * 0.12)
        ctx.fill(rrPath(a.x, y + size * 0.52, (b.x + b.cw - a.x) * e, lh, lh / 2))
        ctx.restore()
      }
    // 打字光标
    if (o.anim === 'type') {
      const last = pos.filter((p) => p.k > 0).pop()
      const typingHere = last && (last.i === typeN - 1 || (typeN >= nAll && r === rows.length - 1))
      if (last && typingHere && (typeN < nAll || Math.floor(o.tIn * 2.5) % 2 === 0) && o.tIn < (nAll * 0.055 + 1.2)) {
        ctx.fillStyle = o.pal.accent
        ctx.fillRect(last.x + last.cw + size * 0.06, y - size * 0.5, Math.max(2, size * 0.08), size)
      }
    }
    ctx.restore()
  })
  ctx.restore()
  return { x: minX, y: o.zone.y + (o.zone.h - total) / 2, w: maxX - minX, h: total }
}

// ── 小零件 ────────────────────────────────────────────────────────────

/** 镜头表一行：「秒 版式[#动效][@填充] 文字」 */
export type Shot = { at: number; layout: string; anim: string; fill: string; text: string }

export function parseShots(raw: string, dur: number, anim0: string): Shot[] {
  const out: Shot[] = []
  for (const part of raw.split('|')) {
    const m = part.trim().match(/^(\d+(?:\.\d+)?)\s+([a-z]+)(?:#([a-z]+))?(?:@([a-z]+))?\s*(.*)$/i)
    if (!m) continue
    const layout = m[2].toLowerCase()
    out.push({
      at: clamp(parseFloat(m[1]), 0, dur),
      layout: S5_LAYOUT_IDS.has(layout) ? layout : 'card',
      anim: m[3] && S5_ANIM_IDS.has(m[3].toLowerCase()) ? m[3].toLowerCase() : anim0,
      fill: (m[4] ?? 'mat').toLowerCase(),
      text: m[5].trim()
    })
  }
  out.sort((a, b) => a.at - b.at)
  if (!out.length) out.push({ at: 0, layout: 'card', anim: anim0, fill: 'mat', text: '' })
  out[0].at = 0
  return out
}

/** 胶囊按钮（片尾关注 / 标签）：返回宽 */
export function chip(ctx: Ctx, text: string, cx: number, cy: number, size: number, fill: string, ink: string, k = 1): number {
  setFont(ctx, size, { family: 'sans', weight: 900 })
  const w = ctx.measureText(text).width + size * 1.4
  const h = size * 1.9
  if (k <= 0.001) return w
  ctx.save()
  ctx.translate(cx, cy)
  const s = clamp(k, 0, 1.3)
  ctx.scale(s, s)
  ctx.shadowColor = 'rgba(0,0,0,0.25)'
  ctx.shadowBlur = size * 0.5
  ctx.shadowOffsetY = size * 0.12
  ctx.fillStyle = fill
  ctx.fill(rrPath(-w / 2, -h / 2, w, h, h / 2))
  ctx.shadowColor = 'transparent'
  ctx.fillStyle = ink
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(text, 0, size * 0.04)
  ctx.restore()
  return w
}

/** 几何小零件（片头 / 装饰用）：圆、圆环、圆角方块、三角、加号；按 seed 选 */
export function shapeBit(ctx: Ctx, kind: number, x: number, y: number, r: number, rot: number, color: string): void {
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(rot)
  ctx.fillStyle = color
  ctx.strokeStyle = color
  ctx.lineWidth = Math.max(2, r * 0.32)
  ctx.lineCap = 'round'
  switch (kind % 5) {
    case 0:
      ctx.beginPath()
      ctx.arc(0, 0, r, 0, TAU)
      ctx.fill()
      break
    case 1:
      ctx.beginPath()
      ctx.arc(0, 0, r * 0.8, 0, TAU)
      ctx.stroke()
      break
    case 2:
      ctx.fill(rrPath(-r, -r, r * 2, r * 2, r * 0.35))
      break
    case 3:
      ctx.beginPath()
      ctx.moveTo(0, -r)
      ctx.lineTo(r * 0.95, r * 0.75)
      ctx.lineTo(-r * 0.95, r * 0.75)
      ctx.closePath()
      ctx.fill()
      break
    default:
      ctx.beginPath()
      ctx.moveTo(-r, 0)
      ctx.lineTo(r, 0)
      ctx.moveTo(0, -r)
      ctx.lineTo(0, r)
      ctx.stroke()
  }
  ctx.restore()
}

/** 确定的伪随机（同一个 seed 每帧一样） */
export const rnd = (seed: number, i: number): number => hash(seed * 13.7 + i * 7.31)

/** 数字串拆成 前缀 / 数 / 后缀（「1.5万」「93%」「¥299」） */
export function numParts(raw: string): { pre: string; n: number; dec: number; post: string } | null {
  const m = raw.trim().match(/^([^\d\-.]*)(-?\d+(?:\.\d+)?)(.*)$/)
  if (!m) return null
  const dec = m[2].includes('.') ? m[2].split('.')[1].length : 0
  return { pre: m[1], n: parseFloat(m[2]), dec, post: m[3] }
}

export const fmtNum = (n: number, dec: number): string => (dec ? n.toFixed(dec) : Math.round(n).toLocaleString('en-US'))
