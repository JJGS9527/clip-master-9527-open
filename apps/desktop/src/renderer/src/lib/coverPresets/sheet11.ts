/**
 * 封面预设 · 第十一组（参考「排版参考1/封面」AhLVu：成长语录九张 —— 四角大字、奶油咖啡、竖排金字、水彩花框、
 * 黑金 7 个习惯、金色椭圆像框、炫彩毛笔、从前 / 如今、远山十年）。
 * 参考里「复盘」重复了一次，这里去掉重复的那个。
 */
import { scene } from './art'
import {
  band,
  boardPx,
  ellipse,
  full,
  fullPath,
  icon,
  line,
  makeSpec,
  path,
  photo,
  rect,
  shardsD,
  slotPx,
  spot,
  streaksD,
  text,
  textEnd,
  type BoxOpt,
  type CoverPresetDef,
  type TextOpt
} from './kit'

// 01 四角大字：黑底，正中低头的半身像，四个角各压一段白色宋体大字（痛过 / 才懂 / 成长 / 了）
const painGrow: CoverPresetDef = {
  id: 'cv-k01',
  name: '痛过 才懂 成长了',
  style: '四角大字',
  tags: ['dark'],
  ref: 155,
  build: (b) => {
    const big = { size: 17, fitW: 34, font: 'serif', weight: 900, color: '#ffffff', shadow: 1.4, shadowColor: 'rgba(0,0,0,0.7)' }
    return makeSpec(b, {
      bg: '#080808',
      photo: scene(
        {
          sky: ['#1a1a1a', '#121212', '#080808'],
          glow: [{ x: 0.45, y: 0.4, r: 0.45, color: 'rgba(170,170,170,0.22)' }],
          figures: [{ kind: 'bust', ...spot(b, 50, 72, 104, { k: 0.38, grow: true }), tone: ['#4a4646', '#0c0c0c'], rim: 'rgba(230,230,230,0.4)' }],
          vignette: 0.5
        },
        ...boardPx(b)
      ),
      layers: [
        band(b, { y: 0, y2: 34, fill: 'rgba(8,8,8,0.75)', fill2: 'rgba(8,8,8,0)' }),
        band(b, { y: 110, y2: 155, a: 'b', fill: 'rgba(8,8,8,0)', fill2: 'rgba(8,8,8,0.8)' }),
        text(b, '痛过', { name: '左上', x: 4.4, y: 18.9, pin: 'left', ...big }),
        text(b, '才懂', { name: '右上', x: 95.6, y: 18.9, pin: 'right', ...big }),
        text(b, '成长', { name: '左下', x: 4.4, y: 136, a: 'b', pin: 'left', ...big }),
        text(b, '了', { name: '右下', x: 95.6, y: 136, a: 'b', pin: 'right', ...big, fitW: 17 })
      ]
    })
  }
}

