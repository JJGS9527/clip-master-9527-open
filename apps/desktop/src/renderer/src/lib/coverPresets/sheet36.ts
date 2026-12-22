/**
 * 封面预设 · 李多慧参考 · 美妆 / 日常 Vlog 六款（横版 16:9，参考「参考/剪辑风格参考/李多慧」里的 YouTube 缩略图）：
 * 01 日本彩妆宝藏好物（Trying Japan's 2026 TOP makeup products!）：左边的人 + 一列手写标注（眉毛、眼线……）和小弧线箭头，右边麻布上平铺的彩妆，
 *    正中三行白字（中间一行压粉色底），四周白色小花涂鸦；
 * 02 今日穿搭（Look book）：衣柜前的人，头两边各一组白芯黑边的细字；
 * 03 一起化妆吧（GRWM）：四格照片，正中一行拱起来的白色宽字 + 灰色投影，一句白色手写小字、一颗线稿爱心；
 * 04 一周大学日常（A WEEK OF COLLEGE LIFE）：窗帘前的人，左半边三行白色手写大字（像写在布上）；
 * 05 放学后的日常（After school VLOG）：四格照片（猫、健身房、比耶的人、花和手机壳），正中粉色小字 + 白色超粗大字，三句白色手写标注；
 * 06 日常（vlog | 大家好久不見！）：举着抹茶的人，左下一组斜着的白色超粗窄字。
 *
 * 英文标题换成中文，手写标注用霞鹜漫黑。照片都是普通换图格（整张底图或拼贴的每一格），没有抠图格。
 */
import type { Figure, Scene } from './art'
import { icon, makeSpec, text, type Board, type BoxOpt, type CoverPresetDef, type TextOpt } from './kit'
import { WIDE, bgArt, blurF, cellArt, circ, curveArrow, glowAt, rnd, rr, type Part, type Pt, style } from './ldh'
import type { CoverImageLayer } from '../coverDraw'

/** 一格室内照片（拼贴用）：墙面渐变 + 一团窗光 + 一个人（可选） */
function room(b: Board, name: string, box: BoxOpt, wall: [string, string], fig?: Figure, extra = ''): CoverImageLayer {
  const parts: Part[] = [{ full: { sky: wall } }, glowAt('g', box.w * 0.75, (box.h ?? box.w) * 0.2, box.w * 0.3, (box.h ?? box.w) * 0.3, '#ffffff', 0.45, 3) + extra]
  if (fig) parts.push({ sky: [], figures: [fig] })
  return cellArt(b, name, box, parts)
}

/** 白色手写字（压在照片上） */
const HAND = style({ font: 'marker', weight: 400, color: '#ffffff', shadow: 0.8, shadowColor: 'rgba(0,0,0,0.4)', sy: 0.2 })

// ---------------------------------------------------------------------------
// 01 日本彩妆宝藏好物：左边的人（底图）+ 一列手写标注和小弧线箭头，右边麻布上平铺的彩妆，正中三行白字（中间一行压粉色底），四周白色小花
// ---------------------------------------------------------------------------
function flatlay(): string {
  const r = rnd(76)
  const cols = ['#e84a6a', '#f2c4d0', '#3a6ad0', '#ffffff', '#f4e6c8', '#2a2a2a', '#c8e0f0', '#f08aa8']
  let s = ''
  const items: Array<[number, number, number, number]> = [
    [43, 2, 9, 18], [53, 2, 8, 19], [62, 3, 6, 17], [73, 1, 12, 17], [86, 3, 9, 18], [60, 21, 5, 18], [67, 22, 3, 16],
    [72, 20, 5, 15], [79, 19, 13, 16], [44, 36, 12, 10], [57, 34, 4, 20], [62, 36, 9, 6], [73, 33, 4, 18], [80, 34, 4, 20], [86, 36, 7, 18], [47, 48, 9, 8]
  ]
  for (const [x, y, w, h] of items) {
    const c = cols[Math.floor(r() * cols.length)] ?? '#ffffff'
    s += rr(x, y, w, h, 0.4, c, 'stroke="#ffffff" stroke-width="0.3"') + rr(x + w * 0.15, y + h * 0.2, w * 0.7, h * 0.15, 0.2, cols[Math.floor(r() * cols.length)] ?? '#ffffff', 'opacity="0.8"')
  }
  return s
}

