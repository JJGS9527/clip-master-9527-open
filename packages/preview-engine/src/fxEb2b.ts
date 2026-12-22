/**
 * 视频效果「人像排版」第二批（fx-eb2-*）：照 168 张竖屏口播排版参考图逐张核对后补的版式
 * （审图记录在工作区 _tmp_eb2/review/batch_*.md：每张图哪些要抠像、哪些字被人挡住、图层顺序）。
 * 和 fxEb2.ts 共用一套工具（背景、取景、描边、文字），分派也走 fxEb2.ts 的 applyEb2Work（extra 表），效果条顺序不乱。
 *
 * 「抠像」在这批里有两种用法：
 * - 人物换到新版面上（缩小、描边、压在卡片前）：抠出来的那层自己画背景，下面有没有原画面都一样；
 * - 原画面留着，只让字 / 卡片 / 窗口边从人身后绕过（字在人后、头冲出窗口）：要「matte_layer」抠出一层（原画面留在下面），
 *   效果加在抠好的那层上 —— 这层只画「人前人后」的东西，窗口里留空，透出下面的原画面。
 * 没抠像时都能用：人物退回原画 / 人像窗口，字放到人前，并在日志里提示一次。
 *
 * - fx-eb2-pop       破框版：原画放进横条 / 圆 / 斜带 / 方框 / 圆弧底，窗外换底，抠像人物的头肩冲出窗口（可压住标题下沿）
 * - fx-eb2-headline  头顶大标题：一行巨字在头顶、头顶压住字的下沿（或 2×2 分在头两侧），可配顶部压暗 / 顶部换素材
 * - fx-eb2-stage     画面主次版：人物和画面两路，九种排法（圆头像在上 / 画面在上 / 画中画 / 人在上半 / 人铺满 / 胶囊 / 并排 / 错位 / 白卡）
 * - fx-eb2-items     物品清单：物品图 + 名字（托盘 / 顶部徽章 / 右侧竖列 / 渐变卡 / 虚线面板 / 散落 / 圆泡环绕 / 顶部一排），讲到谁谁亮
 * - fx-eb2-layers    人后图形：2×2 编号卡 / 歪斜照片卡 / 顶部三联图 / 顶部三竖卡 / 卡片云，夹在背景和人之间
 * - fx-eb2-doc       文档讲解：倾斜文件 + 荧光笔划行 / 某行放大浮出 / 散落纸堆 + 主卡 / 阶梯叠放 + 红色巨数字 / 纸堆飞出
 * - fx-eb2-poster    封面版：撞色粗框海报（人物破框）/ 纯色底 + 撕纸色块 + 彩色描边抠像 / 牛皮纸三段夹心
 */

import { boolParam, numParam, strParam, type MotionValues } from './motionParams'
import { rrPath } from './fxZen'
import {
  BG_OPTS,
  IN_SEC,
  arcWords,
  backdrop,
  begin,
  blurInto,
  brollFill,
  circlePath,
  clearWork,
  easeInOut,
  enterK,
  fit,
  line,
  personOutline,
  personScaleFor,
  pictsOf,
  placePerson,
  portrait,
  rgbaOf,
  scratch,
  timesOf,
  vline,
  warnNoMatte,
  windowBase,
  windowStroke,
  type Eb2EffectDef,
  type Eb2Painter,
  type Eb2Tools,
  type TextOpt
} from './fxEb2'
import {
  B,
  C,
  I,
  R,
  Sel as S,
  T,
  clamp,
  clamp01,
  cover,
  easeOutBack,
  easeOutCubic,
  emoji,
  frameOf,
  hash,
  lerp,
  listOf,
  markup,
  matteHead,
  sec,
  setFont,
  timeOf,
  type Box,
  type Ctx,
  type FxItem,
  type Pict
} from './fxWgKit'

const TAU = Math.PI * 2

// ── 参数选项 ──────────────────────────────────────────────────────────

const TITLE_LOOKS: Array<[string, string]> = [
  ['white', '白色粗斜体 + 投影'],
  ['serif', '白色大宋'],
  ['thin', '白色细宋'],
  ['cream', '奶油超粗黑'],
  ['yellow', '亮黄 + 黑描边'],
  ['mint', '薄荷绿到灰渐变'],
  ['metal', '银色金属渐变'],
  ['ghost', '半透明米白'],
  ['blue', '白字蓝描边发光'],
  ['brick', '砖红'],
  ['green', '荧光绿'],
  ['ink', '黑色粗宋']
]

const OUTLINES: Array<[string, string]> = [
  ['solid', '白色实线（贴着人）'],
  ['dash', '虚线（离人一点距离）'],
  ['rough', '毛边'],
  ['none', '不描边']
]

const EDGES: Array<[string, string]> = [
  ['glow', '淡黄柔光边'],
  ['line', '白色细边 + 投影'],
  ['shadow', '只有柔投影'],
  ['gold', '米金细边'],
  ['none', '无']
]

// ── 定义 ──────────────────────────────────────────────────────────────

export const EB2B_EFFECT_ASSETS: Eb2EffectDef[] = [
  {
    id: 'fx-eb2-pop',
    name: '破框版（原画放进横条 / 圆 / 斜带 / 方框，头肩冲出窗口）',
    category: 'eb2',
    durationFrames: 150,
    params: [
      S('shape', '窗口', 'look', 'strip', [
        ['strip', '横条（原画横条，头肩冲出上沿）'],
        ['circle', '圆（蒙版缩圈，头部冲出圆框）'],
        ['slant', '斜带（斜切三段，头冲出上斜边）'],
        ['rect', '方框（人物越过框边）'],
        ['arch', '圆弧底（背景全换，身体按圆弧裁掉）']
      ]),
      T('title', '标题（空 = 不要）', '主标题内容'),
      T('sub', '标题上方小字（空 = 不要）', ''),
      S('titleLook', '标题样式', 'look', 'white', TITLE_LOOKS),
      C('subColor', '小字颜色', '#ffd23a'),
      B('behindTitle', '抠像时头顶压住标题下沿', 'look', true),
      // 弯字 / 圆圈只画在圆 / 圆弧底窗口上，斜度只管斜带，边线颜色要先给边线粗细（参数体检 12-01）
      { ...T('arc', '头顶弯字（圆 / 圆弧底，空 = 不要）', ''), when: [{ key: 'shape', is: ['circle', 'arch'] }] },
      { ...C('arcColor', '弯字颜色', '#d8d478'), when: [{ key: 'shape', is: ['circle', 'arch'] }, { key: 'arc', not: [''] }] },
      {
        ...S('ring', '圆圈（圆 / 圆弧底）', 'look', 'none', [
          ['none', '不要'],
          ['white', '白色实线'],
          ['dash', '粉色虚线'],
          ['glow', '金色发光']
        ]),
        when: [{ key: 'shape', is: ['circle', 'arch'] }]
      },
      S('bg', '窗外背景', 'look', 'halftone', BG_OPTS),
      C('bgColor', '纯色背景', '#3b573a'),
      I('img', '窗外素材（背景选「素材画面 / 网点」时用）'),
      S('lower', '窗口下面那一截', 'look', 'same', [
        ['same', '和窗外一样'],
        ['dark', '压暗到近黑'],
        ['broll', '第二段素材（img2）']
      ]),
      I('img2', '窗口下面的素材'),
      S('outline', '冲出来那截的描边', 'look', 'solid', OUTLINES),
      C('outlineColor', '描边颜色', '#ffffff'),
      R('lineW', '描边粗细', 'look', 2, 20, 0.5, 6),
      R('edgeW', '窗口边线粗细（0 = 不要）', 'look', 0, 12, 0.5, 0),
      { ...C('lineColor', '窗口边线颜色', '#ffe9ee'), when: [{ key: 'edgeW', not: [0] }] },
      R('size', '窗口大小', 'transform', 0.3, 1, 0.01, 0.6),
      R('shift', '窗口上下', 'transform', -0.3, 0.3, 0.005, 0),
      { ...R('angle', '斜带斜度', 'look', -20, 20, 0.5, -8, '°'), when: [{ key: 'shape', is: ['slant'] }] },
      IN_SEC(0.6)
    ]
  },
  {
    id: 'fx-eb2-headline',
    name: '头顶大标题（巨字在头顶，头顶压住字的下沿）',
    category: 'eb2',
    durationFrames: 150,
    params: [
      T('text', '大字（2–6 个字）', '装修攻略'),
      T('over', '压在大字中间的一行（在人前，空 = 不要）', ''),
      T('sub', '下方副标题（**词** 换颜色，空 = 不要）', ''),
      S('layout', '排法', 'look', 'top', [
        ['top', '一行在头顶'],
        ['grid', '2×2 分在头两侧（下一排被头发挡住内侧）']
      ]),
      S('look', '字的样式', 'look', 'cream', TITLE_LOOKS),
      S('warp', '字形', 'look', 'none', [
        ['none', '平直'],
        ['arch', '两端大中间小（弧面）']
      ]),
      R('size', '字号（画宽比例）', 'transform', 0.1, 0.4, 0.005, 0.24),
      R('overlap', '头顶挡住字高的多少', 'transform', 0, 0.6, 0.01, 0.28),
      S('band', '顶部', 'look', 'none', [
        ['none', '不加'],
        ['dim', '顶部压暗渐变'],
        ['broll', '顶部换成素材（下沿羽化）']
      ]),
      I('img', '顶部素材'),
      C('overColor', '中间那行颜色', '#ffe14d'),
      // 强调色只上在副标题里 **词** 那段（参数体检 12-01）
      { ...C('subColor', '副标题强调色', '#faf282'), when: [{ key: 'sub', has: '**' }] },
      R('subY', '副标题高度', 'transform', 0.5, 0.95, 0.005, 0.7),
      S('anim', '入场', 'anim', 'drop', [
        ['drop', '从上砸下'],
        ['rise', '从下升起'],
        ['zoom', '由大到小落定'],
        ['fade', '淡入']
      ]),
      IN_SEC(0.5)
    ]
  },
  {
    id: 'fx-eb2-stage',
    name: '画面主次版（人物 / 画面两路，九种排法）',
    category: 'eb2',
    durationFrames: 150,
    params: [
      S('layout', '排法', 'look', 'avatar-top', [
        ['avatar-top', '圆头像在上 + 一句话 + 下方画面窗'],
        ['broll-top', '画面窗在上 + 一句话 + 大圆头像在下'],
        ['pip', '画面铺满 + 一句话 + 人物小方窗'],
        ['person-top', '人物占上半（下沿羽化）+ 一句话 + 画面窗'],
        ['person-full', '人物铺满 + 下方画面窗 + 底部压暗'],
        ['pill', '画面铺满 + 底部半透明胶囊两行字 + 右端圆头像'],
        ['side', '章节标题 + 人物小窗、画面大窗并排'],
        ['stagger', '人物窗左上、画面窗右下错位叠放 + 竖排标题'],
        ['card', '圆头像 + 白卡（左画面右文字）']
      ]),
      T('title', '那句话（| 分两行，空 = 不要）', '讲到重点可以放大'),
      T('label', '画面窗小标签（空 = 不要）', '视频画面'),
      I('img', '画面（素材位）'),
      S('edge', '窗口边', 'look', 'glow', EDGES),
      C('glow', '柔光颜色', '#e8e2a0'),
      S('bg', '背景', 'look', 'auto', [['auto', '画面虚化压暗（按排法自动）'], ...BG_OPTS]),
      C('bgColor', '纯色背景', '#14161c'),
      S('font', '字体', 'look', 'serif', [
        ['serif', '粗宋'],
        ['sans', '粗黑']
      ]),
      IN_SEC(0.5)
    ]
  },
  {
    id: 'fx-eb2-items',
    name: '物品清单（物品图 + 名字，讲到谁谁亮）',
    category: 'eb2',
    durationFrames: 180,
    params: [
      S('layout', '排法', 'look', 'tray', [
        ['tray', '胸前半透明虚线托盘（名字在上、图在下）'],
        ['badges', '顶部一排虚线圆徽章 + 标签'],
        ['column', '右侧竖列（图 + 中文 + 英文），左下抠像'],
        ['cards', '三张渐变竖卡 + 下方灰胶囊'],
        ['panel', '虚线面板：图标格 + 手写胖字'],
        ['scatter', '物品散在人周围 + 宋体标签'],
        ['orbit', '圆形图片泡围着头 + 彩色字'],
        ['top', '顶部一排：讲到的实心放大，其余空心']
      ]),
      T('names', '名字（| 分隔，2–4 个）', '西瓜|冬瓜|哈密瓜'),
      // 英文小字只有右侧竖列 / 三张竖卡画；背景只在人物抠像时换（参数体检 12-01）
      { ...T('en', '英文小字（| 分隔，空 = 不要）', ''), when: [{ key: 'layout', is: ['column', 'cards'] }] },
      T('icons', '没有物品图时用的 emoji（| 分隔）', '🍉|🥒|🍈|🍓'),
      I('img', '物品 1'),
      I('img2', '物品 2'),
      I('img3', '物品 3'),
      I('img4', '物品 4'),
      T('times', '依次出现 / 点亮的秒数（逗号分隔，空 = 依次弹出、不点亮）', ''),
      S('person', '人物', 'look', 'auto', [
        ['auto', '按排法自动'],
        ['keep', '原画不动'],
        ['dim', '原画压暗'],
        ['blur', '画面虚化（只留物品）'],
        ['cutout', '抠像缩小 + 描边']
      ]),
      { ...S('bg', '背景（人物抠像时）', 'look', 'auto', [['auto', '按排法自动'], ...BG_OPTS]), whenAny: [{ key: 'layout', is: ['column', 'scatter', 'orbit'] }, { key: 'person', is: ['cutout'] }] },
      { ...C('bgColor', '纯色背景', '#14161c'), when: [{ key: 'bg', is: ['color'] }], whenAny: [{ key: 'layout', is: ['column', 'scatter', 'orbit'] }, { key: 'person', is: ['cutout'] }] },
      C('accent', '当前项颜色', '#ffa65a'),
      IN_SEC(0.45)
    ]
  },
  {
    id: 'fx-eb2-layers',
    name: '人后图形（编号卡 / 照片卡 / 三联图 / 卡片云，夹在背景和人之间）',
    category: 'eb2',
    durationFrames: 150,
    params: [
      S('layout', '排法', 'look', 'numbers', [
        ['numbers', '2×2 编号观点卡（倒序）+ 竖排标题'],
        ['photos', '三张歪斜白边照片卡 + 引号关键词'],
        ['triptych', '顶部一排三张白边竖图'],
        ['tops', '顶部三张竖卡（画面 + 竖排字），头挡住中间那张'],
        ['cloud', '人物周围漂着的照片卡（人前 / 人后两层）']
      ]),
      T('title', '标题（编号卡的竖排字，空 = 不要）', '观点并列'),
      T('items', '每张卡上的字（| 分隔）', '排版|排版|排版|排版'),
      { ...T('en', '英文小字（三竖卡，| 分隔）', ''), when: [{ key: 'layout', is: ['tops'] }] },
      I('img', '画面 1'),
      I('img2', '画面 2'),
      I('img3', '画面 3'),
      I('img4', '画面 4'),
      S('person', '人物', 'look', 'auto', [
        ['auto', '按排法自动'],
        ['keep', '原画不动（图形从人后绕过，要 matte_layer）'],
        ['cutout', '抠像缩小 + 背景虚化']
      ]),
      C('cardColor', '编号卡颜色', '#c04ad8'),
      C('titleColor', '标题颜色', '#b38cf2'),
      sec(R('stagger', '每张间隔', 'anim', 0, 0.6, 0.01, 0.15)),
      IN_SEC(0.5)
    ]
  },
  {
    id: 'fx-eb2-doc',
    name: '文档讲解（倾斜文件 + 荧光笔 / 某行放大 / 纸堆 / 叠放 + 巨数字）',
    category: 'eb2',
    durationFrames: 180,
    params: [
      S('layout', '排法', 'look', 'tilt', [
        ['tilt', '整屏倾斜文件 + 荧光笔划行 + 左下圆头像'],
        ['zoom', '倾斜文件 + 某一行放大浮出成白卡'],
        ['pile', '四周散落灰色纸堆 + 中间彩色主卡 + 顶部圆头像'],
        ['stack', '三张文件阶梯叠放 + 两行标题（红色巨数字）'],
        ['fly', '底部纸堆 + 一张飞到中间放大 + 段落高亮']
      ]),
      I('img', '文档截图 1'),
      I('img2', '文档截图 2'),
      I('img3', '文档截图 3'),
      T('title', '标题（**数字** 换红色放大，| 分两行，空 = 不要）', '认定公司违法|支付**54000**元补偿金'),
      T('rows', '划重点的行（文档高度比例，逗号分隔）', '0.32, 0.46'),
      sec(R('tiltAt', '第几秒开始划重点并歪过去（0 = 入场完就开始）', 'anim', 0, 20, 0.05, 0)),
      S('marker', '荧光笔颜色', 'look', 'blue', [
        ['blue', '浅蓝'],
        ['orange', '橙色'],
        ['yellow', '黄色']
      ]),
      S('person', '人物', 'look', 'avatar', [
        ['avatar', '圆头像'],
        ['cutout', '抠像压在文件前（要抠像）'],
        ['none', '不放人物']
      ]),
      S('bg', '底', 'look', 'grid', [
        ['grid', '黑底网格'],
        ['dark', '近黑'],
        ['kraft', '牛皮纸']
      ]),
      B('frame', '外圈揉皱纸边框', 'look', true),
      IN_SEC(0.6)
    ]
  },
  {
    id: 'fx-eb2-poster',
    name: '封面版（撞色粗框海报 / 撕纸色块 + 彩色描边抠像 / 牛皮纸三段）',
    category: 'eb2',
    durationFrames: 120,
    params: [
      S('layout', '版式', 'look', 'frame', [
        ['frame', '撞色粗框海报（人物越过框边，要 matte_layer）'],
        ['torn', '纯色底 + 下方撕纸色块 + 彩色描边抠像'],
        ['kraft', '牛皮纸：上标题 + 圆角窗 + 下巨字']
      ]),
      T('title', '主标题', '人生逆袭了！'),
      T('sub', '底部一行（{ } 括起来的会加花括号样式）', '{戒掉情绪}直接做事'),
      T('mid', '窗口下部压在人身上的字（空 = 不要）', '建议所有人'),
      // 只属于某一版的字 / 颜色（参数体检 12-01）
      { ...T('big', '底部巨字（撕纸 / 牛皮纸版）', '各种剪辑难题'), when: [{ key: 'layout', is: ['torn', 'kraft'] }] },
      { ...T('side', '侧边竖排短词（撕纸版，空 = 不要）', '靠谱'), when: [{ key: 'layout', is: ['torn'] }] },
      { ...T('tagText', '倾斜黄标签（撕纸版，空 = 不要）', '轻松拿捏'), when: [{ key: 'layout', is: ['torn'] }] },
      T('num', '角标编号（海报版，空 = 不要）', '#01'),
      C('frameColor', '框颜色（海报版）', '#f500c4'),
      { ...C('bgColor', '底色（撕纸版）', '#ff8920'), when: [{ key: 'layout', is: ['torn'] }] },
      C('ink', '标题颜色', '#adff2f'),
      { ...C('block', '撕纸色块颜色', '#275ef7'), when: [{ key: 'layout', is: ['torn'] }] },
      { ...C('outlineColor', '抠像描边颜色', '#6df6d2'), when: [{ key: 'layout', is: ['torn'] }] },
      IN_SEC(0.45)
    ]
  }
]

