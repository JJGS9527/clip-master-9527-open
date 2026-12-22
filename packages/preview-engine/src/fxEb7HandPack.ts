/**
 * 三维动效 风格16「青柠手绘」· 背景与转场（6 款）：手绘内框底、涂鸦底、圆团盖过、斜条推过、撕纸、角标。
 * 背景铺满整条；转场压在两段交界处（正中那一刻整屏盖住）；角标叠在最上面。
 */
import { B, R, T } from './fxWgKit'
import { EZ, H, c01, lerp, type Pt } from './fxEb7SaasKit'
import { dot, grain, inkLine, list, misreg, note, noteW, ovalPts, plate, rrPts, smooth, sparkle, stick, wob, type HSx, type HandDesign } from './fxEb7HandKit'

/** 盖满整屏的手绘圆（hole = 挖成洞）：r 半径 */
function wobCircle(sx: HSx, cx: number, cy: number, r: number, seed: number): Pt[] {
  const n = 72
  return wob(ovalPts(cx, cy, r, r, n, { seed, irr: 0.05 }).slice(0, n), sx.u * 0.6, seed, sx.bo)
}

/** 撕纸的边（从左到右，y 附近上下锯齿） */
function tornEdge(sx: HSx, y: number, seed: number): Pt[] {
  const { w, u } = sx
  const pts: Pt[] = []
  const n = Math.ceil(w / (u * 2.4)) + 2
  for (let i = 0; i <= n; i++) pts.push([(w * i) / n, y + (H(i, seed) - 0.5) * u * 2.6 + Math.sin(i * 0.45 + seed) * u * 1.2])
  return pts
}

