/**
 * 排版 · 口播大字（「16款短视频模板拼贴海报」16 款）：整屏口播人物 + 粗黑体大字，黄 / 绿 / 蓝色块高亮，
 * 黑 / 白倾斜标签条、竖排手写、REC、四角取景框、📍胶囊、HELLO 描边气泡、编号徽、勾选清单、话题胶囊、问题气泡。
 * 字号照参考图量过（1u = 画面短边 1%）：标题 12～16u、标签 6u、清单 5～6u；底部元件用 yb() 按单位贴底。
 *
 * 元件（mod）：标题（连同笔刷 / 贴着字的小闪光）、标签、清单、手写结语、取景框 / REC / 角括号、独立的涂鸦（皇冠、灯泡、
 * 纸飞机、太阳、闪电、卷曲箭头……）各一个；贴在小图上的白边 / 胶带跟着「图片格」走，不做元件。
 */
import { rgba } from '../stickerPack/kit'
import { FONT, INK, WHITE, YELLOW, type G, type Ico, band, bubble, dArrow, dBolt, dBulb, dCamera, dCrown, dCurl, dHeart, dPlane, dSmile, dSparkle, dSun, dSwirl, eo, icoBadge, line, lines, pill, strokeIt, swash, tape, textW, title } from './els'
import { card, checks, corners, numRows, recUI } from './elsUi'
import { SH, Y, ap, cc, cell, host, icon, listOf, lw, mod, P, pb, pcol, photoEdge, pnum, scrim, scrimX, ts, withK, yb, type O } from './kit'

const GREEN = '#7ED957'
const BLUE = '#2F7BEA'

/** 四角取景框（内缩 m 单位） */
function frame(o: O, g: G, k: number, m = 3.6, len = 7, col = 'rgba(255,255,255,0.9)'): void {
  const M = m * g.u
  corners(g, M, M, o.w - M * 2, o.h - M * 2, len, col, 0.55, k)
}

/** 取景框元件（颜色可调，默认白色 90%） */
function frameMod(o: O, g: G, m = 3.6, len = 7): void {
  mod(o, 'frame', '取景框', () => frame(o, g, ap(o, 0, 0.6), m, len, rgba(pcol(o, 'frameCol', '颜色', WHITE), 0.9)))
}

/** 单个角括号：(x,y) 是角点，sx / sy 是两臂朝向（±1），len 单位 */
function elbow(g: G, x: number, y: number, len: number, sx: number, sy: number, col: string, k: number): void {
  if (k <= 0) return
  const c = g.c
  const L = len * g.u * eo(k)
  c.save()
  c.beginPath()
  c.moveTo(x + sx * L, y)
  c.lineTo(x, y)
  c.lineTo(x, y + sy * L)
  strokeIt(c, col, 0.55 * g.u)
  c.restore()
}

/** 右下角的角括号元件 */
function cornerMod(o: O, g: G, inset: number): void {
  mod(o, 'corner', '角括号', () => elbow(g, o.w - inset * g.u, o.h - inset * g.u, 7, -1, -1, 'rgba(255,255,255,0.9)', ap(o, 1, 0.4)))
}

/** 手写小勾 ✓（按 k 一笔画出），s 单位 */
function tickMark(g: G, x: number, y: number, s: number, col: string, k: number): void {
  if (k <= 0) return
  const c = g.c
  const S = s * g.u
  const a = Math.min(1, k * 2)
  const b = Math.max(0, k * 2 - 1)
  c.save()
  c.beginPath()
  c.moveTo(x - S * 0.5, y)
  c.lineTo(x - S * 0.5 + S * 0.35 * a, y + S * 0.4 * a)
  if (b > 0) c.lineTo(x - S * 0.15 + S * 0.75 * b, y + S * 0.4 - S * 0.95 * b)
  strokeIt(c, col, S * 0.16)
  c.restore()
}

/** 以 (x,y) 为中心转 deg 度画一块 */
function rotAt(g: G, x: number, y: number, deg: number, fn: () => void): void {
  g.c.save()
  g.c.translate(x, y)
  g.c.rotate((deg * Math.PI) / 180)
  fn()
  g.c.restore()
}

/** 左对齐的色块标签：x = 色块左边（band 本身按中心放） */
function bandL(g: G, text: string, x: number, y: number, o: Parameters<typeof band>[4], k: number): { w: number; h: number } {
  const padX = (o.padX ?? 0.65) * o.size * g.u
  const w = Math.max(...text.split('\n').map((l) => textW(g, l, o))) + padX * 2
  return band(g, text, x + w / 2, y, o, k)
}

/** 「画面压暗」：这一款所有压暗 / 托底渐层的浓度倍数（0 = 不压暗） */
const shade = (o: O): number => pnum(o, 'shade', '画面压暗', 1, 0, 2, 0.01)

