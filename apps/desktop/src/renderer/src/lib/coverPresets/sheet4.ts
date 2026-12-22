/**
 * 封面预设 · 第四组（参考「排版参考1/封面」5gAw4：情绪成长九张 —— 暗调毛笔、米色日记、10x 方法、雏菊花田、
 * 黑金习惯、紫色星空圆像、高能量光轨、以前 / 现在清单、日落故事会）。
 * 参考图上的错字照正确的写（普通人逆袭 / 自律自强）。
 */
import { scene } from './art'
import {
  band,
  boardPx,
  brush,
  dotsD,
  ellipse,
  full,
  fullPath,
  icon,
  line,
  makeSpec,
  path,
  photo,
  rect,
  slotPx,
  spot,
  streaksD,
  text,
  veinsD,
  type BoxOpt,
  type CoverPresetDef
} from './kit'

// 01 暗调毛笔：满版暗调大特写（脸在右半边），左边压暗，白色 / 红色两行毛笔大字，三行白字，底部红印章 + 「治愈系」
const growUp: CoverPresetDef = {
  id: 'cv-d01',
  name: '痛着痛着 就长大了',
  style: '暗调毛笔',
  tags: ['dark'],
  ref: 152,
  build: (b) =>
    makeSpec(b, {
      bg: '#0a0a0a',
      photo: scene(
        {
          sky: ['#161514', '#1d1b1a', '#0d0c0c'],
          glow: [{ x: 0.74, y: 0.62, r: 0.55, color: 'rgba(150,118,100,0.35)' }],
          figures: [{ kind: 'bust', ...spot(b, 76, 98, 118, { k: 0.38 }), tone: ['#3d3532', '#0e0c0b'], rim: 'rgba(255,230,210,0.4)' }],
          vignette: 0.45
        },
        ...boardPx(b)
      ),
      layers: [
        rect(b, { name: '左侧压暗', x: 0, y: 0, w: 72, y2: 152, a2: 'b', fill: 'rgba(10,10,10,0.88)', fill2: 'rgba(10,10,10,0)', angle: 90 }),
        text(b, '痛着痛着', {
          name: '主标题',
          x: 7,
          y: 23.5,
          pin: 'left',
          size: 18,
          fitW: 71,
          font: 'longcang',
          color: '#ffffff',
          stroke: '#ffffff',
          sw: 0.6,
          shadow: 1.5,
          shadowColor: 'rgba(0,0,0,0.6)'
        }),
        text(b, '就长大了', {
          name: '主标题（第二行）',
          x: 7,
          y: 49.5,
          pin: 'left',
          size: 20,
          fitW: 78,
          font: 'longcang',
          color: '#e3262a',
          stroke: '#e3262a',
          sw: 0.65,
          shadow: 1.5,
          shadowColor: 'rgba(0,0,0,0.6)'
        }),
        text(b, '有些眼泪\n不是软弱\n是成长的证据', { name: '副标题', x: 7, y: 112.5, a: 'b', pin: 'left', size: 5.7, fitW: 34, weight: 700, color: '#ffffff', lh: 1.5 }),
        icon(b, 'seal', { name: '印章', cx: 11, cy: 134.5, a: 'b', size: 6.5, color: '#d42a2a' }),
        text(b, '治愈系', { name: '标签', x: 16.5, y: 134.5, a: 'b', pin: 'left', size: 6.6, fitW: 20, weight: 900, color: '#d42a2a' })
      ]
    })
}

