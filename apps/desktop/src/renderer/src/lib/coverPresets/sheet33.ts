/**
 * 封面预设 · 李多慧参考 · 副业赚钱 / 数字产品六款（横版 16:9，参考「参考/剪辑风格参考/李多慧」里的 YouTube 缩略图）：
 * 01 这个真能卖（6 digital products you can sell without design skills）：奶油白客厅，左边几张糊开的纸 + 三个黑色问号，左下白色店铺卡片（地区、销量），
 *    右边人像前一组奶白超粗字；
 * 02 只靠一个产品（how i made $58,000 in 2 weeks selling ONE digital product）：左边惊讶脸，右边笔记本里的店铺后台（总销售额 + 涨幅 + 折线），底部奶白超粗字；
 * 03 这改变了我的人生（how to make money as an educational content creator）：上面两张白色收入卡片（品牌合作 / 平台分成，金额 + 涨幅 + 曲线），底部奶白超粗字；
 * 04 百万级设计小生意（how to turn canva designs into physical products you can sell）：超大奶白字压在抠图半身像身后，左右两张产品贴纸（抠图），底下一行大字在人前面；
 * 05 打造我的梦想工作！（life as a freelance graphic designer in 2026）：贴满彩色海报的墙、木桌，抱着笔记本的人，顶上一行亮黄粗圆字；
 * 06 就是超简单（the EASIEST digital product you can create & sell on etsy）：左右两张表格（产品图格），顶上白色成交提醒卡，正中人像，底部奶白两行字。
 *
 * 品牌（Etsy、Shopify、YouTube）不写不画：店铺图标是通用的购物袋 / 曲线图形，卡片上的字都换成中文、能改。
 * 04 的人是抠图格（「百万级」压在头后面），两张贴纸是产品抠图格；其余的人画在底图里，整张换成自己的照片。
 */
import { fullPath, icon, makeSpec, rect, text, textEnd, type Board, type CoverPresetDef } from './kit'
import { WIDE, bgArt, blurF, cellArt, circ, glowAt, glyph, goods, laptop, n2, rnd, rr, who, type Part, style } from './ldh'
import type { Scene } from './art'

/** 奶白超粗字（几款共用）：思源黑体 900、字距收紧一点、淡淡的暖色投影 */
const CREAM = style({ font: 'sans', weight: 900, color: '#fff8ec', ls: -0.3, shadow: 2.4, shadowColor: 'rgba(70,40,25,0.55)', sy: 0.5 })

/** 奶油白客厅：暖白墙、窗光、一串糊开的小灯、底下奶白沙发 */
function creamRoom(seed: number): Part[] {
  const bokeh: Scene = { sky: [], bokeh: { colors: ['#fff2d0', '#ffe6b8', '#ffffff'], n: 26, seed, r: [0.004, 0.012], x: [0.2, 0.8], y: [0.05, 0.4], blur: 2, opacity: 0.8 } }
  return [
    { full: { sky: ['#f4ece3', '#ece0d3', '#e2d3c4'] } },
    blurF('b', 0.8) +
      '<g filter="url(#b)">' +
      glowAt('w', 15, 14, 20, 16, '#ffffff', 0.7, 5) +
      rr(-3, 38, 106, 24, 5, '#f1e9df') +
      rr(-3, 34, 30, 10, 4, '#ebe1d5') +
      rr(73, 34, 30, 10, 4, '#ebe1d5') +
      '</g>',
    bokeh
  ]
}

/** 一条往右上走的折线（fullPath，版面单位）+ 下面一块淡色面积：x0..x1、底边 yb、顶 yt */
function chart(b: Board, seed: number, x0: number, x1: number, yb: number, yt: number, color: string, area: string): ReturnType<typeof fullPath>[] {
  const r = rnd(seed)
  const pts: Array<[number, number]> = []
  const n = 26
  for (let i = 0; i <= n; i += 1) {
    const t = i / n
    pts.push([x0 + (x1 - x0) * t, yb - (yb - yt) * (0.15 + 0.75 * t * t) + (r() - 0.5) * (yb - yt) * 0.22])
  }
  const line = `M${pts.map(([x, y]) => `${n2(x)} ${n2(y)}`).join('L')}`
  return [
    fullPath(b, `${line}L${n2(x1)} ${n2(yb)}L${n2(x0)} ${n2(yb)}Z`, { name: '曲线面积', fill: area }),
    fullPath(b, line, { name: '曲线', stroke: color, sw: 0.32 })
  ]
}

