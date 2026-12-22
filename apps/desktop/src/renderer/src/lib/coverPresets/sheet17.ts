/**
 * 封面预设 · 生活题材 3:4 笔记七款（照 3:4 排，ref = NOTE；9:16 中间拉开）：
 * 今日穿搭标注、GRWM 化妆镜、考研番茄钟、一人食菜谱卡、旅行行程表、出租屋改造前后、月度生活碎片日历。
 */
import { grain, scene } from './art'
import {
  dottedD,
  ellipse,
  fullImage,
  fullPath,
  gridLinesD,
  icon,
  line,
  makeSpec,
  NOTE,
  path,
  photo,
  rect,
  slotPx,
  sticker,
  text,
  textEnd,
  textWidth,
  xAt,
  yAt,
  yForC,
  type Anchor,
  type Board,
  type BoxOpt,
  type CoverPresetDef,
  type TextOpt
} from './kit'
import type { IconName } from './icons'
import type { CoverSpecLayer } from '../coverDraw'
import type { Scene } from './art'

/** 标注：从衣服上的一点（px, py）拉一根细线到标签（lx, ly），标签是一块白底小字 */
function callout(
  b: Board,
  t: string,
  o: { px: number; py: number; lx: number; ly: number; side: 'left' | 'right'; a?: Anchor; ink: string; name: string }
): CoverSpecLayer[] {
  const a = o.a ?? 'c'
  const label: TextOpt = { x: o.lx, y: o.ly, a, pin: o.side === 'left' ? 'right' : 'left', size: 3.2, weight: 800, color: o.ink, bg: '#ffffff', pad: 0.9, r: 0.4 }
  return [
    line(b, { name: `${o.name}（线）`, x1: o.px, y1: o.py, x2: o.lx, y2: o.ly, a, color: o.ink, sw: 0.18 }),
    ellipse(b, { name: `${o.name}（点）`, x: o.px - 0.9, y: o.py - 0.9, w: 1.8, a, fill: o.ink }),
    text(b, t, { name: o.name, ...label })
  ]
}

// 01 今日穿搭：米灰杂志底，左上衬线大字 OOTD + 一行粗字 + 身高体重，右上日期，正中抠图全身像，四处细线标注（帽子 / 外套 / 包 / 鞋 + 价格），右下黑底合计
const ootd: CoverPresetDef = {
  id: 'cv-q01',
  name: 'OOTD 今日穿搭',
  style: '穿搭标注',
  tags: ['daily', 'note'],
  ref: NOTE,
  build: (b) => {
    const ink = '#1c1a18'
    const person: BoxOpt = { x: 30, y: 26, w: 56, y2: NOTE, a: 'c', a2: 'b' }
    return makeSpec(b, {
      bg: '#efeae2',
      layers: [
        fullImage(grain(540, Math.round((540 * b.H) / 100), { alpha: 0.1, freq: 0.9, seed: 4 }), { name: '纸纹', blend: 'multiply' }),
        text(b, 'OOTD', { name: '主标题', x: 6, y: 13, pin: 'left', size: 20, fitW: 46, font: 'cormorant', weight: 500, color: ink }),
        text(b, '今日穿搭 · 通勤风', { name: '副标题', x: 7, y: 24, pin: 'left', size: 4.4, fitW: 34, weight: 900, color: ink }),
        text(b, '身高 165 · 体重 48kg', { name: '身材', x: 7, y: 30.5, pin: 'left', size: 2.6, fitW: 24, weight: 600, color: '#6a6460' }),
        text(b, '11.01 / MON', { name: '日期', x: 94, y: 8, pin: 'right', size: 2.6, fitW: 17, font: 'mono', weight: 600, color: ink }),
        line(b, { x1: 78, y1: 11, x2: 94, y2: 11, color: ink, sw: 0.12 }),
        photo(
          b,
          scene({ sky: [], figures: [{ kind: 'stand', x: 0.5, y: 1.0, h: 0.98, tone: ['#3a3430', '#c8a88a'], rim: 'rgba(255,255,255,0.6)' }] }, ...slotPx(b, person)),
          { name: '全身照（抠图 PNG 效果最好）', ...person, fit: 'contain' }
        ),
        ...callout(b, '帽子 ¥129', { px: 58, py: 31, lx: 76, ly: 24, side: 'right', ink, name: '标注 1' }),
        ...callout(b, '外套 ¥399', { px: 52, py: 58, lx: 26, ly: 52, side: 'left', ink, name: '标注 2' }),
        ...callout(b, '包包 ¥259', { px: 68, py: 80, lx: 80, ly: 86, side: 'right', ink, name: '标注 3' }),
        ...callout(b, '鞋子 ¥299', { px: 56, py: 128, lx: 30, ly: 120, side: 'left', a: 'b', ink, name: '标注 4' }),
        sticker(b, 'pk-vlog-ootd', { name: '贴纸（今日穿搭）', cx: 14, cy: 86, a: 'c', size: 18, rot: -8 }),
        text(b, 'TOTAL ¥1086', { name: '合计', x: 94, y: 127, a: 'b', pin: 'right', size: 3.2, fitW: 22, font: 'unbounded', weight: 800, color: '#efeae2', bg: ink, pad: 1, r: 0.3 })
      ]
    })
  }
}

