/**
 * 内置包装组件库：口播常用的 MotionDoc 组件（kb- 前缀），启动时包成普通的动效 / 贴纸资产。
 *
 * 为什么用 MotionDoc 写而不是手写 Canvas：和用户在「动效设计」里做的自定义动效是同一套格式，
 * 参数面板、关键帧、AI 的 set_packaging_params 全部现成可用；想改样式的可以另存一份接着改。
 *
 * 组件对照调研报告 C 第 17 节（C01–C53）和 genreSkill 的 packaging-roles；plan_packaging 按句子角色挑这里的 id。
 * 参数约定（plan_packaging 会自动填 text / text2 / accent）：
 * - text / text2：主 / 副文案；accent：强调色（题材预设会填）；ink：强调色底上的字色
 * - 动效（motion）不声明 x / y / scale / speed / intensity / color：前五个是外层通用控制（motionParams 的 PLACE_PARAMS），
 *   color 会触发「主色染字」把所有字染成一色
 * - 贴纸（sticker）没有外层控制，位置用自己声明的 x / y（画面比例 0..1）
 *
 * 版式以 9:16 竖屏为准（口播主流）。平台界面（抖音真机实测）：顶部 0.0625 以上是页签；右侧 x 0.815 以外、
 * y 0.33 以下是头像点赞栏；底部 0.875 以下是昵称和文案。横屏用外层 scale≈0.7。
 * 动作一律按秒写（sec / delay），片段拉长拉短节奏不乱。
 */

import { motionDocToAsset, motionDocToSticker, parseMotionDoc, type MotionDoc } from './motionDoc'
import { MOTION_ASSETS, type MotionCategory } from './motion'
import { STICKER_ASSETS, type StickerCategory } from './stickers'
import { previewLog } from './previewLog'

type L = Record<string, unknown>

const txt = (key: string, label: string, def: string): L => ({ key, label, type: 'text', group: 'text', default: def })
const clr = (key: string, label: string, def: string): L => ({ key, label, type: 'color', group: 'look', default: def })
const num = (key: string, label: string, def: number, min: number, max: number, step: number, group = 'look'): L => ({
  key,
  label,
  type: 'range',
  group,
  default: def,
  min,
  max,
  step
})
const opt = (key: string, label: string, def: string, options: Array<[string, string]>): L => ({
  key,
  label,
  type: 'select',
  group: 'look',
  default: def,
  options: options.map(([value, name]) => ({ value, label: name }))
})
const flag = (key: string, label: string, def: boolean): L => ({ key, label, type: 'toggle', group: 'look', default: def })
const accent = (def: string): L => clr('accent', '强调色', def)
const INK = clr('ink', '强调色上的字色', '#111111')
/** 贴纸的位置（贴纸没有外层位置控制） */
const pos = (x: number, y: number): L[] => [num('x', '水平位置', x, 0.03, 0.97, 0.005, 'transform'), num('y', '垂直位置', y, 0.05, 0.95, 0.005, 'transform')]
/** 绑定参数 */
const P = (param: string, scale?: number, offset?: number): L => ({ param, ...(scale !== undefined ? { scale } : {}), ...(offset !== undefined ? { offset } : {}) })

// ── 共用外观 ──────────────────────────────────────────────────────────

/** 副文字色（浅灰，压在深色底板上） */
const SUB = '#C9CED8'
/** 深色底板：同色系渐变 + 投影，压在实拍画面上不「贴」 */
const plate = (w: number, h: number, extra: L = {}): L => ({
  type: 'rect',
  props: {
    w,
    h,
    radius: 0.022,
    fill: 'rgba(20,22,30,0.9)',
    fill2: 'rgba(8,9,14,0.94)',
    shadowColor: 'rgba(0,0,0,0.45)',
    shadowBlur: 0.035,
    shadowY: 0.01,
    ...extra
  }
})
/** 文字层（默认白字 700） */
const T = (props: L, extra: L = {}): L => ({ type: 'text', props: { fill: '#FFFFFF', weight: 700, ...props }, ...extra })
/** 入场（秒） */
const IN = (preset: string, sec = 0.4, delay = 0): L => ({ preset, sec, ...(delay ? { delay } : {}) })
/** 出场（秒） */
const OUT = (preset = 'fade', sec = 0.28): L => ({ preset, sec })
/** 直接压在画面上的大字：深色描边 + 投影保证可读 */
const LOUD: L = { stroke: '#0B0D12', strokeWidth: 0.009, shadowColor: 'rgba(0,0,0,0.55)', shadowBlur: 0.02, shadowY: 0.006 }
/** 勾（描出） */
const tick = (x: number, y: number, size: number, stroke: unknown, delay: number): L => ({
  type: 'shape',
  shape: 'check',
  props: {
    x,
    y,
    size,
    stroke,
    strokeWidth: size * 0.14,
    trimEnd: { keys: [{ s: delay, v: 0, ease: 'cubic.out' }, { s: delay + 0.35, v: 1 }] }
  }
})

type Spec = {
  id: string
  name: string
  kind?: 'motion' | 'sticker'
  /** 30fps 下的默认帧数 */
  frames: number
  note: string
  category: MotionCategory | StickerCategory
  params: L[]
  layers: L[]
  /** 贴纸面板的额外搜索词 */
  keywords?: string
  /** 贴纸缩略图取景（见 StickerAssetDef.thumbFrame）：内容小或偏在一角的贴纸放大居中，只影响缩略图 */
  thumbFrame?: { zoom: number; cx: number; cy: number }
  /** 版式区域（见 motionDocSchema.layout）：竖屏排好的卡片在横屏 / 方屏里不被横向拉长 */
  layout?: { maxAspect: number; anchor?: number | string }
  /**
   * 题材配色能不能改它的强调色（plan_packaging / 题材化包装按这个决定）：
   * - fixed：强调色本身有意义（REC 红、警示黄、微信绿、快讯红、关注红、印章红），不换
   * - light-card：强调色画在浅色卡片上，题材色和白底对比不够（浅黄、米白、纯白）就不换
   * 不写 = 强调色压在深色底板或视频上，题材色都能用
   */
  palette?: 'fixed' | 'light-card'
}

/**
 * 卡片类组件的版式区域：画面比 3:4 更宽时在 3:4 区域里排版。
 *
 * 为什么是 3:4 而不是 9:16：9:16 完全不变形，但横屏里整张卡只剩画面宽的 3 成、字小到 30px；
 * 3:4 只横向放宽 1.33 倍（肉眼几乎看不出），卡片占画宽约 1/3，正好是横屏口播放侧边卡的尺寸。
 * anchor 取组件「该贴住的那条边」：左侧组件取左边距，右侧组件取右边缘，贴纸取自己的 x 参数。
 */
const CARD = (anchor: number | string = 0.5): { maxAspect: number; anchor: number | string } => ({ maxAspect: 0.75, anchor })

const SPECS: Spec[] = []
const add = (...items: Spec[]): void => {
  SPECS.push(...items)
}

// ── 标题 / 钩子 ──────────────────────────────────────────────────────

add({
  id: 'kb-hook-title',
  name: '开场大字',
  frames: 105,
  category: 'title',
  note: '片头 3 秒钩子：眉题 + 逐字砸下的主标题。主标题里用 **词** 标重点（强调色）',
  params: [txt('text', '主标题', '你一直都**做错了**'), txt('text2', '眉题', '90% 的人不知道'), flag('kicker', '显示眉题', true), accent('#FFD23A')],
  layers: [
    {
      type: 'group',
      props: { x: 0.5, y: 0.2 },
      exit: OUT('fadeUp', 0.3),
      children: [
        T(
          { y: -0.062, text: P('text2'), size: 0.036, weight: 800, fill: P('accent'), letterSpacing: 0.14, visible: P('kicker'), ...LOUD, strokeWidth: 0.005 },
          { enter: IN('fadeDown', 0.35) }
        ),
        T(
          { w: 0.9, h: 0.074, fit: true, text: P('text'), size: 0.1, weight: 900, accent: P('accent'), ...LOUD },
          { animate: { enter: { preset: 'slam', unit: 'char', stagger: 0.045 } } }
        ),
      ]
    }
  ]
})

add({
  id: 'kb-lower-third',
  layout: CARD(0.06),
  name: '人物身份条',
  frames: 135,
  category: 'lower',
  note: '左下人物条：强调色竖条 + 姓名 + 头衔。律师 / 医生 / 嘉宾介绍、健身动作名都用它',
  params: [txt('text', '姓名', '张律师'), txt('text2', '头衔', '执业律师 · 婚姻家事 10 年'), accent('#FFD23A')],
  layers: [
    {
      type: 'group',
      props: { x: 0.36, y: 0.585 },
      exit: OUT('fadeLeft', 0.3),
      children: [
        { ...plate(0.6, 0.105, { radius: 0.008 }), enter: IN('wipeRight', 0.4, 0.1) },
        { type: 'rect', props: { x: -0.294, w: 0.012, h: 0.105, fill: P('accent') }, enter: IN('wipeDown', 0.25) },
        T({ x: -0.262, y: -0.019, text: P('text'), size: 0.05, weight: 800, align: 'left', maxWidth: 0.54 }, { enter: IN('fadeRight', 0.35, 0.25) }),
        T({ x: -0.262, y: 0.025, text: P('text2'), size: 0.03, weight: 500, fill: SUB, align: 'left', maxWidth: 0.54 }, { enter: IN('fadeRight', 0.35, 0.35) })
      ]
    }
  ]
})

// ── 数据 ─────────────────────────────────────────────────────────────

add({
  id: 'kb-big-number',
  name: '大数字',
  frames: 90,
  category: 'chart',
  note: '讲数字那一刻：巨大的数字砸下来 + 放射点缀 + 下方说明。数字写成文字（-50% / 3 倍 / ¥99），要从 0 滚动用 kb-count-up',
  params: [txt('text', '数字', '-50%'), txt('text2', '说明', '成本直降'), accent('#FFD23A')],
  layers: [
    {
      type: 'group',
      props: { x: 0.5, y: 0.23 },
      exit: OUT('zoomOut', 0.25),
      children: [
        { type: 'burst', burst: { count: 14, radius: [0.1, 0.24] }, props: { fill: P('accent'), dot: 0.01, start: 0.28, dur: 0.7 } },
        T(
          { y: -0.012, w: 0.86, h: 0.1, fit: true, text: P('text'), size: 0.17, weight: 900, fill: P('accent'), ...LOUD, strokeWidth: 0.012 },
          { enter: IN('zoomOut', 0.3), effects: [{ type: 'glow', radius: 0.012, strength: 0.7 }] }
        ),
        T({ y: 0.068, text: P('text2'), size: 0.044, weight: 800, ...LOUD, strokeWidth: 0.006, maxWidth: 0.86 }, { enter: IN('fadeUp', 0.3, 0.3) })
      ]
    }
  ]
})

