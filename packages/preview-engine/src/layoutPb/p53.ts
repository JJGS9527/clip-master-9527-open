/**
 * 排版 · 口播出镜 P53（「排版参考1/排版2/短视频口播模板设计合集-2.png」：16 款口播布局——纯口播双行字幕 + 进度条、
 * 整屏口播 + 右列三图 + 头像字卡、上下分区（今日分享标签 + 素材字幕）、右列三图 + 引号金句卡、四宫格 + 深蓝字卡 + 进度条、
 * 左右对照（现在 / 过去按钮）、黄笔刷重点 + 编号清单、问答对话（毛玻璃底 + 头像气泡 + 提问框）、步骤条（编号圆 + 磨砂胶囊 + 手写 + 黄箭头）、
 * 画中画小窗 + 定位字卡、逐字弹出的大标题、右列竖排三图 + 手写提问 + 定位针、贴纸装饰（超推荐 + 点赞手 + 爱心 + 闪光）、
 * 右侧主题卡 + 深色字卡、背景虚化 + 话筒字卡、结尾手写 + 关注按钮 + 互动栏）。
 * 图集每张卡上面的「N. 标题」+ 一行说明、卡外那道圆角细框是图集自己的，不画；参考 01 进度条右边的「00:32」时长不画（只留进度条）。
 *
 * 版面：每格放大 2 倍（_tmp_pb/p53/cNN.png，kb48/boxes48.json 量的框），量法见 talkKit.ts。
 * 这 16 张都比 9:16 宽：9:16 下按宽撑满，多出来的高按 gy 插缝（后两排插得多，元件分别贴住上下两头）；横屏 / 方屏是居中一栏，按 fx 横向拉开一点。
 * 整屏口播上叠配图 / 头像的人物格写 front 挖洞（hostUnder）；头像 = 上层轨道素材格（没放素材时是人形占位）。
 * 毛玻璃（04 / 08 / 12）和背景虚化（15）读画布像素（blurBack / 径向虚化），拿不到像素时只剩那层底色。
 */
import { TAU, clamp, heart, rgba, rrSub, spark } from '../stickerPack/kit'
import { type TS, brushBlock, eb, eo, line, richSegs, swash, textW } from './els'
import {
  HEI,
  type BM,
  type G,
  type Glyph,
  type O,
  ap,
  bc,
  bcircle,
  blurBack,
  bob,
  burst,
  cellBox,
  cellPath,
  cellRing,
  fillIco,
  glyph,
  host,
  lightBg,
  listOf,
  mod,
  outside,
  pcol,
  pnum,
  pop,
  rise,
  slideIn,
  slot,
  talk,
  withK
} from './talkKit'
import {
  MARK,
  arrowHead,
  arrowQ,
  block,
  boxFill,
  bubble,
  dimBottom,
  disc,
  face,
  followPill,
  frames,
  hostUnder,
  progress,
  quoteMk,
  scribble,
  shade,
  span,
  sparkO,
  tall,
  tilt,
  trail,
  widest
} from './talkB2'

/** 字：深藏青 */
const NAVY = '#1C2B4F'
/** 抖音美好体（随包）→ 思源黑体 Heavy：大标题 / 贴纸字 */
const DY_FONT = '"KB Douyin","KB Heavy SC","Microsoft YaHei",sans-serif'
const DY = (size: number, color: string, x: Partial<TS> = {}): TS => ({ size, family: DY_FONT, weight: 700, color, ...x })

/** 参考坐标点 → 画面像素 */
const P = (B: BM, pts: Array<[number, number]>): Array<[number, number]> => pts.map(([x, y]): [number, number] => [B.x(x), B.y(y)])

/** 白底圆角卡（淡落影）：x, y, w, h, r 像素 */
function whiteCard(g: G, x: number, y: number, w: number, h: number, r: number, fill = 'rgba(255,255,255,0.97)', sh = 'rgba(20,40,80,0.18)'): void {
  shade(g, sh, r * 0.8, r * 0.18, () => block(g, x, y, w, h, r, fill))
}

/** 两行字（左对齐，中线 ys 参考坐标），第二行晚一点写出来 */
function twoRows(g: G, B: BM, rows: string[], x: number, ys: [number, number], ts: TS, k: number): void {
  line(g, rows[0] ?? '', x, B.y(ys[0]), ts, k)
  line(g, rows[1] ?? '', x, B.y(ys[1]), ts, clamp(k * 1.5 - 0.4, 0, 1))
}

/**
 * 毛玻璃块：圆角框里的画面糊开 + 一层 tint 色（a 不透明度），avoid 这几格（框里的素材格）不糊；edge 描一圈细边。
 * x, y, w, h, r、ew 像素；amt 模糊半径（短边 %）。over 里最先调（读的是已经画好的画面）
 */
function glass(o: O, g: G, x: number, y: number, w: number, h: number, r: number, avoid: number[], amt: number, tint: string, a: number, edge = '', ew = 0): void {
  if (w <= 0 || h <= 0) return
  const rr = Math.min(r, w / 2, h / 2)
  blurBack(
    o,
    (c) => {
      c.rect(-1, -1, o.w + 2, o.h + 2)
      rrSub(c, x, y, w, h, rr)
      avoid.forEach((i) => cellPath(o, i))
    },
    amt,
    a,
    tint
  )
  if (edge && ew > 0) block(g, x, y, w, h, rr, 'rgba(0,0,0,0)', edge, ew)
}

/** 径向虚化用的离屏画布（尺寸变了才重建） */
let focusCv: HTMLCanvasElement | null = null
function focusPlate(w: number, h: number): CanvasRenderingContext2D | null {
  if (typeof document === 'undefined') return null
  if (!focusCv) focusCv = document.createElement('canvas')
  const W = Math.max(2, Math.ceil(w))
  const H = Math.max(2, Math.ceil(h))
  if (focusCv.width !== W || focusCv.height !== H) {
    focusCv.width = W
    focusCv.height = H
  }
  const x = focusCv.getContext('2d')
  if (!x) return null
  x.setTransform(1, 0, 0, 1, 0, 0)
  x.globalCompositeOperation = 'source-over'
  x.globalAlpha = 1
  x.filter = 'none'
  x.clearRect(0, 0, W, H)
  return x
}

/**
 * 径向虚化（15「背景虚化」）：画面缩到 1/4 模糊一遍，按椭圆渐变留出中间（r0 以内全清楚、r1 以外全虚，竖向拉长 sy 倍）再贴回来。
 * cx, cy 清楚的中心、r0 / r1 横向半径（像素），amt 模糊半径（短边 %）。拿不到画布像素 / 画布带旋转就不虚
 */
function focusBlur(o: O, cx: number, cy: number, r0: number, r1: number, sy: number, amt: number): void {
  if (amt <= 0.01) return
  const c = o.c
  const m = c.getTransform()
  if (Math.abs(m.b) > 1e-6 || Math.abs(m.c) > 1e-6) return
  const q = 4
  const W = o.w / q
  const H = o.h / q
  const b = focusPlate(W, H)
  if (!b) return
  const px = (amt * Math.min(W, H)) / 100
  const pad = px * 2
  b.filter = `blur(${px.toFixed(2)}px)`
  try {
    b.drawImage(c.canvas as CanvasImageSource, m.e, m.f, o.w * m.a, o.h * m.d, -pad, -pad, W + pad * 2, H + pad * 2)
  } catch {
    return
  }
  b.filter = 'none'
  // 中间挖掉（destination-in：留下的不透明度 = 渐变）
  b.globalCompositeOperation = 'destination-in'
  b.save()
  b.translate(cx / q, cy / q)
  b.scale(1, sy)
  const gr = b.createRadialGradient(0, 0, r0 / q, 0, 0, Math.max(r0 + 1, r1) / q)
  gr.addColorStop(0, 'rgba(0,0,0,0)')
  gr.addColorStop(0.55, 'rgba(0,0,0,0.6)')
  gr.addColorStop(1, 'rgba(0,0,0,1)')
  b.fillStyle = gr
  b.fillRect(-W * 2, -H * 2, W * 4, H * 4)
  b.restore()
  b.globalCompositeOperation = 'source-over'
  c.save()
  c.imageSmoothingEnabled = true
  c.drawImage(b.canvas, 0, 0, b.canvas.width, b.canvas.height, 0, 0, o.w, o.h)
  c.restore()
}

/**
 * 逐字弹出的一行（以 x, y 为中心、转 deg 度）：每个字从小弹到 1 + 淡入，前后错开；出场后字字轻轻起伏（缩略图静止）。
 * `*段*` 用 ts.accent 色、按 ts.hiK 放大（「5个旅行地」的 5）；超过 ts.maxW 整行等比收小
 */
