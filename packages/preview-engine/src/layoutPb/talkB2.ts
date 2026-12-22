/**
 * 「口播出镜」排版 P48–P53（「排版参考1/排版2」后六张）共用的小件：圆角块、斜着画、字幕底、进度条、编号 / 对勾圆、
 * 对话气泡、手写字、贴纸（便签 / 笑脸）、互动按钮、关注胶囊、去色（前后对比）、下半压暗、手绘涂鸦（弯箭头 / 空心闪光 / 描边心 / 折线）、
 * 相纸白边 + 胶带、顺滑手绘线、实心引号、声波、手绘双圈、渐变细线、首尾渐隐的进度环、实心相机 / 播放三角。
 * 版面换算、格子、登记都走 talkKit.ts（talk / bc / bcircle …），这里只放这六页反复用到、talkKit 里没有的画法。
 * 只给 p48–p53 引；改这里只影响这六页。
 *
 * 手写字用随包的龙藏体（KB LongCang，程序启动时和文字遮罩那几款字体一起注册），没注册上就退回楷体。
 */
import { TAU, clamp, heart, rgba, rrSub } from '../stickerPack/kit'
import { type TS, brushBlock, eb, eo, line, strokeIt, textW, trimPath, wave } from './els'
import { cellRad } from './kit'
import { HEI, type BM, type G, type O, type RefCell, ap, bc, cellPath, cellRing, fillIco, outside, pcol, pnum } from './talkKit'

/** 手写字体：龙藏体（随包）→ 霞鹜文楷 → 楷体 */
export const HAND_FONT = '"KB LongCang","LXGW WenKai","KaiTi","STKaiti",serif'
/** 手写字样（龙藏体只有 400，不要更粗，免得浏览器合成加粗糊成一团；要粗一点用 bold 同色描边） */
export const HAND = (size: number, color: string, x: Partial<TS> = {}): TS => ({ size, family: HAND_FONT, weight: 400, color, ...x })

/** 偏方的人像格按人脸取景 */
export const face = (x: Partial<RefCell> = {}): Partial<RefCell> => ({ role: 'face', ring: false, anim: 'none', ...x })
/** 竖长 / 大块的人像格（不按人脸推近） */
export const tall = (x: Partial<RefCell> = {}): Partial<RefCell> => ({ anim: 'none', ...x })
/** 整屏口播 + 上面叠素材格：人物格最后画，按 front 那几格挖洞 */
export const hostUnder = (W: number, H: number, front: number[]) => ({ ...bc(0, 0, W, H, { anim: 'none' }, 'xy', 'lrtb'), front })

/** 圆角块（fill 底色，edge 描边色，ew 描边宽，像素） */
export function block(g: G, x: number, y: number, w: number, h: number, r: number, fill: string | CanvasGradient, edge = '', ew = 0): void {
  if (w <= 0 || h <= 0) return
  const c = g.c
  c.save()
  c.beginPath()
  rrSub(c, x, y, w, h, Math.min(r, w / 2, h / 2))
  c.fillStyle = fill
  c.fill()
  if (edge && ew > 0) {
    c.strokeStyle = edge
    c.lineWidth = ew
    c.stroke()
  }
  c.restore()
}

/** 带落影画（col 落影色；blur / oy 像素） */
export function shade(g: G, col: string, blur: number, oy: number, fn: () => void): void {
  const c = g.c
  c.save()
  c.shadowColor = col
  c.shadowBlur = blur
  c.shadowOffsetY = oy
  fn()
  c.restore()
}

/** 斜着画（以 x, y 为中心转 deg 度；里面按 0, 0 画） */
export function tilt(g: G, x: number, y: number, deg: number, fn: () => void): void {
  const c = g.c
  c.save()
  c.translate(x, y)
  c.rotate((deg * Math.PI) / 180)
  fn()
  c.restore()
}

/** 几行字里最宽那行（像素，不超过 maxW） */
export function widest(g: G, rows: string[], ts: TS): number {
  return Math.max(0, ...rows.map((s) => Math.min(textW(g, s, ts), ts.maxW ?? Number.POSITIVE_INFINITY)))
}

/**
 * 横屏 / 方屏里横跨插缝的条：两头按版面落位会被拉得很长，宽度封顶在原宽 × cap，按两头中点居中。
 * 返回 [左, 宽]（像素）
 */
