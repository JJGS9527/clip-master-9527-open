/**
 * 封面预设 · 李多慧参考 · 器材 / 教程大字六款（横版 16:9，参考「参考/剪辑风格参考/李多慧」里的 YouTube 缩略图）：
 * 01 100元影棚（$100 Cinematic YouTube Studio Setup）：暗色房间、两盏斜着的平板灯，正中三脚架上横放的手机（屏幕是照片格），顶上白色粗黑大字；
 * 02 用 AI 做动态图形（How To Create INSANE Animations With AI）：一墙浅色界面卡片，顶上一层白雾 + 黑色宋体粗字 + 橙色星芒，正中抠图半身像；
 * 03 轻松搭建（How to Edit Videos With ChatGPT + Claude）：绿 → 橙的横向渐变底、右边笔记本里的剪辑界面，两块立体图标格，左边抠图半身像，底部白色描边大字；
 * 04 不需要昂贵器材（How to Film YouTube Videos on Your Phone）：糊开的室内，右边三脚架上的手机（屏幕照片格），左边红色图标格 + 白色手绘箭头，顶上大字；
 * 05 免费…（How to Make AI Edit Your Videos in Instagram Edits）：紫蓝渐变底、正中笔记本剪辑界面、左下发粉光的图标格，右边抠图半身像在指；
 * 06 ABF 排行（The Best Ways To Make Money on YouTube）：左边绿 / 黄 / 红三档字母块，深青底上一格格图标（第一档打码），右边抠图半身像托腮。
 *
 * 品牌的 logo（YouTube 播放键、各家 AI 工具和应用的图标）都不画：做成「图标格」（模板填空里换成自己的图标），占位是通用图形。
 * 英文标题换成中文，字的位置、粗细、描边投影照参考。人像都是抠图格（换图后点「抠图」），手机屏幕、底图是普通换图格。
 */
import { type CoverImageLayer } from '../coverDraw'
import { icon, makeSpec, rect, text, type Board, type BoxOpt, type CoverPresetDef } from './kit'
import {
  BIG,
  SOFT,
  WIDE,
  bgArt,
  blurF,
  cameraUi,
  cellArt,
  circ,
  curveArrow,
  decoArt,
  editorUi,
  glowAt,
  glyph,
  laptop,
  linG,
  n2,
  rnd,
  rr,
  shelf,
  tile,
  who
} from './ldh'

/** 横放的手机（三脚架夹着）：机身、屏幕照片格、取景界面、时间码。screen = 屏幕框，art = 屏幕的占位插画 */
function phoneRig(
  b: Board,
  o: { body: BoxOpt; screen: BoxOpt; clamp: BoxOpt; pole: { x: number; w: number; y: number }; art: Parameters<typeof cellArt>[3] }
): Array<ReturnType<typeof rect> | CoverImageLayer | ReturnType<typeof text>> {
  const s = o.screen
  const sh = s.h ?? s.w
  return [
    rect(b, { name: '三脚架', x: o.pole.x, y: o.pole.y, w: o.pole.w, y2: WIDE, fill: '#151517', fill2: '#0a0a0b', angle: 90 }),
    rect(b, { name: '云台', x: o.pole.x - o.pole.w * 0.35, y: o.pole.y - 0.4, w: o.pole.w * 1.7, h: o.pole.w * 1.1, r: o.pole.w * 0.4, fill: '#1d1d20' }),
    rect(b, { name: '手机夹', ...o.clamp, r: 0.6, fill: '#1b1b1e', fill2: '#0d0d0f' }),
    rect(b, { name: '手机', ...o.body, r: (o.body.h ?? 20) * 0.15, fill: '#0c0c0e', stroke: '#4a4a52', sw: 0.22, shadow: 1.6, shadowColor: 'rgba(0,0,0,0.6)' }),
    cellArt(b, '手机画面', s, o.art, { r: sh * 0.09 }),
    decoArt(b, '取景界面', s, [cameraUi(0, 0, s.w, sh)]),
    text(b, '00:00:00', { name: '时间码', x: s.x + s.w / 2, y: s.y + sh * 0.075, size: sh * 0.05, font: 'mono', weight: 400, color: '#ffffff' })
  ]
}

