/**
 * 封面预设 · 横版新设计十款（16:9）：没有对应的参考图，是把第七 ~ 十二组竖版里的做法搬到横屏上重新排的 ——
 * 粉色花枝、黑金三步、前后对比、日落礁石、悬疑线索墙、赛博霓虹、知识三步、国风水墨、牛皮纸拍立得、燃系光轨。
 * 横屏的字放左边（或右边竖排），人 / 物件放另一边，标题都在画面上半，底部留给小字和横幅，视频平台的时长角标不会压到字。
 */
import { grain, scene } from './art'
import {
  boardPx,
  brush,
  circuitD,
  crackD,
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
  streaksD,
  text,
  textEnd,
  veinsD,
  vineD,
  type BoxOpt,
  type CoverPresetDef,
  type TextOpt
} from './kit'
import type { IconName } from './icons'

const WIDE = 56.25

// 01 粉色花枝（横版）：满版粉色（右边仰脸闭眼的侧脸、右侧一簇簇樱花），左边酒红宋体大字、短线、两行小字，左下线稿叶子
const slowlyBloom: CoverPresetDef = {
  id: 'cv-m01',
  name: '慢慢变好',
  style: '粉色花枝 · 横版',
  tags: ['warm', 'wide'],
  wide: true,
  build: (b) => {
    const wine = '#b23f4f'
    const pink = { colors: ['#f6c2cc', '#f2aebd', '#fbd9e0', '#f7cbd3'], core: '#d9788d' }
    return makeSpec(b, {
      bg: '#f3cfca',
      photo: scene(
        {
          sky: ['#efb9b8', '#f4cbc4', '#f7dcd2'],
          dir: 'h',
          glow: [{ x: 0.25, y: 0.4, r: 0.4, color: 'rgba(255,242,238,0.85)' }],
          branches: [
            { points: [[1.04, 0.1], [0.9, 0.3], [0.78, 0.36], [0.64, 0.28]], w: 0.004, color: '#9a6a5a' },
            { points: [[1.04, 0.86], [0.92, 0.8], [0.8, 0.9], [0.7, 1.04]], w: 0.005, color: '#9a6a5a' }
          ],
          blossoms: [
            { n: 22, seed: 3, x: [0.62, 1], y: [0.05, 0.42], r: [0.012, 0.02], ...pink },
            { n: 22, seed: 6, x: [0.6, 1], y: [0.72, 1], r: [0.014, 0.024], ...pink, blur: 2, opacity: 0.75 },
            { n: 16, seed: 9, x: [0.72, 1], y: [0.78, 1], r: [0.014, 0.024], ...pink, front: true }
          ],
          figures: [{ kind: 'profile', flip: true, x: 0.78, y: 1.22, h: 1.0, tone: ['#4a3430', '#f2d3c8'], rim: 'rgba(255,240,235,0.8)' }]
        },
        ...boardPx(b)
      ),
      layers: [
        rect(b, { name: '左侧提亮', x: 0, y: 0, w: 62, h: WIDE, fill: 'rgba(246,214,208,0.75)', fill2: 'rgba(246,214,208,0)', angle: 90 }),
        text(b, 'Slowly · Gently', { name: '英文小标题', x: 7, y: 11, pin: 'left', size: 4, fitW: 22, font: 'dafoe', weight: 400, color: '#c25a68' }),
        text(b, '慢慢变好', { name: '主标题', x: 7, y: 22.5, pin: 'left', size: 11, fitW: 44, font: 'serif', weight: 900, color: wine }),
        line(b, { x1: 7.2, y1: 31.5, x2: 30, y2: 31.5, color: 'rgba(178,63,79,0.55)', sw: 0.18 }),
        text(b, '允许自己慢一点，\n也是一种了不起的温柔', { name: '副标题', x: 7.2, y: 38.5, pin: 'left', size: 3.2, fitW: 32, weight: 600, color: '#bf4d5c', lh: 1.7 }),
        path(b, vineD([[2, 16], [8, 10], [18, 3]], { leaves: 6, len: 4, seed: 4 }), {
          name: '线稿叶子',
          x: 6,
          y: 44,
          w: 18,
          h: 18,
          vb: [20, 20],
          stroke: 'rgba(178,63,79,0.5)',
          sw: 0.15,
          locked: true
        })
      ]
    })
  }
}

