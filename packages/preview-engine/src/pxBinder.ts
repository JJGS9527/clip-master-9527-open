/**
 * 简约演示 风格14「像素资料夹」：一本摊开的档案夹。
 * - 左边装订环、顶上金属夹、右边伸出章节索引标签（当前章节那张抽出来）；页面是横线纸；
 * - 每一块左边（窄块是左上角）钉一枚箭头标签写分区名；主画面是夹在页上的照片（白边、回形针、胶带角）；
 * - 关键词 / 重点词 / 并列词是索引卡、印章、便利贴、目录这类文具（pxBinderWords.ts，21 种）；MG 演示 25 种表单（pxBinderDemos.ts）；
 * - 字幕是标签机打出来的黑色凸字条；
 * - 版式 40 种（c 照片大 20、m 照片小 20），动画 20 种（从夹子里抽出来、翻页、盖章渗墨、胶带贴上……）。
 */
import { drawPxIconC } from './pixelIcons'
import { alpha, fitBlock, hash, inset, plain, prog, pxPanel, pxText, shade, snap, stepped, type Box, type Ctx } from './pixelKit'
import type { PxFrameIn, PxScene } from './pixelScene'
import type { PxRole } from './pixelThemes'
import { blinked, chapterAt, composeFrame, drawHost, drawPic, faded, lay, lookOf, masked, picArOf, picsAtOnce, pickLayout, slid, solveLayout, type LayoutRow, type StyleAnim, type StyleSpec } from './pxStyleKit'
import { segText } from './pxDesktopChrome'
import { BBODY, BTITLE, RED, TAPES, arrowTag, bframe, bpal, clip, stampInk, tape, type BCtx } from './pxBinderChrome'
import { BINDER_WORDS, binderEmphasis, binderKeywords, binderList } from './pxBinderWords'
import { BINDER_DEMOS, binderDemo } from './pxBinderDemos'