export const EB2B_IDS: ReadonlySet<string> = new Set(EB2B_EFFECT_ASSETS.map((item) => item.id))

// ── 共用小工具 ────────────────────────────────────────────────────────

/** 头顶（画布 y）：抠像层按 alpha 找；没抠像按脸框往上估 */
function headTopOf(snap: HTMLCanvasElement, box: Box, face: Box, matted: boolean): number {
  if (matted) {
    const head = matteHead(snap, box)
    if (head) return head.top
  }
  return face.y - face.h * 0.42
}

function lookOf(ctx: Ctx, look: string, size: number): TextOpt {
  const vgrad = (stops: Array<[number, string]>): string => {
    const g = ctx.createLinearGradient(0, -size * 0.5, 0, size * 0.5)
    for (const [o, c] of stops) g.addColorStop(o, c)
    return g as unknown as string
  }
  switch (look) {
    case 'serif':
      return { fill: '#ffffff', family: 'serif', weight: 900, shadow: 'rgba(0,0,0,0.55)' }
    case 'thin':
      return { fill: '#ffffff', family: 'serif', weight: 500, shadow: 'rgba(0,0,0,0.3)' }
    case 'cream':
      return { fill: '#f5f1dc', family: 'sans', weight: 900, shadow: 'rgba(0,0,0,0.38)' }
    case 'yellow':
      return { fill: '#ffd84a', family: 'sans', weight: 900, italic: true, stroke: '#141414', strokeW: size * 0.045, shadow: 'rgba(0,0,0,0.35)' }
    case 'mint':
      return { fill: vgrad([[0, '#b4f1d6'], [0.5, '#ffffff'], [1, '#8d928f']]), family: 'sans', weight: 900, shadow: 'rgba(120,255,200,0.35)' }
    case 'metal':
      return { fill: vgrad([[0, '#ffffff'], [0.55, '#c4c7cc'], [1, '#7c8087']]), family: 'sans', weight: 900, italic: true, shadow: 'rgba(0,0,0,0.6)' }
    case 'ghost':
      return { fill: 'rgba(250,246,232,0.42)', family: 'sans', weight: 900, italic: true }
    case 'blue':
      return { fill: '#ffffff', family: 'sans', weight: 900, stroke: '#2f6be0', strokeW: size * 0.04, shadow: 'rgba(79,141,255,0.85)' }
    case 'brick':
      return { fill: '#a84a3f', family: 'sans', weight: 900, shadow: 'rgba(0,0,0,0.3)', spacing: 1.08 }
    case 'green':
      return { fill: '#adff2f', family: 'sans', weight: 900 }
    case 'ink':
      return { fill: '#141414', family: 'serif', weight: 900 }
    default:
      return { fill: '#ffffff', family: 'sans', weight: 900, italic: true, shadow: 'rgba(0,0,0,0.6)' }
  }
}

const famOf = (look: string): string => (look === 'serif' || look === 'thin' || look === 'ink' ? 'serif' : 'sans')

/** 斜带：上边 a、下边 b（画面中线处的 y），d = 半宽处的高差 */
function quad(a: number, b: number, d: number, W: number): Path2D {
  const p = new Path2D()
  p.moveTo(-2, a - d)
  p.lineTo(W + 2, a + d)
  p.lineTo(W + 2, b + d)
  p.lineTo(-2, b - d)
  p.closePath()
  return p
}

function ringDraw(ctx: Ctx, cx: number, cy: number, r: number, style: string, S0: number, t: number): void {
  if (style === 'none' || r <= 1) return
  ctx.save()
  if (style === 'dash') {
    ctx.strokeStyle = '#f0a0c0'
    ctx.lineWidth = S0 * 0.006
    ctx.setLineDash([S0 * 0.028, S0 * 0.016])
    ctx.lineDashOffset = -t * S0 * 0.06
    ctx.stroke(circlePath(cx, cy, r * 1.07))
  } else if (style === 'glow') {
    ctx.shadowColor = '#ffe07a'
    ctx.shadowBlur = S0 * 0.04
    ctx.strokeStyle = '#fff1b8'
    ctx.lineWidth = S0 * 0.007
    ctx.stroke(circlePath(cx, cy, r))
  } else {
    ctx.shadowColor = 'rgba(0,0,0,0.35)'
    ctx.shadowBlur = S0 * 0.02
    ctx.strokeStyle = '#ffffff'
    ctx.lineWidth = S0 * 0.008
    ctx.stroke(circlePath(cx, cy, r))
  }
  ctx.restore()
}

/** 「· 视频画面」小标签（宋体，半透明暗底） */
function dotLabel(ctx: Ctx, text: string, x: number, y: number, size: number, box = true): void {
  const s = text.trim()
  if (!s) return
  const label = `· ${s}`
  setFont(ctx, size, { family: 'serif', weight: 800 })
  const tw = ctx.measureText(label).width
  ctx.save()
  if (box) {
    ctx.fillStyle = 'rgba(20,24,32,0.62)'
    ctx.fillRect(x - size * 0.45, y - size * 0.85, tw + size * 0.9, size * 1.7)
  }
  line(ctx, label, x, y, size, 'left', { fill: '#ffffff', family: 'serif', weight: 800, shadow: box ? undefined : 'rgba(0,0,0,0.5)' })
  ctx.restore()
}

/** 以 (cx,cy) 为中心弹出（easeOutBack），k = 0..1 */
function popAt(ctx: Ctx, cx: number, cy: number, k: number, fn: () => void): void {
  if (k <= 0) return
  const s = easeOutBack(k)
  ctx.save()
  ctx.globalAlpha *= clamp01(k * 2.5)
  ctx.translate(cx, cy)
  ctx.scale(s, s)
  ctx.translate(-cx, -cy)
  fn()
  ctx.restore()
}

/** 窗口：边（柔光 / 白细边 / 投影 / 米金）+ 里面的内容 */
function frameWin(ctx: Ctx, path: Path2D, edge: string, glow: string, S0: number, fill: () => void): void {
  if (edge === 'glow') windowBase(ctx, path, { glow, glowK: 0.9, shadow: S0 * 0.014 })
  else if (edge !== 'none') windowBase(ctx, path, { shadow: S0 * 0.03 })
  ctx.save()
  ctx.clip(path)
  fill()
  ctx.restore()
  if (edge === 'line') windowStroke(ctx, path, 'rgba(255,255,255,0.92)', S0 * 0.004)
  else if (edge === 'gold') windowStroke(ctx, path, '#d8c8a0', S0 * 0.0045)
  else if (edge === 'glow') windowStroke(ctx, path, rgbaOf(glow, 0.95), S0 * 0.005)
}

/** 背景用的「画面虚化压暗」：有素材虚化素材，没有虚化本画面，抠像层退成科技暗底 */
function sourceBlur(ctx: Ctx, W: number, H: number, pict: Pict | null, snap: HTMLCanvasElement, matted: boolean, dim: number, t: number): void {
  const S0 = Math.min(W, H)
  if (pict) {
    const s = scratch('eb2b-src', W / 4, H / 4)
    if (s) {
      cover(s.g, pict, 0, 0, s.c.width, s.c.height)
      blurInto(ctx, s.c, W, H, S0 * 0.035, dim)
      return
    }
  }
  if (!matted) {
    ctx.save()
    ctx.fillStyle = '#000'
    ctx.fillRect(0, 0, W, H)
    ctx.restore()
    blurInto(ctx, snap, W, H, S0 * 0.05, dim)
    return
  }
  // 抠像层拿不到原背景：暖灰底上垫一层放大虚化的人，读起来就是「本画面放大虚化」
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  const g = ctx.createLinearGradient(0, 0, 0, H)
  g.addColorStop(0, '#6d5c50')
  g.addColorStop(1, '#2c2420')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, W, H)
  const s = scratch('eb2b-fake', W / 4, H / 4)
  if (s) {
    const z = 1.7
    s.g.filter = `blur(${(S0 * 0.012).toFixed(1)}px)`
    s.g.drawImage(snap, (s.c.width * (1 - z)) / 2, (s.c.height * (1 - z)) * 0.42, s.c.width * z, s.c.height * z)
    s.g.filter = 'none'
    ctx.globalAlpha = 0.85
    ctx.drawImage(s.c, 0, 0, W, H)
    ctx.globalAlpha = 1
  }
  ctx.fillStyle = `rgba(0,0,0,${(1 - clamp01(dim)) * 0.6})`
  ctx.fillRect(0, 0, W, H)
  ctx.restore()
  void t
}

function containImg(ctx: Ctx, p: Pict, x: number, y: number, w: number, h: number, ay = 0.5): void {
  const s = Math.min(w / p.iw, h / p.ih)
  const dw = p.iw * s
  const dh = p.ih * s
  ctx.drawImage(p.img, x + (w - dw) / 2, y + (h - dh) * ay, dw, dh)
}

/** 物品图：有图按比例放进框（透明 PNG 带软投影），没图用 emoji，再没有画个色块 */
function itemArt(ctx: Ctx, pict: Pict | null, icon: string, x: number, y: number, w: number, h: number, i: number): void {
  if (w < 2 || h < 2) return
  const m = Math.min(w, h)
  ctx.save()
  ctx.shadowColor = 'rgba(0,0,0,0.32)'
  ctx.shadowBlur = m * 0.08
  ctx.shadowOffsetY = m * 0.03
  if (pict) containImg(ctx, pict, x, y, w, h)
  else if (icon.trim()) emoji(ctx, icon, x + w / 2, y + h / 2, m * 0.82)
  else {
    const hue = [12, 140, 40, 200][i % 4]
    const g = ctx.createRadialGradient(x + w * 0.4, y + h * 0.35, m * 0.05, x + w / 2, y + h / 2, m * 0.5)
    g.addColorStop(0, `hsl(${hue},70%,72%)`)
    g.addColorStop(1, `hsl(${hue},55%,38%)`)
    ctx.fillStyle = g
    ctx.beginPath()
    ctx.ellipse(x + w / 2, y + h / 2, w * 0.4, h * 0.38, 0, 0, TAU)
    ctx.fill()
  }
  ctx.restore()
}

/** 抠像人物缩小摆到 (ax, ay)（脸心 x、人的底边），带描边；返回画布上的脸框 */
function cutoutPerson(ctx: Ctx, snap: HTMLCanvasElement, face: Box, ax: number, ay: number, targetH: number, mode: string, color: string, S0: number, k: number): Box {
  const s = personScaleFor(snap, face, targetH) * (0.92 + 0.08 * easeOutBack(k))
  ctx.save()
  ctx.globalAlpha *= clamp01(k * 2.5)
  const fb = placePerson(ctx, snap, face, ax, ay, s, () => {
    if (mode === 'none') {
      ctx.shadowColor = 'rgba(0,0,0,0.35)'
      ctx.shadowBlur = (S0 * 0.03) / s
    } else personOutline(ctx, snap, mode, color, (S0 * 0.008) / s, (S0 * 0.014) / s, clamp01(k * 1.4), [face.x + face.w / 2, face.y + face.h * 2])
    ctx.drawImage(snap, 0, 0)
  })
  ctx.restore()
  return fb
}

/** 没抠像时代替「抠像小人」的圆角人像窗 */
function personCard(ctx: Ctx, snap: HTMLCanvasElement, face: Box, x: number, y: number, w: number, h: number, S0: number, k: number): void {
  popAt(ctx, x + w / 2, y + h / 2, k, () => {
    const path = rrPath(x, y, w, h, S0 * 0.03)
    windowBase(ctx, path, { shadow: S0 * 0.03 })
    portrait(ctx, snap, face, x, y, w, h, { round: S0 * 0.03, faceFrac: 0.36 })
    windowStroke(ctx, path, '#ffffff', S0 * 0.008)
  })
}

/** 第几项出现的时刻 / 现在点亮第几项 */
function stepper(raw: string, n: number, t: number, gap = 0.15): { at: (i: number) => number; active: number } {
  const times = timesOf(raw)
  const at = (i: number): number => (times.length ? (times[i] ?? (times[times.length - 1] ?? 0) + (i - times.length + 1) * 0.6) : i * gap)
  let active = -1
  if (times.length) for (let i = 0; i < n; i += 1) if (t >= at(i)) active = i
  return { at, active }
}

/** 两端字大、中间字小的一行（参考图 051 那种弧面字）；amt = 0 就是普通一行 */
function warpLine(ctx: Ctx, text: string, cx: number, cy: number, size: number, o: TextOpt, amt: number): void {
  if (amt < 0.01) {
    line(ctx, text, cx, cy, size, 'center', o)
    return
  }
  const chars = markup(text)
  const n = chars.length
  if (!n) return
  setFont(ctx, size, { family: o.family ?? 'sans', weight: o.weight ?? 900 })
  const e = (i: number): number => (n > 1 ? (2 * i / (n - 1) - 1) ** 2 : 0)
  const sx = chars.map((_, i) => 1 + amt * 0.2 * e(i))
  const sy = chars.map((_, i) => 1 + amt * 0.62 * e(i))
  const ws = chars.map((c, i) => ctx.measureText(c.ch).width * (o.spacing ?? 1.02) * sx[i])
  const total = ws.reduce((a, b) => a + b, 0)
  let x = cx - total / 2
  chars.forEach((c, i) => {
    ctx.save()
    ctx.translate(x + ws[i] / 2, cy - size * 0.5)
    ctx.scale(sx[i], sy[i])
    line(ctx, c.ch, 0, size * 0.5, size, 'center', { ...o, fill: c.accent ? (o.accent ?? o.fill) : o.fill })
    ctx.restore()
    x += ws[i]
  })
}

