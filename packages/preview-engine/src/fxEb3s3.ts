/**
 * 「多层版式」第三种剪辑风格（人在最前、信息长在身后）的元件车间：舞台、片头、章节、片尾、身前层。
 * 身后层（素材、巨字、数字、图形、跑马灯）在 fxEb3s3Layers.ts，人夹在中间的机制见 fxEb3s3Kit.ts。
 *
 * 一条风格 3 的片子：
 *   片头 fx-eb3s3-opener（彩色海报底 + 巨大标题垫在人身后）→ 整屏口播（原画，字幕在头两侧）
 *   → 讲到东西时进一段「舞台」fx-eb3s3-stage（背景虚化 / 黑白 / 换色，人带边光站在前面）+ 身后层元件（素材从身后飞出、巨字、数字…）
 *     + 身前层元件（重点卡 fx-eb3s3-card、指示标签 fx-eb3s3-label）→ 舞台结束背景变回原画 → 换章节 fx-eb3s3-chapter → … → 片尾 fx-eb3s3-ending。
 * 舞台和身后层都要加在抠好的那层上（matte_layer 抠出来的人，原画面在下面）。
 *
 * 眉头注释不 import 引擎（技能索引自检会把引擎换成桩），元件表照本文件写，改元件时一起改。
 */
import { boolParam, numParam as wnum, strParam as wstr, type MotionValues } from './motionParams'
import { rrPath } from './fxZen'
import type { Eb3EffectDef, Eb3Painter } from './fxEb3'
import { B, R, Sel, T, clamp, clamp01, faceRect, frameOf, isMatted, lerp, matteHead, sec, setFont, timeOf, type Box, type Ctx } from './fxWgKit'
import { S1_ACCENTS, S1_TITLE_STYLES, accentOf, drawMarkupLine, eBack, eInOut, eOut, sparkle, text3d, toks, type Accent } from './fxEb3s1Kit'
import { cursor, pill } from './fxEb3s2Kit'
import { S3_BGS, S3_EDGES, drawBackdrop, drawPersonWithEdge, flushPerson, holdPerson, origPict, setHead } from './fxEb3s3Kit'
import { EB3S3_LAYER_ASSETS, EB3S3_LAYER_IDS, EB3S3_LAYER_PAINTERS } from './fxEb3s3Layers'
import { previewLog } from './previewLog'

const TAU = Math.PI * 2
const pipes = (raw: string): string[] => raw.split(/\s*[|\n]\s*/).map((x) => x.trim()).filter(Boolean)
const P_ACCENT = (): ReturnType<typeof Sel> => Sel('accent', '强调色（一条片子只用一种）', 'look', 'blue', S1_ACCENTS)
const P_IN = (def = 0.5, label = '入场时长'): ReturnType<typeof R> => sec(R('inSec', label, 'anim', 0, 2, 0.01, def))
const P_OUT = (def = 0.4, label = '结尾退场'): ReturnType<typeof R> => sec(R('outSec', label, 'anim', 0, 2, 0.01, def))

const warned = new Set<string>()
function warnOnce(key: string, msg: string): void {
  if (warned.has(key)) return
  warned.add(key)
  previewLog.warnOnce(key, 'effects', msg)
}

// ── 元件表 ────────────────────────────────────────────────────────────

const TRANS: Array<[string, string]> = [
  ['fade', '淡入淡出（默认）'],
  ['iris', '从人身后一个圆扩开'],
  ['wipe', '斜着擦过去'],
  ['cut', '硬切']
]

