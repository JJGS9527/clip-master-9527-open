/**
 * 封面预设 · 第九组（参考「排版参考1/封面」xd9Ml：留白 / 质感九张 —— 极简白、牛皮纸拍立得、霓虹代码、胶片侧脸、
 * 黑白杂志大字、粉紫云朵、暗红大特写、旧我 / 新我、山海远眺）。
 * 参考里「少即是多」那句英文的出处照实写（达 · 芬奇），「RIED THE LOOP」照正确的写（BREAK THE LOOP）。
 */
import { grain, scene } from './art'
import {
  band,
  boardPx,
  circuitD,
  dotsD,
  ellipse,
  full,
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
  text,
  textEnd,
  type BoxOpt,
  type CoverPresetDef
} from './kit'

// 01 极简留白：白底，正中黑色宋体大字，一道细线，一行字距拉开的英文小字，一行出处
const lessIsMore: CoverPresetDef = {
  id: 'cv-i01',
  name: '少即是多',
  style: '极简留白',
  tags: ['zen'],
  ref: 152,
  build: (b) => {
    const ink = '#1c1c1c'
    return makeSpec(b, {
      bg: '#fbfaf8',
      layers: [
        fullImage(grain(540, Math.round((540 * b.H) / 100), { alpha: 0.06, freq: 0.9, seed: 2 }), { name: '纸纹', blend: 'multiply' }),
        text(b, '少即是多', { name: '主标题', x: 50, y: 65.5, a: 'c', size: 18, fitW: 72, font: 'serif', weight: 600, color: ink }),
        line(b, { x1: 11, y1: 84, x2: 89, y2: 84, a: 'c', color: 'rgba(28,28,28,0.7)', sw: 0.12 }),
        text(b, 'SIMPLICITY IS THE ULTIMATE SOPHISTICATION', { name: '英文', x: 50, y: 91.6, a: 'c', size: 2.2, fitW: 70, ls: 0.15, weight: 500, color: '#333333' }),
        text(b, '— 达 · 芬奇', { name: '出处', x: 50, y: 105, a: 'c', size: 4.4, fitW: 24, weight: 500, color: '#262626' })
      ]
    })
  }
}