add({
  id: 'kb-checklist',
  layout: CARD(),
  name: '要点清单',
  frames: 180,
  category: 'info',
  note: '3 条要点逐条打勾出现（间隔 0.5 秒）。标题 + i1 / i2 / i3；列举「第一 / 第二 / 第三」时用',
  params: [txt('text', '标题', '省钱的三个关键'), flag('showItems','显示示例或自填条目',true), txt('i1', '第 1 条', '先写预算'), txt('i2', '第 2 条', '再砍冲动消费'), txt('i3', '第 3 条', '最后自动存钱'), accent('#FFD23A'), INK],
  layers: [
    {
      type: 'group',
      props: { x: 0.5, y: 0.52 },
      enter: IN('fadeUp', 0.4),
      exit: OUT('fade', 0.3),
      children: [
        plate(0.86, 0.23),
        T({ x: -0.38, y: -0.082, text: P('text'), size: 0.046, weight: 800, fill: P('accent'), align: 'left', maxWidth: 0.76 }),
        { type:'group', props:{visible:P('showItems')}, children:[0, 1, 2].flatMap((i) => [
          { type: 'ellipse', props: { x: -0.35, y: -0.018 + i * 0.05, size: 0.044, fill: P('accent') }, enter: IN('pop', 0.3, 0.45 + i * 0.5) },
          tick(-0.35, -0.018 + i * 0.05, 0.026, P('ink'), 0.6 + i * 0.5),
          T({ x: -0.305, y: -0.018 + i * 0.05, text: P(`i${i + 1}`), size: 0.042, weight: 700, align: 'left', maxWidth: 0.68 }, { enter: IN('fadeRight', 0.35, 0.5 + i * 0.5) })
        ]) }
      ]
    }
  ]
})

// ── 贴纸：结论 / 标记 ────────────────────────────────────────────────

add({
  id: 'kb-stamp',
  palette: 'fixed',
  name: '印章',
  kind: 'sticker',
  frames: 75,
  category: 'mark',
  keywords: '盖章 回购 踩雷 推荐 空瓶 结论 stamp',
  thumbFrame: { zoom: 3.1, cx: 0.74, cy: 0.32 },
  note: '测评结论印章：从大砸下来轻抖一下，歪着停住。回购 / 踩雷 / 推荐 / 空瓶 / 已验证',
  params: [...pos(0.74, 0.32), txt('text', '章字', '回购'), txt('text2', '小字', '真实测评'), accent('#E5383B')],
  layers: [
    {
      type: 'group',
      props: {
        x: P('x'),
        y: P('y'),
        opacity: 0.94,
        rotate: { keys: [{ s: 0.22, v: -12 }, { s: 0.27, v: -8 }, { s: 0.33, v: -14 }, { s: 0.4, v: -12 }] }
      },
      enter: IN('zoomOut', 0.22),
      exit: OUT('fade', 0.25),
      children: [
        { type: 'ellipse', props: { size: 0.21, stroke: P('accent'), strokeWidth: 0.009 } },
        { type: 'ellipse', props: { size: 0.18, stroke: P('accent'), strokeWidth: 0.003 } },
        { type: 'repeater', repeat: { mode: 'radial', count: 24, radius: 0.097 }, children: [{ type: 'ellipse', props: { size: 0.006, fill: P('accent') } }] },
        T({ y: -0.014, text: P('text'), size: 0.058, weight: 900, fill: P('accent'), letterSpacing: 0.04 }),
        T({ y: 0.034, text: P('text2'), size: 0.03, weight: 800, fill: P('accent'), letterSpacing: 0.08, maxWidth: 0.16 })
      ]
    }
  ]
})

// ── 注册 ─────────────────────────────────────────────────────────────

export type BuiltinDocInfo = {
  id: string
  name: string
  kind: 'motion' | 'sticker'
  category: string
  note: string
  /** 见 Spec.palette */
  palette?: 'fixed' | 'light-card'
  /** 横屏时是否按竖屏比例在 3:4 区域里排版（见 motionDocSchema.layout） */
  boxed: boolean
}

/** 校验通过、已经注册的内置组件文档（给面板「另存为我的」、AI 查看源码、自测用） */
export const BUILTIN_DOCS: MotionDoc[] = []
/** 内置组件清单（list_packaging 的精选、plan_packaging 的候选都从这里来） */
export const BUILTIN_DOC_CATALOG: BuiltinDocInfo[] = []
/** 没通过校验的内置组件（正常应该是空的；自测脚本会检查） */
export const BUILTIN_DOC_ISSUES: Array<{ id: string; message: string }> = []

let installed = false

/**
 * 把内置组件包成资产塞进 MOTION_ASSETS / STICKER_ASSETS。index.ts 在模块加载时调一次。
 *
 * 不走 registerCustomMotion：那是「自定义」表，会被 loadMotionDocs 整表替换，分类也会被写死成 custom。
 */
export function installBuiltinDocs(): void {
  if (installed) return
  installed = true
  for (const spec of SPECS) {
    const parsed = parseMotionDoc({
      schema: 1,
      id: spec.id,
      name: spec.name,
      kind: spec.kind ?? 'motion',
      durationFrames: spec.frames,
      note: spec.note,
      params: spec.params,
      layers: spec.layers,
      ...(spec.layout ? { layout: spec.layout } : {})
    })
    if (!parsed.ok) {
      BUILTIN_DOC_ISSUES.push({ id: spec.id, message: parsed.message })
      previewLog.error('motion', `内置组件校验失败，已跳过：${spec.id}`, undefined, { message: parsed.message })
      continue
    }
    const doc = parsed.doc
    BUILTIN_DOCS.push(doc)
    const kind = doc.kind === 'sticker' ? 'sticker' : 'motion'
    BUILTIN_DOC_CATALOG.push({
      id: doc.id,
      name: doc.name,
      kind,
      category: spec.category,
      note: doc.note ?? '',
      ...(spec.palette ? { palette: spec.palette } : {}),
      boxed: Boolean(doc.layout)
    })
    if (kind === 'sticker') {
      const accentDefault = doc.params.find((item) => item.key === 'accent')?.default
      const main = typeof accentDefault === 'string' ? accentDefault : '#FFD23A'
      STICKER_ASSETS.push({
        ...motionDocToSticker(doc),
        category: spec.category as StickerCategory,
        colors: ['#FFFFFF', main, '#111111'],
        keywords: spec.keywords,
        ...(spec.thumbFrame ? { thumbFrame: spec.thumbFrame } : {})
      })
    } else {
      MOTION_ASSETS.push({ ...motionDocToAsset(doc), category: spec.category as MotionCategory, ownsText: true })
    }
  }
}

// ── 批 2：问题 / 数字 / 图表 ─────────────────────────────────────────

add({
  id: 'kb-question-card',
  layout: CARD(),
  name: '问题卡',
  frames: 90,
  category: 'title',
  note: '抛出问题：强调色圆形「?」弹出轻跳 + 问句。「为什么… / 你知道…吗 / 凭什么」时用',
  params: [txt('text', '问句', '为什么越省钱越穷？'), accent('#FFD23A'), INK],
  layers: [
    {
      type: 'group',
      props: { x: 0.5, y: 0.19 },
      enter: IN('fadeUp', 0.35),
      exit: OUT('fade', 0.25),
      children: [
        plate(0.88, 0.09, { radius: 0.02 }),
        {
          type: 'group',
          props: { x: -0.37 },
          enter: IN('pop', 0.35, 0.15),
          loop: { preset: 'pulse', period: 0.9 },
          children: [{ type: 'ellipse', props: { size: 0.072, fill: P('accent') } }, T({ y: 0.002, text: '?', size: 0.058, weight: 900, fill: P('ink') })]
        },
        T({ x: -0.315, text: P('text'), size: 0.05, weight: 800, align: 'left', maxWidth: 0.66 }, { enter: IN('fadeRight', 0.35, 0.25) })
      ]
    }
  ]
})

add({
  id: 'kb-count-up',
  name: '数字滚动',
  frames: 105,
  category: 'chart',
  note: '数字从 0 滚到目标值（大数自动显示成 12.8万 / 3.2亿）+ 上方说明。播放量、收入、人数这类「越滚越大」的数用它',
  params: [num('value', '目标数值', 128000, 0, 1000000000, 1, 'text'), txt('text', '说明', '播放量突破'), accent('#FFD23A')],
  layers: [
    {
      type: 'group',
      props: { x: 0.5, y: 0.22 },
      enter: IN('fadeUp', 0.35),
      exit: OUT('zoomOut', 0.25),
      children: [
        T({ y: -0.045, text: P('text'), size: 0.042, weight: 800, ...LOUD, strokeWidth: 0.006, maxWidth: 0.86 }),
        {
          type: 'counter',
          format: { mode: 'auto' },
          props: { y: 0.035, to: P('value'), size: 0.1, weight: 900, fill: P('accent'), ...LOUD, strokeWidth: 0.01, start: 0.2, dur: 1.2 },
          effects: [{ type: 'glow', radius: 0.012, strength: 0.6 }]
        }
      ]
    }
  ]
})

/** 对比条形图的一行：标签 + 轨道 + 按数值生长的条 + 滚动的数值 */
const barRow = (i: number, fill: unknown): L[] => {
  const y = -0.02 + i * 0.048
  const v = `v${i + 1}`
  return [
    T({ x: -0.4, y, text: P(`l${i + 1}`), size: 0.034, weight: 700, align: 'left', maxWidth: 0.2 }, { enter: IN('fadeRight', 0.3, 0.2 + i * 0.2) }),
    { type: 'rect', props: { x: 0.07, y, w: 0.46, h: 0.018, radius: 0.009, fill: 'rgba(255,255,255,0.1)' } },
    { type: 'rect', props: { x: P(v, 0.0023, -0.16), y, w: P(v, 0.0046), h: 0.018, radius: 0.009, fill }, enter: IN('wipeRight', 0.6, 0.3 + i * 0.2) },
    {
      type: 'counter',
      format: { mode: 'plain' },
      props: { x: 0.4, y, to: P(v), size: 0.034, weight: 800, align: 'right', start: 0.3 + i * 0.2, dur: 0.8 },
      enter: IN('fade', 0.2, 0.3 + i * 0.2)
    }
  ]
}

add({
  id: 'kb-bar-chart',
  layout: CARD(),
  name: '对比条形图',
  frames: 150,
  category: 'chart',
  note: '三项对比：条按数值（0–100）依次生长、数字同步滚动，第一条用强调色。价格 / 跑分 / 占比对比用；单位写在右上角',
  params: [
    txt('text', '标题', '三种方式的成本'),
    txt('unit', '单位', '单位：元'),
    txt('l1', '第 1 项', '自己做'),
    num('v1', '第 1 项数值', 32, 0, 100, 1, 'text'),
    txt('l2', '第 2 项', '外包'),
    num('v2', '第 2 项数值', 68, 0, 100, 1, 'text'),
    txt('l3', '第 3 项', '买现成'),
    num('v3', '第 3 项数值', 90, 0, 100, 1, 'text'),
    accent('#FFD23A')
  ],
  layers: [
    {
      type: 'group',
      props: { x: 0.5, y: 0.52 },
      enter: IN('fadeUp', 0.4),
      exit: OUT('fade', 0.3),
      children: [
        plate(0.88, 0.21),
        T({ x: -0.4, y: -0.074, text: P('text'), size: 0.042, weight: 800, align: 'left', maxWidth: 0.56 }),
        T({ x: 0.4, y: -0.072, text: P('unit'), size: 0.03, weight: 500, fill: SUB, align: 'right' }),
        ...barRow(0, P('accent')),
        ...barRow(1, 'rgba(255,255,255,0.55)'),
        ...barRow(2, 'rgba(255,255,255,0.55)')
      ]
    }
  ]
})

