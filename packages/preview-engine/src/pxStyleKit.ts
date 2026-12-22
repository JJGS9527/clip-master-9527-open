/**
 * 像素风格12–15 共用的「怎么换段」机制（画法各风格自己写）：
 * 每一段按这一段有哪几块（presentOf）求出各块位置；两段都有的块平滑挪位，新块按这一段的入场动画出来，没了的块按上一段的出场动画走。
 * 风格只交出：版式（geo）、背景（bg）、每一块怎么画（role）、字幕（caption）、动画表（anims，每种有入场和出场）。
 * 这里还管：素材块按素材比例调大小（不让素材被裁成一条）、每块的轻微摇晃、遮罩类动画的底层画法。
 */
import { drawHostCrop } from './hostFraming'
import { clamp01, ditherClip, easeInOut, easeOut, hash, lerpBox, prog, snap, stepped, type Box, type Ctx } from './pixelKit'
import { presentOf, type PxFrameIn, type PxScene } from './pixelScene'
import type { PxRole } from './pixelThemes'
import { PX_DEMO_SAMPLES, type PxDemoData } from './pixelDemos'
import { solveTree } from './pixelLayouts'
import { hostCrop } from './fxEb7TfLayout'

export type StyleGeo = { boxes: Partial<Record<PxRole, Box>> }
export type RoleDraw = (g: Ctx, r: PxRole, s: PxScene, b: Box, ts: number, f: PxFrameIn) => void
export type EnterDraw = (g: Ctx, r: PxRole, b: Box, k: number, draw: () => void, f: PxFrameIn) => void
/** 一种动画：入场（k 0→1）和出场（k 0→1 走完） */
export type StyleAnim = { id: string; name: string; sec: number; enter: EnterDraw; exit: EnterDraw }
export type StyleSpec = {
  geo: (s: PxScene, i: number, f: PxFrameIn) => StyleGeo
  bg: (g: Ctx, f: PxFrameIn) => void
  role: RoleDraw
  anims: StyleAnim[]
  /** 没写 anim 时按段号轮换的几种 */
  rotate: string[]
  caption: (g: Ctx, f: PxFrameIn) => void
  overlay?: (g: Ctx, f: PxFrameIn, cur: { s: PxScene; ts: number; geo: StyleGeo }) => void
  /** 整体偏移（屏幕震动） */
  shake?: (f: PxFrameIn, s: PxScene, ts: number) => [number, number]
  order?: PxRole[]
}
const ORDER: PxRole[] = ['G', 'P', 'L', 'E', 'K', 'N', 'H']
export function keyOf(s: PxScene, r: PxRole): string {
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
      return 'N'
    default:
      return 'H'
  }
}
export { presentOf }

/** 这一段用哪种动画：写了用写的，没写按段号轮换 */
export function animOf(sp: StyleSpec, s: PxScene | undefined, i: number): StyleAnim {
  const byId = s?.anim ? sp.anims.find((a) => a.id === s.anim) : undefined
  if (byId) return byId
  const id = sp.rotate[((i % sp.rotate.length) + sp.rotate.length) % sp.rotate.length]
  return sp.anims.find((a) => a.id === id) ?? sp.anims[0]!
}
/** 每块一直带的轻微摇晃（格数 idleAmp，周期 idlePeriod，每块相位不同；0 = 不晃） */
export function swayOf(f: PxFrameIn, ri: number): [number, number] {
  const amp = f.look.idleAmp
  if (!amp) return [0, 0]
  const p = f.look.p
  const w = (Math.PI * 2) / Math.max(0.2, f.look.idlePeriod)
  const ph = ri * 1.7 + hash(ri * 13) * 3
  return [snap(Math.cos(f.t * w * 0.7 + ph) * amp * p * 0.5, p), snap(Math.sin(f.t * w + ph) * amp * p, p)]
}

