/**
 * 像素卡片一帧完整画面：背景场景 → 大卡 → 标题横幅 → 各块（主画面播放器 / 关键词 / 重点词 / 并列词 / 素材 / MG 演示 / 本期进度）→ 字幕块。
 * 每一段只出这一段有的块，版式按「切分树」自动分大小（pixelLayouts.ts）；换段时两段都有的块平滑挪位，
 * 新块按入场动画出来，没了的块按风格的出场方式走，内容变了的块里面重新入场。整片效果 fx-er1-s11–s15 和效果图脚本都调 paintPixelFrame。
 */
import { drawHostCrop } from './hostFraming'
import { hostCrop, type Focus } from './fxEb7TfLayout'
import { drawBanner, drawCard, drawPanel, drawScene, winBarH, type ChromeCtx } from './pixelChrome'
import { drawPxDemo, type PxDemoData } from './pixelDemos'
import { drawPxIconC, type IconPal } from './pixelIcons'
import { clamp01, easeInOut, fitBlock, inset, lerpBox, plain, prog, pxPanel, pxText, setFont, shade, snap, stepped, type Box, type Ctx, type Src } from './pixelKit'
import { pxAutoLayout, pxFrame, pxGeom, type PxFrame } from './pixelLayouts'
import { pxAnimSec, pxExitPose, pxIdle, pxPose, withPxPose } from './pixelMotion'
import type { PxPalette, PxRole, PxTheme } from './pixelThemes'
import { drawPxWords } from './pixelWords'

export type PxScene = {
  t: number
  layout?: string
  kw?: string[]
  em?: string
  list?: string[]
  demo?: string
  data?: PxDemoData
  /** 这一段的素材（第几个素材位，引擎按时间分好） */
  pics?: number[]
  /** 这一段要几格素材（编排写的；引擎据此分素材位） */
  mats?: number
  picCap?: string
  anim?: string
  wk?: string
  we?: string
  wl?: string
  /** 没有真人时主画面位放的演示 */
  alt?: string
  altData?: PxDemoData
  /** 本期进度块：always 一直出 / never 不出；不写 = 内容块 ≤ 2 个时补上 */
  progress?: string
}
export type PxLook = {
  th: PxTheme
  pal: PxPalette
  ip: IconPal
  p: number
  idleAmp: number
  idlePeriod: number
  morph: number
  stagger: number
  labels: boolean
  labelText: Record<PxRole, string>
  decor: number
  title: string
  subtitle: string
  chapters: Array<{ t: number; name: string }>
  player: boolean
  pixelate: number
  faceFrac: number
  capSize: number
  /** 字幕条高度倍数（1 = 原高） */
  capBand: number
  sub: boolean
  matLine: boolean
  bodyFont: string
}
export type PxPict = { img: Src; iw: number; ih: number }
export type PxHost = { snap: Src; content: Box | null; focus: Focus }
export type PxFrameIn = { W: number; H: number; t: number; dur: number; scenes: PxScene[]; look: PxLook; host: PxHost | null; pics: Array<PxPict | null>; sub: string; subT: number }

const ORDER: PxRole[] = ['G', 'P', 'L', 'E', 'K', 'N', 'H']
const CONTENT: PxRole[] = ['K', 'E', 'L', 'P', 'G']
export function presentOf(s: PxScene): Set<PxRole> {
  const out = new Set<PxRole>(['H'])
  if (s.kw?.length) out.add('K')
  if (s.em) out.add('E')
  if ((s.list?.length ?? 0) >= 1) out.add('L')
  if ((s.pics?.length ?? 0) > 0) out.add('P')
  if (s.demo) out.add('G')
  if (s.progress === 'always' || (s.progress !== 'never' && CONTENT.filter((r) => out.has(r)).length <= 3)) out.add('N')
  return out
}
/** 每一段实际用的版式 id（没写就按内容挑，同一个不连用） */
export function layoutsOf(scenes: PxScene[]): string[] {
  const out: string[] = []
  scenes.forEach((s, i) => out.push(s.layout || pxAutoLayout(presentOf(s), i, out[i - 1])))
  return out
}
function key(s: PxScene, r: PxRole): string {
  switch (r) {
    case 'K':
      return 'K' + (s.kw ?? []).join('/') + (s.wk ?? '')
    case 'E':
      return 'E' + (s.em ?? '') + (s.we ?? '')
    case 'L':
      return 'L' + (s.list ?? []).join('/') + (s.wl ?? '')
    case 'P':
      return 'P' + (s.pics ?? []).join(',') + (s.picCap ?? '')
    case 'G':
      return 'G' + (s.demo ?? '') + JSON.stringify(s.data ?? {})
    case 'N':
      return 'N' + (s.progress ?? '')
    default:
      return 'H'
  }
}
const chapterAt = (look: PxLook, t: number): number => {
  let ci = 0
  look.chapters.forEach((c, i) => {
    if (c.t <= t + 1e-6) ci = i
  })
  return ci
}
const mmss = (s: number): string => Math.floor(Math.max(0, s) / 60) + ':' + String(Math.floor(Math.max(0, s)) % 60).padStart(2, '0')

