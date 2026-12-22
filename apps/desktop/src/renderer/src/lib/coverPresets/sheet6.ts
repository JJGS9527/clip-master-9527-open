/**
 * 封面预设 · Vlog 拼贴（横版 16:9，参考「排版参考1/封面/1」里的 vlog 封面截图）。
 *
 * 前六款照参考逐款做：剪辑时间线色块 + 抠图人像 + 弧形大字、三联拼图 + 荧光大字、黑白大片 + 衬线字、
 * 烟雾底 + 抠图大头和飞起来的物件、街拍双人 + 斜体大字、三联拼图 + 手写标注 + 贴纸。
 * 后四款是从另外几张参考里学来的做法：四宫格 + 手写标注、照片上画大箭头指人、抠图人像描白边 + 圆角相框、
 * 色调分区 + 抠图美食 + 手写箭头标注。
 *
 * - 照片格放的是 vlog 自己的画面（模板填空里换图，可以直接取视频里的一帧）；
 * - 名字里带「抠图」的格子换完图点「抠图」：人像 / 物件的背景变透明，白边、发光跟着轮廓走；
 * - 小表情、闪光、手绘心、涂鸦、星芒用的是程序自带的贴纸和动效（和视频里同一套，属性里能改颜色、文字）。
 *
 * 截图上的视频时长、合辑角标不做进封面；地名、人名、品牌名换成了通用的字。
 */
import { scene, type Figure, type Scene, type Thing } from './art'
import { ICONS } from './icons'
import {
  bandPath,
  boardPx,
  full,
  icon,
  makeSpec,
  motion,
  path,
  photo,
  rect,
  slotPx,
  sticker,
  text,
  type Board,
  type BoxOpt,
  type CoverPresetDef,
  type PhotoOpt,
  type TextOpt
} from './kit'
import type { CoverImageLayer, CoverShapeLayer, CoverTextLayer } from '../coverDraw'

const WIDE = 56.25

const n2 = (v: number): string => String(Math.round(v * 100) / 100)

type CellOpt = Omit<PhotoOpt, keyof BoxOpt>

/** 一格照片（换图格）：占位插画按格子实际的像素尺寸出图 */
function cell(b: Board, name: string, box: BoxOpt, s: Scene, o: CellOpt = {}): CoverImageLayer {
  return photo(b, scene(s, ...slotPx(b, box)), { name, ...box, ...o })
}

/** 抠图格：占位是透明底的人 / 物件，换成自己的图后点「抠图」 */
function cutout(b: Board, name: string, box: BoxOpt, s: { figures?: Figure[]; things?: Thing[] }, o: CellOpt = {}): CoverImageLayer {
  return photo(b, scene({ sky: [], ...s }, ...slotPx(b, box)), { name, ...box, ...o })
}

/** 手写标注：白色手写字 + 一点投影（压在照片上也看得清） */
function note(b: Board, t: string, o: Partial<TextOpt> & { x: number; y: number; size: number }): CoverTextLayer {
  return text(b, t, { name: '手写标注', font: 'marker', weight: 400, color: '#ffffff', shadow: 0.9, shadowColor: 'rgba(0,0,0,0.62)', ...o })
}

/** 一排时间线色块（剪辑软件轨道上的片段）的局部路径：segs = 每段的 [左, 右]（单位），高 h */
function barsD(segs: Array<[number, number]>, h: number, r = 0.3): string {
  return segs
    .map(([x0, x1]) => {
      const k = Math.min(r, (x1 - x0) / 2, h / 2)
      return (
        `M${n2(x0 + k)} 0H${n2(x1 - k)}Q${n2(x1)} 0 ${n2(x1)} ${n2(k)}V${n2(h - k)}Q${n2(x1)} ${n2(h)} ${n2(x1 - k)} ${n2(h)}` +
        `H${n2(x0 + k)}Q${n2(x0)} ${n2(h)} ${n2(x0)} ${n2(h - k)}V${n2(k)}Q${n2(x0)} 0 ${n2(x0 + k)} 0Z`
      )
    })
    .join('')
}

/** 一条轨道（一排色块 = 一个图层），同色微微发光 */
function track(b: Board, name: string, y: number, h: number, color: string, segs: Array<[number, number]>, opacity?: number): CoverShapeLayer {
  return bandPath(b, barsD(segs, h), { name, y, y2: y + h, fill: color, shadow: 1.2, shadowColor: color, sy: 0, opacity })
}

