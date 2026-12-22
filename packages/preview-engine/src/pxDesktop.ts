/**
 * 简约演示 风格12「像素窗口台」：一台像素电脑的桌面。
 * - 主画面是播放器窗口；关键词 / 重点词 / 并列词是桌面图标、对话框、资源管理器这类系统界面（pxDesktopWords.ts，21 种）；
 * - 素材在图片查看器里；MG 演示是 25 种软件窗口（pxDesktopDemos.ts）；
 * - 字幕在任务栏上（9:16 的任务栏浮在离底部约 1/3 处）；
 * - 版式 40 种（c 播放器大窗 20、m 播放器小窗 20），动画 20 种（从任务栏升起、先出标题栏再展开、光标拖进来……）。
 */
import { drawPxIconC } from './pixelIcons'
import { clamp01, easeOut, fitBlock, inset, lerp, plain, prog, pxPanel, pxText, shade, snap, stepped, type Box, type Ctx } from './pixelKit'
import type { PxFrameIn, PxScene } from './pixelScene'
import type { PxRole } from './pixelThemes'
import { blinked, chapterAt, composeFrame, drawHost, drawPic, faded, lay, lookOf, masked, picArOf, picsAtOnce, pickLayout, slid, solveLayout, type LayoutRow, type StyleAnim, type StyleSpec } from './pxStyleKit'
import { DBODY, DFONT, cursor, dframe, dpal, segText, titleH, win, type DCtx } from './pxDesktopChrome'
import { DESK_WORDS, deskEmphasis, deskKeywords, deskList } from './pxDesktopWords'
import { DESK_DEMOS, deskDemo } from './pxDesktopDemos'

