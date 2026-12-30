/**
 * 艺术字：按**笔画**画出来的书法 / 手写 / 涂鸦字（handLetter.ts），不是换字体。
 *
 * 每张都能改文字、换笔刷（毛笔 / 描红 / 马克笔 / 蜡笔 / 签字笔 / 泡泡 / 霓虹 / 灯泡 / 立体）、
 * 调错落、手抖、飞白、立体厚度、点画换爱心星星、字下拖尾，默认逐笔书写入场。
 * 另有「手绘涂鸦」：爱心、箭头、圈、星星、闪电、强调线……同一套笔刷一笔一笔画出来。
 * 预设取自口播网感包装里常见的字（Z嗯教程：黄色毛笔开场字、立体「第N招」、泡泡彩字、霓虹手写）。
 */

import {
  HAND_DOTS,
  HAND_DOT_LABEL,
  HAND_REVEALS,
  HAND_REVEAL_LABEL,
  HAND_STYLES,
  HAND_STYLE_LABEL,
  handSpec,
  handWriteSeconds,
  paintHandText,
  paintLetterElements,
  handElements,
  parsePalette,
  type HandDot,
  type HandReveal,
  type HandStyle
} from '../handLetter'
import { inspectingObjects, registerPaintNode } from '../paintObjects'
import type { ObjectState } from '../objectLayers'
import type { StickerAssetDef } from '../stickers'
import { pColor, pRange, pSelect, pText, pToggle, pack, type PackSpec, type S } from './kit'

export const ART_STICKERS: StickerAssetDef[] = []
const add = (spec: Omit<PackSpec, 'cat'>): void => {
  ART_STICKERS.push(pack({ ...spec, cat: 'art' }))
}

const pick = <T extends string>(list: readonly T[], v: string, def: T): T => ((list as readonly string[]).includes(v) ? (v as T) : def)

type ArtPreset = {
  style: HandStyle
  text: string
  color: string
  color2?: string
  palette?: string
  edge?: string
  edgeWidth?: number
  depth?: number
  depthColor?: string
  weight?: number
  messy?: number
  jitter?: number
  slant?: number
  dry?: number
  wave?: number
  dots?: HandDot
  decorColor?: string
  swoosh?: boolean
  swooshColor?: string
  vertical?: boolean
  reveal?: HandReveal
  boil?: number
  glow?: number
  glowColor?: string
  /** 自定义笔画（手绘涂鸦）；给了就只画它 */
  d?: string
  /** 字号（贴纸单位） */
  size?: number
}