// 01 剪辑时间线：黑底三排剪辑轨道色块（蓝 / 绿 / 深绿），抠图人像夹在中间（中间那排压在人身上、半透明），顶上白色弧形大字发光
const storytelling: CoverPresetDef = {
  id: 'cv-f01',
  name: 'STORYTELLING',
  style: '剪辑时间线 · 抠图人像',
  tags: ['vlog', 'wide'],
  wide: true,
  build: (b) =>
    makeSpec(b, {
      bg: '#000000',
      layers: [
        track(b, '轨道（蓝）', 30.5, 7, '#0f4f86', [[1.5, 25.5], [27.5, 36], [52, 58], [60, 64.5], [66.5, 70.5], [72.5, 76.5], [83.5, 98.5]]),
        track(b, '轨道（深绿）', 49, 7, '#138a3c', [[1.5, 30], [32, 98.5]]),
        cutout(b, '人像（换图后点「抠图」）', { x: 22, y: 8, w: 52, y2: WIDE }, {
          figures: [{ kind: 'profile', flip: true, x: 0.456, y: 0.916, h: 1.05, tone: ['#c0262a', '#d4d6da'], rim: 'rgba(255,255,255,0.35)' }]
        }),
        track(
          b,
          '轨道（绿，压在人上）',
          40,
          7,
          '#18a84a',
          [[1.5, 11.5], [13.5, 15.5], [17.5, 19.5], [21.5, 23.5], [25.5, 27.5], [30, 46], [48, 63], [65, 81], [83.5, 86], [87.5, 89.5], [91.5, 93.5], [95.5, 98.5]],
          0.85
        ),
        text(b, 'STORYTELLING', {
          name: '主标题',
          x: 51.5,
          y: 7.2,
          size: 9,
          fitW: 53,
          arc: 40,
          font: 'anton',
          weight: 400,
          color: '#ffffff',
          shadow: 1.6,
          shadowColor: 'rgba(255,255,255,0.7)',
          sy: 0
        })
      ]
    })
}

// 02 三联拼图：三张竖条照片并排（天空里的物件 | 低角度人像 | 黄昏街景），顶上荧光黄超粗大字 + 字距拉得很开的一行小字
const hybrid: CoverPresetDef = {
  id: 'cv-f02',
  name: 'HYBRID PRODUCTION',
  style: '三联拼图 · 荧光大字',
  tags: ['vlog', 'wide'],
  wide: true,
  build: (b) => {
    const yellow = '#e6ff1a'
    const soft = { shadow: 0.8, shadowColor: 'rgba(0,0,0,0.25)' }
    return makeSpec(b, {
      bg: '#101418',
      layers: [
        cell(b, '照片（左）', { x: 0, y: 0, w: 33.4, h: WIDE }, {
          sky: ['#1f5f96', '#5e9cc8', '#b4d6e6'],
          glow: [{ x: 0.75, y: 0.35, r: 0.6, color: 'rgba(255,255,255,0.35)' }],
          clouds: { color: '#ffffff', y: 0.66, n: 8, seed: 5, opacity: 0.8, spread: 0.5 }
        }),
        cell(b, '照片（中）', { x: 33.3, y: 0, w: 33.4, h: WIDE }, {
          sky: ['#2d7fae', '#79b6d6', '#c4e0ea'],
          figures: [{ kind: 'bustMale', x: 0.5, y: 0.8, h: 0.52, tone: ['#c0262a', '#f2f2f2'], rim: 'rgba(255,255,255,0.45)' }]
        }),
        cell(b, '照片（右）', { x: 66.6, y: 0, w: 33.4, h: WIDE }, {
          sky: ['#1e3550', '#4e5a76', '#d88a5c'],
          glow: [{ x: 0.15, y: 0.82, r: 0.4, sy: 0.5, color: 'rgba(255,170,100,0.5)' }],
          skyline: { y: 0.88, h: 0.78, color: '#121a26', seed: 4, x: [0.12, 0.5] },
          ground: { y: 0.86, top: '#2c2c32', bottom: '#0e0e12' },
          things: [{ kind: 'car', x: 0.78, y: 1.02, h: 0.46, color: '#f4f4f4', color2: '#b4b8c0', accent: '#22303c' }]
        }),
        text(b, 'HYBRID', { name: '主标题', x: 50.5, y: 10.4, size: 15, fitW: 66, weight: 900, color: yellow, ...soft }),
        text(b, 'PRODUCTION', { name: '副标题', x: 50.5, y: 18.9, size: 3, fitW: 64, ls: 3.8, weight: 800, color: yellow, ...soft })
      ]
    })
  }
}