// 02 奶油咖啡：奶油底，深棕宋体大字、一行小字、带小芽的分隔线，中间一杯咖啡（旁边一枝绿叶），底部左右两段小字
const slowDown: CoverPresetDef = {
  id: 'cv-k02',
  name: '慢下来',
  style: '奶油咖啡',
  tags: ['warm', 'zen'],
  ref: 155,
  build: (b) => {
    const ink = '#3a2216'
    return makeSpec(b, {
      bg: '#f3ece0',
      photo: scene(
        {
          sky: ['#f5efe5', '#f1e8da', '#e8dccb'],
          glow: [{ x: 0.55, y: 0.6, r: 0.5, color: 'rgba(255,252,246,0.9)' }],
          foliage: [
            { n: 2, seed: 3, color: '#5e7c4c', x: [0.02, 0.12], y: [0.56, 0.62], size: 0.3, angle: -40, blur: 0.6 },
            { n: 3, seed: 8, color: 'rgba(110,90,70,0.2)', x: [0.55, 1], y: [0.68, 0.78], size: 0.3, angle: 170, blur: 8 }
          ],
          ground: { y: 0.74, top: '#efe6d8', bottom: '#e2d6c4' },
          things: [{ kind: 'cup', ...spot(b, 54, 128, 50, { a: 'b' }), color: '#f2ede6', color2: '#c8bfb0', accent: '#a06a40' }]
        },
        ...boardPx(b)
      ),
      layers: [
        text(b, '慢下来', { name: '主标题', x: 50, y: 25.4, size: 23, fitW: 70, font: 'serif', weight: 900, color: ink }),
        text(b, '让生活，回到自己的节奏', { name: '副标题', x: 50, y: 45.2, size: 4.6, fitW: 50, weight: 600, color: ink }),
        line(b, { x1: 30, y1: 56, x2: 46, y2: 56, color: 'rgba(58,34,22,0.5)', sw: 0.2 }),
        line(b, { x1: 54, y1: 56, x2: 70, y2: 56, color: 'rgba(58,34,22,0.5)', sw: 0.2 }),
        icon(b, 'sprout', { name: '小芽', cx: 50, cy: 55.6, size: 4, color: '#6a4a30' }),
        text(b, 'SLOW DOWN  生活从容', { name: '底部文字（左）', x: 7.9, y: 146, a: 'b', pin: 'left', size: 3, fitW: 33, weight: 700, color: ink }),
        line(b, { x1: 58, y1: 146, x2: 66, y2: 146, a: 'b', color: 'rgba(58,34,22,0.6)', sw: 0.18 }),
        text(b, '一切刚刚好', { name: '底部文字（右）', x: 92, y: 146, a: 'b', pin: 'right', size: 3, fitW: 17, weight: 700, color: ink })
      ]
    })
  }
}

// 03 竖排金字：黑底几道金色斜光，右边侧身人像，左边竖排金色宋体大字 + 往下的细箭头，右下两列竖排金色小字
const rewriteFate: CoverPresetDef = {
  id: 'cv-k03',
  name: '改写命运',
  style: '竖排金字',
  tags: ['lux', 'fire'],
  ref: 155,
  build: (b) => {
    const g1 = '#f4d68c'
    const g2 = '#c8953a'
    const col = { y: 133, a: 'b' as const, size: 3.6, weight: 700, color: '#e3b75e', lh: 1.18 }
    return makeSpec(b, {
      bg: '#070605',
      photo: scene(
        {
          sky: ['#141210', '#0c0b0a', '#060505'],
          glow: [{ x: 0.7, y: 0.3, r: 0.45, color: 'rgba(210,160,80,0.25)' }],
          figures: [{ kind: 'bustMale', ...spot(b, 66, 38, 92, { k: 0.38, grow: true }), tone: ['#3a342c', '#0a0908'], rim: 'rgba(255,220,150,0.5)' }],
          vignette: 0.4
        },
        ...boardPx(b)
      ),
      layers: [
        fullPath(b, streaksD(6, 10, [50, -10, 110, b.H * 0.75], 125, [20, 50]), {
          name: '金色斜光',
          stroke: 'rgba(230,180,90,0.75)',
          sw: 0.35,
          shadow: 2.2,
          shadowColor: '#e0a040',
          sy: 0
        }),
        rect(b, { name: '左侧压暗', x: 0, y: 0, w: 50, y2: 155, a2: 'b', fill: 'rgba(7,6,5,0.75)', fill2: 'rgba(7,6,5,0)', angle: 90 }),
        text(b, '改\n写\n命\n运', { name: '主标题（竖排）', x: 15, y: 56, size: 21, font: 'serif', weight: 900, color: g1, color2: g2, lh: 1.12, shadow: 1.4, shadowColor: 'rgba(0,0,0,0.6)' }),
        line(b, { x1: 15, y1: 112, x2: 15, y2: 140, a: 'c', color: 'rgba(227,183,94,0.85)', sw: 0.22 }),
        path(b, 'M0 0L3 4L6 0', { name: '箭头', x: 13.5, y: 137.5, w: 3, h: 2, a: 'c', vb: [6, 4], stroke: 'rgba(227,183,94,0.85)', sw: 0.22, locked: true }),
        text(b, '你\n的\n选\n择', { name: '竖排小字（右）', x: 92, ...col }),
        text(b, '决\n定\n未\n来', { name: '竖排小字（左）', x: 86.5, ...col })
      ]
    })
  }
}

