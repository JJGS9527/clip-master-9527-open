/**
 * 「多层版式」第八种剪辑风格（火花卡片）元件车间。整条片子是一张红蓝白的潮流海报，所有东西都装在卡片里：
 * 头带（正红块斜体大字 + 放射线，天蓝块闪电 + 爆炸星章）、脚带（滚动小标签 / 进度像素格 / 斜体口号）、
 * 中间一张天蓝 / 正红交替的大卡片，卡片里人像窗、内容小卡、字幕黑卡各占一格，谁也不压谁。
 *
 * - fx-eb3s8-stage    火花舞台（盖住整段口播）：海报版面 + 大卡片 + 镜头表换版式（人像窗连续挪位变形，大卡片被闪电锯齿边劈成另一种颜色，
 *                     头带大字砸下来换词、星章转一圈换字）+ 字幕黑卡；开头一段海报自己拼起来（色块滑进、大字砸下、卡片落下、人像窗张开）
 * - fx-eb3s8-say      一句话（白卡里粗字逐行弹出，**词** 垫红色马克笔块）
 * - fx-eb3s8-chips    关键词胶囊（一个个弹出来，讲到的那个变红）
 * - fx-eb3s8-list     清单（一条条长出来，讲到的那条天蓝高亮，讲完的打勾）
 * - fx-eb3s8-count    大数字（斜体大数字滚上去，背后爆炸星转，落地放射线）
 * - fx-eb3s8-bars     柱状对比（黑描边色块一根根长出来，数字跟着滚，最高的那根盖星章）
 * - fx-eb3s8-versus   对比（左右两半，中间爆炸星 VS + 闪电；讲到结论赢的一边盖 WIN 章，输的变灰）
 * - fx-eb3s8-media    素材（素材铺进白卡，讲到下一张从右边推进来，左下黑色小标签）
 * - fx-eb3s8-steps    流程（方块节点一个个点亮，箭头画过去）
 * - fx-eb3s8-quote    金句（大红引号 + 粗字 + 署名）
 * - fx-eb3s8-title    标题条（红块编号 + 粗字标题；给 badge 版式右上那一格）
 * - fx-eb3s8-chapter  章节页（闪电劈过来把大卡片翻成正红，巨大斜体编号 + 标题小卡，人像缩成右下小圆窗）
 * - fx-eb3s8-zap      闪电转场（一道大闪电劈过整个画面 + 白闪 + 网点炸开，0.5 秒）
 * - fx-eb3s8-ending   片尾（海报不变，人像收成大圆窗，标题小卡 + 一排按钮小卡，鼠标点第一个变成「已关注」，星章转一圈）
 *
 * 内容元件读舞台这一帧记下的格子（fxEb3s8Kit.ts 的 s8Now），cell 选 a / b 两格之一，跟着版式一起挪。
 * 眉头注释不 import 引擎（技能索引自检会把引擎换成桩），元件表照本文件写，改元件时一起改。
 */
import { numParam as wnum, strParam as wstr, type MotionParamDef } from './motionParams'
import type { Eb3EffectDef, Eb3Painter } from './fxEb3'
import { B, I, R, Sel, T, clamp, clamp01, cover, faceRect, frameOf, lerp, sec, timeOf, type Box, type Ctx, type Pict } from './fxWgKit'
import { picts } from './fxEb3s1Kit'
import { fontString } from './fontKit'
import {
  BLUE,
  INK,
  RED,
  S8_LAYOUTS,
  S8_LAYOUT_IDS,
  SKY,
  TAU,
  bigWord,
  blockLabel,
  bolt,
  cardDropY,
  cell,
  cnFont,
  cuesOf,
  curOf,
  eBack,
  eInOut,
  eOut,
  fitLine,
  inset,
  layoutOf,
  lerpFace,
  paintCard,
  paintFace,
  paintPoster,
  pipes,
  pixels,
  posterFrame,
  rays,
  rnd,
  rr,
  s8Now,
  sayBlock,
  setS8,
  smallCaps,
  star,
  type FaceWin,
  type PFrame
} from './fxEb3s8Kit'

const CELL = (): MotionParamDef =>
  Sel('cell', '放在哪一格（舞台这个版式的 a / b 格）', 'transform', 'a', [
    ['a', 'a 格（主内容格）'],
    ['b', 'b 格（第二格：duo 右边 / badge 右上标题条 / stack 下面）']
  ])
const LABEL = (def = ''): MotionParamDef => T('label', '格子左上角的红色方块小标题（空 = 不要）', def)
const OUT = (def = 0.18): MotionParamDef => sec(R('outSec', '结尾收走', 'anim', 0, 1, 0.01, def))
const TIMES = (): MotionParamDef => T('times', '讲到第几个的秒数（逗号分隔，效果条里第几秒；空 = 平均分）', '')
const POSTER = (): MotionParamDef[] => [
  T('title', '头带大字（英文最好看：SPARK! / TALK SHOW / 5 TIPS）', 'SPARK!'),
  T('badge', '星章里的小字（期数 / 日期：EP.08 / 11.06）', 'EP.08'),
  T('foot', '脚带红块里的口号（英文）', 'KEEP TALKING'),
  T('tags', '脚带蓝块里滚动的小标签（逗号分隔，3–6 个英文词）', 'HOLD, POP, BURST, SPREAD, BEGIN')
]
const tagsOf = (raw: string): string[] => {
  const out = raw.split(/[,，、/|]/).map((x) => x.trim()).filter(Boolean).slice(0, 6)
  return out.length ? out : ['HOLD', 'POP', 'BURST']
}

// ── 元件表 ────────────────────────────────────────────────────────────