export { DESK_WORDS, DESK_DEMOS, segText }
export const DESK_LAYOUTS: LayoutRow[] = [
  lay('c01', '播放器居左 · 右边一列窗口', '[H1.6 (E K L G P N)1]'),
  lay('c02', '播放器居右 · 左边一列窗口', '[(E K L G P N)1 H1.6]'),
  lay('c03', '上排播放器 + 提示 · 下排四窗', '([H1.6 (E K)1]1.5 [G L P N]1)'),
  lay('c04', '下排播放器 · 上排四窗', '([G L P N]1 [H1.6 (E K)1]1.5)'),
  lay('c05', '播放器居中 · 两侧窗口', '[(K L N)0.8 H1.7 (E G P)1]'),
  lay('c06', '三层 · 播放器横在中间', '([E K N]0.55 H1.6 [G L P]0.9)'),
  lay('c07', '播放器 + 右边三排两窗', '[H1.5 ([E K] [G P] [L N])1.1]'),
  lay('c08', '左边三排两窗 + 播放器', '[([E K] [G P] [L N])1.1 H1.5]'),
  lay('c09', '播放器 + 演示并排 · 底下一排小窗', '([H1.8 G1.1]1.6 [E K L P N]0.7)'),
  lay('c10', '顶上一排小窗 · 演示 + 播放器', '([E K L P N]0.7 [G1.1 H1.8]1.6)'),
  lay('c11', '播放器下挂两图标 · 右栏四窗', '[(H1.6 [K E]0.6)1.5 (G1.3 L1 P1 N0.5)1]'),
  lay('c12', '左栏四窗 · 播放器下挂两图标', '[(G1.3 L1 P1 N0.5)1 (H1.6 [K E]0.6)1.5]'),
  lay('c13', '播放器叠图片查看器 · 右栏', '[(H1.5 P0.9)1.4 (E0.6 G1.4 [K L N])1.1]'),
  lay('c14', '播放器 + 提示叠演示 · 底下一排', '([H1.5 (E G1.2)1]1.5 [K L P N]0.7)'),
  lay('c15', '左边图标列 · 播放器下面三窗', '[(E0.6 K0.6 N0.5)0.7 (H1.6 [G P L]0.8)1.6]'),
  lay('c16', '播放器下面三窗 · 右边图标列', '[(H1.6 [G P L]0.8)1.6 (E0.6 K0.6 N0.5)0.7]'),
  lay('c17', '中间大播放器 · 两边各两窗 · 底下一条', '([(E K)0.8 H1.8 (G P)1]1.5 [L N]0.5)'),
  lay('c18', '大播放器 · 右栏上下叠', '[H1.8 ((E K)0.8 G1.2 [P L N]0.8)1]'),
  lay('c19', '播放器 + 提示 · 底下三窗', '([H1.6 (E [K N])0.9]1.4 [L1 G1.3 P1]1)'),
  lay('c20', '左列表 · 中播放器 · 右三窗', '[(L N)0.6 (H1.6 E0.5)1.6 (K G1.2 P)1]'),
  lay('m01', '小播放器左上 · 软件窗占大头', '[(H1 K0.7 N0.5)0.8 (E0.6 G2 [L P])2]'),
  lay('m02', '软件窗占大头 · 小播放器右上', '[(E0.6 G2 [L P])2 (H1 K0.7 N0.5)0.8]'),
  lay('m03', '上排小播放器 + 两窗 · 下面大演示', '([H1 E1 K1]0.8 [G2 (L P N)1]1.6)'),
  lay('m04', '上面大演示 · 下排小播放器 + 两窗', '([G2 (L P N)1]1.6 [H1 E1 K1]0.8)'),
  lay('m05', '演示 + 图片查看器 · 右边一列', '[(G1.6 P1)1.6 (H1 E0.6 K0.6 L0.8 N0.4)1]'),
  lay('m06', '左边一列 · 演示 + 图片查看器', '[(H1 E0.6 K0.6 L0.8 N0.4)1 (G1.6 P1)1.6]'),
  lay('m07', '演示 + 图片并排 · 底下一排', '([G1.6 P1.1]1.5 [H1 (E K)1 L1 N0.6]0.9)'),
  lay('m08', '顶上一排 · 图片 + 演示并排', '([H1 (E K)1 L1 N0.6]0.9 [P1.1 G1.6]1.5)'),
  lay('m09', '演示居中 · 播放器在右上', '[(K E L)0.9 G2 (H1 P1 N0.5)1]'),
  lay('m10', '播放器在左上 · 演示居中', '[(H1 P1 N0.5)1 G2 (K E L)0.9]'),
  lay('m11', '上排两图标 + 小播放器 · 下面演示', '([E K H0.9]0.8 [G1.8 (L P N)1]1.6)'),
  lay('m12', '超大演示 · 右边一列小窗', '[G2.2 (H1 E0.6 K0.6 [L P] N0.4)1]'),
  lay('m13', '左边一列小窗 · 超大演示', '[(H1 E0.6 K0.6 [L P] N0.4)1 G2.2]'),
  lay('m14', '演示 + 列表 + 图片 · 底下小播放器', '([G1.4 L1 P1]1.4 [H0.9 E1 K1 N0.6]0.8)'),
  lay('m15', '图片 + 演示 · 底下小播放器', '([P1.4 G1.6]1.4 [H0.9 (E K)1 L1 N0.6]0.8)'),
  lay('m16', '演示压着两窗 · 右边小播放器', '[(G1.6 [L P]1)1.6 (H1 E0.7 K0.7 N0.5)0.9]'),
  lay('m17', '左边小播放器 · 演示压着两窗', '[(H1 E0.7 K0.7 N0.5)0.9 (G1.6 [L P]1)1.6]'),
  lay('m18', '小播放器 + 大演示 + 提示 · 底下一排', '([H0.9 G2 (E K)1]1.3 [L P N]0.7)'),
  lay('m19', '顶上一排 · 提示 + 大演示 + 小播放器', '([L P N]0.7 [(E K)1 G2 H0.9]1.3)'),
  lay('m20', '左边演示叠列表 · 右边小播放器叠图片', '[(E0.7 G1.6 L1)1.5 (H1 K0.7 P1.2 N0.4)1]')
]

