/**
 * 「多层版式」第九种剪辑风格（纸片拼贴）元件车间 · 第二批：拼贴版式和更多手作场合。和第一批（fxEb3f.ts）同一套纸：
 * 粉色方格纸、白边照片纸、剪报字、模切贴纸、胶带、撕边；纸只有三种动法：飘落翻正 / 揭开贴上 / 抽走吹走。
 *
 * - fx-eb3s9-collage   拼贴版式：主画面那张照片纸从纸页窗框里飘起来，重新拼成另一种排法，讲完落回窗框 ——
 *                      side 照片纸歪在右边、左边一竖列剪报字 / pair 人和素材两张照片纸并排 / board 人在中间、两三张素材照片纸钉在四周 /
 *                      corner 素材铺成大照片纸、人缩成右下角的拍立得 / top 人在下半、上面两行剪报大字
 * - fx-eb3s9-note      便签金句：撕边横线便签纸飘下来，手写体一行行写出来，**词** 下面玫红马克笔划一道
 * - fx-eb3s9-ticket    票根数字：一张带打孔线的票根，大数字滚上去，存根上的小字，滚完在存根上打一个孔
 * - fx-eb3s9-compare   照片对比：两张照片纸一左一右歪着，中间剪报字 VS；讲到结论用玫红笔圈住赢的那张、贴一张 WIN 贴纸
 * - fx-eb3s9-checklist 手账清单：一页线圈本，讲到哪条哪条飘上来、下面马克笔一道，讲完的手画打勾
 * - fx-eb3s9-tape      胶带字条：一条和纸胶带从左往右揭开贴上，字写在胶带上（小标题 / 一句重点）
 * - fx-eb3s9-ending    片尾：照片纸收成正中一张拍立得，上面剪报大字，下面一排贴纸按钮，第一张被点成「已关注」
 *
 * 眉头注释不 import 引擎（技能索引自检会把引擎换成桩），元件表照本文件写，改元件时一起改。
 */
import { numParam as wnum, strParam as wstr, type MotionParamDef, type MotionValues } from './motionParams'
import { easeBack, easeInOut, easeOut, type Eb3EffectDef, type Eb3Painter } from './fxEb3'
import { C, I, R, Sel, T, clamp, clamp01, faceRect, frameOf, hash, lerp, sec, setFont, timeOf, type Box, type Ctx, type Pict } from './fxWgKit'
import { picts } from './fxEb3s1Kit'
import { contentOf, cuesOfTimes, curAt, inRect, lerpL, mainCover, morphOf, type LRect } from './fxEb3Lay'
import {
  MAGENTA,
  NAVY,
  PAPER,
  blowAway,
  css,
  flutter,
  gridPaper,
  halftone,
  lettersWidth,
  letterTile,
  lifeOf,
  mixW,
  palOf,
  paperShadow,
  photoPaper,
  sticker,
  stickerSize,
  tape,
  tileLook,
  tornSheet,
  zoneOf,
  type Pal
} from './fxEb3f'

const TAU = Math.PI * 2
const COLORS = (): MotionParamDef[] => [C('color', '纸片主色（玫红）', MAGENTA), C('ink', '墨色（藏青）', NAVY)]
const PAPER_C = (): MotionParamDef => C('paper', '纸色（方格纸底）', PAPER)
const IN = (def: number, label = '入场用时'): MotionParamDef => sec(R('inSec', label, 'anim', 0.1, 3, 0.01, def))
const OUT = (def: number, label = '结尾吹走（0 = 直接消失）'): MotionParamDef => sec(R('outSec', label, 'anim', 0, 1.5, 0.01, def))
const POS = (def = 'auto'): MotionParamDef =>
  Sel('pos', '放哪', 'transform', def, [
    ['auto', '自动（竖屏胸前，横屏人旁边，不压脸）'],
    ['top', '上方'],
    ['middle', '中间'],
    ['bottom', '下方'],
    ['left', '左边'],
    ['right', '右边']
  ])
const TIMES = (): MotionParamDef => T('times', '讲到第几个的秒数（逗号分隔，效果条里第几秒；空 = 平均分）', '')
const pipes = (raw: string): string[] => raw.split(/\s*[|\n]\s*/).map((x) => x.trim()).filter(Boolean)

export const S9_LAYOUTS: Array<[string, string]> = [
  ['side', '照片纸歪在右边，左边一竖列剪报字（默认）'],
  ['pair', '人和素材两张照片纸并排（各带剪报小标签）'],
  ['board', '人在中间，两三张素材照片纸钉在四周'],
  ['corner', '素材铺成一张大照片纸，人缩成右下角的拍立得'],
  ['top', '人在下半，上面两行剪报大字']
]

// ── 元件表 ────────────────────────────────────────────────────────────

export const EB3S9_EFFECT_ASSETS: Eb3EffectDef[] = [
  {
    id: 'fx-eb3s9-collage',
    name: '纸片拼贴·拼贴版式（主画面照片纸从窗框里飘起来拼成 侧栏字 / 并排 / 钉板 / 角落拍立得 / 上标题，讲完落回去）',
    category: 'eb3',
    durationFrames: 150,
    params: [
      ...COLORS(),
      PAPER_C(),
      Sel('layout', '版式', 'look', 'side', S9_LAYOUTS),
      T('title', '剪报字（| 分行；side 竖着排、top 两行大字）', 'CHECK|OUT'),
      T('items', '照片纸上的剪报小标签（| 分隔：第一个给人，后面给素材）', ''),
      I('img', '素材 1（pair / board / corner 用）'),
      I('img2', '素材 2（board 用）'),
      I('img3', '素材 3（board 用）'),
      // 只有钉板（board）是一张张讲过去的（参数体检 12-01）
      { ...TIMES(), when: [{ key: 'layout', is: ['board'] }] },
      R('margin', '纸页窗框的边宽（和窗框一致）', 'look', 0.03, 0.12, 0.001, 0.06),
      T('bottom', '纸页窗框下面的信息字（和窗框一致，只用来对齐窗口大小）', ''),
      IN(0.7, '从窗框飘起来的用时'),
      OUT(0.55, '落回窗框的用时（0 = 不落回去）')
    ]
  },
  {
    id: 'fx-eb3s9-note',
    name: '纸片拼贴·便签金句（撕边横线便签纸飘下来，手写体一行行写出来，**词** 下面马克笔划一道）',
    category: 'eb3',
    durationFrames: 120,
    params: [...COLORS(), T('text', '金句（| 分行，**词** 划马克笔）', '适合你的|才是**最好的**'), T('by', '署名（空 = 不要）', ''), POS(), R('size', '大小', 'look', 0.5, 1.2, 0.01, 0.86), IN(0.6), OUT(0.45)]
  },
  {
    id: 'fx-eb3s9-ticket',
    name: '纸片拼贴·票根数字（带打孔线的票根，大数字滚上去，滚完在存根上打一个孔）',
    category: 'eb3',
    durationFrames: 90,
    params: [
      ...COLORS(),
      T('value', '数字（可带前后缀：93% / 1.5万 / ¥299）', '93%'),
      T('from', '从几开始滚', '0'),
      T('label', '数字下面的说明', '的人都选错了'),
      T('kicker', '存根上的小字（英文）', 'ADMIT ONE'),
      POS(),
      sec(R('rollSec', '滚动用时', 'anim', 0.3, 3, 0.01, 1)),
      IN(0.6),
      OUT(0.4)
    ]
  },
  {
    id: 'fx-eb3s9-compare',
    name: '纸片拼贴·照片对比（两张照片纸歪着并排，中间剪报 VS，讲到结论玫红笔圈住赢的那张 + WIN 贴纸）',
    category: 'eb3',
    durationFrames: 150,
    params: [
      ...COLORS(),
      T('left', '左边的剪报小标签', '哑光'),
      T('right', '右边的剪报小标签', '水光'),
      Sel('win', '谁赢', 'look', 'right', [
        ['right', '右边'],
        ['left', '左边'],
        ['none', '不分输赢']
      ]),
      T('times', '讲到结论的秒数（效果条里第几秒；空 = 中间）', ''),
      I('img', '左边素材'),
      I('img2', '右边素材'),
      POS(),
      IN(0.6),
      OUT(0.4)
    ]
  },
  {
    id: 'fx-eb3s9-checklist',
    name: '纸片拼贴·手账清单（一页线圈本，讲到哪条哪条飘上来、马克笔划一道，讲完的手画打勾）',
    category: 'eb3',
    durationFrames: 150,
    params: [...COLORS(), T('items', '每一条（| 分隔，2–5 条）', '看肤色|看场合|看质地'), TIMES(), T('title', '本子顶上的小标题（空 = 不要）', 'TO DO'), POS(), IN(0.6), OUT(0.4)]
  },
  {
    id: 'fx-eb3s9-tape',
    name: '纸片拼贴·胶带字条（一条和纸胶带从左往右揭开贴上，字写在胶带上）',
    category: 'eb3',
    durationFrames: 90,
    params: [
      ...COLORS(),
      T('text', '胶带上的字（一句，≤ 12 字）', '黄皮选暖调'),
      Sel('look', '胶带样子', 'look', 'stripe', [
        ['stripe', '玫红斜条纹（默认）'],
        ['dot', '藏青波点'],
        ['plain', '半透明白']
      ]),
      Sel('pos', '放哪', 'transform', 'auto', [
        ['auto', '自动（头顶上方有地方就放上面，不然胸前）'],
        ['top', '上方'],
        ['middle', '中间'],
        ['bottom', '下方']
      ]),
      R('tilt', '歪多少', 'transform', -8, 8, 0.5, -3, '°'),
      IN(0.6),
      OUT(0.35)
    ]
  },
  {
    id: 'fx-eb3s9-ending',
    name: '纸片拼贴·片尾（照片纸收成正中一张拍立得，上面剪报大字，下面一排贴纸按钮，第一张被点成「已关注」）',
    category: 'eb3',
    durationFrames: 150,
    params: [
      ...COLORS(),
      PAPER_C(),
      T('title', '剪报大字（| 分行）', 'SEE|YOU'),
      T('text', '拍立得下沿写的一行字', '下期见'),
      T('cta', '贴纸按钮（| 分隔，第一个被点）', '关注|点赞|收藏'),
      T('done', '第一个点完变成', '已关注'),
      R('margin', '纸页窗框的边宽（和窗框一致，从那里收过来）', 'look', 0.03, 0.12, 0.001, 0.06),
      IN(0.8, '收成拍立得的用时')
    ]
  }
]

