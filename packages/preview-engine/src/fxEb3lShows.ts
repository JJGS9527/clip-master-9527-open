/**
 * 多米诺（fx-eb3-domino）的素材框：字幕上面那块圆角框，里面放素材（图片 / 视频 / MG / 动效视频）或带底的字卡。
 * 几种展示方式（show 参数；也可以每张单独指定）：
 * - pop       单张：回弹着弹出来，到时间缩小收走
 * - carousel  左右轮播：新的一张从右边滑进中间，旧的往左滑开变小，左右两边露出上一张 / 下一张，上面一排小圆点
 * - drawer    上下抽屉：新的一张从上面那条「抽屉口」里抽下来，旧的往上收成一条窄条（最多留 3 条），像一摞抽屉
 * - stack     叠放：新的一张从上面掉下来压在最上面（歪一点、落下带回弹），旧的留在下面露出边
 * - fan       扇形：几张像手里的牌一样扇开，新的插在右边，其他往左让
 * - cards     每张骨牌上面一块：素材挂在骨牌的字上面，跟那张骨牌一起立起来 / 倒下去（这一段里在场的几张从中间往两边分到骨牌上）
 * - auto      按组轮着来：挨得近的几张（间隔 ≤ hold）算一组，用同一种方式；下一组换一种
 *
 * 一组里的旧素材要接着露出来（轮播两边、抽屉条、叠放、扇形），素材片段在轨道上就要一直放到这一组结束；片段结束了那一张就不画。
 */

import { drawInfoCard, isInfoCard } from './fxEb3Cards'
import { strParam as wstr, type MotionValues } from './motionParams'
import { rrPath } from './fxZen'
import { easeBack, easeInOut } from './fxEb3'
import { clamp, clamp01, hash, pictOf, setFont, type Box, type Ctx, type Pict } from './fxWgKit'

export const SHOW_MODES = ['pop', 'carousel', 'drawer', 'stack', 'fan', 'cards'] as const
export type ShowMode = (typeof SHOW_MODES)[number]
const AUTO_CYCLE: ShowMode[] = ['pop', 'carousel', 'drawer', 'stack', 'fan']

export type Show = { t: number; end: number; pict: Pict | null; text: string; mode: ShowMode; group: number }

type ImageOf = (p: string) => CanvasImageSource | null

/**
 * 所有素材 / 字卡按时间排好，分组、定展示方式。
 * 素材按引擎填的 __materialAt（第 k 个素材位的起点）；字卡 notes「秒[@方式] 文字」；素材的方式在 modes（逗号分隔，按素材顺序）。
 */
export function showsOf(v: MotionValues, image: ImageOf, hold: number): Show[] {
  type Raw = { t: number; pict: Pict | null; text: string; mode: string; mat: boolean }
  const raw: Raw[] = []
  const at = wstr(v, '__materialAt', '').split(',').map((s) => (s.trim() ? parseFloat(s) : Number.NaN))
  const modes = wstr(v, 'modes', '').split(',').map((s) => s.trim().toLowerCase())
  const pictK = (k: number): Pict | null => pictOf(image(wstr(v, k ? `img${k + 1}` : 'img', '')) ?? null)
  at.forEach((x, k) => {
    if (Number.isFinite(x)) raw.push({ t: x, pict: pictK(k), text: '', mode: '', mat: true })
  })
  if (!at.some((x) => Number.isFinite(x))) {
    const p = pictK(0)
    if (p) raw.push({ t: 0, pict: p, text: '', mode: '', mat: true })
  }
  for (const part of wstr(v, 'notes', '').split('|')) {
    const m = part.trim().match(/^(\d+(?:\.\d+)?)(?:@([a-z]+))?\s+(.+)$/i)
    if (m) raw.push({ t: parseFloat(m[1]), pict: null, text: m[3].trim(), mode: (m[2] ?? '').toLowerCase(), mat: false })
  }
  raw.sort((a, b) => a.t - b.t)
  // modes 按素材出现的先后对（素材位的顺序跟轨道上下有关，不按它）
  let mi = 0
  for (const r of raw) if (r.mat) r.mode = modes[mi++] ?? ''
  const base = wstr(v, 'show', 'auto').toLowerCase()
  const out: Show[] = []
  let group = -1
  let groupMode: ShowMode = 'pop'
  raw.forEach((r, i) => {
    const prev = out[i - 1]
    const own = (SHOW_MODES as readonly string[]).includes(r.mode) ? (r.mode as ShowMode) : null
    const want: ShowMode | null = own ?? ((SHOW_MODES as readonly string[]).includes(base) ? (base as ShowMode) : null)
    // 挨着上一张（间隔 ≤ hold + 0.3）、方式一样（或都是 auto）→ 同一组；不然开新组
    const near = prev && r.t - prev.t <= hold + 0.3
    const sameMode = want === null ? true : want === groupMode
    if (!near || !sameMode || groupMode === 'pop') {
      group += 1
      groupMode = want ?? AUTO_CYCLE[group % AUTO_CYCLE.length]
    }
    out.push({ t: r.t, end: r.t + hold, pict: r.pict, text: r.text, mode: groupMode, group })
  })
  // 单张弹出（pop）到下一张为止；组的结尾 = 组里最后一张 + hold，下一组开始就收
  out.forEach((s, i) => {
    const next = out[i + 1]
    if (next && s.mode === 'pop') s.end = Math.min(s.end, next.t)
    if (next && next.group !== s.group) s.end = Math.min(s.end, next.t)
  })
  return out
}