function popLine(g: G, s: string, x: number, y: number, deg: number, ts: TS, k: number): void {
  if (!s || k <= 0) return
  const chars: Array<{ ch: string; size: number; hi: boolean }> = []
  for (const sg of richSegs(s)) for (const ch of sg.s) chars.push({ ch, size: sg.hi ? ts.size * (ts.hiK ?? 1) : ts.size, hi: sg.hi })
  const base: TS = { ...ts, hiK: undefined, maxW: undefined, align: 'center' }
  const ws = chars.map((q) => textW(g, q.ch, base, q.size))
  const total = ws.reduce((a, b) => a + b, 0)
  const f = ts.maxW && total > ts.maxW ? ts.maxW / total : 1
  const n = chars.length
  const S = ts.size * g.u
  const c = g.c
  tilt(g, x, y, deg, () => {
    let cx = (-total * f) / 2
    chars.forEach((q, i) => {
      const w = ws[i] * f
      const ki = clamp(k * (n * 0.3 + 1) - i * 0.3, 0, 1)
      if (ki > 0) {
        const e = eb(ki) * f
        const lift = g.still ? 0 : Math.sin(g.t * 3.2 - i * 0.6) * S * 0.035 * ki
        c.save()
        c.translate(cx + w / 2, (1 - eo(ki)) * -S * 0.5 + lift)
        c.scale(e, e)
        c.globalAlpha *= clamp(ki * 2, 0, 1)
        line(g, q.ch, 0, 0, { ...base, size: q.size, color: q.hi ? (ts.accent ?? ts.color) : ts.color })
        c.restore()
      }
      cx += w
    })
  })
}

/** 小熊脸（白剪影 + 底色挖出眼睛鼻子，回答气泡角上那枚）：中心 x, y、半径 r（像素） */
function bear(g: G, x: number, y: number, r: number, col: string, hole: string): void {
  const c = g.c
  c.save()
  c.fillStyle = col
  for (const dx of [-0.72, 0.72]) {
    c.beginPath()
    c.arc(x + dx * r, y - r * 0.72, r * 0.38, 0, TAU)
    c.fill()
  }
  c.beginPath()
  c.arc(x, y, r, 0, TAU)
  c.fill()
  c.fillStyle = hole
  for (const dx of [-0.36, 0.36]) {
    c.beginPath()
    c.arc(x + dx * r, y - r * 0.12, r * 0.12, 0, TAU)
    c.fill()
  }
  c.beginPath()
  c.ellipse(x, y + r * 0.3, r * 0.2, r * 0.14, 0, 0, TAU)
  c.fill()
  c.restore()
}

/** 实心话筒（圆角话筒头 + U 形支架 + 底座）：中心 x, y、半高 R（像素） */
function micIco(g: G, x: number, y: number, R: number, col: string): void {
  const c = g.c
  c.save()
  c.translate(x, y)
  c.fillStyle = col
  c.beginPath()
  rrSub(c, -R * 0.32, -R, R * 0.64, R * 1.2, R * 0.32)
  c.fill()
  c.beginPath()
  c.moveTo(-R * 0.6, -R * 0.12)
  c.quadraticCurveTo(-R * 0.6, R * 0.58, 0, R * 0.58)
  c.quadraticCurveTo(R * 0.6, R * 0.58, R * 0.6, -R * 0.12)
  c.moveTo(0, R * 0.58)
  c.lineTo(0, R * 0.9)
  c.moveTo(-R * 0.34, R * 0.92)
  c.lineTo(R * 0.34, R * 0.92)
  c.strokeStyle = col
  c.lineWidth = R * 0.17
  c.lineCap = 'round'
  c.stroke()
  c.restore()
}

/** 点赞手轮廓（和 talkKit 实心点赞手同一条路径），以 0, 0 为中心、R 像素，只加子路径 */
function thumbSub(c: CanvasRenderingContext2D, R: number): void {
  rrSub(c, -R * 0.95, -R * 0.12, R * 0.36, R * 0.98, R * 0.08)
  c.moveTo(-R * 0.5, -R * 0.12)
  c.lineTo(-R * 0.08, -R * 0.92)
  c.quadraticCurveTo(R * 0.26, -R * 0.98, R * 0.14, -R * 0.42)
  c.lineTo(R * 0.06, -R * 0.2)
  c.lineTo(R * 0.74, -R * 0.2)
  c.quadraticCurveTo(R * 1.04, -R * 0.14, R * 0.92, R * 0.16)
  c.lineTo(R * 0.72, R * 0.74)
  c.quadraticCurveTo(R * 0.64, R * 0.86, R * 0.46, R * 0.86)
  c.lineTo(-R * 0.5, R * 0.86)
  c.closePath()
}

/** 点赞手贴纸（白底 + 黑描边 + 外圈白边 + 两道指缝）：以 0, 0 为中心、R 像素 */
function thumbSticker(c: CanvasRenderingContext2D, R: number, ink: string): void {
  c.save()
  c.lineJoin = 'round'
  c.lineCap = 'round'
  c.beginPath()
  thumbSub(c, R)
  c.shadowColor = 'rgba(0,0,0,0.25)'
  c.shadowBlur = R * 0.3
  c.shadowOffsetY = R * 0.06
  c.strokeStyle = '#FFFFFF'
  c.lineWidth = R * 0.42
  c.stroke()
  c.shadowColor = 'rgba(0,0,0,0)'
  c.fillStyle = '#FFFFFF'
  c.fill()
  c.strokeStyle = ink
  c.lineWidth = R * 0.15
  c.stroke()
  c.beginPath()
  c.moveTo(R * 0.88, R * 0.18)
  c.lineTo(R * 0.42, R * 0.18)
  c.moveTo(R * 0.8, R * 0.48)
  c.lineTo(R * 0.4, R * 0.48)
  c.lineWidth = R * 0.11
  c.stroke()
  c.restore()
}

// ═══════════════════════════════════════════════════════════════════
// 01 纯口播 · 简洁字幕：整屏口播 + 底部黑色半透明两行字幕框 + 进度条（圆环把手，跟着播放走；参考的时长字不画）（c01，432 × 722）
// ═══════════════════════════════════════════════════════════════════