export const EB3S9_IDS: ReadonlySet<string> = new Set(EB3S9_EFFECT_ASSETS.map((d) => d.id))
/** 拼贴版式 / 片尾整层重画 1（和纸页窗框同档）→ 其余纸片事件 5 */
export const EB3S9_ORDER: Readonly<Record<string, number>> = {
  'fx-eb3s9-collage': 1,
  'fx-eb3s9-ending': 1,
  'fx-eb3s9-note': 5,
  'fx-eb3s9-ticket': 5,
  'fx-eb3s9-compare': 5,
  'fx-eb3s9-checklist': 5,
  'fx-eb3s9-tape': 5
}

// ── 共用 ──────────────────────────────────────────────────────────────

/** 纸页窗框的窗口（和 fx-eb3-kframe 的算法一致） */
function frameWin(W: number, H: number, S: number, land: boolean, v: MotionValues): LRect {
  const m = clamp(wnum(v, 'margin', 0.06), 0.02, 0.15) * S
  const hasBottom = wstr(v, 'bottom', '').trim().length > 0
  const topRoom = m * 1.5
  const botRoom = hasBottom ? m * (land ? 2.6 : 3.4) : m * 1.4
  return { x: m, y: topRoom, w: W - m * 2, h: H - topRoom - botRoom, r: 0, rot: (-1.2 * Math.PI) / 180 }
}

/** 一行剪报字，中心在 (cx, cy)；k 0..1 每个字依次飘落；outK 0..1 依次吹走；maxW 放不下就缩 */
function tileRow(ctx: Ctx, text: string, cx: number, cy: number, size0: number, maxW: number, pal: Pal, S: number, k: number, outK: number, seed: number, t: number): number {
  const chars = Array.from(text)
  if (!chars.length) return 0
  let size = size0
  let ws = lettersWidth(ctx, chars, size, true, seed)
  let total = ws.reduce((a, b) => a + b, 0)
  if (total > maxW) {
    size *= maxW / total
    ws = lettersWidth(ctx, chars, size, true, seed)
    total = ws.reduce((a, b) => a + b, 0)
  }
  let x = cx - total / 2
  const n = chars.length
  chars.forEach((ch, i) => {
    const w = ws[i]
    if (ch !== ' ') {
      const sign = i % 2 ? -1 : 1
      const kin = clamp01(k * (1 + n * 0.12) - i * 0.12)
      if (kin > 0) {
        const f = flutter(kin, sign)
        const ko = clamp01(outK * 1.6 - ((n - 1 - i) / Math.max(1, n)) * 0.6)
        const bl = blowAway(ko, sign)
        if (bl.a > 0.01) {
          const look = tileLook(ch, i, true, seed)
          ctx.save()
          ctx.globalAlpha *= clamp01(kin * 4) * bl.a
          ctx.translate(x + w / 2 + bl.dx * S, cy + look.dy * size + f.dy * S * 0.2 + bl.dy * S)
          ctx.rotate(look.rot + f.rot + bl.rot + (kin >= 1 ? Math.sin(t * 1.4 + i) * 0.025 : 0))
          ctx.scale(f.sx, 1)
          letterTile(ctx, ch, size * look.scale, look, pal, S, Math.max(f.lift, ko))
          ctx.restore()
        }
      }
    }
    x += w
  })
  return size
}

/** 手画线（有一点抖）：从 a 到 b 画到 k */
function handLine(ctx: Ctx, pts: Array<[number, number]>, k: number, width: number, color: string): void {
  if (k <= 0.001 || pts.length < 2) return
  const n = pts.length - 1
  const upto = n * clamp01(k)
  ctx.save()
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.lineWidth = width
  ctx.strokeStyle = color
  ctx.beginPath()
  ctx.moveTo(pts[0][0], pts[0][1])
  for (let i = 1; i <= Math.ceil(upto); i += 1) {
    const f = Math.min(1, upto - (i - 1))
    const [x0, y0] = pts[i - 1]
    const [x1, y1] = pts[i]
    ctx.lineTo(x0 + (x1 - x0) * f, y0 + (y1 - y0) * f)
  }
  ctx.stroke()
  ctx.restore()
}

/** 玫红笔圈一圈（椭圆、首尾多画一截、有一点抖） */
function scribbleRing(ctx: Ctx, cx: number, cy: number, rx: number, ry: number, k: number, width: number, color: string, seed: number): void {
  const pts: Array<[number, number]> = []
  const n = 48
  for (let i = 0; i <= n; i += 1) {
    const a = -Math.PI * 0.6 + (i / n) * TAU * 1.12
    const wob = 1 + (hash(seed + i * 3.1) - 0.5) * 0.05
    pts.push([cx + Math.cos(a) * rx * wob, cy + Math.sin(a) * ry * wob])
  }
  handLine(ctx, pts, k, width, color)
}