// ---------------------------------------------------------------------------
// 01 这个真能卖：奶油白客厅（右边的人在底图里），左边几张糊开的纸 + 三个黑色问号，左下白色店铺卡片，右边两行奶白超粗字
// ---------------------------------------------------------------------------
const sells: CoverPresetDef = {
  id: 'cv-ldc01',
  name: '这个真能卖',
  style: '奶白超粗字 · 店铺卡片',
  tags: ['know', 'warm', 'wide'],
  wide: true,
  build: (b) => {
    const q = (x: number, y: number, s: number, rot: number) =>
      text(b, '?', { name: '问号', x, y, size: s, font: 'sans', weight: 900, color: '#111111', stroke: '#ffffff', sw: 0.5, rot })
    let papers = ''
    const r = rnd(8)
    for (const [x, y, w, h, a] of [
      [6, 2, 24, 30, -8],
      [18, 14, 22, 28, 6],
      [29, 4, 20, 26, 10],
      [13, 26, 20, 18, -4]
    ] as Array<[number, number, number, number, number]>) {
      let lines = ''
      for (let i = 0; i < 8; i += 1) lines += rr(x + 2, y + 3 + i * (h - 6) / 8, (w - 4) * (0.5 + r() * 0.5), 0.9, 0.4, '#b9b5ae')
      papers += `<g transform="rotate(${a} ${n2(x + w / 2)} ${n2(y + h / 2)})">${rr(x, y, w, h, 0.6, '#fbfaf7', 'stroke="#e0dcd4" stroke-width="0.3"')}${lines}</g>`
    }
    return makeSpec(b, {
      bg: '#efe5da',
      photo: bgArt(b, [
        ...creamRoom(5),
        `${blurF('p', 0.55)}<g filter="url(#p)">${papers}</g>`,
        { sky: [], figures: [{ kind: 'bust', x: 0.73, y: 0.73, h: 0.71, tone: ['#6a4030', '#c48a70'] }] }
      ]),
      layers: [
        q(21.5, 15, 9, -6),
        q(47.5, 25.5, 9, 8),
        q(27.5, 35, 9.5, -4),
        rect(b, { name: '店铺卡片', x: 7.5, y: 41.5, w: 42, h: 11.5, r: 2, fill: '#fbf8f3', shadow: 1.4, shadowColor: 'rgba(80,50,30,0.25)' }),
        rect(b, { name: '店铺图标', x: 9.6, y: 43.4, w: 7.8, h: 7.8, r: 1.4, fill: '#f26a1e', fill2: '#e0520f', angle: 0 }),
        icon(b, 'bag', { name: '购物袋', cx: 13.5, cy: 47.3, size: 4.6, color: '#ffffff', sw: 0.45 }),
        rect(b, { name: '分隔线', x: 20.3, y: 43.4, w: 0.2, h: 7.8, fill: '#e2dcd4' }),
        icon(b, 'pin', { name: '定位', cx: 23.2, cy: 44.8, size: 2, color: '#333333', sw: 0.22 }),
        text(b, '国内站 ⌄', { name: '地区', x: 24.6, y: 44.8, pin: 'left', size: 1.9, font: 'sans', weight: 500, color: '#333333' }),
        icon(b, 'bag', { name: '购物车', cx: 23.4, cy: 49.4, size: 2.8, color: '#222222', sw: 0.3 }),
        text(b, '19.2万', { name: '销量数字', x: 25.8, y: 49.4, pin: 'left', size: 3.6, font: 'sans', weight: 900, color: '#161616' }),
        text(b, '单', { name: '销量单位', x: textEnd('19.2万', { x: 25.8, y: 49.4, pin: 'left', size: 3.6, font: 'sans', weight: 900, color: '#161616' }) + 0.6, y: 49.6, pin: 'left', size: 2.8, font: 'sans', weight: 500, color: '#161616' }),
        text(b, '这个', { name: '小字', x: 69.5, y: 36.8, size: 7.6, ...CREAM }),
        text(b, '真能卖', { name: '主标题', x: 77, y: 45.6, size: 10.6, ...CREAM })
      ]
    })
  }
}

