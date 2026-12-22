/**
 * 简约演示 风格15「像素黑板课」：一间教室的黑板。
 * - 墙、木地板、木框黑板（9:16 上下两块，粉笔槽横在离底部约 1/3 处）；主画面是挂在黑板上的老式电视机；
 * - 黑板上的字都是粉笔写的：关键词 / 重点词 / 并列词 21 种（pxChalkWords.ts），MG 演示 25 种板书（pxChalkDemos.ts）；
 * - 字幕写在黑板最下面一条，下面就是粉笔槽（粉笔头 + 板擦）；
 * - 版式 40 种（c 电视大 20、m 电视小 20），动画 20 种（粉笔写出来、板擦擦掉、磁铁吸上、拉下投影幕……）；新块出来时教鞭指过去点两下。
 */
import { drawPxIconC } from './pixelIcons'
import { alpha, dither, fitBlock, hash, inset, measure, plain, prog, pxLine, pxPanel, shade, snap, stepped, type Box, type Ctx } from './pixelKit'
import type { PxFrameIn, PxScene } from './pixelScene'
import type { PxRole } from './pixelThemes'
import { blinked, chapterAt, composeFrame, drawHost, drawPic, faded, lay, lookOf, masked, picArOf, picsAtOnce, pickLayout, slid, solveLayout, type LayoutRow, type StyleAnim, type StyleSpec } from './pxStyleKit'
import { BLUE, HBODY, HTITLE, MAGNETS, PINK, WHITE, YELLOW, boardOf, chalkText, hctx, hframe, hpal, magnet, type HCtx } from './pxChalkChrome'
import { CHALK_WORDS, chalkEmphasis, chalkKeywords, chalkList } from './pxChalkWords'
import { CHALK_DEMOS, chalkDemo } from './pxChalkDemos'

