/**
 * 叙事排版 风格8「正中字阵」的 MG 演示（2026-12-12）：这一风格的 MG 只在全屏段出现（硬切进、硬切出），主画面上只有文字。
 * 按测试片《3 Years Of Clothing Brand Experience In 13 Minutes》的内容做（产品、细分市场、品类、目标客户、换位思考、意见、真朋友、
 * 客气话、回到画板、喜欢 / 讨厌、做 → 问 → 改、就这么简单），换了题材挑意思最接近的那种、字照着这期改写。
 * 素净版：细线 + 淡色填充 + 字，不用底板；设计坐标 100 × 62.5（startDemo）。
 */
import { c01, E, lerp, type Box, type Ctx, type DemoData, type Geo, type Pen } from './pushKit'
import { arc, dot, fillPoly, its, labIn, ln, personIcon, rect, seq, startDemo, TAU, type K as KT, type V } from './premiumMg'

export const MG8_KINDS = [
  'bCore', 'bNiche', 'bShelf', 'bTarget', 'bSwap', 'bScale', 'bFriends', 'bFunnel', 'bSketch', 'bLikeDislike', 'bLoop', 'bSimple'
] as const
export type Mg8Kind = (typeof MG8_KINDS)[number]
const SET: ReadonlySet<string> = new Set(MG8_KINDS)
export const isMg8 = (k: string): k is Mg8Kind => SET.has(k)

export const MG8_DEFAULTS: Record<Mg8Kind, DemoData> = {
  bCore: { a: '产品', b: '就是一切', items: ['包装', '营销', '渠道', '价格'] },
  bNiche: { a: '整个市场', b: '你的细分', note: '只做一小块' },
  bShelf: { items: ['运动服', '街头服', '宗教服饰'], note: '先选一个品类' },
  bTarget: { a: '卖给对的那个人', note: '想穿你衣服的人' },
  bSwap: { items: ['做衣服的你', '买衣服的人'], a: '把自己当成买家' },
  bScale: { items: ['你的意见', '买家的意见'], note: '买家说了算' },
  bFriends: { items: ['太普通', '我不会买', '颜色不对'], a: '找三四个真朋友', note: '敢当面说难听的' },
  bFunnel: { items: ['说好', '真掏钱'], note: '客气话不算数' },
  bSketch: { a: '回到画板', note: '拿张纸画出来' },
  bLikeDislike: { items: ['喜欢什么', '讨厌什么'], a: '问清楚两件事' },
  bLoop: { items: ['做出来', '问真话', '改'], note: '一直转到对为止' },
  bSimple: { items: ['选一个细分', '卖给对的人', '听真话再改'], a: '就这么简单' }
}

/** 衣架：钩子 + 三角 */
function hanger(K: KT, x: number, y: number, s: number, r: number, color?: string): void {
  ln(K, arc(x, y - s * 0.62, s * 0.12, s * 0.12, Math.PI * 1.05, Math.PI * 2.3), { r, color })
  ln(K, [[x, y - s * 0.5], [x + s * 0.62, y], [x - s * 0.62, y], [x, y - s * 0.5]], { r, color })
}
/** T 恤轮廓（设计坐标，中心 x、领口 y、宽 w） */
function teePath(x: number, y: number, w: number): V[] {
  const h = w * 0.95
  return [
    [x - w * 0.16, y], [x - w * 0.5, y + h * 0.12], [x - w * 0.62, y + h * 0.38], [x - w * 0.42, y + h * 0.46], [x - w * 0.34, y + h * 0.3],
    [x - w * 0.34, y + h], [x + w * 0.34, y + h], [x + w * 0.34, y + h * 0.3], [x + w * 0.42, y + h * 0.46], [x + w * 0.62, y + h * 0.38],
    [x + w * 0.5, y + h * 0.12], [x + w * 0.16, y], [x, y + h * 0.12], [x - w * 0.16, y]
  ]
}

