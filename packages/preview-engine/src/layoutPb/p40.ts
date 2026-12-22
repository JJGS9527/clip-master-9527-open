/**
 * 排版 · 口播出镜 P40（「排版参考1/口播/抖音口播视频布局模板合集.png」：12 款抖音口播布局，暖色房间 + 白细边圆角配图）。
 * 图集每格外面那道圆角细框是图集自己的格子，不画；格子下面没有编号说明。
 *
 * 版面：每格放大 2 倍（_tmp_pb/p40/cNN.png，kb/boxes.json 量的框），量法见 talkKit.ts。
 * 这 12 张都比 9:16 瘦：9:16 下版面按高撑满，左右空出来的一点按 gx 插；贴右边的配图列（02 / 03 / 05 / 09 / 11）
 * 把空余插在配图列左边，横屏 / 方屏也贴着右边。04 两格用贴边 + 宽高比上限：9:16 撑满宽，横屏仍是居中一栏。
 * 分格款（04 / 06）格子之间露出来的是糊掉的房间（blurBack），12 是整屏口播 + 圆外虚化压暗。
 * 配图格 = 上层轨道（没放素材时露出占位）；整屏口播上叠配图的人物格写 front 挖洞。
 */
import { TAU, clamp, rgba, rrSub } from '../stickerPack/kit'
import { type TS, brushBlock, eo, line, swash, textW } from './els'
import {
  HEI,
  type BM,
  type CardLook,
  type G,
  type Glyph,
  type O,
  type RefCell,
  ap,
  bc,
  blurBack,
  burst,
  card,
  cellBox,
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
  talk
} from './talkKit'

/** 字：深藏青；黑字（黄底上） */
const NAVY = '#1B2944'
const INK = '#141414'
/** 蓝（标签 / 描边 / 勾）、黄（笔刷 / 编号圆）、浅蓝（标签） */
const BLUE = '#2F7BF5'
const BLUE2 = '#1E5EE0'
const YEL = '#FFD21F'
const YEL2 = '#FFE033'
const SKY = '#BFD9FF'
/** 深藏青半透明（按钮块 / 清单框） */
const DEEP = 'rgba(16,27,48,0.84)'

/** 偏方的大人像格按人脸取景 */
const face = (x: Partial<RefCell> = {}): Partial<RefCell> => ({ role: 'face', ring: false, anim: 'none', ...x })

/** 整屏口播 + 上面叠配图：人物格最后画，按 front 那几格挖洞 */
const hostUnder = (W: number, H: number, front: number[]) => ({ ...bc(0, 0, W, H, { anim: 'none' }, 'xy', 'lrtb'), front })

/** 暖灰底（虚化铺底拿不到画面时露出来） */
function bg(o: O, B: BM): void {
  lightBg(o, B, [[220, 300, 320, 0.3]], '#A39B92', '#5E5751', '#D9D2C9')
}

/** 格子缝里的糊房间：人像格（第 0 格）的画面放大虚化铺满，keep 这几格不动 */
function room(o: O, keep: number[], dim = 0.22): void {
  blurBack(o, keep, pnum(o, 'blur', '背景虚化', 3.2, 0, 8, 0.1), pnum(o, 'dim', '背景压暗', dim, 0, 0.9, 0.01), '#1E1A17', cellBox(o, 0))
}

/** 白细边（参考配图一圈 ≈3px 白边） */
function frames(o: O, g: G, B: BM, idx: number[], lw = 3): void {
  const col = pcol(o, 'frameCol', '白边颜色', '#FFFFFF')
  const k = ap(o, 0, 0.5)
  idx.forEach((i) => cellRing(o, g, i, col, B.k(lw), k, 'rgba(0,0,0,0.18)', B.k(6)))
}

/** 白卡 */
function frost(B: BM, fill: string, a = 0.94): CardLook {
  return { fill: rgba(fill, a), sheen: 0, edge: 'rgba(255,255,255,0.95)', edgeW: B.k(1.5), shadow: 'rgba(20,30,50,0.25)', blur: B.k(16), oy: B.k(5) }
}

/** 斜着画（以 x, y 为中心转 deg 度；里面按 0, 0 画） */
function tilt(g: G, x: number, y: number, deg: number, fn: () => void): void {
  const c = g.c
  c.save()
  c.translate(x, y)
  c.rotate((deg * Math.PI) / 180)
  fn()
  c.restore()
}

/** 圆角块（fill 底色，edge 描边色，ew 描边宽，像素） */
function block(g: G, x: number, y: number, w: number, h: number, r: number, fill: string, edge = '', ew = 0): void {
  const c = g.c
  c.save()
  c.beginPath()
  rrSub(c, x, y, w, h, r)
  c.fillStyle = fill
  c.fill()
  if (edge && ew > 0) {
    c.strokeStyle = edge
    c.lineWidth = ew
    c.stroke()
  }
  c.restore()
}

