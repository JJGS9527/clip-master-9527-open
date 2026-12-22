/**
 * 「多层版式」第二种剪辑风格的叠加区元件：都叠在整屏口播上、人头下方那块区域（也可以放到人的一侧 / 头顶 / 字幕上方）。
 *
 * - fx-eb3s2-media    素材卡：卡片 / 拍立得 / 手机 / 浏览器 / 无框浮卡，讲到第几个换第几张（滑动 / 翻转 / 缩放 / 叠放 / 扇形展开）
 * - fx-eb3s2-keyword  重点：白卡 / 对话气泡 / 霓虹 / 荧光笔 / 胶带 / 盖章 / 描边大字，弹出 / 打字 / 上滑 / 盖章 / 逐词
 * - fx-eb3s2-chain    并列词：一排连线 / 蛇形 / 箭头步骤 / 台阶 / 环绕中心词 / 标签飞入
 * - fx-eb3s2-number   大数字：数字滚上去 + 单位 + 说明，配进度条 / 圆环 / 上涨箭头 / 前后对比
 * - fx-eb3s2-compare  对比：左右两卡 VS / 天平 / 前后滑杆
 * - fx-eb3s2-list     清单：逐条打勾 / 编号 / 逐条划掉
 * - fx-eb3s2-quote    金句：引号卡 / 评论卡（点赞数涨上去）/ 弹幕 / 便利贴
 * - fx-eb3s2-question 提问：问号气泡 → 揭晓答案 / 投票条 / 选择题
 *
 * 讲到第几个的时间点都走 times（逗号分隔，效果条里的秒数），没给就按素材在轨道上的起点、再没有就平均分。
 * 眉头注释不 import 引擎（技能索引自检会把引擎换成桩），元件表照本文件写，改元件时一起改。
 */
import { boolParam, numParam as wnum, strParam as wstr, type MotionValues } from './motionParams'
import { rrPath } from './fxZen'
import type { Eb3EffectDef, Eb3Painter } from './fxEb3'
import { B, I, R, Sel, T, clamp, clamp01, faceRect, fitAspect, frameOf, hash, lerp, sec, setFont, timeOf, type Box, type Ctx, type Pict } from './fxWgKit'
import {
  S1_TITLE_STYLES,
  accentOf,
  badge,
  cardFill,
  cardInk,
  check,
  cross,
  drawMarkupLine,
  eBack,
  eInOut,
  eOut,
  eSpring,
  pictInto,
  picts,
  sparkle,
  star,
  tape,
  text3d,
  toks,
  type Accent,
  type LineStyle
} from './fxEb3s1Kit'
import { P2_ACCENT, P2_CARD, P2_IN, P2_OUT, P2_ZONE, TAU, accFill, cueAt, cuesOf, dockBox, fitFont, glassDark, lifeOf, pill, popK, posed, scaled, withLife, type Life } from './fxEb3s2Kit'

/** 「a|b|c」拆成几条：只按 | 和换行拆（一条里可以有逗号） */
const pipes = (raw: string): string[] => raw.split(/\s*[|\n]\s*/).map((x) => x.trim()).filter(Boolean)
const IMGS = (n: number): ReturnType<typeof I>[] => ['img', 'img2', 'img3', 'img4', 'img5', 'img6'].slice(0, n).map((key, i) => I(key, `素材图 ${i + 1}（素材位）`))
const TIMES = (what: string): ReturnType<typeof T> => T('times', `${what}的秒数（逗号分隔，效果条里第几秒；空 = 按素材在轨道上的起点 / 平均分）`, '')

type Ctx2 = { W: number; H: number; S: number; land: boolean; z: Box; life: Life; acc: Accent; face: Box }

function setup(work: HTMLCanvasElement, box: Box, item: Parameters<Eb3Painter>[3], v: MotionValues, inDef = 0.45): Ctx2 {
  const { W, H, S, land } = frameOf(work)
  const face = faceRect(item, box, null)
  return { W, H, S, land, z: dockBox(W, H, face, land, v), life: lifeOf(item, v, timeOf(item), inDef), acc: accentOf(v), face }
}

const lineStyle = (acc: Accent, ink: string, style: string, anim: string, t: number, inSec: number, family = 'sans'): Omit<LineStyle, 'row'> => ({ style, anim, family, ink, acc, t, inSec })

/** 多行（| 分行）带强调的字：先量好（字号缩到放得下），返回每行和整块宽高 */
function measureBlock(ctx: Ctx, raw: string, size0: number, maxW: number, family: string, padEm: number): { size: number; lines: string[]; w: number; h: number } {
  const lines = raw.split('|').map((s) => s.trim()).filter(Boolean).slice(0, 3)
  let size = size0
  const widthOf = (line: string, sz: number): number => {
    setFont(ctx, sz, { family, weight: 900 })
    return toks(line).reduce((a, tk) => a + ctx.measureText(tk.t).width + (tk.on ? sz * padEm : 0), 0)
  }
  for (const line of lines) {
    const w = widthOf(line, size)
    if (w > maxW) size *= maxW / w
  }
  const w = Math.max(0, ...lines.map((l) => widthOf(l, size)))
  return { size, lines, w, h: lines.length * size * 1.24 }
}

function drawBlock(ctx: Ctx, m: { size: number; lines: string[]; h: number }, cx: number, cy: number, o: Omit<LineStyle, 'row'>): void {
  const lh = m.size * 1.24
  const top = cy - m.h / 2
  m.lines.forEach((line, row) => drawMarkupLine(ctx, line, cx, top + lh * (row + 0.5), m.size, { ...o, row }))
}

// ── 元件表 ────────────────────────────────────────────────────────────

const FRAMES: Array<[string, string]> = [
  ['card', '圆角卡片（默认）'],
  ['polaroid', '拍立得（白边相纸、歪一点、底下手写标题）'],
  ['phone', '手机（竖屏截图 / 短视频放进手机里）'],
  ['browser', '浏览器窗口（顶上一条地址栏，网页截图用）'],
  ['float', '无框浮卡（只有圆角和投影）']
]

