/**
 * 封面预设 · 李多慧参考 · 剪辑教程 / 中文大字七款（横版 16:9，参考「参考/剪辑风格参考/李多慧」里的 YouTube 缩略图）：
 * 01 我是怎么剪视频的（how I edit my youtube videos in 2026）：左上田野骑车、左下剪辑时间线截图、右边半身照，跨过接缝的三行奶黄宋体字；
 * 02 氛围感剪辑（how i edit my creative youtube videos）：浅色电脑桌面（菜单栏、文件夹、隔空投送卡片、右键菜单、程序坞），正中窗口里的照片，底部白 → 奶黄的粗字；
 * 03 教你剪出好看的 vlog（what I've learned creating better vlogs）：书桌前的抠图人像压在一组复古黄色宋体字前面（大小错落、斜着排）；
 * 04 自己拍自己（you only need a phone）：左边坐在桌前的人、右边三脚架上的手机两张照片，底部白色宋体粗字；
 * 05 产后护理之家（照顾寶寶一天後…｜多慧打工 EP.10）：满版照片，底部亮黄超粗圆字（深色描边 + 白色外描边），左上一个斜着的黑底小标签；
 * 06 硅谷工程师教你写程序！（第一次寫程式就上手！）：满版照片上五组白字黑描边的综艺字（左上一个蓝色 OK 方块，右下一行青色渐变大字）；
 * 07 第2集 早餐（ep.2 조식 / ep.1 면，系列片头）：街边小吃摊的满版照片，右上黄色斜体集数 + 黄色超粗字。
 *
 * 05 / 06 原来是繁体中文，这里改成简体；06 的「vibe coding」写成「AI 编程」。电脑界面里的图标都是通用色块，不画任何软件的 logo。
 * 03 的人是抠图格（压在字前面），02 的窗口照片、01 / 04 的拼贴是普通照片格，其余的人画在底图里。
 */
import type { Figure } from './art'
import { icon, makeSpec, rect, text, type CoverPresetDef } from './kit'
import { WIDE, bgArt, blurF, cellArt, circ, editorUi, glowAt, rnd, rr, shot, who, style } from './ldh'

const girl = (x: number, h = 0.95, tone: [string, string] = ['#1a1414', '#d8ccc4'], y = 1.04): Figure => ({ kind: 'bust', x, y, h, tone })

// ---------------------------------------------------------------------------
// 01 我是怎么剪视频的：左上田野骑车、左下剪辑时间线截图、右边半身照（三格），跨过接缝的三行奶黄宋体字
// ---------------------------------------------------------------------------
const howIEdit: CoverPresetDef = {
  id: 'cv-ldj01',
  name: '我是怎么剪视频的',
  style: '三格拼贴 · 奶黄宋体',
  tags: ['know', 'vlog', 'wide'],
  wide: true,
  build: (b) => {
    const cream = style({ font: 'serif', weight: 600, color: '#f6eeb4', color2: '#e8dc8a', shadow: 1, shadowColor: 'rgba(40,40,20,0.45)', sy: 0.25 })
    return makeSpec(b, {
      bg: '#2a3040',
      photo: bgArt(b, [{ full: { sky: ['#2a3040'] } }]),
      layers: [
        shot(b, 1, { x: 0, y: 0, w: 50, h: 25 }, ['#8ab8e8', '#c8dcef', '#6aa04a'], { frag: rr(-2, 12, 54, 2, 0, '#7a8a6a') + rr(-2, 14, 54, 14, 0, '#5a9a3a') + rr(0, 13, 50, 0.4, 0, '#ffffff') + rr(0, 15, 50, 0.4, 0, '#ffffff'), fig: { kind: 'stand', x: 0.4, y: 0.86, h: 0.45, tone: ['#3a3020', '#4a6a8a'] } }),
        cellArt(b, '截图（换成自己的剪辑界面）', { x: 0, y: 25, w: 50, y2: WIDE }, [{ full: { sky: ['#14161c'] } }, editorUi(46, 0, 0, 50, 31.25, { clips: ['#3a5a9a', '#2a4a8a', '#4a6aaa', '#5a8ac8'], wave: '#4a8ac8' })]),
        shot(b, 2, { x: 50, y: 0, w: 50, y2: WIDE }, ['#9ab86a', '#6a9a3a', '#4a7a2a'], { fig: girl(0.55, 0.95, ['#d8b070', '#f4f2ee']) }),
        text(b, '我是怎么', { name: '第一行', x: 40, y: 20.6, size: 7, ...cream }),
        text(b, '剪视频的', { name: '第二行', x: 43, y: 28.8, size: 7, ...cream }),
        text(b, '2026 版', { name: '第三行', x: 49, y: 35.8, size: 3.6, italic: true, ...cream, weight: 500 })
      ]
    })
  }
}

