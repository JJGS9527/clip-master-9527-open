/**
 * 封面预设 · 生活题材横版八款（16:9，没有参考图，新设计）：
 * Vlog 取景框、护照印章、第一次滑雪、逛吃夜市、工位改造、搬家开箱、遛狗周末、年度旅行六宫格。
 * 横版只出 16:9，版面宽 100、高 56.25 单位。
 */
import { scene, type Scene } from './art'
import {
  boardPx,
  dotsD,
  ellipse,
  fullPath,
  icon,
  lightsD,
  line,
  makeSpec,
  photo,
  rect,
  slotPx,
  sticker,
  text,
  textEnd,
  type Board,
  type BoxOpt,
  type CoverPresetDef,
  type TextOpt
} from './kit'
import type { CoverSpecLayer } from '../coverDraw'

const WIDE = 56.25
const n2 = (v: number): string => String(Math.round(v * 100) / 100)

/** 一行里接连排开的几个小胶囊：从 x 起往右排 */
function chips(b: Board, items: string[], o: Omit<TextOpt, 'x' | 'pin'> & { x: number; gap?: number }): CoverSpecLayer[] {
  let x = o.x
  return items.map((t, i) => {
    const opt: TextOpt = { ...o, name: `小胶囊 ${i + 1}`, x, pin: 'left' }
    x = textEnd(t, opt) + (o.pad ?? 2) + (o.gap ?? 1.2)
    return text(b, t, opt)
  })
}

/** 标注：从物件上的一点拉一根细线到标签（白底小字） */
function callout(b: Board, t: string, o: { px: number; py: number; lx: number; ly: number; side: 'left' | 'right'; ink: string; name: string }): CoverSpecLayer[] {
  return [
    line(b, { name: `${o.name}（线）`, x1: o.px, y1: o.py, x2: o.lx, y2: o.ly, color: o.ink, sw: 0.14 }),
    ellipse(b, { name: `${o.name}（点）`, x: o.px - 0.6, y: o.py - 0.6, w: 1.2, fill: o.ink }),
    text(b, t, { name: o.name, x: o.lx, y: o.ly, pin: o.side === 'left' ? 'right' : 'left', size: 2.6, weight: 800, color: o.ink, bg: '#ffffff', pad: 0.7, r: 0.3 })
  ]
}

/** 护照内页的底纹：一行行细细的波浪线 */
function wavesD(rows: number, gap: number, amp: number): string {
  let d = ''
  for (let i = 0; i < rows; i += 1) {
    const y = 2 + i * gap
    d += `M0 ${n2(y)}`
    for (let x = 0; x < 100; x += 5) d += `Q${n2(x + 2.5)} ${n2(y - amp * (i % 2 ? 1 : -1))} ${n2(x + 5)} ${n2(y)}`
  }
  return d
}