// 01 Daily Vlog：白 Daily + 黄 Vlog 大字 + 手写「和我一起过日常吧」+ REC + 黑色倾斜标签 + 黄笔刷
pb({
  id: 'p04-daily-vlog',
  name: 'Daily Vlog·黄字黑标签',
  a: YELLOW,
  texts: [
    ['t1', '英文第一行', 'Daily'],
    ['t2', '英文第二行（黄）', 'Vlog'],
    ['side', '手写', '和我一起\n过日常吧'],
    ['tag', '底部标签', '今天带大家去逛一逛']
  ],
  cells: [host()],
  over: (o, t, g) => {
    const U = g.u
    const sh = shade(o)
    scrim(o, 0, 0.34, 0.5 * sh)
    scrim(o, 1, 0.72, 0.45 * sh)
    mod(o, 'rec', '录制取景框', () => {
      const m = 3.6 * U
      recUI(g, m, m, o.w - m * 2, o.h - m * 2, { len: 7, size: 6, col: pcol(o, 'recCol', '颜色', WHITE) }, ap(o, 0, 0.6))
    })
    mod(o, 'title', '英文大字', () => {
      const [dx, dy] = P(o, 0.06, 0.15)
      line(g, t('t1'), dx, dy, ts.script(15, pcol(o, 't1Ink', '第一行字色', WHITE), { align: 'left', bold: 0.05, shadow: SH, maxW: o.w * 0.62 }), ap(o, 0.1, 0.5))
      const vx = dx + 13 * U
      const vy = dy + 13 * U
      const vw = line(g, t('t2'), vx, vy, ts.script(18, o.a, { align: 'left', bold: 0.06, shadow: SH, maxW: o.w * 0.62 }), ap(o, 0.3, 0.5))
      swash(g, vx + vw * 0.25, vy + 12 * U, vx + vw * 0.95, vy + 9 * U, o.a, ap(o, 0.6, 0.35), 1.1)
    })
    // 手写放在 REC 下面（方屏 / 横屏画面矮，按单位让开 REC）
    mod(o, 'side', '手写', () => {
      const ink = pcol(o, 'sideInk', '字色', WHITE)
      title(g, t('side'), o.w * lw(o, 0.66, 0.62), Math.max(Y(o, 0.17), 27 * U), ts.kai(6.4, ink, { align: 'left', step: 2, lh: 1.35, rot: -4, shadow: SH, swash: rgba(ink, 0.85), swashW: 0.45, maxW: o.w * 0.3 }), ap(o, 0.5, 0.7))
    })
    mod(o, 'crown', '皇冠', () => dCrown(g, ...P(o, 0.85, 0.4), 4, WHITE, ap(o, 0.9, 0.4)))
    mod(o, 'tag', '底部标签', () => {
      const bx = o.w * 0.5
      const by = yb(o, g, 26)
      const { w } = band(g, t('tag'), bx, by, { size: 6, bg: pcol(o, 'tagBg', '底色', '#141414'), color: pcol(o, 'tagInk', '字色', WHITE), weight: 900, clean: true, radius: 0.5, rot: -6, padX: 0.75, lift: true }, ap(o, 0.7, 0.5))
      swash(g, bx - w * 0.52, by + 10.5 * U, bx + w * 0.5, by + 4.4 * U, o.a, ap(o, 1, 0.4), 2.4)
    })
  }
})

// 02 3 个提升效率的小技巧：白「3个」+ 绿色笔刷块黑字 + 白「的小技巧」+ 灯泡 + 绿方块勾清单
pb({
  id: 'p04-tips-green',
  name: '三个小技巧·绿色笔刷块',
  a: GREEN,
  texts: [
    ['t1', '第一行', '3个'],
    ['t2', '笔刷块', '提升效率'],
    ['t3', '第三行', '的小技巧'],
    ['list', '清单（/分隔）', '制定计划/减少干扰/保持专注']
  ],
  cells: [host()],
  over: (o, t, g) => {
    const U = g.u
    const sh = shade(o)
    scrim(o, 0, 0.4, 0.55 * sh)
    scrim(o, 1, 0.64, 0.55 * sh)
    const [x3, y3] = P(o, 0.13, 0.14)
    mod(o, 't1', '第一行', () => line(g, t('t1'), x3, y3, ts.hei(15, pcol(o, 't1Ink', '字色', WHITE), { align: 'left', shadow: SH, maxW: o.w * 0.5 }), ap(o, 0.1, 0.4)))
    mod(o, 't2', '绿色笔刷块', () => band(g, t('t2'), x3 + 32 * U, y3 + 17 * U, { size: 14, bg: o.a, color: pcol(o, 't2Ink', '字色', INK), weight: 900, rot: -6, padX: 0.42, lift: true }, ap(o, 0.3, 0.5)))
    mod(o, 't3', '第三行', () => line(g, t('t3'), x3 + 41 * U, y3 + 33 * U, ts.hei(11, pcol(o, 't3Ink', '字色', WHITE), { shadow: SH }), ap(o, 0.5, 0.4)))
    mod(o, 'bulb', '灯泡', () => dBulb(g, ...P(o, 0.86, 0.11), 5, WHITE, ap(o, 0.6, 0.4), 'rgba(255,240,150,0.35)'))
    mod(o, 'spark', '闪光', () => {
      dSparkle(g, ...P(o, 0.88, 0.56), 2.4, o.a, ap(o, 0.8, 0.4))
      dSparkle(g, ...P(o, 0.93, 0.62), 1.8, o.a, ap(o, 0.9, 0.4), 0.4)
    })
    mod(o, 'list', '勾选清单', () => {
      const items = listOf(t('list')).slice(0, 5)
      const S = 5.2
      const gap = pnum(o, 'listGap', '行距', 2.1, 1.5, 3.2, 0.01)
      checks(g, items, o.w * 0.1, yb(o, g, 15 + (items.length - 1) * S * gap), { size: S, markScale: 1.3, color: pcol(o, 'listInk', '字色', WHITE), weight: 800, mark: 'fill', tick: o.a, tickInk: pcol(o, 'tickInk', '勾的颜色', INK), shadow: SH, gap }, ap(o, 0.6, 0.9))
    })
  }
})

