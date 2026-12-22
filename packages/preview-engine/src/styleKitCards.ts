/**
 * 字幕 MG 卡片的画法：34 种（styleKitCardPlan 的 KIT_CARDS），每种 3 个变体，按风格家族换卡片结构、图标画法、出场方式，
 * 按主题换配色、字体和运动性格。
 * 动画：p = 入场进度（0..1）：数字滚动、曲线画出、指针转到位、条目依次出现、图标弹入；
 * q = 出场进度（0..1）；t = 时间（秒）：停稳后的持续小动作（浮动、脉冲圈、秒针、光标闪、问号摆、叉号摇头…）。
 */
import { mixColor, rgba } from './motionLib/kit'
import { c01, clamp, easeBack, easeInOut, easeOut, font, kitEase, roundPath, type Box, type Ctx } from './styleKitDraw'
import type { KitCard } from './styleKitCardPlan'
import { fitText, lightColor } from './styleKitText'
import type { KitTheme } from './styleKitThemes'

type G = Ctx
const TAU = Math.PI * 2

/**
 * 卡片底座：按风格家族画成不同的结构，不只是换色。
 * 纸面 = 手抖圆角纸卡 + 两片胶带；插画 = 实心墨色错位投影 + 粗墨线（素描是排线投影，水彩是晕染底）；
 * 网格 = 直角硬边 + 顶部色条编号；SaaS = 半透明玻璃 + 高光 + 窗口三点；卡哇伊 = 贴纸白边 + 胶囊圆角 + 角上小星；
 * 全幅实讲 = 斜切色板 + 左侧强调色块；参考片 = 杂志卡 + 左上色签编号；纸绘主播 = 水彩晕底纸卡。
 */
let cardNo = 0
function card(g: G, b: Box, th: KitTheme, unit: number, fill?: string): void {
  const f = fill ?? th.card
  const r = Math.max(th.radius, 0.02) * unit
  g.save()
  switch (th.family) {
    case 'paper':
    case 'host': {
      if (th.family === 'host' || th.texture === 'wash') {
        const grd = g.createRadialGradient(b.x + b.w * 0.3, b.y + b.h * 0.4, 0, b.x + b.w * 0.3, b.y + b.h * 0.4, Math.max(b.w, b.h) * 0.8)
        grd.addColorStop(0, rgba(th.accent2, 0.28)); grd.addColorStop(1, rgba(th.accent2, 0))
        g.fillStyle = grd; g.fillRect(b.x - b.w * 0.1, b.y - b.h * 0.1, b.w * 1.2, b.h * 1.2)
      }
      g.shadowColor = rgba('#000', 0.14 + th.shadow * 0.15); g.shadowBlur = unit * 0.018; g.shadowOffsetY = unit * 0.006
      roundPath(g, b, r, Math.max(0.35, th.hand), 7); g.fillStyle = f; g.fill()
      g.shadowColor = 'transparent'
      if (th.family === 'paper') {
        const tw = Math.min(b.w * 0.22, unit * 0.09), tt = unit * 0.022
        for (const [cx, rot] of [[b.x + b.w * 0.14, -0.35], [b.x + b.w * 0.86, 0.3]] as Array<[number, number]>) {
          g.save(); g.translate(cx, b.y + tt * 0.2); g.rotate(rot); g.fillStyle = rgba(th.accent2, 0.6); g.fillRect(-tw / 2, -tt / 2, tw, tt); g.restore()
        }
      }
      break
    }
    case 'illus': {
      const off = unit * 0.009
      if (th.marks === 'sketch') {
        g.save(); roundPath(g, { ...b, x: b.x + off, y: b.y + off }, r, 0.6, 9); g.clip()
        g.strokeStyle = rgba(th.ink, 0.35); g.lineWidth = 1
        for (let x = b.x - b.h; x < b.x + b.w + off; x += unit * 0.008) { g.beginPath(); g.moveTo(x, b.y + b.h + off); g.lineTo(x + b.h, b.y + off); g.stroke() }
        g.restore()
      } else if (th.marks === 'watercolor' || th.marks === 'woodland') {
        const grd = g.createRadialGradient(b.x + b.w * 0.6, b.y + b.h * 0.6, 0, b.x + b.w * 0.6, b.y + b.h * 0.6, Math.max(b.w, b.h) * 0.75)
        grd.addColorStop(0, rgba(th.accent, 0.3)); grd.addColorStop(1, rgba(th.accent, 0))
        g.fillStyle = grd; g.fillRect(b.x - b.w * 0.1, b.y - b.h * 0.1, b.w * 1.25, b.h * 1.25)
      } else { roundPath(g, { ...b, x: b.x + off, y: b.y + off }, r, th.hand, 9); g.fillStyle = th.marks === 'risograph' ? rgba(th.accent2, 0.85) : th.ink; g.fill() }
      roundPath(g, b, r, th.hand, 7); g.fillStyle = f; g.fill()
      g.strokeStyle = th.ink; g.lineWidth = Math.max(1.5, unit * (th.marks === 'comic' || th.marks === 'cartoon' ? 0.005 : 0.0025)); g.stroke()
      break
    }
    case 'grid': {
      g.beginPath(); g.rect(b.x, b.y, b.w, b.h); g.fillStyle = f; g.fill()
      g.strokeStyle = th.ink; g.lineWidth = Math.max(1.5, unit * 0.004); g.stroke()
      const hh = Math.max(unit * 0.018, b.h * 0.07)
      g.fillStyle = th.accent; g.fillRect(b.x, b.y, b.w, hh)
      g.font = font(th, 'num', hh * 0.72, 800); g.fillStyle = lightColor(th.accent) ? th.ink : '#FFFFFF'; g.textAlign = 'left'; g.textBaseline = 'middle'
      g.fillText(String(cardNo).padStart(2, '0'), b.x + hh * 0.4, b.y + hh / 2)
      break
    }
    case 'saas': {
      g.shadowColor = rgba(th.accent, 0.25); g.shadowBlur = unit * 0.04
      roundPath(g, b, r, 0, 7); g.fillStyle = rgba(f, th.dark ? 0.62 : 0.8); g.fill()
      g.shadowColor = 'transparent'
      const grd = g.createLinearGradient(b.x, b.y, b.x + b.w * 0.6, b.y + b.h)
      grd.addColorStop(0, rgba('#FFFFFF', th.dark ? 0.14 : 0.5)); grd.addColorStop(0.5, rgba('#FFFFFF', 0))
      roundPath(g, b, r, 0, 7); g.fillStyle = grd; g.fill()
      g.strokeStyle = rgba('#FFFFFF', th.dark ? 0.25 : 0.8); g.lineWidth = 1; g.stroke()
      const d = Math.max(2, unit * 0.0055)
      ;[th.accent, th.accent2, rgba(th.ink, 0.35)].forEach((col, i) => { g.fillStyle = col; g.beginPath(); g.arc(b.x + r * 0.6 + d * 1.5 + i * d * 3, b.y + r * 0.6 + d * 1.5, d, 0, TAU); g.fill() })
      break
    }
    case 'kawaii': {
      const rr = Math.min(b.h / 2, Math.max(r, unit * 0.05))
      roundPath(g, { x: b.x - unit * 0.008, y: b.y - unit * 0.008, w: b.w + unit * 0.016, h: b.h + unit * 0.016 }, rr + unit * 0.008, 0, 7)
      g.fillStyle = '#FFFFFF'; g.shadowColor = rgba('#000', 0.18); g.shadowBlur = unit * 0.015; g.shadowOffsetY = unit * 0.006; g.fill(); g.shadowColor = 'transparent'
      roundPath(g, b, rr, 0, 7); g.fillStyle = f; g.fill(); g.strokeStyle = th.ink; g.lineWidth = Math.max(1.5, unit * 0.0045); g.stroke()
      const star = (x: number, y: number, s: number, col: string): void => { g.fillStyle = col; g.beginPath(); for (let i = 0; i < 8; i += 1) { const a = (i * Math.PI) / 4 - Math.PI / 2, rad = i % 2 ? s * 0.4 : s; g.lineTo(x + Math.cos(a) * rad, y + Math.sin(a) * rad) } g.closePath(); g.fill() }
      star(b.x + b.w - unit * 0.01, b.y + unit * 0.004, unit * 0.022, th.accent2)
      star(b.x + unit * 0.006, b.y + b.h - unit * 0.006, unit * 0.014, th.accent)
      break
    }
    case 'live': {
      const sk = Math.min(b.w * 0.08, unit * 0.04)
      g.beginPath(); g.moveTo(b.x, b.y); g.lineTo(b.x + b.w, b.y); g.lineTo(b.x + b.w - sk, b.y + b.h); g.lineTo(b.x, b.y + b.h); g.closePath()
      g.fillStyle = rgba(f, 0.94); g.shadowColor = rgba('#000', 0.3); g.shadowBlur = unit * 0.025; g.fill(); g.shadowColor = 'transparent'
      g.fillStyle = th.accent; g.fillRect(b.x, b.y, Math.max(3, unit * 0.008), b.h)
      break
    }
    case 'ref': {
      g.shadowColor = rgba('#000', 0.12); g.shadowBlur = unit * 0.015; g.shadowOffsetY = unit * 0.005
      roundPath(g, b, r * 0.6, 0, 7); g.fillStyle = f; g.fill(); g.shadowColor = 'transparent'
      const tw = Math.min(b.w * 0.28, unit * 0.1), tt = Math.max(unit * 0.02, b.h * 0.075)
      roundPath(g, { x: b.x + b.w * 0.05, y: b.y - tt * 0.5, w: tw, h: tt }, tt * 0.25); g.fillStyle = th.accent; g.fill()
      g.font = font(th, 'num', tt * 0.62, 800); g.fillStyle = lightColor(th.accent) ? th.ink : '#FFFFFF'; g.textAlign = 'center'; g.textBaseline = 'middle'
      g.fillText('No.' + String(cardNo).padStart(2, '0'), b.x + b.w * 0.05 + tw / 2, b.y)
      break
    }
    default: {
      g.shadowColor = rgba('#000', 0.1 + th.shadow * 0.18); g.shadowBlur = unit * 0.025 * Math.max(0.3, th.shadow); g.shadowOffsetY = unit * 0.008 * Math.max(0.3, th.shadow)
      roundPath(g, b, r, th.hand, 7); g.fillStyle = f; g.fill()
    }
  }
  g.restore()
  if (th.stroke > 0 && th.family !== 'illus' && th.family !== 'grid' && th.family !== 'kawaii') { g.strokeStyle = rgba(th.ink, 0.55); g.lineWidth = Math.max(1, th.stroke * unit); roundPath(g, b, r, th.hand, 7); g.stroke() }
}
/** 线稿家族（纸面、素描、纸绘主播）图标只描边；卡哇伊的圆形图标加一张小脸 */
const outlineIcons = (th: KitTheme): boolean => th.family === 'paper' || th.family === 'host' || th.marks === 'sketch'