add({
  id: 'kb-sparkline',
  layout: CARD(0.05),
  name: '走势卡',
  frames: 120,
  category: 'chart',
  note: '财经 / 数据的迷你走势：名称 + 涨跌幅 + 一笔画出的走势线，末端光点脉冲。涨跌颜色和走向分开选（A 股红涨绿跌）',
  params: [
    txt('text', '名称', '沪深300'),
    txt('text2', '涨跌幅', '+3.2%'),
    opt('trend', '颜色', '#F23645', [
      ['#F23645', '上涨 · 红'],
      ['#089981', '下跌 · 绿'],
      ['#D4AF37', '持平 · 金']
    ]),
    num('dir', '走向（1 向上 / -1 向下）', 1, -1, 1, 2)
  ],
  layers: [
    {
      type: 'group',
      props: { x: 0.31, y: 0.2 },
      enter: IN('fadeRight', 0.4),
      exit: OUT('fade', 0.25),
      children: [
        plate(0.52, 0.11, { radius: 0.018 }),
        T({ x: -0.23, y: -0.024, text: P('text'), size: 0.032, weight: 600, fill: SUB, align: 'left', maxWidth: 0.24 }),
        T({ x: -0.23, y: 0.024, text: P('text2'), size: 0.05, weight: 900, fill: P('trend'), align: 'left' }, { enter: IN('fadeUp', 0.3, 0.2) }),
        {
          type: 'group',
          props: { x: 0.11, scaleY: P('dir') },
          children: [
            {
              type: 'polyline',
              points: [[0, 0.85], [0.18, 0.6], [0.34, 0.72], [0.52, 0.38], [0.68, 0.5], [0.84, 0.18], [1, 0.1]],
              props: { w: 0.22, h: 0.05, stroke: P('trend'), strokeWidth: 0.006, draw: { keys: [{ s: 0.3, v: 0, ease: 'cubic.out' }, { s: 1.1, v: 1 }] } }
            },
            { type: 'ellipse', props: { x: 0.11, y: -0.02, size: 0.016, fill: P('trend') }, enter: IN('pop', 0.25, 1.05), loop: { preset: 'pulse', period: 0.8 } }
          ]
        }
      ]
    }
  ]
})

// ── 批 3：结构（步骤 / 转折 / 优缺点）────────────────────────────────

add({
  id: 'kb-step-card',
  layout: CARD(0.07),
  name: '步骤序号',
  frames: 105,
  category: 'chapter',
  note: '「STEP 01」胶囊 + 背后的幽灵大数字 + 步骤标题，从左侧划入。教程、做菜、装修工序一步一张',
  params: [txt('text', '步骤标题', '先把预算写下来'), txt('text2', '序号', '01'), txt('label', '胶囊字', 'STEP'), accent('#FFD23A'), INK],
  layers: [
    {
      type: 'group',
      props: { x: 0.36, y: 0.19 },
      enter: IN('fadeRight', 0.4),
      exit: OUT('fadeLeft', 0.28),
      children: [
        T({ x: -0.29, y: -0.01, text: P('text2'), size: 0.26, weight: 900, fill: 'rgba(255,255,255,0.1)', align: 'left', stroke: 'rgba(255,255,255,0.22)', strokeWidth: 0.003 }),
        {
          type: 'group',
          props: { x: -0.2, y: -0.032 },
          enter: IN('pop', 0.3, 0.15),
          children: [
            { type: 'shape', shape: 'capsule', props: { w: 0.22, h: 0.044, fill: P('accent') } },
            T({ x: 0.012, text: P('label'), size: 0.03, weight: 900, fill: P('ink'), letterSpacing: 0.14, align: 'right' }),
            T({ x: 0.03, text: P('text2'), size: 0.03, weight: 900, fill: P('ink'), align: 'left' })
          ]
        },
        T({ x: -0.29, y: 0.028, text: P('text'), size: 0.054, weight: 900, align: 'left', maxWidth: 0.66, ...LOUD, strokeWidth: 0.006 }, { enter: IN('fadeUp', 0.35, 0.3) })
      ]
    }
  ]
})

add({
  id: 'kb-but-slam',
  name: '转折重砸',
  frames: 60,
  category: 'accent',
  note: '「但是 / 其实 / 千万别」的一瞬：巨字砸下 + 画面一抖 + 放射线，下面一行副句。只给最大的那个转折用，1.5–2 秒',
  params: [txt('text', '转折词', '但是'), txt('text2', '副句', '真相恰恰相反'), accent('#FF4D4F')],
  layers: [
    {
      type: 'group',
      props: {
        x: 0.5,
        y: 0.22,
        rotate: { keys: [{ s: 0.18, v: 0 }, { s: 0.22, v: -3 }, { s: 0.27, v: 2 }, { s: 0.32, v: 0 }] }
      },
      exit: OUT('zoomOut', 0.22),
      children: [
        { type: 'shape', shape: 'burst', props: { size: 0.5, fill: P('accent'), opacity: 0.22, rays: 16, innerRatio: 0.45 }, enter: IN('zoomIn', 0.3, 0.12) },
        T({ y: -0.035, text: P('text'), size: 0.17, weight: 900, fill: P('accent'), ...LOUD, strokeWidth: 0.014 }, { enter: IN('zoomOut', 0.18) }),
        T({ y: 0.085, text: P('text2'), size: 0.046, weight: 800, ...LOUD, strokeWidth: 0.006, maxWidth: 0.86 }, { enter: IN('fadeUp', 0.3, 0.25) })
      ]
    }
  ]
})

/** 优缺点的一栏：表头图标 + 表头 + 两条 */
const prosCol = (side: -1 | 1, icon: 'check' | 'xMark', color: unknown, head: string, a: string, b: string): L[] => {
  const x = side * 0.215
  const d = side < 0 ? 0 : 0.35
  return [
    { type: 'ellipse', props: { x: x - 0.14, y: -0.064, size: 0.05, fill: color }, enter: IN('pop', 0.3, 0.2 + d) },
    {
      type: 'shape',
      shape: icon,
      props: { x: x - 0.14, y: -0.064, size: 0.026, stroke: '#FFFFFF', strokeWidth: 0.005, trimEnd: { keys: [{ s: 0.35 + d, v: 0 }, { s: 0.65 + d, v: 1 }] } }
    },
    T({ x: x - 0.105, y: -0.064, text: P(head), size: 0.044, weight: 900, fill: color, align: 'left' }, { enter: IN('fadeRight', 0.3, 0.25 + d) }),
    T({ x: x - 0.165, y: -0.004, text: P(a), size: 0.036, weight: 700, align: 'left', maxWidth: 0.37 }, { enter: IN('fadeUp', 0.3, 0.5 + d) }),
    T({ x: x - 0.165, y: 0.046, text: P(b), size: 0.036, weight: 700, align: 'left', maxWidth: 0.37 }, { enter: IN('fadeUp', 0.3, 0.7 + d) })
  ]
}

add({
  id: 'kb-pros-cons',
  layout: CARD(),
  name: '优缺点',
  frames: 165,
  category: 'info',
  note: '左 ✔ 右 ✘ 两栏各两条，逐条出现。测评优缺点、健身对错动作、职场话术对比用',
  params: [
    txt('text', '左栏标题', '优点'),
    txt('p1', '左 1', '续航两天一充'),
    txt('p2', '左 2', '价格只要一半'),
    txt('text2', '右栏标题', '缺点'),
    txt('c1', '右 1', '拍照偏暗'),
    txt('c2', '右 2', '没有无线充'),
    clr('good', '左栏颜色', '#22C55E'),
    clr('bad', '右栏颜色', '#EF4444')
  ],
  layers: [
    {
      type: 'group',
      props: { x: 0.5, y: 0.52 },
      enter: IN('fadeUp', 0.4),
      exit: OUT('fade', 0.3),
      children: [
        plate(0.9, 0.19),
        { type: 'rect', props: { w: 0.003, h: 0.15, fill: 'rgba(255,255,255,0.14)' }, enter: IN('wipeDown', 0.4, 0.15) },
        ...prosCol(-1, 'check', P('good'), 'text', 'p1', 'p2'),
        ...prosCol(1, 'xMark', P('bad'), 'text2', 'c1', 'c2')
      ]
    }
  ]
})

// ── 批 4：金句 / 引用 / 结尾 ─────────────────────────────────────────

add({
  id: 'kb-golden-quote',
  layout: CARD(),
  name: '金句卡',
  frames: 150,
  category: 'text',
  note: '结论金句：圆角底板 + 宋体金句逐字浮现 + 署名。情感、读书、职场收尾那一句用，整句停 2–4 秒。两句对仗的金句都写进 text、用换行分开；text2 只是右下角一行小字署名（可留空），不是第二句',
  params: [txt('text', '金句', '省钱不是抠门，\n是把钱花在**刀刃上**'), txt('text2', '署名', '—— 记住这句话'), accent('#E8D3A2')],
  layers: [
    {
      type: 'group',
      props: { x: 0.5, y: 0.5 },
      enter: IN('fade', 0.5),
      exit: OUT('fade', 0.45),
      children: [
        plate(0.88, 0.22, { fill: 'rgba(12,12,16,0.78)', fill2: 'rgba(6,6,9,0.86)', radius: 0.03 }),
        T(
          { y: -0.006, text: P('text'), size: 0.052, weight: 700, font: 'serif', lineHeight: 1.45, maxWidth: 0.74, accent: P('accent') },
          { animate: { enter: { preset: 'blurIn', unit: 'char', stagger: 0.035 } } }
        ),
        T({ x: 0.38, y: 0.088, text: P('text2'), size: 0.03, weight: 500, fill: SUB, align: 'right' }, { enter: IN('fadeUp', 0.4, 1.2) })
      ]
    }
  ]
})

add({
  id: 'kb-quote-card',
  palette: 'light-card',
  layout: CARD(),
  name: '引用卡',
  frames: 180,
  category: 'text',
  note: '法条 / 政策 / 论文 / 书摘原文：浅色纸卡 + 左侧色条 + 宋体原文逐行出现 + 出处（必填）。原文每屏 ≤60 字',
  params: [
    txt('text', '原文', '《民法典》第一千零八十七条：离婚时，夫妻的共同财产由双方协议处理'),
    txt('text2', '出处', '来源：中华人民共和国民法典'),
    accent('#C9A227')
  ],
  layers: [
    {
      type: 'group',
      props: { x: 0.5, y: 0.5 },
      enter: IN('fadeUp', 0.4),
      exit: OUT('fade', 0.3),
      children: [
        plate(0.88, 0.2, { fill: '#F7F3EA', fill2: '#EDE6D6', radius: 0.012 }),
        { type: 'rect', props: { x: -0.434, w: 0.012, h: 0.2, fill: P('accent') }, enter: IN('wipeDown', 0.35, 0.2) },
        T(
          {
            // 新文字渲染（animate / maxLines / rich）里 x 是 maxWidth 框的中心，align:left 在框里左对齐：框 -0.39..0.39
            x: 0,
            y: -0.016,
            text: P('text'),
            size: 0.04,
            weight: 700,
            font: 'serif',
            fill: '#1F1B16',
            accent: P('accent'),
            align: 'left',
            lineHeight: 1.5,
            maxWidth: 0.78,
            maxLines: 3
          },
          { animate: { enter: { preset: 'typewriter', unit: 'char', stagger: 0.025 } } }
        ),
        T({ x: 0.4, y: 0.074, text: P('text2'), size: 0.03, weight: 600, fill: '#6B6357', align: 'right', maxWidth: 0.7 }, { enter: IN('fade', 0.4, 1.4) })
      ]
    }
  ]
})