export function drawMg8(c: Ctx, kind: Mg8Kind, b0: Box, d0: DemoData, p: number, t: number, pen: Pen, g: Geo): void {
  const def = MG8_DEFAULTS[kind]
  const { K, d } = startDemo(c, b0, d0, def, p, t, pen, g)
  const still = p >= 1
  c.save()
  switch (kind) {
    case 'bCore': {
      // 正中一个圆写「产品」，周围几样东西绕着它转，慢慢变淡；下面一行「就是一切」
      const L = its(d, def, 6)
      const pc = E.out(c01(p * 1.5))
      ln(K, arc(50, 28, 11, 11), { r: pc, color: pen.accent })
      labIn(K, seq(K, 0, 3), d.a ?? '', 50, 28, 5.2, { kind: 'big', acc: true }, 'fade')
      ln(K, arc(50, 28, 23, 15), { r: E.out(seq(K, 1, 3)), color: pen.soft, dash: true })
      L.forEach((s, i) => {
        const a = (i / L.length) * TAU - Math.PI / 2 + (still ? t * 0.18 : 0)
        const pp = seq(K, 1 + i * 0.4, 3 + L.length * 0.4)
        labIn(K, pp, s, 50 + Math.cos(a) * 23, 28 + Math.sin(a) * 15, 3, { alpha: 0.55 }, 'fade')
      })
      labIn(K, seq(K, 2.5, 3.5), d.b ?? '', 50, 54, 4.2, {}, 'rise')
      break
    }
    case 'bNiche': {
      // 一个大圆（整个市场）切成八块，只有一块亮起来、往外移一点
      const pr = E.out(c01(p * 1.4))
      ln(K, arc(40, 30, 20, 20), { r: pr })
      for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; ln(K, [[40, 30], [40 + Math.cos(a) * 20, 30 + Math.sin(a) * 20]], { r: E.out(seq(K, 1 + i * 0.1, 3)), color: pen.soft }) }
      const out = E.out(seq(K, 2, 3)) * (3 + (still ? Math.sin(t * 1.4) * 0.6 : 0))
      const a0 = -Math.PI / 4
      const a1 = 0
      const mx = Math.cos((a0 + a1) / 2) * out
      const my = Math.sin((a0 + a1) / 2) * out
      const wedge: V[] = [[40 + mx, 30 + my], ...arc(40 + mx, 30 + my, 20, 20, a0, a1, 12)]
      fillPoly(K, wedge, pen.accent, 0.28 * seq(K, 2, 3))
      ln(K, [...wedge, wedge[0]!], { r: E.out(seq(K, 2, 3)), color: pen.accent })
      labIn(K, seq(K, 0, 3), d.a ?? '', 40, 56, 3.4, { alpha: 0.75 }, 'fade')
      ln(K, [[62 + mx, 22 + my], [72, 16]], { r: E.out(seq(K, 2.4, 3)), color: pen.accent })
      labIn(K, seq(K, 2.4, 3), d.b ?? '', 82, 14, 4.2, { kind: 'big', acc: true }, 'left')
      if (d.note) labIn(K, seq(K, 3, 3.4), d.note, 82, 22, 3, { alpha: 0.8 }, 'fade')
      break
    }
    case 'bShelf': {
      // 一根横杆上挂三个衣架，一个个挂上去；最后亮一个
      const L = its(d, def, 4)
      const n = L.length
      ln(K, [[8, 12], [92, 12]], { r: E.out(c01(p * 2)) })
      L.forEach((s, i) => {
        const x = 50 + (i - (n - 1) / 2) * (80 / n)
        const pp = seq(K, i, n + 1)
        const drop = (1 - E.back(pp)) * 6
        hanger(K, x, 30 - drop, 18, E.out(pp), i === 0 ? pen.accent : undefined)
        if (still && i === 0) ln(K, teePath(x, 31, 22), { color: pen.accent, w: 0.8 })
        labIn(K, c01(pp * 1.3 - 0.3), s, x, 48, 3.6, { acc: i === 0 }, 'rise')
      })
      if (d.note) labIn(K, seq(K, n, n + 1), d.note, 50, 58, 3, { alpha: 0.75 }, 'fade')
      break
    }
    case 'bTarget': {
      // 一片小人（人群）里，一个圈慢慢收到其中一个人身上
      const cols = 7
      const rows = 3
      let k = 0
      for (let r = 0; r < rows; r++) for (let q = 0; q < cols; q++) {
        const x = 14 + q * 12
        const y = 20 + r * 14
        const hi = r === 1 && q === 4
        const pp = seq(K, k * 0.12, 4)
        c.save(); c.globalAlpha *= pp * (hi ? 1 : 0.45); personIcon(K, x, y, 8, hi ? pen.accent : undefined); c.restore()
        k++
      }
      const tp = E.inOut(seq(K, 2.6, 4))
      const R = lerp(30, 6.5, tp) + (still ? Math.sin(t * 2) * 0.4 : 0)
      ln(K, arc(62, 31, R, R), { r: c01(tp * 2), color: pen.accent })
      for (const a of [0, Math.PI / 2, Math.PI, Math.PI * 1.5]) ln(K, [[62 + Math.cos(a) * (R + 1.5), 31 + Math.sin(a) * (R + 1.5)], [62 + Math.cos(a) * (R + 4), 31 + Math.sin(a) * (R + 4)]], { r: tp, color: pen.accent })
      labIn(K, seq(K, 3.4, 4), d.a ?? '', 50, 4, 3.8, { acc: true }, 'fade')
      if (d.note) labIn(K, seq(K, 3.8, 4.2), d.note, 50, 59, 3, { alpha: 0.8 }, 'fade')
      break
    }
    case 'bSwap': {
      // 左边「做衣服的你」、右边「买衣服的人」，两道弧形箭头换位置
      const L = its(d, def, 2)
      const sw = still ? 0.5 - 0.5 * Math.cos(t * 0.9) : 0
      const xa = lerp(24, 76, sw)
      const xb = lerp(76, 24, sw)
      c.save(); c.globalAlpha *= E.out(seq(K, 0, 3)); personIcon(K, xa, 34, 16); c.restore()
      c.save(); c.globalAlpha *= E.out(seq(K, 0.5, 3)); personIcon(K, xb, 34, 16, pen.accent); c.restore()
      labIn(K, seq(K, 1, 3), L[0] ?? '', xa, 46, 3.4, {}, 'fade')
      labIn(K, seq(K, 1.3, 3), L[1] ?? '', xb, 46, 3.4, { acc: true }, 'fade')
      ln(K, arc(50, 26, 20, 9, Math.PI * 1.1, Math.PI * 1.9), { r: E.out(seq(K, 1.8, 3)), color: pen.soft, arrow: true })
      ln(K, arc(50, 26, 20, 9, Math.PI * 0.1, Math.PI * 0.9), { r: E.out(seq(K, 2.1, 3)), color: pen.soft, arrow: true })
      labIn(K, seq(K, 2.6, 3), d.a ?? '', 50, 57, 4, { kind: 'big', acc: true }, 'rise')
      break
    }
    case 'bScale': {
      // 天平：左盘「你的意见」轻、翘起来；右盘「买家的意见」重、沉下去
      const L = its(d, def, 2)
      const tilt = E.inOut(seq(K, 1.6, 3)) * 0.22 + (still ? Math.sin(t * 1.3) * 0.015 : 0)
      const cx = 50
      const cy = 18
      ln(K, [[cx, cy], [cx, 50]], { r: E.out(c01(p * 2)) })
      ln(K, [[cx - 10, 50], [cx + 10, 50]], { r: E.out(c01(p * 2)) })
      const ex = Math.cos(tilt) * 30
      const ey = Math.sin(tilt) * 30
      ln(K, [[cx - ex, cy - ey], [cx + ex, cy + ey]], { r: E.out(seq(K, 0.6, 3)) })
      const pan = (x: number, y: number, s: string, acc: boolean, pp: number): void => {
        ln(K, [[x, y], [x - 9, y + 12], [x + 9, y + 12], [x, y]], { r: E.out(pp), color: acc ? pen.accent : pen.soft })
        ln(K, arc(x, y + 12, 9, 2.4, 0, Math.PI), { r: E.out(pp), color: acc ? pen.accent : undefined })
        labIn(K, pp, s, x, y + 19, 3.4, { acc }, 'fade')
      }
      pan(cx - ex, cy - ey, L[0] ?? '', false, seq(K, 1, 3))
      pan(cx + ex, cy + ey, L[1] ?? '', true, seq(K, 1.3, 3))
      dot(K, cx, cy, 1, pen.ink)
      if (d.note) labIn(K, seq(K, 2.6, 3), d.note, 50, 6, 3.6, { acc: true }, 'fade')
      break
    }
    case 'bFriends': {
      // 三四个人，每个人头上冒一句不客气的真话
      const L = its(d, def, 4)
      const n = Math.max(3, L.length)
      for (let i = 0; i < n; i++) {
        const x = 50 + (i - (n - 1) / 2) * (76 / n)
        const pp = seq(K, i * 0.7, n * 0.7 + 1.4)
        c.save(); c.globalAlpha *= E.out(pp); personIcon(K, x, 48, 14, i === 1 ? pen.accent : undefined); c.restore()
        const s = L[i]
        if (!s) continue
        const bp = c01(pp * 1.6 - 0.5)
        const bob = still ? Math.sin(t * 1.5 + i) * 0.6 : 0
        const w = Math.max(12, Array.from(s).length * 4.4 + 4)
        if (bp > 0) {
          K.pen.box(K.c, { x: K.a.x + (x - w / 2) * K.k, y: K.a.y + (22 + bob) * K.k, w: w * K.k * E.back(bp), h: 8 * K.k }, K.u, { fill: 'none', r: 3 * K.k })
          ln(K, [[x - 1.5, 30 + bob], [x - 0.5, 33 + bob], [x + 1.5, 30 + bob]], { r: bp, color: pen.soft })
        }
        labIn(K, c01(bp * 1.4 - 0.3), s, x, 26 + bob, 3, { acc: i === 1 }, 'fade')
      }
      labIn(K, seq(K, 0, 3), d.a ?? '', 50, 5, 4, { kind: 'big' }, 'fade')
      if (d.note) labIn(K, seq(K, 2.8, 3.2), d.note, 50, 60, 3, { alpha: 0.8 }, 'fade')
      break
    }
    case 'bFunnel': {
      // 漏斗：上面一大片「说好」的点，往下漏，最后只剩几颗「真掏钱」
      const L = its(d, def, 2)
      const pf = E.out(c01(p * 1.5))
      ln(K, [[22, 12], [78, 12], [56, 40], [56, 52], [44, 52], [44, 40], [22, 12]], { r: pf })
      for (let i = 0; i < 24; i++) {
        const x = 26 + (i % 12) * 4.4 + (Math.floor(i / 12) % 2) * 2
        const y = 7 - Math.floor(i / 12) * 3.2
        dot(K, x, y, 0.9, pen.ink, 0.5 * seq(K, 0.5 + i * 0.03, 3))
      }
      const fall = still ? (t * 0.4) % 1 : E.inOut(seq(K, 1.6, 3))
      for (let i = 0; i < 3; i++) { const u0 = (fall + i * 0.33) % 1; dot(K, 50 + (i - 1) * 2, lerp(16, 50, u0), 1.1, pen.accent, seq(K, 1.6, 3)) }
      labIn(K, seq(K, 0.5, 3), L[0] ?? '', 88, 8, 3.8, {}, 'fade')
      labIn(K, seq(K, 2.2, 3), L[1] ?? '', 72, 48, 4, { kind: 'big', acc: true }, 'left')
      if (d.note) labIn(K, seq(K, 2.7, 3.1), d.note, 50, 60, 3.2, { alpha: 0.85 }, 'fade')
      break
    }
    case 'bSketch': {
      // 一张纸，铅笔把一件 T 恤一笔笔画出来，画完在旁边写两行字
      const pp = E.out(c01(p * 1.8))
      ln(K, rect(12, 6, 44, 52), { r: pp, color: pen.soft })
      const tee = teePath(34, 14, 26)
      const dr = still ? 1 : E.inOut(seq(K, 1, 3))
      ln(K, tee, { r: dr, color: pen.accent })
      if (!still || (t * 0.5) % 1 < 0.6) {
        const q = tee[Math.min(tee.length - 1, Math.floor(dr * (tee.length - 1)))]!
        ln(K, [[q[0], q[1]], [q[0] + 6, q[1] - 6]], { color: pen.ink, w: 1.6 })
      }
      for (let i = 0; i < 3; i++) ln(K, [[18, 46 + i * 3.5], [lerp(18, 50, seq(K, 2 + i * 0.2, 3)), 46 + i * 3.5]], { color: pen.soft })
      labIn(K, seq(K, 0.5, 3), d.a ?? '', 78, 26, 5, { kind: 'big', acc: true }, 'left')
      if (d.note) labIn(K, seq(K, 2.4, 3), d.note, 78, 36, 3.2, { alpha: 0.85 }, 'fade')
      break
    }
    case 'bLikeDislike': {
      // 两栏：✓ 喜欢什么 / ✕ 讨厌什么，中间一条细线；每栏下面三条空线一条条拉出来（等着填）
      const L = its(d, def, 2)
      ln(K, [[50, 14], [50, 54]], { r: E.out(c01(p * 2)), color: pen.soft })
      const col = (x: number, mark: 'check' | 'cross', s: string, acc: boolean, i0: number): void => {
        const pp = seq(K, i0, 4)
        if (mark === 'check') ln(K, [[x - 18, 18], [x - 15.5, 21], [x - 11, 15]], { r: E.out(pp), color: acc ? pen.accent : pen.ink, w: 1.4 })
        else { ln(K, [[x - 17.5, 15.5], [x - 12, 21]], { r: E.out(pp), w: 1.4 }); ln(K, [[x - 12, 15.5], [x - 17.5, 21]], { r: E.out(pp), w: 1.4 }) }
        labIn(K, pp, s, x + 2, 18, 4, { kind: 'big', acc }, 'left')
        for (let j = 0; j < 3; j++) ln(K, [[x - 18, 30 + j * 8], [lerp(x - 18, x + 18, E.out(seq(K, i0 + 0.6 + j * 0.25, 4))), 30 + j * 8]], { color: pen.soft, dash: true })
      }
      col(26, 'check', L[0] ?? '', true, 0.5)
      col(74, 'cross', L[1] ?? '', false, 1.2)
      labIn(K, seq(K, 0, 4), d.a ?? '', 50, 6, 3.4, { alpha: 0.85 }, 'fade')
      break
    }
    case 'bLoop': {
      // 三个节点在一个圆上（做出来 → 问真话 → 改），一颗亮点一直绕着转
      const L = its(d, def, 4)
      const n = L.length
      const R = 17
      ln(K, arc(50, 30, R + 6, R, -Math.PI / 2, -Math.PI / 2 + TAU * E.out(c01(p * 1.4))), { color: pen.soft })
      L.forEach((s, i) => {
        const a = -Math.PI / 2 + (i / n) * TAU
        const x = 50 + Math.cos(a) * (R + 6)
        const y = 30 + Math.sin(a) * R
        const pp = seq(K, 0.6 + i * 0.5, 3)
        dot(K, x, y, 1.4, i === n - 1 ? pen.accent : pen.ink, E.out(pp))
        labIn(K, pp, s, x + Math.cos(a) * 11, y + Math.sin(a) * 6.5, 3.8, { kind: 'big', acc: i === n - 1 }, 'fade')
        const am = a + Math.PI / n
        ln(K, arc(50, 30, R + 6, R, am - 0.12, am + 0.12, 6), { r: E.out(c01(pp * 1.4 - 0.4)), color: pen.accent, arrow: true })
      })
      if (still || p > 0.6) { const a = -Math.PI / 2 + (still ? t * 0.9 : 0); dot(K, 50 + Math.cos(a) * (R + 6), 30 + Math.sin(a) * R, 1, pen.accent) }
      if (d.note) labIn(K, seq(K, 2.4, 3), d.note, 50, 59, 3.2, { alpha: 0.85 }, 'fade')
      break
    }
    case 'bSimple': {
      // 三行打勾，最后一个大字「就这么简单」
      const L = its(d, def, 4)
      L.forEach((s, i) => {
        const y = 12 + i * 10
        const pp = seq(K, i, L.length + 1.4)
        ln(K, [[22, y], [24.5, y + 2.6], [29, y - 3]], { r: E.out(c01(pp * 1.6 - 0.2)), color: pen.accent, w: 1.4 })
        labIn(K, pp, s, 34, y, 3.6, { align: 'left' }, 'left')
      })
      const pb = seq(K, L.length + 0.4, L.length + 1.4)
      ln(K, [[22, 14 + L.length * 10 - 3], [lerp(22, 78, E.out(pb)), 14 + L.length * 10 - 3]], { color: pen.soft })
      labIn(K, pb, d.a ?? '', 50, 14 + L.length * 10 + 6, 6, { kind: 'big', acc: true }, 'rise')
      break
    }
  }
  c.restore()
}
