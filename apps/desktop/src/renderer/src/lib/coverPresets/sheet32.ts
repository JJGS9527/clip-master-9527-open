/**
 * 封面预设 · 李多慧参考 · 知识博主（女生出镜）六款（横版 16:9，参考「参考/剪辑风格参考/李多慧」里的 YouTube 缩略图）：
 * 01 其实很简单（How to Use AI to Actually Practice English）：暖色房间里对着麦克风的半身像，头两边各一组白色宋体粗字，右边那组下面一道粉色下划线，
 *    左上一张白色对话气泡、右下一张粉色气泡（几道字条 + 滑块）；
 * 02 /AI 剪辑（I Let Claude Code Edit My Video）：上面白、下面深色剪辑软件界面，超大红色粗字压在抠图半身像身后，左边「分析 → 剪辑 → 渲染」三个节点 + 进度条；
 * 03 走进 AI 公司总部（Inside OpenAI's Secret SF HQ）：左边蓝色海报墙（黄块 + 橙色光团），右边暖色办公室和戴眼镜的人，海报上一个白色圆标 + 两行白色粗字；
 * 04 一张桌子的工作室（My Entire YouTube Studio on One Desk）：青色底、白色大球形柔光箱、白桌面、机械臂上的相机麦克风监视器，五处白字标注 + 手绘小箭头；
 * 05 你的标题真的很无聊（give me 8 minutes, I'll make your titles 81% better）：画满粉笔涂鸦的白板，正中抠图半身像，左边两行黑色粗圆字，右边一行黑字 + 红色笔刷底白字；
 * 06 点击率拉满（give me 9 minutes, I'll make your thumbnails 81% better）：浅灰底一排缩略图卡片（中间一张彩色是换图格），顶上斜体宋体 + 黑体两段大字和灰色对勾，正中抠图半身像。
 *
 * 品牌名、logo（Claude、OpenAI 的标志）不写不画：03 的圆标是通用图形，英文标题都换成中文。
 * 02 / 05 / 06 的人是抠图格（字或卡片压在人身后 / 身前），01 / 03 / 04 的人和器材画在底图里，整张换成自己的照片。
 */
import { icon, makeSpec, rect, text, textEnd, type CoverPresetDef, type TextOpt } from './kit'
import { WIDE, bgArt, blurF, cellArt, circ, curveArrow, glowAt, glyph, linG, n2, rnd, rr, shelf, who, type Pt, style } from './ldh'

