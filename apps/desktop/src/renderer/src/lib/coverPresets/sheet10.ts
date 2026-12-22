/**
 * 封面预设 · 第十组（参考「排版参考1/封面」4l3WR：治愈成长九张 —— 暖米特写、咖啡日常、藏青金字、雏菊雾田、
 * 黑金习惯图标、紫灰圆像、紫色奔跑、以前 / 现在清单、日落聊聊）。
 */
import { scene } from './art'
import {
  band,
  boardPx,
  dotsD,
  ellipse,
  full,
  fullPath,
  gridDotsD,
  icon,
  line,
  makeSpec,
  path,
  photo,
  rect,
  slotPx,
  spot,
  spread,
  streaksD,
  text,
  textEnd,
  vineD,
  type BoxOpt,
  type CoverPresetDef
} from './kit'
import type { IconName } from './icons'

// 01 暖米特写：满版暖米色（上半闭眼微笑的侧脸），下半提亮，深棕宋体两行大字 + 一朵小花，一行字，带小芽的分隔线，一行小字
const slowlyBetter: CoverPresetDef = {
  id: 'cv-j01',
  name: '慢慢来 会更好',
  style: '暖米特写',
  tags: ['warm'],
  ref: 154,
  build: (b) => {
    const brown = '#4a2c1a'
    return makeSpec(b, {
      bg: '#efe0cc',
      photo: scene(
        {
          sky: ['#e8d2b8', '#efdcc4', '#f4e6d4'],
          glow: [{ x: 0.3, y: 0.2, r: 0.5, color: 'rgba(255,248,236,0.8)' }],
          figures: [{ kind: 'profile', ...spot(b, 56, 32, 88, { k: 0.35, grow: true }), tone: ['#5a3c2c', '#e8d4bc'], rim: 'rgba(255,246,232,0.8)' }]
        },
        ...boardPx(b)
      ),
      layers: [
        band(b, { y: 64, y2: 96, a: 'b', fill: 'rgba(246,236,222,0)', fill2: 'rgba(246,236,222,0.9)' }),
        band(b, { y: 96, y2: 154, a: 'b', fill: 'rgba(246,236,222,0.9)', fill2: 'rgba(246,236,222,0.96)' }),
        text(b, '慢慢来\n会更好', { name: '主标题', x: 18.4, y: 93.5, a: 'b', pin: 'left', size: 17.8, fitW: 53.5, font: 'serif', weight: 900, color: brown, lh: 1.2 }),
        icon(b, 'clover', { name: '小花', cx: 83, cy: 101.5, a: 'b', size: 10, color: '#6a3e22', rot: 20 }),
        text(b, '给自己一点温柔', { name: '副标题', x: 47, y: 121, a: 'b', size: 6, fitW: 44, weight: 700, color: brown }),
        line(b, { x1: 26, y1: 130.8, x2: 43, y2: 130.8, a: 'b', color: 'rgba(74,44,26,0.45)', sw: 0.2 }),
        line(b, { x1: 53, y1: 130.8, x2: 70, y2: 130.8, a: 'b', color: 'rgba(74,44,26,0.45)', sw: 0.2 }),
        icon(b, 'sprout', { name: '小芽', cx: 48, cy: 130.5, a: 'b', size: 4, color: '#6a3e22' }),
        text(b, '一切都会慢慢好起来', { name: '底部文字', x: 48, y: 142, a: 'b', size: 4.2, fitW: 40, weight: 600, color: brown })
      ]
    })
  }
}

