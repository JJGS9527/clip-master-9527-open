/**
 * 封面预设 · 李多慧参考 · 美妆测评（一）六款（横版 16:9，参考「参考/剪辑风格参考/李多慧」里的 YouTube 缩略图）：
 * 01 我说了算！（Allure Best of Beauty 2026 What They Got RIGHT & WRONG）：满墙化妆品前的人，左上红色获奖圆章（环形字 + 中间大字），右边斜着的白色描边窄字；
 * 02 年度最值网购美妆好物榜（BEST OF AMAZON BEAUTY!）：浅灰底，左边三行斜体粗字（白字黑边 / 黑字白边 / 黑字），右边的人，左下三件抠图产品；
 * 03 韩妆要凉了？（Is C-Beauty Actually BETTER than K-Beauty）：粉红底，正中捧脸惊讶的人，四周五件抠图产品，四处黄色「国货」标签 + 箭头，底部白底酒红宋体字；
 * 04 你需要的必备好物（MUST HAVE makeup products for 2025）：浅灰底，正中摊手的人，四周飘着八件抠图化妆品，顶上斜体宋体小字 + 宋体大字；
 * 05 千万别买！（Toxicity Expert Famous Makeup Brands I'd Throw Out）：左上黑底五个红色骷髅格 + 白色粗字，木桌上六件抠图产品，右边比倒赞的人，右上手里一支抠图唇釉；
 * 06 买还是不买？（I Tried the Most Viral Sephora Products）：深色美妆店门头（斜着的白色店招字），左边的人，四周七件白边抠图产品，底部黄字黑描边。
 *
 * 品牌名、logo 都不写：01 的获奖章写「美妆大赏」，06 的店招写「美妆集合店」，产品上的牌子字不画。
 * 产品都是抠图格（名字带「产品」，换图后点「抠图」，按主体抠）；人画在底图里，整张换成自己的照片。
 */
import type { Scene, Thing, ThingKind } from './art'
import { item } from './batch5'
import { ellipse, makeSpec, path, rect, text, textEnd, type Board, type BoxOpt, type CoverPresetDef, type TextOpt } from './kit'
import { WIDE, bgArt, blurF, curveArrow, glowAt, goods, rnd, rr, type Part, type Pt, style } from './ldh'
import type { CoverImageLayer } from '../coverDraw'

/** 一件抠图产品：kind / 颜色见 art.ts 的 things */
function prod(b: Board, n: number, box: BoxOpt, kind: ThingKind, c?: string, c2?: string, a?: string, o: { edge?: string; ew?: number; fill?: number } = {}): CoverImageLayer {
  return goods(b, box, [{ sky: [], things: [item(kind, c, c2, a, o.fill)] }], { n, edge: o.edge, ew: o.ew })
}

/** 满墙 / 满桌的化妆品（底图里的一层）：在 areas（[x0, x1, y0, y1]，参考卡比例）里随机摆 n 件 */
function shelfOfThings(seed: number, n: number, areas: Array<[number, number, number, number]>): Scene {
  const r = rnd(seed)
  const kinds: ThingKind[] = ['lipstick', 'tube', 'pump', 'dropper', 'palette', 'compact', 'mascara', 'perfume', 'creamJar']
  const cols = ['#f2c9b8', '#e8a090', '#d65a6a', '#f4e6dc', '#c98a6a', '#efd2c4', '#b84050', '#f8f2ec', '#e6b8a0', '#8a5a4a']
  const things: Thing[] = []
  for (let i = 0; i < n; i += 1) {
    const [x0, x1, y0, y1] = areas[i % areas.length] ?? [0, 1, 0, 1]
    things.push({
      kind: kinds[Math.floor(r() * kinds.length)] ?? 'tube',
      x: x0 + (x1 - x0) * r(),
      y: y0 + (y1 - y0) * r(),
      h: 0.12 + r() * 0.12,
      color: cols[Math.floor(r() * cols.length)],
      color2: cols[Math.floor(r() * cols.length)],
      accent: cols[Math.floor(r() * cols.length)]
    })
  }
  return { sky: [], things }
}

