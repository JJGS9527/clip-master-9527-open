/**
 * 排版元素（pk-template-）：「排版-开发」里已经做成视频效果「排版」的 5 张模板图（P1 生活方式、P2 短视频海报、
 * P3 旅行故事、P4 口播大字、P10 灵感墙）拆出来的独立元件——毛笔 / 粗黑标题 + 黄笔刷、对比标题、笔刷色带、
 * 对话气泡、字幕框、引号金句、作者名片、定位条、互动栏、话题、打勾 / 问题 / 编号 / 图标清单、时间轴、
 * 步骤卡、日程、VS、前后底签、正反方、声波、播放器、LOADING、撕纸便条、便签、手绘涂鸦。
 *
 * 画法和视频效果「排版」是同一份（layoutPb/els*.ts），这里只做贴纸包装：
 * - 在设备像素里画（先撤掉贴纸画布的缩放），阴影 / 线宽 / 字和模板里一模一样；
 * - 「大小 100%」时 1 个排版单位 = 画面短边 1%（scale 1），和竖屏模板里一样大；
 * - 文案标记同模板：`*字*` = 强调色，列表用「/」分隔（条目里本身有「/」时改用「|」）。
 * 坐标与时间约定见 kit.ts。id / 参数名会存进工程，发布后不能改。
 */
import type { StickerAssetDef } from '../stickers'
import * as E from '../layoutPb/els'
import * as UI from '../layoutPb/elsUi'
import { ease, inkOn, pColor, pSelect, pText, pToggle, pack, rgba, rrSub, type PackSpec, type S } from './kit'

export const TEMPLATE_STICKERS: StickerAssetDef[] = []
const add = (spec: Omit<PackSpec, 'cat'>): void => {
  TEMPLATE_STICKERS.push(pack({ ...spec, cat: 'template' }))
}

const { WHITE, INK, YELLOW, SH, FONT, ts } = E
const NAVY = '#1E3A6E'
const BLUE = '#2F6FE0'
const CORAL = '#F0465A'

// ── 包装 ────────────────────────────────────────────────────────────

/** 1 个排版单位 = 多少贴纸单位（贴纸 100 单位 = 短边 30%，排版 1 单位 = 短边 1%） */
const U = 100 / 30
/** 排版单位的外框 → 贴纸单位 */
const bx = (w: number, h: number): [number, number] => [w * U, h * U]

type X = (v: number) => number

/**
 * 在设备像素里画排版元件（先撤掉贴纸画布的缩放）：阴影 / 线宽 / 字和视频效果「排版」完全一样。
 * fn(g, x)：x(v) 把排版单位换成像素，原点在贴纸中心。
 */
function els(s: S, fn: (g: E.G, x: X) => void): void {
  const c = s.c
  c.save()
  c.scale(1 / s.k, 1 / s.k)
  const g: E.G = { c, u: U * s.k, t: s.t, still: s.still }
  fn(g, (v) => v * g.u)
  c.restore()
}

/** 入场进度（缓出）：delay 秒后开始、dur 秒走完；静态恒 1 */
const kin = (s: S, dur: number, delay = 0): number => (s.still ? 1 : ease.out3(s.in(dur, delay)))

/** 嫩叶枝（贴纸用）：一根弯茎，两侧交错长尖头叶、梢上一片；按 k 从下往上长。R = 半高 */
function leafSprig(g: E.G, x: number, y: number, R: number, col: string, k: number, rot: number): void {
  if (k <= 0) return
  const c = g.c
  const stem = (t: number): [number, number] => [2 * (1 - t) * t * R * 0.3, R * (1 - t) * (1 - t) - R * t * t]
  c.save()
  c.translate(x, y)
  c.rotate((rot * Math.PI) / 180)
  c.lineCap = 'round'
  c.beginPath()
  const grow = Math.min(1, k * 2)
  for (let i = 0; i <= 20; i += 1) {
    const [px, py] = stem((i / 20) * grow)
    if (i === 0) c.moveTo(px, py)
    else c.lineTo(px, py)
  }
  c.strokeStyle = col
  c.lineWidth = R * 0.08
  c.stroke()
  const leaves: Array<[number, number, number]> = [[0.2, -1, 0.62], [0.34, 1, 0.6], [0.52, -1, 0.56], [0.66, 1, 0.52], [1, 0, 0.5]]
  leaves.forEach(([t, side, len], i) => {
    const e = Math.max(0, Math.min(1, (k - 0.25 - i * 0.1) / 0.3))
    if (e <= 0) return
    const [px, py] = stem(t)
    const [qx, qy] = stem(Math.max(0, t - 0.04))
    const dir = Math.atan2(py - qy, px - qx) + side * 0.9
    const L = R * len * e
    const W = L * 0.3
    c.save()
    c.translate(px, py)
    c.rotate(dir)
    c.beginPath()
    c.moveTo(0, 0)
    c.bezierCurveTo(L * 0.2, -W * 1.25, L * 0.66, -W, L, 0)
    c.bezierCurveTo(L * 0.66, W, L * 0.2, W * 1.25, 0, 0)
    c.fillStyle = col
    c.fill()
    c.beginPath()
    c.moveTo(L * 0.08, 0)
    c.lineTo(L * 0.72, 0)
    c.strokeStyle = 'rgba(255,255,255,0.45)'
    c.lineWidth = R * 0.028
    c.stroke()
    c.restore()
  })
  c.restore()
}

const widest = E.widestW

/**
 * 斜排几行字：左对齐、第 i 行往右错 i × stagger、往下 i × lh 单位，整块（连最后一行下面 below 单位）居中在原点。
 * 返回每行几何（挂笔刷用）
 */
function slant(g: E.G, text: string, o: E.TitleOpt, deg: number, lh: number, stagger: number, k: number, below = 0): E.Row[] {
  const ls = text.split('\n')
  const u = g.u
  const a = (deg * Math.PI) / 180
  const ca = Math.cos(a)
  const sa = Math.sin(a)
  const firsts = ls.map((_, i): E.Pt => [i * stagger * u, i * lh * u])
  let x0 = Infinity
  let y0 = Infinity
  let x1 = -Infinity
  let y1 = -Infinity
  ls.forEach((row, i) => {
    const r = E.rowInfo(g, row, firsts[i], o.size, deg, o)
    const S0 = r.s
    const last = i === ls.length - 1
    for (const d of [-S0 / 2, r.w - S0 / 2]) {
      for (const e of [-S0 * 0.6, S0 * 0.6 + (last ? below * u : 0)]) {
        const px = r.x + d * ca - e * sa
        const py = r.y + d * sa + e * ca
        x0 = Math.min(x0, px)
        x1 = Math.max(x1, px)
        y0 = Math.min(y0, py)
        y1 = Math.max(y1, py)
      }
    }
  })
  const dx = -(x0 + x1) / 2
  const dy = -(y0 + y1) / 2
  return E.rowsAt(g, text, firsts.map(([px, py]): E.Pt => [px + dx, py + dy]), [o.size], [deg], o, k).rows
}

const icosOf = E.icosByNames

// ═══════════════════════════════════════════════════════════════════
// 标题 / 文字
// ═══════════════════════════════════════════════════════════════════

