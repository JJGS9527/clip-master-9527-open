/**
 * 口播包装 · 卡片词汇（kc-）：词槽轮换 / 首词占满补句 / 标题降格成角标 / 数字重音标题 / 双箭头夹击 / 多选一反黑 / 多源汇聚。
 * 动作规则参考口播包装常见的「卡片词汇」清单（video-talkcraft 的规则文档，只借思路），画法与代码全部自写。
 * 压在视频上的字一律带 HALO / 暗底；尺寸按 m.u，横竖屏都能用；参数名避开外层通用控制。
 */
import type { MotionAssetDef } from '../motion'
import {
  E,
  HALO,
  P,
  TAU,
  arrowPath,
  bell,
  card,
  check,
  clamp,
  dot,
  fillRR,
  fract,
  glass,
  glow,
  lerp,
  measure,
  mixColor,
  motion,
  onColor,
  parseList,
  partial,
  pill,
  polyline,
  radial,
  rgba,
  seg,
  setFont,
  shade,
  shakeAt,
  sheen,
  shock,
  spring,
  strokeRR,
  text,
  wrap,
  zone,
  type C,
  type Fam,
  type M,
  type Pt
} from './kit'

const INK = '#14161C'
const PUNCT = /[，。！？、；：,.!?;:…]/

const SZ = (def = 100): ReturnType<typeof P.num> => P.num('sz', '字号', def, 40, 220, 5, '%')
const PY = (def: number): ReturnType<typeof P.num> => P.num('py', '纵向位置', def, 0.1, 0.9, 0.01)
const kSz = (m: M): number => clamp(m.n('sz', 100) / 100, 0.3, 3)
const Y = (m: M, def: number): number => m.h * clamp(m.n('py', def), 0.05, 0.95)

/** 目标点参数（画面比例 0..1） */
const at = (dx: number, dy: number): Array<ReturnType<typeof P.num>> => [P.num('px', '目标点 · 横向', dx, 0.04, 0.96, 0.01), P.num('py', '目标点 · 纵向', dy, 0.04, 0.96, 0.01)]
function TP(m: M, dx: number, dy: number): [number, number] {
  return [m.w * clamp(m.n('px', dx), 0.02, 0.98), m.h * clamp(m.n('py', dy), 0.02, 0.98)]
}

/** 把一个宽 w 高 h、中心在 (x, y) 的块挪回安全区 */
function keepIn(m: M, x: number, y: number, w: number, h: number): [number, number] {
  const z = zone(m)
  return [clamp(x, z.L + w / 2, z.R - w / 2), clamp(y, m.h * 0.06 + h / 2, m.h * 0.94 - h / 2)]
}

/** 柔和暗底（椭圆渐隐），垫在字后面保证压在视频上也看得清 */
function scrim(c: C, cx: number, cy: number, w: number, h: number, a: number): void {
  if (a <= 0.002 || w <= 0 || h <= 0) return
  c.save()
  c.translate(cx, cy)
  c.scale(w / h, 1)
  c.fillStyle = radial(c, 0, 0, 0, h * 0.75, [
    [0, `rgba(0,0,0,${0.6 * a})`],
    [0.55, `rgba(0,0,0,${0.4 * a})`],
    [1, 'rgba(0,0,0,0)']
  ])
  c.fillRect(-h, -h, h * 2, h * 2)
  c.restore()
}

/** 三次贝塞尔采样成点列 */
function cubicPts(p0: Pt, p1: Pt, p2: Pt, p3: Pt, n = 40): Pt[] {
  const out: Pt[] = []
  for (let i = 0; i <= n; i++) {
    const t = i / n
    const u = 1 - t
    const a = u * u * u
    const b = 3 * u * u * t
    const d = 3 * u * t * t
    const e = t * t * t
    out.push([a * p0[0] + b * p1[0] + d * p2[0] + e * p3[0], a * p0[1] + b * p1[1] + d * p2[1] + e * p3[1]])
  }
  return out
}

/** 点列上按长度比例取点和切线角 */
function pointAt(pts: Pt[], k: number): { p: Pt; ang: number } {
  const part = partial(pts, clamp(k, 0.0001, 1))
  const p = part[part.length - 1]
  const q = part.length > 1 ? part[part.length - 2] : pts[0]
  return { p, ang: Math.atan2(p[1] - q[1], p[0] - q[0]) }
}