// 02 黑金三步（横版）：黑色大理石 + 斜劈过去的金色裂纹，左边金色宋体两行大字 + 菱形分隔 + 小字，右边三块细金框，各一个图标 + 序号 + 两行字
const threeSteps: CoverPresetDef = {
  id: 'cv-m02',
  name: '普通人翻身的底层逻辑',
  style: '黑金三步 · 横版',
  tags: ['lux', 'know', 'wide'],
  wide: true,
  build: (b) => {
    const g1 = '#f6d98c'
    const g2 = '#c8953a'
    const gold = '#e3b75e'
    const steps: Array<{ icon: IconName; no: string; title: string; note: string }> = [
      { icon: 'target', no: '01', title: '认知升级', note: '看清规则，才能少走弯路' },
      { icon: 'barChart', no: '02', title: '持续行动', note: '每天一点，复利惊人' },
      { icon: 'cycle', no: '03', title: '复盘迭代', note: '错一次，就别错第二次' }
    ]
    return makeSpec(b, {
      bg: '#0b0a09',
      layers: [
        full(b, { name: '中心微光', fill: 'rgba(40,36,30,0.7)', fill2: 'rgba(0,0,0,0)', radial: true }),
        fullPath(b, veinsD(21, 10, WIDE), { name: '大理石纹', stroke: 'rgba(160,160,160,0.12)', sw: 0.2 }),
        fullPath(b, crackD([[48, -2], [44, 12], [50, 22], [40, 34], [46, 44], [38, 58]], 7, 2), {
          name: '金色裂纹',
          stroke: '#e9be62',
          sw: 0.35,
          shadow: 1.6,
          shadowColor: 'rgba(255,190,80,0.9)',
          sy: 0
        }),
        text(b, '普通人翻身\n的底层逻辑', { name: '主标题', x: 5, y: 21, pin: 'left', size: 7.4, fitW: 37, font: 'serif', weight: 900, color: g1, color2: g2, lh: 1.3 }),
        line(b, { x1: 5, y1: 33.5, x2: 17, y2: 33.5, color: 'rgba(214,170,90,0.8)', sw: 0.14 }),
        icon(b, 'diamondSmall', { name: '菱形', cx: 19.5, cy: 33.5, size: 2.6, color: gold }),
        line(b, { x1: 22, y1: 33.5, x2: 34, y2: 33.5, color: 'rgba(214,170,90,0.8)', sw: 0.14 }),
        text(b, '看清底层逻辑，改写人生轨迹', { name: '副标题', x: 5, y: 39.5, pin: 'left', size: 2.9, fitW: 32, weight: 700, color: '#ecd18f' }),
        text(b, '3 个关键 · 一次讲透', {
          name: '金色牌子',
          x: 5,
          y: 47,
          pin: 'left',
          size: 2.6,
          fitW: 20,
          weight: 900,
          color: '#1a1206',
          bg: '#dcae55',
          pad: 1,
          r: 0.4
        }),
        ...steps.flatMap((s, i) => {
          const y = 8 + i * 14.5
          return [
            rect(b, { name: `步骤框 ${i + 1}`, x: 56, y, w: 40, h: 12, r: 0.8, fill: 'rgba(20,18,14,0.75)', stroke: 'rgba(214,170,90,0.7)', sw: 0.14 }),
            icon(b, s.icon, { name: `步骤图标 ${i + 1}`, cx: 62, cy: y + 6, size: 6.5, color: gold, sw: 0.4 }),
            text(b, s.no, { name: `步骤序号 ${i + 1}`, x: 68, y: y + 4, pin: 'left', size: 2.6, font: 'serif', weight: 900, color: gold }),
            text(b, s.title, { name: `步骤标题 ${i + 1}`, x: 73, y: y + 4, pin: 'left', size: 3.4, fitW: 14, font: 'serif', weight: 900, color: g1 }),
            text(b, s.note, { name: `步骤说明 ${i + 1}`, x: 68, y: y + 8.5, pin: 'left', size: 2.3, fitW: 25, weight: 600, color: '#e8dcc0' })
          ]
        })
      ]
    })
  }
}

