/**
 * 封面预设 · 横版 16:9 十款（没有参考图，新设计，和前面几组的题材 / 版式都不重样）：
 * 测评打分、红蓝擂台、突发新闻、双人播客、电脑教程、探店地图、自驾路线、复古录像带、宽银幕电影、涨势图表。
 * 横版只出 16:9，版面宽 100、高 56.25 单位。
 */
import { grain, scene, svgUrl } from './art'
import {
  boardPx,
  burstD,
  dottedD,
  ellipse,
  full,
  fullImage,
  fullPath,
  gridLinesD,
  icon,
  makeSpec,
  path,
  photo,
  rect,
  slotPx,
  spread,
  streaksD,
  text,
  textEnd,
  waveBarsD,
  type Board,
  type BoxOpt,
  type CoverPresetDef,
  type TextOpt
} from './kit'
import type { CoverSpecLayer } from '../coverDraw'

const WIDE = 56.25

/** 实心的定位针（地图上的落点）：尖在 (x, y)，高 h */
const PIN = 'M10 0C4.5 0 0 4.5 0 10C0 17 10 26 10 26C10 26 20 17 20 10C20 4.5 15.5 0 10 0Z'
function mapPin(b: Board, x: number, y: number, h: number, color: string, name = '定位针'): CoverSpecLayer[] {
  const w = (h * 20) / 26
  return [
    path(b, PIN, { name, x: x - w / 2, y: y - h, w, h, vb: [20, 26], fill: color, shadow: 0.6, shadowColor: 'rgba(0,0,0,0.3)', locked: true }),
    ellipse(b, { name: `${name}（圆心）`, x: x - w * 0.2, y: y - h + w * 0.3, w: w * 0.4, fill: '#ffffff' })
  ]
}

/** 一排星星评分：n 颗满的，其余空心 */
function stars(b: Board, o: { x: number; y: number; size: number; gap: number; n: number; color: string }): CoverSpecLayer[] {
  return [0, 1, 2, 3, 4].map((i) =>
    icon(b, i < o.n ? 'star' : 'starLine', { name: `星星 ${i + 1}`, cx: o.x + i * o.gap, cy: o.y, size: o.size, color: o.color, sw: o.size * 0.08 })
  )
}

/** 一行里接连排开的几个小胶囊：从 x 起往右排 */
function chips(b: Board, items: string[], o: Omit<TextOpt, 'x' | 'pin'> & { x: number; gap?: number }): CoverSpecLayer[] {
  let x = o.x
  return items.map((t, i) => {
    const opt: TextOpt = { ...o, name: `小胶囊 ${i + 1}`, x, pin: 'left' }
    x = textEnd(t, opt) + (o.pad ?? 2) + (o.gap ?? 1.2)
    return text(b, t, opt)
  })
}

/** 电脑屏幕上的示意界面（屏幕截图格的占位）：窗口栏、侧栏、几块卡片和几行字 */
function uiMock(W: number, H: number): string {
  const u = W / 100
  const rows = [0, 1, 2, 3]
    .map((i) => `<rect x="${24 * u}" y="${(62 + i * 7) * u * (H / W) * 1.6}" width="${(40 + (i % 2) * 18) * u}" height="${1.6 * u}" rx="${0.8 * u}" fill="#c9d0dc"/>`)
    .join('')
  return svgUrl(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">` +
    `<rect width="${W}" height="${H}" fill="#f6f8fb"/>` +
    `<rect width="${W}" height="${7 * u}" fill="#e8ecf2"/>` +
    ['#ff5f57', '#febc2e', '#28c840'].map((c, i) => `<circle cx="${(4 + i * 3.4) * u}" cy="${3.5 * u}" r="${1.1 * u}" fill="${c}"/>`).join('') +
    `<rect y="${7 * u}" width="${18 * u}" height="${H - 7 * u}" fill="#eef1f6"/>` +
    [0, 1, 2, 3, 4].map((i) => `<rect x="${3 * u}" y="${(12 + i * 6) * u}" width="${12 * u}" height="${2 * u}" rx="${1 * u}" fill="#cfd6e2"/>`).join('') +
    `<rect x="${24 * u}" y="${12 * u}" width="${34 * u}" height="${22 * u}" rx="${2 * u}" fill="#2a6aff"/>` +
    `<rect x="${62 * u}" y="${12 * u}" width="${32 * u}" height="${22 * u}" rx="${2 * u}" fill="#ffd21f"/>` +
    `<rect x="${28 * u}" y="${18 * u}" width="${18 * u}" height="${3 * u}" rx="${1.5 * u}" fill="#ffffff"/>` +
    `<rect x="${28 * u}" y="${24 * u}" width="${24 * u}" height="${2 * u}" rx="${1 * u}" fill="#9fc0ff"/>` +
    rows +
    `</svg>`
  )
}

