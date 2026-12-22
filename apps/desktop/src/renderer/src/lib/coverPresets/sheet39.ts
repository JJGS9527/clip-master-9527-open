/**
 * 封面预设 · 李多慧参考 · Vlog 拼贴（二）六款（横版 16:9，参考「参考/剪辑风格参考/李多慧」里的 YouTube 缩略图）：
 * 01 一周日常（WEEKLY VLOG | Spa date）：五条竖照片，接缝上一串彩色小花，顶上一行宽字距的白色宋体大字；
 * 02 我的一周（a week in my life vlog）：四格照片（健身、普拉提、菜市场、捧杯子的人），正中一行白色细字；
 * 03 生活切片（college vlog | days in my life）：四格暗调照片，上面压着白边抠图（包、人、毕业照的人、三文鱼吐司），右中白色斜体大字 + 三句星号小字；
 * 04 高效生活的几天（productive 72hr vlog）：左边包里的小物、正中对镜自拍的抠图人像、右边两张（实习、普拉提），顶上白色斜体大字 + 三句斜体小字；
 * 05 十一月 日记（weekly vlog | christmas shopping）：城市 + 卧室的底图上散着抠图（两盘吃的、遛狗的人、狗、写字的人），正中两行白色超粗字 + 三句手写小字；
 * 06 无限畅吃 亚洲美食（WE TRIED MICHELIN STAR FOOD FOR 24 HRS）：夜景前三个惊喜脸，左上红色圆章，右上定位针 + 城市名，底部两行白色斜体超粗字。
 *
 * 英文标题都换成中文；06 的圆章写「必吃榜」（不写评级机构的名字）。名字带「抠图」的格子换图后点「抠图」（人像 / 物件 / 美食 / 宠物分开）。
 */
import { item } from './batch5'
import { ellipse, icon, makeSpec, text, type CoverPresetDef } from './kit'
import { WIDE, bgArt, circ, glowAt, goods, rnd, rr, shot, who, style } from './ldh'
import type { Figure } from './art'

const girl = (x: number, h = 0.95, tone: [string, string] = ['#1a1414', '#d8ccc4'], y = 1.04): Figure => ({ kind: 'bust', x, y, h, tone })
const ITAL = style({ font: 'sans', weight: 900, italic: true, color: '#ffffff', shadow: 1.2, shadowColor: 'rgba(0,0,0,0.55)', sy: 0.3 })
const EDGE = { edge: '#ffffff', ew: 0.5 }

// ---------------------------------------------------------------------------
// 01 一周日常：五条竖照片（酒店大堂、穿搭全身、一盘汉堡、酒店招牌、自拍），第二条接缝上一串彩色小花，顶上宽字距白色宋体大字
// ---------------------------------------------------------------------------
const weekly: CoverPresetDef = {
  id: 'cv-ldi01',
  name: '一周日常',
  style: '五联竖图 · 宽字距宋体',
  tags: ['daily', 'vlog', 'travel', 'wide'],
  wide: true,
  build: (b) => {
    const w = 20
    return makeSpec(b, {
      bg: '#3a3028',
      photo: bgArt(b, [{ full: { sky: ['#3a3028'] } }]),
      layers: [
        shot(b, 1, { x: 0, y: 0, w, y2: WIDE }, ['#c8b090', '#8a6a4a'], { frag: rr(4, 20, 10, 10, 2, '#b8302a') + rr(-2, 36, 24, 8, 1, '#e8e4dc') + rr(-2, 44, 24, 14, 0, '#c86a4a') }),
        shot(b, 2, { x: w, y: 0, w, y2: WIDE }, ['#3a3a3a', '#2a2a2a'], { fig: { kind: 'stand', x: 0.45, y: 0.95, h: 0.8, tone: ['#2a1a14', '#e8d4b8'] } }),
        shot(b, 3, { x: w * 2, y: 0, w, y2: WIDE }, ['#2a3a5a', '#1a2a3a'], { frag: circ(10, 30, 8, '#1a1a1a') + circ(8, 26, 3.6, '#d8902a') + circ(12, 34, 3.6, '#d8902a') + circ(10, 40, 3.2, '#c87a2a') }),
        shot(b, 4, { x: w * 3, y: 0, w, y2: WIDE }, ['#6a8a5a', '#8a7a6a'], { frag: rr(2, 20, 18, 9, 0.5, '#e8d8a8') + rr(-2, 38, 24, 20, 0, '#b87a5a') }),
        shot(b, 5, { x: w * 4, y: 0, w, y2: WIDE }, ['#e8d84a', '#c8b83a'], { fig: girl(0.55, 1.2, ['#1a1210', '#e8e050'], 1.2) }),
        ...[6, 12, 19, 27, 35, 44, 51].map((y, i) => icon(b, 'flower', { name: '小花', cx: 38.6 + (i % 2) * 1.4, cy: y, size: 3.2, color: ['#f2a03a', '#e86a8a', '#f6d24a'][i % 3] ?? '#f2a03a' })),
        text(b, '一周日常', { name: '主标题', x: 50.5, y: 15.4, size: 7.4, ls: 4.6, font: 'serif', weight: 900, color: '#ffffff', shadow: 1.2, shadowColor: 'rgba(0,0,0,0.5)' })
      ]
    })
  }
}