// 03 前后对比（横版）：左边黑白照片（窗边坐着）、右边暖色照片（站着的背影），顶上两个标题，中间金圈「VS」，底部压暗写两边的三个词
const vsWide: CoverPresetDef = {
  id: 'cv-m03',
  name: '以前的我 vs 现在的我',
  style: '前后对比 · 横版',
  tags: ['vs', 'wide'],
  wide: true,
  build: (b) => {
    const left: BoxOpt = { x: 0, y: 0, w: 49.7, h: WIDE }
    const right: BoxOpt = { x: 50.3, y: 0, w: 49.7, h: WIDE }
    const title = { y: 9, size: 6.4, fitW: 28, font: 'serif', weight: 900, color: '#ffffff', shadow: 1.2, shadowColor: 'rgba(0,0,0,0.55)' }
    return makeSpec(b, {
      bg: '#1a1a1a',
      layers: [
        photo(
          b,
          scene(
            {
              sky: ['#e2b48a', '#d09a6a', '#a8784e'],
              glow: [{ x: 0.6, y: 0.3, r: 0.5, color: 'rgba(255,236,200,0.6)' }],
              ground: { y: 0.82, top: '#9a7050', bottom: '#6a4a34' },
              figures: [{ kind: 'stand', x: 0.55, y: 0.92, h: 0.8, tone: ['#3a2a22', '#f2e2cc'], rim: 'rgba(255,240,210,0.7)' }]
            },
            ...slotPx(b, right)
          ),
          { name: '现在（右边照片）', ...right }
        ),
        photo(
          b,
          scene(
            {
              sky: ['#a8a8a4', '#8a8a86', '#5a5a58'],
              rays: { color: 'rgba(255,255,255,0.35)', n: 3, seed: 4, angle: 24 },
              ground: { y: 0.8, top: '#6a6a66', bottom: '#4a4a48' },
              figures: [{ kind: 'sitBack', x: 0.45, y: 0.86, h: 0.55, tone: ['#3a3a38', '#7a7a76'], rim: 'rgba(255,255,255,0.4)' }]
            },
            ...slotPx(b, left)
          ),
          { name: '以前（左边照片）', ...left }
        ),
        rect(b, { name: '黑白（左）', ...left, fill: '#808080', blend: 'saturation' }),
        rect(b, { name: '分隔线', x: 49.7, y: 0, w: 0.6, h: WIDE, fill: 'rgba(255,255,255,0.85)' }),
        rect(b, { name: '顶部压暗', x: 0, y: 0, w: 100, h: 16, fill: 'rgba(0,0,0,0.45)', fill2: 'rgba(0,0,0,0)' }),
        rect(b, { name: '底部压暗', x: 0, y: 36, w: 100, h: 20.25, fill: 'rgba(0,0,0,0)', fill2: 'rgba(0,0,0,0.8)' }),
        text(b, '以前的我', { name: '左标题', x: 25, ...title }),
        text(b, '现在的我', { name: '右标题', x: 75, ...title }),
        ellipse(b, { name: 'VS 底', x: 43.5, y: 21.6, w: 13, fill: 'rgba(16,14,12,0.85)', stroke: '#d9b25e', sw: 0.35 }),
        text(b, 'VS', { name: 'VS', x: 50, y: 28, size: 6, fitW: 7.5, font: 'anton', weight: 400, color: '#f4d58a', color2: '#c9963c' }),
        text(b, '迷茫 · 焦虑 · 内耗', { name: '左说明', x: 25, y: 49, size: 3.6, fitW: 30, weight: 800, color: '#ffffff' }),
        text(b, '清醒 · 自律 · 发光', { name: '右说明', x: 75, y: 49, size: 3.6, fitW: 30, weight: 800, color: '#ffffff' }),
        icon(b, 'cross', { name: '叉', cx: 7, cy: 49, size: 3, color: '#ff6a5a', sw: 0.5 }),
        icon(b, 'check', { name: '勾', cx: 57, cy: 49, size: 3, color: '#7ae08a', sw: 0.5 })
      ]
    })
  }
}

// 04 日落礁石（横版）：满版海边日落（太阳贴着海面、右边礁石上坐着的背影），左上深棕宋体两行大字 + 细线 + 三行小字，一颗星芒
const toFuture: CoverPresetDef = {
  id: 'cv-m04',
  name: '写给未来的自己（横版）',
  style: '日落礁石 · 横版',
  tags: ['story', 'warm', 'wide'],
  wide: true,
  build: (b) => {
    const brown = '#38220f'
    return makeSpec(b, {
      bg: '#f2c595',
      photo: scene(
        {
          sky: ['#eebf92', '#f5d3a8', '#f8dcb4', '#f3b77e'],
          clouds: { color: '#fbe6c8', y: 0.25, n: 9, seed: 6, opacity: 0.55, spread: 0.25 },
          glow: [{ x: 0.56, y: 0.7, r: 0.4, sy: 0.4, color: 'rgba(255,220,160,0.9)' }],
          sun: { x: 0.56, y: 0.7, r: 0.022, color: '#fff2d6', halo: 'rgba(255,214,150,0.5)' },
          water: { y: 0.72, top: '#e6a874', bottom: '#8a5a44', shine: 'rgba(255,236,200,0.9)', sunX: 0.56 },
          hills: [{ x: 0.86, y: 0.66, w: 0.16, color: '#3a2620', color2: '#1c120e', seed: 6, drop: 0.55 }],
          figures: [{ kind: 'sitBack', x: 0.86, y: 0.67, h: 0.3, silhouette: '#22160f', rim: 'rgba(255,214,160,0.5)' }]
        },
        ...boardPx(b)
      ),
      layers: [
        rect(b, { name: '左侧提亮', x: 0, y: 0, w: 55, h: WIDE, fill: 'rgba(248,226,196,0.55)', fill2: 'rgba(248,226,196,0)', angle: 90 }),
        text(b, '写给\n未来的自己', { name: '主标题', x: 6, y: 17, pin: 'left', size: 8, fitW: 40, font: 'serif', weight: 900, color: brown, lh: 1.35 }),
        line(b, { x1: 6, y1: 29.5, x2: 24, y2: 29.5, color: 'rgba(56,34,15,0.5)', sw: 0.16 }),
        text(b, '愿你历经风雨，\n依然心怀梦想，\n成为自己想成为的人。', { name: '副标题', x: 6, y: 39, pin: 'left', size: 3, fitW: 31, weight: 600, color: brown, lh: 1.8 }),
        icon(b, 'sparkleLine', { name: '星芒', cx: 9, cy: 50.5, size: 3.6, color: '#5a3a20', sw: 0.25 })
      ]
    })
  }
}

