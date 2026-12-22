/**
 * 风格套件（styleKit）的主题表：Codex 做的人物聚焦 / 2 / 7 整片风格，每款一套视觉语言。
 * 主题只管「长什么样」：纸面 / 底色、墨色、强调色、字体、框的形状（圆角、描边、拍立得、切角、胶带、票根…）、
 * 底纹、手绘抖动、装饰元素库和运动性格。排版、关键词排版、素材进出、MG、转场、字幕样式这些「怎么排」
 * 在 styleKitLayouts.ts / styleKitParts.ts，每种都至少 15 套，每款风格都能用全套，画出来按主题换形状和质感。
 *
 * 模块不碰 DOM，node 里能直接 import。
 */
import type { IllustratedElementKind } from './illustratedDeckElements'

export type KitFamily = 'paper' | 'grid' | 'illus' | 'live' | 'kawaii' | 'saas' | 'ref' | 'host'
/** 窗口框的形状 */
export type KitFrame = 'soft' | 'polaroid' | 'cut' | 'tape' | 'thick' | 'double' | 'pill' | 'ticket' | 'sharp' | 'glass' | 'ink' | 'stitch'
/** 底纹 */
export type KitTexture = 'paper' | 'grid' | 'dots' | 'linen' | 'halftone' | 'wash' | 'aurora' | 'noise' | 'stripe' | 'cloth' | 'board' | 'confetti' | 'hatch' | 'folds' | 'shapes' | 'plain'
/** 运动性格：入场缓动和时长倍数 */
export type KitMotion = 'calm' | 'smooth' | 'snappy' | 'bouncy' | 'mechanic'

export type KitTheme = {
  key: string
  /** 风格中文名 */
  name: string
  family: KitFamily
  paper: string
  /** 第二底色（卡片、排版区） */
  card: string
  ink: string
  ink2: string
  accent: string
  /** 第二强调色（只给色块、数据图用） */
  accent2: string
  /** 正文 / 标题 / 数字字体（fontKit 的 key：sans / serif / round / mono） */
  font: string
  title: string
  num: string
  /** 标题字重 */
  weight: number
  /** 圆角（占短边） */
  radius: number
  /** 描边粗细（占短边，0 = 不描边） */
  stroke: number
  frame: KitFrame
  texture: KitTexture
  /** 手绘抖动 0..1（纸面、插画类用；0 = 规整） */
  hand: number
  /** 装饰元素库（illustratedDeckElements 的九套，各 50 个） */
  marks: IllustratedElementKind
  /** 从第几个元素起取 16 个（同一库的风格错开） */
  markOffset: number
  /** 深色底：字用浅色 */
  dark: boolean
  motion: KitMotion
  /** 投影强度 0..1 */
  shadow: number
}

type Row = [
  key: string, name: string, family: KitFamily,
  colors: [paper: string, card: string, ink: string, ink2: string, accent: string, accent2: string],
  font: string, title: string, frame: KitFrame, texture: KitTexture,
  radius: number, stroke: number, hand: number, marks: IllustratedElementKind, markOffset: number,
  motion: KitMotion, shadow: number, weight?: number
]

