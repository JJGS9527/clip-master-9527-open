/**
 * 封面预设 · 3:4 笔记十二款（没有参考图，新设计）：照 3:4 版面排（ref = NOTE），3:4 原样出，9:16 按锚点在中间多出一截。
 * 荧光笔清单、包豪斯色块、报纸头条、霓虹港风、像素闯关、点阵手账、弥散光玻璃、空心大数字、波普网点、胶片底片、登机牌、聊天对话。
 */
import { grain, scene } from './art'
import {
  band,
  barcodeD,
  boardPx,
  brush,
  dottedD,
  ellipse,
  filmD,
  fullImage,
  fullPath,
  gridDotsD,
  gridLinesD,
  halftoneD,
  icon,
  line,
  makeSpec,
  NOTE,
  path,
  photo,
  pixelArt,
  rand,
  rect,
  slotPx,
  spot,
  spread,
  starburstD,
  text,
  textEnd,
  type Board,
  type BoxOpt,
  type CoverPresetDef,
  type TextOpt
} from './kit'
import type { CoverSpecLayer } from '../coverDraw'

const n2 = (v: number): string => String(Math.round(v * 100) / 100)

/** 竖直方向按比例拉开的一处在版面上的倍数（锚点 c） */
const kOf = (b: Board): number => (b.s < 1 ? b.s : b.H / b.ref)

/**
 * 贴在一个按比例（锚点 c）放的框上沿的小东西（胶带）：返回它的 y（参考卡单位，锚点 c），
 * 让它的中心落在框上沿往下 dy 处 —— 9:16 拉开以后也还贴在框上
 */
function onTop(b: Board, box: BoxOpt & { h: number }, dy: number, h: number): number {
  const k = kOf(b)
  const top = (box.y + box.h / 2) * k - (box.h * Math.min(1, b.s)) / 2
  return (top + dy) / k - h / 2
}

/** 一行里接连排开的几个小胶囊（标签）：从 x 起往右排，间隔 gap */
function pills(b: Board, items: Array<{ t: string; bg: string; color: string }>, o: Omit<TextOpt, 'x' | 'color' | 'bg' | 'pin'> & { x: number; gap?: number }): CoverSpecLayer[] {
  let x = o.x
  return items.map((item, i) => {
    const opt: TextOpt = { ...o, name: `标签 ${i + 1}`, x, pin: 'left', color: item.color, bg: item.bg }
    x = textEnd(item.t, opt) + (o.pad ?? 2) + (o.gap ?? 1.5)
    return text(b, item.t, opt)
  })
}

// 01 荧光笔清单：米白方格纸，右边三张索引贴，红色小胶囊，「让你变自律的」+ 红色大号「5」+ 荧光笔划过的「个小习惯」，五行勾选清单，右下红色手写批注
const checklist: CoverPresetDef = {
  id: 'cv-n01',
  name: '5个让你变自律的小习惯',
  style: '荧光笔清单',
  tags: ['know', 'note'],
  ref: NOTE,
  build: (b) => {
    const ink = '#1c1c1c'
    const red = '#e8382a'
    const five: TextOpt = { x: 7, y: 38, pin: 'left', size: 26, fitW: 12, font: 'anton', weight: 400, color: red }
    const tail: TextOpt = { x: textEnd('5', five) + 1.5, y: 40, pin: 'left', size: 13, fitW: 52, weight: 900, color: ink }
    const items = ['早睡早起 · 23:00 前放下手机', '每天运动 30 分钟', '睡前写 3 行复盘', '把待办写在纸上', '每周留一天给自己']
    return makeSpec(b, {
      bg: '#fbf8f1',
      layers: [
        fullPath(b, gridLinesD([0, 0, 100, b.H], 5), { name: '方格线', stroke: 'rgba(110,140,190,0.16)', sw: 0.12 }),
        ...['#ffd84a', '#ff9ab0', '#8ad0ff'].map((fill, i) => rect(b, { name: `索引贴 ${i + 1}`, x: 95, y: 18 + i * 10, w: 6, h: 7, r: 0.8, fill })),
        text(b, '干货 | 建议收藏', { name: '小胶囊', x: 7, y: 9, pin: 'left', size: 3.4, fitW: 21, weight: 900, color: '#ffffff', bg: red, pad: 1, r: 0.6 }),
        text(b, '让你变自律的', { name: '主标题', x: 7, y: 18, pin: 'left', size: 8.4, fitW: 50, weight: 900, color: ink }),
        rect(b, { name: '荧光笔', x: tail.x - 1, y: 40.5, w: textEnd('个小习惯', tail) - tail.x + 2, h: 5.2, rot: -1.5, fill: 'rgba(255,214,0,0.75)' }),
        text(b, '5', { name: '大数字', ...five }),
        text(b, '个小习惯', { name: '主标题（第二行）', ...tail }),
        ...items.flatMap((t, i) => {
          const y = 58 + i * 11.5
          const layers: CoverSpecLayer[] = [
            rect(b, { name: `勾选框 ${i + 1}`, x: 8, y: y - 2.6, w: 5.2, a: 'c', r: 0.6, stroke: ink, sw: 0.35 }),
            text(b, t, { name: `清单 ${i + 1}`, x: 16.5, y, a: 'c', pin: 'left', size: 4.4, weight: 700, color: ink }),
            line(b, { x1: 8, y1: y + 5.6, x2: 92, y2: y + 5.6, a: 'c', color: 'rgba(28,28,28,0.12)', sw: 0.12 })
          ]
          if (i < 3) layers.push(icon(b, 'check', { name: `勾 ${i + 1}`, cx: 11, cy: y - 0.6, a: 'c', size: 6.4, color: red, sw: 0.6 }))
          return layers
        }),
        icon(b, 'arrowHand', { name: '手绘箭头', cx: 54, cy: 117, a: 'b', size: 8, color: red, sw: 0.4, rot: -150 }),
        text(b, '坚持就是胜利！', { name: '手写批注', x: 76, y: 119, a: 'b', size: 5.4, fitW: 34, font: 'marker', weight: 400, color: red, rot: -6 }),
        text(b, 'P1 / 6', { name: '页码', x: 93, y: 128, a: 'b', pin: 'right', size: 2.8, weight: 600, color: '#8a8a8a' })
      ]
    })
  }
}

