/**
 * 简约演示 风格13「像素冒险榜」：一局像素 RPG 的游戏画面。
 * - 顶上 HUD（头像、等级、血条 / 经验条、第几关、金币）；主画面是金边游戏屏；
 * - 关键词 / 重点词 / 并列词是道具、LEVEL UP、背包这类游戏界面（pxRpgWords.ts，21 种）；MG 演示 25 种（pxRpgDemos.ts）；
 * - 字幕在 RPG 对话框里（名字牌 + 打字机 + 闪烁的 ▼）；
 * - 版式 40 种（c 游戏屏大 20、m 游戏屏小窗 20），动画 20 种（从天而降 + 尘土、传送扫描线、冲刺、魔法阵……）。
 */
import { drawPxIconC } from './pixelIcons'
import { clamp01, fitBlock, hash, inset, lerp, plain, pxPanel, pxText, shade, snap, sparkle, stepped, type Box, type Ctx } from './pixelKit'
import type { PxFrameIn, PxScene } from './pixelScene'
import type { PxRole } from './pixelThemes'
import { blinked, chapterAt, composeFrame, drawHost, drawPic, faded, lay, lookOf, masked, picArOf, picsAtOnce, pickLayout, slid, solveLayout, type LayoutRow, type StyleAnim, type StyleSpec } from './pxStyleKit'
import { GOLD, NAVY, RBODY, RUI, WHITE, dimOf, hud, rframe, rpal, rwin, tri, type RCtx } from './pxRpgChrome'
import { RPG_WORDS, rpgEmphasis, rpgKeywords, rpgList } from './pxRpgWords'
import { RPG_DEMOS, rpgDemo } from './pxRpgDemos'