// 01 Vlog 取景框：满版清晨卧室（窗光、绿植、刚起床的人），叠一层相机取景框（四角括号、对焦框、REC 红点、时间码、电池、底部参数），
// 左边黄色小牌子 + 白色粗字大标题 + 一行等宽小字，「a day in my life」贴纸
const viewfinder: CoverPresetDef = {
  id: 'cv-r01',
  name: '打工人的一天 VLOG',
  style: 'Vlog 取景框',
  tags: ['vlog', 'daily', 'wide'],
  wide: true,
  build: (b) => {
    const osd = { size: 2.6, font: 'mono', weight: 600, color: '#ffffff', shadow: 0.6, shadowColor: 'rgba(0,0,0,0.7)' }
    const corners = 'M4 10V4H10M90 4H96V10M96 46.25V52.25H90M10 52.25H4V46.25'
    return makeSpec(b, {
      bg: '#e8dcc8',
      photo: scene(
        {
          sky: ['#f4ecdc', '#ead8bc', '#d4b88e'],
          glow: [{ x: 0.82, y: 0.3, r: 0.4, color: 'rgba(255,240,200,0.9)' }],
          rays: { color: 'rgba(255,246,220,0.5)', n: 4, seed: 9, angle: -24 },
          ground: { y: 0.8, top: '#c8a47a', bottom: '#a07a50' },
          things: [
            { kind: 'plant', x: 0.94, y: 0.82, h: 0.42, color: '#efe6d8', color2: '#c8b8a0' },
            { kind: 'mug', x: 0.44, y: 0.9, h: 0.12, color: '#f4f0ea', color2: '#cfc6b8' }
          ],
          figures: [{ kind: 'bust', x: 0.66, y: 1.08, h: 0.92, tone: ['#4a3428', '#e8d4b8'], rim: 'rgba(255,246,220,0.75)' }]
        },
        ...boardPx(b)
      ),
      layers: [
        rect(b, { name: '左侧压暗', x: 0, y: 0, w: 56, h: WIDE, fill: 'rgba(30,20,10,0.45)', fill2: 'rgba(30,20,10,0)', angle: 90 }),
        fullPath(b, corners, { name: '取景框四角', stroke: '#ffffff', sw: 0.45 }),
        rect(b, { name: '对焦框', x: 61, y: 18, w: 10, h: 8, stroke: '#ffd21f', sw: 0.2 }),
        ellipse(b, { name: 'REC 红点', x: 7, y: 6.9, w: 2, fill: '#ff3a3a', shadow: 0.8, shadowColor: '#ff3a3a', sy: 0 }),
        text(b, 'REC', { name: 'REC', x: 10, y: 7.9, pin: 'left', ...osd }),
        text(b, '00:07:30:12', { name: '时间码', x: 86, y: 7.9, pin: 'right', ...osd }),
        icon(b, 'battery', { name: '电池', cx: 90.5, cy: 7.9, size: 4, color: '#ffffff' }),
        text(b, 'ISO 400   F2.8   1/50', { name: '参数', x: 7, y: 48.8, pin: 'left', ...osd, size: 2.2 }),
        text(b, '4K · 30FPS', { name: '画质', x: 93, y: 48.8, pin: 'right', ...osd, size: 2.2 }),
        text(b, 'VLOG #12', { name: '黄色牌子', x: 7, y: 15, pin: 'left', size: 2.6, fitW: 12, font: 'unbounded', weight: 800, color: '#1a1a1a', bg: '#ffd21f', pad: 0.8, r: 0.3 }),
        text(b, '打工人的一天', { name: '主标题', x: 7, y: 25, pin: 'left', size: 8, fitW: 44, weight: 900, color: '#ffffff', shadow: 1.4, shadowColor: 'rgba(0,0,0,0.55)' }),
        text(b, '07:30 起床 → 18:30 下班', { name: '副标题', x: 7.5, y: 33, pin: 'left', size: 2.8, fitW: 30, font: 'mono', weight: 600, color: '#ffffff', shadow: 0.8, shadowColor: 'rgba(0,0,0,0.6)' }),
        sticker(b, 'pk-vlog-adiml', { name: '贴纸（a day in my life）', cx: 22, cy: 41, size: 14, rot: -4 })
      ]
    })
  }
}