export { BINDER_WORDS, BINDER_DEMOS }
/** 资料夹的版式以「一行一行」为主：每行左边一枚标签、内容往右排 */
export const BINDER_LAYOUTS: LayoutRow[] = [
  lay('c01', '上行照片 + 词卡 · 下行表单一排', '([H1.5 (E K)1]1.4 [L G1.2 P N0.7]1)'),
  lay('c02', '左栏照片 · 右栏表单', '[(H1.4 K0.5)1.3 (E0.5 G1.5 [L P N])1.2]'),
  lay('c03', '顶行词条 · 中行三栏 · 底行条目', '([E K N]0.6 [H1.5 G1.3 P]1.6 L0.6)'),
  lay('c04', '左栏三条标签 · 右栏照片', '[(K E L)0.9 (H1.6 [G P N]0.9)1.6]'),
  lay('c05', '照片 + 表单并排 · 下面两行', '([H1.6 G1.3]1.5 [E K]0.6 [L P N]0.7)'),
  lay('c06', '左栏照片和相片 · 右栏五行', '[(H1.3 P1)1.1 (E0.6 K0.6 G1.4 L0.8 N0.5)1.2]'),
  lay('c07', '中间照片 · 上下夹着标签行', '([E K]0.55 [H1.7 (G P)1]1.6 [L N]0.55)'),
  lay('c08', '顶行词条 · 两栏卷宗', '([K E]0.5 [(H1.5 N0.4) (G1.4 P L)]1.6)'),
  lay('c09', '照片占左半 · 右边四行', '[H1.6 (E0.6 K0.6 [G P]1.3 [L N]0.7)1]'),
  lay('c10', '右边照片 · 左边四行', '[(E0.6 K0.6 [G P]1.3 [L N]0.7)1 H1.6]'),
  lay('c11', '一行照片 · 一行表单 · 一行条目', '([H1.8 E0.8]1.5 [G1.3 P1]1 [K L N]0.5)'),
  lay('c12', '照片 + 便签在上 · 下面三栏', '([H1.6 (E K N)0.8]1.5 [G1.2 L1 P1]1)'),
  lay('c13', '照片夹在左上 · 右上词卡 · 底下长表', '([H1.4 (K E)1]1.3 [G1.6 (L P N)1]1)'),
  lay('c14', '左栏条目 · 中照片 · 右相片', '[(L1 N0.5)0.8 (H1.6 [E K]0.5)1.6 (P1 G1.2)1]'),
  lay('c15', '三行档案：词 | 照片 + 相片 | 表单', '([K E L]0.5 [H1.6 P1]1.5 [G N0.4]0.8)'),
  lay('c16', '照片横贯 · 下面两行', '(H1.6 [E K L]0.5 [G1.3 P1 N0.5]0.8)'),
  lay('c17', '左照片 · 右上表单 · 右下三格', '[H1.5 (G1.3 [E K]0.6 [L P N]0.7)1.1]'),
  lay('c18', '右照片 · 左上表单 · 左下三格', '[(G1.3 [E K]0.6 [L P N]0.7)1.1 H1.5]'),
  lay('c19', '照片 + 条目 · 底下表单和相片', '([H1.6 (E L)1]1.4 [K0.6 G1.3 P1 N0.5]1)'),
  lay('c20', '左词卡列 · 照片 · 右表单列', '[(E K N)0.7 H1.6 (G L P)1]'),
  lay('m01', '照片小夹左上 · 大表单', '[(H1 K0.7 N0.5)0.8 (E0.6 G2 [L P])2]'),
  lay('m02', '大表单 · 照片小夹右上', '[(E0.6 G2 [L P])2 (H1 K0.7 N0.5)0.8]'),
  lay('m03', '上行小照片 + 两卡 · 下面大表单', '([H1 E1 K1]0.8 [G2 (L P N)1]1.6)'),
  lay('m04', '上面大表单 · 下行小照片 + 两卡', '([G2 (L P N)1]1.6 [H1 E1 K1]0.8)'),
  lay('m05', '表单 + 相片 · 右边一列小照片', '[(G1.6 P1)1.6 (H1 E0.6 K0.6 L0.8 N0.4)1]'),
  lay('m06', '左边一列小照片 · 表单 + 相片', '[(H1 E0.6 K0.6 L0.8 N0.4)1 (G1.6 P1)1.6]'),
  lay('m07', '表单 + 相片并排 · 底下一行', '([G1.6 P1.1]1.5 [H1 (E K)1 L1 N0.6]0.9)'),
  lay('m08', '顶上一行 · 相片 + 表单', '([H1 (E K)1 L1 N0.6]0.9 [P1.1 G1.6]1.5)'),
  lay('m09', '表单居中 · 两边各一列', '[(K E L)0.9 G2 (H1 P1 N0.5)1]'),
  lay('m10', '两边各一列 · 表单居中', '[(H1 P1 N0.5)1 G2 (K E L)0.9]'),
  lay('m11', '超大表单 · 右边小照片和卡', '[G2.2 (H1 E0.6 K0.6 [L P] N0.4)1]'),
  lay('m12', '左边小照片和卡 · 超大表单', '[(H1 E0.6 K0.6 [L P] N0.4)1 G2.2]'),
  lay('m13', '三行：标签 | 表单 | 小照片一排', '([E K]0.5 G1.6 [H1 L1 P1 N0.5]0.8)'),
  lay('m14', '表单 + 条目 + 相片 · 底下小照片', '([G1.4 L1 P1]1.4 [H0.9 E1 K1 N0.6]0.8)'),
  lay('m15', '相片 + 表单 · 底下小照片', '([P1.4 G1.6]1.4 [H0.9 (E K)1 L1 N0.6]0.8)'),
  lay('m16', '表单压着两卡 · 右边小照片', '[(G1.6 [L P]1)1.6 (H1 E0.7 K0.7 N0.5)0.9]'),
  lay('m17', '左边小照片 · 表单压着两卡', '[(H1 E0.7 K0.7 N0.5)0.9 (G1.6 [L P]1)1.6]'),
  lay('m18', '小照片 + 大表单 + 便签 · 底下一行', '([H0.9 G2 (E K)1]1.3 [L P N]0.7)'),
  lay('m19', '顶上一行 · 便签 + 大表单 + 小照片', '([L P N]0.7 [(E K)1 G2 H0.9]1.3)'),
  lay('m20', '左边表单叠条目 · 右边小照片叠相片', '[(E0.7 G1.6 L1)1.5 (H1 K0.7 P1.2 N0.4)1]')
]