// 01 测评打分：深色底 + 顶光，中间一台手机（抠图产品图）、右边抠图测评人，左边黄色小胶囊、白色粗字大标题、小字，评分卡（大号分数、星星、三条分项）
const reviewScore: CoverPresetDef = {
  id: 'cv-o01',
  name: '值不值得买？',
  style: '测评打分',
  tags: ['know', 'wide'],
  wide: true,
  build: (b) => {
    const product: BoxOpt = { x: 41, y: 5, w: 28, h: 46 }
    const person: BoxOpt = { x: 66, y: 6, w: 34, y2: WIDE }
    const bars = [
      { k: '外观', v: 0.92, c: '#ffd21f' },
      { k: '性能', v: 0.86, c: '#5ac8ff' },
      { k: '续航', v: 0.68, c: '#ff7a5a' }
    ]
    return makeSpec(b, {
      bg: '#0d1016',
      layers: [
        full(b, { name: '底色渐变', fill: '#1c2232', fill2: '#07090d', radial: true }),
        ellipse(b, { name: '顶光', x: 34, y: -16, w: 42, h: 64, fill: 'rgba(255,255,255,0.16)', fill2: 'rgba(255,255,255,0)', radial: true }),
        ellipse(b, { name: '产品投影', x: 44, y: 48.5, w: 22, h: 3.4, fill: 'rgba(0,0,0,0.75)', fill2: 'rgba(0,0,0,0)', radial: true }),
        photo(
          b,
          scene({ sky: [], things: [{ kind: 'phone', x: 0.5, y: 0.99, h: 0.98, color: '#d4d8e0', color2: '#8a909a', accent: '#3a3e46' }] }, ...slotPx(b, product)),
          { name: '产品图（抠图 PNG 效果最好）', ...product, fit: 'contain' }
        ),
        photo(
          b,
          scene({ sky: [], figures: [{ kind: 'bustMale', x: 0.55, y: 1.0, h: 0.96, tone: ['#3a3e48', '#0c0e12'], rim: 'rgba(160,200,255,0.55)' }] }, ...slotPx(b, person)),
          { name: '人像（抠图 PNG 效果最好）', ...person, fit: 'contain' }
        ),
        text(b, '深度体验 30 天', { name: '黄色胶囊', x: 5, y: 7.5, pin: 'left', size: 2.6, fitW: 15, weight: 900, color: '#141414', bg: '#ffd21f', pad: 0.9, r: 0.4 }),
        text(b, '值不值得买？', { name: '主标题', x: 5, y: 16.5, pin: 'left', size: 8.5, fitW: 36, font: 'douyin', weight: 700, color: '#ffffff', shadow: 1.2, shadowColor: 'rgba(0,0,0,0.6)' }),
        text(b, '真实使用后的 5 个结论', { name: '副标题', x: 5, y: 24.5, pin: 'left', size: 2.8, fitW: 26, weight: 700, color: '#c8ccd8' }),
        rect(b, { name: '评分卡', x: 5, y: 29.5, w: 35, h: 21.5, r: 1.2, fill: 'rgba(255,255,255,0.06)', stroke: 'rgba(255,255,255,0.18)', sw: 0.12 }),
        text(b, '综合评分', { name: '评分（标签）', x: 8, y: 33.5, pin: 'left', size: 2.2, weight: 700, color: '#a8b0c0' }),
        text(b, '8.6', { name: '分数', x: 8, y: 41.5, pin: 'left', size: 8.5, font: 'anton', weight: 400, color: '#ffd21f' }),
        ...stars(b, { x: 9.2, y: 47.6, size: 2.2, gap: 2.6, n: 4, color: '#ffd21f' }),
        ...bars.flatMap((bar, i) => {
          const y = 35 + i * 5
          return [
            text(b, bar.k, { name: `分项 ${i + 1}`, x: 23, y, pin: 'left', size: 2, weight: 700, color: '#d8dce6' }),
            rect(b, { name: `分项条底 ${i + 1}`, x: 27.6, y: y - 0.55, w: 10, h: 1.1, r: 0.55, fill: 'rgba(255,255,255,0.14)' }),
            rect(b, { name: `分项条 ${i + 1}`, x: 27.6, y: y - 0.55, w: 10 * bar.v, h: 1.1, r: 0.55, fill: bar.c })
          ]
        })
      ]
    })
  }
}