// ---------------------------------------------------------------------------
// 01 100元影棚：暗房间 + 两盏平板灯 + 后面站着摊手的人，正中横放的手机，顶上白色大字（白 → 浅灰渐变 + 深色描边）
// ---------------------------------------------------------------------------
const studio: CoverPresetDef = {
  id: 'cv-lda01',
  name: '100元影棚',
  style: '器材大字 · 手机取景框',
  tags: ['know', 'dark', 'wide'],
  wide: true,
  build: (b) =>
    makeSpec(b, {
      bg: '#1b1819',
      photo: bgArt(b, [
        { full: { sky: ['#1f1b1c', '#272223', '#141213'] } },
        blurF('b', 0.45) +
          '<g filter="url(#b)">' +
          shelf(3, 4, 96, [21, 33.5, 46], 8.5, '#2b2526', ['#3b3133', '#4c3e3b', '#2f2a30', '#5c4a41', '#3a3639']) +
          glowAt('w', 77, 37, 9, 7, '#ff9636', 0.9, 2.5) +
          glowAt('c', 14, 34, 9, 11, '#7d9cba', 0.35, 4) +
          `<g transform="rotate(-13 11 18)">${rr(1.5, 4, 19, 26, 1.6, '#1b1e21')}${rr(2.8, 5.3, 16.4, 23.4, 1.1, '#52616b')}</g>` +
          `<g transform="rotate(11 85 18)">${rr(74, 3.5, 23, 29, 1.8, '#141416')}${rr(75.5, 5, 20, 26, 1.2, '#2a2a2e')}</g>` +
          rr(10.5, 29, 0.9, 30, 0, '#121213') +
          rr(86, 31, 0.9, 30, 0, '#121213') +
          '</g>',
        { sky: [], figures: [{ kind: 'bustMale', x: 0.5, y: 1.06, h: 0.92, tone: ['#7c2f30', '#3e1617'] }] }
      ]),
      layers: [
        ...phoneRig(b, {
          body: { x: 28.6, y: 16.4, w: 44.8, h: 22.4 },
          screen: { x: 30.5, y: 17.6, w: 41, h: 20 },
          clamp: { x: 44.3, y: 14, w: 11.4, h: 3.2 },
          pole: { x: 47.5, w: 5, y: 39 },
          art: [
            { full: { sky: ['#26323c', '#18212a'] } },
            shelf(5, 1, 40, [6.2, 11.4], 2.8, '#2a3640', ['#3c5a7a', '#a0623a', '#2f4f6f', '#6a7a8a']) + glowAt('l', 7, 6, 5, 4, '#ffb060', 0.75, 1.5),
            { sky: [], figures: [{ kind: 'bustMale', x: 0.5, y: 1.12, h: 0.92, tone: ['#d8a888', '#8a2b2e'] }] }
          ]
        }),
        text(b, '100元影棚', { name: '主标题', x: 49.4, y: 8.3, size: 9.5, fitW: 44, ...BIG, color2: '#c3c7cd', sw: 0.5 })
      ]
    })
}

// ---------------------------------------------------------------------------
// 02 用 AI 做动态图形：一墙界面卡片（浅色为主，夹几块深色）+ 顶上白雾，正中抠图半身像，左上橙色星芒 + 黑色宋体粗字
// ---------------------------------------------------------------------------

