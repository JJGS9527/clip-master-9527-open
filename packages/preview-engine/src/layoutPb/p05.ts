/**
 * 排版 · 美妆时尚手账（「16款美妆时尚生活模板拼贴板」16 款）：莫兰迪色纸卡底 + 白色撕边相纸主图 + 右列细节小图 /
 * 白纸条单品列 + 色卡圆点 + 和纸胶带 + 手绘小涂鸦。
 * 参考图是没有字的样板，灰色占位条换成可改的小字：左上标题条 → 带字的笔刷条 / 胶囊，页脚几道线 → 一两行小字；
 * 原图没有占位条的款就不加字。
 *
 * 量法同 P7：坐标是参考格放大 2 倍后的像素（ref(o, W, H)），竖向按格高比例、尺寸按格宽 = 100 单位。
 *
 * 元件（mod，见 layoutMods.ts）：笔刷条 / 胶囊、页脚小字、色卡圆点、胶带、手绘涂鸦各是一个元件；
 * 白色撕边相纸（mats）、白纸条（strip）、小图白边按格子画，跟着「图片格」走，不做元件（颜色可改：「白纸颜色」）。
 * 每款的纸卡底色是「底色」。
 */
import { rgba, rrSub } from '../stickerPack/kit'
import { type G, type Ico, type Pt, type TS, FONT, WHITE, band, dArrow, dButterfly, dHeart, dPlane, dScribble, dSprig, dStar, fillIt, ico, line, noShadow, pill, pinMark, softShadow, strokeIt, swash, tape, textW, tornPath } from './els'
import { checks, playBtn, swatches } from './elsUi'
import { ap, bgWash, cc, cell, gOf, layered, listOf, mod, P, pb, pcol, photoEdge, pnum, withK, type O } from './kit'

/** 参考格（放大 2 倍后宽 W、高 H 像素）上量的点 → 画面像素；s(px) = 这段长度合几个单位 */
function ref(o: O, W: number, H: number): { p: (x: number, y: number) => Pt; s: (px: number) => number } {
  return { p: (x, y) => P(o, x / W, y / H), s: (px) => (px * 100) / W }
}

/** 纸卡底：莫兰迪底色（「底色」）+ 两团淡淡的白晕 */
const card = (base: string) => (o: O): void => bgWash(pcol(o, 'bg', '底色', base), ['rgba(255,255,255,0.55)', 'rgba(255,255,255,0.32)'])(o)

/** 相纸 / 白纸条的颜色（「白纸颜色」，相纸和纸条共用一个） */
const paperCol = (o: O, col: string): string => pcol(o, 'paper', '白纸颜色', col)

/** 一张白纸（撕边只是细细地毛一点，参考图的相纸边不是大锯齿）：x,y 中心，w,h 像素，rot 度 */
function paper(g: G, x: number, y: number, w: number, h: number, col: string, seed: number, rot: number): void {
  const c = g.c
  c.save()
  c.translate(x, y)
  c.rotate((rot * Math.PI) / 180)
  tornPath(c, -w / 2, -h / 2, w, h, seed, 0.45 * g.u, 1)
  softShadow(g, 0.16, 1.4, 0.4)
  fillIt(c, col)
  noShadow(c)
  c.restore()
}

/** 垫在格子下面的白色撕边相纸：idx 这几格四周外扩 pad 单位（跟着格子的斜度） */
function mats(idx: number[], pad = 1.5, col = '#FFFFFF'): (o: O) => void {
  return (o) => {
    const g = gOf(o)
    const pc = paperCol(o, col)
    idx.forEach((i) => {
      const cl = o.cells[i]
      if (!cl) return
      paper(g, cl.x + cl.w / 2, cl.y + cl.h / 2, cl.w + pad * 2 * g.u, cl.h + pad * 2 * g.u, pc, i * 7 + 3, cl.rotate ?? 0)
    })
  }
}

/** 白纸条：把 idx 这几格（单品列）整个垫住，外扩 pad 单位、斜 rot 度 */
function strip(idx: number[], pad = 1.6, rot = 0, col = '#FFFFFF'): (o: O) => void {
  return (o) => {
    const g = gOf(o)
    const pc = paperCol(o, col)
    const cs = idx.map((i) => o.cells[i]).filter((c) => Boolean(c))
    if (!cs.length) return
    const x0 = Math.min(...cs.map((c) => c.x))
    const y0 = Math.min(...cs.map((c) => c.y))
    const x1 = Math.max(...cs.map((c) => c.x + c.w))
    const y1 = Math.max(...cs.map((c) => c.y + c.h))
    const P2 = pad * g.u
    paper(g, (x0 + x1) / 2, (y0 + y1) / 2, x1 - x0 + P2 * 2, y1 - y0 + P2 * 2, pc, 11, rot)
  }
}

/** 页脚 / 标题小字 */
const CAP = (size: number, color: string, x: Partial<TS> = {}): TS => ({ size, family: FONT.hei, weight: 600, color, align: 'left', ls: 0.06, ...x })

/** 笔刷条（参考图左上那道粉 / 蓝笔刷）上写一行小字：x 左边、y 中线；没字时照样画一道笔刷（宽 minW 单位） */
function brushTag(g: G, text: string, x: number, y: number, bg: string, fg: string, size: number, k: number, minW = 0): void {
  const st = { size, family: FONT.en, weight: 700 }
  const tw = text ? textW(g, text, st) : 0
  const w = Math.max(minW * g.u, tw + size * 1.6 * g.u)
  band(g, text, x + w / 2, y, { ...st, bg, color: fg, w: w / g.u, padY: 0.3, seed: 7 }, k)
}

/** 色卡圆点里一串点（x,y 第一颗圆心，r / gap 单位） */
const dots = (g: G, cols: string[], p: Pt, r: number, gap: number, k: number, vertical = false): void => swatches(g, cols, p[0], p[1], r, gap, k, vertical)