// 02 包豪斯色块：米白底，右上大红圆、左下蓝色方块、右下黄色半圆、一道黑色粗线，抠图人像压在色块上，左上黑色超粗两行大字 + 西文小字，蓝块里两行白字
const bauhaus: CoverPresetDef = {
  id: 'cv-n02',
  name: '设计思维',
  style: '包豪斯色块',
  tags: ['know', 'zen', 'note'],
  ref: NOTE,
  build: (b) => {
    const ink = '#141414'
    const person: BoxOpt = { x: 40, y: 16, w: 60, y2: NOTE, a2: 'b' }
    return makeSpec(b, {
      bg: '#f1ece2',
      layers: [
        ellipse(b, { name: '红色圆', x: 40, y: -10, w: 72, fill: '#e5432f' }),
        rect(b, { name: '蓝色方块', x: 0, y: 80, w: 54, y2: NOTE, a: 'c', a2: 'b', fill: '#2753a8' }),
        path(b, 'M0 20A20 20 0 0 1 40 20Z', { name: '黄色半圆', x: 58, y: 113.3, w: 40, h: 20, a: 'b', vb: [40, 20], fill: '#f2b51e', locked: true }),
        ellipse(b, { name: '黑色圆点', x: 86, y: 66, w: 7, a: 'c', fill: ink }),
        photo(
          b,
          scene({ sky: [], figures: [{ kind: 'bust', x: 0.55, y: 1.0, h: 0.9, tone: ['#3a3430', '#141414'], rim: 'rgba(255,255,255,0.5)' }] }, ...slotPx(b, person)),
          { name: '人像（抠图 PNG 效果最好）', ...person, fit: 'contain' }
        ),
        line(b, { x1: 6, y1: 64, x2: 52, y2: 64, a: 'c', color: ink, sw: 1.2 }),
        text(b, '设计\n思维', { name: '主标题', x: 6, y: 34, pin: 'left', size: 22, fitW: 44, weight: 900, color: ink, lh: 1.02 }),
        text(b, 'DESIGN THINKING · 101', { name: '西文小字', x: 6, y: 70, a: 'c', pin: 'left', size: 2.6, fitW: 40, font: 'unbounded', weight: 800, color: ink }),
        text(b, '零基础也能看懂的\n7 节设计课', { name: '副标题', x: 6, y: 98, a: 'c', pin: 'left', size: 5, fitW: 40, weight: 900, color: '#ffffff', lh: 1.45 }),
        text(b, '第 01 课', { name: '黄色牌子', x: 6, y: 124, a: 'b', pin: 'left', size: 3.2, fitW: 12, weight: 900, color: ink, bg: '#f2b51e', pad: 1, r: 0.2 })
      ]
    })
  }
}

// 03 报纸头条：旧报纸底 + 颗粒，顶上衬线报头 + 双线、刊期 / 日期 / 价格，宋体两行大标题 + 红色「必读」印，一行导语，左边黑白照片 + 图注，右边一栏正文，底部版次
const newspaper: CoverPresetDef = {
  id: 'cv-n03',
  name: '普通人的第一桶金',
  style: '报纸头条',
  tags: ['zen', 'know', 'note'],
  ref: NOTE,
  build: (b) => {
    const ink = '#1a1814'
    const pic: BoxOpt = { x: 5, y: 64, w: 56, h: 46, a: 'c' }
    const small = { y: 20.3, size: 2.4, weight: 600, color: ink }
    return makeSpec(b, {
      bg: '#ebe5d6',
      layers: [
        fullImage(grain(540, Math.round((540 * b.H) / 100), { alpha: 0.26, freq: 0.9, seed: 5 }), { name: '纸纹', blend: 'multiply' }),
        line(b, { x1: 5, y1: 3.8, x2: 95, y2: 3.8, color: ink, sw: 0.45 }),
        text(b, 'THE DAILY LIFE', { name: '报头', x: 50, y: 10, size: 9, fitW: 82, font: 'cormorant', weight: 500, color: ink }),
        line(b, { x1: 5, y1: 16.4, x2: 95, y2: 16.4, color: ink, sw: 0.45 }),
        line(b, { x1: 5, y1: 17.5, x2: 95, y2: 17.5, color: ink, sw: 0.12 }),
        text(b, 'VOL.26 · 第 12 期', { name: '刊期', x: 5, pin: 'left', ...small }),
        text(b, '2026 年 11 月 1 日 星期日', { name: '日期', x: 50, ...small }),
        text(b, '¥ 2.00', { name: '价格', x: 95, pin: 'right', ...small }),
        line(b, { x1: 5, y1: 22.8, x2: 95, y2: 22.8, color: ink, sw: 0.12 }),
        text(b, '普通人的\n第一桶金', { name: '主标题', x: 50, y: 38, size: 13, fitW: 52, font: 'serif', weight: 900, color: ink, lh: 1.08 }),
        ellipse(b, { name: '印章圈', x: 79, y: 26, w: 16, rot: -15, stroke: '#c8261c', sw: 0.5 }),
        text(b, '必读', { name: '印章字', x: 87, y: 34, size: 5, fitW: 9, font: 'serif', weight: 900, color: '#c8261c', rot: -15 }),
        text(b, '从月薪三千到存下十万，我做对了这 3 件事', { name: '导语', x: 50, y: 57, size: 3.6, fitW: 82, weight: 700, color: ink }),
        line(b, { x1: 5, y1: 61, x2: 95, y2: 61, color: ink, sw: 0.12 }),
        photo(
          b,
          scene(
            {
              sky: ['#d8d8d4', '#b4b4b0', '#8a8a86'],
              glow: [{ x: 0.25, y: 0.3, r: 0.4, color: 'rgba(255,255,255,0.8)' }],
              ground: { y: 0.8, top: '#7a7a76', bottom: '#5a5a56' },
              figures: [{ kind: 'bustMale', x: 0.58, y: 1.02, h: 0.82, tone: ['#3a3a38', '#6a6a66'], rim: 'rgba(255,255,255,0.4)' }]
            },
            ...slotPx(b, pic)
          ),
          { name: '新闻照片', ...pic }
        ),
        rect(b, { name: '黑白', ...pic, fill: '#808080', blend: 'saturation' }),
        text(b, '▲ 图为：作者在出租屋里记下第一笔账', { name: '图注', x: 5, y: 113.5, a: 'c', pin: 'left', size: 2.2, fitW: 44, weight: 600, italic: true, color: '#4a463e' }),
        text(b, '独家专访', { name: '栏目', x: 65, y: 66, a: 'c', pin: 'left', size: 4, font: 'serif', weight: 900, color: ink }),
        // 正文是真的文字层（思源宋体），能在「模板填空」里改。以前是一行行灰线，看着像字却改不了。
        // 每行 13 个字（标点、段首的两个全角空格都算一个字），换行手动排，最宽那行撑满栏宽 30
        text(
          b,
          [
            '　　毕业那年，我在城中村租',
            '了一间十平米的小屋，月薪三',
            '千，交完房租只剩一半。那时',
            '我开始每天记账，哪怕一块钱',
            '也写进本子里。',
            '　　第二件事是逼自己存钱：',
            '工资一到账，先转走三成，剩',
            '下的才是生活费。第三件事是',
            '把下班后的两小时留给自己，',
            '学一门能挣钱的手艺。',
            '　　三年后，我的存折上第一',
            '次出现了六位数。普通人的第',
            '一桶金，靠的是耐心。'
          ].join('\n'),
          { name: '正文', x: 65, y: 89.4, a: 'c', pin: 'left', size: 2.3, fitW: 30, font: 'serif', weight: 500, color: '#3a362e', lh: 1.39 }
        ),
        line(b, { x1: 5, y1: 121, x2: 95, y2: 121, a: 'b', color: ink, sw: 0.12 }),
        text(b, '— 第 3 版 · 财经人物 —', { name: '版次', x: 50, y: 126, a: 'b', size: 2.6, fitW: 30, weight: 600, color: ink })
      ]
    })
  }
}