// 04 水彩花框：淡紫水彩底，左右两边一丛丛小花，中间手写体三行大字 + 线稿爱心，一行字，底部一行小字
const allowRest: CoverPresetDef = {
  id: 'cv-k04',
  name: '允许自己休息',
  style: '水彩花框',
  tags: ['warm'],
  ref: 147.8,
  build: (b) => {
    const ink = '#4a3a6a'
    const petals = { colors: ['#d8a6d8', '#e8b4c8', '#b89ad8', '#f0c4d8'], core: '#f4d070' }
    return makeSpec(b, {
      bg: '#efe6f2',
      photo: scene(
        {
          sky: ['#f2ecf4', '#ece2f0', '#e6d8ec', '#efe2ec'],
          glow: [{ x: 0.5, y: 0.45, r: 0.5, color: 'rgba(255,255,255,0.85)' }],
          bokeh: { colors: ['#d6c2e8', '#ecd0e2', '#c8d8e8'], n: 24, seed: 3, r: [0.05, 0.12], blur: 18, opacity: 0.5 },
          branches: [
            { points: [[0.04, 1.02], [0.1, 0.7], [0.06, 0.45], [0.12, 0.2]], w: 0.004, color: '#7a9a6a' },
            { points: [[0.14, 1.02], [0.2, 0.75], [0.16, 0.5]], w: 0.003, color: '#7a9a6a' },
            { points: [[0.96, 1.02], [0.9, 0.72], [0.94, 0.45], [0.88, 0.22]], w: 0.004, color: '#7a9a6a' },
            { points: [[0.86, 1.02], [0.8, 0.78], [0.84, 0.55]], w: 0.003, color: '#7a9a6a' }
          ],
          blossoms: [
            { n: 26, seed: 5, x: [0, 0.24], y: [0.18, 0.95], r: [0.015, 0.03], ...petals },
            { n: 26, seed: 9, x: [0.76, 1], y: [0.2, 0.95], r: [0.015, 0.03], ...petals },
            { n: 16, seed: 12, x: [0, 1], y: [0.85, 1], r: [0.02, 0.035], ...petals, blur: 2, opacity: 0.7 }
          ]
        },
        ...boardPx(b)
      ),
      layers: [
        text(b, '允许\n自己\n休息', { name: '主标题', x: 41.5, y: 40.4, a: 'c', size: 21, fitW: 44, font: 'marker', weight: 400, color: ink, lh: 1.04 }),
        icon(b, 'heartLine', { name: '爱心', cx: 74.6, cy: 60.5, a: 'c', size: 10, color: '#6a5a8a', sw: 0.45, rot: 10 }),
        text(b, '你已经很努力了', { name: '副标题', x: 46, y: 86.4, a: 'c', size: 5.2, fitW: 36, weight: 700, color: ink }),
        text(b, '深呼吸 · 放过自己 · 缓缓前行', { name: '底部文字', x: 50, y: 136.8, a: 'b', size: 3.6, fitW: 58, weight: 700, color: ink })
      ]
    })
  }
}

