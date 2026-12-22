/**
 * 封面预设 · 第十二组（参考「排版参考1/封面」sCKW7：十二个题材各一张 —— 情感故事、知识干货、悬疑烧脑、城市生活（竖版），
 * 热血励志、极简美学（横版 16:9），豪华品质、亲子成长、旅行探索、社会洞察、创意灵感、爽剧推荐（近方形的参考做成竖版：
 * 顶上大字、底部通栏，多出来的高度给照片）。
 * 每张卡左上角的题材名是合集标注，不做进封面，写在卡片的风格里。
 */
import { grain, scene } from './art'
import {
  band,
  boardPx,
  boltD,
  ellipse,
  fullImage,
  fullPath,
  icon,
  line,
  makeSpec,
  path,
  photo,
  rect,
  slotPx,
  spot,
  spread,
  text,
  textEnd,
  veinsD,
  type BoxOpt,
  type CoverPresetDef,
  type TextOpt
} from './kit'
import type { IconName } from './icons'

// 01 情感故事：满版雨夜（右上侧脸、远处虚化的灯），左边白 / 红 / 白三行粗字，斜贴的米色纸条，底部一行小字
const tooLate: CoverPresetDef = {
  id: 'cv-l01',
  name: '有些爱 来不及说再见',
  style: '情感故事 · 雨夜',
  tags: ['dark', 'story'],
  ref: 150,
  build: (b) => {
    const red = '#e8262a'
    const big = { pin: 'left' as const, weight: 900, shadow: 1.6, shadowColor: 'rgba(0,0,0,0.75)' }
    return makeSpec(b, {
      bg: '#0c0e14',
      photo: scene(
        {
          sky: ['#141820', '#1a1e28', '#0e1016', '#08090c'],
          bokeh: [
            { colors: ['#ffcf8a', '#ff9a6a', '#8ab4ff', '#ffffff'], n: 40, seed: 4, r: [0.02, 0.06], y: [0.55, 1], blur: 14, opacity: 0.5 },
            { colors: ['#ffd9a0', '#9ac0ff'], n: 20, seed: 9, r: [0.006, 0.02], y: [0.6, 1], blur: 4, opacity: 0.7 }
          ],
          figures: [{ kind: 'profile', flip: true, ...spot(b, 70, 34, 86, { k: 0.38, grow: true }), tone: ['#3a3a44', '#0e0e14'], rim: 'rgba(200,215,255,0.5)' }],
          rain: { n: 90, seed: 6, color: 'rgba(210,220,240,0.4)', angle: 102, len: [0.03, 0.07] },
          vignette: 0.45
        },
        ...boardPx(b)
      ),
      layers: [
        rect(b, { name: '左侧压暗', x: 0, y: 0, w: 70, y2: 150, a2: 'b', fill: 'rgba(8,9,12,0.7)', fill2: 'rgba(8,9,12,0)', angle: 90 }),
        text(b, '有些爱', { name: '主标题', x: 5.3, y: 28, size: 14, fitW: 43, color: '#ffffff', ...big }),
        text(b, '来不及说', { name: '主标题（强调）', x: 5.3, y: 46, size: 14.5, fitW: 58, color: red, ...big }),
        text(b, '再见', { name: '主标题（第三行）', x: 5.3, y: 66, size: 19, fitW: 39, color: '#ffffff', ...big }),
        text(b, '错过一刻，就是一辈子', {
          name: '米色纸条',
          x: 6,
          y: 110,
          a: 'b',
          pin: 'left',
          size: 5,
          fitW: 54,
          weight: 900,
          color: '#2a1a10',
          bg: '#efe2c6',
          pad: 2.2,
          r: 0.3,
          rot: -4,
          shadow: 1.2,
          shadowColor: 'rgba(0,0,0,0.5)'
        }),
        text(b, '真实故事 · 催泪短剧', { name: '底部文字', x: 5.3, y: 138.5, a: 'b', pin: 'left', size: 4.2, fitW: 40, weight: 700, color: '#e8e8ee' })
      ]
    })
  }
}