export const EB3S2_DOCK_ASSETS: Eb3EffectDef[] = [
  {
    id: 'fx-eb3s2-media',
    name: '风格2·素材卡（人头下方：图片 / 视频 / 截图，讲到第几个换第几张）',
    category: 'eb3',
    durationFrames: 150,
    params: [
      P2_ACCENT(),
      Sel('frame', '框', 'look', 'card', FRAMES),
      P2_CARD('light'),
      Sel('switch', '怎么换下一张', 'anim', 'slide', [
        ['slide', '水平滑动（这张往左滑走、下一张从右滑进，默认）'],
        ['flip', '翻牌（绕竖轴翻过去，背面是下一张）'],
        ['zoom', '缩放（这张放大淡掉、下一张从小弹出）'],
        ['stack', '叠放（下一张歪着落在上一张上面，越叠越高）'],
        ['fan', '扇形展开（几张依次扇开，讲到的那张抬高放大）']
      ]),
      T('items', '每张的标题（| 分隔，拍立得 / 浏览器地址栏 / 无素材时的占位字）', ''),
      ...IMGS(6),
      TIMES('讲到第几张'),
      sec(R('slideSec', '换一张的时长', 'anim', 0.15, 1.2, 0.01, 0.45)),
      B('badge', '左上角编号圆章', 'look', false),
      R('tilt', '歪一点（度）', 'look', -12, 12, 0.5, 0),
      R('bob', '待着的时候轻轻浮动', 'anim', 0, 1, 0.01, 0.4),
      ...P2_ZONE(0.27),
      P2_IN(0.45),
      P2_OUT()
    ]
  },
  {
    id: 'fx-eb3s2-keyword',
    name: '风格2·重点（人头下方弹出一句重点 / 结论 / 金句，**词** 强调）',
    category: 'eb3',
    durationFrames: 90,
    params: [
      P2_ACCENT(),
      T('text', '那句话（| 分两行，**词** 强调）', '一周只解决**一个问题**'),
      Sel('style', '样式', 'look', 'card', [
        ['card', '白卡（**词** 3D 强调色，默认）'],
        ['bubble', '对话气泡（尖角指向嘴巴，像这个人说出来的）'],
        ['neon', '霓虹（深色玻璃底 + 发光字，开头闪两下）'],
        ['marker', '荧光笔（白描边黑字，**词** 压一道黄荧光笔）'],
        ['tape', '胶带纸条（白纸条歪着、两头贴胶带）'],
        ['stamp', '盖章（红色方框印章，砸下来一震）'],
        ['outline', '描边大字（无底，白描边粗字，**词** 3D）']
      ]),
      Sel('emph', '强调词写法（白卡 / 气泡 / 胶带 / 描边大字用）', 'look', '3d', S1_TITLE_STYLES),
      Sel('anim', '入场', 'anim', 'pop', [
        ['pop', '弹出（默认）'],
        ['type', '打字（一个字一个字打出来）'],
        ['slide', '上滑'],
        ['stamp', '盖章砸下来'],
        ['word', '逐词弹出']
      ]),
      R('textSize', '字号（占短边）', 'look', 0.04, 0.14, 0.002, 0.075),
      Sel('font', '字体', 'look', 'sans', [
        ['sans', '粗黑体'],
        ['douyin', '抖音美好体'],
        ['kuaile', '站酷快乐体'],
        ['marker', '手写漫黑']
      ]),
      ...P2_ZONE(0.2),
      P2_IN(0.4),
      P2_OUT()
    ]
  },
  {
    id: 'fx-eb3s2-chain',
    name: '风格2·并列词（几个词按讲到的时间依次出现、连起来，正在讲的那个亮起来）',
    category: 'eb3',
    durationFrames: 150,
    params: [
      P2_ACCENT(),
      T('items', '几个词（| 分隔，2–6 个）', '选题|拍摄|剪辑|发布'),
      Sel('layout', '排法', 'look', 'row', [
        ['row', '一排胶囊 + 连线（默认，多了自动两行蛇形）'],
        ['arrows', '箭头步骤（一节节箭头块，讲到哪节哪节变强调色）'],
        ['stairs', '台阶（一级比一级高，带编号，讲到的那级跳一下）'],
        ['orbit', '环绕（中间一个中心词，几个词绕着它、线连到中心）'],
        ['tags', '标签飞入（从四面飞进来排成一团，像贴标签）']
      ]),
      { ...T('center', '中心词（环绕时用）', '内容'), when: [{ key: 'layout', is: ['orbit'] }] },
      P2_CARD('light'),
      TIMES('讲到第几个'),
      ...P2_ZONE(0.22),
      P2_IN(0.4),
      P2_OUT()
    ]
  },
  {
    id: 'fx-eb3s2-number',
    name: '风格2·大数字（数字滚上去 + 单位 + 说明，可配进度条 / 圆环 / 上涨箭头 / 前后对比）',
    category: 'eb3',
    durationFrames: 105,
    params: [
      P2_ACCENT(),
      T('value', '数字（可带前后缀，例：100+ / 3.5倍 / 80% / ¥199）', '100+'),
      { ...T('from', '前后对比时的「之前」（例：3小时；空 = 不对比）', ''), when: [{ key: 'deco', is: ['vs'] }] },
      T('label', '说明（一行小字）', '个效果，点一下就能用'),
      Sel('deco', '配什么', 'look', 'none', [
        ['none', '只有数字（默认）'],
        ['bar', '进度条（按百分比涨满，没有 % 用 pct）'],
        ['ring', '圆环（按百分比画满）'],
        ['up', '上涨箭头（一条折线往上冲 + 箭头）'],
        ['vs', '前后对比（「之前」划掉 → 箭头 → 现在的数字）']
      ]),
      { ...R('pct', '进度 / 圆环的百分比（数字里没有 % 时用）', 'look', 0, 100, 1, 80), when: [{ key: 'deco', is: ['bar', 'ring'] }] },
      sec(R('countSec', '数字滚上去的时长', 'anim', 0, 3, 0.05, 0.9)),
      Sel('card', '底', 'look', 'light', [
        ['light', '白卡（默认）'],
        ['dark', '深灰卡'],
        ['glass', '玻璃卡'],
        ['none', '无底（白描边字）']
      ]),
      ...P2_ZONE(0.22),
      P2_IN(0.4),
      P2_OUT()
    ]
  },
  {
    id: 'fx-eb3s2-compare',
    name: '风格2·对比（以前 vs 现在 / 错 vs 对：左右两卡、天平、前后滑杆）',
    category: 'eb3',
    durationFrames: 150,
    params: [
      P2_ACCENT(),
      Sel('variant', '样式', 'look', 'cards', [
        ['cards', '左右两卡 + VS（默认；左边灰、带叉，右边亮、带勾）'],
        ['scale', '天平（两个托盘，讲完往好的那边一沉）'],
        ['slider', '前后滑杆（同一个框里，竖线扫过去：左图 → 右图）']
      ]),
      T('left', '左边标题', '以前'),
      T('right', '右边标题', '现在'),
      T('leftSub', '左边小字', '一条片子剪一天'),
      T('rightSub', '右边小字', '一句话就剪完'),
      ...IMGS(2),
      Sel('verdict', '哪边好', 'look', 'right', [
        ['right', '右边好（默认）'],
        ['left', '左边好'],
        ['none', '不分好坏']
      ]),
      TIMES('左边出现、右边出现（两个数）'),
      ...P2_ZONE(0.26),
      P2_IN(0.45),
      P2_OUT()
    ]
  },
  {
    id: 'fx-eb3s2-list',
    name: '风格2·清单（一张卡上几条，讲到一条打一个勾 / 亮一个编号 / 划掉一条）',
    category: 'eb3',
    durationFrames: 150,
    params: [
      P2_ACCENT(),
      T('title', '卡片顶上的小标题（空 = 不要）', '今天聊这三件事'),
      T('items', '几条（| 分隔，1–5 条）', '停顿自动找到|口误自动删掉|重说只留最后一条'),
      Sel('variant', '样式', 'look', 'check', [
        ['check', '逐条打勾（默认）'],
        ['number', '编号（讲到的那条编号亮、整行高亮）'],
        ['cross', '逐条划掉（「别这样做」的几条，讲到就划一道红线）']
      ]),
      P2_CARD('light'),
      TIMES('讲到第几条'),
      ...P2_ZONE(0.27),
      P2_IN(0.4),
      P2_OUT()
    ]
  },
  {
    id: 'fx-eb3s2-quote',
    name: '风格2·金句 / 评论（引号卡 / 评论卡 / 弹幕 / 便利贴）',
    category: 'eb3',
    durationFrames: 120,
    params: [
      P2_ACCENT(),
      Sel('variant', '样式', 'look', 'card', [
        ['card', '引号卡（左上大引号，**词** 强调）'],
        ['comment', '评论卡（头像 + 名字 + 一条评论，右下点赞数涨上去）'],
        ['danmaku', '弹幕（几条评论从右往左飘过，items 里写几条）'],
        ['note', '便利贴（黄色便签歪着贴上，手写字）']
      ]),
      T('text', '那句话（| 分行，**词** 强调）', '真正值钱的|是你的**想法**'),
      T('author', '署名 / 评论人', '— 剪辑高手9527'),
      // 只属于某一种样式的内容（参数体检 12-01）
      { ...T('items', '弹幕（| 分隔，3–8 条）', '学到了|太方便了吧|已关注|求教程|这也行？'), when: [{ key: 'variant', is: ['danmaku'] }] },
      { ...R('likes', '点赞数（评论卡）', 'look', 0, 99999, 1, 2386), when: [{ key: 'variant', is: ['comment'] }] },
      ...P2_ZONE(0.22),
      P2_IN(0.45),
      P2_OUT()
    ]
  },
  {
    id: 'fx-eb3s2-question',
    name: '风格2·提问（抛出一个问题：问号气泡 → 揭晓答案 / 投票条 / 选择题）',
    category: 'eb3',
    durationFrames: 150,
    params: [
      P2_ACCENT(),
      Sel('variant', '样式', 'look', 'bubble', [
        ['bubble', '问号气泡 → 讲到答案时下面弹出答案卡（默认）'],
        ['poll', '投票（几个选项的票数条涨上去）'],
        ['quiz', '选择题（几个选项，讲到答案时对的那个变绿打勾）']
      ]),
      T('text', '问题', '剪一条口播要多久？'),
      T('answer', '答案（气泡样式用，**词** 强调）', '**三分钟**'),
      { ...T('options', '选项（| 分隔，2–4 个）', '一小时|半天|三分钟'), when: [{ key: 'variant', is: ['poll', 'quiz'] }] },
      { ...T('result', '投票百分比（逗号分隔，对应选项）', '18,27,55'), when: [{ key: 'variant', is: ['poll'] }] },
      { ...R('correct', '对的是第几个（选择题，从 1 数）', 'look', 1, 4, 1, 3), when: [{ key: 'variant', is: ['quiz'] }] },
      TIMES('揭晓答案（一个数）'),
      ...P2_ZONE(0.26),
      P2_IN(0.45),
      P2_OUT()
    ]
  }
]

// ── 素材卡 ────────────────────────────────────────────────────────────

/** 一张带框的素材（frame 决定外观）；返回画面区（框里面那块） */
function framedCard(
  ctx: Ctx,
  frame: string,
  pict: Pict | null,
  label: string,
  index: number,
  x: number,
  y: number,
  w: number,
  h: number,
  acc: Accent,
  look: string,
  S: number,
  numbered: boolean,
  shadow = true
): void {
  if (frame === 'polaroid') {
    const pad = w * 0.06
    const foot = h * 0.18
    ctx.save()
    if (shadow) {
      ctx.shadowColor = 'rgba(0,0,0,0.3)'
      ctx.shadowBlur = S * 0.03
      ctx.shadowOffsetY = S * 0.01
    }
    ctx.fillStyle = '#fdfdfb'
    ctx.fillRect(x, y, w, h)
    ctx.restore()
    pictInto(ctx, pict, x + pad, y + pad, w - pad * 2, h - pad - foot, 2, label, 'dark')
    if (label && pict) {
      const fs = fitFont(ctx, label, foot * 0.66, w - pad * 2, 'marker', 700)
      setFont(ctx, fs, { family: 'marker', weight: 700 })
      ctx.fillStyle = '#26262e'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText(label, x + w / 2, y + h - foot * 0.52)
    }
    tape(ctx, x + w / 2, y + S * 0.004, w * 0.34, S * 0.032, 0.04 - index * 0.03)
  } else if (frame === 'phone') {
    const r = w * 0.16
    ctx.save()
    if (shadow) {
      ctx.shadowColor = 'rgba(0,0,0,0.4)'
      ctx.shadowBlur = S * 0.035
      ctx.shadowOffsetY = S * 0.012
    }
    ctx.fillStyle = '#15161b'
    ctx.fill(rrPath(x, y, w, h, r))
    ctx.restore()
    const b = w * 0.045
    pictInto(ctx, pict, x + b, y + b, w - b * 2, h - b * 2, r * 0.75, label, 'dark')
    ctx.fillStyle = '#15161b'
    ctx.fill(rrPath(x + w * 0.36, y + b * 1.6, w * 0.28, w * 0.07, w * 0.035))
  } else if (frame === 'browser') {
    const bar = Math.max(S * 0.03, h * 0.12)
    const r = Math.min(w, h) * 0.05
    ctx.save()
    if (shadow) {
      ctx.shadowColor = 'rgba(0,0,0,0.3)'
      ctx.shadowBlur = S * 0.03
      ctx.shadowOffsetY = S * 0.01
    }
    ctx.fillStyle = '#eef0f5'
    ctx.fill(rrPath(x, y, w, h, r))
    ctx.restore()
      ;['#ff5f57', '#febc2e', '#28c840'].forEach((c, i) => {
        ctx.fillStyle = c
        ctx.beginPath()
        ctx.arc(x + bar * (0.55 + i * 0.5), y + bar / 2, bar * 0.14, 0, TAU)
        ctx.fill()
      })
    ctx.fillStyle = '#ffffff'
    ctx.fill(rrPath(x + bar * 2.2, y + bar * 0.22, w - bar * 2.6, bar * 0.56, bar * 0.28))
    if (label) {
      const fs = fitFont(ctx, label, bar * 0.34, w - bar * 3.2, 'sans', 600)
      setFont(ctx, fs, { family: 'sans', weight: 600 })
      ctx.fillStyle = '#5a5f6e'
      ctx.textAlign = 'left'
      ctx.textBaseline = 'middle'
      ctx.fillText(label, x + bar * 2.5, y + bar * 0.51)
    }
    ctx.save()
    ctx.beginPath()
    ctx.rect(x, y + bar, w, h - bar)
    ctx.clip()
    pictInto(ctx, pict, x, y + bar, w, h - bar, r, label, 'light')
    ctx.restore()
  } else {
    const r = frame === 'float' ? 0.07 : 0.06
    if (frame === 'float') {
      ctx.save()
      if (shadow) {
        ctx.shadowColor = 'rgba(0,0,0,0.38)'
        ctx.shadowBlur = S * 0.04
        ctx.shadowOffsetY = S * 0.014
      }
      ctx.fillStyle = '#20232c'
      ctx.fill(rrPath(x, y, w, h, Math.min(w, h) * r))
      ctx.restore()
      pictInto(ctx, pict, x, y, w, h, Math.min(w, h) * r, label, 'dark')
    } else {
      cardFill(ctx, x, y, w, h, look, acc, 0.07, shadow)
      const pad = Math.min(w, h) * 0.045
      pictInto(ctx, pict, x + pad, y + pad, w - pad * 2, h - pad * 2, Math.min(w, h) * 0.045, label, look)
    }
  }
  if (numbered) badge(ctx, x + S * 0.012, y + S * 0.012, S * 0.03, String(index + 1), acc)
}

