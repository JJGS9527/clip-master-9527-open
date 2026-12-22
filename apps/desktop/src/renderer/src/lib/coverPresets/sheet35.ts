/**
 * 封面预设 · 李多慧参考 · 美妆测评（二）六款（横版 16:9，参考「参考/剪辑风格参考/李多慧」里的 YouTube 缩略图）：
 * 01 三家店大比拼（I Bought MISS A vs DOLLAR TREE vs PRIMARK Beauty Products）：三张门头照（粉、米、蓝）拼成一条街，三块店招字，
 *    正中拿着卡的抠图人像，底下三辆装满东西的购物车（抠图）；
 * 02 美人志（KAZUHA's K-Pop Star Skin Care Routine | Vogue）：满版近景照片，左下一行白色杂志刊头大字；
 * 03 化妆包里必备好物（Must-have makeup products for 2026）：左右两张照片（灰色桌面上的化妆包 / 粉色单品特写），正中两行白色小字 + 两颗小星星；
 * 04 韩国本土爆款榜单（Trying AWARD WINNING K-beauty products!）：奶白毛毯上的平铺单品 + 左边拿粉饼的人，右上两行白字压粉色撕纸底；
 * 05 全新妆容（full face of new makeup）：灰蓝底正中的大头照，两边飘着七件抠图单品，底部白色斜体粗字；
 * 06 逛美妆店（let's go makeup + self care shopping）：美妆店货架，正中白色粗描边的抠图人像，两边七件白边抠图单品，顶上拱形白色斜体大字，右上和底部两行白色斜体小字。
 *
 * 店名、杂志名、品牌字都不写（01 的店招写「一元美妆 / 十元店 / 快时尚」，02 的刊头写「美人志」），产品上的牌子字不画。
 * 名字带「抠图」的格子换图后点「抠图」：带「人像」的按人像抠，带「产品 / 商品」的按主体抠；01 的三张门头、03 的两张照片是普通照片格。
 */
import type { Scene, Thing, ThingKind } from './art'
import { item } from './batch5'
import { icon, makeSpec, rect, text, type Board, type BoxOpt, type CoverPresetDef } from './kit'
import { WIDE, bgArt, blurF, cellArt, circ, glowAt, goods, linG, rnd, rr, shelf, who, type Part, style } from './ldh'
import type { CoverImageLayer } from '../coverDraw'

function prod(b: Board, n: number, box: BoxOpt, kind: ThingKind, c?: string, c2?: string, a?: string, o: { edge?: string; ew?: number; fill?: number } = {}): CoverImageLayer {
  return goods(b, box, [{ sky: [], things: [item(kind, c, c2, a, o.fill)] }], { n, edge: o.edge, ew: o.ew })
}

/** 一片平铺 / 堆着的化妆品（底图里的一层）：在 [x0, x1, y0, y1]（那块的比例）里摆 n 件 */
function pile(seed: number, n: number, area: [number, number, number, number], cols: string[], hr: [number, number] = [0.12, 0.22]): Scene {
  const r = rnd(seed)
  const kinds: ThingKind[] = ['lipstick', 'tube', 'pump', 'dropper', 'palette', 'compact', 'mascara', 'perfume', 'creamJar']
  const things: Thing[] = []
  for (let i = 0; i < n; i += 1)
    things.push({
      kind: kinds[Math.floor(r() * kinds.length)] ?? 'tube',
      x: area[0] + (area[1] - area[0]) * r(),
      y: area[2] + (area[3] - area[2]) * r(),
      h: hr[0] + (hr[1] - hr[0]) * r(),
      color: cols[Math.floor(r() * cols.length)],
      color2: cols[Math.floor(r() * cols.length)],
      accent: cols[Math.floor(r() * cols.length)]
    })
  return { sky: [], things }
}

// ---------------------------------------------------------------------------
// 01 三家店大比拼：傍晚的天 + 停车场，三张门头照，三块店招字，正中抠图人像（手里一张卡），底下三辆购物车（抠图）
// ---------------------------------------------------------------------------
function storeArt(wall: string, wall2: string, glass: string, awning?: string): Part[] {
  let s = linG('w', [wall, wall2]) + rr(-2, -2, 60, 60, 0, 'url(#w)')
  s += rr(3, 17, 30, 14, 0.4, glass) + rr(4, 18, 28, 12, 0.2, '#ffffff', 'opacity="0.25"')
  for (let i = 0; i < 5; i += 1) s += rr(4 + i * 5.8, 18, 0.4, 12, 0, '#e8e8ec')
  if (awning) s += rr(2, 13.5, 32, 3.2, 0.6, awning)
  s += rr(-2, 31, 60, 10, 0, '#8a8a90')
  return [s]
}