// 02 牛皮纸拍立得：牛皮纸底，手写体标题 + 手绘下划线、右上一枝叶子，两行小字，中间斜放的拍立得（顶上一截胶带），两边手写小字，右下邮戳
const lifeWarmth: CoverPresetDef = {
  id: 'cv-i02',
  name: '记录生活的温度',
  style: '牛皮纸拍立得',
  tags: ['zen', 'warm'],
  ref: 152,
  build: (b) => {
    const ink = '#2a241e'
    const frame: BoxOpt = { x: 10.5, y: 62, w: 77, h: 78, a: 'b', rot: -2 }
    const pic: BoxOpt = { x: 15.5, y: 66, w: 67, h: 57, a: 'b', rot: -2 }
    return makeSpec(b, {
      bg: '#e2d3ba',
      layers: [
        full(b, { name: '底色渐变', fill: '#e8dbc4', fill2: '#d8c6a8', angle: 0 }),
        fullImage(grain(540, Math.round((540 * b.H) / 100), { alpha: 0.3, freq: 0.75, seed: 6 }), { name: '纸纹', blend: 'multiply' }),
        text(b, '记录生活的温度', { name: '主标题', x: 8, y: 24.3, pin: 'left', size: 11, fitW: 76, font: 'marker', weight: 400, color: ink }),
        path(b, 'M0 3Q30 0 60 2T100 1.5', { name: '手绘下划线', x: 8, y: 31, w: 74, h: 3, vb: [100, 3], stroke: ink, sw: 0.25, locked: true }),
        icon(b, 'leafSprig', { name: '叶子', cx: 90, cy: 13, size: 10, color: ink, sw: 0.45, rot: 20 }),
        text(b, '在平凡的日子里，\n收藏心动的时刻。', { name: '副标题', x: 8, y: 47, pin: 'left', size: 4.6, fitW: 37, weight: 600, color: ink, lh: 1.7 }),
        // 两边的手写小字：真的文字层（霞鹜漫黑），能在「模板填空」里改。以前是一行行弯弯曲曲的细线，看着像字却改不了
        text(b, '今天\n天气很好\n出门走走\n路过花店\n买了一束\n向日葵\n真开心', {
          name: '手写便签（左）',
          x: 1.5,
          y: 107,
          a: 'b',
          pin: 'left',
          size: 2.2,
          fitW: 8.4,
          font: 'marker',
          weight: 400,
          color: 'rgba(42,36,30,0.62)',
          lh: 1.95
        }),
        text(b, '11月1日\n晴\n给自己\n拍一张\n照片\n留念', {
          name: '手写便签（右）',
          x: 90,
          y: 81,
          a: 'b',
          pin: 'left',
          size: 2.2,
          fitW: 8.4,
          font: 'marker',
          weight: 400,
          color: 'rgba(42,36,30,0.62)',
          lh: 1.95
        }),
        rect(b, { name: '拍立得相纸', ...frame, fill: '#fbf9f4', shadow: 1.6, shadowColor: 'rgba(60,40,20,0.35)', sy: 0.6 }),
        photo(
          b,
          scene(
            {
              sky: ['#d8d2c6', '#b8afa0', '#8a8070'],
              glow: [{ x: 0.2, y: 0.25, r: 0.5, color: 'rgba(255,250,240,0.85)' }],
              rays: { color: 'rgba(255,250,240,0.4)', n: 3, seed: 2, angle: 26 },
              ground: { y: 0.78, top: '#8a6e50', bottom: '#5a4430' },
              things: [{ kind: 'openBook', x: 0.5, y: 0.94, h: 0.32, color: '#f6f0e4', color2: '#cfc2aa' }],
              figures: [{ kind: 'bust', x: 0.58, y: 0.86, h: 0.6, tone: ['#3a3430', '#5a5048'], rim: 'rgba(255,250,240,0.5)' }]
            },
            ...slotPx(b, pic)
          ),
          { name: '照片', ...pic }
        ),
        rect(b, { name: '胶带', x: 37, y: 58, w: 26, h: 8, a: 'b', rot: -5, fill: 'rgba(236,224,196,0.82)', stroke: 'rgba(200,184,150,0.6)', sw: 0.1 }),
        ellipse(b, { name: '邮戳', x: 76, y: 132, w: 18, h: 12, a: 'b', rot: -12, stroke: 'rgba(90,70,50,0.45)', sw: 0.3 }),
        path(b, 'M0 2Q5 0 10 2T20 2M0 5Q5 3 10 5T20 5M0 8Q5 6 10 8T20 8', {
          name: '邮戳波纹',
          x: 79,
          y: 134,
          w: 16,
          h: 7,
          a: 'b',
          rot: -12,
          vb: [20, 10],
          stroke: 'rgba(90,70,50,0.4)',
          sw: 0.2,
          locked: true
        })
      ]
    })
  }
}

// 03 霓虹代码：满版暗底侧脸（紫色轮廓光），两边电路走线，紫 → 青渐变的发光大字，一行白字，短线，细框小字「NEW GAME +」
const restartLife: CoverPresetDef = {
  id: 'cv-i03',
  name: '重启人生',
  style: '霓虹代码',
  tags: ['dark', 'fire'],
  ref: 152,
  build: (b) => {
    const left = circuitD(4, 9, [0, 10, 18, b.H * 0.6])
    const right = circuitD(9, 9, [82, 6, 100, b.H * 0.55])
    return makeSpec(b, {
      bg: '#07060d',
      photo: scene(
        {
          sky: ['#0a0816', '#120a24', '#0a0812', '#060509'],
          glow: [{ x: 0.6, y: 0.25, r: 0.45, color: 'rgba(150,60,255,0.4)' }],
          figures: [{ kind: 'profile', flip: true, ...spot(b, 60, 36, 96, { k: 0.38, grow: true }), tone: ['#2a2038', '#08060c'], rim: 'rgba(190,110,255,0.9)' }],
          vignette: 0.4
        },
        ...boardPx(b)
      ),
      layers: [
        band(b, { y: 60, y2: 152, a: 'b', fill: 'rgba(7,6,13,0)', fill2: 'rgba(7,6,13,0.9)' }),
        fullPath(b, left.lines + right.lines, { name: '电路走线', stroke: 'rgba(120,200,255,0.55)', sw: 0.15, shadow: 1, shadowColor: '#40a0ff', sy: 0 }),
        fullPath(b, left.pads + right.pads, { name: '电路焊点', fill: '#9fd8ff' }),
        text(b, '重启人生', {
          name: '主标题',
          x: 50,
          y: 80.5,
          a: 'b',
          size: 21.5,
          fitW: 86,
          weight: 900,
          color: '#f06aff',
          color2: '#4ae0ff',
          shadow: 3,
          shadowColor: 'rgba(170,80,255,0.9)',
          sy: 0
        }),
        text(b, '从此刻起，书写新的代码。', { name: '副标题', x: 5.8, y: 101.8, a: 'b', pin: 'left', size: 4.6, fitW: 52, weight: 600, color: '#e8e4f4' }),
        line(b, { x1: 5.8, y1: 112, x2: 12.5, y2: 112, a: 'b', color: 'rgba(232,228,244,0.8)', sw: 0.25 }),
        text(b, 'NEW GAME +', {
          name: '细框小字',
          x: 5.8,
          y: 130.5,
          a: 'b',
          pin: 'left',
          size: 3.6,
          fitW: 20,
          ls: 0.3,
          font: 'mono',
          weight: 600,
          color: '#f4f2fa',
          bg: 'rgba(0,0,0,0.35)',
          pad: 1.6,
          r: 0.3,
          bgStroke: 'rgba(244,242,250,0.8)',
          bgSw: 0.2
        })
      ]
    })
  }
}

