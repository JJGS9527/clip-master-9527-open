/**
 * 封面预设 · 第三组（参考「排版参考1/封面」ksdrY：女性情绪 / 成长九张 —— 雨夜破防、米色日常、100 天逆袭、
 * 樱花治愈、黑金自律、紫金破圈、炫彩热血、365 天对比、日落灯串）。
 * 参考图上的错字照正确的写（不敢尝试 / 打破标签 / 全力以赴）。
 */
import { scene } from './art'
import { ICONS, type IconName } from './icons'
import {
  band,
  boardPx,
  brush,
  ellipse,
  full,
  icon,
  line,
  makeSpec,
  path,
  photo,
  rect,
  slotPx,
  spot,
  text,
  textWidth,
  type BoxOpt,
  type CoverPresetDef
} from './kit'

// 01 雨夜破防：满版雨夜大特写（湿发、冷蓝光），白色毛笔字 + 超大红色毛笔「坚强」、一行斜着的白字，底部红色笔刷写「看完破防了」+ 心碎
const tearsStrong: CoverPresetDef = {
  id: 'cv-c01',
  name: '泪水背后的坚强',
  style: '雨夜情绪',
  tags: ['dark'],
  ref: 157,
  build: (b) =>
    makeSpec(b, {
      bg: '#070b12',
      photo: scene(
        {
          sky: ['#0b1220', '#101b2c', '#0c1422', '#06090f'],
          glow: [
            { x: 0.5, y: 0.62, r: 0.62, color: 'rgba(96,126,168,0.4)' },
            { x: 0.12, y: 0.3, r: 0.38, color: 'rgba(58,98,150,0.32)' }
          ],
          bokeh: [
            { colors: ['#3d6aa8', '#5a86c4', '#2b4f80'], n: 26, seed: 4, r: [0.015, 0.05], blur: 9, opacity: 0.55 },
            { colors: ['#cfe2ff', '#9fc0ee', '#ffffff'], n: 90, seed: 9, r: [0.002, 0.007], blur: 1.2, opacity: 0.8 }
          ],
          figures: [{ kind: 'bust', ...spot(b, 50, 90, 100, { k: 0.38 }), tone: ['#3e4858', '#0a0e15'], rim: 'rgba(170,200,240,0.55)' }],
          rain: { n: 80, seed: 3, color: 'rgba(205,222,255,0.5)', angle: 102, len: [0.02, 0.06] },
          vignette: 0.55
        },
        ...boardPx(b)
      ),
      layers: [
        band(b, { y: 0, y2: 84, fill: 'rgba(4,7,12,0.74)', fill2: 'rgba(4,7,12,0)' }),
        band(b, { y: 118, y2: 157, a: 'b', fill: 'rgba(0,0,0,0)', fill2: 'rgba(0,0,0,0.55)' }),
        text(b, '泪水背后的', {
          name: '主标题',
          x: 49,
          y: 17,
          size: 15.6,
          fitW: 78,
          font: 'longcang',
          color: '#ffffff',
          stroke: '#ffffff',
          sw: 0.55,
          shadow: 1.5,
          shadowColor: 'rgba(0,0,0,0.7)'
        }),
        text(b, '坚强', {
          name: '主标题（强调）',
          x: 49.5,
          y: 46,
          size: 34,
          fitW: 69,
          font: 'longcang',
          color: '#e42424',
          stroke: '#e42424',
          sw: 1.1,
          shadow: 2,
          shadowColor: 'rgba(0,0,0,0.6)'
        }),
        text(b, '一个人的成长，藏着多少不为人知的眼泪', { name: '副标题', x: 49.5, y: 70, size: 4.6, fitW: 83, weight: 800, color: '#ffffff', rot: -4, shadow: 1.2 }),
        brush(b, { name: '红色笔刷', x: 8, y: 132.5, w: 84, h: 14, a: 'b', rot: -3, fill: '#d61f1f', fill2: '#b01414', angle: 90, seed: 6, locked: true }),
        text(b, '看完破防了', { name: '笔刷字', x: 19, y: 139.5, a: 'b', pin: 'left', size: 9.4, fitW: 47, weight: 900, color: '#ffffff', rot: -3 }),
        path(b, ICONS.heartBroken.d, { name: '心碎', x: 72, y: 134.2, w: 8, h: 8, a: 'b', fill: '#ff5470', stroke: '#ffffff', sw: 0.3, rot: -3 })
      ]
    })
}