export function composeFrame(g: Ctx, f: PxFrameIn, sp: StyleSpec): void {
  const t = f.t
  const scenes = f.scenes.length ? f.scenes : [{ t: 0 } as PxScene]
  let ci = 0
  scenes.forEach((s, i) => {
    if (s.t <= t + 1e-6) ci = i
  })
  const cur = scenes[ci]!
  const prev = ci > 0 ? scenes[ci - 1] : undefined
  const ts = Math.max(0, t - cur.t)
  const cg = sp.geo(cur, ci, f)
  const pg = prev ? sp.geo(prev, ci - 1, f) : null
  const mk = pg ? easeInOut(prog(ts, 0, f.look.morph)) : 1
  const an = animOf(sp, cur, ci)
  const pan = prev ? animOf(sp, prev, ci - 1) : an
  // 纯配音：没有真人时，主画面位画这一段写的演示（alt）
  const roleOf = (g2: Ctx, r: PxRole, s: PxScene, b: Box, tt: number, ff: PxFrameIn): void =>
    r === 'H' && !ff.host?.content && s.alt ? sp.role(g2, 'G', { ...s, demo: s.alt, data: s.altData ?? {} }, b, tt, ff) : sp.role(g2, r, s, b, tt, ff)
  const first = (r: PxRole): PxScene => {
    let i = ci
    while (i > 0 && keyOf(scenes[i - 1]!, r) === keyOf(cur, r)) i -= 1
    return scenes[i]!
  }
  g.save()
  g.imageSmoothingEnabled = false
  sp.bg(g, f)
  const [sx, sy] = sp.shake ? sp.shake(f, cur, ts) : [0, 0]
  g.translate(sx, sy)
  const order = sp.order ?? ORDER
  const exitSec = Math.max(0.2, pan.sec * 0.75)
  if (pg && prev && ts < exitSec + 0.05)
    order.forEach((r, ri) => {
      const pb = pg.boxes[r]
      if (!pb || cg.boxes[r]) return
      const [ox, oy] = swayOf(f, ri)
      const bb = { ...pb, x: pb.x + ox, y: pb.y + oy }
      pan.exit(g, r, bb, clamp01(ts / exitSec), () => roleOf(g, r, prev, bb, Math.max(3, t - prev.t), f), f)
    })
  order.forEach((r, ri) => {
    const b0 = cg.boxes[r]
    if (!b0) return
    const pb = pg?.boxes[r]
    const changed = !prev || keyOf(prev, r) !== keyOf(cur, r)
    const delay = (prev ? 0.08 : 0.12) + ri * f.look.stagger
    const p = f.look.p
    const [ox, oy] = swayOf(f, ri)
    if (pb) {
      const b = lerpBox(pb, b0, mk)
      const bb = { x: snap(b.x, p) + ox, y: snap(b.y, p) + oy, w: snap(b.w, p), h: snap(b.h, p) }
      if (!changed || r === 'H') return roleOf(g, r, cur, bb, t - first(r).t, f)
      an.enter(g, r, bb, prog(ts, delay, an.sec), () => roleOf(g, r, cur, bb, ts - delay, f), f)
    } else {
      const bb = { ...b0, x: b0.x + ox, y: b0.y + oy }
      an.enter(g, r, bb, prog(ts, delay, r === 'H' && !prev ? f.look.morph : an.sec), () => roleOf(g, r, cur, bb, ts - delay - 0.1, f), f)
    }
  })
  if (sp.overlay) sp.overlay(g, f, { s: cur, ts, geo: cg })
  g.translate(-sx, -sy)
  if (f.look.sub) sp.caption(g, f)
  g.restore()
}

