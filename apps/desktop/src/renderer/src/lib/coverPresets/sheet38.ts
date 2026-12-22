/**
 * 封面预设 · 李多慧参考 · Vlog 拼贴（一）六款（横版 16:9，参考「参考/剪辑风格参考/李多慧」里的 YouTube 缩略图）：
 * 01 夏天的国家公园（48 Hours in Yosemite）：山林 + 溪水 + 大石头的满版照片，左上一块披萨、一顶帐篷（抠图贴纸），正中黄色手绘粗字 + 两句手写小字；
 * 02 早上5点 高效的一天（5:00AM PRODUCTIVE DAY | study vlog）：四格书桌照片，正中两行白色粗圆字，六处白色手写小标注；
 * 03 一个人住 日记（LIVING ALONE DIARIES）：三条竖照片，顶上两段白色斜体字；
 * 04 十一月日常（NOV VLOG）：四条竖照片，两张白边抠图贴纸（面包、小孩），正中白色粗字黑描边；
 * 05 日常记录（VLOG millionaire lifestyle, MEET & GREET）：白框里三张竖照片，左下白色超粗字 + 灰色描边；
 * 06 夏日时光（VLOG | LA summer days）：左边一张大头照、右边上下两张，顶上跨过接缝的白色粗字，三句小标注。
 *
 * 照片都是普通换图格（每一格一张），01 / 04 的贴纸是抠图格（名字带「美食 / 物件 / 人像」），英文标题都换成中文、相机型号不写。
 */
import type { Figure, Scene } from './art'
import { item } from './batch5'
import { makeSpec, rect, text, type Board, type BoxOpt, type CoverPresetDef } from './kit'
import { WIDE, bgArt, cellArt, circ, glowAt, goods, rnd, rr, who, type Part, style } from './ldh'
import type { CoverImageLayer } from '../coverDraw'

/** 一格照片：墙面 / 天空渐变 + 一团光 + 可选的人和片段 */
function shot(b: Board, n: number, box: BoxOpt, sky: string[], o: { fig?: Figure; frag?: string; scene?: Scene } = {}): CoverImageLayer {
  const h = box.h ?? (box.y2 ?? WIDE) - box.y
  const parts: Part[] = [{ full: { sky } }, glowAt('g', box.w * 0.7, h * 0.25, box.w * 0.35, h * 0.3, '#ffffff', 0.35, 3) + (o.frag ?? '')]
  if (o.scene) parts.push(o.scene)
  if (o.fig) parts.push({ sky: [], figures: [o.fig] })
  return cellArt(b, `照片 ${n}`, box, parts)
}

const HAND = style({ font: 'marker', weight: 400, color: '#ffffff', shadow: 0.7, shadowColor: 'rgba(0,0,0,0.7)', sy: 0.15 })
const girl = (x: number, h = 0.95, tone: [string, string] = ['#1a1414', '#d8ccc4']): Figure => ({ kind: 'bust', x, y: 1.04, h, tone })