export const EB3S3_EFFECT_ASSETS: Eb3EffectDef[] = [
  {
    id: 'fx-eb3s3-stage',
    name: '风格3·舞台（加在抠好的那层上：背景处理 / 换背景 + 人物边光，身后层元件画在背景和人之间）',
    category: 'eb3',
    durationFrames: 180,
    params: [
      // 强调色只上在换过的背景（双色 / 纯色 / 影棚 / 波点）和发光边上；压暗 / 虚化 / 纸面各管自己那种背景（参数体检 12-01）
      { ...P_ACCENT(), whenAny: [{ key: 'bg', is: ['duotone', 'color', 'studio', 'dots'] }, { key: 'edge', is: ['glow'] }] },
      Sel('bg', '背景', 'look', 'blur', S3_BGS),
      { ...R('dim', '压暗（背景 = 压暗时）', 'look', 0, 0.9, 0.01, 0.45), when: [{ key: 'bg', is: ['dim'] }] },
      { ...R('blurAmt', '虚化程度（背景 = 虚化时）', 'look', 0.002, 0.08, 0.001, 0.022), when: [{ key: 'bg', is: ['blur'] }] },
      {
        ...Sel('paper', '纸面颜色（背景 = 方格纸时）', 'look', 'lavender', [
          ['lavender', '浅紫'],
          ['blue', '淡蓝'],
          ['cream', '米白'],
          ['mint', '浅绿']
        ]),
        when: [{ key: 'bg', is: ['paper'] }]
      },
      Sel('edge', '人物边', 'look', 'none', S3_EDGES),
      R('bgZoom', '背景慢慢往里推（人不动，有纵深感；0 = 不推）', 'anim', 0, 0.2, 0.005, 0.05),
      Sel('trans', '背景怎么换过去 / 换回来', 'anim', 'fade', TRANS),
      P_IN(0.45, '换过去的时长'),
      P_OUT(0.45, '结尾换回原画的时长')
    ]
  },
  {
    id: 'fx-eb3s3-opener',
    name: '风格3·片头（彩色海报 / 影棚聚光 / 原画升字：巨大标题垫在人身后，再换回原画进正片）',
    category: 'eb3',
    durationFrames: 90,
    params: [
      P_ACCENT(),
      Sel('variant', '样式', 'look', 'poster', [
        ['poster', '彩色海报（强调色底，标题一行行砸在人身后，人带白边，默认）'],
        ['spotlight', '影棚聚光（黑底一束光打开，人走进光里，标题从身后升起）'],
        ['reveal', '原画升字（就在原画里，巨大标题从人头后面升起来）']
      ]),
      T('kicker', '小字（栏目 / 期数）', 'VOL.01'),
      T('title', '标题（| 分行，2 行最好）', '剪辑高手|9527'),
      T('sub', '一行小字（压在人前面）', '一个人也能剪出一支团队的片子'),
      P_OUT(0.5, '结尾换回原画的时长')
    ]
  },
  {
    id: 'fx-eb3s3-chapter',
    name: '风格3·章节（背景换成强调色，巨大章节号垫在人身后，章节名压在胸前，再换回原画）',
    category: 'eb3',
    durationFrames: 60,
    params: [
      P_ACCENT(),
      T('num', '章节号', '02'),
      T('text', '章节名（**词** 强调）', '怎么**剪**'),
      Sel('variant', '样式', 'look', 'wash', [
        ['wash', '色块从下往上漫上来（默认）'],
        ['iris', '从人身后一个圆扩开'],
        ['split', '左右两块色块合上']
      ]),
      P_IN(0.35),
      P_OUT(0.35)
    ]
  },
  {
    id: 'fx-eb3s3-ending',
    name: '风格3·片尾（彩色底 + 巨大「下期见」垫在人身后，人带白边，关注按钮被鼠标点一下）',
    category: 'eb3',
    durationFrames: 150,
    params: [
      P_ACCENT(),
      T('title', '身后的巨字', '下期见'),
      T('cta', '按钮（| 分隔，第一个是会被点的那个）', '关注|点赞|收藏'),
      T('done', '点完之后第一个按钮上的字', '已关注'),
      sec(R('clickAt', '鼠标点下去的时间（效果条里第几秒，0 = 自动）', 'anim', 0, 10, 0.05, 0)),
      Sel('edge', '人物边', 'look', 'sticker', S3_EDGES),
      P_IN(0.5)
    ]
  },
  {
    id: 'fx-eb3s3-card',
    name: '风格3·身前重点卡（压在人前面胸口的位置：白卡 / 深色玻璃 / 歪贴纸，**词** 强调）',
    category: 'eb3',
    durationFrames: 75,
    params: [
      P_ACCENT(),
      T('text', '那句话（| 分两行，**词** 强调）', '只要**三步**'),
      Sel('style', '样式', 'look', 'card', [
        ['card', '白卡（默认）'],
        ['glass', '深色玻璃'],
        ['sticker', '歪贴纸（白底 + 虚线描边，歪着贴上去）']
      ]),
      Sel('emph', '强调词写法', 'look', '3d', S1_TITLE_STYLES),
      Sel('pos', '放哪', 'transform', 'chest', [
        ['chest', '胸口（默认）'],
        ['low', '更低（肚子那里）'],
        ['top', '头顶上面']
      ]),
      R('textSize', '字号（占短边）', 'look', 0.04, 0.14, 0.002, 0.075),
      P_IN(0.4),
      P_OUT(0.25)
    ]
  },
  {
    id: 'fx-eb3s3-label',
    name: '风格3·指示标签（一个点 + 引线 + 标签，指着画面里的东西：手里的产品 / 衣服 / 背景里的物件）',
    category: 'eb3',
    durationFrames: 75,
    params: [
      P_ACCENT(),
      T('text', '标签字', '这支是豆沙色'),
      T('sub', '第二行小字（空 = 不要）', ''),
      R('x', '指的点·横（0 左 – 1 右）', 'transform', 0, 1, 0.005, 0.62),
      R('y', '指的点·纵（0 上 – 1 下）', 'transform', 0, 1, 0.005, 0.62),
      Sel('side', '标签放哪边', 'transform', 'auto', [
        ['auto', '自动（离画面边远的那边）'],
        ['left', '左边'],
        ['right', '右边']
      ]),
      B('ring', '点外面一直扩散的圈', 'look', true),
      P_IN(0.45),
      P_OUT(0.25)
    ]
  },
  ...EB3S3_LAYER_ASSETS
]

export const EB3S3_IDS: ReadonlySet<string> = new Set(EB3S3_EFFECT_ASSETS.map((d) => d.id))
/** 要「抠像层下面那段原画」的几款（引擎交给 __orig，见 fxEb3.ts EB3_WINDOW_IDS） */
export const EB3S3_WINDOW_IDS: readonly string[] = ['fx-eb3s3-stage', 'fx-eb3s3-opener', 'fx-eb3s3-chapter', 'fx-eb3s3-ending']
/** 同一层上的先后（数越小越先画）：舞台 / 片头 / 章节 / 片尾 → 身后层 → 身前层 */
export const EB3S3_ORDER: Readonly<Record<string, number>> = {
  'fx-eb3s3-stage': 1,
  'fx-eb3s3-opener': 1,
  'fx-eb3s3-chapter': 1,
  'fx-eb3s3-ending': 1,
  ...Object.fromEntries([...EB3S3_LAYER_IDS].map((id) => [id, 5])),
  'fx-eb3s3-card': 8,
  'fx-eb3s3-label': 8
}