// ───────── 遮罩类动画的底层画法（各风格拿去配自己的样子）─────────
export type MaskKind = 'wipeL' | 'wipeR' | 'wipeU' | 'wipeD' | 'blindsH' | 'blindsV' | 'dissolve' | 'scan' | 'iris' | 'splitH' | 'splitV' | 'checker' | 'stair' | 'cross'
/** 只露出 b 里按 k 已经「揭开」的部分，再调 draw */
export function masked(g: Ctx, kind: MaskKind, b: Box, k: number, p: number, draw: () => void, steps = 8): void {
  if (k <= 0) return
  if (k >= 1) return draw()
  const e = stepped(k, steps)
  const m = p * 6
  const B = { x: b.x - m, y: b.y - m, w: b.w + m * 2, h: b.h + m * 2 }
  g.save()
  g.beginPath()
  switch (kind) {
    case 'wipeL':
      g.rect(B.x, B.y, B.w * e, B.h)
      break
    case 'wipeR':
      g.rect(B.x + B.w * (1 - e), B.y, B.w * e, B.h)
      break
    case 'wipeD':
      g.rect(B.x, B.y, B.w, B.h * e)
      break
    case 'wipeU':
      g.rect(B.x, B.y + B.h * (1 - e), B.w, B.h * e)
      break
    case 'blindsH': {
      const n = Math.max(3, Math.round(B.h / (p * 8)))
      const bh = B.h / n
      for (let i = 0; i < n; i += 1) g.rect(B.x, B.y + i * bh, B.w, Math.max(0.5, bh * e + 0.5))
      break
    }
    case 'blindsV': {
      const n = Math.max(3, Math.round(B.w / (p * 8)))
      const bw = B.w / n
      for (let i = 0; i < n; i += 1) g.rect(B.x + i * bw, B.y, Math.max(0.5, bw * e + 0.5), B.h)
      break
    }
    case 'scan': {
      const rows = Math.max(1, Math.ceil(B.h / (p * 2)))
      const n = Math.ceil(rows * e)
      for (let i = 0; i < n; i += 1) g.rect(B.x, B.y + i * p * 2, B.w, p * 2 + 0.5)
      break
    }
    case 'iris':
      g.rect(B.x + (B.w * (1 - e)) / 2, B.y + (B.h * (1 - e)) / 2, B.w * e, B.h * e)
      break
    case 'splitH':
      g.rect(B.x + (B.w * (1 - e)) / 2, B.y, B.w * e, B.h)
      break
    case 'splitV':
      g.rect(B.x, B.y + (B.h * (1 - e)) / 2, B.w, B.h * e)
      break
    case 'cross':
      g.rect(B.x + (B.w * (1 - e)) / 2, B.y, B.w * e, B.h)
      g.rect(B.x, B.y + (B.h * (1 - e)) / 2, B.w, B.h * e)
      break
    case 'checker': {
      const cell = Math.max(p * 4, Math.round(Math.min(B.w, B.h) / 6))
      const cols = Math.ceil(B.w / cell),
        rows = Math.ceil(B.h / cell)
      for (let j = 0; j < rows; j += 1)
        for (let i = 0; i < cols; i += 1) {
          const ord = ((i + j) % 2) * 0.5 + hash(i * 7 + j * 3) * 0.5
          if (ord < k) g.rect(B.x + i * cell, B.y + j * cell, cell + 0.5, cell + 0.5)
        }
      break
    }
    case 'stair': {
      const cell = Math.max(p * 4, Math.round(Math.min(B.w, B.h) / 6))
      const cols = Math.ceil(B.w / cell),
        rows = Math.ceil(B.h / cell)
      for (let j = 0; j < rows; j += 1)
        for (let i = 0; i < cols; i += 1) if ((i + j) / (cols + rows - 2 || 1) <= k * 1.05) g.rect(B.x + i * cell, B.y + j * cell, cell + 0.5, cell + 0.5)
      break
    }
    case 'dissolve':
      g.restore()
      g.save()
      ditherClip(g, B, p * 2, k)
      break
  }
  if (kind !== 'dissolve') g.clip()
  draw()
  g.restore()
}
/** 位移入场：从 (dx, dy) 一格格走回原位（阶梯式），可带回弹 */
export function slid(g: Ctx, k: number, dx: number, dy: number, p: number, draw: () => void, back = false, steps = 6): void {
  if (k <= 0) return
  if (k >= 1) return draw()
  let e = stepped(easeOut(k), steps)
  if (back && k > 0.7) e = 1 + Math.sin(((k - 0.7) / 0.3) * Math.PI) * 0.06
  g.save()
  g.translate(snap(dx * (1 - e), p), snap(dy * (1 - e), p))
  draw()
  g.restore()
}
/** 闪烁出现：前半段隔帧闪 */
export function blinked(g: Ctx, k: number, draw: () => void): void {
  if (k <= 0) return
  if (k >= 1) return draw()
  g.save()
  g.globalAlpha *= k > 0.6 ? 1 : Math.floor(k * 10) % 2 ? 0.15 : 1
  draw()
  g.restore()
}
/** 分档淡入 */
export function faded(g: Ctx, k: number, draw: () => void, steps = 5): void {
  if (k <= 0) return
  if (k >= 1) return draw()
  g.save()
  g.globalAlpha *= stepped(k, steps)
  draw()
  g.restore()
}
/** 入场遮罩倒过来当出场：k 0→1 时揭开的部分从 1 收到 0 */
export const outOf = (enter: (k: number) => void, k: number): void => {
  if (k >= 1) return
  enter(1 - k)
}