// 05 悬疑线索墙（横版）：暗红底，右边一张大特写的脸，左边钉着的线索照片和交错的红线，白色毛笔「真相」+ 红色「只有一个」，红框小字，左下眼睛 + 悬疑
const caseWall: CoverPresetDef = {
  id: 'cv-m05',
  name: '真相只有一个（横版）',
  style: '悬疑线索墙 · 横版',
  tags: ['dark', 'wide'],
  wide: true,
  build: (b) => {
    const red = '#e8262a'
    const brushText = { font: 'longcang', shadow: 1.6, shadowColor: 'rgba(0,0,0,0.8)' }
    const clues: BoxOpt[] = [
      { x: 30, y: 4, w: 13, h: 10, rot: 7 },
      { x: 44, y: 34, w: 12, h: 9, rot: -8 }
    ]
    const clue = (male: boolean): string =>
      scene({ sky: ['#8a8a88', '#5a5a58'], figures: [{ kind: male ? 'bustMale' : 'bust', x: 0.5, y: 1.05, h: 0.9, tone: ['#3a3a3a', '#1a1a1a'] }] }, ...slotPx(b, { x: 0, y: 0, w: 13, h: 10 }))
    return makeSpec(b, {
      bg: '#14070a',
      photo: scene(
        {
          sky: ['#2a0a0e', '#1e080a', '#0e0406'],
          glow: [{ x: 0.74, y: 0.45, r: 0.35, color: 'rgba(200,40,40,0.35)' }],
          figures: [{ kind: 'bust', x: 0.76, y: 1.3, h: 1.25, tone: ['#4a3236', '#0e0608'], rim: 'rgba(255,170,160,0.5)' }],
          rain: { n: 50, seed: 5, color: 'rgba(230,220,220,0.3)', angle: 100, len: [0.04, 0.09] },
          vignette: 0.5
        },
        ...boardPx(b)
      ),
      layers: [
        fullPath(b, 'M0 12L60 30M20 0L52 56M60 4L10 50M36 2L58 40', { name: '红线', stroke: 'rgba(220,30,30,0.7)', sw: 0.18 }),
        ...clues.map((box, i) => photo(b, clue(i % 2 === 1), { name: `线索照片 ${i + 1}`, ...box, stroke: '#f2f2ee', sw: 0.55, shadow: 0.8 })),
        ellipse(b, { name: '图钉', x: 35.8, y: 4, w: 1.4, fill: red }),
        ellipse(b, { name: '图钉', x: 49.3, y: 34, w: 1.4, fill: red }),
        rect(b, { name: '左侧压暗', x: 0, y: 0, w: 60, h: WIDE, fill: 'rgba(14,4,6,0.55)', fill2: 'rgba(14,4,6,0)', angle: 90 }),
        text(b, '真相', { name: '主标题', x: 4, y: 19, pin: 'left', size: 18, fitW: 36, color: '#ffffff', stroke: '#ffffff', sw: 0.4, ...brushText }),
        text(b, '只有一个', { name: '主标题（第二行）', x: 13, y: 33.5, pin: 'left', size: 8, fitW: 30, color: red, stroke: red, sw: 0.3, ...brushText }),
        text(b, '反转不断  烧脑到底', {
          name: '红框小字',
          x: 5,
          y: 43.5,
          pin: 'left',
          size: 3,
          fitW: 28,
          weight: 900,
          color: '#ffffff',
          bg: 'rgba(0,0,0,0.5)',
          pad: 1.2,
          r: 0.3,
          bgStroke: red,
          bgSw: 0.3,
          rot: -3
        }),
        icon(b, 'eye', { name: '眼睛', cx: 7, cy: 51.5, size: 4.4, color: red, sw: 0.5 }),
        text(b, 'SUSPENSE · 悬疑', { name: '角标', x: 10.5, y: 51.5, pin: 'left', size: 2.4, weight: 900, color: red })
      ]
    })
  }
}