const threeStores: CoverPresetDef = {
  id: 'cv-lde01',
  name: '三家店大比拼',
  style: '三家门头 · 购物车',
  tags: ['beauty', 'vs', 'wide'],
  wide: true,
  build: (b) => {
    const cart = (n: number, box: BoxOpt, frame: string, seed: number) => {
      const h = box.h ?? box.w
      const r = rnd(seed)
      let s = ''
      for (let i = 0; i < 16; i += 1) s += rr(box.w * (0.08 + r() * 0.78), h * (0.02 + r() * 0.35), box.w * (0.05 + r() * 0.1), h * (0.2 + r() * 0.3), 0.4, ['#f2a8c8', '#8fd8e8', '#ffffff', '#b89af0', '#ffd27a', '#f06a8a', '#7ad8a8'][i % 7] ?? '#ffffff')
      s += `<path d="M${box.w * 0.04} ${h * 0.3}H${box.w * 0.96}L${box.w * 0.88} ${h * 0.98}H${box.w * 0.12}Z" fill="none" stroke="${frame}" stroke-width="0.7"/>`
      for (let i = 1; i < 8; i += 1) s += `<path d="M${box.w * (0.04 + i * 0.115)} ${h * 0.3}V${h * 0.98}" stroke="${frame}" stroke-width="0.3"/>`
      s += `<path d="M0 ${h * 0.45}H${box.w}" stroke="${frame}" stroke-width="0.3"/>`
      return goods(b, box, [s], { n, label: '购物车商品' })
    }
    return makeSpec(b, {
      bg: '#9a9aa2',
      photo: bgArt(b, [{ full: { sky: ['#f7d2b8', '#e8c8c8', '#b9c8e6', '#7a7a82', '#5a5a62'] } }]),
      layers: [
        cellArt(b, '门头照 2', { x: 31, y: 0, w: 38, h: 36 }, storeArt('#efd8c4', '#e2c2a8', '#3a4048'), {}),
        cellArt(b, '门头照 1', { x: 0, y: 4, w: 31.5, h: 33 }, storeArt('#f6a8c8', '#ee88b0', '#5a3a48', '#f2709a'), {}),
        cellArt(b, '门头照 3', { x: 68.5, y: 6, w: 31.5, h: 31 }, storeArt('#3aa8dc', '#1e88c8', '#2a3a48'), {}),
        text(b, '一元美妆', { name: '店招 1', x: 15.5, y: 13.6, size: 4.6, font: 'sans', weight: 900, color: '#ffffff', stroke: '#c84a7a', sw: 0.2 }),
        text(b, '十元店', { name: '店招 2', x: 50, y: 5.6, size: 5.6, font: 'sans', weight: 900, italic: true, color: '#18a048', stroke: '#ffffff', sw: 0.35 }),
        text(b, '快 时 尚', { name: '店招 3', x: 82.5, y: 12.8, size: 3.4, font: 'sans', weight: 400, color: '#ffffff', ls: 0.6 }),
        who(b, { x: 30, y: 2, w: 40, y2: WIDE }, { kind: 'bust', x: 0.5, y: 0.76, h: 0.72, tone: ['#e0509a', '#9ab8c8'] }),
        rect(b, { name: '银行卡', x: 40.5, y: 19.5, w: 6.5, h: 4.2, r: 0.5, fill: '#2a6ee0', fill2: '#4aa0ff', angle: 90, rot: -22, stroke: '#ffffff', sw: 0.15 }),
        cart(1, { x: 0, y: 33, w: 30, y2: WIDE }, '#f27aa8', 3),
        cart(2, { x: 28, y: 37, w: 38, y2: WIDE }, '#2ac850', 5),
        cart(3, { x: 71, y: 36, w: 29, y2: WIDE }, '#3aa8e8', 7)
      ]
    })
  }
}

