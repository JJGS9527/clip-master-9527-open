/**
 * 「多层版式」第五种剪辑风格（动效剪辑）的元件车间。不抠像，整条口播像一支 MG 动效：主画面、文字、素材都是图层，
 * 按镜头表一段段换版式，所有图层连续地变形过去，从不硬切。
 *
 * - fx-eb3s5-stage   动效舞台（盖住整段口播）：动态背景 + 镜头漂移 / 换版式推一下 + 主画面 / 素材位 / 逐字动效标题按镜头表连续变形
 * - fx-eb3s5-opener  片头：几何图形绕着小圆窗转、圆窗长成整屏 / 大字打出来、主画面卡片升上来铺满 / 彩色斜条扫过盖住再扫开
 * - fx-eb3s5-ending  片尾：主画面从最后一个版式收成圆窗，标题 + 回顾几条打勾 + 关注按钮被鼠标点一下
 * - fx-eb3s5-chart   MG 图表（画在素材位里）：柱状 / 横条 / 环形 / 折线，一根根长出来、数字跟着滚
 * - fx-eb3s5-count   MG 大数字（画在素材位里）：数字滚上去 + 圆环 / 进度条 / 落地放射线
 * - fx-eb3s5-steps   MG 流程（画在素材位里）：节点一个个点亮，连线画过去
 * - fx-eb3s5-versus  MG 对比（画在素材位里）：两张卡从两边滑进来，中间 VS，讲到结论时赢的一边亮起来
 * - fx-eb3s5-list    MG 清单（画在素材位里）：要点一条条滑进来，正在讲的那条高亮
 * - fx-eb3s5-wipe    图形转场（跨在换版式的那一下）：圆形扩散 / 斜条扫过 / 方块翻满 / 斜切色带
 * - fx-eb3s5-deco    动效装饰（跟着这一句的字 / 主画面）：放射线 / 手绘下划线 / 手绘圈 / 箭头 / 闪光 / 彩纸
 *
 * MG 和装饰读舞台这一帧记下的镜头和图层位置（fxEb3s5Kit.ts 的 setS5），所以跟着素材位一起变形、跟着镜头一起漂。
 * 素材走舞台的素材位（素材放在口播上方轨、和舞台重叠，起点落在哪个镜头里就归哪个镜头）。
 * 眉头注释不 import 引擎（技能索引自检会把引擎换成桩），元件表照本文件写，改元件时一起改。
 */
import { numParam as wnum, strParam as wstr, type MotionParamDef, type MotionValues } from './motionParams'
import { rrPath } from './fxZen'
import type { Eb3EffectDef, Eb3Painter } from './fxEb3'
import { C, I, R, Sel, T, clamp, clamp01, cover, faceRect, frameOf, lerp, sec, setFont, timeOf, type Box, type Ctx, type Pict } from './fxWgKit'
import { arrow, check, eBack, eInOut, eOut, picts, scribbleCircle, sparkle, wobbly } from './fxEb3s1Kit'
import { cursor } from './fxEb3s2Kit'
import { cuesFrom, curOf } from './fxEb3s4Kit'
import {
  CAM0,
  S5_ANIMS,
  S5_BGS,
  S5_EMPHS,
  S5_FRAMES,
  S5_LAYOUTS,
  S5_PALS,
  S5_SLOT_LAYOUTS,
  TAU,
  applyCam,
  camOf,
  chip,
  drawBg,
  drawLayer,
  flowEase,
  fmtNum,
  fr,
  growFR,
  inPR,
  kineticText,
  layoutOf,
  lerpFR,
  mgAreaOf,
  numParts,
  paintMain,
  palOf,
  parseShots,
  rnd,
  s5Now,
  setS5,
  shapeBit,
  toPR,
  type FR,
  type Layout,
  type PR,
  type Pal
} from './fxEb3s5Kit'

const pipes = (raw: string): string[] => raw.split(/\s*[|\n]\s*/).map((x) => x.trim()).filter(Boolean)
const P_PAL = (): MotionParamDef => Sel('palette', '配色（一条片子只用一种，和舞台一致）', 'look', 'cream', S5_PALS)
const P_ACC = (): MotionParamDef => C('accent', '强调色（空 = 跟配色）', '')
const P_BG = (): MotionParamDef => Sel('bg', '动态背景', 'look', 'flow', S5_BGS)
const P_DELAY = (def = 0.3): MotionParamDef => sec(R('delay', '等素材位变形到位再出来（秒）', 'anim', 0, 3, 0.01, def))
const P_OUT = (def = 0.25): MotionParamDef => sec(R('outSec', '结尾淡出', 'anim', 0, 1.5, 0.01, def))
const TIMES = (): MotionParamDef => T('times', '讲到第几条的秒数（逗号分隔，效果条里第几秒；空 = 平均分）', '')
const MG_COMMON = (): MotionParamDef[] => [P_PAL(), P_ACC(), T('title', '面板顶上的小标题（空 = 不要）', ''), P_DELAY(), P_OUT()]
/** 强调色上的字（亮的强调色配深字） */
const onAcc = (pal: Pal): string => (pal.dark ? '#111111' : '#ffffff')

// ── 元件表 ────────────────────────────────────────────────────────────

export const EB3S5_EFFECT_ASSETS: Eb3EffectDef[] = [
  {
    id: 'fx-eb3s5-stage',
    name: '风格5·动效舞台（盖住整段：动态背景 + 主画面 / 素材 / 逐字标题按镜头表连续变形）',
    category: 'eb3',
    durationFrames: 300,
    params: [
      T(
        'shots',
        '镜头表：「秒 版式[#动效][@填充] 文字」，| 分隔；版式 ' +
        S5_LAYOUTS.map(([k]) => k).join(' / ') +
        '；动效 ' +
        S5_ANIMS.map(([k]) => k).join(' / ') +
        '；填充（mat / split / pip 的素材位）mat 素材（默认）/ mg 面板（MG 演示画在上面）/ color 强调色块；文字里 / 换行、**词** 强调',
        '0 card 你买的口红|1.6 circle#pop 九成都**选错了**|3.2 mat 先看/**肤色**|4.8 word#stamp 只看**三点**'
      ),
      P_PAL(),
      P_BG(),
      Sel('frame', '图层的边', 'look', 'soft', S5_FRAMES),
      Sel('emph', '强调词怎么强调', 'look', 'color', S5_EMPHS),
      Sel('anim', '文字动效（镜头表里没写 # 的用这个）', 'anim', 'rise', S5_ANIMS),
      ...['img', 'img2', 'img3', 'img4', 'img5', 'img6'].map((key, i) => I(key, `素材 ${i + 1}（素材位：起点落在哪个镜头里就归哪个镜头）`)),
      sec(R('transSec', '版式之间变形用时', 'anim', 0.2, 1.5, 0.01, 0.6)),
      R('drift', '镜头缓动（0 = 不动）', 'anim', 0, 1, 0.01, 0.6),
      R('push', '换版式时镜头往前推多少', 'anim', 0, 0.08, 0.001, 0.035),
      P_ACC(),
      sec(R('inSec', '开场：主画面从整屏收进第一个版式的用时', 'anim', 0, 2, 0.01, 0.6))
    ]
  },
  {
    id: 'fx-eb3s5-opener',
    name: '风格5·片头（几何图形绕小圆窗转后长成整屏 / 大字打出来后主画面升上来 / 彩色斜条扫过）',
    category: 'eb3',
    durationFrames: 90,
    params: [
      P_PAL(),
      P_ACC(),
      P_BG(),
      Sel('variant', '片头样式', 'anim', 'burst', [
        ['burst', '几何图形绕着小圆窗转，圆窗长成整屏（默认）'],
        ['type', '大字打出来，主画面卡片从下面升上来铺满'],
        ['stripes', '彩色斜条扫过来盖住画面、砸下标题，再扫开']
      ]),
      T('title', '标题（| 或 / 分行，**词** 强调）', '口红怎么**选**'),
      T('kicker', '标题上面的小标签（空 = 不要）', '第 01 期'),
      sec(R('revealSec', '结尾长成整屏的用时', 'anim', 0.3, 1.5, 0.01, 0.7)),
      R('seed', '图形排法（换个数换一种）', 'look', 1, 99, 1, 7)
    ]
  },
  {
    id: 'fx-eb3s5-ending',
    name: '风格5·片尾（主画面从最后的版式收成圆窗，标题 + 回顾打勾 + 关注按钮被点一下）',
    category: 'eb3',
    durationFrames: 150,
    params: [
      P_PAL(),
      P_ACC(),
      P_BG(),
      Sel('frame', '主画面的边', 'look', 'soft', S5_FRAMES),
      Sel('fromLayout', '从哪个版式收过来（和舞台最后一个镜头一致）', 'transform', 'card', S5_LAYOUTS),
      T('title', '标题（/ 换行，**词** 强调）', '下期**见**'),
      T('items', '回顾几条（| 分隔；空 = 不要）', ''),
      T('cta', '按钮（| 分隔，第一个被点）', '关注|点赞|收藏'),
      T('done', '第一个按钮点完变成', '已关注'),
      sec(R('clickAt', '鼠标点下去的时刻（0 = 自动）', 'anim', 0, 30, 0.05, 0)),
      sec(R('inSec', '收成圆窗的用时', 'anim', 0.2, 2, 0.01, 0.7))
    ]
  },
  {
    id: 'fx-eb3s5-chart',
    name: '风格5·MG 图表（柱状 / 横条 / 环形 / 折线，一根根长出来，数字跟着滚）',
    category: 'eb3',
    durationFrames: 120,
    params: [
      ...MG_COMMON(),
      Sel('kind', '图表', 'look', 'bar', [
        ['bar', '柱状（默认）'],
        ['hbar', '横条'],
        ['ring', '环形'],
        ['line', '折线']
      ]),
      T('items', '每一项的名字（| 分隔）', '去年|今年|明年'),
      T('values', '每一项的数（| 分隔）', '30|65|90'),
      T('unit', '数后面的单位', '%'),
      R('hi', '高亮第几项（0 = 最大的那项）', 'look', 0, 8, 1, 0)
    ]
  },
  {
    id: 'fx-eb3s5-count',
    name: '风格5·MG 大数字（数字滚上去 + 圆环 / 进度条 / 落地放射线）',
    category: 'eb3',
    durationFrames: 90,
    params: [
      ...MG_COMMON(),
      T('value', '数字（可带前后缀：93% / 1.5万 / ¥299）', '93%'),
      T('from', '从几开始滚', '0'),
      T('label', '数字下面的说明', '的人都选错了色号'),
      Sel('look', '样式', 'look', 'ring', [
        ['ring', '圆环跟着转满（默认）'],
        ['bar', '下面一根进度条'],
        ['plain', '只有数字，落地时放射线炸一下']
      ]),
      R('max', '圆环 / 进度条的满格（0 = 带 % 按 100，否则按这个数）', 'look', 0, 100000, 1, 0),
      sec(R('rollSec', '滚动用时', 'anim', 0.3, 3, 0.01, 1.1))
    ]
  },
  {
    id: 'fx-eb3s5-steps',
    name: '风格5·MG 流程（节点一个个点亮，连线画过去）',
    category: 'eb3',
    durationFrames: 150,
    params: [...MG_COMMON(), T('items', '每一步（| 分隔，2–5 步）', '选色|试色|下单'), TIMES()]
  },
  {
    id: 'fx-eb3s5-versus',
    name: '风格5·MG 对比（两张卡从两边滑进来，中间 VS，讲到结论时赢的一边亮起来）',
    category: 'eb3',
    durationFrames: 150,
    params: [
      ...MG_COMMON(),
      T('left', '左边标题', '冷皮'),
      T('right', '右边标题', '暖皮'),
      T('leftItems', '左边几条（| 分隔）', '玫瑰|浆果'),
      T('rightItems', '右边几条（| 分隔）', '橘调|砖红'),
      Sel('win', '谁赢', 'look', 'none', [
        ['none', '不分输赢（默认）'],
        ['left', '左边'],
        ['right', '右边']
      ]),
      // 不分输赢时没有结论那一刻（参数体检 12-01）
      { ...T('times', '讲到结论的秒数（效果条里第几秒；空 = 过半）', ''), when: [{ key: 'win', not: ['none'] }] }
    ]
  },
  {
    id: 'fx-eb3s5-list',
    name: '风格5·MG 清单（要点一条条滑进来，正在讲的那条高亮）',
    category: 'eb3',
    durationFrames: 150,
    params: [
      ...MG_COMMON(),
      T('items', '要点（| 分隔，2–5 条）', '看肤色|看场合|看质地'),
      Sel('icon', '前面的标记', 'look', 'number', [
        ['number', '编号（默认）'],
        ['check', '打勾'],
        ['dot', '圆点']
      ]),
      TIMES()
    ]
  },
  {
    id: 'fx-eb3s5-wipe',
    name: '风格5·图形转场（跨在换版式的那一下：圆形扩散 / 斜条扫过 / 方块翻满 / 斜切色带）',
    category: 'eb3',
    durationFrames: 21,
    params: [
      P_PAL(),
      P_ACC(),
      Sel('variant', '转场', 'anim', 'circle', [
        ['circle', '两层色圆从一点扩散盖满再开洞（默认）'],
        ['stripes', '一排斜条依次扫过'],
        ['blocks', '圆角方块从一角翻满再缩掉'],
        ['slash', '两条斜切色带扫过']
      ]),
      Sel('dir', '往哪边扫（stripes / slash）', 'transform', 'right', [
        ['right', '往右'],
        ['left', '往左'],
        ['up', '往上'],
        ['down', '往下']
      ]),
      R('x', '圆心横向（circle）', 'transform', 0, 1, 0.01, 0.5),
      R('y', '圆心纵向（circle）', 'transform', 0, 1, 0.01, 0.42)
    ]
  },
  {
    id: 'fx-eb3s5-deco',
    name: '风格5·动效装饰（跟着这一句的字 / 主画面：放射线 / 手绘下划线 / 手绘圈 / 箭头 / 闪光 / 彩纸）',
    category: 'eb3',
    durationFrames: 60,
    params: [
      P_PAL(),
      P_ACC(),
      Sel('variant', '装饰', 'look', 'burst', [
        ['burst', '一圈放射短线炸开（默认）'],
        ['underline', '手绘下划线'],
        ['circle', '手绘圈'],
        ['arrow', '手绘箭头（从字指向主画面）'],
        ['sparkle', '四角闪光'],
        ['confetti', '彩纸从上面落下来（整屏）']
      ]),
      Sel('target', '跟着谁', 'transform', 'text', [
        ['text', '这一句的字（默认）'],
        ['main', '主画面'],
        ['slot', '素材位']
      ]),
      Sel('color', '颜色', 'look', 'accent', [
        ['accent', '强调色'],
        ['accent2', '第二色'],
        ['ink', '字的颜色']
      ]),
      P_DELAY(0.25),
      R('seed', '排法（换个数换一种）', 'look', 1, 99, 1, 3)
    ]
  }
]