function artParams(o: ArtPreset, doodle: boolean): ReturnType<typeof pText>[] {
  return [
    ...(doodle ? [] : [pText('text', '文字（\\n 换行）', o.text)]),
    pSelect('style', '笔刷', o.style, HAND_STYLES.map((s) => [s, HAND_STYLE_LABEL[s]] as [string, string])),
    // 填了「逐字轮换色」就按它一个字一个色，主色 / 渐变不用（handLetter 的 fillOf：palette 优先）
    { ...pColor('color', '主色', o.color), when: [{ key: 'palette', is: [''] }] },
    // 灯泡点阵一颗颗画灯珠：不走渐变，也不替换点画
    { ...pToggle('grad', '渐变（主色 → 渐变色）', Boolean(o.color2)), when: [{ key: 'palette', is: [''] }, { key: 'style', not: ['dots'] }] },
    { ...pColor('color2', '渐变终色', o.color2 ?? '#ffffff'), when: [{ key: 'grad', is: [true] }, { key: 'palette', is: [''] }, { key: 'style', not: ['dots'] }] },
    ...(doodle ? [] : [pText('palette', '逐字轮换色（逗号分隔，留空不用）', o.palette ?? '')]),
    pToggle('edgeOn', '外描边（贴纸白边 / 黑边）', Boolean(o.edge)),
    { ...pColor('edge', '描边色', o.edge ?? '#ffffff'), when: [{ key: 'edgeOn', is: [true] }] },
    { ...pRange('edgeWidth', '描边粗细', o.edgeWidth ?? 0.05, 0, 0.2, 0.005), when: [{ key: 'edgeOn', is: [true] }] },
    pRange('depth', '立体厚度', o.depth ?? 0, 0, 0.25, 0.005),
    { ...pColor('depthColor', '立体侧面色', o.depthColor ?? '#2b1a00'), when: [{ key: 'depth', not: [0] }] },
    pRange('weight', '笔画粗细', o.weight ?? 1, 0.4, 2.5, 0.05),
    pRange('messy', '错落（每字歪一点）', o.messy ?? 0, 0, 1.5, 0.05),
    pRange('wave', '基线波浪', o.wave ?? 0, 0, 1.5, 0.05),
    pRange('jitter', '手抖', o.jitter ?? 0.004, 0, 0.04, 0.001),
    pRange('slant', '倾斜', o.slant ?? 0, -30, 30, 1, 'look', '°'),
    // 飞白只有毛笔画（handLetter 的 dryStreaks），颗粒只有蜡笔画；别的笔刷拖了没反应
    { ...pRange('dry', '飞白 / 颗粒', o.dry ?? 0.35, 0, 1, 0.01), when: [{ key: 'style', is: ['brush', 'crayon'] }] },
    ...(doodle
      ? []
      : [
        { ...pSelect('dots', '点画替换（拆字装饰）', o.dots ?? 'none', HAND_DOTS.map((s) => [s, HAND_DOT_LABEL[s]] as [string, string])), when: [{ key: 'style', not: ['dots'] }] },
        { ...pColor('decorColor', '装饰色', o.decorColor ?? '#ff4d6d'), when: [{ key: 'dots', not: ['none'] }, { key: 'style', not: ['dots'] }] },
        pToggle('swoosh', '字下毛笔拖尾', o.swoosh ?? false),
        { ...pColor('swooshColor', '拖尾色', o.swooshColor ?? o.color), when: [{ key: 'swoosh', is: [true] }] },
        pToggle('vertical', '竖排', o.vertical ?? false)
      ]),
    pRange('glow', '外发光', o.glow ?? 0, 0, 0.6, 0.01),
    { ...pColor('glowColor', '发光色', o.glowColor ?? o.color), when: [{ key: 'glow', not: [0] }] },
    pSelect('reveal', '出现方式', o.reveal ?? 'stroke', HAND_REVEALS.map((s) => [s, HAND_REVEAL_LABEL[s]] as [string, string]), 'anim'),
    pRange('writeSec', '书写时长（0 = 按笔画数自动）', 0, 0, 8, 0.1, 'anim', '秒'),
    pRange('boil', '手绘抖动（帧/秒，0 = 不抖）', o.boil ?? 0, 0, 15, 1, 'anim')
  ]
}

function drawArt(s: S, o: ArtPreset): void {
  const text = o.d ? '' : s.str('text', o.text)
  const spec = handSpec({
    text,
    d: o.d ?? '',
    size: o.size ?? 56,
    style: pick(HAND_STYLES, s.str('style', o.style), o.style),
    fill: s.col('color', o.color),
    fill2: s.on('grad', Boolean(o.color2)) ? s.col('color2', o.color2 ?? '#ffffff') : '',
    palette: parsePalette(s.str('palette', o.palette ?? '')),
    edge: s.on('edgeOn', Boolean(o.edge)) ? s.col('edge', o.edge ?? '#ffffff') : '',
    edgeWidth: s.num('edgeWidth', o.edgeWidth ?? 0.05),
    depth: s.num('depth', o.depth ?? 0),
    depthColor: s.col('depthColor', o.depthColor ?? '#2b1a00'),
    weight: s.num('weight', o.weight ?? 1),
    messy: s.num('messy', o.messy ?? 0),
    wave: s.num('wave', o.wave ?? 0),
    jitter: s.num('jitter', o.jitter ?? 0.004),
    slant: s.num('slant', o.slant ?? 0),
    dry: s.num('dry', o.dry ?? 0.35),
    dots: pick(HAND_DOTS, s.str('dots', o.dots ?? 'none'), 'none'),
    decorColor: s.col('decorColor', o.decorColor ?? '#ff4d6d'),
    swoosh: s.on('swoosh', o.swoosh ?? false),
    swooshColor: s.col('swooshColor', o.swooshColor ?? o.color),
    vertical: s.on('vertical', o.vertical ?? false),
    reveal: pick(HAND_REVEALS, s.str('reveal', o.reveal ?? 'stroke'), 'stroke'),
    boil: s.num('boil', o.boil ?? 0),
    glow: s.num('glow', o.glow ?? 0),
    glowColor: s.col('glowColor', o.glowColor ?? o.color),
    seed: 7
  })
  const sec = s.num('writeSec', 0) || handWriteSeconds(spec.text, spec.d)
  const write = s.still ? 1 : (s.t - 0.06) / Math.max(0.1, sec)
  if (inspectingObjects()) {
    const member = typeof s.v.__letterMember === 'string' ? s.v.__letterMember : undefined
    const text = typeof s.v.objText === 'string' ? s.v.objText : undefined
    for (const entry of handElements(spec, member, text)) registerPaintNode(entry)
    return
  }
  const frame = { write, time: s.rt }
  const state = s.v.__objectState
  if (typeof state === 'string' && state.includes('"letter-')) {
    const speed = Math.max(.05, Math.min(8, s.num('speed', 1)))
    paintLetterElements(s.c, spec, frame, JSON.parse(state) as ObjectState, time => ({
      time, write: s.still ? 1 : (time * speed - .06) / Math.max(.1, sec)
    }))
  } else paintHandText(s.c, spec, frame)
}