// ---------------------------------------------------------------------------
// 02 我的一周：四格照片（左上健身的人、右上普拉提教室、左下菜市场、右下捧杯子的人），正中偏右一行白色细字
// ---------------------------------------------------------------------------
const myWeek: CoverPresetDef = {
  id: 'cv-ldi02',
  name: '我的一周',
  style: '四格拼贴 · 细字',
  tags: ['daily', 'vlog', 'wide'],
  wide: true,
  build: (b) => {
    const r = rnd(41)
    let veg = ''
    for (let row = 0; row < 4; row += 1) for (let i = 0; i < 14; i += 1) veg += circ(2 + i * 3.4 + (row % 2) * 1.6, 3 + row * 7, 1.6 + r() * 0.6, ['#3a8a3a', '#f2c42a', '#e84a2a', '#6a3a8a', '#2a6a2a'][Math.floor(r() * 5)] ?? '#3a8a3a')
    return makeSpec(b, {
      bg: '#e8e4dc',
      photo: bgArt(b, [{ full: { sky: ['#e8e4dc'] } }]),
      layers: [
        shot(b, 1, { x: 0, y: 0, w: 48.8, h: 28.8 }, ['#e8e2da', '#c8bcb0'], { fig: girl(0.45, 0.95, ['#5a3a28', '#f4f2ee']) }),
        shot(b, 2, { x: 48.8, y: 0, w: 51.2, h: 28.8 }, ['#2a2a30', '#1a1a1e'], { frag: rr(4, 16, 18, 3, 0.5, '#d8d8dc') + rr(28, 18, 18, 3, 0.5, '#d8d8dc'), fig: [{ kind: 'sit', x: 0.28, y: 0.62, h: 0.4, tone: ['#3a2a24', '#c8a888'] }, { kind: 'sit', x: 0.72, y: 0.66, h: 0.4, tone: ['#3a2a24', '#2a2a2a'] }] }),
        shot(b, 3, { x: 0, y: 28.8, w: 48.8, y2: WIDE }, ['#3a2a1a', '#2a1a0a'], { frag: veg }),
        shot(b, 4, { x: 48.8, y: 28.8, w: 51.2, y2: WIDE }, ['#c8a888', '#8a6a50'], { fig: girl(0.55, 1, ['#6a4a30', '#2a3a5a']), things: [{ kind: 'mug', x: 0.72, y: 0.95, h: 0.3, color: '#d8823a', color2: '#b8622a', front: true }] }),
        text(b, '我的一周', { name: '主标题', x: 63, y: 27.2, size: 4.6, ls: 0.3, font: 'sans', weight: 500, color: '#ffffff', shadow: 1, shadowColor: 'rgba(0,0,0,0.55)' })
      ]
    })
  }
}