function txt(g: G, th: KitTheme, s: string, x: number, y: number, size: number, color: string, align: CanvasTextAlign = 'center', role: 'title' | 'font' | 'num' = 'title', weight?: number): void {
  g.font = font(th, role, size, weight); g.fillStyle = color; g.textAlign = align; g.textBaseline = 'middle'; g.fillText(s, x, y)
}
/** 在框里放一段字（自动缩字折行） */
function para(g: G, th: KitTheme, s: string, b: Box, max: number, color: string, lines = 2, role: 'title' | 'font' = 'title', align: CanvasTextAlign = 'center'): void {
  if (!s) return
  const f = fitText(g, th, role, s, b.w, b.h, lines, max)
  g.font = font(th, role, f.size); g.fillStyle = color; g.textAlign = align; g.textBaseline = 'middle'
  const top = b.y + b.h / 2 - ((f.lines.length - 1) * f.size * 1.2) / 2
  f.lines.forEach((l, i) => g.fillText(l, align === 'left' ? b.x : align === 'right' ? b.x + b.w : b.x + b.w / 2, top + i * f.size * 1.2))
}
const onAcc = (th: KitTheme): string => (lightColor(th.accent) ? (th.dark ? th.paper : th.ink) : '#FFFFFF')
/** 数字滚动：按进度从 0 滚到目标（保留单位、逗号、K / 万） */
function rolling(raw: string, p: number): string {
  const m = /^(\D*?)([\d,]+(?:\.\d+)?)(.*)$/.exec(raw)
  if (!m) return raw
  const n = Number((m[2] as string).replace(/,/g, ''))
  const dec = ((m[2] as string).split('.')[1] ?? '').length
  const v = n * easeOut(p)
  const s = dec ? v.toFixed(dec) : Math.round(v).toString()
  return (m[1] as string) + ((m[2] as string).includes(',') ? Number(s).toLocaleString('en-US') : s) + (m[3] as string)
}
function icon(g: G, kind: string, cx: number, cy: number, r: number, color: string, th: KitTheme, p = 1): void {
  g.save(); g.strokeStyle = color; g.fillStyle = color; g.lineWidth = Math.max(2, r * 0.16); g.lineCap = 'round'; g.lineJoin = 'round'
  const s = 0.4 + 0.6 * easeBack(p, 2.4)
  g.translate(cx, cy); g.scale(s, s)
  switch (kind) {
    case 'play': roundPath(g, { x: -r * 1.3, y: -r * 0.9, w: r * 2.6, h: r * 1.8 }, r * 0.5); g.fill(); g.fillStyle = '#FFFFFF'; g.beginPath(); g.moveTo(-r * 0.35, -r * 0.5); g.lineTo(r * 0.55, 0); g.lineTo(-r * 0.35, r * 0.5); g.closePath(); g.fill(); break
    case 'bulb': g.beginPath(); g.arc(0, -r * 0.2, r * 0.75, Math.PI * 0.8, Math.PI * 2.2); g.lineTo(r * 0.35, r * 0.75); g.lineTo(-r * 0.35, r * 0.75); g.closePath(); g.stroke(); g.beginPath(); g.moveTo(-r * 0.3, r * 1.0); g.lineTo(r * 0.3, r * 1.0); g.stroke(); for (let i = 0; i < 5; i += 1) { const a = -Math.PI * (0.15 + i * 0.175); g.beginPath(); g.moveTo(Math.cos(a) * r * 1.05, -r * 0.2 + Math.sin(a) * r * 1.05); g.lineTo(Math.cos(a) * r * 1.35, -r * 0.2 + Math.sin(a) * r * 1.35); g.stroke() } break
    case 'x':
    case 'check':
    case 'q': {
      // 线稿家族：手抖圆圈 + 同色符号；其余：实心圆 + 白色符号；卡哇伊再加两颗眼睛
      const line = outlineIcons(th)
      g.beginPath()
      if (line) { for (let a = 0; a <= TAU + 0.3; a += 0.25) { const rr = r * (1 + Math.sin(a * 3 + r) * 0.04); if (a) g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); else g.moveTo(Math.cos(a) * rr, Math.sin(a) * rr) } g.stroke() } else { g.arc(0, 0, r, 0, TAU); g.fill() }
      const sym = line ? color : '#FFFFFF'
      g.strokeStyle = sym
      if (kind === 'x') { g.beginPath(); g.moveTo(-r * 0.4, -r * 0.4); g.lineTo(r * 0.4, r * 0.4); g.moveTo(r * 0.4, -r * 0.4); g.lineTo(-r * 0.4, r * 0.4); g.stroke() }
      else if (kind === 'check') { g.beginPath(); g.moveTo(-r * 0.45, 0); g.lineTo(-r * 0.1, r * 0.35); g.lineTo(r * 0.5, -r * 0.35); g.stroke() }
      else txt(g, th, '?', 0, r * 0.05, r * 1.4, sym, 'center', 'num', 900)
      if (th.family === 'kawaii' && !line) { g.fillStyle = '#FFFFFF'; for (const sx of [-1, 1]) { g.beginPath(); g.arc(sx * r * 0.5, -r * 0.55, r * 0.11, 0, TAU); g.fill() } }
      break
    }
    case 'search': g.beginPath(); g.arc(-r * 0.15, -r * 0.15, r * 0.6, 0, TAU); g.stroke(); g.beginPath(); g.moveTo(r * 0.3, r * 0.3); g.lineTo(r * 0.85, r * 0.85); g.stroke(); break
    case 'hook': g.beginPath(); g.moveTo(r * 0.3, -r * 1.0); g.lineTo(r * 0.3, r * 0.3); g.arc(-r * 0.15, r * 0.3, r * 0.45, 0, Math.PI, false); g.lineTo(-r * 0.6, 0); g.stroke(); g.beginPath(); g.arc(r * 0.3, -r * 1.05, r * 0.15, 0, TAU); g.stroke(); break
    case 'bell': g.beginPath(); g.moveTo(-r * 0.7, r * 0.5); g.quadraticCurveTo(-r * 0.7, -r * 0.8, 0, -r * 0.8); g.quadraticCurveTo(r * 0.7, -r * 0.8, r * 0.7, r * 0.5); g.closePath(); g.fill(); g.beginPath(); g.arc(0, r * 0.7, r * 0.18, 0, TAU); g.fill(); break
    case 'loop': g.beginPath(); g.arc(0, 0, r * 0.75, -Math.PI * 0.1, Math.PI * 1.55); g.stroke(); g.beginPath(); g.moveTo(r * 0.75, -r * 0.55); g.lineTo(r * 0.75, 0); g.lineTo(r * 0.3, -r * 0.2); g.stroke(); break
    default: g.beginPath(); g.arc(0, 0, r * 0.6, 0, TAU); g.fill()
  }
  g.restore()
}