/** 一墙界面卡片（局部单位 100 × 56.25）：每张卡里一个小图（字条、地图、像素块、圆环、饼图、天气、清单） */
function cardWall(): string {
  type K = 'type' | 'map' | 'arcade' | 'head' | 'ring' | 'vs' | 'pie' | 'search' | 'neon' | 'weather' | 'check' | 'gold'
  const cards: Array<[number, number, number, number, K]> = [
    [-3, 11.5, 24, 13, 'type'],
    [22.5, 11.5, 21, 13, 'map'],
    [45, 11.5, 22, 13, 'search'],
    [69, 11.5, 22, 13, 'arcade'],
    [92.5, 11.5, 12, 13, 'head'],
    [-3, 25.5, 16, 12, 'ring'],
    [14.5, 25.5, 22, 12, 'vs'],
    [38, 25.5, 22, 12, 'check'],
    [61.5, 25.5, 19.5, 12, 'pie'],
    [82.5, 25.5, 22, 12, 'search'],
    [-3, 38.5, 13, 14.5, 'neon'],
    [11, 38.5, 22, 14.5, 'weather'],
    [34.5, 38.5, 22, 14.5, 'type'],
    [58, 38.5, 22, 14.5, 'check'],
    [82.5, 38.5, 22, 14.5, 'gold'],
    [-3, 54, 30, 10, 'neon'],
    [28.5, 54, 30, 10, 'search'],
    [60, 54, 44, 10, 'arcade']
  ]
  const dark: Record<K, string> = {
    type: '#fbfbfd', map: '#f6f7fa', arcade: 'url(#ar)', head: '#f4f4f7', ring: '#121722', vs: '#ffffff', pie: '#ffffff',
    search: '#fafbfd', neon: '#141a3a', weather: 'url(#wt)', check: '#ffffff', gold: '#17140f'
  }
  let s = linG('ar', ['#9b6cf0', '#e46fd0'], 1, 1) + linG('wt', ['#8fb8f5', '#3e7ee0'], 0, 1)
  for (const [x, y, w, h, k] of cards) {
    s += rr(x, y, w, h, 1.2, dark[k], 'stroke="#d8dbe3" stroke-width="0.12"')
    const cx = x + w / 2
    const cy = y + h / 2
    if (k === 'type') s += rr(x + 2, y + 3, w * 0.55, 2.2, 0.4, '#7a6be0') + rr(x + 2, y + 6, w * 0.7, 2.2, 0.4, '#a06be8') + rr(x + 2, y + 9.4, w * 0.3, 0.8, 0.3, '#c9cbd6')
    if (k === 'map') s += `<path d="M${n2(x + 2)} ${n2(y + h - 3)}C${n2(x + 7)} ${n2(y + 2)} ${n2(x + 12)} ${n2(y + h)} ${n2(x + w - 2)} ${n2(y + 3)}" fill="none" stroke="#5f7cf0" stroke-width="0.4"/>${circ(x + 4, y + h - 4, 0.8, '#e0567a')}${circ(x + w - 3, y + 3.5, 0.8, '#e0567a')}`
    if (k === 'arcade') {
      const r = rnd(x + y)
      for (let i = 0; i < 8; i += 1) s += rr(x + 2 + i * (w - 4) / 8, y + h - 3 - r() * 5, (w - 4) / 8 - 0.4, 1.4, 0, ['#ffd84a', '#6ff0b0', '#ff7a9a'][i % 3] ?? '#ffd84a')
      s += rr(x + 4, y + 2.4, w * 0.5, 2.4, 0.3, '#ffe2f4', 'opacity="0.85"')
    }
    if (k === 'head') s += `<path d="M${n2(x + 3)} ${n2(cy + 3)}A${n2(4)} ${n2(4)} 0 0 1 ${n2(x + 11)} ${n2(cy + 3)}" fill="none" stroke="#3a3d48" stroke-width="0.9"/>`
    if (k === 'ring') s += circ(cx + 1, cy, 3.6, 'none', 'stroke="#22324a" stroke-width="1"') + `<path d="M${n2(cx + 1)} ${n2(cy - 3.6)}A3.6 3.6 0 1 1 ${n2(cx - 2.4)} ${n2(cy + 1.2)}" fill="none" stroke="#3fd0ff" stroke-width="1"/>`
    if (k === 'vs') s += rr(x + 3, cy - 2, 6, 2.6, 0.3, '#2a2a33') + rr(x + 12, cy - 2, 6, 2.6, 0.3, '#2a2a33') + circ(x + 10.5, cy - 0.7, 0.5, '#9a9aa8')
    if (k === 'pie') s += circ(x + 5.5, cy, 3.4, '#ff6f8a') + `<path d="M${n2(x + 5.5)} ${n2(cy)}V${n2(cy - 3.4)}A3.4 3.4 0 0 1 ${n2(x + 8.9)} ${n2(cy)}Z" fill="#4f7df0"/>` + rr(x + 11, cy - 1, 1.4, 4, 0.2, '#ffb02e') + rr(x + 13, cy - 3, 1.4, 6, 0.2, '#ff5d5d') + rr(x + 15, cy - 4.5, 1.4, 7.5, 0.2, '#3fbf7f')
    if (k === 'search') s += rr(x + 2, cy - 1.2, w - 4, 2.4, 1.2, '#eceef3', 'stroke="#d3d6de" stroke-width="0.12"') + circ(x + 3.4, cy, 0.5, '#9aa0ad')
    if (k === 'neon') s += `<path d="M${n2(x + 1)} ${n2(y + h - 2)}L${n2(x + w * 0.5)} ${n2(y + 2)}L${n2(x + w - 1)} ${n2(y + h - 4)}" fill="none" stroke="#c45cff" stroke-width="0.35"/>` + circ(x + w * 0.5, y + 2, 0.6, '#5cf0ff')
    if (k === 'weather') s += circ(cx - 2, cy + 1, 2.6, '#ffffff', 'opacity="0.9"') + circ(cx + 1, cy, 3.2, '#ffffff', 'opacity="0.9"') + rr(x + 2, y + 2, 5, 1, 0.3, '#ffffff', 'opacity="0.7"')
    if (k === 'check') for (let i = 0; i < 3; i += 1) s += glyph('check', x + 3, y + 3 + i * 3.2, 2, '#3fbf6a', 12) + rr(x + 5, y + 2.6 + i * 3.2, w * 0.5, 0.8, 0.3, '#cfd3dc')
    if (k === 'gold') s += rr(x + 2, cy - 2.5, w * 0.45, 2, 0.2, '#d8b46a') + rr(x + 2, cy + 0.5, w * 0.3, 1.6, 0.2, '#b8924a')
  }
  return s
}