// 04 霓虹港风：满版夜雨街景（青绿夜色、红绿霓虹光斑、亮窗、侧脸），右边红色霓虹灯牌竖排大字，左上黄色霓虹小字 + 青色西文，底部电影字幕式的黄字 + 英文
const neonHK: CoverPresetDef = {
  id: 'cv-n04',
  name: '夜色温柔',
  style: '霓虹港风',
  tags: ['dark', 'story', 'note'],
  ref: NOTE,
  build: (b) => {
    const glow = (color: string) => ({ shadow: 2.2, shadowColor: color, sy: 0 })
    return makeSpec(b, {
      bg: '#06201e',
      photo: scene(
        {
          sky: ['#051816', '#0a2624', '#0e302c', '#071412'],
          glow: [
            { x: 0.78, y: 0.32, r: 0.35, color: 'rgba(255,40,60,0.35)' },
            { x: 0.18, y: 0.62, r: 0.4, color: 'rgba(40,220,160,0.25)' }
          ],
          skyline: { y: 0.92, h: 0.55, color: '#06120f', seed: 13, lit: ['#ffd27a', '#7affc8', '#ff8a6a'], litRate: 0.12 },
          bokeh: { colors: ['#ff3a4a', '#2affc0', '#ffd24a', '#ff8a2a'], n: 46, seed: 6, r: [0.01, 0.04], y: [0.2, 1], blur: 10, opacity: 0.6 },
          rain: { n: 70, seed: 9, color: 'rgba(200,255,240,0.3)', angle: 100, len: [0.03, 0.07] },
          figures: [{ kind: 'profile', ...spot(b, 38, 62, 88, { k: 0.38, grow: true }), tone: ['#1c3430', '#05100e'], rim: 'rgba(255,90,100,0.75)' }],
          vignette: 0.5
        },
        ...boardPx(b)
      ),
      layers: [
        rect(b, { name: '灯牌', x: 74, y: 12, w: 18, h: 64, r: 1, fill: 'rgba(30,0,6,0.45)', stroke: '#ff3a4a', sw: 0.6, ...glow('#ff2a3a') }),
        text(b, '夜\n色\n温\n柔', { name: '灯牌大字', x: 83, y: 44, size: 12, weight: 900, color: '#ffe2e2', stroke: '#ff3a4a', sw: 0.6, lh: 1.12, ...glow('#ff2a3a') }),
        text(b, '九十年代的浪漫', { name: '小标题', x: 7, y: 12, pin: 'left', size: 4.2, fitW: 30, weight: 900, color: '#ffe066', ...glow('#ffb020') }),
        text(b, 'MIDNIGHT MEMORIES', { name: '西文', x: 7, y: 19, pin: 'left', size: 3.6, fitW: 34, font: 'cormorant', weight: 500, italic: true, color: '#9affe0', ...glow('#20e0a0') }),
        band(b, { y: 100, y2: NOTE, a: 'b', fill: 'rgba(4,14,12,0)', fill2: 'rgba(4,14,12,0.7)' }),
        text(b, '「 有些人，一转身就是一辈子 」', { name: '字幕', x: 50, y: 117, a: 'b', size: 4.6, fitW: 72, weight: 700, color: '#ffe066', stroke: '#000000', sw: 0.35 }),
        text(b, 'Some people, once gone, are gone for good.', { name: '英文字幕', x: 50, y: 124, a: 'b', size: 2.6, fitW: 54, weight: 500, color: '#f2f2f2', stroke: '#000000', sw: 0.2 })
      ]
    })
  }
}

/** 像素小人 / 爱心 / 金币（像素画，见 kit.pixelArt） */
const HERO = ['...hhhh...', '..hhhhhh..', '..hskskh..', '..ssssss..', '...ssss...', '..cccccc..', '.cccccccc.', 's.cccccc.s', '..pppppp..', '..pp..pp..', '..pp..pp..', '.bbb..bbb.']
const HERO_COLORS: Record<string, string> = { h: '#3a2418', s: '#f2c8a0', k: '#141414', c: '#e8382a', p: '#2a5ad8', b: '#141414' }
const HEART = ['.rr.rr.', 'rrrrrrr', 'rrrrrrr', '.rrrrr.', '..rrr..', '...r...']
const COIN = ['.yyy.', 'yyoyy', 'yyoyy', 'yyoyy', '.yyy.']

/** 一片随机的小方块（像素星星 / 泥土里的颗粒，局部坐标） */
function squaresD(seed: number, n: number, w: number, h: number, size: number): string {
  const r = rand(seed)
  let d = ''
  for (let i = 0; i < n; i += 1) d += `M${n2(r() * w)} ${n2(r() * h)}h${n2(size)}v${n2(size)}h${n2(-size)}Z`
  return d
}