const paintMedia: Eb3Painter = (work, ctx, box, item, v, tools) => {
  const c = setup(work, box, item, v)
  const { S, z, life, acc } = c
  const { t, dur } = life
  const imgs = picts(v, tools.image, 6)
  const labels = pipes(wstr(v, 'items', ''))
  const n = Math.max(1, Math.min(6, Math.max(imgs.filter(Boolean).length ? imgs.reduce((a, p, i) => (p ? i + 1 : a), 0) : 0, labels.length)))
  const frame = wstr(v, 'frame', 'card')
  const look = wstr(v, 'card', 'light')
  const mode = wstr(v, 'switch', 'slide')
  const sw = clamp(wnum(v, 'slideSec', 0.45), 0.1, 1.5)
  const cues = cuesOf(v, n, dur, mode === 'fan' ? 0.35 : undefined)
  const cur = cueAt(cues, t)
  const numbered = boolParam(v, 'badge', false)
  const tilt = (clamp(wnum(v, 'tilt', 0), -15, 15) * Math.PI) / 180
  const bob = Math.sin(t * 1.7) * S * 0.005 * clamp01(wnum(v, 'bob', 0.4))
  // 卡的大小：按素材比例放进叠加区（手机竖长、浏览器偏宽）
  const sizeOf = (i: number): { w: number; h: number } => {
    const maxH = z.h * (mode === 'fan' ? 0.82 : 0.96)
    const maxW = z.w * (mode === 'fan' ? 0.42 : mode === 'stack' ? 0.62 : 0.78)
    if (frame === 'phone') {
      const h = maxH
      return { w: Math.min(maxW, h * 0.5), h }
    }
    const fit = fitAspect(imgs[i] ?? null, maxW, maxH, 16 / 10, 0.7, 1.9)
    return frame === 'polaroid' ? { w: fit.w * 0.9, h: Math.min(maxH, fit.h * 0.9 + maxH * 0.14) } : fit
  }
  const cx = z.x + z.w / 2
  const cy = z.y + z.h / 2 + bob
  const enter = popK(t, 0, life.inSec, 1.3)
  if (enter <= 0.001) return
  const card = (i: number, x: number, y: number, w: number, h: number, rot: number, s: number, alpha = 1, shadow = true): void => {
    if (alpha <= 0.002) return
    ctx.save()
    ctx.globalAlpha *= alpha
    posed(ctx, x + w / 2, y + h / 2, rot, s, () => framedCard(ctx, frame, imgs[i] ?? null, labels[i] ?? '', i, x, y, w, h, acc, look, S, numbered, shadow))
    ctx.restore()
  }
  withLife(ctx, cx, cy, life, () => {
    ctx.globalAlpha *= clamp01(enter * 1.5)
    scaled(ctx, cx, cy, lerp(0.6, 1, clamp(enter, 0, 1.08)), () => {
      if (mode === 'fan') {
        // 扇形：n 张依次扇开，讲到的那张抬高、放大、摆正
        const spread = Math.min(z.w * 0.2, (z.w * 0.62) / Math.max(1, n - 1))
        for (let pass = 0; pass < 2; pass += 1) {
          for (let i = 0; i < n; i += 1) {
            const active = i === cur && t >= cues[i]
            if ((pass === 1) !== active) continue
            const k = popK(t, cues[i], 0.4, 1.5)
            if (k <= 0.001) continue
            const { w, h } = sizeOf(i)
            const off = (i - (n - 1) / 2) * spread
            const rot = (i - (n - 1) / 2) * 0.12 + tilt
            const lift = active ? eOut((t - cues[i]) / 0.3) : 0
            card(i, cx + off - w / 2, cy - h / 2 - lift * z.h * 0.06, w, h, rot * (1 - lift * 0.8), clamp(k, 0, 1.1) * (1 + lift * 0.12), clamp01(k * 2))
          }
        }
        return
      }
      if (mode === 'stack') {
        // 叠放：讲到的这张歪着落下来，下面压着前面两张
        for (let i = Math.max(0, cur - 2); i <= cur; i += 1) {
          const { w, h } = sizeOf(i)
          const rot = (hash(i * 7.31) - 0.5) * 0.22 + tilt
          const k = i === 0 ? 1 : eSpring(clamp01((t - cues[i]) / 0.5), 6)
          const dy = (1 - clamp01(k)) * -z.h * 0.6
          card(i, cx - w / 2 + (hash(i * 3.7) - 0.5) * z.w * 0.08, cy - h / 2 + dy, w, h, rot, lerp(1.15, 1, clamp01(k)), clamp01(k * 3))
        }
        return
      }
      const prev = cur - 1
      const p = cur > 0 ? clamp01((t - cues[cur]) / sw) : 1
      const e = eInOut(p)
      const a = sizeOf(cur)
      if (p >= 1 || prev < 0) {
        card(cur, cx - a.w / 2, cy - a.h / 2, a.w, a.h, tilt, 1)
        return
      }
      const b = sizeOf(prev)
      if (mode === 'flip') {
        // 前半转过去（横向压扁）是上一张，后半转回来是这一张
        const half = e < 0.5
        const sx = Math.abs(Math.cos(e * Math.PI))
        const s = half ? b : a
        ctx.save()
        ctx.translate(cx, cy)
        ctx.scale(Math.max(0.02, sx), 1)
        ctx.translate(-cx, -cy)
        card(half ? prev : cur, cx - s.w / 2, cy - s.h / 2, s.w, s.h, tilt, 1)
        ctx.restore()
      } else if (mode === 'zoom') {
        card(prev, cx - b.w / 2, cy - b.h / 2, b.w, b.h, tilt, lerp(1, 1.25, e), 1 - e)
        card(cur, cx - a.w / 2, cy - a.h / 2, a.w, a.h, tilt, lerp(0.75, 1, eBack(p, 1.3)), clamp01(p * 2))
      } else {
        const dx = z.w * 0.9
        card(prev, cx - b.w / 2 - e * dx, cy - b.h / 2, b.w, b.h, tilt, 1, 1 - e * 0.6, false)
        card(cur, cx - a.w / 2 + (1 - e) * dx, cy - a.h / 2, a.w, a.h, tilt, 1)
      }
    })
  })
}

// ── 重点 ──────────────────────────────────────────────────────────────

const paintKeyword: Eb3Painter = (work, ctx, box, item, v) => {
  const c = setup(work, box, item, v, 0.4)
  const { S, z, life, acc, face } = c
  const { t } = life
  const raw = wstr(v, 'text', '').trim()
  if (!raw) return
  const style = wstr(v, 'style', 'card')
  const anim0 = wstr(v, 'anim', 'pop')
  const family = wstr(v, 'font', 'sans')
  const emph = style === 'marker' ? 'marker' : style === 'neon' || style === 'stamp' ? 'none' : wstr(v, 'emph', '3d')
  const padEm = emph === 'box' || emph === 'sticker' ? 0.44 : 0
  // 印章字少，字号放大一截才像一枚章
  const m = measureBlock(ctx, raw, clamp(wnum(v, 'textSize', 0.075), 0.03, 0.16) * S * (style === 'stamp' ? 1.5 : 1), z.w * (style === 'outline' ? 0.96 : 0.82), family, padEm)
  m.size = Math.min(m.size, (z.h * 0.8) / Math.max(1, m.lines.length * 1.24) / (style === 'outline' ? 1 : 1.3))
  m.h = m.lines.length * m.size * 1.24
  // 重新按缩完的字号量宽
  setFont(ctx, m.size, { family, weight: 900 })
  m.w = Math.max(...m.lines.map((l) => toks(l).reduce((a, tk) => a + ctx.measureText(tk.t).width + (tk.on ? m.size * padEm : 0), 0)))
  const cx = z.x + z.w / 2
  const cy = z.y + z.h / 2
  // 卡片 / 气泡这些「底」整体弹出，字按 anim 入场（pop / stamp 时字跟着底一起出来）
  const textAnim = anim0 === 'type' ? 'type' : anim0 === 'slide' ? 'slide' : anim0 === 'word' ? 'pop' : 'none'
  const baseK = anim0 === 'stamp' ? clamp01(t / (life.inSec * 0.6)) : popK(t, 0, life.inSec, 1.4)
  if (baseK <= 0.001) return
  const lsTime = textAnim === 'none' ? 99 : Math.max(0, t - life.inSec * 0.35)
  const ls = (ink: string, st = emph): Omit<LineStyle, 'row'> => lineStyle(acc, ink, st === 'none' ? '3d' : st, textAnim, lsTime, Math.max(0.2, life.inSec), family)
  const bw = m.w + m.size * 1.6
  const bh = m.h + m.size * 1.0
  withLife(ctx, cx, cy, life, () => {
    let s = clamp(baseK, 0, 1.12)
    let rot = 0
    if (anim0 === 'stamp') {
      s = lerp(1.9, 1, eOut(baseK)) * (baseK >= 1 ? 1 + 0.035 * Math.exp(-(t - life.inSec * 0.6) * 16) * Math.cos((t - life.inSec * 0.6) * 55) : 1)
      ctx.globalAlpha *= clamp01(baseK * 3)
    } else ctx.globalAlpha *= clamp01(baseK * 1.5)
    if (style === 'stamp' || style === 'tape') rot = style === 'stamp' ? -0.08 : -0.035
    const dy = anim0 === 'slide' ? (1 - eOut(t / life.inSec)) * S * 0.05 : 0
    posed(ctx, cx, cy + dy, rot, s, () => {
      const y = cy + dy
      if (style === 'card') {
        cardFill(ctx, cx - bw / 2, y - bh / 2, bw, bh, 'light', acc, 0.22)
        drawBlock(ctx, m, cx, y, ls('#12131a'))
      } else if (style === 'bubble') {
        // 气泡：尖角从顶上指向嘴巴（脸下半中间）
        const fx = clamp(face.x + face.w / 2, cx - bw * 0.35, cx + bw * 0.35)
        const top = y - bh / 2
        const tipY = Math.max(top - S * 0.06, face.y + face.h * 1.02)
        ctx.save()
        ctx.shadowColor = 'rgba(20,20,40,0.25)'
        ctx.shadowBlur = S * 0.03
        ctx.shadowOffsetY = S * 0.008
        ctx.fillStyle = '#ffffff'
        const p = rrPath(cx - bw / 2, top, bw, bh, bh * 0.42)
        p.moveTo(fx - S * 0.03, top + 2)
        p.lineTo(fx + S * 0.01, Math.min(top - S * 0.01, tipY))
        p.lineTo(fx + S * 0.035, top + 2)
        p.closePath()
        ctx.fill(p)
        ctx.restore()
        drawBlock(ctx, m, cx, y, ls('#12131a'))
      } else if (style === 'neon') {
        glassDark(ctx, cx - bw / 2, y - bh / 2, bw, bh, bh * 0.22)
        // 开头闪两下
        const flick = t < 0.5 ? (Math.sin(t * 46) > 0.1 ? 1 : 0.35) : 1
        ctx.save()
        ctx.globalAlpha *= flick
        const lh = m.size * 1.24
        const top = y - m.h / 2
        m.lines.forEach((line, row) => {
          const plain = line.replace(/\*\*/g, '')
          setFont(ctx, m.size, { family, weight: 900 })
          ctx.textAlign = 'center'
          ctx.textBaseline = 'middle'
          const yy = top + lh * (row + 0.5)
          ctx.shadowColor = acc.hi
          ctx.shadowBlur = m.size * 0.6
          ctx.lineWidth = Math.max(2, m.size * 0.06)
          ctx.strokeStyle = acc.hi
          ctx.strokeText(plain, cx, yy)
          ctx.shadowBlur = m.size * 0.25
          ctx.fillStyle = '#ffffff'
          ctx.fillText(plain, cx, yy)
        })
        ctx.restore()
      } else if (style === 'marker' || style === 'outline') {
        // 无底：白描边粗字
        const lh = m.size * 1.24
        const top = y - m.h / 2
        ctx.save()
        m.lines.forEach((line, row) => {
          const plain = line.replace(/\*\*/g, '')
          setFont(ctx, m.size, { family, weight: 900 })
          ctx.textAlign = 'center'
          ctx.textBaseline = 'middle'
          ctx.lineJoin = 'round'
          ctx.lineWidth = m.size * 0.22
          ctx.strokeStyle = style === 'marker' ? '#ffffff' : '#111111'
          ctx.shadowColor = 'rgba(0,0,0,0.35)'
          ctx.shadowBlur = m.size * 0.25
          ctx.strokeText(plain, cx, top + lh * (row + 0.5))
        })
        ctx.restore()
        drawBlock(ctx, m, cx, y, ls(style === 'marker' ? '#12131a' : '#ffffff', style === 'marker' ? 'marker' : emph))
      } else if (style === 'tape') {
        ctx.save()
        ctx.shadowColor = 'rgba(0,0,0,0.25)'
        ctx.shadowBlur = S * 0.02
        ctx.shadowOffsetY = S * 0.006
        ctx.fillStyle = '#fbfaf6'
        ctx.fillRect(cx - bw / 2, y - bh / 2, bw, bh)
        ctx.restore()
        tape(ctx, cx - bw / 2 + S * 0.01, y - bh / 2 + S * 0.01, S * 0.11, S * 0.035, -0.7)
        tape(ctx, cx + bw / 2 - S * 0.01, y + bh / 2 - S * 0.01, S * 0.11, S * 0.035, -0.7)
        drawBlock(ctx, m, cx, y, ls('#12131a'))
      } else if (style === 'stamp') {
        const red = '#d8262e'
        ctx.save()
        ctx.strokeStyle = red
        ctx.lineWidth = Math.max(3, m.size * 0.11)
        ctx.globalAlpha *= 0.92
        ctx.stroke(rrPath(cx - bw / 2, y - bh / 2, bw, bh, m.size * 0.18))
        ctx.lineWidth = Math.max(1.5, m.size * 0.04)
        ctx.stroke(rrPath(cx - bw / 2 + m.size * 0.18, y - bh / 2 + m.size * 0.18, bw - m.size * 0.36, bh - m.size * 0.36, m.size * 0.1))
        const lh = m.size * 1.24
        const top = y - m.h / 2
        setFont(ctx, m.size, { family, weight: 900 })
        ctx.fillStyle = red
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        m.lines.forEach((line, row) => ctx.fillText(line.replace(/\*\*/g, ''), cx, top + lh * (row + 0.5)))
        // 印泥不匀：几块擦掉的斑
        ctx.globalCompositeOperation = 'destination-out'
        for (let i = 0; i < 14; i += 1) {
          ctx.globalAlpha = 0.25 + hash(i * 9.1) * 0.4
          ctx.beginPath()
          ctx.arc(cx - bw / 2 + hash(i * 3.3) * bw, y - bh / 2 + hash(i * 5.9) * bh, m.size * (0.04 + hash(i * 1.7) * 0.08), 0, TAU)
          ctx.fill()
        }
        ctx.restore()
      }
    })
  })
}