const aiMotion: CoverPresetDef = {
  id: 'cv-lda02',
  name: '用 AI 做动态图形',
  style: '界面卡片墙 · 宋体粗字',
  tags: ['know', 'wide'],
  wide: true,
  build: (b) =>
    makeSpec(b, {
      bg: '#e7e9ef',
      photo: bgArt(b, [{ full: { sky: ['#eef0f5', '#e2e5ec'] } }, cardWall()]),
      layers: [
        rect(b, { name: '顶部白雾', x: 0, y: 0, w: 100, h: 17, fill: '#ffffff', fill2: 'rgba(255,255,255,0)', angle: 0 }),
        who(b, { x: 15, y: 6, w: 70, y2: WIDE }, { kind: 'bustMale', x: 0.5, y: 1.3, h: 1.4, tone: ['#dcb498', '#f1f1f1'] }),
        icon(b, 'sparkle', { name: '星芒', cx: 6.6, cy: 5.3, size: 7.6, color: '#e8673c' }),
        text(b, '用 AI 做动态图形', { name: '主标题', x: 12.4, y: 5.5, pin: 'left', size: 9.4, font: 'serif', weight: 900, color: '#141414' })
      ]
    })
}

// ---------------------------------------------------------------------------
// 03 轻松搭建：绿 → 黄 → 橙红的横向渐变，右边笔记本（深色剪辑界面），两块立体图标格压在屏幕上，左边抠图半身像，底部白色描边大字
// ---------------------------------------------------------------------------
const easySetup: CoverPresetDef = {
  id: 'cv-lda03',
  name: '轻松搭建',
  style: '渐变底 · 立体图标',
  tags: ['know', 'fire', 'wide'],
  wide: true,
  build: (b) =>
    makeSpec(b, {
      bg: '#f08a1e',
      photo: bgArt(b, [
        { full: { sky: ['#0c8a43', '#2ebd58', '#f3b51f', '#f4781c', '#e4431a'], dir: 'h' } },
        glowAt('g', 14, 18, 14, 16, '#8ff0a0', 0.35, 5) + glowAt('o', 95, 12, 10, 14, '#ffd06a', 0.45, 5),
        laptop(39.5, 7.6, 56.5, 34.5, editorUi(3, 39.5, 7.6, 56.5, 34.5, { clips: ['#ff4fa3', '#b65cff', '#3d7bff', '#ff8a3a'] }), { body: '#121317' })
      ]),
      layers: [
        rect(b, { name: '底部压暗', x: 0, y: 36, w: 100, y2: WIDE, fill: 'rgba(0,0,0,0)', fill2: 'rgba(0,0,0,0.55)', angle: 0 }),
        who(b, { x: 0, y: 0, w: 46, y2: WIDE }, { kind: 'bustMale', x: 0.5, y: 1.4, h: 1.53, tone: ['#e6c3a6', '#dcd6ca'] }),
        rect(b, { name: '图标厚度 1', x: 44.5, y: 13.8, w: 21, h: 26, r: 4.6, fill: '#a63e0c', shadow: 2, shadowColor: 'rgba(0,0,0,0.45)' }),
        tile(b, 1, { x: 44.5, y: 12.4, w: 21, h: 26 }, ['#ffa257', '#ec5c12'], { icon: 'sparkle', color: '#ffffff' }),
        rect(b, { name: '图标厚度 2', x: 68, y: 13.4, w: 22, h: 27, r: 4.8, fill: '#0a7a4d', shadow: 2, shadowColor: 'rgba(0,0,0,0.45)' }),
        tile(b, 2, { x: 68, y: 12, w: 22, h: 27 }, ['#45dca0', '#11a065'], { icon: 'brain', color: '#ffffff' }),
        text(b, '轻松搭建', { name: '主标题', x: 50, y: 47.2, size: 12, ls: 0.8, ...BIG, sw: 0.55 })
      ]
    })
}