// 04 胶片侧脸：满版灰米色胶片颗粒（窗光、左下侧脸），深色宋体标题、手写英文小标题、两行小字
const gentleMoments: CoverPresetDef = {
  id: 'cv-i04',
  name: '那些温柔的瞬间',
  style: '胶片侧脸',
  tags: ['zen', 'warm'],
  ref: 149,
  build: (b) => {
    const ink = '#2a2420'
    return makeSpec(b, {
      bg: '#b4aa9c',
      photo: scene(
        {
          sky: ['#cfc6b8', '#b8ae9f', '#9a9082', '#7e7468'],
          glow: [{ x: 0.85, y: 0.3, r: 0.5, color: 'rgba(250,246,238,0.8)' }],
          rays: { color: 'rgba(250,246,236,0.35)', n: 3, seed: 8, angle: 20 },
          figures: [{ kind: 'profile', flip: true, ...spot(b, 40, 122, 72, { k: 0.38, a: 'b' }), tone: ['#4a403a', '#2a2420'], rim: 'rgba(250,240,225,0.5)' }],
          vignette: 0.3
        },
        ...boardPx(b)
      ),
      layers: [
        full(b, { name: '复古色调', fill: '#b08a5a', blend: 'multiply', opacity: 0.18 }),
        fullImage(grain(540, Math.round((540 * b.H) / 100), { alpha: 0.38, freq: 0.9, seed: 4 }), { name: '胶片颗粒', blend: 'multiply', opacity: 0.9 }),
        band(b, { y: 0, y2: 80, fill: 'rgba(214,206,194,0.7)', fill2: 'rgba(214,206,194,0)' }),
        text(b, '那些温柔的瞬间', { name: '主标题', x: 50, y: 23, size: 11.5, fitW: 82, font: 'serif', weight: 600, color: ink }),
        text(b, 'Gentle Moments', { name: '英文小标题', x: 8, y: 39.4, pin: 'left', size: 6, fitW: 34, font: 'dafoe', weight: 400, color: '#3a3430' }),
        text(b, '时光很长，\n温柔总在不经意间。', { name: '副标题', x: 8, y: 58.4, pin: 'left', size: 4.4, fitW: 38, weight: 600, color: ink, lh: 1.75 })
      ]
    })
  }
}