// ---------------------------------------------------------------------------
// 03 生活切片：四格暗调照片，上面压着白边抠图（左边一只包、正中戴眼镜的人、右上穿学士服的人、右下三文鱼吐司），
// 右中白色斜体大字 + 三句白色星号小字
// ---------------------------------------------------------------------------
const slice: CoverPresetDef = {
  id: 'cv-ldi03',
  name: '生活切片',
  style: '白边抠图拼贴 · 斜体字',
  tags: ['daily', 'vlog', 'wide'],
  wide: true,
  build: (b) =>
    makeSpec(b, {
      bg: '#2a2420',
      photo: bgArt(b, [{ full: { sky: ['#2a2420'] } }]),
      layers: [
        shot(b, 1, { x: 0, y: 0, w: 33, y2: WIDE }, ['#6a5a4a', '#3a3028']),
        shot(b, 2, { x: 33, y: 0, w: 33.4, y2: WIDE }, ['#4a4a4e', '#2a2a2e']),
        shot(b, 3, { x: 66.4, y: 0, w: 33.6, h: 28 }, ['#d8d8dc', '#a8a8ac']),
        shot(b, 4, { x: 66.4, y: 28, w: 33.6, y2: WIDE }, ['#5a4a3a', '#3a2a20']),
        goods(b, { x: 0, y: 12, w: 32, h: 41, rot: -8 }, [{ sky: [], things: [item('handbag', '#a8784a', '#7a5030', '#c89a6a')] }], { label: '物件', ...EDGE }),
        who(b, { x: 33, y: 1, w: 32, y2: WIDE }, girl(0.5, 0.92, ['#141010', '#d8909a'], 0.9), EDGE),
        who(b, { x: 68, y: 0, w: 30, h: 28 }, { kind: 'bust', x: 0.42, y: 1.05, h: 0.95, tone: ['#141010', '#1a1a1e'] }, { n: 2, ...EDGE }),
        goods(b, { x: 66, y: 30, w: 34, h: 25 }, [{ sky: [], things: [item('plate', '#f2c8a0', '#f2783a', '#e8502a')] }], { label: '美食', ...EDGE }),
        text(b, '生活切片', { name: '主标题', x: 75, y: 27.4, size: 6.8, ...ITAL }),
        text(b, '*大学日常*', { name: '小字 1', x: 30.4, y: 11.6, size: 2.4, ...ITAL, weight: 700 }),
        text(b, '*毕业照*', { name: '小字 2', x: 65.5, y: 4, size: 2.4, ...ITAL, weight: 700 }),
        text(b, '*一个人住*', { name: '小字 3', x: 33, y: 43.6, size: 2.4, ...ITAL, weight: 700 })
      ]
    })
}

// ---------------------------------------------------------------------------
// 04 高效生活的几天：左边包里的小物、正中对镜自拍的抠图人像（白边）、右边两张（实习的人、普拉提器械），顶上白色斜体大字 + 三句斜体小字
// ---------------------------------------------------------------------------
const productive: CoverPresetDef = {
  id: 'cv-ldi04',
  name: '高效生活的几天',
  style: '白边人像 · 斜体字',
  tags: ['daily', 'vlog', 'wide'],
  wide: true,
  build: (b) =>
    makeSpec(b, {
      bg: '#3a3430',
      photo: bgArt(b, [{ full: { sky: ['#3a3430'] } }]),
      layers: [
        shot(b, 1, { x: 0, y: 0, w: 33, y2: WIDE }, ['#6a5a4e', '#3a2e26'], { things: [{ kind: 'handbag', x: 0.5, y: 0.98, h: 0.6, color: '#4a3a30', color2: '#2a2018', accent: '#8a6a50' }, { kind: 'teddy', x: 0.35, y: 0.55, h: 0.25, color: '#f4f2ee', color2: '#e8a0b0', accent: '#e84a5a' }] }),
        shot(b, 2, { x: 33, y: 0, w: 33.4, y2: WIDE }, ['#5a5a5a', '#3a3a3a']),
        shot(b, 3, { x: 66.4, y: 0, w: 33.6, h: 28 }, ['#d8dce0', '#b8bcc0'], { fig: girl(0.62, 0.9, ['#141010', '#f4f2ee']) }),
        shot(b, 4, { x: 66.4, y: 28, w: 33.6, y2: WIDE }, ['#c8b8a0', '#8a7a6a'], { frag: rr(2, 12, 30, 4, 1, '#e8e8ea') + rr(4, 16, 2, 10, 0, '#3a4a6a') + rr(26, 16, 2, 10, 0, '#3a4a6a') }),
        who(b, { x: 36, y: 6, w: 28, y2: WIDE }, girl(0.5, 0.88, ['#141010', '#f6f4f0'], 0.86), EDGE),
        text(b, '高效生活的几天', { name: '主标题', x: 49.5, y: 5.2, size: 5.6, ...ITAL }),
        text(b, '早上6点\n晨间流程', { name: '小字 1', x: 29, y: 28, size: 2.3, lh: 1.1, ...ITAL, weight: 700 }),
        text(b, '科技公司实习', { name: '小字 2', x: 75, y: 12.6, size: 2.3, ...ITAL, weight: 700 }),
        text(b, '保持运动', { name: '小字 3', x: 75, y: 41.6, size: 2.3, ...ITAL, weight: 700 })
      ]
    })
}