// ---------------------------------------------------------------------------
// 04 不需要昂贵器材：糊开的暖色客厅，右边三脚架上横放的手机（屏幕照片格），左边红色图标格 + 白色手绘箭头指向手机，顶上白色描边大字
// ---------------------------------------------------------------------------
const noGear: CoverPresetDef = {
  id: 'cv-lda04',
  name: '不需要昂贵器材',
  style: '器材大字 · 手机取景框',
  tags: ['know', 'wide'],
  wide: true,
  build: (b) =>
    makeSpec(b, {
      bg: '#6b625c',
      photo: bgArt(b, [
        { full: { sky: ['#8d8a86', '#7a6c62', '#4d423c'] } },
        blurF('b', 1.6) +
          '<g filter="url(#b)">' +
          rr(0, 0, 26, 30, 0, '#cfc9c0', 'opacity="0.8"') +
          rr(64, 30, 36, 30, 3, '#b0522e') +
          `<path d="M6 60C6 44 10 34 18 31C24 29 30 31 33 36C36 44 36 54 36 60Z" fill="#30455e"/>` +
          circ(20, 23, 5.5, '#c79a7e') +
          rr(40, 8, 20, 40, 0, '#5d554f', 'opacity="0.7"') +
          '</g>'
      ]),
      layers: [
        ...phoneRig(b, {
          body: { x: 30.8, y: 16.8, w: 56, h: 29.2 },
          screen: { x: 33.2, y: 18.3, w: 51, h: 26.2 },
          clamp: { x: 56.2, y: 13.6, w: 12, h: 4 },
          pole: { x: 59.6, w: 5, y: 46.5 },
          art: [
            { full: { sky: ['#ece6de', '#cdbdad'] } },
            rr(3, 1, 13, 17, 0, '#f7f4ee', 'stroke="#d8d0c4" stroke-width="0.4"') + rr(34, 13, 15, 12, 2.5, '#c0502e') + rr(2, 14, 14, 12, 2.5, '#b84a2a') + circ(44, 6, 3, '#6f8a5a'),
            { sky: [], figures: [{ kind: 'bustMale', x: 0.52, y: 1.1, h: 0.92, tone: ['#e0b89a', '#2c3b52'] }] }
          ]
        }),
        tile(b, 1, { x: 6.3, y: 29, w: 15.5, h: 10.2 }, ['#ff3a32', '#d70f0f'], { icon: 'camera', color: '#ffffff', s: 0.62 }, { r: 2.6, shadow: 1.5 }),
        curveArrow(b, [19.2, 44], [23.5, 48.6], [33.2, 42.4], { color: '#ffffff', sw: 0.9, head: 2.4, shadow: 0.8 }),
        text(b, '不需要昂贵器材', { name: '主标题', x: 50, y: 8.4, size: 10.4, ls: 0.9, ...BIG, sw: 0.55 })
      ]
    })
}

