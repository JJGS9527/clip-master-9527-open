/**
 * 封面预设 · 第二组（参考「排版参考1/封面」JotWK：女性成长 / 治愈系九张 —— 暗调大字、米色杂志、21 天挑战、
 * 早晨日记、狠改变、圆形人像、知识逆袭、素颜对比、日落坚持）。
 */
import { grain, scene } from './art'
import {
  band,
  bandPath,
  boardPx,
  brush,
  dotsD,
  ellipse,
  full,
  fullImage,
  fullPath,
  icon,
  line,
  makeSpec,
  photo,
  slotPx,
  rect,
  text,
  textWidth,
  type CoverPresetDef
} from './kit'

// 01 蜕变逆袭：满版暗调近景人像（脸在右边），左边白 / 橙两行特粗大字、两行白字、橙色胶囊，底部火星
const riseUp: CoverPresetDef = {
  id: 'cv-b01',
  name: '蜕变逆袭',
  style: '暗调励志',
  tags: ['dark', 'fire'],
  ref: 151.2,
  build: (b) =>
    makeSpec(b, {
      bg: '#0e0a08',
      photo: scene(
        {
          sky: ['#140e0b', '#1d1411', '#0d0907'],
          glow: [{ x: 0.74, y: 0.4, r: 0.55, color: 'rgba(170,118,86,0.38)' }],
          figures: [
            { kind: 'bust', x: 0.7, y: 1.04, h: 0.98, tone: ['#4a362c', '#120c0a'], rim: 'rgba(255,196,150,0.6)' }
          ],
          vignette: 0.5
        },
        ...boardPx(b)
      ),
      layers: [
        rect(b, { name: '左侧压暗', x: 0, y: 0, w: 72, y2: b.ref, a2: 'b', fill: 'rgba(9,6,5,0.88)', fill2: 'rgba(9,6,5,0)', angle: 90 }),
        fullPath(b, dotsD(5, 70, [30, b.H - 48, 86, b.H - 2], 0.12, 0.42), {
          name: '火星',
          fill: '#ffb04a',
          shadow: 1.2,
          shadowColor: '#ff7a1e',
          sy: 0
        }),
        text(b, '蜕变', { name: '主标题', x: 7, y: 37, pin: 'left', size: 24, fitW: 48, weight: 900, color: '#ffffff', shadow: 1.2 }),
        text(b, '逆袭', { name: '主标题（第二行）', x: 7, y: 70.5, pin: 'left', size: 24, fitW: 48, weight: 900, color: '#f7a21d', color2: '#f08a12' }),
        text(b, '从今天起，\n活出想要的人生！', { name: '副标题', x: 7, y: 102.5, pin: 'left', size: 6, fitW: 50, weight: 800, color: '#ffffff', lh: 1.55, shadow: 1 }),
        text(b, '励志成长 ↗', {
          name: '标签',
          x: 7,
          y: 129.5,
          a: 'b',
          pin: 'left',
          size: 5.6,
          fitW: 31,
          weight: 900,
          color: '#1a1208',
          bg: '#f7a21d',
          pad: 2.7,
          r: 10
        })
      ]
    })
}