// ── 共用 ──────────────────────────────────────────────────────────────

/** 换背景的进度在画面上怎么走：fade = 整体透明度，iris = 从人身后一个圆扩开，wipe = 斜着擦过去 */
function withTransition(ctx: Ctx, W: number, H: number, cx: number, cy: number, trans: string, k: number, draw: (alpha: number) => void): void {
  if (k <= 0.001) return
  if (k >= 0.999 || trans === 'cut') return draw(1)
  if (trans === 'fade') return draw(k)
  ctx.save()
  ctx.beginPath()
  if (trans === 'iris') ctx.arc(cx, cy, Math.hypot(W, H) * eInOut(k), 0, TAU)
  else {
    const x = lerp(-W * 0.6, W * 1.6, eInOut(k))
    ctx.moveTo(x - H * 0.35, 0)
    ctx.lineTo(x - W * 2, 0)
    ctx.lineTo(x - W * 2, H)
    ctx.lineTo(x + H * 0.35 - W * 0.6, H)
    ctx.closePath()
  }
  ctx.clip()
  draw(1)
  ctx.restore()
}

/** 巨字（白字 + 投影，**词** 不处理）：按宽缩到 maxW，返回字号 */
function giant(ctx: Ctx, text: string, cx: number, cy: number, size0: number, maxW: number, fill: string | 'accent', acc: Accent, family = 'sans'): number {
  let size = size0
  setFont(ctx, size, { family, weight: 900 })
  const w = ctx.measureText(text).width
  if (w > maxW) size *= maxW / w
  if (fill === 'accent') {
    text3d(ctx, text, cx, cy, size, acc, 'center', family, 1.6)
    return size
  }
  setFont(ctx, size, { family, weight: 900 })
  ctx.save()
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.shadowColor = 'rgba(0,0,0,0.35)'
  ctx.shadowBlur = size * 0.08
  ctx.shadowOffsetY = size * 0.03
  ctx.fillStyle = fill
  ctx.fillText(text, cx, cy)
  ctx.restore()
  return size
}

/** 一句带 **强调** 的字的宽 */
function markupWidth(ctx: Ctx, line: string, size: number, pad: number): number {
  setFont(ctx, size, { family: 'sans', weight: 900 })
  return toks(line).reduce((a, tk) => a + ctx.measureText(tk.t).width + (tk.on ? size * pad : 0), 0)
}

type Stage = { W: number; H: number; S: number; snap: HTMLCanvasElement; orig: ReturnType<typeof origPict>; face: Box; headTop: number }

function stageOf(work: HTMLCanvasElement, ctx: Ctx, box: Box, item: Parameters<Eb3Painter>[3], tools: Parameters<Eb3Painter>[5], v: MotionValues, slot: string): Stage | null {
  const { W, H, S } = frameOf(work)
  if (!isMatted(work, ctx, box, item)) {
    warnOnce(`eb3s3-nomatte:${item.id}:${item.clipId ?? ''}`, `「${item.id}」要加在抠好的那层上（matte_layer 抠出人，原画面留在下面）：现在没抠像，这一条不画`)
    return null
  }
  const snap = tools.snapshot(slot, work)
  if (!snap) return null
  const face = faceRect(item, box, snap)
  const head = matteHead(snap, box)
  return { W, H, S, snap, orig: origPict(tools.image, v), face, headTop: head ? head.top : face.y - face.h * 0.35 }
}

// ── 舞台 ──────────────────────────────────────────────────────────────

const paintStage: Eb3Painter = (work, ctx, box, item, v, tools) => {
  const st = stageOf(work, ctx, box, item, tools, v, 'eb3s3-stage')
  if (!st) return
  const { W, H, S, snap, orig, face } = st
  const t = timeOf(item)
  const dur = Math.max(0.4, item.duration ?? 5)
  const acc = accentOf(v)
  const bg = wstr(v, 'bg', 'blur')
  const inSec = clamp(wnum(v, 'inSec', 0.45), 0, 2)
  const outSec = clamp(wnum(v, 'outSec', 0.45), 0, 2)
  const k = Math.min(inSec > 0.01 ? clamp01(t / inSec) : 1, outSec > 0.01 ? clamp01((dur - t) / outSec) : 1)
  const zoom = 1 + clamp(wnum(v, 'bgZoom', 0.05), 0, 0.3) * eInOut(t / dur)
  const trans = wstr(v, 'trans', 'fade')
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.clearRect(0, 0, W, H)
  // 先铺原画（原画层被这条效果收走了，不画就是黑的），再按进度把处理过的背景盖上去
  drawBackdrop(ctx, W, H, S, box, 'keep', acc, orig, v, t, 1, 0)
  const cx = face.x + face.w / 2
  const cy = face.y + face.h / 2
  withTransition(ctx, W, H, cx, cy, trans, k, (alpha) => {
    ctx.save()
    ctx.globalAlpha = alpha
    drawBackdrop(ctx, W, H, S, box, bg, acc, orig, v, t, zoom, 1)
    ctx.restore()
  })
  ctx.restore()
  setHead({ top: st.headTop, cx, face, zoneBottom: face.y + face.h * 0.45 })
  holdPerson(snap, k > 0.5 ? wstr(v, 'edge', 'none') : 'none', acc, S, t)
}