add({
  id: 'pk-template-brush-title',
  name: '毛笔标题·双股黄笔刷',
  box: bx(60, 48),
  scale: 1,
  at: [0.42, 0.2],
  kw: '标题 毛笔 手写 黄色 笔刷 下划线 口播 封面 美食 排版 灵感墙',
  note: '白色毛笔字逐行写出（整块往上斜），最后一行下面两股黄笔刷一前一后扫过去，收笔往上折一小笔',
  params: [pText('t', '标题（换行分行）', '在家也能做\n好吃的！'), pColor('accent', '笔刷色', YELLOW), pColor('ink', '字色', WHITE)],
  draw: (s) =>
    els(s, (g, x) => {
      const text = s.str('t', '在家也能做\n好吃的！')
      if (!text.trim()) return
      const deg = -12
      const col = s.col('accent', YELLOW)
      const rows = slant(g, text, ts.brush(10.6, s.col('ink', WHITE), { bold: 0.012, shadow: SH, maxW: x(62) }), deg, 15, 1, kin(s, 1.1), 9)
      const r = rows[rows.length - 1]
      const p1 = E.onRow(g, r, 0.6, 11.3, true)
      E.swash2(g, E.onRow(g, r, -6.25, 12.5), p1, col, kin(s, 0.5, 1.05), 1.5, 1.1)
      E.swashTail(g, p1, deg, col, kin(s, 0.2, 1.45), -2.4, -2.2, 0.8)
    })
})

add({
  id: 'pk-template-hei-title',
  name: '粗黑标题·黄字强调',
  box: bx(58, 42),
  scale: 1,
  at: [0.4, 0.17],
  kw: '标题 粗黑 大字 黄字 强调 干货 口播 封面 工作 排版 灵感墙',
  note: '两行白色粗黑体逐行写出，*星号*里的字变成强调色，最后一行下面一笔白色细笔刷扫过、尾巴回折',
  params: [pText('t', '标题（*强调*，换行分行）', '如何提升\n*工作效率？*'), pColor('accent', '强调色', YELLOW), pColor('ink', '字色', WHITE)],
  draw: (s) =>
    els(s, (g, x) => {
      const text = s.str('t', '如何提升\n*工作效率？*')
      if (!text.trim()) return
      const deg = -10.5
      const line = 'rgba(255,255,255,0.95)'
      const rows = slant(g, text, ts.hei(10.5, s.col('ink', WHITE), { accent: s.col('accent', YELLOW), shadow: SH, maxW: x(58) }), deg, 13.15, 0.7, kin(s, 1), 8)
      const r = rows[rows.length - 1]
      const p1 = E.onRow(g, r, -9.6, 8.2, true)
      E.swash(g, ...E.onRow(g, r, -5, 9.9), ...p1, line, kin(s, 0.4, 1), 0.75, 0.2)
      E.swashTail(g, p1, deg, line, kin(s, 0.25, 1.35), 6, 1.6, 0.6)
    })
})

add({
  id: 'pk-template-vs-title',
  name: '对比标题·前 VS 后',
  box: bx(92, 26),
  scale: 0.8,
  at: [0.5, 0.14],
  kw: '对比 VS 改造前 改造后 化妆前 化妆后 前后 城市 乡村 标题 排版 灵感墙',
  note: '左右两段黑字白边的毛笔字依次写出，中间的 VS 后面两笔黄笔刷交叉刷过（也可以换成黄色手写 VS）',
  params: [pText('l', '左', '改造前'), pText('r', '右', '改造后'), pSelect('look', 'VS 样式', 'splash', [['splash', '黄笔刷交叉'], ['hand', '黄色手写']]), pColor('accent', 'VS 色', YELLOW), pColor('ink', '字色', INK)],
  draw: (s) =>
    els(s, (g, x) => {
      const u = g.u
      const ink = s.col('ink', INK)
      const col = s.col('accent', YELLOW)
      const o = ts.brush(11, ink, { stroke: E.edgeFor(ink), strokeW: 1.1, maxW: x(38) })
      const L = s.str('l', '改造前')
      const R = s.str('r', '改造后')
      const wl = E.textW(g, L, { ...o, size: E.fitSize(g, L, o) })
      const wr = E.textW(g, R, { ...o, size: E.fitSize(g, R, o) })
      const gap = 11 * u
      const vx = (wl - wr) / 2
      E.title(g, L, vx - gap, 1.5 * u, { ...o, align: 'right', rot: -4 }, kin(s, 0.55))
      E.title(g, R, vx + gap, -1.5 * u, { ...o, align: 'left', rot: -4 }, kin(s, 0.55, 0.3))
      const kv = kin(s, 0.5, 0.55)
      if (s.str('look', 'splash') === 'hand') {
        E.title(g, 'VS', vx, 0, { size: 10.8, family: FONT.hand, weight: 700, italic: true, color: col, rot: -4, shadow: 'rgba(0,0,0,0.25)' }, kv)
        return
      }
      E.swash(g, vx - 8.5 * u, -5.5 * u, vx + 8 * u, 5.5 * u, col, E.sub(kv, 0, 0.6), 3.4, 0.1)
      E.swash(g, vx - 7.5 * u, 6 * u, vx + 8 * u, -6 * u, col, E.sub(kv, 0.3, 0.9), 3, 0.1)
      E.title(g, 'VS', vx, 0, { size: 10, family: FONT.black, weight: 900, italic: true, color: INK, rot: -5 }, E.sub(kv, 0.4, 1))
    })
})

add({
  id: 'pk-template-band',
  name: '笔刷色带结语',
  box: bx(74, 22),
  scale: 0.9,
  at: [0.5, 0.84],
  kw: '色带 笔刷 结语 标签 黄色 蓝色 高亮 总结 提问 排版 灵感墙',
  note: '一块干笔色带从左往右刷开（两头锯齿、带飞白），粗字跟着写出，整条微微往上斜；也可以换成干净的圆角纸条',
  params: [
    pText('t', '文字（换行分行）', '简单几步，轻松搞定！'),
    pColor('accent', '色带', YELLOW),
    pColor('ink', '字色', INK),
    pSelect('look', '样式', 'brush', [['brush', '干笔色带'], ['clean', '圆角纸条']])
  ],
  draw: (s) =>
    els(s, (g) => {
      const clean = s.str('look', 'brush') === 'clean'
      E.band(g, s.str('t', '简单几步，轻松搞定！'), 0, 0, { size: 5.4, bg: s.col('accent', YELLOW), color: s.col('ink', INK), weight: 900, rot: -6, padX: clean ? 0.9 : 1.1, padY: clean ? 0.45 : 0.55, clean, radius: clean ? 1.6 : 0, lift: true }, kin(s, 0.9))
    })
})

