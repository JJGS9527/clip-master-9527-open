/**
 * 封面预设 · 第八组（参考「排版参考1/封面」t0fcE：短剧 / 课程 / 美食封面 —— 上面四张近似方形的做成横版 16:9
 * （紫夜毛笔、黑金课程、家常菜、古风水墨），下面四张细长的做成竖版（悬疑大字、古风奇幻、燃系逆袭、赛博霓虹）。
 * 参考里的「supense」照正确的写（SUSPENSE）；「与你共共赴三生」照通顺的写（与你共赴三生）。
 */
import { scene } from './art'
import {
  band,
  boardPx,
  brush,
  candlesD,
  full,
  fullPath,
  icon,
  makeSpec,
  path,
  photo,
  rect,
  slotPx,
  spot,
  playCount,
  text,
  textEnd,
  type BoxOpt,
  type CoverPresetDef
} from './kit'

const WIDE = 56.25


// 01 紫夜毛笔（横版）：满版紫色夜空 + 城市灯火（右边仰望星空的侧脸），左边白色毛笔大字 + 黄色笔刷，白色粗字，紫色笔刷横幅两行，纸飞机，右下播放量
const whileYoung: CoverPresetDef = {
  id: 'cv-h01',
  name: '趁年轻',
  style: '紫夜毛笔',
  tags: ['fire', 'wide'],
  wide: true,
  build: (b) =>
    makeSpec(b, {
      bg: '#1c1038',
      photo: scene(
        {
          sky: ['#140b30', '#2a1658', '#4a2275', '#3a1a5a'],
          glow: [
            { x: 0.72, y: 0.35, r: 0.4, color: 'rgba(170,110,255,0.45)' },
            { x: 0.3, y: 0.95, r: 0.5, sy: 0.4, color: 'rgba(255,120,200,0.35)' }
          ],
          bokeh: [
            { colors: ['#ffffff', '#e6d8ff'], n: 70, seed: 3, r: [0.0015, 0.004], y: [0, 0.55], blur: 0.5, opacity: 0.85 },
            { colors: ['#ff8ad8', '#ffd27a', '#9a7aff', '#7ad8ff'], n: 60, seed: 5, r: [0.004, 0.014], y: [0.62, 1], blur: 3, opacity: 0.75 }
          ],
          skyline: { y: 1.02, h: 0.3, color: '#140a2a', seed: 9, lit: ['#ffcf7a', '#ff8ad8', '#c9b4ff'], litRate: 0.25 },
          figures: [{ kind: 'profile', flip: true, x: 0.75, y: 1.18, h: 1.02, tone: ['#4a3a6a', '#bfb0e0'], rim: 'rgba(220,190,255,0.75)' }]
        },
        ...boardPx(b)
      ),
      layers: [
        rect(b, { name: '左侧压暗', x: 0, y: 0, w: 62, h: WIDE, fill: 'rgba(20,10,48,0.6)', fill2: 'rgba(20,10,48,0)', angle: 90 }),
        icon(b, 'plane', { name: '纸飞机', cx: 15, cy: 6.5, size: 6, color: '#ffd21f', sw: 0.4, rot: -8 }),
        path(b, 'M0 6Q6 0 14 3T26 2', { name: '虚线轨迹', x: 1, y: 6, w: 11, h: 3, vb: [26, 6], stroke: 'rgba(255,210,31,0.7)', sw: 0.2, locked: true }),
        brush(b, { name: '黄色笔刷', x: 4, y: 24.5, w: 44, h: 3, rot: -3, fill: '#ffd21f', seed: 6, locked: true }),
        text(b, '趁年轻', {
          name: '主标题',
          x: 4,
          y: 16,
          pin: 'left',
          size: 15,
          fitW: 45,
          font: 'longcang',
          color: '#ffffff',
          stroke: '#ffffff',
          sw: 0.45,
          shadow: 1.5,
          shadowColor: 'rgba(30,0,60,0.7)'
        }),
        text(b, '去成为想成为的自己', { name: '副标题', x: 5, y: 31.5, pin: 'left', size: 4.3, fitW: 40, weight: 900, color: '#ffffff', shadow: 1 }),
        text(b, '人生没有白走的路\n每一步都算数', {
          name: '横幅',
          x: 5,
          y: 43,
          pin: 'left',
          size: 3.6,
          fitW: 29,
          weight: 900,
          color: '#ffffff',
          lh: 1.3,
          bg: '#7b3fd6',
          plate: 'brush',
          pad: 1.6,
          seed: 5,
          rot: -3
        }),
        ...playCount(b, '100万+次观看', { x: 66, y: 51.5, size: 3 })
      ]
    })
}