// 03 Travel Vlog：英文手写 + 纸飞机 + 白色定位胶囊 + 手写「去看更大的世界」+ 黄下划线 + 右下角括号
pb({
  id: 'p04-travel-pin',
  name: 'Travel Vlog·定位胶囊',
  a: YELLOW,
  texts: [
    ['t', '英文手写', 'Travel Vlog'],
    ['pin', '定位', '大理·洱海'],
    ['end', '手写', '去看更大的世界']
  ],
  cells: [host()],
  over: (o, t, g) => {
    const U = g.u
    const sh = shade(o)
    scrim(o, 0, 0.32, 0.4 * sh)
    scrim(o, 1, 0.7, 0.5 * sh)
    const box = mod(o, 't', '英文手写', () => {
      const ink = pcol(o, 'tInk', '字色', WHITE)
      return title(g, t('t'), ...P(o, 0.065, 0.18), ts.script(13, ink, { align: 'left', rot: -9, shadow: SH, bold: 0.02, swash: rgba(ink, 0.9), swashW: 0.6, maxW: o.w * 0.84 }), ap(o, 0.1, 0.8))
    })
    mod(o, 'plane', '纸飞机', () => dPlane(g, Math.min(box.x1 - 8 * U, o.w * 0.84), box.y1 + 7 * U, 4, WHITE, ap(o, 0.7, 0.6), -24, 8))
    // 定位胶囊不低于底部手写上方 44u（方屏里不和手写叠在一起）
    mod(o, 'pin', '定位胶囊', () =>
      pill(g, t('pin'), o.w * lw(o, 0.76, 0.8), Math.min(Y(o, 0.68), yb(o, g, 44)), { size: 4.4, bg: pcol(o, 'pinBg', '底色', WHITE), fg: pcol(o, 'pinInk', '字色', INK), icon: 'pin', iconCol: pcol(o, 'pinIcon', '图标颜色', BLUE), weight: 800, radius: 0.6, rot: -5 }, ap(o, 0.6, 0.5))
    )
    mod(o, 'end', '手写', () => title(g, t('end'), o.w * 0.14, yb(o, g, 27), ts.kai(9.4, pcol(o, 'endInk', '字色', WHITE), { align: 'left', rot: -5, shadow: SH, swash: o.a, swashW: 2, maxW: o.w * 0.8 }), ap(o, 0.8, 0.7)))
    cornerMod(o, g, 4.5)
  }
})

// 04 欢迎来到我的频道：右上 HELLO 描边气泡 + 白粗大字（第二行垫黄笔刷）+ 黄色小闪 + 每周分享小字
pb({
  id: 'p04-hello-channel',
  name: '欢迎来到我的频道·HELLO',
  a: YELLOW,
  texts: [
    ['hi', '气泡', 'HELLO'],
    ['t', '标题', '欢迎来到\n我的频道'],
    ['sub', '小字', '每周分享：生活 / 旅行 / 数码 / 影视']
  ],
  cells: [host()],
  over: (o, t, g) => {
    const U = g.u
    scrim(o, 1, 0.46, 0.7 * shade(o))
    mod(o, 'hi', 'HELLO 气泡', () => {
      const ink = pcol(o, 'hiInk', '字色', WHITE)
      const bg = rgba(pcol(o, 'hiBg', '底色', '#000000'), 0.12)
      bubble(g, t('hi'), ...P(o, lw(o, 0.79, 0.86), 0.08), { size: 5.6, family: FONT.black, weight: 900, italic: true, color: ink, bg, outline: ink, outlineW: 0.55, tail: 'bl', radius: 99, padX: 0.85, padY: 0.42, lift: false, align: 'center' }, ap(o, 0.2, 0.5))
    })
    const tx = o.w * 0.1
    mod(o, 't', '标题', () => {
      const box = title(g, t('t'), tx, yb(o, g, 46), ts.hei(13.5, pcol(o, 'tInk', '字色', WHITE), { align: 'left', step: 16, lh: 0.98, shadow: SH, swash: o.a, swashW: 7, swashBack: true, maxW: o.w * 0.8 }), ap(o, 0.3, 0.8))
      dSparkle(g, box.x0 + 2 * U, box.y0 - 3 * U, 2.8, o.a, ap(o, 0.9, 0.4))
      dSparkle(g, box.x1 - 4 * U, box.y0 - 1 * U, 2.4, o.a, ap(o, 1, 0.4), 0.3)
    })
    mod(o, 'sub', '小字', () => line(g, t('sub'), tx, yb(o, g, 10), ts.body(4, pcol(o, 'subInk', '字色', WHITE), { align: 'left', weight: 700, shadow: SH, maxW: o.w * 0.84 }), ap(o, 1, 0.5)))
  }
})

// 05 今日分享·5 件小物：白笔刷标签 + 太阳 + 右列四张白边小图（黄胶带）+ 左下白条「我最近喜欢的」+ 描边大字「5件小物」
pb({
  id: 'p04-five-items',
  name: '今日分享·五件小物',
  anim: 'drop',
  a: YELLOW,
  texts: [
    ['tag', '标签', '今日分享'],
    ['t1', '白条', '我最近喜欢的'],
    ['t2', '大字（*黄字*）', '*5*件小物']
  ],
  cells: [host(), ...[0.08, 0.285, 0.49, 0.695].map((y, i) => cell(0.725, y, 0.22, 0.165, { rotate: [3, -2, 2, -3][i], mat: 'card' }))],
  over: (o, t, g) => {
    const U = g.u
    scrim(o, 1, 0.7, 0.5 * shade(o))
    // 白边 / 黄胶带贴在右列小图上（跟着图片格走）
    photoEdge(o, g, [1, 2, 3, 4], 0.9, WHITE, ap(o, 0, 0.4))
    const tapeCol = rgba(pcol(o, 'tapeCol', '胶带颜色', '#FFD65A'), 0.85)
      ;[1, 4].forEach((i, j) => {
        const q = cc(o, i)
        tape(g, q.x + q.w * 0.86, q.y + 0.6 * U, 9, 32, tapeCol, ap(o, 0.3 + j * 0.3, 0.3))
      })
    mod(o, 'tag', '标签（连太阳）', () => {
      const lx = o.w * 0.06
      const ly = Y(o, 0.075)
      const { w } = bandL(g, t('tag'), lx, ly, { size: 6.2, bg: pcol(o, 'tagBg', '底色', WHITE), color: pcol(o, 'tagInk', '字色', INK), weight: 900, rot: -5, lift: true, seed: 3 }, ap(o, 0.1, 0.5))
      dSun(g, lx + w + 4.5 * U, ly - 1 * U, 3.6, o.a, ap(o, 0.5, 0.4), true)
    })
    mod(o, 'heart', '爱心', () => dHeart(g, ...P(o, 0.6, 0.085), 3, WHITE, ap(o, 0.7, 0.4)))
    mod(o, 't1', '白条', () => bandL(g, t('t1'), o.w * 0.05, yb(o, g, 29), { size: 7.2, bg: pcol(o, 't1Bg', '底色', WHITE), color: pcol(o, 't1Ink', '字色', INK), weight: 900, rot: -4, lift: true, seed: 6 }, ap(o, 0.6, 0.5)))
    mod(o, 't2', '描边大字', () => {
      const x2 = o.w * 0.08
      const y2 = yb(o, g, 15)
      const w2 = line(g, t('t2'), x2, y2, ts.hei(11.5, pcol(o, 't2Ink', '字色', WHITE), { align: 'left', accent: o.a, stroke: INK, strokeW: 1.6, maxW: o.w * 0.6 }), ap(o, 0.8, 0.5))
      tickMark(g, x2 + w2 + 5 * U, y2 - 1 * U, 6, o.a, ap(o, 1.1, 0.4))
    })
  }
})