// 02 米色日记：满版米色窗光（左下绿植、本子、木桌），细字小标题 + 枝叶，两行宋体大字、细线爱心分隔，手写两行 + 下划线
const lifeDiary: CoverPresetDef = {
  id: 'cv-d02',
  name: '治愈系 生活日记',
  style: '米色手写',
  tags: ['warm', 'zen'],
  ref: 156,
  build: (b) => {
    const ink = '#3a2a1e'
    const brown = '#4a2e1a'
    return makeSpec(b, {
      bg: '#f1e6d6',
      photo: scene(
        {
          sky: ['#f6eee2', '#f1e4d1', '#ead8bf'],
          glow: [{ x: 0.25, y: 0.3, r: 0.6, color: 'rgba(255,252,245,0.9)' }],
          rays: { color: 'rgba(255,250,240,0.5)', n: 3, seed: 4, angle: 30 },
          ground: { y: 0.86, top: '#dcbd93', bottom: '#b8956a' },
          things: [
            { kind: 'plant', ...spot(b, 8, 124, 36), color: '#e8dccb', color2: '#c9b79e' },
            { kind: 'books', ...spot(b, 16, 152, 10), color: '#f6f1e8', color2: '#e3d8c6', accent: '#cbb79a' }
          ]
        },
        ...boardPx(b)
      ),
      layers: [
        text(b, '慢下来，才是生活的刚需', { name: '小标题', x: 50, y: 19.5, size: 6, fitW: 66, weight: 600, color: ink }),
        icon(b, 'twig', { name: '枝叶', cx: 50, cy: 29, size: 12, color: '#8a6440', sw: 0.5 }),
        text(b, '治愈系\n生活日记', { name: '主标题', x: 50, y: 57, size: 18, fitW: 72, font: 'serif', weight: 900, color: brown, lh: 1.22 }),
        line(b, { x1: 14, y1: 85, x2: 44.5, y2: 85, color: brown, sw: 0.25 }),
        line(b, { x1: 55.5, y1: 85, x2: 87, y2: 85, color: brown, sw: 0.25 }),
        icon(b, 'heart', { name: '爱心', cx: 50, cy: 85, size: 4.5, color: brown }),
        text(b, '一杯咖啡 · 一段时光 · 遇见更好的自己', { name: '副标题', x: 50, y: 94.5, size: 4.5, fitW: 74, weight: 600, color: ink }),
        text(b, '今天也要温柔地 /', { name: '手写（第一行）', x: 58.5, y: 114.5, a: 'b', size: 6, fitW: 51, font: 'marker', weight: 400, color: ink, rot: -7 }),
        text(b, '过这一天', { name: '手写（第二行）', x: 57.5, y: 125.5, a: 'b', size: 6.5, fitW: 26, font: 'marker', weight: 400, color: ink, rot: -7 }),
        icon(b, 'heartLine', { name: '小爱心', cx: 78, cy: 123.2, a: 'b', size: 6, color: ink, sw: 0.45, rot: -7 }),
        path(b, 'M0 6Q14 2.5 36 0', { name: '手写下划线', x: 50, y: 128.5, w: 36, h: 6, a: 'b', vb: [36, 6], stroke: ink, sw: 0.35 })
      ]
    })
  }
}