// 05 黑白杂志：黑底，右上黑西装人像，左上英文小字 + 短线，左边白色宋体超大两行，右边两列竖排小字，右下小印
const innerPower: CoverPresetDef = {
  id: 'cv-i05',
  name: '内在力量',
  style: '黑白杂志大字',
  tags: ['dark', 'zen'],
  ref: 149,
  build: (b) => {
    const person: BoxOpt = { x: 22, y: 0, w: 78, h: 92 }
    const col = { y: 76, a: 'c' as const, size: 3.6, weight: 600, color: '#e8e8e8', lh: 1.18 }
    return makeSpec(b, {
      bg: '#0a0a0a',
      layers: [
        photo(
          b,
          scene(
            {
              sky: ['#2a2a2a', '#1a1a1a', '#0a0a0a'],
              glow: [{ x: 0.55, y: 0.3, r: 0.4, color: 'rgba(200,200,200,0.25)' }],
              figures: [{ kind: 'bust', x: 0.58, y: 0.96, h: 0.86, tone: ['#4a4a4a', '#0c0c0c'], rim: 'rgba(255,255,255,0.45)' }]
            },
            ...slotPx(b, person)
          ),
          { name: '人像', ...person }
        ),
        rect(b, { name: '人像下方渐隐', x: 22, y: 58, w: 78, h: 34, fill: 'rgba(10,10,10,0)', fill2: 'rgba(10,10,10,1)' }),
        rect(b, { name: '人像左侧渐隐', x: 22, y: 0, w: 18, h: 92, fill: 'rgba(10,10,10,1)', fill2: 'rgba(10,10,10,0)', angle: 90 }),
        text(b, 'INNER\nPOWER', { name: '英文小字', x: 5.8, y: 15.7, pin: 'left', size: 3.6, fitW: 13, ls: 0.3, weight: 500, color: '#f0f0f0', lh: 1.3 }),
        line(b, { x1: 5.8, y1: 26, x2: 13, y2: 26, color: 'rgba(240,240,240,0.85)', sw: 0.25 }),
        text(b, '内在\n力量', { name: '主标题', x: 4, y: 76, a: 'c', pin: 'left', size: 29, fitW: 60, font: 'serif', weight: 600, color: '#ffffff', lh: 1.42 }),
        text(b, '真\n正\n的\n优\n雅\n，', { name: '竖排小字（右）', x: 93, ...col }),
        text(b, '是\n内\n心\n的\n强\n大\n。', { name: '竖排小字（左）', x: 87.5, ...col }),
        icon(b, 'seal', { name: '小印', cx: 91, cy: 141, a: 'b', size: 4.5, color: '#e8e8e8' })
      ]
    })
  }
}

// 06 粉紫云朵：满版粉紫云朵天空，深紫宋体两行大字（两边各一颗小星芒），一行小字，底下一道细弧线
const likeMyself: CoverPresetDef = {
  id: 'cv-i06',
  name: '慢慢喜欢自己',
  style: '粉紫云朵',
  tags: ['warm', 'zen'],
  ref: 149,
  build: (b) => {
    const ink = '#4a3462'
    return makeSpec(b, {
      bg: '#e6cce4',
      photo: scene(
        {
          sky: ['#cdbbe6', '#e2c4e6', '#f4cfdc', '#efd2e4', '#d6c4ea'],
          glow: [{ x: 0.5, y: 0.45, r: 0.6, color: 'rgba(255,240,248,0.8)' }],
          clouds: { color: '#fff4fa', y: 0.22, n: 12, seed: 6, opacity: 0.7, spread: 0.25 },
          bokeh: { colors: ['#ffffff', '#ffe8f4'], n: 18, seed: 4, r: [0.002, 0.005], y: [0.1, 0.9], blur: 0.6, opacity: 0.8 }
        },
        ...boardPx(b)
      ),
      layers: [
        fullImage(
          scene({ sky: [], clouds: { color: '#fdf0f6', y: 0.86, n: 12, seed: 9, opacity: 0.75, spread: 0.2 } }, ...boardPx(b)),
          { name: '下层云朵', opacity: 0.9 }
        ),
        text(b, '慢慢喜欢\n自己', { name: '主标题', x: 50, y: 67.3, a: 'c', size: 17.5, fitW: 71, font: 'serif', weight: 600, color: ink, lh: 1.5 }),
        icon(b, 'sparkle', { name: '星芒', cx: 21, cy: 83, a: 'c', size: 3.5, color: '#8a6aa8' }),
        icon(b, 'sparkle', { name: '星芒', cx: 81, cy: 83, a: 'c', size: 3, color: '#8a6aa8' }),
        text(b, '成为温柔宇宙。', { name: '副标题', x: 50, y: 101.3, a: 'c', size: 4.6, fitW: 30, weight: 600, color: '#5a4472' }),
        path(b, 'M0 12Q30 2 70 4', { name: '细弧线', x: 26, y: 112, w: 50, h: 9, a: 'c', vb: [70, 12], stroke: 'rgba(120,90,150,0.45)', sw: 0.2, locked: true })
      ]
    })
  }
}