// ---------------------------------------------------------------------------
// 05 十一月 日记：城市 + 卧室的底图上散着抠图（左上两盘吃的、左下遛狗的人和狗、右边坐在床上写字的人），正中两行白色超粗字 + 三句手写小字
// ---------------------------------------------------------------------------
const novDiary: CoverPresetDef = {
  id: 'cv-ldi05',
  name: '十一月 日记',
  style: '散点抠图 · 超粗字',
  tags: ['daily', 'vlog', 'warm', 'wide'],
  wide: true,
  build: (b) => {
    const hand = style({ font: 'marker', weight: 400, color: '#ffffff', shadow: 0.8, shadowColor: 'rgba(0,0,0,0.5)', sy: 0.2 })
    return makeSpec(b, {
      bg: '#8a9aaa',
      photo: bgArt(b, [
        { full: { sky: ['#b8d0e8', '#c8d4dc', '#8a8a86'] } },
        rr(26, 2, 8, 32, 0, '#e8eef4') + rr(36, -3, 10, 38, 0, '#d8e0e8') + rr(-3, 34, 75, 26, 0, '#b8aca0') + rr(70, -3, 33, 64, 0, '#6a6460') + rr(72, 2, 12, 30, 0, '#4a3a30') +
          rr(56, 38, 47, 22, 2, '#f4f2ee') + rr(56, 44, 30, 16, 0, '#c84a4a', 'opacity="0.6"') + `<path d="M40 50L44 30L48 50Z" fill="#2a5a2a"/>` + circ(43, 36, 0.6, '#e84a4a') + circ(45, 42, 0.6, '#f6d24a')
      ]),
      layers: [
        goods(b, { x: 0, y: 0, w: 15, h: 14 }, [{ sky: [], things: [item('bowl', '#e8d4a8', '#c8a878', '#a8885a')] }], { label: '美食', n: 1 }),
        goods(b, { x: 1, y: 11, w: 15, h: 14 }, [{ sky: [], things: [item('plate', '#f4f2ee', '#c8a070', '#8a6a4a')] }], { label: '美食', n: 2 }),
        who(b, { x: 8, y: 28, w: 12, y2: WIDE }, { kind: 'stand', x: 0.5, y: 0.95, h: 0.92, tone: ['#2a2020', '#3a4a5a'] }),
        goods(b, { x: 20, y: 36, w: 16, h: 16 }, [{ sky: [], things: [item('dog', '#4a2a1a', '#2a1a0a', '#6a4a2a')] }], { label: '宠物' }),
        who(b, { x: 54, y: 18, w: 26, y2: WIDE }, { kind: 'bust', x: 0.5, y: 0.9, h: 0.78, tone: ['#141010', '#4a4a3a'] }, { n: 2 }),
        text(b, '十一月', { name: '第一行', x: 28, y: 18.4, pin: 'left', size: 8.4, font: 'sans', weight: 900, color: '#ffffff', shadow: 1.2, shadowColor: 'rgba(0,0,0,0.45)' }),
        text(b, '日记', { name: '第二行', x: 28, y: 26.4, pin: 'left', size: 8.4, font: 'sans', weight: 900, color: '#ffffff', shadow: 1.2, shadowColor: 'rgba(0,0,0,0.45)' }),
        text(b, '去逛街！！', { name: '手写 1', x: 15, y: 26.8, size: 2.2, rot: -22, ...hand }),
        text(b, '新家具', { name: '手写 2', x: 84.5, y: 9.4, size: 2.2, rot: 90, ...hand }),
        text(b, '心愿清单', { name: '手写 3', x: 56, y: 51.6, size: 2.2, rot: 28, ...hand })
      ]
    })
  }
}