export function span(B: BM, x0: number, x1: number, cap = 1.3): [number, number] {
  const a = B.x(x0)
  const b = B.x(x1)
  const w = Math.min(b - a, B.d(x1 - x0) * cap)
  return [(a + b) / 2 - w / 2, w]
}

/** 深色半透明字幕底（颜色 / 不透明度可调） */
export const boxFill = (o: O, a: number, col = '#000000'): string => rgba(pcol(o, 'boxCol', '字幕底颜色', col), pnum(o, 'boxA', '字幕底不透明度', a, 0, 1, 0.01))

/** 颜色拆成 #RRGGBB + 不透明度（rgb / rgba 串；别的写法原样返回、不透明度 1） */
export function hexA(col: string): [string, number] {
  const m = /^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*(?:,\s*([\d.]+)\s*)?\)$/i.exec(col.trim())
  if (!m) return [col, 1]
  const hx = (v: string): string => clamp(Math.round(Number(v)), 0, 255).toString(16).padStart(2, '0').toUpperCase()
  return [`#${hx(m[1])}${hx(m[2])}${hx(m[3])}`, m[4] === undefined ? 1 : clamp(Number(m[4]), 0, 1)]
}

/**
 * 颜色参数，默认色可以带透明度：属性面板的取色器只认 #RRGGBB，所以登记成 #RRGGBB，画的时候再乘回默认色的透明度
 * （换了颜色也保持这层透明度）
 */
export function pcolA(o: O, key: string, label: string, def: string): string {
  const [hex, a] = hexA(def)
  const v = pcol(o, key, label, hex)
  return a < 1 ? rgba(v, a) : v
}

/** 素材格描边（白细边 / 浅灰细边）：lw 参考像素；col 可以带透明度（见 pcolA） */
export function frames(o: O, g: G, B: BM, idx: number[], lw = 3, col = '#FFFFFF', glow = 'rgba(0,0,0,0.16)'): void {
  const cc = pcolA(o, 'frameCol', '配图边框颜色', col)
  const k = ap(o, 0, 0.5)
  idx.forEach((i) => cellRing(o, g, i, cc, B.k(lw), k, glow, B.k(6)))
}

/** 下半压暗（参考 y0 起由透明渐到 a，col 色；不透明度可调） */
export function dimBottom(o: O, B: BM, y0: number, a: number, col = '#000000', y1 = -1): void {
  const v = pnum(o, 'dim', '下方压暗', a, 0, 1, 0.01)
  if (v <= 0) return
  const c = o.c
  const top = B.y(y0)
  const bot = y1 < 0 ? o.h : B.y(y1)
  const gr = c.createLinearGradient(0, top, 0, bot)
  gr.addColorStop(0, rgba(col, 0))
  gr.addColorStop(0.55, rgba(col, v * 0.72))
  gr.addColorStop(1, rgba(col, v))
  c.save()
  c.globalAlpha *= clamp(ap(o, 0, 0.6) * 1.4, 0, 1)
  c.fillStyle = gr
  c.fillRect(0, top, o.w, o.h - top)
  c.restore()
}

/** 实心圆（编号 / 图标底）：r 像素；label 用 ts 写在圆心 */
export function disc(g: G, x: number, y: number, r: number, fill: string, label = '', ts?: TS, edge = '', ew = 0): void {
  const c = g.c
  c.save()
  c.beginPath()
  c.arc(x, y, r, 0, TAU)
  c.fillStyle = fill
  c.fill()
  if (edge && ew > 0) {
    c.strokeStyle = edge
    c.lineWidth = ew
    c.stroke()
  }
  c.restore()
  if (label && ts) line(g, label, x, y + r * 0.05, { ...ts, align: 'center', maxW: r * 1.7 })
}

/** 对勾（✓）：中心 x, y、半宽 r 像素，lw 像素 */
export function checkMark(g: G, x: number, y: number, r: number, col: string, lw: number): void {
  const c = g.c
  c.save()
  c.beginPath()
  c.moveTo(x - r * 0.62, y + r * 0.02)
  c.lineTo(x - r * 0.16, y + r * 0.46)
  c.lineTo(x + r * 0.66, y - r * 0.42)
  c.strokeStyle = col
  c.lineWidth = lw
  c.lineCap = 'round'
  c.lineJoin = 'round'
  c.stroke()
  c.restore()
}

