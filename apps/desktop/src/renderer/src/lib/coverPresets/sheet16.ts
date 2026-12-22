/**
 * 封面预设 · 生活题材竖版八款（9:16 / 3:4，没有参考图，新设计）：
 * 打工人工牌、早八地铁线、下班后时间轴、星空露营、City Walk 打卡、海岛度假、猫咪日常、健身打卡。
 * 用到了程序自带的贴纸包（上班 / 旅行 / Vlog），贴纸在属性面板里还能换字、换色。
 */
import { grain, scene } from './art'
import {
  band,
  barcodeD,
  boardPx,
  dottedD,
  ellipse,
  fullImage,
  fullPath,
  icon,
  lightsD,
  line,
  makeSpec,
  path,
  photo,
  rect,
  slotPx,
  spot,
  spread,
  sticker,
  text,
  textEnd,
  type Board,
  type BoxOpt,
  type CoverPresetDef,
  type TextOpt
} from './kit'
import type { IconName } from './icons'
import type { CoverSpecLayer } from '../coverDraw'

/** 一行里接连排开的几个小胶囊：从 x 起往右排 */
function chips(b: Board, items: string[], o: Omit<TextOpt, 'x' | 'pin'> & { x: number; gap?: number }): CoverSpecLayer[] {
  let x = o.x
  return items.map((t, i) => {
    const opt: TextOpt = { ...o, name: `小胶囊 ${i + 1}`, x, pin: 'left' }
    x = textEnd(t, opt) + (o.pad ?? 2) + (o.gap ?? 1.2)
    return text(b, t, opt)
  })
}

// 01 打工人工牌：满版虚化的办公室窗光，顶上两根蓝色挂绳拴着一张白色工牌（蓝色抬头写公司名、一寸照、名字、职位、条形码、工号），
// 左上西文小字 + 时间，底部黄色荧光笔划过的大标题，右边一杯续命咖啡贴纸
const workBadge: CoverPresetDef = {
  id: 'cv-p01',
  name: '打工人的一天',
  style: '工牌 · 上班日常',
  tags: ['daily'],
  ref: 150,
  build: (b) => {
    const navy = '#14284a'
    const blue = '#2a5ad8'
    const card = { x: 18, y: 42, w: 64, y2: 124, a: 'c' as const }
    const pic: BoxOpt = { x: 32, y: 61, w: 36, h: 36, a: 'c' }
    const title: TextOpt = { x: 7, y: 138, a: 'b', pin: 'left', size: 10.5, fitW: 64, weight: 900, color: navy }
    return makeSpec(b, {
      bg: '#d2e0f0',
      photo: scene(
        {
          sky: ['#eaf1f9', '#d6e3f2', '#bcd0e8'],
          glow: [{ x: 0.2, y: 0.25, r: 0.5, color: 'rgba(255,255,255,0.9)' }],
          rays: { color: 'rgba(255,255,255,0.45)', n: 4, seed: 6, angle: 18 },
          bokeh: { colors: ['#ffffff', '#c8daf0', '#9ab8e0'], n: 30, seed: 3, r: [0.03, 0.08], blur: 14, opacity: 0.6 }
        },
        ...boardPx(b)
      ),
      layers: [
        text(b, 'WORK VLOG', { name: '西文小字', x: 6, y: 9, pin: 'left', size: 3.4, fitW: 22, font: 'unbounded', weight: 800, color: navy }),
        text(b, 'DAY 01 · 09:00 AM', { name: '时间', x: 6, y: 14.5, pin: 'left', size: 2.4, fitW: 22, font: 'mono', weight: 600, color: '#4a5a70' }),
        path(b, 'M0 0L10 42M24 0L14 42', { name: '挂绳', x: 38, y: -2, w: 24, y2: 43, a: 't', a2: 'c', vb: [24, 42], stroke: blue, sw: 1.8, locked: true }),
        rect(b, { name: '工牌', ...card, r: 3, fill: '#ffffff', shadow: 2.4, shadowColor: 'rgba(20,40,80,0.3)' }),
        rect(b, { name: '工牌抬头', x: 18, y: 42, w: 64, y2: 56, a: 'c', r: 3, fill: blue }),
        rect(b, { name: '工牌抬头（下沿）', x: 18, y: 50, w: 64, y2: 56, a: 'c', fill: blue }),
        rect(b, { name: '挂孔', x: 44, y: 44, w: 12, h: 2.2, a: 'c', r: 1.1, fill: 'rgba(255,255,255,0.65)' }),
        rect(b, { name: '挂扣', x: 45, y: 40, w: 10, h: 3.6, a: 'c', r: 1, fill: '#9aa4b2' }),
        text(b, '打工人有限公司', { name: '公司名', x: 50, y: 51, a: 'c', size: 3.6, fitW: 28, weight: 900, color: '#ffffff' }),
        photo(
          b,
          scene(
            {
              sky: ['#e6ecf4', '#c8d4e4'],
              figures: [{ kind: 'bust', x: 0.5, y: 1.06, h: 0.92, tone: ['#3a3438', '#2a3a5a'], rim: 'rgba(255,255,255,0.5)' }]
            },
            ...slotPx(b, pic)
          ),
          { name: '一寸照', ...pic, r: 1.6, stroke: '#e2e8f0', sw: 0.3 }
        ),
        text(b, '打工人', { name: '名字', x: 50, y: 104, a: 'c', size: 7, fitW: 26, ls: 1, font: 'serif', weight: 900, color: navy }),
        text(b, '职位：首席摸鱼官', { name: '职位', x: 50, y: 111.5, a: 'c', size: 3.4, fitW: 28, weight: 700, color: '#4a5a70' }),
        path(b, barcodeD(26, 3.4, 9), { name: '条形码', x: 37, y: 115.2, w: 26, h: 3.4, a: 'c', vb: [26, 3.4], fill: navy, locked: true }),
        text(b, 'No.0996', { name: '工号', x: 50, y: 121, a: 'c', size: 2.4, fitW: 11, font: 'mono', weight: 600, color: '#6a7a90' }),
        sticker(b, 'pk-work-coffee', { name: '贴纸（续命咖啡）', cx: 84, cy: 30, size: 20, rot: 10 }),
        rect(b, { name: '荧光笔', x: 6, y: 138, w: textEnd('打工人的一天', title) - 5, h: 5.6, a: 'b', rot: -1.5, fill: 'rgba(255,214,0,0.8)' }),
        text(b, '打工人的一天', { name: '主标题', ...title })
      ]
    })
  }
}