// 05 黑金 7 个习惯：黑底，右上金色斜面 + 半身人像，左边超大「7」+「个」+「习惯」，金色斜角牌子，两行小字，左箭头，右下杂志刊号
const sevenMag: CoverPresetDef = {
  id: 'cv-k05',
  name: '7个习惯（杂志）',
  style: '黑金杂志',
  tags: ['lux', 'know'],
  ref: 147.8,
  build: (b) => {
    const gold = '#e3b75e'
    const person: BoxOpt = { x: 38, y: 0, w: 62, h: 92 }
    const seven: TextOpt = { x: 6, y: 34, pin: 'left', size: 34, fitW: 20, weight: 900, color: '#ffffff', color2: '#f0c860' }
    return makeSpec(b, {
      bg: '#0a0908',
      layers: [
        path(b, 'M30 0H62V60L0 100Z', { name: '金色斜面', x: 38, y: 0, w: 62, h: 100, vb: [62, 100], fill: 'rgba(214,170,90,0.3)', fill2: 'rgba(214,170,90,0.05)', angle: 160, locked: true }),
        photo(
          b,
          scene({ sky: [], figures: [{ kind: 'bust', x: 0.58, y: 0.98, h: 0.92, tone: ['#3a3430', '#0c0b0a'], rim: 'rgba(255,225,170,0.5)' }] }, ...slotPx(b, person)),
          { name: '人像（抠图 PNG 效果最好）', ...person, fit: 'contain' }
        ),
        rect(b, { name: '人像下方渐隐', x: 38, y: 62, w: 62, h: 30, fill: 'rgba(10,9,8,0)', fill2: 'rgba(10,9,8,1)' }),
        path(b, 'M0 100L100 0', { name: '金线', x: 46, y: 4, w: 30, h: 30, vb: [100, 100], stroke: 'rgba(227,183,94,0.8)', sw: 0.2, locked: true }),
        text(b, '7', seven),
        text(b, '个', { name: '主标题', x: textEnd('7', seven) + 1, y: 26, pin: 'left', size: 15, weight: 900, color: '#ffffff' }),
        text(b, '习惯', { name: '主标题（第二行）', x: 6, y: 66, pin: 'left', size: 18, fitW: 37, weight: 900, color: '#ffffff' }),
        text(b, '改变从习惯开始', { name: '金色牌子', x: 6.5, y: 84.2, pin: 'left', size: 4.8, fitW: 33, weight: 900, color: '#1a1206', bg: gold, pad: 1.4, r: 0.3, skew: -14 }),
        text(b, '高效 · 自律 · 复盘 · 专注 · 学习 · 坚持', { name: '关键词', x: 6, y: 97.4, pin: 'left', size: 3.4, fitW: 66, weight: 700, color: '#f2ead8' }),
        text(b, '让平凡的日子，步步生光', { name: '副标题', x: 6, y: 107.5, pin: 'left', size: 3.8, fitW: 42, weight: 700, color: '#f2ead8' }),
        path(b, 'M6 0L0 3L6 6M0 3H40', { name: '左箭头', x: 8, y: 129.5, w: 28, h: 4, a: 'b', vb: [40, 6], stroke: 'rgba(227,183,94,0.9)', sw: 0.22, locked: true }),
        text(b, 'HABIT MAGAZINE · VOL.01', { name: '刊号', x: 93, y: 135.5, a: 'b', pin: 'right', size: 2.4, fitW: 34, ls: 0.15, weight: 600, color: '#d8ccb0' })
      ]
    })
  }
}

// 06 金色椭圆像框：黑底，一圈金色细椭圆框住黑白人像，上下弧形金色宋体字（你比想象中 / 更强大），上下两颗金色星芒
const strongerThanYouThink: CoverPresetDef = {
  id: 'cv-k06',
  name: '你比想象中 更强大',
  style: '金色椭圆像框',
  tags: ['dark', 'lux'],
  ref: 147.8,
  build: (b) => {
    const g1 = '#f4d68c'
    const g2 = '#c8953a'
    const inner: BoxOpt = { x: 20, y: 44.3, w: 60, a: 'c' }
    return makeSpec(b, {
      bg: '#0a0a0a',
      layers: [
        full(b, { name: '中心微光', fill: 'rgba(40,36,30,0.7)', fill2: 'rgba(0,0,0,0)', radial: true }),
        ellipse(b, { name: '金色外框', x: 7.9, y: 16.2, w: 83.3, h: 116.3, a: 'c', stroke: 'rgba(227,183,94,0.9)', sw: 0.3 }),
        photo(
          b,
          scene(
            {
              sky: ['#9a9a9a', '#6a6a6a', '#3a3a3a'],
              glow: [{ x: 0.35, y: 0.3, r: 0.45, color: 'rgba(255,255,255,0.5)' }],
              figures: [{ kind: 'bust', x: 0.52, y: 1.08, h: 0.96, tone: ['#4a4a4a', '#141414'], rim: 'rgba(255,255,255,0.5)' }]
            },
            ...slotPx(b, inner)
          ),
          { name: '人像（圆形）', ...inner, circle: true, stroke: 'rgba(227,183,94,0.9)', sw: 0.35 }
        ),
        ellipse(b, { name: '黑白', ...inner, fill: '#808080', blend: 'saturation' }),
        text(b, '你比想象中', { name: '上弧字', x: 50, y: 30, a: 'c', size: 8, fitW: 50, arc: 70, font: 'serif', weight: 900, color: g1, color2: g2 }),
        text(b, '更强大', { name: '下弧字', x: 50, y: 116, a: 'c', size: 10, fitW: 38, arc: -45, font: 'serif', weight: 900, color: g1, color2: g2 }),
        icon(b, 'sparkle', { name: '星芒', cx: 49.6, cy: 9.6, a: 'c', size: 4.5, color: '#e3b75e' }),
        icon(b, 'sparkle', { name: '星芒', cx: 49.6, cy: 139, a: 'c', size: 4.5, color: '#e3b75e' })
      ]
    })
  }
}