// 02 红蓝擂台：左红右蓝斜着劈开（白色发光分界线、淡淡的放射线），两边抠图描白边，正中金色「VS」+ 两道闪电，两个黑底小牌子，底部黑底金边大字
const versus: CoverPresetDef = {
  id: 'cv-o02',
  name: '到底选哪个？',
  style: '红蓝擂台',
  tags: ['vs', 'fire', 'wide'],
  wide: true,
  build: (b) => {
    const left: BoxOpt = { x: 2, y: 7, w: 40, y2: WIDE }
    const right: BoxOpt = { x: 58, y: 7, w: 40, y2: WIDE }
    const tag = { y: 6.5, size: 3.4, fitW: 11, weight: 900, color: '#ffffff', bg: 'rgba(0,0,0,0.55)', pad: 1, r: 0.5 }
    return makeSpec(b, {
      bg: '#101010',
      layers: [
        path(b, 'M0 0H56L44 56.25H0Z', { name: '红方', x: 0, y: 0, w: 100, h: WIDE, vb: [100, 56.25], fill: '#ee2a2e', fill2: '#8a0a10', angle: 90, locked: true }),
        path(b, 'M56 0H100V56.25H44Z', { name: '蓝方', x: 0, y: 0, w: 100, h: WIDE, vb: [100, 56.25], fill: '#0a2a80', fill2: '#1a5ad8', angle: 90, locked: true }),
        fullPath(b, burstD(5, 50, 28, 40, 6, 70), { name: '放射线', fill: 'rgba(255,255,255,0.08)' }),
        path(b, 'M56 0L44 56.25', { name: '分界线', x: 0, y: 0, w: 100, h: WIDE, vb: [100, 56.25], stroke: '#ffffff', sw: 0.5, shadow: 2, shadowColor: '#ffffff', sy: 0, locked: true }),
        photo(
          b,
          scene({ sky: [], figures: [{ kind: 'bustMale', x: 0.5, y: 1.0, h: 0.95, tone: ['#4a2a2a', '#1a0a0a'], rim: 'rgba(255,200,190,0.5)' }] }, ...slotPx(b, left)),
          { name: '左边（换图后点「抠图」）', ...left, fit: 'contain', edge: '#ffffff', ew: 0.7 }
        ),
        photo(
          b,
          scene({ sky: [], figures: [{ kind: 'bust', x: 0.5, y: 1.0, h: 0.95, tone: ['#2a2a4a', '#0a0a1a'], rim: 'rgba(190,210,255,0.5)' }] }, ...slotPx(b, right)),
          { name: '右边（换图后点「抠图」）', ...right, fit: 'contain', edge: '#ffffff', ew: 0.7 }
        ),
        icon(b, 'zap', { name: '闪电', cx: 41, cy: 16, size: 9, color: '#ffd84a', rot: -10, shadow: 1.4, shadowColor: '#ffb020', sy: 0 }),
        icon(b, 'zap', { name: '闪电', cx: 59, cy: 33, size: 8, color: '#ffd84a', rot: 170, shadow: 1.4, shadowColor: '#ffb020', sy: 0 }),
        text(b, 'VS', { name: 'VS', x: 50, y: 26, size: 18, fitW: 19, font: 'anton', weight: 400, color: '#ffffff', color2: '#ffd84a', stroke: '#141414', sw: 0.6, shadow: 2.2, shadowColor: '#ffb020', sy: 0 }),
        text(b, '方案 A', { name: '左牌子', x: 20, ...tag }),
        text(b, '方案 B', { name: '右牌子', x: 80, ...tag }),
        rect(b, { name: '标题底', x: 20, y: 44, w: 60, h: 9.5, r: 1, fill: '#141414', stroke: '#ffd84a', sw: 0.25 }),
        text(b, '到底选哪个？', { name: '主标题', x: 50, y: 48.75, size: 6, fitW: 42, weight: 900, color: '#ffffff' })
      ]
    })
  }
}

// 03 突发新闻：深蓝演播室（发光的经纬地球、几道光），右边抠图主播，左上红色 LIVE + 白色大字，右上时间，底部红色「突发」+ 白色标题条 + 深蓝滚动字幕条
const breaking: CoverPresetDef = {
  id: 'cv-o03',
  name: '刚刚，变天了？',
  style: '突发新闻',
  tags: ['know', 'wide'],
  wide: true,
  build: (b) => {
    const person: BoxOpt = { x: 52, y: 4, w: 40, h: 33 }
    return makeSpec(b, {
      bg: '#06163a',
      layers: [
        full(b, { name: '底色渐变', fill: '#123478', fill2: '#040c24', angle: 90 }),
        icon(b, 'globe', { name: '地球', cx: 70, cy: 20, size: 46, color: 'rgba(110,180,255,0.4)', sw: 0.22, shadow: 1.4, shadowColor: '#3a8aff', sy: 0 }),
        fullPath(b, streaksD(4, 10, [0, 0, 100, 36], -12, [20, 40]), { name: '光', stroke: 'rgba(130,190,255,0.3)', sw: 0.15 }),
        photo(
          b,
          scene({ sky: [], figures: [{ kind: 'bust', x: 0.5, y: 1.04, h: 0.98, tone: ['#3a3e50', '#0e1428'], rim: 'rgba(150,200,255,0.6)' }] }, ...slotPx(b, person)),
          { name: '主播（抠图 PNG 效果最好）', ...person, fit: 'contain' }
        ),
        text(b, '● LIVE', { name: '直播角标', x: 5, y: 5.6, pin: 'left', size: 2.4, fitW: 8, weight: 900, color: '#ffffff', bg: '#e8262a', pad: 0.8, r: 0.3 }),
        text(b, '新闻 · 19:30', { name: '时间', x: 95, y: 5.6, pin: 'right', size: 2.4, fitW: 13, weight: 800, color: '#e8f0ff' }),
        text(b, '刚刚，\n变天了？', { name: '主标题', x: 5, y: 20.5, pin: 'left', size: 8.4, fitW: 34, weight: 900, color: '#ffffff', lh: 1.15, shadow: 1.6, shadowColor: 'rgba(40,120,255,0.7)', sy: 0 }),
        rect(b, { name: '突发底', x: 4, y: 37, w: 14, h: 8, fill: '#e8262a', locked: true }),
        text(b, '突发', { name: '突发', x: 11, y: 41, size: 4.8, fitW: 9.6, weight: 900, color: '#ffffff' }),
        rect(b, { name: '标题条', x: 18, y: 37, w: 78, h: 8, fill: '#ffffff', locked: true }),
        text(b, '重磅！这个行业迎来大变局', { name: '标题条文字', x: 21, y: 41, pin: 'left', size: 4.6, fitW: 60, weight: 900, color: '#0a1a3a' }),
        rect(b, { name: '滚动字幕条', x: 4, y: 45, w: 92, h: 5, fill: '#0a1a3a', locked: true }),
        text(b, 'BREAKING · 最新消息 · 持续更新中 · 关注我们获取第一手资讯', { name: '滚动字幕', x: 6, y: 47.5, pin: 'left', size: 2.2, fitW: 82, weight: 700, color: '#e8f0ff' })
      ]
    })
  }
}