// 02 黑金课程（横版）：黑底，左上一片金色 K 线，右边一道金色斜条垫在半身人像后面，金色渐变超粗大字 + 金色小标题、金边小牌子，右下柱状图 + 点击量
const wealthClass: CoverPresetDef = {
  id: 'cv-h02',
  name: '财富思维课',
  style: '黑金课程',
  tags: ['lux', 'know', 'wide'],
  wide: true,
  build: (b) => {
    const g1 = '#ffe08a'
    const g2 = '#d19a2a'
    const person: BoxOpt = { x: 56, y: 1, w: 44, y2: WIDE }
    const k = candlesD(4, 22, [2, 2, 58, 24])
    return makeSpec(b, {
      bg: '#0b0a08',
      layers: [
        full(b, { name: '底色渐变', fill: '#16130e', fill2: '#050504', angle: 90 }),
        fullPath(b, k.wick, { name: 'K 线（影线）', stroke: 'rgba(214,170,90,0.35)', sw: 0.12 }),
        fullPath(b, k.up, { name: 'K 线（涨）', fill: 'rgba(214,170,90,0.4)' }),
        fullPath(b, k.down, { name: 'K 线（跌）', fill: 'rgba(214,170,90,0.18)' }),
        path(b, 'M24 0H48L24 56.25H0Z', { name: '金色斜条', x: 50, y: 0, w: 48, h: WIDE, vb: [48, 56.25], fill: '#f3c860', fill2: '#a8741c', angle: 120, locked: true }),
        path(b, 'M30 0H31.2L7.2 56.25H6Z', { name: '金线', x: 50, y: 0, w: 48, h: WIDE, vb: [48, 56.25], fill: 'rgba(243,200,96,0.7)', locked: true }),
        photo(
          b,
          scene({ sky: [], figures: [{ kind: 'bust', x: 0.56, y: 0.98, h: 0.9, tone: ['#2c2622', '#0c0b0a'], rim: 'rgba(255,220,150,0.5)' }] }, ...slotPx(b, person)),
          { name: '人像（抠图 PNG 效果最好）', ...person, fit: 'contain' }
        ),
        text(b, '财富思维课', { name: '主标题', x: 4, y: 20.5, pin: 'left', size: 10.5, fitW: 52, weight: 900, color: g1, color2: g2, shadow: 1.2, shadowColor: 'rgba(0,0,0,0.6)' }),
        text(b, '普通人逆袭的底层逻辑', { name: '副标题', x: 4.5, y: 31, pin: 'left', size: 4.2, fitW: 41, weight: 800, color: '#f0c860' }),
        text(b, '8节课 ｜ 拆解财富底层逻辑', {
          name: '小牌子',
          x: 4.5,
          y: 41,
          pin: 'left',
          size: 2.9,
          fitW: 31,
          weight: 800,
          color: '#f6e6c0',
          bg: 'rgba(0,0,0,0.55)',
          pad: 1.2,
          r: 0.8,
          bgStroke: '#d9ac52',
          bgSw: 0.18
        }),
        icon(b, 'bars', { name: '柱状图', cx: 77.5, cy: 49, size: 5.5, color: '#f3c860', color2: '#c98a1e' }),
        icon(b, 'trendUp', { name: '上涨箭头', cx: 77.5, cy: 45.6, size: 5, color: '#ffffff', sw: 0.35 }),
        text(b, '点击量\n500万+', { name: '点击量', x: 81.5, y: 48.5, pin: 'left', size: 3.3, weight: 900, color: g1, lh: 1.15, shadow: 1, shadowColor: 'rgba(0,0,0,0.7)' })
      ]
    })
  }
}