// 02 咖啡日常：奶油底，顶上一枝小叶，深棕宋体大字，两边带短线的小字、短线、一行小字，下半一张桌面照片（干花、书本、咖啡）
const healingDaily: CoverPresetDef = {
  id: 'cv-j02',
  name: '治愈系日常',
  style: '咖啡日常',
  tags: ['warm', 'zen'],
  ref: 154,
  build: (b) => {
    const ink = '#3a2a1e'
    return makeSpec(b, {
      bg: '#f3ece2',
      photo: scene(
        {
          sky: ['#f5efe6', '#f1e8dc', '#e9dccb'],
          glow: [{ x: 0.7, y: 0.65, r: 0.5, color: 'rgba(255,252,246,0.85)' }],
          foliage: { n: 4, seed: 6, color: 'rgba(120,96,70,0.18)', x: [0.7, 1.1], y: [0.45, 0.6], size: 0.35, angle: 160, blur: 10 },
          ground: { y: 0.72, top: '#ece2d4', bottom: '#dccdb8' },
          things: [
            { kind: 'jar', ...spot(b, 12, 128, 34, { a: 'b' }), color: '#e8e0d2', color2: '#c4b8a6', accent: '#c9a074' },
            { kind: 'openBook', ...spot(b, 30, 156, 44, { a: 'b' }), color: '#f8f3ea', color2: '#d6c9b2' },
            { kind: 'cup', ...spot(b, 66, 146, 34, { a: 'b' }), color: '#efe9e0', color2: '#c4baa8', accent: '#a4704a' },
            { kind: 'pencils', ...spot(b, 92, 152, 14, { a: 'b' }), color: '#d8c8b0', color2: '#b8a68a' }
          ]
        },
        ...boardPx(b)
      ),
      layers: [
        band(b, { y: 0, y2: 78, fill: 'rgba(245,239,230,0.95)', fill2: 'rgba(245,239,230,0)' }),
        icon(b, 'twig', { name: '小叶', cx: 50, cy: 10.7, size: 9, color: '#8a6440', sw: 0.45, rot: -30 }),
        text(b, '治愈系日常', { name: '主标题', x: 50, y: 25.7, size: 15.4, fitW: 77, font: 'serif', weight: 900, color: ink }),
        line(b, { x1: 20, y1: 42.9, x2: 25, y2: 42.9, color: ink, sw: 0.2 }),
        line(b, { x1: 75, y1: 42.9, x2: 80, y2: 42.9, color: ink, sw: 0.2 }),
        text(b, '一杯咖啡 · 一段时光', { name: '小标题', x: 50, y: 42.9, size: 5, fitW: 46, weight: 700, color: ink }),
        line(b, { x1: 45, y1: 51.5, x2: 55, y2: 51.5, color: 'rgba(58,42,30,0.6)', sw: 0.2 }),
        text(b, '慢下来，才是生活的良方', { name: '副标题', x: 50, y: 63, size: 4.4, fitW: 45, weight: 600, color: ink })
      ]
    })
  }
}

