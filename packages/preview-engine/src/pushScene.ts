/**
 * 律动图文 风格9–13「推入小窗」：一帧怎么画（整片效果和效果图脚本都调 paintPushFrame）。
 * 层次：背景 → 主画面（整屏 / 小窗，换版式时窗口连续变形）→ 人后大字 → 抠像人像盖回 → 推入的素材 / MG（溶解交界）
 *       → 前景文字（关键词 / 并列词 / 重点句）；整组套画面缩放；最后画字幕（不跟着缩放）。
 */
import {
  c01, clamp, cx, cy, drawDemo, drawHostIn, E, faceInFull, faceInWin, freeZone, geoOf, hash, headFracOf, lerpBox, paintPush, paintSub,
  placeKw, placeList, placeQuote, plainOf, pushModeOf, seedOf, shapePath, zoomAt, cropFull, cropWin, drawCrop, lerp, lerpCrop, fitPushSpec, subBand916,
  type Anchor, type Box, type Crop, type PushHostInfo, type Ctx, type DemoData, type Geo, type Host, type Pict, type StyleDef, type WinSpec
} from './pushKit'

export type PScene = {
  t: number
  /** 小窗版式 id；空 / 'full' = 主画面整屏 */
  win?: string
  kw?: string
  words?: string[]
  list?: string
  items?: string[]
  quote?: string
  text?: string
  /** 推入：方式 id + 内容（MG 演示 id + 数据，或素材序号） */
  push?: string
  demo?: string
  data?: DemoData
  pic?: number
  /** 推入在这一段里的起止（秒，相对段首；默认 0.35 段长起到段末） */
  pushAt?: number
  pushEnd?: number
  zoom?: string
  sub?: string
}
export type PushFrameIn = {
  W: number
  H: number
  t: number
  style: StyleDef
  scenes: PScene[]
  host: Host | null
  pics: Array<Pict | null>
  sub: string
  /** 这句字幕出来了几秒 */
  subT: number
  /** 只画 MG（没有真人：主画面位放 MG 面板） */
  mg?: boolean
  /** 结束时间（最后一段的段长） */
  dur?: number
  /** 字幕字号倍数 */
  subScale?: number
}
export function winBoxOf(spec: WinSpec, g: Geo): Box {
  const pick = g.land ? spec.land : spec.port
  if (spec.shape === 'circle' && pick.length === 3) {
    const d = pick[2]! * g.S
    const k = !g.land && !g.p916 ? 0.86 : 1
    return { x: pick[0]! * g.W - d / 2, y: pick[1]! * g.H * k - d / 2, w: d, h: d }
  }
  const k = !g.land && !g.p916 ? 0.86 : 1
  return { x: pick[0]! * g.W, y: pick[1]! * g.H * k, w: pick[2]! * g.W, h: pick[3]! * g.H * k }
}
function coverPic(c: Ctx, p: Pict, b: Box, t: number): void {
  const s = Math.max(b.w / p.iw, b.h / p.ih) * (1.04 + 0.03 * Math.sin(t * 0.3))
  const w = p.iw * s
  const h = p.ih * s
  c.save()
  c.beginPath()
  c.rect(b.x, b.y, b.w, b.h)
  c.clip()
  c.drawImage(p.img, b.x + (b.w - w) / 2, b.y + (b.h - h) / 2, w, h)
  c.restore()
}
/** MG 面板（推入的 MG / 纯 MG） */
export function paintDemoPanel(c: Ctx, st: StyleDef, g: Geo, b: Box, demoId: string, data: DemoData, p: number, t: number): void {
  c.save()
  c.beginPath()
  c.rect(b.x, b.y, b.w, b.h)
  c.clip()
  c.translate(b.x, b.y)
  st.pen.bg(c, geoOf(b.w, b.h), t)
  c.restore()
  const m = Math.min(b.w, b.h) * 0.07
  let panel = { x: b.x + m, y: b.y + m, w: b.w - m * 2, h: b.h - m * 2 }
  // 9:16 面板跨过字幕带（整屏 MG）：演示只放在字幕上沿以上（上面太矮就放字幕下沿以下），不压在字幕底下（2026-12-10）
  if (g.p916) {
    const band = subBand916(g)
    if (panel.y < band.top && panel.y + panel.h > band.bot) {
      const up = band.top - panel.y
      const down = panel.y + panel.h - band.bot
      panel = up >= down * 0.75 ? { ...panel, h: up } : { ...panel, y: band.bot, h: down }
    }
  }
  st.pen.stage(c, panel, g, t)
  const spec = st.demos.find((d) => d.id === demoId) ?? st.demos[0]!
  const pad = Math.min(panel.w, panel.h) * 0.07
  drawDemo(c, spec.kind, { x: panel.x + pad, y: panel.y + pad * 1.3, w: panel.w - pad * 2, h: panel.h - pad * 2.1 }, data, p, t, st.pen, g)
}
const sceneAt = (scenes: PScene[], t: number): number => {
  let i = 0
  for (let k = 0; k < scenes.length; k++) if (scenes[k]!.t <= t + 1e-6) i = k
  return i
}
export function paintPushFrame(c: Ctx, f: PushFrameIn): void {
  const g = geoOf(f.W, f.H)
  const st = f.style
  const pen = st.pen
  const scenes = f.scenes.length ? f.scenes : [{ t: 0 }]
  const i = sceneAt(scenes, f.t)
  const s = scenes[i]!
  const prev = scenes[i - 1]
  const next = scenes[i + 1]
  const lt = f.t - s.t
  const dur = Math.max(0.5, (next?.t ?? s.t + (f.dur ?? 6)) - s.t)
  const seed = seedOf(`${st.number}-${i}`)
  // 小窗：上一段的窗口 → 这一段（变形 morph 秒）
  const winSpec = s.win && s.win !== 'full' ? st.wins.find((w) => w.id === s.win) : undefined
  const prevSpec = prev?.win && prev.win !== 'full' ? st.wins.find((w) => w.id === prev.win) : undefined
  const full = { x: 0, y: 0, w: g.W, h: g.H }
  const mp = E.inOut(c01(lt / st.morph))
  const wb = winSpec ? winBoxOf(winSpec, g) : null
  const pb = prevSpec ? winBoxOf(prevSpec, g) : null
  let win: Box | null = null
  if (wb) win = mp < 1 ? lerpBox(pb ?? full, wb, mp) : wb
  else if (pb && mp < 1) win = lerpBox(pb, full, mp)
  /**
   * 窗口形状跟着变（2026-12-09 修：原来圆窗和方窗之间换版式时形状在中间一下跳过去）：
   * 圆 = 圆角半径取短边一半，换版式时半径在两头之间插值；整屏那头半径 0。
   */
  const radOf = (spec: WinSpec | undefined, b: Box | null): number => (!spec || !b ? 0 : spec.shape === 'circle' ? Math.min(b.w, b.h) / 2 : (spec.r ?? 0.03) * g.S)
  const winR = win ? lerp(radOf(prevSpec, pb), radOf(winSpec, wb), mp) : 0
  const circle = Boolean(win && winR >= Math.min(win.w, win.h) / 2 - 0.5)
  // 推入进度：进来（inP 单调）和出去分开算；每一段在段尾之前一定收回去（原来下一段也推入时这一段的面板不收，换段那一帧面板直接没了）
  const pushSpec0 = s.push ? st.pushes.find((p) => p.id === s.push) : undefined
  // 9:16 上下推入的面板避开字幕带（下面放不下就缩小四分之一，还不行就改到字幕上方）
  const pushSpec = pushSpec0 ? fitPushSpec(pushSpec0, g) : undefined
  let pushP = 0
  let inP = 0
  if (pushSpec) {
    const a = s.pushAt ?? Math.min(dur * 0.35, 1.2)
    const e = Math.min(s.pushEnd ?? dur, f.dur !== undefined && !next ? Math.max(dur, s.pushEnd ?? dur) : dur)
    const outDur = Math.min(pushSpec.dur * 0.8, Math.max(0.2, (e - a) * 0.4))
    inP = c01((lt - a) / pushSpec.dur)
    pushP = Math.min(inP, 1 - c01((lt - (e - outDur)) / outDur))
  }
  // 文字（推进来时收掉，推回去以后不再冒出来：按「进来」的进度收，原来按当前进度，面板一退文字又闪回来）
  const textQ = Math.max(c01((lt - (dur - 0.3)) / 0.3), c01(inP * 1.6))
  const textP = c01(lt / 0.55)
  const host = f.mg ? null : f.host
  const face = host ? (win ? faceInWin(win, headFracOf(win, true, g.S)) : faceInFull(host, g)) : { x: g.W * 0.42, y: g.H * 0.25, w: g.W * 0.16, h: g.H * 0.16 }
  const anchor: Anchor = { g, pen, face, win, circle, free: freeZone(g, win, face), seed, t: f.t }
  const placed = [
    ...(s.kw ? placeKw(anchor, st.kws.find((k) => k.id === s.kw) ?? st.kws[0]!, s.words ?? [], textP, textQ, lt) : []),
    ...(s.list ? placeList(anchor, st.lists.find((k) => k.id === s.list) ?? st.lists[0]!, s.items ?? [], textP, textQ, lt) : []),
    ...(s.quote ? placeQuote(anchor, st.quotes.find((k) => k.id === s.quote) ?? st.quotes[0]!, s.text ?? '', textP, textQ, lt) : [])
  ]
  // 9:16 字幕下面那块不能空：没有元素用到它、也没在推入时，按这种风格的下方补位摆法补一个词
  const lowerKinds = new Set(['lowerBig', 'stampLow', 'ticker'])
  const kwSpec = s.kw ? st.kws.find((k) => k.id === s.kw) : undefined
  const listSpec = s.list ? st.lists.find((k) => k.id === s.list) : undefined
  const quoteSpec = s.quote ? st.quotes.find((k) => k.id === s.quote) : undefined
  const lowerUsed = Boolean((kwSpec && lowerKinds.has(kwSpec.kind)) || (listSpec && !['around', 'split'].includes(listSpec.kind)) || (quoteSpec && !['lower3', 'behindKey', 'splitSides', 'vertical', 'besideWin', 'underWin', 'overHead'].includes(quoteSpec.kind)) || (win && g.lower && win.y + win.h > g.lower.y))
  if (g.lower && !lowerUsed) {
    const fillSpec = st.kws.find((k) => k.id === st.lowerKw) ?? st.kws[0]!
    // 先用这一段自己的词（不和字幕重复），再退到字幕里标的重点
    const subKey = f.sub.match(/\*\*(.+?)\*\*/)?.[1] ?? ''
    const own = [s.words?.[1], s.items?.[0], s.words?.[0], (s.text ?? '').match(/\*\*(.+?)\*\*/)?.[1]].filter((x): x is string => Boolean(x) && x !== subKey)
    const fill = own[0] ?? subKey
    if (fill) placed.push(...placeKw(anchor, fillSpec, [fill, ...(own.slice(1, 2))], textP, textQ, lt))
  }
  const behind = placed.filter((p) => p.behind)
  const front = placed.filter((p) => !p.behind)
  // 画面缩放：段里有关键词 / 重点句 / 并列词时触发
  const zSpec = (s.kw || s.quote || s.list) ? st.zooms.find((z) => z.id === (s.zoom ?? st.zoomDefault)) : s.zoom ? st.zooms.find((z) => z.id === s.zoom) : undefined
  const z0 = zSpec ? zoomAt(zSpec, lt - 0.05) : { k: 1, dx: 0, dy: 0, rot: 0 }
  // 段尾 0.45 秒缩放回到 1（原来停在放大的状态，换到下一段那一帧画面一下缩回去）
  const back = 1 - E.inOut(c01((lt - (dur - 0.45)) / 0.45))
  const z = { k: 1 + (z0.k - 1) * back, dx: z0.dx * back, dy: 0, rot: z0.rot * back }
  const zx = win ? cx(win) : cx(face)
  const zy = win ? cy(win) : cy(face)
  c.save()
  pen.bg(c, g, f.t)
  c.save()
  if (z.k !== 1 || z.rot) {
    c.translate(zx + z.dx * g.W, zy)
    c.rotate(z.rot)
    c.scale(z.k, z.k)
    c.translate(-zx, -zy)
  }
  /**
   * 主画面的取景（2026-12-09 修：转场时取景跳）：
   * - 原来整屏用一套取景、小窗 / 被推开后剩下那块用另一套按头取景，推入开始那一帧、换版式结束那一帧画面会跳一下；
   *   窗口大小跨过「小窗」的门槛时头的大小也跳。
   * - 现在两头各算一次取法（整屏 cropFull / 窗口 cropWin），中间按进度插值，再按当前那块的宽高比画；整屏那头和原来完全一样。
   */
  const hostHf = (b: Box, windowish: boolean): number => (windowish ? headFracOf(b, true, g.S) : clamp(0.42 * (g.H / Math.max(1, b.h)) * 0.5, 0.36, 0.5))
  const cropOf = (b: Box | null, windowish: boolean): Crop | null => (!host ? null : !b ? cropFull(host, g) : cropWin(host, b, hostHf(b, windowish), windowish ? 0.12 : 0.05))
  /** 小窗这一段的取法：上一段（整屏或窗口）→ 这一段 */
  const winCrop = (): Crop | null => {
    const a0 = cropOf(pb, true)
    const b0 = cropOf(wb, true)
    return a0 && b0 ? lerpCrop(a0, b0, mp) : null
  }
  const drawImg = (img: CanvasImageSource, crop: Crop | null, b: Box, windowish: boolean): void => {
    if (!host) return
    if (crop) drawCrop(c, img, host, crop, b)
    else drawHostIn(c, { ...host, snap: img }, g, b, hostHf(b, windowish), windowish ? 0.12 : 0.05)
  }
  const drawWindow = (w0: Box, crop: Crop | null): void => {
    if (!host) return
    pen.winBack(c, w0, circle, g)
    c.save()
    shapePath(c, w0, circle, winR)
    c.clip()
    drawImg(host.snap, crop, w0, true)
    c.restore()
    pen.winFrame(c, w0, circle, g, f.t, seed + (winSpec ? st.wins.indexOf(winSpec) : 0))
  }
  let behindDone = false
  const drawHostLayer = (region: Box | null, shift: { x: number; y: number }, info?: PushHostInfo): void => {
    if (!region) return
    if (!host) {
      // 纯 MG：主画面位放 MG 面板
      paintDemoPanel(c, st, g, region, s.demo ?? 'd15', s.data ?? { a: plainOf(s.text ?? s.words?.join(' ') ?? '') }, c01(lt / 1.2), f.t)
      return
    }
    const isFull = region.w >= g.W - 1 && region.h >= g.H - 1
    if (win) {
      // 有小窗：推开时小窗按剩下那块等比缩、跟着挪（原来推入一开始小窗就没了、主画面整块铺进剩下那块）
      const sc = Math.min(region.w / g.W, region.h / g.H)
      const ox = region.x + (region.w - g.W * sc) / 2 + shift.x
      const oy = region.y + (region.h - g.H * sc) / 2 + shift.y
      const w0 = isFull && !shift.x && !shift.y ? win : { x: ox + win.x * sc, y: oy + win.y * sc, w: win.w * sc, h: win.h * sc }
      drawWindow(w0, winCrop())
      return
    }
    c.save()
    if (isFull) {
      c.translate(shift.x, shift.y)
      const crop = cropFull(host, g)
      drawImg(host.snap, crop, full, false)
      if (behind.length && host.cut) {
        behind.forEach((p) => p.draw(c))
        drawImg(host.cut, crop, full, false)
        behindDone = true
      }
    } else {
      // 被推开后剩下那块：整屏取法 → 推到底时那块的取法，按推入进度插值
      const fin = info?.final ?? region
      const to = cropOf(fin, false)
      const crop = to ? lerpCrop(cropFull(host, g), to, info?.p ?? 1) : null
      c.beginPath()
      c.rect(region.x, region.y, region.w, region.h)
      c.clip()
      drawImg(host.snap, crop, region, false)
      if (behind.length && host.cut) {
        behind.forEach((p) => p.draw(c))
        drawImg(host.cut, crop, region, false)
        behindDone = true
      }
    }
    c.restore()
  }
  if (pushSpec && pushP > 0) {
    paintPush(c, g, pushSpec, pushP, (region, shift, info) => drawHostLayer(region, shift, info), (cc, b) => {
      const pic = s.pic !== undefined ? f.pics[s.pic % Math.max(1, f.pics.length)] : null
      if (pic) coverPic(cc, pic, b, f.t)
      else paintDemoPanel(cc, st, g, b, s.demo ?? st.demos[i % st.demos.length]!.id, s.data ?? {}, c01((lt - (s.pushAt ?? Math.min(dur * 0.35, 1.2)) - pushSpec.dur * 0.6) / 1.4), f.t)
    })
  } else {
    drawHostLayer(full, { x: 0, y: 0 })
  }
  // 人后文字没机会画在人后（小窗 / 没有抠像 / 整屏推走主画面）时画在前面
  if (behind.length && !behindDone) behind.forEach((p) => p.draw(c))
  front.forEach((p) => p.draw(c))
  c.restore()
  // 字幕：不跟着缩放
  const subSpec = st.subs.find((x) => x.id === (s.sub ?? st.subDefault)) ?? st.subs[0]!
  // 字幕下面是什么：推进来的面板盖住字幕带（整屏 / 从下面推入）→ 按纸面配色；整屏主画面 → 按画面配色
  let onPic = Boolean(host) && !win
  if (pushSpec && pushP > 0.5) {
    const pm = pushModeOf(pushSpec, g)
    const pic = s.pic !== undefined
    // 9:16 上下推入的面板已经避开字幕带：字幕下面是主画面
    if (pm.mode === 'full' || (pm.from === 'bottom' && !g.p916)) onPic = pic
    else if (pm.from === 'top' || pm.from === 'bottom') onPic = Boolean(host)
    else onPic = Boolean(host) || pic
  }
  paintSub(c, g, pen, subSpec, f.sub, f.subT, onPic, f.subScale ?? 1)
  c.restore()
  void hash
}