// 02 米色杂志：米色纸底，顶上细线小标题，两行深棕宋体大字 + 一行小字，右下陶瓷瓶干花（换图格），左下咖色胶囊
const beigeMagazine: CoverPresetDef = {
  id: 'cv-b02',
  name: '慢慢生活 也很闪耀',
  style: '米色杂志',
  tags: ['warm', 'zen'],
  ref: 151.2,
  build: (b) =>
    makeSpec(b, {
      bg: '#efe5d9',
      layers: [
        fullImage(grain(540, Math.round((540 * b.H) / 100), { alpha: 0.12, freq: 0.9, seed: 4 }), { name: '纸纹', blend: 'multiply' }),
        photo(
          b,
          scene({ sky: [], things: [{ kind: 'jar', x: 0.55, y: 0.995, h: 0.92, color: '#efe6dc', color2: '#c9b9a6', accent: '#caa676' }] }, ...slotPx(b, { x: 52, y: 52.2, w: 48, y2: b.ref, a: 'b', a2: 'b' })),
          { name: '右下配图（抠图 PNG 效果最好）', x: 52, y: 52.2, w: 48, y2: b.ref, a: 'b', a2: 'b', fit: 'contain' }
        ),
        line(b, { x1: 28, y1: 17.5, x2: 33, y2: 17.5, color: '#5a4a3a', sw: 0.3 }),
        line(b, { x1: 66, y1: 17.5, x2: 71, y2: 17.5, color: '#5a4a3a', sw: 0.3 }),
        text(b, '生活美学', { name: '小标题', x: 49.5, y: 17.5, size: 5, fitW: 26, ls: 0.6, weight: 600, color: '#3a3028' }),
        text(b, '慢慢生活\n也很闪耀', { name: '主标题', x: 11, y: 52, pin: 'left', size: 17.6, fitW: 70.5, font: 'serif', weight: 700, color: '#3a3028', lh: 1.31 }),
        text(b, '去成为更好的自己', { name: '副标题', x: 11, y: 82.5, pin: 'left', size: 6.4, fitW: 51.5, weight: 500, color: '#3a3028' }),
        text(b, '治愈系成长 ♥', { name: '标签', x: 7, y: 133, a: 'b', pin: 'left', size: 5.6, fitW: 36, weight: 800, color: '#ffffff', bg: '#8f7b6c', pad: 2.8, r: 10 })
      ]
    })
}

// 03 21 天挑战：黑底 + 右上玫红笔刷，右边抬头的侧脸人像，玫红立体大数字「21」+ 白色大字、玫红笔刷横幅，底部白字 + 金皇冠
const challenge21: CoverPresetDef = {
  id: 'cv-b03',
  name: '21天脱胎换骨',
  style: '挑战计划',
  tags: ['fire'],
  ref: 149.3,
  build: (b) =>
    makeSpec(b, {
      bg: '#0a0a0c',
      layers: [
        brush(b, { name: '玫红笔刷', x: 58, y: 14, w: 58, h: 10, rot: -58, fill: '#e3157c', seed: 3, opacity: 0.95, locked: true }),
        brush(b, { name: '玫红笔刷', x: 68, y: 22, w: 44, h: 6, rot: -60, fill: '#ff2a8f', seed: 8, opacity: 0.8, locked: true }),
        brush(b, { name: '玫红笔刷', x: 76, y: 4, w: 34, h: 4.5, rot: -52, fill: '#c0106a', seed: 12, opacity: 0.9, locked: true }),
        photo(
          b,
          scene(
            {
              sky: [],
              figures: [{ kind: 'profile', x: 0.56, y: 1.0, h: 0.62, tone: ['#4c3c44', '#1c181a'], rim: 'rgba(255,96,176,0.65)' }]
            },
            ...slotPx(b, { x: 42, y: 15.3, w: 58, y2: b.ref, a2: 'b' })
          ),
          { name: '人像（抠图 PNG 效果最好）', x: 42, y: 15.3, w: 58, y2: b.ref, a2: 'b', fit: 'contain' }
        ),
        rect(b, { name: '左侧压暗', x: 38, y: 0, w: 22, y2: b.ref, a2: 'b', fill: 'rgba(10,10,12,0.9)', fill2: 'rgba(10,10,12,0)', angle: 90 }),
        text(b, '21天挑战计划', { name: '小标题', x: 7, y: 13.5, pin: 'left', size: 6.2, fitW: 42, weight: 900, color: '#ffffff', rot: -4 }),
        text(b, '21', {
          name: '大数字',
          x: 6,
          y: 48,
          pin: 'left',
          size: 50,
          fitW: 46,
          font: 'anton',
          italic: true,
          color: '#ff4fae',
          color2: '#ff1784',
          sx: 1.4,
          sy: 1.4,
          shadowColor: '#7d0a44'
        }),
        text(b, '天脱胎换骨', { name: '主标题', x: 6, y: 85, pin: 'left', size: 15.6, fitW: 78, weight: 900, color: '#ffffff', rot: -3, shadow: 1 }),
        text(b, '自律 · 变美 · 变强', {
          name: '横幅',
          x: 6,
          y: 111,
          pin: 'left',
          size: 7,
          fitW: 64,
          weight: 900,
          color: '#ffffff',
          bg: '#e8197f',
          pad: 3,
          plate: 'brush',
          seed: 5,
          rot: -4
        }),
        text(b, '坚持21天，遇见更好的自己！', { name: '底部文字', x: 6, y: 134.5, a: 'b', pin: 'left', size: 5.6, fitW: 73, weight: 800, color: '#ffffff' }),
        icon(b, 'crown', { name: '皇冠', cx: 88.5, cy: 133, a: 'b', size: 8.5, color: '#f4c552', color2: '#c98a2a' })
      ]
    })
}