/** 色卡圆点的颜色（每颗一个参数「色卡 N」） */
const dotCols = (o: O, cols: string[]): string[] => cols.map((col, i) => pcol(o, `dot${i + 1}`, `色卡 ${i + 1}`, col))

const INKD = '#2E2E2E'

// ═══════════════════════════════════════════════════════════════════

// 01 粉 · 妆容右列细节（474 × 728）：左边大幅人像（口播，白撕边相纸）+ 右列四张细节（眼 / 唇 / 肤 / 腮红刷）；
// 左上粉笔刷条（带字）、右上小心；页脚三颗玫瑰色卡 + 两行小字 + 实心心；人像左下白色弯箭头 + 粉笔刷
const COL01: Array<[number, number]> = [
  [0.062, 0.16],
  [0.245, 0.163],
  [0.429, 0.187],
  [0.635, 0.206]
]
pb({
  id: 'p05-makeup-detail4',
  name: '粉色妆容·右列细节',
  anim: 'pop',
  a: '#E9A9B2',
  texts: [
    ['t', '笔刷条', 'Daily Makeup'],
    ['c1', '页脚第一行', '今日妆容分享'],
    ['c2', '页脚第二行', '#伪素颜 #日常妆']
  ],
  cells: [cell(0.046, 0.062, 0.612, 0.776, { anim: 'fade' }), ...COL01.map(([y, h]) => cell(0.692, y, 0.257, h))],
  defaults: { round: 0.03 },
  under: layered(card('#F6E6E8'), mats([0], 1.4)),
  over: (o, t, g) => {
    const r = ref(o, 474, 728)
    photoEdge(o, g, [1, 2, 3, 4], 0.5, WHITE, ap(o, 0, 0.4))
    mod(o, 't', '笔刷条', () => brushTag(g, t('t'), ...r.p(25, 55), o.a, pcol(o, 'tInk', '字色', WHITE), r.s(15), ap(o, 0.2, 0.5), 40))
    mod(o, 'heart', '右上小心', () => dHeart(g, ...r.p(292, 45), 2.6, '#E68A99', ap(o, 0.5, 0.4), false, 'hand'))
    mod(o, 'arrow', '白色弯箭头', () => dArrow(g, ...r.p(72, 548), ...r.p(52, 420), WHITE, ap(o, 0.8, 0.5), 0.25, 0.4))
    mod(o, 'swash', '左下粉笔刷', () => swash(g, ...r.p(25, 602), ...r.p(112, 584), o.a, ap(o, 0.9, 0.4), 1.4, 0.3))
    mod(o, 'dots', '色卡圆点', () => dots(g, dotCols(o, ['#DDA8AB', '#D9A1A2', '#B97B80']), r.p(43, 666), 3.8, 9.5, ap(o, 0.6, 0.5)))
    mod(o, 'foot', '页脚小字', () => {
      line(g, t('c1'), ...r.p(182, 656), CAP(r.s(15), pcol(o, 'c1Ink', '第一行字色', '#B9878E'), { maxW: r.s(220) * g.u }), ap(o, 0.8, 0.5))
      line(g, t('c2'), ...r.p(182, 682), CAP(r.s(12.5), pcol(o, 'c2Ink', '第二行字色', '#C9A0A6'), { weight: 500, maxW: r.s(220) * g.u }), ap(o, 0.9, 0.5))
    })
    mod(o, 'heart2', '右下实心心', () => dHeart(g, ...r.p(428, 652), 2.6, '#D88A96', ap(o, 1, 0.4), true))
  }
})

// 02 米 · 穿搭右列六件（482 × 728）：左边微斜的全身穿搭（白撕边 + 左上胶带）+ 右边一条白纸，竖排六件单品；右上四颗灰色色卡
const ITEMS02: Array<[number, number]> = [
  [0.148, 0.17],
  [0.33, 0.113],
  [0.453, 0.19],
  [0.654, 0.093],
  [0.758, 0.077],
  [0.846, 0.063]
]
pb({
  id: 'p05-outfit-strip6',
  name: '米色穿搭·单品六件',
  anim: 'pop',
  cells: [cell(0.062, 0.082, 0.556, 0.818, { rotate: -1.5, anim: 'fade' }), ...ITEMS02.map(([y, h]) => cell(0.668, y, 0.241, h))],
  defaults: { round: 0.03 },
  under: layered(card('#F3F0EA'), mats([0], 1.6), strip([1, 2, 3, 4, 5, 6], 1.4, 1)),
  over: (o, _t, g) => {
    const r = ref(o, 482, 728)
    mod(o, 'tape', '胶带', () => tape(g, ...r.p(72, 48), 20, -12, rgba(pcol(o, 'tapeCol', '颜色', '#D6CCBA'), 0.88), ap(o, 0.3, 0.4)))
    mod(o, 'dots', '色卡圆点', () => dots(g, dotCols(o, ['#3F3F3F', '#585858', '#8A8276', '#B5A897']), r.p(330, 48), 1.7, 5.8, ap(o, 0.5, 0.5)))
  }
})