/** 结尾卡的一个互动按钮：圆底 + 图标，依次弹出 */
const ctaIcon = (x: number, icon: L, delay: number): L => ({
  type: 'group',
  props: { x, y: 0.03 },
  enter: IN('pop', 0.3, delay),
  children: [{ type: 'ellipse', props: { size: 0.07, fill: 'rgba(255,255,255,0.12)', stroke: 'rgba(255,255,255,0.3)', strokeWidth: 0.002 } }, icon]
})

add({
  id: 'kb-cta-end',
  layout: CARD(),
  name: '结尾关注卡',
  frames: 165,
  category: 'social',
  note: '片尾 3–7 秒：一句行动号召 + 下期预告，点赞 / 收藏 / 转发三个按钮依次弹出',
  params: [txt('text', '主句', '关注我，下期讲**第二步**'), txt('text2', '副句', '点赞收藏，用的时候不迷路'), accent('#FF4D6D')],
  layers: [
    {
      type: 'group',
      props: { x: 0.5, y: 0.52 },
      enter: IN('fadeUp', 0.4),
      exit: OUT('fade', 0.3),
      children: [
        plate(0.86, 0.21),
        T({ y: -0.064, text: P('text'), size: 0.048, weight: 900, accent: P('accent'), maxWidth: 0.8, rich: true, maxLines: 1 }),
        ctaIcon(-0.22, { type: 'shape', shape: 'heart', props: { size: 0.034, fill: P('accent') } }, 0.35),
        ctaIcon(0, { type: 'star', props: { size: 0.036, points: 5, inner: 0.45, fill: '#FFD23A' } }, 0.5),
        ctaIcon(0.22, { type: 'shape', shape: 'arrow', props: { size: 0.032, fill: '#FFFFFF', direction: 'right' } }, 0.65),
        T({ y: 0.088, text: P('text2'), size: 0.03, weight: 500, fill: SUB, maxWidth: 0.8 }, { enter: IN('fadeUp', 0.35, 0.8) })
      ]
    }
  ]
})

/**
 * 片尾资料来源卡：用了网络素材（档案影像、新闻图、平台视频）的片子在最后列一屏出处。
 * 整屏压暗（下面垫的是最后一个镜头的虚化，或者就是黑场），标题 + 一行一个来源 + 一行脚注。
 * 清单用 fit + fitMax:1：条目多时整体缩小放进框里，条目少时不会被放大成大字。
 */
add({
  id: 'kb-source-list',
  name: '片尾资料来源卡',
  frames: 150,
  category: 'social',
  keywords: '片尾 出处 资料来源 素材来源 参考资料 鸣谢 字幕表 credits sources',
  note: '片尾 3–6 秒的「资料来源」卡：整屏压暗，标题 + 来源清单（text2 一行一个，最多约 12 行，多了自动缩小）+ 一行脚注。历史 / 纪录片 / 新闻类用了网络素材时放在最后；add_source_credits 会按时间线上的联网素材自动生成',
  params: [
    txt('text', '标题', '资料来源'),
    txt('text2', '来源清单（一行一个）', 'British Pathé · YouTube\nWikimedia Commons · CC BY-SA 4.0'),
    txt('text3', '脚注', '画面版权归原作者所有'),
    accent('#D4AF37'),
    // 标题 / 脚注贴着清单上下沿：条目少时整组收拢在中间，不会标题在上、两行字在正中间隔着一大块空
    num('titleY', '标题位置', -0.2, -0.45, 0, 0.005, 'transform'),
    num('noteY', '脚注位置', 0.205, 0, 0.45, 0.005, 'transform')
  ],
  layers: [
    { type: 'rect', props: { x: 0.5, y: 0.5, w: 1, h: 1, fill: 'rgba(5,6,9,0.9)' }, enter: IN('fade', 0.6), exit: OUT('fade', 0.4) },
    {
      type: 'group',
      props: { x: 0.5, y: 0.5 },
      enter: IN('fadeUp', 0.5, 0.2),
      exit: OUT('fade', 0.35),
      children: [
        T({ y: P('titleY'), text: P('text'), size: 0.052, weight: 800, letterSpacing: 0.12, rich: false }),
        { type: 'rect', props: { y: P('titleY', 1, 0.04), w: 0.07, h: 0.004, radius: 0.002, fill: P('accent') } },
        T({ y: 0, text: P('text2'), size: 0.034, weight: 500, fill: '#E3E6EB', lineHeight: 1.65, wrap: 'none', fit: true, fitMax: 1, w: 0.86, h: 0.34, rich: false }),
        T({ y: P('noteY'), text: P('text3'), size: 0.03, weight: 400, fill: '#8F96A3', maxWidth: 0.86, maxLines: 2, rich: false })
      ]
    }
  ]
})

add({
  id: 'kb-follow-pop',
  palette: 'fixed',
  layout: CARD('x'),
  name: '关注按钮',
  kind: 'sticker',
  frames: 75,
  category: 'social',
  keywords: '关注 订阅 加关注 follow subscribe',
  thumbFrame: { zoom: 3.4, cx: 0.5, cy: 0.6 },
  note: '「+ 关注」红色胶囊弹出，轻轻脉冲，1.1 秒时被「点」一下（放射点缀）。口播里说「关注我」时放',
  params: [...pos(0.5, 0.6), txt('text', '按钮字', '+ 关注'), num('width', '宽度', 0.3, 0.15, 0.6, 0.01), accent('#FF2C55')],
  layers: [
    {
      type: 'group',
      props: { x: P('x'), y: P('y') },
      enter: IN('pop', 0.35),
      exit: OUT('fade', 0.25),
      loop: { preset: 'pulse', period: 0.7 },
      children: [
        { type: 'shape', shape: 'capsule', props: { w: P('width'), h: 0.046, fill: P('accent'), shadowColor: 'rgba(0,0,0,0.35)', shadowBlur: 0.02, shadowY: 0.006 } },
        T({ text: P('text'), size: 0.042, weight: 900 }),
        { type: 'burst', burst: { count: 10, radius: [0.06, 0.16] }, props: { fill: P('accent'), dot: 0.008, start: 1.1, dur: 0.6 } }
      ]
    }
  ]
})

// ── 批 5：测评 / 电商 ────────────────────────────────────────────────

add({
  id: 'kb-product-card',
  palette: 'light-card',
  layout: CARD(0.91),
  name: '产品卡',
  frames: 135,
  category: 'pic',
  note: '种草 / 测评的产品亮相：白色圆角卡（产品图位 + 品名 + 一句卖点）从右侧划入，放在人物另一侧。属性面板里选产品图',
  params: [txt('text', '品名', '修护精华 30ml'), txt('text2', '卖点', '烟酰胺 5% · 提亮肤色'), accent('#FF4D79')],
  layers: [
    {
      type: 'group',
      props: { x: 0.7, y: 0.42 },
      enter: IN('slideLeft', 0.45),
      exit: OUT('slideRight', 0.3),
      children: [
        plate(0.42, 0.26, { fill: '#FFFFFF', fill2: '#F3F1EE', radius: 0.024, shadowColor: 'rgba(0,0,0,0.35)' }),
        { type: 'image', props: { slot: 1, y: -0.04, w: 0.36, h: 0.13, radius: 0.016, fit: 'cover' } },
        T({ y: 0.055, text: P('text'), size: 0.042, weight: 800, fill: '#1A1A1A', maxWidth: 0.38, maxLines: 1 }, { enter: IN('fadeUp', 0.3, 0.3) }),
        T({ y: 0.097, text: P('text2'), size: 0.03, weight: 600, fill: P('accent'), maxWidth: 0.38, maxLines: 1 }, { enter: IN('fadeUp', 0.3, 0.4) })
      ]
    }
  ]
})

add({
  id: 'kb-callout-line',
  // 锚在光点所在的竖线上：横屏里光点仍指着画面同一处，折线和字只是不再被拉长
  layout: CARD(0.36),
  name: '引线标注',
  frames: 105,
  category: 'callout',
  note: '指着画面里某个东西：光点 → 折线画出 → 线上方名称、下方说明。成分、参数、单品、户型房间都用；用外层 x / y 挪到要指的位置',
  params: [txt('text', '名称', '烟酰胺 5%'), txt('text2', '说明', '提亮 · 淡化痘印'), accent('#FFD23A')],
  layers: [
    {
      type: 'group',
      exit: OUT('fade', 0.25),
      children: [
        { type: 'ellipse', props: { x: -0.14, y: -0.04, size: 0.045, stroke: P('accent'), strokeWidth: 0.003 }, loop: { preset: 'pulse', period: 0.9 } },
        { type: 'ellipse', props: { x: -0.14, y: -0.04, size: 0.02, fill: P('accent') }, enter: IN('pop', 0.25) },
        {
          type: 'polyline',
          points: [[0, 1], [0.4, 0], [1, 0]],
          props: { x: -0.02, y: -0.08, w: 0.24, h: 0.08, stroke: '#FFFFFF', strokeWidth: 0.004, draw: { keys: [{ s: 0.1, v: 0, ease: 'cubic.out' }, { s: 0.45, v: 1 }] } }
        },
        T({ x: -0.03, y: -0.15, text: P('text'), size: 0.04, weight: 800, align: 'left', maxWidth: 0.44, ...LOUD, strokeWidth: 0.005 }, { enter: IN('fadeRight', 0.3, 0.4) }),
        T({ x: -0.03, y: -0.094, text: P('text2'), size: 0.03, weight: 600, fill: P('accent'), align: 'left', maxWidth: 0.44, ...LOUD, strokeWidth: 0.004 }, {
          enter: IN('fadeRight', 0.3, 0.5)
        })
      ]
    }
  ]
})

add({
  id: 'kb-price-tag',
  layout: CARD('x'),
  name: '价格签',
  kind: 'sticker',
  frames: 90,
  category: 'hot',
  keywords: '价格 标价 多少钱 优惠 原价 划线价 price',
  thumbFrame: { zoom: 6, cx: 0.76, cy: 0.437 },
  note: '吊牌式价格签：弹入后轻轻摆动，下面划掉原价。好物、美食、数码、房产报价都用；价格要写日期时写进原价那行',
  params: [...pos(0.76, 0.42), txt('text', '现价', '¥99'), txt('text2', '原价', '原价 ¥299'), num('width', '宽度', 0.26, 0.14, 0.5, 0.01), accent('#FFD23A'), INK],
  layers: [
    {
      type: 'group',
      props: { x: P('x'), y: P('y'), rotate: { wave: { base: -4, amp: 3, cycles: 2 } } },
      enter: IN('pop', 0.3),
      exit: OUT('fade', 0.25),
      children: [
        { type: 'shape', shape: 'capsule', props: { w: P('width'), h: 0.06, fill: P('accent'), shadowColor: 'rgba(0,0,0,0.35)', shadowBlur: 0.02, shadowY: 0.006 } },
        T({ text: P('text'), size: 0.052, weight: 900, fill: P('ink') }),
        T({ y: 0.052, text: P('text2'), size: 0.03, weight: 700, ...LOUD, strokeWidth: 0.004 }, { enter: IN('fade', 0.25, 0.3) }),
        { type: 'annotation', kind: 'strike', props: { y: 0.052, w: P('width', 0.55), h: 0.022, color: '#FF3B30', strokeWidth: 0.004, start: 0.45, dur: 0.3 } }
      ]
    }
  ]
})