export const HAND_PACK: HandDesign[] = [
  {
    id: 'bg-frame',
    cn: '手绘内框底',
    note: '整屏青柠绿（或别的配色）平涂 + 一层很淡的孔版颗粒，离边一点的地方一圈奶油黄手绘内框（外面错开一道细玫红线），两个角上几颗四角星和小圆点在抖；整条片子铺一段',
    cat: 'pack',
    role: 'bg',
    sec: 12,
    still: 1,
    params: [B('frame', '内框', 'look', true), R('grainA', '孔版颗粒', 'look', 0, 1, 0.05, 0.5), R('deco', '角上的点缀', 'look', 0, 1, 0.05, 0.6)],
    sounds: [],
    draw: (sx) => {
      const { c, w, h, u, pal } = sx
      c.fillStyle = pal.bg
      c.fillRect(0, 0, w, h)
      grain(sx, sx.n('grainA', 0.5))
      if (sx.b('frame', true)) {
        const m = u * 2.6
        const pts = rrPts(m, m, w - m * 2, h - m * 2, u * 2.2, u * 3)
        inkLine(sx, [...pts, ...pts.slice(0, 3)], pal.frame, u * 1.05, { seed: 601, amp: 0.7, taper: 0.2 })
        const [dx, dy] = misreg(sx, 1.4)
        const p2 = rrPts(m + dx - u * 1.1, m + dy - u * 1.1, w - m * 2 + u * 2.2, h - m * 2 + u * 2.2, u * 3, u * 3)
        inkLine(sx, [...p2, ...p2.slice(0, 3)], pal.line, u * 0.26, { seed: 602, amp: 0.7, taper: 0.3, a: 0.85 })
      }
      const deco = sx.n('deco', 0.6)
      if (deco > 0.01) {
        const tw = (i: number): number => 1 + 0.12 * Math.sin(sx.t * 2.2 + i * 1.7)
        const m = u * 6.4
        sparkle(sx, m, m + u * 0.4, u * 2.2 * deco * tw(0), pal.paper, { seed: 610, rot: 0.2 })
        sparkle(sx, m + u * 3.6, m - u * 1.4, u * 1.2 * deco * tw(1), pal.art, { seed: 611, line: null })
        dot(c, m + u * 2.6, m + u * 3, u * 0.45 * deco, pal.ink)
        sparkle(sx, w - m, h - m, u * 2.4 * deco * tw(2), pal.paper, { seed: 612, rot: -0.15 })
        sparkle(sx, w - m - u * 3.8, h - m + u * 1.2, u * 1.3 * deco * tw(3), pal.pop, { seed: 613, line: null })
        dot(c, w - m - u * 2.2, h - m - u * 3.2, u * 0.45 * deco, pal.ink)
      }
    }
  },
  {
    id: 'bg-doodle',
    cn: '涂鸦底',
    note: '平涂底色 + 孔版颗粒，四周零零散散的小涂鸦（四角星、小圈、加号、波浪线）慢慢往上飘、跟着沸腾线抖，中间留空给零件；整条片子铺一段',
    cat: 'pack',
    role: 'bg',
    sec: 12,
    still: 1,
    params: [R('density', '涂鸦多少', 'look', 0, 1, 0.05, 0.5), R('grainA', '孔版颗粒', 'look', 0, 1, 0.05, 0.5)],
    sounds: [],
    draw: (sx) => {
      const { c, w, h, u, pal, t } = sx
      c.fillStyle = pal.bg
      c.fillRect(0, 0, w, h)
      grain(sx, sx.n('grainA', 0.5))
      const n = Math.round(10 + 30 * sx.n('density', 0.5))
      let drawn = 0
      for (let i = 0; i < n * 3 && drawn < n; i++) {
        const fx = H(i, 620)
        const fy0 = H(i, 621)
        // 中间一块椭圆留空
        const ex = (fx - 0.5) / 0.36
        const ey = (fy0 - 0.5) / 0.32
        if (ex * ex + ey * ey < 1) continue
        drawn += 1
        const speed = 0.006 + 0.01 * H(i, 622)
        const fy = (((fy0 - t * speed) % 1) + 1) % 1
        const x = fx * w
        const y = fy * h
        const s = u * (0.9 + 1.2 * H(i, 623))
        const kind = i % 4
        const col = [pal.paper, pal.art, pal.pop, pal.paper][Math.floor(H(i, 624) * 4)]
        if (kind === 0) sparkle(sx, x, y, s * 1.3, col, { seed: 630 + i, line: null, rot: H(i, 625) })
        else if (kind === 1) inkLine(sx, ovalPts(x, y, s * 0.8, s * 0.8, 16, { turns: 1.1, seed: i }), col, u * 0.3, { seed: 640 + i })
        else if (kind === 2) {
          inkLine(sx, [[x - s * 0.7, y], [x + s * 0.7, y]], col, u * 0.32, { seed: 650 + i })
          inkLine(sx, [[x, y - s * 0.7], [x, y + s * 0.7]], col, u * 0.32, { seed: 660 + i })
        } else {
          const pts: Pt[] = []
          for (let j = 0; j <= 8; j++) pts.push([x - s * 1.2 + (s * 2.4 * j) / 8, y + Math.sin(j * 1.2) * s * 0.35])
          inkLine(sx, pts, col, u * 0.3, { seed: 670 + i })
        }
      }
    }
  },
  {
    id: 'tr-blob',
    cn: '圆团盖过',
    note: '一团玫红手绘圆从画面中间长大、后面紧跟一团奶油黄圆盖满整屏，接着奶油黄中间开一个手绘圆洞越开越大、露出下一段（洞边一圈玫红线）；压在两段交界处',
    cat: 'pack',
    role: 'tr',
    sec: 1,
    still: 0.5,
    params: [],
    sounds: [{ at: 0.15, sfx: 'whoosh-soft', gain: -15 }],
    draw: (sx) => {
      const { c, w, h, u, pal, t, D } = sx
      const p = c01(t / Math.max(0.2, D))
      const R0 = Math.hypot(w, h) * 0.56
      const cx = w / 2
      const cy = h / 2
      if (p < 0.5) {
        const k = p * 2
        const r1 = R0 * EZ.io(c01(k * 1.18))
        const r2 = R0 * EZ.io(c01(k * 1.0)) * 1.02
        if (r1 > 1) {
          smooth(c, wobCircle(sx, cx, cy, r1, 701), true)
          c.fillStyle = pal.line
          c.fill()
        }
        if (r2 > 1) {
          smooth(c, wobCircle(sx, cx, cy, r2, 702), true)
          c.fillStyle = pal.paper
          c.fill()
        }
      } else {
        const r = R0 * EZ.io((p - 0.5) * 2) * 1.04
        c.beginPath()
        c.rect(0, 0, w, h)
        const pts = wobCircle(sx, cx, cy, Math.max(0.1, r), 703)
        // 洞：反向画一圈，evenodd 挖空
        c.moveTo(pts[0][0], pts[0][1])
        for (let i = pts.length - 1; i >= 0; i--) c.lineTo(pts[i][0], pts[i][1])
        c.closePath()
        c.fillStyle = pal.paper
        c.fill('evenodd')
        if (r > u) inkLine(sx, [...pts, pts[0], pts[1]], pal.line, u * 0.8, { seed: 704, taper: 0.2 })
      }
    }
  },
  {
    id: 'tr-stripes',
    cn: '斜条推过',
    note: '三条斜着的宽色带（玫红 / 奶油黄 / 薄荷，边缘手抖）一条接一条从左边推进来盖满整屏，停一下，再一起推到右边出去；压在两段交界处',
    cat: 'pack',
    role: 'tr',
    sec: 1.1,
    still: 0.55,
    params: [],
    sounds: [{ at: 0.1, sfx: 'swipe', gain: -15 }],
    draw: (sx) => {
      const { c, w, h, u, pal, t, D } = sx
      const p = c01(t / Math.max(0.2, D))
      const diag = Math.hypot(w, h) * 1.15
      const bw = diag / 3
      const cols = [pal.line, pal.paper, pal.art]
      c.save()
      c.translate(w / 2, h / 2)
      c.rotate(-0.38)
      for (let i = 0; i < 3; i++) {
        const q = c01(p + (1 - i) * 0.05)
        const off = q < 0.45 ? lerp(-diag, 0, EZ.io(q / 0.45)) : q > 0.55 ? lerp(0, diag, EZ.io((q - 0.55) / 0.45)) : 0
        const x = off - diag / 2 + i * bw
        const pts = wob(rrPts(x - u * 0.5, -diag / 2, bw + u * 1, diag, 0, u * 4), u * 0.5, 720 + i, sx.bo)
        smooth(c, pts, true)
        c.fillStyle = cols[i]
        c.fill()
      }
      c.restore()
    }
  },
  {
    id: 'tr-tear',
    cn: '撕纸',
    note: '一张奶油黄的纸从下面推上来（上边是撕开的毛边、沿着毛边一道玫红线），盖满整屏，接着继续往上走、露出下一段；压在两段交界处',
    cat: 'pack',
    role: 'tr',
    sec: 1,
    still: 0.5,
    params: [],
    sounds: [{ at: 0.12, sfx: 'page', gain: -14 }],
    draw: (sx) => {
      const { c, w, h, u, pal, t, D } = sx
      const p = c01(t / Math.max(0.2, D))
      const fillBelow = (edge: Pt[], below: boolean): void => {
        c.beginPath()
        c.moveTo(-u * 2, below ? h + u * 2 : -u * 2)
        for (const q of edge) c.lineTo(q[0], q[1])
        c.lineTo(w + u * 2, below ? h + u * 2 : -u * 2)
        c.closePath()
        c.fillStyle = pal.paper
        c.fill()
      }
      if (p < 0.5) {
        const y = lerp(h + u * 6, -u * 6, EZ.io(p * 2))
        const edge = tornEdge(sx, y, 731)
        fillBelow(edge, true)
        inkLine(sx, edge.map(([x, yy]) => [x + u * 0.4, yy - u * 0.6] as Pt), pal.line, u * 0.5, { seed: 732, taper: 0.1 })
      } else {
        const y = lerp(h + u * 6, -u * 6, EZ.io((p - 0.5) * 2))
        const edge = tornEdge(sx, y, 733)
        fillBelow(edge, false)
        inkLine(sx, edge.map(([x, yy]) => [x + u * 0.4, yy + u * 0.6] as Pt), pal.line, u * 0.5, { seed: 734, taper: 0.1 })
      }
    }
  },
  {
    id: 'ov-corner',
    cn: '角标',
    note: '左上角一张小贴纸（四角星 + 品牌名），右上角一枚玫红小胶带写章节号和章节名，到换章时刻「啪」地换成下一章；字小、不抢画面；整条片子铺一段',
    cat: 'pack',
    role: 'ov',
    full: true,
    sec: 12,
    still: 1.5,
    params: [T('brand', '品牌名（空 = 不要）', '剪辑高手9527'), T('marks', '换章时刻（秒，/ 分开）', '0/12/30'), T('titles', '章节名（/ 分开，和上面一一对应）', '视频即代码/开源剪辑/AI 剪辑')],
    sounds: [],
    draw: (sx) => {
      const { c, w, h, u, pal, t } = sx
      const m = u * 6.2
      const y = sx.P ? h * 0.07 : m + u * 0.4
      const brand = sx.s('brand')
      if (brand) {
        const k = c01(sx.T / 0.5)
        stick(sx, m + u * 6, y, k, () => {
          const fs = u * 1.7
          const bw = noteW(c, brand, fs, 'dy') + u * 5.2
          c.save()
          c.translate(m, y)
          c.rotate(-0.03)
          plate(sx, 0, -u * 1.9, bw, u * 3.8, u * 1, { seed: 750, lw: u * 0.28 })
          sparkle(sx, u * 2, 0, u * 1.2, pal.pop, { line: null, seed: 751 })
          note(sx, brand, u * 3.8, u * 0.1, { size: fs, color: pal.ink, font: 'dy' })
          c.restore()
        })
      }
      const marks = list(sx.s('marks')).map(Number).filter((x) => Number.isFinite(x))
      const titles = list(sx.s('titles'))
      if (!marks.length || !titles.length) return
      // 第一章之前（开场）只有品牌，没有章节号：章节号和章节页上的大数字对得上
      let cur = -1
      marks.forEach((mk, i) => {
        if (t >= mk) cur = i
      })
      const s = cur >= 0 ? titles[cur] : ''
      if (!s) return
      const since = t - (marks[cur] ?? 0)
      const k = c01(since / 0.45)
      const txt = `${String(cur + 1).padStart(2, '0')}  ${s}`
      const fs = u * 1.7
      const bw = noteW(c, txt, fs, 'dy') + u * 3.4
      const x = w - m - bw / 2
      stick(sx, x, y, k, () => {
        c.save()
        c.translate(x, y)
        c.rotate(0.025)
        plate(sx, -bw / 2, -u * 1.8, bw, u * 3.6, u * 0.6, { fill: pal.pop, line: null, seed: 760 + cur })
        note(sx, txt, 0, u * 0.1, { size: fs, color: pal.paper, align: 'center', font: 'dy' })
        c.restore()
      }, { rot: 0.3 })
    }
  }
]