/** 对勾圆：实心圆 + 对勾（r 像素） */
export function checkDisc(g: G, x: number, y: number, r: number, fill: string, ink: string, edge = '', ew = 0): void {
  disc(g, x, y, r, fill, '', undefined, edge, ew)
  checkMark(g, x, y, r * 0.62, ink, Math.max(1, r * 0.2))
}

/** 气泡尾巴：从边上 (ax, ay)–(bx, by) 两点收到尖 (tx, ty)（像素） */
export type Tail = [number, number, number, number, number, number]

/** 圆角气泡（+ 可选尾巴）：fill 底色，edge 描边；尾巴和气泡一起填色，描边只描气泡 */
export function bubble(g: G, x: number, y: number, w: number, h: number, r: number, fill: string | CanvasGradient, tail?: Tail, edge = '', ew = 0): void {
  const c = g.c
  c.save()
  c.beginPath()
  rrSub(c, x, y, w, h, Math.min(r, w / 2, h / 2))
  c.fillStyle = fill
  c.fill()
  if (tail) {
    const [ax, ay, bx, by, tx, ty] = tail
    c.beginPath()
    c.moveTo(ax, ay)
    c.quadraticCurveTo((ax + tx) / 2, (ay + ty) / 2 - (ty - ay) * 0.1, tx, ty)
    c.quadraticCurveTo((bx + tx) / 2, (by + ty) / 2, bx, by)
    c.closePath()
    c.fill()
  }
  if (edge && ew > 0) {
    c.beginPath()
    rrSub(c, x, y, w, h, Math.min(r, w / 2, h / 2))
    c.strokeStyle = edge
    c.lineWidth = ew
    c.stroke()
  }
  c.restore()
}

/**
 * 视频进度条：左边圆环把手（kx 圆心）+ 细轨 x0..x1（pct 那段亮、粗一点）+ 右边时间（右对齐到 tx）。像素；
 * pct < 0 = 跟着播放走（缩略图停在 0.25）
 */
export function progress(o: O, g: G, kx: number, x0: number, x1: number, y: number, pct: number, time: string, tx: number, ts: TS, lw: number, k = 1): void {
  if (k <= 0) return
  const c = g.c
  const p = pct >= 0 ? pct : o.thumb ? 0.25 : clamp(o.t / Math.max(0.5, o.d), 0, 1)
  c.save()
  c.globalAlpha *= clamp(k * 1.5, 0, 1)
  c.lineCap = 'round'
  c.strokeStyle = 'rgba(255,255,255,0.32)'
  c.lineWidth = lw
  c.beginPath()
  c.moveTo(x0, y)
  c.lineTo(x1, y)
  c.stroke()
  c.strokeStyle = '#FFFFFF'
  c.lineWidth = lw * 1.4
  c.beginPath()
  c.moveTo(x0, y)
  c.lineTo(x0 + (x1 - x0) * clamp(p, 0, 1) * eo(k), y)
  c.stroke()
  if (kx > 0) {
    c.beginPath()
    c.arc(kx, y, lw * 2.6, 0, TAU)
    c.lineWidth = lw * 1.1
    c.stroke()
    c.beginPath()
    c.arc(kx, y, lw * 0.9, 0, TAU)
    c.fillStyle = '#FFFFFF'
    c.fill()
  }
  c.restore()
  if (time) line(g, time, tx, y + lw * 0.2, { ...ts, align: 'right' }, k)
}

/** 圆形互动按钮（底色圆 + 白实心图标）：r 像素、ir 图标半径（单位） */
export function roundBtn(g: G, x: number, y: number, r: number, fill: string, kind: 'heart' | 'chat' | 'star' | 'share' | 'thumb', ir: number, ink = '#FFFFFF', hole = '#3A4250'): void {
  if (r > 0) disc(g, x, y, r, fill)
  fillIco(g, kind, x, y, ir, ink, hole)
}

/** 关注胶囊「+ 关注」：中心 cx, cy、宽 w、高 h（像素） */
export function followPill(g: G, cx: number, cy: number, w: number, h: number, text: string, fill: string, ts: TS): void {
  shade(g, rgba(fill, 0.45), h * 0.3, h * 0.06, () => block(g, cx - w / 2, cy - h / 2, w, h, h / 2, fill))
  line(g, text, cx, cy + h * 0.02, { ...ts, align: 'center', maxW: w * 0.86 })
}

