/**
 * 封面预设 · 第五批 · YouTube 类目大字封面六款（横版 16:9，参考「排版参考1/封面」fb50h 合集）：
 * 科技（发光手机 + 电路光线）、旅行 Vlog（雪山湖 + 笔刷底板 + 圆形头像）、美食（暗红底 + 抠图大碗）、
 * 游戏（紫色颜料爆炸 + 霓虹手柄）、教程（抠图讲师 + 清单）、商业（墨绿金线 + 抠图西装男 + 金色柱状图）。
 *
 * 合集卡片是 4:3 左右，这里按 16:9 重排（上下收紧、左右照原位置）；卡片右下的播放键、卡片下的类目标签是合集展示用的，不做。
 * 名字带「抠图」的格子换完图点「抠图」：人像抠人、「产品 / 美食」抠主体。
 */
import { scene } from './art'
import { item, person, product } from './batch5'
import {
  boardPx,
  burstD,
  circuitD,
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
  shardsD,
  slotPx,
  text,
  type CoverPresetDef
} from './kit'

const WIDE = 56.25

// 01 科技：深海军蓝底，右上一片发光的电路走线，右侧手拿发光手机（抠图），左边白色大字两行 + 黄色渐隐色带上的「2026」
const aiTools: CoverPresetDef = {
  id: 'cv-s01',
  name: 'AI 神器 2026',
  style: '科技 · 发光手机',
  tags: ['know', 'dark', 'wide'],
  wide: true,
  build: (b) => {
    const wires = circuitD(19, 26, [36, -4, 100, 40])
    return makeSpec(b, {
      bg: '#050b1e',
      layers: [
        full(b, { name: '底色', fill: '#0c1e48', fill2: '#03081a', radial: true }),
        fullPath(b, wires.lines, { name: '电路走线', stroke: '#2a7bff', sw: 0.16, shadow: 0.8, shadowColor: '#2a7bff', sy: 0, opacity: 0.85 }),
        fullPath(b, wires.pads, { name: '电路光点', fill: '#a8dcff', shadow: 1, shadowColor: '#5ab4ff', sy: 0 }),
        ellipse(b, { name: '手机背光', x: 58, y: 6, w: 44, h: 46, fill: 'rgba(60,140,255,0.45)', fill2: 'rgba(60,140,255,0)', radial: true }),
        product(b, { x: 64, y: 4, w: 34, y2: WIDE, rot: 10 }, [{ kind: 'phone', x: 0.5, y: 0.98, h: 0.82, color: '#1a2438', color2: '#3a4a6a', accent: '#5a9cff' }], {
          label: '产品 · 手机'
        }),
        text(b, 'AI', { name: '主标题（上）', x: 6.5, y: 9.2, pin: 'left', size: 11, fitW: 12, font: 'anton', weight: 400, color: '#ffffff', shadow: 1, shadowColor: 'rgba(0,0,0,0.5)' }),
        text(b, '神器', { name: '主标题（中）', x: 6.2, y: 21.6, pin: 'left', size: 10, fitW: 25, weight: 900, color: '#ffffff', shadow: 1, shadowColor: 'rgba(0,0,0,0.5)' }),
        rect(b, { name: '黄色色带', x: 0, y: 31, w: 56, h: 12.5, fill: '#f6c400', fill2: 'rgba(246,196,0,0)', angle: 90 }),
        text(b, '2026', { name: '年份', x: 7, y: 37.3, pin: 'left', size: 11, fitW: 31, font: 'anton', weight: 400, color: '#ffffff', shadow: 0.8, shadowColor: 'rgba(80,50,0,0.55)' })
      ]
    })
  }
}