// ---------------------------------------------------------------------------
// 01 我说了算！：满墙化妆品前的人（底图），左上红色获奖圆章（白色内圈、上下两道环形字、中间大字 + 年份），右边斜着的白色描边窄字
// ---------------------------------------------------------------------------
const award: CoverPresetDef = {
  id: 'cv-ldd01',
  name: '我说了算！',
  style: '获奖圆章 · 化妆品墙',
  tags: ['beauty', 'wide'],
  wide: true,
  build: (b) => {
    const cx = 19.5
    const cy = 17
    const ring = style({ font: 'sans', weight: 900, color: '#ffffff', ls: 0.9 })
    return makeSpec(b, {
      bg: '#ece8e6',
      photo: bgArt(b, [
        { full: { sky: ['#f3f1ef', '#e8e3e0'] } },
        shelfOfThings(5, 60, [[0, 0.32, 0.2, 1.05], [0.6, 1, 0.2, 1.05]]),
        { sky: [], figures: [{ kind: 'bust', x: 0.47, y: 0.83, h: 0.82, tone: ['#1c1614', '#ece4e0'] }] }
      ]),
      layers: [
        ellipse(b, { name: '圆章', x: cx - 15.6, y: cy - 15.6, w: 31.2, h: 31.2, fill: '#ec2a2e', fill2: '#d41a20', angle: 0, shadow: 1.2, shadowColor: 'rgba(0,0,0,0.3)' }),
        ellipse(b, { name: '圆章内圈', x: cx - 9.6, y: cy - 9.6, w: 19.2, h: 19.2, stroke: '#ffffff', sw: 0.35 }),
        text(b, '年度最佳美妆', { name: '环形字（上）', x: cx, y: cy - 12.2, size: 3.4, arc: 128, ...ring }),
        text(b, '★ 实测获奖 ★', { name: '环形字（下）', x: cx, y: cy + 12.4, size: 3.2, arc: -110, ...ring }),
        text(b, '美妆大赏', { name: '圆章大字', x: cx, y: cy - 1.6, size: 4.6, font: 'serif', weight: 900, color: '#ffffff', rot: -10 }),
        text(b, '2026', { name: '年份', x: cx + 0.6, y: cy + 4, size: 3.4, font: 'sans', weight: 900, color: '#ffffff', rot: -10 }),
        text(b, '我说了算！', { name: '主标题', x: 64.5, y: 28.4, size: 8.4, font: 'sans', weight: 900, color: '#ffffff', stroke: '#111111', sw: 0.55, shadow: 1, shadowColor: 'rgba(0,0,0,0.5)', rot: -8 })
      ]
    })
  }
}

// ---------------------------------------------------------------------------
// 02 年度最值网购美妆好物榜：浅灰底，左边三行斜体粗字（白字黑边 → 黑字白边 → 更大的黑字），右边的人（底图），左下三件抠图产品
// ---------------------------------------------------------------------------
const amazon: CoverPresetDef = {
  id: 'cv-ldd02',
  name: '网购美妆好物榜',
  style: '三行斜体粗字 · 产品',
  tags: ['beauty', 'wide'],
  wide: true,
  build: (b) => {
    const it = style({ font: 'sans', weight: 900, italic: true, pin: 'left' })
    return makeSpec(b, {
      bg: '#e8e8ea',
      photo: bgArt(b, [{ full: { sky: ['#f4f4f5', '#e6e6e8', '#d8d8db'] } }, { sky: [], figures: [{ kind: 'bust', x: 0.76, y: 0.86, h: 0.88, tone: ['#1c1614', '#e8dcd4'] }] }]),
      layers: [
        text(b, '年度最值', { name: '第一行', x: 7.5, y: 8.4, size: 9.6, color: '#ffffff', stroke: '#2a2a2a', sw: 0.35, shadow: 1, shadowColor: 'rgba(0,0,0,0.35)', ...it }),
        text(b, '网购美妆', { name: '第二行', x: 8.5, y: 21.2, size: 10, color: '#111111', stroke: '#ffffff', sw: 0.55, ...it }),
        text(b, '好物榜', { name: '第三行', x: 6.5, y: 35.4, size: 15, color: '#0d0d0d', stroke: '#ffffff', sw: 0.6, ...it }),
        prod(b, 1, { x: 1, y: 22, w: 10, y2: WIDE, rot: 4 }, 'mascara', '#c8d4e4', '#5a7aa8', '#2a3a5a'),
        prod(b, 2, { x: 13, y: 42, w: 19, y2: WIDE }, 'creamJar', '#f29a2a', '#e07a10', '#ffffff'),
        prod(b, 3, { x: 31.5, y: 43, w: 13, y2: WIDE, rot: -8 }, 'palette', '#e8c48a', '#2a2a2a', '#c99a5a')
      ]
    })
  }
}