function bg(g: Ctx, f: PxFrameIn): void {
  const { W, H } = f
  const p = f.look.p
  const P = dpal(f)
  const fr = dframe(f)
  const bands = 9
  for (let i = 0; i < bands; i += 1) {
    g.fillStyle = shade(P.accentSoft, -0.04 * (bands - i) + 0.1)
    g.fillRect(0, snap((H * i) / bands, p), W, snap(H / bands, p) + p)
  }
  g.fillStyle = shade(P.accent2, 0.3)
  const sun = snap(Math.min(W, H) * 0.08, p)
  g.fillRect(snap(W * 0.82, p), snap(H * 0.1, p), sun, sun)
  for (const [k, col] of [[0.55, shade(P.accent, 0.35)], [0.7, P.accent]] as const) {
    g.fillStyle = col
    for (let x = 0; x < W; x += p * 2) {
      const h = (Math.sin(x / (W * 0.13) + k * 7) * 0.5 + 0.5) * H * 0.12 + H * (k - 0.45) * 0.4
      g.fillRect(x, snap(H * (0.58 + k * 0.15) - h, p), p * 2, H)
    }
  }
  if (fr.icons && f.look.decor > 0) {
    const items: Array<[string, string]> = [['monitor', '我的电脑'], ['folder', '素材库'], ['clipboard', '策划.txt'], ['music', '配乐'], ['gear', '设置']]
    const cell = Math.min(fr.icons.h / items.length, fr.icons.w)
    items.forEach(([ic, name], i) => {
      const cx = fr.icons!.x + fr.icons!.w / 2,
        cy = fr.icons!.y + cell * (i + 0.42)
      drawPxIconC(g, ic, cx, cy, cell * 0.5 * Math.min(1.3, f.look.decor), f.look.ip)
      pxText(g, name, cx, cy + cell * 0.38, cell * 0.17, { family: DFONT(f), color: '#FFFFFF', align: 'center', shadow: P.line, p, maxW: fr.icons!.w })
    })
  }
  const bar = fr.bar
  const bi = pxPanel(g, bar, p, { fill: P.line, notch: fr.portrait ? 2 : 0 })
  const sb = { x: bi.x + p * 2, y: bi.y + p * 2, w: bi.h * 1.9, h: bi.h - p * 4 }
  pxPanel(g, sb, p, { fill: P.accent, line: shade(P.accent, -0.3), notch: 1, hi: shade(P.accent, 0.3) })
  pxText(g, '开始', sb.x + sb.w / 2, sb.y + sb.h / 2, sb.h * 0.5, { family: DFONT(f), weight: 700, color: '#FFFFFF', align: 'center' })
    // 9:16 的任务栏短：只留开始按钮，其余都给字幕
  if (fr.portrait) return
  ;['camera', 'folder', 'chat'].forEach((ic, i) => drawPxIconC(g, ic, sb.x + sb.w + bi.h * (0.7 + i * 0.95), bi.y + bi.h / 2, bi.h * 0.55, { ...f.look.ip, o: '#FFFFFF' }))
  const clock = `${Math.floor(f.t / 60)}:${String(Math.floor(f.t) % 60).padStart(2, '0')}`
  pxText(g, clock, bi.x + bi.w - p * 4, bi.y + bi.h / 2, bi.h * 0.42, { family: DFONT(f), color: '#FFFFFF', align: 'right' })
}

function caption(g: Ctx, f: PxFrameIn): void {
  const fr = dframe(f)
  const p = f.look.p
  const P = dpal(f)
  const bi = inset(fr.bar, p * 2)
  const x0 = bi.x + bi.h * (fr.portrait ? 2.2 : 6.1),
    x1 = bi.x + bi.w - (fr.portrait ? p * 2 : bi.h * 2.2)
  const box = { x: x0, y: bi.y + p, w: x1 - x0, h: bi.h - p * 2 }
  pxPanel(g, box, p, { fill: shade(P.line, 0.15), line: shade(P.line, 0.35), notch: 1 })
  const text = f.sub.trim()
  if (!text) return
  drawPxIconC(g, 'play', box.x + box.h * 0.55, box.y + box.h / 2, box.h * 0.55, f.look.ip)
  const area = { x: box.x + box.h * 1.1, y: box.y, w: box.w - box.h * 1.4, h: box.h }
  // 任务栏窄：字号调大时允许折成两行
  const fit = fitBlock(g, plain(text), area, area.h * 0.62 * f.look.capSize, 700, DBODY(f), f.look.capSize > 1.05 ? 2 : 1)
  if (fit.lines.length <= 1) return segText(g, text, area.x + area.w / 2, area.y + area.h / 2, fit.size, DBODY(f), '#FFFFFF', P.accent2)
  fit.lines.forEach((ln, i) => segText(g, ln, area.x + area.w / 2, area.y + area.h / 2 + (i - (fit.lines.length - 1) / 2) * fit.size * 1.15, fit.size, DBODY(f), '#FFFFFF', P.accent2))
}