// ---------------------------------------------------------------------------
// 02 只靠一个产品：左边惊讶脸（底图），右边笔记本里的店铺后台（侧栏、总销售额、涨幅、折线），底部一行奶白超粗字
// ---------------------------------------------------------------------------
const oneProduct: CoverPresetDef = {
  id: 'cv-ldc02',
  name: '只靠一个产品',
  style: '奶白超粗字 · 后台数据',
  tags: ['know', 'warm', 'wide'],
  wide: true,
  build: (b) => {
    const sx = 46.6
    const sy = 9.6
    const sw = 34.2
    const sh = 21.4
    const small = (t: string, x: number, y: number, name: string, c = '#5b5b62', size = 1.05) =>
      text(b, t, { name, x, y, pin: 'left', size, font: 'sans', weight: 500, color: c })
    const menu = ['首页', '订单', '商品', '顾客', '内容', '数据', '营销', '折扣']
    return makeSpec(b, {
      bg: '#ece1d6',
      photo: bgArt(b, [
        ...creamRoom(9),
        laptop(sx, sy, sw, sh, '', { body: '#26272c', base: '#3a3b40' }),
        { sky: [], figures: [{ kind: 'bust', x: 0.3, y: 0.85, h: 0.91, tone: ['#7a4a32', '#e6d8c8'] }] }
      ]),
      layers: [
        rect(b, { name: '后台屏幕', x: sx, y: sy, w: sw, h: sh, r: 0.4, fill: '#ffffff' }),
        rect(b, { name: '顶栏', x: sx, y: sy, w: sw, h: 2.6, fill: '#1a1a1a' }),
        icon(b, 'bag', { name: '店铺图标', cx: sx + 1.6, cy: sy + 1.3, size: 1.6, color: '#7ed957', sw: 0.2 }),
        text(b, '我的小店', { name: '店名', x: sx + 2.8, y: sy + 1.3, pin: 'left', size: 1.15, font: 'sans', weight: 700, italic: true, color: '#ffffff' }),
        ...menu.map((m, i) => small(m, sx + 1.6, sy + 4.4 + i * 1.95, '侧栏')),
        rect(b, { name: '侧栏分隔', x: sx + 7, y: sy + 2.6, w: 0.12, h: sh - 2.6, fill: '#e6e6ea' }),
        small('近 14 天', sx + 9, sy + 4, '筛选'),
        small('总销售额', sx + 9, sy + 7, '数据名', '#222222', 1.2),
        text(b, '¥58,000.00', { name: '金额', x: sx + 9, y: sy + 9.6, pin: 'left', size: 2.6, font: 'sans', weight: 900, color: '#161616' }),
        text(b, '↑ +2,830%', { name: '涨幅', x: sx + 27, y: sy + 9.6, pin: 'left', size: 1.15, font: 'sans', weight: 700, color: '#2fa34f' }),
        ...chart(b, 4, sx + 10, sx + sw - 1.5, sy + sh - 1.4, sy + 12, '#2fa34f', 'rgba(47,163,79,0.14)'),
        text(b, '只靠一个产品', { name: '主标题', x: 50, y: 38.6, size: 12, ...CREAM })
      ]
    })
  }
}