// 03 家常菜（横版）：右边一大碗红亮的菜（照片），左上白色毛笔大字黑描边、红色粗字白描边，红色笔刷小字，左下三张圆形小菜图 + 说明，右下竖排红色「收藏版」
const homeDish: CoverPresetDef = {
  id: 'cv-h03',
  name: '一口入魂',
  style: '家常菜大字',
  tags: ['fire', 'warm', 'wide'],
  wide: true,
  build: (b) => {
    const red = '#e3241b'
    const dish = (accent: string, color2: string): string =>
      scene(
        {
          sky: ['#3a2a1e', '#2a1c12'],
          things: [{ kind: 'plate', x: 0.5, y: 1.02, h: 1.02, color: '#f4f0ea', color2, accent }]
        },
        ...slotPx(b, { x: 0, y: 0, w: 11 })
      )
    const dishes = [
      { label: '30分钟搞定', accent: '#b5481c', c2: '#e8a03a' },
      { label: '新手可做', accent: '#d8b84a', c2: '#6a9a3a' },
      { label: '全家都爱吃', accent: '#c46a2a', c2: '#f0c060' }
    ]
    return makeSpec(b, {
      bg: '#1a120c',
      photo: scene(
        {
          sky: ['#2a1d14', '#1d140e', '#120c08'],
          glow: [{ x: 0.66, y: 0.42, r: 0.45, color: 'rgba(255,170,90,0.35)' }],
          things: [{ kind: 'bowl', x: 0.66, y: 1.12, h: 1.25, color: '#4a3a30', color2: '#1e1612', accent: '#9a2a10' }],
          vignette: 0.45
        },
        ...boardPx(b)
      ),
      layers: [
        rect(b, { name: '左侧压暗', x: 0, y: 0, w: 55, h: WIDE, fill: 'rgba(16,10,6,0.75)', fill2: 'rgba(16,10,6,0)', angle: 90 }),
        text(b, '一口入魂', {
          name: '主标题',
          x: 3,
          y: 11.5,
          pin: 'left',
          size: 12,
          fitW: 52,
          font: 'longcang',
          color: '#ffffff',
          stroke: '#ffffff',
          sw: 0.45,
          stroke2: '#1a0e08',
          sw2: 0.9,
          shadow: 1.2,
          shadowColor: 'rgba(0,0,0,0.6)'
        }),
        text(b, '地道家常菜', { name: '副标题', x: 4, y: 24.5, pin: 'left', size: 7, fitW: 34, weight: 900, color: red, stroke: '#ffffff', sw: 0.45, shadow: 1 }),
        text(b, '简单 · 快手 · 超下饭', { name: '红色笔刷', x: 4, y: 34, pin: 'left', size: 3.4, fitW: 29, weight: 900, color: '#ffffff', bg: '#c41a12', plate: 'brush', pad: 1.4, seed: 3, rot: -2 }),
        ...dishes.flatMap((d, i) => {
          const box: BoxOpt = { x: 3 + i * 13, y: 39, w: 11 }
          return [
            photo(b, dish(d.accent, d.c2), { name: `小菜 ${i + 1}（圆形）`, ...box, circle: true, stroke: '#f4e6cc', sw: 0.3 }),
            text(b, d.label, { name: `小菜说明 ${i + 1}`, x: 8.5 + i * 13, y: 52.8, size: 2.2, fitW: 11, weight: 700, color: '#f4ead8' })
          ]
        }),
        text(b, '收\n藏\n版', { name: '竖排牌子', x: 94.5, y: 46, size: 3, weight: 900, color: '#ffffff', lh: 1.1, bg: '#c41a12', pad: 1, r: 0.5, bgStroke: '#ffd27a', bgSw: 0.15 })
      ]
    })
  }
}