/** 手画打勾 */
function handTick(ctx: Ctx, x: number, y: number, s: number, k: number, color: string): void {
  handLine(
    ctx,
    [
      [x - s * 0.45, y - s * 0.02],
      [x - s * 0.12, y + s * 0.32],
      [x + s * 0.55, y - s * 0.5]
    ],
    k,
    Math.max(2, s * 0.16),
    color
  )
}

/** 「**词**」拆成段 */
function runsOf(raw: string): Array<{ text: string; hot: boolean }> {
  const out: Array<{ text: string; hot: boolean }> = []
  const re = /\*\*(.+?)\*\*/g
  let last = 0
  let m: RegExpExecArray | null
  while ((m = re.exec(raw))) {
    if (m.index > last) out.push({ text: raw.slice(last, m.index), hot: false })
    out.push({ text: m[1], hot: true })
    last = m.index + m[0].length
  }
  if (last < raw.length) out.push({ text: raw.slice(last), hot: false })
  return out.filter((r) => r.text)
}

/** 鼠标箭头 */
function cursorAt(ctx: Ctx, x: number, y: number, s: number, press: number, ink: string): void {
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
  ctx.strokeStyle = ink
  ctx.stroke()
  ctx.restore()
}

/** 白边照片纸（主画面版）：按人脸取景铺进 r；tapeOn 0..1 两角胶带 */
function mainPaper(ctx: Ctx, snap: HTMLCanvasElement, W: number, H: number, S: number, box: Box, face: Box, r: LRect, lift: number, tapeOn: number, pal: Pal, label: string, seed: number): void {
  const bw = S * 0.013
  inRect(ctx, r, () => {
    ctx.save()
    paperShadow(ctx, S, lift)
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(r.x - bw, r.y - bw, r.w + bw * 2, r.h + bw * (label ? 3.4 : 2))
    ctx.restore()
    ctx.save()
    ctx.beginPath()
    ctx.rect(r.x, r.y, r.w, r.h)
    ctx.clip()
    mainCover(ctx, snap, W, H, box, face, r, 0.4)
    ctx.restore()
    if (tapeOn > 0.01) {
      const tw = Math.min(S * 0.13, r.w * 0.34)
      const th = S * 0.034
      ctx.save()
      ctx.globalAlpha *= tapeOn
      ctx.translate(r.x + tw * 0.25, r.y + th * 0.1)
      ctx.rotate(-0.7)
      tape(ctx, tw, th, mixW(pal.mg, 0.45, 0.62))
      ctx.restore()
      ctx.save()
      ctx.globalAlpha *= tapeOn
      ctx.translate(r.x + r.w - tw * 0.25, r.y + th * 0.1)
      ctx.rotate(0.7)
      tape(ctx, tw, th, 'rgba(255,255,255,0.7)')
      ctx.restore()
    }
    if (label) tileRow(ctx, label, r.x + Math.min(r.w * 0.3, S * 0.12), r.y + r.h + bw * 1.6, S * 0.058, r.w * 0.6, pal, S, tapeOn, 0, seed, 0)
  })
}

// ── 拼贴版式 ──────────────────────────────────────────────────────────

type Plan = { main: LRect; mats: LRect[]; title: Box | null; vertical: boolean }

function planOf(layout: string, W: number, H: number, land: boolean): Plan {
  const R0 = (x: number, y: number, w: number, h: number, rot: number): LRect => ({ x: W * x, y: H * y, w: W * w, h: H * h, r: 0, rot })
  if (land) {
    switch (layout) {
      case 'pair':
        return { main: R0(0.08, 0.2, 0.4, 0.52, -0.04), mats: [R0(0.53, 0.22, 0.4, 0.5, 0.05)], title: { x: W * 0.1, y: H * 0.05, w: W * 0.8, h: H * 0.12 }, vertical: false }
      case 'board':
        return { main: R0(0.33, 0.18, 0.34, 0.56, -0.02), mats: [R0(0.05, 0.12, 0.25, 0.32, -0.08), R0(0.7, 0.1, 0.25, 0.32, 0.07), R0(0.06, 0.5, 0.24, 0.27, 0.05)], title: null, vertical: false }
      case 'corner':
        return { main: R0(0.66, 0.42, 0.28, 0.36, 0.04), mats: [R0(0.06, 0.1, 0.56, 0.66, -0.02)], title: { x: W * 0.66, y: H * 0.1, w: W * 0.28, h: H * 0.28 }, vertical: false }
      case 'top':
        return { main: R0(0.28, 0.4, 0.44, 0.38, 0.01), mats: [], title: { x: W * 0.1, y: H * 0.06, w: W * 0.8, h: H * 0.3 }, vertical: false }
      default:
        return { main: R0(0.46, 0.12, 0.46, 0.64, 0.03), mats: [], title: { x: W * 0.06, y: H * 0.14, w: W * 0.36, h: H * 0.6 }, vertical: false }
    }
  }
  switch (layout) {
    case 'pair':
      return { main: R0(0.05, 0.25, 0.43, 0.36, -0.045), mats: [R0(0.52, 0.27, 0.43, 0.34, 0.05)], title: { x: W * 0.08, y: H * 0.08, w: W * 0.84, h: H * 0.12 }, vertical: false }
    case 'board':
      return { main: R0(0.2, 0.28, 0.6, 0.34, -0.02), mats: [R0(0.04, 0.08, 0.42, 0.17, -0.07), R0(0.55, 0.07, 0.41, 0.17, 0.07), R0(0.3, 0.64, 0.42, 0.12, 0.04)], title: null, vertical: false }
    case 'corner':
      return { main: R0(0.5, 0.52, 0.42, 0.22, 0.045), mats: [R0(0.07, 0.08, 0.86, 0.38, -0.02)], title: { x: W * 0.06, y: H * 0.54, w: W * 0.4, h: H * 0.18 }, vertical: false }
    case 'top':
      return { main: R0(0.08, 0.37, 0.84, 0.37, 0.012), mats: [], title: { x: W * 0.06, y: H * 0.08, w: W * 0.88, h: H * 0.24 }, vertical: false }
    default:
      return { main: R0(0.4, 0.15, 0.54, 0.56, 0.035), mats: [], title: { x: W * 0.05, y: H * 0.17, w: W * 0.32, h: H * 0.52 }, vertical: true }
  }
}