function geo(s: PxScene, i: number, f: PxFrameIn) {
  const fr = dframe(f)
  const l = pickLayout(DESK_LAYOUTS, s, i)
  return solveLayout(s, l[2], l[3], fr.work, fr.lower, snap(Math.min(f.W, f.H) * 0.03, f.look.p), picArOf(s, f))
}

function role(g: Ctx, r: PxRole, s: PxScene, b: Box, ts: number, f: PxFrameIn): void {
  const p = f.look.p
  const c: DCtx = { g, p, f, S: Math.min(f.W, f.H) }
  const P = dpal(f)
  if (r === 'H') {
    const inner = win(c, b, `${f.look.title}.mp4 - ${f.look.subtitle || chapterAt(f).list[chapterAt(f).i]?.name || '播放器'}`, 'camera')
    const bar = f.look.player ? snap(Math.max(p * 7, inner.h * 0.11), p) : 0
    const scr = { x: inner.x, y: inner.y, w: inner.w, h: inner.h - bar - (bar ? p : 0) }
    g.fillStyle = '#111'
    g.fillRect(scr.x, scr.y, scr.w, scr.h)
    drawHost(g, f, scr, () => drawPxIconC(g, 'play', scr.x + scr.w / 2, scr.y + scr.h / 2, Math.min(scr.w, scr.h) * 0.3, f.look.ip))
    if (!bar) return
    const cb = { x: inner.x, y: inner.y + inner.h - bar, w: inner.w, h: bar }
    g.fillStyle = shade(P.panel, -0.06)
    g.fillRect(cb.x, cb.y, cb.w, cb.h)
    drawPxIconC(g, 'play', cb.x + bar * 0.6, cb.y + bar / 2, bar * 0.7, f.look.ip)
    const pb = { x: cb.x + bar * 1.3, y: cb.y + bar / 2 - p, w: cb.w - bar * 3.6, h: p * 2 }
    g.fillStyle = shade(P.panel, -0.25)
    g.fillRect(pb.x, pb.y, pb.w, pb.h)
    const k = clamp01(f.t / Math.max(0.1, f.dur))
    g.fillStyle = P.accent
    g.fillRect(pb.x, pb.y, snap(pb.w * k, p), pb.h)
    pxPanel(g, { x: pb.x + pb.w * k - p * 2, y: pb.y - p * 2, w: p * 4, h: p * 6 }, p, { fill: '#FFFFFF', line: P.line, notch: 0 })
    drawPxIconC(g, 'music', cb.x + cb.w - bar * 1.6, cb.y + bar / 2, bar * 0.65, f.look.ip)
    return
  }
  if (r === 'K') return deskKeywords(c, b, s.kw ?? [], ts, lookOf(s.wk, DESK_WORDS, 'w01'))
  if (r === 'E') return deskEmphasis(c, b, s.em ?? '', ts, lookOf(s.we, DESK_WORDS, 'w08'))
  if (r === 'L') return deskList(c, b, s.list ?? [], ts, lookOf(s.wl, DESK_WORDS, 'w15'))
  if (r === 'P') {
    const inner = win(c, b, '图片查看器' + (s.picCap ? ' - ' + s.picCap : ''), 'image')
    const ids = s.pics?.length ? s.pics : [0]
    const ar = picArOf(s, f)
    const strip = ids.length > 1 ? snap(Math.min(inner.h * 0.18, c.S * 0.07), p) : 0
    const main = { ...inner, h: inner.h - strip - (strip ? p * 2 : 0) }
    const k = picsAtOnce(main, ids.length, ar, p * 2)
    const cur = Math.floor(Math.max(0, ts) / 2.2) % ids.length
    if (k > 1) {
      const cw = (main.w - p * 2 * (k - 1)) / k
      ids.slice(0, k).forEach((id, j) => drawPic(g, f, { x: main.x + j * (cw + p * 2), y: main.y, w: cw, h: main.h }, id, ts, () => placeholder(c, main)))
    } else drawPic(g, f, main, ids[cur] ?? 0, ts, () => placeholder(c, main))
    if (strip && k === 1) {
      const tw = Math.min(strip * 1.6, (inner.w - p * 2 * (ids.length - 1)) / ids.length)
      ids.forEach((id, i) => {
        const tb = { x: inner.x + i * (tw + p * 2), y: inner.y + inner.h - strip, w: tw, h: strip }
        drawPic(g, f, tb, id, 0, () => placeholder(c, tb))
        if (i === cur) pxPanel(g, tb, p, { line: P.accent2, lw: 1, notch: 0 })
      })
    }
    return
  }
  if (r === 'N') {
    const inner = win(c, b, '任务管理器 · 本期进度', 'gear', false)
    const { list: chs, i: ci } = chapterAt(f)
    const n = Math.min(chs.length, Math.max(1, Math.floor(inner.h / (p * 9))))
    const from = Math.max(0, Math.min(chs.length - n, ci - 1))
    const rh = inner.h / n
    chs.slice(from, from + n).forEach((ch, k) => {
      const i = from + k
      const y = inner.y + k * rh
      const fs = Math.min(rh * 0.42, inner.w * 0.07)
      pxText(g, ch.name, inner.x + p, y + rh * 0.35, fs, { family: DBODY(f), weight: i === ci ? 800 : 500, color: i === ci ? P.ink : P.mute, maxW: inner.w * 0.45 })
      const bb = { x: inner.x + inner.w * 0.5, y: y + rh * 0.25, w: inner.w * 0.48, h: Math.max(p * 2, rh * 0.22) }
      g.fillStyle = shade(P.panel, -0.15)
      g.fillRect(bb.x, bb.y, bb.w, bb.h)
      g.fillStyle = i < ci ? P.accent : i === ci ? P.accent2 : shade(P.panel, -0.15)
      const fk = i < ci ? 1 : i === ci ? 0.3 + 0.7 * clamp01((f.t - ch.t) / Math.max(1, (chs[i + 1]?.t ?? f.dur) - ch.t)) : 0
      g.fillRect(bb.x, bb.y, snap(bb.w * fk, p), bb.h)
    })
    return
  }
  deskDemo(c, b, s, ts)
}
function placeholder(c: DCtx, b: Box): void {
  c.g.fillStyle = dpal(c.f).accentSoft
  c.g.fillRect(b.x, b.y, b.w, b.h)
  drawPxIconC(c.g, 'image', b.x + b.w / 2, b.y + b.h / 2, Math.min(b.w, b.h) * 0.4, c.f.look.ip)
}

