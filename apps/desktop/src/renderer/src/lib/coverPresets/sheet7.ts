/**
 * 封面预设 · 第七组（参考「排版参考1/封面」Siu4L：温柔治愈九张 —— 粉色花枝、米色咖啡书本、墨绿金字、雾林小路、
 * 黑金裂纹、紫色圆像、橙色诗意、过去 / 现在、日落礁石）。
 */
import { scene } from './art'
import {
  band,
  boardPx,
  dotsD,
  full,
  crackD,
  fullPath,
  icon,
  line,
  makeSpec,
  path,
  photo,
  rect,
  slotPx,
  spot,
  text,
  veinsD,
  vineD,
  type Board,
  type BoxOpt,
  type CoverPresetDef
} from './kit'

/** 版面高度的几成（fullPath 的坐标随版面高度伸缩） */
const hy = (b: Board, k: number): number => b.H * k

// 01 粉色花枝：满版粉色（右边仰着脸闭眼的侧脸，右下、右上一簇簇樱花），左边酒红宋体两行大字 + 短线 + 小字，左下一枝线稿叶子
const letItBe: CoverPresetDef = {
  id: 'cv-g01',
  name: '允许一切发生',
  style: '粉色花枝',
  tags: ['warm'],
  ref: 151,
  build: (b) => {
    const wine = '#b23f4f'
    const pink = { colors: ['#f6c2cc', '#f2aebd', '#fbd9e0', '#f7cbd3'], core: '#d9788d' }
    return makeSpec(b, {
      bg: '#f3cfca',
      photo: scene(
        {
          sky: ['#efb9b8', '#f3c9c2', '#f7dcd2', '#f3d2c8'],
          glow: [{ x: 0.3, y: 0.3, r: 0.6, color: 'rgba(255,240,236,0.8)' }],
          branches: [
            { points: [[1.05, 0.62], [0.82, 0.74], [0.62, 0.86], [0.45, 1.02]], w: 0.008, color: '#9a6a5a' },
            { points: [[1.02, 0.04], [0.92, 0.12], [0.86, 0.2]], w: 0.005, color: '#9a6a5a' }
          ],
          blossoms: [
            { n: 14, seed: 3, x: [0.84, 1], y: [0.02, 0.22], r: [0.02, 0.032], ...pink },
            { n: 22, seed: 5, x: [0.4, 1], y: [0.64, 1], r: [0.025, 0.045], ...pink, blur: 3, opacity: 0.75 },
            { n: 26, seed: 8, x: [0.5, 1], y: [0.7, 1], r: [0.022, 0.04], ...pink, front: true }
          ],
          figures: [{ kind: 'profile', flip: true, ...spot(b, 82, 122, 86, { grow: true }), tone: ['#4a3430', '#f2d3c8'], rim: 'rgba(255,240,235,0.8)' }]
        },
        ...boardPx(b)
      ),
      layers: [
        rect(b, { name: '左侧提亮', x: 0, y: 0, w: 70, y2: 151, a2: 'b', fill: 'rgba(246,214,208,0.7)', fill2: 'rgba(246,214,208,0)', angle: 90 }),
        text(b, '允许一切\n发生', { name: '主标题', x: 7, y: 51, pin: 'left', size: 12.5, fitW: 49, font: 'serif', weight: 900, color: wine, lh: 1.45 }),
        line(b, { x1: 7.2, y1: 78.5, x2: 44, y2: 78.5, color: 'rgba(178,63,79,0.55)', sw: 0.25 }),
        text(b, '慢慢接受自己', { name: '副标题', x: 7.2, y: 90, pin: 'left', size: 5, fitW: 31, weight: 600, color: '#bf4d5c' }),
        path(b, vineD([[2, 22], [10, 14], [22, 4]], { leaves: 6, len: 5.5, seed: 4 }), {
          name: '线稿叶子',
          x: 8,
          y: 108,
          w: 24,
          h: 24,
          a: 'c',
          vb: [24, 24],
          stroke: 'rgba(178,63,79,0.5)',
          sw: 0.2,
          locked: true
        })
      ]
    })
  }
}

