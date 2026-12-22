/**
 * 运动口播的「样式」和「模板」。纯数据，不碰画布：画法（splitMotionTalk.ts / motionTalkDeco.ts）、对话工具、自检共用。
 *
 * - 样式（look）= 一整套视觉：配色、字体、背景装饰（波点 / 方格 / 云朵 / 霓虹网格 / 胶片颗粒…）、主画面窗口的边框和投影、
 *   文字底板（卡片 / 玻璃 / 便签 / 对话气泡…）、关键词胶囊、强调字（马克笔 / 下划线 / 发光 / 色块 / 波浪线）、字幕、
 *   画面整体的滤镜和叠层（宽银幕黑边、暗角、颗粒、扫描线、黑白 / 暖调 / 青橙色调）。
 * - 模板（template）= 一个题材的现成搭配：用哪个样式 + 优先轮哪些版式 + 主画面移动节奏 / 内容进场方式 + 演示内容。
 *
 * 样式 / 模板的 key 会存进工程（效果条参数），只能往后加，不要改名。
 */

/** 配色。card 是文字底板的底色，cardInk 是底板上的字色（底板和底不一样深浅时要单独给） */
export type MtTheme = {
  name: string
  bg: string
  bg2: string
  card: string
  cardInk?: string
  ink: string
  muted: string
  line: string
  accent: string
  /** 马克笔底、编号方块底 */
  soft: string
  /** 胶囊 / 清单行的底 */
  box: string
  /** 主画面后面的底色（没有画面时） */
  hostBack: string
  /** 叠在画面上的强调色（压暗 / 虚化的底上要更亮） */
  hot: string
  dark: boolean
  onAccent?: string
  /** 第二强调色（装饰、贴纸投影、双色元素） */
  alt?: string
}

export type MtDeco =
  | 'none'
  | 'dots'
  | 'grid'
  | 'confetti'
  | 'bokeh'
  | 'halftone'
  | 'grain'
  | 'paper'
  | 'waves'
  | 'memphis'
  | 'neongrid'
  | 'blobs'
  | 'clouds'
  | 'rules'
  | 'stars'
  | 'meander'
  | 'scan'
  | 'ink'
/** 主画面窗口的边框：solid 实线 / thin 细线 / double 双线 / dashed 虚线 / glow 霓虹 / sticker 贴纸白边 / comic 漫画粗黑边 / polaroid 拍立得 / brackets 取景框角 / none */
export type MtFrame = 'solid' | 'thin' | 'double' | 'dashed' | 'glow' | 'sticker' | 'comic' | 'polaroid' | 'brackets' | 'none'
/** 浮窗投影：soft 柔和 / hard 实色错位 / glow 外发光 / none */
export type MtShadow = 'soft' | 'hard' | 'glow' | 'none'
/** 文字底板：card 卡片 / glass 毛玻璃 / note 便签 + 胶带 / bubble 对话气泡 / outline 描边框 / tag 直角标签条 / plain 不垫底（叠在画面上时改成压暗渐变） */
export type MtPanel = 'card' | 'glass' | 'note' | 'bubble' | 'outline' | 'tag' | 'plain'
/** 关键词胶囊：pill 胶囊 / outline 描边 / sticker 贴纸 / tag 直角标签 */
export type MtChip = 'pill' | 'outline' | 'sticker' | 'tag'
/** 强调字：marker 马克笔底 / underline 下划线 / glow 发光 / box 色块反白 / wavy 波浪线 */
export type MtHl = 'marker' | 'underline' | 'glow' | 'box' | 'wavy'
/** 字幕：box 半透明底条 / stroke 白字黑描边 / plain 主题色字 / band 强调色横条 / pill 强调色胶囊 */
export type MtSub = 'box' | 'stroke' | 'plain' | 'band' | 'pill'
/** 整体叠层 */
export type MtOverlay = 'letterbox' | 'vignette' | 'grain' | 'scan'
/** 画面色调（主画面和素材都套）：mono 黑白 / warm 暖调胶片 / teal 青橙 / soft 柔光 */
export type MtTone = 'none' | 'mono' | 'warm' | 'teal' | 'soft'

export type MtLook = {
  id: string
  name: string
  group: string
  /** 一句话：什么感觉、适合什么 */
  note: string
  th: MtTheme
  font: string
  /** 重点词大字的字体（不写 = font） */
  wordFont?: string
  deco: MtDeco
  frame: MtFrame
  shadow: MtShadow
  panel: MtPanel
  chip: MtChip
  hl: MtHl
  sub: MtSub
  /** 圆角倍数（乘在效果条的「圆角大小」上） */
  round: number
  overlay?: readonly MtOverlay[]
  tone?: MtTone
}

const T = (t: Omit<MtTheme, 'dark'> & { dark?: boolean }): MtTheme => ({ dark: false, ...t })