// 03 藏青金字：藏青底，两角点阵，左上金皇冠、金色宋体大号「10个」、两行金字、短金线、一行小字，右边半身人像，底部一道金色弧线
const tenHabits: CoverPresetDef = {
  id: 'cv-j03',
  name: '10个改变人生的习惯',
  style: '藏青金字',
  tags: ['lux', 'know'],
  ref: 154,
  build: (b) => {
    const g1 = '#f2d58c'
    const g2 = '#c8963c'
    const person: BoxOpt = { x: 40, y: 4, w: 60, y2: 154, a2: 'b' }
    const ten = { x: 8, y: 32, pin: 'left' as const, size: 24, fitW: 30, font: 'serif', weight: 900, color: g1, color2: g2 }
    return makeSpec(b, {
      bg: '#0e1a33',
      layers: [
        full(b, { name: '底色渐变', fill: '#15244a', fill2: '#0a1226', angle: 30 }),
        fullPath(b, gridDotsD(78, 10.5, 5, 6, 3.6, 0.32), { name: '点阵（右上）', fill: 'rgba(214,180,110,0.55)' }),
        fullPath(b, gridDotsD(6.5, b.H - 36, 4, 5, 3.6, 0.32), { name: '点阵（左下）', fill: 'rgba(214,180,110,0.45)' }),
        photo(
          b,
          scene({ sky: [], figures: [{ kind: 'bust', x: 0.56, y: 0.62, h: 0.62, tone: ['#3a3440', '#0e1426'], rim: 'rgba(255,230,180,0.45)' }] }, ...slotPx(b, person)),
          { name: '人像（抠图 PNG 效果最好）', ...person, fit: 'contain' }
        ),
        icon(b, 'crown', { name: '皇冠', cx: 15, cy: 10.7, size: 7, color: g1, color2: g2 }),
        text(b, '10', ten),
        text(b, '个', { name: '主标题（量词）', x: textEnd('10', ten) + 0.5, y: 36, pin: 'left', size: 12, font: 'serif', weight: 900, color: g1, color2: g2 }),
        text(b, '改变人生的', { name: '主标题', x: 8.6, y: 52.3, pin: 'left', size: 9, fitW: 45, font: 'serif', weight: 900, color: g1, color2: g2 }),
        text(b, '习惯', { name: '主标题（第二行）', x: 8.6, y: 67.5, pin: 'left', size: 11, fitW: 22, font: 'serif', weight: 900, color: g1, color2: g2 }),
        line(b, { x1: 8.6, y1: 85.8, x2: 35, y2: 85.8, a: 'c', color: 'rgba(214,180,110,0.8)', sw: 0.22 }),
        text(b, '自律 · 成长 · 更好的你', { name: '副标题', x: 8.6, y: 98.7, a: 'c', pin: 'left', size: 4, fitW: 37, weight: 700, color: '#dccba0' }),
        path(b, 'M0 20Q30 4 60 12T100 2', { name: '金色弧线', x: 0, y: 132, w: 100, h: 20, a: 'b', vb: [100, 22], stroke: 'rgba(214,180,110,0.7)', sw: 0.25, locked: true })
      ]
    })
  }
}

// 04 雏菊雾田：满版雾里的白色小花田（右边回头的背影），左上墨绿宋体两行大字、一行小字、一朵小花、两行小字，右下线稿叶子
const bloomInTime: CoverPresetDef = {
  id: 'cv-j04',
  name: '花开自有时',
  style: '雏菊雾田',
  tags: ['warm', 'zen'],
  ref: 149,
  build: (b) => {
    const green = '#2e4a28'
    const ink = '#2a3424'
    const daisy = { colors: ['#ffffff', '#fbfaf3', '#f2f2ea'], core: '#e8d070', coreR: 0.24, petals: 12, petalW: 0.14 }
    return makeSpec(b, {
      bg: '#e6e8dc',
      photo: scene(
        {
          sky: ['#eef0e6', '#e6e9dc', '#d4dcc4', '#a8b890'],
          glow: [{ x: 0.3, y: 0.25, r: 0.6, color: 'rgba(255,255,250,0.9)' }],
          bokeh: { colors: ['#b4c49c', '#d0dab8', '#94a87a'], n: 26, seed: 8, r: [0.03, 0.07], y: [0.5, 1], blur: 12, opacity: 0.6 },
          blossoms: [
            { n: 30, seed: 4, x: [0, 1], y: [0.55, 1], r: [0.018, 0.03], ...daisy, blur: 4, opacity: 0.7 },
            { n: 40, seed: 7, x: [0, 1], y: [0.7, 1], r: [0.02, 0.034], ...daisy },
            { n: 12, seed: 10, x: [0, 0.5], y: [0.85, 1], r: [0.03, 0.045], ...daisy, front: true }
          ],
          figures: [{ kind: 'profile', ...spot(b, 72, 128, 72, { grow: true }), tone: ['#2e2824', '#ece8de'], rim: 'rgba(255,255,255,0.85)' }]
        },
        ...boardPx(b)
      ),
      layers: [
        band(b, { name: '上方提亮', y: 0, y2: 108, fill: 'rgba(240,242,234,0.8)', fill2: 'rgba(240,242,234,0)' }),
        text(b, '花开\n自有时', { name: '主标题', x: 7.7, y: 31.3, pin: 'left', size: 13.6, fitW: 41, font: 'serif', weight: 900, color: green, lh: 1.2 }),
        text(b, '相信过程，相信自己', { name: '副标题', x: 7.7, y: 55.8, pin: 'left', size: 4.6, fitW: 41, weight: 700, color: ink }),
        icon(b, 'clover', { name: '小花', cx: 24, cy: 70.4, size: 7.5, color: 'rgba(46,74,40,0.8)' }),
        text(b, '一切美好的绽放，\n都值得等待', { name: '小字', x: 24, y: 91, size: 4.2, fitW: 34, weight: 600, color: ink, lh: 1.65 }),
        path(b, vineD([[22, 2], [14, 12], [4, 26]], { leaves: 7, len: 6, seed: 9 }), {
          name: '线稿叶子',
          x: 74,
          y: 120,
          w: 24,
          h: 26,
          a: 'b',
          vb: [24, 26],
          stroke: 'rgba(46,74,40,0.55)',
          sw: 0.2,
          locked: true
        })
      ]
    })
  }
}