// 05 像素闯关：深蓝底 + 像素格和星星，顶上血条（三颗像素心）、金币、等级，像素字大标题 + 黄色「第 1 天」，白框游戏画面（照片）+「LEVEL UP!」，像素草地和小人，开始提示
const pixelQuest: CoverPresetDef = {
  id: 'cv-n05',
  name: '自律打卡 第1天',
  style: '像素闯关',
  tags: ['fire', 'note'],
  ref: NOTE,
  build: (b) => {
    const pix = { font: 'pixel', weight: 400 }
    const hard = (color: string) => ({ shadow: 0, shadowColor: color, sx: 0.8, sy: 0.8 })
    const win: BoxOpt = { x: 11.4, y: 51.4, w: 77.2, h: 41.2, a: 'c' }
    const hero = pixelArt(HERO, 0, 0, 1.6)
    const heart = (x: number, empty: boolean) =>
      path(b, pixelArt(HEART, 0, 0, 0.7).r ?? '', { name: empty ? '血条（空）' : '血条', x, y: 5.4, w: 4.9, h: 4.2, vb: [4.9, 4.2], fill: empty ? '#4a2a4a' : '#ff3a4a', locked: true })
    return makeSpec(b, {
      bg: '#14163a',
      layers: [
        fullPath(b, gridLinesD([0, 0, 100, b.H], 4), { name: '像素格', stroke: 'rgba(255,255,255,0.05)', sw: 0.1 }),
        path(b, squaresD(3, 40, 100, 50, 0.7), { name: '像素星星', x: 0, y: 0, w: 100, h: 50, vb: [100, 50], fill: 'rgba(255,255,255,0.7)', locked: true }),
        text(b, 'HP', { name: '血条字', x: 6, y: 7.5, pin: 'left', size: 3.6, color: '#ffffff', ...pix }),
        heart(13, false),
        heart(19, false),
        heart(25, true),
        path(b, pixelArt(COIN, 0, 0, 0.8).y ?? '', { name: '金币', x: 66, y: 5.5, w: 4, h: 4, vb: [4, 4], fill: '#ffd84a', locked: true }),
        path(b, pixelArt(COIN, 0, 0, 0.8).o ?? '', { name: '金币（中间）', x: 66, y: 5.5, w: 4, h: 4, vb: [4, 4], fill: '#e08a1a', locked: true }),
        text(b, '×999', { name: '金币数', x: 71, y: 7.5, pin: 'left', size: 3.4, color: '#ffffff', ...pix }),
        text(b, 'LV.01', { name: '等级', x: 94, y: 7.5, pin: 'right', size: 3.6, color: '#ffd84a', ...pix }),
        text(b, '自律打卡', { name: '主标题', x: 50, y: 25, size: 14, fitW: 76, color: '#ffffff', ...pix, ...hard('#7a3cff') }),
        text(b, '第 1 天', { name: '副标题', x: 50, y: 39, size: 8, fitW: 34, color: '#ffd84a', ...pix, ...hard('#c0390a') }),
        rect(b, { name: '画面外框', x: 9, y: 49, w: 82, h: 46, a: 'c', fill: '#000000' }),
        rect(b, { name: '画面白框', x: 10, y: 50, w: 80, h: 44, a: 'c', fill: '#ffffff' }),
        photo(
          b,
          scene(
            {
              sky: ['#6ab8ff', '#a8d8ff', '#e0f2ff'],
              clouds: { color: '#ffffff', y: 0.3, n: 6, seed: 4, opacity: 0.9 },
              ground: { y: 0.72, top: '#5ac85a', bottom: '#3a9a3a' },
              figures: [{ kind: 'stand', x: 0.5, y: 0.95, h: 0.78, tone: ['#3a3040', '#e8382a'], rim: 'rgba(255,255,255,0.6)' }]
            },
            ...slotPx(b, win)
          ),
          { name: '游戏画面（照片）', ...win }
        ),
        text(b, 'LEVEL UP!', { name: '升级角标', x: 76, y: 52, a: 'c', size: 4.4, fitW: 20, color: '#ffd84a', bg: '#e8382a', pad: 1.2, r: 0, rot: -6, ...pix }),
        rect(b, { name: '草地', x: 0, y: 118.3, w: 100, h: 3, a: 'b', fill: '#3ac850' }),
        band(b, { name: '泥土', y: 121.3, y2: NOTE, a: 'b', fill: '#8a5a2a' }),
        path(b, squaresD(8, 26, 100, 12, 1.2), { name: '泥土颗粒', x: 0, y: 121.3, w: 100, h: 12, a: 'b', vb: [100, 12], fill: '#6a4220', locked: true }),
        ...Object.entries(hero).map(([ch, d]) =>
          path(b, d, { name: `像素小人（${ch}）`, x: 12, y: 99.1, w: 16, h: 19.2, a: 'b', vb: [16, 19.2], fill: HERO_COLORS[ch] ?? '#ffffff', locked: true })
        ),
        path(b, pixelArt(COIN, 0, 0, 1).y ?? '', { name: '金币', x: 33, y: 104, w: 5, h: 5, a: 'b', vb: [5, 5], fill: '#ffd84a', locked: true }),
        text(b, 'PRESS START ▶ 开始挑战', { name: '开始提示', x: 63, y: 111, a: 'b', size: 3.6, fitW: 52, color: '#ffffff', ...pix, ...hard('#14163a') })
      ]
    })
  }
}