// ---------------------------------------------------------------------------
// 02 氛围感剪辑：浅色电脑桌面（顶部菜单栏、左上文件夹、左边隔空投送卡片、右边右键菜单、底部程序坞），正中窗口里一张照片 + 取景框，
// 底部白 → 奶黄的粗字和两颗白色星星
// ---------------------------------------------------------------------------
const aesthetic: CoverPresetDef = {
  id: 'cv-ldj02',
  name: '氛围感剪辑',
  style: '电脑桌面 · 软件界面',
  tags: ['know', 'zen', 'wide'],
  wide: true,
  build: (b) => {
    const ui = (t: string, x: number, y: number, size = 1.1, c = '#2a2a2e', w = 500, name = '界面字') =>
      text(b, t, { name, x, y, pin: 'left', size, font: 'sans', weight: w, color: c })
    const menu = ['拷贝', '共享', '收藏', '隐藏', '添加到相簿', '删除']
    const dock = ['#3a8af0', '#f25a3a', '#3ab8f0', '#4ad04a', '#4aa0f0', '#f2a03a', '#e84a8a', '#3ac860', '#e8e8ea', '#a87a5a', '#f2c43a', '#e83a3a', '#f8e050', '#f28a2a']
    return makeSpec(b, {
      bg: '#f2ece0',
      photo: bgArt(b, [{ full: { sky: ['#f6f0e6', '#efe8dc', '#e8e0d2'] } }, glowAt('g', 50, 25, 40, 25, '#fbf8f2', 0.8, 6)]),
      layers: [
        rect(b, { name: '菜单栏', x: 0, y: 0, w: 100, h: 2.6, fill: 'rgba(255,255,255,0.6)' }),
        ui('访达    文件    编辑    显示    前往    窗口    帮助', 2.4, 1.3, 0.95, '#1a1a1a', 700, '菜单栏字'),
        ui('周四 7:00', 92, 1.3, 0.95, '#1a1a1a', 500, '时间'),
        rect(b, { name: '文件夹卡', x: 4.6, y: 3.6, w: 10.8, h: 9.6, r: 1, fill: '#ffffff', shadow: 0.6, shadowColor: 'rgba(0,0,0,0.12)' }),
        rect(b, { name: '文件夹', x: 6.4, y: 4.8, w: 7.2, h: 5, r: 0.6, fill: '#5aaef6', fill2: '#2a8ae8', angle: 0 }),
        ui('剪辑素材', 6.6, 11.6, 0.95),
        rect(b, { name: '投送卡片', x: 3.4, y: 15, w: 14, h: 18.6, r: 1, fill: '#ffffff', shadow: 0.8, shadowColor: 'rgba(0,0,0,0.15)' }),
        ui('隔空投送', 7.6, 16.6, 1, '#1a1a1a', 700),
        cellArt(b, '照片 1', { x: 4, y: 18.6, w: 12.8, h: 11 }, [{ full: { sky: ['#ece6dc', '#d8ccbc'] } }, { sky: [], figures: [girl(0.5, 0.92, ['#5a3020', '#2a2a2e'])] }], { r: 0.4 }),
        ui('拒绝', 5.6, 31.8, 0.9, '#3a8af0'),
        ui('接受', 12.2, 31.8, 0.9, '#3a8af0'),
        rect(b, { name: '窗口', x: 25.4, y: 6.8, w: 47.8, h: 36.2, r: 1.2, fill: '#f8f4ee', shadow: 1.4, shadowColor: 'rgba(0,0,0,0.18)' }),
        ...['#f25a5a', '#f2c03a', '#4ad04a'].map((c, i) => rect(b, { name: '窗口按钮', x: 26.6 + i * 1.4, y: 7.8, w: 0.9, h: 0.9, r: 0.45, fill: c })),
        cellArt(b, '照片 2', { x: 26.4, y: 9.6, w: 45.8, h: 30.6 }, [{ full: { sky: ['#efe6da', '#e0d2c0'] } }, glowAt('w', 34, 8, 12, 8, '#ffffff', 0.8, 2), { sky: [], figures: [girl(0.5, 0.98, ['#6a3a22', '#2a2224'])] }], { r: 0.4 }),
        rect(b, { name: '取景框', x: 40, y: 10.4, w: 13.6, h: 12.4, stroke: '#f2a03a', sw: 0.18 }),
        rect(b, { name: '录制键', x: 48.2, y: 40.6, w: 2.4, h: 2.4, r: 1.2, fill: '#e8302a' }),
        rect(b, { name: '右键菜单', x: 77.2, y: 4.6, w: 19.6, h: 23, r: 1.2, fill: 'rgba(255,255,255,0.78)', shadow: 1, shadowColor: 'rgba(0,0,0,0.12)' }),
        ...menu.map((m, i) => ui(m, 79, 6.6 + i * 3.4, 1, i === menu.length - 1 ? '#e8302a' : '#2a2a2e', 500, '菜单项')),
        rect(b, { name: '快捷菜单', x: 60.4, y: 11.2, w: 21.6, h: 3.4, r: 1.7, fill: '#ffffff', shadow: 0.8, shadowColor: 'rgba(0,0,0,0.15)' }),
        ui('拷贝    全选    查询  ›', 62.2, 12.9, 1.05),
        rect(b, { name: '备忘卡', x: 77.2, y: 32.6, w: 19.6, h: 6, r: 0.8, fill: '#fffdf2', shadow: 0.6, shadowColor: 'rgba(0,0,0,0.12)' }),
        rect(b, { name: '备忘竖线', x: 79, y: 34, w: 0.25, h: 3.2, fill: '#c8a020' }),
        ui('新手剪辑课', 80, 35, 1),
        rect(b, { name: '程序坞', x: 8.4, y: 46.6, w: 83.2, h: 7.6, r: 2, fill: 'rgba(255,255,255,0.55)', shadow: 0.8, shadowColor: 'rgba(0,0,0,0.1)' }),
        ...dock.map((c, i) => rect(b, { name: `程序坞图标 ${i + 1}`, x: 10.2 + i * 5.7, y: 47.6, w: 4.8, h: 4.8, r: 1.1, fill: c })),
        icon(b, 'star', { name: '星星', cx: 29, cy: 34.6, size: 2.2, color: '#ffffff' }),
        icon(b, 'star', { name: '星星', cx: 66.6, cy: 37, size: 2.2, color: '#ffffff' }),
        text(b, '氛围感', { name: '第一行', x: 49.6, y: 29, size: 7.4, ls: -0.3, font: 'sans', weight: 900, color: '#ffffff', shadow: 1.2, shadowColor: 'rgba(80,60,40,0.4)' }),
        text(b, '剪辑', { name: '第二行', x: 49.6, y: 36.4, size: 7.4, font: 'sans', weight: 900, color: '#fbf2c4', color2: '#e8d47a', shadow: 1.2, shadowColor: 'rgba(80,60,40,0.4)' })
      ]
    })
  }
}