// 02 早八地铁线：上半一张站台照片（地铁的流光、等车的人）压暗写白色大字 + 黄色 VLOG，下半米白底一条绿色地铁线（四站：起床 → 出门 → 换乘 → 到岗）+ 时间，
// 一行小字，右上闹钟贴纸
const commuteLine: CoverPresetDef = {
  id: 'cv-p02',
  name: '早八通勤 VLOG',
  style: '地铁线路 · 通勤',
  tags: ['daily', 'vlog'],
  ref: 150,
  build: (b) => {
    const ink = '#1a1a1a'
    const green = '#2bb24c'
    const top: BoxOpt = { x: 0, y: 0, w: 100, y2: 78, a2: 'c' }
    const stations = [
      { name: '起床', time: '07:00' },
      { name: '出门', time: '07:40' },
      { name: '换乘', time: '08:10' },
      { name: '到岗', time: '08:58' }
    ]
    const xs = spread(4, 21, 85)
    return makeSpec(b, {
      bg: '#f7f7f4',
      layers: [
        photo(
          b,
          scene(
            {
              sky: ['#22262e', '#363a44', '#1a1c22'],
              glow: [0.15, 0.4, 0.65, 0.9].map((x) => ({ x, y: 0.06, r: 0.1, color: 'rgba(255,250,235,0.7)' })),
              streaks: { n: 30, seed: 4, colors: ['#ffffff', '#9ac8ff', '#ffe0a0'], angle: 0, len: [0.3, 0.8], w: [0.002, 0.008], x: [-0.3, 0.9], y: [0.3, 0.62], glow: 5 },
              ground: { y: 0.78, top: '#4a4c52', bottom: '#2a2c30' },
              figures: [
                { kind: 'stand', x: 0.2, y: 0.96, h: 0.4, silhouette: '#1a1c20' },
                { kind: 'stand', x: 0.7, y: 1.0, h: 0.62, tone: ['#3a3a42', '#1a1a20'], rim: 'rgba(200,220,255,0.5)' }
              ],
              vignette: 0.4
            },
            ...slotPx(b, top)
          ),
          { name: '站台照片', ...top }
        ),
        rect(b, { name: '顶部压暗', x: 0, y: 0, w: 100, h: 44, fill: 'rgba(0,0,0,0.55)', fill2: 'rgba(0,0,0,0)' }),
        rect(b, { name: '照片下沿渐隐', x: 0, y: 62, w: 100, y2: 78, a: 'c', fill: 'rgba(247,247,244,0)', fill2: '#f7f7f4' }),
        text(b, 'VLOG', { name: '黄色牌子', x: 6, y: 9, pin: 'left', size: 3, fitW: 9, font: 'unbounded', weight: 800, color: ink, bg: '#ffd21f', pad: 0.8, r: 0.3 }),
        text(b, '早八通勤', { name: '主标题', x: 6, y: 21, pin: 'left', size: 15, fitW: 62, weight: 900, color: '#ffffff', shadow: 1.4, shadowColor: 'rgba(0,0,0,0.6)' }),
        text(b, '打工人的 58 分钟', { name: '副标题', x: 6.5, y: 33, pin: 'left', size: 4.6, fitW: 34, weight: 700, color: '#ffffff', shadow: 1, shadowColor: 'rgba(0,0,0,0.6)' }),
        sticker(b, 'pk-work-alarm', { name: '贴纸（闹钟）', cx: 84, cy: 42, size: 18, rot: 8 }),
        ellipse(b, { name: '线路标', x: 4, y: 101, w: 7, a: 'c', fill: green }),
        text(b, '1', { name: '线路号', x: 7.5, y: 104.5, a: 'c', size: 4.2, weight: 900, color: '#ffffff' }),
        line(b, { x1: 13, y1: 104.5, x2: 91, y2: 104.5, a: 'c', color: green, sw: 1.6 }),
        icon(b, 'arrowRight', { name: '箭头', cx: 95, cy: 104.5, a: 'c', size: 4, color: green }),
        ...stations.flatMap((s, i) => {
          const x = xs[i] ?? 50
          const last = i === stations.length - 1
          return [
            ellipse(b, { name: `站点 ${i + 1}`, x: x - 2.4, y: 102.1, w: 4.8, a: 'c', fill: last ? green : '#ffffff', stroke: green, sw: 0.5 }),
            text(b, s.name, { name: `站名 ${i + 1}`, x, y: 96, a: 'c', size: 4.2, weight: 900, color: last ? '#e8262a' : ink }),
            text(b, s.time, { name: `时间 ${i + 1}`, x, y: 112, a: 'c', size: 2.8, font: 'mono', weight: 600, color: '#6a6a6a' })
          ]
        }),
        ellipse(b, { name: '终点圈', x: (xs[3] ?? 85) - 4, y: 100.5, w: 8, a: 'c', stroke: '#e8262a', sw: 0.35 }),
        text(b, '全程 13 站 · 换乘 1 次 · 迟到 0 次', { name: '小字', x: 50, y: 126, a: 'b', size: 3, fitW: 50, weight: 600, color: '#6a6a6a' }),
        text(b, '— 每天都在和地铁赛跑 —', { name: '底部文字', x: 50, y: 139, a: 'b', size: 3.4, fitW: 40, weight: 800, color: ink })
      ]
    })
  }
}