add({
  id: 'kb-rating',
  layout: CARD('x'),
  name: '评分星级',
  kind: 'sticker',
  frames: 90,
  category: 'mark',
  keywords: '评分 打分 星级 推荐指数 几颗星 rating',
  thumbFrame: { zoom: 5.25, cx: 0.5, cy: 0.567 },
  note: '五颗星逐颗点亮，分数可以是半颗（4.5）。测评结论、推荐指数用',
  params: [...pos(0.5, 0.58), num('score', '分数', 4.5, 0, 5, 0.5, 'text'), txt('text', '标签', '推荐指数'), accent('#FFC53D')],
  layers: [
    {
      type: 'group',
      props: { x: P('x'), y: P('y') },
      enter: IN('fadeUp', 0.3),
      exit: OUT('fade', 0.25),
      children: [
        T({ y: -0.042, text: P('text'), size: 0.032, weight: 800, ...LOUD, strokeWidth: 0.004 }),
        ...[0, 1, 2, 3, 4].flatMap((i) => [
          { type: 'star', props: { x: (i - 2) * 0.075, y: 0.012, size: 0.062, points: 5, inner: 0.46, stroke: 'rgba(255,255,255,0.55)', strokeWidth: 0.003 } },
          {
            type: 'star',
            props: { x: (i - 2) * 0.075, y: 0.012, size: 0.062, points: 5, inner: 0.46, fill: P('accent'), opacity: P('score', 1, -i) },
            enter: IN('pop', 0.25, 0.2 + i * 0.1)
          }
        ])
      ]
    }
  ]
})

add({
  id: 'kb-tag-pill',
  layout: CARD('x'),
  name: '标签胶囊',
  kind: 'sticker',
  frames: 90,
  category: 'text',
  keywords: '标签 胶囊 肤质 月龄 难度 场景 品种 tag',
  thumbFrame: { zoom: 6, cx: 0.3, cy: 0.46 },
  note: '一个词的标签：强调色胶囊缩放淡入。肤质、月龄、难度、适用场景、品种都用；字多就调宽度',
  params: [...pos(0.3, 0.46), txt('text', '标签字', '干皮友好'), num('width', '宽度', 0.24, 0.12, 0.6, 0.01), accent('#FFD23A'), INK],
  layers: [
    {
      type: 'group',
      props: { x: P('x'), y: P('y') },
      enter: IN('zoomIn', 0.22),
      exit: OUT('fade', 0.2),
      children: [
        { type: 'shape', shape: 'capsule', props: { w: P('width'), h: 0.05, fill: P('accent'), shadowColor: 'rgba(0,0,0,0.3)', shadowBlur: 0.016, shadowY: 0.004 } },
        T({ text: P('text'), size: 0.036, weight: 800, fill: P('ink') })
      ]
    }
  ]
})

add({
  id: 'kb-compliance-badge',
  layout: CARD('x'),
  name: '合规角标',
  kind: 'sticker',
  frames: 300,
  category: 'guide',
  keywords: '合规 广告 合作 AI生成 未修图 数据来源 角标',
  thumbFrame: { zoom: 5.9, cx: 0.22, cy: 0.134 },
  note:
    '半透明胶囊角标（不透明度 ≥80%）：广告 / 合作 / 内容由 AI 生成 / 未修图 / 数据来源。默认左上角顶部遮挡线下。' +
    '「不构成投资建议」「仅为普法」这类免责声明不要挂在正片上 —— 放片尾资料来源卡（add_source_credits 会按题材带上）；旁白自己念到那一句时才可以跟着那句挂',
  params: [...pos(0.22, 0.135), txt('text', '角标字', '不构成投资建议'), num('width', '宽度', 0.32, 0.12, 0.7, 0.01), accent('#D4AF37')],
  layers: [
    {
      type: 'group',
      props: { x: P('x'), y: P('y') },
      enter: IN('fade', 0.25),
      exit: OUT('fade', 0.25),
      children: [
        // 免责 / 广告标识要看得清（监管要求显著），字号不低于短边 3%
        { type: 'shape', shape: 'capsule', props: { w: P('width'), h: 0.046, fill: 'rgba(10,12,18,0.82)', stroke: 'rgba(255,255,255,0.18)', strokeWidth: 0.0015 } },
        { type: 'ellipse', props: { x: P('width', -0.5, 0.032), size: 0.014, fill: P('accent') } },
        T({ x: 0.012, text: P('text'), size: 0.032, weight: 700, fill: '#F2F3F5', maxWidth: P('width', 0.9) })
      ]
    }
  ]
})

/**
 * 资料来源角标：纪录片 / 新闻里「来源：British Pathé」那行小字。
 *
 * 和合规角标分开做：合规角标要「显著」（监管要求），来源只要「标明」——
 * 之前联网素材的出处借用合规角标（深色胶囊 + 金点 + 粗字），每段 B-roll 一个、位置宽度跟着字数变，
 * 满屏都是胶囊；字长了还会换行溢出底板（「CC BY-SA 3.0 at」）。
 * 这里是固定右上角、右对齐的一行细字：所有来源同一位置同一字号，镜头切走它就跟着切走（不做淡入淡出，
 * 相邻两段同一来源时看起来是连着的）；放不下先缩字号、再截成「…」，永远是一行。
 */
add({
  id: 'kb-source-credit',
  // 横屏时版式区贴住右边：来源固定在右上角，不随 x 在横屏里漂到中间
  layout: { maxAspect: 0.75, anchor: 1 },
  name: '资料来源角标',
  kind: 'sticker',
  frames: 150,
  category: 'guide',
  keywords: '来源 出处 资料 画面来源 图源 视频来源 署名 版权 credit source 角标',
  thumbFrame: { zoom: 6, cx: 0.922, cy: 0.119 },
  note: '纪录片式的资料来源小字：固定在右上角（顶部遮挡线下）、右对齐的一行细字 + 轻阴影，不抢画面。整片所有来源都用它，位置字号统一；字多先缩字号再截「…」，不会换行溢出。联网素材落轨时自动加',
  params: [...pos(0.735, 0.118), txt('text', '来源字', '来源：British Pathé'), num('width', '宽度', 0.44, 0.2, 0.8, 0.01)],
  layers: [
    {
      type: 'group',
      props: { x: P('x'), y: P('y') },
      // 很短的淡入淡出：同一来源的相邻镜头由 add_source_credits 合并成一条角标，只在来源换了的时候才淡
      enter: IN('fade', 0.2),
      exit: OUT('fade', 0.2),
      children: [
        T({
          text: P('text'),
          size: 0.03,
          weight: 500,
          fill: 'rgba(255,255,255,0.9)',
          align: 'right',
          maxWidth: P('width'),
          wrap: 'greedy',
          maxLines: 1,
          ellipsis: true,
          rich: false,
          shadowColor: 'rgba(0,0,0,0.75)',
          shadowBlur: 0.008,
          shadowY: 0.0015
        })
      ]
    }
  ]
})

add({
  id: 'kb-mark-circle',
  name: '手绘红圈',
  kind: 'sticker',
  frames: 75,
  category: 'guide',
  keywords: '圈 画圈 红圈 圈出 重点 标注 circle',
  thumbFrame: { zoom: 1.95, cx: 0.5, cy: 0.4 },
  note: '马克笔一笔圈出画面里的东西（0.5 秒画完）。位置 / 宽高对准要圈的区域；划重点、错题、合同条款、录屏按钮都用',
  params: [...pos(0.5, 0.4), num('w', '圈宽', 0.34, 0.05, 1, 0.01, 'transform'), num('h', '圈高', 0.08, 0.02, 0.6, 0.005, 'transform'), accent('#E60012')],
  layers: [
    {
      type: 'annotation',
      kind: 'circle',
      props: { x: P('x'), y: P('y'), w: P('w'), h: P('h'), color: P('accent'), strokeWidth: 0.007, roughness: 3.5, start: 0.1, dur: 0.5 },
      exit: OUT('fade', 0.25)
    }
  ]
})

add({
  id: 'kb-mark-arrow',
  name: '手绘箭头',
  kind: 'sticker',
  frames: 75,
  category: 'guide',
  keywords: '箭头 指向 看这里 标注 arrow',
  thumbFrame: { zoom: 3.29, cx: 0.624, cy: 0.454 },
  note: '一笔画出的弧形箭头（先画弧线再画箭尖），默认从右下指向左上；用旋转换方向、位置挪到要指的东西旁边。「看这里 / 就是这个」时用',
  params: [...pos(0.62, 0.46), num('rotate', '旋转', 0, -180, 180, 1, 'transform'), num('size', '大小', 1, 0.5, 2, 0.05, 'transform'), accent('#FFD23A')],
  layers: [
    {
      type: 'path',
      // 弧线 + 箭尖在同一个等比框里（size），横竖屏下箭尖都长在弧线末端
      d: 'M92 90 C76 50 56 28 14 16 M34 4 L14 16 L28 36',
      props: {
        x: P('x'),
        y: P('y'),
        rotate: P('rotate'),
        scale: P('size'),
        size: 0.22,
        stroke: P('accent'),
        strokeWidth: 0.012,
        shadowColor: 'rgba(0,0,0,0.4)',
        shadowBlur: 0.01,
        draw: { keys: [{ s: 0.05, v: 0, ease: 'cubic.out' }, { s: 0.55, v: 1 }] }
      },
      exit: OUT('fade', 0.25)
    }
  ]
})

add({
  id: 'kb-thought-bubble',
  layout: CARD('x'),
  name: '内心 OS',
  kind: 'sticker',
  frames: 90,
  category: 'emotion',
  keywords: '内心 OS 心里话 想法 气泡 吐槽 宠物 thought',
  thumbFrame: { zoom: 4.1, cx: 0.72, cy: 0.224 },
  note: '云朵形想法气泡 + 两个小圆点尾巴，弹出后轻轻漂浮。宠物配音、情景剧、心里话、吐槽用',
  params: [...pos(0.72, 0.2), txt('text', '内心话', '本喵不想上班'), num('width', '宽度', 0.46, 0.2, 0.9, 0.01), accent('#FFFFFF'), INK],
  layers: [
    {
      type: 'group',
      props: { x: P('x'), y: P('y') },
      enter: IN('pop', 0.3),
      exit: OUT('pop', 0.2),
      loop: { preset: 'float', period: 1.6 },
      children: [
        { type: 'ellipse', props: { x: -0.12, y: 0.064, size: 0.026, fill: P('accent') } },
        { type: 'ellipse', props: { x: -0.155, y: 0.088, size: 0.015, fill: P('accent') } },
        // 椭圆铺满宽高框（cloud 形状会保持自己的比例，字多时装不下）
        { type: 'ellipse', props: { w: P('width'), h: 0.085, fill: P('accent'), shadowColor: 'rgba(0,0,0,0.3)', shadowBlur: 0.02, shadowY: 0.006 } },
        T({ text: P('text'), size: 0.04, weight: 800, fill: P('ink'), font: 'round', maxWidth: P('width', 0.78) })
      ]
    }
  ]
})

// ── 批 6：章节 / 栏目 / 进度 / 时间地点 / 取景框 ─────────────────────

