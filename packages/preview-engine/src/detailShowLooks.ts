/**
 * 细节展示口播的题材模板（赛道）。纯数据，不碰画布：画法（splitDetailShow.ts）、对话工具、自检、技能预览共用。
 *
 * 一套模板 = 用哪一类编排（细节叠窗 / 全身展示）+ 视觉样式（运动口播的 24 种样式之一，可以单独覆盖配色和背景装饰）
 * + 优先轮的编排 + 演示内容（没有方案时轮播；自检 / 样片也用它）。
 * 主画面变成遮罩、素材也是遮罩时，空出来的地方铺的是这套模板的主题底（渐变 + 会动的装饰），不是黑底。
 *
 * 模板的 key 会存进工程（效果条参数），只能往后加，不要改名。
 */
import type { DsBoard, DsRole } from './detailShowLayout'
import type { MtDeco, MtTheme } from './motionTalkLooks'

export type DsDemoItem = { lb: string; sl?: DsRole; n?: string }

export type DsTemplate = {
  id: string
  name: string
  /** 用在什么题材 */
  scene: string
  board: DsBoard
  /** 运动口播的样式 id（motionTalkLooks.ts 的 MT_LOOKS） */
  look: string
  /** 覆盖样式的配色 / 背景装饰（农业、探店这种样式表里没有的） */
  th?: MtTheme
  deco?: MtDeco
  /** 优先轮的编排（自动挑时先从这里挑，放不下才用别的） */
  arrs: readonly string[]
  bg?: 'theme' | 'blur' | 'dim'
  demo: readonly DsDemoItem[]
}

const T = (t: Omit<MtTheme, 'dark'> & { dark?: boolean }): MtTheme => ({ dark: false, ...t })

const FIELD = T({ name: '田园绿', bg: '#eef5dd', bg2: '#d9eabd', card: '#fffdf4', ink: '#2f3b1d', muted: '#6f7d55', line: '#cfe0ac', accent: '#5b9a2a', soft: 'rgba(91,154,42,0.22)', box: '#f7fbe9', hostBack: '#d5e6b4', hot: '#9fd65a', onAccent: '#ffffff', alt: '#f2a63a' })
const STREET = T({ name: '街角暖橙', bg: '#fff1e2', bg2: '#ffdfc0', card: '#fffaf3', ink: '#3d2615', muted: '#8f6a4c', line: '#f2cfa8', accent: '#ff6a2b', soft: 'rgba(255,106,43,0.2)', box: '#fff6ec', hostBack: '#f5d3b0', hot: '#ff9a5c', onAccent: '#ffffff', alt: '#2bb3a3' })
const BLUSH = T({ name: '奶杏粉', bg: '#fbe9e4', bg2: '#f4d6cf', card: '#fffaf8', ink: '#4b2a2a', muted: '#9a7474', line: '#efcdc6', accent: '#e0607e', soft: 'rgba(224,96,126,0.2)', box: '#fff5f3', hostBack: '#efd2cb', hot: '#ff92ab', onAccent: '#ffffff', alt: '#c9a27a' })
const STUDIO = T({ name: '影棚灰白', bg: '#f1efec', bg2: '#e2ded8', card: '#ffffff', ink: '#1f1d1b', muted: '#77716a', line: '#d9d3cb', accent: '#1f1d1b', soft: 'rgba(0,0,0,0.08)', box: '#ffffff', hostBack: '#dcd7d0', hot: '#ffffff', onAccent: '#ffffff', alt: '#b08d57' })