// 02 知识干货：深蓝底（右边戴眼镜的半身像），左边大脑 + 上涨柱状图线稿，蓝色小胶囊、白 / 黄 / 白三行粗字，底部四个圆圈图标 + 说明
const feynman: CoverPresetDef = {
  id: 'cv-l02',
  name: '费曼学习法 4步吃透任何知识',
  style: '知识干货 · 四步图标',
  tags: ['know'],
  ref: 150,
  build: (b) => {
    const cyan = '#5ac8ff'
    const person: BoxOpt = { x: 38, y: 32, w: 62, y2: 112, a: 'c', a2: 'b' }
    const steps: Array<{ icon: IconName; label: string }> = [
      { icon: 'brain', label: '理解' },
      { icon: 'layers', label: '简化' },
      { icon: 'cycle', label: '复述' },
      { icon: 'pen', label: '反思' }
    ]
    const xs = spread(4, 13, 87)
    return makeSpec(b, {
      bg: '#081428',
      layers: [
        rect(b, { name: '底色渐变', x: 0, y: 0, w: 100, y2: 150, a2: 'b', fill: '#0e2448', fill2: '#060e1e', angle: 0, locked: true }),
        ellipse(b, { name: '蓝色光晕', x: 30, y: 40, w: 80, h: 70, a: 'c', fill: 'rgba(40,120,255,0.35)', fill2: 'rgba(40,120,255,0)', radial: true }),
        photo(
          b,
          scene(
            { sky: [], figures: [{ kind: 'bustMale', x: 0.56, y: 1.0, h: 0.98, tone: ['#3a4250', '#0c1220'], rim: 'rgba(140,200,255,0.6)' }] },
            ...slotPx(b, person)
          ),
          { name: '人像（抠图 PNG 效果最好）', ...person, fit: 'contain' }
        ),
        icon(b, 'brain', { name: '大脑', cx: 14, cy: 88, a: 'c', size: 13, color: cyan, sw: 0.4, shadow: 1.6, shadowColor: '#2a8aff', sy: 0 }),
        icon(b, 'barChart', { name: '上涨图', cx: 30, cy: 98, a: 'c', size: 12, color: cyan, sw: 0.4, shadow: 1.6, shadowColor: '#2a8aff', sy: 0 }),
        text(b, '10分钟让你变聪明', { name: '蓝色胶囊', x: 8, y: 21, pin: 'left', size: 3.6, fitW: 30, weight: 800, color: '#ffffff', bg: '#2a6adf', pad: 1.4, r: 1 }),
        text(b, '费曼学习法', { name: '主标题', x: 8, y: 34, pin: 'left', size: 12, fitW: 60, weight: 900, color: '#ffffff', shadow: 1.2 }),
        text(b, '4步吃透', { name: '主标题（强调）', x: 8, y: 51, pin: 'left', size: 17, fitW: 66, weight: 900, color: '#ffd21f', shadow: 1.2 }),
        text(b, '任何知识', { name: '主标题（第三行）', x: 8, y: 68, pin: 'left', size: 12, fitW: 48, weight: 900, color: '#ffffff', shadow: 1.2 }),
        band(b, { y: 108, y2: 150, a: 'b', fill: 'rgba(6,14,30,0)', fill2: 'rgba(6,14,30,0.9)' }),
        ...steps.flatMap((s, i) => [
          ellipse(b, { name: `图标圈 ${i + 1}`, x: (xs[i] ?? 50) - 8, y: 113, w: 16, a: 'b', fill: 'rgba(10,30,60,0.8)', stroke: 'rgba(200,225,255,0.85)', sw: 0.3 }),
          icon(b, s.icon, { name: `图标 ${i + 1}`, cx: xs[i] ?? 50, cy: 121, a: 'b', size: 8.5, color: '#ffffff', sw: 0.4 }),
          text(b, s.label, { name: `图标说明 ${i + 1}`, x: xs[i] ?? 50, y: 138.5, a: 'b', size: 3.8, fitW: 8, weight: 800, color: '#ffffff' })
        ])
      ]
    })
  }
}