const japanGems: CoverPresetDef = {
  id: 'cv-ldf01',
  name: '日本彩妆宝藏好物',
  style: '手写标注 · 平铺好物',
  tags: ['beauty', 'warm', 'wide'],
  wide: true,
  build: (b) => {
    const labels: Array<[string, number, Pt, Pt, Pt]> = [
      ['眉毛', 4.6, [11.5, 4.6], [17, 4.4], [19.6, 8.6]],
      ['眼线', 7.9, [11.5, 7.9], [15.8, 8.6], [17.4, 12.4]],
      ['睫毛', 10.9, [11.5, 11], [14.6, 12.8], [15.8, 14.8]],
      ['腮红', 14.2, [10.2, 14.4], [12.6, 16.6], [15, 17.4]],
      ['唇部', 17.6, [10.2, 18], [11.6, 20.2], [14.6, 21.6]],
      ['底妆', 20.8, [9.2, 21.4], [9.6, 23.6], [12.4, 24.4]]
    ]
    let doodle = ''
    for (const [x, y] of [[4, 1.5], [9, 1], [39, 3], [57, 11], [95, 4], [37, 36], [3, 40], [94, 30], [56, 52]] as Pt[]) doodle += circ(x, y, 0.35, '#ffffff')
    return makeSpec(b, {
      bg: '#b8a894',
      photo: bgArt(b, [
        { full: { sky: ['#c4b4a0', '#b8a894', '#a89884'] } },
        `${blurF('n', 0.15)}<g filter="url(#n)">${flatlay()}</g>` + doodle,
        { sky: [], figures: [{ kind: 'bust', x: 0.25, y: 0.92, h: 0.9, tone: ['#3a2418', '#6a5a58'] }] }
      ]),
      layers: [
        ...labels.flatMap(([t, y, a, c, z]) => [
          text(b, t, { name: `标注 ${t}`, x: 8.2, y, pin: 'right', size: 2.2, ...HAND }),
          curveArrow(b, a, c, z, { name: `箭头 ${t}`, color: '#ffffff', sw: 0.16, head: 0.8 })
        ]),
        text(b, '日本', { name: '第一行', x: 53, y: 12.6, size: 9, font: 'serif', weight: 500, italic: true, color: '#ffffff', shadow: 1, shadowColor: 'rgba(0,0,0,0.35)' }),
        text(b, '彩妆宝藏', { name: '第二行（粉底）', x: 56, y: 21.6, size: 6.8, font: 'serif', weight: 600, color: '#ffffff', bg: '#e86a86', pad: 1, rot: -3, shadow: 0.8, shadowColor: 'rgba(0,0,0,0.25)' }),
        text(b, '好物', { name: '第三行', x: 54, y: 29.6, size: 7, font: 'serif', weight: 600, color: '#ffffff', shadow: 1, shadowColor: 'rgba(0,0,0,0.35)' }),
        icon(b, 'flower', { name: '小花', cx: 14, cy: 3, size: 3, color: '#ffffff', opacity: 0.85 }),
        icon(b, 'flower', { name: '小花', cx: 38.5, cy: 8.6, size: 3, color: '#ffffff', opacity: 0.85 }),
        icon(b, 'flower', { name: '小花', cx: 93.6, cy: 7.6, size: 2.8, color: '#ffffff', opacity: 0.85 }),
        icon(b, 'flower', { name: '小花', cx: 36.4, cy: 42, size: 3, color: '#ffffff', opacity: 0.85 }),
        icon(b, 'flower', { name: '小花', cx: 95, cy: 35, size: 2.6, color: '#ffffff', opacity: 0.85 }),
        icon(b, 'flower', { name: '小花', cx: 15.4, cy: 50.8, size: 3, color: '#ffffff', opacity: 0.85 })
      ]
    })
  }
}