function art(id: string, name: string, kw: string, note: string, o: ArtPreset, box: [number, number] = [260, 130], at: [number, number] = [0.5, 0.3]): void {
  add({
    id,
    name,
    box,
    at,
    sec: 4,
    thumbAt: 3.2,
    kw: `艺术字 花字 手写 笔画 书写 ${kw}`,
    note,
    params: artParams(o, Boolean(o.d)),
    draw: (s) => drawArt(s, o)
  })
}

art('pk-art-brush', '毛笔书法字', '毛笔 书法 国风 墨迹 飞白 金句 标题', '黑墨毛笔逐笔写出：横细竖粗、起笔顿笔、撇捺出锋、笔尾飞白。可换任意笔刷', {
  style: 'brush',
  text: '人间值得',
  color: '#111111',
  dry: 0.45,
  // 黑墨配白边：深色画面上也认得出
  edge: '#ffffff',
  edgeWidth: 0.07
})
art('pk-art-brush-gold', '黄色毛笔开场字', '开场 今天分享 黄字 毛笔 错落 网感', '网感开场常用：黄色毛笔大字每字歪一点，带深色立体底，逐笔写出（压在口播画面上也清楚）', {
  style: 'brush',
  text: '今天分享',
  color: '#ffd23a',
  messy: 0.55,
  depth: 0.035,
  depthColor: '#3a2600',
  dry: 0.3,
  weight: 1.15
})
art('pk-art-kai', '描红楷书', '楷书 描红 书法 笔顺 写字 教学 永字八法', '真实楷书笔画轮廓，红笔沿笔顺一笔一笔描出来（带一点手抖，像手写描红）', {
  style: 'kai',
  text: '一笔一画',
  color: '#c8102e',
  jitter: 0.003
})
art('pk-art-marker', '马克笔手写', '马克笔 手写 重点 标注 便签', '斜切笔头马克笔：横竖粗细随方向变，笔画交叠处颜色更深', {
  style: 'marker',
  text: '重点来了',
  color: '#ff3b6b',
  messy: 0.25
})
art('pk-art-chalk', '粉笔板书', '粉笔 黑板 板书 蜡笔 涂鸦 上课 学习', '粉笔 / 蜡笔叠笔加颗粒，逐帧手绘抖动（像定格动画），适合黑板、学习类', {
  style: 'crayon',
  text: '划重点',
  color: '#fff6c8',
  dry: 0.6,
  boil: 8,
  jitter: 0.006
})
art('pk-art-pen', '手账签字笔', '手账 签字笔 日记 vlog 细线 草稿 便签', '细签字笔双描草稿线，手账 / vlog 文字', {
  style: 'pen',
  text: 'my day\n今日份记录',
  color: '#1f3a93',
  edge: '#ffffff',
  edgeWidth: 0.08,
  size: 46,
  messy: 0.2,
  wave: 0.3
})
art('pk-art-bubble', '泡泡彩色胖字', '泡泡字 胖字 可爱 综艺 彩色 活泼 网感', '圆头粗笔泡泡字：逐字换色、深色轮廓、立体底、左上高光（「活泼有网感」那种）', {
  style: 'bubble',
  text: '活泼有网感',
  color: '#ff6b9d',
  palette: '#ff6b9d,#ffd23a,#4ecdc4,#a78bfa,#ff8a3d',
  edge: '#2a1840',
  edgeWidth: 0.05,
  depth: 0.04,
  depthColor: '#2a1840',
  messy: 0.35
})
art('pk-art-neon', '霓虹灯管手写', '霓虹 灯管 发光 夜景 赛博 招牌', '发光灯管 + 白芯，一笔一笔点亮', {
  style: 'neon',
  text: 'LIVE 网感',
  color: '#22d3ee',
  glow: 0.12,
  glowColor: '#22d3ee'
})
art('pk-art-bulb', '灯泡点阵字', '灯泡 点阵 招牌 马戏团 开业 复古', '沿笔画排一串灯珠，逐笔亮起', {
  style: 'dots',
  text: 'OPEN',
  color: '#ffcc33'
})
art('pk-art-block', '立体块字（第N招）', '第一招 第1招 章节 立体字 3D 厚字 序号', '厚笔立体块字：白→黄渐变 + 黑色立体侧面（「第1招」章节卡那种）', {
  style: 'block',
  text: '第1招',
  color: '#ffffff',
  color2: '#ffd23a',
  edge: '#111111',
  edgeWidth: 0.04,
  depth: 0.08,
  depthColor: '#111111',
  slant: 8
})
art('pk-art-heart-dots', '爱心点画字', '爱心 可爱 少女 恋爱 拆字 装饰', '笔画里的「点」换成小爱心，配一笔红色毛笔拖尾', {
  style: 'brush',
  text: '好可爱',
  color: '#2b2b2b',
  edge: '#ffffff',
  edgeWidth: 0.07,
  dots: 'heart',
  decorColor: '#ff4d6d',
  swoosh: true,
  swooshColor: '#ff4d6d',
  messy: 0.4
})