/** 第 i 格去色（前后对比里「过去」那格）：amt 0..1，用 saturation 混合压掉彩度 */
export function desat(o: O, i: number, amt: number): void {
  if (amt <= 0 || !o.cells[i]) return
  const c = o.c
  c.save()
  c.beginPath()
  cellPath(o, i)
  c.clip()
  c.globalCompositeOperation = 'saturation'
  c.globalAlpha *= clamp(amt, 0, 1)
  c.fillStyle = '#808080'
  c.fillRect(0, 0, o.w, o.h)
  c.restore()
}

/** 笑脸贴纸（黄圆 + 深色描边 + 眼睛嘴）：r 像素 */
export function smiley(g: G, x: number, y: number, r: number, fill = '#FDE543', ink = '#1E1A16'): void {
  const c = g.c
  c.save()
  c.beginPath()
  c.arc(x, y, r, 0, TAU)
  c.fillStyle = fill
  c.fill()
  c.strokeStyle = ink
  c.lineWidth = Math.max(1, r * 0.11)
  c.stroke()
  c.beginPath()
  c.ellipse(x - r * 0.33, y - r * 0.2, r * 0.09, r * 0.15, 0, 0, TAU)
  c.ellipse(x + r * 0.33, y - r * 0.2, r * 0.09, r * 0.15, 0, 0, TAU)
  c.fillStyle = ink
  c.fill()
  c.beginPath()
  c.arc(x, y + r * 0.02, r * 0.52, 0.18 * Math.PI, 0.82 * Math.PI)
  c.lineCap = 'round'
  c.lineWidth = Math.max(1, r * 0.12)
  c.stroke()
  c.restore()
}

/** 便签纸（以 0, 0 为中心，w × h 像素；轻微渐变 + 落影；转角交给外面的 tilt） */
export function paper(g: G, w: number, h: number, fill: string, r = 4): void {
  const c = g.c
  const gr = c.createLinearGradient(0, -h / 2, 0, h / 2)
  gr.addColorStop(0, fill)
  gr.addColorStop(1, rgba(fill, 0.94))
  shade(g, 'rgba(0,0,0,0.22)', Math.max(4, h * 0.08), h * 0.03, () => block(g, -w / 2, -h / 2, w, h, r, gr))
}

/** 斜放的笔刷标签：中心 x, y（像素）、w × h、转 deg 度，字按 ts 写在中间（k 刷开 + 写出来） */
export function brushTag(g: G, x: number, y: number, w: number, h: number, deg: number, col: string, text: string, ts: TS, k = 1, seed = 5): void {
  if (k <= 0) return
  tilt(g, x, y, deg, () => {
    brushBlock(g, -w / 2, -h / 2, w, h, col, eo(k), seed)
    line(g, text, 0, h * 0.03, { ...ts, align: 'center', maxW: w * 0.9 }, k)
  })
}

/** 描边四角闪光 ✧（手绘空心那种，呼吸闪）：r 半高、lw 线宽（像素） */
export function sparkO(g: G, x: number, y: number, r: number, col: string, lw: number, k = 1, off = 0): void {
  if (k <= 0 || r <= 0) return
  const c = g.c
  const R = r * eb(k) * (0.84 + 0.16 * Math.abs(wave(g, 1.6, off)))
  const q = R * 0.2
  c.save()
  c.beginPath()
  c.moveTo(x, y - R)
  c.quadraticCurveTo(x + q, y - q, x + R * 0.78, y)
  c.quadraticCurveTo(x + q, y + q, x, y + R)
  c.quadraticCurveTo(x - q, y + q, x - R * 0.78, y)
  c.quadraticCurveTo(x - q, y - q, x, y - R)
  c.closePath()
  strokeIt(c, col, lw)
  c.restore()
}

/** 描边手绘心 ♡：s 半宽、lw 线宽（像素），转 deg 度并轻轻摆；tall = 竖向拉长倍数（1 = 标准胖心） */
export function heartO(g: G, x: number, y: number, s: number, col: string, lw: number, deg = 0, k = 1, tall = 1.25): void {
  if (k <= 0 || s <= 0) return
  const c = g.c
  const e = eb(k)
  tilt(g, x, y, deg + wave(g, 1.4) * 3, () => {
    c.save()
    c.scale(e, e * tall)
    heart(c, 0, 0, s)
    c.restore()
    strokeIt(c, col, lw)
  })
}