// ---------------------------------------------------------------------------
// 01 夏天的国家公园：满版山林照片（树、溪水、大石头上坐着两个人），左上披萨 + 帐篷贴纸（抠图），正中黄色手绘粗字 + 两句手写小字
// ---------------------------------------------------------------------------
const park: CoverPresetDef = {
  id: 'cv-ldh01',
  name: '夏天的国家公园',
  style: '手绘粗字 · 旅行贴纸',
  tags: ['travel', 'vlog', 'wide'],
  wide: true,
  build: (b) =>
    makeSpec(b, {
      bg: '#4a5a3a',
      photo: bgArt(b, [
        { full: { sky: ['#3a4a2a', '#5a6a3a', '#8a8a6a'] } },
        rr(55, -3, 48, 40, 0, '#7a8a5a') + glowAt('r', 78, 14, 20, 10, '#a8b080', 0.8, 3) + rr(74, 3, 6, 2, 1, '#f2701a') +
          `<path d="M-3 60L-3 36C10 30 30 24 50 28C66 31 76 40 84 60Z" fill="#c8c4c0"/><path d="M10 40C25 33 40 32 55 36" stroke="#a8a4a0" stroke-width="0.6" fill="none"/>` +
          circ(10, 8, 8, '#3a5a2a') + circ(22, 4, 9, '#2a4a20') + circ(40, 6, 10, '#3a5a2a') + circ(50, 14, 7, '#4a6a30'),
        { sky: [], figures: [{ kind: 'sit', x: 0.29, y: 0.58, h: 0.28, tone: ['#2a1a14', '#c84a4a'] }, { kind: 'sit', x: 0.55, y: 0.82, h: 0.28, tone: ['#3a2a24', '#c8a0b0'] }] }
      ]),
      layers: [
        goods(b, { x: 0, y: 9.5, w: 15, h: 13 }, [{ sky: [], things: [item('plate', '#e8c890', '#c84a2a', '#e8302a')] }], { label: '美食', edge: '#ffffff', ew: 0.4 }),
        goods(b, { x: 13, y: 2, w: 21, h: 15 }, [{ sky: [], things: [item('tent', '#e8e4dc', '#b8b0a4', '#8a8478')] }], { label: '物件', edge: '#ffffff', ew: 0.4 }),
        text(b, '国家公园', { name: '主标题', x: 53, y: 25.6, size: 10.6, ls: 1, font: 'kuaile', weight: 400, color: '#f8e48c', stroke: '#3a2a10', sw: 0.35, shadow: 1, shadowColor: 'rgba(0,0,0,0.35)' }),
        text(b, '夏天的', { name: '小字 1', x: 57.5, y: 18.8, size: 2.6, font: 'serif', weight: 500, italic: true, color: '#ffffff', shadow: 0.6, shadowColor: 'rgba(0,0,0,0.5)' }),
        text(b, '闺蜜旅行', { name: '小字 2', x: 15.5, y: 29.6, size: 2.6, rot: -16, font: 'serif', weight: 500, italic: true, color: '#ffffff', shadow: 0.6, shadowColor: 'rgba(0,0,0,0.5)' })
      ]
    })
}

// ---------------------------------------------------------------------------
// 02 早上5点 高效的一天：四格书桌照片（左上台灯书桌、左下平板、中间笔记本、右边书架和平板），正中两行白色粗圆字，六处白色手写小标注
// ---------------------------------------------------------------------------
const fiveAm: CoverPresetDef = {
  id: 'cv-ldh02',
  name: '早上5点 高效的一天',
  style: '四格书桌 · 手写标注',
  tags: ['daily', 'vlog', 'know', 'wide'],
  wide: true,
  build: (b) => {
    const warm = ['#f2ece4', '#d8ccc0', '#b8aca0']
    const r = rnd(6)
    let lines = ''
    for (let i = 0; i < 16; i += 1) lines += rr(8 + r() * 4, 6 + i * 2.6, 14 + r() * 10, 0.4, 0.2, '#6a6a7a', 'opacity="0.6"')
    const tag = (t: string, x: number, y: number, rot = 0) => text(b, t, { name: `小标注 ${t}`, x, y, size: 1.4, rot, ...HAND })
    return makeSpec(b, {
      bg: '#e8e2da',
      photo: bgArt(b, [{ full: { sky: ['#e8e2da'] } }]),
      layers: [
        shot(b, 1, { x: 0, y: 0, w: 32.6, h: 30.6 }, warm, { fig: girl(0.72, 0.8, ['#1a1414', '#9ab8d8']), frag: circ(8, 10, 4, '#f8e8c0') + rr(7.6, 13, 0.8, 8, 0, '#d8c8a8') }),
        shot(b, 2, { x: 0, y: 30.6, w: 32.6, y2: WIDE }, ['#e8e2ec', '#d0c8d4'], { frag: `<g transform="rotate(-12 16 12)">${rr(5, 3, 22, 15, 1.2, '#f4f4f6')}${rr(6.4, 4.4, 19.2, 12.2, 0.6, '#e88ab0')}${rr(10, 9, 10, 6, 0.4, '#7ac080')}</g>` }),
        shot(b, 3, { x: 32.6, y: 0, w: 33.6, y2: WIDE }, ['#ece6de', '#e0d8ce'], { frag: `<g transform="rotate(-8 18 28)">${rr(4, 2, 28, 52, 0.6, '#ece4d8')}${lines}</g>` }),
        shot(b, 4, { x: 66.2, y: 0, w: 33.8, y2: WIDE }, warm, { frag: rr(2, 4, 30, 16, 0.4, '#e8e0d4') + rr(4, 6, 6, 6, 0.3, '#d8a8b8') + rr(12, 6, 6, 6, 0.3, '#c8b8a0') + `<g transform="rotate(-10 18 40)">${rr(4, 33, 26, 16, 1.2, '#f4f4f6')}${rr(5.4, 34.4, 23.2, 13.2, 0.6, '#e88ab0')}</g>` }),
        text(b, '早上5点', { name: '第一行', x: 52.5, y: 19.8, size: 5.6, font: 'douyin', weight: 700, color: '#ffffff', stroke: '#5a4a40', sw: 0.2, shadow: 1.4, shadowColor: 'rgba(50,35,25,0.8)' }),
        text(b, '高效的一天', { name: '第二行', x: 52.5, y: 26.9, size: 5.6, font: 'douyin', weight: 700, color: '#ffffff', stroke: '#5a4a40', sw: 0.2, shadow: 1.4, shadowColor: 'rgba(50,35,25,0.8)' }),
        tag('夜晚的书桌', 6, 27),
        tag('学习中', 57.5, 4.2, -14),
        tag('努力中', 88.5, 4, -14),
        tag('待办清单', 4.6, 46, -40),
        tag('做笔记', 36.5, 45.2, -14),
        tag('高效', 85, 34.4, -10)
      ]
    })
  }
}

