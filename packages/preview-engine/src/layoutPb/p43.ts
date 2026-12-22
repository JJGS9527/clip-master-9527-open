/**
 * 排版 · 口播出镜 P43（「排版参考1/排版2/短视频口播模板布局合集-3.png」：12 款口播布局，暖色书房 + 蓝白卡片 / 深色半透明条）。
 * 图集每格上面的「1. 头像框 + 文字字幕」编号标题和下一行说明是图集自己的，不画。
 *
 * 版面：每格放大 2 倍（_tmp_pb/p43/cNN.png，kb/boxes.json 量的框），量法见 talkKit.ts。
 * 这 12 张都比 9:16 瘦：版面高 = 画面高，横向按 fx 拉开位置（字号不变）铺满 9:16。
 * 横屏 / 方屏：整屏口播的几款让贴边的元件贴画面边（REC / 时间贴左右上角，要点面板贴右边），白卡 / 深色条留在画面正中；
 * 左右 / 上下分屏的几款收成居中一栏（缝放在版面边外一点，格子不往两边多伸），格子之间的白缝照画，两边铺糊房间。
 * 左右分屏里的竖条人像格不加 face（face 格按格高推近，格子一高就推得太近）。
 */
import { TAU, clamp, rgba } from '../stickerPack/kit'
import { type Pt, brushBlock, dArrow, dHeart, dSmile, line } from './els'
import { HEI, type BM, type G, type Glyph, type O, ap, bc, bcircle, burst, cellBox, cellRing, fillIco, glyph, host, listOf, mod, outside, pcol, pop, rise, slideIn, slot, talk } from './talkKit'
import { block, bulbSolid, darkFill, dot, face, fxOf, handRows, hostUnder, inkLine, loopTail, numDot, penPath, playTri, room, rowsText, tilt, whiteCard, widest } from './talk6'

/** 字：深藏青 */
const NAVY = '#13305C'
const WHITE = '#FFFFFF'
/** 白卡：带一点蓝的白、几乎不透明 */
const CARD = '#F2F7FE'
const CARD_A = 0.96
/** 蓝（小签 / 编号圆 / 引号）、柠檬黄（笔刷 / 编号圆）、红（REC / 关注按钮） */
const BLUE = '#4A92FB'
const YEL = '#FAE25A'
const RED = '#FB4A6C'
/** 压在画面上的白字落影 */
const SHD = 'rgba(0,0,0,0.45)'

/** 文案按行拆（最多 n 行） */
const rowsOf = (s: string, n = 3): string[] => s.split('\n').map((x) => x.trim()).filter(Boolean).slice(0, n)

/** 版面里格子之外铺白底（格子之间的白缝 / 白边）；横屏 / 方屏版面外面仍是糊房间 */
function mat(o: O, g: G, B: BM, W: number, keep: number[]): void {
  mod(o, 'mat', '白缝', () => outside(o, keep, () => block(g, B.x(0), 0, B.x(W) - B.x(0), o.h, 0, pcol(o, 'matCol', '白缝颜色', '#F3F8FD'))))
}

/** 左上 → 右下的渐变圆（图标底） */
function gradDot(g: G, x: number, y: number, R: number, c0: string, c1: string): void {
  const gr = g.c.createLinearGradient(x - R, y - R, x + R, y + R)
  gr.addColorStop(0, c0)
  gr.addColorStop(1, c1)
  dot(g, x, y, R, gr)
}

/** 小圆头像的圈：白圈 + 左下一段蓝弧（第 i 格） */
function avatarRing(o: O, g: G, B: BM, i: number, k: number): void {
  cellRing(o, g, i, pcol(o, 'ringCol', '头像圈颜色', WHITE), B.k(4), k, 'rgba(0,0,0,0.15)', B.k(6))
  const box = cellBox(o, i)
  if (!box || k <= 0) return
  const [x, y, w, h] = box
  const c = g.c
  c.save()
  c.globalAlpha *= clamp(k * 1.5, 0, 1)
  c.strokeStyle = pcol(o, 'arcCol', '头像蓝弧颜色', '#5B92EF')
  c.lineWidth = B.d(4)
  c.lineCap = 'round'
  c.beginPath()
  c.arc(x + w / 2, y + h / 2, w / 2 + B.d(2), Math.PI * 0.3, Math.PI * 1.15)
  c.stroke()
  c.restore()
}

// ═══════════════════════════════════════════════════════════════════
// 01 整屏口播 + 左上 REC / 右上时间 + 头部外大圆环（白圈 + 右侧蓝色进度弧）+ 蓝签「今天聊聊」+ 白卡两行 + 左下进度点线（c01，466 × 896）
// ═══════════════════════════════════════════════════════════════════