// 05 黑金习惯图标：黑底金色星屑，细金框，顶上菱形分隔，金色宋体「价值百万的」+ 大号「7」+「个习惯」，两道分隔线夹一行小字，底部七个金色线稿图标
const millionHabits: CoverPresetDef = {
  id: 'cv-j05',
  name: '价值百万的7个习惯（图标）',
  style: '黑金图标',
  tags: ['lux', 'know'],
  ref: 149,
  build: (b) => {
    const g1 = '#f6d98c'
    const g2 = '#c8953a'
    const gold = '#e3b75e'
    const seven = { x: 21, y: 58, pin: 'left' as const, size: 26, font: 'serif', weight: 900, color: g1, color2: g2 }
    const items: Array<{ icon: IconName; label: string }> = [
      { icon: 'sun', label: '早起规划' },
      { icon: 'book', label: '持续学习' },
      { icon: 'dumbbell', label: '健康生活' },
      { icon: 'brain', label: '深度思考' },
      { icon: 'target', label: '专注执行' },
      { icon: 'cycle', label: '复盘总结' },
      { icon: 'leafSprig', label: '感恩成长' }
    ]
    const xs = spread(7, 10, 90)
    const divider = (y: number, a: 't' | 'b' = 't') => [
      line(b, { x1: 15, y1: y, x2: 46, y2: y, a, color: 'rgba(214,170,90,0.75)', sw: 0.18 }),
      line(b, { x1: 54, y1: y, x2: 85, y2: y, a, color: 'rgba(214,170,90,0.75)', sw: 0.18 }),
      icon(b, 'diamondSmall', { name: '菱形', cx: 50, cy: y, a, size: 3.6, color: gold })
    ]
    return makeSpec(b, {
      bg: '#080706',
      layers: [
        full(b, { name: '中心微光', fill: 'rgba(46,40,30,0.6)', fill2: 'rgba(0,0,0,0)', radial: true }),
        fullPath(b, dotsD(14, 70, [0, 0, 100, b.H], 0.05, 0.28), { name: '金色星屑', fill: '#e6be6a', opacity: 0.65 }),
        rect(b, { name: '细金框', x: 2.5, y: 2.5, w: 95, y2: 146.5, a2: 'b', r: 2, stroke: 'rgba(214,170,90,0.8)', sw: 0.22 }),
        ...divider(13.7),
        text(b, '价值百万的', { name: '主标题', x: 50, y: 34.3, size: 14.6, fitW: 73, font: 'serif', weight: 900, color: g1, color2: g2 }),
        text(b, '7', seven),
        text(b, '个习惯', { name: '主标题（第二行）', x: textEnd('7', seven) + 1, y: 60, pin: 'left', size: 15, fitW: 44, font: 'serif', weight: 900, color: g1, color2: g2 }),
        ...divider(73),
        text(b, '高价值的习惯，成就高价值的人生', { name: '副标题', x: 50, y: 81.5, size: 4, fitW: 66, weight: 700, color: '#ead8aa' }),
        ...divider(91.8),
        ...items.flatMap((item, i) => [
          icon(b, item.icon, { name: `图标 ${i + 1}`, cx: xs[i] ?? 50, cy: 118, a: 'b', size: 7.5, color: gold, sw: 0.42 }),
          text(b, item.label, { name: `图标说明 ${i + 1}`, x: xs[i] ?? 50, y: 129.5, a: 'b', size: 2.5, fitW: 11, weight: 700, color: '#ead8aa' })
        ])
      ]
    })
  }
}