export const MT_LOOKS: readonly MtLook[] = [
  // ── 可爱 ──
  {
    id: 'candy', name: '糖果甜心', group: '可爱', note: '粉桃色底 + 飘落的小星星爱心，贴纸白边窗口、对话气泡、波浪线强调。好物种草、少女心、日常分享',
    th: T({ name: '糖果甜心', bg: '#ffe3ec', bg2: '#ffd0de', card: '#fff7fa', ink: '#5b2238', muted: '#a0657c', line: '#f5bfd0', accent: '#ff4f8b', soft: 'rgba(255,79,139,0.22)', box: '#fff0f5', hostBack: '#ffc4d6', hot: '#ff86b0', onAccent: '#ffffff', alt: '#ffb547' }),
    font: 'kuaile', deco: 'confetti', frame: 'sticker', shadow: 'hard', panel: 'bubble', chip: 'sticker', hl: 'wavy', sub: 'pill', round: 1.8
  },
  {
    id: 'bubble', name: '奶泡云朵', group: '可爱', note: '蓝紫奶油渐变 + 慢慢飘的云朵，大圆角、圆体字。育儿亲子、温柔分享、治愈系',
    th: T({ name: '奶泡云朵', bg: '#e7f0ff', bg2: '#f6e9ff', card: '#ffffff', ink: '#33366b', muted: '#7b7fae', line: '#d5dcf5', accent: '#6c6cff', soft: 'rgba(108,108,255,0.2)', box: '#f3f5ff', hostBack: '#d6defa', hot: '#a9a9ff', onAccent: '#ffffff', alt: '#ff9ecb' }),
    font: 'round', deco: 'clouds', frame: 'solid', shadow: 'soft', panel: 'card', chip: 'pill', hl: 'marker', sub: 'pill', round: 2.2
  },
  {
    id: 'kawaii', name: '元气手账', group: '可爱', note: '米黄方格纸 + 便签胶带 + 虚线窗口、手写感字体。萌宠、学习打卡、手账风',
    th: T({ name: '元气手账', bg: '#fff8ec', bg2: '#fff1d9', card: '#fffdf7', ink: '#3d2f28', muted: '#8d7a6c', line: '#efdcc2', accent: '#ff7a3d', soft: 'rgba(255,200,60,0.5)', box: '#fffaf0', hostBack: '#f2e2c8', hot: '#ffb27a', onAccent: '#ffffff', alt: '#4cb8ff' }),
    font: 'marker', deco: 'grid', frame: 'dashed', shadow: 'soft', panel: 'note', chip: 'tag', hl: 'marker', sub: 'box', round: 1.2
  },
  {
    id: 'pastel-dots', name: '马卡龙波点', group: '可爱', note: '马卡龙色波点慢慢飘 + 圆滚滚的胶囊和气泡，轻快活泼。儿童、宠物、甜品、手作',
    th: T({ name: '马卡龙波点', bg: '#fdf3ff', bg2: '#eef7ff', card: '#ffffff', ink: '#43305a', muted: '#8a7aa0', line: '#ead8f5', accent: '#9b5cff', soft: 'rgba(255,190,90,0.45)', box: '#ffffff', hostBack: '#e7d9f7', hot: '#c39bff', onAccent: '#ffffff', alt: '#4cd3b0' }),
    font: 'kuaile', deco: 'dots', frame: 'sticker', shadow: 'hard', panel: 'bubble', chip: 'pill', hl: 'wavy', sub: 'pill', round: 2
  },
  // ── 清新 ──
  {
    id: 'mint', name: '薄荷清风', group: '清新', note: '薄荷绿白渐变 + 缓缓流动的波纹，毛玻璃底板、下划线强调。知识科普、健康、学习',
    th: T({ name: '薄荷清风', bg: '#e9f8f1', bg2: '#d5f0e5', card: 'rgba(255,255,255,0.72)', cardInk: '#1d3a32', ink: '#1d3a32', muted: '#5f8278', line: '#c2e6d8', accent: '#13a677', soft: 'rgba(19,166,119,0.18)', box: '#f4fcf8', hostBack: '#c9eadc', hot: '#5fe0b0', onAccent: '#ffffff', alt: '#7cc6ff' }),
    font: 'sans', deco: 'waves', frame: 'solid', shadow: 'soft', panel: 'glass', chip: 'outline', hl: 'underline', sub: 'box', round: 1.5
  },
  {
    id: 'sunny', name: '夏日柠檬', group: '清新', note: '柠檬黄 + 暖色光斑，荧光笔强调、胶囊字幕。美食探店、夏日 vlog、活力种草',
    th: T({ name: '夏日柠檬', bg: '#fffbe3', bg2: '#fff0b3', card: '#ffffff', ink: '#3b3215', muted: '#8a7a3c', line: '#f3e08a', accent: '#ff9500', soft: 'rgba(255,214,10,0.6)', box: '#fffdf2', hostBack: '#f7e59a', hot: '#ffc23d', onAccent: '#ffffff', alt: '#34c759' }),
    font: 'douyin', deco: 'bokeh', frame: 'solid', shadow: 'soft', panel: 'card', chip: 'pill', hl: 'marker', sub: 'pill', round: 1.4
  },
  {
    id: 'morning', name: '莫兰迪晨光', group: '清新', note: '灰粉驼的莫兰迪色 + 纸纹，双线窗口、宋体。美妆护肤、穿搭、生活方式',
    th: T({ name: '莫兰迪晨光', bg: '#efe8e1', bg2: '#e2d9cf', card: '#f9f5f0', ink: '#4a3f37', muted: '#8f8073', line: '#d8cdc0', accent: '#a67c64', soft: 'rgba(166,124,100,0.22)', box: '#f6f0e9', hostBack: '#d9cdbf', hot: '#e4b89c', onAccent: '#ffffff', alt: '#8fa39a' }),
    font: 'serif', deco: 'paper', frame: 'double', shadow: 'soft', panel: 'card', chip: 'outline', hl: 'underline', sub: 'plain', round: 0.8, tone: 'soft'
  },
  // ── 商务 ──
  {
    id: 'executive', name: '商务藏青', group: '商务', note: '深藏青 + 细横线，直角标签底板、蓝色横条字幕。职场干货、管理、行业分析',
    th: T({ name: '商务藏青', bg: '#0e1a30', bg2: '#16274a', card: '#1b2d52', ink: '#f1f5fb', muted: '#9aaac4', line: '#2c4170', accent: '#4c8dff', soft: 'rgba(76,141,255,0.24)', box: '#1e3259', hostBack: '#20345c', hot: '#7fb0ff', dark: true, onAccent: '#ffffff', alt: '#ffffff' }),
    font: 'sans', deco: 'rules', frame: 'thin', shadow: 'soft', panel: 'tag', chip: 'tag', hl: 'underline', sub: 'band', round: 0.35
  },
  {
    id: 'consult', name: '咨询白金', group: '商务', note: '浅灰白底 + 淡方格，双线窗口、色块强调、蓝色横条字幕。新闻资讯、咨询报告、知识付费',
    th: T({ name: '咨询白金', bg: '#f6f7f9', bg2: '#e8ebf0', card: '#ffffff', ink: '#1a2333', muted: '#667085', line: '#d6dbe3', accent: '#1f4fd1', soft: 'rgba(31,79,209,0.14)', box: '#ffffff', hostBack: '#dfe3ea', hot: '#6f95ff', onAccent: '#ffffff', alt: '#c8a24a' }),
    font: 'sans', deco: 'grid', frame: 'double', shadow: 'soft', panel: 'outline', chip: 'tag', hl: 'box', sub: 'band', round: 0.3
  },
  {
    id: 'finance', name: '财经终端', group: '商务', note: '墨绿行情终端 + 扫描线，取景框角、绿涨红跌。财经快讯、股市、数据解读',
    th: T({ name: '财经终端', bg: '#08130f', bg2: '#0d1f19', card: '#102a21', ink: '#e6fff3', muted: '#86b8a3', line: '#1d3f33', accent: '#18d48a', soft: 'rgba(24,212,138,0.22)', box: '#12302a', hostBack: '#14342a', hot: '#37f0a6', dark: true, onAccent: '#06120d', alt: '#ff4d5e' }),
    font: 'sans', deco: 'grid', frame: 'brackets', shadow: 'glow', panel: 'tag', chip: 'outline', hl: 'box', sub: 'box', round: 0.2, overlay: ['scan']
  },
  {
    id: 'minimal', name: '极简留白', group: '商务', note: '大面积留白、黑字、无边框无装饰，只靠排版和下划线。课程讲解、产品发布、观点输出',
    th: T({ name: '极简留白', bg: '#fafafa', bg2: '#f0f0f0', card: '#ffffff', ink: '#111111', muted: '#777777', line: '#e2e2e2', accent: '#111111', soft: 'rgba(0,0,0,0.08)', box: '#ffffff', hostBack: '#e8e8e8', hot: '#ffffff', onAccent: '#ffffff', alt: '#ff3b30' }),
    font: 'sans', deco: 'none', frame: 'none', shadow: 'soft', panel: 'plain', chip: 'outline', hl: 'underline', sub: 'plain', round: 0.6
  },
  // ── 电影 ──
  {
    id: 'cinema', name: '电影宽银幕', group: '电影', note: '近黑底 + 胶片颗粒 + 宽银幕黑边 + 暗角，金色细线、宋体。电影解说、纪录片、故事',
    th: T({ name: '电影宽银幕', bg: '#09090b', bg2: '#15151a', card: '#17171c', ink: '#f3eee5', muted: '#a39d92', line: '#2c2c33', accent: '#e7c27d', soft: 'rgba(231,194,125,0.22)', box: '#1c1c22', hostBack: '#1d1d22', hot: '#f2d394', dark: true, onAccent: '#141414', alt: '#ffffff' }),
    font: 'serif', deco: 'grain', frame: 'thin', shadow: 'soft', panel: 'plain', chip: 'outline', hl: 'underline', sub: 'stroke', round: 0, overlay: ['letterbox', 'vignette', 'grain']
  },
  {
    id: 'noir', name: '黑白默片', group: '电影', note: '整个画面黑白 + 高反差 + 颗粒暗角，反白色块强调。情感语录、人物故事、怀念',
    th: T({ name: '黑白默片', bg: '#0d0d0d', bg2: '#1b1b1b', card: '#1e1e1e', ink: '#f4f4f4', muted: '#a8a8a8', line: '#333333', accent: '#ffffff', soft: 'rgba(255,255,255,0.18)', box: '#202020', hostBack: '#222222', hot: '#ffffff', dark: true, onAccent: '#0d0d0d', alt: '#bdbdbd' }),
    font: 'serif', deco: 'grain', frame: 'thin', shadow: 'soft', panel: 'plain', chip: 'outline', hl: 'box', sub: 'plain', round: 0, overlay: ['vignette', 'grain'], tone: 'mono'
  },
  {
    id: 'tealorange', name: '青橙大片', group: '电影', note: '青橙电影色调 + 暖色光斑 + 宽银幕黑边，发光强调。旅行 vlog、城市、户外',
    th: T({ name: '青橙大片', bg: '#0b2328', bg2: '#113439', card: 'rgba(16,52,58,0.72)', ink: '#f5eee6', muted: '#9fbcbc', line: '#1f4c52', accent: '#ff8a3d', soft: 'rgba(255,138,61,0.26)', box: 'rgba(20,63,69,0.8)', hostBack: '#164249', hot: '#ffa562', dark: true, onAccent: '#1a0f08', alt: '#3fd0d4' }),
    font: 'douyin', deco: 'bokeh', frame: 'thin', shadow: 'soft', panel: 'glass', chip: 'outline', hl: 'glow', sub: 'stroke', round: 0.4, overlay: ['letterbox', 'vignette'], tone: 'teal'
  },
  // ── 潮流 ──
  {
    id: 'neon', name: '赛博霓虹', group: '潮流', note: '深紫底 + 流动的霓虹透视网格，霓虹发光边框和字。游戏电竞、科技、夜生活',
    th: T({ name: '赛博霓虹', bg: '#0b0420', bg2: '#1b0b3d', card: 'rgba(26,15,58,0.78)', ink: '#f6f0ff', muted: '#b4a6d9', line: '#3a2670', accent: '#ff2bd6', soft: 'rgba(255,43,214,0.24)', box: 'rgba(34,18,74,0.85)', hostBack: '#24144e', hot: '#ff6be4', dark: true, onAccent: '#12052a', alt: '#22f2ff' }),
    font: 'douyin', deco: 'neongrid', frame: 'glow', shadow: 'glow', panel: 'glass', chip: 'outline', hl: 'glow', sub: 'stroke', round: 0.8
  },
  {
    id: 'memphis', name: '孟菲斯波普', group: '潮流', note: '奶黄底 + 跳动的三角波浪圆点几何块，粗黑边 + 错位实色投影。健身、潮流、年轻品牌',
    th: T({ name: '孟菲斯波普', bg: '#fff6d8', bg2: '#ffefc0', card: '#ffffff', ink: '#161616', muted: '#555555', line: '#161616', accent: '#ff4f79', soft: 'rgba(255,214,0,0.7)', box: '#ffffff', hostBack: '#ffe39a', hot: '#ff7d9a', onAccent: '#ffffff', alt: '#2ec4ff' }),
    font: 'douyin', deco: 'memphis', frame: 'comic', shadow: 'hard', panel: 'outline', chip: 'sticker', hl: 'box', sub: 'pill', round: 0.9
  },
  {
    id: 'comic', name: '漫画网点', group: '潮流', note: '漫画网点底 + 粗黑分格线 + 对话气泡，荧光黄强调。搞笑段子、吐槽、剧情',
    th: T({ name: '漫画网点', bg: '#fffdf2', bg2: '#fff4cf', card: '#ffffff', ink: '#111111', muted: '#4a4a4a', line: '#111111', accent: '#ff3b30', soft: 'rgba(255,230,0,0.9)', box: '#ffffff', hostBack: '#ffe680', hot: '#ff6a5f', onAccent: '#ffffff', alt: '#1e6bff' }),
    font: 'kuaile', deco: 'halftone', frame: 'comic', shadow: 'hard', panel: 'bubble', chip: 'sticker', hl: 'marker', sub: 'box', round: 0.25
  },
  // ── 复古 ──
  {
    id: 'vintage', name: '复古胶片', group: '复古', note: '暖褐底 + 颗粒暗角 + 暖调滤镜，拍立得窗口、牛皮纸便签。怀旧回忆、老物件、家乡',
    th: T({ name: '复古胶片', bg: '#2b2019', bg2: '#3b2b20', card: '#f1e4cc', cardInk: '#3a2a1e', ink: '#f3e6cf', muted: '#c5ad8c', line: '#5a4432', accent: '#e8a24a', soft: 'rgba(232,162,74,0.28)', box: '#3e2e22', hostBack: '#4a3828', hot: '#f2b866', dark: true, onAccent: '#2b2019', alt: '#c95f3f' }),
    font: 'serif', deco: 'grain', frame: 'polaroid', shadow: 'soft', panel: 'note', chip: 'tag', hl: 'underline', sub: 'plain', round: 0.2, overlay: ['vignette', 'grain'], tone: 'warm'
  },
  {
    id: 'vhs', name: '八零录像带', group: '复古', note: '深蓝紫 + 滚动扫描线 + 取景框角，黄色发光字。深夜电台、复古游戏、回忆杀',
    th: T({ name: '八零录像带', bg: '#120f2a', bg2: '#1d1840', card: '#221c4a', ink: '#ffffff', muted: '#b9b2e0', line: '#3b3373', accent: '#ffd400', soft: 'rgba(255,212,0,0.26)', box: '#262052', hostBack: '#2a2358', hot: '#ffe24d', dark: true, onAccent: '#120f2a', alt: '#ff3d81' }),
    font: 'douyin', deco: 'scan', frame: 'brackets', shadow: 'glow', panel: 'tag', chip: 'outline', hl: 'glow', sub: 'stroke', round: 0, overlay: ['scan', 'vignette']
  },
  // ── 国风 ──
  {
    id: 'guochao', name: '国潮红金', group: '国风', note: '中国红 + 金色回纹边 + 祥云圆纹，金色双线窗口、毛笔字重点词。国风文化、节日、非遗',
    th: T({ name: '国潮红金', bg: '#7d0f15', bg2: '#a3161e', card: 'rgba(110,10,16,0.82)', ink: '#fff3dc', muted: '#f0c9a0', line: '#c94a3a', accent: '#f7c95c', soft: 'rgba(247,201,92,0.3)', box: 'rgba(150,22,28,0.9)', hostBack: '#6a0c11', hot: '#ffd877', dark: true, onAccent: '#6a0c11', alt: '#1c1c1c' }),
    font: 'serif', wordFont: 'longcang', deco: 'meander', frame: 'double', shadow: 'soft', panel: 'tag', chip: 'tag', hl: 'box', sub: 'plain', round: 0.3
  },
  {
    id: 'inkwash', name: '水墨雅致', group: '国风', note: '宣纸底 + 晕开的淡墨、朱砂红强调、毛笔字重点词。读书分享、诗词、文化随笔',
    th: T({ name: '水墨雅致', bg: '#f4f0e6', bg2: '#e7e0d0', card: '#fbf8f1', ink: '#24211d', muted: '#7a7166', line: '#d5ccbb', accent: '#b3362b', soft: 'rgba(179,54,43,0.16)', box: '#faf6ee', hostBack: '#ddd5c5', hot: '#d4574a', onAccent: '#ffffff', alt: '#5b6b62' }),
    font: 'serif', wordFont: 'longcang', deco: 'ink', frame: 'thin', shadow: 'soft', panel: 'plain', chip: 'outline', hl: 'underline', sub: 'plain', round: 0.3
  },
  // ── 质感 ──
  {
    id: 'glass', name: '玻璃拟态', group: '质感', note: '蓝紫青的流体光斑缓缓流动 + 毛玻璃底板，大圆角。科技测评、App 介绍、新品',
    th: T({ name: '玻璃拟态', bg: '#1a1f5c', bg2: '#3b1d6e', card: 'rgba(255,255,255,0.14)', ink: '#ffffff', muted: 'rgba(255,255,255,0.75)', line: 'rgba(255,255,255,0.3)', accent: '#ffd166', soft: 'rgba(255,209,102,0.3)', box: 'rgba(255,255,255,0.16)', hostBack: '#2a2f6e', hot: '#ffe08a', dark: true, onAccent: '#1a1f5c', alt: '#3be8d6' }),
    font: 'sans', deco: 'blobs', frame: 'solid', shadow: 'soft', panel: 'glass', chip: 'pill', hl: 'marker', sub: 'box', round: 1.6
  },
  {
    id: 'luxury', name: '黑金奢华', group: '质感', note: '纯黑 + 金色细线 + 暗角，金色双线窗口、描边底板、宋体。高端品牌、珠宝腕表、财富',
    th: T({ name: '黑金奢华', bg: '#0b0b0c', bg2: '#17161a', card: '#141317', ink: '#f5efe2', muted: '#a89f8d', line: '#3a3428', accent: '#d4af37', soft: 'rgba(212,175,55,0.2)', box: '#18171b', hostBack: '#1c1b1f', hot: '#e8c868', dark: true, onAccent: '#0b0b0c', alt: '#8c7a4b' }),
    font: 'serif', deco: 'rules', frame: 'double', shadow: 'soft', panel: 'outline', chip: 'outline', hl: 'underline', sub: 'plain', round: 0, overlay: ['vignette']
  },
  {
    id: 'starry', name: '星夜梦境', group: '质感', note: '午夜蓝 + 一闪一闪的星星，柔光滤镜、发光强调。睡前故事、星座、治愈语录',
    th: T({ name: '星夜梦境', bg: '#0b1030', bg2: '#1a1446', card: 'rgba(22,26,70,0.78)', ink: '#f2f0ff', muted: '#a9a6d6', line: '#2e2f6b', accent: '#ffd98a', soft: 'rgba(255,217,138,0.24)', box: 'rgba(30,34,86,0.85)', hostBack: '#1c2058', hot: '#ffe7ac', dark: true, onAccent: '#0b1030', alt: '#b59bff' }),
    font: 'round', deco: 'stars', frame: 'glow', shadow: 'glow', panel: 'glass', chip: 'pill', hl: 'glow', sub: 'box', round: 1.4, tone: 'soft'
  }
]