// ---------------------------------------------------------------------------
// 03 一个人住 日记：三条竖照片（落叶长椅上看手机的人、近景大头、贴满拍立得的冰箱门），顶上两段白色斜体字
// ---------------------------------------------------------------------------
const aloneDiary: CoverPresetDef = {
  id: 'cv-ldh03',
  name: '一个人住 日记',
  style: '三联竖图 · 斜体字',
  tags: ['daily', 'vlog', 'wide'],
  wide: true,
  build: (b) => {
    const r = rnd(23)
    let leaves = ''
    for (let i = 0; i < 40; i += 1) {
      const lx = (r() * 33).toFixed(2)
      const ly = (r() * 56).toFixed(2)
      leaves += `<ellipse cx="${lx}" cy="${ly}" rx="0.9" ry="0.5" fill="${['#c8a070', '#a87850', '#e8c890'][i % 3]}" transform="rotate(${Math.round(r() * 180)} ${lx} ${ly})"/>`
    }
    let photos = ''
    for (let i = 0; i < 5; i += 1) photos += rr(2 + (i % 2) * 14, 8 + i * 8, 10, 8, 0.2, '#ffffff', `transform="rotate(${(r() - 0.5) * 16} ${8 + (i % 2) * 14} ${12 + i * 8})"`) + rr(3 + (i % 2) * 14, 9 + i * 8, 8, 5.4, 0, '#3a3a3e', `transform="rotate(${(r() - 0.5) * 16} ${8 + (i % 2) * 14} ${12 + i * 8})"`)
    const ital = style({ font: 'sans', weight: 900, italic: true, color: '#ffffff', shadow: 1, shadowColor: 'rgba(0,0,0,0.4)', sy: 0.25 })
    return makeSpec(b, {
      bg: '#d8d4cc',
      photo: bgArt(b, [{ full: { sky: ['#d8d4cc'] } }]),
      layers: [
        shot(b, 1, { x: 0, y: 0, w: 33.2, y2: WIDE }, ['#a8a49c', '#8a8680'], { frag: leaves, fig: { kind: 'sit', x: 0.4, y: 0.95, h: 0.75, tone: ['#3a2a24', '#2a2a2e'] } }),
        shot(b, 2, { x: 33.2, y: 0, w: 33.6, y2: WIDE }, ['#8a7a6a', '#6a5a4a'], { fig: girl(0.5, 1.05, ['#8a6a50', '#e8e4dc']) }),
        shot(b, 3, { x: 66.8, y: 0, w: 33.2, y2: WIDE }, ['#ece8e0', '#dcd6cc'], { frag: photos + circ(26, 12, 3.5, '#f4d8dc') + circ(24, 44, 3, '#f2c4d0') }),
        text(b, '一个人住', { name: '左边斜体字', x: 22, y: 6.6, size: 4.2, ...ital }),
        text(b, '日记', { name: '右边斜体字', x: 69, y: 6.6, size: 4.2, ...ital })
      ]
    })
  }
}