const ROWS: Row[] = [
  // ── 人物聚焦：纸面 / 手作 ──
  ['e1s5', '温柔综艺', 'paper', ['#F4E4E1', '#FFF6F3', '#3A3431', '#6F5D58', '#AC5B68', '#F2B5A0'], 'round', 'round', 'soft', 'paper', 0.05, 0, 0.35, 'cartoon', 4, 'bouncy', 0.5, 800],
  ['e1s8', '拍立得墙', 'paper', ['#DCC3A6', '#FBF6EC', '#352A22', '#573E31', '#934835', '#C99A5B'], 'round', 'serif', 'polaroid', 'linen', 0.01, 0, 0.25, 'foldout', 10, 'smooth', 0.75, 700],
  ['e1s9', '书房夜读', 'paper', ['#23302B', '#2E3D37', '#EDE6D6', '#C9BEA5', '#B8955A', '#7FA08B'], 'serif', 'serif', 'double', 'paper', 0.02, 0.0016, 0.1, 'sketch', 20, 'calm', 0.6, 600],
  ['e1s10', '晨光厨房', 'paper', ['#F5F0E6', '#FFFDF7', '#342921', '#685A45', '#AC482E', '#E2A33B'], 'serif', 'serif', 'tape', 'linen', 0.03, 0, 0.3, 'woodland', 0, 'smooth', 0.45, 700],
  ['e1s11', '植物图鉴', 'paper', ['#F0EBDD', '#FAF7EE', '#25362A', '#536052', '#476348', '#B58B3E'], 'serif', 'serif', 'stitch', 'paper', 0.012, 0.0014, 0.25, 'woodland', 20, 'calm', 0.35, 600],
  ['e1s12', '雾蓝诊室', 'paper', ['#DCE5EA', '#F3F7F9', '#263645', '#465E72', '#A44938', '#6E9DB8'], 'sans', 'sans', 'soft', 'plain', 0.07, 0, 0, 'watercolor', 30, 'calm', 0.4, 700],
  ['e1s13', '一日时间戳', 'paper', ['#E8EFEA', '#F7FBF8', '#142F2A', '#41645B', '#276455', '#D9A441'], 'sans', 'mono', 'ticket', 'dots', 0.03, 0.0012, 0.1, 'foldout', 30, 'snappy', 0.35, 700],
  ['e1s14', '视角机关', 'live', ['#241B16', '#33271F', '#FFF1D5', '#DDC1A1', '#FFB968', '#7FC4C0'], 'serif', 'serif', 'cut', 'noise', 0.015, 0.0018, 0, 'risograph', 10, 'snappy', 0.6, 700],
  ['e1s15', '反应回切', 'paper', ['#F7EFDB', '#FFFBF1', '#282019', '#654A3C', '#AD3C2C', '#2F6E9E'], 'sans', 'sans', 'thick', 'halftone', 0.02, 0.004, 0.15, 'comic', 20, 'snappy', 0.3, 900],
  ['e1s16', '顺势穿镜', 'live', ['#171B1B', '#232929', '#E0DCD0', '#999F9D', '#E2D9BC', '#8FB7A8'], 'sans', 'serif', 'sharp', 'noise', 0.02, 0.0012, 0, 'foldout', 20, 'smooth', 0.7, 700],
  // ── 人物聚焦：插画九款 ──
  ['e1s17', '漫画分镜', 'illus', ['#EFE0BC', '#FFF7DF', '#292236', '#56495C', '#A62C42', '#F2B630'], 'round', 'round', 'ink', 'halftone', 0.012, 0.005, 0.35, 'comic', 0, 'snappy', 0.2, 900],
  ['e1s18', '素描手记', 'illus', ['#E9E3D6', '#F6F2E9', '#34312D', '#60594F', '#776847', '#A0866A'], 'serif', 'serif', 'double', 'hatch', 0.01, 0.0018, 0.55, 'sketch', 0, 'calm', 0.25, 700],
  ['e1s19', '色彩切片', 'illus', ['#F2E9DB', '#FFFFFF', '#212944', '#3F485F', '#2354A6', '#F0B82E'], 'sans', 'sans', 'sharp', 'shapes', 0.004, 0, 0, 'color', 0, 'snappy', 0.2, 900],
  ['e1s20', '水彩流页', 'illus', ['#EFF0E3', '#FAFAF2', '#254A44', '#476259', '#336D6D', '#D98A6C'], 'serif', 'serif', 'soft', 'wash', 0.04, 0, 0.4, 'watercolor', 0, 'calm', 0.25, 600],
  ['e1s21', '卡通游乐场', 'illus', ['#F7EACF', '#FFF8E8', '#342643', '#64446D', '#9E3567', '#2FA6A0'], 'round', 'round', 'thick', 'confetti', 0.06, 0.005, 0.2, 'cartoon', 0, 'bouncy', 0.3, 900],
  ['e1s22', '错版印刷', 'illus', ['#F0E7D2', '#FBF4E4', '#252A3F', '#495065', '#A33A4F', '#3A79B8'], 'sans', 'sans', 'sharp', 'halftone', 0.008, 0.002, 0.1, 'risograph', 0, 'mechanic', 0.15, 900],
  ['e1s23', '折页漫游', 'illus', ['#EFE7D9', '#FBF6EC', '#233F45', '#536366', '#305C57', '#C8843E'], 'serif', 'serif', 'soft', 'folds', 0.015, 0.0012, 0.15, 'foldout', 0, 'smooth', 0.45, 700],
  ['e1s24', '风起山谷', 'illus', ['#EDE9CE', '#F8F5E2', '#28403A', '#465747', '#496D50', '#E3A64A'], 'serif', 'serif', 'soft', 'wash', 0.035, 0, 0.35, 'woodland', 0, 'calm', 0.35, 700],
  ['e1s25', '织纹接景', 'illus', ['#EEE8DB', '#F8F3E8', '#34312F', '#58504C', '#915138', '#5E7F8A'], 'round', 'serif', 'stitch', 'cloth', 0.03, 0.0015, 0.25, 'threadwork', 0, 'smooth', 0.35, 700],
  // ── 人物聚焦：全幅实讲 / 推场 / 卡哇伊 ──
  ['e1s26', '实讲切场', 'live', ['#1437B5', '#1C45D0', '#F7FAFF', '#B7CDFF', '#D9FF58', '#FF8A5B'], 'sans', 'sans', 'sharp', 'grid', 0.02, 0, 0, 'color', 16, 'snappy', 0.4, 900],
  ['e1s27', '焦点接力', 'live', ['#F2E5CE', '#FBF3E4', '#2A1A14', '#5C392D', '#B13721', '#2E5E6E'], 'sans', 'sans', 'cut', 'stripe', 0.012, 0, 0, 'risograph', 26, 'snappy', 0.45, 900],
  ['e1s28', '现场批注', 'live', ['#FFE496', '#FFF2C4', '#311535', '#562651', '#8F2458', '#2F7C6E'], 'round', 'round', 'tape', 'paper', 0.03, 0, 0.45, 'sketch', 30, 'smooth', 0.3, 800],
  ['e1s29', '浮台拆解', 'live', ['#F4DFC4', '#FFF1DE', '#153746', '#36505A', '#B34728', '#3E7F8C'], 'sans', 'serif', 'soft', 'paper', 0.04, 0, 0.1, 'foldout', 36, 'smooth', 0.6, 800],
  ['e1s30', '横幅推场', 'live', ['#292333', '#352E42', '#F4EBF9', '#C6C0D2', '#9AC5B5', '#E6A1C4'], 'sans', 'sans', 'sharp', 'stripe', 0.015, 0, 0, 'color', 30, 'mechanic', 0.55, 900],
  ['e1s31', '汽水贴贴', 'kawaii', ['#69DDD1', '#FFF7E8', '#203351', '#2B4A6B', '#F15171', '#FFE180'], 'round', 'round', 'pill', 'confetti', 0.08, 0.005, 0.15, 'cartoon', 16, 'bouncy', 0.3, 900],
  ['e1s32', '果冻翻格', 'kawaii', ['#CFB3F8', '#F6EEFF', '#392150', '#5A3A78', '#D84087', '#FFAC6C'], 'round', 'round', 'thick', 'dots', 0.07, 0.006, 0.2, 'cartoon', 32, 'bouncy', 0.25, 900],
  ['e1s33', '幕后推场', 'live', ['#10111A', '#1B1D2B', '#FFF6EB', '#D7D6DA', '#C9FC65', '#7AB8FF'], 'sans', 'sans', 'sharp', 'noise', 0.02, 0, 0, 'color', 40, 'snappy', 0.6, 900],
  // ── 人像排版：网格 / 数据 ──
  ['e2s6', '体育战报', 'grid', ['#0F5132', '#16653F', '#F3EBD3', '#D3DFCF', '#F2C14E', '#E4572E'], 'sans', 'sans', 'cut', 'board', 0.01, 0.003, 0, 'color', 6, 'mechanic', 0.5, 900],
  ['e2s7', '瑞士网格', 'grid', ['#F7F7F5', '#FFFFFF', '#171717', '#585857', '#CE170E', '#171717'], 'sans', 'sans', 'sharp', 'grid', 0.008, 0, 0, 'color', 22, 'mechanic', 0.15, 900],
  ['e2s8', '包豪斯色块', 'grid', ['#F2EDE4', '#FFFFFF', '#171A23', '#454A58', '#AD2034', '#F7C94F'], 'sans', 'sans', 'sharp', 'shapes', 0, 0.004, 0, 'color', 34, 'mechanic', 0.2, 900],
  ['e2s9', '行情报价板', 'grid', ['#121212', '#1C1C1C', '#F3ECDF', '#BEB6AA', '#FFB000', '#3FBF7F'], 'mono', 'sans', 'sharp', 'grid', 0.01, 0.0015, 0, 'risograph', 36, 'mechanic', 0.5, 800],
  ['e2s10', '先看结果', 'grid', ['#1D1925', '#2A2433', '#F9F3FB', '#CFBDD6', '#FFB4D6', '#9BE3D0'], 'sans', 'sans', 'soft', 'noise', 0.04, 0, 0, 'cartoon', 40, 'snappy', 0.6, 900],
  ['e2s13', '机制看板', 'grid', ['#E6EAF1', '#F7F9FC', '#192A47', '#425777', '#235CC1', '#F08A24'], 'mono', 'sans', 'cut', 'grid', 0.012, 0.0016, 0, 'foldout', 42, 'mechanic', 0.3, 800],
  // ── 人像排版：SaaS ──
  ['e2s11', 'SaaS 暗场发布', 'saas', ['#080B19', '#121834', '#EFF2FF', '#B8C3E1', '#A98CFF', '#5ED6FF'], 'sans', 'sans', 'glass', 'aurora', 0.035, 0.001, 0, 'color', 8, 'smooth', 0.6, 800],
  ['e2s12', 'SaaS 白板演示', 'saas', ['#F4F7FD', '#FFFFFF', '#13234B', '#4A5875', '#2957D5', '#00A88F'], 'sans', 'sans', 'soft', 'dots', 0.03, 0.001, 0, 'foldout', 14, 'snappy', 0.3, 800],
  ['e2s14', 'SaaS 字符解码', 'saas', ['#101418', '#182027', '#F3FAF6', '#9ABAB0', '#72F0B4', '#42AFFF'], 'mono', 'mono', 'glass', 'grid', 0.02, 0.001, 0, 'risograph', 18, 'mechanic', 0.5, 800],
  ['e2s15', 'SaaS 翻牌字场', 'saas', ['#FAF4ED', '#FFFFFF', '#29223A', '#6E5879', '#6D3DD3', '#E0763C'], 'sans', 'sans', 'soft', 'plain', 0.03, 0, 0, 'color', 44, 'snappy', 0.35, 900],
  ['e2s16', 'SaaS 光路汇聚', 'saas', ['#141019', '#1E1826', '#FFF2E8', '#D2AA99', '#FFA15A', '#F44980'], 'sans', 'sans', 'glass', 'aurora', 0.03, 0.001, 0, 'color', 12, 'smooth', 0.55, 800],
  ['e2s17', 'SaaS 渐层显影', 'saas', ['#180F26', '#241736', '#FFF3FA', '#CEB9E1', '#F089EE', '#AF8AFF'], 'sans', 'serif', 'glass', 'aurora', 0.045, 0, 0, 'watercolor', 12, 'calm', 0.5, 700],
  ['e2s18', 'SaaS 斜带换句', 'saas', ['#211012', '#311A1D', '#FFF2DD', '#F1C1A0', '#FFAF62', '#FD6548'], 'sans', 'sans', 'cut', 'stripe', 0.015, 0, 0, 'risograph', 30, 'snappy', 0.5, 900],
  // ── 人像排版：参考片 ──
  ['e2s19', '观点与证据', 'ref', ['#EAE4DA', '#F7F3EC', '#201F23', '#53545B', '#8A431B', '#3D6B7D'], 'sans', 'serif', 'soft', 'paper', 0.02, 0, 0, 'sketch', 40, 'smooth', 0.35, 800],
  ['e2s20', '重音推切', 'ref', ['#261919', '#341F1F', '#FFFFFF', '#EFD8C7', '#FFCA57', '#FF7A59'], 'sans', 'sans', 'sharp', 'noise', 0.015, 0, 0, 'comic', 30, 'snappy', 0.5, 900],
  ['e2s21', '编号章节', 'ref', ['#F5EFDA', '#FFFAEC', '#27433A', '#4B5B45', '#487132', '#C27A2C'], 'serif', 'serif', 'double', 'paper', 0.02, 0.0014, 0.05, 'woodland', 36, 'calm', 0.3, 700],
  ['e2s22', '作品墙快切', 'ref', ['#F2EBE8', '#FFFFFF', '#241D2F', '#655267', '#AC3264', '#3C7DA8'], 'sans', 'sans', 'polaroid', 'plain', 0.01, 0, 0, 'foldout', 44, 'snappy', 0.55, 900],
  ['e2s23', '界面故事板', 'ref', ['#EBE4FA', '#FFFFFF', '#232034', '#514566', '#634ABC', '#E07A5F'], 'sans', 'sans', 'soft', 'dots', 0.03, 0.001, 0, 'color', 46, 'smooth', 0.35, 800],
  // ── 三维动效：角色主播 ──
  ['e7s19', '蓝帽纸绘主播', 'host', ['#F3EBDD', '#FFF9EE', '#2C3550', '#56607A', '#2F5FA8', '#E39B4B'], 'round', 'round', 'soft', 'wash', 0.04, 0, 0.4, 'watercolor', 20, 'bouncy', 0.3, 800]
]

export const KIT_THEMES: readonly KitTheme[] = ROWS.map(([key, name, family, c, font, title, frame, texture, radius, stroke, hand, marks, markOffset, motion, shadow, weight]) => ({
  key, name, family, paper: c[0], card: c[1], ink: c[2], ink2: c[3], accent: c[4], accent2: c[5],
  font, title, num: family === 'saas' || family === 'grid' ? 'mono' : title, weight: weight ?? 800,
  radius, stroke, frame, texture, hand, marks, markOffset, dark: lum(c[0]) < 0.4, motion, shadow
}))

const BY_KEY = new Map(KIT_THEMES.map((t) => [t.key, t]))
export function kitTheme(key: string): KitTheme {
  return BY_KEY.get(key) ?? (KIT_THEMES[0] as KitTheme)
}

function lum(hex: string): number {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex)
  if (!m) return 1
  const n = parseInt(m[1] as string, 16)
  return (0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255
}