// 03 悬疑烧脑：暗红底，右边钉着的线索照片和交错的红线，正下方的脸，顶上白色毛笔「真相」+ 红色「只有一个」，底部红色通栏
const truthOnly: CoverPresetDef = {
  id: 'cv-l03',
  name: '真相只有一个（线索墙）',
  style: '悬疑烧脑 · 线索墙',
  tags: ['dark'],
  ref: 150,
  build: (b) => {
    const red = '#e8262a'
    const clue1: BoxOpt = { x: 72, y: 68, w: 22, h: 16, a: 'c', rot: 8 }
    const clue2: BoxOpt = { x: 4, y: 84, w: 18, h: 14, a: 'c', rot: -10 }
    const brushText = { font: 'longcang', shadow: 1.8, shadowColor: 'rgba(0,0,0,0.8)' }
    const clue = (seed: number): string =>
      scene(
        {
          sky: ['#8a8a88', '#5a5a58'],
          figures: [{ kind: seed % 2 ? 'bustMale' : 'bust', x: 0.5, y: 1.05, h: 0.9, tone: ['#3a3a3a', '#1a1a1a'] }]
        },
        ...slotPx(b, { x: 0, y: 0, w: 22, h: 16 })
      )
    return makeSpec(b, {
      bg: '#14070a',
      photo: scene(
        {
          sky: ['#2a0a0e', '#1e080a', '#0e0406'],
          glow: [{ x: 0.5, y: 0.7, r: 0.5, color: 'rgba(200,40,40,0.3)' }],
          figures: [{ kind: 'bust', ...spot(b, 50, 100, 92, { k: 0.38, grow: true }), tone: ['#4a3236', '#0e0608'], rim: 'rgba(255,170,160,0.45)' }],
          vignette: 0.55
        },
        ...boardPx(b)
      ),
      layers: [
        fullPath(b, `M0 ${b.H * 0.18}L100 ${b.H * 0.42}M8 0L66 ${b.H * 0.62}M100 ${b.H * 0.1}L18 ${b.H * 0.56}M30 ${b.H * 0.7}L100 ${b.H * 0.3}`, {
          name: '红线',
          stroke: 'rgba(220,30,30,0.75)',
          sw: 0.25
        }),
        photo(b, clue(1), { name: '线索照片 1', ...clue1, stroke: '#f2f2ee', sw: 0.8, shadow: 1.2 }),
        photo(b, clue(2), { name: '线索照片 2', ...clue2, stroke: '#f2f2ee', sw: 0.8, shadow: 1.2 }),
        ellipse(b, { name: '图钉', x: 82, y: 67, w: 2.2, a: 'c', fill: red }),
        ellipse(b, { name: '图钉', x: 12, y: 83.5, w: 2.2, a: 'c', fill: red }),
        band(b, { y: 0, y2: 70, fill: 'rgba(14,4,6,0.6)', fill2: 'rgba(14,4,6,0)' }),
        text(b, '真相', { name: '主标题', x: 50, y: 30, size: 30, fitW: 64, color: '#ffffff', stroke: '#ffffff', sw: 0.55, ...brushText }),
        text(b, '只有一个', { name: '主标题（第二行）', x: 50, y: 53, size: 15, fitW: 70, color: red, stroke: red, sw: 0.45, ...brushText }),
        band(b, { name: '红色通栏', y: 133, y2: 150, a: 'b', fill: '#c8141a', fill2: '#8a0a0e' }),
        icon(b, 'fire', { name: '火', cx: 13, cy: 141.5, a: 'b', size: 6, color: '#ffb02a', color2: '#ff5a1a' }),
        text(b, '连续反转  看到最后！', { name: '通栏文字', x: 18, y: 141.5, a: 'b', pin: 'left', size: 5, fitW: 62, weight: 900, color: '#ffffff' })
      ]
    })
  }
}

// 04 城市生活：满版窗边咖啡馆（捧着杯子的人、绿植、桌上的书和杯子），左上黑色毛笔大字 + 小字，右边绿色圆章，底部压暗写一行白字
const slowCity: CoverPresetDef = {
  id: 'cv-l04',
  name: '慢下来 也很好',
  style: '城市生活 · 窗边咖啡',
  tags: ['warm', 'daily'],
  ref: 150,
  build: (b) =>
    makeSpec(b, {
      bg: '#e8dcc8',
      photo: scene(
        {
          sky: ['#f4ece0', '#ece0cc', '#d8c6aa'],
          glow: [{ x: 0.25, y: 0.35, r: 0.55, color: 'rgba(255,252,240,0.9)' }],
          rays: { color: 'rgba(255,250,236,0.45)', n: 3, seed: 5, angle: 22 },
          bokeh: { colors: ['#7a9a5a', '#9ab878', '#5a7a44'], n: 18, seed: 3, r: [0.03, 0.07], x: [0, 0.3], y: [0.3, 0.7], blur: 8, opacity: 0.7 },
          ground: { y: 0.8, top: '#b48a5e', bottom: '#8a6440' },
          things: [
            { kind: 'plant', ...spot(b, 10, 120, 30, { a: 'b' }), color: '#e8dccb', color2: '#c4b49a' },
            { kind: 'books', ...spot(b, 26, 152, 10, { a: 'b' }), color: '#f2ece0', color2: '#d8ccb8', accent: '#b89a74' },
            { kind: 'mug', ...spot(b, 46, 150, 12, { a: 'b' }), color: '#f4f0ea', color2: '#cfc6b8' }
          ],
          figures: [{ kind: 'bust', ...spot(b, 66, 140, 74, { a: 'b' }), tone: ['#4a3a30', '#e8dccb'], rim: 'rgba(255,250,240,0.7)' }]
        },
        ...boardPx(b)
      ),
      layers: [
        band(b, { y: 0, y2: 70, fill: 'rgba(246,240,230,0.7)', fill2: 'rgba(246,240,230,0)' }),
        text(b, '慢下来', { name: '主标题', x: 6.4, y: 30, pin: 'left', size: 25, fitW: 75, font: 'longcang', color: '#141210', stroke: '#141210', sw: 0.5 }),
        text(b, '也很好', { name: '副标题', x: 12, y: 52, pin: 'left', size: 11, fitW: 33, font: 'longcang', color: '#141210', stroke: '#141210', sw: 0.3 }),
        ellipse(b, { name: '绿色圆章', x: 76, y: 91, w: 19, a: 'b', fill: '#3e7a4a', stroke: '#ffffff', sw: 0.4 }),
        text(b, '治愈\n系生活', { name: '圆章文字', x: 85.5, y: 100.5, a: 'b', size: 3.8, fitW: 11, weight: 900, color: '#ffffff', lh: 1.2 }),
        band(b, { y: 122, y2: 150, a: 'b', fill: 'rgba(30,20,12,0)', fill2: 'rgba(30,20,12,0.7)' }),
        text(b, '一杯咖啡 · 一本书 · 一段好时光', { name: '底部文字', x: 50, y: 141, a: 'b', size: 4.4, fitW: 74, weight: 800, color: '#ffffff' })
      ]
    })
}