// 04 双人播客：暖黑底 + 中心暖光，左右两张圆形人像（金色细圈），中间一排金色音频波形和话筒，顶上金色期数胶囊 + 西文小字，人像下面署名，底部白色宋体大字
const podcast: CoverPresetDef = {
  id: 'cv-o04',
  name: '和一位 30 岁辞职的人聊聊',
  style: '双人播客',
  tags: ['story', 'wide'],
  wide: true,
  build: (b) => {
    const gold = '#f2b860'
    const faces: Array<{ box: BoxOpt; male: boolean; name: string; label: string; cx: number }> = [
      { box: { x: 8, y: 13, w: 24 }, male: false, name: '主持人（圆形）', label: '主持人 · 小林', cx: 20 },
      { box: { x: 68, y: 13, w: 24 }, male: true, name: '嘉宾（圆形）', label: '嘉宾 · 阿杰', cx: 80 }
    ]
    return makeSpec(b, {
      bg: '#1c1814',
      layers: [
        full(b, { name: '中心暖光', fill: 'rgba(140,90,40,0.5)', fill2: 'rgba(0,0,0,0)', radial: true }),
        fullPath(b, waveBarsD(4, 56, 28, 72, 25, 13, 0.5), { name: '音频波形', fill: gold, opacity: 0.85 }),
        ...faces.flatMap((f) => [
          ellipse(b, { name: '外圈', x: (f.box.x ?? 0) - 1.6, y: (f.box.y ?? 0) - 1.6, w: (f.box.w ?? 0) + 3.2, stroke: 'rgba(242,184,96,0.35)', sw: 0.15 }),
          photo(
            b,
            scene(
              {
                sky: f.male ? ['#5a5048', '#2a2420'] : ['#6a5a50', '#3a2e28'],
                glow: [{ x: 0.35, y: 0.3, r: 0.5, color: 'rgba(255,220,170,0.4)' }],
                figures: [{ kind: f.male ? 'bustMale' : 'bust', x: 0.5, y: 1.06, h: 0.92, tone: ['#4a3a30', '#1a1410'], rim: 'rgba(255,220,170,0.6)' }]
              },
              ...slotPx(b, f.box)
            ),
            { name: f.name, ...f.box, circle: true, stroke: gold, sw: 0.4 }
          ),
          text(b, f.label, { name: `${f.name.replace('（圆形）', '')}署名`, x: f.cx, y: 41.5, size: 2.8, fitW: 16, weight: 700, color: '#e8dcc8' })
        ]),
        ellipse(b, { name: '话筒底', x: 44, y: 19, w: 12, fill: '#1c1814', stroke: gold, sw: 0.25 }),
        icon(b, 'mic', { name: '话筒', cx: 50, cy: 25, size: 7.5, color: '#ffffff', sw: 0.45 }),
        text(b, '第 12 期 · EP.12', { name: '期数', x: 50, y: 5.5, size: 2.6, fitW: 17, weight: 900, color: '#1c1814', bg: gold, pad: 0.9, r: 1.6 }),
        text(b, 'TALK SHOW · PODCAST', { name: '西文小字', x: 50, y: 10.3, size: 1.8, fitW: 22, ls: 0.4, weight: 700, color: '#b8a890' }),
        text(b, '和一位 30 岁辞职的人聊聊', { name: '主标题', x: 50, y: 49.5, size: 5.6, fitW: 70, font: 'serif', weight: 900, color: '#ffffff' })
      ]
    })
  }
}