function bg(g: Ctx, f: PxFrameIn): void {
  const { W, H } = f
  const p = f.look.p
  const P = bpal(f)
  const fr = bframe(f)
  g.fillStyle = P.bg
  g.fillRect(0, 0, W, H)
  g.fillStyle = P.bg2
  g.fillRect(0, 0, W, snap(H * 0.3, p))
  g.fillStyle = P.floor
  g.fillRect(0, snap(H * 0.72, p), W, H)
  if (f.look.decor > 0)
    for (let k = 0; k < Math.round(18 * f.look.decor); k += 1) {
      const x = snap(hash(k * 5) * W, p),
        y = snap(H * (0.75 + hash(k * 9) * 0.22), p)
      g.fillStyle = ['#FFFFFF', '#F6C343', '#E98AA0'][k % 3]!
      g.fillRect(x, y - (Math.floor(f.t * 1.5 + k) % 2) * p, p * 2, p * 2)
      g.fillStyle = shade(P.floor, -0.25)
      g.fillRect(x + p * 0.5, y + p * 2, p, p * 2)
    }
  pxPanel(g, fr.cover, p, { fill: shade(P.accent, -0.15), line: P.line, notch: 2, shadow: P.shadow, shadowK: 3 })
  const { list, i: ci } = chapterAt(f)
  const n = Math.max(1, Math.min(8, list.length))
  const from = Math.max(0, Math.min(list.length - n, ci - 3))
  const th = Math.min(fr.tabs.h / n, p * 30)
  const cols = [P.accent2, shade(P.accent, 0.35), '#8EC6EA', '#E98AA0', shade(P.accent2, 0.4)]
  for (let k = 0; k < n; k += 1) {
    const idx = from + k
    const out = idx === ci ? p * 3 : 0
    const tb = { x: fr.tabs.x - p * 4, y: fr.tabs.y + k * th, w: fr.tabs.w + p * 4 + out, h: th - p * 2 }
    const ti = pxPanel(g, tb, p, { fill: cols[idx % cols.length]!, line: P.line, notch: 1 })
    const ch = [...(list[idx]?.name ?? '')].slice(0, 4)
    const fs = Math.min(ti.w * 0.5, (ti.h * 0.85) / Math.max(1, ch.length))
    ch.forEach((t, j) => pxText(g, t, ti.x + p * 2 + (ti.w - p * 2) / 2, ti.y + ti.h / 2 + (j - (ch.length - 1) / 2) * fs * 1.05, fs, { family: BTITLE(f), weight: idx === ci ? 900 : 600, color: P.ink, align: 'center' }))
  }
  const pg = pxPanel(g, fr.page, p, { fill: P.card, line: P.line, notch: 1 })
  g.fillStyle = alpha(P.accent, 0.12)
  const lh = snap(Math.min(W, H) * 0.045, p)
  for (let y = pg.y + lh; y < pg.y + pg.h; y += lh) g.fillRect(pg.x, y, pg.w, Math.max(1, p * 0.5))
  g.fillStyle = alpha(RED, 0.35)
  g.fillRect(pg.x + snap(Math.min(W, H) * 0.018, p), pg.y, Math.max(1, p * 0.5), pg.h)
  const rings = fr.portrait ? 7 : 5
  for (let k = 0; k < rings; k += 1) {
    const y = fr.page.y + (fr.page.h * (k + 0.5)) / rings
    const rw = snap(Math.min(W, H) * 0.05, p)
    g.fillStyle = shade(P.line, 0.1)
    g.fillRect(snap(fr.page.x - rw * 0.6, p), snap(y - p * 2, p), rw, p * 4)
    g.fillStyle = '#C9CED6'
    g.fillRect(snap(fr.page.x - rw * 0.6, p), snap(y - p, p), rw, p * 2)
  }
  const cw = snap(Math.min(W, H) * 0.22, p)
  const cl = { x: snap(fr.page.x + fr.page.w / 2 - cw / 2, p), y: snap(fr.cover.y - p * 4, p), w: cw, h: snap(Math.min(W, H) * 0.045, p) }
  pxPanel(g, cl, p, { fill: '#B9BFC8', line: P.line, notch: 2, hi: '#FFFFFF' })
  pxPanel(g, { x: cl.x + cw * 0.3, y: cl.y + cl.h - p * 2, w: cw * 0.4, h: p * 4 }, p, { fill: '#8F96A1', line: P.line, notch: 0 })
  const hs = Math.min(Math.min(W, H) * 0.035, (fr.page.w * 0.35) / Math.max(4, [...f.look.title].length))
  pxText(g, f.look.title, fr.page.x + snap(Math.min(W, H) * 0.04, p), fr.page.y + snap(Math.min(W, H) * 0.032, p), hs, { family: BTITLE(f), weight: 900, color: P.ink, maxW: fr.page.w * 0.36 })
  pxText(g, `档案 No.${String(ci + 1).padStart(3, '0')} · ${f.look.subtitle || list[ci]?.name || ''}`, fr.page.x + fr.page.w - p * 4, fr.page.y + snap(Math.min(W, H) * 0.032, p), hs * 0.75, { family: BTITLE(f), color: P.mute, align: 'right', maxW: fr.page.w * 0.36 })
}