/** 打字机：前 k（0–1）的字 */
export const typed = (s: string, k: number): string => [...s].slice(0, Math.ceil([...s].length * clamp01(k))).join('')

/** 演示编号 → 演示类别。g01–g37 各是一类，每个风格按自己的样子画这 37 类 */
export const DEMO_KINDS = [
  'steps', 'bars', 'growth', 'segbar', 'check', 'ring', 'time', 'versus', 'funnel', 'calendar', 'clock', 'counter', 'podium', 'search', 'chat', 'video', 'slider', 'tree', 'route', 'gauge', 'cycle', 'rate', 'battery', 'files', 'player',
  // g26–g37：按 TED-Ed《好的引言的力量》字幕稿另做的专属零件（写作 / 文学分析类口播都能用）
  'hook', 'books', 'venn', 'outline', 'reorder', 'foundation', 'questions', 'pattern', 'symbol', 'revise', 'dodont', 'hand'
] as const
/** g26 以后的专属零件 */
export const EXTRA_KINDS = new Set<string>(['hook', 'books', 'venn', 'outline', 'reorder', 'foundation', 'questions', 'pattern', 'symbol', 'revise', 'dodont', 'hand'])
/** 「名字：内容」拆成两半（没有冒号时第二半为空） */
export function pairOf(s: string): [string, string] {
  const m = /^(.*?)[:：=](.*)$/.exec(s)
  return m ? [m[1]!.trim(), m[2]!.trim()] : [s, '']
}
/** 新顺序：value 写「2,3,4,1」= 新的第 1 位放原来第 2 条……；没写就把第一条挪到最后 */
export function orderOf(v: string | undefined, n: number): number[] {
  const ids = String(v ?? '').split(/[,，\s]+/).map((x) => Number(x) - 1).filter((x) => Number.isInteger(x) && x >= 0 && x < n)
  if (ids.length === n && new Set(ids).size === n) return ids
  return [...Array.from({ length: n - 1 }, (_, i) => i + 1), 0]
}
/** 「避免 / 可以」两栏：value 写前几条是「避免」，没写就对半分 */
export const splitAt = (v: string | undefined, n: number): number => Math.max(1, Math.min(n - 1, Math.round(numOf(v, Math.ceil(n / 2)))))
/** 一只手的 27 块骨头（8 块腕骨、5 块掌骨、14 块指骨）在 b 里的位置，顺序从手腕往指尖 */
export function handBones(b: Box): Box[] {
  const s = Math.min(b.h, b.w / 0.72)
  const ox = b.x + (b.w - 0.62 * s) / 2 - 0.12 * s,
    oy = b.y + (b.h - s) / 2
  const u = (x: number, y: number, w: number, h: number): Box => ({ x: ox + x * s, y: oy + y * s, w: w * s, h: h * s })
  const out: Box[] = []
  for (let r = 0; r < 2; r += 1) for (let i = 0; i < 4; i += 1) out.push(u(0.33 + i * 0.075, 0.84 + r * 0.07, 0.065, 0.055))
  const fx = [0.36, 0.46, 0.56, 0.655]
  out.push(u(0.22, 0.66, 0.06, 0.14))
  fx.forEach((x) => out.push(u(x - 0.03, 0.62, 0.06, 0.19)))
  out.push(u(0.15, 0.53, 0.055, 0.11), u(0.11, 0.43, 0.05, 0.09))
  const lift = [0.02, 0.06, 0.03, -0.05]
  fx.forEach((x, k) => {
    const d = lift[k]!
    out.push(u(x - 0.027, 0.45 - d, 0.054, 0.15), u(x - 0.025, 0.32 - d, 0.05, 0.11), u(x - 0.023, 0.22 - d, 0.046, 0.08))
  })
  return out
}
/** 三圆交集：三个圆心和半径 */
export function vennOf(b: Box): { r: number; c: Array<{ x: number; y: number }> } {
  const r = Math.min(b.w * 0.24, b.h * 0.3)
  const cx = b.x + b.w / 2,
    cy = b.y + b.h / 2 + r * 0.12
  return { r, c: [{ x: cx - r * 0.62, y: cy - r * 0.38 }, { x: cx + r * 0.62, y: cy - r * 0.38 }, { x: cx, y: cy + r * 0.62 }] }
}
export type DemoKind = (typeof DEMO_KINDS)[number]
export function demoKind(id: string | undefined): DemoKind {
  const n = Number(String(id ?? '').replace(/\D/g, ''))
  return DEMO_KINDS[n >= 1 && n <= DEMO_KINDS.length ? n - 1 : 0]!
}
export const DEMO_IDS = DEMO_KINDS.map((_, i) => 'g' + String(i + 1).padStart(2, '0'))
/** 演示条目里的「名称=数值」 */
export function kvOf(s: string): [string, number] {
  const m = /^(.*?)[=＝:：]\s*(-?[\d.]+)/.exec(s)
  return m ? [m[1]!.trim(), Number(m[2])] : [s, NaN]
}
/** 这一段演示的数据：编排写的优先，没写的用示例 */
export function demoData(s: PxScene): PxDemoData & { items: string[] } {
  const sample = PX_DEMO_SAMPLES[s.demo ?? ''] ?? {}
  const d = s.data ?? {}
  const items = d.items?.length ? d.items : sample.items?.length ? sample.items : ['提出思路', '展示过程', '得出结论']
  return { ...sample, ...d, items }
}
/** 主画面（真人）铺进 b；没有真人时画一个占位 */
export function drawHost(g: Ctx, f: PxFrameIn, b: Box, empty: () => void): void {
  if (!f.host?.content) return empty()
  const cr = hostCrop(f.host.content, b, f.host.focus, 1, f.look.faceFrac)
  g.save()
  g.imageSmoothingEnabled = true
  drawHostCrop(g, f.host.snap, f.host.content, cr, b)
  g.restore()
}
/** 素材按铺满裁剪时能看到原图的几成 */
export const keepOf = (bw: number, bh: number, ar: number): number => {
  const a = bw / Math.max(1, bh)
  return Math.min(a / ar, ar / a)
}
/** 第 i 个素材画进 b：比例差得不多就铺满（慢慢平移），差得多就整张放进去、后面垫一层同图的暗底，不裁掉大半张；没有素材时调 empty */
export function drawPic(g: Ctx, f: PxFrameIn, b: Box, i: number, ts: number, empty: () => void): void {
  const im = f.pics[i] ?? f.pics[0] ?? null
  if (!im) return empty()
  const ar = im.iw / Math.max(1, im.ih)
  g.save()
  g.beginPath()
  g.rect(b.x, b.y, b.w, b.h)
  g.clip()
  g.imageSmoothingEnabled = true
  const sc = Math.max(b.w / im.iw, b.h / im.ih)
  const w = im.iw * sc,
    h = im.ih * sc
  if (keepOf(b.w, b.h, ar) >= 0.62) {
    const drift = (w - b.w) * (0.5 + 0.5 * Math.sin(ts * 0.3))
    const driftY = (h - b.h) * (0.5 + 0.5 * Math.sin(ts * 0.3))
    g.drawImage(im.img, b.x - drift, b.y - driftY, w, h)
  } else {
    g.drawImage(im.img, b.x + (b.w - w) / 2, b.y + (b.h - h) / 2, w, h)
    g.fillStyle = 'rgba(0,0,0,0.55)'
    g.fillRect(b.x, b.y, b.w, b.h)
    const s2 = Math.min(b.w / im.iw, b.h / im.ih)
    g.drawImage(im.img, b.x + (b.w - im.iw * s2) / 2, b.y + (b.h - im.ih * s2) / 2, im.iw * s2, im.ih * s2)
  }
  g.restore()
}
/** 素材格一次放几张：放得下（每张都不怎么被裁）就并排，放不下就一次一张轮换 */
export function picsAtOnce(b: Box, n: number, ar: number, gap: number): number {
  for (let k = Math.min(3, n); k > 1; k -= 1) {
    const cw = (b.w - gap * (k - 1)) / k
    if (keepOf(cw, b.h, ar) >= 0.7) return k
  }
  return 1
}
/** 这一段第一张素材的宽高比（没有素材按 16:9） */
export function picArOf(s: PxScene, f: PxFrameIn): number {
  const im = f.pics[s.pics?.[0] ?? 0] ?? f.pics[0] ?? null
  return im ? im.iw / Math.max(1, im.ih) : 16 / 9
}
/** 当前第几章 */
export function chapterAt(f: PxFrameIn): { list: Array<{ t: number; name: string }>; i: number } {
  const list = f.look.chapters.length ? f.look.chapters : [{ t: 0, name: f.look.title || '本期' }]
  let i = 0
  list.forEach((c, k) => {
    if (c.t <= f.t + 1e-6) i = k
  })
  return { list, i }
}