export const EB3S5_IDS: ReadonlySet<string> = new Set(EB3S5_EFFECT_ASSETS.map((d) => d.id))
/** 舞台 / 片头 / 片尾重画整层 1 → MG（画在舞台的素材位里）5 → 装饰 7 → 转场 8 */
export const EB3S5_ORDER: Readonly<Record<string, number>> = {
  'fx-eb3s5-stage': 1,
  'fx-eb3s5-opener': 1,
  'fx-eb3s5-ending': 1,
  'fx-eb3s5-chart': 5,
  'fx-eb3s5-count': 5,
  'fx-eb3s5-steps': 5,
  'fx-eb3s5-versus': 5,
  'fx-eb3s5-list': 5,
  'fx-eb3s5-deco': 7,
  'fx-eb3s5-wipe': 8
}

// ── 舞台 ──────────────────────────────────────────────────────────────

const parseAt = (raw: string): number[] => raw.split(',').map((s) => (s.trim() ? parseFloat(s.trim()) : Number.NaN))

const paintStage: Eb3Painter = (work, ctx, box, item, v, tools) => {
  const { W, H, S, land } = frameOf(work)
  const t = timeOf(item)
  const dur = Math.max(0.5, item.duration ?? 8)
  const snap = tools.snapshot('eb3s5-stage', work)
  if (!snap) return
  const pal = palOf(wstr(v, 'palette', 'cream'), wstr(v, 'accent', ''))
  const frame = wstr(v, 'frame', 'soft')
  const emph = wstr(v, 'emph', 'color')
  const shots = parseShots(wstr(v, 'shots', ''), dur, wstr(v, 'anim', 'rise'))
  const trans = clamp(wnum(v, 'transSec', 0.6), 0.2, 1.5)
  const inSec = Math.max(0.1, clamp(wnum(v, 'inSec', 0.6), 0, 2))
  const drift = clamp01(wnum(v, 'drift', 0.6))
  const push = clamp(wnum(v, 'push', 0.035), 0, 0.1)
  const face = faceRect(item, box, null)
  const list = picts(v, tools.image, 6)
  const matAt = parseAt(wstr(v, '__materialAt', ''))

  // 每个镜头用哪张素材：起点落在这个镜头里（前 0.35 秒到下一个镜头）的那张；没起点的按顺序分给没分到的镜头
  const used = new Set<number>()
  const matOf: Array<Pict | null> = shots.map(() => null)
  const wants = shots.map((s) => S5_SLOT_LAYOUTS.has(s.layout) && s.fill === 'mat')
  shots.forEach((s, i) => {
    if (!wants[i]) return
    const end = shots[i + 1]?.at ?? dur + 1
    const k = matAt.findIndex((a, kk) => !used.has(kk) && Number.isFinite(a) && a >= s.at - 0.35 && a < end - 0.05)
    if (k >= 0 && list[k]) {
      used.add(k)
      matOf[i] = list[k]
    }
  })
  shots.forEach((_, i) => {
    if (!wants[i] || matOf[i]) return
    const k = list.findIndex((p, kk) => p && !used.has(kk) && !Number.isFinite(matAt[kk]))
    if (k >= 0) {
      used.add(k)
      matOf[i] = list[k]
    }
  })

  let c = 0
  for (let i = 1; i < shots.length; i += 1) if (t >= shots[i].at) c = i
  const lay = (i: number): Layout => layoutOf(shots[i].layout, land)
  const cur = lay(c)
  const prev = c > 0 ? lay(c - 1) : null
  const p = c > 0 ? clamp01((t - shots[c].at) / trans) : 1
  const e = flowEase(p)
  const intro = eInOut(t / inSec)
  const FULL = fr(0, 0, 1, 1, 0)
  const mainR: FR = prev ? lerpFR(prev.main, cur.main, e) : shots[0].layout === 'full' ? cur.main : lerpFR(FULL, cur.main, intro)
  // 素材位：两个版式都有就变形过去；只有一边有就在原位长出来 / 缩掉
  let slotR: FR | null = null
  const a0 = prev?.slot ?? null
  const b0 = cur.slot
  if (a0 && b0) slotR = lerpFR(a0, b0, e)
  else if (b0) slotR = growFR(b0, prev ? e : intro)
  else if (a0) slotR = growFR(a0, 1 - e)
  const pipMg = (i: number): boolean => shots[i].layout === 'pip' && shots[i].fill !== 'mat'
  const cam = c > 0 ? camOf(t, S, drift, p, push) : camOf(t, S, drift, 0, push)

  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.clearRect(0, 0, W, H)
  applyCam(ctx, cam, W, H)
  drawBg(ctx, W, H, S, pal, wstr(v, 'bg', 'flow'), t)

  // 素材位的内容：素材 cover（慢慢推近一点）/ MG 面板 / 强调色块；没素材垫一块渐变
  const slotPR = slotR ? toPR(slotR, W, H) : null
  const fillOf = (i: number, r: PR): void => {
    const s = shots[i]
    if (s.fill === 'mg') {
      if (s.layout === 'pip') return
      ctx.fillStyle = pal.panel
      ctx.fillRect(r.x, r.y, r.w, r.h)
      return
    }
    if (s.fill === 'color') {
      const g = ctx.createLinearGradient(r.x, r.y, r.x + r.w, r.y + r.h)
      g.addColorStop(0, pal.accent)
      g.addColorStop(1, pal.accent2)
      ctx.fillStyle = g
      ctx.fillRect(r.x, r.y, r.w, r.h)
      return
    }
    const pict = matOf[i]
    if (pict) {
      const age = clamp01((t - s.at) / 4)
      const z = 1.06 - 0.06 * age
      cover(ctx, pict, r.x - (r.w * (z - 1)) / 2, r.y - (r.h * (z - 1)) / 2, r.w * z, r.h * z)
    } else {
      const g = ctx.createLinearGradient(r.x, r.y, r.x + r.w, r.y + r.h)
      g.addColorStop(0, pal.dark ? '#3a4157' : '#5b6274')
      g.addColorStop(1, pal.dark ? '#1c2030' : '#30343f')
      ctx.fillStyle = g
      ctx.fillRect(r.x, r.y, r.w, r.h)
    }
    // 整屏素材：顶上压暗一点，字看得清
    if (s.layout === 'pip') {
      const g = ctx.createLinearGradient(0, r.y, 0, r.y + r.h * 0.32)
      g.addColorStop(0, 'rgba(0,0,0,0.5)')
      g.addColorStop(1, 'rgba(0,0,0,0)')
      ctx.fillStyle = g
      ctx.fillRect(r.x, r.y, r.w, r.h * 0.32)
    }
  }
  if (slotPR) {
    // 整屏素材位上画 MG（pip@mg）不垫东西，MG 直接画在背景上
    const prevHas = c > 0 && Boolean(prev?.slot) && p < 1
    const curHas = Boolean(cur.slot)
    const showPrev = prevHas && !pipMg(c - 1)
    const showCur = curHas && !pipMg(c)
    if (showPrev || showCur)
      drawLayer(ctx, slotPR, S, frame, pal, () => {
        if (prevHas && curHas) {
          if (showPrev) {
            ctx.save()
            ctx.globalAlpha *= showCur ? 1 : 1 - e
            fillOf(c - 1, slotPR)
            ctx.restore()
          }
          if (showCur) {
            ctx.save()
            ctx.globalAlpha *= e
            fillOf(c, slotPR)
            ctx.restore()
          }
        } else if (showCur) fillOf(c, slotPR)
        else fillOf(c - 1, slotPR)
      })
  }
  // 主画面
  const mainPR = toPR(mainR, W, H)
  drawLayer(ctx, mainPR, S, frame, pal, () => paintMain(ctx, snap, W, H, box, face, mainPR))

  // 文字：当前镜头逐字出来，换镜头时上一句往上飘走
  const zoneOf = (L0: Layout): Box => ({ x: L0.text.x * W, y: L0.text.y * H, w: L0.text.w * W, h: L0.text.h * H })
  const onPict = (L0: Layout, i: number): boolean => L0.onPict && !pipMg(i)
  if (prev && p < 1)
    kineticText(ctx, shots[c - 1].text, {
      zone: zoneOf(prev),
      size: prev.size * S,
      align: prev.align,
      ink: onPict(prev, c - 1) ? '#ffffff' : pal.ink,
      pal,
      tIn: 99,
      tOut: Math.max(0, 0.28 - (t - shots[c].at)),
      anim: shots[c - 1].anim,
      emph,
      shadow: onPict(prev, c - 1)
    })
  const next = shots[c + 1]
  const zone = zoneOf(cur)
  const textBox = kineticText(ctx, shots[c].text, {
    zone,
    size: cur.size * S,
    align: cur.align,
    ink: onPict(cur, c) ? '#ffffff' : pal.ink,
    pal,
    tIn: t - shots[c].at - (c > 0 ? trans * 0.35 : inSec * 0.75),
    tOut: next ? next.at - t : 99,
    anim: shots[c].anim,
    emph,
    shadow: onPict(cur, c)
  })
  ctx.restore()
  const slotA = slotR ? slotR.a : 0
  setS5({ cam, main: mainPR, slot: slotPR, slotA, zone, textBox, pal, frame, land })
}