/** 入场位移（drop / rise / zoom / fade） */
function animXf(anim: string, raw: number, size: number): { dy: number; sc: number; alpha: number } {
  const k = easeOutCubic(raw)
  if (anim === 'drop') return { dy: -(1 - easeOutBack(raw)) * size * 0.9, sc: 1, alpha: clamp01(raw * 3) }
  if (anim === 'rise') return { dy: (1 - k) * size * 0.6, sc: 1, alpha: k }
  if (anim === 'zoom') return { dy: 0, sc: 1 + (1 - k) * 0.7, alpha: clamp01(raw * 2) }
  return { dy: 0, sc: 1, alpha: k }
}

// ── fx-eb2-pop 破框版 ─────────────────────────────────────────────────

function eb2Pop(work: HTMLCanvasElement, ctx: Ctx, box: Box, item: FxItem, v: MotionValues, tools: Eb2Tools): void {
  const { W, H, S: S0, land } = frameOf(work)
  const t = timeOf(item)
  const b0 = begin(work, ctx, box, item, tools, 'eb2-pop')
  if (!b0) return
  const { snap, face, matted } = b0
  const [pict, pict2] = pictsOf(v, tools, ['img', 'img2'])
  const shape = strParam(v, 'shape', 'strip')
  const size = numParam(v, 'size', 0.6)
  const shift = numParam(v, 'shift', 0) * H
  const k = easeInOut(enterK(t, v, 0.6))
  const kT = easeOutCubic(enterK(t, v, 0.5, 0.3))
  const kLine = easeOutCubic(enterK(t, v, 0.6, 0.35))
  const top0 = headTopOf(snap, box, face, matted)
  const chin = face.y + face.h
  const fcx = face.x + face.w / 2
  const far = Math.hypot(W, H)
  let win: Path2D | null = null
  const pop = new Path2D()
  let lower: Path2D | null = null
  let lowerBox: [number, number, number, number] = [0, 0, W, H]
  let ring: [number, number, number, number] | null = null
  let edges: Array<[number, number, number, number]> = []
  let titleBar = 0
  // 没抠像时人冲不出窗口：窗口往上放，把整个头框进去（不然头被换底盖掉）
  const lift = !matted
  if (shape === 'circle' || shape === 'arch') {
    const r0 = (land ? H * 0.34 : W * 0.3) * (size / 0.6)
    const r = Math.min(lift ? Math.max(r0, face.h * 0.95) : r0, H * 0.44, W * 0.48)
    const cx = clamp(fcx, r * 1.02, W - r * 1.02)
    const cy = clamp((lift ? face.y + face.h * 0.62 : chin + r * 0.42) + shift, r + H * 0.04, H - r - H * 0.03)
    const rr = lerp(far, r, k)
    ring = [cx, cy, rr, r]
    const c = circlePath(cx, cy, rr)
    if (shape === 'circle' || lift) win = c
    pop.addPath(c)
    const band = shape === 'arch' ? W * 3 : rr * 2.24
    pop.rect(cx - band / 2, -H, band, cy + H)
  } else if (shape === 'slant') {
    const tan = Math.tan((numParam(v, 'angle', -8) * Math.PI) / 180)
    const d = (tan * W) / 2
    const bh0 = H * (land ? 0.3 + 0.25 * size : 0.18 + 0.24 * size)
    const bh = lift ? Math.max(bh0, chin - top0 + bh0 * 0.6) : bh0
    const yT = lift ? Math.max(H * 0.05, top0 - H * 0.04 - Math.abs(d)) + shift : clamp(chin + H * 0.015 + shift, top0 + face.h * 0.7, H - bh - H * 0.03)
    const a = lerp(-H, yT, k)
    const b = lerp(H * 2, yT + bh, k)
    win = quad(a, b, d, W)
    pop.addPath(quad(-H * 3, b, d, W))
    lower = quad(b, H * 3, d, W)
    lowerBox = [0, b - Math.abs(d), W, H - b + Math.abs(d)]
    edges = [
      [-2, a - d, W + 2, a + d],
      [-2, b - d, W + 2, b + d]
    ]
  } else if (shape === 'rect') {
    const m = S0 * 0.06
    const rTop = clamp((lift ? top0 - H * 0.03 : top0 + face.h * 0.2) + shift, H * 0.1, H * 0.5)
    const rBot = H * (land ? 0.9 : 0.86)
    const x0 = lerp(0, m, k)
    const x1 = lerp(W, W - m, k)
    const y0 = lerp(0, rTop, k)
    const y1 = lerp(H, rBot, k)
    win = new Path2D()
    win.rect(x0, y0, x1 - x0, y1 - y0)
    pop.rect(-W, -H, W * 3, y1 + H)
    lower = new Path2D()
    lower.rect(0, y1, W, H - y1)
    lowerBox = [0, y1, W, H - y1]
    edges = [
      [x0, y0, x1, y0],
      [x1, y0, x1, y1],
      [x1, y1, x0, y1],
      [x0, y1, x0, y0]
    ]
    titleBar = rTop
  } else {
    const sh = H * (land ? 0.34 + 0.3 * size : 0.15 + 0.28 * size)
    const sTop = clamp(chin + H * 0.02 + shift, top0 + face.h * 0.75, H - sh - H * 0.02)
    const wTop = lift ? Math.max(H * 0.04, top0 - H * 0.035) : sTop
    const y0 = lerp(0, wTop, k)
    const y1 = lerp(H, sTop + sh, k)
    win = new Path2D()
    win.rect(-2, y0, W + 4, y1 - y0)
    pop.rect(-W, -H, W * 3, y1 + H)
    lower = new Path2D()
    lower.rect(-2, y1, W + 4, H - y1 + 2)
    lowerBox = [0, y1, W, H - y1]
    edges = [
      [-2, y0, W + 2, y0],
      [-2, y1, W + 2, y1]
    ]
  }
  clearWork(ctx, W, H)
  // 窗外：换底
  ctx.save()
  const outside = new Path2D()
  outside.rect(0, 0, W, H)
  if (win) outside.addPath(win)
  ctx.clip(outside, 'evenodd')
  backdrop(ctx, W, H, strParam(v, 'bg', 'halftone'), snap, strParam(v, 'bgColor', '#3b573a'), t, matted, pict)
  const low = strParam(v, 'lower', 'same')
  if (lower && low !== 'same') {
    ctx.save()
    ctx.clip(lower)
    const [lx, ly, lw, lh] = lowerBox
    if (low === 'broll') brollFill(ctx, pict2, snap, matted, lx, ly, lw, lh, 3)
    else {
      const g = ctx.createLinearGradient(0, ly, 0, ly + Math.max(1, lh))
      g.addColorStop(0, 'rgba(26,20,16,0.94)')
      g.addColorStop(1, 'rgba(8,7,6,0.98)')
      ctx.fillStyle = g
      ctx.fillRect(lx, ly, lw, lh)
    }
    ctx.restore()
  }
  ctx.restore()
  // 窗里：没抠像 = 原画；抠像 = 留空，透出下面的原画面（matte_layer 的三明治）
  if (win && !matted) {
    ctx.save()
    ctx.clip(win)
    ctx.drawImage(snap, 0, 0)
    ctx.restore()
  }
  if (ring) ringDraw(ctx, ring[0], ring[1], ring[2], strParam(v, 'ring', 'none'), S0, t)
  const ew = numParam(v, 'edgeW', 0) * (S0 / 1080)
  if (edges.length && ew > 0.3) {
    ctx.save()
    ctx.strokeStyle = strParam(v, 'lineColor', '#ffe9ee')
    ctx.lineWidth = ew
    ctx.shadowColor = 'rgba(0,0,0,0.35)'
    ctx.shadowBlur = ew * 1.5
    ctx.beginPath()
    for (const [x0, y0, x1, y1] of edges) {
      ctx.moveTo(x0, y0)
      ctx.lineTo(x1, y1)
    }
    ctx.stroke()
    ctx.restore()
  }
  // 标题：抠像时可以垫在头后（头顶压住下沿）
  const behind = matted && boolParam(v, 'behindTitle', true) && shape !== 'rect'
  const drawTitle = (): void => {
    const title = strParam(v, 'title', '')
    if (!title.trim() || kT <= 0) return
    const look = strParam(v, 'titleLook', 'white')
    const sub = strParam(v, 'sub', '')
    const size = fit(ctx, title, S0 * (land ? 0.1 : 0.13), W * 0.88, famOf(look), 900, 1.04)
    let cy = titleBar > 0 ? (titleBar - S0 * 0.01) * 0.5 : behind ? top0 - size * 0.2 : top0 - size * 0.78
    cy = Math.max(cy, size * 0.62 + (sub.trim() ? size * 0.55 : 0) + H * 0.015)
    ctx.save()
    ctx.globalAlpha = kT
    line(ctx, title, W / 2, cy - (1 - kT) * size * 0.3, size, 'center', { ...lookOf(ctx, look, size), spacing: 1.04 })
    if (sub.trim()) {
      const ss = size * 0.34
      line(ctx, sub, W / 2, cy - size * 0.86, ss, 'center', { fill: strParam(v, 'subColor', '#ffd23a'), italic: true, stroke: '#141414', strokeW: ss * 0.1 })
    }
    ctx.restore()
  }
  if (behind) drawTitle()
  if (matted) {
    const mode = strParam(v, 'outline', 'solid')
    const lw = numParam(v, 'lineW', 6) * (S0 / 1080)
    const color = strParam(v, 'outlineColor', '#ffffff')
    if (ring) {
      // 圆 / 圆弧底：圆里整个人；圆外只留圆心线以上那截（头肩），往下渐隐，不留一刀切的硬边
      const [cx, cy, rr, r] = ring
      if (win) {
        ctx.save()
        ctx.clip(win)
        ctx.drawImage(snap, 0, 0)
        ctx.restore()
      } else {
        ctx.save()
        ctx.clip(circlePath(cx, cy, rr))
        ctx.drawImage(snap, 0, 0)
        ctx.restore()
      }
      const s = scratch('eb2b-pop', W, H)
      if (s) {
        if (mode !== 'none') personOutline(s.g, snap, mode, color, lw, lw * 2, kLine, [fcx, face.y + face.h * 2])
        if (shape === 'arch') {
          s.g.shadowColor = 'rgba(0,0,0,0.25)'
          s.g.shadowBlur = S0 * 0.02
        }
        s.g.drawImage(snap, 0, 0)
        s.g.shadowColor = 'rgba(0,0,0,0)'
        const fade = Math.max(S0 * 0.02, r * 0.16)
        const cut = cy
        s.g.globalCompositeOperation = 'destination-in'
        const g = s.g.createLinearGradient(0, cut - fade, 0, cut + fade)
        g.addColorStop(0, 'rgba(0,0,0,1)')
        g.addColorStop(1, 'rgba(0,0,0,0)')
        s.g.fillStyle = g
        s.g.fillRect(0, 0, W, H)
        s.g.globalCompositeOperation = 'source-over'
        ctx.save()
        const o2 = new Path2D()
        o2.rect(0, 0, W, H)
        o2.addPath(circlePath(cx, cy, rr))
        ctx.clip(o2, 'evenodd')
        ctx.drawImage(s.c, 0, 0)
        ctx.restore()
      }
    } else {
      ctx.save()
      ctx.clip(pop)
      if (mode !== 'none') personOutline(ctx, snap, mode, color, lw, lw * 2, kLine, [fcx, face.y + face.h * 2])
      ctx.drawImage(snap, 0, 0)
      ctx.restore()
    }
  } else warnNoMatte('fx-eb2-pop')
  if (!behind) drawTitle()
  // 头顶弯字
  const arc = strParam(v, 'arc', '')
  if (arc.trim() && ring) {
    const [cx, cy, , r] = ring
    const size = S0 * 0.062
    const R0 = Math.max(r * 1.12, cy - top0 + size * 0.95)
    ctx.save()
    ctx.globalAlpha = kT
    arcWords(ctx, arc, cx, cy, R0, -Math.PI / 2, size, true, {
      fill: strParam(v, 'arcColor', '#d8d478'),
      weight: 900,
      spacing: 1.14,
      stroke: 'rgba(0,0,0,0.55)',
      strokeW: size * 0.06,
      reveal: kT
    })
    ctx.restore()
  }
}

// ── fx-eb2-headline 头顶大标题 ────────────────────────────────────────

function eb2Headline(work: HTMLCanvasElement, ctx: Ctx, box: Box, item: FxItem, v: MotionValues, tools: Eb2Tools): void {
  const { W, H, S: S0, land } = frameOf(work)
  const t = timeOf(item)
  const b0 = begin(work, ctx, box, item, tools, 'eb2-headline')
  if (!b0) return
  const { snap, face, matted } = b0
  const text = strParam(v, 'text', '').trim()
  if (!text) return
  const top0 = headTopOf(snap, box, face, matted)
  const fcx = face.x + face.w / 2
  const layout = strParam(v, 'layout', 'top')
  const look = strParam(v, 'look', 'cream')
  const raw = enterK(t, v, 0.5)
  const anim = strParam(v, 'anim', 'drop')
  const overlap = numParam(v, 'overlap', 0.28)
  const size0 = numParam(v, 'size', 0.24) * (land ? H * 1.1 : W)
  const [pict] = pictsOf(v, tools, ['img'])
  if (matted) clearWork(ctx, W, H)
  // 顶部：压暗 / 换素材（没抠像时只铺到头顶以上，不盖住人）
  const band = strParam(v, 'band', 'none')
  const kB = easeOutCubic(enterK(t, v, 0.5))
  if (band === 'dim') {
    const bh = H * 0.34
    const g = ctx.createLinearGradient(0, 0, 0, bh)
    g.addColorStop(0, 'rgba(40,24,14,0.82)')
    g.addColorStop(1, 'rgba(40,24,14,0)')
    ctx.save()
    ctx.globalAlpha = kB
    ctx.fillStyle = g
    ctx.fillRect(0, 0, W, bh)
    ctx.restore()
  } else if (band === 'broll') {
    const want = clamp(face.y + face.h * 0.55, H * 0.24, H * 0.5)
    const bh = matted ? want : Math.max(H * 0.08, Math.min(want, top0 - S0 * 0.01))
    const s = scratch('eb2b-band', W, bh)
    if (s) {
      if (pict) cover(s.g, pict, 0, 0, W, bh)
      else brollFill(s.g, null, matted ? null : snap, matted, 0, 0, W, bh, 4)
      s.g.globalCompositeOperation = 'destination-in'
      const g = s.g.createLinearGradient(0, 0, 0, bh)
      g.addColorStop(0, 'rgba(0,0,0,1)')
      g.addColorStop(0.8, 'rgba(0,0,0,1)')
      g.addColorStop(1, 'rgba(0,0,0,0)')
      s.g.fillStyle = g
      s.g.fillRect(0, 0, W, bh)
      s.g.globalCompositeOperation = 'source-over'
      ctx.save()
      ctx.globalAlpha = kB
      ctx.drawImage(s.c, 0, 0)
      ctx.restore()
    }
  }
  let titleCy = 0
  let titleSize = 0
  const paint = (): void => {
    const fam = famOf(look)
    if (layout === 'grid') {
      const chars = Array.from(text.replace(/\*\*/g, '')).slice(0, 4)
      const size = Math.min(size0 * 0.72, face.w * 0.75)
      const off = size * 0.5 + face.w * 0.3
      const rows = [top0 - size * 0.62, top0 + size * 0.72]
      const o = lookOf(ctx, look, size)
      chars.forEach((ch, i) => {
        const x = fcx + (i % 2 ? off : -off)
        const y = rows[i < 2 ? 0 : 1]
        const a = animXf(anim, clamp01(raw * 1.4 - i * 0.12), size)
        if (a.alpha <= 0) return
        ctx.save()
        ctx.globalAlpha *= a.alpha
        ctx.translate(x, y + a.dy)
        ctx.scale(a.sc, a.sc)
        line(ctx, ch, 0, 0, size, 'center', o)
        ctx.restore()
      })
      titleCy = rows[0]
      titleSize = size
      return
    }
    const size = Math.min(size0, fit(ctx, text, size0, W * 0.92, fam, 900, 1.03) * (strParam(v, 'warp', 'none') === 'arch' ? 0.88 : 1))
    let cy = matted ? top0 + overlap * size - size / 2 : top0 - size * 0.62
    cy = Math.max(cy, size * 0.58 + H * 0.02)
    titleCy = cy
    titleSize = size
    const a = animXf(anim, raw, size)
    if (a.alpha <= 0) return
    ctx.save()
    ctx.globalAlpha *= a.alpha
    ctx.translate(W / 2, cy + a.dy)
    ctx.scale(a.sc, a.sc)
    warpLine(ctx, text, 0, 0, size, { ...lookOf(ctx, look, size), spacing: 1.03 }, strParam(v, 'warp', 'none') === 'arch' ? 1 : 0)
    ctx.restore()
  }
  paint()
  if (matted) {
    ctx.save()
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.drawImage(snap, 0, 0)
    ctx.restore()
  }
  // 人前：压在大字中间那行、下方副标题
  const kS = easeOutCubic(enterK(t, v, 0.45, 0.3))
  const over = strParam(v, 'over', '')
  if (over.trim() && kS > 0) {
    const size = fit(ctx, over, titleSize * 0.36, W * 0.8)
    ctx.save()
    ctx.globalAlpha = kS
    line(ctx, over, W / 2, titleCy, size, 'center', { fill: strParam(v, 'overColor', '#ffe14d'), stroke: 'rgba(30,20,10,0.85)', strokeW: size * 0.06, shadow: 'rgba(0,0,0,0.45)', reveal: kS })
    ctx.restore()
  }
  const sub = strParam(v, 'sub', '')
  if (sub.trim() && kS > 0) {
    const size = fit(ctx, sub, S0 * 0.06, W * 0.84)
    ctx.save()
    ctx.globalAlpha = kS
    line(ctx, sub, W / 2, H * numParam(v, 'subY', 0.7), size, 'center', {
      fill: '#ffffff',
      accent: strParam(v, 'subColor', '#faf282'),
      weight: 900,
      stroke: 'rgba(0,0,0,0.6)',
      strokeW: size * 0.05,
      shadow: 'rgba(0,0,0,0.5)',
      reveal: kS
    })
    ctx.restore()
  }
}