// ---------------------------------------------------------------------------
// 02 美人志：满版近景照片（灰色房间、两边花纹墙板、右下一束小雏菊），左下一行白色杂志刊头大字（宋体，字距收紧）
// ---------------------------------------------------------------------------
const masthead: CoverPresetDef = {
  id: 'cv-lde02',
  name: '美人志',
  style: '杂志刊头 · 近景',
  tags: ['beauty', 'zen', 'wide'],
  wide: true,
  build: (b) =>
    makeSpec(b, {
      bg: '#6a6a6e',
      photo: bgArt(b, [
        { full: { sky: ['#77777b', '#68686c', '#505054'] } },
        rr(-3, -3, 16, 64, 0, '#d8d8d4') + rr(88, -3, 15, 64, 0, '#dcdcd8') + rr(13, -3, 2, 64, 0, '#3a3a3e') + rr(86, -3, 2, 64, 0, '#3a3a3e') +
          `${blurF('f', 0.3)}<g filter="url(#f)">${Array.from({ length: 14 }, (_, i) => circ(84 + (i % 5) * 3.2, 33 + Math.floor(i / 5) * 4 + (i % 2) * 1.5, 1.1, '#f6f2e4') + circ(84 + (i % 5) * 3.2, 33 + Math.floor(i / 5) * 4 + (i % 2) * 1.5, 0.45, '#e8c840')).join('')}</g>`,
        { sky: [], figures: [{ kind: 'bust', x: 0.5, y: 1.02, h: 1.05, tone: ['#1a1414', '#e8dcd4'] }] }
      ]),
      layers: [text(b, '美人志', { name: '刊头', x: 1.6, y: 48, pin: 'left', size: 11.4, ls: -0.4, font: 'serif', weight: 900, color: '#ffffff' })]
    })
}

// ---------------------------------------------------------------------------
// 03 化妆包里必备好物：左右两张照片（左：灰色桌面上的化妆包；右：粉色单品特写），正中两行白色小字 + 两颗小星星
// ---------------------------------------------------------------------------
const pouch: CoverPresetDef = {
  id: 'cv-lde03',
  name: '化妆包里必备好物',
  style: '左右两图 · 正中小字',
  tags: ['beauty', 'zen', 'wide'],
  wide: true,
  build: (b) => {
    const small = style({ font: 'sans', weight: 700, color: '#ffffff', ls: 0.3, shadow: 0.8, shadowColor: 'rgba(40,30,40,0.5)', sy: 0.2 })
    return makeSpec(b, {
      bg: '#8a8a8e',
      photo: bgArt(b, [{ full: { sky: ['#8a8a8e'] } }]),
      layers: [
        cellArt(b, '照片 1', { x: 0, y: 0, w: 50.2, h: WIDE }, [
          { full: { sky: ['#a8a8ac', '#8e8e92', '#6e6e72'] } },
          `<path d="M14 40C10 28 14 14 24 12C30 11 34 16 34 26L36 46C30 50 18 50 14 40Z" fill="#7a7a80"/>` + rr(18, 20, 3, 20, 1.2, '#6a4a5a', 'transform="rotate(-20 19 30)"') + rr(23, 18, 2.4, 20, 1, '#8a6a7a', 'transform="rotate(-18 24 28)"') +
            circ(5, 4, 3.5, '#d8ccd4') + circ(12, 7, 3, '#cfc2ca') + rr(1, 7, 12, 8, 1, '#e8e4e8', 'opacity="0.5"')
        ]),
        cellArt(b, '照片 2', { x: 50, y: 0, w: 50, h: WIDE }, [
          { full: { sky: ['#8a7a86', '#a08a98', '#6e5e6a'] } },
          `${blurF('g', 0.4)}<g filter="url(#g)">${circ(12, 20, 12, '#c8a8bc')}${circ(14, 44, 10, '#b898ac')}${circ(30, 12, 8, '#9a8496')}</g>` +
            rr(26, -5, 7, 70, 3.5, '#9a8898', 'transform="rotate(12 29 30)"') + rr(28, 0, 3, 50, 1.5, '#c0b0bc', 'transform="rotate(12 29 30)"') + rr(36, -2, 8, 60, 3, '#a898a6', 'transform="rotate(8 40 30)"')
        ]),
        text(b, '化妆包里', { name: '小字 1', x: 50, y: 25.4, size: 3.4, ...small }),
        text(b, '必备好物', { name: '小字 2', x: 50.8, y: 30.4, size: 3.8, ...small }),
        icon(b, 'sparkle', { name: '小星星', cx: 47.6, cy: 35.2, size: 1.6, color: '#ffffff' }),
        icon(b, 'sparkle', { name: '小星星', cx: 44.8, cy: 34, size: 0.9, color: '#ffffff' })
      ]
    })
  }
}