export function frameFor(W: number, H: number, look: PxLook): PxFrame {
  // 字幕条高度：capBand 倍（1 = 原来的高度，9:16 是短边的 0.1、其他 0.085）
  const capH = !look.sub ? 0.0001 : look.capBand === 1 ? undefined : (H / W > 1.4 ? 0.1 : 0.085) * look.capBand
  const fr = pxFrame(W, H, look.p, { capH })
  if (look.th.frame === 'window') {
    // 窗口：标题栏占大卡最上面一条，标题横幅放进窗口里，内容往下让
    const bar = winBarH({ p: look.p, W, H })
    const card = { ...fr.card, y: fr.card.y - fr.banner.h * 0.35, h: fr.card.h + fr.banner.h * 0.35 }
    const banner = { x: card.x + fr.p * 6, y: card.y + bar + fr.p * 4, w: card.w * 0.7, h: fr.banner.h * 0.85 }
    const top = banner.y + banner.h + fr.gap * 0.8
    const content = { ...fr.content, y: top, h: fr.content.y + fr.content.h - top }
    return reband(fr, card, banner, content)
  }
  return fr
}
function reband(fr: PxFrame, card: Box, banner: Box, content: Box): PxFrame {
  const upper = { x: content.x, y: content.y, w: content.w, h: fr.cap.y - fr.gap - content.y }
  return { ...fr, card, banner, content, upper }
}

export function paintPixelFrame(g: Ctx, f: PxFrameIn): void {
  const { W, H, t, look } = f
  const { p, pal, th } = look
  const fr = frameFor(W, H, look)
  const cc: ChromeCtx = { g, W, H, p, pal, ip: look.ip, th, t, decor: look.decor, labels: look.labels, labelText: look.labelText }
  g.save()
  g.imageSmoothingEnabled = false
  drawScene(cc, fr.card)
  drawCard(cc, fr.card)
  const ci0 = chapterAt(look, t)
  drawBanner(cc, fr.banner, look.title, look.subtitle || look.chapters[ci0]?.name || '', stepped(prog(t, 0, 0.4), 5))

  const scenes = f.scenes.length ? f.scenes : [{ t: 0 } as PxScene]
  const lays = layoutsOf(scenes)
  let ci = 0
  scenes.forEach((s, i) => {
    if (s.t <= t + 1e-6) ci = i
  })
  const cur = scenes[ci]!
  const prev = ci > 0 ? scenes[ci - 1] : undefined
  const ts = Math.max(0, t - cur.t)
  const cg = pxGeom(lays[ci]!, fr, presentOf(cur))
  const pg = prev ? pxGeom(lays[ci - 1]!, fr, presentOf(prev)) : null
  const mk = pg ? easeInOut(prog(ts, 0, look.morph)) : 1
  const anims = th.anims
  const anim = cur.anim || anims[ci % anims.length]!
  const firstOf = (r: PxRole): PxScene => {
    let i = ci
    while (i > 0 && key(scenes[i - 1]!, r) === key(cur, r)) i -= 1
    return scenes[i]!
  }
  // 没了的块：按风格出场
  if (pg && prev && ts < 0.35)
    for (const r of ORDER) {
      const pb = pg.boxes[r]
      if (!pb || cg.boxes[r]) continue
      withPxPose(g, pxExitPose(th.exit, ts / 0.3, pb, p), pb, () => panel(g, f, fr, cc, r, prev, pb, Math.max(3, t - prev.t)))
    }
  ORDER.forEach((r, ri) => {
    const b0 = cg.boxes[r]
    if (!b0) return
    const pb = pg?.boxes[r]
    const dy = pxIdle(t, ri, p, look.idleAmp, look.idlePeriod)
    const changed = !prev || key(prev, r) !== key(cur, r)
    const delay = (prev ? 0.08 : 0.15) + ri * look.stagger
    if (pb) {
      const b = snapBoxLoose(lerpBox(pb, b0, mk), p)
      const bb = { ...b, y: b.y + dy }
      if (!changed || r === 'H') return panel(g, f, fr, cc, r, cur, bb, t - firstOf(r).t)
      // 内容换了：外框原地挪，里面的内容按动画重新入场
      panel(g, f, fr, cc, r, cur, bb, ts - delay, (draw) => withPxPose(g, pxPose(anim, prog(ts, delay, pxAnimSec(anim)), bb, p), bb, draw))
    } else {
      const bb = { ...b0, y: b0.y + dy }
      // 主画面块没有上一段可挪（片头）时，入场用时 = 换版式用时
      const sec = r === 'H' ? look.morph : pxAnimSec(anim)
      withPxPose(g, pxPose(anim, prog(ts, delay, sec), bb, p), bb, () => panel(g, f, fr, cc, r, cur, bb, ts - delay - 0.1), pal.accent2)
    }
  })
  if (look.sub && fr.cap.h > p * 4) caption(g, f, fr, cc)
  g.restore()
}
const snapBoxLoose = (b: Box, p: number): Box => ({ x: snap(b.x, p), y: snap(b.y, p), w: snap(b.w, p), h: snap(b.h, p) })

