/**
 * 视频效果「多层版式」：第四十五种剪辑风格「青绿线路图」（fx-eb3-nord-metro），霓虹海报九色系列的青绿。
 *
 * 黑底 + 一种青绿（参考图五月那张：细网格线 + 时刻表 / 线路图一样的文字块）：
 * - 背景是很淡的青绿细网格。画面上是一张地铁线路图：一条粗青绿线路（只走直角和 45° 转弯）连着一串站（圆点），
 *   每个站右边挂一个内容框：第一站是主画面（大矩形框，按脸取景，不抠像），后面每个素材 / 重点词各占一站
 *   （素材框 / 青绿底黑字撑满的词框）。线路从上一站的框下面（或上面）绕过去接到下一站。
 * - 一个亮点（小列车，带拖尾）沿线路开到当前内容的站；整张线路图像镜头一样跟着平移（途中稍微拉远再推近），
 *   让当前站的框居中。讲完素材 / 重点词，列车开回主画面站，镜头跟回来。列车走过的线路是亮的，前面的暗一点。
 * - 主画面不在镜头中间时，左上角滑出一个小的主画面窗，说话人一直看得见。
 * - 字幕：最下面一块固定的站牌（青绿底黑字撑满，左上角黑底小标签「NOW」），换句时站牌从下往上翻上来。
 * - 顶上青绿标题块 + 小号信息字；底部大字（竖屏在站牌上面，横屏在右上角）。
 *
 * 眉头注释不 import 引擎（技能索引自检会把引擎换成桩），元件表照本文件写，改元件时一起改。
 */

import { withCards } from './fxEb3Cards'
import { strParam as wstr, numParam as wnum, boolParam, type MotionValues } from './motionParams'
import { type Eb3EffectDef, type Eb3Painter } from './fxEb3'
import { B, C, I, R, T, clamp, clamp01, frameOf, sec, timeOf, type Box, type Ctx, type FxItem, type Pict } from './fxWgKit'
import {
  NORD,
  autoLines,
  drawCover,
  drawFace,
  faceYOf,
  fillText,
  hold3,
  inSecOf,
  infoText,
  isCjk,
  lerp,
  matSpans,
  outCubic,
  smooth,
  subOf,
  tag,
  wordSpans,
  type NordTools
} from './fxEb3Nord'
import { trySubFx } from './fxEb3Subs'

export const EB3NMETRO_EFFECT_ASSETS: Eb3EffectDef[] = [
  {
    id: 'fx-eb3-nord-metro',
    name: '青绿线路图（整片：黑底青绿海报；淡网格上一张地铁线路图，第一站是主画面框，素材 / 重点词各占一站；讲到哪个，小列车就开到哪站、镜头跟着平移过去，讲完开回主画面；镜头离开时左上角留小窗；最下面一块站牌放字幕。加在口播片段上）',
    category: 'eb3',
    durationFrames: 300,
    params: [
      T('title', '顶上色块里的标题', '五月线路图'),
      T('foot', '底部撑满的大字', 'MAI'),
      T('line', '线路名（站牌和站名标签上的小字）', 'LINE 05'),
      T('words', '重点词站（「秒 文字」用 | 分隔，停 hold 秒；字前面加 % = 大数字卡（数字/说明）、> = 清单卡（a/b/c）、" = 金句卡、= = 对比卡（左/右））', ''),
      C('color', '主色', NORD.teal),
      R('faceY', '主画面里脸的高度位置（× 框高）', 'transform', 0.2, 0.6, 0.01, 0.38),
      B('subs', '收时间线上的字幕（放在最下面的站牌里）', 'look', true),
      ...Array.from({ length: 6 }, (_, i) => I(i ? `img${i + 1}` : 'img', `素材 ${i + 1}（线路上的一站，按素材起点开过去）`)),
      sec(R('hold', '一张素材 / 一个重点词停多久（之后开回主画面）', 'anim', 0.8, 12, 0.01, 3)),
      sec(R('ride', '列车开一段用时', 'anim', 0.3, 2, 0.01, 0.9)),
      B('pip', '镜头离开主画面时左上角留小窗', 'look', true),
      sec(R('inSec', '开场用时', 'anim', 0.2, 2, 0.01, 0.8))
    ]
  }
]