// ---------------------------------------------------------------------------
// 01 其实很简单：暖色房间（左边窗外城景、黑色麦克风），头两边白色宋体粗字，右边那组下面一道粉色下划线，两张对话气泡卡片
// ---------------------------------------------------------------------------
const simple: CoverPresetDef = {
  id: 'cv-ldb01',
  name: '其实很简单',
  style: '头两边分字 · 气泡卡片',
  tags: ['know', 'warm', 'wide'],
  wide: true,
  build: (b) => {
    const word = style({ font: 'serif', weight: 900, color: '#ffffff', shadow: 1, shadowColor: 'rgba(60,30,20,0.5)', sy: 0.3 })
    const bar = (x: number, y: number, w: number, c: string) => rect(b, { name: '字条', x, y, w, h: 0.7, r: 0.35, fill: c })
    return makeSpec(b, {
      bg: '#7a5e4c',
      photo: bgArt(b, [
        { full: { sky: ['#8f7563', '#7a5e4c', '#5a4436'] } },
        blurF('b', 0.5) +
          '<g filter="url(#b)">' +
          rr(-2, -2, 27, 42, 0, '#9aa7b2') +
          rr(-2, 22, 27, 18, 0, '#6d7a83') +
          rr(8, 22, 3, 12, 0, '#55626b') +
          rr(15, 25, 4, 9, 0, '#5f6b73') +
          rr(24.5, -2, 1.6, 44, 0, '#2a211c') +
          rr(-2, 39, 104, 20, 0, '#4c3a30') +
          glowAt('w', 70, 12, 22, 14, '#b08a70', 0.5, 5) +
          '</g>' +
          `<g transform="rotate(-18 22 35)">${rr(12, 32, 20, 6, 3, '#151515')}${rr(28, 33, 6, 4, 1, '#222')}</g>`,
        { sky: [], figures: [{ kind: 'bust', x: 0.47, y: 1.06, h: 0.94, tone: ['#5a3a2a', '#efe6da'] }] }
      ]),
      layers: [
        rect(b, { name: '左边气泡', x: 5.5, y: 18.6, w: 27, h: 8, r: 2.2, fill: '#ffffff', shadow: 1.2, shadowColor: 'rgba(0,0,0,0.25)' }),
        bar(8, 20.6, 16, '#c9c9cf'),
        bar(8, 22.4, 9, '#c9c9cf'),
        bar(17.6, 22.4, 5, '#f2a3c4'),
        bar(8, 24.2, 13, '#c9c9cf'),
        bar(22, 24.2, 3, '#f2a3c4'),
        icon(b, 'bars', { name: '声波', cx: 28.6, cy: 22.4, size: 2.6, color: '#555560' }),
        rect(b, { name: '右边气泡', x: 65.5, y: 33, w: 29.5, h: 11.5, r: 2.4, fill: '#ffe3ee', stroke: '#ffffff', sw: 0.35, shadow: 1.2, shadowColor: 'rgba(0,0,0,0.25)' }),
        bar(68, 35.6, 24, '#c7b9c0'),
        bar(68, 38.4, 24, '#c7b9c0'),
        bar(68, 41.2, 16, '#c7b9c0'),
        rect(b, { name: '滑块 1', x: 72, y: 35.2, w: 5, h: 1.4, r: 0.7, fill: '#ff2e86' }),
        rect(b, { name: '滑块 2', x: 82, y: 38, w: 5, h: 1.4, r: 0.7, fill: '#ff2e86' }),
        rect(b, { name: '滑块 3', x: 70, y: 40.8, w: 5, h: 1.4, r: 0.7, fill: '#ff2e86' }),
        text(b, '其实', { name: '左边大字', x: 3, y: 9, pin: 'left', size: 9.6, ...word }),
        text(b, '很简单', { name: '右边大字', x: 96.5, y: 9, pin: 'right', size: 9.6, ...word }),
        rect(b, { name: '粉色下划线', x: 61, y: 14.2, w: 37, h: 0.9, r: 0.45, fill: '#ff2e86' })
      ]
    })
  }
}

