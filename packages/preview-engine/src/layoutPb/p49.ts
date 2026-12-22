/**
 * 排版 · 口播出镜 P49（「排版参考1/排版2/短视频模板设计合集展板.png」：16 款口播布局——主讲人 + 素材列、上下分区、
 * 圆形头像 + 关键词、左右对照、多画面网格、小头像贴士、重点强调、竖向素材 + 侧边文案、画中画、竖屏分栏、对话气泡、
 * 圆角卡片 + 标签、课程目录、前后对比、纯素材拼墙、结尾关注）。
 * 图集每张卡上面那行「NN. 标题」是图集自己的，不画：版面从标题下面量起（board.y0）。
 *
 * 版面：每格放大 2 倍（_tmp_pb/p49/cNN.png，kb48/boxes48.json 量的框），量法见 talkKit.ts。
 * 去掉标题行以后这 16 张都比 9:16 宽：9:16 下按宽撑满，多出来的高按 gy 插进人像 / 素材格中间（格子写 stretch 'y' 跟着变高）；
 * 横屏 / 方屏是居中一栏（fx 横向略拉开，并排的格子写 'xy' 对齐）。
 * 深色那几款（01 / 02 / 04 / 09 / 16）= 口播画面放大糊开铺底 + 一层压暗（blurBack），上面再压一块磨砂白板。
 */
import { TAU, clamp, rgba } from '../stickerPack/kit'
import { eo, line, swash } from './els'
import {
  FROST,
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
  card,
  cellBox,
  cellPath,
  cellRing,
  fillIco,
  glyph,
  lightBg,
  listOf,
  mod,
  navyBg,
  outside,
  pcol,
  pnum,
  pop,
  rise,
  slideIn,
  slot,
  talk
} from './talkKit'
import {
  HAND,
  arcFade,
  arrowHead,
  arrowQ,
  block,
  bubble,
  camIco,
  checkDisc,
  desat,
  disc,
  face,
  frames,
  pcolA,
  playTri,
  progress,
  scribble,
  shade,
  sparkO,
  tall,
  tilt,
  widest
} from './talkB2'

/** 深色几款的铺底：口播画面（第 0 格）放大糊开盖满 + 一层压暗；keep = 不糊的格子 */
function roomBack(o: O, keep: number[], dim: number, col: string): void {
  blurBack(o, keep, pnum(o, 'blur', '背景虚化', 4, 0, 8, 0.1), pnum(o, 'dim', '背景压暗', dim, 0, 0.9, 0.01), pcol(o, 'dimCol', '压暗颜色', col), cellBox(o, 0))
}

/** 压在糊底上的磨砂白板（参考框 x0, y0 – x1, y1，r 单位）：不盖 keep 那几格 */
function frost(o: O, g: G, B: BM, keep: number[], x0: number, y0: number, x1: number, y1: number, r: number, fill: string): void {
  const col = pcolA(o, 'panelCol', '白板颜色', fill)
  outside(o, keep, () =>
    card(
      g,
      B.x(x0),
      B.y(y0),
      B.x(x1) - B.x(x0),
      B.y(y1) - B.y(y0),
      r,
      { fill: col, sheen: 0.1, edge: 'rgba(255,255,255,0.7)', edgeW: 0.18, shadow: 'rgba(0,0,0,0.24)', blur: 3, oy: 0.8 },
      ap(o, 0, 0.5)
    )
  )
}

/** 深色半透明字幕胶囊：左 x、中线 y（像素）；字号 size、高 h（参考像素） */
function capPill(g: G, B: BM, s: string, x: number, y: number, size: number, h: number, fill: string, k: number): void {
  if (!s || k <= 0) return
  const ts = HEI(B.k(size), '#FFFFFF', 700, { align: 'left', maxW: B.d(380) })
  const w = Math.max(B.d(120), widest(g, [s], ts) + B.d(40))
  slideIn(g, k, -B.d(18), () => {
    block(g, x, y - B.d(h) / 2, w, B.d(h), B.d(14), fill)
    line(g, s, x + B.d(20), y + B.d(1), ts)
  })
}

/** 横线（按 k 从左往右画出来）：x0 起点、len 长、lw 线宽（像素） */
function dash(g: G, x0: number, y: number, len: number, col: string, lw: number, k: number): void {
  if (k <= 0 || len <= 0) return
  const c = g.c
  c.save()
  c.strokeStyle = col
  c.lineWidth = Math.max(1, lw)
  c.lineCap = 'round'
  c.beginPath()
  c.moveTo(x0, y)
  c.lineTo(x0 + len * eo(k), y)
  c.stroke()
  c.restore()
}

// ═══════════════════════════════════════════════════════════════════
// 01 主讲人 + 右侧素材：口播糊开铺底 + 磨砂白板 + 左边大人像（下半截磨砂字条、两行深蓝字）+ 右列四张配图（c01，506 × 742）
// ═══════════════════════════════════════════════════════════════════