// ---------------------------------------------------------------------------
// 02 今日穿搭：衣柜前的人（底图），头两边各一组白芯黑边的细字
// ---------------------------------------------------------------------------
const lookbook: CoverPresetDef = {
  id: 'cv-ldf02',
  name: '今日穿搭',
  style: '描边细字 · 衣柜',
  tags: ['beauty', 'zen', 'wide'],
  wide: true,
  build: (b) => {
    const thin = style({ font: 'sans', weight: 300, color: '#ffffff', stroke: '#111111', sw: 0.28, size: 9.6, ls: 1 })
    const r = rnd(7)
    let clothes = ''
    for (let i = 0; i < 24; i += 1) clothes += rr(24 + i * 2.6, -2, 2.4, 14 + r() * 8, 0.3, ['#2a3a5a', '#e8e0d4', '#c84a4a', '#f2c4c8', '#6a8aa8', '#1a1a1a', '#e8d090'][i % 7] ?? '#e8e0d4')
    return makeSpec(b, {
      bg: '#d8d6d2',
      photo: bgArt(b, [
        { full: { sky: ['#dad8d4', '#cfccc6', '#b8b4ac'] } },
        rr(-3, -3, 25, 64, 0, '#e4e2de') + rr(22, -3, 1.2, 64, 0, '#9a968e') + clothes + rr(22, 22, 68, 1, 0, '#bdb8ae') +
          rr(26, 24, 18, 14, 0.5, '#f0eeea') + rr(70, 30, 18, 20, 0, '#f4f2ee', 'opacity="0.8"') + rr(90, -3, 1.2, 64, 0, '#9a968e') + rr(91, -3, 12, 64, 0, '#e4e2de'),
        { sky: [], figures: [{ kind: 'bust', x: 0.52, y: 0.62, h: 0.5, tone: ['#161212', '#2a4a7a'] }] }
      ]),
      layers: [text(b, '今日', { name: '左边细字', x: 4, y: 10.2, pin: 'left', ...thin } as TextOpt), text(b, '穿搭', { name: '右边细字', x: 96, y: 10.2, pin: 'right', ...thin } as TextOpt)]
    })
  }
}

// ---------------------------------------------------------------------------
// 03 一起化妆吧：四格照片（客厅沙发前化妆的人），正中一行拱起来的白色宽字 + 灰色投影，一句白色手写小字、一颗线稿爱心
// ---------------------------------------------------------------------------
const grwm: CoverPresetDef = {
  id: 'cv-ldf03',
  name: '一起化妆吧',
  style: '四格拼贴 · 拱形字',
  tags: ['beauty', 'vlog', 'wide'],
  wide: true,
  build: (b) => {
    const wall: [string, string] = ['#e8e6e2', '#b8a898']
    const f = (x: number): Figure => ({ kind: 'bust', x, y: 1.08, h: 1.0, tone: ['#161212', '#8a8a90'] })
    return makeSpec(b, {
      bg: '#ffffff',
      photo: bgArt(b, [{ full: { sky: ['#ffffff'] } }]),
      layers: [
        room(b, '照片 1', { x: 0, y: 0, w: 50, h: 28 }, wall, f(0.42)),
        room(b, '照片 2', { x: 50.3, y: 0, w: 49.7, h: 28 }, wall, f(0.48)),
        room(b, '照片 3', { x: 0, y: 28.3, w: 50, y2: WIDE }, wall, f(0.45)),
        room(b, '照片 4', { x: 50.3, y: 28.3, w: 49.7, y2: WIDE }, wall, f(0.5)),
        text(b, '一起化妆吧', { name: '主标题', x: 50, y: 27.2, size: 5.2, ls: 0.9, arc: 14, font: 'sans', weight: 900, color: '#ffffff', shadow: 1.2, shadowColor: 'rgba(40,40,50,0.6)', sy: 0.3 }),
        text(b, '上妆啦！！', { name: '手写小字', x: 59.5, y: 10.6, size: 2.6, rot: -12, ...HAND }),
        icon(b, 'heartLine', { name: '线稿爱心', cx: 11.8, cy: 34, size: 2.2, color: '#ffffff', sw: 0.2 })
      ]
    })
  }
}