// ── 并列词 ────────────────────────────────────────────────────────────

const paintChain: Eb3Painter = (work, ctx, box, item, v) => {
  const c = setup(work, box, item, v, 0.4)
  const { S, z, life, acc } = c
  const { t, dur } = life
  const words = pipes(wstr(v, 'items', '')).slice(0, 6)
  const n = words.length
  if (!n) return
  const layout = wstr(v, 'layout', 'row')
  const look = wstr(v, 'card', 'light')
  const cues = cuesOf(v, n, dur)
  const cur = cueAt(cues, t)
  const cx = z.x + z.w / 2
  const cy = z.y + z.h / 2
  withLife(ctx, cx, cy, life, () => {
    if (layout === 'arrows') {
      // 箭头步骤：一节节 chevron，讲到的变强调色，之前的浅强调色
      const gap = S * 0.008
      const w = (z.w - gap * (n - 1)) / n
      const h = Math.min(z.h * 0.55, S * 0.13)
      const tip = h * 0.32
      const size = Math.min(h * 0.38, w * 0.24)
      for (let i = 0; i < n; i += 1) {
        const k = popK(t, cues[i], life.inSec, 1.3)
        if (k <= 0.001) continue
        const x = z.x + i * (w + gap)
        const y = cy - h / 2
        const p = new Path2D()
        p.moveTo(x, y)
        p.lineTo(x + w - tip, y)
        p.lineTo(x + w + tip * 0.2, y + h / 2)
        p.lineTo(x + w - tip, y + h)
        p.lineTo(x, y + h)
        if (i > 0) p.lineTo(x + tip * 1.2, y + h / 2)
        p.closePath()
        const state = i === cur ? 'on' : i < cur ? 'done' : 'todo'
        ctx.save()
        ctx.globalAlpha *= clamp01(k * 1.5)
        ctx.translate(0, (1 - clamp01(k)) * h * 0.4)
        ctx.shadowColor = 'rgba(20,20,40,0.22)'
        ctx.shadowBlur = S * 0.02
        ctx.shadowOffsetY = S * 0.006
        ctx.fillStyle = state === 'on' ? accFill(ctx, acc, y, y + h) : state === 'done' ? acc.soft : '#ffffff'
        ctx.fill(p)
        ctx.shadowColor = 'transparent'
        setFont(ctx, size, { family: 'sans', weight: 900 })
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.fillStyle = state === 'on' ? '#ffffff' : state === 'done' ? acc.lo : '#1b1d26'
        ctx.fillText(words[i], x + w / 2 + (i > 0 ? tip * 0.3 : 0) - tip * 0.2, y + h / 2 + size * 0.04, w - tip * 1.6)
        ctx.restore()
      }
      return
    }
    if (layout === 'stairs') {
      const stepW = z.w / n
      const rise = (z.h * 0.6) / Math.max(1, n - 1 || 1)
      const size = Math.min(stepW * 0.18, S * 0.045)
      for (let i = 0; i < n; i += 1) {
        const k = popK(t, cues[i], life.inSec, 1.3)
        if (k <= 0.001) continue
        const h = z.h * 0.3 + rise * i
        const x = z.x + i * stepW
        const y = z.y + z.h - h
        const active = i === cur
        const hop = active ? Math.abs(Math.sin(clamp01((t - cues[i]) / 0.45) * Math.PI)) * S * 0.02 : 0
        ctx.save()
        ctx.globalAlpha *= clamp01(k * 1.5)
        ctx.translate(0, (1 - clamp01(k)) * h * 0.5)
        cardFill(ctx, x + S * 0.004, y, stepW - S * 0.008, h, active ? 'outline' : look, acc, 0.12)
        badge(ctx, x + stepW / 2, y - S * 0.035 - hop, S * 0.026, String(i + 1), acc)
        setFont(ctx, size, { family: 'sans', weight: 900 })
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.fillStyle = active ? acc.lo : cardInk(look)
        ctx.fillText(words[i], x + stepW / 2, y + Math.min(h * 0.5, size * 1.6), stepW * 0.88)
        ctx.restore()
      }
      return
    }
    if (layout === 'orbit') {
      const center = wstr(v, 'center', '').trim() || '核心'
      const rx = z.w * 0.38
      const ry = z.h * 0.38
      const size = Math.min(z.h * 0.13, S * 0.042)
      const ck = popK(t, 0, life.inSec, 1.4)
      const pos = words.map((_, i) => {
        const a = -Math.PI / 2 + (i / n) * TAU + Math.sin(t * 0.6) * 0.05
        return [cx + Math.cos(a) * rx, cy + Math.sin(a) * ry] as [number, number]
      })
      ctx.save()
      ctx.strokeStyle = acc.solid
      ctx.lineWidth = Math.max(2, S * 0.004)
      ctx.setLineDash([S * 0.012, S * 0.01])
      for (let i = 0; i < n; i += 1) {
        const p = clamp01((t - cues[i] + 0.15) / 0.3)
        if (p <= 0) continue
        ctx.beginPath()
        ctx.moveTo(cx, cy)
        ctx.lineTo(lerp(cx, pos[i][0], eOut(p)), lerp(cy, pos[i][1], eOut(p)))
        ctx.stroke()
      }
      ctx.restore()
      if (ck > 0.001) scaled(ctx, cx, cy, clamp(ck, 0, 1.1), () => pill(ctx, center, cx, cy, size * 1.25, 'accent', acc))
      words.forEach((w, i) => {
        const k = popK(t, cues[i], life.inSec, 1.5)
        if (k <= 0.001) return
        scaled(ctx, pos[i][0], pos[i][1], clamp(k, 0, 1.12) * (i === cur ? 1.08 : 1), () => pill(ctx, w, pos[i][0], pos[i][1], size, i === cur ? 'dark' : 'light', acc))
      })
      return
    }
    if (layout === 'tags') {
      // 标签：按行排好终点，从四面飞进来
      const size = Math.min(z.h * 0.14, S * 0.045)
      setFont(ctx, size, { family: 'sans', weight: 900 })
      const ws = words.map((w) => ctx.measureText(w).width + size * 1.3)
      const rows: number[][] = [[]]
      let lineW = 0
      ws.forEach((w, i) => {
        if (lineW + w > z.w * 0.92 && rows[rows.length - 1].length) {
          rows.push([])
          lineW = 0
        }
        rows[rows.length - 1].push(i)
        lineW += w + size * 0.4
      })
      const lh = size * 2.2
      const top = cy - (rows.length * lh) / 2 + lh / 2
      rows.forEach((row, r) => {
        const total = row.reduce((a, i) => a + ws[i], 0) + size * 0.4 * (row.length - 1)
        let x = cx - total / 2
        row.forEach((i) => {
          const tx = x + ws[i] / 2
          const ty = top + r * lh
          x += ws[i] + size * 0.4
          const k = clamp01((t - cues[i]) / 0.45)
          if (k <= 0) return
          const a = hash(i * 4.4) * TAU
          const e = eBack(k, 1.2)
          const px = lerp(tx + Math.cos(a) * z.w * 0.7, tx, e)
          const py = lerp(ty + Math.sin(a) * z.h * 1.2, ty, e)
          posed(ctx, px, py, (1 - clamp01(e)) * (hash(i) - 0.5) * 1.2 + (hash(i * 2.2) - 0.5) * 0.12, 1, () => pill(ctx, words[i], px, py, size, i === cur ? 'accent' : 'light', acc))
        })
      })
      return
    }
    // row / 蛇形：胶囊 + 连线（线在讲到下一个前 0.3 秒长过去）
    const rows = n > 4 ? 2 : 1
    const perRow = Math.ceil(n / rows)
    const size = Math.min(z.h / (rows * 2.2), S * 0.066)
    const pos = words.map((_, i) => {
      const r = Math.floor(i / perRow)
      const inRow = Math.min(perRow, n - r * perRow)
      const col0 = i - r * perRow
      const col = r % 2 === 1 ? inRow - 1 - col0 : col0
      const cellW = z.w / inRow
      return [z.x + cellW * (col + 0.5), z.y + z.h * (rows === 1 ? 0.5 : r === 0 ? 0.3 : 0.72)] as [number, number]
    })
    ctx.save()
    ctx.strokeStyle = acc.solid
    ctx.lineWidth = Math.max(2, S * 0.005)
    ctx.lineCap = 'round'
    for (let i = 1; i < n; i += 1) {
      const p = clamp01((t - (cues[i] - 0.3)) / 0.3)
      if (p <= 0) continue
      const [x0, y0] = pos[i - 1]
      const [x1, y1] = pos[i]
      ctx.beginPath()
      ctx.moveTo(x0, y0)
      ctx.lineTo(lerp(x0, x1, eOut(p)), lerp(y0, y1, eOut(p)))
      ctx.stroke()
    }
    ctx.restore()
    words.forEach((word, i) => {
      const k = popK(t, cues[i], life.inSec, 1.4)
      if (k <= 0.001) return
      const [x, y] = pos[i]
      const active = i === cur
      setFont(ctx, size, { family: 'sans', weight: 900 })
      const pw = Math.min(z.w / perRow - S * 0.02, ctx.measureText(word).width + size * 1.3)
      const ph = size * 1.75
      ctx.save()
      ctx.globalAlpha *= clamp01(k * 1.4)
      scaled(ctx, x, y, clamp(k, 0.3, 1.12) * (active ? 1.06 : 1), () => {
        cardFill(ctx, x - pw / 2, y - ph / 2, pw, ph, look, acc, 0.45)
        if (active) {
          ctx.strokeStyle = acc.solid
          ctx.lineWidth = Math.max(2, S * 0.004)
          ctx.stroke(rrPath(x - pw / 2, y - ph / 2, pw, ph, ph * 0.45))
        }
        setFont(ctx, size, { family: 'sans', weight: 900 })
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.fillStyle = look === 'dark' ? '#ffffff' : active ? acc.lo : '#12131a'
        ctx.fillText(word, x, y + size * 0.04, pw * 0.9)
      })
      ctx.restore()
    })
  })
}

