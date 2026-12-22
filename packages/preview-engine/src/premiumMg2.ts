/**
 * 叙事排版「高级感口播」风格2 的 MG 演示动画：按 TED-Ed《Questions No One Knows the Answers to》字幕的内容做（不可知的问题）。
 * 和风格1（premiumMg.ts，集装箱那一批）不重复。风格2 没有全屏段（没有全屏 B-roll、没有全屏 MG）：这些演示全都透明叠在主画面上
 * （头顶 / 头后，或者 9:16 字幕下方），所以每一种都画得简单、字大、元素少。
 * 规则同风格1：透明背景、不加底板；只用细线和淡色填充；字没有底纹、没有描边（交给 pen.chip）。
 */
import { c01, E, lerp, plainOf, withEnt, type Box, type Ctx, type DemoData, type Geo, type Pen } from './pushKit'
import { arc, fitIn, fmt, its, lab, labIn, ln, nums, P, personIcon, rect, seq, split2, TAU, type K, type V } from './premiumMg'

export const PREMIUM2_DEMO_KINDS = [
  'qFlip', 'qHours', 'qUnknown', 'qDog', 'qPain', 'qBang', 'qScale', 'qWhy', 'qPath', 'qFuture', 'qDice', 'qMachine',
  'qMind', 'qRobot', 'qAsk', 'qNobody', 'qEdge', 'qTwo', 'qMulti', 'qFermi', 'qMarks', 'qOpen', 'qEpisode', 'qType'
] as const
export type Premium2DemoKind = (typeof PREMIUM2_DEMO_KINDS)[number]
const KINDS: ReadonlySet<string> = new Set(PREMIUM2_DEMO_KINDS)
export const isPremium2Demo = (k: string): k is Premium2DemoKind => KINDS.has(k)

export const PREMIUM2_DEMO_DEFAULTS: Record<Premium2DemoKind, DemoData> = {
  qFlip: { a: '问题', b: '答案', note: '这次反过来' },
  qHours: { a: '无数小时', note: '花在学答案上' },
  qUnknown: { a: '能学到的', b: '学不到的' },
  qDog: { a: '我', b: '一只狗', note: '是什么感觉？' },
  qPain: { items: ['鱼', '虫子'], note: '会觉得痛吗？' },
  qBang: { a: '大爆炸', note: '只是一个意外？' },
  qScale: { items: ['存在', '不存在'], note: '怎么确定？' },
  qWhy: { a: '为什么', note: '这么多无辜的苦难' },
  qPath: { a: '计划好了？', b: '还没定？' },
  qFuture: { a: '现在', items: ['已经决定', '还没确定'] },
  qDice: { a: '自由意志', note: '还是早就写好？' },
  qMachine: { a: '生物机器？', items: ['细胞', '神经', '电信号'] },
  qMind: { a: '意识', note: '它到底是什么？' },
  qRobot: { a: '机器人', note: '有一天会有意识吗？' },
  qAsk: { a: '总有人知道吧？', items: ['老师', '科学家', '哲学家'] },
  qNobody: { nums: [0], a: '知道答案的人', note: '一个都没有' },
  qEdge: { a: '已知', b: '未知', note: '知识的边界' },
  qTwo: { items: ['究竟有多少个宇宙？', '我们为何见不到外星人？'] },
  qMulti: { a: '多少个宇宙', nums: [1] },
  qFermi: { a: '外星人在哪？', note: '一片安静' },
  qMarks: { nums: [12], note: '一个比一个难' },
  qOpen: { title: '还没有答案', items: ['宇宙有多少个', '意识是什么', '有没有自由意志', '机器会不会有意识'] },
  qEpisode: { a: '第 1 集', b: '没人知道答案的问题' },
  qType: { a: '我究竟是谁？' }
}

