/**
 * 排版 · 口播出镜 P38（「排版参考1/口播/短视频模板布局图集.png」：12 款浅色口播布局，白细边圆角格 + 磨砂白卡）。
 * 图集每格外面那道圆角细框是图集自己的格子（手机屏幕样子），不画；格子下面没有编号说明。
 *
 * 版面：每格放大 2 倍（_tmp_pb/p38/cNN.png，kb/boxes.json 量的框），量法见 talkKit.ts。
 * 这 12 张都比 9:16 瘦（只有 10 略胖）：9:16 下版面高撑满，多出来的一点宽按 gx 插；横屏 / 方屏版面居中，
 * 整屏口播款的贴边元件（左侧要点栏、右侧按钮列、右上配图）按 gx 留在原来那条边上。
 * 分格款（02 / 03 / 05 / 06 / 07）格子之间露出来的是糊掉的房间：over 里拿人像格的画面放大虚化铺满（blurBack），
 * 拿不到画布像素时露出 under 画的灰蓝底。01 是整屏口播 + 圆外虚化压暗（圆里清楚）。
 * 配图格 = 上层轨道（没放素材时露出占位）；整屏口播上叠配图的（08 / 10 / 12）人物格写 front 挖洞。
 */
import { TAU, clamp, rgba, rrSub } from '../stickerPack/kit'
import { brushBlock, eo, line, swash, textW } from './els'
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
  burst,
  card,
  cellBox,
  cellRing,
  fillIco,
  glyph,
  host,
  iconDisc,
  lightBg,
  listOf,
  mod,
  pairsOf,
  pcol,
  pnum,
  pop,
  rise,
  slideIn,
  slot,
  talk
} from './talkKit'

/** 字：近黑藏青 / 深藏青 */
const INK = '#141C2E'
const NAVY = '#1B2944'
/** 蓝（图标圆、描边）、黄（标签 / 笔刷） */
const BLUE = '#2F6BF0'
const BLUE2 = '#4A8DF2'
const YEL = '#FFD21F'
/** 深藏青半透明（胶囊 / 按钮块） */
const DEEP = 'rgba(16,27,48,0.86)'

/** 偏方的大人像格按人脸取景（竖长条不加，见 talkKit 说明） */
const face = (x: Partial<RefCell> = {}): Partial<RefCell> => ({ role: 'face', ring: false, anim: 'none', ...x })

/** 灰蓝底（虚化铺底拿不到画面时露出来；参考格子缝里是 #8E99A7 → #505A67 的糊房间） */
function bg(o: O, B: BM): void {
  lightBg(o, B, [[220, 300, 320, 0.3]], '#97A2B0', '#4F5966', '#D3DAE3')
}

/** 格子缝里的糊房间：人像格（第 0 格）的画面放大虚化铺满，keep 这几格不动 */
function room(o: O, keep: number[], dim = 0.22): void {
  blurBack(o, keep, pnum(o, 'blur', '背景虚化', 3.2, 0, 8, 0.1), pnum(o, 'dim', '背景压暗', dim, 0, 0.9, 0.01), '#1A2230', cellBox(o, 0))
}

/** 白细边（参考每格一圈 ≈3px 白边） */
function frames(o: O, g: G, B: BM, idx: number[], lw = 3): void {
  const col = pcol(o, 'frameCol', '白边颜色', '#FFFFFF')
  const k = ap(o, 0, 0.5)
  idx.forEach((i) => cellRing(o, g, i, col, B.k(lw), k, 'rgba(0,0,0,0.18)', B.k(6)))
}

/** 白磨砂卡 */
function frost(B: BM, fill: string, a = 0.92): CardLook {
  return { fill: rgba(fill, a), sheen: 0, edge: 'rgba(255,255,255,0.95)', edgeW: B.k(1.5), shadow: 'rgba(20,30,50,0.22)', blur: B.k(18), oy: B.k(5) }
}

/** 斜着画（以 x, y 为中心转 deg 度） */
function tilt(g: G, x: number, y: number, deg: number, fn: () => void): void {
  const c = g.c
  c.save()
  c.translate(x, y)
  c.rotate((deg * Math.PI) / 180)
  fn()
  c.restore()
}

// ═══════════════════════════════════════════════════════════════════
// 01 圆形人像 + 语音字卡 + 进度条（c01，488 × 882）
// 整屏口播，圆外虚化压暗；白环右边一段蓝色进度弧；下面白磨砂字卡（蓝圆头像 + 粗标题 + 说明 + 蓝声波）；底部时间 + 进度条
// ═══════════════════════════════════════════════════════════════════

/** 声波竖条高（参考像素，中间高两边低） */
const WAVE01 = [20, 34, 50, 30, 56, 38, 24, 14]