// 02 米色日常：满版米色窗边（盘发侧脸、端着马克杯），上下米色渐隐，两行宋体大字（黑 / 金），太阳 + 一行小字，底部三个线稿图标
const slowLife: CoverPresetDef = {
  id: 'cv-c02',
  name: '慢下来，才是生活的主场',
  style: '米色日常',
  tags: ['warm', 'zen'],
  ref: 157.8,
  build: (b) => {
    const beige = 'rgba(242,233,219,'
    const brown = '#b07a35'
    const items: Array<[IconName, string, number]> = [
      ['heartLine', '读书', 18.5],
      ['cup', '咖啡', 48],
      ['sun', '散步', 77]
    ]
    return makeSpec(b, {
      bg: '#f1e7d8',
      photo: scene(
        {
          sky: ['#f3e9da', '#ecdcc6', '#e2cbac', '#d6ba96'],
          glow: [
            { x: 0.32, y: 0.5, r: 0.6, color: 'rgba(255,250,240,0.85)' },
            { x: 0.9, y: 0.55, r: 0.35, color: 'rgba(190,160,120,0.35)' }
          ],
          things: [
            { kind: 'books', ...spot(b, 4, 104, 30), color: '#d2b38e', color2: '#b8946c', accent: '#9c7650' },
            { kind: 'plant', ...spot(b, 92, 100, 42), color: '#d9c4a8', color2: '#bfa585' },
            { kind: 'mug', ...spot(b, 74, 125, 26, { grow: true }), color: '#f7f3ec', color2: '#d9cfc2', front: true }
          ],
          figures: [{ kind: 'profile', ...spot(b, 47, 138, 86, { grow: true }), tone: ['#4a362a', '#eadfcf'], rim: 'rgba(255,255,255,0.65)' }]
        },
        ...boardPx(b)
      ),
      layers: [
        band(b, { name: '上方米色', y: 0, y2: 68, fill: `${beige}0.97)`, fill2: `${beige}0)` }),
        band(b, { name: '下方米色', y: 116, y2: 157.8, a: 'b', fill: `${beige}0)`, fill2: `${beige}0.97)` }),
        text(b, '慢下来，才是', { name: '主标题', x: 49, y: 16, size: 10.7, fitW: 75, font: 'serif', weight: 900, color: '#1e1a16' }),
        text(b, '生活的主场', { name: '主标题（第二行）', x: 48.3, y: 32.5, size: 12.9, fitW: 64.5, font: 'serif', weight: 900, color: '#b98a3e' }),
        icon(b, 'sun', { name: '太阳', cx: 14.5, cy: 47, size: 8.5, color: brown, sw: 0.6 }),
        text(b, '治愈系日常 · 温柔每一刻', { name: '副标题', x: 23.5, y: 47, pin: 'left', size: 5, fitW: 59.5, weight: 700, color: '#3a3028' }),
        ...items.flatMap(([name, label, x]) => [
          icon(b, name, { name: `图标（${label}）`, cx: x, cy: 136.5, a: 'b', size: 9.5, color: brown, sw: 0.55 }),
          text(b, label, { name: `图标文字（${label}）`, x, y: 147.5, a: 'b', size: 5.2, weight: 700, color: '#2a2420' })
        ])
      ]
    })
  }
}

// 03 100 天逆袭：黑底，金色超大「100」压在抠图人像后面，左右金色小字（第 / 天逆袭）+ 皇冠，金色笔刷横幅、三条打勾清单、底部金字
const day100: CoverPresetDef = {
  id: 'cv-c03',
  name: '第100天逆袭',
  style: '黑金挑战',
  tags: ['fire', 'lux'],
  ref: 157.2,
  build: (b) => {
    const gold = '#f2b937'
    const gold2 = '#c98a1c'
    // 抠图格比人宽（人在中间偏右），肩膀不会被格子边切出一道竖边；身子往下压暗进黑底
    const cut: BoxOpt = { x: 14, y: 14, w: 86, y2: 108, a2: 'c' }
    const checks = ['改变思维', '执行到位', '持续坚持']
    return makeSpec(b, {
      bg: '#050505',
      layers: [
        ellipse(b, { name: '背光', x: 30, y: 6, w: 76, h: 84, fill: 'rgba(96,72,36,0.38)', fill2: 'rgba(96,72,36,0)', radial: true }),
        // Anton 的数字压在基线上、比文字框中心高一截：框中心放低一点，数字落在 y 8.5 ~ 70
        text(b, '100', { name: '大数字', x: 48, y: 48.5, size: 74, fitW: 77, ls: -4.5, font: 'anton', color: '#f8cf55', color2: '#c58b1f' }),
        photo(
          b,
          scene(
            { sky: [], figures: [{ kind: 'bustMale', x: 0.5, y: 0.96, h: 0.883, tone: ['#4a3d36', '#070606'], rim: 'rgba(255,210,140,0.5)' }] },
            ...slotPx(b, cut)
          ),
          { name: '人像（抠图 PNG 效果最好）', ...cut, fit: 'contain' }
        ),
        rect(b, { name: '底部压暗', x: 12, y: 84, w: 88, y2: 104, a: 'c', a2: 'c', fill: 'rgba(5,5,5,0)', fill2: 'rgba(5,5,5,1)' }),
        rect(b, { name: '底部压暗', x: 12, y: 104, w: 88, y2: 109, a: 'c', a2: 'c', fill: 'rgba(5,5,5,1)' }),
        icon(b, 'crown', { name: '皇冠', cx: 7.8, cy: 49.5, size: 10.5, color: '#f8d061', color2: gold2 }),
        text(b, '第', { name: '小字（第）', x: 8.3, y: 62.5, size: 10.5, weight: 900, color: gold }),
        text(b, '天', { name: '小字（天）', x: 91, y: 51.5, size: 10, weight: 900, color: gold }),
        text(b, '逆袭', { name: '小字（逆袭）', x: 87.5, y: 64, size: 10, fitW: 19, weight: 900, color: gold }),
        brush(b, { name: '金色笔刷', x: 1, y: 80, w: 98, h: 14, a: 'c', rot: -2, fill: '#e8b041', fill2: '#c98f22', angle: 90, seed: 9, locked: true }),
        text(b, '普通人也能逆风翻盘', { name: '横幅', x: 46.5, y: 87, a: 'c', size: 7.8, fitW: 71, weight: 900, color: '#1a1206', rot: -2 }),
        ...checks.flatMap((t, i) => [
          icon(b, 'checkCircle', { name: '打勾', cx: 10.5, cy: 106.3 + i * 11.5, a: 'b', size: 7.5, color: gold, sw: 0.55 }),
          text(b, t, { name: `清单 ${i + 1}`, x: 18, y: 106.3 + i * 11.5, a: 'b', pin: 'left', size: 6.25, weight: 800, color: '#ffffff' })
        ]),
        text(b, '挑战100天，遇见更好的自己', { name: '底部文字', x: 47.8, y: 145.5, a: 'b', size: 6.4, fitW: 82.5, weight: 900, color: gold })
      ]
    })
  }
}