// ---------------------------------------------------------------------------
// 03 教你剪出好看的 vlog：书桌前的抠图人像（戴耳机）压在一组复古黄色宋体字前面：小字「教你」、超大「剪出」、中号「好看的」、大号「vlog」，斜着错落排
// ---------------------------------------------------------------------------
const betterVlogs: CoverPresetDef = {
  id: 'cv-ldj03',
  name: '教你剪出好看的 vlog',
  style: '复古黄字 · 抠图人像',
  tags: ['know', 'vlog', 'warm', 'wide'],
  wide: true,
  build: (b) => {
    const y = style({ font: 'serif', weight: 900, color: '#f6d23a', shadow: 0.8, shadowColor: 'rgba(60,40,10,0.35)', sy: 0.2 })
    return makeSpec(b, {
      bg: '#c8b8a8',
      photo: bgArt(b, [
        { full: { sky: ['#e0d4c8', '#cbbcac', '#a8988a'] } },
        rr(0, 12, 22, 16, 0.6, '#2a2a30') + rr(0.8, 12.8, 20.4, 14, 0.3, '#3a4a5a') + rr(-3, 36, 70, 2, 0, '#f2efe8') + rr(-3, 38, 70, 22, 0, '#d8c8b4') +
          rr(70, 8, 14, 30, 0, '#f4f2ee') + rr(12, 34, 12, 4, 0.5, '#d8d8dc') + `${blurF('h', 0.3)}<g filter="url(#h)">${rr(52, 30, 14, 26, 3, '#e8e8ea')}</g>`
      ]),
      layers: [
        text(b, '教你', { name: '小字', x: 13.4, y: 6.6, pin: 'left', size: 4.6, italic: true, ...y }),
        text(b, '剪出', { name: '超大字', x: 25, y: 14.6, pin: 'left', size: 16, ...y }),
        text(b, '好看的', { name: '中号字', x: 52, y: 22.8, pin: 'left', size: 6.6, rot: -4, ...y }),
        text(b, 'vlog', { name: '大号字', x: 55, y: 31.6, pin: 'left', size: 11, italic: true, ...y }),
        who(b, { x: 24, y: 17, w: 28, y2: WIDE }, girl(0.5, 0.72, ['#141010', '#1a1a1e'], 0.8))
      ]
    })
  }
}

