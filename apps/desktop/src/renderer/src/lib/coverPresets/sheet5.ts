/**
 * 封面预设 · 横版 16:9（参考「排版参考1/封面」里的七张视频截图：红色双人电影海报、杂志大字、街拍大字、
 * 漫画集中线带货、解说评论、旅拍纪录片、人物纪录片）。截图右下角的视频时长角标不做进封面。
 * 截图里的国名、地名、人名、品牌名都换成了通用的字（套用后自己改）。
 *
 * 横版只出 16:9，版面宽 100、高 56.25 单位（见 kit.ts）。
 */
import { scene } from './art'
import {
  boardPx,
  burstD,
  full,
  fullPath,
  line,
  makeSpec,
  photo,
  rect,
  slotPx,
  text,
  textWidth,
  type Board,
  type BoxOpt,
  type CoverPresetDef,
  type TextOpt
} from './kit'
import type { CoverTextLayer } from '../coverDraw'

const WIDE = 56.25

/**
 * 一行字分几段颜色（每段一个文字图层），整行转 rot 度：各段的中心沿着转过的基线排开，转完还是连在一起的一行。
 * x = 整行左边、y = 行中心（单位）
 */
function runAlong(
  b: Board,
  parts: Array<{ t: string; name: string; color: string; color2?: string }>,
  o: Omit<TextOpt, 'color' | 'pin' | 'fitW'> & { x: number; y: number }
): CoverTextLayer[] {
  const font = o.font ?? 'sans'
  const weight = o.weight ?? 800
  const a = ((o.rot ?? 0) * Math.PI) / 180
  let at = 0
  return parts.map((p) => {
    const w = textWidth(p.t, o.size, font, weight, o.ls ?? 0)
    const mid = at + w / 2
    at += w
    return text(b, p.t, { ...o, name: p.name, color: p.color, color2: p.color2, x: o.x + Math.cos(a) * mid, y: o.y + Math.sin(a) * mid })
  })
}

// 01 红色双人海报：满版底图（左右两张侧脸）去色 + 红色正片叠底 = 红黑双色调，中间黑色毛笔英文片名、底部一行字距很宽的小字
const swingMiss: CoverPresetDef = {
  id: 'cv-e01',
  name: 'SWING and a MISS',
  style: '红色电影海报',
  tags: ['wide'],
  wide: true,
  build: (b) => {
    const red = '#ff2a2a'
    const ink = '#0a0a0a'
    return makeSpec(b, {
      bg: '#ffffff',
      // 一张满版底图（两个人一左一右，中间留白）：整张去色再叠红色正片叠底 = 红黑双色调，白的地方就是大红底。
      // 人像别太黑：叠完是暗红，和黑色片名分得开；轮廓光叠成一圈亮红
      photo: scene(
        {
          sky: ['#ffffff'],
          figures: [
            { kind: 'profile', x: 0.085, y: 1.39, h: 1.36, tone: ['#7a7a7a', '#343434'], rim: 'rgba(255,255,255,0.7)' },
            { kind: 'profile', flip: true, x: 0.915, y: 1.36, h: 1.36, tone: ['#7a7a7a', '#343434'], rim: 'rgba(255,255,255,0.7)' }
          ]
        },
        ...boardPx(b)
      ),
      layers: [
        full(b, { name: '去色', fill: '#808080', blend: 'saturation' }),
        full(b, { name: '红色调', fill: red, blend: 'multiply' }),
        text(b, 'SWING', { name: '片名', x: 39.5, y: 23.5, size: 13, fitW: 28, font: 'dafoe', color: ink, stroke: ink, sw: 0.15, rot: -5 }),
        text(b, 'and a', { name: '片名（中间）', x: 43.5, y: 34.5, size: 8, font: 'dafoe', color: ink, stroke: ink, sw: 0.1, rot: -5 }),
        text(b, 'MISS', { name: '片名（后半）', x: 62.5, y: 26.5, size: 15, fitW: 21, font: 'dafoe', color: ink, stroke: ink, sw: 0.15, rot: -5 }),
        text(b, 'A SHORT FILM BY YOUR STUDIO', { name: '署名', x: 50, y: 52, size: 1.4, fitW: 36, ls: 0.6, weight: 700, color: '#1a0505' })
      ]
    })
  }
}