export const EB3S8_EFFECT_ASSETS: Eb3EffectDef[] = [
  {
    id: 'fx-eb3s8-stage',
    name: '风格8·火花舞台（盖住整段：红蓝白海报 + 大卡片 + 按镜头表换版式，人像窗挪位变形、卡片被闪电劈成另一种颜色、字幕黑卡固定）',
    category: 'eb3',
    durationFrames: 300,
    params: [
      T(
        'shots',
        '镜头表：「秒 版式 [@头带字] [#星章字] [=]」，| 分隔。版式 ' +
          S8_LAYOUTS.map(([k]) => k).join(' / ') +
          '；@ 从这一镜起头带大字换成这个词；# 星章换字；= 这一镜卡片不换颜色（默认每换一次版式天蓝 / 正红交替）',
        '0 host|3 top|6.5 side @3 TIPS #TIP 1|10 corner'
      ),
      ...POSTER(),
      Sel('first', '大卡片第一种颜色', 'look', 'sky', [
        ['sky', '天蓝（默认）'],
        ['red', '正红']
      ]),
      Sel('swap', '换版式时卡片怎么换色', 'anim', 'bolt', [
        ['bolt', '闪电形锯齿边从左劈过来（默认）'],
        ['fade', '直接淡过去']
      ]),
      sec(R('transSec', '换版式用时（人像窗挪位 + 格子换）', 'anim', 0.25, 1.2, 0.01, 0.55)),
      sec(R('introSec', '开头海报拼起来的用时（0 = 一开始就是完整的）', 'anim', 0, 3, 0.01, 1.4)),
      B('progress', '脚带白块里的像素格跟着进度亮', 'look', true),
      R('ticker', '脚带小标签滚动速度（0 = 不动）', 'anim', 0, 3, 0.05, 1)
    ]
  },
  {
    id: 'fx-eb3s8-say',
    name: '风格8·一句话（白卡里粗字逐行弹出，**词** 垫红色马克笔块）',
    category: 'eb3',
    durationFrames: 120,
    params: [CELL(), T('text', '这句话（≤ 20 字最好，**词** 标 1–2 处强调）', '选口红只看**三点**'), LABEL(), Sel('align', '对齐', 'look', 'center', [['center', '居中'], ['left', '靠左']]), OUT()]
  },
  {
    id: 'fx-eb3s8-chips',
    name: '风格8·关键词胶囊（一个个弹出来，讲到的那个变红）',
    category: 'eb3',
    durationFrames: 120,
    params: [CELL(), T('items', '关键词（| 分隔，2–5 个）', '显白|百搭|不挑皮'), TIMES(), LABEL(), OUT()]
  },
  {
    id: 'fx-eb3s8-list',
    name: '风格8·清单（一条条长出来，讲到的那条天蓝高亮，讲完的打勾）',
    category: 'eb3',
    durationFrames: 150,
    params: [
      CELL(),
      T('items', '每一条（| 分隔，2–5 条）', '看肤色|看场合|看质地'),
      TIMES(),
      LABEL('要点'),
      Sel('mark', '序号样式', 'look', 'num', [
        ['num', '红色方块数字（默认）'],
        ['check', '讲完的打勾']
      ]),
      OUT()
    ]
  },
  {
    id: 'fx-eb3s8-count',
    name: '风格8·大数字（斜体大数字滚上去，背后爆炸星转，落地放射线）',
    category: 'eb3',
    durationFrames: 90,
    params: [CELL(), T('value', '数字（可带前后缀：93% / 1.5万 / ¥299）', '93%'), T('from', '从几开始滚', '0'), T('label', '数字下面的说明（**词** 强调）', '的人都**选错了**'), sec(R('rollSec', '滚动用时', 'anim', 0.3, 3, 0.01, 1)), OUT()]
  },
  {
    id: 'fx-eb3s8-bars',
    name: '风格8·柱状对比（黑描边色块一根根长出来，数字跟着滚，最高的盖星章）',
    category: 'eb3',
    durationFrames: 120,
    params: [CELL(), T('items', '每一项（| 分隔，2–5 项）', '去年|今年|明年'), T('values', '每一项的数（| 分隔）', '30|65|90'), T('unit', '单位', '%'), LABEL(), OUT()]
  },
  {
    id: 'fx-eb3s8-versus',
    name: '风格8·对比（左右两半，中间爆炸星 VS + 闪电，讲到结论赢的一边盖 WIN 章）',
    category: 'eb3',
    durationFrames: 150,
    params: [
      CELL(),
      T('left', '左边', '哑光'),
      T('right', '右边', '水光'),
      T('leftSub', '左边下面一行小字', ''),
      T('rightSub', '右边下面一行小字', ''),
      Sel('win', '谁赢', 'look', 'right', [
        ['right', '右边'],
        ['left', '左边'],
        ['none', '不分输赢']
      ]),
      T('times', '讲到结论的秒数（效果条里第几秒；空 = 中间）', ''),
      I('img', '左边素材（可空）'),
      I('img2', '右边素材（可空）'),
      OUT()
    ]
  },
  {
    id: 'fx-eb3s8-media',
    name: '风格8·素材（素材铺进白卡，讲到下一张从右边推进来，左下黑色小标签）',
    category: 'eb3',
    durationFrames: 150,
    params: [CELL(), ...['img', 'img2', 'img3', 'img4'].map((k, i) => I(k, `素材 ${i + 1}`)), T('items', '每张的小标签（| 分隔，可空）', ''), TIMES(), OUT()]
  },
  {
    id: 'fx-eb3s8-steps',
    name: '风格8·流程（方块节点一个个点亮，箭头画过去）',
    category: 'eb3',
    durationFrames: 150,
    params: [CELL(), T('items', '每一步（| 分隔，2–5 步）', '选题|拍摄|剪辑|发布'), TIMES(), LABEL(), OUT()]
  },
  {
    id: 'fx-eb3s8-quote',
    name: '风格8·金句（大红引号 + 粗字 + 署名）',
    category: 'eb3',
    durationFrames: 120,
    params: [CELL(), T('text', '金句（**词** 强调）', '适合你的才是**最好的**'), T('by', '署名（空 = 不要）', ''), OUT()]
  },
  {
    id: 'fx-eb3s8-title',
    name: '风格8·标题条（红块编号 + 粗字标题，给 badge 版式右上那一格）',
    category: 'eb3',
    durationFrames: 150,
    params: [Sel('cell', '放在哪一格', 'transform', 'b', [['b', 'b 格（默认）'], ['a', 'a 格']]), T('kicker', '红块里的编号 / 小字（#01 / PART 2 / TIP）', '#01'), T('text', '标题（≤ 10 字）', '先看肤色'), OUT()]
  },
  {
    id: 'fx-eb3s8-chapter',
    name: '风格8·章节页（闪电把大卡片劈成正红，巨大斜体编号 + 标题小卡，人像缩成右下小圆窗）',
    category: 'eb3',
    durationFrames: 90,
    params: [T('num', '巨大编号（01 / 02 / 3）', '02'), T('kicker', '编号上面的小字（英文）', 'PART'), T('title', '章节标题（| 分行，**词** 强调）', '怎么**挑色号**'), sec(R('inSec', '劈进来用时', 'anim', 0.15, 1.2, 0.01, 0.4)), sec(R('outSec', '劈回去用时', 'anim', 0, 1.2, 0.01, 0.35))]
  },
  {
    id: 'fx-eb3s8-zap',
    name: '风格8·闪电转场（大闪电劈过整个画面 + 白闪 + 网点炸开）',
    category: 'eb3',
    durationFrames: 15,
    params: [Sel('dir', '闪电方向', 'transform', 'down', [['down', '右上劈到左下（默认）'], ['up', '左下劈到右上']]), R('seed', '形状（换个数换一种）', 'look', 1, 99, 1, 7)]
  },
  {
    id: 'fx-eb3s8-ending',
    name: '风格8·片尾（人像收成大圆窗，标题小卡 + 一排按钮小卡，鼠标点第一个变成「已关注」）',
    category: 'eb3',
    durationFrames: 150,
    params: [
      ...POSTER(),
      T('head', '片尾时头带大字换成', 'THANKS!'),
      T('text', '标题（**词** 强调）', '关注我 下期**见**'),
      T('cta', '按钮（| 分隔，第一个被点）', '关注|点赞|收藏'),
      T('done', '第一个按钮点完变成', '已关注'),
      Sel('fromLayout', '从哪个版式收过来（和舞台最后一镜一致）', 'transform', 'host', S8_LAYOUTS),
      Sel('color', '大卡片颜色', 'look', 'sky', [['sky', '天蓝'], ['red', '正红']]),
      sec(R('inSec', '收成圆窗的用时', 'anim', 0.2, 2, 0.01, 0.7))
    ]
  }
]

export const EB3S8_IDS: ReadonlySet<string> = new Set(EB3S8_EFFECT_ASSETS.map((d) => d.id))
/** 舞台 / 片尾整层 1 → 格子内容 5 → 章节页 6 → 闪电转场 8 */
export const EB3S8_ORDER: Readonly<Record<string, number>> = {
  'fx-eb3s8-stage': 1,
  'fx-eb3s8-ending': 1,
  'fx-eb3s8-say': 5,
  'fx-eb3s8-chips': 5,
  'fx-eb3s8-list': 5,
  'fx-eb3s8-count': 5,
  'fx-eb3s8-bars': 5,
  'fx-eb3s8-versus': 5,
  'fx-eb3s8-media': 5,
  'fx-eb3s8-steps': 5,
  'fx-eb3s8-quote': 5,
  'fx-eb3s8-title': 5,
  'fx-eb3s8-chapter': 6,
  'fx-eb3s8-zap': 8
}

// ── 舞台 ──────────────────────────────────────────────────────────────

type Shot = { at: number; layout: string; head?: string; badge?: string; keep: boolean }