// 04 早晨日记：满版粉色窗光静物（咖啡、花），细线小标题、两行玫红毛笔字、一行小字，左下浅粉胶囊 + 小花
const morningDiary: CoverPresetDef = {
  id: 'cv-b04',
  name: '慢下来 生活更温柔',
  style: '粉色日记',
  tags: ['warm'],
  ref: 147.5,
  build: (b) => {
    const pill = '生活仪式感'
    const size = 5.4
    const tw = textWidth(pill, size, 'sans', 800)
    return makeSpec(b, {
      bg: '#f3d6d6',
      photo: scene(
        {
          sky: ['#f7e3e2', '#f2d2d3', '#e9c0c0'],
          glow: [{ x: 0.78, y: 0.3, r: 0.7, color: 'rgba(255,250,248,0.92)' }],
          rays: { color: 'rgba(255,252,250,0.55)', n: 4, seed: 3, angle: 26 },
          ground: { y: 0.72, top: '#dcb8a6', bottom: '#b99280' },
          things: [
            { kind: 'vase', x: 0.07, y: 0.76, h: 0.3, color: '#f5eef0', color2: '#c8b6ba', accent: '#fffaf2' },
            { kind: 'cup', x: 0.36, y: 0.8, h: 0.15, color: '#fdfbfa', color2: '#d9cdcb', accent: '#3a2216' }
          ]
        },
        ...boardPx(b)
      ),
      layers: [
        band(b, { y: 0, y2: 80, fill: 'rgba(250,236,236,0.6)', fill2: 'rgba(250,236,236,0)' }),
        line(b, { x1: 7.5, y1: 12, x2: 12.5, y2: 12, color: '#8a3a4a', sw: 0.3 }),
        line(b, { x1: 50.5, y1: 12, x2: 55.5, y2: 12, color: '#8a3a4a', sw: 0.3 }),
        text(b, '我的早晨日记', { name: '小标题', x: 31.5, y: 12, size: 5.2, fitW: 33, weight: 600, color: '#8a3a4a' }),
        text(b, '慢下来\n生活更温柔', {
          name: '主标题',
          x: 7.5,
          y: 41,
          pin: 'left',
          size: 15.5,
          fitW: 77.5,
          font: 'longcang',
          color: '#c0304e',
          stroke: '#c0304e',
          sw: 0.35,
          lh: 1.33
        }),
        text(b, '一杯咖啡 · 一段时光 · 一个更好的自己', { name: '副标题', x: 7, y: 69, pin: 'left', size: 4.6, fitW: 79, weight: 700, color: '#3a2a28' }),
        text(b, `${pill}　 `, { name: '标签', x: 6, y: 134.5, a: 'b', pin: 'left', size, weight: 800, color: '#4a3030', bg: 'rgba(250,228,230,0.94)', pad: 2.6, r: 10 }),
        icon(b, 'flower', { name: '小花', cx: 6 + 2.6 + tw + 3.3, cy: 134.5, a: 'b', size: 6, color: '#ee6f95' }),
        icon(b, 'flowerCore', { name: '花心', cx: 6 + 2.6 + tw + 3.3, cy: 134.5, a: 'b', size: 6, color: '#ffd36a' })
      ]
    })
  }
}

