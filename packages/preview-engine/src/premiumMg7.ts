/**
 * 叙事排版 风格7 的 MG 演示：按 TED-Ed《How do you know you exist?》字幕做（笛卡尔、感官、做梦、邪恶天才、我思故我在）。
 * 风格7 的 MG 多半放在方形小窗旁边，所以每种都画得元素少、字大。素净版规则同前。
 */
import { c01, E, lerp, type Box, type Ctx, type DemoData, type Geo, type Pen } from './pushKit'
import { arc, dot, its, lab, labIn, ln, personIcon, rect, seq, startDemo, TAU, type V } from './premiumMg'

export const MG7_KINDS = [
  'dMirror', 'dBook', 'dTopple', 'dSenses', 'dMistake', 'dBall', 'dBody', 'dDream', 'dDreamActs', 'dAwake',
  'dProof', 'dAbstract', 'dMask', 'dStrings', 'dRow', 'dVote', 'dThink', 'dNothing', 'dCogito', 'dYou'
] as const
export type Mg7Kind = (typeof MG7_KINDS)[number]
const SET: ReadonlySet<string> = new Set(MG7_KINDS)
export const isMg7 = (k: string): k is Mg7Kind => SET.has(k)

export const MG7_DEFAULTS: Record<Mg7Kind, DemoData> = {
  dMirror: { a: '你怎么知道', b: '自己真的存在？' },
  dBook: { a: '《第一哲学沉思集》', b: '笛卡尔' },
  dTopple: { a: '推翻所有先入为主', note: '从根上重想' },
  dSenses: { items: ['眼睛', '耳朵', '手'], a: '世界' },
  dMistake: { a: '远处看错人', note: '感官有时会骗你' },
  dBall: { a: '以为接得住', note: '球却掉在地上' },
  dBody: { items: ['眼睛', '手', '身体'], a: '组成了你' },
  dDream: { a: '如果你在做梦呢？' },
  dDreamActs: { items: ['游泳', '飞翔', '打怪兽'], note: '身体还躺在床上' },
  dAwake: { a: '醒着：知道自己醒着', b: '睡着：不知道自己睡着' },
  dProof: { a: '证明这不是梦', note: '做不到' },
  dAbstract: { items: ['时间', '形状', '颜色', '数字'], note: '都可能不是真的' },
  dMask: { a: '邪恶天才', note: '捏造了一切？' },
  dStrings: { a: '被骗着相信', note: '世界、感知、身体' },
  dRow: { a: '人生只是一场梦？' },
  dVote: { a: '你被说服了吗？', items: ['是', '还没'] },
  dThink: { a: '思', note: '一个有思想的存在' },
  dNothing: { a: '就算你认为自己什么都不是', b: '你也在想' },
  dCogito: { a: '我思故我在', b: 'Cogito, ergo sum' },
  dYou: { a: '你', b: '也是这样' }
}