function cogs(K: K, x: number, y: number, r: number, rot: number, teeth = 8): void {
  const pts: V[] = []
  for (let i = 0; i <= teeth * 4; i++) {
    const a = rot + (i / (teeth * 4)) * TAU
    const rr = i % 4 < 2 ? r : r * 0.8
    pts.push([x + Math.cos(a) * rr, y + Math.sin(a) * rr])
  }
  ln(K, pts)
  ln(K, arc(x, y, r * 0.3, r * 0.3), { color: K.pen.sub })
}
/** 侧脸轮廓（朝右）：额头、鼻子、下巴、后脑 */
function headProfile(K: K, x: number, y: number, s: number, r = 1): void {
  const pts: V[] = [
    [x - s * 0.1, y + s * 0.55], [x - s * 0.05, y + s * 0.3], [x - s * 0.32, y + s * 0.18], [x - s * 0.42, y - s * 0.1], [x - s * 0.36, y - s * 0.38],
    [x - s * 0.1, y - s * 0.55], [x + s * 0.2, y - s * 0.5], [x + s * 0.36, y - s * 0.28], [x + s * 0.38, y - s * 0.08], [x + s * 0.48, y + s * 0.05],
    [x + s * 0.38, y + s * 0.1], [x + s * 0.38, y + s * 0.22], [x + s * 0.3, y + s * 0.3], [x + s * 0.18, y + s * 0.32], [x + s * 0.16, y + s * 0.55]
  ]
  ln(K, pts, { r })
}
function qmark(K: K, x: number, y: number, s: number, o: { acc?: boolean; alpha?: number } = {}): void {
  lab(K, '？', x, y, s, { kind: 'big', acc: o.acc, alpha: o.alpha })
}
function dot(K: K, x: number, y: number, r: number, color: string, a = 1): void {
  const [px, py] = P(K, x, y)
  K.c.save()
  K.c.globalAlpha *= a
  K.c.fillStyle = color
  K.c.beginPath()
  K.c.arc(px, py, Math.max(0.6, r * K.k), 0, TAU)
  K.c.fill()
  K.c.restore()
}