add({
  id: 'pk-template-bubble',
  name: '大白对话气泡',
  box: bx(66, 28),
  scale: 0.9,
  at: [0.5, 0.8],
  kw: '气泡 对话 字幕 白色 圆角 口播 聊天 说话 排版 灵感墙',
  note: '大圆角白气泡弹出来，两行黑字逐行写出；可以加左下 / 右下小尖角',
  params: [
    pText('t', '文字（换行分行）', '最近我发现了一个\n超级好用的小技巧…'),
    pColor('accent', '气泡色', WHITE),
    pColor('ink', '字色', INK),
    pSelect('tail', '尖角', 'none', [['none', '无'], ['bl', '左下'], ['br', '右下']])
  ],
  draw: (s) =>
    els(s, (g) => {
      const tail = s.str('tail', 'none')
      E.bubble(g, s.str('t', '最近我发现了一个\n超级好用的小技巧…'), 0, 0, { size: 5.8, color: s.col('ink', INK), bg: s.col('accent', WHITE), weight: 700, radius: 9, padX: 1.34, padY: 0.73, lh: 1.5, tail: tail === 'bl' || tail === 'br' ? tail : 'none' }, kin(s, 0.9))
    })
})

add({
  id: 'pk-template-caption',
  name: '口播字幕框',
  box: bx(60, 24),
  scale: 0.9,
  at: [0.5, 0.86],
  kw: '字幕 字幕框 描边 括号 三点 正在说 口播 对话 排版 灵感墙',
  note: '深色半透明圆角框淡入拉开，白字逐行写出；样式可选白描边、四角括号、右下三点（正在说话）',
  params: [
    pText('t', '字幕（换行分行）', '今天给大家分享几个\n非常实用的方法…'),
    pSelect('look', '样式', 'outline', [['outline', '白描边'], ['brackets', '四角括号'], ['dots', '三点·正在说']]),
    pColor('accent', '描边色', WHITE)
  ],
  draw: (s) =>
    els(s, (g) => {
      const look = s.str('look', 'outline')
      const text = s.str('t', '今天给大家分享几个\n非常实用的方法…')
      const k = kin(s, 0.9)
      if (look === 'brackets') E.caption(g, text, 0, 0, { size: 4.5, brackets: true, align: 'left', radius: 1.2, bg: 'rgba(14,16,22,0.55)', padY: 0.95, lh: 1.45, weight: 600 }, k)
      else if (look === 'dots') E.caption(g, text, 0, 0, { size: 4.7, dots: true, align: 'left', radius: 4, padX: 1.255, padY: 0.59, lh: 1.54, weight: 600 }, k)
      else E.caption(g, text, 0, 0, { size: 4.7, outline: rgba(s.col('accent', WHITE), 0.85), radius: 4, padX: 1.255, padY: 0.59, lh: 1.54, align: 'left', weight: 600 }, k)
    })
})

add({
  id: 'pk-template-quote',
  name: '大引号金句',
  box: bx(50, 56),
  scale: 0.9,
  at: [0.36, 0.42],
  kw: '引号 金句 语录 手写 情感 感悟 慢生活 排版 灵感墙',
  note: '左上大引号弹出，三行白色手写楷体逐行斜着写出，下面一道细笔刷，末尾下引号落下',
  params: [pText('t', '金句（换行分行）', '慢一点\n才是生活的\n正确打开方式'), pColor('accent', '引号色', WHITE), pColor('ink', '字色', WHITE)],
  draw: (s) =>
    els(s, (g, x) => {
      const text = s.str('t', '慢一点\n才是生活的\n正确打开方式')
      const n = Math.max(1, text.split('\n').length)
      const last = 42.5 + (n - 1) * 9.9
      // 参考图量的一组：左上大引号 → 斜排手写楷 → 细线 + 下引号；整组按外框居中
      const ox = -29
      const oy = -(24 + last + 12) / 2
      const Q = (a: number, b: number): E.Pt => [x(a + ox), x(b + oy)]
      const col = s.col('accent', WHITE)
      E.quote(g, ...Q(11, 29.4), 5.2, col, true, kin(s, 0.4))
      const rows: E.Pt[] = Array.from({ length: n }, (_, i) => Q(10.25, 42.5 + i * 9.9))
      E.rowsAt(g, text, rows, [6.75], [-7.3], ts.kai(6.75, s.col('ink', WHITE), { weight: 700, bold: 0.03, shadow: SH, maxW: x(46) }), kin(s, 1, 0.2))
      E.swash(g, ...Q(7.75, last + 9.3), ...Q(29.5, last + 6.5), rgba(col, 0.92), kin(s, 0.4, 1.1), 0.5, 0.1)
      E.quote(g, ...Q(36.6, last + 8.6), 5.2, col, false, kin(s, 0.4, 1.25))
    })
})

// ═══════════════════════════════════════════════════════════════════
// 名片 / 互动
// ═══════════════════════════════════════════════════════════════════

const CARD: Record<string, E.AuthorCardOpt> = E.CARD_STYLES

add({
  id: 'pk-template-author',
  name: '作者名片',
  box: bx(48, 22),
  scale: 1,
  at: [0.3, 0.7],
  kw: '名片 作者 头像 名字 账号 博主 副标 胶囊 口播 排版 灵感墙',
  note: '圆头像（白环）弹出，名字和副标跟着写出；样式可选白胶囊副标、纯文字、头像在上，或浅色底用的深字灰胶囊',
  params: [
    pText('name', '名字', '小鹿'),
    pText('sub', '副标', '生活分享'),
    pSelect('look', '样式', 'pill', [['pill', '白胶囊副标'], ['plain', '纯文字'], ['below', '头像在上'], ['light', '深字（浅色底）']])
  ],
  draw: (s) =>
    els(s, (g) => {
      const u = g.u
      const look = s.str('look', 'pill')
      const n = CARD[look] ?? CARD.pill
      const name = s.str('name', '小鹿')
      const subText = s.str('sub', '生活分享')
      const k = kin(s, 0.9)
      if (n.below) {
        const H = n.r + n.below[1] + (n.sub ?? n.size * 0.75) * 0.6
        E.authorCard(g, name, subText, 0, (-H / 2 + n.r) * u, n, k)
        return
      }
      const W = n.r * u + E.authorCardRight(g, name, subText, n)
      E.authorCard(g, name, subText, -W / 2 + n.r * u, 0, n, k)
    })
})

add({
  id: 'pk-template-follow',
  name: '名片 + 关注按钮',
  box: bx(74, 24),
  scale: 0.85,
  at: [0.5, 0.6],
  kw: '关注 名片 头像 加关注 订阅 结尾 感谢观看 互动 排版 灵感墙',
  note: '大头像名片弹出，右边珊瑚红「+ 关注」胶囊随后弹出，之后隔一会儿轻轻跳一下提醒点关注',
  params: [pText('name', '名字', '阿杰'), pText('sub', '副标', '关注我'), pText('follow', '按钮', '+ 关注'), pColor('accent', '按钮色', CORAL)],
  draw: (s) =>
    els(s, (g) => {
      const u = g.u
      const n: E.AuthorCardOpt = { r: 10.6, ring: 0.75, size: 4.75, gap: 4.65, dy: -2.6, sub: 4.4, subDy: 4, subInk: 'rgba(255,255,255,0.92)', subWt: 600, shadow: SH }
      const name = s.str('name', '阿杰')
      const subText = s.str('sub', '关注我')
      const tw = Math.max(E.textW(g, name, { size: 4.75, weight: 800 }), E.textW(g, subText, { size: 4.4, weight: 600 }))
      const W = (n.r * 2 + (n.gap ?? 3) + 7 + 25.6) * u + tw
      E.authorCard(g, name, subText, -W / 2 + n.r * u, 0, n, kin(s, 0.9))
      const beat = s.still ? 0 : Math.pow(Math.max(0, Math.sin((s.t - 1.4) * 2.4)), 12) * 0.08
      const px = W / 2 - 12.8 * u
      g.c.save()
      g.c.translate(px, 0)
      g.c.scale(1 + beat, 1 + beat)
      E.pill(g, s.str('follow', '+ 关注'), 12.8 * u, 0, { size: 4.75, bg: s.col('accent', CORAL), fg: WHITE, weight: 800, w: 25.6, h: 1.98, align: 'right' }, kin(s, 0.5, 0.7))
      g.c.restore()
    })
})