// ---------------------------------------------------------------------------
// 03 这改变了我的人生：上面两张白色收入卡片（左：品牌合作 + 绿色曲线；右：平台分成 + 蓝色面积图），正中的人在底图里，底部一行奶白超粗字
// ---------------------------------------------------------------------------
const changed: CoverPresetDef = {
  id: 'cv-ldc03',
  name: '这改变了我的人生',
  style: '奶白超粗字 · 收入卡片',
  tags: ['know', 'warm', 'wide'],
  wide: true,
  build: (b) => {
    const card = (o: { x: number; y: number; w: number; h: number; title: string; label: string; money: string; up: string; tile: string; glyphName: 'briefcase' | 'trendUp'; line: string; area: string; seed: number }) => {
      const pill = { x: o.x + o.w - 2, y: o.y + 3.4, pin: 'right' as const, size: 1.3, font: 'sans', weight: 500, color: '#333333', bg: '#eeeeef', pad: 0.6, r: 0.6 }
      return [
        rect(b, { name: '收入卡片', x: o.x, y: o.y, w: o.w, h: o.h, r: 1.6, fill: '#ffffff', shadow: 1.6, shadowColor: 'rgba(80,50,30,0.22)' }),
        rect(b, { name: '卡片图标', x: o.x + 1.8, y: o.y + 1.6, w: 3.6, h: 3.6, r: 0.8, fill: o.tile }),
        icon(b, o.glyphName, { name: '卡片图形', cx: o.x + 3.6, cy: o.y + 3.4, size: 2.4, color: '#ffffff', sw: 0.3 }),
        text(b, o.title, { name: '卡片标题', x: o.x + 6.4, y: o.y + 3.4, pin: 'left', size: 2.5, font: 'sans', weight: 900, color: '#1a1a1a' }),
        text(b, '近 365 天 ⌄', pill),
        text(b, o.label, { name: '数据名', x: o.x + 1.8, y: o.y + 7.2, pin: 'left', size: 1.7, font: 'sans', weight: 500, color: '#555555' }),
        text(b, o.money, { name: '金额', x: o.x + 1.8, y: o.y + 10.8, pin: 'left', size: 4.2, font: 'sans', weight: 900, color: '#111111' }),
        text(b, o.up, { name: '涨幅', x: o.x + 1.8, y: o.y + 13.9, pin: 'left', size: 1.5, font: 'sans', weight: 700, color: '#1e9a3c' }),
        ...chart(b, o.seed, o.x + 1.2, o.x + o.w - 1.2, o.y + o.h - 1.2, o.y + 15.6, o.line, o.area)
      ]
    }
    return makeSpec(b, {
      bg: '#e9ddd0',
      photo: bgArt(b, [...creamRoom(3), { sky: [], figures: [{ kind: 'bust', x: 0.49, y: 0.85, h: 0.83, tone: ['#6e4430', '#e8dccd'] }] }]),
      layers: [
        ...card({ x: 4.5, y: 4.5, w: 42, h: 25.5, title: '品牌合作', label: '总收入', money: '¥160,000.00', up: '↑ +189%  较去年', tile: '#e9a46a', glyphName: 'briefcase', line: '#1e9a3c', area: 'rgba(30,154,60,0.12)', seed: 6 }),
        ...card({ x: 57, y: 4, w: 37.5, h: 26, title: '平台分成', label: '预估收入', money: '¥47,465.78', up: '↑ +312%  较去年', tile: '#ef2b2b', glyphName: 'trendUp', line: '#3b8cf0', area: 'rgba(59,140,240,0.35)', seed: 2 }),
        text(b, '这改变了我的人生', { name: '主标题', x: 49, y: 46.6, size: 10.2, ...CREAM })
      ]
    })
  }
}

// ---------------------------------------------------------------------------
// 04 百万级设计小生意：奶白客厅，超大奶白字压在抠图半身像身后，左右两张产品贴纸（抠图白边），底下一行大字在人前面
// ---------------------------------------------------------------------------
function stickerArt(seed: number): Part[] {
  const r = rnd(seed)
  return [
    `<g transform="scale(0.86 0.8)"><path d="M3 9C1 4 6 0.5 10 2C13 -0.5 18 1 18.5 5C21 7 20.5 12 17 13.5C15 16.5 9 16.5 6.5 14C2.5 14 1.5 11 3 9Z" fill="#ffffff" stroke="#e8e4ea" stroke-width="0.2"/>` +
      `<path d="M4.5 8.5Q7 5 9 8T13.5 7.5" fill="none" stroke="#2a1a22" stroke-width="1.1" stroke-linecap="round"/>` +
      `<path d="M6 12Q9 9.6 11.5 11.6T16.5 10.6" fill="none" stroke="#ef5a92" stroke-width="1" stroke-linecap="round"/>` +
      glyph('heart', 15.5 + r() * 0.5, 5, 2.6, '#ef5a92') +
      '</g>'
  ]
}