// 07 暗红大特写：满版暗红大特写（右边的脸），左边白色 / 红色三行超粗大字，两行白字，细框英文小字 + 长箭头
const stopOverthinking: CoverPresetDef = {
  id: 'cv-i07',
  name: '别再内耗了',
  style: '暗红大特写',
  tags: ['dark', 'fire'],
  ref: 152.7,
  build: (b) => {
    const red = '#e3262a'
    const big = { pin: 'left' as const, size: 21, fitW: 42, weight: 900, shadow: 1.6, shadowColor: 'rgba(0,0,0,0.7)' }
    const tag = { x: 5.8, y: 132.8, a: 'b' as const, pin: 'left' as const, size: 3, fitW: 25, ls: 0.3, weight: 700, color: '#f4f4f4', bg: 'rgba(0,0,0,0.3)', pad: 1.5, r: 0.2, bgStroke: 'rgba(255,255,255,0.75)', bgSw: 0.2 }
    return makeSpec(b, {
      bg: '#1a0606',
      photo: scene(
        {
          sky: ['#2a0a0a', '#3a0c0c', '#1a0505'],
          glow: [{ x: 0.65, y: 0.35, r: 0.5, color: 'rgba(220,60,40,0.35)' }],
          figures: [{ kind: 'bustMale', ...spot(b, 62, 46, 108, { k: 0.4, grow: true }), tone: ['#5a2a24', '#140606'], rim: 'rgba(255,140,110,0.5)' }],
          vignette: 0.55
        },
        ...boardPx(b)
      ),
      layers: [
        fullPath(b, dotsD(12, 60, [0, b.H * 0.55, 60, b.H], 0.1, 1.2), { name: '红色飞溅', fill: 'rgba(200,24,24,0.55)' }),
        rect(b, { name: '左侧压暗', x: 0, y: 0, w: 62, y2: 152.7, a2: 'b', fill: 'rgba(14,4,4,0.6)', fill2: 'rgba(14,4,4,0)', angle: 90 }),
        text(b, '别再', { name: '主标题', x: 5.8, y: 28, ...big, color: '#ffffff' }),
        text(b, '内耗', { name: '主标题（强调）', x: 5.8, y: 56.6, ...big, color: red }),
        text(b, '了', { name: '主标题（第三行）', x: 5.8, y: 85, ...big, fitW: 21, color: '#ffffff' }),
        text(b, '停止自我拉扯，\n专注向前。', { name: '副标题', x: 5.8, y: 112.4, a: 'b', pin: 'left', size: 4.6, fitW: 33, weight: 700, color: '#ffffff', lh: 1.7 }),
        text(b, 'BREAK THE LOOP', tag),
        icon(b, 'arrowLong', { name: '长箭头', cx: textEnd('BREAK THE LOOP', tag) + 10.5, cy: 132.8, a: 'b', size: 18, color: '#f4f4f4', sw: 0.22 })
      ]
    })
  }
}

// 08 旧我 / 新我：左边深灰（抱膝坐着的人）、右边米色（背包的背影），顶上两个竖排大字，中间圆圈箭头，两列清单，底部一条米色带写一行字
const oldNew: CoverPresetDef = {
  id: 'cv-i08',
  name: '旧我 新我',
  style: '深灰 / 米色对比',
  tags: ['vs'],
  ref: 152.7,
  build: (b) => {
    const left: BoxOpt = { x: 0, y: 0, w: 50, y2: 152.7, a2: 'b' }
    const right: BoxOpt = { x: 50, y: 0, w: 50, y2: 152.7, a2: 'b' }
    const ink = '#2a2622'
    return makeSpec(b, {
      bg: '#2a2a2a',
      layers: [
        photo(
          b,
          scene(
            {
              sky: ['#ece6dc', '#e2dace', '#cfc6b8'],
              glow: [{ x: 0.5, y: 0.5, r: 0.5, color: 'rgba(255,252,246,0.8)' }],
              water: { y: 0.62, top: '#cfd4d2', bottom: '#b8bab4' },
              ground: { y: 0.78, top: '#d8cebe', bottom: '#c4b8a4' },
              figures: [{ kind: 'stand', x: 0.48, y: 0.8, h: 0.42, tone: ['#3a342e', '#d8d0c2'], rim: 'rgba(255,255,255,0.6)' }]
            },
            ...slotPx(b, right)
          ),
          { name: '新我（右边照片）', ...right }
        ),
        photo(
          b,
          scene(
            {
              sky: ['#4a4a4a', '#3a3a3a', '#2a2a2a'],
              glow: [{ x: 0.6, y: 0.4, r: 0.45, color: 'rgba(200,200,200,0.25)' }],
              figures: [{ kind: 'hood', x: 0.52, y: 0.8, h: 0.34, tone: ['#6a6a6a', '#1a1a1a'], rim: 'rgba(255,255,255,0.3)' }]
            },
            ...slotPx(b, left)
          ),
          { name: '旧我（左边照片）', ...left }
        ),
        rect(b, { name: '黑白（左）', ...left, fill: '#808080', blend: 'saturation' }),
        text(b, '旧\n我', { name: '左标题', x: 21, y: 25.7, size: 17.5, font: 'serif', weight: 600, color: '#ffffff', lh: 1.25, shadow: 1.2 }),
        text(b, '新\n我', { name: '右标题', x: 76.5, y: 25.7, size: 17.5, font: 'serif', weight: 600, color: ink, lh: 1.25 }),
        ellipse(b, { name: '箭头底', x: 44, y: 64, w: 12, a: 'c', fill: 'rgba(30,30,30,0.75)', stroke: 'rgba(255,255,255,0.85)', sw: 0.25 }),
        icon(b, 'arrowRight', { name: '箭头', cx: 50, cy: 70, a: 'c', size: 6.5, color: '#ffffff' }),
        text(b, '• 迷茫 · 焦虑\n• 自我怀疑', { name: '旧我清单', x: 7, y: 120.4, a: 'b', pin: 'left', size: 4.2, fitW: 27, weight: 700, color: '#ffffff', lh: 1.75 }),
        text(b, '• 清晰 · 自信\n• 自律成长', { name: '新我清单', x: 56.6, y: 120.4, a: 'b', pin: 'left', size: 4.2, fitW: 27, weight: 700, color: ink, lh: 1.75 }),
        band(b, { name: '底栏', y: 132, y2: 152.7, a: 'b', fill: 'rgba(236,230,220,0.94)' }),
        text(b, '选择决定方向，行动改写人生。', { name: '底部文字', x: 50, y: 141.5, a: 'b', size: 4.4, fitW: 64, weight: 700, color: ink })
      ]
    })
  }
}