// ───────── 版式：按两套树求块位置，素材块按素材比例调 ─────────
const ROLE_RE = /([HKELGPN])(\d*\.?\d*)/g
/** 树里素材的权重乘 m */
const boostP = (src: string, m: number): string => src.replace(ROLE_RE, (all, r: string, w: string) => (r === 'P' ? `P${+((Number(w) || 1) * m).toFixed(2)}` : all))
/** 树里两个块换位置（权重留在原位） */
const swapRoles = (src: string, a: string, b: string): string => src.replace(ROLE_RE, (all, r: string, w: string) => (r === a ? b + w : r === b ? a + w : all))
const rolesIn = (src: string): string[] => [...new Set([...src.matchAll(/[HKELGPN]/g)].map((m) => m[0]))]
/** 树里去掉素材块（留下的空括号一起去掉） */
const dropP = (src: string): string => {
  let s = src.replace(/P\d*\.?\d*/g, '')
  for (let i = 0; i < 3; i += 1) s = s.replace(/\(\s*\)\d*\.?\d*/g, '').replace(/\[\s*\]\d*\.?\d*/g, '')
  return s
}
/** 树里第一个 r 块换成 wrap(原权重) */
const besideRole = (src: string, r: string, wrap: (w: string) => string): string => src.replace(new RegExp(r + '(\\d*\\.?\\d*)'), (_all, w: string) => wrap(w || '1'))
function solveBoth(s: PxScene, land: string, port: string, work: Box, lower: Box | null, gap: number): StyleGeo {
  const has = presentOf(s)
  // 树里漏写的块补成最后一行，不让有内容的块丢掉
  const fill = (src: string): string => {
    const miss = [...has].filter((r) => !rolesIn(src).includes(r))
    return miss.length ? `(${src} [${miss.join(' ')}]0.6)` : src
  }
  if (!lower) return { boxes: solveTree(fill(land), work, (r) => has.has(r), gap) }
  const [up, lo0] = port.split('~').map((x) => x.trim()) as [string, string]
  const lo = (() => {
    const miss = [...has].filter((r) => !rolesIn(up).includes(r) && !rolesIn(lo0 ?? '').includes(r))
    return miss.length ? `(${lo0 || 'N'} [${miss.join(' ')}]0.8)` : lo0 || '(N)'
  })()
  const a = solveTree(up, work, (r) => has.has(r), gap)
  let b = solveTree(lo, lower, (r) => has.has(r) && !a[r], gap)
  if (!Object.keys(b).length) b = solveTree('(N)', lower, () => true, gap)
  return { boxes: { ...a, ...b } }
}
export type LayoutRow = [string, string, string, string]
/**
 * 版式表的一行：id（c = 主画面大块、m = 主画面小窗）、名字、横屏树、竖屏树（不写就按横屏树里块的先后自动配一个竖屏的上下两区）。
 * 树：[ ] 横排、( ) 竖排、块后面的数是权重。
 */