// ---------------------------------------------------------------------------
// 05 免费…：紫 → 蓝的斜渐变，正中笔记本（深色剪辑界面），左下发粉光的图标格 + 指向时间线的白色箭头，右边抠图半身像在指，左上白色大字
// ---------------------------------------------------------------------------
const free: CoverPresetDef = {
  id: 'cv-lda05',
  name: '免费…',
  style: '紫蓝渐变 · 指向屏幕',
  tags: ['know', 'dark', 'wide'],
  wide: true,
  build: (b) =>
    makeSpec(b, {
      bg: '#2a1760',
      photo: bgArt(b, [
        { full: { sky: ['#4a1a7a', '#2c1866', '#1b1f6e', '#2148a0'], dir: 'd' } },
        glowAt('p', 4, 30, 14, 20, '#d22fc8', 0.55, 6) + glowAt('u', 92, 12, 14, 16, '#4f7dff', 0.5, 6),
        laptop(13.5, 11, 48.5, 32.5, editorUi(5, 13.5, 11, 48.5, 32.5, { clips: ['#7a5cff', '#4f7dff', '#c45cff', '#3aa0ff'], wave: '#b07cff' }), { body: '#0d0d13', base: '#2a2a35' })
      ]),
      layers: [
        who(b, { x: 54, y: 0, w: 46, y2: WIDE }, { kind: 'bustMale', x: 0.5, y: 1.24, h: 1.37, tone: ['#e2b89a', '#e8e4dc'], rim: 'rgba(170,130,255,0.7)' }),
        rect(b, { name: '图标光边', x: 3.4, y: 27.6, w: 21.4, h: 21.4, r: 4.7, stroke: '#ff62c0', sw: 0.35, shadow: 3, shadowColor: 'rgba(255,70,190,0.85)' }),
        tile(b, 1, { x: 3.4, y: 27.6, w: 21.4, h: 21.4 }, ['#3a2452', '#140c22'], { icon: 'layers', color: '#ff62c0', s: 0.6 }),
        curveArrow(b, [24.5, 46], [28, 44.5], [33.5, 41.2], { color: '#ffffff', sw: 0.45, head: 1.6 }),
        text(b, '免费…', { name: '主标题', x: 6.5, y: 7, pin: 'left', size: 12.2, ...SOFT, shadow: 1.6, shadowColor: 'rgba(10,0,30,0.75)' })
      ]
    })
}

