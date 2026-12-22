/**
 * 排版 · 口播出镜 P52（「排版参考1/排版2/短视频口播模板设计海报-1.png」：12 款口播布局——纯口播黑底字幕 + 进度条、
 * 上口播下素材（讲解中 + 播放键）、画中画 + 灯泡气泡、左右对比（妆容标签 + 两张特写）、上口播下深蓝编号清单、四宫格 + 定位文案、
 * 黄笔刷重点 + 对勾清单、左图右人像 + 引号金句、头像提问气泡、左列三图标签、竖排互动按钮、结尾手写 + 关注卡）。
 * 图集每张卡上面的「NN. 标题」行、卡外那道圆角深色框是图集自己的，不画：版面从框里的画面量起（board.x0 / y0）。
 * 参考 01 进度条右边的「00:32」时长不画（只留进度条）。
 *
 * 版面：每格放大 2 倍（_tmp_pb/p52/cNN.png，kb48/boxes48.json 量的框），量法见 talkKit.ts。
 * 这 12 张都比 9:16 瘦：9:16 下按高撑满，左右按 fx 拉开到画面宽（字号 / 尺寸照旧，并排的格子写 'x' 跟着变宽）；横屏 / 方屏是居中一栏。
 * 整屏口播上叠配图 / 小头像的人物格写 front 挖洞（hostUnder）；小头像 = 上层轨道素材格（没放素材时是人形占位）。
 */
import { TAU, clamp, rgba } from '../stickerPack/kit'
import { type TS, line } from './els'
import {
  HEI,
  type BM,
  type G,
  type Glyph,
  ap,
  bc,
  bcircle,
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
  navyBg,
  outside,
  pcol,
  pop,
  rise,
  slideIn,
  slot,
  talk
} from './talkKit'
import { HAND, block, boxFill, brushTag, checkMark, disc, face, frames, heartO, hostUnder, playTri, progress, quoteMk, scribble, shade, span, tall, tilt, trail, widest } from './talkB2'

/** 字：深藏青 */
const NAVY = '#1C2540'

/** 白底圆角卡（带淡落影）：x, y, w, h, r 像素 */
function whiteCard(g: G, x: number, y: number, w: number, h: number, r: number, fill = '#FFFFFF', sh = 'rgba(20,40,80,0.18)'): void {
  shade(g, sh, r * 0.8, r * 0.18, () => block(g, x, y, w, h, r, fill))
}

/** 过 pts（参考坐标）的顺滑手绘线 */
function doodle(g: G, B: BM, pts: Array<[number, number]>, col: string, lw: number, k: number): void {
  trail(
    g,
    pts.map(([x, y]): [number, number] => [B.x(x), B.y(y)]),
    col,
    lw,
    k
  )
}

/** 小波浪线（「～」那种）：x0..x1、中线 y（参考坐标），amp 起伏、n 个周期 */
function squiggle(g: G, B: BM, x0: number, x1: number, y: number, amp: number, n: number, col: string, lw: number, k: number): void {
  const pts: Array<[number, number]> = []
  const m = Math.max(8, Math.round(n * 10))
  for (let j = 0; j <= m; j += 1) pts.push([x0 + ((x1 - x0) * j) / m, y + Math.sin((j / m) * TAU * n) * amp])
  doodle(g, B, pts, col, lw, k)
}

/** 两行字（左对齐，中线 ys 参考坐标），第二行晚一点写出来 */
function twoRows(g: G, B: BM, rows: string[], x: number, ys: [number, number], ts: TS, k: number): void {
  line(g, rows[0] ?? '', x, B.y(ys[0]), ts, k)
  line(g, rows[1] ?? '', x, B.y(ys[1]), ts, clamp(k * 1.5 - 0.4, 0, 1))
}

// ═══════════════════════════════════════════════════════════════════
// 01 纯口播 · 简洁字幕：整屏口播 + 黑色半透明两行字幕框 + 底部进度条（跟着播放走，参考的时长字不画）（c01，486 × 930）
// ═══════════════════════════════════════════════════════════════════