// ---------------------------------------------------------------------------
// 03 韩妆要凉了？：粉红渐变底，正中捧脸的人（底图），四周五件抠图产品，四处黄色「国货」标签 + 箭头，底部白底酒红宋体字
// ---------------------------------------------------------------------------
const kbeauty: CoverPresetDef = {
  id: 'cv-ldd03',
  name: '韩妆要凉了？',
  style: '标签箭头 · 白底标题',
  tags: ['beauty', 'vs', 'wide'],
  wide: true,
  build: (b) => {
    const tag = (x: number, y: number, a: Pt, z: Pt, k: number) => [
      text(b, '国货', { name: `标签 ${k}`, x, y, size: 3.6, ls: 0.5, font: 'sans', weight: 900, color: '#ffe81a', stroke: '#5a1a1a', sw: 0.3 }),
      curveArrow(b, a, [(a[0] + z[0]) / 2, (a[1] + z[1]) / 2], z, { name: `箭头 ${k}`, color: '#ffe81a', sw: 0.35, head: 1.4 })
    ]
    return makeSpec(b, {
      bg: '#e46a6a',
      photo: bgArt(b, [
        { full: { sky: ['#f4b0ae', '#ea7c7a', '#d84646'], dir: 'h' } },
        glowAt('g', 52, 20, 26, 22, '#ffd2cc', 0.55, 6) + glowAt('r', 92, 10, 12, 12, '#ff9a9a', 0.5, 4),
        { sky: [], figures: [{ kind: 'bust', x: 0.48, y: 0.94, h: 0.92, tone: ['#16110f', '#f2e6e0'] }] }
      ]),
      layers: [
        prod(b, 1, { x: -1, y: 17, w: 19, h: 29, rot: -6 }, 'palette', '#f6efe8', '#8a7a66', '#c9b8a0', { edge: '#ffffff', ew: 0.4 }),
        prod(b, 2, { x: 9, y: 7, w: 21, h: 22, rot: -14 }, 'compact', '#f3c4c6', '#e07a86', '#ffffff', { edge: '#ffffff', ew: 0.4 }),
        prod(b, 3, { x: 24, y: 4, w: 9, h: 42, rot: 10 }, 'mascara', '#2a2a2e', '#111111', '#555555'),
        prod(b, 4, { x: 69, y: 12, w: 14, h: 28, rot: 4 }, 'pump', '#e4e6ea', '#b8bcc4', '#e07a86', { edge: '#ffffff', ew: 0.4 }),
        prod(b, 5, { x: 79, y: 16, w: 21, h: 32, rot: -18 }, 'palette', '#f4ece4', '#c98a8a', '#8a5a5a', { edge: '#ffffff', ew: 0.4 }),
        ...tag(7.5, 8.6, [4.4, 10.6], [4.4, 18], 1),
        ...tag(19, 44, [19.4, 41.6], [19.6, 34], 2),
        ...tag(79, 6, [77.6, 8], [77.6, 13.4], 3),
        ...tag(90.5, 45, [90.2, 42.6], [90.2, 37], 4),
        text(b, '韩妆要凉了？', { name: '主标题', x: 50, y: 49.4, size: 6.2, font: 'serif', weight: 900, color: '#3a1020', bg: '#ffffff', pad: 0.9, shadow: 1, shadowColor: 'rgba(80,0,0,0.3)' })
      ]
    })
  }
}