// 02 米色咖啡书本：满版米色墙面（右上投下来的树影），左下一杯咖啡、右下摊开的书，中间深棕宋体两行大字 + 细线 + 两行小字
const liveWell: CoverPresetDef = {
  id: 'cv-g02',
  name: '今天也要好好生活',
  style: '米色树影',
  tags: ['warm', 'zen'],
  ref: 151,
  build: (b) => {
    const ink = '#3a2a1e'
    return makeSpec(b, {
      bg: '#ece2d3',
      photo: scene(
        {
          sky: ['#efe7da', '#e9dfcf', '#e2d5c1'],
          glow: [{ x: 0.35, y: 0.45, r: 0.6, color: 'rgba(255,250,240,0.85)' }],
          foliage: [
            { n: 9, seed: 4, color: 'rgba(110,90,70,0.32)', x: [0.55, 1.1], y: [-0.05, 0.25], size: 0.42, angle: 150, blur: 9 },
            { n: 5, seed: 9, color: 'rgba(110,90,70,0.22)', x: [-0.1, 0.25], y: [-0.05, 0.1], size: 0.3, angle: 60, blur: 12 }
          ],
          ground: { y: 0.84, top: '#e3d7c4', bottom: '#d3c3aa' },
          things: [
            { kind: 'openBook', ...spot(b, 70, 153, 46, { a: 'b' }), color: '#f8f3e8', color2: '#d9ccb4' },
            { kind: 'cup', ...spot(b, 24, 136, 36, { a: 'b' }), color: '#ece6dc', color2: '#bdb2a2', accent: '#5a3418' }
          ]
        },
        ...boardPx(b)
      ),
      layers: [
        text(b, '今天也要\n好好生活', { name: '主标题', x: 50, y: 43.3, size: 12.8, fitW: 52, font: 'serif', weight: 900, color: ink, lh: 1.36 }),
        line(b, { x1: 27, y1: 66.7, x2: 73, y2: 66.7, color: 'rgba(58,42,30,0.5)', sw: 0.22 }),
        text(b, '在平凡的日子里，\n遇见自己的光', { name: '副标题', x: 50, y: 78.3, size: 4.8, fitW: 39, weight: 600, color: ink, lh: 1.65 })
      ]
    })
  }
}

// 03 墨绿金字：墨绿底，左边一株金色线稿藤叶、右下金色碎屑，顶上金皇冠，金色宋体两行大字 + 短金线，左对齐两行小字，右下半身人像
const betterMe: CoverPresetDef = {
  id: 'cv-g03',
  name: '成为更好的自己',
  style: '墨绿金字',
  tags: ['lux'],
  ref: 151,
  build: (b) => {
    const g1 = '#f4d68f'
    const g2 = '#c9963f'
    const person: BoxOpt = { x: 40, y: 58, w: 60, y2: 151, a: 'b', a2: 'b' }
    return makeSpec(b, {
      bg: '#0f3427',
      layers: [
        full(b, { name: '底色渐变', fill: '#164433', fill2: '#0a261c', angle: 20 }),
        photo(
          b,
          scene(
            { sky: [], figures: [{ kind: 'bust', x: 0.6, y: 0.78, h: 0.74, tone: ['#3a2c26', '#1d4a36'], rim: 'rgba(255,230,180,0.45)' }] },
            ...slotPx(b, person)
          ),
          { name: '人像（抠图 PNG 效果最好）', ...person, fit: 'contain' }
        ),
        path(b, vineD([[10, 98], [12, 78], [8, 58], [14, 38], [12, 18], [18, 2]], { leaves: 16, len: 8, seed: 7 }), {
          name: '金色藤叶',
          x: 0,
          y: 50,
          w: 30,
          h: 100,
          a: 'b',
          vb: [30, 100],
          stroke: 'rgba(214,170,90,0.75)',
          sw: 0.22,
          locked: true
        }),
        fullPath(b, dotsD(6, 40, [55, hy(b, 0.7), 100, b.H], 0.08, 0.35), { name: '金色碎屑', fill: '#e2b85e', opacity: 0.75 }),
        icon(b, 'crown', { name: '皇冠', cx: 46, cy: 12.5, size: 8, color: g1, color2: g2 }),
        text(b, '成为更好的\n自己', { name: '主标题', x: 46, y: 37.5, size: 12.6, fitW: 63, font: 'serif', weight: 900, color: g1, color2: g2, lh: 1.28 }),
        line(b, { x1: 30, y1: 59.5, x2: 62, y2: 59.5, color: 'rgba(230,190,110,0.8)', sw: 0.22 }),
        text(b, '自律 · 成长 · 闪光\n成为你想成为的人', { name: '副标题', x: 16, y: 74, pin: 'left', size: 5, fitW: 36, weight: 600, color: '#ead9ad', lh: 1.7 })
      ]
    })
  }
}