talk({
  id: 'p52-clean-caption',
  name: '纯口播·黑底字幕·进度条',
  board: { y0: 116, W: 486, H: 930, fx: 1.08 },
  texts: [
    ['l1', '字幕第一行', '今天想和大家分享一个'],
    ['l2', '字幕第二行', '我最近很喜欢的拍摄技巧']
  ],
  cells: [host()],
  over: (o, t, g, B) => {
    mod(o, 'cap', '字幕框', () => {
      const rows = [t('l1'), t('l2')].filter(Boolean)
      if (!rows.length) return
      const ts = HEI(B.k(30), pcol(o, 'ink', '字色', '#FFFFFF'), 600, { align: 'center', maxW: Math.min(o.w * 0.9, B.d(440)) })
      const [x0, w0] = span(B, 56, 444, 1.15)
      const w = Math.max(w0, widest(g, rows, ts) + B.d(60))
      const cx = x0 + w0 / 2
      const h = B.d(rows.length > 1 ? 113 : 70)
      rise(g, ap(o, 0.1, 0.55), B.d(16), () => {
        block(g, cx - w / 2, B.y(839), w, h, B.d(16), boxFill(o, 0.7, '#0F0F10'))
        rows.forEach((s, i) => line(g, s, cx, B.y(rows.length > 1 ? 870 + i * 47.5 : 874), ts))
      })
    })
    mod(o, 'bar', '进度条', () => {
      const [x0, w] = span(B, 46, 455, 1.15)
      const y = B.y(1007.5)
      const k = ap(o, 0.2, 0.6)
      progress(o, g, -1, x0 + B.d(3), x0 + w, y, -1, '', 0, HEI(B.k(20), '#FFFFFF', 500), B.d(3.6), k)
      // 左端一颗小白点（参考是实心小圆，不是圆环把手）
      if (k > 0) disc(g, x0 + B.d(3), y, B.d(6.5) * clamp(k * 1.5, 0, 1), '#FFFFFF')
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 02 人物 + 素材画面：上半口播（右上「● 讲解中」白胶囊，红点呼吸）+ 下半素材（深蓝粗框 + 中间播放键 + 左下白色字幕胶囊）（c02，462 × 901）
// ═══════════════════════════════════════════════════════════════════

talk({
  id: 'p52-host-clip',
  name: '上方口播·讲解中·下方素材播放',
  board: { x0: 7, y0: 126, W: 462, H: 901, fx: 1.1 },
  texts: [
    ['live', '状态胶囊', '讲解中'],
    ['cap', '素材字幕', '这是我去旅行时拍的片段']
  ],
  rounds: [
    ['roundMain', '人像圆角', 1.6],
    ['roundSub', '素材圆角', 1.6]
  ],
  cells: [bc(7, 126, 462, 434, face({ roundKey: 'roundMain' }), 'x'), bc(9, 573, 451, 435, { roundKey: 'roundSub' }, 'x')],
  under: (o, B, g) => {
    navyBg(o, B, [], '#0F2442', '#0B1C2E')
    slot(o, g, 1, true, 'mountain')
  },
  over: (o, t, g, B) => {
    // 素材外一圈深蓝粗框 + 最外一道浅色细线
    const k0 = ap(o, 0, 0.5)
    cellRing(o, g, 1, pcol(o, 'frameCol', '素材边框颜色', '#102849'), B.k(7), k0)
    cellRing(o, g, 1, 'rgba(170,190,220,0.55)', B.k(1.5), k0, '', 0, B.d(7))
    mod(o, 'live', '讲解中', () => {
      const q = cellBox(o, 0)
      const s = t('live')
      const k = ap(o, 0.15, 0.45)
      if (!q || !s || k <= 0) return
      const ts = HEI(B.k(22), pcol(o, 'liveInk', '胶囊字色', '#222630'), 600, { align: 'left', maxW: B.d(160) })
      const w = Math.max(B.d(110), widest(g, [s], ts) + B.d(64))
      const h = B.d(40)
      const x1 = q[0] + q[2] - B.d(21)
      const cy = q[1] + B.d(52)
      pop(g, k, x1 - w / 2, cy, () => {
        whiteCard(g, x1 - w, cy - h / 2, w, h, h / 2, 'rgba(255,255,255,0.96)', 'rgba(0,0,0,0.18)')
        const breathe = g.still ? 1 : 0.55 + 0.45 * (0.5 + 0.5 * Math.cos((o.t * TAU) / 1.3))
        o.c.save()
        o.c.globalAlpha *= breathe
        disc(g, x1 - w + B.d(21.5), cy, B.d(8.5), pcol(o, 'dotCol', '红点颜色', '#F04A2A'))
        o.c.restore()
        line(g, s, x1 - w + B.d(40), cy + B.d(1), ts)
      })
    })
    mod(o, 'play', '播放键', () => {
      const q = cellBox(o, 1)
      const k = ap(o, 0.3, 0.45)
      if (!q || k <= 0) return
      const x = q[0] + q[2] / 2
      const y = q[1] + q[3] * 0.47
      pop(g, k, x, y, () => {
        disc(g, x, y, B.d(43), 'rgba(18,22,30,0.55)')
        playTri(g, x + B.d(4), y, B.d(16), '#FFFFFF')
      })
    })
    mod(o, 'cap', '素材字幕', () => {
      const q = cellBox(o, 1)
      const s = t('cap')
      if (!q || !s) return
      const ts = HEI(B.k(27), pcol(o, 'capInk', '字幕字色', '#1E2430'), 600, { align: 'center', maxW: q[2] - B.d(70) })
      const w = Math.max(B.d(200), widest(g, [s], ts) + B.d(58))
      const h = B.d(69)
      const x = q[0] + B.d(24)
      const y = q[1] + q[3] - B.d(13) - h
      slideIn(g, ap(o, 0.45, 0.5), -B.d(20), () => {
        whiteCard(g, x, y, w, h, B.d(18), rgba(pcol(o, 'capCol', '字幕底颜色', '#FFFFFF'), 0.96))
        line(g, s, x + w / 2, y + h / 2 + B.d(1), ts)
      })
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 03 画中画 / 小窗口：整屏口播 + 右上白边小窗配图（后面叠一张半透明白卡）+ 左下灯泡方块 + 白色气泡两行（右下蓝色描边影）（c03，434 × 927）
// ═══════════════════════════════════════════════════════════════════

talk({
  id: 'p52-pip-tip',
  name: '整屏口播·小窗配图·灯泡气泡',
  board: { x0: 3, y0: 120, W: 434, H: 927, fx: 1.2 },
  texts: [
    ['l1', '气泡第一行', '这里的风景'],
    ['l2', '气泡第二行', '真的太美了！']
  ],
  rounds: [['roundSub', '小窗圆角', 1.5]],
  cells: [hostUnder(434, 927, [1]), bc(238, 168, 181, 204, { roundKey: 'roundSub' })],
  under: (o, _B, g) => slot(o, g, 1, false, 'mountain'),
  over: (o, t, g, B) => {
    mod(o, 'win', '小窗', () => {
      const q = cellBox(o, 1)
      const k = ap(o, 0, 0.5)
      if (!q || k <= 0) return
      // 小窗后面错开一张半透明白卡（像一叠照片）
      outside(o, [1], () => {
        o.c.save()
        o.c.globalAlpha *= clamp(k * 1.5, 0, 1)
        block(g, q[0] + B.d(10), q[1] - B.d(22), q[2] + B.d(3), q[3], B.d(14), 'rgba(255,255,255,0.42)')
        o.c.restore()
      })
      frames(o, g, B, [1], 5, '#FFFFFF', 'rgba(0,0,0,0.28)')
    })
    mod(o, 'tip', '灯泡气泡', () => {
      const rows = [t('l1'), t('l2')].filter(Boolean)
      if (!rows.length) return
      const ts = HEI(B.k(33), pcol(o, 'ink', '字色', NAVY), 700, { align: 'left', maxW: B.d(300) })
      const w = Math.max(B.d(270), widest(g, rows, ts) + B.d(85))
      const x = B.x(75)
      const y = B.y(873)
      const h = B.d(127)
      const k = ap(o, 0.2, 0.55)
      slideIn(g, k, -B.d(24), () => {
        // 蓝色描边影（往右下错开）+ 白气泡
        block(g, x + B.d(3), y + B.d(4), w, h, B.d(22), pcol(o, 'edgeCol', '描边影颜色', '#197BFA'))
        block(g, x, y, w, h, B.d(22), 'rgba(250,251,254,0.98)')
        twoRows(g, B, rows, x + B.d(55), [916, 961], ts, k)
      })
      pop(g, ap(o, 0.1, 0.45), B.x(77.5), B.y(884.5), () => {
        const tx = B.x(77.5)
        const ty = B.y(884.5)
        shade(g, 'rgba(0,0,0,0.3)', B.d(10), B.d(3), () => block(g, tx - B.d(37.5), ty - B.d(36.5), B.d(75), B.d(73), B.d(16), rgba(pcol(o, 'tileCol', '灯泡底色', '#263A56'), 0.94), 'rgba(255,255,255,0.35)', B.d(1.5)))
        glyph(g, 'bulb', tx, ty + B.d(2), B.k(18), '#FFFFFF', { lw: B.k(2.6) })
      })
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 04 左右对比：浅色底 + 左右两张竖人像（右 = 口播「精致妆容」，左 = 素材「日常妆容」）+ 中间白圆箭头
// + 深蓝 / 白两个胶囊 + 下面两张特写配图（白边）（c04，403 × 921）
// ═══════════════════════════════════════════════════════════════════

talk({
  id: 'p52-makeup-compare',
  name: '左右对比·妆容标签·两张特写',
  board: { y0: 121, W: 403, H: 921, fx: 1.29 },
  texts: [
    ['l', '左标签', '日常妆容'],
    ['r', '右标签', '精致妆容']
  ],
  rounds: [
    ['roundMain', '人像圆角', 1.4],
    ['roundSub', '特写圆角', 1.4]
  ],
  // 第 0 格 = 右边（口播），第 1 格 = 左边（素材）
  cells: [
    bc(206, 138, 194, 603, tall({ roundKey: 'roundMain' }), 'x'),
    bc(4, 138, 195, 603, { roundKey: 'roundMain' }, 'x'),
    bc(22, 848, 168, 156, { roundKey: 'roundSub' }, 'x'),
    bc(214, 848, 168, 156, { roundKey: 'roundSub' }, 'x')
  ],
  under: (o, B, g) => {
    lightBg(o, B, [[200, 900, 260, 0.5]], '#F4F7FB', '#E9EEF6')
    const icons: Glyph[] = ['user', 'eye', 'eye']
    icons.forEach((ic, j) => slot(o, g, j + 1, false, ic))
  },
  over: (o, t, g, B) => {
    frames(o, g, B, [2, 3], 4, '#FFFFFF', 'rgba(30,50,90,0.14)')
    mod(o, 'arrow', '中间箭头', () => {
      const q0 = cellBox(o, 0)
      const q1 = cellBox(o, 1)
      const k = ap(o, 0.3, 0.45)
      if (!q0 || !q1 || k <= 0) return
      const x = (q1[0] + q1[2] + q0[0]) / 2
      const y = B.y(640)
      pop(g, k, x, y, () => {
        shade(g, 'rgba(0,0,0,0.2)', B.d(8), B.d(2), () => disc(g, x, y, B.d(18), '#FFFFFF'))
        const c = o.c
        c.save()
        c.strokeStyle = pcol(o, 'arrowCol', '箭头颜色', '#1D3A66')
        c.lineWidth = B.d(3.2)
        c.lineCap = 'round'
        c.lineJoin = 'round'
        c.beginPath()
        c.moveTo(x - B.d(3), y - B.d(7))
        c.lineTo(x + B.d(4), y)
        c.lineTo(x - B.d(3), y + B.d(7))
        c.stroke()
        c.restore()
      })
    })
    mod(o, 'pills', '妆容标签', () => {
      const pill = (i: number, s: string, fill: string, ink: string, k: number): void => {
        const q = cellBox(o, i)
        if (!q || !s || k <= 0) return
        const ts = HEI(B.k(26), ink, 700, { align: 'center', maxW: B.d(170) })
        const w = Math.max(B.d(148), widest(g, [s], ts) + B.d(44))
        const h = B.d(50)
        const cx = q[0] + q[2] / 2
        const cy = B.y(786)
        pop(g, k, cx, cy, () => {
          whiteCard(g, cx - w / 2, cy - h / 2, w, h, h / 2, fill, 'rgba(20,40,80,0.22)')
          line(g, s, cx, cy + B.d(1), ts)
        })
      }
      pill(1, t('l'), pcol(o, 'lCol', '左标签颜色', '#153459'), '#FFFFFF', ap(o, 0.2, 0.45))
      pill(0, t('r'), pcol(o, 'rCol', '右标签颜色', '#FFFFFF'), pcol(o, 'rInk', '右标签字色', '#2B6BE8'), ap(o, 0.3, 0.45))
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 05 上下分区：上方口播（左下压一张白字卡两行）+ 下方深蓝面板（左边竖配图 + 一道蓝色光线、右边三条渐变编号圆 + 白字）（c05，467 × 902）
// ═══════════════════════════════════════════════════════════════════

const ROW05 = [765, 845, 925]
const NUM05 = ['#1D3F9F', '#4049B8', '#1C7EF2']

talk({
  id: 'p52-app-list',
  name: '上方口播·白字卡·深蓝编号清单',
  board: { x0: 6, y0: 111, W: 467, H: 902, fx: 1.09 },
  texts: [
    ['l1', '字卡第一行', '今天给大家推荐'],
    ['l2', '字卡第二行', '3个超实用的APP'],
    ['items', '三条（| 分隔）', '提高效率|学习成长|生活必备']
  ],
  rounds: [
    ['roundMain', '人像圆角', 1.6],
    ['roundSub', '配图圆角', 1.4]
  ],
  cells: [bc(6, 111, 467, 557, face({ roundKey: 'roundMain' }), 'x'), bc(18, 684, 176, 312, { roundKey: 'roundSub' }, 'x')],
  under: (o, B, g) => {
    navyBg(o, B, [[330, 860, 260, 0.25]], '#0A1F47', '#0D2552', '#2F5FB0')
    // 下半深蓝面板的一圈浅蓝细边
    const [x0, w] = span(B, 8, 472, 1.09)
    const c = o.c
    c.save()
    c.globalAlpha *= clamp(ap(o, 0, 0.5) * 1.5, 0, 1)
    block(g, x0, B.y(668), w, B.y(1011) - B.y(668), B.d(16), 'rgba(255,255,255,0.03)', 'rgba(130,170,240,0.45)', Math.max(1, B.d(1.6)))
    c.restore()
    slot(o, g, 1, true, 'phone')
  },
  over: (o, t, g, B) => {
    mod(o, 'note', '白字卡', () => {
      const rows = [t('l1'), t('l2')].filter(Boolean)
      if (!rows.length) return
      const ts = HEI(B.k(33), pcol(o, 'ink', '字色', NAVY), 700, { align: 'left', maxW: B.d(380) })
      const w = Math.max(B.d(260), widest(g, rows, ts) + B.d(66))
      const x = B.x(12)
      const k = ap(o, 0.15, 0.55)
      slideIn(g, k, -B.d(24), () => {
        whiteCard(g, x, B.y(541), w, B.d(125), B.d(16), rgba(pcol(o, 'noteCol', '字卡颜色', '#FFFFFF'), 0.97))
        twoRows(g, B, rows, x + B.d(33), [580, 627], ts, k)
      })
    })
    mod(o, 'beam', '蓝色光线', () => {
      const q = cellBox(o, 1)
      const k = ap(o, 0.3, 0.6)
      if (!q || k <= 0) return
      const c = o.c
      const x = q[0] + q[2] + B.d(3)
      const y0 = q[1] + B.d(30)
      const y1 = q[1] + q[3] - B.d(4)
      const gr = c.createLinearGradient(0, y0, 0, y1)
      gr.addColorStop(0, 'rgba(90,170,255,0)')
      gr.addColorStop(0.5, 'rgba(110,185,255,0.95)')
      gr.addColorStop(1, 'rgba(90,170,255,0.3)')
      c.save()
      c.shadowColor = 'rgba(80,160,255,0.9)'
      c.shadowBlur = B.d(10)
      c.strokeStyle = gr
      c.lineWidth = Math.max(1, B.d(3))
      c.lineCap = 'round'
      c.beginPath()
      c.moveTo(x, y0)
      c.lineTo(x, y0 + (y1 - y0) * k)
      c.stroke()
      c.restore()
    })
    mod(o, 'list', '编号清单', () => {
      const ts = HEI(B.k(31), pcol(o, 'itemCol', '条目字色', '#FFFFFF'), 700, { align: 'left', maxW: B.d(150) })
      const nts = HEI(B.k(26), '#FFFFFF', 800)
      listOf(t('items'))
        .slice(0, ROW05.length)
        .forEach((s, i) => {
          const y = B.y(ROW05[i])
          rise(g, ap(o, 0.35 + i * 0.12, 0.45), B.d(10), () => {
            shade(g, 'rgba(40,120,255,0.45)', B.d(10), 0, () => disc(g, B.x(262), y, B.d(23), NUM05[i]))
            line(g, String(i + 1), B.x(262), y + B.d(1), { ...nts, align: 'center' })
            line(g, s, B.x(310), y + B.d(1), ts)
          })
        })
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 06 多画面并列：浅灰白底 + 2 × 2 四格（左上口播 + 三张配图）+ 下面白卡（定位针 + 两行字 + 两笔蓝色小波浪）（c06，456 × 893）
// ═══════════════════════════════════════════════════════════════════

talk({
  id: 'p52-four-grid',
  name: '四宫格·定位文案',
  board: { x0: 3, y0: 113, W: 456, H: 893, fx: 1.1 },
  texts: [
    ['l1', '第一行', '和我一起去旅行'],
    ['l2', '第二行', '看看不同的风景']
  ],
  rounds: [['roundSub', '格子圆角', 1.4]],
  cells: [
    bc(22, 133, 210, 293, face({ roundKey: 'roundSub' }), 'x'),
    bc(246, 133, 194, 293, { roundKey: 'roundSub' }, 'x'),
    bc(22, 443, 210, 283, { roundKey: 'roundSub' }, 'x'),
    bc(246, 443, 194, 283, { roundKey: 'roundSub' }, 'x')
  ],
  under: (o, B, g) => {
    lightBg(o, B, [[230, 850, 260, 0.6]], '#F6F7F8', '#F2F5F9')
    const [x0, w] = span(B, 32, 430, 1.1)
    card(g, x0, B.y(766), w, B.y(931) - B.y(766), B.k(18), { fill: 'rgba(255,255,255,0.92)', edge: 'rgba(255,255,255,0.95)', edgeW: 0.15, shadow: 'rgba(40,70,130,0.1)', blur: 2.4, oy: 0.6 }, ap(o, 0.2, 0.5))
    const icons: Glyph[] = ['waves', 'home', 'cup']
    icons.forEach((ic, j) => slot(o, g, j + 1, false, ic))
  },
  over: (o, t, g, B) => {
    mod(o, 'note', '定位文案', () => {
      const ink = pcol(o, 'ink', '字色', '#1E2433')
      const ts = HEI(B.k(34), ink, 700, { align: 'left', maxW: B.d(320) })
      const k = ap(o, 0.3, 0.6)
      rise(g, k, B.d(12), () => {
        fillIco(g, 'pin', B.x(72), B.y(836), B.k(18), pcol(o, 'pinCol', '定位颜色', '#1E2A44'))
        twoRows(g, B, [t('l1'), t('l2')], B.x(110), [809, 864], ts, k)
      })
      const blue = pcol(o, 'waveCol', '波浪颜色', '#6FA8F0')
      squiggle(g, B, 110, 200, 911, 4, 1.5, blue, B.d(2.6), ap(o, 0.8, 0.5))
      doodle(g, B, [[340, 906], [365, 902], [385, 892], [400, 872]], blue, B.d(2.6), ap(o, 0.9, 0.4))
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 07 重点强调：整屏口播 + 斜放黄笔刷「重点来了！」+ 头边两道黄色折线小涂鸦 + 白卡（黄色粗边）三条对勾（c07，436 × 906）
// ═══════════════════════════════════════════════════════════════════

const ROW07 = [749, 829, 904]

talk({
  id: 'p52-key-checks',
  name: '整屏口播·黄笔刷重点·三条对勾',
  board: { y0: 107, W: 436, H: 906, fx: 1.17 },
  texts: [
    ['tag', '笔刷标题', '重点来了！'],
    ['items', '三条（| 分隔）', '选对拍摄角度|注意光线和构图|后期调色很重要']
  ],
  cells: [host()],
  over: (o, t, g, B) => {
    const yc = pcol(o, 'yCol', '黄色', '#FEDF36')
    mod(o, 'tag', '黄笔刷', () => {
      const s = t('tag')
      if (!s) return
      const ts = HEI(B.k(46), '#141414', 900, { align: 'center', maxW: B.d(320) })
      const w = Math.max(B.d(240), widest(g, [s], ts) + B.d(125))
      brushTag(g, B.x(204), B.y(584), w, B.d(88), -8, yc, s, ts, ap(o, 0.1, 0.5), 6)
    })
    mod(o, 'zig', '黄色小涂鸦', () => {
      const k = ap(o, 0.5, 0.5)
      if (k <= 0) return
      const P = (x: number, y: number): [number, number] => [B.x(x), B.y(y)]
      const lw = B.d(4.5)
      scribble(g, [P(368, 284), P(392, 270), P(374, 300), P(398, 292)], yc, lw, clamp(k * 1.6, 0, 1))
      scribble(g, [P(380, 336), P(404, 326), P(386, 356), P(410, 350)], yc, lw, clamp(k * 1.6 - 0.6, 0, 1))
    })
    mod(o, 'list', '对勾清单', () => {
      const [x0, w] = span(B, 17, 424, 1.1)
      const y0 = B.y(676)
      const h = B.y(981) - y0
      const k = ap(o, 0.25, 0.5)
      if (k <= 0) return
      rise(g, k, B.d(16), () => {
        shade(g, 'rgba(240,150,40,0.5)', B.d(6), B.d(5), () => block(g, x0, y0, w, h, B.d(22), '#FFFFFF', yc, B.d(5)))
      })
      const ink = pcol(o, 'ink', '字色', NAVY)
      const ts = HEI(B.k(34), ink, 700, { align: 'left', maxW: w - B.d(130) })
      listOf(t('items'))
        .slice(0, ROW07.length)
        .forEach((s, i) => {
          const y = B.y(ROW07[i])
          rise(g, ap(o, 0.4 + i * 0.12, 0.45), B.d(10), () => {
            checkMark(g, x0 + B.d(57), y, B.d(13), ink, B.d(4.5))
            line(g, s, x0 + B.d(99), y + B.d(1), ts)
          })
        })
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 08 左右图 + 文字：浅灰白底 + 左边竖配图、右边竖人像 + 下面一段引号金句（蓝色引号）+ 小圆头像 + 灰色名字条（c08，392 × 901）
// ═══════════════════════════════════════════════════════════════════

talk({
  id: 'p52-quote-card',
  name: '左图右人像·引号金句·头像',
  board: { x0: 2, y0: 108, W: 392, H: 901, fx: 1.3 },
  texts: [
    ['q1', '金句第一行', '旅行不只是看风景'],
    ['q2', '金句第二行', '更是遇见不同的自己']
  ],
  rounds: [['roundMain', '图片圆角', 1.4]],
  // 第 0 格 = 右边口播，第 1 格 = 左边配图，第 2 格 = 小头像（素材格，没放素材是人形占位）
  cells: [bc(192, 133, 190, 494, tall({ roundKey: 'roundMain' }), 'x'), bc(10, 133, 172, 494, { roundKey: 'roundMain' }, 'x'), bcircle(70, 909, 72, { anim: 'fade' })],
  under: (o, B, g) => {
    lightBg(o, B, [[200, 800, 260, 0.6]], '#F6F7F8', '#F4F5F6')
    slot(o, g, 1, false, 'waves')
    slot(o, g, 2, false, 'user')
  },
  over: (o, t, g, B) => {
    cellRing(o, g, 2, '#FFFFFF', B.k(3), ap(o, 0.5, 0.5), 'rgba(30,50,90,0.25)', B.k(6))
    mod(o, 'quote', '引号金句', () => {
      const blue = pcol(o, 'quoteCol', '引号颜色', '#2E6BF0')
      const ts = HEI(B.k(31), pcol(o, 'ink', '字色', '#1E2433'), 500, { align: 'left', maxW: B.d(340) })
      const k = ap(o, 0.3, 0.6)
      if (k <= 0) return
      quoteMk(g, B.x(56), B.y(688), B.d(19), blue, true, k)
      twoRows(g, B, [t('q1'), t('q2')], B.x(40), [749, 803], ts, k)
      quoteMk(g, B.x(348), B.y(842), B.d(14), blue, false, ap(o, 0.8, 0.4))
    })
    mod(o, 'name', '名字条', () => {
      const k = ap(o, 0.6, 0.5)
      if (k <= 0) return
      o.c.save()
      o.c.globalAlpha *= clamp(k * 1.5, 0, 1)
      block(g, B.x(128), B.y(896), B.d(92) * k, B.d(15), B.d(7.5), pcol(o, 'barCol', '名字条颜色', '#E3E7EE'))
      const [x0, w] = span(B, 125, 340, 1.2)
      block(g, x0, B.y(951), w, Math.max(1, B.d(1.6)), 0, 'rgba(200,210,225,0.6)')
      o.c.restore()
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 09 文字 + 小头像：整屏口播 + 左上小圆头像（蓝环）+ 蓝色提问气泡两行 + 底部白色留言气泡两行（c09，468 × 910）
// ═══════════════════════════════════════════════════════════════════

talk({
  id: 'p52-ask-bubble',
  name: '小头像·蓝色提问气泡·底部留言',
  board: { x0: 5, y0: 112, W: 468, H: 910, fx: 1.1 },
  texts: [
    ['q1', '提问第一行', '你们觉得'],
    ['q2', '提问第二行', '这个方法怎么样？'],
    ['a1', '留言第一行', '欢迎在评论区告诉我'],
    ['a2', '留言第二行', '你的想法哦～']
  ],
  cells: [hostUnder(468, 910, [1]), bcircle(65, 203, 104, { anim: 'fade' })],
  under: (o, _B, g) => slot(o, g, 1, false, 'user'),
  over: (o, t, g, B) => {
    const blue = pcol(o, 'blueCol', '蓝色', '#2A82F4')
    cellRing(o, g, 1, '#FFFFFF', B.k(2.5), ap(o, 0, 0.5))
    cellRing(o, g, 1, blue, B.k(3.5), ap(o, 0, 0.5), 'rgba(0,0,0,0.2)', B.k(6), B.d(2.5))
    mod(o, 'ask', '提问气泡', () => {
      const rows = [t('q1'), t('q2')].filter(Boolean)
      if (!rows.length) return
      const ts = HEI(B.k(31), '#FFFFFF', 700, { align: 'left', maxW: B.d(320) })
      const w = Math.max(B.d(220), widest(g, rows, ts) + B.d(46))
      const x = B.x(125)
      const y = B.y(173)
      const h = B.d(128)
      const k = ap(o, 0.2, 0.5)
      slideIn(g, k, B.d(24), () => {
        const gr = o.c.createLinearGradient(x, y, x + w, y + h)
        gr.addColorStop(0, '#3B8BFB')
        gr.addColorStop(1, blue)
        shade(g, 'rgba(30,100,230,0.3)', B.d(12), B.d(4), () => block(g, x, y, w, h, B.d(20), gr))
        twoRows(g, B, rows, x + B.d(25), [212, 263], ts, k)
      })
    })
    mod(o, 'reply', '留言气泡', () => {
      const rows = [t('a1'), t('a2')].filter(Boolean)
      if (!rows.length) return
      const ts = HEI(B.k(33), pcol(o, 'ink', '字色', NAVY), 600, { align: 'left', maxW: B.d(360) })
      const [x0, w0] = span(B, 37, 440, 1.12)
      const w = Math.max(w0, widest(g, rows, ts) + B.d(86))
      const k = ap(o, 0.45, 0.5)
      rise(g, k, B.d(16), () => {
        whiteCard(g, x0, B.y(863), w, B.d(123), B.d(20), rgba(pcol(o, 'replyCol', '留言底颜色', '#FFFFFF'), 0.97))
        twoRows(g, B, rows, x0 + B.d(43), [896, 946], ts, k)
      })
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 10 竖向素材插入：整屏口播（偏右）+ 左列三张白边配图（左下白色小标签）+ 底部白卡两行 + 一笔「～」（c10，458 × 917）
// ═══════════════════════════════════════════════════════════════════

const LAB10 = [302, 538, 764]

talk({
  id: 'p52-side-clips',
  name: '左列三图标签·整屏口播·底部白卡',
  board: { x0: 1, y0: 109, W: 458, H: 917, fx: 1.13 },
  texts: [
    ['labels', '三个标签（| 分隔）', '自然风光|美食探店|城市街拍'],
    ['l1', '白卡第一行', '这些都是我这次旅行的'],
    ['l2', '白卡第二行', '一些小片段～']
  ],
  rounds: [['roundSub', '配图圆角', 1.5]],
  cells: [
    hostUnder(458, 917, [1, 2, 3]),
    bc(8, 123, 224, 241, { roundKey: 'roundSub' }, 'x'),
    bc(8, 376, 224, 222, { roundKey: 'roundSub' }, 'x'),
    bc(8, 610, 224, 212, { roundKey: 'roundSub' }, 'x')
  ],
  under: (o, _B, g) => {
    const icons: Glyph[] = ['mountain', 'food', 'home']
    icons.forEach((ic, j) => slot(o, g, j + 1, false, ic))
  },
  over: (o, t, g, B) => {
    frames(o, g, B, [1, 2, 3], 4, '#FFFFFF', 'rgba(0,0,0,0.22)')
    mod(o, 'labels', '配图标签', () => {
      const ts = HEI(B.k(21), pcol(o, 'labelInk', '标签字色', '#1E2638'), 600, { align: 'center', maxW: B.d(150) })
      listOf(t('labels'))
        .slice(0, LAB10.length)
        .forEach((s, j) => {
          const q = cellBox(o, j + 1)
          if (!q || !s) return
          const w = Math.max(B.d(90), widest(g, [s], ts) + B.d(30))
          const h = B.d(42)
          const x = q[0] + B.d(14)
          const y = q[1] + q[3] - B.d(20) - h
          pop(g, ap(o, 0.3 + j * 0.12, 0.45), x + w / 2, y + h / 2, () => {
            whiteCard(g, x, y, w, h, B.d(12), 'rgba(255,255,255,0.95)', 'rgba(0,0,0,0.2)')
            line(g, s, x + w / 2, y + h / 2 + B.d(1), ts)
          })
        })
    })
    mod(o, 'note', '底部白卡', () => {
      const rows = [t('l1'), t('l2')].filter(Boolean)
      if (!rows.length) return
      const ink = pcol(o, 'ink', '字色', NAVY)
      const ts = HEI(B.k(32), ink, 600, { align: 'left', maxW: B.d(380) })
      const [x0, w0] = span(B, 22, 438, 1.12)
      const w = Math.max(w0, widest(g, rows, ts) + B.d(92))
      const k = ap(o, 0.5, 0.5)
      rise(g, k, B.d(16), () => {
        whiteCard(g, x0, B.y(831), w, B.d(135), B.d(20), rgba(pcol(o, 'noteCol', '白卡颜色', '#FFFFFF'), 0.95))
        twoRows(g, B, rows, x0 + B.d(46), [879, 929], ts, k)
      })
      squiggle(g, B, 310, 380, 929, 6, 1, ink, B.d(2.8), ap(o, 0.9, 0.5))
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 11 互动引导：整屏口播 + 右侧深色竖胶囊（红心 / 评论 / 收藏 / 分享，依次弹出、红心轻轻跳）+ 底部深色字幕两行 + 黄色闪光（c11，432 × 915）
// ═══════════════════════════════════════════════════════════════════

const Y11 = [298, 428, 566, 701]

talk({
  id: 'p52-action-bar',
  name: '整屏口播·竖排互动按钮·底部字幕',
  board: { x0: 7, y0: 111, W: 432, H: 915, fx: 1.19 },
  texts: [
    ['btns', '四个按钮（| 分隔）', '点赞|评论|收藏|分享'],
    ['l1', '字幕第一行', '如果你也喜欢这种风格'],
    ['l2', '字幕第二行', '记得点赞关注哦！']
  ],
  cells: [host()],
  over: (o, t, g, B) => {
    const dark = rgba(pcol(o, 'barCol', '底色', '#142438'), 0.88)
    mod(o, 'bar', '互动按钮', () => {
      const k = ap(o, 0.1, 0.5)
      if (k <= 0) return
      const cx = B.x(365.5)
      const y0 = B.y(241)
      const h = B.y(806) - y0
      const w = B.d(117)
      slideIn(g, k, B.d(30), () => block(g, cx - w / 2, y0, w, h, w / 2, dark))
      const ts = HEI(B.k(26), '#FFFFFF', 700, { align: 'center', maxW: B.d(100) })
      listOf(t('btns'))
        .slice(0, Y11.length)
        .forEach((s, i) => {
          const y = B.y(Y11[i])
          pop(g, ap(o, 0.3 + i * 0.1, 0.4), cx, y, () => {
            if (i === 0) {
              const beat = g.still ? 1 : 1 + 0.08 * Math.max(0, Math.sin((o.t * TAU) / 1.2))
              tilt(g, cx, y, 0, () => {
                o.c.scale(beat, beat)
                fillIco(g, 'heart', 0, 0, B.k(26), pcol(o, 'heartCol', '红心颜色', '#F23B5F'))
              })
            } else if (i === 1) fillIco(g, 'chat', cx, y, B.k(24), '#FFFFFF', '#17293F')
            else if (i === 2) fillIco(g, 'star', cx, y, B.k(25), '#FFFFFF')
            else fillIco(g, 'share', cx, y, B.k(25), '#FFFFFF')
            line(g, s, cx, y + B.d(55), ts)
          })
        })
    })
    mod(o, 'cap', '底部字幕', () => {
      const rows = [t('l1'), t('l2')].filter(Boolean)
      if (!rows.length) return
      const ts = HEI(B.k(31), pcol(o, 'ink', '字色', '#FFFFFF'), 700, { align: 'left', maxW: B.d(380) })
      const [x0, w0] = span(B, 35, 400, 1.12)
      const w = Math.max(w0, widest(g, rows, ts) + B.d(52))
      const k = ap(o, 0.45, 0.5)
      rise(g, k, B.d(16), () => {
        block(g, x0, B.y(824), w, B.d(120), B.d(22), dark)
        twoRows(g, B, rows, x0 + B.d(22), [856, 906], ts, k)
      })
      burst(
        g,
        x0 + w - B.d(28),
        B.y(916),
        [
          [-130, B.d(6), B.d(16)],
          [-80, B.d(6), B.d(17)],
          [-30, B.d(6), B.d(15)]
        ],
        pcol(o, 'sparkCol', '闪光颜色', '#F6D23A'),
        B.d(4),
        ap(o, 0.8, 0.5)
      )
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 12 结尾 + 订阅：整屏口播 + 右上白色手写「谢谢观看 / 下期见～」+ 描边心（拖一道细线）+ 底部白卡（圆头像 + 红色「+ 关注」+ 一行小字）（c12，397 × 915）
// ═══════════════════════════════════════════════════════════════════

talk({
  id: 'p52-follow-end',
  name: '结尾手写·头像·关注卡',
  board: { x0: 7, y0: 111, W: 397, H: 915, fx: 1.3 },
  texts: [
    ['h1', '手写第一行', '谢谢观看'],
    ['h2', '手写第二行', '下期见～'],
    ['btn', '关注按钮', '+ 关注'],
    ['sub', '卡片小字', '一起发现更多有趣的内容']
  ],
  cells: [hostUnder(397, 915, [1]), bcircle(101, 879, 90, { anim: 'fade' })],
  under: (o, _B, g) => slot(o, g, 1, false, 'user'),
  over: (o, t, g, B) => {
    mod(o, 'hand', '手写', () => {
      const col = pcol(o, 'handCol', '手写颜色', '#FFFFFF')
      const k = ap(o, 0.15, 0.8)
      // 龙藏体字面窄（字宽约 0.86 字号）：字号放大、字距收小，字的大小和整行长度都贴近参考
      const ts = HAND(B.k(50), col, { align: 'center', bold: 0.03, shadow: 'rgba(0,0,0,0.35)', maxW: B.d(280), ls: 0.03 })
      tilt(g, B.x(244), B.y(201), -18, () => line(g, t('h1'), 0, 0, ts, k))
      tilt(g, B.x(291), B.y(261), -18, () => line(g, t('h2'), 0, 0, ts, clamp(k * 1.5 - 0.4, 0, 1)))
      const k2 = ap(o, 0.9, 0.5)
      doodle(g, B, [[306, 348], [325, 334], [342, 318], [356, 304]], col, B.d(2.4), k2)
      heartO(g, B.x(358), B.y(296), B.d(13), col, B.d(2.6), 12, ap(o, 1.1, 0.4))
    })
    mod(o, 'card', '关注卡', () => {
      const [x0, w] = span(B, 23, 386, 1.15)
      const y0 = B.y(816)
      const h = B.d(182)
      const k = ap(o, 0.3, 0.5)
      if (k <= 0) return
      // 卡片绕开小头像画（头像是素材格，压在卡片上）
      outside(o, [1], () => rise(g, k, B.d(16), () => whiteCard(g, x0, y0, w, h, B.d(22), rgba(pcol(o, 'cardCol', '卡片颜色', '#FFFFFF'), 0.97))))
      cellRing(o, g, 1, '#FFFFFF', B.k(2.5), k)
      cellRing(o, g, 1, pcol(o, 'ringCol', '头像环颜色', '#3D86F2'), B.k(3), k, '', 0, B.d(2.5))
      const s = t('btn')
      if (s) {
        const ts = HEI(B.k(30), '#FFFFFF', 700, { align: 'center', maxW: B.d(170) })
        const bw = Math.max(B.d(185), widest(g, [s], ts) + B.d(70))
        const bh = B.d(67)
        const bx = x0 + w - B.d(33) - bw
        const by = B.y(854)
        const red = pcol(o, 'btnCol', '关注颜色', '#FB3660')
        pop(g, ap(o, 0.5, 0.45), bx + bw / 2, by + bh / 2, () => {
          shade(g, rgba(red, 0.4), B.d(12), B.d(4), () => block(g, bx, by, bw, bh, bh / 2, red))
          line(g, s, bx + bw / 2, by + bh / 2 + B.d(1), ts)
        })
      }
      line(g, t('sub'), x0 + w * 0.5, B.y(961), HEI(B.k(24), pcol(o, 'subCol', '小字颜色', '#3A4256'), 500, { align: 'center', maxW: w - B.d(40) }), ap(o, 0.6, 0.5))
    })
  }
})