// 02 GRWM 化妆镜：浅粉底，顶上玫红西文大字 + 字距小字，正中一面圆形化妆镜（照片，暖金色粗边）+ 一圈 12 颗发光灯泡，镜子下面宋体标题、三行带色块的产品清单、粉色小胶囊
const grwm: CoverPresetDef = {
  id: 'cv-q02',
  name: 'GRWM 10 分钟上班妆',
  style: '化妆镜 · GRWM',
  tags: ['daily', 'warm', 'note'],
  ref: NOTE,
  build: (b) => {
    const rose = '#d0506a'
    const ink = '#3a2228'
    const mirror: BoxOpt = { x: 21, y: 25, w: 58, a: 'c' }
    const cy = yAt(b, 25 + 29, 'c')
    const R = 33.5 * Math.min(1, b.s)
    const items = [
      { t: '01  隔离 + 气垫', c: '#f2d6c4' },
      { t: '02  眉笔 · 腮红', c: '#e89a9a' },
      { t: '03  口红 · 豆沙色', c: '#c0606a' }
    ]
    return makeSpec(b, {
      bg: '#f6e1e1',
      layers: [
        text(b, 'GRWM', { name: '西文大字', x: 50, y: 9.5, size: 11, fitW: 52, font: 'unbounded', weight: 800, color: rose }),
        text(b, 'GET READY WITH ME', { name: '西文小字', x: 50, y: 17, size: 2.2, fitW: 30, ls: 0.4, weight: 700, color: '#a85a6a' }),
        ...Array.from({ length: 12 }, (_, i) => {
          const ang = (i / 12) * Math.PI * 2
          const x = 50 + Math.cos(ang) * 33.5
          const y = yForC(b, cy + Math.sin(ang) * R, 3.4)
          return ellipse(b, { name: `灯泡 ${i + 1}`, x: x - 1.7, y, w: 3.4, a: 'c', fill: '#fff6dc', shadow: 1.6, shadowColor: '#ffc860', sy: 0 })
        }),
        photo(
          b,
          scene(
            {
              sky: ['#f6dcd8', '#eec4c4', '#e0aab0'],
              glow: [{ x: 0.5, y: 0.35, r: 0.5, color: 'rgba(255,248,240,0.85)' }],
              figures: [{ kind: 'bust', x: 0.5, y: 1.04, h: 0.9, tone: ['#4a3034', '#e8b4b4'], rim: 'rgba(255,255,255,0.7)' }]
            },
            ...slotPx(b, mirror)
          ),
          { name: '镜子里的人（圆形）', ...mirror, circle: true, stroke: '#e8c494', sw: 2.2, shadow: 1.6 }
        ),
        text(b, '10 分钟上班妆', { name: '主标题', x: 50, y: 95.5, a: 'c', size: 8, fitW: 52, font: 'serif', weight: 900, color: ink }),
        ...items.flatMap((it, i) => [
          ellipse(b, { name: `色块 ${i + 1}`, x: 27, y: 104.5 + i * 7 - 1.8, w: 3.6, a: 'b', fill: it.c, stroke: '#ffffff', sw: 0.3 }),
          text(b, it.t, { name: `产品 ${i + 1}`, x: 33, y: 104.5 + i * 7, a: 'b', pin: 'left', size: 3.4, weight: 700, color: ink })
        ]),
        text(b, '手残党也能学会', { name: '粉色胶囊', x: 50, y: 127.5, a: 'b', size: 3, fitW: 20, weight: 900, color: '#ffffff', bg: rose, pad: 1, r: 3 })
      ]
    })
  }
}