// 06 点阵手账：米白点阵纸，手写体两行标题 + 粉色笔刷下划线，右上日期和黄色圆贴纸，一大一小两张斜贴的照片（各一截和纸胶带），几处手绘涂鸦，底部一排彩色小标签
const journal: CoverPresetDef = {
  id: 'cv-n06',
  name: '我的独居周末日记',
  style: '点阵手账',
  tags: ['vlog', 'daily', 'warm', 'note'],
  ref: NOTE,
  build: (b) => {
    const ink = '#3a3330'
    const bigFrame = { x: 7, y: 33, w: 60, h: 47, a: 'c' as const, rot: -3 }
    const bigPic: BoxOpt = { x: 8.6, y: 34.6, w: 56.8, h: 43.8, a: 'c', rot: -3 }
    const smallFrame = { x: 56, y: 66, w: 37, h: 31, a: 'c' as const, rot: 6 }
    const smallPic: BoxOpt = { x: 57.5, y: 67.5, w: 34, h: 28, a: 'c', rot: 6 }
    return makeSpec(b, {
      bg: '#faf6ee',
      layers: [
        fullPath(b, gridDotsD(2.5, 2.5, 20, Math.ceil(b.H / 5), 5, 0.2), { name: '点阵', fill: 'rgba(120,110,100,0.35)' }),
        brush(b, { name: '粉色下划线', x: 7, y: 25.5, w: 40, h: 3.2, rot: -2, fill: 'rgba(255,150,170,0.6)', seed: 3, locked: true }),
        text(b, '我的独居\n周末日记', { name: '主标题', x: 8, y: 16.5, pin: 'left', size: 9.5, fitW: 40, font: 'kuaile', weight: 400, color: ink, lh: 1.22 }),
        text(b, '2026.11.01  SAT.', { name: '日期', x: 93, y: 7, pin: 'right', size: 2.6, fitW: 24, ls: 0.15, font: 'mono', weight: 600, color: '#8a7a6a' }),
        ellipse(b, { name: '圆贴纸', x: 74, y: 12, w: 17, fill: '#ffd84a', shadow: 0.6, shadowColor: 'rgba(0,0,0,0.2)' }),
        text(b, 'HAPPY\nDAY', { name: '贴纸字', x: 82.5, y: 20.5, size: 3.2, fitW: 10, font: 'kuaile', weight: 400, color: ink, lh: 1.1, rot: 10 }),
        rect(b, { name: '相纸（大）', ...bigFrame, fill: '#ffffff', shadow: 1.2, shadowColor: 'rgba(60,40,20,0.25)', sy: 0.4 }),
        photo(
          b,
          scene(
            {
              sky: ['#f2e6d6', '#e6d4bc', '#cdb494'],
              glow: [{ x: 0.25, y: 0.3, r: 0.45, color: 'rgba(255,250,240,0.9)' }],
              rays: { color: 'rgba(255,250,236,0.4)', n: 3, seed: 7, angle: 22 },
              ground: { y: 0.8, top: '#c49a6a', bottom: '#9a744a' },
              things: [{ kind: 'plant', x: 0.14, y: 0.8, h: 0.4, color: '#efe6d8', color2: '#c8b8a0' }],
              figures: [{ kind: 'sitBack', x: 0.6, y: 0.86, h: 0.58, tone: ['#4a3a30', '#c8b8a0'], rim: 'rgba(255,250,240,0.6)' }]
            },
            ...slotPx(b, bigPic)
          ),
          { name: '照片（大）', ...bigPic }
        ),
        rect(b, { name: '和纸胶带（粉）', x: 27, y: onTop(b, bigFrame, 0.5, 5), w: 20, h: 5, a: 'c', rot: -10, fill: 'rgba(255,170,190,0.75)' }),
        rect(b, { name: '相纸（小）', ...smallFrame, fill: '#ffffff', shadow: 1.2, shadowColor: 'rgba(60,40,20,0.25)', sy: 0.4 }),
        photo(
          b,
          scene(
            {
              sky: ['#f6efe4', '#ecdcc4'],
              ground: { y: 0.55, top: '#d8b88e', bottom: '#b8946a' },
              things: [{ kind: 'cup', x: 0.5, y: 0.92, h: 0.6, color: '#f4efe8', color2: '#c8bcaa', accent: '#8a5a34' }]
            },
            ...slotPx(b, smallPic)
          ),
          { name: '照片（小）', ...smallPic }
        ),
        rect(b, { name: '和纸胶带（绿）', x: 65, y: onTop(b, smallFrame, 0, 5), w: 18, h: 5, a: 'c', rot: 14, fill: 'rgba(150,220,200,0.78)' }),
        icon(b, 'sparkleLine', { name: '涂鸦', cx: 88, cy: 42, a: 'c', size: 7, color: '#e8a040', sw: 0.35 }),
        icon(b, 'heartLine', { name: '涂鸦', cx: 12, cy: 90, a: 'c', size: 6, color: '#ff7a90', sw: 0.4 }),
        icon(b, 'arrowHand', { name: '涂鸦', cx: 44, cy: 92, a: 'c', size: 9, color: ink, sw: 0.35, rot: 30 }),
        text(b, 'cozy~', { name: '手写英文', x: 26, y: 99, a: 'c', size: 5.4, font: 'dafoe', weight: 400, color: ink }),
        ...pills(
          b,
          [
            { t: '独居', bg: '#ffd6de', color: ink },
            { t: '做饭', bg: '#d8f0e6', color: ink },
            { t: '读书', bg: '#ffe9a8', color: ink },
            { t: '发呆', bg: '#dbe6ff', color: ink }
          ],
          { x: 8, y: 120, a: 'b', size: 3.4, font: 'kuaile', weight: 400, pad: 1.2, r: 3, gap: 1.2 }
        )
      ]
    })
  }
}

// 07 弥散光玻璃：淡紫底 + 四团弥散的彩色光，中间一张半透明磨砂玻璃卡片（左上圆头像 + 西文名），渐变西文大数字「2026」、黑色粗字、小字、三个白色小胶囊
const glassPlan: CoverPresetDef = {
  id: 'cv-n07',
  name: '2026 年度计划',
  style: '弥散光玻璃',
  tags: ['zen', 'know', 'note'],
  ref: NOTE,
  build: (b) => {
    const ink = '#2a2450'
    const avatar: BoxOpt = { x: 16, y: 33.5, w: 10, a: 'c' }
    const blob = (x: number, y: number, w: number, color: string, a: 't' | 'c' | 'b' = 'c') =>
      ellipse(b, { name: '弥散光', x, y, w, a, fill: color, fill2: color.replace(/[\d.]+\)$/, '0)'), radial: true })
    return makeSpec(b, {
      bg: '#eef0fb',
      layers: [
        blob(-22, -12, 84, 'rgba(160,120,255,0.75)', 't'),
        blob(44, 4, 78, 'rgba(255,140,190,0.7)', 't'),
        blob(-14, 70, 82, 'rgba(100,210,255,0.6)'),
        blob(46, 84, 72, 'rgba(255,190,120,0.6)', 'b'),
        text(b, 'NEW YEAR · NEW ME', { name: '小标题', x: 50, y: 13, size: 3, fitW: 40, ls: 0.4, font: 'unbounded', weight: 800, color: '#4a3a8a' }),
        rect(b, { name: '玻璃卡片', x: 10, y: 27, w: 80, h: 78, a: 'c', r: 4, fill: 'rgba(255,255,255,0.42)', stroke: 'rgba(255,255,255,0.9)', sw: 0.3, shadow: 3, shadowColor: 'rgba(80,60,160,0.2)' }),
        photo(
          b,
          scene({ sky: ['#d8d0f4', '#b8b0e8'], figures: [{ kind: 'bust', x: 0.5, y: 1.05, h: 0.9, tone: ['#4a3a6a', '#8a7ac0'] }] }, ...slotPx(b, avatar)),
          { name: '头像（圆形）', ...avatar, circle: true, stroke: '#ffffff', sw: 0.4 }
        ),
        text(b, 'MY PLAN', { name: '西文名', x: 29, y: 36.5, a: 'c', pin: 'left', size: 3, fitW: 14, ls: 0.3, font: 'unbounded', weight: 800, color: '#4a3a8a' }),
        text(b, '@你的名字', { name: '署名', x: 29, y: 41, a: 'c', pin: 'left', size: 2.4, weight: 600, color: '#6a5aa0' }),
        text(b, '2026', { name: '大数字', x: 50, y: 60, a: 'c', size: 20, fitW: 64, font: 'unbounded', weight: 800, color: '#7a4aff', color2: '#2a8aff' }),
        text(b, '年度计划', { name: '主标题', x: 50, y: 77, a: 'c', size: 11, fitW: 48, weight: 900, color: ink }),
        text(b, '一年后的你，会感谢现在的自己', { name: '副标题', x: 50, y: 87, a: 'c', size: 3.6, fitW: 56, weight: 600, color: '#4a4470' }),
        ...['健康', '成长', '财富'].map((t, i) =>
          text(b, t, {
            name: `小胶囊 ${i + 1}`,
            x: spread(3, 32, 68)[i] ?? 50,
            y: 96,
            a: 'c',
            size: 3.4,
            weight: 800,
            color: '#4a3a8a',
            bg: 'rgba(255,255,255,0.75)',
            pad: 1.2,
            r: 3,
            bgStroke: '#ffffff',
            bgSw: 0.2
          })
        ),
        text(b, '— 立个 flag，从今天开始 —', { name: '底部文字', x: 50, y: 122, a: 'b', size: 3.2, fitW: 40, weight: 600, color: '#4a4470' })
      ]
    })
  }
}

