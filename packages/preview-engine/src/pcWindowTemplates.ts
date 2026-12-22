/**
 * 电脑窗口（fx-split-pc-window）的模板：一个模板 = 配色 + 窗口外形 + 标题栏图标 / 文字 + 按钮样式 + 内容框边 + 字幕条样式 + 频道行样式 + 装饰 + 尺寸。
 *
 * 来源：参考图「排版参考1/排版」里的 9 张拼贴（六款彩色视频卡片 / 风格化视频窗口 / 风格视频卡片 / 社交视频模板 / 主题视频界面，
 * 以及四张 macOS 风格的知识窗口）。参考图里有些模板的右上角只是三个彩色圆点（没画最小化 / 最大化 / 关闭），
 * 这里一律换成其它参考图里画对了的按钮（方块 / 圆形底上带 − □ × 图标）。参考图的比例（卡片约 1.1:1、画面框不是标准视频比例）不照搬：
 * 尺寸都按「单位 u」写（见 pcWindowLayout.ts 的 pcWindowGeom），按画幅和画面框比例现算。
 *
 * 只有数据，没有画法（画法在 splitPcWindow.ts / pcWindowArt.ts）。
 */
import type { PcMetrics } from './pcWindowLayout'

/** 标题栏左边的小图标 */
export type PcIcon =
  | 'none'
  | 'play'
  | 'pixel'
  | 'monitor'
  | 'sparkle'
  | 'folder'
  | 'clapper'
  | 'heart'
  | 'glassPlay'
  | 'playDark'
  | 'chevrons'
  | 'star'

/** 最小化 / 最大化 / 关闭按钮的样式 */
export type PcButtons = 'square' | 'squareOutline' | 'circle' | 'circleOutline' | 'pixel' | 'dark' | 'glass' | 'hud'

/** 窗口外形：圆角 / 科幻切角 / 像素台阶角 */
export type PcShape = 'round' | 'hud' | 'pixel'

/** 内容框（剪辑画面）的边：圆角 / 发光 / 科幻切角 / 像素 / 拍立得白边 */
export type PcFrame = 'round' | 'glow' | 'hud' | 'pixel' | 'polaroid'

/**
 * 字幕条样式：
 * pill 圆角条 / neon 暗底霓虹边 / player 播放器条（▶ + 声波）/ glass 毛玻璃 / tag 荧光笔胶带 / dashed 虚线边 / scroll 卷轴 /
 * pixel 像素边 / laurel 黑金麦穗 / film 胶片虚线 / hud 科幻切角 / ornament 只有字（下面一道短线和圆点）/ cloud 云朵边 /
 * inline 字幕和频道同一行（大字在左、频道在右）/ ribbon 同一行，字幕在斜切色带里
 */
export type PcSub = 'pill' | 'neon' | 'player' | 'glass' | 'tag' | 'dashed' | 'scroll' | 'pixel' | 'laurel' | 'film' | 'hud' | 'ornament' | 'cloud' | 'inline' | 'ribbon'

/** 字幕条两头的小图形 */
export type PcEnds = 'none' | 'paw' | 'plus' | 'leaf' | 'plane' | 'sparkle' | 'heart' | 'laurel' | 'burst'

/** 频道行：plain 头像 + 名字 + 认证 | 标题 / player 两头带上一个 / 下一个 / stack 头像 + 两行字（名字、标题）/ inline 在字幕那一行里 */
export type PcChan = 'plain' | 'player' | 'stack' | 'inline'

/** 装饰（画在卡片角上 / 字幕条边上 / 卡片边上） */
export type PcDeco =
  | 'sparkleTL'
  | 'burstTL'
  | 'burstSub'
  | 'planetTL'
  | 'leavesTL'
  | 'reelTL'
  | 'clipTL'
  | 'spiral'
  | 'bamboo'
  | 'inkHills'
  | 'heartBR'
  | 'starTL'
  | 'planeTL'
  | 'coffeeTL'
  | 'gamepadTL'
  | 'clapperTL'
  | 'neonStripes'
  | 'hudStripes'
  | 'filmPerf'
  | 'pixelHeartTL'

/** 背景（卡片外面）的花纹 */
export type PcPattern = 'dots' | 'grid' | 'stars' | 'hud' | 'pixel' | 'paper' | 'ink' | 'clouds' | 'none'

export type PcSubAnim = 'fade' | 'up' | 'pop' | 'type'

export type PcTemplate = {
  id: string
  name: string
  group: string
  desc: string
  dark: boolean
  /** 背景渐变（左上 → 右下）+ 花纹；bgMode blur = 默认用剪辑画面虚化当背景（玻璃拟态） */
  bg: [string, string]
  pattern: PcPattern
  bgMode?: 'theme' | 'blur'
  /** 卡片后面的一圈柔光（rgba） */
  glow?: string
  /** 窗口底色（上 → 下渐变），边框（border2 = 渐变的第二色），边宽（u） */
  card: [string, string]
  border: string
  border2?: string
  borderW: number
  /** 卡片底下的厚边（彩色卡片那一组的「立体底」） */
  lip?: string
  /** 标题栏底色（不写 = 和窗口底色一样）、标题栏下面那道线 */
  bar?: string
  barLine?: string
  accent: string
  ink: string
  muted: string
  /** 内容框的边、底色（画面没盖住的地方） */
  frameBorder: string
  frameW: number
  frameBack: string
  /** 字幕条 */
  subFill: string
  subBorder: string
  subInk: string
  /** 频道行底板（不写 = 不画底板） */
  chanFill?: string
  chanBorder?: string
  chanInk: string
  /** 字体档位（fontKit.ts 的 key）：字幕 / 名字和标题 / 标题栏文字 */
  font: string
  subWeight: number
  nameFont?: string
  winFont?: string
  /** 字幕字间距（em，国风卷轴那种疏排） */
  subSpacing?: number
  icon: PcIcon
  iconColor?: string
  /** 标题栏文字（VIDEO PLAYER / PHOTO.EDIT …）和位置 */
  winText?: string
  winAlign?: 'left' | 'center'
  winInk?: string
  btn: PcButtons
  /** 最小化 / 最大化 / 关闭三个按钮的底色 */
  btnColors: [string, string, string]
  /** 按钮里图标的颜色（关闭键可以单独给） */
  glyph: string
  glyphClose?: string
  shape: PcShape
  /** 窗口圆角（u） */
  radius: number
  frame: PcFrame
  frameRadius: number
  /** 内容框左上角的标题标签（彩色卡片那一组：视频标题压在画面上） */
  frameLabel?: boolean
  sub: PcSub
  ends: PcEnds
  chan: PcChan
  deco: PcDeco[]
  subAnim: PcSubAnim
  /** 投影色（rgba 前缀，后面拼透明度） */
  shadow: string
  metrics?: Partial<PcMetrics>
}