// ── 大数字 ────────────────────────────────────────────────────────────

/** 「¥199.5万+」→ 前缀 / 数 / 小数位 / 后缀 */
function splitNumber(raw: string): { pre: string; num: number; dec: number; post: string } | null {
  const m = raw.trim().match(/^(\D*?)(\d+(?:\.\d+)?)(.*)$/)
  if (!m) return null
  return { pre: m[1], num: parseFloat(m[2]), dec: (m[2].split('.')[1] ?? '').length, post: m[3] }
}

const paintNumber: Eb3Painter = (work, ctx, box, item, v) => {
  const c = setup(work, box, item, v, 0.4)
  const { S, z, life, acc } = c
  const { t } = life
  const raw = wstr(v, 'value', '').trim()
  if (!raw) return
  const parts = splitNumber(raw)
  const deco = wstr(v, 'deco', 'none')
  const look = wstr(v, 'card', 'light')
  const countSec = clamp(wnum(v, 'countSec', 0.9), 0, 3)
  const ck = countSec > 0.01 ? eOut((t - life.inSec * 0.4) / countSec) : 1
  const shown = parts ? `${(parts.num * ck).toFixed(parts.dec)}` : raw
  const pct = clamp(parts && /%/.test(parts.post) ? parts.num : wnum(v, 'pct', 80), 0, 100) / 100
  const label = wstr(v, 'label', '')
  const from = wstr(v, 'from', '').trim()
  const cx = z.x + z.w / 2
  const cy = z.y + z.h / 2
  const enter = popK(t, 0, life.inSec, 1.3)
  if (enter <= 0.001) return
  const ink = look === 'dark' || look === 'none' ? '#ffffff' : '#12131a'
  const hasSide = deco === 'ring' || deco === 'up'
  const bw = z.w * (deco === 'vs' ? 0.96 : 0.86)
  const bh = Math.min(z.h, S * 0.42)
  withLife(ctx, cx, cy, life, () => {
    ctx.globalAlpha *= clamp01(enter * 1.5)
    scaled(ctx, cx, cy, clamp(enter, 0, 1.1), () => {
      if (look !== 'none') cardFill(ctx, cx - bw / 2, cy - bh / 2, bw, bh, look, acc, 0.12)
      const areaX = hasSide ? cx - bw / 2 + bh * 0.95 : cx - bw / 2
      const areaW = hasSide ? bw - bh * 0.95 : bw
      const ncx = areaX + areaW / 2
      let big = Math.min(bh * (label || deco === 'bar' ? 0.42 : 0.55), S * 0.16)
      const numY = cy - (label || deco === 'bar' ? bh * 0.1 : 0)
      // 数字（3D 强调色）+ 前后缀（墨色小一号）
      const pre = parts?.pre ?? ''
      const post = parts?.post ?? ''
      const drawNum = (x0: number, maxW: number): void => {
        const widths = (b: number): [number, number, number] => {
          setFont(ctx, b * 0.5, { family: 'sans', weight: 900 })
          const a = ctx.measureText(pre).width
          setFont(ctx, b, { family: 'unbounded', weight: 900 })
          const n = ctx.measureText(parts ? `${parts.num.toFixed(parts.dec)}` : raw).width
          setFont(ctx, b * 0.42, { family: 'sans', weight: 900 })
          return [a, n, ctx.measureText(post).width + b * 0.06]
        }
        // 前缀 + 数字 + 后缀整行放不下就整体缩小
        let [preW, numW, postW] = widths(big)
        const total = preW + numW + postW
        if (total > maxW) {
          big *= maxW / total
            ;[preW, numW, postW] = widths(big)
        }
        let x = x0 - (preW + numW + postW) / 2
        if (look === 'none') {
          ctx.save()
          ctx.lineJoin = 'round'
          ctx.strokeStyle = '#111111'
          ctx.lineWidth = big * 0.12
          setFont(ctx, big, { family: 'unbounded', weight: 900 })
          ctx.textAlign = 'left'
          ctx.textBaseline = 'middle'
          ctx.strokeText(shown, x + preW, numY)
          ctx.restore()
        }
        setFont(ctx, big * 0.5, { family: 'sans', weight: 900 })
        ctx.textAlign = 'left'
        ctx.textBaseline = 'middle'
        ctx.fillStyle = ink
        ctx.fillText(pre, x, numY + big * 0.12)
        x += preW
        text3d(ctx, shown, x, numY, big, acc, 'left', 'unbounded', 1.2)
        x += numW
        setFont(ctx, big * 0.42, { family: 'sans', weight: 900 })
        ctx.fillStyle = ink
        ctx.textAlign = 'left'
        ctx.fillText(post, x + big * 0.06, numY + big * 0.16)
      }
      if (deco === 'vs' && from) {
        // 之前（灰、划掉）→ 箭头 → 现在
        const lx = cx - bw * 0.28
        const fs = Math.min(big * 0.55, (bw * 0.36) / Math.max(2, Array.from(from).length) * 1.6)
        setFont(ctx, fs, { family: 'sans', weight: 900 })
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.fillStyle = look === 'dark' ? 'rgba(255,255,255,0.5)' : 'rgba(30,30,50,0.45)'
        ctx.fillText(from, lx, numY)
        const fw = ctx.measureText(from).width
        const sk = clamp01((t - life.inSec - 0.1) / 0.3)
        if (sk > 0) {
          ctx.strokeStyle = '#e5484d'
          ctx.lineWidth = Math.max(3, fs * 0.09)
          ctx.lineCap = 'round'
          ctx.beginPath()
          ctx.moveTo(lx - fw / 2 - fs * 0.1, numY + fs * 0.05)
          ctx.lineTo(lx - fw / 2 - fs * 0.1 + (fw + fs * 0.2) * eOut(sk), numY - fs * 0.05)
          ctx.stroke()
        }
        ctx.strokeStyle = acc.solid
        ctx.fillStyle = acc.solid
        ctx.lineWidth = Math.max(3, S * 0.008)
        const ax = cx - bw * 0.08
        ctx.beginPath()
        ctx.moveTo(ax - S * 0.03, numY)
        ctx.lineTo(ax + S * 0.03, numY)
        ctx.stroke()
        ctx.beginPath()
        ctx.moveTo(ax + S * 0.05, numY)
        ctx.lineTo(ax + S * 0.02, numY - S * 0.022)
        ctx.lineTo(ax + S * 0.02, numY + S * 0.022)
        ctx.closePath()
        ctx.fill()
        drawNum(cx + bw * 0.25, bw * 0.44)
      } else drawNum(ncx, areaW * 0.88)
      if (label) {
        const ls = fitFont(ctx, label, big * 0.3, areaW * 0.9, 'sans', 800)
        setFont(ctx, ls, { family: 'sans', weight: 800 })
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.fillStyle = look === 'dark' ? 'rgba(255,255,255,0.8)' : look === 'none' ? '#ffffff' : '#3d4152'
        ctx.fillText(label, deco === 'vs' ? cx : ncx, cy + bh * (deco === 'bar' ? 0.17 : 0.28))
      }
      if (deco === 'bar') {
        const bx = cx - bw * 0.4
        const by = cy + bh * 0.33
        const bwid = bw * 0.8
        const bhgt = Math.max(6, bh * 0.07)
        ctx.fillStyle = look === 'dark' ? 'rgba(255,255,255,0.15)' : 'rgba(30,30,60,0.1)'
        ctx.fill(rrPath(bx, by, bwid, bhgt, bhgt / 2))
        ctx.fillStyle = accFill(ctx, acc, by, by + bhgt)
        ctx.fill(rrPath(bx, by, Math.max(bhgt, bwid * pct * ck), bhgt, bhgt / 2))
      } else if (deco === 'ring') {
        const rcx = cx - bw / 2 + bh * 0.52
        const r = bh * 0.32
        ctx.lineWidth = r * 0.26
        ctx.lineCap = 'round'
        ctx.strokeStyle = look === 'dark' ? 'rgba(255,255,255,0.15)' : 'rgba(30,30,60,0.1)'
        ctx.beginPath()
        ctx.arc(rcx, cy, r, 0, TAU)
        ctx.stroke()
        ctx.strokeStyle = acc.solid
        ctx.beginPath()
        ctx.arc(rcx, cy, r, -Math.PI / 2, -Math.PI / 2 + TAU * pct * ck)
        ctx.stroke()
        setFont(ctx, r * 0.6, { family: 'unbounded', weight: 900 })
        ctx.fillStyle = ink
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.fillText(`${Math.round(pct * 100 * ck)}%`, rcx, cy, r * 1.5)
      } else if (deco === 'up') {
        const x0 = cx - bw / 2 + bh * 0.15
        const y0 = cy + bh * 0.28
        const w0 = bh * 0.7
        const pts: Array<[number, number]> = [
          [0, 0],
          [0.25, -0.18],
          [0.45, -0.1],
          [0.7, -0.42],
          [1, -0.6]
        ]
        const p = ck
        ctx.strokeStyle = '#16a34a'
        ctx.lineWidth = Math.max(3, bh * 0.045)
        ctx.lineJoin = 'round'
        ctx.lineCap = 'round'
        ctx.beginPath()
        let last: [number, number] = [x0, y0]
        pts.forEach(([u, dv], i) => {
          if (u > p + 1e-6 && i > 0) {
            const [pu, pv] = pts[i - 1]
            const f = (p - pu) / (u - pu)
            if (f > 0) {
              last = [x0 + lerp(pu, u, f) * w0, y0 + lerp(pv, dv, f) * bh]
              ctx.lineTo(last[0], last[1])
            }
            return
          }
          if (u > p) return
          last = [x0 + u * w0, y0 + dv * bh]
          if (i === 0) ctx.moveTo(last[0], last[1])
          else ctx.lineTo(last[0], last[1])
        })
        ctx.stroke()
        if (p >= 0.98) {
          ctx.fillStyle = '#16a34a'
          ctx.beginPath()
          ctx.moveTo(last[0] + bh * 0.06, last[1] - bh * 0.06)
          ctx.lineTo(last[0] - bh * 0.08, last[1] - bh * 0.03)
          ctx.lineTo(last[0] - bh * 0.01, last[1] + bh * 0.08)
          ctx.closePath()
          ctx.fill()
        }
      }
    })
  })
}

// ── 对比 ──────────────────────────────────────────────────────────────