// 03 黑白大片：满版人像（人在右边低头）整张去色，左边窗帘的竖褶，左侧压暗，白色衬线大字 + 往右错开一点的小字
const myVlog: CoverPresetDef = {
  id: 'cv-f03',
  name: 'MY VLOG',
  style: '黑白大片 · 衬线字',
  tags: ['vlog', 'wide'],
  wide: true,
  build: (b) => {
    const serif = { font: 'cormorant', weight: 500, color: '#ffffff', stroke: '#ffffff', shadowColor: 'rgba(0,0,0,0.5)' }
    // 窗帘：几道竖长的柔光
    const folds = [0.035, 0.1, 0.165, 0.23].map((x, i) => ({ x, y: 0.45, r: i % 2 ? 0.018 : 0.026, sy: 14, color: `rgba(255,255,255,${i % 2 ? 0.16 : 0.26})` }))
    return makeSpec(b, {
      bg: '#2a2a2a',
      photo: scene(
        {
          sky: ['#4c4c4c', '#3a3a3a', '#252525'],
          glow: [{ x: 0.64, y: 0.3, r: 0.42, color: 'rgba(255,255,255,0.16)' }, ...folds],
          figures: [{ kind: 'profile', flip: true, x: 0.72, y: 0.99, h: 0.86, tone: ['#141414', '#c8c8c8'], rim: 'rgba(255,255,255,0.25)' }],
          vignette: 0.45
        },
        ...boardPx(b)
      ),
      layers: [
        full(b, { name: '去色（黑白）', fill: '#808080', blend: 'saturation' }),
        rect(b, { name: '左侧压暗', x: 0, y: 0, w: 58, h: WIDE, fill: 'rgba(0,0,0,0.5)', fill2: 'rgba(0,0,0,0)', angle: 90 }),
        text(b, 'MY VLOG', { name: '主标题', x: 8.9, y: 26.8, pin: 'left', size: 7, fitW: 33, sw: 0.12, shadow: 1, ...serif }),
        text(b, 'in THE CITY', { name: '副标题', x: 14, y: 33.3, pin: 'left', size: 4.6, sw: 0.06, shadow: 0.8, ...serif })
      ]
    })
  }
}

// 04 烟雾大头：满版灰白烟雾，右边抠图大头（张嘴惊讶），左上一个抠图物件斜着飞出去，左下两行白色超粗大字
const smoke: CoverPresetDef = {
  id: 'cv-f04',
  name: 'SMOKE SIMULATION',
  style: '烟雾 · 抠图大头',
  tags: ['vlog', 'wide'],
  wide: true,
  build: (b) =>
    makeSpec(b, {
      bg: '#3a3a3c',
      photo: scene(
        {
          sky: ['#2c2d30', '#4a4b4f', '#38393c'],
          glow: [{ x: 0.42, y: 0.42, r: 0.55, color: 'rgba(255,255,255,0.2)' }],
          bokeh: [
            { colors: ['#cfcfd2', '#e8e8ea', '#a8a9ad'], n: 34, seed: 3, r: [0.05, 0.13], blur: 34, opacity: 0.6 },
            { colors: ['#ffffff', '#d8d8da'], n: 20, seed: 8, r: [0.03, 0.07], y: [0.45, 1], blur: 18, opacity: 0.5 }
          ],
          vignette: 0.35
        },
        ...boardPx(b)
      ),
      layers: [
        cutout(b, '人像（换图后点「抠图」）', { x: 58, y: 3, w: 42, y2: WIDE }, {
          figures: [{ kind: 'bustMale', x: 0.43, y: 1.62, h: 1.75, tone: ['#8a6a58', '#3a3a3e'], rim: 'rgba(255,255,255,0.5)' }]
        }),
        cutout(b, '物件（换图后点「抠图」）', { x: 23, y: -0.5, w: 28, h: 24, rot: 22 }, {
          things: [{ kind: 'car', x: 0.5, y: 1, h: 1.05, color: '#3a86d8', color2: '#1f5aa8', accent: '#d8ecff' }]
        }),
        // 参考是很宽的几何粗体：用自带的宽体西文字（黑体字面窄，同样宽的一行字会高出一截）
        text(b, 'SMOKE\nSIMULATION', {
          name: '主标题',
          x: 4.5,
          y: 45,
          pin: 'left',
          size: 8,
          fitW: 62.5,
          lh: 1,
          font: 'unbounded',
          weight: 800,
          color: '#ffffff',
          shadow: 1.4,
          shadowColor: 'rgba(0,0,0,0.45)'
        })
      ]
    })
}