// ---------------------------------------------------------------------------
// 02 /AI 剪辑：上半白底、下半深色剪辑界面（左边素材卡、三个节点、进度条、胶片条、绿色波形，右边属性列表 + 紫色时间线），
// 超大红字压在抠图半身像身后
// ---------------------------------------------------------------------------
function editorPanel(): string {
  const r = rnd(19)
  let s = linG('pn', ['#2a2b3d', '#17182a'])
  s += `<path d="M-2 24.5Q-2 22 1 22H99Q102 22 102 24.5V70H-2Z" fill="url(#pn)"/>`
  // 左边素材卡
  s += rr(8.5, 24.6, 16, 6, 0.8, '#3a3b4f') + rr(10, 25.6, 5, 4, 0.4, '#8b8fa6') + rr(16, 25.6, 5, 4, 0.4, '#6f7389')
  // 节点连线
  s += rr(11, 32.4, 22, 0.25, 0, '#6b6d85')
  // 胶片条
  for (let i = 0; i < 7; i += 1) s += rr(i * 4.4, 41.2, 4, 4.4, 0.3, '#e8e8ee') + rr(i * 4.4 + 0.5, 41.8, 3, 3.2, 0.2, ['#4a4e60', '#6a5e58', '#556070'][i % 3] ?? '#4a4e60')
  // 绿色波形
  let d = ''
  for (let i = 0; i < 70; i += 1) {
    const x = 0.5 + i * 0.42
    const a = 0.3 + r() * 1.3
    d += `M${n2(x)} ${n2(49 - a)}V${n2(49 + a)}`
  }
  s += `<path d="${d}" stroke="#3fe07a" stroke-width="0.22"/>`
  // 右边属性列表
  for (let c = 0; c < 3; c += 1)
    for (let i = 0; i < 9; i += 1) s += rr(68 + c * 10.5, 24 + i * 1.6, 3 + r() * 5, 0.5, 0.2, '#7a7d95', 'opacity="0.8"')
  // 中间缩略图窗
  s += rr(78, 30, 13, 8, 0.6, '#30324a') + rr(79, 31, 5, 4.5, 0.3, '#7d8299') + rr(85, 31, 5, 4.5, 0.3, '#606580')
  // 紫色时间线 + 菱形关键帧
  for (let i = 0; i < 4; i += 1) s += rr(70 + r() * 4, 41 + i * 4, 30, 1.8, 0.4, ['#8a5cff', '#6f4ce0', '#a07aff'][i % 3] ?? '#8a5cff', 'opacity="0.85"')
  for (let i = 0; i < 6; i += 1) s += `<rect x="${n2(77 + (i % 3) * 7)}" y="${n2(44 + Math.floor(i / 3) * 7)}" width="1" height="1" fill="#ffffff" transform="rotate(45 ${n2(77.5 + (i % 3) * 7)} ${n2(44.5 + Math.floor(i / 3) * 7)})"/>`
  return s
}

const aiEdit: CoverPresetDef = {
  id: 'cv-ldb02',
  name: '/AI 剪辑',
  style: '超大红字 · 软件界面',
  tags: ['know', 'wide'],
  wide: true,
  build: (b) => {
    const node = (x: number, label: string, done: boolean, ring: string) => [
      { ...rect(b, { name: `节点 ${label}`, x: x - 1.6, y: 30.8, w: 3.2, h: 3.2, r: 1.6, fill: done ? '#ff7a3c' : 'rgba(0,0,0,0)', stroke: ring, sw: 0.3 }) },
      text(b, label, { name: `节点字 ${label}`, x, y: 35.4, size: 1.35, font: 'sans', weight: 500, italic: true, color: '#e8e8f2' })
    ]
    return makeSpec(b, {
      bg: '#ffffff',
      photo: bgArt(b, [{ full: { sky: ['#ffffff', '#f6f6f8', '#1c1d2e', '#16172a'] } }, editorPanel()]),
      layers: [
        text(b, '/AI 剪辑', { name: '主标题', x: 48, y: 12.8, size: 19, fitW: 68, font: 'sans', weight: 900, color: '#e3141b', color2: '#a50c11', italic: false }),
        ...node(11, '分析', true, '#ff9a5c'),
        ...node(22, '剪辑', false, '#ff7a3c'),
        ...node(33, '渲染', false, '#c9cbe0'),
        rect(b, { name: '进度条底', x: 3, y: 37, w: 27, h: 3.4, r: 1.7, fill: '#2b2c40' }),
        rect(b, { name: '进度条', x: 7.5, y: 39, w: 17, h: 0.6, r: 0.3, fill: '#ff8a4a' }),
        icon(b, 'sparkle', { name: '小星芒', cx: 5.3, cy: 38.6, size: 2, color: '#ff8a4a' }),
        text(b, '剪辑中…', { name: '进度字', x: 7.5, y: 37.9, pin: 'left', size: 1.2, font: 'sans', weight: 500, italic: true, color: '#d8d8e4' }),
        who(b, { x: 45, y: 8, w: 50, y2: WIDE }, { kind: 'bust', x: 0.5, y: 0.88, h: 0.94, tone: ['#2a2020', '#efe5d6'] })
      ]
    })
  }
}