// 03 10x 方法：深紫底 + 右边紫色光轨，金色大字「10」+ 皇冠「x」，右边抠图侧脸，白 / 金两行粗字，紫色笔刷横幅
const tenX: CoverPresetDef = {
  id: 'cv-d03',
  name: '10个狠准方法 改写人生',
  style: '紫金方法',
  tags: ['know', 'fire'],
  ref: 152.8,
  build: (b) => {
    const gold = '#f4c04a'
    const gold2 = '#d18f1e'
    // 抠图格一直到底边（人的身子接到底，横幅压在上面），不会在横幅上面露出一道切边
    const cut: BoxOpt = { x: 48, y: 20, w: 52, y2: 152.8, a2: 'b' }
    return makeSpec(b, {
      bg: '#140a2e',
      layers: [
        full(b, { name: '底色渐变', fill: '#100726', fill2: '#2c1054', angle: 45 }),
        fullPath(b, streaksD(4, 12, [50, 10, 110, b.H - 20], -35, [18, 42]), {
          name: '光轨（紫）',
          stroke: 'rgba(186,84,255,0.8)',
          sw: 0.55,
          shadow: 2.6,
          shadowColor: '#b040ff',
          sy: 0
        }),
        fullPath(b, streaksD(11, 8, [60, 0, 110, b.H - 40], -35, [10, 26]), {
          name: '光轨（粉）',
          stroke: 'rgba(255,140,230,0.85)',
          sw: 0.3,
          shadow: 1.8,
          shadowColor: '#ff5ad0',
          sy: 0
        }),
        // Anton 的数字压在基线上、比文字框中心高一截：框中心放低一点，数字落在 y 14 ~ 67
        text(b, '10', { name: '大数字', x: 29, y: 50, size: 60, fitW: 46, ls: -4, font: 'anton', color: '#f8cf55', color2: gold2 }),
        icon(b, 'crown', { name: '皇冠', cx: 63.5, cy: 11.5, size: 9, color: '#f8d061', color2: gold2 }),
        text(b, 'x', { name: '倍数', x: 61, y: 25, size: 13, font: 'serif', weight: 900, color: gold }),
        photo(
          b,
          scene(
            {
              sky: [],
              figures: [{ kind: 'profile', flip: true, x: 0.59, y: 0.51, h: 0.45, tone: ['#3c2c4c', '#0c0816'], rim: 'rgba(220,160,255,0.6)' }]
            },
            ...slotPx(b, cut)
          ),
          { name: '人像（抠图 PNG 效果最好）', ...cut, fit: 'contain' }
        ),
        text(b, '个狠准方法', { name: '主标题', x: 5, y: 82.5, a: 'c', pin: 'left', size: 12.4, fitW: 62, weight: 900, color: '#ffffff', shadow: 1.5 }),
        text(b, '改写人生', { name: '主标题（第二行）', x: 5, y: 106, a: 'c', pin: 'left', size: 16, fitW: 64, weight: 900, color: gold, color2: gold2, shadow: 1.5 }),
        brush(b, { name: '紫色笔刷', x: 4, y: 121, w: 89, h: 17, a: 'b', rot: -5, fill: '#7a2fd0', fill2: '#5a1fa8', angle: 90, seed: 4, locked: true }),
        text(b, '执行才是捷径！', { name: '横幅', x: 46, y: 129.5, a: 'b', size: 8.8, fitW: 62, weight: 900, color: '#ffffff', rot: -5 })
      ]
    })
  }
}

// 04 雏菊花田：满版清晨雏菊花田（闭眼仰头的侧脸），墨绿宋体两行大字 + 两行细字，底部墨绿胶囊
const flowersBloom: CoverPresetDef = {
  id: 'cv-d04',
  name: '花开 自有时',
  style: '雏菊治愈',
  tags: ['warm', 'zen'],
  ref: 148.5,
  build: (b) => {
    const green = '#2c4a22'
    const ink = '#2a2a20'
    const daisy = { colors: ['#ffffff', '#fbfaf3', '#f4f2e8'], core: '#f2c94c', coreR: 0.26, petals: 12, petalW: 0.14 }
    return makeSpec(b, {
      bg: '#efeadb',
      photo: scene(
        {
          sky: ['#f5f1e2', '#eee9d6', '#dfe2c8', '#b4c294'],
          glow: [{ x: 0.4, y: 0.15, r: 0.7, color: 'rgba(255,253,240,0.9)' }],
          bokeh: { colors: ['#a9b98a', '#c9d3a8', '#8fa36e'], n: 30, seed: 5, r: [0.02, 0.06], y: [0.55, 1], blur: 10, opacity: 0.6 },
          blossoms: [
            { n: 26, seed: 3, x: [0, 1], y: [0.5, 1], r: [0.025, 0.04], ...daisy, blur: 5, opacity: 0.7 },
            { n: 40, seed: 7, x: [0, 1], y: [0.62, 1], r: [0.02, 0.032], ...daisy },
            { n: 16, seed: 9, x: [0, 0.4], y: [0.75, 1], r: [0.03, 0.045], ...daisy, front: true }
          ],
          figures: [{ kind: 'profile', flip: true, ...spot(b, 63, 127, 55, { grow: true }), tone: ['#2b2522', '#eeeae2'], rim: 'rgba(255,255,255,0.8)' }]
        },
        ...boardPx(b)
      ),
      layers: [
        band(b, { y: 0, y2: 82, fill: 'rgba(248,245,232,0.72)', fill2: 'rgba(248,245,232,0)' }),
        text(b, '回归自然 · 疗愈内心', { name: '小标题', x: 48, y: 11, size: 5.4, fitW: 54, weight: 700, color: ink }),
        text(b, '花开', { name: '主标题', x: 41.5, y: 30, size: 19.5, fitW: 39, font: 'serif', weight: 900, color: green }),
        text(b, '自有时', { name: '主标题（第二行）', x: 48, y: 51.5, size: 19.5, fitW: 58, font: 'serif', weight: 900, color: green }),
        text(b, '愿你被世界温柔以待', { name: '副标题', x: 45, y: 68, size: 5.9, fitW: 53.5, weight: 600, color: ink }),
        text(b, '每日治愈 · 心向阳光', {
          name: '胶囊',
          x: 47.5,
          y: 136,
          a: 'b',
          size: 5.5,
          fitW: 55,
          weight: 800,
          color: '#ffffff',
          bg: '#3e5a2e',
          pad: 2.4,
          r: 10,
          bgStroke: 'rgba(255,255,255,0.6)',
          bgSw: 0.3
        })
      ]
    })
  }
}

