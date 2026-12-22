/**
 * 排版 · 口播出镜 P51（「排版参考1/排版2/短视频口播模板拼贴图.png」：12 款口播布局，暖色房间 + 白 / 黑字幕、黄笔刷、蓝气泡）。
 * 图集每张卡上面的「N. 标题」+ 一行说明、卡外那道圆角细框都是图集自己的，不画。
 *
 * 版面：每格放大 2 倍（_tmp_pb/p51/cNN.png，kb48/boxes48.json 量的框），量法见 talkKit.ts。
 * 这 12 张都比 9:16 略瘦：9:16 下按高撑满，左右空出来的一点按 gx 插（配图款用 fx 横向拉开）。
 * 整屏口播上叠配图的人物格写 front 挖洞（hostUnder）；配图格 = 上层轨道，没放素材时露出占位。
 */
import { clamp, rgba } from '../stickerPack/kit'
import { dCurl, line, swash } from './els'
import {
  HEI,
  type BM,
  type G,
  type Glyph,
  type O,
  ap,
  bc,
  bcircle,
  burst,
  cellBox,
  cellRing,
  fillIco,
  host,
  listOf,
  mod,
  outside,
  pairsOf,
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
  arrowLine,
  block,
  boxFill,
  brushTag,
  bubble,
  checkDisc,
  desat,
  dimBottom,
  disc,
  face,
  followPill,
  frames,
  heartO,
  hostUnder,
  paper,
  progress,
  roundBtn,
  scribble,
  shade,
  smiley,
  span,
  sparkO,
  tall,
  tilt,
  widest
} from './talkB2'

/** 字：深藏青；黑字（黄底上） */
const NAVY = '#1E2A48'
const INK = '#141414'
/** 黄（笔刷 / 编号圆 / 对勾圆）、蓝（标签 / 气泡）、红（关注） */
const YEL = '#FDE543'
const BLUE = '#3F9AFE'
const BLUE2 = '#2F86F0'
const RED = '#FA4665'

/** 两行黑底字幕框（居中）：cx 中心，y0 框顶、h 框高，ys 两行中线（参考像素） */
function capBox(o: O, g: G, B: BM, rows: string[], cx: number, y0: number, h: number, ys: number[], size: number, minW: number, padX: number, a = 0.62): void {
  const ts = HEI(B.k(size), pcol(o, 'ink', '字色', '#FFFFFF'), 600, { align: 'center', maxW: Math.min(o.w * 0.92, B.d(460)) })
  const list = rows.filter(Boolean)
  if (!list.length) return
  const w = Math.max(B.d(minW), widest(g, list, ts) + B.d(padX * 2))
  const x = B.x(cx)
  rise(g, ap(o, 0.1, 0.55), B.d(18), () => {
    block(g, x - w / 2, B.y(y0), w, B.d(h), B.d(14), boxFill(o, a))
    list.forEach((s, i) => line(g, s, x, B.y(ys[Math.min(i, ys.length - 1)]), ts))
  })
}

// ═══════════════════════════════════════════════════════════════════
// 01 经典口播：整屏口播 + 黑半透明双行字幕框 + 底部进度条（c01，484 × 906）
// ═══════════════════════════════════════════════════════════════════