// 06 紫灰圆像：紫灰底，上半一个大圆形人像（托腮闭眼），压在圆下沿的淡紫宋体两行大字，一行字，星芒分隔线，一行小字
const beyondLimit: CoverPresetDef = {
  id: 'cv-j06',
  name: '你以为的极限 往往只是起点',
  style: '紫灰圆像',
  tags: ['dark'],
  ref: 149,
  build: (b) => {
    const circle: BoxOpt = { x: 4.5, y: 5, w: 91 }
    const lilac = '#efe6ff'
    return makeSpec(b, {
      bg: '#3a3150',
      layers: [
        full(b, { name: '底色渐变', fill: '#4a4064', fill2: '#262036', angle: 0 }),
        photo(
          b,
          scene(
            {
              sky: ['#6a6082', '#4e4666', '#3a3350'],
              glow: [{ x: 0.35, y: 0.3, r: 0.45, color: 'rgba(230,220,255,0.45)' }],
              figures: [{ kind: 'bust', x: 0.52, y: 1.12, h: 0.98, tone: ['#4a4058', '#1c1828'], rim: 'rgba(230,220,255,0.6)' }]
            },
            ...slotPx(b, circle)
          ),
          { name: '人像（圆形）', ...circle, circle: true, stroke: 'rgba(220,210,245,0.55)', sw: 0.3 }
        ),
        band(b, { y: 78, y2: 149, a: 'b', fill: 'rgba(38,32,54,0)', fill2: 'rgba(38,32,54,0.85)' }),
        text(b, '你以为的\n极限', {
          name: '主标题',
          x: 50,
          y: 96.8,
          a: 'b',
          size: 17,
          fitW: 68,
          font: 'serif',
          weight: 900,
          color: lilac,
          lh: 1.12,
          shadow: 1.5,
          shadowColor: 'rgba(20,10,40,0.6)'
        }),
        text(b, '往往只是起点', { name: '副标题', x: 50, y: 120, a: 'b', size: 5.6, fitW: 36, weight: 700, color: '#e8e0f4' }),
        line(b, { x1: 24, y1: 128.7, x2: 45, y2: 128.7, a: 'b', color: 'rgba(232,224,244,0.6)', sw: 0.18 }),
        line(b, { x1: 55, y1: 128.7, x2: 76, y2: 128.7, a: 'b', color: 'rgba(232,224,244,0.6)', sw: 0.18 }),
        icon(b, 'sparkle', { name: '星芒', cx: 50, cy: 128.7, a: 'b', size: 4, color: '#e8e0f4' }),
        text(b, '超越它，你会遇见更强大的自己', { name: '底部文字', x: 50, y: 137, a: 'b', size: 4.2, fitW: 64, weight: 600, color: '#e8e0f4' })
      ]
    })
  }
}