// 05 街拍双人：满版街头台阶上两个人（一深一红），中间压一行白色斜体大字（字距拉开），上面一行红色手写小字
const dancin: CoverPresetDef = {
  id: 'cv-f05',
  name: 'Dancin',
  style: '街拍双人 · 斜体大字',
  tags: ['vlog', 'wide'],
  wide: true,
  build: (b) =>
    makeSpec(b, {
      bg: '#5a5a56',
      photo: scene(
        {
          sky: ['#9a9890', '#7a7872', '#5e5c58'],
          glow: [{ x: 0.5, y: 0.2, r: 0.5, color: 'rgba(255,255,255,0.25)' }],
          ground: { y: 0.55, top: '#8a8882', bottom: '#4a4844' },
          // 台阶：一道道横着的亮边；两边的扶手
          streaks: { n: 16, seed: 5, colors: ['rgba(255,255,255,0.28)'], angle: 0, len: [0.5, 1.1], w: [0.002, 0.004], x: [-0.3, 0.6], y: [0.56, 1] },
          branches: [
            { points: [[0, 0.42], [0.16, 0.66], [0.3, 1.02]], w: 0.005, color: '#c9c7c0' },
            { points: [[0.98, 0.4], [0.86, 0.62], [0.74, 1.02]], w: 0.005, color: '#c9c7c0' }
          ],
          figures: [
            { kind: 'stand', x: 0.33, y: 1.16, h: 1.14, tone: ['#2a2d33', '#0e0f12'], rim: 'rgba(255,255,255,0.3)' },
            { kind: 'stand', x: 0.66, y: 1.13, h: 1.14, tone: ['#d0382c', '#8a1a14'], rim: 'rgba(255,255,255,0.3)' }
          ]
        },
        ...boardPx(b)
      ),
      layers: [
        text(b, 'Dancin', {
          name: '主标题',
          x: 46.5,
          y: 38.5,
          size: 20,
          fitW: 85,
          ls: 4,
          font: 'anton',
          weight: 400,
          italic: true,
          color: '#ffffff',
          shadow: 1.4,
          shadowColor: 'rgba(0,0,0,0.45)'
        }),
        text(b, 'weekend vibes', { name: '小字', x: 38.5, y: 30.8, size: 5, fitW: 39, rot: -3, font: 'marker', weight: 400, color: '#ff2a2a', shadow: 0.6, shadowColor: 'rgba(0,0,0,0.35)' })
      ]
    })
}

// 06 三联拼图 + 贴纸：三张竖条照片（新家客厅 | 自拍 | 美食）、白色细缝，左上奶油色描边粗衬线斜体两行标题，
// 照片上斜着的手写标注，几个自带的表情 / 闪光 / 云朵 / 爱心贴纸
const moveIn: CoverPresetDef = {
  id: 'cv-f06',
  name: 'Move-in Vlog',
  style: '三联拼图 · 手写 + 贴纸',
  tags: ['vlog', 'daily', 'wide'],
  wide: true,
  build: (b) =>
    makeSpec(b, {
      bg: '#ffffff',
      layers: [
        cell(b, '照片（左）', { x: 0, y: 0, w: 32.6, h: WIDE }, {
          sky: ['#f1eee8', '#e6e1d8', '#d9d2c6'],
          glow: [
            { x: 0.3, y: 0.3, r: 0.6, color: 'rgba(255,255,255,0.7)' },
            { x: 0.55, y: 0.9, r: 0.5, sy: 0.22, color: 'rgba(255,255,255,0.65)' }
          ],
          ground: { y: 0.78, top: '#b9a183', bottom: '#8f7556' },
          things: [
            { kind: 'plant', x: 0.15, y: 0.8, h: 0.24, color: '#e8e2d6', color2: '#bdb3a2' },
            { kind: 'jar', x: 0.82, y: 0.79, h: 0.18, color: '#d9c6a8', color2: '#a88a68', accent: '#e8d0a0' }
          ]
        }),
        cell(b, '照片（中）', { x: 33, y: 0, w: 37.6, h: WIDE }, {
          sky: ['#e9ecef', '#d5d9dd', '#c4c8cc'],
          glow: [{ x: 0.5, y: 0.2, r: 0.6, color: 'rgba(255,255,255,0.7)' }],
          figures: [{ kind: 'bust', x: 0.52, y: 1.02, h: 0.82, tone: ['#5a3a28', '#8a8e94'], rim: 'rgba(255,255,255,0.5)' }]
        }),
        cell(b, '照片（右）', { x: 71, y: 0, w: 29, h: WIDE }, {
          sky: ['#c99a62', '#a87442', '#8a5a30'],
          glow: [
            { x: 0.5, y: 0.3, r: 0.52, color: 'rgba(238,196,128,0.95)' },
            { x: 0.55, y: 0.78, r: 0.5, color: 'rgba(238,196,128,0.95)' }
          ],
          bokeh: [
            { colors: ['#b0302a', '#c2402e'], n: 22, seed: 4, r: [0.05, 0.08], blur: 1.5, opacity: 1, x: [0.15, 0.85], y: [0.12, 0.95] },
            { colors: ['#e8b820', '#3f7f2f', '#2f6a2a'], n: 30, seed: 9, r: [0.02, 0.045], blur: 1, opacity: 1, x: [0.12, 0.88], y: [0.1, 0.95] }
          ]
        }),
        text(b, 'New Home\nMove-in Vlog', {
          name: '主标题',
          x: 4,
          y: 10.3,
          pin: 'left',
          size: 6,
          fitW: 39,
          lh: 1.08,
          font: 'serif',
          weight: 900,
          italic: true,
          color: '#fff7d6',
          stroke: '#3b2a1a',
          sw: 0.25,
          shadow: 0.8,
          shadowColor: 'rgba(0,0,0,0.3)'
        }),
        note(b, '新家具', { name: '手写标注（左）', x: 21, y: 29.8, size: 3.4, rot: 6 }),
        note(b, '披萨之夜', { name: '手写标注（右）', x: 75.5, y: 40.5, size: 4.4, rot: -75 }),
        sticker(b, 'pk-emotion-happy', { name: '贴纸（表情）', cx: 92, cy: 6, size: 5, params: { text: '' } }),
        sticker(b, 'pk-template-sparkles', { name: '贴纸（闪光）', cx: 24, cy: 19, size: 6 }),
        sticker(b, 'pk-vlog-cloudmood', { name: '贴纸（云朵）', cx: 15, cy: 22.5, size: 4.2, params: { text: '' } }),
        sticker(b, 'pk-template-heart', { name: '贴纸（爱心）', cx: 93, cy: 25, size: 3, params: { look: 'fill', accent: '#ff6f91' } })
      ]
    })
}