// 06 坚持做这件事：白 + 黄大字标题 + 黄下划线 + 黄编号徽灰胶囊 + 黄笑脸
pb({
  id: 'p04-keep-doing',
  name: '坚持做这件事·编号徽',
  a: YELLOW,
  texts: [
    ['t', '标题（*黄字*）', '坚持做这件事\n你会*变得更好*'],
    ['list', '要点（/分隔）', '设定目标/持续行动/养成习惯'],
    ['end', '结语', '未来的你会感谢现在的自己']
  ],
  cells: [host()],
  over: (o, t, g) => {
    const U = g.u
    const sh = shade(o)
    scrim(o, 0, 0.34, 0.6 * sh)
    scrim(o, 1, 0.58, 0.65 * sh)
    mod(o, 't', '标题', () =>
      title(g, t('t'), ...P(o, 0.075, 0.09), ts.hei(10.5, pcol(o, 'tInk', '字色', WHITE), { align: 'left', sizes: [10.5, 12.5], lh: 1.34, accent: o.a, shadow: SH, swash: o.a, swashW: 2.6, maxW: o.w * 0.88 }), ap(o, 0.1, 0.8))
    )
    mod(o, 'list', '编号要点', () => {
      const rows = listOf(t('list'))
        .slice(0, 5)
        .map((s) => [s, ''] as [string, string])
      const gap = pnum(o, 'listGap', '行距', 12.8, 9, 20, 0.1)
      const cardBg = rgba(pcol(o, 'cardBg', '胶囊颜色', '#464850'), 0.78)
      numRows(g, rows, o.w * 0.085, yb(o, g, 32.6 + (rows.length - 1) * gap), { size: 5.2, color: pcol(o, 'listInk', '字色', WHITE), weight: 800, numBg: o.a, numFg: pcol(o, 'numInk', '编号字色', INK), gap, card: 40, cardBg }, ap(o, 0.5, 0.9))
    })
    mod(o, 'end', '结语', () => {
      const ex = o.w * 0.075
      const ey = yb(o, g, 13.5)
      const w = line(g, t('end'), ex, ey, ts.body(5.6, pcol(o, 'endInk', '字色', WHITE), { align: 'left', weight: 800, shadow: SH, maxW: o.w * 0.72 }), ap(o, 1, 0.5))
      dSmile(g, ex + w + 6.5 * U, ey, 4.6, o.a, ap(o, 1.3, 0.4))
    })
  }
})

// 07 做一个生活有趣的人：右侧竖列手写 + 黄心 + 左下蓝色倾斜笔刷块 + 白卷线 + 取景框
pb({
  id: 'p04-fun-person',
  name: '有趣的人·竖列蓝笔刷',
  a: BLUE,
  texts: [
    ['v', '竖列手写（换行分隔）', '做一个\n生活\n有趣\n的人'],
    ['b1', '蓝块第一行', '生活不止眼前的苟且'],
    ['b2', '蓝块第二行', '还有诗和远方']
  ],
  cells: [host()],
  over: (o, t, g) => {
    const U = g.u
    const sh = shade(o)
    scrimX(o, 1, 0.55, 0.45 * sh)
    scrim(o, 1, 0.7, 0.45 * sh)
    frameMod(o, g)
    mod(o, 'v', '竖列手写', () => {
      const [vx, vy] = P(o, 0.92, 0.09)
      const h = lines(g, t('v'), vx, vy, { size: 8.6, family: FONT.kai, weight: 700, color: pcol(o, 'vInk', '字色', WHITE), align: 'right', lh: 1.75, shadow: SH, bold: 0.03 }, ap(o, 0.2, 1))
      dHeart(g, vx - 6 * U, vy + h + 0.5 * U, 3, pcol(o, 'heartCol', '爱心颜色', YELLOW), ap(o, 1, 0.4))
    })
    mod(o, 'band', '蓝色笔刷块', () => {
      const ink = pcol(o, 'bandInk', '字色', WHITE)
      band(g, t('b1'), o.w * lw(o, 0.44, 0.3), yb(o, g, 31), { size: 6.4, bg: o.a, color: ink, weight: 900, rot: -6, lift: true, seed: 2 }, ap(o, 0.7, 0.5))
      band(g, t('b2'), o.w * lw(o, 0.4, 0.27), yb(o, g, 19), { size: 6.4, bg: o.a, color: ink, weight: 900, rot: -6, lift: true, seed: 8 }, ap(o, 0.9, 0.5))
    })
    mod(o, 'swirl', '卷线', () => dSwirl(g, o.w * lw(o, 0.58, 0.4), yb(o, g, 8), 22, WHITE, ap(o, 1.2, 0.4), 0.4))
  }
})