// ── 手绘涂鸦：同一套笔刷画图形 ───────────────────────────────────────

const DOODLES: Array<[string, string, string, string]> = [
  ['heart', '手绘爱心', '爱心 喜欢 心动', 'M50 88 C20 66 4 46 4 28 C4 14 16 4 28 4 C38 4 46 10 50 18 C54 10 62 4 72 4 C84 4 96 14 96 28 C96 46 80 66 50 88 Z'],
  ['arrow', '手绘箭头', '箭头 指向 看这里', 'M6 74 C28 44 56 30 90 34 M70 18 L91 34 L72 52'],
  ['circle', '手绘圈', '圈 圈出 重点 标注', 'M54 10 C80 12 96 30 94 52 C92 76 68 92 44 90 C18 88 4 68 6 46 C8 24 30 8 60 14'],
  ['star', '手绘星星', '星星 亮点 收藏', 'M50 6 L61 38 L95 38 L67 58 L78 92 L50 71 L22 92 L33 58 L5 38 L39 38 Z'],
  ['bolt', '手绘闪电', '闪电 震惊 冲击', 'M58 4 L26 54 L50 54 L38 96 L78 40 L54 40 L66 4 Z'],
  ['burst', '强调线', '强调 放射线 感叹 惊讶', 'M22 34 L6 18 M50 24 L50 2 M78 34 L94 18 M14 56 L0 56 M86 56 L100 56'],
  ['wave', '波浪下划线', '下划线 波浪线 强调', 'M4 50 C16 30 28 70 40 50 C52 30 64 70 76 50 C84 38 92 44 96 50'],
  ['crown', '手绘皇冠', '皇冠 第一 冠军 王者', 'M10 82 L14 30 L34 56 L50 18 L66 56 L86 30 L90 82 Z M10 82 L90 82'],
  ['sparkle', '手绘闪光', '闪光 亮晶晶 星光', 'M50 4 C54 40 60 46 96 50 C60 54 54 60 50 96 C46 60 40 54 4 50 C40 46 46 40 50 4 Z'],
  ['smile', '手绘笑脸', '笑脸 开心 表情', 'M33 30 L33 44 M67 30 L67 44 M22 62 C36 84 64 84 78 62 M50 4 C78 4 96 24 96 50 C96 78 76 96 50 96 C22 96 4 76 4 50 C4 24 24 4 54 6']
]

for (const [key, name, kw, d] of DOODLES) {
  art(`pk-art-doodle-${key}`, name, `涂鸦 手绘 简笔画 ${kw}`, `${name}：用笔刷一笔一笔画出来（可换毛笔 / 蜡笔 / 马克笔 / 霓虹 / 泡泡…）`, {
    style: key === 'sparkle' || key === 'star' ? 'marker' : 'crayon',
    text: '',
    d,
    size: 150,
    color: key === 'heart' ? '#ff3b6b' : key === 'bolt' || key === 'star' || key === 'crown' || key === 'sparkle' ? '#ffd23a' : '#ffffff',
    weight: 1.1,
    dry: 0.4
  }, [170, 170], [0.78, 0.26])
}