// ── 片头 ──────────────────────────────────────────────────────────────

const paintOpener: Eb3Painter = (work, ctx, box, item, v, tools) => {
  const st = stageOf(work, ctx, box, item, tools, v, 'eb3s3-opener')
  if (!st) return
  const { W, H, S, snap, orig, face, headTop } = st
  const t = timeOf(item)
  const dur = Math.max(0.8, item.duration ?? 3)
  const acc = accentOf(v)
  const variant = wstr(v, 'variant', 'poster')
  const outSec = Math.max(0.2, clamp(wnum(v, 'outSec', 0.5), 0, 2))
  const out = eInOut(clamp01((t - (dur - outSec)) / outSec))
  const lines = wstr(v, 'title', '').replace(/\*\*/g, '').split('|').map((s) => s.trim()).filter(Boolean).slice(0, 3)
  const kicker = wstr(v, 'kicker', '').trim()
  const sub = wstr(v, 'sub', '').trim()
  const cx = face.x + face.w / 2
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.clearRect(0, 0, W, H)
  drawBackdrop(ctx, W, H, S, box, 'keep', acc, orig, v, t, 1, 0)
  const bgKind = variant === 'poster' ? 'color' : variant === 'spotlight' ? 'studio' : 'dim'
  const bgK = variant === 'spotlight' ? clamp01(t / 0.2) * (1 - out) : 1 - out
  withTransition(ctx, W, H, cx, face.y + face.h / 2, variant === 'reveal' ? 'fade' : 'iris', bgK, (a) => {
    ctx.save()
    ctx.globalAlpha = a * (variant === 'reveal' ? 0.6 : 1)
    drawBackdrop(ctx, W, H, S, box, bgKind, acc, orig, { ...v, dim: 0.5 }, t, 1 + t * 0.02, 1)
    ctx.restore()
  })
  // 聚光：一束光从中间开出来
  if (variant === 'spotlight' && out < 1) {
    const open = eOut(clamp01((t - 0.15) / 0.7))
    ctx.save()
    ctx.globalAlpha = 1 - out
    const g = ctx.createRadialGradient(cx, face.y + face.h * 0.6, S * 0.05, cx, face.y + face.h * 0.6, S * lerp(0.1, 0.9, open))
    g.addColorStop(0, 'rgba(255,245,225,0.45)')
    g.addColorStop(1, 'rgba(255,245,225,0)')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, W, H)
    ctx.restore()
  }
  // 标题：巨字垫在人身后，一行行砸下来（reveal 从头后面升起）
  if (lines.length) {
    // 头顶上面放不下几行就整体缩小（近景脸大、头顶高时），保证最后一行只被头压住下四分之一
    const room = headTop - S * 0.06
    const size0 = Math.max(S * 0.12, Math.min(S * (lines.length > 1 ? 0.3 : 0.36), room / Math.max(0.75, lines.length - 0.18)))
    const lh = size0 * 1.0
    // 头顶只压住最后一行的下四分之一：字是垫在身后的，但最后一行（通常是重点）还要认得出来
    const top = clamp(headTop + lh * 0.18 - lines.length * lh, S * 0.06, H * 0.5)
    ctx.save()
    ctx.globalAlpha = 1 - out
    lines.forEach((line, i) => {
      const kk = clamp01((t - 0.25 - i * 0.18) / 0.4)
      if (kk <= 0) return
      const y = top + lh * (i + 0.5) - out * H * 0.2
      ctx.save()
      if (variant === 'reveal') {
        ctx.globalAlpha *= clamp01(kk * 2)
        ctx.translate(0, (1 - eOut(kk)) * lh * 0.9)
      } else {
        const s = lerp(1.8, 1, eOut(kk)) * (kk >= 1 ? 1 + 0.03 * Math.exp(-(t - 0.65 - i * 0.18) * 14) * Math.cos((t - 0.65 - i * 0.18) * 50) : 1)
        ctx.globalAlpha *= clamp01(kk * 3)
        ctx.translate(W / 2, y)
        ctx.scale(s, s)
        ctx.translate(-W / 2, -y)
      }
      giant(ctx, line, W / 2, y, size0, W * 0.94, i === lines.length - 1 && variant !== 'reveal' ? 'accent' : '#ffffff', acc, /^[\x20-\x7e]+$/.test(line) ? 'unbounded' : 'sans')
      ctx.restore()
    })
    ctx.restore()
  }
  // 人（片头里带白边 / 光晕，换回原画时边一起淡掉）
  ctx.save()
  const scale = variant === 'spotlight' ? lerp(0.94, 1, eOut(clamp01(t / 0.8))) : 1
  ctx.translate(W / 2, H)
  ctx.scale(scale, scale)
  ctx.translate(-W / 2, -H)
  drawPersonWithEdge(ctx, snap, out < 0.5 ? (variant === 'poster' ? 'sticker' : variant === 'spotlight' ? 'rim' : 'none') : 'none', acc, S, t)
  ctx.restore()
  // 身前：期数胶囊、副标题
  ctx.save()
  ctx.globalAlpha = 1 - out
  if (kicker) {
    const kk = eBack(clamp01((t - 0.15) / 0.35), 1.4)
    if (kk > 0.01) {
      ctx.save()
      ctx.translate(W / 2, S * 0.07)
      ctx.scale(clamp(kk, 0, 1.1), clamp(kk, 0, 1.1))
      pill(ctx, kicker, 0, 0, S * 0.03, 'dark', acc, 'unbounded')
      ctx.restore()
    }
  }
  if (sub) {
    const sk = clamp01((t - 0.9) / 0.5)
    const shown = Array.from(sub).slice(0, Math.ceil(sk * Array.from(sub).length)).join('')
    if (shown) {
      const fs = Math.min(S * 0.052, (W * 0.8) / Math.max(4, Array.from(sub).length))
      setFont(ctx, fs, { family: 'sans', weight: 800 })
      const w = ctx.measureText(sub).width + fs * 1.6
      const y = clamp(face.y + face.h * 1.9, H * 0.55, H * 0.8)
      ctx.fillStyle = 'rgba(12,14,20,0.82)'
      ctx.fill(rrPath(W / 2 - w / 2, y - fs * 0.95, w, fs * 1.9, fs * 0.95))
      ctx.fillStyle = '#ffffff'
      ctx.textAlign = 'left'
      ctx.textBaseline = 'middle'
      ctx.fillText(shown, W / 2 - w / 2 + fs * 0.8, y + fs * 0.04)
    }
  }
  ctx.restore()
  ctx.restore()
  setHead(null)
}