talk({
  id: 'p51-classic-caption',
  name: '经典口播·黑底双行字幕·进度条',
  board: { W: 484, H: 906 },
  texts: [
    ['l1', '第一行', '今天想和大家分享'],
    ['l2', '第二行', '一个我最近发现的好方法'],
    ['time', '时长', '00:32']
  ],
  cells: [host()],
  over: (o, t, g, B) => {
    mod(o, 'box', '字幕框', () => capBox(o, g, B, [t('l1'), t('l2')], 242.5, 675, 124, [713, 764], 33, 300, 18, 0.62))
    mod(o, 'bar', '进度条', () => {
      const [x0, w] = span(B, 18, 466, 1.15)
      const y = B.y(867)
      progress(o, g, x0 + B.d(17), x0 + B.d(42), x0 + w - B.d(81), y, -1, t('time'), x0 + w - B.d(11), HEI(B.k(21), 'rgba(255,255,255,0.92)', 500), B.d(3.2), ap(o, 0.2, 0.6))
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 02 画面 + 文字重点：整屏口播 + 斜放黄笔刷「3个关键点」+ 三条深色编号胶囊（c02，456 × 906）
// ═══════════════════════════════════════════════════════════════════

const ROW02 = [612, 709, 806]

talk({
  id: 'p51-key-points',
  name: '整屏口播·黄笔刷关键点·编号胶囊',
  board: { W: 456, H: 906 },
  texts: [
    ['tag', '笔刷标题', '3个关键点'],
    ['items', '三条（| 分隔）', '选对方向|持续输出|形成习惯']
  ],
  cells: [host()],
  over: (o, t, g, B) => {
    const yc = pcol(o, 'yCol', '黄色', YEL)
    mod(o, 'list', '编号胶囊', () => {
      const items = listOf(t('items')).slice(0, ROW02.length)
      const ts = HEI(B.k(42), pcol(o, 'ink', '字色', '#FFFFFF'), 800, { align: 'left', maxW: B.d(330) })
      const fill = rgba(pcol(o, 'pillCol', '胶囊颜色', '#1A1C20'), 0.8)
      items.forEach((s, i) => {
        const y = B.y(ROW02[i])
        const w = Math.max(B.d(303), B.d(98) + widest(g, [s], ts) + B.d(38))
        slideIn(g, ap(o, 0.3 + i * 0.13, 0.5), -B.d(26), () => {
          block(g, B.x(45), y - B.d(43), w, B.d(86), B.d(24), fill)
          disc(g, B.x(91), y, B.d(31), yc, String(i + 1), HEI(B.k(36), INK, 900))
          line(g, s, B.x(143), y + B.d(1), ts)
        })
      })
    })
    mod(o, 'tag', '黄笔刷标题', () => {
      const k = ap(o, 0.05, 0.55)
      brushTag(g, B.x(180), B.y(502), B.d(300), B.d(94), -6, yc, t('tag'), HEI(B.k(47), INK, 900), k, 3)
      burst(
        g,
        B.x(314),
        B.y(468),
        [
          [-64, B.d(26), B.d(52)],
          [-30, B.d(28), B.d(54)],
          [2, B.d(30), B.d(50)]
        ],
        ['#222222', '#222222', yc],
        B.d(6),
        ap(o, 0.45, 0.5)
      )
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 03 人物 + 素材画面：整屏口播（下半盖一张白边配图）+ 配图上黑底字幕胶囊（c03，448 × 906）
// ═══════════════════════════════════════════════════════════════════

talk({
  id: 'p51-bottom-photo-caption',
  name: '上方口播·下方配图·字幕胶囊',
  board: { W: 448, H: 906, fx: 1.14 },
  texts: [['sub', '字幕', '这里的风景真的太美了']],
  rounds: [['roundSub', '配图圆角', 3.1]],
  cells: [hostUnder(448, 906, [1]), bc(5, 442, 438, 458, { roundKey: 'roundSub' }, 'x')],
  under: (o, _B, g) => slot(o, g, 1, false, 'mountain'),
  over: (o, t, g, B) => {
    frames(o, g, B, [1], 3.5, 'rgba(255,255,255,0.9)')
    mod(o, 'sub', '字幕胶囊', () => {
      const s = t('sub')
      if (!s) return
      const ts = HEI(B.k(30), pcol(o, 'ink', '字色', '#FFFFFF'), 600, { align: 'center', maxW: B.d(400) })
      const w = Math.max(B.d(220), widest(g, [s], ts) + B.d(58))
      const q = cellBox(o, 1)
      const cx = q ? q[0] + q[2] / 2 : B.x(224)
      rise(g, ap(o, 0.3, 0.55), B.d(16), () => {
        block(g, cx - w / 2, B.y(766), w, B.d(72), B.d(14), boxFill(o, 0.66, '#12161C'))
        line(g, s, cx, B.y(802), ts)
      })
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 04 多画面并列：左上竖人像 + 右列两张配图 + 中间一张宽配图 + 底部白底定位文案（c04，392 × 906）
// ═══════════════════════════════════════════════════════════════════

talk({
  id: 'p51-multi-grid-pin',
  name: '人像加三张配图·白底定位文案',
  // 参考卡比 9:16 瘦很多：9:16 里横向按比例拉满（格子跟着变宽），横屏 / 方屏仍是居中一栏
  board: { W: 392, H: 906, fx: 1.3 },
  texts: [
    ['l1', '第一行', '不同的角度'],
    ['l2', '第二行', '看见不一样的世界']
  ],
  rounds: [
    ['roundMain', '人像圆角', 2.4],
    ['roundSub', '配图圆角', 2.4]
  ],
  cells: [
    bc(9, 14, 228, 452, tall({ roundKey: 'roundMain' }), 'x'),
    bc(243, 14, 139, 244, { roundKey: 'roundSub' }, 'x'),
    bc(243, 267, 139, 199, { roundKey: 'roundSub' }, 'x'),
    bc(9, 476, 373, 246, { roundKey: 'roundSub' }, 'x')
  ],
  under: (o, _B, g) => {
    const c = o.c
    c.fillStyle = pcol(o, 'bg', '底色', '#F7F9FC')
    c.fillRect(0, 0, o.w, o.h)
    const icons: Glyph[] = ['image', 'cup', 'mountain']
    icons.forEach((ic, j) => slot(o, g, j + 1, false, ic))
  },
  over: (o, t, g, B) => {
    frames(o, g, B, [0, 1, 2, 3], 2, 'rgba(255,255,255,0.95)', 'rgba(20,40,80,0.12)')
    mod(o, 'pin', '定位文案', () => {
      const ink = pcol(o, 'ink', '字色', NAVY)
      const ts = HEI(B.k(29.5), ink, 700, { align: 'left', maxW: B.d(270) })
      rise(g, ap(o, 0.3, 0.55), B.d(14), () => {
        fillIco(g, 'pin', B.x(52), B.y(785), B.k(20), pcol(o, 'pinCol', '定位颜色', NAVY))
        line(g, t('l1'), B.x(103), B.y(785), ts)
        line(g, t('l2'), B.x(103), B.y(838), ts)
      })
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 05 上下分区：上方口播 + 下方配图（白色分隔）+ 配图上白色手写字、下划线、打圈箭头（c05，470 × 868）
// ═══════════════════════════════════════════════════════════════════

talk({
  id: 'p51-bottom-photo-hand',
  name: '上方口播·下方配图·手写字',
  board: { W: 470, H: 868, fx: 1.04 },
  texts: [
    ['l1', '第一行', '这就是'],
    ['l2', '第二行', '我喜欢的生活']
  ],
  rounds: [['roundSub', '配图圆角', 2.9]],
  cells: [hostUnder(470, 868, [1]), bc(3, 451, 464, 417, { roundKey: 'roundSub' }, 'x', 'b')],
  under: (o, _B, g) => slot(o, g, 1, false, 'mountain'),
  over: (o, t, g, B) => {
    frames(o, g, B, [1], 4, 'rgba(255,255,255,0.92)', 'rgba(0,0,0,0.12)')
    mod(o, 'hand', '手写字', () => {
      const col = pcol(o, 'ink', '字色', '#FFFFFF')
      const sh = 'rgba(0,0,0,0.35)'
      const k = ap(o, 0.25, 0.8)
      tilt(g, B.x(55), B.y(521), -3, () => line(g, t('l1'), 0, 0, HAND(B.k(44), col, { align: 'left', shadow: sh, bold: 0.03, maxW: B.d(360) }), k))
      tilt(g, B.x(92), B.y(578), -6, () => line(g, t('l2'), 0, 0, HAND(B.k(42), col, { align: 'left', shadow: sh, bold: 0.03, maxW: B.d(340) }), clamp(k * 1.6 - 0.4, 0, 1)))
      const k2 = ap(o, 0.75, 0.6)
      swash(g, B.x(150), B.y(618), B.x(300), B.y(596), col, k2, B.k(5), 0.3)
      dCurl(g, B.x(236), B.y(608), B.x(170), B.y(666), col, ap(o, 0.95, 0.6), true, B.k(3.4))
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 06 左右对照：左「过去」（素材格，去色）/ 右「现在」（口播）两张竖人像 + 下面灰 / 蓝两块标签（c06，452 × 868）
// ═══════════════════════════════════════════════════════════════════

talk({
  id: 'p51-before-after',
  name: '左右对照·过去现在',
  // 9:16 里两格按比例拉满画面宽（参考卡比 9:16 瘦），横屏 / 方屏是居中一栏
  board: { W: 452, H: 868, fx: 1.08 },
  texts: [
    ['l1', '左边（两行，| 分隔）', '过去|效率低'],
    ['r1', '右边（两行，| 分隔）', '现在|效率高']
  ],
  // 第 0 格 = 口播（右边「现在」），第 1 格 = 左边「过去」那段素材
  cells: [bc(228, 0, 224, 631, tall(), 'x'), bc(0, 0, 226, 631, {}, 'x')],
  under: (o, B, g) => {
    const c = o.c
    const xm = B.x(227)
    const yb = B.y(631)
    c.fillStyle = pcol(o, 'leftCol', '左边底色', '#807A79')
    c.fillRect(0, 0, xm, o.h)
    const gr = c.createLinearGradient(0, yb, 0, o.h)
    gr.addColorStop(0, pcol(o, 'rightCol', '右边底色', '#CFDFF4'))
    gr.addColorStop(1, '#E4EEFA')
    c.fillStyle = gr
    c.fillRect(xm, 0, o.w - xm, o.h)
    slot(o, g, 1, false, 'user')
  },
  over: (o, t, g, B) => {
    desat(o, 1, pnum(o, 'gray', '左格去色', 0.8, 0, 1, 0.01))
    const c = o.c
    // 两格中间一道白细线
    const q0 = cellBox(o, 0)
    if (q0) {
      c.fillStyle = 'rgba(255,255,255,0.85)'
      c.fillRect(q0[0] - B.d(2), q0[1], B.d(2.5), q0[3])
    }
    const boxes: Array<[string, number, string]> = [
      ['l1', 120, rgba(pcol(o, 'leftBox', '左标签颜色', '#46464A'), 0.92)],
      ['r1', 334, pcol(o, 'rightBox', '右标签颜色', BLUE)]
    ]
    mod(o, 'tags', '过去 / 现在标签', () => {
      const ts = HEI(B.k(34), '#FFFFFF', 700, { align: 'center', maxW: B.d(160) })
      boxes.forEach(([key, cx, fill], i) => {
        const rows = listOf(t(key)).slice(0, 2)
        const x = B.x(cx)
        rise(g, ap(o, 0.2 + i * 0.15, 0.5), B.d(16), () => {
          shade(g, 'rgba(0,0,0,0.18)', B.d(10), B.d(3), () => block(g, x - B.d(88.5), B.y(656), B.d(177), B.d(140), B.d(16), fill))
          rows.forEach((s, j) => line(g, s, x, B.y(rows.length > 1 ? 699 + j * 53 : 726), ts))
        })
      })
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 07 竖排图文：上方口播 + 白底四行「配图 + 时间线圆点 + 两行字」（c07，430 × 872）
// ═══════════════════════════════════════════════════════════════════

const ROW07 = [231, 381, 532, 686]

talk({
  id: 'p51-timeline-photos',
  name: '上方口播·竖排配图时间线',
  board: { W: 430, H: 872, fx: 1.14 },
  texts: [['items', '四行（| 分隔，每行「标题 说明」）', '去看山 感受自然|品美食 享受当下|逛城市 发现惊喜|看日落 收获浪漫']],
  rounds: [
    ['roundMain', '人像圆角', 2.8],
    ['roundSub', '配图圆角', 2.0]
  ],
  cells: [bc(0, 0, 430, 208, face({ roundKey: 'roundMain' }), 'x', 't'), ...ROW07.map((y) => bc(31, y, 130, 132, { roundKey: 'roundSub' }))],
  under: (o, _B, g) => {
    const c = o.c
    c.fillStyle = pcol(o, 'bg', '底色', '#F3F8FE')
    c.fillRect(0, 0, o.w, o.h)
    const icons: Glyph[] = ['mountain', 'cup', 'home', 'sun']
    icons.forEach((ic, j) => slot(o, g, j + 1, false, ic))
  },
  over: (o, t, g, B) => {
    const c = o.c
    const blue = pcol(o, 'dotCol', '圆点颜色', '#3D8BF2')
    mod(o, 'line', '时间线', () => {
      const k = ap(o, 0.1, 0.9)
      c.save()
      c.strokeStyle = pcol(o, 'lineCol', '竖线颜色', '#C3D5EB')
      c.lineWidth = Math.max(1, B.d(2.4))
      c.beginPath()
      c.moveTo(B.x(198), B.y(231))
      c.lineTo(B.x(198), B.y(231) + (B.y(826) - B.y(231)) * k)
      c.stroke()
      c.restore()
      ROW07.forEach((y, i) => pop(g, ap(o, 0.25 + i * 0.12, 0.4), B.x(198), B.y(y + 67), () => disc(g, B.x(198), B.y(y + 67), B.d(9.5), blue, '', undefined, 'rgba(255,255,255,0.9)', B.d(2.5))))
    })
    mod(o, 'items', '四行文字', () => {
      const rows = pairsOf(t('items')).slice(0, ROW07.length)
      const ink = pcol(o, 'ink', '字色', NAVY)
      const ts = HEI(B.k(27.5), ink, 700, { align: 'left', maxW: B.d(180) })
      rows.forEach(([a, b], i) => {
        rise(g, ap(o, 0.3 + i * 0.12, 0.5), B.d(12), () => {
          line(g, a, B.x(234), B.y(ROW07[i] + 43), ts)
          if (b) line(g, b, B.x(234), B.y(ROW07[i] + 92), ts)
        })
      })
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 08 对话 / 问答：上方口播 + 浅底两条对话（圆头像 + 蓝 / 白气泡）+ 底部一张配图（c08，398 × 868）
// ═══════════════════════════════════════════════════════════════════

talk({
  id: 'p51-chat-qa',
  name: '上方口播·对话气泡问答',
  board: { W: 398, H: 868, fx: 1.23 },
  texts: [
    ['q', '提问（| 分行）', '你觉得旅行|最重要的是什么？'],
    ['a', '回答（| 分行）', '我觉得是自由，|可以去看不同的风景。']
  ],
  rounds: [
    ['roundMain', '人像圆角', 0],
    ['roundSub', '配图圆角', 2.0]
  ],
  cells: [
    bc(0, 0, 398, 364, face({ roundKey: 'roundMain' }), 'x', 't'),
    bcircle(51, 424, 74, { anim: 'fade' }),
    bcircle(51, 591, 74, { anim: 'fade' }),
    bc(20, 698, 312, 134, { roundKey: 'roundSub' })
  ],
  under: (o, _B, g) => {
    const c = o.c
    const gr = c.createLinearGradient(0, 0, 0, o.h)
    gr.addColorStop(0, pcol(o, 'bg1', '背景色（上）', '#EEF2F8'))
    gr.addColorStop(1, pcol(o, 'bg2', '背景色（下）', '#E2E6EC'))
    c.fillStyle = gr
    c.fillRect(0, 0, o.w, o.h)
    slot(o, g, 1, false, 'user')
    slot(o, g, 2, false, 'user')
    slot(o, g, 3, false, 'mountain')
  },
  over: (o, t, g, B) => {
    const c = o.c
    cellRing(o, g, 1, pcol(o, 'ring1', '提问头像描边', BLUE), B.k(3.5), ap(o, 0.1, 0.5))
    cellRing(o, g, 2, pcol(o, 'ring2', '回答头像描边', '#FFFFFF'), B.k(3.5), ap(o, 0.3, 0.5))
    frames(o, g, B, [3], 2, 'rgba(255,255,255,0.9)', 'rgba(20,40,80,0.12)')
    mod(o, 'q', '提问气泡', () => {
      const rows = listOf(t('q')).slice(0, 2)
      const x = B.x(93)
      const y = B.y(384)
      const w = B.d(275)
      const h = B.d(124)
      const gr = c.createLinearGradient(x, y, x + w, y + h)
      gr.addColorStop(0, pcol(o, 'qCol', '提问气泡颜色', '#56AEFF'))
      gr.addColorStop(1, BLUE2)
      slideIn(g, ap(o, 0.15, 0.5), B.d(24), () => {
        shade(g, 'rgba(30,90,180,0.25)', B.d(10), B.d(3), () => bubble(g, x, y, w, h, B.d(18), gr, [x + B.d(4), y + h - B.d(30), x + B.d(30), y + h - B.d(2), x - B.d(6), y + h + B.d(10)]))
        const ts = HEI(B.k(27), '#FFFFFF', 700, { align: 'left', maxW: w - B.d(40) })
        rows.forEach((s, i) => line(g, s, x + B.d(27), B.y(423 + i * 45), ts))
      })
    })
    mod(o, 'a', '回答气泡', () => {
      const rows = listOf(t('a')).slice(0, 2)
      const x = B.x(93)
      const y = B.y(554)
      const w = B.d(275)
      const h = B.d(124)
      slideIn(g, ap(o, 0.4, 0.5), B.d(24), () => {
        shade(g, 'rgba(20,40,80,0.16)', B.d(10), B.d(3), () =>
          bubble(g, x, y, w, h, B.d(18), pcol(o, 'aCol', '回答气泡颜色', '#FFFFFF'), [x + w - B.d(32), y + h - B.d(2), x + w - B.d(4), y + h - B.d(30), x + w + B.d(8), y + h + B.d(10)])
        )
        const ts = HEI(B.k(27), pcol(o, 'ink', '字色', NAVY), 700, { align: 'left', maxW: w - B.d(36) })
        rows.forEach((s, i) => line(g, s, x + B.d(27), B.y(593 + i * 45), ts))
      })
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 09 重点强调：整屏口播（下半压暗）+ 斜放黄笔刷「重点是：」+ 大字「坚持！」+ 三条黄对勾（c09，468 × 854）
// ═══════════════════════════════════════════════════════════════════

const ROW09 = [641, 703, 765]

talk({
  id: 'p51-key-persist',
  name: '整屏口播·重点是坚持·黄勾清单',
  board: { W: 468, H: 854 },
  texts: [
    ['tag', '笔刷标题', '重点是：'],
    ['big', '大字', '坚持！'],
    ['items', '清单（| 分隔）', '每天进步一点点|相信长期的力量|你会看到改变']
  ],
  cells: [host()],
  over: (o, t, g, B) => {
    const yc = pcol(o, 'yCol', '黄色', YEL)
    dimBottom(o, B, 396, 0.72, '#0E1014')
    mod(o, 'big', '大字', () => {
      const k = ap(o, 0.25, 0.6)
      tilt(g, B.x(205), B.y(539), -4, () => {
        g.c.save()
        g.c.globalAlpha *= 0.62
        block(g, -B.d(128), -B.d(46), B.d(256), B.d(92), B.d(6), '#141414')
        g.c.restore()
        line(g, t('big'), B.d(4), B.d(2), HEI(B.k(62), pcol(o, 'bigCol', '大字颜色', '#FFFFFF'), 900, { align: 'center', maxW: B.d(300) }), k)
      })
      swash(g, B.x(160), B.y(582), B.x(300), B.y(574), yc, ap(o, 0.7, 0.5), B.k(4.5), 0.2)
      arrowLine(g, B.x(314), B.y(582), B.x(369), B.y(475), yc, B.d(4.4), ap(o, 0.85, 0.5))
    })
    mod(o, 'tag', '黄笔刷标题', () => brushTag(g, B.x(153), B.y(464), B.d(246), B.d(92), -8, yc, t('tag'), HEI(B.k(46), INK, 900), ap(o, 0.05, 0.55), 7))
    mod(o, 'list', '黄勾清单', () => {
      const items = listOf(t('items')).slice(0, ROW09.length)
      const ts = HEI(B.k(30), pcol(o, 'ink', '字色', '#FFFFFF'), 700, { align: 'left', maxW: B.d(290) })
      items.forEach((s, i) => {
        const y = B.y(ROW09[i])
        rise(g, ap(o, 0.45 + i * 0.12, 0.5), B.d(12), () => {
          checkDisc(g, B.x(115), y, B.d(20), yc, INK)
          line(g, s, B.x(155), y + B.d(1), ts)
        })
      })
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 10 小头像 + 文字：整屏口播 + 底部白卡（左上角压一个蓝圈圆头像，右下小尾巴）+ 两行深色字（c10，454 × 850）
// ═══════════════════════════════════════════════════════════════════

talk({
  id: 'p51-avatar-card',
  name: '整屏口播·小头像白卡',
  board: { W: 454, H: 850 },
  texts: [
    ['l1', '第一行', '如果你也想提升自己'],
    ['l2', '第二行', '从现在开始行动吧！']
  ],
  cells: [hostUnder(454, 850, [1]), bcircle(68, 591, 88, { anim: 'fade' })],
  under: (o, _B, g) => slot(o, g, 1, false, 'user'),
  over: (o, t, g, B) => {
    mod(o, 'card', '白卡', () => {
      const [x0, w] = span(B, 44, 428)
      const y0 = B.y(574)
      const h = B.d(170)
      const k = ap(o, 0.1, 0.55)
      rise(g, k, B.d(18), () => {
        outside(o, [1], () => {
          shade(g, 'rgba(20,30,50,0.22)', B.d(14), B.d(4), () =>
            bubble(g, x0, y0, w, h, B.d(20), rgba(pcol(o, 'cardCol', '卡片颜色', '#FFFFFF'), 0.96), [x0 + w - B.d(96), y0 + h - B.d(1), x0 + w - B.d(70), y0 + h - B.d(1), x0 + w - B.d(86), y0 + h + B.d(14)])
          )
        })
        const ts = HEI(B.k(28), pcol(o, 'ink', '字色', NAVY), 700, { align: 'left', maxW: w - B.d(120) })
        line(g, t('l1'), x0 + B.d(97), B.y(631), ts)
        line(g, t('l2'), x0 + B.d(97), B.y(681), ts)
      })
    })
    cellRing(o, g, 1, pcol(o, 'ring', '头像描边', BLUE), B.k(4.5), ap(o, 0.2, 0.5), 'rgba(30,90,200,0.3)', B.k(8))
  }
})

// ═══════════════════════════════════════════════════════════════════
// 11 口播 + 贴纸：整屏口播 + 黄贴纸「加油！」+ 空心黄闪光 + 小闪电 + 手绘心 + 斜放米黄便签 + 笑脸贴纸（c11，426 × 850）
// ═══════════════════════════════════════════════════════════════════

/** 左边那道黄色小闪电（参考像素） */
const ZIG11: Array<[number, number]> = [
  [43, 316],
  [58, 329],
  [45, 338],
  [60, 368]
]

talk({
  id: 'p51-stickers',
  name: '整屏口播·加油贴纸·便签笑脸',
  board: { W: 426, H: 850 },
  texts: [
    ['tag', '贴纸', '加油！'],
    ['l1', '便签第一行', '生活很美好'],
    ['l2', '便签第二行', '别忘了微笑~']
  ],
  cells: [host()],
  over: (o, t, g, B) => {
    const yc = pcol(o, 'yCol', '黄色', YEL)
    mod(o, 'tag', '加油贴纸', () => {
      const k = ap(o, 0.05, 0.5)
      pop(g, k, B.x(96), B.y(93), () => brushTag(g, B.x(96), B.y(93), B.d(142), B.d(70), -12, yc, t('tag'), HEI(B.k(36), INK, 900), 1, 9))
    })
    mod(o, 'spark', '黄闪光', () => {
      const k = ap(o, 0.3, 0.5)
      sparkO(g, B.x(350), B.y(115), B.d(25), yc, B.d(4.5), k, 0)
      sparkO(g, B.x(381), B.y(148), B.d(19), yc, B.d(4), k, 0.4)
      const zig = ZIG11.map(([x, y]): [number, number] => [B.x(x), B.y(y)])
      scribble(g, zig, yc, B.d(4.5), ap(o, 0.4, 0.4))
    })
    mod(o, 'heart', '手绘心', () => heartO(g, B.x(366), B.y(488), B.d(19), pcol(o, 'heartCol', '心颜色', '#1E1A16'), B.d(3.4), 14, ap(o, 0.5, 0.5)))
    mod(o, 'note', '便签', () => {
      const k = ap(o, 0.35, 0.55)
      const fill = pcol(o, 'noteCol', '便签颜色', '#FCEFCD')
      const ts = HEI(B.k(34), pcol(o, 'ink', '字色', INK), 800, { align: 'left', maxW: B.d(250) })
      rise(g, k, B.d(20), () =>
        tilt(g, B.x(206), B.y(640), -8, () => {
          paper(g, B.d(322), B.d(160), fill, B.d(3))
          // 左上 / 右上两小块胶带
          const tape: Array<[number, number, number, string]> = [
            [-150, -70, -0.5, 'rgba(232,80,70,0.85)'],
            [146, -72, 0.55, 'rgba(240,150,60,0.85)']
          ]
          tape.forEach(([tx, ty, rot, col]) => {
            g.c.save()
            g.c.fillStyle = col
            g.c.translate(B.d(tx), B.d(ty))
            g.c.rotate(rot)
            g.c.fillRect(-B.d(10), -B.d(4), B.d(20), B.d(8))
            g.c.restore()
          })
          line(g, t('l1'), -B.d(128), -B.d(22), ts, k)
          line(g, t('l2'), -B.d(120), B.d(26), ts, clamp(k * 1.5 - 0.5, 0, 1))
        })
      )
    })
    mod(o, 'smile', '笑脸贴纸', () => pop(g, ap(o, 0.7, 0.45), B.x(334), B.y(647), () => smiley(g, B.x(334), B.y(647), B.d(30), yc)))
  }
})

// ═══════════════════════════════════════════════════════════════════
// 12 结尾引导：整屏口播（下方压暗）+ 白色手写「喜欢的话 / 记得点赞关注哦~」+ 弯箭头 + 互动按钮 + 红色「+关注」（c12，400 × 850）
// ═══════════════════════════════════════════════════════════════════

/** 三个按钮：圆心 x、图标、图标半径（参考像素） */
const BTN12: Array<[number, 'heart' | 'chat' | 'star', number]> = [
  [52, 'heart', 22],
  [136, 'chat', 20],
  [220, 'star', 21]
]

talk({
  id: 'p51-follow-end',
  name: '结尾引导·手写点赞关注·互动按钮',
  board: { W: 400, H: 850 },
  texts: [
    ['l1', '手写第一行', '喜欢的话'],
    ['l2', '手写第二行', '记得点赞关注哦~'],
    ['btns', '按钮文字（| 分隔）', '点赞|评论|收藏'],
    ['follow', '关注按钮', '+关注']
  ],
  cells: [host()],
  over: (o, t, g, B) => {
    dimBottom(o, B, 406, 0.82, '#10202F')
    mod(o, 'hand', '手写字', () => {
      const col = pcol(o, 'ink', '字色', '#FFFFFF')
      const k = ap(o, 0.1, 0.8)
      tilt(g, B.x(49), B.y(498), -8, () => line(g, t('l1'), 0, 0, HAND(B.k(42), col, { align: 'left', bold: 0.03, maxW: B.d(320) }), k))
      tilt(g, B.x(52), B.y(556), -8, () => line(g, t('l2'), 0, 0, HAND(B.k(39), col, { align: 'left', bold: 0.03, maxW: B.d(320) }), clamp(k * 1.6 - 0.45, 0, 1)))
      arrowLine(g, B.x(236), B.y(626), B.x(295), B.y(574), col, B.d(3.8), ap(o, 0.7, 0.6), B.d(14))
    })
    mod(o, 'btns', '互动按钮', () => {
      const labels = listOf(t('btns'))
      const fill = rgba(pcol(o, 'btnCol', '按钮底色', '#202632'), 0.55)
      BTN12.forEach(([x, kind, ir], i) => {
        const cx = B.x(x)
        pop(g, ap(o, 0.3 + i * 0.1, 0.45), cx, B.y(709), () => {
          roundBtn(g, cx, B.y(709), B.d(35), fill, kind, B.k(ir), '#FFFFFF', 'rgba(40,46,58,1)')
          if (labels[i]) line(g, labels[i], cx, B.y(766), HEI(B.k(22), '#FFFFFF', 700, { align: 'center', maxW: B.d(80) }))
        })
      })
    })
    mod(o, 'follow', '关注按钮', () =>
      pop(g, ap(o, 0.65, 0.45), B.x(328), B.y(709), () => followPill(g, B.x(328), B.y(709), B.d(108), B.d(66), t('follow'), pcol(o, 'redCol', '关注按钮颜色', RED), HEI(B.k(28), '#FFFFFF', 800)))
    )
  }
})