const RED = '#ef4444'

/** 彩色卡片组（字幕和频道同一行，画面上压视频标题，底下一道厚边） */
const A_METRICS: Partial<PcMetrics> = { padX: 20, bar: 66, frameGap: 14, sub: 94, gap: 0, chan: 0, bottom: 14, lip: 12, inline: true, minW: 820 }
/** 知识窗口组（标题栏窄、字幕只有字、频道是两行） */
const F_METRICS: Partial<PcMetrics> = { padX: 26, bar: 58, frameGap: 14, sub: 80, gap: 6, chan: 76, bottom: 20, minW: 780 }

function a(id: string, name: string, desc: string, c: { card: [string, string]; border: string; lip: string; accent: string; icon: PcIcon; btn: string; bg: [string, string]; frameBorder: string }): PcTemplate {
  return {
    id,
    name,
    group: '彩色视频卡片',
    desc,
    dark: false,
    bg: c.bg,
    pattern: 'dots',
    glow: 'rgba(255,255,255,0.55)',
    card: c.card,
    border: c.border,
    borderW: 3,
    lip: c.lip,
    accent: c.accent,
    ink: '#1d1d1f',
    muted: '#8a8a8f',
    frameBorder: c.frameBorder,
    frameW: 2.5,
    frameBack: '#222326',
    subFill: '#ffffff',
    subBorder: c.border,
    subInk: '#1b1b1d',
    chanInk: '#1d1d1f',
    font: 'douyin',
    subWeight: 700,
    nameFont: 'sans',
    icon: c.icon,
    iconColor: c.accent,
    btn: 'square',
    btnColors: [c.btn, c.btn, RED],
    glyph: '#2a2118',
    glyphClose: '#2a1010',
    shape: 'round',
    radius: 22,
    frame: 'round',
    frameRadius: 14,
    frameLabel: true,
    sub: 'inline',
    ends: 'none',
    chan: 'inline',
    deco: [],
    subAnim: 'up',
    shadow: 'rgba(90,60,30,',
    metrics: A_METRICS
  }
}

/** 清新纯色组（社交视频模板合集）：圆角条字幕 + 头像行 */
function d(id: string, name: string, desc: string, c: { card: [string, string]; border: string; accent: string; btn: string; sub: string; subBorder: string; ink: string; bg: [string, string]; icon?: PcIcon; deco?: PcDeco[] }): PcTemplate {
  return {
    id,
    name,
    group: '清新纯色',
    desc,
    dark: false,
    bg: c.bg,
    pattern: 'dots',
    glow: 'rgba(255,255,255,0.6)',
    card: c.card,
    border: c.border,
    borderW: 3,
    accent: c.accent,
    ink: c.ink,
    muted: '#8b8b92',
    frameBorder: c.border,
    frameW: 2.5,
    frameBack: '#25262b',
    subFill: c.sub,
    subBorder: c.subBorder,
    subInk: c.ink,
    chanInk: c.ink,
    font: 'sans',
    subWeight: 900,
    icon: c.icon ?? 'none',
    iconColor: c.accent,
    btn: 'square',
    btnColors: [c.btn, c.btn, RED],
    glyph: '#24242a',
    glyphClose: '#2a1010',
    shape: 'round',
    radius: 24,
    frame: 'round',
    frameRadius: 16,
    sub: 'pill',
    ends: 'none',
    chan: 'plain',
    deco: c.deco ?? [],
    subAnim: 'up',
    shadow: 'rgba(60,50,40,'
  }
}

/** 知识窗口组（四张 macOS 风格参考图：原图右上角是三个彩色圆点，这里换成真正的 − □ × 按钮） */
function f(id: string, name: string, desc: string, c: { bar: string; card: [string, string]; border: string; ink: string; winText: string; winAlign: 'left' | 'center'; font: string; dark?: boolean; btn: string; glyph: string; barInk?: string; bg: [string, string] }): PcTemplate {
  const dark = Boolean(c.dark)
  return {
    id,
    name,
    group: '知识窗口',
    desc,
    dark,
    bg: c.bg,
    pattern: dark ? 'grid' : 'paper',
    card: c.card,
    border: c.border,
    borderW: 2,
    bar: c.bar,
    barLine: dark ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.08)',
    accent: c.ink,
    ink: c.ink,
    muted: dark ? 'rgba(255,255,255,0.62)' : 'rgba(0,0,0,0.5)',
    frameBorder: dark ? 'rgba(255,255,255,0.22)' : c.border,
    frameW: 1.5,
    frameBack: dark ? '#0d1a2c' : '#2a2a2d',
    subFill: 'transparent',
    subBorder: c.ink,
    subInk: c.ink,
    chanFill: dark ? 'rgba(255,255,255,0.06)' : 'rgba(255,255,255,0.55)',
    chanBorder: dark ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.07)',
    chanInk: c.ink,
    font: c.font,
    subWeight: 900,
    nameFont: 'sans',
    winFont: 'sans',
    icon: 'none',
    winText: c.winText,
    winAlign: c.winAlign,
    winInk: c.barInk ?? c.ink,
    btn: 'square',
    btnColors: [c.btn, c.btn, '#e5484d'],
    glyph: c.glyph,
    glyphClose: '#ffffff',
    shape: 'round',
    radius: 14,
    frame: 'round',
    frameRadius: 10,
    sub: 'ornament',
    ends: 'none',
    chan: 'stack',
    deco: [],
    subAnim: 'fade',
    shadow: dark ? 'rgba(0,0,0,' : 'rgba(40,40,50,',
    metrics: F_METRICS
  }
}