// 02 护照印章：淡青色护照内页（细波浪底纹），左边一张白边斜放的旅行照片（底下手写一行），右上三枚盖得歪歪的印章（红色圆章、蓝色方章、绿色圆章），右下深蓝两行大字 + 西文小字
const passport: CoverPresetDef = {
  id: 'cv-r02',
  name: '第一次出国 就去了这里！',
  style: '护照印章',
  tags: ['travel', 'wide'],
  wide: true,
  build: (b) => {
    const navy = '#16305a'
    const frame: BoxOpt = { x: 5, y: 7, w: 44, h: 42, rot: -3 }
    const pic: BoxOpt = { x: 6.6, y: 8.6, w: 40.8, h: 31, rot: -3 }
    const red = '#c8261c'
    const blue = '#2a5ab8'
    const green = '#2a8a5a'
    const art: Scene = {
      sky: ['#7ac0ea', '#b8dcf2', '#f2ecdc'],
      sun: { x: 0.8, y: 0.22, r: 0.05, color: '#fffbe8', halo: 'rgba(255,250,220,0.4)' },
      skyline: { y: 0.82, h: 0.5, color: '#e8dcc8', seed: 14, lit: ['#c8a070'], litRate: 0.4 },
      ground: { y: 0.82, top: '#c8b494', bottom: '#a8946e' },
      figures: [{ kind: 'stand', x: 0.5, y: 0.98, h: 0.5, tone: ['#3a2a22', '#e8382a'] }]
    }
    return makeSpec(b, {
      bg: '#e4ede4',
      layers: [
        fullPath(b, wavesD(14, 4, 0.6), { name: '护照底纹', stroke: 'rgba(60,120,110,0.14)', sw: 0.12 }),
        text(b, 'PASSPORT · 护照', { name: '护照字样', x: 95, y: 4.2, pin: 'right', size: 1.8, fitW: 18, ls: 0.4, weight: 700, color: 'rgba(22,48,90,0.6)' }),
        text(b, 'P.07', { name: '页码', x: 95, y: 53.5, pin: 'right', size: 1.8, font: 'mono', weight: 600, color: 'rgba(22,48,90,0.6)' }),
        rect(b, { name: '相纸', ...frame, fill: '#ffffff', shadow: 1.2, shadowColor: 'rgba(30,50,60,0.3)', sy: 0.4 }),
        photo(b, scene(art, ...slotPx(b, pic)), { name: '旅行照片', ...pic }),
        text(b, '第一站，出发！', { name: '手写', x: 27, y: 44.6, size: 3.2, fitW: 20, font: 'marker', weight: 400, color: navy, rot: -3 }),
        ellipse(b, { name: '红章（外圈）', x: 56, y: 4, w: 19, rot: -10, stroke: red, sw: 0.4 }),
        ellipse(b, { name: '红章（内圈）', x: 58, y: 6, w: 15, rot: -10, stroke: red, sw: 0.18 }),
        text(b, 'ARRIVED', { name: '红章字', x: 65.5, y: 11.2, size: 2.2, fitW: 10, weight: 900, color: red, rot: -10 }),
        text(b, '2026.11.01', { name: '红章日期', x: 65.5, y: 14.2, size: 1.6, fitW: 9, font: 'mono', weight: 600, color: red, rot: -10 }),
        icon(b, 'airplane', { name: '红章飞机', cx: 65.5, cy: 17.6, size: 3, color: red, rot: -30 }),
        rect(b, { name: '蓝章', x: 77, y: 9, w: 18, h: 11, r: 0.8, rot: 8, stroke: blue, sw: 0.35 }),
        text(b, 'DEPARTURE\n出境', { name: '蓝章字', x: 86, y: 14.5, size: 2, fitW: 13, weight: 900, color: blue, lh: 1.25, rot: 8 }),
        ellipse(b, { name: '绿章', x: 79, y: 25, w: 14, rot: 14, stroke: green, sw: 0.35 }),
        text(b, 'VISA', { name: '绿章字', x: 86, y: 31, size: 3.4, fitW: 8, font: 'anton', weight: 400, color: green, rot: 14 }),
        text(b, 'ENTRY OK', { name: '绿章小字', x: 86, y: 34.6, size: 1.4, fitW: 8, weight: 700, color: green, rot: 14 }),
        text(b, '第一次出国\n就去了这里！', { name: '主标题', x: 54, y: 41, pin: 'left', size: 6, fitW: 30, weight: 900, color: navy, lh: 1.2 }),
        text(b, 'TRAVEL VLOG · EP.01', { name: '西文小字', x: 54.5, y: 51, pin: 'left', size: 2, fitW: 22, ls: 0.3, font: 'unbounded', weight: 800, color: 'rgba(22,48,90,0.7)' })
      ]
    })
  }
}