// 04 樱花治愈：满版樱花雾景（低头的侧脸），白色 / 墨绿两行毛笔字，粉心 + 两行小字，底部三个线稿图标
const slowWalk: CoverPresetDef = {
  id: 'cv-c04',
  name: '慢慢走 比较快',
  style: '樱花治愈',
  tags: ['warm'],
  ref: 150.2,
  build: (b) => {
    const ink = '#333333'
    const items: Array<[IconName, string, number]> = [
      ['breath', '深呼吸', 18],
      ['hug', '放过自己', 47.5],
      ['heartLine', '相信时间', 77.5]
    ]
    const petals = ['#f6c6d2', '#f3b3c4', '#fbdde4', '#f7d0da']
    return makeSpec(b, {
      bg: '#e2ddd6',
      photo: scene(
        {
          sky: ['#d9d3cd', '#d0d3c8', '#c9cfc2', '#dcd8d0'],
          glow: [{ x: 0.5, y: 0.45, r: 0.6, color: 'rgba(255,255,255,0.8)' }],
          bokeh: { colors: ['#9fb38f', '#b9c7a8', '#f2c8d2'], n: 22, seed: 6, r: [0.03, 0.08], blur: 16, opacity: 0.55 },
          branches: [
            { points: [[-0.02, 0.06], [0.14, 0.05], [0.3, 0.1], [0.42, 0.06]], w: 0.008, color: '#6b4a3a' },
            { points: [[1.02, 0.2], [0.9, 0.24], [0.8, 0.32]], w: 0.007, color: '#6b4a3a' },
            { points: [[-0.02, 0.62], [0.12, 0.6], [0.26, 0.66], [0.34, 0.74]], w: 0.008, color: '#6b4a3a' }
          ],
          blossoms: [
            { n: 34, seed: 3, x: [0, 0.45], y: [0, 0.16], r: [0.022, 0.042], colors: petals },
            { n: 16, seed: 7, x: [0.76, 1], y: [0.14, 0.42], r: [0.02, 0.038], colors: petals },
            { n: 18, seed: 13, x: [0, 1], y: [0, 0.9], r: [0.03, 0.055], colors: petals, blur: 7, opacity: 0.55 },
            { n: 34, seed: 11, x: [0, 0.4], y: [0.56, 0.86], r: [0.03, 0.052], colors: petals, front: true }
          ],
          figures: [{ kind: 'profile', flip: true, ...spot(b, 63, 134, 74), tone: ['#2b2a2e', '#ebe9e3'], rim: 'rgba(255,255,255,0.75)' }]
        },
        ...boardPx(b)
      ),
      layers: [
        band(b, { y: 0, y2: 62, fill: 'rgba(250,248,245,0.45)', fill2: 'rgba(250,248,245,0)' }),
        band(b, { y: 106, y2: 150.2, a: 'b', fill: 'rgba(243,241,236,0)', fill2: 'rgba(243,241,236,0.92)' }),
        text(b, '慢慢走', {
          name: '主标题',
          x: 46.5,
          y: 24.5,
          size: 22,
          fitW: 67,
          font: 'longcang',
          color: '#ffffff',
          stroke: '#ffffff',
          sw: 0.7,
          shadow: 2,
          shadowColor: 'rgba(50,50,50,0.5)'
        }),
        text(b, '比较快', { name: '主标题（第二行）', x: 50.5, y: 46.5, size: 18, fitW: 55, font: 'longcang', color: '#2e4a32', stroke: '#2e4a32', sw: 0.6 }),
        icon(b, 'heart', { name: '爱心', cx: 12, cy: 64, size: 7, color: '#e8608a' }),
        text(b, '给心灵放个假，\n花开自然来', { name: '副标题', x: 18, y: 68, pin: 'left', size: 5, fitW: 36, weight: 700, color: '#2b2b2b', lh: 1.55 }),
        ...items.flatMap(([name, label, x]) => [
          icon(b, name, { name: `图标（${label}）`, cx: x, cy: 126.5, a: 'b', size: 12, color: ink, sw: 0.55 }),
          text(b, label, { name: `图标文字（${label}）`, x, y: 138.5, a: 'b', size: 5, weight: 700, color: ink })
        ])
      ]
    })
  }
}