// ---------------------------------------------------------------------------
// 03 走进 AI 公司总部：左边蓝色海报墙 + 底下白色椅背，右边暖色办公室（环形吊灯、书架、绿植）里戴眼镜的人，海报上白色圆标 + 两行白色粗字
// ---------------------------------------------------------------------------
const hq: CoverPresetDef = {
  id: 'cv-ldb03',
  name: '走进 AI 公司总部',
  style: '探店大字 · 海报墙',
  tags: ['know', 'daily', 'wide'],
  wide: true,
  build: (b) => {
    const word = style({ font: 'sans', weight: 900, color: '#ffffff', shadow: 1.2, shadowColor: 'rgba(20,30,60,0.65)', sy: 0.35 })
    let lines = ''
    const r = rnd(4)
    for (let i = 0; i < 9; i += 1) lines += rr(17 + i * 2.6, 2 + r() * 6, 0.25, 18 + r() * 18, 0, '#ffffff', 'opacity="0.35"')
    let slats = ''
    for (let i = 0; i < 12; i += 1) slats += rr(6 + i * 2.5, 41 + Math.abs(i - 6) * 0.5, 1.3, 20, 0.6, '#f4f4f2')
    return makeSpec(b, {
      bg: '#cdb9a2',
      photo: bgArt(b, [
        { full: { sky: ['#efe8de', '#d9c8b4', '#a88e78'] } },
        // 右边办公室：吊顶灯带、环形吊灯、书架、绿植、沙发
        rr(40, -5, 62, 13, 0, '#f3eee6') +
          `<ellipse cx="63" cy="9.5" rx="7" ry="2.2" fill="none" stroke="#fbf6ee" stroke-width="1.6"/>` +
          `<ellipse cx="85" cy="13" rx="3.5" ry="1.1" fill="#fff6e4"/>` +
          shelf(8, 74, 90, [19, 25, 31], 4, '#b98b62', ['#e9d9c0', '#c75a3a', '#4f7a5a', '#d6b47a', '#7da0c0']) +
          rr(91, 8, 6, 40, 0, '#6b5240') +
          circ(70, 30, 4, '#5f8a52') +
          circ(73, 28, 3, '#6f9a5e') +
          rr(62, 34, 18, 6, 2, '#b9a38c'),
        // 左边海报墙
        `${rr(-2, -2, 43, 43, 0, '#3f8fd0')}${rr(-2, -2, 15, 24, 0, '#f2c230')}${lines}` + glowAt('o', 26, 36, 7, 6, '#f2783a', 0.95, 1.6) + rr(-2, 22, 9, 10, 0, '#ffffff', 'opacity="0.85"'),
        slats,
        { sky: [], figures: [{ kind: 'bust', x: 0.53, y: 0.94, h: 0.84, tone: ['#1e1a1a', '#3a2226'] }] }
      ]),
      layers: [
        rect(b, { name: '圆标', x: 19.5, y: 7, w: 12, h: 12, r: 6, fill: '#f4f4f6', shadow: 1, shadowColor: 'rgba(0,0,0,0.25)' }),
        icon(b, 'brain', { name: '圆标图形', cx: 25.5, cy: 13, size: 7.6, color: '#8c8f99' }),
        text(b, '走进', { name: '小字', x: 25.5, y: 23.6, size: 6.4, ...word }),
        text(b, 'AI 公司总部', { name: '主标题', x: 23.5, y: 30.2, size: 6.6, fitW: 35, ...word })
      ]
    })
  }
}