export { RPG_WORDS, RPG_DEMOS }
export const RPG_LAYOUTS: LayoutRow[] = [
  lay('c01', '游戏屏居左 · 右边一列菜单', '[H1.6 (E K L G P N)1]'),
  lay('c02', '游戏屏居右 · 左边一列菜单', '[(E K L G P N)1 H1.6]'),
  lay('c03', '游戏屏 + 道具 · 下排任务栏', '([H1.5 (E K)0.8]1.4 [G L P N]1)'),
  lay('c04', '游戏屏居中 · 两侧装备栏', '[(K L N)0.8 H1.6 (E G P)1]'),
  lay('c05', '道具在上 · 游戏屏 · 下排三格', '([(E K)0.8 H1.6]1.5 [L G1.4 P N0.6]1)'),
  lay('c06', '游戏屏 + 道具 · 右边一列任务', '[(H1.3 [K E]0.7)1.4 (G1.3 L1 P1 N0.6)1]'),
  lay('c07', '游戏屏 + 大演示 · 底下一排道具', '([H1.8 G1.2]1.5 [E K L P N]0.8)'),
  lay('c08', '道具横在顶 · 中间游戏屏', '([K E N]0.6 [P H1.8 L]1.6 G1)'),
  lay('c09', '游戏屏 · 右上成就 · 右下背包', '[H1.7 (E0.7 [K N]0.6 G1.2 [L P])1]'),
  lay('c10', '左上成就 · 下面背包 · 右边游戏屏', '[(E0.7 [K N]0.6 G1.2 [L P])1 H1.7]'),
  lay('c11', '上排两件道具 · 大游戏屏 · 底下指令', '([K E]0.5 [H1.8 (G P)1]1.6 [L N]0.5)'),
  lay('c12', '游戏屏底下压一排装备', '[(H1.6 [K E L]0.5)1.5 (G1.3 P1 N0.5)1]'),
  lay('c13', '左边队伍 · 中间游戏屏 · 右边任务', '[(L1 N0.6)0.7 (H1.5 K0.5)1.5 (E0.6 G1.5 P1)1]'),
  lay('c14', '游戏屏 + 图鉴叠放 · 右边任务', '[(H1.5 P0.9)1.4 (E0.6 G1.4 [K L N])1.1]'),
  lay('c15', '大游戏屏 · 右边上下两窗', '[H1.8 ((E K L)1 (G P N)1.4)1]'),
  lay('c16', '顶上 BOSS 条 · 游戏屏 + 背包', '(E0.5 [H1.7 (K L G P N)1]1.6)'),
  lay('c17', '游戏屏 · 底下技能栏和背包', '(H1.6 [(E K)1 G1.3 (L P N)1]0.9)'),
  lay('c18', '左侧技能 · 游戏屏 · 右侧道具', '[(G1.2 N0.5)0.9 (H1.6 [L P]0.5)1.5 (E K)0.7]'),
  lay('c19', '游戏屏加宽 · 右栏三层', '[H2 ((E K)0.8 [G P]1.2 [L N]0.6)1]'),
  lay('c20', '上面游戏屏和成就 · 下面四格', '([H1.7 (E N)0.6]1.5 [K L G1.3 P]1)'),
  lay('m01', '小游戏屏左上 · 任务窗占大头', '[(H1 K0.7 N0.5)0.8 (E0.6 G2 [L P])2]'),
  lay('m02', '任务窗占大头 · 小游戏屏右上', '[(E0.6 G2 [L P])2 (H1 K0.7 N0.5)0.8]'),
  lay('m03', '上排小游戏屏 + 两窗 · 下面大任务', '([H1 E1 K1]0.8 [G2 (L P N)1]1.6)'),
  lay('m04', '大任务窗 + 图鉴 · 右边一列', '[(G1.6 P1)1.6 (H1 E0.6 K0.6 L0.8 N0.4)1]'),
  lay('m05', '任务窗 + 右上游戏屏', '[(G1.5 [P L])1.4 (H1.2 E0.6 K0.6 N0.5)1]'),
  lay('m06', '左演示 · 右游戏屏和道具', '[(E0.6 G1.6)1.2 (H1.6 [K L]0.7 [P N]0.6)1.4]'),
  lay('m07', '大演示居中 · 两侧各一列', '[(K E L)0.9 G2 (H1 P1 N0.5)1]'),
  lay('m08', '超大演示 · 右边一列小窗', '[G2.2 (H1 E0.6 K0.6 [L P] N0.4)1]'),
  lay('m09', '左边一列小窗 · 超大演示', '[(H1 E0.6 K0.6 [L P] N0.4)1 G2.2]'),
  lay('m10', '演示 + 图鉴并排 · 底下一排', '([G1.6 P1.1]1.5 [H1 (E K)1 L1 N0.6]0.9)'),
  lay('m11', '顶上一排 · 图鉴 + 演示', '([H1 (E K)1 L1 N0.6]0.9 [P1.1 G1.6]1.5)'),
  lay('m12', '小游戏屏 + 大演示 + 成就 · 底下一排', '([H0.9 G2 (E K)1]1.3 [L P N]0.7)'),
  lay('m13', '演示压着背包 · 右边小游戏屏', '[(G1.6 [L P]1)1.6 (H1 E0.7 K0.7 N0.5)0.9]'),
  lay('m14', '左边小游戏屏 · 演示压着背包', '[(H1 E0.7 K0.7 N0.5)0.9 (G1.6 [L P]1)1.6]'),
  lay('m15', '上面大演示 · 下排小游戏屏和三窗', '([G2 (L P N)1]1.6 [H1 E1 K1]0.8)'),
  lay('m16', '演示 + 背包 + 图鉴 · 底下小游戏屏', '([G1.4 L1 P1]1.4 [H0.9 E1 K1 N0.6]0.8)'),
  lay('m17', '道具横在顶 · 演示和小游戏屏', '([K E N]0.6 [G1.8 (H1 P1 L1)1]1.6)'),
  lay('m18', '左边演示叠背包 · 右边小游戏屏叠图鉴', '[(E0.7 G1.6 L1)1.5 (H1 K0.7 P1.2 N0.4)1]'),
  lay('m19', '中间演示 · 左上小游戏屏 · 右下图鉴', '[(H1 K0.8 L1)0.9 (E0.6 G2)1.6 (P1.2 N0.6)0.9]'),
  lay('m20', '演示占满 · 底下小游戏屏一排', '(G2 [H1 E1 K1 L1 P1 N0.6]0.9)')
]