// 07 四宫格（参考里学的拼法）：2 × 2 四张照片、白色细缝，正中白色粗字压在四张的交界上，两格里各一行斜着的手写标注，
// 四角自带的手绘涂鸦动效
const livingAlone: CoverPresetDef = {
  id: 'cv-f07',
  name: 'Living Alone',
  style: '四宫格 · 手写标注',
  tags: ['vlog', 'daily', 'wide'],
  wide: true,
  build: (b) => {
    const w = 49.75
    const h = 27.875
    const x2 = 50.25
    const y2 = 28.375
    return makeSpec(b, {
      bg: '#ffffff',
      layers: [
        cell(b, '照片（左上）', { x: 0, y: 0, w, h }, {
          sky: ['#f0ebe4', '#e2dad0', '#d4cabd'],
          glow: [{ x: 0.75, y: 0.3, r: 0.5, color: 'rgba(255,255,255,0.7)' }],
          figures: [{ kind: 'bust', x: 0.42, y: 1.2, h: 1.02, tone: ['#8a5a3c', '#efe2d4'], rim: 'rgba(255,255,255,0.5)' }]
        }),
        cell(b, '照片（右上）', { x: x2, y: 0, w, h }, {
          sky: ['#d9dee3', '#c9cfd5'],
          glow: [{ x: 0.3, y: 0.2, r: 0.5, color: 'rgba(255,255,255,0.6)' }],
          ground: { y: 0.58, top: '#c8a57a', bottom: '#a07c52' },
          things: [
            { kind: 'plant', x: 0.28, y: 0.86, h: 0.5, color: '#f2c4cc', color2: '#d89aa6' },
            { kind: 'books', x: 0.62, y: 0.72, h: 0.42, color: '#3a7bd5', color2: '#5a9ae8', accent: '#2a5aa8' },
            { kind: 'mug', x: 0.86, y: 0.82, h: 0.26, color: '#f4f4f4', color2: '#d0d0d0' }
          ]
        }),
        cell(b, '照片（左下）', { x: 0, y: y2, w, h }, {
          sky: ['#ece8e2', '#d2ccc4'],
          streaks: { n: 16, seed: 3, colors: ['#d8262a', '#c41e22'], angle: 62, len: [0.5, 0.9], w: [0.008, 0.012], x: [0, 1], y: [-0.2, 0.6] },
          things: [
            { kind: 'box', x: 0.32, y: 0.98, h: 0.55, color: '#e85a4a', color2: '#b8302a' },
            { kind: 'box', x: 0.62, y: 1.04, h: 0.52, color: '#f2e6d4', color2: '#c8b49a' }
          ]
        }),
        cell(b, '照片（右下）', { x: x2, y: y2, w, h }, {
          sky: ['#ebe4da', '#d8ccbc', '#c4b6a4'],
          glow: [{ x: 0.2, y: 0.25, r: 0.45, color: 'rgba(255,255,255,0.6)' }],
          figures: [{ kind: 'bust', x: 0.55, y: 1.25, h: 1.05, tone: ['#4a3226', '#f2ece6'], rim: 'rgba(255,255,255,0.45)' }],
          things: [{ kind: 'plate', x: 0.84, y: 1.08, h: 0.42, accent: '#7cb342', color2: '#e8b04a', front: true }]
        }),
        motion('dec-doodles', { name: '手绘涂鸦（动效）', params: { ink: '#ffffff', ink2: '#ffe066' } }),
        text(b, 'Living Alone', { name: '主标题', x: 50, y: 28, size: 7, fitW: 38, weight: 800, color: '#ffffff', shadow: 1.6, shadowColor: 'rgba(0,0,0,0.45)' }),
        note(b, '桌面改造', { name: '手写标注（右上）', x: 77, y: 17, size: 3.6, fitW: 15, rot: 21 }),
        note(b, '超市采购', { name: '手写标注（左下）', x: 27, y: 37, size: 3.6, fitW: 15, rot: 36 }),
        sticker(b, 'pk-template-sparkles', { name: '贴纸（闪光）', cx: 71, cy: 23.5, size: 3, params: { accent: '#ffffff' } })
      ]
    })
  }
}