// 02 时尚杂志：满版明亮的室内人像（人在右边），左边留白，深蓝灰细衬线大字 MUSE + 几行字距很宽的小字和细线
const editorial: CoverPresetDef = {
  id: 'cv-e02',
  name: 'MUSE 杂志大字',
  style: '时尚杂志',
  tags: ['wide', 'zen'],
  wide: true,
  build: (b) => {
    const ink = '#34495e'
    return makeSpec(b, {
      bg: '#f4f2ef',
      photo: scene(
        {
          sky: ['#f7f6f3', '#ecebe7', '#e2e0db'],
          glow: [{ x: 0.7, y: 0.3, r: 0.5, color: 'rgba(255,255,255,0.9)' }],
          rays: { color: 'rgba(255,255,255,0.6)', n: 3, seed: 6, angle: 24 },
          figures: [{ kind: 'stand', x: 0.76, y: 1.04, h: 0.98, tone: ['#3a3532', '#e9e6e1'], rim: 'rgba(255,255,255,0.8)' }]
        },
        ...boardPx(b)
      ),
      layers: [
        rect(b, { name: '左侧留白', x: 0, y: 0, w: 64, h: WIDE, fill: 'rgba(250,249,247,0.94)', fill2: 'rgba(250,249,247,0)', angle: 90 }),
        text(b, 'ISSUE 01', { name: '小标题', x: 4, y: 23, pin: 'left', size: 3, fitW: 16, ls: 0.8, font: 'cormorant', weight: 500, color: ink }),
        line(b, { x1: 4, y1: 25.6, x2: 25, y2: 25.6, color: ink, sw: 0.1 }),
        text(b, 'FASHION · MODEL · FILM', { name: '小字', x: 4, y: 28.4, pin: 'left', size: 1.3, fitW: 22, ls: 0.5, weight: 500, color: ink }),
        text(b, 'MUSE', { name: '主标题', x: 3, y: 37.5, pin: 'left', size: 17, fitW: 44, font: 'cormorant', weight: 500, color: ink }),
        line(b, { x1: 9, y1: 47.2, x2: 15, y2: 47.2, color: ink, sw: 0.1 }),
        line(b, { x1: 37, y1: 47.2, x2: 43, y2: 47.2, color: ink, sw: 0.1 }),
        text(b, 'YOUR NAME', { name: '副标题', x: 26, y: 47.2, size: 2.4, fitW: 20, ls: 1, font: 'cormorant', weight: 500, color: ink }),
        line(b, { x1: 4, y1: 49.8, x2: 31, y2: 49.8, color: ink, sw: 0.1 }),
        text(b, 'STUDIO EDITORIAL', { name: '署名', x: 4, y: 52, pin: 'left', size: 1.3, fitW: 23, ls: 0.8, weight: 500, color: 'rgba(52,73,94,0.75)' })
      ]
    })
  }
}

// 03 街拍大字：满版城市街景（两边高楼、远处楼群），顶上两行红色超宽粗体英文
const openGate: CoverPresetDef = {
  id: 'cv-e03',
  name: 'OPENGATE 街拍',
  style: '城市街拍',
  tags: ['wide'],
  wide: true,
  build: (b) => {
    const red = '#e8261c'
    return makeSpec(b, {
      bg: '#1a1816',
      photo: scene(
        {
          sky: ['#d9d2c2', '#a59c8a', '#5a554c', '#26231f'],
          glow: [{ x: 0.5, y: 0.5, r: 0.28, color: 'rgba(255,236,200,0.7)' }],
          skyline: [
            { y: 0.8, h: 0.3, color: '#6a645a', seed: 3, x: [0.3, 0.7] },
            { y: 0.86, h: 0.78, color: '#2a2622', seed: 7, x: [-0.02, 0.34] },
            { y: 0.86, h: 0.7, color: '#24201c', seed: 12, x: [0.64, 1.02] }
          ],
          ground: { y: 0.84, top: '#4a443c', bottom: '#14120f' },
          vignette: 0.55
        },
        ...boardPx(b)
      ),
      layers: [
        text(b, 'OPENGATE', { name: '主标题', x: 46.5, y: 7, size: 9, fitW: 87, font: 'unbounded', weight: 800, color: red }),
        text(b, 'CITY WALK · SHOT ON PHONE', { name: '副标题', x: 46.5, y: 15, size: 3.4, fitW: 77, font: 'unbounded', weight: 800, color: red })
      ]
    })
  }
}