// 04 雾林小路：满版晨雾树林（两边树干、中间一条小路、路上往远处走的背影），左上墨绿宋体两行大字 + 细线 + 三行小字，左下线稿叶子
const makePeace: CoverPresetDef = {
  id: 'cv-g04',
  name: '与自己和解',
  style: '雾林小路',
  tags: ['warm', 'zen'],
  ref: 150,
  build: (b) => {
    const green = '#21402a'
    return makeSpec(b, {
      bg: '#c9d4bf',
      photo: scene(
        {
          sky: ['#e9eee2', '#d8e1cf', '#bccab0', '#8a9c78'],
          glow: [{ x: 0.62, y: 0.42, r: 0.55, color: 'rgba(255,255,248,0.85)' }],
          bokeh: [
            { colors: ['#9fb58c', '#b9c9a6', '#87a072'], n: 40, seed: 2, r: [0.04, 0.1], y: [-0.05, 0.3], blur: 14, opacity: 0.55 },
            { colors: ['#7f9a62', '#a9bf88', '#5f7a48'], n: 26, seed: 4, r: [0.02, 0.05], y: [0.8, 1], blur: 8, opacity: 0.6 }
          ],
          trees: [
            { n: 14, seed: 3, color: '#a7b59c', w: [0.006, 0.016], x: [0.1, 0.95], y: 0.78, blur: 6, opacity: 0.6 },
            { n: 7, seed: 6, color: '#5a6a4c', w: [0.02, 0.04], x: [0.55, 1.02], y: 0.9, blur: 2 },
            { n: 5, seed: 11, color: '#4a5a3e', w: [0.025, 0.05], x: [-0.02, 0.3], y: 0.92, blur: 1.5 }
          ],
          ground: { y: 0.8, top: '#9aa886', bottom: '#5c6b48' },
          road: { x: 0.62, w: 0.55, y: 0.8, x2: 0.66, w2: 0.04, color: '#c8b996', color2: '#e2dccb' },
          figures: [{ kind: 'stand', ...spot(b, 63.3, 141.4, 36, { grow: true }), tone: ['#3a332c', '#d8d0c0'], rim: 'rgba(255,255,245,0.5)' }]
        },
        ...boardPx(b)
      ),
      layers: [
        band(b, { y: 0, y2: 100, fill: 'rgba(236,240,230,0.72)', fill2: 'rgba(236,240,230,0)' }),
        text(b, '与自己\n和解', { name: '主标题', x: 9.3, y: 33, pin: 'left', size: 14, fitW: 42, font: 'serif', weight: 900, color: green, lh: 1.3 }),
        line(b, { x1: 9.3, y1: 57, x2: 43, y2: 57, color: 'rgba(33,64,42,0.5)', sw: 0.22 }),
        text(b, '接纳过去，\n拥抱现在，\n走向自由的自己。', { name: '副标题', x: 9.3, y: 73.8, pin: 'left', size: 4.8, fitW: 40, weight: 600, color: '#2a3a26', lh: 1.9 }),
        path(b, vineD([[2, 20], [9, 12], [20, 3]], { leaves: 6, len: 5, seed: 2 }), {
          name: '线稿叶子',
          x: 6,
          y: 122,
          w: 22,
          h: 22,
          a: 'b',
          vb: [22, 22],
          stroke: 'rgba(255,255,255,0.75)',
          sw: 0.2,
          locked: true
        })
      ]
    })
  }
}