// ---------------------------------------------------------------------------
// 04 一张桌子的工作室：青色底、白色大球形柔光箱、白桌面、机械臂上的相机 / 麦克风 / 监视器，五处白字标注 + 手绘小箭头
// ---------------------------------------------------------------------------
function deskRig(): string {
  let s = ''
  // 柔光箱
  s += circ(33.5, 17, 13.6, '#0e0e0e') + circ(33.5, 17, 12.8, '#f6f7f7') + circ(31.5, 15, 9, '#ffffff', 'opacity="0.7"')
  s += rr(33, 30, 1, 14, 0, '#111111')
  // 桌子
  s += rr(22, 43.4, 57, 1.9, 0.4, '#f3f3f3') + rr(22.5, 45.3, 56, 0.8, 0, '#cfcfcf')
  s += rr(23.5, 46, 1.3, 14, 0, '#151515') + rr(76.2, 46, 1.3, 14, 0, '#151515') + rr(23.5, 52, 54, 0.8, 0, '#222222')
  // 盆栽
  s += rr(33.5, 39.5, 3.5, 4, 0.6, '#f1f1ef') + circ(35.2, 37.6, 2.6, '#6c9a48') + circ(33.6, 38.6, 1.8, '#7cab55') + circ(36.9, 38.4, 1.8, '#5f8c3e')
  // 笔记本
  s += rr(44.5, 35.4, 11, 7.2, 0.5, '#1d1d22') + rr(45.2, 36, 9.6, 6, 0.3, '#e8e8ec') + rr(45.8, 36.6, 3, 2, 0.2, '#c84040') + rr(49.4, 36.6, 4.6, 0.6, 0.2, '#888')
  s += `<path d="M43.5 42.6H56.5L57.5 43.4H42.5Z" fill="#c9c9cd"/>`
  // 机械臂
  s += rr(64, 12, 1.2, 32, 0.4, '#141414') + rr(62.5, 43, 4, 1, 0.3, '#1a6a40')
  s += rr(52, 11.6, 13, 1, 0.4, '#141414') + rr(51.5, 12.6, 4, 3.6, 0.5, '#181818') + circ(53.5, 16.8, 1.1, '#2a2a2a')
  s += rr(58.8, 12.6, 1.5, 6.4, 0.7, '#202020') + rr(57.5, 13.8, 0.9, 1.6, 0.3, '#c83a2a')
  s += rr(51, 28.8, 13.5, 1, 0.4, '#141414') + rr(49.8, 27, 4, 3.6, 0.5, '#181818') + circ(51.8, 31.2, 1, '#2a2a2a')
  s += rr(60.6, 27.4, 5.6, 4.2, 0.4, '#1a1a1a') + rr(61.1, 27.9, 4.6, 3.2, 0.2, '#3c4a5c')
  return s
}

const oneDesk: CoverPresetDef = {
  id: 'cv-ldb04',
  name: '一张桌子的工作室',
  style: '器材标注 · 手绘箭头',
  tags: ['know', 'wide'],
  wide: true,
  build: (b) => {
    const label = (t: string, x: number, y: number, name: string) =>
      text(b, t, { name, x, y, size: 2.7, font: 'sans', weight: 700, color: '#ffffff', lh: 0.95, shadow: 0.8, shadowColor: 'rgba(0,40,45,0.6)', sy: 0.2 })
    const arrow = (a: Pt, c: Pt, z: Pt, name: string) => curveArrow(b, a, c, z, { name, color: '#ffffff', sw: 0.28, head: 1.1 })
    return makeSpec(b, {
      bg: '#1a9aa2',
      photo: bgArt(b, [{ full: { sky: ['#2aaeb3', '#1a9aa2', '#0f6f78'] } }, glowAt('g', 50, 26, 34, 22, '#5fd6d6', 0.55, 6), deskRig()]),
      layers: [
        label('补光灯', 13.2, 4.6, '标注 补光灯'),
        arrow([12.2, 7], [12.4, 9.6], [15.6, 10.6], '箭头 补光灯'),
        label('俯拍\n相机', 55.5, 7.4, '标注 俯拍相机'),
        arrow([55.2, 10.8], [55.4, 12], [55.3, 13.4], '箭头 俯拍相机'),
        label('麦克风', 74.5, 10, '标注 麦克风'),
        arrow([67.6, 11.6], [66.2, 12], [65.6, 13.6], '箭头 麦克风'),
        label('主机位', 51.2, 25.4, '标注 主机位'),
        arrow([51.4, 27.2], [51, 28.4], [51.4, 29.8], '箭头 主机位'),
        label('监视器', 78.4, 27.3, '标注 监视器'),
        arrow([71.6, 27.6], [69.6, 28], [69.2, 30.4], '箭头 监视器')
      ]
    })
  }
}