// 09 山海远眺：满版阴天黄昏（层层远山、海面、近处崖顶站着的背影），底部白色宋体大字 + 一行小字 + 准星
const mountainSea: CoverPresetDef = {
  id: 'cv-i09',
  name: '山海自有归期',
  style: '山海远眺',
  tags: ['story', 'zen'],
  ref: 152.7,
  build: (b) =>
    makeSpec(b, {
      bg: '#2a3038',
      photo: scene(
        {
          sky: ['#2e3640', '#4e5864', '#8a929a', '#a8aeb2'],
          clouds: { color: '#6a727c', y: 0.2, n: 12, seed: 3, opacity: 0.6, spread: 0.25 },
          glow: [{ x: 0.6, y: 0.45, r: 0.5, sy: 0.4, color: 'rgba(240,230,215,0.45)' }],
          mountains: [
            { y: 0.58, amp: 0.12, color: '#6a7480', color2: '#8a929a', seed: 4, jag: 0.6, n: 7, haze: 'rgba(160,168,176,0.5)' },
            { y: 0.64, amp: 0.1, color: '#3e4650', color2: '#5a626c', seed: 8, jag: 0.6, n: 6 }
          ],
          water: { y: 0.64, top: '#5a646e', bottom: '#1e242a', shine: 'rgba(220,226,232,0.35)', sunX: 0.62 },
          hills: [{ x: 0.4, y: 0.56, w: 0.24, color: '#1a1e22', color2: '#0c0e10', seed: 5, drop: 0.45 }],
          figures: [{ kind: 'stand', ...spot(b, 40, 85.5, 16, { a: 'c', grow: true }), silhouette: '#0c0e10' }],
          vignette: 0.45
        },
        ...boardPx(b)
      ),
      layers: [
        band(b, { y: 92, y2: 152.7, a: 'b', fill: 'rgba(10,12,14,0)', fill2: 'rgba(10,12,14,0.75)' }),
        text(b, '山海自有归期', { name: '主标题', x: 50, y: 114, a: 'b', size: 13.5, fitW: 82, font: 'serif', weight: 600, color: '#ffffff', shadow: 1.4, shadowColor: 'rgba(0,0,0,0.5)' }),
        text(b, '把心交给时间，让脚步丈量远方。', { name: '副标题', x: 50, y: 128.3, a: 'b', size: 4.2, fitW: 70, weight: 600, color: '#e8eaec' }),
        icon(b, 'crosshair', { name: '准星', cx: 50, cy: 142, a: 'b', size: 6, color: '#e8eaec', sw: 0.25 })
      ]
    })
}

export const SHEET9: CoverPresetDef[] = [lessIsMore, lifeWarmth, restartLife, gentleMoments, innerPower, likeMyself, stopOverthinking, oldNew, mountainSea]