// 05 黑金自律：黑底，右边侧脸人像 + 一道金色弧线，左边白 / 金宋体大字、英文小字和花体线，三个金圈图标、英文金句、底部饰线
const selfDiscipline: CoverPresetDef = {
  id: 'cv-c05',
  name: '掌控自己 自律成瘾',
  style: '黑金自律',
  tags: ['lux', 'fire'],
  ref: 150.8,
  build: (b) => {
    const gold = '#e2b04f'
    const gold2 = '#b98428'
    const box: BoxOpt = { x: 40, y: 0, w: 60, y2: 118, a2: 'c' }
    const items: Array<[IconName, string, number]> = [
      ['heart', '早睡早起', 17],
      ['castle', '拒绝拖延', 45.5],
      ['star', '持续成长', 73.5]
    ]
    return makeSpec(b, {
      bg: '#060505',
      layers: [
        photo(
          b,
          scene(
            {
              sky: ['#150f0b', '#1e160f', '#0d0a08'],
              glow: [{ x: 0.62, y: 0.36, r: 0.55, color: 'rgba(214,150,80,0.38)' }],
              figures: [{ kind: 'profile', x: 0.56, y: 1.02, h: 0.8, tone: ['#6a4c38', '#0f0b09'], rim: 'rgba(255,205,140,0.6)' }]
            },
            ...slotPx(b, box)
          ),
          { name: '人像', ...box }
        ),
        rect(b, { name: '左侧渐隐', x: 38, y: 0, w: 26, y2: 118, a2: 'c', fill: 'rgba(6,5,5,1)', fill2: 'rgba(6,5,5,0)', angle: 90 }),
        rect(b, { name: '下方渐隐', x: 38, y: 86, w: 62, y2: 118.5, a: 'c', a2: 'c', fill: 'rgba(6,5,5,0)', fill2: 'rgba(6,5,5,1)' }),
        path(b, 'M20 0A56.6 56.6 0 0 1 29 103', { name: '金色弧线', x: 40, y: 0, w: 60, y2: 110, a2: 'c', vb: [60, 110], stroke: gold, sw: 0.35, locked: true }),
        icon(b, 'crown', { name: '皇冠', cx: 49.5, cy: 8.5, size: 13, color: '#f6d27a', color2: gold2 }),
        text(b, '掌控自己', { name: '主标题', x: 5, y: 20.5, pin: 'left', size: 11, fitW: 44, font: 'serif', weight: 900, color: '#ffffff' }),
        text(b, '掌控未来', { name: '主标题（第二行）', x: 5, y: 35, pin: 'left', size: 11, fitW: 44, font: 'serif', weight: 900, color: gold }),
        text(b, '自律成瘾', { name: '大标题', x: 5, y: 61, pin: 'left', size: 14, fitW: 57, font: 'serif', weight: 900, color: '#f2c766', color2: gold2 }),
        text(b, 'SELF-DISCIPLINE', { name: '英文小字', x: 5, y: 77.5, pin: 'left', size: 4, fitW: 56, ls: 1.4, weight: 600, color: gold }),
        path(b, 'M0 22C8 18 18 13 26 9C29 7.5 30.5 5 29.5 3.5C28.5 2 26.5 3 27 5.5C27.5 8 29 10 31.5 11', {
          name: '花体线',
          x: 0,
          y: 78,
          w: 34,
          h: 24,
          vb: [34, 24],
          stroke: gold,
          sw: 0.3,
          locked: true
        }),
        ...items.flatMap(([name, label, x]) => [
          ellipse(b, { name: `金圈（${label}）`, x: x - 8, y: 102.5, w: 16, a: 'b', stroke: gold, sw: 0.45 }),
          icon(b, name, { name: `图标（${label}）`, cx: x, cy: 110.5, a: 'b', size: 9.5, color: '#f2c766', color2: gold2 }),
          text(b, label, { name: `图标文字（${label}）`, x, y: 124.5, a: 'b', size: 5, weight: 800, color: '#ffffff' })
        ]),
        text(b, 'Discipline Today, Freedom Tomorrow', {
          name: '英文金句',
          x: 49,
          y: 137.5,
          a: 'b',
          size: 6,
          fitW: 86,
          font: 'cormorant',
          weight: 500,
          color: gold,
          stroke: gold,
          sw: 0.12
        }),
        line(b, { x1: 21, y1: 145.5, x2: 44, y2: 145.5, a: 'b', color: gold, sw: 0.25 }),
        line(b, { x1: 56, y1: 145.5, x2: 79, y2: 145.5, a: 'b', color: gold, sw: 0.25 }),
        icon(b, 'diamondSmall', { name: '饰线菱形', cx: 50, cy: 145.5, a: 'b', size: 5.5, color: gold }),
        icon(b, 'diamondSmall', { name: '饰线菱形', cx: 45.2, cy: 145.5, a: 'b', size: 2, color: gold }),
        icon(b, 'diamondSmall', { name: '饰线菱形', cx: 54.8, cy: 145.5, a: 'b', size: 2, color: gold })
      ]
    })
  }
}