// 04 古风水墨（横版）：满版灰白水墨山（山间楼阁、右上红叶），右边古装人像，中间竖排黑色毛笔大字，左边竖排小字，红色笔刷横幅，右下播放量
const changAn: CoverPresetDef = {
  id: 'cv-h04',
  name: '长安旧事',
  style: '古风水墨',
  tags: ['story', 'wide'],
  wide: true,
  build: (b) => {
    const ink = '#141210'
    return makeSpec(b, {
      bg: '#d6d1c6',
      photo: scene(
        {
          sky: ['#e4e0d6', '#d6d1c6', '#c4beb2'],
          mountains: [
            { y: 0.62, amp: 0.4, color: '#a8a49c', color2: '#d0ccc2', seed: 4, jag: 0.6, n: 6, haze: 'rgba(230,226,218,0.8)' },
            { y: 0.86, amp: 0.36, color: '#6a6862', color2: '#bab6ac', seed: 9, jag: 0.65, n: 7, haze: 'rgba(225,222,214,0.85)' },
            { y: 1.04, amp: 0.3, color: '#3a3936', color2: '#8a877e', seed: 13, jag: 0.6, n: 6 }
          ],
          things: [{ kind: 'pavilion', x: 0.47, y: 0.62, h: 0.26, color: '#2a2826', color2: '#4a4440', accent: '#e8c58a' }],
          blossoms: { n: 26, seed: 6, x: [0.78, 1], y: [0, 0.32], r: [0.012, 0.022], colors: ['#c8261c', '#e0402a', '#a81c14'], core: '#7a1008', petals: 5, petalW: 0.45 },
          figures: [{ kind: 'profile', flip: true, x: 0.82, y: 1.2, h: 1.0, tone: ['#3a2a28', '#b82a20'], rim: 'rgba(255,240,230,0.7)' }],
          vignette: 0.25
        },
        ...boardPx(b)
      ),
      layers: [
        text(b, '长\n安\n旧\n事', {
          name: '主标题（竖排）',
          x: 31,
          y: 24,
          size: 10.5,
          font: 'longcang',
          color: ink,
          stroke: ink,
          sw: 0.35,
          lh: 1.02,
          shadow: 1.2,
          shadowColor: 'rgba(255,255,255,0.6)'
        }),
        text(b, '一\n桩\n悬\n案\n·\n一\n段\n隐\n秘', { name: '竖排小字', x: 20, y: 22, size: 3.3, font: 'serif', weight: 900, color: ink, lh: 1.08 }),
        text(b, '古风悬疑探案剧', { name: '红色笔刷', x: 30, y: 50.5, size: 3.8, fitW: 26, font: 'serif', weight: 900, color: '#ffffff', bg: '#b31c14', plate: 'brush', pad: 1.5, seed: 8 }),
        ...playCount(b, '1200万+次观看', { x: 71, y: 51.5, size: 3 })
      ]
    })
  }
}

// 05 悬疑大字（竖版）：满版暗调大特写（湿发遮脸），左上红色毛笔两行，下面白色毛笔超大「真相」+ 红色「只有一个」，红框斜着的小字，左下红色眼睛 + 悬疑
const theTruth: CoverPresetDef = {
  id: 'cv-h05',
  name: '别相信你看到的 真相只有一个',
  style: '悬疑毛笔',
  tags: ['dark'],
  ref: 150,
  build: (b) => {
    const red = '#e3262a'
    const brushText = { font: 'longcang', shadow: 1.6, shadowColor: 'rgba(0,0,0,0.75)' }
    return makeSpec(b, {
      bg: '#0b0a0c',
      photo: scene(
        {
          sky: ['#1a1a1e', '#141418', '#0a0a0c'],
          glow: [{ x: 0.5, y: 0.4, r: 0.5, color: 'rgba(140,140,160,0.25)' }],
          figures: [{ kind: 'bust', ...spot(b, 50, 58, 118, { k: 0.38, grow: true }), tone: ['#5e585c', '#141214'], rim: 'rgba(225,225,240,0.55)' }],
          rain: { n: 70, seed: 4, color: 'rgba(220,225,240,0.35)', angle: 100, len: [0.03, 0.08] },
          vignette: 0.55
        },
        ...boardPx(b)
      ),
      layers: [
        band(b, { y: 0, y2: 40, fill: 'rgba(6,6,8,0.7)', fill2: 'rgba(6,6,8,0)' }),
        band(b, { y: 76, y2: 150, a: 'b', fill: 'rgba(6,6,8,0)', fill2: 'rgba(6,6,8,0.85)' }),
        text(b, '别相信\n你看到的', { name: '小标题', x: 7, y: 16, pin: 'left', size: 9, fitW: 48, color: red, stroke: red, sw: 0.3, lh: 1.08, ...brushText }),
        text(b, '真相', { name: '主标题', x: 6, y: 90, a: 'b', pin: 'left', size: 30, fitW: 64, color: '#ffffff', stroke: '#ffffff', sw: 0.6, ...brushText }),
        text(b, '只有一个', { name: '主标题（第二行）', x: 94, y: 108.5, a: 'b', pin: 'right', size: 11, fitW: 52, color: red, stroke: red, sw: 0.4, ...brushText }),
        text(b, '反转不断  烧脑到底', {
          name: '红框小字',
          x: 50,
          y: 122,
          a: 'b',
          size: 5,
          fitW: 66,
          weight: 900,
          color: '#ffffff',
          bg: 'rgba(0,0,0,0.5)',
          pad: 1.8,
          r: 0.4,
          bgStroke: red,
          bgSw: 0.45,
          rot: -3
        }),
        icon(b, 'eye', { name: '眼睛', cx: 12, cy: 139, a: 'b', size: 8, color: red, sw: 0.7 }),
        text(b, 'SUSPENSE\n悬疑', { name: '角标', x: 18.5, y: 139, a: 'b', pin: 'left', size: 3.6, weight: 900, color: red, lh: 1.2 })
      ]
    })
  }
}