// ---------------------------------------------------------------------------
// 06 ABF 排行：左边三块字母（A 绿、B 黄、F 红，黑色粗字），深青底三档之间黑线，每档几格图标（第一档打码），右边抠图半身像托腮
// ---------------------------------------------------------------------------

/** 打码的图标格：一格格糊开的马赛克（第一档「先不告诉你」），也能换成自己的图标 */
function mosaicTile(b: Board, n: number, box: BoxOpt, colors: string[], seed: number): CoverImageLayer {
  const r = rnd(seed)
  const h = box.h ?? box.w
  const k = 5
  let s = rr(-1, -1, box.w + 2, h + 2, 0, colors[0] ?? '#cccccc')
  for (let i = 0; i < k; i += 1)
    for (let j = 0; j < k; j += 1) s += rr((j * box.w) / k, (i * h) / k, box.w / k + 0.05, h / k + 0.05, 0, colors[Math.floor(r() * colors.length)] ?? '#cccccc')
  return cellArt(b, `图标 ${n}（换成自己的图标）`, { ...box, keep: true }, [s], { r: Math.min(box.w, h) * 0.2 })
}

const tierList: CoverPresetDef = {
  id: 'cv-lda06',
  name: 'ABF 排行',
  style: '分档排行 · 图标格',
  tags: ['know', 'vs', 'wide'],
  wide: true,
  build: (b) => {
    const ink = '#0a0a0a'
    const letter = (t: string, y: number) => text(b, t, { name: `档位 ${t}`, x: 11, y, size: 17.5, font: 'sans', weight: 900, color: ink })
    return makeSpec(b, {
      bg: '#163a45',
      photo: bgArt(b, [{ full: { sky: ['#1f4e5b', '#173d48', '#0f2a33'] } }, glowAt('g', 70, 20, 25, 20, '#3f7f8f', 0.35, 6)]),
      layers: [
        rect(b, { name: '分档线 1', x: 22, y: 18.6, w: 78, h: 0.9, fill: '#0b0f12' }),
        rect(b, { name: '分档线 2', x: 22, y: 37, w: 78, h: 0.9, fill: '#0b0f12' }),
        rect(b, { name: '档位块 A', x: 0, y: 0, w: 22, h: 18.6, fill: '#5ee05a' }),
        rect(b, { name: '档位块 B', x: 0, y: 19.5, w: 22, h: 17.5, fill: '#f9d65c' }),
        rect(b, { name: '档位块 F', x: 0, y: 37.9, w: 22, y2: WIDE, fill: '#f21b1b' }),
        letter('A', 9.6),
        letter('B', 28.4),
        letter('F', 47.2),
        mosaicTile(b, 1, { x: 27, y: 3, w: 13, h: 13.5 }, ['#e9e9ee', '#d0d2da', '#f3c2c2', '#c9d7f0', '#b8bcc8'], 3),
        mosaicTile(b, 2, { x: 43.5, y: 3, w: 13, h: 13.5 }, ['#2f8ff0', '#1d6fd8', '#5fb0ff', '#ffffff', '#0d56b8'], 7),
        tile(b, 3, { x: 27, y: 21.5, w: 13, h: 13 }, ['#ffffff', '#e8e8ea'], { icon: 'trendUp', color: '#3b82f6' }),
        tile(b, 4, { x: 43.5, y: 21.5, w: 13, h: 13 }, ['#2a2a2e', '#111114'], { icon: 'heart', color: '#ff5a4a' }),
        tile(b, 5, { x: 27.5, y: 40.5, w: 13, h: 12.5 }, ['#ffffff', '#ececec'], { icon: 'bolt', color: '#ff2a2a' }),
        who(b, { x: 40, y: 0, w: 60, y2: WIDE }, { kind: 'bustMale', x: 0.48, y: 1.33, h: 1.49, tone: ['#e2b494', '#1f4a55'] })
      ]
    })
  }
}

export const SHEET31: CoverPresetDef[] = [studio, aiMotion, easySetup, noGear, free, tierList]