// ── fx-eb2-stage 画面主次版 ───────────────────────────────────────────

function eb2Stage(work: HTMLCanvasElement, ctx: Ctx, box: Box, item: FxItem, v: MotionValues, tools: Eb2Tools): void {
  const { W, H, S: S0, land } = frameOf(work)
  const t = timeOf(item)
  const b0 = begin(work, ctx, box, item, tools, 'eb2-stage')
  if (!b0) return
  const { snap, face, matted } = b0
  const [pict] = pictsOf(v, tools, ['img'])
  const layout = strParam(v, 'layout', 'avatar-top')
  const edge = strParam(v, 'edge', 'glow')
  const glow = strParam(v, 'glow', '#e8e2a0')
  const kW = easeOutCubic(enterK(t, v, 0.5))
  const kP = enterK(t, v, 0.45, 0.1)
  const kT = easeOutCubic(enterK(t, v, 0.45, 0.25))
  const title = strParam(v, 'title', '')
  const label = strParam(v, 'label', '')
  const bg = strParam(v, 'bg', 'auto')
  const fam = strParam(v, 'font', 'serif')
  const paintBg = (auto: string, dim = 0.55): void => {
    const kind = bg === 'auto' ? auto : bg
    if (kind === 'blur') sourceBlur(ctx, W, H, pict, snap, matted, dim, t)
    else backdrop(ctx, W, H, kind, snap, strParam(v, 'bgColor', '#14161c'), t, matted, pict)
  }
  const brollWin = (x: number, y: number, w: number, h: number, r: number, labelIn = true, labelCenter = false): void => {
    const path = rrPath(x, y, w, h, r)
    ctx.save()
    ctx.globalAlpha *= kW
    ctx.translate(0, (1 - kW) * S0 * 0.06)
    frameWin(ctx, path, edge, glow, S0, () => brollFill(ctx, pict, snap, matted, x, y, w, h, 1))
    if (labelIn && label.trim()) {
      const ls = S0 * 0.036
      if (labelCenter) dotLabel(ctx, label, x + w / 2 - ls * 2.2, y + ls * 2.2, ls, false)
      else dotLabel(ctx, label, x + S0 * 0.04, y + S0 * 0.05, ls)
    }
    ctx.restore()
  }
  const personWin = (x: number, y: number, w: number, h: number, circle: boolean, round = 0): void => {
    popAt(ctx, x + w / 2, y + h / 2, kP, () => {
      const path = circle ? circlePath(x + w / 2, y + h / 2, Math.min(w, h) / 2) : rrPath(x, y, w, h, round)
      frameWin(ctx, path, edge === 'none' ? 'shadow' : edge, glow, S0, () =>
        portrait(ctx, snap, face, x, y, w, h, { circle, round, faceFrac: circle ? 0.42 : 0.4, backing: matted ? '#d9d2c6' : undefined })
      )
    })
  }
  const lines = title
    .split('|')
    .map((s) => s.trim())
    .filter(Boolean)
  const caption = (cy: number, maxW: number, o: { box?: boolean; color?: string; align?: 'left' | 'center' | 'right'; x?: number; size?: number } = {}): void => {
    if (!lines.length || kT <= 0) return
    const size0 = o.size ?? S0 * 0.07
    const size = lines.reduce((s, ln) => Math.min(s, fit(ctx, ln, size0, maxW, fam, 900)), size0)
    const gap = size * 1.35
    const y0 = cy - ((lines.length - 1) * gap) / 2
    const x = o.x ?? W / 2
    ctx.save()
    ctx.globalAlpha = kT
    if (o.box) {
      const w = Math.min(maxW, lines.reduce((m, ln) => Math.max(m, ln.length * size * 1.02), 0)) + size * 1.2
      ctx.fillStyle = 'rgba(28,28,30,0.62)'
      ctx.fillRect(x - w / 2, y0 - size * 0.8, w, (lines.length - 1) * gap + size * 1.6)
    }
    lines.forEach((ln, i) =>
      line(ctx, ln, x, y0 + i * gap + (1 - kT) * size * 0.3, size, o.align ?? 'center', {
        fill: o.color ?? '#ffffff',
        family: fam,
        weight: 900,
        shadow: o.color && o.color !== '#ffffff' ? undefined : 'rgba(0,0,0,0.55)'
      })
    )
    ctx.restore()
  }
  clearWork(ctx, W, H)
  if (land) {
    // 横屏：画面为主的几种 = 画面铺满 + 右下人物小窗；其余 = 左人物右画面并排
    if (layout === 'pip' || layout === 'pill' || layout === 'person-full') {
      brollFill(ctx, pict, snap, matted, 0, 0, W, H, 1)
      const g = ctx.createLinearGradient(0, H * 0.55, 0, H)
      g.addColorStop(0, 'rgba(0,0,0,0)')
      g.addColorStop(1, 'rgba(0,0,0,0.75)')
      ctx.fillStyle = g
      ctx.fillRect(0, 0, W, H)
      personWin(W * 0.72, H * 0.52, H * 0.4, H * 0.4, layout === 'pill', S0 * 0.02)
      caption(H * 0.82, W * 0.6, { x: W * 0.36 })
      if (label.trim()) dotLabel(ctx, label, W * 0.05, H * 0.1, S0 * 0.045)
    } else {
      paintBg('blur')
      personWin(W * 0.06, H * 0.2, W * 0.34, H * 0.66, layout === 'avatar-top' || layout === 'broll-top' || layout === 'card', S0 * 0.03)
      brollWin(W * 0.44, H * 0.2, W * 0.5, H * 0.66, S0 * 0.03)
      caption(H * 0.1, W * 0.86)
    }
    return
  }
  switch (layout) {
    case 'broll-top': {
      paintBg('blur', 0.5)
      brollWin(W * 0.125, H * 0.155, W * 0.75, H * 0.295, S0 * 0.025)
      caption(H * 0.522, W * 0.86)
      const r = W * 0.22
      personWin(W / 2 - r, H * 0.715 - r, r * 2, r * 2, true)
      break
    }
    case 'pip': {
      brollFill(ctx, pict, snap, matted, 0, 0, W, H, 1)
      ctx.fillStyle = 'rgba(0,0,0,0.28)'
      ctx.fillRect(0, 0, W, H)
      const g = ctx.createLinearGradient(0, H * 0.68, 0, H * 0.8)
      g.addColorStop(0, 'rgba(0,0,0,0)')
      g.addColorStop(1, 'rgba(0,0,0,0.95)')
      ctx.fillStyle = g
      ctx.fillRect(0, H * 0.68, W, H * 0.32)
      if (label.trim()) dotLabel(ctx, label, W * 0.1, H * 0.21, S0 * 0.042)
      caption(H * 0.578, W * 0.84)
      const s = W * 0.32
      personWin(W * 0.5 - s / 2, H * 0.61, s, s, false, S0 * 0.012)
      break
    }
    case 'person-top': {
      paintBg('blur', 0.4)
      const ph = H * 0.58
      const sc = scratch('eb2b-ptop', W, ph)
      if (sc) {
        if (matted) {
          sc.g.fillStyle = '#d9d2c6'
          sc.g.fillRect(0, 0, W, ph)
        }
        portrait(sc.g, snap, face, 0, 0, W, ph, { faceFrac: 0.42, faceY: 0.5 })
        sc.g.globalCompositeOperation = 'destination-in'
        const g = sc.g.createLinearGradient(0, 0, 0, ph)
        g.addColorStop(0, 'rgba(0,0,0,1)')
        g.addColorStop(0.84, 'rgba(0,0,0,1)')
        g.addColorStop(1, 'rgba(0,0,0,0)')
        sc.g.fillStyle = g
        sc.g.fillRect(0, 0, W, ph)
        sc.g.globalCompositeOperation = 'source-over'
        ctx.save()
        ctx.globalAlpha = clamp01(kP * 2)
        ctx.drawImage(sc.c, 0, 0)
        ctx.restore()
      }
      caption(H * 0.617, W * 0.86)
      brollWin(W * 0.15, H * 0.668, W * 0.7, H * 0.254, S0 * 0.025)
      break
    }
    case 'person-full': {
      // 人物铺满（抠像层就只画人，原画面在下面）
      ctx.drawImage(snap, 0, 0)
      const g = ctx.createLinearGradient(0, H * 0.66, 0, H * 0.86)
      g.addColorStop(0, 'rgba(0,0,0,0)')
      g.addColorStop(1, 'rgba(0,0,0,0.88)')
      ctx.fillStyle = g
      ctx.fillRect(0, H * 0.66, W, H * 0.34)
      brollWin(W * 0.135, H * 0.585, W * 0.73, H * 0.255, S0 * 0.008, true, true)
      caption(H * 0.553, W * 0.6, { box: true, size: S0 * 0.048 })
      break
    }
    case 'pill': {
      brollFill(ctx, pict, snap, matted, 0, 0, W, H, 1)
      ctx.fillStyle = 'rgba(0,0,0,0.16)'
      ctx.fillRect(0, 0, W, H)
      const py = H * 0.7
      const ph = H * 0.175
      ctx.save()
      ctx.globalAlpha = kW
      ctx.fillStyle = 'rgba(255,255,255,0.3)'
      ctx.fill(rrPath(W * 0.135 + (1 - kW) * W * 0.4, py, W * 0.725 - (1 - kW) * W * 0.4, ph, ph / 2))
      ctx.restore()
      const r = ph * 0.53
      personWin(W * 0.745 - r, py + ph / 2 - r, r * 2, r * 2, true)
      if (lines.length && kT > 0) {
        const size = lines.reduce((s, ln) => Math.min(s, fit(ctx, ln, S0 * 0.056, W * 0.44, fam, 900)), S0 * 0.056)
        ctx.save()
        ctx.globalAlpha = kT
        lines.slice(0, 2).forEach((ln, i) =>
          line(ctx, ln, W * (0.57 - i * 0.015), py + ph * (lines.length > 1 ? 0.33 + i * 0.37 : 0.5), size, 'right', { fill: '#ffffff', family: fam, weight: 900, shadow: 'rgba(0,0,0,0.55)' })
        )
        ctx.restore()
      }
      break
    }
    case 'side': {
      paintBg('metal')
      if (lines.length && kT > 0) chapterTitle(ctx, lines[0], W / 2, H * 0.152, fit(ctx, lines[0], S0 * 0.09, W * 0.7), kT)
      personWin(W * 0.105, H * 0.32, W * 0.295, H * 0.225, false, S0 * 0.025)
      brollWin(W * 0.44, H * 0.24, W * 0.48, H * 0.37, S0 * 0.025, label.trim() !== '')
      break
    }
    case 'stagger': {
      paintBg('frost')
      brollWin(W * 0.345, H * 0.32, W * 0.595, H * 0.475, 0)
      personWin(W * 0.11, H * 0.085, W * 0.49, H * 0.245, false, 0)
      if (lines.length && kT > 0) {
        const txt = lines.join('')
        const size = Math.min(S0 * 0.15, (H * 0.36) / Math.max(1, Array.from(txt).length))
        ctx.save()
        ctx.globalAlpha = kT
        vline(ctx, txt, W * 0.2, H * 0.55, size, { fill: '#ffffff', family: 'serif', weight: 900, italic: true, shadow: 'rgba(40,40,50,0.55)', reveal: kT })
        ctx.restore()
      }
      break
    }
    case 'card': {
      paintBg('blur', 0.5)
      const r = W * 0.18
      personWin(W * 0.49 - r, H * 0.245 - r, r * 2, r * 2, true)
      const cx0 = W * 0.09
      const cy0 = H * 0.57
      const cw = W * 0.81
      const ch = H * 0.195
      popAt(ctx, cx0 + cw / 2, cy0 + ch / 2, kW, () => {
        const card = rrPath(cx0, cy0, cw, ch, S0 * 0.04)
        windowBase(ctx, card, { shadow: S0 * 0.03 })
        ctx.save()
        ctx.fillStyle = '#f5f2f3'
        ctx.fill(card)
        ctx.clip(card)
        brollFill(ctx, pict, snap, matted, cx0, cy0, cw * 0.38, ch, 1)
        ctx.restore()
        if (edge === 'glow') windowStroke(ctx, rrPath(cx0, cy0, cw * 0.38, ch, S0 * 0.04), rgbaOf(glow, 0.95), S0 * 0.005)
      })
      caption(cy0 + ch / 2, cw * 0.55, { x: cx0 + cw * 0.69, color: '#1a1a1a' })
      break
    }
    default: {
      // avatar-top
      paintBg('blur', 0.5)
      const r = W * 0.18
      personWin(W / 2 - r, H * 0.245 - r, r * 2, r * 2, true)
      caption(H * 0.41, W * 0.86)
      brollWin(W * 0.085, H * 0.525, W * 0.83, H * 0.3, S0 * 0.045)
      break
    }
  }
}

/** 章节标题：左实右渐隐（参考图 096–098） */
function chapterTitle(ctx: Ctx, text: string, cx: number, cy: number, size: number, k: number): void {
  const s = scratch('eb2b-chapter', size * Math.max(2, Array.from(text).length) * 1.3, size * 1.6)
  if (!s) return
  line(s.g, text, s.c.width / 2, s.c.height / 2, size, 'center', { fill: '#ffffff', weight: 900, shadow: 'rgba(0,0,0,0.35)' })
  s.g.globalCompositeOperation = 'destination-in'
  const g = s.g.createLinearGradient(0, 0, s.c.width, 0)
  g.addColorStop(0, 'rgba(0,0,0,1)')
  g.addColorStop(0.55, 'rgba(0,0,0,1)')
  g.addColorStop(0.92, 'rgba(0,0,0,0.05)')
  s.g.fillStyle = g
  s.g.fillRect(0, 0, s.c.width, s.c.height)
  s.g.globalCompositeOperation = 'source-over'
  ctx.save()
  ctx.globalAlpha *= k
  ctx.drawImage(s.c, cx - s.c.width / 2, cy - s.c.height / 2 - (1 - k) * size * 0.3)
  ctx.restore()
}

// ── fx-eb2-items 物品清单 ─────────────────────────────────────────────

const ITEM_PERSON: Record<string, string> = { tray: 'keep', badges: 'keep', top: 'keep', cards: 'dim', panel: 'blur', column: 'cutout', scatter: 'cutout', orbit: 'cutout' }
const ITEM_BG: Record<string, string> = { column: 'kraft', scatter: 'blur', orbit: 'blur' }
const CARD_GRADS: Array<[string, string]> = [
  ['#ff7300', '#ffa31f'],
  ['#c4502c', '#e6913c'],
  ['#f6ae1e', '#f8cf45'],
  ['#e2507a', '#f59ab3']
]
const ORBIT_INK = ['#c8202a', '#1f7f9a', '#f08aa6', '#e8a23a']