/** 一张框：白底（字卡黑底）+ 圆角 + 投影，内容 cover；w / h 以原点为中心 */
export function frameCard(ctx: Ctx, s: Show, w: number, h: number, S: number): void {
  const path = rrPath(-w / 2, -h / 2, w, h, Math.min(S * 0.03, h * 0.25))
  ctx.save()
  ctx.shadowColor = 'rgba(0,0,0,0.18)'
  ctx.shadowBlur = S * 0.03
  ctx.shadowOffsetY = S * 0.01
  ctx.fillStyle = s.text ? '#111111' : '#ffffff'
  ctx.fill(path)
  ctx.restore()
  ctx.save()
  ctx.clip(path)
  if (s.pict) {
    const p = s.pict
    const sc = Math.max(w / p.iw, h / p.ih)
    ctx.drawImage(p.img, -p.iw * sc * 0.5, -p.ih * sc * 0.5, p.iw * sc, p.ih * sc)
  } else if (s.text && isInfoCard(s.text)) {
    // 第二批字卡：大数字 / 清单 / 金句 / 对比（黄色强调，和骨牌的配色呼应）
    drawInfoCard(ctx, s.text, w, h, S, { fg: '#ffffff', accent: '#ffc531', onAccent: '#111111', family: 'douyin' }, 1)
  } else if (s.text) {
    const lines = s.text.split('/').map((x) => x.trim()).filter(Boolean)
    let size = h * (lines.length > 1 ? 0.28 : 0.36)
    setFont(ctx, size, { family: 'douyin', weight: 900 })
    const wide = Math.max(1, ...lines.map((l) => ctx.measureText(l).width))
    if (wide > w * 0.86) size *= (w * 0.86) / wide
    setFont(ctx, size, { family: 'douyin', weight: 900 })
    ctx.fillStyle = '#ffffff'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    lines.forEach((l, i) => ctx.fillText(l, 0, (i - (lines.length - 1) / 2) * size * 1.2))
  }
  ctx.restore()
}

const drawable = (s: Show): boolean => Boolean(s.pict || s.text)

/** 放进 maxW × maxH 的尺寸（按素材比例，字卡 1.8:1） */
function fit(s: Show, maxW: number, maxH: number): { w: number; h: number } {
  const ar = clamp(s.pict ? s.pict.iw / s.pict.ih : 1.8, 0.6, 2.2)
  let w = maxW
  let h = w / ar
  if (h > maxH) {
    h = maxH
    w = h * ar
  }
  return { w, h }
}

function put(ctx: Ctx, s: Show, x: number, y: number, w: number, h: number, S: number, sc = 1, rot = 0, alpha = 1): void {
  if (sc <= 0.01 || alpha <= 0.01 || !drawable(s)) return
  ctx.save()
  ctx.globalAlpha *= alpha
  ctx.translate(x, y)
  ctx.rotate(rot)
  ctx.scale(sc, sc)
  frameCard(ctx, s, w, h, S)
  ctx.restore()
}

/** 这一刻在场的那一组（最新开始的一张所在的组）：组里已经出来的几张 + 组的收走进度 */
export function groupAt(shows: Show[], t: number): { items: Show[]; out: number } | null {
  let cur: Show | null = null
  for (const s of shows) if (s.t <= t) cur = s
  if (!cur) return null
  const items = shows.filter((s) => s.group === cur.group && s.t <= t)
  const last = items[items.length - 1]
  const out = clamp01((t - last.end) / 0.3)
  return out >= 1 ? null : { items, out }
}

/**
 * 画这一组（cards 方式不在这里画，见 cardShows）。area = 字幕上面那块地方（框的下沿贴着 area 底边），stand = 弹出用时。
 */