function caption(g: Ctx, f: PxFrameIn): void {
  const fr = bframe(f)
  const p = f.look.p
  const P = bpal(f)
  const text = f.sub.trim()
  const b = fr.strip
  const si = pxPanel(g, b, p, { fill: shade(P.line, -0.1), line: shade(P.line, -0.4), notch: 0, shadow: P.shadow })
  g.fillStyle = P.card
  for (let y = b.y; y < b.y + b.h; y += p * 2) {
    g.fillRect(b.x - p, y, p * 2, p)
    g.fillRect(b.x + b.w - p, y + p, p * 2, p)
  }
  if (!text) return
  const fit = fitBlock(g, plain(text), inset(si, p * 4, p), si.h * 0.62 * f.look.capSize, 900, BBODY(f), 1)
  g.save()
  g.globalAlpha = 0.35
  segText(g, text, si.x + si.w / 2, si.y + si.h / 2 + p, fit.size, BBODY(f), '#000000', '#000000')
  g.restore()
  segText(g, text, si.x + si.w / 2, si.y + si.h / 2, fit.size, BBODY(f), '#FFFFFF', P.accent2)
}

function geo(s: PxScene, i: number, f: PxFrameIn) {
  const fr = bframe(f)
  const l = pickLayout(BINDER_LAYOUTS, s, i)
  return solveLayout(s, l[2], l[3], fr.work, fr.lower, snap(Math.min(f.W, f.H) * 0.025, f.look.p), picArOf(s, f))
}