// 02 旅行 Vlog：满版雪山湖景（背包女生在右侧），左边两块斜放的暗粉色毛边笔刷底板上白色粗字两行，右上圆形头像（白圈）
const travelVlog: CoverPresetDef = {
  id: 'cv-s02',
  name: '旅行 VLOG',
  style: '笔刷底板 · 圆形头像',
  tags: ['travel', 'vlog', 'wide'],
  wide: true,
  build: (b) => {
    const avatar = { x: 78.5, y: 1.8, w: 15 }
    const plate = { bg: 'rgba(150,84,96,0.86)', plate: 'brush' as const, pad: 1.6, seed: 3, color: '#fbf6f2', weight: 900, rot: -6, shadow: 0.6, shadowColor: 'rgba(0,0,0,0.35)' }
    return makeSpec(b, {
      bg: '#6a98c0',
      photo: scene(
        {
          sky: ['#4f8fd0', '#9cc6ea', '#dceaf4'],
          clouds: { color: '#ffffff', y: 0.12, n: 7, seed: 4, opacity: 0.75, spread: 0.18 },
          mountains: [
            { y: 0.42, amp: 0.3, color: '#f4f6f8', color2: '#6a7a8a', seed: 7, jag: 0.8, n: 6, haze: 'rgba(230,240,250,0.4)' },
            { y: 0.6, amp: 0.16, color: '#3e6a4a', color2: '#24402c', seed: 3, jag: 0.5, n: 8 }
          ],
          water: { y: 0.6, top: '#3aa0c0', bottom: '#1e6a8a', shine: 'rgba(255,255,255,0.35)', sunX: 0.3 },
          ground: { y: 0.82, top: '#5a7a3a', bottom: '#3a4a26' },
          hills: [{ x: 0.12, y: 0.86, w: 0.3, color: '#6a7a5a', color2: '#4a5a3a', seed: 3, drop: 0.5 }],
          figures: [{ kind: 'bust', x: 0.66, y: 1.04, h: 0.82, tone: ['#3a2a22', '#8a8a7a'], rim: 'rgba(255,255,255,0.55)' }]
        },
        ...boardPx(b)
      ),
      layers: [
        text(b, '旅行', { name: '主标题（上）', x: 27, y: 18.5, size: 11, fitW: 26, ...plate }),
        text(b, 'VLOG', { name: '主标题（下）', x: 28, y: 35, size: 12, fitW: 28, font: 'anton', ...plate, weight: 400, seed: 7 }),
        photo(
          b,
          scene(
            {
              sky: ['#cfdbe6', '#9fb4c8'],
              figures: [{ kind: 'bustMale', x: 0.5, y: 1.08, h: 0.95, tone: ['#3a2a22', '#6a7a9a'], rim: 'rgba(255,255,255,0.5)' }]
            },
            ...slotPx(b, avatar)
          ),
          { name: '头像（圆形）', ...avatar, circle: true, stroke: '#ffffff', sw: 0.9, shadow: 1 }
        )
      ]
    })
  }
}