/** 手绘折线小涂鸦（闪电 / 弯弯一笔）：pts 像素点，按 k 一笔画出来 */
export function scribble(g: G, pts: Array<[number, number]>, col: string, lw: number, k = 1): void {
  if (k <= 0 || pts.length < 2) return
  const c = g.c
  const n = pts.length - 1
  const m = clamp(k, 0, 1) * n
  c.save()
  c.beginPath()
  c.moveTo(pts[0][0], pts[0][1])
  for (let i = 1; i <= n; i += 1) {
    const f = Math.min(1, m - (i - 1))
    if (f <= 0) break
    const [ax, ay] = pts[i - 1]
    const [bx, by] = pts[i]
    c.lineTo(ax + (bx - ax) * f, ay + (by - ay) * f)
  }
  strokeIt(c, col, lw)
  c.restore()
}

/**
 * 手绘弯箭头：一笔从 (x0, y0) 弯到 (x1, y1)，起笔平、越往后越陡，箭头在终点。
 * hook > 0 = 起笔前先从左上勾一小笔下来（「↗」前面带个钩，像素）。lw 像素，k 一笔画出来（画完才出箭头）
 */
export function arrowLine(g: G, x0: number, y0: number, x1: number, y1: number, col: string, lw: number, k: number, hook = 0): void {
  if (k <= 0) return
  const pts: Array<[number, number]> = []
  const quad = (ax: number, ay: number, cx: number, cy: number, bx: number, by: number, n: number, last: boolean): void => {
    for (let i = 0; i <= n; i += 1) {
      if (i === n && !last) break
      const s = i / n
      pts.push([(1 - s) * (1 - s) * ax + 2 * (1 - s) * s * cx + s * s * bx, (1 - s) * (1 - s) * ay + 2 * (1 - s) * s * cy + s * s * by])
    }
  }
  if (hook > 0) quad(x0 - hook * 0.8, y0 - hook, x0 - hook * 0.75, y0 + hook * 0.2, x0, y0, 8, false)
  quad(x0, y0, x0 + (x1 - x0) * 0.75, y0 + (y1 - y0) * 0.25, x1, y1, 24, true)
  const m = Math.max(2, Math.round(pts.length * clamp(k, 0, 1)))
  const c = g.c
  c.save()
  c.beginPath()
  pts.slice(0, m).forEach(([px, py], i) => (i ? c.lineTo(px, py) : c.moveTo(px, py)))
  strokeIt(c, col, lw)
  if (m >= pts.length) {
    const [px, py] = pts[pts.length - 1]
    const [qx, qy] = pts[pts.length - 3]
    const a = Math.atan2(py - qy, px - qx)
    const hl = lw * 4.2
    c.beginPath()
    c.moveTo(px - Math.cos(a - 0.55) * hl, py - Math.sin(a - 0.55) * hl)
    c.lineTo(px, py)
    c.lineTo(px - Math.cos(a + 0.55) * hl, py - Math.sin(a + 0.55) * hl)
    strokeIt(c, col, lw)
  }
  c.restore()
}

/** 黑字幕两行居中 / 左对齐用的字样 */
export const SUB = (size: number, color = '#FFFFFF', weight = 600, x: Partial<TS> = {}): TS => HEI(size, color, weight, x)

/** 圆润手写体：霞鹜漫黑（随包，KB Marker）→ 霞鹜文楷 → 楷体（「去不同的地方」这种工整的手写字） */
export const MARK_FONT = '"KB Marker","LXGW WenKai","KaiTi","STKaiti",sans-serif'
export const MARK = (size: number, color: string, x: Partial<TS> = {}): TS => ({ size, family: MARK_FONT, weight: 400, color, ...x })

/**
 * 相纸白边（拍立得）：第 i 格（含旋转）外面一圈纸边，top / side / foot = 上、左右、下边宽（像素）。
 * over 里画：压在格子边上、不盖照片，落影只落在纸外；avoid = 不许压到这几格上（叠在它上面的相纸）
 */