function role(g: Ctx, r: PxRole, s: PxScene, b: Box, ts: number, f: PxFrameIn): void {
  const p = f.look.p
  const c: BCtx = { g, p, f, S: Math.min(f.W, f.H) }
  const P = bpal(f)
  if (r === 'H') {
    const o = pxPanel(g, b, p, { fill: '#FFFFFF', line: shade(P.line, 0.3), notch: 0, shadow: P.shadow, shadowK: 2 })
    const scr = inset(o, p * 3)
    drawHost(g, f, scr, () => {
      g.fillStyle = P.accentSoft
      g.fillRect(scr.x, scr.y, scr.w, scr.h)
      drawPxIconC(g, 'user', scr.x + scr.w / 2, scr.y + scr.h / 2, Math.min(scr.w, scr.h) * 0.4, f.look.ip)
    })
    clip(g, b.x + b.w * 0.12, b.y - p * 4, snap(Math.min(b.h * 0.18, c.S * 0.08), p), p)
    tape(g, b.x + b.w - p * 6, b.y + p * 2, Math.min(b.w * 0.18, p * 22), p, alpha(P.accent2, 0.75))
    if (f.look.player) arrowTag(c, { x: scr.x + p * 2, y: scr.y + p * 2, w: scr.w * 0.5, h: scr.h * 0.6 }, 'H')
    return
  }
  const inner = arrowTag(c, b, r)
  if (r === 'K') return binderKeywords(c, inner, s.kw ?? [], ts, lookOf(s.wk, BINDER_WORDS, 'w01'))
  if (r === 'E') return binderEmphasis(c, inner, s.em ?? '', ts, lookOf(s.we, BINDER_WORDS, 'w08'))
  if (r === 'L') return binderList(c, inner, s.list ?? [], ts, lookOf(s.wl, BINDER_WORDS, 'w15'))
  if (r === 'P') {
    const ids = (s.pics?.length ? s.pics : [0]).slice(0, 3)
    const ar = picArOf(s, f)
    const capH = s.picCap ? snap(Math.min(inner.h * 0.16, c.S * 0.05), p) : 0
    const area = { x: inner.x, y: inner.y + p * 3, w: inner.w, h: inner.h - capH - p * 5 }
    const k = picsAtOnce({ ...area, h: area.h - p * 6 }, ids.length, ar, p * 4)
    const cur = Math.floor(Math.max(0, ts) / 2.2) % ids.length
    const shown = k > 1 ? ids.slice(0, k) : [ids[cur] ?? 0]
    const cw = area.w / shown.length
    if (k === 1 && ids.length > 1)
      // 一次一张：后面叠着另外几张的边
      for (let j = ids.length - 1; j > 0; j -= 1) pxPanel(g, { x: area.x + j * p * 3, y: area.y + j * p * 2, w: area.w - j * p * 3, h: area.h - j * p * 2 }, p, { fill: '#F4F1EA', line: shade(P.line, 0.4), notch: 0 })
    shown.forEach((id, j) => {
      if (stepped(prog(ts, 0.1 + j * 0.2, 0.3), 4) <= 0) return
      const pb = { x: area.x + j * cw + (k > 1 ? p * 2 : 0), y: area.y + (k > 1 ? (j % 2) * p * 2 : 0), w: cw - (k > 1 ? p * 4 : ids.length > 1 ? p * 6 : 0), h: area.h - (k > 1 ? p * 2 : ids.length > 1 ? p * 4 : 0) }
      const pi = pxPanel(g, pb, p, { fill: '#FFFFFF', line: shade(P.line, 0.4), notch: 0, shadow: P.shadow })
      const ph = { x: pi.x + p * 2, y: pi.y + p * 2, w: pi.w - p * 4, h: pi.h - p * 6 }
      drawPic(g, f, ph, id, ts, () => {
        g.fillStyle = P.accentSoft
        g.fillRect(ph.x, ph.y, ph.w, ph.h)
        drawPxIconC(g, 'image', ph.x + ph.w / 2, ph.y + ph.h / 2, Math.min(ph.w, ph.h) * 0.4, f.look.ip)
      })
      tape(g, pb.x + pb.w / 2, pb.y, Math.min(pb.w * 0.35, p * 20), p, alpha(TAPES[j % 3]!, 0.8))
    })
    if (capH) pxText(g, s.picCap!, inner.x + inner.w / 2, inner.y + inner.h - capH / 2, capH * 0.7, { family: BTITLE(f), weight: 800, color: P.ink, align: 'center', maxW: inner.w })
    return
  }
  if (r === 'N') {
    const { list, i: ci } = chapterAt(f)
    const n = Math.min(list.length, Math.max(1, Math.floor(inner.h / (p * 8))))
    const from = Math.max(0, Math.min(list.length - n, ci - 1))
    const rh = inner.h / n
    list.slice(from, from + n).forEach((ch, k) => {
      const i = from + k
      const y = inner.y + rh * (k + 0.5)
      const fs = Math.min(rh * 0.55, inner.w * 0.08)
      const tw = pxText(g, `${i + 1}. ${ch.name}`, inner.x + p * 2, y, fs, { family: BBODY(f), weight: i === ci ? 900 : 600, color: i < ci ? P.mute : P.ink, maxW: inner.w * 0.62 })
      g.fillStyle = P.mute
      for (let x = inner.x + p * 4 + tw; x < inner.x + inner.w - fs * 1.6; x += p * 3) g.fillRect(snap(x, p), snap(y + fs * 0.3, p), p, p)
      pxText(g, String((i + 1) * 3), inner.x + inner.w - p, y, fs * 0.9, { family: BBODY(f), weight: 700, color: P.mute, align: 'right' })
      if (i === ci) {
        g.strokeStyle = RED
        g.lineWidth = p
        g.strokeRect(snap(inner.x, p), snap(y - rh * 0.42, p), snap(tw + p * 4, p), snap(rh * 0.84, p))
      }
    })
    return
  }
  binderDemo(c, inner, s, ts)
}

