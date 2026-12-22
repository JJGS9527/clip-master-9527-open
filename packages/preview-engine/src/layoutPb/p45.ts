/**
 * 排版 · 口播出镜 P45（「排版参考1/排版2/16款短视频模板创意合集.png」：16 款口播布局，浅蓝 / 深色 / 粉色几套，圆形 / 矩形 / 斜切主画面 + 素材 + 手写字）。
 * 每格左上的「01. 圆形主画面 + 关键词」是图集的编号和说明，不画。
 *
 * 版面：每格放大 2 倍（_tmp_pb/p45/cNN.png，kb/boxes.json 量的框），量法见 talkKit.ts。
 * 前两行（886 / 882 高）比 9:16 略瘦：版面高 = 画面高，横向按 fx 拉开位置铺满；后两行（788 / 780 高）比 9:16 宽：版面宽 = 画面宽，
 * 多出来的高插在版面上下。横屏 / 方屏都收成居中一栏，底色（或糊房间 / 整屏素材）铺满两边。
 * 大半屏 / 竖条人像不加 face（按格高推近会推得太近），圆头像、横幅里的人像加 face。
 */
import { TAU, clamp, rgba } from '../stickerPack/kit'
import { type Pt, FONT, brushBlock, dHeart, dSmile, line } from './els'
import { HEI, type BM, type G, ap, bc, bcircle, bpoly, cellRing, fillIco, glyph, host, listOf, mod, pcol, pop, rise, rrCorners, slideIn, slot, talk } from './talkKit'
import { block, camSolid, dot, face, flick, handArrow, handPx, handRows, inkLine, paperBg, paperMat, penPath, playTri, room, roughPoly, rowsText, sheet, slant, taper, tick, tilt, whiteCard, widest } from './talk6'

const WHITE = '#FFFFFF'
/** 手写字：深藏青 */
const NAVY = '#1F2A44'
/** 主题蓝 */
const BLUE = '#5A8EFE'
/** 压在照片上的白字落影 */
const SHD = 'rgba(0,0,0,0.38)'
/** 手写细笔（楷体常规字重，只补很薄一圈描边） */
const THIN = { bold: 0.01, weight: 400 }

/** 文案按行拆（最多 n 行） */
const rowsOf = (s: string, n = 3): string[] =>
  s
    .split('\n')
    .map((x) => x.trim())
    .filter(Boolean)
    .slice(0, n)

/**
 * 一组元件整体平移（横屏 / 方屏按 fx 拉开时组内不散）：组内的点 = 锚点（参考 x = ax）按版面落位 + 参考像素偏移；
 * 9:16 照旧 B.p
 */
function grp(B: BM, ax: number): (x: number, y: number) => Pt {
  return (x, y) => (B.land ? [B.x(ax) + B.d(x - ax), B.y(y)] : B.p(x, y))
}

/** 自动宽度的胶囊（x0 = 左边或右边，按 align）：返回宽（像素） */
function pill(g: G, s: string, x0: number, yc: number, h: number, ts: ReturnType<typeof HEI>, fill: string | CanvasGradient, pad: number, align: 'left' | 'right' = 'left', edge = '', ew = 0): number {
  if (!s) return 0
  const w = widest(g, [s], ts) + pad * 2
  const x = align === 'left' ? x0 : x0 - w
  block(g, x, yc - h / 2, w, h, h / 2, fill, edge, ew)
  inkLine(g, s, x + w / 2, yc + h * 0.02, { ...ts, align: 'center' })
  return w
}

// ═══════════════════════════════════════════════════════════════════
// 01 浅蓝：大圆形口播（白圈 + 外侧淡蓝轨道弧 + 蓝 / 藏青小圆点）+ 右上蓝色气泡「今日话题」+ 两行大字（第二行淡蓝笔刷底）+ 三个话题签 + 底部小字（c01，478 × 886）
// ═══════════════════════════════════════════════════════════════════