function eb2Items(work: HTMLCanvasElement, ctx: Ctx, box: Box, item: FxItem, v: MotionValues, tools: Eb2Tools): void {
  const { W, H, S: S0, land } = frameOf(work)
  const t = timeOf(item)
  const b0 = begin(work, ctx, box, item, tools, 'eb2-items')
  if (!b0) return
  const { snap, face, matted } = b0
  const layout = strParam(v, 'layout', 'tray')
  const names0 = listOf(strParam(v, 'names', ''))
  const names = (names0.length ? names0 : ['', '', '']).slice(0, 4)
  const n = Math.max(2, names.length)
  const ens = strParam(v, 'en', '').split('|').map((s) => s.trim())
  const icons = strParam(v, 'icons', '').split('|').map((s) => s.trim())
  const picts = pictsOf(v, tools, ['img', 'img2', 'img3', 'img4'])
  const st = stepper(strParam(v, 'times', ''), n, t)
  const inSec = Math.max(0.05, numParam(v, 'inSec', 0.45))
  const kOf = (i: number): number => clamp01((t - st.at(i)) / inSec)
  const accent = strParam(v, 'accent', '#ffa65a')
  const isOn = (i: number): boolean => st.active === i
  let person = strParam(v, 'person', 'auto')
  if (person === 'auto') person = ITEM_PERSON[layout] ?? 'keep'
  const bgPick = strParam(v, 'bg', 'auto')
  const bgKind = bgPick === 'auto' ? (ITEM_BG[layout] ?? 'blur') : bgPick
  const kBase = easeOutCubic(enterK(t, v, 0.4))
  // 底：人物怎么处理
  if (person === 'dim') {
    ctx.save()
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.fillStyle = `rgba(0,0,0,${(0.5 * kBase).toFixed(3)})`
    ctx.fillRect(0, 0, W, H)
    ctx.restore()
  } else if (person === 'blur') {
    clearWork(ctx, W, H)
    sourceBlur(ctx, W, H, null, snap, matted, 0.85, t)
  } else if (person === 'cutout') {
    clearWork(ctx, W, H)
    if (bgKind === 'blur') sourceBlur(ctx, W, H, null, snap, matted, 0.6, t)
    else backdrop(ctx, W, H, bgKind, snap, strParam(v, 'bgColor', '#14161c'), t, matted)
  }
  const nameOf = (i: number): string => names[i] ?? ''
  const label = (text: string, x: number, y: number, size: number, o: Partial<TextOpt> & { on?: boolean; align?: 'left' | 'center' | 'right' } = {}): void => {
    if (!text.trim()) return
    const on = o.on ?? false
    ctx.save()
    if (on) {
      ctx.translate(x, y)
      ctx.scale(1.12, 1.12)
      ctx.translate(-x, -y)
    }
    line(ctx, text, x, y, size, o.align ?? 'center', {
      fill: on ? accent : (o.fill ?? '#ffffff'),
      family: o.family ?? 'serif',
      weight: o.weight ?? 900,
      shadow: o.shadow ?? 'rgba(0,0,0,0.55)',
      stroke: o.stroke,
      strokeW: o.strokeW,
      italic: o.italic
    })
    ctx.restore()
  }
  /** 摆人物；抠像时返回画布上的脸框（缩放后的），没抠像返回 null */
  const personAt = (ax: number, ay: number, targetH: number, mode: string, card: [number, number, number, number]): Box | null => {
    if (person !== 'cutout') return null
    if (matted) return cutoutPerson(ctx, snap, face, ax, ay, targetH, mode, '#ffffff', S0, kBase)
    warnNoMatte('fx-eb2-items')
    personCard(ctx, snap, face, card[0], card[1], card[2], card[3], S0, kBase)
    return null
  }
  const spread = (i: number, span: number): number => W * (0.5 + (i - (n - 1) / 2) * span)
  switch (layout) {
    case 'badges': {
      const span = n > 3 ? 0.22 : 0.255
      const r = Math.min(S0 * 0.1, W * span * 0.42)
      const cy = land ? H * 0.2 : H * 0.15
      for (let i = 0; i < n; i += 1) {
        const k = kOf(i)
        const cx = spread(i, span)
        popAt(ctx, cx, cy, k, () => {
          ctx.save()
          ctx.fillStyle = 'rgba(181,163,146,0.72)'
          ctx.fill(circlePath(cx, cy, r))
          ctx.setLineDash([S0 * 0.014, S0 * 0.009])
          ctx.strokeStyle = '#ffffff'
          ctx.lineWidth = S0 * 0.004
          ctx.stroke(circlePath(cx, cy, r))
          ctx.restore()
          itemArt(ctx, picts[i], icons[i] ?? '', cx - r * 0.8, cy - r * 0.8, r * 1.6, r * 1.6, i)
        })
        if (k > 0) label(nameOf(i), cx, cy + r + S0 * 0.045, S0 * 0.045, { on: isOn(i) })
      }
      break
    }
    case 'column': {
      personAt(W * 0.2, H * 1.0, H * 0.62, 'dash', [W * 0.04, H * 0.52, W * 0.34, H * 0.36])
      const step = n > 3 ? 0.17 : 0.215
      const artH = H * (land ? 0.19 : 0.16)
      for (let i = 0; i < n; i += 1) {
        const k = kOf(i)
        const y = H * (0.13 + i * step)
        popAt(ctx, W * 0.47, y, k, () => itemArt(ctx, picts[i], icons[i] ?? '', W * 0.3, y - artH / 2, W * 0.32, artH, i))
        if (k <= 0) continue
        ctx.save()
        ctx.globalAlpha = clamp01(k * 2)
        const size = fit(ctx, nameOf(i), S0 * (land ? 0.09 : 0.075), W * 0.33, 'serif', 900)
        label(nameOf(i), W * 0.64, y - size * 0.25, size, { align: 'left', on: isOn(i) })
        if (ens[i]) label(ens[i], W * 0.64, y + size * 0.62, fit(ctx, ens[i], size * 0.5, W * 0.33, 'serif', 600), { align: 'left', fill: '#f4e79a', weight: 600 })
        ctx.restore()
      }
      break
    }
    case 'cards': {
      const gap = W * (land ? 0.018 : 0.025)
      const span = land ? 0.7 : 0.94
      const cw = (W * span - gap * (n - 1)) / n
      const y0 = land ? H * 0.16 : H * 0.27
      const ch = land ? H * 0.56 : H * 0.29
      for (let i = 0; i < n; i += 1) {
        const k = kOf(i)
        if (k <= 0) continue
        const x = W * (1 - span) * 0.5 + i * (cw + gap)
        const [c0, c1] = CARD_GRADS[i % CARD_GRADS.length]
        const e = easeOutBack(k)
        ctx.save()
        ctx.globalAlpha = clamp01(k * 2.5)
        ctx.translate(0, (1 - e) * H * 0.08)
        if (isOn(i)) {
          ctx.translate(x + cw / 2, y0 + ch / 2)
          ctx.scale(1.06, 1.06)
          ctx.translate(-(x + cw / 2), -(y0 + ch / 2))
        }
        const card = rrPath(x, y0, cw, ch, S0 * 0.02)
        ctx.save()
        ctx.shadowColor = 'rgba(0,0,0,0.4)'
        ctx.shadowBlur = S0 * 0.025
        const g = ctx.createLinearGradient(x, y0, x, y0 + ch)
        g.addColorStop(0, c0)
        g.addColorStop(1, c1)
        ctx.fillStyle = g
        ctx.fill(card)
        ctx.restore()
        windowStroke(ctx, card, 'rgba(255,255,255,0.55)', S0 * 0.003)
        ctx.save()
        ctx.setLineDash([S0 * 0.01, S0 * 0.007])
        windowStroke(ctx, rrPath(x + S0 * 0.012, y0 + S0 * 0.012, cw - S0 * 0.024, ch - S0 * 0.024, S0 * 0.012), '#ffffff', S0 * 0.0028)
        ctx.restore()
        const fam = ['serif', 'sans', 'serif'][i % 3]
        const ink = i % 3 === 2 ? '#e3201b' : '#ffffff'
        const size = fit(ctx, nameOf(i), S0 * 0.068, cw * 0.82, fam, 900)
        line(ctx, nameOf(i), x + cw / 2, y0 + ch * 0.15, size, 'center', { fill: ink, family: fam, weight: i % 3 === 0 ? 500 : 900, shadow: ink === '#ffffff' ? 'rgba(0,0,0,0.35)' : undefined })
        if (ens[i]) line(ctx, ens[i], x + cw / 2, y0 + ch * 0.28, fit(ctx, ens[i], size * 0.48, cw * 0.86, 'serif', 600), 'center', { fill: ink, family: 'serif', weight: 600, italic: true })
        itemArt(ctx, picts[i], icons[i] ?? '', x + cw * 0.1, y0 + ch * 0.38, cw * 0.8, ch * 0.56, i)
        // 卡下灰胶囊
        const ph = S0 * 0.075
        const py = y0 + ch + S0 * 0.02 + ph / 2
        const pw = cw * 0.72
        ctx.fillStyle = 'rgba(140,140,140,0.75)'
        ctx.fill(rrPath(x + (cw - pw) / 2, py - ph / 2, pw, ph, ph / 2))
        const pillTxt = Array.from(nameOf(i)).join(' ')
        line(ctx, pillTxt, x + cw / 2, py, fit(ctx, pillTxt, ph * 0.56, pw * 0.86, 'serif', 800), 'center', { fill: '#ffffff', family: 'serif', weight: 800, shadow: 'rgba(0,0,0,0.4)' })
        ctx.restore()
      }
      break
    }
    case 'panel': {
      const px = W * 0.145
      const py = land ? H * 0.12 : H * 0.25
      const pw = W * 0.71
      const ph = land ? H * 0.76 : H * (0.13 + 0.125 * n)
      ctx.save()
      ctx.globalAlpha = kBase
      const panel = rrPath(px, py, pw, ph, S0 * 0.025)
      ctx.fillStyle = 'rgba(0,0,0,0.12)'
      ctx.fill(panel)
      ctx.setLineDash([S0 * 0.02, S0 * 0.012])
      windowStroke(ctx, panel, '#ffffff', S0 * 0.003)
      ctx.restore()
      for (let i = 0; i < n; i += 1) {
        const k = kOf(i)
        if (k <= 0) continue
        const cy = py + (ph * (i + 0.5)) / n
        const sq = Math.min(pw * 0.27, (ph / n) * 0.78)
        const sx = px + pw * 0.12
        popAt(ctx, sx + sq / 2, cy, k, () => {
          const p = rrPath(sx, cy - sq / 2, sq, sq, S0 * 0.02)
          ctx.fillStyle = '#a88672'
          ctx.fill(p)
          windowStroke(ctx, p, '#ffffff', S0 * 0.005)
          itemArt(ctx, picts[i], icons[i] ?? '', sx + sq * 0.1, cy - sq * 0.4, sq * 0.8, sq * 0.8, i)
        })
        const size = fit(ctx, nameOf(i), S0 * 0.085, pw * 0.5, 'kuaile', 400)
        ctx.save()
        ctx.globalAlpha = clamp01(k * 2)
        label(nameOf(i), px + pw * 0.68, cy, size, { family: 'kuaile', weight: 400, fill: '#f8f7d1', stroke: '#5a3a28', strokeW: size * 0.06, shadow: 'rgba(0,0,0,0.35)', on: isOn(i) })
        ctx.restore()
      }
      break
    }
    case 'scatter': {
      const spots: Array<[number, number]> = land
        ? [
          [0.18, 0.3],
          [0.82, 0.32],
          [0.2, 0.72],
          [0.8, 0.74]
        ]
        : [
          [0.25, 0.22],
          [0.75, 0.33],
          [0.44, 0.87],
          [0.82, 0.62]
        ]
      const iw = land ? W * 0.2 : W * 0.36
      const ih = land ? H * 0.32 : H * 0.15
      const at = (i: number): [number, number] => {
        const [fx, fy] = spots[i % spots.length]
        return [W * fx, H * fy]
      }
      const art = (i: number): void => {
        const k = kOf(i)
        if (k <= 0) return
        const [cx, cy] = at(i)
        popAt(ctx, cx, cy, k, () => itemArt(ctx, picts[i], icons[i] ?? '', cx - iw / 2, cy - ih / 2, iw, ih, i))
      }
      // 前两样在人后，第三样压在人前腰腹（参考图 022 的盘子），名字最后统一画在最上层
      for (let i = 0; i < n; i += 1) if (i !== 2) art(i)
      const pFace = personAt(W * 0.47, H * 1.0, H * 0.56, 'solid', [W * 0.29, H * 0.42, W * 0.4, H * 0.32])
      if (n > 2) art(2)
      for (let i = 0; i < n; i += 1) {
        if (kOf(i) <= 0) continue
        const [cx, cy] = at(i)
        // 人前那样（竖屏）名字放在物品上方落在胸口；半身近景时上方就是下巴，改放物品下方
        const above = i === 2 && !land && !(pFace && cy - ih * 0.62 < pFace.y + pFace.h * 1.25)
        const dy = above ? -ih * 0.62 : ih * 0.58
        label(nameOf(i), cx, cy + dy, S0 * 0.055, { on: isOn(i) })
      }
      break
    }
    case 'orbit': {
      const spots: Array<[number, number, number]> = [
        [0.45, 0.22, 0.2],
        [0.8, 0.36, 0.17],
        [0.21, 0.46, 0.18],
        [0.79, 0.6, 0.15]
      ]
      for (let i = 0; i < n; i += 1) {
        const k = kOf(i)
        const [fx, fy, fr] = spots[i % spots.length]
        const cx = W * fx
        const cy = H * fy
        const r = (land ? H * 0.6 : W) * fr
        popAt(ctx, cx, cy, k, () => {
          ctx.save()
          ctx.shadowColor = 'rgba(0,0,0,0.35)'
          ctx.shadowBlur = S0 * 0.025
          ctx.fillStyle = '#e9e2d4'
          ctx.fill(circlePath(cx, cy, r))
          ctx.restore()
          ctx.save()
          ctx.clip(circlePath(cx, cy, r))
          if (picts[i]) cover(ctx, picts[i] as Pict, cx - r, cy - r, r * 2, r * 2)
          else itemArt(ctx, null, icons[i] ?? '', cx - r * 0.75, cy - r * 0.75, r * 1.5, r * 1.5, i)
          ctx.restore()
          windowStroke(ctx, circlePath(cx, cy, r), '#ffffff', S0 * 0.003)
          const size = fit(ctx, nameOf(i), r * 0.5, r * 1.6, 'serif', 900)
          line(ctx, nameOf(i), cx, cy, size, 'center', { fill: isOn(i) ? accent : ORBIT_INK[i % ORBIT_INK.length], family: 'serif', weight: 900, stroke: 'rgba(255,255,255,0.85)', strokeW: size * 0.05 })
        })
      }
      personAt(W * 0.5, H * 1.0, H * 0.6, 'rough', [W * 0.28, H * 0.55, W * 0.44, H * 0.4])
      break
    }
    case 'top': {
      const g = ctx.createLinearGradient(0, 0, 0, H * 0.36)
      g.addColorStop(0, `rgba(0,0,0,${0.9 * kBase})`)
      g.addColorStop(1, 'rgba(0,0,0,0)')
      ctx.fillStyle = g
      ctx.fillRect(0, 0, W, H * 0.36)
      const span = n > 3 ? 0.23 : 0.29
      const colW = W * span
      for (let i = 0; i < n; i += 1) {
        const k = kOf(i)
        if (k <= 0) continue
        const cx = spread(i, span)
        popAt(ctx, cx, H * 0.29, k, () => itemArt(ctx, picts[i], icons[i] ?? '', cx - colW * 0.38, H * 0.235, colW * 0.76, H * 0.1, i))
        const on = st.active < 0 || isOn(i)
        const size = fit(ctx, nameOf(i), S0 * (on && st.active >= 0 ? 0.075 : 0.062), colW * 0.95, 'sans', 900)
        ctx.save()
        ctx.globalAlpha = clamp01(k * 2)
        line(
          ctx,
          nameOf(i),
          cx,
          H * 0.2,
          size,
          'center',
          on ? { fill: '#ffffff', weight: 900, stroke: '#111111', strokeW: size * 0.04 } : { fill: 'rgba(0,0,0,0)', weight: 900, stroke: '#ffffff', strokeW: size * 0.025 }
        )
        ctx.restore()
      }
      break
    }
    default: {
      // tray 胸前半透明虚线托盘
      const x0 = land ? W * 0.2 : W * 0.09
      const y0 = land ? H * 0.56 : H * 0.63
      const cw = land ? W * 0.6 : W * 0.82
      const ch = land ? H * 0.36 : H * 0.22
      ctx.save()
      ctx.globalAlpha = kBase
      ctx.translate(0, (1 - kBase) * S0 * 0.05)
      const tray = rrPath(x0, y0, cw, ch, S0 * 0.03)
      ctx.fillStyle = 'rgba(255,255,255,0.22)'
      ctx.fill(tray)
      ctx.setLineDash([S0 * 0.016, S0 * 0.01])
      windowStroke(ctx, tray, '#f3e98a', S0 * 0.004)
      ctx.restore()
      const colW = cw / n
      for (let i = 0; i < n; i += 1) {
        const k = kOf(i)
        if (k <= 0) continue
        const cx = x0 + colW * (i + 0.5)
        label(nameOf(i), cx, y0 + ch * 0.2, fit(ctx, nameOf(i), S0 * 0.05, colW * 0.9, 'sans', 900), { family: 'sans', on: isOn(i) })
        popAt(ctx, cx, y0 + ch * 0.64, k, () => itemArt(ctx, picts[i], icons[i] ?? '', cx - colW * 0.4, y0 + ch * 0.36, colW * 0.8, ch * 0.56, i))
      }
      break
    }
  }
}