// 08 空心大数字：米白底，顶上字距拉开的西文 + 短线，正中一个超大的空心数字「30」，抠图人像（捧着书）压在数字上，左下宋体两行、一行小字、打卡进度条
const bigNumber: CoverPresetDef = {
  id: 'cv-n08',
  name: '30天 读完一本书',
  style: '空心大数字',
  tags: ['zen', 'know', 'note'],
  ref: NOTE,
  build: (b) => {
    const ink = '#1c1a16'
    const person: BoxOpt = { x: 38, y: 30, w: 62, y2: NOTE, a: 'c', a2: 'b' }
    return makeSpec(b, {
      bg: '#f3f0e8',
      layers: [
        text(b, 'READING CHALLENGE', { name: '西文小字', x: 50, y: 7, size: 2.8, fitW: 46, ls: 0.6, weight: 700, color: ink }),
        line(b, { x1: 40, y1: 11, x2: 60, y2: 11, color: ink, sw: 0.2 }),
        // Anton 的数字压在基线上、比文字框中心高一截：框中心放低一点，数字落在 y 18 ~ 80 上下
        text(b, '30', { name: '空心大数字', x: 50, y: 58, a: 'c', size: 80, fitW: 76, font: 'anton', weight: 400, color: 'rgba(0,0,0,0)', stroke: ink, sw: 0.45 }),
        photo(
          b,
          scene(
            {
              sky: [],
              things: [{ kind: 'openBook', x: 0.42, y: 0.98, h: 0.3, color: '#fbf6ec', color2: '#d8c8aa', front: true }],
              figures: [{ kind: 'bust', x: 0.5, y: 1.0, h: 0.86, tone: ['#3a2e28', '#c8b8a0'], rim: 'rgba(255,255,255,0.6)' }]
            },
            ...slotPx(b, person)
          ),
          { name: '人像（抠图 PNG 效果最好）', ...person, fit: 'contain' }
        ),
        text(b, '天，读完\n一本书', { name: '主标题', x: 7, y: 96, a: 'b', pin: 'left', size: 10, fitW: 40, font: 'serif', weight: 900, color: ink, lh: 1.25 }),
        text(b, '每天 20 页 · 打卡第 1 天', { name: '副标题', x: 7, y: 112, a: 'b', pin: 'left', size: 3.4, fitW: 34, weight: 600, color: '#4a4640' }),
        rect(b, { name: '进度条底', x: 7, y: 117.2, w: 34, h: 1.6, a: 'b', r: 0.8, fill: 'rgba(0,0,0,0.12)' }),
        rect(b, { name: '进度条', x: 7, y: 117.2, w: 4, h: 1.6, a: 'b', r: 0.8, fill: ink }),
        text(b, '1 / 30', { name: '进度', x: 43, y: 118, a: 'b', pin: 'left', size: 2.6, weight: 700, color: ink })
      ]
    })
  }
}

// 09 波普网点：明黄底，右上红色网点、左下蓝色网点，左上红色爆炸星托着白色描黑的「哇！」，抠图人像描白边，白色对话气泡，底部黑色斜切牌子
const popArt: CoverPresetDef = {
  id: 'cv-n09',
  name: '哇！这也太好吃了吧',
  style: '波普网点',
  tags: ['fire', 'warm', 'note'],
  ref: NOTE,
  build: (b) => {
    const ink = '#141414'
    const person: BoxOpt = { x: 36, y: 30, w: 64, y2: NOTE, a: 'c', a2: 'b' }
    return makeSpec(b, {
      bg: '#ffd400',
      layers: [
        fullPath(b, halftoneD([40, 0, 100, 60], 3, 1.15, [100, 0], 62), { name: '红色网点', fill: '#ff4a2a', opacity: 0.85 }),
        fullPath(b, halftoneD([0, b.H - 60, 60, b.H], 3, 1.05, [0, b.H], 58), { name: '蓝色网点', fill: '#2a6aff', opacity: 0.75 }),
        path(b, starburstD(14, 26, 40, 3), { name: '爆炸星', x: 2, y: 4, w: 62, h: 62, vb: [80, 80], fill: '#ff3a2a', stroke: ink, sw: 0.6, locked: true }),
        text(b, '哇！', { name: '主标题', x: 33, y: 35, size: 22, fitW: 38, weight: 900, italic: true, color: '#ffffff', stroke: ink, sw: 0.9, rot: -8, shadow: 0, shadowColor: ink, sx: 1.2, sy: 1.2 }),
        photo(
          b,
          scene({ sky: [], figures: [{ kind: 'bust', x: 0.56, y: 1.0, h: 0.9, tone: ['#4a3028', '#e8382a'], rim: 'rgba(255,255,255,0.5)' }] }, ...slotPx(b, person)),
          { name: '人像（换图后点「抠图」）', ...person, fit: 'contain', edge: '#ffffff', ew: 1.2 }
        ),
        path(b, 'M4 0H56C58 0 60 2 60 4V22C60 24 58 26 56 26H22L12 34L14 26H4C2 26 0 24 0 22V4C0 2 2 0 4 0Z', {
          name: '对话气泡',
          x: 4,
          y: 70,
          w: 52,
          h: 29.5,
          a: 'c',
          vb: [60, 34],
          fill: '#ffffff',
          stroke: ink,
          sw: 0.6,
          locked: true
        }),
        text(b, '这也太好吃\n了吧！！', { name: '气泡文字', x: 30, y: 81.3, a: 'c', size: 7, fitW: 40, weight: 900, color: ink, lh: 1.15 }),
        icon(b, 'sparkle', { name: '闪光', cx: 90, cy: 52, a: 'c', size: 6, color: '#ffffff' }),
        icon(b, 'sparkle', { name: '闪光', cx: 8, cy: 104, a: 'c', size: 4, color: '#ffffff' }),
        text(b, '探店 · 第 08 家', { name: '黑色牌子', x: 30, y: 122, a: 'b', size: 4.4, fitW: 30, weight: 900, color: '#ffd400', bg: ink, pad: 1.6, skew: -12 })
      ]
    })
  }
}