// ── 章节 ──────────────────────────────────────────────────────────────

const paintChapter: Eb3Painter = (work, ctx, box, item, v, tools) => {
  const st = stageOf(work, ctx, box, item, tools, v, 'eb3s3-chapter')
  if (!st) return
  const { W, H, S, snap, orig, face, headTop } = st
  const t = timeOf(item)
  const dur = Math.max(0.4, item.duration ?? 2)
  const acc = accentOf(v)
  const variant = wstr(v, 'variant', 'wash')
  const inSec = Math.max(0.15, clamp(wnum(v, 'inSec', 0.35), 0, 2))
  const outSec = Math.max(0.15, clamp(wnum(v, 'outSec', 0.35), 0, 2))
  const k = Math.min(eOut(t / inSec), eInOut((dur - t) / outSec))
  const cx = face.x + face.w / 2
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.clearRect(0, 0, W, H)
  drawBackdrop(ctx, W, H, S, box, 'keep', acc, orig, v, t, 1, 0)
  if (k > 0.001) {
    ctx.save()
    ctx.beginPath()
    if (variant === 'iris') ctx.arc(cx, face.y + face.h / 2, Math.hypot(W, H) * k, 0, TAU)
    else if (variant === 'split') {
      ctx.rect(0, 0, (W / 2) * k, H)
      ctx.rect(W - (W / 2) * k, 0, (W / 2) * k, H)
    } else ctx.rect(0, H * (1 - k), W, H * k)
    ctx.clip()
    drawBackdrop(ctx, W, H, S, box, 'color', acc, orig, v, t, 1, 1)
    ctx.restore()
  }
  const num = wstr(v, 'num', '').trim()
  if (num && k > 0.001) {
    ctx.save()
    ctx.globalAlpha = clamp01(k * 1.5)
    // 章节号下沿只压进头顶 0.18 个字高；头顶上面放不下就缩小
    const size = Math.max(S * 0.18, Math.min(S * 0.62, (headTop - S * 0.04) / 0.82))
    const y = headTop + size * 0.18 - size * 0.5 + (1 - k) * size * 0.4
    setFont(ctx, size, { family: 'unbounded', weight: 900 })
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillStyle = 'rgba(255,255,255,0.95)'
    ctx.shadowColor = 'rgba(0,0,0,0.25)'
    ctx.shadowBlur = size * 0.05
    ctx.fillText(num, W / 2, y, W * 0.96)
    ctx.restore()
  }
  ctx.restore()
  drawPersonWithEdge(ctx, snap, k > 0.5 ? 'shadow' : 'none', acc, S, t)
  const text = wstr(v, 'text', '').trim()
  if (text && k > 0.001) {
    const tk = eBack(clamp01((t - inSec * 0.6) / 0.35), 1.4) * Math.min(1, eInOut((dur - t) / outSec) * 1.5)
    if (tk > 0.01) {
      const size = S * 0.075
      const w = markupWidth(ctx, text, size, 0) + size * 1.6
      const y = clamp(face.y + face.h * 1.75, H * 0.45, H * 0.8)
      ctx.save()
      ctx.globalAlpha = clamp01(tk * 1.5)
      ctx.translate(W / 2, y)
      ctx.scale(clamp(tk, 0, 1.1), clamp(tk, 0, 1.1))
      ctx.translate(-W / 2, -y)
      ctx.shadowColor = 'rgba(0,0,0,0.3)'
      ctx.shadowBlur = size * 0.4
      ctx.fillStyle = '#ffffff'
      ctx.fill(rrPath(W / 2 - w / 2, y - size * 0.9, w, size * 1.8, size * 0.4))
      ctx.shadowColor = 'transparent'
      drawMarkupLine(ctx, text, W / 2, y, size, { style: '3d', anim: 'none', family: 'sans', ink: '#12131a', acc, t: 99, row: 0, inSec: 0.3 })
      ctx.restore()
    }
  }
  setHead(null)
}

// ── 片尾 ──────────────────────────────────────────────────────────────