// 03 下班后时间轴：满版暮色城市（亮窗、晚霞），左上白色「下班后的」+ 黄色大号「4」+「小时」，左边一条四个时间点的时间轴（图标圈 + 时间 + 做什么），
// 右边一张竖长的圆角照片，右上「下班啦」贴纸
const afterWork: CoverPresetDef = {
  id: 'cv-p03',
  name: '下班后的 4 小时',
  style: '时间轴 · 下班后',
  tags: ['daily'],
  ref: 150,
  build: (b) => {
    const pic: BoxOpt = { x: 54, y: 48, w: 40, y2: 132, a: 'c', a2: 'b' }
    const four: TextOpt = { x: 7, y: 36, pin: 'left', size: 22, fitW: 11, font: 'anton', weight: 400, color: '#ffd21f' }
    const items: Array<[string, string, IconName]> = [
      ['18:00', '下班打卡', 'briefcase'],
      ['19:00', '健身 1 小时', 'dumbbell'],
      ['20:30', '做饭 · 一人食', 'pot'],
      ['22:00', '追剧 · 早睡', 'moon']
    ]
    return makeSpec(b, {
      bg: '#2a2a5a',
      photo: scene(
        {
          sky: ['#1e2050', '#4a3478', '#b8667a', '#f0a070'],
          glow: [{ x: 0.7, y: 0.85, r: 0.5, sy: 0.4, color: 'rgba(255,190,130,0.5)' }],
          skyline: { y: 1.0, h: 0.32, color: '#16122c', seed: 7, lit: ['#ffd27a', '#ffb070'], litRate: 0.2 }
        },
        ...boardPx(b)
      ),
      layers: [
        text(b, 'AFTER WORK', { name: '西文小字', x: 7, y: 9, pin: 'left', size: 3, fitW: 22, ls: 0.3, font: 'unbounded', weight: 800, color: '#ffd7a8' }),
        text(b, '下班后的', { name: '主标题', x: 7, y: 19, pin: 'left', size: 9, fitW: 38, weight: 900, color: '#ffffff' }),
        text(b, '4', { name: '大数字', ...four }),
        text(b, '小时', { name: '主标题（第二行）', x: textEnd('4', four) + 1.5, y: 38.5, pin: 'left', size: 12, fitW: 25, weight: 900, color: '#ffffff' }),
        sticker(b, 'pk-work-offwork', { name: '贴纸（下班啦）', cx: 76, cy: 24, size: 22, rot: -6 }),
        photo(
          b,
          scene(
            {
              sky: ['#4a3428', '#6a4a34', '#3a2a20'],
              glow: [{ x: 0.75, y: 0.3, r: 0.4, color: 'rgba(255,200,120,0.6)' }],
              ground: { y: 0.82, top: '#5a4030', bottom: '#3a2a1e' },
              things: [{ kind: 'mug', x: 0.25, y: 0.9, h: 0.1, color: '#f2ece2', color2: '#c8bca8' }],
              figures: [{ kind: 'sitBack', x: 0.58, y: 0.92, h: 0.5, tone: ['#3a2a22', '#8a6a50'], rim: 'rgba(255,210,150,0.6)' }]
            },
            ...slotPx(b, pic)
          ),
          { name: '照片', ...pic, r: 3, stroke: '#ffffff', sw: 0.5 }
        ),
        line(b, { x1: 13, y1: 58, x2: 13, y2: 121, a: 'c', color: 'rgba(255,255,255,0.45)', sw: 0.3 }),
        ...items.flatMap(([time, what, ic], i) => {
          const y = 58 + i * 21
          return [
            ellipse(b, { name: `图标圈 ${i + 1}`, x: 9, y: y - 4, w: 8, a: 'c', fill: 'rgba(30,20,50,0.85)', stroke: '#ffd7a8', sw: 0.3 }),
            icon(b, ic, { name: `图标 ${i + 1}`, cx: 13, cy: y, a: 'c', size: 4.6, color: '#ffffff', sw: 0.35 }),
            text(b, time, { name: `时间 ${i + 1}`, x: 20, y: y - 2.6, a: 'c', pin: 'left', size: 3.2, font: 'mono', weight: 600, color: '#ffd21f' }),
            text(b, what, { name: `做什么 ${i + 1}`, x: 20, y: y + 2.6, a: 'c', pin: 'left', size: 3.8, weight: 800, color: '#ffffff' })
          ]
        }),
        text(b, '把时间还给自己', { name: '底部文字', x: 7, y: 140, a: 'b', pin: 'left', size: 3.8, fitW: 26, weight: 800, color: '#ffffff' })
      ]
    })
  }
}