// 05 黑金习惯：黑色大理石纹 + 金线、金色碎屑，金色小字、三行金色宋体大字（「7」放大）、金色小字、金色牌子
const sevenHabits: CoverPresetDef = {
  id: 'cv-d05',
  name: '价值百万的7个习惯',
  style: '黑金干货',
  tags: ['lux', 'know'],
  ref: 152.3,
  build: (b) => {
    const gold = '#e6b85c'
    const g1 = '#f6d98c'
    const g2 = '#c8953a'
    const H = b.H
    return makeSpec(b, {
      bg: '#080706',
      layers: [
        full(b, { name: '中心微光', fill: 'rgba(44,40,32,0.6)', fill2: 'rgba(0,0,0,0)', radial: true }),
        fullPath(b, veinsD(23, 8, H), { name: '大理石纹', stroke: 'rgba(170,170,170,0.12)', sw: 0.3 }),
        fullPath(b, veinsD(9, 10, H), { name: '金色裂纹', stroke: 'rgba(214,170,90,0.45)', sw: 0.18 }),
        fullPath(b, dotsD(5, 46, [0, 0, 100, H], 0.08, 0.32), { name: '金色碎屑', fill: '#e0b45a', opacity: 0.7 }),
        fullPath(b, `M0 18L30 0M70 0L100 24M0 ${H - 26}L22 ${H}M100 ${H - 30}L76 ${H}`, { name: '金线', stroke: 'rgba(214,170,90,0.75)', sw: 0.2 }),
        fullPath(b, `M50 2L97 ${H / 2}L50 ${H - 2}L3 ${H / 2}Z`, { name: '金线菱形', stroke: 'rgba(214,170,90,0.35)', sw: 0.18 }),
        text(b, '普通人逆袭的底层逻辑', { name: '小标题', x: 49.5, y: 16, size: 6.3, fitW: 63, weight: 800, color: gold }),
        text(b, '价值', { name: '主标题', x: 46, y: 36, size: 20, fitW: 41.5, font: 'serif', weight: 900, color: g1, color2: g2 }),
        text(b, '百万的', { name: '主标题（第二行）', x: 50, y: 61, size: 20, fitW: 60, font: 'serif', weight: 900, color: g1, color2: g2 }),
        text(b, '7', { name: '大数字', x: 22.5, y: 88, size: 36, font: 'serif', weight: 900, color: g1, color2: g2 }),
        text(b, '个习惯', { name: '主标题（第三行）', x: 58.5, y: 90, size: 18, fitW: 55, font: 'serif', weight: 900, color: g1, color2: g2 }),
        text(b, '自律 · 复盘 · 深耕 · 长期主义', { name: '副标题', x: 50, y: 111.5, a: 'b', size: 5.4, fitW: 76, weight: 700, color: gold }),
        text(b, '提升认知 · 改变命运', {
          name: '金色牌子',
          x: 49.5,
          y: 129,
          a: 'b',
          size: 6.2,
          fitW: 59,
          weight: 900,
          color: '#1a1206',
          bg: '#dcae55',
          pad: 2.4,
          r: 1,
          bgStroke: '#f3d58f',
          bgSw: 0.25
        })
      ]
    })
  }
}