// 08 美食探店 FOOD VLOG：白粗大字 + 黄色斜体英文 + 黄笔刷 + 白色定位胶囊 + 取景框 + 右下手写 + 笑脸
pb({
  id: 'p04-food-vlog',
  name: '美食探店·FOOD VLOG',
  a: YELLOW,
  texts: [
    ['t', '标题', '美食探店'],
    ['en', '英文（黄）', 'FOOD VLOG'],
    ['pin', '定位', '城市·探店'],
    ['end', '手写', '这家真的\n太好吃了！']
  ],
  cells: [host()],
  over: (o, t, g) => {
    const U = g.u
    const sh = shade(o)
    scrim(o, 0, 0.38, 0.6 * sh)
    scrim(o, 1, 0.74, 0.45 * sh)
    frameMod(o, g)
    const [x0, y0] = P(o, 0.08, 0.11)
    mod(o, 't', '标题', () => line(g, t('t'), x0, y0, ts.hei(16, pcol(o, 'tInk', '字色', WHITE), { align: 'left', shadow: SH, maxW: o.w * 0.84 }), ap(o, 0.1, 0.5)))
    mod(o, 'en', '英文 + 笔刷', () => {
      const ew = line(g, t('en'), x0, y0 + 16.4 * U, ts.en(10, o.a, { align: 'left', italic: true, shadow: SH, maxW: o.w * 0.84 }), ap(o, 0.3, 0.5))
      swash(g, x0 - 1.5 * U, y0 + 26 * U, x0 + ew * 1.02, y0 + 22 * U, o.a, ap(o, 0.5, 0.4), 2.2)
    })
    mod(o, 'pin', '定位胶囊', () => {
      const ink = pcol(o, 'pinInk', '字色', INK)
      pill(g, t('pin'), x0 - 1 * U, y0 + 36 * U, { size: 4.6, bg: pcol(o, 'pinBg', '底色', WHITE), fg: ink, icon: 'pin', iconCol: ink, weight: 800, align: 'left', rot: -6, radius: 0.8 }, ap(o, 0.6, 0.5))
    })
    mod(o, 'end', '手写', () => {
      const ink = pcol(o, 'endInk', '字色', WHITE)
      const ex = o.w * lw(o, 0.5, 0.66)
      title(g, t('end'), ex, yb(o, g, 20.5), ts.kai(7.2, ink, { align: 'left', step: 7, lh: 1.32, rot: -8, shadow: SH, swash: rgba(ink, 0.9), swashW: 0.6 }), ap(o, 0.9, 0.6))
      dSmile(g, ex + 36 * U, yb(o, g, 29), 3.4, o.a, ap(o, 1.3, 0.4))
    })
  }
})

// 09 OOTD 穿搭分享：白底黑字倾斜标签两块 + 右侧手写竖列 + 黄色闪电 + 左下英文小字 + 取景框
pb({
  id: 'p04-ootd',
  name: 'OOTD·倾斜白标签',
  a: YELLOW,
  texts: [
    ['t1', '标签一', 'OOTD'],
    ['t2', '标签二', '穿搭分享'],
    ['v', '竖列手写（换行分隔）', '简单\n也能\n很时髦'],
    ['en', '英文小字', 'Fashion\nMakes Life\nBetter']
  ],
  cells: [host()],
  over: (o, t, g) => {
    const U = g.u
    const sh = shade(o)
    scrim(o, 1, 0.75, 0.45 * sh)
    scrimX(o, 1, 0.62, 0.35 * sh)
    frameMod(o, g)
    mod(o, 'title', '白色标签', () => {
      const bg = pcol(o, 'tagBg', '底色', WHITE)
      const ink = pcol(o, 'tagInk', '字色', INK)
      const x0 = o.w * 0.06
      const y0 = Y(o, 0.075)
      bandL(g, t('t1'), x0, y0 + 1 * U, { size: 10.5, family: FONT.black, bg, color: ink, weight: 900, clean: true, rot: -8, padX: 0.5, padY: 0.2, lift: true }, ap(o, 0.1, 0.5))
      bandL(g, t('t2'), x0 + 2 * U, y0 + 14.5 * U, { size: 9.4, bg, color: ink, weight: 900, clean: true, rot: -8, padX: 0.5, padY: 0.25, lift: true }, ap(o, 0.3, 0.5))
    })
    const [vx, vy] = P(o, 0.9, 0.25)
    const h = mod(o, 'v', '竖列手写', () => lines(g, t('v'), vx, vy, { size: 7.8, family: FONT.kai, weight: 700, color: pcol(o, 'vInk', '字色', WHITE), align: 'right', lh: 1.9, shadow: SH, bold: 0.03 }, ap(o, 0.4, 1)))
    mod(o, 'bolt', '闪电', () => dBolt(g, vx - 8 * U, vy + h + 6 * U, 7, o.a, ap(o, 1.1, 0.4)))
    mod(o, 'en', '英文小字', () => lines(g, t('en'), o.w * 0.075, yb(o, g, 19), { size: 3.8, family: FONT.en, weight: 600, color: pcol(o, 'enInk', '字色', WHITE), align: 'left', lh: 1.37, shadow: SH }, ap(o, 0.9, 0.5)))
  }
})

// 10 聊聊我的想法：白色手写大字 + 白下划线 + 卷曲箭头 + 底部白胶囊话题「# 你怎么看？」+ 蓝色聊天徽
pb({
  id: 'p04-my-thoughts',
  name: '聊聊我的想法·话题胶囊',
  a: BLUE,
  texts: [
    ['t', '标题', '聊聊\n我的想法'],
    ['topic', '话题', '# 你怎么看？']
  ],
  cells: [host()],
  over: (o, t, g) => {
    const U = g.u
    const sh = shade(o)
    scrim(o, 0, 0.36, 0.5 * sh)
    scrim(o, 1, 0.8, 0.35 * sh)
    const box = mod(o, 't', '标题', () => {
      const ink = pcol(o, 'tInk', '字色', WHITE)
      return title(g, t('t'), ...P(o, 0.075, 0.087), ts.kai(12.6, ink, { align: 'left', step: 4.4, lh: 1.32, shadow: SH, swash: rgba(ink, 0.92), swashW: 0.9, maxW: o.w * 0.78 }), ap(o, 0.1, 0.8))
    })
    mod(o, 'arrow', '卷曲箭头', () => dCurl(g, box.x1 + 6 * U, box.y1 - 12 * U, box.x1 + 21 * U, box.y1 - 2 * U, pcol(o, 'arrowCol', '颜色', WHITE), ap(o, 0.8, 0.5), true, 0.5))
    mod(o, 'topic', '话题胶囊', () => {
      const px = o.w * 0.45
      const py = yb(o, g, 16)
      const { w } = pill(g, t('topic'), px, py, { size: 5.2, bg: pcol(o, 'topicBg', '底色', WHITE), fg: pcol(o, 'topicInk', '字色', INK), weight: 900, padX: 2, h: 2.1, outline: o.a }, ap(o, 0.7, 0.5))
      withK(g, ap(o, 0.9, 0.4), () => icoBadge(g, 'chat', px + w / 2 + 1 * U, py - 0.5 * U, 3.6, o.a, WHITE))
    })
  }
})