// ── fx-eb2-layers 人后图形 ────────────────────────────────────────────

/** 硬投影大字（竖排）：先画偏移的深色一份，再画本色 */
function hardVertical(ctx: Ctx, text: string, x: number, y: number, size: number, fill: string, shade: string, reveal: number): void {
  const off = size * 0.07
  vline(ctx, text, x + off, y + off, size, { fill: shade, family: 'round', weight: 900, reveal })
  vline(ctx, text, x, y, size, { fill, family: 'round', weight: 900, reveal })
}

type Card = { cx: number; cy: number; w: number; h: number; rot: number; back: boolean }

function eb2Layers(work: HTMLCanvasElement, ctx: Ctx, box: Box, item: FxItem, v: MotionValues, tools: Eb2Tools): void {
  const { W, H, S: S0, land } = frameOf(work)
  const t = timeOf(item)
  const b0 = begin(work, ctx, box, item, tools, 'eb2-layers')
  if (!b0) return
  const { snap, face, matted } = b0
  const layout = strParam(v, 'layout', 'numbers')
  let person = strParam(v, 'person', 'auto')
  if (person === 'auto') person = layout === 'photos' || layout === 'triptych' ? 'cutout' : 'keep'
  const items = strParam(v, 'items', '').split('|').map((s) => s.trim())
  const ens = strParam(v, 'en', '').split('|').map((s) => s.trim())
  const picts = pictsOf(v, tools, ['img', 'img2', 'img3', 'img4'])
  const stag = numParam(v, 'stagger', 0.15)
  const kOf = (i: number): number => enterK(t, v, 0.5, i * stag)
  const back: Array<() => void> = []
  const front: Array<() => void> = []
  const photoCard = (c: Card, i: number, word: string, vertical = false): void => {
    const k = kOf(i)
    if (k <= 0) return
    const e = easeOutBack(k)
    ctx.save()
    ctx.globalAlpha *= clamp01(k * 2.5)
    ctx.translate(W * c.cx, H * c.cy)
    ctx.rotate(c.rot * e)
    ctx.scale(0.6 + 0.4 * e, 0.6 + 0.4 * e)
    const w = W * c.w
    const h = H * c.h
    const bw = S0 * 0.007
    ctx.save()
    ctx.shadowColor = 'rgba(0,0,0,0.35)'
    ctx.shadowBlur = S0 * 0.02
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(-w / 2 - bw, -h / 2 - bw, w + bw * 2, h + bw * 2)
    ctx.restore()
    ctx.save()
    ctx.beginPath()
    ctx.rect(-w / 2, -h / 2, w, h)
    ctx.clip()
    brollFill(ctx, picts[i % 4], snap, matted, -w / 2, -h / 2, w, h, i)
    ctx.restore()
    if (word.trim()) {
      const size = vertical ? Math.min(w * 0.42, (h * 0.8) / Math.max(1, Array.from(word).length)) : fit(ctx, word, S0 * 0.06, w * 0.85)
      if (vertical) vline(ctx, word, 0, 0, size, { fill: '#ffffff', weight: 900, shadow: 'rgba(0,0,0,0.6)' })
      else line(ctx, word, 0, 0, size, 'center', { fill: '#ffffff', weight: 900, shadow: 'rgba(0,0,0,0.6)' })
    }
    ctx.restore()
  }
  if (layout === 'numbers') {
    const cw = W * 0.43
    const chh = land ? H * 0.16 : H * 0.11
    const spots: Array<[number, number]> = [
      [0.06, land ? 0.12 : 0.155],
      [0.51, land ? 0.12 : 0.15],
      [0.06, land ? 0.34 : 0.345],
      [0.51, land ? 0.34 : 0.345]
    ]
    const color = strParam(v, 'cardColor', '#c04ad8')
    spots.forEach(([fx, fy], i) =>
      back.push(() => {
        const k = kOf(i)
        if (k <= 0) return
        const x = W * fx
        const y = H * fy
        ctx.save()
        ctx.globalAlpha *= clamp01(k * 2.5)
        ctx.translate(x + cw / 2, y + chh / 2)
        const e = easeOutBack(k)
        ctx.scale(e, e)
        ctx.translate(-(x + cw / 2), -(y + chh / 2))
        const p = rrPath(x, y, cw, chh, S0 * 0.006)
        const g = ctx.createLinearGradient(x, y, x + cw, y + chh)
        g.addColorStop(0, color)
        g.addColorStop(1, rgbaOf(color, 0.72))
        ctx.fillStyle = g
        ctx.fill(p)
        windowStroke(ctx, p, '#ffffff', S0 * 0.003)
        const num = String(4 - i)
        line(ctx, num, x + cw * 0.15, y + chh / 2, chh * 0.72, 'center', { fill: '#f6c8f7', weight: 900 })
        const txt = items[i] ?? ''
        if (txt) line(ctx, txt, x + cw * 0.3, y + chh / 2, fit(ctx, txt, chh * 0.32, cw * 0.62), 'left', { fill: '#ffffff', weight: 900, shadow: 'rgba(60,0,70,0.4)' })
        else {
          ctx.fillStyle = '#f6c8f7'
          ctx.fill(rrPath(x + cw * 0.3, y + chh * 0.3, cw * 0.55, chh * 0.16, chh * 0.08))
          ctx.fill(rrPath(x + cw * 0.3, y + chh * 0.58, cw * 0.38, chh * 0.1, chh * 0.05))
        }
        ctx.restore()
      })
    )
    const title = strParam(v, 'title', '')
    if (title.trim())
      front.push(() => {
        const k = easeOutCubic(enterK(t, v, 0.5, 0.45))
        if (k <= 0) return
        const nch = Array.from(title).length
        const size = Math.min(S0 * 0.13, (H * 0.36) / Math.max(1, nch))
        ctx.save()
        ctx.globalAlpha *= k
        // 横屏卡片区更高，标题往下挪，别压住右下卡
        hardVertical(ctx, title, W * (land ? 0.86 : 0.8), H * (land ? 0.73 : 0.655), size, strParam(v, 'titleColor', '#b38cf2'), '#2a1036', k)
        ctx.restore()
      })
  } else if (layout === 'photos') {
    const cards: Card[] = [
      { cx: 0.5, cy: 0.24, w: 0.575, h: 0.235, rot: -0.02, back: true },
      { cx: 0.27, cy: 0.38, w: 0.3, h: 0.3, rot: -0.22, back: true },
      { cx: 0.71, cy: 0.52, w: 0.3, h: 0.32, rot: 0.17, back: true }
    ]
      // 左边那张先画（压在最下面），顶上那张最后画
      ;[1, 2, 0].forEach((ci) => back.push(() => photoCard(cards[ci], ci, items[ci] || '“排版”', ci === 1)))
  } else if (layout === 'triptych') {
    // 竖屏按参考图 029；横屏画面矮，三张卡加高、收窄，保持竖构图
    const tri = land ? { x0: 0.285, dx: 0.215, cy: 0.235, w: 0.2, h: 0.38 } : { x0: 0.2425, dx: 0.2425, cy: 0.211, w: 0.228, h: 0.19 }
    for (let i = 0; i < 3; i += 1) back.push(() => photoCard({ cx: tri.x0 + i * tri.dx, cy: tri.cy, w: tri.w, h: tri.h, rot: 0, back: true }, i, items[i] ?? ''))
  } else if (layout === 'tops') {
    const gap = W * 0.012
    const cw = (W - gap * 4) / 3
    const y0 = H * 0.03
    const ch = H * 0.3
    for (let i = 0; i < 3; i += 1)
      back.push(() => {
        const k = kOf(i)
        if (k <= 0) return
        const x = gap + i * (cw + gap)
        const e = easeOutCubic(k)
        ctx.save()
        ctx.globalAlpha *= e
        ctx.translate(0, (1 - e) * -H * 0.06)
        const p = rrPath(x, y0, cw, ch, S0 * 0.02)
        ctx.save()
        ctx.clip(p)
        brollFill(ctx, picts[i], snap, matted, x, y0, cw, ch, i)
        const g = ctx.createLinearGradient(0, y0 + ch * 0.4, 0, y0 + ch)
        g.addColorStop(0, 'rgba(0,0,0,0)')
        g.addColorStop(1, 'rgba(0,0,0,0.5)')
        ctx.fillStyle = g
        ctx.fillRect(x, y0, cw, ch)
        ctx.restore()
        const word = items[i] || ['火锅', '烧烤', '龙虾'][i]
        const size = Math.min(cw * 0.42, (ch * 0.62) / Math.max(1, Array.from(word).length))
        vline(ctx, word, x + cw / 2, y0 + ch * 0.45, size, { fill: '#ffffff', weight: 900, shadow: 'rgba(0,0,0,0.6)', reveal: k })
        if (ens[i]) line(ctx, ens[i], x + cw / 2, y0 + ch * 0.9, size * 0.28, 'center', { fill: '#ffffff', weight: 700 })
        ctx.restore()
      })
  } else {
    // cloud：人物周围漂着的照片卡，分人前 / 人后两层
    const spots: Array<[number, number, number, number, boolean]> = land
      ? [
        [0.405, 0.295, 0.05, 0.23, true],
        [0.695, 0.315, 0.11, 0.29, true],
        [0.855, 0.49, 0.13, 0.36, true],
        [0.205, 0.405, 0.11, 0.27, false],
        [0.15, 0.625, 0.12, 0.33, false],
        [0.3, 0.8, 0.14, 0.36, false],
        [0.57, 0.82, 0.14, 0.37, false]
      ]
      : [
        [0.2, 0.27, 0.24, 0.14, true],
        [0.8, 0.3, 0.24, 0.14, true],
        [0.5, 0.11, 0.26, 0.12, true],
        [0.16, 0.56, 0.26, 0.16, false],
        [0.84, 0.6, 0.26, 0.16, false],
        [0.25, 0.82, 0.3, 0.18, false],
        [0.76, 0.85, 0.28, 0.17, false]
      ]
    spots.forEach(([fx, fy, fw, fh, isBack], i) => {
      const draw = (): void => {
        const k = kOf(i)
        if (k <= 0) return
        const e = easeOutBack(k)
        const cx = W * fx + Math.sin(t * 0.9 + i * 1.7) * S0 * 0.008
        const cy = H * fy + Math.cos(t * 0.8 + i * 2.3) * S0 * 0.01
        const w = W * fw
        const h = H * fh
        // 没抠像时卡片只能压在人前，压到脸上的那几张不画
        if (!matted && hitsFace(face, cx - w / 2, cy - h / 2, w, h)) return
        const turn = (hash(i * 3.3) - 0.5) * 0.9 + Math.sin(t * 0.5 + i) * 0.08
        ctx.save()
        ctx.globalAlpha *= clamp01(k * 2.5) * (isBack ? 0.92 : 1)
        ctx.translate(cx, cy)
        ctx.transform(Math.cos(turn) * e, Math.sin(turn) * 0.12 * e, 0, e, 0, 0)
        if (isBack) ctx.filter = `blur(${(S0 * 0.0015).toFixed(1)}px)`
        const p = rrPath(-w / 2, -h / 2, w, h, Math.min(w, h) * 0.1)
        ctx.save()
        ctx.shadowColor = 'rgba(0,0,0,0.35)'
        ctx.shadowBlur = S0 * 0.02
        ctx.fillStyle = '#ffffff'
        ctx.fill(rrPath(-w / 2 - S0 * 0.003, -h / 2 - S0 * 0.003, w + S0 * 0.006, h + S0 * 0.006, Math.min(w, h) * 0.1))
        ctx.restore()
        ctx.save()
        ctx.clip(p)
        brollFill(ctx, picts[i % 4], snap, matted, -w / 2, -h / 2, w, h, i)
        ctx.restore()
        ctx.restore()
      }
        ; (isBack ? back : front).push(draw)
    })
  }
  if (matted) {
    clearWork(ctx, W, H)
    if (person === 'cutout') sourceBlur(ctx, W, H, null, snap, true, 0.75, t)
    for (const f of back) f()
    if (person === 'cutout') cutoutPerson(ctx, snap, face, W * 0.38, H * 1.0, H * 0.62, 'none', '#ffffff', S0, easeOutCubic(enterK(t, v, 0.5)))
    else {
      ctx.save()
      ctx.setTransform(1, 0, 0, 1, 0, 0)
      ctx.drawImage(snap, 0, 0)
      ctx.restore()
    }
    for (const f of front) f()
    return
  }
  warnNoMatte('fx-eb2-layers')
  // 没抠像：编号卡、顶部竖卡原本要压在脸上，退成「虚化底 + 人像窗」，卡片不挡脸
  if (person === 'cutout' || layout === 'numbers' || layout === 'tops') {
    clearWork(ctx, W, H)
    sourceBlur(ctx, W, H, null, snap, false, 0.8, t)
    for (const f of back) f()
    const px = layout === 'tops' ? 0.27 : 0.08
    personCard(ctx, snap, face, W * px, H * 0.56, W * 0.46, H * 0.38, S0, easeOutCubic(enterK(t, v, 0.5)))
  } else for (const f of back) f()
  for (const f of front) f()
}

/** 矩形 (x,y,w,h) 是否压到脸（脸框往上留出头发、往下留到下巴） */
function hitsFace(face: Box, x: number, y: number, w: number, h: number): boolean {
  const fx0 = face.x - face.w * 0.2
  const fx1 = face.x + face.w * 1.2
  const fy0 = face.y - face.h * 0.45
  const fy1 = face.y + face.h * 1.1
  return x < fx1 && x + w > fx0 && y < fy1 && y + h > fy0
}

// ── fx-eb2-doc 文档讲解 ───────────────────────────────────────────────

const MARKERS: Record<string, string> = { blue: 'rgba(120,190,240,0.55)', orange: 'rgba(255,122,26,0.75)', yellow: 'rgba(255,226,60,0.6)' }

/** 文档：有截图用截图，没有画一张示意文件（标题 + 灰色文字行 + 蓝色链接 + 红章），按 seed 缓存 */
function docSource(pict: Pict | null, seed: number): Pict | null {
  if (pict) return pict
  const w = 720
  const h = 960
  const s = scratch(`eb2b-doc-${seed % 4}`, w, h)
  if (!s) return null
  const g = s.g
  g.fillStyle = '#fbfbf8'
  g.fillRect(0, 0, w, h)
  g.fillStyle = '#2a2a2a'
  g.fillRect(w * 0.08, h * 0.06, w * (0.5 + hash(seed) * 0.3), h * 0.03)
  g.fillStyle = '#8a8a8a'
  g.fillRect(w * 0.08, h * 0.11, w * 0.28, h * 0.012)
  let y = h * 0.16
  let i = 0
  while (y < h * 0.94) {
    const para = hash(seed * 3.1 + i * 0.7) > 0.86
    if (para) y += h * 0.025
    const len = 0.55 + hash(seed + i * 1.37) * 0.37
    g.fillStyle = '#9b9b9b'
    g.fillRect(w * 0.08, y, w * 0.84 * len, h * 0.011)
    if (hash(seed * 1.9 + i) > 0.82) {
      g.fillStyle = '#3b6fd8'
      g.fillRect(w * (0.12 + hash(i) * 0.4), y, w * 0.14, h * 0.011)
    }
    y += h * 0.032
    i += 1
  }
  g.strokeStyle = 'rgba(210,40,40,0.75)'
  g.lineWidth = w * 0.008
  g.beginPath()
  g.arc(w * 0.8, h * 0.12, w * 0.07, 0, TAU)
  g.stroke()
  return { img: s.c, iw: w, ih: h }
}

function paper(ctx: Ctx, src: Pict | null, x: number, y: number, w: number, h: number, S0: number, o: { gray?: boolean; shadow?: boolean } = {}): void {
  if (!src || w < 2 || h < 2) return
  ctx.save()
  if (o.shadow !== false) {
    ctx.shadowColor = 'rgba(0,0,0,0.45)'
    ctx.shadowBlur = S0 * 0.025
    ctx.shadowOffsetY = S0 * 0.008
  }
  ctx.fillStyle = '#fbfbf8'
  ctx.fillRect(x, y, w, h)
  ctx.restore()
  ctx.save()
  ctx.beginPath()
  ctx.rect(x, y, w, h)
  ctx.clip()
  if (o.gray) ctx.filter = 'grayscale(1) brightness(0.62) contrast(0.9)'
  cover(ctx, src, x, y, w, h, 0.5, 0)
  ctx.restore()
}