export const PC_TEMPLATES: readonly PcTemplate[] = [
  // ── 彩色视频卡片（六款彩色视频卡片模板展示）──
  a('a-orange', '活力橙', '奶油底橙边，播放图标，画面上压视频标题，大字字幕 + 频道同一行', {
    card: ['#fff7ee', '#fff1e3'], border: '#f6a04d', lip: '#f39a2c', accent: '#f7941d', icon: 'play', btn: '#ffb43f', bg: ['#fbf3ea', '#f6eadc'], frameBorder: '#f2b273'
  }),
  {
    ...a('a-neon', '暗夜荧光', '黑底荧光绿边，像素图标，字幕在斜切荧光色带里', {
      card: ['#1a1a1a', '#121212'], border: '#b6f23c', lip: '#0b0b0b', accent: '#b6f23c', icon: 'pixel', btn: '#b9f23d', bg: ['#1b1d1a', '#0f100e'], frameBorder: '#b6f23c'
    }),
    dark: true,
    pattern: 'grid',
    glow: 'rgba(182,242,60,0.18)',
    ink: '#f4f4f4',
    muted: '#9a9a9a',
    frameW: 3,
    frame: 'glow',
    btnColors: ['#b9f23d', '#f5c43a', RED],
    subFill: '#c4f542',
    subBorder: '#c4f542',
    subInk: '#101010',
    chanFill: '#0d0d0d',
    chanInk: '#f4f4f4',
    sub: 'ribbon',
    deco: ['hudStripes'],
    shadow: 'rgba(0,0,0,'
  },
  a('a-blue', '晴空蓝', '浅蓝底蓝边，显示器图标，干净的知识口播', {
    card: ['#f2f7ff', '#e6effc'], border: '#4a90e2', lip: '#2f6fd6', accent: '#2f6fd6', icon: 'monitor', btn: '#5aa0f5', bg: ['#eef3fb', '#e3ebf7'], frameBorder: '#3d7fe0'
  }),
  {
    ...a('a-purple', '星光紫', '淡紫底，四角星图标，字幕和频道装在白色胶囊里', {
      card: ['#f5f0ff', '#ede4ff'], border: '#a98bf0', lip: '#7b5cd6', accent: '#7b4fe0', icon: 'sparkle', btn: '#a784f5', bg: ['#f3effb', '#e9e1f7'], frameBorder: '#a98bf0'
    }),
    subFill: '#ffffff',
    subBorder: '#9a7ae8',
    chanFill: '#ffffff'
  },
  a('a-green', '森林绿', '薄荷底绿边，文件夹图标', {
    card: ['#effbf3', '#e3f6ea'], border: '#3cb371', lip: '#219653', accent: '#27a35a', icon: 'folder', btn: '#46c37b', bg: ['#eef7f0', '#e2efe6'], frameBorder: '#3cb371'
  }),
  {
    ...a('a-red', '胶片红', '浅粉底红边，场记板图标，影视解说', {
      card: ['#fff3f1', '#ffe7e4'], border: '#e5574f', lip: '#d63a31', accent: '#d8433a', icon: 'clapper', btn: '#f26a5f', bg: ['#fbf0ee', '#f5e3e0'], frameBorder: '#e5574f'
    }),
    btnColors: ['#f47a70', '#f47a70', '#e0322a']
  },

  // ── 风格化视频窗口（六款风格化视频窗口拼贴）──
  {
    id: 'b-cream',
    name: '奶油星光',
    group: '主题装饰',
    desc: '奶油黄金边，左上角一颗金色四角星带弧线，字幕条左边几道强调线',
    dark: false,
    bg: ['#fbf6ea', '#f4ead4'],
    pattern: 'dots',
    glow: 'rgba(255,240,200,0.7)',
    card: ['#fffaf0', '#fff4de'],
    border: '#e8b24a',
    borderW: 3,
    accent: '#f0a81e',
    ink: '#3a2a14',
    muted: '#9a8463',
    frameBorder: '#f1c66a',
    frameW: 3,
    frameBack: '#2b2418',
    subFill: '#fff2c2',
    subBorder: '#f0bf4f',
    subInk: '#3a2a14',
    chanInk: '#3a2a14',
    font: 'sans',
    subWeight: 900,
    icon: 'none',
    btn: 'square',
    btnColors: ['#f7c341', '#f7c341', RED],
    glyph: '#4a3510',
    glyphClose: '#3a1010',
    shape: 'round',
    radius: 26,
    frame: 'round',
    frameRadius: 16,
    sub: 'pill',
    ends: 'none',
    chan: 'plain',
    deco: ['sparkleTL', 'burstSub'],
    subAnim: 'pop',
    shadow: 'rgba(120,90,30,'
  },
  {
    id: 'b-night',
    name: '夜幕霓虹',
    group: '主题装饰',
    desc: '深蓝夜色，青紫渐变霓虹边，标题栏斜纹灯条，暗底霓虹字幕条',
    dark: true,
    bg: ['#0d1224', '#070a14'],
    pattern: 'stars',
    glow: 'rgba(80,140,255,0.22)',
    card: ['#171d33', '#0f1322'],
    border: '#3ee6ff',
    border2: '#b45cff',
    borderW: 3,
    accent: '#3ee6ff',
    ink: '#eef3ff',
    muted: '#93a0c4',
    frameBorder: '#38e1ff',
    frameW: 3,
    frameBack: '#05070e',
    subFill: '#0a0e1b',
    subBorder: '#38e1ff',
    subInk: '#ffffff',
    chanInk: '#eef3ff',
    font: 'sans',
    subWeight: 900,
    icon: 'none',
    btn: 'square',
    btnColors: ['#2fe0ff', '#4a8dff', '#ff4d6d'],
    glyph: '#061226',
    glyphClose: '#2a0610',
    shape: 'round',
    radius: 24,
    frame: 'glow',
    frameRadius: 14,
    sub: 'neon',
    ends: 'none',
    chan: 'plain',
    deco: ['neonStripes'],
    subAnim: 'up',
    shadow: 'rgba(0,0,0,'
  },
  {
    id: 'b-lavender',
    name: '云朵薰衣草',
    group: '主题装饰',
    desc: '淡紫底，左上角带环星球，字幕条是一朵云，两头小星星',
    dark: false,
    bg: ['#f2eefc', '#e7e0f6'],
    pattern: 'clouds',
    glow: 'rgba(255,255,255,0.7)',
    card: ['#f7f3ff', '#efe8ff'],
    border: '#b9a3f2',
    borderW: 3,
    accent: '#8c6ff0',
    ink: '#3b2a6b',
    muted: '#8f84b0',
    frameBorder: '#b9a3f2',
    frameW: 3,
    frameBack: '#2a2440',
    subFill: '#fbf9ff',
    subBorder: '#c3b0f4',
    subInk: '#3b2a6b',
    chanInk: '#3b2a6b',
    font: 'sans',
    subWeight: 900,
    icon: 'none',
    btn: 'square',
    btnColors: ['#c3a8f5', '#c3a8f5', RED],
    glyph: '#3b2a6b',
    glyphClose: '#3a1010',
    shape: 'round',
    radius: 26,
    frame: 'round',
    frameRadius: 18,
    sub: 'cloud',
    ends: 'sparkle',
    chan: 'plain',
    deco: ['planetTL'],
    subAnim: 'pop',
    shadow: 'rgba(70,50,120,'
  },
  {
    id: 'b-pixel',
    name: '像素游戏',
    group: '主题装饰',
    desc: '像素台阶角和粗描边，像素爱心，复古游戏风',
    dark: false,
    bg: ['#e8f4dc', '#d5ebc4'],
    pattern: 'pixel',
    card: ['#eefbe0', '#e2f5cf'],
    border: '#2f5a1f',
    borderW: 4,
    accent: '#5bb03c',
    ink: '#1f3314',
    muted: '#5f7a50',
    frameBorder: '#2f5a1f',
    frameW: 4,
    frameBack: '#1d2a14',
    subFill: '#fff8df',
    subBorder: '#2f5a1f',
    subInk: '#1f3314',
    chanInk: '#1f3314',
    font: 'sans',
    subWeight: 900,
    nameFont: 'pixel',
    icon: 'none',
    btn: 'pixel',
    btnColors: ['#8fd65c', '#f6c84a', '#ff7f3f'],
    glyph: '#1f3314',
    shape: 'pixel',
    radius: 8,
    frame: 'pixel',
    frameRadius: 6,
    sub: 'pixel',
    ends: 'none',
    chan: 'plain',
    deco: ['pixelHeartTL'],
    subAnim: 'type',
    shadow: 'rgba(30,60,20,'
  },
  {
    id: 'b-gold',
    name: '黑金电影',
    group: '主题装饰',
    desc: '黑底双线金边，左上角胶片卷，字幕条两头金色麦穗',
    dark: true,
    bg: ['#1a1611', '#0b0907'],
    pattern: 'none',
    glow: 'rgba(214,170,80,0.18)',
    card: ['#1b1712', '#0f0c09'],
    border: '#c9a14a',
    borderW: 3,
    accent: '#e6bf68',
    ink: '#f3e6c8',
    muted: '#a8977a',
    frameBorder: '#d4af5a',
    frameW: 2,
    frameBack: '#050403',
    subFill: '#0e0b08',
    subBorder: '#d4af5a',
    subInk: '#f6d27a',
    chanInk: '#f3e6c8',
    font: 'serif',
    subWeight: 900,
    nameFont: 'sans',
    icon: 'none',
    btn: 'square',
    btnColors: ['#f3c96b', '#f3c96b', '#e5484d'],
    glyph: '#2a1f0b',
    glyphClose: '#2a0a0a',
    shape: 'round',
    radius: 22,
    frame: 'round',
    frameRadius: 12,
    sub: 'laurel',
    ends: 'laurel',
    chan: 'plain',
    deco: ['reelTL'],
    subAnim: 'fade',
    shadow: 'rgba(0,0,0,'
  },
  {
    id: 'b-meadow',
    name: '田园清新',
    group: '主题装饰',
    desc: '浅绿底，左上角几片嫩叶，白色字幕条两头小叶子',
    dark: false,
    bg: ['#eef7e8', '#e0efd6'],
    pattern: 'dots',
    glow: 'rgba(255,255,255,0.7)',
    card: ['#f5fcef', '#ebf7e2'],
    border: '#7cc35b',
    borderW: 3,
    accent: '#4caa3a',
    ink: '#24401c',
    muted: '#7c9470',
    frameBorder: '#86c96a',
    frameW: 3,
    frameBack: '#1f2a1a',
    subFill: '#ffffff',
    subBorder: '#9ad37f',
    subInk: '#24401c',
    chanInk: '#24401c',
    font: 'sans',
    subWeight: 900,
    icon: 'none',
    btn: 'square',
    btnColors: ['#6fd37a', '#6fd37a', RED],
    glyph: '#1d3a17',
    glyphClose: '#3a1010',
    shape: 'round',
    radius: 26,
    frame: 'round',
    frameRadius: 18,
    sub: 'pill',
    ends: 'leaf',
    chan: 'plain',
    deco: ['leavesTL'],
    subAnim: 'up',
    shadow: 'rgba(40,80,30,'
  },

  // ── 播放器与风格（六款风格视频卡片设计展板）──
  {
    id: 'c-player',
    name: '视频播放器',
    group: '播放器与风格',
    desc: '灰色播放器窗口，标题栏 VIDEO PLAYER，暗色字幕条带播放键和跳动的声波，频道行两头上一个 / 下一个',
    dark: false,
    bg: ['#ececee', '#dcdce0'],
    pattern: 'grid',
    card: ['#efeff1', '#dedee2'],
    border: '#8e8e93',
    borderW: 2.5,
    accent: '#f7b733',
    ink: '#1f1f22',
    muted: '#7d7d84',
    frameBorder: '#2b2b2f',
    frameW: 2,
    frameBack: '#111113',
    subFill: '#2a2a2e',
    subBorder: '#1a1a1d',
    subInk: '#ffffff',
    chanInk: '#1f1f22',
    font: 'sans',
    subWeight: 900,
    winFont: 'sans',
    icon: 'playDark',
    iconColor: '#2b2b2f',
    winText: 'VIDEO PLAYER',
    winAlign: 'left',
    winInk: '#2b2b2f',
    btn: 'dark',
    btnColors: ['#3a3a3f', '#3a3a3f', '#e5484d'],
    glyph: '#ffffff',
    shape: 'round',
    radius: 20,
    frame: 'round',
    frameRadius: 12,
    sub: 'player',
    ends: 'none',
    chan: 'player',
    deco: [],
    subAnim: 'fade',
    shadow: 'rgba(0,0,0,',
    metrics: { sub: 70, chan: 62 }
  },
  {
    id: 'c-glass',
    name: '玻璃拟态',
    group: '播放器与风格',
    desc: '画面虚化当背景，半透明白玻璃窗口，玻璃按钮，毛玻璃字幕条',
    dark: false,
    bg: ['#dfeaff', '#cfdcf5'],
    pattern: 'none',
    bgMode: 'blur',
    card: ['rgba(255,255,255,0.42)', 'rgba(230,240,255,0.30)'],
    border: 'rgba(255,255,255,0.9)',
    borderW: 2.5,
    accent: '#3d7fe0',
    ink: '#22355e',
    muted: '#5b6f96',
    frameBorder: 'rgba(255,255,255,0.95)',
    frameW: 3,
    frameBack: 'rgba(20,30,50,0.6)',
    subFill: 'rgba(255,255,255,0.55)',
    subBorder: 'rgba(255,255,255,0.95)',
    subInk: '#22355e',
    chanInk: '#22355e',
    font: 'sans',
    subWeight: 900,
    icon: 'glassPlay',
    iconColor: '#3d7fe0',
    btn: 'glass',
    btnColors: ['rgba(255,255,255,0.72)', 'rgba(255,255,255,0.72)', '#ff5a5f'],
    glyph: '#3d7fe0',
    glyphClose: '#ffffff',
    shape: 'round',
    radius: 28,
    frame: 'round',
    frameRadius: 20,
    sub: 'glass',
    ends: 'none',
    chan: 'plain',
    deco: [],
    subAnim: 'fade',
    shadow: 'rgba(30,50,90,'
  },
  {
    id: 'c-notebook',
    name: '手账本',
    group: '播放器与风格',
    desc: '米色纸张，左边螺旋装订、左上角回形针，拍立得白边画面，荧光笔胶带字幕',
    dark: false,
    bg: ['#f3ecdc', '#e8dcc2'],
    pattern: 'paper',
    card: ['#fdf8ec', '#f8f0dc'],
    border: '#e2cfa2',
    borderW: 2,
    accent: '#f0a32a',
    ink: '#3b2f1e',
    muted: '#8f7f62',
    frameBorder: '#ffffff',
    frameW: 7,
    frameBack: '#2a2620',
    subFill: '#fdeaa7',
    subBorder: '#e5c46b',
    subInk: '#3b2f1e',
    chanInk: '#3b2f1e',
    font: 'sans',
    subWeight: 900,
    icon: 'none',
    btn: 'circle',
    btnColors: ['#f7c948', '#7cc95a', RED],
    glyph: '#2e2a1e',
    glyphClose: '#2a1010',
    shape: 'round',
    radius: 14,
    frame: 'polaroid',
    frameRadius: 4,
    sub: 'tag',
    ends: 'none',
    chan: 'plain',
    deco: ['spiral', 'clipTL', 'burstSub'],
    subAnim: 'type',
    shadow: 'rgba(90,70,30,',
    metrics: { padX: 34 }
  },
  {
    id: 'c-scifi',
    name: '科幻 HUD',
    group: '播放器与风格',
    desc: '深蓝底青色发光切角窗口，标题栏和字幕条带斜纹，像科幻界面',
    dark: true,
    bg: ['#06101f', '#030812'],
    pattern: 'hud',
    glow: 'rgba(40,200,255,0.2)',
    card: ['#0a1a33', '#071226'],
    border: '#2bd9ff',
    borderW: 2.5,
    accent: '#2bd9ff',
    ink: '#e6faff',
    muted: '#7fb6c9',
    frameBorder: '#2bd9ff',
    frameW: 2,
    frameBack: '#020610',
    subFill: '#06182f',
    subBorder: '#2bd9ff',
    subInk: '#bff6ff',
    chanInk: '#e6faff',
    font: 'sans',
    subWeight: 900,
    icon: 'none',
    btn: 'hud',
    btnColors: ['#2bd9ff', '#2bd9ff', '#ff4d6d'],
    glyph: '#04172a',
    glyphClose: '#ffffff',
    shape: 'hud',
    radius: 30,
    frame: 'hud',
    frameRadius: 18,
    sub: 'hud',
    ends: 'none',
    chan: 'plain',
    deco: ['hudStripes'],
    subAnim: 'type',
    shadow: 'rgba(0,0,0,'
  },
  {
    id: 'c-pink',
    name: '甜心粉',
    group: '播放器与风格',
    desc: '粉色窗口，左上角星星贴纸、画面右下角爱心贴纸，虚线边字幕两头小爱心',
    dark: false,
    bg: ['#ffeef5', '#fde0ec'],
    pattern: 'dots',
    glow: 'rgba(255,255,255,0.7)',
    card: ['#ffeef5', '#ffe2ee'],
    border: '#f59ac0',
    borderW: 3,
    accent: '#f05a8c',
    ink: '#4a2232',
    muted: '#a77a8c',
    frameBorder: '#f59ac0',
    frameW: 3,
    frameBack: '#2e1c24',
    subFill: '#ffe1ec',
    subBorder: '#f06a9b',
    subInk: '#e0457e',
    chanInk: '#4a2232',
    font: 'sans',
    subWeight: 900,
    icon: 'none',
    btn: 'circle',
    btnColors: ['#ff8fb8', '#ffc94a', RED],
    glyph: '#4a1f2e',
    glyphClose: '#3a1010',
    shape: 'round',
    radius: 30,
    frame: 'round',
    frameRadius: 20,
    sub: 'dashed',
    ends: 'heart',
    chan: 'plain',
    deco: ['starTL', 'heartBR'],
    subAnim: 'pop',
    shadow: 'rgba(140,50,90,'
  },
  {
    id: 'c-ink',
    name: '国风水墨',
    group: '播放器与风格',
    desc: '宣纸底细边，左上角竹叶、右下角远山，卷轴字幕，宋体疏排',
    dark: false,
    bg: ['#f2efe6', '#e4dfd2'],
    pattern: 'ink',
    card: ['#f9f6ee', '#f2eee3'],
    border: '#bdb6a6',
    borderW: 1.5,
    accent: '#a6262a',
    ink: '#262422',
    muted: '#7d776c',
    frameBorder: '#b8b0a0',
    frameW: 1.5,
    frameBack: '#d9d4c7',
    subFill: '#efe5cc',
    subBorder: '#c9b88e',
    subInk: '#262422',
    chanInk: '#262422',
    font: 'serif',
    subWeight: 900,
    nameFont: 'serif',
    subSpacing: 0.18,
    icon: 'none',
    btn: 'circleOutline',
    btnColors: ['#8a857a', '#8a857a', '#e5484d'],
    glyph: '#5f5a50',
    glyphClose: '#ffffff',
    shape: 'round',
    radius: 18,
    frame: 'round',
    frameRadius: 14,
    sub: 'scroll',
    ends: 'none',
    chan: 'plain',
    deco: ['bamboo', 'inkHills'],
    subAnim: 'fade',
    shadow: 'rgba(60,55,40,'
  },

  // ── 清新纯色（六款社交视频模板合集）──
  d('d-orange', '暖阳橙', '奶油底橙边，左上角几道强调线', {
    card: ['#fff8ea', '#fff1d8'], border: '#f0a536', accent: '#f0a536', btn: '#f7b733', sub: '#fff0c8', subBorder: '#f0b54a', ink: '#3a2a14', bg: ['#fbf4e6', '#f5ead2'], deco: ['burstTL']
  }),
  d('d-blue', '天空蓝', '浅蓝窗口，蓝色按钮，最百搭', {
    card: ['#f4f8ff', '#e9f0fe'], border: '#4d8ff0', accent: '#4d8ff0', btn: '#5b9cf2', sub: '#e3edff', subBorder: '#7aa8f0', ink: '#1d2b4a', bg: ['#eff4fd', '#e1eaf9']
  }),
  d('d-purple', '紫罗兰', '淡紫窗口，左上角紫色四角星', {
    card: ['#f8f3ff', '#efe6ff'], border: '#a17ff0', accent: '#8a5cf0', btn: '#b18cf5', sub: '#efe6ff', subBorder: '#b9a0f0', ink: '#33244f', bg: ['#f4effc', '#e9e0f8'], icon: 'sparkle'
  }),
  d('d-green', '薄荷绿', '薄荷窗口，左上角绿色强调线', {
    card: ['#f2fcf4', '#e5f7e8'], border: '#5cc27a', accent: '#3fae62', btn: '#5fd085', sub: '#e4f8e6', subBorder: '#8fd6a0', ink: '#1d3a26', bg: ['#eef8f0', '#e0f0e4'], deco: ['burstTL']
  }),
  d('d-pink', '樱花粉', '浅粉窗口，左上角红色爱心', {
    card: ['#fff3f5', '#ffe6eb'], border: '#f08aa0', accent: '#ef5b78', btn: '#f88ca6', sub: '#ffe2e8', subBorder: '#f3a3b5', ink: '#4a1f2a', bg: ['#fdf0f2', '#f8e2e7'], icon: 'heart'
  }),
  {
    ...d('d-cyber', '赛博青', '黑底青色霓虹边，左上角切角灯条', {
      card: ['#121a1f', '#0b1115'], border: '#33d6e6', accent: '#33d6e6', btn: '#3fd9e8', sub: '#0b1418', subBorder: '#33d6e6', ink: '#e8fbff', bg: ['#0c1215', '#05080a']
    }),
    dark: true,
    pattern: 'hud',
    glow: 'rgba(51,214,230,0.18)',
    muted: '#86a9b0',
    frame: 'glow',
    frameBack: '#020405',
    subInk: '#5ff0ff',
    glyph: '#06191c',
    btnColors: ['#3fd9e8', '#3fd9e8', '#ff4d6d'],
    sub: 'neon',
    deco: ['neonStripes'],
    shadow: 'rgba(0,0,0,'
  },

  // ── 主题插画（六款主题视频界面模板拼贴）──
  {
    id: 'e-coffee',
    name: '咖啡时光',
    group: '主题插画',
    desc: '米色窗口，左上角一杯咖啡，字幕条两头小爪印，频道行垫一块浅色底',
    dark: false,
    bg: ['#f7efe2', '#eddcc4'],
    pattern: 'dots',
    glow: 'rgba(255,248,236,0.7)',
    card: ['#fdf5e6', '#f9ecd6'],
    border: '#e2b57a',
    borderW: 3,
    accent: '#e09a4a',
    ink: '#3b2a18',
    muted: '#9a8266',
    frameBorder: '#e8c08a',
    frameW: 3,
    frameBack: '#2c2218',
    subFill: '#ffeccb',
    subBorder: '#e8b46a',
    subInk: '#3b2a18',
    chanFill: '#fff8ec',
    chanBorder: '#efd3a8',
    chanInk: '#3b2a18',
    font: 'sans',
    subWeight: 900,
    icon: 'none',
    btn: 'square',
    btnColors: ['#f6c35b', '#f6c35b', RED],
    glyph: '#3b2a10',
    glyphClose: '#3a1010',
    shape: 'round',
    radius: 24,
    frame: 'round',
    frameRadius: 16,
    sub: 'pill',
    ends: 'paw',
    chan: 'plain',
    deco: ['coffeeTL'],
    subAnim: 'up',
    shadow: 'rgba(100,70,30,'
  },
  {
    id: 'e-space',
    name: '星际科技',
    group: '主题插画',
    desc: '深蓝科幻窗口，标题栏左边双箭头，切角发光字幕条，右下角斜纹',
    dark: true,
    bg: ['#071328', '#030914'],
    pattern: 'stars',
    glow: 'rgba(47,196,255,0.2)',
    card: ['#0b1d3a', '#08152b'],
    border: '#2fc4ff',
    borderW: 2.5,
    accent: '#2fc4ff',
    ink: '#e9f6ff',
    muted: '#86a6c6',
    frameBorder: '#2fc4ff',
    frameW: 2.5,
    frameBack: '#020812',
    subFill: '#0a2747',
    subBorder: '#2fc4ff',
    subInk: '#ffffff',
    chanInk: '#e9f6ff',
    font: 'sans',
    subWeight: 900,
    icon: 'chevrons',
    iconColor: '#2fc4ff',
    btn: 'square',
    btnColors: ['#35d4ff', '#3a8bff', '#ff5a6e'],
    glyph: '#051a2e',
    glyphClose: '#ffffff',
    shape: 'hud',
    radius: 24,
    frame: 'glow',
    frameRadius: 12,
    sub: 'hud',
    ends: 'none',
    chan: 'plain',
    deco: ['hudStripes'],
    subAnim: 'up',
    shadow: 'rgba(0,0,0,'
  },
  {
    id: 'e-gamepad',
    name: '游戏手柄',
    group: '主题插画',
    desc: '淡紫窗口，左上角游戏手柄和一排小点，描边按钮，字幕条两头加号',
    dark: false,
    bg: ['#f2edfd', '#e5dcf8'],
    pattern: 'pixel',
    card: ['#f6f1ff', '#ece3ff'],
    border: '#a38bf0',
    borderW: 3,
    accent: '#7a5fe0',
    ink: '#2e2250',
    muted: '#857aa6',
    frameBorder: '#a38bf0',
    frameW: 3,
    frameBack: '#241d3a',
    subFill: '#efe8ff',
    subBorder: '#8b6fe8',
    subInk: '#2e2250',
    chanFill: '#f9f6ff',
    chanBorder: '#d9cdfa',
    chanInk: '#2e2250',
    font: 'sans',
    subWeight: 900,
    icon: 'none',
    btn: 'squareOutline',
    btnColors: ['#7a5fe0', '#7a5fe0', '#e5484d'],
    glyph: '#5a3fc8',
    glyphClose: '#e5484d',
    shape: 'round',
    radius: 24,
    frame: 'round',
    frameRadius: 16,
    sub: 'pill',
    ends: 'plus',
    chan: 'plain',
    deco: ['gamepadTL'],
    subAnim: 'pop',
    shadow: 'rgba(60,40,120,'
  },
  {
    id: 'e-leaf',
    name: '叶语森系',
    group: '主题插画',
    desc: '米色窗口，左上角一枝嫩叶，字幕条两头小叶片',
    dark: false,
    bg: ['#f8f1e2', '#ece2cb'],
    pattern: 'paper',
    card: ['#fdf6e7', '#f8eed9'],
    border: '#d9b98a',
    borderW: 3,
    accent: '#6aa84f',
    ink: '#33301e',
    muted: '#8e8668',
    frameBorder: '#dcc59c',
    frameW: 3,
    frameBack: '#2a2618',
    subFill: '#fffaee',
    subBorder: '#c9d9a0',
    subInk: '#33301e',
    chanFill: '#fffaef',
    chanBorder: '#eadcbf',
    chanInk: '#33301e',
    font: 'sans',
    subWeight: 900,
    icon: 'none',
    btn: 'square',
    btnColors: ['#8fd06b', '#f6c35b', RED],
    glyph: '#2b3a14',
    glyphClose: '#3a1010',
    shape: 'round',
    radius: 24,
    frame: 'round',
    frameRadius: 16,
    sub: 'pill',
    ends: 'leaf',
    chan: 'plain',
    deco: ['leavesTL'],
    subAnim: 'up',
    shadow: 'rgba(90,80,40,'
  },
  {
    id: 'e-clapper',
    name: '片场',
    group: '主题插画',
    desc: '黑色窗口，左上角场记板，标题栏下一排胶片孔，胶片虚线边字幕条',
    dark: true,
    bg: ['#1e1c1a', '#0e0d0c'],
    pattern: 'none',
    glow: 'rgba(255,220,160,0.12)',
    card: ['#232120', '#171615'],
    border: '#3d3936',
    borderW: 3,
    accent: '#f6c35b',
    ink: '#f4efe8',
    muted: '#a39a90',
    frameBorder: '#4a4542',
    frameW: 3,
    frameBack: '#080807',
    subFill: '#121110',
    subBorder: '#e8e1d6',
    subInk: '#ffffff',
    chanInk: '#f4efe8',
    font: 'sans',
    subWeight: 900,
    icon: 'none',
    btn: 'square',
    btnColors: ['#f6c35b', '#f6c35b', RED],
    glyph: '#2a2010',
    glyphClose: '#2a0a0a',
    shape: 'round',
    radius: 22,
    frame: 'round',
    frameRadius: 12,
    sub: 'film',
    ends: 'none',
    chan: 'plain',
    deco: ['clapperTL', 'filmPerf'],
    subAnim: 'fade',
    shadow: 'rgba(0,0,0,',
    metrics: { bar: 74 }
  },
  {
    id: 'e-plane',
    name: '纸飞机',
    group: '主题插画',
    desc: '浅蓝窗口，左上角纸飞机拖一道虚线，字幕条两头小飞机',
    dark: false,
    bg: ['#edf5ff', '#dceafb'],
    pattern: 'clouds',
    glow: 'rgba(255,255,255,0.7)',
    card: ['#f1f8ff', '#e4f0fe'],
    border: '#8bbcf0',
    borderW: 3,
    accent: '#4f8ff0',
    ink: '#1d3354',
    muted: '#7d93b4',
    frameBorder: '#9cc6f2',
    frameW: 3,
    frameBack: '#1c2a40',
    subFill: '#ffffff',
    subBorder: '#a9cdf4',
    subInk: '#1d3354',
    chanFill: '#f7fbff',
    chanBorder: '#cfe2f8',
    chanInk: '#1d3354',
    font: 'sans',
    subWeight: 900,
    icon: 'none',
    btn: 'square',
    btnColors: ['#6fd0f5', '#4f8ff0', RED],
    glyph: '#0f2340',
    glyphClose: '#3a1010',
    shape: 'round',
    radius: 26,
    frame: 'round',
    frameRadius: 18,
    sub: 'pill',
    ends: 'plane',
    chan: 'plain',
    deco: ['planeTL'],
    subAnim: 'up',
    shadow: 'rgba(40,70,120,'
  },

  // ── 知识窗口（四张 macOS 风格参考图；圆点换成真按钮）──
  f('f-rose', '柔粉 · PHOTO.EDIT', '粉色标题栏居中英文名，宋体粗字幕，频道两行', {
    bar: '#f6bdb8', card: ['#fdeae7', '#fbe1dd'], border: '#e9a9a2', ink: '#7a2d2d', winText: 'PHOTO.EDIT', winAlign: 'center', font: 'serif', btn: '#d98b84', glyph: '#ffffff', bg: ['#2b2b2e', '#1d1d20']
  }),
  f('f-teal', '青绿 · FINANCE.LAB', '青绿标题栏，宋体粗字幕，适合理财 / 知识', {
    bar: '#8fcfc4', card: ['#e5f5f2', '#d9efea'], border: '#7dbdb2', ink: '#1d5a52', winText: 'FINANCE.LAB', winAlign: 'center', font: 'serif', btn: '#5fa99d', glyph: '#ffffff', bg: ['#2b2b2e', '#1d1d20']
  }),
  f('f-apricot', '杏橙 · SPEAK.UP', '杏橙标题栏，暖色宋体字幕', {
    bar: '#f4b26b', card: ['#fff2e0', '#ffe8cc'], border: '#e9a457', ink: '#a2501a', winText: 'SPEAK.UP', winAlign: 'center', font: 'serif', btn: '#d98a3c', glyph: '#ffffff', bg: ['#2b2b2e', '#1d1d20']
  }),
  f('f-slate', '石板灰 · HEALTH.NOTE', '灰蓝标题栏，冷静的科普 / 健康', {
    bar: '#7d8a9c', card: ['#e8ecf1', '#dde3ea'], border: '#7d8a9c', ink: '#2e3a4b', winText: 'HEALTH.NOTE', winAlign: 'center', font: 'serif', btn: '#5d6a7c', glyph: '#ffffff', barInk: '#ffffff', bg: ['#2b2b2e', '#1d1d20']
  }),
  f('f-white', '极简白 · FOCUS MODE', '白色窗口灰细边，左对齐标题栏，黑体粗字幕', {
    bar: '#ffffff', card: ['#ffffff', '#f7f7f7'], border: '#d4d4d4', ink: '#111111', winText: 'FOCUS MODE', winAlign: 'left', font: 'sans', btn: '#cfcfcf', glyph: '#333333', bg: ['#2b2b2e', '#1d1d20']
  }),
  f('f-navy', '深海蓝 · DATA.LAB', '深蓝窗口白字，数据 / 科技', {
    bar: '#132744', card: ['#18304f', '#122640'], border: '#2c4a74', ink: '#ffffff', winText: 'DATA.LAB', winAlign: 'left', font: 'sans', dark: true, btn: '#2f4f7d', glyph: '#ffffff', bg: ['#26282d', '#17181b']
  }),
  f('f-mint', '薄荷 · MIND.MAP', '薄荷绿窗口，深绿粗字幕', {
    bar: '#cfe8d7', card: ['#e5f3e9', '#d9ede0'], border: '#a8d2b5', ink: '#1d5a3a', winText: 'MIND.MAP', winAlign: 'left', font: 'sans', btn: '#8cbf9c', glyph: '#ffffff', bg: ['#2b2b2e', '#1d1d20']
  }),
  f('f-sand', '米杏 · WRITE.LAB', '米杏窗口，咖啡色粗字幕，写作 / 读书', {
    bar: '#efdfc4', card: ['#f8eedc', '#f3e5cd'], border: '#dcc7a3', ink: '#3d2a17', winText: 'WRITE.LAB', winAlign: 'left', font: 'sans', btn: '#c8ad82', glyph: '#ffffff', bg: ['#2b2b2e', '#1d1d20']
  }),
  f('f-lilac', '丁香 · DESIGN.HUB', '丁香紫窗口，深紫粗字幕，设计 / 审美', {
    bar: '#bfa9e3', card: ['#ddd1f0', '#d3c5ec'], border: '#b39ddd', ink: '#3a2668', winText: 'DESIGN.HUB', winAlign: 'left', font: 'sans', btn: '#9a80cf', glyph: '#ffffff', barInk: '#ffffff', bg: ['#2b2b2e', '#1d1d20']
  }),
  f('f-sky', '天空 · CODE BASE', '蓝色标题栏白字，浅蓝窗口，编程 / 教程', {
    bar: '#5389d6', card: ['#e2edfb', '#d6e5f8'], border: '#5389d6', ink: '#173a6e', winText: 'CODE BASE', winAlign: 'left', font: 'sans', btn: '#3c6fb8', glyph: '#ffffff', barInk: '#ffffff', bg: ['#2b2b2e', '#1d1d20']
  })
]

const BY_ID = new Map(PC_TEMPLATES.map((t) => [t.id, t]))

export const PC_TEMPLATE_IDS: readonly string[] = PC_TEMPLATES.map((t) => t.id)
export const PC_DEFAULT_TEMPLATE = 'a-orange'

export function pcTemplate(id: unknown): PcTemplate {
  return (typeof id === 'string' && BY_ID.get(id)) || (BY_ID.get(PC_DEFAULT_TEMPLATE) as PcTemplate)
}

/** 下拉选项（按组排） */
export const PC_TEMPLATE_OPTIONS: Array<[string, string]> = PC_TEMPLATES.map((t) => [t.id, `${t.group} · ${t.name}`])

export const PC_GROUPS: readonly string[] = [...new Set(PC_TEMPLATES.map((t) => t.group))]