export { CHALK_WORDS, CHALK_DEMOS }
/** 黑板的版式以「竖着分栏」为主，栏和栏之间靠粉笔竖线隔开 */
export const CHALK_LAYOUTS: LayoutRow[] = [
  lay('c01', '电视居左 · 右边板书一栏', '[H1.5 (E K L G P N)1.1]'),
  lay('c02', '板书一栏 · 电视居右', '[(E K L G P N)1.1 H1.5]'),
  lay('c03', '左栏要点 · 中间电视 · 右栏演示', '[(E K L N)0.9 H1.5 (G1.4 P1)1.1]'),
  lay('c04', '上排电视 + 重点 · 下排板书', '([H1.5 (E K)0.9]1.4 [G1.3 L1 P1 N0.6]1)'),
  lay('c05', '左边大演示 · 右边电视和磁贴', '[(G1.6 [K L])1.5 (H1.2 E0.6 P0.8 N0.4)1]'),
  lay('c06', '电视居中 · 上面重点 · 下面一排', '([K E N]0.6 [L H1.8 P]1.6 G0.9)'),
  lay('c07', '演示和电视并排 · 下面板书条', '([G1.3 H1.6]1.6 [E K L P N]0.7)'),
  lay('c08', '左电视 + 磁贴 · 右板书两行', '[(H1.5 P0.8)1.3 ([E K]0.6 G1.4 [L N]0.7)1.4]'),
  lay('c09', '右电视 · 左边一列板书', '[(E0.6 K0.6 L1 G1.4 N0.4)1 (H1.6 P0.6)1.5]'),
  lay('c10', '三栏：重点 | 电视 | 并列', '[(E1 K1)0.8 (H1.6 [G P]0.8)1.6 (L1 N0.5)0.8]'),
  lay('c11', '电视加宽 · 右栏三段', '[H2 ((E K)0.8 [G P]1.2 [L N]0.6)1]'),
  lay('c12', '电视 + 右上重点 · 底下三栏', '([H1.6 (E [K N])0.9]1.4 [L1 G1.3 P1]1)'),
  lay('c13', '左边并列 · 电视 · 右边三格', '[(L N)0.6 (H1.6 E0.5)1.6 (K G1.2 P)1]'),
  lay('c14', '电视下面写重点 · 右栏演示', '[(H1.6 [K E]0.6)1.5 (G1.3 L1 P1 N0.5)1]'),
  lay('c15', '顶上一行重点 · 电视 + 演示', '([E K]0.5 [H1.7 (G P)1]1.6 [L N]0.5)'),
  lay('c16', '电视在中间 · 四角四块', '[(E K)0.8 (H1.8 N0.3)1.6 (G P L)1]'),
  lay('c17', '电视叠磁贴 · 右栏演示叠并列', '[(H1.5 P0.9)1.4 (E0.6 G1.4 [K L N])1.1]'),
  lay('c18', '大电视 · 底下一条板书', '(H1.8 [E K G P L N]0.7)'),
  lay('c19', '左栏板书 · 电视 · 右窄栏', '[(G1.3 [L P])1.2 H1.6 (E K N)0.6]'),
  lay('c20', '上面电视和演示 · 下面四格', '([H1.7 G1]1.5 [E K L P N]0.8)'),
  lay('m01', '电视小窗左上 · 板书占大头', '[(H1 K0.7 N0.5)0.8 (E0.6 G2 [L P])2]'),
  lay('m02', '板书占大头 · 电视小窗右上', '[(E0.6 G2 [L P])2 (H1 K0.7 N0.5)0.8]'),
  lay('m03', '上排小电视 + 两块 · 下面大演示', '([H1 E1 K1]0.8 [G2 (L P N)1]1.6)'),
  lay('m04', '上面大演示 · 下排小电视 + 两块', '([G2 (L P N)1]1.6 [H1 E1 K1]0.8)'),
  lay('m05', '演示 + 磁贴 · 右边一列', '[(G1.6 P1)1.6 (H1 E0.6 K0.6 L0.8 N0.4)1]'),
  lay('m06', '左边一列 · 演示 + 磁贴', '[(H1 E0.6 K0.6 L0.8 N0.4)1 (G1.6 P1)1.6]'),
  lay('m07', '演示居中 · 两边各一栏', '[(K E L)0.9 G2 (H1 P1 N0.5)1]'),
  lay('m08', '两边各一栏 · 演示居中', '[(H1 P1 N0.5)1 G2 (K E L)0.9]'),
  lay('m09', '超大演示 · 右边小电视和板书', '[G2.2 (H1 E0.6 K0.6 [L P] N0.4)1]'),
  lay('m10', '左边小电视和板书 · 超大演示', '[(H1 E0.6 K0.6 [L P] N0.4)1 G2.2]'),
  lay('m11', '演示 + 磁贴并排 · 底下一行', '([G1.6 P1.1]1.5 [H1 (E K)1 L1 N0.6]0.9)'),
  lay('m12', '顶上一行 · 磁贴 + 演示', '([H1 (E K)1 L1 N0.6]0.9 [P1.1 G1.6]1.5)'),
  lay('m13', '小电视 + 大演示 + 重点 · 底下一行', '([H0.9 G2 (E K)1]1.3 [L P N]0.7)'),
  lay('m14', '演示压着两块 · 右边小电视', '[(G1.6 [L P]1)1.6 (H1 E0.7 K0.7 N0.5)0.9]'),
  lay('m15', '左边小电视 · 演示压着两块', '[(H1 E0.7 K0.7 N0.5)0.9 (G1.6 [L P]1)1.6]'),
  lay('m16', '演示 + 并列 + 磁贴 · 底下小电视', '([G1.4 L1 P1]1.4 [H0.9 E1 K1 N0.6]0.8)'),
  lay('m17', '三栏：要点 | 大演示 | 小电视', '[(E K L)0.8 G1.9 (H1 P1 N0.4)0.9]'),
  lay('m18', '左边演示叠并列 · 右边小电视叠磁贴', '[(E0.7 G1.6 L1)1.5 (H1 K0.7 P1.2 N0.4)1]'),
  lay('m19', '演示满板 · 底下一排小块', '(G2 [H1 E1 K1 L1 P1 N0.6]0.9)'),
  lay('m20', '顶上重点 · 演示 + 右下小电视', '([E K]0.5 [G1.8 (P1 H1 L0.8 N0.4)1]1.6)')
]

