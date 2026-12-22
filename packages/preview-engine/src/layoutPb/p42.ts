/**
 * 排版 · 口播出镜 P42（「排版参考1/排版2/短视频布局模板合集.png」：12 款口播布局，暖色房间 + 白卡 / 深色半透明块 / 黄色点缀）。
 * 图集每格上面的「1. 人物为主 + 底部字幕」编号标题和下一行说明是图集自己的，不画。
 *
 * 版面：每格放大 2 倍（_tmp_pb/p42/cNN.png，kb/boxes.json 量的框），量法见 talkKit.ts。
 * 这 12 张和 9:16 差不多或更瘦：版面高 = 画面高，横向按 fx 拉开位置（字号不变）铺满 9:16；
 * 横屏 / 方屏多出来的宽插在贴右边的元件左边（REC、右列配图、右侧面板 / 图标栏），上下分区 / 多格拼的几款收成居中一栏，两边铺糊房间。
 * 配图 / 小头像格 = 上层轨道（没放素材时露出占位）；整屏口播上叠配图的人物格写 front 挖洞；白卡画在配图格外面（outside）。
 */
import { clamp, rgba } from '../stickerPack/kit'
import { brushBlock, dArrow, dHeart, line } from './els'
import { HEI, type BM, type G, type Glyph, type O, ap, bc, bcircle, burst, cellRing, fillIco, glyph, host, listOf, mod, outside, pcol, pnum, pop, rise, slideIn, slot, talk } from './talkKit'
import { block, camSolid, darkFill, dot, face, frames, handRows, hostUnder, inkLine, peaksSolid, playTri, room, rowsText, speaker, tagPill, tick, tickDot, tilt, unionCard, whiteCard, widest } from './talk6'

/** 字：深藏青；黑字 */
const NAVY = '#0D2455'
const INK = '#111111'
const WHITE = '#FFFFFF'
/** 白卡：带一点蓝的白、几乎不透明 */
const CARD = '#F2F7FE'
const CARD_A = 0.97
/** 蓝（小标题）、黄（箭头 / 笔刷 / 勾）、红（REC / 心 / 关注按钮） */
const BLUE = '#307DE2'
const YEL = '#F8DE3A'
const RED = '#FB4068'
/** 压在画面上的白字落影 */
const SHD = 'rgba(0,0,0,0.45)'

/** 文案按行拆（最多 n 行） */
const rowsOf = (s: string, n = 3): string[] => s.split('\n').map((x) => x.trim()).filter(Boolean).slice(0, n)

// ═══════════════════════════════════════════════════════════════════
// 01 整屏口播 + 右上 REC + 底部深色双行字幕框（c01，466 × 834）
// ═══════════════════════════════════════════════════════════════════