export function lay(id: string, name: string, land: string, port?: string): LayoutRow {
  if (port) return [id, name, land, port]
  const mini = id.startsWith('m')
  const n = Number(id.slice(1)) || 0
  const rs = rolesIn(land).filter((r) => r !== 'H' && r !== 'N')
  for (const r of ['K', 'E', 'L', 'G', 'P']) if (!rs.includes(r)) rs.push(r)
  if (mini) {
    rs.splice(rs.indexOf('G'), 1)
    rs.splice(2, 0, 'G')
  }
  const [a, b, c, d, e] = rs as [string, string, string, string, string]
  const card = [`(H2 [${a} ${b}]0.7) ~ ([${c} ${d}] ${e} N)`, `(H2 ${a}0.5) ~ ([${b} ${c}] [${d} ${e} N])`, `([${a} H1.8]1.6 ${b}0.5) ~ ([${c} ${d}] [${e} N])`, `(H2.2 [${a} ${b} ${c}]0.7) ~ ([${d} ${e}] N)`]
  const small = [`([H1 (${a} ${b})1]1 ${c}1.6) ~ ([${d} ${e}] N)`, `([${a} H1]0.9 ${c}1.5) ~ ([${b} ${d}] [${e} N])`, `(H1.4 [${a} ${b}]0.6) ~ (${c}1.4 [${d} ${e} N])`, `([(${a} ${b})1 H1]1 ${c}1.5) ~ (${d} [${e} N])`]
  return [id, name, land, (mini ? small : card)[n % 4]!]
}
/** 素材块打分：原图能看到几成 × 面积，其他块被挤得太小要扣分 */
function picScore(geo: StyleGeo, ar: number, total: number, minSide: number): number {
  const pb = geo.boxes.P
  if (!pb) return 0
  const keep = keepOf(pb.w, pb.h, ar)
  const area = (pb.w * pb.h) / Math.max(1, total)
  let sc = Math.pow(keep, 1.3) * Math.sqrt(Math.min(area, 0.22) / 0.22)
  for (const [r, b] of Object.entries(geo.boxes)) if (r !== 'P' && b && Math.min(b.w, b.h) < minSide) sc -= 0.12
  return sc
}
/**
 * 横屏 / 竖屏两套版式树（竖屏用 ~ 分上下两区）求块位置。
 * 这一段有素材时：素材块要是被挤成一条（按铺满裁剪只剩不到六成）或者太小，就把素材调大，或者和演示 / 并列词 / 关键词 / 重点词换位置，挑素材露得最全的那一种。
 */