talk({
  id: 'p45-circle-keyword',
  name: '圆形主画面·今日话题·生活节奏·话题签',
  board: { W: 478, H: 886, fx: 1.25, gx: [[-1, 1], [479, 1]] },
  texts: [
    ['tag', '气泡', '今日话题'],
    ['l1', '第一行', '找到适合自己的'],
    ['l2', '大字', '生活节奏'],
    ['tags', '话题签（用 / 分隔）', '#自律/#成长/#生活'],
    ['foot', '底部小字', '让生活更有方向']
  ],
  cells: [bcircle(245, 340, 390, face())],
  under: (o) => paperBg(o, '#F5F8FD', '#EDF3FC'),
  over: (o, t, g, B) => {
    const c = o.c
    const blue = pcol(o, 'blueCol', '蓝色', BLUE)
    const ink = pcol(o, 'ink', '字色', '#14213D')
    mod(o, 'ring', '圆框', () => {
      const k = ap(o, 0, 0.6)
      if (k <= 0) return
      cellRing(o, g, 0, WHITE, B.k(5), k, 'rgba(60,100,170,0.18)', B.k(12))
      const [x, y] = B.p(245, 340)
      const rad = (d: number): number => (d * Math.PI) / 180
      c.save()
      c.globalAlpha *= clamp(k * 1.5, 0, 1)
      c.lineCap = 'round'
      // 外侧淡蓝轨道：从右下绕过底部、左边到左上
      c.strokeStyle = 'rgba(150,180,230,0.55)'
      c.lineWidth = B.d(2.4)
      c.beginPath()
      c.arc(x, y, B.d(224), rad(68), rad(68 + 154 * clamp(k * 1.3, 0, 1)))
      c.stroke()
      // 右侧一小段蓝弧
      c.strokeStyle = rgba(blue, 0.8)
      c.lineWidth = B.d(3)
      c.beginPath()
      c.arc(x, y, B.d(203), rad(8), rad(40))
      c.stroke()
      c.restore()
      dot(g, B.x(392), B.y(478), B.d(10) * clamp(k * 1.5, 0, 1), blue)
      dot(g, B.x(70), B.y(195), B.d(6.5) * clamp(k * 1.5, 0, 1), pcol(o, 'dotCol', '小圆点颜色', '#5E6E8A'))
    })
    mod(o, 'tag', '今日话题气泡', () =>
      pop(g, ap(o, 0.2, 0.45), B.x(392), B.y(117), () => {
        const x0 = B.x(335)
        const y0 = B.y(95)
        block(g, x0, y0, B.d(115), B.d(45), B.d(22), blue)
        c.save()
        c.fillStyle = blue
        c.beginPath()
        c.moveTo(x0 + B.d(10), y0 + B.d(36))
        c.lineTo(x0 + B.d(8), y0 + B.d(55))
        c.lineTo(x0 + B.d(28), y0 + B.d(42))
        c.closePath()
        c.fill()
        c.restore()
        inkLine(g, t('tag'), B.x(392.5), B.y(117.5), HEI(B.k(21), WHITE, 600, { align: 'center', maxW: B.d(100) }))
      })
    )
    mod(o, 'title', '两行大字', () => {
      const k = ap(o, 0.3, 0.7)
      if (k <= 0) return
      const [hx, hy] = B.p(246, 650)
      tilt(g, hx, hy, -5, () => brushBlock(g, -B.d(142), -B.d(36), B.d(284), B.d(72), rgba(pcol(o, 'hiCol', '笔刷颜色', '#8CB4F5'), 0.55), clamp(k * 1.4, 0, 1), 4))
      const [ax, ay] = B.p(190, 588)
      tilt(g, ax, ay, -5.5, () => inkLine(g, t('l1'), 0, 0, HEI(B.k(39), ink, 800, { align: 'center', maxW: B.d(320) }), clamp(k * 2, 0, 1)))
      const [bx, by] = B.p(248, 652)
      tilt(g, bx, by, -5, () => inkLine(g, t('l2'), 0, 0, HEI(B.k(60), ink, 900, { align: 'center', maxW: B.d(300) }), clamp(k * 2 - 0.8, 0, 1)))
    })
    mod(o, 'doodle', '小箭头 + 小闪光', () => {
      const k = ap(o, 0.8, 0.5)
      handArrow(g, [B.p(398, 628), B.p(422, 610), B.p(441, 576)], blue, B.d(2.8), k)
      const lw = B.d(2.6)
      penPath(g, [B.p(47, 646), B.p(58, 655), B.p(47, 664)], blue, k, lw)
      penPath(g, [B.p(59, 644), B.p(70, 655), B.p(59, 666)], blue, k, lw)
    })
    mod(o, 'tags', '话题签', () =>
      listOf(t('tags'))
        .slice(0, 3)
        .forEach((s, i) => {
          const k = ap(o, 0.55 + i * 0.1, 0.4)
          const [x, y] = B.p([95, 230, 370][i], [762, 748, 735][i])
          pop(g, k, x, y, () => {
            block(g, x - B.d(54), y - B.d(23), B.d(108), B.d(46), B.d(23), 'rgba(255,255,255,0.85)', pcol(o, 'tagEdge', '话题签描边', '#D6E2F5'), B.d(2))
            inkLine(g, s, x, y + B.d(0.5), HEI(B.k(21), pcol(o, 'tagInk', '话题签字色', '#3D6FD8'), 600, { align: 'center', maxW: B.d(96) }))
          })
        })
    )
    mod(o, 'foot', '底部小字', () => {
      const k = ap(o, 0.8, 0.4)
      if (k <= 0) return
      const col = pcol(o, 'footInk', '小字颜色', '#8591B2')
      const w = inkLine(g, t('foot'), B.x(235), B.y(832), HEI(B.k(20), col, 500, { align: 'center', maxW: B.d(260) }), k)
      c.save()
      c.globalAlpha *= clamp(k * 1.5, 0, 1)
      c.strokeStyle = rgba(col, 0.7)
      c.lineWidth = B.d(1.6)
      c.beginPath()
      c.moveTo(B.x(235) - w / 2 - B.d(48), B.y(832))
      c.lineTo(B.x(235) - w / 2 - B.d(14), B.y(832))
      c.moveTo(B.x(235) + w / 2 + B.d(14), B.y(832))
      c.lineTo(B.x(235) + w / 2 + B.d(48), B.y(832))
      c.stroke()
      c.restore()
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 02 深色：左侧竖条口播 + 右侧上下两张卡（图 + 白签「过去 / 现在」+ 灰字）+ 中间「VS」圆 + 左下三行观点大字 + 细线（c02，464 × 886）
// ═══════════════════════════════════════════════════════════════════

talk({
  id: 'p45-vs-viewpoint',
  name: '左右对比·过去 VS 现在·观点大字',
  // 观点三行字和右边两张卡竖向叠着，能切的只有第二、三行字之间，横屏不分栏
  board: { W: 464, H: 886, fx: 1.25, gx: [[-1, 1], [465, 1]], cuts: false },
  texts: [
    ['tagA', '上卡标签', '过去'],
    ['descA', '上卡说明', '忙碌 迷茫'],
    ['tagB', '下卡标签', '现在'],
    ['descB', '下卡说明', '自由 从容'],
    ['vs', '中间', 'VS'],
    ['t1', '大字', '真正的自由'],
    ['t2', '第二行', '不是想做什么就做什么'],
    ['t3', '小字', '而是有选择的能力']
  ],
  rounds: [
    ['roundBig', '人像圆角', 2.8],
    ['roundSub', '配图圆角', 2.2]
  ],
  cells: [bc(22, 117, 226, 451, { anim: 'none', roundKey: 'roundBig' }), bc(268, 130, 172, 175, { roundKey: 'roundSub' }), bc(268, 420, 172, 185, { roundKey: 'roundSub' })],
  under: (o, B, g) => {
    paperBg(o, '#18222C', '#111B27')
    // 右侧两张浅灰卡（图压在上面）
    const card = rgba(pcol(o, 'cardCol', '卡片颜色', '#E8E8EE'), 0.92)
    block(g, B.x(263), B.y(125), B.d(182), B.d(260), B.d(14), card)
    block(g, B.x(263), B.y(415), B.d(182), B.d(255), B.d(14), card)
    slot(o, g, 1, false, 'image')
    slot(o, g, 2, false, 'image')
  },
  over: (o, t, g, B) => {
    const c = o.c
    mod(o, 'frame', '人像细边', () => cellRing(o, g, 0, 'rgba(255,255,255,0.35)', B.k(2), ap(o, 0, 0.4)))
    mod(o, 'cards', '标签 + 说明', () =>
      [0, 1].forEach((i) => {
        const k = ap(o, 0.2 + i * 0.15, 0.45)
        if (k <= 0) return
        const yt = [298, 602][i]
        c.save()
        c.globalAlpha *= clamp(k * 1.5, 0, 1)
        pill(g, t(i ? 'tagB' : 'tagA'), B.x(272), B.y(yt), B.d(28), HEI(B.k(18), i ? pcol(o, 'nowInk', '现在字色', '#2E8B6B') : '#555A66', 700), 'rgba(255,255,255,0.94)', B.d(14))
        c.restore()
        line(g, t(i ? 'descB' : 'descA'), B.x(336), B.y([343, 638][i]), HEI(B.k(21), pcol(o, 'descInk', '说明字色', '#8E8E98'), 500, { align: 'center', maxW: B.d(160) }), k)
      })
    )
    mod(o, 'vs', 'VS 圆', () =>
      pop(g, ap(o, 0.3, 0.45), B.x(350), B.y(402), () => {
        dot(g, B.x(350), B.y(402), B.d(27), pcol(o, 'vsCol', 'VS 圆颜色', '#1E2A3A'), 'rgba(255,255,255,0.85)', B.d(3))
        inkLine(g, t('vs'), B.x(350), B.y(403), HEI(B.k(23), WHITE, 800, { align: 'center', maxW: B.d(42) }))
      })
    )
    mod(o, 'text', '观点大字', () => {
      const k = ap(o, 0.4, 0.8)
      if (k <= 0) return
      c.save()
      c.globalAlpha *= clamp(k * 2, 0, 1)
      c.strokeStyle = 'rgba(255,255,255,0.55)'
      c.lineWidth = B.d(3)
      c.lineCap = 'round'
      c.beginPath()
      c.moveTo(B.x(32), B.y(635))
      c.lineTo(B.x(110), B.y(635))
      c.stroke()
      c.restore()
      const ink = pcol(o, 'ink', '字色', WHITE)
      line(g, t('t1'), B.x(30), B.y(680), HEI(B.k(38), ink, 700, { align: 'left', maxW: B.d(400) }), clamp(k * 3, 0, 1))
      line(g, t('t2'), B.x(30), B.y(735), HEI(B.k(32), ink, 700, { align: 'left', maxW: B.d(400) }), clamp(k * 3 - 1, 0, 1))
      line(g, t('t3'), B.x(30), B.y(793), HEI(B.k(23), pcol(o, 'subInk', '小字颜色', '#C9CCD3'), 500, { align: 'left', maxW: B.d(300) }), clamp(k * 3 - 2, 0, 1))
      const gr = c.createLinearGradient(B.x(32), 0, B.x(245), 0)
      gr.addColorStop(0, 'rgba(255,255,255,0.55)')
      gr.addColorStop(1, 'rgba(255,255,255,0)')
      block(g, B.x(32), B.y(822), (B.x(245) - B.x(32)) * clamp(k * 2 - 1, 0, 1), B.d(2), 0, gr)
      penPath(g, [B.p(300, 822), B.p(330, 810), B.p(350, 792), B.p(362, 776)], 'rgba(255,255,255,0.6)', clamp(k * 2 - 1, 0, 1), B.d(1.8))
      if (k > 0.9) dot(g, B.x(362), B.y(776), B.d(2.6), 'rgba(255,255,255,0.75)')
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 03 浅蓝：大矩形口播（右下错开一层淡蓝底）+ 斜插一张白边素材图 + 蓝色回形针 + 手写两行 + 下划线 + 箭头（c03，468 × 886）
// ═══════════════════════════════════════════════════════════════════

talk({
  id: 'p45-rect-insert',
  name: '矩形主画面·斜插素材图·手写高效工作',
  // 横屏 / 方屏：横向拉开到 1.6 倍，主画面、素材图和错层底跟着变宽（回形针跟着右边走），手写两行 + 下划线 + 箭头整组走
  board: { W: 468, H: 886, fx: 1.25, gx: [[-1, 1], [469, 1]], wide: { fx: 1.6 } },
  texts: [['hand', '手写字', '高效工作\n从一个好环境开始']],
  rounds: [
    ['roundBig', '主画面圆角', 3.2],
    ['roundSub', '素材圆角', 1.2]
  ],
  cells: [
    { ...bc(38, 105, 380, 480, { anim: 'none', roundKey: 'roundBig' }), wide: { stretch: 'x' } },
    { ...bc(62, 520, 352, 202, { rotate: -2, roundKey: 'roundSub' }), wide: { stretch: 'x' } }
  ],
  under: (o, B, g) => {
    paperBg(o, '#F7F9FD', '#F5F8FE')
    block(g, B.x(30), B.y(114), B.wd(30, 410), B.d(494), B.d(18), rgba(pcol(o, 'backCol', '错层颜色', '#A9C2F0'), 0.35))
    slot(o, g, 1, false, 'laptop')
  },
  over: (o, t, g, B) => {
    const c = o.c
    const ink = pcol(o, 'ink', '字色', '#2A3F8A')
    mod(o, 'frame', '素材白边', () => cellRing(o, g, 1, WHITE, B.k(6), ap(o, 0.1, 0.4), 'rgba(30,50,90,0.22)', B.k(10)))
    mod(o, 'clip', '回形针', () =>
      pop(g, ap(o, 0.35, 0.4), B.x(406), B.y(508), () =>
        tilt(g, B.x(406), B.y(508), -35, () => {
          c.save()
          c.strokeStyle = pcol(o, 'clipCol', '回形针颜色', '#7FA6EA')
          c.lineWidth = B.d(3)
          c.lineCap = 'round'
          c.beginPath()
          c.moveTo(-B.d(4), B.d(16))
          c.lineTo(-B.d(4), -B.d(12))
          c.arc(B.d(2), -B.d(12), B.d(6), Math.PI, 0)
          c.lineTo(B.d(8), B.d(18))
          c.arc(B.d(1), B.d(18), B.d(7), 0, Math.PI)
          c.lineTo(-B.d(6), -B.d(18))
          c.arc(B.d(2), -B.d(18), B.d(8), Math.PI, 0)
          c.stroke()
          c.restore()
        })
      )
    )
    // 手写两行 + 下划线 + 箭头 + 小闪光一整组（锚在第一行 x 120）
    const H = grp(B, 120)
    mod(o, 'hand', '手写字', () => handPx(g, t('hand'), [H(120, 775), H(190, 812)], [B.k(31), B.k(33)], -6, ink, ap(o, 0.4, 0.8), THIN))
    mod(o, 'doodle', '下划线 + 箭头', () => {
      const k = ap(o, 0.9, 0.5)
      taper(g, [H(65, 866), H(200, 850), H(340, 828)], pcol(o, 'lineCol', '下划线颜色', '#4F7BE8'), B.d(4), k, 0.6, 0.2)
      handArrow(g, [H(350, 795), H(378, 790), H(402, 760)], ink, B.d(2.6), k)
      flick(g, ...H(208, 752), B.d(8), -60, ink, B.d(2), k)
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 04 深色：左侧竖条口播（底部播放进度）+ 右列四张图（左下白色标签）+ 白色手写两行 + 卷线箭头（c04，470 × 886）
// ═══════════════════════════════════════════════════════════════════

talk({
  id: 'p45-vertical-tags',
  name: '竖向主画面·右列四图标注·手写世界很大',
  board: { W: 470, H: 886, fx: 1.25, gx: [[-1, 1], [471, 1]] },
  texts: [
    ['tags', '标签（用 / 分隔）', '旅行/城市/日落/自然'],
    ['hand', '手写字', '世界很大\n总要去看看']
  ],
  rounds: [
    ['roundBig', '人像圆角', 2.4],
    ['roundSub', '配图圆角', 2.8]
  ],
  cells: [
    bc(20, 125, 218, 495, { anim: 'none', roundKey: 'roundBig' }),
    ...[
      [118, 150],
      [282, 146],
      [443, 142],
      [600, 145]
    ].map(([y, h]) => bc(255, y, 192, h, { roundKey: 'roundSub' }))
  ],
  under: (o, _B, g) => {
    paperBg(o, '#181F28', '#0E1722')
    for (const i of [1, 2, 3, 4]) slot(o, g, i, true, 'image')
  },
  over: (o, t, g, B) => {
    const c = o.c
    mod(o, 'frames', '细边', () => [0, 1, 2, 3, 4].forEach((i) => cellRing(o, g, i, 'rgba(255,255,255,0.5)', B.k(2), ap(o, 0, 0.4))))
    mod(o, 'player', '播放进度', () => {
      const k = ap(o, 0.3, 0.5)
      if (k <= 0) return
      const y = B.y(596)
      c.save()
      c.globalAlpha *= clamp(k * 1.5, 0, 1)
      playTri(g, B.x(45), y, B.d(9), WHITE)
      c.lineCap = 'round'
      c.lineWidth = B.d(3)
      c.strokeStyle = 'rgba(255,255,255,0.3)'
      c.beginPath()
      c.moveTo(B.x(70), y)
      c.lineTo(B.x(222), y)
      c.stroke()
      c.strokeStyle = WHITE
      c.beginPath()
      c.moveTo(B.x(70), y)
      c.lineTo(B.x(70) + (B.x(155) - B.x(70)) * k, y)
      c.stroke()
      c.restore()
    })
    mod(o, 'tags', '白色标签', () =>
      listOf(t('tags'))
        .slice(0, 4)
        .forEach((s, i) => {
          const k = ap(o, 0.2 + i * 0.1, 0.4)
          if (k <= 0) return
          const yc = B.y([245, 408, 565, 727][i])
          slideIn(g, k, -B.d(16), () => {
            c.save()
            c.beginPath()
            rrCorners(c, B.x(258), yc - B.d(16), B.d(67), B.d(32), [0, B.d(14), B.d(14), B.d(10)])
            c.fillStyle = 'rgba(255,255,255,0.93)'
            c.fill()
            c.restore()
            inkLine(g, s, B.x(291), yc + B.d(0.5), HEI(B.k(18), pcol(o, 'tagInk', '标签字色', '#2A2F38'), 700, { align: 'center', maxW: B.d(58) }))
          })
        })
    )
    mod(o, 'hand', '手写字', () => handRows(g, B, t('hand'), [[95, 718], [111, 765]], 30, -8, pcol(o, 'handInk', '手写字色', WHITE), ap(o, 0.5, 0.8), THIN))
    mod(o, 'arrow', '卷线箭头', () => {
      const k = ap(o, 0.9, 0.5)
      const col = pcol(o, 'handInk', '手写字色', WHITE)
      taper(g, [B.p(70, 815), B.p(130, 797), B.p(182, 793)], col, B.d(3), k, 0.6, 0.3)
      handArrow(g, [B.p(182, 793), B.p(192, 804), B.p(206, 799), B.p(234, 775)], col, B.d(2.4), clamp(k * 2 - 1, 0, 1))
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 05 粉色：圆形口播（白圈 + 外侧淡粉轨道 + 粉点）+ 四条弹幕（两条评论 = 小头像 + 白底，两条回复 = 粉 / 紫渐变底）+ 心 + 斜放配图 + 手写引导（c05，478 × 882）
// ═══════════════════════════════════════════════════════════════════

talk({
  id: 'p45-avatar-danmaku',
  name: '头像圆框·弹幕对话·穿搭配图',
  board: { W: 478, H: 882, fx: 1.25, gx: [[-1, 1], [479, 1]] },
  texts: [
    ['c1', '评论一', '这套穿搭好好看!'],
    ['r1', '回复一', '回复：谢谢喜欢~'],
    ['c2', '评论二', '求链接~'],
    ['r2', '回复二', '已放在评论区啦!'],
    ['h1', '手写小字', '更多穿搭分享'],
    ['h2', '手写引导', '记得关注哦~']
  ],
  rounds: [['roundSub', '配图圆角', 1.4]],
  cells: [bcircle(240, 230, 290, face()), bcircle(57, 403, 50, {}), bcircle(57, 535, 50, {}), bc(30, 648, 260, 188, { rotate: -3, roundKey: 'roundSub' })],
  under: (o, _B, g) => {
    paperBg(o, '#FCDDE8', '#FBEBF1')
    slot(o, g, 1, false, 'user')
    slot(o, g, 2, false, 'user')
    slot(o, g, 3, false, 'shirt')
  },
  over: (o, t, g, B) => {
    const c = o.c
    const pink = pcol(o, 'pinkCol', '粉色', '#FB77A0')
    mod(o, 'ring', '圆框', () => {
      const k = ap(o, 0, 0.5)
      if (k <= 0) return
      cellRing(o, g, 0, WHITE, B.k(4), k, 'rgba(200,90,130,0.2)', B.k(10))
      c.save()
      c.globalAlpha *= clamp(k * 1.5, 0, 1)
      c.strokeStyle = rgba(pink, 0.35)
      c.lineWidth = B.d(2)
      c.beginPath()
      c.arc(B.x(240), B.y(230), B.d(162), 0, TAU * clamp(k * 1.2, 0, 1))
      c.stroke()
      c.restore()
      dot(g, B.x(372), B.y(318), B.d(5), pink)
    })
    mod(o, 'avatars', '小头像圈', () => [1, 2].forEach((i) => cellRing(o, g, i, WHITE, B.k(3), ap(o, 0.2, 0.4))))
    mod(o, 'chat', '弹幕', () => {
      const ts = (col: string): ReturnType<typeof HEI> => HEI(B.k(20), col, 600, { maxW: B.d(300) })
      const grad = (x0: number, x1: number, a: string, b: string): CanvasGradient => {
        const gr = c.createLinearGradient(x0, 0, x1, 0)
        gr.addColorStop(0, a)
        gr.addColorStop(1, b)
        return gr
      }
      const rows: Array<[string, number, number, 'left' | 'right', string]> = [
        ['c1', 100, 403, 'left', 'w'],
        ['r1', 345, 467, 'right', 'p'],
        ['c2', 100, 535, 'left', 'w'],
        ['r2', 410, 598, 'right', 'v']
      ]
      rows.forEach(([key, x, y, al, kind], i) => {
        const k = ap(o, 0.25 + i * 0.15, 0.4)
        if (k <= 0) return
        slideIn(g, k, (al === 'left' ? -1 : 1) * B.d(30), () => {
          const fill = kind === 'w' ? 'rgba(255,255,255,0.95)' : kind === 'p' ? grad(B.x(200), B.x(345), '#FB86AD', '#FD5588') : grad(B.x(215), B.x(410), '#8788FD', '#6E6FF5')
          c.save()
          c.shadowColor = 'rgba(200,90,130,0.12)'
          c.shadowBlur = B.d(8)
          pill(g, t(key), B.x(x), B.y(y), B.d(kind === 'w' ? 44 : 43), ts(kind === 'w' ? pcol(o, 'chatInk', '评论字色', '#3A3F55') : WHITE), fill, B.d(20), al)
          c.restore()
        })
      })
    })
    mod(o, 'heart', '小红心', () => pop(g, ap(o, 0.85, 0.4), B.x(440), B.y(597), () => fillIco(g, 'heart', B.x(440), B.y(598), B.k(17), pcol(o, 'heartCol', '心颜色', '#FA356F'))))
    mod(o, 'photo', '配图白边', () => cellRing(o, g, 3, WHITE, B.k(5), ap(o, 0.3, 0.4), 'rgba(160,80,110,0.2)', B.k(10)))
    mod(o, 'hand', '手写引导', () => {
      const k = ap(o, 0.7, 0.7)
      handRows(g, B, t('h1'), [[354, 712]], 23, -10, pcol(o, 'h1Ink', '小字颜色', '#A08A98'), k, THIN)
      const navy = pcol(o, 'handInk', '手写字色', '#2E3550')
      handRows(g, B, t('h2'), [[370, 749]], 27, -10, navy, clamp(k * 1.6 - 0.4, 0, 1), THIN)
      const k2 = clamp(k * 2 - 1, 0, 1)
      dHeart(g, ...B.p(337, 798), B.k(10), '#8A7A8E', k2, false, 'hand')
      handArrow(g, [B.p(356, 801), B.p(392, 790), B.p(424, 762)], '#8A7A8E', B.d(2.2), k2)
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 06 深色：三张白边拼贴图（主画面在左上）+ 斜贴撕纸标签「一日游 / 城市Vlog」+ 底部三个白色图标（美食 / 打卡 / 日常）（c06，464 × 882）
// ═══════════════════════════════════════════════════════════════════

talk({
  id: 'p45-collage-vlog',
  name: '深色·三图拼贴·撕纸标签·底部三图标',
  board: { W: 464, H: 882, fx: 1.25, gx: [[-1, 1], [465, 1]] },
  texts: [
    ['l1', '标签第一行', '一日游'],
    ['l2', '标签第二行', '城市Vlog'],
    ['icons', '图标（用 / 分隔）', '美食/打卡/日常']
  ],
  rounds: [['roundPic', '相片圆角', 0]],
  cells: [
    bc(36, 110, 250, 287, { rotate: -1, roundKey: 'roundPic', anim: 'none' }),
    bc(304, 114, 132, 282, { rotate: 2, roundKey: 'roundPic' }),
    bc(44, 424, 372, 248, { rotate: -1, roundKey: 'roundPic' })
  ],
  under: (o, B, g) => {
    paperBg(o, '#141B25', '#0E1319')
    paperMat(o, B, 0, 5, 5, 2, '#F4EFE6', 1.6)
    paperMat(o, B, 1, 5, 5, 5, '#F4EFE6', 1.6)
    paperMat(o, B, 2, 5, 6, 8, '#F4EFE6', 1.6)
    slot(o, g, 1, false, 'home')
    slot(o, g, 2, false, 'waves')
  },
  over: (o, t, g, B) => {
    const ink = pcol(o, 'ink', '标签字色', '#1E2433')
    mod(o, 'label', '撕纸标签', () =>
      rise(g, ap(o, 0.2, 0.5), B.d(20), () => {
        const [x, y] = B.p(285, 388)
        sheet(g, x, y, B.d(250), B.d(135), -6, pcol(o, 'paperCol', '撕纸颜色', '#F6EEE3'), B.d(2.4), 3)
        tilt(g, x, y, -6, () => {
          inkLine(g, t('l1'), -B.d(10), -B.d(30), HEI(B.k(33), ink, 800, { align: 'center', maxW: B.d(220) }))
          inkLine(g, t('l2'), B.d(2), B.d(10), HEI(B.k(36), ink, 800, { align: 'center', maxW: B.d(225) }))
          taper(g, [[-B.d(2), B.d(38)], [B.d(24), B.d(35)], [B.d(50), B.d(31)]], pcol(o, 'lineCol', '下划线颜色', '#B07A4A'), B.d(4), 1, 0.5, 0.3)
        })
      })
    )
    mod(o, 'sign', '签名', () => slant(g, 'Day', B.x(335), B.y(615), -8, { size: B.k(30), family: FONT.script, weight: 700, color: 'rgba(255,255,255,0.75)', align: 'left' }, ap(o, 0.6, 0.5)))
    mod(o, 'icons', '底部图标', () =>
      listOf(t('icons'))
        .slice(0, 3)
        .forEach((s, i) => {
          const k = ap(o, 0.4 + i * 0.12, 0.4)
          const x = B.x([92, 232, 370][i])
          const y = B.y(737)
          pop(g, k, x, y, () => {
            if (i === 0) fillIco(g, 'pin', x, y, B.k(17), WHITE, '#141B25')
            else if (i === 1) camSolid(g, x, y + B.d(2), B.d(17), WHITE, '#141B25')
            else {
              dot(g, x, y, B.d(17), WHITE)
              dot(g, x - B.d(6), y - B.d(4), B.d(2.4), '#141B25')
              dot(g, x + B.d(6), y - B.d(4), B.d(2.4), '#141B25')
              const c = g.c
              c.save()
              c.strokeStyle = '#141B25'
              c.lineWidth = B.d(2.6)
              c.lineCap = 'round'
              c.beginPath()
              c.arc(x, y + B.d(1), B.d(8), 0.25 * Math.PI, 0.75 * Math.PI)
              c.stroke()
              c.restore()
            }
          })
          line(g, s, x, B.y(788), HEI(B.k(21), WHITE, 500, { align: 'center', maxW: B.d(100) }), k)
        })
    )
  }
})

// ═══════════════════════════════════════════════════════════════════
// 07 浅绿灰：上方横幅口播 + 下方白卡「提升效率的 4 个方法」+ 四行编号白条 + 右下小箭头（c07，468 × 882）
// ═══════════════════════════════════════════════════════════════════

talk({
  id: 'p45-steps-four',
  name: '上下分区·提升效率四个方法',
  board: { W: 468, H: 882, fx: 1.25, gx: [[-1, 1], [469, 1]] },
  texts: [
    ['a', '标题前半', '提升效率的'],
    ['num', '大数字', '4'],
    ['b', '标题后半', '个方法'],
    ['items', '四步（用 / 分隔）', '设定明确目标/拆分任务清单/养成专注习惯/定期复盘总结']
  ],
  rounds: [['roundBig', '主画面圆角', 2.8]],
  cells: [bc(30, 98, 410, 314, face({ roundKey: 'roundBig' }), 'x')],
  under: (o) => paperBg(o, '#EDEEED', '#E8F5EA'),
  over: (o, t, g, B) => {
    const c = o.c
    const ink = pcol(o, 'ink', '字色', '#1F2A33')
    const green = pcol(o, 'greenCol', '绿色', '#2E6B4F')
    mod(o, 'card', '白卡', () => rise(g, ap(o, 0.1, 0.5), B.d(20), () => whiteCard(o, g, B, B.x(30), B.y(425), B.x(440) - B.x(30), B.d(410), 18, 1, [], 0.9, WHITE)))
    mod(o, 'title', '标题', () => {
      const k = ap(o, 0.25, 0.5)
      if (k <= 0) return
      c.save()
      c.globalAlpha *= clamp(k * 1.5, 0, 1)
      const ts = HEI(B.k(30), ink, 800, { align: 'left', maxW: B.d(200) })
      const w1 = line(g, t('a'), B.x(63), B.y(470), ts)
      const w2 = line(g, t('num'), B.x(63) + w1 + B.d(12), B.y(468), HEI(B.k(46), green, 900, { align: 'left', maxW: B.d(60) }))
      line(g, t('b'), B.x(63) + w1 + w2 + B.d(24), B.y(470), ts)
      c.restore()
    })
    mod(o, 'rows', '四行步骤', () => {
      const cols = ['#4F5A63', green, green, pcol(o, 'navyCol', '藏青', '#24324F')]
      listOf(t('items'))
        .slice(0, 4)
        .forEach((s, i) => {
          const k = ap(o, 0.35 + i * 0.1, 0.4)
          if (k <= 0) return
          const y = B.y(550 + 74 * i)
          slideIn(g, k, B.d(24), () => {
            c.save()
            c.shadowColor = 'rgba(40,70,50,0.12)'
            c.shadowBlur = B.d(10)
            c.shadowOffsetY = B.d(2)
            block(g, B.x(60), y - B.d(28), B.x(415) - B.x(60), B.d(56), B.d(28), 'rgba(255,255,255,0.96)')
            c.restore()
            dot(g, B.x(90), y, B.d(25), cols[i])
            inkLine(g, `${String(i + 1).padStart(2, '0')}`, B.x(90), y + B.d(0.5), HEI(B.k(20), WHITE, 700, { align: 'center' }))
            line(g, s, B.x(132), y, HEI(B.k(21), pcol(o, 'itemInk', '步骤字色', '#3A4048'), 500, { align: 'left', maxW: B.d(270) }))
          })
        })
    })
    mod(o, 'arrow', '小箭头', () => handArrow(g, [B.p(370, 858), B.p(388, 846), B.p(405, 820)], pcol(o, 'arrowCol', '箭头颜色', '#4E8A6E'), B.d(2.4), ap(o, 0.9, 0.4)))
  }
})

// ═══════════════════════════════════════════════════════════════════
// 08 整屏背景口播 + 白色手写两行诗句 + 两处小闪光 + 卷线下划线（c08，470 × 882）
// ═══════════════════════════════════════════════════════════════════

talk({
  id: 'p45-fullscreen-poem',
  name: '整屏背景·手写诗句',
  board: { W: 470, H: 882, fx: 1.25, gx: [[-1, 1], [471, 1]] },
  texts: [['hand', '手写字', '生活不止眼前的苟且\n还有诗和远方']],
  cells: [host()],
  over: (o, t, g, B) => {
    const ink = pcol(o, 'handInk', '手写字色', WHITE)
    mod(o, 'hand', '手写字', () => handRows(g, B, t('hand'), [[229, 195], [226, 262]], [43, 48], -10, ink, ap(o, 0, 0.9), { ...THIN, shadow: SHD }))
    mod(o, 'doodle', '闪光 + 下划线', () => {
      const k = ap(o, 0.8, 0.6)
      flick(g, B.x(400), B.y(196), B.d(10), -50, ink, B.d(2.4), k)
      penPath(g, [B.p(48, 268), B.p(58, 270)], ink, k, B.d(2.4))
      penPath(g, [B.p(64, 262), B.p(66, 276)], ink, k, B.d(2.4))
      penPath(g, [B.p(72, 270), B.p(82, 268)], ink, k, B.d(2.4))
      penPath(g, [B.p(200, 322), B.p(186, 331), B.p(178, 324), B.p(190, 316), B.p(205, 320)], ink, k, B.d(3))
      taper(g, [B.p(205, 320), B.p(290, 300), B.p(385, 278)], ink, B.d(4), clamp(k * 1.5 - 0.3, 0, 1), 0.5, 0.25)
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 09 深色演播室（糊房间）：左侧口播 + 右侧深色半透明面板（四个圆圈线稿图标 + 字）+ 底部白色撕纸气泡「喜欢这期内容 / 别忘了点赞关注哦」（c09，478 × 788）
// ═══════════════════════════════════════════════════════════════════

talk({
  id: 'p45-studio-icons',
  name: '主画面·右侧四图标面板·底部手写气泡',
  // 横屏 / 方屏：横向拉开到 1.6 倍，人像和右侧面板跟着变宽（面板不再贴画面右边，四角都圆；图标 + 字在面板里居中），底部气泡整组走
  board: { W: 478, H: 788, fx: 1.25, gx: [[-1, 1], [479, 1]], gy: [[-1, 1], [789, 1]], wide: { fx: 1.6 } },
  texts: [
    ['icons', '图标（用 / 分隔）', '点赞/评论/收藏/分享'],
    ['b1', '气泡第一行', '喜欢这期内容'],
    ['b2', '气泡第二行', '别忘了点赞关注哦!']
  ],
  rounds: [['roundBig', '人像圆角', 2.8]],
  cells: [{ ...bc(20, 108, 262, 442, { anim: 'none', roundKey: 'roundBig' }), wide: { stretch: 'x' } }],
  over: (o, t, g, B) => {
    const c = o.c
    // 演播室：糊房间压一层深紫藏青
    room(o, [0], 0.72, '#120F24')
    mod(o, 'panel', '右侧面板', () =>
      slideIn(g, ap(o, 0, 0.5), B.d(30), () => {
        c.save()
        c.beginPath()
        const rr = B.d(20)
        rrCorners(c, B.x(288), B.y(108), B.x(478) - B.x(288), B.d(442), B.land ? [rr, rr, rr, rr] : [rr, 0, 0, rr])
        c.fillStyle = rgba(pcol(o, 'panelCol', '面板颜色', '#14131F'), 0.82)
        c.fill()
        c.strokeStyle = 'rgba(255,255,255,0.16)'
        c.lineWidth = B.d(1.5)
        c.stroke()
        c.restore()
      })
    )
    mod(o, 'icons', '四个图标', () => {
      const kinds = ['heart', 'chat', 'star', 'share'] as const
      listOf(t('icons'))
        .slice(0, 4)
        .forEach((s, i) => {
          const k = ap(o, 0.2 + i * 0.1, 0.4)
          // 横屏 / 方屏：图标 + 字一组在面板（x 288–478）里居中
          const x = B.land ? (B.x(288) + B.x(478)) / 2 - B.d(40) : B.x(343)
          const y = B.y(185 + 93.3 * i)
          pop(g, k, x, y, () => {
            dot(g, x, y, B.d(25), 'rgba(255,255,255,0.04)', 'rgba(255,255,255,0.9)', B.d(2.4))
            glyph(g, kinds[i], x, y, B.k(12), WHITE, { lw: B.k(2.4) })
          })
          line(g, s, B.land ? x + B.d(45) : B.x(388), y, HEI(B.k(23), WHITE, 500, { align: 'left', maxW: B.d(80) }), k)
        })
    })
    mod(o, 'bubble', '底部气泡', () =>
      rise(g, ap(o, 0.45, 0.5), B.d(20), () => {
        // 气泡 + 字 + 荧光 + 小心一整组（锚在气泡中线 x 249.5）
        const P = grp(B, 249.5)
        const X = (x: number): number => P(x, 0)[0]
        c.save()
        c.shadowColor = 'rgba(0,0,0,0.3)'
        c.shadowBlur = B.d(12)
        c.beginPath()
        roughPoly(c, [P(97, 594), P(398, 588), P(402, 702), P(100, 707)], B.d(2), B.d(7), 6)
        c.fillStyle = pcol(o, 'bubbleCol', '气泡颜色', '#F5F7FD')
        c.fill()
        c.restore()
        const ink = pcol(o, 'ink', '气泡字色', '#1E2440')
        line(g, t('b1'), X(120), B.y(626), HEI(B.k(22), ink, 800, { align: 'left', maxW: B.d(260) }))
        block(g, X(205), B.y(668), B.d(46), B.d(9), B.d(3), 'rgba(240,122,154,0.65)')
        line(g, t('b2'), X(120), B.y(665), HEI(B.k(22), ink, 800, { align: 'left', maxW: B.d(265) }))
        penPath(g, [P(386, 588), P(366, 620)], 'rgba(255,255,255,0.9)', 1, B.d(2.2))
        dHeart(g, ...P(392, 578), B.k(11), WHITE, 1, true)
      })
    )
  }
})

// ═══════════════════════════════════════════════════════════════════
// 10 浅灰：左侧口播 + 右侧黑色胶片条（两侧齿孔 + 三张图）+ 手写「生活里的 / 小确幸」+ 笑脸（c10，464 × 788）
// ═══════════════════════════════════════════════════════════════════

talk({
  id: 'p45-film-strip',
  name: '左口播右胶片三图·手写小确幸',
  board: { W: 464, H: 788, fx: 1.25, gx: [[-1, 1], [465, 1]], gy: [[-1, 1], [789, 1]] },
  texts: [['hand', '手写字', '生活里的\n小确幸']],
  rounds: [['roundSub', '胶片图圆角', 2]],
  cells: [
    { ...bc(22, 95, 223, 485, { anim: 'none' }), corners: [14, 0, 0, 14] },
    bc(275, 128, 150, 134, { roundKey: 'roundSub' }),
    bc(275, 278, 150, 134, { roundKey: 'roundSub' }),
    bc(275, 428, 150, 134, { roundKey: 'roundSub' })
  ],
  under: (o, B, g) => {
    paperBg(o, '#EEEEEE', '#F2F2F2')
    // 胶片条 + 左侧齿孔、右侧几个小记号
    const c = o.c
    c.save()
    c.beginPath()
    rrCorners(c, B.x(245), B.y(95), B.x(440) - B.x(245), B.d(485), [0, B.d(14), B.d(14), 0])
    c.fillStyle = pcol(o, 'filmCol', '胶片颜色', '#0A0D12')
    c.fill()
    c.restore()
    for (let y = 112; y < 570; y += 41) block(g, B.x(252), B.y(y), B.d(14), B.d(12), B.d(2), 'rgba(255,255,255,0.85)')
    for (const y of [140, 280, 425]) block(g, B.x(429), B.y(y), B.d(7), B.d(12), B.d(2), 'rgba(255,255,255,0.55)')
    for (const i of [1, 2, 3]) slot(o, g, i, true, 'image')
  },
  over: (o, t, g, B) => {
    const ink = pcol(o, 'ink', '字色', NAVY)
    // 这款参考是粗一点的记号笔字
    mod(o, 'hand', '手写字', () => handRows(g, B, t('hand'), [[132, 640], [190, 681]], [40, 42], -6, ink, ap(o, 0.3, 0.8), { bold: 0.035, weight: 400 }))
    mod(o, 'smile', '笑脸', () => dSmile(g, ...B.p(300, 663), B.k(21), ink, ap(o, 0.8, 0.4)))
    mod(o, 'spark', '小星', () => {
      const k = ap(o, 0.9, 0.4)
      if (k <= 0) return
      const c = o.c
      const [x, y] = B.p(385, 650)
      const r = B.d(14) * k
      const q = r * 0.16
      c.save()
      c.fillStyle = rgba(pcol(o, 'sparkCol', '小星颜色', '#828894'), 0.6)
      c.beginPath()
      c.moveTo(x, y - r)
      c.quadraticCurveTo(x + q, y - q, x + r * 0.7, y)
      c.quadraticCurveTo(x + q, y + q, x, y + r)
      c.quadraticCurveTo(x - q, y + q, x - r * 0.7, y)
      c.quadraticCurveTo(x - q, y - q, x, y - r)
      c.fill()
      c.restore()
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 11 整屏风景（素材）+ 圆形口播头像（白圈 + 分段进度环）+ 右上「本周成长」小框 + 两行白字 + 底部三格数据白卡（c11，468 × 788）
// ═══════════════════════════════════════════════════════════════════

talk({
  id: 'p45-ring-stats',
  name: '圆形头像·进度环·本周成长·三格数据',
  board: { W: 468, H: 788, fx: 1.25, gx: [[-1, 1], [469, 1]], gy: [[-1, 1], [789, 1]] },
  texts: [
    ['badge', '右上小框', '本周\n成长'],
    ['t1', '大字', '坚持'],
    ['t2', '第二行', '比天赋更重要'],
    ['labels', '数据名（用 / 分隔）', '阅读/运动/早睡'],
    ['vals', '数据（用 / 分隔）', '12本/5次/6天']
  ],
  // 圆头像 = 主画面；整屏风景 = 第二路素材（铺满画面）
  cells: [bcircle(218, 268, 280, face()), bc(0, 0, 468, 788, {}, 'xy', 'lrtb')],
  under: (o, _B, g) => slot(o, g, 1, false, 'mountain'),
  over: (o, t, g, B) => {
    const c = o.c
    mod(o, 'ring', '进度环', () => {
      const k = ap(o, 0, 0.7)
      if (k <= 0) return
      cellRing(o, g, 0, WHITE, B.k(5), k, 'rgba(0,30,80,0.25)', B.k(10))
      const [x, y] = B.p(218, 268)
      const rad = (d: number): number => (d * Math.PI) / 180
      c.save()
      c.globalAlpha *= clamp(k * 1.5, 0, 1)
      c.strokeStyle = 'rgba(255,255,255,0.18)'
      c.lineWidth = B.d(14)
      c.beginPath()
      c.arc(x, y, B.d(153), 0, TAU)
      c.stroke()
      c.strokeStyle = 'rgba(255,255,255,0.8)'
      c.lineWidth = B.d(5)
      c.lineCap = 'round'
      for (const [a0, a1] of [
        [-62, 28],
        [44, 108],
        [124, 198],
        [214, 282]
      ]) {
        c.beginPath()
        c.arc(x, y, B.d(158), rad(a0), rad(a0 + (a1 - a0) * clamp(k * 1.3, 0, 1)))
        c.stroke()
      }
      c.restore()
    })
    mod(o, 'badge', '本周成长', () =>
      pop(g, ap(o, 0.25, 0.4), B.x(388), B.y(132), () => {
        block(g, B.x(335), B.y(105), B.d(105), B.d(55), B.d(12), 'rgba(255,255,255,0.2)', 'rgba(255,255,255,0.4)', B.d(1.4))
        rowsText(g, rowsOf(t('badge'), 2), B.x(345), B.y(120), B.d(26), HEI(B.k(18), WHITE, 600, { align: 'left', maxW: B.d(50) }))
          ;[10, 16, 22, 28].forEach((h, j) => block(g, B.x(404 + 7 * j), B.y(150) - B.d(h), B.d(4.6), B.d(h), B.d(1.4), WHITE))
        penPath(g, [B.p(402, 128), B.p(418, 120), B.p(430, 110)], WHITE, 1, B.d(1.8))
      })
    )
    mod(o, 'text', '两行白字', () => {
      const k = ap(o, 0.35, 0.7)
      const ts = (n: number): ReturnType<typeof HEI> => HEI(B.k(n), pcol(o, 'ink', '字色', WHITE), 500, { align: 'left', maxW: B.d(380), shadow: SHD })
      slant(g, t('t1'), B.x(48), B.y(465), -3, ts(38), clamp(k * 2, 0, 1))
      slant(g, t('t2'), B.x(48), B.y(515), -3, ts(37), clamp(k * 2 - 0.8, 0, 1))
    })
    mod(o, 'stats', '三格数据', () => {
      const labels = listOf(t('labels'))
      const vals = listOf(t('vals'))
        ;[
          [35, 130],
          [170, 127],
          [303, 129]
        ].forEach(([x, w], i) => {
          const k = ap(o, 0.5 + i * 0.1, 0.45)
          if (k <= 0) return
          rise(g, k, B.d(18), () => {
            block(g, B.x(x), B.y(620), B.d(w), B.d(115), B.d(16), 'rgba(255,255,255,0.88)')
            const cx = B.x(x + w / 2)
            inkLine(g, labels[i] ?? '', cx, B.y(655), HEI(B.k(19), pcol(o, 'labelInk', '数据名字色', '#56607A'), 500, { align: 'center', maxW: B.d(w - 16) }))
            const m = /^([\d.]+)(.*)$/.exec(vals[i] ?? '')
            const big = HEI(B.k(30), pcol(o, 'valInk', '数据字色', '#212D5B'), 700, { align: 'left' })
            const small = HEI(B.k(18), pcol(o, 'valInk', '数据字色', '#212D5B'), 600, { align: 'left' })
            const a = m ? m[1] : (vals[i] ?? '')
            const b = m ? m[2] : ''
            const wa = widest(g, [a], big)
            const wb = b ? widest(g, [b], small) + B.d(2) : 0
            line(g, a, cx - (wa + wb) / 2, B.y(694), big)
            if (b) line(g, b, cx - (wa + wb) / 2 + wa + B.d(2), B.y(698), small)
          })
        })
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 12 深色（糊房间）：左侧口播 + 右列四张错落微斜的白边图（右下白色标签）+ 白色手写两行 + 黄色心 + 黄色下划线（c12，470 × 788）
// ═══════════════════════════════════════════════════════════════════

talk({
  id: 'p45-float-tags',
  name: '主画面·右列四张悬浮标签图·手写珍藏',
  board: { W: 470, H: 788, fx: 1.25, gx: [[-1, 1], [471, 1]], gy: [[-1, 1], [789, 1]] },
  texts: [
    ['tags', '标签（用 / 分隔）', '美食/城市/日落/生活'],
    ['hand', '手写字', '记录每一个\n值得珍藏的瞬间']
  ],
  rounds: [
    ['roundBig', '人像圆角', 2.8],
    ['roundSub', '配图圆角', 2.4]
  ],
  cells: [
    bc(20, 85, 225, 490, { anim: 'none', roundKey: 'roundBig' }),
    bc(250, 92, 195, 106, { rotate: 2, roundKey: 'roundSub' }),
    bc(250, 230, 195, 118, { rotate: -2, roundKey: 'roundSub' }),
    bc(250, 365, 195, 115, { rotate: 2, roundKey: 'roundSub' }),
    bc(250, 500, 195, 112, { rotate: -2, roundKey: 'roundSub' })
  ],
  under: (o, _B, g) => {
    for (const i of [1, 2, 3, 4]) slot(o, g, i, true, 'image')
  },
  over: (o, t, g, B) => {
    // 深色糊房间（压一层深藏青）
    room(o, [0, 1, 2, 3, 4], 0.66, '#0F1A2A')
    mod(o, 'frames', '配图白边', () => [1, 2, 3, 4].forEach((i) => cellRing(o, g, i, WHITE, B.k(3), ap(o, 0.05 + i * 0.05, 0.4), 'rgba(0,0,0,0.35)', B.k(10))))
    mod(o, 'tags', '白色标签', () =>
      listOf(t('tags'))
        .slice(0, 4)
        .forEach((s, i) => {
          const k = ap(o, 0.25 + i * 0.1, 0.4)
          const [x, y] = B.p(410, [185, 320, 458, 592][i])
          pop(g, k, x, y, () => {
            block(g, x - B.d(32), y - B.d(15), B.d(64), B.d(30), B.d(10), 'rgba(255,255,255,0.95)')
            inkLine(g, s, x, y + B.d(0.5), HEI(B.k(18), pcol(o, 'tagInk', '标签字色', '#1E2440'), 700, { align: 'center', maxW: B.d(56) }))
          })
        })
    )
    const yel = pcol(o, 'yelCol', '黄色', '#F2C94C')
    mod(o, 'hand', '手写字', () => handRows(g, B, t('hand'), [[130, 645], [168, 692]], [30, 31], -8, pcol(o, 'handInk', '手写字色', WHITE), ap(o, 0.5, 0.8), { ...THIN, shadow: SHD }))
    mod(o, 'doodle', '心 + 下划线', () => {
      const k = ap(o, 0.9, 0.5)
      dHeart(g, ...B.p(312, 668), B.k(12), yel, k, false, 'hand')
      taper(g, [B.p(120, 742), B.p(210, 726), B.p(300, 690)], yel, B.d(4), k, 0.55, 0.2)
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 13 浅绿灰：左侧口播 + 右上图 + 右下「今日清单」白卡（四项勾选框）+ 底部白卡手写两行 + 心 + 绿色下划线（c13，478 × 780）
// ═══════════════════════════════════════════════════════════════════

talk({
  id: 'p45-checklist-split',
  name: '左口播右上图·今日清单·底部手写',
  board: { W: 478, H: 780, fx: 1.25, gx: [[-1, 1], [479, 1]], gy: [[-1, 1], [781, 1]] },
  texts: [
    ['title', '清单标题', '今日清单'],
    ['items', '清单（用 / 分隔）', '阅读 30 分钟/整理房间/健身 20 分钟/好好吃饭'],
    ['hand', '手写字', '小小的坚持\n会带来大大的改变']
  ],
  rounds: [
    ['roundBig', '人像圆角', 2.4],
    ['roundSub', '配图圆角', 2.4]
  ],
  cells: [bc(22, 82, 213, 463, { anim: 'none', roundKey: 'roundBig' }), bc(243, 82, 209, 165, { roundKey: 'roundSub' })],
  under: (o, _B, g) => {
    paperBg(o, '#F4F7F1', '#F4F9F2')
    slot(o, g, 1, false, 'cup')
  },
  over: (o, t, g, B) => {
    const c = o.c
    const ink = pcol(o, 'ink', '字色', '#1E2A33')
    const green = pcol(o, 'greenCol', '绿色', '#4E8A6E')
    mod(o, 'list', '今日清单', () =>
      rise(g, ap(o, 0.15, 0.5), B.d(20), () => {
        whiteCard(o, g, B, B.x(250), B.y(255), B.x(452) - B.x(250), B.d(290), 14, 1, [], 0.95, WHITE)
        dot(g, B.x(271), B.y(292), B.d(4.5), rgba(green, 0.5))
        inkLine(g, t('title'), B.x(350), B.y(292), HEI(B.k(26), ink, 800, { align: 'center', maxW: B.d(150) }))
        c.save()
        c.strokeStyle = '#DDE8DF'
        c.lineWidth = B.d(1.6)
        c.beginPath()
        c.moveTo(B.x(265), B.y(320))
        c.lineTo(B.x(435), B.y(320))
        c.stroke()
        c.restore()
        listOf(t('items'))
          .slice(0, 4)
          .forEach((s, i) => {
            const y = B.y(353 + 50 * i)
            block(g, B.x(278) - B.d(9), y - B.d(9), B.d(18), B.d(18), B.d(3), 'rgba(0,0,0,0)', green, B.d(2))
            tick(g, B.x(279), y - B.d(1), B.d(6.5), green, B.d(2.4))
            line(g, s, B.x(305), y, HEI(B.k(20), pcol(o, 'itemInk', '清单字色', '#3A4048'), 500, { align: 'left', maxW: B.d(140) }))
          })
      })
    )
    mod(o, 'note', '底部手写白卡', () => {
      const k = ap(o, 0.5, 0.8)
      if (k <= 0) return
      rise(g, clamp(k * 2, 0, 1), B.d(16), () => whiteCard(o, g, B, B.x(22), B.y(552), B.x(452) - B.x(22), B.d(110), 14, 1, [], 0.92, WHITE))
      const navy = pcol(o, 'handInk', '手写字色', NAVY)
      handRows(g, B, t('hand'), [[112, 606], [185, 638]], 29, -6, navy, clamp(k * 1.5 - 0.3, 0, 1), THIN)
      const k2 = clamp(k * 2 - 1, 0, 1)
      dHeart(g, ...B.p(315, 625), B.k(11), navy, k2, false, 'hand')
      taper(g, [B.p(155, 686), B.p(225, 670), B.p(290, 652)], green, B.d(3.4), k2, 0.5, 0.25)
      if (k2 > 0) dot(g, B.x(155), B.y(686), B.d(2.6), green)
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 14 整屏风景（素材）+ 白色手写大标题 + 副标题 + 左下圆形小头像（口播）+ 白色气泡两行 + 白色小箭头（c14，464 × 780）
// ═══════════════════════════════════════════════════════════════════

talk({
  id: 'p45-big-title-avatar',
  name: '整屏风景·大字标题·小头像气泡',
  board: { W: 464, H: 780, fx: 1.25, gx: [[-1, 1], [465, 1]], gy: [[-1, 1], [781, 1]] },
  texts: [
    ['title', '大标题', '去看更大的世界'],
    ['sub', '副标题', '而不是被困在一个小小的圈子里'],
    ['bubble', '气泡', '与其羡慕\n不如出发']
  ],
  // 圆头像 = 主画面；整屏风景 = 第二路素材
  cells: [bcircle(78, 561, 86, face()), bc(0, 0, 464, 780, {}, 'xy', 'lrtb')],
  under: (o, _B, g) => slot(o, g, 1, false, 'mountain'),
  over: (o, t, g, B) => {
    const c = o.c
    const ink = pcol(o, 'handInk', '标题字色', WHITE)
    // 大标题是粗记号笔，副标题细笔
    mod(o, 'title', '大标题', () => handRows(g, B, t('title'), [[240, 198]], 58, -8, ink, ap(o, 0, 0.8), { bold: 0.04, weight: 400, shadow: SHD }))
    mod(o, 'sub', '副标题', () => handRows(g, B, t('sub'), [[246, 268]], 28, -8, ink, ap(o, 0.4, 0.8), { ...THIN, shadow: SHD }))
    mod(o, 'avatar', '头像圈', () => cellRing(o, g, 0, WHITE, B.k(4), ap(o, 0.3, 0.4), 'rgba(0,0,0,0.25)', B.k(8)))
    mod(o, 'bubble', '气泡', () =>
      slideIn(g, ap(o, 0.4, 0.5), -B.d(20), () => {
        c.save()
        c.shadowColor = 'rgba(0,0,0,0.18)'
        c.shadowBlur = B.d(10)
        block(g, B.x(115), B.y(528), B.d(160), B.d(97), B.d(34), rgba(pcol(o, 'bubbleCol', '气泡颜色', '#F8F8FB'), 0.94))
        c.restore()
        rowsText(g, rowsOf(t('bubble'), 2), B.x(140), B.y(563), B.d(35), HEI(B.k(21), pcol(o, 'bubbleInk', '气泡字色', '#2A3355'), 600, { align: 'left', maxW: B.d(120) }))
        tick(g, B.x(254), B.y(600), B.d(8), pcol(o, 'tickCol', '小勾颜色', '#7F9BD8'), B.d(2.8))
      })
    )
    mod(o, 'arrow', '小箭头', () => handArrow(g, [B.p(285, 633), B.p(301, 628), B.p(318, 612)], ink, B.d(2.4), ap(o, 0.8, 0.4)))
  }
})

// ═══════════════════════════════════════════════════════════════════
// 15 浅蓝：左上斜切口播（右边斜切）+ 右下斜切素材（左边平行斜切）+ 右上蓝色手写「明天 / 会更好」+ 太阳 + 小闪光（c15，468 × 780）
// ═══════════════════════════════════════════════════════════════════

talk({
  id: 'p45-slant-mask',
  name: '斜切人像·斜切素材·手写明天会更好',
  board: { W: 468, H: 780, fx: 1.25, gx: [[-1, 1], [469, 1]], gy: [[-1, 1], [781, 1]] },
  texts: [['hand', '手写字', '明天\n会更好']],
  rounds: [['roundSub', '斜切圆角', 2.4]],
  cells: [
    // 两条斜边平行、中间留一道白缝
    bpoly(
      [
        [22, 87],
        [262, 87],
        [84, 553],
        [22, 553]
      ],
      { anim: 'none', roundKey: 'roundSub', roundPoly: true }
    ),
    bpoly(
      [
        [172, 355],
        [444, 251],
        [444, 728],
        [45, 728]
      ],
      { roundKey: 'roundSub', roundPoly: true }
    )
  ],
  under: (o, _B, g) => {
    paperBg(o, '#E9F4FD', '#EAF5FD')
    slot(o, g, 1, false, 'home')
  },
  over: (o, t, g, B) => {
    const c = o.c
    const ink = pcol(o, 'ink', '字色', '#2E4FB8')
    mod(o, 'hand', '手写字', () => handRows(g, B, t('hand'), [[308, 162], [340, 214]], [40, 38], -10, ink, ap(o, 0.2, 0.8), THIN))
    mod(o, 'sun', '太阳', () =>
      pop(g, ap(o, 0.6, 0.4), B.x(400), B.y(112), () => {
        const [x, y] = B.p(400, 112)
        c.save()
        c.strokeStyle = ink
        c.lineWidth = B.d(2.4)
        c.lineCap = 'round'
        c.beginPath()
        c.arc(x, y, B.d(9), 0, TAU)
        for (let j = 0; j < 8; j += 1) {
          const a = (j * Math.PI) / 4
          c.moveTo(x + Math.cos(a) * B.d(14), y + Math.sin(a) * B.d(14))
          c.lineTo(x + Math.cos(a) * B.d(20), y + Math.sin(a) * B.d(20))
        }
        c.stroke()
        c.restore()
      })
    )
    mod(o, 'flicks', '小闪光', () => {
      const k = ap(o, 0.8, 0.4)
      flick(g, B.x(356), B.y(140), B.d(8), -45, ink, B.d(2), k)
      penPath(g, [B.p(424, 166), B.p(430, 175), B.p(436, 166)], ink, k, B.d(2))
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 16 糊房间：白色手绘框人像（双线框）+ 白色手写两行 + 卷线箭头 + 底部播放键 + 进度条 + 时间（c16，470 × 780）
// ═══════════════════════════════════════════════════════════════════

talk({
  id: 'p45-frame-progress',
  name: '框线遮罩人像·手写一直在路上·进度条',
  // 横屏 / 方屏：横向拉开到 1.6 倍，框线人像跟着变宽、进度条拉长；手写两行 + 卷线箭头整组走
  board: { W: 470, H: 780, fx: 1.25, gx: [[-1, 1], [471, 1]], gy: [[-1, 1], [781, 1]], wide: { fx: 1.6 } },
  texts: [
    ['hand', '手写字', '一直在路上\n从未停止'],
    ['time', '时间', '00:32']
  ],
  rounds: [['roundBig', '框圆角', 4.4]],
  cells: [{ ...bc(40, 105, 385, 380, face({ roundKey: 'roundBig' })), wide: { stretch: 'x' } }],
  over: (o, t, g, B) => {
    const c = o.c
    room(o, [0], 0.35)
    const ink = pcol(o, 'handInk', '手写字色', WHITE)
    mod(o, 'frame', '手绘框', () => {
      const k = ap(o, 0, 0.5)
      cellRing(o, g, 0, ink, B.k(4.5), k, 'rgba(0,0,0,0.25)', B.k(8))
      cellRing(o, g, 0, rgba(ink, 0.45), B.k(1.4), k, '', 0, B.d(5))
    })
    // 手写两行 + 小闪光 + 卷线箭头一整组（锚在第一行 x 177）
    const H = grp(B, 177)
    mod(o, 'hand', '手写字', () => handPx(g, t('hand'), [H(177, 538), H(200, 579)], [B.k(31), B.k(30)], -8, ink, ap(o, 0.3, 0.8), { ...THIN, shadow: SHD }))
    mod(o, 'arrow', '卷线箭头', () => {
      const k = ap(o, 0.8, 0.6)
      flick(g, ...H(282, 546), B.d(8), -60, ink, B.d(2), k)
      taper(g, [H(150, 625), H(250, 610), H(312, 590)], ink, B.d(3), k, 0.6, 0.3)
      handArrow(g, [H(312, 590), H(322, 578), H(312, 575), H(318, 588), H(346, 568), H(375, 546)], ink, B.d(2.4), clamp(k * 2 - 1, 0, 1))
    })
    mod(o, 'player', '播放进度', () => {
      const k = ap(o, 0.5, 0.5)
      if (k <= 0) return
      const y = B.y(667)
      c.save()
      c.globalAlpha *= clamp(k * 1.5, 0, 1)
      playTri(g, B.x(57), y, B.d(11), ink)
      c.lineCap = 'round'
      c.lineWidth = B.d(4)
      c.strokeStyle = 'rgba(255,255,255,0.32)'
      c.beginPath()
      c.moveTo(B.x(90), y)
      c.lineTo(B.x(365), y)
      c.stroke()
      c.strokeStyle = ink
      c.lineWidth = B.d(5)
      c.beginPath()
      c.moveTo(B.x(90), y)
      c.lineTo(B.x(90) + (B.x(200) - B.x(90)) * k, y)
      c.stroke()
      c.restore()
      line(g, t('time'), B.x(382), y + B.d(0.5), HEI(B.k(19), ink, 500, { align: 'left' }), k)
    })
  }
})
