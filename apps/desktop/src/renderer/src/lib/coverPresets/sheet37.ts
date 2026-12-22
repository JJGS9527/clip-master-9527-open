/**
 * 封面预设 · 李多慧参考 · 独居生活 Vlog 六款（横版 16:9，参考「参考/剪辑风格参考/李多慧」里的 YouTube 缩略图）：
 * 01 一个人也很好（Being Alone in My 30s | New Hair & a Day in Seoul）：拿手机自拍的人，头两边各一组白色粗字，底部两行白色等宽小字；
 * 02 一个人生活 · 拍摄篇（Living Alone in the Philippines | how to vlog as a shy person）：拿相机的人，正中白色宋体大字 + 斜体副标题，三句斜体小字，右上小标注 + 弧线箭头；
 * 03 一个人生活 · 厨房篇（Living Alone in the Philippines | kitchen reset）：厨房里够橱柜的背影，正中宋体大字 + 斜体副标题，左右两句斜体小字；
 * 04 一个人生活 · 灵感篇（vlog inspo for shy vloggers）：挂着相机的人，正中宋体大字 + 斜体副标题，两句斜体小字，右下一对黄色小星星；
 * 05 一个人拍曼谷日记（living ALONE in Bangkok | how i film）：窗边床上的抠图人像压住超大白色粗圆字，上面一行细字；
 * 06 把房子变成家（making a home）：木椅、挂画、蓝墙书架和背影，左中两行奶黄宋体字。
 *
 * 英文标题、手写小字都换成中文；相机型号这类品牌字不写（02 的小标注写「随身小相机」）。05 的人是抠图格（大字压在人身后），其余的人画在底图里。
 */
import { makeSpec, text, icon, type CoverPresetDef, type TextOpt } from './kit'
import { WIDE, bgArt, blurF, circ, curveArrow, glowAt, rnd, rr, shelf, who, style } from './ldh'

/** 宋体大字（独居系列共用）：白色、细一点的投影 */
const TITLE = style({ font: 'serif', weight: 600, color: '#ffffff', shadow: 1.4, shadowColor: 'rgba(0,0,0,0.45)', sy: 0.3 })
/** 斜体白色小字 */
const ITAL = style({ font: 'sans', weight: 700, italic: true, color: '#ffffff', shadow: 1, shadowColor: 'rgba(0,0,0,0.5)', sy: 0.25 })

// ---------------------------------------------------------------------------
// 01 一个人也很好：红砖墙 + 爬山虎前拿手机自拍的人（底图），头两边各一组白色粗字，底部两行白色等宽小字
// ---------------------------------------------------------------------------
const aloneOkay: CoverPresetDef = {
  id: 'cv-ldg01',
  name: '一个人也很好',
  style: '头两边分字 · 等宽小字',
  tags: ['daily', 'vlog', 'warm', 'wide'],
  wide: true,
  build: (b) => {
    const r = rnd(11)
    let bricks = ''
    for (let y = 0; y < 30; y += 2.2) for (let x = (y / 2.2) % 2 ? -2 : 0; x < 50; x += 4.6) bricks += rr(x, y, 4.3, 1.9, 0.1, ['#8a4a3a', '#9a5a46', '#7a3e30'][Math.floor(r() * 3)] ?? '#8a4a3a')
    return makeSpec(b, {
      bg: '#4a5a3a',
      photo: bgArt(b, [
        { full: { sky: ['#6a7a5a', '#4a5a3a', '#3a3a34'] } },
        `${blurF('w', 0.4)}<g filter="url(#w)">${bricks}${rr(-3, 12, 14, 14, 0.5, '#e8e4dc')}${glowAt('l', 75, 25, 22, 22, '#6a9a4a', 0.9, 4)}${glowAt('l2', 90, 8, 12, 10, '#8aba5a', 0.8, 3)}</g>`,
        { sky: [], figures: [{ kind: 'bust', x: 0.42, y: 0.95, h: 0.95, tone: ['#2a2220', '#e8e4dc'] }] },
        rr(50, 8, 14, 12, 2, '#e8e2d4') + circ(54, 11.5, 1.6, '#2a2a2a') + circ(54, 16, 1.6, '#2a2a2a') + circ(59.5, 14, 3, '#d8d0b8')
      ]),
      layers: [
        text(b, '一个人', { name: '左边粗字', x: 19, y: 24.4, size: 6.6, ...ITAL, weight: 900, italic: false }),
        text(b, '也很好', { name: '右边粗字', x: 71, y: 24.4, size: 6.6, ...ITAL, weight: 900, italic: false }),
        text(b, '在城市角落的一次小小重启', { name: '小字 1', x: 49, y: 44.6, size: 1.9, ls: 0.3, font: 'sans', weight: 700, color: '#ffffff', shadow: 0.6, shadowColor: 'rgba(0,0,0,0.6)' }),
        text(b, '新发型、新眼镜，和慢悠悠的一天', { name: '小字 2', x: 49, y: 48.6, size: 1.8, ls: 0.3, font: 'sans', weight: 400, color: '#ffffff', shadow: 0.6, shadowColor: 'rgba(0,0,0,0.6)' })
      ]
    })
  }
}