function bg(g: Ctx, f: PxFrameIn): void {
  const { W, H } = f
  const c = hctx(g, f)
  const { p, board } = c
  const P = hpal(f)
  const fr = hframe(f)
  g.fillStyle = P.bg
  g.fillRect(0, 0, W, H)
  g.fillStyle = P.bg2
  g.fillRect(0, snap(H * 0.78, p), W, H)
  g.fillStyle = P.floor
  g.fillRect(0, snap(H * 0.93, p), W, H)
  g.fillStyle = shade(P.floor, -0.2)
  for (let x = 0; x < W; x += snap(W * 0.08, p)) g.fillRect(x, snap(H * 0.93, p), p, H)
  const fw = snap(c.S * 0.022, p)
  fr.boards.forEach((b, bi) => {
    pxPanel(g, inset(b, -fw), p, { fill: '#8A5A2B', line: '#4E3014', notch: 1, shadow: P.shadow, shadowK: 2 })
    g.fillStyle = board
    g.fillRect(b.x, b.y, b.w, b.h)
    if (f.look.decor > 0)
      for (let k = 0; k < 5; k += 1) {
        const sb = { x: b.x + hash(k * 3 + bi) * b.w * 0.8, y: b.y + hash(k * 5 + bi) * b.h * 0.8, w: b.w * 0.25, h: b.h * 0.12 }
        dither(g, sb, p, alpha(WHITE, 0.05), 0.07 * f.look.decor, k * 13 + bi)
      }
  })
  const tr = fr.tray
  pxPanel(g, tr, p, { fill: '#A06A35', line: '#4E3014', notch: 0 })
  if (f.look.decor > 0) {
    ;[WHITE, YELLOW, PINK, BLUE].forEach((col, k) => {
      g.fillStyle = col
      g.fillRect(snap(tr.x + tr.w * (0.62 + k * 0.035), p), snap(tr.y - p * 2, p), snap(c.S * 0.022, p), p * 2)
    })
    const eb = { x: tr.x + tr.w * 0.8, y: tr.y - p * 4, w: snap(c.S * 0.07, p), h: p * 4 }
    g.fillStyle = '#5E3A17'
    g.fillRect(eb.x, eb.y, eb.w, p * 2)
    g.fillStyle = '#C9CED6'
    g.fillRect(eb.x, eb.y + p * 2, eb.w, p * 2)
  }
  const { list, i: ci } = chapterAt(f)
  const b0 = fr.boards[0]!
  const hs = c.S * 0.034
  chalkText(c, `第 ${ci + 1} 课 · ${f.look.subtitle || list[ci]?.name || f.look.title}`, b0.x + fw * 2, b0.y + fw + hs * 0.8, hs, YELLOW, 'left', b0.w * 0.55, HTITLE(f))
  chalkText(c, f.look.title, b0.x + b0.w - fw * 2, b0.y + fw + hs * 0.8, hs * 0.8, WHITE, 'right', b0.w * 0.38, HTITLE(f))
  g.fillStyle = alpha(WHITE, 0.5)
  g.fillRect(b0.x + fw * 2, snap(b0.y + fw + hs * 1.6, p), b0.w - fw * 4, p)
}

function caption(g: Ctx, f: PxFrameIn): void {
  const fr = hframe(f)
  const c = hctx(g, f)
  const p = c.p
  const b = fr.strip
  g.fillStyle = shade(c.board, -0.15)
  g.fillRect(b.x, b.y, b.w, b.h)
  g.fillStyle = alpha(WHITE, 0.6)
  for (let x = b.x; x < b.x + b.w; x += p * 3) g.fillRect(snap(x, p), b.y, p * 2, p)
  const text = f.sub.trim()
  if (!text) return
  const fit = fitBlock(g, plain(text), inset(b, p * 3, p * 2), b.h * 0.6 * f.look.capSize, 900, HBODY(f), 1)
  const parts = text.split('**')
  const total = parts.reduce((a, s) => a + measure(g, s, fit.size, 900, HBODY(f)), 0)
  let x = b.x + b.w / 2 - total / 2
  parts.forEach((s, i) => {
    if (!s) return
    x += chalkText(c, s, x, b.y + b.h / 2 + p, fit.size, i % 2 ? YELLOW : WHITE)
  })
}

function geo(s: PxScene, i: number, f: PxFrameIn) {
  const fr = hframe(f)
  const l = pickLayout(CHALK_LAYOUTS, s, i)
  return solveLayout(s, l[2], l[3], fr.work, fr.lower, snap(Math.min(f.W, f.H) * 0.03, f.look.p), picArOf(s, f))
}

