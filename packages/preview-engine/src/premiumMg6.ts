/**
 * 叙事排版 风格6 的 MG 演示：按 TED-Ed《Symbiosis: A surprising tale of species cooperation》字幕做
 * （共生、克拉克星鸟和槐芭椑、松鼠和熊、埋种子、三角定位、互相适应）。
 * 风格6 的 MG 多半放在小窗旁边（一块偏窄的地方），所以每种都画得元素少、字大。素净版规则同前。
 */
import { c01, E, lerp, type Box, type Ctx, type DemoData, type Geo, type Pen } from './pushKit'
import { arc, dot, fillPoly, fmt, its, lab, labIn, ln, nums, seq, startDemo, TAU, type K, type V } from './premiumMg'

export const MG6_KINDS = [
  'sDef', 'sBeeFlower', 'sDepend', 'sPair', 'sMountains', 'sCanopy', 'sCone', 'sSquirrel', 'sBear', 'sGiveBack',
  'sBeak', 'sPouch', 'sCache', 'sNinety', 'sSeasons', 'sTriangulate', 'sSprout', 'sEvolve', 'sTopCones', 'sCycle'
] as const
export type Mg6Kind = (typeof MG6_KINDS)[number]
const SET: ReadonlySet<string> = new Set(MG6_KINDS)
export const isMg6 = (k: string): k is Mg6Kind => SET.has(k)

export const MG6_DEFAULTS: Record<Mg6Kind, DemoData> = {
  sDef: { a: '共生', items: ['物种 A', '物种 B'] },
  sBeeFlower: { items: ['蜜蜂', '花'] },
  sDepend: { a: '相互依赖' },
  sPair: { items: ['克拉克星鸟', '槐芭椑'] },
  sMountains: { items: ['怀俄明', '蒙大拿', '西部山区'] },
  sCanopy: { a: '大树冠', note: '给灌木和动物遮挡' },
  sCone: { a: '毬果', note: '蛋白质很多' },
  sSquirrel: { items: ['咬下毬果', '掉到地上', '埋进土堆'] },
  sBear: { a: '熊来翻贝丘' },
  sGiveBack: { items: ['种子', '种树'], note: '不止一方喂另一方' },
  sBeak: { a: '厉害的喙', note: '啄下毬果、拔出种子' },
  sPouch: { nums: [80], unit: '颗', note: '嘴里一次存' },
  sCache: { nums: [9], unit: '颗', note: '一英寸深的小洞' },
  sNinety: { nums: [90000], unit: '颗', note: '一个秋天' },
  sSeasons: { items: ['秋 · 埋', '冬 · 找', '春 · 找'] },
  sTriangulate: { items: ['树', '残根', '岩石'], note: '记住埋在哪' },
  sSprout: { a: '没取回的种子', b: '长成新树' },
  sEvolve: { items: ['星鸟 · 长而硬的喙', '槐芭 · 枝条朝上'] },
  sTopCones: { a: '毬果长在最顶上', note: '星鸟一飞过就能吃到' },
  sCycle: { items: ['星鸟', '种子', '新树', '毬果'] }
}

function bird(K: K, x: number, y: number, s: number, flap = 0, col?: string): void {
  ln(K, [[x - s, y], [x - s * 0.2, y - s * 0.3], [x + s * 0.6, y - s * 0.2], [x + s, y - s * 0.05], [x + s * 0.6, y + s * 0.15], [x - s * 0.2, y + s * 0.2], [x - s, y]], { color: col })
  ln(K, [[x - s * 0.1, y - s * 0.2], [x - s * 0.5, y - s * (0.8 + flap * 0.5)], [x + s * 0.3, y - s * 0.25]], { color: K.pen.sub })
  dot(K, x + s * 0.55, y - s * 0.1, 0.4, K.pen.ink)
}
function pine(K: K, x: number, y: number, s: number, r = 1): void {
  ln(K, [[x, y], [x, y - s * 0.3]], { r })
  ln(K, [[x - s * 0.5, y - s * 0.3], [x, y - s * 1.1], [x + s * 0.5, y - s * 0.3], [x - s * 0.5, y - s * 0.3]], { r, color: K.pen.accent })
  ln(K, [[x - s * 0.36, y - s * 0.6], [x + s * 0.36, y - s * 0.6]], { r, color: K.pen.soft })
}
function cone(K: K, x: number, y: number, s: number): void {
  ln(K, [[x, y - s], [x + s * 0.55, y - s * 0.2], [x, y + s], [x - s * 0.55, y - s * 0.2], [x, y - s]])
  for (let i = -1; i <= 1; i++) ln(K, [[x - s * 0.45, y + i * s * 0.35], [x + s * 0.45, y + i * s * 0.35 - s * 0.15]], { color: K.pen.soft })
}