// 04 星空露营：满版夜里的营地（星空、月亮、远山、发光的帐篷、篝火和围着火坐的人），顶上一串暖黄小灯，手写体白色大字 + 小字，底部三个半透明小胶囊
const camping: CoverPresetDef = {
  id: 'cv-p04',
  name: '周末去露营',
  style: '星空露营',
  tags: ['vlog', 'travel'],
  ref: 150,
  build: (b) => {
    const lights = lightsD(
      [
        [-2, 30],
        [14, 34],
        [30, 31],
        [46, 35],
        [62, 31],
        [78, 35],
        [94, 31],
        [104, 34]
      ],
      0.9
    )
    return makeSpec(b, {
      bg: '#0e1430',
      photo: scene(
        {
          sky: ['#080c26', '#141a44', '#2e2654', '#4a3450'],
          bokeh: { colors: ['#ffffff', '#fff2d0'], n: 90, seed: 3, r: [0.0012, 0.004], y: [0, 0.55], blur: 0.4, opacity: 0.9 },
          sun: { x: 0.84, y: 0.3, r: 0.03, color: '#fff6dc', halo: 'rgba(255,240,200,0.25)' },
          glow: [{ x: 0.36, y: 0.84, r: 0.32, color: 'rgba(255,150,60,0.4)' }],
          mountains: [
            { y: 0.68, amp: 0.16, color: '#1e2244', color2: '#2a2a4a', seed: 4, jag: 0.5, n: 6 },
            { y: 0.74, amp: 0.07, color: '#121630', color2: '#161a34', seed: 9, jag: 0.4, n: 7 }
          ],
          ground: { y: 0.74, top: '#16241e', bottom: '#0c1410' },
          things: [
            { kind: 'tent', ...spot(b, 72, 122, 44, { a: 'b' }), color: '#e8c890', color2: '#a88a5a', accent: '#ffd27a' },
            { kind: 'campfire', ...spot(b, 36, 128, 16, { a: 'b' }), color: '#ff7a1a', color2: '#5a3a20', accent: '#ffd24a' }
          ],
          figures: [{ kind: 'sitBack', ...spot(b, 20, 128, 24, { a: 'b' }), silhouette: '#121212', rim: 'rgba(255,170,90,0.6)' }]
        },
        ...boardPx(b)
      ),
      layers: [
        fullPath(b, lights.wire, { name: '灯串（线）', stroke: 'rgba(255,255,255,0.4)', sw: 0.15 }),
        fullPath(b, lights.bulbs, { name: '灯串（灯泡）', fill: '#ffd98a', shadow: 1.6, shadowColor: '#ffb040', sy: 0 }),
        text(b, '周末去露营', { name: '主标题', x: 50, y: 13.5, size: 13, fitW: 72, font: 'kuaile', weight: 400, color: '#ffffff', shadow: 2, shadowColor: 'rgba(255,170,80,0.7)', sy: 0 }),
        text(b, 'CAMPING VLOG · 星空 / 篝火 / 帐篷', { name: '副标题', x: 50, y: 25, size: 2.8, fitW: 52, weight: 700, color: '#ffd7a8' }),
        sticker(b, 'pk-travel-camping', { name: '贴纸（露营）', cx: 24, cy: 56, a: 'c', size: 20, rot: -6 }),
        ...chips(b, ['装备清单', '新手攻略', '人均 ¥300'], {
          x: 7,
          y: 140,
          a: 'b',
          size: 3.4,
          weight: 800,
          color: '#ffffff',
          bg: 'rgba(0,0,0,0.4)',
          pad: 1.2,
          r: 3,
          bgStroke: 'rgba(255,255,255,0.5)',
          bgSw: 0.15
        })
      ]
    })
  }
}