export const CRAFT: MotionAssetDef[] = [
  motion({
    id: 'kc-word-cycle',
    name: '词槽轮换',
    cat: 'text',
    sec: 5.5,
    build: 3.2,
    note: '句子主干钉在原地不动，词槽位置一块强调色胶囊每隔一会儿「翻」一格换一个词：旧词向上滑出、新词从下面顶上来，胶囊宽度跟着新词平滑伸缩；翻到最后一个词时胶囊放大回弹、亮一圈光，停在落点上。词多、片段短时自动加快翻页。「适合 学生 / 上班族 / 宝妈」、列举适用人群 / 场景 / 平台，最后落到「所有人」',
    params: [
      P.text('text', '句子（{} 是词槽位置）', '这套方法适合{}'),
      P.text('words', '轮换的词（| 分隔，最后一个是落点）', '学生党|上班族|宝妈|所有新手'),
      P.num('gap', '每个词停留', 0.7, 0.3, 2, 0.05, '秒', 'anim'),
      SZ(),
      PY(0.5),
      P.accent('#FFD23F')
    ],
    draw(m) {
      const { c, T } = m
      const acc = m.col('accent', '#FFD23F')
      const ink = onColor(acc)
      const z = zone(m)
      const raw = m.s('text').replace(/\n/g, '')
      const slot = raw.indexOf('{}')
      const pre = (slot >= 0 ? raw.slice(0, slot) : raw).trimEnd()
      const post = slot >= 0 ? raw.slice(slot + 2).trimStart() : ''
      const words = parseList(m.s('words'))
      if (!words.length) words.push('……')
      const N = words.length
      const fm: Fam = 'sans'
      const metrics = (size: number): { size: number; wPre: number; wPost: number; ws: number[]; pad: number; gx: number; capMax: number; one: number } => {
        const wPre = pre ? measure(c, pre, { size, weight: 800, fam: fm }) : 0
        const wPost = post ? measure(c, post, { size, weight: 800, fam: fm }) : 0
        const ws = words.map((w) => measure(c, w, { size, weight: 900, fam: fm }))
        const pad = size * 0.42
        const gx = size * 0.24
        const capMax = Math.max(...ws) + pad * 2
        const one = (pre ? wPre + gx : 0) + capMax + (post ? gx + wPost : 0)
        return { size, wPre, wPost, ws, pad, gx, capMax, one }
      }
      const maxW = z.W * 0.94
      let L = metrics(m.u * (m.P ? 8 : 7.4) * kSz(m))
      if (L.one > maxW) L = metrics(L.size * Math.max(0.64, maxW / L.one))
      // 缩到 64% 还放不下：句干一行、胶囊（+ 句尾）一行
      const stacked = L.one > maxW + 1
      const size = L.size
      const capH = size * 1.42
      const lh = size * 1.75
      const cy = Y(m, 0.5)
      const kIn = m.k(0, 0.45)
      if (kIn <= 0) return
      const t0 = 0.4
      const gap = N > 1 ? Math.min(clamp(m.n('gap', 0.7), 0.25, 3), Math.max(0.3, (m.D - 1.7 - t0) / (N - 1))) : 1
      const fd = Math.min(0.3, gap * 0.55)
      const idx = N > 1 ? clamp(Math.floor((T - t0) / gap), 0, N - 1) : 0
      const f = idx === 0 ? 1 : E.out3(clamp((T - t0 - idx * gap) / fd))
      const prev = Math.max(0, idx - 1)
      const capW = (idx === 0 ? L.ws[0] : lerp(L.ws[prev], L.ws[idx], E.io2(f))) + L.pad * 2
      const tLand = t0 + (N - 1) * gap + fd
      const yStem = stacked ? cy - lh / 2 : cy
      const yCap = stacked ? cy + lh / 2 : cy
      const tail = post ? L.gx + L.wPost : 0
      const wBlock = stacked ? Math.max(L.wPre, L.capMax + tail) : L.one
      scrim(c, z.cx, cy, wBlock + size * 2.2, (stacked ? lh * 2 : lh) + size * 0.8, kIn)
      const dy = (1 - kIn) * size * 0.4
      const to = { size, weight: 800, fam: fm, color: '#FFFFFF', shadow: HALO, blur: size * 0.22, a: kIn }
      // 句干位置按「最宽的词」排，翻词时句干不跟着晃
      let capX: number
      if (stacked) {
        text(c, pre, z.cx, yStem + dy, { ...to, align: 'center', maxW })
        capX = z.cx - (L.capMax + tail) / 2
      } else {
        const x0 = z.cx - L.one / 2
        if (pre) text(c, pre, x0, yStem + dy, { ...to, align: 'left' })
        capX = x0 + (pre ? L.wPre + L.gx : 0)
      }
      if (post) text(c, post, capX + capW + L.gx, yCap + dy, { ...to, align: 'left' })
      if (T < t0 - 0.12) return
      const pop = spring(T - (t0 - 0.12), 15, 0.42)
      const dl = T - tLand
      const land = N > 1 && dl > 0 ? Math.exp(-dl * 6) * Math.sin(dl * 19) * 0.12 : 0
      const sc = (0.5 + 0.5 * pop) * (1 + land)
      const ccx = capX + capW / 2
      if (N > 1 && dl > 0) glow(c, ccx, yCap, capH * 1.5, acc, 0.45 * Math.exp(-dl * 2.5))
      c.save()
      c.globalAlpha *= clamp((T - t0 + 0.12) / 0.15)
      c.translate(ccx, yCap)
      c.scale(sc, sc)
      fillRR(c, -capW / 2, -capH / 2 + size * 0.09, capW, capH, capH * 0.3, 'rgba(0,0,0,0.28)')
      fillRR(c, -capW / 2, -capH / 2, capW, capH, capH * 0.3, acc)
      c.save()
      c.beginPath()
      c.rect(-capW / 2, -capH / 2, capW, capH)
      c.clip()
      const wo = { size, weight: 900, fam: fm, color: ink }
      if (idx > 0 && f < 1) text(c, words[prev], 0, -f * capH * 0.9 + size * 0.03, { ...wo, a: 1 - f })
      text(c, words[idx], 0, (1 - f) * capH * 0.9 + size * 0.03, wo)
      c.restore()
      c.restore()
    }
  }),
  motion({
    id: 'kc-word-fill',
    name: '首词占满 再补全句',
    cat: 'text',
    sec: 5,
    build: 2.1,
    note: '先只给一个词：**双星号** 标出的词（没标就取开头两个字）以巨大字号砸在画面正中、强调色、落地一震，停半拍；然后它缩回正常字号、滑到自己在句子里的位置，句子其余的字从它两边依次长出来补成整句，最后在这个词下面补一道短横线。开场金句、观点句，「专注 才是最稀缺的能力」这种一个词撑起一句话的口播',
    params: [P.text('text', '句子（**词** 先占满画面）', '**专注**才是最稀缺的能力'), SZ(), PY(0.5), P.accent('#FFD23F')],
    draw(m) {
      const { c, T } = m
      const acc = m.col('accent', '#FFD23F')
      const z = zone(m)
      const raw = m.s('text').replace(/\n/g, '')
      const mm = raw.match(/^(.*?)\*\*(.+?)\*\*(.*)$/)
      let list: string[]
      let h0 = 0
      let h1 = 0
      if (mm) {
        const a = Array.from(mm[1])
        const b = Array.from(mm[2])
        list = [...a, ...b, ...Array.from(mm[3].replace(/\*\*/g, ''))]
        h0 = a.length
        h1 = a.length + b.length
      } else {
        list = Array.from(raw)
        h1 = Math.min(2, list.length)
      }
      const n = list.length
      if (!n || h1 <= h0) return
      const hero = list.slice(h0, h1).join('')
      const fm: Fam = 'sans'
      const wt = 900
      let size = m.u * (m.P ? 8.4 : 7.6) * kSz(m)
      const maxW = z.W * 0.92
      const widthsAt = (s: number): number[] => {
        setFont(c, s, wt, fm)
        return list.map((ch) => c.measureText(ch).width)
      }
      let ws = widthsAt(size)
      const sum = (a: number, b: number): number => {
        let v = 0
        for (let i = a; i < b; i++) v += ws[i]
        return v
      }
      // 一行放不下：先缩字号（最多到 62%），还放不下就折成两行（不在重点词中间断，优先标点后）
      let cut = -1
      if (sum(0, n) > maxW) {
        // 多缩 2%：setFont 会把字号取整，按比例刚好缩到边上常常还多出一两个像素
        size *= Math.max(0.62, (maxW / sum(0, n)) * 0.98)
        ws = widthsAt(size)
        if (sum(0, n) > maxW + 1) {
          let best = Infinity
          for (let k = 1; k < n; k++) {
            if ((k > h0 && k < h1) || PUNCT.test(list[k])) continue
            const d = Math.abs(sum(0, k) - sum(k, n)) + (PUNCT.test(list[k - 1]) ? 0 : size * 0.8)
            if (d < best) {
              best = d
              cut = k
            }
          }
        }
      }
      const rows: Array<[number, number]> = cut > 0 ? [[0, cut], [cut, n]] : [[0, n]]
      const lh = size * 1.32
      const cy = Y(m, 0.5)
      const xs: number[] = []
      const ys: number[] = []
      let maxRow = 0
      rows.forEach(([a, b], ri) => {
        const w = sum(a, b)
        maxRow = Math.max(maxRow, w)
        let x = z.cx - w / 2
        const y = cy + (ri - (rows.length - 1) / 2) * lh
        for (let i = a; i < b; i++) {
          xs[i] = x + ws[i] / 2
          ys[i] = y
          x += ws[i]
        }
      })
      const wHero = sum(h0, h1)
      const hx1 = xs[h0] - ws[h0] / 2 + wHero / 2
      const hy1 = ys[h0]
      const big = clamp(Math.min(size * (m.P ? 2.7 : 2.4), (size * z.W * 0.84) / Math.max(1, wHero)), size * 1.15, size * 3.2)
      const kSlam = m.k(0, 0.3, E.out3)
      if (kSlam <= 0) return
      const kBack = m.k(0.85, 0.5, E.io3)
      const [sx, sy] = shakeAt(T, 0.28, size * 0.09, 0.32)
      const hs = kBack > 0 ? lerp(big, size, kBack) : big * lerp(1.35, 1, kSlam)
      const hx = lerp(z.cx, hx1, kBack) + sx * (1 - kBack)
      const hy = lerp(cy, hy1, kBack) + sy * (1 - kBack)
      const bigW = (wHero * big) / size
      scrim(c, z.cx, cy, lerp(bigW + big * 1.2, maxRow + size * 2.4, kBack), lerp(big * 1.9, rows.length * lh + size * 1.2, kBack), kSlam)
      // 其余的字从重点词两边依次长出来（离它近的先出）
      for (let i = 0; i < n; i++) {
        if (i >= h0 && i < h1) continue
        const rank = i < h0 ? h0 - i : i - h1 + 1
        const kk = E.out3(clamp((T - 1.05 - rank * 0.035) / 0.32))
        if (kk <= 0) continue
        const side = i < h0 ? 1 : -1
        text(c, list[i], xs[i] + side * (1 - kk) * size * 0.6, ys[i], { size, weight: wt, fam: fm, color: '#FFFFFF', shadow: HALO, blur: size * 0.22, a: kk })
      }
      text(c, hero, hx, hy, { size: hs, weight: wt, fam: fm, color: acc, shadow: HALO, blur: hs * 0.2, a: clamp(kSlam * 1.6) })
      const kU = m.k(1.5, 0.35, E.out3)
      if (kU > 0) fillRR(c, hx1 - wHero / 2, hy1 + size * 0.62, wHero * kU, Math.max(2, size * 0.08), size * 0.04, acc)
    }
  }),
  motion({
    id: 'kc-title-demote',
    name: '标题降格成角标',
    cat: 'title',
    sec: 6,
    build: 2.2,
    note: '章节标题先在画面中间大大地立住（序号色块 + 粗标题 + 眉题 + 一道强调色下划线），站稳一拍后缩到四成左右、飞到左上角（可选右上），变成一枚常驻的深色角标「01 先定结构」，落定时扫一道光；后面的内容照常进行，观众一直知道现在讲到哪一段。分段口播、教程第几步、清单类视频的小节标题',
    params: [
      P.text('text', '标题', '先定结构'),
      P.text('num', '序号（可留空）', '01'),
      P.text('text2', '眉题（可留空）', 'STEP'),
      P.pick('corner', '降到哪个角', 'tl', [
        ['tl', '左上'],
        ['tr', '右上']
      ]),
      P.num('hold', '居中停留', 0.8, 0.3, 3, 0.1, '秒', 'anim'),
      SZ(),
      P.accent('#FFD23F')
    ],
    draw(m) {
      const { c, T, u } = m
      const acc = m.col('accent', '#FFD23F')
      const z = zone(m)
      const title = m.s('text').replace(/\n/g, ' ').trim()
      if (!title) return
      const num = m.s('num').trim()
      const kick = m.s('text2').trim()
      const lay = (s: number): { s: number; ns: number; bw: number; bh: number; g: number; wt: number; gw: number } => {
        const ns = s * 0.6
        const bw = num ? measure(c, num, { size: ns, weight: 900, fam: 'num' }) + s * 0.5 : 0
        const g = num ? s * 0.32 : 0
        const wt = measure(c, title, { size: s, weight: 900, fam: 'sans' })
        return { s, ns, bw, bh: s * 1.3, g, wt, gw: bw + g + wt }
      }
      let L = lay(u * (m.P ? 10 : 9.2) * kSz(m))
      if (L.gw > z.W * 0.9) L = lay((L.s * z.W * 0.9) / L.gw)
      const size = L.s
      const tD = 0.6 + clamp(m.n('hold', 0.8), 0.2, 5)
      const kIn = m.k(0, 0.42, E.out4)
      if (kIn <= 0) return
      const kD = m.k(tD, 0.62, E.io3)
      // 降格后的角标：标题约 3u 高；竖屏避开顶部状态栏
      const s1 = (u * (m.P ? 3.6 : 3.1)) / size
      const pad = size * 0.34
      const marg = m.P ? m.w * 0.06 : m.w * 0.04
      const top = m.P ? m.h * 0.14 : m.h * 0.085
      const tx = m.s('corner', 'tl') === 'tr' ? m.w - marg - (L.gw + pad) * s1 : marg + pad * s1
      const cx0 = z.cx - L.gw / 2
      const cy0 = m.h * (m.P ? 0.42 : 0.47)
      const oy1 = top + (L.bh / 2 + pad * 0.45) * s1
      scrim(c, z.cx, cy0, L.gw + size * 2, L.bh * 2.6, kIn * (1 - kD))
      c.save()
      c.translate(lerp(cx0, tx, kD), lerp(cy0, oy1, kD))
      const sc = lerp(1, s1, kD)
      c.scale(sc, sc)
      const bx = -pad
      const by = -L.bh / 2 - pad * 0.45
      const bW = L.gw + pad * 2
      const bH = L.bh + pad * 0.9
      if (kD > 0) {
        c.save()
        c.globalAlpha *= clamp(kD * 1.4)
        fillRR(c, bx, by, bW, bH, bH * 0.22, 'rgba(14,16,22,0.84)')
        strokeRR(c, bx, by, bW, bH, bH * 0.22, 'rgba(255,255,255,0.14)', Math.max(1, 1.2 / sc))
        c.restore()
      }
      if (num) {
        const pop = spring(T, 14, 0.45)
        c.save()
        c.translate(L.bw / 2, 0)
        c.scale(pop, pop)
        fillRR(c, -L.bw / 2, -L.bh / 2, L.bw, L.bh, size * 0.16, acc)
        text(c, num, 0, size * 0.03, { size: L.ns, weight: 900, fam: 'num', color: onColor(acc) })
        c.restore()
      }
      const x0 = L.bw + L.g
      const kT = m.k(0.08, 0.45, E.out4)
      c.save()
      c.beginPath()
      c.rect(x0 - size * 0.2, -L.bh * 0.62, L.wt + size * 0.5, L.bh * 1.24)
      c.clip()
      text(c, title, x0, (1 - kT) * L.bh * 0.9, { size, weight: 900, fam: 'sans', align: 'left', color: '#FFFFFF', shadow: HALO, blur: size * 0.2 })
      c.restore()
      const fade = 1 - clamp(kD * 2.2)
      if (fade > 0) {
        const kK = m.k(0.2, 0.4, E.out3)
        if (kick && kK > 0) text(c, kick, x0, -L.bh * 0.5 - size * 0.4, { size: size * 0.3, weight: 800, fam: 'sans', align: 'left', color: acc, ls: size * 0.08, shadow: HALO, blur: size * 0.12, a: kK * fade })
        const kU = m.k(0.32, 0.45, E.out3)
        if (kU > 0) fillRR(c, x0, L.bh * 0.5 + size * 0.06, L.wt * kU, Math.max(2, size * 0.09), size * 0.04, rgba(acc, fade))
      }
      const kS = m.k(tD + 0.62, 0.55, E.io2)
      if (kS > 0 && kS < 1) sheen(c, bx, by, bW, bH, kS, bH * 0.22)
      c.restore()
    }
  }),
  motion({
    id: 'kc-num-accent',
    name: '数字重音标题',
    cat: 'title',
    sec: 5,
    build: 1.9,
    note: '数字先单独砸到画面中间（白色，落地一震 + 一圈冲击波），随即一闪「换色」成强调色；然后数字往旁边让开，后半句（量词 + 标题，可换行）从数字背后被推出来、和数字并排站好，最后可以再出一行小字。横屏左右并排，竖屏上下叠放。「3 个方法」「90% 的人」「第 1 步」「5 年」这类数字开头的标题 / 观点',
    params: [P.text('num', '数字', '3'), P.text('text', '后半句（可换行）', '个方法\n让剪辑快一倍'), P.text('sub', '小字（可留空）', ''), SZ(), PY(0.47), P.accent('#FFD23F')],
    draw(m) {
      const { c, T, u } = m
      const acc = m.col('accent', '#FFD23F')
      const z = zone(m)
      const num = m.s('num').trim() || '1'
      const sub = m.s('sub').trim()
      const raw = m.s('text').replace(/\\n/g, '\n')
      const vertical = m.P
      const fit = (s: number): { s: number; ts: number; wN: number; lines: string[]; tw: number; th: number; gw: number } => {
        const ts = s * (vertical ? 0.3 : 0.27)
        const wN = measure(c, num, { size: s, weight: 900, fam: 'num' })
        const maxLine = vertical ? z.W * 0.9 : Math.max(z.W * 0.3, z.W * 0.92 - wN - s * 0.12)
        setFont(c, ts, 900, 'sans')
        const lines = raw
          .split('\n')
          .flatMap((p) => wrap(c, p, maxLine))
          .map((l) => l.trim())
          .filter(Boolean)
          .slice(0, 3)
        const tw = lines.length ? Math.max(...lines.map((l) => measure(c, l, { size: ts, weight: 900, fam: 'sans' }))) : 0
        const th = lines.length * ts * 1.22
        const gw = vertical ? Math.max(wN, tw) : wN + (tw ? s * 0.12 + tw : 0)
        return { s, ts, wN, lines, tw, th, gw }
      }
      let F = fit(u * (m.P ? 30 : 27) * kSz(m))
      if (F.gw > z.W * 0.94) F = fit((F.s * z.W * 0.94) / F.gw)
      const ns = F.s
      const cy = Y(m, 0.47)
      const numH = ns * 0.74
      const gap = ns * 0.12
      const has = F.lines.length > 0
      let nx1 = z.cx
      let ny1 = cy
      let txL = z.cx
      let tyTop = cy
      if (vertical) {
        const total = numH + (has ? gap + F.th : 0)
        ny1 = cy - total / 2 + numH / 2
        tyTop = ny1 + numH / 2 + gap
      } else {
        nx1 = z.cx - F.gw / 2 + F.wN / 2
        txL = nx1 + F.wN / 2 + gap
        tyTop = cy - F.th / 2
      }
      const kDrop = m.k(0, 0.3, E.out3)
      if (kDrop <= 0) return
      const kMove = has ? m.k(0.72, 0.5, E.io3) : 0
      const [sx, sy] = shakeAt(T, 0.3, ns * 0.025, 0.3)
      const nx = lerp(z.cx, nx1, kMove) + sx
      const ny = lerp(cy, ny1, kMove) + sy - (1 - kDrop) * ns * 0.45
      scrim(c, z.cx, cy, F.gw + ns * 0.6, (vertical ? numH + gap + F.th : Math.max(numH, F.th)) + ns * 0.5, kDrop)
      shock(c, nx, ny, seg(T, 0.3, 0.75), ns * 0.25, ns * 0.95, '#FFFFFF', u * 0.6)
      const fl = bell(seg(T, 0.46, 0.8))
      if (fl > 0) glow(c, nx, ny, ns * 0.9, acc, 0.5 * fl)
      const nCol = mixColor('#FFFFFF', acc, m.k(0.5, 0.14, E.lin))
      text(c, num, nx, ny + ns * 0.04, { size: ns * lerp(1.25, 1, kDrop), weight: 900, fam: 'num', color: nCol, shadow: HALO, blur: ns * 0.12, a: clamp(kDrop * 2) })
      if (has) {
        // 后半句从数字背后被推出来：裁在数字外沿之外
        const lh = F.ts * 1.22
        c.save()
        c.beginPath()
        if (vertical) c.rect(0, ny + numH / 2 + gap * 0.2, m.w, m.h)
        else c.rect(nx + F.wN / 2 + gap * 0.2, 0, m.w, m.h)
        c.clip()
        F.lines.forEach((line, i) => {
          const k = m.k(0.8 + i * 0.08, 0.5, E.out3)
          if (k <= 0) return
          const y = tyTop + lh * (i + 0.5)
          const o = { size: F.ts, weight: 900, fam: 'sans' as Fam, color: '#FFFFFF', shadow: HALO, blur: F.ts * 0.22 }
          if (vertical) text(c, line, z.cx, y - (1 - k) * (F.th + gap), o)
          else text(c, line, txL - (1 - k) * (F.tw + gap), y, { ...o, align: 'left' })
        })
        c.restore()
      }
      if (sub) {
        const k = m.k(1.35, 0.4, E.out3)
        const yb = vertical ? tyTop + F.th + u * 4 : cy + Math.max(numH, F.th) / 2 + u * 4.5
        if (k > 0) text(c, sub, z.cx, yb + (1 - k) * u * 2, { size: u * (m.P ? 3.6 : 3.2), weight: 600, fam: 'sans', color: 'rgba(255,255,255,0.88)', shadow: HALO, blur: u, a: k, maxW: z.W * 0.9 })
      }
    }
  }),
  motion({
    id: 'kc-arrow-focus',
    name: '双箭头夹击聚焦',
    cat: 'callout',
    sec: 4.5,
    build: 1.3,
    note: '两支粗箭头从目标两侧（左右 / 上下 / 斜对角）同时冲过来，冲过头一点再弹回、停在目标外沿；目标点亮一个转动的虚线圈和一枚标签，之后两支箭头一下一下往里「戳」，提示观众盯住这里。目标点（px / py）拖到画面里要指的东西上。指出按钮 / 数字 / 关键细节、「就是这个」、录屏教程点位',
    params: [
      ...at(0.5, 0.45),
      P.text('text', '标签（可留空）', '就是这里'),
      P.pick('dir', '箭头方向', 'h', [
        ['h', '左右夹击'],
        ['v', '上下夹击'],
        ['d', '斜向夹击']
      ]),
      P.num('rad', '目标大小', 8, 3, 25, 0.5),
      P.flag('ring', '目标虚线圈', true),
      P.accent('#FF4D4F')
    ],
    draw(m) {
      const { c, T, t, u } = m
      const acc = m.col('accent', '#FF4D4F')
      const [tx, ty] = TP(m, 0.5, 0.45)
      const r = u * clamp(m.n('rad', 8), 2, 40)
      const dir = m.s('dir', 'h')
      const angs = dir === 'v' ? [Math.PI / 2, -Math.PI / 2] : dir === 'd' ? [Math.PI / 4, (-3 * Math.PI) / 4] : [0, Math.PI]
      const len = u * (m.P ? 12.5 : 11.5)
      const lw = u * 1.3
      const gapR = r + u * 1.4
      // 到位后每 0.85 秒往里戳一下
      const poke = T > 1.1 ? Math.pow(Math.max(0, Math.sin(((t - 1.1) * TAU) / 0.85)), 3) * u * 1.6 : 0
      if (m.b('ring', true)) {
        const kR = m.k(0.3, 0.4, E.outBack)
        if (kR > 0) {
          const rr0 = r * lerp(1.45, 1, kR)
          glow(c, tx, ty, r * 1.7, acc, 0.22 * clamp(kR))
          c.save()
          c.globalAlpha *= clamp(kR)
          c.setLineDash([u * 1.5, u * 1.0])
          c.lineDashOffset = -t * u * 4
          c.strokeStyle = 'rgba(0,0,0,0.4)'
          c.lineWidth = u * 0.75
          c.beginPath()
          c.arc(tx, ty, rr0, 0, TAU)
          c.stroke()
          c.strokeStyle = acc
          c.lineWidth = u * 0.42
          c.beginPath()
          c.arc(tx, ty, rr0, 0, TAU)
          c.stroke()
          c.setLineDash([])
          c.restore()
        }
      }
      angs.forEach((a, i) => {
        const k = m.k(0.04 + i * 0.05, 0.45, E.outBack)
        if (k <= 0) return
        const d = (1 - k) * u * 30 - poke
        const ux = Math.cos(a)
        const uy = Math.sin(a)
        const tipX = tx - ux * (gapR + d)
        const tipY = ty - uy * (gapR + d)
        const pts: Pt[] = [
          [tipX - ux * len, tipY - uy * len],
          [tipX, tipY]
        ]
        c.save()
        c.globalAlpha *= clamp(k * 3)
        arrowPath(c, pts, 1, 'rgba(0,0,0,0.42)', lw + u * 0.7, lw * 3.2 + u * 0.9)
        arrowPath(c, pts, 1, acc, lw, lw * 3.2)
        c.restore()
      })
      const label = m.s('text').trim()
      const kL = label ? m.k(0.45, 0.35, E.outBack) : 0
      if (kL > 0) {
        const fs = u * (m.P ? 3.6 : 3.1)
        const lwid = measure(c, label, { size: fs, weight: 800, fam: 'sans' }) + fs * 1.4
        const lh = fs * 1.75
        let lx = tx
        let ly = ty - r - u * 5.5
        if (dir === 'v') {
          lx = tx + r + u * 4 + lwid / 2
          ly = ty
        } else if (dir === 'd') {
          lx = tx + r * 0.8 + lwid / 2
          ly = ty - r - u * 4.5
        }
        if (dir !== 'v' && ly - lh / 2 < m.h * 0.07) ly = ty + r + u * 5.5
        const [px, py] = keepIn(m, lx, ly, lwid, lh)
        c.save()
        c.translate(px, py)
        c.scale(kL, kL)
        pill(c, label, 0, 0, { size: fs, bg: acc, color: onColor(acc), weight: 800, align: 'center' })
        c.restore()
      }
    }
  }),
  motion({
    id: 'kc-pick-one',
    name: '多选一 反黑选中',
    cat: 'info',
    sec: 5.5,
    build: 3.3,
    note: '一排选项卡片依次弹出（横屏一行、竖屏一列），一道强调色选框在卡片之间快速跳动、越跳越慢，最后停在答案上：被选中的那张先闪一下灰、随即「反黑」成深色底白字 + 强调色描边和对勾，其余选项一起淡到很浅、原地锁住。「你是哪种类型」「我最后选了哪个」「五个方案里只有一个能用」、测试题揭晓',
    params: [
      P.text('text', '标题（可留空）', '你属于哪一种？'),
      P.text('items', '选项（| 分隔）', '拖延型|完美型|焦虑型|随缘型|计划型'),
      P.num('pick', '选中第几个', 4, 1, 8, 1),
      P.flag('scan', '先跳一圈再停', true),
      SZ(),
      PY(0.52),
      P.accent('#FFD23F')
    ],
    draw(m) {
      const { c, T, u } = m
      const acc = m.col('accent', '#FFD23F')
      const z = zone(m)
      const items = parseList(m.s('items')).slice(0, 8)
      const N = items.length
      if (!N) return
      const pick = clamp(Math.round(m.n('pick', 4)) - 1, 0, N - 1)
      const k0 = kSz(m)
      const row = !m.P && N <= 6
      const gap = u * (row ? 1.8 : 1.5)
      const cw = row ? Math.min(u * 32 * k0, (z.W * 0.94 - gap * (N - 1)) / N) : Math.min(z.W * 0.78, u * 62 * k0)
      const ch = row ? u * 14 * k0 : Math.min(u * 8.6 * k0, (m.h * 0.56 - gap * (N - 1)) / N)
      const longest = Math.max(...items.map((s) => measure(c, s, { size: 100, weight: 800, fam: 'sans' })))
      const fs = Math.min(ch * (row ? 0.3 : 0.42), (cw * 0.8 * 100) / Math.max(1, longest))
      const title = m.s('text').trim()
      const ts = u * (m.P ? 5.4 : 5) * k0
      const gh = row ? ch : N * ch + (N - 1) * gap
      const head = title ? ts * 2 : 0
      const gTop = Y(m, 0.52) - (head + gh) / 2
      const cTop = gTop + head
      const cards = items.map((_, i) => (row ? { x: z.cx + (i - (N - 1) / 2) * (cw + gap), y: cTop + ch / 2 } : { x: z.cx, y: cTop + i * (ch + gap) + ch / 2 }))
      // 选框跳动时刻：先跳一整圈再停到答案，越跳越慢
      const seq: number[] = []
      if (m.b('scan', true)) {
        for (let i = 0; i < N; i++) seq.push(i)
        for (let i = 0; i <= pick; i++) seq.push(i)
      } else seq.push(pick)
      const H = seq.length
      const times: number[] = []
      let tt = 0.45 + N * 0.07 + 0.35
      for (let j = 0; j < H; j++) {
        times.push(tt)
        tt += lerp(0.07, 0.27, H > 1 ? Math.pow(j / (H - 1), 2) : 1)
      }
      const tLand = times[H - 1] + 0.14
      const kOut = m.k(tLand, 0.3, E.out2)
      if (title) {
        const kT = m.k(0, 0.4, E.out3)
        if (kT > 0) text(c, title, z.cx, gTop + ts * 0.6 + (1 - kT) * u * 2, { size: ts, weight: 900, fam: 'sans', color: '#FFFFFF', shadow: HALO, blur: ts * 0.25, a: kT, maxW: z.W * 0.92 })
      }
      cards.forEach((p, i) => {
        const k = m.k(0.1 + i * 0.07, 0.42, E.outBack)
        if (k <= 0) return
        const chosen = i === pick
        const dim = chosen ? 1 : lerp(1, 0.18, kOut)
        const flash = chosen && T >= tLand && T < tLand + 0.04
        const kInv = chosen ? m.k(tLand + 0.04, 0.17, E.out3) : 0
        const bump = chosen ? 1 + 0.06 * bell(seg(T, tLand + 0.04, tLand + 0.42)) : 1
        const s = lerp(0.72, 1, k) * bump
        c.save()
        c.globalAlpha *= clamp(k * 2) * dim
        c.translate(p.x, p.y + (1 - clamp(k)) * u * 3)
        c.scale(s, s)
        card(c, -cw / 2, -ch / 2, cw, ch, u * 1.4, flash ? '#8E939B' : mixColor('#FFFFFF', INK, kInv))
        text(c, items[i], 0, u * 0.1, { size: fs, weight: 800, fam: 'sans', color: flash ? '#FFFFFF' : mixColor(INK, '#FFFFFF', kInv), maxW: cw * 0.86 })
        if (kInv > 0) strokeRR(c, -cw / 2 - u * 0.5, -ch / 2 - u * 0.5, cw + u, ch + u, u * 1.8, acc, u * 0.5 * kInv)
        c.restore()
      })
      let j = -1
      for (let q = 0; q < H; q++) if (T >= times[q]) j = q
      if (j >= 0 && T < tLand) {
        const cur = cards[seq[j]]
        const pv = j > 0 ? cards[seq[j - 1]] : cur
        const kk = E.out3(clamp((T - times[j]) / 0.06))
        const x = lerp(pv.x, cur.x, kk)
        const y = lerp(pv.y, cur.y, kk)
        fillRR(c, x - cw / 2, y - ch / 2, cw, ch, u * 1.4, rgba(acc, 0.16))
        strokeRR(c, x - cw / 2 - u * 0.6, y - ch / 2 - u * 0.6, cw + u * 1.2, ch + u * 1.2, u * 1.9, acc, u * 0.55)
      }
      const kC = m.k(tLand + 0.16, 0.32, E.outBack)
      if (kC > 0) {
        const p = cards[pick]
        const br = u * (m.P ? 2.6 : 2.3)
        c.save()
        c.translate(p.x + cw / 2 - u * 0.4, p.y - ch / 2 + u * 0.4)
        c.scale(kC, kC)
        dot(c, 0, 0, br, acc)
        check(c, 0, br * 0.05, br * 1.1, m.k(tLand + 0.26, 0.25), onColor(acc), br * 0.24)
        c.restore()
      }
    }
  }),
  motion({
    id: 'kc-converge',
    name: '多源汇聚',
    cat: 'info',
    sec: 6,
    build: 3,
    note: '几个来源标签排在一侧，一条条贝塞尔曲线从每个来源依次「描」向右边的汇点；线画完后一颗发光胶囊顺着线滑进汇点，每到一颗汇点就鼓一下、荡开一圈波纹，汇点亮出名字和一行小字，之后线上一直有光点缓缓流向汇点。「文档 / 网页 / 表格 → 知识库」「多个渠道 → 一个结论」「各方信息汇总」、数据源 / 流量来源讲解',
    params: [
      P.text('items', '来源（| 分隔）', '文档|网页|表格|聊天记录'),
      P.text('text', '汇点名字', '知识库'),
      P.text('sub', '汇点小字（可留空）', '一处检索 处处可用'),
      P.flag('flow', '持续流动', true),
      SZ(),
      P.accent('#7C9CFF')
    ],
    draw(m) {
      const { c, T, t, u } = m
      const acc = m.col('accent', '#7C9CFF')
      const z = zone(m)
      const items = parseList(m.s('items')).slice(0, 6)
      const N = items.length
      if (!N) return
      const k0 = kSz(m)
      const fs = u * (m.P ? 3.6 : 3.1) * k0
      const chipH = fs * 2.1
      const tw = Math.max(...items.map((s) => measure(c, s, { size: fs, weight: 700, fam: 'sans' })))
      const chipW = Math.min(z.W * 0.36, tw + fs * 2.6)
      const hubR = u * (m.P ? 11 : 10) * k0
      const mid = m.h * (m.P ? 0.47 : 0.5)
      const span = Math.min(m.h * (m.P ? 0.42 : 0.66), N * chipH * 1.9)
      const sx = z.L + chipW / 2 + u * (m.P ? 0 : 3)
      const hx = m.P ? z.R - hubR - u * 2 : Math.min(z.R - hubR - u * 6, z.cx + z.W * 0.24)
      const srcs = items.map((_, i) => ({ x: sx, y: N > 1 ? mid - span / 2 + (span * i) / (N - 1) : mid }))
      const paths = srcs.map((p) => {
        const x0 = p.x + chipW / 2 + u * 0.6
        const x1 = hx - hubR - u * 0.8
        const dx = x1 - x0
        return cubicPts([x0, p.y], [x0 + dx * 0.55, p.y], [x1 - dx * 0.45, mid], [x1, mid], 40)
      })
      const tP = (i: number): number => 0.45 + i * 0.18
      const tC = (i: number): number => tP(i) + 0.6
      const tA = (i: number): number => tC(i) + 0.6
      paths.forEach((pts, i) => {
        const k = m.k(tP(i), 0.55, E.io2)
        if (k <= 0) return
        polyline(c, pts, k, 'rgba(0,0,0,0.35)', u * 1.05)
        polyline(c, pts, k, rgba(acc, 0.9), u * 0.55)
      })
      if (m.b('flow', true) && T > tA(N - 1)) {
        const kf = m.k(tA(N - 1), 0.5)
        paths.forEach((pts, i) => {
          for (let q = 0; q < 2; q++) {
            const ph = fract(t / 1.9 + q * 0.5 + i * 0.17)
            const { p } = pointAt(pts, ph)
            const a = bell(ph) * 0.85 * kf
            glow(c, p[0], p[1], u * 1.8, acc, a * 0.6)
            dot(c, p[0], p[1], u * 0.42, rgba('#FFFFFF', a))
          }
        })
      }
      paths.forEach((pts, i) => {
        const k = m.k(tC(i), 0.6, E.io2)
        if (k <= 0 || k >= 1) return
        const { p, ang } = pointAt(pts, k)
        glow(c, p[0], p[1], u * 3.2, acc, 0.55)
        c.save()
        c.translate(p[0], p[1])
        c.rotate(ang)
        fillRR(c, -u * 1.9, -u * 0.8, u * 3.8, u * 1.6, u * 0.8, '#FFFFFF')
        c.restore()
      })
      srcs.forEach((p, i) => {
        const k = m.k(0.1 + i * 0.1, 0.38, E.outBack)
        if (k <= 0) return
        const s = lerp(0.7, 1, k)
        const dX = -chipW / 2 + fs * 1.0
        c.save()
        c.globalAlpha *= clamp(k * 2)
        c.translate(p.x, p.y)
        c.scale(s, s)
        glass(c, -chipW / 2, -chipH / 2, chipW, chipH, chipH * 0.5, { a: 0.8, tint: '#141821' })
        const lit = bell(seg(T, tC(i) - 0.1, tC(i) + 0.45))
        if (lit > 0) glow(c, dX, 0, fs * 1.4, acc, 0.7 * lit)
        dot(c, dX, 0, fs * 0.28, acc)
        text(c, items[i], -chipW / 2 + fs * 1.6, fs * 0.04, { size: fs, weight: 700, fam: 'sans', align: 'left', color: '#FFFFFF', maxW: chipW - fs * 2.3 })
        c.restore()
      })
      const kH = m.k(0.3, 0.5, E.outBack)
      if (kH <= 0) return
      let bump = 0
      for (let i = 0; i < N; i++) bump += 0.12 * bell(seg(T, tA(i), tA(i) + 0.3))
      const R = hubR * kH * (1 + bump)
      glow(c, hx, mid, R * 2.1, acc, 0.35)
      for (let i = 0; i < N; i++) shock(c, hx, mid, seg(T, tA(i), tA(i) + 0.7), R, R * 1.9, acc, u * 0.5)
      c.fillStyle = radial(c, hx - R * 0.3, mid - R * 0.35, R * 0.1, R * 1.25, [shade(acc, 0.35), acc, shade(acc, -0.35)])
      c.beginPath()
      c.arc(hx, mid, Math.max(0.5, R), 0, TAU)
      c.fill()
      c.strokeStyle = 'rgba(255,255,255,0.5)'
      c.lineWidth = u * 0.35
      c.stroke()
      const name = m.s('text').trim()
      const kN = m.k(tA(0), 0.4, E.out3)
      if (name && kN > 0) {
        const ns = Math.min(R * 0.42, (R * 1.55 * 100) / Math.max(1, measure(c, name, { size: 100, weight: 900, fam: 'sans' })))
        text(c, name, hx, mid + u * 0.2, { size: ns, weight: 900, fam: 'sans', color: onColor(acc), a: kN })
      }
      const sub = m.s('sub').trim()
      const kS = m.k(tA(N - 1), 0.4, E.out3)
      if (sub && kS > 0) {
        const room = Math.max(u * 10, 2 * Math.min(hx - z.L, z.R - hx) - u * 2)
        text(c, sub, hx, mid + hubR + u * 4 + (1 - kS) * u * 1.5, { size: fs * 0.95, weight: 600, fam: 'sans', color: 'rgba(255,255,255,0.88)', shadow: HALO, blur: fs * 0.3, a: kS, maxW: room })
      }
    }
  })
]