// ---------------------------------------------------------------------------
// 04 韩国本土爆款榜单：奶白毛毯上的平铺单品 + 左边拿粉饼的人（底图），右上两行白字压粉色撕纸底（笔刷底）
// ---------------------------------------------------------------------------
const koreaBest: CoverPresetDef = {
  id: 'cv-lde04',
  name: '韩国本土爆款榜单',
  style: '撕纸底白字 · 平铺',
  tags: ['beauty', 'warm', 'wide'],
  wide: true,
  build: (b) => {
    const torn = style({ font: 'sans', weight: 400, color: '#ffffff', bg: '#ee6a86', plate: 'brush', pad: 1.1 })
    let knit = ''
    for (let y = -3; y < 60; y += 1.4) knit += `<path d="M-3 ${y}Q25 ${y - 0.4} 50 ${y}T103 ${y}" stroke="#e6dcd0" stroke-width="0.35" fill="none"/>`
    return makeSpec(b, {
      bg: '#f2ebe2',
      photo: bgArt(b, [
        { full: { sky: ['#f5efe7', '#efe6dc'] } },
        knit,
        pile(4, 22, [0.38, 1, 0.38, 1.05], ['#f4d8cc', '#f2b8c0', '#e8706a', '#fff6e8', '#c8e4e0', '#e8c090', '#ffffff', '#2a2a2a'], [0.16, 0.3]),
        { sky: [], figures: [{ kind: 'bust', x: 0.22, y: 0.92, h: 0.92, tone: ['#1a1412', '#f4f0ea'] }] },
        { sky: [], things: [{ kind: 'compact', x: 0.37, y: 0.72, h: 0.28, color: '#e8d4c0', color2: '#c8a888', accent: '#ffffff', front: true }] }
      ]),
      layers: [
        text(b, '韩国本土', { name: '撕纸字 1', x: 47, y: 5, size: 6.4, ...torn, seed: 2 }),
        text(b, '爆款榜单', { name: '撕纸字 2', x: 63, y: 13.4, size: 6.6, ...torn, seed: 5 })
      ]
    })
  }
}

// ---------------------------------------------------------------------------
// 05 全新妆容：灰蓝底正中的大头照（底图），两边飘着七件抠图单品，底部一行白色斜体粗字
// ---------------------------------------------------------------------------
const newMakeup: CoverPresetDef = {
  id: 'cv-lde05',
  name: '全新妆容',
  style: '飘浮单品 · 斜体字',
  tags: ['beauty', 'zen', 'wide'],
  wide: true,
  build: (b) =>
    makeSpec(b, {
      bg: '#8a96a0',
      photo: bgArt(b, [
        { full: { sky: ['#9aa6ae', '#8a96a0', '#6e7a84'] } },
        glowAt('g', 50, 30, 30, 24, '#b8c4cc', 0.6, 6),
        { sky: [], figures: [{ kind: 'bust', x: 0.5, y: 1.04, h: 1.08, tone: ['#c8622a', '#f2ece6'] }] }
      ]),
      layers: [
        prod(b, 1, { x: 1.5, y: 6, w: 9, h: 38 }, 'perfume', '#f8c8d8', '#f2a8c0', '#e8e8f0'),
        prod(b, 2, { x: 10.5, y: 2, w: 12, h: 15, rot: -6 }, 'compact', '#e8b878', '#c88a48', '#3a1a1a'),
        prod(b, 3, { x: 12, y: 25, w: 5, h: 20, rot: -4 }, 'lipstick', '#b88a6a', '#8a6a4a', '#c89a7a'),
        prod(b, 4, { x: 21.5, y: 22, w: 4, h: 19, rot: 4 }, 'mascara', '#f2d4c4', '#e8c0b0', '#d08080'),
        prod(b, 5, { x: 79, y: 0.5, w: 12, h: 12 }, 'compact', '#fbe8e4', '#f4c8c0', '#ffffff'),
        prod(b, 6, { x: 75, y: 14, w: 9, h: 19 }, 'pump', '#f4e0e8', '#e8c8d4', '#d0b0bc'),
        prod(b, 7, { x: 80, y: 33, w: 8, h: 15 }, 'dropper', '#5a3418', '#3a200c', '#2a1a10'),
        text(b, '全新妆容', { name: '主标题', x: 50, y: 49, size: 5.6, font: 'sans', weight: 900, italic: true, color: '#ffffff', ls: 0.4, shadow: 1.2, shadowColor: 'rgba(30,40,50,0.5)', sy: 0.3 })
      ]
    })
}

