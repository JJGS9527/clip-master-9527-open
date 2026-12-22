/**
 * 不是真人的角色（角色主播的水果）在人像窗口里怎么取景。
 *
 * 各人像窗口（讲解卡片、动态口播、分屏人物格…）原来都按真人的脸取景：脸放在窗口四成多高、脸高占窗口三四成，
 * 默认脸下面还有肩膀和身子。水果的「脸」只是身上的五官，身子比脸大好几倍、下面也没有身子 ——
 * 照真人的比例推近，整只水果被放大到出框。
 * 所以片段带了 Clip.face.body（整只角色的范围）时，这些窗口改用这里：整只装进窗口，放在正中（方窗稍微偏下）。
 *
 * 透明层（角色主播自带的透明版）按窗口的真实形状装：圆 / 椭圆 / 胶囊的四角是空的，只按外框装的话，
 * 半身景垂在身子两边下角的手、身子下半截会被圆边切掉，窗口里只剩一张脸。所以按形状（四角椭圆半径）
 * 量角色的轮廓（Clip.face.body.rows，没有就用外框四角）能不能整个落在窗口里，装得下的最大尺寸。
 */

type Box = { x: number; y: number; w: number; h: number }

/** 窗口四角的椭圆半径（左上、右上、右下、左下）：矩形 / 圆角 / 圆 / 椭圆 / 胶囊 / 拱门都是它 */
export type FitCorner = { rx: number; ry: number }
export type FitWindow = Box & { r?: readonly FitCorner[] }

/**
 * 非真人角色整只的范围（源画面 0..1，来自 Clip.face.body）；clipped = 身子本身被源画面左右边切掉了（特写）；
 * rows = 整只的轮廓：把这个范围从上到下等分成几条横条，每条里角色最左 / 最右在哪（源画面 0..1；null = 这一条里没有角色）
 */
export type SubjectBody = Box & { clipped?: boolean; rows?: ReadonlyArray<readonly [number, number] | null> }

/** 取景结果（源画面整幅画到哪里）；fadeTop / fadeBottom = 源画面上 / 下边切着角色、又落在窗口里时，这一截淡出多高（像素） */
export type BodyBox = Box & { fadeTop?: number; fadeBottom?: number }

/** 角色整只占窗口的比例上限（宽、高都不超过） */
const BODY_FILL = 0.84
/** 角色挨着源画面边（被画面边切断）的判定 */
const EDGE = 0.01
/** 按形状装时离窗口边留的空（窗口短边的比例） */
const SHAPE_MARGIN = 0.035
/** 角色被源画面下（上）边切断、窗口那一边又是圆的（圆 / 椭圆 / 胶囊）：切口那一截淡出，占角色高的比例 */
const CUT_FADE = 0.12
/** 圆的下边：淡出那一截的上沿放在窗口多高（从上往下）—— 角色坐在窗口下半部，淡出的切口落在圆底收窄的地方 */
const ROUND_SEAT = 0.76

const clamp = (v: number, a: number, b: number): number => Math.min(b, Math.max(a, v))

/** 四角半径（夹到外框一半以内）；没给 r 时 round = 椭圆（四角都是半宽半高），否则直角 */
function cornersOf(g: FitWindow, round: boolean): [FitCorner, FitCorner, FitCorner, FitCorner] {
  const fix = (c: FitCorner | undefined): FitCorner => ({ rx: clamp(c?.rx ?? 0, 0, g.w / 2), ry: clamp(c?.ry ?? 0, 0, g.h / 2) })
  if (g.r && g.r.length >= 4) return [fix(g.r[0]), fix(g.r[1]), fix(g.r[2]), fix(g.r[3])]
  const c = round ? { rx: g.w / 2, ry: g.h / 2 } : { rx: 0, ry: 0 }
  return [c, c, c, c]
}

/** 这一边是不是平的（直的那一段至少占这条边的三成）：平的边可以让切口贴着它，圆的边只能把切口淡出 */
const flatEdge = (a: FitCorner, b: FitCorner, len: number): boolean => len - a.rx - b.rx >= len * 0.3