/** 「秒 版式 [@头带字] [#星章字] [=]」| 分隔 */
export function parseS8Shots(raw: string): Shot[] {
  const out: Shot[] = []
  for (const part of raw.split('|')) {
    const s = part.trim()
    if (!s) continue
    const m = /^(-?\d+(?:\.\d+)?)\s+([a-z]+)(.*)$/i.exec(s)
    if (!m) continue
    const rest = m[3]
    const head = /@([^#=]+)/.exec(rest)?.[1]?.trim()
    const badge = /#([^@=]+)/.exec(rest)?.[1]?.trim()
    const layout = S8_LAYOUT_IDS.has(m[2]) ? m[2] : 'host'
    out.push({ at: Math.max(0, parseFloat(m[1])), layout, ...(head ? { head } : {}), ...(badge ? { badge } : {}), keep: /=/.test(rest) })
  }
  out.sort((a, b) => a.at - b.at)
  if (!out.length || out[0].at > 0.01) out.unshift({ at: 0, layout: out[0]?.layout ?? 'host', keep: false })
  return out
}

const paintStage: Eb3Painter = (work, ctx, box, item, v, tools) => {
  const { W, H, S } = frameOf(work)
  const t = timeOf(item)
  const dur = Math.max(0.5, item.duration ?? 8)
  const snap = tools.snapshot('eb3s8-stage', work)
  if (!snap) return
  const f = posterFrame(W, H)
  const shots = parseS8Shots(wstr(v, 'shots', ''))
  const T0 = clamp(wnum(v, 'transSec', 0.55), 0.2, 1.5)
  const intro = clamp(wnum(v, 'introSec', 1.4), 0, 4)
  const ik = intro > 0.01 ? clamp01(t / intro) : 1
  const face = faceRect(item, box, null)
  // 这一镜 / 上一镜
  let i = 0
  for (let k = 0; k < shots.length; k += 1) if (shots[k].at <= t + 1e-6) i = k
  const cur = shots[i]
  const prev = shots[Math.max(0, i - 1)]
  const since = t - cur.at
  const T = Math.max(0.12, Math.min(T0, (shots[i + 1]?.at ?? dur) - cur.at - 0.05))
  const changed = i > 0 && prev.layout !== cur.layout
  const move = i > 0 ? eInOut(clamp01((since - T * 0.15) / (T * 0.65))) : 1
  // 卡片颜色：每换一次版式交替（= 不换）
  const colors = [wstr(v, 'first', 'sky') === 'red' ? RED : SKY, wstr(v, 'first', 'sky') === 'red' ? SKY : RED]
  let ci = 0
  const ciAt: number[] = []
  shots.forEach((s, k) => {
    if (k > 0 && s.layout !== shots[k - 1].layout && !s.keep) ci += 1
    ciAt.push(ci)
  })
  const colNow = colors[ciAt[i] % 2]
  const colPrev = colors[ciAt[Math.max(0, i - 1)] % 2]
  const wipe = i > 0 && colNow !== colPrev ? clamp01(since / (T * 0.9)) : 1
  // 头带字 / 星章字：最近一个写了的镜头
  const headAt = (k: number): string => {
    for (let q = k; q >= 0; q -= 1) if (shots[q].head) return shots[q].head as string
    return wstr(v, 'title', 'SPARK!') || 'SPARK!'
  }
  const badgeAt = (k: number): string => {
    for (let q = k; q >= 0; q -= 1) if (shots[q].badge) return shots[q].badge as string
    return wstr(v, 'badge', 'EP.08') || 'EP.08'
  }
  const head = headAt(i)
  const prevHead = i > 0 ? headAt(i - 1) : head
  const badge = badgeAt(i)
  const prevBadge = i > 0 ? badgeAt(i - 1) : badge
  const swap = head !== prevHead ? clamp01(since / 0.6) : 1
  const badgeSwap = badge !== prevBadge ? clamp01(since / 0.7) : 1
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.clearRect(0, 0, W, H)
  paintPoster(ctx, f, { title: head, badge, foot: wstr(v, 'foot', 'KEEP TALKING') || 'KEEP TALKING', tags: tagsOf(wstr(v, 'tags', '')) }, {
    k: eOut(ik / 0.55),
    t,
    titleK: clamp01((ik - 0.25) / 0.35),
    prevTitle: prevHead,
    swap,
    prevBadge,
    badgeSwap,
    ticker: t * clamp(wnum(v, 'ticker', 1), 0, 5) * S * 0.06,
    progress: v.progress === false ? -1 : clamp01(t / dur)
  })
  const drop = clamp01((ik - 0.15) / 0.45)
  const dy = cardDropY(f, drop)
  paintCard(ctx, f, colPrev, colNow, wipe, drop, wstr(v, 'swap', 'bolt') === 'fade' ? 'fade' : 'bolt')
  // 版式：人像窗挪位变形；旧格子先收（前 30%），新格子到位后弹出来
  const L1 = layoutOf(cur.layout, f)
  const L0 = changed ? layoutOf(prev.layout, f) : L1
  const sh = (b: Box | null): Box | null => (b ? { ...b, y: b.y + dy } : null)
  let win: FaceWin | null = null
  if (L1.face && L0.face) win = lerpFace(L0.face, L1.face, move)
  else win = L1.face ?? L0.face
  if (win) win = { ...win, y: win.y + dy }
  const outK = changed ? 1 - clamp01(since / (T * 0.3)) : 0
  const inK = i === 0 ? clamp01((ik - 0.75) / 0.25) * clamp01((since - (intro > 0 ? 0 : 0.1)) / 0.35 + 1) : clamp01((since - T * 0.75) / 0.35)
  const sameCell = (x: Box | null, y: Box | null): boolean => Boolean(x && y && Math.abs(x.x - y.x) < 1 && Math.abs(x.y - y.y) < 1 && Math.abs(x.w - y.w) < 1 && Math.abs(x.h - y.h) < 1)
  if (outK > 0.001) {
    if (L0.a && !sameCell(L0.a, L1.a)) cell(ctx, sh(L0.a) as Box, S, 'paper', outK)
    if (L0.b && !sameCell(L0.b, L1.b)) cell(ctx, sh(L0.b) as Box, S, 'paper', outK)
  }
  const ka = L1.a ? (sameCell(L0.a, L1.a) && i > 0 ? 1 : inK) : 0
  const kb = L1.b ? (sameCell(L0.b, L1.b) && i > 0 ? 1 : inK) : 0
  if (L1.a) cell(ctx, sh(L1.a) as Box, S, 'paper', ka)
  if (L1.b) cell(ctx, sh(L1.b) as Box, S, 'paper', kb)
  if (win) paintFace(ctx, f, win, snap, box, face, i === 0 ? clamp01((ik - 0.45) / 0.4) : 1)
  // 版式没有内容格时（host / arch）：卡片空着的角上一颗小爆炸星 + 几颗像素方块
  if (!L1.a && win) {
    const k = clamp01((since - T) / 0.4) * (i === 0 ? clamp01((ik - 0.8) / 0.2) : 1)
    if (k > 0.001) {
      const r = S * 0.045
      const cx = win.x + win.w - r * 0.6
      const cy = win.y + r * 0.6
      ctx.save()
      ctx.translate(cx, cy)
      ctx.rotate(t * 0.6)
      ctx.scale(eBack(k, 2), eBack(k, 2))
      star(ctx, 0, 0, r, r * 0.68, 12)
      ctx.fillStyle = colNow === RED ? SKY : RED
      ctx.fill()
      ctx.lineWidth = Math.max(1.5, S * 0.003)
      ctx.strokeStyle = INK
      ctx.stroke()
      ctx.restore()
    }
  }
  // 字幕黑卡（全片固定位置）
  const subK = i === 0 ? clamp01((ik - 0.7) / 0.3) : 1
  cell(ctx, { ...f.sub, y: f.sub.y + dy }, S, 'ink', subK)
  ctx.restore()
  setS8({ f, a: sh(L1.a), b: sh(L1.b), face: win, ka, kb, snap, cardColor: colNow, layout: cur.layout })
}

// ── 格子内容 ──────────────────────────────────────────────────────────

type CellCtx = { r: Box; k: number; t: number; dur: number; S: number; W: number; H: number }

/** 内容元件画在哪：舞台这一帧的 a / b 格（没舞台时退成画面中间一块，方便单独预览） */
function cellOf(work: HTMLCanvasElement, item: Parameters<Eb3Painter>[3], v: Parameters<Eb3Painter>[4]): CellCtx | null {
  const { W, H, S } = frameOf(work)
  const t = timeOf(item)
  const dur = Math.max(0.3, item.duration ?? 4)
  const outSec = clamp(wnum(v, 'outSec', 0.18), 0, 1)
  const kOut = outSec > 0.01 ? clamp01((dur - t) / outSec) : 1
  const fr = s8Now()
  const which = wstr(v, 'cell', 'a') === 'b' ? 'b' : 'a'
  if (fr) {
    const r = which === 'b' ? fr.b : fr.a
    if (!r) return null
    const k = (which === 'b' ? fr.kb : fr.ka) * kOut
    return { r: inset(r, S), k, t, dur, S, W, H }
  }
  const f = posterFrame(W, H)
  const L = layoutOf('top', f)
  if (!L.a) return null
  const k = clamp01(t / 0.35) * kOut
  return { r: inset(L.a, S), k, t, dur, S, W, H }
}

/** 格子顶上的小标题，返回剩下给内容的框 */
function withLabel(ctx: Ctx, c: CellCtx, label: string): Box {
  if (!label) return c.r
  const h = blockLabel(ctx, label, c.r.x, c.r.y, c.S, c.k)
  const g = c.S * 0.02
  return { x: c.r.x, y: c.r.y + h + g, w: c.r.w, h: Math.max(1, c.r.h - h - g) }
}

const paintSay: Eb3Painter = (work, ctx, _box, item, v) => {
  const c = cellOf(work, item, v)
  if (!c || c.k <= 0.001) return
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalAlpha = clamp01(c.k * 2)
  const r = withLabel(ctx, c, wstr(v, 'label', '').trim())
  sayBlock(ctx, wstr(v, 'text', ''), r, c.S, c.k, { align: wstr(v, 'align', 'center') === 'left' ? 'left' : 'center', max: c.S * 0.1 })
  ctx.restore()
}

const paintChips: Eb3Painter = (work, ctx, _box, item, v) => {
  const c = cellOf(work, item, v)
  if (!c || c.k <= 0.001) return
  const items = pipes(wstr(v, 'items', '')).slice(0, 6)
  if (!items.length) return
  const cues = cuesOf(wstr(v, 'times', ''), items.length, c.dur, 0.35)
  const cur = curOf(cues, c.t)
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalAlpha = clamp01(c.k * 2)
  const r = withLabel(ctx, c, wstr(v, 'label', '').trim())
  const S = c.S
  // 字号：一行能排几个就排几个，排成 1–3 行，整体居中
  let size = Math.min(S * 0.07, r.h * 0.24)
  let rows: number[][] = []
  const padX = (s: number): number => s * 0.7
  for (let tries = 0; tries < 20; tries += 1) {
    cnFont(ctx, size)
    rows = []
    let row: number[] = []
    let x = 0
    items.forEach((it, k) => {
      const w = ctx.measureText(it).width + padX(size) * 2 + size * 0.5
      if (row.length && x + w > r.w) {
        rows.push(row)
        row = []
        x = 0
      }
      row.push(k)
      x += w
    })
    if (row.length) rows.push(row)
    if (rows.length * size * 2.1 <= r.h && rows.length <= 3) break
    size *= 0.9
  }
  cnFont(ctx, size)
  const rh = size * 2.1
  const y0 = r.y + (r.h - rows.length * rh) / 2
  const fills = [SKY, '#ffffff', '#ffe36b']
  rows.forEach((row, ri) => {
    const ws = row.map((k) => ctx.measureText(items[k]).width + padX(size) * 2)
    const total = ws.reduce((a, b) => a + b, 0) + size * 0.5 * (row.length - 1)
    let x = r.x + (r.w - total) / 2
    row.forEach((k, j) => {
      const w = ws[j]
      const h = size * 1.6
      const y = y0 + ri * rh + (rh - h) / 2
      const pk = clamp01((c.t - cues[k] + 0.05) / 0.3) * c.k
      if (pk > 0.001) {
        const hot = k === cur
        const s = eBack(pk, 2)
        ctx.save()
        ctx.translate(x + w / 2, y + h / 2)
        ctx.rotate((k % 2 ? 1 : -1) * 0.04)
        ctx.scale(s, s)
        rr(ctx, -w / 2 + S * 0.006, -h / 2 + S * 0.006, w, h, h / 2)
        ctx.fillStyle = INK
        ctx.fill()
        rr(ctx, -w / 2, -h / 2, w, h, h / 2)
        ctx.fillStyle = hot ? RED : fills[k % fills.length]
        ctx.fill()
        ctx.lineWidth = Math.max(1.5, S * 0.003)
        ctx.strokeStyle = INK
        ctx.stroke()
        cnFont(ctx, size)
        ctx.fillStyle = hot ? '#ffffff' : INK
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.fillText(items[k], 0, size * 0.04)
        if (hot) {
          ctx.fillStyle = '#ffe36b'
          bolt(ctx, w / 2 - size * 0.35, -h / 2 - size * 0.5, size * 0.6, size * 0.9)
          ctx.fill()
          ctx.lineWidth = Math.max(1, S * 0.002)
          ctx.strokeStyle = INK
          ctx.stroke()
        }
        ctx.restore()
      }
      x += w + size * 0.5
    })
  })
  ctx.restore()
}

/** 打勾 */
function tick(ctx: Ctx, x: number, y: number, s: number, k: number, color = '#ffffff'): void {
  ctx.save()
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.lineWidth = Math.max(2, s * 0.22)
  ctx.strokeStyle = color
  ctx.beginPath()
  const a = clamp01(k * 2)
  const b = clamp01(k * 2 - 1)
  ctx.moveTo(x - s * 0.45, y)
  ctx.lineTo(x - s * 0.45 + s * 0.3 * a, y + s * 0.3 * a)
  if (b > 0) ctx.lineTo(x - s * 0.15 + s * 0.6 * b, y + s * 0.3 - s * 0.7 * b)
  ctx.stroke()
  ctx.restore()
}

const paintList: Eb3Painter = (work, ctx, _box, item, v) => {
  const c = cellOf(work, item, v)
  if (!c || c.k <= 0.001) return
  const items = pipes(wstr(v, 'items', '')).slice(0, 6)
  if (!items.length) return
  const cues = cuesOf(wstr(v, 'times', ''), items.length, c.dur, 0.3)
  const cur = curOf(cues, c.t)
  const mark = wstr(v, 'mark', 'num')
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalAlpha = clamp01(c.k * 2)
  const r = withLabel(ctx, c, wstr(v, 'label', '').trim())
  const S = c.S
  const n = items.length
  const gap = S * 0.016
  const rh = Math.min((r.h - gap * (n - 1)) / n, S * 0.13)
  const y0 = r.y + (r.h - (rh * n + gap * (n - 1))) / 2
  items.forEach((text, k) => {
    const pk = clamp01((c.t - cues[k] + 0.05) / 0.32) * c.k
    if (pk <= 0.001) return
    const y = y0 + k * (rh + gap)
    const x = r.x - (1 - eOut(pk)) * r.w * 0.3
    const hot = k === cur
    const done = k < cur
    ctx.save()
    ctx.globalAlpha *= clamp01(pk * 2)
    // 行底：讲到的这条天蓝块
    if (hot) {
      rr(ctx, x + S * 0.005, y + S * 0.005, r.w, rh, S * 0.01)
      ctx.fillStyle = INK
      ctx.fill()
      rr(ctx, x, y, r.w, rh, S * 0.01)
      ctx.fillStyle = SKY
      ctx.fill()
      ctx.lineWidth = Math.max(1.5, S * 0.003)
      ctx.strokeStyle = INK
      ctx.stroke()
    }
    // 序号方块
    const q = rh * 0.7
    const qx = x + rh * 0.15
    const qy = y + (rh - q) / 2
    ctx.fillStyle = INK
    ctx.fillRect(qx + S * 0.004, qy + S * 0.004, q, q)
    ctx.fillStyle = done && mark === 'check' ? INK : RED
    ctx.fillRect(qx, qy, q, q)
    if (done && mark === 'check') tick(ctx, qx + q / 2, qy + q * 0.45, q * 0.8, clamp01((c.t - cues[k + 1]) / 0.3))
    else {
      ctx.font = fontString({ family: 'anton', size: q * 0.72, weight: 400, italic: true })
      ctx.fillStyle = '#ffffff'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText(String(k + 1), qx + q / 2, qy + q * 0.54)
    }
    const tx = qx + q + rh * 0.3
    const size = fitLine(ctx, text, r.w - (tx - x) - rh * 0.2, Math.min(rh * 0.5, S * 0.06))
    cnFont(ctx, size)
    ctx.fillStyle = done ? 'rgba(20,20,20,0.55)' : INK
    ctx.textAlign = 'left'
    ctx.textBaseline = 'middle'
    ctx.fillText(text, tx, y + rh / 2 + size * 0.04)
    ctx.restore()
  })
  ctx.restore()
}

/** 「93%」「1.5万」「¥299」拆成前缀 / 数 / 后缀 */
function numParts(raw: string): { pre: string; num: number; dec: number; post: string } | null {
  const m = /^([^\d-]*)(-?\d+(?:\.\d+)?)(.*)$/.exec(raw.trim())
  if (!m) return null
  return { pre: m[1], num: parseFloat(m[2]), dec: (m[2].split('.')[1] ?? '').length, post: m[3] }
}

const paintCount: Eb3Painter = (work, ctx, _box, item, v) => {
  const c = cellOf(work, item, v)
  if (!c || c.k <= 0.001) return
  const S = c.S
  const r = c.r
  const raw = wstr(v, 'value', '93%')
  const p = numParts(raw)
  const roll = clamp(wnum(v, 'rollSec', 1), 0.2, 4)
  const t0 = 0.2
  const e = eOut((c.t - t0) / roll)
  const fromN = parseFloat(wstr(v, 'from', '0')) || 0
  const text = p ? `${p.pre}${(fromN + (p.num - fromN) * e).toFixed(p.dec)}${p.post}` : raw
  const label = wstr(v, 'label', '').trim()
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalAlpha = clamp01(c.k * 2)
  const numH = label ? r.h * 0.66 : r.h
  const cx = r.x + r.w / 2
  const cy = r.y + numH * 0.52
  // 背后的爆炸星（转）
  const R0 = Math.min(r.w * 0.36, numH * 0.48)
  ctx.save()
  ctx.translate(cx, cy)
  ctx.rotate(c.t * 0.4)
  ctx.scale(eBack(c.k, 1.8), eBack(c.k, 1.8))
  star(ctx, 0, 0, R0, R0 * 0.78, 16)
  ctx.fillStyle = SKY
  ctx.fill()
  ctx.lineWidth = Math.max(1.5, S * 0.003)
  ctx.strokeStyle = INK
  ctx.stroke()
  ctx.restore()
  // 落地放射线
  const land = c.t - t0 - roll
  if (land > 0 && land < 0.6) {
    ctx.save()
    ctx.globalAlpha *= 1 - land / 0.6
    ctx.strokeStyle = INK
    ctx.lineWidth = Math.max(2, S * 0.005)
    ctx.lineCap = 'round'
    for (let q = 0; q < 10; q += 1) {
      const a = (q / 10) * TAU + 0.3
      const r1 = R0 * (1.02 + land * 0.5)
      const r2 = r1 + R0 * 0.18
      ctx.beginPath()
      ctx.moveTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1)
      ctx.lineTo(cx + Math.cos(a) * r2, cy + Math.sin(a) * r2)
      ctx.stroke()
    }
    ctx.restore()
  }
  // 大数字：斜体，红色错位影子 + 黑字
  const pop = 1 + (land > 0 && land < 0.25 ? Math.sin((land / 0.25) * Math.PI) * 0.08 : 0)
  ctx.save()
  ctx.translate(cx, cy)
  ctx.scale(pop, pop)
  const size0 = numH * 0.62
  ctx.font = fontString({ family: 'anton', size: size0, weight: 400, italic: true })
  const tw = ctx.measureText(text).width
  const size = tw > r.w * 0.92 ? (size0 * r.w * 0.92) / tw : size0
  ctx.font = fontString({ family: 'anton', size, weight: 400, italic: true })
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = RED
  ctx.fillText(text, size * 0.05, size * 0.06)
  ctx.fillStyle = INK
  ctx.fillText(text, 0, 0)
  ctx.restore()
  if (label) {
    const lk = clamp01((c.t - t0 - roll * 0.6) / 0.4)
    sayBlock(ctx, label, { x: r.x, y: r.y + numH, w: r.w, h: r.h - numH }, S, lk * c.k, { max: S * 0.06, lines: 2 })
  }
  ctx.restore()
}

const paintBars: Eb3Painter = (work, ctx, _box, item, v) => {
  const c = cellOf(work, item, v)
  if (!c || c.k <= 0.001) return
  const items = pipes(wstr(v, 'items', '')).slice(0, 6)
  const vals = pipes(wstr(v, 'values', '')).map((x) => parseFloat(x) || 0)
  const n = Math.min(items.length, vals.length)
  if (!n) return
  const unit = wstr(v, 'unit', '')
  const S = c.S
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalAlpha = clamp01(c.k * 2)
  const r = withLabel(ctx, c, wstr(v, 'label', '').trim())
  const max = Math.max(...vals.slice(0, n), 1e-6)
  const hi = vals.slice(0, n).indexOf(max)
  const labH = Math.min(S * 0.06, r.h * 0.16)
  const numH = Math.min(S * 0.055, r.h * 0.14)
  const base = r.y + r.h - labH
  const top = r.y + numH * 1.2
  const slot = r.w / n
  const bw = Math.min(slot * 0.62, S * 0.16)
  for (let k = 0; k < n; k += 1) {
    const g = eOut((c.t - 0.25 - k * 0.15) / 0.7) * c.k
    const h = (base - top) * (vals[k] / max) * g
    const x = r.x + slot * k + (slot - bw) / 2
    ctx.fillStyle = INK
    ctx.fillRect(x + S * 0.006, base - h + S * 0.006, bw, h)
    ctx.fillStyle = k === hi ? RED : k % 2 ? '#ffe36b' : SKY
    ctx.fillRect(x, base - h, bw, h)
    ctx.lineWidth = Math.max(1.5, S * 0.003)
    ctx.strokeStyle = INK
    ctx.strokeRect(x, base - h, bw, h)
    if (g > 0.05) {
      const val = vals[k] * g
      const txt = `${Number.isInteger(vals[k]) ? Math.round(val) : val.toFixed(1)}${unit}`
      ctx.font = fontString({ family: 'anton', size: numH, weight: 400, italic: true })
      ctx.fillStyle = INK
      ctx.textAlign = 'center'
      ctx.textBaseline = 'bottom'
      ctx.fillText(txt, x + bw / 2, base - h - S * 0.006)
    }
    const ls = fitLine(ctx, items[k], slot * 0.94, labH * 0.62)
    cnFont(ctx, ls)
    ctx.fillStyle = INK
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(items[k], x + bw / 2, base + labH / 2)
    if (k === hi && g > 0.98) {
      const sk = clamp01((c.t - 0.25 - k * 0.15 - 0.7) / 0.3)
      const sr = Math.min(bw * 0.38, S * 0.04)
      ctx.save()
      ctx.translate(x + bw, base - h)
      ctx.rotate(0.3)
      ctx.scale(eBack(sk, 2.2), eBack(sk, 2.2))
      star(ctx, 0, 0, sr, sr * 0.6, 10)
      ctx.fillStyle = '#ffe36b'
      ctx.fill()
      ctx.strokeStyle = INK
      ctx.lineWidth = Math.max(1, S * 0.0025)
      ctx.stroke()
      ctx.restore()
    }
  }
  ctx.fillStyle = INK
  ctx.fillRect(r.x, base - Math.max(1.5, S * 0.002), r.w, Math.max(2, S * 0.004))
  ctx.restore()
}

/** 一枚盖章（爆炸星 + 字） */
function stampStar(ctx: Ctx, x: number, y: number, R0: number, text: string, k: number, fill: string, ink: string, S: number): void {
  if (k <= 0.001) return
  const s = 1 + (1 - eOut(k)) * 1.2
  ctx.save()
  ctx.globalAlpha *= clamp01(k * 3)
  ctx.translate(x, y)
  ctx.rotate(-0.18)
  ctx.scale(s, s)
  star(ctx, S * 0.006, S * 0.006, R0, R0 * 0.74, 14)
  ctx.fillStyle = INK
  ctx.fill()
  star(ctx, 0, 0, R0, R0 * 0.74, 14)
  ctx.fillStyle = fill
  ctx.fill()
  ctx.lineWidth = Math.max(1.5, S * 0.003)
  ctx.strokeStyle = INK
  ctx.stroke()
  ctx.font = fontString({ family: 'anton', size: R0 * 0.62, weight: 400, italic: true })
  ctx.fillStyle = ink
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(text, 0, R0 * 0.04)
  ctx.restore()
}

const paintVersus: Eb3Painter = (work, ctx, _box, item, v, tools) => {
  const c = cellOf(work, item, v)
  if (!c || c.k <= 0.001) return
  const S = c.S
  const r = c.r
  const [pl, pr] = picts(v, tools.image, 2)
  const win = wstr(v, 'win', 'right')
  const at = parseFloat(wstr(v, 'times', '')) || c.dur * 0.55
  const vk = clamp01((c.t - at) / 0.35)
  // 格子窄（竖着长）就上下排，宽就左右排
  const vert = r.w < r.h * 0.9
  const g = S * (vert ? 0.05 : 0.03)
  const sideBox = (k: number): Box =>
    vert ? { x: r.x, y: r.y + k * ((r.h + g) / 2), w: r.w, h: (r.h - g) / 2 } : { x: r.x + k * ((r.w + g) / 2), y: r.y, w: (r.w - g) / 2, h: r.h }
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalAlpha = clamp01(c.k * 2)
  const sides: Array<{ name: string; sub: string; pic: Pict | null; tone: string; key: string }> = [
    { name: wstr(v, 'left', ''), sub: wstr(v, 'leftSub', ''), pic: pl, tone: RED, key: 'left' },
    { name: wstr(v, 'right', ''), sub: wstr(v, 'rightSub', ''), pic: pr, tone: SKY, key: 'right' }
  ]
  sides.forEach((sd, k) => {
    const b0 = sideBox(k)
    const sk = eOut((c.k - k * 0.15) / 0.85)
    const off = (k ? 1 : -1) * (1 - sk) * (vert ? r.h * 0.15 : r.w * 0.25)
    const b: Box = vert ? { ...b0, y: b0.y + off } : { ...b0, x: b0.x + off }
    const lose = win !== 'none' && win !== sd.key ? vk : 0
    ctx.save()
    ctx.globalAlpha *= clamp01(sk * 2)
    const picH = sd.pic ? b.h * 0.62 : 0
    if (sd.pic) {
      ctx.save()
      rr(ctx, b.x, b.y, b.w, picH, S * 0.01)
      ctx.clip()
      cover(ctx, sd.pic, b.x, b.y, b.w, picH)
      if (lose > 0) {
        ctx.fillStyle = `rgba(250,250,250,${0.6 * lose})`
        ctx.fillRect(b.x, b.y, b.w, picH)
      }
      ctx.restore()
      rr(ctx, b.x, b.y, b.w, picH, S * 0.01)
      ctx.lineWidth = Math.max(1.5, S * 0.003)
      ctx.strokeStyle = INK
      ctx.stroke()
    }
    const restH = b.h - picH
    const ty = b.y + picH + restH * (sd.sub ? 0.4 : 0.5)
    const nh = Math.min(restH * (sd.sub ? 0.42 : 0.6), S * 0.12)
    const size = fitLine(ctx, sd.name, b.w * 0.7, nh * 0.7)
    cnFont(ctx, size)
    const tw = ctx.measureText(sd.name).width + size * 0.8
    const bx = b.x + (b.w - tw) / 2
    const by = ty - size * 0.75
    ctx.fillStyle = INK
    ctx.fillRect(bx + S * 0.006, by + S * 0.006, tw, size * 1.5)
    ctx.fillStyle = lose > 0.5 ? '#cfcfcf' : sd.tone
    ctx.fillRect(bx, by, tw, size * 1.5)
    ctx.lineWidth = Math.max(1.5, S * 0.003)
    ctx.strokeStyle = INK
    ctx.strokeRect(bx, by, tw, size * 1.5)
    ctx.fillStyle = sd.tone === RED && lose <= 0.5 ? '#ffffff' : INK
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(sd.name, b.x + b.w / 2, ty + size * 0.02)
    if (sd.sub) {
      const ss = fitLine(ctx, sd.sub, b.w * 0.9, size * 0.5, 800)
      cnFont(ctx, ss, 800)
      ctx.fillStyle = lose > 0.5 ? 'rgba(20,20,20,0.4)' : INK
      ctx.fillText(sd.sub, b.x + b.w / 2, ty + size * 1.3)
    }
    ctx.restore()
    if (win === sd.key && vk > 0) stampStar(ctx, b.x + b.w * 0.84, b.y + Math.min(b.h * 0.2, S * 0.08), Math.min(b.w * 0.2, b.h * 0.22, S * 0.07), 'WIN!', vk, '#ffe36b', INK, S)
  })
  // 中间：闪电 + VS 星（左右排时在两半中间，上下排时在两半之间那条缝上）
  const vsk = eBack(clamp01((c.k - 0.3) / 0.6), 2.2)
  if (vsk > 0.001) {
    const cx = r.x + r.w / 2
    const cy = vert ? r.y + r.h / 2 : r.y + r.h * (pl || pr ? 0.31 : 0.45)
    const R0 = Math.min(S * 0.07, (vert ? r.h : r.w) * 0.12)
    ctx.save()
    ctx.translate(cx, cy)
    ctx.scale(vsk, vsk)
    if (vert) ctx.rotate(Math.PI / 2)
    ctx.fillStyle = '#ffe36b'
    bolt(ctx, -R0 * 0.8, -R0 * 2.2, R0 * 1.6, R0 * 4.4)
    ctx.fill()
    ctx.lineWidth = Math.max(1.5, S * 0.003)
    ctx.strokeStyle = INK
    ctx.stroke()
    if (vert) ctx.rotate(-Math.PI / 2)
    star(ctx, 0, 0, R0, R0 * 0.72, 12)
    ctx.fillStyle = INK
    ctx.fill()
    ctx.font = fontString({ family: 'anton', size: R0 * 0.8, weight: 400, italic: true })
    ctx.fillStyle = '#ffffff'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText('VS', 0, R0 * 0.05)
    ctx.restore()
  }
  ctx.restore()
}

const paintMedia: Eb3Painter = (work, ctx, _box, item, v, tools) => {
  const c = cellOf(work, item, v)
  if (!c || c.k <= 0.001) return
  const S = c.S
  const r = c.r
  const list = picts(v, tools.image, 4)
  const idx = list.map((p, i) => (p ? i : -1)).filter((i) => i >= 0)
  if (!idx.length) return
  const labels = pipes(wstr(v, 'items', ''))
  const cues = cuesOf(wstr(v, 'times', ''), idx.length, c.dur, 0)
  const cur = Math.max(0, curOf(cues, c.t))
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalAlpha = clamp01(c.k * 2)
  ctx.save()
  rr(ctx, r.x, r.y, r.w, r.h, S * 0.01)
  ctx.clip()
  // 上一张在底下，这一张从右边推进来（带一道黑色硬边）
  const push = cur > 0 ? eInOut((c.t - cues[cur]) / 0.45) : 1
  if (cur > 0 && push < 1) {
    const p0 = list[idx[cur - 1]] as Pict
    cover(ctx, p0, r.x - r.w * 0.3 * push, r.y, r.w, r.h)
  }
  const p = list[idx[cur]] as Pict
  const x = r.x + r.w * (1 - push)
  if (push < 1) {
    ctx.fillStyle = INK
    ctx.fillRect(x - S * 0.012, r.y, S * 0.012, r.h)
  }
  const z = 1.06 - 0.06 * clamp01((c.t - (cues[cur] ?? 0)) / 4)
  ctx.save()
  ctx.translate(x + r.w / 2, r.y + r.h / 2)
  ctx.scale(z, z)
  cover(ctx, p, -r.w / 2, -r.h / 2, r.w, r.h)
  ctx.restore()
  ctx.restore()
  rr(ctx, r.x, r.y, r.w, r.h, S * 0.01)
  ctx.lineWidth = Math.max(1.5, S * 0.003)
  ctx.strokeStyle = INK
  ctx.stroke()
  // 左下黑色小标签
  const lab = labels[cur] ?? ''
  if (lab) {
    const size = fitLine(ctx, lab, r.w * 0.6, S * 0.046)
    cnFont(ctx, size)
    const tw = ctx.measureText(lab).width + size * 1.2
    const lk = eBack(clamp01((c.t - (cues[cur] ?? 0) - 0.25) / 0.3), 1.8)
    ctx.save()
    ctx.translate(r.x + S * 0.02, r.y + r.h - S * 0.02 - size * 1.6)
    ctx.scale(lk, lk)
    ctx.fillStyle = INK
    ctx.fillRect(0, 0, tw, size * 1.6)
    ctx.fillStyle = '#ffffff'
    ctx.textAlign = 'left'
    ctx.textBaseline = 'middle'
    ctx.fillText(lab, size * 0.6, size * 0.84)
    ctx.restore()
  }
  // 右上页码像素格
  if (idx.length > 1) {
    const q = S * 0.014
    for (let k = 0; k < idx.length; k += 1) {
      const px = r.x + r.w - S * 0.02 - (idx.length - k) * q * 1.5
      ctx.fillStyle = k === cur ? RED : '#ffffff'
      ctx.fillRect(px, r.y + S * 0.02, q, q)
      ctx.strokeStyle = INK
      ctx.lineWidth = Math.max(1, S * 0.002)
      ctx.strokeRect(px, r.y + S * 0.02, q, q)
    }
  }
  ctx.restore()
}

const paintSteps: Eb3Painter = (work, ctx, _box, item, v) => {
  const c = cellOf(work, item, v)
  if (!c || c.k <= 0.001) return
  const items = pipes(wstr(v, 'items', '')).slice(0, 5)
  const n = items.length
  if (!n) return
  const cues = cuesOf(wstr(v, 'times', ''), n, c.dur, 0.3)
  const cur = curOf(cues, c.t)
  const S = c.S
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalAlpha = clamp01(c.k * 2)
  const r = withLabel(ctx, c, wstr(v, 'label', '').trim())
  const vertical = r.h > r.w * 1.1 || (n > 3 && r.w < S * 0.6)
  const node = (k: number): { x: number; y: number } =>
    vertical ? { x: r.x + r.h * 0.0 + Math.min(r.w * 0.16, S * 0.06), y: r.y + (r.h * (k + 0.5)) / n } : { x: r.x + (r.w * (k + 0.5)) / n, y: r.y + r.h * 0.38 }
  const q = vertical ? Math.min((r.h / n) * 0.55, S * 0.09) : Math.min((r.w / n) * 0.5, r.h * 0.42, S * 0.11)
  // 箭头
  for (let k = 0; k + 1 < n; k += 1) {
    const a = node(k)
    const b = node(k + 1)
    const g = k < cur ? clamp01((c.t - cues[k + 1] + 0.3) / 0.3) : 0
    const x0 = vertical ? a.x : a.x + q * 0.62
    const y0 = vertical ? a.y + q * 0.62 : a.y
    const x1 = vertical ? b.x : b.x - q * 0.62
    const y1 = vertical ? b.y - q * 0.62 : b.y
    ctx.save()
    ctx.setLineDash([S * 0.01, S * 0.008])
    ctx.lineWidth = Math.max(1.5, S * 0.003)
    ctx.strokeStyle = 'rgba(20,20,20,0.35)'
    ctx.beginPath()
    ctx.moveTo(x0, y0)
    ctx.lineTo(x1, y1)
    ctx.stroke()
    ctx.restore()
    if (g > 0) {
      const xe = lerp(x0, x1, g)
      const ye = lerp(y0, y1, g)
      ctx.lineWidth = Math.max(2.5, S * 0.006)
      ctx.strokeStyle = INK
      ctx.lineCap = 'round'
      ctx.beginPath()
      ctx.moveTo(x0, y0)
      ctx.lineTo(xe, ye)
      ctx.stroke()
      const ang = Math.atan2(y1 - y0, x1 - x0)
      const hs = S * 0.018
      ctx.beginPath()
      ctx.moveTo(xe - Math.cos(ang - 0.5) * hs, ye - Math.sin(ang - 0.5) * hs)
      ctx.lineTo(xe, ye)
      ctx.lineTo(xe - Math.cos(ang + 0.5) * hs, ye - Math.sin(ang + 0.5) * hs)
      ctx.stroke()
    }
  }
  items.forEach((text, k) => {
    const pk = clamp01((c.k - k * 0.08) / 0.6)
    if (pk <= 0.001) return
    const p = node(k)
    const on = k <= cur
    const hot = k === cur
    const s = eBack(pk, 1.8) * (hot ? 1 + 0.08 * Math.sin(clamp01((c.t - cues[k]) / 0.3) * Math.PI) : 1)
    ctx.save()
    ctx.translate(p.x, p.y)
    ctx.rotate(Math.PI / 4)
    ctx.scale(s, s)
    ctx.fillStyle = INK
    ctx.fillRect(-q / 2 + S * 0.006, -q / 2 + S * 0.006, q, q)
    ctx.fillStyle = hot ? RED : on ? SKY : '#ffffff'
    ctx.fillRect(-q / 2, -q / 2, q, q)
    ctx.lineWidth = Math.max(1.5, S * 0.003)
    ctx.strokeStyle = INK
    ctx.strokeRect(-q / 2, -q / 2, q, q)
    ctx.restore()
    ctx.font = fontString({ family: 'anton', size: q * 0.55, weight: 400, italic: true })
    ctx.fillStyle = hot ? '#ffffff' : INK
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.globalAlpha = clamp01(c.k * 2) * clamp01(pk * 2)
    ctx.fillText(String(k + 1), p.x, p.y + q * 0.03)
    const maxW = vertical ? r.w - (p.x - r.x) - q * 1.1 : r.w / n - S * 0.01
    const size = fitLine(ctx, text, maxW, Math.min(q * 0.5, S * 0.05))
    cnFont(ctx, size)
    ctx.fillStyle = on ? INK : 'rgba(20,20,20,0.45)'
    if (vertical) {
      ctx.textAlign = 'left'
      ctx.fillText(text, p.x + q * 0.95, p.y + size * 0.04)
    } else {
      ctx.textAlign = 'center'
      ctx.fillText(text, p.x, p.y + q * 0.95 + size * 0.5)
    }
    ctx.globalAlpha = clamp01(c.k * 2)
  })
  ctx.restore()
}

const paintQuote: Eb3Painter = (work, ctx, _box, item, v) => {
  const c = cellOf(work, item, v)
  if (!c || c.k <= 0.001) return
  const S = c.S
  const r = c.r
  const by = wstr(v, 'by', '').trim()
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalAlpha = clamp01(c.k * 2)
  const qs = Math.min(r.h * 0.42, S * 0.2)
  const qk = eBack(c.k, 2)
  ctx.save()
  ctx.translate(r.x + qs * 0.3, r.y + qs * 0.42)
  ctx.scale(qk, qk)
  ctx.font = fontString({ family: 'anton', size: qs, weight: 400, italic: true })
  ctx.textAlign = 'left'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = INK
  ctx.fillText('“', S * 0.006, qs * 0.18 + S * 0.006)
  ctx.fillStyle = RED
  ctx.fillText('“', 0, qs * 0.18)
  ctx.restore()
  const byH = by ? Math.min(S * 0.05, r.h * 0.16) : 0
  const tr: Box = { x: r.x + r.w * 0.04, y: r.y + qs * 0.45, w: r.w * 0.92, h: r.h - qs * 0.45 - byH }
  sayBlock(ctx, wstr(v, 'text', ''), tr, S, clamp01((c.k - 0.15) / 0.85), { max: S * 0.085, align: 'left' })
  if (by) {
    const bk = clamp01((c.t - 0.6) / 0.4) * c.k
    const size = fitLine(ctx, `—— ${by}`, r.w * 0.8, byH * 0.7, 800)
    cnFont(ctx, size, 800)
    ctx.globalAlpha *= bk
    ctx.fillStyle = INK
    ctx.textAlign = 'right'
    ctx.textBaseline = 'middle'
    ctx.fillText(`—— ${by}`, r.x + r.w, r.y + r.h - byH / 2)
  }
  ctx.restore()
}

const paintTitle: Eb3Painter = (work, ctx, _box, item, v) => {
  const c = cellOf(work, item, v)
  if (!c || c.k <= 0.001) return
  const S = c.S
  const r = c.r
  const kicker = wstr(v, 'kicker', '').trim()
  const text = wstr(v, 'text', '').trim()
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalAlpha = clamp01(c.k * 2)
  let x = r.x
  if (kicker) {
    const kh = Math.min(r.h * 0.86, S * 0.12)
    ctx.font = fontString({ family: 'anton', size: kh * 0.62, weight: 400, italic: true })
    const kw = Math.max(kh, ctx.measureText(kicker).width + kh * 0.5)
    const ky = r.y + (r.h - kh) / 2
    const kk = eBack(c.k, 1.8)
    ctx.save()
    ctx.translate(x + kw / 2, ky + kh / 2)
    ctx.scale(kk, kk)
    ctx.fillStyle = INK
    ctx.fillRect(-kw / 2 + S * 0.006, -kh / 2 + S * 0.006, kw, kh)
    ctx.fillStyle = RED
    ctx.fillRect(-kw / 2, -kh / 2, kw, kh)
    ctx.fillStyle = '#ffffff'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(kicker, 0, kh * 0.04)
    ctx.restore()
    x += kw + S * 0.02
  }
  if (text) sayBlock(ctx, text, { x, y: r.y, w: r.x + r.w - x, h: r.h }, S, clamp01((c.k - 0.2) / 0.8), { max: S * 0.075, align: 'left', lines: 2 })
  ctx.restore()
}

// ── 章节页 ────────────────────────────────────────────────────────────

const paintChapter: Eb3Painter = (work, ctx, box, item, v, tools) => {
  const { W, H, S } = frameOf(work)
  const t = timeOf(item)
  const dur = Math.max(0.5, item.duration ?? 3)
  const fr = s8Now()
  const f: PFrame = fr?.f ?? posterFrame(W, H)
  const snap = fr?.snap ?? tools.snapshot('eb3s8-chapter', work)
  const inS = clamp(wnum(v, 'inSec', 0.4), 0.1, 2)
  const outS = clamp(wnum(v, 'outSec', 0.35), 0, 2)
  const kin = clamp01(t / inS)
  const kout = outS > 0.01 ? clamp01((dur - t) / outS) : 1
  const face = faceRect(item, box, null)
  const card = f.card
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  // 红色从左边劈进来 / 往右劈出去（锯齿边）
  ctx.save()
  rr(ctx, card.x, card.y, card.w, card.h, f.radius)
  ctx.clip()
  const zig = (x0: number, side: 1 | -1): void => {
    const teeth = 7
    ctx.beginPath()
    ctx.moveTo(side > 0 ? card.x - S : card.x + card.w + S, card.y - S)
    for (let i = 0; i <= teeth; i += 1) {
      const vv = i / teeth
      ctx.lineTo(x0 - (vv - 0.5) * card.h * 0.5 + (i % 2 ? 1 : -1) * S * 0.035, card.y + vv * card.h)
    }
    ctx.lineTo(side > 0 ? card.x - S : card.x + card.w + S, card.y + card.h + S)
    ctx.closePath()
  }
  const span = card.w + card.h * 0.5 + S * 0.1
  if (kout >= 1) zig(card.x - card.h * 0.25 - S * 0.05 + span * eInOut(kin), 1)
  else zig(card.x - card.h * 0.25 - S * 0.05 + span * (1 - eInOut(kout)) , -1)
  ctx.fillStyle = RED
  ctx.fill()
  // 放射线
  ctx.save()
  ctx.clip()
  rays(ctx, card.x + card.w * 0.3, card.y + card.h * 0.38, Math.hypot(card.w, card.h), 28, 'rgba(255,255,255,0.12)', 0.45, t * 0.08)
  ctx.restore()
  ctx.restore()
  const ck = clamp01((t - inS * 0.7) / 0.4) * kout
  if (ck > 0.001) {
    const A = f.area
    // 巨大斜体编号（白字 + 黑色细虚线）+ 上面的小字
    const num = wstr(v, 'num', '02') || '02'
    const nk = eBack(clamp01((t - inS * 0.7) / 0.45), 2)
    const nSize = Math.min(A.h * 0.42, A.w * 0.62)
    ctx.save()
    ctx.globalAlpha = clamp01(ck * 2)
    ctx.translate(A.x + A.w * 0.06, A.y + A.h * 0.1 + nSize * 0.95)
    ctx.scale(nk, nk)
    ctx.fillStyle = INK
    ctx.font = fontString({ family: 'anton', size: nSize, weight: 400, italic: true })
    ctx.textAlign = 'left'
    ctx.textBaseline = 'alphabetic'
    ctx.fillText(num, S * 0.014, S * 0.014)
    bigWord(ctx, num, 0, 0, A.w * 0.9, nSize, '#ffffff', INK)
    ctx.restore()
    const kick = wstr(v, 'kicker', 'PART').trim()
    if (kick) {
      ctx.save()
      ctx.globalAlpha = clamp01(ck * 2)
      smallCaps(ctx, kick, A.x + A.w * 0.07, A.y + A.h * 0.07, S * 0.05, '#ffffff', 'left')
      ctx.restore()
    }
    // 标题小卡
    const lines = wstr(v, 'title', '').trim()
    const tb: Box = { x: A.x, y: A.y + A.h * 0.56, w: A.w * 0.66, h: A.h * 0.3 }
    if (lines) {
      const tk = clamp01((t - inS * 0.7 - 0.15) / 0.4) * kout
      cell(ctx, tb, S, 'paper', tk)
      sayBlock(ctx, lines.replace(/\|/g, ''), inset(tb, S), S, tk, { max: S * 0.09 })
    }
    // 人像小圆窗（右下）
    if (snap) {
      const d = A.w * 0.34
      const win: FaceWin = { x: A.x + A.w - d, y: A.y + A.h * 0.6, w: d, h: d, rt: d / 2, rb: d / 2 }
      const wk = clamp01((t - inS * 0.7 - 0.25) / 0.35) * kout
      if (wk > 0.001) paintFace(ctx, f, win, snap, box, face, wk, SKY)
    }
    pixels(ctx, A.x + A.w * 0.72, A.y + A.h * 0.12, S * 0.016, 4, 3)
  }
  ctx.restore()
}

// ── 闪电转场 ──────────────────────────────────────────────────────────

const paintZap: Eb3Painter = (work, ctx, _box, item, v) => {
  const { W, H, S } = frameOf(work)
  const t = timeOf(item)
  const dur = Math.max(0.2, item.duration ?? 0.5)
  const u = clamp01(t / dur)
  const down = wstr(v, 'dir', 'down') !== 'up'
  const r = rnd(Math.round(wnum(v, 'seed', 7)))
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  // 网点从闪电落点炸开
  const cx = down ? W * 0.32 : W * 0.68
  const cy = H * 0.62
  const bloom = eOut(u / 0.7)
  const fade = 1 - clamp01((u - 0.35) / 0.4)
  if (fade > 0) {
    ctx.globalAlpha = fade * 0.9
    const step = S * 0.04
    const R0 = Math.hypot(W, H) * bloom
    for (let y = step / 2; y < H; y += step)
      for (let x = step / 2; x < W; x += step) {
        const d = Math.hypot(x - cx, y - cy)
        const band = Math.max(S * 0.25, R0 * 0.45)
        if (d > R0 || d < R0 - band) continue
        const s = step * 0.42 * Math.sin(clamp01((R0 - d) / band) * Math.PI)
        if (s < 0.5) continue
        ctx.fillStyle = (Math.floor(x / step) + Math.floor(y / step)) % 2 ? RED : BLUE
        ctx.beginPath()
        ctx.arc(x, y, Math.min(s, step * 0.5), 0, TAU)
        ctx.fill()
      }
  }
  // 白闪
  const flash = u < 0.25 ? Math.sin((u / 0.25) * Math.PI) : 0
  if (flash > 0) {
    ctx.globalAlpha = flash * 0.85
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, W, H)
  }
  // 大闪电：一折一折劈下来
  const grow = eOut(u / 0.3)
  const gone = 1 - clamp01((u - 0.6) / 0.4)
  if (gone > 0) {
    const pts: Array<[number, number]> = []
    const n = 6
    for (let i = 0; i <= n; i += 1) {
      const vv = i / n
      const x = down ? lerp(W * 0.86, W * 0.18, vv) : lerp(W * 0.14, W * 0.82, vv)
      const y = down ? lerp(-H * 0.02, H * 1.02, vv) : lerp(H * 1.02, -H * 0.02, vv)
      pts.push([x + (i % 2 ? 1 : -1) * S * (0.06 + r() * 0.06), y])
    }
    const m = Math.max(1, Math.ceil(n * grow))
    const wdt = S * 0.05
    ctx.globalAlpha = gone
    ctx.lineJoin = 'miter'
    for (const [lw, col] of [
      [wdt * 1.5, INK],
      [wdt, '#ffe36b'],
      [wdt * 0.35, '#ffffff']
    ] as Array<[number, string]>) {
      ctx.beginPath()
      for (let i = 0; i <= m; i += 1) {
        const [x, y] = pts[i]
        if (i === 0) ctx.moveTo(x, y)
        else ctx.lineTo(x, y)
      }
      ctx.lineWidth = lw
      ctx.strokeStyle = col
      ctx.stroke()
    }
  }
  ctx.restore()
}