// 06 紫色星空圆像：黑紫星空底，白色小字 + 两边细线，白色毛笔大字，金圈圆形人像，紫色笔刷横幅，几颗星光
const startLine: CoverPresetDef = {
  id: 'cv-d06',
  name: '别人的人生起点',
  style: '星空圆像',
  tags: ['dark'],
  ref: 149.2,
  build: (b) => {
    const circle: BoxOpt = { x: 17.5, y: 48, w: 72, a: 'c' }
    return makeSpec(b, {
      bg: '#08060d',
      layers: [
        ellipse(b, { name: '紫色星云', x: 52, y: 26, w: 70, h: 112, a: 'c', fill: 'rgba(110,50,170,0.55)', fill2: 'rgba(110,50,170,0)', radial: true }),
        fullPath(b, dotsD(3, 70, [40, 10, 100, b.H - 10], 0.06, 0.22), { name: '星点', fill: '#ffffff', opacity: 0.6 }),
        icon(b, 'sparkle', { name: '星光', cx: 89, cy: 17.5, size: 3, color: '#ffffff' }),
        icon(b, 'sparkle', { name: '星光', cx: 8.5, cy: 53, size: 4.5, color: '#ece6ff' }),
        icon(b, 'sparkle', { name: '星光', cx: 4, cy: 61.5, size: 2, color: '#ffffff' }),
        text(b, '你以为的极限', { name: '小标题', x: 46.5, y: 11, size: 7.8, fitW: 47, weight: 700, color: '#ffffff' }),
        line(b, { x1: 19, y1: 21, x2: 29, y2: 21, color: 'rgba(200,190,230,0.7)', sw: 0.3 }),
        line(b, { x1: 64, y1: 21, x2: 75, y2: 21, color: 'rgba(200,190,230,0.7)', sw: 0.3 }),
        text(b, '可能只是', { name: '小标题（第二行）', x: 46.5, y: 21, size: 6.7, fitW: 27, weight: 700, color: '#ffffff' }),
        text(b, '别人的人生起点', {
          name: '主标题',
          x: 49.5,
          y: 37,
          size: 13,
          fitW: 91,
          font: 'longcang',
          color: '#ffffff',
          stroke: '#ffffff',
          sw: 0.45,
          shadow: 1.5,
          shadowColor: 'rgba(0,0,0,0.6)'
        }),
        photo(
          b,
          scene(
            {
              sky: ['#5c5c64', '#3a3a42', '#26262c'],
              glow: [{ x: 0.3, y: 0.4, r: 0.5, color: 'rgba(210,210,220,0.4)' }],
              figures: [{ kind: 'profile', flip: true, x: 0.58, y: 1.04, h: 0.95, tone: ['#4a4048', '#121014'], rim: 'rgba(225,215,255,0.55)' }]
            },
            ...slotPx(b, circle)
          ),
          { name: '人像（圆形）', ...circle, circle: true, stroke: '#d9b25e', sw: 0.45 }
        ),
        brush(b, { name: '紫色笔刷', x: 2, y: 125.5, w: 96, h: 16, a: 'b', rot: -2, fill: '#6a2fc0', fill2: '#4a1f98', angle: 90, seed: 13, locked: true }),
        text(b, '别停下 · 去成为你想成为的人', { name: '横幅', x: 49, y: 133.5, a: 'b', size: 5.6, fitW: 78, weight: 800, color: '#ffffff', rot: -2 })
      ]
    })
  }
}