// ───────── 动画 20 种 ─────────
const PP = (f: PxFrameIn): number => f.look.p
/** 从左边夹子里抽出来：一格格往右露出，带一点位移 */
const pullOut = (dir: number) => (g: Ctx, _r: PxRole, b: Box, k: number, draw: () => void, f: PxFrameIn): void => {
  if (k <= 0) return
  if (k >= 1) return draw()
  const p = PP(f)
  const e = stepped(1 - (1 - k) ** 3, 6)
  g.save()
  g.translate(snap(dir * -(1 - e) * p * 16, p), 0)
  g.beginPath()
  if (dir > 0) g.rect(b.x - p * 8, b.y - p * 8, (b.w + p * 16) * e, b.h + p * 16)
  else g.rect(b.x + b.w + p * 8 - (b.w + p * 16) * e, b.y - p * 8, (b.w + p * 16) * e, b.h + p * 16)
  g.clip()
  draw()
  g.restore()
}
/** 往右抽走 */
const pullAway = (g: Ctx, _r: PxRole, b: Box, k: number, draw: () => void, f: PxFrameIn): void => {
  if (k >= 1) return
  g.save()
  g.globalAlpha *= 1 - k
  g.translate(snap(k * k * b.w * 0.6, PP(f)), 0)
  draw()
  g.restore()
}
/** 翻页：纸边扫过去，后面露出新内容 */
const pageTurn = (g: Ctx, _r: PxRole, b: Box, k: number, draw: () => void, f: PxFrameIn): void => {
  masked(g, 'wipeR', b, k, PP(f), draw, 7)
  if (k > 0 && k < 1) {
    const p = PP(f)
    const x = b.x + b.w * (1 - stepped(k, 7))
    g.fillStyle = bpal(f).shadow
    g.fillRect(snap(x - p * 3, p), b.y, p * 3, b.h)
    g.fillStyle = shade(bpal(f).card, -0.05)
    g.fillRect(snap(x, p), b.y, p * 4, b.h)
  }
}
/** 盖章：墨从淡到浓渗出来 */
const ink = (g: Ctx, _r: PxRole, b: Box, k: number, draw: () => void, f: PxFrameIn): void => (k >= 1 ? draw() : stampInk(g, b, k, PP(f), bpal(f).card, draw))
/** 胶带贴上：先出两条胶带，再露出内容 */
const taped = (g: Ctx, _r: PxRole, b: Box, k: number, draw: () => void, f: PxFrameIn): void => {
  const p = PP(f)
  if (k <= 0) return
  if (k > 0.35) masked(g, 'wipeD', b, (k - 0.35) / 0.65, p, draw, 6)
  if (k < 1) {
    tape(g, b.x + p * 6, b.y, Math.min(b.w * 0.2, p * 20) * Math.min(1, k * 3), p, alpha('#F2D48A', 0.85))
    tape(g, b.x + b.w - p * 6, b.y, Math.min(b.w * 0.2, p * 20) * Math.min(1, k * 3), p, alpha('#F2D48A', 0.85))
  }
}
const M = (kind: Parameters<typeof masked>[1]) => (g: Ctx, _r: PxRole, b: Box, k: number, draw: () => void, f: PxFrameIn): void => masked(g, kind, b, k, PP(f), draw)
const MO = (kind: Parameters<typeof masked>[1]) => (g: Ctx, _r: PxRole, b: Box, k: number, draw: () => void, f: PxFrameIn): void => {
  if (k < 1) masked(g, kind, b, 1 - k, PP(f), draw)
}
const S = (dx: number, dy: number, back = false) => (g: Ctx, _r: PxRole, b: Box, k: number, draw: () => void, f: PxFrameIn): void => slid(g, k, dx * Math.max(b.w, f.W * 0.3), dy * Math.max(b.h, f.H * 0.3), PP(f), draw, back)
const SO = (dx: number, dy: number) => (g: Ctx, _r: PxRole, _b: Box, k: number, draw: () => void, f: PxFrameIn): void => {
  if (k >= 1) return
  g.save()
  g.globalAlpha *= 1 - stepped(k, 4)
  g.translate(snap(dx * f.W * 0.4 * k * k, PP(f)), snap(dy * f.H * 0.4 * k * k, PP(f)))
  draw()
  g.restore()
}
export const BINDER_ANIMS: StyleAnim[] = [
  { id: 'a01', name: '从左边抽出来 · 往右抽走', sec: 0.4, enter: pullOut(1), exit: pullAway },
  { id: 'a02', name: '从右边抽出来 · 往右抽走', sec: 0.4, enter: pullOut(-1), exit: pullAway },
  { id: 'a03', name: '翻一页出现 · 翻页盖住', sec: 0.45, enter: pageTurn, exit: MO('wipeL') },
  { id: 'a04', name: '盖章渗墨 · 墨褪掉', sec: 0.45, enter: ink, exit: (g, r, b, k, d, f) => (k < 1 ? ink(g, r, b, 1 - k, d, f) : undefined) },
  { id: 'a05', name: '胶带贴上 · 往上撕走', sec: 0.5, enter: taped, exit: SO(0, -1) },
  { id: 'a06', name: '从上往下展开 · 往上卷起', sec: 0.4, enter: M('wipeD'), exit: MO('wipeD') },
  { id: 'a07', name: '从下面推上来 · 往下滑走', sec: 0.4, enter: S(0, 0.6), exit: SO(0, 1) },
  { id: 'a08', name: '从上面放下 · 往上提走', sec: 0.4, enter: S(0, -0.6, true), exit: SO(0, -1) },
  { id: 'a09', name: '横百叶窗 · 合上', sec: 0.4, enter: M('blindsH'), exit: MO('blindsH') },
  { id: 'a10', name: '竖百叶窗 · 合上', sec: 0.4, enter: M('blindsV'), exit: MO('blindsV') },
  { id: 'a11', name: '纸面溶解 · 溶解消失', sec: 0.45, enter: M('dissolve'), exit: MO('dissolve') },
  { id: 'a12', name: '棋盘格 · 棋盘格消失', sec: 0.5, enter: M('checker'), exit: MO('checker') },
  { id: 'a13', name: '阶梯铺开 · 阶梯收回', sec: 0.5, enter: M('stair'), exit: MO('stair') },
  { id: 'a14', name: '左右拉开 · 合上', sec: 0.4, enter: M('splitH'), exit: MO('splitH') },
  { id: 'a15', name: '上下拉开 · 合上', sec: 0.4, enter: M('splitV'), exit: MO('splitV') },
  { id: 'a16', name: '方框展开 · 收回', sec: 0.4, enter: M('iris'), exit: MO('iris') },
  { id: 'a17', name: '扫描复印一行行出来 · 一行行没掉', sec: 0.5, enter: M('scan'), exit: MO('scan') },
  { id: 'a18', name: '闪两下 · 闪两下消失', sec: 0.35, enter: (g, _r, _b, k, d) => blinked(g, k, d), exit: (g, _r, _b, k, d) => (k < 1 ? blinked(g, 1 - k, d) : undefined) },
  { id: 'a19', name: '分档淡入 · 淡出', sec: 0.4, enter: (g, _r, _b, k, d) => faded(g, k, d), exit: (g, _r, _b, k, d) => (k < 1 ? faded(g, 1 - k, d) : undefined) },
  { id: 'a20', name: '从左边滑进回弹 · 往左滑走', sec: 0.45, enter: S(-0.6, 0, true), exit: SO(-1, 0) }
]