// ── 片尾 ──────────────────────────────────────────────────────────────

/** 鼠标箭头 */
function cursorAt(ctx: Ctx, x: number, y: number, s: number, press: number): void {
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(s * (1 - press * 0.15), s * (1 - press * 0.15))
  ctx.beginPath()
  ctx.moveTo(0, 0)
  ctx.lineTo(0, 1)
  ctx.lineTo(0.27, 0.76)
  ctx.lineTo(0.45, 1.12)
  ctx.lineTo(0.6, 1.05)
  ctx.lineTo(0.42, 0.7)
  ctx.lineTo(0.75, 0.7)
  ctx.closePath()
  ctx.fillStyle = '#ffffff'
  ctx.fill()
  ctx.lineWidth = 0.07
  ctx.strokeStyle = INK
  ctx.stroke()
  ctx.restore()
}

const paintEnding: Eb3Painter = (work, ctx, box, item, v, tools) => {
  const { W, H, S } = frameOf(work)
  const t = timeOf(item)
  const snap = tools.snapshot('eb3s8-ending', work)
  if (!snap) return
  const f = posterFrame(W, H)
  const face = faceRect(item, box, null)
  const inS = clamp(wnum(v, 'inSec', 0.7), 0.2, 3)
  const m = eInOut(t / inS)
  const color = wstr(v, 'color', 'sky') === 'red' ? RED : SKY
  const head = wstr(v, 'head', 'THANKS!') || 'THANKS!'
  const prevHead = wstr(v, 'title', 'SPARK!') || 'SPARK!'
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.clearRect(0, 0, W, H)
  paintPoster(ctx, f, { title: head, badge: wstr(v, 'badge', 'EP.08') || 'EP.08', foot: wstr(v, 'foot', 'KEEP TALKING') || 'KEEP TALKING', tags: tagsOf(wstr(v, 'tags', '')) }, {
    t,
    prevTitle: prevHead,
    swap: head !== prevHead ? clamp01(t / 0.6) : 1,
    ticker: t * S * 0.06,
    progress: 1
  })
  paintCard(ctx, f, color, color, 1, 1)
  const A = { x: f.inner.x, y: f.inner.y, w: f.inner.w, h: f.inner.h }
  const from = layoutOf(wstr(v, 'fromLayout', 'host'), f).face ?? { x: A.x, y: A.y, w: A.w, h: A.h * 0.8, rt: S * 0.035, rb: S * 0.035 }
  const d = Math.min(A.w * 0.72, A.h * 0.42)
  const to: FaceWin = { x: A.x + (A.w - d) / 2, y: A.y + A.h * 0.03, w: d, h: d, rt: d / 2, rb: d / 2 }
  paintFace(ctx, f, lerpFace(from, to, m), snap, box, face, 1)
  // 标题小卡 + 按钮小卡
  const tb: Box = { x: A.x, y: to.y + d + S * 0.04, w: A.w, h: A.h * 0.2 }
  const tk = clamp01((t - inS * 0.8) / 0.4)
  cell(ctx, tb, S, 'paper', tk)
  sayBlock(ctx, wstr(v, 'text', ''), inset(tb, S), S, tk, { max: S * 0.1, lines: 2 })
  const cta = pipes(wstr(v, 'cta', '关注|点赞|收藏')).slice(0, 3)
  const g = S * 0.025
  const bw = (A.w - g * (cta.length - 1)) / Math.max(1, cta.length)
  const bh = Math.min(A.h * 0.1, S * 0.13)
  const byy = tb.y + tb.h + S * 0.04
  const clickAt = inS + 1.3
  const press = clamp01(1 - Math.abs(t - clickAt) / 0.12)
  const done = t > clickAt
  cta.forEach((label, k) => {
    const bk = clamp01((t - inS * 0.8 - 0.25 - k * 0.1) / 0.35)
    const r: Box = { x: A.x + k * (bw + g), y: byy, w: bw, h: bh }
    const first = k === 0
    cell(ctx, first && done ? { ...r, x: r.x + S * 0.004, y: r.y + S * 0.004 } : r, S, first && done ? 'red' : 'paper', bk)
    if (bk > 0.01) {
      const txt = first && done ? wstr(v, 'done', '已关注') || '已关注' : label
      const size = fitLine(ctx, txt, bw * 0.8, bh * 0.42)
      cnFont(ctx, size)
      ctx.save()
      ctx.globalAlpha = clamp01(bk * 2)
      ctx.fillStyle = first && done ? '#ffffff' : INK
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText(txt, r.x + bw / 2, r.y + bh / 2 - S * 0.004)
      ctx.restore()
    }
    if (first && done) {
      const sk = clamp01((t - clickAt) / 0.3)
      stampStar(ctx, r.x + bw * 0.92, r.y, Math.min(bh * 0.55, S * 0.06), 'OK!', sk, '#ffe36b', INK, S)
    }
  })
  // 鼠标：从右下飞到第一个按钮，点一下
  const mk = clamp01((t - inS - 0.4) / 0.8)
  if (t > inS + 0.3 && t < clickAt + 0.9) {
    const tx = A.x + bw * 0.6
    const ty = byy + bh * 0.6
    const x = lerp(W * 0.9, tx, eInOut(mk))
    const y = lerp(H * 0.95, ty, eInOut(mk))
    cursorAt(ctx, x, y, S * 0.06, press)
  }
  cell(ctx, f.sub, S, 'ink', 1 - tk)
  ctx.restore()
}