/** 分区名：粉笔小字 + 一道短下划线；返回下面的内容区 */
function chalkLabel(c: HCtx, b: Box, r: PxRole): Box {
  const { p, f } = c
  if (!f.look.labels) return b
  const text = f.look.labelText[r] || ''
  if (!text) return b
  const fs = Math.max(p * 4, Math.min(c.S * 0.032, b.h * 0.14))
  const w = chalkText(c, text, b.x, b.y + fs * 0.6, fs, BLUE, 'left', b.w * 0.8, HTITLE(f))
  c.g.fillStyle = alpha(BLUE, 0.8)
  c.g.fillRect(snap(b.x, p), snap(b.y + fs * 1.3, p), snap(w, p), p)
  return { x: b.x, y: b.y + fs * 1.6 + p, w: b.w, h: b.h - fs * 1.6 - p }
}

/** 老式电视机：木纹外壳 + 圆角屏 + 右边旋钮 + 天线 */
function tv(c: HCtx, b: Box): void {
  const { g, p, f } = c
  const ant = snap(Math.min(b.h * 0.1, c.S * 0.05), p)
  const body = { x: b.x, y: b.y + ant, w: b.w, h: b.h - ant }
  pxLine(g, body.x + body.w / 2, body.y, body.x + body.w / 2 - ant * 1.4, b.y, p, '#3A3A3A')
  pxLine(g, body.x + body.w / 2, body.y, body.x + body.w / 2 + ant * 1.4, b.y, p, '#3A3A3A')
  const o = pxPanel(g, body, p, { fill: '#8A5A2B', line: '#3A2410', notch: 2, shadow: 'rgba(0,0,0,0.35)', shadowK: 2 })
  const knobW = f.look.player ? snap(Math.min(o.w * 0.14, c.S * 0.08), p) : 0
  const scr = { x: o.x + p * 3, y: o.y + p * 3, w: o.w - knobW - p * (knobW ? 7 : 6), h: o.h - p * 6 }
  pxPanel(g, inset(scr, -p), p, { fill: '#111', line: '#222', notch: 2 })
  drawHost(g, f, scr, () => {
    g.fillStyle = '#334'
    g.fillRect(scr.x, scr.y, scr.w, scr.h)
    drawPxIconC(g, 'user', scr.x + scr.w / 2, scr.y + scr.h / 2, Math.min(scr.w, scr.h) * 0.4, f.look.ip)
  })
  g.fillStyle = 'rgba(0,0,0,0.08)'
  for (let y = scr.y; y < scr.y + scr.h; y += p * 2) g.fillRect(scr.x, y, scr.w, Math.max(1, p * 0.5))
  if (!knobW) return
  const kx = o.x + o.w - knobW / 2 - p * 2
  for (let k = 0; k < 2; k += 1) {
    const d = snap(knobW * 0.55, p)
    pxPanel(g, { x: kx - d / 2, y: o.y + o.h * (0.2 + k * 0.28) - d / 2, w: d, h: d }, p, { fill: '#D9C7A0', line: '#3A2410', notch: 2 })
  }
  g.fillStyle = '#3A2410'
  for (let y = o.y + o.h * 0.68; y < o.y + o.h - p * 3; y += p * 2) g.fillRect(snap(kx - knobW * 0.3, p), snap(y, p), snap(knobW * 0.6, p), p)
  g.fillStyle = Math.floor(f.t * 2) % 2 ? '#E2574C' : '#7A2A22'
  g.fillRect(snap(kx - p, p), snap(o.y + o.h - p * 4, p), p * 2, p * 2)
}