add({
  id: 'pk-template-location',
  name: '定位条·这里真的太美了',
  box: bx(50, 15),
  scale: 1,
  at: [0.62, 0.42],
  kw: '定位 地点 打卡 旅行 位置 白条 小尾巴 排版 灵感墙',
  note: '白色圆角条带下沿小尾巴弹出来，左边实心定位标，粗黑字写在条上',
  params: [pText('t', '文字', '这里真的太美了！'), pColor('accent', '定位标', NAVY)],
  draw: (s) =>
    els(s, (g, x) => {
      const text = s.str('t', '这里真的太美了！')
      E.pinBar(g, text, -E.pinBarW(g, text) / 2, x(-1.3), s.col('accent', NAVY), kin(s, 0.6))
    })
})


add({
  id: 'pk-template-social',
  name: '点赞评论分享互动栏',
  box: bx(76, 20),
  scale: 0.85,
  at: [0.5, 0.82],
  kw: '点赞 评论 分享 收藏 互动 三连 结尾 图标 排版 灵感墙',
  note: '一排实心图标依次弹出，下面一行小字，中间细竖线隔开（按文字自动配心 / 气泡 / 分享 / 星）',
  params: [pText('t', '按钮（/分隔）', '点赞/评论/分享'), pColor('accent', '颜色', WHITE)],
  draw: (s) =>
    els(s, (g) => {
      const labels = E.listOf(s.str('t', '点赞/评论/分享')).slice(0, 5)
      if (!labels.length) return
      const fb: E.Solid[] = ['heart', 'chat', 'share', 'star', 'bookmark']
      const items = labels.map((l, i): [E.Solid, string] => [E.solidByName(l, fb[i]), l])
      const col = s.col('accent', WHITE)
      UI.socialBar(g, items, 0, g.u * 1.4, 24 * items.length, { dividers: true, size: 6.67, labelK: 0.66, labelWt: 800, iconCol: col, ink: col }, kin(s, 1))
    })
})

add({
  id: 'pk-template-topic',
  name: '#话题胶囊',
  box: bx(58, 15),
  scale: 0.9,
  at: [0.45, 0.88],
  kw: '话题 标签 井号 hashtag 今日话题 胶囊 评论 聊天 排版',
  note: '白色胶囊（彩色描边）弹出来，右上角一个圆底小气泡图标跟着冒出来',
  params: [pText('t', '话题', '#今日话题'), pColor('accent', '描边 / 图标', '#FF5B8A')],
  draw: (s) =>
    els(s, (g) => {
      const u = g.u
      const col = s.col('accent', '#FF5B8A')
      const text = s.str('t', '#今日话题')
      const w = E.textW(g, text, { size: 5.2, weight: 900 }) + 2 * 2 * 5.2 * u
      const px = -2.4 * u
      E.pill(g, text, px, 0, { size: 5.2, bg: WHITE, fg: INK, weight: 900, padX: 2, h: 2.1, outline: col }, kin(s, 0.5))
      const kb = kin(s, 0.4, 0.45)
      if (kb <= 0) return
      g.c.save()
      g.c.translate(px + w / 2 + u, -0.5 * u)
      g.c.scale(E.eb(kb), E.eb(kb))
      E.icoBadge(g, 'chat', 0, 0, 3.6, col, WHITE)
      g.c.restore()
    })
})

// ═══════════════════════════════════════════════════════════════════
// 清单
// ═══════════════════════════════════════════════════════════════════

add({
  id: 'pk-template-checks',
  name: '打勾清单',
  box: bx(42, 36),
  scale: 1,
  at: [0.68, 0.45],
  kw: '清单 打勾 勾选 要点 干货 待办 列表 对勾 黄勾 排版 灵感墙',
  note: '一条一条打上勾、字跟着写出；勾可以是大号黄勾、黄色实心方块勾或空心圆圈勾',
  params: [
    pText('t', '清单（/分隔）', '时间管理/工具推荐/实用技巧'),
    pSelect('look', '勾的样式', 'tick', [['tick', '大号黄勾'], ['fill', '实心方块勾'], ['ring', '空心圆圈勾']]),
    pColor('accent', '勾的颜色', YELLOW),
    pColor('ink', '字色', WHITE)
  ],
  draw: (s) =>
    els(s, (g, x) => {
      const items = E.listOf(s.str('t', '时间管理/工具推荐/实用技巧')).slice(0, 8)
      if (!items.length) return
      const o = UI.checksLook(s.str('look', 'tick'), s.col('accent', YELLOW), s.col('ink', WHITE))
      const maxT = 54
      const W = UI.checksTextX(o) + Math.min(maxT, widest(g, items, o) / g.u)
      const H = (items.length - 1) * (o.gap ?? 1.65) * o.size
      UI.checks(g, items, x(-W / 2), x(-H / 2), { ...o, maxW: x(maxT) }, kin(s, 1.2))
    })
})

add({
  id: 'pk-template-q-list',
  name: 'Q 问题胶囊清单',
  box: bx(72, 66),
  scale: 0.85,
  at: [0.42, 0.55],
  kw: 'Q 问题 提问 大家都在问 QA 答疑 胶囊 清单 列表 排版 灵感墙',
  note: '一条条白胶囊从左边滑进来，左边蓝色圆标写着 Q，粗黑问题字；问题多了自动往下排',
  params: [pText('t', '问题（/分隔）', '这个方法真的有效吗？/需要准备什么材料？/适合新手吗？/有什么注意事项？'), pColor('accent', '圆标色', BLUE), pColor('accent2', '胶囊色', WHITE)],
  draw: (s) =>
    els(s, (g, x) => {
      const items = E.listOf(s.str('t', '这个方法真的有效吗？/需要准备什么材料？/适合新手吗？/有什么注意事项？')).slice(0, 7)
      if (!items.length) return
      const o: UI.PillsOpt = { size: 5, h: 2.62, bg: s.col('accent2', WHITE), color: inkOn(s.col('accent2', WHITE), INK, WHITE), weight: 800, badge: 'q', badgeBg: s.col('accent', BLUE), badgeX: 7.5, badgeR: 3.1, badgeSize: 3.6, textX: 15, padR: 9.6, gap: 17, maxW: x(56) }
      const W = 15 + 9.6 + Math.min(56, widest(g, items, o) / g.u)
      UI.pills(g, items, x(-W / 2), x((-(items.length - 1) * 17) / 2), o, kin(s, 1.2))
    })
})