export const EB3NMETRO_IDS: ReadonlySet<string> = new Set(EB3NMETRO_EFFECT_ASSETS.map((item) => item.id))

type Pt = { x: number; y: number }
type Stop = { kind: 'main' | 'mat' | 'word'; a: number; b: number; pict: Pict | null; text: string; no: number; P: Pt; box: Box; s: number; pi: number }

type Lay = {
  vx: number
  vy: number
  size: Record<Stop['kind'], { w: number; h: number }>
  g: number
  gapX: number
  dy: number
  title: Box
  tinfo: Box
  foot: Box
  board: Box
  info: Box
  pip: Box
  /** 文字区后面垫黑的几条 */
  mats: Box[]
}

function layoutOf(W: number, H: number, land: boolean): Lay {
  const S = Math.min(W, H)
  if (!land) {
    return {
      vx: W * 0.5,
      vy: H * 0.47,
      size: { main: { w: W * 0.72, h: H * 0.46 }, mat: { w: W * 0.72, h: H * 0.38 }, word: { w: W * 0.72, h: H * 0.24 } },
      g: W * 0.05,
      gapX: S * 0.42,
      dy: H * 0.2,
      title: { x: W * 0.04, y: H * 0.035, w: W * 0.92, h: H * 0.068 },
      tinfo: { x: W * 0.04, y: H * 0.108, w: W * 0.92, h: H * 0.016 },
      foot: { x: W * 0.04, y: H * 0.728, w: W * 0.92, h: H * 0.068 },
      board: { x: W * 0.04, y: H * 0.81, w: W * 0.92, h: H * 0.145 },
      info: { x: W * 0.04, y: H * 0.964, w: W * 0.92, h: H * 0.017 },
      pip: { x: W * 0.045, y: H * 0.132, w: W * 0.21, h: W * 0.26 },
      mats: [
        { x: 0, y: 0, w: W, h: H * 0.128 },
        { x: 0, y: H * 0.716, w: W, h: H * 0.284 }
      ]
    }
  }
  return {
    vx: W * 0.55,
    vy: H * 0.47,
    size: { main: { w: W * 0.4, h: H * 0.58 }, mat: { w: W * 0.4, h: H * 0.52 }, word: { w: W * 0.4, h: H * 0.3 } },
    g: W * 0.03,
    gapX: S * 0.5,
    dy: H * 0.22,
    title: { x: W * 0.03, y: H * 0.04, w: W * 0.44, h: H * 0.1 },
    tinfo: { x: W * 0.03, y: H * 0.152, w: W * 0.44, h: H * 0.024 },
    foot: { x: W * 0.62, y: H * 0.04, w: W * 0.35, h: H * 0.1 },
    board: { x: W * 0.2, y: H * 0.82, w: W * 0.6, h: H * 0.14 },
    info: { x: W * 0.83, y: H * 0.85, w: W * 0.14, h: H * 0.06 },
    pip: { x: W * 0.03, y: H * 0.22, w: W * 0.17, h: W * 0.17 * 0.75 },
    mats: [
      { x: 0, y: 0, w: W, h: H * 0.185 },
      { x: 0, y: H * 0.8, w: W, h: H * 0.2 }
    ]
  }
}

/** 线路折线上弧长 s 处的点 */
function pointAt(pts: Pt[], cum: number[], s: number): Pt {
  if (s <= 0) return pts[0]
  for (let i = 1; i < pts.length; i += 1) {
    if (s <= cum[i]) {
      const d = cum[i] - cum[i - 1]
      const f = d > 0 ? (s - cum[i - 1]) / d : 0
      return { x: lerp(pts[i - 1].x, pts[i].x, f), y: lerp(pts[i - 1].y, pts[i].y, f) }
    }
  }
  return pts[pts.length - 1]
}