function role(g: Ctx, r: PxRole, s: PxScene, b: Box, ts: number, f: PxFrameIn): void {
  const c = hctx(g, f)
  const p = c.p
  if (r === 'H') return tv(c, b)
  const inner = chalkLabel(c, b, r)
  if (r === 'K') return chalkKeywords(c, inner, s.kw ?? [], ts, lookOf(s.wk, CHALK_WORDS, 'w01'))
  if (r === 'E') return chalkEmphasis(c, inner, s.em ?? '', ts, lookOf(s.we, CHALK_WORDS, 'w08'))
  if (r === 'L') return chalkList(c, inner, s.list ?? [], ts, lookOf(s.wl, CHALK_WORDS, 'w15'))
  if (r === 'P') {
    const ids = (s.pics?.length ? s.pics : [0]).slice(0, 3)
    const ar = picArOf(s, f)
    const capH = s.picCap ? snap(Math.min(inner.h * 0.16, c.S * 0.05), p) : 0
    const area = { x: inner.x, y: inner.y + p * 4, w: inner.w, h: inner.h - capH - p * 6 }
    const k = picsAtOnce(area, ids.length, ar, p * 4)
    const cur = Math.floor(Math.max(0, ts) / 2.2) % ids.length
    const shown = k > 1 ? ids.slice(0, k) : [ids[cur] ?? 0]
    const cw = area.w / shown.length
    shown.forEach((id, j) => {
      if (ts < 0.1 + j * 0.2) return
      const pb = { x: area.x + j * cw + (k > 1 ? p * 2 : 0), y: area.y, w: cw - (k > 1 ? p * 4 : 0), h: area.h }
      const pi = pxPanel(g, pb, p, { fill: '#FFFFFF', line: '#BBBBBB', notch: 0, shadow: 'rgba(0,0,0,0.35)' })
      const ph = inset(pi, p * 2)
      drawPic(g, f, ph, id, ts, () => {
        g.fillStyle = hpal(f).accentSoft
        g.fillRect(ph.x, ph.y, ph.w, ph.h)
        drawPxIconC(g, 'image', ph.x + ph.w / 2, ph.y + ph.h / 2, Math.min(ph.w, ph.h) * 0.4, f.look.ip)
      })
      magnet(c, pb.x + pb.w / 2, pb.y, MAGNETS[(k > 1 ? j : cur) % 3]!)
    })
    if (k === 1 && ids.length > 1)
      ids.forEach((_, j) => {
        g.fillStyle = j === cur ? YELLOW : alpha(WHITE, 0.4)
        g.fillRect(snap(area.x + area.w - (ids.length - j) * p * 4, p), snap(area.y + area.h + p * 2, p), p * 3, p * 2)
      })
    if (capH) chalkText(c, s.picCap!, inner.x + inner.w / 2, inner.y + inner.h - capH / 2, capH * 0.7, WHITE, 'center', inner.w)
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
      const fs = Math.min(rh * 0.55, inner.w * 0.09)
      if (i < ci) chalkText(c, '✓', inner.x, y, fs, YELLOW)
      if (i === ci) chalkText(c, '→', inner.x + (Math.floor(f.t * 2) % 2 ? p : 0), y, fs, PINK)
      chalkText(c, `${i + 1}. ${ch.name}`, inner.x + fs * 1.3, y, fs, i === ci ? YELLOW : WHITE, 'left', inner.w - fs * 1.4)
    })
    return
  }
  chalkDemo(c, inner, s, ts)
}