// 03 第一次滑雪：满版雪山雪道（大太阳、白雪山、雪坡上红衣服的人），一片飘雪，左边蓝边白色斜体大字「冲！」+「第一次滑雪」，三个蓝色小胶囊，两枚雪花，雪景贴纸
const skiTrip: CoverPresetDef = {
  id: 'cv-r03',
  name: '冲！第一次滑雪',
  style: '雪山滑雪',
  tags: ['travel', 'fire', 'wide'],
  wide: true,
  build: (b) => {
    const blue = '#1a5ad8'
    const big = { pin: 'left' as const, weight: 900, italic: true, color: '#ffffff', stroke: blue, shadow: 0, shadowColor: '#0e3a8a', sx: 0.6, sy: 0.6 }
    return makeSpec(b, {
      bg: '#cfe6f8',
      photo: scene(
        {
          sky: ['#7ab8ea', '#b8daf4', '#e8f4fc'],
          sun: { x: 0.86, y: 0.16, r: 0.04, color: '#ffffff', halo: 'rgba(255,255,255,0.6)' },
          mountains: [
            { y: 0.6, amp: 0.3, color: '#ffffff', color2: '#c8dcec', seed: 6, jag: 0.6, n: 6, haze: 'rgba(230,242,252,0.7)' },
            { y: 0.7, amp: 0.14, color: '#e8f2fa', color2: '#b8cee2', seed: 11, jag: 0.5, n: 7 }
          ],
          hills: [{ x: 0.72, y: 0.62, w: 0.6, color: '#f6fafe', color2: '#d4e2ee', seed: 3, drop: 0.5 }],
          figures: [{ kind: 'stand', x: 0.72, y: 0.82, h: 0.42, tone: ['#e8382a', '#2a2a3a'], rim: 'rgba(255,255,255,0.6)' }]
        },
        ...boardPx(b)
      ),
      layers: [
        fullPath(b, dotsD(31, 110, [0, 0, 100, WIDE], 0.08, 0.35), { name: '飘雪', fill: '#ffffff', opacity: 0.9 }),
        text(b, '冲！', { name: '主标题', x: 5, y: 14, size: 13, fitW: 22, sw: 0.5, ...big }),
        text(b, '第一次滑雪', { name: '主标题（第二行）', x: 5, y: 27, size: 8.4, fitW: 44, sw: 0.4, ...big }),
        ...chips(b, ['新手必看', '摔了 37 次', '装备清单'], { x: 5.5, y: 38, size: 2.8, weight: 900, color: '#ffffff', bg: blue, pad: 1, r: 2 }),
        icon(b, 'snowflake', { name: '雪花', cx: 44, cy: 9, size: 5, color: '#ffffff', sw: 0.35 }),
        icon(b, 'snowflake', { name: '雪花', cx: 92, cy: 47, size: 4, color: '#ffffff', sw: 0.3 }),
        sticker(b, 'pk-travel-snowglobe', { name: '贴纸（冬日雪景）', cx: 61, cy: 44, size: 12, rot: -6 })
      ]
    })
  }
}

// 04 逛吃夜市：深色夜空 + 一街暖光虚化，顶上两串暖黄小灯和几只红灯笼，左边黄色发光毛笔大字 + 白字 + 西文小字，右边金边的美食照片，三枚黄色价格贴
const nightMarket: CoverPresetDef = {
  id: 'cv-r04',
  name: '逛吃夜市',
  style: '夜市灯串',
  tags: ['vlog', 'warm', 'wide'],
  wide: true,
  build: (b) => {
    const food: BoxOpt = { x: 58, y: 14, w: 38, h: 28 }
    const row1 = lightsD([[-2, 3], [12, 6], [26, 3.5], [40, 6.5], [54, 3.5], [68, 6], [82, 3.5], [96, 6], [104, 4]], 0.6)
    const row2 = lightsD([[-2, 9], [16, 12], [34, 9.5], [52, 12.5], [70, 9.5], [88, 12], [104, 10]], 0.55)
    const lanterns = [6, 18, 84, 94]
    const prices: Array<[number, number, string, number]> = [
      [60, 43, '¥5', -8],
      [72, 47, '¥10', 6],
      [84, 43.5, '¥15', -4]
    ]
    return makeSpec(b, {
      bg: '#140a14',
      photo: scene(
        {
          sky: ['#120812', '#24101c', '#1a0c12'],
          glow: [
            { x: 0.3, y: 0.95, r: 0.5, sy: 0.4, color: 'rgba(255,150,60,0.45)' },
            { x: 0.8, y: 0.9, r: 0.4, sy: 0.4, color: 'rgba(255,90,60,0.35)' }
          ],
          bokeh: { colors: ['#ffb060', '#ff7a3a', '#ffe08a', '#ff4a4a'], n: 60, seed: 5, r: [0.01, 0.04], y: [0.4, 1], blur: 8, opacity: 0.6 },
          figures: [
            { kind: 'stand', x: 0.08, y: 1.05, h: 0.5, silhouette: '#1a0e12' },
            { kind: 'stand', x: 0.46, y: 1.08, h: 0.46, silhouette: '#1e1014' }
          ]
        },
        ...boardPx(b)
      ),
      layers: [
        ...[row1, row2].flatMap((row, i) => [
          fullPath(b, row.wire, { name: `灯串 ${i + 1}（线）`, stroke: 'rgba(255,255,255,0.3)', sw: 0.1 }),
          fullPath(b, row.bulbs, { name: `灯串 ${i + 1}（灯泡）`, fill: '#ffd98a', shadow: 1.4, shadowColor: '#ffa040', sy: 0 })
        ]),
        ...lanterns.flatMap((x, i) => [
          line(b, { name: `灯笼绳 ${i + 1}`, x1: x, y1: 0, x2: x, y2: 15, color: 'rgba(255,220,160,0.5)', sw: 0.1 }),
          ellipse(b, { name: `灯笼 ${i + 1}`, x: x - 3, y: 15, w: 6, h: 7, fill: '#ff3a2a', fill2: '#b81a12', radial: true, shadow: 2, shadowColor: 'rgba(255,60,40,0.8)', sy: 0 }),
          rect(b, { name: `灯笼盖 ${i + 1}`, x: x - 1.6, y: 14.4, w: 3.2, h: 1.2, fill: '#e8b040' }),
          rect(b, { name: `灯笼底 ${i + 1}`, x: x - 1.6, y: 21.4, w: 3.2, h: 1.2, fill: '#e8b040' })
        ]),
        text(b, '逛吃夜市', { name: '主标题', x: 24, y: 30, pin: 'left', size: 12, fitW: 32, font: 'longcang', color: '#ffe066', stroke: '#ffe066', sw: 0.3, shadow: 2.4, shadowColor: '#ff8a20', sy: 0 }),
        text(b, '20 块钱能吃多少？', { name: '副标题', x: 24.5, y: 41, pin: 'left', size: 4, fitW: 30, weight: 900, color: '#ffffff' }),
        text(b, 'NIGHT MARKET · VLOG', { name: '西文小字', x: 24.5, y: 47, pin: 'left', size: 1.9, fitW: 22, ls: 0.3, font: 'unbounded', weight: 800, color: '#ffb060' }),
        photo(
          b,
          scene(
            {
              sky: ['#3a2418', '#24160e'],
              glow: [{ x: 0.5, y: 0.5, r: 0.5, color: 'rgba(255,170,90,0.4)' }],
              things: [{ kind: 'plate', x: 0.5, y: 1.0, h: 0.95, color: '#f4f0ea', color2: '#e8a03a', accent: '#c4481c' }]
            },
            ...slotPx(b, food)
          ),
          { name: '美食照片', ...food, r: 2, stroke: '#ffe066', sw: 0.4, shadow: 2 }
        ),
        ...prices.flatMap(([x, y, t, rot], i) => [
          ellipse(b, { name: `价格贴 ${i + 1}`, x: x - 4.5, y: y - 4.5, w: 9, rot, fill: '#ffd21f', shadow: 0.8, shadowColor: 'rgba(0,0,0,0.4)' }),
          text(b, t, { name: `价格 ${i + 1}`, x, y, size: 3.8, fitW: 7, weight: 900, color: '#2a1408', rot })
        ])
      ]
    })
  }
}