// 07 紫色奔跑：满版紫色光轨 + 星点（上半奔跑大笑的侧脸），下半白色超粗两行大字、两行小字、闪电
const allInPurple: CoverPresetDef = {
  id: 'cv-j07',
  name: '今天也要全力以赴（紫）',
  style: '紫色奔跑',
  tags: ['fire'],
  ref: 150.6,
  build: (b) =>
    makeSpec(b, {
      bg: '#4a1c8a',
      photo: scene(
        {
          sky: ['#3a1478', '#5a24a0', '#7a3ab8', '#4a1c8a'],
          dir: 'd',
          glow: [{ x: 0.75, y: 0.25, r: 0.5, color: 'rgba(255,170,240,0.4)' }],
          streaks: { n: 24, seed: 4, colors: ['#e6b8ff', '#ffffff', '#ff9ae6'], angle: -24, len: [0.2, 0.5], w: [0.001, 0.005], y: [0, 1], glow: 4 },
          bokeh: { colors: ['#ffffff', '#ffe0ff'], n: 40, seed: 6, r: [0.002, 0.006], blur: 0.8, opacity: 0.85 },
          figures: [{ kind: 'profile', ...spot(b, 46, 24, 84, { k: 0.3, grow: true }), tone: ['#3a1a48', '#7a3ab8'], rim: 'rgba(255,220,255,0.75)' }]
        },
        ...boardPx(b)
      ),
      layers: [
        band(b, { y: 60, y2: 150.6, a: 'b', fill: 'rgba(60,20,110,0)', fill2: 'rgba(60,20,110,0.8)' }),
        fullPath(b, streaksD(9, 6, [0, b.H * 0.4, 100, b.H * 0.7], -24, [10, 30]), { name: '光轨', stroke: 'rgba(255,255,255,0.6)', sw: 0.2, shadow: 1.2, shadowColor: '#ffffff', sy: 0 }),
        text(b, '今天也要\n全力以赴', {
          name: '主标题',
          x: 50,
          y: 87,
          a: 'b',
          size: 19,
          fitW: 76,
          weight: 900,
          color: '#ffffff',
          lh: 1.12,
          shadow: 2,
          shadowColor: 'rgba(40,0,80,0.7)'
        }),
        text(b, '全力以赴的你，\n未来会感谢现在的自己', { name: '副标题', x: 50, y: 120.6, a: 'b', size: 4.6, fitW: 52, weight: 700, color: '#ffffff', lh: 1.6, shadow: 1 }),
        icon(b, 'bolt', { name: '闪电', cx: 50, cy: 140, a: 'b', size: 6, color: '#ffffff' })
      ]
    })
}

// 08 以前 / 现在清单：左浅灰、右奶油两栏，顶上云 / 太阳图标和小标题，两列四项清单，中间圆圈箭头，细线下一行字，小芽
const beforeAfterList: CoverPresetDef = {
  id: 'cv-j08',
  name: '以前的我 现在的我（两栏）',
  style: '两栏清单',
  tags: ['vs', 'know'],
  ref: 150.6,
  build: (b) => {
    const ink = '#2a2622'
    const before = ['迷茫焦虑', '拖延内耗', '缺乏方向', '得过且过']
    const after = ['目标清晰', '自律成长', '专注执行', '内心充实']
    const ys = [46.3, 60.5, 74.2, 88.4]
    return makeSpec(b, {
      bg: '#f4ecdc',
      layers: [
        rect(b, { name: '左栏', x: 0, y: 0, w: 50, y2: 150.6, a2: 'b', fill: '#e4e4e2', locked: true }),
        rect(b, { name: '右栏', x: 50, y: 0, w: 50, y2: 150.6, a2: 'b', fill: '#f5eddf', locked: true }),
        icon(b, 'cloud', { name: '云', cx: 22.3, cy: 16.3, size: 8, color: '#3a3a3a', sw: 0.4 }),
        icon(b, 'sun', { name: '太阳', cx: 71.7, cy: 16.3, size: 8, color: '#c9963c', sw: 0.4 }),
        text(b, '以前的我', { name: '左标题', x: 22.3, y: 32.2, size: 6.6, fitW: 27, font: 'serif', weight: 900, color: ink }),
        text(b, '现在的我', { name: '右标题', x: 71.7, y: 32.2, size: 6.6, fitW: 27, font: 'serif', weight: 900, color: ink }),
        ...before.map((t, i) => text(b, `•  ${t}`, { name: `以前 ${i + 1}`, x: 9.4, y: ys[i] ?? 0, a: 'c', pin: 'left', size: 4.6, weight: 700, color: ink })),
        ...after.map((t, i) => text(b, `•  ${t}`, { name: `现在 ${i + 1}`, x: 58.6, y: ys[i] ?? 0, a: 'c', pin: 'left', size: 4.6, weight: 700, color: ink })),
        ellipse(b, { name: '箭头底', x: 44.5, y: 62.3, w: 11, a: 'c', fill: '#6a6a6a' }),
        icon(b, 'arrowRight', { name: '箭头', cx: 50, cy: 67.8, a: 'c', size: 6, color: '#ffffff' }),
        line(b, { x1: 9, y1: 108.5, x2: 91, y2: 108.5, a: 'b', color: 'rgba(42,38,34,0.35)', sw: 0.18 }),
        text(b, '不是环境变了，是你开始改变了。', { name: '底部文字', x: 50, y: 122.3, a: 'b', size: 4.4, fitW: 68, weight: 700, color: ink }),
        icon(b, 'sprout', { name: '小芽', cx: 50, cy: 138.6, a: 'b', size: 6, color: '#5a5a52' })
      ]
    })
  }
}