// 05 狠改变：黑底 + 右边仰头侧脸，左边白色「狠」、金色「改变」超大字，金色笔刷压「才有未来」，底部白字 + 钻石线稿
const bigChange: CoverPresetDef = {
  id: 'cv-b05',
  name: '狠改变 才有未来',
  style: '黑金大字',
  tags: ['fire', 'dark'],
  ref: 147.5,
  build: (b) =>
    makeSpec(b, {
      bg: '#0b0b0b',
      layers: [
        photo(
          b,
          scene(
            {
              sky: ['#151413', '#0c0c0c'],
              glow: [{ x: 0.5, y: 0.3, r: 0.6, color: 'rgba(120,100,88,0.32)' }],
              figures: [
                { kind: 'profile', x: 0.6, y: 1.0, h: 0.64, tone: ['#3a302a', '#0e0c0b'], rim: 'rgba(255,222,190,0.5)' }
              ]
            },
            ...slotPx(b, { x: 40, y: 10, w: 60, y2: b.ref, a2: 'b' })
          ),
          { name: '人像', x: 40, y: 10, w: 60, y2: b.ref, a2: 'b' }
        ),
        rect(b, { name: '左侧压暗', x: 38, y: 0, w: 26, y2: b.ref, a2: 'b', fill: 'rgba(11,11,11,1)', fill2: 'rgba(11,11,11,0)', angle: 90 }),
        brush(b, { name: '金色笔触', x: 42, y: 22, w: 31, h: 4, rot: -26, fill: '#e8b33a', seed: 7, locked: true }),
        brush(b, { name: '金色笔触', x: 51, y: 30, w: 22, h: 2.2, rot: -26, fill: '#f3c654', seed: 11, locked: true }),
        text(b, '不设限的人生', { name: '小标题', x: 7.5, y: 14, pin: 'left', size: 7, fitW: 44.5, weight: 900, color: '#ffffff' }),
        text(b, '狠', { name: '主标题', x: 7.5, y: 41, pin: 'left', size: 34, fitW: 33, weight: 900, color: '#f4f4f4' }),
        text(b, '改变', { name: '主标题（第二行）', x: 7, y: 79, pin: 'left', size: 27, fitW: 53, weight: 900, color: '#f4be38', color2: '#e5a11e' }),
        text(b, '才有未来', {
          name: '笔刷字条',
          x: 41,
          y: 107.5,
          size: 8.8,
          fitW: 46,
          weight: 900,
          color: '#1a1208',
          bg: '#e8b33a',
          pad: 6,
          plate: 'brush',
          seed: 6,
          rot: -6
        }),
        text(b, '打破舒适区 · 活出高配人生', { name: '底部文字', x: 7, y: 133, a: 'b', pin: 'left', size: 5.6, fitW: 66, weight: 800, color: '#ffffff' }),
        icon(b, 'gem', { name: '钻石', cx: 87.5, cy: 132, a: 'b', size: 11, color: '#e8c050', sw: 0.6 })
      ]
    })
}