// 03 美食：暗红厨房虚化底，右边一大碗菜（抠图美食），左上白色粗字 + 黄色斜体大字 + 白色手绘下划线，右上叉勺线稿和几道放射短线
const recipe: CoverPresetDef = {
  id: 'cv-s03',
  name: '5 分钟快手菜',
  style: '暗红底 · 抠图美食',
  tags: ['daily', 'warm', 'wide'],
  wide: true,
  build: (b) => {
    const fork = 'M34 6V30C34 38 40 42 50 42C60 42 66 38 66 30V6M50 6V96'
    const spoon = 'M50 6C40 6 34 16 34 26C34 36 41 44 50 44C59 44 66 36 66 26C66 16 60 6 50 6ZM50 44V96'
    return makeSpec(b, {
      bg: '#3a0808',
      photo: scene(
        {
          sky: ['#2a0606', '#5a1010', '#3a0808'],
          glow: [
            { x: 0.82, y: 0.18, r: 0.3, color: 'rgba(255,120,60,0.35)' },
            { x: 0.3, y: 0.85, r: 0.4, sy: 0.4, color: 'rgba(140,30,20,0.6)' }
          ],
          bokeh: { colors: ['#ff9a5a', '#c84a2a', '#ffcf8a'], n: 14, seed: 3, x: [0.55, 1], y: [0, 0.4], r: [0.02, 0.05], blur: 14, opacity: 0.4 },
          vignette: 0.45
        },
        ...boardPx(b)
      ),
      layers: [
        ellipse(b, { name: '碗下暖光', x: 40, y: 24, w: 64, h: 40, fill: 'rgba(255,140,60,0.3)', fill2: 'rgba(255,140,60,0)', radial: true }),
        product(b, { x: 43, y: 15, w: 62, h: 58 }, item('bowl', '#f2ebe2', '#b4a696', '#e2541c', 1), { label: '美食' }),
        text(b, '5 分钟', { name: '主标题（上）', x: 5, y: 11, pin: 'left', size: 10, fitW: 34, weight: 900, color: '#ffffff', shadow: 1, shadowColor: 'rgba(0,0,0,0.55)' }),
        line(b, { name: '放射线 1', x1: 43, y1: 4.5, x2: 47, y2: 2, color: '#ffffff', sw: 0.7 }),
        line(b, { name: '放射线 2', x1: 44.5, y1: 8.5, x2: 50, y2: 7.5, color: '#ffffff', sw: 0.7 }),
        line(b, { name: '放射线 3', x1: 44, y1: 12.5, x2: 48.5, y2: 14.5, color: '#ffffff', sw: 0.7 }),
        text(b, '快手菜', {
          name: '主标题（下）',
          x: 4.5,
          y: 26,
          pin: 'left',
          size: 14,
          fitW: 44,
          font: 'douyin',
          weight: 700,
          italic: true,
          rot: -4,
          color: '#ffc61a',
          shadow: 1.2,
          shadowColor: 'rgba(60,10,0,0.6)'
        }),
        path(b, 'M2 70C30 50 66 42 98 40', { name: '手绘下划线', x: 5, y: 33, w: 40, h: 8, vb: [100, 100], stroke: '#ffffff', sw: 0.9, locked: true }),
        path(b, fork, { name: '叉子', x: 74, y: 3.5, w: 7, h: 19, vb: [100, 100], stroke: '#ffffff', sw: 1, locked: true }),
        path(b, spoon, { name: '勺子', x: 81, y: 3.5, w: 7, h: 19, vb: [100, 100], stroke: '#ffffff', sw: 1, locked: true })
      ]
    })
  }
}