// ───────── 动画 20 种 ─────────
const P_ = (f: PxFrameIn): number => f.look.p
/** 先出标题栏，再往下一格格展开 */
const titleFirst = (g: Ctx, b: Box, k: number, draw: () => void, f: PxFrameIn): void => {
  const c: DCtx = { g, p: P_(f), f, S: Math.min(f.W, f.H) }
  const th = titleH(c, b) + P_(f) * 3
  const e = k < 0.3 ? 0 : stepped((k - 0.3) / 0.7, 7)
  masked(g, 'wipeD', { ...b, h: th + (b.h - th) * e }, k < 0.3 ? stepped(k / 0.3, 3) : 1, P_(f), () => {
    g.save()
    g.beginPath()
    g.rect(b.x - P_(f) * 6, b.y - P_(f) * 6, b.w + P_(f) * 12, th + P_(f) * 6 + (b.h - th) * e)
    g.clip()
    draw()
    g.restore()
  })
}
/** 从任务栏升起 */
const rise = (g: Ctx, b: Box, k: number, draw: () => void, f: PxFrameIn): void => {
  const p = P_(f)
  const e = stepped(easeOut(k), 6)
  g.save()
  g.translate(0, snap((1 - e) * p * 24, p))
  g.beginPath()
  g.rect(b.x - p * 4, b.y - p * 4, b.w + p * 8, Math.max(p * 10, (b.h + p * 8) * e))
  g.clip()
  draw()
  g.restore()
}
/** 最小化回任务栏 */
const minimize = (g: Ctx, b: Box, k: number, draw: () => void, f: PxFrameIn): void => {
  const p = P_(f)
  if (k >= 1) return
  g.save()
  g.globalAlpha *= 1 - k
  g.translate(0, snap(k * k * p * 40, p))
  g.beginPath()
  g.rect(b.x - p * 4, b.y - p * 4, b.w + p * 8, (b.h + p * 8) * (1 - k))
  g.clip()
  draw()
  g.restore()
}
/** 光标拖着窗口从左下角拖进来 */
const dragIn = (g: Ctx, b: Box, k: number, draw: () => void, f: PxFrameIn): void => {
  const p = P_(f)
  const e = stepped(easeOut(k), 8)
  const dx = -(b.x + b.w * 0.6) * (1 - e),
    dy = f.H * 0.3 * (1 - e)
  g.save()
  g.translate(snap(dx, p), snap(dy, p))
  draw()
  g.restore()
  if (k < 1) cursor(g, b.x + b.w * 0.4 + dx, b.y + p * 3 + dy, p)
}
const M = (kind: Parameters<typeof masked>[1]) => (g: Ctx, _r: PxRole, b: Box, k: number, draw: () => void, f: PxFrameIn): void => masked(g, kind, b, k, P_(f), draw)
const MO = (kind: Parameters<typeof masked>[1]) => (g: Ctx, _r: PxRole, b: Box, k: number, draw: () => void, f: PxFrameIn): void => {
  if (k < 1) masked(g, kind, b, 1 - k, P_(f), draw)
}
const S = (dx: number, dy: number, back = false) => (g: Ctx, _r: PxRole, b: Box, k: number, draw: () => void, f: PxFrameIn): void => slid(g, k, dx * Math.max(b.w, f.W * 0.3), dy * Math.max(b.h, f.H * 0.3), P_(f), draw, back)
const SO = (dx: number, dy: number) => (g: Ctx, _r: PxRole, _b: Box, k: number, draw: () => void, f: PxFrameIn): void => {
  if (k >= 1) return
  const p = P_(f)
  g.save()
  g.globalAlpha *= 1 - stepped(k, 4)
  g.translate(snap(dx * f.W * 0.4 * k * k, p), snap(dy * f.H * 0.4 * k * k, p))
  draw()
  g.restore()
}
export const DESK_ANIMS: StyleAnim[] = [
  { id: 'a01', name: '从任务栏升起 · 最小化回去', sec: 0.4, enter: (g, _r, b, k, d, f) => rise(g, b, k, d, f), exit: (g, _r, b, k, d, f) => minimize(g, b, k, d, f) },
  { id: 'a02', name: '先出标题栏再往下展开 · 往上收起', sec: 0.5, enter: (g, _r, b, k, d, f) => titleFirst(g, b, k, d, f), exit: MO('wipeD') },
  { id: 'a03', name: '从左边滑进 · 往左滑走', sec: 0.4, enter: S(-1, 0), exit: SO(-1, 0) },
  { id: 'a04', name: '从右边滑进 · 往右滑走', sec: 0.4, enter: S(1, 0), exit: SO(1, 0) },
  { id: 'a05', name: '从上面落下 · 往上收走', sec: 0.4, enter: S(0, -1), exit: SO(0, -1) },
  { id: 'a06', name: '闪两下出现 · 闪两下消失', sec: 0.35, enter: (g, _r, _b, k, d) => blinked(g, k, d), exit: (g, _r, _b, k, d) => (k < 1 ? blinked(g, 1 - k, d) : undefined) },
  { id: 'a07', name: '扫描线一行行亮起 · 一行行熄灭', sec: 0.45, enter: M('scan'), exit: MO('scan') },
  { id: 'a08', name: '像素溶解出现 · 溶解消失', sec: 0.45, enter: M('dissolve'), exit: MO('dissolve') },
  { id: 'a09', name: '横百叶窗打开 · 合上', sec: 0.4, enter: M('blindsH'), exit: MO('blindsH') },
  { id: 'a10', name: '竖百叶窗打开 · 合上', sec: 0.4, enter: M('blindsV'), exit: MO('blindsV') },
  { id: 'a11', name: '从中间往左右拉开 · 往中间合上', sec: 0.4, enter: M('splitH'), exit: MO('splitH') },
  { id: 'a12', name: '从中间往上下拉开 · 往中间合上', sec: 0.4, enter: M('splitV'), exit: MO('splitV') },
  { id: 'a13', name: '方框从中心展开 · 收回中心', sec: 0.4, enter: M('iris'), exit: MO('iris') },
  { id: 'a14', name: '棋盘格一格格出现 · 一格格消失', sec: 0.5, enter: M('checker'), exit: MO('checker') },
  { id: 'a15', name: '阶梯从左上铺开 · 收回左上', sec: 0.5, enter: M('stair'), exit: MO('stair') },
  { id: 'a16', name: '十字展开 · 十字收起', sec: 0.4, enter: M('cross'), exit: MO('cross') },
  { id: 'a17', name: '从左往右擦出 · 往右擦掉', sec: 0.4, enter: M('wipeL'), exit: MO('wipeR') },
  { id: 'a18', name: '光标拖进来 · 往右下拖走', sec: 0.6, enter: (g, _r, b, k, d, f) => dragIn(g, b, k, d, f), exit: SO(1, 1) },
  { id: 'a19', name: '分档淡入 · 分档淡出', sec: 0.4, enter: (g, _r, _b, k, d) => faded(g, k, d), exit: (g, _r, _b, k, d) => (k < 1 ? faded(g, 1 - k, d) : undefined) },
  { id: 'a20', name: '从下面回弹滑进 · 往下滑走', sec: 0.5, enter: S(0, 0.6, true), exit: SO(0, 1) }
]