// 07 高能量光轨：满版紫橙光轨（奔跑大笑的人），斜着的白色小字 + 两行白色斜体粗字，黄色笔刷下划线，一行小字，白描边胶囊
const allIn: CoverPresetDef = {
  id: 'cv-d07',
  name: '今天也要 全力以赴',
  style: '高能量光轨',
  tags: ['fire'],
  ref: 150.3,
  build: (b) =>
    makeSpec(b, {
      bg: '#3a1470',
      photo: scene(
        {
          sky: ['#2a0f6a', '#6a1fa8', '#c0309a', '#ff6a3a'],
          dir: 'd',
          glow: [{ x: 0.82, y: 0.32, r: 0.5, color: 'rgba(255,128,60,0.6)' }],
          streaks: [
            { n: 26, seed: 3, colors: ['#ffb347', '#ff7a2a', '#ffd36a'], angle: -32, len: [0.15, 0.4], w: [0.003, 0.012], y: [0.15, 1.1], glow: 6 },
            { n: 18, seed: 8, colors: ['#ff5ab4', '#ffffff'], angle: -32, len: [0.1, 0.25], w: [0.002, 0.006], y: [0, 1], glow: 4 }
          ],
          bokeh: { colors: ['#ffffff', '#ffd36a'], n: 30, seed: 2, r: [0.002, 0.006], blur: 1, opacity: 0.8 },
          figures: [{ kind: 'profile', ...spot(b, 76, 83, 48, { grow: true }), tone: ['#3a1a40', '#d0389a'], rim: 'rgba(255,220,160,0.75)' }]
        },
        ...boardPx(b)
      ),
      layers: [
        text(b, '高能量时刻', { name: '小标题', x: 35.5, y: 14.5, size: 6.6, fitW: 33, weight: 800, color: '#ffffff', rot: -6, shadow: 1 }),
        text(b, '今天也要\n全力以赴！', {
          name: '主标题',
          x: 34,
          y: 43,
          size: 11.6,
          fitW: 58,
          weight: 900,
          italic: true,
          color: '#ffffff',
          lh: 1.15,
          rot: -8,
          shadow: 1.5,
          shadowColor: 'rgba(60,0,80,0.6)'
        }),
        brush(b, { name: '黄色笔刷', x: 3, y: 65.2, w: 58, h: 3.6, rot: -10, fill: '#ffd21f', seed: 5 }),
        text(b, '积极 · 热血 · 不设限', { name: '副标题', x: 29.5, y: 76, size: 5.6, fitW: 47, weight: 800, color: '#ffffff', rot: -8, shadow: 1 }),
        text(b, '为梦想燃烧自己', {
          name: '描边胶囊',
          x: 27.5,
          y: 100,
          a: 'c',
          size: 5,
          fitW: 35,
          weight: 700,
          color: '#ffffff',
          bg: 'rgba(255,255,255,0.08)',
          pad: 2.4,
          r: 10,
          bgStroke: '#ffffff',
          bgSw: 0.35
        })
      ]
    })
}