export function drawMg6(c: Ctx, kind: Mg6Kind, b0: Box, d0: DemoData, p: number, t: number, pen: Pen, g: Geo): void {
  const def = MG6_DEFAULTS[kind]
  const { K, d } = startDemo(c, b0, d0, def, p, t, pen, g)
  const still = p >= 1
  c.save()
  switch (kind) {
    case 'sDef': {
      const L = its(d, def, 2)
      // 两个圆慢慢靠拢、重叠的那一块淡淡地亮
      const m = E.inOut(c01(p * 1.2))
      const off = lerp(26, 13, m) + (still ? Math.sin(t * 1.2) * 0.8 : 0)
      ln(K, arc(50 - off, 30, 18, 18), { color: pen.ink }); ln(K, arc(50 + off, 30, 18, 18), { color: pen.accent })
      if (m > 0.8) fillPoly(K, arc(50, 30, Math.max(1, 18 - off) * 0.9, 16), pen.accent, 0.12)
      labIn(K, seq(K, 0, 3), L[0] ?? '', 50 - off - 8, 30, 3.4, {}, 'fade')
      labIn(K, seq(K, 1, 3), L[1] ?? '', 50 + off + 8, 30, 3.4, {}, 'fade')
      labIn(K, seq(K, 2, 3), d.a ?? '', 50, 56, 5, { kind: 'big', acc: true }, 'rise')
      break
    }
    case 'sBeeFlower': {
      const L = its(d, def, 2)
      // 花：五瓣细线；蜜蜂沿一条 8 字绕着花飞
      const pp = E.out(c01(p * 1.4))
      for (let i = 0; i < 5; i++) { const an = (i / 5) * TAU; ln(K, arc(64 + Math.cos(an) * 5, 30 + Math.sin(an) * 5, 4, 4), { r: pp, color: pen.accent }) }
      dot(K, 64, 30, 1.6, pen.accent, pp)
      ln(K, [[64, 36], [64, 54]], { r: pp, color: pen.soft })
      const a = still ? t * 1.4 : p * 4
      const bx = 40 + Math.sin(a) * 10, by = 24 + Math.sin(a * 2) * 6
      ln(K, arc(bx, by, 3, 2), { color: pen.ink }); ln(K, arc(bx - 1, by - 2.5, 1.6, 1.2), { color: pen.soft }); ln(K, arc(bx + 1, by - 2.5, 1.6, 1.2), { color: pen.soft })
      labIn(K, seq(K, 1, 3), L[0] ?? '', 28, 48, 3.8, {}, 'fade')
      labIn(K, seq(K, 2, 3), L[1] ?? '', 76, 48, 3.8, { acc: true }, 'fade')
      break
    }
    case 'sDepend': {
      // 两个点，上下两条弯箭头互相指着，箭头上有一颗小点来回跑
      const pp = E.out(c01(p * 1.4))
      ln(K, arc(26, 30, 6, 6), { r: pp }); ln(K, arc(74, 30, 6, 6), { r: pp, color: pen.accent })
      const top: V[] = Array.from({ length: 21 }, (_, i) => { const u0 = i / 20; return [lerp(32, 68, u0), 26 - Math.sin(u0 * Math.PI) * 12] })
      const bot: V[] = Array.from({ length: 21 }, (_, i) => { const u0 = i / 20; return [lerp(68, 32, u0), 34 + Math.sin(u0 * Math.PI) * 12] })
      ln(K, top, { r: E.out(c01(p * 1.4 - 0.3)), arrow: true, color: pen.soft }); ln(K, bot, { r: E.out(c01(p * 1.4 - 0.5)), arrow: true, color: pen.soft })
      if (still) { const u0 = (t * 0.4) % 1; const q = u0 < 0.5 ? top[Math.floor(u0 * 2 * 20)]! : bot[Math.floor((u0 - 0.5) * 2 * 20)]!; dot(K, q[0], q[1], 0.8, pen.accent) }
      labIn(K, seq(K, 2, 3), d.a ?? '', 50, 56, 4.4, { acc: true }, 'fade')
      break
    }
    case 'sPair': {
      const L = its(d, def, 2)
      bird(K, 28, 26, 9, still ? Math.sin(t * 6) * 0.5 : 0)
      pine(K, 72, 44, 26, E.out(c01(p * 1.4)))
      ln(K, [[40, 30], [60, 30]], { r: E.out(c01(p * 1.4 - 0.4)), color: pen.soft, dash: true })
      labIn(K, seq(K, 1, 3), L[0] ?? '', 28, 48, 3.6, {}, 'fade')
      labIn(K, seq(K, 2, 3), L[1] ?? '', 72, 54, 3.6, { acc: true }, 'fade')
      break
    }
    case 'sMountains': {
      const L = its(d, def, 3)
      // 一条山脊线 + 几个地名针
      const ridge: V[] = [[4, 46], [18, 30], [28, 38], [42, 20], [56, 34], [68, 24], [82, 36], [96, 28]]
      ln(K, ridge, { r: E.inOut(c01(p * 1.3)) })
      ln(K, [[4, 50], [96, 50]], { color: pen.soft })
      ;[[22, 34], [50, 28], [76, 31]].forEach(([x, y], i) => {
        const pp = seq(K, i, 3, 0.25)
        const bounce = still ? Math.sin(t * 2 + i) * 0.6 : 0
        ln(K, [[x!, y! - 2], [x!, y! - 10 + bounce]], { r: E.out(pp), color: pen.accent }); dot(K, x!, y! - 11 + bounce, 0.9, pen.accent, pp)
        labIn(K, pp, L[i] ?? '', x!, y! - 16, 3.4, {}, 'fade')
      })
      break
    }
    case 'sCanopy': {
      // 大树冠（一大片圆弧）、底下几丛小灌木和一只小动物
      const pp = E.out(c01(p * 1.3))
      ln(K, arc(40, 22, 28, 14, Math.PI, TAU), { r: pp, color: pen.accent }); ln(K, [[12, 22], [68, 22]], { r: pp, color: pen.soft })
      ln(K, [[40, 22], [40, 50]], { r: pp })
      ;[24, 56].forEach((x, i) => ln(K, arc(x, 50, 6, 4, Math.PI, TAU), { r: E.out(seq(K, i + 1, 3)), color: pen.soft }))
      const sway = still ? Math.sin(t * 1.2) * 1.2 : 0
      ln(K, arc(48 + sway, 48, 2, 1.5), { r: E.out(seq(K, 2, 3)) })
      ln(K, [[4, 50], [76, 50]], { color: pen.sub })
      labIn(K, seq(K, 1, 3), d.a ?? '', 86, 26, 4, { acc: true }, 'fade')
      if (d.note) labIn(K, seq(K, 2, 3), d.note, 86, 36, 3, { alpha: 0.8 }, 'fade')
      break
    }
    case 'sCone': {
      cone(K, 28, 30, 13)
      // 旁边一根「蛋白质」细柱子长上去
      const h = 34 * E.out(c01(p * 1.3 - 0.3))
      ln(K, [[60, 50], [60, 50 - h]], { color: pen.accent, w: 3 })
      ln(K, [[54, 50], [66, 50]], { color: pen.soft })
      labIn(K, seq(K, 1, 3), d.a ?? '', 28, 52, 4, {}, 'fade')
      if (d.note) labIn(K, seq(K, 2, 3), d.note, 80, 30, 3.6, { acc: true }, 'fade')
      if (still) dot(K, 60, 50 - h - 2 + Math.sin(t * 3), 0.7, pen.accent)
      break
    }
    case 'sSquirrel': {
      const L = its(d, def, 3)
      // 毬果从树顶掉下来、沿一条弧落进土堆；三个步骤字一个个亮
      pine(K, 18, 50, 36)
      const u0 = still ? (t * 0.4) % 1 : E.inOut(p)
      const path: V[] = Array.from({ length: 21 }, (_, i) => { const v = i / 20; return [lerp(22, 74, v), 16 + v * v * 30 - Math.sin(v * Math.PI) * 4] })
      const q = path[Math.min(20, Math.floor(u0 * 20))]!
      cone(K, q[0], q[1], 2.2)
      ln(K, arc(76, 50, 10, 5, Math.PI, TAU), { color: pen.sub })
      L.forEach((s, i) => labIn(K, seq(K, i, 3, 0.3), s, 60, 10 + i * 8, 3.2, { align: 'left', acc: i === Math.min(2, Math.floor(u0 * 3)) }, 'fade'))
      break
    }
    case 'sBear': {
      // 一个土堆 + 一串熊掌印一步步走过去
      ln(K, arc(70, 46, 16, 8, Math.PI, TAU), { r: E.out(c01(p * 1.4)), color: pen.sub }); ln(K, [[50, 46], [92, 46]], { color: pen.soft })
      for (let i = 0; i < 5; i++) {
        const pp = still ? c01(((t * 0.8) % 6) - i * 0.6) : seq(K, i, 5, 0.18)
        const x = 10 + i * 9, y = 44 - (i % 2) * 5
        ln(K, arc(x, y, 2.2, 1.8), { r: pp }); for (let k = 0; k < 3; k++) dot(K, x - 1.6 + k * 1.6, y - 3, 0.5, pen.ink, pp)
      }
      labIn(K, seq(K, 3, 4), d.a ?? '', 50, 14, 4.4, { acc: true }, 'fade')
      break
    }
    case 'sGiveBack': {
      const L = its(d, def, 2)
      pine(K, 22, 48, 30)
      bird(K, 78, 28, 8, still ? Math.sin(t * 6) * 0.5 : 0)
      const up: V[] = Array.from({ length: 21 }, (_, i) => { const v = i / 20; return [lerp(30, 68, v), 24 - Math.sin(v * Math.PI) * 10] })
      const dn: V[] = Array.from({ length: 21 }, (_, i) => { const v = i / 20; return [lerp(68, 30, v), 40 + Math.sin(v * Math.PI) * 8] })
      ln(K, up, { r: E.out(seq(K, 0, 2, 0.4)), arrow: true, color: pen.soft }); ln(K, dn, { r: E.out(seq(K, 1, 2, 0.4)), arrow: true, color: pen.accent })
      labIn(K, seq(K, 0, 2, 0.4), L[0] ?? '', 49, 10, 3.4, {}, 'fade')
      labIn(K, seq(K, 1, 2, 0.4), L[1] ?? '', 49, 54, 3.4, { acc: true }, 'fade')
      break
    }
    case 'sBeak': {
      // 鸟头侧影 + 长喙，啄一下毬果
      const peck = still ? Math.max(0, Math.sin(t * 3)) * 3 : E.out(p) * 3
      ln(K, arc(30, 30, 10, 10, Math.PI * 0.3, Math.PI * 1.7))
      ln(K, [[38, 24], [50 + peck, 29], [38, 32]], { color: pen.accent })
      dot(K, 33, 26, 0.9, pen.ink)
      cone(K, 62, 30, 6)
      labIn(K, seq(K, 1, 3), d.a ?? '', 84, 24, 3.8, { acc: true }, 'fade')
      if (d.note) labIn(K, seq(K, 2, 3), d.note, 50, 52, 3.2, { alpha: 0.8 }, 'fade')
      break
    }
    case 'sPouch': {
      const n0 = Math.round(nums(d, def)[0] ?? 80)
      const shown = Math.round(n0 * E.out(c01(p * 1.2)))
      // 一个袋形轮廓，里面一颗颗种子按格子填满
      ln(K, [[14, 14], [14, 44], [24, 52], [44, 52], [54, 44], [54, 14]], { r: E.out(c01(p * 1.5)) })
      for (let i = 0; i < Math.min(80, shown); i++) { const col = i % 10, row = Math.floor(i / 10); dot(K, 18 + col * 3.6, 48 - row * 4.2, 0.9, i === shown - 1 ? pen.accent : pen.ink, 0.8) }
      labIn(K, c01(p * 2), fmt(shown), 76, 28, 12, { kind: 'big', acc: true }, 'fade')
      labIn(K, c01(p * 2), d.unit ?? '', 76, 40, 3.6, {}, 'fade')
      if (d.note) labIn(K, seq(K, 2, 3), d.note, 76, 48, 3, { alpha: 0.8 }, 'fade')
      break
    }
    case 'sCache': {
      const n0 = Math.max(1, Math.min(12, Math.round(nums(d, def)[0] ?? 9)))
      ln(K, [[6, 26], [94, 26]], { color: pen.sub })
      // 剖面：一个小坑，种子一颗颗落进去；旁边一把小尺「1 英寸」
      ln(K, [[40, 26], [42, 42], [58, 42], [60, 26]], { r: E.out(c01(p * 1.4)) })
      for (let i = 0; i < n0; i++) { const pp = seq(K, i, n0, 0.08); const x = 44 + (i % 4) * 4, y = 39 - Math.floor(i / 4) * 3.4; dot(K, x, lerp(10, y, E.out(pp)), 0.9, pen.accent, pp) }
      ln(K, [[70, 26], [70, 42]], { color: pen.soft }); ln(K, [[68, 26], [72, 26]], { color: pen.soft }); ln(K, [[68, 42], [72, 42]], { color: pen.soft })
      lab(K, '1 英寸', 80, 34, 3, { alpha: 0.8 })
      labIn(K, c01(p * 1.6 - 0.6), `${n0} ${d.unit ?? ''}`, 20, 34, 6, { kind: 'big', acc: true }, 'fade')
      if (d.note) labIn(K, seq(K, n0, n0 + 1, 0.08), d.note, 50, 54, 3.2, { alpha: 0.8 }, 'fade')
      if (still) { c.save(); c.globalAlpha *= 0.5 + 0.3 * Math.sin(t * 2); ln(K, [[40, 26], [60, 26]], { color: pen.accent }); c.restore() }
      break
    }
    case 'sNinety': {
      const n0 = nums(d, def)[0] ?? 90000
      const v = Math.round(n0 * E.out(c01(p * 1.2)))
      labIn(K, c01(p * 1.6), v.toLocaleString('zh-CN'), 46, 28, 12, { kind: 'big', acc: true }, 'fade')
      labIn(K, c01(p * 1.6), d.unit ?? '', 84, 31, 4, {}, 'fade')
      // 底下一排小点像种子一样滚过去
      for (let i = 0; i < 18; i++) { const x = 6 + ((i * 5.2 + (still ? t * 8 : 0)) % 88); dot(K, x, 44, 0.7, pen.soft, c01(p * 1.4 - 0.3)) }
      if (d.note) labIn(K, seq(K, 2, 3), d.note, 50, 54, 3.4, { alpha: 0.85 }, 'fade')
      break
    }
    case 'sSeasons': {
      const L = its(d, def, 4)
      const n = L.length
      ln(K, [[8, 30], [92, 30]], { r: E.out(c01(p * 1.3)), color: pen.soft })
      L.forEach((s, i) => {
        const pp = seq(K, i, n, 0.22)
        const x = 14 + (72 * i) / Math.max(1, n - 1)
        const hi = still && Math.floor(t * 0.7) % n === i
        ln(K, arc(x, 30, hi ? 2.2 : 1.4, hi ? 2.2 : 1.4), { color: hi ? pen.accent : pen.ink })
        const [season, act] = s.split('·').map((x2) => x2.trim())
        labIn(K, pp, season ?? s, x, 20, 5, { kind: 'big', acc: hi }, 'rise')
        if (act) labIn(K, c01(pp * 1.3 - 0.3), act, x, 40, 3.4, {}, 'fade')
      })
      break
    }
    case 'sTriangulate': {
      const L = its(d, def, 3)
      ln(K, [[4, 44], [96, 44]], { color: pen.sub })
      // 三个地标（树、残根、石头），三条细线汇到雪下面的一个 ×
      const marks: V[] = [[16, 44], [50, 44], [84, 44]]
      pine(K, 16, 44, 14); ln(K, [[47, 44], [47, 40], [53, 40], [53, 44]]); ln(K, arc(84, 44, 5, 3, Math.PI, TAU))
      const X: V = [58, 54]
      marks.forEach((m, i) => ln(K, [[m[0], m[1] - 2], X], { r: E.out(seq(K, i, 3, 0.25)), color: pen.soft, dash: true }))
      const pp = E.out(c01(p * 1.4 - 0.6))
      ln(K, [[X[0] - 2, X[1] - 2], [X[0] + 2, X[1] + 2]], { r: pp, color: pen.accent }); ln(K, [[X[0] + 2, X[1] - 2], [X[0] - 2, X[1] + 2]], { r: pp, color: pen.accent })
      if (still) { const r = 3 + ((t * 1.5) % 1) * 4; c.save(); c.globalAlpha *= 1 - ((t * 1.5) % 1); ln(K, arc(X[0], X[1], r, r * 0.5), { color: pen.accent }); c.restore() }
      L.forEach((s, i) => labIn(K, seq(K, i, 3, 0.25), s, marks[i]![0], 30 - (i === 0 ? 4 : 0), 3.2, {}, 'fade'))
      if (d.note) labIn(K, pp, d.note, 50, 8, 3.4, { acc: true }, 'fade')
      break
    }
    case 'sSprout': {
      // 一颗种子在土里，发芽、长高
      ln(K, [[6, 40], [94, 40]], { color: pen.sub })
      dot(K, 50, 44, 1.2, pen.ink)
      const gr = still ? 1 : E.out(c01(p * 1.3 - 0.2))
      ln(K, [[50, 43], [50, 43 - 26 * gr]], { color: pen.accent })
      if (gr > 0.4) { ln(K, [[50, 43 - 12 * gr], [44, 43 - 17 * gr]], { color: pen.accent }); ln(K, [[50, 43 - 18 * gr], [56, 43 - 23 * gr]], { color: pen.accent }) }
      if (still) { const s2 = Math.sin(t * 1.4) * 0.8; ln(K, [[50, 17], [50 + s2, 14]], { color: pen.accent }) }
      labIn(K, seq(K, 1, 3), d.a ?? '', 24, 52, 3.4, {}, 'fade')
      labIn(K, seq(K, 2, 3), d.b ?? '', 76, 52, 3.6, { acc: true }, 'fade')
      break
    }
    case 'sEvolve': {
      const L = its(d, def, 2)
      // 左：喙越伸越长；右：枝条从斜着慢慢朝上
      const m = still ? 1 : E.inOut(c01(p * 1.2))
      ln(K, arc(20, 26, 6, 6, Math.PI * 0.3, Math.PI * 1.7)); ln(K, [[25, 23], [32 + 8 * m, 26], [25, 28]], { color: pen.accent })
      ln(K, [[72, 46], [72, 16]])
      for (let i = 0; i < 3; i++) { const y = 40 - i * 9; const an = lerp(0.1, 0.9, m) * (Math.PI / 2); ln(K, [[72, y], [72 + Math.cos(an) * 10, y - Math.sin(an) * 10]], { color: pen.accent }); ln(K, [[72, y], [72 - Math.cos(an) * 10, y - Math.sin(an) * 10]], { color: pen.accent }) }
      L.forEach((s, i) => labIn(K, seq(K, i, 2, 0.4), s, i ? 72 : 26, 54, 3.2, { acc: i === 1 }, 'fade'))
      break
    }
    case 'sTopCones': {
      pine(K, 34, 52, 40)
      for (let i = -1; i <= 1; i++) cone(K, 34 + i * 4, 14 + Math.abs(i) * 3, 1.8)
      const bx = still ? lerp(96, 4, (t * 0.18) % 1) : lerp(96, 60, E.out(p))
      bird(K, bx, 8 + Math.sin(bx * 0.2) * 2, 5, Math.sin(t * 8) * 0.6)
      labIn(K, seq(K, 1, 3), d.a ?? '', 74, 30, 3.8, { acc: true }, 'fade')
      if (d.note) labIn(K, seq(K, 2, 3), d.note, 74, 40, 3, { alpha: 0.8 }, 'fade')
      break
    }
    case 'sCycle': {
      const L = its(d, def, 5)
      const n = L.length
      ln(K, arc(50, 30, 20, 18), { r: E.out(c01(p * 1.3)), color: pen.soft })
      L.forEach((s, i) => {
        const an = -Math.PI / 2 + (i / n) * TAU
        const pp = seq(K, i, n, 0.2)
        labIn(K, pp, s, 50 + Math.cos(an) * 32, 30 + Math.sin(an) * 22, 3.6, { acc: i === 0 }, 'fade')
      })
      if (still) { const an = -Math.PI / 2 + ((t * 0.3) % 1) * TAU; dot(K, 50 + Math.cos(an) * 20, 30 + Math.sin(an) * 18, 1, pen.accent) }
      break
    }
  }
  c.restore()
}