/** 一行字里 **数字** 换颜色并放大（参考图 130「支付 54000 元补偿金」） */
function mixedLine(ctx: Ctx, text: string, cx: number, cy: number, size: number, maxW: number, accent: string, scale = 1.65): void {
  const parts: Array<{ s: string; hi: boolean }> = []
  text.split('**').forEach((s, i) => {
    if (s) parts.push({ s, hi: i % 2 === 1 })
  })
  const widthAt = (sz: number): number =>
    parts.reduce((sum, p) => {
      setFont(ctx, p.hi ? sz * scale : sz, { family: 'sans', weight: 900 })
      return sum + ctx.measureText(p.s).width
    }, 0)
  let sz = size
  const w0 = widthAt(sz)
  if (w0 > maxW) sz *= maxW / w0
  let x = cx - widthAt(sz) / 2
  for (const p of parts) {
    const s = p.hi ? sz * scale : sz
    setFont(ctx, s, { family: 'sans', weight: 900 })
    const w = ctx.measureText(p.s).width
    line(ctx, p.s, x, cy, s, 'left', { fill: p.hi ? accent : '#ffffff', weight: 900, shadow: 'rgba(0,0,0,0.6)' })
    x += w
  }
}

/** 外圈揉皱纸边框（参考图 129–137 的案件纪实外壳） */
function kraftFrame(ctx: Ctx, W: number, H: number, S0: number): void {
  const m = S0 * 0.028
  const inner = rrPath(m, m * 1.1, W - m * 2, H - m * 2.2, S0 * 0.018)
  const ringP = new Path2D()
  ringP.rect(0, 0, W, H)
  ringP.addPath(inner)
  ctx.save()
  ctx.clip(ringP, 'evenodd')
  backdrop(ctx, W, H, 'kraft', null, '#000', 0, true)
  ctx.strokeStyle = 'rgba(90,60,30,0.18)'
  ctx.lineWidth = Math.max(1, S0 * 0.0015)
  for (let i = 0; i < 40; i += 1) {
    const x = hash(i * 2.1) * W
    const y = hash(i * 4.3) * H
    ctx.beginPath()
    ctx.moveTo(x, y)
    ctx.lineTo(x + (hash(i * 7.7) - 0.5) * S0 * 0.2, y + (hash(i * 5.5) - 0.5) * S0 * 0.2)
    ctx.stroke()
  }
  ctx.restore()
  ctx.save()
  ctx.shadowColor = 'rgba(0,0,0,0.5)'
  ctx.shadowBlur = S0 * 0.02
  windowStroke(ctx, inner, 'rgba(40,30,20,0.6)', S0 * 0.002)
  ctx.restore()
}

function docAvatar(ctx: Ctx, snap: HTMLCanvasElement, face: Box, cx: number, cy: number, r: number, S0: number, k: number, matted: boolean): void {
  popAt(ctx, cx, cy, k, () => {
    ctx.save()
    ctx.shadowColor = 'rgba(0,0,0,0.45)'
    ctx.shadowBlur = S0 * 0.03
    ctx.fillStyle = '#e8e2d8'
    ctx.fill(circlePath(cx, cy, r + S0 * 0.004))
    ctx.restore()
    portrait(ctx, snap, face, cx - r, cy - r, r * 2, r * 2, { circle: true, faceFrac: 0.42, backing: matted ? '#d9d2c6' : undefined })
  })
}

function eb2Doc(work: HTMLCanvasElement, ctx: Ctx, box: Box, item: FxItem, v: MotionValues, tools: Eb2Tools): void {
  const { W, H, S: S0, land } = frameOf(work)
  const t = timeOf(item)
  const dur = Math.max(0.5, item.duration ?? 6)
  const b0 = begin(work, ctx, box, item, tools, 'eb2-doc')
  if (!b0) return
  const { snap, face, matted } = b0
  const layout = strParam(v, 'layout', 'tilt')
  const raw = pictsOf(v, tools, ['img', 'img2', 'img3'])
  const docs = [0, 1, 2].map((i) => docSource(raw[i] ?? raw[0] ?? null, i + 1))
  const k = easeOutCubic(enterK(t, v, 0.6))
  /**
   * 文件先正着入场（不歪），入完场开始划重点时才歪过去：tiltAt 秒起荧光笔开始划，同时用 0.5 秒歪到位。
   * 不填 tiltAt = 入场一结束就开始（入场时长 inSec）。只管会歪的两种（tilt / zoom），纸堆那几种本来就是散着的。
   */
  const inEnd = Math.max(0, numParam(v, 'inSec', 0.6))
  const hiAt = Math.max(inEnd, numParam(v, 'tiltAt', 0) || inEnd)
  const kHi = easeOutCubic(clamp01((t - hiAt) / 0.7))
  const kTilt = easeInOut(clamp01((t - hiAt) / 0.5))
  const kP = enterK(t, v, 0.45, 0.25)
  const rows = timesOf(strParam(v, 'rows', '0.32, 0.46')).filter((r) => r <= 1)
  const marker = MARKERS[strParam(v, 'marker', 'blue')] ?? MARKERS.blue
  const personMode = strParam(v, 'person', 'avatar')
  const titleRaw = strParam(v, 'title', '')
  clearWork(ctx, W, H)
  const bgKind = strParam(v, 'bg', 'grid')
  backdrop(ctx, W, H, bgKind === 'dark' ? 'color' : bgKind, snap, '#0b0b0d', t, true)
  const person = (ax: number, ay: number, targetH: number, avatar: [number, number, number]): void => {
    if (personMode === 'none') return
    if (personMode === 'cutout' && matted) cutoutPerson(ctx, snap, face, ax, ay, targetH, layout === 'zoom' ? 'dash' : 'none', '#ffffff', S0, kP)
    else docAvatar(ctx, snap, face, avatar[0], avatar[1], avatar[2], S0, kP, matted)
  }
  const titles = (y1: number, y2: number, cx = W / 2, maxW = W * 0.88): void => {
    const parts = titleRaw.split('|').map((s) => s.trim()).filter(Boolean)
    if (!parts.length) return
    const kT = easeOutCubic(enterK(t, v, 0.5, 0.3))
    ctx.save()
    ctx.globalAlpha = kT
    if (parts[0]) mixedLine(ctx, parts[0], cx, y1, S0 * 0.07, maxW * 0.98, '#f0303a')
    if (parts[1]) mixedLine(ctx, parts[1], cx, y2, S0 * 0.06, maxW, '#f0303a')
    ctx.restore()
  }
  const hiRows = (x: number, y: number, w: number, h: number, band = 0.032): void => {
    ctx.save()
    ctx.globalCompositeOperation = 'multiply'
    rows.forEach((r, i) => {
      const kk = clamp01(kHi * rows.length - i)
      if (kk <= 0) return
      ctx.fillStyle = marker
      ctx.fillRect(x + w * 0.06, y + h * r - (h * band) / 2, w * 0.88 * kk, h * band)
    })
    ctx.restore()
  }
  if (layout === 'zoom') {
    // 参考图 136：倾斜压灰图卡 + 左上角圆头像压卡角 + 中部白卡跨出卡边
    const dw = W * (land ? 0.34 : 0.58)
    const dh = dw * (land ? 1.3 : 1.75)
    const cx = W * (land ? 0.42 : 0.47)
    const cy = H * (land ? 0.55 : 0.56)
    ctx.save()
    ctx.translate(cx, cy + (1 - k) * H * 0.1)
    ctx.rotate(-0.1 * kTilt)
    ctx.transform(1, 0.06 * kTilt, -0.1 * kTilt, 1, 0, 0)
    ctx.globalAlpha = k
    paper(ctx, docs[0], -dw / 2, -dh / 2, dw, dh, S0)
    hiRows(-dw / 2, -dh / 2, dw, dh)
    ctx.fillStyle = 'rgba(40,40,44,0.28)'
    ctx.fillRect(-dw / 2, -dh / 2, dw, dh)
    ctx.restore()
    // 白卡：有标题写金句（| 分行），没有就把划重点那一行放大浮出
    const r0 = rows[0] ?? 0.35
    const kZ = enterK(t, v, 0.5, 0.9)
    const quote = titleRaw.split('|').map((s) => s.replace(/\*\*/g, '').trim()).filter(Boolean)
    if (kZ > 0 && (quote.length || docs[0])) {
      const zx = W * (land ? 0.34 : 0.28)
      const zw = W * (land ? 0.5 : 0.56)
      const qSize = Math.min(S0 * 0.045, quote.length ? (zw * 0.88) / Math.max(...quote.map((q) => Array.from(q).length)) : 0)
      const zh = quote.length ? qSize * (quote.length * 1.45 + 0.9) : zw * 0.2
      const zy = cy - zh / 2 + (land ? H * 0.04 : -H * 0.04)
      popAt(ctx, zx + zw / 2, zy + zh / 2, kZ, () => {
        const p = rrPath(zx, zy, zw, zh, S0 * 0.012)
        windowBase(ctx, p, { shadow: S0 * 0.035 })
        ctx.save()
        ctx.fillStyle = '#ffffff'
        ctx.fill(p)
        ctx.clip(p)
        if (quote.length) {
          quote.forEach((q, i) => line(ctx, q, zx + qSize * 0.7, zy + qSize * (0.45 + 0.72 + i * 1.45), qSize, 'left', { fill: '#1d1d1f', weight: 700 }))
        } else {
          const src = docs[0] as Pict
          const sh = src.ih * 0.075
          ctx.drawImage(src.img, 0, clamp(src.ih * r0 - sh / 2, 0, src.ih - sh), src.iw, sh, zx, zy, zw, zh)
        }
        ctx.restore()
        if (!quote.length) windowStroke(ctx, p, '#2b6fe0', S0 * 0.004)
      })
    }
    const ar = land ? H * 0.13 : W * 0.16
    person(W * 0.3, H, H * 0.5, [cx - dw * 0.4, cy - dh * 0.46, ar])
  } else if (layout === 'pile') {
    for (let i = 0; i < 12; i += 1) {
      const a = (i / 12) * TAU + 0.3
      const rx = W * 0.5 + Math.cos(a) * W * 0.52
      const ry = H * 0.5 + Math.sin(a) * H * 0.44
      const kk = easeOutCubic(enterK(t, v, 0.5, i * 0.03))
      if (kk <= 0) continue
      ctx.save()
      ctx.globalAlpha = kk
      ctx.translate(lerp(W / 2, rx, kk), lerp(H / 2, ry, kk))
      ctx.rotate((hash(i * 4.7) - 0.5) * 2.6)
      const pw = W * 0.5
      paper(ctx, docs[i % 3], -pw / 2, -pw * 0.35, pw, pw * 0.7, S0, { gray: true })
      ctx.restore()
    }
    const kM = easeOutBack(enterK(t, v, 0.55, 0.35))
    if (kM > 0) {
      const mx = W * 0.15
      const my = H * (land ? 0.25 : 0.32)
      const mw = W * 0.7
      const mh = H * (land ? 0.68 : 0.51)
      ctx.save()
      ctx.globalAlpha = clamp01(kM * 2)
      ctx.translate(mx + mw / 2, my + mh / 2)
      ctx.scale(0.5 + 0.5 * kM, 0.5 + 0.5 * kM)
      paper(ctx, docs[0], -mw / 2, -mh / 2, mw, mh, S0)
      hiRows(-mw / 2, -mh / 2, mw, mh, 0.03)
      ctx.restore()
    }
    if (personMode !== 'none') docAvatar(ctx, snap, face, W / 2, H * (land ? 0.16 : 0.195), W * (land ? 0.08 : 0.165), S0, kP, matted)
  } else if (layout === 'stack') {
    // 竖屏按参考图 130；横屏把三张文件收窄加高，保持竖版纸张比例
    const spots: Array<[number, number, number, number]> = land
      ? [
        [0.52, 0.08, 0.25, 0.62],
        [0.39, 0.15, 0.25, 0.62],
        [0.24, 0.26, 0.25, 0.6]
      ]
      : [
        [0.48, 0.1, 0.42, 0.42],
        [0.35, 0.14, 0.43, 0.42],
        [0.09, 0.24, 0.43, 0.38]
      ]
    spots.forEach(([fx, fy, fw, fh], i) => {
      const kk = easeOutCubic(enterK(t, v, 0.45, i * 0.12))
      if (kk <= 0) return
      ctx.save()
      ctx.globalAlpha = kk
      ctx.translate((1 - kk) * W * 0.3, 0)
      paper(ctx, docs[i % 3], W * fx, H * fy, W * fw, H * fh, S0, { gray: true })
      ctx.restore()
    })
    titles(H * 0.19, H * 0.31)
    person(W * (land ? 0.78 : 0.66), H, H * 0.6, land ? [W * 0.84, H * 0.74, H * 0.17] : [W * 0.72, H * 0.78, W * 0.17])
  } else if (layout === 'fly') {
    for (let i = 0; i < 7; i += 1) {
      const kk = easeOutCubic(enterK(t, v, 0.4, i * 0.05))
      if (kk <= 0) continue
      ctx.save()
      ctx.translate(W * (0.12 + i * 0.13), H * (0.9 + (1 - kk) * 0.25) - hash(i * 3.9) * H * 0.06)
      ctx.rotate((hash(i * 2.2) - 0.5) * 1.2)
      const pw = land ? H * 0.42 : W * 0.4
      paper(ctx, docs[i % 3], -pw / 2, -pw * 0.65, pw, pw * 1.3, S0, { gray: true })
      ctx.restore()
    }
    const kF = easeInOut(enterK(t, v, 0.8, 0.5))
    if (kF > 0) {
      ctx.save()
      ctx.fillStyle = `rgba(0,0,0,${0.45 * kF})`
      ctx.fillRect(0, 0, W, H)
      ctx.restore()
      // 横屏按高度算，飞到中间后整张纸都在画面里
      const mw = land ? lerp(H * 0.3, H * 0.7, kF) : lerp(W * 0.3, W * 0.76, kF)
      const mh = mw * 1.25
      const cx = W / 2
      const cy = lerp(H * 0.86, land ? H * 0.5 : H * 0.47, kF)
      ctx.save()
      ctx.translate(cx, cy)
      ctx.rotate((1 - kF) * 0.4)
      paper(ctx, docs[0], -mw / 2, -mh / 2, mw, mh, S0)
      if (kF >= 0.999) hiRows(-mw / 2, -mh / 2, mw, mh, 0.1)
      ctx.restore()
    }
    person(W * 0.5, H, H * 0.45, land ? [W * 0.86, H * 0.18, H * 0.13] : [W * 0.84, H * 0.12, W * 0.12])
  } else {
    // tilt：整屏倾斜文件，镜头慢慢推
    // 横屏：文件放右边，标题放左边空处（不压在白纸上）
    const dw = W * (land ? 0.56 : 1.02)
    const dh = dw * 1.3
    const push = 1 + 0.05 * clamp01(t / dur)
    ctx.save()
    ctx.translate(W * (land ? 0.68 : 0.54), H * (land ? 0.6 : 0.64) + (1 - k) * H * 0.2)
    ctx.scale(push, push)
    ctx.rotate(0.2 * kTilt)
    ctx.transform(1, 0, -0.08 * kTilt, 1, 0, 0)
    ctx.globalAlpha = k
    paper(ctx, docs[0], -dw / 2, -dh / 2, dw, dh, S0)
    hiRows(-dw / 2, -dh / 2, dw, dh, 0.03)
    ctx.restore()
    const g = ctx.createLinearGradient(0, H * 0.62, 0, H)
    g.addColorStop(0, 'rgba(0,0,0,0)')
    g.addColorStop(1, 'rgba(10,10,12,0.92)')
    ctx.fillStyle = g
    ctx.fillRect(0, H * 0.62, W, H * 0.38)
    if (titleRaw.trim()) {
      if (land) titles(H * 0.3, H * 0.44, W * 0.2, W * 0.34)
      else titles(H * 0.1, H * 0.18)
    }
    person(W * 0.3, H, H * 0.45, [W * (land ? 0.12 : 0.3), H * (land ? 0.78 : 0.74), land ? H * 0.15 : W * 0.165])
  }
  if (boolParam(v, 'frame', true)) kraftFrame(ctx, W, H, S0)
}

// ── fx-eb2-poster 封面版 ──────────────────────────────────────────────