// 07 炫彩毛笔：满版紫 → 橙渐变 + 彩色碎片（右边半身像），左边白色毛笔「今天 / 必须」+ 黄色更大的「发光」，左下两行白字
const mustShine: CoverPresetDef = {
  id: 'cv-k07',
  name: '今天必须发光',
  style: '炫彩毛笔',
  tags: ['fire'],
  ref: 151.3,
  build: (b) => {
    const brushText = { pin: 'left' as const, font: 'longcang', shadow: 1.8, shadowColor: 'rgba(60,0,60,0.6)' }
    return makeSpec(b, {
      bg: '#7a2aa8',
      photo: scene(
        {
          sky: ['#5a1aa0', '#a02aa8', '#e8487a', '#ff8a2a', '#ffb02a'],
          dir: 'd',
          glow: [{ x: 0.6, y: 0.5, r: 0.5, color: 'rgba(255,220,160,0.45)' }],
          figures: [{ kind: 'bust', ...spot(b, 72, 42, 96, { k: 0.38, grow: true }), tone: ['#5a2a3a', '#e86a5a'], rim: 'rgba(255,230,200,0.8)' }]
        },
        ...boardPx(b)
      ),
      layers: [
        fullPath(b, shardsD(4, 40, [0, 0, 100, b.H], [1, 3.4]), { name: '彩色碎片（粉）', fill: '#ff6ad8', opacity: 0.85 }),
        fullPath(b, shardsD(9, 34, [0, 0, 100, b.H], [0.8, 3]), { name: '彩色碎片（黄）', fill: '#ffe04a', opacity: 0.9 }),
        fullPath(b, shardsD(15, 26, [0, 0, 100, b.H], [0.8, 2.6]), { name: '彩色碎片（紫）', fill: '#9a5aff', opacity: 0.85 }),
        rect(b, { name: '左侧压暗', x: 0, y: 0, w: 60, y2: 151.3, a2: 'b', fill: 'rgba(60,10,90,0.45)', fill2: 'rgba(60,10,90,0)', angle: 90 }),
        text(b, '今天', { name: '主标题', x: 4.4, y: 19.7, size: 20, fitW: 42, color: '#ffffff', stroke: '#ffffff', sw: 0.45, ...brushText }),
        text(b, '必须', { name: '主标题（第二行）', x: 4.4, y: 46, size: 20, fitW: 42, color: '#ffffff', stroke: '#ffffff', sw: 0.45, ...brushText }),
        text(b, '发光', { name: '主标题（强调）', x: 20, y: 80, size: 26, fitW: 56, color: '#ffd21f', stroke: '#ffd21f', sw: 0.55, ...brushText }),
        text(b, '全力以赴\n做自己的光', { name: '副标题', x: 6.6, y: 134.6, a: 'b', pin: 'left', size: 4.6, fitW: 23, weight: 900, color: '#ffffff', lh: 1.5, shadow: 1 })
      ]
    })
  }
}