// ---------------------------------------------------------------------------
// 04 一周大学日常：窗帘前的人（底图），左半边三行白色手写大字（像写在布上）
// ---------------------------------------------------------------------------
const collegeWeek: CoverPresetDef = {
  id: 'cv-ldf04',
  name: '一周大学日常',
  style: '布面手写大字',
  tags: ['daily', 'vlog', 'wide'],
  wide: true,
  build: (b) => {
    let folds = ''
    for (let i = 0; i < 14; i += 1) folds += rr(i * 7.5, -3, 3.2, 64, 1.6, '#6e5a4a', 'opacity="0.35"')
    const chalk = style({ font: 'marker', weight: 400, color: '#f6f4f0', stroke: '#f6f4f0', sw: 0.35, opacity: 0.95 })
    return makeSpec(b, {
      bg: '#8a7462',
      photo: bgArt(b, [
        { full: { sky: ['#9a8472', '#8a7462', '#6a5646'] } },
        `${blurF('c', 0.6)}<g filter="url(#c)">${folds}</g>`,
        { sky: [], figures: [{ kind: 'bust', x: 0.67, y: 1.04, h: 0.95, tone: ['#1a1412', '#4a6a9a'] }] }
      ]),
      layers: [
        text(b, '一周', { name: '第一行', x: 3, y: 7, pin: 'left', size: 12, rot: -3, ...chalk }),
        text(b, '大学', { name: '第二行', x: 2, y: 25, pin: 'left', size: 15, rot: -2, ...chalk }),
        text(b, '日常', { name: '第三行', x: 9, y: 44, pin: 'left', size: 13.4, rot: -4, ...chalk })
      ]
    })
  }
}