export function drawGroup(ctx: Ctx, g: { items: Show[]; out: number }, t: number, area: Box, S: number, stand: number, land: boolean): void {
  const { items, out } = g
  const cur = items[items.length - 1]
  const c = items.length - 1
  const mode = cur.mode
  const shrink = 1 - easeInOut(out)
  const cx = area.x + area.w / 2
  const pop = (s: Show): number => clamp(easeBack(clamp01((t - s.t) / stand), 2.2), 0, 1.12)
  const p = easeInOut(clamp01((t - cur.t) / 0.5))

  if (mode === 'carousel') {
    // 中间一张占 0.68 宽，左右各露出 0.22；新的从右边滑进中间
    const maxW = area.w * (land ? 0.62 : 0.7)
    const { w, h } = fit(cur, maxW, area.h * 0.9)
    const y = area.y + area.h - h / 2
    const step = w * 0.82
    const order = items.map((s, j) => ({ s, j, off: j - c + (c > 0 ? 1 - p : 0) })).sort((a, b) => Math.abs(b.off) - Math.abs(a.off))
    for (const { s, j, off } of order) {
      if (Math.abs(off) > 1.4) continue
      const sz = fit(s, maxW, area.h * 0.9)
      const k = Math.min(1, Math.abs(off))
      const enter = c === 0 && j === 0 ? pop(s) : 1
      put(ctx, s, cx + off * step, y, sz.w, sz.h, S, (1 - 0.28 * k) * enter * shrink, 0, 1 - 0.5 * k)
    }
    // 上面一排小圆点：第几张
    const dots = Math.max(items.length, 2)
    const r = S * 0.007
    for (let j = 0; j < dots; j += 1) {
      ctx.beginPath()
      ctx.arc(cx + (j - (dots - 1) / 2) * r * 3.2, area.y + area.h - h - r * 3.2, r * (j === c ? 1.3 : 1), 0, Math.PI * 2)
      ctx.fillStyle = j === c ? '#111111' : 'rgba(17,17,17,0.25)'
      ctx.globalAlpha = shrink
      ctx.fill()
      ctx.globalAlpha = 1
    }
    return
  }

  if (mode === 'drawer') {
    // 主框贴着底；上面是收起来的窄条（最近的在最下面），每条高 0.13 主框高
    const tabsN = Math.min(c, 3)
    const tabK = c > 0 && c <= 3 ? p : 1
    const tabSlots = tabsN - (c > 0 && c <= 3 ? 1 - p : 0)
    const maxW = area.w * (land ? 0.6 : 0.82)
    const probe = fit(cur, maxW, area.h)
    const th = probe.h * 0.13
    const gap = S * 0.012
    const mainH = Math.min(probe.h, area.h - tabSlots * (th + gap))
    const { w, h } = fit(cur, maxW, mainH)
    const mainY = area.y + area.h - h
    // 收起来的窄条：第 r 条（r = 1 最新）在主框上面 r 格
    for (let j = Math.max(0, c - 4); j < c; j += 1) {
      const r = c - j
      const s = items[j]
      if (!drawable(s)) continue
      const tw = w * (1 - r * 0.04)
      const ty = mainY - r * (th + gap) + th / 2
      if (r === 1 && c > 0 && p < 1) {
        // 刚被顶上去的那张：从主框的大小收成窄条
        const fromH = h
        const hh = fromH + (th - fromH) * p
        const yy = mainY + h / 2 + (ty - (mainY + h / 2)) * p
        put(ctx, s, cx, yy, w + (tw - w) * p, hh, S, shrink, 0, 1)
      } else put(ctx, s, cx, ty, tw, th, S, shrink, 0, r > 3 ? 1 - tabK : 1)
    }
    // 新的一张：从最上面那条窄条下面「抽」出来（裁在主框位置里，从上往下滑出来）
    ctx.save()
    ctx.beginPath()
    ctx.rect(area.x - S, mainY - S * 0.01, area.w + S * 2, h + S * 0.2)
    ctx.clip()
    const pull = c === 0 ? pop(cur) : clamp(easeBack(clamp01((t - cur.t - 0.12) / 0.45), 1.6), 0, 1.06)
    const sc = c === 0 ? pull : 1
    put(ctx, cur, cx, mainY + h / 2 - (1 - Math.min(1, pull)) * h, w, h, S, sc * shrink)
    ctx.restore()
    return
  }

  if (mode === 'stack') {
    const maxW = area.w * (land ? 0.55 : 0.74)
    for (let j = Math.max(0, c - 3); j <= c; j += 1) {
      const s = items[j]
      const { w, h } = fit(s, maxW, area.h * 0.88)
      const rot = (hash(j * 3.7 + 1) - 0.5) * 0.16
      const dx = (hash(j * 5.1 + 2) - 0.5) * area.w * 0.08
      const restY = area.y + area.h - h / 2 - (c - j) * S * 0.008
      if (j < c) {
        put(ctx, s, cx + dx, restY, w, h, S, shrink, rot, 1 - (c - j) * 0.12)
        continue
      }
      // 最上面那张：从上面掉下来，落下带回弹，最后 0.06 秒有一点压扁
      const k = clamp01((t - s.t) / Math.max(0.2, stand * 1.1))
      const fall = clamp(easeBack(k, 1.8), 0, 1.08)
      // 起点只抬高到框区上沿附近，不飞进标题区
      const y = restY - (1 - fall) * Math.min(area.h * 0.5, Math.max(0, restY - h / 2 - area.y) + h * 0.3)
      put(ctx, s, cx + dx, y, w, h, S, (c === 0 ? 0.6 + 0.4 * Math.min(1, fall) : 1) * shrink, rot * (0.3 + 0.7 * Math.min(1, fall)), clamp01(k * 2.5))
    }
    return
  }

  if (mode === 'fan') {
    // 手里的牌：轴在框区下面很远，每张转一个角度；新的插在右边、其他往左让
    const m = Math.min(items.length, 4)
    const first = items.length - m
    const maxW = area.w * (land ? 0.36 : 0.44)
    const spread = (land ? 0.2 : 0.24)
    const pivotY = area.y + area.h * 2.4
    const posN = (count: number, at: number): number => (at - (count - 1) / 2) * spread
    // 整把牌（按进来后的 m 张算）左右不出框区：最外一张转过之后的外沿超了就整体缩小
    let reach = 0
    for (let j = first; j < items.length; j += 1) {
      const sz = fit(items[j], maxW, area.h * 0.8)
      const ang = posN(m, j - first)
      const R0 = pivotY - (area.y + area.h - sz.h / 2)
      reach = Math.max(reach, Math.abs(Math.sin(ang) * R0) + Math.abs(Math.cos(ang)) * sz.w / 2 + Math.abs(Math.sin(ang)) * sz.h / 2)
    }
    const fk = reach > area.w / 2 ? area.w / 2 / reach : 1
    for (let j = first; j < items.length; j += 1) {
      const s = items[j]
      const base = fit(s, maxW, area.h * 0.8)
      const w = base.w * fk
      const h = base.h * fk
      const idx = j - first
      const isNew = j === c
      // 新的一张没进来前是 m - 1 张的排法；进来后 m 张
      const ang = isNew ? posN(m, idx) : posN(m - 1, idx) + (posN(m, idx) - posN(m - 1, idx)) * (c > 0 ? p : 1)
      const R = (pivotY - (area.y + area.h - base.h / 2)) * fk
      const x = cx + Math.sin(ang) * R
      const y = area.y + area.h - h / 2 + (1 - Math.cos(ang)) * R
      const enter = isNew ? pop(s) : 1
      put(ctx, s, x, y + (isNew ? (1 - Math.min(1, enter)) * h * 0.4 : 0), w, h, S, enter * shrink, ang)
    }
    return
  }

  // pop：单张
  const maxW = area.w * (land ? 0.6 : 0.82)
  const { w, h } = fit(cur, maxW, area.h)
  put(ctx, cur, cx, area.y + area.h - h / 2, w, h, S, pop(cur) * shrink)
}