// 06 圆形人像：紫色渐变底，右上一个淡紫描边的大圆人像（出画），左边白字 + 白 / 粉紫两行特粗大字，白描边胶囊，底部白字 + 金色星光
const innerBeauty: CoverPresetDef = {
  id: 'cv-b06',
  name: '内在美 更迷人',
  style: '紫色质感',
  tags: ['warm'],
  ref: 145.8,
  build: (b) =>
    makeSpec(b, {
      bg: '#3a2470',
      layers: [
        full(b, { name: '底色渐变', fill: '#2c1961', fill2: '#6b40a4', angle: 45 }),
        ellipse(b, { name: '紫色光晕', x: 40, y: -10, w: 90, h: 110, fill: 'rgba(196,156,244,0.38)', fill2: 'rgba(196,156,244,0)', radial: true }),
        photo(
          b,
          scene(
            {
              sky: ['#c9b6e6', '#ab92d4'],
              glow: [{ x: 0.4, y: 0.35, r: 0.6, color: 'rgba(240,230,255,0.6)' }],
              figures: [{ kind: 'bust', x: 0.42, y: 1.02, h: 0.92, tone: ['#7d64ad', '#4b3782'], rim: 'rgba(255,255,255,0.55)' }]
            },
            ...slotPx(b, { x: 55, y: 17, w: 66, h: 66 })
          ),
          { name: '人像（圆形）', x: 55, y: 17, w: 66, h: 66, circle: true, stroke: '#ddcdf5', sw: 0.9 }
        ),
        text(b, '打造高价值', { name: '小标题', x: 5.5, y: 22, pin: 'left', size: 7, fitW: 35.5, weight: 800, color: '#ffffff' }),
        text(b, '内在美', { name: '主标题', x: 5, y: 45, pin: 'left', size: 15.2, fitW: 45.5, weight: 900, color: '#ffffff' }),
        text(b, '更迷人', { name: '主标题（第二行）', x: 5, y: 72, pin: 'left', size: 15.2, fitW: 46, weight: 900, color: '#ee93f4', color2: '#c35ce4' }),
        text(b, '提升自己 · 遇见更好的爱', {
          name: '描边胶囊',
          x: 4,
          y: 107,
          pin: 'left',
          size: 5.2,
          fitW: 62,
          weight: 700,
          color: '#ffffff',
          bg: 'rgba(255,255,255,0.05)',
          pad: 3,
          r: 10,
          bgStroke: '#efe6ff',
          bgSw: 0.35
        }),
        text(b, '由内而外 · 散发属于你的光芒', { name: '底部文字', x: 6, y: 129, a: 'b', pin: 'left', size: 5.2, fitW: 71.5, weight: 700, color: '#ffffff' }),
        icon(b, 'sparkle', { name: '星光', cx: 85, cy: 128.5, a: 'b', size: 6.4, color: '#f7d77a' }),
        icon(b, 'sparkle', { name: '星光', cx: 89.6, cy: 132.2, a: 'b', size: 2.6, color: '#f7d77a' })
      ]
    })
}

// 07 知识逆袭：深蓝到靛紫的底 + 右下两层波浪（紫、粉紫），白色小字 + 两行白色特粗大字，黄色斜切横幅，两行白字 + 白色火箭
const knowledgeRise: CoverPresetDef = {
  id: 'cv-b07',
  name: '普通人 如何逆袭',
  style: '知识变现',
  tags: ['know'],
  ref: 153.7,
  build: (b) =>
    makeSpec(b, {
      bg: '#141c5a',
      layers: [
        full(b, { name: '底色渐变', fill: '#121a55', fill2: '#2b2179', angle: 0 }),
        bandPath(b, 'M0 33C30 20 60 30 100 2V93.7H0Z', { name: '波浪（紫）', y: 60, y2: 153.7, a: 'b', fill: '#33288a', fill2: '#5c38aa', angle: 90 }),
        bandPath(b, 'M0 80C34 64 66 74 100 34V93.7H0Z', { name: '波浪（粉紫）', y: 60, y2: 153.7, a: 'b', fill: '#7a3ab8', fill2: '#d4569b', angle: 110 }),
        text(b, '知识变现指南', { name: '小标题', x: 9, y: 14.5, pin: 'left', size: 6.3, fitW: 38, weight: 800, color: '#ffffff' }),
        text(b, '普通人\n如何逆袭', { name: '主标题', x: 9, y: 49, pin: 'left', size: 19.8, fitW: 79, weight: 900, color: '#ffffff', lh: 1.23, shadow: 1.2 }),
        text(b, '学习 · 复盘 · 成长', {
          name: '横幅',
          x: 6,
          y: 85,
          pin: 'left',
          size: 7,
          fitW: 62,
          weight: 900,
          color: '#141c5a',
          bg: '#f6c61a',
          pad: 2.4,
          skew: -14
        }),
        text(b, '用知识改变命运\n从现在开始！', { name: '副标题', x: 9, y: 117, a: 'b', pin: 'left', size: 6, fitW: 42, weight: 700, color: '#ffffff', lh: 1.65 }),
        icon(b, 'flame', { name: '火焰', cx: 76, cy: 129, a: 'b', size: 22, rot: 35, color: '#ff9b3a', color2: '#ffd36a', angle: 180 }),
        icon(b, 'rocket', { name: '火箭', cx: 76, cy: 129, a: 'b', size: 22, rot: 35, color: '#ffffff', color2: '#e6d8ff' })
      ]
    })
}