// ---------------------------------------------------------------------------
// 05 放学后的日常：四格照片（猫、健身房、比耶的人、花和手机壳），正中粉色小字 + 白色超粗大字，三句白色手写标注
// ---------------------------------------------------------------------------
const afterSchool: CoverPresetDef = {
  id: 'cv-ldf05',
  name: '放学后的日常',
  style: '四格拼贴 · 粗字',
  tags: ['daily', 'vlog', 'wide'],
  wide: true,
  build: (b) => {
    const cat: Part[] = [
      { full: { sky: ['#d8d2d4', '#c4bcbe'] } },
      `${circ(22, 18, 17, '#f6f4f4')}${circ(10, 4, 6, '#f6f4f4')}${circ(34, 4, 6, '#f6f4f4')}${circ(15, 17, 2.4, '#2a2a2a')}${circ(29, 17, 2.4, '#2a2a2a')}${circ(15.5, 16.4, 0.7, '#ffffff')}${circ(29.5, 16.4, 0.7, '#ffffff')}${circ(22, 22, 1, '#e8a0b0')}`
    ]
    const flowers: Scene = { sky: ['#dcd8d4', '#c8c0b8'], blossoms: { n: 18, seed: 4, x: [0.05, 0.5], y: [0.2, 0.9], r: [0.05, 0.08], colors: ['#fbf6ee', '#f4ece0', '#ffffff'], core: '#e8dcc8', petals: 12, petalW: 0.3 } }
    return makeSpec(b, {
      bg: '#ffffff',
      photo: bgArt(b, [{ full: { sky: ['#ffffff'] } }]),
      layers: [
        cellArt(b, '照片 1', { x: 0, y: 0, w: 50, h: 28 }, cat),
        room(b, '照片 2', { x: 50, y: 0, w: 50, h: 28 }, ['#e4e2e0', '#b8b0a8'], { kind: 'bust', x: 0.5, y: 1.05, h: 0.9, tone: ['#161212', '#8a8a90'] }, rr(2, 18, 46, 3, 0.4, '#3a3a3e')),
        room(b, '照片 3', { x: 0, y: 28, w: 50, y2: WIDE }, ['#e4dce0', '#c4b4bc'], { kind: 'bust', x: 0.32, y: 1.08, h: 0.95, tone: ['#161212', '#c8b8d0'] }),
        cellArt(b, '照片 4', { x: 50, y: 28, w: 50, y2: WIDE }, [flowers, rr(36, 4, 8, 15, 1.5, '#d8dce4', 'transform="rotate(-20 40 12)"') + rr(27, 3, 7, 6, 2, '#2a2a2a', 'transform="rotate(-30 30 6)"')]),
        text(b, '放学后的', { name: '粉色小字', x: 49.5, y: 22, size: 3.2, font: 'sans', weight: 900, color: '#f6b8d0', color2: '#ffffff', shadow: 0.8, shadowColor: 'rgba(0,0,0,0.3)' }),
        text(b, '日常', { name: '主标题', x: 49.5, y: 28, size: 9, ls: 0.4, font: 'sans', weight: 900, color: '#ffffff', shadow: 1.2, shadowColor: 'rgba(0,0,0,0.45)', sy: 0.3 }),
        text(b, '普拉提', { name: '手写标注 1', x: 73, y: 16, size: 2, rot: 55, ...HAND }),
        text(b, '一起学习', { name: '手写标注 2', x: 31, y: 38, size: 2.2, rot: -22, ...HAND }),
        text(b, '新手机壳开箱', { name: '手写标注 3', x: 86, y: 47, size: 2, rot: 28, ...HAND })
      ]
    })
  }
}

// ---------------------------------------------------------------------------
// 06 日常：明亮房间里举着抹茶的人（底图），左下一组斜着的白色超粗字（略带透视、深色投影）
// ---------------------------------------------------------------------------
const bigVlog: CoverPresetDef = {
  id: 'cv-ldf06',
  name: '日常',
  style: '超粗斜字 · 生活照',
  tags: ['daily', 'vlog', 'wide'],
  wide: true,
  build: (b) =>
    makeSpec(b, {
      bg: '#dcdcde',
      photo: bgArt(b, [
        { full: { sky: ['#e8eaee', '#dcdee2', '#c8cace'] } },
        rr(-3, -3, 24, 64, 0, '#b8a898') + rr(56, -3, 47, 40, 0, '#f4f8fc') + rr(56, 14, 47, 0.8, 0, '#d8dce0') + rr(75, -3, 0.8, 40, 0, '#d8dce0') + rr(-3, 2, 20, 10, 0.4, '#e8a040') +
          `<g transform="rotate(-6 70 20)">${rr(64, 8, 12, 22, 2, '#6ab83a', 'opacity="0.9"')}${rr(64, 6, 12, 3, 1, '#e8f0e0', 'opacity="0.7"')}</g>`,
        { sky: [], figures: [{ kind: 'bust', x: 0.42, y: 1.08, h: 1.0, tone: ['#161212', '#6a6a70'] }] }
      ]),
      layers: [text(b, '日常', { name: '主标题', x: 2.6, y: 45.6, pin: 'left', size: 17, ls: -0.6, font: 'sans', weight: 900, color: '#ffffff', rot: -7, shadow: 1.6, shadowColor: 'rgba(0,0,0,0.45)', sy: 0.5 })]
    })
}

export const SHEET36: CoverPresetDef[] = [japanGems, lookbook, grwm, collegeWeek, afterSchool, bigVlog]