const paintEnding: Eb3Painter = (work, ctx, box, item, v, tools) => {
  const st = stageOf(work, ctx, box, item, tools, v, 'eb3s3-ending')
  if (!st) return
  const { W, H, S, snap, orig, face, headTop } = st
  const t = timeOf(item)
  const dur = Math.max(1, item.duration ?? 5)
  const acc = accentOf(v)
  const inSec = Math.max(0.2, clamp(wnum(v, 'inSec', 0.5), 0, 2))
  const k = eOut(t / inSec)
  const cx = face.x + face.w / 2
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.clearRect(0, 0, W, H)
  drawBackdrop(ctx, W, H, S, box, 'keep', acc, orig, v, t, 1, 0)
  withTransition(ctx, W, H, cx, face.y + face.h / 2, 'iris', k, (a) => {
    ctx.save()
    ctx.globalAlpha = a
    drawBackdrop(ctx, W, H, S, box, 'color', acc, orig, v, t, 1, 1)
    ctx.restore()
  })
  const title = wstr(v, 'title', '').replace(/\*\*/g, '').trim()
  if (title) {
    const tk = clamp01((t - inSec * 0.5) / 0.5)
    ctx.save()
    ctx.globalAlpha = clamp01(tk * 2)
    const chars = Array.from(title)
    const size0 = Math.max(S * 0.14, Math.min(S * 0.34, (W * 0.96) / Math.max(1, chars.length), (headTop - S * 0.05) / 0.82))
    const y = clamp(headTop + size0 * 0.18 - size0 * 0.5, size0 * 0.5, H * 0.5) + (1 - eOut(tk)) * size0 * 0.5
    giant(ctx, title, W / 2, y, size0, W * 0.96, '#ffffff', acc)
    ctx.restore()
  }
  ctx.restore()
  // 人：慢慢放大一点（往前走一步）
  ctx.save()
  const s = lerp(1, 1.04, eInOut(t / dur))
  ctx.translate(cx, H)
  ctx.scale(s, s)
  ctx.translate(-cx, -H)
  drawPersonWithEdge(ctx, snap, k > 0.5 ? wstr(v, 'edge', 'sticker') : 'none', acc, S, t)
  ctx.restore()
  // 按钮 + 鼠标
  const cta = pipes(wstr(v, 'cta', '')).slice(0, 3)
  if (cta.length) {
    const clickAt0 = clamp(wnum(v, 'clickAt', 0), 0, 30)
    const clickAt = clickAt0 > 0.01 ? clickAt0 : Math.min(dur - 0.8, inSec + 1.6)
    const clicked = t >= clickAt
    const bs = S * 0.052
    const y = H * 0.88
    setFont(ctx, bs, { family: 'sans', weight: 900 })
    const labels = cta.map((s2, i) => (i === 0 && clicked ? wstr(v, 'done', '已关注') : s2))
    const ws = labels.map((s2) => ctx.measureText(s2).width + bs * 2)
    const gap = bs * 0.6
    const total = ws.reduce((a, b) => a + b, 0) + gap * (cta.length - 1)
    let x = W / 2 - total / 2
    let first: [number, number] = [W / 2, y]
    labels.forEach((s2, i) => {
      const bk = clamp(eBack(clamp01((t - inSec - 0.3 - i * 0.12) / 0.35), 1.5), 0, 1.1)
      const w = ws[i]
      const bx = x + w / 2
      if (i === 0) first = [bx, y]
      if (bk > 0.01) {
        const press = i === 0 && t >= clickAt && t < clickAt + 0.15 ? 0.9 : 1
        ctx.save()
        ctx.translate(bx, y)
        ctx.scale(bk * press, bk * press)
        ctx.translate(-bx, -y)
        ctx.shadowColor = 'rgba(0,0,0,0.35)'
        ctx.shadowBlur = bs * 0.5
        ctx.fillStyle = i === 0 ? (clicked ? 'rgba(20,22,30,0.75)' : '#ff3b5c') : '#ffffff'
        ctx.fill(rrPath(bx - w / 2, y - bs * 0.95, w, bs * 1.9, bs * 0.95))
        ctx.shadowColor = 'transparent'
        setFont(ctx, bs, { family: 'sans', weight: 900 })
        ctx.fillStyle = i === 0 ? '#ffffff' : acc.lo
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.fillText(s2, bx, y + bs * 0.05)
        ctx.restore()
      }
      x += w + gap
    })
    const mStart = clickAt - 0.7
    if (t > mStart && t < clickAt + 0.9) {
      const p = eInOut(clamp01((t - mStart) / 0.6))
      const leave = eInOut(clamp01((t - clickAt - 0.3) / 0.5))
      cursor(ctx, lerp(W * 0.9, first[0] + bs * 0.4, p) + leave * W * 0.2, lerp(H * 1.02, first[1] + bs * 0.2, p) + leave * H * 0.05, S * 0.055, t >= clickAt && t < clickAt + 0.15 ? 1 : 0)
    }
    if (clicked && t < clickAt + 0.8) {
      const p = (t - clickAt) / 0.8
      for (let i = 0; i < 6; i += 1) {
        const a = (i / 6) * TAU
        ctx.globalAlpha = 1 - p
        ctx.fillStyle = i % 2 ? '#ffe873' : '#ffffff'
        sparkle(ctx, first[0] + Math.cos(a) * S * (0.06 + p * 0.08), first[1] + Math.sin(a) * S * (0.04 + p * 0.06), S * 0.014)
      }
      ctx.globalAlpha = 1
    }
  }
  setHead(null)
}

// ── 身前重点卡 ────────────────────────────────────────────────────────