// 08 生日 vlog（参考里学的做法）：左右两张照片（桌上的礼物蛋糕 | 舞台现场），中间抠图人像描一圈白边压在交界上，
// 右下一张圆角白框的小照片，左上小字 + 奶油色描边粗衬线标题，几行手写标注，自带的手绘心、闪光贴纸和星芒动效
const birthday: CoverPresetDef = {
  id: 'cv-f08',
  name: 'birthday vlog',
  style: '抠图白边 · 圆角相框',
  tags: ['vlog', 'wide'],
  wide: true,
  build: (b) => {
    const ink = '#3b2a1a'
    return makeSpec(b, {
      bg: '#ffffff',
      layers: [
        cell(b, '照片（左）', { x: 0, y: 0, w: 49.2, h: WIDE }, {
          sky: ['#f5f3ef', '#e9e5de', '#dcd6cc'],
          glow: [{ x: 0.62, y: 0.2, r: 0.5, color: 'rgba(255,255,255,0.8)' }],
          things: [
            { kind: 'gift', x: 0.27, y: 0.62, h: 0.36, color: '#f39a3c', color2: '#d06a1c', accent: '#2a1a12' },
            { kind: 'gift', x: 0.66, y: 0.52, h: 0.28, color: '#f6d3dc', color2: '#e3a9b8', accent: '#c8a060' },
            { kind: 'cake', x: 0.3, y: 1, h: 0.42, color: '#fde8ee', color2: '#f2c4d0', accent: '#d8323a', front: true }
          ]
        }),
        cell(b, '照片（右）', { x: 49.2, y: 0, w: 50.8, h: WIDE }, {
          sky: ['#1a0c3c', '#3a1c70', '#22104a'],
          glow: [
            { x: 0.3, y: 0.15, r: 0.35, color: 'rgba(200,120,255,0.55)' },
            { x: 0.75, y: 0.2, r: 0.3, color: 'rgba(120,160,255,0.5)' },
            { x: 0.5, y: 0.5, r: 0.5, sy: 0.4, color: 'rgba(255,190,240,0.35)' }
          ],
          rays: { color: 'rgba(220,180,255,0.25)', n: 5, seed: 3, angle: 18 },
          bokeh: { colors: ['#ffffff', '#f0c8ff', '#a8c8ff'], n: 40, seed: 2, r: [0.004, 0.012], y: [0, 0.5], blur: 1, opacity: 0.9 },
          figures: [0.28, 0.42, 0.56, 0.7].map(
            (x, i): Figure => ({ kind: 'stand', x, y: 0.62 + (i % 2) * 0.02, h: 0.3, tone: ['#f2e2f8', '#5a3a7a'], rim: 'rgba(255,255,255,0.6)' })
          )
        }),
        cell(
          b,
          '照片（小相框）',
          { x: 74, y: 26.5, w: 23, h: 22.5 },
          {
            sky: ['#eef0f2', '#d4d8dc'],
            glow: [{ x: 0.7, y: 0.25, r: 0.4, color: 'rgba(255,255,255,0.7)' }],
            ground: { y: 0.62, top: '#f6f6f6', bottom: '#d8d8d8' },
            things: [
              { kind: 'plant', x: 0.25, y: 0.64, h: 0.34, color: '#e8e8e8', color2: '#bdbdbd' },
              { kind: 'books', x: 0.66, y: 0.64, h: 0.26 }
            ]
          },
          { r: 6, stroke: '#ffffff', sw: 1, shadow: 1.2 }
        ),
        cutout(
          b,
          '人像（换图后点「抠图」）',
          { x: 30, y: 19, w: 36, y2: WIDE },
          { figures: [{ kind: 'bust', x: 0.5, y: 1.05, h: 1.11, tone: ['#6a4630', '#f4f0ec'], rim: 'rgba(255,255,255,0.4)' }] },
          { edge: '#ffffff', ew: 0.9 }
        ),
        motion('lx-twinkle-field', { name: '星芒（动效）', params: { count: 12 } }),
        text(b, '(迟到的)', { name: '小标题', x: 4.2, y: 5.6, pin: 'left', size: 3.4, font: 'marker', weight: 400, color: '#ffffff', stroke: ink, sw: 0.18 }),
        text(b, 'birthday vlog', {
          name: '主标题',
          x: 4.2,
          y: 10.6,
          pin: 'left',
          size: 6,
          fitW: 35,
          font: 'serif',
          weight: 900,
          color: '#fff4d2',
          stroke: ink,
          sw: 0.3,
          shadow: 0.8,
          shadowColor: 'rgba(0,0,0,0.3)'
        }),
        note(b, '24 岁啦！', { name: '手写标注（年龄）', x: 31.5, y: 26.5, size: 3.2, rot: -65, shadow: 1, shadowColor: 'rgba(0,0,0,0.65)' }),
        note(b, '演唱会', { name: '手写标注（右上）', x: 65, y: 9, size: 5.2, rot: 6 }),
        note(b, '配眼镜', { name: '手写标注（相框）', x: 76, y: 24, size: 3.4, rot: -32 }),
        sticker(b, 'pk-vlog-doodleheart', { name: '贴纸（手绘心）', cx: 79, cy: 8.5, size: 4.4, params: { text: '' } }),
        sticker(b, 'pk-template-sparkles', { name: '贴纸（闪光）', cx: 46, cy: 8, size: 3.4, params: { accent: '#ffe27a' } })
      ]
    })
  }
}