// ── 工作入口 / 缩略图 ─────────────────────────────────────────────────

export const EB3S8_PAINTERS: Record<string, Eb3Painter> = {
  'fx-eb3s8-stage': paintStage,
  'fx-eb3s8-say': paintSay,
  'fx-eb3s8-chips': paintChips,
  'fx-eb3s8-list': paintList,
  'fx-eb3s8-count': paintCount,
  'fx-eb3s8-bars': paintBars,
  'fx-eb3s8-versus': paintVersus,
  'fx-eb3s8-media': paintMedia,
  'fx-eb3s8-steps': paintSteps,
  'fx-eb3s8-quote': paintQuote,
  'fx-eb3s8-title': paintTitle,
  'fx-eb3s8-chapter': paintChapter,
  'fx-eb3s8-zap': paintZap,
  'fx-eb3s8-ending': paintEnding
}

const THUMB: Record<string, string> = {
  'fx-eb3s8-stage': '舞台',
  'fx-eb3s8-say': '一句话',
  'fx-eb3s8-chips': '关键词',
  'fx-eb3s8-list': '清单',
  'fx-eb3s8-count': '大数字',
  'fx-eb3s8-bars': '柱状',
  'fx-eb3s8-versus': '对比',
  'fx-eb3s8-media': '素材',
  'fx-eb3s8-steps': '流程',
  'fx-eb3s8-quote': '金句',
  'fx-eb3s8-title': '标题条',
  'fx-eb3s8-chapter': '章节',
  'fx-eb3s8-zap': '闪电',
  'fx-eb3s8-ending': '片尾'
}