// 06 古风奇幻（竖版）：满版紫粉梦幻夜空（月光、浮在云上的楼阁、远山），白衣古装背影，左边竖排白色毛笔大字 + 三行小毛笔字，紫色笔刷横幅，底部爱心 + 一行字
const starDream: CoverPresetDef = {
  id: 'cv-h06',
  name: '星河长梦',
  style: '古风奇幻',
  tags: ['story', 'dark'],
  ref: 150,
  build: (b) =>
    makeSpec(b, {
      bg: '#3a2458',
      photo: scene(
        {
          sky: ['#2a1a4a', '#5a3478', '#a0609a', '#d890b0', '#6a4a8a'],
          glow: [
            { x: 0.72, y: 0.12, r: 0.3, color: 'rgba(255,240,250,0.85)' },
            { x: 0.6, y: 0.5, r: 0.6, color: 'rgba(255,190,230,0.35)' }
          ],
          clouds: { color: '#f6d6ec', y: 0.58, n: 12, seed: 5, opacity: 0.6, spread: 0.25 },
          bokeh: { colors: ['#ffffff', '#ffe6f6'], n: 60, seed: 3, r: [0.0015, 0.005], y: [0, 0.5], blur: 0.6, opacity: 0.85 },
          mountains: [{ y: 0.72, amp: 0.2, color: '#7a5a9a', color2: '#c48ab4', seed: 6, jag: 0.6, n: 6, haze: 'rgba(240,200,230,0.6)' }],
          things: [{ kind: 'pavilion', ...spot(b, 64, 72, 30, { grow: true }), color: '#3a2a50', color2: '#6a4a78', accent: '#ffd9a0' }],
          blossoms: { n: 30, seed: 7, x: [0, 1], y: [0.7, 1], r: [0.012, 0.025], colors: ['#ffd6ec', '#f6b4dc', '#ffffff'], core: '#e07ab4', blur: 1.5, opacity: 0.8 },
          figures: [{ kind: 'stand', ...spot(b, 62, 146, 64, { a: 'b' }), tone: ['#5a4a6a', '#f6eef6'], rim: 'rgba(255,240,255,0.85)' }]
        },
        ...boardPx(b)
      ),
      layers: [
        rect(b, { name: '左侧压暗', x: 0, y: 0, w: 40, y2: 150, a2: 'b', fill: 'rgba(40,20,70,0.45)', fill2: 'rgba(40,20,70,0)', angle: 90 }),
        text(b, '星\n河\n长\n梦', {
          name: '主标题（竖排）',
          x: 18,
          y: 42,
          size: 17,
          font: 'longcang',
          color: '#ffffff',
          stroke: '#ffffff',
          sw: 0.45,
          lh: 0.98,
          shadow: 2,
          shadowColor: 'rgba(80,20,120,0.8)'
        }),
        text(b, '与你\n共赴\n三生', {
          name: '小标题',
          x: 7,
          y: 98,
          a: 'c',
          pin: 'left',
          size: 7,
          font: 'longcang',
          color: '#ffffff',
          stroke: '#ffffff',
          sw: 0.2,
          lh: 1.1,
          shadow: 1.4,
          shadowColor: 'rgba(80,20,120,0.8)'
        }),
        text(b, '古风奇幻爱情', { name: '紫色笔刷', x: 7, y: 126, a: 'b', pin: 'left', size: 5.6, fitW: 36, weight: 900, color: '#ffffff', bg: '#7a3cc8', plate: 'brush', pad: 2, seed: 4, rot: -3 }),
        icon(b, 'heart', { name: '爱心', cx: 10, cy: 141, a: 'b', size: 5, color: '#ffffff' }),
        text(b, '治愈系必看', { name: '底部文字', x: 15, y: 141, a: 'b', pin: 'left', size: 5, fitW: 26, weight: 900, color: '#ffffff', shadow: 1 })
      ]
    })
}