// 05 热血励志（横版）：暗底橙色火星光轨（中间奔跑的人），左边白色斜体超粗大字 + 橙色渐变「就很酷！」，底部描边胶囊
const neverGiveUp: CoverPresetDef = {
  id: 'cv-l05',
  name: '不服输 就很酷！',
  style: '热血励志 · 火星光轨',
  tags: ['fire', 'wide'],
  wide: true,
  build: (b) => {
    const big = { pin: 'left' as const, weight: 900, italic: true, stroke: '#1a0a04', sw: 0.6, shadow: 1.4, shadowColor: 'rgba(0,0,0,0.7)' }
    const pill: TextOpt = {
      x: 7.5,
      y: 51,
      pin: 'left',
      size: 3.4,
      fitW: 46,
      weight: 800,
      color: '#ffffff',
      bg: 'rgba(10,6,4,0.65)',
      pad: 1.2,
      r: 3,
      bgStroke: 'rgba(255,255,255,0.75)',
      bgSw: 0.18
    }
    return makeSpec(b, {
      bg: '#0e0806',
      photo: scene(
        {
          sky: ['#1a0e08', '#2a140a', '#140a06'],
          glow: [{ x: 0.62, y: 0.55, r: 0.45, color: 'rgba(255,120,30,0.35)' }],
          streaks: [
            { n: 34, seed: 3, colors: ['#ff8a2a', '#ffb02a', '#ff5a1a'], angle: -18, len: [0.1, 0.3], w: [0.001, 0.004], y: [0.1, 1], glow: 4 },
            { n: 16, seed: 7, colors: ['#ffffff', '#ffd27a'], angle: -18, len: [0.05, 0.15], w: [0.001, 0.003], y: [0, 1], glow: 3 }
          ],
          bokeh: { colors: ['#ffb02a', '#ff6a1a', '#ffe08a'], n: 50, seed: 5, r: [0.002, 0.006], blur: 1, opacity: 0.9 },
          figures: [{ kind: 'stand', x: 0.8, y: 1.04, h: 0.98, tone: ['#3a2a20', '#0e0806'], rim: 'rgba(255,170,90,0.75)' }],
          vignette: 0.45
        },
        ...boardPx(b)
      ),
      layers: [
        text(b, '不服输', { name: '主标题', x: 2.6, y: 11, size: 17, fitW: 52, color: '#ffffff', ...big }),
        text(b, '就很酷！', { name: '主标题（强调）', x: 2.6, y: 28, size: 17.5, fitW: 70, color: '#ffc02a', color2: '#ff5a1a', ...big }),
        icon(b, 'fire', { name: '火', cx: 5.4, cy: 51, size: 3.6, color: '#ffb02a', color2: '#ff5a1a' }),
        text(b, '坚持97天，人生总会逆风翻盘', pill)
      ]
    })
  }
}

// 06 极简美学（横版）：米色墙面，右边哑光花瓶插一枝细枝，左边小字 + 细线、黑色宋体两行大字、一行小字、黑色胶囊
const minimalGuide: CoverPresetDef = {
  id: 'cv-l06',
  name: '极简生活指南',
  style: '极简美学 · 花瓶',
  tags: ['zen', 'wide'],
  wide: true,
  build: (b) => {
    const ink = '#1a1816'
    const small = { x: 6.5, y: 6.7, pin: 'left' as const, size: 3.2, fitW: 13, weight: 700, color: ink }
    return makeSpec(b, {
      bg: '#ece4d6',
      photo: scene(
        {
          sky: ['#f2ece2', '#ebe2d4', '#e2d6c4'],
          glow: [{ x: 0.3, y: 0.4, r: 0.5, color: 'rgba(255,252,246,0.9)' }],
          foliage: { n: 4, seed: 9, color: 'rgba(110,94,74,0.18)', x: [0.85, 1.1], y: [0, 0.4], size: 0.25, angle: 140, blur: 10 },
          ground: { y: 0.9, top: '#e2d6c2', bottom: '#d4c6ae' },
          things: [{ kind: 'stemVase', x: 0.78, y: 0.97, h: 0.88, color: '#3a3836', color2: '#141312', accent: '#5a4a3a' }]
        },
        ...boardPx(b)
      ),
      layers: [
        fullImage(grain(960, 540, { alpha: 0.08, freq: 0.9, seed: 7 }), { name: '纸纹', blend: 'multiply' }),
        text(b, '少即是多', small),
        line(b, { x1: textEnd('少即是多', small) + 1.5, y1: 6.7, x2: 40, y2: 6.7, color: 'rgba(26,24,22,0.7)', sw: 0.12 }),
        text(b, '极简生活\n指南', { name: '主标题', x: 6.5, y: 22.2, pin: 'left', size: 10, fitW: 41, font: 'serif', weight: 900, color: ink, lh: 1.15 }),
        text(b, '整理空间 · 整理内心 · 遇见更好的自己', { name: '副标题', x: 6.5, y: 38.4, pin: 'left', size: 2.8, fitW: 46, weight: 600, color: '#3a3632' }),
        text(b, '从今天开始，减去不必要的负重', { name: '黑色胶囊', x: 6.5, y: 47.5, pin: 'left', size: 2.9, fitW: 40, weight: 700, color: '#ffffff', bg: '#1a1816', pad: 1.4, r: 2.4 })
      ]
    })
  }
}