/** 画一块：外框 + 分区标题 + 内容；inner 给了就只把内容交给它（内容换了时重新入场用） */
function panel(g: Ctx, f: PxFrameIn, fr: PxFrame, cc: ChromeCtx, r: PxRole, s: PxScene, b: Box, ts: number, inner?: (draw: () => void) => void): void {
  const box = drawPanel(cc, r, b)
  const draw = (): void => content(g, f, fr, r, s, box, ts)
  if (inner) inner(draw)
  else draw()
}

function content(g: Ctx, f: PxFrameIn, fr: PxFrame, r: PxRole, s: PxScene, b: Box, ts: number): void {
  const { look } = f
  const { p, pal, th } = look
  const wc = { g, p, pal, ip: look.ip, font: look.bodyFont, t: ts, notch: th.notch, icon: th.icons.K }
  const dc = { g, p, pal, ip: look.ip, font: look.bodyFont, th, t: ts, pics: f.pics }
  switch (r) {
    case 'H':
      return player(g, f, fr, s, b, ts)
    case 'K':
      return drawPxWords(wc, s.wk || th.words.K, s.kw ?? [], inset(b, p * 2))
    case 'E':
      return drawPxWords({ ...wc, icon: th.icons.E }, s.we || th.words.E, s.em ? [s.em] : [], inset(b, p * 3, p * 2))
    case 'L':
      return drawPxWords({ ...wc, icon: th.icons.L }, s.wl || th.words.L, s.list ?? [], inset(b, p * 2))
    case 'G':
      return drawPxDemo(dc, s.demo ?? 'g01', inset(b, p * 2), s.data ?? {})
    case 'P':
      return tiles(g, f, s, b, ts)
    case 'N':
      return progress(g, f, b)
  }
}