/**
 * 一张卡片的一帧。p = 入场进度（0..1），q = 出场进度（0 = 还没走，1 = 走完），t = 时间（秒，停稳后的持续小动作用）。
 * 出场按家族：纸面 / 纸绘主播 = 歪一下往下掉，插画 = 缩小弹走，网格 = 机械上推，SaaS = 缩小淡出，卡哇伊 = 回弹缩没，全幅实讲 / 参考片 = 向左滑出。
 */
export function drawKitCard(g: G, c: KitCard, b0: Box, th: KitTheme, p: number, unit: number, t = 0, q = 0): void {
  // 窄高的格子（例：纸绘主播左栏）：卡片按横版画在上面，下面一行放这组的补充词
  if (b0.w < b0.h * 1.25) {
    const chh = Math.min(b0.w / 1.45, b0.h * 0.7)
    const lh = Math.min(b0.h - chh, b0.h * 0.3)
    const y0 = b0.y + (b0.h - chh - lh) / 2
    drawKitCard(g, c, { x: b0.x, y: y0, w: b0.w, h: chh }, th, p, unit, t, q)
    if (c.sub) {
      g.save(); g.globalAlpha *= c01(p * 2 - 0.4) * (1 - c01(q * 1.6))
      para(g, th, c.sub, { x: b0.x + b0.w * 0.04, y: y0 + chh + lh * 0.18, w: b0.w * 0.92, h: lh * 0.72 }, lh * 0.36, th.ink, 2)
      g.restore()
    }
    return
  }
  const k = kitEase(th, p)
  const e = easeOut(p)
  const ink = th.ink, acc = th.accent, acc2 = th.accent2, soft = rgba(th.ink, 0.12)
  const v = c.variant
  cardNo = c.from + 1
  g.save()
  g.globalAlpha *= c01(p * 4)
  if (q > 0) {
    const x = c01(q)
    const cxq = b0.x + b0.w / 2, cyq = b0.y + b0.h / 2
    switch (th.family) {
      case 'paper': case 'host': g.translate(cxq, cyq + easeInOut(x) * b0.h * 0.6); g.rotate(x * 0.18); g.translate(-cxq, -cyq); g.globalAlpha *= 1 - x; break
      case 'illus': { const s = 1 - easeBack(x, 1.4) * 0.9; g.translate(cxq, cyq); g.scale(Math.max(0.05, s), Math.max(0.05, s)); g.translate(-cxq, -cyq); g.globalAlpha *= 1 - x * x; break }
      case 'grid': g.beginPath(); g.rect(b0.x - unit * 0.05, b0.y - unit * 0.05, b0.w + unit * 0.1, (b0.h + unit * 0.1) * (1 - Math.round(easeInOut(x) * 5) / 5)); g.clip(); g.translate(0, -easeInOut(x) * b0.h * 0.3); break
      case 'saas': { const s = 1 - easeInOut(x) * 0.25; g.translate(cxq, cyq); g.scale(s, s); g.translate(-cxq, -cyq); g.globalAlpha *= 1 - easeInOut(x); break }
      case 'kawaii': { const s = x < 0.3 ? 1 + x * 0.4 : Math.max(0.02, 1.12 * (1 - (x - 0.3) / 0.7)); g.translate(cxq, cyq); g.scale(s, s); g.translate(-cxq, -cyq); break }
      default: g.translate(-easeInOut(x) * b0.w * 0.7, 0); g.globalAlpha *= 1 - x
    }
  }
  // 停稳后轻微浮动（入场完才开始，幅度很小，不晃字）
  const settle = c01((p - 0.9) * 10)
  const idle = Math.sin(t * 1.7 + c.from * 0.9) * settle
  g.translate(0, idle * b0.h * 0.008)
  // 卡片整体入场：按变体分别是上浮、横移、缩放
  const lift = v === 0 ? (1 - k) * b0.h * 0.12 : 0
  const slide = v === 1 ? (1 - k) * -b0.w * 0.15 : 0
  const sc = v === 2 ? 0.85 + 0.15 * k : 1
  g.translate(b0.x + b0.w / 2 + slide, b0.y + b0.h / 2 + lift); g.scale(sc, sc); g.translate(-(b0.x + b0.w / 2), -(b0.y + b0.h / 2))
  const pad = Math.min(b0.w, b0.h) * 0.08
  const b = { x: b0.x + pad, y: b0.y + pad, w: b0.w - pad * 2, h: b0.h - pad * 2 }
  const cx = b.x + b.w / 2, cy = b.y + b.h / 2
  const fs = Math.max(8, Math.min(b.h * 0.12, unit * 0.034))
  const head = (s: string, y = b.y + fs * 0.7): void => para(g, th, s, { x: b.x, y: y - fs * 0.7, w: b.w, h: fs * 1.4 }, fs * 1.05, th.ink2, 1, 'font')
  const pulse = (x: number, y: number, r0: number, col: string, period = 1.6): void => {
    if (settle <= 0) return
    const ph = (t % period) / period
    g.save(); g.strokeStyle = rgba(col, 0.65 * (1 - ph) * settle); g.lineWidth = Math.max(1.5, unit * 0.003); g.beginPath(); g.arc(x, y, r0 * (1 + ph * 0.8), 0, TAU); g.stroke(); g.restore()
  }
  const title = c.title || c.keywords[0] || ''
  switch (c.kind) {
    case 'stat': {
      card(g, b0, th, unit)
      const big = rolling(c.value ?? '', p)
      para(g, th, big + (c.unit && !/万/.test(c.value ?? '') ? c.unit : ''), { x: b.x, y: b.y + b.h * 0.12, w: b.w, h: b.h * 0.5 }, b.h * 0.45, acc, 1, 'title')
      para(g, th, c.label || title, { x: b.x, y: b.y + b.h * 0.66, w: b.w, h: b.h * 0.28 }, fs * 1.3, ink, 2, 'font')
      if (v === 1) { g.fillStyle = rgba(acc, 0.18); roundPath(g, { x: b.x, y: b.y + b.h * 0.62, w: b.w * k, h: b.h * 0.04 }, b.h * 0.02); g.fill() }
      pulse(b.x + b.w * 0.92, b.y + b.h * 0.12, b.h * 0.05, acc, 2.2)
      break
    }
    case 'percent':
    case 'ctr': {
      card(g, b0, th, unit)
      const val = clamp(Number(c.value ?? 50), 0, 100) / 100
      const r = Math.min(b.w * 0.28, b.h * 0.36)
      const ox = c.kind === 'ctr' ? cx : b.x + r * 1.15, oy = c.kind === 'ctr' ? b.y + b.h * 0.62 : cy
      g.lineCap = 'round'
      if (c.kind === 'ctr') {
        g.lineWidth = r * 0.22; g.strokeStyle = soft; g.beginPath(); g.arc(ox, oy, r, Math.PI, 0); g.stroke()
        const sweep = Math.min(1, val * 3) * k
        g.strokeStyle = acc; g.beginPath(); g.arc(ox, oy, r, Math.PI, Math.PI + Math.PI * sweep); g.stroke()
        const a = Math.PI + Math.PI * sweep + settle * Math.sin(t * 2.6) * 0.04
        g.strokeStyle = ink; g.lineWidth = Math.max(2, r * 0.06); g.beginPath(); g.moveTo(ox, oy); g.lineTo(ox + Math.cos(a) * r * 0.8, oy + Math.sin(a) * r * 0.8); g.stroke()
        txt(g, th, `${Math.round(val * 100 * e)}%`, ox, oy - r * 0.35, r * 0.38, ink, 'center', 'num', 900)
        head('点击率 CTR')
      } else {
        g.lineWidth = r * 0.26; g.strokeStyle = soft; g.beginPath(); g.arc(ox, oy, r, 0, TAU); g.stroke()
        const end = -Math.PI / 2 + TAU * val * k
        g.strokeStyle = acc; g.beginPath(); g.arc(ox, oy, r, -Math.PI / 2, end); g.stroke()
        pulse(ox + Math.cos(end) * r, oy + Math.sin(end) * r, r * 0.13, acc)
        txt(g, th, `${Math.round(val * 100 * e)}%`, ox, oy, r * 0.5, ink, 'center', 'num', 900)
        para(g, th, c.label || title, { x: b.x + r * 2.5, y: b.y, w: b.w - r * 2.5, h: b.h }, fs * 1.6, ink, 3, 'title', 'left')
      }
      break
    }
    case 'money': {
      card(g, b0, th, unit)
      const n = 5
      for (let i = 0; i < n; i += 1) {
        const a = c01(k * (n + 2) - i)
        const hop = i === n - 1 ? settle * Math.max(0, Math.sin(t * 3.4)) * b.h * 0.05 : 0
        const y = b.y + b.h * 0.9 - i * b.h * 0.1 * a - hop
        g.fillStyle = mixColor(acc2, '#000000', i % 2 ? 0.08 : 0); g.beginPath(); g.ellipse(b.x + b.w * 0.2, y, b.w * 0.13, b.h * 0.05, 0, 0, TAU); g.fill()
        g.strokeStyle = rgba('#000', 0.18); g.lineWidth = 1; g.stroke()
      }
      txt(g, th, c.unit ?? '$', b.x + b.w * 0.2, b.y + b.h * 0.25, b.h * 0.28, acc, 'center', 'num', 900)
      para(g, th, (c.unit === '$' ? '$' : '') + rolling((c.value ?? '').replace(/^\$/, ''), p), { x: b.x + b.w * 0.4, y: b.y + b.h * 0.1, w: b.w * 0.6, h: b.h * 0.45 }, b.h * 0.36, acc, 1)
      para(g, th, c.label || title, { x: b.x + b.w * 0.4, y: b.y + b.h * 0.58, w: b.w * 0.6, h: b.h * 0.32 }, fs * 1.3, ink, 2, 'font')
      break
    }
    case 'clock': {
      card(g, b0, th, unit)
      const r = Math.min(b.w * 0.25, b.h * 0.4), ox = b.x + r * 1.1, oy = cy
      g.fillStyle = th.paper; g.beginPath(); g.arc(ox, oy, r, 0, TAU); g.fill(); g.strokeStyle = ink; g.lineWidth = Math.max(2, r * 0.07); g.stroke()
      const frac = clamp(Number(c.value ?? 1) / (/秒/.test(c.unit ?? '') ? 60 : /分钟/.test(c.unit ?? '') ? 60 : 12), 0.05, 1)
      g.fillStyle = rgba(acc, 0.55); g.beginPath(); g.moveTo(ox, oy); g.arc(ox, oy, r * 0.86, -Math.PI / 2, -Math.PI / 2 + TAU * frac * k); g.closePath(); g.fill()
      for (let i = 0; i < 12; i += 1) { const a = (TAU * i) / 12; g.beginPath(); g.moveTo(ox + Math.cos(a) * r * 0.86, oy + Math.sin(a) * r * 0.86); g.lineTo(ox + Math.cos(a) * r * 0.97, oy + Math.sin(a) * r * 0.97); g.stroke() }
      // 秒针一直走
      const sa = -Math.PI / 2 + t * (TAU / 6)
      g.strokeStyle = th.ink; g.lineWidth = Math.max(1.5, r * 0.04); g.beginPath(); g.moveTo(ox, oy); g.lineTo(ox + Math.cos(sa) * r * 0.78, oy + Math.sin(sa) * r * 0.78); g.stroke()
      g.fillStyle = acc; g.beginPath(); g.arc(ox, oy, r * 0.07, 0, TAU); g.fill()
      const shown = rolling(c.value ?? '', p)
      txt(g, th, shown, b.x + r * 2.4, cy - fs * 0.9, b.h * 0.3, acc, 'left', 'num', 900)
      txt(g, th, c.unit ?? '', b.x + r * 2.4 + g.measureText(shown).width + fs * 0.3, cy - fs * 0.7, fs * 1.5, ink, 'left', 'font', 700)
      para(g, th, c.label || title, { x: b.x + r * 2.4, y: cy + fs * 0.4, w: b.w - r * 2.4, h: b.h * 0.35 }, fs * 1.2, ink, 2, 'font', 'left')
      break
    }
    case 'calendar': {
      card(g, b0, th, unit)
      const cw = b.w * 0.42, ch = b.h * 0.9, x0 = b.x, y0 = b.y + (b.h - ch) / 2
      roundPath(g, { x: x0, y: y0, w: cw, h: ch }, unit * 0.012); g.fillStyle = th.paper; g.fill(); g.strokeStyle = rgba(ink, 0.4); g.lineWidth = 1; g.stroke()
      roundPath(g, { x: x0, y: y0, w: cw, h: ch * 0.22 }, unit * 0.012); g.fillStyle = acc; g.fill()
      txt(g, th, c.unit === '年' ? 'YEAR' : c.unit === '周' || c.unit === '星期' ? 'WEEK' : c.unit?.includes('月') ? 'MONTH' : 'DAY', x0 + cw / 2, y0 + ch * 0.11, ch * 0.11, onAcc(th), 'center', 'num', 800)
      txt(g, th, rolling(c.value ?? '', p), x0 + cw / 2, y0 + ch * 0.6, ch * 0.42, ink, 'center', 'num', 900)
      const cols = 7, cs = (b.w * 0.52) / cols
      const total = Math.min(28, Math.round(Number(c.value ?? 7)))
      const blinkAt = Math.min(27, total)
      for (let i = 0; i < 28; i += 1) {
        const a = i < total * k ? 1 : i === blinkAt && settle > 0 ? 0.35 + 0.35 * Math.sin(t * 4) : 0
        roundPath(g, { x: b.x + b.w * 0.48 + (i % cols) * cs, y: b.y + b.h * 0.1 + Math.floor(i / cols) * cs * 1.05, w: cs * 0.8, h: cs * 0.8 }, cs * 0.2)
        g.fillStyle = a >= 1 ? acc : a > 0 ? rgba(acc, a) : soft; g.fill()
      }
      para(g, th, c.label || title, { x: b.x + b.w * 0.48, y: b.y + b.h * 0.72, w: b.w * 0.52, h: b.h * 0.26 }, fs * 1.15, ink, 2, 'font')
      break
    }
    case 'vs':
    case 'balance':
    case 'beforeAfter': {
      const w = b0.w * 0.46
      const sides: Array<[string, Box, string]> = [[c.left ?? '', { x: b0.x, y: b0.y, w, h: b0.h }, mixColor(acc2, th.card, 0.55)], [c.right ?? '', { x: b0.x + b0.w - w, y: b0.y, w, h: b0.h }, mixColor(acc, th.card, 0.15)]]
      sides.forEach(([s, bb, fill], i) => {
        const a = c01(k * 2 - i * 0.35)
        g.save(); g.globalAlpha *= a; g.translate((i ? 1 : -1) * (1 - a) * w * 0.3, 0)
        card(g, bb, th, unit, fill)
        txt(g, th, c.kind === 'beforeAfter' ? (i ? 'AFTER' : 'BEFORE') : c.kind === 'balance' ? (i ? 'B' : 'A') : i ? '✓' : '✗', bb.x + bb.w / 2, bb.y + bb.h * 0.22, bb.h * 0.16, i ? (lightColor(fill) ? ink : '#FFFFFF') : th.ink2, 'center', 'num', 900)
        para(g, th, s, { x: bb.x + bb.w * 0.08, y: bb.y + bb.h * 0.38, w: bb.w * 0.84, h: bb.h * 0.5 }, bb.h * 0.2, i ? (lightColor(fill) ? ink : '#FFFFFF') : ink, 2)
        g.restore()
      })
      if (c.kind === 'beforeAfter') {
        const ax = b0.x + b0.w / 2 + settle * Math.sin(t * 4) * unit * 0.004
        g.fillStyle = acc; g.beginPath(); g.moveTo(ax - unit * 0.02, b0.y + b0.h / 2 - unit * 0.025); g.lineTo(ax + unit * 0.025, b0.y + b0.h / 2); g.lineTo(ax - unit * 0.02, b0.y + b0.h / 2 + unit * 0.025); g.closePath(); g.fill()
      } else if (c.kind === 'balance') {
        const tilt = Math.sin(t * 1.5) * 0.05 + 0.08 * (1 - k)
        g.save(); g.translate(b0.x + b0.w / 2, b0.y + b0.h * 0.2); g.rotate(tilt); g.strokeStyle = ink; g.lineWidth = Math.max(2, unit * 0.005); g.beginPath(); g.moveTo(-unit * 0.04, 0); g.lineTo(unit * 0.04, 0); g.stroke(); g.restore()
        g.fillStyle = ink; g.beginPath(); g.moveTo(b0.x + b0.w / 2, b0.y + b0.h * 0.2); g.lineTo(b0.x + b0.w / 2 - unit * 0.02, b0.y + b0.h * 0.32); g.lineTo(b0.x + b0.w / 2 + unit * 0.02, b0.y + b0.h * 0.32); g.closePath(); g.fill()
      } else txt(g, th, 'VS', b0.x + b0.w / 2, b0.y + b0.h / 2, Math.min(b0.w * 0.07, b0.h * 0.2) * (1 + 0.08 * settle * Math.sin(t * 3.2)), acc, 'center', 'num', 900)
      break
    }
    case 'steps': {
      card(g, b0, th, unit)
      const n = clamp(Math.round(Number(c.value ?? 3)), 1, 6)
      const cur = clamp(Math.round(Number(c.value ?? 1)), 1, n)
      const many = (c.items?.length ?? 0) >= 2
      const count = many ? n : Math.max(3, Math.min(5, cur + 1))
      const active = many ? count : cur
      const sw = b.w / count
      const rad = Math.min(sw * 0.3, b.h * 0.18)
      for (let i = 0; i < count; i += 1) {
        const a = c01(k * (count + 1) - i)
        const x = b.x + sw * (i + 0.5), y = b.y + b.h * 0.35
        const on = i < active
        g.globalAlpha = 0.3 + 0.7 * a
        g.fillStyle = on ? acc : th.paper; g.strokeStyle = acc; g.lineWidth = Math.max(1.5, unit * 0.003)
        g.beginPath(); g.arc(x, y, rad, 0, TAU); g.fill(); g.stroke()
        txt(g, th, String(i + 1), x, y, rad, on ? onAcc(th) : acc, 'center', 'num', 900)
        if (i === active - 1) pulse(x, y, rad, acc)
        if (i < count - 1) { g.fillStyle = soft; g.fillRect(x + rad + 2, y - 1, sw - rad * 2 - 4, 2) }
      }
      g.globalAlpha = 1
      para(g, th, c.label || title, { x: b.x, y: b.y + b.h * 0.62, w: b.w, h: b.h * 0.34 }, fs * 1.5, ink, 2)
      break
    }
    case 'checklist': {
      card(g, b0, th, unit)
      const items = (c.items?.length ? c.items : c.keywords).slice(0, 4)
      head(title)
      const rh = (b.h - fs * 1.8) / Math.max(1, items.length)
      items.forEach((it, i) => {
        const a = c01(k * (items.length + 1) - i)
        const y = b.y + fs * 1.8 + rh * (i + 0.5)
        g.globalAlpha = 0.3 + 0.7 * a
        icon(g, 'check', b.x + rh * 0.35, y, rh * 0.28, a > 0.5 ? acc : soft, th, a)
        para(g, th, it, { x: b.x + rh * 0.85, y: y - rh * 0.4, w: b.w - rh, h: rh * 0.8 }, rh * 0.5, ink, 1, 'title', 'left')
      })
      g.globalAlpha = 1
      if (items.length) pulse(b.x + rh * 0.35, b.y + fs * 1.8 + rh * (items.length - 0.5), rh * 0.28, acc)
      break
    }
    case 'question': {
      card(g, b0, th, unit, v === 1 ? acc : th.card)
      const col = v === 1 ? onAcc(th) : ink
      g.save(); g.translate(b.x + b.h * 0.3, cy); g.rotate(settle * Math.sin(t * 2.2) * 0.12); g.translate(-(b.x + b.h * 0.3), -cy)
      icon(g, 'q', b.x + b.h * 0.3, cy, b.h * 0.28, v === 1 ? (th.dark ? th.card : th.ink) : acc, th, p)
      g.restore()
      para(g, th, title + '？', { x: b.x + b.h * 0.7, y: b.y, w: b.w - b.h * 0.7, h: b.h }, b.h * 0.24, col, 3, 'title', 'left')
      break
    }
    case 'warning': {
      card(g, b0, th, unit)
      g.save(); g.globalAlpha *= 0.12; g.fillStyle = '#D6453D'; roundPath(g, b0, Math.max(th.radius, 0.02) * unit, th.hand, 7); g.fill(); g.restore()
      // 每 2 秒摇头一次
      const shake = settle * ((t % 2) < 0.35 ? Math.sin((t % 2) * 50) * unit * 0.004 : 0)
      icon(g, 'x', b.x + b.h * 0.3 + shake, cy, b.h * 0.27, '#D6453D', th, p)
      para(g, th, title, { x: b.x + b.h * 0.7, y: b.y, w: b.w - b.h * 0.7, h: b.h }, b.h * 0.26, ink, 2, 'title', 'left')
      break
    }
    case 'tip': {
      card(g, b0, th, unit)
      g.save(); g.globalAlpha *= 0.5 + 0.5 * Math.abs(Math.sin(t * 3)); icon(g, 'bulb', b.x + b.h * 0.28, cy, b.h * 0.24, acc2 === th.paper ? acc : acc2, th, p); g.restore()
      txt(g, th, 'TIP', b.x + b.h * 0.7, b.y + fs, fs, acc, 'left', 'num', 900)
      para(g, th, c.label || title, { x: b.x + b.h * 0.7, y: b.y + fs * 1.8, w: b.w - b.h * 0.7, h: b.h - fs * 2 }, b.h * 0.22, ink, 2, 'title', 'left')
      break
    }
    case 'quote': {
      card(g, b0, th, unit, v === 2 ? th.paper : th.card)
      g.save(); g.translate(b.x + fs, b.y + fs * 1.2); g.rotate(settle * Math.sin(t * 1.4) * 0.1); txt(g, th, '“', 0, 0, b.h * 0.45, acc, 'center', 'title', 900); g.restore()
      const shown = [...title].slice(0, Math.ceil([...title].length * c01(p * 1.3))).join('')
      para(g, th, shown, { x: b.x + b.w * 0.12, y: b.y + b.h * 0.05, w: b.w * 0.82, h: b.h * 0.7 }, b.h * 0.2, ink, 3)
      if (c.who) txt(g, th, '— ' + c.who, b.x + b.w, b.y + b.h * 0.9, fs * 1.1, th.ink2, 'right', 'font', 700)
      break
    }
    case 'person': {
      card(g, b0, th, unit)
      const r = b.h * 0.32
      g.fillStyle = mixColor(acc, th.card, 0.3); g.beginPath(); g.arc(b.x + r * 1.1, cy, r, 0, TAU); g.fill()
      g.fillStyle = th.card; g.beginPath(); g.arc(b.x + r * 1.1, cy - r * 0.25, r * 0.35, 0, TAU); g.fill(); g.beginPath(); g.ellipse(b.x + r * 1.1, cy + r * 0.55, r * 0.6, r * 0.38, 0, Math.PI, 0); g.fill()
      pulse(b.x + r * 1.1, cy, r, acc, 2.4)
      para(g, th, title, { x: b.x + r * 2.5, y: b.y + b.h * 0.12, w: b.w - r * 2.5, h: b.h * 0.42 }, b.h * 0.26, ink, 1, 'title', 'left')
      g.save(); g.globalAlpha *= e
      roundPath(g, { x: b.x + r * 2.5, y: b.y + b.h * 0.6, w: (b.w - r * 2.5) * 0.9, h: b.h * 0.24 }, b.h * 0.12); g.fillStyle = acc; g.fill()
      para(g, th, c.label ?? '', { x: b.x + r * 2.6, y: b.y + b.h * 0.6, w: (b.w - r * 2.5) * 0.85, h: b.h * 0.24 }, fs, onAcc(th), 1, 'font')
      g.restore()
      break
    }
    case 'cause': {
      const w = b0.w * 0.38
      const A = { x: b0.x, y: b0.y + b0.h * 0.15, w, h: b0.h * 0.7 }, B = { x: b0.x + b0.w - w, y: b0.y + b0.h * 0.15, w, h: b0.h * 0.7 }
      card(g, A, th, unit); para(g, th, c.left ?? '', inset2(A), A.h * 0.24, ink, 2)
      const ax0 = A.x + A.w + unit * 0.01, ax1 = B.x - unit * 0.01, ay = b0.y + b0.h / 2
      g.strokeStyle = acc; g.lineWidth = Math.max(2, unit * 0.006); g.lineCap = 'round'
      g.beginPath(); g.moveTo(ax0, ay); g.lineTo(ax0 + (ax1 - ax0) * k, ay); g.stroke()
      // 箭头上一颗亮点沿着从因走到果
      if (settle > 0) { const ph = (t % 1.2) / 1.2; g.fillStyle = th.card; g.beginPath(); g.arc(ax0 + (ax1 - ax0) * ph, ay, Math.max(2, unit * 0.004), 0, TAU); g.fill() }
      if (k > 0.8) { g.fillStyle = acc; g.beginPath(); g.moveTo(ax1, ay); g.lineTo(ax1 - unit * 0.025, ay - unit * 0.02); g.lineTo(ax1 - unit * 0.025, ay + unit * 0.02); g.closePath(); g.fill() }
      g.save(); g.globalAlpha *= c01(k * 2 - 1); card(g, B, th, unit, acc); para(g, th, c.right ?? '', inset2(B), B.h * 0.24, onAcc(th), 2); g.restore()
      break
    }
    case 'subscribe': {
      card(g, b0, th, unit)
      const r = b.h * 0.22
      g.fillStyle = mixColor(ink, th.card, 0.85); g.beginPath(); g.arc(b.x + r, b.y + r * 1.2, r, 0, TAU); g.fill()
      para(g, th, title, { x: b.x + r * 2.4, y: b.y, w: b.w * 0.5, h: r * 1.3 }, fs * 1.2, ink, 1, 'title', 'left')
      txt(g, th, `${rolling(c.value ?? '1000', p)} 位订阅者`, b.x + r * 2.4, b.y + r * 1.7, fs * 0.9, th.ink2, 'left', 'font', 600)
      const bw = b.w * 0.42, bh = b.h * 0.28, bx = b.x + b.w - bw, by = b.y + b.h - bh
      const subbed = p > 0.7
      const press = settle > 0 && (t % 3) < 0.25 ? 0.94 : 1
      g.save(); g.translate(bx + bw / 2, by + bh / 2); g.scale(press, press); g.translate(-(bx + bw / 2), -(by + bh / 2))
      roundPath(g, { x: bx, y: by, w: bw, h: bh }, bh / 2); g.fillStyle = subbed ? soft : '#E02B2B'; g.fill(); g.restore()
      txt(g, th, subbed ? '已订阅' : '订阅', bx + bw / 2, by + bh / 2, bh * 0.45, subbed ? ink : '#FFFFFF', 'center', 'font', 800)
      if (subbed) {
        g.save(); g.translate(bx - bh * 0.7, by + bh / 2); g.rotate(settle * Math.sin(t * 12) * 0.25 * ((t % 2.5) < 0.5 ? 1 : 0)); icon(g, 'bell', 0, 0, bh * 0.4, ink, th, (p - 0.7) / 0.3); g.restore()
      }
      break
    }
    case 'views':
    case 'up':
    case 'down':
    case 'retention': {
      card(g, b0, th, unit)
      const down = c.kind === 'down' || c.kind === 'retention'
      const n = 24
      const fy = (i: number): number => {
        const x = i / (n - 1)
        if (c.kind === 'retention') return 1 - (0.25 + 0.75 * Math.exp(-x * 4.5)) * (v === 1 ? 0.9 : 1) + Math.sin(i) * 0.01
        if (down) return 0.2 + 0.6 * x + Math.sin(i * 1.3) * 0.04
        return 0.85 - 0.7 * x ** (v === 1 ? 2.2 : 1.6) + Math.sin(i * 1.7) * 0.03
      }
      const gx = b.x, gw = b.w, gy = b.y + fs * 1.8, gh = b.h - fs * 2
      head(c.kind === 'views' ? `${c.value ? rolling(c.value, p) + ' ' : ''}播放` : c.kind === 'retention' ? c.label ?? '观众留存' : title)
      g.strokeStyle = soft; g.lineWidth = 1
      for (let i = 0; i < 4; i += 1) { const y = gy + (gh * i) / 3; g.beginPath(); g.moveTo(gx, y); g.lineTo(gx + gw, y); g.stroke() }
      const reach = Math.max(1, Math.floor(k * (n - 1)))
      const lineCol = down && c.kind !== 'retention' ? '#D6453D' : acc
      g.beginPath(); g.moveTo(gx, gy + gh)
      for (let i = 0; i <= reach; i += 1) g.lineTo(gx + (gw * i) / (n - 1), gy + gh * fy(i))
      g.lineTo(gx + (gw * reach) / (n - 1), gy + gh); g.closePath(); g.fillStyle = rgba(lineCol, 0.16); g.fill()
      g.beginPath(); for (let i = 0; i <= reach; i += 1) { const x = gx + (gw * i) / (n - 1), y = gy + gh * fy(i); if (i) g.lineTo(x, y); else g.moveTo(x, y) }
      g.strokeStyle = lineCol; g.lineWidth = Math.max(2, unit * 0.006); g.lineJoin = 'round'; g.stroke()
      const lx = gx + (gw * reach) / (n - 1), ly = gy + gh * fy(reach)
      g.fillStyle = lineCol; g.beginPath(); g.arc(lx, ly, unit * 0.01, 0, TAU); g.fill()
      pulse(lx, ly, unit * 0.012, lineCol, 1.4)
      if (c.kind === 'up' || c.kind === 'down') para(g, th, title, { x: gx, y: c.kind === 'up' ? gy + gh * 0.55 : gy, w: gw * 0.55, h: gh * 0.4 }, fs * 1.4, ink, 2, 'title', 'left')
      break
    }
    case 'thumbnail': {
      const th16 = { x: b0.x, y: b0.y, w: Math.min(b0.w, b0.h * 1.5), h: Math.min(b0.h, b0.w / 1.5) * 0.78 }
      th16.x = b0.x + (b0.w - th16.w) / 2
      card(g, th16, th, unit, mixColor(acc2, th.card, 0.3))
      g.save(); roundPath(g, th16, Math.max(th.radius, 0.02) * unit); g.clip()
      g.fillStyle = rgba(acc, 0.85); g.beginPath(); g.arc(th16.x + th16.w * 0.78, th16.y + th16.h * 0.5, th16.h * 0.42 * (0.6 + 0.4 * k) * (1 + settle * Math.sin(t * 2) * 0.03), 0, TAU); g.fill()
      para(g, th, title, { x: th16.x + th16.w * 0.05, y: th16.y + th16.h * 0.1, w: th16.w * 0.55, h: th16.h * 0.8 }, th16.h * 0.3, ink, 2, 'title', 'left')
      g.restore()
      g.fillStyle = rgba('#000', 0.75); roundPath(g, { x: th16.x + th16.w * 0.8, y: th16.y + th16.h * 0.82, w: th16.w * 0.16, h: th16.h * 0.13 }, 3); g.fill()
      txt(g, th, '12:34', th16.x + th16.w * 0.88, th16.y + th16.h * 0.885, th16.h * 0.075, '#FFFFFF', 'center', 'num', 700)
      g.fillStyle = soft; roundPath(g, { x: th16.x, y: th16.y + th16.h + b0.h * 0.06, w: th16.w * 0.8 * k, h: b0.h * 0.06 }, b0.h * 0.03); g.fill()
      roundPath(g, { x: th16.x, y: th16.y + th16.h + b0.h * 0.15, w: th16.w * 0.5 * k, h: b0.h * 0.05 }, b0.h * 0.025); g.fill()
      break
    }
    case 'search': {
      const h = b0.h * 0.3
      const bar = { x: b0.x, y: b0.y + (b0.h - h) / 2 - b0.h * 0.12, w: b0.w, h }
      card(g, bar, th, unit)
      icon(g, 'search', bar.x + h * 0.55, bar.y + h / 2, h * 0.3, th.ink2, th)
      const shown = [...title].slice(0, Math.ceil([...title].length * c01(p * 1.4))).join('')
      para(g, th, shown, { x: bar.x + h * 1.1, y: bar.y, w: bar.w - h * 1.4, h }, h * 0.45, ink, 1, 'title', 'left')
      // 输入框末尾的块状光标闪烁
      {
        const f0 = fitText(g, th, 'title', shown || ' ', bar.w - h * 1.4, h, 1, h * 0.45)
        g.font = font(th, 'title', f0.size)
        const cw2 = Math.min(bar.w - h * 1.5, g.measureText(f0.lines[0] ?? '').width)
        if (Math.floor(t * 2.2) % 2 === 0) { g.fillStyle = rgba(acc, 0.8); g.fillRect(bar.x + h * 1.1 + cw2 + h * 0.06, bar.y + h * 0.28, h * 0.2, h * 0.44) }
      }
      for (let i = 0; i < 3; i += 1) {
        const a = c01(k * 4 - 1 - i)
        g.globalAlpha = a
        const y = bar.y + h + b0.h * 0.06 + i * b0.h * 0.13
        roundPath(g, { x: bar.x + h * 0.2, y, w: b0.w * (0.7 - i * 0.12), h: b0.h * 0.08 }, b0.h * 0.04); g.fillStyle = i === 0 ? rgba(acc, 0.5) : soft; g.fill()
      }
      g.globalAlpha = 1
      break
    }
    case 'editline': {
      card(g, b0, th, unit, th.dark ? th.card : mixColor(th.ink, '#000000', 0.2))
      const tracks = 3, th3 = (b.h - fs * 2) / tracks
      const fg = th.dark ? th.ink : '#FFFFFF'
      txt(g, th, title, b.x, b.y + fs * 0.6, fs * 1.1, fg, 'left', 'title')
      for (let r = 0; r < tracks; r += 1) {
        let x = b.x
        for (let i = 0; i < 5; i += 1) {
          const w = b.w * (0.1 + ((r * 7 + i * 3) % 5) * 0.035)
          if (x + w > b.x + b.w) break
          roundPath(g, { x: x + 1, y: b.y + fs * 1.6 + r * th3 + th3 * 0.15, w: w - 2, h: th3 * 0.7 }, th3 * 0.15)
          g.fillStyle = [acc, acc2, mixColor(acc, '#FFFFFF', 0.4)][r] as string; g.globalAlpha = 0.85; g.fill(); g.globalAlpha = 1
          x += w + b.w * 0.01
        }
      }
      // 播放头入场时扫到位，停稳后一直往前走
      const px = b.x + b.w * (settle > 0 ? 0.15 + ((0.7 + t * 0.08) % 0.85) : 0.15 + 0.7 * easeInOut(p))
      g.fillStyle = '#FF4D4D'; g.fillRect(px - 1, b.y + fs * 1.4, 2, b.h - fs * 1.4); g.beginPath(); g.moveTo(px - fs * 0.4, b.y + fs * 1.3); g.lineTo(px + fs * 0.4, b.y + fs * 1.3); g.lineTo(px, b.y + fs * 1.8); g.closePath(); g.fill()
      break
    }
    case 'camera': {
      const f = { x: b0.x, y: b0.y, w: b0.w, h: b0.h }
      card(g, f, th, unit, mixColor(th.ink, th.paper, 0.82))
      const L = Math.min(f.w, f.h) * 0.16, m = Math.min(f.w, f.h) * 0.1
      g.strokeStyle = acc; g.lineWidth = Math.max(2, unit * 0.006)
      const breathe = 1 + settle * Math.sin(t * 2.4) * 0.06
      for (const [x, y, sx, sy] of [[f.x + m, f.y + m, 1, 1], [f.x + f.w - m, f.y + m, -1, 1], [f.x + m, f.y + f.h - m, 1, -1], [f.x + f.w - m, f.y + f.h - m, -1, -1]] as Array<[number, number, number, number]>) {
        const s = L * (0.4 + 0.6 * k) * breathe
        g.beginPath(); g.moveTo(x, y + sy * s); g.lineTo(x, y); g.lineTo(x + sx * s, y); g.stroke()
      }
      g.fillStyle = '#E02B2B'; g.globalAlpha = 0.5 + 0.5 * Math.round((Math.sin(t * 4) + 1) / 2); g.beginPath(); g.arc(f.x + m * 2, f.y + m * 2, m * 0.25, 0, TAU); g.fill(); g.globalAlpha = 1
      txt(g, th, 'REC', f.x + m * 2.6, f.y + m * 2, m * 0.4, ink, 'left', 'num', 800)
      para(g, th, title, { x: f.x + f.w * 0.15, y: f.y + f.h * 0.3, w: f.w * 0.7, h: f.h * 0.4 }, f.h * 0.2, ink, 2)
      break
    }
    case 'idea':
    case 'comment': {
      const items = c.kind === 'idea' ? [title, ...c.keywords.filter((x) => x !== title)].slice(0, 3) : [title]
      items.forEach((s, i) => {
        const a = c01(k * (items.length + 1) - i)
        const w = b0.w * (c.kind === 'comment' ? 0.95 : 0.62 - i * 0.06), h = b0.h * (c.kind === 'comment' ? 0.5 : 0.28)
        const x = c.kind === 'comment' ? b0.x : b0.x + (i % 2 ? b0.w - w : 0), y = c.kind === 'comment' ? b0.y + b0.h * 0.2 : b0.y + i * b0.h * 0.34
        g.save(); g.globalAlpha *= a; g.translate(0, (1 - a) * h * 0.4 + settle * Math.sin(t * 1.6 + i * 1.3) * h * 0.06)
        roundPath(g, { x, y, w, h }, h * 0.45, th.hand, i)
        g.moveTo(x + w * 0.15, y + h - 1); g.lineTo(x + w * 0.08, y + h + h * 0.3); g.lineTo(x + w * 0.3, y + h - 1)
        g.fillStyle = i === 0 ? acc : th.card; g.fill(); g.strokeStyle = rgba(th.ink, 0.3); g.lineWidth = 1; g.stroke()
        if (c.kind === 'comment') { g.fillStyle = mixColor(acc2, th.card, 0.2); g.beginPath(); g.arc(x + h * 0.5, y + h / 2, h * 0.28, 0, TAU); g.fill() }
        para(g, th, s, { x: x + (c.kind === 'comment' ? h : h * 0.3), y, w: w - (c.kind === 'comment' ? h * 1.2 : h * 0.6), h }, h * 0.42, i === 0 ? onAcc(th) : ink, 1, 'title')
        g.restore()
      })
      if (c.kind === 'comment') {
        icon(g, 'check', b0.x + b0.w * 0.1, b0.y + b0.h * 0.88, b0.h * 0.07 * (1 + settle * Math.max(0, Math.sin(t * 3)) * 0.15), acc2, th, p)
        txt(g, th, '128 赞', b0.x + b0.w * 0.18, b0.y + b0.h * 0.88, b0.h * 0.08, th.ink2, 'left', 'font', 600)
      }
      break
    }
    case 'target': {
      card(g, b0, th, unit)
      const r = b.h * 0.42, ox = b.x + r * 1.05, oy = cy
      for (let i = 4; i >= 1; i -= 1) { g.fillStyle = i % 2 ? acc : th.paper; g.beginPath(); g.arc(ox, oy, (r * i) / 4, 0, TAU); g.fill() }
      const ar = 1 - easeOut(p) + settle * Math.sin(t * 9) * Math.max(0, 1 - (t % 3) / 0.5) * 0.03
      g.strokeStyle = ink; g.lineWidth = Math.max(2, unit * 0.005); g.beginPath(); g.moveTo(ox + r * (0.2 + ar * 2), oy - r * (0.2 + ar * 2)); g.lineTo(ox + r * (1.1 + ar * 2), oy - r * (1.1 + ar * 2)); g.stroke()
      pulse(ox, oy, r * 0.25, acc, 2)
      para(g, th, title, { x: b.x + r * 2.4, y: b.y, w: b.w - r * 2.4, h: b.h }, b.h * 0.24, ink, 2, 'title', 'left')
      break
    }
    case 'podium': {
      const hs = [0.6, 0.85, 0.45]
      const w = b0.w / 3.3
      ;[1, 0, 2].forEach((rank, i) => {
        const h = b0.h * 0.62 * (hs[i] as number) * easeBack(c01(k * 1.6 - i * 0.15)) * (rank === 0 ? 1 + settle * Math.max(0, Math.sin(t * 3)) * 0.04 : 1)
        const x = b0.x + (b0.w - w * 3.15) / 2 + i * w * 1.07
        const y = b0.y + b0.h - h
        roundPath(g, { x, y, w, h }, unit * 0.008); g.fillStyle = rank === 0 ? acc : mixColor(acc, th.card, 0.55); g.fill()
        txt(g, th, String(rank + 1), x + w / 2, y + Math.min(h * 0.4, w * 0.4), Math.min(w * 0.4, b0.h * 0.16), rank === 0 ? onAcc(th) : ink, 'center', 'num', 900)
      })
      para(g, th, title, { x: b0.x, y: b0.y, w: b0.w, h: b0.h * 0.3 }, b0.h * 0.16, ink, 1)
      break
    }
    case 'hook': {
      card(g, b0, th, unit)
      const sway = Math.sin(t * 2.2) * 0.12
      g.save(); g.translate(b.x + b.h * 0.3, b.y); g.rotate(sway); g.strokeStyle = th.ink2; g.lineWidth = 1; g.beginPath(); g.moveTo(0, 0); g.lineTo(0, b.h * 0.3); g.stroke(); icon(g, 'hook', 0, b.h * 0.55, b.h * 0.25, acc, th, p); g.restore()
      txt(g, th, '前 3 秒', b.x + b.h * 0.7, b.y + fs, fs, acc, 'left', 'num', 900)
      para(g, th, title, { x: b.x + b.h * 0.7, y: b.y + fs * 1.8, w: b.w - b.h * 0.7, h: b.h - fs * 2 }, b.h * 0.22, ink, 2, 'title', 'left')
      break
    }
    case 'loop': {
      card(g, b0, th, unit)
      g.save(); g.translate(b.x + b.h * 0.38, cy); g.rotate(t * 1.8 + k * 2); icon(g, 'loop', 0, 0, b.h * 0.32, acc, th, p); g.restore()
      const days = ['一', '二', '三', '四', '五', '六', '日']
      const dw = (b.w - b.h * 0.85) / 7
      days.forEach((d, i) => {
        const on = i < Math.round(7 * k)
        roundPath(g, { x: b.x + b.h * 0.85 + i * dw, y: b.y + b.h * 0.58, w: dw * 0.82, h: dw * 0.82 }, dw * 0.2); g.fillStyle = on ? acc : soft; g.fill()
        txt(g, th, d, b.x + b.h * 0.85 + i * dw + dw * 0.41, b.y + b.h * 0.58 + dw * 0.41, dw * 0.38, on ? onAcc(th) : th.ink2, 'center', 'font', 700)
      })
      para(g, th, title, { x: b.x + b.h * 0.85, y: b.y, w: b.w - b.h * 0.85, h: b.h * 0.5 }, b.h * 0.2, ink, 1, 'title', 'left')
      break
    }
    case 'define': {
      card(g, b0, th, unit)
      roundPath(g, { x: b.x, y: b.y, w: b.w * 0.36 * (0.5 + 0.5 * k), h: b.h * 0.34 }, b.h * 0.08); g.fillStyle = acc; g.fill()
      // 停稳后词条上扫过一道亮条
      if (settle > 0) { const ph = (t % 2.6) / 2.6; g.save(); roundPath(g, { x: b.x, y: b.y, w: b.w * 0.36, h: b.h * 0.34 }, b.h * 0.08); g.clip(); g.fillStyle = rgba('#FFFFFF', 0.28); g.fillRect(b.x - b.w * 0.1 + ph * b.w * 0.6, b.y, b.w * 0.06, b.h * 0.34); g.restore() }
      para(g, th, title, { x: b.x + b.w * 0.02, y: b.y, w: b.w * 0.32, h: b.h * 0.34 }, b.h * 0.18, onAcc(th), 1)
      txt(g, th, '[ 名词 ]', b.x + b.w * 0.4, b.y + b.h * 0.17, fs, th.ink2, 'left', 'font', 600)
      para(g, th, c.label || c.text, { x: b.x, y: b.y + b.h * 0.42, w: b.w, h: b.h * 0.56 }, fs * 1.2, ink, 3, 'font', 'left')
      break
    }
    default: {
      // 关键词卡：三种变体 = 大字 + 角标 / 色块斜切 / 描框 + 圆点
      const kw = title
      if (v === 1) {
        g.beginPath(); const sk = b0.h * 0.18; g.moveTo(b0.x + sk, b0.y + b0.h * 0.2); g.lineTo(b0.x + b0.w, b0.y + b0.h * 0.2); g.lineTo(b0.x + b0.w - sk, b0.y + b0.h * 0.8); g.lineTo(b0.x, b0.y + b0.h * 0.8); g.closePath(); g.fillStyle = acc; g.fill()
        para(g, th, kw, { x: b0.x + sk, y: b0.y + b0.h * 0.2, w: b0.w - sk * 2, h: b0.h * 0.6 }, b0.h * 0.32, onAcc(th), 1)
      } else {
        card(g, b0, th, unit, v === 2 ? th.paper : th.card)
        if (v === 2) { g.strokeStyle = acc; g.lineWidth = Math.max(2, unit * 0.004); roundPath(g, inset2(b0), Math.max(th.radius, 0.02) * unit); g.stroke() }
        g.save(); g.translate(b.x + fs * 0.9, b.y + fs * 0.8); g.rotate(settle * Math.sin(t * 2) * 0.15); txt(g, th, '#', 0, 0, fs * 1.6, acc, 'center', 'num', 900); g.restore()
        para(g, th, kw, { x: b.x, y: b.y + b.h * 0.15, w: b.w, h: b.h * 0.7 }, b.h * 0.36, ink, 2)
        const rest = c.keywords.filter((x) => x !== kw).slice(0, 2)
        rest.forEach((s, i) => txt(g, th, s, b.x + b.w - i * b.w * 0.3, b.y + b.h * 0.95, fs * 0.9, th.ink2, 'right', 'font', 600))
      }
    }
  }
  g.restore()
}
const inset2 = (b: Box): Box => ({ x: b.x + b.w * 0.08, y: b.y + b.h * 0.1, w: b.w * 0.84, h: b.h * 0.8 })