// 05 工位改造：满版浅灰墙面 + 木纹桌面（显示器、绿植、马克杯），左边黑色粗字大标题 + 小字 + 黄字黑底合计，三处细线价签标注，「摸鱼时刻」贴纸
const deskSetup: CoverPresetDef = {
  id: 'cv-r05',
  name: '我的工位改造',
  style: '工位改造 · 价签标注',
  tags: ['daily', 'know', 'wide'],
  wide: true,
  build: (b) => {
    const ink = '#1a1a1a'
    return makeSpec(b, {
      bg: '#e8eaee',
      photo: scene(
        {
          sky: ['#f2f4f6', '#e6e9ee', '#d8dce2'],
          glow: [{ x: 0.86, y: 0.15, r: 0.35, color: 'rgba(255,255,255,0.9)' }],
          ground: { y: 0.74, top: '#c8a882', bottom: '#a8885e' },
          things: [
            { kind: 'monitor', x: 0.64, y: 0.74, h: 0.52, color: '#1a1c20', color2: '#2a2c30', accent: '#3a6aff' },
            { kind: 'plant', x: 0.9, y: 0.75, h: 0.4, color: '#f4efe6', color2: '#cfc4b2' },
            { kind: 'mug', x: 0.42, y: 0.84, h: 0.13, color: '#f4f0ea', color2: '#cfc6b8' },
            { kind: 'books', x: 0.8, y: 0.75, h: 0.1, color: '#2f5d8a', color2: '#d8b88a', accent: '#c84a3a' }
          ]
        },
        ...boardPx(b)
      ),
      layers: [
        text(b, 'DESK SETUP', { name: '西文小字', x: 5, y: 6, pin: 'left', size: 2.4, fitW: 16, ls: 0.3, font: 'unbounded', weight: 800, color: '#5a6070' }),
        text(b, '我的工位改造', { name: '主标题', x: 5, y: 15, pin: 'left', size: 7, fitW: 36, weight: 900, color: ink }),
        text(b, '打工人的快乐源泉', { name: '副标题', x: 5.5, y: 23, pin: 'left', size: 3.4, fitW: 22, weight: 700, color: '#5a6070' }),
        text(b, 'TOTAL ¥997', { name: '合计', x: 5.5, y: 31, pin: 'left', size: 3, fitW: 18, font: 'unbounded', weight: 800, color: '#ffd21f', bg: ink, pad: 0.9, r: 0.3 }),
        ...callout(b, '显示器 ¥899', { px: 70, py: 18, lx: 76, ly: 7, side: 'right', ink, name: '标注 1' }),
        ...callout(b, '绿植 ¥39', { px: 90, py: 32, lx: 94, ly: 48, side: 'left', ink, name: '标注 2' }),
        ...callout(b, '马克杯 ¥59', { px: 42, py: 44, lx: 32, ly: 48, side: 'left', ink, name: '标注 3' }),
        sticker(b, 'pk-work-fish', { name: '贴纸（摸鱼时刻）', cx: 14, cy: 45, size: 12, rot: -6 })
      ]
    })
  }
}