// ───────── 动画 20 种 ─────────
const PP = (f: PxFrameIn): number => f.look.p
/** 粉笔写出来：从左往右一格格露出，笔尖冒粉笔灰 */
const write = (g: Ctx, r: PxRole, b: Box, k: number, draw: () => void, f: PxFrameIn): void => {
  if (k <= 0) return
  if (k >= 1) return draw()
  const p = PP(f)
  if (r === 'H') return masked(g, 'splitV', b, k, p, draw, 6)
  const e = stepped(k, 10)
  const x = b.x - p * 6 + (b.w + p * 12) * e
  g.save()
  g.beginPath()
  g.rect(b.x - p * 6, b.y - p * 6, x - (b.x - p * 6), b.h + p * 12)
  g.clip()
  draw()
  g.restore()
  g.fillStyle = alpha(WHITE, 0.7)
  for (let i = 0; i < 5; i += 1) g.fillRect(snap(x + (hash(i + k * 40) - 0.5) * p * 6, p), snap(b.y + b.h * hash(i * 3 + k * 17), p), p, p)
}
/** 板擦从左往右擦掉 */
const erase = (dir: number) => (g: Ctx, _r: PxRole, b: Box, k: number, draw: () => void, f: PxFrameIn): void => {
  if (k >= 1) return
  const p = PP(f)
  const e = stepped(k, 8)
  const x = dir > 0 ? b.x - p * 6 + (b.w + p * 12) * e : b.x + b.w + p * 6 - (b.w + p * 12) * e
  g.save()
  g.beginPath()
  if (dir > 0) g.rect(x, b.y - p * 6, b.x + b.w + p * 6 - x, b.h + p * 12)
  else g.rect(b.x - p * 6, b.y - p * 6, x - (b.x - p * 6), b.h + p * 12)
  g.clip()
  draw()
  g.restore()
  dither(g, dir > 0 ? { x: b.x, y: b.y, w: Math.max(p, x - b.x), h: b.h } : { x, y: b.y, w: Math.max(p, b.x + b.w - x), h: b.h }, p, alpha(WHITE, 0.12), 0.3, 9)
  const ew = snap(Math.min(b.w * 0.25, Math.min(f.W, f.H) * 0.09), p),
    eh = snap(ew * 0.4, p)
  const ey = b.y + b.h / 2 - eh / 2 + Math.sin(k * 20) * p * 4
  g.fillStyle = '#5E3A17'
  g.fillRect(snap(x - ew / 2, p), snap(ey, p), ew, snap(eh * 0.55, p))
  g.fillStyle = '#C9CED6'
  g.fillRect(snap(x - ew / 2, p), snap(ey + eh * 0.55, p), ew, snap(eh * 0.45, p))
}
/** 磁铁吸上：从下面推上来、顶上先出一颗磁铁 */
const stick = (g: Ctx, _r: PxRole, b: Box, k: number, draw: () => void, f: PxFrameIn): void => {
  if (k <= 0) return
  slid(g, k, 0, PP(f) * 12, PP(f), draw, true, 5)
  if (k < 0.6) magnet(hctx(g, f), b.x + b.w / 2, b.y, MAGNETS[0]!)
}
/** 拉下投影幕：从上往下一格格展开，下沿带一根杆 */
const screenDown = (g: Ctx, _r: PxRole, b: Box, k: number, draw: () => void, f: PxFrameIn): void => {
  const p = PP(f)
  masked(g, 'wipeD', b, k, p, draw, 8)
  if (k > 0 && k < 1) {
    g.fillStyle = '#C9CED6'
    g.fillRect(snap(b.x - p * 2, p), snap(b.y - p * 6 + (b.h + p * 12) * stepped(k, 8), p), snap(b.w + p * 4, p), p * 2)
  }
}
/** 粉笔描边：先画一圈框，再出内容 */
const outline = (g: Ctx, _r: PxRole, b: Box, k: number, draw: () => void, f: PxFrameIn): void => {
  if (k <= 0) return
  if (k >= 1) return draw()
  const c = hctx(g, f)
  const per = 2 * (b.w + b.h)
  let left = per * Math.min(1, k / 0.6)
  g.fillStyle = WHITE
  const pts: Array<[number, number, number, number]> = [[b.x, b.y, b.w, 0], [b.x + b.w, b.y, 0, b.h], [b.x + b.w, b.y + b.h, -b.w, 0], [b.x, b.y + b.h, 0, -b.h]]
  for (const [x, y, dx, dy] of pts) {
    const len = Math.abs(dx) + Math.abs(dy)
    const e = Math.max(0, Math.min(1, left / len))
    pxLine(g, x, y, x + dx * e, y + dy * e, c.p, WHITE)
    left -= len
    if (left <= 0) break
  }
  if (k > 0.6) faded(g, (k - 0.6) / 0.4, draw, 4)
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
export const CHALK_ANIMS: StyleAnim[] = [
  { id: 'a01', name: '粉笔写出来 · 板擦往右擦掉', sec: 0.5, enter: write, exit: erase(1) },
  { id: 'a02', name: '粉笔写出来 · 板擦往左擦掉', sec: 0.5, enter: write, exit: erase(-1) },
  { id: 'a03', name: '磁铁吸上 · 往下滑落', sec: 0.45, enter: stick, exit: SO(0, 1) },
  { id: 'a04', name: '拉下投影幕 · 卷回去', sec: 0.5, enter: screenDown, exit: MO('wipeD') },
  { id: 'a05', name: '先描框再出字 · 板擦擦掉', sec: 0.6, enter: outline, exit: erase(1) },
  { id: 'a06', name: '粉笔灰里显出来 · 灰散掉', sec: 0.45, enter: M('dissolve'), exit: MO('dissolve') },
  { id: 'a07', name: '从下往上写满 · 往下擦掉', sec: 0.45, enter: M('wipeU'), exit: MO('wipeU') },
  { id: 'a08', name: '从上往下写满 · 往上擦掉', sec: 0.45, enter: M('wipeD'), exit: MO('wipeD') },
  { id: 'a09', name: '横百叶窗 · 合上', sec: 0.4, enter: M('blindsH'), exit: MO('blindsH') },
  { id: 'a10', name: '竖百叶窗 · 合上', sec: 0.4, enter: M('blindsV'), exit: MO('blindsV') },
  { id: 'a11', name: '棋盘格 · 棋盘格消失', sec: 0.5, enter: M('checker'), exit: MO('checker') },
  { id: 'a12', name: '阶梯铺开 · 阶梯收回', sec: 0.5, enter: M('stair'), exit: MO('stair') },
  { id: 'a13', name: '左右拉开 · 合上', sec: 0.4, enter: M('splitH'), exit: MO('splitH') },
  { id: 'a14', name: '上下拉开 · 合上', sec: 0.4, enter: M('splitV'), exit: MO('splitV') },
  { id: 'a15', name: '方框展开 · 收回', sec: 0.4, enter: M('iris'), exit: MO('iris') },
  { id: 'a16', name: '十字展开 · 十字收起', sec: 0.4, enter: M('cross'), exit: MO('cross') },
  { id: 'a17', name: '从左边滑进 · 往右滑走', sec: 0.4, enter: S(-0.6, 0), exit: SO(1, 0) },
  { id: 'a18', name: '从右边滑进 · 往左滑走', sec: 0.4, enter: S(0.6, 0), exit: SO(-1, 0) },
  { id: 'a19', name: '闪两下 · 闪两下消失', sec: 0.35, enter: (g, _r, _b, k, d) => blinked(g, k, d), exit: (g, _r, _b, k, d) => (k < 1 ? blinked(g, 1 - k, d) : undefined) },
  { id: 'a20', name: '分档淡入 · 淡出', sec: 0.4, enter: (g, _r, _b, k, d) => faded(g, k, d), exit: (g, _r, _b, k, d) => (k < 1 ? faded(g, 1 - k, d) : undefined) }
]

/** 教鞭：从右下伸到这一段最先写的那块，点两下 */
function overlay(g: Ctx, f: PxFrameIn, cur: { s: PxScene; ts: number; geo: { boxes: Partial<Record<PxRole, Box>> } }): void {
  if (f.look.decor <= 0 || cur.ts < 0.3 || cur.ts > 2.6) return
  const tgt = (['E', 'G', 'K', 'L', 'P'] as PxRole[]).map((r) => cur.geo.boxes[r]).find(Boolean)
  if (!tgt) return
  const p = f.look.p
  const k = (1 - (1 - prog(cur.ts, 0.3, 0.4)) ** 3) * (cur.ts > 2.3 ? 1 - (cur.ts - 2.3) / 0.3 : 1)
  const tap = cur.ts > 0.8 && cur.ts < 1.6 ? Math.abs(Math.sin((cur.ts - 0.8) * 8)) * p * 3 : 0
  const from = { x: Math.min(f.W * 1.02, tgt.x + tgt.w + Math.min(f.W, f.H) * 0.35), y: Math.min(f.H * 0.98, tgt.y + tgt.h + Math.min(f.W, f.H) * 0.3) }
  const to = { x: tgt.x + tgt.w * 0.5 + tap, y: tgt.y + tgt.h * 0.55 + tap }
  const tip = { x: from.x + (to.x - from.x) * k, y: from.y + (to.y - from.y) * k }
  const len = Math.hypot(from.x - to.x, from.y - to.y)
  const a = Math.atan2(from.y - to.y, from.x - to.x)
  // 教鞭只画伸进来的那一截（不横穿整个画面）
  const n = Math.round(Math.min(len, Math.min(f.W, f.H) * 0.42) / p)
  for (let i = 0; i < n; i += 1) {
    const w = i < 3 ? p : i < n * 0.6 ? p * 2 : p * 3
    g.fillStyle = i < 3 ? WHITE : '#B07A4A'
    g.fillRect(snap(tip.x + Math.cos(a) * i * p, p), snap(tip.y + Math.sin(a) * i * p, p), w, w)
  }
}

const SPEC: StyleSpec = { geo, bg, role, anims: CHALK_ANIMS, rotate: ['a01', 'a03', 'a05', 'a04', 'a02', 'a06', 'a07', 'a17'], caption, overlay }
export function paintChalkFrame(g: Ctx, f: PxFrameIn): void {
  composeFrame(g, f, SPEC)
}
void boardOf