export function matRing(o: O, i: number, top: number, side: number, foot: number, fill: string, k = 1, avoid: number[] = [], shadow = 'rgba(0,0,0,0.32)', blur = 14, dy = 5): void {
  const cl = o.cells[i]
  if (!cl || k <= 0) return
  const c = o.c
  const r = cellRad(o, i)
  const hw = cl.w / 2
  const hh = cl.h / 2
  outside(o, avoid, () => {
    c.save()
    c.globalAlpha *= clamp(k * 1.5, 0, 1)
    c.translate(cl.x + hw, cl.y + hh)
    c.rotate(((cl.rotate ?? 0) * Math.PI) / 180)
    // 先把照片那块挖出去（落影不压到照片上）
    c.beginPath()
    c.rect(-o.w * 2, -o.h * 2, o.w * 4, o.h * 4)
    rrSub(c, -hw, -hh, cl.w, cl.h, r)
    c.clip('evenodd')
    c.shadowColor = shadow
    c.shadowBlur = blur
    c.shadowOffsetY = dy
    c.beginPath()
    rrSub(c, -hw - side, -hh - top, cl.w + side * 2, cl.h + top + foot, Math.max(2, r * 0.5))
    rrSub(c, -hw, -hh, cl.w, cl.h, r)
    c.fillStyle = fill
    c.fill('evenodd')
    c.restore()
  })
}

/** 半透明胶带（两头锯齿）：中心 x, y，w × h 像素，转 deg 度 */
export function tape(g: G, x: number, y: number, w: number, h: number, deg: number, col: string, k = 1): void {
  if (k <= 0) return
  tilt(g, x, y, deg, () => {
    const c = g.c
    const n = 5
    const z = h * 0.14
    c.save()
    c.globalAlpha *= clamp(k * 1.5, 0, 1)
    c.beginPath()
    c.moveTo(-w / 2, -h / 2)
    c.lineTo(w / 2, -h / 2)
    for (let j = 1; j <= n; j += 1) c.lineTo(w / 2 - (j % 2 ? z : 0), -h / 2 + (h * j) / n)
    c.lineTo(-w / 2, h / 2)
    for (let j = n - 1; j >= 1; j -= 1) c.lineTo(-w / 2 + (j % 2 ? z : 0), -h / 2 + (h * j) / n)
    c.closePath()
    c.fillStyle = col
    c.fill()
    c.restore()
  })
}

/** 过 pts 这几个点（像素）的顺滑曲线（Catmull-Rom 加密成折线） */
function smoothPts(pts: Array<[number, number]>, per = 12): Array<[number, number]> {
  const P = (i: number): [number, number] => pts[Math.max(0, Math.min(pts.length - 1, i))]
  const out: Array<[number, number]> = []
  for (let i = 0; i < pts.length - 1; i += 1) {
    const a = P(i - 1)
    const b = P(i)
    const d = P(i + 1)
    const e = P(i + 2)
    for (let s = 0; s < per; s += 1) {
      const t = s / per
      const f = (p0: number, p1: number, p2: number, p3: number): number =>
        0.5 * (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (3 * p1 - p0 - 3 * p2 + p3) * t * t * t)
      out.push([f(a[0], b[0], d[0], e[0]), f(a[1], b[1], d[1], e[1])])
    }
  }
  out.push(P(pts.length - 1))
  return out
}

/** 顺滑手绘线：过 pts（像素），按 k 一笔画出来（dash > 0 = 虚线，像素）；返回笔尖位置 */
export function trail(g: G, pts: Array<[number, number]>, col: string, lw: number, k = 1, dash = 0): [number, number] | null {
  if (k <= 0 || pts.length < 2) return null
  const c = g.c
  c.save()
  if (dash > 0) c.setLineDash([dash, dash * 0.9])
  const tip = trimPath(c, smoothPts(pts), k)
  strokeIt(c, col, lw)
  c.restore()
  return tip
}

/** 箭头尖：终点 (x, y)、来向角 a（弧度），hl 尖长、lw 线宽（像素） */
export function arrowHead(g: G, x: number, y: number, a: number, hl: number, col: string, lw: number): void {
  const c = g.c
  c.beginPath()
  c.moveTo(x - Math.cos(a - 0.55) * hl, y - Math.sin(a - 0.55) * hl)
  c.lineTo(x, y)
  c.lineTo(x - Math.cos(a + 0.55) * hl, y - Math.sin(a + 0.55) * hl)
  strokeIt(c, col, lw)
}