const paintCollage: Eb3Painter = (work, ctx, box, item, v, tools) => {
  const { W, H, S, land } = frameOf(work)
  const t = timeOf(item)
  const dur = Math.max(0.5, item.duration ?? 5)
  const snap = tools.snapshot('eb3s9-collage', work)
  if (!snap) return
  const pal = palOf(v)
  const face = faceRect(item, box, null)
  const layout = wstr(v, 'layout', 'side')
  const inSec = clamp(wnum(v, 'inSec', 0.7), 0, 3)
  const outSec = clamp(wnum(v, 'outSec', 0.55), 0, 2)
  const e = morphOf(t, dur, inSec, outSec)
  const cK = contentOf(t, dur, inSec, outSec)
  const from = frameWin(W, H, S, land, v)
  const plan = planOf(layout, W, H, land)
  const lift = Math.sin(Math.PI * clamp01(e)) * 0.9 + 0.25
  const mainR = lerpL(from, plan.main, eInOutBack(e))
  const mats = picts(v, tools.image, 3)
  const labels = pipes(wstr(v, 'items', ''))
  const cues = cuesOfTimes(wstr(v, 'times', ''), plan.mats.length, dur, 0)
  const outK = outSec > 0.01 ? clamp01(1 - (dur - t) / (outSec * 0.8)) : 0
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  const bg = gridPaper(W, H, pal)
  if (bg) ctx.drawImage(bg, 0, 0)
  else {
    ctx.fillStyle = css(pal.paper)
    ctx.fillRect(0, 0, W, H)
  }
  // 素材照片纸（先画，主画面压在上面一点）：讲到第几张飘下来
  plan.mats.forEach((mr, i) => {
    const kin = clamp01(Math.min(cK(i), (t - cues[i] + 0.6) / 0.7))
    if (kin <= 0.001) return
    const sign = i % 2 ? -1 : 1
    const f = flutter(kin, sign)
    const bl = blowAway(outK, sign)
    if (bl.a <= 0.01) return
    ctx.save()
    ctx.globalAlpha *= clamp01(kin * 3) * bl.a
    ctx.translate(mr.x + mr.w / 2 + bl.dx * S, mr.y + mr.h / 2 + f.dy * S * 0.3 + bl.dy * S)
    ctx.rotate(mr.rot + f.rot * 0.6 + bl.rot)
    ctx.scale(f.sx, 1)
    photoPaper(ctx, (mats[i] as Pict | null) ?? null, mr.w, mr.h, S, pal, labels[i + 1] ?? '', Math.max(f.lift, 0.3), 31 + i * 7)
    ctx.restore()
  })
  // 主画面照片纸：从窗框飘起来（投影变大）挪过去，讲完落回窗框
  mainPaper(ctx, snap, W, H, S, box, face, mainR, lift, clamp01(1 - Math.abs(e - 0.5) * 2) < 0.6 ? 1 : 0.4, pal, e > 0.85 ? (labels[0] ?? '') : '', 11)
  // 剪报字
  const lines = pipes(wstr(v, 'title', ''))
  if (plan.title && lines.length) {
    const tb = plan.title
    const k = cK(1)
    if (plan.vertical) {
      // 一竖列：每个字一行，几行字并排成几列
      const cols = lines.length
      const colW = tb.w / cols
      lines.forEach((line, li) => {
        const chars = Array.from(line)
        const size = Math.min(colW * 0.86, (tb.h / Math.max(1, chars.length)) * 0.9, S * 0.14)
        chars.forEach((ch, ci) => {
          const cy = tb.y + (tb.h - chars.length * size * 1.05) / 2 + (ci + 0.5) * size * 1.05
          tileRow(ctx, ch, tb.x + colW * (li + 0.5), cy, size, colW, pal, S, clamp01(k * 1.4 - ci * 0.08), outK, 7 + li * 13 + ci, t)
        })
      })
    } else {
      const lh = tb.h / lines.length
      lines.forEach((line, li) => tileRow(ctx, line, tb.x + tb.w / 2, tb.y + lh * (li + 0.5), Math.min(lh * 0.78, S * 0.14), tb.w, pal, S, clamp01(k - li * 0.15), outK, 5 + li * 17, t))
    }
  }
  ctx.restore()
}

/** 先快后慢、落地轻轻过一点再回来（纸落在桌上） */
const eInOutBack = (x: number): number => {
  const k = clamp01(x)
  return k < 1 ? easeInOut(k) + Math.sin(Math.PI * k) * 0.02 : 1
}

// ── 便签金句 ──────────────────────────────────────────────────────────

const paintNote: Eb3Painter = (work, ctx, box, item, v) => {
  const { W, H, S, land } = frameOf(work)
  const { t, k, outK, kOut } = lifeOf(v, item, 0.6, 0.45)
  if (kOut <= 0.001 && outK >= 1) return
  const pal = palOf(v)
  const face = faceRect(item, box, null)
  const lines = wstr(v, 'text', '').split('|').map((s) => s.trim()).filter(Boolean)
  if (!lines.length) return
  const by = wstr(v, 'by', '').trim()
  const zone = zoneOf(wstr(v, 'pos', 'auto'), W, H, face, land, 0.3)
  const size = clamp(wnum(v, 'size', 0.86), 0.3, 1.5)
  const nwMax = Math.min(zone.w * size, S * 0.86)
  const fs0 = S * 0.072 * size
  setFont(ctx, fs0, { family: 'kuaile', weight: 400 })
  const widest = Math.max(...lines.map((l) => ctx.measureText(l.replace(/\*\*/g, '')).width), 1)
  // 宽放得下、高也放得下（近景胸前区只有 0.11 画面高，字跟着缩，纸不超出区）
  const fitH = (zone.h - S * 0.08) / (1.55 * lines.length + (by ? 1.6 : 0))
  // 字最小 0.056 S；区放不下时便签从区的下沿往上长（宁可压一点下巴，不把字缩没）
  const fs = Math.max(Math.min(S * 0.056, (fs0 * nwMax * 0.82) / widest), Math.min(fs0, (fs0 * nwMax * 0.82) / widest, fitH))
  // 便签宽跟着字走（短句不铺一张大白纸）：左边留红线，右边留一点空
  const textW = (widest * fs) / fs0
  const nw = clamp(textW / 0.74 + S * 0.04, Math.min(nwMax, S * 0.46), nwMax)
  const lh = fs * 1.55
  const nh = lh * lines.length + (by ? fs * 1.6 : 0) + S * 0.08
  const cx = zone.x + zone.w / 2
  const cy = nh > zone.h ? zone.y + zone.h - nh / 2 : zone.y + nh / 2
  const f = flutter(k, 1)
  const bl = blowAway(outK, 1)
  if (bl.a <= 0.01) return
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalAlpha = clamp01(k * 4) * bl.a
  ctx.translate(cx + bl.dx * S, cy + f.dy * S * 0.25 + bl.dy * S)
  ctx.rotate(-0.025 + f.rot * 0.5 + bl.rot + Math.sin(t * 0.8) * 0.004)
  ctx.scale(f.sx, 1)
  // 纸：撕边的顶、淡黄白、横线 + 左边一条红竖线
  const x0 = -nw / 2
  const y0 = -nh / 2
  const sheet = tornSheet(x0, y0, x0 + nw, y0 + nh, 'top', S * 0.006, 41)
  ctx.save()
  paperShadow(ctx, S, Math.max(f.lift, 0.35))
  ctx.fillStyle = '#fffdf6'
  ctx.fill(sheet)
  ctx.restore()
  ctx.save()
  ctx.clip(sheet)
  ctx.strokeStyle = mixW(pal.ink, 0.72, 0.35)
  ctx.lineWidth = Math.max(1, S * 0.0015)
  for (let y = y0 + S * 0.05; y < y0 + nh; y += lh) {
    ctx.beginPath()
    ctx.moveTo(x0, y + lh * 0.5)
    ctx.lineTo(x0 + nw, y + lh * 0.5)
    ctx.stroke()
  }
  ctx.strokeStyle = mixW(pal.mg, 0.2, 0.6)
  ctx.beginPath()
  ctx.moveTo(x0 + nw * 0.09, y0)
  ctx.lineTo(x0 + nw * 0.09, y0 + nh)
  ctx.stroke()
  ctx.restore()
  // 顶上一条胶带
  ctx.save()
  ctx.translate(0, y0 + S * 0.004)
  ctx.rotate(0.04)
  tape(ctx, Math.min(nw * 0.36, S * 0.18), S * 0.036, mixW(pal.mg, 0.45, 0.62))
  ctx.restore()
  // 字一个个写出来（手写体），**词** 写完划马克笔
  const total = lines.reduce((a, l) => a + Array.from(l.replace(/\*\*/g, '')).length, 0)
  const cps = Math.max(8, total / 1.4)
  let shown = Math.floor((t - 0.35) * cps)
  ctx.textAlign = 'left'
  ctx.textBaseline = 'middle'
  lines.forEach((line, li) => {
    const runs = runsOf(line)
    setFont(ctx, fs, { family: 'kuaile', weight: 400 })
    const lw = runs.reduce((a, r) => a + ctx.measureText(r.text).width, 0)
    let x = x0 + nw * 0.14 + (nw * 0.82 - lw) / 2
    const y = y0 + S * 0.05 + lh * (li + 0.5)
    for (const r of runs) {
      const chars = Array.from(r.text)
      const vis = Math.max(0, Math.min(chars.length, shown))
      shown -= chars.length
      const w = ctx.measureText(r.text).width
      if (r.hot && vis >= chars.length) {
        const mk = clamp01((shown + chars.length * 0 + 2) / 6)
        ctx.save()
        ctx.globalAlpha *= 0.55
        ctx.fillStyle = css(pal.mg)
        ctx.fillRect(x - fs * 0.05, y + fs * 0.12, (w + fs * 0.1) * Math.max(0.2, mk), fs * 0.32)
        ctx.restore()
      }
      ctx.fillStyle = r.hot ? css(pal.mg) : css(pal.ink)
      ctx.fillText(chars.slice(0, vis).join(''), x, y)
      x += w
    }
  })
  if (by) {
    ctx.globalAlpha *= clamp01((t - 0.35 - total / cps) / 0.4)
    setFont(ctx, fs * 0.62, { family: 'kuaile', weight: 400 })
    ctx.fillStyle = css(pal.ink, 0.8)
    ctx.textAlign = 'right'
    ctx.fillText(`—— ${by}`, x0 + nw * 0.94, y0 + nh - fs * 0.75)
  }
  ctx.restore()
}