// 03 粉 · 化妆品平铺（482 × 728）：上面一大张平铺（白撕边）+ 右沿四颗竖排色卡；下面一排三张细节；左上标签胶囊，页脚实心心 + 一行小字
pb({
  id: 'p05-makeup-flatlay',
  name: '粉色彩妆·平铺三细节',
  anim: 'pop',
  texts: [
    ['t', '标签', 'Makeup Kit'],
    ['c1', '页脚', '我的化妆包 · 日常必备']
  ],
  cells: [cell(0.062, 0.11, 0.861, 0.522, { anim: 'fade' }), cell(0.062, 0.646, 0.266, 0.165), cell(0.353, 0.646, 0.266, 0.165), cell(0.643, 0.646, 0.27, 0.165)],
  defaults: { round: 0.03 },
  under: layered(card('#F7E4E4'), mats([0], 1.4)),
  over: (o, t, g) => {
    const r = ref(o, 482, 728)
    photoEdge(o, g, [1, 2, 3], 0.5, WHITE, ap(o, 0, 0.4))
    mod(o, 't', '标签胶囊', () => {
      const bg = pcol(o, 'tBg', '底色', '#D8B4B8')
      const fg = pcol(o, 'tInk', '字色', WHITE)
      if (t('t')) pill(g, t('t'), ...r.p(30, 59), { size: r.s(13), bg, fg, family: FONT.en, weight: 700, align: 'left', padX: 1, h: 1.75, shadow: false }, ap(o, 0.2, 0.5))
    })
    mod(o, 'dots', '色卡圆点', () => dots(g, dotCols(o, ['#D9B0B0', '#C99D9D', '#D9A9A6', '#E9C8C3']), r.p(432, 325), 3.1, 7.9, ap(o, 0.5, 0.6), true))
    mod(o, 'foot', '页脚（心 + 小字）', () => {
      dHeart(g, ...r.p(48, 650), 2.6, '#E07B7B', ap(o, 0.8, 0.4), true)
      line(g, t('c1'), ...r.p(92, 650), CAP(r.s(14), pcol(o, 'c1Ink', '字色', '#B39A9C'), { maxW: r.s(340) * g.u }), ap(o, 0.9, 0.5))
    })
  }
})

// 04 米 · 黑色穿搭右列（470 × 728）：左边全身穿搭（白撕边 + 顶上胶带）+ 右边白纸条五件（香水 + 背心一排、长裤、包、乐福鞋）；
// 页脚灰色实心心 + 两行小字，右下手绘描线心
pb({
  id: 'p05-outfit-black',
  name: '黑色穿搭·单品五件',
  anim: 'pop',
  texts: [
    ['c1', '页脚第一行', '一周穿搭 · Day 1'],
    ['c2', '页脚第二行', 'Black & Black']
  ],
  cells: [
    cell(0.047, 0.062, 0.591, 0.806, { anim: 'fade' }),
    cell(0.628, 0.11, 0.096, 0.144),
    cell(0.734, 0.11, 0.198, 0.144),
    cell(0.628, 0.268, 0.304, 0.288),
    cell(0.628, 0.57, 0.304, 0.117),
    cell(0.628, 0.694, 0.304, 0.11)
  ],
  defaults: { round: 0.03 },
  under: layered(card('#F2F0EC'), mats([0], 1.5), strip([1, 2, 3, 4, 5], 1.6, 0)),
  over: (o, t, g) => {
    const r = ref(o, 470, 728)
    mod(o, 'tape', '胶带', () => tape(g, ...r.p(150, 42), 18, -4, rgba(pcol(o, 'tapeCol', '颜色', '#CCC4B6'), 0.9), ap(o, 0.3, 0.4)))
    mod(o, 'foot', '页脚（心 + 两行小字）', () => {
      dHeart(g, ...r.p(42, 688), 2.4, '#A9A29A', ap(o, 0.7, 0.4), true)
      line(g, t('c1'), ...r.p(90, 680), CAP(r.s(15), pcol(o, 'c1Ink', '第一行字色', '#8F877E'), { maxW: r.s(260) * g.u }), ap(o, 0.8, 0.5))
      line(g, t('c2'), ...r.p(90, 700), CAP(r.s(12), pcol(o, 'c2Ink', '第二行字色', '#A9A29A'), { weight: 500, maxW: r.s(260) * g.u }), ap(o, 0.9, 0.5))
    })
    mod(o, 'heart', '描线心', () => dHeart(g, ...r.p(436, 656), 3.4, pcol(o, 'heartCol', '颜色', INKD), ap(o, 1, 0.5), false, 'tail'))
  }
})

// 05 浅蓝 · 护肤右列细节（474 × 746）：左边大幅护肤人像（白撕边）+ 右列四张（泡沫 / 精华 / 面膜 / 眼周）；
// 左上蓝笔刷条（带字），左下三条实心圆勾清单，右下蓝灰叶枝
const COL05: Array<[number, number]> = [
  [0.06, 0.181],
  [0.252, 0.174],
  [0.436, 0.174],
  [0.623, 0.174]
]
pb({
  id: 'p05-skincare-checks',
  name: '浅蓝护肤·打勾清单',
  anim: 'pop',
  a: '#5B7FB0',
  texts: [
    ['t', '笔刷条', 'Skin Care'],
    ['list', '清单（/分隔）', '温和洁面/补水精华/舒缓面膜']
  ],
  cells: [cell(0.059, 0.091, 0.553, 0.653, { anim: 'fade' }), ...COL05.map(([y, h]) => cell(0.65, y, 0.278, h))],
  defaults: { round: 0.03 },
  under: layered(card('#EAF1F7'), mats([0], 1.4)),
  over: (o, t, g) => {
    const r = ref(o, 474, 746)
    photoEdge(o, g, [1, 2, 3, 4], 0.5, WHITE, ap(o, 0, 0.4))
    mod(o, 't', '笔刷条', () => brushTag(g, t('t'), ...r.p(25, 52), pcol(o, 'tBg', '底色', '#A9C3E0'), pcol(o, 'tInk', '字色', WHITE), r.s(14), ap(o, 0.2, 0.5), 30))
    mod(o, 'list', '圆勾清单', () => {
      const S = r.s(15)
      const ink = pcol(o, 'listInk', '字色', '#7E8FA6')
      const gap = pnum(o, 'listGap', '行距', 3.05, 2, 5, 0.05)
      checks(g, listOf(t('list')).slice(0, 4), ...r.p(30, 603), { size: S, mark: 'circle', tick: o.a, tickInk: WHITE, color: ink, weight: 600, gap, markScale: 1.7, textX: 2.35 }, ap(o, 0.6, 0.8))
    })
    mod(o, 'sprig', '叶枝', () => dSprig(g, ...r.p(404, 660), 9, pcol(o, 'sprigCol', '颜色', '#7E97B8'), ap(o, 0.9, 0.6), 32))
  }
})