/** 主画面：像素播放器（画面 + 进度条 + 暂停 / 全屏图标）；没有真人时放演示 */
function player(g: Ctx, f: PxFrameIn, fr: PxFrame, s: PxScene, b: Box, ts: number): void {
  const { look } = f
  const { p, pal } = look
  const bar = look.player ? snap(Math.max(p * 6, Math.min(fr.S * 0.034, b.h * 0.12)), p) : 0
  const scr = { x: b.x, y: b.y, w: b.w, h: b.h - bar }
  pxPanel(g, b, p, { fill: pal.capBg, notch: 1 })
  if (f.host?.content) {
    g.save()
    g.beginPath()
    g.rect(scr.x + p, scr.y + p, scr.w - p * 2, scr.h - p)
    g.clip()
    const win = { x: scr.x + p, y: scr.y + p, w: scr.w - p * 2, h: scr.h - p }
    const small = win.w * win.h < fr.W * fr.H * 0.06
    const crop = hostCrop(f.host.content, win, f.host.focus, 1, small ? look.faceFrac * 1.15 : look.faceFrac)
    if (look.pixelate > 0 && typeof document !== 'undefined') {
      // 主画面像素化：先画到小图再放大，不做平滑
      const k = Math.max(2, Math.round(p * (1 + look.pixelate * 3)))
      const cv = pixCanvas(Math.max(1, Math.round(win.w / k)), Math.max(1, Math.round(win.h / k)))
      const cx = cv.getContext('2d')
      if (cx) {
        cx.imageSmoothingEnabled = true
        drawHostCrop(cx, f.host.snap, f.host.content, crop, { x: 0, y: 0, w: cv.width, h: cv.height })
        g.imageSmoothingEnabled = false
        g.drawImage(cv, 0, 0, cv.width, cv.height, win.x, win.y, win.w, win.h)
      }
    } else {
      g.imageSmoothingEnabled = true
      drawHostCrop(g, f.host.snap, f.host.content, crop, win)
    }
    g.restore()
  } else {
    pxPanel(g, inset(scr, p), p, { fill: pal.panel, notch: 0 })
    drawPxDemo({ g, p, pal, ip: look.ip, font: look.bodyFont, th: look.th, t: ts, pics: f.pics }, s.alt || 'g25', inset(scr, p * 4), s.altData ?? {})
  }
  if (!bar) return
  const cb = { x: b.x + p * 2, y: b.y + b.h - bar, w: b.w - p * 4, h: bar }
  const ic = bar * 0.55
  // 暂停两竖条
  g.fillStyle = '#FFFFFF'
  g.fillRect(snap(cb.x + p * 2, p), snap(cb.y + (bar - ic) / 2, p), p * 2, snap(ic, p))
  g.fillRect(snap(cb.x + p * 5, p), snap(cb.y + (bar - ic) / 2, p), p * 2, snap(ic, p))
  const tx = mmss(f.t) + ' / ' + mmss(f.dur)
  const showTime = b.w > fr.S * 0.45
  const tw = showTime ? pxText(g, tx, cb.x + cb.w - bar * 1.3, cb.y + bar / 2, bar * 0.48, { family: '"Fusion Pixel 12px Proportional SC", monospace', weight: 400, color: '#FFFFFF', align: 'right' }) : 0
  const pb = { x: cb.x + p * 10, y: cb.y + bar / 2 - p, w: cb.w - p * 10 - bar * 1.6 - tw - p * 3, h: p * 2 }
  g.fillStyle = shade(pal.capBg, 0.3)
  g.fillRect(snap(pb.x, p), snap(pb.y, p), snap(pb.w, p), pb.h)
  const k = clamp01(f.t / Math.max(0.1, f.dur))
  g.fillStyle = pal.accent
  g.fillRect(snap(pb.x, p), snap(pb.y, p), snap(pb.w * k, p), pb.h)
  g.fillStyle = '#FFFFFF'
  g.fillRect(snap(pb.x + pb.w * k - p * 1.5, p), snap(pb.y - p, p), p * 3, p * 4)
  // 全屏图标：四个角
  const fx = cb.x + cb.w - bar * 0.75,
    fy = cb.y + bar / 2,
    q = snap(bar * 0.22, p)
  g.fillStyle = '#FFFFFF'
  for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) {
    const x = fx + sx * q,
      y = fy + sy * q
    g.fillRect(snap(x - (sx > 0 ? p * 2 : 0), p), snap(y - (sy > 0 ? p : 0), p), p * 2, p)
    g.fillRect(snap(x - (sx > 0 ? p : 0), p), snap(y - (sy > 0 ? p * 2 : 0), p), p, p * 2)
  }
}
let pixCv: HTMLCanvasElement | null = null
function pixCanvas(w: number, h: number): HTMLCanvasElement {
  pixCv ??= document.createElement('canvas')
  if (pixCv.width !== w) pixCv.width = w
  if (pixCv.height !== h) pixCv.height = h
  return pixCv
}