// 07 豪华品质：黑色大理石 + 金线，左下一块金表，顶上金色小字、两行金色粗字 + 皇冠、一行白字，底部金色通栏
const luxWatch: CoverPresetDef = {
  id: 'cv-l07',
  name: '低调有内涵的高级',
  style: '豪华品质 · 金表',
  tags: ['lux'],
  ref: 118,
  build: (b) => {
    const g1 = '#f6d98c'
    const g2 = '#c8953a'
    const title = { x: 6, y: 35.3, pin: 'left' as const, size: 15.5, fitW: 78, weight: 900, color: g1, color2: g2, lh: 1.13 }
    return makeSpec(b, {
      bg: '#0a0908',
      photo: scene(
        {
          sky: ['#1a1816', '#0e0d0c', '#060605'],
          glow: [{ x: 0.4, y: 0.7, r: 0.45, color: 'rgba(220,170,90,0.25)' }],
          things: [{ kind: 'watch', ...spot(b, 38, 104, 50, { a: 'b' }), color: '#d8aa4a', color2: '#141210', accent: '#0a0908' }],
          vignette: 0.4
        },
        ...boardPx(b)
      ),
      layers: [
        fullPath(b, veinsD(41, 8, b.H), { name: '大理石纹', stroke: 'rgba(170,170,170,0.12)', sw: 0.3 }),
        fullPath(b, veinsD(13, 7, b.H), { name: '金线', stroke: 'rgba(220,170,80,0.55)', sw: 0.2, shadow: 1, shadowColor: 'rgba(255,190,90,0.6)', sy: 0 }),
        text(b, '奢华 · 质感 · 稀缺', { name: '小标题', x: 6, y: 12.2, pin: 'left', size: 3.6, fitW: 32, weight: 700, color: '#e3b75e' }),
        text(b, '低调有内涵\n的高级', { name: '主标题', ...title }),
        icon(b, 'crown', { name: '皇冠', cx: 72, cy: 42, size: 11, color: g1, color2: g2, rot: 8 }),
        text(b, '一块好表，定义你的品味', { name: '副标题', x: 6, y: 57, pin: 'left', size: 3.6, fitW: 40, weight: 700, color: '#f2ead8' }),
        band(b, { name: '金色通栏', y: 105, y2: 118, a: 'b', fill: '#e8c060', fill2: '#b8862a' }),
        text(b, '限量发售 · 收藏级工艺', { name: '通栏文字', x: 50, y: 111.5, a: 'b', size: 4.4, fitW: 54, weight: 900, color: '#1a1206' })
      ]
    })
  }
}