// 06 浅灰 · 三列瀑布流（482 × 746）：三列八张错落小图；左上两行小字 + 一道细线；底部相机 / 心 / 纸飞机线稿图标 + 细线
const COLS06: Array<[number, number, number, number]> = [
  [0.073, 0.141, 0.276, 0.205],
  [0.073, 0.362, 0.276, 0.185],
  [0.073, 0.566, 0.276, 0.245],
  [0.373, 0.134, 0.274, 0.204],
  [0.373, 0.355, 0.274, 0.184],
  [0.373, 0.56, 0.274, 0.237],
  [0.674, 0.123, 0.255, 0.332],
  [0.674, 0.476, 0.255, 0.326]
]
pb({
  id: 'p05-masonry-8',
  name: '灰调生活·三列瀑布流',
  anim: 'pop',
  texts: [
    ['c1', '标题', 'OOTD'],
    ['c2', '副标', '今日穿搭灵感']
  ],
  cells: COLS06.map(([x, y, w, h]) => cell(x, y, w, h)),
  defaults: { round: 0.04 },
  under: card('#F1F0ED'),
  over: (o, t, g) => {
    const r = ref(o, 482, 746)
    mod(o, 'title', '标题 + 细线', () => {
      line(g, t('c1'), ...r.p(35, 45), CAP(r.s(17), pcol(o, 'c1Ink', '标题字色', '#9F998F'), { family: FONT.en, weight: 800, ls: 0.1 }), ap(o, 0.2, 0.5))
      line(g, t('c2'), ...r.p(35, 67), CAP(r.s(12), pcol(o, 'c2Ink', '副标字色', '#B3AEA6'), { weight: 500 }), ap(o, 0.3, 0.5))
      const kL = ap(o, 0.4, 0.6)
      swash(g, ...r.p(35, 81), ...r.p(310, 81), pcol(o, 'lineCol', '细线颜色', '#D6D2CB'), kL, 0.25, 0)
    })
    mod(o, 'icons', '底部图标', () => {
      const kI = ap(o, 0.8, 0.6)
      const ink = pcol(o, 'iconCol', '图标颜色', '#5A5A5A')
      const lc = pcol(o, 'icLine', '细线颜色', '#CFCBC5')
      const icons: Ico[] = ['camera', 'heart', 'send']
      icons.forEach((kind, i) => withK(g, kI, () => ico(g, kind, ...r.p(108 + i * 138.5, 660), 3, ink)))
      withK(g, kI, () => {
        const c = g.c
        c.beginPath()
        for (const x of [35, 448]) {
          c.moveTo(...r.p(x, 632))
          c.lineTo(...r.p(x, 690))
        }
        strokeIt(c, lc, 0.25 * g.u)
      })
      swash(g, ...r.p(75, 700), ...r.p(410, 700), lc, kI, 0.25, 0)
    })
  }
})

// 07 米 · 风衣穿搭右列（482 × 746）：左边全身风衣（白撕边，顶边撕毛）+ 右边白纸条五件；页脚三颗棕色卡 + 一行小字；手绘描线心
const ITEMS07: Array<[number, number]> = [
  [0.074, 0.151],
  [0.239, 0.126],
  [0.378, 0.172],
  [0.563, 0.134],
  [0.708, 0.11]
]
pb({
  id: 'p05-outfit-trench',
  name: '风衣穿搭·单品五件',
  anim: 'pop',
  texts: [['c1', '页脚', '风衣季 · 通勤穿搭']],
  cells: [cell(0.079, 0.067, 0.544, 0.784, { anim: 'fade' }), ...ITEMS07.map(([y, h]) => cell(0.66, y, 0.263, h))],
  defaults: { round: 0.03 },
  under: layered(card('#F2EFEA'), mats([0], 1.6), strip([1, 2, 3, 4, 5], 1.5, 0.5)),
  over: (o, t, g) => {
    const r = ref(o, 482, 746)
    mod(o, 'dots', '色卡圆点', () => dots(g, dotCols(o, ['#6F6253', '#978776', '#A89884']), r.p(50, 690), 3, 7.7, ap(o, 0.6, 0.5)))
    mod(o, 'c1', '页脚小字', () => line(g, t('c1'), ...r.p(165, 690), CAP(r.s(14), pcol(o, 'c1Ink', '字色', '#9C9184'), { maxW: r.s(280) * g.u }), ap(o, 0.8, 0.5)))
    mod(o, 'heart', '描线心', () => dHeart(g, ...r.p(357, 652), 3.6, pcol(o, 'heartCol', '颜色', INKD), ap(o, 1, 0.5), false, 'tail'))
  }
})