// 03 考研番茄钟：浅蓝方格纸，左上「考研倒计时」+ 红色超大「100」+「天」+ 西文小字，右上一个番茄钟圆环（25:00），中间一张圆角书桌照片，右下斜贴一张黄色便利贴写今日任务，底部一行字
const studyTimer: CoverPresetDef = {
  id: 'cv-q03',
  name: '考研倒计时 100 天',
  style: '番茄钟 · 学习',
  tags: ['know', 'daily', 'note'],
  ref: NOTE,
  build: (b) => {
    const navy = '#0e2a5a'
    const red = '#e8382a'
    const big: TextOpt = { x: 6, y: 26, pin: 'left', size: 24, fitW: 27, font: 'anton', weight: 400, color: red }
    const ring: BoxOpt = { x: 56, y: 6, w: 34 }
    const pic: BoxOpt = { x: 6, y: 44, w: 88, h: 50, a: 'c' }
    return makeSpec(b, {
      bg: '#eef3f8',
      layers: [
        fullPath(b, gridLinesD([0, 0, 100, b.H], 5), { name: '方格线', stroke: 'rgba(14,42,90,0.07)', sw: 0.12 }),
        text(b, '考研倒计时', { name: '小标题', x: 6, y: 9, pin: 'left', size: 6, fitW: 30, weight: 900, color: navy }),
        text(b, '100', { name: '大数字', ...big }),
        text(b, '天', { name: '量词', x: textEnd('100', big) + 1, y: 30, pin: 'left', size: 8, weight: 900, color: navy }),
        text(b, 'STUDY WITH ME', { name: '西文小字', x: 6, y: 38.5, pin: 'left', size: 2.4, fitW: 22, ls: 0.3, font: 'unbounded', weight: 800, color: '#4a6a9a' }),
        ellipse(b, { name: '番茄钟底', ...ring, stroke: 'rgba(14,42,90,0.12)', sw: 1.6 }),
        path(b, 'M50 10A40 40 0 1 1 10 50', { name: '番茄钟进度', ...ring, vb: [100, 100], stroke: red, sw: 1.6, locked: true }),
        ellipse(b, { name: '番茄', x: 70.5, y: 4.2, w: 5, fill: red }),
        icon(b, 'sprout', { name: '番茄蒂', cx: 73, cy: 4.4, size: 3, color: '#3aa04a' }),
        text(b, '25:00', { name: '番茄钟时间', x: 73, y: 22.5, size: 6.6, fitW: 17, font: 'anton', weight: 400, color: navy }),
        text(b, 'FOCUS', { name: '番茄钟小字', x: 73, y: 29, size: 2, fitW: 7, ls: 0.3, weight: 700, color: '#6a7a9a' }),
        photo(
          b,
          scene(
            {
              sky: ['#e8eef4', '#d4dce6', '#b8c4d2'],
              glow: [{ x: 0.78, y: 0.2, r: 0.4, color: 'rgba(255,240,200,0.8)' }],
              ground: { y: 0.7, top: '#c8a882', bottom: '#a8885e' },
              things: [
                { kind: 'books', x: 0.14, y: 0.72, h: 0.32, color: '#2f5d8a', color2: '#d8b88a', accent: '#c84a3a' },
                { kind: 'openBook', x: 0.5, y: 0.96, h: 0.34, color: '#fbf6ec', color2: '#d8c8aa' },
                { kind: 'mug', x: 0.86, y: 0.9, h: 0.22, color: '#f4f0ea', color2: '#cfc6b8' }
              ]
            },
            ...slotPx(b, pic)
          ),
          { name: '书桌照片', ...pic, r: 3 }
        ),
        rect(b, { name: '便利贴', x: 54, y: 82, w: 40, h: 34, a: 'c', rot: 4, fill: '#ffe46a', shadow: 1.2, shadowColor: 'rgba(0,0,0,0.25)', sy: 0.5 }),
        text(b, '今日任务\n□ 背单词 50 个\n□ 刷题 2 套\n□ 复盘 30 分钟', { name: '便利贴文字', x: 58, y: 99, a: 'c', pin: 'left', size: 3.2, fitW: 26, weight: 800, color: '#3a3010', lh: 1.65, rot: 4 }),
        text(b, '自律的人，运气都不会太差', { name: '底部文字', x: 6, y: 125, a: 'b', pin: 'left', size: 3.4, fitW: 42, weight: 700, color: navy })
      ]
    })
  }
}