// 07 燃系逆袭（竖版）：满版夜里的体育场（顶上一排射灯、光轨），下面黑 T 恤的男生，左上黄色小字、白色超粗两行大字、黄色粗字，金边斜牌子，底部一行字 + 皇冠
const noSlacking: CoverPresetDef = {
  id: 'cv-h07',
  name: '不服输 就别混日子',
  style: '燃系逆袭',
  tags: ['fire'],
  ref: 150,
  build: (b) => {
    const yellow = '#ffd21f'
    const tail = { x: 7, y: 139, size: 5.2, fitW: 34, weight: 900 }
    return makeSpec(b, {
      bg: '#0a0a10',
      photo: scene(
        {
          sky: ['#0c0c14', '#16161f', '#1e1e28', '#0e0e12'],
          glow: [
            { x: 0.12, y: 0.03, r: 0.12, color: 'rgba(255,250,235,0.9)' },
            { x: 0.5, y: 0.01, r: 0.1, color: 'rgba(255,250,235,0.85)' },
            { x: 0.88, y: 0.03, r: 0.12, color: 'rgba(255,250,235,0.9)' },
            { x: 0.5, y: 0.7, r: 0.6, color: 'rgba(255,190,90,0.18)' }
          ],
          streaks: { n: 20, seed: 5, colors: ['#ffd27a', '#ffffff'], angle: -28, len: [0.15, 0.4], w: [0.001, 0.004], y: [0.3, 1], glow: 3 },
          bokeh: { colors: ['#ffffff', '#ffe2a0'], n: 40, seed: 2, r: [0.003, 0.01], y: [0.05, 0.4], blur: 2, opacity: 0.8 },
          figures: [{ kind: 'bustMale', ...spot(b, 56, 150, 66, { a: 'b' }), tone: ['#2c2c30', '#0a0a0c'], rim: 'rgba(255,230,190,0.55)' }],
          vignette: 0.5
        },
        ...boardPx(b)
      ),
      layers: [
        text(b, '不服输', { name: '小标题', x: 7, y: 10, pin: 'left', size: 6, fitW: 20, weight: 900, color: yellow, shadow: 1 }),
        text(b, '就别\n混日子', { name: '主标题', x: 6.5, y: 41, pin: 'left', size: 21, fitW: 66, weight: 900, color: '#ffffff', lh: 1.12, shadow: 1.8, shadowColor: 'rgba(0,0,0,0.7)' }),
        text(b, '你也能逆风翻盘', { name: '副标题', x: 7, y: 70, pin: 'left', size: 10, fitW: 80, weight: 900, color: yellow, shadow: 1.4, shadowColor: 'rgba(0,0,0,0.7)' }),
        text(b, '自律 · 成长 · 执行力', {
          name: '金边牌子',
          x: 50,
          y: 117,
          a: 'b',
          size: 5.6,
          fitW: 60,
          weight: 900,
          color: '#ffe9a6',
          bg: 'rgba(10,10,10,0.75)',
          pad: 2,
          r: 0.6,
          bgStroke: '#d9a93a',
          bgSw: 0.4,
          rot: -4
        }),
        text(b, '100天改变自己', { name: '底部文字', ...tail, a: 'b', pin: 'left', color: '#ffffff', shadow: 1 }),
        icon(b, 'crown', { name: '皇冠', cx: textEnd('100天改变自己', { ...tail, pin: 'left', color: '#fff' }) + 4.5, cy: 138.6, a: 'b', size: 5.6, color: yellow, color2: '#e0a010' })
      ]
    })
  }
}