// 10 胶片底片：黑底，上半一张橙调夏日照片（右下橙色日期戳），中间一条三格胶片（三张小照片 + 边上的帧号），底部衬线白字、等宽小字、一行小字
const filmSummer: CoverPresetDef = {
  id: 'cv-n10',
  name: '胶片里的夏天',
  style: '胶片底片',
  tags: ['zen', 'story', 'note'],
  ref: NOTE,
  build: (b) => {
    const top: BoxOpt = { x: 0, y: 0, w: 100, y2: 64, a2: 'c' }
    const stripH = 26
    const fw = (100 - stripH * 0.12 * 4) / 3
    const frames = [0, 1, 2].map((i) => stripH * 0.12 + i * (fw + stripH * 0.12))
    const frameBox = (fx: number): BoxOpt => ({ x: fx - 0.3, y: 70 + stripH * 0.24 - 0.3, w: fw + 0.6, h: stripH * 0.52 + 0.6, a: 'c' })
    const shot = (sky: string[], kind: 'stand' | 'bust' | 'cup'): string =>
      scene(
        {
          sky,
          glow: [{ x: 0.7, y: 0.3, r: 0.4, color: 'rgba(255,230,180,0.6)' }],
          ...(kind === 'cup'
            ? { things: [{ kind: 'glass' as const, x: 0.5, y: 0.98, h: 0.8, color: '#ffb05a', color2: '#e8602a' }] }
            : { figures: [{ kind, x: 0.5, y: 1.02, h: 0.9, tone: ['#3a2a22', '#c88a5a'] as [string, string] }] })
        },
        ...slotPx(b, frameBox(0))
      )
    return makeSpec(b, {
      bg: '#111111',
      layers: [
        photo(
          b,
          scene(
            {
              sky: ['#5ab8d8', '#9ad4e6', '#e8f0e4'],
              sun: { x: 0.78, y: 0.2, r: 0.04, color: '#fff6dc', halo: 'rgba(255,240,200,0.5)' },
              water: { y: 0.6, top: '#3a9ac0', bottom: '#2a6a8a', shine: 'rgba(255,250,230,0.7)', sunX: 0.78 },
              ground: { y: 0.8, top: '#f0dcb4', bottom: '#d8b88a' },
              figures: [{ kind: 'stand', x: 0.36, y: 0.96, h: 0.6, tone: ['#3a2a22', '#f4e4c8'], rim: 'rgba(255,250,230,0.6)' }]
            },
            ...slotPx(b, top)
          ),
          { name: '照片（大）', ...top }
        ),
        rect(b, { name: '胶片橙调', ...top, fill: '#f0a050', blend: 'multiply', opacity: 0.28 }),
        fullImage(grain(540, Math.round((540 * b.H) / 100), { alpha: 0.22, freq: 0.95, seed: 8 }), { name: '颗粒', blend: 'overlay' }),
        text(b, "'26  11  01", { name: '日期戳', x: 93, y: 58, a: 'c', pin: 'right', size: 3.6, fitW: 20, font: 'mono', weight: 600, color: '#ff8a2a', shadow: 1, shadowColor: '#ff5a1a', sy: 0 }),
        photo(b, shot(['#e8c088', '#c88a5a'], 'bust'), { name: '胶片 1', ...frameBox(frames[0] ?? 0) }),
        photo(b, shot(['#9ad4e6', '#5ab8d8'], 'stand'), { name: '胶片 2', ...frameBox(frames[1] ?? 0) }),
        photo(b, shot(['#f4e2c0', '#e8c08a'], 'cup'), { name: '胶片 3', ...frameBox(frames[2] ?? 0) }),
        path(b, filmD(100, stripH, 3), { name: '胶片条', x: 0, y: 70, w: 100, h: stripH, a: 'c', vb: [100, stripH], rule: 'evenodd', fill: '#1a1816', locked: true }),
        text(b, '▸ 12A          13          13A', { name: '帧号', x: 6, y: 71.6, a: 'c', pin: 'left', size: 1.8, font: 'mono', weight: 600, color: '#e08a2a' }),
        text(b, 'FILM 400', { name: '片基字', x: 94, y: 94.4, a: 'c', pin: 'right', size: 1.8, font: 'mono', weight: 600, color: '#e08a2a' }),
        text(b, '胶片里的夏天', { name: '主标题', x: 50, y: 108, a: 'b', size: 9, fitW: 60, font: 'serif', weight: 600, color: '#f4ece0' }),
        text(b, 'FILM 400  ·  36 EXP  ·  SUMMER', { name: '等宽小字', x: 50, y: 117, a: 'b', size: 2.4, fitW: 50, ls: 0.2, font: 'mono', weight: 600, color: '#b0a090' }),
        text(b, '那年夏天的风，吹到了现在', { name: '副标题', x: 50, y: 125, a: 'b', size: 3, fitW: 40, weight: 600, color: '#d8d0c4' })
      ]
    })
  }
}