// ── 票根数字 ──────────────────────────────────────────────────────────

function numParts(raw: string): { pre: string; num: number; dec: number; post: string } | null {
  const m = /^([^\d-]*)(-?\d+(?:\.\d+)?)(.*)$/.exec(raw.trim())
  if (!m) return null
  return { pre: m[1], num: parseFloat(m[2]), dec: (m[2].split('.')[1] ?? '').length, post: m[3] }
}

const paintTicket: Eb3Painter = (work, ctx, box, item, v) => {
  const { W, H, S, land } = frameOf(work)
  const { t, k, outK, kOut } = lifeOf(v, item, 0.6, 0.4)
  if (kOut <= 0.001 && outK >= 1) return
  const pal = palOf(v)
  const face = faceRect(item, box, null)
  const zone = zoneOf(wstr(v, 'pos', 'auto'), W, H, face, land, 0.24)
  const tw = Math.min(zone.w * 0.92, S * 0.84)
  const th = Math.min(zone.h * 0.95, tw * 0.42)
  const stubW = tw * 0.26
  const raw = wstr(v, 'value', '93%')
  const p = numParts(raw)
  const roll = clamp(wnum(v, 'rollSec', 1), 0.2, 4)
  const re = easeOut((t - 0.35) / roll)
  const fromN = parseFloat(wstr(v, 'from', '0')) || 0
  const text = p ? `${p.pre}${(fromN + (p.num - fromN) * re).toFixed(p.dec)}${p.post}` : raw
  const label = wstr(v, 'label', '').trim()
  const kicker = wstr(v, 'kicker', 'ADMIT ONE').trim()
  const f = flutter(k, -1)
  const bl = blowAway(outK, -1)
  if (bl.a <= 0.01) return
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalAlpha = clamp01(k * 4) * bl.a
  ctx.translate(zone.x + zone.w / 2 + bl.dx * S, zone.y + Math.min(zone.h, th) / 2 + f.dy * S * 0.25 + bl.dy * S)
  ctx.rotate(0.03 + f.rot * 0.5 + bl.rot)
  ctx.scale(f.sx, 1)
  const x0 = -tw / 2
  const y0 = -th / 2
  const notch = th * 0.09
  // 票：两边各一个半圆缺口（打孔线那里）
  const shape = new Path2D()
  const sx = x0 + tw - stubW
  shape.moveTo(x0, y0)
  shape.lineTo(sx - notch, y0)
  shape.arc(sx, y0, notch, Math.PI, 0, true)
  shape.lineTo(x0 + tw, y0)
  shape.lineTo(x0 + tw, y0 + th)
  shape.lineTo(sx + notch, y0 + th)
  shape.arc(sx, y0 + th, notch, 0, Math.PI, true)
  shape.lineTo(x0, y0 + th)
  shape.closePath()
  ctx.save()
  paperShadow(ctx, S, Math.max(f.lift, 0.35))
  ctx.fillStyle = css(pal.mg)
  ctx.fill(shape)
  ctx.restore()
  ctx.save()
  ctx.clip(shape)
  halftone(ctx, x0, y0, tw - stubW, th, mixW(pal.mg, -0.3, 0.45), 0, S * 0.02)
  ctx.fillStyle = css(pal.ink)
  ctx.fillRect(sx, y0, stubW, th)
  ctx.restore()
  // 打孔线
  ctx.save()
  ctx.setLineDash([S * 0.008, S * 0.007])
  ctx.strokeStyle = 'rgba(255,255,255,0.85)'
  ctx.lineWidth = Math.max(1.5, S * 0.003)
  ctx.beginPath()
  ctx.moveTo(sx, y0 + notch)
  ctx.lineTo(sx, y0 + th - notch)
  ctx.stroke()
  ctx.restore()
  // 里面一圈细框
  ctx.strokeStyle = 'rgba(255,255,255,0.6)'
  ctx.lineWidth = Math.max(1, S * 0.0018)
  ctx.strokeRect(x0 + S * 0.012, y0 + S * 0.012, tw - stubW - S * 0.024, th - S * 0.024)
  // 大数字（白字 + 藏青错位影子）
  const numH = label ? th * 0.56 : th * 0.7
  let ns = numH
  setFont(ctx, ns, { family: 'anton', weight: 400 })
  const nw = ctx.measureText(text).width
  const maxW = (tw - stubW) * 0.84
  if (nw > maxW) ns *= maxW / nw
  setFont(ctx, ns, { family: 'anton', weight: 400 })
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  const ncx = x0 + (tw - stubW) / 2
  const ncy = y0 + (label ? th * 0.4 : th * 0.5)
  ctx.fillStyle = css(pal.ink)
  ctx.fillText(text, ncx + ns * 0.04, ncy + ns * 0.05)
  ctx.fillStyle = '#ffffff'
  ctx.fillText(text, ncx, ncy)
  if (label) {
    const lk = clamp01((t - 0.35 - roll * 0.6) / 0.4)
    let ls = th * 0.14
    setFont(ctx, ls, { family: 'douyin', weight: 900 })
    const lw = ctx.measureText(label).width
    if (lw > maxW) ls *= maxW / lw
    setFont(ctx, ls, { family: 'douyin', weight: 900 })
    ctx.globalAlpha *= lk
    ctx.fillStyle = '#ffffff'
    ctx.fillText(label, ncx, y0 + th * 0.8)
    ctx.globalAlpha /= Math.max(0.001, lk)
  }
  // 存根：竖排小字 + 编号
  ctx.save()
  ctx.translate(sx + stubW / 2, 0)
  ctx.rotate(-Math.PI / 2)
  setFont(ctx, Math.min(stubW * 0.26, th * 0.12), { family: 'anton', weight: 400 })
  ctx.fillStyle = '#ffffff'
  ctx.textAlign = 'center'
  ctx.fillText(kicker, 0, -stubW * 0.14)
  setFont(ctx, Math.min(stubW * 0.18, th * 0.08), { family: 'mono', weight: 700 })
  ctx.fillStyle = mixW(pal.mg, 0.4)
  ctx.fillText(`No.${String(Math.floor(hash(raw.length * 3.3 + 7) * 900000) + 100000)}`, 0, stubW * 0.2)
  ctx.restore()
  // 滚完：存根上打一个孔
  const punch = clamp01((t - 0.35 - roll) / 0.2)
  if (punch > 0) {
    const pr = Math.min(stubW, th) * 0.11 * easeBack(punch, 2)
    ctx.save()
    ctx.globalCompositeOperation = 'destination-out'
    ctx.beginPath()
    ctx.arc(sx + stubW / 2, y0 + th * 0.18, pr, 0, TAU)
    ctx.fill()
    ctx.restore()
  }
  ctx.restore()
}