function bg(g: Ctx, f: PxFrameIn): void {
  const { W, H } = f
  const p = f.look.p
  const P = rpal(f)
  const bands = 8
  for (let i = 0; i < bands; i += 1) {
    g.fillStyle = shade(P.bg, (i / bands) * 0.5)
    g.fillRect(0, snap((H * 0.62 * i) / bands, p), W, snap((H * 0.62) / bands, p) + p)
  }
  if (f.look.decor > 0)
    for (let k = 0; k < 5; k += 1) {
      const cw = Math.min(W, H) * (0.12 + hash(k * 3) * 0.08) * Math.min(1.4, f.look.decor)
      const x = snap((((hash(k) * W * 1.3 - f.t * W * 0.01 * (1 + k * 0.3)) % (W * 1.3)) + W * 1.3) % (W * 1.3) - W * 0.15, p)
      const y = snap(H * (0.08 + hash(k * 7) * 0.3), p)
      g.fillStyle = 'rgba(255,255,255,0.85)'
      g.fillRect(x, y, snap(cw, p), snap(cw * 0.14, p))
      g.fillRect(x + snap(cw * 0.18, p), y - snap(cw * 0.1, p), snap(cw * 0.42, p), snap(cw * 0.1, p))
      g.fillRect(x + snap(cw * 0.34, p), y - snap(cw * 0.18, p), snap(cw * 0.2, p), snap(cw * 0.08, p))
    }
  g.fillStyle = shade(P.accentDark, 0.35)
  for (let x = 0; x < W; x += p * 2) {
    const h = (Math.abs(((x / (W * 0.18)) % 2) - 1) * 0.6 + 0.4) * H * 0.16
    g.fillRect(x, snap(H * 0.62 - h, p), p * 2, h + p)
  }
  g.fillStyle = P.floor
  g.fillRect(0, snap(H * 0.62, p), W, H)
  g.fillStyle = shade(P.floor, -0.12)
  const tile = snap(Math.min(W, H) * 0.05, p)
  for (let y = snap(H * 0.62, p); y < H; y += tile) for (let x = ((y / tile) % 2) * tile; x < W; x += tile * 2) g.fillRect(x, y, p * 2, p)
  if (f.look.decor > 0)
    for (let k = 0; k < 6; k += 1) {
      const x = snap(W * (0.05 + k * 0.18 + hash(k * 11) * 0.05), p),
        y = snap(H * 0.64, p),
        s = snap(Math.min(W, H) * 0.035 * f.look.decor, p)
      g.fillStyle = shade(P.floor, -0.35)
      g.fillRect(x - s, y - s * 2, s * 2, s * 2)
      g.fillRect(x - s * 0.5, y - s * 2.6, s, s)
      g.fillStyle = '#7A5230'
      g.fillRect(x - p, y, p * 2, s * 0.8)
    }
  hud(g, f)
}

function caption(g: Ctx, f: PxFrameIn): void {
  const fr = rframe(f)
  const p = f.look.p
  const c: RCtx = { g, p, f, S: Math.min(f.W, f.H) }
  const i = rwin(c, fr.dlg)
  const text = f.sub.trim()
  const nb = { x: fr.dlg.x + p * 6, y: fr.dlg.y - snap(fr.dlg.h * 0.22, p), w: snap(fr.dlg.h * 0.95, p), h: snap(fr.dlg.h * 0.32, p) }
  pxPanel(g, nb, p, { fill: GOLD(f), line: shade(rpal(f).line, -0.3), notch: 1 })
  pxText(g, '主播', nb.x + nb.w / 2, nb.y + nb.h / 2, nb.h * 0.6, { family: RUI(f), weight: 700, color: rpal(f).line, align: 'center' })
  if (!text) return
  const full = plain(text)
  // 打字机：中文一个字 0.045 秒、英文一个字母 0.018 秒，最长 0.9 秒打完
  const per = /[\u4e00-\u9fff]/.test(full) ? 0.045 : 0.018
  const k = clamp01(f.subT / Math.min(0.9, Math.max(0.3, [...full].length * per)))
  const fit = fitBlock(g, full, inset(i, p * 2), i.h * 0.42 * f.look.capSize, 800, RBODY(f), 2)
  let left = Math.ceil([...full].length * k)
  const lh = fit.size * 1.3
  let y = i.y + i.h / 2 - ((fit.lines.length - 1) * lh) / 2
  let hot = false
  let src = text
  for (const line of fit.lines) {
    let x = i.x + p * 3
    let used = 0
    while (used < [...line].length && src.length) {
      if (src.startsWith('**')) {
        hot = !hot
        src = src.slice(2)
        continue
      }
      const ch = [...src][0]!
      src = src.slice(ch.length)
      used += 1
      if (left <= 0) continue
      left -= 1
      x += pxText(g, ch, x, y, fit.size, { family: RBODY(f), weight: 800, color: hot ? GOLD(f) : WHITE })
    }
    y += lh
  }
  if (k >= 1 && Math.floor(f.t * 2.5) % 2 === 0) tri(g, i.x + i.w - p, i.y + i.h - p, p, GOLD(f))
}