/** 素材格：1–3 格像素相框，素材慢慢横移（不放大），可带一行图注 */
function tiles(g: Ctx, f: PxFrameIn, s: PxScene, b: Box, ts: number): void {
  const { look } = f
  const { p, pal } = look
  const ids = s.pics?.length ? s.pics : [0]
  const n = Math.min(3, ids.length)
  // 一排还是一列：哪种排法每格更接近 4:3 就用哪种
  const asp = (w: number, h: number): number => Math.abs(Math.log(w / Math.max(1, h) / 1.33))
  const row = asp(b.w / n, b.h) <= asp(b.w, b.h / n)
  const capH = s.picCap ? snap(Math.min(b.h * 0.16, p * 9), p) : 0
  const area = { ...b, h: b.h - capH - (capH ? p * 2 : 0) }
  const gap = p * 3
  for (let i = 0; i < n; i += 1) {
    const k = stepped(prog(ts, 0.05 + i * 0.15, 0.3), 5)
    if (k <= 0) continue
    const r = row
      ? { x: area.x + (i * (area.w - gap * (n - 1))) / n + i * gap, y: area.y, w: (area.w - gap * (n - 1)) / n, h: area.h }
      : { x: area.x, y: area.y + (i * (area.h - gap * (n - 1))) / n + i * gap, w: area.w, h: (area.h - gap * (n - 1)) / n }
    const rr = { ...r, y: r.y + snap((1 - k) * p * 6, p) }
    g.save()
    g.globalAlpha *= Math.min(1, k * 2)
    const inner = pxPanel(g, rr, p, { fill: pal.panel, line: look.matLine ? pal.panelLine : undefined, notch: 1, shadow: pal.shadow })
    const pic = f.pics[ids[i] ?? 0] ?? null
    const ib = inset(inner, p)
    g.beginPath()
    g.rect(ib.x, ib.y, ib.w, ib.h)
    g.clip()
    if (pic) {
      const sc = Math.max(ib.w / pic.iw, ib.h / pic.ih)
      const w = pic.iw * sc,
        h = pic.ih * sc
      const drift = (w - ib.w) * (0.5 + 0.5 * Math.sin(ts * 0.3 + i))
      g.imageSmoothingEnabled = true
      g.drawImage(pic.img, ib.x - drift, ib.y + (ib.h - h) / 2, w, h)
    } else {
      g.fillStyle = pal.accentSoft
      g.fillRect(ib.x, ib.y, ib.w, ib.h)
      drawPxIconC(g, ['image', 'film', 'music'][i % 3]!, ib.x + ib.w / 2, ib.y + ib.h / 2, Math.min(ib.w, ib.h) * 0.45, look.ip)
    }
    g.restore()
  }
  if (capH) {
    const cb = { x: b.x + b.w * 0.1, y: b.y + b.h - capH, w: b.w * 0.8, h: capH }
    const ci = pxPanel(g, cb, p, { fill: pal.accentSoft, line: pal.accentDark, notch: 2 })
    pxText(g, s.picCap ?? '', ci.x + ci.w / 2, ci.y + ci.h / 2, ci.h * 0.62, { family: look.bodyFont, weight: 800, color: pal.accentDark, align: 'center', maxW: ci.w * 0.92 })
  }
}

/** 本期进度：章节清单（当前章高亮）+ 整片进度条 */
function progress(g: Ctx, f: PxFrameIn, b: Box): void {
  const { look } = f
  const { p, pal } = look
  const chs = look.chapters.length ? look.chapters : [{ t: 0, name: look.title || '本期内容' }]
  const ci = chapterAt(look, f.t)
  const barH = p * 3
  const list = { ...b, h: b.h - barH - p * 4 }
  const n = Math.min(chs.length, Math.max(1, Math.floor(list.h / (p * 9))))
  const from = Math.max(0, Math.min(chs.length - n, ci - 1))
  const rh = list.h / n
  const fs = Math.min(rh * 0.55, b.w * 0.09)
  chs.slice(from, from + n).forEach((c, k) => {
    const i = from + k
    const y = list.y + k * rh + rh / 2
    const now = i === ci
    const d = fs * 1.1
    pxPanel(g, { x: list.x + p, y: y - d / 2, w: d, h: d }, p, { fill: i < ci ? pal.accent : now ? pal.accent2 : pal.panel, line: pal.panelLine, notch: 1 })
    if (i < ci) drawPxIconC(g, 'check', list.x + p + d / 2, y, d * 0.85, { ...look.ip, a: '#FFFFFF', o: pal.accentDark })
    pxText(g, c.name, list.x + p * 3 + d, y, fs, { family: look.bodyFont, weight: now ? 900 : 700, color: now ? pal.ink : pal.mute, maxW: list.w - d - p * 4 })
  })
  const pb = { x: b.x + p, y: b.y + b.h - barH - p, w: b.w - p * 2, h: barH }
  g.fillStyle = shade(pal.panel, -0.1)
  g.fillRect(snap(pb.x, p), snap(pb.y, p), snap(pb.w, p), pb.h)
  g.fillStyle = pal.accent
  g.fillRect(snap(pb.x, p), snap(pb.y, p), snap(pb.w * clamp01(f.t / Math.max(0.1, f.dur)), p), pb.h)
}