// ---------------------------------------------------------------------------
// 04 十一月日常：四条竖照片（窗边插花、自拍、一盘面包、一家人），两张白边抠图贴纸（右上面包、左下小孩），正中白色粗字黑描边
// ---------------------------------------------------------------------------
const november: CoverPresetDef = {
  id: 'cv-ldh04',
  name: '十一月日常',
  style: '四联竖图 · 白边贴纸',
  tags: ['daily', 'vlog', 'warm', 'wide'],
  wide: true,
  build: (b) =>
    makeSpec(b, {
      bg: '#e8dcd0',
      photo: bgArt(b, [{ full: { sky: ['#e8dcd0'] } }]),
      layers: [
        shot(b, 1, { x: 0, y: 0, w: 23.2, y2: WIDE }, ['#c8dcec', '#e8e4dc'], { frag: rr(-2, -2, 10, 60, 0, '#e8eef4') + circ(13, 18, 6, '#a82a2a', 'opacity="0.8"') + rr(11, 24, 4, 14, 1, '#d8d8dc') }),
        shot(b, 2, { x: 23.2, y: 0, w: 26.8, y2: WIDE }, ['#e8d8c8', '#c8b4a0'], { fig: girl(0.55, 0.95, ['#2a1e18', '#f2d890']) }),
        shot(b, 3, { x: 50, y: 0, w: 25.4, y2: WIDE }, ['#e8dcd0', '#c8a888'], { frag: circ(12, 26, 11, '#f4f2ee') + circ(12, 26, 8, '#6a5a8a') + circ(4, 22, 2.4, '#f6e0a0') }),
        shot(b, 4, { x: 75.4, y: 0, w: 24.6, y2: WIDE }, ['#e8e0d8', '#d8a878'], { fig: { kind: 'bustMale', x: 0.55, y: 0.8, h: 0.7, tone: ['#2a1e18', '#6a6a6e'] } }),
        goods(b, { x: 64, y: 4.5, w: 19, h: 13, rot: 14 }, [`<path d="M2 5L9 2L17 4V10L9 12L2 10Z" fill="#e8a050"/><path d="M2 5L9 7L17 4L9 2Z" fill="#f6c078"/><path d="M9 7V12" stroke="#c87a30" stroke-width="0.4"/>`], { label: '美食', edge: '#ffffff', ew: 0.6 }),
        who(b, { x: 13.5, y: 38, w: 14, y2: WIDE }, { kind: 'bust', x: 0.5, y: 1.02, h: 0.9, tone: ['#1a1414', '#c8d8e8'] }, { n: 2, edge: '#ffffff', ew: 0.6 }),
        text(b, '十一月日常', { name: '主标题', x: 50, y: 28.6, size: 6, ls: 0.3, font: 'sans', weight: 900, color: '#ffffff', stroke: '#2a2a2a', sw: 0.35, shadow: 0.8, shadowColor: 'rgba(0,0,0,0.4)' })
      ]
    })
}