// ── 照片对比 ──────────────────────────────────────────────────────────

const paintCompare: Eb3Painter = (work, ctx, box, item, v, tools) => {
  const { W, H, S, land } = frameOf(work)
  const { t, k, dur, outK, kOut } = lifeOf(v, item, 0.6, 0.4)
  if (kOut <= 0.001 && outK >= 1) return
  const pal = palOf(v)
  const face = faceRect(item, box, null)
  const zone = zoneOf(wstr(v, 'pos', 'auto'), W, H, face, land, 0.32)
  const [pl, pr] = picts(v, tools.image, 2)
  const win = wstr(v, 'win', 'right')
  const at = parseFloat(wstr(v, 'times', '')) || dur * 0.55
  const vk = clamp01((t - at) / 0.5)
  const g = S * 0.06
  const pw = Math.min((zone.w - g) / 2, S * 0.4)
  // 照片最矮 0.24 S；区放不下时从区的下沿往上长
  const ph = Math.min(pw * 0.86, Math.max(S * 0.24, zone.h * 0.78))
  const cy = ph * 1.2 > zone.h ? zone.y + zone.h - ph * 0.6 - S * 0.02 : zone.y + (ph * 1.2) / 2
  const sides = [
    { cx: zone.x + zone.w / 2 - g / 2 - pw / 2, rot: -0.06, pic: pl, lab: wstr(v, 'left', ''), key: 'left', sign: -1 },
    { cx: zone.x + zone.w / 2 + g / 2 + pw / 2, rot: 0.06, pic: pr, lab: wstr(v, 'right', ''), key: 'right', sign: 1 }
  ]
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  sides.forEach((sd, i) => {
    const kin = clamp01(k * 1.25 - i * 0.25)
    if (kin <= 0.001) return
    const f = flutter(kin, sd.sign)
    const bl = blowAway(outK, sd.sign)
    if (bl.a <= 0.01) return
    const lose = win !== 'none' && win !== sd.key ? vk : 0
    ctx.save()
    ctx.globalAlpha *= clamp01(kin * 4) * bl.a
    ctx.translate(sd.cx + bl.dx * S, cy + f.dy * S * 0.25 + bl.dy * S)
    ctx.rotate(sd.rot + f.rot * 0.5 + bl.rot)
    ctx.scale(f.sx, 1)
    photoPaper(ctx, (sd.pic as Pict | null) ?? null, pw, ph, S, pal, sd.lab, Math.max(f.lift, 0.3), 51 + i * 9)
    if (lose > 0) {
      ctx.fillStyle = `rgba(250,246,248,${0.55 * lose})`
      ctx.fillRect(-pw / 2, -ph / 2, pw, ph)
    }
    ctx.restore()
    if (win === sd.key && vk > 0 && bl.a > 0.5) {
      scribbleRing(ctx, sd.cx, cy, pw * 0.64, ph * 0.66, vk, Math.max(3, S * 0.008), css(pal.mg), 77)
      const sz = stickerSize(ctx, 'WIN', 'burst', S * 0.16)
      const sk = clamp01((t - at - 0.35) / 0.4)
      if (sk > 0) {
        ctx.save()
        ctx.translate(sd.cx + pw * 0.38, cy - ph * 0.5)
        ctx.rotate(0.2)
        ctx.scale(easeBack(sk, 1.8), easeBack(sk, 1.8))
        sticker(ctx, 'WIN', 'burst', sz.w, sz.h, sz.fs, 0, pal, S, sk)
        ctx.restore()
      }
    }
  })
  // 中间剪报字 VS
  const vsk = clamp01((k - 0.4) / 0.6)
  if (vsk > 0) tileRow(ctx, 'VS', zone.x + zone.w / 2, cy, S * 0.09, g * 2.2, pal, S, vsk, outK, 9, t)
  ctx.restore()
}

// ── 手账清单 ──────────────────────────────────────────────────────────

const paintChecklist: Eb3Painter = (work, ctx, box, item, v) => {
  const { W, H, S, land } = frameOf(work)
  const { t, k, dur, outK, kOut } = lifeOf(v, item, 0.6, 0.4)
  if (kOut <= 0.001 && outK >= 1) return
  const pal = palOf(v)
  const face = faceRect(item, box, null)
  const items = pipes(wstr(v, 'items', '')).slice(0, 5)
  const n = items.length
  if (!n) return
  const title = wstr(v, 'title', '').trim()
  const zone = zoneOf(wstr(v, 'pos', 'auto'), W, H, face, land, 0.3)
  const cues = cuesOfTimes(wstr(v, 'times', ''), n, dur, 0.4)
  const cur = curAt(cues, t)
  const pw = Math.min(zone.w * 0.9, S * 0.82)
  const titleH = title ? S * 0.07 : S * 0.03
  // 每行最矮 0.062 S（字小了就看不清）；区放不下时本子从区的下沿往上长（宁可压一点下巴，不把字缩没）
  const rowH = clamp((zone.h - titleH - S * 0.05) / n, S * 0.062, S * 0.085)
  const ph = titleH + rowH * n + S * 0.05
  const py = ph > zone.h ? zone.y + zone.h - ph : zone.y
  const f = flutter(k, 1)
  const bl = blowAway(outK, 1)
  if (bl.a <= 0.01) return
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalAlpha = clamp01(k * 4) * bl.a
  ctx.translate(zone.x + zone.w / 2 + bl.dx * S, py + ph / 2 + f.dy * S * 0.25 + bl.dy * S)
  ctx.rotate(0.018 + f.rot * 0.5 + bl.rot)
  ctx.scale(f.sx, 1)
  const x0 = -pw / 2
  const y0 = -ph / 2
  ctx.save()
  paperShadow(ctx, S, Math.max(f.lift, 0.35))
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(x0, y0, pw, ph)
  ctx.restore()
  // 细方格 + 顶上一排线圈孔
  ctx.save()
  ctx.beginPath()
  ctx.rect(x0, y0, pw, ph)
  ctx.clip()
  ctx.strokeStyle = mixW(pal.mg, 0.6, 0.22)
  ctx.lineWidth = 1
  const step = S * 0.022
  for (let x = x0 + step; x < x0 + pw; x += step) {
    ctx.beginPath()
    ctx.moveTo(x, y0)
    ctx.lineTo(x, y0 + ph)
    ctx.stroke()
  }
  for (let y = y0 + step; y < y0 + ph; y += step) {
    ctx.beginPath()
    ctx.moveTo(x0, y)
    ctx.lineTo(x0 + pw, y)
    ctx.stroke()
  }
  ctx.restore()
  const holes = Math.max(5, Math.floor(pw / (S * 0.05)))
  for (let i = 0; i < holes; i += 1) {
    const hx = x0 + (pw * (i + 0.5)) / holes
    ctx.fillStyle = css(pal.paper)
    ctx.beginPath()
    ctx.arc(hx, y0 + S * 0.014, S * 0.007, 0, TAU)
    ctx.fill()
    ctx.strokeStyle = css(pal.ink, 0.85)
    ctx.lineWidth = Math.max(1.5, S * 0.003)
    ctx.beginPath()
    ctx.arc(hx, y0 + S * 0.002, S * 0.012, Math.PI * 0.15, Math.PI * 0.85, true)
    ctx.stroke()
  }
  if (title) tileRow(ctx, title, 0, y0 + titleH * 0.6, titleH * 0.62, pw * 0.7, pal, S, clamp01(k * 1.3), outK, 13, t)
  items.forEach((text, i) => {
    const pk = clamp01((t - cues[i] + 0.1) / 0.45)
    if (pk <= 0.001) return
    const ry = y0 + titleH + S * 0.02 + rowH * (i + 0.5)
    const fl = flutter(pk, i % 2 ? -1 : 1)
    const done = i < cur
    const hot = i === cur
    ctx.save()
    ctx.globalAlpha *= clamp01(pk * 3)
    ctx.translate(0, fl.dy * S * 0.06)
    const bx = x0 + pw * 0.08
    const bs = rowH * 0.42
    ctx.strokeStyle = css(pal.ink)
    ctx.lineWidth = Math.max(1.5, S * 0.0035)
    ctx.strokeRect(bx, ry - bs / 2, bs, bs)
    let fs = Math.min(rowH * 0.58, S * 0.052)
    setFont(ctx, fs, { family: 'douyin', weight: 900 })
    const maxW = pw * 0.74
    const w0 = ctx.measureText(text).width
    if (w0 > maxW) fs *= maxW / w0
    setFont(ctx, fs, { family: 'douyin', weight: 900 })
    const tw = ctx.measureText(text).width
    const tx = bx + bs * 1.7
    if (hot) {
      const mk = clamp01((t - cues[i] - 0.2) / 0.35)
      ctx.save()
      ctx.globalAlpha *= 0.5
      ctx.fillStyle = css(pal.mg)
      ctx.fillRect(tx - fs * 0.1, ry + fs * 0.05, (tw + fs * 0.2) * mk, fs * 0.42)
      ctx.restore()
    }
    ctx.fillStyle = done ? css(pal.ink, 0.5) : css(pal.ink)
    ctx.textAlign = 'left'
    ctx.textBaseline = 'middle'
    ctx.fillText(text, tx, ry + fs * 0.04)
    if (done) handTick(ctx, bx + bs * 0.55, ry - bs * 0.05, bs * 1.25, clamp01((t - cues[i + 1]) / 0.3), css(pal.mg))
    ctx.restore()
  })
  ctx.restore()
}