// 06 赛博霓虹（横版）：满版霓虹夜城（亮窗、彩色光斑、雨丝），右边青色轮廓光的侧脸，左边青 / 粉霓虹大字一行，紫色霓虹胶囊，电路走线，底部绿色小字
const cyberWide: CoverPresetDef = {
  id: 'cv-m06',
  name: 'AI时代生存指南',
  style: '赛博霓虹 · 横版',
  tags: ['dark', 'know', 'wide'],
  wide: true,
  build: (b) => {
    const neon = (color: string, glow: string) => ({ color, stroke: glow, sw: 0.45, shadow: 2.2, shadowColor: glow, sy: 0, weight: 900 })
    const cyan: TextOpt = { x: 5, y: 21, pin: 'left', size: 12, fitW: 26, ...neon('#e6fbff', '#22b8ff') }
    const c = circuitD(5, 10, [0, 2, 40, 18])
    return makeSpec(b, {
      bg: '#08061a',
      photo: scene(
        {
          sky: ['#08061a', '#160a3a', '#2a0c4a', '#100820'],
          glow: [
            { x: 0.3, y: 0.7, r: 0.35, color: 'rgba(0,200,255,0.25)' },
            { x: 0.75, y: 0.45, r: 0.35, color: 'rgba(255,40,200,0.3)' }
          ],
          skyline: [
            { y: 0.86, h: 0.5, color: '#120c2c', seed: 6, lit: ['#3ae0ff', '#ff4fd8', '#b07aff'], litRate: 0.22 },
            { y: 1.0, h: 0.4, color: '#0a0718', seed: 11, x: [-0.02, 0.6], lit: ['#3ae0ff', '#ff4fd8'], litRate: 0.18 }
          ],
          bokeh: { colors: ['#3ae0ff', '#ff4fd8', '#b07aff', '#5dffb0'], n: 40, seed: 8, r: [0.003, 0.01], y: [0.3, 1], blur: 3, opacity: 0.7 },
          rain: { n: 50, seed: 3, color: 'rgba(160,220,255,0.3)', angle: 98, len: [0.04, 0.09] },
          figures: [{ kind: 'profile', flip: true, x: 0.8, y: 1.2, h: 1.02, tone: ['#2a2040', '#0a0818'], rim: 'rgba(80,220,255,0.9)' }]
        },
        ...boardPx(b)
      ),
      layers: [
        rect(b, { name: '左侧压暗', x: 0, y: 0, w: 62, h: WIDE, fill: 'rgba(8,6,26,0.6)', fill2: 'rgba(8,6,26,0)', angle: 90 }),
        fullPath(b, c.lines, { name: '电路走线', stroke: 'rgba(120,200,255,0.45)', sw: 0.1, shadow: 0.8, shadowColor: '#40a0ff', sy: 0 }),
        fullPath(b, c.pads, { name: '电路焊点', fill: '#9fd8ff' }),
        text(b, 'FUTURE IS NOW · 未来已来', { name: '小标题', x: 5, y: 9, pin: 'left', size: 2.6, fitW: 30, weight: 900, color: '#7ff0ff', shadow: 1.2, shadowColor: '#00c8ff', sy: 0 }),
        text(b, '赛博', { name: '主标题', ...cyan }),
        text(b, '觉醒', { name: '主标题（第二段）', ...cyan, x: textEnd('赛博', cyan) + 2, ...neon('#ffe6f8', '#ff2ab8') }),
        text(b, 'AI时代生存指南', {
          name: '霓虹胶囊',
          x: 5.5,
          y: 35,
          pin: 'left',
          size: 4,
          fitW: 30,
          weight: 900,
          color: '#ffffff',
          bg: 'rgba(30,6,60,0.7)',
          pad: 1.4,
          r: 1.6,
          bgStroke: '#c06aff',
          bgSw: 0.35,
          shadow: 1.2,
          shadowColor: '#b040ff'
        }),
        text(b, '科技 · 未来 · 新机遇', { name: '底部文字', x: 5, y: 47, pin: 'left', size: 3.2, fitW: 30, weight: 900, color: '#5dffb0', shadow: 1.2, shadowColor: 'rgba(0,255,160,0.6)', sy: 0 })
      ]
    })
  }
}