// 06 紫金破圈：深紫底，右上火苗小标签，白色大字 + 金色毛笔「最酷」，右边金圈圆形人像（出画），金色描边胶囊、三条火苗清单、底部白字
const undefinedLife: CoverPresetDef = {
  id: 'cv-c06',
  name: '不被定义的人生 最酷',
  style: '紫金破圈',
  tags: ['dark', 'fire'],
  ref: 150.3,
  build: (b) => {
    const gold = '#f0b847'
    const circle: BoxOpt = { x: 42, y: 42, w: 72, a: 'c' }
    const list = ['打破标签', '发现热爱', '成为自己想成为的人']
    return makeSpec(b, {
      bg: '#150a22',
      layers: [
        full(b, { name: '底色渐变', fill: '#1a0c2c', fill2: '#2b1344', angle: 160 }),
        ellipse(b, { name: '紫色光晕', x: 30, y: 26, w: 92, h: 104, a: 'c', fill: 'rgba(150,64,214,0.4)', fill2: 'rgba(150,64,214,0)', radial: true }),
        photo(
          b,
          scene(
            {
              sky: ['#3a2350', '#24143a'],
              glow: [{ x: 0.42, y: 0.4, r: 0.5, color: 'rgba(190,140,230,0.45)' }],
              figures: [{ kind: 'bust', x: 0.42, y: 1.02, h: 0.92, tone: ['#5a4268', '#160c20'], rim: 'rgba(255,220,240,0.5)' }]
            },
            ...slotPx(b, circle)
          ),
          { name: '人像（圆形）', ...circle, circle: true, stroke: gold, sw: 0.45 }
        ),
        icon(b, 'fire', { name: '火苗', cx: 57, cy: 11.5, size: 8, color: '#ffd05a', color2: '#f0861c', angle: 0 }),
        text(b, '破圈成长', { name: '小标签', x: 63, y: 11.5, pin: 'left', size: 7, fitW: 29, weight: 800, color: gold }),
        text(b, '不被定义的人生', { name: '主标题', x: 5, y: 29, pin: 'left', size: 11.4, fitW: 80, weight: 900, color: '#ffffff' }),
        text(b, '最酷', {
          name: '大标题',
          x: 3.5,
          y: 54,
          pin: 'left',
          size: 24,
          fitW: 49,
          font: 'longcang',
          color: '#ffd36a',
          color2: '#e29a2a',
          stroke: '#f0b847',
          sw: 0.85
        }),
        text(b, '活出自己的光', {
          name: '描边胶囊',
          x: 4.5,
          y: 86.5,
          a: 'b',
          pin: 'left',
          size: 5.7,
          fitW: 34,
          weight: 800,
          color: gold,
          bg: 'rgba(20,10,30,0.45)',
          pad: 2.2,
          r: 1.2,
          bgStroke: gold,
          bgSw: 0.35
        }),
        ...list.flatMap((t, i) => {
          const y = 101.5 + i * 12.2
          return [
            ellipse(b, { name: '金圈', x: 6, y: y - 3.5, w: 7, a: 'b', stroke: gold, sw: 0.35 }),
            icon(b, 'fire', { name: '火苗', cx: 9.5, cy: y, a: 'b', size: 3.8, color: gold }),
            text(b, t, { name: `清单 ${i + 1}`, x: 16.5, y, a: 'b', pin: 'left', size: 5.3, weight: 800, color: '#ffffff' })
          ]
        }),
        text(b, '你不是别人故事的配角', { name: '底部文字', x: 42.5, y: 141, a: 'b', size: 6, fitW: 66, ls: 0.5, weight: 800, color: '#ffffff' })
      ]
    })
  }
}