// 08 亲子成长：满版暖色书房（埋头写字的孩子、小熊、书），左上黑色两行粗字 + 红色「每一次进步！」，底部米色通栏
const growTogether: CoverPresetDef = {
  id: 'cv-l08',
  name: '陪他长大 别错过每一次进步',
  style: '亲子成长 · 暖色书房',
  tags: ['warm'],
  ref: 118,
  build: (b) => {
    const ink = '#1a1410'
    return makeSpec(b, {
      bg: '#e8d4b4',
      photo: scene(
        {
          sky: ['#f0e2c8', '#e8d2ae', '#d8bc92'],
          glow: [{ x: 0.75, y: 0.3, r: 0.45, color: 'rgba(255,240,200,0.8)' }],
          ground: { y: 0.82, top: '#c49a68', bottom: '#9a7044' },
          things: [
            { kind: 'teddy', ...spot(b, 16, 96, 26, { a: 'b' }), color: '#c08a58', color2: '#8a5a34', accent: '#e8caa0' },
            { kind: 'books', ...spot(b, 36, 104, 9, { a: 'b' }), color: '#f2e8d4', color2: '#d4b890', accent: '#b88a5a' },
            { kind: 'openBook', ...spot(b, 62, 108, 30, { a: 'b' }), color: '#fbf6ec', color2: '#d8c8aa' }
          ],
          figures: [{ kind: 'bust', ...spot(b, 64, 96, 46, { a: 'b' }), tone: ['#3a2a20', '#e8a83a'], rim: 'rgba(255,240,210,0.7)' }]
        },
        ...boardPx(b)
      ),
      layers: [
        band(b, { y: 0, y2: 66, fill: 'rgba(246,236,218,0.8)', fill2: 'rgba(246,236,218,0)' }),
        text(b, '陪他长大，', { name: '主标题', x: 6.9, y: 19.6, pin: 'left', size: 12, fitW: 60, weight: 900, color: ink }),
        text(b, '别错过', { name: '主标题（第二行）', x: 6.9, y: 37, pin: 'left', size: 13, fitW: 39, weight: 900, color: ink }),
        text(b, '每一次进步！', { name: '主标题（强调）', x: 6.9, y: 55, pin: 'left', size: 10, fitW: 60, weight: 900, color: '#e3241b', stroke: '#ffffff', sw: 0.35 }),
        band(b, { name: '米色通栏', y: 106, y2: 118, a: 'b', fill: 'rgba(242,230,206,0.95)' }),
        text(b, '记录成长 · 陪伴是最长情的爱', { name: '通栏文字', x: 50, y: 112, a: 'b', size: 3.8, fitW: 58, weight: 800, color: '#3a2a1a' })
      ]
    })
  }
}

// 09 旅行探索：满版雪山湖景（右下背包的背影），顶上一行白色小字、两行白色粗字，底部蓝色通栏
const goTravel: CoverPresetDef = {
  id: 'cv-l09',
  name: '一场说走就走的旅行',
  style: '旅行探索 · 湖光山色',
  tags: ['story', 'travel'],
  ref: 118,
  build: (b) =>
    makeSpec(b, {
      bg: '#5a8ab8',
      photo: scene(
        {
          sky: ['#4a8ad0', '#7ab0e0', '#b8d6ee', '#dceaf4'],
          clouds: { color: '#ffffff', y: 0.22, n: 10, seed: 5, opacity: 0.85, spread: 0.2 },
          mountains: [
            { y: 0.62, amp: 0.22, color: '#e8eef4', color2: '#7a92a8', seed: 3, jag: 0.6, n: 6, haze: 'rgba(220,234,244,0.5)' },
            { y: 0.68, amp: 0.12, color: '#3a5a4a', color2: '#2a4a3a', seed: 8, jag: 0.5, n: 7 }
          ],
          water: { y: 0.68, top: '#2ab0c8', bottom: '#0a6a8a', shine: 'rgba(230,250,255,0.5)', sunX: 0.4 },
          ground: { y: 0.9, top: '#6a5a44', bottom: '#4a3e30' },
          figures: [{ kind: 'stand', ...spot(b, 70, 112, 44, { a: 'b' }), tone: ['#3a3430', '#d8ccb4'], rim: 'rgba(255,255,255,0.6)' }]
        },
        ...boardPx(b)
      ),
      layers: [
        band(b, { y: 0, y2: 50, fill: 'rgba(20,60,110,0.35)', fill2: 'rgba(20,60,110,0)' }),
        text(b, '去看看更大的世界 ·', { name: '小标题', x: 50, y: 9.5, size: 3.8, fitW: 36, weight: 800, color: '#ffffff', shadow: 1, shadowColor: 'rgba(0,30,60,0.6)' }),
        text(b, '一场说走\n就走的旅行', {
          name: '主标题',
          x: 48,
          y: 31,
          size: 15.3,
          fitW: 77,
          weight: 900,
          color: '#ffffff',
          lh: 1.19,
          shadow: 1.8,
          shadowColor: 'rgba(0,30,70,0.7)'
        }),
        band(b, { name: '蓝色通栏', y: 106, y2: 118, a: 'b', fill: 'rgba(16,64,128,0.94)' }),
        text(b, '遇见美景 · 遇见更好的自己', { name: '通栏文字', x: 50, y: 112, a: 'b', size: 4, fitW: 56, weight: 800, color: '#ffffff' })
      ]
    })
}