/** 点在不在窗口形状里（外框往里缩 m；四角是椭圆弧） */
function insideShape(g: Box, c: readonly FitCorner[], px: number, py: number, m: { l: number; t: number; r: number; b: number }): boolean {
  const x0 = g.x + m.l
  const y0 = g.y + m.t
  const x1 = g.x + g.w - m.r
  const y1 = g.y + g.h - m.b
  if (px < x0 - 0.01 || px > x1 + 0.01 || py < y0 - 0.01 || py > y1 + 0.01) return false
  const arc = (cx: number, cy: number, rx: number, ry: number): boolean => rx <= 0 || ry <= 0 || ((px - cx) / rx) ** 2 + ((py - cy) / ry) ** 2 <= 1.0001
  const k = (r: FitCorner, mx: number, my: number): FitCorner => ({ rx: Math.max(0, r.rx - mx), ry: Math.max(0, r.ry - my) })
  const [tl, tr, br, bl] = [k(c[0] as FitCorner, m.l, m.t), k(c[1] as FitCorner, m.r, m.t), k(c[2] as FitCorner, m.r, m.b), k(c[3] as FitCorner, m.l, m.b)]
  if (px < x0 + tl.rx && py < y0 + tl.ry) return arc(x0 + tl.rx, y0 + tl.ry, tl.rx, tl.ry)
  if (px > x1 - tr.rx && py < y0 + tr.ry) return arc(x1 - tr.rx, y0 + tr.ry, tr.rx, tr.ry)
  if (px > x1 - br.rx && py > y1 - br.ry) return arc(x1 - br.rx, y1 - br.ry, br.rx, br.ry)
  if (px < x0 + bl.rx && py > y1 - bl.ry) return arc(x0 + bl.rx, y1 - bl.ry, bl.rx, bl.ry)
  return true
}

/** 角色轮廓上要落在窗口里的点（源画面 0..1）：有轮廓按每条横条的左右两端，没有就用外框四角 */
function outlinePoints(body: SubjectBody, bw: number, bh: number): Array<[number, number]> {
  const rows = body.rows?.length ? body.rows : null
  if (!rows) {
    const x1 = body.x + bw
    const y1 = body.y + bh
    return [
      [body.x, body.y],
      [x1, body.y],
      [x1, y1],
      [body.x, y1]
    ]
  }
  const out: Array<[number, number]> = []
  const n = rows.length
  rows.forEach((e, i) => {
    if (!e) return
    const v0 = body.y + (bh * i) / n
    const v1 = body.y + (bh * (i + 1)) / n
    out.push([e[0], v0], [e[1], v0], [e[0], v1], [e[1], v1])
  })
  return out.length ? out : outlinePoints({ ...body, rows: undefined }, bw, bh)
}

/**
 * 源画面画到哪里（和各窗口自己的取景函数一样，返回源画面整幅的位置和大小）。
 * - transparent = false（带背景的源画面）：源画面仍要盖满窗口、不露底 —— 装不下时按铺满，角色会大一点；
 * - transparent = true（抠好的透明层）：不用盖满，按窗口形状把整只（连手）装进去：
 *   角色被源画面下边切断的（半身景下面一截）：窗口下边是平的就贴着下边（像站在窗口底边上），
 *   是圆的（圆 / 椭圆 / 胶囊）就放在正中、切口那一截淡出（fadeBottom）；上边同理；
 *   被左右边切断的（竖屏半身垂着的手）不硬撑满，调用方按 bodyCutSides 把那一侧淡出。
 * round = 圆 / 椭圆窗（g 没带四角半径时按它当椭圆）：放正中（方窗放在 53% 高，看着像站着）。
 */