const LOOK_BY_ID = new Map(MT_LOOKS.map((l) => [l.id, l]))
export const motionLook = (id: string | undefined): MtLook | undefined => (id ? LOOK_BY_ID.get(id) : undefined)
export const MT_LOOK_GROUPS: readonly string[] = [...new Set(MT_LOOKS.map((l) => l.group))]

// ── 模板 ─────────────────────────────────────────────────────────────

/** 演示内容（没有方案时轮播；自检 / 样片也用它）：一段 = 一个状态，media 用演示素材 */
export type MtDemoState = { k: 'host' | 'word' | 'sentence' | 'keywords' | 'list' | 'media' | 'mg'; tx?: string; w?: string[]; mg?: 'steps' | 'counter' | 'bars' | 'checklist' | 'compare' | 'quote'; n?: string; media?: boolean }

export type MtTemplate = {
  id: string
  name: string
  /** 用在什么题材 */
  scene: string
  look: string
  /** 优先轮的版式（自动挑时先从这里挑，放不下这种内容才用别的） */
  layouts: readonly string[]
  ease: 'smooth' | 'spring' | 'snap'
  reveal: 'wipe' | 'slide' | 'zoom' | 'fade'
  /** 换版式的过渡时长（秒） */
  trans: number
  bg?: 'theme' | 'blur' | 'dim'
  demo: readonly MtDemoState[]
}