// ── 胶带字条 ──────────────────────────────────────────────────────────

const paintTape: Eb3Painter = (work, ctx, box, item, v) => {
  const { W, H, S, land } = frameOf(work)
  const { k, outK, kOut } = lifeOf(v, item, 0.6, 0.35)
  if (kOut <= 0.001 && outK >= 1) return
  const pal = palOf(v)
  const face = faceRect(item, box, null)
  const text = wstr(v, 'text', '').trim()
  if (!text) return
  const pos = wstr(v, 'pos', 'auto')
  // auto：头顶上方够放一条胶带就放上面，不然放胸前
  const above = face.y - H * 0.08
  const z = pos === 'auto' ? (above > S * 0.14 ? { x: W * 0.07, y: H * 0.07, w: W * 0.86, h: above - H * 0.07 } : zoneOf('auto', W, H, face, land, 0.14)) : zoneOf(pos, W, H, face, land, 0.14)
  const fs0 = S * 0.07
  setFont(ctx, fs0, { family: 'douyin', weight: 900 })
  const tw0 = ctx.measureText(text).width
  const maxW = z.w * 0.82
  const fs = tw0 + fs0 * 1.6 > maxW ? (fs0 * maxW) / (tw0 + fs0 * 1.6) : fs0
  setFont(ctx, fs, { family: 'douyin', weight: 900 })
  const tw = ctx.measureText(text).width + fs * 1.6
  const th = fs * 1.7
  const look = wstr(v, 'look', 'stripe')
  const tilt = (clamp(wnum(v, 'tilt', -3), -15, 15) * Math.PI) / 180
  const unroll = easeOut(k)
  const bl = blowAway(outK, 1)
  if (bl.a <= 0.01) return
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalAlpha = bl.a
  ctx.translate(z.x + z.w / 2 + bl.dx * S, z.y + z.h / 2 + bl.dy * S)
  ctx.rotate(tilt + bl.rot)
  const x0 = -tw / 2
  const y0 = -th / 2
  const shown = tw * unroll
  // 胶带：撕齿两头，从左往右揭开；没贴下的那截卷着（一个小卷）
  ctx.save()
  ctx.beginPath()
  ctx.rect(x0 - fs * 0.2, y0 - fs, shown + fs * 0.2, th + fs * 2)
  ctx.clip()
  ctx.save()
  paperShadow(ctx, S, 0.25)
  ctx.translate(0, 0)
  const fill = look === 'dot' ? css(pal.ink, 0.88) : look === 'plain' ? 'rgba(255,255,255,0.78)' : mixW(pal.mg, 0.15, 0.85)
  tape(ctx, tw, th, fill)
  ctx.restore()
  ctx.save()
  ctx.beginPath()
  ctx.rect(x0, y0, tw, th)
  ctx.clip()
  if (look === 'stripe') {
    ctx.strokeStyle = 'rgba(255,255,255,0.3)'
    ctx.lineWidth = fs * 0.22
    for (let x = x0 - th; x < x0 + tw + th; x += fs * 0.55) {
      ctx.beginPath()
      ctx.moveTo(x, y0 + th)
      ctx.lineTo(x + th, y0)
      ctx.stroke()
    }
  } else if (look === 'dot') {
    ctx.fillStyle = 'rgba(255,255,255,0.22)'
    for (let y = y0 + fs * 0.25; y < y0 + th; y += fs * 0.5) for (let x = x0 + fs * 0.25; x < x0 + tw; x += fs * 0.5) ctx.fillRect(x, y, fs * 0.08, fs * 0.08)
  }
  ctx.restore()
  ctx.fillStyle = look === 'dot' ? '#ffffff' : look === 'plain' ? css(pal.ink) : '#ffffff'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  setFont(ctx, fs, { family: 'douyin', weight: 900 })
  if (look === 'stripe') {
    ctx.lineJoin = 'round'
    ctx.lineWidth = fs * 0.14
    ctx.strokeStyle = css(pal.ink)
    ctx.strokeText(text, 0, fs * 0.05)
  }
  ctx.fillText(text, 0, fs * 0.05)
  ctx.restore()
  // 还没揭开的那一截：一个卷
  if (unroll < 0.98) {
    const rx = x0 + shown
    ctx.save()
    paperShadow(ctx, S, 0.5)
    ctx.fillStyle = look === 'dot' ? css(pal.ink) : look === 'plain' ? '#f4f0f2' : css(pal.mg)
    ctx.beginPath()
    ctx.ellipse(rx, 0, fs * 0.28, th * 0.52, 0, 0, TAU)
    ctx.fill()
    ctx.restore()
    ctx.fillStyle = 'rgba(255,255,255,0.35)'
    ctx.beginPath()
    ctx.ellipse(rx - fs * 0.06, -th * 0.12, fs * 0.08, th * 0.26, 0, 0, TAU)
    ctx.fill()
  }
  ctx.restore()
}

// ── 片尾 ──────────────────────────────────────────────────────────────