const million: CoverPresetDef = {
  id: 'cv-ldc04',
  name: '百万级设计小生意',
  style: '超大字压人 · 产品贴纸',
  tags: ['know', 'warm', 'wide'],
  wide: true,
  build: (b) =>
    makeSpec(b, {
      bg: '#efe6dc',
      photo: bgArt(b, creamRoom(12)),
      layers: [
        text(b, '百万级', { name: '超大字', x: 49, y: 13.4, size: 21, ...CREAM, ls: 2, shadow: 2, sy: 0.6 }),
        who(b, { x: 25, y: 4, w: 50, y2: WIDE }, { kind: 'bust', x: 0.5, y: 0.84, h: 0.89, tone: ['#8a5a3c', '#f2efe9'] }),
        goods(b, { x: 7.5, y: 25, w: 18, h: 13, rot: -8 }, stickerArt(3), { n: 1, label: '产品贴纸', edge: '#ffffff', ew: 0.5 }),
        goods(b, { x: 74.5, y: 25, w: 18, h: 13, rot: 6 }, stickerArt(7), { n: 2, label: '产品贴纸', edge: '#ffffff', ew: 0.5 }),
        text(b, '设计小生意', { name: '主标题', x: 49.5, y: 46.8, size: 11.2, ...CREAM, ls: 0.6 })
      ]
    })
}

// ---------------------------------------------------------------------------
// 05 打造我的梦想工作！：贴满彩色海报的墙 + 白色收纳格 + 木桌（人在底图里抱着笔记本），顶上一行亮黄粗圆字（深色投影）
// ---------------------------------------------------------------------------
function posterWall(seed: number): string {
  const r = rnd(seed)
  const cols = ['#e8463a', '#f2b632', '#3d8fd8', '#4caf6a', '#f07cae', '#7a5bd0', '#1f1f1f', '#f4efe6', '#ff8a3c', '#2bb5b0']
  let s = rr(-3, -3, 106, 64, 0, '#f1ece4')
  const cells: Array<[number, number, number, number]> = [
    [10, 12, 5, 7], [16, 11, 7, 9], [24, 12, 6, 8], [31, 11, 7, 8], [10, 20, 6, 6], [17, 21, 5, 9], [23, 21, 8, 6], [10, 27, 6, 8],
    [17, 31, 6, 7], [24, 28, 6, 9], [11, 36, 5, 7], [17, 39, 12, 6], [30, 38, 5, 6], [40, 10, 8, 10], [72, 10, 9, 6], [76, 17, 8, 8],
    [72, 26, 6, 8], [79, 26, 7, 7], [76, 34, 8, 8], [86, 9, 10, 20], [86, 30, 9, 12], [62, 14, 6, 7]
  ]
  for (const [x, y, w, h] of cells) {
    const c = cols[Math.floor(r() * cols.length)] ?? '#e8463a'
    const c2 = cols[Math.floor(r() * cols.length)] ?? '#f2b632'
    s += rr(x, y, w, h, 0.2, c) + circ(x + w * (0.3 + r() * 0.4), y + h * (0.3 + r() * 0.4), Math.min(w, h) * 0.25, c2, 'opacity="0.9"')
  }
  // 白色收纳洞洞板、黄色台灯、木桌
  s += rr(52, 12, 12, 26, 0.6, '#f7f5f1', 'stroke="#ddd6cc" stroke-width="0.3"')
  for (let i = 0; i < 6; i += 1) s += rr(53.5 + (i % 3) * 3.6, 15 + Math.floor(i / 3) * 9, 2.6, 5, 0.5, cols[(i * 3) % cols.length] ?? '#e8463a')
  s += circ(44, 26, 2.6, '#f7c62a') + rr(43.6, 26, 0.8, 12, 0, '#d8a820')
  s += rr(-3, 42, 106, 20, 0, '#c99a6a') + rr(-3, 42, 106, 1, 0, '#b48558')
  s += circ(15, 50, 9, '#9aa0a6', 'opacity="0.6"')
  return s
}