function eb2Poster(work: HTMLCanvasElement, ctx: Ctx, box: Box, item: FxItem, v: MotionValues, tools: Eb2Tools): void {
  const { W, H, S: S0, land } = frameOf(work)
  const t = timeOf(item)
  const b0 = begin(work, ctx, box, item, tools, 'eb2-poster')
  if (!b0) return
  const { snap, face, matted } = b0
  const layout = strParam(v, 'layout', 'frame')
  const k = easeOutCubic(enterK(t, v, 0.45))
  const kT = easeOutCubic(enterK(t, v, 0.45, 0.15))
  const kS = easeOutCubic(enterK(t, v, 0.45, 0.3))
  const ink = strParam(v, 'ink', '#adff2f')
  const frameColor = strParam(v, 'frameColor', '#f500c4')
  const title = strParam(v, 'title', '')
  clearWork(ctx, W, H)
  if (layout === 'torn') {
    // 参考图 157 / 158：纯橙底，顶部标题先小后放大到撑满
    ctx.fillStyle = strParam(v, 'bgColor', '#ff8920')
    ctx.fillRect(0, 0, W, H)
    // 人物：彩色实线描边，下半身藏在撕纸色块后面
    if (matted) {
      const s = personScaleFor(snap, face, H * 0.62) * (0.92 + 0.08 * easeOutBack(k))
      ctx.save()
      ctx.globalAlpha = clamp01(k * 2.5)
      placePerson(ctx, snap, face, land ? W * 0.68 : W * 0.66, H * 0.95, s, () => {
        personOutline(ctx, snap, 'solid', strParam(v, 'outlineColor', '#6df6d2'), (S0 * 0.016) / s, 0)
        ctx.drawImage(snap, 0, 0)
      })
      ctx.restore()
    } else {
      warnNoMatte('fx-eb2-poster')
      const x = W * 0.34
      const y = H * (land ? 0.22 : 0.17)
      const w = W * 0.6
      const h = H * (land ? 0.56 : 0.6)
      popAt(ctx, x + w / 2, y + h / 2, k, () => {
        const p = rrPath(x, y, w, h, S0 * 0.03)
        portrait(ctx, snap, face, x, y, w, h, { round: S0 * 0.03, faceFrac: 0.3 })
        windowStroke(ctx, p, strParam(v, 'outlineColor', '#6df6d2'), S0 * 0.012)
      })
    }
    const jag = (y: number, seed: number): Path2D => {
      const p = new Path2D()
      p.moveTo(-4, H + 4)
      const n = 26
      for (let i = 0; i <= n; i += 1) p.lineTo((W * i) / n, y + Math.sin(i * 0.9 + seed) * S0 * 0.008 + (hash(i * 3.7 + seed) - 0.5) * S0 * 0.02 + (i / n) * S0 * 0.02)
      p.lineTo(W + 4, H + 4)
      p.closePath()
      return p
    }
    const rise = (1 - k) * H * 0.3
    ctx.save()
    ctx.translate(0, rise)
    ctx.fillStyle = '#f0f4ea'
    ctx.fill(jag(H * 0.69, 1))
    ctx.fillStyle = strParam(v, 'block', '#275ef7')
    ctx.fill(jag(H * 0.728, 4))
    ctx.restore()
    if (title.trim()) {
      const small = fit(ctx, title, S0 * 0.075, W * 0.5, 'sans', 700)
      const large = fit(ctx, title, S0 * (land ? 0.13 : 0.17), W * 0.84, 'sans', 700)
      const kG = easeInOut(enterK(t, v, 0.5, 1.1))
      const size = lerp(small, Math.max(small, large), kG)
      ctx.save()
      ctx.globalAlpha = kT
      line(ctx, title, W / 2, H * 0.03 + size * 0.62, size, 'center', { fill: '#ffffff', weight: 700 })
      ctx.restore()
    }
    const side = strParam(v, 'side', '')
    if (side.trim()) {
      ctx.save()
      ctx.globalAlpha = kT
      vline(ctx, side, W * 0.175, H * 0.47, S0 * 0.065, { fill: '#ffffff', weight: 700, reveal: kT })
      ctx.restore()
    }
    const tg = strParam(v, 'tagText', '')
    if (tg.trim() && kS > 0) {
      popAt(ctx, W * 0.23, H * 0.775, kS, () => {
        ctx.save()
        ctx.translate(W * 0.23, H * 0.775)
        ctx.rotate(-0.1)
        const size = S0 * 0.045
        setFont(ctx, size, { family: 'round', weight: 900 })
        const tw = ctx.measureText(tg).width + size * 1.2
        ctx.fillStyle = '#fed821'
        ctx.fillRect(-tw / 2, -size * 0.8, tw, size * 1.6)
        line(ctx, tg, 0, 0, size, 'center', { fill: '#1b2a6b', family: 'round', weight: 900 })
        ctx.fillStyle = 'rgba(235,225,200,0.75)'
        ctx.save()
        ctx.translate(-tw / 2, -size * 0.6)
        ctx.rotate(0.6)
        ctx.fillRect(-size * 0.9, -size * 0.35, size * 1.8, size * 0.7)
        ctx.restore()
        ctx.restore()
      })
    }
    const big = strParam(v, 'big', '')
    if (big.trim() && kS > 0) {
      const size = fit(ctx, big, S0 * 0.115, W * 0.84, 'sans', 900)
      ctx.save()
      ctx.globalAlpha = kS
      const x0 = W * 0.08
      const w = line(ctx, big, x0, H * 0.87, size, 'left', { fill: '#ffffff', weight: 900, reveal: kS })
      // 末两个字下面一条黄色波浪线
      const wx0 = x0 + w * 0.68
      const wx1 = x0 + w
      ctx.strokeStyle = '#fed821'
      ctx.lineWidth = S0 * 0.008
      ctx.lineCap = 'round'
      ctx.beginPath()
      for (let x = wx0; x <= wx0 + (wx1 - wx0) * kS; x += S0 * 0.004) {
        const y = H * 0.87 + size * 0.62 + Math.sin(((x - wx0) / S0) * 60) * S0 * 0.008
        if (x === wx0) ctx.moveTo(x, y)
        else ctx.lineTo(x, y)
      }
      ctx.stroke()
      ctx.restore()
    }
    return
  }
  if (layout === 'kraft') {
    backdrop(ctx, W, H, 'kraft', null, '#000', t, true)
    const wx = W * 0.13
    const wy = H * (land ? 0.22 : 0.245)
    const ww = W * 0.74
    const wh = H * (land ? 0.52 : 0.46)
    popAt(ctx, wx + ww / 2, wy + wh / 2, k, () => {
      portrait(ctx, snap, face, wx, wy, ww, wh, { round: ww * 0.1, faceFrac: 0.36, backing: matted ? '#e9dcc4' : undefined })
    })
    if (title.trim()) {
      const size = fit(ctx, title, S0 * 0.12, W * 0.88, 'kuaile', 400)
      ctx.save()
      ctx.globalAlpha = kT
      line(ctx, title, W / 2, wy * 0.6, size, 'center', { fill: '#ffffff', family: 'kuaile', weight: 400, shadow: 'rgba(60,40,20,0.45)' })
      ctx.restore()
    }
    const big = strParam(v, 'big', '')
    if (big.trim()) {
      const size = fit(ctx, big, S0 * 0.13, W * 0.7, 'kuaile', 400)
      ctx.save()
      ctx.globalAlpha = kS
      line(ctx, big, W / 2, wy + wh + size * 0.68, size, 'center', { fill: '#f6e27f', family: 'kuaile', weight: 400, shadow: 'rgba(60,40,20,0.45)', reveal: kS })
      ctx.restore()
    }
    // 两个空心问号
    ;[
      [0.71, wy + wh * 0.86, S0 * 0.15, 0.1],
      [0.85, wy + wh * 0.95, S0 * 0.1, 0.3]
    ].forEach(([fx, y, size, rot], i) => {
      const kk = clamp01(kS * 2 - i * 0.4)
      if (kk <= 0) return
      ctx.save()
      ctx.translate(W * fx, y + Math.sin(t * 5 + i) * S0 * 0.004)
      ctx.rotate(rot + Math.sin(t * 4 + i) * 0.06)
      ctx.globalAlpha = kk
      line(ctx, '?', 0, 0, size, 'center', { fill: 'rgba(0,0,0,0)', family: 'kuaile', weight: 400, stroke: '#ffffff', strokeW: size * 0.035 })
      ctx.restore()
    })
    return
  }
  // frame：撞色粗框海报；抠像时窗里留空（下面的原画面）、人物越过框边
  ctx.fillStyle = frameColor
  ctx.fillRect(0, 0, W, H)
  const m = W * 0.05
  const wTop = H * (land ? 0.2 : 0.17)
  const wBot = H * (land ? 0.82 : 0.84)
  const kk = easeInOut(enterK(t, v, 0.45))
  const x0 = lerp(0, m, kk)
  const x1 = lerp(W, W - m * 1.2, kk)
  const y0 = lerp(0, wTop, kk)
  const y1 = lerp(H, wBot, kk)
  ctx.save()
  ctx.beginPath()
  ctx.rect(x0, y0, x1 - x0, y1 - y0)
  if (matted) {
    ctx.globalCompositeOperation = 'destination-out'
    ctx.fill()
  } else {
    ctx.clip()
    ctx.drawImage(snap, 0, 0)
  }
  ctx.restore()
  if (matted) {
    ctx.save()
    ctx.beginPath()
    ctx.rect(-W, -H, W * 3, y1 + H)
    ctx.clip()
    ctx.drawImage(snap, 0, 0)
    ctx.restore()
  } else warnNoMatte('fx-eb2-poster')
  // 框上的小装饰
  ctx.fillStyle = ink
  ctx.fillRect(m * 0.35, H * 0.28, m * 0.22, H * 0.05)
  ctx.fillRect(W - m * 0.7, H * 0.58, m * 0.22, H * 0.05)
  if (title.trim()) {
    const size = Math.min(wTop * 0.78, fit(ctx, title, wTop * 0.78, W * 0.94, 'sans', 900))
    ctx.save()
    ctx.globalAlpha = kT
    line(ctx, title, W / 2, wTop * 0.52 - (1 - kT) * size * 0.4, size, 'center', { fill: ink, weight: 900, reveal: kT })
    ctx.restore()
  }
  const num = strParam(v, 'num', '')
  if (num.trim()) line(ctx, num, W - m * 1.6, wTop + S0 * 0.06, S0 * 0.038, 'right', { fill: ink, weight: 900 })
  const mid = strParam(v, 'mid', '')
  if (mid.trim()) {
    const size = fit(ctx, mid, S0 * 0.085, W * 0.8)
    ctx.save()
    ctx.globalAlpha = kS
    line(ctx, mid, W / 2, wBot - size * 0.75, size, 'center', { fill: ink, weight: 900, shadow: 'rgba(0,0,0,0.35)', spacing: 1.06, reveal: kS })
    ctx.restore()
  }
  const sub = strParam(v, 'sub', '')
  if (sub.trim()) {
    const size = fit(ctx, sub, (H - wBot) * 0.62, W * 0.92)
    ctx.save()
    ctx.globalAlpha = kS
    line(ctx, sub, W / 2, (wBot + H) / 2, size, 'center', { fill: ink, weight: 900 })
    ctx.restore()
  }
}

// ── 分派表 / 缩略图 ───────────────────────────────────────────────────

export const EB2B_PAINTERS: Record<string, Eb2Painter> = {
  'fx-eb2-pop': eb2Pop,
  'fx-eb2-headline': eb2Headline,
  'fx-eb2-stage': eb2Stage,
  'fx-eb2-items': eb2Items,
  'fx-eb2-layers': eb2Layers,
  'fx-eb2-doc': eb2Doc,
  'fx-eb2-poster': eb2Poster
}

/** 面板缩略图兜底（没有示例素材时）：一眼看出版式结构 */
export function paintEb2bThumb(ctx: Ctx, id: string, width: number, height: number): boolean {
  if (!EB2B_IDS.has(id)) return false
  const W = width
  const H = height
  const s = Math.min(W, H)
  const person = (x: number, y: number, r: number, color = '#c9b49a'): void => {
    ctx.fillStyle = color
    ctx.beginPath()
    ctx.arc(x, y - r * 0.25, r * 0.42, 0, TAU)
    ctx.fill()
    ctx.beginPath()
    ctx.ellipse(x, y + r * 0.75, r * 0.85, r * 0.6, 0, Math.PI, 0)
    ctx.fill()
  }
  const word = (text: string, x: number, y: number, size: number, fill = '#ffffff', family = 'sans'): void => {
    setFont(ctx, size, { family, weight: 900 })
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillStyle = fill
    ctx.fillText(text, x, y)
  }
  const pane = (x: number, y: number, w: number, h: number, hue: number, r = s * 0.03): void => {
    const g = ctx.createLinearGradient(x, y, x + w, y + h)
    g.addColorStop(0, `hsl(${hue},50%,62%)`)
    g.addColorStop(1, `hsl(${hue + 20},45%,32%)`)
    ctx.fillStyle = g
    ctx.fill(rrPath(x, y, w, h, r))
  }
  ctx.save()
  ctx.fillStyle = '#16191f'
  ctx.fillRect(0, 0, W, H)
  switch (id) {
    case 'fx-eb2-pop':
      pane(0, 0, W, H, 330, 0)
      ctx.fillStyle = '#5b4c42'
      ctx.fillRect(0, H * 0.5, W, H * 0.32)
      word('主标题', W / 2, H * 0.18, s * 0.16)
      person(W / 2, H * 0.55, s * 0.32)
      break
    case 'fx-eb2-headline':
      ctx.fillStyle = '#6b5b4e'
      ctx.fillRect(0, 0, W, H)
      word('装修攻略', W / 2, H * 0.24, s * 0.2, '#f5f1dc')
      person(W / 2, H * 0.62, s * 0.4)
      break
    case 'fx-eb2-stage':
      ctx.fillStyle = '#2e3138'
      ctx.fillRect(0, 0, W, H)
      ctx.fillStyle = '#e8e2a0'
      ctx.beginPath()
      ctx.arc(W / 2, H * 0.24, s * 0.17, 0, TAU)
      ctx.fill()
      person(W / 2, H * 0.26, s * 0.13)
      pane(W * 0.1, H * 0.52, W * 0.8, H * 0.36, 205)
      break
    case 'fx-eb2-items':
      pane(0, 0, W, H, 30, 0)
      person(W / 2, H * 0.45, s * 0.3)
      ctx.fillStyle = 'rgba(255,255,255,0.3)'
      ctx.fill(rrPath(W * 0.08, H * 0.64, W * 0.84, H * 0.26, s * 0.03))
        ;['🍉', '🥒', '🍈'].forEach((e, i) => emoji(ctx, e, W * (0.24 + i * 0.26), H * 0.78, s * 0.14))
      break
    case 'fx-eb2-layers':
      ctx.fillStyle = '#20232a'
      ctx.fillRect(0, 0, W, H)
        ;[0, 1, 2, 3].forEach((i) => {
          ctx.fillStyle = '#c04ad8'
          ctx.fill(rrPath(W * (0.06 + (i % 2) * 0.45), H * (0.12 + Math.floor(i / 2) * 0.2), W * 0.43, H * 0.15, s * 0.01))
          word(String(4 - i), W * (0.13 + (i % 2) * 0.45), H * (0.195 + Math.floor(i / 2) * 0.2), s * 0.1, '#f6c8f7')
        })
      person(W / 2, H * 0.6, s * 0.36)
      break
    case 'fx-eb2-doc':
      ctx.fillStyle = '#e6d3ad'
      ctx.fillRect(0, 0, W, H)
      ctx.fillStyle = '#121214'
      ctx.fillRect(s * 0.04, s * 0.04, W - s * 0.08, H - s * 0.08)
      ctx.save()
      ctx.translate(W * 0.52, H * 0.55)
      ctx.rotate(0.2)
      ctx.fillStyle = '#fbfbf8'
      ctx.fillRect(-W * 0.36, -H * 0.36, W * 0.72, H * 0.72)
      ctx.fillStyle = 'rgba(120,190,240,0.8)'
      ctx.fillRect(-W * 0.3, -H * 0.1, W * 0.6, H * 0.05)
      ctx.restore()
      break
    default:
      ctx.fillStyle = '#f500c4'
      ctx.fillRect(0, 0, W, H)
      ctx.fillStyle = '#4b5263'
      ctx.fillRect(W * 0.06, H * 0.2, W * 0.88, H * 0.62)
      person(W / 2, H * 0.55, s * 0.3)
      word('人生逆袭', W / 2, H * 0.11, s * 0.14, '#adff2f')
      break
  }
  ctx.restore()
  return true
}