// 08 素颜对比：左右两张人像（米色 / 粉色），顶上两块色条写 BEFORE / AFTER，中间白圈箭头，粉色斜切横幅，底部深色字 + 白心
const makeupVs: CoverPresetDef = {
  id: 'cv-b08',
  name: 'BEFORE AFTER 7天变美',
  style: '美妆对比',
  tags: ['vs'],
  ref: 153.7,
  build: (b) => {
    const beige = '#e8dccd'
    const pink = '#d86e86'
    return makeSpec(b, {
      bg: beige,
      layers: [
        rect(b, { name: '左上色条', x: 0, y: 0, w: 49.6, h: 26, fill: beige }),
        rect(b, { name: '右上色条', x: 50.4, y: 0, w: 49.6, h: 26, fill: pink }),
        // 两张照片不重叠：「现在」垫在下面，「模板填空」里（从上往下列）就是先「以前」后「现在」
        photo(
          b,
          scene(
            {
              sky: ['#e7a2b0', '#d46f86'],
              figures: [{ kind: 'bust', x: 0.5, y: 1.0, h: 0.46, tone: ['#b8606f', '#80404e'], rim: 'rgba(255,255,255,0.5)' }]
            },
            ...slotPx(b, { x: 50.4, y: 26, w: 49.6, y2: b.ref, a2: 'b' })
          ),
          { name: '现在（右边照片）', x: 50.4, y: 26, w: 49.6, y2: b.ref, a2: 'b' }
        ),
        photo(
          b,
          scene(
            {
              sky: ['#e9ddd0', '#d9c8b6'],
              figures: [{ kind: 'bust', x: 0.5, y: 1.0, h: 0.46, tone: ['#b39d88', '#7f6b5a'], rim: 'rgba(255,255,255,0.45)' }]
            },
            ...slotPx(b, { x: 0, y: 26, w: 49.6, y2: b.ref, a2: 'b' })
          ),
          { name: '以前（左边照片）', x: 0, y: 26, w: 49.6, y2: b.ref, a2: 'b' }
        ),
        rect(b, { name: '左下渐隐', x: 0, y: 100, w: 49.6, y2: b.ref, a: 'b', a2: 'b', fill: 'rgba(232,220,205,0)', fill2: 'rgba(232,220,205,0.95)' }),
        rect(b, { name: '右下渐隐', x: 50.4, y: 100, w: 49.6, y2: b.ref, a: 'b', a2: 'b', fill: 'rgba(216,110,134,0)', fill2: 'rgba(216,110,134,0.95)' }),
        rect(b, { name: '分隔线', x: 49.6, y: 0, w: 0.8, y2: b.ref, a2: 'b', fill: '#ffffff' }),
        text(b, 'BEFORE', { name: '左标题', x: 24.8, y: 10.5, size: 5.4, fitW: 23, ls: 0.6, weight: 800, color: '#2a2420' }),
        text(b, '素颜状态', { name: '左说明', x: 24.8, y: 19, size: 6.2, fitW: 25, weight: 700, color: '#2a2420' }),
        text(b, 'AFTER', { name: '右标题', x: 75.2, y: 10.5, size: 5.4, fitW: 19.5, ls: 0.6, weight: 800, color: '#ffffff' }),
        text(b, '精致变美', { name: '右说明', x: 75.2, y: 19, size: 6.2, fitW: 25, weight: 700, color: '#ffffff' }),
        ellipse(b, { name: '箭头圆', x: 43.5, y: 58.5, w: 13, a: 'c', fill: '#ffffff', shadow: 1.5, shadowColor: 'rgba(0,0,0,0.25)' }),
        icon(b, 'arrowRight', { name: '箭头', cx: 50, cy: 65, a: 'c', size: 7, color: '#141414' }),
        text(b, '7天变美计划', {
          name: '横幅',
          x: 49.5,
          y: 124.5,
          a: 'b',
          size: 9,
          fitW: 54,
          weight: 900,
          color: '#ffffff',
          bg: '#e8577a',
          pad: 3,
          skew: -14
        }),
        text(b, '科学护肤 · 每天进步一点点', { name: '底部文字', x: 10, y: 140, a: 'b', pin: 'left', size: 5.6, fitW: 71, weight: 800, color: '#2a2020' }),
        icon(b, 'heart', { name: '爱心', cx: 88, cy: 139.5, a: 'b', size: 6.5, color: '#ffffff' })
      ]
    })
  }
}