// ---------------------------------------------------------------------------
// 02 一个人生活 · 拍摄篇：拿小相机的人（底图：洞洞板、百叶窗光、书桌），正中宋体大字 + 斜体副标题，三句斜体小字，右上小标注 + 弧线箭头
// ---------------------------------------------------------------------------
const shyVlog: CoverPresetDef = {
  id: 'cv-ldg02',
  name: '一个人生活 · 拍摄篇',
  style: '宋体大字 · 斜体小字',
  tags: ['daily', 'vlog', 'wide'],
  wide: true,
  build: (b) => {
    let slats = ''
    for (let i = 0; i < 10; i += 1) slats += rr(60, 4 + i * 3, 42, 1.6, 0, '#f2d8b0', 'opacity="0.5"')
    let holes = ''
    for (let i = 0; i < 6; i += 1) for (let j = 0; j < 8; j += 1) holes += circ(2 + j * 2.4, 2 + i * 2.4, 0.3, '#8a8478')
    return makeSpec(b, {
      bg: '#7a7268',
      photo: bgArt(b, [
        { full: { sky: ['#8a8278', '#7a7268', '#5a544c'] } },
        rr(-3, -3, 25, 22, 0, '#d8d2c4') + holes + slats + rr(-3, 38, 106, 22, 0, '#eeeae4') + rr(4, 28, 12, 10, 2, '#2a2626'),
        { sky: [], figures: [{ kind: 'bust', x: 0.5, y: 1.2, h: 1.5, tone: ['#6a2a30', '#7a8aa0'] }] },
        rr(49, 9, 11, 7.6, 1.4, '#f4f2ee') + rr(50.6, 10.2, 7.6, 5.2, 0.6, '#5a8ab0')
      ]),
      layers: [
        text(b, '一个人生活', { name: '主标题', x: 49, y: 24.2, size: 9.2, ...TITLE }),
        text(b, '社恐也能拍 vlog', { name: '副标题', x: 51.5, y: 33.6, size: 3, ...ITAL }),
        text(b, '你好 2026', { name: '小字 1', x: 14.5, y: 38.8, size: 2.2, ...ITAL }),
        text(b, '开拍就对了', { name: '小字 2', x: 81.5, y: 37.2, size: 2.2, ...ITAL }),
        text(b, '不露脸 vlog？', { name: '小字 3', x: 46.5, y: 46, size: 2.2, ...ITAL }),
        text(b, '随身小相机', { name: '小标注', x: 61, y: 6.8, size: 1.3, font: 'marker', weight: 400, color: '#ffffff' }),
        curveArrow(b, [66.6, 6.4], [69, 7.4], [67.4, 9.6], { name: '标注箭头', color: '#ffffff', sw: 0.18, head: 0.8 })
      ]
    })
  }
}