// 07 知识三步（横版）：深蓝底（右边戴眼镜的人像、背后蓝色光晕），左边蓝色小胶囊、白色粗字、黄色超大「3步」，底部三个圆圈图标 + 箭头 + 说明
const learnFast: CoverPresetDef = {
  id: 'cv-m07',
  name: '3步吃透任何知识',
  style: '知识三步 · 横版',
  tags: ['know', 'wide'],
  wide: true,
  build: (b) => {
    const person: BoxOpt = { x: 58, y: 2, w: 42, h: 54.25 }
    const steps: Array<{ icon: IconName; label: string }> = [
      { icon: 'book', label: '输入' },
      { icon: 'layers', label: '简化' },
      { icon: 'pen', label: '输出' }
    ]
    const big: TextOpt = { x: 5, y: 25, pin: 'left', size: 15, fitW: 22, weight: 900, color: '#ffd21f', shadow: 1.2 }
    return makeSpec(b, {
      bg: '#081428',
      layers: [
        full(b, { name: '底色渐变', fill: '#0e2448', fill2: '#060e1e', angle: 90 }),
        ellipse(b, { name: '蓝色光晕', x: 52, y: 0, w: 50, h: 56, fill: 'rgba(40,120,255,0.4)', fill2: 'rgba(40,120,255,0)', radial: true }),
        icon(b, 'brain', { name: '大脑', cx: 60, cy: 14, size: 9, color: '#5ac8ff', sw: 0.35, shadow: 1.4, shadowColor: '#2a8aff', sy: 0, opacity: 0.8 }),
        photo(
          b,
          scene({ sky: [], figures: [{ kind: 'bustMale', x: 0.55, y: 1.0, h: 0.98, tone: ['#3a4250', '#0c1220'], rim: 'rgba(140,200,255,0.6)' }] }, ...slotPx(b, person)),
          { name: '人像（抠图 PNG 效果最好）', ...person, fit: 'contain' }
        ),
        text(b, '10分钟看懂 · 高效学习法', { name: '蓝色胶囊', x: 5, y: 8, pin: 'left', size: 2.8, fitW: 28, weight: 800, color: '#ffffff', bg: '#2a6adf', pad: 1, r: 0.8 }),
        text(b, '3步', big),
        text(b, '吃透\n任何知识', { name: '主标题', x: textEnd('3步', big) + 2, y: 25, pin: 'left', size: 6.4, fitW: 26, weight: 900, color: '#ffffff', lh: 1.2, shadow: 1.2 }),
        ...steps.flatMap((s, i) => {
          const cx = 10 + i * 17
          return [
            ellipse(b, { name: `图标圈 ${i + 1}`, x: cx - 5, y: 36, w: 10, fill: 'rgba(10,30,60,0.85)', stroke: 'rgba(200,225,255,0.85)', sw: 0.2 }),
            icon(b, s.icon, { name: `图标 ${i + 1}`, cx, cy: 41, size: 5.4, color: '#ffffff', sw: 0.35 }),
            text(b, s.label, { name: `图标说明 ${i + 1}`, x: cx, y: 50.5, size: 2.8, fitW: 6, weight: 800, color: '#ffffff' }),
            ...(i < steps.length - 1 ? [icon(b, 'arrowLong', { name: '箭头', cx: cx + 8.5, cy: 41, size: 4.5, color: 'rgba(200,225,255,0.8)', sw: 0.2 })] : [])
          ]
        })
      ]
    })
  }
}

// 08 国风水墨（横版）：满版米白水墨山（远山、山间楼阁、一轮红日、几只飞鸟），右边竖排黑色毛笔大字 + 竖排小字 + 红印章，左下红色笔刷小字
const mountainsRivers: CoverPresetDef = {
  id: 'cv-m08',
  name: '山河故人',
  style: '国风水墨 · 横版',
  tags: ['story', 'zen', 'wide'],
  wide: true,
  build: (b) => {
    const ink = '#141210'
    return makeSpec(b, {
      bg: '#e6e1d6',
      photo: scene(
        {
          sky: ['#ece8de', '#e2ddd0', '#d4cec0'],
          sun: { x: 0.18, y: 0.24, r: 0.045, color: '#c8321e' },
          mountains: [
            { y: 0.66, amp: 0.36, color: '#b4b0a6', color2: '#dcd8ce', seed: 5, jag: 0.6, n: 6, haze: 'rgba(236,232,224,0.85)' },
            { y: 0.86, amp: 0.34, color: '#6e6c66', color2: '#c4c0b6', seed: 10, jag: 0.65, n: 7, haze: 'rgba(232,228,220,0.85)' },
            { y: 1.04, amp: 0.26, color: '#2e2d2a', color2: '#8a877e', seed: 14, jag: 0.6, n: 6 }
          ],
          things: [{ kind: 'pavilion', x: 0.36, y: 0.66, h: 0.2, color: '#2a2826', color2: '#4a4440', accent: '#e8c58a' }],
          vignette: 0.2
        },
        ...boardPx(b)
      ),
      layers: [
        fullImage(grain(960, 540, { alpha: 0.18, freq: 0.8, seed: 3 }), { name: '宣纸纹', blend: 'multiply' }),
        path(b, 'M0 2Q2 0 4 2Q6 0 8 2M12 6Q13.5 4.5 15 6Q16.5 4.5 18 6M5 10Q6 9 7 10Q8 9 9 10', {
          name: '飞鸟',
          x: 24,
          y: 12,
          w: 14,
          h: 8,
          vb: [18, 11],
          stroke: 'rgba(20,18,16,0.7)',
          sw: 0.16,
          locked: true
        }),
        text(b, '山\n河\n故\n人', { name: '主标题（竖排）', x: 84, y: 24, size: 10.5, font: 'longcang', color: ink, stroke: ink, sw: 0.3, lh: 1.02 }),
        text(b, '一\n壶\n浊\n酒\n·\n半\n生\n江\n湖', { name: '竖排小字', x: 73, y: 22, size: 3.2, font: 'serif', weight: 900, color: ink, lh: 1.08 }),
        icon(b, 'seal', { name: '红印章', cx: 73, cy: 43.5, size: 4, color: '#c8321e' }),
        text(b, '人文纪录 · 第一集', { name: '红色笔刷', x: 5, y: 50, pin: 'left', size: 3, fitW: 21, font: 'serif', weight: 900, color: '#ffffff', bg: '#b31c14', plate: 'brush', pad: 1.3, seed: 6 })
      ]
    })
  }
}