// 07 炫彩热血：玫红 → 紫的渐变底 + 左下橙光，抠图笑脸人像，白黄两色标题、白色 / 黄色毛笔大字，三个霓虹圈图标，底部渐变条
const hotYouth: CoverPresetDef = {
  id: 'cv-c07',
  name: '热血青春 就现在',
  style: '炫彩燃系',
  tags: ['fire'],
  ref: 149,
  build: (b) => {
    const yellow = '#ffd51f'
    const head = '释放你的'
    const size = Math.round((82 / Math.max(1e-6, textWidth(`${head}无限可能`, 1, 'sans', 900))) * 100) / 100 || 10.2
    const first = textWidth(head, size, 'sans', 900)
    const cut: BoxOpt = { x: 38, y: 30, w: 62, y2: 127.5, a2: 'b' }
    const rings: Array<{ x: number; label: string; glow: string }> = [
      { x: 16, label: '追梦', glow: '#ffb020' },
      { x: 41, label: '行动', glow: '#b04dff' },
      { x: 67, label: '蜕变', glow: '#ff5a2a' }
    ]
    return makeSpec(b, {
      bg: '#7a1fc0',
      layers: [
        full(b, { name: '底色渐变', fill: '#f0306a', fill2: '#6a24c8', angle: 90 }),
        ellipse(b, { name: '橙光', x: -40, y: 50, w: 100, h: 110, a: 'b', fill: 'rgba(255,140,30,0.95)', fill2: 'rgba(255,140,30,0)', radial: true }),
        ellipse(b, { name: '玫红光', x: -20, y: -20, w: 80, h: 70, fill: 'rgba(230,20,120,0.7)', fill2: 'rgba(230,20,120,0)', radial: true }),
        ellipse(b, { name: '紫光', x: 50, y: 20, w: 80, h: 90, a: 'c', fill: 'rgba(120,60,255,0.55)', fill2: 'rgba(120,60,255,0)', radial: true }),
        photo(
          b,
          scene(
            {
              sky: [],
              figures: [{ kind: 'profile', flip: true, x: 0.55, y: 1.0, h: 0.82, tone: ['#3a1f4a', '#c0407a'], rim: 'rgba(255,224,150,0.75)' }]
            },
            ...slotPx(b, cut)
          ),
          { name: '人像（抠图 PNG 效果最好）', ...cut, fit: 'contain' }
        ),
        text(b, head, { name: '小标题', x: 6, y: 13.5, pin: 'left', size, weight: 900, color: '#ffffff', shadow: 1, shadowColor: 'rgba(80,0,60,0.5)' }),
        text(b, '无限可能', { name: '小标题（强调）', x: 6 + first, y: 13.5, pin: 'left', size, weight: 900, color: yellow, shadow: 1, shadowColor: 'rgba(80,0,60,0.5)' }),
        text(b, '热血青春', {
          name: '主标题',
          x: 40.5,
          y: 36,
          size: 18,
          fitW: 73,
          font: 'longcang',
          color: '#ffffff',
          stroke: '#ffffff',
          sw: 0.65,
          rot: -3,
          shadow: 1.6,
          shadowColor: 'rgba(90,0,70,0.55)'
        }),
        text(b, '就现在！', {
          name: '主标题（第二行）',
          x: 35,
          y: 59.5,
          size: 15,
          fitW: 58,
          font: 'longcang',
          color: yellow,
          stroke: yellow,
          sw: 0.55,
          rot: -3,
          shadow: 1.6,
          shadowColor: 'rgba(90,0,70,0.55)'
        }),
        ...rings.flatMap((ring) => [
          ellipse(b, { name: `霓虹圈（${ring.label}）`, x: ring.x - 10.5, y: 81.5, w: 21, a: 'b', stroke: '#ffffff', sw: 0.7, shadow: 2.6, shadowColor: ring.glow, sy: 0 }),
          text(b, ring.label, { name: `图标文字（${ring.label}）`, x: ring.x, y: 108.5, a: 'b', size: 6, weight: 800, color: '#ffffff', shadow: 1 })
        ]),
        icon(b, 'flag', { name: '图标（追梦）', cx: 16.5, cy: 92, a: 'b', size: 10, color: '#ffffff', sw: 0.6 }),
        path(b, ICONS.bolt.d, { name: '图标（行动）', x: 36, y: 87, w: 10, h: 10, a: 'b', stroke: '#ffffff', sw: 0.55 }),
        icon(b, 'butterfly', { name: '图标（蜕变）', cx: 67, cy: 92, a: 'b', size: 10, color: '#ff9a2a', color2: '#ffd04a' }),
        band(b, { name: '底部渐变条', y: 127.5, y2: 149, a: 'b', fill: '#8a1fc8', fill2: '#ff6a1f', angle: 90, opacity: 0.94 }),
        text(b, '世界很大，敢闯才精彩！', { name: '底部文字', x: 7, y: 137.5, a: 'b', pin: 'left', size: 6.5, fitW: 72, weight: 900, color: '#ffffff' }),
        icon(b, 'bolt', { name: '闪电', cx: 88.5, cy: 137.5, a: 'b', size: 10, color: '#ffe14a', color2: '#ff9a1a' })
      ]
    })
  }
}