/** 黑半透明字幕底（颜色 / 不透明度可调） */
const boxFill = (o: O, a: number): string => rgba(pcol(o, 'boxCol', '字幕底颜色', '#000000'), pnum(o, 'boxA', '字幕底不透明度', a, 0, 1, 0.01))

/** 几行字里最宽那行（像素，不超过 maxW） */
function widest(g: G, rows: string[], ts: TS): number {
  return Math.max(0, ...rows.map((s) => Math.min(textW(g, s, ts), ts.maxW ?? Number.POSITIVE_INFINITY)))
}

/**
 * 横屏 / 方屏里横跨插缝的条：两头按版面落位会被拉得很长，宽度封顶在原宽 × cap，按两头中点居中。
 * 返回 [左, 宽]（像素）
 */
function span(B: BM, x0: number, x1: number, cap = 1.3): [number, number] {
  const a = B.x(x0)
  const b = B.x(x1)
  const w = Math.min(b - a, B.d(x1 - x0) * cap)
  return [(a + b) / 2 - w / 2, w]
}

// ═══════════════════════════════════════════════════════════════════
// 01 整屏口播 + 黑半透明圆角字幕框（两行居中白字）（c01，460 × 874）
// ═══════════════════════════════════════════════════════════════════

talk({
  id: 'p40-box-two',
  name: '整屏口播·黑底双行字幕框',
  board: { W: 460, H: 874 },
  texts: [
    ['l1', '第一行', '今天想和大家分享一下'],
    ['l2', '第二行', '我最近的一些心得体会']
  ],
  cells: [host()],
  over: (o, t, g, B) => {
    mod(o, 'box', '字幕框', () => {
      const ts = HEI(B.k(32.5), pcol(o, 'ink', '字色', '#FFFFFF'), 600, { align: 'center', maxW: B.d(400) })
      const rows = [t('l1'), t('l2')]
      const w = Math.max(B.d(240), widest(g, rows, ts) + B.d(38))
      const cx = B.x(234)
      rise(g, ap(o, 0.1, 0.55), B.d(18), () => {
        block(g, cx - w / 2, B.y(687), w, B.d(112), B.d(12), boxFill(o, 0.7))
        rows.forEach((s, i) => line(g, s, cx, B.y(718 + i * 50), ts))
      })
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 02 整屏口播 + 右列三张配图 + 底部白卡（左上蓝条、右下黄条）（c02，450 × 874）
// ═══════════════════════════════════════════════════════════════════

const COL02: Array<[number, number]> = [
  [72, 241],
  [256, 437],
  [452, 620]
]

talk({
  id: 'p40-side-three-card',
  name: '整屏口播·右列三张配图·白卡字幕',
  // 横屏 / 方屏：空余插在配图列左边（配图列贴右边）
  board: { W: 450, H: 874, gx: [[270, 1]] },
  texts: [
    ['l1', '第一行', '在这次旅行中'],
    ['l2', '第二行', '我最喜欢的就是这片湖泊']
  ],
  rounds: [['roundSub', '配图圆角', 2.7]],
  cells: [hostUnder(450, 874, [1, 2, 3]), ...COL02.map(([y0, y1]) => bc(286, y0, 146, y1 - y0, { roundKey: 'roundSub' }))],
  under: (o, _B, g) => {
    const icons: Glyph[] = ['mountain', 'image', 'sun']
    icons.forEach((ic, j) => slot(o, g, j + 1, false, ic))
  },
  over: (o, t, g, B) => {
    const c = o.c
    frames(o, g, B, [1, 2, 3])
    mod(o, 'card', '白卡字幕', () => {
      const [x0, w] = span(B, 27, 424)
      const y0 = B.y(701)
      const h = B.d(117)
      const r = B.d(12)
      slideIn(g, ap(o, 0.15, 0.55), -B.d(30), () => {
        card(g, x0, y0, w, h, B.k(12), frost(B, pcol(o, 'cardCol', '卡片颜色', '#FFFFFF'), 0.93), 1)
        // 左边上半一道蓝条（绕进左上圆角）、右边下半一道黄条
        c.save()
        c.beginPath()
        rrSub(c, x0, y0, w, h, r)
        c.clip()
        c.beginPath()
        c.moveTo(x0, y0 + h * 0.46)
        c.lineTo(x0, y0 + r)
        c.arcTo(x0, y0, x0 + r, y0, r)
        c.lineTo(x0 + r + B.d(6), y0)
        c.strokeStyle = pcol(o, 'barA', '左上条颜色', BLUE)
        c.lineWidth = B.d(12)
        c.stroke()
        c.fillStyle = pcol(o, 'barB', '右下条颜色', YEL)
        c.fillRect(x0 + w - B.d(5), y0 + h * 0.58, B.d(5), h * 0.36)
        c.restore()
        const ts = HEI(B.k(28.5), pcol(o, 'ink', '字色', NAVY), 700, { align: 'left', maxW: w - B.d(50) })
        line(g, t('l1'), x0 + B.d(33), B.y(736), ts)
        line(g, t('l2'), x0 + B.d(33), B.y(784), ts)
      })
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 03 整屏口播 + 右上一张配图 + 黑半透明字幕框（两行左对齐）（c03，436 × 874）
// ═══════════════════════════════════════════════════════════════════

talk({
  id: 'p40-corner-photo-box',
  name: '整屏口播·右上配图·黑底字幕框',
  board: { W: 436, H: 874, gx: [[240, 1]] },
  texts: [
    ['l1', '第一行', '这个地方真的太美了'],
    ['l2', '第二行', '简直像画一样']
  ],
  rounds: [['roundSub', '配图圆角', 2.8]],
  cells: [hostUnder(436, 874, [1]), bc(263, 46, 156, 156, { roundKey: 'roundSub' })],
  under: (o, _B, g) => slot(o, g, 1, false, 'mountain'),
  over: (o, t, g, B) => {
    frames(o, g, B, [1])
    mod(o, 'box', '字幕框', () => {
      const ts = HEI(B.k(32), pcol(o, 'ink', '字色', '#FFFFFF'), 600, { align: 'left', maxW: B.d(340) })
      const rows = [t('l1'), t('l2')]
      const w = Math.max(B.d(220), widest(g, rows, ts) + B.d(39))
      // 框按原来两头的中点居中（横屏不跟着插缝拉长）
      const cx = (B.x(70) + B.x(388)) / 2
      const x0 = cx - w / 2
      rise(g, ap(o, 0.15, 0.55), B.d(18), () => {
        block(g, x0, B.y(705), w, B.d(113), B.d(10), boxFill(o, 0.68))
        rows.forEach((s, i) => line(g, s, x0 + B.d(18), B.y(736 + i * 50), ts))
      })
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 04 上方人像 + 下方配图 + 配图上黑底字幕条（c04，392 × 874）
// 两格贴左右边 + 宽高比上限：9:16 撑满宽（两格一样宽），横屏 / 方屏收成居中一栏
// ═══════════════════════════════════════════════════════════════════

talk({
  id: 'p40-top-bottom-photo',
  name: '上方人像·下方配图·字幕条',
  board: { W: 392, H: 874 },
  texts: [['sub', '字幕', '海边的风景真的很治愈']],
  rounds: [
    ['roundMain', '人像圆角', 2.4],
    ['roundSub', '配图圆角', 2.4]
  ],
  cells: [bc(4, 4, 384, 468, face({ roundKey: 'roundMain' }), undefined, 'lr', 1.033), bc(4, 482, 384, 388, { roundKey: 'roundSub' }, undefined, 'lr', 1.246)],
  under: (o, B, g) => {
    bg(o, B)
    slot(o, g, 1, false, 'mountain')
  },
  over: (o, t, g, B) => {
    room(o, [0, 1], 0.2)
    frames(o, g, B, [0, 1], 2.5)
    mod(o, 'sub', '字幕条', () => {
      const s = t('sub')
      if (!s) return
      const ts = HEI(B.k(28.5), pcol(o, 'ink', '字色', '#FFFFFF'), 600, { align: 'center', maxW: B.d(340) })
      const w = Math.max(B.d(160), widest(g, [s], ts) + B.d(39))
      const cx = B.x(197)
      rise(g, ap(o, 0.3, 0.55), B.d(16), () => {
        block(g, cx - w / 2, B.y(755), w, B.d(56), B.d(10), boxFill(o, 0.6))
        line(g, s, cx, B.y(784), ts)
      })
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 05 人在左 + 右列两张前后对比配图（之前 / 现在胶囊）+ 底部蓝色渐变字幕条（c05，460 × 872）
// 右列那条背景压暗（配图不压），左右交界顶上一小段白竖线
// ═══════════════════════════════════════════════════════════════════

talk({
  id: 'p40-before-after',
  name: '人在左·右列之前现在对比配图·蓝色字幕条',
  // 空余插在白竖线左边：竖线 + 压暗那条跟配图列一起贴右边
  board: { W: 460, H: 872, gx: [[250, 1]] },
  texts: [
    ['tags', '两张配图标签（| 分隔）', '之前|现在'],
    ['sub', '字幕', '现在的城市，真的变化太大了']
  ],
  rounds: [['roundSub', '配图圆角', 2.6]],
  cells: [hostUnder(460, 872, [1, 2]), bc(259, 85, 196, 326, { roundKey: 'roundSub' }), bc(259, 426, 196, 315, { roundKey: 'roundSub' })],
  under: (o, _B, g) => {
    slot(o, g, 1, false, 'image')
    slot(o, g, 2, false, 'mountain')
  },
  over: (o, t, g, B) => {
    const c = o.c
    const xl = B.x(257)
    mod(o, 'strip', '右列压暗 + 白竖线', () => {
      const k = ap(o, 0, 0.5)
      outside(o, [1, 2], () => {
        c.save()
        c.globalAlpha *= clamp(k * 1.5, 0, 1)
        c.fillStyle = `rgba(0,0,0,${pnum(o, 'stripDim', '右列压暗', 0.3, 0, 0.9, 0.01)})`
        c.fillRect(xl, 0, o.w - xl, o.h)
        c.fillStyle = 'rgba(255,255,255,0.92)'
        c.fillRect(xl - B.d(1.5), 0, B.d(3), B.y(85))
        c.restore()
      })
    })
    frames(o, g, B, [1, 2])
    mod(o, 'tags', '之前 / 现在', () => {
      const tags = listOf(t('tags')).slice(0, 2)
      const ts = HEI(B.k(27.5), '#FFFFFF', 700, { align: 'center', maxW: B.d(150) })
      tags.forEach((s, i) => {
        const cy = B.y(i ? 704 : 378)
        const w = Math.max(B.d(97), widest(g, [s], ts) + B.d(44))
        pop(g, ap(o, 0.35 + i * 0.15, 0.5), B.x(353), cy, () => {
          block(g, B.x(353) - w / 2, cy - B.d(21), w, B.d(42), B.d(21), pcol(o, 'tagCol', '标签底色', 'rgba(22,28,40,0.82)'))
          line(g, s, B.x(353), cy + B.d(1), ts)
        })
      })
    })
    mod(o, 'bar', '蓝色字幕条', () => {
      const s = t('sub')
      if (!s) return
      const [x0, w] = span(B, 31, 437)
      const y0 = B.y(750)
      const h = B.d(52)
      rise(g, ap(o, 0.2, 0.55), B.d(16), () => {
        const gr = c.createLinearGradient(x0, 0, x0 + w, 0)
        gr.addColorStop(0, pcol(o, 'barCol', '字幕条颜色', BLUE))
        gr.addColorStop(1, pcol(o, 'barCol2', '字幕条渐变色', BLUE2))
        c.save()
        c.shadowColor = 'rgba(20,60,160,0.35)'
        c.shadowBlur = B.d(10)
        c.shadowOffsetY = B.d(3)
        c.beginPath()
        rrSub(c, x0, y0, w, h, B.d(12))
        c.fillStyle = gr
        c.fill()
        c.restore()
        line(g, s, x0 + w / 2, y0 + h / 2 + B.d(1), HEI(B.k(29), pcol(o, 'ink', '字色', '#FFFFFF'), 700, { align: 'center', maxW: w - B.d(30) }))
      })
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 06 上方人像 + 下方 2×2 配图 + 黑底字幕框（c06，450 × 872）
// ═══════════════════════════════════════════════════════════════════

talk({
  id: 'p40-top-grid4-box',
  name: '上方人像·四宫格配图·黑底字幕',
  // 9:16 里横向按比例拉满（格子跟着变宽）；横屏 / 方屏横向拉开到 1.7 倍（人像格、四宫格跟着变宽，字幕框居中不变）
  board: { W: 450, H: 872, fx: 1.09, wide: { fx: 1.7 } },
  texts: [['sub', '字幕', '这些都是我这次旅行的片段']],
  rounds: [
    ['roundMain', '人像圆角', 1.2],
    ['roundSub', '配图圆角', 2.7]
  ],
  cells: [
    // 横屏 / 方屏：人像格宽高比封顶 1.3（再扁只剩一张脸），比下面四宫格窄一点、居中
    { ...bc(4, 4, 441, 401, face({ roundKey: 'roundMain' }), 'x'), wide: { stretch: 'x', maxA: 1.3 } },
    bc(11, 411, 207, 143, { roundKey: 'roundSub' }, 'x'),
    bc(234, 411, 206, 143, { roundKey: 'roundSub' }, 'x'),
    bc(11, 567, 207, 156, { roundKey: 'roundSub' }, 'x'),
    bc(234, 567, 206, 156, { roundKey: 'roundSub' }, 'x')
  ],
  under: (o, B, g) => {
    bg(o, B)
    const icons: Glyph[] = ['mountain', 'cup', 'image', 'sun']
    icons.forEach((ic, j) => slot(o, g, j + 1, false, ic))
  },
  over: (o, t, g, B) => {
    room(o, [0, 1, 2, 3, 4], 0.5)
    frames(o, g, B, [1, 2, 3, 4])
    mod(o, 'sub', '字幕框', () => {
      const s = t('sub')
      if (!s) return
      const ts = HEI(B.k(28.5), pcol(o, 'ink', '字色', '#FFFFFF'), 600, { align: 'center', maxW: B.d(380) })
      const w = Math.max(B.d(200), widest(g, [s], ts) + B.d(66))
      const cx = B.x(225)
      rise(g, ap(o, 0.3, 0.55), B.d(16), () => {
        block(g, cx - w / 2, B.y(757), w, B.d(65), B.d(12), boxFill(o, 0.62))
        line(g, s, cx, B.y(790), ts)
      })
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 07 整屏口播 + 斜放的黄笔刷「重点来了！」+ 深藏青清单框（金黄细边、黄圆编号）（c07，436 × 872）
// ═══════════════════════════════════════════════════════════════════

const ROW07 = [569, 648, 725]

talk({
  id: 'p40-brush-list',
  name: '整屏口播·黄笔刷重点来了·深色清单框',
  // 9:16 里横向按比例铺满（参考卡比 9:16 瘦），横屏 / 方屏仍是居中一栏
  board: { W: 436, H: 872, fx: 1.125 },
  texts: [
    ['tag', '笔刷标签', '重点来了！'],
    ['items', '清单（| 分隔）', '先做好规划|选择合适的交通|准备必备物品']
  ],
  cells: [host()],
  over: (o, t, g, B) => {
    const c = o.c
    const yc = pcol(o, 'yCol', '黄色', YEL)
    mod(o, 'box', '清单框', () => {
      const k = ap(o, 0.15, 0.55)
      const [x0, w] = span(B, 27, 416)
      rise(g, k, B.d(20), () => block(g, x0, B.y(483), w, B.d(308), B.d(17), pcol(o, 'boxCol', '清单框颜色', DEEP), rgba(yc, 0.9), B.d(2.5)))
    })
    mod(o, 'items', '三项清单', () => {
      const items = listOf(t('items')).slice(0, ROW07.length)
      const ts = HEI(B.k(34), pcol(o, 'ink', '字色', '#FFFFFF'), 700, { align: 'left', maxW: B.d(270) })
      items.forEach((s, i) => {
        const y = B.y(ROW07[i])
        rise(g, ap(o, 0.35 + i * 0.13, 0.5), B.d(14), () => {
          c.beginPath()
          c.arc(B.x(79), y, B.d(24), 0, TAU)
          c.fillStyle = yc
          c.fill()
          line(g, String(i + 1), B.x(79), y + B.d(1), HEI(B.k(28), INK, 900, { align: 'center' }))
          line(g, s, B.x(129), y, ts)
        })
      })
    })
    mod(o, 'tag', '黄笔刷标签', () => {
      const k = ap(o, 0.05, 0.55)
      const [x, y] = B.p(179, 451)
      tilt(g, x, y, -6.5, () => {
        brushBlock(g, -B.d(166), -B.d(46), B.d(332), B.d(92), yc, eo(k), 5)
        line(g, t('tag'), 0, B.d(2), HEI(B.k(56), INK, 900, { align: 'center', maxW: B.d(290) }), k)
      })
      burst(
        g,
        B.x(336),
        B.y(432),
        [
          [-78, B.d(18), B.d(50)],
          [-48, B.d(20), B.d(52)],
          [-18, B.d(20), B.d(48)]
        ],
        yc,
        B.d(6),
        ap(o, 0.5, 0.5)
      )
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 08 整屏口播 + 四个交错微斜的关键词标签（蓝 / 黄 / 浅蓝 / 黄）+ 底部黑半透明通栏（c08，392 × 872）
// ═══════════════════════════════════════════════════════════════════

/** 标签：中心 x, y、框高、斜度°、底色、字色 */
const TAG08: Array<[number, number, number, number, string, string]> = [
  [99, 428, 88, -3, BLUE, '#FFFFFF'],
  [250, 467, 72, 3, YEL2, INK],
  [105, 550, 80, -2, SKY, NAVY],
  [299, 569, 78, 4, YEL2, INK]
]

talk({
  id: 'p40-four-tags',
  name: '整屏口播·四色关键词标签·底部黑通栏',
  // 9:16 里标签按比例铺开（参考卡比 9:16 瘦很多），横屏 / 方屏仍是居中一团
  board: { W: 392, H: 872, fx: 1.26 },
  texts: [
    ['tags', '四个标签（| 分隔）', '旅行|美食|拍照|攻略'],
    ['l1', '第一行', '这次旅行最值得的'],
    ['l2', '第二行', '就是这些体验了']
  ],
  cells: [host()],
  over: (o, t, g, B) => {
    const c = o.c
    mod(o, 'tags', '关键词标签', () => {
      const tags = listOf(t('tags')).slice(0, TAG08.length)
      tags.forEach((s, i) => {
        const [cx, cy, h, deg, fill, ink] = TAG08[i]
        const ts = HEI(B.k(37), pcol(o, `tagInk${i + 1}`, `标签${i + 1}字色`, ink), 800, { align: 'center', maxW: B.d(200) })
        const w = Math.max(B.d(100), widest(g, [s], ts) + B.d(54))
        const [x, y] = B.p(cx, cy)
        pop(g, ap(o, 0.1 + i * 0.12, 0.5), x, y, () =>
          tilt(g, x, y, deg, () => {
            c.save()
            c.shadowColor = 'rgba(0,0,0,0.3)'
            c.shadowBlur = B.d(10)
            c.shadowOffsetY = B.d(3)
            block(g, -w / 2, -B.d(h) / 2, w, B.d(h), B.d(10), pcol(o, `tagCol${i + 1}`, `标签${i + 1}底色`, fill))
            c.restore()
            line(g, s, 0, B.d(1), ts)
          })
        )
      })
    })
    mod(o, 'band', '底部通栏', () => {
      const y0 = B.y(735)
      const y1 = B.y(837)
      const ts = HEI(B.k(29.5), pcol(o, 'ink', '字色', '#FFFFFF'), 600, { align: 'center', maxW: Math.min(o.w * 0.9, B.d(380)) })
      rise(g, ap(o, 0.3, 0.55), B.d(14), () => {
        c.save()
        c.fillStyle = boxFill(o, 0.55)
        c.fillRect(0, y0, o.w, y1 - y0)
        c.restore()
        line(g, t('l1'), o.w / 2, B.y(762), ts)
        line(g, t('l2'), o.w / 2, B.y(810), ts)
      })
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 09 整屏口播 + 右侧点赞 / 评论 / 分享圆角按钮 + 底部斜放的蓝色笔刷横幅 + 黄闪光（c09，460 × 832）
// ═══════════════════════════════════════════════════════════════════

const BTN09: Array<[number, 'thumb' | 'chat' | 'share']> = [
  [131, 'thumb'],
  [291, 'chat'],
  [454, 'share']
]

talk({
  id: 'p40-side-buttons-brush',
  name: '整屏口播·右侧点赞评论分享·蓝笔刷横幅',
  board: { W: 460, H: 832, gx: [[320, 1]] },
  texts: [
    ['btns', '按钮文字（| 分隔）', '点赞|评论|分享'],
    ['l1', '第一行', '如果你也喜欢这样的地方'],
    ['l2', '第二行', '记得点赞关注哦！']
  ],
  cells: [host()],
  over: (o, t, g, B) => {
    const yc = pcol(o, 'yCol', '黄色', YEL)
    // 横幅中心 = 原来两头（x28 / x422）的中点：横屏 / 方屏里横幅居中，两撮闪光跟着横幅走
    const bx = (B.x(28) + B.x(422)) / 2
    mod(o, 'btns', '右侧按钮', () => {
      const labels = listOf(t('btns'))
      const fill = pcol(o, 'btnCol', '按钮颜色', DEEP)
      BTN09.forEach(([y0, ic], i) => {
        const x0 = B.x(335)
        const w = B.d(103)
        const top = B.y(y0)
        slideIn(g, ap(o, 0.1 + i * 0.12, 0.5), B.d(30), () => {
          block(g, x0, top, w, B.d(142), B.d(33), fill, 'rgba(255,255,255,0.14)', B.d(1.5))
          fillIco(g, ic, x0 + w / 2, top + B.d(48), B.k(25), '#FFFFFF', '#1B2A44')
          if (labels[i]) line(g, labels[i], x0 + w / 2, top + B.d(110), HEI(B.k(26.5), '#FFFFFF', 700, { align: 'center', maxW: w * 0.86 }))
        })
      })
    })
    mod(o, 'banner', '蓝笔刷横幅', () => {
      const k = ap(o, 0.3, 0.6)
      const x = bx
      const y = B.y(712)
      tilt(g, x, y, -3, () => {
        brushBlock(g, -B.d(198), -B.d(54), B.d(396), B.d(108), pcol(o, 'bannerCol', '横幅颜色', BLUE), eo(k), 8)
        const ts = HEI(B.k(30), pcol(o, 'ink', '字色', '#FFFFFF'), 800, { align: 'center', maxW: B.d(360) })
        line(g, t('l1'), 0, -B.d(18), ts, k)
        line(g, t('l2'), 0, B.d(24), ts, k)
      })
    })
    mod(o, 'spark', '黄闪光', () => {
      const k = ap(o, 0.65, 0.5)
      burst(
        g,
        bx - B.d(155),
        B.y(682),
        [
          [-172, B.d(10), B.d(40)],
          [-140, B.d(12), B.d(44)],
          [-108, B.d(10), B.d(40)]
        ],
        yc,
        B.d(6),
        k
      )
      burst(
        g,
        bx + B.d(165),
        B.y(735),
        [
          [16, B.d(10), B.d(40)],
          [48, B.d(12), B.d(44)],
          [80, B.d(10), B.d(40)]
        ],
        yc,
        B.d(6),
        k
      )
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 10 整屏口播 + 白卡（蓝边）+ 蓝标签「本期总结」+ 三行蓝勾清单（行间浅灰线）（c10，450 × 832）
// ═══════════════════════════════════════════════════════════════════

const ROW10 = [580, 646, 711]

talk({
  id: 'p40-summary-card',
  name: '整屏口播·蓝边白卡·本期总结清单',
  board: { W: 450, H: 832 },
  texts: [
    ['tag', '标签', '本期总结'],
    ['items', '清单（| 分隔）', '选好目的地|做好行程规划|享受旅途的风景']
  ],
  cells: [host()],
  over: (o, t, g, B) => {
    const c = o.c
    const blue = pcol(o, 'blue', '蓝色', BLUE)
    mod(o, 'card', '白卡 + 标签', () => {
      const k = ap(o, 0.1, 0.55)
      rise(g, k, B.d(20), () => {
        card(g, B.x(24), B.y(449), B.d(404), B.d(318), B.k(17), frost(B, pcol(o, 'cardCol', '卡片颜色', '#FFFFFF'), 0.96), 1)
        c.save()
        c.beginPath()
        rrSub(c, B.x(24), B.y(449), B.d(404), B.d(318), B.d(17))
        c.strokeStyle = blue
        c.lineWidth = B.d(3)
        c.stroke()
        c.restore()
        const ts = HEI(B.k(35), '#FFFFFF', 800, { align: 'left', maxW: B.d(320) })
        const w = Math.max(B.d(120), widest(g, [t('tag')], ts) + B.d(52))
        block(g, B.x(44), B.y(470), w, B.d(63), B.d(6), blue)
        line(g, t('tag'), B.x(70), B.y(502), ts)
      })
    })
    mod(o, 'items', '蓝勾清单', () => {
      const items = listOf(t('items')).slice(0, ROW10.length)
      const ts = HEI(B.k(34), pcol(o, 'ink', '字色', NAVY), 800, { align: 'left', maxW: B.d(300) })
      items.forEach((s, i) => {
        const y = B.y(ROW10[i])
        rise(g, ap(o, 0.3 + i * 0.13, 0.5), B.d(12), () => {
          glyph(g, 'check', B.x(73), y, B.k(17), blue, { lw: B.k(4.6) })
          line(g, s, B.x(110), y, ts)
          if (i < items.length - 1) {
            const ly = B.y(ROW10[i] + 32)
            c.save()
            c.beginPath()
            c.moveTo(B.x(48), ly)
            c.lineTo(B.x(404), ly)
            c.strokeStyle = 'rgba(30,50,90,0.14)'
            c.lineWidth = Math.max(1, B.d(1.6))
            c.stroke()
            c.restore()
          }
        })
      })
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 11 整屏口播 + 右列三张配图（白竖线隔开、那条背景压暗）+ 底部黑半透明通栏（两行左对齐）（c11，436 × 832）
// ═══════════════════════════════════════════════════════════════════

const COL11: Array<[number, number]> = [
  [44, 235],
  [250, 430],
  [445, 633]
]

talk({
  id: 'p40-side-three-band',
  name: '整屏口播·右列三张配图·底部黑通栏',
  // 空余插在白竖线左边：竖线 + 压暗那条跟配图列一起贴右边
  board: { W: 436, H: 832, gx: [[262, 1]] },
  texts: [
    ['l1', '第一行', '一路上遇见了很多'],
    ['l2', '第二行', '美好的风景']
  ],
  rounds: [['roundSub', '配图圆角', 2.8]],
  cells: [hostUnder(436, 832, [1, 2, 3]), ...COL11.map(([y0, y1]) => bc(277, y0, 144, y1 - y0, { roundKey: 'roundSub' }))],
  under: (o, _B, g) => {
    const icons: Glyph[] = ['mountain', 'image', 'sun']
    icons.forEach((ic, j) => slot(o, g, j + 1, false, ic))
  },
  over: (o, t, g, B) => {
    const c = o.c
    const xl = B.x(266)
    const yb = B.y(642)
    mod(o, 'strip', '右列压暗 + 白竖线', () => {
      const k = ap(o, 0, 0.5)
      outside(o, [1, 2, 3], () => {
        c.save()
        c.globalAlpha *= clamp(k * 1.5, 0, 1)
        c.fillStyle = `rgba(0,0,0,${pnum(o, 'stripDim', '右列压暗', 0.3, 0, 0.9, 0.01)})`
        c.fillRect(xl, 0, o.w - xl, yb)
        c.fillStyle = 'rgba(255,255,255,0.92)'
        c.fillRect(xl - B.d(1.5), 0, B.d(3), yb)
        c.restore()
      })
    })
    frames(o, g, B, [1, 2, 3])
    mod(o, 'band', '底部通栏', () => {
      const ts = HEI(B.k(28), pcol(o, 'ink', '字色', '#FFFFFF'), 600, { align: 'left', maxW: Math.min(o.w * 0.85, B.d(360)) })
      rise(g, ap(o, 0.25, 0.55), B.d(14), () => {
        c.save()
        c.fillStyle = boxFill(o, 0.5)
        c.fillRect(0, yb, o.w, o.h - yb)
        c.restore()
        line(g, t('l1'), B.x(57), B.y(680), ts)
        line(g, t('l2'), B.x(57), B.y(729), ts)
      })
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 12 整屏口播 + 圆形人像（白环，圆外虚化压暗）+ 白卡金句（蓝色前后引号、黄色弧线）+ 黄闪光（c12，392 × 832）
// ═══════════════════════════════════════════════════════════════════

talk({
  id: 'p40-ring-quote',
  name: '圆形人像·白卡引号金句',
  // 9:16 里横向按比例铺满（白卡跟着变宽），横屏 / 方屏仍是居中一栏
  board: { W: 392, H: 832, fx: 1.2 },
  texts: [
    ['l1', '第一行', '生活不止眼前的苟且'],
    ['l2', '第二行', '还有诗和远方']
  ],
  cells: [host()],
  over: (o, t, g, B) => {
    const c = o.c
    const [cx, cy] = B.p(189, 303)
    const R = B.d(145)
    const blue = pcol(o, 'blue', '引号颜色', BLUE)
    // 圆外：同一画面虚化压暗（参考是糊掉的房间），圆里清楚
    blurBack(
      o,
      (cc) => {
        cc.moveTo(cx + R, cy)
        cc.arc(cx, cy, R, 0, TAU)
      },
      pnum(o, 'blur', '背景虚化', 3.6, 0, 8, 0.1),
      pnum(o, 'dim', '背景压暗', 0.3, 0, 0.9, 0.01),
      '#1E1A17'
    )
    mod(o, 'ring', '白环', () => {
      const k = ap(o, 0, 0.6)
      c.save()
      c.globalAlpha *= clamp(k * 1.5, 0, 1)
      c.shadowColor = 'rgba(0,0,0,0.3)'
      c.shadowBlur = B.d(14)
      c.beginPath()
      c.arc(cx, cy, R + B.d(2.5), 0, TAU)
      c.strokeStyle = pcol(o, 'ringCol', '圆环颜色', '#FFFFFF')
      c.lineWidth = B.d(5)
      c.stroke()
      c.restore()
    })
    mod(o, 'card', '白卡金句', () => {
      const k = ap(o, 0.2, 0.55)
      rise(g, k, B.d(20), () => {
        const [x0, w] = span(B, 19, 367)
        card(g, x0, B.y(511), w, B.d(246), B.k(17), frost(B, pcol(o, 'cardCol', '卡片颜色', '#FFFFFF'), 0.95), 1)
        // 前引号（“）= 后引号（”）转半圈
        tilt(g, B.x(70), B.y(558), 180, () => glyph(g, 'quoteMark', 0, 0, B.k(23), blue, { fill: true }))
        glyph(g, 'quoteMark', B.x(297), B.y(704), B.k(23), blue, { fill: true })
        const ts = HEI(B.k(32), pcol(o, 'ink', '字色', NAVY), 800, { align: 'left', maxW: B.d(300) })
        line(g, t('l1'), B.x(54), B.y(604), ts)
        line(g, t('l2'), B.x(54), B.y(654), ts)
      })
      swash(g, B.x(87), B.y(716), B.x(262), B.y(682), pcol(o, 'yCol', '黄色', YEL), ap(o, 0.5, 0.5), B.k(7), -0.4)
    })
    mod(o, 'spark', '黄闪光', () =>
      burst(
        g,
        B.x(48),
        B.y(532),
        [
          [-122, B.d(14), B.d(50)],
          [-92, B.d(16), B.d(54)],
          [-62, B.d(14), B.d(50)]
        ],
        pcol(o, 'yCol', '黄色', YEL),
        B.d(6),
        ap(o, 0.55, 0.5)
      )
    )
  }
})