/** 二次曲线箭头：(x0, y0) 经控制点 (cx, cy) 到 (x1, y1)（像素），按 k 画出来、画完出箭头 */
export function arrowQ(g: G, x0: number, y0: number, cx: number, cy: number, x1: number, y1: number, col: string, lw: number, k = 1): void {
  if (k <= 0) return
  const pts: Array<[number, number]> = []
  for (let i = 0; i <= 24; i += 1) {
    const s = i / 24
    pts.push([(1 - s) * (1 - s) * x0 + 2 * (1 - s) * s * cx + s * s * x1, (1 - s) * (1 - s) * y0 + 2 * (1 - s) * s * cy + s * s * y1])
  }
  const c = g.c
  c.save()
  trimPath(c, pts, k)
  strokeIt(c, col, lw)
  if (k >= 1) arrowHead(g, x1, y1, Math.atan2(y1 - cy, x1 - cx), lw * 4.2, col, lw)
  c.restore()
}

/** 渐变细线（引号旁那道绿→黄）：(x0, y0) 到 (x1, y1) 微弯（bend = 弯度，线长比例，正 = 往下鼓），按 k 画出来 */
export function gradLine(g: G, x0: number, y0: number, x1: number, y1: number, c0: string, c1: string, lw: number, k = 1, bend = 0.06): void {
  if (k <= 0) return
  const c = g.c
  const len = Math.hypot(x1 - x0, y1 - y0)
  const nx = len > 0 ? -(y1 - y0) / len : 0
  const ny = len > 0 ? (x1 - x0) / len : 0
  const mx = (x0 + x1) / 2 + nx * len * bend
  const my = (y0 + y1) / 2 + ny * len * bend
  const pts: Array<[number, number]> = []
  for (let i = 0; i <= 20; i += 1) {
    const s = i / 20
    pts.push([(1 - s) * (1 - s) * x0 + 2 * (1 - s) * s * mx + s * s * x1, (1 - s) * (1 - s) * y0 + 2 * (1 - s) * s * my + s * s * y1])
  }
  const gr = c.createLinearGradient(x0, y0, x1, y1)
  gr.addColorStop(0, c0)
  gr.addColorStop(1, c1)
  c.save()
  trimPath(c, pts, k)
  c.lineCap = 'round'
  c.strokeStyle = gr
  c.lineWidth = lw
  c.stroke()
  c.restore()
}

/** 实心引号「“」/「”」（两颗带尾巴的圆点）：s 半宽（像素），open = 前引号；k 弹出来 */
export function quoteMk(g: G, x: number, y: number, s: number, col: string, open = true, k = 1): void {
  if (k <= 0 || s <= 0) return
  tilt(g, x, y, open ? 180 : 0, () => {
    const c = g.c
    const e = eb(k)
    c.save()
    c.scale(e, e)
    c.fillStyle = col
    for (const dx of [-0.52, 0.52]) {
      const cx = dx * s
      c.beginPath()
      c.arc(cx, -s * 0.2, s * 0.4, 0, TAU)
      c.fill()
      c.beginPath()
      c.moveTo(cx + s * 0.4, -s * 0.24)
      c.quadraticCurveTo(cx + s * 0.46, s * 0.55, cx - s * 0.34, s * 0.84)
      c.quadraticCurveTo(cx + s * 0.04, s * 0.46, cx - s * 0.04, s * 0.14)
      c.closePath()
      c.fill()
    }
    c.restore()
  })
}

/** 声波竖条（以 cx 为中、y 为中线）：hs = 各条高、gap 条距、bw 条宽（像素），跟着播放轻轻跳（缩略图静止） */
export function soundWave(g: G, cx: number, y: number, hs: number[], gap: number, bw: number, col: string, k = 1): void {
  if (k <= 0 || !hs.length) return
  const c = g.c
  const x0 = cx - ((hs.length - 1) * gap) / 2
  c.save()
  c.globalAlpha *= clamp(k * 1.5, 0, 1)
  c.strokeStyle = col
  c.lineCap = 'round'
  c.lineWidth = bw
  c.beginPath()
  hs.forEach((h, i) => {
    const v = h * (g.still ? 1 : 0.62 + 0.38 * Math.abs(wave(g, 0.9, i * 0.17))) * eo(k)
    const x = x0 + i * gap
    c.moveTo(x, y - v / 2)
    c.lineTo(x, y + v / 2)
  })
  c.stroke()
  c.restore()
}