// ---------------------------------------------------------------------------
// 04 自己拍自己：左边坐在桌前的人、右边三脚架上的手机两张照片（中间一道黑缝），底部白色宋体粗字
// ---------------------------------------------------------------------------
const filmYourself: CoverPresetDef = {
  id: 'cv-ldj04',
  name: '自己拍自己',
  style: '左右两图 · 宋体粗字',
  tags: ['know', 'wide'],
  wide: true,
  build: (b) =>
    makeSpec(b, {
      bg: '#1a1a1a',
      photo: bgArt(b, [{ full: { sky: ['#1a1a1a'] } }]),
      layers: [
        shot(b, 1, { x: 0, y: 0, w: 59.6, y2: WIDE }, ['#e8e4dc', '#c8c0b4', '#8a6a4a'], { frag: rr(-2, -2, 18, 60, 0, '#d8d4cc') + rr(-2, 40, 64, 20, 0, '#a87a52'), fig: { kind: 'bustMale', x: 0.48, y: 0.98, h: 0.92, tone: ['#2a1e18', '#8a9a6a'] } }),
        shot(b, 2, { x: 60.2, y: 0, w: 39.8, y2: WIDE }, ['#ece8e2', '#d8d2c8', '#a87a52'], {
          frag: rr(-2, 34, 44, 26, 0, '#b8885a') + rr(10, 6, 18, 9, 1.4, '#2a3048') + rr(18, 15, 2, 14, 0, '#1a1a1a') + `<path d="M19 28L10 44M19 28L28 44M19 28V44" stroke="#1a1a1a" stroke-width="1"/>`
        }),
        text(b, '自己拍自己', { name: '主标题', x: 50, y: 47.6, size: 8.6, ls: 0.6, font: 'serif', weight: 900, color: '#ffffff', shadow: 1.4, shadowColor: 'rgba(0,0,0,0.55)', sy: 0.3 })
      ]
    })
}