/** 描线路的一段（弧长 s0 → s1） */
function tracePath(ctx: Ctx, pts: Pt[], cum: number[], s0: number, s1: number): void {
  if (s1 <= s0) return
  ctx.beginPath()
  const p0 = pointAt(pts, cum, s0)
  ctx.moveTo(p0.x, p0.y)
  for (let i = 1; i < pts.length; i += 1) {
    if (cum[i] <= s0) continue
    if (cum[i] >= s1) break
    ctx.lineTo(pts[i].x, pts[i].y)
  }
  const p1 = pointAt(pts, cum, s1)
  ctx.lineTo(p1.x, p1.y)
}

function paintMetro(work: HTMLCanvasElement, ctx: Ctx, box: Box, item: FxItem, v: MotionValues, tools: NordTools): void {
  const { W, H, S, land } = frameOf(work)
  const t = timeOf(item)
  const snap = tools.snapshot('eb3-nord-metro', work)
  if (!snap || typeof document === 'undefined') return
  const col = wstr(v, 'color', NORD.teal) || NORD.teal
  const ink = NORD.black
  const hold = hold3(v)
  const inSec = inSecOf(v)
  const ride = clamp(wnum(v, 'ride', 0.9), 0.2, 4)
  const lineName = wstr(v, 'line', 'LINE 05').trim() || 'LINE 05'
  const L = layoutOf(W, H, land)
  const intro = (d: number, len = inSec): number => outCubic(clamp01((t - d) / len))
  const lw = Math.max(1.5, S * 0.003)

  // ── 站：主画面 + 素材 / 重点词按开始时间排 ──
  const items = [
    ...matSpans(v, tools, hold).map((m) => ({ kind: 'mat' as const, a: m.a, b: m.b, pict: m.pict, text: '' })),
    ...wordSpans(v, hold).map((w) => ({ kind: 'word' as const, a: w.a, b: w.b, pict: null, text: w.text }))
  ].sort((x, y) => x.a - y.a)
  items.forEach((c, i) => {
    const nx = items[i + 1]
    if (nx && nx.a < c.b) c.b = nx.a
  })
  const stops: Stop[] = []
  const pts: Pt[] = []
  const m = S * 0.07 // 线路离框的距离
  const ch = S * 0.05 // 45° 切角
    ;[{ kind: 'main' as const, a: -Infinity, b: -Infinity, pict: null, text: '' }, ...items].forEach((c, i) => {
      const sz = L.size[c.kind]
      let P: Pt = { x: 0, y: 0 }
      if (i === 0) {
        pts.push({ x: -L.gapX * 0.9, y: 0 })
      } else {
        const A = stops[i - 1]
        P = { x: A.box.x + A.box.w + L.gapX, y: A.P.y + (i % 2 ? 1 : -0.7) * L.dy }
        // 从上一站竖着下（或上）到框外的一条横道，横着走到下一站正下（上）方，再竖着接进站，拐角都切 45°
        const dir = P.y >= A.P.y ? 1 : -1
        const lane = A.P.y + dir * (A.box.h / 2 + m)
        const c1 = Math.min(ch, Math.abs(lane - A.P.y) / 2)
        const s2 = Math.sign(P.y - lane)
        const c2 = Math.min(ch, Math.abs(P.y - lane) / 2)
        pts.push({ x: A.P.x, y: lane - dir * c1 }, { x: A.P.x + c1, y: lane }, { x: P.x - c2, y: lane }, { x: P.x, y: lane + s2 * c2 })
      }
      pts.push(P)
      stops.push({ ...c, no: i, P, box: { x: P.x + L.g, y: P.y - sz.h / 2, w: sz.w, h: sz.h }, s: 0, pi: pts.length - 1 })
    })
  // 终点后面再伸出去一截
  {
    const Z = stops[stops.length - 1]
    const lane = Z.P.y + Z.box.h / 2 + m
    pts.push({ x: Z.P.x, y: lane - ch }, { x: Z.P.x + ch, y: lane }, { x: Z.box.x + Z.box.w + L.gapX * 0.8, y: lane })
  }
  const cum: number[] = [0]
  for (let i = 1; i < pts.length; i += 1) cum.push(cum[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y))
  stops.forEach((st) => (st.s = cum[st.pi]))
  const centerOf = (st: Stop): Pt => ({ x: st.box.x + st.box.w / 2, y: st.P.y })

  // ── 列车：每段从上一停的位置（没停稳就从当时位置）缓动开到新站 ──
  const evs: Array<{ t: number; i: number }> = []
  items.forEach((c, i) => {
    evs.push({ t: c.a, i: i + 1 })
    const nx = items[i + 1]
    if (!nx || nx.a > c.b + 0.05) evs.push({ t: c.b, i: 0 })
  })
  let from = stops[0].s
  let to = from
  let at0 = -1e9
  let target = 0
  for (const e of evs) {
    if (e.t > t) break
    from = lerp(from, to, smooth((e.t - at0) / ride))
    at0 = e.t
    to = stops[e.i].s
    target = e.i
  }
  const ru = clamp01((t - at0) / ride)
  const s = lerp(from, to, smooth(ru))
  const moving = ru < 1 && Math.abs(to - from) > 1
  const arrived = !moving
  // 镜头：跟着列车在相邻两站的框中心之间插值
  let cam = centerOf(stops[0])
  for (let j = 0; j < stops.length - 1; j += 1) {
    if (s >= stops[j].s && s <= stops[j + 1].s) {
      const f = (s - stops[j].s) / Math.max(1, stops[j + 1].s - stops[j].s)
      const c0 = centerOf(stops[j])
      const c1 = centerOf(stops[j + 1])
      cam = { x: lerp(c0.x, c1.x, f), y: lerp(c0.y, c1.y, f) }
      break
    }
  }
  if (stops.length > 1 && s > stops[stops.length - 1].s) cam = centerOf(stops[stops.length - 1])
  // 弹信息卡时给它让位：整张线路图像镜头拉远一样缩小（×0.55 / 横屏 ×0.6），
  // 竖屏把当前站推到上面（框顶贴着标题下面），卡片放在下面、底部大字上面；横屏把当前站推到左边，卡片放右边
  const SK = land ? 0.6 : 0.55
  const ck = smooth(clamp01(wnum(v, '__cardK', 0)))
  const topY = L.mats[0].y + L.mats[0].h + S * 0.035
  let vx = L.vx
  let vy = L.vy
  if (land) v.__cardSlot = `${W * 0.47},${topY},${W * 0.5},${Math.max(10, L.mats[1].y - S * 0.02 - topY)}`
  else {
    const y0 = topY + L.size.main.h * SK + S * 0.02
    v.__cardSlot = `${W * 0.04},${y0},${W * 0.92},${Math.max(10, L.mats[1].y - S * 0.01 - y0)}`
  }
  if (ck > 0) {
    if (land) vx = lerp(L.vx, W * 0.27, ck)
    else vy = lerp(L.vy, topY + (L.size.main.h * SK) / 2, ck)
  }
  const z = (moving ? 1 - 0.16 * Math.sin(Math.PI * ru) : 1) * lerp(0.82, 1, intro(0, inSec * 1.1)) * lerp(1, SK, ck)

  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalAlpha = 1
  ctx.globalCompositeOperation = 'source-over'
  ctx.fillStyle = ink
  ctx.fillRect(0, 0, W, H)

  // ── 世界：网格 + 线路 + 站 + 框 ──
  ctx.save()
  ctx.translate(vx, vy)
  ctx.scale(z, z)
  ctx.translate(-cam.x, -cam.y)
  {
    // 网格：只画看得见的那些
    const gs = S * 0.055
    const x0 = cam.x - vx / z
    const x1 = cam.x + (W - vx) / z
    const y0 = cam.y - vy / z
    const y1 = cam.y + (H - vy) / z
    ctx.strokeStyle = col
    ctx.lineWidth = lw * 0.5
    for (let gx = Math.floor(x0 / gs); gx * gs <= x1; gx += 1) {
      ctx.globalAlpha = gx % 5 === 0 ? 0.2 : 0.09
      ctx.beginPath()
      ctx.moveTo(gx * gs, y0)
      ctx.lineTo(gx * gs, y1)
      ctx.stroke()
    }
    for (let gy = Math.floor(y0 / gs); gy * gs <= y1; gy += 1) {
      ctx.globalAlpha = gy % 5 === 0 ? 0.2 : 0.09
      ctx.beginPath()
      ctx.moveTo(x0, gy * gs)
      ctx.lineTo(x1, gy * gs)
      ctx.stroke()
    }
    ctx.globalAlpha = 1
  }
  // 线路：整条暗线，开场从起点画出来；列车走过的那段亮
  const draw = cum[cum.length - 1] * intro(0, inSec * 1.2)
  const thick = S * 0.018
  ctx.lineJoin = 'miter'
  ctx.lineCap = 'butt'
  ctx.strokeStyle = col
  ctx.lineWidth = thick
  ctx.globalAlpha = 0.35
  tracePath(ctx, pts, cum, 0, draw)
  ctx.stroke()
  ctx.globalAlpha = 1
  tracePath(ctx, pts, cum, 0, Math.min(draw, s))
  ctx.stroke()
  // 横道上的时刻表小字
  stops.forEach((st, i) => {
    const nx = stops[i + 1]
    if (!nx) return
    const lanePt = pts[nx.pi - 3]
    const ly = lanePt.y + (lanePt.y > st.P.y ? thick * 0.9 : -thick * 0.9 - S * 0.03)
    infoText(ctx, { x: lanePt.x + S * 0.02, y: ly, w: Math.max(10, nx.P.x - lanePt.x - S * 0.1), h: S * 0.03 }, col, 91 + i * 7, 2, `${lineName} · ${String(i).padStart(2, '0')} → ${String(i + 1).padStart(2, '0')} · ${nx.a.toFixed(1)}S`)
  })
  // 框
  stops.forEach((st) => {
    const b = st.box
    // 只画看得见的
    const sx0 = vx + (b.x - cam.x) * z
    const sx1 = vx + (b.x + b.w - cam.x) * z
    if (sx1 < -10 || sx0 > W + 10) return
    const on = st.no === target && arrived
    ctx.save()
    ctx.beginPath()
    ctx.rect(b.x, b.y, b.w, b.h)
    ctx.clip()
    ctx.fillStyle = ink
    ctx.fillRect(b.x, b.y, b.w, b.h)
    if (st.kind === 'main') drawFace(ctx, snap, item, box, b, faceYOf(v))
    else if (st.kind === 'mat' && st.pict) drawCover(ctx, st.pict, b)
    else if (st.kind === 'mat') {
      ctx.globalAlpha = 0.22
      ctx.fillStyle = col
      ctx.fillRect(b.x, b.y, b.w, b.h)
      ctx.globalAlpha = 1
      fillText(ctx, `CLIP ${String(st.no).padStart(2, '0')}`, { x: b.x + b.w * 0.15, y: b.y + b.h * 0.4, w: b.w * 0.7, h: b.h * 0.2 }, col)
    } else {
      // 词框：青绿底黑字撑满
      ctx.fillStyle = col
      ctx.fillRect(b.x, b.y, b.w, b.h)
      const lines = autoLines(st.text, 4, 3)
      const pad = b.w * 0.06
      const top = b.y + b.h * 0.12
      const ah = b.h * 0.7
      const lh = ah / lines.length
      lines.forEach((ln, i) => fillText(ctx, ln, { x: b.x + pad, y: top + i * lh + lh * 0.05, w: b.w - pad * 2, h: lh * 0.9 }, ink, { maxStretch: 1.3, minSqueeze: 0.5 }))
      infoText(ctx, { x: b.x + pad, y: b.y + b.h * 0.86, w: b.w - pad * 2, h: b.h * 0.07 }, ink, st.no * 17 + 5, 1)
    }
    if (!on) {
      ctx.fillStyle = 'rgba(11,11,12,0.45)'
      ctx.fillRect(b.x, b.y, b.w, b.h)
    }
    ctx.restore()
    ctx.strokeStyle = col
    ctx.lineWidth = on ? lw * 2 : lw
    ctx.strokeRect(b.x, b.y, b.w, b.h)
    // 站点到框的一小截连接线
    ctx.fillStyle = col
    ctx.fillRect(st.P.x, st.P.y - lw, L.g, lw * 2)
    // 站名标签
    const kindName = st.kind === 'main' ? 'MAIN · LIVE' : st.kind === 'mat' ? 'CLIP' : 'WORD'
    tag(ctx, b.x, b.y - S * 0.032, S * 0.026, `${String(st.no + 1).padStart(2, '0')} · ${kindName}`, on ? col : ink, on ? ink : col)
  })
  // 站点圆
  stops.forEach((st) => {
    const on = st.no === target && arrived
    const rr = S * (on ? 0.026 : 0.02)
    ctx.fillStyle = on ? col : ink
    ctx.strokeStyle = col
    ctx.lineWidth = S * 0.008
    ctx.beginPath()
    ctx.arc(st.P.x, st.P.y, rr, 0, Math.PI * 2)
    ctx.fill()
    ctx.stroke()
    if (on) {
      ctx.fillStyle = ink
      ctx.beginPath()
      ctx.arc(st.P.x, st.P.y, rr * 0.38, 0, Math.PI * 2)
      ctx.fill()
    }
  })
  // 列车：白亮点 + 青绿光晕 + 拖尾
  {
    const k = intro(0.2, 0.3)
    const dir = to >= from ? 1 : -1
    ctx.save()
    ctx.globalAlpha = k
    for (let i = 5; i >= 1; i -= 1) {
      const p = pointAt(pts, cum, s - dir * i * S * 0.022 * (moving ? 1 : 0.15))
      ctx.globalAlpha = k * (0.5 - i * 0.08)
      ctx.fillStyle = col
      ctx.beginPath()
      ctx.arc(p.x, p.y, S * (0.016 - i * 0.0018), 0, Math.PI * 2)
      ctx.fill()
    }
    const p = pointAt(pts, cum, s)
    ctx.globalAlpha = k * 0.35
    ctx.fillStyle = col
    ctx.beginPath()
    ctx.arc(p.x, p.y, S * 0.036, 0, Math.PI * 2)
    ctx.fill()
    ctx.globalAlpha = k
    ctx.fillStyle = '#ffffff'
    ctx.beginPath()
    ctx.arc(p.x, p.y, S * 0.013, 0, Math.PI * 2)
    ctx.fill()
    ctx.restore()
  }
  ctx.restore()

  // ── 文字区垫黑 ──
  ctx.fillStyle = ink
  for (const r of L.mats) ctx.fillRect(r.x, r.y, r.w, r.h)
  ctx.fillStyle = col
  for (const r of L.mats) ctx.fillRect(r.x, r.y === 0 ? r.y + r.h - lw : r.y, r.w, lw)

  // ── 左上角小主画面窗 ──
  if (boolParam(v, 'pip', true)) {
    const c0 = centerOf(stops[0])
    const away = smooth(Math.hypot(cam.x - c0.x, cam.y - c0.y) / (W * 0.35))
    if (away > 0.01) {
      const P = L.pip
      const r: Box = { x: P.x - (1 - away) * (P.w + P.x + S * 0.02), y: P.y, w: P.w, h: P.h }
      ctx.save()
      ctx.fillStyle = ink
      ctx.fillRect(r.x - lw * 2, r.y - lw * 2, r.w + lw * 4, r.h + lw * 4)
      ctx.beginPath()
      ctx.rect(r.x, r.y, r.w, r.h)
      ctx.clip()
      drawFace(ctx, snap, item, box, r, faceYOf(v))
      ctx.restore()
      ctx.strokeStyle = col
      ctx.lineWidth = lw * 1.4
      ctx.strokeRect(r.x, r.y, r.w, r.h)
      tag(ctx, r.x, r.y + r.h + lw * 2, S * 0.022, '01 · LIVE', col, ink)
    }
  }

  // ── 站牌字幕：从下往上翻 ──
  {
    const sub = subOf(v, item, t)
    const U = L.board
    const k = intro(0.3, 0.4)
    if (k > 0.01) {
      ctx.save()
      ctx.globalAlpha = k
      ctx.fillStyle = ink
      ctx.fillRect(U.x, U.y, U.w, U.h)
      ctx.strokeStyle = col
      ctx.lineWidth = lw
      ctx.strokeRect(U.x, U.y, U.w, U.h)
      // 选了字幕动画：照它画在站牌里（让开左上角 NOW），原来的翻牌字幕不画
      const fxDone = trySubFx(ctx, v, { x: U.x + U.h * 0.12, y: U.y + U.h * 0.2, w: U.w - U.h * 0.24, h: U.h * 0.74 }, { fg: ink, hl: '#ffffff', pill: col, family: isCjk(sub.plain) ? 'heavy' : 'anton', size: U.h * 0.24 })
      if (!fxDone && sub.plain) {
        const f = outCubic(clamp01(sub.at / 0.32))
        ctx.save()
        ctx.beginPath()
        ctx.rect(U.x, U.y, U.w, U.h)
        ctx.clip()
        // 以底边为轴往上翻：高度从 0 长到满
        ctx.translate(0, U.y + U.h)
        ctx.scale(1, Math.max(0.001, f))
        ctx.translate(0, -(U.y + U.h))
        ctx.fillStyle = col
        ctx.fillRect(U.x, U.y, U.w, U.h)
        const lines = autoLines(sub.plain, land ? 10 : 8, 2)
        const padX = U.h * 0.12
        const top = U.y + U.h * 0.24
        const ah = U.h * 0.66
        const lh = ah / Math.max(lines.length, 1)
        lines.forEach((ln, i) => fillText(ctx, ln, { x: U.x + padX, y: top + i * lh + lh * 0.04, w: U.w - padX * 2, h: lh * 0.9 }, ink, { maxStretch: 1.3, minSqueeze: 0.45 }))
        ctx.restore()
        // 翻页那条暗边
        if (f < 1) {
          ctx.fillStyle = 'rgba(11,11,12,0.6)'
          ctx.fillRect(U.x, U.y + U.h * (1 - f) - lw, U.w, lw * 3)
        }
      }
      // 左上角 NOW，右上角第几站
      tag(ctx, U.x + lw * 2, U.y + lw * 2, U.h * 0.16, 'NOW', ink, col)
      ctx.restore()
      const stopNo = `${lineName} · STOP ${String(target + 1).padStart(2, '0')}/${String(stops.length).padStart(2, '0')}`
      infoText(ctx, { x: U.x + U.w * 0.55, y: U.y - S * 0.026, w: U.w * 0.45, h: S * 0.02 }, col, 3, 1, stopNo)
    }
  }

  // ── 顶上标题色块 + 底部大字 + 信息字 ──
  {
    const k = intro(0.05, inSec * 0.6)
    const Tt = L.title
    ctx.fillStyle = col
    ctx.fillRect(Tt.x, Tt.y, Tt.w * k, Tt.h)
    if (k > 0.5) {
      ctx.save()
      ctx.beginPath()
      ctx.rect(Tt.x, Tt.y, Tt.w * k, Tt.h)
      ctx.clip()
      fillText(ctx, wstr(v, 'title', '五月线路图').trim(), { x: Tt.x + S * 0.025, y: Tt.y + Tt.h * 0.12, w: Tt.w - S * 0.05, h: Tt.h * 0.76 }, ink, { maxStretch: 1.4 })
      ctx.restore()
      infoText(ctx, L.tinfo, col, 51, 1, `NORD SERIES · 05 · ${lineName} · ${String(stops.length).padStart(2, '0')} STOPS · TIMETABLE`)
    }
    const f = intro(0.25, inSec * 0.6)
    if (f > 0.01) {
      ctx.save()
      ctx.globalAlpha = f
      fillText(ctx, wstr(v, 'foot', 'MAI').trim(), L.foot, col, { maxStretch: 1.8 })
      infoText(ctx, L.info, col, 57, land ? 2 : 1)
      ctx.restore()
    }
  }
  ctx.restore()
}