talk({
  id: 'p53-pure-caption',
  name: '纯口播·底部双行字幕·进度条',
  board: { W: 432, H: 722, gy: [[0, 1], [520, 2.4], [722, 0.4]], fx: 1.1 },
  texts: [
    ['l1', '字幕第一行', '今天想和大家分享'],
    ['l2', '字幕第二行', '一个我最近发现的好方法']
  ],
  cells: [host()],
  over: (o, t, g, B) => {
    mod(o, 'cap', '字幕框', () => {
      const rows = [t('l1'), t('l2')].filter(Boolean)
      if (!rows.length) return
      const [x0, w] = span(B, 31, 399, 1.15)
      const two = rows.length > 1
      const y0 = B.y(two ? 547 : 589)
      const ts = HEI(B.k(29), pcol(o, 'ink', '字色', '#FFFFFF'), 600, { align: 'left', maxW: w - B.d(42) })
      rise(g, ap(o, 0.1, 0.55), B.d(16), () => {
        block(g, x0, y0, w, B.d(two ? 108 : 66), B.d(14), boxFill(o, 0.68, '#141416'))
        rows.forEach((s, i) => line(g, s, x0 + B.d(21), y0 + B.d(two ? 36 + i * 41 : 33), ts))
      })
    })
    mod(o, 'bar', '进度条', () => {
      const [x0, w] = span(B, 22, 405, 1.15)
      progress(o, g, x0 + B.d(7), x0 + B.d(31), x0 + w, B.y(690.5), -1, '', 0, HEI(B.k(20), '#FFFFFF', 500), B.d(3.2), ap(o, 0.2, 0.6))
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 02 人物 + 素材插入：整屏口播 + 右列三张白边配图 + 底部白字卡（左上小圆头像蓝环 + 两行深蓝字）（c02，424 × 718）
// ═══════════════════════════════════════════════════════════════════

talk({
  id: 'p53-side-photos',
  name: '整屏口播·右列三图·头像字卡',
  board: { W: 424, H: 718, gy: [[0, 0.4], [172.5, 0.8], [331.5, 0.8], [530, 1.2], [718, 0.4]], fx: 1.12 },
  texts: [
    ['l1', '字卡第一行', '这个地方真的太美了'],
    ['l2', '字卡第二行', '一定要去看看！']
  ],
  rounds: [['roundSub', '配图圆角', 2.6]],
  // 第 1–3 格 = 右列配图，第 4 格 = 小头像（素材格，没放素材是人形占位）
  cells: [
    hostUnder(424, 718, [1, 2, 3, 4]),
    bc(273, 15, 138, 152, { roundKey: 'roundSub' }),
    bc(273, 178, 138, 148, { roundKey: 'roundSub' }),
    bc(273, 337, 138, 173, { roundKey: 'roundSub' }),
    bcircle(50.5, 581.5, 42, { anim: 'fade' })
  ],
  under: (o, _B, g) => {
    const icons: Glyph[] = ['mountain', 'cup', 'home']
    icons.forEach((ic, j) => slot(o, g, j + 1, false, ic))
    slot(o, g, 4, false, 'user')
  },
  over: (o, t, g, B) => {
    frames(o, g, B, [1, 2, 3], 3, '#FFFFFF', 'rgba(0,0,0,0.22)')
    mod(o, 'note', '头像字卡', () => {
      const k = ap(o, 0.25, 0.55)
      if (k <= 0) return
      const [x0, w] = span(B, 22, 383, 1.15)
      const y0 = B.y(547)
      // 卡片绕开小头像画（头像是素材格，压在卡片上）
      outside(o, [4], () => rise(g, k, B.d(14), () => whiteCard(g, x0, y0, w, B.y(683) - y0, B.d(18))))
      cellRing(o, g, 4, '#FFFFFF', B.k(2), k)
      cellRing(o, g, 4, pcol(o, 'ringCol', '头像环颜色', '#4FA0EE'), B.k(2.6), k, '', 0, B.d(2.2))
      const ts = HEI(B.k(29), pcol(o, 'ink', '字色', NAVY), 700, { align: 'left', maxW: w - B.d(82) })
      rise(g, k, B.d(14), () => twoRows(g, B, [t('l1'), t('l2')], x0 + B.d(66), [594.5, 640], ts, k))
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 03 上下分区：上半口播（左上蓝色「今日分享」气泡标签）+ 下半素材（白细边，下半压深色渐变 + 一行白字幕）（c03，414 × 716）
// ═══════════════════════════════════════════════════════════════════

talk({
  id: 'p53-split-share',
  name: '上下分区·今日分享标签·素材字幕',
  board: { W: 414, H: 716, gy: [[396.5, 1]], fx: 1.1 },
  texts: [
    ['tag', '标签', '今日分享'],
    ['cap', '素材字幕', '这座海边小镇真的很治愈']
  ],
  rounds: [['roundSub', '素材圆角', 3]],
  cells: [hostUnder(414, 716, [1]), bc(4, 399, 405, 312, { roundKey: 'roundSub' }, 'x')],
  under: (o, _B, g) => slot(o, g, 1, false, 'waves'),
  over: (o, t, g, B) => {
    frames(o, g, B, [1], 3, 'rgba(255,255,255,0.92)', 'rgba(0,0,0,0.2)')
    mod(o, 'tag', '今日分享', () => {
      const s = t('tag')
      const k = ap(o, 0.1, 0.45)
      if (!s || k <= 0) return
      const ts = HEI(B.k(26), '#FFFFFF', 800, { align: 'center', maxW: B.d(200) })
      const w = Math.max(B.d(125), widest(g, [s], ts) + B.d(46))
      const h = B.d(47)
      const x = B.x(23)
      const y = B.y(27)
      pop(g, k, x + w * 0.2, y + h, () => {
        const gr = o.c.createLinearGradient(x, 0, x + w, 0)
        gr.addColorStop(0, pcol(o, 'tagCol', '标签颜色', '#6CB2F8'))
        gr.addColorStop(1, '#3F84D6')
        // 气泡尾巴在左下角往下指
        shade(g, 'rgba(30,90,180,0.35)', B.d(8), B.d(2), () => bubble(g, x, y, w, h, B.d(15), gr, [x + B.d(12), y + h - B.d(2), x + B.d(28), y + h - B.d(2), x + B.d(10), y + h + B.d(10)]))
        line(g, s, x + w / 2, y + h / 2 + B.d(1), ts)
      })
    })
    mod(o, 'cap', '素材字幕', () => {
      const q = cellBox(o, 1)
      const s = t('cap')
      const k = ap(o, 0.35, 0.55)
      if (!q || !s || k <= 0) return
      const c = o.c
      // 素材下半压一层深色渐变（字压在上面看得清）
      const col = pcol(o, 'shadeCol', '压暗颜色', '#04202C')
      const y0 = q[1] + q[3] * 0.5
      c.save()
      c.beginPath()
      cellPath(o, 1)
      c.clip()
      const gr = c.createLinearGradient(0, y0, 0, q[1] + q[3])
      gr.addColorStop(0, rgba(col, 0))
      gr.addColorStop(1, rgba(col, 0.82 * clamp(k * 1.5, 0, 1)))
      c.fillStyle = gr
      c.fillRect(q[0], y0, q[2], q[1] + q[3] - y0)
      c.restore()
      const ts = HEI(B.k(28), pcol(o, 'ink', '字色', '#FFFFFF'), 700, { align: 'center', maxW: q[2] - B.d(40), shadow: 'rgba(0,0,0,0.4)' })
      rise(g, k, B.d(12), () => line(g, s, q[0] + q[2] / 2, B.y(649), ts))
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 04 左右对比：整屏口播 + 右列深色毛玻璃竖条（三张白边配图）+ 底部白色金句卡（蓝色前后引号 + 两行深蓝字）（c04，426 × 716）
// ═══════════════════════════════════════════════════════════════════

talk({
  id: 'p53-photo-quote',
  name: '整屏口播·右列三图·引号金句卡',
  board: { W: 426, H: 716, gy: [[0, 0.4], [174, 0.8], [352, 0.8], [514.5, 1.2], [716, 0.4]], fx: 1.1 },
  texts: [
    ['q1', '金句第一行', '旅行不只是看风景'],
    ['q2', '金句第二行', '更是遇见不同的自己']
  ],
  rounds: [['roundSub', '配图圆角', 2.6]],
  cells: [
    hostUnder(426, 716, [1, 2, 3]),
    bc(266, 12, 150, 157, { roundKey: 'roundSub' }),
    bc(266, 179, 150, 168, { roundKey: 'roundSub' }),
    bc(266, 357, 150, 157, { roundKey: 'roundSub' })
  ],
  under: (o, _B, g) => {
    const icons: Glyph[] = ['waves', 'home', 'food']
    icons.forEach((ic, j) => slot(o, g, j + 1, false, ic))
  },
  over: (o, t, g, B) => {
    mod(o, 'panel', '右列毛玻璃', () => {
      const k = ap(o, 0, 0.5)
      if (k <= 0) return
      const x = B.x(255)
      const y = B.y(4)
      glass(o, g, x, y, B.x(422) - x, B.y(712) - y, B.d(14), [1, 2, 3], 2.6 * k, pcol(o, 'panelCol', '竖条颜色', '#283A5E'), 0.5 * k, 'rgba(255,255,255,0.5)', Math.max(1, B.d(1.5)))
    })
    frames(o, g, B, [1, 2, 3], 3, '#FFFFFF', 'rgba(0,0,0,0.25)')
    mod(o, 'quote', '金句卡', () => {
      const k = ap(o, 0.3, 0.6)
      if (k <= 0) return
      const [x0, w] = span(B, 22, 407, 1.15)
      const y0 = B.y(515)
      const blue = pcol(o, 'quoteCol', '引号颜色', '#43A2FE')
      const ts = HEI(B.k(29), pcol(o, 'ink', '字色', NAVY), 600, { align: 'left', maxW: w - B.d(80) })
      rise(g, k, B.d(16), () => {
        whiteCard(g, x0, y0, w, B.y(685) - y0, B.d(18), 'rgba(255,255,255,0.97)', 'rgba(10,20,40,0.28)')
        quoteMk(g, x0 + B.d(33), B.y(545), B.d(13.7), blue, true, ap(o, 0.45, 0.4))
        twoRows(g, B, [t('q1'), t('q2')], x0 + B.d(50), [576.5, 620.5], ts, k)
        quoteMk(g, x0 + w - B.d(37.5), B.y(656), B.d(13.7), blue, false, ap(o, 0.85, 0.4))
      })
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 05 多画面并列：浅底 + 2 × 2 四格（左上口播 + 三张配图）+ 下面深蓝字卡（两行白字 + 黄色小太阳慢慢转 + 进度条）（c05，430 × 724）
// ═══════════════════════════════════════════════════════════════════

talk({
  id: 'p53-grid-panel',
  name: '四宫格·深蓝字卡·进度条',
  board: { W: 430, H: 724, gy: [[170, 1], [445, 0.6]], fx: 1.1 },
  texts: [
    ['l1', '第一行', '生活中有很多值得'],
    ['l2', '第二行', '我们去发现的美好']
  ],
  rounds: [['roundSub', '格子圆角', 2.2]],
  cells: [
    bc(3, 5, 214, 328, face({ roundKey: 'roundSub' }), 'xy'),
    bc(222, 5, 202, 328, { roundKey: 'roundSub' }, 'xy'),
    bc(3, 338, 214, 216, { roundKey: 'roundSub' }, 'xy'),
    bc(222, 338, 202, 216, { roundKey: 'roundSub' }, 'xy')
  ],
  under: (o, B, g) => {
    lightBg(o, B, [[215, 360, 300, 0.5]], '#F4F6F9', '#EDF1F6')
    const icons: Glyph[] = ['mountain', 'home', 'food']
    icons.forEach((ic, j) => slot(o, g, j + 1, false, ic))
  },
  over: (o, t, g, B) => {
    mod(o, 'panel', '深蓝字卡', () => {
      const k = ap(o, 0.2, 0.55)
      if (k <= 0) return
      const x0 = B.x(3)
      const w = B.x(424) - x0
      const y0 = B.y(559)
      const h = B.y(717) - y0
      const ts = HEI(B.k(29), pcol(o, 'ink', '字色', '#FFFFFF'), 700, { align: 'left', maxW: B.x(330) - B.x(46) })
      const px0 = B.x(32)
      const y = B.y(709)
      // 字卡、字、进度条一起浮上来
      rise(g, k, B.d(16), () => {
        const gr = o.c.createLinearGradient(0, y0, 0, y0 + h)
        gr.addColorStop(0, pcol(o, 'panelCol', '字卡颜色', '#1B2B3F'))
        gr.addColorStop(1, '#203247')
        block(g, x0, y0, w, h, B.d(14), gr)
        twoRows(g, B, [t('l1'), t('l2')], B.x(46), [614, 658], ts, k)
        progress(o, g, -1, px0, B.x(395), y, -1, '', 0, HEI(B.k(18), '#FFFFFF', 500), B.d(3.2), k)
        disc(g, px0, y, B.d(6.5), pcol(o, 'knobCol', '进度点颜色', '#8CCBFF'))
      })
      // 小太阳：弹出来以后慢慢转
      const sx = B.x(367)
      const sy = B.y(622)
      pop(g, ap(o, 0.5, 0.45), sx, sy, () => tilt(g, sx, sy, g.still ? 0 : o.t * 24, () => glyph(g, 'sun', 0, 0, B.k(20), pcol(o, 'sunCol', '太阳颜色', '#F2C94C'), { lw: B.k(2.6) })))
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 06 左右对照：浅底 + 左竖人像（口播）+ 右竖配图 + 下面一深一浅两颗按钮（「现在 » 过去」，中间双箭头轮流亮）+ 各一行说明（c06，426 × 722）
// ═══════════════════════════════════════════════════════════════════

talk({
  id: 'p53-now-then',
  name: '左右对照·现在过去按钮',
  board: { W: 426, H: 722, gy: [[255, 1]], fx: 1.12 },
  texts: [
    ['l', '左按钮', '现在'],
    ['r', '右按钮', '过去'],
    ['ls', '左说明', '更好的生活'],
    ['rs', '右说明', '更努力的自己']
  ],
  rounds: [['roundSub', '格子圆角', 2.2]],
  cells: [bc(4, 5, 247, 506, tall({ roundKey: 'roundSub' }), 'xy'), bc(256, 5, 166, 506, { roundKey: 'roundSub' }, 'xy')],
  under: (o, B, g) => {
    lightBg(o, B, [[210, 640, 300, 0.6]], '#F2F6FC', '#E8F0FB')
    slot(o, g, 1, false, 'home')
  },
  over: (o, t, g, B) => {
    const ink = pcol(o, 'ink', '字色', NAVY)
    mod(o, 'btns', '对照按钮', () => {
      const btn = (cx: number, s: string, dark: boolean, k: number): void => {
        if (!s || k <= 0) return
        const ts = HEI(B.k(30), dark ? '#FFFFFF' : ink, 700, { align: 'center', maxW: B.d(150) })
        const w = Math.max(B.d(138), widest(g, [s], ts) + B.d(50))
        const h = B.d(67)
        const x = B.x(cx)
        const y = B.y(581.5)
        pop(g, k, x, y, () => {
          if (dark) shade(g, 'rgba(20,40,80,0.3)', B.d(10), B.d(3), () => block(g, x - w / 2, y - h / 2, w, h, B.d(12), pcol(o, 'lCol', '左按钮颜色', '#182E48')))
          else block(g, x - w / 2, y - h / 2, w, h, B.d(12), pcol(o, 'rCol', '右按钮颜色', '#F3F7FD'), 'rgba(176,200,236,0.9)', Math.max(1, B.d(2)))
          line(g, s, x, y + B.d(1), ts)
        })
      }
      btn(98.5, t('l'), true, ap(o, 0.2, 0.45))
      btn(320, t('r'), false, ap(o, 0.35, 0.45))
    })
    mod(o, 'arrow', '中间双箭头', () => {
      const k = ap(o, 0.3, 0.4)
      if (k <= 0) return
      const c = o.c
      const x = B.x(209)
      const y = B.y(584)
      const hw = B.d(4.5)
      const hh = B.d(9)
      c.save()
      c.strokeStyle = pcol(o, 'arrowCol', '箭头颜色', '#4A5A7A')
      c.lineWidth = B.d(3.6)
      c.lineCap = 'round'
      c.lineJoin = 'round'
      const a0 = c.globalAlpha * clamp(k * 1.5, 0, 1)
      const xs = [-5.5, 5.5]
      xs.forEach((dx, j) => {
        // 两道箭头轮流亮（从左往右流过去）
        const a = g.still ? 1 : 0.45 + 0.55 * (0.5 + 0.5 * Math.sin((o.t * TAU) / 1.2 - j * 1.3))
        c.globalAlpha = a0 * a
        c.beginPath()
        c.moveTo(x + B.d(dx) - hw, y - hh)
        c.lineTo(x + B.d(dx) + hw, y)
        c.lineTo(x + B.d(dx) - hw, y + hh)
        c.stroke()
      })
      c.restore()
    })
    mod(o, 'subs', '说明', () => {
      const ts = HEI(B.k(24), ink, 600, { align: 'center', maxW: B.d(170) })
      line(g, t('ls'), B.x(96.5), B.y(647.5), ts, ap(o, 0.45, 0.5))
      line(g, t('rs'), B.x(321), B.y(647.5), ts, ap(o, 0.55, 0.5))
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 07 重点强调：整屏口播（下半压暗）+ 两道斜放黄笔刷「这 3 点 / 一定要记住！」+ 头边黄色小闪光 + 笔刷左下两笔白色小弧 + 三条黄编号圆白字（c07，412 × 724）
// ═══════════════════════════════════════════════════════════════════

const ROW07 = [549, 608, 667.5]

talk({
  id: 'p53-key-three',
  name: '整屏口播·黄笔刷重点·三点清单',
  board: { W: 412, H: 724, fx: 1.15 },
  texts: [
    ['h1', '笔刷第一行', '这 3 点'],
    ['h2', '笔刷第二行', '一定要记住！'],
    ['items', '三条（| 分隔）', '做好时间管理|保持学习习惯|坚持长期主义']
  ],
  cells: [host()],
  over: (o, t, g, B) => {
    const yc = pcol(o, 'yCol', '黄色', '#F9D52E')
    dimBottom(o, B, 430, 0.82, '#111418')
    mod(o, 'curl', '黄色卷线', () => {
      // 笔刷后面露出来的一团黄色手绘卷线（下半被笔刷盖住，所以先画）
      const k = ap(o, 0.45, 0.6)
      if (k <= 0) return
      const lw = B.d(4.5)
      trail(g, P(B, [[300, 347], [306, 333], [318, 322], [328, 322], [337, 333], [343, 349], [345, 366]]), yc, lw, clamp(k * 1.6, 0, 1))
      trail(g, P(B, [[283, 349], [271, 352], [264, 362], [266, 373], [273, 378]]), yc, lw, clamp(k * 1.6 - 0.3, 0, 1))
      trail(g, P(B, [[290, 352], [299, 357], [299, 366], [291, 366]]), yc, lw, clamp(k * 1.6 - 0.5, 0, 1))
      scribble(g, P(B, [[318, 312], [326, 330]]), yc, lw, clamp(k * 1.6 - 0.6, 0, 1))
    })
    mod(o, 'tag', '黄笔刷', () => {
      const ink = '#141414'
      const s1 = t('h1')
      const s2 = t('h2')
      const t1 = HEI(B.k(46), ink, 900, { align: 'center' })
      const t2 = HEI(B.k(44), ink, 900, { align: 'center' })
      const w1 = Math.max(B.d(215), widest(g, [s1], t1) + B.d(70))
      const w2 = Math.max(B.d(330), widest(g, [s2], t2) + B.d(80))
      const h1 = B.d(80)
      const h2 = B.d(86)
      const k1 = ap(o, 0.05, 0.5)
      const k2 = ap(o, 0.2, 0.5)
      const A = (fn: () => void): void => tilt(g, B.x(118), B.y(384), -10, fn)
      const Z = (fn: () => void): void => tilt(g, B.x(218), B.y(444), -9, fn)
      // 两道笔刷先刷完，字再写上去（下面那道的字不被上面那道盖住）
      if (s1 && k1 > 0) A(() => brushBlock(g, -w1 / 2, -h1 / 2, w1, h1, yc, eo(k1), 4))
      if (s2 && k2 > 0) Z(() => brushBlock(g, -w2 / 2, -h2 / 2, w2, h2, yc, eo(k2), 7))
      if (s1 && k1 > 0) A(() => line(g, s1, B.d(6), B.d(2), { ...t1, maxW: w1 * 0.88 }, k1))
      if (s2 && k2 > 0) Z(() => line(g, s2, 0, -B.d(5), { ...t2, maxW: w2 * 0.88 }, k2))
    })
    mod(o, 'doodle', '小涂鸦', () => {
      const k = ap(o, 0.6, 0.6)
      if (k <= 0) return
      const segs: Array<Array<[number, number]>> = [
        [[352, 95], [352, 108]],
        [[344, 111], [371, 111]],
        [[347, 114], [332, 140]],
        [[361, 115], [355, 128]],
        [[373, 144], [345, 161]]
      ]
      segs.forEach((s, i) => scribble(g, P(B, s), yc, B.d(i === 4 ? 6 : 4.5), clamp(k * 3 - i * 0.45, 0, 1)))
      const wc = 'rgba(255,255,255,0.95)'
      trail(g, P(B, [[21, 428], [18, 446], [27, 459], [42, 466]]), wc, B.d(3.5), clamp(k * 2 - 0.3, 0, 1))
      scribble(g, P(B, [[48, 472], [57, 494]]), wc, B.d(3.5), clamp(k * 2 - 0.6, 0, 1))
    })
    mod(o, 'list', '编号清单', () => {
      const ts = HEI(B.k(31), pcol(o, 'ink', '字色', '#FFFFFF'), 700, { align: 'left', maxW: B.x(400) - B.x(113), shadow: 'rgba(0,0,0,0.35)' })
      const nts = HEI(B.k(24), '#1A1A1A', 900)
      listOf(t('items'))
        .slice(0, ROW07.length)
        .forEach((s, i) => {
          const y = B.y(ROW07[i])
          rise(g, ap(o, 0.4 + i * 0.12, 0.45), B.d(10), () => {
            disc(g, B.x(78.5), y, B.d(20), yc, String(i + 1), nts, 'rgba(0,0,0,0.3)', Math.max(1, B.d(1.5)))
            line(g, s, B.x(113), y + B.d(1), ts)
          })
        })
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 08 对话 / 问答：整屏口播 + 下半毛玻璃（画面糊开 + 一层白）+ 白色提问气泡（小头像）+ 蓝色回答气泡（左边大头像、角上小熊）+ 底部搜索式提问框（字打出来、光标闪）（c08，422 × 724）
// ═══════════════════════════════════════════════════════════════════

talk({
  id: 'p53-qa-chat',
  name: '问答对话·毛玻璃·头像气泡·提问框',
  board: { W: 422, H: 724, gy: [[0, 0.5], [300, 1.5], [724, 0.2]], fx: 1.12 },
  texts: [
    ['q', '提问', '这个方法真的有用吗？'],
    ['a1', '回答第一行', '当然！我亲测有效'],
    ['a2', '回答第二行', '你也可以试试！'],
    ['ask', '提问框', '你还有什么问题吗？']
  ],
  // 第 1 格 = 提问气泡里的小头像，第 2 格 = 回答气泡左边的头像（素材格，没放素材是人形占位）
  cells: [hostUnder(422, 724, [1, 2]), bcircle(52, 441, 48, { anim: 'fade' }), bcircle(110, 534.5, 62, { anim: 'fade' })],
  under: (o, _B, g) => {
    slot(o, g, 1, false, 'user')
    slot(o, g, 2, false, 'user')
  },
  over: (o, t, g, B) => {
    mod(o, 'frost', '毛玻璃', () => {
      const k = ap(o, 0, 0.6)
      if (k <= 0) return
      // 9:16 下横跨整个画面；横屏 / 方屏是居中一块（不铺到两边空出来的地方）
      const [x, w] = span(B, 0, 422, 1.15)
      const y = B.y(398)
      // 往下伸出画面，只露上面两个圆角
      glass(o, g, x, y, w, o.h + B.d(40) - y, B.d(22), [1, 2], pnum(o, 'blur', '毛玻璃虚化', 2.2, 0, 8, 0.1) * k, '#FFFFFF', pnum(o, 'frost', '毛玻璃白度', 0.38, 0, 0.9, 0.01) * k, 'rgba(255,255,255,0.6)', Math.max(1, B.d(1.5)))
    })
    mod(o, 'q', '提问气泡', () => {
      const s = t('q')
      const k = ap(o, 0.2, 0.5)
      if (!s || k <= 0) return
      const ts = HEI(B.k(21.5), pcol(o, 'ink', '字色', NAVY), 600, { align: 'left', maxW: B.d(240) })
      const x = B.x(24)
      const y = B.y(406)
      const w = Math.max(B.d(305), B.d(100) + widest(g, [s], ts))
      const h = B.d(73)
      outside(o, [1], () => slideIn(g, k, -B.d(20), () => whiteCard(g, x, y, w, h, B.d(18), 'rgba(255,255,255,0.96)', 'rgba(30,50,90,0.14)')))
      cellRing(o, g, 1, '#FFFFFF', B.k(2.5), k)
      slideIn(g, k, -B.d(20), () => line(g, s, x + B.d(76), y + h / 2 + B.d(1), ts))
    })
    mod(o, 'a', '回答气泡', () => {
      const rows = [t('a1'), t('a2')].filter(Boolean)
      const k = ap(o, 0.45, 0.5)
      const blue = pcol(o, 'blueCol', '气泡颜色', '#47A4FE')
      cellRing(o, g, 2, '#FFFFFF', B.k(3), ap(o, 0.35, 0.5))
      cellRing(o, g, 2, blue, B.k(2), ap(o, 0.35, 0.5), '', 0, B.d(2.5))
      if (!rows.length || k <= 0) return
      const ts = HEI(B.k(20.5), '#FFFFFF', 700, { align: 'left', maxW: B.d(190) })
      const x = B.x(146)
      const y = B.y(504)
      const w = Math.max(B.d(248), widest(g, rows, ts) + B.d(80))
      const h = B.d(102)
      slideIn(g, k, B.d(20), () => {
        const gr = o.c.createLinearGradient(x, y, x + w, y + h)
        gr.addColorStop(0, '#5DB2FF')
        gr.addColorStop(1, blue)
        // 尾巴在左边，指向头像
        shade(g, 'rgba(40,120,240,0.3)', B.d(12), B.d(4), () => bubble(g, x, y, w, h, B.d(18), gr, [x + B.d(2), y + B.d(42), x + B.d(2), y + B.d(62), x - B.d(14), y + B.d(52)]))
        twoRows(g, B, rows, x + B.d(30), [535.5, 574], ts, k)
        bear(g, x + w - B.d(24), B.y(577), B.d(10.5), '#FFFFFF', blue)
      })
    })
    mod(o, 'ask', '提问框', () => {
      const s = t('ask')
      const k = ap(o, 0.7, 0.5)
      if (k <= 0) return
      const [x0, w] = span(B, 28, 390, 1.15)
      const y = B.y(640)
      const h = B.d(55)
      // 字一个个打出来，后面跟一个闪烁的光标（跟着框一起浮上来）
      const ts = HEI(B.k(20), pcol(o, 'askInk', '提问框字色', '#3A4560'), 600, { align: 'left', maxW: w - B.d(90) })
      const kt = ap(o, 0.85, 0.8)
      const tw = s ? Math.min(widest(g, [s], ts), w - B.d(90)) : 0
      const caret = pcol(o, 'caretCol', '光标颜色', '#4A90E0')
      rise(g, k, B.d(12), () => {
        whiteCard(g, x0, y, w, h, B.d(18), 'rgba(255,255,255,0.95)', 'rgba(30,50,90,0.12)')
        glyph(g, 'search', x0 + B.d(21), y + h / 2, B.k(11), '#9AA3B0', { lw: B.k(2.6) })
        line(g, s, x0 + B.d(60), y + h / 2 + B.d(1), ts, kt)
        if (s && kt > 0 && !g.still && Math.floor(o.t * 2) % 2 === 0) block(g, x0 + B.d(62) + tw * kt, y + h / 2 - B.d(12), Math.max(1, B.d(2)), B.d(24), 0, caret)
      })
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 09 进度 / 步骤条：整屏口播 + 右列三步（深蓝编号圆「01」+ 磨砂浅色胶囊）依次出来 + 左下白色手写两行 + 黄色波浪箭头（c09，434 × 598）
// ═══════════════════════════════════════════════════════════════════

const DISC09 = [69.5, 211, 342.5]
const PILL09 = [133.5, 275.5, 398.5]

talk({
  id: 'p53-steps',
  name: '步骤条·编号圆·磨砂胶囊·手写箭头',
  board: { W: 434, H: 598, gy: [[0, 0.7], [175, 0.6], [306, 0.6], [445, 1.4], [598, 0.35]], fx: 1.12 },
  texts: [
    ['steps', '三步（| 分隔）', '准备材料|开始制作|享受美食'],
    ['h1', '手写第一行', '简单 3 步'],
    ['h2', '手写第二行', '就能搞定！']
  ],
  cells: [host()],
  over: (o, t, g, B) => {
    mod(o, 'steps', '步骤', () => {
      const navy = pcol(o, 'discCol', '编号颜色', '#2C3C50')
      const nts = HEI(B.k(28), '#FFFFFF', 800)
      const ts = HEI(B.k(28), pcol(o, 'ink', '字色', NAVY), 700, { align: 'center', maxW: B.d(150) })
      listOf(t('steps'))
        .slice(0, DISC09.length)
        .forEach((s, i) => {
          const cx = B.x(294)
          const cy = B.y(DISC09[i])
          pop(g, ap(o, 0.15 + i * 0.18, 0.45), cx, cy, () => disc(g, cx, cy, B.d(25.5), navy, String(i + 1).padStart(2, '0'), nts, 'rgba(255,255,255,0.85)', Math.max(1, B.d(2))))
          const w = Math.max(B.d(136), widest(g, [s], ts) + B.d(26))
          const x = B.x(274)
          const y = B.y(PILL09[i])
          slideIn(g, ap(o, 0.25 + i * 0.18, 0.45), B.d(18), () => {
            block(g, x, y - B.d(23.5), w, B.d(47), B.d(14), rgba(pcol(o, 'pillCol', '胶囊颜色', '#F6F6F8'), 0.7), 'rgba(255,255,255,0.75)', Math.max(1, B.d(1.2)))
            line(g, s, x + w / 2, y + B.d(1), ts)
          })
        })
    })
    mod(o, 'hand', '手写', () => {
      const ts = MARK(B.k(37), pcol(o, 'handCol', '手写颜色', '#FFFFFF'), { align: 'center', bold: 0.07, shadow: 'rgba(0,0,0,0.45)', maxW: B.d(250) })
      const k = ap(o, 0.7, 0.7)
      tilt(g, B.x(118.5), B.y(482), -4, () => line(g, t('h1'), 0, 0, ts, k))
      tilt(g, B.x(151), B.y(532), -4, () => line(g, t('h2'), 0, 0, ts, clamp(k * 1.5 - 0.4, 0, 1)))
    })
    mod(o, 'arrow', '黄色波浪箭头', () => {
      const k = ap(o, 1.1, 0.6)
      if (k <= 0) return
      const col = pcol(o, 'arrowCol', '箭头颜色', '#F6C93E')
      const pts: Array<[number, number]> = [[240, 557], [258, 554], [272, 536], [284, 521], [296, 531], [308, 518], [320, 502], [332, 500], [341, 503], [350, 493]]
      trail(g, P(B, pts), col, B.d(5), k)
      const kh = ap(o, 1.6, 0.3)
      if (kh <= 0) return
      // 实心箭头尖（弹出来）
      const tip = P(B, [[344, 480], [356, 504], [373, 479]])
      pop(g, kh, B.x(357), B.y(488), () => {
        const c = o.c
        c.save()
        c.beginPath()
        c.moveTo(tip[0][0], tip[0][1])
        c.lineTo(tip[1][0], tip[1][1])
        c.lineTo(tip[2][0], tip[2][1])
        c.closePath()
        c.lineJoin = 'round'
        c.lineWidth = B.d(2)
        c.fillStyle = col
        c.strokeStyle = col
        c.fill()
        c.stroke()
        c.restore()
      })
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 10 画中画素材：整屏口播 + 右上白粗边小窗配图 + 底部白字卡（深蓝定位针轻轻上下跳 + 两行深蓝字）（c10，428 × 598）
// ═══════════════════════════════════════════════════════════════════

talk({
  id: 'p53-pip-pin',
  name: '画中画小窗·定位字卡',
  board: { W: 428, H: 598, gy: [[0, 0.5], [320, 2.3], [598, 0.35]], fx: 1.12 },
  texts: [
    ['l1', '字卡第一行', '我现在就在这个湖边'],
    ['l2', '字卡第二行', '风景真的太美了！']
  ],
  rounds: [['roundSub', '小窗圆角', 3.4]],
  cells: [hostUnder(428, 598, [1]), bc(245, 24, 167, 150, { roundKey: 'roundSub' })],
  under: (o, _B, g) => slot(o, g, 1, false, 'mountain'),
  over: (o, t, g, B) => {
    cellRing(o, g, 1, pcol(o, 'frameCol', '小窗边框颜色', '#FFFFFF'), B.k(5.5), ap(o, 0, 0.5), 'rgba(0,0,0,0.3)', B.k(10), B.d(2.4))
    mod(o, 'note', '定位字卡', () => {
      const rows = [t('l1'), t('l2')].filter(Boolean)
      const k = ap(o, 0.25, 0.55)
      if (!rows.length || k <= 0) return
      const [x0, w] = span(B, 14.5, 414.5, 1.15)
      const y0 = B.y(459.5)
      const ts = HEI(B.k(28), pcol(o, 'ink', '字色', NAVY), 700, { align: 'left', maxW: w - B.d(100) })
      const px = x0 + B.d(38)
      const py = B.y(498)
      const pin = pcol(o, 'pinCol', '定位颜色', '#1E3A66')
      rise(g, k, B.d(16), () => {
        whiteCard(g, x0, y0, w, B.y(584.5) - y0, B.d(16))
        pop(g, ap(o, 0.4, 0.45), px, py, () => fillIco(g, 'pin', px, py + bob(o, 1.8, 0, B.d(2)), B.k(18), pin))
        twoRows(g, B, rows, x0 + B.d(78), [500.5, 545], ts, k)
      })
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 11 文字动画标题：整屏口播 + 斜着的两行大字（白「一定要去的」+ 黄「5个旅行地」、5 放大）逐字弹出、出场后轻轻起伏 + 黄色笔刷下划线 + 两颗闪光（c11，412 × 602）
// ═══════════════════════════════════════════════════════════════════

talk({
  id: 'p53-motion-title',
  name: '动态大标题·逐字弹出·闪光',
  board: { W: 412, H: 602, gy: [[0, 1], [330, 1.6], [602, 0.45]], fx: 1.15 },
  texts: [
    ['t1', '第一行', '一定要去的'],
    ['t2', '第二行（*包住的字放大*）', '*5*个旅行地']
  ],
  cells: [host()],
  over: (o, t, g, B) => {
    const yc = pcol(o, 'yCol', '黄色', '#FFD93B')
    mod(o, 'title', '大标题', () => {
      // 落影 + 一圈淡深色描边：压在浅色衣服 / 背景上也看得清
      const sh = 'rgba(0,0,0,0.55)'
      const edge = 'rgba(20,24,32,0.35)'
      popLine(g, t('t1'), B.x(188), B.y(418), -11, DY(B.k(48), pcol(o, 'ink', '第一行颜色', '#FFFFFF'), { shadow: sh, stroke: edge, strokeW: B.k(48) * 0.06, ls: 0.14, maxW: B.d(340) }), ap(o, 0.1, 0.9))
      popLine(g, t('t2'), B.x(198), B.y(489), -11, DY(B.k(50), yc, { accent: yc, hiK: 1.4, shadow: sh, stroke: edge, strokeW: B.k(50) * 0.06, ls: 0.1, maxW: B.d(340) }), ap(o, 0.55, 0.9))
    })
    mod(o, 'line', '黄色下划线', () => {
      swash(g, B.x(40), B.y(566), B.x(354), B.y(494), yc, ap(o, 1.2, 0.5), B.k(8), 3)
      swash(g, B.x(50), B.y(575), B.x(190), B.y(551), yc, ap(o, 1.35, 0.4), B.k(4), 1.5)
    })
    mod(o, 'spark', '闪光', () => {
      const k = ap(o, 1.3, 0.5)
      if (k <= 0) return
      // 实心四角星一闪一闪 + 描边四角星
      const tw = g.still ? 1 : 0.8 + 0.2 * Math.abs(Math.sin(o.t * 2.4))
      o.c.save()
      spark(o.c, B.x(350), B.y(352), B.d(16) * eb(k) * tw, 0.22)
      o.c.fillStyle = yc
      o.c.fill()
      o.c.restore()
      sparkO(g, B.x(370), B.y(461), B.d(13), yc, B.d(3), k, 0.5)
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 12 竖屏素材合集：整屏口播 + 右列浅色毛玻璃竖条（三张竖排白边配图，9:16 下跟着拉高）+ 竖条下沿定位针 + 左下白色手写两行 + 一笔白色下划线（c12，426 × 598）
// ═══════════════════════════════════════════════════════════════════

talk({
  id: 'p53-photo-column',
  name: '右列竖排三图·手写提问·定位针',
  board: { W: 426, H: 598, gy: [[78, 1], [228, 1], [386, 1], [598, 0.5]], fx: 1.12 },
  texts: [
    ['h1', '手写第一行', '这些地方'],
    ['h2', '手写第二行', '你去过几个？']
  ],
  rounds: [['roundSub', '配图圆角', 2.2]],
  cells: [
    hostUnder(426, 598, [1, 2, 3]),
    bc(272, 14, 138, 129, { roundKey: 'roundSub' }, 'y'),
    bc(272, 154, 138, 148, { roundKey: 'roundSub' }, 'y'),
    bc(272, 314, 138, 145, { roundKey: 'roundSub' }, 'y')
  ],
  under: (o, _B, g) => {
    const icons: Glyph[] = ['waves', 'home', 'sun']
    icons.forEach((ic, j) => slot(o, g, j + 1, false, ic))
  },
  over: (o, t, g, B) => {
    mod(o, 'panel', '右列毛玻璃', () => {
      const k = ap(o, 0, 0.5)
      if (k <= 0) return
      const x = B.x(259)
      const y = B.y(4)
      glass(o, g, x, y, B.x(422) - x, B.y(516) - y, B.d(14), [1, 2, 3], 2.2 * k, pcol(o, 'panelCol', '竖条颜色', '#FFFFFF'), 0.3 * k, 'rgba(255,255,255,0.8)', Math.max(1, B.d(1.5)))
    })
    frames(o, g, B, [1, 2, 3], 3, '#FFFFFF', 'rgba(0,0,0,0.2)')
    mod(o, 'pin', '定位针', () => {
      const x = B.x(370)
      const y = B.y(499) + bob(o, 1.8, 0, B.d(2.5))
      const R = B.d(22)
      // 白边定位针：大一圈的白针垫底 + 深蓝针 + 白心
      pop(g, ap(o, 0.4, 0.45), x, y, () => {
        shade(g, 'rgba(0,0,0,0.3)', B.d(8), B.d(3), () => fillIco(g, 'pin', x, y, B.k(26.5), '#FFFFFF'))
        fillIco(g, 'pin', x, y, B.k(22), pcol(o, 'pinCol', '定位颜色', '#162F4C'))
        disc(g, x, y - R * 0.3, R * 0.33, '#FFFFFF')
      })
    })
    mod(o, 'hand', '手写', () => {
      const col = pcol(o, 'handCol', '手写颜色', '#FFFFFF')
      const ts = MARK(B.k(35), col, { align: 'center', bold: 0.07, shadow: 'rgba(0,0,0,0.45)', maxW: B.d(250) })
      const k = ap(o, 0.5, 0.7)
      tilt(g, B.x(110), B.y(485), -3, () => line(g, t('h1'), 0, 0, ts, k))
      tilt(g, B.x(165), B.y(535), -3, () => line(g, t('h2'), 0, 0, ts, clamp(k * 1.5 - 0.4, 0, 1)))
      swash(g, B.x(40), B.y(576), B.x(258), B.y(554), col, ap(o, 1.1, 0.5), B.k(5), 0.8)
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 13 贴纸 / 装饰元素：整屏口播 + 斜放黄色胶囊「超推荐！」+ 点赞手贴纸（左右摆）+ 白边红心贴纸（一下一下跳）+ 头边黄色闪光线 / 描边星（c13，432 × 506）
// ═══════════════════════════════════════════════════════════════════

talk({
  id: 'p53-stickers',
  name: '贴纸装饰·超推荐·点赞爱心闪光',
  board: { W: 432, H: 506, gy: [[0, 0.5], [160, 0.2], [285, 1.8], [506, 0.5]], fx: 1.15 },
  texts: [['tag', '贴纸字', '超推荐！']],
  cells: [host()],
  over: (o, t, g, B) => {
    const yc = pcol(o, 'yCol', '黄色', '#F9D53E')
    mod(o, 'spark', '闪光涂鸦', () => {
      const k = ap(o, 0.5, 0.5)
      if (k <= 0) return
      // 左上三道放射短线（收向头那边）
      burst(
        g,
        B.x(76),
        B.y(132),
        [
          [-119, B.d(33), B.d(65)],
          [-148, B.d(30), B.d(62)],
          [-178, B.d(29), B.d(48)]
        ],
        yc,
        B.d(7),
        k
      )
      // 右上描边四角星 + 旁边一小撇
      tilt(g, B.x(350), B.y(90), -18, () => sparkO(g, 0, 0, B.d(27), yc, B.d(4), k, 0.3))
      scribble(g, P(B, [[377, 66], [391, 61]]), yc, B.d(4.5), clamp(k * 2 - 0.8, 0, 1))
      scribble(g, P(B, [[384, 68], [381, 78]]), yc, B.d(4.5), clamp(k * 2 - 1, 0, 1))
    })
    mod(o, 'heart', '爱心贴纸', () => {
      const k = ap(o, 0.3, 0.45)
      if (k <= 0) return
      const x = B.x(362)
      const y = B.y(216.5)
      const beat = g.still ? 1 : 1 + 0.08 * Math.max(0, Math.sin((o.t * TAU) / 1.1))
      pop(g, k, x, y, () =>
        tilt(g, x, y, -12, () => {
          const c = o.c
          c.scale(beat, beat)
          heart(c, 0, 0, B.d(18))
          c.save()
          c.shadowColor = 'rgba(0,0,0,0.25)'
          c.shadowBlur = B.d(8)
          c.shadowOffsetY = B.d(2)
          c.lineJoin = 'round'
          c.strokeStyle = '#FFFFFF'
          c.lineWidth = B.d(8)
          c.stroke()
          c.restore()
          c.fillStyle = pcol(o, 'heartCol', '爱心颜色', '#FA4F6F')
          c.fill()
        })
      )
    })
    mod(o, 'tag', '超推荐', () => {
      const s = t('tag')
      const k = ap(o, 0.1, 0.5)
      if (!s || k <= 0) return
      const ts = DY(B.k(44), '#151515', { align: 'center', ls: 0.04, maxW: B.d(250) })
      const w = Math.max(B.d(215), widest(g, [s], ts) + B.d(44))
      const h = B.d(82)
      const x = B.x(130)
      const y = B.y(388)
      pop(g, k, x, y, () =>
        tilt(g, x, y, -10, () => {
          shade(g, 'rgba(0,0,0,0.22)', B.d(10), B.d(3), () => block(g, -w / 2, -h / 2, w, h, h / 2, yc))
          tilt(g, 0, 0, 3, () => line(g, s, 0, B.d(2), ts))
        })
      )
    })
    mod(o, 'thumb', '点赞手', () => {
      const k = ap(o, 0.35, 0.45)
      if (k <= 0) return
      const x = B.x(262)
      const y = B.y(384)
      const R = B.d(30)
      // 以手腕为轴左右摆
      const wig = g.still ? 0 : Math.sin(o.t * 4.2) * 6
      pop(g, k, x, y, () => tilt(g, x, y + R * 0.6, -6 + wig, () => tilt(g, 0, -R * 0.6, 0, () => thumbSticker(o.c, R, pcol(o, 'thumbInk', '点赞手描边', '#141414')))))
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 14 竖屏分区 · 主题卡片：整屏口播 + 右侧浅色底板（三张白卡：小图 + 「美食 / 旅行 / 生活」）+ 左下深色半透明字卡（两行白字 + 黄色小心）（c14，432 × 506）
// ═══════════════════════════════════════════════════════════════════

const CARD14: Array<[number, number]> = [
  [9, 113],
  [121, 232],
  [240, 357]
]
const LAB14 = [63.5, 179, 297.5]

talk({
  id: 'p53-theme-cards',
  name: '右侧主题卡·三张小图·深色字卡',
  board: { W: 432, H: 506, gy: [[0, 0.4], [364, 2.2], [506, 0.35]], fx: 1.12 },
  texts: [
    ['labels', '三个主题（| 分隔）', '美食|旅行|生活'],
    ['l1', '字卡第一行', '分享我喜欢的'],
    ['l2', '字卡第二行', '生活方式']
  ],
  rounds: [['roundSub', '小图圆角', 2.2]],
  cells: [
    hostUnder(432, 506, [1, 2, 3]),
    bc(231, 14, 94, 94, { roundKey: 'roundSub' }),
    bc(231, 128, 94, 98, { roundKey: 'roundSub' }),
    bc(231, 247, 94, 104, { roundKey: 'roundSub' })
  ],
  under: (o, _B, g) => {
    const icons: Glyph[] = ['food', 'mountain', 'cup']
    icons.forEach((ic, j) => slot(o, g, j + 1, false, ic))
  },
  over: (o, t, g, B) => {
    mod(o, 'cards', '主题卡', () => {
      const k = ap(o, 0.1, 0.5)
      if (k <= 0) return
      // 底板 + 白卡绕开小图画（小图是素材格，压在卡上）；底板右边伸出画面
      outside(o, [1, 2, 3], () =>
        withK(g, k, () => {
          // 9:16 下伸出画面右边（右边两个圆角藏起来）；横屏 / 方屏收在白卡右边一点
          const x1 = B.wide ? B.x(427) + B.d(8) : B.x(440)
          block(g, B.x(218), B.y(4), x1 - B.x(218), B.y(368) - B.y(4), B.d(14), rgba(pcol(o, 'panelCol', '底板颜色', '#E8EEF7'), 0.9))
          CARD14.forEach(([y0, y1]) => whiteCard(g, B.x(226), B.y(y0), B.x(427) - B.x(226), B.y(y1) - B.y(y0), B.d(12), '#FFFFFF', 'rgba(30,50,90,0.12)'))
        })
      )
      const ts = HEI(B.k(24), pcol(o, 'labelInk', '主题字色', '#2A4270'), 700, { align: 'center', maxW: B.d(80) })
      listOf(t('labels'))
        .slice(0, LAB14.length)
        .forEach((s, i) => line(g, s, B.x(364), B.y(LAB14[i]), ts, ap(o, 0.3 + i * 0.1, 0.4)))
    })
    mod(o, 'note', '深色字卡', () => {
      const rows = [t('l1'), t('l2')].filter(Boolean)
      const k = ap(o, 0.3, 0.55)
      if (!rows.length || k <= 0) return
      const [x0, w] = span(B, 33, 429, 1.12)
      const y0 = B.y(369)
      const fill = rgba(pcol(o, 'noteCol', '字卡颜色', '#12141A'), 0.74)
      const ts = HEI(B.k(27), pcol(o, 'ink', '字色', '#FFFFFF'), 700, { align: 'left', maxW: B.d(250) })
      rise(g, k, B.d(16), () => {
        block(g, x0, y0, w, B.y(498) - y0, B.d(16), fill, 'rgba(255,255,255,0.22)', Math.max(1, B.d(1.5)))
        twoRows(g, B, rows, x0 + B.d(47), [404, 442.5], ts, k)
      })
      // 小心跟在最后一行后面（至少在参考的位置）
      const hx = Math.max(x0 + B.d(235), x0 + B.d(47) + widest(g, [rows[rows.length - 1]], ts) + B.d(30))
      const hy = B.y(rows.length > 1 ? 442.5 : 404)
      pop(g, ap(o, 0.7, 0.4), hx, hy, () => fillIco(g, 'heart', hx, hy + bob(o, 1.6, 0, B.d(2)), B.k(15), pcol(o, 'heartCol', '爱心颜色', '#FBDB4B')))
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 15 口播 + 背景虚化：整屏口播，人物四周径向虚掉、中间保持清楚 + 底部浅粉字卡（白圆里深蓝话筒，外面一圈圈波纹 + 两行深蓝字）（c15，410 × 502）
// ═══════════════════════════════════════════════════════════════════

talk({
  id: 'p53-blur-focus',
  name: '背景虚化·人物突出·话筒字卡',
  board: { W: 410, H: 502, gy: [[0, 1], [300, 1.6], [502, 0.45]], fx: 1.15 },
  texts: [
    ['l1', '字卡第一行', '很多人都问我'],
    ['l2', '字卡第二行', '如何提高自己的效率']
  ],
  cells: [host()],
  over: (o, t, g, B) => {
    // 跟着入场慢慢糊开；清晰范围 / 中心高度可调
    const S = Math.min(o.w, o.h)
    const f = pnum(o, 'focus', '清晰范围', 1, 0.3, 2, 0.01)
    focusBlur(o, o.w * 0.5, o.h * pnum(o, 'fy', '清晰中心高度', 0.4, 0.1, 0.9, 0.01), S * 0.3 * f, S * 0.66 * f, 1.3, pnum(o, 'blur', '虚化强度', 1.4, 0, 4, 0.05) * ap(o, 0, 0.8))
    mod(o, 'note', '话筒字卡', () => {
      const rows = [t('l1'), t('l2')].filter(Boolean)
      const k = ap(o, 0.3, 0.55)
      if (!rows.length || k <= 0) return
      const [x0, w] = span(B, 30, 376, 1.15)
      const y0 = B.y(332)
      const ink = pcol(o, 'ink', '字色', '#1E3A66')
      const ts = HEI(B.k(25), ink, 700, { align: 'left', maxW: w - B.d(110) })
      const fill = rgba(pcol(o, 'noteCol', '字卡颜色', '#FFECE9'), 0.94)
      const mx = x0 + B.d(40.5)
      const my = B.y(372)
      const km = ap(o, 0.45, 0.45)
      // 字卡、话筒、字一起浮上来
      rise(g, k, B.d(16), () => {
        shade(g, 'rgba(120,40,40,0.18)', B.d(14), B.d(4), () => block(g, x0, y0, w, B.y(452) - y0, B.d(18), fill, 'rgba(255,255,255,0.95)', Math.max(1, B.d(2.5))))
        if (km > 0 && !g.still) {
          // 录音中：两圈波纹往外扩、渐渐淡掉
          const c = o.c
          for (const off of [0, 0.5]) {
            const p = (o.t / 1.6 + off) % 1
            c.save()
            c.globalAlpha *= (1 - p) * 0.45 * km
            c.strokeStyle = ink
            c.lineWidth = Math.max(1, B.d(1.6))
            c.beginPath()
            c.arc(mx, my, B.d(22) * (1 + p * 0.55), 0, TAU)
            c.stroke()
            c.restore()
          }
        }
        pop(g, km, mx, my, () => {
          disc(g, mx, my, B.d(22), '#FFFFFF')
          micIco(g, mx, my + B.d(3.5), B.d(18.5), ink)
        })
        twoRows(g, B, rows, x0 + B.d(89), [371.5, 411], ts, k)
      })
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 16 结尾引导：整屏口播 + 右上斜着的白色手写三行（一行行写出来）+ 两头带箭头的白色弯线 + 红色「+ 关注」胶囊（轻轻呼吸）+ 底部深色互动栏（点赞 / 评论 / 收藏）（c16，424 × 502）
// ═══════════════════════════════════════════════════════════════════

const X16 = [79.5, 212, 344.5]

talk({
  id: 'p53-follow-guide',
  name: '结尾引导·手写箭头·关注互动栏',
  board: { W: 424, H: 502, gy: [[0, 0.8], [272, 1.7], [502, 0.1]], fx: 1.12 },
  texts: [
    ['h1', '手写第一行', '如果觉得'],
    ['h2', '手写第二行', '有帮助的话'],
    ['h3', '手写第三行', '记得点赞关注哦~'],
    ['btn', '关注按钮', '+ 关注'],
    ['btns', '三个按钮（| 分隔）', '点赞|评论|收藏']
  ],
  cells: [host()],
  over: (o, t, g, B) => {
    mod(o, 'bar', '互动栏', () => {
      const k = ap(o, 0.2, 0.5)
      if (k <= 0) return
      const [x0, w] = span(B, 4, 420, 1.2)
      const y0 = B.y(364)
      const h = B.y(498) - y0
      const col = pcol(o, 'barCol', '底栏颜色', '#18191D')
      const ts = HEI(B.k(22), '#FFFFFF', 700, { align: 'center', maxW: B.d(100) })
      // 底栏和三个按钮一起浮上来，按钮再依次弹出
      rise(g, k, B.d(16), () => {
        const gr = o.c.createLinearGradient(0, y0, 0, y0 + h)
        gr.addColorStop(0, rgba(col, 0.55))
        gr.addColorStop(1, rgba(col, 0.82))
        block(g, x0, y0, w, h, B.d(16), gr, 'rgba(255,255,255,0.16)', Math.max(1, B.d(1.5)))
        listOf(t('btns'))
          .slice(0, X16.length)
          .forEach((s, i) => {
            const x = B.x(X16[i])
            const y = B.y(409)
            pop(g, ap(o, 0.35 + i * 0.12, 0.4), x, y, () => {
              if (i === 0) {
                const beat = g.still ? 1 : 1 + 0.08 * Math.max(0, Math.sin((o.t * TAU) / 1.2))
                tilt(g, x, y, 0, () => {
                  o.c.scale(beat, beat)
                  fillIco(g, 'heart', 0, 0, B.k(19.5), '#FFFFFF')
                })
              } else if (i === 1) fillIco(g, 'chat', x, y, B.k(17.5), '#FFFFFF', '#2E3034')
              else fillIco(g, 'star', x, y, B.k(18.5), '#FFFFFF')
              line(g, s, x, B.y(457), ts)
            })
          })
      })
    })
    mod(o, 'follow', '关注按钮', () => {
      const s = t('btn')
      const k = ap(o, 0.5, 0.45)
      if (!s || k <= 0) return
      const ts = HEI(B.k(30), '#FFFFFF', 800)
      const w = Math.max(B.d(153), widest(g, [s], ts) + B.d(60))
      const h = B.d(68)
      const cx = B.x(310.5)
      const cy = B.y(319)
      const pulse = g.still ? 1 : 1 + 0.04 * Math.sin((o.t * TAU) / 1.4)
      pop(g, k, cx, cy, () =>
        tilt(g, cx, cy, 0, () => {
          o.c.scale(pulse, pulse)
          followPill(g, 0, 0, w, h, s, pcol(o, 'btnCol', '关注颜色', '#FC5372'), ts)
        })
      )
    })
    mod(o, 'hand', '手写', () => {
      const ts = MARK(B.k(27), pcol(o, 'handCol', '手写颜色', '#FFFFFF'), { align: 'center', bold: 0.05, shadow: 'rgba(0,0,0,0.45)', maxW: B.d(196) })
      const k = ap(o, 0.1, 1)
      const rows: Array<[string, number, number]> = [
        [t('h1'), 280, 66],
        [t('h2'), 302, 104],
        [t('h3'), 318, 153]
      ]
      rows.forEach(([s, x, y], i) => tilt(g, B.x(x), B.y(y), -14, () => line(g, s, 0, 0, ts, clamp(k * 3 - i, 0, 1))))
    })
    mod(o, 'arrow', '弯箭头', () => {
      const k = ap(o, 1, 0.5)
      if (k <= 0) return
      const col = pcol(o, 'arrowCol', '箭头颜色', '#FFFFFF')
      const lw = B.d(3.2)
      const x0 = B.x(292)
      const y0 = B.y(252)
      const cx = B.x(362)
      const cy = B.y(248)
      // 两头带箭头：画完了起点也出一个
      arrowQ(g, x0, y0, cx, cy, B.x(371), B.y(188), col, lw, k)
      if (k >= 1) arrowHead(g, x0, y0, Math.atan2(y0 - cy, x0 - cx), lw * 4.2, col, lw)
    })
  }
})