// ── 片头 ──────────────────────────────────────────────────────────────

const paintOpener: Eb3Painter = (work, ctx, box, item, v, tools) => {
  const { W, H, S, land } = frameOf(work)
  const t = timeOf(item)
  const dur = Math.max(0.8, item.duration ?? 3)
  const snap = tools.snapshot('eb3s5-opener', work)
  if (!snap) return
  const pal = palOf(wstr(v, 'palette', 'cream'), wstr(v, 'accent', ''))
  const face = faceRect(item, box, null)
  const variant = wstr(v, 'variant', 'burst')
  const title = wstr(v, 'title', '').replace(/\|/g, '/')
  const kicker = wstr(v, 'kicker', '').trim()
  const revealSec = clamp(wnum(v, 'revealSec', 0.7), 0.3, Math.max(0.3, dur * 0.6))
  const revealAt = dur - revealSec
  const q = eInOut((t - revealAt) / revealSec)
  const seed = Math.round(wnum(v, 'seed', 7))
  const cam = camOf(t, S, 0.6, 0, 0)
  const colors = [pal.accent, pal.accent2, pal.ink, pal.accent, pal.accent2]
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.clearRect(0, 0, W, H)
  const zone: Box = land ? { x: W * 0.08, y: H * 0.1, w: W * 0.84, h: H * 0.26 } : { x: W * 0.08, y: H * 0.13, w: W * 0.84, h: H * 0.22 }
  const kick = (y: number, k: number): void => {
    if (kicker) chip(ctx, kicker, W / 2, y, S * 0.04, pal.accent, onAcc(pal), clamp(eBack(k, 1.6), 0, 1.2))
  }
  if (variant === 'stripes') {
    // 先是整屏主画面；斜条从左扫过来盖住，砸下标题，再往右扫开
    ctx.drawImage(snap, 0, 0)
    const L = Math.hypot(W, H)
    const n = 5
    const coverK = (i: number): number => eInOut((t - i * 0.05) / 0.5)
    const leaveK = (i: number): number => eInOut((t - revealAt - i * 0.04) / Math.max(0.2, revealSec - 0.16))
    ctx.save()
    ctx.translate(W / 2, H / 2)
    ctx.rotate(-0.35)
    const bh = (L * 1.1) / n
    for (let i = 0; i < n; i += 1) {
      const a = -L + 2 * L * leaveK(i)
      const b = -L + 2 * L * coverK(i)
      if (b <= a) continue
      ctx.fillStyle = i === 2 ? pal.bg[0] : colors[i]
      ctx.fillRect(a, -L * 0.55 + i * bh, b - a, bh + 1)
    }
    ctx.restore()
    const tk = t - 0.45
    const alpha = 1 - clamp01((t - revealAt - revealSec * 0.25) / (revealSec * 0.45))
    if (alpha > 0.01) {
      ctx.save()
      ctx.globalAlpha *= alpha
      const z: Box = { x: W * 0.08, y: H * 0.36, w: W * 0.84, h: H * 0.22 }
      ctx.save()
      ctx.fillStyle = pal.panel
      ctx.globalAlpha *= clamp01(tk / 0.15)
      const bw = W * 0.9 * eOut(clamp01(tk / 0.3))
      ctx.fill(rrPath(W / 2 - bw / 2, z.y - S * 0.02, bw, z.h + S * 0.04, S * 0.03))
      ctx.restore()
      kineticText(ctx, title, { zone: z, size: S * 0.15, align: 'center', ink: pal.panelInk, pal, tIn: tk - 0.1, tOut: 99, anim: 'stamp', emph: 'color', shadow: false })
      kick(z.y - S * 0.08, (tk - 0.3) / 0.35)
      ctx.restore()
    }
    ctx.restore()
    return
  }
  applyCam(ctx, cam, W, H)
  drawBg(ctx, W, H, S, pal, wstr(v, 'bg', 'flow'), t)
  if (variant === 'type') {
    // 大字打出来，主画面卡片从下面露个头，最后升上来铺满
    const peek: FR = land ? fr(0.2, 0.62, 0.6, 0.6, 0.04, -0.02) : fr(0.1, 0.6, 0.8, 0.5, 0.05, -0.03)
    const rise = eOut(clamp01((t - 0.2) / 0.6))
    const start: FR = { ...peek, y: lerp(1.05, peek.y, rise) }
    const r = toPR(lerpFR(start, fr(0, 0, 1, 1, 0), q), W, H)
    const z: Box = land ? { x: W * 0.1, y: H * 0.16, w: W * 0.8, h: H * 0.3 } : { x: W * 0.08, y: H * 0.24, w: W * 0.84, h: H * 0.24 }
    ctx.save()
    ctx.globalAlpha *= 1 - q
    ctx.translate(0, -q * H * 0.2)
    kick(z.y - S * 0.07, (t - 0.1) / 0.35)
    kineticText(ctx, title, { zone: z, size: S * 0.16, align: 'center', ink: pal.ink, pal, tIn: t - 0.3, tOut: 99, anim: 'type', emph: 'block', shadow: false })
    ctx.restore()
    drawLayer(ctx, r, S, 'soft', pal, () => paintMain(ctx, snap, W, H, box, face, r))
    ctx.restore()
    return
  }
  // burst：小圆窗弹出来，几何图形绕着它转，标题弹出；最后圆窗长成整屏
  const r0 = S * (land ? 0.26 : 0.3)
  const grow = eBack(clamp01(t / 0.5), 1.3)
  const cx0 = W / 2
  const cy0 = land ? H * 0.6 : H * 0.58
  const R1 = Math.hypot(W, H) * 0.6
  const rad = lerp(r0 * grow, R1, q)
  const ccx = lerp(cx0, W / 2, q)
  const ccy = lerp(cy0, H / 2, q)
  for (let i = 0; i < 10; i += 1) {
    const k = clamp(eBack((t - 0.15 - i * 0.06) / 0.4, 1.8), 0, 1.2)
    if (k <= 0.001) continue
    const ang = rnd(seed, i) * TAU + t * (0.35 + rnd(seed, i + 20) * 0.4) * (i % 2 ? 1 : -1)
    const dist = r0 * (1.25 + rnd(seed, i + 40) * 0.55) * (1 + q * 1.4)
    const x = ccx + Math.cos(ang) * dist
    const y = ccy + Math.sin(ang) * dist * 0.92
    ctx.save()
    ctx.globalAlpha *= 1 - q
    shapeBit(ctx, Math.floor(rnd(seed, i + 60) * 5), x, y, S * (0.022 + rnd(seed, i + 80) * 0.03) * k, t * (i % 2 ? 1.2 : -0.9), colors[i % colors.length])
    ctx.restore()
  }
  // 圆窗外一圈强调色环
  ctx.save()
  ctx.strokeStyle = pal.accent
  ctx.lineWidth = S * 0.012
  ctx.globalAlpha *= (1 - q) * clamp01(t / 0.4)
  ctx.beginPath()
  ctx.arc(ccx, ccy, rad + S * 0.028, -Math.PI / 2, -Math.PI / 2 + TAU * eOut(clamp01((t - 0.2) / 0.8)))
  ctx.stroke()
  ctx.restore()
  const rr: PR = { x: ccx - rad, y: ccy - rad, w: rad * 2, h: rad * 2, rad, rot: 0, a: 1 }
  // 圆窗长大时取景从「圆里推近到脸」过渡到整屏原画（不然最后一下会放大到只剩脸）
  const img: PR = { x: lerp(rr.x, 0, q), y: lerp(rr.y, 0, q), w: lerp(rr.w, W, q), h: lerp(rr.h, H, q), rad: 0, rot: 0, a: 1 }
  drawLayer(ctx, rr, S, q > 0.9 ? 'none' : 'soft', pal, () => paintMain(ctx, snap, W, H, box, face, img))
  ctx.save()
  ctx.globalAlpha *= 1 - clamp01(q * 1.6)
  ctx.translate(0, -q * H * 0.15)
  kick(zone.y - S * 0.05, (t - 0.25) / 0.35)
  kineticText(ctx, title, { zone, size: S * 0.15, align: 'center', ink: pal.ink, pal, tIn: t - 0.35, tOut: 99, anim: 'pop', emph: 'color', shadow: false })
  ctx.restore()
  ctx.restore()
}