add({
  id: 'pk-template-num-list',
  name: '编号胶囊清单 1 2 3',
  box: bx(52, 44),
  scale: 1,
  at: [0.62, 0.55],
  kw: '编号 序号 123 要点 方法 技巧 学习 胶囊 清单 列表 排版 灵感墙',
  note: '等宽白胶囊从右边一条条滑进来，左端压一个藏青圆号（1、2、3…），字用同一个藏青色',
  params: [pText('t', '要点（/分隔）', '番茄工作法/费曼学习法/任务清单法'), pColor('accent', '主色', '#1F3F7A')],
  draw: (s) =>
    els(s, (g, x) => {
      const items = E.listOf(s.str('t', '番茄工作法/费曼学习法/任务清单法')).slice(0, 7)
      if (!items.length) return
      const col = s.col('accent', '#1F3F7A')
      const t0: E.TS = { size: 4.75, weight: 800 }
      const w = Math.max(46.25, Math.min(70, widest(g, items, t0) / g.u + 17))
      UI.pills(g, items, x(-w / 2 + 0.3), x((-(items.length - 1) * 15.3) / 2), { ...t0, w, h: 2.368, bg: WHITE, color: col, badge: 'num', badgeBg: col, badgeX: 3.4, badgeR: 4, badgeSize: 4.4, textX: 11.9, gap: 15.3, from: 'right' }, kin(s, 1.2))
    })
})

add({
  id: 'pk-template-icon-list',
  name: '图标卖点卡',
  box: bx(40, 62),
  scale: 1,
  at: [0.75, 0.5],
  kw: '卖点 测评 好物 图标 功能 优点 产品 白卡 清单 排版 灵感墙',
  note: '四张白色小卡从右边依次滑进来，左边蓝色圆底线稿图标，粗黑卖点字（图标按名字换：音乐 / 人像 / 电池 / 钱包 / 闹钟 / 水杯……）',
  params: [pText('t', '卖点（/分隔）', '音质表现/佩戴舒适/续航能力/性价比'), pText('icons', '图标（/分隔）', '音乐/人像/电池/钱包'), pColor('accent', '图标底色', BLUE)],
  draw: (s) =>
    els(s, (g, x) => {
      const items = E.listOf(s.str('t', '音质表现/佩戴舒适/续航能力/性价比')).slice(0, 7)
      if (!items.length) return
      const t0: E.TS = { size: 4.3, weight: 800 }
      const w = Math.max(33.75, Math.min(60, widest(g, items, t0) / g.u + 16))
      const icons = icosOf(s.str('icons', '音乐/人像/电池/钱包'), ['music', 'user', 'battery', 'wallet'])
      UI.pills(g, items, x(-w / 2), x((-(items.length - 1) * 15.4) / 2), { ...t0, w, h: 2.907, bg: WHITE, color: INK, badge: 'icon', icons, badgeBg: s.col('accent', BLUE), badgeX: 6.25, badgeR: 3.1, textX: 12.1, radius: 1.5, gap: 15.4, from: 'right' }, kin(s, 1.2))
    })
})

add({
  id: 'pk-template-habits',
  name: '彩色图标习惯清单',
  box: bx(62, 70),
  scale: 0.85,
  at: [0.5, 0.55],
  kw: '习惯 自律 生活 清单 彩色 图标 早睡早起 喝水 运动 阅读 排版 灵感墙',
  note: '五条半透明白色圆角卡依次出现，每条左边一个彩色圆标（闹钟 / 水杯 / 哑铃 / 书 / 笑脸），字写在右边',
  params: [pText('t', '习惯（/分隔）', '早睡早起/多喝水/坚持运动/阅读书籍/保持好心情'), pText('icons', '图标（/分隔）', '闹钟/水杯/哑铃/书/笑脸')],
  draw: (s) =>
    els(s, (g, x) => {
      const items = E.listOf(s.str('t', '早睡早起/多喝水/坚持运动/阅读书籍/保持好心情')).slice(0, 8)
      if (!items.length) return
      const t0: E.TS = { size: 5.4, weight: 700 }
      const w = Math.max(60, Math.min(84, widest(g, items, t0) / g.u + 29))
      const icons = icosOf(s.str('icons', '闹钟/水杯/哑铃/书/笑脸'), ['alarm', 'water', 'dumbbell', 'book', 'smile'])
      UI.pills(g, items, x(-w / 2), x((-(items.length - 1) * 13.75) / 2), { ...t0, w, h: 2.315, bg: 'rgba(255,255,255,0.88)', color: '#2B2B33', badge: 'icon', icons, iconBgs: ['#F6B93B', '#4C8DF6', '#F0616D', '#9B6CF2', '#F59E3B'], badgeX: 10.85, badgeR: 3.5, textX: 19.1, radius: 2, gap: 13.75 }, kin(s, 1.3))
    })
})

add({
  id: 'pk-template-timeline',
  name: '我的一天·时间轴',
  box: bx(44, 82),
  scale: 0.85,
  at: [0.32, 0.55],
  kw: '时间轴 时间线 日程 一天 vlog 安排 几点 时间 排版 灵感墙',
  note: '一根竖线从上往下长出来，首尾大圆点、第二行小圆点，每行「时间 + 事情」依次写出',
  params: [pText('t', '日程（时间 内容/…）', '07:00 起床早餐/09:00 工作学习/12:30 美食时间/15:00 运动健身/19:00 朋友聚会/22:00 沉浸阅读'), pColor('accent', '圆点色', YELLOW), pColor('ink', '字色', WHITE)],
  draw: (s) =>
    els(s, (g, x) => {
      const rows = E.pairsOf(s.str('t', '07:00 起床早餐/09:00 工作学习/12:30 美食时间/15:00 运动健身/19:00 朋友聚会/22:00 沉浸阅读')).slice(0, 9)
      const n = rows.length
      if (!n) return
      const ink = s.col('ink', WHITE)
      const col = s.col('accent', YELLOW)
      const o: E.TS = { size: 4.7, color: ink, weight: 700, shadow: SH }
      const tw = Math.min(40, widest(g, rows.map((r) => r[1]), o) / g.u)
      const W = 4.7 * (1 + 3.26) + tw
      const span = 13.3 * n
      const dots = rows.map((_, i) => (i === 0 || i === n - 1 ? 1.5 : i === 1 ? 0.8 : 0))
      UI.timeline(g, rows, x(-W / 2), x(-span / 2), x(span / 2), { ...o, dot: col, lineCol: rgba(ink, 0.7), lineW: 0.4, timeW: 3.26, timeK: 0.94, dots, maxW: x(40) }, kin(s, 1.4))
    })
})