add({
  id: 'kb-chapter-card',
  layout: CARD(),
  name: '章节卡',
  frames: 75,
  category: 'chapter',
  note: '换章节：强调色大编号弹出 + 章节标题上浮 + 分段进度（当前段点亮）。科普、教育、读书、长视频分段用，停 1.2–2 秒',
  params: [
    txt('text', '章节标题', '先讲结论'),
    txt('text2', '编号', '01'),
    num('current', '当前第几段', 1, 1, 4, 1, 'text'),
    num('total', '一共几段', 3, 2, 4, 1, 'text'),
    accent('#FFD23A')
  ],
  layers: [
    {
      type: 'group',
      props: { x: 0.5, y: 0.2 },
      enter: IN('fadeUp', 0.35),
      exit: OUT('fadeLeft', 0.28),
      children: [
        plate(0.72, 0.1, { radius: 0.02 }),
        T({ x: -0.3, text: P('text2'), size: 0.09, weight: 900, fill: P('accent'), align: 'left' }, { enter: IN('pop', 0.3, 0.1) }),
        { type: 'rect', props: { x: -0.125, w: 0.003, h: 0.06, fill: 'rgba(255,255,255,0.25)' } },
        T({ x: -0.09, y: -0.006, text: P('text'), size: 0.056, weight: 900, align: 'left', maxWidth: 0.44 }, { enter: IN('fadeUp', 0.3, 0.2) }),
        ...[0, 1, 2, 3].map((i) => ({
          type: 'rect',
          props: {
            x: -0.09 + i * 0.07 + 0.03,
            y: 0.036,
            w: 0.06,
            h: 0.006,
            radius: 0.003,
            fill: 'rgba(255,255,255,0.22)',
            // 第 i 段只在 total > i 时显示：opacity = total − i，渲染器夹到 0..1
            opacity: { param: 'total', offset: -i }
          }
        })),
        ...[0, 1, 2, 3].map((i) => ({
          type: 'rect',
          props: { x: -0.09 + i * 0.07 + 0.03, y: 0.036, w: 0.06, h: 0.006, radius: 0.003, fill: P('accent'), opacity: { param: 'current', offset: -i } },
          enter: IN('wipeRight', 0.3, 0.35 + i * 0.08)
        }))
      ]
    }
  ]
})

add({
  id: 'kb-progress-bar',
  name: '顶部进度条',
  frames: 450,
  category: 'chapter',
  note: '画面顶部的细进度条：整段匀速走完，左侧小胶囊写当前章节。拉满整条视频（或一个章节）用；从哪到哪走可以调',
  params: [txt('text', '当前章节', '第 2 部分 · 怎么做'), num('from', '起点', 0, 0, 1, 0.01, 'anim'), num('to', '终点', 1, 0, 1, 0.01, 'anim'), accent('#FFD23A'), INK],
  layers: [
    {
      type: 'group',
      props: { x: 0.5, y: 0.118 },
      enter: IN('fade', 0.3),
      exit: OUT('fade', 0.3),
      children: [
        { type: 'rect', props: { w: 0.9, h: 0.005, radius: 0.0025, fill: 'rgba(255,255,255,0.22)' } },
        // 已经走过的部分（0 → from），静止
        { type: 'rect', props: { x: P('from', 0.45, -0.45), w: P('from', 0.9), h: 0.005, radius: 0.0025, fill: P('accent') } },
        /**
         * 这一段要走的部分（from → to）：关键帧里不能绑参数，所以宽度用参数算好，
         * 外层 group 的原点放在 from 那一端，scaleX 按进度 0 → 1 拉开 —— 片段拉长拉短都正好走完。
         */
        {
          type: 'group',
          props: { x: P('from', 0.9, -0.45), scaleX: { keys: [{ t: 0, v: 0.001, ease: 'linear' }, { t: 1, v: 1 }] } },
          children: [
            {
              type: 'rect',
              props: { x: { add: [P('to', 0.45), P('from', -0.45)] }, w: { add: [P('to', 0.9), P('from', -0.9)] }, h: 0.005, radius: 0.0025, fill: P('accent') }
            }
          ]
        },
        {
          type: 'group',
          props: { x: -0.33, y: 0.03 },
          enter: IN('fadeDown', 0.3, 0.2),
          children: [
            { type: 'shape', shape: 'capsule', props: { w: 0.28, h: 0.04, fill: P('accent') } },
            T({ text: P('text'), size: 0.03, weight: 800, fill: P('ink'), maxWidth: 0.26, maxLines: 1 })
          ]
        }
      ]
    }
  ]
})

add({
  id: 'kb-column-badge',
  layout: CARD(0.06),
  name: '栏目角标',
  frames: 300,
  category: 'callout',
  note: '左上角栏目名 + 期数（常驻）：财经早报、普法课堂、每日一词这类系列节目。挂满整条或前 10 秒',
  params: [txt('text', '栏目名', '财经早知道'), txt('text2', '期数', 'VOL.12'), accent('#D4AF37'), INK],
  layers: [
    {
      type: 'group',
      // 左边缘落在 0.06（安全区），和 layout anchor 一致
      props: { x: 0.23, y: 0.138 },
      enter: IN('fadeDown', 0.35),
      exit: OUT('fade', 0.3),
      children: [
        { type: 'rect', props: { x: -0.04, w: 0.26, h: 0.038, radius: 0.006, fill: P('accent') } },
        T({ x: -0.04, text: P('text'), size: 0.032, weight: 900, fill: P('ink'), maxWidth: 0.24, maxLines: 1 }),
        { type: 'rect', props: { x: 0.16, w: 0.13, h: 0.038, radius: 0.006, fill: 'rgba(12,14,20,0.88)' } },
        T({ x: 0.16, text: P('text2'), size: 0.03, weight: 800, fill: '#FFFFFF', letterSpacing: 0.04, maxWidth: 0.12, maxLines: 1 })
      ]
    }
  ]
})

add({
  id: 'kb-date-stamp',
  name: '时间地点戳',
  frames: 120,
  category: 'text',
  note: 'vlog / 探店 / 旅行的落款：定位图标 + 日期（等宽字逐字打出）+ 地点。放左上角顶部遮挡线下',
  params: [txt('text', '日期', '2026.09.28 SUN'), txt('text2', '地点', '上海 · 武康路'), accent('#FFD84D')],
  layers: [
    {
      type: 'group',
      props: { x: 0.08, y: 0.15 },
      exit: OUT('fade', 0.3),
      children: [
        { type: 'shape', shape: 'pin', props: { x: 0.014, y: 0.031, size: 0.034, fill: P('accent') }, enter: IN('drop', 0.4, 0.1) },
        T({ y: -0.006, text: P('text'), size: 0.034, weight: 700, font: 'mono', align: 'left', letterSpacing: 0.06, ...LOUD, strokeWidth: 0.004 }, { enter: IN('typewriter', 0.7) }),
        T({ x: 0.04, y: 0.031, text: P('text2'), size: 0.03, weight: 700, align: 'left', ...LOUD, strokeWidth: 0.004 }, { enter: IN('fadeRight', 0.35, 0.6) })
      ]
    }
  ]
})

/** 取景框的一个角：两条边的折线，按 sx / sy 翻到四个角 */
const recCorner = (sx: 1 | -1, sy: 1 | -1): L => ({
  type: 'polyline',
  points: [[0, 1], [0, 0], [1, 0]],
  props: { x: sx * 0.4, y: sy * 0.32, size: 0.08, scaleX: -sx, scaleY: -sy, stroke: '#FFFFFF', strokeWidth: 0.004, opacity: 0.9 },
  enter: IN('fade', 0.3)
})

add({
  id: 'kb-rec-frame',
  palette: 'fixed',
  name: '取景框 REC',
  frames: 300,
  category: 'decor',
  note: 'vlog / 开箱的「录像中」取景框：四角括号 + 红点每秒闪一下 + REC + 画质标。挂满整段',
  params: [txt('text', '左上字', 'REC'), txt('text2', '右上字', '4K · 60FPS'), accent('#FF3B30')],
  layers: [
    {
      type: 'group',
      props: { x: 0.5, y: 0.47 },
      exit: OUT('fade', 0.3),
      children: [
        recCorner(-1, -1),
        recCorner(1, -1),
        recCorner(-1, 1),
        recCorner(1, 1),
        {
          type: 'ellipse',
          props: {
            x: -0.33,
            y: -0.29,
            size: 0.022,
            fill: P('accent'),
            // 1 Hz 闪烁：前半秒亮、后半秒暗，整段循环
            opacity: { keys: [{ s: 0, v: 1, hold: true }, { s: 0.5, v: 0.15, hold: true }, { s: 1, v: 1 }], loop: true }
          }
        },
        T({ x: -0.31, y: -0.29, text: P('text'), size: 0.034, weight: 800, font: 'mono', align: 'left', ...LOUD, strokeWidth: 0.003 }),
        T({ x: 0.33, y: -0.29, text: P('text2'), size: 0.03, weight: 700, font: 'mono', align: 'right', ...LOUD, strokeWidth: 0.003 })
      ]
    }
  ]
})

// ── 批 7：横条（快讯 / 行情 / 风险提示）─────────────────────────────

add({
  id: 'kb-news-flash',
  palette: 'fixed',
  name: '快讯条',
  frames: 135,
  category: 'lower',
  note: '新闻快讯横条：左侧红色「快讯」块 + 深色长条 + 标题逐字打出 + 右侧时间。财经、时事科普、政策解读用',
  params: [txt('text', '标题', '央行宣布下调存款准备金率 0.5 个百分点'), txt('text2', '标签', '快讯'), txt('time', '时间', '09:30'), accent('#E0242B')],
  layers: [
    {
      type: 'group',
      props: { x: 0.5, y: 0.16 },
      enter: IN('wipeRight', 0.3),
      exit: OUT('wipeLeft', 0.25),
      children: [
        { type: 'rect', props: { x: 0.07, w: 0.78, h: 0.055, fill: 'rgba(10,22,44,0.92)', fill2: 'rgba(6,12,26,0.95)' } },
        { type: 'rect', props: { x: -0.39, w: 0.14, h: 0.055, fill: P('accent') } },
        T({ x: -0.39, text: P('text2'), size: 0.036, weight: 900, letterSpacing: 0.08 }),
        // 不写 maxLines：打字机（reveal）只在旧文字渲染里生效，maxWidth 超长时旧渲染会加省略号
        T({ x: -0.3, text: P('text'), size: 0.034, weight: 700, align: 'left', maxWidth: 0.6 }, { enter: IN('typewriter', 1.1, 0.3) }),
        T({ x: 0.44, text: P('time'), size: 0.03, weight: 600, fill: SUB, font: 'mono', align: 'right' })
      ]
    }
  ]
})

// ── 联网素材的呈现：新闻配图卡 / 网页截图卡（search_web_media → fetch_web_media 拿到的图放进来）──