// ---------------------------------------------------------------------------
// 03 一个人生活 · 厨房篇：白橱柜、餐盘架、大理石台面和够橱柜的背影（底图），正中宋体大字 + 斜体副标题，左右两句斜体小字
// ---------------------------------------------------------------------------
const kitchen: CoverPresetDef = {
  id: 'cv-ldg03',
  name: '一个人生活 · 厨房篇',
  style: '宋体大字 · 斜体小字',
  tags: ['daily', 'vlog', 'wide'],
  wide: true,
  build: (b) => {
    let plates = ''
    for (let i = 0; i < 7; i += 1) plates += rr(0, 4 + i * 0.9, 22, 0.6, 0.3, '#f4f4f2', 'stroke="#d8d8d4" stroke-width="0.1"')
    return makeSpec(b, {
      bg: '#b8b4ae',
      photo: bgArt(b, [
        { full: { sky: ['#d8d6d2', '#c4c0ba', '#8a8680'] } },
        rr(-3, 10, 50, 3, 0, '#f4f2ee') + plates + rr(34, -3, 46, 18, 0, '#f2f0ec') + rr(46, 6, 24, 10, 0, '#e2ded6') +
          rr(-3, 33, 106, 30, 0, '#8a8682') + rr(86, -3, 17, 50, 0, '#f4f6f8') + rr(90, -3, 1, 50, 0, '#d0d4d8') + rr(96, -3, 1, 50, 0, '#d0d4d8') +
          circ(24, 13, 3, '#4a6a3a') + circ(27, 11, 2.4, '#5a7a4a'),
        { sky: [], figures: [{ kind: 'sitBack', x: 0.5, y: 1.1, h: 0.75, tone: ['#2a2220', '#f4f2ee'] }] }
      ]),
      layers: [
        text(b, '一个人生活', { name: '主标题', x: 50, y: 25.4, size: 9.2, ...TITLE }),
        text(b, '整理厨房 · 吃什么 · 高效的一天', { name: '副标题', x: 50, y: 33.6, size: 2.6, ...ITAL }),
        text(b, '独居没那么难', { name: '小字 1', x: 15.5, y: 38.6, size: 2.2, ...ITAL }),
        text(b, '相信自己的节奏', { name: '小字 2', x: 77.5, y: 36.8, size: 2.2, ...ITAL })
      ]
    })
  }
}

// ---------------------------------------------------------------------------
// 04 一个人生活 · 灵感篇：卧室里脖子挂着相机的人（底图），正中宋体大字 + 斜体副标题，两句斜体小字，右下一对黄色小星星
// ---------------------------------------------------------------------------
const inspo: CoverPresetDef = {
  id: 'cv-ldg04',
  name: '一个人生活 · 灵感篇',
  style: '宋体大字 · 斜体小字',
  tags: ['daily', 'vlog', 'wide'],
  wide: true,
  build: (b) =>
    makeSpec(b, {
      bg: '#c8c4be',
      photo: bgArt(b, [
        { full: { sky: ['#e4e2de', '#d0ccc6', '#a8a49e'] } },
        rr(10, 4, 18, 16, 0, '#f6f6f4') + rr(18.6, 4, 0.6, 16, 0, '#d8d8d4') + rr(10, 11.6, 18, 0.6, 0, '#d8d8d4') + rr(-3, 32, 30, 28, 2, '#6a6a72') +
          rr(76, 20, 27, 12, 0, '#f4f4f2') + rr(80, 32, 23, 2, 0, '#d8d8d4') + circ(88, 16, 3, '#f2c4d0') + circ(93, 12, 2, '#6a9a5a'),
        { sky: [], figures: [{ kind: 'bust', x: 0.5, y: 1.25, h: 1.5, tone: ['#2a2220', '#9a9aa2'] }] },
        rr(46, 12, 5, 4, 1, '#1a1a1a') + rr(47.6, 16, 1.8, 14, 0.6, '#f4f2ee')
      ]),
      layers: [
        text(b, '一个人生活', { name: '主标题', x: 49.5, y: 23.4, size: 9.2, ...TITLE }),
        text(b, '给社恐博主的拍摄灵感', { name: '副标题', x: 51.5, y: 30.6, size: 2.8, ...ITAL }),
        text(b, '一个人怎么拍？', { name: '小字 1', x: 41.5, y: 40.8, size: 2.3, ...ITAL }),
        text(b, '拿起就拍，不折腾', { name: '小字 2', x: 61.5, y: 49, size: 2, ...ITAL }),
        icon(b, 'sparkle', { name: '小星星', cx: 88.6, cy: 44, size: 3.4, color: '#f6d860' }),
        icon(b, 'sparkle', { name: '小星星', cx: 91.6, cy: 41.6, size: 1.8, color: '#f6d860' })
      ]
    })
}