// 10 社会洞察：满版阴雨的街头人群（中间连帽衫的背影），左边三行白色粗字，底部橙色箭头横幅
const socialTruth: CoverPresetDef = {
  id: 'cv-l10',
  name: '99%的人都忽略的社会真相',
  style: '社会洞察 · 雨夜人群',
  tags: ['dark', 'know'],
  ref: 108,
  build: (b) =>
    makeSpec(b, {
      bg: '#14161a',
      photo: scene(
        {
          sky: ['#2a2e34', '#1e2126', '#121418'],
          bokeh: { colors: ['#ffd08a', '#ffffff', '#8ab0d8'], n: 30, seed: 4, r: [0.01, 0.035], y: [0.1, 0.5], blur: 8, opacity: 0.5 },
          figures: [
            { kind: 'stand', x: 0.12, y: 0.92, h: 0.5, silhouette: '#24272c' },
            { kind: 'stand', x: 0.28, y: 0.86, h: 0.4, silhouette: '#2a2d32' },
            { kind: 'stand', x: 0.82, y: 0.9, h: 0.48, silhouette: '#24272c' },
            { kind: 'stand', x: 0.95, y: 0.86, h: 0.42, silhouette: '#2a2d32' },
            { kind: 'bustMale', ...spot(b, 54, 108, 86, { a: 'b' }), tone: ['#3a3e44', '#0c0e10'], rim: 'rgba(200,210,225,0.4)' }
          ],
          rain: { n: 80, seed: 8, color: 'rgba(220,226,236,0.35)', angle: 100, len: [0.03, 0.07] },
          vignette: 0.5
        },
        ...boardPx(b)
      ),
      layers: [
        rect(b, { name: '左侧压暗', x: 0, y: 0, w: 66, y2: 108, a2: 'b', fill: 'rgba(10,12,14,0.7)', fill2: 'rgba(10,12,14,0)', angle: 90 }),
        text(b, '99%的人\n都忽略的\n社会真相', { name: '主标题', x: 4, y: 52, a: 'c', pin: 'left', size: 13.8, fitW: 56, weight: 900, color: '#ffffff', lh: 1.12, shadow: 1.6, shadowColor: 'rgba(0,0,0,0.7)' }),
        path(b, 'M0 0H86L96 6L86 12H0Z', { name: '橙色箭头', x: 0, y: 89, w: 78, h: 10, a: 'b', vb: [96, 12], fill: '#f07a1a', fill2: '#d8520e', angle: 90, locked: true }),
        text(b, '看清本质，才能少走弯路', { name: '横幅文字', x: 4, y: 94, a: 'b', pin: 'left', size: 4.4, fitW: 58, weight: 900, color: '#ffffff' })
      ]
    })
}

// 11 创意灵感：深色黑板底 + 白色粉笔涂鸦（右边伏案画画的人、右上发光灯泡），左上白色两行 + 黄色「是方法！」，一行小字，底部四个彩色方块图标
const inspiration: CoverPresetDef = {
  id: 'cv-l11',
  name: '灵感不是天赋 是方法！',
  style: '创意灵感 · 黑板涂鸦',
  tags: ['know'],
  ref: 100,
  build: (b) => {
    const chalk = 'rgba(255,255,255,0.55)'
    const tiles: Array<{ icon: IconName; label: string; bg: string; color: string; fill?: boolean }> = [
      { icon: 'heart', label: '观察', bg: '#f4f4f2', color: '#e8382a', fill: true },
      { icon: 'link', label: '联想', bg: '#e8382a', color: '#ffffff' },
      { icon: 'layers', label: '重组', bg: '#f2b81e', color: '#ffffff' },
      { icon: 'rocket', label: '实践', bg: '#2a7ae2', color: '#ffffff', fill: true }
    ]
    const xs = spread(4, 12, 78)
    return makeSpec(b, {
      bg: '#1a1c1e',
      photo: scene(
        {
          sky: ['#262a2c', '#1e2022', '#161819'],
          glow: [{ x: 0.85, y: 0.15, r: 0.25, color: 'rgba(255,210,90,0.35)' }],
          ground: { y: 0.78, top: '#e8e4dc', bottom: '#cfc8bc' },
          figures: [{ kind: 'bust', ...spot(b, 64, 80, 52, { a: 'b' }), tone: ['#2a2626', '#3a3a40'], rim: 'rgba(255,255,255,0.5)' }],
          things: [{ kind: 'pencils', ...spot(b, 88, 82, 14, { a: 'b' }), color: '#f2ede4', color2: '#cfc8bc' }]
        },
        ...boardPx(b)
      ),
      layers: [
        icon(b, 'sparkleLine', { name: '涂鸦', cx: 52, cy: 9, size: 6, color: chalk, sw: 0.3 }),
        icon(b, 'arrowHand', { name: '涂鸦', cx: 56, cy: 40, size: 9, color: chalk, sw: 0.3, rot: 40 }),
        icon(b, 'star', { name: '涂鸦', cx: 95, cy: 34, size: 3.5, color: chalk }),
        icon(b, 'cycle', { name: '涂鸦', cx: 70, cy: 12, size: 7, color: chalk, sw: 0.3 }),
        icon(b, 'heartLine', { name: '涂鸦', cx: 47, cy: 52, size: 5, color: chalk, sw: 0.3 }),
        icon(b, 'bulb', { name: '灯泡', cx: 86, cy: 14.7, size: 12, color: '#ffd21f', sw: 0.5, shadow: 2.4, shadowColor: '#ffb020', sy: 0 }),
        rect(b, { name: '便利贴', x: 76, y: 44, w: 9, h: 9, rot: 8, fill: '#ffe46a', shadow: 0.8, shadowColor: 'rgba(0,0,0,0.4)' }),
        text(b, '灵感\n不是天赋', { name: '主标题', x: 5.2, y: 22, pin: 'left', size: 10.8, fitW: 43.4, weight: 900, color: '#ffffff', lh: 1.32 }),
        text(b, '是方法！', { name: '主标题（强调）', x: 5.2, y: 44, pin: 'left', size: 12.2, fitW: 49, weight: 900, color: '#ffd21f' }),
        text(b, '5个创意技巧 · 激发无限可能', { name: '副标题', x: 5.2, y: 56.3, pin: 'left', size: 2.8, fitW: 40, weight: 700, color: '#f2f2f2' }),
        band(b, { y: 66, y2: 100, a: 'b', fill: 'rgba(22,24,26,0)', fill2: 'rgba(22,24,26,0.92)' }),
        ...tiles.flatMap((t, i) => [
          rect(b, { name: `方块 ${i + 1}`, x: (xs[i] ?? 50) - 6, y: 73, w: 12, a: 'b', r: 2.4, fill: t.bg }),
          icon(b, t.icon, { name: `图标 ${i + 1}`, cx: xs[i] ?? 50, cy: 79, a: 'b', size: 7, color: t.color, sw: 0.45 }),
          text(b, t.label, { name: `图标说明 ${i + 1}`, x: xs[i] ?? 50, y: 92, a: 'b', size: 3.2, fitW: 7, weight: 800, color: '#ffffff' })
        ])
      ]
    })
  }
}