// ── 片尾 ──────────────────────────────────────────────────────────────

const paintEnding: Eb3Painter = (work, ctx, box, item, v, tools) => {
  const { W, H, S, land } = frameOf(work)
  const t = timeOf(item)
  const dur = Math.max(1, item.duration ?? 5)
  const snap = tools.snapshot('eb3s5-ending', work)
  if (!snap) return
  const pal = palOf(wstr(v, 'palette', 'cream'), wstr(v, 'accent', ''))
  const face = faceRect(item, box, null)
  const inSec = clamp(wnum(v, 'inSec', 0.7), 0.2, 2)
  const from = layoutOf(wstr(v, 'fromLayout', 'card'), land)
  const endR: FR = land ? fr(0.08, 0.2, 0.3, 0.533, 0.5) : fr(0.25, 0.08, 0.5, 0.28125, 0.5)
  const e = flowEase(t / inSec)
  const cam = camOf(t, S, 0.6, clamp01(t / inSec), 0.03)
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.clearRect(0, 0, W, H)
  applyCam(ctx, cam, W, H)
  drawBg(ctx, W, H, S, pal, wstr(v, 'bg', 'flow'), t)
  const mr = toPR(lerpFR(from.main, endR, e), W, H)
  // 圆窗外一圈转着的虚线环
  if (e > 0.6) {
    ctx.save()
    ctx.globalAlpha *= clamp01((e - 0.6) / 0.4)
    ctx.strokeStyle = pal.accent
    ctx.lineWidth = S * 0.008
    ctx.setLineDash([S * 0.02, S * 0.016])
    ctx.lineDashOffset = -t * S * 0.05
    ctx.beginPath()
    ctx.arc(mr.x + mr.w / 2, mr.y + mr.h / 2, Math.min(mr.w, mr.h) / 2 + S * 0.03, 0, TAU)
    ctx.stroke()
    ctx.restore()
  }
  drawLayer(ctx, mr, S, wstr(v, 'frame', 'soft'), pal, () => paintMain(ctx, snap, W, H, box, face, mr))
  const after = t - inSec * 0.6
  const tz: Box = land ? { x: W * 0.44, y: H * 0.16, w: W * 0.5, h: H * 0.22 } : { x: W * 0.08, y: H * 0.41, w: W * 0.84, h: H * 0.14 }
  kineticText(ctx, wstr(v, 'title', '下期**见**'), { zone: tz, size: S * (land ? 0.11 : 0.13), align: land ? 'left' : 'center', ink: pal.ink, pal, tIn: after, tOut: 99, anim: 'rise', emph: 'color', shadow: false })
  const items = pipes(wstr(v, 'items', '')).slice(0, 4)
  let y = tz.y + tz.h + S * 0.06
  const fs = S * 0.045
  items.forEach((s, i) => {
    const k = clamp(eBack((after - 0.5 - i * 0.18) / 0.35, 1.4), 0, 1.1)
    if (k <= 0.001) return
    const lx = land ? tz.x : W * 0.2
    ctx.save()
    ctx.globalAlpha *= clamp01(k * 2)
    ctx.translate((1 - clamp01(k)) * S * 0.08, 0)
    ctx.fillStyle = pal.accent
    ctx.beginPath()
    ctx.arc(lx + fs * 0.55, y, fs * 0.55, 0, TAU)
    ctx.fill()
    ctx.strokeStyle = onAcc(pal)
    ctx.lineWidth = Math.max(2, fs * 0.14)
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    check(ctx, lx + fs * 0.55, y, fs * 0.42, clamp01((after - 0.6 - i * 0.18) / 0.3))
    setFont(ctx, fs, { family: 'sans', weight: 800 })
    ctx.fillStyle = pal.ink
    ctx.textAlign = 'left'
    ctx.textBaseline = 'middle'
    ctx.fillText(s, lx + fs * 1.6, y + fs * 0.04, (land ? tz.w : W * 0.62) - fs * 1.6)
    ctx.restore()
    y += fs * 1.8
  })
  const cta = pipes(wstr(v, 'cta', '关注|点赞|收藏')).slice(0, 3)
  if (cta.length) {
    const clickAt0 = clamp(wnum(v, 'clickAt', 0), 0, 30)
    const clickAt = clickAt0 > 0.01 ? clickAt0 : Math.min(dur - 0.8, inSec + 1.5 + items.length * 0.18)
    const clicked = t >= clickAt
    const bs = S * 0.048
    const by = land ? Math.max(y + bs, H * 0.72) : Math.max(y + bs, H * 0.78)
    const labels = cta.map((s, i) => (i === 0 && clicked ? wstr(v, 'done', '已关注') : s))
    setFont(ctx, bs, { family: 'sans', weight: 900 })
    const ws = labels.map((s) => ctx.measureText(s).width + bs * 1.4)
    const gap = bs * 0.7
    const total = ws.reduce((a, b) => a + b, 0) + gap * (ws.length - 1)
    const cx0 = land ? tz.x + total / 2 : W / 2
    let x = cx0 - total / 2
    let first: [number, number] = [x, by]
    labels.forEach((s, i) => {
      const k = clamp(eBack((after - 0.9 - i * 0.12) / 0.35, 1.6), 0, 1.2)
      const bx = x + ws[i] / 2
      if (i === 0) first = [bx, by]
      const press = i === 0 && t >= clickAt && t < clickAt + 0.15 ? 0.9 : 1
      chip(ctx, s, bx, by, bs, i === 0 ? (clicked ? pal.sub : pal.accent) : pal.panel, i === 0 ? onAcc(pal) : pal.panelInk, k * press)
      x += ws[i] + gap
    })
    const mStart = clickAt - 0.7
    if (t > mStart && t < clickAt + 0.9) {
      const p = eInOut(clamp01((t - mStart) / 0.6))
      const leave = eInOut(clamp01((t - clickAt - 0.3) / 0.5))
      cursor(ctx, lerp(W * 0.92, first[0] + bs * 0.4, p) + leave * W * 0.2, lerp(H * 1.02, first[1] + bs * 0.2, p) + leave * H * 0.05, S * 0.055, t >= clickAt && t < clickAt + 0.15 ? 1 : 0)
    }
    if (clicked && t < clickAt + 0.8) {
      const p = (t - clickAt) / 0.8
      ctx.save()
      for (let i = 0; i < 8; i += 1) {
        const a = (i / 8) * TAU
        ctx.globalAlpha = 1 - p
        ctx.fillStyle = i % 2 ? pal.accent : pal.accent2
        sparkle(ctx, first[0] + Math.cos(a) * S * (0.07 + p * 0.08), first[1] + Math.sin(a) * S * (0.05 + p * 0.06), S * 0.014)
      }
      ctx.restore()
    }
  }
  ctx.restore()
}

// ── MG 演示（画在舞台的素材位里） ─────────────────────────────────────

type Mg = { ctx: Ctx; a: Box; S: number; t: number; tt: number; dur: number; pal: Pal; ink: string; v: MotionValues }

/** 套好镜头、裁进素材位（没舞台就自己垫一块面板），画面板标题，再画 MG 本体 */
function mgRun(work: HTMLCanvasElement, ctx: Ctx, item: Parameters<Eb3Painter>[3], v: MotionValues, body: (m: Mg) => void): void {
  const { W, H, S, land } = frameOf(work)
  const t = timeOf(item)
  const dur = Math.max(0.3, item.duration ?? 4)
  const f = s5Now()
  const pal = f?.pal ?? palOf(wstr(v, 'palette', 'cream'), wstr(v, 'accent', ''))
  const area = mgAreaOf(W, H, land)
  const delay = clamp(wnum(v, 'delay', 0.3), 0, 3)
  const outSec = clamp(wnum(v, 'outSec', 0.25), 0, 1.5)
  const fade = (outSec > 0.01 ? clamp01((dur - t) / outSec) : 1) * area.a
  if (fade <= 0.003) return
  const fullSlot = area.slot.w >= W * 0.98 && area.slot.h >= H * 0.98
  const ink = fullSlot ? pal.ink : pal.panelInk
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  applyCam(ctx, area.cam ?? CAM0, W, H)
  ctx.globalAlpha *= fade
  const run = (): void => {
    let a = area.inner
    const title = wstr(v, 'title', '').trim()
    const tt = t - delay
    if (title) {
      const k = eOut(clamp01(tt / 0.35))
      const fs = Math.min(S * 0.05, a.h * 0.13)
      setFont(ctx, fs, { family: 'sans', weight: 900 })
      ctx.save()
      ctx.globalAlpha *= k
      ctx.fillStyle = ink
      ctx.textAlign = 'left'
      ctx.textBaseline = 'middle'
      ctx.fillText(title, a.x, a.y + fs * 0.6 + (1 - k) * fs * 0.5, a.w)
      ctx.fillStyle = pal.accent
      ctx.fillRect(a.x, a.y + fs * 1.35, Math.min(a.w, fs * 2.2) * k, Math.max(3, fs * 0.14))
      ctx.restore()
      a = { x: a.x, y: a.y + fs * 2, w: a.w, h: a.h - fs * 2 }
    }
    body({ ctx, a, S, t, tt, dur, pal, ink, v })
  }
  if (area.own)
    drawLayer(ctx, area.slot, S, 'soft', pal, () => {
      ctx.fillStyle = pal.panel
      ctx.fillRect(area.slot.x, area.slot.y, area.slot.w, area.slot.h)
    })
  if (fullSlot) run()
  else inPR(ctx, area.slot, run)
  ctx.restore()
}