// 05 黑金裂纹：黑色大理石 + 一道发光的金色裂纹斜着劈过，金色宋体两行大字 + 带菱形的金线 + 小字，底部三个金色线稿图标
const bottomLogic: CoverPresetDef = {
  id: 'cv-g05',
  name: '普通人逆袭的底层逻辑',
  style: '黑金裂纹',
  tags: ['lux', 'know'],
  ref: 150,
  build: (b) => {
    const g1 = '#f6d98c'
    const g2 = '#c8953a'
    const gold = '#e3b75e'
    const H = b.H
    const crack: Array<[number, number]> = [
      [104, hy(b, -0.02)],
      [90, hy(b, 0.1)],
      [86, hy(b, 0.22)],
      [70, hy(b, 0.36)],
      [58, hy(b, 0.43)],
      [40, hy(b, 0.5)],
      [26, hy(b, 0.6)],
      [12, hy(b, 0.66)],
      [-4, hy(b, 0.74)]
    ]
    const branch1: Array<[number, number]> = [[70, hy(b, 0.36)], [80, hy(b, 0.46)], [92, hy(b, 0.5)], [104, hy(b, 0.58)]]
    const branch2: Array<[number, number]> = [[40, hy(b, 0.5)], [36, hy(b, 0.62)], [28, hy(b, 0.74)], [24, hy(b, 0.86)]]
    const items = [
      { icon: 'target' as const, label: '自我认知' },
      { icon: 'barChart' as const, label: '持续行动' },
      { icon: 'cycle' as const, label: '复盘迭代' }
    ]
    return makeSpec(b, {
      bg: '#0b0a09',
      layers: [
        full(b, { name: '中心微光', fill: 'rgba(40,36,30,0.7)', fill2: 'rgba(0,0,0,0)', radial: true }),
        fullPath(b, veinsD(31, 9, H), { name: '大理石纹', stroke: 'rgba(160,160,160,0.13)', sw: 0.3 }),
        fullPath(b, crackD(crack, 5, 3) + crackD(branch1, 8, 2.5) + crackD(branch2, 12, 2.5), {
          name: '金色裂纹',
          stroke: '#e9be62',
          sw: 0.55,
          shadow: 2.4,
          shadowColor: 'rgba(255,190,80,0.9)',
          sy: 0
        }),
        fullPath(b, veinsD(17, 10, H), { name: '金色细纹', stroke: 'rgba(214,170,90,0.4)', sw: 0.15 }),
        text(b, '普通人逆袭的\n底层逻辑', { name: '主标题', x: 50, y: 31, size: 13.3, fitW: 80, font: 'serif', weight: 900, color: g1, color2: g2, lh: 1.3 }),
        line(b, { x1: 14, y1: 53.6, x2: 46.5, y2: 53.6, color: 'rgba(214,170,90,0.8)', sw: 0.2 }),
        line(b, { x1: 53.5, y1: 53.6, x2: 86, y2: 53.6, color: 'rgba(214,170,90,0.8)', sw: 0.2 }),
        icon(b, 'diamondSmall', { name: '菱形', cx: 50, cy: 53.6, size: 4.5, color: gold }),
        text(b, '看清底层逻辑，改写人生轨迹', { name: '副标题', x: 50, y: 61.6, size: 4.6, fitW: 64, weight: 700, color: '#ecd18f' }),
        line(b, { x1: 34.5, y1: 114, x2: 34.5, y2: 138, a: 'b', color: 'rgba(214,170,90,0.45)', sw: 0.18 }),
        line(b, { x1: 65.5, y1: 114, x2: 65.5, y2: 138, a: 'b', color: 'rgba(214,170,90,0.45)', sw: 0.18 }),
        ...items.flatMap((item, i) => [
          icon(b, item.icon, { name: `图标 ${i + 1}`, cx: 18.5 + i * 31.5, cy: 120.5, a: 'b', size: 9.5, color: gold }),
          text(b, item.label, { name: `图标说明 ${i + 1}`, x: 18.5 + i * 31.5, y: 134.5, a: 'b', size: 4.3, fitW: 19, weight: 700, color: '#f2e6c8' })
        ])
      ]
    })
  }
}

