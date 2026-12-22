/**
 * 排版 · 口播出镜 P41（「排版参考1/口播/短视频口播画面布局模板合集.png」：16 款口播画面布局，暖色房间 + 白磨砂面板 / 蓝色点缀）。
 * 图集每格外面那道圆角细框是图集自己的格子，不画；格子下面没有编号说明。原图里糊掉的字换成通顺的默认文案（02「太美了」「素材画面」）。
 *
 * 版面：每格放大 2 倍（_tmp_pb/p41/cNN.png，kb/boxes.json 量的框），量法见 talkKit.ts。
 * 这 16 张都比 9:16 胖：9:16 下版面按宽撑满，多出来的高默认上下各插一半（字幕落在下半屏偏下）；
 * 贴右边的面板 / 配图（03 / 04 / 06 / 11 / 12 / 15）把横屏多出来的宽插在它们左边，横屏 / 方屏也贴着右边。
 * 02 上下两格各自拉长吃掉 9:16 多出来的高；13 是斜切三分屏（多边形格，斜边通到画面边上）。
 * 配图格 = 上层轨道（没放素材时露出占位）；整屏口播上叠配图的人物格写 front 挖洞；面板画在配图格外面（outside）。
 */
import { TAU, clamp, rgba, rrSub } from '../stickerPack/kit'
import { type Pt, type TS, brushBlock, eo, fitSize, fontOf, line, plain, swash, textW } from './els'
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
  bcircle,
  blurBack,
  bpoly,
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

/** 字：深藏青；黑字 */
const NAVY = '#1B2944'
const INK = '#141414'
/** 蓝（标签 / 描边 / 勾 / 图标）、黄（笔刷 / 编号块 / 圆环） */
const BLUE = '#2F7BF5'
const YEL = '#FFD21F'

/** 偏方的大人像格按人脸取景 */
const face = (x: Partial<RefCell> = {}): Partial<RefCell> => ({ role: 'face', ring: false, anim: 'none', ...x })

/** 整屏口播 + 上面叠配图：人物格最后画，按 front 那几格挖洞 */
const hostUnder = (W: number, H: number, front: number[]) => ({ ...bc(0, 0, W, H, { anim: 'none' }, 'xy', 'lrtb'), front })

/** 暖灰底（虚化铺底拿不到画面时露出来） */
function bg(o: O, B: BM): void {
  lightBg(o, B, [[220, 300, 320, 0.3]], '#A39B92', '#5E5751', '#D9D2C9')
}

/** 格子外面的糊房间：人像格（第 0 格）的画面放大虚化铺满，keep 这几格不动 */
function room(o: O, keep: number[], dim = 0.22): void {
  blurBack(o, keep, pnum(o, 'blur', '背景虚化', 3.2, 0, 8, 0.1), pnum(o, 'dim', '背景压暗', dim, 0, 0.9, 0.01), '#1E1A17', cellBox(o, 0))
}

/** 白细边（参考配图一圈 ≈3px 白边） */
function frames(o: O, g: G, B: BM, idx: number[], lw = 3): void {
  const col = pcol(o, 'frameCol', '白边颜色', '#FFFFFF')
  const k = ap(o, 0, 0.5)
  idx.forEach((i) => cellRing(o, g, i, col, B.k(lw), k, 'rgba(0,0,0,0.18)', B.k(6)))
}

/** 白磨砂面板 / 白卡 */
function frost(B: BM, fill: string, a = 0.92): CardLook {
  return { fill: rgba(fill, a), sheen: 0, edge: 'rgba(255,255,255,0.95)', edgeW: B.k(1.5), shadow: 'rgba(20,30,50,0.22)', blur: B.k(14), oy: B.k(4) }
}