// ---------------------------------------------------------------------------
// 05 产后护理之家：满版照片（三个穿护理服的人、婴儿床），底部亮黄超粗圆字（深色描边 + 白色外描边），左上一个斜着的黑底小标签
// ---------------------------------------------------------------------------
const careHome: CoverPresetDef = {
  id: 'cv-ldj05',
  name: '产后护理之家',
  style: '综艺描边大字 · 小标签',
  tags: ['daily', 'vlog', 'fire', 'wide'],
  wide: true,
  build: (b) =>
    makeSpec(b, {
      bg: '#e8e4e0',
      photo: bgArt(b, [
        { full: { sky: ['#f2f0ee', '#e4e0dc', '#c8c4c0'] } },
        rr(8, 8, 30, 30, 4, '#f4f6f8', 'stroke="#d8dce0" stroke-width="0.4"') + rr(12, 16, 22, 14, 2, '#eef2f6') + rr(60, -3, 12, 64, 0, '#d8d2ca'),
        {
          sky: [],
          figures: [
            { kind: 'bust', x: 0.14, y: 0.82, h: 0.72, tone: ['#3a2a22', '#a8b0b8'] },
            { kind: 'bust', x: 0.46, y: 0.86, h: 0.78, tone: ['#3a2a22', '#a8b0b8'] },
            { kind: 'bust', x: 0.82, y: 0.84, h: 0.74, tone: ['#4a3428', '#a8b0b8'] }
          ]
        }
      ]),
      layers: [
        text(b, '产后护理之家', { name: '主标题', x: 51.5, y: 44.4, size: 8.4, fitW: 74, font: 'douyin', weight: 700, color: '#fbea3a', stroke: '#3a2614', sw: 0.6, stroke2: '#ffffff', sw2: 1.1, shadow: 1, shadowColor: 'rgba(0,0,0,0.35)' }),
        text(b, '打工仔', { name: '小标签', x: 17.6, y: 36.6, size: 2.6, font: 'sans', weight: 900, color: '#ffffff', bg: '#1a1a1a', pad: 0.6, r: 0.8, rot: -16, bgStroke: '#ffffff', bgSw: 0.3 })
      ]
    })
}