const paintCompare: Eb3Painter = (work, ctx, box, item, v, tools) => {
  const c = setup(work, box, item, v)
  const { S, z, life, acc } = c
  const { t, dur } = life
  const variant = wstr(v, 'variant', 'cards')
  const verdict = wstr(v, 'verdict', 'right')
  const [imgL, imgR] = picts(v, tools.image, 2)
  const cues = cuesOf(v, 2, dur, Math.min(1.2, dur * 0.35))
  const L = { title: wstr(v, 'left', ''), sub: wstr(v, 'leftSub', '') }
  const Rt = { title: wstr(v, 'right', ''), sub: wstr(v, 'rightSub', '') }
  const cx = z.x + z.w / 2
  const cy = z.y + z.h / 2
  const good = (side: 'left' | 'right'): boolean => verdict === side
  const bad = (side: 'left' | 'right'): boolean => verdict !== 'none' && verdict !== side
  withLife(ctx, cx, cy, life, () => {
    if (variant === 'slider') {
      const k = popK(t, 0, life.inSec, 1.2)
      if (k <= 0.001) return
      const fit = fitAspect(imgL ?? imgR ?? null, z.w * 0.86, z.h * 0.94, 16 / 10, 0.8, 1.9)
      const x = cx - fit.w / 2
      const y = cy - fit.h / 2
      const p = eInOut(clamp01((t - cues[1]) / 0.9))
      const split = x + fit.w * (1 - p)
      ctx.globalAlpha *= clamp01(k * 1.5)
      scaled(ctx, cx, cy, clamp(k, 0, 1.08), () => {
        cardFill(ctx, x - S * 0.008, y - S * 0.008, fit.w + S * 0.016, fit.h + S * 0.016, 'light', acc, 0.06)
        pictInto(ctx, imgL ?? null, x, y, fit.w, fit.h, S * 0.012, L.title, 'dark')
        ctx.save()
        ctx.beginPath()
        ctx.rect(split, y, x + fit.w - split, fit.h)
        ctx.clip()
        pictInto(ctx, imgR ?? null, x, y, fit.w, fit.h, S * 0.012, Rt.title, 'light')
        ctx.restore()
        ctx.fillStyle = '#ffffff'
        ctx.fillRect(split - S * 0.003, y, S * 0.006, fit.h)
        ctx.beginPath()
        ctx.arc(split, cy, S * 0.026, 0, TAU)
        ctx.fill()
        ctx.fillStyle = acc.solid
        setFont(ctx, S * 0.026, { family: 'sans', weight: 900 })
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.fillText('‹›', split, cy + S * 0.002)
        const tag = (text: string, tx: number, on: boolean): void => {
          if (!text) return
          pill(ctx, text, tx, y + S * 0.035, S * 0.026, on ? 'accent' : 'dark', acc)
        }
        tag(L.title, x + S * 0.07, false)
        if (p > 0.15) tag(Rt.title, x + fit.w - S * 0.07, true)
      })
      return
    }
    if (variant === 'scale') {
      const k = popK(t, 0, life.inSec, 1.2)
      if (k <= 0.001) return
      const tiltTo = verdict === 'right' ? 0.16 : verdict === 'left' ? -0.16 : 0
      const tl = tiltTo * eSpring(clamp01((t - cues[1]) / 0.9), 5)
      const beamW = z.w * 0.72
      const py = z.y + z.h * 0.3
      ctx.globalAlpha *= clamp01(k * 1.5)
      scaled(ctx, cx, cy, clamp(k, 0, 1.08), () => {
        ctx.fillStyle = '#ffffff'
        ctx.strokeStyle = '#ffffff'
        ctx.lineWidth = Math.max(4, S * 0.01)
        ctx.shadowColor = 'rgba(0,0,0,0.3)'
        ctx.shadowBlur = S * 0.02
        ctx.beginPath()
        ctx.moveTo(cx, py)
        ctx.lineTo(cx, z.y + z.h * 0.96)
        ctx.stroke()
        ctx.fillRect(cx - S * 0.06, z.y + z.h * 0.94, S * 0.12, S * 0.014)
        const ends = [-1, 1].map((sgn) => [cx + Math.cos(tl) * (beamW / 2) * sgn, py + Math.sin(tl) * (beamW / 2) * sgn] as [number, number])
        ctx.beginPath()
        ctx.moveTo(ends[0][0], ends[0][1])
        ctx.lineTo(ends[1][0], ends[1][1])
        ctx.stroke()
        ctx.beginPath()
        ctx.arc(cx, py, S * 0.014, 0, TAU)
        ctx.fill()
        ctx.shadowColor = 'transparent'
          ;[L, Rt].forEach((side, i) => {
            const [ex, ey] = ends[i]
            const panW = Math.min(z.w * 0.34, beamW * 0.48)
            const panY = ey + z.h * 0.16
            ctx.strokeStyle = 'rgba(255,255,255,0.85)'
            ctx.lineWidth = Math.max(2, S * 0.003)
            ctx.beginPath()
            ctx.moveTo(ex, ey)
            ctx.lineTo(ex - panW * 0.42, panY)
            ctx.moveTo(ex, ey)
            ctx.lineTo(ex + panW * 0.42, panY)
            ctx.stroke()
            const sideKey = i === 0 ? 'left' : 'right'
            const sk = i === 0 ? 1 : popK(t, cues[1], 0.4, 1.4)
            if (sk <= 0.001) return
            scaled(ctx, ex, panY + z.h * 0.08, clamp(sk, 0, 1.1), () => {
              cardFill(ctx, ex - panW / 2, panY, panW, z.h * 0.22, good(sideKey as 'left') ? 'outline' : 'light', acc, 0.2)
              const fs = fitFont(ctx, side.title, z.h * 0.08, panW * 0.86)
              setFont(ctx, fs, { family: 'sans', weight: 900 })
              ctx.textAlign = 'center'
              ctx.textBaseline = 'middle'
              ctx.fillStyle = good(sideKey as 'left') ? acc.lo : '#2a2c36'
              ctx.fillText(side.title, ex, panY + z.h * 0.11)
            })
          })
      })
      return
    }
    // cards
    const gap = z.w * 0.06
    const cw = (z.w - gap) / 2
    const ch = z.h * 0.94
    const draw = (side: 'left' | 'right', info: { title: string; sub: string }, pict: Pict | null, at: number): void => {
      const k = popK(t, at, life.inSec, 1.35)
      if (k <= 0.001) return
      const x = side === 'left' ? z.x : z.x + cw + gap
      const y = cy - ch / 2
      const isBad = bad(side)
      const isGood = good(side)
      ctx.save()
      ctx.globalAlpha *= clamp01(k * 1.5)
      posed(ctx, x + cw / 2, y + ch / 2, (side === 'left' ? -1 : 1) * (1 - clamp01(k)) * 0.3, clamp(k, 0, 1.08), () => {
        cardFill(ctx, x, y, cw, ch, isGood ? 'outline' : 'light', acc, 0.1)
        const pad = cw * 0.06
        const titleH = ch * (info.sub ? 0.34 : 0.24)
        const ph = ch - titleH - pad * 1.5
        if (pict || ph > ch * 0.4) pictInto(ctx, pict, x + pad, y + pad, cw - pad * 2, ph, cw * 0.04, '', isBad ? 'dark' : 'light')
        if (isBad && pict) {
          ctx.save()
          ctx.globalCompositeOperation = 'saturation'
          ctx.fillStyle = '#808080'
          ctx.fill(rrPath(x + pad, y + pad, cw - pad * 2, ph, cw * 0.04))
          ctx.restore()
        }
        const fs = fitFont(ctx, info.title, ch * 0.13, cw * 0.86)
        setFont(ctx, fs, { family: 'sans', weight: 900 })
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.fillStyle = isGood ? acc.lo : isBad ? '#6b6f7d' : '#12131a'
        const ty = y + pad + ph + titleH * (info.sub ? 0.36 : 0.5)
        ctx.fillText(info.title, x + cw / 2, ty)
        if (info.sub) {
          const ss = fitFont(ctx, info.sub, ch * 0.075, cw * 0.88, 'sans', 700)
          setFont(ctx, ss, { family: 'sans', weight: 700 })
          ctx.fillStyle = '#5b5f6e'
          ctx.fillText(info.sub, x + cw / 2, ty + fs * 0.95)
        }
        // 角标：叉 / 勾
        if (isBad || isGood) {
          const r = S * 0.03
          const bx = x + cw - r * 0.7
          const by = y + r * 0.7
          const mk = clamp01((t - at - life.inSec * 0.6) / 0.35)
          ctx.fillStyle = isGood ? acc.solid : '#e5484d'
          ctx.beginPath()
          ctx.arc(bx, by, r * clamp(eBack(mk, 1.5), 0, 1.15), 0, TAU)
          ctx.fill()
          ctx.strokeStyle = '#ffffff'
          ctx.lineWidth = Math.max(2.5, r * 0.22)
          ctx.lineCap = 'round'
          ctx.lineJoin = 'round'
          if (isGood) check(ctx, bx, by, r * 0.62, mk)
          else cross(ctx, bx, by, r * 0.36, mk)
        }
      })
      ctx.restore()
    }
    draw('left', L, imgL ?? null, cues[0])
    draw('right', Rt, imgR ?? null, cues[1])
    const vk = popK(t, cues[1] + 0.15, 0.4, 1.8)
    if (vk > 0.001) {
      const r = S * 0.04
      scaled(ctx, cx, cy, clamp(vk, 0, 1.2), () => {
        ctx.fillStyle = '#16171d'
        ctx.beginPath()
        ctx.arc(cx, cy, r, 0, TAU)
        ctx.fill()
        ctx.strokeStyle = '#ffffff'
        ctx.lineWidth = Math.max(2, r * 0.1)
        ctx.stroke()
        setFont(ctx, r * 0.8, { family: 'unbounded', weight: 900 })
        ctx.fillStyle = '#ffffff'
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.fillText('VS', cx, cy + r * 0.04)
      })
    }
  })
}

// ── 清单 ──────────────────────────────────────────────────────────────