// 05 City Walk 打卡：米色纸底，西文大字 + 一行粗字，一张圆角街景照片（右下红色「已打卡 6/6」印章），下半一张手绘小地图（白色马路、红色虚线路线串起六个编号印章 + 地名），底部步数
const cityWalk: CoverPresetDef = {
  id: 'cv-p05',
  name: 'City Walk 一天打卡 6 个宝藏地',
  style: 'City Walk 打卡地图',
  tags: ['travel', 'vlog'],
  ref: 150,
  build: (b) => {
    const ink = '#1a1814'
    const red = '#e8262a'
    const pic: BoxOpt = { x: 6, y: 25, w: 88, h: 42, a: 'c' }
    const map = { x: 0, y: 74, w: 100, y2: 136, a: 'c' as const, vb: [100, 62] as [number, number] }
    const spots: Array<[number, number, string]> = [
      [14, 80, '老街'],
      [36, 92, '咖啡馆'],
      [62, 82, '书店'],
      [86, 96, '公园'],
      [64, 118, '美术馆'],
      [30, 124, '夜市']
    ]
    const roads = 'M0 10L100 18M0 40L100 34M22 0L30 62M64 0L58 62M86 0L92 62'
    return makeSpec(b, {
      bg: '#f4efe4',
      layers: [
        fullImage(grain(540, Math.round((540 * b.H) / 100), { alpha: 0.14, freq: 0.85, seed: 3 }), { name: '纸纹', blend: 'multiply' }),
        text(b, 'CITY WALK', { name: '主标题', x: 6, y: 10, pin: 'left', size: 8, fitW: 66, font: 'unbounded', weight: 800, color: ink }),
        text(b, '一天打卡 6 个宝藏地', { name: '副标题', x: 6, y: 18.5, pin: 'left', size: 5, fitW: 46, weight: 900, color: ink }),
        photo(
          b,
          scene(
            {
              sky: ['#9ccaf0', '#cfe4f4', '#f2ead8'],
              skyline: [
                { y: 0.8, h: 0.6, color: '#d8b48a', seed: 5, x: [-0.02, 0.4] },
                { y: 0.8, h: 0.5, color: '#c89a70', seed: 9, x: [0.6, 1.02] }
              ],
              ground: { y: 0.8, top: '#bca88a', bottom: '#8a7a64' },
              road: { x: 0.5, w: 0.7, y: 0.8, w2: 0.05, color: '#a8987e', color2: '#c8b89c' },
              figures: [{ kind: 'stand', x: 0.52, y: 0.98, h: 0.42, tone: ['#3a3430', '#d8c8b0'] }]
            },
            ...slotPx(b, pic)
          ),
          { name: '街景照片', ...pic, r: 3 }
        ),
        ellipse(b, { name: '印章圈', x: 72, y: 54, w: 22, a: 'c', rot: -12, stroke: red, sw: 0.5, fill: 'rgba(255,255,255,0.75)' }),
        ellipse(b, { name: '印章内圈', x: 74, y: 56, w: 18, a: 'c', rot: -12, stroke: red, sw: 0.2 }),
        text(b, '已打卡', { name: '印章字', x: 83, y: 62.5, a: 'c', size: 3.6, weight: 900, color: red, rot: -12 }),
        text(b, '6/6', { name: '印章数字', x: 83, y: 67.5, a: 'c', size: 4.2, font: 'anton', weight: 400, color: red, rot: -12 }),
        path(b, roads, { name: '马路（边）', ...map, stroke: '#e2d8c4', sw: 2.8, locked: true }),
        path(b, roads, { name: '马路', ...map, stroke: '#ffffff', sw: 2.2, locked: true }),
        // 路线连着打卡点：出横屏时不铺满到边上，跟着打卡点一起缩在中间（马路照样铺满）
        path(b, dottedD(spots.map(([x, y]) => [x, y - 74] as [number, number]), 1.8, 0.35), { name: '路线', ...map, keep: true, fill: red, locked: true }),
        ...spots.flatMap(([x, y, name], i) => [
          ellipse(b, { name: `打卡点 ${i + 1}`, x: x - 4, y: y - 4, w: 8, a: 'c', fill: '#ffffff', stroke: red, sw: 0.4 }),
          text(b, String(i + 1), { name: `编号 ${i + 1}`, x, y, a: 'c', size: 3.8, weight: 900, color: red }),
          text(b, name, { name: `地名 ${i + 1}`, x, y: y + 7, a: 'c', size: 2.8, weight: 900, color: ink })
        ]),
        text(b, '步数 23,816  ·  全程 9.6 km', { name: '步数', x: 50, y: 143, a: 'b', size: 2.8, fitW: 40, font: 'mono', weight: 600, color: '#5a5040' })
      ]
    })
  }
}