// 08 以前 / 现在清单：左黑白、右暖色两张人像，顶上两个小标题、中间白箭头，下半压暗写两列 ✗ / ✓ 清单，底部金边六边形牌子
const thenNow: CoverPresetDef = {
  id: 'cv-d08',
  name: '以前的我 现在的我（清单）',
  style: '对比清单',
  tags: ['vs'],
  ref: 150.3,
  build: (b) => {
    const left: BoxOpt = { x: 0, y: 0, w: 49.6, y2: 150.3, a2: 'b' }
    const right: BoxOpt = { x: 50.4, y: 0, w: 49.6, y2: 150.3, a2: 'b' }
    const bad = ['拖延焦虑', '不自信', '生活无序']
    const good = ['自律自强', '目标清晰', '生活充实']
    return makeSpec(b, {
      bg: '#1a1a1a',
      // 两张照片不重叠：「现在」垫在下面，「模板填空」里（从上往下列）就是先「以前」后「现在」
      layers: [
        photo(
          b,
          scene(
            {
              sky: ['#d2ab84', '#b98c62', '#8a6444'],
              glow: [{ x: 0.5, y: 0.3, r: 0.6, color: 'rgba(255,236,210,0.5)' }],
              figures: [{ kind: 'bust', x: 0.5, y: 0.5, h: 0.3, tone: ['#3a2a22', '#e9dccb'], rim: 'rgba(255,255,255,0.55)' }]
            },
            ...slotPx(b, right)
          ),
          { name: '现在（右边照片）', ...right }
        ),
        photo(
          b,
          scene(
            {
              sky: ['#6a6a6a', '#4e4e4e', '#333333'],
              figures: [{ kind: 'bust', x: 0.5, y: 0.5, h: 0.3, tone: ['#2a2a2a', '#9a9a9a'], rim: 'rgba(255,255,255,0.3)' }]
            },
            ...slotPx(b, left)
          ),
          { name: '以前（左边照片）', ...left }
        ),
        rect(b, { name: '黑白（左）', ...left, fill: '#808080', blend: 'saturation' }),
        rect(b, { name: '分隔线', x: 49.6, y: 0, w: 0.8, y2: 150.3, a2: 'b', fill: 'rgba(255,255,255,0.75)' }),
        band(b, { y: 0, y2: 18, fill: 'rgba(0,0,0,0.3)', fill2: 'rgba(0,0,0,0)' }),
        band(b, { y: 74, y2: 92, a: 'b', fill: 'rgba(0,0,0,0)', fill2: 'rgba(0,0,0,0.72)' }),
        band(b, { y: 92, y2: 150.3, a: 'b', fill: 'rgba(0,0,0,0.72)', fill2: 'rgba(0,0,0,0.88)' }),
        text(b, '以前的我', { name: '左标题', x: 23.5, y: 9.5, size: 6.3, fitW: 25, weight: 700, color: '#ffffff', shadow: 1 }),
        text(b, '现在的我', { name: '右标题', x: 74.5, y: 9.5, size: 6.3, fitW: 25, weight: 700, color: '#ffffff', shadow: 1 }),
        icon(b, 'arrowRight', { name: '箭头', cx: 50, cy: 57, a: 'c', size: 10, color: '#ffffff', shadow: 1.2, shadowColor: 'rgba(0,0,0,0.4)' }),
        text(b, '迷茫 · 自卑 · 内耗', { name: '左说明', x: 23.5, y: 87, a: 'b', size: 5.4, fitW: 39, weight: 800, color: '#ffffff' }),
        text(b, '自信 · 成长 · 发光', { name: '右说明', x: 75, y: 87, a: 'b', size: 5.4, fitW: 40, weight: 800, color: '#ffffff' }),
        ...bad.flatMap((t, i) => [
          icon(b, 'cross', { name: '叉', cx: 7, cy: 97 + i * 8.5, a: 'b', size: 5, color: '#ffffff', sw: 0.75 }),
          text(b, t, { name: `以前 ${i + 1}`, x: 12.5, y: 97 + i * 8.5, a: 'b', pin: 'left', size: 5.1, weight: 700, color: '#ffffff' })
        ]),
        ...good.flatMap((t, i) => [
          icon(b, 'check', { name: '勾', cx: 58, cy: 97 + i * 8.5, a: 'b', size: 5, color: '#ffffff', sw: 0.75 }),
          text(b, t, { name: `现在 ${i + 1}`, x: 63.5, y: 97 + i * 8.5, a: 'b', pin: 'left', size: 5.1, weight: 700, color: '#ffffff' })
        ]),
        path(b, 'M0 11.5L7 0H84L91 11.5L84 23H7Z', {
          name: '六边形牌子',
          x: 4,
          y: 124,
          w: 91,
          h: 23,
          a: 'b',
          vb: [91, 23],
          fill: 'rgba(14,11,8,0.85)',
          stroke: '#d9b25e',
          sw: 0.35,
          locked: true
        }),
        text(b, '蜕变不是天赋\n而是选择', {
          name: '牌子文字',
          x: 49.5,
          y: 135.5,
          a: 'b',
          size: 8.8,
          fitW: 53,
          font: 'serif',
          weight: 900,
          color: '#f4d58a',
          color2: '#c9963c',
          lh: 1.25
        })
      ]
    })
  }
}