const paintList: Eb3Painter = (work, ctx, box, item, v) => {
  const c = setup(work, box, item, v, 0.4)
  const { S, z, life, acc } = c
  const { t, dur } = life
  const items = pipes(wstr(v, 'items', '')).slice(0, 5)
  const n = items.length
  if (!n) return
  const title = wstr(v, 'title', '').trim()
  const variant = wstr(v, 'variant', 'check')
  const look = wstr(v, 'card', 'light')
  const ink = cardInk(look)
  const cues = cuesOf(v, n, dur)
  const cur = cueAt(cues, t)
  const cx = z.x + z.w / 2
  const cy = z.y + z.h / 2
  const enter = popK(t, 0, life.inSec, 1.25)
  if (enter <= 0.001) return
  const headH = title ? z.h * 0.2 : 0
  const rowH = Math.min((z.h - headH - z.h * 0.08) / n, S * 0.085)
  const ch = headH + rowH * n + z.h * 0.08
  const cw = z.w * 0.92
  const x0 = cx - cw / 2
  const y0 = cy - ch / 2
  withLife(ctx, cx, cy, life, () => {
    ctx.globalAlpha *= clamp01(enter * 1.5)
    scaled(ctx, cx, cy, clamp(enter, 0, 1.06), () => {
      cardFill(ctx, x0, y0, cw, ch, look, acc, 0.07)
      if (title) {
        const fs = fitFont(ctx, title, headH * 0.42, cw * 0.86)
        setFont(ctx, fs, { family: 'sans', weight: 900 })
        ctx.textAlign = 'left'
        ctx.textBaseline = 'middle'
        ctx.fillStyle = acc.solid
        ctx.fillRect(x0 + cw * 0.05, y0 + headH * 0.32, S * 0.008, headH * 0.42)
        ctx.fillStyle = ink
        ctx.fillText(title, x0 + cw * 0.05 + S * 0.022, y0 + headH * 0.54)
      }
      const fs = Math.min(rowH * 0.42, S * 0.042)
      items.forEach((text, i) => {
        const k = popK(t, cues[i], 0.35, 1.3)
        if (k <= 0.001) return
        const ry = y0 + z.h * 0.04 + headH + rowH * i
        const reached = t >= cues[i]
        const active = i === cur
        ctx.save()
        ctx.globalAlpha *= clamp01(k * 1.6)
        ctx.translate((1 - clamp01(k)) * cw * 0.12, 0)
        if (active && variant !== 'cross') {
          ctx.fillStyle = look === 'dark' ? 'rgba(255,255,255,0.08)' : acc.soft
          ctx.fill(rrPath(x0 + cw * 0.03, ry + rowH * 0.08, cw * 0.94, rowH * 0.84, rowH * 0.25))
        }
        const ix = x0 + cw * 0.09
        const iy = ry + rowH / 2
        const r = rowH * 0.24
        if (variant === 'number') {
          if (active || reached) badge(ctx, ix, iy, r * 1.15, String(i + 1), acc)
          else {
            ctx.strokeStyle = look === 'dark' ? 'rgba(255,255,255,0.4)' : 'rgba(30,30,60,0.3)'
            ctx.lineWidth = Math.max(2, r * 0.16)
            ctx.beginPath()
            ctx.arc(ix, iy, r * 1.1, 0, TAU)
            ctx.stroke()
          }
        } else if (variant === 'check') {
          ctx.fillStyle = reached ? acc.solid : 'transparent'
          ctx.strokeStyle = reached ? acc.solid : look === 'dark' ? 'rgba(255,255,255,0.4)' : 'rgba(30,30,60,0.3)'
          ctx.lineWidth = Math.max(2, r * 0.16)
          ctx.fill(rrPath(ix - r, iy - r, r * 2, r * 2, r * 0.35))
          ctx.stroke(rrPath(ix - r, iy - r, r * 2, r * 2, r * 0.35))
          if (reached) {
            ctx.strokeStyle = '#ffffff'
            ctx.lineWidth = Math.max(2.5, r * 0.3)
            ctx.lineCap = 'round'
            ctx.lineJoin = 'round'
            check(ctx, ix, iy, r * 0.85, clamp01((t - cues[i]) / 0.3))
          }
        } else {
          ctx.fillStyle = '#e5484d'
          ctx.beginPath()
          ctx.arc(ix, iy, r * 0.5, 0, TAU)
          ctx.fill()
        }
        setFont(ctx, fs, { family: 'sans', weight: 800 })
        ctx.textAlign = 'left'
        ctx.textBaseline = 'middle'
        ctx.fillStyle = variant === 'cross' && reached ? (look === 'dark' ? 'rgba(255,255,255,0.55)' : '#8a8d99') : active ? (look === 'dark' ? '#ffffff' : acc.lo) : ink
        const tx = x0 + cw * 0.16
        ctx.fillText(text, tx, iy + fs * 0.04, cw * 0.8)
        if (variant === 'cross' && reached) {
          const tw = Math.min(cw * 0.8, ctx.measureText(text).width)
          const p = eOut(clamp01((t - cues[i] - 0.1) / 0.35))
          ctx.strokeStyle = '#e5484d'
          ctx.lineWidth = Math.max(3, fs * 0.12)
          ctx.lineCap = 'round'
          ctx.beginPath()
          ctx.moveTo(tx - fs * 0.1, iy + fs * 0.08)
          ctx.lineTo(tx - fs * 0.1 + (tw + fs * 0.2) * p, iy - fs * 0.05)
          ctx.stroke()
        }
        ctx.restore()
      })
    })
  })
}

// ── 金句 / 评论 ──────────────────────────────────────────────────────

const paintQuote: Eb3Painter = (work, ctx, box, item, v) => {
  const c = setup(work, box, item, v)
  const { S, z, life, acc } = c
  const { t } = life
  const variant = wstr(v, 'variant', 'card')
  const raw = wstr(v, 'text', '').trim()
  const author = wstr(v, 'author', '').trim()
  const cx = z.x + z.w / 2
  const cy = z.y + z.h / 2
  withLife(ctx, cx, cy, life, () => {
    if (variant === 'danmaku') {
      // 弹幕：三条道，从右往左飘，每条错开出发
      const list = pipes(wstr(v, 'items', '')).slice(0, 10)
      if (!list.length) return
      const lanes = 3
      const fs = Math.min(z.h / (lanes * 2), S * 0.04)
      list.forEach((text, i) => {
        const lane = i % lanes
        const start = i * 0.55 + hash(i * 2.7) * 0.3
        setFont(ctx, fs, { family: 'sans', weight: 800 })
        const w = ctx.measureText(text).width + fs * 1.4
        const speed = z.w * (0.45 + hash(i * 5.1) * 0.2)
        const x = z.x + z.w + S * 0.02 - (t - start) * speed
        if (x > z.x + z.w + S * 0.05 || x + w < z.x - S * 0.4) return
        const y = z.y + z.h * ((lane + 0.5) / lanes)
        const hot = i % 4 === 1
        ctx.save()
        ctx.fillStyle = hot ? accFill(ctx, acc, y - fs, y + fs) : 'rgba(18,20,28,0.55)'
        ctx.fill(rrPath(x, y - fs * 0.85, w, fs * 1.7, fs * 0.85))
        ctx.fillStyle = '#ffffff'
        ctx.textAlign = 'left'
        ctx.textBaseline = 'middle'
        ctx.fillText(text, x + fs * 0.7, y + fs * 0.04)
        ctx.restore()
      })
      return
    }
    const k = popK(t, 0, life.inSec, 1.3)
    if (k <= 0.001 || !raw) return
    if (variant === 'comment') {
      const cw = z.w * 0.94
      const ch = Math.min(z.h * 0.92, S * 0.3)
      const x = cx - cw / 2
      const y = cy - ch / 2
      ctx.globalAlpha *= clamp01(k * 1.5)
      scaled(ctx, cx, cy, clamp(k, 0, 1.06), () => {
        cardFill(ctx, x, y, cw, ch, 'light', acc, 0.1)
        const r = ch * 0.15
        const ax = x + ch * 0.2
        const ay = y + ch * 0.25
        const g = ctx.createLinearGradient(ax - r, ay - r, ax + r, ay + r)
        g.addColorStop(0, acc.hi)
        g.addColorStop(1, acc.lo)
        ctx.fillStyle = g
        ctx.beginPath()
        ctx.arc(ax, ay, r, 0, TAU)
        ctx.fill()
        setFont(ctx, r, { family: 'sans', weight: 900 })
        ctx.fillStyle = '#ffffff'
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.fillText(Array.from(author.replace(/^[—\-\s]+/, '') || '粉')[0], ax, ay + r * 0.05)
        setFont(ctx, ch * 0.09, { family: 'sans', weight: 800 })
        ctx.textAlign = 'left'
        ctx.fillStyle = '#6b6f7d'
        ctx.fillText(author.replace(/^[—\-\s]+/, '') || '网友', ax + r * 1.5, ay)
        const text = raw.replace(/\|/g, '').replace(/\*\*/g, '')
        const fs = fitFont(ctx, text, ch * 0.16, cw * 0.84, 'sans', 800)
        setFont(ctx, fs, { family: 'sans', weight: 800 })
        ctx.fillStyle = '#12131a'
        ctx.fillText(text, x + ch * 0.2 - r, y + ch * 0.6)
        // 点赞：心跳一下，数字往上涨
        const likes = Math.max(0, Math.round(wnum(v, 'likes', 2386)))
        const lk = eOut(clamp01((t - life.inSec) / 1.2))
        const hx = x + cw - ch * 0.62
        const hy = y + ch * 0.82
        const beat = 1 + 0.25 * Math.exp(-Math.max(0, t - life.inSec - 0.2) * 6) * Math.max(0, Math.sin((t - life.inSec - 0.2) * 14))
        posed(ctx, hx, hy, 0, beat, () => {
          ctx.fillStyle = lk > 0.05 ? '#ff3b5c' : '#b8bbc6'
          const s = ch * 0.07
          ctx.beginPath()
          ctx.moveTo(hx, hy + s * 0.9)
          ctx.bezierCurveTo(hx - s * 1.6, hy - s * 0.2, hx - s * 0.7, hy - s * 1.3, hx, hy - s * 0.45)
          ctx.bezierCurveTo(hx + s * 0.7, hy - s * 1.3, hx + s * 1.6, hy - s * 0.2, hx, hy + s * 0.9)
          ctx.fill()
        })
        setFont(ctx, ch * 0.1, { family: 'unbounded', weight: 800 })
        ctx.fillStyle = '#3d4152'
        ctx.textAlign = 'left'
        ctx.fillText(Math.round(likes * lk).toLocaleString('en-US'), hx + ch * 0.12, hy + ch * 0.01)
      })
      return
    }
    if (variant === 'note') {
      const lines = raw.replace(/\*\*/g, '').split('|').map((s) => s.trim()).filter(Boolean).slice(0, 3)
      const nw = Math.min(z.w * 0.7, z.h * 1.5)
      const nh = Math.min(z.h * 0.95, nw * 0.72)
      const rot = -0.05
      const fall = eSpring(clamp01(t / (life.inSec * 1.4)), 6)
      ctx.globalAlpha *= clamp01(fall * 3)
      posed(ctx, cx, cy, rot + (1 - clamp01(fall)) * 0.3, lerp(1.25, 1, clamp01(fall)), () => {
        ctx.save()
        ctx.shadowColor = 'rgba(0,0,0,0.3)'
        ctx.shadowBlur = S * 0.025
        ctx.shadowOffsetY = S * 0.01
        ctx.fillStyle = '#ffe873'
        ctx.fillRect(cx - nw / 2, cy - nh / 2, nw, nh)
        ctx.restore()
        tape(ctx, cx, cy - nh / 2, nw * 0.4, S * 0.035, 0.03)
        const fs = Math.min((nh * 0.7) / Math.max(1, lines.length) / 1.25, S * 0.06)
        lines.forEach((line, i) => {
          const s = fitFont(ctx, line, fs, nw * 0.86, 'marker', 700)
          setFont(ctx, s, { family: 'marker', weight: 700 })
          ctx.fillStyle = '#20232c'
          ctx.textAlign = 'center'
          ctx.textBaseline = 'middle'
          ctx.fillText(line, cx, cy - ((lines.length - 1) * fs * 1.25) / 2 + i * fs * 1.25 + (author ? -fs * 0.25 : 0))
        })
        if (author) {
          setFont(ctx, fs * 0.45, { family: 'marker', weight: 700 })
          ctx.fillStyle = '#5c4a12'
          ctx.textAlign = 'right'
          ctx.fillText(author, cx + nw * 0.42, cy + nh * 0.38)
        }
      })
      return
    }
    // 引号卡
    const m = measureBlock(ctx, raw, S * 0.064, z.w * 0.76, 'sans', 0)
    m.size = Math.min(m.size, (z.h * 0.62) / Math.max(1, m.lines.length * 1.24))
    m.h = m.lines.length * m.size * 1.24
    const cw = z.w * 0.94
    const ch = m.h + m.size * (author ? 2.3 : 1.6)
    const x = cx - cw / 2
    const y = cy - ch / 2
    ctx.globalAlpha *= clamp01(k * 1.5)
    scaled(ctx, cx, cy, clamp(k, 0, 1.06), () => {
      cardFill(ctx, x, y, cw, ch, 'light', acc, 0.1)
      ctx.fillStyle = acc.solid
      ctx.fillRect(x, y + ch * 0.18, S * 0.008, ch * 0.64)
      setFont(ctx, m.size * 2.2, { family: 'serif', weight: 900 })
      ctx.fillStyle = accFill(ctx, acc, y - m.size, y + m.size)
      ctx.textAlign = 'left'
      ctx.textBaseline = 'top'
      ctx.fillText('“', x + cw * 0.03, y - m.size * 0.35)
      drawBlock(ctx, m, cx, y + m.size * 0.8 + m.h / 2, lineStyle(acc, '#12131a', '3d', 'type', Math.max(0, t - life.inSec * 0.5), 0.4))
      if (author) {
        setFont(ctx, m.size * 0.42, { family: 'sans', weight: 700 })
        ctx.fillStyle = '#6b6f7d'
        ctx.textAlign = 'right'
        ctx.textBaseline = 'middle'
        ctx.fillText(author, x + cw * 0.93, y + ch - m.size * 0.7)
      }
    })
  })
}