// ---------------------------------------------------------------------------
// 05 你的标题真的很无聊：画满粉笔涂鸦的白板，正中抠图半身像（拿红笔指着右边的字），左边两行黑色粗圆字，右边一行黑字 + 红色笔刷底白字
// ---------------------------------------------------------------------------
function doodles(): string {
  const st = 'fill="none" stroke="#9c9ca4" stroke-width="0.28" stroke-linecap="round" stroke-linejoin="round"'
  let s = `<g ${st}>`
  s += `<circle cx="5" cy="3" r="8.5"/><path d="M5 3L13.5 3M5 3L-1 -3.5"/>`
  s += `<path d="M44 6V0.5M46 6V-1H49V6M51 6V2H54V6M42 6H57"/>`
  s += `<path d="M67 2.4Q67 -0.6 70 -0.6Q73 -0.6 73 2.2Q73 4 70.4 5.2V7"/><circle cx="70.4" cy="9" r="0.3"/>`
  s += `<path d="M77 3L86 1.5L93 4V11L86 9L77 10.5Z M86 1.5V9"/>`
  s += `<path d="M2 33V55H24M5 50Q10 40 14 44T22 34"/><path d="M9 40L13 39M26 48L31 46M28 52Q30 49 33 52"/>`
  s += `<path d="M66 50L70 44L73 49M78 38L81 33"/>`
  s += '</g>'
  s += `<g fill="none" stroke="#d84646" stroke-width="0.35"><rect x="24.5" y="0.5" width="8.5" height="5.5"/><path d="M27.5 1.8L30.5 3.2L27.5 4.6Z"/></g>`
  s += glyph('bulb', 92, 37, 6, '#8e8e96', 4) + glyph('pen', 75, 44, 5, '#a2a2aa', 4)
  return s
}

const boring: CoverPresetDef = {
  id: 'cv-ldb05',
  name: '你的标题真的很无聊',
  style: '白板涂鸦 · 笔刷底',
  tags: ['know', 'wide'],
  wide: true,
  build: (b) => {
    const ink = style({ font: 'douyin', weight: 700, color: '#121212' })
    return makeSpec(b, {
      bg: '#dcdcdf',
      photo: bgArt(b, [{ full: { sky: ['#e7e7ea', '#dcdce0', '#cfcfd4'] } }, glowAt('g', 50, 25, 30, 20, '#f2f2f4', 0.8, 6), doodles()]),
      layers: [
        who(b, { x: 22, y: 10, w: 56, y2: WIDE }, { kind: 'bust', x: 0.5, y: 0.93, h: 0.96, tone: ['#2e2220', '#c3262b'] }),
        text(b, '你的', { name: '小字', x: 4, y: 17.6, pin: 'left', size: 4.6, ...ink }),
        text(b, '标题', { name: '大字', x: 4, y: 24.4, pin: 'left', size: 8.4, ...ink }),
        text(b, '真的', { name: '右边黑字', x: 53.5, y: 23.6, pin: 'left', size: 5.4, ...ink }),
        text(b, '很无聊', { name: '笔刷字', x: 68.2, y: 24, pin: 'left', size: 5.6, font: 'douyin', weight: 700, color: '#ffffff', bg: '#e3141b', plate: 'brush', pad: 1.6, seed: 3 })
      ]
    })
  }
}