// 06 紫色圆像：淡紫底，上半一个细白圈的圆形人像（闭眼的侧脸），左下深紫宋体两行大字 + 细线 + 两行小字和线稿爱心，右下淡淡的线稿花草
const beLoved: CoverPresetDef = {
  id: 'cv-g06',
  name: '你值得被温柔以待',
  style: '紫色圆像',
  tags: ['warm'],
  ref: 150,
  build: (b) => {
    const ink = '#47335f'
    const circle: BoxOpt = { x: 8, y: 4, w: 88 }
    return makeSpec(b, {
      bg: '#ddd3e6',
      layers: [
        full(b, { name: '底色渐变', fill: '#e6deee', fill2: '#cbbddb', angle: 10 }),
        photo(
          b,
          scene(
            {
              sky: ['#e2d9ea', '#d6cae2', '#c8b8d8'],
              glow: [{ x: 0.35, y: 0.3, r: 0.5, color: 'rgba(255,255,255,0.8)' }],
              figures: [{ kind: 'profile', flip: true, x: 0.56, y: 1.02, h: 0.9, tone: ['#3a2c3c', '#cbbad8'], rim: 'rgba(255,255,255,0.7)' }]
            },
            ...slotPx(b, circle)
          ),
          { name: '人像（圆形）', ...circle, circle: true, stroke: 'rgba(255,255,255,0.9)', sw: 0.35 }
        ),
        path(b, vineD([[34, 50], [28, 34], [30, 18], [22, 2]], { leaves: 9, len: 6, seed: 3 }), {
          name: '线稿花草',
          x: 62,
          y: 100,
          w: 38,
          h: 50,
          a: 'b',
          vb: [38, 50],
          stroke: 'rgba(110,90,140,0.4)',
          sw: 0.2,
          locked: true
        }),
        text(b, '你值得\n被温柔以待', { name: '主标题', x: 7.2, y: 95, a: 'b', pin: 'left', size: 11.8, fitW: 59, font: 'serif', weight: 900, color: ink, lh: 1.42 }),
        line(b, { x1: 7.2, y1: 112.7, x2: 47, y2: 112.7, a: 'b', color: 'rgba(71,51,95,0.5)', sw: 0.22 }),
        text(b, '给心灵一个拥抱，\n世界也会温柔回应你。', { name: '副标题', x: 7.2, y: 127.5, a: 'b', pin: 'left', size: 4.5, fitW: 45, weight: 600, color: '#584670', lh: 1.75 }),
        icon(b, 'heartLine', { name: '爱心', cx: 66, cy: 133, a: 'b', size: 6, color: '#6a5888', sw: 0.35, rot: -10 })
      ]
    })
  }
}

// 07 橙色诗意：满版蜜桃橙（右边仰头大笑的侧脸，左下、右上一簇簇桃花），左上深棕宋体两行大字 + 细线 + 两行小字，线稿太阳
const poemDays: CoverPresetDef = {
  id: 'cv-g07',
  name: '把日子过成诗',
  style: '蜜桃橙花',
  tags: ['warm'],
  ref: 148,
  build: (b) => {
    const brown = '#3c2312'
    const peach = { colors: ['#f6a98a', '#f39275', '#fbc3a6', '#f7b393'], core: '#d9674a' }
    return makeSpec(b, {
      bg: '#f4b88c',
      photo: scene(
        {
          sky: ['#f19a6c', '#f4b083', '#f8c99e', '#f6c094'],
          glow: [{ x: 0.3, y: 0.32, r: 0.6, color: 'rgba(255,236,214,0.75)' }],
          blossoms: [
            { n: 12, seed: 4, x: [0.82, 1], y: [0, 0.16], r: [0.02, 0.032], ...peach, blur: 2 },
            { n: 24, seed: 6, x: [0, 0.5], y: [0.74, 1], r: [0.024, 0.042], ...peach, blur: 3, opacity: 0.75 },
            { n: 22, seed: 9, x: [0, 0.42], y: [0.8, 1], r: [0.022, 0.04], ...peach, front: true }
          ],
          figures: [{ kind: 'profile', flip: true, ...spot(b, 80, 124, 84, { grow: true }), tone: ['#4a2c22', '#f6dcc8'], rim: 'rgba(255,240,220,0.8)' }]
        },
        ...boardPx(b)
      ),
      layers: [
        rect(b, { name: '左侧提亮', x: 0, y: 0, w: 66, y2: 100, fill: 'rgba(248,200,160,0.6)', fill2: 'rgba(248,200,160,0)', angle: 90 }),
        text(b, '把日子\n过成诗', { name: '主标题', x: 7.2, y: 33, pin: 'left', size: 13.5, fitW: 40.5, font: 'serif', weight: 900, color: brown, lh: 1.38 }),
        line(b, { x1: 7.2, y1: 57.4, x2: 34, y2: 57.4, color: 'rgba(60,35,18,0.5)', sw: 0.22 }),
        text(b, '用心生活，\n让每一天都闪闪发光。', { name: '副标题', x: 7.2, y: 71, pin: 'left', size: 4.8, fitW: 46, weight: 600, color: '#46291a', lh: 1.75 }),
        icon(b, 'sun', { name: '太阳', cx: 26, cy: 91, a: 'c', size: 9, color: '#5a3a20', sw: 0.35 })
      ]
    })
  }
}

