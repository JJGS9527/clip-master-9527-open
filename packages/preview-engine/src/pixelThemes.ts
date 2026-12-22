/**
 * 简约演示 风格11–15「像素卡片」的五套主题。五种风格共用像素机制，每种各有自己的：
 * 外框结构（frame）、分区标题画法（header）、背景场景（scene）、配色（4 套）、字体、关键词默认排法、入场顺序、出场方式、演示卡的格子画法。
 */
import type { IconPal } from './pixelIcons'
import { PX_FONT } from './pixelKit'

export type PxRole = 'H' | 'C' | 'K' | 'E' | 'L' | 'P' | 'G' | 'N'
export type PxPalette = {
  id: string
  name: string
  /** 背景两色（格子墙 / 天空上下）、地面 */
  bg: string
  bg2: string
  floor: string
  /** 大卡底色、描边 */
  card: string
  line: string
  /** 分区块底色、块描边 */
  panel: string
  panelLine: string
  ink: string
  mute: string
  /** 强调色（绿）和它的深 / 浅色；第二强调（金黄） */
  accent: string
  accentDark: string
  accentSoft: string
  accent2: string
  accent2Dark: string
  /** 字幕胶囊 */
  capBg: string
  capInk: string
  shadow: string
  /** 页签底色 */
  tab: string
}
export type PxTheme = {
  style: number
  key: string
  name: string
  oneLine: string
  frame: 'card' | 'window' | 'banner' | 'binder' | 'board'
  header: 'tab' | 'titlebar' | 'badge' | 'ribbon' | 'bare'
  scene: 'study' | 'desk' | 'meadow' | 'field' | 'classroom'
  palettes: PxPalette[]
  titleFont: string
  bodyFont: string
  /** 块的阶梯缺角档数 */
  notch: number
  /** 块描边画成虚线 */
  dashed: boolean
  /** 演示卡里一步一格的画法 */
  step: 'card' | 'num' | 'caption' | 'tag' | 'film'
  words: Record<'K' | 'E' | 'L', string>
  anims: string[]
  exit: 'blocks' | 'slide' | 'blink' | 'fold' | 'drop'
  icons: Record<PxRole, string>
  labels: Record<PxRole, string>
}

const P = (id: string, name: string, o: Omit<PxPalette, 'id' | 'name'>): PxPalette => ({ id, name, ...o })
const LABELS: Record<PxRole, string> = { H: '口播视频', C: '字幕', K: '关键词', E: '重点词', L: '并列词', P: '素材', G: 'MG演示动画', N: '本期进度' }