// 04 一人食菜谱卡：牛皮纸底 + 颗粒，左上手写体大字 + 小字，右上一张俯拍的圆形菜照片，下半一张白色菜谱卡（胶带、菜名、用时难度、食材两列、步骤、小贴士）
const recipeCard: CoverPresetDef = {
  id: 'cv-q04',
  name: '一人食 15 分钟快手菜',
  style: '菜谱卡 · 一人食',
  tags: ['daily', 'warm', 'note'],
  ref: NOTE,
  build: (b) => {
    const ink = '#3a2a1a'
    const red = '#d0402a'
    const dish: BoxOpt = { x: 52, y: 3, w: 44 }
    const card = { x: 6, y: 50, w: 88, y2: 126, a: 'c' as const, a2: 'b' as const }
    const ingredients = ['番茄 2 个', '牛腩 300g', '洋葱 半个', '土豆 1 个']
    const meta: Array<[IconName, string, number]> = [
      ['clock', '15 分钟', 11],
      ['fire', '简单', 30]
    ]
    return makeSpec(b, {
      bg: '#efe2c8',
      layers: [
        fullImage(grain(540, Math.round((540 * b.H) / 100), { alpha: 0.25, freq: 0.8, seed: 6 }), { name: '纸纹', blend: 'multiply' }),
        text(b, '一人食', { name: '主标题', x: 7, y: 14, pin: 'left', size: 14, fitW: 40, font: 'kuaile', weight: 400, color: ink }),
        text(b, '15 分钟快手菜 · 第 07 道', { name: '副标题', x: 8, y: 25, pin: 'left', size: 3.4, fitW: 36, weight: 700, color: '#6a4a2a' }),
        sticker(b, 'pk-vlog-whattoeat', { name: '贴纸（今天吃什么）', cx: 26, cy: 38, size: 16, rot: -6 }),
        photo(
          b,
          scene(
            {
              sky: ['#3a2a20', '#2a1e16'],
              glow: [{ x: 0.5, y: 0.5, r: 0.5, color: 'rgba(255,190,120,0.35)' }],
              things: [{ kind: 'plate', x: 0.5, y: 1.02, h: 1.0, color: '#f4f0ea', color2: '#e86a3a', accent: '#b5381c' }]
            },
            ...slotPx(b, dish)
          ),
          { name: '菜照片（圆形）', ...dish, circle: true, stroke: '#ffffff', sw: 1.2, shadow: 1.4 }
        ),
        rect(b, { name: '菜谱卡', ...card, r: 2.4, fill: '#fffdf8', shadow: 1.8, shadowColor: 'rgba(60,40,20,0.25)' }),
        rect(b, { name: '胶带', x: 40, y: 47.5, w: 20, h: 5, a: 'c', rot: -3, fill: 'rgba(240,180,160,0.8)' }),
        text(b, '番茄牛腩饭', { name: '菜名', x: 11, y: 60, a: 'c', pin: 'left', size: 7, fitW: 36, font: 'serif', weight: 900, color: ink }),
        ...meta.flatMap(([ic, t, x], i) => [
          icon(b, ic, { name: `用时图标 ${i + 1}`, cx: x + 1.6, cy: 68, a: 'c', size: 3.4, color: red, sw: 0.3 }),
          text(b, t, { name: `用时 ${i + 1}`, x: x + 4.4, y: 68, a: 'c', pin: 'left', size: 3, weight: 700, color: ink })
        ]),
        line(b, { x1: 11, y1: 73, x2: 89, y2: 73, a: 'c', color: 'rgba(58,42,26,0.2)', sw: 0.15 }),
        text(b, '食材', { name: '食材标题', x: 11, y: 78, a: 'c', pin: 'left', size: 3.4, weight: 900, color: red }),
        ...ingredients.map((t, i) => text(b, `·  ${t}`, { name: `食材 ${i + 1}`, x: i % 2 ? 50 : 11, y: 84 + Math.floor(i / 2) * 6, a: 'c', pin: 'left', size: 3.2, weight: 700, color: ink })),
        text(b, '步骤', { name: '步骤标题', x: 11, y: 98, a: 'c', pin: 'left', size: 3.4, weight: 900, color: red }),
        text(b, '① 牛腩焯水   ② 炒香番茄   ③ 小火炖 40 分钟', { name: '步骤', x: 11, y: 104, a: 'c', pin: 'left', size: 3, fitW: 76, weight: 700, color: ink }),
        text(b, 'TIPS：番茄先去皮，汤汁更浓', { name: '小贴士', x: 11, y: 112, a: 'c', pin: 'left', size: 2.6, fitW: 40, weight: 600, italic: true, color: '#8a6a4a' })
      ]
    })
  }
}