export const EB3NMETRO_PAINTERS: Record<string, Eb3Painter> = {
  'fx-eb3-nord-metro': withCards(paintMetro, { paper: '#ffffff', edge: '#00a39a', fg: '#0b3b38', accent: '#00a39a' }, 'words')
}

/** 效果面板缩略图：黑底淡网格 + 青绿线路折线 + 站点 + 主框 + 底下站牌 */
export function paintEb3NordMetroThumb(ctx: Ctx, id: string, width: number, height: number): boolean {
  if (!EB3NMETRO_IDS.has(id)) return false
  const W = width
  const H = height
  const S = Math.min(W, H)
  ctx.save()
  ctx.fillStyle = NORD.black
  ctx.fillRect(0, 0, W, H)
  ctx.strokeStyle = NORD.teal
  ctx.globalAlpha = 0.2
  ctx.lineWidth = 1
  for (let x = 0; x <= W; x += S * 0.1) {
    ctx.beginPath()
    ctx.moveTo(x, 0)
    ctx.lineTo(x, H)
    ctx.stroke()
  }
  for (let y = 0; y <= H; y += S * 0.1) {
    ctx.beginPath()
    ctx.moveTo(0, y)
    ctx.lineTo(W, y)
    ctx.stroke()
  }
  ctx.globalAlpha = 1
  ctx.lineWidth = Math.max(2, S * 0.04)
  ctx.beginPath()
  ctx.moveTo(W * 0.12, H * 0.2)
  ctx.lineTo(W * 0.12, H * 0.58)
  ctx.lineTo(W * 0.2, H * 0.66)
  ctx.lineTo(W * 0.78, H * 0.66)
  ctx.lineTo(W * 0.86, H * 0.58)
  ctx.lineTo(W * 0.86, H * 0.4)
  ctx.stroke()
  ctx.lineWidth = Math.max(1, S * 0.02)
  ctx.strokeRect(W * 0.2, H * 0.18, W * 0.5, H * 0.4)
  ctx.fillStyle = NORD.black
  for (const [x, y] of [
    [0.12, 0.38],
    [0.86, 0.4]
  ]) {
    ctx.beginPath()
    ctx.arc(W * x, H * y, S * 0.05, 0, Math.PI * 2)
    ctx.fill()
    ctx.stroke()
  }
  ctx.fillStyle = NORD.teal
  ctx.fillRect(W * 0.08, H * 0.76, W * 0.84, H * 0.15)
  ctx.restore()
  return true
}