const paintEnding: Eb3Painter = (work, ctx, box, item, v, tools) => {
  const { W, H, S, land } = frameOf(work)
  const t = timeOf(item)
  const snap = tools.snapshot('eb3s9-ending', work)
  if (!snap) return
  const pal = palOf(v)
  const face = faceRect(item, box, null)
  const inSec = clamp(wnum(v, 'inSec', 0.8), 0.2, 3)
  const m = easeInOut(t / inSec)
  const from = frameWin(W, H, S, land, v)
  const pw = land ? W * 0.32 : W * 0.66
  const ph = land ? H * 0.5 : H * 0.36
  const to: LRect = { x: (W - pw) / 2, y: land ? H * 0.2 : H * 0.24, w: pw, h: ph, r: 0, rot: -0.035 }
  const r = lerpL(from, to, m)
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  const bg = gridPaper(W, H, pal)
  if (bg) ctx.drawImage(bg, 0, 0)
  else {
    ctx.fillStyle = css(pal.paper)
    ctx.fillRect(0, 0, W, H)
  }
  // 拍立得：下沿厚，写一行字
  const bw = S * 0.016
  const text = wstr(v, 'text', '').trim()
  inRect(ctx, r, () => {
    ctx.save()
    paperShadow(ctx, S, 0.3 + Math.sin(Math.PI * m) * 0.6)
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(r.x - bw, r.y - bw, r.w + bw * 2, r.h + bw + lerp(bw, S * 0.1, m))
    ctx.restore()
    ctx.save()
    ctx.beginPath()
    ctx.rect(r.x, r.y, r.w, r.h)
    ctx.clip()
    mainCover(ctx, snap, W, H, box, face, r, 0.42)
    ctx.restore()
    if (text && m > 0.6) {
      setFont(ctx, S * 0.05, { family: 'kuaile', weight: 400 })
      ctx.globalAlpha *= clamp01((m - 0.6) / 0.4)
      ctx.fillStyle = css(pal.ink)
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText(text, r.x + r.w / 2, r.y + r.h + S * 0.05, r.w * 0.9)
    }
    if (m > 0.8) {
      ctx.save()
      ctx.translate(r.x + r.w / 2, r.y - bw * 0.3)
      ctx.rotate(0.05)
      tape(ctx, Math.min(r.w * 0.34, S * 0.18), S * 0.038, mixW(pal.mg, 0.45, 0.62))
      ctx.restore()
    }
  })
  // 剪报大字（拍立得上面）
  const lines = pipes(wstr(v, 'title', 'SEE|YOU'))
  const tk = clamp01((t - inSec * 0.7) / 0.9)
  const titleTop = land ? H * 0.04 : H * 0.06
  const titleH = to.y - titleTop - S * 0.03
  const lh = titleH / Math.max(1, lines.length)
  lines.forEach((line, li) => tileRow(ctx, line, W / 2, titleTop + lh * (li + 0.5), Math.min(lh * 0.82, S * 0.14), W * 0.86, pal, S, clamp01(tk - li * 0.15), 0, 61 + li * 11, t))
  // 一排贴纸按钮：揭开贴上；鼠标点第一个
  const cta = pipes(wstr(v, 'cta', '关注|点赞|收藏')).slice(0, 3)
  const by = to.y + to.h + S * 0.16
  const clickAt = inSec + 1.6
  const done = t > clickAt
  const sizes = cta.map((c, i) => stickerSize(ctx, i === 0 && done ? wstr(v, 'done', '已关注') || '已关注' : c, 'pill', S * 0.2))
  const gap = S * 0.035
  const total = sizes.reduce((a, s) => a + s.w, 0) + gap * (cta.length - 1)
  let x = (W - total) / 2
  cta.forEach((c, i) => {
    const sz = sizes[i]
    const pk = clamp01((t - inSec - 0.2 - i * 0.18) / 0.45)
    if (pk > 0) {
      ctx.save()
      ctx.translate(x + sz.w / 2, by)
      ctx.rotate((i % 2 ? 1 : -1) * 0.05)
      ctx.scale(easeBack(pk, 1.5), easeBack(pk, 1.5))
      sticker(ctx, i === 0 && done ? wstr(v, 'done', '已关注') || '已关注' : c, 'pill', sz.w, sz.h, sz.fs, i === 0 && done ? 0 : 1, pal, S, pk)
      ctx.restore()
    }
    if (i === 0 && done) {
      const sk = clamp01((t - clickAt) / 0.4)
      const ss = stickerSize(ctx, 'OK', 'burst', S * 0.13)
      ctx.save()
      ctx.translate(x + sz.w * 0.95, by - sz.h * 0.7)
      ctx.rotate(0.25)
      ctx.scale(easeBack(sk, 1.8), easeBack(sk, 1.8))
      sticker(ctx, 'OK', 'burst', ss.w, ss.h, ss.fs, 0, pal, S, sk)
      ctx.restore()
    }
    x += sz.w + gap
  })
  // 鼠标
  const mk = clamp01((t - inSec - 0.6) / 0.8)
  if (t > inSec + 0.5 && t < clickAt + 1) {
    const tx = (W - total) / 2 + sizes[0].w * 0.55
    const ty = by + sizes[0].h * 0.1
    cursorAt(ctx, lerp(W * 0.88, tx, easeInOut(mk)), lerp(H * 0.92, ty, easeInOut(mk)), S * 0.06, clamp01(1 - Math.abs(t - clickAt) / 0.12), css(pal.ink))
  }
  ctx.restore()
}

// ── 工作入口 / 缩略图 ─────────────────────────────────────────────────

export const EB3S9_PAINTERS: Record<string, Eb3Painter> = {
  'fx-eb3s9-collage': paintCollage,
  'fx-eb3s9-note': paintNote,
  'fx-eb3s9-ticket': paintTicket,
  'fx-eb3s9-compare': paintCompare,
  'fx-eb3s9-checklist': paintChecklist,
  'fx-eb3s9-tape': paintTape,
  'fx-eb3s9-ending': paintEnding
}

const THUMB: Record<string, string> = {
  'fx-eb3s9-collage': '拼贴',
  'fx-eb3s9-note': '便签',
  'fx-eb3s9-ticket': '票根',
  'fx-eb3s9-compare': '对比',
  'fx-eb3s9-checklist': '清单',
  'fx-eb3s9-tape': '胶带',
  'fx-eb3s9-ending': '片尾'
}

export function paintEb3s9Thumb(ctx: Ctx, id: string, width: number, height: number): boolean {
  if (!EB3S9_IDS.has(id)) return false
  const W = width
  const H = height
  const S = Math.min(W, H)
  ctx.fillStyle = PAPER
  ctx.fillRect(0, 0, W, H)
  ctx.strokeStyle = 'rgba(208,23,94,0.18)'
  ctx.lineWidth = 1
  for (let x = 0; x < W; x += S * 0.08) {
    ctx.beginPath()
    ctx.moveTo(x, 0)
    ctx.lineTo(x, H)
    ctx.stroke()
  }
  for (let y = 0; y < H; y += S * 0.08) {
    ctx.beginPath()
    ctx.moveTo(0, y)
    ctx.lineTo(W, y)
    ctx.stroke()
  }
  ctx.save()
  ctx.translate(W * 0.5, H * 0.42)
  ctx.rotate(-0.06)
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(-W * 0.3, -H * 0.26, W * 0.6, H * 0.5)
  ctx.fillStyle = MAGENTA
  ctx.fillRect(-W * 0.26, -H * 0.22, W * 0.52, H * 0.36)
  ctx.restore()
  setFont(ctx, S * 0.18, { family: 'douyin', weight: 900 })
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = NAVY
  ctx.fillText(THUMB[id] ?? '风格9', W * 0.5, H * 0.86, W * 0.8)
  return true
}