talk({
  id: 'p42-rec-subtitle',
  name: '整屏口播·REC 标·底部双行字幕框',
  // 横屏 / 方屏：空余一半插在最左、一半插在 REC 左边（字幕框在画面正中，REC 贴右上角）
  board: { W: 466, H: 834, fx: 1.25, gx: [[0, 1], [340, 1]] },
  texts: [
    ['rec', '录制标', 'REC'],
    ['sub', '字幕', '今天想和大家分享一个\n我最近很喜欢的拍摄技巧']
  ],
  cells: [host()],
  over: (o, t, g, B) => {
    const c = o.c
    mod(o, 'rec', '录制标', () => {
      const k = ap(o, 0, 0.4)
      if (k <= 0) return
      c.save()
      c.globalAlpha *= clamp(k * 1.5, 0, 1)
      c.save()
      // 红点慢闪
      c.globalAlpha *= o.thumb ? 1 : 0.55 + 0.45 * Math.abs(Math.cos(o.t * Math.PI * 0.8))
      dot(g, B.x(366), B.y(43), B.d(10.5), pcol(o, 'recCol', '红点颜色', '#FC5658'))
      c.restore()
      line(g, t('rec'), B.x(386), B.y(43), HEI(B.k(28), pcol(o, 'recInk', '字色', WHITE), 600, { align: 'left', shadow: SHD }))
      c.restore()
    })
    mod(o, 'sub', '字幕框', () => {
      const rows = rowsOf(t('sub'))
      if (!rows.length) return
      const ts = HEI(B.k(33), pcol(o, 'ink', '字幕字色', WHITE), 500, { align: 'left', maxW: B.d(410) })
      const w = widest(g, rows, ts) + B.d(47)
      const h = B.d(65 + 50 * (rows.length - 1))
      const x0 = B.x(232.5) - w / 2
      const y0 = B.y(797) - h
      rise(g, ap(o, 0.1, 0.5), B.d(18), () => {
        block(g, x0, y0, w, h, B.d(18), darkFill(o, 0.72, '#232323'))
        rowsText(g, rows, x0 + B.d(28), y0 + B.d(31), B.d(50), ts)
      })
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 02 整屏口播 + 右列竖排三张白边配图 + 左下白色定位小卡（c02，446 × 834）
// ═══════════════════════════════════════════════════════════════════

const PIC02: Array<[number, number]> = [
  [25, 229],
  [237, 439],
  [446, 651]
]

talk({
  id: 'p42-side-three-note',
  name: '整屏口播·右列三张配图·左下定位小卡',
  // 横屏 / 方屏：空余插在右列左边（配图贴右边、小卡贴左下）
  board: { W: 446, H: 834, fx: 1.25, gx: [[262, 1]] },
  texts: [['note', '小卡文字', '这次旅行\n真的太治愈了']],
  rounds: [['roundSub', '配图圆角', 3.4]],
  cells: [hostUnder(446, 834, [1, 2, 3]), ...PIC02.map(([y0, y1]) => bc(281, y0, 156, y1 - y0, { roundKey: 'roundSub' }))],
  under: (o, _B, g) => {
    const icons: Glyph[] = ['mountain', 'image', 'cup']
    icons.forEach((ic, j) => slot(o, g, j + 1, false, ic))
  },
  over: (o, t, g, B) => {
    // 右列后面一条贴右上角的白磨砂竖条（不盖配图）
    mod(o, 'strip', '右列磨砂条', () => {
      const k = ap(o, 0, 0.5)
      if (k <= 0) return
      const x0 = B.x(275)
      outside(o, [1, 2, 3], () => {
        o.c.globalAlpha *= clamp(k * 1.5, 0, 1)
        const fill = rgba(pcol(o, 'stripCol', '磨砂条颜色', WHITE), pnum(o, 'stripA', '磨砂条不透明度', 0.32, 0, 1, 0.01))
        block(g, x0, -B.d(30), o.w - x0 + B.d(30), B.y(657) + B.d(30), B.d(14), fill, 'rgba(255,255,255,0.5)', B.d(1.5))
      })
    })
    frames(o, g, B, [1, 2, 3], ap(o, 0, 0.5), 4)
    mod(o, 'note', '灯泡小卡', () => {
      const rows = rowsOf(t('note'))
      if (!rows.length) return
      const ts = HEI(B.k(29), pcol(o, 'noteInk', '小卡字色', NAVY), 700, { align: 'left', maxW: B.d(300) })
      const w = B.d(101) + widest(g, rows, ts)
      const h = B.d(89 + 46 * (rows.length - 1))
      const x0 = B.x(19)
      const y0 = B.y(792) - h
      rise(g, ap(o, 0.2, 0.5), B.d(18), () => {
        whiteCard(o, g, B, x0, y0, w, h, 22, 1, [], CARD_A, CARD)
        glyph(g, 'bulb', x0 + B.d(42), y0 + B.d(43), B.k(14), pcol(o, 'iconCol', '图标颜色', NAVY), { lw: B.k(3.4) })
        rowsText(g, rows, x0 + B.d(71), y0 + B.d(42), B.d(46), ts)
      })
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 03 上方口播 + 下方白边配图（左下深色地点胶囊）+ 右上白色手写「推荐这几个景点」+ 黄箭头（c03，412 × 834）
// ═══════════════════════════════════════════════════════════════════

talk({
  id: 'p42-top-bottom-pin',
  name: '上方口播·下方配图·手写推荐·地点胶囊',
  // 横屏 / 方屏收成居中一栏，两边糊房间（缝放在版面边外一点：人像格和配图一样宽，不往两边多伸）
  board: { W: 412, H: 834, fx: 1.25, gx: [[-1, 1], [413, 1]] },
  texts: [
    ['hand', '手写字', '推荐\n这几个景点！'],
    ['pin', '地点', '海边小镇']
  ],
  rounds: [['roundSub', '配图圆角', 3.4]],
  // 图集每格外圈那道白框是图集的，不算：两格都贴版面左右边 / 下边
  cells: [bc(0, 0, 412, 470, face(), 'x', 't'), bc(0, 473.5, 412, 360.5, { roundKey: 'roundSub' }, 'x')],
  under: (o, _B, g) => slot(o, g, 1, false, 'mountain'),
  over: (o, t, g, B) => {
    room(o, [0, 1])
    frames(o, g, B, [1], ap(o, 0, 0.5), 3)
    mod(o, 'hand', '手写字', () => handRows(g, B, t('hand'), [[324, 83], [344, 118]], 23, -8, pcol(o, 'handInk', '手写字色', WHITE), ap(o, 0.3, 0.8), { shadow: SHD }))
    mod(o, 'arrow', '黄箭头', () => {
      const [x0, y0] = B.p(328, 177)
      const [x1, y1] = B.p(364, 146)
      dArrow(g, x0, y0, x1, y1, pcol(o, 'arrowCol', '箭头颜色', YEL), ap(o, 0.9, 0.5), 0.35, B.k(4.2))
    })
    mod(o, 'pin', '地点胶囊', () => slideIn(g, ap(o, 0.4, 0.5), -B.d(24), () => tagPill(o, g, B, t('pin'), B.x(25), B.y(768), 55, 27.5, 1, { padL: 52, padR: 20, ir: 13 })))
  }
})

// ═══════════════════════════════════════════════════════════════════
// 04 整屏口播 + 右侧白面板（蓝色小标题、黑粗标题、三步深蓝编号、相机图标 + 进度短线）（c04，418 × 834）
// ═══════════════════════════════════════════════════════════════════

talk({
  id: 'p42-panel-topic-steps',
  name: '整屏口播·右侧白面板·今日主题三步',
  // 横屏 / 方屏：空余插在面板左边（面板贴右边）
  board: { W: 418, H: 834, fx: 1.25, gx: [[190, 1]] },
  texts: [
    ['tag', '小标题', '今日主题'],
    ['title', '标题', '如何拍出\n好看的照片'],
    ['steps', '三步（用 / 分隔）', '找好光线/构图技巧/后期调色']
  ],
  cells: [host()],
  over: (o, t, g, B) => {
    const c = o.c
    const k = ap(o, 0, 0.5)
    mod(o, 'panel', '白面板', () => slideIn(g, k, B.d(40), () => whiteCard(o, g, B, B.x(203), -B.d(40), o.w - B.x(203) + B.d(40), B.y(800) + B.d(40), 18, 1, [], CARD_A, CARD)))
    mod(o, 'tag', '小标题', () => line(g, t('tag'), B.x(230), B.y(96), HEI(B.k(25), pcol(o, 'tagInk', '小标题颜色', BLUE), 700, { align: 'left', maxW: B.d(180) }), ap(o, 0.2, 0.5)))
    mod(o, 'title', '标题', () => rowsText(g, rowsOf(t('title'), 2), B.x(230), B.y(160), B.d(50), HEI(B.k(34), pcol(o, 'titleInk', '标题颜色', INK), 900, { align: 'left', maxW: B.d(182) }), ap(o, 0.3, 0.6)))
    mod(o, 'steps', '三步', () => {
      const ink = pcol(o, 'stepInk', '步骤字色', NAVY)
      const col = pcol(o, 'numCol', '编号圆颜色', '#06245A')
      listOf(t('steps'))
        .slice(0, 4)
        .forEach((s, i) => {
          const y = B.y(316 + 84 * i)
          slideIn(g, ap(o, 0.45 + i * 0.12, 0.45), B.d(30), () => {
            dot(g, B.x(248), y, B.d(21), col)
            inkLine(g, `0${i + 1}`, B.x(248), y + B.d(1), HEI(B.k(23), WHITE, 800, { align: 'center' }))
            line(g, s, B.x(291), y, HEI(B.k(26.5), ink, 700, { align: 'left', maxW: B.d(122) }))
          })
        })
    })
    mod(o, 'cam', '相机 + 进度短线', () => {
      const kk = ap(o, 0.9, 0.5)
      if (kk <= 0) return
      const ink = pcol(o, 'camCol', '图标颜色', '#1E384D')
      c.save()
      c.globalAlpha *= clamp(kk * 1.5, 0, 1)
      camSolid(g, B.x(252), B.y(668), B.d(22), ink)
      const y = B.y(711)
      const x0 = B.x(230)
      const x1 = B.x(342)
      const xm = x0 + (x1 - x0) * (o.thumb ? 0.67 : 0.2 + 0.47 * clamp(kk, 0, 1))
      c.lineCap = 'round'
      c.lineWidth = B.d(4)
      c.strokeStyle = '#C9D3E3'
      c.beginPath()
      c.moveTo(x0, y)
      c.lineTo(x1, y)
      c.stroke()
      c.strokeStyle = ink
      c.beginPath()
      c.moveTo(x0, y)
      c.lineTo(xm, y)
      c.stroke()
      c.restore()
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 05 田字拼：左上口播 + 三张配图（右列两张、左下一张、右下一张）+ 底部白条（定位针、分类、小字）（c05，464 × 832）
// ═══════════════════════════════════════════════════════════════════

talk({
  id: 'p42-grid-four-pin',
  name: '多画面拼格·口播 + 四张配图·底部定位白条',
  // 横屏 / 方屏收成居中一栏，两边糊房间
  board: { W: 464, H: 832, fx: 1.25 },
  texts: [
    ['items', '分类（用 / 分隔）', '城市/美食/风景/文化'],
    ['sub', '小字', '总有一处适合你']
  ],
  rounds: [['roundSub', '格子圆角', 1.8]],
  cells: [
    bc(4, 0, 246, 402, face({ roundKey: 'roundSub' }), 'x'),
    bc(253, 0, 209, 290, { roundKey: 'roundSub' }, 'x'),
    bc(253, 293, 209, 175, { roundKey: 'roundSub' }, 'x'),
    bc(4, 405, 246, 250, { roundKey: 'roundSub' }, 'x'),
    bc(253, 471, 209, 184, { roundKey: 'roundSub' }, 'x')
  ],
  under: (o, _B, g) => {
    const icons: Glyph[] = ['image', 'food', 'waves', 'temple']
    icons.forEach((ic, j) => slot(o, g, j + 1, false, ic))
  },
  over: (o, t, g, B) => {
    room(o, [0, 1, 2, 3, 4])
    frames(o, g, B, [0, 1, 2, 3, 4], ap(o, 0, 0.5), 2.5, WHITE, 'rgba(0,0,0,0)')
    mod(o, 'bar', '底部白条', () => {
      const ink = pcol(o, 'barInk', '字色', NAVY)
      rise(g, ap(o, 0.2, 0.5), B.d(20), () => {
        whiteCard(o, g, B, B.x(4), B.y(658), B.x(462) - B.x(4), B.d(172), 12, 1, [], CARD_A, CARD)
        fillIco(g, 'pin', B.x(57), B.y(710), B.k(16), pcol(o, 'pinCol', '定位针颜色', NAVY))
        // 分类：中间夹细竖线
        const ts = HEI(B.k(29), ink, 700, { align: 'left' })
        let x = B.x(93)
        const y = B.y(709)
        const c = o.c
        listOf(t('items'))
          .slice(0, 5)
          .forEach((s, i) => {
            if (i) {
              c.save()
              c.fillStyle = ink
              c.fillRect(x + B.d(14), y - B.d(12), B.d(3), B.d(24))
              c.restore()
              x += B.d(31)
            }
            x += line(g, s, x, y, ts)
          })
        line(g, t('sub'), B.x(93), B.y(765), HEI(B.k(27), pcol(o, 'subInk', '小字颜色', '#3A4766'), 500, { align: 'left', maxW: B.d(350) }))
      })
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 06 整屏口播 + 右上白边画中画 + 黄色弯箭头 + 白字「这里是拍摄的地点」+ 底部白卡（蓝色图片图标 + 两行字）（c06，448 × 832）
// ═══════════════════════════════════════════════════════════════════

talk({
  id: 'p42-pip-pointer',
  name: '整屏口播·右上画中画·箭头指引·底部图标白卡',
  // 横屏 / 方屏：空余一半插在最左、一半插在画中画 / 指引字左边（白卡在画面正中，画中画贴右上）
  board: { W: 448, H: 832, fx: 1.25, gx: [[0, 1], [270, 1]] },
  texts: [
    ['hint', '指引字', '这里是\n拍摄的地点'],
    ['card', '白卡文字', '旅行不只是看风景\n更是遇见不同的自己']
  ],
  rounds: [['roundSub', '画中画圆角', 3.4]],
  cells: [hostUnder(448, 832, [1]), bc(278, 12, 160, 196, { roundKey: 'roundSub' })],
  under: (o, _B, g) => slot(o, g, 1, false, 'mountain'),
  over: (o, t, g, B) => {
    frames(o, g, B, [1], ap(o, 0, 0.5), 4)
    mod(o, 'arrow', '黄箭头', () => {
      const [x0, y0] = B.p(346, 282)
      const [x1, y1] = B.p(360, 226)
      dArrow(g, x0, y0, x1, y1, pcol(o, 'arrowCol', '箭头颜色', YEL), ap(o, 0.5, 0.5), -0.45, B.k(4.2))
    })
    mod(o, 'hint', '指引字', () => rowsText(g, rowsOf(t('hint')), B.x(294), B.y(307), B.d(39), HEI(B.k(26), pcol(o, 'hintInk', '指引字色', WHITE), 800, { align: 'left', shadow: SHD, maxW: B.d(150) }), ap(o, 0.7, 0.6)))
    mod(o, 'card', '底部白卡', () => {
      const rows = rowsOf(t('card'))
      if (!rows.length) return
      const ts = HEI(B.k(26), pcol(o, 'cardInk', '白卡字色', NAVY), 700, { align: 'left', maxW: B.d(300) })
      const w = Math.max(B.d(408), B.d(155) + widest(g, rows, ts))
      const h = B.d(81 + 44 * (rows.length - 1))
      const x0 = B.x(227) - w / 2
      const y0 = B.y(790) - h
      rise(g, ap(o, 0.2, 0.5), B.d(18), () => {
        whiteCard(o, g, B, x0, y0, w, h, 22, 1, [], CARD_A, CARD)
        const c = o.c
        const iy = y0 + h / 2
        const gr = c.createLinearGradient(0, iy - B.d(41), 0, iy + B.d(41))
        gr.addColorStop(0, pcol(o, 'iconCol', '图标底色', '#5AA2F5'))
        gr.addColorStop(1, '#2E6FDC')
        block(g, x0 + B.d(22), iy - B.d(41), B.d(82), B.d(82), B.d(22), gr)
        peaksSolid(g, x0 + B.d(63), iy, B.d(23), WHITE)
        rowsText(g, rows, x0 + B.d(125), y0 + B.d(39), B.d(44), ts)
      })
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 07 上方口播 + 黄色斜笔刷「重点来了」（黑圆勾 + 放射短线）+ 底部深色面板三条黄圆勾（c07，404 × 832）
// ═══════════════════════════════════════════════════════════════════

talk({
  id: 'p42-key-points',
  name: '整屏口播·黄笔刷重点来了·深色面板三条勾选',
  board: { W: 404, H: 832, fx: 1.25 },
  texts: [
    ['key', '笔刷字', '重点来了！'],
    ['list', '三条（用 / 分隔）', '选择合适的拍摄时间/注意构图和光线/后期调色很重要']
  ],
  cells: [host()],
  over: (o, t, g, B) => {
    const c = o.c
    mod(o, 'panel', '深色面板', () =>
      rise(g, ap(o, 0, 0.5), B.d(30), () => {
        const y0 = B.y(522)
        block(g, 0, y0, o.w, o.h - y0 + B.d(40), B.d(18), rgba(pcol(o, 'panelCol', '面板颜色', '#0E2333'), pnum(o, 'panelA', '面板不透明度', 0.93, 0, 1, 0.01)))
      })
    )
    const yel = pcol(o, 'yCol', '黄色', YEL)
    mod(o, 'key', '黄笔刷', () => {
      const k = ap(o, 0.25, 0.6)
      if (k <= 0) return
      const [cx, cy] = B.p(185, 500)
      tilt(g, cx, cy, -8, () => {
        c.save()
        c.globalAlpha *= clamp(k * 1.5, 0, 1)
        brushBlock(g, -B.d(162), -B.d(35), B.d(324) * clamp(k * 1.3, 0, 1), B.d(70), yel, 1, 5)
        tickDot(g, -B.d(114), B.d(1), B.d(21), INK, yel, clamp(k * 2 - 0.4, 0, 1))
        line(g, t('key'), -B.d(75), B.d(2), HEI(B.k(37), pcol(o, 'keyInk', '笔刷字色', INK), 900, { align: 'left', maxW: B.d(225) }), clamp(k * 1.6 - 0.3, 0, 1))
        c.restore()
      })
      burst(
        g,
        ...B.p(338, 468),
        [
          [-78, B.d(26), B.d(48)],
          [-38, B.d(30), B.d(56)],
          [2, B.d(30), B.d(52)]
        ],
        yel,
        B.d(5),
        clamp(k * 1.5 - 0.5, 0, 1)
      )
    })
    mod(o, 'list', '三条勾选', () => {
      const ink = pcol(o, 'listInk', '清单字色', WHITE)
      listOf(t('list'))
        .slice(0, 4)
        .forEach((s, i) => {
          const y = B.y(602 + 77 * i)
          slideIn(g, ap(o, 0.5 + i * 0.12, 0.45), -B.d(24), () => {
            tickDot(g, B.x(52), y, B.d(22), yel, INK)
            line(g, s, B.x(92), y, HEI(B.k(30), ink, 600, { align: 'left', maxW: B.d(300) }))
          })
        })
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 08 整屏口播 + 右侧深色竖条（红心点赞 / 黄星收藏 / 分享）+ 底部白卡（圆头像 + 名字 + 两行留言）（c08，412 × 832）
// ═══════════════════════════════════════════════════════════════════

talk({
  id: 'p42-side-bar-avatar',
  name: '整屏口播·右侧点赞收藏分享栏·底部头像留言卡',
  // 横屏 / 方屏：空余一半插在最左、一半插在白卡右边（白卡不拉宽、在画面正中）；图标栏按右边落位（贴画面右边）
  board: { W: 412, H: 832, fx: 1.25, gx: [[0, 1], [402, 1]] },
  texts: [
    ['bar', '图标栏（用 / 分隔）', '点赞/收藏/分享'],
    ['name', '名字', '小美'],
    ['msg', '留言', '如果你也喜欢拍照\n记得收藏这个小技巧哦！']
  ],
  cells: [hostUnder(412, 832, [1]), bcircle(66, 600, 84, {})],
  under: (o, _B, g) => slot(o, g, 1, false, 'user'),
  over: (o, t, g, B) => {
    mod(o, 'bar', '右侧图标栏', () =>
      slideIn(g, ap(o, 0, 0.5), B.d(40), () => {
        const labs = listOf(t('bar'))
        // 三块深色圆角小方块上下挨着（中间留一道细缝）
        const tiles: Array<[number, number, number]> = [
          [128, 124, 173],
          [254, 122, 296],
          [378, 119, 414]
        ]
        const lab = HEI(B.k(19), pcol(o, 'barInk', '图标栏字色', WHITE), 600, { align: 'center', maxW: B.d(80) })
        // 按右边 410 落位（缝 402 在栏里，直接用 B.x 栏会被拉宽）；栏宽跟着版面横向拉开的比例走
        const R = B.x(410)
        const tw = B.d(96) * ((B.x(300) - B.x(100)) / B.d(200))
        tiles.forEach(([y0, h, y], i) => {
          block(g, R - tw, B.y(y0), tw, B.d(h), B.d(24), darkFill(o, 0.55, '#141414'))
          const x = R - tw / 2
          pop(g, ap(o, 0.25 + i * 0.12, 0.4), x, B.y(y), () => {
            if (i === 0) fillIco(g, 'heart', x, B.y(y), B.k(31), pcol(o, 'heartCol', '心颜色', '#FB585B'))
            else if (i === 1) fillIco(g, 'star', x, B.y(y), B.k(26), pcol(o, 'starCol', '星颜色', '#FDE42E'))
            else fillIco(g, 'share', x, B.y(y), B.k(24.5), WHITE)
          })
          line(g, labs[i] ?? '', x, B.y(y + 50), lab, ap(o, 0.35 + i * 0.12, 0.4))
        })
      })
    )
    mod(o, 'card', '头像留言卡', () =>
      rise(g, ap(o, 0.2, 0.5), B.d(20), () => {
        // 卡顶边在名字那段往上凸一块（名字签）
        const parts: Array<[number, number, number, number, number]> = [
          [B.x(24), B.y(590), B.x(398) - B.x(24), B.d(195), 22],
          [B.x(96), B.y(569), B.x(206) - B.x(96), B.d(60), 16]
        ]
        unionCard(o, g, B, parts, 1, [1], CARD_A, CARD)
        line(g, t('name'), B.x(136), B.y(601), HEI(B.k(25), pcol(o, 'nameInk', '名字颜色', '#0F214C'), 700, { align: 'left', maxW: B.d(200) }))
        rowsText(g, rowsOf(t('msg'), 2), B.x(64), B.y(675), B.d(47), HEI(B.k(30), pcol(o, 'msgInk', '留言字色', '#0B2562'), 600, { align: 'left', maxW: B.d(325) }))
      })
    )
    mod(o, 'ring', '头像圈', () => {
      const k = ap(o, 0.2, 0.5)
      cellRing(o, g, 1, WHITE, B.k(5), k, 'rgba(0,0,0,0.18)', B.k(8))
      cellRing(o, g, 1, pcol(o, 'ringCol', '外圈颜色', '#7FB3FF'), B.k(2.5), k, '', 0, B.d(5))
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 09 上方口播 + 一排三张小图 + 下方大图（深色播放胶囊 + 进度条）+ 右上白色手写「接下来看看更多精彩」+ 黄色双向箭头（c09，468 × 906）
// ═══════════════════════════════════════════════════════════════════

const X09 = [11, 161.7, 312.3]

talk({
  id: 'p42-thumbs-player',
  name: '上方口播·三张小图·大图播放条·手写预告',
  // 横屏 / 方屏收成居中一栏，两边糊房间（缝放在版面边外一点：人像格和下面几张图一样宽）
  board: { W: 468, H: 906, fx: 1.25, gx: [[-1, 1], [469, 1]] },
  texts: [
    ['hand', '手写字', '接下来\n看看更多精彩~'],
    ['play', '播放条文字', '风景真的很美']
  ],
  rounds: [
    ['roundSub', '小图圆角', 3],
    ['roundBig', '大图圆角', 3]
  ],
  cells: [
    bc(0, 0, 468, 408, face(), 'x', 't'),
    ...X09.map((x) => bc(x, 411, 144.7, 143, { roundKey: 'roundSub' }, 'x')),
    bc(5, 558, 457, 344, { roundKey: 'roundBig' }, 'x')
  ],
  under: (o, _B, g) => {
    const icons: Glyph[] = ['image', 'temple', 'waves', 'mountain']
    icons.forEach((ic, j) => slot(o, g, j + 1, false, ic))
  },
  over: (o, t, g, B) => {
    const c = o.c
    room(o, [0, 1, 2, 3, 4])
    frames(o, g, B, [1, 2, 3, 4], ap(o, 0, 0.5), 3)
    mod(o, 'hand', '手写字', () => handRows(g, B, t('hand'), [[340, 87], [378, 119]], 26, -10, pcol(o, 'handInk', '手写字色', WHITE), ap(o, 0.3, 0.8), { shadow: SHD }))
    mod(o, 'arrow', '黄色双向箭头', () => {
      const [x0, y0] = B.p(325, 224)
      const [x1, y1] = B.p(380, 158)
      dArrow(g, x0, y0, x1, y1, pcol(o, 'arrowCol', '箭头颜色', YEL), ap(o, 0.9, 0.5), 0.4, B.k(4.2), true)
    })
    mod(o, 'play', '播放胶囊 + 进度条', () => {
      const k = ap(o, 0.3, 0.5)
      if (k <= 0) return
      rise(g, k, B.d(16), () => {
        // 大图底部一条深色半透明控制条，播放胶囊从它左上角冒出来
        const bar = rgba(pcol(o, 'ctlCol', '控制条颜色', '#16181C'), pnum(o, 'ctlA', '控制条不透明度', 0.42, 0, 1, 0.01))
        block(g, B.x(12), B.y(800), B.x(458) - B.x(12), B.y(899) - B.y(800), B.d(16), bar)
        tagPill(o, g, B, t('play'), B.x(24), B.y(815), 68, 29, 1, { icon: '', padL: 83, padR: 26, r: 20, a: 0.55 })
        playTri(g, B.x(24) + B.d(40), B.y(815), B.d(15), pcol(o, 'pillInk', '胶囊字色', WHITE))
      })
      const y = B.y(853)
      const x0 = B.x(104)
      const x1 = B.x(364)
      const p = o.thumb ? 0.25 : clamp(0.08 + (o.t % 12) / 12, 0, 1)
      const xm = x0 + (x1 - x0) * p
      c.save()
      c.globalAlpha *= clamp(k * 1.5, 0, 1)
      // 进度条左边：小圆圈 + 小喇叭
      c.lineWidth = B.d(2.6)
      c.strokeStyle = WHITE
      c.beginPath()
      c.arc(B.x(48), y, B.d(5), 0, Math.PI * 2)
      c.stroke()
      speaker(g, B.x(72), y, B.d(8), WHITE)
      c.lineCap = 'round'
      c.lineWidth = B.d(7)
      c.strokeStyle = 'rgba(255,255,255,0.55)'
      c.beginPath()
      c.moveTo(x0, y)
      c.lineTo(x1, y)
      c.stroke()
      c.strokeStyle = pcol(o, 'barCol', '进度颜色', YEL)
      c.beginPath()
      c.moveTo(x0, y)
      c.lineTo(xm, y)
      c.stroke()
      dot(g, xm, y, B.d(8), WHITE)
      c.restore()
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 10 整屏口播 + 头边黄色放射短线 + 两条白色对话气泡（问：灰色人像图标；答：圆头像 + 两行）（c10，438 × 906）
// ═══════════════════════════════════════════════════════════════════

/** 白气泡 + 右下小尾巴（tail = 尾巴尖的 x，参考像素） */
function bubbleCard(o: O, g: G, B: BM, x0: number, y0: number, w: number, h: number, tail: number, pics: number[]): void {
  whiteCard(o, g, B, x0, y0, w, h, 22, 1, pics, CARD_A, CARD)
  const c = g.c
  const tx = B.x(tail)
  const yb = y0 + h - B.d(2)
  c.save()
  c.fillStyle = rgba(pcol(o, 'cardCol', '白卡颜色', CARD), pnum(o, 'cardA', '白卡不透明度', CARD_A, 0, 1, 0.01))
  c.beginPath()
  c.moveTo(tx - B.d(26), yb)
  c.lineTo(tx + B.d(4), yb + B.d(20))
  c.lineTo(tx - B.d(4), yb)
  c.closePath()
  c.fill()
  c.restore()
}

talk({
  id: 'p42-qa-bubbles',
  name: '整屏口播·问答两条对话气泡',
  board: { W: 438, H: 906, fx: 1.25 },
  texts: [
    ['q', '提问', '这个地方值得去吗？'],
    ['a', '回答', '非常值得！\n风景和体验都很棒~']
  ],
  cells: [hostUnder(438, 906, [1]), bcircle(66, 714, 80, {})],
  under: (o, _B, g) => slot(o, g, 1, false, 'user'),
  over: (o, t, g, B) => {
    const ink = pcol(o, 'ink', '气泡字色', NAVY)
    mod(o, 'burst', '黄色放射线', () =>
      burst(
        g,
        ...B.p(338, 212),
        [
          [-66, B.d(21), B.d(43)],
          [-12, B.d(28), B.d(57)],
          [32, B.d(30), B.d(52)]
        ],
        pcol(o, 'yCol', '黄色', YEL),
        B.d(5.5),
        ap(o, 0.8, 0.5)
      )
    )
    mod(o, 'q', '提问气泡', () =>
      rise(g, ap(o, 0.1, 0.5), B.d(18), () => {
        bubbleCard(o, g, B, B.x(15), B.y(535), B.x(415) - B.x(15), B.d(114), 330, [])
        const [x, y] = B.p(66, 588)
        dot(g, x, y, B.d(33), pcol(o, 'iconCol', '人像图标底色', '#4A5668'), pcol(o, 'ringCol', '头像圈颜色', '#5B95F0'), B.d(3.5))
        glyph(g, 'person', x, y + B.d(2), B.k(19), WHITE, { fill: true })
        line(g, t('q'), B.x(140), B.y(588), HEI(B.k(26.5), ink, 700, { align: 'left', maxW: B.d(268) }))
      })
    )
    mod(o, 'a', '回答气泡', () =>
      rise(g, ap(o, 0.35, 0.5), B.d(18), () => {
        bubbleCard(o, g, B, B.x(15), B.y(667), B.x(415) - B.x(15), B.d(143), 308, [1])
        rowsText(g, rowsOf(t('a'), 2), B.x(151), B.y(714), B.d(42), HEI(B.k(25), ink, 700, { align: 'left', maxW: B.d(255) }))
      })
    )
    mod(o, 'ring', '头像圈', () => cellRing(o, g, 1, pcol(o, 'ringCol', '头像圈颜色', '#5B95F0'), B.k(4), ap(o, 0.35, 0.5), 'rgba(0,0,0,0.15)', B.k(6)))
  }
})

// ═══════════════════════════════════════════════════════════════════
// 11 整屏口播 + 底部白面板（三张圆角配图 + 黑字标签 + 一行说明）（c11，416 × 906）
// ═══════════════════════════════════════════════════════════════════

const X11 = [16, 150, 284]

talk({
  id: 'p42-bottom-three-labels',
  name: '整屏口播·底部白面板三张配图标签',
  board: { W: 416, H: 906, fx: 1.25 },
  texts: [
    ['labels', '标签（用 / 分隔）', '自然风光/美食体验/城市打卡'],
    ['cap', '说明', '这些都是我去过的宝藏地方']
  ],
  rounds: [['roundSub', '配图圆角', 3.4]],
  cells: [hostUnder(416, 906, [1, 2, 3]), ...X11.map((x) => bc(x, 552, 122, 140, { roundKey: 'roundSub' }, 'x'))],
  under: (o, _B, g) => {
    const icons: Glyph[] = ['mountain', 'food', 'image']
    icons.forEach((ic, j) => slot(o, g, j + 1, false, ic))
  },
  over: (o, t, g, B) => {
    // 白面板顶边：每张配图各自一块圆顶，中间两道小缺口
    mod(o, 'panel', '白面板', () =>
      rise(g, ap(o, 0, 0.5), B.d(24), () => {
        const tops: Array<[number, number]> = [
          [6, 142],
          [146, 276],
          [280, 410]
        ]
        const parts: Array<[number, number, number, number, number]> = [
          [B.x(4), B.y(558), B.x(412) - B.x(4), B.y(864) - B.y(558), 22],
          ...tops.map(([x0, x1]): [number, number, number, number, number] => [B.x(x0), B.y(538), B.x(x1) - B.x(x0), B.d(90), 20])
        ]
        unionCard(o, g, B, parts, 1, [1, 2, 3], CARD_A, CARD)
      })
    )
    mod(o, 'labels', '标签', () => {
      const ts = HEI(B.k(21), pcol(o, 'labInk', '标签字色', INK), 700, { align: 'center', maxW: B.d(120) })
      listOf(t('labels'))
        .slice(0, 3)
        .forEach((s, i) => line(g, s, B.x(X11[i] + 61), B.y(721), ts, ap(o, 0.3 + i * 0.1, 0.4)))
    })
    mod(o, 'cap', '说明', () => line(g, t('cap'), B.x(38), B.y(800), HEI(B.k(27), pcol(o, 'capInk', '说明字色', '#1D305B'), 500, { align: 'left', maxW: B.d(345) }), ap(o, 0.55, 0.6)))
  }
})

// ═══════════════════════════════════════════════════════════════════
// 12 整屏口播 + 右上白色手写「记得点赞关注哦」（黄箭头 + 空心心）+ 底部白卡（左上红心、三条勾选、红色「+ 关注」）（c12，412 × 906）
// ═══════════════════════════════════════════════════════════════════

talk({
  id: 'p42-ending-follow',
  name: '整屏口播·手写求关注·底部勾选白卡·关注按钮',
  board: { W: 412, H: 906, fx: 1.25 },
  texts: [
    ['hand', '手写字', '记得\n点赞关注哦！'],
    ['title', '白卡标题', '如果你也喜欢'],
    ['list', '勾选（用 / 分隔）', '点赞/关注/评论'],
    ['btn', '按钮', '+ 关注']
  ],
  cells: [host()],
  over: (o, t, g, B) => {
    mod(o, 'hand', '手写字', () => handRows(g, B, t('hand'), [[320, 119], [336, 160]], 24.5, -11, pcol(o, 'handInk', '手写字色', WHITE), ap(o, 0.3, 0.8), { shadow: SHD }))
    mod(o, 'doodle', '黄箭头 + 空心心', () => {
      const k = ap(o, 0.9, 0.5)
      const [x0, y0] = B.p(300, 230)
      const [x1, y1] = B.p(322, 206)
      dArrow(g, x0, y0, x1, y1, pcol(o, 'arrowCol', '箭头颜色', YEL), k, 0.3, B.k(3.8))
      dHeart(g, ...B.p(352, 203), B.k(18), WHITE, k, false, 'hand')
    })
    const ink = pcol(o, 'ink', '白卡字色', NAVY)
    mod(o, 'card', '勾选白卡', () =>
      rise(g, ap(o, 0.1, 0.5), B.d(20), () => {
        whiteCard(o, g, B, B.x(15), B.y(595), B.x(390) - B.x(15), B.d(280), 22, 1, [], CARD_A, CARD)
        line(g, t('title'), B.x(63), B.y(634), HEI(B.k(29), ink, 700, { align: 'left', maxW: B.d(300) }))
        listOf(t('list'))
          .slice(0, 3)
          .forEach((s, i) => {
            const y = B.y(699 + 55 * i)
            tick(g, B.x(72), y, B.d(12.5), ink, B.d(5))
            line(g, s, B.x(116), y, HEI(B.k(27.5), ink, 700, { align: 'left', maxW: B.d(110) }), ap(o, 0.3 + i * 0.1, 0.4))
          })
      })
    )
    mod(o, 'btn', '关注按钮', () => {
      // 按钮按中心落位（横向拉开时不偏）
      const [bx, by] = B.p(294.5, 727)
      pop(g, ap(o, 0.55, 0.45), bx, by, () => {
        block(g, bx - B.d(57.5), by - B.d(28), B.d(115), B.d(56), B.d(15), pcol(o, 'btnCol', '按钮颜色', RED))
        inkLine(g, t('btn'), bx, by + B.d(1), HEI(B.k(26), WHITE, 700, { align: 'center', maxW: B.d(100) }))
      })
    })
    mod(o, 'heart', '左上红心', () =>
      pop(g, ap(o, 0.45, 0.4), ...B.p(55, 576), () => tilt(g, ...B.p(55, 576), -14, () => fillIco(g, 'heart', 0, 0, B.k(23), pcol(o, 'heartCol', '红心颜色', '#F8545E'))))
    )
  }
})