/** 字幕块：分区标题 + 深色胶囊白字；字幕里的 **重点** 用第二强调色 */
function caption(g: Ctx, f: PxFrameIn, fr: PxFrame, cc: ChromeCtx): void {
  const { look } = f
  const { p, pal, th } = look
  const box = drawPanel(cc, 'C', fr.cap)
  const text = f.sub.trim()
  const light = th.key === 's13' || th.key === 's14'
  const pill = { x: box.x + p * 3, y: box.y + p, w: box.w - p * 6, h: box.h - p * 2 }
  const k = easeInOut(clamp01(f.subT / 0.2))
  const bg = light ? '#FFFFFF' : pal.capBg
  const ink = light ? pal.ink : pal.capInk
  const inner = pxPanel(g, pill, p, { fill: bg, line: light ? pal.panelLine : undefined, notch: 2 })
  // 两端的括号装饰（参考图字幕胶囊两边的金色短线）
  g.fillStyle = pal.accent2
  for (const sx of [pill.x - p * 3, pill.x + pill.w + p]) {
    g.fillRect(snap(sx, p), snap(pill.y + pill.h * 0.3, p), p * 2, p)
    g.fillRect(snap(sx, p), snap(pill.y + pill.h * 0.6, p), p * 2, p)
  }
  if (!text) {
    for (let i = 0; i < 3; i += 1) if (Math.floor(f.t * 3 + i) % 3 !== 0) g.fillRect(snap(inner.x + inner.w / 2 + (i - 1) * p * 4, p), snap(inner.y + inner.h / 2, p), p * 2, p * 2)
    return
  }
  g.save()
  g.globalAlpha *= clamp01(k * 1.4)
  const fs0 = Math.min(inner.h * 0.62, fr.S * 0.05) * look.capSize
  const fit = fitBlock(g, plain(text), inset(inner, p * 3, p), fs0, 800, look.bodyFont, fr.portrait ? 2 : 1)
  setFont(g, fit.size, 800, look.bodyFont)
  const keys = text.split('**').filter((_, i) => i % 2 === 1)
  const y0 = inner.y + inner.h / 2 - ((fit.lines.length - 1) * fit.size * 1.25) / 2 + (1 - k) * p * 3
  fit.lines.forEach((line, i) => {
    const y = y0 + i * fit.size * 1.25
    const w = g.measureText(line).width
    let x = inner.x + inner.w / 2 - w / 2
    // 一段一段画：重点词换色
    const parts = splitKeys(line, keys)
    for (const [seg, hot] of parts) {
      pxText(g, seg, x, y, fit.size, { family: look.bodyFont, weight: 800, color: hot ? pal.accent2 : ink })
      x += g.measureText(seg).width
      setFont(g, fit.size, 800, look.bodyFont)
    }
  })
  g.restore()
}
function splitKeys(line: string, keys: string[]): Array<[string, boolean]> {
  if (!keys.length) return [[line, false]]
  const out: Array<[string, boolean]> = []
  let rest = line
  while (rest) {
    let at = -1,
      hit = ''
    for (const k of keys) {
      const i = k ? rest.indexOf(k) : -1
      if (i >= 0 && (at < 0 || i < at)) {
        at = i
        hit = k
      }
    }
    if (at < 0) {
      out.push([rest, false])
      break
    }
    if (at > 0) out.push([rest.slice(0, at), false])
    out.push([hit, true])
    rest = rest.slice(at + hit.length)
  }
  return out
}