// 09 牛皮纸拍立得（横版）：牛皮纸底，左边手写体标题 + 下划线 + 叶子 + 两行小字 + 小标签，右边三张斜放的拍立得（各一截胶带），右下邮戳
const kraftCollage: CoverPresetDef = {
  id: 'cv-m09',
  name: '记录生活的温度（拼贴）',
  style: '牛皮纸拍立得 · 横版',
  tags: ['vlog', 'warm', 'wide'],
  wide: true,
  build: (b) => {
    const ink = '#2a241e'
    const shots: Array<{ x: number; y: number; rot: number; sky: string[]; kind: 'bust' | 'stand' | 'cup' }> = [
      { x: 50, y: 9, rot: -7, sky: ['#d8d2c6', '#b8afa0'], kind: 'bust' },
      { x: 66, y: 16, rot: 5, sky: ['#cfdce2', '#9fb6c0'], kind: 'stand' },
      { x: 82, y: 7, rot: -3, sky: ['#efe2cc', '#d6c2a2'], kind: 'cup' }
    ]
    return makeSpec(b, {
      bg: '#e2d3ba',
      layers: [
        full(b, { name: '底色渐变', fill: '#e8dbc4', fill2: '#d8c6a8', angle: 90 }),
        fullImage(grain(960, 540, { alpha: 0.3, freq: 0.75, seed: 8 }), { name: '纸纹', blend: 'multiply' }),
        text(b, '记录生活的温度', { name: '主标题', x: 5, y: 17, pin: 'left', size: 6.4, fitW: 43, font: 'marker', weight: 400, color: ink }),
        path(b, 'M0 3Q30 0 60 2T100 1.5', { name: '手绘下划线', x: 5, y: 21.5, w: 40, h: 2, vb: [100, 3], stroke: ink, sw: 0.18, locked: true }),
        icon(b, 'leafSprig', { name: '叶子', cx: 46, cy: 10, size: 6, color: ink, sw: 0.3, rot: 20 }),
        text(b, '在平凡的日子里，\n收藏心动的时刻。', { name: '副标题', x: 5, y: 31, pin: 'left', size: 3, fitW: 25, weight: 600, color: ink, lh: 1.7 }),
        text(b, 'VLOG · 日常碎片', { name: '小标签', x: 5, y: 42, pin: 'left', size: 2.4, fitW: 17, weight: 800, color: '#f6efe2', bg: '#6a4e34', pad: 0.9, r: 0.4 }),
        ...shots.flatMap((s, i) => {
          const frame: BoxOpt = { x: s.x, y: s.y, w: 17, h: 21, rot: s.rot }
          const pic: BoxOpt = { x: s.x + 1.2, y: s.y + 1.2, w: 14.6, h: 15, rot: s.rot }
          const art = scene(
            {
              sky: s.sky,
              glow: [{ x: 0.3, y: 0.3, r: 0.5, color: 'rgba(255,250,240,0.7)' }],
              ...(s.kind === 'cup'
                ? { things: [{ kind: 'cup' as const, x: 0.5, y: 0.9, h: 0.5, color: '#f2ede6', color2: '#c4baa8', accent: '#8a5a34' }] }
                : { figures: [{ kind: s.kind, x: 0.5, y: s.kind === 'bust' ? 1.04 : 0.98, h: s.kind === 'bust' ? 0.8 : 0.85, tone: ['#3a3430', '#8a8070'] as [string, string] }] })
            },
            ...slotPx(b, pic)
          )
          return [
            rect(b, { name: `拍立得相纸 ${i + 1}`, ...frame, fill: '#fbf9f4', shadow: 1, shadowColor: 'rgba(60,40,20,0.35)', sy: 0.4 }),
            photo(b, art, { name: `照片 ${i + 1}`, ...pic }),
            rect(b, { name: `胶带 ${i + 1}`, x: s.x + 5.5, y: s.y - 1.5, w: 7, h: 3, rot: s.rot - 4, fill: 'rgba(236,224,196,0.85)', stroke: 'rgba(200,184,150,0.6)', sw: 0.08 })
          ]
        }),
        ellipse(b, { name: '邮戳', x: 86, y: 44, w: 10, h: 7, rot: -12, stroke: 'rgba(90,70,50,0.45)', sw: 0.2 }),
        path(b, 'M0 2Q5 0 10 2T20 2M0 5Q5 3 10 5T20 5M0 8Q5 6 10 8T20 8', {
          name: '邮戳波纹',
          x: 88,
          y: 45,
          w: 9,
          h: 4.5,
          rot: -12,
          vb: [20, 10],
          stroke: 'rgba(90,70,50,0.4)',
          sw: 0.14,
          locked: true
        })
      ]
    })
  }
}