// ---------------------------------------------------------------------------
// 06 逛美妆店：美妆店货架（底图），正中白色粗描边的抠图人像，两边七件白边抠图单品，顶上拱形白色斜体大字，右上 / 底部两行白色斜体小字
// ---------------------------------------------------------------------------
const shopping: CoverPresetDef = {
  id: 'cv-lde06',
  name: '逛美妆店大采购',
  style: '白边抠图 · 拱形字',
  tags: ['beauty', 'vlog', 'wide'],
  wide: true,
  build: (b) => {
    const ital = style({ font: 'sans', weight: 900, italic: true, color: '#ffffff', shadow: 1.2, shadowColor: 'rgba(0,0,0,0.55)', sy: 0.3 })
    const edge = { edge: '#ffffff', ew: 0.45 }
    const cols = ['#f2a8c0', '#ffffff', '#e8706a', '#c8a8e0', '#f4d8cc', '#2a2a2a']
    return makeSpec(b, {
      bg: '#3a2e30',
      photo: bgArt(b, [
        { full: { sky: ['#2a2224', '#4a3a3c', '#6a5456'] } },
        `${blurF('s', 0.5)}<g filter="url(#s)">` +
          rr(-3, 6, 40, 3, 0, '#f4f0ee') +
          shelf(2, -2, 38, [18, 26, 34, 42, 50], 4, '#f2eeec', cols) +
          rr(64, 8, 40, 3, 0, '#1a1416') +
          shelf(6, 64, 102, [20, 28, 36, 44, 52], 4, '#2a2224', cols) +
          glowAt('p', 20, 10, 14, 4, '#f2b8c8', 0.6, 2) +
          '</g>'
      ]),
      layers: [
        who(b, { x: 25, y: 7, w: 50, y2: WIDE }, { kind: 'bust', x: 0.5, y: 0.82, h: 0.88, tone: ['#141010', '#e8c8b4'] }, { edge: '#ffffff', ew: 1 }),
        prod(b, 1, { x: 3, y: 16, w: 12, h: 13 }, 'compact', '#e8b888', '#c88a5a', '#f4d8c0', edge),
        prod(b, 2, { x: 20.5, y: 16.5, w: 7, h: 16 }, 'dropper', '#f2a8b8', '#e05a7a', '#e8e8ee', edge),
        prod(b, 3, { x: 9, y: 33, w: 7, h: 20 }, 'mascara', '#8a6a5a', '#5a3a2a', '#e8d8c8', edge),
        prod(b, 4, { x: 17.5, y: 34, w: 7.5, h: 20 }, 'pump', '#1a1a1a', '#c89060', '#e8a868', edge),
        prod(b, 5, { x: 65, y: 18, w: 14, h: 18 }, 'compact', '#e8e8ee', '#d83a6a', '#c0c0c8', edge),
        prod(b, 6, { x: 81, y: 18, w: 15, y2: WIDE }, 'mascara', '#f4e8dc', '#8a5a3a', '#c89a7a', edge),
        prod(b, 7, { x: 71.5, y: 40, w: 10, h: 13 }, 'creamJar', '#f8f4f6', '#e8dce4', '#c8b8c4', edge),
        text(b, '逛美妆店大采购', { name: '主标题', x: 50, y: 7, size: 8.2, arc: 16, ls: 0.5, ...ital }),
        text(b, '+ 护肤好物', { name: '右上小字', x: 82.5, y: 16.4, size: 3, ...ital }),
        text(b, '不设预算 + 试色开箱', { name: '底部小字', x: 59.5, y: 50.6, size: 3, ...ital })
      ]
    })
  }
}

export const SHEET35: CoverPresetDef[] = [threeStores, masthead, pouch, koreaBest, newMakeup, shopping]