add({
  id: 'kb-news-photo',
  palette: 'light-card',
  layout: CARD(),
  name: '新闻配图卡',
  frames: 150,
  category: 'pic',
  note:
    '讲到某条新闻 / 某个事件时出：白色卡片上方是新闻配图（16:9），下面两行标题 + 来源和日期。配图选联网下载的新闻图 / 文章头图。' +
    '默认压暗背景当「切出」用（人物被压暗，不算挡脸）；关掉压暗就是普通叠加卡，会自动避让人物',
  params: [
    txt('text', '标题', '微软 25 亿美元收购《我的世界》开发商 Mojang'),
    txt('text2', '来源', '新闻来源'),
    txt('time', '日期', '2014-09-15'),
    flag('dim', '压暗背景', true),
    accent('#E0242B')
  ],
  layers: [
    // 横屏时整份文档排在居中的竖条（layout）里，w 写 4 倍才能盖满到 21:9 的整幅画面
    { type: 'rect', props: { x: 0.5, y: 0.5, w: 4, h: 1.02, fill: 'rgba(6,8,12,0.55)', visible: P('dim') }, enter: IN('fade', 0.3), exit: OUT('fade', 0.25) },
    {
      type: 'group',
      props: { x: 0.5, y: 0.42 },
      enter: IN('fadeUp', 0.4),
      exit: OUT('fade', 0.28),
      children: [
        plate(0.88, 0.4, { fill: '#FFFFFF', fill2: '#F4F4F2', radius: 0.022, shadowColor: 'rgba(0,0,0,0.45)', shadowBlur: 0.04 }),
        { type: 'image', props: { slot: 1, y: -0.058, w: 0.82, h: 0.258, radius: 0.014, fit: 'cover' }, enter: IN('fade', 0.5, 0.1) },
        T(
          { x: 0, y: 0.115, text: P('text'), size: 0.04, weight: 800, fill: '#141414', align: 'left', lineHeight: 1.3, maxWidth: 0.8, maxLines: 2 },
          { enter: IN('fadeUp', 0.35, 0.3) }
        ),
        { type: 'rect', props: { x: -0.395, y: 0.172, w: 0.008, h: 0.018, radius: 0.002, fill: P('accent') }, enter: IN('fade', 0.3, 0.5) },
        T({ x: -0.38, y: 0.172, text: P('text2'), size: 0.026, weight: 700, fill: '#555A63', align: 'left', maxWidth: 0.5 }, { enter: IN('fade', 0.3, 0.5) }),
        T({ x: 0.4, y: 0.172, text: P('time'), size: 0.026, weight: 600, fill: '#8A8F98', align: 'right', font: 'mono' }, { enter: IN('fade', 0.3, 0.55) })
      ]
    }
  ]
})

add({
  id: 'kb-web-shot',
  palette: 'fixed',
  layout: CARD(),
  name: '网页截图卡',
  frames: 150,
  category: 'pic',
  note: '新闻网页 / 帖子截图的展示：背景压暗，截图装在圆角卡里从下方浮起并轻微放大，底部「来源」胶囊。配图选 screenshot_webpage / fetch_web_media 截的网页图（手机版竖图最合适）',
  params: [txt('text2', '来源', '来源：新闻网站'), flag('dim', '压暗背景', true), accent('#E0242B')],
  layers: [
    // 横屏时整份文档排在居中的竖条（layout）里，w 写 4 倍才能盖满到 21:9 的整幅画面
    { type: 'rect', props: { x: 0.5, y: 0.5, w: 4, h: 1.02, fill: 'rgba(6,8,12,0.62)', visible: P('dim') }, enter: IN('fade', 0.3), exit: OUT('fade', 0.25) },
    {
      type: 'group',
      props: { x: 0.5, y: 0.45 },
      enter: IN('zoomIn', 0.45),
      exit: OUT('fade', 0.28),
      children: [
        plate(0.76, 0.62, { fill: '#FFFFFF', fill2: '#FFFFFF', radius: 0.03, shadowColor: 'rgba(0,0,0,0.55)', shadowBlur: 0.05 }),
        // focusY 0：截图从顶部开始裁（标题、发布时间都在最上面）
        { type: 'image', props: { slot: 1, w: 0.72, h: 0.6, radius: 0.024, fit: 'cover', focusY: 0 } },
        { type: 'rect', props: { y: 0.355, w: 0.5, h: 0.04, radius: 0.02, fill: 'rgba(14,16,22,0.9)' }, enter: IN('fadeUp', 0.3, 0.35) },
        { type: 'ellipse', props: { x: -0.21, y: 0.355, w: 0.012, h: 0.012 * (9 / 16), fill: P('accent') }, enter: IN('fade', 0.3, 0.4) },
        T({ x: 0.012, y: 0.356, text: P('text2'), size: 0.026, weight: 700, fill: '#FFFFFF', maxWidth: 0.42, maxLines: 1 }, { enter: IN('fade', 0.3, 0.4) })
      ]
    }
  ]
})

add({
  id: 'kb-ticker-tape',
  name: '行情滚动条',
  frames: 300,
  category: 'lower',
  note: '顶部深色行情条，文字从右往左匀速滚过；左侧固定「行情」标签。**…** 里的字用强调色（默认红色表示上涨）',
  params: [
    txt('text', '滚动内容', '上证指数 3288.6 **▲0.8%**　　深证成指 10821.3 ▼0.3%　　创业板指 2201.5 **▲1.2%**　　恒生指数 18652.4 **▲0.6%**'),
    txt('text2', '标签', '行情'),
    accent('#F23645')
  ],
  layers: [
    {
      type: 'group',
      props: { x: 0.5, y: 0.125 },
      enter: IN('fade', 0.3),
      exit: OUT('fade', 0.3),
      children: [
        { type: 'rect', props: { w: 1, h: 0.04, fill: 'rgba(8,12,20,0.9)' } },
        /**
         * 匀速滚动（按秒写 + 循环）：约 120 px/秒（竖屏 1080 宽），片段多长都是同一速度。
         * 富文本（rich）里 x 是文字框中心、框宽上限 0.95 画面宽，所以起点 0.975 = 文字左端刚好在画面右边外。
         */
        T({
          y: 0.001,
          x: { keys: [{ s: 0, v: 0.975, ease: 'linear' }, { s: 24, v: -1.745 }], loop: true },
          text: P('text'),
          size: 0.03,
          weight: 700,
          align: 'left',
          accent: P('accent'),
          rich: true
        }),
        { type: 'rect', props: { x: -0.44, w: 0.12, h: 0.04, fill: '#D4AF37' } },
        T({ x: -0.44, y: 0.001, text: P('text2'), size: 0.03, weight: 900, fill: '#111111' })
      ]
    }
  ]
})

add({
  id: 'kb-risk-bar',
  palette: 'fixed',
  layout: CARD(),
  name: '风险提示条',
  frames: 120,
  category: 'callout',
  note: '黄底黑字警示条：⚠ 三角 + 一句提示，从左擦入。避坑、安全提示、高风险动作、财经风险提示用（停 ≥3 秒）',
  params: [txt('text', '提示语', '注意：投资有风险，入市需谨慎'), accent('#FFD84D'), INK],
  layers: [
    {
      type: 'group',
      props: { x: 0.5, y: 0.16 },
      enter: IN('wipeRight', 0.3),
      exit: OUT('fade', 0.25),
      children: [
        { type: 'rect', props: { w: 0.88, h: 0.05, radius: 0.008, fill: P('accent'), shadowColor: 'rgba(0,0,0,0.35)', shadowBlur: 0.02, shadowY: 0.006 } },
        { type: 'shape', shape: 'triangle', props: { x: -0.39, size: 0.042, fill: P('ink') }, loop: { preset: 'pulse', period: 1 } },
        T({ x: -0.39, y: 0.004, text: '!', size: 0.03, weight: 900, fill: P('accent') }),
        T({ x: -0.35, text: P('text'), size: 0.034, weight: 800, fill: P('ink'), align: 'left', maxWidth: 0.76 })
      ]
    }
  ]
})

// ── 批 8：时间线 / 对比表 / 清单 ─────────────────────────────────────

add({
  id: 'kb-timeline',
  layout: CARD(),
  name: '时间线',
  frames: 180,
  category: 'info',
  note: '横向时间轴：轴线生长，4 个节点依次点亮，上面日期、下面事件。案件经过、历史、装修工序、vlog 行程用',
  params: [
    txt('text', '标题', '事情是怎么发生的'),
    ...[1, 2, 3, 4].flatMap((i) => [txt(`d${i}`, `节点 ${i} 时间`, ['3 月', '5 月', '8 月', '12 月'][i - 1] as string), txt(`e${i}`, `节点 ${i} 事件`, ['签合同', '交定金', '发现问题', '起诉'][i - 1] as string)]),
    accent('#FFD23A')
  ],
  layers: [
    {
      type: 'group',
      props: { x: 0.5, y: 0.52 },
      enter: IN('fadeUp', 0.4),
      exit: OUT('fade', 0.3),
      children: [
        plate(0.9, 0.2),
        T({ x: -0.41, y: -0.07, text: P('text'), size: 0.04, weight: 800, align: 'left', maxWidth: 0.8 }),
        { type: 'rect', props: { x: 0, y: 0.018, w: 0.78, h: 0.004, fill: 'rgba(255,255,255,0.25)' }, enter: IN('wipeRight', 0.6, 0.2) },
        ...[0, 1, 2, 3].flatMap((i) => {
          const x = -0.33 + i * 0.22
          const d = 0.5 + i * 0.35
          return [
            { type: 'ellipse', props: { x, y: 0.018, size: 0.026, fill: P('accent') }, enter: IN('pop', 0.3, d) },
            T({ x, y: -0.018, text: P(`d${i + 1}`), size: 0.03, weight: 800, fill: P('accent'), maxWidth: 0.2 }, { enter: IN('fadeDown', 0.3, d) }),
            T({ x, y: 0.058, text: P(`e${i + 1}`), size: 0.032, weight: 700, maxWidth: 0.2 }, { enter: IN('fadeUp', 0.3, d + 0.1) })
          ]
        })
      ]
    }
  ]
})

add({
  id: 'kb-compare-table',
  layout: CARD(),
  name: '参数对比表',
  frames: 180,
  category: 'info',
  note: 'A / B 两列对比表：表头 + 3 行（行名 / A 值 / B 值）逐行出现，A 列用强调色。数码参数、房产、理财产品、母婴好物对比用',
  params: [
    txt('text', 'A 名称', '方案 A'),
    txt('text2', 'B 名称', '方案 B'),
    ...[1, 2, 3].flatMap((i) => [
      txt(`k${i}`, `第 ${i} 行名`, ['价格', '续航', '重量'][i - 1] as string),
      txt(`a${i}`, `第 ${i} 行 A`, ['¥2999', '2 天', '180g'][i - 1] as string),
      txt(`b${i}`, `第 ${i} 行 B`, ['¥4599', '1 天', '205g'][i - 1] as string)
    ]),
    accent('#FFD23A')
  ],
  layers: [
    {
      type: 'group',
      props: { x: 0.5, y: 0.52 },
      enter: IN('fadeUp', 0.4),
      exit: OUT('fade', 0.3),
      children: [
        plate(0.88, 0.22),
        { type: 'rect', props: { x: 0.02, w: 0.26, h: 0.2, radius: 0.012, fill: 'rgba(255,255,255,0.06)' } },
        T({ x: 0.02, y: -0.076, text: P('text'), size: 0.036, weight: 900, fill: P('accent'), maxWidth: 0.25 }),
        T({ x: 0.3, y: -0.076, text: P('text2'), size: 0.036, weight: 900, fill: SUB, maxWidth: 0.25 }),
        { type: 'rect', props: { y: -0.05, w: 0.8, h: 0.002, fill: 'rgba(255,255,255,0.18)' } },
        ...[0, 1, 2].flatMap((i) => {
          const y = -0.016 + i * 0.044
          const d = 0.4 + i * 0.3
          return [
            T({ x: -0.38, y, text: P(`k${i + 1}`), size: 0.032, weight: 600, fill: SUB, align: 'left', maxWidth: 0.22 }, { enter: IN('fadeRight', 0.3, d) }),
            T({ x: 0.02, y, text: P(`a${i + 1}`), size: 0.036, weight: 800, fill: P('accent'), maxWidth: 0.25 }, { enter: IN('fadeUp', 0.3, d + 0.05) }),
            T({ x: 0.3, y, text: P(`b${i + 1}`), size: 0.036, weight: 700, maxWidth: 0.25 }, { enter: IN('fadeUp', 0.3, d + 0.1) })
          ]
        })
      ]
    }
  ]
})