// 06 海岛度假：满版热带海边（大太阳、白云、碧蓝海水、沙滩、两边椰子树），一行超大的空心西文压在抠图人像后面，顶上白色粗字 + 西文，「度假模式」贴纸，底部三个白色小胶囊
const islandTrip: CoverPresetDef = {
  id: 'cv-p06',
  name: '海岛 5 日游',
  style: '海岛度假',
  tags: ['travel', 'warm'],
  ref: 150,
  build: (b) => {
    const person: BoxOpt = { x: 22, y: 46, w: 56, y2: 150, a: 'c', a2: 'b' }
    return makeSpec(b, {
      bg: '#3ab0e8',
      photo: scene(
        {
          sky: ['#2aa4e4', '#6ccaf0', '#c4eaf6'],
          sun: { x: 0.2, y: 0.3, r: 0.045, color: '#fffbe8', halo: 'rgba(255,250,220,0.5)' },
          clouds: { color: '#ffffff', y: 0.36, n: 8, seed: 6, opacity: 0.75 },
          water: { y: 0.56, top: '#18c4d4', bottom: '#0a88b0', shine: 'rgba(255,255,240,0.6)', sunX: 0.2 },
          ground: { y: 0.8, top: '#f6e2b4', bottom: '#e6c486' },
          things: [
            { kind: 'palm', ...spot(b, 8, 132, 96, { a: 'b' }), color: '#2a9a4a', color2: '#8a6a44', accent: '#6a4a2a' },
            { kind: 'palm', ...spot(b, 98, 126, 70, { a: 'b' }), color: '#3aaa5a', color2: '#9a7a50', accent: '#6a4a2a' }
          ]
        },
        ...boardPx(b)
      ),
      layers: [
        text(b, 'SUMMER', { name: '空心西文', x: 50, y: 66, a: 'c', size: 40, fitW: 94, font: 'anton', weight: 400, color: 'rgba(255,255,255,0.18)', stroke: '#ffffff', sw: 0.45 }),
        photo(
          b,
          scene({ sky: [], figures: [{ kind: 'stand', x: 0.5, y: 1.0, h: 0.96, tone: ['#5a3a2a', '#ff7a5a'], rim: 'rgba(255,255,255,0.7)' }] }, ...slotPx(b, person)),
          { name: '人像（抠图 PNG 效果最好）', ...person, fit: 'contain' }
        ),
        text(b, '海岛 5 日游', { name: '主标题', x: 50, y: 17, size: 12, fitW: 64, font: 'douyin', weight: 700, color: '#ffffff', shadow: 1.8, shadowColor: 'rgba(0,90,160,0.6)' }),
        text(b, 'ISLAND VACATION · 2026', { name: '西文小字', x: 50, y: 26.5, size: 2.8, fitW: 44, ls: 0.3, font: 'unbounded', weight: 800, color: '#ffffff', shadow: 1, shadowColor: 'rgba(0,90,160,0.6)' }),
        sticker(b, 'pk-travel-holidaymode', { name: '贴纸（度假模式）', cx: 78, cy: 42, a: 'c', size: 18, rot: 8 }),
        ...chips(b, ['人均 ¥4000', '5 天 4 晚', '拍照机位'], {
          x: 9,
          y: 141,
          a: 'b',
          size: 3.4,
          weight: 900,
          color: '#0a6a90',
          bg: 'rgba(255,255,255,0.9)',
          pad: 1.2,
          r: 3
        })
      ]
    })
  }
}