// ---------------------------------------------------------------------------
// 04 你需要的必备好物：浅灰底，正中摊手的人（底图），四周飘着八件抠图化妆品，顶上一行斜体宋体小字 + 宋体大字（白字灰投影）
// ---------------------------------------------------------------------------
const essentials: CoverPresetDef = {
  id: 'cv-ldd04',
  name: '你需要的必备好物',
  style: '飘浮单品 · 宋体标题',
  tags: ['beauty', 'zen', 'wide'],
  wide: true,
  build: (b) => {
    const a: TextOpt = { name: '斜体小字', x: 13, y: 7.2, pin: 'left', size: 5.2, font: 'serif', weight: 500, italic: true, color: '#ffffff', shadow: 1, shadowColor: 'rgba(60,60,70,0.45)', sy: 0.3 }
    return makeSpec(b, {
      bg: '#dcdcdf',
      photo: bgArt(b, [{ full: { sky: ['#e4e4e7', '#d7d7db', '#c9c9ce'] } }, { sky: [], figures: [{ kind: 'bust', x: 0.5, y: 0.98, h: 0.86, tone: ['#141010', '#9a9aa2'] }] }]),
      layers: [
        prod(b, 1, { x: 1.5, y: 2.5, w: 10, h: 10, rot: -12 }, 'compact', '#2a2a2e', '#f2c4c8', '#ffffff'),
        prod(b, 2, { x: 4, y: 19, w: 12, h: 13, rot: -10 }, 'palette', '#f6e8dc', '#e8b0a0', '#c98a7a'),
        prod(b, 3, { x: 5, y: 32, w: 7, y2: WIDE, rot: -14 }, 'lipstick', '#e8c8a8', '#b88a6a', '#d0907a'),
        prod(b, 4, { x: 25.5, y: 5, w: 8, h: 14 }, 'pump', '#efe2d2', '#d8c0a8', '#222222'),
        prod(b, 5, { x: 20, y: 15, w: 6, h: 14, rot: -18 }, 'mascara', '#f2a8c8', '#e07aa8', '#2a2a2a'),
        prod(b, 6, { x: 66.5, y: 7, w: 8, h: 12 }, 'perfume', '#f8dce4', '#f2b8c8', '#ffffff'),
        prod(b, 7, { x: 79, y: 4, w: 19, h: 16, rot: 18 }, 'palette', '#f4e4d8', '#e8a898', '#a8786a'),
        prod(b, 8, { x: 80, y: 32, w: 16, h: 18, rot: 10 }, 'compact', '#f4d4cc', '#f08aa0', '#ffffff'),
        text(b, '你需要的', a),
        text(b, '必备好物', { name: '主标题', x: textEnd('你需要的', a) + 0.8, y: 6.2, pin: 'left', size: 8.6, font: 'serif', weight: 900, color: '#ffffff', shadow: 1.2, shadowColor: 'rgba(60,60,70,0.5)', sy: 0.35 })
      ]
    })
  }
}

// ---------------------------------------------------------------------------
// 05 千万别买！：白墙 + 木桌，左上黑底一排五个红色骷髅格 + 白色粗字，桌上六件抠图产品，右边比倒赞的人（底图），右上手里一支抠图唇釉
// ---------------------------------------------------------------------------
/** 骷髅（视框 100）：头骨 + 两个眼窝 + 鼻孔 + 牙齿缝，evenodd 挖空 */
const SKULL =
  'M50 8C27 8 12 24 12 45C12 58 18 66 26 71V86C26 90 29 92 33 92H67C71 92 74 90 74 86V71C82 66 88 58 88 45C88 24 73 8 50 8Z' +
  'M34 40A9 9 0 1 0 34.01 40Z M66 40A9 9 0 1 0 66.01 40Z M50 56L45 66H55Z M40 78V92H43V78Z M48.5 78V92H51.5V78Z M57 78V92H60V78Z'

const doNotBuy: CoverPresetDef = {
  id: 'cv-ldd05',
  name: '千万别买！',
  style: '骷髅警告 · 桌面产品',
  tags: ['beauty', 'vs', 'wide'],
  wide: true,
  build: (b) =>
    makeSpec(b, {
      bg: '#ecebe9',
      photo: bgArt(b, [
        { full: { sky: ['#f3f2f0', '#e9e7e4', '#6a4028'] } },
        blurF('w', 0.4) + `<g filter="url(#w)">${rr(-3, 47, 106, 20, 0, '#7a4a2c')}${rr(-3, 46.2, 106, 1.4, 0, '#9a6a48')}</g>`,
        { sky: [], figures: [{ kind: 'bust', x: 0.7, y: 0.86, h: 0.9, tone: ['#16110f', '#6a6a70'] }] }
      ]),
      layers: [
        rect(b, { name: '警告黑底', x: 2.5, y: 2, w: 44.5, h: 18, fill: '#111111' }),
        ...[0, 1, 2, 3, 4].flatMap((i) => [
          rect(b, { name: `骷髅格 ${i + 1}`, x: 4 + i * 8.5, y: 3.4, w: 7.4, h: 7.4, r: 0.8, fill: '#ee5a5a' }),
          path(b, SKULL, { name: `骷髅 ${i + 1}`, x: 5.1 + i * 8.5, y: 4.4, w: 5.2, h: 5.2, vb: [100, 100], fill: '#ffffff', rule: 'evenodd' })
        ]),
        text(b, '千万别买！', { name: '主标题', x: 24.6, y: 15.4, size: 6.6, fitW: 41, font: 'sans', weight: 900, color: '#ffffff', ls: -0.2 }),
        prod(b, 1, { x: 7.5, y: 31, w: 7.5, h: 20 }, 'pump', '#e8b080', '#c98a58', '#222222'),
        prod(b, 2, { x: 15, y: 30, w: 7, h: 20 }, 'pump', '#f0d4b8', '#d8b090', '#e0c090'),
        prod(b, 3, { x: 21.5, y: 25, w: 14, h: 20 }, 'palette', '#7a1a2a', '#d87080', '#e8b0a0'),
        prod(b, 4, { x: 35.5, y: 33, w: 9, h: 11 }, 'compact', '#e8c070', '#b88a3a', '#d8a070'),
        prod(b, 5, { x: 37, y: 40, w: 3.6, h: 11 }, 'lipstick', '#222222', '#111111', '#c84a5a'),
        prod(b, 6, { x: 53.5, y: 33, w: 14.5, h: 15 }, 'compact', '#1a1a1a', '#e88a8a', '#c9a060'),
        prod(b, 7, { x: 85.5, y: 1, w: 10.5, h: 24, rot: 8 }, 'dropper', '#f2a8b0', '#e04a6a', '#c0c0c8')
      ]
    })
}