// 05 电脑教程：米白桌面（绿植、杯子），右边一台笔记本（屏幕是换图格：放软件截图），屏幕上红圈 + 鼠标指针，左边黄色荧光笔「3分钟学会」+ 黑色大字、三个编号步骤、黑底黄字小牌子
const screenTutorial: CoverPresetDef = {
  id: 'cv-o05',
  name: '3分钟学会 做出高级感排版',
  style: '电脑教程',
  tags: ['know', 'wide'],
  wide: true,
  build: (b) => {
    const ink = '#141414'
    const screen: BoxOpt = { x: 45.6, y: 7.6, w: 46.8, h: 28.8 }
    const head: TextOpt = { x: 5, y: 12.5, pin: 'left', size: 6, fitW: 30, weight: 900, color: ink }
    const steps = ['选字体', '定配色', '留白']
    return makeSpec(b, {
      bg: '#f2efe9',
      photo: scene(
        {
          sky: ['#f6f3ee', '#efe9e0', '#e6ddd0'],
          glow: [{ x: 0.7, y: 0.3, r: 0.45, color: 'rgba(255,255,255,0.8)' }],
          ground: { y: 0.8, top: '#dcc09a', bottom: '#bc9a70' },
          things: [
            { kind: 'plant', x: 0.97, y: 0.82, h: 0.34, color: '#efe6d8', color2: '#c8b8a0' },
            { kind: 'mug', x: 0.4, y: 0.9, h: 0.14, color: '#f4f0ea', color2: '#cfc6b8' }
          ]
        },
        ...boardPx(b)
      ),
      layers: [
        rect(b, { name: '屏幕外框', x: 44, y: 6, w: 50, h: 32, r: 1.4, fill: '#1a1c20', shadow: 1.6, shadowColor: 'rgba(0,0,0,0.3)' }),
        photo(b, uiMock(...slotPx(b, screen)), { name: '屏幕截图', ...screen, r: 0.4 }),
        path(b, 'M4 0H54L58 3H0Z', { name: '键盘底座', x: 40, y: 38, w: 58, h: 3, vb: [58, 3], fill: '#d4d8de', fill2: '#9aa0a8', angle: 0, locked: true }),
        ellipse(b, { name: '红圈', x: 64, y: 14, w: 16, h: 10, stroke: '#e8262a', sw: 0.45 }),
        icon(b, 'cursor', { name: '鼠标指针', cx: 79, cy: 25, size: 5.5, color: '#141414', shadow: 0.6, shadowColor: '#ffffff', sy: 0 }),
        rect(b, { name: '荧光笔', x: 4.5, y: 13, w: textEnd('3分钟学会', head) - 4, h: 3.6, rot: -1.5, fill: 'rgba(255,214,0,0.8)' }),
        text(b, '3分钟学会', { name: '小标题', ...head }),
        text(b, '做出高级感排版', { name: '主标题', x: 5, y: 22, pin: 'left', size: 6.6, fitW: 37, weight: 900, color: ink }),
        ...steps.flatMap((s, i) => {
          const y = 31.5 + i * 5.6
          return [
            ellipse(b, { name: `编号底 ${i + 1}`, x: 5, y: y - 1.8, w: 3.6, fill: ink }),
            text(b, `0${i + 1}`, { name: `编号 ${i + 1}`, x: 6.8, y, size: 1.8, weight: 900, color: '#ffffff' }),
            text(b, s, { name: `步骤 ${i + 1}`, x: 10.5, y, pin: 'left', size: 3, weight: 800, color: ink })
          ]
        }),
        text(b, '新手也能学会 · 附素材', { name: '黑底牌子', x: 5, y: 51.5, pin: 'left', size: 2.4, fitW: 22, weight: 900, color: '#ffd21f', bg: ink, pad: 0.8, r: 0.3 })
      ]
    })
  }
}

// 06 探店地图：米色手绘地图（白色马路、绿地、河、红色虚线路线和三根定位针），右上白框美食照片、黄色价格签、星星评分，左上黑字白描边大标题 + 红色印章，左下一行小字
const foodMap: CoverPresetDef = {
  id: 'cv-o06',
  name: '藏在巷子里的宝藏小馆',
  style: '探店地图',
  tags: ['warm', 'wide'],
  wide: true,
  build: (b) => {
    const ink = '#1a1814'
    const roads = 'M-2 18Q30 22 50 14T102 20M30 -2Q34 30 26 58M62 -2Q70 26 64 58M-2 44Q40 38 102 48'
    const pic: BoxOpt = { x: 57.2, y: 6.2, w: 37.6, h: 27.6 }
    return makeSpec(b, {
      bg: '#efe6d2',
      layers: [
        fullImage(grain(960, 540, { alpha: 0.14, freq: 0.85, seed: 4 }), { name: '纸纹', blend: 'multiply' }),
        ellipse(b, { name: '绿地', x: 2, y: 24, w: 20, h: 12, fill: '#c8dcae' }),
        ellipse(b, { name: '绿地', x: 70, y: 34, w: 18, h: 10, fill: '#c8dcae' }),
        fullPath(b, 'M-2 6Q20 2 40 6T102 2', { name: '河', stroke: '#9cc8e0', sw: 2.4 }),
        fullPath(b, roads, { name: '马路（边）', stroke: '#d8ccb0', sw: 2.4 }),
        fullPath(b, roads, { name: '马路', stroke: '#ffffff', sw: 1.8 }),
        fullPath(b, dottedD([[18, 41], [26, 38], [33, 31], [40, 26]], 1.4, 0.3), { name: '路线', fill: '#e8262a' }),
        ...mapPin(b, 40, 26, 6, '#e8262a', '定位针（本店）'),
        ...mapPin(b, 18, 42, 4, '#ff9a1a', '定位针'),
        ...mapPin(b, 52, 46, 4, '#ff9a1a', '定位针'),
        text(b, '本店', { name: '本店', x: 44, y: 20.5, pin: 'left', size: 2.4, weight: 900, color: '#ffffff', bg: '#e8262a', pad: 0.6, r: 0.4 }),
        rect(b, { name: '照片白框', x: 56, y: 5, w: 40, h: 30, r: 1.6, fill: '#ffffff', shadow: 1.2, shadowColor: 'rgba(60,40,20,0.3)' }),
        photo(
          b,
          scene(
            {
              sky: ['#4a3a2e', '#2e241c'],
              glow: [{ x: 0.5, y: 0.5, r: 0.5, color: 'rgba(255,190,120,0.35)' }],
              things: [{ kind: 'plate', x: 0.5, y: 1.0, h: 0.95, color: '#f4f0ea', color2: '#e8a03a', accent: '#b5481c' }]
            },
            ...slotPx(b, pic)
          ),
          { name: '美食照片', ...pic, r: 1 }
        ),
        text(b, '人均 ¥38', { name: '价格签', x: 66, y: 39.5, size: 3.8, fitW: 15, weight: 900, color: ink, bg: '#ffd21f', pad: 1, r: 0.4, rot: -6 }),
        ...stars(b, { x: 76, y: 39.5, size: 2.6, gap: 3, n: 5, color: '#ff9a1a' }),
        text(b, '4.9 分', { name: '评分', x: 90.5, y: 39.5, pin: 'left', size: 2.4, weight: 900, color: ink }),
        text(b, '藏在巷子里的\n宝藏小馆', { name: '主标题', x: 5, y: 15.5, pin: 'left', size: 6.4, fitW: 40, weight: 900, color: ink, stroke: '#ffffff', sw: 0.5, lh: 1.2 }),
        text(b, '探店 No.08', { name: '红色印章', x: 5, y: 31.5, pin: 'left', size: 2.8, fitW: 14, weight: 900, color: '#e8262a', bg: 'rgba(255,255,255,0.6)', pad: 0.9, r: 0.3, bgStroke: '#e8262a', bgSw: 0.2, rot: -4 }),
        text(b, '步行 5 分钟 · 地铁口出来右转', { name: '底部文字', x: 5, y: 52, pin: 'left', size: 2.4, fitW: 30, weight: 700, color: '#5a4e3a' })
      ]
    })
  }
}