// 07 猫咪日常：奶黄底撒着淡淡的爪印，顶上手写体大字 + 小字，正中一张白边圆形照片（窝在家里的猫）+ 一圈虚线，猫旁边一个白色「喵？」气泡，「今日份快乐」贴纸，底部深色小牌子 + 一行小字
const catDaily: CoverPresetDef = {
  id: 'cv-p07',
  name: '我家主子的一天',
  style: '猫咪日常',
  tags: ['daily', 'warm'],
  ref: 150,
  build: (b) => {
    const brown = '#5a3a1a'
    const circle: BoxOpt = { x: 14, y: 32, w: 72, a: 'c' }
    const paws: Array<[number, number, number, number]> = [
      [10, 34, 6, -20],
      [90, 30, 5, 25],
      [8, 104, 5, 10],
      [92, 110, 6, -30],
      [20, 124, 4, 40],
      [84, 128, 4, -10]
    ]
    return makeSpec(b, {
      bg: '#ffe7a8',
      layers: [
        ...paws.map(([cx, cy, size, rot], i) => icon(b, 'paw', { name: `爪印 ${i + 1}`, cx, cy, a: 'c', size, rot, color: 'rgba(230,170,70,0.45)' })),
        text(b, '我家主子的一天', { name: '主标题', x: 50, y: 13, size: 9, fitW: 78, font: 'kuaile', weight: 400, color: brown }),
        text(b, '喵星人观察日记 · Day 01', { name: '副标题', x: 50, y: 21.5, size: 3.4, fitW: 40, weight: 700, color: '#8a5a2a' }),
        ellipse(b, { name: '虚线圈', x: 11, y: 29, w: 78, a: 'c', stroke: 'rgba(242,180,64,0.9)', sw: 0.3 }),
        photo(
          b,
          scene(
            {
              sky: ['#f6e2c4', '#ecd0a4', '#d8b080'],
              glow: [{ x: 0.3, y: 0.3, r: 0.5, color: 'rgba(255,250,236,0.85)' }],
              ground: { y: 0.76, top: '#c8a070', bottom: '#a07a4a' },
              things: [{ kind: 'cat', x: 0.5, y: 0.94, h: 0.66, color: '#eaa250', color2: '#b8742a', accent: '#2a1a0a' }]
            },
            ...slotPx(b, circle)
          ),
          { name: '猫咪照片（圆形）', ...circle, circle: true, stroke: '#ffffff', sw: 1.6, shadow: 1.4 }
        ),
        text(b, '喵？', { name: '气泡', x: 82, y: 40, a: 'c', size: 6, fitW: 9, font: 'kuaile', weight: 400, color: brown, bg: '#ffffff', pad: 1.6, r: 3, bgStroke: brown, bgSw: 0.3 }),
        sticker(b, 'pk-vlog-joy', { name: '贴纸（今日份快乐）', cx: 18, cy: 106, a: 'c', size: 18, rot: -8 }),
        text(b, '铲屎官必看', { name: '深色牌子', x: 50, y: 125, a: 'b', size: 4.4, fitW: 22, weight: 900, color: '#ffe7a8', bg: brown, pad: 1.4, r: 3 }),
        text(b, '每天睡 16 小时的快乐，你想象不到', { name: '底部文字', x: 50, y: 137, a: 'b', size: 3, fitW: 52, weight: 700, color: '#8a5a2a' })
      ]
    })
  }
}