add({
  id: 'pk-template-steps',
  name: '编号步骤卡 STEP',
  box: bx(70, 80),
  scale: 0.75,
  at: [0.5, 0.55],
  kw: '步骤 教程 流程 STEP 编号 卡片 方法 新手 排版 生活方式',
  note: '三张白卡一张张浮出来，左边深色圆号（下面一行小 STEP），右边粗字标题和一行灰色说明',
  params: [pText('t', '步骤（标题 说明｜…）', '导入素材 把视频/图片拖入时间线|简单剪辑 分割/删除/调整顺序|添加效果 字幕/音乐/转场'), pColor('accent', '编号色', INK)],
  draw: (s) =>
    els(s, (g, x) => {
      const rows = E.pairsOf(s.str('t', '导入素材 把视频/图片拖入时间线|简单剪辑 分割/删除/调整顺序|添加效果 字幕/音乐/转场')).slice(0, 5)
      if (!rows.length) return
      UI.numRows(g, rows, x(-34.5 + 5.1), x((-(rows.length - 1) * 27.1) / 2), { size: 5.2, color: INK, weight: 700, subInk: '#5A6070', numBg: s.col('accent', INK), gap: 27.1, card: 69, cardH: 24, cardPad: 5.1, cardBg: WHITE, subK: 0.83, lineGap: 7.8, numSub: 'STEP' }, kin(s, 1.3))
    })
})

add({
  id: 'pk-template-schedule',
  name: '日程胶囊',
  box: bx(40, 84),
  scale: 0.8,
  at: [0.72, 0.5],
  kw: '日程 计划 安排 时间 一天 胶囊 图标 vlog 生活 排版 生活方式',
  note: '五条白色圆角胶囊从右往左依次滑出，左边描边圆图标，名称加一行时间',
  params: [
    pText('t', '日程（名称 时间/…）', '早起运动 7:00-8:00/工作学习 9:00-12:00/美食放松 13:00-15:00/阅读提升 16:00-18:00/自由时间 19:00-22:00'),
    pText('icons', '图标（/分隔）', '跑步/电脑/美食/书/月亮'),
    pColor('accent', '图标色', INK)
  ],
  draw: (s) =>
    els(s, (g, x) => {
      const pairs = E.pairsOf(s.str('t', '早起运动 7:00-8:00/工作学习 9:00-12:00/美食放松 13:00-15:00/阅读提升 16:00-18:00/自由时间 19:00-22:00')).slice(0, 7)
      if (!pairs.length) return
      const icons = icosOf(s.str('icons', '跑步/电脑/美食/书/月亮'), ['run', 'laptop', 'bowl', 'book', 'moon'])
      const rows = pairs.map(([a, b], i): [string, string, E.Ico] => [a, b, icons[i % icons.length]])
      UI.schedule(g, rows, x(-19), x((-(rows.length - 1) * 16.9) / 2), 38, { size: 4.4, color: INK, weight: 500, h: 3.25, iconR: 3.5, ring: s.col('accent', INK), gap: 16.9, radius: 2.2 }, kin(s, 1.3))
    })
})

// ═══════════════════════════════════════════════════════════════════
// 对比
// ═══════════════════════════════════════════════════════════════════

add({
  id: 'pk-template-vs',
  name: 'VS 对决标',
  box: bx(30, 24),
  scale: 1.2,
  at: [0.5, 0.45],
  kw: 'VS 对决 对比 PK 二选一 正反 白圆 笔刷 手写 描边 排版 灵感墙',
  note: 'VS 带回弹弹出来；样式可选白圆红字、黄笔刷爆点黑字、黄色手写小 vs、描边大字',
  params: [
    pSelect('look', '样式', 'circle', [['circle', '白圆红字'], ['splash', '黄笔刷爆点'], ['script', '黄色手写'], ['outline', '描边大字']]),
    { ...pColor('accent', '红字 / 描边', '#F0454B'), when: [{ key: 'look', is: ['circle', 'outline'] }] },
    { ...pColor('accent2', '黄色', YELLOW), when: [{ key: 'look', is: ['splash', 'script'] }] }
  ],
  draw: (s) =>
    els(s, (g) => {
      const look = s.str('look', 'circle')
      const style = look === 'splash' || look === 'script' || look === 'outline' ? look : 'circle'
      const size = style === 'circle' ? 8.53 : style === 'splash' ? 10 : style === 'script' ? 10.5 : 12
      const col = style === 'splash' || style === 'script' ? s.col('accent2', YELLOW) : s.col('accent', '#F0454B')
      UI.vs(g, 0, 0, size, style, col, kin(s, 0.55), INK)
    })
})

add({
  id: 'pk-template-ba-tags',
  name: '前后对比底签',
  box: bx(96, 14),
  scale: 0.8,
  at: [0.5, 0.66],
  kw: '前后 对比 底签 原来的样子 现在的样子 改造 改造前 改造后 标签 排版 灵感墙',
  note: '左右两块圆角底签依次升起（左浅灰、右黄色），粗黑字写在上面，正好垫在左右两张对比图下面',
  params: [pText('l', '左', '原来的样子'), pText('r', '右', '现在的样子'), pColor('accent', '右边底色', YELLOW), pColor('accent2', '左边底色', '#EFEFEF')],
  draw: (s) =>
    els(s, (g) => {
      const u = g.u
      const t0: E.TS = { size: 5.9, weight: 900, color: INK }
      const L = s.str('l', '原来的样子')
      const R = s.str('r', '现在的样子')
      const wl = Math.max(36, E.textW(g, L, t0) / u + 10)
      const wr = Math.max(36, E.textW(g, R, t0) / u + 10)
      const W = wl + 8 + wr
      const tags: Array<[string, number, number, string]> = [
        [L, -W / 2, wl, s.col('accent2', '#EFEFEF')],
        [R, W / 2 - wr, wr, s.col('accent', YELLOW)]
      ]
      tags.forEach(([str, x0, w, bg], i) => {
        const k = kin(s, 0.5, 0.15 + i * 0.2)
        if (k <= 0) return
        const c = g.c
        c.save()
        c.translate(0, (1 - k) * 4 * u)
        c.globalAlpha *= Math.min(1, k * 1.6)
        c.beginPath()
        rrSub(c, x0 * u, -5.725 * u, w * u, 11.45 * u, 1.4 * u)
        E.softShadow(g, 0.22, 1.4, 0.4)
        E.fillIt(c, bg)
        E.noShadow(c)
        E.line(g, str, (x0 + w / 2) * u, 0.15 * u, { ...t0, color: inkOn(bg, INK, WHITE), maxW: (w - 4) * u }, k)
        c.restore()
      })
    })
})

add({
  id: 'pk-template-sides',
  name: '支持方 VS 反对方',
  box: bx(82, 22),
  scale: 0.85,
  at: [0.5, 0.7],
  kw: '支持方 反对方 正方 反方 辩论 观点 对决 VS 名字 胶囊 排版 灵感墙',
  note: '左蓝右红两枚身份胶囊弹出，下面各一枚白色名字胶囊，中间一个白圆 VS（可关掉）',
  params: [
    pText('l', '左方', '支持方'),
    pText('ln', '左名字', '小雨'),
    pText('r', '右方', '反对方'),
    pText('rn', '右名字', '阿凯'),
    pColor('accent', '左边色', '#2F7BEA'),
    pColor('accent2', '右边色', '#F0454B'),
    pToggle('vs', '中间 VS', true)
  ],
  draw: (s) =>
    els(s, (g) => {
      const u = g.u
      const sides: Array<[number, string, string, string]> = [
        [-25, s.str('l', '支持方'), s.col('accent', '#2F7BEA'), s.str('ln', '小雨')],
        [25, s.str('r', '反对方'), s.col('accent2', '#F0454B'), s.str('rn', '阿凯')]
      ]
      sides.forEach(([cx, side, col, name], i) => {
        E.pill(g, side, cx * u, -4.9 * u, { size: 5.1, bg: col, fg: WHITE, weight: 800, w: 28, h: 1.588, radius: 2.5 }, kin(s, 0.45, 0.1 + i * 0.12))
        if (name) E.pill(g, name, cx * u, 4.95 * u, { size: 5, bg: WHITE, fg: INK, weight: 800, w: 28, h: 1.92, radius: 2.5 }, kin(s, 0.45, 0.35 + i * 0.12))
      })
      if (s.on('vs', true)) UI.vs(g, 0, 0, 7.2, 'circle', s.col('accent2', '#F0454B'), kin(s, 0.5, 0.6))
    })
})