// 04 漫画集中线带货：白底黑色集中线，左边抠图人像（指着产品），产品抠图，黑白描边毛笔字「有多夯？」（夯是红字），金色大价格
const howHot: CoverPresetDef = {
  id: 'cv-e04',
  name: '有多夯？',
  style: '漫画带货',
  tags: ['wide'],
  wide: true,
  build: (b) => {
    const person: BoxOpt = { x: 4, y: 2, w: 50, y2: WIDE }
    const product: BoxOpt = { x: 44, y: 18, w: 31, h: 26 }
    const brushText = { size: 12.6, font: 'longcang', weight: 400, stroke: '#ffffff', sw: 0.7, stroke2: '#111111', sw2: 0.5, rot: -8 }
    return makeSpec(b, {
      bg: '#ffffff',
      layers: [
        fullPath(b, burstD(7, 62, 26, 96, 17, 95), { name: '集中线', fill: '#141414' }),
        photo(
          b,
          scene({ sky: [], figures: [{ kind: 'bustMale', x: 0.48, y: 1.02, h: 0.96, tone: ['#2c2c2c', '#0a0a0a'], rim: 'rgba(255,255,255,0.4)' }] }, ...slotPx(b, person)),
          { name: '人像（抠图 PNG 效果最好）', ...person, fit: 'contain' }
        ),
        photo(
          b,
          scene({ sky: [], things: [{ kind: 'box', x: 0.5, y: 0.96, h: 0.92, color: '#eef0f3', color2: '#b8bdc5' }] }, ...slotPx(b, product)),
          { name: '产品图（抠图 PNG 效果最好）', ...product, fit: 'contain' }
        ),
        ...runAlong(
          b,
          [
            { t: '有多', name: '标题', color: '#111111' },
            { t: '夯', name: '标题（强调）', color: '#e8261c' },
            { t: '？', name: '标题（问号）', color: '#111111' }
          ],
          { x: 42, y: 17.5, ...brushText }
        ),
        text(b, '¥97999', {
          name: '价格',
          x: 67,
          y: 43.5,
          size: 11,
          fitW: 41,
          weight: 900,
          italic: true,
          color: '#ffe27a',
          color2: '#f09a18',
          stroke: '#1a1206',
          sw: 0.7,
          stroke2: '#ffffff',
          sw2: 0.5,
          shadow: 1,
          shadowColor: 'rgba(0,0,0,0.4)'
        })
      ]
    })
  }
}

// 05 解说评论：深色底，左边一块背景图（换图格，往右、往下渐隐），空心描边的英文大字压着荧光绿粗字，红色调小配图，右边抠图人像，底部白色粗字
const explainer: CoverPresetDef = {
  id: 'cv-e05',
  name: '大揭秘 你不知道的真相',
  style: '解说评论',
  tags: ['wide', 'know'],
  wide: true,
  build: (b) => {
    const back: BoxOpt = { x: 0, y: 0, w: 64, h: 40 }
    const small: BoxOpt = { x: 22, y: 25, w: 30, h: 21 }
    const person: BoxOpt = { x: 58, y: 3, w: 42, y2: WIDE }
    return makeSpec(b, {
      bg: '#141414',
      layers: [
        photo(
          b,
          scene(
            {
              sky: ['#1c2c60', '#26366f', '#161b34'],
              glow: [
                { x: 0.32, y: 0.38, r: 0.55, color: 'rgba(96,146,255,0.5)' },
                { x: 0.82, y: 0.18, r: 0.35, color: 'rgba(255,128,84,0.38)' }
              ],
              bokeh: { colors: ['#7aa6ff', '#ffd27a', '#ffffff'], n: 26, seed: 4, r: [0.01, 0.035], blur: 6, opacity: 0.6 },
              skyline: { y: 1, h: 0.32, color: '#0e1430', seed: 8 }
            },
            ...slotPx(b, back)
          ),
          { name: '背景图', ...back }
        ),
        rect(b, { name: '右侧渐隐', x: 38, y: 0, w: 26, h: 40, fill: 'rgba(20,20,20,0)', fill2: 'rgba(20,20,20,1)', angle: 90 }),
        rect(b, { name: '下方渐隐', x: 0, y: 26, w: 64, h: 14, fill: 'rgba(20,20,20,0)', fill2: 'rgba(20,20,20,1)' }),
        photo(
          b,
          scene(
            {
              sky: ['#d6d6d6', '#a8a8a8'],
              figures: [{ kind: 'bustMale', x: 0.5, y: 1.08, h: 0.92, tone: ['#3a3a3a', '#161616'], rim: 'rgba(255,255,255,0.4)' }]
            },
            ...slotPx(b, small)
          ),
          { name: '配图（红色调）', ...small, r: 3 }
        ),
        rect(b, { name: '红色调', ...small, r: 3, fill: '#ff3a1a', blend: 'multiply' }),
        text(b, 'INSIDE', { name: '空心英文', x: 40, y: 16.5, size: 22, fitW: 60.5, font: 'anton', color: 'rgba(0,0,0,0)', stroke: '#ffffff', sw: 0.22 }),
        text(b, '大揭秘', {
          name: '主标题',
          x: 39.7,
          y: 15.5,
          size: 20,
          fitW: 60.5,
          weight: 900,
          color: '#a8ff1a',
          stroke: '#0a0a0a',
          sw: 0.5,
          shadow: 1,
          shadowColor: 'rgba(0,0,0,0.5)'
        }),
        photo(
          b,
          scene(
            { sky: [], figures: [{ kind: 'bustMale', x: 0.5, y: 1.02, h: 0.98, tone: ['#2a2a2a', '#c9d1dd'], rim: 'rgba(255,255,255,0.6)' }] },
            ...slotPx(b, person)
          ),
          { name: '人像（抠图 PNG 效果最好）', ...person, fit: 'contain' }
        ),
        text(b, '你不知道的真相', { name: '副标题', x: 50, y: 50.3, size: 11, fitW: 80, weight: 900, color: '#ffffff', stroke: '#0a0a0a', sw: 0.6 })
      ]
    })
  }
}