const dreamJob: CoverPresetDef = {
  id: 'cv-ldc05',
  name: '打造我的梦想工作！',
  style: '亮黄粗圆字 · 海报墙',
  tags: ['daily', 'vlog', 'wide'],
  wide: true,
  build: (b) =>
    makeSpec(b, {
      bg: '#f1ece4',
      photo: bgArt(b, [{ full: { sky: ['#f4efe7', '#ece5da'] } }, posterWall(11), { sky: [], figures: [{ kind: 'bust', x: 0.41, y: 0.82, h: 0.55, tone: ['#2a2220', '#f2f0ea'] }] }]),
      layers: [text(b, '打造我的梦想工作！', { name: '主标题', x: 49.5, y: 6.2, size: 8.8, fitW: 92, font: 'douyin', weight: 700, color: '#f4ee1c', shadow: 1.2, shadowColor: 'rgba(30,30,20,0.55)', sy: 0.4 })]
    })
}

// ---------------------------------------------------------------------------
// 06 就是超简单：左右两张表格（产品图格），顶上白色成交提醒卡（橙色图标 + 两行字），正中人像在底图里，底部奶白两行字
// ---------------------------------------------------------------------------
function formArt(seed: number, w: number, h: number, accent: string): Part[] {
  const r = rnd(seed)
  let s = rr(-2, -2, w + 4, h + 4, 0, '#fbfaf6')
  s += rr(w * 0.06, h * 0.05, w * 0.3, h * 0.05, 0.2, '#333333') + rr(w * 0.55, h * 0.06, w * 0.38, h * 0.03, 0.2, '#666666')
  let y = h * 0.16
  while (y < h * 0.95) {
    if (r() < 0.25) {
      s += rr(w * 0.06, y, w * 0.88, h * 0.022, 0, accent, 'opacity="0.55"')
      y += h * 0.04
    }
    s += rr(w * 0.06, y, w * (0.2 + r() * 0.2), h * 0.01, 0.1, '#8a8a8a') + rr(w * 0.45, y + h * 0.008, w * 0.48, h * 0.004, 0, '#c4c4c4')
    y += h * 0.032
  }
  return [s]
}

const thisSimple: CoverPresetDef = {
  id: 'cv-ldc06',
  name: '就是超简单',
  style: '奶白超粗字 · 表格产品',
  tags: ['know', 'warm', 'wide'],
  wide: true,
  build: (b) =>
    makeSpec(b, {
      bg: '#efe5da',
      photo: bgArt(b, [...creamRoom(21), { sky: [], figures: [{ kind: 'bust', x: 0.5, y: 0.89, h: 0.75, tone: ['#7a4a32', '#1e2230'] }] }]),
      layers: [
        cellArt(b, '产品图 1（换成自己的图）', { x: 6, y: 2, w: 32, h: 50, rot: -2 }, formArt(3, 32, 50, '#f4d98a'), { shadow: 1.6 }),
        cellArt(b, '产品图 2（换成自己的图）', { x: 65, y: 2.5, w: 31, h: 47, rot: 2 }, formArt(9, 31, 47, '#bcd6f2'), { shadow: 1.6 }),
        rect(b, { name: '提醒卡', x: 35.6, y: 2.8, w: 28.6, h: 7.2, r: 1, fill: '#ffffff', shadow: 1.2, shadowColor: 'rgba(0,0,0,0.2)' }),
        rect(b, { name: '提醒图标', x: 37, y: 3.7, w: 5.4, h: 5.4, r: 0.6, fill: '#f26a1e' }),
        icon(b, 'bag', { name: '购物袋', cx: 39.7, cy: 6.4, size: 3.2, color: '#ffffff', sw: 0.35 }),
        text(b, '你卖出了 200 单！', { name: '提醒标题', x: 43.8, y: 5.3, pin: 'left', size: 1.45, font: 'sans', weight: 700, color: '#1a1a1a' }),
        text(b, '这一单卖了 ¥8,000', { name: '提醒正文', x: 43.8, y: 7.7, pin: 'left', size: 1.25, font: 'sans', weight: 400, color: '#333333' }),
        text(b, '就是', { name: '小字', x: 47.5, y: 38.2, size: 6, ...CREAM }),
        text(b, '超简单', { name: '主标题', x: 48.5, y: 47.4, size: 12.6, ...CREAM })
      ]
    })
}

export const SHEET33: CoverPresetDef[] = [sells, oneProduct, changed, million, dreamJob, thisSimple]