export function bodyFitBox(srcW: number, srcH: number, g: FitWindow, body: SubjectBody, transparent: boolean, zoom = 1, round = false): BodyBox {
  const sw = Math.max(1, srcW)
  const sh = Math.max(1, srcH)
  const bw = clamp(body.w, 0.02, 1)
  const bh = clamp(body.h, 0.02, 1)
  const cutT = body.y <= EDGE
  const cutB = body.y + bh >= 1 - EDGE
  // 特写：身子本身左右出了画，装不进窗口 —— 左右按铺满（被窗口两边切着，像拉近的镜头），不在窗口中间留切口
  const sides = transparent && Boolean(body.clipped) && (body.x <= EDGE || body.x + bw >= 1 - EDGE)
  if (!transparent) {
    let s = Math.min((g.w * BODY_FILL) / (bw * sw), (g.h * BODY_FILL) / (bh * sh))
    s = Math.max(s, g.w / sw, g.h / sh) * clamp(zoom, 0.5, 3)
    const w = sw * s
    const h = sh * s
    const x = clamp(g.x + g.w / 2 - (body.x + bw / 2) * w, g.x + g.w - w, g.x)
    const y = clamp(g.y + g.h * (round ? 0.5 : 0.53) - (body.y + bh / 2) * h, g.y + g.h - h, g.y)
    return { x, y, w, h }
  }
  const c = cornersOf(g, round)
  const shaped = c.some((r) => r.rx > 0.5 && r.ry > 0.5)
  const flatB = flatEdge(c[3], c[2], g.w)
  const flatT = flatEdge(c[0], c[1], g.w)
  // 上下都出画（特写）：上下按铺满，不淡出（淡掉的那一截会露出窗口底色）
  const tall = cutT && cutB
  // 切口贴边（平的那一边）/ 淡出（圆的那一边）
  const pinB = !tall && cutB && flatB
  const pinT = !tall && cutT && flatT
  const fadeB = !tall && cutB && !flatB
  const fadeT = !tall && cutT && !flatT
  // 要落在窗口里的轮廓点；淡出的那一截不算（它本来就淡掉了），贴边的那条边只算到边上
  const vMax = fadeB ? body.y + bh * (1 - CUT_FADE) : 1
  const vMin = fadeT ? body.y + bh * CUT_FADE : 0
  const pts = outlinePoints(body, bw, bh).map(([u, v]) => [u, clamp(v, vMin, vMax)] as [number, number])
  const mg = Math.min(g.w, g.h) * SHAPE_MARGIN
  const margin = { l: mg, r: mg, t: pinT ? 0 : mg, b: pinB ? 0 : mg }
  // 竖直方向放在哪：贴边的贴边；其余让要看得见的那一段（淡出的不算）居中（方窗稍微偏下）
  const visTop = Math.max(body.y, vMin)
  const visBot = Math.min(body.y + bh, vMax)
  const place = (s: number): Box => {
    const w = sw * s
    const h = sh * s
    let x = g.x + g.w / 2 - (body.x + bw / 2) * w
    if (sides) x = clamp(x, g.x + g.w - w, g.x)
    let y: number
    if (tall) y = clamp(g.y + g.h / 2 - (body.y + bh / 2) * h, g.y + g.h - h, g.y)
    else if (pinB) y = g.y + g.h - h
    else if (pinT) y = g.y
    else if (fadeB) y = g.y + g.h * ROUND_SEAT - visBot * h
    else y = g.y + g.h * (round || shaped ? 0.5 : 0.53) - ((visTop + visBot) / 2) * h
    return { x, y, w, h }
  }
  const fits = (s: number): boolean => {
    const b = place(s)
    return pts.every(([u, v]) => insideShape(g, c, b.x + u * b.w, b.y + v * b.h, margin))
  }
  let s = Math.min((g.w * BODY_FILL) / (bw * sw), (g.h * BODY_FILL) / (bh * sh))
  if (!sides && !tall && !fits(s)) {
    // 装得下的最大尺寸（越小越装得下：点都往窗口里的那个定点收）
    let lo = 0
    let hi = s
    for (let i = 0; i < 22; i += 1) {
      const mid = (lo + hi) / 2
      if (fits(mid)) lo = mid
      else hi = mid
    }
    s = Math.max(lo, s * 0.25)
  }
  if (tall) s = Math.max(s, g.h / sh)
  if (sides) s = Math.max(s, g.w / sw)
  s *= clamp(zoom, 0.5, 3)
  const box = place(s)
  const out: BodyBox = { ...box }
  // 贴边的再挡一下：切口那条边不能离开窗口边（放大以后也一样）
  if (pinB) out.y = Math.max(box.y, g.y + g.h - box.h)
  if (pinT) out.y = Math.min(out.y, g.y)
  if (fadeB) out.fadeBottom = bh * CUT_FADE * out.h
  if (fadeT) out.fadeTop = bh * CUT_FADE * out.h
  return out
}

/**
 * 透明层：源画面的左 / 右边落在窗口里面、又正好切着角色（竖屏半身垂着的手伸出了画）——
 * 窗口里会看到一道直直的切口，这两侧画的时候把源画面边缘淡出。box = bodyFitBox 给的位置，g = 窗口。
 */