// 06 旅拍纪录片：满版雪山湖景（左边背包客的背影），中间白色细衬线英文小字 + 大字
const unseenTrip: CoverPresetDef = {
  id: 'cv-e06',
  name: 'BEYOND 旅拍纪录',
  style: '旅拍纪录片',
  tags: ['travel', 'wide'],
  wide: true,
  build: (b) =>
    makeSpec(b, {
      bg: '#6a7a84',
      photo: scene(
        {
          sky: ['#8e9ca4', '#b6c2c6', '#9aa8ae'],
          clouds: { color: '#e8eef0', y: 0.16, n: 10, seed: 3, opacity: 0.5 },
          mountains: [
            { y: 0.62, amp: 0.26, color: '#c3ced4', color2: '#6f7f89', seed: 5, jag: 0.6, n: 6, haze: 'rgba(200,210,216,0.4)' },
            { y: 0.645, amp: 0.1, color: '#6a7a84', color2: '#4a5a64', seed: 9, jag: 0.5, n: 8 }
          ],
          water: { y: 0.645, top: '#5a7080', bottom: '#22323e', shine: 'rgba(220,230,240,0.35)', sunX: 0.55 },
          figures: [{ kind: 'stand', x: 0.24, y: 1.1, h: 0.92, silhouette: '#14181c', rim: 'rgba(220,230,240,0.35)' }],
          vignette: 0.3
        },
        ...boardPx(b)
      ),
      layers: [
        text(b, 'THE UNSEEN · JOURNEY', {
          name: '小标题',
          x: 50,
          y: 25,
          size: 2,
          fitW: 26.5,
          ls: 0.4,
          font: 'cormorant',
          weight: 500,
          color: '#ffffff',
          shadow: 1,
          shadowColor: 'rgba(0,0,0,0.6)'
        }),
        text(b, 'BEYOND', {
          name: '主标题',
          x: 50,
          y: 31.5,
          size: 8,
          fitW: 28,
          font: 'cormorant',
          weight: 500,
          color: '#ffffff',
          stroke: '#ffffff',
          sw: 0.08,
          shadow: 1.4,
          shadowColor: 'rgba(0,0,0,0.6)'
        })
      ]
    })
}

// 07 人物纪录片：满版人物特写（脸在正中），左右两块红色粗黑描边大字，把脸让出来
const escapeTitle: CoverPresetDef = {
  id: 'cv-e07',
  name: '逃离城市',
  style: '人物纪录片',
  tags: ['wide'],
  wide: true,
  build: (b) => {
    const big = { size: 20, fitW: 40, weight: 900, color: '#ff1a1a', stroke: '#000000', sw: 0.9, shadow: 1.2, shadowColor: 'rgba(0,0,0,0.55)' }
    return makeSpec(b, {
      bg: '#6a6a50',
      photo: scene(
        {
          sky: ['#9fc6e0', '#c9dde6', '#b8b49a', '#8a8462'],
          glow: [{ x: 0.5, y: 0.5, r: 0.4, color: 'rgba(255,248,230,0.4)' }],
          ground: { y: 0.62, top: '#9a9270', bottom: '#5a5440' },
          figures: [{ kind: 'bustMale', x: 0.5, y: 1.06, h: 0.98, tone: ['#4c5058', '#24272c'], rim: 'rgba(255,250,230,0.45)' }],
          vignette: 0.35
        },
        ...boardPx(b)
      ),
      layers: [
        text(b, '逃离', { name: '标题（左）', x: 22, y: 30, ...big }),
        text(b, '城市', { name: '标题（右）', x: 78, y: 30, ...big })
      ]
    })
  }
}

export const SHEET5: CoverPresetDef[] = [swingMiss, editorial, openGate, howHot, explainer, unseenTrip, escapeTitle]