// ---------------------------------------------------------------------------
// 06 点击率拉满：浅灰底一排斜放的缩略图卡片（中间一张彩色的是换图格），卡片下面头像点 + 两道字条，顶上斜体宋体 + 黑体大字 + 灰色对勾，正中抠图半身像
// ---------------------------------------------------------------------------
const clickMax: CoverPresetDef = {
  id: 'cv-ldb06',
  name: '点击率拉满',
  style: '缩略图墙 · 混排大字',
  tags: ['know', 'zen', 'wide'],
  wide: true,
  build: (b) => {
    const a: TextOpt = { name: '斜体字', x: 24, y: 7.6, pin: 'left', size: 8.6, font: 'serif', weight: 900, italic: true, color: '#141414' }
    const end = textEnd('点击率', a)
    const bo: TextOpt = { name: '黑体字', x: end + 0.8, y: 7.6, pin: 'left', size: 8.6, font: 'sans', weight: 900, color: '#141414' }
    const end2 = textEnd('拉满', bo)
    const card = (x: number, w: number) => [
      rect(b, { name: '缩略图卡片', x, y: 15.4, w, h: 7.6, r: 1, fill: '#c9c9cd', fill2: '#b4b4b9', angle: 0, stroke: '#e6e6e8', sw: 0.25, shadow: 0.8, shadowColor: 'rgba(0,0,0,0.2)' }),
      rect(b, { name: '头像点', x: x + 0.4, y: 24.6, w: 1.4, h: 1.4, r: 0.7, fill: '#7a7a80' }),
      rect(b, { name: '字条', x: x + 2.4, y: 24.6, w: w * 0.55, h: 0.6, r: 0.3, fill: '#58585e' }),
      rect(b, { name: '字条', x: x + 2.4, y: 25.8, w: w * 0.4, h: 0.6, r: 0.3, fill: '#8a8a90' })
    ]
    return makeSpec(b, {
      bg: '#d6d6d9',
      photo: bgArt(b, [{ full: { sky: ['#e1e1e4', '#d6d6d9', '#c8c8cc'] } }]),
      layers: [
        ...card(1.5, 17),
        ...card(65.5, 17.5),
        ...card(85, 17),
        ...card(46.5, 16.5),
        rect(b, { name: '高亮卡片厚度', x: 20.5, y: 14.6, w: 21.5, h: 8.6, r: 1.1, fill: '#9a9aa0' }),
        cellArt(b, '缩略图（换成自己的图）', { x: 20.5, y: 13.8, w: 21.5, h: 8.6 }, [linG('rb', ['#ff7a9a', '#ffc04a', '#6fe08a', '#4fc6f0', '#b07aff'], 1, 0.3) + rr(-2, -2, 26, 13, 0, 'url(#rb)')], { r: 1.1, shadow: 1.5 }),
        rect(b, { name: '头像点', x: 20.9, y: 24.6, w: 1.4, h: 1.4, r: 0.7, fill: '#7a7a80' }),
        rect(b, { name: '字条', x: 23, y: 24.6, w: 11, h: 0.6, r: 0.3, fill: '#58585e' }),
        who(b, { x: 40, y: 20, w: 44, y2: WIDE }, { kind: 'bust', x: 0.48, y: 0.84, h: 0.83, tone: ['#2e2220', '#c3262b'] }),
        text(b, '点击率', a),
        text(b, '拉满', bo),
        rect(b, { name: '对勾圆', x: end2 + 1.4, y: 4.3, w: 6.6, h: 6.6, r: 3.3, fill: '#5b5b60' }),
        icon(b, 'check', { name: '对勾', cx: end2 + 4.7, cy: 7.6, size: 4, color: '#ffffff', sw: 0.6 })
      ]
    })
  }
}

export const SHEET32: CoverPresetDef[] = [simple, aiEdit, hq, oneDesk, boring, clickMax]