export function drawPremiumDemo2(c: Ctx, kind: Premium2DemoKind, b0: Box, d0: DemoData, p: number, t: number, pen: Pen, g: Geo): void {
  const def = PREMIUM2_DEMO_DEFAULTS[kind]
  const d: DemoData = { ...def, ...Object.fromEntries(Object.entries(d0).filter(([, v]) => v !== undefined && v !== '' && !(Array.isArray(v) && !v.length))) }
  let b = b0
  const title = d.title ?? ''
  if (title && b.h > g.S * 0.12) {
    const size = Math.min(b.h * 0.08, (b.w * 0.7) / Math.max(4, Array.from(plainOf(title)).length))
    const y = b.y + size * 0.7
    withEnt(c, 'fade', c01(p * 3), 0, b.x, y, g.u, () => {
      const bx = pen.chip(c, title, b.x + b.w * 0.04, y, size, { kind: 'tag', align: 'left' })
      const x0 = bx.x + bx.w + size * 0.6
      pen.line(c, [[x0, y], [lerp(x0, b.x + b.w * 0.96, E.out(c01(p * 2))), y]], g.u, { color: pen.soft })
    })
    b = { x: b.x, y: b.y + size * 1.6, w: b.w, h: b.h - size * 1.6 }
  }
  const a = fitIn(b, 1.6)
  const K: K = { c, pen, a, k: a.w / 100, p, t, u: g.u, minPx: g.S * 0.022 }
  const still = p >= 1
  c.save()
  switch (kind) {
    case 'qFlip': {
      // 「问题 → 答案」整条箭头翻过来，变成「答案 → 问题」
      const flip = E.inOut(c01(p * 1.3 - 0.2))
      const [mx, my] = P(K, 50, 30)
      c.save()
      c.translate(mx, my)
      c.scale(Math.cos(flip * Math.PI) || 0.001, 1)
      c.translate(-mx, -my)
      ln(K, [[22, 30], [78, 30]], { r: E.out(c01(p * 2)), arrow: true, color: pen.accent })
      c.restore()
      const L = flip < 0.5 ? [d.a ?? '', d.b ?? ''] : [d.b ?? '', d.a ?? '']
      labIn(K, c01(p * 2), L[0]!, 12, 30, 5, { kind: 'big' }, 'fade')
      labIn(K, c01(p * 2), L[1]!, 88, 30, 5, { kind: 'big', acc: flip >= 0.5 }, 'fade')
      if (d.note) labIn(K, c01(p * 1.5 - 0.5), d.note, 50, 48, 3.6, { alpha: 0.8 }, 'fade')
      break
    }
    case 'qHours': {
      // 沙漏：上面的沙一点点漏下来，停稳后翻个面接着漏
      const x = 30, y = 31, w = 16, h = 22
      ln(K, [[x - w, y - h], [x + w, y - h], [x + 1.2, y], [x + w, y + h], [x - w, y + h], [x - 1.2, y], [x - w, y - h]], { r: E.out(c01(p * 1.6)) })
      const fall = still ? (t * 0.25) % 1 : p * 0.6
      const top = 1 - fall
      ln(K, [[x - w * top * 0.8, y - h * 0.2 - h * 0.7 * top], [x + w * top * 0.8, y - h * 0.2 - h * 0.7 * top]], { color: pen.accent })
      ln(K, [[x - w * 0.8 * fall, y + h - h * 0.8 * fall], [x + w * 0.8 * fall, y + h - h * 0.8 * fall], [x + w * 0.9, y + h - 0.5], [x - w * 0.9, y + h - 0.5]], { color: pen.accent })
      for (let i = 0; i < 4; i++) dot(K, x, y + ((t * 3 + i * 0.25) % 1) * h * 0.9, 0.35, pen.accent, 0.8)
      labIn(K, seq(K, 0, 2), d.a ?? '', 72, 26, 6, { kind: 'big', acc: true }, 'rise')
      if (d.note) labIn(K, seq(K, 1, 2), d.note, 72, 38, 3.6, { alpha: 0.8 }, 'fade')
      break
    }
    case 'qUnknown': {
      // 亮的一小圈是能学到的，外面一大片虚线是学不到的，问号在外面飘
      ln(K, arc(50, 31, 11, 11), { r: E.out(c01(p * 1.6)), color: pen.accent })
      ln(K, arc(50, 31, 28, 26), { r: E.out(c01(p * 1.4 - 0.2)), dash: true, color: pen.sub })
      labIn(K, seq(K, 0, 3), d.a ?? '', 50, 31, 3.6, { acc: true }, 'fade')
      labIn(K, seq(K, 1, 3), d.b ?? '', 50, 62 - 4, 3.6, { alpha: 0.8 }, 'fade')
      for (let i = 0; i < 6; i++) {
        const an = (i / 6) * TAU + t * 0.15
        if (seq(K, i, 6, 0.12) > 0) qmark(K, 50 + Math.cos(an) * 20, 31 + Math.sin(an) * 18, 3.8, { alpha: 0.55 * seq(K, i, 6, 0.12) })
      }
      break
    }
    case 'qDog': {
      personIcon(K, 22, 40, 20)
      // 狗：头、耳朵、身子、四条腿、尾巴
      const dx = 70, dy = 38
      const pp = E.out(c01(p * 1.5 - 0.2))
      ln(K, [[dx - 12, dy], [dx + 6, dy], [dx + 6, dy + 8], [dx + 4, dy + 8]], { r: pp })
      ln(K, [[dx - 12, dy], [dx - 12, dy + 8], [dx - 10, dy + 8]], { r: pp })
      ln(K, [[dx + 6, dy], [dx + 9, dy - 6], [dx + 14, dy - 6], [dx + 15, dy - 3], [dx + 9, dy - 1]], { r: pp })
      ln(K, [[dx + 9, dy - 6], [dx + 8, dy - 9], [dx + 11, dy - 7]], { r: pp })
      ln(K, [[dx - 12, dy], [dx - 16, dy - 4 + Math.sin(t * 6) * (still ? 1.5 : 0)]], { r: pp })
      ln(K, [[32, 34], [54, 34]], { r: E.out(c01(p * 1.4 - 0.3)), arrow: true, color: pen.accent, dash: true })
      labIn(K, seq(K, 0, 3), d.a ?? '', 22, 52, 3.6, {}, 'fade')
      labIn(K, seq(K, 1, 3), d.b ?? '', 70, 52, 3.6, { acc: true }, 'fade')
      if (d.note) labIn(K, seq(K, 2, 3), d.note, 43, 20, 4.2, {}, 'rise')
      break
    }
    case 'qPain': {
      const L = its(d, def, 3)
      L.forEach((s, i) => {
        const pp = seq(K, i, L.length, 0.3)
        const y = 18 + i * 20
        labIn(K, pp, s, 16, y, 4.4, { kind: 'big' }, 'left')
        // 一条「痛感」刻度，指针来回摆，停不到一个确定的位置
        ln(K, [[30, y], [80, y]], { r: E.out(pp), color: pen.soft })
        for (let j = 0; j <= 5; j++) ln(K, [[30 + j * 10, y - 1.2], [30 + j * 10, y + 1.2]], { r: E.out(pp), color: pen.soft })
        const v = 0.5 + 0.42 * Math.sin(t * (1.3 + i * 0.4) + i)
        if (pp >= 1) { ln(K, [[30 + 50 * v, y - 3], [30 + 50 * v, y + 3]], { color: pen.accent, w: 2 }); qmark(K, 88, y, 4.4, { acc: true }) }
      })
      if (d.note) labIn(K, seq(K, L.length, L.length + 1, 0.3), d.note, 55, 58, 3.6, { alpha: 0.85 }, 'fade')
      break
    }
    case 'qBang': {
      // 一个点炸开成一圈射线和碎点，停稳后慢慢继续膨胀
      const pp = E.out(c01(p * 1.2))
      const grow = pp * (1 + (still ? 0.06 * Math.sin(t * 0.8) : 0))
      dot(K, 34, 31, 1.2, pen.accent)
      for (let i = 0; i < 18; i++) {
        const an = (i / 18) * TAU + 0.2
        const r0 = 3 * grow, r1 = (10 + (i % 3) * 6) * grow
        ln(K, [[34 + Math.cos(an) * r0, 31 + Math.sin(an) * r0], [34 + Math.cos(an) * r1, 31 + Math.sin(an) * r1]], { color: i % 3 ? pen.soft : pen.sub })
        dot(K, 34 + Math.cos(an) * (r1 + 2), 31 + Math.sin(an) * (r1 + 2), 0.45, pen.ink, 0.6 * pp)
      }
      labIn(K, seq(K, 1, 3), d.a ?? '', 76, 26, 6, { kind: 'big', acc: true }, 'rise')
      if (d.note) labIn(K, seq(K, 2, 3), d.note, 76, 38, 3.6, {}, 'fade')
      break
    }
    case 'qScale': {
      const L = its(d, def, 2)
      const tilt = still ? Math.sin(t * 0.9) * 0.12 : (1 - E.out(p)) * 0.3
      ln(K, [[50, 14], [50, 52]], { r: E.out(c01(p * 2)) })
      ln(K, [[40, 52], [60, 52]])
      const ax = Math.cos(tilt) * 28, ay = Math.sin(tilt) * 28
      ln(K, [[50 - ax, 16 - ay], [50 + ax, 16 + ay]], { color: pen.accent })
      ;[[50 - ax, 16 - ay, L[0] ?? ''], [50 + ax, 16 + ay, L[1] ?? '']].forEach(([x, y, s], i) => {
        const X = x as number, Y = y as number
        ln(K, [[X, Y], [X - 7, Y + 14], [X + 7, Y + 14], [X, Y]], { color: pen.sub })
        ln(K, arc(X, Y + 14, 7, 1.6, 0, Math.PI), { color: pen.sub })
        labIn(K, seq(K, i, 2, 0.3), s as string, X, Y + 21, 3.8, { acc: i === 0 }, 'fade')
      })
      if (d.note) labIn(K, c01(p * 1.5 - 0.5), d.note, 50, 60, 3.4, { alpha: 0.8 }, 'fade')
      break
    }
    case 'qWhy': {
      labIn(K, c01(p * 1.6), d.a ?? '为什么', 50, 22, 10, { kind: 'big' }, 'wipe')
      // 下面三条空白的答题线（写不出答案），光标在第一条上闪
      for (let i = 0; i < 3; i++) ln(K, [[22, 38 + i * 7], [78, 38 + i * 7]], { r: E.out(seq(K, i + 1, 4)), color: pen.soft })
      if (still && Math.floor(t * 2) % 2 === 0) ln(K, [[23, 35.5], [23, 39]], { color: pen.accent, w: 2 })
      if (d.note) labIn(K, seq(K, 3, 4), d.note, 50, 60, 3.4, { alpha: 0.8 }, 'fade')
      break
    }
    case 'qPath': {
      // 从一个点长出岔路：一条亮的（计划好的），其余是虚线（还没定）
      const root: V = [12, 44]
      const ends: V[] = [[86, 12], [86, 26], [86, 40], [86, 54]]
      const hi = still ? Math.floor(t * 0.7) % ends.length : 1
      ends.forEach((e, i) => {
        const mid: V = [46, lerp(root[1], e[1], 0.5)]
        const path: V[] = []
        for (let j = 0; j <= 16; j++) { const u0 = j / 16; path.push([(1 - u0) ** 2 * root[0] + 2 * (1 - u0) * u0 * mid[0] + u0 * u0 * e[0], (1 - u0) ** 2 * root[1] + 2 * (1 - u0) * u0 * mid[1] + u0 * u0 * e[1]]) }
        ln(K, path, { r: E.out(seq(K, i, 4)), color: i === hi ? pen.accent : pen.soft, dash: i !== hi })
        dot(K, e[0], e[1], 0.8, i === hi ? pen.accent : pen.sub, seq(K, i, 4))
      })
      dot(K, root[0], root[1], 1.2, pen.ink)
      labIn(K, c01(p * 2), d.a ?? '', 40, 6, 4, { acc: true }, 'fade')
      labIn(K, c01(p * 2 - 0.4), d.b ?? '', 40, 60, 3.6, { alpha: 0.8 }, 'fade')
      break
    }
    case 'qFuture': {
      const L = its(d, def, 2)
      // 左边：一条实线一直到底（已经决定）；右边：散成很多虚线（还没确定）——两种画法来回切
      const mode = still ? Math.floor(t / 2.4) % 2 : 0
      dot(K, 14, 31, 1.2, pen.ink)
      labIn(K, c01(p * 2), d.a ?? '现在', 14, 40, 3.4, {}, 'fade')
      if (mode === 0) ln(K, [[14, 31], [86, 31]], { r: E.out(c01(p * 1.4)), color: pen.accent, w: 2 })
      else for (let i = 0; i < 7; i++) ln(K, [[14, 31], [86, 31 + (i - 3) * 7]], { color: pen.soft, dash: true })
      labIn(K, seq(K, 0, 2), L[mode] ?? '', 70, 16, 4.4, { kind: 'big', acc: true }, 'fade')
      labIn(K, seq(K, 1, 2), L[1 - mode] ?? '', 70, 50, 3.2, { alpha: 0.5 }, 'fade')
      break
    }
    case 'qDice': {
      // 一颗骰子轮廓在滚，面上的点一直变
      const spin = still ? t * 1.3 : p * 6
      const [cx0, cy0] = P(K, 30, 31)
      c.save()
      c.translate(cx0, cy0)
      c.rotate(Math.sin(spin) * 0.25)
      c.translate(-cx0, -cy0)
      ln(K, rect(18, 19, 24, 24), { r: E.out(c01(p * 2)) })
      const face = (Math.floor(spin * 1.6) % 6) + 1
      const DOTS: Record<number, Array<[number, number]>> = { 1: [[0, 0]], 2: [[-1, -1], [1, 1]], 3: [[-1, -1], [0, 0], [1, 1]], 4: [[-1, -1], [1, -1], [-1, 1], [1, 1]], 5: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]], 6: [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]] }
      for (const [x, y] of DOTS[face]!) dot(K, 30 + x * 6, 31 + y * 6, 1.4, pen.accent)
      c.restore()
      labIn(K, seq(K, 1, 3), d.a ?? '', 72, 26, 5.6, { kind: 'big' }, 'rise')
      if (d.note) labIn(K, seq(K, 2, 3), d.note, 72, 38, 3.6, { alpha: 0.85 }, 'fade')
      break
    }
    case 'qMachine': {
      headProfile(K, 28, 31, 40, E.out(c01(p * 1.4)))
      if (p > 0.3) { cogs(K, 26, 24, 6, t * 0.8); cogs(K, 34, 33, 4.5, -t * 1.1, 7) }
      const L = its(d, def, 3)
      L.forEach((s, i) => labIn(K, seq(K, i + 1, 4), s, 76, 22 + i * 9, 3.6, { alpha: 0.85 }, 'left'))
      labIn(K, seq(K, 0, 4), d.a ?? '', 76, 10, 4.8, { kind: 'big', acc: true }, 'fade')
      break
    }
    case 'qMind': {
      headProfile(K, 28, 31, 40, E.out(c01(p * 1.4)))
      // 头里一颗亮点，一圈圈波纹往外荡
      dot(K, 27, 24, 1.3, pen.accent)
      for (let i = 0; i < 3; i++) { const r = ((t * 0.6 + i / 3) % 1) * 14; ln(K, arc(27, 24, r, r), { color: pen.accent, w: 0.8, r: still ? 1 : p }) }
      labIn(K, seq(K, 1, 3), d.a ?? '', 74, 26, 8, { kind: 'big' }, 'rise')
      if (d.note) labIn(K, seq(K, 2, 3), d.note, 74, 40, 3.6, { alpha: 0.85 }, 'fade')
      break
    }
    case 'qRobot': {
      const pp = E.out(c01(p * 1.4))
      ln(K, rect(16, 18, 26, 22), { r: pp })
      ln(K, [[29, 18], [29, 11]], { r: pp })
      ln(K, arc(29, 10, 1.2, 1.2), { color: pen.accent })
      // 眼睛：两颗点慢慢亮起来（会不会「醒」过来）
      const wake = still ? 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(t * 1.4)) : 0.2
      dot(K, 23.5, 27, 1.6, pen.accent, wake)
      dot(K, 34.5, 27, 1.6, pen.accent, wake)
      ln(K, [[23, 34], [35, 34]], { r: pp, color: pen.sub })
      ln(K, [[29, 40], [29, 44]], { r: pp })
      ln(K, rect(20, 44, 18, 10), { r: pp })
      labIn(K, seq(K, 1, 3), d.a ?? '', 72, 26, 5.4, { kind: 'big' }, 'rise')
      if (d.note) labIn(K, seq(K, 2, 3), d.note, 72, 38, 3.6, { alpha: 0.85 }, 'fade')
      break
    }
    case 'qAsk': {
      const L = its(d, def, 4)
      const n = L.length
      L.forEach((s, i) => {
        const pp = seq(K, i, n, 0.22)
        const x = 50 + (i - (n - 1) / 2) * 26
        if (pp <= 0) return
        c.save(); c.globalAlpha *= c01(pp * 2)
        personIcon(K, x, 46, 13)
        c.restore()
        labIn(K, pp, s, x, 56, 3.2, { alpha: 0.8 }, 'fade')
        // 头上的气泡：先是「!」，停稳后变成「？」（没人知道）
        const q = still && (t * 0.8 + i * 0.3) % 2 > 0.6
        ln(K, arc(x, 24, 6, 4.6), { r: E.out(pp), color: pen.sub })
        ln(K, [[x - 1.5, 28.4], [x - 3, 31]], { r: E.out(pp), color: pen.sub })
        lab(K, q ? '？' : '!', x, 24, 3.4, { acc: q, alpha: pp })
      })
      labIn(K, c01(p * 2), d.a ?? '', 50, 8, 4.4, {}, 'fade')
      break
    }
    case 'qNobody': {
      const n0 = nums(d, def)[0] ?? 0
      // 数字从「很多」掉到 0
      const v = still ? n0 : Math.round(lerp(99, n0, E.inOut(c01(p * 1.2))))
      labIn(K, c01(p * 2), fmt(v), 30, 30, 22, { kind: 'big', acc: true }, 'fade')
      labIn(K, seq(K, 1, 3), d.a ?? '', 72, 24, 4, {}, 'fade')
      ln(K, [[58, 32], [88, 32]], { r: E.out(seq(K, 1, 3)), color: pen.soft })
      if (d.note) labIn(K, seq(K, 2, 3), d.note, 72, 40, 3.6, { alpha: 0.85 }, 'fade')
      break
    }
    case 'qEdge': {
      // 中间实心的一块是已知，边界一条亮线，外面是点（未知）；一颗小点从中间走到边界上停住
      const R = 18
      ln(K, arc(40, 31, R, R * 0.9), { r: E.out(c01(p * 1.4)), color: pen.accent, w: 1.6 })
      for (let i = 0; i < 40; i++) { const an = i * 2.4, rr = R + 4 + (i % 7) * 3; dot(K, 40 + Math.cos(an) * rr * 1.3, 31 + Math.sin(an) * rr * 0.7, 0.35, pen.sub, 0.5 * c01(p * 1.5 - 0.3)) }
      labIn(K, seq(K, 0, 3), d.a ?? '', 40, 31, 4.4, { kind: 'big' }, 'fade')
      const u0 = still ? 0.85 + 0.15 * Math.sin(t * 1.2) : E.out(p) * 0.85
      dot(K, 40 + u0 * R * 0.7, 31 - u0 * R * 0.6, 0.9, pen.accent)
      labIn(K, seq(K, 1, 3), d.b ?? '', 86, 12, 3.8, { alpha: 0.75 }, 'fade')
      if (d.note) labIn(K, seq(K, 2, 3), d.note, 86, 52, 3.4, { acc: true }, 'fade')
      break
    }
    case 'qTwo': {
      const L = its(d, def, 2)
      L.forEach((s, i) => {
        const pp = seq(K, i, 2, 0.4)
        const x = 6 + i * 48
        ln(K, [[x, 14], [x, 50]], { r: E.out(pp), color: i ? pen.accent : pen.sub })
        labIn(K, pp, `0${i + 1}`, x + 4, 18, 8, { kind: 'big', acc: i === 1, align: 'left' }, 'fade')
        // 题目按 10 字一行折成两行
        const ch = Array.from(s)
        const l1 = ch.slice(0, 9).join(''), l2 = ch.slice(9).join('')
        labIn(K, c01(pp * 1.3 - 0.3), l1, x + 4, 34, 3.6, { align: 'left' }, 'wipe')
        if (l2) labIn(K, c01(pp * 1.3 - 0.5), l2, x + 4, 42, 3.6, { align: 'left' }, 'wipe')
      })
      break
    }
    case 'qMulti': {
      // 一个圈（宇宙）分裂成越来越多的圈
      const n = still ? 7 + Math.floor(t * 1.5) % 6 : Math.max(1, Math.round(E.out(p) * 7))
      for (let i = 0; i < n; i++) {
        const an = i * 2.39996
        const rr = i === 0 ? 0 : 6 + Math.sqrt(i) * 6
        const x = 30 + Math.cos(an) * rr * 1.2, y = 31 + Math.sin(an) * rr * 0.8
        const r = i === 0 ? 8 : 4 - Math.min(2.2, i * 0.18)
        ln(K, arc(x, y, r, r), { color: i === 0 ? pen.accent : pen.sub })
      }
      labIn(K, c01(p * 2), d.a ?? '', 74, 22, 4.6, { kind: 'big' }, 'rise')
      labIn(K, c01(p * 1.6 - 0.4), n > 9 ? '∞ ？' : `${n} ？`, 74, 36, 7, { kind: 'big', acc: true }, 'fade')
      break
    }
    case 'qFermi': {
      // 星点 + 一束雷达扫过去，什么都没扫到
      for (let i = 0; i < 46; i++) { const x = 6 + ((i * 37) % 88), y = 6 + ((i * 53) % 50); dot(K, x, y, 0.3 + (i % 3) * 0.15, pen.ink, (0.25 + 0.4 * ((i * 7) % 5) / 5) * c01(p * 2)) }
      const sw = (still ? t * 0.5 : p * 0.5) % 1
      const an = -Math.PI * (0.15 + 0.7 * sw)
      ln(K, arc(50, 58, 40, 40, Math.PI, TAU), { color: pen.soft, r: E.out(c01(p * 1.5)) })
      ln(K, [[50, 58], [50 + Math.cos(an) * 40, 58 + Math.sin(an) * 40]], { color: pen.accent })
      labIn(K, c01(p * 1.5 - 0.2), d.a ?? '', 50, 30, 5.6, { kind: 'big' }, 'fade')
      if (d.note) labIn(K, c01(p * 1.5 - 0.5), d.note, 50, 40, 3.4, { alpha: 0.8 }, 'fade')
      break
    }
    case 'qMarks': {
      // 一格格问号依次亮起来
      const n = Math.min(20, Math.max(4, Math.round(nums(d, def)[0] ?? 12)))
      const cols = Math.min(6, n)
      const rows = Math.ceil(n / cols)
      for (let i = 0; i < n; i++) {
        const col = i % cols, row = Math.floor(i / cols)
        const x = 50 + (col - (cols - 1) / 2) * 13, y = 26 + (row - (rows - 1) / 2) * 13
        const pp = seq(K, i, n, 0.05)
        const hi = still && Math.floor(t * 2.5) % n === i
        if (pp > 0) qmark(K, x, y, 5.4, { acc: hi, alpha: (hi ? 1 : 0.55) * pp })
      }
      if (d.note) labIn(K, c01(p * 1.5 - 0.5), d.note, 50, 58, 3.4, { alpha: 0.8 }, 'fade')
      break
    }
    case 'qOpen': {
      // 问题清单：每条前面一个空着的小框（没有答案，打不上勾）
      const L = its(d, def, 5)
      const rh = Math.min(11, 56 / L.length)
      L.forEach((s, i) => {
        const pp = seq(K, i, L.length, 0.2)
        const y = 6 + rh * (i + 0.5)
        ln(K, rect(14, y - 2.2, 4.4, 4.4), { r: E.out(pp), color: still && Math.floor(t * 1.5) % L.length === i ? pen.accent : pen.sub })
        labIn(K, pp, s, 24, y, 3.8, { align: 'left' }, 'left')
      })
      break
    }
    case 'qEpisode': {
      // 系列开篇：大编号 + 细线 + 系列名
      labIn(K, c01(p * 1.6), d.a ?? '', 50, 22, 7, { kind: 'big', acc: true }, 'fade')
      ln(K, [[50 - 30 * E.out(c01(p * 1.5 - 0.2)), 33], [50 + 30 * E.out(c01(p * 1.5 - 0.2)), 33]], { color: pen.sub })
      labIn(K, c01(p * 1.5 - 0.4), d.b ?? '', 50, 42, 4.2, {}, 'fade')
      if (still) dot(K, 50 + 30 * Math.sin(t * 0.8), 33, 0.6, pen.accent)
      break
    }
    case 'qType': {
      // 一个问题一个字一个字打出来，光标在后面闪
      const s = d.a ?? ''
      const ch = Array.from(s)
      const n = ch.length
      const size = Math.min(8, 80 / Math.max(6, n) / 1.3)
      const shown = Math.ceil(n * c01(p * 1.15))
      const txt = ch.slice(0, shown).join('')
      const bx = lab(K, txt || ' ', 50, 30, size, { kind: 'big', alpha: txt ? 1 : 0 })
      const caretX = (bx.x + bx.w - K.a.x) / K.k + 1
      if (!still || Math.floor(t * 2) % 2 === 0) ln(K, [[caretX, 30 - size * 0.7], [caretX, 30 + size * 0.7]], { color: pen.accent, w: 2 })
      break
    }
  }
  c.restore()
}
void split2