// 12 爽剧推荐：深蓝底 + 几道发光闪电（顶上一张狠狠盯着的脸），白色一行粗字、青蓝渐变超大「顶流！」，一行小字，底部深蓝描边通栏
const topStar: CoverPresetDef = {
  id: 'cv-l12',
  name: '重生后我成了顶流！',
  style: '爽剧推荐 · 闪电',
  tags: ['fire', 'dark'],
  ref: 112,
  build: (b) => {
    const H = b.H
    return makeSpec(b, {
      bg: '#06122a',
      photo: scene(
        {
          sky: ['#0a1a3a', '#0e2250', '#081430', '#040a1a'],
          glow: [{ x: 0.5, y: 0.25, r: 0.5, color: 'rgba(60,140,255,0.35)' }],
          figures: [{ kind: 'bustMale', ...spot(b, 48, 24, 70, { k: 0.38, grow: true }), tone: ['#2e3a50', '#08101e'], rim: 'rgba(120,200,255,0.7)' }],
          vignette: 0.5
        },
        ...boardPx(b)
      ),
      layers: [
        fullPath(b, boltD(3, 6, 0, H * 0.4, 70) + boltD(8, 96, 0, H * 0.42, 105) + boltD(12, 20, H * 0.05, H * 0.3, 60), {
          name: '闪电',
          stroke: '#d8f0ff',
          sw: 0.3,
          shadow: 2.4,
          shadowColor: '#3aa8ff',
          sy: 0
        }),
        band(b, { y: 40, y2: 112, a: 'b', fill: 'rgba(4,10,26,0)', fill2: 'rgba(4,10,26,0.85)' }),
        text(b, '重生后我成了', { name: '主标题', x: 50, y: 59, a: 'b', size: 13.3, fitW: 80, weight: 900, color: '#ffffff', shadow: 1.6, shadowColor: 'rgba(0,0,0,0.8)' }),
        text(b, '顶流！', {
          name: '主标题（强调）',
          x: 51,
          y: 76,
          a: 'b',
          size: 16.4,
          fitW: 52,
          weight: 900,
          italic: true,
          color: '#8af4ff',
          color2: '#1a7aff',
          stroke: '#ffffff',
          sw: 0.4,
          shadow: 2.4,
          shadowColor: 'rgba(30,140,255,0.9)',
          sy: 0
        }),
        text(b, '打脸渣男 · 逆袭人生 · 爽感拉满', { name: '副标题', x: 50, y: 90.7, a: 'b', size: 3.2, fitW: 56, weight: 700, color: '#e8f0ff' }),
        rect(b, { name: '通栏', x: 4, y: 98.5, w: 92, h: 10, a: 'b', r: 0.8, fill: 'rgba(10,36,84,0.92)', stroke: 'rgba(90,170,255,0.9)', sw: 0.25 }),
        text(b, '第一集就上头！连刷不停', { name: '通栏文字', x: 50, y: 103.5, a: 'b', size: 4.4, fitW: 58, weight: 900, color: '#ffffff' })
      ]
    })
  }
}

export const SHEET12: CoverPresetDef[] = [
  tooLate,
  feynman,
  truthOnly,
  slowCity,
  neverGiveUp,
  minimalGuide,
  luxWatch,
  growTogether,
  goTravel,
  socialTruth,
  inspiration,
  topStar
]