// ---------------------------------------------------------------------------
// 06 买还是不买？：深色美妆店门头（斜着的白色店招字、店里亮着的灯），左边的人（底图），四周七件白边抠图产品，底部黄字粗黑描边
// ---------------------------------------------------------------------------
const buyOrSkip: CoverPresetDef = {
  id: 'cv-ldd06',
  name: '买还是不买？',
  style: '门店招牌 · 白边单品',
  tags: ['beauty', 'vs', 'wide'],
  wide: true,
  build: (b) => {
    const edge = { edge: '#ffffff', ew: 0.5 }
    let lights = ''
    const r = rnd(3)
    for (let i = 0; i < 22; i += 1) lights += rr(45 + r() * 55, 30 + r() * 22, 1 + r() * 3, 0.8 + r() * 2, 0.3, ['#f7e8d0', '#f2c0b0', '#ffffff', '#d8a080'][i % 4] ?? '#ffffff', 'opacity="0.7"')
    const store: Part[] = [
      { full: { sky: ['#1a1414', '#2a2020', '#3a2a28'] } },
      `<path d="M30 30L104 12V-4H30Z" fill="#0c0a0a"/><path d="M30 30L104 12V14L30 32Z" fill="#3a3030"/>` + `${blurF('l', 0.6)}<g filter="url(#l)">${lights}</g>` + glowAt('g', 75, 42, 25, 10, '#f2d8c0', 0.35, 4),
      { sky: [], figures: [{ kind: 'bust', x: 0.22, y: 0.88, h: 0.95, tone: ['#6a4a38', '#8a6a58'] }] }
    ]
    return makeSpec(b, {
      bg: '#211919',
      photo: bgArt(b, store),
      layers: [
        text(b, '美 妆 集 合 店', { name: '店招', x: 67, y: 15.4, size: 4.6, font: 'sans', weight: 500, color: '#ffffff', ls: 0.8, rot: -14 }),
        prod(b, 1, { x: 1, y: 27, w: 11.5, y2: WIDE, rot: -4 }, 'tube', '#f4c0c4', '#e88a98', '#d03a4a', edge),
        prod(b, 2, { x: 31.5, y: 2, w: 6, h: 22, rot: -4 }, 'lipstick', '#e8b080', '#c98a58', '#d8a050', edge),
        prod(b, 3, { x: 38.5, y: 2, w: 7, h: 20, rot: 4 }, 'dropper', '#d8a0a0', '#b86a6a', '#e8c070', edge),
        prod(b, 4, { x: 39.5, y: 22, w: 13, h: 26 }, 'pump', '#f4e8dc', '#e0ccb8', '#e8e8e8', edge),
        prod(b, 5, { x: 52.5, y: 24, w: 27, h: 16, rot: -6 }, 'palette', '#f0d8c8', '#c97a6a', '#e8b4a0', edge),
        prod(b, 6, { x: 72, y: 14, w: 24, h: 36, rot: -30 }, 'compact', '#f4dcd8', '#f08aa0', '#e06a5a', edge),
        prod(b, 7, { x: 88, y: 1, w: 8.5, h: 24, rot: 4 }, 'perfume', '#f8f0ec', '#e8d8d0', '#e0b0a0', edge),
        text(b, '买还是不买？', { name: '主标题', x: 50, y: 47.6, size: 7.2, fitW: 52, font: 'sans', weight: 900, color: '#ffec1a', stroke: '#111111', sw: 0.7, shadow: 1.2, shadowColor: 'rgba(0,0,0,0.6)' })
      ]
    })
  }
}

export const SHEET34: CoverPresetDef[] = [award, amazon, kbeauty, essentials, doNotBuy, buyOrSkip]