// ═══════════════════════════════════════════════════════════════════
// 声波 / 播放器
// ═══════════════════════════════════════════════════════════════════

add({
  id: 'pk-template-wave',
  name: '声波点线',
  box: bx(48, 10),
  scale: 1,
  at: [0.62, 0.9],
  kw: '声波 音频 点线 说话 语音 波形 播客 口播 排版 灵感墙',
  note: '一串小圆点连成线，中间两簇竖条随声音上下跳动',
  params: [pColor('accent', '颜色', WHITE)],
  draw: (s) =>
    els(s, (g) => {
      const u = g.u
      const col = rgba(s.col('accent', WHITE), 0.9)
      UI.waveLine(g, -22 * u, 22.1 * u, 0, 6.9 * u, col, [[-19 * u, -3.5 * u], [6.5 * u, 17.75 * u]], kin(s, 0.9))
    })
})

add({
  id: 'pk-template-music',
  name: '音乐播放器',
  box: bx(74, 28),
  scale: 0.8,
  at: [0.5, 0.8],
  kw: '音乐 播放器 歌曲 BGM 进度条 声波 暂停 上一首 下一首 排版 短视频海报',
  note: '一段声波跳起来，下面细进度条慢慢走，再一排「上一首 · 暂停 · 下一首」淡入',
  params: [pColor('accent', '颜色', WHITE)],
  draw: (s) =>
    els(s, (g) => {
      const u = g.u
      const col = s.col('accent', WHITE)
      UI.musicUI(g, -36 * u, -12.6 * u, 72 * u, { lite: true, s: 1.9, ink: col, col }, kin(s, 1))
    })
})

add({
  id: 'pk-template-video-bar',
  name: '视频进度条',
  box: bx(90, 20),
  scale: 0.8,
  at: [0.5, 0.88],
  kw: '进度条 播放条 视频 时间 播放 暂停 控件 播放器 排版 短视频海报',
  note: '通栏进度条从左拉开，两端写时间，下面一排「上一个 · 播放（白圈）· 下一个」',
  params: [pText('t0', '当前时间', '00:12'), pText('t1', '总时长', '00:45'), pColor('accent', '颜色', WHITE)],
  draw: (s) =>
    els(s, (g) => {
      const u = g.u
      const col = s.col('accent', WHITE)
      UI.videoBar(g, -44 * u, -8.6 * u, 88 * u, { t0: s.str('t0', '00:12'), t1: s.str('t1', '00:45'), controls: true, under: true, s: 1.25, col, ink: col }, kin(s, 0.9))
    })
})

add({
  id: 'pk-template-loading',
  name: 'LOADING 进度条',
  box: bx(48, 14),
  scale: 0.9,
  at: [0.5, 0.86],
  kw: 'loading 加载 进度 等待 读条 英文 排版 短视频海报',
  note: '圆角进度框里的进度一点点往前走，上面的 LOADING 后面三个点轮流跳',
  params: [pText('t', '文字', 'LOADING'), pColor('accent', '颜色', WHITE)],
  draw: (s) =>
    els(s, (g) => {
      UI.loading(g, s.str('t', 'LOADING'), 0, 3.2 * g.u, 46, s.col('accent', WHITE), kin(s, 0.6), { s: 1.75, h: 5, center: true })
    })
})

// ═══════════════════════════════════════════════════════════════════
// 纸
// ═══════════════════════════════════════════════════════════════════

add({
  id: 'pk-template-torn-note',
  name: '撕纸手写便条',
  box: bx(56, 36),
  scale: 0.85,
  at: [0.66, 0.42],
  kw: '撕纸 便条 纸条 手写 白纸 留言 心情 排版 生活方式',
  note: '一张撕边白纸带着落影弹出来（微微斜着），两行手写楷体逐行写上去',
  params: [pText('t', '文字（换行分行）', '把日子过成\n自己喜欢的样子'), pColor('accent', '纸色', WHITE), pColor('ink', '字色', INK)],
  draw: (s) =>
    els(s, (g) => {
      E.tornNote(g, s.str('t', '把日子过成\n自己喜欢的样子'), 0, 0, { size: 5.3, family: FONT.kai, color: s.col('ink', INK), weight: 700, bold: 0.01, align: 'left', rot: -4, lh: 1.36, padX: 1.4, padY: 1.6, bg: s.col('accent', WHITE) }, kin(s, 1))
    })
})

add({
  id: 'pk-template-sticky',
  name: '彩色便签',
  box: bx(46, 38),
  scale: 0.9,
  at: [0.3, 0.45],
  kw: '便签 便利贴 胶带 计划 待办 备忘 手账 彩色 排版 生活方式',
  note: '一张彩色便签带回弹贴上（顶上一截和纸胶带、右下角卷起），手写字逐行出现',
  params: [pText('t', '文字（换行分行）', '今日计划\n早睡早起'), pColor('accent', '便签色', '#FCE79A'), pColor('ink', '字色', INK)],
  draw: (s) =>
    els(s, (g) => {
      E.sticky(g, s.str('t', '今日计划\n早睡早起'), 0, 0, { size: 5, family: FONT.kai, weight: 700, bold: 0.016, color: s.col('ink', INK), bg: s.col('accent', '#FCE79A'), w: 40, h: 30, rot: -3, lh: 1.45 }, kin(s, 0.9))
    })
})

// ═══════════════════════════════════════════════════════════════════
// 手绘涂鸦
// ═══════════════════════════════════════════════════════════════════

add({
  id: 'pk-template-bulb',
  name: '涂鸦·亮灯泡',
  box: bx(20, 21),
  scale: 1.5,
  at: [0.82, 0.3],
  kw: '灯泡 想法 点子 灵感 提问 涂鸦 手绘 黄色 排版 灵感墙',
  note: '线稿灯泡带回弹弹出，头顶五道光芒一闪一闪',
  params: [pColor('accent', '颜色', '#FFC93C')],
  draw: (s) =>
    els(s, (g) => {
      const col = s.col('accent', '#FFC93C')
      E.dBulb(g, 0, 1.5 * g.u, 5.6, col, kin(s, 0.6), rgba(col, 0.35))
    })
})