// 05 旅行行程表：上半一张海边小城照片（压暗写白色两行大字 + 西文小字、黄色圆形价格贴），下半淡蓝底三天行程（彩色 D1 / D2 / D3 圆标 + 路线 + 小字，虚线串起来），「出发」贴纸，底部白色小胶囊
const itinerary: CoverPresetDef = {
  id: 'cv-q05',
  name: '海边小城 3天2晚',
  style: '旅行行程表',
  tags: ['travel', 'note'],
  ref: NOTE,
  build: (b) => {
    const ink = '#14304a'
    const top: BoxOpt = { x: 0, y: 0, w: 100, y2: 58, a2: 'c' }
    const days = [
      { d: 'D1', c: '#2a8ad8', route: '古城 → 海边日落 → 夜市', note: '步行为主 · 拍照机位 3 个' },
      { d: 'D2', c: '#2ab0a0', route: '环海骑行 → 小岛 → 海鲜', note: '租电动车 · 记得防晒' },
      { d: 'D3', c: '#f08a3a', route: '咖啡馆 → 书店 → 返程', note: '睡到自然醒 · 下午返程' }
    ]
    const art: Scene = {
      sky: ['#5ab4e8', '#9ad2f0', '#e6f4f8'],
      sun: { x: 0.8, y: 0.25, r: 0.04, color: '#fffbe8', halo: 'rgba(255,250,220,0.45)' },
      skyline: { y: 0.66, h: 0.2, color: '#f2f0ea', seed: 8, x: [0, 0.6] },
      water: { y: 0.66, top: '#2a9ad0', bottom: '#1a6a9a', shine: 'rgba(255,255,240,0.6)', sunX: 0.8 },
      ground: { y: 0.86, top: '#f0dcb4', bottom: '#d8bc8a' },
      figures: [{ kind: 'stand', x: 0.66, y: 0.98, h: 0.42, tone: ['#3a2a22', '#f4e4c8'] }]
    }
    return makeSpec(b, {
      bg: '#eaf4f8',
      layers: [
        photo(b, scene(art, ...slotPx(b, top)), { name: '目的地照片', ...top }),
        rect(b, { name: '顶部压暗', x: 0, y: 0, w: 100, h: 36, fill: 'rgba(10,40,70,0.5)', fill2: 'rgba(10,40,70,0)' }),
        rect(b, { name: '照片下沿渐隐', x: 0, y: 46, w: 100, y2: 58, a: 'c', fill: 'rgba(234,244,248,0)', fill2: '#eaf4f8' }),
        text(b, 'TRAVEL GUIDE', { name: '西文小字', x: 7, y: 8, pin: 'left', size: 2.6, fitW: 22, ls: 0.3, font: 'unbounded', weight: 800, color: '#ffffff' }),
        text(b, '海边小城\n3天2晚', { name: '主标题', x: 7, y: 23, pin: 'left', size: 11, fitW: 44, weight: 900, color: '#ffffff', lh: 1.15, shadow: 1.6, shadowColor: 'rgba(10,50,90,0.6)' }),
        ellipse(b, { name: '价格贴', x: 72, y: 26, w: 21, a: 'c', fill: '#ffd21f', shadow: 1, shadowColor: 'rgba(0,0,0,0.25)' }),
        text(b, '人均\n¥1800', { name: '价格', x: 82.5, y: 36.5, a: 'c', size: 4, fitW: 13, weight: 900, color: ink, lh: 1.15, rot: -8 }),
        path(b, dottedD([[0.5, 0], [0.5, 36]], 1.6, 0.3), { name: '虚线', x: 11, y: 70, w: 1, y2: 106, a: 'c', vb: [1, 36], fill: '#9ab4c8', locked: true }),
        ...days.flatMap((d, i) => {
          const y = 70 + i * 18
          return [
            ellipse(b, { name: `${d.d} 圆标`, x: 7, y: y - 4.5, w: 9, a: 'c', fill: d.c }),
            text(b, d.d, { name: `${d.d}`, x: 11.5, y, a: 'c', size: 3, font: 'unbounded', weight: 800, color: '#ffffff' }),
            text(b, d.route, { name: `${d.d} 路线`, x: 20, y: y - 2.2, a: 'c', pin: 'left', size: 4, fitW: 50, weight: 900, color: ink }),
            text(b, d.note, { name: `${d.d} 小字`, x: 20, y: y + 3.4, a: 'c', pin: 'left', size: 2.6, weight: 600, color: '#5a7088' })
          ]
        }),
        sticker(b, 'pk-travel-suitcase', { name: '贴纸（出发）', cx: 84, cy: 108, a: 'c', size: 18, rot: 6 }),
        text(b, '收藏这篇，出发不迷路', { name: '底部胶囊', x: 50, y: 127, a: 'b', size: 3.2, fitW: 32, weight: 800, color: ink, bg: '#ffffff', pad: 1.1, r: 3 })
      ]
    })
  }
}