// 08 过去 / 现在：左边一张黑白（窗边坐着的人、绿植），右边一张淡绿（户外背包的背影），顶上两个小标题 + 三个词、中间蝴蝶，底部提亮写两行字
const pastNow: CoverPresetDef = {
  id: 'cv-g08',
  name: '过去的自己 现在的自己',
  style: '黑白 / 淡绿对比',
  tags: ['vs'],
  ref: 148,
  build: (b) => {
    const left: BoxOpt = { x: 0, y: 0, w: 49.7, y2: 148, a2: 'b' }
    const right: BoxOpt = { x: 50.3, y: 0, w: 49.7, y2: 148, a2: 'b' }
    const ink = '#2a2a28'
    return makeSpec(b, {
      bg: '#e8e6e0',
      layers: [
        photo(
          b,
          scene(
            {
              sky: ['#e6ecdc', '#cfdcc0', '#a9bd92'],
              glow: [{ x: 0.5, y: 0.35, r: 0.6, color: 'rgba(255,255,245,0.85)' }],
              bokeh: { colors: ['#8fae72', '#b9cf9c', '#6f8f58'], n: 22, seed: 7, r: [0.04, 0.09], y: [0.3, 0.8], blur: 10, opacity: 0.55 },
              ground: { y: 0.78, top: '#b9c4a0', bottom: '#8e9c74' },
              figures: [{ kind: 'stand', x: 0.5, y: 0.82, h: 0.48, tone: ['#3a342c', '#e4dccb'], rim: 'rgba(255,255,255,0.6)' }]
            },
            ...slotPx(b, right)
          ),
          { name: '现在（右边照片）', ...right }
        ),
        photo(
          b,
          scene(
            {
              sky: ['#d6d6d2', '#c2c2bc', '#8e8e88'],
              rays: { color: 'rgba(255,255,255,0.45)', n: 3, seed: 3, angle: 24 },
              ground: { y: 0.76, top: '#9a9a94', bottom: '#6a6a66' },
              things: [{ kind: 'plant', x: 0.2, y: 0.76, h: 0.17, color: '#d0d0cc', color2: '#a0a09a' }],
              figures: [{ kind: 'sitBack', x: 0.62, y: 0.8, h: 0.36, tone: ['#3a3a38', '#8a8a84'], rim: 'rgba(255,255,255,0.5)' }]
            },
            ...slotPx(b, left)
          ),
          { name: '过去（左边照片）', ...left }
        ),
        rect(b, { name: '黑白（左）', ...left, fill: '#808080', blend: 'saturation' }),
        rect(b, { name: '分隔线', x: 49.7, y: 0, w: 0.6, y2: 148, a2: 'b', fill: 'rgba(255,255,255,0.85)' }),
        band(b, { y: 0, y2: 44, fill: 'rgba(245,244,240,0.88)', fill2: 'rgba(245,244,240,0)' }),
        band(b, { y: 104, y2: 148, a: 'b', fill: 'rgba(245,244,240,0)', fill2: 'rgba(245,244,240,0.92)' }),
        text(b, '过去的自己', { name: '左标题', x: 24.5, y: 20.3, size: 7.6, fitW: 38, font: 'serif', weight: 900, color: ink }),
        text(b, '现在的自己', { name: '右标题', x: 75.5, y: 20.3, size: 7.6, fitW: 38, font: 'serif', weight: 900, color: ink }),
        text(b, '否定  焦虑  停滞不前', { name: '左说明', x: 24.5, y: 31.6, size: 3.3, fitW: 35, weight: 600, color: '#4a4a46' }),
        text(b, '接纳  成长  向前而行', { name: '右说明', x: 75.5, y: 31.6, size: 3.3, fitW: 35, weight: 600, color: '#3a4a34' }),
        icon(b, 'butterfly', { name: '蝴蝶', cx: 50, cy: 44.3, size: 8, color: '#3a3a36', rot: -12 }),
        line(b, { x1: 12, y1: 115, x2: 88, y2: 115, a: 'b', color: 'rgba(42,42,40,0.4)', sw: 0.2 }),
        text(b, '时光会变，初心不变\n更好的自己，始终在路上。', { name: '底部文字', x: 50, y: 129.4, a: 'b', size: 4.6, fitW: 54, weight: 700, color: ink, lh: 1.75 })
      ]
    })
  }
}