add({
  id: 'pk-template-plane',
  name: '涂鸦·纸飞机虚线',
  box: bx(28, 18),
  scale: 1.2,
  at: [0.75, 0.15],
  kw: '纸飞机 飞机 虚线 旅行 出发 梦想 涂鸦 手绘 排版 生活方式',
  note: '一道虚线尾迹先兜上来，线稿纸飞机接着弹出、飞在尾迹前头',
  params: [pColor('accent', '颜色', WHITE)],
  draw: (s) =>
    els(s, (g) => {
      E.dPlane(g, 6 * g.u, -2.5 * g.u, 4.5, s.col('accent', WHITE), kin(s, 1), -24, 8)
    })
})

add({
  id: 'pk-template-sparkles',
  name: '涂鸦·闪光三连',
  box: bx(18, 18),
  scale: 1.5,
  at: [0.8, 0.22],
  kw: '闪光 星光 亮晶晶 bling 闪烁 强调 涂鸦 手绘 排版',
  note: '一大两小三颗四角闪光依次冒出来，之后轮流呼吸闪',
  params: [pColor('accent', '颜色', YELLOW)],
  draw: (s) =>
    els(s, (g) => {
      const u = g.u
      const col = s.col('accent', YELLOW)
      E.dSparkle(g, 1.5 * u, -1.5 * u, 3.6, col, kin(s, 0.45))
      E.dSparkle(g, -5.5 * u, 4.5 * u, 2.2, col, kin(s, 0.4, 0.2), 0.3)
      E.dSparkle(g, 6 * u, 5.5 * u, 1.5, col, kin(s, 0.4, 0.35), 0.6)
    })
})

add({
  id: 'pk-template-smile',
  name: '涂鸦·笑脸',
  box: bx(11, 11),
  scale: 2.2,
  at: [0.8, 0.3],
  kw: '笑脸 开心 微笑 表情 可爱 涂鸦 手绘 排版 生活方式',
  note: '手绘笑脸带回弹弹出，之后左右轻轻摆',
  params: [pSelect('look', '样式', 'line', [['line', '线稿'], ['fill', '实心']]), pColor('accent', '颜色', YELLOW)],
  draw: (s) =>
    els(s, (g) => {
      E.dSmile(g, 0, 0, 4.3, s.col('accent', YELLOW), kin(s, 0.5), s.str('look', 'line') === 'fill')
    })
})

add({
  id: 'pk-template-crown',
  name: '涂鸦·小皇冠',
  box: bx(11, 11),
  scale: 2.2,
  at: [0.7, 0.2],
  kw: '皇冠 王冠 第一 最棒 女王 涂鸦 手绘 排版 生活方式',
  note: '手绘小皇冠（尖上带圆点）弹出来',
  params: [pSelect('look', '样式', 'line', [['line', '线稿'], ['fill', '实心']]), pColor('accent', '颜色', YELLOW)],
  draw: (s) =>
    els(s, (g) => {
      E.dCrown(g, 0, 0, 4.5, s.col('accent', YELLOW), kin(s, 0.5), s.str('look', 'line') === 'fill')
    })
})

add({
  id: 'pk-template-heart',
  name: '涂鸦·手绘心',
  box: bx(16, 12),
  scale: 2,
  at: [0.78, 0.3],
  kw: '心 爱心 喜欢 手绘 涂鸦 结尾 比心 排版 生活方式',
  note: '一笔画出来的窄长手绘心；也可以带一条往右扫出去的尾巴，或换成实心胖心',
  params: [pSelect('look', '样式', 'hand', [['hand', '手绘心'], ['tail', '带尾巴'], ['fill', '实心胖心']]), pColor('accent', '颜色', WHITE)],
  draw: (s) =>
    els(s, (g) => {
      const look = s.str('look', 'hand')
      const col = s.col('accent', WHITE)
      if (look === 'fill') E.dHeart(g, 0, 0, 4, col, kin(s, 0.5), true, 'std')
      else E.dHeart(g, look === 'tail' ? -3 * g.u : 0, 0, 4, col, kin(s, look === 'tail' ? 0.9 : 0.6), false, look === 'tail' ? 'tail' : 'hand')
    })
})

add({
  id: 'pk-template-sprig',
  name: '涂鸦·绿枝',
  box: bx(18, 20),
  scale: 1.6,
  at: [0.85, 0.85],
  kw: '绿枝 叶子 植物 小草 清新 自然 美食 角落 涂鸦 手绘 排版 灵感墙',
  note: '一大一小两枝嫩叶从下往上长出来，叠成一丛',
  params: [pColor('accent', '叶色', '#5E9E45')],
  draw: (s) =>
    els(s, (g) => {
      const u = g.u
      const col = s.col('accent', '#5E9E45')
      leafSprig(g, 2 * u, -1 * u, 6.8 * u, col, kin(s, 1), 20)
      leafSprig(g, -1.3 * u, 1.8 * u, 4.3 * u, rgba(col, 0.86), kin(s, 0.9, 0.25), -28)
    })
})

add({
  id: 'pk-template-arrow',
  name: '涂鸦·手绘箭头',
  box: bx(30, 14),
  scale: 1.3,
  at: [0.6, 0.5],
  kw: '箭头 指向 手绘 弧线 打圈 卷线 看这里 强调 涂鸦 排版 灵感墙',
  note: '一笔手绘弧线箭头画出去（起笔一颗小星、收笔一个小圆点）；也可以换成中间打一个圈的卷线箭头',
  params: [pSelect('look', '样式', 'arc', [['arc', '弧线 + 星点'], ['curl', '打圈卷线']]), pColor('accent', '颜色', WHITE), pColor('accent2', '星点色', '#F48FB1')],
  draw: (s) =>
    els(s, (g) => {
      const u = g.u
      const col = s.col('accent', WHITE)
      const k = kin(s, 0.8, 0.15)
      if (s.str('look', 'arc') === 'curl') {
        E.dCurl(g, -12 * u, 4 * u, 12 * u, -3 * u, col, k, true, 0.55)
        return
      }
      E.dArrow(g, -10.5 * u, 3.4 * u, 10.5 * u, -1 * u, col, k, 0.3, 0.6)
      E.dStar(g, -13 * u, 3.6 * u, 1.9, s.col('accent2', '#F48FB1'), kin(s, 0.4), true)
      const kd = E.sub(k, 0.85, 1)
      if (kd > 0) {
        g.c.beginPath()
        g.c.arc(12.6 * u, -1.9 * u, 1 * u * E.eb(kd), 0, Math.PI * 2)
        E.fillIt(g.c, YELLOW)
      }
    })
})

add({
  id: 'pk-template-ring',
  name: '涂鸦·圈重点',
  box: bx(36, 18),
  scale: 1.2,
  at: [0.5, 0.5],
  kw: '圈 圈重点 重点 强调 手绘 椭圆 标记 涂鸦 排版 短视频海报',
  note: '一笔手绘椭圆圈从左上起笔绕一圈多（首尾错开），圈住要强调的字',
  params: [pColor('accent', '颜色', YELLOW)],
  draw: (s) =>
    els(s, (g) => {
      // dRing 的两个半径是像素
      E.dRing(g, 0, 0, 16 * g.u, 7 * g.u, s.col('accent', YELLOW), kin(s, 0.8), 0.6)
    })
})