function geo(s: PxScene, i: number, f: PxFrameIn) {
  const fr = rframe(f)
  const l = pickLayout(RPG_LAYOUTS, s, i)
  return solveLayout(s, l[2], l[3], fr.work, fr.lower, snap(Math.min(f.W, f.H) * 0.025, f.look.p), picArOf(s, f))
}

function role(g: Ctx, r: PxRole, s: PxScene, b: Box, ts: number, f: PxFrameIn): void {
  const p = f.look.p
  const c: RCtx = { g, p, f, S: Math.min(f.W, f.H) }
  const P = rpal(f)
  if (r === 'H') {
    const o = pxPanel(g, b, p, { fill: GOLD(f), line: shade(P.line, -0.3), notch: 2, shadow: P.shadow, shadowK: 2 })
    const scr = inset(o, p * 3)
    g.fillStyle = '#10142A'
    g.fillRect(scr.x - p, scr.y - p, scr.w + p * 2, scr.h + p * 2)
    drawHost(g, f, scr, () => drawPxIconC(g, 'user', scr.x + scr.w / 2, scr.y + scr.h / 2, Math.min(scr.w, scr.h) * 0.4, f.look.ip))
    const gem = p * 3
    for (const [x, y] of [[o.x, o.y], [o.x + o.w - gem, o.y], [o.x, o.y + o.h - gem], [o.x + o.w - gem, o.y + o.h - gem]] as const) {
      g.fillStyle = Math.floor(f.t * 2) % 2 ? P.accent : shade(P.accent, 0.3)
      g.fillRect(x, y, gem, gem)
      g.fillStyle = WHITE
      g.fillRect(x, y, p, p)
    }
    if (!f.look.player) return
    const nh = snap(Math.max(p * 7, Math.min(scr.h * 0.11, c.S * 0.05)), p)
    const nb = { x: scr.x + p * 2, y: scr.y + scr.h - nh - p * 2, w: Math.min(scr.w * 0.5, nh * 6), h: nh }
    pxPanel(g, nb, p, { fill: NAVY(f), line: WHITE, notch: 1, alpha: 0.92 })
    pxText(g, '勇者 · 主播', nb.x + p * 3, nb.y + nh / 2, nh * 0.55, { family: RUI(f), weight: 700, color: WHITE, maxW: nb.w * 0.55 })
    for (let k = 0; k < 3; k += 1) drawPxIconC(g, 'heart', nb.x + nb.w - nh * (0.55 + k * 0.75), nb.y + nh / 2, nh * 0.65, f.look.ip)
    return
  }
  if (r === 'K') return rpgKeywords(c, b, s.kw ?? [], ts, lookOf(s.wk, RPG_WORDS, 'w01'))
  if (r === 'E') return rpgEmphasis(c, b, s.em ?? '', ts, lookOf(s.we, RPG_WORDS, 'w08'))
  if (r === 'L') return rpgList(c, b, s.list ?? [], ts, lookOf(s.wl, RPG_WORDS, 'w15'))
  if (r === 'P') {
    const ids = s.pics?.length ? s.pics : [0]
    const ar = picArOf(s, f)
    const cur = Math.floor(Math.max(0, ts) / 2.2) % ids.length
    const inner = rwin(c, b, `图鉴 No.${String((ids[cur] ?? 0) + 1).padStart(2, '0')}`, 'book')
    const capH = s.picCap ? snap(Math.min(inner.h * 0.16, c.S * 0.05), p) : 0
    const pic = { ...inner, h: inner.h - capH }
    const k = picsAtOnce(pic, ids.length, ar, p * 2)
    const empty = (bb: Box) => () => drawPxIconC(g, 'image', bb.x + bb.w / 2, bb.y + bb.h / 2, Math.min(bb.w, bb.h) * 0.4, f.look.ip)
    if (k > 1) {
      const cw = (pic.w - p * 2 * (k - 1)) / k
      ids.slice(0, k).forEach((id, j) => {
        const bb = { x: pic.x + j * (cw + p * 2), y: pic.y, w: cw, h: pic.h }
        drawPic(g, f, bb, id, ts, empty(bb))
        pxPanel(g, inset(bb, -p), p, { line: GOLD(f), lw: 1, notch: 0 })
      })
    } else {
      drawPic(g, f, pic, ids[cur] ?? 0, ts, empty(pic))
      pxPanel(g, inset(pic, -p), p, { line: GOLD(f), lw: 1, notch: 0 })
      if (ids.length > 1)
        ids.forEach((_, j) => {
          g.fillStyle = j === cur ? GOLD(f) : shade(NAVY(f), 0.3)
          g.fillRect(snap(inner.x + inner.w - (ids.length - j) * p * 4, p), snap(pic.y + p * 2, p), p * 3, p * 2)
        })
    }
    if (capH) pxText(g, s.picCap!, inner.x + inner.w / 2, inner.y + inner.h - capH / 2, capH * 0.7, { family: RBODY(f), weight: 800, color: WHITE, align: 'center', maxW: inner.w })
    return
  }
  if (r === 'N') return worldMap(c, b)
  rpgDemo(c, b, s, ts)
}