// 11 Q&A：白色气泡 Q&A 倾斜标签 + 浅蓝聊天徽 + 右侧三个黄描边问题气泡 + 手写「评论区告诉我吧！」+ 箭头
pb({
  id: 'p04-qa-bubbles',
  name: 'Q&A·问题气泡',
  a: YELLOW,
  texts: [
    ['tag', '标签', 'Q&A'],
    ['list', '问题（/分隔）', '大学怎么选专业？/怎么提高自律？/有什么好书推荐？'],
    ['end', '结语', '评论区告诉我吧！']
  ],
  cells: [host()],
  over: (o, t, g) => {
    const U = g.u
    scrim(o, 1, 0.75, 0.4 * shade(o))
    mod(o, 'tag', 'Q&A 标签', () => {
      const ink = pcol(o, 'tagInk', '字色', '#1B2440')
      const badge = pcol(o, 'badgeCol', '聊天图标颜色', '#7FB2FF')
      const [tx, ty] = P(o, 0.27, 0.1)
      let tw = 0
      rotAt(g, tx, ty, -6, () => {
        tw = bubble(g, t('tag'), 0, 0, { size: 10.5, family: FONT.black, weight: 900, color: ink, bg: WHITE, tail: 'bl', radius: 0.6, padX: 0.6, padY: 0.18, align: 'center' }, ap(o, 0.1, 0.5)).w
      })
      withK(g, ap(o, 0.4, 0.4), () => icoBadge(g, 'chat', tx + tw / 2 + 5 * U, ty - 1 * U, 4.6, badge, WHITE))
    })
    mod(o, 'list', '问题气泡', () => {
      const bg = pcol(o, 'listBg', '气泡颜色', WHITE)
      const ink = pcol(o, 'listInk', '字色', INK)
      listOf(t('list'))
        .slice(0, 4)
        .forEach((s, i) => {
          const k = ap(o, 0.4 + i * 0.18, 0.5)
          if (k <= 0) return
          const bx = o.w * (lw(o, 0.72, 0.76) + (i % 2 ? -0.01 : 0.01))
          const by = Y(o, 0.218) + i * 19.4 * U
          rotAt(g, bx, by, i % 2 ? 3 : -4, () => {
            bubble(g, s, 0, 0, { size: 4.8, bg, outline: o.a, outlineW: 1.1, color: ink, weight: 800, tail: i % 2 ? 'bl' : 'br', padX: 0.95, padY: 0.6, radius: 2.2, align: 'center' }, k)
          })
        })
    })
    mod(o, 'end', '结语', () => {
      const ink = pcol(o, 'endInk', '字色', WHITE)
      const ex = o.w * 0.6
      const ey = yb(o, g, 17.5)
      title(g, t('end'), ex, ey, ts.kai(7.6, ink, { shadow: SH, rot: -10, swash: rgba(ink, 0.9), swashW: 0.6, maxW: o.w * 0.66 }), ap(o, 1.1, 0.5))
      dArrow(g, ex + 25 * U, ey + 7 * U, ex + 32 * U, ey + 1 * U, ink, ap(o, 1.4, 0.4), -0.4, 0.5)
    })
    cornerMod(o, g, 5)
  }
})

// 12 去见更大的世界：顶部栏目小字 + 纸飞机 + 毛笔大字 + 斜扫黄笔刷 + 太阳 + 右下手写两行 + 小心
pb({
  id: 'p04-bigger-world',
  name: '去见更大的世界·栏目小字',
  a: YELLOW,
  texts: [
    ['top', '顶部小字', '短途旅行 | 日常记录'],
    ['t', '标题', '去见\n更大的世界'],
    ['end', '手写', '生活很短\n但很值得']
  ],
  cells: [host()],
  over: (o, t, g) => {
    const U = g.u
    const sh = shade(o)
    scrim(o, 0, 0.38, 0.45 * sh)
    scrim(o, 1, 0.75, 0.45 * sh)
    mod(o, 'top', '栏目小字', () => line(g, t('top'), o.w * 0.064, Y(o, 0.052), ts.body(4.2, pcol(o, 'topInk', '字色', WHITE), { align: 'left', weight: 600, shadow: SH, ls: 0.1, maxW: o.w * 0.6 }), ap(o, 0, 0.4)))
    mod(o, 'plane', '纸飞机', () => dPlane(g, ...P(o, 0.7, 0.055), 2.6, WHITE, ap(o, 0.3, 0.5), -10, 4))
    mod(o, 't', '标题', () => {
      const [tx, ty] = P(o, 0.11, 0.163)
      title(g, t('t'), tx, ty, ts.brush(12.5, pcol(o, 'tInk', '字色', WHITE), { align: 'left', step: 1, lh: 1.1, shadow: SH, maxW: o.w * 0.8 }), ap(o, 0.1, 0.9))
      const l2 = ty + 1.1 * 12.5 * U
      swash(g, tx + 9 * U, l2 + 15 * U, tx + 64 * U, l2 + 1 * U, o.a, ap(o, 0.8, 0.4), 2.6, 0.8)
    })
    mod(o, 'sun', '太阳', () => dSun(g, ...P(o, 0.8, 0.115), 5, o.a, ap(o, 0.7, 0.4)))
    mod(o, 'end', '手写', () => {
      const ink = pcol(o, 'endInk', '字色', WHITE)
      const e = title(g, t('end'), o.w * lw(o, 0.52, 0.68), yb(o, g, 24), ts.kai(7.6, ink, { align: 'left', step: 4.8, lh: 1.13, rot: -6, shadow: SH, swash: rgba(ink, 0.88), swashW: 0.55 }), ap(o, 0.9, 0.6))
      dHeart(g, e.x1 + 2 * U, e.y0 + 3 * U, 2.6, ink, ap(o, 1.2, 0.4))
      dHeart(g, e.x1 + 3 * U, e.y0 + 12 * U, 2.4, o.a, ap(o, 1.35, 0.4), true)
    })
    cornerMod(o, g, 5)
  }
})