// 09 日落坚持：满版暖橙日落（窗边坐着的剪影），细线小标题、三行白色毛笔字 + 一道白色笔刷下划线，底部白字 + 金色嫩芽
const sunsetPersist: CoverPresetDef = {
  id: 'cv-b09',
  name: '所有的坚持 都会温柔以待',
  style: '日落故事',
  tags: ['story', 'warm'],
  ref: 151.8,
  build: (b) =>
    makeSpec(b, {
      bg: '#3a2418',
      photo: scene(
        {
          sky: ['#2b1b14', '#55311f', '#a35d31', '#d98a48', '#4a2f22'],
          glow: [
            { x: 0.78, y: 0.62, r: 0.55, sy: 0.6, color: 'rgba(255,176,96,0.7)' },
            { x: 0.5, y: 0.66, r: 0.8, sy: 0.25, color: 'rgba(255,150,80,0.35)' }
          ],
          mountains: [{ y: 0.74, amp: 0.05, color: '#3b2419', color2: '#2a1912', seed: 6, jag: 0.8, n: 12 }],
          ground: { y: 0.84, top: '#24150f', bottom: '#120a07' },
          figures: [{ kind: 'profile', x: 0.73, y: 1.0, h: 0.34, silhouette: '#1a100b', rim: 'rgba(255,170,100,0.55)' }],
          vignette: 0.35
        },
        ...boardPx(b)
      ),
      layers: [
        band(b, { y: 0, y2: 95, fill: 'rgba(22,12,8,0.55)', fill2: 'rgba(22,12,8,0)' }),
        line(b, { x1: 13, y1: 12, x2: 18, y2: 12, color: '#ffffff', sw: 0.3 }),
        line(b, { x1: 77, y1: 12, x2: 82, y2: 12, color: '#ffffff', sw: 0.3 }),
        text(b, '致所有努力生活的你', { name: '小标题', x: 47.5, y: 12, size: 5.6, fitW: 52, weight: 700, color: '#ffffff' }),
        text(b, '所有的坚持\n都会在某一天\n温柔以待', {
          name: '主标题',
          x: 47.5,
          y: 49,
          size: 13,
          fitW: 78,
          font: 'longcang',
          color: '#ffffff',
          stroke: '#ffffff',
          sw: 0.35,
          lh: 1.38,
          rot: -3,
          shadow: 1.5
        }),
        brush(b, { name: '笔刷下划线', x: 12, y: 77, w: 76, h: 3.2, rot: -11, fill: '#ffffff', seed: 2 }),
        text(b, '心怀希望 · 慢慢变好', { name: '底部文字', x: 12, y: 140, a: 'b', pin: 'left', size: 6.2, fitW: 60, weight: 800, color: '#ffffff' }),
        icon(b, 'sprout', { name: '嫩芽', cx: 80, cy: 139.5, a: 'b', size: 7, color: '#ecc44a', color2: '#c99a2a' })
      ]
    })
}

export const SHEET2: CoverPresetDef[] = [riseUp, beigeMagazine, challenge21, morningDiary, bigChange, innerBeauty, knowledgeRise, makeupVs, sunsetPersist]