// 09 大箭头指人（参考里学的做法）：满版户外照片（人在左边），右边一行白色超粗字 + 一个粗大的白色弯箭头指回人身上
const firstTry: CoverPresetDef = {
  id: 'cv-f09',
  name: '第一次滑沙',
  style: '大箭头 · 指人',
  tags: ['vlog', 'wide'],
  wide: true,
  build: (b) =>
    makeSpec(b, {
      bg: '#c8986a',
      photo: scene(
        {
          sky: ['#8fbde0', '#c4dbea', '#e8dccb'],
          mountains: [
            { y: 0.3, amp: 0.13, color: '#4c5266', color2: '#6e6460', seed: 4, jag: 0.45, n: 7, haze: 'rgba(220,210,200,0.35)' },
            { y: 0.5, amp: 0.18, color: '#e2b98a', color2: '#c99666', seed: 6, jag: 0.1, n: 4 },
            { y: 0.8, amp: 0.2, color: '#d6a676', color2: '#a87448', seed: 2, jag: 0.1, n: 3 }
          ],
          figures: [
            { kind: 'bustMale', x: 0.26, y: 0.98, h: 0.95, tone: ['#b4bac4', '#5c626c'], rim: 'rgba(255,255,255,0.45)' },
            { kind: 'stand', x: 0.72, y: 0.6, h: 0.045, silhouette: '#2a2522' },
            { kind: 'stand', x: 0.75, y: 0.61, h: 0.045, silhouette: '#2a2522' },
            { kind: 'stand', x: 0.785, y: 0.6, h: 0.045, silhouette: '#2a2522' }
          ],
          vignette: 0.2
        },
        ...boardPx(b)
      ),
      layers: [
        text(b, '第一次滑沙', { name: '主标题', x: 75.5, y: 25.5, size: 7, fitW: 40, weight: 900, color: '#ffffff', shadow: 1.2, shadowColor: 'rgba(0,0,0,0.6)' }),
        path(b, ICONS.arrowSwoosh.d, { name: '大箭头', x: 56, y: 30.5, w: 36, h: 23, fill: '#ffffff', shadow: 1, shadowColor: 'rgba(0,0,0,0.35)' })
      ]
    })
}