// 08 薰衣草 · 彩妆清单（470 × 746）：右上彩妆静物（白撕边）+ 左上淡紫块上两颗手绘心；左列人像 / 眼 / 唇三张；
// 右边五条圆勾清单（最后一条还没勾，灰色）；右下白色描线心 + 紫色星星
pb({
  id: 'p05-makeup-checklist',
  name: '薰衣草彩妆·五步清单',
  anim: 'pop',
  texts: [['list', '清单（/分隔）', '粉底/遮瑕/眼影/口红/定妆']],
  cells: [cell(0.266, 0.06, 0.649, 0.268, { anim: 'fade' }), cell(0.074, 0.351, 0.457, 0.312), cell(0.074, 0.677, 0.457, 0.127), cell(0.074, 0.82, 0.457, 0.129)],
  defaults: { round: 0.03 },
  // 淡紫块垫在主图相纸下面（底层，不做元件），颜色可改
  under: layered(card('#EEEAF6'), (o) => {
    const r = ref(o, 470, 746)
    const [x0, y0] = r.p(30, 45)
    const [x1, y1] = r.p(140, 245)
    o.c.beginPath()
    rrSub(o.c, x0, y0, x1 - x0, y1 - y0, o.u * 1.2)
    fillIt(o.c, pcol(o, 'blockCol', '淡紫块颜色', '#DCD3EE'))
  }, mats([0], 1.4)),
  over: (o, t, g) => {
    const r = ref(o, 470, 746)
    photoEdge(o, g, [1, 2, 3], 0.55, WHITE, ap(o, 0, 0.4))
    mod(o, 'hearts', '两颗手绘心', () => {
      dHeart(g, ...r.p(86, 98), 3, INKD, ap(o, 0.5, 0.4), false, 'hand')
      dHeart(g, ...r.p(78, 210), 3.2, WHITE, ap(o, 0.6, 0.4), false, 'hand')
    })
    mod(o, 'list', '圆勾清单', () => {
      const items = listOf(t('list')).slice(0, 6)
      const S = r.s(16)
      const ink = pcol(o, 'listInk', '字色', '#8E86A3')
      const gap = pnum(o, 'listGap', '行距', 3.8, 2.5, 6, 0.05)
      const st = { size: S, mark: 'circle' as const, tick: WHITE, tickInk: INKD, color: ink, weight: 600, gap, markScale: 1.85, textX: 2.4 }
      const [cx, cy] = r.p(290, 296)
      const kC = ap(o, 0.6, 0.9)
      if (items.length > 1) checks(g, items.slice(0, -1), cx, cy, st, kC)
      // 最后一条：还没打勾（浅灰）
      if (items.length) checks(g, items.slice(-1), cx, cy + (items.length - 1) * st.gap * S * g.u, { ...st, tickInk: '#BDB8C7', color: '#B5AFC2' }, kC)
    })
    mod(o, 'doodle', '心和星星', () => {
      dHeart(g, ...r.p(330, 615), 4, WHITE, ap(o, 1, 0.5), false, 'hand')
      dStar(g, ...r.p(415, 700), 2.4, pcol(o, 'starCol', '星星颜色', '#7A62A8'), ap(o, 1.1, 0.4))
    })
  }
})

// 09 米 · 毛衣穿搭右列（474 × 736）：左边全身（白撕边）+ 右边白纸条四件；左下竖排三颗棕色卡；右上手绘心心；左下签名涂鸦
const ITEMS09: Array<[number, number]> = [
  [0.211, 0.183],
  [0.408, 0.177],
  [0.601, 0.149],
  [0.764, 0.113]
]
pb({
  id: 'p05-outfit-knit',
  name: '毛衣穿搭·单品四件',
  anim: 'pop',
  cells: [cell(0.095, 0.065, 0.534, 0.788, { rotate: -1, anim: 'fade' }), ...ITEMS09.map(([y, h]) => cell(0.684, y, 0.249, h))],
  defaults: { round: 0.03 },
  under: layered(card('#F1EDE6'), mats([0], 1.6), strip([1, 2, 3, 4], 1.6, 1)),
  over: (o, _t, g) => {
    const r = ref(o, 474, 736)
    mod(o, 'dots', '色卡圆点', () => dots(g, dotCols(o, ['#A08F7E', '#8C7B6A', '#4E4036']), r.p(50, 496), 3, 8.5, ap(o, 0.6, 0.5), true))
    mod(o, 'hearts', '手绘心心', () => {
      const ink = pcol(o, 'heartCol', '颜色', INKD)
      dHeart(g, ...r.p(338, 94), 2.6, ink, ap(o, 0.6, 0.4), false, 'hand')
      swash(g, ...r.p(354, 96), ...r.p(392, 88), ink, ap(o, 0.7, 0.3), 0.3, 0.1)
      dHeart(g, ...r.p(410, 78), 2.3, ink, ap(o, 0.8, 0.4), true)
    })
    mod(o, 'sign', '签名涂鸦', () => dScribble(g, ...r.p(120, 692), 26, pcol(o, 'signCol', '颜色', '#3A3A3A'), ap(o, 0.9, 0.7), 0.32))
  }
})

// 10 粉 · 托腮妆容右列（482 × 736）：左边大幅人像（白撕边）+ 右列四张细节（眼 / 唇 / 唇釉 / 指甲）；
// 左上粉笔刷条（带字）+ 右上一小道粉笔刷；页脚三颗玫瑰色卡 + 粉笔刷条小字 + 粉描线心
const COL10: Array<[number, number]> = [
  [0.052, 0.166],
  [0.234, 0.16],
  [0.405, 0.166],
  [0.582, 0.213]
]
pb({
  id: 'p05-makeup-soft',
  name: '温柔粉妆·右列细节',
  anim: 'pop',
  a: '#E7B3BA',
  texts: [
    ['t', '笔刷条', 'Soft Pink'],
    ['c1', '页脚笔刷条', '温柔粉 · 约会妆']
  ],
  cells: [cell(0.079, 0.102, 0.544, 0.693, { anim: 'fade' }), ...COL10.map(([y, h]) => cell(0.66, y, 0.27, h))],
  defaults: { round: 0.03 },
  under: layered(card('#F7E8E8'), mats([0], 1.4)),
  over: (o, t, g) => {
    const r = ref(o, 482, 736)
    photoEdge(o, g, [1, 2, 3, 4], 0.5, WHITE, ap(o, 0, 0.4))
    mod(o, 't', '笔刷条', () => brushTag(g, t('t'), ...r.p(35, 66), o.a, pcol(o, 'tInk', '字色', WHITE), r.s(14), ap(o, 0.2, 0.5), 32))
    mod(o, 'brush', '右上小笔刷', () => brushTag(g, '', ...r.p(300, 47), o.a, WHITE, r.s(10), ap(o, 0.3, 0.4), 14))
    mod(o, 'dots', '色卡圆点', () => dots(g, dotCols(o, ['#C98E95', '#D9A3A9', '#E3B3B8']), r.p(52, 638), 3.4, 9, ap(o, 0.6, 0.5)))
    mod(o, 'c1', '页脚笔刷条', () => brushTag(g, t('c1'), ...r.p(170, 640), pcol(o, 'c1Bg', '底色', '#EBC0C6'), pcol(o, 'c1Ink', '字色', WHITE), r.s(14), ap(o, 0.8, 0.5), 44))
    mod(o, 'heart', '描线心', () => dHeart(g, ...r.p(436, 630), 3.2, '#D97C8E', ap(o, 1, 0.4), false, 'hand'))
  }
})