/** 换段时翻一页：一条纸边从右往左扫过整页 */
function overlay(g: Ctx, f: PxFrameIn, cur: { s: PxScene; ts: number }): void {
  if (cur.s.t <= 0 || cur.ts > 0.35) return
  const fr = bframe(f)
  const p = f.look.p
  const P = bpal(f)
  const k = cur.ts / 0.35
  const pg = fr.page
  const x = pg.x + pg.w * (1 - stepped(k, 7))
  const w = snap(pg.w * 0.12 * Math.sin(k * Math.PI) + p * 2, p)
  g.fillStyle = P.shadow
  g.fillRect(snap(x - w - p * 3, p), pg.y, p * 3, pg.h)
  g.fillStyle = shade(P.card, -0.05)
  g.fillRect(snap(x - w, p), pg.y, w, pg.h)
  g.fillStyle = P.line
  g.fillRect(snap(x - w, p), pg.y, p, pg.h)
}

const SPEC: StyleSpec = { geo, bg, role, anims: BINDER_ANIMS, rotate: ['a01', 'a03', 'a05', 'a02', 'a06', 'a17', 'a07', 'a04'], caption, overlay }
export function paintBinderFrame(g: Ctx, f: PxFrameIn): void {
  composeFrame(g, f, SPEC)
}