export const MT_TEMPLATES: readonly MtTemplate[] = [
  {
    id: 'knowledge', name: '知识科普', scene: '科普、冷知识、学习方法', look: 'mint', ease: 'smooth', reveal: 'wipe', trans: 0.55,
    layouts: ['bottom-half', 'circle-top', 'mid-media-top', 'pip-circle-br', 'left-card', 'mix-l-br', 'top-card', 'mid-sandwich', 'mix-lr-seam', 'left-half'],
    demo: [{ k: 'sentence', tx: '天空为什么是**蓝色**的？' }, { k: 'media', media: true, tx: '阳光穿过大气层' }, { k: 'keywords', w: ['散射', '波长', '大气'] }, { k: 'mg', mg: 'counter', n: '99%', tx: '的人都答错了' }]
  },
  {
    id: 'goods', name: '好物种草', scene: '好物推荐、开箱、平价替代', look: 'candy', ease: 'spring', reveal: 'zoom', trans: 0.5,
    layouts: ['pip-circle-br', 'mix-twin-circles', 'circle-bottom', 'mix-l-bl', 'pip-circle-tl', 'bottom-card', 'mix-card-text-circle', 'circle-left'],
    demo: [{ k: 'word', tx: '闭眼入' }, { k: 'media', media: true, tx: '这支唇釉**绝了**' }, { k: 'mg', mg: 'counter', n: '39元', tx: '学生党也买得起' }, { k: 'keywords', w: ['显白', '不拔干', '持久'] }]
  },
  {
    id: 'finance', name: '财经快讯', scene: '财经新闻、股市复盘、数据解读', look: 'finance', ease: 'snap', reveal: 'wipe', trans: 0.4,
    layouts: ['top-half', 'mix-top-host-split', 'pip-rect-br', 'mid-band', 'right-narrow', 'mix-host-full-media-win', 'left-narrow', 'mix-quad'],
    demo: [{ k: 'sentence', tx: '今天大盘**收涨**' }, { k: 'mg', mg: 'bars', n: '32,48,61,77', w: ['一季度', '二季度', '三季度', '四季度'] }, { k: 'mg', mg: 'counter', n: '3.2%', tx: '同比增长' }, { k: 'media', media: true, tx: '行情走势' }]
  },
  {
    id: 'movie', name: '电影解说', scene: '影视解说、剧情复盘、人物故事', look: 'cinema', ease: 'smooth', reveal: 'fade', trans: 0.8,
    layouts: ['pip-rect-tl', 'mix-full-band-host', 'top-big', 'mix-host-full-scrim', 'pip-rect-br', 'mix-host-full-media-win', 'bottom-big', 'left-half'],
    demo: [{ k: 'media', media: true, tx: '那一夜，他没有回头' }, { k: 'word', tx: '宿命' }, { k: 'mg', mg: 'quote', tx: '有些人，注定只能**陪你一程**' }, { k: 'host' }]
  },
  {
    id: 'food', name: '美食探店', scene: '探店、做饭教程、测评', look: 'sunny', ease: 'spring', reveal: 'zoom', trans: 0.5,
    layouts: ['pip-circle-bl', 'mix-l-tl', 'mix-dual-window', 'circle-top', 'pip-circle-b', 'mix-center-circle', 'bottom-card'],
    demo: [{ k: 'media', media: true, tx: '人均**50**吃到撑' }, { k: 'mg', mg: 'steps', w: ['备料', '爆香', '收汁'] }, { k: 'word', tx: '绝绝子' }, { k: 'keywords', w: ['外酥', '里嫩', '多汁'] }]
  },
  {
    id: 'travel', name: '旅行 Vlog', scene: '旅行、城市漫游、户外', look: 'tealorange', ease: 'smooth', reveal: 'wipe', trans: 0.65,
    layouts: ['pip-circle-br', 'mix-full-side-capsule', 'mix-seam-circle', 'mix-full-band-host', 'pip-circle-tl', 'top-big', 'mix-lr-seam'],
    demo: [{ k: 'media', media: true, tx: '凌晨四点的**洱海**' }, { k: 'list', w: ['第一站：古城', '第二站：环湖', '第三站：苍山'] }, { k: 'word', tx: '出发' }, { k: 'media', media: true }]
  },
  {
    id: 'reading', name: '读书分享', scene: '读书、诗词、文化随笔', look: 'inkwash', ease: 'smooth', reveal: 'fade', trans: 0.85,
    layouts: ['arch-bottom', 'top-card', 'mid-sandwich', 'right-card', 'mix-host-full-scrim', 'circle-bottom', 'left-card'],
    demo: [{ k: 'mg', mg: 'quote', tx: '人生到处知何似，应似**飞鸿**踏雪泥' }, { k: 'word', tx: '心安' }, { k: 'sentence', tx: '读苏轼，读的是**豁达**', w: ['东坡', '黄州'] }, { k: 'host' }]
  },
  {
    id: 'career', name: '职场干货', scene: '职场、管理、个人成长', look: 'executive', ease: 'snap', reveal: 'slide', trans: 0.45,
    layouts: ['left-card', 'bottom-card', 'mix-bottom-host-split', 'right-narrow', 'top-card', 'mix-left-host-stack', 'pip-rect-br'],
    demo: [{ k: 'sentence', tx: '汇报工作，先说**结论**' }, { k: 'list', w: ['结论先行', '数据支撑', '给出方案'] }, { k: 'mg', mg: 'compare', w: ['我做了很多事', '我带来了什么结果'] }, { k: 'mg', mg: 'counter', n: '3倍', tx: '沟通效率' }]
  },
  {
    id: 'emotion', name: '情感语录', scene: '情感、语录、治愈独白', look: 'noir', ease: 'smooth', reveal: 'fade', trans: 1,
    layouts: ['mix-host-full-scrim', 'full', 'circle-bottom', 'top-card', 'arch-bottom', 'mix-host-full-media-win'],
    demo: [{ k: 'mg', mg: 'quote', tx: '成年人的崩溃，都是**静音**的' }, { k: 'word', tx: '释怀' }, { k: 'host' }, { k: 'sentence', tx: '后来我才明白，**放下**也是一种勇气' }]
  },
  {
    id: 'fitness', name: '健身打卡', scene: '健身、减脂、运动教程', look: 'memphis', ease: 'spring', reveal: 'slide', trans: 0.45,
    layouts: ['pip-circle-br', 'capsule-right', 'bottom-half', 'mix-quad', 'pip-rect-tl', 'right-card', 'circle-top'],
    demo: [{ k: 'word', tx: '燃脂' }, { k: 'mg', mg: 'checklist', w: ['开合跳 30 秒', '深蹲 20 个', '平板支撑 1 分钟'] }, { k: 'mg', mg: 'counter', n: '300卡', tx: '15 分钟消耗' }, { k: 'media', media: true, tx: '动作要领' }]
  },
  {
    id: 'beauty', name: '美妆护肤', scene: '美妆教程、护肤、穿搭', look: 'morning', ease: 'smooth', reveal: 'wipe', trans: 0.6,
    layouts: ['circle-top', 'mix-twin-circles', 'arch-bottom', 'mid-media-top', 'pip-circle-bl', 'mix-l-br', 'right-card'],
    demo: [{ k: 'sentence', tx: '黄皮也能**显白**的口红色号' }, { k: 'media', media: true, tx: '上嘴效果' }, { k: 'keywords', w: ['豆沙', '砖红', '奶茶'] }, { k: 'mg', mg: 'steps', w: ['打底', '上色', '晕染'] }]
  },
  {
    id: 'tech', name: '科技测评', scene: '数码测评、App 介绍、新品发布', look: 'glass', ease: 'snap', reveal: 'zoom', trans: 0.5,
    layouts: ['pip-rect-br', 'mix-host-full-media-win', 'mix-left-host-stack', 'circle-left', 'mid-media-top', 'mix-dual-window', 'top-half'],
    demo: [{ k: 'media', media: true, tx: '新机**真机**上手' }, { k: 'mg', mg: 'bars', n: '58,72,90', w: ['上代', '竞品', '本机'] }, { k: 'keywords', w: ['续航', '影像', '性能'] }, { k: 'mg', mg: 'counter', n: '4999元', tx: '起售价' }]
  },
  {
    id: 'news', name: '新闻资讯', scene: '时事、资讯快报、热点解读', look: 'consult', ease: 'snap', reveal: 'wipe', trans: 0.45,
    layouts: ['mix-top-host-split', 'top-big', 'pip-rect-tl', 'mid-band', 'left-narrow', 'mix-right-host-stack'],
    demo: [{ k: 'sentence', tx: '今日要闻：**三件事**' }, { k: 'list', w: ['新规下月施行', '暴雨橙色预警', '航班恢复'] }, { k: 'media', media: true, tx: '现场画面' }, { k: 'mg', mg: 'counter', n: '120万', tx: '人次受影响' }]
  },
  {
    id: 'course', name: '课程讲解', scene: '网课、教程、方法论', look: 'minimal', ease: 'smooth', reveal: 'slide', trans: 0.5,
    layouts: ['left-half', 'right-card', 'bottom-half', 'mid-sandwich', 'mix-quad', 'top-half', 'circle-right'],
    demo: [{ k: 'sentence', tx: '学会这个公式，**三分钟**搞定' }, { k: 'mg', mg: 'steps', w: ['审题', '列式', '验算'] }, { k: 'mg', mg: 'compare', w: ['死记硬背', '理解推导'] }, { k: 'word', tx: '举一反三' }]
  },
  {
    id: 'parenting', name: '育儿亲子', scene: '育儿、亲子、早教', look: 'bubble', ease: 'spring', reveal: 'zoom', trans: 0.55,
    layouts: ['circle-bottom', 'pip-circle-b', 'mix-center-circle', 'top-card', 'mix-twin-circles', 'bottom-card'],
    demo: [{ k: 'sentence', tx: '孩子哭闹时，先**共情**' }, { k: 'list', w: ['蹲下来平视', '说出他的感受', '再讲道理'] }, { k: 'word', tx: '陪伴' }, { k: 'media', media: true, tx: '亲子游戏' }]
  },
  {
    id: 'pets', name: '萌宠日常', scene: '宠物、萌宠、动物科普', look: 'kawaii', ease: 'spring', reveal: 'zoom', trans: 0.5,
    layouts: ['pip-circle-br', 'mix-twin-circles', 'circle-top', 'mix-seam-circle', 'pip-circle-tl', 'capsule-right'],
    demo: [{ k: 'media', media: true, tx: '主子今天又**拆家**了' }, { k: 'word', tx: '可爱暴击' }, { k: 'mg', mg: 'checklist', w: ['按时喂饭', '每天遛弯', '定期驱虫'] }, { k: 'keywords', w: ['粘人', '贪吃', '话痨'] }]
  },
  {
    id: 'game', name: '游戏电竞', scene: '游戏解说、电竞、攻略', look: 'neon', ease: 'snap', reveal: 'wipe', trans: 0.4,
    layouts: ['pip-rect-br', 'mix-full-band-host', 'left-narrow', 'mix-host-full-media-win', 'pip-circle-tl', 'mix-quad'],
    demo: [{ k: 'media', media: true, tx: '这波**五杀**你给几分' }, { k: 'word', tx: '超神' }, { k: 'mg', mg: 'bars', n: '45,62,88', w: ['前期', '中期', '后期'] }, { k: 'keywords', w: ['走位', '预判', '团战'] }]
  },
  {
    id: 'culture', name: '国风文化', scene: '传统文化、节日、非遗、历史', look: 'guochao', ease: 'smooth', reveal: 'fade', trans: 0.75,
    layouts: ['arch-bottom', 'circle-top', 'mid-sandwich', 'mix-center-circle', 'top-card', 'pip-circle-br'],
    demo: [{ k: 'word', tx: '中秋' }, { k: 'sentence', tx: '月饼为什么是**圆**的？', w: ['团圆', '思念'] }, { k: 'media', media: true, tx: '古法制作' }, { k: 'mg', mg: 'quote', tx: '但愿人长久，千里共**婵娟**' }]
  },
  {
    id: 'luxury', name: '高端品牌', scene: '奢侈品、珠宝腕表、高端服务', look: 'luxury', ease: 'smooth', reveal: 'fade', trans: 0.9,
    layouts: ['mix-full-band-host', 'top-big', 'arch-bottom', 'pip-rect-tl', 'mix-host-full-scrim', 'right-card'],
    demo: [{ k: 'media', media: true, tx: '百年工艺' }, { k: 'word', tx: '传承' }, { k: 'sentence', tx: '每一块表，都需要**365天**打磨' }, { k: 'keywords', w: ['手工', '限量', '定制'] }]
  },
  {
    id: 'comedy', name: '搞笑段子', scene: '搞笑、吐槽、剧情反转', look: 'comic', ease: 'spring', reveal: 'zoom', trans: 0.4,
    layouts: ['bottom-half', 'pip-circle-br', 'mix-quad', 'top-half', 'circle-left', 'mix-seam-circle', 'capsule-right'],
    demo: [{ k: 'word', tx: '离谱！' }, { k: 'sentence', tx: '我妈说我**再胖**就不让进门' }, { k: 'mg', mg: 'compare', w: ['以为的减肥', '实际的减肥'] }, { k: 'media', media: true, tx: '证据如下' }]
  },
  {
    id: 'nostalgia', name: '怀旧回忆', scene: '怀旧、老物件、家乡故事', look: 'vintage', ease: 'smooth', reveal: 'fade', trans: 0.85,
    layouts: ['pip-rect-tl', 'mix-l-br', 'top-card', 'pip-circle-bl', 'mix-host-full-scrim', 'circle-bottom'],
    demo: [{ k: 'media', media: true, tx: '1998 年的**小卖部**' }, { k: 'list', w: ['五毛钱的辣条', '一块钱的冰棍', '两块钱的卡带'] }, { k: 'word', tx: '童年' }, { k: 'mg', mg: 'quote', tx: '那时候的快乐，**很简单**' }]
  },
  {
    id: 'nightchat', name: '深夜电台', scene: '深夜聊天、睡前故事、星座', look: 'starry', ease: 'smooth', reveal: 'fade', trans: 0.9,
    layouts: ['circle-bottom', 'mix-host-full-scrim', 'pip-circle-b', 'left-card', 'top-card', 'arch-bottom'],
    demo: [{ k: 'sentence', tx: '睡不着的时候，**听我说**' }, { k: 'word', tx: '晚安' }, { k: 'mg', mg: 'quote', tx: '今天也辛苦了，**明天会更好**' }, { k: 'host' }]
  }
]

const TEMPLATE_BY_ID = new Map(MT_TEMPLATES.map((t) => [t.id, t]))
export const motionTemplate = (id: string | undefined): MtTemplate | undefined => (id ? TEMPLATE_BY_ID.get(id) : undefined)

export const MT_LOOK_OPTIONS: Array<[string, string]> = MT_LOOKS.map((l): [string, string] => [l.id, `${l.group}·${l.name}`])
export const MT_TEMPLATE_OPTIONS: Array<[string, string]> = MT_TEMPLATES.map((t): [string, string] => [t.id, `${t.name}（${t.scene}）`])