// ---------------------------------------------------------------------------
// 06 无限畅吃 亚洲美食：夜景前三个惊喜脸（底图），左上红色圆章（小花 + 两行字），右上红色定位针 + 城市名，底部两行白色斜体超粗字
// ---------------------------------------------------------------------------
const unlimited: CoverPresetDef = {
  id: 'cv-ldi06',
  name: '无限畅吃 亚洲美食',
  style: '圆章 · 斜体超粗字',
  tags: ['travel', 'fire', 'wide'],
  wide: true,
  build: (b) => {
    const big = style({ font: 'sans', weight: 900, italic: true, color: '#ffffff', shadow: 1.6, shadowColor: 'rgba(0,0,0,0.6)', sy: 0.4 })
    return makeSpec(b, {
      bg: '#1a1a22',
      photo: bgArt(b, [
        { full: { sky: ['#1a1a2a', '#2a2430', '#3a2a24'] } },
        { sky: [], bokeh: { colors: ['#f8d8a0', '#f2a860', '#ffffff', '#a8c8f8'], n: 40, seed: 38, r: [0.004, 0.012], x: [0, 1], y: [0, 0.5], blur: 2, opacity: 0.8 } },
        rr(87, 6, 2.4, 30, 0.4, '#3a5ab8') + rr(87.6, 2, 1.2, 6, 0, '#8aa8f8') + glowAt('e', 88, 14, 4, 10, '#4a7af8', 0.6, 2),
        {
          sky: [],
          figures: [
            { kind: 'bust', x: 0.34, y: 1.0, h: 0.85, tone: ['#5a4034', '#6a4a30'] },
            { kind: 'bust', x: 0.55, y: 1.02, h: 0.82, tone: ['#4a362c', '#3a3028'] },
            { kind: 'bust', x: 0.76, y: 1.0, h: 0.85, tone: ['#5a4034', '#2a2224'] }
          ]
        }
      ]),
      layers: [
        ellipse(b, { name: '圆章', x: 1.5, y: 1.5, w: 15.6, h: 15.6, fill: '#b8203a', shadow: 0.8, shadowColor: 'rgba(0,0,0,0.4)' }),
        icon(b, 'flower', { name: '圆章小花', cx: 9.3, cy: 5.4, size: 2.6, color: '#ffffff' }),
        text(b, '必吃榜', { name: '圆章字', x: 9.3, y: 9.4, size: 2.8, font: 'sans', weight: 900, color: '#ffffff', ls: 0.2 }),
        text(b, '2026', { name: '圆章年份', x: 9.3, y: 13, size: 2.2, font: 'sans', weight: 500, color: '#ffffff' }),
        icon(b, 'pin', { name: '定位针', cx: 82.2, cy: 6, size: 4.6, color: '#e8202a', sw: 0.7 }),
        text(b, '纽约', { name: '城市名', x: 85, y: 6.2, pin: 'left', size: 5.4, ...big, shadow: 1 }),
        text(b, '*无限畅吃*', { name: '第一行', x: 50, y: 37.4, size: 10, ...big }),
        text(b, '亚洲美食', { name: '第二行', x: 50, y: 48, size: 11.4, ...big })
      ]
    })
  }
}

export const SHEET39: CoverPresetDef[] = [weekly, myWeek, slice, productive, novDiary, unlimited]