export const DS_TEMPLATES: readonly DsTemplate[] = [
  {
    id: 'beauty', name: '美妆彩妆', scene: '边化妆边讲：口红 / 眼影 / 腮红 / 粉底，说到哪个弹哪个的画面', board: 'detail', look: 'candy',
    arrs: ['top-alt', 'callout-face', 'ring-around', 'push-down-row', 'top-belt-rtl', 'scatter-sticker', 'tiles-circle-center', 'win-top-row', 'top-heart', 'arc-top'],
    demo: [{ lb: '口红', sl: 'lips' }, { lb: '眼影', sl: 'eyes' }, { lb: '腮红', sl: 'cheek' }, { lb: '眉笔', sl: 'brows' }]
  },
  {
    id: 'skincare', name: '护肤', scene: '护肤步骤：洁面 / 精华 / 面霜 / 防晒，成分和质地特写', board: 'detail', look: 'mint',
    arrs: ['bottom-row', 'push-down-swap', 'ring-float', 'win-left-col', 'top-polaroid', 'tiles-oval-center', 'scatter-bubble', 'top-push-right'],
    demo: [{ lb: '洁面', sl: 'skin' }, { lb: '精华', sl: 'skin' }, { lb: '面霜', sl: 'skin' }, { lb: '防晒', sl: 'skin' }]
  },
  {
    id: 'hair', name: '美发 / 美甲', scene: '发型、卷发棒、美甲款式：工具和效果特写', board: 'detail', look: 'pastel-dots', th: BLUSH,
    arrs: ['corners', 'top-hex', 'callout-face', 'scatter-bubble', 'push-left-col', 'tiles-arch-bottom', 'bottom-alt'],
    demo: [{ lb: '卷发棒', sl: 'hair' }, { lb: '发膜', sl: 'hair' }, { lb: '甲油', sl: 'hand' }, { lb: '发夹', sl: 'hair' }]
  },
  {
    id: 'fashion', name: '穿搭讲解', scene: '边穿边讲：外套 / 上衣 / 下装 / 鞋 / 包，全身 + 单品', board: 'outfit', look: 'morning',
    arrs: ['edge-l-col3', 'board-l-callout', 'edge-r-tags', 'board-r-col3', 'edge-l-callout', 'board-magazine-l', 'tiles-arch-body', 'board-arch-l'],
    demo: [{ lb: '外套', sl: 'outer' }, { lb: '衬衫', sl: 'top' }, { lb: '半身裙', sl: 'bottom' }, { lb: '乐福鞋', sl: 'shoes' }, { lb: '托特包', sl: 'bag' }]
  },
  {
    id: 'lookbook', name: '穿搭展示（无口播）', scene: '只有音乐的穿搭展示：一套全身 + 几件单品依次出来，像杂志 lookbook', board: 'outfit', look: 'minimal', th: STUDIO,
    arrs: ['board-magazine-r', 'board-l-swap', 'board-filmstrip', 'board-mosaic', 'board-split-half', 'board-l-deck', 'board-oval-ring', 'board-corners'],
    demo: [{ lb: 'LOOK 01', sl: 'top' }, { lb: '针织开衫', sl: 'outer' }, { lb: '直筒裤', sl: 'bottom' }, { lb: '德训鞋', sl: 'shoes' }]
  },
  {
    id: 'menswear', name: '男士穿搭', scene: '男装 / 通勤 / 工装：夹克、T 恤、工装裤、球鞋、手表', board: 'outfit', look: 'executive',
    arrs: ['edge-r-col3', 'board-r-callout', 'edge-l-grid', 'board-l-grid', 'edge-r-callout', 'board-capsule-l', 'board-r-circles'],
    demo: [{ lb: '夹克', sl: 'outer' }, { lb: 'T恤', sl: 'top' }, { lb: '工装裤', sl: 'bottom' }, { lb: '球鞋', sl: 'shoes' }, { lb: '手表', sl: 'acc' }]
  },
  {
    id: 'food', name: '美食教程', scene: '做菜教程：说到哪样食材 / 调料弹哪样，步骤特写', board: 'detail', look: 'sunny',
    arrs: ['bottom-belt-rtl', 'top-row', 'push-up-row', 'win-bottom-row', 'scatter-polaroid', 'corners', 'tiles-round-top', 'bottom-swap-slide'],
    demo: [{ lb: '鸡蛋' }, { lb: '番茄' }, { lb: '葱花' }, { lb: '生抽' }]
  },
  {
    id: 'explore', name: '探店', scene: '探店口播：招牌菜 / 门头 / 环境 / 价格，一张张甩出来', board: 'detail', look: 'kawaii', th: STREET,
    arrs: ['push-down-tiles', 'tiles-corner-circle', 'scatter-polaroid', 'push-right-swap', 'win-magazine', 'corners', 'top-polaroid'],
    demo: [{ lb: '招牌菜', n: '¥68' }, { lb: '门头' }, { lb: '环境' }, { lb: '甜品', n: '¥28' }]
  },
  {
    id: 'store', name: '探店·大场景', scene: '门店全景 / 环境大图做大位置，菜品 / 产品小图做单品位', board: 'outfit', look: 'tealorange',
    arrs: ['board-top-row', 'board-mosaic', 'board-filmstrip', 'board-l-col3', 'edge-l-tags', 'board-split-half'],
    demo: [{ lb: '招牌菜', n: '¥38' }, { lb: '甜品', n: '¥22' }, { lb: '饮品', n: '¥18' }, { lb: '环境' }]
  },
  {
    id: 'review', name: '好物测评', scene: '开箱 / 测评：外观、做工、细节、价格，一项项翻出来', board: 'detail', look: 'glass',
    arrs: ['top-swap-flip', 'push-left-col', 'win-left-col', 'right-stack', 'bottom-deck', 'win-quad', 'push-down-swap', 'corners'],
    demo: [{ lb: '外观' }, { lb: '做工' }, { lb: '细节' }, { lb: '价格', n: '¥199' }]
  },
  {
    id: 'digital', name: '数码科技', scene: '手机 / 电脑 / 耳机：屏幕、镜头、续航、接口特写', board: 'detail', look: 'neon',
    arrs: ['push-right-col', 'win-filmstrip', 'top-belt-ltr', 'win-quad', 'left-stack', 'tiles-capsule-right', 'top-swap-flip'],
    demo: [{ lb: '屏幕' }, { lb: '摄像头' }, { lb: '电池' }, { lb: '接口' }]
  },
  {
    id: 'agri', name: '三农助农', scene: '果园 / 大棚 / 产地直发：采摘、个头、包装、发货', board: 'detail', look: 'sunny', th: FIELD, deco: 'clouds',
    arrs: ['push-down-row', 'scatter-polaroid', 'bottom-belt-ltr', 'tiles-arch-bottom', 'win-arch-scatter', 'top-polaroid', 'corners', 'push-down-tiles'],
    demo: [{ lb: '果园' }, { lb: '采摘' }, { lb: '产地' }, { lb: '包装', n: '包邮' }]
  },
  {
    id: 'home', name: '家居好物', scene: '收纳 / 香薰 / 灯具 / 小家电：用法和细节', board: 'detail', look: 'vintage',
    arrs: ['win-magazine', 'push-left-deck', 'top-deck', 'scatter-polaroid', 'win-right-col', 'bottom-row'],
    demo: [{ lb: '收纳盒' }, { lb: '香薰' }, { lb: '台灯' }, { lb: '抱枕' }]
  },
  {
    id: 'baby', name: '母婴', scene: '奶瓶 / 辅食 / 玩具 / 推车：温柔、圆润', board: 'detail', look: 'bubble',
    arrs: ['ring-float', 'scatter-bubble', 'top-row', 'win-center-ring', 'bottom-alt', 'tiles-oval-center'],
    demo: [{ lb: '奶瓶' }, { lb: '辅食' }, { lb: '玩具' }, { lb: '推车' }]
  },
  {
    id: 'pets', name: '萌宠用品', scene: '猫粮 / 猫抓板 / 罐头 / 玩具：贴纸、爱心、弹弹的', board: 'detail', look: 'pastel-dots',
    arrs: ['scatter-sticker', 'top-heart', 'arc-top', 'bottom-push-left', 'win-circle-belt', 'tiles-circle-bottom'],
    demo: [{ lb: '猫粮' }, { lb: '猫抓板' }, { lb: '罐头' }, { lb: '逗猫棒' }]
  },
  {
    id: 'jewelry', name: '珠宝配饰', scene: '项链 / 耳环 / 戒指 / 手镯：黑金、指示线指到佩戴的位置', board: 'detail', look: 'luxury',
    arrs: ['callout-face', 'top-swap-flip', 'ring-around', 'push-right-swap', 'win-top-row', 'tiles-circle-center'],
    demo: [{ lb: '项链', sl: 'skin' }, { lb: '耳环', sl: 'cheek' }, { lb: '戒指', sl: 'hand' }, { lb: '手镯', sl: 'hand' }]
  },
  {
    id: 'fitness', name: '健身装备', scene: '哑铃 / 瑜伽垫 / 弹力带 / 蛋白粉：硬朗、节奏快', board: 'detail', look: 'memphis',
    arrs: ['left-belt-up', 'push-left-col', 'corners', 'top-alt', 'bottom-belt-rtl', 'win-quad'],
    demo: [{ lb: '哑铃' }, { lb: '瑜伽垫' }, { lb: '弹力带' }, { lb: '蛋白粉' }]
  },
  {
    id: 'travel', name: '旅行好物', scene: '行李箱 / 收纳袋 / 相机 / 目的地：胶片、拍立得', board: 'detail', look: 'tealorange',
    arrs: ['push-down-tiles', 'top-belt-ltr', 'scatter-polaroid', 'win-filmstrip', 'tiles-round-top', 'top-polaroid'],
    demo: [{ lb: '行李箱' }, { lb: '收纳袋' }, { lb: '相机' }, { lb: '目的地' }]
  }
]

const TPL_BY_ID = new Map(DS_TEMPLATES.map((t) => [t.id, t]))
export const dsTemplate = (id: string | undefined): DsTemplate | undefined => (id ? TPL_BY_ID.get(id) : undefined)
export const DS_TEMPLATE_OPTIONS: Array<[string, string]> = DS_TEMPLATES.map((t) => [t.id, `${t.name}（${t.board === 'outfit' ? '全身展示' : '细节叠窗'}）`])