const paintCard: Eb3Painter = (work, ctx, box, item, v) => {
  flushPerson(ctx)
  const { W, H, S } = frameOf(work)
  const t = timeOf(item)
  const dur = Math.max(0.3, item.duration ?? 2.5)
  const face = faceRect(item, box, null)
  const acc = accentOf(v)
  const raw = wstr(v, 'text', '').trim()
  if (!raw) return
  const style = wstr(v, 'style', 'card')
  const emph = wstr(v, 'emph', '3d')
  const pos = wstr(v, 'pos', 'chest')
  const inSec = Math.max(0.12, clamp(wnum(v, 'inSec', 0.4), 0, 2))
  const outSec = clamp(wnum(v, 'outSec', 0.25), 0, 1.5)
  const q = outSec > 0.01 ? clamp01((dur - t) / outSec) : 1
  const k = eBack(t / inSec, 1.4)
  if (k <= 0.001 || q <= 0.001) return
  const lines = raw.split('|').map((s) => s.trim()).filter(Boolean).slice(0, 2)
  const pad = emph === 'box' || emph === 'sticker' ? 0.44 : 0
  let size = clamp(wnum(v, 'textSize', 0.075), 0.03, 0.16) * S
  const maxW = W * 0.78
  for (const l of lines) {
    const w = markupWidth(ctx, l, size, pad)
    if (w > maxW) size *= maxW / w
  }
  const tw = Math.max(...lines.map((l) => markupWidth(ctx, l, size, pad)))
  const bw = tw + size * 1.6
  const bh = lines.length * size * 1.24 + size * 0.9
  const cy = pos === 'top' ? clamp(face.y - face.h * 0.45 - bh / 2, bh / 2 + S * 0.04, H * 0.4) : pos === 'low' ? clamp(face.y + face.h * 2.6, H * 0.5, H * 0.78) : clamp(face.y + face.h * 1.75, H * 0.4, H * 0.76)
  const cx = W / 2
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalAlpha *= clamp01(k * 1.5) * q
  ctx.translate(cx, cy)
  ctx.rotate(style === 'sticker' ? -0.05 : 0)
  const s = clamp(k, 0, 1.12) * lerp(0.9, 1, eOut(q))
  ctx.scale(s, s)
  ctx.translate(-cx, -cy)
  ctx.save()
  ctx.shadowColor = 'rgba(0,0,0,0.32)'
  ctx.shadowBlur = S * 0.035
  ctx.shadowOffsetY = S * 0.01
  ctx.fillStyle = style === 'glass' ? 'rgba(16,18,26,0.78)' : '#ffffff'
  ctx.fill(rrPath(cx - bw / 2, cy - bh / 2, bw, bh, style === 'sticker' ? size * 0.2 : bh * 0.3))
  ctx.restore()
  if (style === 'sticker') {
    ctx.strokeStyle = acc.solid
    ctx.lineWidth = Math.max(2, size * 0.05)
    ctx.setLineDash([size * 0.14, size * 0.1])
    ctx.stroke(rrPath(cx - bw / 2 + size * 0.14, cy - bh / 2 + size * 0.14, bw - size * 0.28, bh - size * 0.28, size * 0.12))
    ctx.setLineDash([])
  }
  const lh = size * 1.24
  const top = cy - (lines.length * lh) / 2
  lines.forEach((line, row) =>
    drawMarkupLine(ctx, line, cx, top + lh * (row + 0.5), size, { style: emph, anim: 'none', family: 'sans', ink: style === 'glass' ? '#ffffff' : '#12131a', acc, t: 99, row, inSec: 0.3 })
  )
  ctx.restore()
}

// ── 指示标签 ──────────────────────────────────────────────────────────