/** 白磨砂面板（画在配图格外面：配图压在面板上） */
function panel(o: O, g: G, B: BM, pics: number[], x0: number, y0: number, w: number, h: number, r: number, k: number): void {
  const look = frost(B, pcol(o, 'panelCol', '面板颜色', '#FFFFFF'), pnum(o, 'panelA', '面板不透明度', 0.9, 0, 1, 0.01))
  outside(o, pics, () => card(g, x0, y0, w, h, B.k(r), look, k))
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

/** 居中的一行字按墨迹居中（句尾全角「！」「？」右边那半格空白不算进去，参考图里这种字都是看着居中）；其余同 line() */
function inkLine(g: G, s: string, x: number, y: number, ts: TS, k = 1): number {
  if (!s) return 0
  const c = g.c
  c.save()
  c.font = fontOf(g, ts, fitSize(g, s, ts))
  c.textAlign = 'left'
  const m = c.measureText(plain(s))
  c.restore()
  // 左对齐时墨迹 = [x0 − L, x0 + R]、字框 = [x0, x0 + 宽]：墨迹中点比字框中点偏左 (宽 − (R − L)) / 2
  const dx = (m.width - (m.actualBoundingBoxRight - m.actualBoundingBoxLeft)) / 2
  return line(g, s, x + (Number.isFinite(dx) ? dx : 0), y, ts, k)
}

/** 黑底字幕框：按字宽 + 左右留白，中心 cx（像素）、上沿 y0 / 框高 h（参考像素） */
function subBox(o: O, g: G, B: BM, s: string, cx: number, y0: number, h: number, n: number, pad: number, a = 0.7, k = 1): void {
  if (!s) return
  const ts = HEI(B.k(n), pcol(o, 'ink', '字色', '#FFFFFF'), 600, { align: 'center', maxW: B.d(400) })
  const w = widest(g, [s], ts) + B.d(pad * 2)
  rise(g, k, B.d(16), () => {
    block(g, cx - w / 2, B.y(y0), w, B.d(h), B.d(8), boxFill(o, a))
    line(g, s, cx, B.y(y0 + h / 2 + 1), ts)
  })
}

/** 压在画面上的特粗大字：深色描边 + 落影 */
function bigTs(B: BM, n: number, col: string, mw: number, edge = '#141A2A'): TS {
  return HEI(B.k(n), col, 900, { align: 'center', maxW: B.d(mw), stroke: edge, strokeW: B.k(n) * 0.13, shadow: 'rgba(0,0,0,0.5)' })
}

/** 斜放的白胶囊 + 黑特粗字（中心 x, y 像素；w / h 参考像素） */
function capsule(o: O, g: G, B: BM, s: string, x: number, y: number, w: number, h: number, deg: number, n: number, k: number): void {
  tilt(g, x, y, deg, () => {
    const c = g.c
    c.save()
    c.shadowColor = 'rgba(0,0,0,0.35)'
    c.shadowBlur = B.d(10)
    c.shadowOffsetY = B.d(3)
    block(g, -B.d(w) / 2, -B.d(h) / 2, B.d(w), B.d(h), B.d(h) / 2, pcol(o, 'capCol', '胶囊颜色', '#FFFFFF'))
    c.restore()
    inkLine(g, s, 0, B.d(1), HEI(B.k(n), pcol(o, 'capInk', '胶囊字色', INK), 900, { align: 'center', maxW: B.d(w - 30) }), k)
  })
}

// ═══════════════════════════════════════════════════════════════════
// 01 整屏口播 + 两行各自黑底圆角框（第二行小一号）（c01，436 × 678）
// ═══════════════════════════════════════════════════════════════════

talk({
  id: 'p41-two-boxes',
  name: '整屏口播·两行各自黑底字幕框',
  board: { W: 436, H: 678 },
  texts: [
    ['l1', '第一行', '今天想和大家聊一聊'],
    ['l2', '第二行', '关于这个话题']
  ],
  cells: [host()],
  over: (o, t, g, B) => {
    mod(o, 'box', '字幕框', () => {
      const cx = B.x(226)
      subBox(o, g, B, t('l1'), cx, 548, 50, 29.5, 21, 0.72, ap(o, 0.1, 0.5))
      subBox(o, g, B, t('l2'), cx, 604, 44, 24.5, 16, 0.72, ap(o, 0.22, 0.5))
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 02 上方人像（底部黑字幕框）+ 下方配图（白边、左上蓝色标签）（c02，434 × 678）
// 9:16 多出来的高插进两格中间（各自拉长）；横屏 / 方屏收成居中一栏，两边糊房间
// ═══════════════════════════════════════════════════════════════════

talk({
  id: 'p41-top-photo-tag',
  name: '上方人像·下方配图·蓝色素材标签',
  board: { W: 434, H: 678, gy: [[200, 1], [530, 1]] },
  texts: [
    ['sub', '字幕', '这个地方真的太美了'],
    ['tag', '配图标签', '素材画面']
  ],
  rounds: [
    ['roundMain', '人像圆角', 1.2],
    ['roundSub', '配图圆角', 2.4]
  ],
  cells: [bc(3, 3, 429, 389, face({ roundKey: 'roundMain' }), 'y'), bc(5, 394, 427, 280, { roundKey: 'roundSub' }, 'y')],
  under: (o, B, g) => {
    bg(o, B)
    slot(o, g, 1, false, 'mountain')
  },
  over: (o, t, g, B) => {
    room(o, [0, 1], 0.25)
    frames(o, g, B, [1])
    mod(o, 'sub', '字幕框', () => subBox(o, g, B, t('sub'), B.x(213), 328, 43, 26, 16, 0.7, ap(o, 0.2, 0.5)))
    mod(o, 'tag', '蓝色标签', () => {
      const s = t('tag')
      if (!s) return
      const ts = HEI(B.k(20.2), pcol(o, 'tagInk', '标签字色', '#FFFFFF'), 700, { align: 'center', maxW: B.d(200) })
      const w = Math.max(B.d(70), widest(g, [s], ts) + B.d(34))
      const x0 = B.x(14)
      const y0 = B.y(416)
      slideIn(g, ap(o, 0.35, 0.5), -B.d(24), () => {
        block(g, x0, y0, w, B.d(34), B.d(6), pcol(o, 'tagCol', '标签颜色', BLUE))
        line(g, s, x0 + w / 2, y0 + B.d(18), ts)
      })
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 03 整屏口播 + 右列压暗 + 白磨砂面板竖排三张配图（c03，438 × 678）
// ═══════════════════════════════════════════════════════════════════

const PIC03: Array<[number, number]> = [
  [93, 259],
  [277, 429],
  [445, 606]
]

talk({
  id: 'p41-side-panel-three',
  name: '整屏口播·右列压暗·白面板三张配图',
  // 横屏 / 方屏：空余插在压暗那条左边（面板贴右边）
  // 9:16：多出来的高插进三张配图中间（上下边各一份），面板 + 配图跟着拉高，面板占高跟参考一样
  board: { W: 438, H: 678, gx: [[240, 1]], gy: [[0, 1], [176, 2], [353, 2], [525.5, 2], [678, 1]] },
  rounds: [['roundSub', '配图圆角', 1.4]],
  cells: [hostUnder(438, 678, [1, 2, 3]), ...PIC03.map(([y0, y1]) => bc(259, y0, 165, y1 - y0, { roundKey: 'roundSub' }, 'y'))],
  under: (o, _B, g) => {
    const icons: Glyph[] = ['image', 'cup', 'mountain']
    icons.forEach((ic, j) => slot(o, g, j + 1, false, ic))
  },
  over: (o, _t, g, B) => {
    const c = o.c
    const k = ap(o, 0, 0.5)
    mod(o, 'strip', '右列压暗', () => {
      const xl = B.x(244)
      outside(o, [1, 2, 3], () => {
        c.save()
        c.globalAlpha *= clamp(k * 1.5, 0, 1)
        c.fillStyle = `rgba(0,0,0,${pnum(o, 'stripDim', '右列压暗', 0.3, 0, 0.9, 0.01)})`
        c.fillRect(xl, 0, o.w - xl, o.h)
        c.restore()
      })
    })
    mod(o, 'panel', '白面板', () => panel(o, g, B, [1, 2, 3], B.x(251), B.y(85), B.d(180), B.y(614) - B.y(85), 11, k))
  }
})

// ═══════════════════════════════════════════════════════════════════
// 04 整屏口播 + 右侧白磨砂面板竖排三张配图（面板窄、留白多）（c04，434 × 678）
// ═══════════════════════════════════════════════════════════════════

const PIC04: Array<[number, number]> = [
  [67, 222],
  [241, 394],
  [413, 572]
]

talk({
  id: 'p41-side-panel-white',
  name: '整屏口播·右侧白面板三张配图',
  // 9:16：同 03，多出来的高插进三张配图中间，面板 + 配图跟着拉高
  board: { W: 434, H: 678, gx: [[255, 1]], gy: [[0, 1], [144.5, 2], [317.5, 2], [492.5, 2], [678, 1]] },
  rounds: [['roundSub', '配图圆角', 1.8]],
  cells: [hostUnder(434, 678, [1, 2, 3]), ...PIC04.map(([y0, y1]) => bc(273, y0, 141, y1 - y0, { roundKey: 'roundSub' }, 'y'))],
  under: (o, _B, g) => {
    const icons: Glyph[] = ['mountain', 'smile', 'image']
    icons.forEach((ic, j) => slot(o, g, j + 1, false, ic))
  },
  over: (o, _t, g, B) => {
    mod(o, 'panel', '白面板', () => panel(o, g, B, [1, 2, 3], B.x(263), B.y(58), B.d(160), B.y(583) - B.y(58), 10, ap(o, 0, 0.5)))
  }
})

// ═══════════════════════════════════════════════════════════════════
// 05 整屏口播 + 底部白磨砂长条横排三张配图（c05，436 × 660）
// ═══════════════════════════════════════════════════════════════════

const PIC05 = [23, 157, 292]

talk({
  id: 'p41-bottom-three',
  name: '整屏口播·底部白条三张配图',
  board: { W: 436, H: 660 },
  rounds: [['roundSub', '配图圆角', 1.4]],
  cells: [hostUnder(436, 660, [1, 2, 3]), ...PIC05.map((x) => bc(x, 510, 122, 124, { roundKey: 'roundSub' }))],
  under: (o, _B, g) => {
    const icons: Glyph[] = ['mountain', 'image', 'sun']
    icons.forEach((ic, j) => slot(o, g, j + 1, false, ic))
  },
  over: (o, _t, g, B) => {
    mod(o, 'panel', '白长条', () => rise(g, ap(o, 0, 0.5), B.d(20), () => panel(o, g, B, [1, 2, 3], B.x(15), B.y(500), B.d(408), B.d(147), 10, 1)))
  }
})

// ═══════════════════════════════════════════════════════════════════
// 06 整屏口播 + 右上「小贴士」贴纸（黄边、小灯泡）+ 圆形小头像（黄环、左下小尾巴）+ 底部黑笔刷横幅（黄笔刷下划线）（c06，434 × 660）
// ═══════════════════════════════════════════════════════════════════

talk({
  id: 'p41-tip-avatar-brush',
  name: '整屏口播·小贴士贴纸·圆头像·黑笔刷关注横幅',
  // 横屏 / 方屏：空余插在贴纸 / 头像左边（贴右上角），横幅按两头中点居中
  board: { W: 434, H: 660, gx: [[262, 1]] },
  texts: [
    ['tag', '贴纸文字', '小贴士'],
    ['sub', '横幅文字', '记得关注我哦']
  ],
  // 头像：照片 r50 + 白圈 5 + 黄细环 3（参考外径 ≈58）
  cells: [hostUnder(434, 660, [1]), bcircle(360, 177, 100, {})],
  under: (o, _B, g) => slot(o, g, 1, false, 'user'),
  over: (o, t, g, B) => {
    const c = o.c
    const yc = pcol(o, 'yCol', '黄色', YEL)
    mod(o, 'avatar', '头像白圈 + 黄环 + 小尾巴', () => {
      const k = ap(o, 0.15, 0.5)
      const [cx, cy] = B.p(360, 177)
      const R = B.d(57)
      c.save()
      c.globalAlpha *= clamp(k * 1.5, 0, 1)
      // 左下小尾巴（白，压在环外）
      c.beginPath()
      c.moveTo(cx + R * Math.cos(2.15), cy + R * Math.sin(2.15))
      c.lineTo(B.x(305), B.y(240))
      c.lineTo(cx + R * Math.cos(2.62), cy + R * Math.sin(2.62))
      c.closePath()
      c.fillStyle = '#FFFFFF'
      c.fill()
      c.restore()
      cellRing(o, g, 1, pcol(o, 'ringIn', '头像白圈', '#FFFFFF'), B.k(5), k, 'rgba(0,0,0,0.22)', B.k(8))
      cellRing(o, g, 1, yc, B.k(3), k, '', 2, B.k(5) * g.u)
    })
    mod(o, 'tag', '小贴士贴纸', () => {
      const s = t('tag')
      if (!s) return
      const k = ap(o, 0.05, 0.5)
      const [x, y] = B.p(343, 64)
      const ts = HEI(B.k(40), pcol(o, 'tagInk', '贴纸字色', BLUE), 900, { align: 'center', maxW: B.d(220) })
      const w = Math.max(B.d(110), widest(g, [s], ts) + B.d(28))
      const h = B.d(74)
      pop(g, k, x, y, () =>
        tilt(g, x, y, -4, () => {
          // 对话泡 = 圆角块 + 左下小尾巴：两块先各自粗描黄边、再各自填白，只露外半圈 ≈3.5 黄边，尾巴和块连成一体
          const box = (): void => {
            c.beginPath()
            rrSub(c, -w / 2 + B.d(2), -h / 2 + B.d(2), w - B.d(4), h - B.d(4), B.d(13))
          }
          const tail = (): void => {
            c.beginPath()
            c.moveTo(-w / 2 + B.d(22), h / 2 - B.d(8))
            c.lineTo(-w / 2 + B.d(38), h / 2 - B.d(8))
            c.lineTo(-w / 2 + B.d(17), h / 2 + B.d(10))
            c.closePath()
          }
          c.save()
          c.shadowColor = 'rgba(0,0,0,0.3)'
          c.shadowBlur = B.d(10)
          c.shadowOffsetY = B.d(3)
          c.strokeStyle = yc
          c.lineWidth = B.d(7)
          c.lineJoin = 'round'
          box()
          c.stroke()
          tail()
          c.stroke()
          c.restore()
          c.fillStyle = '#FFFFFF'
          box()
          c.fill()
          tail()
          c.fill()
          line(g, s, 0, B.d(2), ts)
          // 左上角小黄灯泡（黄圆 + 灯座 + 三道短光芒）
          const bx = -w / 2 + B.d(10)
          const by = -h / 2 - B.d(1)
          c.save()
          c.translate(bx, by)
          c.rotate(-0.35)
          c.beginPath()
          c.arc(0, -B.d(3), B.d(9), 0, TAU)
          c.fillStyle = yc
          c.fill()
          c.fillStyle = '#E2A800'
          c.fillRect(-B.d(4.5), B.d(5), B.d(9), B.d(6))
          c.strokeStyle = yc
          c.lineWidth = B.d(2.6)
          c.lineCap = 'round'
          for (const a of [-2.35, -1.57, -0.8]) {
            c.beginPath()
            c.moveTo(Math.cos(a) * B.d(13), -B.d(3) + Math.sin(a) * B.d(13))
            c.lineTo(Math.cos(a) * B.d(18), -B.d(3) + Math.sin(a) * B.d(18))
            c.stroke()
          }
          c.restore()
        })
      )
    })
    mod(o, 'banner', '黑笔刷横幅', () => {
      const k = ap(o, 0.3, 0.6)
      const x = (B.x(71) + B.x(380)) / 2
      const y = B.y(544)
      tilt(g, x, y, -5, () => {
        // 参考是半透明黑笔刷（透出衣服），字偏左一点、带一圈黑描边
        const col = rgba(pcol(o, 'bannerCol', '横幅颜色', '#121212'), pnum(o, 'bannerA', '横幅不透明度', 0.8, 0, 1, 0.01))
        brushBlock(g, -B.d(151), -B.d(38), B.d(302), B.d(76), col, eo(k), 4)
        const ts = HEI(B.k(43.4), pcol(o, 'ink', '字色', '#FFFFFF'), 900, { align: 'center', maxW: B.d(280), stroke: '#0E0E0E', strokeW: B.k(43.4) * 0.12 })
        inkLine(g, t('sub'), -B.d(10), -B.d(9), ts, k)
      })
      swash(g, x - B.d(139), y + B.d(47), x + B.d(144), y + B.d(22), yc, ap(o, 0.55, 0.5), B.k(11), 0.15)
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 07 整屏口播 + 斜放的黄笔刷「重点来了！」+ 下接斜放的深藏青条（底边黄细线）（c07，438 × 660）
// ═══════════════════════════════════════════════════════════════════

talk({
  id: 'p41-brush-navy-bar',
  name: '整屏口播·黄笔刷重点来了·深蓝斜条',
  board: { W: 438, H: 660 },
  texts: [
    ['tag', '笔刷大字', '重点来了！'],
    ['sub', '深条文字', '这个方法真的很实用']
  ],
  cells: [host()],
  over: (o, t, g, B) => {
    const c = o.c
    const yc = pcol(o, 'yCol', '黄色', YEL)
    mod(o, 'bar', '深藏青斜条', () => {
      const k = ap(o, 0.2, 0.55)
      const [x, y] = B.p(220, 567)
      slideIn(g, k, B.d(30), () =>
        tilt(g, x, y, -4, () => {
          const w = B.d(385)
          const h = B.d(55)
          // 黄底往左下错开 ≈3：条子左边 + 底边露一道黄
          c.save()
          c.shadowColor = 'rgba(0,0,0,0.3)'
          c.shadowBlur = B.d(10)
          c.shadowOffsetY = B.d(3)
          block(g, -w / 2 - B.d(3), -h / 2 + B.d(3), w, h, B.d(8), yc)
          c.restore()
          block(g, -w / 2, -h / 2, w, h, B.d(8), pcol(o, 'barCol', '斜条颜色', 'rgba(20,32,58,0.96)'))
          inkLine(g, t('sub'), B.d(3), -B.d(1), HEI(B.k(37.5), pcol(o, 'ink', '字色', '#FFFFFF'), 900, { align: 'center', maxW: B.d(360) }))
        })
      )
    })
    mod(o, 'tag', '黄笔刷大字', () => {
      const k = ap(o, 0.05, 0.55)
      const [x, y] = B.p(191, 480)
      tilt(g, x, y, -5, () => {
        brushBlock(g, -B.d(162), -B.d(35), B.d(324), B.d(70), yc, eo(k), 6)
        // 参考字距 57.5、墨迹 70–319（中点 194.5）：按墨迹居中，句尾「！」的半格空白不算
        inkLine(g, t('tag'), B.d(3), B.d(1), HEI(B.k(58), INK, 900, { align: 'center', maxW: B.d(310) }), k)
      })
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 08 整屏口播 + 三行白磨砂圆角条（左端黄色编号块 01 / 02 / 03）（c08，434 × 660）
// ═══════════════════════════════════════════════════════════════════

const ROW08 = [385, 462, 539]

talk({
  id: 'p41-num-rows',
  name: '整屏口播·三行白条·黄色编号块',
  board: { W: 434, H: 660 },
  texts: [['items', '三行（| 分隔）', '准备工作|具体步骤|注意事项']],
  cells: [host()],
  over: (o, t, g, B) => {
    const c = o.c
    mod(o, 'rows', '三行白条', () => {
      const items = listOf(t('items')).slice(0, ROW08.length)
      const fill = rgba(pcol(o, 'rowCol', '白条颜色', '#FFFFFF'), pnum(o, 'rowA', '白条不透明度', 0.92, 0, 1, 0.01))
      const yc = pcol(o, 'yCol', '编号块颜色', YEL)
      const ts = HEI(B.k(30.3), pcol(o, 'ink', '字色', NAVY), 700, { align: 'left', maxW: B.d(190) })
      const tn = HEI(B.k(33.5), INK, 900, { align: 'center' })
      const x0 = B.x(69)
      const w = B.d(294)
      const h = B.d(61)
      const r = B.d(12)
      items.forEach((s, i) => {
        const y0 = B.y(ROW08[i])
        slideIn(g, ap(o, 0.1 + i * 0.13, 0.5), -B.d(30), () => {
          c.save()
          c.shadowColor = 'rgba(20,30,50,0.22)'
          c.shadowBlur = B.d(12)
          c.shadowOffsetY = B.d(3)
          block(g, x0, y0, w, h, r, fill)
          c.restore()
          // 左端黄块：左边跟白条一起圆，右边小圆角
          c.save()
          c.beginPath()
          rrSub(c, x0, y0, w, h, r)
          c.clip()
          block(g, x0, y0, B.d(67), h, r, yc)
          c.restore()
          line(g, String(i + 1).padStart(2, '0'), x0 + B.d(33.5), y0 + h / 2 + B.d(1), tn)
          line(g, s, B.x(162), y0 + h / 2, ts)
        })
      })
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 09 整屏口播 + 底部白磨砂面板：左配图（蓝色素材标签、左上蓝角标）+ 右侧推荐理由清单（c09，436 × 648）
// ═══════════════════════════════════════════════════════════════════

const ROW09 = [499, 539, 578]

talk({
  id: 'p41-photo-reasons',
  name: '整屏口播·底部白面板·配图 + 推荐理由',
  board: { W: 436, H: 648 },
  texts: [
    ['tag', '配图标签', '素材插入'],
    ['head', '清单标题', '推荐理由'],
    ['items', '清单（| 分隔）', '风景优美|交通方便|适合打卡']
  ],
  rounds: [['roundSub', '配图圆角', 1.4]],
  cells: [hostUnder(436, 648, [1]), bc(22, 413, 216, 213, { roundKey: 'roundSub' })],
  under: (o, _B, g) => slot(o, g, 1, false, 'mountain'),
  over: (o, t, g, B) => {
    const c = o.c
    const blue = pcol(o, 'blue', '蓝色', BLUE)
    mod(o, 'panel', '白面板', () => {
      const k = ap(o, 0, 0.5)
      rise(g, k, B.d(20), () => {
        panel(o, g, B, [1], B.x(15), B.y(405), B.d(408), B.d(228), 10, 1)
        // 右侧白卡（比面板更白一点）
        block(g, B.x(248), B.y(413), B.d(167), B.d(213), B.d(8), 'rgba(255,255,255,0.75)')
        // 面板左上角一小段蓝色角标
        c.save()
        c.beginPath()
        c.moveTo(B.x(15), B.y(436))
        c.lineTo(B.x(15), B.y(415))
        c.arcTo(B.x(15), B.y(405), B.x(25), B.y(405), B.d(10))
        c.lineTo(B.x(46), B.y(405))
        c.strokeStyle = blue
        c.lineWidth = B.d(5)
        c.lineCap = 'round'
        c.stroke()
        c.restore()
      })
    })
    mod(o, 'tag', '蓝色标签', () => {
      const s = t('tag')
      if (!s) return
      const ts = HEI(B.k(19.6), '#FFFFFF', 700, { align: 'center', maxW: B.d(180) })
      const w = Math.max(B.d(60), widest(g, [s], ts) + B.d(18))
      slideIn(g, ap(o, 0.3, 0.5), -B.d(20), () => {
        block(g, B.x(25), B.y(425), w, B.d(36), B.d(6), blue)
        line(g, s, B.x(25) + w / 2, B.y(444), ts)
      })
    })
    mod(o, 'list', '推荐理由', () => {
      const k = ap(o, 0.25, 0.5)
      rise(g, k, B.d(14), () => {
        line(g, t('head'), B.x(332), B.y(448), HEI(B.k(30), pcol(o, 'headInk', '标题字色', INK), 800, { align: 'center', maxW: B.d(150) }))
        // 标题下一道浅分隔线
        c.save()
        c.beginPath()
        c.moveTo(B.x(258), B.y(472))
        c.lineTo(B.x(406), B.y(472))
        c.strokeStyle = 'rgba(30,50,90,0.12)'
        c.lineWidth = Math.max(1, B.d(1.6))
        c.stroke()
        c.restore()
      })
      // 参考清单是粗一点的藏青字，字距 24.3
      const ink = pcol(o, 'ink', '清单字色', '#1E2B48')
      const ts = HEI(B.k(24.3), ink, 700, { align: 'left', maxW: B.d(118) })
      listOf(t('items'))
        .slice(0, ROW09.length)
        .forEach((s, i) => {
          const y = B.y(ROW09[i])
          rise(g, ap(o, 0.35 + i * 0.12, 0.5), B.d(12), () => {
            c.beginPath()
            c.arc(B.x(277.5), y, B.d(3), 0, TAU)
            c.fillStyle = ink
            c.fill()
            line(g, s, B.x(292), y, ts)
          })
        })
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 10 整屏口播 + 底部白胶囊：左圆头像（蓝环）+ 关注我 / 副行 + 右侧黄圆 ↗（c10，434 × 648）
// ═══════════════════════════════════════════════════════════════════

talk({
  id: 'p41-follow-capsule',
  name: '整屏口播·底部关注胶囊·圆头像·黄色箭头',
  board: { W: 434, H: 648 },
  texts: [
    ['head', '大字', '关注我'],
    ['sub', '副行', '每天分享实用干货']
  ],
  // 头像：照片 r39 + 蓝环 3（参考外径 ≈42，圆心 83,557）
  cells: [hostUnder(434, 648, [1]), bcircle(83, 557, 78, {})],
  under: (o, _B, g) => slot(o, g, 1, false, 'user'),
  over: (o, t, g, B) => {
    const c = o.c
    const blue = pcol(o, 'blue', '蓝色', BLUE)
    mod(o, 'cap', '白胶囊', () => {
      const k = ap(o, 0, 0.55)
      rise(g, k, B.d(20), () => {
        const x0 = B.x(23)
        const y0 = B.y(501)
        const w = B.x(414) - x0
        const h = B.d(112)
        outside(o, [1], () => {
          c.save()
          c.shadowColor = 'rgba(20,30,50,0.25)'
          c.shadowBlur = B.d(14)
          c.shadowOffsetY = B.d(4)
          block(g, x0, y0, w, h, h / 2, rgba(pcol(o, 'capCol', '胶囊颜色', '#FFFFFF'), 0.95))
          c.restore()
        })
        line(g, t('head'), B.x(141), B.y(540), HEI(B.k(31.8), blue, 900, { align: 'left', maxW: B.d(200) }))
        line(g, t('sub'), B.x(141), B.y(577), HEI(B.k(23.6), pcol(o, 'ink', '副行字色', '#11346C'), 600, { align: 'left', maxW: B.d(200) }))
      })
      cellRing(o, g, 1, blue, B.k(3), k, 'rgba(47,123,245,0.35)', B.k(6))
    })
    mod(o, 'go', '黄圆箭头', () => {
      const [x, y] = B.p(366, 557)
      pop(g, ap(o, 0.4, 0.5), x, y, () => {
        c.save()
        c.shadowColor = 'rgba(0,0,0,0.2)'
        c.shadowBlur = B.d(6)
        c.beginPath()
        c.arc(x, y, B.d(20), 0, TAU)
        c.fillStyle = pcol(o, 'yCol', '黄色', YEL)
        c.fill()
        c.restore()
        fillIco(g, 'arrowUR', x, y, B.k(15), INK)
      })
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 11 整屏口播 + 右上画中画（蓝框发光、顶边蓝条往左多伸）+ 底部深藏青胶囊 + 底部黑底字幕（c11，438 × 648）
// ═══════════════════════════════════════════════════════════════════

talk({
  id: 'p41-pip-blue-frame',
  name: '整屏口播·右上画中画蓝框·黑底字幕',
  // 横屏 / 方屏：空余插在画中画左边（贴右边），字幕框按两头中点居中
  board: { W: 438, H: 648, gx: [[220, 1]] },
  texts: [
    ['tag', '画中画标签', '画中画素材'],
    ['sub', '字幕', '这就是我最喜欢的地方']
  ],
  rounds: [['roundSub', '画中画圆角', 1.8]],
  cells: [hostUnder(438, 648, [1]), bc(242, 30, 185, 238, { roundKey: 'roundSub' })],
  under: (o, _B, g) => slot(o, g, 1, false, 'sun'),
  over: (o, t, g, B) => {
    const c = o.c
    const blue = pcol(o, 'blue', '蓝色', BLUE)
    mod(o, 'frame', '蓝框', () => {
      const k = ap(o, 0, 0.5)
      cellRing(o, g, 1, blue, B.k(3.2), k, 'rgba(47,123,245,0.6)', B.k(12))
      // 画面里面再一圈白细边（压在画面边上，不往外长）
      cellRing(o, g, 1, pcol(o, 'frameIn', '内白边', '#FFFFFF'), B.k(2.4), k, '', 2, -B.k(2.4) * g.u)
      // 顶边一道蓝条，往左多伸一截（渐隐）
      const x0 = B.x(222)
      const x1 = B.x(430)
      const gr = c.createLinearGradient(x0, 0, x0 + B.d(40), 0)
      gr.addColorStop(0, rgba(blue, 0))
      gr.addColorStop(1, blue)
      c.save()
      c.globalAlpha *= clamp(k * 1.5, 0, 1)
      c.fillStyle = gr
      c.beginPath()
      rrSub(c, x0, B.y(28), x1 - x0, B.d(7), B.d(3.5))
      c.fill()
      c.restore()
    })
    mod(o, 'tag', '深藏青胶囊', () => {
      const s = t('tag')
      if (!s) return
      const ts = HEI(B.k(22.6), '#FFFFFF', 700, { align: 'center', maxW: B.d(170) })
      const w = Math.max(B.d(100), widest(g, [s], ts) + B.d(36))
      const cx = B.x(345.5)
      const y0 = B.y(231)
      rise(g, ap(o, 0.3, 0.5), B.d(12), () => {
        block(g, cx - w / 2, y0, w, B.d(37), B.d(18.5), 'rgba(22,34,62,0.92)', blue, B.d(2))
        line(g, s, cx, y0 + B.d(19.5), ts)
      })
    })
    mod(o, 'sub', '字幕框', () => subBox(o, g, B, t('sub'), (B.x(83) + B.x(374)) / 2, 562, 46, 25.6, 19, 0.72, ap(o, 0.2, 0.5)))
  }
})

// ═══════════════════════════════════════════════════════════════════
// 12 整屏口播 + 右侧半透明暗面板（左边大圆角、贴右边）+ 点赞 / 收藏 / 评论 / 分享四个白圆图标（c12，434 × 648）
// ═══════════════════════════════════════════════════════════════════

const ACT12: Array<[number, 'thumb' | 'star' | 'chat' | 'share']> = [
  [165, 'thumb'],
  [266, 'star'],
  [370, 'chat'],
  [471, 'share']
]

talk({
  id: 'p41-side-actions-panel',
  name: '整屏口播·右侧暗面板·点赞收藏评论分享',
  board: { W: 434, H: 648, gx: [[255, 1]] },
  texts: [['btns', '四项文字（| 分隔）', '点赞|收藏|评论|分享']],
  cells: [host()],
  over: (o, t, g, B) => {
    const c = o.c
    mod(o, 'panel', '暗面板', () => {
      const x0 = B.x(261)
      const y0 = B.y(121)
      const h = B.d(400)
      const r = B.d(40)
      slideIn(g, ap(o, 0, 0.5), B.d(40), () => {
        c.save()
        c.beginPath()
        c.moveTo(o.w + 2, y0)
        c.lineTo(x0 + r, y0)
        c.arcTo(x0, y0, x0, y0 + r, r)
        c.lineTo(x0, y0 + h - r)
        c.arcTo(x0, y0 + h, x0 + r, y0 + h, r)
        c.lineTo(o.w + 2, y0 + h)
        c.closePath()
        c.fillStyle = rgba(pcol(o, 'panelCol', '面板颜色', '#1A1D24'), pnum(o, 'panelA', '面板不透明度', 0.42, 0, 1, 0.01))
        c.fill()
        c.restore()
      })
    })
    mod(o, 'acts', '四个图标', () => {
      const labels = listOf(t('btns'))
      const blue = pcol(o, 'blue', '图标蓝', BLUE)
      const ts = HEI(B.k(26), pcol(o, 'ink', '字色', '#FFFFFF'), 800, { align: 'left', maxW: B.d(76) })
      ACT12.forEach(([cy, ic], i) => {
        const x = B.x(305)
        const y = B.y(cy)
        pop(g, ap(o, 0.15 + i * 0.1, 0.5), x, y, () => {
          c.save()
          c.shadowColor = 'rgba(0,0,0,0.25)'
          c.shadowBlur = B.d(8)
          c.beginPath()
          c.arc(x, y, B.d(38), 0, TAU)
          c.fillStyle = '#FFFFFF'
          c.fill()
          c.restore()
          if (ic === 'star') fillIco(g, 'star', x, y + B.d(1), B.k(23), pcol(o, 'yCol', '星星黄', YEL))
          else fillIco(g, ic, x, y + B.d(ic === 'chat' ? 2 : 1), B.k(ic === 'chat' ? 21 : 22), blue, '#FFFFFF')
        })
        if (labels[i]) rise(g, ap(o, 0.25 + i * 0.1, 0.5), B.d(10), () => line(g, labels[i], B.x(357), y, ts))
      })
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 13 斜切三分屏：左人像 / 中间斜带配图 / 右下三角配图（两道平行白斜条）+ 黄色描边大字 + 斜放白胶囊（c13，436 × 638）
// 两条斜边：x = 337.4 − 0.2567·y、x = 518 − 0.2567·y（B 在 y≈319 出右边）；顶点给到版面上下各 2000 外，任何画幅斜边都通到画面边上
// ═══════════════════════════════════════════════════════════════════

const SL13 = 0.2567
const A13 = (y: number): number => 337.4 - SL13 * y
const B13 = (y: number): number => 518 - SL13 * y
const Y13: [number, number] = [-2000, 2638]

talk({
  id: 'p41-diagonal-split',
  name: '斜切三分屏·黄色大字·白胶囊',
  // 横屏 / 方屏：空余左右各一半，三格一起居中（gx 放到很远，斜边上的点都按同一个偏移落位，两条斜边保持平行）
  board: { W: 436, H: 638, gx: [[-9000, 1], [9000, 1]] },
  texts: [
    ['title', '黄色大字', '旅行的意义'],
    ['sub', '胶囊文字', '不只是看风景']
  ],
  cells: [
    hostUnder(436, 638, [1, 2]),
    bpoly([
      [A13(Y13[0]), Y13[0]],
      [B13(Y13[0]), Y13[0]],
      [B13(Y13[1]), Y13[1]],
      [A13(Y13[1]), Y13[1]]
    ]),
    bpoly([
      [B13(Y13[0]), Y13[0]],
      [6000, Y13[0]],
      [6000, Y13[1]],
      [B13(Y13[1]), Y13[1]]
    ])
  ],
  under: (o, _B, g) => {
    slot(o, g, 1, false, 'image')
    slot(o, g, 2, false, 'mountain')
  },
  over: (o, t, g, B) => {
    const c = o.c
    mod(o, 'seams', '白斜条', () => {
      const k = ap(o, 0, 0.5)
      c.save()
      c.globalAlpha *= clamp(k * 1.5, 0, 1)
      c.strokeStyle = pcol(o, 'seamCol', '斜条颜色', '#FFFFFF')
      c.lineWidth = B.d(9)
      c.shadowColor = 'rgba(0,0,0,0.2)'
      c.shadowBlur = B.d(6)
      for (const f of [A13, B13]) {
        c.beginPath()
        c.moveTo(B.x(f(Y13[0])), B.y(Y13[0]))
        c.lineTo(B.x(f(Y13[1])), B.y(Y13[1]))
        c.stroke()
      }
      c.restore()
    })
    mod(o, 'title', '黄色大字', () => {
      const k = ap(o, 0.1, 0.55)
      const [x, y] = B.p(195, 476)
      // 参考字距 ≈66.7（摆正后逐字起点量），墨迹 32–353
      rise(g, k, B.d(20), () => tilt(g, x, y, -8, () => inkLine(g, t('title'), 0, 0, bigTs(B, 66.5, pcol(o, 'titleCol', '大字颜色', YEL), 360), k)))
    })
    mod(o, 'cap', '白胶囊', () => {
      const k = ap(o, 0.3, 0.5)
      const [x, y] = B.p(216, 556)
      pop(g, k, x, y, () => capsule(o, g, B, t('sub'), x, y, 257, 54, -8, 36, 1))
      burst(
        g,
        B.x(82),
        B.y(566),
        [
          [168, B.d(6), B.d(36)],
          [196, B.d(8), B.d(32)],
          [222, B.d(6), B.d(26)]
        ],
        [pcol(o, 'yCol', '黄色', YEL), '#FFFFFF', pcol(o, 'yCol', '黄色', YEL)],
        B.d(5),
        ap(o, 0.5, 0.5)
      )
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 14 整屏口播 + 蓝色「今日重点」标签（压在白卡左上）+ 白磨砂卡三项蓝勾清单（行间细线）（c14，434 × 638）
// ═══════════════════════════════════════════════════════════════════

const ROW14 = [442, 503, 567]

talk({
  id: 'p41-today-points',
  name: '整屏口播·今日重点标签·白卡三项对勾',
  board: { W: 434, H: 638 },
  texts: [
    ['tag', '标签', '今日重点'],
    ['items', '清单（| 分隔）', '行程安排|必备物品|注意事项']
  ],
  cells: [host()],
  over: (o, t, g, B) => {
    const c = o.c
    const blue = pcol(o, 'blue', '蓝色', BLUE)
    mod(o, 'card', '白卡 + 标签', () => {
      const k = ap(o, 0.05, 0.55)
      rise(g, k, B.d(20), () => {
        card(g, B.x(20), B.y(388), B.d(398), B.d(227), B.k(14), frost(B, pcol(o, 'cardCol', '卡片颜色', '#FFFFFF'), 0.95), 1)
        const s = t('tag')
        if (!s) return
        const ts = HEI(B.k(29.3), '#FFFFFF', 700, { align: 'center', maxW: B.d(240) })
        const w = Math.max(B.d(120), widest(g, [s], ts) + B.d(56))
        c.save()
        c.shadowColor = 'rgba(30,80,200,0.35)'
        c.shadowBlur = B.d(8)
        c.shadowOffsetY = B.d(2)
        block(g, B.x(20), B.y(352), w, B.d(50), B.d(12), pcol(o, 'tagCol', '标签颜色', BLUE))
        c.restore()
        line(g, s, B.x(20) + w / 2, B.y(377), ts)
      })
    })
    mod(o, 'items', '三项清单', () => {
      const items = listOf(t('items')).slice(0, ROW14.length)
      const ts = HEI(B.k(30.7), pcol(o, 'ink', '字色', NAVY), 700, { align: 'left', maxW: B.d(300) })
      items.forEach((s, i) => {
        const y = B.y(ROW14[i])
        rise(g, ap(o, 0.3 + i * 0.12, 0.5), B.d(12), () => {
          glyph(g, 'check', B.x(63), y, B.k(15), blue, { lw: B.k(4.4) })
          line(g, s, B.x(91), y, ts)
          if (i < items.length - 1) {
            const ly = B.y([472, 535][i] ?? ROW14[i] + 31)
            c.save()
            c.beginPath()
            c.moveTo(B.x(50), ly)
            c.lineTo(B.x(390), ly)
            c.strokeStyle = 'rgba(30,50,90,0.13)'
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
// 15 整屏口播 + 右侧白面板竖排三张配图 + 底部黑底长字幕框（c15，438 × 638）
// ═══════════════════════════════════════════════════════════════════

const PIC15: Array<[number, number]> = [
  [50, 168],
  [183, 312],
  [327, 462]
]

talk({
  id: 'p41-side-panel-sub',
  name: '整屏口播·右侧白面板三张配图·黑底字幕',
  // 横屏 / 方屏：空余插在面板左边（贴右边），字幕框按两头中点居中
  // 9:16：多出来的高插进三张配图中间 + 面板和字幕之间 + 上下边（近似整体等比拉高，面板 / 字幕占的位置跟参考一样）
  board: { W: 438, H: 638, gx: [[272, 1]], gy: [[0, 1], [109, 2], [247.5, 2], [394.5, 2], [504, 1], [638, 1]] },
  texts: [['sub', '字幕', '这些都是我这次旅行的精彩瞬间']],
  rounds: [['roundSub', '配图圆角', 1.4]],
  cells: [hostUnder(438, 638, [1, 2, 3]), ...PIC15.map(([y0, y1]) => bc(287, y0, 133, y1 - y0, { roundKey: 'roundSub' }, 'y'))],
  under: (o, _B, g) => {
    const icons: Glyph[] = ['cup', 'mountain', 'user']
    icons.forEach((ic, j) => slot(o, g, j + 1, false, ic))
  },
  over: (o, t, g, B) => {
    mod(o, 'panel', '白面板', () => panel(o, g, B, [1, 2, 3], B.x(280), B.y(42), B.d(148), B.y(470) - B.y(42), 8, ap(o, 0, 0.5)))
    mod(o, 'sub', '字幕框', () => subBox(o, g, B, t('sub'), (B.x(35) + B.x(410)) / 2, 538, 42, 24.8, 15, 0.72, ap(o, 0.2, 0.5)))
  }
})

// ═══════════════════════════════════════════════════════════════════
// 16 整屏口播 + 斜排白色描边大字「你也可以试试」+ 蓝笔刷 + 斜放白胶囊 + 右侧蓝色之字线（c16，434 × 638）
// ═══════════════════════════════════════════════════════════════════

talk({
  id: 'p41-try-it',
  name: '整屏口播·你也可以试试·蓝笔刷·白胶囊',
  board: { W: 434, H: 638 },
  texts: [
    ['title', '大字', '你也可以试试'],
    ['sub', '胶囊文字', '真的很不错！']
  ],
  cells: [host()],
  over: (o, t, g, B) => {
    const c = o.c
    const blue = pcol(o, 'blue', '蓝色', BLUE)
    mod(o, 'brush', '蓝笔刷', () => {
      // 参考 3× 放大：蓝笔刷 x≈30–263（右头在胶囊右上方就收了）
      const [x, y] = B.p(147, 515)
      tilt(g, x, y, -8, () => brushBlock(g, -B.d(117), -B.d(13), B.d(234), B.d(26), blue, eo(ap(o, 0.25, 0.5)), 3))
    })
    mod(o, 'title', '白色大字', () => {
      const k = ap(o, 0.05, 0.55)
      const [x, y] = B.p(214, 460)
      rise(g, k, B.d(20), () => tilt(g, x, y, -8, () => inkLine(g, t('title'), 0, 0, bigTs(B, 57.4, pcol(o, 'titleCol', '大字颜色', '#FFFFFF'), 370), k)))
    })
    mod(o, 'cap', '白胶囊', () => {
      const [x, y] = B.p(170, 540)
      pop(g, ap(o, 0.35, 0.5), x, y, () => capsule(o, g, B, t('sub'), x, y, 245, 54, -8, 35, 1))
    })
    mod(o, 'zig', '蓝色之字线', () => {
      const k = ap(o, 0.55, 0.45)
      if (k <= 0) return
      const P: Pt[] = [B.p(311, 535), B.p(340, 506), B.p(359, 524), B.p(392, 500)]
      c.save()
      c.globalAlpha *= clamp(k * 1.5, 0, 1)
      c.beginPath()
      P.forEach(([px, py], i) => (i ? c.lineTo(px, py) : c.moveTo(px, py)))
      c.strokeStyle = blue
      c.lineWidth = B.d(7)
      c.lineCap = 'round'
      c.lineJoin = 'miter'
      c.stroke()
      c.restore()
    })
  }
})