// 08 365 天对比：左边黑白、右边暖色两张人像，顶上「以前的我 / 现在的我」+ 两行小字，中间白色循环箭头圈「365天 蜕变」，底部白字 + 爱心
const days365: CoverPresetDef = {
  id: 'cv-c08',
  name: '以前的我 现在的我',
  style: '365天对比',
  tags: ['vs'],
  ref: 149.7,
  build: (b) => {
    const left: BoxOpt = { x: 0, y: 0, w: 49.6, y2: 149.7, a2: 'b' }
    const right: BoxOpt = { x: 50.4, y: 0, w: 49.6, y2: 149.7, a2: 'b' }
    return makeSpec(b, {
      bg: '#2a2a2a',
      // 两张照片不重叠：「现在」垫在下面，「模板填空」里（从上往下列）就是先「以前」后「现在」
      layers: [
        photo(
          b,
          scene(
            {
              sky: ['#d9b48c', '#c49a70', '#a87c56'],
              glow: [{ x: 0.5, y: 0.35, r: 0.6, color: 'rgba(255,236,210,0.55)' }],
              figures: [{ kind: 'bust', x: 0.48, y: 0.63, h: 0.32, tone: ['#3a2a22', '#e9dccb'], rim: 'rgba(255,255,255,0.55)' }]
            },
            ...slotPx(b, right)
          ),
          { name: '现在（右边照片）', ...right }
        ),
        photo(
          b,
          scene(
            {
              sky: ['#7a7a7a', '#5a5a5a', '#3e3e3e'],
              figures: [{ kind: 'bust', x: 0.52, y: 0.63, h: 0.32, tone: ['#2e2e2e', '#9a9a9a'], rim: 'rgba(255,255,255,0.35)' }]
            },
            ...slotPx(b, left)
          ),
          { name: '以前（左边照片）', ...left }
        ),
        rect(b, { name: '黑白（左）', ...left, fill: '#808080', blend: 'saturation' }),
        rect(b, { name: '分隔线', x: 49.6, y: 0, w: 0.8, y2: 149.7, a2: 'b', fill: 'rgba(255,255,255,0.8)' }),
        band(b, { y: 0, y2: 34, fill: 'rgba(0,0,0,0.35)', fill2: 'rgba(0,0,0,0)' }),
        band(b, { y: 116, y2: 149.7, a: 'b', fill: 'rgba(0,0,0,0)', fill2: 'rgba(0,0,0,0.6)' }),
        text(b, '以前的我', { name: '左标题', x: 24.5, y: 13.5, size: 8.2, fitW: 33, weight: 900, color: '#ffffff', shadow: 1.2 }),
        text(b, '现在的我', { name: '右标题', x: 74, y: 13.5, size: 8.2, fitW: 32, weight: 900, color: '#ffffff', shadow: 1.2 }),
        text(b, '自卑 / 迷茫 / 不敢尝试', { name: '左说明', x: 24.8, y: 23.5, size: 4.5, fitW: 42.5, weight: 700, color: '#ffffff', shadow: 1 }),
        text(b, '自信 / 清晰 / 全力以赴', { name: '右说明', x: 74.8, y: 23.5, size: 4.5, fitW: 40.5, weight: 700, color: '#ffffff', shadow: 1 }),
        ellipse(b, { name: '圈底', x: 36, y: 73.5, w: 27, a: 'c', fill: 'rgba(24,24,24,0.32)' }),
        icon(b, 'cycle', { name: '循环箭头', cx: 49.5, cy: 87, a: 'c', size: 40, color: '#ffffff', sw: 0.9 }),
        text(b, '365天', { name: '圈里大字', x: 50, y: 83.5, a: 'c', size: 8, fitW: 21, weight: 900, color: '#ffffff' }),
        text(b, '蜕变', { name: '圈里小字', x: 50, y: 93.5, a: 'c', size: 7, fitW: 14, weight: 900, color: '#ffffff' }),
        text(b, '坚持一下下，人生大不同', { name: '底部文字', x: 9, y: 138, a: 'b', pin: 'left', size: 6.6, fitW: 73, weight: 900, color: '#ffffff' }),
        icon(b, 'heart', { name: '爱心', cx: 88.5, cy: 137.5, a: 'b', size: 7, color: '#f6dcc0' })
      ]
    })
  }
}