// ---------------------------------------------------------------------------
// 06 硅谷工程师教你写程序！：满版照片（明亮客厅里的人），五组白字黑描边的综艺字：左上「零基础」+ 蓝色 OK 方块、右上两行斜着的小字、
// 左中「硅谷工程师」、右下一行青白渐变大字
// ---------------------------------------------------------------------------
const coding: CoverPresetDef = {
  id: 'cv-ldj06',
  name: '硅谷工程师教你写程序！',
  style: '综艺描边字 · 多组排版',
  tags: ['know', 'fire', 'wide'],
  wide: true,
  build: (b) => {
    const pop = style({ font: 'douyin', weight: 700, color: '#ffffff', stroke: '#111111', sw: 0.6, shadow: 0.01, shadowColor: 'rgba(0,0,0,0.85)', sx: 0.3, sy: 0.5 })
    const r = rnd(70)
    let toys = ''
    for (let i = 0; i < 8; i += 1) toys += circ(20 + r() * 12, 8 + r() * 14, 1 + r() * 1.4, ['#f2c4d0', '#c8e0f0', '#f6e0a0', '#d8d0f0'][i % 4] ?? '#f2c4d0')
    return makeSpec(b, {
      bg: '#e4e2de',
      photo: bgArt(b, [
        { full: { sky: ['#f2f0ec', '#e4e2de', '#c8c4c0'] } },
        rr(18, 4, 16, 34, 0.5, '#f8f8f6', 'stroke="#d8d8d4" stroke-width="0.3"') + toys + rr(-3, 38, 40, 22, 0, '#d8d4ce') + rr(76, -3, 27, 64, 0, '#f4f4f2'),
        { sky: [], figures: [girl(0.48, 0.95, ['#2a2020', '#f4f4f2'], 1.05)] }
      ]),
      layers: [
        text(b, '零基础', { name: '左上字', x: 13.6, y: 9.2, size: 4.6, rot: -3, ...pop }),
        rect(b, { name: 'OK 方块', x: 22.2, y: 5.6, w: 6.6, h: 6, r: 1.2, fill: '#5ab0f6', fill2: '#2a7ae0', angle: 0, stroke: '#ffffff', sw: 0.3, rot: -3 }),
        text(b, 'OK', { name: 'OK', x: 25.5, y: 8.6, size: 3.4, font: 'sans', weight: 900, color: '#ffffff', rot: -3 }),
        text(b, '初学者必看的', { name: '右上字 1', x: 76.4, y: 6.6, size: 4.4, rot: 3, ...pop }),
        text(b, 'AI 编程示范！', { name: '右上字 2', x: 75.4, y: 12.8, size: 4.4, rot: 3, ...pop }),
        text(b, '硅谷工程师', { name: '左中大字', x: 21.6, y: 33.4, size: 6.6, ...pop, color: '#fffbe6', sw: 0.9, stroke2: '#ffffff', sw2: 1.5 }),
        text(b, '教你写程序！', { name: '主标题', x: 71, y: 46.6, size: 9.2, font: 'douyin', weight: 700, color: '#e8fbff', color2: '#7ae0f0', stroke: '#111111', sw: 0.9, stroke2: '#ffffff', sw2: 1.5, shadow: 0.01, shadowColor: 'rgba(0,0,0,0.85)', sx: 0.4, sy: 0.6 })
      ]
    })
  }
}

// ---------------------------------------------------------------------------
// 07 第2集 早餐：街边小吃摊的满版照片（老树、红色店面、坐着吃东西的人），右上黄色斜体集数 + 黄色超粗字（系列片：改集数和菜名）
// ---------------------------------------------------------------------------
const episode: CoverPresetDef = {
  id: 'cv-ldj07',
  name: '第2集 早餐',
  style: '系列集数 · 黄色粗字',
  tags: ['travel', 'vlog', 'wide'],
  wide: true,
  build: (b) =>
    makeSpec(b, {
      bg: '#4a3a30',
      photo: bgArt(b, [
        { full: { sky: ['#5a4a3a', '#6a4a3a', '#8a6a5a'] } },
        `${blurF('t', 0.8)}<g filter="url(#t)">${rr(-3, -3, 106, 20, 0, '#4a5a3a')}${rr(10, 6, 30, 22, 0, '#8a3a2a')}${rr(56, 10, 22, 30, 0, '#6a5a4a')}${circ(14, 40, 7, '#3a4a6a')}${circ(28, 36, 5, '#c8a090')}</g>` +
          rr(30, 46, 50, 12, 1, '#e8d8c8'),
        { sky: [], figures: [girl(0.6, 0.6, ['#1a1414', '#6ab8b0'], 0.92)] }
      ]),
      layers: [
        text(b, 'ep.2', { name: '集数', x: 71, y: 7.4, size: 5.4, font: 'sans', weight: 900, italic: true, color: '#f6c62a', shadow: 0.8, shadowColor: 'rgba(0,0,0,0.4)' }),
        text(b, '早餐', { name: '主标题', x: 86.4, y: 7, size: 8.2, font: 'sans', weight: 900, color: '#f6c62a', shadow: 0.8, shadowColor: 'rgba(0,0,0,0.4)' })
      ]
    })
}

export const SHEET40: CoverPresetDef[] = [howIEdit, aesthetic, betterVlogs, filmYourself, careHome, coding, episode]