// 04 游戏：暗紫底上紫 / 蓝颜料往外炸开，白色斜体超粗字 + 青蓝渐变斜体超粗字两行，下面一个霓虹描边的游戏手柄
const gameplay: CoverPresetDef = {
  id: 'cv-s04',
  name: '史诗级游戏实况',
  style: '颜料爆炸 · 霓虹手柄',
  tags: ['fire', 'dark', 'wide'],
  wide: true,
  build: (b) => {
    const body = 'M22 4H78C92 4 100 24 98 48C97 60 88 64 80 58L68 44H32L20 58C12 64 3 60 2 48C0 24 8 4 22 4Z'
    const parts =
      'M20 20H26V14H32V20H38V26H32V32H26V26H20Z' +
      'M75.4 14A3.4 3.4 0 1 1 75.39 14ZM83.4 22A3.4 3.4 0 1 1 83.39 22ZM67.4 22A3.4 3.4 0 1 1 67.39 22ZM75.4 30A3.4 3.4 0 1 1 75.39 30Z' +
      'M44 39A6 6 0 1 1 43.99 39ZM68 39A6 6 0 1 1 67.99 39ZM44 13H56'
    const pad = { x: 26, y: 27, w: 48, h: 32.6 }
    return makeSpec(b, {
      bg: '#0a0420',
      layers: [
        full(b, { name: '底色', fill: '#2a0c5a', fill2: '#07021a', radial: true }),
        fullPath(b, burstD(4, 52, 30, 34, 22, 80), { name: '颜料爆炸（紫）', fill: '#a03cff', opacity: 0.6 }),
        fullPath(b, burstD(9, 50, 30, 20, 26, 70), { name: '颜料爆炸（蓝）', fill: '#3a7bff', opacity: 0.5 }),
        fullPath(b, shardsD(5, 60, [0, 0, 100, WIDE], [0.8, 3.2]), { name: '飞溅碎片', fill: '#c460ff', opacity: 0.85 }),
        fullPath(b, dotsD(7, 70, [0, 0, 100, WIDE], 0.12, 0.5), { name: '星点', fill: '#ffffff', opacity: 0.7 }),
        ellipse(b, { name: '中间压暗', x: 16, y: 6, w: 68, h: 46, fill: 'rgba(10,4,32,0.7)', fill2: 'rgba(10,4,32,0)', radial: true }),
        text(b, '史诗级', {
          name: '主标题（上）',
          x: 34,
          y: 10.5,
          size: 11,
          fitW: 34,
          weight: 900,
          italic: true,
          rot: -5,
          color: '#ffffff',
          color2: '#dcdcf0',
          shadow: 1.4,
          shadowColor: 'rgba(0,0,0,0.6)'
        }),
        text(b, '游戏实况', {
          name: '主标题（下）',
          x: 47,
          y: 22,
          size: 13,
          fitW: 66,
          weight: 900,
          italic: true,
          rot: -5,
          color: '#6ff4ff',
          color2: '#1a9cff',
          shadow: 1.4,
          shadowColor: 'rgba(0,0,0,0.6)'
        }),
        path(b, body, { name: '手柄（机身）', ...pad, vb: [100, 68], fill: '#140c2c', stroke: '#d47aff', sw: 0.55, shadow: 2.2, shadowColor: '#b04aff', sy: 0, locked: true }),
        path(b, parts, { name: '手柄（按键）', ...pad, vb: [100, 68], stroke: '#8fd8ff', sw: 0.35, shadow: 1.2, shadowColor: '#5ab4ff', sy: 0, locked: true })
      ]
    })
  }
}

// 05 教程：左白右浅灰蓝（代码屏虚化底），左上蓝色「</>」、深蓝粗字 + 亮蓝超粗字、一条细线、三行蓝圈对勾清单，右边抠图讲师
const python: CoverPresetDef = {
  id: 'cv-s05',
  name: '零基础学 Python',
  style: '抠图讲师 · 清单',
  tags: ['know', 'wide'],
  wide: true,
  build: (b) => {
    const navy = '#0d1b3e'
    const blue = '#1f6ff0'
    const items = ['新手友好', '实战案例', '一步一步教']
    return makeSpec(b, {
      bg: '#f4f6fa',
      photo: scene(
        {
          sky: ['#f8f9fc', '#e6ebf2'],
          dir: 'h',
          glow: [{ x: 0.75, y: 0.35, r: 0.45, color: 'rgba(200,214,236,0.8)' }]
        },
        ...boardPx(b)
      ),
      layers: [
        rect(b, { name: '代码屏', x: 46, y: 3, w: 58, h: 40, r: 1.2, fill: '#ffffff', opacity: 0.7, shadow: 2, shadowColor: 'rgba(60,80,120,0.15)' }),
        fullPath(
          b,
          Array.from({ length: 12 }, (_, i) => `M${50 + (i % 3) * 3} ${7 + i * 2.8}H${62 + ((i * 37) % 26)}`).join(''),
          { name: '代码行', stroke: '#9aaccc', sw: 0.35, opacity: 0.55 }
        ),
        rect(b, { name: '左侧留白', x: 0, y: 0, w: 62, h: WIDE, fill: '#ffffff', fill2: 'rgba(255,255,255,0)', angle: 90, opacity: 0.95 }),
        person(b, { x: 47, y: 1, w: 56, y2: WIDE }, { kind: 'bustMale', x: 0.55, y: 1.2, h: 1.22, tone: ['#2e2420', '#2f5a8a'], rim: 'rgba(255,255,255,0.5)' }),
        text(b, '</>', { name: '代码图标', x: 5, y: 6.8, pin: 'left', size: 6, fitW: 12, font: 'mono', weight: 600, color: blue }),
        text(b, '零基础', { name: '主标题（上）', x: 5, y: 16.3, pin: 'left', size: 8, fitW: 27, weight: 900, color: navy }),
        text(b, '学 Python', { name: '主标题（下）', x: 4.8, y: 26.5, pin: 'left', size: 9, fitW: 43, weight: 900, color: blue }),
        line(b, { name: '分隔线', x1: 5, y1: 33.5, x2: 44, y2: 33.5, color: blue, sw: 0.35 }),
        ...items.flatMap((t, i) => {
          const y = 39 + i * 5.4
          return [
            ellipse(b, { name: `对勾圆 ${i + 1}`, x: 5, y: y - 1.9, w: 3.8, fill: blue }),
            icon(b, 'check', { name: `对勾 ${i + 1}`, cx: 6.9, cy: y, size: 2.4, color: '#ffffff', sw: 0.4 }),
            text(b, t, { name: `清单 ${i + 1}`, x: 10.8, y, pin: 'left', size: 3.1, weight: 600, color: '#1c2434' })
          ]
        })
      ]
    })
  }
}