// 09 日落故事会：满版暖橙日落（远处城市、海面、站着的背影），白色两行小字、两行白色毛笔大字、一行小字，奶油色小牌子
const sunsetTalk: CoverPresetDef = {
  id: 'cv-d09',
  name: '日落之前 想和你聊聊',
  style: '日落故事会',
  tags: ['story', 'warm'],
  ref: 150,
  build: (b) =>
    makeSpec(b, {
      bg: '#b07a5a',
      photo: scene(
        {
          sky: ['#7a5a62', '#b07a6a', '#e2a066', '#f2b766', '#e8a35a'],
          clouds: { color: '#9a6a6a', y: 0.25, n: 12, seed: 7, opacity: 0.5, spread: 0.2 },
          glow: [{ x: 0.42, y: 0.82, r: 0.55, sy: 0.5, color: 'rgba(255,214,140,0.85)' }],
          skyline: { y: 0.875, h: 0.04, color: 'rgba(130,86,74,0.62)', seed: 5 },
          water: { y: 0.875, top: '#e6a66a', bottom: '#8a5a48', shine: 'rgba(255,230,180,0.85)', sunX: 0.42 },
          figures: [{ kind: 'stand', ...spot(b, 78, 156.6, 85, { a: 'b' }), tone: ['#2a1c18', '#d8c4b0'], rim: 'rgba(255,214,160,0.6)' }]
        },
        ...boardPx(b)
      ),
      layers: [
        band(b, { y: 0, y2: 92, fill: 'rgba(70,40,40,0.45)', fill2: 'rgba(70,40,40,0)' }),
        text(b, '每个故事\n都值得被看见', { name: '小标题', x: 43.5, y: 16.5, size: 6.6, fitW: 40, weight: 700, color: '#ffffff', lh: 1.5, shadow: 1 }),
        text(b, '日落之前', {
          name: '主标题',
          x: 40,
          y: 39.5,
          size: 15,
          fitW: 60,
          font: 'longcang',
          color: '#ffffff',
          stroke: '#ffffff',
          sw: 0.5,
          shadow: 1.5,
          shadowColor: 'rgba(80,40,30,0.55)'
        }),
        text(b, '想和你聊聊', {
          name: '主标题（第二行）',
          x: 46,
          y: 61,
          size: 16,
          fitW: 80,
          font: 'longcang',
          color: '#ffffff',
          stroke: '#ffffff',
          sw: 0.55,
          shadow: 1.5,
          shadowColor: 'rgba(80,40,30,0.55)'
        }),
        text(b, '真实 · 成长 · 感悟', { name: '副标题', x: 37.5, y: 80.5, size: 6, fitW: 49, weight: 700, color: '#ffffff', shadow: 1 }),
        text(b, '治愈系故事会', {
          name: '小牌子',
          x: 37.3,
          y: 112.5,
          a: 'c',
          size: 6.5,
          fitW: 39,
          weight: 800,
          color: '#3a2a1a',
          bg: 'rgba(250,236,204,0.88)',
          pad: 2.2,
          r: 1.2
        })
      ]
    })
}

export const SHEET4: CoverPresetDef[] = [growUp, lifeDiary, tenX, flowersBloom, sevenHabits, startLine, allIn, thenNow, sunsetTalk]