// 08 从前 / 如今：左边奶油（黑白低头像）、右边黑底（彩色侧脸），顶上宋体「从前」/ 金色「如今」+ 三个词 + 两行字，中间小圆箭头，底部一行字跨两栏
const thenAndNow: CoverPresetDef = {
  id: 'cv-k08',
  name: '从前 如今',
  style: '奶油 / 黑金对比',
  tags: ['vs'],
  ref: 151.3,
  build: (b) => {
    const ink = '#2a2420'
    const gold = '#e3b75e'
    const left: BoxOpt = { x: 0, y: 54, w: 50, y2: 151.3, a: 'c', a2: 'b' }
    const right: BoxOpt = { x: 50, y: 54, w: 50, y2: 151.3, a: 'c', a2: 'b' }
    const tail = { y: 142.5, a: 'b' as const, size: 4.4, weight: 700 }
    return makeSpec(b, {
      bg: '#111111',
      layers: [
        rect(b, { name: '左栏', x: 0, y: 0, w: 50, y2: 151.3, a2: 'b', fill: '#efe6d6', locked: true }),
        rect(b, { name: '右栏', x: 50, y: 0, w: 50, y2: 151.3, a2: 'b', fill: '#111111', locked: true }),
        photo(
          b,
          scene(
            {
              sky: ['#e8dfd0', '#cfc4b4', '#a89c8c'],
              figures: [{ kind: 'bust', x: 0.5, y: 0.98, h: 0.82, tone: ['#4a4440', '#8a8078'], rim: 'rgba(255,255,255,0.4)' }]
            },
            ...slotPx(b, left)
          ),
          { name: '从前（左边照片）', ...left }
        ),
        rect(b, { name: '黑白（左）', ...left, fill: '#808080', blend: 'saturation' }),
        photo(
          b,
          scene(
            {
              sky: ['#1a1612', '#2a221a', '#141210'],
              glow: [{ x: 0.6, y: 0.35, r: 0.4, color: 'rgba(240,190,120,0.35)' }],
              figures: [{ kind: 'profile', flip: true, x: 0.5, y: 0.98, h: 0.84, tone: ['#4a3a30', '#c8a070'], rim: 'rgba(255,220,170,0.6)' }]
            },
            ...slotPx(b, right)
          ),
          { name: '如今（右边照片）', ...right }
        ),
        rect(b, { name: '左上渐隐', x: 0, y: 53.5, w: 50, y2: 72, a: 'c', fill: '#efe6d6', fill2: 'rgba(239,230,214,0)' }),
        rect(b, { name: '右上渐隐', x: 50, y: 53.5, w: 50, y2: 72, a: 'c', fill: '#111111', fill2: 'rgba(17,17,17,0)' }),
        band(b, { y: 126, y2: 151.3, a: 'b', fill: 'rgba(0,0,0,0)', fill2: 'rgba(0,0,0,0.55)' }),
        text(b, '从前', { name: '左标题', x: 23.2, y: 15.4, size: 12, fitW: 26, font: 'serif', weight: 900, color: ink }),
        text(b, '如今', { name: '右标题', x: 73.7, y: 15.4, size: 12, fitW: 26, font: 'serif', weight: 900, color: '#f4d68c', color2: '#c8953a' }),
        text(b, '畏缩 · 犹豫 · 随波逐流', { name: '左关键词', x: 24, y: 29.4, size: 2.8, fitW: 36, weight: 700, color: '#4a4440' }),
        text(b, '清醒 · 选择 · 全力生长', { name: '右关键词', x: 75, y: 29.4, size: 2.8, fitW: 36, weight: 700, color: '#e8dcc4' }),
        text(b, '不懂得选择，\n只能随时间沉浮。', { name: '左说明', x: 24, y: 44.7, size: 3.6, fitW: 30, weight: 600, color: ink, lh: 1.55 }),
        text(b, '懂得取舍，\n才能拥有想要的人生。', { name: '右说明', x: 75, y: 44.7, size: 3.6, fitW: 36, weight: 600, color: '#f2ead8', lh: 1.55 }),
        ellipse(b, { name: '箭头底', x: 46, y: 88, w: 8, a: 'c', fill: 'rgba(17,17,17,0.6)', stroke: 'rgba(227,183,94,0.9)', sw: 0.22 }),
        path(b, 'M0 0L3 3L0 6', { name: '箭头', x: 49, y: 90.5, w: 2.5, h: 3, a: 'c', vb: [3, 6], stroke: '#f4d68c', sw: 0.3, locked: true }),
        text(b, '时间会见', { name: '底部文字（左）', x: 49, ...tail, pin: 'right', fitW: 17.6, color: '#ffffff' }),
        text(b, '证你的改变', { name: '底部文字（右）', x: 49.5, ...tail, pin: 'left', fitW: 22, color: gold })
      ]
    })
  }
}