// 06 商业：墨绿底 + 左上 / 左下金色细线框角，右侧金色上涨柱状图 + 折线箭头（压在人后面），左边白色粗字两行 + 金色渐变粗字一行，右边抠图西装男
const makeMoney: CoverPresetDef = {
  id: 'cv-s06',
  name: '普通人线上赚钱指南',
  style: '墨绿金线 · 抠图西装',
  tags: ['lux', 'know', 'wide'],
  wide: true,
  build: (b) => {
    const gold = '#e8b84a'
    const bars = [
      [47, 38],
      [52.5, 34],
      [58, 31],
      [80, 26],
      [86, 20],
      [91.5, 12]
    ]
      .map(([x, top]) => `M${x} ${top}h3.6V${WIDE}h-3.6Z`)
      .join('')
    const big = { pin: 'left' as const, size: 9.6, weight: 900, shadow: 1, shadowColor: 'rgba(0,0,0,0.45)' }
    return makeSpec(b, {
      bg: '#04241a',
      layers: [
        full(b, { name: '底色', fill: '#0b3a2a', fill2: '#021a12', radial: true }),
        fullPath(b, 'M2 22V8L8 2H24M5 26V10L10 5H20M2 40V50L8 55H22M6 45V51L9 54', { name: '金色框角', stroke: gold, sw: 0.25, opacity: 0.9 }),
        fullPath(b, bars, { name: '柱状图', fill: gold, opacity: 0.85, shadow: 1, shadowColor: 'rgba(255,200,90,0.4)', sy: 0 }),
        fullPath(b, 'M44 40L58 28L66 32L94 6', { name: '上涨折线', stroke: gold, sw: 0.6, shadow: 0.8, shadowColor: 'rgba(255,200,90,0.6)', sy: 0 }),
        path(b, 'M0 100L50 0L100 100Z', { name: '箭头', x: 92, y: 2.5, w: 5, h: 5, rot: 50, fill: gold, locked: true }),
        person(b, { x: 44, y: 3, w: 54, y2: WIDE }, { kind: 'bustMale', x: 0.55, y: 1.12, h: 1.12, tone: ['#2a2420', '#151a2a'], rim: 'rgba(255,220,140,0.45)' }),
        text(b, '普通人', { name: '主标题（1）', x: 6, y: 13.5, fitW: 29, color: '#ffffff', ...big }),
        text(b, '线上赚钱', { name: '主标题（2）', x: 6, y: 25, fitW: 38.5, color: '#ffffff', ...big }),
        text(b, '实操指南', { name: '主标题（3）', x: 6, y: 36.5, fitW: 38.5, color: '#ffe08a', color2: '#c8901e', ...big })
      ]
    })
  }
}

export const SHEET19: CoverPresetDef[] = [aiTools, travelVlog, recipe, gameplay, python, makeMoney]