/** 灯串上的三个灯泡（局部视框 60 × 26：中心 x、y，半径） */
const BULBS: Array<[number, number, number]> = [
  [7.5, 6.3, 1.5],
  [25, 13.3, 1.4],
  [40.5, 22.2, 1.5]
]

// 09 日落灯串：满版日落海边（栏杆前坐着的背影），右上一串暖光小灯，白 / 金两行大字、白色英文毛笔 Sunshine + 太阳线稿、白色毛笔「会来」
const sunshine: CoverPresetDef = {
  id: 'cv-c09',
  name: '那些年 Sunshine 会来',
  style: '日落灯串',
  tags: ['story', 'warm'],
  ref: 149,
  build: (b) =>
    makeSpec(b, {
      bg: '#2a1a16',
      photo: scene(
        {
          sky: ['#3a2a32', '#5e3a3a', '#a85a3a', '#e08a48', '#d07a40'],
          glow: [{ x: 0.42, y: 0.62, r: 0.62, sy: 0.35, color: 'rgba(255,170,90,0.75)' }],
          clouds: { color: '#5a3438', y: 0.42, n: 8, seed: 5, opacity: 0.45 },
          mountains: [{ y: 0.635, amp: 0.022, color: '#5a3a3a', color2: '#4a2e2e', seed: 4, jag: 0.3, n: 5 }],
          water: { y: 0.635, top: '#c87a48', bottom: '#3a2420', shine: 'rgba(255,214,150,0.8)', sunX: 0.42 },
          ground: { y: 0.8, top: '#2a1a14', bottom: '#120c0a' },
          figures: [{ kind: 'sitBack', ...spot(b, 73, 127, 64), silhouette: '#1c120e', rim: 'rgba(255,170,100,0.55)' }],
          vignette: 0.4
        },
        ...boardPx(b)
      ),
      layers: [
        band(b, { y: 0, y2: 86, fill: 'rgba(30,18,20,0.5)', fill2: 'rgba(30,18,20,0)' }),
        band(b, { y: 120, y2: 149, a: 'b', fill: 'rgba(0,0,0,0)', fill2: 'rgba(0,0,0,0.5)' }),
        path(b, 'M2 -1Q4.5 1.2 7.5 2.8Q16 7.5 25 11Q38 17 60 26M25 11Q40 3 60 -3M7.5 2.8V4.8M25 11V12M40.5 18V20.7', {
          name: '灯串',
          x: 54,
          y: 0,
          w: 60,
          h: 26,
          vb: [60, 26],
          stroke: '#24160f',
          sw: 0.3,
          locked: true
        }),
        path(b, BULBS.map(([x, y, r]) => `M${x + r} ${y}A${r} ${r} 0 1 1 ${x + r - 0.01} ${y}Z`).join(''), {
          name: '灯泡',
          x: 54,
          y: 0,
          w: 60,
          h: 26,
          vb: [60, 26],
          fill: '#fff3d6',
          shadow: 2.5,
          shadowColor: '#ffb347',
          sy: 0,
          locked: true
        }),
        text(b, '那些年，', { name: '小标题', x: 5, y: 14, pin: 'left', size: 8.5, fitW: 34, weight: 900, color: '#ffffff', shadow: 1 }),
        text(b, '治愈我们的瞬间', { name: '主标题', x: 5, y: 27.5, pin: 'left', size: 10, fitW: 71, weight: 900, color: '#f4b03c', shadow: 1 }),
        text(b, 'Sunshine', { name: '英文毛笔字', x: 5, y: 47, pin: 'left', size: 20, fitW: 69, font: 'dafoe', color: '#ffffff', stroke: '#ffffff', sw: 0.3, shadow: 1.2 }),
        icon(b, 'sun', { name: '太阳', cx: 84, cy: 42, size: 15, color: '#ffffff', sw: 0.9 }),
        text(b, '会来', { name: '毛笔大字', x: 5, y: 69.5, pin: 'left', size: 21, fitW: 42, font: 'longcang', color: '#ffffff', stroke: '#ffffff', sw: 0.8, shadow: 1.2 }),
        text(b, '生活虽有风雨，\n心中有光便不怕', { name: '副标题', x: 5, y: 94.5, pin: 'left', size: 5.2, fitW: 37.5, weight: 700, color: '#ffffff', lh: 1.6, shadow: 1 }),
        text(b, '记录温暖故事 · 传递正能量', { name: '底部文字', x: 7, y: 138, a: 'b', pin: 'left', size: 5.6, fitW: 73, weight: 800, color: '#ffffff' }),
        icon(b, 'heart', { name: '爱心', cx: 87.5, cy: 137.5, a: 'b', size: 7, color: '#f6d2a8' })
      ]
    })
}

export const SHEET3: CoverPresetDef[] = [tearsStrong, slowLife, day100, slowWalk, selfDiscipline, undefinedLife, hotYouth, days365, sunshine]