export function solveLayout(s: PxScene, land: string, port: string, work: Box, lower: Box | null, gap: number, picAr = 16 / 9): StyleGeo {
  const base = solveBoth(s, land, port, work, lower, gap)
  if (!base.boxes.P) return base
  const total = work.w * work.h + (lower ? lower.w * lower.h : 0)
  const minSide = Math.min(work.w, work.h) * 0.12
  const pb = base.boxes.P
  if (keepOf(pb.w, pb.h, picAr) >= 0.62 && (pb.w * pb.h) / total >= 0.09) return base
  let best = base
  let bs = picScore(base, picAr, total, minSide)
  const tries: Array<[string, string]> = []
  for (const m of [1.6, 2.4, 3.4]) tries.push([boostP(land, m), boostP(port, m)])
  for (const o of ['G', 'L', 'K', 'E']) {
    tries.push([swapRoles(land, 'P', o), swapRoles(port, 'P', o)])
    tries.push([boostP(swapRoles(land, 'P', o), 1.6), boostP(swapRoles(port, 'P', o), 1.6)])
  }
  // 素材原来那格太挤：把素材挪到主画面或演示旁边，和它分一格
  for (const r of ['H', 'G'])
    for (const wrap of [(w: string) => `(${r}1 P0.7)${w}`, (w: string) => `(${r}1 P1)${w}`, (w: string) => `[${r}1 P0.8]${w}`, (w: string) => `[${r}1 P1.2]${w}`]) {
      const move = (src: string): string => besideRole(dropP(src), r, wrap)
      tries.push([move(land), move(port)])
    }
  for (const [a, b] of tries) {
    const geo = solveBoth(s, a, b, work, lower, gap)
    const sc = picScore(geo, picAr, total, minSide)
    if (sc > bs + 0.02) {
      best = geo
      bs = sc
    }
  }
  return best
}
/** 版式表里挑这一段的版式：编排写了用编排的，没写按段号轮换（主画面大块和小窗交替） */
export function pickLayout<T extends [string, string, string, string]>(table: T[], s: PxScene, i: number, step = 7): T {
  return table.find((l) => l[0] === s.layout) ?? table[(i * step + 1) % table.length]!
}
/** 段里写的排法属于这一风格就用，不然用默认 */
export const lookOf = (v: string | undefined, table: Array<[string, string]>, d: string): string => (v && table.some((x) => x[0] === v) ? v : d)
export const numOf = (s: string | undefined, d: number): number => {
  const v = Number(String(s ?? '').replace(/[^\d.-]/g, ''))
  return Number.isFinite(v) && String(s ?? '').trim() !== '' ? v : d
}
/** 词排法表：w01–w07 关键词、w08–w14 重点词、w15–w21 并列词 */
export const wordRoleOf = (id: string): 'K' | 'E' | 'L' => {
  const n = Number(id.replace(/\D/g, ''))
  return n <= 7 ? 'K' : n <= 14 ? 'E' : 'L'
}
void easeOut