// 11 登机牌：满版云海上的蓝天（一架白色客机 + 虚线航迹），左上白色粗字两行 + 西文小字，下面一张白色登机牌（蓝色抬头、出发 → 到达、日期座位登机口、虚线撕口、条形码）
const boardingPass: CoverPresetDef = {
  id: 'cv-n11',
  name: '一个人的旅行计划',
  style: '登机牌',
  tags: ['story', 'travel', 'note'],
  ref: NOTE,
  build: (b) => {
    const ink = '#1a2430'
    const blue = '#1f6fd8'
    const label = { size: 2.2, weight: 600, color: '#7a8a9a' }
    const value = { size: 3.6, weight: 900, color: ink }
    const cols = [
      { k: '日期', v: '2026.11.01', x: 11 },
      { k: '座位', v: '01A', x: 33 },
      { k: '登机口', v: 'G7', x: 48 }
    ]
    return makeSpec(b, {
      bg: '#a8d2f2',
      photo: scene(
        {
          sky: ['#4a9ae0', '#86c2f0', '#cfe6f8', '#f2f8fc'],
          glow: [{ x: 0.8, y: 0.15, r: 0.35, color: 'rgba(255,255,255,0.75)' }],
          clouds: { color: '#ffffff', y: 0.6, n: 16, seed: 5, opacity: 0.95, spread: 0.3 }
        },
        ...boardPx(b)
      ),
      layers: [
        fullImage(scene({ sky: [], clouds: { color: '#ffffff', y: 0.92, n: 14, seed: 11, opacity: 0.95, spread: 0.18 } }, ...boardPx(b)), { name: '云海' }),
        fullPath(b, dottedD([[18, 44], [36, 38], [52, 31], [64, 26]], 2.4, 0.35), { name: '航迹', fill: 'rgba(255,255,255,0.85)' }),
        icon(b, 'airplane', { name: '客机', cx: 74, cy: 21, size: 18, rot: -22, color: '#ffffff', shadow: 1.2, shadowColor: 'rgba(30,80,140,0.35)' }),
        text(b, '一个人的\n旅行计划', { name: '主标题', x: 7, y: 21, pin: 'left', size: 10, fitW: 42, weight: 900, color: '#ffffff', lh: 1.2, shadow: 1.6, shadowColor: 'rgba(20,60,120,0.5)' }),
        text(b, 'ONE-WAY TICKET TO SOMEWHERE', { name: '西文小字', x: 7, y: 36, pin: 'left', size: 2.2, fitW: 40, ls: 0.15, font: 'unbounded', weight: 800, color: '#ffffff', shadow: 0.8, shadowColor: 'rgba(20,60,120,0.5)' }),
        rect(b, { name: '登机牌', x: 6, y: 64, w: 88, h: 56, a: 'b', r: 3, fill: '#ffffff', shadow: 2.4, shadowColor: 'rgba(20,60,120,0.3)' }),
        rect(b, { name: '抬头', x: 6, y: 64, w: 88, h: 9, a: 'b', r: 3, fill: blue }),
        rect(b, { name: '抬头（下沿）', x: 6, y: 69, w: 88, h: 4, a: 'b', fill: blue }),
        text(b, 'BOARDING PASS · 登机牌', { name: '抬头文字', x: 10, y: 68.5, a: 'b', pin: 'left', size: 3, fitW: 34, ls: 0.15, weight: 900, color: '#ffffff' }),
        icon(b, 'airplane', { name: '小飞机', cx: 88, cy: 68.5, a: 'b', size: 4, color: '#ffffff' }),
        text(b, 'FROM', { name: '出发（标签）', x: 11, y: 79, a: 'b', pin: 'left', ...label }),
        text(b, '此刻', { name: '出发', x: 11, y: 87, a: 'b', pin: 'left', size: 8, font: 'serif', weight: 900, color: ink }),
        icon(b, 'airplane', { name: '航向', cx: 38, cy: 87, a: 'b', size: 6, color: blue }),
        text(b, 'TO', { name: '到达（标签）', x: 46, y: 79, a: 'b', pin: 'left', ...label }),
        text(b, '远方', { name: '到达', x: 46, y: 87, a: 'b', pin: 'left', size: 8, font: 'serif', weight: 900, color: ink }),
        ...cols.flatMap((c) => [
          text(b, c.k, { name: `${c.k}（标签）`, x: c.x, y: 100, a: 'b', pin: 'left', ...label }),
          text(b, c.v, { name: c.k, x: c.x, y: 105, a: 'b', pin: 'left', ...value })
        ]),
        text(b, '请于起飞前 30 分钟登机', { name: '小字', x: 11, y: 114, a: 'b', pin: 'left', size: 2.2, weight: 600, color: '#9aa6b2' }),
        path(b, dottedD([[0.5, 0], [0.5, 42]], 1.6, 0.25), { name: '撕口虚线', x: 69.5, y: 75, w: 1, h: 42, a: 'b', vb: [1, 42], fill: '#b8c4d0', locked: true }),
        path(b, barcodeD(16, 22, 5), { name: '条形码', x: 74, y: 77, w: 16, h: 22, a: 'b', vb: [16, 22], fill: ink, locked: true }),
        text(b, 'SEAT 01A', { name: '存根', x: 82, y: 104, a: 'b', size: 2.6, fitW: 13, weight: 900, color: ink }),
        text(b, '— 说走就走，世界很大 —', { name: '底部文字', x: 50, y: 127.5, a: 'b', size: 3, fitW: 36, weight: 700, color: '#2a5a9a' })
      ]
    })
  }
}

// 12 聊天对话：浅灰聊天页（顶栏：返回、名字、正在输入、更多），一左一右三条气泡和圆角头像、中间时间，下半压暗写白色两行大字 + 一行小字
const lateChat: CoverPresetDef = {
  id: 'cv-n12',
  name: '凌晨三点 他发来一句话',
  style: '聊天对话',
  tags: ['story', 'note'],
  ref: NOTE,
  build: (b) => {
    const ink = '#1a1a1a'
    const avatar = (male: boolean): string =>
      scene(
        { sky: male ? ['#9ab0c8', '#6a809a'] : ['#f2c8c8', '#d89a9a'], figures: [{ kind: male ? 'bustMale' : 'bust', x: 0.5, y: 1.08, h: 0.95, tone: ['#3a3434', '#1a1818'] }] },
        ...slotPx(b, { x: 0, y: 0, w: 8 })
      )
    const bubble = { a: 'c' as const, size: 4, weight: 600, color: ink, pad: 2, r: 1.2, lh: 1.4 }
    return makeSpec(b, {
      bg: '#ededed',
      layers: [
        rect(b, { name: '顶栏', x: 0, y: 0, w: 100, h: 13, fill: '#f7f7f7' }),
        line(b, { x1: 0, y1: 13, x2: 100, y2: 13, color: 'rgba(0,0,0,0.08)', sw: 0.12 }),
        text(b, '03:12', { name: '时间', x: 6, y: 3.2, pin: 'left', size: 2.4, weight: 800, color: ink }),
        icon(b, 'chevronLeft', { name: '返回', cx: 6.5, cy: 8.6, size: 4, color: ink, sw: 0.55 }),
        text(b, '他', { name: '对方名字', x: 50, y: 7.6, size: 3.8, weight: 800, color: ink }),
        text(b, '对方正在输入…', { name: '正在输入', x: 50, y: 11, size: 2, weight: 500, color: '#8a8a8a' }),
        icon(b, 'more', { name: '更多', cx: 93, cy: 8.6, size: 3.6, color: ink }),
        photo(b, avatar(true), { name: '头像（他）', x: 5, y: 18, w: 8, a: 'c', r: 1.2 }),
        text(b, '睡了吗', { name: '消息 1', x: 16, y: 22, pin: 'left', bg: '#ffffff', ...bubble }),
        text(b, '凌晨 3:12', { name: '消息时间', x: 50, y: 33, a: 'c', size: 2.2, weight: 500, color: '#9a9a9a' }),
        photo(b, avatar(false), { name: '头像（我）', x: 87, y: 38, w: 8, a: 'c', r: 1.2 }),
        text(b, '还没，怎么了？', { name: '消息 2', x: 84, y: 42, pin: 'right', bg: '#95ec69', ...bubble }),
        photo(b, avatar(true), { name: '头像（他）2', x: 5, y: 52, w: 8, a: 'c', r: 1.2 }),
        text(b, '突然很想你\n我们……还能回到从前吗', { name: '消息 3', x: 16, y: 58.5, pin: 'left', bg: '#ffffff', ...bubble }),
        band(b, { y: 74, y2: NOTE, a: 'b', fill: 'rgba(16,16,16,0)', fill2: 'rgba(16,16,16,0.9)' }),
        text(b, '凌晨三点，\n他发来一句话', { name: '主标题', x: 7, y: 106, a: 'b', pin: 'left', size: 9.5, fitW: 56, weight: 900, color: '#ffffff', lh: 1.25 }),
        text(b, '真实故事 · 第 1 集 · 看到最后', { name: '副标题', x: 7, y: 123, a: 'b', pin: 'left', size: 3.2, fitW: 44, weight: 700, color: '#e8e8e8' })
      ]
    })
  }
}

export const SHEET14: CoverPresetDef[] = [checklist, bauhaus, newspaper, neonHK, pixelQuest, journal, glassPlan, bigNumber, popArt, filmSummer, boardingPass, lateChat]