// ── 提问 ──────────────────────────────────────────────────────────────

const paintQuestion: Eb3Painter = (work, ctx, box, item, v) => {
  const c = setup(work, box, item, v)
  const { S, z, life, acc } = c
  const { t, dur } = life
  const variant = wstr(v, 'variant', 'bubble')
  const q = wstr(v, 'text', '').trim()
  const [reveal] = cuesOf(v, 1, dur, undefined).map((x) => (x > 0.01 ? x : dur * 0.55))
  const cx = z.x + z.w / 2
  const cy = z.y + z.h / 2
  const k = popK(t, 0, life.inSec, 1.35)
  if (k <= 0.001) return
  withLife(ctx, cx, cy, life, () => {
    if (variant === 'bubble') {
      const answer = wstr(v, 'answer', '').trim()
      const shown = answer && t >= reveal
      const qh = z.h * (answer ? 0.46 : 0.8)
      // 揭晓时问题往上滑一截给答案让位（不是一下跳上去）
      const qy = shown ? lerp(cy, z.y + qh / 2, eOut((t - reveal) / 0.3)) : cy
      const fs = fitFont(ctx, q, qh * 0.38, z.w * 0.66)
      setFont(ctx, fs, { family: 'sans', weight: 900 })
      const qw = Math.min(z.w, ctx.measureText(q).width + qh * 1.3)
      const qx = cx - qw / 2
      ctx.save()
      ctx.globalAlpha *= clamp01(k * 1.5)
      scaled(ctx, cx, qy, clamp(k, 0, 1.08), () => {
        glassDark(ctx, qx, qy - qh * 0.4, qw, qh * 0.8, qh * 0.4)
        // 问号圆：一直轻轻晃
        const r = qh * 0.3
        const rx = qx + qh * 0.42
        posed(ctx, rx, qy, Math.sin(t * 3.2) * 0.12, 1, () => {
          ctx.fillStyle = accFill(ctx, acc, qy - r, qy + r)
          ctx.beginPath()
          ctx.arc(rx, qy, r, 0, TAU)
          ctx.fill()
          setFont(ctx, r * 1.3, { family: 'unbounded', weight: 900 })
          ctx.fillStyle = '#ffffff'
          ctx.textAlign = 'center'
          ctx.textBaseline = 'middle'
          ctx.fillText('?', rx, qy + r * 0.06)
        })
        setFont(ctx, fs, { family: 'sans', weight: 900 })
        ctx.fillStyle = '#ffffff'
        ctx.textAlign = 'left'
        ctx.textBaseline = 'middle'
        ctx.fillText(q, qx + qh * 0.86, qy + fs * 0.04, qw - qh * 1.1)
      })
      ctx.restore()
      if (shown) {
        const ak = popK(t, reveal, 0.4, 1.5)
        const ay = z.y + qh + (z.h - qh) / 2
        const m = measureBlock(ctx, answer, Math.min((z.h - qh) * 0.5, S * 0.08), z.w * 0.7, 'sans', 0)
        const aw = m.w + m.size * 2.6
        const ah = m.h + m.size * 0.8
        ctx.save()
        ctx.globalAlpha *= clamp01(ak * 1.5)
        scaled(ctx, cx, ay, clamp(ak, 0, 1.12), () => {
          cardFill(ctx, cx - aw / 2, ay - ah / 2, aw, ah, 'light', acc, 0.3)
          ctx.fillStyle = acc.solid
          ctx.beginPath()
          ctx.arc(cx - aw / 2 + m.size * 0.85, ay, m.size * 0.42, 0, TAU)
          ctx.fill()
          ctx.strokeStyle = '#ffffff'
          ctx.lineWidth = Math.max(2.5, m.size * 0.1)
          ctx.lineCap = 'round'
          ctx.lineJoin = 'round'
          check(ctx, cx - aw / 2 + m.size * 0.85, ay, m.size * 0.3, clamp01((t - reveal) / 0.35))
          drawBlock(ctx, m, cx + m.size * 0.45, ay, lineStyle(acc, '#12131a', '3d', 'none', 99, 0.3))
        })
        ctx.restore()
        if (ak > 0.6) {
          ctx.fillStyle = acc.hi
          sparkle(ctx, cx + aw / 2 + S * 0.01, ay - ah * 0.5, S * 0.018 * (0.8 + 0.2 * Math.sin(t * 8)))
          star(ctx, cx - aw / 2 - S * 0.015, ay + ah * 0.45, S * 0.012, t, true)
        }
      }
      return
    }
    // 投票 / 选择题：问题标题 + 选项行
    const options = pipes(wstr(v, 'options', '')).slice(0, 4)
    if (!options.length) return
    const res = wstr(v, 'result', '').split(',').map((s) => parseFloat(s))
    const correct = clamp(Math.round(wnum(v, 'correct', 1)), 1, options.length) - 1
    const cw = z.w * 0.94
    const titleH = z.h * 0.22
    const rowH = Math.min((z.h * 0.94 - titleH) / options.length, S * 0.08)
    const ch = titleH + rowH * options.length + z.h * 0.04
    const x = cx - cw / 2
    const y = cy - ch / 2
    const after = t >= reveal
    ctx.globalAlpha *= clamp01(k * 1.5)
    scaled(ctx, cx, cy, clamp(k, 0, 1.06), () => {
      cardFill(ctx, x, y, cw, ch, 'light', acc, 0.08)
      const fs = fitFont(ctx, q, titleH * 0.44, cw * 0.86)
      setFont(ctx, fs, { family: 'sans', weight: 900 })
      ctx.fillStyle = '#12131a'
      ctx.textAlign = 'left'
      ctx.textBaseline = 'middle'
      ctx.fillText(q, x + cw * 0.05, y + titleH * 0.58)
      options.forEach((opt, i) => {
        const ok = popK(t, life.inSec * 0.5 + i * 0.12, 0.35, 1.3)
        if (ok <= 0.001) return
        const ry = y + titleH + rowH * i + rowH * 0.12
        const rh = rowH * 0.76
        const rx = x + cw * 0.05
        const rw = cw * 0.9
        ctx.save()
        ctx.globalAlpha *= clamp01(ok * 1.5)
        ctx.translate((1 - clamp01(ok)) * cw * 0.1, 0)
        const isRight = i === correct
        if (variant === 'poll') {
          const pv = clamp(Number.isFinite(res[i]) ? res[i] : 100 / options.length, 0, 100) / 100
          const fill = eOut(clamp01((t - reveal) / 1)) * pv
          ctx.fillStyle = '#eef0f6'
          ctx.fill(rrPath(rx, ry, rw, rh, rh * 0.3))
          const best = res.indexOf(Math.max(...res.filter(Number.isFinite)))
          ctx.fillStyle = i === best ? accFill(ctx, acc, ry, ry + rh) : '#cfd3df'
          if (fill > 0.001) ctx.fill(rrPath(rx, ry, Math.max(rh * 0.6, rw * fill), rh, rh * 0.3))
          setFont(ctx, rh * 0.42, { family: 'sans', weight: 800 })
          ctx.fillStyle = i === best && fill > 0.2 ? '#ffffff' : '#20232c'
          ctx.textAlign = 'left'
          ctx.fillText(opt, rx + rh * 0.4, ry + rh / 2 + rh * 0.03, rw * 0.62)
          ctx.fillStyle = '#20232c'
          ctx.textAlign = 'right'
          setFont(ctx, rh * 0.38, { family: 'unbounded', weight: 800 })
          if (fill > 0) ctx.fillText(`${Math.round(fill * 100)}%`, rx + rw - rh * 0.3, ry + rh / 2 + rh * 0.03)
        } else {
          const state = after ? (isRight ? 'right' : 'dim') : 'idle'
          ctx.fillStyle = state === 'right' ? '#16a34a' : state === 'dim' ? '#f1f2f6' : '#ffffff'
          ctx.strokeStyle = state === 'right' ? '#16a34a' : '#d7dae4'
          ctx.lineWidth = Math.max(2, rh * 0.05)
          ctx.fill(rrPath(rx, ry, rw, rh, rh * 0.3))
          ctx.stroke(rrPath(rx, ry, rw, rh, rh * 0.3))
          badge(ctx, rx + rh * 0.55, ry + rh / 2, rh * 0.3, String.fromCharCode(65 + i), state === 'right' ? { ...acc, hi: '#ffffff', lo: '#e6ffe9', ext: '#0f6b32' } : acc)
          setFont(ctx, rh * 0.42, { family: 'sans', weight: 800 })
          ctx.fillStyle = state === 'right' ? '#ffffff' : state === 'dim' ? '#9a9dab' : '#20232c'
          ctx.textAlign = 'left'
          ctx.textBaseline = 'middle'
          ctx.fillText(opt, rx + rh * 1.1, ry + rh / 2 + rh * 0.03, rw * 0.7)
          if (state === 'right') {
            ctx.strokeStyle = '#ffffff'
            ctx.lineWidth = Math.max(3, rh * 0.09)
            ctx.lineCap = 'round'
            ctx.lineJoin = 'round'
            check(ctx, rx + rw - rh * 0.55, ry + rh / 2, rh * 0.26, clamp01((t - reveal) / 0.35))
          }
        }
        ctx.restore()
      })
    })
  })
}

export const EB3S2_DOCK_IDS: ReadonlySet<string> = new Set(EB3S2_DOCK_ASSETS.map((d) => d.id))

export const EB3S2_DOCK_PAINTERS: Record<string, Eb3Painter> = {
  'fx-eb3s2-media': paintMedia,
  'fx-eb3s2-keyword': paintKeyword,
  'fx-eb3s2-chain': paintChain,
  'fx-eb3s2-number': paintNumber,
  'fx-eb3s2-compare': paintCompare,
  'fx-eb3s2-list': paintList,
  'fx-eb3s2-quote': paintQuote,
  'fx-eb3s2-question': paintQuestion
}