/** 手绘双圈（圆形人像外那道铅笔圈）：圆心 x, y、半径 r（像素）；第二圈略偏、不封口，k 画出来 */
export function sketchRing(g: G, x: number, y: number, r: number, col: string, lw: number, k = 1, off = 0.03): void {
  if (k <= 0 || r <= 0) return
  const c = g.c
  const e = clamp(k, 0, 1)
  c.save()
  c.beginPath()
  c.arc(x, y, r, -Math.PI * 0.62, -Math.PI * 0.62 + TAU * e)
  strokeIt(c, col, lw)
  c.beginPath()
  c.ellipse(x + r * off, y - r * off * 0.6, r * (1 + off), r * (1 + off * 0.4), -0.2, Math.PI * 0.1, Math.PI * 0.1 + TAU * 0.86 * e)
  c.globalAlpha *= 0.7
  strokeIt(c, col, lw * 0.7)
  c.restore()
}

/**
 * 首尾渐隐的圆弧（圆形头像外那道进度环）：圆心 x, y、半径 r（像素），a0 → a1（弧度，顺时针），
 * f0 / f1 = 开头 / 结尾渐隐占弧长的比例。环境不支持锥形渐变就画成实色弧
 */
export function arcFade(g: G, x: number, y: number, r: number, a0: number, a1: number, col: string, lw: number, f0 = 0, f1 = 0.3): void {
  if (r <= 0 || lw <= 0 || a1 <= a0) return
  const c = g.c
  const sw = Math.min(TAU, a1 - a0)
  let st: string | CanvasGradient = col
  if (typeof c.createConicGradient === 'function') {
    const fr = sw / TAU
    const gr = c.createConicGradient(a0, x, y)
    gr.addColorStop(0, rgba(col, f0 > 0 ? 0 : 1))
    if (f0 > 0) gr.addColorStop(fr * f0, rgba(col, 1))
    if (f1 > 0) gr.addColorStop(fr * (1 - f1), rgba(col, 1))
    gr.addColorStop(fr, rgba(col, f1 > 0 ? 0 : 1))
    if (fr < 0.999) gr.addColorStop(fr + 0.001, rgba(col, 0))
    st = gr
  }
  c.save()
  c.beginPath()
  c.arc(x, y, r, a0, a0 + sw)
  c.lineCap = 'butt'
  c.strokeStyle = st
  c.lineWidth = lw
  c.stroke()
  c.restore()
}

/** 实心相机（侧边图标）：中心 x, y、半宽 r（像素），hole = 镜头那圈挖空的颜色（= 底色） */
export function camIco(g: G, x: number, y: number, r: number, col: string, hole: string): void {
  if (r <= 0) return
  const c = g.c
  c.save()
  c.fillStyle = col
  c.beginPath()
  rrSub(c, x - r, y - r * 0.56, r * 2, r * 1.42, r * 0.24)
  c.fill()
  c.beginPath()
  c.moveTo(x - r * 0.46, y - r * 0.5)
  c.lineTo(x - r * 0.28, y - r * 0.86)
  c.lineTo(x + r * 0.28, y - r * 0.86)
  c.lineTo(x + r * 0.46, y - r * 0.5)
  c.closePath()
  c.fill()
  c.beginPath()
  c.arc(x, y + r * 0.15, r * 0.48, 0, TAU)
  c.fillStyle = hole
  c.fill()
  c.beginPath()
  c.arc(x, y + r * 0.15, r * 0.27, 0, TAU)
  c.fillStyle = col
  c.fill()
  c.restore()
}

/** 实心播放三角（圆角）：中心 x, y、半高 r（像素） */
export function playTri(g: G, x: number, y: number, r: number, col: string): void {
  if (r <= 0) return
  const c = g.c
  c.save()
  c.beginPath()
  c.moveTo(x - r * 0.62, y - r)
  c.lineTo(x + r * 0.95, y)
  c.lineTo(x - r * 0.62, y + r)
  c.closePath()
  c.lineJoin = 'round'
  c.lineWidth = r * 0.3
  c.strokeStyle = col
  c.fillStyle = col
  c.fill()
  c.stroke()
  c.restore()
}