// 07 自驾路线：满版日落公路（远山、往远处收窄的路），白色虚线路线从左下绕到右上（起点圆点、终点定位针），左上白色超粗两行大字，右上西文小字，底部三个半透明小胶囊
const roadTrip: CoverPresetDef = {
  id: 'cv-o07',
  name: '7天6晚 自驾路线全攻略',
  style: '自驾路线',
  tags: ['story', 'travel', 'wide'],
  wide: true,
  build: (b) => {
    const route: Array<[number, number]> = [
      [8, 46],
      [16, 40],
      [26, 37],
      [36, 38],
      [48, 34],
      [58, 26],
      [70, 22],
      [82, 15],
      [90, 12]
    ]
    const shadow = { shadow: 1.6, shadowColor: 'rgba(60,20,10,0.6)' }
    return makeSpec(b, {
      bg: '#e8885a',
      photo: scene(
        {
          sky: ['#e07a54', '#f0a874', '#f6cc98', '#f2b882'],
          sun: { x: 0.58, y: 0.56, r: 0.03, color: '#fff2d6', halo: 'rgba(255,220,160,0.5)' },
          mountains: [
            { y: 0.62, amp: 0.2, color: '#a86a6a', color2: '#d8908a', seed: 4, jag: 0.4, n: 6, haze: 'rgba(255,190,150,0.5)', dip: [0.58, 0.15] },
            { y: 0.66, amp: 0.12, color: '#5a3a44', color2: '#7a4a50', seed: 9, jag: 0.4, n: 7 }
          ],
          ground: { y: 0.66, top: '#7a5a3a', bottom: '#3a2a1e' },
          road: { x: 0.5, w: 0.9, y: 0.66, x2: 0.57, w2: 0.015, color: '#2e2a2a', color2: '#6a5a54' },
          vignette: 0.35
        },
        ...boardPx(b)
      ),
      layers: [
        fullPath(b, dottedD(route, 1.6, 0.35), { name: '路线', fill: '#ffffff', opacity: 0.95, shadow: 0.6, shadowColor: 'rgba(0,0,0,0.4)' }),
        ellipse(b, { name: '起点', x: 6.8, y: 44.8, w: 2.4, fill: '#ffffff', stroke: '#e8262a', sw: 0.4 }),
        ...mapPin(b, 90, 12, 5, '#e8262a', '终点'),
        text(b, '7天6晚', { name: '主标题', x: 5, y: 11.5, pin: 'left', size: 9, fitW: 30, weight: 900, color: '#ffffff', ...shadow }),
        text(b, '自驾路线全攻略', { name: '主标题（第二行）', x: 5, y: 21.5, pin: 'left', size: 6.4, fitW: 42, weight: 900, color: '#ffffff', ...shadow }),
        text(b, 'ROAD TRIP · 2026', { name: '西文小字', x: 95, y: 5, pin: 'right', size: 2, fitW: 18, ls: 0.3, font: 'unbounded', weight: 800, color: '#ffffff' }),
        ...chips(b, ['全程 1200km', '人均 ¥2000', '8 个景点'], {
          x: 5,
          y: 51,
          size: 2.6,
          weight: 800,
          color: '#ffffff',
          bg: 'rgba(0,0,0,0.45)',
          pad: 0.9,
          r: 1.6,
          bgStroke: 'rgba(255,255,255,0.5)',
          bgSw: 0.12
        })
      ]
    })
  }
}