// 09 日落聊聊：满版海边日落（右边站着的背影），顶上深棕宋体两行大字、一行小字、短线，底部一行白字
const sunsetChat: CoverPresetDef = {
  id: 'cv-j09',
  name: '日落之前 想和你聊聊（海边）',
  style: '日落海边',
  tags: ['story', 'warm'],
  ref: 150.6,
  build: (b) => {
    const brown = '#3a2214'
    return makeSpec(b, {
      bg: '#e8a46a',
      photo: scene(
        {
          sky: ['#f0d2b0', '#f2c08e', '#eea870', '#e88a50'],
          clouds: { color: '#c47a5a', y: 0.62, n: 10, seed: 8, opacity: 0.5, spread: 0.12 },
          glow: [{ x: 0.5, y: 0.82, r: 0.55, sy: 0.4, color: 'rgba(255,220,150,0.9)' }],
          sun: { x: 0.5, y: 0.83, r: 0.03, color: '#fff0d0', halo: 'rgba(255,210,140,0.55)' },
          water: { y: 0.84, top: '#e08a54', bottom: '#5a3428', shine: 'rgba(255,230,180,0.9)', sunX: 0.5 },
          figures: [{ kind: 'stand', ...spot(b, 80, 133, 52, { a: 'b' }), silhouette: '#24160e', rim: 'rgba(255,210,150,0.5)' }]
        },
        ...boardPx(b)
      ),
      layers: [
        band(b, { y: 0, y2: 70, fill: 'rgba(244,222,196,0.6)', fill2: 'rgba(244,222,196,0)' }),
        text(b, '日落之前\n想和你聊聊', { name: '主标题', x: 50, y: 31.3, size: 16.8, fitW: 84, font: 'serif', weight: 900, color: brown, lh: 1.12 }),
        text(b, '分享 · 倾听 · 治愈', { name: '副标题', x: 50, y: 52.8, size: 5, fitW: 40, weight: 700, color: brown }),
        line(b, { x1: 40, y1: 60.5, x2: 60, y2: 60.5, color: 'rgba(58,34,20,0.55)', sw: 0.2 }),
        text(b, '在日落之前，遇见更好的自己', { name: '底部文字', x: 6.4, y: 139, a: 'b', pin: 'left', size: 3.8, fitW: 44, weight: 700, color: '#ffffff', shadow: 1, shadowColor: 'rgba(0,0,0,0.5)' })
      ]
    })
  }
}

export const SHEET10: CoverPresetDef[] = [slowlyBetter, healingDaily, tenHabits, bloomInTime, millionHabits, beyondLimit, allInPurple, beforeAfterList, sunsetChat]