export function bodyCutSides(box: Box, g: Box, body: SubjectBody): { left: boolean; right: boolean } {
  if (body.clipped) return { left: false, right: false }
  // 离画面边不到一条淡出宽的也算：横屏半身景垂着的手就挨着画面边，指向、摊手时会伸出去一点，窗口里看到半只手被竖着切开
  return {
    left: body.x <= BODY_FEATHER && box.x > g.x + 0.5,
    right: body.x + body.w >= 1 - BODY_FEATHER && box.x + box.w < g.x + g.w - 0.5
  }
}

/**
 * 淡出多宽（占源画面宽的比例）：只淡掉画面边上露出来的那一条手。
 * 竖屏半身时身子最宽处离画面边约 5%（fruitHost.ts 按身宽的 1.12 倍取景），淡出不能比这宽，不然身子两边也跟着变虚
 */
export const BODY_FEATHER = 0.04

type Paintable = { paint: (ctx: CanvasRenderingContext2D, box: Box) => void }

/** 画整只角色时淡出切口用的画布（每帧重用） */
let featherScratch: HTMLCanvasElement | null = null

/**
 * 抠好的角色（透明层）画进窗口：源画面的边在窗口里面、又切着角色时（左右：竖屏半身垂着的手；上下：半身景下面一截放在圆窗正中），
 * 先画到一块小画布上、把那几条边淡出，再贴回来 —— 窗口里不留直直的切口。
 */
export function paintBody(ctx: CanvasRenderingContext2D, src: Paintable, box: BodyBox, sides: { left: boolean; right: boolean }): void {
  const w = Math.ceil(box.w)
  const h = Math.ceil(box.h)
  const fb = Math.min(box.h * 0.5, box.fadeBottom ?? 0)
  const ft = Math.min(box.h * 0.5, box.fadeTop ?? 0)
  if ((!sides.left && !sides.right && fb < 1 && ft < 1) || w < 4 || h < 4 || typeof document === 'undefined') {
    src.paint(ctx, box)
    return
  }
  if (!featherScratch) {
    featherScratch = document.createElement('canvas')
    featherScratch.width = w
    featherScratch.height = h
  } else if (featherScratch.width !== w || featherScratch.height !== h) {
    featherScratch.width = w
    featherScratch.height = h
  }
  const o = featherScratch.getContext('2d')
  if (!o) {
    src.paint(ctx, box)
    return
  }
  o.save()
  o.setTransform(1, 0, 0, 1, 0, 0)
  o.globalCompositeOperation = 'source-over'
  o.globalAlpha = 1
  o.filter = 'none'
  o.clearRect(0, 0, w, h)
  src.paint(o, { x: 0, y: 0, w: box.w, h: box.h })
  o.globalCompositeOperation = 'destination-out'
  /** 从 (x0, y0) 全擦掉渐变到 (x1, y1) 不擦，擦的是 rect 那一块 */
  const fade = (x0: number, y0: number, x1: number, y1: number, rect: Box): void => {
    const gr = o.createLinearGradient(x0, y0, x1, y1)
    gr.addColorStop(0, 'rgba(0,0,0,1)')
    gr.addColorStop(0.35, 'rgba(0,0,0,0.6)')
    gr.addColorStop(0.7, 'rgba(0,0,0,0.18)')
    gr.addColorStop(1, 'rgba(0,0,0,0)')
    o.fillStyle = gr
    o.fillRect(rect.x, rect.y, rect.w, rect.h)
  }
  const fw = Math.max(2, box.w * BODY_FEATHER)
  if (sides.left) fade(0, 0, fw, 0, { x: 0, y: 0, w: fw, h })
  if (sides.right) fade(box.w, 0, box.w - fw, 0, { x: box.w - fw, y: 0, w: fw, h })
  // 上下切口：身子渐渐隐进窗口底下，不像被一刀切掉
  if (fb >= 1) fade(0, box.h, 0, box.h - fb, { x: 0, y: box.h - fb, w, h: fb })
  if (ft >= 1) fade(0, 0, 0, ft, { x: 0, y: 0, w, h: ft })
  o.restore()
  ctx.drawImage(featherScratch, 0, 0, box.w, box.h, box.x, box.y, box.w, box.h)
}