// 10 燃系光轨（横版）：满版紫 → 橙光轨（右边奔跑大笑的侧脸），左边斜着的白色小字、黄色超大「100」+ 白色斜体「天逆袭计划」，黄色笔刷下划线，小字，白描边胶囊
const hundredDays: CoverPresetDef = {
  id: 'cv-m10',
  name: '100天逆袭计划',
  style: '燃系光轨 · 横版',
  tags: ['fire', 'wide'],
  wide: true,
  build: (b) => {
    const num: TextOpt = { x: 4.5, y: 26, pin: 'left', size: 18, fitW: 25, font: 'anton', weight: 400, color: '#ffe04a', color2: '#ffa21a', rot: -6, shadow: 1.2, shadowColor: 'rgba(60,0,80,0.6)' }
    return makeSpec(b, {
      bg: '#3a1470',
      photo: scene(
        {
          sky: ['#2a0f6a', '#6a1fa8', '#c0309a', '#ff6a3a'],
          dir: 'd',
          glow: [{ x: 0.78, y: 0.4, r: 0.4, color: 'rgba(255,128,60,0.55)' }],
          streaks: [
            { n: 30, seed: 4, colors: ['#ffb347', '#ff7a2a', '#ffd36a'], angle: -24, len: [0.12, 0.32], w: [0.002, 0.008], y: [0.1, 1.1], glow: 5 },
            { n: 16, seed: 9, colors: ['#ff5ab4', '#ffffff'], angle: -24, len: [0.08, 0.2], w: [0.001, 0.004], glow: 3 }
          ],
          bokeh: { colors: ['#ffffff', '#ffd36a'], n: 30, seed: 3, r: [0.002, 0.005], blur: 1, opacity: 0.8 },
          figures: [{ kind: 'profile', x: 0.78, y: 1.16, h: 0.98, tone: ['#3a1a40', '#d0389a'], rim: 'rgba(255,220,160,0.8)' }]
        },
        ...boardPx(b)
      ),
      layers: [
        rect(b, { name: '左侧压暗', x: 0, y: 0, w: 60, h: WIDE, fill: 'rgba(40,10,80,0.5)', fill2: 'rgba(40,10,80,0)', angle: 90 }),
        text(b, '高能量时刻', { name: '小标题', x: 6, y: 8, pin: 'left', size: 3.4, fitW: 17, weight: 800, color: '#ffffff', rot: -6, shadow: 0.8 }),
        text(b, '100', num),
        text(b, '天逆袭计划', {
          name: '主标题',
          x: textEnd('100', num) + 1,
          y: 25,
          pin: 'left',
          size: 7.6,
          fitW: 34,
          weight: 900,
          italic: true,
          color: '#ffffff',
          rot: -6,
          shadow: 1.2,
          shadowColor: 'rgba(60,0,80,0.6)'
        }),
        brush(b, { name: '黄色笔刷', x: 5, y: 35.5, w: 52, h: 2.4, rot: -6, fill: '#ffd21f', seed: 5, locked: true }),
        text(b, '自律 · 成长 · 执行力', { name: '副标题', x: 6, y: 42, pin: 'left', size: 3.2, fitW: 26, weight: 800, color: '#ffffff', rot: -4, shadow: 0.8 }),
        text(b, '从今天开始改变', {
          name: '描边胶囊',
          x: 6.5,
          y: 50,
          pin: 'left',
          size: 2.8,
          fitW: 18,
          weight: 700,
          color: '#ffffff',
          bg: 'rgba(255,255,255,0.08)',
          pad: 1.2,
          r: 3,
          bgStroke: '#ffffff',
          bgSw: 0.2
        }),
        fullPath(b, streaksD(7, 5, [0, 30, 60, 56], -24, [8, 20]), { name: '光轨', stroke: 'rgba(255,255,255,0.5)', sw: 0.12, shadow: 0.8, shadowColor: '#ffffff', sy: 0 })
      ]
    })
  }
}

export const SHEET13: CoverPresetDef[] = [slowlyBloom, threeSteps, vsWide, toFuture, caseWall, cyberWide, learnFast, mountainsRivers, kraftCollage, hundredDays]