// 08 健身打卡：满版暗色健身房（顶上一道道绿色霓虹灯管、右边抠图人像描绿边），左上荧光绿西文超粗大字 + 白字，三块数据卡（消耗 / 时长 / 深蹲），完成度圆环，底部一行白字
const legDay: CoverPresetDef = {
  id: 'cv-p08',
  name: 'LEG DAY 练腿日',
  style: '健身打卡',
  tags: ['daily', 'fire'],
  ref: 150,
  build: (b) => {
    const green = '#7affa0'
    const stats = [
      { k: '消耗', v: '520 kcal' },
      { k: '时长', v: '75 min' },
      { k: '深蹲', v: '5 × 8' }
    ]
    const ring: BoxOpt = { x: 8, y: 96, w: 24, a: 'c' }
    return makeSpec(b, {
      bg: '#0c0e10',
      photo: scene(
        {
          sky: ['#0c0e10', '#14181c', '#0a0c0e'],
          glow: [{ x: 0.5, y: 0.1, r: 0.45, color: 'rgba(80,255,140,0.22)' }],
          streaks: { n: 6, seed: 3, colors: ['#7affa0'], angle: 0, len: [0.3, 0.6], w: [0.004, 0.006], x: [-0.1, 0.8], y: [0.04, 0.16], glow: 6 },
          ground: { y: 0.86, top: '#1a1e1c', bottom: '#0a0c0b' },
          figures: [{ kind: 'bustMale', ...spot(b, 64, 150, 94, { a: 'b' }), tone: ['#3a3e3a', '#0a0c0a'], rim: 'rgba(120,255,160,0.6)' }],
          vignette: 0.5
        },
        ...boardPx(b)
      ),
      layers: [
        text(b, 'LEG DAY', { name: '西文大字', x: 6, y: 21, pin: 'left', size: 26, fitW: 62, font: 'anton', weight: 400, color: green, shadow: 2, shadowColor: '#20ff80', sy: 0 }),
        text(b, '练腿日 · 第 30 天', { name: '主标题', x: 6, y: 35, pin: 'left', size: 6, fitW: 46, weight: 900, color: '#ffffff' }),
        ...stats.flatMap((s, i) => {
          const y = 44 + i * 15
          return [
            rect(b, { name: `数据卡 ${i + 1}`, x: 6, y, w: 34, h: 12.5, a: 'c', r: 1.4, fill: 'rgba(255,255,255,0.07)', stroke: 'rgba(122,255,160,0.5)', sw: 0.2 }),
            text(b, s.k, { name: `数据名 ${i + 1}`, x: 9, y: y + 3.6, a: 'c', pin: 'left', size: 2.6, weight: 700, color: '#a8b0aa' }),
            text(b, s.v, { name: `数据 ${i + 1}`, x: 9, y: y + 8.6, a: 'c', pin: 'left', size: 5.4, font: 'anton', weight: 400, color: green })
          ]
        }),
        ellipse(b, { name: '圆环底', ...ring, stroke: 'rgba(255,255,255,0.15)', sw: 1.3 }),
        path(b, 'M50 10A40 40 0 1 1 11.96 37.64', { name: '完成度', ...ring, vb: [100, 100], stroke: green, sw: 1.3, shadow: 1.2, shadowColor: '#20ff80', sy: 0, locked: true }),
        text(b, '80%', { name: '完成度数字', x: 20, y: 107, a: 'c', size: 5.4, font: 'anton', weight: 400, color: '#ffffff' }),
        text(b, '本月完成度', { name: '完成度说明', x: 20, y: 124, a: 'c', size: 2.6, weight: 700, color: '#a8b0aa' }),
        band(b, { y: 120, y2: 150, a: 'b', fill: 'rgba(10,12,14,0)', fill2: 'rgba(10,12,14,0.8)' }),
        text(b, '自律给我自由', { name: '底部文字', x: 6, y: 141, a: 'b', pin: 'left', size: 5, fitW: 30, weight: 900, color: '#ffffff' }),
        icon(b, 'dumbbell', { name: '哑铃', cx: 41, cy: 141, a: 'b', size: 5, color: green, sw: 0.6 })
      ]
    })
  }
}

export const SHEET16: CoverPresetDef[] = [workBadge, commuteLine, afterWork, camping, cityWalk, islandTrip, catDaily, legDay]