// 08 赛博霓虹（竖版）：满版霓虹夜城（楼上一格格亮窗、彩色光斑），右下侧脸，青色小字、青 / 粉两行霓虹大字，紫色霓虹边胶囊，底部绿色小字 + 播放量
const cyberAwake: CoverPresetDef = {
  id: 'cv-h08',
  name: '赛博觉醒',
  style: '赛博霓虹',
  tags: ['dark', 'know'],
  ref: 150,
  build: (b) => {
    const neon = (color: string, glow: string) => ({ color, stroke: glow, sw: 0.7, shadow: 3.2, shadowColor: glow, sy: 0, weight: 900 })
    return makeSpec(b, {
      bg: '#08061a',
      photo: scene(
        {
          sky: ['#08061a', '#160a3a', '#2a0c4a', '#100820'],
          glow: [
            { x: 0.2, y: 0.55, r: 0.45, color: 'rgba(0,200,255,0.3)' },
            { x: 0.85, y: 0.45, r: 0.45, color: 'rgba(255,40,200,0.32)' }
          ],
          skyline: [
            { y: 0.8, h: 0.5, color: '#120c2c', seed: 4, lit: ['#3ae0ff', '#ff4fd8', '#b07aff'], litRate: 0.15 },
            { y: 0.92, h: 0.62, color: '#0a0718', seed: 9, x: [-0.02, 0.45], lit: ['#3ae0ff', '#ff4fd8'], litRate: 0.12 }
          ],
          bokeh: { colors: ['#3ae0ff', '#ff4fd8', '#b07aff', '#5dffb0'], n: 50, seed: 6, r: [0.004, 0.016], y: [0.3, 1], blur: 4, opacity: 0.7 },
          rain: { n: 50, seed: 3, color: 'rgba(160,220,255,0.3)', angle: 98, len: [0.02, 0.05] },
          figures: [{ kind: 'profile', flip: true, ...spot(b, 64, 150, 62, { a: 'b' }), tone: ['#2a2040', '#0a0818'], rim: 'rgba(80,220,255,0.85)' }]
        },
        ...boardPx(b)
      ),
      layers: [
        text(b, '未来已来', { name: '小标题', x: 8, y: 9, pin: 'left', size: 5, fitW: 21, weight: 900, color: '#7ff0ff', shadow: 2, shadowColor: '#00c8ff', sy: 0 }),
        text(b, '赛博', { name: '主标题', x: 50, y: 28, size: 22, fitW: 60, ...neon('#e6fbff', '#22b8ff') }),
        text(b, '觉醒', { name: '主标题（第二行）', x: 50, y: 52, size: 22, fitW: 60, ...neon('#ffe6f8', '#ff2ab8') }),
        text(b, 'AI时代生存指南', {
          name: '霓虹胶囊',
          x: 50,
          y: 69,
          size: 5.4,
          fitW: 56,
          weight: 900,
          color: '#ffffff',
          bg: 'rgba(30,6,60,0.7)',
          pad: 2,
          r: 2,
          bgStroke: '#c06aff',
          bgSw: 0.5,
          shadow: 1.6,
          shadowColor: '#b040ff',
          rot: -3
        }),
        text(b, '科技 · 未来 · 新机遇', { name: '底部文字', x: 50, y: 128, a: 'b', size: 5.4, fitW: 62, weight: 900, color: '#5dffb0', shadow: 1.6, shadowColor: 'rgba(0,255,160,0.6)', sy: 0 }),
        ...playCount(b, '80万+次观看', { x: 31, y: 141, size: 5, a: 'b' })
      ]
    })
  }
}

export const SHEET8: CoverPresetDef[] = [whileYoung, wealthClass, homeDish, changAn, theTruth, starDream, noSlacking, cyberAwake]