const paintLabel: Eb3Painter = (work, ctx, _box, item, v) => {
  flushPerson(ctx)
  const { W, H, S } = frameOf(work)
  const t = timeOf(item)
  const dur = Math.max(0.3, item.duration ?? 2.5)
  const acc = accentOf(v)
  const text = wstr(v, 'text', '').trim()
  if (!text) return
  const sub = wstr(v, 'sub', '').trim()
  const inSec = Math.max(0.15, clamp(wnum(v, 'inSec', 0.45), 0, 2))
  const outSec = clamp(wnum(v, 'outSec', 0.25), 0, 1.5)
  const q = outSec > 0.01 ? clamp01((dur - t) / outSec) : 1
  if (q <= 0.001) return
  const px = clamp01(wnum(v, 'x', 0.62)) * W
  const py = clamp01(wnum(v, 'y', 0.62)) * H
  const sideP = wstr(v, 'side', 'auto')
  const right = sideP === 'right' || (sideP === 'auto' && px < W / 2)
  const fs = S * 0.054
  const ss = S * 0.034
  setFont(ctx, fs, { family: 'sans', weight: 900 })
  const tw = ctx.measureText(text).width
  setFont(ctx, ss, { family: 'sans', weight: 700 })
  const sw = sub ? ctx.measureText(sub).width : 0
  const bw = Math.max(tw, sw) + fs * 1.3
  const bh = fs * 1.6 + (sub ? ss * 1.4 : 0)
  const elbowX = px + (right ? 1 : -1) * S * 0.08
  const elbowY = py - S * 0.08
  const bx = clamp(right ? elbowX + S * 0.01 : elbowX - S * 0.01 - bw, S * 0.03, W - bw - S * 0.03)
  const by = clamp(elbowY - bh / 2, S * 0.03, H - bh - S * 0.03)
  const dotK = eBack(t / (inSec * 0.4), 1.6)
  const lineK = eOut(clamp01((t - inSec * 0.25) / (inSec * 0.45)))
  const boxK = eBack(clamp01((t - inSec * 0.55) / (inSec * 0.45)), 1.3)
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalAlpha *= q
  if (boolParam(v, 'ring', true)) {
    for (let i = 0; i < 2; i += 1) {
      const p = (t * 0.9 + i * 0.5) % 1
      ctx.strokeStyle = `rgba(255,255,255,${(1 - p) * 0.8})`
      ctx.lineWidth = Math.max(2, S * 0.004)
      ctx.beginPath()
      ctx.arc(px, py, S * (0.012 + p * 0.04), 0, TAU)
      ctx.stroke()
    }
  }
  ctx.fillStyle = '#ffffff'
  ctx.shadowColor = 'rgba(0,0,0,0.4)'
  ctx.shadowBlur = S * 0.01
  ctx.beginPath()
  ctx.arc(px, py, S * 0.012 * clamp(dotK, 0, 1.2), 0, TAU)
  ctx.fill()
  ctx.fillStyle = acc.solid
  ctx.beginPath()
  ctx.arc(px, py, S * 0.006 * clamp(dotK, 0, 1.2), 0, TAU)
  ctx.fill()
  if (lineK > 0) {
    ctx.strokeStyle = '#ffffff'
    ctx.lineWidth = Math.max(2, S * 0.004)
    ctx.beginPath()
    ctx.moveTo(px, py)
    const l1 = Math.min(1, lineK * 2)
    ctx.lineTo(lerp(px, elbowX, l1), lerp(py, elbowY, l1))
    if (lineK > 0.5) ctx.lineTo(lerp(elbowX, right ? bx : bx + bw, (lineK - 0.5) * 2), elbowY)
    ctx.stroke()
  }
  ctx.shadowColor = 'transparent'
  if (boxK > 0.01) {
    const ox = right ? bx : bx + bw
    ctx.save()
    ctx.translate(ox, elbowY)
    ctx.scale(clamp(boxK, 0, 1.1), clamp(boxK, 0, 1.1))
    ctx.translate(-ox, -elbowY)
    ctx.shadowColor = 'rgba(0,0,0,0.3)'
    ctx.shadowBlur = S * 0.025
    ctx.fillStyle = '#ffffff'
    ctx.fill(rrPath(bx, by, bw, bh, fs * 0.35))
    ctx.shadowColor = 'transparent'
    ctx.fillStyle = acc.solid
    ctx.fill(rrPath(right ? bx : bx + bw - S * 0.009, by, S * 0.009, bh, 0))
    setFont(ctx, fs, { family: 'sans', weight: 900 })
    ctx.fillStyle = '#12131a'
    ctx.textAlign = 'left'
    ctx.textBaseline = 'middle'
    ctx.fillText(text, bx + fs * 0.65, by + fs * 0.85)
    if (sub) {
      setFont(ctx, ss, { family: 'sans', weight: 700 })
      ctx.fillStyle = '#5b5f6e'
      ctx.fillText(sub, bx + fs * 0.65, by + fs * 1.6 + ss * 0.45)
    }
    ctx.restore()
  }
  ctx.restore()
}

// ── 工作入口 / 缩略图 ─────────────────────────────────────────────────

export const EB3S3_PAINTERS: Record<string, Eb3Painter> = {
  'fx-eb3s3-stage': paintStage,
  'fx-eb3s3-opener': paintOpener,
  'fx-eb3s3-chapter': paintChapter,
  'fx-eb3s3-ending': paintEnding,
  'fx-eb3s3-card': paintCard,
  'fx-eb3s3-label': paintLabel,
  ...EB3S3_LAYER_PAINTERS
}

const THUMB: Record<string, string> = {
  'fx-eb3s3-stage': '舞台',
  'fx-eb3s3-opener': '片头',
  'fx-eb3s3-chapter': '章节',
  'fx-eb3s3-ending': '片尾',
  'fx-eb3s3-card': '重点卡',
  'fx-eb3s3-label': '标签',
  'fx-eb3s3-media': '身后素材',
  'fx-eb3s3-bigword': '巨字',
  'fx-eb3s3-number': '大数字',
  'fx-eb3s3-shape': '图形',
  'fx-eb3s3-marquee': '跑马灯'
}

/** 面板缩略图：一块强调色背景、身后一块字 / 卡、前面一个人 */
export function paintEb3s3Thumb(ctx: Ctx, id: string, width: number, height: number): boolean {
  if (!EB3S3_IDS.has(id)) return false
  const W = width
  const H = height
  const S = Math.min(W, H)
  const g = ctx.createLinearGradient(0, 0, W * 0.4, H)
  g.addColorStop(0, '#8fc0ff')
  g.addColorStop(1, '#2b3fd6')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, W, H)
  setFont(ctx, S * 0.2, { family: 'sans', weight: 900 })
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = '#ffffff'
  ctx.fillText(THUMB[id] ?? '风格3', W / 2, H * 0.3, W * 0.9)
  ctx.fillStyle = '#e8c4a8'
  ctx.beginPath()
  ctx.ellipse(W / 2, H * 0.5, S * 0.13, S * 0.16, 0, 0, TAU)
  ctx.fill()
  ctx.fillStyle = '#2a2e3a'
  ctx.fill(rrPath(W / 2 - S * 0.3, H * 0.66, S * 0.6, H * 0.5, S * 0.12))
  return true
}