/** cards 方式：这一刻在场（出来了、还没到 end）的几张，从中间往两边分到骨牌上；返回 骨牌序号 → 那一张 */
export function cardShows(shows: Show[], t: number, cardN: number, center: number): Map<number, Show> {
  const live = shows.filter((s) => s.mode === 'cards' && s.t <= t && t < s.end + 0.3 && drawable(s))
  const out = new Map<number, Show>()
  const order: number[] = [center]
  for (let d = 1; order.length < cardN; d += 1) {
    if (center + d < cardN) order.push(center + d)
    if (center - d >= 0) order.push(center - d)
  }
  live.slice(-cardN).forEach((s, i) => out.set(order[i], s))
  return out
}

/** cards 方式的一块：挂在骨牌字的上面，宽 = 卡距，跟骨牌的回弹一起长出来 */
export function drawCardShow(ctx: Ctx, s: Show, x: number, bottom: number, w: number, maxH: number, up: number, t: number, S: number): void {
  // 卡距窄，横版太扁看不清：比例压到 0.9～1.3（cover 裁掉两边）
  const ar = clamp(s.pict ? s.pict.iw / s.pict.ih : 1.2, 0.9, 1.3)
  const fw = Math.min(w, maxH * ar)
  const fh = fw / ar
  const k = Math.min(up, clamp(easeBack(clamp01((t - s.t) / 0.4), 2), 0, 1.12)) * (1 - easeInOut(clamp01((t - s.end) / 0.3)))
  put(ctx, s, x, bottom - fh / 2, fw, fh, S, k)
}