export const PX_THEMES: PxTheme[] = [
  {
    style: 11,
    key: 's11',
    name: '像素策划卡',
    oneLine: '米白大卡压一条标题横幅，每块左上一枚图标页签；书房格子墙、书架、绿萝、台灯、书堆上的猫',
    frame: 'card',
    header: 'tab',
    scene: 'study',
    palettes: [
      P('leaf', '绿叶米白', { bg: '#F6EAD2', bg2: '#EFDDBB', floor: '#C99560', card: '#FBF6E8', line: '#263248', panel: '#FFFDF6', panelLine: '#263248', ink: '#263248', mute: '#8A8475', accent: '#5FA83A', accentDark: '#2F6B22', accentSoft: '#E3F1CF', accent2: '#F4C430', accent2Dark: '#B9841A', capBg: '#263248', capInk: '#FFFFFF', shadow: 'rgba(38,50,72,0.22)', tab: '#FFF3CF' }),
      P('sky', '天蓝米白', { bg: '#EAF0F6', bg2: '#DCE6F0', floor: '#B98B62', card: '#FBFAF4', line: '#223552', panel: '#FFFFFF', panelLine: '#223552', ink: '#223552', mute: '#7C8494', accent: '#3E86C6', accentDark: '#24578A', accentSoft: '#DCEBF7', accent2: '#F2B632', accent2Dark: '#B47F15', capBg: '#223552', capInk: '#FFFFFF', shadow: 'rgba(34,53,82,0.22)', tab: '#FFF1CC' }),
      P('berry', '莓红奶油', { bg: '#F7E6E1', bg2: '#F0D6CF', floor: '#BD8B6A', card: '#FFF8F2', line: '#3B2530', panel: '#FFFDFB', panelLine: '#3B2530', ink: '#3B2530', mute: '#94817F', accent: '#D0566B', accentDark: '#8E2F42', accentSoft: '#F8DDE1', accent2: '#F2B23A', accent2Dark: '#B37A17', capBg: '#3B2530', capInk: '#FFFFFF', shadow: 'rgba(59,37,48,0.22)', tab: '#FFEFD0' }),
      P('night', '夜读深蓝', { bg: '#2A3550', bg2: '#243049', floor: '#6E5640', card: '#F4EFE2', line: '#141B2C', panel: '#FFFBF0', panelLine: '#141B2C', ink: '#141B2C', mute: '#7D7A70', accent: '#6BB24A', accentDark: '#357024', accentSoft: '#E1F0D2', accent2: '#F5C841', accent2Dark: '#B88A1C', capBg: '#141B2C', capInk: '#FFFFFF', shadow: 'rgba(0,0,0,0.3)', tab: '#FFF2C8' })
    ],
    titleFont: PX_FONT,
    bodyFont: '"Noto Sans SC", sans-serif',
    notch: 2,
    dashed: false,
    step: 'card',
    words: { K: 'w01', E: 'w10', L: 'w01' },
    anims: ['a01', 'a05', 'a03', 'a06', 'a14', 'a22'],
    exit: 'blocks',
    icons: { H: 'camera', C: 'chat', K: 'tag', E: 'star', L: 'layers', P: 'image', G: 'play', N: 'flag' },
    labels: LABELS
  },
  {
    style: 12,
    key: 's12',
    name: '像素窗口台',
    oneLine: '整张卡是一个系统窗口（红黄绿三点 + 最小化 / 最大化 / 关闭），每块是一个小窗口；书桌、窗外城市、显示器、咖啡杯',
    frame: 'window',
    header: 'titlebar',
    scene: 'desk',
    palettes: [
      P('pine', '松绿窗口', { bg: '#F3E3C6', bg2: '#E9D2AA', floor: '#B07A4A', card: '#F7F3EA', line: '#2E3A4F', panel: '#FFFFFF', panelLine: '#2E3A4F', ink: '#2E3A4F', mute: '#868B96', accent: '#3E8E5A', accentDark: '#236040', accentSoft: '#DDF0E2', accent2: '#F2B632', accent2Dark: '#B07D12', capBg: '#2E3A4F', capInk: '#FFFFFF', shadow: 'rgba(46,58,79,0.24)', tab: '#2F7D5B' }),
      P('steel', '钢蓝窗口', { bg: '#E5E9EF', bg2: '#D6DCE5', floor: '#9C7A5B', card: '#F4F6F9', line: '#25303F', panel: '#FFFFFF', panelLine: '#25303F', ink: '#25303F', mute: '#7F8896', accent: '#4A78C2', accentDark: '#2C4E87', accentSoft: '#DFE8F7', accent2: '#F0A93B', accent2Dark: '#AE7416', capBg: '#25303F', capInk: '#FFFFFF', shadow: 'rgba(37,48,63,0.24)', tab: '#3E5F96' }),
      P('lilac', '丁香窗口', { bg: '#EFE6F2', bg2: '#E2D5E8', floor: '#A88168', card: '#FAF7FB', line: '#342A44', panel: '#FFFFFF', panelLine: '#342A44', ink: '#342A44', mute: '#8C8496', accent: '#7A5CC2', accentDark: '#4E3A85', accentSoft: '#E9E1F7', accent2: '#F2B94A', accent2Dark: '#B1821F', capBg: '#342A44', capInk: '#FFFFFF', shadow: 'rgba(52,42,68,0.24)', tab: '#6A50AE' }),
      P('mint', '薄荷窗口', { bg: '#E3F1EC', bg2: '#D1E7DF', floor: '#A9805C', card: '#F6FBF8', line: '#22383A', panel: '#FFFFFF', panelLine: '#22383A', ink: '#22383A', mute: '#7D8C8A', accent: '#2E9C8A', accentDark: '#1B6A5D', accentSoft: '#D6F0EA', accent2: '#F2B63C', accent2Dark: '#B07E16', capBg: '#22383A', capInk: '#FFFFFF', shadow: 'rgba(34,56,58,0.24)', tab: '#278978' })
    ],
    titleFont: PX_FONT,
    bodyFont: PX_FONT,
    notch: 1,
    dashed: false,
    step: 'num',
    words: { K: 'w04', E: 'w11', L: 'w02' },
    anims: ['a12', 'a09', 'a13', 'a19', 'a07', 'a15'],
    exit: 'fold',
    icons: { H: 'camera', C: 'chat', K: 'tag', E: 'crown', L: 'pin', P: 'image', G: 'film', N: 'clock' },
    labels: LABELS
  },
  {
    style: 13,
    key: 's13',
    name: '像素冒险榜',
    oneLine: '金黄 + 藏青双线边框，顶部藏青横幅两边月桂叶；块是虚线框，页签带彩色图标；蓝天白云、远山、草地',
    frame: 'banner',
    header: 'badge',
    scene: 'meadow',
    palettes: [
      P('quest', '冒险金蓝', { bg: '#BFE3F5', bg2: '#E8F6FB', floor: '#6CB33F', card: '#FFF9EC', line: '#1F2D57', panel: '#FFFDF7', panelLine: '#1F2D57', ink: '#1F2D57', mute: '#7E8299', accent: '#6CB33F', accentDark: '#3A7522', accentSoft: '#E4F3D4', accent2: '#F5B82E', accent2Dark: '#B97E10', capBg: '#1F2D57', capInk: '#FFFFFF', shadow: 'rgba(31,45,87,0.22)', tab: '#FFE9A8' }),
      P('sunset', '黄昏橘红', { bg: '#FBD3B0', bg2: '#FDEBD6', floor: '#8DA544', card: '#FFF8EE', line: '#3B2440', panel: '#FFFDF9', panelLine: '#3B2440', ink: '#3B2440', mute: '#8F7F86', accent: '#E0663A', accentDark: '#9C3E1C', accentSoft: '#FBE1D2', accent2: '#F6C343', accent2Dark: '#B98A18', capBg: '#3B2440', capInk: '#FFFFFF', shadow: 'rgba(59,36,64,0.22)', tab: '#FFE3B0' }),
      P('frost', '雪原冰蓝', { bg: '#D6E9F7', bg2: '#F1F8FD', floor: '#E6EEF4', card: '#FBFDFF', line: '#1D3550', panel: '#FFFFFF', panelLine: '#1D3550', ink: '#1D3550', mute: '#7C8A9A', accent: '#3C9AD0', accentDark: '#20628E', accentSoft: '#DDEEF9', accent2: '#F3B940', accent2Dark: '#B28118', capBg: '#1D3550', capInk: '#FFFFFF', shadow: 'rgba(29,53,80,0.22)', tab: '#FFEDB8' }),
      P('forest', '森林墨绿', { bg: '#CFE6C8', bg2: '#EEF7EA', floor: '#4F8B35', card: '#FCFAF0', line: '#1E3320', panel: '#FFFEF8', panelLine: '#1E3320', ink: '#1E3320', mute: '#7D8A7A', accent: '#4E9A3A', accentDark: '#2C6220', accentSoft: '#E0F0D6', accent2: '#F2B330', accent2Dark: '#AF7D12', capBg: '#1E3320', capInk: '#FFFFFF', shadow: 'rgba(30,51,32,0.22)', tab: '#FFE8A6' })
    ],
    titleFont: '"ZCOOL KuaiLe", "Fusion Pixel 12px Proportional SC", sans-serif',
    bodyFont: '"Noto Sans SC", sans-serif',
    notch: 2,
    dashed: true,
    step: 'caption',
    words: { K: 'w03', E: 'w12', L: 'w08' },
    anims: ['a14', 'a16', 'a04', 'a17', 'a21', 'a10'],
    exit: 'drop',
    icons: { H: 'camera', C: 'chat', K: 'tag', E: 'crown', L: 'target', P: 'image', G: 'clapper', N: 'trophy' },
    labels: LABELS
  },
  {
    style: 14,
    key: 's14',
    name: '像素资料夹',
    oneLine: '多层资料夹，顶上金属夹、右上书签；每一行左侧一枚箭头标签，内容排在标签右边；草地、小花、白云',
    frame: 'binder',
    header: 'ribbon',
    scene: 'field',
    palettes: [
      P('manila', '牛皮资料夹', { bg: '#D7EEF6', bg2: '#EEF8FB', floor: '#79B54A', card: '#FBF5E4', line: '#3A3324', panel: '#FFFBF0', panelLine: '#3A3324', ink: '#3A3324', mute: '#8E8670', accent: '#2F8F4E', accentDark: '#1C5C31', accentSoft: '#DDEFD9', accent2: '#E9B13A', accent2Dark: '#A97A16', capBg: '#3A3324', capInk: '#FFFFFF', shadow: 'rgba(58,51,36,0.24)', tab: '#F8E3A4' }),
      P('archive', '档案蓝灰', { bg: '#DDE6EE', bg2: '#F0F4F8', floor: '#8BAE6B', card: '#F6F4EE', line: '#2A3442', panel: '#FFFFFF', panelLine: '#2A3442', ink: '#2A3442', mute: '#848B94', accent: '#3C6FB4', accentDark: '#244A7E', accentSoft: '#DEE7F5', accent2: '#E7A93F', accent2Dark: '#A3731B', capBg: '#2A3442', capInk: '#FFFFFF', shadow: 'rgba(42,52,66,0.24)', tab: '#F4DDA6' }),
      P('rose', '玫瑰手账', { bg: '#F6DFE2', bg2: '#FBEEF0', floor: '#93B964', card: '#FFF8F5', line: '#3E2A2E', panel: '#FFFFFF', panelLine: '#3E2A2E', ink: '#3E2A2E', mute: '#97858A', accent: '#C4506A', accentDark: '#86324A', accentSoft: '#F6DCE2', accent2: '#ECB24A', accent2Dark: '#A87A1F', capBg: '#3E2A2E', capInk: '#FFFFFF', shadow: 'rgba(62,42,46,0.24)', tab: '#F9E2B0' }),
      P('olive', '橄榄笔记', { bg: '#E8EED6', bg2: '#F4F7EA', floor: '#7A9A3A', card: '#FBF9EC', line: '#33361F', panel: '#FFFEF6', panelLine: '#33361F', ink: '#33361F', mute: '#8A8C72', accent: '#6E8B2E', accentDark: '#475C19', accentSoft: '#E7EECF', accent2: '#E5A93A', accent2Dark: '#A17516', capBg: '#33361F', capInk: '#FFFFFF', shadow: 'rgba(51,54,31,0.24)', tab: '#F3DFA2' })
    ],
    titleFont: '"Douyin Sans", "Noto Sans SC", sans-serif',
    bodyFont: '"Noto Sans SC", sans-serif',
    notch: 1,
    dashed: false,
    step: 'tag',
    words: { K: 'w04', E: 'w13', L: 'w20' },
    anims: ['a02', 'a07', 'a20', 'a13', 'a18', 'a08'],
    exit: 'slide',
    icons: { H: 'pin', C: 'chat', K: 'search', E: 'crown', L: 'list', P: 'cube', G: 'clapper', N: 'folder' },
    labels: LABELS
  },
  {
    style: 15,
    key: 's15',
    name: '像素黑板课',
    oneLine: '白卡粗边，顶部藏青横幅压一本打开的书和铅笔；页签只有图标 + 字，块之间竖分隔线，演示格画成胶片；教室、黑板、窗户、地球仪',
    frame: 'board',
    header: 'bare',
    scene: 'classroom',
    palettes: [
      P('class', '教室暖白', { bg: '#F4E9D3', bg2: '#E9DABB', floor: '#C08A55', card: '#FDFBF4', line: '#22304A', panel: '#FFFFFF', panelLine: '#22304A', ink: '#22304A', mute: '#85868C', accent: '#4C9A3B', accentDark: '#2C6421', accentSoft: '#E1F0D8', accent2: '#F0B429', accent2Dark: '#AE7E10', capBg: '#22304A', capInk: '#FFFFFF', shadow: 'rgba(34,48,74,0.2)', tab: '#FFFFFF' }),
      P('chalk', '黑板墨绿', { bg: '#DCE7DA', bg2: '#CBDAC8', floor: '#A57B4E', card: '#FBFCF7', line: '#1F3B2E', panel: '#FFFFFF', panelLine: '#1F3B2E', ink: '#1F3B2E', mute: '#7F8A84', accent: '#3E8A5F', accentDark: '#245B3C', accentSoft: '#DCEEE3', accent2: '#EDB43A', accent2Dark: '#AB7D17', capBg: '#1F3B2E', capInk: '#FFFFFF', shadow: 'rgba(31,59,46,0.2)', tab: '#FFFFFF' }),
      P('crayon', '蜡笔橙', { bg: '#FBE6CF', bg2: '#F4D6B5', floor: '#B9875A', card: '#FFFCF6', line: '#3A2A22', panel: '#FFFFFF', panelLine: '#3A2A22', ink: '#3A2A22', mute: '#8E8079', accent: '#E07A2E', accentDark: '#9D4C14', accentSoft: '#FBE2CC', accent2: '#F2C13E', accent2Dark: '#B08A1A', capBg: '#3A2A22', capInk: '#FFFFFF', shadow: 'rgba(58,42,34,0.2)', tab: '#FFFFFF' }),
      P('ink', '墨水蓝', { bg: '#E2E8F3', bg2: '#D2DBEA', floor: '#A9835E', card: '#FBFCFE', line: '#1C2A4A', panel: '#FFFFFF', panelLine: '#1C2A4A', ink: '#1C2A4A', mute: '#7E8698', accent: '#3A64B8', accentDark: '#223F7A', accentSoft: '#DDE5F6', accent2: '#EFB23B', accent2Dark: '#AC7E17', capBg: '#1C2A4A', capInk: '#FFFFFF', shadow: 'rgba(28,42,74,0.2)', tab: '#FFFFFF' })
    ],
    titleFont: '"LXGW Marker Gothic", "Noto Sans SC", sans-serif',
    bodyFont: '"Noto Sans SC", sans-serif',
    notch: 2,
    dashed: false,
    step: 'film',
    words: { K: 'w07', E: 'w21', L: 'w18' },
    anims: ['a22', 'a06', 'a01', 'a09', 'a16', 'a05'],
    exit: 'blink',
    icons: { H: 'camera', C: 'chat', K: 'search', E: 'crown', L: 'layers', P: 'image', G: 'play', N: 'book' },
    labels: LABELS
  }
]
export const PX_THEME_BY_STYLE = new Map(PX_THEMES.map((t) => [t.style, t]))
export const pxTheme = (style: number): PxTheme => PX_THEME_BY_STYLE.get(style) ?? PX_THEMES[0]!
export const pxPalette = (th: PxTheme, id: string): PxPalette => th.palettes.find((p) => p.id === id) ?? th.palettes[0]!
export function iconPal(pal: PxPalette): IconPal {
  return { o: pal.line, a: pal.accent, A: pal.accentDark, y: pal.accent2, Y: pal.accent2Dark, w: '#FFFFFF', k: pal.panel, g: pal.mute, r: '#E2574C', b: '#8EC6EA', p: '#F6C9A4', n: '#9A6B43' }
}