talk({
  id: 'p43-ring-rec-caption',
  name: '整屏口播·头部圆环·REC 与时间·蓝签白卡字幕',
  // 横屏 / 方屏：空余插在 REC 右边、时间左边（REC / 时间贴左右上角）；圆环、白卡按版面中线落位（在画面正中、不被拉宽）
  board: { W: 466, H: 896, fx: 1.25, gx: [[120, 1], [350, 1]] },
  texts: [
    ['rec', '录制标', 'REC'],
    ['time', '时间', '00:32'],
    ['tag', '蓝色小签', '今天聊聊'],
    ['sub', '白卡字幕', '如何在忙碌的生活中\n找到属于自己的节奏']
  ],
  cells: [host()],
  over: (o, t, g, B) => {
    const c = o.c
    // 中间这几样跟着版面中线 233 落位（缝在 120 / 350，跨缝的元件直接用 B.x 会被拉宽）
    const f = fxOf(B, 0, 100)
    const ax = (v: number): number => B.x(233) + B.d(v - 233) * f
    mod(o, 'rec', '录制标', () => {
      const k = ap(o, 0, 0.4)
      if (k <= 0) return
      c.save()
      c.globalAlpha *= clamp(k * 1.5, 0, 1)
      c.save()
      // 红点慢闪
      c.globalAlpha *= o.thumb ? 1 : 0.55 + 0.45 * Math.abs(Math.cos(o.t * Math.PI * 0.8))
      dot(g, B.x(37), B.y(44), B.d(11), pcol(o, 'recCol', '红点颜色', '#FD394F'))
      c.restore()
      line(g, t('rec'), B.x(62), B.y(44), HEI(B.k(27), pcol(o, 'recInk', '字色', WHITE), 500, { align: 'left', shadow: SHD }))
      c.restore()
    })
    mod(o, 'time', '时间', () => line(g, t('time'), B.x(442), B.y(44), HEI(B.k(25), pcol(o, 'timeInk', '时间字色', WHITE), 500, { align: 'right', shadow: SHD }), ap(o, 0.05, 0.4)))
    mod(o, 'ring', '头部圆环', () => {
      const k = ap(o, 0, 0.9)
      if (k <= 0) return
      const cx = B.x(234)
      const cy = B.y(327)
      const R = B.d(214)
      const rad = (d: number): number => (d * Math.PI) / 180
      c.save()
      c.globalAlpha *= clamp(k * 2, 0, 1)
      // 白圈：右上 -73°..0° 断开（那段换成外移的淡蓝宽边 + 一小段空当），从 3 点钟顺时针画到 -73°
      c.save()
      c.shadowColor = 'rgba(0,0,0,0.18)'
      c.shadowBlur = B.d(8)
      c.strokeStyle = pcol(o, 'ringCol', '白圈颜色', WHITE)
      c.lineWidth = B.d(10)
      c.beginPath()
      c.arc(cx, cy, R, 0, rad(287 * clamp(k * 1.4, 0, 1)))
      c.stroke()
      c.restore()
      const k2 = clamp(k * 1.5 - 0.5, 0, 1)
      if (k2 > 0) {
        // 淡蓝宽边和蓝弧的圆心比白圈偏左上一点（蓝弧在顶上压着白圈中间、到右边贴着白圈里沿）
        const ox = cx - B.d(6.3)
        const oy = cy - B.d(2.7)
        // 蓝弧外侧一道半透明白边（白圈断开那段露出来，到右边补上蓝弧和白圈之间的缝）
        c.save()
        c.strokeStyle = 'rgba(255,255,255,0.7)'
        c.lineWidth = B.d(6)
        c.lineCap = 'round'
        c.beginPath()
        c.arc(ox, oy, B.d(212.8), rad(-72), rad(-72 + 144 * k2))
        c.stroke()
        c.restore()
        c.strokeStyle = rgba(pcol(o, 'glowCol', '淡蓝宽边颜色', '#D2E2FB'), 0.94)
        c.lineWidth = B.d(12)
        c.beginPath()
        c.arc(ox, oy, B.d(219.4), rad(-71), rad(-71 + 55 * k2))
        c.stroke()
        // 蓝色进度弧
        c.strokeStyle = pcol(o, 'arcCol', '进度弧颜色', '#4B9BFA')
        c.lineWidth = B.d(6)
        c.lineCap = 'round'
        c.beginPath()
        c.arc(ox, oy, B.d(210.8), rad(-72), rad(-72 + 144 * k2))
        c.stroke()
      }
      c.restore()
    })
    mod(o, 'card', '蓝签 + 白卡字幕', () =>
      rise(g, ap(o, 0.15, 0.5), B.d(20), () => {
        const x0 = ax(27)
        const w = B.d(413) * f
        whiteCard(o, g, B, x0, B.y(676), w, B.d(139), 22, 1, [], CARD_A, CARD)
        rowsText(g, rowsOf(t('sub'), 2), ax(60), B.y(723.5), B.d(49.5), HEI(B.k(33), pcol(o, 'subInk', '字幕字色', NAVY), 500, { align: 'left', maxW: w - B.d(60) }))
        // 蓝色小签压在白卡左上角
        const s = t('tag')
        if (!s) return
        const ts = HEI(B.k(28), pcol(o, 'tagInk', '小签字色', WHITE), 500, { align: 'left', maxW: B.d(300) })
        block(g, ax(30), B.y(623), widest(g, [s], ts) + B.d(62), B.d(60), B.d(22), pcol(o, 'tagCol', '小签颜色', BLUE))
        line(g, s, ax(30) + B.d(31), B.y(653), ts)
      })
    )
    mod(o, 'prog', '进度点线', () => {
      const k = ap(o, 0.45, 0.5)
      if (k <= 0) return
      const y = B.y(851)
      const col = pcol(o, 'progCol', '进度颜色', WHITE)
      c.save()
      c.globalAlpha *= clamp(k * 1.5, 0, 1)
      dot(g, ax(37), y, B.d(8), col)
      c.lineCap = 'round'
      c.lineWidth = B.d(6)
      c.strokeStyle = col
      c.beginPath()
      c.moveTo(ax(60), y)
      c.lineTo(ax(60) + (ax(136) - ax(60)) * clamp(k * 1.3, 0, 1), y)
      c.stroke()
      c.restore()
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 02 整屏口播 + 右侧白色竖面板（蓝色顶签「本期重点」、三项蓝圆编号 + 细分隔线）+ 左下深色半透明两行字幕（c02，454 × 896）
// ═══════════════════════════════════════════════════════════════════

talk({
  id: 'p43-side-points-panel',
  name: '整屏口播·右侧要点面板·左下深色字幕',
  // 横屏 / 方屏：空余插在面板左边（面板贴右边、字幕贴左下）
  board: { W: 454, H: 896, fx: 1.25, gx: [[268, 1]] },
  texts: [
    ['tag', '顶签', '本期重点'],
    ['items', '三项（用 / 分隔）', '明确目标/制定计划/持续行动'],
    ['sub', '字幕', '今天分享3个\n提升效率的小方法']
  ],
  cells: [host()],
  over: (o, t, g, B) => {
    const blue = pcol(o, 'blueCol', '蓝色', BLUE)
    mod(o, 'sub', '左下字幕', () => {
      const rows = rowsOf(t('sub'))
      if (!rows.length) return
      const ts = HEI(B.k(30), pcol(o, 'subInk', '字幕字色', WHITE), 500, { align: 'left', maxW: B.d(380) })
      const w = widest(g, rows, ts) + B.d(44)
      const h = B.d(70 + 48 * (rows.length - 1))
      const x0 = B.x(28)
      const y0 = B.y(848) - h
      rise(g, ap(o, 0.1, 0.5), B.d(18), () => {
        block(g, x0, y0, w, h, B.d(20), darkFill(o, 0.82, '#373B42'))
        rowsText(g, rows, x0 + B.d(22), y0 + B.d(35), B.d(48), ts)
      })
    })
    mod(o, 'panel', '右侧要点面板', () =>
      slideIn(g, ap(o, 0, 0.5), B.d(40), () => {
        const x0 = B.x(276)
        const x1 = B.x(441)
        // 蓝色顶签（下半截压在白面板后面）
        block(g, B.x(274), B.y(80), B.x(438) - B.x(274), B.d(100), B.d(18), blue)
        inkLine(g, t('tag'), (B.x(274) + B.x(438)) / 2, B.y(118), HEI(B.k(27), pcol(o, 'tagInk', '顶签字色', WHITE), 700, { align: 'center', maxW: B.d(150) }))
        whiteCard(o, g, B, x0, B.y(155), x1 - x0, B.y(806) - B.y(155), 16, 1, [], CARD_A, CARD)
        const c = o.c
        c.save()
        c.strokeStyle = pcol(o, 'lineCol', '分隔线颜色', '#DCE7F8')
        c.lineWidth = B.d(2)
        for (const y of [370, 584.5]) {
          c.beginPath()
          c.moveTo(x0 + B.d(10), B.y(y))
          c.lineTo(x1 - B.d(10), B.y(y))
          c.stroke()
        }
        c.restore()
      })
    )
    mod(o, 'items', '三项', () => {
      const ink = pcol(o, 'itemInk', '项目字色', NAVY)
      listOf(t('items'))
        .slice(0, 3)
        .forEach((s, i) => {
          const y = 233.5 + 214.5 * i
          const k = ap(o, 0.3 + i * 0.12, 0.45)
          pop(g, k, B.x(331), B.y(y), () => numDot(g, B, `${i + 1}`, B.x(331), B.y(y), B.d(29), blue, WHITE, 36))
          line(g, s, B.x(304), B.y(y + 70.5), HEI(B.k(27), ink, 600, { align: 'left', maxW: B.d(128) }), k)
        })
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 03 上方口播 + 下方配图（白缝隔开；底部深色圆角条：蓝圈播放键 + 地点）+ 右上白色手写三行 + 白色弯双箭头（c03，440 × 896）
// ═══════════════════════════════════════════════════════════════════

talk({
  id: 'p43-top-bottom-travel',
  name: '上方口播·下方配图·手写感悟·播放地点条',
  // 横屏 / 方屏收成居中一栏，两边糊房间（缝放在版面边外一点：人像格和配图一样宽）
  board: { W: 440, H: 896, fx: 1.25, gx: [[-1, 1], [441, 1]] },
  texts: [
    ['hand', '手写字', '旅行\n不只是看风景\n更是看自己'],
    ['pin', '地点', '意大利·五渔村']
  ],
  rounds: [['roundSub', '配图圆角', 2.8]],
  // 图集每格外圈那道白框是图集的，不算：两格都贴版面左右边，中间留 6 的白缝
  cells: [bc(0, 0, 440, 497, face(), 'x', 't'), bc(0, 503, 440, 393, { roundKey: 'roundSub' }, 'x')],
  under: (o, _B, g) => slot(o, g, 1, false, 'waves'),
  over: (o, t, g, B) => {
    room(o, [0, 1])
    mat(o, g, B, 440, [0, 1])
    mod(o, 'hand', '手写字', () => handRows(g, B, t('hand'), [[331, 81.5], [354, 118], [354, 159]], 22, -11, pcol(o, 'handInk', '手写字色', WHITE), ap(o, 0.3, 0.8), { shadow: SHD }))
    mod(o, 'arrow', '弯双箭头', () => {
      const [x0, y0] = B.p(334, 268)
      const [x1, y1] = B.p(376, 198)
      dArrow(g, x0, y0, x1, y1, pcol(o, 'arrowCol', '箭头颜色', WHITE), ap(o, 0.9, 0.5), 0.32, B.k(3.4), true)
    })
    mod(o, 'pin', '播放地点条', () =>
      slideIn(g, ap(o, 0.4, 0.5), -B.d(24), () => {
        const s = t('pin')
        if (!s) return
        const ink = pcol(o, 'pinInk', '地点字色', WHITE)
        const ts = HEI(B.k(29), ink, 700, { align: 'left', maxW: B.d(300) })
        const x0 = B.x(31)
        const yc = B.y(805)
        block(g, x0, yc - B.d(42.5), B.d(120) + widest(g, [s], ts), B.d(85), B.d(20), darkFill(o, 0.82, '#0A1E2E'), 'rgba(255,255,255,0.14)', B.d(1.5))
        dot(g, x0 + B.d(39), yc, B.d(30), 'rgba(0,0,0,0.25)', pcol(o, 'playRing', '播放圈颜色', '#6F9BD8'), B.d(3))
        playTri(g, x0 + B.d(41.5), yc, B.d(16), ink)
        line(g, s, x0 + B.d(88), yc + B.d(1), ts)
      })
    )
  }
})

// ═══════════════════════════════════════════════════════════════════
// 04 左侧竖条口播 + 右列三张配图（白缝）+ 底部白卡（圆头像 + 两行）（c04，406 × 896）
// ═══════════════════════════════════════════════════════════════════

talk({
  id: 'p43-side-column-avatar',
  name: '左右对比·左口播右三图·底部头像白卡',
  // 横屏 / 方屏：人像条中间（白卡文字右边）插一份、右列配图中间插一份（两块都跟着变宽，白缝不变），剩下的左右各一份，两边糊房间；
  // 底部白卡跟着变宽，圆头像和文字贴在白卡左边不动
  board: { W: 406, H: 896, fx: 1.25, gx: [[-1, 1], [407, 1]], wide: { gx: [[-1, 1], [180, 1.4], [324, 1], [407, 1]] } },
  texts: [['msg', '白卡文字', '生活不止眼前的苟且\n还有诗和远方']],
  rounds: [['roundSub', '配图圆角', 3]],
  cells: [
    // 竖条人像不加 face（按格高推近会推得太近）；头像格压在人像上 → 挖洞
    { ...bc(0, 0, 236, 896, { anim: 'none' }, 'x'), front: [4] },
    // 右列贴版面上边 / 右边（图集外圈白框不算）
    bc(242, 0, 164, 262, { roundKey: 'roundSub' }, 'x'),
    bc(242, 270, 164, 224, { roundKey: 'roundSub' }, 'x'),
    bc(242, 502, 164, 202, { roundKey: 'roundSub' }, 'x'),
    bcircle(69, 765, 82, {})
  ],
  under: (o, _B, g) => {
    const icons: Glyph[] = ['peaks', 'car', 'cup', 'user']
    icons.forEach((ic, j) => slot(o, g, j + 1, false, ic))
  },
  over: (o, t, g, B) => {
    room(o, [0, 1, 2, 3, 4])
    mat(o, g, B, 406, [0, 1, 2, 3, 4])
    mod(o, 'card', '头像白卡', () =>
      rise(g, ap(o, 0.15, 0.5), B.d(20), () => {
        whiteCard(o, g, B, B.x(20), B.y(704), B.x(388) - B.x(20), B.d(154), 22, 1, [4], CARD_A, CARD)
        rowsText(g, rowsOf(t('msg'), 2), B.x(128), B.y(759.5), B.d(46), HEI(B.k(27), pcol(o, 'msgInk', '白卡字色', NAVY), 500, { align: 'left', maxW: B.x(378) - B.x(128) }))
      })
    )
    mod(o, 'ring', '头像圈', () => cellRing(o, g, 4, pcol(o, 'ringCol', '头像圈颜色', WHITE), B.k(3), ap(o, 0.15, 0.5), 'rgba(0,0,0,0.12)', B.k(6)))
  }
})

// ═══════════════════════════════════════════════════════════════════
// 05 左侧口播（约 3/5 宽）+ 右列三张配图（白缝）+ 底部白卡（蓝色引号、两行、右侧蓝色定位针 + 淡蓝落影）（c05，466 × 908）
// ═══════════════════════════════════════════════════════════════════

talk({
  id: 'p43-multi-quote-pin',
  name: '多画面并列·左口播右三图·引号白卡定位针',
  // 横屏 / 方屏收成居中一栏，两边糊房间
  board: { W: 466, H: 908, fx: 1.25, gx: [[-1, 1], [467, 1]] },
  texts: [['msg', '白卡文字', '不同的城市\n有不同的故事']],
  rounds: [['roundSub', '配图圆角', 2.6]],
  cells: [
    bc(0, 0, 276, 908, { anim: 'none' }, 'x'),
    // 右列贴版面上边 / 右边（图集外圈白框不算）
    bc(282, 0, 184, 243, { roundKey: 'roundSub' }, 'x'),
    bc(282, 250, 184, 230, { roundKey: 'roundSub' }, 'x'),
    bc(282, 487, 184, 185, { roundKey: 'roundSub' }, 'x')
  ],
  under: (o, _B, g) => {
    const icons: Glyph[] = ['waves', 'image', 'bowl']
    icons.forEach((ic, j) => slot(o, g, j + 1, false, ic))
  },
  over: (o, t, g, B) => {
    room(o, [0, 1, 2, 3])
    mat(o, g, B, 466, [0, 1, 2, 3])
    const blue = pcol(o, 'blueCol', '蓝色', '#4789FE')
    mod(o, 'card', '引号白卡', () =>
      rise(g, ap(o, 0.15, 0.5), B.d(20), () => {
        whiteCard(o, g, B, B.x(14), B.y(669), B.x(454) - B.x(14), B.d(203), 26, 1, [], CARD_A, CARD)
        // 引号「“」= 「”」转半圈
        tilt(g, B.x(60), B.y(707), 180, () => glyph(g, 'quoteMark', 0, 0, B.k(24), blue, { fill: true }))
        rowsText(g, rowsOf(t('msg'), 2), B.x(65), B.y(750), B.d(50.5), HEI(B.k(33.5), pcol(o, 'msgInk', '白卡字色', NAVY), 500, { align: 'left', maxW: B.d(290) }))
      })
    )
    mod(o, 'pin', '定位针', () => {
      const [x, y] = B.p(398, 800)
      pop(g, ap(o, 0.5, 0.45), x, y, () => {
        const c = o.c
        c.save()
        c.fillStyle = rgba(pcol(o, 'pinShadow', '落影颜色', '#C4DCFF'), 0.9)
        c.beginPath()
        c.ellipse(x, y + B.d(29), B.d(22), B.d(7), 0, 0, TAU)
        c.fill()
        c.restore()
        fillIco(g, 'pin', x, y, B.k(19), blue)
      })
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 06 左右分屏：左口播、右素材（白色细竖缝）+ 右上白色手写两行 + 白弯箭头 + 底部磨砂白底上的白卡（蓝色渐变圆图标 + 两行）（c06，460 × 908）
// ═══════════════════════════════════════════════════════════════════

talk({
  id: 'p43-split-desk-hand',
  name: '左右分屏·手写标题·底部图标白卡',
  // 横屏 / 方屏收成居中一栏，两边糊房间
  board: { W: 460, H: 908, fx: 1.25, gx: [[-1, 1], [461, 1]] },
  texts: [
    ['hand', '手写字', '高效工作\n从整理桌面开始'],
    ['msg', '白卡文字', '小改变\n带来大效率']
  ],
  cells: [bc(0, 0, 245, 908, { anim: 'none' }, 'x'), bc(248, 0, 212, 908, {}, 'x')],
  under: (o, _B, g) => slot(o, g, 1, false, 'laptop'),
  over: (o, t, g, B) => {
    room(o, [0, 1])
    mat(o, g, B, 460, [0, 1])
    mod(o, 'hand', '手写字', () => handRows(g, B, t('hand'), [[324, 86], [355.5, 122.5]], 24.5, -10, pcol(o, 'handInk', '手写字色', WHITE), ap(o, 0.3, 0.8), { shadow: SHD }))
    mod(o, 'arrow', '白弯箭头', () => {
      const [x0, y0] = B.p(318, 212)
      const [x1, y1] = B.p(383, 163)
      dArrow(g, x0, y0, x1, y1, pcol(o, 'arrowCol', '箭头颜色', WHITE), ap(o, 0.9, 0.5), 0.25, B.k(3.4))
    })
    mod(o, 'band', '底部磨砂白底', () =>
      rise(g, ap(o, 0, 0.5), B.d(24), () => block(g, B.x(0), B.y(674), B.x(460) - B.x(0), o.h - B.y(674) + B.d(30), 0, rgba(pcol(o, 'bandCol', '磨砂底颜色', '#E2E8F3'), 0.9)))
    )
    mod(o, 'card', '图标白卡', () =>
      rise(g, ap(o, 0.15, 0.5), B.d(20), () => {
        whiteCard(o, g, B, B.x(22), B.y(698), B.x(438) - B.x(22), B.d(174), 24, 1, [], CARD_A, CARD)
        const [x, y] = B.p(100, 765)
        gradDot(g, x, y, B.d(32), pcol(o, 'iconCol', '图标底色', '#86A3FD'), '#3A7FF8')
        fillIco(g, 'heart', x, y + B.d(1), B.k(15), WHITE)
        rowsText(g, rowsOf(t('msg'), 2), B.x(159), B.y(748.5), B.d(46.5), HEI(B.k(29), pcol(o, 'msgInk', '白卡字色', NAVY), 500, { align: 'left', maxW: B.x(420) - B.x(159) }))
      })
    )
  }
})

// ═══════════════════════════════════════════════════════════════════
// 07 整屏口播 + 黄色斜笔刷「一定要记住！」+ 右上放射短线（黄 / 黑）+ 三条深色半透明圆角条（黄圆数字 + 白字）（c07，432 × 908）
// ═══════════════════════════════════════════════════════════════════

talk({
  id: 'p43-brush-remember',
  name: '整屏口播·黄笔刷强调·三条编号深色条',
  board: { W: 432, H: 908, fx: 1.25 },
  texts: [
    ['key', '笔刷字', '一定要记住！'],
    ['list', '三条（用 / 分隔）', '先思考再行动/保持长期主义/让努力看得见']
  ],
  cells: [host()],
  over: (o, t, g, B) => {
    const c = o.c
    const yel = pcol(o, 'yCol', '黄色', YEL)
    const dark = '#0B0C1E'
    mod(o, 'key', '黄笔刷', () => {
      const k = ap(o, 0.1, 0.6)
      if (k <= 0) return
      const [cx, cy] = B.p(210, 461)
      // 笔刷跟着版面横向拉开（参考里几乎横贯整屏），字号不变；取版面里面一段量（默认缝在版面左右边上，量到边上会把缝算进去）
      const f = fxOf(B, 32, 399)
      tilt(g, cx, cy, -9, () => {
        c.save()
        c.globalAlpha *= clamp(k * 1.5, 0, 1)
        brushBlock(g, -B.d(190) * f, -B.d(38), B.d(380) * f * clamp(k * 1.3, 0, 1), B.d(76), yel, 1, 7)
        inkLine(g, t('key'), 0, B.d(1), HEI(B.k(50), pcol(o, 'keyInk', '笔刷字色', '#14182A'), 900, { align: 'center', maxW: B.d(330) * f }), clamp(k * 1.6 - 0.3, 0, 1))
        c.restore()
      })
      burst(
        g,
        ...B.p(360, 422),
        [
          [-87, B.d(27), B.d(54)],
          [-62, B.d(30), B.d(56)],
          [-24, B.d(34), B.d(49)]
        ],
        [yel, dark, dark],
        B.d(5),
        clamp(k * 1.5 - 0.5, 0, 1)
      )
    })
    mod(o, 'list', '三条编号', () => {
      const ink = pcol(o, 'listInk', '条目字色', WHITE)
      listOf(t('list'))
        .slice(0, 4)
        .forEach((s, i) => {
          const y = 587 + 95 * i
          slideIn(g, ap(o, 0.4 + i * 0.12, 0.45), -B.d(24), () => {
            block(g, B.x(32), B.y(y) - B.d(46), B.x(399) - B.x(32), B.d(92), B.d(24), darkFill(o, 0.8, '#262E38'), 'rgba(255,255,255,0.13)', B.d(1.5))
            dot(g, B.x(75), B.y(y), B.d(29.5), 'rgba(0,0,0,0)', 'rgba(10,12,30,0.55)', B.d(2))
            numDot(g, B, `${i + 1}`, B.x(75), B.y(y), B.d(28.5), yel, dark, 34)
            line(g, s, B.x(127), B.y(y), HEI(B.k(35.5), ink, 500, { align: 'left', maxW: B.x(390) - B.x(127) }))
          })
        })
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 08 整屏口播 + 两条蓝描边白气泡（圆头像压左上角；第一条带浅蓝名字签「小美」）（c08，402 × 908）
// ═══════════════════════════════════════════════════════════════════

/** 白卡 + 一圈浅蓝细描边（不描到头像格上） */
function blueCard(o: O, g: G, B: BM, x: number, y: number, w: number, h: number, pic: number): void {
  whiteCard(o, g, B, x, y, w, h, 18, 1, [pic], CARD_A, CARD)
  outside(o, [pic], () => block(g, x, y, w, h, B.d(18), 'rgba(0,0,0,0)', rgba(pcol(o, 'edgeCol', '描边颜色', '#76A9F2'), 0.9), B.d(2.5)))
}

talk({
  id: 'p43-dialog-bubbles',
  name: '整屏口播·问答对话·头像蓝边气泡',
  board: { W: 402, H: 908, fx: 1.25 },
  texts: [
    ['name', '名字', '小美'],
    ['q', '提问', '你觉得现在\n最重要的是什么？'],
    ['a', '回答', '我觉得是\n找到自己的节奏，\n活出真实的自己。']
  ],
  cells: [hostUnder(402, 908, [1, 2]), bcircle(63, 518, 82, {}), bcircle(62, 728, 82, {})],
  under: (o, _B, g) => {
    slot(o, g, 1, false, 'user')
    slot(o, g, 2, false, 'user')
  },
  over: (o, t, g, B) => {
    const ink = pcol(o, 'ink', '气泡字色', NAVY)
    const ts = HEI(B.k(29), ink, 500, { align: 'left', maxW: B.x(372) - B.x(115) })
    mod(o, 'q', '提问气泡', () =>
      rise(g, ap(o, 0.1, 0.5), B.d(18), () => {
        blueCard(o, g, B, B.x(40), B.y(512), B.x(382) - B.x(40), B.d(156), 1)
        // 浅蓝名字签（上沿冒出卡顶）
        const s = t('name')
        if (s) {
          const ns = HEI(B.k(26.5), pcol(o, 'nameInk', '名字颜色', '#2B71E9'), 500, { align: 'left', maxW: B.d(200) })
          outside(o, [1], () => block(g, B.x(100), B.y(489), widest(g, [s], ns) + B.d(42), B.d(48), B.d(22), pcol(o, 'nameCol', '名字签颜色', '#D3E5FE')))
          line(g, s, B.x(118), B.y(513), ns)
        }
        rowsText(g, rowsOf(t('q'), 2), B.x(115), B.y(575.5), B.d(48), ts)
      })
    )
    mod(o, 'a', '回答气泡', () =>
      rise(g, ap(o, 0.35, 0.5), B.d(18), () => {
        blueCard(o, g, B, B.x(40), B.y(688), B.x(382) - B.x(40), B.d(188), 2)
        rowsText(g, rowsOf(t('a'), 3), B.x(116), B.y(729.5), B.d(48.25), ts)
      })
    )
    mod(o, 'ring', '头像圈', () => {
      avatarRing(o, g, B, 1, ap(o, 0.1, 0.5))
      avatarRing(o, g, B, 2, ap(o, 0.35, 0.5))
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 09 上方口播（约 2/5 高）+ 下方大图（白缝）+ 图上白色手写两行「愿你去看 / 更大的世界」+ 小卷线（c09，462 × 856）
// ═══════════════════════════════════════════════════════════════════

talk({
  id: 'p43-insert-hand',
  name: '上方口播·下方大图·图上手写寄语',
  // 横屏 / 方屏收成居中一栏，两边糊房间（缝放在版面边外一点：人像格和大图一样宽）
  board: { W: 462, H: 856, fx: 1.25, gx: [[-1, 1], [463, 1]] },
  texts: [['hand', '手写字', '愿你去看\n更大的世界']],
  rounds: [['roundSub', '大图圆角', 2.6]],
  // 图集每格外圈那道白框是图集的，不算：两格都贴版面左右边，中间留 3 的白缝
  cells: [bc(0, 0, 462, 370, face(), 'x', 't'), bc(0, 373, 462, 483, { roundKey: 'roundSub' }, 'x')],
  under: (o, _B, g) => slot(o, g, 1, false, 'peaks'),
  over: (o, t, g, B) => {
    room(o, [0, 1])
    mat(o, g, B, 462, [0, 1])
    const col = pcol(o, 'handInk', '手写字色', WHITE)
    mod(o, 'hand', '手写字', () => handRows(g, B, t('hand'), [[163, 607], [253, 657]], [42, 43], -8, col, ap(o, 0.3, 0.8), { shadow: SHD }))
    mod(o, 'curl', '小卷线', () => loopTail(g, B.x(336), B.y(720), B.d(1), col, ap(o, 0.9, 0.6), B.d(3.4), 20, 74))
  }
})

// ═══════════════════════════════════════════════════════════════════
// 10 整屏口播 + 左上奶黄斜贴纸「加油！」+ 黄色放射线 + 右侧手绘小爱心 + 底部白气泡（圆头像 + 两行 + 笑脸）（c10，454 × 856）
// ═══════════════════════════════════════════════════════════════════

talk({
  id: 'p43-sticker-avatar',
  name: '整屏口播·加油贴纸·头像气泡笑脸',
  board: { W: 454, H: 856, fx: 1.25 },
  texts: [
    ['sticker', '贴纸字', '加油！'],
    ['msg', '气泡文字', '生活已经很累了\n就别再为难自己了']
  ],
  cells: [hostUnder(454, 856, [1]), bcircle(77, 650, 88, {})],
  under: (o, _B, g) => slot(o, g, 1, false, 'user'),
  over: (o, t, g, B) => {
    const c = o.c
    const yel = pcol(o, 'yCol', '黄色', '#F6CF3C')
    mod(o, 'sticker', '加油贴纸', () => {
      const k = ap(o, 0.1, 0.5)
      if (k <= 0) return
      const [x, y] = B.p(87, 81)
      pop(g, k, x, y, () =>
        tilt(g, x, y, -8, () => {
          block(g, -B.d(63), -B.d(30), B.d(126), B.d(60), B.d(14), pcol(o, 'stickerCol', '贴纸颜色', '#FBE3A9'), rgba(yel, 0.9), B.d(2))
          inkLine(g, t('sticker'), 0, B.d(1), HEI(B.k(34), pcol(o, 'stickerInk', '贴纸字色', '#141C30'), 900, { align: 'center', maxW: B.d(112) }))
        })
      )
      const kb = clamp(k * 1.5 - 0.5, 0, 1)
      burst(
        g,
        ...B.p(128, 66),
        [
          [-72, B.d(24), B.d(40)],
          [-38, B.d(26), B.d(42)]
        ],
        yel,
        B.d(4.5),
        kb
      )
      burst(
        g,
        ...B.p(46, 84),
        [
          [198, B.d(14), B.d(28)],
          [232, B.d(16), B.d(32)]
        ],
        yel,
        B.d(4.5),
        kb
      )
      burst(
        g,
        ...B.p(98, 104),
        [
          [72, B.d(18), B.d(38)],
          [102, B.d(20), B.d(40)]
        ],
        yel,
        B.d(4.5),
        kb
      )
    })
    mod(o, 'heart', '手绘小爱心', () => {
      const k = ap(o, 0.6, 0.5)
      if (k <= 0) return
      const ink = pcol(o, 'heartCol', '爱心颜色', '#1B1B24')
      dHeart(g, ...B.p(391, 541), B.k(15), ink, k, false, 'hand')
      c.save()
      c.globalAlpha *= clamp(k * 1.5, 0, 1)
      c.strokeStyle = ink
      c.lineWidth = B.d(2.6)
      c.lineCap = 'round'
      c.beginPath()
      c.arc(B.x(363), B.y(556), B.d(4.5), 0, TAU)
      c.moveTo(B.x(362), B.y(561))
      c.lineTo(B.x(360), B.y(572))
      c.stroke()
      c.restore()
    })
    mod(o, 'bubble', '头像气泡', () =>
      rise(g, ap(o, 0.2, 0.5), B.d(18), () =>
        // 气泡连字整体左高右低转 -4°（头像是圆的不转）；先按画面坐标挖掉头像格，再转着画
        outside(o, [1], () => {
          const cx = B.x(231.5)
          const w = B.x(419.5) - B.x(43.5)
          const h = B.d(135)
          tilt(g, cx, B.y(673.5), -4, () => {
            whiteCard(o, g, B, -w / 2, -h / 2, w, h, 20, 1, [], CARD_A, CARD)
            // 下沿偏右的小尾巴（尖朝左下）
            const t0 = B.x(328) - cx
            const t1 = B.x(342) - cx
            c.save()
            c.fillStyle = rgba(pcol(o, 'cardCol', '白卡颜色', CARD), CARD_A)
            c.beginPath()
            c.moveTo(t0, h / 2 - B.d(1))
            c.lineTo(t0 - B.d(1.5), h / 2 + B.d(10.5))
            c.lineTo(t1, h / 2 - B.d(1))
            c.closePath()
            c.fill()
            c.restore()
            rowsText(g, rowsOf(t('msg'), 2), B.x(144) - cx, -B.d(25.3), B.d(48), HEI(B.k(27.5), pcol(o, 'msgInk', '气泡字色', NAVY), 500, { align: 'left', maxW: B.x(392) - B.x(144) }))
          })
        })
      )
    )
    mod(o, 'smile', '笑脸', () => dSmile(g, ...B.p(395, 701), B.k(22.5), pcol(o, 'smileCol', '笑脸颜色', '#FBBF4E'), ap(o, 0.55, 0.45), true))
    mod(o, 'ring', '头像圈', () => avatarRing(o, g, B, 1, ap(o, 0.2, 0.5)))
  }
})

// ═══════════════════════════════════════════════════════════════════
// 11 整屏口播 + 底部淡蓝磨砂面板 + 白卡三行（蓝紫渐变圆图标：灯泡 / 心 / 星 + 字，细分隔线）（c11，432 × 856）
// ═══════════════════════════════════════════════════════════════════

talk({
  id: 'p43-icon-list',
  name: '整屏口播·底部图标列表白卡',
  board: { W: 432, H: 856, fx: 1.25 },
  texts: [['list', '三行（用 / 分隔）', '保持学习/照顾好自己/遇见更好的生活']],
  cells: [host()],
  over: (o, t, g, B) => {
    const c = o.c
    mod(o, 'panel', '淡蓝磨砂面板', () =>
      rise(g, ap(o, 0, 0.5), B.d(30), () => {
        block(g, 0, B.y(452), o.w, o.h - B.y(452) + B.d(40), B.d(16), rgba(pcol(o, 'panelCol', '面板颜色', '#D3E2F8'), 0.9))
        whiteCard(o, g, B, B.x(22), B.y(472), B.x(410) - B.x(22), B.d(346), 26, 1, [], CARD_A, CARD)
        c.save()
        c.strokeStyle = pcol(o, 'lineCol', '分隔线颜色', '#E0E9F8')
        c.lineWidth = B.d(2)
        for (const y of [582, 684]) {
          c.beginPath()
          c.moveTo(B.x(44), B.y(y))
          c.lineTo(B.x(388), B.y(y))
          c.stroke()
        }
        c.restore()
      })
    )
    mod(o, 'list', '图标三行', () => {
      const ink = pcol(o, 'listInk', '字色', NAVY)
      const c0 = pcol(o, 'iconCol', '图标底色', '#5A8BFB')
      listOf(t('list'))
        .slice(0, 3)
        .forEach((s, i) => {
          const y = B.y(534 + 100.25 * i)
          const x = B.x(88)
          // 图标圆比字的中线高 2
          const yc = y - B.d(2)
          slideIn(g, ap(o, 0.3 + i * 0.12, 0.45), -B.d(24), () => {
            gradDot(g, x, yc, B.d(27), c0, '#7377F2')
            if (i === 0) bulbSolid(g, x, yc + B.d(0.8), B.d(10.8), WHITE)
            else if (i === 1) fillIco(g, 'heart', x, yc - B.d(1.6), B.k(19), WHITE)
            else fillIco(g, 'star', x, yc, B.k(15.5), WHITE)
            line(g, s, B.x(143), y, HEI(B.k(29.7), ink, 500, { align: 'left', maxW: B.x(395) - B.x(143) }))
          })
        })
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 12 整屏口播 + 白色手写「感谢观看 / 我们下期再见~」+ 小卷线 + 底部深色圆角栏（点赞 / 评论 / 收藏 圆图标 + 红色「+ 关注」）（c12，400 × 856）
// ═══════════════════════════════════════════════════════════════════

const BAR12: Record<string, 'thumb' | 'chat' | 'star' | 'share' | 'heart'> = { 点赞: 'thumb', 评论: 'chat', 收藏: 'star', 分享: 'share', 喜欢: 'heart', 爱心: 'heart' }
const X12 = [65, 148.5, 231.5]
/** 「再见~」下面那道卷线（参考像素，一笔）：起笔小勾 → 打圈 → 往右上翘的弧 */
const CURL12: Array<[number, number]> = [
  [251, 598],
  [253, 604],
  [258, 607],
  [266, 607],
  [276, 603],
  [281, 599],
  [284, 605],
  [280, 614],
  [273, 619.5],
  [267.5, 617],
  [267, 611],
  [272, 608.5],
  [281, 612.5],
  [292, 614],
  [309, 607],
  [323, 596],
  [334, 581]
]

talk({
  id: 'p43-ending-bar',
  name: '整屏口播·手写感谢·底部互动栏关注',
  board: { W: 400, H: 856, fx: 1.25 },
  texts: [
    ['hand', '手写字', '感谢观看\n我们下期再见~'],
    ['bar', '互动（用 / 分隔）', '点赞/评论/收藏'],
    ['btn', '按钮', '+ 关注']
  ],
  cells: [host()],
  over: (o, t, g, B) => {
    const col = pcol(o, 'handInk', '手写字色', WHITE)
    mod(o, 'hand', '手写字', () => handRows(g, B, t('hand'), [[148, 527.5], [226.5, 559.5]], [42, 35.5], -18, col, ap(o, 0.3, 0.8), { shadow: SHD }))
    mod(o, 'curl', '小卷线', () => {
      // 起笔小勾 → 往下打个圈 → 一道往右上翘的弧，弧尾右边两小撇；按中点 292 落位、形状不跟着横向拉开
      const k = ap(o, 0.9, 0.6)
      const ax = B.x(292)
      const ay = B.y(600)
      const P = (pts: Array<[number, number]>): Pt[] => pts.map(([px, py]): Pt => [ax + B.d(px - 292), ay + B.d(py - 600)])
      const lw = B.d(3.2)
      penPath(g, P(CURL12), col, k, lw)
      const k2 = clamp(k * 3 - 2, 0, 1)
      penPath(g, P([[324, 583], [328.5, 580.5]]), col, k2, lw * 0.9)
      penPath(g, P([[338.5, 571], [337.5, 585]]), col, k2, lw)
    })
    mod(o, 'bar', '底部互动栏', () =>
      rise(g, ap(o, 0.1, 0.5), B.d(20), () => {
        block(g, B.x(18), B.y(665), B.x(386) - B.x(18), B.d(165), B.d(22), darkFill(o, 0.9, '#1C2B3B'), 'rgba(205,210,222,0.55)', B.d(3))
        const ink = pcol(o, 'barInk', '图标字色', WHITE)
        // 图标圆 = 栏上提一层浅蓝白（栏压在浅色衣服上时也看得出圆）；气泡里三个点用实色
        const disc = rgba(pcol(o, 'discCol', '图标圆颜色', '#AAC8EB'), 0.13)
        const ts = HEI(B.k(21), ink, 600, { align: 'center', maxW: B.d(76) })
        const fb: Array<'thumb' | 'chat' | 'star'> = ['thumb', 'chat', 'star']
        listOf(t('bar'))
          .slice(0, 3)
          .forEach((s, i) => {
            const x = B.x(X12[i])
            const y = B.y(724.5)
            dot(g, x, y, B.d(32), disc)
            fillIco(g, BAR12[s.trim()] ?? fb[i], x, y, B.k(18.4), ink, '#2C3E50')
            line(g, s, x, B.y(784.5), ts)
          })
      })
    )
    mod(o, 'btn', '关注按钮', () => {
      // 按钮按中心落位（横向拉开时不偏）
      const [bx, by] = B.p(326.5, 740)
      pop(g, ap(o, 0.5, 0.45), bx, by, () => {
        block(g, bx - B.d(50.5), by - B.d(48), B.d(101), B.d(96), B.d(24), pcol(o, 'btnCol', '按钮颜色', RED))
        inkLine(g, t('btn'), bx, by + B.d(1), HEI(B.k(25), WHITE, 700, { align: 'center', maxW: B.d(92) }))
      })
    })
  }
})