export function drawMg7(c: Ctx, kind: Mg7Kind, b0: Box, d0: DemoData, p: number, t: number, pen: Pen, g: Geo): void {
  const def = MG7_DEFAULTS[kind]
  const { K, d } = startDemo(c, b0, d0, def, p, t, pen, g)
  const still = p >= 1
  c.save()
  switch (kind) {
    case 'dMirror': {
      // 一个人和镜子里的人；镜子里的那个时有时无
      const pp = E.out(c01(p * 1.4))
      personIcon(K, 26, 44, 16)
      ln(K, [[50, 12], [50, 52]], { r: pp, color: pen.soft })
      c.save(); c.globalAlpha *= (still ? 0.35 + 0.35 * (0.5 + 0.5 * Math.sin(t * 1.6)) : pp * 0.6)
      personIcon(K, 74, 44, 16, pen.accent)
      c.restore()
      labIn(K, seq(K, 1, 3), d.a ?? '', 50, 6, 3.6, {}, 'fade')
      labIn(K, seq(K, 2, 3), d.b ?? '', 50, 58, 4, { acc: true }, 'fade')
      break
    }
    case 'dBook': {
      // 翻开的书：两页、书脊，一页一页翻
      const pp = E.out(c01(p * 1.3))
      ln(K, [[14, 16], [50, 20], [86, 16], [86, 46], [50, 50], [14, 46], [14, 16]], { r: pp })
      ln(K, [[50, 20], [50, 50]], { r: pp, color: pen.soft })
      for (let i = 0; i < 4; i++) ln(K, [[20, 24 + i * 5], [44, 27 + i * 5]], { r: E.out(c01(p * 1.4 - 0.3 - i * 0.05)), color: pen.soft })
      const flip = still ? (t * 0.35) % 1 : 0
      if (still) { const x = lerp(86, 14, E.inOut(flip)); ln(K, [[50, 20], [x, lerp(16, 18, Math.sin(flip * Math.PI))], [x, 46], [50, 50]], { color: pen.accent }) }
      labIn(K, seq(K, 1, 3), d.a ?? '', 50, 57, 3.8, { acc: true }, 'fade')
      labIn(K, seq(K, 2, 3), d.b ?? '', 50, 9, 3.4, {}, 'fade')
      break
    }
    case 'dTopple': {
      // 一摞方块，从上往下一块块倒掉
      for (let i = 0; i < 5; i++) {
        const fall = c01(p * 1.6 - 0.2 - (4 - i) * 0.15)
        const y = 48 - i * 7
        const an = E.in(fall) * (i % 2 ? 0.6 : -0.6)
        const dx = E.in(fall) * (i % 2 ? 12 : -12)
        const [cx, cy] = [K.a.x + (30 + dx) * K.k, K.a.y + (y + E.in(fall) * (48 - y)) * K.k]
        c.save(); c.translate(cx, cy); c.rotate(an); c.translate(-cx, -cy)
        ln(K, rect(22 + dx, y - 6 + E.in(fall) * (48 - y), 16, 6), { color: i === 4 ? pen.accent : pen.ink })
        c.restore()
      }
      ln(K, [[6, 54], [56, 54]], { color: pen.sub })
      labIn(K, seq(K, 1, 3), d.a ?? '', 78, 24, 3.6, { acc: true }, 'fade')
      if (d.note) labIn(K, seq(K, 2, 3), d.note, 78, 34, 3.2, { alpha: 0.8 }, 'fade')
      break
    }
    case 'dSenses': {
      const L = its(d, def, 3)
      // 三个感官（细线小图标）各一条线指到「世界」那个圆
      const ys = [14, 30, 46]
      const pp0 = E.out(seq(K, 0, 4))
      ln(K, arc(14, ys[0]!, 5, 2.6, Math.PI * 1.1, Math.PI * 1.9), { r: pp0 }); ln(K, arc(14, ys[0]! - 5, 5, 2.6, Math.PI * 0.1, Math.PI * 0.9), { r: pp0 }); dot(K, 14, ys[0]!, 1, pen.ink, pp0)
      ln(K, arc(14, ys[1]!, 3.5, 4.5, -Math.PI * 0.5, Math.PI * 0.7), { r: E.out(seq(K, 1, 4)) })
      ln(K, [[10, ys[2]! + 4], [10, ys[2]! - 3], [13, ys[2]! - 5], [16, ys[2]! - 3], [18, ys[2]! + 4]], { r: E.out(seq(K, 2, 4)) })
      ln(K, arc(80, 30, 12, 12), { r: E.out(seq(K, 3, 4)), color: pen.accent })
      L.forEach((s, i) => {
        const pp = seq(K, i, 4, 0.2)
        labIn(K, pp, s, 30, ys[i]!, 3.4, { align: 'left' }, 'fade')
        ln(K, [[44, ys[i]!], [67, 30 + (ys[i]! - 30) * 0.4]], { r: E.out(c01(pp * 1.4 - 0.3)), color: pen.soft, arrow: true })
      })
      labIn(K, seq(K, 3, 4), d.a ?? '', 80, 30, 4.4, { acc: true }, 'fade')
      if (still) { const u0 = (t * 0.5) % 1; const i = Math.floor(t * 0.5) % 3; dot(K, lerp(44, 67, u0), lerp(ys[i]!, 30 + (ys[i]! - 30) * 0.4, u0), 0.7, pen.accent) }
      break
    }
    case 'dMistake': {
      // 远处一个人影，近了一看变成另一个人（两个剪影交替）
      const m = still ? 0.5 + 0.5 * Math.sin(t * 1.2) : E.inOut(c01(p * 1.2))
      c.save(); c.globalAlpha *= 1 - m; personIcon(K, 34, 42, 14); c.restore()
      c.save(); c.globalAlpha *= m; personIcon(K, 34, 42, 14, pen.accent); ln(K, [[29, 30], [39, 30]], { color: pen.accent }); c.restore()
      lab(K, '?', 46, 20, 5, { kind: 'big', acc: true, alpha: c01(p * 1.6 - 0.6) })
      labIn(K, seq(K, 1, 3), d.a ?? '', 74, 26, 3.8, {}, 'fade')
      if (d.note) labIn(K, seq(K, 2, 3), d.note, 74, 36, 3.2, { acc: true }, 'fade')
      break
    }
    case 'dBall': {
      // 球画一条抛物线飞过来，手套在等，球从手套前面掉下去
      const u0 = still ? (t * 0.35) % 1 : E.inOut(p) * 0.85
      const path: V[] = Array.from({ length: 31 }, (_, i) => { const v = i / 30; return [lerp(8, 70, v), 46 - Math.sin(v * Math.PI) * 30 + v * v * 12] })
      ln(K, path, { color: pen.soft, dash: true })
      const q = path[Math.min(30, Math.floor(u0 * 30))]!
      ln(K, arc(q[0], q[1], 2, 2), { color: pen.accent })
      ln(K, arc(76, 36, 6, 7, -Math.PI * 0.4, Math.PI * 1.4))
      ln(K, [[6, 58], [94, 58]], { color: pen.sub })
      labIn(K, seq(K, 1, 3), d.a ?? '', 30, 8, 3.4, {}, 'fade')
      if (d.note) labIn(K, seq(K, 2, 3), d.note, 76, 50, 3.2, { acc: true }, 'fade')
      break
    }
    case 'dBody': {
      const L = its(d, def, 3)
      // 人形（大一点）+ 三条引线标出眼睛、手、身体
      personIcon(K, 34, 52, 34)
      const pts: V[] = [[34, 23], [22, 47], [34, 44]]
      L.forEach((s, i) => {
        const pp = seq(K, i, 3, 0.25)
        dot(K, pts[i]![0], pts[i]![1], 0.8, pen.accent, pp)
        ln(K, [pts[i]!, [62, 16 + i * 14]], { r: E.out(pp), color: pen.soft })
        labIn(K, pp, s, 66, 16 + i * 14, 3.6, { align: 'left' }, 'left')
      })
      if (d.a) labIn(K, seq(K, 3, 4), d.a, 74, 58, 3.6, { acc: true }, 'fade')
      break
    }
    case 'dDream': {
      // 一张床（细线）+ 床上一个人 + 头上一串思考泡，越飘越大
      const pp = E.out(c01(p * 1.4))
      ln(K, [[10, 48], [62, 48]], { r: pp }); ln(K, [[10, 40], [10, 52]], { r: pp }); ln(K, [[62, 44], [62, 52]], { r: pp })
      ln(K, arc(18, 42, 3, 3), { r: pp }); ln(K, [[22, 44], [58, 44]], { r: pp, color: pen.soft })
      ;[[26, 34, 1.4], [32, 28, 2.2], [42, 18, 8]].forEach(([x, y, r], i) => { const e = E.out(seq(K, i, 3, 0.25)); const br = still && i === 2 ? Math.sin(t * 1.4) * 0.6 : 0; ln(K, arc(x!, y!, (r! + br) * e * 1.5, (r! + br) * e), { color: i === 2 ? pen.accent : pen.soft }) })
      labIn(K, seq(K, 2, 3), 'z', 42, 18, 4, { acc: true }, 'fade')
      labIn(K, seq(K, 2, 3), d.a ?? '', 80, 30, 3.6, {}, 'fade')
      break
    }
    case 'dDreamActs': {
      const L = its(d, def, 3)
      // 梦里的三件事：波浪（游泳）、翅膀（飞）、三角牙（怪兽），一件件浮出来
      L.forEach((s, i) => {
        const pp = seq(K, i, 3, 0.3)
        const x = 18 + i * 32
        const bob = still ? Math.sin(t * 1.5 + i) * 1 : 0
        c.save(); c.globalAlpha *= pp
        if (i === 0) ln(K, Array.from({ length: 21 }, (_, k2) => [x - 9 + k2 * 0.9, 24 + bob + Math.sin(k2 * 0.9 + t * 2) * 2] as V), { color: pen.accent })
        else if (i === 1) { ln(K, [[x - 10, 26 + bob], [x - 3, 18 + bob], [x, 24 + bob]], { color: pen.accent }); ln(K, [[x + 10, 26 + bob], [x + 3, 18 + bob], [x, 24 + bob]], { color: pen.accent }) }
        else ln(K, [[x - 9, 20 + bob], [x - 6, 28 + bob], [x - 3, 20 + bob], [x, 28 + bob], [x + 3, 20 + bob], [x + 6, 28 + bob], [x + 9, 20 + bob]], { color: pen.accent })
        c.restore()
        labIn(K, pp, s, x, 40, 3.6, {}, 'fade')
      })
      if (d.note) labIn(K, seq(K, 3, 4), d.note, 50, 54, 3.2, { alpha: 0.8 }, 'fade')
      break
    }
    case 'dAwake': {
      // 左边太阳 + 勾，右边月亮 + 问号
      const p0 = E.out(seq(K, 0, 2, 0.4)), p1 = E.out(seq(K, 1, 2, 0.4))
      ln(K, arc(22, 22, 6, 6), { r: p0 }); for (let i = 0; i < 8; i++) { const an = (i / 8) * TAU + (still ? t * 0.2 : 0); ln(K, [[22 + Math.cos(an) * 8, 22 + Math.sin(an) * 8], [22 + Math.cos(an) * 10, 22 + Math.sin(an) * 10]], { r: p0, color: pen.soft }) }
      ln(K, [[18, 38], [21, 41], [27, 34]], { r: p0, color: pen.accent })
      ln(K, arc(76, 22, 7, 7, Math.PI * 0.6, Math.PI * 1.9), { r: p1 }); ln(K, arc(79, 20, 6, 6, Math.PI * 0.75, Math.PI * 1.75), { r: p1, color: pen.soft })
      lab(K, '？', 76, 38, 5, { kind: 'big', acc: true, alpha: p1 })
      ln(K, [[50, 8], [50, 52]], { color: pen.soft })
      labIn(K, seq(K, 0, 2, 0.4), d.a ?? '', 24, 54, 3, {}, 'fade')
      labIn(K, seq(K, 1, 2, 0.4), d.b ?? '', 76, 54, 3, { acc: true }, 'fade')
      break
    }
    case 'dProof': {
      // 「证明」两个字后面一个空方框，光标在里面闪，最后一道斜线划掉
      labIn(K, c01(p * 1.6), d.a ?? '', 50, 18, 5, { kind: 'big' }, 'wipe')
      ln(K, rect(30, 28, 40, 14), { r: E.out(c01(p * 1.4 - 0.3)), color: pen.soft })
      if (still && Math.floor(t * 2) % 2 === 0) ln(K, [[33, 31], [33, 39]], { color: pen.ink })
      ln(K, [[28, 44], [72, 26]], { r: E.out(c01(p * 1.4 - 0.7)), color: pen.accent })
      if (d.note) labIn(K, c01(p * 1.4 - 0.7), d.note, 50, 52, 4, { acc: true }, 'fade')
      break
    }
    case 'dAbstract': {
      const L = its(d, def, 4)
      // 四格：钟、三角形、几个淡色点、数字 7；停稳后一格格变淡（可能不是真的）
      L.forEach((s, i) => {
        const pp = seq(K, i, 4, 0.2)
        const x = 16 + i * 23
        const fade = still ? 0.45 + 0.55 * (0.5 + 0.5 * Math.cos(t * 1.2 + i * 1.4)) : 1
        c.save(); c.globalAlpha *= pp * fade
        if (i === 0) { ln(K, arc(x, 24, 7, 7)); ln(K, [[x, 24], [x, 19]]); ln(K, [[x, 24], [x + 4, 26]], { color: pen.accent }) }
        else if (i === 1) ln(K, [[x, 17], [x + 7, 30], [x - 7, 30], [x, 17]], { color: pen.accent })
        else if (i === 2) [0, 1, 2].forEach((k2) => dot(K, x - 4 + k2 * 4, 24 + (k2 % 2) * 3, 1.6, k2 === 1 ? pen.accent : pen.ink, 0.8))
        else lab(K, '7', x, 24, 9, { kind: 'big' })
        c.restore()
        labIn(K, pp, s, x, 40, 3.6, {}, 'fade')
      })
      if (d.note) labIn(K, seq(K, 4, 5, 0.2), d.note, 50, 54, 3.2, { acc: true }, 'fade')
      break
    }
    case 'dMask': {
      // 一张面具（细线），眼洞里的光慢慢亮起
      const pp = E.out(c01(p * 1.4))
      ln(K, [[18, 18], [50, 14], [82, 18], [78, 34], [62, 44], [50, 40], [38, 44], [22, 34], [18, 18]], { r: pp })
      const glow = still ? 0.4 + 0.6 * (0.5 + 0.5 * Math.sin(t * 1.3)) : pp * 0.4
      ;[36, 64].forEach((x) => { ln(K, arc(x, 26, 6, 3), { r: pp }); dot(K, x, 26, 1.2, pen.accent, glow) })
      labIn(K, seq(K, 1, 3), d.a ?? '', 50, 52, 4.6, { kind: 'big', acc: true }, 'rise')
      if (d.note) labIn(K, seq(K, 2, 3), d.note, 50, 60, 3, { alpha: 0.8 }, 'fade')
      break
    }
    case 'dStrings': {
      // 上面一根横杆，几根线吊着一个小人，小人跟着线晃
      const sway = still ? Math.sin(t * 1.4) * 3 : (1 - E.out(p)) * 6
      ln(K, [[34 + sway, 8], [66 + sway, 8]], { r: E.out(c01(p * 1.5)) })
      const pts: Array<[number, number]> = [[38, 30], [62, 30], [50, 22]]
      pts.forEach(([x, y]) => ln(K, [[x + sway, 8], [x + sway * 0.5, y]], { r: E.out(c01(p * 1.4 - 0.2)), color: pen.soft }))
      personIcon(K, 50 + sway * 0.5, 44, 20, pen.accent)
      labIn(K, seq(K, 1, 3), d.a ?? '', 84, 24, 3.6, {}, 'fade')
      if (d.note) labIn(K, seq(K, 2, 3), d.note, 50, 58, 3, { alpha: 0.8 }, 'fade')
      break
    }
    case 'dRow': {
      // 一条水线、一个人在划小船，桨一前一后
      ln(K, Array.from({ length: 41 }, (_, i) => [4 + i * 2.3, 40 + Math.sin(i * 0.6 + (still ? t * 2 : 0)) * 0.8] as V), { r: E.out(c01(p * 1.4)), color: pen.accent })
      const x = still ? 30 + ((t * 4) % 40) : 30
      ln(K, [[x - 10, 36], [x + 10, 36], [x + 7, 40], [x - 7, 40], [x - 10, 36]])
      ln(K, arc(x, 30, 2, 2)); ln(K, [[x, 32], [x, 36]])
      const oar = Math.sin(t * 3) * 0.5
      ln(K, [[x, 33], [x - 8 + oar * 4, 42]], { color: pen.soft })
      labIn(K, seq(K, 1, 2), d.a ?? '', 50, 14, 4.2, {}, 'fade')
      break
    }
    case 'dVote': {
      const L = its(d, def, 2)
      labIn(K, c01(p * 1.6), d.a ?? '', 50, 14, 4.8, {}, 'fade')
      // 两个细框按钮；一个小光标在两个之间来回犹豫
      L.forEach((s, i) => { const x = i ? 66 : 34; ln(K, rect(x - 12, 28, 24, 10), { r: E.out(seq(K, i, 2, 0.3)), color: pen.soft }); labIn(K, seq(K, i, 2, 0.3), s, x, 33, 3.8, { acc: i === 0 }, 'fade') })
      const u0 = still ? 0.5 + 0.5 * Math.sin(t * 1.3) : 0
      const cx = lerp(36, 68, u0)
      ln(K, [[cx, 40], [cx, 47], [cx + 2, 45], [cx + 4.5, 49]], { color: pen.ink })
      break
    }
    case 'dThink': {
      // 一个「思」字慢慢亮起，周围一圈细线一点点往外荡
      labIn(K, c01(p * 1.4), d.a ?? '思', 34, 30, 18, { kind: 'big', acc: true }, 'fade')
      for (let i = 0; i < 3; i++) { const r = 12 + (((still ? t * 0.5 : p) + i / 3) % 1) * 10; c.save(); c.globalAlpha *= 0.6 * (1 - (r - 12) / 10); ln(K, arc(34, 30, r, r), { color: pen.soft }); c.restore() }
      if (d.note) labIn(K, seq(K, 2, 3), d.note, 74, 30, 3.6, {}, 'fade')
      break
    }
    case 'dNothing': {
      // 0 在变：一条细线把 0 劈开，里面冒出一个点（还是有一个「在想」的你）
      labIn(K, c01(p * 1.4), '0', 30, 26, 22, { kind: 'big' }, 'fade')
      const pp = E.out(c01(p * 1.4 - 0.4))
      dot(K, 30, 26, 1.6 * pp + (still ? Math.sin(t * 2) * 0.3 : 0), pen.accent, pp)
      labIn(K, seq(K, 1, 3), d.a ?? '', 70, 20, 3.2, {}, 'fade')
      labIn(K, seq(K, 2, 3), d.b ?? '', 70, 32, 4.6, { acc: true }, 'rise')
      break
    }
    case 'dCogito': {
      // 四个字一个个落下来；底下一行拉丁文淡出来
      const s = Array.from(d.a ?? '')
      s.forEach((ch, i) => { const pp = seq(K, i, s.length, 0.25); labIn(K, pp, ch, 50 + (i - (s.length - 1) / 2) * 15, 26, 11, { kind: 'big', acc: i === s.length - 1 }, 'rise') })
      ln(K, [[22, 38], [78, 38]], { r: E.out(c01(p * 1.4 - 0.5)), color: pen.soft })
      labIn(K, c01(p * 1.4 - 0.6), d.b ?? '', 50, 46, 3.6, {}, 'fade')
      if (still) dot(K, 22 + 56 * ((t * 0.2) % 1), 38, 0.6, pen.accent)
      break
    }
    case 'dYou': {
      // 一根细箭头从中间伸出来指着观众（朝前、慢慢变大），旁边「你」
      const pp = E.out(c01(p * 1.3))
      const k = 1 + (still ? Math.sin(t * 1.6) * 0.06 : 0)
      ln(K, arc(36, 30, 14 * pp * k, 14 * pp * k), { color: pen.soft })
      ln(K, arc(36, 30, 7 * pp * k, 7 * pp * k), { color: pen.accent })
      dot(K, 36, 30, 1.4, pen.accent, pp)
      labIn(K, seq(K, 1, 3), d.a ?? '', 70, 26, 12, { kind: 'big', acc: true }, 'rise')
      labIn(K, seq(K, 2, 3), d.b ?? '', 70, 42, 3.8, {}, 'fade')
      break
    }
  }
  c.restore()
}