// 13 手机开箱：白粗标题 + 细金线 + 英文型号 + 取景框 + 两条白色倾斜标签 + 底部深色半透明图标面板
pb({
  id: 'p04-unbox-phone',
  name: '手机开箱·图标面板',
  a: '#3DA5FF',
  texts: [
    ['t', '标题', '手机开箱'],
    ['en', '型号', 'iPhone 16'],
    ['q', '标签（换行分两条）', '这次升级\n值不值得买？'],
    ['icons', '面板（/分隔）', '拍照/性能/续航']
  ],
  cells: [host()],
  over: (o, t, g) => {
    const U = g.u
    const sh = shade(o)
    scrim(o, 0, 0.32, 0.55 * sh)
    scrim(o, 1, 0.64, 0.55 * sh)
    frameMod(o, g)
    const [x0, y0] = P(o, 0.075, 0.09)
    mod(o, 't', '标题（连金线）', () => {
      title(g, t('t'), x0, y0, ts.hei(12.5, pcol(o, 'tInk', '字色', WHITE), { align: 'left', rot: -3, shadow: SH, maxW: o.w * 0.8 }), ap(o, 0.1, 0.5))
      const gold = rgba(pcol(o, 'lineCol', '金线颜色', '#FFE296'), 0.9)
      withK(g, ap(o, 0.35, 0.4), () => {
        const c = g.c
        c.save()
        c.beginPath()
        c.moveTo(x0, y0 + 10.8 * U)
        c.lineTo(x0 + 48 * U, y0 + 8.4 * U)
        strokeIt(c, gold, 0.45 * U)
        c.restore()
      })
    })
    mod(o, 'en', '型号', () => line(g, t('en'), x0 + 0.5 * U, y0 + 18.5 * U, ts.body(9.5, WHITE, { align: 'left', family: FONT.en, weight: 400, shadow: SH, maxW: o.w * 0.8 }), ap(o, 0.3, 0.5)))
    mod(o, 'q', '白色标签', () => {
      const bg = pcol(o, 'qBg', '底色', WHITE)
      const ink = pcol(o, 'qInk', '字色', INK)
      t('q')
        .split('\n')
        .slice(0, 3)
        .forEach((s, i) => bandL(g, s, o.w * 0.09 + i * 1.5 * U, yb(o, g, 58 - i * 8.7), { size: 5.6, bg, color: ink, weight: 900, clean: true, radius: 0.6, rot: -6, padX: 0.6, lift: true }, ap(o, 0.5 + i * 0.15, 0.5)))
    })
    mod(o, 'icons', '图标面板', () => {
      const panel = rgba(pcol(o, 'panelBg', '面板颜色', '#0A0E18'), 0.74)
      const W = Math.min(o.w * 0.86, 92 * U)
      const H = 30 * U
      const py = yb(o, g, 21.2)
      withK(g, ap(o, 0.8, 0.5), () => card(g, (o.w - W) / 2, py - H / 2, W, H, 3, panel, false))
      const kinds: Ico[] = ['camera', 'chip', 'battery', 'star']
      const names = listOf(t('icons')).slice(0, 4)
      names.forEach((nm, i) => {
        const cx = (o.w - W) / 2 + (W * (i + 0.5)) / names.length
        const kk = ap(o, 0.9 + i * 0.12, 0.4)
        icon(g, kinds[i % kinds.length], cx, py - 5 * U, 5, o.a, kk)
        line(g, nm, cx, py + 7.4 * U, ts.body(5.4, WHITE, { weight: 800 }), kk)
      })
    })
  }
})

// 14 Vlog：英文手写大字 + 短笔刷 + 四角取景框 + 右上相机 + 底部两行手写 + 黄心
pb({
  id: 'p04-vlog-frame',
  name: 'Vlog·取景框手写',
  texts: [
    ['t', '英文手写', 'Vlog'],
    ['end', '结语', '把平凡的日子\n过成喜欢的样子']
  ],
  cells: [host()],
  over: (o, t, g) => {
    const U = g.u
    const sh = shade(o)
    scrim(o, 0, 0.26, 0.3 * sh)
    scrim(o, 1, 0.68, 0.5 * sh)
    frameMod(o, g, 4.5, 8)
    mod(o, 'camera', '相机', () => dCamera(g, o.w - 12 * U, Y(o, 0.08), 2.6, WHITE, ap(o, 0.4, 0.4)))
    mod(o, 't', '英文手写', () => {
      const ink = pcol(o, 'tInk', '字色', WHITE)
      const box = title(g, t('t'), ...P(o, 0.075, 0.12), ts.script(16, ink, { align: 'left', rot: -5, shadow: SH, bold: 0.02, maxW: o.w * 0.7 }), ap(o, 0.1, 0.6))
      swash(g, box.x0 + 4 * U, box.y1 + 1.5 * U, box.x0 + 17 * U, box.y1 - 0.5 * U, ink, ap(o, 0.6, 0.4), 0.6, 0.1)
    })
    mod(o, 'end', '结语', () => {
      const e = title(g, t('end'), o.w * 0.108, yb(o, g, 28), ts.kai(9, pcol(o, 'endInk', '字色', WHITE), { align: 'left', lh: 1.45, rot: -3, shadow: SH, maxW: o.w * 0.8 }), ap(o, 0.8, 0.7))
      dHeart(g, Math.min(e.x1 + 6 * U, o.w - 9 * U), yb(o, g, 22), 3, pcol(o, 'heartCol', '爱心颜色', YELLOW), ap(o, 1.3, 0.4))
    })
  }
})