// 11 薄荷灰 · 妆前妆后（482 × 736）：上面左右两格（妆前 / 妆后两路素材），中缝白线 + 白圆 ▶；下面一排三张细节；
// 左上标签胶囊，页脚一大一小两颗薄荷圆点 + 一行小字
pb({
  id: 'p05-before-after',
  name: '妆前妆后·对半对比',
  anim: 'pop',
  texts: [
    ['t', '标签', 'Before & After'],
    ['c1', '页脚', '素颜 vs 全妆 · 一分钟看懂']
  ],
  cells: [
    cell(0.079, 0.109, 0.415, 0.55, { anim: 'slideright' }),
    cell(0.502, 0.109, 0.415, 0.55, { anim: 'slideleft' }),
    cell(0.079, 0.677, 0.263, 0.145),
    cell(0.363, 0.677, 0.263, 0.145),
    cell(0.654, 0.677, 0.263, 0.145)
  ],
  defaults: { round: 0.02 },
  under: card('#EAF2EF'),
  over: (o, t, g) => {
    const r = ref(o, 482, 736)
    const L = cc(o, 0)
    const R = cc(o, 1)
    const x = (L.r + R.x) / 2
    mod(o, 'line', '中缝白线', () => {
      const k = ap(o, 0.3, 0.5)
      withK(g, k, () => {
        g.c.beginPath()
        g.c.moveTo(x, L.y)
        g.c.lineTo(x, L.b)
        strokeIt(g.c, pcol(o, 'lineCol', '颜色', WHITE), 0.7 * g.u)
      })
    })
    mod(o, 'play', '播放钮', () => playBtn(g, x, L.cy, 5.3, ap(o, 0.5, 0.5)))
    mod(o, 't', '标签胶囊', () => {
      const bg = pcol(o, 'tBg', '底色', '#C5D5CF')
      const fg = pcol(o, 'tInk', '字色', WHITE)
      if (t('t')) pill(g, t('t'), ...r.p(35, 52), { size: r.s(13), bg, fg, family: FONT.en, weight: 700, align: 'left', padX: 1, h: 1.75, shadow: false }, ap(o, 0.2, 0.5))
    })
    mod(o, 'dots', '薄荷圆点', () => {
      dots(g, [pcol(o, 'dot1', '大圆点颜色', '#B9CEC6')], r.p(60, 655), 4.2, 0, ap(o, 0.7, 0.4))
      dots(g, [pcol(o, 'dot2', '小圆点颜色', '#C8D9D2')], r.p(104, 655), 2.5, 0, ap(o, 0.75, 0.4))
    })
    mod(o, 'c1', '页脚小字', () => line(g, t('c1'), ...r.p(136, 655), CAP(r.s(14), pcol(o, 'c1Ink', '字色', '#8FA9A0'), { maxW: r.s(300) * g.u }), ap(o, 0.9, 0.5)))
  }
})

// 12 浅蓝 · 旅行右列（470 × 736）：左边大幅背影（白撕边，左上蓝胶带）+ 右列四张小景；页脚蓝色定位 + 两行小字 + 虚线航线纸飞机
const COL12: Array<[number, number]> = [
  [0.079, 0.179],
  [0.272, 0.177],
  [0.469, 0.163],
  [0.649, 0.159]
]
pb({
  id: 'p05-travel-detail4',
  name: '蓝白旅行·右列小景',
  anim: 'pop',
  a: '#5B85BE',
  texts: [
    ['c1', '页脚第一行', '圣托里尼 · 蓝白小镇'],
    ['c2', '页脚第二行', 'Travel Diary 2024']
  ],
  cells: [cell(0.074, 0.088, 0.574, 0.72, { anim: 'fade' }), ...COL12.map(([y, h]) => cell(0.685, y, 0.247, h))],
  defaults: { round: 0.03 },
  under: layered(card('#E9F0F7'), mats([0], 1.4)),
  over: (o, t, g) => {
    const r = ref(o, 470, 736)
    photoEdge(o, g, [1, 2, 3, 4], 0.5, WHITE, ap(o, 0, 0.4))
    mod(o, 'tape', '蓝胶带', () => tape(g, ...r.p(98, 56), 26, -2, rgba(pcol(o, 'tapeCol', '颜色', '#96B6DE'), 0.86), ap(o, 0.2, 0.4)))
    mod(o, 'foot', '页脚（定位 + 两行小字）', () => {
      pinMark(g, ...r.p(60, 658), 3.6, o.a, ap(o, 0.6, 0.4))
      line(g, t('c1'), ...r.p(100, 641), CAP(r.s(15), pcol(o, 'c1Ink', '第一行字色', '#7F9CC1'), { maxW: r.s(220) * g.u }), ap(o, 0.7, 0.5))
      line(g, t('c2'), ...r.p(100, 663), CAP(r.s(12), pcol(o, 'c2Ink', '第二行字色', '#A3B8D3'), { weight: 500, maxW: r.s(220) * g.u }), ap(o, 0.8, 0.5))
    })
    mod(o, 'plane', '纸飞机', () => dPlane(g, ...r.p(408, 642), 4.6, o.a, ap(o, 0.9, 0.7), -18, 18))
  }
})