/** 光标：从任务栏走到这一段最先出来的那块，到了点一下 */
function overlay(g: Ctx, f: PxFrameIn, cur: { s: PxScene; ts: number; geo: { boxes: Partial<Record<PxRole, Box>> } }): void {
  if (f.look.decor <= 0) return
  const p = f.look.p
  const tgt = (['G', 'E', 'P', 'L', 'K', 'H'] as PxRole[]).map((r) => cur.geo.boxes[r]).find(Boolean)
  if (!tgt) return
  const fr = dframe(f)
  const from = { x: fr.bar.x + fr.bar.h * 1.2, y: fr.bar.y + fr.bar.h / 2 }
  const to = { x: tgt.x + tgt.w * 0.7, y: tgt.y + tgt.h * 0.75 }
  const k = easeOut(prog(cur.ts, 0, 0.6))
  const x = lerp(from.x, to.x, k) + Math.sin(f.t * 1.3) * p * 2,
    y = lerp(from.y, to.y, k) + Math.cos(f.t * 1.1) * p * 2
  cursor(g, x, y, p)
  if (cur.ts > 0.6 && cur.ts < 0.95) {
    const rr = snap((cur.ts - 0.6) * p * 40, p)
    g.strokeStyle = dpal(f).accent2
    g.lineWidth = p
    g.strokeRect(x - rr, y - rr, rr * 2, rr * 2)
  }
}

const SPEC: StyleSpec = { geo, bg, role, anims: DESK_ANIMS, rotate: ['a01', 'a02', 'a18', 'a07', 'a03', 'a09', 'a13', 'a20'], caption, overlay }
export function paintDesktopFrame(g: Ctx, f: PxFrameIn): void {
  composeFrame(g, f, SPEC)
}