function worldMap(c: RCtx, b: Box): void {
  const { g, p, f } = c
  const P = rpal(f)
  const inner = rwin(c, b, '世界地图', 'flag')
  const { list, i: ci } = chapterAt(f)
  const n = Math.max(1, Math.min(6, list.length))
  const from = Math.max(0, Math.min(list.length - n, ci - 2))
  const pts = Array.from({ length: n }, (_, k) => ({ x: inner.x + inner.w * ((k + 0.5) / n), y: inner.y + inner.h * (k % 2 ? 0.62 : 0.32) }))
  for (let k = 0; k < n - 1; k += 1) {
    const a = pts[k]!,
      bb = pts[k + 1]!
    const steps = Math.max(2, Math.floor(Math.hypot(bb.x - a.x, bb.y - a.y) / (p * 3)))
    for (let s = 0; s < steps; s += 2) {
      g.fillStyle = from + k < ci ? GOLD(f) : dimOf(f)
      g.fillRect(snap(lerp(a.x, bb.x, s / steps), p), snap(lerp(a.y, bb.y, s / steps), p), p * 2, p * 2)
    }
  }
  pts.forEach((pt, k) => {
    const idx = from + k
    const d = snap(Math.min(inner.h * 0.24, (inner.w / n) * 0.4), p)
    pxPanel(g, { x: pt.x - d / 2, y: pt.y - d / 2, w: d, h: d }, p, { fill: idx < ci ? P.accent : idx === ci ? GOLD(f) : shade(NAVY(f), 0.3), line: WHITE, notch: 1 })
    pxText(g, String(idx + 1), pt.x, pt.y, d * 0.55, { family: RUI(f), weight: 700, color: idx === ci ? P.line : WHITE, align: 'center' })
    pxText(g, list[idx]?.name ?? '', pt.x, pt.y + d * 1.05, Math.min(d * 0.5, inner.h * 0.14), { family: RBODY(f), weight: 800, color: idx === ci ? GOLD(f) : WHITE, align: 'center', maxW: inner.w / n })
    if (idx === ci) drawPxIconC(g, 'flag', pt.x, pt.y - d * 0.95 + (Math.floor(f.t * 3) % 2 ? -p : 0), d * 0.8, f.look.ip)
  })
}