// 13 米 · 梳妆台 + 三张拍立得（474 × 704）：上面一大张梳妆台（白撕边，两角胶带）+ 下面三张斜放的拍立得（各一截胶带）；小蝴蝶 + 描线心
const POLA13: Array<[number, number, number, number, number]> = [
  [0.095, 0.668, 0.253, 0.17, -4],
  [0.39, 0.66, 0.228, 0.149, 3],
  [0.658, 0.651, 0.245, 0.128, 6]
]
pb({
  id: 'p05-vanity-polaroids',
  name: '梳妆台·三张拍立得',
  anim: 'drop',
  cells: [
    cell(0.084, 0.057, 0.834, 0.568, { rotate: 0.5, anim: 'fade' }),
    ...POLA13.map(([x, y, w, h, rot]) => cell(x, y, w, h, { rotate: rot, mat: 'polaroid', matPad: 0.085, matFoot: 2.2 }))
  ],
  defaults: { round: 0.01 },
  under: layered(card('#F2EDE5'), mats([0], 1.8)),
  over: (o, _t, g) => {
    const r = ref(o, 474, 704)
    mod(o, 'tape', '主图两角胶带', () => {
      const kT = ap(o, 0.2, 0.4)
      const col = rgba(pcol(o, 'tapeCol', '颜色', '#FAF7F0'), 0.88)
      tape(g, ...r.p(58, 52), 12, -35, col, kT)
      tape(g, ...r.p(418, 50), 12, 35, col, kT)
    })
    // 三截胶带按各自的拍立得定位（挪「图片格」时跟着走），一起是一个元件（可整组隐藏 / 改色）
    mod(o, 'tapes', '拍立得胶带', () => {
      const col = rgba(pcol(o, 'polaTape', '颜色', '#E2D6C0'), 0.86)
      POLA13.forEach((_, i) => {
        const b = cc(o, i + 1)
        tape(g, b.cx, b.y - 1.6 * g.u, 8, POLA13[i][4] * 2 - 4, col, ap(o, 0.5 + i * 0.1, 0.4))
      })
    })
    mod(o, 'butterfly', '小蝴蝶', () => dButterfly(g, ...r.p(172, 636), 3.6, pcol(o, 'flyCol', '颜色', '#9C8574'), ap(o, 0.9, 0.4)))
    mod(o, 'heart', '描线心', () => dHeart(g, ...r.p(372, 612), 3.6, pcol(o, 'heartCol', '颜色', '#8C5A50'), ap(o, 1, 0.5), false, 'hand'))
  }
})

// 14 浅蓝 · 两列瀑布流（482 × 704）：两列六张错落小图（白细边）；页脚四颗蓝色卡 + 两行小字；右下蓝灰小花
const COLS14: Array<[number, number, number, number]> = [
  [0.083, 0.068, 0.411, 0.251],
  [0.083, 0.348, 0.411, 0.17],
  [0.083, 0.547, 0.411, 0.175],
  [0.535, 0.088, 0.378, 0.165],
  [0.535, 0.273, 0.378, 0.175],
  [0.535, 0.476, 0.378, 0.241]
]
pb({
  id: 'p05-masonry-6',
  name: '蓝调夏日·两列瀑布流',
  anim: 'pop',
  texts: [
    ['c1', '页脚第一行', 'Summer Moodboard'],
    ['c2', '页脚第二行', '海边 · 白裙 · 小花']
  ],
  cells: COLS14.map(([x, y, w, h]) => cell(x, y, w, h)),
  defaults: { round: 0.03 },
  under: card('#EDF3F9'),
  over: (o, t, g) => {
    const r = ref(o, 482, 704)
    photoEdge(o, g, [0, 1, 2, 3, 4, 5], 0.7, WHITE, ap(o, 0, 0.4))
    mod(o, 'dots', '色卡圆点', () => dots(g, dotCols(o, ['#4F6E96', '#6F89AE', '#A9BCD6', '#D3DEEB']), r.p(58, 563), 3.7, 9.1, ap(o, 0.6, 0.6)))
    mod(o, 'foot', '页脚小字', () => {
      line(g, t('c1'), ...r.p(40, 606), CAP(r.s(15), pcol(o, 'c1Ink', '第一行字色', '#7D93B2'), { family: FONT.en, weight: 700, maxW: r.s(300) * g.u }), ap(o, 0.8, 0.5))
      line(g, t('c2'), ...r.p(40, 628), CAP(r.s(12), pcol(o, 'c2Ink', '第二行字色', '#A8B9CF'), { weight: 500, maxW: r.s(300) * g.u }), ap(o, 0.9, 0.5))
    })
    mod(o, 'flower', '蓝灰小花', () => {
      const col = pcol(o, 'flowerCol', '颜色', '#7F95B5')
      withK(g, ap(o, 1, 0.5), () => ico(g, 'flower', ...r.p(410, 522), 4, col))
      withK(g, ap(o, 1.1, 0.5), () => {
        g.c.beginPath()
        g.c.moveTo(...r.p(408, 545))
        g.c.quadraticCurveTo(...r.p(400, 575), ...r.p(392, 598))
        strokeIt(g.c, col, 0.3 * g.u)
      })
    })
  }
})