// 06 搬家开箱：满版空荡荡的新房（窗光、木地板、一摞纸箱、绿植），左上两条打包胶带当底写黑色粗字两行，西文小字，三个小胶囊，手绘箭头指着纸箱，「开箱」贴纸
const movingDay: CoverPresetDef = {
  id: 'cv-r06',
  name: '搬家了！新家开箱',
  style: '搬家开箱',
  tags: ['vlog', 'daily', 'wide'],
  wide: true,
  build: (b) => {
    const ink = '#1a1814'
    const tape = { fill: 'rgba(214,176,120,0.9)', shadow: 0.6, shadowColor: 'rgba(0,0,0,0.2)' }
    return makeSpec(b, {
      bg: '#efe8dc',
      photo: scene(
        {
          sky: ['#f4eee4', '#ece2d2', '#e0d2bc'],
          glow: [{ x: 0.2, y: 0.35, r: 0.4, color: 'rgba(255,250,236,0.95)' }],
          rays: { color: 'rgba(255,250,236,0.5)', n: 3, seed: 2, angle: 26 },
          ground: { y: 0.76, top: '#c49a6a', bottom: '#9a744a' },
          things: [
            { kind: 'carton', x: 0.6, y: 0.97, h: 0.42, color: '#d8a868', color2: '#b8864a', accent: '#e8d4a8' },
            { kind: 'carton', x: 0.78, y: 0.97, h: 0.36, color: '#cca060', color2: '#a87a44', accent: '#e8d4a8' },
            { kind: 'carton', x: 0.66, y: 0.66, h: 0.3, color: '#dcb070', color2: '#bc8c50', accent: '#e8d4a8' },
            { kind: 'plant', x: 0.93, y: 0.97, h: 0.36, color: '#f2ece2', color2: '#cfc4b2' }
          ]
        },
        ...boardPx(b)
      ),
      layers: [
        rect(b, { name: '胶带', x: 3.5, y: 8.8, w: 34, h: 8.4, rot: -3, ...tape }),
        rect(b, { name: '胶带', x: 3.5, y: 19.4, w: 36, h: 8.4, rot: 2, ...tape }),
        text(b, '搬家了！', { name: '主标题', x: 6, y: 13, pin: 'left', size: 7.4, fitW: 29, weight: 900, color: ink, rot: -3 }),
        text(b, '新家开箱', { name: '主标题（第二行）', x: 6, y: 23.6, pin: 'left', size: 7.4, fitW: 30, weight: 900, color: ink, rot: 2 }),
        text(b, 'HOME TOUR · 01', { name: '西文小字', x: 6, y: 32.5, pin: 'left', size: 2.4, fitW: 18, ls: 0.3, font: 'unbounded', weight: 800, color: '#6a5a44' }),
        ...chips(b, ['整租一室一厅', '月租 ¥3200', '通勤 20 分钟'], { x: 6, y: 39, size: 2.6, weight: 800, color: ink, bg: 'rgba(255,255,255,0.85)', pad: 0.9, r: 2 }),
        icon(b, 'arrowHand', { name: '手绘箭头', cx: 46, cy: 44, size: 10, color: ink, sw: 0.35 }),
        sticker(b, 'pk-vlog-unbox', { name: '贴纸（开箱）', cx: 86, cy: 14, size: 13, rot: 8 })
      ]
    })
  }
}