export function paintEb3s8Thumb(ctx: Ctx, id: string, width: number, height: number): boolean {
  if (!EB3S8_IDS.has(id)) return false
  const W = width
  const H = height
  const S = Math.min(W, H)
  ctx.fillStyle = '#fbfaf6'
  ctx.fillRect(0, 0, W, H)
  ctx.fillStyle = RED
  ctx.fillRect(0, 0, W * 0.68, H * 0.24)
  ctx.fillStyle = SKY
  ctx.fillRect(W * 0.7, 0, W * 0.3, H * 0.24)
  ctx.fillStyle = BLUE
  bolt(ctx, W * 0.74, -H * 0.02, W * 0.16, H * 0.3)
  ctx.fill()
  ctx.fillStyle = INK
  ctx.fillRect(W * 0.1 + S * 0.03, H * 0.3 + S * 0.03, W * 0.8, H * 0.46)
  ctx.fillStyle = SKY
  ctx.fillRect(W * 0.1, H * 0.3, W * 0.8, H * 0.46)
  cell(ctx, { x: W * 0.16, y: H * 0.36, w: W * 0.68, h: H * 0.32 }, S * 2, 'paper', 1)
  cnFont(ctx, S * 0.15)
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = INK
  ctx.fillText(THUMB[id] ?? '风格8', W * 0.5, H * 0.52, W * 0.6)
  ctx.font = fontString({ family: 'anton', size: H * 0.14, weight: 400, italic: true })
  ctx.fillStyle = INK
  ctx.textAlign = 'left'
  ctx.fillText('SPARK!', W * 0.05, H * 0.17)
  ctx.fillStyle = RED
  ctx.fillRect(0, H * 0.84, W, H * 0.16)
  return true
}