// ---------------------------------------------------------------------------
// 05 日常记录：白框里三张竖照片（店里、粉色上衣的自拍、花墙海报），左下白色超粗字 + 灰色描边
// ---------------------------------------------------------------------------
const triVlog: CoverPresetDef = {
  id: 'cv-ldh05',
  name: '日常记录',
  style: '白框三联 · 超粗字',
  tags: ['daily', 'vlog', 'wide'],
  wide: true,
  build: (b) =>
    makeSpec(b, {
      bg: '#ffffff',
      photo: bgArt(b, [{ full: { sky: ['#ffffff'] } }]),
      layers: [
        shot(b, 1, { x: 0.6, y: 0.8, w: 32.4, h: 54.6 }, ['#dfe6e6', '#c8b8a8'], { frag: rr(-2, 4, 40, 1, 0, '#f4ffff') + rr(4, 36, 10, 5, 2.5, '#8a5a3a') + rr(18, 38, 8, 4, 2, '#8a5a3a') + rr(22, 16, 10, 18, 0, '#e8f0ee') }),
        shot(b, 2, { x: 33.4, y: 0.8, w: 32, h: 54.6 }, ['#3a3a3e', '#2a2a2e'], { fig: girl(0.5, 0.95, ['#1a1414', '#f040b0']) }),
        shot(b, 3, { x: 65.8, y: 0.8, w: 33.6, h: 54.6 }, ['#f4ece4', '#e8dcd0'], {
          scene: { sky: [], blossoms: { n: 30, seed: 9, x: [0, 0.3], y: [0, 1], r: [0.05, 0.09], colors: ['#f6f0e8', '#e8a890', '#fbf8f2'], core: '#d89070', petals: 12, petalW: 0.32 } },
          fig: { kind: 'bust', x: 0.62, y: 0.95, h: 0.7, tone: ['#1a1414', '#3a4a6a'] }
        }),
        text(b, '日常记录', { name: '主标题', x: 8.5, y: 47, pin: 'left', size: 9, ls: -0.2, font: 'sans', weight: 900, color: '#ffffff', stroke: '#8a8a90', sw: 0.45, shadow: 0.8, shadowColor: 'rgba(0,0,0,0.3)' })
      ]
    })
}

// ---------------------------------------------------------------------------
// 06 夏日时光：左边一张大头照、右边上下两张（桌上的小相机、一盒面包），顶上跨过接缝的白色粗字，三句小标注
// ---------------------------------------------------------------------------
const summerDays: CoverPresetDef = {
  id: 'cv-ldh06',
  name: '夏日时光',
  style: '一大两小 · 跨缝大字',
  tags: ['daily', 'vlog', 'warm', 'wide'],
  wide: true,
  build: (b) => {
    const r = rnd(36)
    let buns = ''
    for (let i = 0; i < 8; i += 1) buns += `<ellipse cx="${(4 + (i % 4) * 12 + r() * 2).toFixed(2)}" cy="${(8 + Math.floor(i / 4) * 12 + r() * 2).toFixed(2)}" rx="5.5" ry="4.4" fill="${['#d8903a', '#c87a2a', '#7a9a4a', '#e8a850'][i % 4]}"/>`
    const label = (t: string, x: number, y: number, c = '#ffffff') => text(b, t, { name: `标注 ${t}`, x, y, size: 2.3, font: 'sans', weight: 500, color: c, shadow: c === '#ffffff' ? 0.6 : undefined, shadowColor: 'rgba(0,0,0,0.4)' })
    return makeSpec(b, {
      bg: '#e8e0d8',
      photo: bgArt(b, [{ full: { sky: ['#e8e0d8'] } }]),
      layers: [
        shot(b, 1, { x: 0, y: 0, w: 49.2, y2: WIDE }, ['#e8ddd4', '#d8c8bc'], { fig: { kind: 'profile', x: 0.5, y: 1.25, h: 1.25, tone: ['#2a2020', '#e8d4c4'], flip: true } }),
        shot(b, 2, { x: 49.2, y: 0, w: 50.8, h: 28 }, ['#8a6a4a', '#6a4a30'], { frag: rr(-2, 6, 30, 22, 1, '#3a3a40') + rr(32, 2, 12, 14, 2, '#f4f4f2') + rr(34, 4, 8, 6, 1, '#4a8ac8') }),
        shot(b, 3, { x: 49.2, y: 28, w: 50.8, y2: WIDE }, ['#f4f2ee', '#e8e4dc'], { frag: buns }),
        rect(b, { name: '分隔线', x: 49, y: 0, w: 0.3, y2: WIDE, fill: '#ffffff' }),
        text(b, '夏日时光', { name: '主标题', x: 49, y: 10, size: 8, ls: 0.6, font: 'sans', weight: 900, color: '#ffffff', shadow: 1, shadowColor: 'rgba(0,0,0,0.35)' }),
        label('随身相机', 79, 24.4),
        label('盐面包', 69.5, 40),
        label('赖床日', 37, 48, '#5a5050')
      ]
    })
  }
}

export const SHEET38: CoverPresetDef[] = [park, fiveAm, aloneDiary, november, triVlog, summerDays]