// 15 如何克服拖延症：白 + 黄粗大字（倾斜）+ 白斜笔 + 卷曲箭头 + 黄圆勾清单 + 大灯泡 + 黄小笔
pb({
  id: 'p04-procrastination',
  name: '克服拖延症·圆勾清单',
  a: YELLOW,
  texts: [
    ['t1', '第一行', '如何克服'],
    ['t2', '第二行（黄）', '拖延症？'],
    ['list', '清单（/分隔）', '认清原因/设置奖励/立即行动']
  ],
  cells: [host()],
  over: (o, t, g) => {
    const U = g.u
    const sh = shade(o)
    scrim(o, 0, 0.38, 0.6 * sh)
    scrim(o, 1, 0.6, 0.6 * sh)
    const [x0, y0] = P(o, 0.075, 0.105)
    mod(o, 'title', '两行标题', () => {
      const ink = pcol(o, 'tInk', '字色', WHITE)
      title(g, t('t1'), x0, y0, ts.hei(11.5, ink, { align: 'left', rot: -6, shadow: SH, maxW: o.w * 0.8 }), ap(o, 0.1, 0.5))
      title(g, t('t2'), x0 + 0.5 * U, y0 + 17.8 * U, ts.hei(16.5, o.a, { align: 'left', rot: -6, shadow: SH, maxW: o.w * 0.78 }), ap(o, 0.3, 0.5))
      swash(g, x0 + 35 * U, y0 + 26 * U, x0 + 58 * U, y0 + 20 * U, ink, ap(o, 0.6, 0.35), 1.2)
    })
    mod(o, 'arrow', '卷曲箭头', () => dCurl(g, x0 + 66 * U, y0 + 10 * U, x0 + 84 * U, y0 + 22 * U, WHITE, ap(o, 0.8, 0.5), true, 0.5))
    mod(o, 'dash', '黄色小笔', () => swash(g, ...P(o, 0.77, 0.52), ...P(o, 0.95, 0.56), o.a, ap(o, 0.9, 0.3), 0.5))
    mod(o, 'list', '圆勾清单', () => {
      const items = listOf(t('list')).slice(0, 5)
      const S = 5.8
      const gap = pnum(o, 'listGap', '行距', 2.16, 1.6, 3.2, 0.01)
      checks(g, items, o.w * 0.088, yb(o, g, 15.3 + (items.length - 1) * S * gap), { size: S, markScale: 1.7, color: pcol(o, 'listInk', '字色', WHITE), weight: 800, mark: 'circle', tick: o.a, tickInk: pcol(o, 'tickInk', '勾的颜色', INK), shadow: SH, gap }, ap(o, 0.6, 0.9))
    })
    mod(o, 'bulb', '灯泡', () => dBulb(g, o.w * 0.805, yb(o, g, 27), 6, WHITE, ap(o, 1, 0.4), 'rgba(255,214,90,0.55)'))
  }
})

// 16 Weekend：英文手写 + 黄灯泡 + 中文手写两行 + 白下划线 + 右侧磨砂白卡方框勾清单（两角胶带）+ 取景框
pb({
  id: 'p04-weekend-list',
  name: 'Weekend·白面板清单',
  a: YELLOW,
  texts: [
    ['en', '英文手写', 'Weekend'],
    ['t', '中文手写', '周末\n做一些喜欢的事'],
    ['list', '清单（/分隔）', '看书/运动/拍照/放空']
  ],
  cells: [host()],
  over: (o, t, g) => {
    const U = g.u
    scrim(o, 0, 0.4, 0.45 * shade(o))
    frameMod(o, g)
    mod(o, 'en', '英文手写', () => title(g, t('en'), ...P(o, 0.064, 0.16), ts.script(12, pcol(o, 'enInk', '字色', WHITE), { align: 'left', rot: -10, shadow: SH, bold: 0.02, maxW: o.w * 0.7 }), ap(o, 0.1, 0.6)))
    mod(o, 'bulb', '灯泡', () => dBulb(g, ...P(o, 0.8, 0.1), 5, WHITE, ap(o, 0.6, 0.4), 'rgba(255,214,60,0.9)'))
    const tb = mod(o, 't', '中文手写', () => {
      const ink = pcol(o, 'tInk', '字色', WHITE)
      return title(g, t('t'), ...P(o, 0.13, 0.24), ts.kai(8.4, ink, { align: 'left', lh: 1.25, rot: -8, shadow: SH, swash: rgba(ink, 0.88), swashW: 0.55, maxW: o.w * 0.8 }), ap(o, 0.4, 0.8))
    })
    mod(o, 'list', '白卡清单', () => {
      const bg = rgba(pcol(o, 'cardBg', '卡片颜色', WHITE), 0.8)
      const ink = pcol(o, 'listInk', '字色', INK)
      const tapeCol = rgba(pcol(o, 'tapeCol', '胶带颜色', '#EBEBEB'), 0.85)
      const items = listOf(t('list')).slice(0, 6)
      const S = 4.4
      const gap = 2
      const W = 23 * U
      const H = (items.length * S * gap + 3) * U
      const px = o.w * lw(o, 0.69, 0.8)
      const py = Math.max(tb.y1 + 4 * U, Y(o, 0.36))
      withK(g, ap(o, 0.5, 0.5), () => card(g, px, py, W, H, 1, bg))
      tape(g, px + 1 * U, py + 0.5 * U, 8, -35, tapeCol, ap(o, 0.7, 0.3))
      tape(g, px + W - 1 * U, py + H - 0.5 * U, 8, -35, tapeCol, ap(o, 0.8, 0.3))
      checks(g, items, px + 3.4 * U, py + 5.8 * U, { size: S, markScale: 0.85, color: ink, weight: 800, mark: 'box', tick: ink, gap, maxW: W - 9 * U }, ap(o, 0.7, 0.8))
    })
  }
})