talk({
  id: 'p38-ring-voice',
  name: '圆形人像·语音字卡·底部进度条',
  board: { W: 488, H: 882 },
  texts: [
    ['title', '标题', '今天聊聊'],
    ['sub', '副标题', '生活中的小确幸'],
    ['time', '时间', '00:32']
  ],
  cells: [host()],
  over: (o, t, g, B) => {
    const c = o.c
    const [cx, cy] = B.p(244, 302)
    const R = B.d(200)
    // 圆外：同一画面虚化压暗（参考是糊掉的房间），圆里清楚
    blurBack(
      o,
      (cc) => {
        cc.moveTo(cx + R, cy)
        cc.arc(cx, cy, R, 0, TAU)
      },
      pnum(o, 'blur', '背景虚化', 3.6, 0, 8, 0.1),
      pnum(o, 'dim', '背景压暗', 0.5, 0, 0.9, 0.01),
      '#151C27'
    )
    mod(o, 'ring', '白环进度弧', () => {
      const k = ap(o, 0, 0.6)
      const lw = B.d(15)
      c.save()
      c.globalAlpha *= clamp(k * 1.5, 0, 1)
      c.shadowColor = 'rgba(0,0,0,0.3)'
      c.shadowBlur = B.d(18)
      c.beginPath()
      c.arc(cx, cy, R + lw / 2, 0, TAU)
      c.strokeStyle = pcol(o, 'ringCol', '圆环颜色', '#F3F5F9')
      c.lineWidth = lw
      c.stroke()
      c.restore()
      // 蓝色进度弧：从一点钟顺时针走到六点钟（进度 0.42），起头一小段浅蓝
      const a0 = -Math.PI / 3
      const sweep = TAU * pnum(o, 'prog', '圆环进度', 0.42, 0, 1, 0.01) * eo(ap(o, 0.25, 1.2))
      if (sweep > 0.001) {
        const rr = R + lw * 0.58
        c.save()
        c.lineCap = 'round'
        c.shadowColor = 'rgba(60,130,240,0.55)'
        c.shadowBlur = B.d(8)
        c.beginPath()
        c.arc(cx, cy, rr, a0, a0 + sweep)
        c.strokeStyle = pcol(o, 'progCol', '进度颜色', BLUE2)
        c.lineWidth = lw * 0.62
        c.stroke()
        c.beginPath()
        c.arc(cx, cy, rr, a0 - 0.02, a0 + Math.min(sweep, 0.2))
        c.strokeStyle = 'rgba(190,214,250,0.95)'
        c.lineWidth = lw * 0.62
        c.stroke()
        c.restore()
      }
    })
    mod(o, 'card', '语音字卡', () => {
      const k = ap(o, 0.35, 0.6)
      const ink = pcol(o, 'ink', '标题字色', INK)
      rise(g, k, B.d(30), () => {
        card(g, B.x(33), B.y(565), B.x(457) - B.x(33), B.d(138), B.k(26), frost(B, pcol(o, 'cardCol', '字卡颜色', '#F7F9FC')), 1)
        iconDisc(g, 'person', B.x(86), B.y(612), B.k(32), ['#5C9BFF', '#2563E8'])
        line(g, t('title'), B.x(140), B.y(613), HEI(B.k(35), ink, 800, { align: 'left', maxW: B.d(190) }))
        line(g, t('sub'), B.x(118), B.y(668), HEI(B.k(28), pcol(o, 'ink2', '副标题字色', NAVY), 600, { align: 'left', maxW: B.d(215) }))
        // 声波：竖条跟着时间起伏
        const col = pcol(o, 'waveCol', '声波颜色', BLUE2)
        c.save()
        c.lineCap = 'round'
        c.strokeStyle = col
        c.lineWidth = B.d(5.5)
        WAVE01.forEach((h, i) => {
          const a = o.thumb ? 1 : 0.62 + 0.38 * Math.abs(Math.sin(o.t * 5.2 + i * 1.7))
          const x = B.x(352 + i * 11)
          const hh = B.d(h) * a
          c.beginPath()
          c.moveTo(x, B.y(628) - hh / 2)
          c.lineTo(x, B.y(628) + hh / 2)
          c.stroke()
        })
        c.restore()
      })
    })
    mod(o, 'bar', '时间 + 进度条', () => {
      const k = ap(o, 0.55, 0.6)
      // 横屏 / 方屏：进度条拉满画面宽（播放器那种）
      const x0 = B.wide ? o.w * 0.08 : B.x(38)
      const x1 = B.wide ? o.w * 0.92 : B.x(452)
      const y = B.y(821)
      const p = pnum(o, 'barP', '播放进度', 0.31, 0, 1, 0.01)
      c.save()
      c.globalAlpha *= clamp(k * 1.5, 0, 1)
      c.lineCap = 'round'
      c.lineWidth = B.d(6)
      c.beginPath()
      c.moveTo(x0, y)
      c.lineTo(x1, y)
      c.strokeStyle = 'rgba(255,255,255,0.3)'
      c.stroke()
      c.beginPath()
      c.moveTo(x0, y)
      c.lineTo(x0 + (x1 - x0) * p * eo(k), y)
      c.strokeStyle = 'rgba(255,255,255,0.95)'
      c.stroke()
      c.restore()
      line(g, t('time'), x1, B.y(796), HEI(B.k(20), 'rgba(255,255,255,0.8)', 500, { align: 'right' }), k)
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 02 左侧竖长人像 + 右侧三张配图 + 左下字卡（c02，442 × 810）
// ═══════════════════════════════════════════════════════════════════

talk({
  id: 'p38-side-three',
  name: '左侧竖长人像·右侧三张配图·底部字卡',
  // 横屏 / 方屏：空余插在人像中线、配图列中线（人像 + 字卡、三张配图跟着变宽）和左右两边，两列之间只分一点
  board: {
    W: 442,
    H: 810,
    wide: {
      gx: [
        [-1, 1.2],
        [136.5, 0.9],
        [275.5, 0.2],
        [361.5, 0.8],
        [443, 1.2]
      ]
    }
  },
  texts: [['cap', '字卡（/ 分行）', '这座城市/真的太治愈了']],
  rounds: [
    ['roundMain', '人像圆角', 3.1],
    ['roundSub', '配图圆角', 3.1]
  ],
  cells: [
    { ...bc(5, 3, 263, 662, { anim: 'none', roundKey: 'roundMain' }, 'y', undefined, 0.75), wide: { stretch: 'xy' } },
    { ...bc(283, 5, 157, 232, { roundKey: 'roundSub' }), wide: { stretch: 'x' } },
    { ...bc(283, 258, 157, 197, { roundKey: 'roundSub' }), wide: { stretch: 'x' } },
    { ...bc(283, 475, 157, 197, { roundKey: 'roundSub' }), wide: { stretch: 'x' } }
  ],
  under: (o, B, g) => {
    bg(o, B)
    const icons: Glyph[] = ['mountain', 'image', 'cup']
    icons.forEach((ic, j) => slot(o, g, j + 1, false, ic))
  },
  over: (o, t, g, B) => {
    room(o, [0, 1, 2, 3])
    frames(o, g, B, [0, 1, 2, 3])
    mod(o, 'cap', '字卡', () => {
      const k = ap(o, 0.3, 0.6)
      const ink = pcol(o, 'ink', '字色', INK)
      const rows = listOf(t('cap')).slice(0, 2)
      rise(g, k, B.d(24), () => {
        card(g, B.x(3), B.y(668), B.x(268) - B.x(3), B.d(140), B.k(20), frost(B, pcol(o, 'cardCol', '字卡颜色', '#F6F8FB')), 1)
        // 蓝色下箭头 ⌄
        const c = g.c
        const [vx, vy] = B.p(31, 705)
        c.save()
        c.beginPath()
        c.moveTo(vx - B.d(8), vy - B.d(4.5))
        c.lineTo(vx, vy + B.d(4))
        c.lineTo(vx + B.d(8), vy - B.d(4.5))
        c.lineCap = 'round'
        c.lineJoin = 'round'
        c.strokeStyle = pcol(o, 'icoCol', '图标颜色', BLUE)
        c.lineWidth = B.d(5)
        c.stroke()
        c.restore()
        rows.forEach((s, i) => line(g, s, B.x(55), B.y(712 + i * 53), HEI(B.k(32), ink, 800, { align: 'left', maxW: B.d(205) })))
      })
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 03 上方人像 + 下方配图 + 深色胶囊标题（c03，426 × 806）
// ═══════════════════════════════════════════════════════════════════

talk({
  id: 'p38-top-photo',
  name: '上方人像·下方配图·胶囊标题',
  // 横屏 / 方屏：横向拉开到 1.6 倍，人像、配图两格跟着变宽（胶囊贴着配图左边走）
  board: { W: 426, H: 806, wide: { fx: 1.6 } },
  texts: [['tag', '胶囊标题', '向往的生活']],
  rounds: [
    ['roundMain', '人像圆角', 3.1],
    ['roundSub', '配图圆角', 3.1]
  ],
  cells: [
    { ...bc(4, 4, 418, 476, face({ roundKey: 'roundMain' })), wide: { stretch: 'x' } },
    { ...bc(4, 502, 418, 304, { roundKey: 'roundSub' }), wide: { stretch: 'x' } }
  ],
  under: (o, B, g) => {
    bg(o, B)
    slot(o, g, 1, false, 'mountain')
  },
  over: (o, t, g, B) => {
    room(o, [0, 1], 0.3)
    frames(o, g, B, [0, 1])
    mod(o, 'tag', '胶囊标题', () => {
      const k = ap(o, 0.35, 0.6)
      const s = t('tag')
      if (!s) return
      const ts = HEI(B.k(34), pcol(o, 'ink', '字色', '#FFFFFF'), 800, { align: 'center', maxW: B.d(360) })
      const w = Math.max(B.d(150), Math.min(B.d(390), textW(g, s, ts) + B.d(56)))
      const x0 = B.x(25)
      slideIn(g, k, -B.d(30), () => {
        card(g, x0, B.y(718), w, B.d(62), B.k(31), { fill: pcol(o, 'tagCol', '胶囊颜色', DEEP), sheen: 0, shadow: 'rgba(0,0,0,0.3)', blur: B.k(12), oy: B.k(3) }, 1)
        line(g, s, x0 + w / 2, B.y(749), ts)
      })
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 04 整屏口播 + 左侧「今日要点」竖栏（c04，394 × 808）
// 白磨砂竖栏贴左边：顶上蓝标签条，三项（蓝圆图标 + 两行粗字），项间细线；人在右边
// ═══════════════════════════════════════════════════════════════════

const ROW04 = [192, 415, 632]

talk({
  id: 'p38-left-points',
  name: '整屏口播·左侧今日要点竖栏',
  // 横屏 / 方屏：多出来的宽插在竖栏右边（竖栏贴左边）
  board: { W: 394, H: 808, gx: [[182, 1]] },
  texts: [
    ['head', '栏头', '今日要点'],
    ['items', '三项（「标题 说明」/ 分隔）', '选题 要有兴趣/逻辑 要清晰/表达 要真诚']
  ],
  cells: [host()],
  over: (o, t, g, B) => {
    const c = o.c
    const x0 = B.x(4)
    const W = B.d(166)
    const y0 = B.y(55)
    const H = B.y(790) - y0
    mod(o, 'panel', '要点竖栏', () => {
      const k = ap(o, 0, 0.6)
      slideIn(g, k, -B.d(40), () => {
        card(g, x0, y0, W, H, B.k(14), frost(B, pcol(o, 'panelCol', '竖栏颜色', '#F5F8FC'), 0.9), 1)
        // 顶上蓝标签条（跟竖栏同一个圆角，只圆上面两个角）
        c.save()
        c.beginPath()
        rrSub(c, x0, y0, W, H, Math.min(B.d(14), W / 2))
        c.clip()
        const gr = c.createLinearGradient(0, y0, 0, y0 + B.d(67))
        const hc = pcol(o, 'headCol', '栏头颜色', BLUE)
        gr.addColorStop(0, hc)
        gr.addColorStop(1, rgba(hc, 0.92))
        c.fillStyle = gr
        c.fillRect(x0, y0, W, B.d(67))
        c.restore()
        line(g, t('head'), x0 + W / 2, y0 + B.d(34), HEI(B.k(30), '#FFFFFF', 800, { align: 'center', maxW: W * 0.88 }))
      })
    })
    mod(o, 'items', '三项要点', () => {
      const rows = pairsOf(t('items')).slice(0, ROW04.length)
      const ink = pcol(o, 'ink', '字色', NAVY)
      const icons: Glyph[] = ['bulb', 'star', 'target']
      const disc = pcol(o, 'discCol', '图标圆颜色', BLUE)
      rows.forEach(([a, b], i) => {
        const y = B.y(ROW04[i])
        const k = ap(o, 0.25 + i * 0.15, 0.5)
        pop(g, k, x0 + B.d(61), y, () => iconDisc(g, icons[i], x0 + B.d(61), y, B.k(33), [rgba(disc, 0.78), disc]))
        rise(g, k, B.d(16), () => {
          line(g, `${i + 1}. ${a}`, B.x(30), y + B.d(73), HEI(B.k(28), ink, 800, { align: 'left', maxW: W - B.d(36) }))
          if (b) line(g, b, B.x(30), y + B.d(113), HEI(B.k(28), ink, 800, { align: 'left', maxW: W - B.d(36) }))
        })
        if (i < rows.length - 1) {
          const ly = B.y(ROW04[i] + (i ? 157 : 160))
          c.save()
          c.globalAlpha *= clamp(k * 1.5, 0, 1)
          c.beginPath()
          c.moveTo(B.x(30), ly)
          c.lineTo(B.x(145), ly)
          c.strokeStyle = 'rgba(120,150,200,0.35)'
          c.lineWidth = Math.max(1, B.d(1.6))
          c.stroke()
          c.restore()
        }
      })
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 05 上方人像 + 下方四宫格配图（c05，426 × 806，无字）
// ═══════════════════════════════════════════════════════════════════

talk({
  id: 'p38-top-grid4',
  name: '上方人像·下方四宫格配图',
  // 横屏 / 方屏：横向拉开到 1.6 倍，人像和四宫格一起变宽（格缝跟着放宽一点）
  board: { W: 426, H: 806, wide: { fx: 1.6 } },
  rounds: [
    ['roundMain', '人像圆角', 3.1],
    ['roundSub', '配图圆角', 3.1]
  ],
  cells: [
    { ...bc(4, 4, 418, 428, face({ roundKey: 'roundMain' })), wide: { stretch: 'x' } },
    { ...bc(4, 450, 201, 168, { roundKey: 'roundSub' }), wide: { stretch: 'x' } },
    { ...bc(222, 450, 200, 168, { roundKey: 'roundSub' }), wide: { stretch: 'x' } },
    { ...bc(4, 632, 201, 170, { roundKey: 'roundSub' }), wide: { stretch: 'x' } },
    { ...bc(222, 632, 200, 170, { roundKey: 'roundSub' }), wide: { stretch: 'x' } }
  ],
  under: (o, B, g) => {
    bg(o, B)
    const icons: Glyph[] = ['mountain', 'image', 'cup', 'laptop']
    icons.forEach((ic, j) => slot(o, g, j + 1, false, ic))
  },
  over: (o, _t, g, B) => {
    room(o, [0, 1, 2, 3, 4], 0.3)
    frames(o, g, B, [0, 1, 2, 3, 4])
  }
})

// ═══════════════════════════════════════════════════════════════════
// 06 左右双人像对比 + 底部「普通方法 ✕ / 正确方法 ✓」标签（c06，442 × 814）
// 两条竖长格（上圆角人像 + 下面浅色标签区），左浅灰、右浅蓝；右格是第二路素材
// ═══════════════════════════════════════════════════════════════════

/** 两栏：左边 x、右边 x（参考像素） */
const COL06: Array<[number, number]> = [
  [3, 218],
  [225, 440]
]

talk({
  id: 'p38-compare-two',
  name: '左右双人像对比·普通 / 正确方法标签',
  // 横屏 / 方屏：空余插在两栏各自的中线（人像 + 标签区跟着变宽）和左右两边，栏缝只分一点
  board: {
    W: 442,
    H: 814,
    wide: {
      gx: [
        [-1, 1.3],
        [110.5, 1],
        [221.5, 0.2],
        [332.5, 1],
        [443, 1.3]
      ]
    }
  },
  texts: [
    ['l', '左栏（标题 说明）', '普通方法 效率低'],
    ['r', '右栏（标题 说明）', '正确方法 事半功倍']
  ],
  cells: [
    { ...bc(3, 3, 215, 595, { anim: 'none' }), corners: [14, 14, 0, 0], wide: { stretch: 'x' } },
    { ...bc(225, 3, 215, 595, {}), corners: [14, 14, 0, 0], wide: { stretch: 'x' } }
  ],
  under: (o, B, g) => {
    bg(o, B)
    slot(o, g, 1, false, 'user')
  },
  over: (o, t, g, B) => {
    const c = o.c
    room(o, [0, 1])
    const fills = [pcol(o, 'lCol', '左标签底色', '#ECEDF0'), pcol(o, 'rCol', '右标签底色', '#E8F1FA')]
    const inks = [pcol(o, 'lInk', '左栏字色', '#1D2A45'), pcol(o, 'rInk', '右栏字色', '#0F4A5A')]
    const y0 = B.y(598)
    const y1 = B.y(812)
    const r = B.d(14)
    COL06.forEach(([a, b], i) => {
      const x0 = B.x(a)
      const w = B.x(b) - x0
      // 标签区（下两个角圆）+ 整栏白边
      c.save()
      c.beginPath()
      c.moveTo(x0, y0)
      c.lineTo(x0 + w, y0)
      c.lineTo(x0 + w, y1 - r)
      c.arcTo(x0 + w, y1, x0 + w - r, y1, r)
      c.lineTo(x0 + r, y1)
      c.arcTo(x0, y1, x0, y1 - r, r)
      c.closePath()
      c.fillStyle = fills[i]
      c.fill()
      c.beginPath()
      rrSub(c, x0 - B.d(1.5), B.y(3) - B.d(1.5), w + B.d(3), y1 - B.y(3) + B.d(3), r + B.d(1.5))
      c.strokeStyle = 'rgba(255,255,255,0.95)'
      c.lineWidth = Math.max(1, B.d(3))
      c.shadowColor = 'rgba(0,0,0,0.18)'
      c.shadowBlur = B.d(8)
      c.stroke()
      c.restore()
    })
    mod(o, 'tags', '对比标签', () => {
      const rows = [pairsOf(t('l'))[0] ?? ['', ''], pairsOf(t('r'))[0] ?? ['', '']]
      COL06.forEach(([a, b], i) => {
        const cx = B.x((a + b) / 2)
        const w = B.x(b) - B.x(a)
        const k = ap(o, 0.25 + i * 0.2, 0.5)
        const my = B.y(640)
        pop(g, k, cx, my, () => {
          if (i === 0) {
            glyph(g, 'cross', cx, my, B.k(22), '#6B7280', { lw: B.k(5) })
          } else {
            c.save()
            c.beginPath()
            c.arc(cx, my, B.d(18), 0, TAU)
            c.fillStyle = pcol(o, 'okCol', '对勾圆颜色', '#1CC2D6')
            c.fill()
            c.restore()
            glyph(g, 'check', cx, my + B.d(1), B.k(10), '#FFFFFF', { lw: B.k(4) })
          }
        })
        rise(g, k, B.d(14), () => {
          line(g, rows[i][0], cx, B.y(697), HEI(B.k(31), inks[i], 800, { align: 'center', maxW: w * 0.9 }))
          line(g, rows[i][1], cx, B.y(745), HEI(B.k(31), inks[i], 800, { align: 'center', maxW: w * 0.9 }))
        })
      })
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 07 上方人像 + 黄框白卡「今日重点」三项清单（c07，426 × 790）
// 人像右上三道闪光短线；白卡黄描边，左上斜黄标签；三项编号圆（深灰 / 墨蓝底黄数字）
// ═══════════════════════════════════════════════════════════════════

const ROW07 = [552, 633, 715]

talk({
  id: 'p38-top-list',
  name: '上方人像·黄框今日重点三项清单',
  // 横屏 / 方屏：横向拉开到 1.6 倍，人像和清单卡一起变宽（每项的字贴着编号圆走）
  board: { W: 426, H: 790, wide: { fx: 1.6 } },
  texts: [
    ['head', '斜标签', '今日重点'],
    ['items', '三项（/ 分隔）', '关注核心问题/提供实用方法/总结与行动']
  ],
  rounds: [['roundMain', '人像圆角', 3.1]],
  cells: [{ ...bc(4, 4, 418, 420, face({ roundKey: 'roundMain' })), wide: { stretch: 'x' } }],
  under: (o, B) => bg(o, B),
  over: (o, t, g, B) => {
    room(o, [0], 0.3)
    frames(o, g, B, [0])
    mod(o, 'flash', '闪光短线', () => {
      const [x, y] = B.p(338, 152)
      burst(
        g,
        x,
        y,
        [
          [-58, B.d(26), B.d(56)],
          [-20, B.d(30), B.d(52)],
          [16, B.d(26), B.d(48)]
        ],
        [YEL, YEL, '#FFFFFF'],
        B.d(7),
        ap(o, 0.5, 0.6)
      )
    })
    mod(o, 'card', '黄框清单卡', () => {
      const k = ap(o, 0.2, 0.6)
      const yc = pcol(o, 'yCol', '黄色', YEL)
      rise(g, k, B.d(30), () => {
        card(g, B.x(6), B.y(448), B.x(420) - B.x(6), B.d(337), B.k(22), { fill: pcol(o, 'cardCol', '卡片颜色', '#FFFFFF'), sheen: 0, edge: yc, edgeW: B.k(5), shadow: 'rgba(0,0,0,0.25)', blur: B.k(14), oy: B.k(4) }, 1)
      })
      const kt = ap(o, 0.4, 0.5)
      const [tx, ty] = B.p(132, 458)
      pop(g, kt, tx, ty, () =>
        tilt(g, tx, ty, -4, () => {
          card(g, -B.d(102), -B.d(35), B.d(204), B.d(70), B.k(14), { fill: yc, sheen: 0, shadow: 'rgba(0,0,0,0.22)', blur: B.k(10), oy: B.k(3) }, 1)
          line(g, t('head'), 0, B.d(1), HEI(B.k(36), INK, 900, { align: 'center', maxW: B.d(180) }))
        })
      )
    })
    mod(o, 'items', '三项清单', () => {
      const rows = listOf(t('items')).slice(0, ROW07.length)
      const ink = pcol(o, 'ink', '字色', NAVY)
      const discs = ['#4B4B4D', '#4B4B4D', '#0E1B2C']
      rows.forEach((s, i) => {
        const y = B.y(ROW07[i])
        const k = ap(o, 0.5 + i * 0.12, 0.5)
        const dx = B.x(68)
        pop(g, k, dx, y, () => {
          const c = g.c
          c.save()
          c.beginPath()
          c.arc(dx, y, B.d(22), 0, TAU)
          c.fillStyle = discs[i]
          c.fill()
          c.restore()
          line(g, `${i + 1}`, dx, y + B.d(1), HEI(B.k(28), YEL, 800, { align: 'center' }))
        })
        const tx = B.land ? dx + B.d(44) : B.x(112)
        slideIn(g, k, B.d(24), () => line(g, s, tx, y, HEI(B.k(35), ink, 800, { align: 'left', maxW: B.x(405) - tx })))
      })
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 08 整屏口播 + 底部头像对话气泡（c08，392 × 824）
// 白磨砂气泡（蓝描边外发光、下边一个小尾巴）；顶边白色名字签；左边圆头像（第二路素材）；右上蓝色聊天图标
// ═══════════════════════════════════════════════════════════════════

talk({
  id: 'p38-chat-bubble',
  name: '整屏口播·底部头像对话气泡',
  // 参考格比 9:16 瘦：多出来的宽一份插在左右两边、大份插在气泡中间（气泡跟着拉宽，头像 / 字贴着气泡左边）
  board: {
    W: 392,
    H: 824,
    gx: [
      [10, 1],
      [200, 1.4],
      [382, 1]
    ]
  },
  texts: [
    ['name', '名字', '小美'],
    ['msg', '对话（/ 分行）', '你觉得这个方法/怎么样？']
  ],
  cells: [{ ...bc(0, 0, 392, 824, { anim: 'none' }, 'xy', 'lrtb'), front: [1] }, bcircle(60, 590, 100, {})],
  under: (o, _B, g) => slot(o, g, 1, false, 'user'),
  over: (o, t, g, B) => {
    const c = o.c
    const blue = pcol(o, 'edgeCol', '描边颜色', BLUE2)
    mod(o, 'bubble', '对话气泡', () => {
      const k = ap(o, 0.15, 0.6)
      rise(g, k, B.d(30), () => {
        const x0 = B.x(38)
        const x1 = B.x(368)
        const y0 = B.y(588)
        const y1 = B.y(762)
        const r = B.d(18)
        // 气泡 + 下边尾巴一笔画（白底、蓝描边带外发光）
        c.save()
        c.beginPath()
        c.moveTo(x0 + r, y0)
        c.lineTo(x1 - r, y0)
        c.arcTo(x1, y0, x1, y0 + r, r)
        c.lineTo(x1, y1 - r)
        c.arcTo(x1, y1, x1 - r, y1, r)
        c.lineTo(B.x(182), y1)
        c.lineTo(B.x(160), B.y(780))
        c.lineTo(B.x(150), y1)
        c.lineTo(x0 + r, y1)
        c.arcTo(x0, y1, x0, y1 - r, r)
        c.lineTo(x0, y0 + r)
        c.arcTo(x0, y0, x0 + r, y0, r)
        c.closePath()
        c.shadowColor = rgba(blue, 0.6)
        c.shadowBlur = B.d(14)
        c.fillStyle = pcol(o, 'cardCol', '气泡颜色', 'rgba(255,255,255,0.93)')
        c.fill()
        c.shadowBlur = B.d(6)
        c.strokeStyle = blue
        c.lineWidth = Math.max(1, B.d(3))
        c.stroke()
        c.restore()
        // 顶边名字签（白色凸起，盖住那一段描边）
        c.save()
        c.beginPath()
        rrSub(c, B.x(115), B.y(560), B.d(100), B.d(44), B.d(16))
        c.shadowColor = 'rgba(40,90,180,0.25)'
        c.shadowBlur = B.d(8)
        c.fillStyle = '#FFFFFF'
        c.fill()
        c.restore()
        line(g, t('name'), B.x(165), B.y(583), HEI(B.k(30), pcol(o, 'nameCol', '名字颜色', BLUE), 800, { align: 'center', maxW: B.d(92) }))
        fillIco(g, 'chat', B.x(328), B.y(628), B.k(21), blue)
        const rows = listOf(t('msg')).slice(0, 2)
        const ink = pcol(o, 'ink', '字色', INK)
        rows.forEach((s, i) => line(g, s, B.x(85), B.y(668 + i * 50), HEI(B.k(29), ink, 700, { align: 'left', maxW: B.x(355) - B.x(85) })))
      })
    })
    mod(o, 'avatar', '头像圈', () => {
      const k = ap(o, 0.3, 0.5)
      cellRing(o, g, 1, '#FFFFFF', B.k(4), k)
      cellRing(o, g, 1, blue, B.k(2.2), k, rgba(blue, 0.6), B.k(8), B.d(4))
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 09 整屏口播 + 黄笔刷「重点来了！」+ 两行白色大字 + 黄色扫线（c09，452 × 832）
// ═══════════════════════════════════════════════════════════════════

talk({
  id: 'p38-brush-stack',
  name: '整屏口播·黄笔刷重点来了·两行大字',
  board: { W: 452, H: 832 },
  texts: [
    ['tag', '笔刷标题', '重点来了！'],
    ['l1', '第一行', '这3个技巧'],
    ['l2', '第二行', '一定要记住！']
  ],
  cells: [host()],
  over: (o, t, g, B) => {
    const c = o.c
    // 下半压暗（参考从胸口往下渐暗，托住白字：y580 暗三成、y640 暗一半多、底下八成以上）
    const sh = pnum(o, 'shade', '下方压暗', 0.9, 0, 1, 0.01)
    if (sh > 0) {
      const y0 = B.y(520)
      const gr = c.createLinearGradient(0, y0, 0, o.h)
      gr.addColorStop(0, 'rgba(0,0,0,0)')
      gr.addColorStop(0.2, `rgba(0,0,0,${0.33 * sh})`)
      gr.addColorStop(0.4, `rgba(0,0,0,${0.6 * sh})`)
      gr.addColorStop(0.62, `rgba(0,0,0,${0.82 * sh})`)
      gr.addColorStop(1, `rgba(0,0,0,${0.94 * sh})`)
      c.fillStyle = gr
      c.fillRect(0, y0, o.w, o.h - y0)
    }
    const yc = pcol(o, 'yCol', '黄色', YEL)
    mod(o, 'tag', '笔刷标题', () => {
      const k = ap(o, 0.1, 0.6)
      const [x, y] = B.p(208, 530)
      tilt(g, x, y, -5, () => {
        brushBlock(g, -B.d(178), -B.d(45), B.d(356), B.d(90), yc, eo(k), 5)
        line(g, t('tag'), B.d(2), B.d(-3), HEI(B.k(48), INK, 900, { align: 'center', maxW: B.d(320) }), k)
      })
      const [fx, fy] = B.p(386, 486)
      burst(
        g,
        fx,
        fy,
        [
          [-62, B.d(14), B.d(44)],
          [-28, B.d(18), B.d(46)],
          [6, B.d(20), B.d(44)]
        ],
        yc,
        B.d(7),
        ap(o, 0.55, 0.5)
      )
    })
    mod(o, 'text', '两行大字', () => {
      const ink = pcol(o, 'ink', '字色', '#FFFFFF')
      const ts = (mw: number) => HEI(B.k(50), ink, 900, { align: 'center', maxW: mw, shadow: 'rgba(0,0,0,0.6)' })
      const k1 = ap(o, 0.35, 0.5)
      const k2 = ap(o, 0.5, 0.5)
      rise(g, k1, B.d(20), () => tilt(g, B.x(215), B.y(632), -3, () => line(g, t('l1'), 0, 0, ts(B.d(400)))))
      rise(g, k2, B.d(20), () => tilt(g, B.x(250), B.y(697), -3, () => line(g, t('l2'), 0, 0, ts(B.d(400)))))
      // 字下面一粗一细两道黄笔刷（左粗右尖）+ 左头一个「<」箭头
      const ks = ap(o, 0.7, 0.6)
      const [ax, ay] = B.p(76, 760)
      const [bx, by] = B.p(392, 724)
      swash(g, ax, ay, bx, by, yc, ks, B.k(11), 0.1)
      const [cx, cy] = B.p(86, 773)
      const [dx, dy] = B.p(292, 744)
      swash(g, cx, cy, dx, dy, yc, ks, B.k(6), 0.1)
      if (ks > 0) {
        const hd: Array<[number, number]> = [
          [100, 743],
          [72, 761],
          [97, 782]
        ]
        c.save()
        c.globalAlpha *= clamp(ks * 4, 0, 1)
        c.lineCap = 'round'
        c.lineJoin = 'round'
        c.beginPath()
        hd.forEach(([hx, hy], i) => (i ? c.lineTo(B.x(hx), B.y(hy)) : c.moveTo(B.x(hx), B.y(hy))))
        c.strokeStyle = yc
        c.lineWidth = B.d(7)
        c.stroke()
        c.restore()
      }
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 10 整屏口播 + 下方配图 + 定位胶囊（c10，436 × 740：比 9:16 胖，9:16 下多出来的高插在配图上面）
// ═══════════════════════════════════════════════════════════════════

talk({
  id: 'p38-bottom-photo',
  name: '整屏口播·下方配图·定位胶囊',
  board: { W: 436, H: 740, gy: [[445, 1]] },
  texts: [['tag', '定位胶囊', '日落真的好美']],
  rounds: [['roundSub', '配图圆角', 3.2]],
  cells: [{ ...bc(0, 0, 436, 740, { anim: 'none' }, 'xy', 'lrtb'), front: [1] }, bc(8, 460, 420, 275, { roundKey: 'roundSub' })],
  under: (o, _B, g) => slot(o, g, 1, false, 'mountain'),
  over: (o, t, g, B) => {
    frames(o, g, B, [1])
    mod(o, 'tag', '定位胶囊', () => {
      const k = ap(o, 0.35, 0.6)
      const s = t('tag')
      if (!s) return
      const ts = HEI(B.k(30), pcol(o, 'ink', '字色', '#FFFFFF'), 800, { align: 'left', maxW: B.d(300) })
      const x0 = B.x(25)
      const w = Math.min(B.d(395), B.d(63) + textW(g, s, ts) + B.d(26))
      const y = B.y(675)
      slideIn(g, k, -B.d(30), () => {
        card(g, x0, y - B.d(30), w, B.d(60), B.k(30), { fill: pcol(o, 'tagCol', '胶囊颜色', DEEP), sheen: 0, shadow: 'rgba(0,0,0,0.3)', blur: B.k(12), oy: B.k(3) }, 1)
        fillIco(g, 'pin', x0 + B.d(30), y, B.k(15), '#FFFFFF')
        line(g, s, x0 + B.d(63), y, ts)
      })
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 11 整屏口播 + 右侧点赞 / 评论 / 分享按钮列 + 底部互动框（c11，430 × 808）
// ═══════════════════════════════════════════════════════════════════

/** 三个按钮块：上边 y、高（参考像素） */
const BTN11: Array<[number, number]> = [
  [112, 133],
  [262, 133],
  [410, 135]
]

talk({
  id: 'p38-side-actions',
  name: '整屏口播·右侧点赞评论分享·底部互动框',
  // 横屏 / 方屏：多出来的宽插在按钮列左边（按钮列贴右边）
  board: { W: 430, H: 808, gx: [[300, 1]] },
  texts: [
    ['acts', '三个按钮（/ 分隔）', '点赞/评论/分享'],
    ['ask', '互动框（/ 分行）', '你最喜欢哪个？/欢迎在评论区告诉我']
  ],
  cells: [host()],
  over: (o, t, g, B) => {
    const tile = pcol(o, 'tileCol', '按钮底色', DEEP)
    const look: CardLook = { fill: tile, sheen: 0.06, edge: 'rgba(255,255,255,0.18)', edgeW: B.k(1.5), shadow: 'rgba(0,0,0,0.3)', blur: B.k(12), oy: B.k(3) }
    mod(o, 'acts', '按钮列', () => {
      const acts = listOf(t('acts')).slice(0, BTN11.length)
      const icons: Array<'heart' | 'chat' | 'share'> = ['heart', 'chat', 'share']
      acts.forEach((s, i) => {
        const [y, h] = BTN11[i]
        const k = ap(o, 0.1 + i * 0.12, 0.5)
        const cx = B.x(362)
        slideIn(g, k, B.d(40), () => {
          card(g, B.x(315), B.y(y), B.d(95), B.d(h), B.k(20), look, 1)
          const iy = B.y(y + 48)
          if (icons[i] === 'heart') fillIco(g, 'heart', cx, iy, B.k(31), pcol(o, 'heartCol', '爱心颜色', '#FF4B5C'))
          else fillIco(g, icons[i], cx, iy, B.k(27), '#FFFFFF', tile)
          line(g, s, cx, B.y(y + 101), HEI(B.k(27), '#FFFFFF', 700, { align: 'center', maxW: B.d(86) }))
        })
      })
    })
    mod(o, 'ask', '互动框', () => {
      const k = ap(o, 0.4, 0.6)
      const x0 = B.x(25)
      const w = B.wide ? B.d(380) : B.x(405) - x0
      rise(g, k, B.d(26), () => {
        card(g, x0, B.y(610), w, B.d(132), B.k(22), { ...look, edge: 'rgba(225,231,240,0.6)', edgeW: B.k(2) }, 1)
        fillIco(g, 'chat', x0 + B.d(48), B.y(677), B.k(24), '#FFFFFF', tile)
        const rows = listOf(t('ask')).slice(0, 2)
        rows.forEach((s, i) => line(g, s, x0 + B.d(87), B.y(655 + i * 45), HEI(B.k(28), '#FFFFFF', 700, { align: 'left', maxW: w - B.d(105) })))
      })
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 12 整屏口播 + 右上角配图 + 底部白色地点条（c12，404 × 814）
// ═══════════════════════════════════════════════════════════════════

talk({
  id: 'p38-corner-photo',
  name: '整屏口播·右上角配图·底部地点条',
  // 横屏 / 方屏：多出来的宽插在配图左边（配图贴右上），地点条跟着拉长
  board: { W: 404, H: 814, gx: [[190, 1]] },
  texts: [['bar', '地点条', '这里是我最喜欢的地方']],
  rounds: [['roundSub', '配图圆角', 3.0]],
  cells: [{ ...bc(0, 0, 404, 814, { anim: 'none' }, 'xy', 'lrtb'), front: [1] }, bc(198, 25, 186, 188, { roundKey: 'roundSub' })],
  under: (o, _B, g) => slot(o, g, 1, false, 'mountain'),
  over: (o, t, g, B) => {
    frames(o, g, B, [1], 4)
    mod(o, 'bar', '地点条', () => {
      const k = ap(o, 0.3, 0.6)
      const x0 = B.x(12)
      const x1 = B.x(388)
      const y = B.y(724)
      const ink = pcol(o, 'ink', '字色', NAVY)
      rise(g, k, B.d(24), () => {
        card(g, x0, y - B.d(36), x1 - x0, B.d(72), B.k(22), frost(B, pcol(o, 'barCol', '底条颜色', '#FFFFFF'), 0.94), 1)
        glyph(g, 'smile', x0 + B.d(33), y, B.k(14), ink, { lw: B.k(3.2) })
        glyph(g, 'pin', x1 - B.d(36), y, B.k(14), ink, { lw: B.k(3.2) })
        line(g, t('bar'), x0 + B.d(60), y, HEI(B.k(26), ink, 800, { align: 'left', maxW: x1 - x0 - B.d(120) }))
      })
    })
  }
})