// ---------------------------------------------------------------------------
// 05 一个人拍曼谷日记：窗边的床（底图），抠图人像压住超大白色粗圆字，上面一行细字
// ---------------------------------------------------------------------------
const bangkok: CoverPresetDef = {
  id: 'cv-ldg05',
  name: '一个人拍曼谷日记',
  style: '超大粗圆字压人',
  tags: ['travel', 'vlog', 'wide'],
  wide: true,
  build: (b) => {
    let rails = ''
    for (let i = 0; i < 14; i += 1) rails += rr(12 + i * 5.6, 4, 0.7, 30, 0, '#3a3a3c')
    return makeSpec(b, {
      bg: '#d8d6d4',
      photo: bgArt(b, [
        { full: { sky: ['#e8e8ea', '#d4d2d0', '#b8b4b0'] } },
        rr(10, -3, 82, 38, 0, '#dfe4e8') + rails + rr(10, 22, 82, 1, 0, '#3a3a3c') + rr(-3, -3, 13, 64, 0, '#e8e2da') + rr(92, -3, 11, 64, 0, '#f2f0ee') +
          rr(20, 34, 62, 26, 4, '#f6f4f2') + rr(26, 30, 50, 8, 3, '#ffffff') + circ(56, 46, 3, '#f27aa8') + circ(53, 43, 2, '#7ad0f0') + circ(59, 43, 2, '#f6d860')
      ]),
      layers: [
        text(b, '一个人拍', { name: '细字', x: 31, y: 17, size: 3.4, font: 'sans', weight: 500, color: '#ffffff', shadow: 1, shadowColor: 'rgba(0,0,0,0.6)' }),
        text(b, '曼谷日记', { name: '超大字', x: 50.5, y: 29, size: 20, fitW: 86, font: 'douyin', weight: 700, color: '#ffffff', shadow: 1.6, shadowColor: 'rgba(0,0,0,0.3)', sy: 0.4 }),
        who(b, { x: 33, y: 13, w: 32, y2: WIDE }, { kind: 'bust', x: 0.5, y: 0.6, h: 0.56, tone: ['#161212', '#f2e090'] })
      ]
    })
  }
}

// ---------------------------------------------------------------------------
// 06 把房子变成家：木地板、花布面木椅、挂画、蓝墙书架和背影（底图），左中两行奶黄宋体字
// ---------------------------------------------------------------------------
const makingHome: CoverPresetDef = {
  id: 'cv-ldg06',
  name: '把房子变成家',
  style: '复古宋体 · 家居',
  tags: ['daily', 'warm', 'wide'],
  wide: true,
  build: (b) => {
    const cream = style({ font: 'serif', weight: 600, color: '#f6eaa8', color2: '#e8d070', shadow: 1, shadowColor: 'rgba(60,30,10,0.55)', sy: 0.3, pin: 'left' })
    return makeSpec(b, {
      bg: '#8a5a32',
      photo: bgArt(b, [
        { full: { sky: ['#a86a3a', '#8a5a32', '#6a4024'] } },
        rr(42, -3, 61, 64, 0, '#3e6a9a') + rr(42, -3, 2, 64, 0, '#6a4a30') + rr(44, 2, 16, 24, 0.3, '#e8c84a') + circ(52, 12, 5, '#3a6a3a') + circ(52, 10, 3, '#e8b090') +
          shelf(5, 60, 100, [26, 38, 50], 9, '#b87a48', ['#f2f0ea', '#3a3a3a', '#c84a3a', '#e8c070', '#2a5a8a', '#6a8a5a']) + rr(80, 5, 22, 1, 0, '#b87a48') +
          rr(10, 24, 22, 8, 2, '#c8503a') + rr(12, 2, 3, 30, 1, '#8a4a28') + rr(26, 2, 3, 30, 1, '#8a4a28') + rr(12, 2, 17, 3, 1, '#8a4a28') + rr(12, 32, 2, 24, 0, '#6a3a20') + rr(28, 32, 2, 24, 0, '#6a3a20'),
        { sky: [], figures: [{ kind: 'sitBack', x: 0.76, y: 1.12, h: 1.05, tone: ['#e8b060', '#f4f2ee'] }] }
      ]),
      layers: [
        text(b, '把房子', { name: '第一行', x: 22.4, y: 22.6, size: 5.6, ls: 0.4, ...cream } as TextOpt),
        text(b, '变成家', { name: '第二行', x: 22.4, y: 29.4, size: 5.6, ls: 0.4, ...cream } as TextOpt)
      ]
    })
  }
}

export const SHEET37: CoverPresetDef[] = [aloneOkay, shyVlog, kitchen, inspo, bangkok, makingHome]