// 08 复古录像带：满版海边夏日照片（暖色调 + 颗粒 + 一条条扫描线 + 一道走带噪条），录像机屏显（PLAY、计时、日期），左边红 / 青错位的白色斜体大字 + 一行小字
const vhs: CoverPresetDef = {
  id: 'cv-o08',
  name: '90年代的夏天',
  style: '复古录像带',
  tags: ['story', 'zen', 'wide'],
  wide: true,
  build: (b) => {
    const osd = { size: 3, font: 'mono', weight: 600, color: '#ffffff', shadow: 0.6, shadowColor: 'rgba(0,0,0,0.8)' }
    const title: TextOpt = {
      x: 5,
      y: 24,
      pin: 'left',
      size: 9,
      fitW: 52,
      weight: 900,
      italic: true,
      color: '#ffffff',
      stroke: 'rgba(0,240,255,0.55)',
      sw: 0.25,
      shadow: 0,
      shadowColor: 'rgba(255,40,90,0.9)',
      sx: 0.8,
      sy: 0
    }
    return makeSpec(b, {
      bg: '#7ab0c0',
      photo: scene(
        {
          sky: ['#78bcd4', '#b4d8e2', '#eee2c4'],
          sun: { x: 0.8, y: 0.22, r: 0.04, color: '#fff6dc', halo: 'rgba(255,240,200,0.45)' },
          water: { y: 0.6, top: '#4aa0b8', bottom: '#2a7088', shine: 'rgba(255,250,230,0.6)', sunX: 0.8 },
          ground: { y: 0.8, top: '#f0dab0', bottom: '#d4b484' },
          figures: [{ kind: 'stand', x: 0.7, y: 0.96, h: 0.62, tone: ['#3a2a22', '#e8d4b4'], rim: 'rgba(255,250,230,0.6)' }]
        },
        ...boardPx(b)
      ),
      layers: [
        full(b, { name: '暖色调', fill: '#ff9a6a', blend: 'soft-light', opacity: 0.45 }),
        fullImage(grain(960, 540, { alpha: 0.3, freq: 0.95, seed: 2 }), { name: '颗粒', blend: 'overlay' }),
        fullPath(b, gridLinesD([0, 0, 100, WIDE], 0.6, 'h'), { name: '扫描线', stroke: 'rgba(0,0,0,0.16)', sw: 0.12 }),
        rect(b, { name: '走带噪条', x: 0, y: 44, w: 100, h: 2.2, fill: 'rgba(255,255,255,0.2)' }),
        rect(b, { name: '走带噪条', x: 0, y: 47.2, w: 100, h: 0.5, fill: 'rgba(255,255,255,0.3)' }),
        text(b, 'PLAY ▶', { name: '屏显（播放）', x: 5, y: 6, pin: 'left', ...osd }),
        text(b, 'SP  0:12:47', { name: '屏显（计时）', x: 95, y: 6, pin: 'right', ...osd }),
        text(b, 'NOV. 01  1996', { name: '屏显（日期）', x: 95, y: 51.5, pin: 'right', ...osd }),
        // 红色错位用一道不糊的硬投影做（一层字，改字时不用改好几层）
        text(b, '90年代的夏天', { name: '主标题', ...title }),
        text(b, '那时的风，是咸的。', { name: '副标题', x: 5.5, y: 33.5, pin: 'left', size: 3.4, fitW: 24, font: 'serif', weight: 900, color: '#ffffff', shadow: 1.2, shadowColor: 'rgba(0,0,0,0.75)' })
      ]
    })
  }
}

// 09 宽银幕电影：满版金色黄昏原野（逆光站着的背影），上下两道黑边（宽银幕），黑边里西文署名 / 章节，正中字距拉开的白色宋体大字，下方电影字幕式的中英两行
const cinema: CoverPresetDef = {
  id: 'cv-o09',
  name: '远方',
  style: '宽银幕电影',
  tags: ['story', 'zen', 'wide'],
  wide: true,
  build: (b) => {
    const bar = { size: 1.8, ls: 0.45, weight: 600, color: '#d8d0c0' }
    return makeSpec(b, {
      bg: '#c8904a',
      photo: scene(
        {
          sky: ['#f2b468', '#f6d29c', '#f2c084', '#e0a060'],
          glow: [{ x: 0.3, y: 0.6, r: 0.4, sy: 0.6, color: 'rgba(255,236,190,0.85)' }],
          sun: { x: 0.3, y: 0.62, r: 0.025, color: '#fff6e0', halo: 'rgba(255,230,180,0.5)' },
          mountains: [{ y: 0.68, amp: 0.06, color: '#b88058', color2: '#c89064', seed: 6, jag: 0.3, n: 6, haze: 'rgba(255,220,170,0.5)' }],
          ground: { y: 0.68, top: '#c89048', bottom: '#6a4420' },
          bokeh: { colors: ['#fff2c8', '#ffd890'], n: 30, seed: 7, r: [0.002, 0.006], y: [0.6, 0.9], blur: 1.5, opacity: 0.8 },
          figures: [{ kind: 'stand', x: 0.66, y: 0.92, h: 0.42, silhouette: '#2a1a10', rim: 'rgba(255,230,180,0.7)' }]
        },
        ...boardPx(b)
      ),
      layers: [
        rect(b, { name: '上黑边', x: 0, y: 0, w: 100, h: 6.8, fill: '#000000', locked: true }),
        rect(b, { name: '下黑边', x: 0, y: 49.45, w: 100, h: 6.8, fill: '#000000', locked: true }),
        text(b, 'A FILM BY YOU', { name: '署名', x: 5, y: 3.4, pin: 'left', ...bar }),
        text(b, 'CHAPTER 01 · 远方', { name: '章节', x: 95, y: 3.4, pin: 'right', ...bar }),
        text(b, '远方', { name: '主标题', x: 50, y: 22, size: 12, fitW: 34, ls: 6, font: 'serif', weight: 600, color: '#fffaf0', shadow: 2, shadowColor: 'rgba(90,40,10,0.7)' }),
        text(b, '有些路，只能一个人走。', { name: '字幕', x: 50, y: 42.6, size: 2.8, fitW: 30, weight: 600, color: '#ffffff', shadow: 0.8, shadowColor: 'rgba(0,0,0,0.7)' }),
        text(b, 'Some roads, you walk alone.', { name: '英文字幕', x: 50, y: 46.2, size: 2.2, fitW: 24, font: 'cormorant', weight: 500, italic: true, color: '#ffffff', shadow: 0.8, shadowColor: 'rgba(0,0,0,0.7)' }),
        text(b, '2026 · 12 · 31  ·  全网上映', { name: '底边小字', x: 50, y: 52.85, ...bar })
      ]
    })
  }
}