// 07 遛狗周末：满版晴天公园（白云、远处的树、草地、坐着的柴犬和主人），左上一张斜贴的白色卡片写深绿手写体两行，西文小字，一串白色爪印，两颗爱心，「周末快乐」贴纸
const dogWalk: CoverPresetDef = {
  id: 'cv-r07',
  name: '和狗子的周末',
  style: '遛狗周末',
  tags: ['daily', 'warm', 'wide'],
  wide: true,
  build: (b) => {
    const green = '#2a5a2a'
    const paws: Array<[number, number]> = [
      [7, 51],
      [13, 47.5],
      [19, 51],
      [25, 47.5],
      [31, 51]
    ]
    return makeSpec(b, {
      bg: '#9ad0f0',
      photo: scene(
        {
          sky: ['#8ac8f0', '#c4e4f6', '#e6f4fa'],
          clouds: { color: '#ffffff', y: 0.22, n: 8, seed: 4, opacity: 0.85 },
          bokeh: { colors: ['#6aa84a', '#8ac060', '#4a8a3a'], n: 30, seed: 7, r: [0.04, 0.09], y: [0.38, 0.66], blur: 10, opacity: 0.8 },
          ground: { y: 0.66, top: '#8ac860', bottom: '#5a9a40' },
          things: [{ kind: 'dog', x: 0.62, y: 0.98, h: 0.56, color: '#e89a4a', color2: '#c8742a', accent: '#fff2e0' }],
          figures: [{ kind: 'stand', x: 0.82, y: 0.98, h: 0.86, tone: ['#3a3430', '#4a6aa8'], rim: 'rgba(255,255,255,0.6)' }]
        },
        ...boardPx(b)
      ),
      layers: [
        rect(b, { name: '白色卡片', x: 4, y: 7, w: 40, h: 24, r: 2.4, rot: -3, fill: '#ffffff', shadow: 1.2, shadowColor: 'rgba(0,0,0,0.2)' }),
        text(b, '和狗子的\n周末', { name: '主标题', x: 8, y: 19, pin: 'left', size: 7, fitW: 30, font: 'kuaile', weight: 400, color: green, lh: 1.2, rot: -3 }),
        text(b, 'DOG VLOG · 第 3 期', { name: '西文小字', x: 7, y: 36, pin: 'left', size: 2.2, fitW: 22, ls: 0.2, font: 'unbounded', weight: 800, color: '#ffffff', shadow: 0.8, shadowColor: 'rgba(0,60,0,0.5)' }),
        ...paws.map(([cx, cy], i) => icon(b, 'paw', { name: `爪印 ${i + 1}`, cx, cy, size: 3, rot: 70, color: 'rgba(255,255,255,0.85)' })),
        icon(b, 'heart', { name: '爱心', cx: 52, cy: 24, size: 3.4, color: '#ff6a8a', rot: -10 }),
        icon(b, 'heart', { name: '爱心', cx: 56, cy: 19, size: 2.2, color: '#ff8aa8', rot: 12 }),
        sticker(b, 'pk-vlog-weekend', { name: '贴纸（周末快乐）', cx: 60, cy: 9, size: 12, rot: 6 })
      ]
    })
  }
}