talk({
  id: 'p49-side-strip',
  name: '主讲人·右列四图·磨砂字条',
  board: { y0: 78, W: 506, H: 742, gy: [[78, 0.6], [175, 1], [320, 1], [470, 1], [580, 1], [820, 0.6]], fx: 1.1 },
  texts: [
    ['l1', '字条第一行', '今天想和你分享'],
    ['l2', '字条第二行', '几个实用的小技巧']
  ],
  rounds: [
    ['roundMain', '人像圆角', 2.8],
    ['roundSub', '配图圆角', 2.4]
  ],
  cells: [
    bc(30, 105, 277, 615, tall({ roundKey: 'roundMain' }), 'y'),
    bc(325, 112, 151, 126, { roundKey: 'roundSub' }, 'y'),
    bc(325, 250, 151, 138, { roundKey: 'roundSub' }, 'y'),
    bc(325, 400, 151, 140, { roundKey: 'roundSub' }, 'y'),
    bc(325, 553, 151, 144, { roundKey: 'roundSub' }, 'y')
  ],
  under: (o, B, g) => {
    navyBg(o, B, [[250, 420, 380, 0.06]], '#2B4357', '#22384C', '#FFFFFF')
    const icons: Glyph[] = ['mountain', 'home', 'waves', 'cup']
    icons.forEach((ic, j) => slot(o, g, j + 1, false, ic))
  },
  over: (o, t, g, B) => {
    const keep = [0, 1, 2, 3, 4]
    roomBack(o, keep, 0.45, '#1B2D40')
    frost(o, g, B, keep, 20, 98, 490, 800, 3.2, 'rgba(232,240,250,0.82)')
    // 右列四张图底下再垫一条更白的竖卡（右边和白板齐）
    outside(o, keep, () =>
      card(g, B.x(312), B.y(102), B.x(488) - B.x(312), B.y(708) - B.y(102), 2.6, { fill: 'rgba(255,255,255,0.62)', edge: 'rgba(255,255,255,0.85)', edgeW: 0.14 }, ap(o, 0.05, 0.5))
    )
    frames(o, g, B, [1, 2, 3, 4], 2, 'rgba(255,255,255,0.9)', 'rgba(20,40,70,0.16)')
    mod(o, 'note', '磨砂字条', () => {
      const q = cellBox(o, 0)
      const k = ap(o, 0.15, 0.55)
      if (!q || k <= 0) return
      const c = o.c
      const y0 = B.y(598)
      const y1 = q[1] + q[3]
      const fade = B.d(44)
      if (y1 > y0) {
        // 字条顶上一截渐出来（人像往下糊进字条里）
        const gr = c.createLinearGradient(0, y0 - fade, 0, y1)
        gr.addColorStop(0, 'rgba(230,240,253,0)')
        gr.addColorStop(fade / (y1 - y0 + fade), 'rgba(230,240,253,0.86)')
        gr.addColorStop(1, 'rgba(222,234,252,0.95)')
        c.save()
        c.beginPath()
        cellPath(o, 0)
        c.clip()
        c.globalAlpha *= clamp(k * 1.5, 0, 1)
        c.fillStyle = gr
        c.fillRect(q[0], y0 - fade, q[2], y1 - y0 + fade)
        c.restore()
      }
      const ts = HEI(B.k(25), pcol(o, 'ink', '字色', '#1E3A6E'), 700, { align: 'left', maxW: q[2] - B.d(40) })
      line(g, t('l1'), q[0] + B.d(22), B.y(637), ts, k)
      line(g, t('l2'), q[0] + B.d(22), B.y(682), ts, clamp(k * 1.5 - 0.4, 0, 1))
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 02 上下分区：口播糊开铺底 + 白板 + 上口播 / 下配图两大格，左下角各一条深色半透明字幕胶囊（c02，500 × 742）
// ═══════════════════════════════════════════════════════════════════

talk({
  id: 'p49-top-bottom',
  name: '上下分区·两条字幕胶囊',
  board: { y0: 78, W: 500, H: 742, gy: [[78, 0.6], [275, 1.4], [605, 1], [820, 0.6]], fx: 1.1 },
  texts: [
    ['c1', '上方字幕', '今天和你聊聊'],
    ['c2', '下方字幕', '一起看看沿途的风景']
  ],
  rounds: [['roundMain', '格子圆角', 2.6]],
  cells: [bc(30, 105, 440, 340, face({ roundKey: 'roundMain' }), 'xy'), bc(30, 460, 440, 290, { roundKey: 'roundMain' }, 'xy')],
  under: (o, B, g) => {
    navyBg(o, B, [[250, 420, 380, 0.1]], '#8597AE', '#6A819D', '#FFFFFF')
    slot(o, g, 1, false, 'mountain')
  },
  over: (o, t, g, B) => {
    roomBack(o, [0, 1], 0.32, '#5A7392')
    frost(o, g, B, [0, 1], 20, 95, 482, 800, 3.2, 'rgba(244,246,250,0.93)')
    mod(o, 'caps', '字幕胶囊', () => {
      const fill = rgba(pcol(o, 'capCol', '字幕底颜色', '#1E262E'), 0.72)
      const q0 = cellBox(o, 0)
      const q1 = cellBox(o, 1)
      if (q0) capPill(g, B, t('c1'), q0[0] + B.d(15), q0[1] + q0[3] - B.d(41), 23, 57, fill, ap(o, 0.2, 0.5))
      if (q1) capPill(g, B, t('c2'), q1[0] + B.d(15), q1[1] + q1[3] - B.d(49), 23, 57, fill, ap(o, 0.4, 0.5))
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 03 圆形头像 + 关键词：浅蓝底 + 圆形人像（白环 + 两段首尾渐隐的蓝色进度弧，慢慢转）+ 蓝胶囊「核心观点」+ 两行深蓝大字
// + 白卡三条（深蓝圆底白图标）（c03，488 × 720）
// ═══════════════════════════════════════════════════════════════════

const ROW03 = [633, 693, 753]
const ICO03: Glyph[] = ['leaf', 'target', 'growth']

talk({
  id: 'p49-core-circle',
  name: '圆形头像·进度环·核心观点',
  board: { y0: 90, W: 488, H: 720, gy: [[90, 1], [398, 0.7], [588, 0.7], [663, 0.5], [723, 0.5], [810, 1]] },
  texts: [
    ['tag', '标签', '核心观点'],
    ['t1', '观点第一行', '保持好心态'],
    ['t2', '观点第二行', '很重要'],
    ['items', '三条（| 分隔）', '减少焦虑|专注当下|提升自己']
  ],
  cells: [bcircle(245, 249, 268, face())],
  under: (o, B) => lightBg(o, B, [[245, 250, 300, 0.7], [420, 760, 260, 0.5]], '#EEF6FE', '#E1EEFD'),
  over: (o, t, g, B) => {
    const blue = pcol(o, 'blueCol', '蓝色', '#3A84FA')
    const ink = pcol(o, 'ink', '字色', '#283B5F')
    cellRing(o, g, 0, 'rgba(255,255,255,0.95)', B.k(5), ap(o, 0, 0.5), 'rgba(58,132,250,0.28)', B.k(12))
    mod(o, 'arc', '蓝色进度环', () => {
      const q = o.cells[0]
      const k = ap(o, 0.1, 0.9)
      if (!q || k <= 0) return
      const cx = q.x + q.w / 2
      const cy = q.y + q.h / 2
      const R = q.w / 2 + B.d(9)
      const e = eo(k)
      const a0 = -Math.PI / 2 + (g.still ? 0 : o.t * 0.4)
      arcFade(g, cx, cy, R, a0, a0 + 0.13 * TAU * e, blue, B.d(4.5), 0, 0.45)
      const b0 = a0 + 0.367 * TAU
      arcFade(g, cx, cy, R, b0, b0 + 0.536 * TAU * e, blue, B.d(4.5), 0.16, 0.3)
    })
    mod(o, 'tag', '核心观点', () => {
      const ts = HEI(B.k(22), '#FFFFFF', 700, { align: 'center', maxW: B.d(260) })
      const w = Math.max(B.d(120), widest(g, [t('tag')], ts) + B.d(52))
      const h = B.d(45)
      const cx = B.x(245)
      const cy = B.y(425)
      pop(g, ap(o, 0.25, 0.45), cx, cy, () => {
        const gr = o.c.createLinearGradient(cx - w / 2, 0, cx + w / 2, 0)
        gr.addColorStop(0, '#5A98FD')
        gr.addColorStop(1, blue)
        shade(g, 'rgba(58,132,250,0.35)', B.d(10), B.d(3), () => block(g, cx - w / 2, cy - h / 2, w, h, B.d(9), gr))
        line(g, t('tag'), cx, cy + B.d(1), ts)
      })
    })
    mod(o, 'title', '观点大字', () => {
      const ts = HEI(B.k(46), ink, 900, { align: 'center', maxW: B.d(430) })
      rise(g, ap(o, 0.35, 0.55), B.d(14), () => {
        line(g, t('t1'), B.x(245), B.y(496), ts)
        line(g, t('t2'), B.x(245), B.y(557), ts)
      })
    })
    mod(o, 'list', '三条', () => {
      card(g, B.x(30), B.y(600), B.x(460) - B.x(30), B.y(795) - B.y(600), 3.6, FROST, ap(o, 0.45, 0.5))
      const ts = HEI(B.k(22), pcol(o, 'itemCol', '条目字色', '#34466A'), 600, { align: 'left', maxW: B.d(300) })
      listOf(t('items'))
        .slice(0, ROW03.length)
        .forEach((s, i) => {
          const y = B.y(ROW03[i])
          rise(g, ap(o, 0.55 + i * 0.1, 0.45), B.d(10), () => {
            disc(g, B.x(86), y, B.d(16), ink)
            glyph(g, ICO03[i], B.x(86), y, B.k(9), '#FFFFFF', { lw: B.k(2.2) })
            line(g, s, B.x(131), y + B.d(1), ts)
          })
        })
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 04 左右对照：口播糊开铺底 + 白板 + 灰「过去」/ 蓝「现在」两个胶囊 + 左右两张竖图（左边去色）+ 下面两张小卡各三条（c04，512 × 742）
// 第 0 格 = 右边「现在」（口播），第 1 格 = 左边「过去」（素材，去色）
// ═══════════════════════════════════════════════════════════════════

const ROW04 = [642, 691, 740]

talk({
  id: 'p49-then-now',
  name: '过去现在·左右对照·两列清单',
  board: { y0: 78, W: 512, H: 742, gy: [[78, 0.7], [390, 2.2], [820, 0.7]], fx: 1.1 },
  texts: [
    ['l', '左标签', '过去'],
    ['r', '右标签', '现在'],
    ['la', '左列（| 分隔）', '生活节奏快|压力大|迷茫'],
    ['ra', '右列（| 分隔）', '更自由|更健康|更开心']
  ],
  rounds: [['roundMain', '图片圆角', 2.4]],
  cells: [bc(263, 182, 213, 413, tall({ roundKey: 'roundMain' }), 'xy'), bc(37, 182, 211, 413, { roundKey: 'roundMain' }, 'xy')],
  under: (o, B, g) => {
    navyBg(o, B, [[256, 420, 380, 0.06]], '#3A526C', '#33485E', '#FFFFFF')
    slot(o, g, 1, false, 'home')
  },
  over: (o, t, g, B) => {
    roomBack(o, [0, 1], 0.45, '#22364C')
    frost(o, g, B, [0, 1], 22, 95, 490, 800, 3.2, 'rgba(234,242,250,0.9)')
    desat(o, 1, pnum(o, 'gray', '左图去色', 1, 0, 1, 0.01))
    frames(o, g, B, [0, 1], 1.5, 'rgba(255,255,255,0.85)', '')
    const ink = pcol(o, 'ink', '字色', '#2E4367')
    const side = (i: number, label: string, fill: string | CanvasGradient, items: string, k: number): void => {
      const q = cellBox(o, i)
      if (!q) return
      const cx = q[0] + q[2] / 2
      const w = Math.min(q[2] - B.d(20), B.d(178))
      const h = B.d(43)
      const y = B.y(146.5)
      pop(g, k, cx, y, () => {
        block(g, cx - w / 2, y - h / 2, w, h, h / 2, fill)
        line(g, label, cx, y + B.d(1), HEI(B.k(22), '#FFFFFF', 700, { align: 'center', maxW: w - B.d(20) }))
      })
      const k2 = ap(o, 0.4 + i * 0.1, 0.5)
      card(
        g,
        q[0],
        B.y(605),
        q[2],
        B.y(780) - B.y(605),
        2.4,
        { fill: 'rgba(247,250,254,0.92)', edge: 'rgba(255,255,255,0.95)', edgeW: 0.16, shadow: 'rgba(30,60,110,0.08)', blur: 1.6, oy: 0.4 },
        k2
      )
      const ts = HEI(B.k(22), ink, 500, { align: 'left', maxW: q[2] - B.d(60) })
      listOf(items)
        .slice(0, ROW04.length)
        .forEach((s, j) => {
          const yy = B.y(ROW04[j])
          rise(g, ap(o, 0.5 + i * 0.1 + j * 0.08, 0.4), B.d(8), () => {
            disc(g, q[0] + B.d(33), yy, B.d(3.5), ink)
            line(g, s, q[0] + B.d(52), yy + B.d(1), ts)
          })
        })
    }
    mod(o, 'left', '左边（过去）', () => side(1, t('l'), pcol(o, 'lCol', '左标签颜色', '#677687'), t('la'), ap(o, 0.15, 0.45)))
    mod(o, 'right', '右边（现在）', () => {
      const q = cellBox(o, 0)
      const b = pcol(o, 'rCol', '右标签颜色', '#54A4FD')
      let fill: string | CanvasGradient = b
      if (q) {
        const gr = o.c.createLinearGradient(q[0], 0, q[0] + q[2], 0)
        gr.addColorStop(0, b)
        gr.addColorStop(1, '#86BAFD')
        fill = gr
      }
      side(0, t('r'), fill, t('ra'), ap(o, 0.25, 0.45))
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 05 多画面网格：浅灰底 + 两列三行六格（左上口播 + 五张配图），白细边（c05，506 × 670）
// ═══════════════════════════════════════════════════════════════════

talk({
  id: 'p49-six-grid',
  name: '六宫格·口播加五图',
  board: { y0: 95, W: 506, H: 670, gy: [[95, 0.5], [218, 1], [430, 1], [642, 1], [765, 0.5]], fx: 1.15 },
  rounds: [['roundSub', '格子圆角', 2.8]],
  cells: [
    bc(36, 115, 212, 205, face({ roundKey: 'roundSub' }), 'xy'),
    bc(258, 115, 212, 205, { roundKey: 'roundSub' }, 'xy'),
    bc(36, 332, 212, 196, { roundKey: 'roundSub' }, 'xy'),
    bc(258, 332, 212, 196, { roundKey: 'roundSub' }, 'xy'),
    bc(36, 540, 212, 205, { roundKey: 'roundSub' }, 'xy'),
    bc(258, 540, 212, 205, { roundKey: 'roundSub' }, 'xy')
  ],
  under: (o, B, g) => {
    lightBg(o, B, [[253, 430, 340, 0.5]], '#F1F2F4', '#EAEDF0')
    const icons: Glyph[] = ['mountain', 'home', 'cup', 'pine', 'waves']
    icons.forEach((ic, j) => slot(o, g, j + 1, false, ic))
  },
  over: (o, _t, g, B) => frames(o, g, B, [0, 1, 2, 3, 4, 5], 3, '#FFFFFF', 'rgba(40,50,70,0.16)')
})

// ═══════════════════════════════════════════════════════════════════
// 06 文字 + 小头像：浅蓝底 + 白卡（左上压一个圆形小头像 + 蓝气泡「小贴士」）+ 两行金句 + 三条蓝勾 + 下方宽配图（白色手写 + 一笔下划）（c06，500 × 665）
// ═══════════════════════════════════════════════════════════════════

const ROW06 = [368, 422, 476]

talk({
  id: 'p49-tip-avatar',
  name: '小头像·小贴士·金句清单·配图手写',
  board: { y0: 100, W: 500, H: 665, gy: [[100, 0.5], [330, 0.6], [528, 0.4], [645, 1.5], [765, 0.5]], fx: 1.1 },
  texts: [
    ['tag', '气泡', '小贴士'],
    ['q1', '金句第一行', '坚持做一件事，'],
    ['q2', '金句第二行', '时间会给你答案。'],
    ['items', '三条（| 分隔）', '设定目标|制定计划|持续行动'],
    ['hand', '配图手写', '未来会更好！']
  ],
  rounds: [['roundSub', '配图圆角', 2.8]],
  cells: [bcircle(100, 160, 92, face()), bc(35, 540, 433, 210, { roundKey: 'roundSub' }, 'xy')],
  under: (o, B, g) => {
    lightBg(o, B, [[90, 100, 240, 0.6], [430, 700, 280, 0.45]], '#E6F5FD', '#D6EBFE')
    // 白卡垫在头像下面（头像压着卡的左上角）
    card(g, B.x(35), B.y(160), B.x(470) - B.x(35), B.y(520) - B.y(160), 3.6, FROST, ap(o, 0, 0.5))
    slot(o, g, 1, false, 'mountain')
  },
  over: (o, t, g, B) => {
    const blue = pcol(o, 'blueCol', '气泡颜色', '#379EFD')
    const ink = pcol(o, 'ink', '字色', '#1F2C4C')
    cellRing(o, g, 0, '#FFFFFF', B.k(4), ap(o, 0, 0.5), 'rgba(40,90,160,0.22)', B.k(8))
    mod(o, 'tag', '小贴士气泡', () => {
      const ts = HEI(B.k(29), '#FFFFFF', 800, { align: 'center', maxW: B.d(260) })
      const x0 = B.x(164)
      const y0 = B.y(126)
      const h = B.d(60)
      const w = Math.max(B.d(120), widest(g, [t('tag')], ts) + B.d(52))
      pop(g, ap(o, 0.15, 0.45), x0, y0 + h, () => {
        const gr = o.c.createLinearGradient(x0, y0, x0 + w, y0 + h)
        gr.addColorStop(0, '#55AEFD')
        gr.addColorStop(1, blue)
        shade(g, 'rgba(40,130,240,0.3)', B.d(10), B.d(3), () =>
          bubble(g, x0, y0, w, h, B.d(16), gr, [x0 + B.d(2), y0 + h - B.d(22), x0 + B.d(24), y0 + h - B.d(2), x0 + B.d(5), y0 + h + B.d(9)])
        )
        line(g, t('tag'), x0 + w / 2, y0 + h / 2 + B.d(1), ts)
      })
    })
    mod(o, 'quote', '金句', () => {
      const k = ap(o, 0.25, 0.6)
      const ts = HEI(B.k(32), ink, 800, { align: 'left', maxW: B.d(330) })
      line(g, t('q1'), B.x(125), B.y(240), ts, k)
      line(g, t('q2'), B.x(125), B.y(292), ts, clamp(k * 1.5 - 0.4, 0, 1))
    })
    mod(o, 'list', '三条', () => {
      const ts = HEI(B.k(24), pcol(o, 'itemCol', '条目字色', '#2A3550'), 600, { align: 'left', maxW: B.d(280) })
      const cc = pcol(o, 'checkCol', '对勾圆颜色', '#3A86F5')
      listOf(t('items'))
        .slice(0, ROW06.length)
        .forEach((s, i) => {
          const y = B.y(ROW06[i])
          rise(g, ap(o, 0.45 + i * 0.1, 0.45), B.d(10), () => {
            checkDisc(g, B.x(104), y, B.d(16), cc, '#FFFFFF')
            line(g, s, B.x(152), y + B.d(1), ts)
          })
        })
    })
    mod(o, 'hand', '配图手写', () => {
      const q = cellBox(o, 1)
      if (!q) return
      const col = pcol(o, 'handCol', '手写颜色', '#FFFFFF')
      const cx = q[0] + q[2] * 0.57
      tilt(g, cx, q[1] + q[3] * 0.61, -9, () =>
        line(g, t('hand'), 0, 0, HAND(B.k(42), col, { align: 'center', bold: 0.03, shadow: 'rgba(0,30,60,0.35)', maxW: B.d(320) }), ap(o, 0.6, 0.8))
      )
      swash(g, cx - B.d(70), q[1] + q[3] * 0.86, cx + B.d(110), q[1] + q[3] * 0.69, col, ap(o, 1.1, 0.4), B.k(3.6), 0.2)
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 07 重点强调：深灰蓝底 + 大口播（浅色细边）+ 叠在人像下沿的两块黄底大字 + 黄色小涂鸦 + 白卡三条编号（黄 / 深 / 黄）（c07，488 × 690）
// ═══════════════════════════════════════════════════════════════════

const ROW07 = [556, 627, 700]

talk({
  id: 'p49-three-details',
  name: '重点强调·黄底大字·编号清单',
  board: { y0: 75, W: 488, H: 690, gy: [[75, 0.6], [290, 2], [591, 0.3], [663, 0.3], [765, 0.6]], fx: 1.1 },
  texts: [
    ['h1', '黄底第一行', '这3个细节'],
    ['h2', '黄底第二行', '一定要注意！'],
    ['items', '三条（| 分隔）', '提前做好准备|控制时间节奏|保持积极心态']
  ],
  rounds: [['roundMain', '人像圆角', 2.6]],
  cells: [bc(22, 92, 445, 400, face({ roundKey: 'roundMain' }), 'xy')],
  under: (o, B) => navyBg(o, B, [[244, 300, 340, 0.06]], '#33434F', '#213343', '#FFFFFF'),
  over: (o, t, g, B) => {
    const yc = pcol(o, 'yCol', '黄色', '#F8DD61')
    const dk = pcol(o, 'darkCol', '深色编号', '#35444B')
    cellRing(o, g, 0, 'rgba(226,222,214,0.85)', B.k(2.5), ap(o, 0, 0.5), 'rgba(0,0,0,0.3)', B.k(10))
    mod(o, 'list', '编号清单', () => {
      const q = cellBox(o, 0)
      if (!q) return
      card(g, q[0], B.y(512), q[2], B.y(748) - B.y(512), 2.8, { fill: pcol(o, 'cardCol', '卡片颜色', '#F9FBFE'), shadow: 'rgba(0,0,0,0.3)', blur: 2.4, oy: 0.6 }, ap(o, 0.25, 0.5))
      const ts = HEI(B.k(24), pcol(o, 'itemCol', '条目字色', '#263042'), 600, { align: 'left', maxW: q[2] - B.d(140) })
      listOf(t('items'))
        .slice(0, ROW07.length)
        .forEach((s, i) => {
          const y = B.y(ROW07[i])
          const odd = i % 2 === 1
          rise(g, ap(o, 0.4 + i * 0.1, 0.45), B.d(10), () => {
            disc(g, q[0] + B.d(58), y, B.d(24), odd ? dk : yc, String(i + 1).padStart(2, '0'), HEI(B.k(22), odd ? '#FFFFFF' : '#1A1A1A', 900))
            line(g, s, q[0] + B.d(110), y + B.d(1), ts)
          })
        })
    })
    mod(o, 'hl', '黄底大字', () => {
      const ink = pcol(o, 'ink', '字色', '#1A1A1A')
      // 第二行比第一行大一号、字距更开（参考第二行明显更宽）
      const ts1 = HEI(B.k(42), ink, 900, { align: 'left', maxW: B.d(380), ls: 0.08 })
      const ts2 = HEI(B.k(44), ink, 900, { align: 'left', maxW: B.d(380), ls: 0.16 })
      const x = B.x(50)
      // 块宽 = 字宽（去掉末字后面那份字距）+ 左右留白
      const w1 = Math.max(B.d(160), widest(g, [t('h1')], ts1) - B.d(42 * 0.08) + B.d(52))
      const w2 = Math.max(B.d(160), widest(g, [t('h2')], ts2) - B.d(44 * 0.16) + B.d(52))
      const sh = 'rgba(0,0,0,0.25)'
      if (t('h1')) {
        slideIn(g, ap(o, 0.15, 0.5), -B.d(30), () => {
          shade(g, sh, B.d(10), B.d(3), () => block(g, x, B.y(380), w1, B.d(66), B.d(6), yc))
          line(g, t('h1'), x + B.d(26), B.y(419), ts1)
        })
      }
      if (t('h2')) {
        slideIn(g, ap(o, 0.28, 0.5), -B.d(30), () => {
          shade(g, sh, B.d(10), B.d(3), () => block(g, x, B.y(436), w2, B.d(71), B.d(6), yc))
          line(g, t('h2'), x + B.d(26), B.y(475), ts2)
        })
      }
      // 黄色小涂鸦（闪电折线 + 空心闪光）：第一块右边、第二块上面
      const dx = Math.min(x + w1 + B.d(62), B.x(425))
      const dy = B.y(412)
      const kd = ap(o, 0.6, 0.5)
      scribble(
        g,
        [
          [dx, dy + B.d(22)],
          [dx + B.d(10), dy - B.d(4)],
          [dx + B.d(17), dy + B.d(12)],
          [dx + B.d(30), dy - B.d(14)]
        ],
        yc,
        B.d(3.4),
        kd
      )
      sparkO(g, dx + B.d(32), dy + B.d(18), B.d(8), yc, B.d(2.4), kd, 0.5)
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 08 竖向素材 + 侧边文案：浅蓝底 + 左边竖长大图 + 右边磨砂竖条（三行深蓝大字 + 短横线 + 三个实心图标：定位 / 相机 / 心）（c08，512 × 665）
// ═══════════════════════════════════════════════════════════════════

const ROW08 = [495, 568, 640]

talk({
  id: 'p49-side-copy',
  name: '竖向大图·侧边文案·三个图标',
  board: { y0: 97, W: 512, H: 665, gy: [[97, 0.5], [180, 0.8], [440, 1], [531, 0.4], [604, 0.4], [762, 0.5]], fx: 1.1 },
  texts: [
    ['title', '文案（| 分行）', '去看|更大的|世界'],
    ['items', '三条（| 分隔）', '旅行|记录|生活']
  ],
  rounds: [['roundMain', '图片圆角', 2.4]],
  cells: [bc(37, 117, 263, 625, tall({ roundKey: 'roundMain' }), 'y')],
  under: (o, B, g) => {
    lightBg(o, B, [[400, 300, 260, 0.6], [120, 700, 280, 0.4]], '#EDF7FD', '#E5F1FE')
    // 侧边磨砂竖条（左半截垫在大图下面）
    card(g, B.x(250), B.y(117), B.x(488) - B.x(250), B.y(742) - B.y(117), 2.4, FROST, ap(o, 0, 0.5))
  },
  over: (o, t, g, B) => {
    const ink = pcol(o, 'ink', '字色', '#17365D')
    mod(o, 'title', '侧边文案', () => {
      const ts = HEI(B.k(38), ink, 500, { align: 'left', maxW: B.d(145) })
      listOf(t('title'))
        .slice(0, 3)
        .forEach((s, i) => line(g, s, B.x(343), B.y(215 + i * 57.5), ts, ap(o, 0.15 + i * 0.12, 0.5)))
      dash(g, B.x(343), B.y(385), B.d(50), ink, B.d(2.5), ap(o, 0.55, 0.4))
    })
    mod(o, 'icons', '三个图标', () => {
      const ts = HEI(B.k(22), pcol(o, 'itemCol', '条目字色', '#2A3A55'), 500, { align: 'left', maxW: B.d(80) })
      const bg = pcol(o, 'icoBg', '图标底色', '#EEF3FA')
      listOf(t('items'))
        .slice(0, ROW08.length)
        .forEach((s, i) => {
          const y = B.y(ROW08[i])
          const x = B.x(363)
          rise(g, ap(o, 0.55 + i * 0.1, 0.45), B.d(10), () => {
            disc(g, x, y, B.d(22), bg)
            if (i === 0) fillIco(g, 'pin', x, y, B.k(15.5), ink)
            else if (i === 1) camIco(g, x, y + B.d(1), B.d(16.5), ink, bg)
            else fillIco(g, 'heart', x, y + B.d(1.5), B.k(19), ink)
            line(g, s, B.x(405), y + B.d(1), ts)
          })
        })
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 09 画中画：口播糊开铺底 + 大口播（白细边）+ 右上小窗配图（白边）+ 左下深色字幕框两行 + 底下播放三角 + 进度条（跟着播放走）（c09，506 × 640）
// 参考底下的「00:12 / 01:03」时长字不画，换成进度条
// ═══════════════════════════════════════════════════════════════════

talk({
  id: 'p49-pip',
  name: '画中画·字幕框·播放进度',
  board: { y0: 85, W: 506, H: 640, gy: [[85, 0.6], [380, 2], [725, 0.6]] },
  texts: [
    ['c1', '字幕第一行', '接下来我们来看看'],
    ['c2', '字幕第二行', '这段视频的素材']
  ],
  rounds: [
    ['roundMain', '人像圆角', 2.8],
    ['roundSub', '小窗圆角', 2.8]
  ],
  // 小窗压在口播上：口播格按小窗挖洞（front），小窗素材从洞里露出来
  cells: [{ ...bc(22, 100, 461, 533, face({ roundKey: 'roundMain' }), 'y'), front: [1] }, bc(315, 120, 150, 140, { roundKey: 'roundSub' })],
  under: (o, B, g) => {
    navyBg(o, B, [[253, 380, 360, 0.06]], '#4C5F74', '#364C62', '#FFFFFF')
    slot(o, g, 1, false, 'mountain')
  },
  over: (o, t, g, B) => {
    roomBack(o, [0, 1], 0.5, '#2A3E54')
    cellRing(o, g, 0, 'rgba(255,255,255,0.85)', B.k(2.5), ap(o, 0, 0.5), 'rgba(0,0,0,0.25)', B.k(10))
    cellRing(o, g, 1, '#FFFFFF', B.k(3.5), ap(o, 0.1, 0.5), 'rgba(0,0,0,0.3)', B.k(8))
    mod(o, 'cap', '字幕框', () => {
      const q = cellBox(o, 0)
      if (!q) return
      const rows = [t('c1'), t('c2')]
      const ts = HEI(B.k(25), pcol(o, 'ink', '字色', '#FFFFFF'), 700, { align: 'left', maxW: q[2] - B.d(80) })
      const w = Math.max(B.d(200), widest(g, rows.filter(Boolean), ts) + B.d(32))
      const x = q[0] + B.d(20)
      slideIn(g, ap(o, 0.2, 0.5), -B.d(20), () => {
        block(g, x, B.y(498), w, B.d(114), B.d(12), rgba(pcol(o, 'capCol', '字幕框颜色', '#2C323C'), 0.8))
        line(g, rows[0], x + B.d(16), B.y(530), ts)
        line(g, rows[1], x + B.d(16), B.y(578), ts)
      })
    })
    mod(o, 'player', '播放进度', () => {
      const k = ap(o, 0.5, 0.5)
      const q = cellBox(o, 0)
      if (!q || k <= 0) return
      const y = B.y(676)
      o.c.save()
      o.c.globalAlpha *= clamp(k * 1.5, 0, 1)
      playTri(g, q[0] + B.d(22), y, B.d(12), '#FFFFFF')
      o.c.restore()
      progress(o, g, 0, q[0] + B.d(56), q[0] + q[2] - B.d(10), y, -1, '', 0, HEI(B.k(18), '#FFFFFF', 600), B.d(3), k)
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 10 竖屏分栏：浅灰蓝底 + 白板 + 左边竖人像（下接淡紫字卡两行深蓝字）+ 右列四张配图（c10，500 × 630）
// ═══════════════════════════════════════════════════════════════════

talk({
  id: 'p49-split-column',
  name: '竖屏分栏·人像字卡·右列四图',
  board: { y0: 85, W: 500, H: 630, gy: [[85, 0.5], [170, 1], [295, 1], [420, 1], [520, 1], [715, 0.5]], fx: 1.1 },
  texts: [
    ['t1', '字卡第一行', '生活中'],
    ['t2', '字卡第二行', '那些小确幸']
  ],
  rounds: [
    ['roundMain', '人像圆角', 2.6],
    ['roundSub', '配图圆角', 2.4]
  ],
  cells: [
    bc(35, 108, 255, 442, tall({ roundKey: 'roundMain' }), 'y'),
    bc(305, 112, 160, 113, { roundKey: 'roundSub' }, 'y'),
    bc(305, 237, 160, 113, { roundKey: 'roundSub' }, 'y'),
    bc(305, 362, 160, 118, { roundKey: 'roundSub' }, 'y'),
    bc(305, 492, 160, 196, { roundKey: 'roundSub' }, 'y')
  ],
  under: (o, B, g) => {
    lightBg(o, B, [[250, 300, 300, 0.5], [250, 720, 300, 0.5]], '#F3F6F9', '#E6ECF9')
    card(g, B.x(22), B.y(98), B.x(480) - B.x(22), B.y(702) - B.y(98), 3.2, FROST, ap(o, 0, 0.5))
    const icons: Glyph[] = ['food', 'flower', 'home', 'sun']
    icons.forEach((ic, j) => slot(o, g, j + 1, false, ic))
  },
  over: (o, t, g, B) => {
    frames(o, g, B, [1, 2, 3, 4], 2, 'rgba(255,255,255,0.9)', 'rgba(40,60,110,0.12)')
    mod(o, 'note', '字卡', () => {
      const q = cellBox(o, 0)
      if (!q) return
      const k = ap(o, 0.2, 0.55)
      rise(g, k, B.d(14), () => {
        const y0 = B.y(558)
        const h = B.y(690) - y0
        const gr = o.c.createLinearGradient(0, y0, 0, y0 + h)
        gr.addColorStop(0, pcol(o, 'noteCol', '字卡颜色', '#E6EAFD'))
        gr.addColorStop(1, '#D9E2FD')
        block(g, q[0], y0, q[2], h, B.d(12), gr)
        const ts = HEI(B.k(30), pcol(o, 'ink', '字色', '#24356A'), 800, { align: 'left', maxW: q[2] - B.d(40) })
        line(g, t('t1'), q[0] + B.d(23), B.y(603), ts)
        line(g, t('t2'), q[0] + B.d(23), B.y(650), ts)
      })
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 11 对话式：浅蓝底 + 左上圆头像（口播）+ 白色提问气泡 + 右边蓝色回答气泡 + 右圆头像（第二人，没放素材 = 人形占位）
// + 宽配图 + 底下三个翻页圆点（轮流亮）（c11，488 × 620）
// ═══════════════════════════════════════════════════════════════════

const DOT11 = [215, 243, 272]

talk({
  id: 'p49-chat',
  name: '对话气泡·两个头像·配图',
  board: { y0: 105, W: 488, H: 620, gy: [[105, 0.6], [268, 0.5], [420, 0.4], [546, 1.5], [725, 0.6]], fx: 1.1 },
  texts: [
    ['q1', '提问第一行', '你平时喜欢'],
    ['q2', '提问第二行', '什么样的生活？'],
    ['a1', '回答第一行', '我喜欢简单、自由'],
    ['a2', '回答第二行', '有温度的生活~']
  ],
  rounds: [['roundSub', '配图圆角', 2.8]],
  cells: [bcircle(75, 175, 76, face()), bcircle(422, 318, 66, { anim: 'fade' }), bc(35, 448, 420, 197, { roundKey: 'roundSub' }, 'xy')],
  under: (o, B, g) => {
    lightBg(o, B, [[244, 300, 300, 0.5]], '#EDF5FD', '#E3EFFD')
    slot(o, g, 1, false, 'user')
    slot(o, g, 2, false, 'mountain')
  },
  over: (o, t, g, B) => {
    cellRing(o, g, 0, '#FFFFFF', B.k(3), ap(o, 0, 0.5), 'rgba(40,90,160,0.2)', B.k(6))
    cellRing(o, g, 1, '#FFFFFF', B.k(3), ap(o, 0.35, 0.5), 'rgba(40,90,160,0.2)', B.k(6))
    frames(o, g, B, [2], 2, 'rgba(255,255,255,0.9)', 'rgba(40,70,130,0.16)')
    mod(o, 'ask', '提问气泡', () => {
      const rows = [t('q1'), t('q2')]
      const ts = HEI(B.k(26), pcol(o, 'askInk', '提问字色', '#3A4560'), 500, { align: 'left', maxW: B.d(300) })
      const x0 = B.x(133)
      const y0 = B.y(143)
      const h = B.d(104)
      const w = Math.max(B.d(180), widest(g, rows.filter(Boolean), ts) + B.d(66))
      const k = ap(o, 0.15, 0.5)
      slideIn(g, k, -B.d(20), () => {
        shade(g, 'rgba(40,80,150,0.12)', B.d(12), B.d(3), () =>
          bubble(g, x0, y0, w, h, B.d(16), rgba(pcol(o, 'askCol', '提问气泡颜色', '#FFFFFF'), 0.97), [x0 + B.d(1), y0 + B.d(20), x0 + B.d(1), y0 + B.d(42), x0 - B.d(12), y0 + B.d(28)])
        )
        line(g, rows[0], x0 + B.d(25), y0 + B.d(30), ts, k)
        line(g, rows[1], x0 + B.d(25), y0 + B.d(71), ts, clamp(k * 1.5 - 0.4, 0, 1))
      })
    })
    mod(o, 'reply', '回答气泡', () => {
      const rows = [t('a1'), t('a2')]
      const ts = HEI(B.k(26), '#FFFFFF', 500, { align: 'left', maxW: B.d(300) })
      const x1 = B.x(368)
      const y0 = B.y(285)
      const h = B.d(107)
      const w = Math.max(B.d(180), widest(g, rows.filter(Boolean), ts) + B.d(52))
      const x0 = x1 - w
      const k = ap(o, 0.45, 0.5)
      slideIn(g, k, B.d(20), () => {
        const b = pcol(o, 'replyCol', '回答气泡颜色', '#5998FE')
        const gr = o.c.createLinearGradient(x0, y0, x1, y0 + h)
        gr.addColorStop(0, '#6EA8FE')
        gr.addColorStop(1, b)
        shade(g, 'rgba(60,120,240,0.28)', B.d(12), B.d(4), () =>
          bubble(g, x0, y0, w, h, B.d(16), gr, [x1 - B.d(1), y0 + B.d(18), x1 - B.d(1), y0 + B.d(40), x1 + B.d(12), y0 + B.d(27)])
        )
        line(g, rows[0], x0 + B.d(24), y0 + B.d(35), ts, k)
        line(g, rows[1], x0 + B.d(24), y0 + B.d(77), ts, clamp(k * 1.5 - 0.4, 0, 1))
      })
    })
    mod(o, 'dots', '翻页圆点', () => {
      const k = ap(o, 0.6, 0.4)
      if (k <= 0) return
      const on = g.still ? 0 : Math.floor(o.t / 1.6) % DOT11.length
      const hot = pcol(o, 'dotCol', '圆点颜色', '#4A8FF8')
      o.c.save()
      o.c.globalAlpha *= clamp(k * 1.5, 0, 1)
      DOT11.forEach((x, i) => disc(g, B.x(x), B.y(696), B.d(6), i === on ? hot : i === (on + 1) % DOT11.length ? '#A9C8F8' : '#CFE0F8'))
      o.c.restore()
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 12 圆角卡片 + 标签：灰绿底 + 大白卡（上大图 + 左上白标签「旅行」、两行黑字标题、短横线、三张小图）（c12，512 × 635）
// ═══════════════════════════════════════════════════════════════════

talk({
  id: 'p49-tag-card',
  name: '圆角卡片·标签·标题·三张小图',
  board: { y0: 82, W: 512, H: 635, gy: [[82, 0.5], [250, 2], [540, 0.4], [611, 0.8], [717, 0.5]], fx: 1.1 },
  texts: [
    ['tag', '标签', '旅行'],
    ['t1', '标题第一行', '最美的风景'],
    ['t2', '标题第二行', '总在路上']
  ],
  rounds: [
    ['roundMain', '大图圆角', 2.8],
    ['roundSub', '小图圆角', 2.4]
  ],
  cells: [
    bc(52, 122, 413, 253, face({ roundKey: 'roundMain' }), 'xy'),
    bc(52, 553, 128, 117, { roundKey: 'roundSub' }, 'xy'),
    bc(195, 553, 127, 117, { roundKey: 'roundSub' }, 'xy'),
    bc(337, 553, 128, 117, { roundKey: 'roundSub' }, 'xy')
  ],
  under: (o, B, g) => {
    lightBg(o, B, [[256, 400, 340, 0.35]], '#DFE5DA', '#D6DED0')
    card(g, B.x(30), B.y(100), B.x(488) - B.x(30), B.y(697) - B.y(100), 3.2, { fill: pcol(o, 'cardCol', '卡片颜色', '#FBFDFD'), shadow: 'rgba(60,80,60,0.14)', blur: 3, oy: 0.8 }, ap(o, 0, 0.5))
    const icons: Glyph[] = ['mountain', 'waves', 'flower']
    icons.forEach((ic, j) => slot(o, g, j + 1, false, ic))
  },
  over: (o, t, g, B) => {
    const ink = pcol(o, 'ink', '字色', '#1C2836')
    mod(o, 'tag', '标签', () => {
      const q = cellBox(o, 0)
      if (!q || !t('tag')) return
      const ts = HEI(B.k(24), ink, 600, { align: 'center', maxW: B.d(200) })
      const w = Math.max(B.d(70), widest(g, [t('tag')], ts) + B.d(44))
      const h = B.d(47)
      const x = q[0] + B.d(18)
      const y = q[1] + B.d(44)
      pop(g, ap(o, 0.2, 0.45), x + w / 2, y, () => {
        shade(g, 'rgba(0,0,0,0.12)', B.d(8), B.d(2), () => block(g, x, y - h / 2, w, h, h / 2, rgba(pcol(o, 'tagCol', '标签颜色', '#FFFFFF'), 0.96)))
        line(g, t('tag'), x + w / 2, y + B.d(1), ts)
      })
    })
    mod(o, 'title', '标题', () => {
      const k = ap(o, 0.3, 0.6)
      const ts = HEI(B.k(32), ink, 800, { align: 'left', maxW: B.d(400) })
      line(g, t('t1'), B.x(55), B.y(426), ts, k)
      line(g, t('t2'), B.x(55), B.y(472), ts, clamp(k * 1.5 - 0.4, 0, 1))
      dash(g, B.x(55), B.y(520), B.d(62), ink, B.d(3), ap(o, 0.7, 0.4))
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 13 课程 / 教学：米白底 + 左边竖人像 + 下面一张配图 + 右边「今天的内容」+ 四条编号圈目录 + 手写「一起进步！」+ 一笔带箭头的下划线（c13，506 × 580）
// ═══════════════════════════════════════════════════════════════════

const ROW13 = [214, 276, 338, 399]

talk({
  id: 'p49-course',
  name: '课程目录·编号圈·手写一起进步',
  board: { y0: 95, W: 506, H: 580, gy: [[95, 0.5], [245, 0.5], [307, 0.5], [369, 0.5], [600, 1], [675, 0.5]], fx: 1.1 },
  texts: [
    ['head', '小标题', '今天的内容'],
    ['items', '目录（| 分隔）', '基础知识|实操演示|常见问题|总结回顾'],
    ['hand', '手写', '一起进步！']
  ],
  rounds: [['roundMain', '图片圆角', 2.6]],
  cells: [bc(38, 117, 200, 303, tall({ roundKey: 'roundMain' }), 'xy'), bc(38, 440, 200, 195, { roundKey: 'roundMain' }, 'xy')],
  under: (o, B, g) => {
    lightBg(o, B, [[253, 380, 320, 0.5]], '#F8F3EC', '#F6F0E8')
    card(
      g,
      B.x(20),
      B.y(100),
      B.x(495) - B.x(20),
      B.y(660) - B.y(100),
      3.2,
      { fill: 'rgba(255,255,255,0.45)', edge: 'rgba(255,255,255,0.7)', edgeW: 0.16, shadow: 'rgba(120,90,60,0.08)', blur: 3, oy: 0.6 },
      ap(o, 0, 0.5)
    )
    slot(o, g, 1, false, 'book')
  },
  over: (o, t, g, B) => {
    const ink = pcol(o, 'ink', '字色', '#1F2D4D')
    mod(o, 'head', '小标题', () => line(g, t('head'), B.x(275), B.y(150), HEI(B.k(27), ink, 900, { align: 'left', maxW: B.d(210) }), ap(o, 0.1, 0.5)))
    mod(o, 'list', '编号目录', () => {
      const ts = HEI(B.k(22), pcol(o, 'itemCol', '条目字色', '#2C3A50'), 600, { align: 'left', maxW: B.d(150) })
      listOf(t('items'))
        .slice(0, ROW13.length)
        .forEach((s, i) => {
          const y = B.y(ROW13[i])
          const x = B.x(292.5)
          const n = String(i + 1).padStart(2, '0')
          rise(g, ap(o, 0.25 + i * 0.1, 0.45), B.d(10), () => {
            // 第一条细环，后面几条粗环（参考就是这样分的）
            if (i === 0) disc(g, x, y, B.d(17), '#FFFFFF', n, HEI(B.k(18), ink, 900), ink, B.d(2.6))
            else disc(g, x, y, B.d(16), '#FFFFFF', n, HEI(B.k(15), ink, 900), ink, B.d(6))
            line(g, s, B.x(340), y + B.d(1), ts)
          })
        })
    })
    mod(o, 'hand', '手写', () => {
      const k = ap(o, 0.7, 0.8)
      tilt(g, B.x(360), B.y(527), -10, () => line(g, t('hand'), 0, 0, HAND(B.k(36), ink, { align: 'center', bold: 0.03, maxW: B.d(200) }), k))
      const k2 = ap(o, 1.1, 0.5)
      if (k2 > 0) disc(g, B.x(290), B.y(583), B.d(3.5), ink)
      arrowQ(g, B.x(292), B.y(582), B.x(360), B.y(566), B.x(432), B.y(546), ink, B.d(2.6), k2)
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 14 对比前后：浅灰蓝底 + 白卡（左「以前」去色 / 右「现在」两张竖人像 + 中间白圆箭头 + 深色 / 蓝色胶囊）+ 黑字标题 + 两边带箭头细线的副标题（c14，500 × 580）
// 第 0 格 = 右边「现在」（口播），第 1 格 = 左边「以前」（素材，去色）
// ═══════════════════════════════════════════════════════════════════

talk({
  id: 'p49-before-after',
  name: '以前现在·人像对比·箭头',
  board: { y0: 70, W: 500, H: 580, gy: [[70, 0.6], [280, 2], [500, 0.4], [565, 0.3], [650, 0.6]], fx: 1.1 },
  texts: [
    ['l', '左标签', '以前'],
    ['r', '右标签', '现在'],
    ['title', '标题', '改变从现在开始'],
    ['sub', '副标题', '更好的自己 · 从行动开始']
  ],
  rounds: [['roundMain', '人像圆角', 2.6]],
  cells: [bc(255, 93, 207, 375, tall({ roundKey: 'roundMain' }), 'xy'), bc(38, 93, 207, 375, { roundKey: 'roundMain' }, 'xy')],
  under: (o, B, g) => {
    lightBg(o, B, [[250, 300, 320, 0.5]], '#F0F4F8', '#E9EEF4')
    card(g, B.x(22), B.y(85), B.x(478) - B.x(22), B.y(560) - B.y(85), 3.2, FROST, ap(o, 0, 0.5))
    slot(o, g, 1, false, 'user')
  },
  over: (o, t, g, B) => {
    desat(o, 1, pnum(o, 'gray', '左图去色', 1, 0, 1, 0.01))
    const q0 = cellBox(o, 0)
    const q1 = cellBox(o, 1)
    const pill = (q: [number, number, number, number] | undefined, s: string, cx: (q: [number, number, number, number]) => number, fill: string, k: number): void => {
      if (!q || !s) return
      const ts = HEI(B.k(24), '#FFFFFF', 700, { align: 'center', maxW: B.d(160) })
      const w = Math.max(B.d(117), widest(g, [s], ts) + B.d(44))
      const h = B.d(45)
      const x = cx(q)
      const y = q[1] + q[3] - B.d(35)
      pop(g, k, x, y, () => {
        shade(g, 'rgba(0,0,0,0.18)', B.d(8), B.d(2), () => block(g, x - w / 2, y - h / 2, w, h, B.d(14), fill))
        line(g, s, x, y + B.d(1), ts)
      })
    }
    mod(o, 'pills', '以前 / 现在', () => {
      pill(q1, t('l'), (q) => q[0] + B.d(75), rgba(pcol(o, 'lCol', '左标签颜色', '#28323E'), 0.88), ap(o, 0.2, 0.45))
      pill(q0, t('r'), (q) => q[0] + q[2] - B.d(77), pcol(o, 'rCol', '右标签颜色', '#1B74FE'), ap(o, 0.3, 0.45))
    })
    mod(o, 'arrow', '中间箭头', () => {
      if (!q0 || !q1) return
      const x = (q1[0] + q1[2] + q0[0]) / 2
      const y = q0[1] + q0[3] * 0.512
      const col = pcol(o, 'arrowCol', '箭头颜色', '#2C5FB0')
      pop(g, ap(o, 0.35, 0.45), x, y, () => {
        shade(g, 'rgba(30,60,110,0.22)', B.d(10), B.d(3), () => disc(g, x, y, B.d(24), '#FFFFFF'))
        const c = o.c
        c.save()
        c.strokeStyle = col
        c.lineWidth = B.d(3)
        c.lineCap = 'round'
        c.beginPath()
        c.moveTo(x - B.d(9), y)
        c.lineTo(x + B.d(8), y)
        c.stroke()
        c.restore()
        arrowHead(g, x + B.d(9), y, 0, B.d(8), col, B.d(3))
      })
    })
    mod(o, 'title', '标题', () =>
      rise(g, ap(o, 0.45, 0.5), B.d(12), () => line(g, t('title'), B.x(250), B.y(527), HEI(B.k(34), pcol(o, 'ink', '字色', '#1C2433'), 900, { align: 'center', maxW: B.d(420) })))
    )
    mod(o, 'sub', '副标题', () => {
      const k = ap(o, 0.6, 0.5)
      const s = t('sub')
      if (!s || k <= 0) return
      const ts = HEI(B.k(22), pcol(o, 'subCol', '副标题颜色', '#4A5568'), 500, { align: 'center', maxW: B.d(330), ls: 0.03 })
      const cx = B.x(250)
      const y = B.y(592)
      line(g, s, cx, y, ts, k)
      const hw = widest(g, [s], ts) / 2
      const lc = pcol(o, 'lineCol', '两边线条', '#3A5F96')
      const L = B.d(40) * eo(k)
      const lw = B.d(2)
      const xl = cx - hw - B.d(16)
      const xr = cx + hw + B.d(16)
      const c = o.c
      c.save()
      c.strokeStyle = lc
      c.lineWidth = Math.max(1, lw)
      c.lineCap = 'round'
      c.beginPath()
      c.moveTo(xl - L, y)
      c.lineTo(xl, y)
      c.moveTo(xr + L, y)
      c.lineTo(xr, y)
      c.stroke()
      c.restore()
      if (k >= 1) {
        arrowHead(g, xl, y, 0, B.d(5), lc, lw)
        arrowHead(g, xr, y, Math.PI, B.d(5), lc, lw)
      }
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 15 纯素材展示：浅蓝灰底 + 磨砂白板 + 两列三行六张图（行高 136 / 152 / 189），白细边（c15，488 × 560）
// ═══════════════════════════════════════════════════════════════════

talk({
  id: 'p49-photo-wall',
  name: '纯素材·六图拼墙',
  board: { y0: 80, W: 488, H: 560, gy: [[80, 0.5], [170, 1], [326, 1.1], [508, 1.4], [640, 0.5]], fx: 1.15 },
  rounds: [['roundSub', '格子圆角', 2.6]],
  cells: [
    bc(42, 102, 196, 136, { roundKey: 'roundSub' }, 'xy'),
    bc(250, 102, 196, 136, { roundKey: 'roundSub' }, 'xy'),
    bc(42, 250, 196, 152, { roundKey: 'roundSub' }, 'xy'),
    bc(250, 250, 196, 152, { roundKey: 'roundSub' }, 'xy'),
    bc(42, 414, 196, 189, { roundKey: 'roundSub' }, 'xy'),
    bc(250, 414, 196, 189, { roundKey: 'roundSub' }, 'xy')
  ],
  under: (o, B, g) => {
    lightBg(o, B, [[244, 360, 320, 0.5]], '#F0F4FA', '#E8EEF7')
    card(g, B.x(25), B.y(88), B.x(463) - B.x(25), B.y(618) - B.y(88), 3.2, FROST, ap(o, 0, 0.5))
    const icons: Glyph[] = ['flower', 'home', 'waves', 'pine', 'cup']
    icons.forEach((ic, j) => slot(o, g, j + 1, false, ic))
  },
  over: (o, _t, g, B) => frames(o, g, B, [0, 1, 2, 3, 4, 5], 2.5, '#FFFFFF', 'rgba(40,60,100,0.14)')
})

// ═══════════════════════════════════════════════════════════════════
// 16 结尾 / 关注引导：口播糊开铺底 + 大口播（磨砂细边）+ 下沿深色字幕框两行白字 + 黄心 + 点赞 / 收藏 / 关注三个白色图标（c16，512 × 600）
// ═══════════════════════════════════════════════════════════════════

const X16 = [122, 258, 397]

talk({
  id: 'p49-follow-end',
  name: '结尾·字幕框·点赞收藏关注',
  board: { y0: 70, W: 512, H: 600, gy: [[70, 0.6], [300, 2], [670, 0.6]], fx: 1.1 },
  texts: [
    ['c1', '字幕第一行', '如果你也喜欢这样的内容'],
    ['c2', '字幕第二行', '记得点赞 关注哦'],
    ['btns', '三个按钮（| 分隔）', '点赞|收藏|关注']
  ],
  rounds: [['roundMain', '人像圆角', 2.8]],
  cells: [bc(37, 88, 446, 424, face({ roundKey: 'roundMain' }), 'y')],
  under: (o, B) => navyBg(o, B, [[256, 300, 360, 0.06]], '#4A545A', '#434E56', '#FFFFFF'),
  over: (o, t, g, B) => {
    roomBack(o, [0], 0.55, '#2F3A42')
    cellRing(o, g, 0, 'rgba(255,255,255,0.35)', B.k(4), ap(o, 0, 0.5), 'rgba(0,0,0,0.3)', B.k(12))
    mod(o, 'cap', '字幕框', () => {
      const q = cellBox(o, 0)
      if (!q) return
      const ts = HEI(B.k(25), pcol(o, 'ink', '字色', '#FFFFFF'), 700, { align: 'center', maxW: q[2] - B.d(80) })
      const cx = q[0] + q[2] / 2
      const s2 = t('c2')
      const w2 = s2 ? widest(g, [s2], ts) : 0
      rise(g, ap(o, 0.2, 0.55), B.d(14), () => {
        block(g, q[0] + B.d(13), B.y(385), q[2] - B.d(26), B.d(125), B.d(12), rgba(pcol(o, 'capCol', '字幕框颜色', '#1E2C3A'), 0.86))
        line(g, t('c1'), cx, B.y(428), ts)
        line(g, s2, cx - B.d(16), B.y(470), ts)
        if (s2) fillIco(g, 'heart', cx - B.d(16) + w2 / 2 + B.d(24), B.y(471) + bob(o, 1.6, 0, B.d(2)), B.k(13), pcol(o, 'heartCol', '爱心颜色', '#F6CD3B'))
      })
    })
    mod(o, 'btns', '互动按钮', () => {
      const col = pcol(o, 'btnCol', '按钮颜色', '#FFFFFF')
      const ts = HEI(B.k(19), col, 600, { align: 'center', maxW: B.d(90) })
      listOf(t('btns'))
        .slice(0, X16.length)
        .forEach((s, i) => {
          const x = B.x(X16[i])
          const y = B.y(572)
          pop(g, ap(o, 0.5 + i * 0.12, 0.45), x, y, () => {
            if (i === 0) fillIco(g, 'thumb', x, y, B.k(21), col)
            else if (i === 1) fillIco(g, 'star', x, y, B.k(22), col)
            else {
              const c = o.c
              c.save()
              c.strokeStyle = col
              c.lineWidth = B.d(6)
              c.lineCap = 'round'
              c.beginPath()
              c.moveTo(x - B.d(19), y)
              c.lineTo(x + B.d(19), y)
              c.moveTo(x, y - B.d(19))
              c.lineTo(x, y + B.d(19))
              c.stroke()
              c.restore()
            }
            line(g, s, x, y + B.d(48), ts)
          })
        })
    })
  }
})