const alphaInk = (ink: string, a: number): string => {
  const m = ink.match(/^#([0-9a-f]{6})$/i)
  if (!m) return ink
  const n = parseInt(m[1], 16)
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`
}

function fitText(ctx: Ctx, text: string, size: number, maxW: number, weight = 800): number {
  setFont(ctx, size, { family: 'sans', weight })
  const w = ctx.measureText(text).width
  const s = w > maxW ? (size * maxW) / w : size
  setFont(ctx, s, { family: 'sans', weight })
  return s
}

const paintChart: Eb3Painter = (work, ctx, _box, item, v) =>
  mgRun(work, ctx, item, v, ({ a, S, tt, pal, ink }) => {
    const names = pipes(wstr(v, 'items', ''))
    const vals = pipes(wstr(v, 'values', '')).map((s) => parseFloat(s.replace(/[^\d.-]/g, '')))
    const n = clamp(Math.max(names.length, vals.length), 1, 6)
    const val = (i: number): number => (Number.isFinite(vals[i]) ? vals[i] : 0)
    const unit = wstr(v, 'unit', '')
    const maxV = Math.max(1e-6, ...Array.from({ length: n }, (_, i) => val(i)))
    const hi0 = Math.round(wnum(v, 'hi', 0))
    const hi = hi0 >= 1 && hi0 <= n ? hi0 - 1 : Array.from({ length: n }, (_, i) => i).reduce((b, i) => (val(i) > val(b) ? i : b), 0)
    const dec = Math.max(0, ...Array.from({ length: n }, (_, i) => (String(vals[i] ?? '').split('.')[1] ?? '').length))
    const kind = wstr(v, 'kind', 'bar')
    const dim = alphaInk(ink, 0.18)
    if (kind === 'ring') {
      const total = Array.from({ length: n }, (_, i) => Math.max(0, val(i))).reduce((x, y) => x + y, 0) || 1
      const wide = a.w > a.h * 1.2
      const r = Math.min(wide ? a.w * 0.24 : a.w * 0.36, a.h * (wide ? 0.44 : 0.3))
      const cx = wide ? a.x + a.w * 0.28 : a.x + a.w / 2
      const cy = wide ? a.y + a.h / 2 : a.y + r + a.h * 0.04
      const q = eInOut((tt - 0.05) / 1.1)
      // 高亮那项用强调色，其余轮着用第二色和深浅灰
      const others = [pal.accent2, alphaInk(ink, 0.5), alphaInk(ink, 0.28), alphaInk(pal.accent2, 0.5), alphaInk(ink, 0.15)]
      const cols = Array.from({ length: n }, (_, i) => (i === hi ? pal.accent : others[(i - (i > hi ? 1 : 0)) % others.length]))
      ctx.lineWidth = r * 0.34
      ctx.strokeStyle = dim
      ctx.beginPath()
      ctx.arc(cx, cy, r, 0, TAU)
      ctx.stroke()
      let acc0 = 0
      for (let i = 0; i < n; i += 1) {
        const frac = Math.max(0, val(i)) / total
        const a0 = acc0
        const a1 = Math.min(acc0 + frac, q)
        acc0 += frac
        if (a1 <= a0) continue
        ctx.strokeStyle = cols[i % cols.length]
        ctx.lineWidth = r * (i === hi ? 0.42 : 0.34)
        ctx.beginPath()
        ctx.arc(cx, cy, r, -Math.PI / 2 + a0 * TAU, -Math.PI / 2 + a1 * TAU)
        ctx.stroke()
      }
      const nv = fmtNum(val(hi) * eOut(clamp01((tt - 0.1) / 1.1)), dec) + unit
      fitText(ctx, nv, r * 0.5, r * 1.25, 900)
      ctx.fillStyle = ink
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText(nv, cx, cy - r * 0.14)
      fitText(ctx, names[hi] ?? '', r * 0.22, r * 1.1, 700)
      ctx.fillStyle = alphaInk(ink, 0.6)
      ctx.fillText(names[hi] ?? '', cx, cy + r * 0.36)
      // 图例
      const lx = wide ? a.x + a.w * 0.58 : a.x + a.w * 0.12
      let ly = wide ? a.y + a.h / 2 - ((n - 1) * a.h * 0.17) / 2 : cy + r * 1.5
      const fs = Math.min(S * 0.04, wide ? a.h * 0.12 : a.h * 0.08)
      for (let i = 0; i < n; i += 1) {
        const k = eOut(clamp01((tt - 0.3 - i * 0.12) / 0.35))
        ctx.save()
        ctx.globalAlpha *= k
        ctx.translate((1 - k) * S * 0.04, 0)
        ctx.fillStyle = cols[i % cols.length]
        ctx.fill(rrPath(lx, ly - fs * 0.45, fs * 0.9, fs * 0.9, fs * 0.25))
        setFont(ctx, fs, { family: 'sans', weight: i === hi ? 900 : 700 })
        ctx.fillStyle = ink
        ctx.textAlign = 'left'
        ctx.fillText(`${names[i] ?? ''}  ${fmtNum(val(i), dec)}${unit}`, lx + fs * 1.3, ly + fs * 0.04, (wide ? a.x + a.w - lx : a.w * 0.8) - fs * 1.4)
        ctx.restore()
        ly += wide ? a.h * 0.17 : fs * 1.7
      }
      return
    }
    if (kind === 'line') {
      const pad = a.w * 0.06
      const top = a.y + a.h * 0.14
      const bot = a.y + a.h * 0.8
      const xs = Array.from({ length: n }, (_, i) => a.x + pad + ((a.w - pad * 2) * i) / Math.max(1, n - 1))
      const ys = Array.from({ length: n }, (_, i) => lerp(bot, top, val(i) / maxV))
      const q = eInOut((tt - 0.05) / 1.2) * (n - 1)
      ctx.strokeStyle = dim
      ctx.lineWidth = Math.max(1, S * 0.002)
      ctx.beginPath()
      ctx.moveTo(a.x, bot)
      ctx.lineTo(a.x + a.w, bot)
      ctx.stroke()
      const pts: Array<[number, number]> = []
      for (let i = 0; i < n; i += 1) {
        if (i <= q) pts.push([xs[i], ys[i]])
        else if (i - 1 < q) {
          const u = q - (i - 1)
          pts.push([lerp(xs[i - 1], xs[i], u), lerp(ys[i - 1], ys[i], u)])
        }
      }
      if (pts.length > 1) {
        const g = ctx.createLinearGradient(0, top, 0, bot)
        g.addColorStop(0, alphaInk(pal.accent, 0.35))
        g.addColorStop(1, alphaInk(pal.accent, 0))
        ctx.fillStyle = g
        ctx.beginPath()
        ctx.moveTo(pts[0][0], bot)
        for (const [x, y] of pts) ctx.lineTo(x, y)
        ctx.lineTo(pts[pts.length - 1][0], bot)
        ctx.closePath()
        ctx.fill()
        ctx.strokeStyle = pal.accent
        ctx.lineWidth = Math.max(3, S * 0.01)
        ctx.lineJoin = 'round'
        ctx.lineCap = 'round'
        ctx.beginPath()
        pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)))
        ctx.stroke()
      }
      const fs = Math.min(S * 0.044, a.h * 0.1)
      for (let i = 0; i < n; i += 1) {
        const k = clamp(eBack((q - i + 0.2) / 0.5, 2), 0, 1.2)
        ctx.save()
        setFont(ctx, fs, { family: 'sans', weight: 700 })
        ctx.fillStyle = alphaInk(ink, 0.65)
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.globalAlpha *= clamp01((tt - i * 0.08) / 0.3)
        ctx.fillText(names[i] ?? '', xs[i], bot + fs * 1.2, (a.w / n) * 0.95)
        ctx.restore()
        if (k <= 0.001) continue
        ctx.save()
        ctx.translate(xs[i], ys[i])
        ctx.scale(k, k)
        ctx.fillStyle = i === hi ? pal.accent : pal.panel
        ctx.strokeStyle = pal.accent
        ctx.lineWidth = Math.max(2, S * 0.006)
        ctx.beginPath()
        ctx.arc(0, 0, S * (i === hi ? 0.016 : 0.011), 0, TAU)
        ctx.fill()
        ctx.stroke()
        ctx.restore()
        if (i === hi && k > 0.5) chip(ctx, `${fmtNum(val(i), dec)}${unit}`, clamp(xs[i], a.x + S * 0.08, a.x + a.w - S * 0.08), ys[i] - S * 0.06, S * 0.036, pal.accent, onAcc(pal), clamp01((k - 0.5) * 2))
      }
      return
    }
    const horiz = kind === 'hbar'
    const labelSpace = horiz ? a.w * 0.26 : a.h * 0.16
    const plot: Box = horiz ? { x: a.x + labelSpace, y: a.y, w: a.w - labelSpace - a.w * 0.14, h: a.h } : { x: a.x, y: a.y + a.h * 0.14, w: a.w, h: a.h * 0.86 - labelSpace }
    const fs = Math.min(S * 0.05, (horiz ? plot.h / n : plot.w / n) * 0.34)
    ctx.strokeStyle = alphaInk(ink, 0.25)
    ctx.lineWidth = Math.max(1.5, S * 0.003)
    ctx.beginPath()
    if (horiz) {
      ctx.moveTo(plot.x, plot.y)
      ctx.lineTo(plot.x, plot.y + plot.h)
    } else {
      ctx.moveTo(plot.x, plot.y + plot.h)
      ctx.lineTo(plot.x + plot.w, plot.y + plot.h)
    }
    ctx.stroke()
    for (let i = 0; i < n; i += 1) {
      const k = clamp(eBack((tt - 0.05 - i * 0.12) / 0.6, 1.1), 0, 1.05)
      const frac = (val(i) / maxV) * 0.88 * k
      const on = i === hi
      ctx.fillStyle = on ? pal.accent : alphaInk(ink, 0.2)
      setFont(ctx, fs, { family: 'sans', weight: 700 })
      ctx.textBaseline = 'middle'
      const shown = `${fmtNum(val(i) * clamp01(k), dec)}${unit}`
      if (horiz) {
        const bh = (plot.h / n) * 0.56
        const y = plot.y + (plot.h * (i + 0.5)) / n
        const w = plot.w * frac
        ctx.fill(rrPath(plot.x, y - bh / 2, Math.max(1, w), bh, Math.min(bh / 2, w / 2)))
        ctx.fillStyle = ink
        ctx.textAlign = 'right'
        ctx.fillText(names[i] ?? '', plot.x - fs * 0.5, y, labelSpace - fs * 0.6)
        setFont(ctx, fs * (on ? 1.25 : 1), { family: 'sans', weight: 900 })
        ctx.fillStyle = on ? pal.accent : alphaInk(ink, 0.7)
        ctx.textAlign = 'left'
        if (k > 0.05) ctx.fillText(shown, plot.x + w + fs * 0.4, y)
      } else {
        const bw = (plot.w / n) * 0.56
        const x = plot.x + (plot.w * (i + 0.5)) / n
        const h = plot.h * frac
        const by = plot.y + plot.h
        ctx.fill(rrPath(x - bw / 2, by - h, bw, Math.max(1, h), Math.min(bw * 0.18, h / 2)))
        ctx.fillStyle = ink
        ctx.textAlign = 'center'
        ctx.fillText(names[i] ?? '', x, by + labelSpace * 0.5, (plot.w / n) * 0.95)
        setFont(ctx, fs * (on ? 1.3 : 1), { family: 'sans', weight: 900 })
        ctx.fillStyle = on ? pal.accent : alphaInk(ink, 0.7)
        if (k > 0.05) ctx.fillText(shown, x, by - h - fs * 0.9, (plot.w / n) * 1.1)
      }
    }
  })

const paintCount: Eb3Painter = (work, ctx, _box, item, v) =>
  mgRun(work, ctx, item, v, ({ a, S, tt, pal, ink }) => {
    const parts = numParts(wstr(v, 'value', '93%')) ?? { pre: '', n: 0, dec: 0, post: wstr(v, 'value', '') }
    const from = parseFloat(wstr(v, 'from', '0')) || 0
    const roll = clamp(wnum(v, 'rollSec', 1.1), 0.3, 3)
    const q = eOut(clamp01(tt / roll))
    const n = lerp(from, parts.n, q)
    const text = `${parts.pre}${fmtNum(n, parts.dec)}${parts.post}`
    const max0 = wnum(v, 'max', 0)
    const max = max0 > 0 ? max0 : parts.post.includes('%') ? 100 : Math.abs(parts.n) || 1
    const frac = clamp01(n / max)
    const look = wstr(v, 'look', 'ring')
    const label = wstr(v, 'label', '').trim()
    const lk = eOut(clamp01((tt - roll * 0.6) / 0.4))
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    if (look === 'ring') {
      const wide = a.w > a.h * 1.25
      const r = Math.min(wide ? a.w * 0.22 : a.w * 0.34, a.h * (wide ? 0.42 : label ? 0.34 : 0.42))
      const cx = wide && label ? a.x + a.w * 0.3 : a.x + a.w / 2
      const cy = wide || !label ? a.y + a.h / 2 : a.y + r + a.h * 0.03
      ctx.lineCap = 'round'
      ctx.strokeStyle = alphaInk(ink, 0.12)
      ctx.lineWidth = r * 0.18
      ctx.beginPath()
      ctx.arc(cx, cy, r, 0, TAU)
      ctx.stroke()
      ctx.strokeStyle = pal.accent
      ctx.beginPath()
      ctx.arc(cx, cy, r, -Math.PI / 2, -Math.PI / 2 + TAU * frac * clamp01(tt / 0.1))
      ctx.stroke()
      fitText(ctx, text, r * 0.66, r * 1.45, 900)
      ctx.fillStyle = ink
      ctx.fillText(text, cx, cy + r * 0.03)
      if (label) {
        ctx.save()
        ctx.globalAlpha *= lk
        if (wide) {
          ctx.textAlign = 'left'
          // 说明放在圆环右边；一行放不下就折成两行，字不缩到看不清
          const lx = a.x + a.w * 0.58
          const avail = a.x + a.w - lx
          const want = Math.min(S * 0.062, a.h * 0.16)
          setFont(ctx, want, { family: 'sans', weight: 900 })
          const chars = Array.from(label)
          const lines = ctx.measureText(label).width > avail * 1.02 && chars.length > 3 ? [chars.slice(0, Math.ceil(chars.length / 2)).join(''), chars.slice(Math.ceil(chars.length / 2)).join('')] : [label]
          const fs = Math.min(...lines.map((l) => fitText(ctx, l, want, avail, 900)))
          setFont(ctx, fs, { family: 'sans', weight: 900 })
          lines.forEach((l, i) => ctx.fillText(l, lx + (1 - lk) * S * 0.04, cy + (i - (lines.length - 1) / 2) * fs * 1.3))
        } else {
          fitText(ctx, label, Math.min(S * 0.05, a.h * 0.12), a.w * 0.95, 800)
          ctx.fillText(label, a.x + a.w / 2, Math.min(a.y + a.h - S * 0.03, cy + r * 1.35) + (1 - lk) * S * 0.03)
        }
        ctx.restore()
      }
      return
    }
    const cy = a.y + a.h * (label ? 0.4 : 0.5)
    const size = fitText(ctx, text, Math.min(a.h * 0.5, S * 0.3), a.w * 0.9, 900)
    // 落地一下放大
    const land = tt >= roll ? eBack(clamp01((tt - roll) / 0.25), 3) : 1
    ctx.save()
    ctx.translate(a.x + a.w / 2, cy)
    const s = tt >= roll ? 1 + (1 - clamp01((tt - roll) / 0.25)) * 0.08 * land : 1
    ctx.scale(s, s)
    ctx.fillStyle = 'rgba(0,0,0,0.12)'
    ctx.fillText(text, size * 0.04, size * 0.06)
    ctx.fillStyle = pal.accent
    ctx.fillText(text, 0, 0)
    ctx.restore()
    if (look === 'plain' && tt >= roll && tt < roll + 0.6) {
      const p = (tt - roll) / 0.6
      ctx.save()
      ctx.strokeStyle = pal.accent2
      ctx.lineCap = 'round'
      ctx.lineWidth = Math.max(3, S * 0.008)
      ctx.globalAlpha *= 1 - p
      const tw = ctx.measureText(text).width
      for (let i = 0; i < 12; i += 1) {
        const ang = (i / 12) * TAU
        const rx = tw * 0.55 + S * 0.03
        const ry = size * 0.6 + S * 0.03
        const r0 = 1 + p * 0.25
        const r1 = 1.15 + p * 0.35
        ctx.beginPath()
        ctx.moveTo(a.x + a.w / 2 + Math.cos(ang) * rx * r0, cy + Math.sin(ang) * ry * r0)
        ctx.lineTo(a.x + a.w / 2 + Math.cos(ang) * rx * r1, cy + Math.sin(ang) * ry * r1)
        ctx.stroke()
      }
      ctx.restore()
    }
    if (look === 'bar') {
      const bw = a.w * 0.8
      const bh = Math.max(6, a.h * 0.07)
      const bx = a.x + (a.w - bw) / 2
      const byy = cy + size * 0.62
      ctx.fillStyle = alphaInk(ink, 0.12)
      ctx.fill(rrPath(bx, byy, bw, bh, bh / 2))
      ctx.fillStyle = pal.accent
      ctx.fill(rrPath(bx, byy, Math.max(bh, bw * frac), bh, bh / 2))
    }
    if (label) {
      ctx.save()
      ctx.globalAlpha *= lk
      fitText(ctx, label, Math.min(S * 0.05, a.h * 0.12), a.w * 0.95, 800)
      ctx.fillStyle = ink
      ctx.fillText(label, a.x + a.w / 2, a.y + a.h * 0.88 + (1 - lk) * S * 0.03)
      ctx.restore()
    }
  })

const paintSteps: Eb3Painter = (work, ctx, _box, item, v) =>
  mgRun(work, ctx, item, v, ({ a, S, t, tt, dur, pal, ink }) => {
    const items = pipes(wstr(v, 'items', '')).slice(0, 5)
    const n = Math.max(1, items.length)
    const delay = clamp(wnum(v, 'delay', 0.3), 0, 3)
    const cues = cuesFrom(v, n, dur).map((c) => Math.max(c, delay))
    const cur = t >= cues[0] ? curOf(cues, t) : -1
    const vert = a.h > a.w * 0.9
    const r = vert ? Math.min((a.h / n) * 0.3, a.w * 0.11) : Math.min((a.w / n) * 0.3, a.h * 0.22)
    const pos = (i: number): [number, number] =>
      vert ? [a.x + r * 1.4, a.y + (a.h * (i + 0.5)) / n] : [a.x + (a.w * (i + 0.5)) / n, a.y + a.h * 0.4]
    const appear = eOut(clamp01(tt / 0.35))
    // 底线 + 已经走到的进度线
    const [x0, y0] = pos(0)
    const [x1, y1] = pos(n - 1)
    ctx.lineCap = 'round'
    ctx.strokeStyle = alphaInk(ink, 0.14)
    ctx.lineWidth = Math.max(3, r * 0.16)
    ctx.beginPath()
    ctx.moveTo(x0, y0)
    ctx.lineTo(lerp(x0, x1, appear), lerp(y0, y1, appear))
    ctx.stroke()
    if (cur >= 0) {
      const since = t - cues[cur]
      const prog = cur - 1 + eInOut(clamp01(since / 0.35))
      const u = clamp01(Math.max(0, prog) / Math.max(1, n - 1))
      ctx.strokeStyle = pal.accent
      ctx.beginPath()
      ctx.moveTo(x0, y0)
      ctx.lineTo(lerp(x0, x1, u), lerp(y0, y1, u))
      ctx.stroke()
    }
    items.forEach((label, i) => {
      const [x, y] = pos(i)
      const k = clamp(eBack((tt - i * 0.1) / 0.4, 1.6), 0, 1.15)
      if (k <= 0.001) return
      const reached = i <= cur
      const active = i === cur
      const since = active ? t - cues[i] : 9
      const pulse = active ? 1 + 0.12 * Math.sin(Math.PI * clamp01(since / 0.35)) : 1
      ctx.save()
      ctx.translate(x, y)
      ctx.scale(k * pulse, k * pulse)
      if (active) {
        ctx.fillStyle = alphaInk(pal.accent, 0.22)
        ctx.beginPath()
        ctx.arc(0, 0, r * (1.35 + 0.1 * Math.sin(t * 5)), 0, TAU)
        ctx.fill()
      }
      ctx.fillStyle = reached ? pal.accent : pal.panel
      ctx.strokeStyle = reached ? pal.accent : alphaInk(ink, 0.3)
      ctx.lineWidth = Math.max(2, r * 0.1)
      ctx.beginPath()
      ctx.arc(0, 0, r, 0, TAU)
      ctx.fill()
      ctx.stroke()
      setFont(ctx, r * 0.95, { family: 'sans', weight: 900 })
      ctx.fillStyle = reached ? onAcc(pal) : alphaInk(ink, 0.45)
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText(String(i + 1), 0, r * 0.05)
      ctx.restore()
      ctx.save()
      ctx.globalAlpha *= clamp01(k) * (reached || cur < 0 ? 1 : 0.5)
      ctx.fillStyle = ink
      ctx.textBaseline = 'middle'
      if (vert) {
        fitText(ctx, label, Math.min(r * 1.1, S * 0.06), a.x + a.w - (x + r * 1.6), active ? 900 : 800)
        ctx.textAlign = 'left'
        ctx.fillText(label, x + r * 1.6, y)
      } else {
        fitText(ctx, label, Math.min(r * 0.75, S * 0.06), (a.w / n) * 0.94, active ? 900 : 800)
        ctx.textAlign = 'center'
        ctx.fillText(label, x, y + r * 1.75)
      }
      ctx.restore()
    })
  })

const paintVersus: Eb3Painter = (work, ctx, _box, item, v) =>
  mgRun(work, ctx, item, v, ({ a, S, t, tt, dur, pal, ink }) => {
    const gap = a.w * 0.1
    const cw = (a.w - gap) / 2
    const win = wstr(v, 'win', 'none')
    const at0 = parseFloat(wstr(v, 'times', '').split(',')[0])
    const verdictAt = Number.isFinite(at0) ? at0 : dur * 0.55
    const vk = win === 'none' ? 0 : eBack(clamp01((t - verdictAt) / 0.4), 1.6)
    const side = (s: number): void => {
      const isL = s < 0
      const k = clamp(eBack((tt - (isL ? 0 : 0.08)) / 0.5, 1.2), 0, 1.05)
      if (k <= 0.001) return
      const x = isL ? a.x : a.x + cw + gap
      const winner = (win === 'left' && isL) || (win === 'right' && !isL)
      const loser = win !== 'none' && !winner
      const col = isL ? pal.accent2 : pal.accent
      ctx.save()
      ctx.globalAlpha *= clamp01(k * 2) * (loser ? 1 - 0.5 * clamp01(vk) : 1)
      ctx.translate((1 - clamp01(k)) * s * a.w * 0.5, 0)
      const sc = winner ? 1 + 0.04 * clamp01(vk) : 1
      ctx.translate(x + cw / 2, a.y + a.h / 2)
      ctx.scale(sc, sc)
      ctx.translate(-(x + cw / 2), -(a.y + a.h / 2))
      const rad = Math.min(cw, a.h) * 0.08
      ctx.fillStyle = alphaInk(ink, 0.06)
      ctx.fill(rrPath(x, a.y, cw, a.h, rad))
      const hh = Math.min(a.h * 0.26, S * 0.11)
      ctx.save()
      ctx.clip(rrPath(x, a.y, cw, a.h, rad))
      ctx.fillStyle = col
      ctx.fillRect(x, a.y, cw, hh)
      ctx.restore()
      const title = wstr(v, isL ? 'left' : 'right', '')
      fitText(ctx, title, hh * 0.52, cw * 0.86, 900)
      ctx.fillStyle = isL ? '#ffffff' : onAcc(pal)
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText(title, x + cw / 2, a.y + hh / 2 + hh * 0.03)
      const rows = pipes(wstr(v, isL ? 'leftItems' : 'rightItems', '')).slice(0, 4)
      const fs = Math.min(S * 0.052, ((a.h - hh) / Math.max(1, rows.length)) * 0.4)
      rows.forEach((row, i) => {
        const rk = eOut(clamp01((tt - 0.4 - i * 0.12) / 0.3))
        const ry = a.y + hh + ((a.h - hh) * (i + 0.5)) / Math.max(1, rows.length)
        ctx.save()
        ctx.globalAlpha *= rk
        ctx.fillStyle = col
        ctx.beginPath()
        ctx.arc(x + cw * 0.14, ry, fs * 0.22, 0, TAU)
        ctx.fill()
        fitText(ctx, row, fs, cw * 0.7, 800)
        ctx.fillStyle = ink
        ctx.textAlign = 'left'
        ctx.fillText(row, x + cw * 0.14 + fs * 0.6 + (1 - rk) * fs, ry + fs * 0.04)
        ctx.restore()
      })
      if (winner && vk > 0.01) {
        ctx.strokeStyle = pal.accent
        ctx.lineWidth = Math.max(3, S * 0.008)
        ctx.stroke(rrPath(x, a.y, cw, a.h, rad))
        const br = Math.min(S * 0.045, hh * 0.5)
        ctx.save()
        ctx.translate(x + cw - br * 0.4, a.y - br * 0.2)
        ctx.scale(clamp(vk, 0, 1.2), clamp(vk, 0, 1.2))
        ctx.fillStyle = pal.accent
        ctx.beginPath()
        ctx.arc(0, 0, br, 0, TAU)
        ctx.fill()
        ctx.strokeStyle = onAcc(pal)
        ctx.lineWidth = Math.max(2, br * 0.22)
        ctx.lineCap = 'round'
        ctx.lineJoin = 'round'
        check(ctx, 0, 0, br * 0.62, clamp01((t - verdictAt - 0.1) / 0.3))
        ctx.restore()
      }
      ctx.restore()
    }
    side(-1)
    side(1)
    // VS
    const vsk = clamp(eBack((tt - 0.3) / 0.35, 2.2), 0, 1.3)
    if (vsk > 0.001) {
      const r = Math.min(gap * 0.75, a.h * 0.14, S * 0.06)
      ctx.save()
      ctx.translate(a.x + a.w / 2, a.y + a.h / 2)
      ctx.rotate(Math.sin(t * 3) * 0.08)
      ctx.scale(vsk, vsk)
      ctx.fillStyle = ink
      ctx.beginPath()
      ctx.arc(0, 0, r, 0, TAU)
      ctx.fill()
      setFont(ctx, r * 0.85, { family: 'sans', weight: 900 })
      ctx.fillStyle = pal.panel === ink ? pal.accent : pal.panel
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText('VS', 0, r * 0.05)
      ctx.restore()
    }
  })

const paintList: Eb3Painter = (work, ctx, _box, item, v) =>
  mgRun(work, ctx, item, v, ({ a, S, t, dur, pal, ink }) => {
    const items = pipes(wstr(v, 'items', '')).slice(0, 5)
    const n = Math.max(1, items.length)
    const delay = clamp(wnum(v, 'delay', 0.3), 0, 3)
    const cues = cuesFrom(v, n, dur).map((c) => Math.max(c, delay))
    const cur = t >= cues[0] ? curOf(cues, t) : -1
    const icon = wstr(v, 'icon', 'number')
    const rowH = Math.min(a.h / n, S * 0.13)
    const rh = rowH * 0.8
    const top = a.y + (a.h - rowH * n) / 2
    items.forEach((label, i) => {
      const k = clamp(eBack((t - cues[i]) / 0.4, 1.3), 0, 1.05)
      if (k <= 0.001) return
      const y = top + rowH * i + (rowH - rh) / 2
      const active = i === cur
      ctx.save()
      ctx.globalAlpha *= clamp01(k * 2) * (active ? 1 : 0.85)
      ctx.translate((1 - clamp01(k)) * a.w * 0.4, 0)
      ctx.fillStyle = active ? pal.accent : alphaInk(ink, 0.07)
      ctx.fill(rrPath(a.x, y, a.w, rh, rh * 0.3))
      const ix = a.x + rh * 0.55
      const iy = y + rh / 2
      const tint = active ? onAcc(pal) : pal.accent
      if (icon === 'check') {
        ctx.strokeStyle = tint
        ctx.lineWidth = Math.max(3, rh * 0.09)
        ctx.lineCap = 'round'
        ctx.lineJoin = 'round'
        check(ctx, ix, iy, rh * 0.3, clamp01((t - cues[i] - 0.1) / 0.3))
      } else if (icon === 'dot') {
        ctx.fillStyle = tint
        ctx.beginPath()
        ctx.arc(ix, iy, rh * 0.12, 0, TAU)
        ctx.fill()
      } else {
        setFont(ctx, rh * 0.5, { family: 'sans', weight: 900 })
        ctx.fillStyle = tint
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.fillText(String(i + 1).padStart(2, '0'), ix, iy + rh * 0.03)
      }
      fitText(ctx, label, rh * 0.52, a.w - rh * 1.4, active ? 900 : 800)
      ctx.fillStyle = active ? onAcc(pal) : ink
      ctx.textAlign = 'left'
      ctx.textBaseline = 'middle'
      ctx.fillText(label, a.x + rh * 1.15, iy + rh * 0.03)
      ctx.restore()
    })
  })

// ── 图形转场 ──────────────────────────────────────────────────────────

const paintWipe: Eb3Painter = (work, ctx, _box, item, v) => {
  const { W, H } = frameOf(work)
  const t = timeOf(item)
  const dur = Math.max(0.2, item.duration ?? 0.7)
  const p = clamp01(t / dur)
  const pal = s5Now()?.pal ?? palOf(wstr(v, 'palette', 'cream'), wstr(v, 'accent', ''))
  const variant = wstr(v, 'variant', 'circle')
  const L = Math.hypot(W, H)
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  if (variant === 'circle') {
    const cx = clamp01(wnum(v, 'x', 0.5)) * W
    const cy = clamp01(wnum(v, 'y', 0.42)) * H
    const R = Math.max(Math.hypot(cx, cy), Math.hypot(W - cx, cy), Math.hypot(cx, H - cy), Math.hypot(W - cx, H - cy)) * 1.02
    const layer = (col: string, g0: number, h0: number, span: number): void => {
      const g = eInOut((p - g0) / span) * R
      const h = eInOut((p - h0) / span) * R
      if (g <= h + 0.5) return
      ctx.fillStyle = col
      ctx.beginPath()
      ctx.arc(cx, cy, g, 0, TAU)
      if (h > 0.5) ctx.arc(cx, cy, h, 0, TAU, true)
      ctx.fill('evenodd')
    }
    layer(pal.accent, 0, 0.56, 0.44)
    layer(pal.accent2, 0.08, 0.5, 0.42)
  } else if (variant === 'blocks') {
    const cols = W > H ? 10 : 6
    const cell = W / cols
    const rows = Math.ceil(H / cell)
    for (let r = 0; r < rows; r += 1)
      for (let c = 0; c < cols; c += 1) {
        const d = ((c + r) / (cols + rows)) * 0.28
        const g = eInOut((p - d) / 0.24)
        const h = eInOut((p - 0.48 - d) / 0.24)
        const s = g - h
        if (s <= 0.005) continue
        const sz = cell * 1.04 * s
        ctx.fillStyle = (c + r) % 3 === 0 ? pal.accent2 : pal.accent
        ctx.fill(rrPath(c * cell + (cell - sz) / 2, r * cell + (cell - sz) / 2, sz, sz, sz * 0.22 * (1 - s * 0.8)))
      }
  } else {
    const dir = wstr(v, 'dir', 'right')
    ctx.translate(W / 2, H / 2)
    if (dir === 'left') ctx.scale(-1, 1)
    else if (dir === 'up') ctx.rotate(-Math.PI / 2)
    else if (dir === 'down') ctx.rotate(Math.PI / 2)
    ctx.rotate(variant === 'slash' ? 0.42 : -0.35)
    if (variant === 'slash') {
      const band = (col: string, lag: number): void => {
        const a = -L + 2 * L * eInOut((p - lag) / 0.55)
        const b = -L + 2 * L * eInOut((p - 0.45 - lag) / 0.55)
        if (a <= b) return
        ctx.fillStyle = col
        ctx.fillRect(b, -L, a - b, L * 2)
      }
      band(pal.accent, 0)
      band(pal.accent2, 0.07)
    } else {
      const n = 7
      const bh = (L * 1.1) / n
      for (let i = 0; i < n; i += 1) {
        const g = eInOut((p - i * 0.03) / 0.42)
        const h = eInOut((p - 0.52 - i * 0.03) / 0.42)
        const a = -L + 2 * L * h
        const b = -L + 2 * L * g
        if (b <= a) continue
        ctx.fillStyle = i % 2 ? pal.accent2 : pal.accent
        ctx.fillRect(a, -L * 0.55 + i * bh, b - a, bh + 1)
      }
    }
  }
  ctx.restore()
}

// ── 动效装饰 ──────────────────────────────────────────────────────────

const paintDeco: Eb3Painter = (work, ctx, _box, item, v) => {
  const { W, H, S } = frameOf(work)
  const t = timeOf(item)
  const dur = Math.max(0.3, item.duration ?? 2)
  const f = s5Now()
  const pal = f?.pal ?? palOf(wstr(v, 'palette', 'cream'), wstr(v, 'accent', ''))
  const colorKey = wstr(v, 'color', 'accent')
  const col = colorKey === 'accent2' ? pal.accent2 : colorKey === 'ink' ? pal.ink : pal.accent
  const delay = clamp(wnum(v, 'delay', 0.25), 0, 3)
  const tt = t - delay
  if (tt < 0) return
  const fade = clamp01((dur - t) / 0.2)
  if (fade <= 0.003) return
  const variant = wstr(v, 'variant', 'burst')
  const seed = Math.round(wnum(v, 'seed', 3))
  const target = wstr(v, 'target', 'text')
  const fromPR = (r: PR): Box => ({ x: r.x, y: r.y, w: r.w, h: r.h })
  const tb: Box =
    target === 'main' && f
      ? fromPR(f.main)
      : target === 'slot' && f?.slot
        ? fromPR(f.slot)
        : f
          ? (f.textBox ?? f.zone)
          : { x: W * 0.15, y: H * 0.42, w: W * 0.7, h: H * 0.12 }
  const cx = tb.x + tb.w / 2
  const cy = tb.y + tb.h / 2
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  applyCam(ctx, f?.cam ?? CAM0, W, H)
  ctx.globalAlpha *= fade
  ctx.strokeStyle = col
  ctx.fillStyle = col
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  const lw = Math.max(3, S * 0.009)
  ctx.lineWidth = lw
  const q = eOut(clamp01(tt / 0.45))
  if (variant === 'underline') {
    const y = tb.y + tb.h + S * 0.018
    wobbly(ctx, [[tb.x - S * 0.01, y], [tb.x + tb.w * 0.5, y + S * 0.008], [tb.x + tb.w + S * 0.01, y - S * 0.004]], seed, S * 0.006, q)
  } else if (variant === 'circle') {
    ctx.lineWidth = Math.max(3, S * 0.007)
    scribbleCircle(ctx, cx, cy, tb.w / 2 + S * 0.05, tb.h / 2 + S * 0.04, seed, q)
  } else if (variant === 'arrow') {
    const m = f?.main
    const tx = m ? m.x + m.w / 2 : W / 2
    const ty = m ? m.y + m.h / 2 : H * 0.3
    const ang = Math.atan2(ty - cy, tx - cx)
    const sx = cx + Math.cos(ang) * (tb.w / 2 + S * 0.02)
    const sy = cy + Math.sin(ang) * (tb.h / 2 + S * 0.03)
    // 箭头停在主画面边上，不扎进脸里
    const stop = m ? Math.min(m.w, m.h) / 2 + S * 0.025 : S * 0.1
    const ex = tx - Math.cos(ang) * stop
    const ey = ty - Math.sin(ang) * stop
    arrow(ctx, sx, sy, ex, ey, 0.25, S * 0.03, q)
  } else if (variant === 'sparkle') {
    const spots: Array<[number, number]> = [
      [tb.x - S * 0.03, tb.y - S * 0.02],
      [tb.x + tb.w + S * 0.03, tb.y],
      [tb.x + tb.w * 0.2, tb.y + tb.h + S * 0.03],
      [tb.x + tb.w + S * 0.02, tb.y + tb.h + S * 0.02],
      [tb.x + tb.w * 0.6, tb.y - S * 0.04]
    ]
    spots.forEach(([x, y], i) => {
      const k = clamp(eBack((tt - i * 0.08) / 0.3, 2), 0, 1.3)
      const tw = 0.75 + 0.25 * Math.sin(t * 6 + i * 1.7)
      if (k <= 0.001) return
      ctx.fillStyle = i % 2 ? pal.accent2 : col
      sparkle(ctx, x, y, S * (0.016 + rnd(seed, i) * 0.014) * k * tw)
    })
  } else if (variant === 'confetti') {
    for (let i = 0; i < 46; i += 1) {
      const x0 = rnd(seed, i) * W
      const sp = 0.45 + rnd(seed, i + 50) * 0.5
      const y = -S * 0.05 + (tt * sp + rnd(seed, i + 100) * 0.3) * H
      if (y > H + S * 0.05) continue
      const x = x0 + Math.sin(tt * 3 + i) * S * 0.03
      ctx.save()
      ctx.translate(x, y)
      ctx.rotate(tt * (2 + rnd(seed, i + 150) * 4) + i)
      ctx.scale(1, Math.abs(Math.cos(tt * 5 + i)) + 0.2)
      ctx.fillStyle = [pal.accent, pal.accent2, pal.ink, '#ffd84d'][i % 4]
      ctx.fillRect(-S * 0.009, -S * 0.005, S * 0.018, S * 0.01)
      ctx.restore()
    }
  } else {
    // burst：一圈放射短线从字边上往外弹出去
    const p = clamp01(tt / 0.55)
    if (p < 1) {
      const rx = tb.w / 2 + S * 0.04
      const ry = tb.h / 2 + S * 0.035
      for (let i = 0; i < 14; i += 1) {
        const ang = (i / 14) * TAU + rnd(seed, i) * 0.2
        const r0 = 1 + eOut(p) * 0.3
        const r1 = r0 + 0.25 * (1 - p) + 0.05
        ctx.lineWidth = lw * (1 - p * 0.6)
        ctx.beginPath()
        ctx.moveTo(cx + Math.cos(ang) * rx * r0, cy + Math.sin(ang) * ry * r0)
        ctx.lineTo(cx + Math.cos(ang) * rx * r1, cy + Math.sin(ang) * ry * r1)
        ctx.stroke()
      }
    }
  }
  ctx.restore()
}

// ── 工作入口 / 缩略图 ─────────────────────────────────────────────────

export const EB3S5_PAINTERS: Record<string, Eb3Painter> = {
  'fx-eb3s5-stage': paintStage,
  'fx-eb3s5-opener': paintOpener,
  'fx-eb3s5-ending': paintEnding,
  'fx-eb3s5-chart': paintChart,
  'fx-eb3s5-count': paintCount,
  'fx-eb3s5-steps': paintSteps,
  'fx-eb3s5-versus': paintVersus,
  'fx-eb3s5-list': paintList,
  'fx-eb3s5-wipe': paintWipe,
  'fx-eb3s5-deco': paintDeco
}

const THUMB: Record<string, string> = {
  'fx-eb3s5-stage': '动效舞台',
  'fx-eb3s5-opener': '片头',
  'fx-eb3s5-ending': '片尾',
  'fx-eb3s5-chart': '图表',
  'fx-eb3s5-count': '大数字',
  'fx-eb3s5-steps': '流程',
  'fx-eb3s5-versus': '对比',
  'fx-eb3s5-list': '清单',
  'fx-eb3s5-wipe': '转场',
  'fx-eb3s5-deco': '装饰'
}

/** 面板缩略图：奶油底、一张歪着的主画面卡、橙红强调块 */
export function paintEb3s5Thumb(ctx: Ctx, id: string, width: number, height: number): boolean {
  if (!EB3S5_IDS.has(id)) return false
  const W = width
  const H = height
  const S = Math.min(W, H)
  ctx.fillStyle = '#f6f1e7'
  ctx.fillRect(0, 0, W, H)
  ctx.fillStyle = '#ff5a36'
  ctx.beginPath()
  ctx.arc(W * 0.82, H * 0.2, S * 0.16, 0, TAU)
  ctx.fill()
  ctx.fillStyle = '#2f6bff'
  ctx.fill(rrPath(W * 0.06, H * 0.62, S * 0.14, S * 0.14, S * 0.04))
  ctx.save()
  ctx.translate(W * 0.42, H * 0.4)
  ctx.rotate(-0.06)
  ctx.shadowColor = 'rgba(0,0,0,0.3)'
  ctx.shadowBlur = S * 0.06
  ctx.fillStyle = '#3a3f4c'
  ctx.fill(rrPath(-W * 0.26, -H * 0.26, W * 0.52, H * 0.46, S * 0.05))
  ctx.restore()
  ctx.fillStyle = '#e8c4a8'
  ctx.beginPath()
  ctx.ellipse(W * 0.42, H * 0.34, S * 0.08, S * 0.1, 0, 0, TAU)
  ctx.fill()
  setFont(ctx, S * 0.15, { family: 'sans', weight: 900 })
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = '#1a1a1f'
  ctx.fillText(THUMB[id] ?? '风格5', W * 0.5, H * 0.86, W * 0.86)
  return true
}