// 08 年度旅行六宫格：3 × 2 六张旅行照片（海边、雪山、古城、草原、沙漠、森林）、白色细缝，每张左下一个地点小标签，正中一块白色圆角牌子写「2026 · 我去过的 / 6 个地方」
const travelRecap: CoverPresetDef = {
  id: 'cv-r08',
  name: '2026 我去过的 6 个地方',
  style: '年度旅行六宫格',
  tags: ['travel', 'vlog', 'wide'],
  wide: true,
  build: (b) => {
    const gap = 0.8
    const w = (100 - gap * 2) / 3
    const h = (WIDE - gap) / 2
    const ink = '#1a1814'
    const cells: Array<{ name: string; art: Scene }> = [
      {
        name: '海边',
        art: { sky: ['#5ab4e8', '#a8dcf2'], water: { y: 0.55, top: '#2aa0d0', bottom: '#1a6a9a', shine: 'rgba(255,255,240,0.6)', sunX: 0.7 }, ground: { y: 0.85, top: '#f0dcb4', bottom: '#d8bc8a' } }
      },
      {
        name: '雪山',
        art: { sky: ['#7ab0e0', '#c8e0f4'], mountains: [{ y: 0.8, amp: 0.5, color: '#ffffff', color2: '#a8bcd0', seed: 3, jag: 0.6, n: 4 }], ground: { y: 0.86, top: '#e8f0f6', bottom: '#c8d8e6' } }
      },
      {
        name: '古城',
        art: { sky: ['#f0b878', '#f6d8a8'], skyline: { y: 0.9, h: 0.55, color: '#7a4a34', seed: 6, lit: ['#ffd27a'], litRate: 0.25 }, ground: { y: 0.9, top: '#5a3a28', bottom: '#3a2418' } }
      },
      {
        name: '草原',
        art: { sky: ['#6ab8f0', '#c8e8f8'], clouds: { color: '#ffffff', y: 0.3, n: 5, seed: 2, opacity: 0.9 }, mountains: [{ y: 0.62, amp: 0.1, color: '#8ac060', color2: '#6aa848', seed: 8, jag: 0.2, n: 5 }], ground: { y: 0.62, top: '#7ab850', bottom: '#4a8a30' } }
      },
      {
        name: '沙漠',
        art: { sky: ['#f2b070', '#f8dcae'], sun: { x: 0.7, y: 0.3, r: 0.06, color: '#fff6dc' }, hills: [{ x: 0.3, y: 0.6, w: 0.4, color: '#e8a050', color2: '#b8743a', seed: 4, drop: 0.4 }, { x: 0.8, y: 0.7, w: 0.4, color: '#d8904a', color2: '#a8642a', seed: 9, drop: 0.3 }] }
      },
      {
        name: '森林',
        art: { sky: ['#cfe0c4', '#a8c494'], trees: [{ n: 10, seed: 5, color: '#3a5a34', w: [0.03, 0.06], y: 1.0, blur: 1 }], bokeh: { colors: ['#6a9a54', '#8ab868'], n: 20, seed: 3, r: [0.05, 0.1], y: [0, 0.5], blur: 8, opacity: 0.8 }, ground: { y: 0.86, top: '#4a6a3a', bottom: '#2a4a24' } }
      }
    ]
    return makeSpec(b, {
      bg: '#ffffff',
      layers: [
        ...cells.flatMap((c, i) => {
          const box: BoxOpt = { x: (i % 3) * (w + gap), y: Math.floor(i / 3) * (h + gap), w, h }
          // 上排中间那张的左下角被中间牌子挡住：地点标签放到左上角
          const lx = (box.x ?? 0) + 2
          const ly = i === 1 ? (box.y ?? 0) + 3.5 : (box.y ?? 0) + h - 3
          return [
            photo(b, scene(c.art, ...slotPx(b, box)), { name: `照片（${c.name}）`, ...box }),
            icon(b, 'pin', { name: `定位（${c.name}）`, cx: lx + 1, cy: ly, size: 2.8, color: '#ffffff', sw: 0.3, shadow: 0.6, shadowColor: 'rgba(0,0,0,0.6)' }),
            text(b, c.name, { name: `地点（${c.name}）`, x: lx + 3, y: ly, pin: 'left', size: 2.8, weight: 900, color: '#ffffff', shadow: 0.8, shadowColor: 'rgba(0,0,0,0.6)' })
          ]
        }),
        rect(b, { name: '中间牌子', x: 31, y: 16.5, w: 38, h: 23, r: 2, fill: 'rgba(255,255,255,0.94)', shadow: 2, shadowColor: 'rgba(0,0,0,0.3)' }),
        text(b, '2026 · 我去过的', { name: '小标题', x: 50, y: 22.8, size: 3.6, fitW: 26, weight: 900, color: ink }),
        text(b, '6 个地方', { name: '主标题', x: 50, y: 30.4, size: 7.6, fitW: 30, weight: 900, color: ink }),
        text(b, 'TRAVEL RECAP', { name: '西文小字', x: 50, y: 36.4, size: 1.8, fitW: 16, ls: 0.4, font: 'unbounded', weight: 800, color: '#8a8680' })
      ]
    })
  }
}

export const SHEET18: CoverPresetDef[] = [viewfinder, passport, skiTrip, nightMarket, deskSetup, movingDay, dogWalk, travelRecap]