// 15 粉 · 衣橱 + 单品三格（482 × 704）：左边衣橱（白撕边，左上粉胶带）+ 右列三格单品；右上描线心；
// 下面三个描线圆图标（购物袋 / 心 / 星）+ 两行小字
pb({
  id: 'p05-wardrobe-3',
  name: '衣橱整理·单品三格',
  anim: 'pop',
  texts: [
    ['c1', '页脚第一行', '衣橱整理 · 本周单品'],
    ['c2', '页脚第二行', 'Wardrobe Essentials']
  ],
  cells: [cell(0.108, 0.121, 0.373, 0.575, { anim: 'fade' }), cell(0.515, 0.107, 0.402, 0.209), cell(0.515, 0.33, 0.402, 0.224), cell(0.515, 0.568, 0.402, 0.128)],
  defaults: { round: 0.03 },
  under: layered(card('#F6E4E6'), mats([0], 1.6)),
  over: (o, t, g) => {
    const r = ref(o, 482, 704)
    photoEdge(o, g, [1, 2, 3], 0.6, WHITE, ap(o, 0, 0.4))
    mod(o, 'tape', '粉胶带', () => tape(g, ...r.p(85, 60), 22, -8, rgba(pcol(o, 'tapeCol', '颜色', '#E7A9B2'), 0.86), ap(o, 0.2, 0.4)))
    mod(o, 'heart', '描线心', () => dHeart(g, ...r.p(392, 66), 2.8, pcol(o, 'heartCol', '颜色', INKD), ap(o, 0.5, 0.4), false, 'hand'))
    mod(o, 'icons', '圆圈图标', () => {
      const ring = pcol(o, 'ringCol', '圆圈颜色', '#8E5A6A')
      const ink = pcol(o, 'iconCol', '图标颜色', '#6E4A56')
      const icons: Ico[] = ['bag', 'heart', 'star']
      icons.forEach((kind, i) => {
        const k = ap(o, 0.7 + i * 0.1, 0.4)
        withK(g, k, () => {
          const [x, y] = r.p(105 + i * 134, 560)
          g.c.beginPath()
          g.c.arc(x, y, 6.2 * g.u, 0, Math.PI * 2)
          strokeIt(g.c, ring, 0.35 * g.u)
          ico(g, kind, x, y, 2.7, ink)
        })
      })
    })
    mod(o, 'foot', '页脚小字', () => {
      line(g, t('c1'), ...r.p(65, 622), CAP(r.s(13), pcol(o, 'c1Ink', '第一行字色', '#B98E99'), { maxW: r.s(360) * g.u }), ap(o, 0.9, 0.5))
      line(g, t('c2'), ...r.p(65, 640), CAP(r.s(11), pcol(o, 'c2Ink', '第二行字色', '#CFAAB3'), { family: FONT.en, weight: 500, maxW: r.s(360) * g.u }), ap(o, 1, 0.5))
    })
  }
})

// 16 米白 · 人像 + 色卡 + 五张小图（470 × 704）：上面人像（白撕边 + 胶带）+ 右边竖排四颗奶茶色卡 + 描线心；
// 下面五张小图（左边一张斜贴带胶带）；页脚小圆 + 一行小字
pb({
  id: 'p05-portrait-grid5',
  name: '奶茶色调·人像拼贴',
  anim: 'pop',
  texts: [['c1', '页脚', '慢生活 · 周末碎片']],
  cells: [
    cell(0.064, 0.045, 0.638, 0.395, { rotate: -1, anim: 'fade' }),
    cell(0.068, 0.518, 0.294, 0.284, { rotate: -3 }),
    cell(0.387, 0.49, 0.262, 0.192),
    cell(0.67, 0.49, 0.255, 0.149),
    cell(0.387, 0.693, 0.262, 0.152),
    cell(0.67, 0.653, 0.255, 0.196)
  ],
  defaults: { round: 0.03 },
  under: layered(card('#F6F4F0'), mats([0, 1], 1.4)),
  over: (o, t, g) => {
    const r = ref(o, 470, 704)
    photoEdge(o, g, [2, 3, 4, 5], 0.6, WHITE, ap(o, 0, 0.4))
    mod(o, 'tape', '人像胶带', () => tape(g, ...r.p(180, 36), 16, -3, rgba(pcol(o, 'tapeCol', '颜色', '#D6CEBE'), 0.86), ap(o, 0.2, 0.4)))
    mod(o, 'tape2', '小图胶带', () => tape(g, ...r.p(95, 368), 12, -8, rgba(pcol(o, 'tape2Col', '颜色', '#CDD7EB'), 0.86), ap(o, 0.3, 0.4)))
    mod(o, 'dots', '色卡圆点', () => dots(g, dotCols(o, ['#EDD7CC', '#D3AF9E', '#6B4B3E', '#8A6A5A']), r.p(412, 140), 3.4, 9.4, ap(o, 0.5, 0.6), true))
    mod(o, 'heart', '描线心', () => dHeart(g, ...r.p(392, 70), 3.4, '#9C6B5E', ap(o, 0.6, 0.4), false, 'hand'))
    mod(o, 'c1', '页脚（小圆 + 小字）', () => {
      withK(g, ap(o, 0.8, 0.4), () => {
        const [x, y] = r.p(45, 642)
        g.c.beginPath()
        g.c.arc(x, y, 1.8 * g.u, 0, Math.PI * 2)
        strokeIt(g.c, '#C9C2B8', 0.35 * g.u)
      })
      line(g, t('c1'), ...r.p(75, 643), CAP(r.s(13), pcol(o, 'c1Ink', '字色', '#A49C92'), { maxW: r.s(330) * g.u }), ap(o, 0.9, 0.5))
    })
  }
})