add({
  id: 'kb-item-list',
  layout: CARD(),
  name: '清单卡',
  frames: 180,
  category: 'info',
  note: '左名称右数值的清单：食材用量、装修花费、vlog 一天花了多少、身材数据。4 行逐行出现，最后一行合计用强调色',
  params: [
    txt('text', '标题', '今天一共花了'),
    ...[1, 2, 3, 4].flatMap((i) => [
      txt(`n${i}`, `第 ${i} 行名称`, ['早餐', '地铁', '午饭', '合计'][i - 1] as string),
      txt(`v${i}`, `第 ${i} 行数值`, ['¥12', '¥6', '¥28', '¥46'][i - 1] as string)
    ]),
    accent('#FFD23A')
  ],
  layers: [
    {
      type: 'group',
      props: { x: 0.5, y: 0.5 },
      enter: IN('fadeUp', 0.4),
      exit: OUT('fade', 0.3),
      children: [
        plate(0.7, 0.25),
        T({ x: -0.3, y: -0.094, text: P('text'), size: 0.04, weight: 800, align: 'left', maxWidth: 0.6 }),
        ...[0, 1, 2, 3].flatMap((i) => {
          const y = -0.046 + i * 0.044
          const last = i === 3
          return [
            ...(last ? [{ type: 'rect', props: { y: y - 0.023, w: 0.6, h: 0.002, fill: 'rgba(255,255,255,0.25)' } }] : []),
            T({ x: -0.3, y, text: P(`n${i + 1}`), size: 0.034, weight: last ? 800 : 600, fill: last ? P('accent') : '#FFFFFF', align: 'left', maxWidth: 0.38 }, {
              enter: IN('fadeRight', 0.3, 0.4 + i * 0.35)
            }),
            T({ x: 0.3, y, text: P(`v${i + 1}`), size: 0.036, weight: 800, fill: last ? P('accent') : '#FFFFFF', align: 'right', font: 'mono' }, { enter: IN('fadeLeft', 0.3, 0.45 + i * 0.35) })
          ]
        })
      ]
    }
  ]
})

// ── 批 9：对话 / 单词 / 前后对比 / 计时 ──────────────────────────────

/** 一条聊天气泡：左边白、右边强调色（默认微信绿），逐条弹出 */
const chatRow = (i: number, right: boolean): L => ({
  type: 'group',
  props: { x: right ? 0.14 : -0.14, y: -0.07 + i * 0.07 },
  enter: IN('pop', 0.3, 0.3 + i * 0.8),
  children: [
    {
      type: 'shape',
      shape: 'bubble',
      props: {
        w: 0.52,
        h: 0.052,
        radius: 0.014,
        pointer: right ? 'right' : 'left',
        pointerLength: 0.014,
        pointerBase: 0.02,
        pointerPos: 0.5,
        fill: right ? P('accent') : '#FFFFFF',
        shadowColor: 'rgba(0,0,0,0.25)',
        shadowBlur: 0.012,
        shadowY: 0.004
      }
    },
    T({ text: P(`m${i + 1}`), size: 0.032, weight: 600, fill: '#111111', maxWidth: 0.46 })
  ]
})

add({
  id: 'kb-chat-bubbles',
  palette: 'fixed',
  layout: CARD(),
  name: '聊天气泡',
  frames: 165,
  category: 'social',
  note: '三条聊天记录逐条弹出（左 / 右 / 左）：复现对话、老板和员工、情侣吵架、法律案例聊天证据。截图里的真实信息记得打码',
  params: [txt('m1', '第 1 条（左）', '这个方案明天能交吗？'), txt('m2', '第 2 条（右）', '可以，今晚加个班'), txt('m3', '第 3 条（左）', '好的，辛苦了'), accent('#95EC69')],
  layers: [
    {
      type: 'group',
      props: { x: 0.5, y: 0.5 },
      exit: OUT('fadeUp', 0.3),
      children: [chatRow(0, false), chatRow(1, true), chatRow(2, false)]
    }
  ]
})

add({
  id: 'kb-word-card',
  palette: 'light-card',
  layout: CARD(),
  name: '单词卡',
  frames: 150,
  category: 'info',
  note: '背单词 / 学公式：大号单词 + 音标 + 词性胶囊 + 中文释义 + 例句，依次出现。英语、考研、K12 讲解用',
  params: [
    txt('text', '单词', 'serendipity'),
    txt('text2', '音标', '/ˌserənˈdɪpəti/'),
    txt('pos', '词性', 'n.'),
    txt('mean', '释义', '意外发现美好事物的运气'),
    txt('ex', '例句', 'Meeting you was pure serendipity.'),
    accent('#FFE400'),
    INK
  ],
  layers: [
    {
      type: 'group',
      props: { x: 0.5, y: 0.5 },
      enter: IN('fadeUp', 0.4),
      exit: OUT('fade', 0.3),
      children: [
        plate(0.86, 0.25, { fill: '#FFFFFF', fill2: '#F4F4F2', radius: 0.026 }),
        T({ x: -0.37, y: -0.082, text: P('text'), size: 0.072, weight: 900, fill: '#111111', align: 'left', font: 'serif', maxWidth: 0.74 }, { enter: IN('fadeUp', 0.35, 0.15) }),
        T({ x: -0.37, y: -0.026, text: P('text2'), size: 0.03, weight: 500, fill: '#6B7280', align: 'left' }, { enter: IN('fade', 0.3, 0.35) }),
        { type: 'shape', shape: 'capsule', props: { x: -0.33, y: 0.022, w: 0.09, h: 0.038, fill: P('accent') }, enter: IN('pop', 0.25, 0.55) },
        T({ x: -0.33, y: 0.022, text: P('pos'), size: 0.03, weight: 900, fill: P('ink') }, { enter: IN('pop', 0.25, 0.55) }),
        T({ x: -0.27, y: 0.022, text: P('mean'), size: 0.04, weight: 800, fill: '#111111', align: 'left', maxWidth: 0.64 }, { enter: IN('fadeRight', 0.3, 0.6) }),
        T({ x: -0.37, y: 0.078, text: P('ex'), size: 0.03, weight: 500, fill: '#4B5563', align: 'left', maxWidth: 0.74 }, { enter: IN('fade', 0.4, 0.9) })
      ]
    }
  ]
})

add({
  id: 'kb-before-after',
  name: '前后对比标签',
  frames: 150,
  category: 'decor',
  note: '左右分屏对比的标注层：中线从上到下画出 + 两侧 BEFORE / AFTER 标签 + 底部一行说明。配左右分屏效果或拼接画面用；对比要同光同机位不修图',
  params: [txt('text', '左标签', 'BEFORE'), txt('text2', '右标签', 'AFTER'), txt('note', '说明', '同光线 · 同机位 · 未修图'), accent('#FFD23A'), INK],
  layers: [
    {
      type: 'group',
      exit: OUT('fade', 0.3),
      children: [
        { type: 'rect', props: { w: 0.006, h: 1, fill: '#FFFFFF', opacity: 0.9 }, enter: IN('wipeDown', 0.5) },
        {
          type: 'group',
          props: { x: -0.25, y: -0.3 },
          enter: IN('pop', 0.3, 0.3),
          children: [{ type: 'shape', shape: 'capsule', props: { w: 0.26, h: 0.042, fill: 'rgba(12,14,20,0.85)' } }, T({ text: P('text'), size: 0.032, weight: 900, letterSpacing: 0.12 })]
        },
        {
          type: 'group',
          props: { x: 0.25, y: -0.3 },
          enter: IN('pop', 0.3, 0.45),
          children: [{ type: 'shape', shape: 'capsule', props: { w: 0.26, h: 0.042, fill: P('accent') } }, T({ text: P('text2'), size: 0.032, weight: 900, fill: P('ink'), letterSpacing: 0.12 })]
        },
        T({ y: 0.1, text: P('note'), size: 0.03, weight: 700, ...LOUD, strokeWidth: 0.004 }, { enter: IN('fadeUp', 0.3, 0.7) })
      ]
    }
  ]
})

add({
  id: 'kb-countdown-ring',
  layout: CARD(0.88),
  name: '倒计时环',
  frames: 300,
  category: 'chart',
  note: '圆环倒计时：环随时间走完、中间秒数从 N 数到 0。健身组间休息、做菜计时、考试倒计时用；片段时长设成和秒数一样',
  params: [num('secs', '秒数', 10, 1, 120, 1, 'text'), txt('text', '标签', '休息'), accent('#C6FF00')],
  layers: [
    {
      type: 'group',
      props: { x: 0.78, y: 0.22 },
      enter: IN('pop', 0.3),
      exit: OUT('fade', 0.25),
      children: [
        { type: 'ellipse', props: { size: 0.2, fill: 'rgba(10,12,18,0.72)' } },
        { type: 'arc', props: { size: 0.17, stroke: 'rgba(255,255,255,0.14)', strokeWidth: 0.014, start: -90, sweep: 360 } },
        {
          type: 'arc',
          props: { size: 0.17, stroke: P('accent'), strokeWidth: 0.014, start: -90, sweep: { keys: [{ t: 0, v: 360, ease: 'linear' }, { t: 1, v: 0 }] } }
        },
        {
          type: 'counter',
          format: { mode: 'plain', decimals: 0 },
          props: { from: P('secs'), to: 0, start: 0, dur: P('secs'), ease: 'linear', size: 0.07, weight: 900, font: 'mono' }
        },
        // 标签放在环的左边：环是等比的（size），圆里再上下叠字，横竖屏总有一种会压到环
        T({ x: -0.125, text: P('text'), size: 0.034, weight: 800, align: 'right', ...LOUD, strokeWidth: 0.004 })
      ]
    }
  ]
})

add({
  id: 'kb-set-counter',
  layout: CARD(0.93),
  name: '组数计数',
  frames: 90,
  category: 'callout',
  note: '健身角标：「3 × 12」大字 + 动作名，荧光色，弹跳入场。跟练、组数、次数、第几组用',
  params: [txt('text', '组数', '3 × 12'), txt('text2', '动作名', '深蹲'), accent('#C6FF00')],
  layers: [
    {
      type: 'group',
      props: { x: 0.76, y: 0.2 },
      enter: IN('drop', 0.45),
      exit: OUT('fade', 0.25),
      children: [
        plate(0.34, 0.12, { radius: 0.02 }),
        T({ y: -0.018, text: P('text'), size: 0.064, weight: 900, fill: P('accent'), font: 'mono' }),
        T({ y: 0.036, text: P('text2'), size: 0.034, weight: 800, fill: '#FFFFFF', maxWidth: 0.3, maxLines: 1 })
      ]
    }
  ]
})