// 09 远山十年：满版暮色远山湖景（右边山头上站着的背影），底部白色一行大字（「十年后」橙色），两行小字，手写落款
const tenYearsLater: CoverPresetDef = {
  id: 'cv-k09',
  name: '写给十年后的自己',
  style: '远山暮色',
  tags: ['story'],
  ref: 151.3,
  build: (b) => {
    const parts: Array<{ t: string; name: string; color: string }> = [
      { t: '写给', name: '主标题', color: '#ffffff' },
      { t: '十年后', name: '主标题（强调）', color: '#f2a040' },
      { t: '的自己', name: '主标题（结尾）', color: '#ffffff' }
    ]
    const base = { y: 111, a: 'b' as const, pin: 'left' as const, size: 11, font: 'serif', weight: 900, shadow: 1.2, shadowColor: 'rgba(0,0,0,0.5)' }
    let x = 5.7
    const title = parts.map((p) => {
      const layer = text(b, p.t, { ...base, x, name: p.name, color: p.color })
      x = textEnd(p.t, { ...base, x, color: p.color }) - 0.9
      return layer
    })
    return makeSpec(b, {
      bg: '#2a2026',
      photo: scene(
        {
          sky: ['#3a3048', '#6a4a5a', '#c87a5a', '#f0a868', '#e08a5a'],
          glow: [{ x: 0.4, y: 0.42, r: 0.5, sy: 0.4, color: 'rgba(255,210,150,0.6)' }],
          mountains: [
            { y: 0.46, amp: 0.1, color: '#6a4a58', color2: '#9a6a68', seed: 3, jag: 0.5, n: 6, haze: 'rgba(240,170,130,0.4)' },
            { y: 0.5, amp: 0.08, color: '#3a2a34', color2: '#4a3440', seed: 7, jag: 0.5, n: 7 }
          ],
          water: { y: 0.5, top: '#c88060', bottom: '#2a2028', shine: 'rgba(255,214,160,0.6)', sunX: 0.4 },
          hills: [{ x: 0.88, y: 0.5, w: 0.32, color: '#1a1418', color2: '#0c0a0c', seed: 4, drop: 0.22 }],
          figures: [{ kind: 'stand', ...spot(b, 84, 75.6, 22, { a: 'c', grow: true }), silhouette: '#0c0a0c' }]
        },
        ...boardPx(b)
      ),
      layers: [
        band(b, { y: 92, y2: 151.3, a: 'b', fill: 'rgba(16,12,16,0)', fill2: 'rgba(16,12,16,0.85)' }),
        ...title,
        text(b, '愿你成为想成为的人，\n过上想过的生活。', { name: '副标题', x: 5.7, y: 130.3, a: 'b', pin: 'left', size: 4.4, fitW: 44, weight: 600, color: '#f2ecee', lh: 1.6 }),
        text(b, '— 现在的你', { name: '落款', x: 94, y: 144.7, a: 'b', pin: 'right', size: 5, fitW: 22, font: 'longcang', weight: 400, color: '#f2ecee' })
      ]
    })
  }
}

export const SHEET11: CoverPresetDef[] = [painGrow, slowDown, rewriteFate, allowRest, sevenMag, strongerThanYouThink, mustShine, thenAndNow, tenYearsLater]