// 06 出租屋改造：上下两张照片（上：改造前，去色；下：改造后，暖色），交界上斜着一条黄色胶带写大标题，左上黑色 BEFORE、左下黄色 AFTER，红色圆形价格贴，各一行白字
const roomMakeover: CoverPresetDef = {
  id: 'cv-q06',
  name: '10㎡ 出租屋改造',
  style: '改造前后 · 上下对比',
  tags: ['daily', 'vs', 'note'],
  ref: NOTE,
  build: (b) => {
    const ink = '#1a1814'
    const before: BoxOpt = { x: 0, y: 0, w: 100, y2: 66.6, a2: 'c' }
    const after: BoxOpt = { x: 0, y: 66.6, w: 100, y2: NOTE, a: 'c', a2: 'b' }
    const white = { weight: 800, color: '#ffffff', shadow: 1.2, shadowColor: 'rgba(0,0,0,0.6)' }
    return makeSpec(b, {
      bg: '#1a1a1a',
      layers: [
        photo(
          b,
          scene(
            {
              sky: ['#8a8a86', '#6a6a66', '#4a4a48'],
              glow: [{ x: 0.75, y: 0.3, r: 0.3, color: 'rgba(255,255,255,0.3)' }],
              ground: { y: 0.74, top: '#5a5a56', bottom: '#3a3a38' },
              things: [
                { kind: 'carton', x: 0.26, y: 0.94, h: 0.34, color: '#9a9a90', color2: '#7a7a72', accent: '#b0b0a8' },
                { kind: 'carton', x: 0.7, y: 0.96, h: 0.28, color: '#8a8a82', color2: '#6a6a64', accent: '#a0a098' }
              ]
            },
            ...slotPx(b, before)
          ),
          { name: '改造前', ...before }
        ),
        rect(b, { name: '去色', ...before, fill: '#808080', blend: 'saturation' }),
        photo(
          b,
          scene(
            {
              sky: ['#f2e2c8', '#e6ceaa', '#cfb088'],
              glow: [{ x: 0.3, y: 0.3, r: 0.45, color: 'rgba(255,236,190,0.9)' }],
              ground: { y: 0.72, top: '#c49a6a', bottom: '#9a744a' },
              things: [
                { kind: 'plant', x: 0.14, y: 0.74, h: 0.5, color: '#efe6d8', color2: '#c8b8a0' },
                { kind: 'jar', x: 0.82, y: 0.74, h: 0.36, color: '#e8dcc6', color2: '#b8a890', accent: '#e8c890' },
                { kind: 'books', x: 0.5, y: 0.8, h: 0.14, color: '#f2ece0', color2: '#d8ccb8', accent: '#b89a74' }
              ]
            },
            ...slotPx(b, after)
          ),
          { name: '改造后', ...after }
        ),
        text(b, 'BEFORE', { name: '改造前标签', x: 7, y: 8, pin: 'left', size: 3, fitW: 14, font: 'unbounded', weight: 800, color: '#ffffff', bg: ink, pad: 0.9, r: 0.3 }),
        text(b, '改造前：又暗又乱', { name: '改造前说明', x: 7, y: 15.5, pin: 'left', size: 3.6, ...white }),
        rect(b, { name: '黄色胶带', x: -10, y: 58, w: 120, h: 17, a: 'c', rot: -6, fill: '#ffd21f', shadow: 1.6, shadowColor: 'rgba(0,0,0,0.35)' }),
        text(b, '10㎡ 出租屋改造', { name: '主标题', x: 50, y: 66.6, a: 'c', size: 8.4, fitW: 74, weight: 900, color: ink, rot: -6 }),
        ellipse(b, { name: '价格贴', x: 74, y: 76, w: 19, a: 'c', rot: 12, fill: '#e8262a', shadow: 1, shadowColor: 'rgba(0,0,0,0.35)' }),
        text(b, '只花了\n¥800', { name: '价格', x: 83.5, y: 85.5, a: 'c', size: 3.8, fitW: 12, weight: 900, color: '#ffffff', lh: 1.15, rot: 12 }),
        text(b, 'AFTER', { name: '改造后标签', x: 7, y: 119, a: 'b', pin: 'left', size: 3, fitW: 12, font: 'unbounded', weight: 800, color: ink, bg: '#ffd21f', pad: 0.9, r: 0.3 }),
        text(b, '改造后：想住一辈子', { name: '改造后说明', x: 7, y: 126, a: 'b', pin: 'left', size: 3.6, ...white })
      ]
    })
  }
}