// 09 日落礁石：满版海边日落（太阳贴着海面、右下礁石上坐着的背影），左上深棕宋体两行大字 + 细线 + 三行小字，一颗线稿星芒
const futureMe: CoverPresetDef = {
  id: 'cv-g09',
  name: '写给未来的自己',
  style: '日落礁石',
  tags: ['story', 'warm'],
  ref: 148,
  build: (b) => {
    const brown = '#38220f'
    return makeSpec(b, {
      bg: '#f2c595',
      photo: scene(
        {
          sky: ['#eebf92', '#f5d3a8', '#f8dcb4', '#f3b77e'],
          clouds: { color: '#fbe6c8', y: 0.2, n: 9, seed: 4, opacity: 0.55, spread: 0.2 },
          glow: [{ x: 0.58, y: 0.8, r: 0.55, sy: 0.45, color: 'rgba(255,220,160,0.9)' }],
          sun: { x: 0.58, y: 0.8, r: 0.035, color: '#fff2d6', halo: 'rgba(255,214,150,0.5)' },
          water: { y: 0.81, top: '#e6a874', bottom: '#8a5a44', shine: 'rgba(255,236,200,0.9)', sunX: 0.58 },
          hills: [{ x: 0.86, y: 0.76, w: 0.26, color: '#3a2620', color2: '#1c120e', seed: 6, drop: 0.5 }],
          figures: [{ kind: 'sitBack', ...spot(b, 82, 113, 27, { a: 'c' }), silhouette: '#22160f', rim: 'rgba(255,214,160,0.5)' }]
        },
        ...boardPx(b)
      ),
      layers: [
        text(b, '写给\n未来的自己', { name: '主标题', x: 7.2, y: 30.4, pin: 'left', size: 12, fitW: 59, font: 'serif', weight: 900, color: brown, lh: 1.5 }),
        line(b, { x1: 7.2, y1: 55.3, x2: 37, y2: 55.3, color: 'rgba(56,34,15,0.5)', sw: 0.22 }),
        text(b, '愿你历经风雨，\n依然心怀梦想，\n成为自己想成为的人。', { name: '副标题', x: 7.2, y: 73.4, pin: 'left', size: 4.8, fitW: 50, weight: 600, color: brown, lh: 1.85 }),
        icon(b, 'sparkleLine', { name: '星芒', cx: 13.5, cy: 98.5, a: 'c', size: 6, color: '#5a3a20', sw: 0.3 })
      ]
    })
  }
}

export const SHEET7: CoverPresetDef[] = [letItBe, liveWell, betterMe, makePeace, bottomLogic, beLoved, poemDays, pastNow, futureMe]