// 10 紫调分区（参考里学的做法）：左边一张夜景照片，右边一张房间照片整体染成淡紫，左上三个抠图美食描白边（压过两张照片的交界），
// 右边抠图人像描白边，右上白色粗斜体两行标题 + 手绘下划线和闪光，几处手写标注带小箭头
const thatGirl: CoverPresetDef = {
  id: 'cv-f10',
  name: 'THAT girl',
  style: '紫调分区 · 抠图美食',
  tags: ['vlog', 'wide'],
  wide: true,
  build: (b) => {
    const edge: CellOpt = { edge: '#ffffff', ew: 0.7 }
    return makeSpec(b, {
      bg: '#ffffff',
      layers: [
        cell(b, '照片（左）', { x: 0, y: 0, w: 42.6, h: WIDE }, {
          sky: ['#1c2a3c', '#2e3e52', '#46566a'],
          glow: [
            { x: 0.6, y: 0.25, r: 0.4, color: 'rgba(255,230,190,0.35)' },
            { x: 0.3, y: 0.6, r: 0.3, sy: 0.4, color: 'rgba(255,240,210,0.3)' }
          ],
          skyline: { y: 0.66, h: 0.55, color: '#3a4658', seed: 6, x: [0.3, 1] },
          // 楼上亮着的窗
          bokeh: { colors: ['#ffe2a8', '#fff2d0'], n: 46, seed: 7, x: [0.34, 0.98], y: [0.12, 0.62], r: [0.006, 0.012], blur: 0.5, opacity: 0.95 },
          water: { y: 0.66, top: '#5ab0c8', bottom: '#2a7894', shine: 'rgba(255,255,255,0.4)', sunX: 0.4 },
          figures: [{ kind: 'bust', x: 0.4, y: 0.98, h: 0.42, tone: ['#3a2a22', '#c8a890'], rim: 'rgba(255,255,255,0.4)' }]
        }),
        cell(b, '照片（右）', { x: 42.6, y: 0, w: 57.4, h: WIDE }, {
          sky: ['#aaa6be', '#94909f', '#7e7a92'],
          glow: [
            { x: 0.55, y: 0.25, r: 0.5, color: 'rgba(255,255,255,0.45)' },
            { x: 0.22, y: 0.56, r: 0.11, color: 'rgba(150,80,70,0.95)' },
            { x: 0.4, y: 0.58, r: 0.09, color: 'rgba(250,245,250,0.95)' }
          ],
          ground: { y: 0.62, top: '#6e6c84', bottom: '#4e4c64' }
        }),
        rect(b, { name: '紫色调（右）', x: 42.6, y: 0, w: 57.4, h: WIDE, fill: '#8c52ff', blend: 'color', opacity: 0.75 }),
        cutout(
          b,
          '人像（换图后点「抠图」）',
          { x: 57, y: 24, w: 28, y2: WIDE },
          { figures: [{ kind: 'bust', x: 0.5, y: 1.05, h: 1.08, tone: ['#2a1e1a', '#d8cfc6'], rim: 'rgba(255,255,255,0.4)' }] },
          edge
        ),
        // 三个美食从右往左叠（左边的压在上面）：模板填空从上往下列，正好是 1、2、3
        cutout(b, '美食 3（换图后点「抠图」）', { x: 32, y: 3, w: 22, h: 17 }, { things: [{ kind: 'plate', x: 0.5, y: 0.89, h: 1.15, accent: '#7cb342', color2: '#e8b04a' }] }, edge),
        cutout(b, '美食 2（换图后点「抠图」）', { x: 13.5, y: 3, w: 20, h: 16 }, { things: [{ kind: 'plate', x: 0.5, y: 0.925, h: 1.25, accent: '#d8a868', color2: '#f4ecd8' }] }, edge),
        cutout(b, '美食 1（换图后点「抠图」）', { x: 6, y: 6, w: 12, h: 13 }, { things: [{ kind: 'glass', x: 0.5, y: 0.97, h: 0.95, color: '#a8d080', color2: '#6a9a40' }] }, edge),
        text(b, 'trying to be\nTHAT girl', {
          name: '主标题',
          x: 75,
          y: 12.6,
          size: 6,
          fitW: 36,
          lh: 1.1,
          weight: 800,
          italic: true,
          color: '#ffffff',
          shadow: 1,
          shadowColor: 'rgba(60,20,120,0.4)'
        }),
        icon(b, 'underline', { name: '手绘下划线', cx: 69, cy: 19.1, size: 13, color: '#ffffff', sw: 0.6 }),
        icon(b, 'sparkleLine', { name: '闪光', cx: 57, cy: 4.5, size: 3.2, color: '#ffffff', sw: 0.3 }),
        sticker(b, 'pk-template-sparkles', { name: '贴纸（闪光）', cx: 94, cy: 15, size: 3, params: { accent: '#ffffff' } }),
        note(b, '夜泳', { name: '手写标注（左）', x: 31, y: 30.5, size: 3.4 }),
        icon(b, 'arrowHand', { name: '小箭头（左）', cx: 27, cy: 35.5, size: 6, rot: 105, color: '#ffffff', sw: 0.35 }),
        note(b, '敷面膜', { name: '手写标注（右）', x: 88.5, y: 32.5, size: 3.4 }),
        icon(b, 'arrowHand', { name: '小箭头（右）', cx: 82, cy: 36, size: 5, rot: 140, color: '#ffffff', sw: 0.35 }),
        note(b, '手账时间', { name: '手写标注（下）', x: 52, y: 45.5, size: 3.2, rot: -10 })
      ]
    })
  }
}

export const SHEET6: CoverPresetDef[] = [storytelling, hybrid, myVlog, smoke, dancin, moveIn, livingAlone, birthday, firstTry, thatGirl]