// 07 月度生活碎片：米白底，顶上宋体大字「11月」+ 粗字 + 西文，一张 11 月的月历（周日开头；五个日子贴着小照片、几天画着小图标、11 号红圈），底部手写体一句 + 一行数据
const monthCalendar: CoverPresetDef = {
  id: 'cv-q07',
  name: '11月 生活碎片',
  style: '月历拼贴',
  tags: ['vlog', 'daily', 'note'],
  ref: NOTE,
  build: (b) => {
    const ink = '#1c1a18'
    const month: TextOpt = { x: 6, y: 14, pin: 'left', size: 15, fitW: 26, font: 'serif', weight: 900, color: ink }
    const cw = 88 / 7
    const rh = 15
    const top = 40
    const cx = (col: number): number => 6 + cw * (col + 0.5)
    const cy = (row: number): number => top + rh * (row + 0.5)
    const photos: Record<number, string[]> = {
      1: ['#f2d6b0', '#d8a878'],
      7: ['#9ad0e8', '#5aa0c8'],
      14: ['#c8dca8', '#8ab070'],
      20: ['#f0b8a8', '#d07a6a'],
      26: ['#d8c8e8', '#a890c8']
    }
    const marks: Record<number, IconName> = { 4: 'heart', 10: 'sun', 17: 'cup', 23: 'star', 29: 'moon' }
    const layers: CoverSpecLayer[] = []
    for (let d = 1; d <= 30; d += 1) {
      const col = (d - 1) % 7
      const row = Math.floor((d - 1) / 7)
      const x = cx(col)
      const y = cy(row)
      const sky = photos[d]
      if (sky) {
        // 格子上下边都按锚点 c 放：9:16 拉开以后照片跟着格子一起变高
        const cell: BoxOpt = { x: x - cw / 2 + 0.5, y: y - rh / 2 + 0.5, w: cw - 1, y2: y + rh / 2 - 0.5, a: 'c' }
        layers.push(
          photo(
            b,
            scene({ sky, glow: [{ x: 0.5, y: 0.3, r: 0.5, color: 'rgba(255,255,255,0.5)' }], figures: [{ kind: 'bust', x: 0.5, y: 1.1, h: 0.8, tone: ['#3a3430', '#6a5a50'] }] }, ...slotPx(b, cell)),
            { name: `${d} 号照片`, ...cell, r: 1.2 }
          )
        )
      }
      const mark = marks[d]
      if (mark) layers.push(icon(b, mark, { name: `${d} 号图标`, cx: x, cy: y + 1.6, a: 'c', size: 5, color: mark === 'heart' ? '#ff6a8a' : '#e0a030', sw: 0.35 }))
    }
    // 日期一周一行（一行一个文字图层，「模板填空」里不会列出三十个格子）：等宽字，每格 perCol 个字宽，
    // 字距按量出来的字宽反推，数字正好落在每一格的左上角
    const numSize = 3
    const perCol = 6
    const numLs = cw / perCol - textWidth('0', numSize, 'mono', 600)
    for (let row = 0; row < 5; row += 1) {
      let line = ''
      for (let col = 0; col < 7; col += 1) {
        const d = row * 7 + col + 1
        line += (d <= 30 ? String(d) : '').padEnd(perCol)
      }
      layers.push(
        text(b, line.trimEnd(), {
          name: `第 ${row + 1} 周`,
          x: 7.6,
          y: cy(row) - rh / 2 + 2.8,
          a: 'c',
          pin: 'left',
          size: numSize,
          ls: numLs,
          font: 'mono',
          weight: 600,
          color: ink,
          stroke: '#ffffff',
          sw: 0.35
        })
      )
    }
    // 星期：中间五个一层（字距撑满一格），周日 / 周六两个红字各一层
    const weekSize = 2.8
    const cjk = textWidth('一', weekSize, 'sans', 700)
    const week = { y: 35, a: 'c' as const, size: weekSize, weight: 700 }
    return makeSpec(b, {
      bg: '#fbfaf7',
      layers: [
        text(b, '11月', { name: '月份', ...month }),
        text(b, '生活碎片', { name: '主标题', x: textEnd('11月', month) + 2, y: 17.5, pin: 'left', size: 6, fitW: 25, weight: 900, color: ink }),
        text(b, 'NOVEMBER 2026', { name: '西文小字', x: 6, y: 25.5, pin: 'left', size: 2.4, fitW: 24, ls: 0.3, font: 'unbounded', weight: 800, color: '#8a8680' }),
        text(b, '日', { name: '星期日', x: cx(0), ...week, color: '#e8382a' }),
        text(b, '一二三四五', { name: '星期一 ~ 五', x: cx(1) - cjk / 2, pin: 'left', ls: cw - cjk, ...week, color: '#8a8680' }),
        text(b, '六', { name: '星期六', x: cx(6), ...week, color: '#e8382a' }),
        // 格线的左右端也走 xAt：出横屏时跟着月历缩在中间
        fullPath(b, gridLinesD([xAt(b, 6), yAt(b, top, 'c'), xAt(b, 94), yAt(b, top + rh * 5, 'c')], (rh * (b.s < 1 ? b.s : b.H / b.ref)), 'h'), { name: '格线', stroke: 'rgba(28,26,24,0.12)', sw: 0.12 }),
        ...layers,
        ellipse(b, { name: '红圈', x: cx(3) - 4.5, y: cy(1) - 4.5, w: 9, a: 'c', stroke: '#e8382a', sw: 0.4 }),
        text(b, '这个月，我过得很好', { name: '手写', x: 6, y: 121.5, a: 'b', pin: 'left', size: 5.6, fitW: 46, font: 'marker', weight: 400, color: ink }),
        text(b, '看了 3 本书 · 跑了 42km · 拍了 386 张照片', { name: '数据', x: 6, y: 129, a: 'b', pin: 'left', size: 2.6, fitW: 52, weight: 600, color: '#8a8680' })
      ]
    })
  }
}

export const SHEET17: CoverPresetDef[] = [ootd, grwm, studyTimer, recipeCard, itinerary, roomMakeover, monthCalendar]
