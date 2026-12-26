/** 案件解读。视频效果保留所有画幅和媒体位；可独立复用的演算/文书在动效窗口共用相同绘制函数。 */
import type { EffectAssetDef } from './effects'
import type { Eb3Painter } from './fxEb3'
import type { MotionAssetDef } from './motion'
import type { MotionParamDef, MotionValues } from './motionParams'
import { effectFontOptions } from './effectFonts'
import { R, C, I, Sel, T, faceRect, pictOf, timeOf } from './fxWgKit'
import { CASE_PROPS } from './caseObjects'
import {
  stack,
  alpha,
  clip,
  rect,
  grad,
  frame,
  talkFrame,
  smooth,
  type Ctx,
  type Look,
  type Scene,
  type Source
} from './caseJournalKit'
import { inkShot, inkSide } from './caseJournalInk'
import { opticShot, opticSide } from './caseJournalOptic'
import { pressShot, pressSide } from './caseJournalPress'
const content: Record<Scene, string[]> = {
  talk: ['争议焦点', '依据在哪里？'],
  lead: ['案情回顾', '双方协商', '处理方案', '能否达成一致？', '看当事人意见', '', 'letter'],
  scene: ['双方陈述', '争议焦点', '申请人', '被申请人', '分清各方主张', '', 'scales'],
  file: ['材料核对', '书面通知', '查阅通知内容', '核实送达日期', '保留原件', '核对事实', 'letter'],
  time: ['计算期间', '起止时间', '首段期间', '剩余期间', '查明实际期限', '依时间核对', 'calendar'],
  math: ['计算标准', '分步核算', '核对计算基数', '再看适用倍数', '看适用规则', '核算结果', 'coins'],
  ruling: ['事实核查', '证据与主张', '当事人主张', '对应证据', '核对证明力', '查证结果', 'lens'],
  compare: ['分别判断', '两项请求', '第一项请求', '第二项请求', '分别看依据', '第一项处理', 'scales'],
  fork: ['满足前提后', '处理方式', '第一种/对应条件', '第二种/适用条件', '先查前提', '', 'watch']
}
const themes = {
  ink: {
    title: '案情速写',
    ink: '#202D3B',
    paper: '#F6EBD7',
    accent: '#AF3725',
    font: 'serif',
    labels: {
      lead: '现场版画',
      talk: '主讲题记',
      file: '折页笔批',
      time: '两段年历',
      math: '手绘折算',
      fork: '异页选择',
      ruling: '核证批注',
      compare: '请求批答'
    },
    stage: inkShot,
    host: inkSide
  },
  optic: {
    title: '法理透镜',
    ink: '#132926',
    paper: '#F2F5F1',
    accent: '#00765E',
    font: 'heavy',
    labels: {
      lead: '玻璃静物',
      talk: '焦点设问',
      file: '透光摘录',
      time: '折射量尺',
      math: '棱柱推导',
      fork: '双棱分流',
      ruling: '镜下认定',
      compare: '切面判读'
    },
    stage: opticShot,
    host: opticSide
  },
  press: {
    title: '争点双栏',
    ink: '#19191C',
    paper: '#FAF6EE',
    accent: '#C0372D',
    font: 'heavy',
    labels: {
      lead: '专题特写',
      talk: '主讲评论',
      scene: '双方肖像',
      file: '原话摘录',
      time: '跨期排字',
      math: '数字特刊',
      fork: '条件对开',
      ruling: '反白核查',
      compare: '并排回应'
    },
    stage: pressShot,
    host: pressSide
  }
}
function controls(style: Look, k: Scene, standalone = false) {
  const v = themes[style],
    ink = style === 'ink',
    glass = style === 'optic',
    film = style === 'press',
    hero = k === 'lead' || k === 'scene',
    talk = k === 'talk'
  const [sect, title, first, second, note, badge, obj] = content[k]
  const knob = (key: string, label: string, def: number, min: number, max: number, step = 0.01, unit?: string) => ({
    ...R(key, label, 'look', min, max, step, def, unit),
    hardMin: min,
    hardMax: max
  })
  const sec = (key: string, label: string, def: number, min: number, max: number) => ({
    ...R(key, label, 'anim', min, max, 0.01, def, '秒'),
    hardMin: min,
    hardMax: max
  })
  const p: MotionParamDef[] = [
    T('title', '主标题', title!),
    Sel('font', '标题字体', 'text', v.font, effectFontOptions()),
    knob('titleSize', '标题字号倍率', 1, 0.68, 1.15),
    knob('bodySize', '要点字号倍率', 1, 0.72, 1.14),
    C('ink', '深色墨', v.ink),
    C('paper', '浅色纸面与亮部', v.paper),
    C('accent', '强调色', v.accent),
    sec('inSec', '进入时长', ink ? 0.56 : glass ? 0.53 : 0.36, 0.11, 1.06),
    sec('outSec', '离开时长', film ? 0.38 : 0.46, 0.08, 0.83)
  ]
  if (!standalone) {
    p.unshift(T('section', '本镜主体或依据', sect!))
    p.push(
      knob('zoom', '人物取景倍率', 1, 0.86, 1.17),
      R('drift', '运镜幅度', 'anim', 0, 1.6, 0.01, 1),
      I('plate', k === 'scene' ? '第一方照片' : talk ? '横屏侧景或竖屏下部照片' : '本镜配图'),
      knob(
        'wash',
        film && hero ? '照片叠色浓度' : ink && hero ? '速写压暗' : glass && hero ? '静物柔光' : '场景浓度',
        talk ? 0.125 : ink ? (hero ? 0.069 : 0.15) : glass ? (hero ? 0.033 : 0.097) : hero ? 0.195 : 0.34,
        0,
        hero ? 0.53 : 0.69
      )
    )
  } else if (k === 'ruling' && !glass) p.unshift(T('section', '核对主体', sect!))
  if (talk) return p
  p.push(T('first', '第一项', first!), T('second', '第二项', second!), sec('delay', '第二项延迟', 0.67, 0, 15))
  if (!standalone)
    p.push(
      T('note', '主讲侧关键词', note!),
      knob('noteSize', '关键词字号倍率', 1, 0.67, 1.13),
      sec('noteDelay', '关键词延迟', 0, 0, 15),
      Sel('object', '关键词配图', 'look', obj!, CASE_PROPS),
      knob('objectScale', '配图大小', 1, 0.57, 1.13),
      Sel('hostSide', '人物位置', 'look', glass ? 'right' : 'left', [
        ['left', '左边'],
        ['right', '右边']
      ]),
      knob('windowSize', '人物窗大小', 1, 0.86, 1.06),
      Sel('join', '正讲和分屏交接', 'anim', 'stay', [
        ['stay', '连续分屏'],
        ['shrink', '正讲转分屏'],
        ['expand', '分屏转正讲'],
        ['both', '正讲之间']
      ]),
      Sel('push', '照片运动方向', 'anim', 'in', [
        ['in', '推进'],
        ['out', '拉远']
      ]),
      knob('focus', '照片偏移（需素材）', k === 'scene' ? 0.54 : 0.5, 0, 1)
    )
  if (ink && !standalone) p.push(knob('corner', '相片圆角', 6, 0, 61, 1, 'px'))
  if (!hero && !standalone) p.push(knob('scale', '图解大小', 1, 0.76, 1.049), knob('angle', '图解倾角', 0, -3, 3, 0.1, '°'))
  p.push(knob('weight', '图解笔触粗细', ink ? 3.55 : 3.18, 1.5, 6, 0.1, 'px'))
  if ((!standalone && !glass) || (standalone && ink && (k === 'file' || k === 'ruling' || k === 'fork')))
    p.push(knob('grain', '纸面与影像颗粒', film ? 0.034 : 0.051, 0, 0.17))
  if (glass) {
    p.push(knob('glint', '折射高光亮度', 0.34, 0, 0.96))
    if (!hero) p.push(knob('density', '玻璃边缘浓度', 0.87, 0.25, 1))
  }
  if (k === 'scene')
    p.push(
      I('img', '第二方照片'),
      knob('secondFocus', '第二方水平取景（需素材）', 0.45, 0, 1),
      knob('cut', '分栏斜度', 0.076, -0.19, 0.19)
    )
  if (k === 'file') p.push(T('notice', '释义或示意声明', '材料内容示意'))
  if (k === 'fork')
    p.push(
      T('choice', '分支关系', '或'),
      Sel('leftIcon', '第一项物件', 'look', 'calendar', CASE_PROPS),
      Sel('rightIcon', '第二项物件', 'look', 'coins', CASE_PROPS)
    )
  if (k === 'compare') p.push(T('choice', '第二项结果', '第二项处理'))
  if (k === 'time')
    p.push(
      T('startDate', '起始日期', '起点'),
      T('endDate', '结束日期', '终点'),
      knob('ratio', '第一段占比', 0.5, 0.25, 0.75),
      knob('ticks', '时间单位数，0 为连续', 0, 0, 36, 1)
    )
  if (k === 'math') p.push(knob('units', '数量，0 不按数绘制', 0, 0, 8, 1))
  if (badge)
    p.push(
      T('badge', k === 'compare' ? '第一项结果' : '结论', badge),
      sec('reveal', k === 'compare' ? '第二项结论延迟' : '结论延迟', 1.22, 0, 15)
    )
  return p.map((v) =>
    ['titleSize', 'noteSize', 'noteDelay'].includes(v.key)
      ? { ...v, when: [{ key: v.key === 'titleSize' ? 'title' : 'note', not: [''] }] }
      : v
  )
}
const keys = (Object.keys(themes) as Look[]).flatMap((look) =>
  Object.entries(themes[look].labels).map(([name, title]) => ({
    look,
    k: name as Scene,
    id: 'fx-e17-journal-' + look + '-' + name,
    title: themes[look].title + ' · ' + title
  }))
)
export const JOURNAL_ASSETS: EffectAssetDef[] = keys.map(({ look, k, id, title }) => ({
  id,
  name: title,
  category: 'editor17',
  durationFrames: 150,
  params: controls(look, k)
}))
const blank = (w: number, h: number): Source => ({
  box: { x: 0, y: 0, w, h },
  face: { x: w * 0.39, y: h * 0.15, w: w * 0.22, h: h * 0.24 },
  snap: null,
  img: null,
  plate: null
})
function draw(
  c: Ctx,
  look: Look,
  k: Scene,
  v: MotionValues,
  src: Source,
  w: number,
  h: number,
  t: number,
  D: number,
  alone = false
) {
  const j = frame(c, look, k, v, src, w, h, t, Math.max(0.18, D), alone)
  const { W, H, tall, base, A, B, bridge, start } = j
  const theme = themes[look]
  stack(c, () => {
    c.scale(w / W, h / H)
    rect(c, 0, 0, W, H, base)
    if (alone) {
      const max = tall ? W : 1500
      j.A = max
      j.B = tall ? 1240 : 952
      c.translate((W - max) / 2, (H - j.B) / 2)
      theme.stage(j)
      return
    }
    if (k === 'talk') {
      talkFrame(j)
      return
    }
    stack(c, () => {
      c.translate(start, 0)
      clip(c, 0, 0, A, B)
      theme.stage(j)
    })
    if (bridge < 0.56) alpha(c, 1 - smooth(bridge / 0.56), () => theme.host(j))
    if (bridge > 0.37)
      alpha(c, smooth((bridge - 0.37) / 0.63), () =>
        talkFrame({ ...j, am: 0, src: tall ? { ...j.src, plate: null } : j.src })
      )
    if (!tall) rect(c, 0, 906, W, 174, grad(c, 0, 906, 0, 956, [base + '00', base]))
  })
}
export const JOURNAL_PAINT: Record<string, Eb3Painter> = Object.fromEntries(
  keys.map(({ look, k, id }) => [
    id,
    ((work, c, box, item, v, tools) => {
      const snap = tools.snapshot('e17-journal-host', work)
      const pic = (key: string) => (v[key] ? pictOf(tools.image(String(v[key]))) : null)
      draw(
        c,
        look,
        k,
        v,
        { snap, box, face: faceRect(item, box), plate: pic('plate'), img: pic('img') },
        work.width,
        work.height,
        timeOf(item),
        item.duration ?? 5
      )
    }) satisfies Eb3Painter
  ])
)
const defaults = (p: MotionParamDef[]) => Object.fromEntries(p.map((x) => [x.key, x.default]))
export function journalThumb(c: Ctx, id: string, w: number, h: number) {
  const i = keys.findIndex((t) => t.id === id),
    entry = keys[i]
  if (!entry) return false
  const values = defaults(JOURNAL_ASSETS[i]!.params)
  draw(c, entry.look, entry.k, values, blank(w, h), w, h, 2.5, 5)
  return true
}
export const JOURNAL_MOTIONS: MotionAssetDef[] = keys
  .filter((x) => !['talk', 'lead', 'scene'].includes(x.k))
  .map(({ look, k, id, title }) => {
    const ownParams = controls(look, k, true),
      preset = defaults(ownParams)
    return {
      id: id.slice(3),
      name: title,
      category: 'law-diagram',
      durationFrames: 150,
      ownsText: true,
      animated: true,
      ownParams,
      note: '独立图解，可改字、配色和动作。换案后请核实主张与结果。',
      draw: (c, p, w, h, v) => draw(c, look, k, { ...preset, ...v, scale: 1 }, blank(w, h), w, h, p * 5, 5, true)
    }
  })