// ───────── 动画 20 种 ─────────
const PP = (f: PxFrameIn): number => f.look.p
/** 从天上掉下来、落地带一点尘土 */
function dropIn(g: Ctx, b: Box, k: number, draw: () => void, f: PxFrameIn): void {
  if (k <= 0) return
  if (k >= 1) return draw()
  const p = PP(f)
  const fall = k < 0.7 ? stepped(k / 0.7, 5) : 1
  const bounce = k >= 0.7 ? Math.sin(((k - 0.7) / 0.3) * Math.PI) * p * 4 : 0
  g.save()
  g.translate(0, snap(-(1 - fall) * (b.y + b.h + p * 10) - bounce, p))
  draw()
  g.restore()
  if (k >= 0.7) {
    g.fillStyle = 'rgba(255,255,255,0.8)'
    const s = (k - 0.7) / 0.3
    for (let i = 0; i < 4; i += 1) {
      g.fillRect(snap(b.x - s * p * 8 + i * p * 2, p), snap(b.y + b.h - p * (2 + (i % 2)), p), p * 2, p * 2)
      g.fillRect(snap(b.x + b.w + s * p * 8 - i * p * 2, p), snap(b.y + b.h - p * (2 + (i % 2)), p), p * 2, p * 2)
    }
  }
}
/** 往下掉出画面，最后闪两下 */
function dropOut(g: Ctx, b: Box, k: number, draw: () => void, f: PxFrameIn): void {
  if (k >= 1) return
  g.save()
  if (Math.floor(k * 10) % 2 === 1) g.globalAlpha *= 0.3
  g.translate(0, snap(k * k * (f.H - b.y + PP(f) * 10), PP(f)))
  draw()
  g.restore()
}
/** 冲刺：从一侧冲进来，后面拖几条速度线 */
const dash = (dir: number) => (g: Ctx, _r: PxRole, b: Box, k: number, draw: () => void, f: PxFrameIn): void => {
  if (k <= 0) return
  const p = PP(f)
  slid(g, k, dir * f.W * 0.6, 0, p, draw, true, 5)
  if (k < 0.8) {
    g.fillStyle = 'rgba(255,255,255,0.75)'
    const off = dir * f.W * 0.6 * (1 - stepped(k, 5))
    for (let i = 0; i < 4; i += 1) g.fillRect(snap(dir > 0 ? b.x + b.w + off : b.x + off - p * 16, p), snap(b.y + b.h * (0.2 + i * 0.2), p), p * 16, p)
  }
}
/** 魔法阵：方框展开 + 四角星光 */
const magic = (g: Ctx, _r: PxRole, b: Box, k: number, draw: () => void, f: PxFrameIn): void => {
  masked(g, 'iris', b, k, PP(f), draw)
  if (k > 0 && k < 1) for (const [x, y] of [[b.x, b.y], [b.x + b.w, b.y], [b.x, b.y + b.h], [b.x + b.w, b.y + b.h]] as const) sparkle(g, x, y, PP(f), GOLD(f), 2 + (Math.floor(k * 8) % 2))
}
/** 传送：扫描线一行行亮 + 两边光柱 */
const warp = (g: Ctx, _r: PxRole, b: Box, k: number, draw: () => void, f: PxFrameIn): void => {
  masked(g, 'scan', b, k, PP(f), draw)
  if (k > 0 && k < 1) {
    g.fillStyle = 'rgba(160,220,255,0.55)'
    g.fillRect(snap(b.x - PP(f) * 2, PP(f)), b.y, PP(f) * 2, b.h * k)
    g.fillRect(snap(b.x + b.w, PP(f)), b.y, PP(f) * 2, b.h * k)
  }
}
/** 落定时抖两下 */
const thud = (g: Ctx, _r: PxRole, _b: Box, k: number, draw: () => void, f: PxFrameIn): void => {
  if (k <= 0) return
  if (k >= 1) return draw()
  const p = PP(f)
  g.save()
  g.translate(k < 0.5 ? 0 : snap(Math.sin(k * 40) * p * (1 - k) * 3, p), snap(-(1 - stepped(Math.min(1, k * 2), 4)) * p * 10, p))
  draw()
  g.restore()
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
const drop = { enter: (g: Ctx, _r: PxRole, b: Box, k: number, d: () => void, f: PxFrameIn) => dropIn(g, b, k, d, f), exit: (g: Ctx, _r: PxRole, b: Box, k: number, d: () => void, f: PxFrameIn) => dropOut(g, b, k, d, f) }
export const RPG_ANIMS: StyleAnim[] = [
  { id: 'a01', name: '从天而降 + 落地尘土 · 掉出画面', sec: 0.45, ...drop },
  { id: 'a02', name: '传送扫描线 · 扫描线熄灭', sec: 0.5, enter: warp, exit: MO('scan') },
  { id: 'a03', name: '从左冲刺进来 · 往右冲走', sec: 0.45, enter: dash(-1), exit: SO(1, 0) },
  { id: 'a04', name: '从右冲刺进来 · 往左冲走', sec: 0.45, enter: dash(1), exit: SO(-1, 0) },
  { id: 'a05', name: '魔法阵展开 · 收回', sec: 0.5, enter: magic, exit: MO('iris') },
  { id: 'a06', name: '从下面跳出来回弹 · 掉下去', sec: 0.5, enter: S(0, 0.6, true), exit: drop.exit },
  { id: 'a07', name: '复活闪烁 · 闪烁消失', sec: 0.4, enter: (g, _r, _b, k, d) => blinked(g, k, d), exit: (g, _r, _b, k, d) => (k < 1 ? blinked(g, 1 - k, d) : undefined) },
  { id: 'a08', name: '像素溶解 · 溶解消失', sec: 0.45, enter: M('dissolve'), exit: MO('dissolve') },
  { id: 'a09', name: '横百叶窗 · 合上', sec: 0.4, enter: M('blindsH'), exit: MO('blindsH') },
  { id: 'a10', name: '竖百叶窗 · 合上', sec: 0.4, enter: M('blindsV'), exit: MO('blindsV') },
  { id: 'a11', name: '棋盘格出现 · 棋盘格消失', sec: 0.5, enter: M('checker'), exit: MO('checker') },
  { id: 'a12', name: '阶梯铺开 · 阶梯收回', sec: 0.5, enter: M('stair'), exit: MO('stair') },
  { id: 'a13', name: '十字展开 · 十字收起', sec: 0.4, enter: M('cross'), exit: MO('cross') },
  { id: 'a14', name: '左右拉开 · 往中间合上', sec: 0.4, enter: M('splitH'), exit: MO('splitH') },
  { id: 'a15', name: '上下拉开 · 往中间合上', sec: 0.4, enter: M('splitV'), exit: MO('splitV') },
  { id: 'a16', name: '重重落下抖两下 · 掉出画面', sec: 0.45, enter: thud, exit: drop.exit },
  { id: 'a17', name: '从左往右擦出 · 往右擦掉', sec: 0.4, enter: M('wipeL'), exit: MO('wipeR') },
  { id: 'a18', name: '分档淡入 · 分档淡出', sec: 0.4, enter: (g, _r, _b, k, d) => faded(g, k, d), exit: (g, _r, _b, k, d) => (k < 1 ? faded(g, 1 - k, d) : undefined) },
  { id: 'a19', name: '从上面滑落 · 往上飞走', sec: 0.4, enter: S(0, -1), exit: SO(0, -1) },
  { id: 'a20', name: '从下往上升起 · 往下沉', sec: 0.45, enter: M('wipeU'), exit: MO('wipeU') }
]

function overlay(g: Ctx, f: PxFrameIn, cur: { s: PxScene; ts: number }): void {
  if (cur.ts > 0.9 || cur.s.t <= 0) return
  const fr = rframe(f)
  const p = f.look.p
  const k = cur.ts / 0.9
  g.save()
  g.globalAlpha = 1 - k * k
  pxText(g, '+10', fr.hud.x + fr.hud.w - fr.hud.h * 1.6, snap(fr.hud.y + fr.hud.h + p * 4 - k * p * 8, p), fr.hud.h * 0.35, { family: RUI(f), weight: 700, color: GOLD(f), shadow: shade(rpal(f).line, -0.3), p })
  g.restore()
}
function shake(f: PxFrameIn, s: PxScene, ts: number): [number, number] {
  if (!s.em || ts > 0.35 || s.t <= 0) return [0, 0]
  const p = f.look.p
  return [snap(Math.sin(ts * 90) * p, p), snap(Math.cos(ts * 70) * p, p)]
}

const SPEC: StyleSpec = { geo, bg, role, anims: RPG_ANIMS, rotate: ['a01', 'a02', 'a03', 'a05', 'a16', 'a06', 'a04', 'a08'], caption, overlay, shake }
export function paintRpgFrame(g: Ctx, f: PxFrameIn): void {
  composeFrame(g, f, SPEC)
}