// 10 涨势图表：浅蓝白底，左边深蓝粗字标题（蓝色大号「3」），下面一张上涨折线图（网格、渐变面积、末端圆点 + 箭头、绿色「+312%」、年份），右边抠图人像，底部一行免责小字
const growthChart: CoverPresetDef = {
  id: 'cv-o10',
  name: '普通人能抓住的 3 个红利',
  style: '涨势图表',
  tags: ['know', 'wide'],
  wide: true,
  build: (b) => {
    const navy = '#0e2a5a'
    const blue = '#2478ff'
    const pts: Array<[number, number]> = [
      [6, 47],
      [12, 45.5],
      [18, 46.5],
      [24, 43],
      [30, 44],
      [36, 39.5],
      [42, 40.5],
      [48, 34],
      [54, 31],
      [60, 24.5]
    ]
    const lineD = `M${pts.map(([x, y]) => `${x} ${y}`).join('L')}`
    const areaD = `${lineD}L60 50L6 50Z`
    const person: BoxOpt = { x: 62, y: 4, w: 38, y2: WIDE }
    const three: TextOpt = { x: 5, y: 16.5, pin: 'left', size: 11, fitW: 6, font: 'anton', weight: 400, color: blue }
    return makeSpec(b, {
      bg: '#f6f9ff',
      layers: [
        ellipse(b, { name: '淡蓝光', x: 50, y: -10, w: 60, h: 60, fill: 'rgba(36,120,255,0.12)', fill2: 'rgba(36,120,255,0)', radial: true }),
        fullPath(b, gridLinesD([4, 26, 62, 50], 6, 'h'), { name: '网格', stroke: 'rgba(30,60,120,0.1)', sw: 0.12 }),
        fullPath(b, areaD, { name: '面积', fill: 'rgba(36,120,255,0.28)', fill2: 'rgba(36,120,255,0)', angle: 0 }),
        fullPath(b, lineD, { name: '折线', stroke: blue, sw: 0.6, shadow: 0.8, shadowColor: 'rgba(36,120,255,0.5)', sy: 0 }),
        ellipse(b, { name: '末端圆点', x: 59, y: 23.5, w: 2, fill: '#ffffff', stroke: blue, sw: 0.4 }),
        icon(b, 'trendUp', { name: '上涨箭头', cx: 53, cy: 26, size: 5, color: '#16b364', sw: 0.45 }),
        text(b, '+312%', { name: '涨幅', x: 50, y: 21.5, pin: 'right', size: 5.6, fitW: 13, font: 'anton', weight: 400, color: '#16b364' }),
        ...['2024', '2025', '2026'].map((t, i) => text(b, t, { name: `年份 ${i + 1}`, x: spread(3, 8, 58)[i] ?? 0, y: 52.5, size: 1.9, weight: 700, color: '#7a8aa8' })),
        photo(
          b,
          scene({ sky: [], figures: [{ kind: 'bustMale', x: 0.55, y: 1.0, h: 0.96, tone: ['#3a4250', '#1a2030'], rim: 'rgba(255,255,255,0.7)' }] }, ...slotPx(b, person)),
          { name: '人像（抠图 PNG 效果最好）', ...person, fit: 'contain' }
        ),
        text(b, '普通人能抓住的', { name: '主标题', x: 5, y: 7, pin: 'left', size: 5, fitW: 35, weight: 900, color: navy }),
        text(b, '3', { name: '大数字', ...three }),
        text(b, '个红利', { name: '主标题（第二行）', x: textEnd('3', three) + 1, y: 17, pin: 'left', size: 7, fitW: 21, weight: 900, color: navy }),
        text(b, '数据仅供参考 · 不构成投资建议', { name: '免责小字', x: 5, y: 24.5, pin: 'left', size: 1.8, weight: 600, color: '#8a98b4' })
      ]
    })
  }
}

export const SHEET15: CoverPresetDef[] = [reviewScore, versus, breaking, podcast, screenTutorial, foodMap, roadTrip, vhs, cinema, growthChart]
