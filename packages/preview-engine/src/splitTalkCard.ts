/**
 * 卡片式口播（fx-split-talk-card）的画法：纹理底 + 圆角卡片 + 卡片里互不重叠的几个格
 * （人像格 / 内容格 / 字幕格，几何见 talkCardLayout.ts）。预览和导出走同一条路（分屏合成）。
 *
 * - 底：实拍纹理（随包 resources/mg/textures，ambientCG CC0，按主题色正片叠底着色）或程序纹理（纸纤维 / 细颗粒 / 点阵 / 方格 / 纯色）；
 *   实拍纹理还没解码好时先用程序纸纹顶上（导出的准备遍会等它解完）。
 * - 卡片：圆角 + 柔和投影 + 纸面颗粒；状态交替时卡片底色在主色 / 第二色之间渐变（参考图的米色 / 杏色卡）。
 * - 人像：遮罩 = 口播画面按人脸框取景、裁进圆 / 椭圆 / 圆角矩形 / 拱门；抠像 = 透明人像站在同形状的底色上，头从形状上沿探出来（仍在人像格里）。
 * - 内容格：小标题 + 重点句（`**字**` 强调色加马克笔底，可开横格线）/ 关键词胶囊 / 编号清单 / 素材（时间线上的图片 / 视频 / MG 场景渲染）/
 *   内置演示动画（步骤流程、数字滚动、柱状图、打勾清单、对比、金句）。
 * - 字幕：效果自己画在字幕格里（时间线上的字幕片段由工具在这一段隐藏）。
 *
 * 切换（占位变化）：旧内容淡出 → 人像格 / 字幕格移动变形 → 新内容依次进场（内容只在人像停稳后出现）。
 * 没有方案（效果面板缩略图、手动加的效果条）时按时间轮着演示几种版式。
 */
import { paintSection } from './paintObjects'
import { fontString } from './fontKit'
import { boolParam, numParam, strParam, type MotionValues } from './motionParams'
import type { SplitPaintSource } from './split'
import { bodyCutSides, bodyFitBox, paintBody, type BodyBox, type FitCorner } from './subjectFit'
import {
  TALK_REAL_TEXTURES,
  cardFrame,
  cueAt,
  decodeTalkCardPlan,
  phaseOf,
  stateGeom,
  talkCardFrameAt,
  talkCardImagePaths,
  type CardFrame,
  type FaceGeom,
  type Rect,
  type StateGeom,
  type TalkCardKind,
  type TalkCardPart,
  type TalkCardPlan,
  type TalkCardState
} from './talkCardLayout'
import { talkTopic, topicLabel, type TalkLabelStyle, type TalkTopic, type TalkTopicKey } from './talkCardTopics'
import {
  TALK_BG_PATTERNS,
  TALK_BORDER_STYLES,
  TALK_FRAME_STYLES,
  TALK_FREE_STYLES,
  TALK_GAP_STYLES,
  freeRegions,
  gapChannels,
  talkDecor,
  type TalkBgPattern,
  type TalkBorderStyle,
  type TalkDecor,
  type TalkFrameStyle,
  type TalkFreeStyle,
  type TalkGapStyle
} from './talkCardDecor'
import { facePath, frameHasBand, frameInset, insetFace, paintBgPattern, paintCardBorder, paintFrameOver, paintFrameUnder, paintFree, paintGaps, shiftFace } from './splitTalkCardDecor'
import { POSTER_DEFAULT, paintPosterBackground, paintPosterCard, paintPosterCardOutline, paintPosterCell, posterInset, type PosterText } from './splitTalkCardPoster'

type Ctx = CanvasRenderingContext2D

// ── 主题 ─────────────────────────────────────────────────────────────

type Theme = {
  name: string
  bg: string
  bg2: string
  card: string
  card2: string
  ink: string
  muted: string
  line: string
  accent: string
  /** 马克笔底、编号方块底 */
  soft: string
  /** 胶囊 / 清单行的底 */
  box: string
  /** 人像后面的底色（抠像底 / 画面没盖住的地方） */
  faceBack: string
  /** 投影色（rgba 前缀，后面拼透明度） */
  shadow: string
  dark: boolean
  /** 强调色实心块上的字色（不写 = 白；强调色很亮的深色主题用深色字） */
  onAccent?: string
}

const onAccent = (th: Theme): string => th.onAccent ?? '#ffffff'

export const TALK_THEMES: Readonly<Record<string, Theme>> = {
  cream: { name: '奶油米', bg: '#ede2d4', bg2: '#e3d3c1', card: '#f8f0e6', card2: '#f6e3d1', ink: '#3d2a1e', muted: '#8b6f5a', line: '#dccab6', accent: '#c0683b', soft: 'rgba(226,150,100,0.32)', box: '#fcf7f1', faceBack: '#e8dacb', shadow: 'rgba(84,56,32,', dark: false },
  peach: { name: '蜜桃杏', bg: '#f0dccb', bg2: '#e8cdb8', card: '#fae9dc', card2: '#f7dcc8', ink: '#43281b', muted: '#94705c', line: '#e3c4ac', accent: '#d0603a', soft: 'rgba(236,140,100,0.3)', box: '#fdf4ec', faceBack: '#efd5c1', shadow: 'rgba(96,52,28,', dark: false },
  sage: { name: '鼠尾草绿', bg: '#e0e5d8', bg2: '#d4dbc9', card: '#f3f4ec', card2: '#e8ecdf', ink: '#2c3527', muted: '#6f7b66', line: '#cdd4c2', accent: '#5c8a52', soft: 'rgba(122,170,108,0.3)', box: '#f9faf5', faceBack: '#dde3d3', shadow: 'rgba(40,56,32,', dark: false },
  sky: { name: '雾霾蓝', bg: '#dde5ee', bg2: '#d0dae6', card: '#f3f6fa', card2: '#e7eef6', ink: '#1f2f42', muted: '#66778b', line: '#c9d5e2', accent: '#3a73b5', soft: 'rgba(96,150,214,0.28)', box: '#f9fbfd', faceBack: '#d9e3ee', shadow: 'rgba(28,44,68,', dark: false },
  mono: { name: '黑白红', bg: '#e5e5e2', bg2: '#d9d9d5', card: '#fafaf8', card2: '#f0f0ed', ink: '#1c1c1e', muted: '#6c6c70', line: '#d6d6d2', accent: '#e2522f', soft: 'rgba(240,120,80,0.28)', box: '#ffffff', faceBack: '#e3e3df', shadow: 'rgba(0,0,0,', dark: false },
  night: { name: '深夜', bg: '#17181d', bg2: '#202128', card: '#25262e', card2: '#2c2d36', ink: '#f1ece4', muted: '#a29d95', line: '#3b3c46', accent: '#f0b25a', soft: 'rgba(240,178,90,0.25)', box: '#2f3039', faceBack: '#34353f', shadow: 'rgba(0,0,0,', dark: true, onAccent: '#1d1d22' },
  // ── 题材模板的配色（talkCardTopics.ts） ──
  lab: { name: '科普·实验蓝', bg: '#e3ecf3', bg2: '#d5e2ec', card: '#f7fafc', card2: '#eaf2f8', ink: '#16304a', muted: '#5f7489', line: '#cbd9e6', accent: '#1f7ae0', soft: 'rgba(60,140,230,0.22)', box: '#ffffff', faceBack: '#dbe6f0', shadow: 'rgba(20,44,72,', dark: false },
  press: { name: '时政·报纸红', bg: '#e6e2da', bg2: '#dad5cb', card: '#fbfaf7', card2: '#f3f0ea', ink: '#1a1a1a', muted: '#6b6660', line: '#d9d4cb', accent: '#c8102e', soft: 'rgba(200,16,46,0.16)', box: '#ffffff', faceBack: '#e4e0d8', shadow: 'rgba(30,24,18,', dark: false },
  chalk: { name: '讲解·黑板', bg: '#1f3a32', bg2: '#18302a', card: '#27463d', card2: '#2c4e44', ink: '#f3f1e7', muted: '#a9bfb5', line: '#3f6156', accent: '#f5d76e', soft: 'rgba(245,215,110,0.22)', box: '#2f5248', faceBack: '#355a4f', shadow: 'rgba(0,0,0,', dark: true, onAccent: '#1f3a32' },
  rose: { name: '美妆·豆沙粉', bg: '#efd9d6', bg2: '#e6cbc7', card: '#fbefed', card2: '#f7e2df', ink: '#4a2730', muted: '#9a6f78', line: '#e8cfcc', accent: '#c2456b', soft: 'rgba(214,92,128,0.24)', box: '#fff7f6', faceBack: '#f0d8d5', shadow: 'rgba(96,40,52,', dark: false },
  camel: { name: '穿搭·驼色', bg: '#e2d6c6', bg2: '#d6c7b3', card: '#f6f0e7', card2: '#efe5d7', ink: '#2b2420', muted: '#7f7064', line: '#ddd0bf', accent: '#8c5a33', soft: 'rgba(160,110,70,0.22)', box: '#fbf8f3', faceBack: '#e5dacb', shadow: 'rgba(60,44,30,', dark: false },
  ledger: { name: '财经·藏青金', bg: '#e1e4e8', bg2: '#d4d9df', card: '#f8f9fb', card2: '#eef1f5', ink: '#14233a', muted: '#5d6b7d', line: '#d3d9e1', accent: '#c08a1e', soft: 'rgba(214,160,40,0.22)', box: '#ffffff', faceBack: '#dde2e8', shadow: 'rgba(20,30,48,', dark: false },
  cyber: { name: '数码·暗夜青', bg: '#0f141b', bg2: '#141b24', card: '#1a222d', card2: '#1f2935', ink: '#e8f1f8', muted: '#8ea0b2', line: '#2d3a48', accent: '#2ee6d6', soft: 'rgba(46,230,214,0.18)', box: '#222c38', faceBack: '#283442', shadow: 'rgba(0,0,0,', dark: true, onAccent: '#0f141b' },
  butter: { name: '美食·黄油橙', bg: '#f1e3c4', bg2: '#e8d6b0', card: '#fdf6e6', card2: '#f9ecd2', ink: '#3e2a14', muted: '#8f7454', line: '#ead9b8', accent: '#e2661f', soft: 'rgba(240,130,50,0.25)', box: '#fffaf0', faceBack: '#f0e0bf', shadow: 'rgba(90,60,20,', dark: false },
  // ── 装饰风格用的配色（talkCardDecor.ts） ──
  mint: { name: '薄荷绿', bg: '#d9efe6', bg2: '#cbe7db', card: '#f4fbf8', card2: '#e8f6f0', ink: '#1f3b33', muted: '#5f8077', line: '#c7e2d7', accent: '#2f9e7e', soft: 'rgba(60,180,140,0.22)', box: '#ffffff', faceBack: '#d4ece2', shadow: 'rgba(20,60,48,', dark: false },
  lavender: { name: '香芋紫', bg: '#e6def2', bg2: '#dad0ea', card: '#f8f5fc', card2: '#efe9f8', ink: '#33284a', muted: '#7a6e92', line: '#ddd3ec', accent: '#8a5cc7', soft: 'rgba(150,100,210,0.22)', box: '#ffffff', faceBack: '#e3dbf0', shadow: 'rgba(50,30,80,', dark: false },
  lemon: { name: '柠檬黄', bg: '#f6ecb8', bg2: '#f0e19c', card: '#fffbea', card2: '#fff4cf', ink: '#3a3010', muted: '#857a4a', line: '#efe2a8', accent: '#d69a00', soft: 'rgba(240,190,30,0.28)', box: '#ffffff', faceBack: '#f5e9b5', shadow: 'rgba(90,70,10,', dark: false, onAccent: '#3a3010' },
  coral: { name: '珊瑚橘', bg: '#f6d6cc', bg2: '#efc6b9', card: '#fff4f0', card2: '#ffe8e0', ink: '#4a2219', muted: '#9a6a5e', line: '#f0d0c6', accent: '#e8603c', soft: 'rgba(240,110,70,0.24)', box: '#ffffff', faceBack: '#f5d5cb', shadow: 'rgba(100,40,24,', dark: false },
  navy: { name: '海军蓝', bg: '#16233f', bg2: '#1b2a4a', card: '#1f2f52', card2: '#25365c', ink: '#eef2fa', muted: '#9aa8c4', line: '#334670', accent: '#ffcf5a', soft: 'rgba(255,207,90,0.22)', box: '#2a3b63', faceBack: '#2c3d66', shadow: 'rgba(0,0,0,', dark: true, onAccent: '#16233f' },
  retro: { name: '复古橙', bg: '#efdcc0', bg2: '#e6cfac', card: '#fbf1e1', card2: '#f6e6cc', ink: '#3b2414', muted: '#8b6a4f', line: '#e6d2b4', accent: '#d9572b', soft: 'rgba(217,87,43,0.22)', box: '#fffaf2', faceBack: '#ecd9bd', shadow: 'rgba(80,46,20,', dark: false },
  ink: { name: '水墨', bg: '#e9e6df', bg2: '#dedad1', card: '#f7f5f0', card2: '#efece5', ink: '#1e1e1e', muted: '#6e6a63', line: '#d8d4cb', accent: '#a6262a', soft: 'rgba(166,38,42,0.16)', box: '#fbfaf7', faceBack: '#e4e1d9', shadow: 'rgba(30,26,20,', dark: false },
  blush: { name: '樱花粉', bg: '#f8dfe6', bg2: '#f2d0da', card: '#fff6f8', card2: '#ffeaf0', ink: '#4b2433', muted: '#a06f80', line: '#f3d4dd', accent: '#e2577f', soft: 'rgba(232,90,130,0.22)', box: '#ffffff', faceBack: '#f7dbe3', shadow: 'rgba(110,40,60,', dark: false },
  // 火花海报（装饰风格 spark）：卡片天蓝 ↔ 正红换着来，格子是白色小卡，黑字红强调
  spark: { name: '火花·红蓝', bg: '#fbfaf6', bg2: '#f1efe8', card: '#8ccbee', card2: '#e8173f', ink: '#141414', muted: '#55555c', line: '#d9d9d9', accent: '#e8173f', soft: 'rgba(232,23,63,0.18)', box: '#eef7fd', faceBack: '#d6ecfa', shadow: 'rgba(20,20,20,', dark: false }
}

export const TALK_THEME_OPTIONS: Array<[string, string]> = Object.entries(TALK_THEMES).map(([k, v]) => [k, v.name])

/** 实拍：怎么和主题色合（multiply = 白纸类，按主题色着色；none = 本身就有颜色的牛皮纸 / 软木），平铺的放大倍数（按 1080 短边） */
const REAL_TEX: Readonly<Record<string, { mode: 'multiply' | 'none'; scale: number; name: string }>> = {
  paper: { mode: 'multiply', scale: 0.9, name: '实拍·纸' },
  linen: { mode: 'multiply', scale: 0.55, name: '实拍·亚麻布' },
  felt: { mode: 'multiply', scale: 0.6, name: '实拍·毛毡' },
  plaster: { mode: 'multiply', scale: 0.8, name: '实拍·石膏墙' },
  crumple: { mode: 'multiply', scale: 1.2, name: '实拍·皱纹纸' },
  concrete: { mode: 'multiply', scale: 0.8, name: '实拍·水泥' },
  kraft: { mode: 'none', scale: 0.8, name: '实拍·牛皮纸' },
  cardboard: { mode: 'none', scale: 0.7, name: '实拍·瓦楞纸板' },
  cork: { mode: 'none', scale: 0.6, name: '实拍·软木' }
}
const PROC_TEX: Array<[string, string]> = [
  ['fiber', '程序·纸纤维'],
  ['grain', '程序·细颗粒'],
  ['dots', '程序·点阵'],
  ['grid', '程序·方格'],
  ['plain', '程序·纯色渐变']
]
export const TALK_TEXTURE_OPTIONS: Array<[string, string]> = [...Object.keys(TALK_REAL_TEXTURES).map((k): [string, string] => [k, REAL_TEX[k]?.name ?? k]), ...PROC_TEX]

export const TALK_FONT_OPTIONS: Array<[string, string]> = [
  ['sans', '思源黑体'],
  ['serif', '思源宋体'],
  ['douyin', '抖音美好体'],
  ['kuaile', '站酷快乐体'],
  ['marker', '霞鹜漫黑（手写感）']
]

// ── 实拍纹理：引擎给图（解好了给图；还在解码给 'pending'；读不到给 null） ──

type ImageLookup = (path: string) => CanvasImageSource | 'pending' | null
let imageLookup: ImageLookup = () => null

export function setTalkCardImageLookup(lookup: ImageLookup): void {
  imageLookup = lookup
}

// ── 小工具 ────────────────────────────────────────────────────────────

const clamp = (v: number, a: number, b: number): number => Math.min(b, Math.max(a, v))
const clamp01 = (v: number): number => clamp(v, 0, 1)
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t
const easeOutCubic = (t: number): number => 1 - (1 - clamp01(t)) ** 3
function easeOutBack(t: number): number {
  const c1 = 1.6
  const p = clamp01(t) - 1
  return 1 + (c1 + 1) * p * p * p + c1 * p * p
}

function makeCanvas(w: number, h: number): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null
  const c = document.createElement('canvas')
  c.width = Math.max(1, Math.round(w))
  c.height = Math.max(1, Math.round(h))
  return c
}

function mulberry(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function hexRgb(hex: string): [number, number, number] {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim())
  if (!m) return [128, 128, 128]
  const n = Number.parseInt(m[1], 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

function mix(a: string, b: string, t: number): string {
  const x = hexRgb(a)
  const y = hexRgb(b)
  const c = (i: number): number => Math.round(lerp(x[i], y[i], clamp01(t)))
  return `rgb(${c(0)},${c(1)},${c(2)})`
}

function rrPath(ctx: Ctx, x: number, y: number, w: number, h: number, r: number): void {
  const rr = Math.max(0, Math.min(r, w / 2, h / 2))
  ctx.beginPath()
  ctx.moveTo(x + rr, y)
  ctx.arcTo(x + w, y, x + w, y + h, rr)
  ctx.arcTo(x + w, y + h, x, y + h, rr)
  ctx.arcTo(x, y + h, x, y, rr)
  ctx.arcTo(x, y, x + w, y, rr)
  ctx.closePath()
}

/** 人像形状（四角椭圆半径）：顺时针画，和 rect() 同向 —— 抠像时两块并起来裁切（nonzero 规则下是并集） */
function shapePath(ctx: Ctx, g: FaceGeom, begin = true): void {
  const cr = (i: number): { rx: number; ry: number } => ({ rx: clamp(g.r[i].rx, 0, g.w / 2), ry: clamp(g.r[i].ry, 0, g.h / 2) })
  const tl = cr(0)
  const tr = cr(1)
  const br = cr(2)
  const bl = cr(3)
  if (begin) ctx.beginPath()
  ctx.moveTo(g.x + tl.rx, g.y)
  ctx.lineTo(g.x + g.w - tr.rx, g.y)
  ctx.ellipse(g.x + g.w - tr.rx, g.y + tr.ry, tr.rx, tr.ry, 0, -Math.PI / 2, 0)
  ctx.lineTo(g.x + g.w, g.y + g.h - br.ry)
  ctx.ellipse(g.x + g.w - br.rx, g.y + g.h - br.ry, br.rx, br.ry, 0, 0, Math.PI / 2)
  ctx.lineTo(g.x + bl.rx, g.y + g.h)
  ctx.ellipse(g.x + bl.rx, g.y + g.h - bl.ry, bl.rx, bl.ry, 0, Math.PI / 2, Math.PI)
  ctx.lineTo(g.x, g.y + tl.ry)
  ctx.ellipse(g.x + tl.rx, g.y + tl.ry, tl.rx, tl.ry, 0, Math.PI, Math.PI * 1.5)
  ctx.closePath()
}

// ── 文字：逐字（带 **强调**）折行、按框找最大字号 ─────────────────────────

type G = { ch: string; a: boolean }

function parseMarkup(text: string): G[] {
  const out: G[] = []
  let accent = false
  for (let i = 0; i < text.length;) {
    if (text.startsWith('**', i)) {
      accent = !accent
      i += 2
      continue
    }
    const ch = String.fromCodePoint(text.codePointAt(i) ?? 32)
    if (ch !== '\n' && ch !== '\r') out.push({ ch, a: accent })
    else out.push({ ch: '\n', a: accent })
    i += ch.length
  }
  return out
}

const CJK = /[\u2E80-\u9FFF\uF900-\uFAFF\uFF00-\uFFEF\u3000-\u303F]/
/** 不能出现在行首的标点（放不下时挂在上一行行尾） */
const NO_HEAD = /^[，。！？、；：,.!?;:）」』】》〉…—~～%）’”]$/

function tokenize(gs: G[]): G[][] {
  const out: G[][] = []
  let cur: G[] = []
  const flush = (): void => {
    if (cur.length) out.push(cur)
    cur = []
  }
  for (const g of gs) {
    if (g.ch === '\n') {
      flush()
      out.push([g])
    } else if (/\s/.test(g.ch)) {
      flush()
      out.push([g])
    } else if (CJK.test(g.ch)) {
      flush()
      out.push([g])
    } else {
      if (cur.length && cur[cur.length - 1].a !== g.a) flush()
      cur.push(g)
    }
  }
  flush()
  return out
}

const widthCache = new Map<string, number>()
function textWidth(ctx: Ctx, s: string): number {
  const key = `${ctx.font}\u0000${s}`
  const hit = widthCache.get(key)
  if (hit !== undefined) return hit
  const w = ctx.measureText(s).width
  if (widthCache.size > 6000) widthCache.clear()
  widthCache.set(key, w)
  return w
}
const tokText = (tok: G[]): string => tok.map((g) => g.ch).join('')

/** 贪心折行：中文按字、英文按词；行首标点挂到上一行；太长的英文词按字母拆 */
function wrapGlyphs(ctx: Ctx, gs: G[], maxW: number): G[][] {
  const lines: G[][] = []
  let line: G[] = []
  let lw = 0
  const push = (): void => {
    while (line.length && /\s/.test(line[line.length - 1].ch)) line.pop()
    lines.push(line)
    line = []
    lw = 0
  }
  for (let tok of tokenize(gs)) {
    if (tok[0].ch === '\n') {
      push()
      continue
    }
    if (!line.length && /\s/.test(tok[0].ch)) continue
    let w = textWidth(ctx, tokText(tok))
    if (w > maxW && tok.length > 1) {
      // 超长英文词：按字母拆成几段
      for (const g of tok) {
        const gw = textWidth(ctx, g.ch)
        if (line.length && lw + gw > maxW) push()
        line.push(g)
        lw += gw
      }
      continue
    }
    if (line.length && lw + w > maxW) {
      if (NO_HEAD.test(tokText(tok)) && lw + w <= maxW * 1.08) {
        line.push(...tok)
        lw += w
        continue
      }
      push()
      if (/\s/.test(tok[0].ch)) continue
      tok = [...tok]
      w = textWidth(ctx, tokText(tok))
    }
    line.push(...tok)
    lw += w
  }
  if (line.length) push()
  return lines.filter((l, i) => l.length || i < lines.length - 1)
}

type Fit = { size: number; lines: G[][]; lineH: number }

/**
 * 折成几行之后把各行拉匀：同样的行数里找最窄的折行宽度（不会出现「一行很长、下一行只剩一两个字」）。
 * ctx.font 要已经是最终字号。
 */
function balanceLines(ctx: Ctx, gs: G[], maxW: number, lines: G[][]): G[][] {
  if (lines.length < 2) return lines
  // 两行、句子里有逗号顿号：优先在标点后面断（「我是小美，/ 做了八年彩妆师」，不拆「做了」）
  if (lines.length === 2 && !gs.some((g) => g.ch === '\n')) {
    let pick: { a: G[]; b: G[]; score: number } | null = null
    gs.forEach((g, i) => {
      const space = /\s/.test(g.ch)
      if (i === 0 || i >= gs.length - 1 || (!space && !/^[，,、；;：:]$/.test(g.ch))) return
      // 空格（字幕里分开两个短语的那种）断在空格处、空格不要；中文标点留在上一行行尾
      if (space && !CJK.test(gs[i - 1].ch) && !CJK.test(gs[i + 1].ch)) return
      const a = gs.slice(0, space ? i : i + 1)
      const b = gs.slice(i + 1)
      while (b.length && /\s/.test(b[0].ch)) b.shift()
      if (!b.length) return
      const wa = textWidth(ctx, tokText(a))
      const wb = textWidth(ctx, tokText(b))
      if (wa > maxW || wb > maxW || Math.min(wa, wb) < Math.max(wa, wb) * 0.3) return
      const score = Math.abs(wa - wb)
      if (!pick || score < pick.score) pick = { a, b, score }
    })
    const chosen = pick as { a: G[]; b: G[]; score: number } | null
    if (chosen) return [chosen.a, chosen.b]
  }
  let lo = maxW * 0.45
  let hi = maxW
  let best = lines
  for (let i = 0; i < 7; i += 1) {
    const mid = (lo + hi) / 2
    const next = wrapGlyphs(ctx, gs, mid)
    if (next.length <= lines.length) {
      hi = mid
      best = next
    } else lo = mid
  }
  return best
}

/**
 * 在 maxW × maxH 里放得下的最大字号（max..min 之间二分），最多 maxLines 行；
 * 最小字号还放不下就截到 maxLines 行、末尾加省略号（文字永远不出格）。balance = 折行后各行拉匀。
 */
function fitText(ctx: Ctx, text: string, maxW: number, maxH: number, o: { max: number; min: number; maxLines: number; lineH: number; family: string; weight: number; balance?: boolean }): Fit {
  const gs = parseMarkup(text.trim())
  const at = (size: number): G[][] => {
    ctx.font = fontString({ family: o.family, size, weight: o.weight })
    return wrapGlyphs(ctx, gs, maxW)
  }
  const ok = (size: number, lines: G[][]): boolean => lines.length <= o.maxLines && lines.length * size * o.lineH <= maxH + 0.5
  const done = (size: number, lines: G[][]): Fit => {
    if (!o.balance || lines.length < 2) return { size, lines, lineH: o.lineH }
    ctx.font = fontString({ family: o.family, size, weight: o.weight })
    return { size, lines: balanceLines(ctx, gs, maxW, lines), lineH: o.lineH }
  }
  let hi = Math.max(o.min, o.max)
  let lo = Math.max(1, Math.min(o.min, hi))
  let best = at(hi)
  if (ok(hi, best)) return done(hi, best)
  best = at(lo)
  if (!ok(lo, best)) {
    // 最小字号也放不下：按高度能放几行就留几行，最后一行截短加省略号
    const rows = Math.max(1, Math.min(o.maxLines, Math.floor(maxH / (lo * o.lineH))))
    const lines = best.slice(0, rows)
    if (best.length > rows && lines.length) {
      const last = [...lines[lines.length - 1]]
      ctx.font = fontString({ family: o.family, size: lo, weight: o.weight })
      while (last.length > 1 && textWidth(ctx, `${tokText(last)}…`) > maxW) last.pop()
      last.push({ ch: '…', a: false })
      lines[lines.length - 1] = last
    }
    return { size: lo, lines, lineH: o.lineH }
  }
  for (let i = 0; i < 9; i += 1) {
    const mid = (lo + hi) / 2
    const lines = at(mid)
    if (ok(mid, lines)) {
      lo = mid
      best = lines
    } else hi = mid
  }
  return done(lo, best)
}

/** 一行：按强调分段画；highlight = 强调段先画马克笔底（hl = 底条画出来的比例 0..1） */
function drawLine(ctx: Ctx, line: G[], x: number, cy: number, size: number, align: 'left' | 'center', o: { ink: string; accent: string; soft?: string; hl?: number }): number {
  const segs: Array<{ text: string; a: boolean; w: number }> = []
  for (const g of line) {
    const last = segs[segs.length - 1]
    if (last && last.a === g.a) last.text += g.ch
    else segs.push({ text: g.ch, a: g.a, w: 0 })
  }
  let total = 0
  for (const s of segs) {
    s.w = textWidth(ctx, s.text)
    total += s.w
  }
  let cur = align === 'center' ? x - total / 2 : x
  ctx.textBaseline = 'middle'
  ctx.textAlign = 'left'
  if (o.soft && (o.hl ?? 1) > 0) {
    let hx = cur
    for (const s of segs) {
      if (s.a) {
        ctx.fillStyle = o.soft
        ctx.fillRect(hx - size * 0.04, cy + size * 0.02, (s.w + size * 0.08) * clamp01(o.hl ?? 1), size * 0.42)
      }
      hx += s.w
    }
  }
  for (const s of segs) {
    ctx.fillStyle = s.a ? o.accent : o.ink
    ctx.fillText(s.text, cur, cy)
    cur += s.w
  }
  return total
}

// ── 背景 + 卡片（缓存：每帧只贴一次大图） ─────────────────────────────

type Style = {
  S: number
  k: number
  theme: Theme
  themeKey: string
  texture: string
  texPath: string
  font: string
  labels: 'zh' | 'en' | 'none'
  subtitles: boolean
  subScale: number
  ruled: boolean
  tintShift: boolean
  trans: number
  shadow: number
  /** 题材模板（小标题的措辞、演示用的方案） */
  topic: TalkTopic
  labelStyle: TalkLabelStyle
  /** 装饰风格（talkCardDecor.ts）和每一项实际用的样式（效果条上单项改过的优先） */
  decor: TalkDecor
  bgPat: TalkBgPattern
  frame: TalkFrameStyle
  gap: TalkGapStyle
  free: TalkFreeStyle
  border: TalkBorderStyle
  /** 海报版（装饰风格的 look = poster）：头带 / 脚带背景、每个格子一张小卡 */
  poster: boolean
  posterText: PosterText
}

const LABEL_STYLES: readonly TalkLabelStyle[] = ['line', 'block', 'tag', 'dot']

/** 单项装饰：效果条上选了具体的用具体的，auto / 没选跟着装饰风格 */
function decorPick<T extends string>(values: MotionValues, key: string, list: readonly T[], own: T): T {
  const v = strParam(values, key, 'auto')
  return list.find((x) => x === v) ?? own
}

/** 配色 / 纹理 / 字体：效果条上写了就用写的；没写或 auto = 跟着题材模板（老工程没有 topic = 口播模板 = 奶油米 / 纸 / 黑体，和以前一样） */
function styleOf(values: MotionValues, W: number, H: number): Style {
  const S = Math.max(1, Math.min(W, H))
  const topic = talkTopic(strParam(values, 'topic', 'talk'))
  const decor = talkDecor(strParam(values, 'decor', 'none'))
  const pick = (key: string, own: string): string => {
    const v = strParam(values, key, 'auto')
    return v && v !== 'auto' ? v : own
  }
  // 配色 / 纹理 / 字体：效果条上点名的 > 装饰风格的 > 题材模板的
  const themeRaw = pick('theme', decor.theme || topic.theme)
  const themeKey = TALK_THEMES[themeRaw] ? themeRaw : TALK_THEMES[topic.theme] ? topic.theme : 'cream'
  const lab = strParam(values, 'labels', 'zh')
  const ls = strParam(values, 'labelStyle', 'auto')
  const fontRaw = pick('font', decor.font || topic.font)
  return {
    S,
    k: S / 1080,
    theme: TALK_THEMES[themeKey] as Theme,
    themeKey,
    topic,
    labelStyle: LABEL_STYLES.find((x) => x === ls) ?? topic.labelStyle,
    decor,
    bgPat: decorPick(values, 'bgPattern', TALK_BG_PATTERNS, decor.bg),
    frame: decorPick(values, 'frameStyle', TALK_FRAME_STYLES, decor.frame),
    gap: decorPick(values, 'gapStyle', TALK_GAP_STYLES, decor.gap),
    free: decorPick(values, 'freeStyle', TALK_FREE_STYLES, decor.free),
    border: decorPick(values, 'borderStyle', TALK_BORDER_STYLES, decor.border),
    texture: pick('texture', decor.texture || topic.texture),
    texPath: talkCardImagePaths(values as Record<string, unknown>)[0] ?? '',
    font: TALK_FONT_OPTIONS.some(([k]) => k === fontRaw) ? fontRaw : 'sans',
    labels: lab === 'en' || lab === 'none' ? lab : 'zh',
    subtitles: boolParam(values, 'subtitles', true),
    subScale: clamp(numParam(values, 'subScale', 1), 0.6, 1.6),
    ruled: boolParam(values, 'ruled', true),
    tintShift: boolParam(values, 'tint', true),
    trans: clamp(numParam(values, 'trans', 0.6), 0.2, 1.5),
    shadow: clamp(numParam(values, 'shadow', 0.6), 0, 1),
    poster: decor.look === 'poster',
    posterText: posterTextOf(values)
  }
}

/** 海报版头带 / 脚带上的字：效果条上写了用写的（posterTitle / posterBadge / posterFoot / posterTags 逗号分开），没写用默认 */
function posterTextOf(values: MotionValues): PosterText {
  const s = (key: string, own: string, max: number): string => {
    const v = strParam(values, key, '').trim()
    return (v || own).slice(0, max)
  }
  const tags = strParam(values, 'posterTags', '')
    .split(/[,，、/|]/)
    .map((x) => x.trim())
    .filter(Boolean)
    .slice(0, 6)
  return {
    title: s('posterTitle', POSTER_DEFAULT.title, 14),
    badge: s('posterBadge', POSTER_DEFAULT.badge, 10),
    foot: s('posterFoot', POSTER_DEFAULT.foot, 16),
    tags: tags.length ? tags : POSTER_DEFAULT.tags
  }
}

const tileCache = new Map<string, HTMLCanvasElement>()

/** 可平铺的纸纹（周期值噪声的斑驳 + 细颗粒 + 纤维），base 是底色 */
function paperTile(base: string, fibers: boolean, seed: number): HTMLCanvasElement | null {
  const key = `${base}|${fibers ? 1 : 0}|${seed}`
  const hit = tileCache.get(key)
  if (hit) return hit
  const N = 512
  const c = makeCanvas(N, N)
  const ctx = c?.getContext('2d', { willReadFrequently: true })
  if (!c || !ctx) return null
  const rnd = mulberry(seed)
  const lattice = (cells: number): Float32Array => {
    const a = new Float32Array(cells * cells)
    for (let i = 0; i < a.length; i += 1) a[i] = rnd()
    return a
  }
  const octs = [8, 16, 32].map((cells) => ({ cells, v: lattice(cells) }))
  const smooth = (t: number): number => t * t * (3 - 2 * t)
  const noiseAt = (x: number, y: number, o: { cells: number; v: Float32Array }): number => {
    const fx = (x / N) * o.cells
    const fy = (y / N) * o.cells
    const x0 = Math.floor(fx)
    const y0 = Math.floor(fy)
    const tx = smooth(fx - x0)
    const ty = smooth(fy - y0)
    const v = (ix: number, iy: number): number => o.v[(((iy % o.cells) + o.cells) % o.cells) * o.cells + (((ix % o.cells) + o.cells) % o.cells)]
    return lerp(lerp(v(x0, y0), v(x0 + 1, y0), tx), lerp(v(x0, y0 + 1), v(x0 + 1, y0 + 1), tx), ty)
  }
  const [br, bg, bb] = hexRgb(base)
  const img = ctx.createImageData(N, N)
  for (let y = 0; y < N; y += 1) {
    for (let x = 0; x < N; x += 1) {
      const m = noiseAt(x, y, octs[0]) * 0.5 + noiseAt(x, y, octs[1]) * 0.32 + noiseAt(x, y, octs[2]) * 0.18 - 0.5
      const g = rnd() - 0.5
      const f = 1 + m * 0.07 + g * 0.045
      const i = (y * N + x) * 4
      img.data[i] = clamp(br * f, 0, 255)
      img.data[i + 1] = clamp(bg * f, 0, 255)
      img.data[i + 2] = clamp(bb * f, 0, 255)
      img.data[i + 3] = 255
    }
  }
  ctx.putImageData(img, 0, 0)
  if (fibers) {
    ctx.lineCap = 'round'
    for (let n = 0; n < 160; n += 1) {
      const x = rnd() * N
      const y = rnd() * N
      const len = 14 + rnd() * 46
      const ang = rnd() * Math.PI * 2
      const bend = (rnd() - 0.5) * len * 0.6
      const light = rnd() > 0.45
      ctx.strokeStyle = light ? `rgba(255,255,255,${0.1 + rnd() * 0.12})` : `rgba(60,40,20,${0.04 + rnd() * 0.06})`
      ctx.lineWidth = 0.6 + rnd() * 0.9
      for (const ox of [-N, 0, N]) {
        for (const oy of [-N, 0, N]) {
          const sx = x + ox
          const sy = y + oy
          if (sx < -len || sx > N + len || sy < -len || sy > N + len) continue
          ctx.beginPath()
          ctx.moveTo(sx, sy)
          ctx.quadraticCurveTo(sx + Math.cos(ang) * len * 0.5 - Math.sin(ang) * bend, sy + Math.sin(ang) * len * 0.5 + Math.cos(ang) * bend, sx + Math.cos(ang) * len, sy + Math.sin(ang) * len)
          ctx.stroke()
        }
      }
    }
  }
  if (tileCache.size > 12) releaseCards(tileCache)
  tileCache.set(key, c)
  return c
}

/** 卡片上叠的那层很淡的颗粒（中灰，正片叠底） */
function grainTile(): HTMLCanvasElement | null {
  const hit = tileCache.get('grain')
  if (hit) return hit
  const N = 256
  const c = makeCanvas(N, N)
  const ctx = c?.getContext('2d', { willReadFrequently: true })
  if (!c || !ctx) return null
  const rnd = mulberry(7)
  const img = ctx.createImageData(N, N)
  for (let i = 0; i < N * N; i += 1) {
    const v = 200 + (rnd() - 0.5) * 70
    img.data[i * 4] = v
    img.data[i * 4 + 1] = v
    img.data[i * 4 + 2] = v
    img.data[i * 4 + 3] = 255
  }
  ctx.putImageData(img, 0, 0)
  tileCache.set('grain', c)
  return c
}

function fillPattern(ctx: Ctx, tile: CanvasImageSource, x: number, y: number, w: number, h: number, scale: number): void {
  const pat = ctx.createPattern(tile, 'repeat')
  if (!pat) return
  if (typeof pat.setTransform === 'function' && typeof DOMMatrix !== 'undefined') pat.setTransform(new DOMMatrix().scale(scale, scale))
  ctx.fillStyle = pat
  ctx.fillRect(x, y, w, h)
}

/**
 * 底图缓存：预览和导出在同一个页面里、画幅不同，各留一张（最多三张），不会每帧互相顶掉重画。
 */
const bgCache = new Map<string, HTMLCanvasElement>()

/** 纹理底 + 卡片（投影、底色、纸面颗粒、描边）画进一张缓存图；实拍纹理没好时用程序纸纹 */
function paintBack(dest: Ctx, W: number, H: number, fr: CardFrame, st: Style): void {
  const real = st.texPath ? REAL_TEX[st.texture] : undefined
  const img = real && st.texPath ? imageLookup(st.texPath) : null
  const ready = img && img !== 'pending' ? img : null
  const draw = (ctx: Ctx): void => drawBackground(ctx, W, H, fr, st, ready)
  paintSection(dest, { id: 'card-bg', name: st.poster ? '海报' : '卡片底图' }, draw, () => backgroundOf(W, H, st, !!ready, draw))
}
function backgroundOf(W: number, H: number, st: Style, ready: boolean, draw: (ctx: Ctx) => void): HTMLCanvasElement | null {
  const key = JSON.stringify([W, H, st.themeKey, st.texture, ready && st.texPath, st.shadow, st.bgPat, st.decor.key, st.poster && st.posterText])
  const hit = bgCache.get(key)
  if (hit) return hit
  const c = makeCanvas(W, H)
  const ctx = c?.getContext('2d', { willReadFrequently: true })
  if (!c || !ctx) return null
  draw(ctx)
  return keepCard(bgCache, key, c)
}
function drawBackground(ctx: Ctx, W: number, H: number, fr: CardFrame, st: Style, ready: CanvasImageSource | null): void {
  const real = st.texPath ? REAL_TEX[st.texture] : undefined
  const th = st.theme
  if (st.poster) {
    // 海报版：头带 / 脚带的整张背景 + 卡片硬投影和底色（卡片描边每帧在 overlayOf 里贴）
    paintPosterBackground(ctx, W, H, fr, th, st.posterText)
    paintPosterCard(ctx, fr, th.card)
    return
  }
  const S = fr.S
  // 底色 + 纹理
  const g = ctx.createLinearGradient(0, 0, W, H)
  g.addColorStop(0, th.bg)
  g.addColorStop(1, th.bg2)
  ctx.fillStyle = g
  ctx.fillRect(0, 0, W, H)
  if (ready && real) {
    ctx.save()
    fillPattern(ctx, ready, 0, 0, W, H, real.scale * (S / 1080))
    if (real.mode === 'multiply') {
      ctx.globalCompositeOperation = 'multiply'
      ctx.fillStyle = th.bg
      ctx.fillRect(0, 0, W, H)
    } else if (th.dark) {
      ctx.globalCompositeOperation = 'multiply'
      ctx.fillStyle = 'rgba(40,40,48,0.85)'
      ctx.fillRect(0, 0, W, H)
    }
    ctx.restore()
  } else if (st.texture === 'dots' || st.texture === 'grid') {
    ctx.save()
    ctx.strokeStyle = th.dark ? 'rgba(255,255,255,0.06)' : 'rgba(80,60,40,0.12)'
    ctx.fillStyle = th.dark ? 'rgba(255,255,255,0.08)' : 'rgba(80,60,40,0.16)'
    const step = S * (st.texture === 'dots' ? 0.032 : 0.045)
    ctx.lineWidth = Math.max(1, S / 1080)
    if (st.texture === 'dots') {
      for (let y = step / 2; y < H; y += step) for (let x = step / 2; x < W; x += step) ctx.fillRect(x - S * 0.0022, y - S * 0.0022, S * 0.0044, S * 0.0044)
    } else {
      ctx.beginPath()
      for (let x = step; x < W; x += step) {
        ctx.moveTo(Math.round(x) + 0.5, 0)
        ctx.lineTo(Math.round(x) + 0.5, H)
      }
      for (let y = step; y < H; y += step) {
        ctx.moveTo(0, Math.round(y) + 0.5)
        ctx.lineTo(W, Math.round(y) + 0.5)
      }
      ctx.stroke()
    }
    ctx.restore()
  } else if (st.texture !== 'plain') {
    const tile = paperTile(th.bg, st.texture !== 'grain', 11)
    if (tile) {
      ctx.save()
      ctx.globalAlpha = st.texture === 'grain' ? 0.9 : 1
      fillPattern(ctx, tile, 0, 0, W, H, Math.max(0.5, S / 1080))
      ctx.restore()
    }
  }
  // 装饰风格的背景花纹（卡片外；卡片边框带里那一圈在 overlayOf 里另画）
  if (st.bgPat !== 'none') paintSection(ctx, { id: 'card-bg-pattern', name: '背景花纹' }, surface =>
    paintBgPattern(surface, 0, 0, W, H, S, st.bgPat, th, st.decor.colors, 1))
  // 暗角
  const vg = ctx.createRadialGradient(W / 2, H / 2, S * 0.2, W / 2, H / 2, Math.hypot(W, H) * 0.62)
  vg.addColorStop(0, 'rgba(0,0,0,0)')
  vg.addColorStop(1, th.dark ? 'rgba(0,0,0,0.35)' : 'rgba(70,45,25,0.12)')
  ctx.fillStyle = vg
  ctx.fillRect(0, 0, W, H)
  // 卡片：投影 → 底色 → 顶部一点高光 → 颗粒 → 描边
  const { card, radius } = fr
  ctx.save()
  ctx.shadowColor = `${th.shadow}${(0.1 + 0.16 * st.shadow).toFixed(3)})`
  ctx.shadowBlur = S * (0.02 + 0.04 * st.shadow)
  ctx.shadowOffsetY = S * (0.004 + 0.012 * st.shadow)
  rrPath(ctx, card.x, card.y, card.w, card.h, radius)
  ctx.fillStyle = th.card
  ctx.fill()
  ctx.restore()
  paintSection(ctx, { id: 'card-bg-panel', name: '卡片纸面' }, surface => paintCardSurface(surface, fr, th.card, 1, st))
}

function releaseCards(cache: Map<string, HTMLCanvasElement>): void {
  for (const layer of cache.values()) layer.width = layer.height = 0
  cache.clear()
}

export function disposeTalkCards(): void {
  for (const cache of [tileCache, bgCache, overlayCache]) releaseCards(cache)
}

function keepCard(cache: Map<string, HTMLCanvasElement>, key: string, layer: HTMLCanvasElement): HTMLCanvasElement {
  // Keep at most two UHD surfaces per role, with a second count cap for previews.
  let pixels = layer.width * layer.height
  for (const item of cache.values()) pixels += item.width * item.height
  for (const [id, old] of cache) {
    if (cache.size < 4 && pixels <= 2 * 3840 * 2160) break
    pixels -= old.width * old.height
    old.width = old.height = 0
    cache.delete(id)
  }
  cache.set(key, layer)
  return layer
}

const overlayCache = new Map<string, HTMLCanvasElement>()

/**
 * 卡片边框带的装饰（每帧在换底色那层上面贴一次，缓存成一张透明图）：边框带里的背景花纹（卡片边到内框之间那一圈，淡一点）+ 卡片边框。
 * 内框里面一点不画（格子都在内框里）。没有装饰时 null。
 */
function overlayOf(W: number, H: number, fr: CardFrame, st: Style): HTMLCanvasElement | null {
  if (st.bgPat === 'none' && st.border === 'none') return null
  const key = `${W}x${H}|${st.themeKey}|${st.bgPat}|${st.border}|${st.decor.key}`
  if (overlayCache.has(key)) return overlayCache.get(key) ?? null
  const c = makeCanvas(W, H)
  const ctx = c?.getContext('2d', { willReadFrequently: true })
  if (!c || !ctx) return null
  drawOverlay(ctx, fr, st)
  return keepCard(overlayCache, key, c)
}
function drawOverlay(ctx: Ctx, fr: CardFrame, st: Style): void {
  const { card, radius, inner, S } = fr
  if (st.poster) {
    // 海报版：卡片黑描边 + 边框带里一圈白色细虚线（花边，天蓝 / 正红两种底上都看得见），不往边框带里铺花纹
    paintPosterCardOutline(ctx, fr, st.border !== 'none')
  } else if (st.bgPat !== 'none') {
    ctx.save()
    // 卡片圆角矩形 减去 内框（略带圆角）：even-odd 裁出那一圈边框带
    rrPath(ctx, card.x, card.y, card.w, card.h, radius)
    const ir = Math.max(0, radius - (inner.x - card.x) * 0.6)
    ctx.moveTo(inner.x + ir, inner.y)
    ctx.arcTo(inner.x, inner.y, inner.x, inner.y + inner.h, ir)
    ctx.arcTo(inner.x, inner.y + inner.h, inner.x + inner.w, inner.y + inner.h, ir)
    ctx.arcTo(inner.x + inner.w, inner.y + inner.h, inner.x + inner.w, inner.y, ir)
    ctx.arcTo(inner.x + inner.w, inner.y, inner.x, inner.y, ir)
    ctx.closePath()
    ctx.clip('evenodd')
    paintSection(ctx, { id: 'card-edge-pattern', name: '边框花纹' }, surface =>
      paintBgPattern(surface, card.x, card.y, card.w, card.h, S, st.bgPat, st.theme, st.decor.colors, 0.7))
    ctx.restore()
  }
  if (!st.poster) paintCardBorder(ctx, fr, st.border, st.theme, st.decor.colors)
}

/** 卡片面：底色 + 顶部高光 + 颗粒 + 描边（换底色时按 alpha 叠在上面） */
function paintCardSurface(ctx: Ctx, fr: CardFrame, color: string, alpha: number, st: Style): void {
  const { card, radius, S } = fr
  const th = st.theme
  ctx.save()
  ctx.globalAlpha = alpha
  rrPath(ctx, card.x, card.y, card.w, card.h, radius)
  ctx.fillStyle = color
  ctx.fill()
  if (st.poster) {
    // 海报版是平涂色块：不加高光和颗粒（描边在 overlayOf）
    ctx.restore()
    return
  }
  ctx.clip()
  const hl = ctx.createLinearGradient(0, card.y, 0, card.y + card.h)
  hl.addColorStop(0, th.dark ? 'rgba(255,255,255,0.03)' : 'rgba(255,255,255,0.35)')
  hl.addColorStop(0.35, 'rgba(255,255,255,0)')
  ctx.fillStyle = hl
  ctx.fillRect(card.x, card.y, card.w, card.h)
  const grain = grainTile()
  if (grain) {
    ctx.globalCompositeOperation = 'multiply'
    ctx.globalAlpha = alpha * (th.dark ? 0.25 : 0.1)
    fillPattern(ctx, grain, card.x, card.y, card.w, card.h, Math.max(0.5, S / 1080))
  }
  ctx.restore()
  ctx.save()
  ctx.globalAlpha = alpha
  rrPath(ctx, card.x + 0.5, card.y + 0.5, card.w - 1, card.h - 1, radius)
  ctx.strokeStyle = th.dark ? 'rgba(255,255,255,0.06)' : 'rgba(120,90,60,0.12)'
  ctx.lineWidth = Math.max(1, S / 1080)
  ctx.stroke()
  ctx.restore()
}

// ── 人像 ─────────────────────────────────────────────────────────────

type FaceBox = { x: number; y: number; w: number; h: number }

/**
 * 人像取景：脸放在窗口水平正中、46% 高处；圆 / 椭圆里脸高约 40%，大窗约 30%；不会小于铺满，最多推近到铺满的 2.6 倍。
 * 脸偏在画面一边、铺满时挪不到正中：再多推近一点（最多 1.2 倍）腾出能挪的余地。
 * faceBox = 这一段量的人脸框（人会动，每段按自己的）；没有就用片段上标的。
 */
function personBox(src: SplitPaintSource, g: Rect & { r?: readonly FitCorner[] }, round: boolean, zoom: number, faceBox?: FaceBox, cut?: { slotTop: number }, body = 0): BodyBox {
  const srcW = Math.max(1, src.srcW ?? g.w)
  const srcH = Math.max(1, src.srcH ?? g.h)
  // 不是真人的角色（角色主播的水果）：整只装进窗口，不按真人脸的比例推近（见 subjectFit.ts）
  if (src.face?.body) return bodyFitBox(srcW, srcH, g, src.face.body, Boolean(cut), zoom, round)
  const cover = Math.max(g.w / srcW, g.h / srcH)
  const portrait = srcH >= srcW
  const marked = faceBox && faceBox.w > 0 && faceBox.h > 0 ? faceBox : src.face && src.face.w > 0 && src.face.h > 0 ? src.face : null
  const face = marked ?? { x: 0.5 - (portrait ? 0.17 : 0.09), y: portrait ? 0.24 : 0.16, w: portrait ? 0.34 : 0.18, h: portrait ? 0.2 : 0.34 }
  // 抠像：脸放高一点（形状 30% 处）、大一点，头才探得出形状上沿
  // 全身窗（body = 1）：脸只占窗口高的 7%，基本按铺满取景，头放在上部 13% 处；切换中按 body 插值，不跳
  const frac = lerp(cut ? 0.42 : round ? 0.4 : g.h > g.w * 1.35 ? 0.28 : 0.34, 0.07, clamp01(body))
  const want = (frac * g.h) / Math.max(1, face.h * srcH)
  let s = clamp(want, cover, cover * 2.6)
  if (marked) {
    const room = Math.max(0.05, Math.min(face.x + face.w / 2, 1 - face.x - face.w / 2))
    s = Math.max(s, Math.min(g.w / (2 * room * srcW), s * 1.2))
  }
  s *= clamp(zoom, 0.5, 3)
  const w = srcW * Math.max(s, cover)
  const h = srcH * Math.max(s, cover)
  const fx = (face.x + face.w / 2) * w
  const fy = (face.y + face.h / 2) * h
  const x = clamp(g.x + g.w / 2 - fx, g.x + g.w - w, g.x)
  if (!cut) return { x, y: clamp(g.y + g.h * lerp(0.46, 0.13, clamp01(body)) - fy, g.y + g.h - h, g.y), w, h }
  /**
   * 抠像的人背后是透明的，上面不用盖满：只要身子盖到形状底边（不然形状里能看到人被画面下沿切断）；
   * 头顶（脸框往上再留半张脸给头发）不能顶出人像格上沿，顶出去就往下挪。
   */
  let y = g.y + g.h * 0.3 - fy
  const headTop = y + (face.y - face.h * 0.5) * h
  if (headTop < cut.slotTop + 4) y += cut.slotTop + 4 - headTop
  return { x, y: Math.max(y, g.y + g.h - h), w, h }
}

/** 抠像时的底形状：比人像格矮一截（上面留 16% 给探出来的头），贴着格子底边 */
function popShape(face: FaceGeom, slot: Rect): FaceGeom {
  const pop = Math.min(face.h * 0.18, Math.max(0, face.y + face.h - slot.y) * 0.16)
  if (face.shape === 'circle') {
    const d = Math.max(4, face.h - pop)
    const x = face.x + (face.w - d) / 2
    const c = { rx: d / 2, ry: d / 2 }
    return { ...face, x, y: face.y + face.h - d, w: d, h: d, r: [c, c, c, c] }
  }
  const h = Math.max(4, face.h - pop)
  const fix = (r: { rx: number; ry: number }): { rx: number; ry: number } => ({ rx: Math.min(r.rx, face.w / 2), ry: Math.min(r.ry, h / 2) })
  return { ...face, y: face.y + pop, h, r: [fix(face.r[0]), fix(face.r[1]), fix(face.r[2]), fix(face.r[3])] }
}

function drawFace(ctx: Ctx, face0: FaceGeom, slot: Rect, src: SplitPaintSource | null, cutout: boolean, st: Style, zoom: number, faceBox?: FaceBox, body = 0): void {
  const th = st.theme
  const S = st.S
  /**
   * 人像框花纹（装饰风格）：照片往里缩 frameInset，花纹画在缩出来的那一圈里，整个还在原来的人像形状里（不出人像格）。
   * 错位色块：照片往左上挪、色块往右下挪，两个都在缩进去的范围里。
   */
  // 不是真人的角色（水果）整只装在形状里：不缩矮形状、不让头探出上沿
  const whole = Boolean(src?.face?.body)
  const outer = cutout && !whole ? popShape(face0, slot) : face0
  const d = st.frame === 'none' ? 0 : Math.min(frameInset(st.frame, S), outer.w * 0.12, outer.h * 0.12)
  let photo = d ? insetFace(outer, d) : outer
  let block: FaceGeom | undefined
  if (st.frame === 'offset' && d) {
    const k = d * 0.6
    block = shiftFace(photo, k, k)
    photo = shiftFace(photo, -k, -k)
  }
  const shape = photo
  const face = cutout ? face0 : photo
  const round = face0.shape === 'circle' || face0.shape === 'oval'
  const band = d > 0 && frameHasBand(st.frame)
  // 投影 + 底色（实心的那一圈：投影跟着外圈）
  ctx.save()
  ctx.shadowColor = `${th.shadow}${(0.08 + 0.14 * st.shadow).toFixed(3)})`
  ctx.shadowBlur = S * 0.03
  ctx.shadowOffsetY = S * 0.008
  if (band) {
    facePath(ctx, outer)
    ctx.fillStyle = th.faceBack
  } else {
    shapePath(ctx, shape)
    ctx.fillStyle = cutout ? mix(th.faceBack, th.accent, 0.12) : th.faceBack
  }
  ctx.fill()
  ctx.restore()
  if (d) paintFrameUnder(ctx, outer, photo, st.frame, th, st.decor.colors, S, block)
  if (band) {
    ctx.save()
    shapePath(ctx, shape)
    ctx.fillStyle = cutout ? mix(th.faceBack, th.accent, 0.12) : th.faceBack
    ctx.fill()
    ctx.restore()
  }
  if (src) {
    ctx.save()
    if (cutout && !whole) {
      // 抠像：形状里 + 形状中线以上的整块人像格（头从上沿探出来，但不出人像格）
      ctx.beginPath()
      shapePath(ctx, shape, false)
      const top = slot.y
      const mid = shape.y + shape.h / 2
      ctx.rect(slot.x, top, slot.w, Math.max(0, mid - top))
      ctx.clip()
    } else {
      shapePath(ctx, shape)
      ctx.clip()
    }
    ctx.globalAlpha = src.opacity
    const box = cutout ? personBox(src, shape, round, zoom, faceBox, { slotTop: slot.y }, body) : personBox(src, face, round, zoom, faceBox, undefined, body)
    if (whole && cutout && src.face?.body) paintBody(ctx, src, box, bodyCutSides(box, shape, src.face.body))
    else src.paint(ctx, box)
    ctx.restore()
  }
  // 描边：亮色细边 + 外面一圈很淡的线
  ctx.save()
  shapePath(ctx, shape)
  ctx.lineWidth = Math.max(1.5, S * 0.006)
  ctx.strokeStyle = th.dark ? 'rgba(255,255,255,0.14)' : 'rgba(255,255,255,0.75)'
  ctx.stroke()
  ctx.lineWidth = Math.max(1, S * 0.0015)
  ctx.strokeStyle = th.dark ? 'rgba(255,255,255,0.06)' : 'rgba(110,80,50,0.18)'
  ctx.stroke()
  ctx.restore()
  if (d) paintFrameOver(ctx, outer, photo, st.frame, th, st.decor.colors, S, block)
}

/**
 * 一个状态的装饰（跟着这个状态的内容一起淡入淡出）：格子间隙里的线 + 空白处的小图形。
 * 间隙按人像格 / 内容格 / 字幕格算；空白区域避开人像形状（不是整个人像格：圆形头像旁边空着的角也算空白）和所有格子。
 */
function drawDecor(ctx: Ctx, state: TalkCardState, geom: StateGeom, age: number, st: Style, fr: CardFrame, W: number, H: number): void {
  if (age <= 0 || (st.gap === 'none' && st.free === 'none')) return
  const S = st.S
  const slots: Rect[] = [geom.faceSlot, geom.sub]
  if (geom.a && state.k !== 'host') slots.push(geom.a)
  if (geom.b && (state.x || (state.k === 'sentence' && state.w?.length))) slots.push(geom.b)
  // 间隙的线只画在窄缝里（≤ 0.08 短边）；宽的空当留给小图形
  const channels = st.gap === 'none' ? [] : gapChannels(slots, S).filter((c) => (c.dir === 'h' ? c.h : c.w) <= S * 0.08)
  if (channels.length) paintGaps(ctx, channels, st.gap, st.theme, st.decor.colors, S, clamp01(age / 0.45))
  if (st.free !== 'none') {
    // 小图形避开人像形状、所有格子，也避开画了线的那几条缝
    const lines: Rect[] = channels.map((c) => (c.dir === 'h' ? { x: c.x, y: c.y + c.h / 2 - S * 0.012, w: c.w, h: S * 0.024 } : { x: c.x + c.w / 2 - S * 0.012, y: c.y, w: S * 0.024, h: c.h }))
    const blockers: Rect[] = [{ x: geom.face.x, y: geom.face.y, w: geom.face.w, h: geom.face.h }, ...slots.slice(1), ...lines]
    const key = `${W}x${H}|${geom.tpl.id}|${geom.face.shape}|${Math.round(geom.face.w)}|${slots.length}|${lines.length}`
    paintFree(ctx, freeRegions(fr.inner, S, blockers, key), st.free, st.theme, st.decor.colors, S, age, `${geom.tpl.id}|${st.decor.key}`)
  }
}

// ── 内容格 ───────────────────────────────────────────────────────────

/** 一份内容（主内容 = 状态本身；第二格 = 状态的 x） */
type PartLike = Omit<TalkCardPart, 'k'> & { k: TalkCardKind }

/**
 * 小标题：手写的 lb 优先；没写按题材模板的措辞（科普「知识点」、时政「要闻」、美妆「上妆步骤」…）。
 * 标题栏（头像标题栏 / 新闻播报的第二格）不画小标题；新闻标题卡自己带来源条，也不画。
 */
function labelOf(part: PartLike, st: Style, role: 'a' | 'b' | 'title'): string {
  if (st.labels === 'none') return ''
  if (part.lb !== undefined) return part.lb.trim()
  if (role === 'title') return ''
  if (part.k === 'mg' && part.mg === 'headline') return ''
  const key = part.k === 'mg' ? part.mg ?? 'mg' : part.k
  return topicLabel(st.topic, key, st.labels)
}

/**
 * 小标题，四种样式（题材模板定，也可以在效果条上改）：
 * - line：深色字 + 强调色短下划线 + 整行细线（默认）
 * - block：强调色实心小方块 + 粗字 + 整行细线（新闻 / 财经）
 * - tag：字放在浅强调色胶囊里（美妆 / 穿搭 / 美食）
 * - dot：强调色圆点 + 字 + 整行虚线（科普 / 数码）
 * 英文小标题都是浅色大写字距拉开 + 细线。返回占的高度。
 */
function drawLabel(ctx: Ctx, r: Rect, text: string, st: Style, alpha: number): number {
  if (!text) return 0
  const th = st.theme
  const S = st.S
  const en = st.labels === 'en' || !/[\u4e00-\u9fff]/.test(text)
  const size = S * (en ? 0.024 : 0.032)
  const h = size * 2.05
  const style: TalkLabelStyle = en ? 'line' : st.labelStyle
  ctx.save()
  ctx.globalAlpha *= alpha
  ctx.font = fontString({ family: 'sans', size, weight: en ? 600 : 700 })
  ctx.textBaseline = 'middle'
  ctx.textAlign = 'left'
  const shown = en ? text.toUpperCase() : text
  const spacing = en ? size * 0.16 : size * 0.04
  const cy = r.y + size * 0.62
  const ly = r.y + size * 1.42
  const thin = Math.max(1, S * 0.0014)
  const textW = (): number => Array.from(shown).reduce((s, ch) => s + textWidth(ctx, ch) + spacing, 0) - spacing
  const write = (x0: number, color: string): number => {
    let x = x0
    ctx.fillStyle = color
    for (const ch of Array.from(shown)) {
      ctx.fillText(ch, x, cy)
      x += textWidth(ctx, ch) + spacing
    }
    return x - spacing
  }
  if (style === 'tag') {
    const padX = size * 0.62
    const pillH = size * 1.5
    const tw = Math.min(r.w - padX * 2, textW())
    rrPath(ctx, r.x, cy - pillH / 2, tw + padX * 2, pillH, pillH / 2)
    ctx.fillStyle = th.soft
    ctx.fill()
    write(r.x + padX, th.accent)
  } else if (style === 'block') {
    const sq = size * 0.62
    ctx.fillStyle = th.accent
    ctx.fillRect(r.x, cy - sq / 2, sq, sq)
    write(r.x + sq + size * 0.4, th.ink)
    ctx.fillStyle = th.line
    ctx.fillRect(r.x, ly, r.w, thin)
    ctx.fillStyle = th.ink
    ctx.fillRect(r.x, ly - thin, Math.min(r.w, sq + size * 0.4 + textW()), thin * 2)
  } else if (style === 'dot') {
    const d = size * 0.42
    ctx.beginPath()
    ctx.arc(r.x + d / 2, cy, d / 2, 0, Math.PI * 2)
    ctx.fillStyle = th.accent
    ctx.fill()
    write(r.x + d + size * 0.45, th.ink)
    ctx.save()
    ctx.strokeStyle = th.line
    ctx.lineWidth = Math.max(1, S * 0.0018)
    ctx.setLineDash([S * 0.008, S * 0.006])
    ctx.beginPath()
    ctx.moveTo(r.x, ly + thin / 2)
    ctx.lineTo(r.x + r.w, ly + thin / 2)
    ctx.stroke()
    ctx.restore()
  } else {
    const end = write(r.x, en ? th.muted : th.ink)
    const lw = Math.min(r.w, end - r.x)
    ctx.fillStyle = th.line
    ctx.fillRect(r.x, ly, r.w, thin)
    if (!en) {
      ctx.fillStyle = th.accent
      ctx.fillRect(r.x, ly - S * 0.002, lw, Math.max(2, S * 0.0042))
    }
  }
  ctx.restore()
  return h
}

const fontFamily = (st: Style): string => st.font
const bodyWeight = (st: Style): number => (st.font === 'serif' ? 600 : 700)

function sentenceFit(ctx: Ctx, r: Rect, text: string, st: Style, quote: boolean): Fit {
  const S = st.S
  return fitText(ctx, text, r.w, r.h, {
    max: Math.min(S * (quote ? 0.074 : text.length < 14 && r.h > S * 0.36 ? 0.128 : 0.086), r.h * 0.42),
    min: S * 0.036,
    maxLines: r.h > S * 0.62 ? 5 : r.h > S * 0.42 ? 4 : 3,
    lineH: 1.38,
    family: quote ? 'serif' : fontFamily(st),
    weight: quote ? 600 : bodyWeight(st),
    balance: true
  })
}

/** 重点句：大字（强调色 + 马克笔底），一行一行升上来；ruled = 每行下面一条横格线。given = 已经量好的折行（金句先量再定位置） */
function drawSentence(ctx: Ctx, r: Rect, text: string, age: number, st: Style, quote = false, given?: Fit): void {
  const th = st.theme
  const S = st.S
  if (!text.trim() || r.w < 8 || r.h < 8) return
  const fit = given ?? sentenceFit(ctx, r, text, st, quote)
  ctx.font = fontString({ family: quote ? 'serif' : fontFamily(st), size: fit.size, weight: quote ? 600 : bodyWeight(st) })
  const lh = fit.size * fit.lineH
  fit.lines.forEach((line, i) => {
    const a = clamp01((age - i * 0.09) / 0.32)
    if (a <= 0) return
    const cy = r.y + lh * (i + 0.5) + (1 - easeOutCubic(a)) * fit.size * 0.35
    ctx.save()
    ctx.globalAlpha *= a
    if (st.ruled && !quote) {
      ctx.fillStyle = th.line
      ctx.fillRect(r.x, r.y + lh * (i + 1) - lh * 0.12, r.w, Math.max(1, S * 0.0014))
    }
    drawLine(ctx, line, r.x, cy, fit.size, 'left', { ink: th.ink, accent: th.accent, soft: th.soft, hl: clamp01((age - 0.25 - i * 0.09) / 0.35) })
    ctx.restore()
  })
}

/** 关键词胶囊：最多三列，一个个弹出来 */
function drawChips(ctx: Ctx, r: Rect, words: string[], age: number, st: Style): void {
  const th = st.theme
  const S = st.S
  const items = words.map((w) => w.trim()).filter(Boolean).slice(0, 6)
  if (!items.length || r.w < 8 || r.h < 8) return
  const n = items.length
  // 窄高的格（侧边栏、全身窗旁边那一竖格）一列一个，不挤成三列小字
  const narrow = r.w < S * 0.5 && r.h > r.w * 1.5
  const cols = narrow ? 1 : n <= 3 ? n : n === 4 ? 2 : 3
  const rows = Math.ceil(n / cols)
  const gap = S * 0.022
  const chipW = (r.w - (cols - 1) * gap) / cols
  // 词少字就大（两三个词的关键词卡是一屏的重点）
  let size = Math.min(S * (n <= 2 ? 0.075 : n <= 3 ? 0.066 : 0.056), chipW * 0.2)
  ctx.font = fontString({ family: fontFamily(st), size, weight: bodyWeight(st) })
  for (const w of items) {
    const tw = textWidth(ctx, w)
    if (tw > chipW * 0.82) size = Math.min(size, (size * chipW * 0.82) / tw)
  }
  const chipH = Math.min(size * 2.15, (r.h - (rows - 1) * gap) / rows)
  size = Math.max(S * 0.024, Math.min(size, chipH / 2.15))
  ctx.font = fontString({ family: fontFamily(st), size, weight: bodyWeight(st) })
  // 整块胶囊在格子里稍靠上居中（空出来的高度上面留 38%）
  const top = r.y + Math.max(0, (r.h - (rows * chipH + (rows - 1) * gap)) * 0.38)
  items.forEach((w, i) => {
    const row = Math.floor(i / cols)
    const col = i % cols
    const x = r.x + col * (chipW + gap)
    const y = top + row * (chipH + gap)
    const p = clamp01((age - i * 0.1) / 0.38)
    if (p <= 0) return
    const s = lerp(0.6, 1, easeOutBack(p))
    ctx.save()
    ctx.globalAlpha *= clamp01(p * 2)
    ctx.translate(x + chipW / 2, y + chipH / 2)
    ctx.scale(s, s)
    rrPath(ctx, -chipW / 2, -chipH / 2, chipW, chipH, chipH * 0.3)
    ctx.fillStyle = i === 0 ? mix(th.box, th.accent, 0.1) : th.box
    ctx.fill()
    ctx.lineWidth = Math.max(1, S * 0.0018)
    ctx.strokeStyle = th.line
    ctx.stroke()
    ctx.font = fontString({ family: fontFamily(st), size, weight: bodyWeight(st) })
    ctx.fillStyle = i === 0 ? th.accent : th.ink
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    let shown = w
    while (shown.length > 1 && textWidth(ctx, shown) > chipW * 0.9) shown = shown.slice(0, -1)
    ctx.fillText(shown === w ? w : `${shown}…`, 0, size * 0.02)
    ctx.restore()
  })
}

/** 编号清单 / 打勾清单：一行一个圆角框，左边编号方块（或勾选框），从左边滑进来 */
function drawRows(ctx: Ctx, r: Rect, items: string[], age: number, st: Style, check: boolean): void {
  const th = st.theme
  const S = st.S
  const list = items.map((w) => w.trim()).filter(Boolean).slice(0, 6)
  if (!list.length || r.w < 8 || r.h < 8) return
  const n = list.length
  const gap = S * 0.018
  // 项少的行高一点；窄栏里放不下一行的折成两行（不缩成小字）
  const rowH = Math.min((r.h - (n - 1) * gap) / n, S * (n <= 2 ? 0.15 : 0.12))
  const pad = rowH * 0.16
  const sq = Math.min(rowH - pad * 2, S * 0.085)
  const sqY = (rowH - sq) / 2
  const textX = pad + sq + pad * 1.4
  const room = Math.max(8, r.w - textX - pad * 1.5)
  const family = fontFamily(st)
  const maxSize = Math.min(S * 0.044, rowH * 0.36)
  let size = maxSize
  for (const w of list) {
    const f = fitText(ctx, w, room, rowH - pad * 1.2, { max: maxSize, min: S * 0.026, maxLines: 2, lineH: 1.25, family, weight: 600 })
    size = Math.min(size, f.size)
  }
  const fits = list.map((w) => fitText(ctx, w, room, rowH - pad * 1.2, { max: size, min: size, maxLines: 2, lineH: 1.25, family, weight: 600, balance: true }))
  // 整块在格子里稍靠上居中（空出来的高度上面留 30%）
  const top = r.y + Math.max(0, (r.h - (n * rowH + (n - 1) * gap)) * 0.3)
  list.forEach((_, i) => {
    const p = clamp01((age - i * 0.12) / 0.35)
    if (p <= 0) return
    const y = top + i * (rowH + gap)
    const dx = (1 - easeOutCubic(p)) * -S * 0.05
    const ticked = check ? clamp01((age - 0.35 - i * 0.45) / 0.3) : 1
    ctx.save()
    ctx.globalAlpha *= p
    ctx.translate(r.x + dx, y)
    rrPath(ctx, 0, 0, r.w, rowH, Math.min(S * 0.022, rowH * 0.3))
    ctx.fillStyle = th.box
    ctx.fill()
    ctx.lineWidth = Math.max(1, S * 0.0016)
    ctx.strokeStyle = th.line
    ctx.stroke()
    rrPath(ctx, pad, sqY, sq, sq, sq * 0.22)
    if (check) {
      ctx.fillStyle = ticked > 0 ? mix(th.box, th.accent, 0.18) : th.box
      ctx.fill()
      ctx.lineWidth = Math.max(1.5, S * 0.0028)
      ctx.strokeStyle = ticked > 0 ? th.accent : th.muted
      ctx.stroke()
      if (ticked > 0) {
        // 勾：两笔，按进度画出来
        const ax = pad + sq * 0.24
        const ay = sqY + sq * 0.52
        const bx = pad + sq * 0.43
        const by = sqY + sq * 0.72
        const cx = pad + sq * 0.78
        const cy = sqY + sq * 0.3
        ctx.beginPath()
        ctx.moveTo(ax, ay)
        const t1 = clamp01(ticked / 0.4)
        ctx.lineTo(lerp(ax, bx, t1), lerp(ay, by, t1))
        if (ticked > 0.4) {
          const t2 = clamp01((ticked - 0.4) / 0.6)
          ctx.lineTo(lerp(bx, cx, t2), lerp(by, cy, t2))
        }
        ctx.lineCap = 'round'
        ctx.lineJoin = 'round'
        ctx.lineWidth = Math.max(2, sq * 0.12)
        ctx.strokeStyle = th.accent
        ctx.stroke()
      }
    } else {
      ctx.fillStyle = th.soft
      ctx.fill()
      ctx.font = fontString({ family: 'sans', size: sq * 0.52, weight: 800 })
      ctx.fillStyle = th.accent
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText(String(i + 1), pad + sq / 2, sqY + sq / 2 + sq * 0.02)
    }
    const fit = fits[i]
    ctx.font = fontString({ family, size: fit.size, weight: 600 })
    const lh = fit.size * fit.lineH
    const ty = (rowH - fit.lines.length * lh) / 2
    const ink = check && ticked <= 0 ? th.muted : th.ink
    fit.lines.forEach((line, j) => drawLine(ctx, line, textX, ty + lh * (j + 0.5) + fit.size * 0.02, fit.size, 'left', { ink, accent: th.accent }))
    ctx.restore()
  })
}

/** 素材格：圆角框里铺素材（cover 裁切 / contain 完整），下面一行说明；素材找不到时画虚线占位 */
function drawMedia(ctx: Ctx, r: Rect, src: SplitPaintSource | null, fit: 'cover' | 'contain', caption: string, age: number, st: Style): void {
  const th = st.theme
  const S = st.S
  const p = clamp01(age / 0.32)
  if (p <= 0 || r.w < 8 || r.h < 8) return
  const capSize = S * 0.041
  const capH = caption.trim() ? capSize * 1.83 : 0
  const fr: Rect = { x: r.x, y: r.y, w: r.w, h: Math.max(8, r.h - capH) }
  const s = lerp(0.965, 1, easeOutCubic(p))
  ctx.save()
  ctx.globalAlpha *= p
  ctx.translate(fr.x + fr.w / 2, fr.y + fr.h / 2)
  ctx.scale(s, s)
  ctx.translate(-(fr.x + fr.w / 2), -(fr.y + fr.h / 2))
  paintMediaFrame(ctx, fr, src, fit, st)
  ctx.restore()
  if (capH) {
    ctx.save()
    ctx.globalAlpha *= clamp01((age - 0.15) / 0.3)
    const fit2 = fitText(ctx, caption, r.w, capH, { max: capSize, min: S * 0.022, maxLines: 1, lineH: 1.5, family: 'sans', weight: 500 })
    ctx.font = fontString({ family: 'sans', size: fit2.size, weight: 500 })
    if (fit2.lines[0]) drawLine(ctx, fit2.lines[0], r.x, fr.y + fr.h + capH * 0.58, fit2.size, 'left', { ink: th.muted, accent: th.accent })
    ctx.restore()
  }
}

/** 一张素材的圆角框：投影 + 素材（cover 裁切 / contain 完整）+ 细边；素材找不到画虚线占位 */
function paintMediaFrame(ctx: Ctx, fr: Rect, src: SplitPaintSource | null, fit: 'cover' | 'contain', st: Style): void {
  const th = st.theme
  const S = st.S
  const radius = Math.min(S * 0.028, fr.w / 6, fr.h / 6)
  if (src) {
    ctx.save()
    ctx.shadowColor = `${th.shadow}${(0.06 + 0.1 * st.shadow).toFixed(3)})`
    ctx.shadowBlur = S * 0.02
    ctx.shadowOffsetY = S * 0.006
    rrPath(ctx, fr.x, fr.y, fr.w, fr.h, radius)
    ctx.fillStyle = th.box
    ctx.fill()
    ctx.restore()
    ctx.save()
    rrPath(ctx, fr.x, fr.y, fr.w, fr.h, radius)
    ctx.clip()
    const sw = Math.max(1, src.srcW ?? fr.w)
    const sh = Math.max(1, src.srcH ?? fr.h)
    const k = fit === 'contain' ? Math.min(fr.w / sw, fr.h / sh) : Math.max(fr.w / sw, fr.h / sh)
    const w = sw * k
    const h = sh * k
    ctx.globalAlpha *= src.opacity
    src.paint(ctx, { x: fr.x + (fr.w - w) / 2, y: fr.y + (fr.h - h) / 2, w, h })
    ctx.restore()
    rrPath(ctx, fr.x, fr.y, fr.w, fr.h, radius)
    ctx.lineWidth = Math.max(1, S * 0.0018)
    ctx.strokeStyle = th.line
    ctx.stroke()
  } else {
    // 素材找不到（片段被删 / 挪走）：虚线框 + 图标 + 「素材放置区」，一眼能看出缺了东西
    rrPath(ctx, fr.x, fr.y, fr.w, fr.h, radius)
    ctx.setLineDash([S * 0.016, S * 0.012])
    ctx.lineWidth = Math.max(1.5, S * 0.0026)
    ctx.strokeStyle = th.muted
    ctx.stroke()
    ctx.setLineDash([])
    const ic = Math.min(fr.w, fr.h) * 0.22
    const cx = fr.x + fr.w / 2
    const cy = fr.y + fr.h / 2 - ic * 0.3
    rrPath(ctx, cx - ic / 2, cy - ic * 0.38, ic, ic * 0.76, ic * 0.1)
    ctx.lineWidth = Math.max(1.5, S * 0.003)
    ctx.stroke()
    ctx.beginPath()
    ctx.moveTo(cx - ic * 0.38, cy + ic * 0.28)
    ctx.lineTo(cx - ic * 0.1, cy - ic * 0.02)
    ctx.lineTo(cx + ic * 0.08, cy + ic * 0.14)
    ctx.lineTo(cx + ic * 0.22, cy + ic * 0.02)
    ctx.lineTo(cx + ic * 0.4, cy + ic * 0.26)
    ctx.stroke()
    ctx.font = fontString({ family: 'sans', size: Math.min(S * 0.028, fr.w * 0.09), weight: 500 })
    ctx.fillStyle = th.muted
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText('素材放置区', cx, cy + ic * 0.75)
  }
}

/**
 * 多图素材格（2–4 张，前后对比 / 几件单品 / 几张现场图）：
 * 两张：宽格左右、窄格上下；三张：一大两小；四张：2×2。一张张弹出来，每张左下角一个小标签（labels）。
 */
function drawGallery(ctx: Ctx, r: Rect, srcs: Array<SplitPaintSource | null>, labels: string[], fit: 'cover' | 'contain', caption: string, age: number, st: Style): void {
  const th = st.theme
  const S = st.S
  const n = Math.min(4, srcs.length)
  if (n <= 0 || r.w < 8 || r.h < 8) return
  const capSize = S * 0.041
  const capH = caption.trim() ? capSize * 1.83 : 0
  const box: Rect = { x: r.x, y: r.y, w: r.w, h: Math.max(8, r.h - capH) }
  const gap = S * 0.018
  const wide = box.w / box.h > 1.05
  const cells: Rect[] = []
  if (n === 1) cells.push(box)
  else if (n === 2) {
    if (wide) {
      const w = (box.w - gap) / 2
      cells.push({ ...box, w }, { ...box, x: box.x + w + gap, w })
    } else {
      const h = (box.h - gap) / 2
      cells.push({ ...box, h }, { ...box, y: box.y + h + gap, h })
    }
  } else if (n === 3) {
    if (wide) {
      const w0 = (box.w - gap) * 0.6
      const w1 = box.w - gap - w0
      const h1 = (box.h - gap) / 2
      cells.push({ ...box, w: w0 }, { x: box.x + w0 + gap, y: box.y, w: w1, h: h1 }, { x: box.x + w0 + gap, y: box.y + h1 + gap, w: w1, h: h1 })
    } else {
      const h0 = (box.h - gap) * 0.56
      const h1 = box.h - gap - h0
      const w1 = (box.w - gap) / 2
      cells.push({ ...box, h: h0 }, { x: box.x, y: box.y + h0 + gap, w: w1, h: h1 }, { x: box.x + w1 + gap, y: box.y + h0 + gap, w: w1, h: h1 })
    }
  } else {
    const w = (box.w - gap) / 2
    const h = (box.h - gap) / 2
    cells.push({ x: box.x, y: box.y, w, h }, { x: box.x + w + gap, y: box.y, w, h }, { x: box.x, y: box.y + h + gap, w, h }, { x: box.x + w + gap, y: box.y + h + gap, w, h })
  }
  cells.forEach((c, i) => {
    const p = clamp01((age - i * 0.14) / 0.34)
    if (p <= 0) return
    const s = lerp(0.9, 1, easeOutBack(p))
    ctx.save()
    ctx.globalAlpha *= clamp01(p * 1.6)
    ctx.translate(c.x + c.w / 2, c.y + c.h / 2)
    ctx.scale(s, s)
    ctx.translate(-(c.x + c.w / 2), -(c.y + c.h / 2))
    paintMediaFrame(ctx, c, srcs[i] ?? null, fit, st)
    const lab = (labels[i] ?? '').trim()
    if (lab) {
      const size = Math.min(S * 0.03, c.w * 0.09)
      ctx.font = fontString({ family: fontFamily(st), size, weight: 700 })
      let shown = lab
      while (shown.length > 1 && textWidth(ctx, shown) > c.w * 0.8) shown = shown.slice(0, -1)
      if (shown !== lab) shown = `${shown}…`
      const tw = textWidth(ctx, shown)
      const ph = size * 1.7
      const px = c.x + S * 0.016
      const py = c.y + c.h - ph - S * 0.016
      rrPath(ctx, px, py, tw + size * 1.1, ph, ph / 2)
      ctx.fillStyle = th.box
      ctx.fill()
      ctx.fillStyle = th.ink
      ctx.textAlign = 'left'
      ctx.textBaseline = 'middle'
      ctx.fillText(shown, px + size * 0.55, py + ph / 2 + size * 0.03)
    }
    ctx.restore()
  })
  if (capH) {
    ctx.save()
    ctx.globalAlpha *= clamp01((age - 0.25) / 0.3)
    const fit2 = fitText(ctx, caption, r.w, capH, { max: capSize, min: S * 0.022, maxLines: 1, lineH: 1.5, family: 'sans', weight: 500 })
    ctx.font = fontString({ family: 'sans', size: fit2.size, weight: 500 })
    if (fit2.lines[0]) drawLine(ctx, fit2.lines[0], r.x, box.y + box.h + capH * 0.58, fit2.size, 'left', { ink: th.muted, accent: th.accent })
    ctx.restore()
  }
}

// ── 内置演示动画 ─────────────────────────────────────────────────────

/** 步骤流程：编号圆一个个弹出、中间箭头长过去；宽格横排，窄格竖排 */
function drawSteps(ctx: Ctx, r: Rect, items: string[], age: number, st: Style): void {
  const th = st.theme
  const S = st.S
  const list = items.map((w) => w.trim()).filter(Boolean).slice(0, 5)
  if (!list.length) return
  const n = list.length
  const horiz = r.w / r.h > 1.25
  const at = (i: number): number => 0.05 + i * 0.5
  if (horiz) {
    const cellW = r.w / n
    const labelH = S * 0.1
    const rad = Math.min((r.h - labelH) * 0.36, cellW * 0.3)
    const cy = r.y + Math.min(r.h - labelH - rad, rad * 1.35)
    list.forEach((w, i) => {
      const cx = r.x + cellW * (i + 0.5)
      if (i < n - 1) {
        const g = clamp01((age - at(i) - 0.3) / 0.25)
        if (g > 0) arrow(ctx, cx + rad * 1.15, cy, cx + cellW - rad * 1.15, cy, g, th.line, S)
      }
      const p = clamp01((age - at(i)) / 0.35)
      if (p <= 0) return
      ctx.save()
      ctx.globalAlpha *= clamp01(p * 2)
      const s = lerp(0.5, 1, easeOutBack(p))
      ctx.beginPath()
      ctx.arc(cx, cy, rad * s, 0, Math.PI * 2)
      ctx.fillStyle = i === n - 1 ? th.accent : mix(th.box, th.accent, 0.2)
      ctx.fill()
      ctx.font = fontString({ family: 'sans', size: rad * 0.9 * s, weight: 800 })
      ctx.fillStyle = i === n - 1 ? onAccent(th) : th.accent
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText(String(i + 1), cx, cy + rad * 0.04)
      const fit = fitText(ctx, w, cellW * 0.9, r.y + r.h - (cy + rad * 1.25), { max: S * 0.036, min: S * 0.022, maxLines: 2, lineH: 1.3, family: fontFamily(st), weight: 600 })
      ctx.font = fontString({ family: fontFamily(st), size: fit.size, weight: 600 })
      fit.lines.forEach((line, j) => drawLine(ctx, line, cx, cy + rad * 1.25 + fit.size * fit.lineH * (j + 0.5), fit.size, 'center', { ink: th.ink, accent: th.accent }))
      ctx.restore()
    })
    return
  }
  // 竖排：格子高就把编号圆和字放大一点，整块在格子里稍靠上居中（空出来的高度上面留 30%）
  const rowH = Math.min(r.h / n, S * 0.19)
  const rad = Math.min(rowH * 0.3, S * 0.052)
  const top0 = r.y + Math.max(0, (r.h - rowH * n) * 0.3)
  list.forEach((w, i) => {
    const cy = top0 + rowH * (i + 0.5)
    const cx = r.x + rad * 1.1
    if (i < n - 1) {
      const g = clamp01((age - at(i) - 0.3) / 0.25)
      if (g > 0) arrow(ctx, cx, cy + rad * 1.2, cx, cy + rowH - rad * 1.2, g, th.line, S)
    }
    const p = clamp01((age - at(i)) / 0.35)
    if (p <= 0) return
    ctx.save()
    ctx.globalAlpha *= clamp01(p * 2)
    const s = lerp(0.5, 1, easeOutBack(p))
    ctx.beginPath()
    ctx.arc(cx, cy, rad * s, 0, Math.PI * 2)
    ctx.fillStyle = i === n - 1 ? th.accent : mix(th.box, th.accent, 0.2)
    ctx.fill()
    ctx.font = fontString({ family: 'sans', size: rad * 0.9 * s, weight: 800 })
    ctx.fillStyle = i === n - 1 ? onAccent(th) : th.accent
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(String(i + 1), cx, cy + rad * 0.04)
    const tx = cx + rad * 1.6
    const fit = fitText(ctx, w, r.x + r.w - tx, rowH * 0.9, { max: S * 0.048, min: S * 0.024, maxLines: 2, lineH: 1.3, family: fontFamily(st), weight: 600 })
    ctx.font = fontString({ family: fontFamily(st), size: fit.size, weight: 600 })
    const top = cy - (fit.lines.length * fit.size * fit.lineH) / 2
    fit.lines.forEach((line, j) => drawLine(ctx, line, tx, top + fit.size * fit.lineH * (j + 0.5), fit.size, 'left', { ink: th.ink, accent: th.accent }))
    ctx.restore()
  })
}

function arrow(ctx: Ctx, x0: number, y0: number, x1: number, y1: number, g: number, color: string, S: number): void {
  const x = lerp(x0, x1, g)
  const y = lerp(y0, y1, g)
  ctx.save()
  ctx.strokeStyle = color
  ctx.fillStyle = color
  ctx.lineWidth = Math.max(2, S * 0.004)
  ctx.lineCap = 'round'
  ctx.beginPath()
  ctx.moveTo(x0, y0)
  ctx.lineTo(x, y)
  ctx.stroke()
  if (g > 0.85) {
    const a = Math.atan2(y1 - y0, x1 - x0)
    const hs = S * 0.016
    ctx.beginPath()
    ctx.moveTo(x, y)
    ctx.lineTo(x - Math.cos(a - 0.5) * hs, y - Math.sin(a - 0.5) * hs)
    ctx.lineTo(x - Math.cos(a + 0.5) * hs, y - Math.sin(a + 0.5) * hs)
    ctx.closePath()
    ctx.fill()
  }
  ctx.restore()
}

/** 数字滚动：大数字从 0 数上去（前后缀照原样），下面一条强调色横条跟着长，再下面是说明 */
function drawCounter(ctx: Ctx, r: Rect, value: string, caption: string, age: number, st: Style): void {
  const th = st.theme
  const S = st.S
  const m = /^(\D*?)(\d[\d,]*(?:\.\d+)?)(.*)$/.exec(value.trim())
  const prefix = m ? m[1] : ''
  const numText = m ? m[2] : ''
  const suffix = m ? m[3] : value.trim()
  const target = numText ? Number(numText.replace(/,/g, '')) : 0
  const decimals = numText.includes('.') ? (numText.split('.')[1]?.length ?? 0) : 0
  const p = easeOutCubic(clamp01((age - 0.05) / 1.1))
  const cur = target * p
  let shown = decimals ? cur.toFixed(decimals) : String(Math.round(cur))
  if (numText.includes(',')) shown = Number(shown).toLocaleString('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals })
  // 说明先量好（最多两行），数字 + 横条 + 说明当一整块，在格子里稍靠上居中
  const capFit = caption.trim()
    ? fitText(ctx, caption, r.w, Math.min(r.h * 0.3, S * 0.12), { max: S * 0.042, min: S * 0.026, maxLines: 2, lineH: 1.32, family: fontFamily(st), weight: 600, balance: true })
    : null
  const capH = capFit ? capFit.lines.length * capFit.size * capFit.lineH : 0
  const capGap = capFit ? S * 0.04 : 0
  const barH = Math.max(2, S * 0.006)
  let size = Math.min(S * 0.24, (r.h - capH - capGap) / 1.05)
  const unitScale = 0.42
  const measure = (s: number): number => {
    ctx.font = fontString({ family: 'sans', size: s, weight: 900 })
    const a = textWidth(ctx, `${prefix}${numText ? target.toFixed(decimals) : ''}`)
    ctx.font = fontString({ family: fontFamily(st), size: s * unitScale, weight: 700 })
    return a + textWidth(ctx, suffix) + s * 0.06
  }
  const wNow = measure(size)
  if (wNow > r.w * 0.94) size *= (r.w * 0.94) / wNow
  const a = clamp01(age / 0.25)
  if (a <= 0) return
  // 数字那块：字顶（约 0.76 个字号）到横条底
  const numBlock = size * 0.76 + size * 0.16 + barH
  const blockTop = r.y + Math.max(0, (r.h - numBlock - capGap - capH) * 0.4)
  ctx.save()
  ctx.globalAlpha *= a
  const total = measure(size)
  const x0 = r.x + (r.w - total) / 2
  ctx.font = fontString({ family: 'sans', size, weight: 900 })
  ctx.textBaseline = 'alphabetic'
  ctx.textAlign = 'left'
  ctx.fillStyle = th.accent
  const base = blockTop + size * 0.76
  ctx.fillText(`${prefix}${shown}`, x0, base)
  const nw = textWidth(ctx, `${prefix}${numText ? target.toFixed(decimals) : ''}`)
  ctx.font = fontString({ family: fontFamily(st), size: size * unitScale, weight: 700 })
  ctx.fillStyle = th.ink
  ctx.fillText(suffix, x0 + nw + size * 0.06, base)
  const barY = base + size * 0.16
  ctx.fillStyle = th.line
  ctx.fillRect(x0, barY, total, barH)
  ctx.fillStyle = th.accent
  ctx.fillRect(x0, barY, total * p, barH)
  ctx.restore()
  if (capFit) {
    ctx.save()
    ctx.globalAlpha *= clamp01((age - 0.4) / 0.35)
    ctx.font = fontString({ family: fontFamily(st), size: capFit.size, weight: 600 })
    const top = barY + barH + capGap
    capFit.lines.forEach((line, j) => drawLine(ctx, line, r.x + r.w / 2, top + capFit.size * capFit.lineH * (j + 0.5), capFit.size, 'center', { ink: th.ink, accent: th.accent, soft: th.soft }))
    ctx.restore()
  }
}

/** 柱状图：柱子依次长高（最后一根强调色），顶上数值，底下名字 */
function drawBars(ctx: Ctx, r: Rect, labels: string[], values: string, age: number, st: Style): void {
  const th = st.theme
  const S = st.S
  const nums = values
    .split(/[,，、|\s]+/)
    .map((v) => Number(v))
    .filter((v) => Number.isFinite(v))
  const n = Math.min(6, Math.max(nums.length, labels.length))
  if (!n) return
  const vals = Array.from({ length: n }, (_, i) => Math.max(0, nums[i] ?? 0))
  const max = Math.max(1e-6, ...vals)
  const labelH = S * 0.06
  const valueH = S * 0.05
  const area = { x: r.x, y: r.y + valueH, w: r.w, h: Math.max(8, r.h - labelH - valueH) }
  const slot = area.w / n
  const bw = Math.min(S * 0.13, slot * 0.56)
  ctx.save()
  ctx.fillStyle = th.line
  ctx.fillRect(area.x, area.y + area.h, area.w, Math.max(1, S * 0.002))
  for (let i = 0; i < n; i += 1) {
    const g = easeOutCubic(clamp01((age - i * 0.15) / 0.6))
    if (g <= 0) continue
    const h = (vals[i] / max) * area.h * g
    const x = area.x + slot * (i + 0.5) - bw / 2
    const y = area.y + area.h - h
    rrPath(ctx, x, y, bw, Math.max(1, h), Math.min(bw * 0.18, S * 0.012))
    ctx.fillStyle = i === n - 1 ? th.accent : mix(th.box, th.accent, 0.32)
    ctx.fill()
    ctx.font = fontString({ family: 'sans', size: S * 0.032, weight: 700 })
    ctx.fillStyle = i === n - 1 ? th.accent : th.ink
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    if (g > 0.6) ctx.fillText(String(Math.round(vals[i] * g * 10) / 10), x + bw / 2, y - valueH * 0.45)
    const lab = (labels[i] ?? '').trim()
    if (lab) {
      ctx.font = fontString({ family: fontFamily(st), size: Math.min(S * 0.03, slot * 0.22), weight: 600 })
      ctx.fillStyle = th.ink
      let shown = lab
      while (shown.length > 1 && textWidth(ctx, shown) > slot * 0.95) shown = shown.slice(0, -1)
      ctx.fillText(shown, x + bw / 2, area.y + area.h + labelH * 0.55)
    }
  }
  ctx.restore()
}

/** 对比：左边（✗，暗）和右边（✓，强调色）两块，从两边滑进来，中间一个 VS */
function drawCompare(ctx: Ctx, r: Rect, items: string[], age: number, st: Style): void {
  const th = st.theme
  const S = st.S
  const left = (items[0] ?? '').trim()
  const right = (items[1] ?? '').trim()
  if (!left && !right) return
  const stack = r.w / r.h < 1.05
  const gap = S * 0.05
  const boxes: Rect[] = stack
    ? [
      { x: r.x, y: r.y, w: r.w, h: (r.h - gap) / 2 },
      { x: r.x, y: r.y + (r.h + gap) / 2, w: r.w, h: (r.h - gap) / 2 }
    ]
    : [
      { x: r.x, y: r.y, w: (r.w - gap) / 2, h: r.h },
      { x: r.x + (r.w + gap) / 2, y: r.y, w: (r.w - gap) / 2, h: r.h }
    ]
    ;[left, right].forEach((text, i) => {
      const p = easeOutCubic(clamp01((age - i * 0.3) / 0.4))
      if (p <= 0) return
      const b = boxes[i]
      const good = i === 1
      ctx.save()
      ctx.globalAlpha *= p
      const off = (1 - p) * S * 0.06 * (i === 0 ? -1 : 1)
      ctx.translate(stack ? 0 : off, stack ? off : 0)
      rrPath(ctx, b.x, b.y, b.w, b.h, Math.min(S * 0.03, b.h * 0.2))
      ctx.fillStyle = good ? mix(th.box, th.accent, 0.12) : th.box
      ctx.fill()
      ctx.lineWidth = Math.max(1.5, S * 0.0028)
      ctx.strokeStyle = good ? th.accent : th.line
      ctx.stroke()
      const mark = Math.min(b.w, b.h) * 0.22
      const mx = b.x + b.w / 2
      const my = b.y + b.h * 0.32
      ctx.lineWidth = Math.max(3, mark * 0.16)
      ctx.lineCap = 'round'
      ctx.strokeStyle = good ? th.accent : th.muted
      ctx.beginPath()
      if (good) {
        ctx.moveTo(mx - mark * 0.45, my)
        ctx.lineTo(mx - mark * 0.1, my + mark * 0.35)
        ctx.lineTo(mx + mark * 0.5, my - mark * 0.35)
      } else {
        ctx.moveTo(mx - mark * 0.38, my - mark * 0.38)
        ctx.lineTo(mx + mark * 0.38, my + mark * 0.38)
        ctx.moveTo(mx + mark * 0.38, my - mark * 0.38)
        ctx.lineTo(mx - mark * 0.38, my + mark * 0.38)
      }
      ctx.stroke()
      const tr = { x: b.x + b.w * 0.08, y: b.y + b.h * 0.56, w: b.w * 0.84, h: b.h * 0.38 }
      const fit = fitText(ctx, text, tr.w, tr.h, { max: S * 0.044, min: S * 0.024, maxLines: 2, lineH: 1.3, family: fontFamily(st), weight: 700 })
      ctx.font = fontString({ family: fontFamily(st), size: fit.size, weight: 700 })
      const top = tr.y + (tr.h - fit.lines.length * fit.size * fit.lineH) / 2
      fit.lines.forEach((line, j) => drawLine(ctx, line, tr.x + tr.w / 2, top + fit.size * fit.lineH * (j + 0.5), fit.size, 'center', { ink: good ? th.ink : th.muted, accent: th.accent }))
      ctx.restore()
    })
  const vp = clamp01((age - 0.5) / 0.3)
  if (vp > 0) {
    const cx = stack ? r.x + r.w / 2 : r.x + r.w / 2
    const cy = stack ? r.y + r.h / 2 : r.y + r.h / 2
    const rad = gap * 0.62
    ctx.save()
    ctx.globalAlpha *= vp
    ctx.beginPath()
    ctx.arc(cx, cy, rad * easeOutBack(vp), 0, Math.PI * 2)
    ctx.fillStyle = th.ink
    ctx.fill()
    ctx.font = fontString({ family: 'sans', size: rad * 0.8, weight: 900 })
    ctx.fillStyle = th.card
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText('VS', cx, cy + rad * 0.04)
    ctx.restore()
  }
}

/** 金句：大引号（强调色宋体）+ 宋体句子，整块在格子里稍靠上居中 */
function drawQuote(ctx: Ctx, r: Rect, text: string, age: number, st: Style): void {
  const th = st.theme
  const S = st.S
  if (!text.trim() || r.w < 8 || r.h < 8) return
  const qs = Math.min(S * 0.16, r.h * 0.4)
  const a = clamp01(age / 0.3)
  if (a <= 0) return
  const body: Rect = { x: r.x + qs * 0.5, y: r.y + qs * 0.42, w: r.w - qs * 0.5, h: r.h - qs * 0.42 }
  const fit = sentenceFit(ctx, body, text, st, true)
  const textH = fit.lines.length * fit.size * fit.lineH
  const top = r.y + Math.max(0, (r.h - qs * 0.42 - textH) * 0.35)
  ctx.save()
  ctx.globalAlpha *= a
  ctx.font = fontString({ family: 'serif', size: qs, weight: 900 })
  ctx.fillStyle = th.accent
  ctx.textAlign = 'left'
  ctx.textBaseline = 'top'
  // 引号的字框顶在这块的上沿、左边对齐格子（字在字框上半截，不出格）
  ctx.fillText('“', r.x, top)
  ctx.restore()
  drawSentence(ctx, { x: body.x, y: top + qs * 0.42, w: body.w, h: Math.min(body.h, textH + 1) }, text, age - 0.1, st, true, fit)
}

// ── 题材模板用的演示动画 ─────────────────────────────────────────────

/** 逗号 / 顿号 / 竖线分开的一串（数值、时间、色值、价格） */
const listOf = (v: string | undefined): string[] =>
  (v ?? '')
    .split(/[,，、|｜;；]+/u)
    .map((s) => s.trim())
    .filter(Boolean)

/** 「1969：登月」→ ['1969', '登月']（冒号 / 竖线前面不超过 10 个字才算时间） */
function splitWhen(item: string): [string, string] {
  const m = /^\s*([^：:｜|]{1,10})[：:｜|]\s*(.+)$/u.exec(item)
  return m ? [m[1].trim(), m[2].trim()] : ['', item.trim()]
}

/** 时间线：一条轴从头长到尾，节点一个个亮起来；时间（强调色）+ 事件。宽格横排，其余竖排 */
function drawTimeline(ctx: Ctx, r: Rect, items: string[], times: string | undefined, age: number, st: Style): void {
  const th = st.theme
  const S = st.S
  const given = listOf(times)
  const rows = items
    .map((w) => w.trim())
    .filter(Boolean)
    .slice(0, 6)
    .map((w, i) => {
      if (given[i]) return { when: given[i], what: w }
      const [when, what] = splitWhen(w)
      return { when, what }
    })
  if (!rows.length || r.w < 8 || r.h < 8) return
  const n = rows.length
  const at = (i: number): number => 0.08 + i * 0.42
  const family = fontFamily(st)
  const lineW = Math.max(2, S * 0.004)
  const grow = easeOutCubic(clamp01(age / (at(n - 1) + 0.35)))
  if (r.w / r.h > 1.3 && n <= 5) {
    const cellW = r.w / n
    const dot = Math.min(S * 0.02, cellW * 0.08)
    const whenH = S * 0.075
    // 整条（时间 + 轴 + 事件三行字）在高格子里稍靠上居中，不贴着格子顶
    const blockTop = r.y + Math.max(0, (r.h - (whenH + dot * 4.2 + S * 0.15)) * 0.3)
    const axisY = blockTop + Math.min(r.h * 0.4, whenH + dot * 2)
    ctx.save()
    ctx.fillStyle = th.line
    ctx.fillRect(r.x, axisY - lineW / 2, r.w, lineW)
    ctx.fillStyle = th.accent
    ctx.fillRect(r.x, axisY - lineW / 2, r.w * grow, lineW)
    ctx.restore()
    rows.forEach((row, i) => {
      const p = clamp01((age - at(i)) / 0.35)
      if (p <= 0) return
      const cx = r.x + cellW * (i + 0.5)
      ctx.save()
      ctx.globalAlpha *= clamp01(p * 1.5)
      ctx.beginPath()
      ctx.arc(cx, axisY, dot * lerp(0.4, 1, easeOutBack(p)), 0, Math.PI * 2)
      ctx.fillStyle = th.accent
      ctx.fill()
      if (i < n - 1) {
        ctx.beginPath()
        ctx.arc(cx, axisY, dot * 0.5, 0, Math.PI * 2)
        ctx.fillStyle = th.box
        ctx.fill()
      }
      if (row.when) {
        const wf = fitText(ctx, row.when, cellW * 0.92, axisY - blockTop - dot * 1.4, { max: S * 0.05, min: S * 0.024, maxLines: 1, lineH: 1.2, family: 'sans', weight: 800 })
        ctx.font = fontString({ family: 'sans', size: wf.size, weight: 800 })
        if (wf.lines[0]) drawLine(ctx, wf.lines[0], cx, axisY - dot * 1.5 - wf.size * 0.6, wf.size, 'center', { ink: th.accent, accent: th.accent })
      }
      const top = axisY + dot * 2.2
      const tf = fitText(ctx, row.what, cellW * 0.9, r.y + r.h - top, { max: S * 0.036, min: S * 0.022, maxLines: 3, lineH: 1.32, family, weight: 600, balance: true })
      ctx.font = fontString({ family, size: tf.size, weight: 600 })
      const dy = (1 - easeOutCubic(p)) * S * 0.02
      tf.lines.forEach((line, j) => drawLine(ctx, line, cx, top + dy + tf.size * tf.lineH * (j + 0.5), tf.size, 'center', { ink: th.ink, accent: th.accent, soft: th.soft }))
      ctx.restore()
    })
    return
  }
  const rowH = Math.min(r.h / n, S * 0.2)
  const top0 = r.y + Math.max(0, (r.h - rowH * n) * 0.3)
  const dot = Math.min(S * 0.018, rowH * 0.16)
  const axisX = r.x + dot * 1.2
  const textX = axisX + dot * 2.4
  const room = Math.max(8, r.x + r.w - textX)
  const whenSize = Math.min(S * 0.04, rowH * 0.3)
  const firstY = top0 + whenSize * 0.7
  const lastY = top0 + rowH * (n - 1) + whenSize * 0.7
  ctx.save()
  ctx.fillStyle = th.line
  ctx.fillRect(axisX - lineW / 2, firstY, lineW, lastY - firstY)
  ctx.fillStyle = th.accent
  ctx.fillRect(axisX - lineW / 2, firstY, lineW, (lastY - firstY) * grow)
  ctx.restore()
  rows.forEach((row, i) => {
    const p = clamp01((age - at(i)) / 0.35)
    if (p <= 0) return
    const y = top0 + rowH * i
    const cy = y + whenSize * 0.7
    ctx.save()
    ctx.globalAlpha *= clamp01(p * 1.5)
    ctx.beginPath()
    ctx.arc(axisX, cy, dot * lerp(0.4, 1, easeOutBack(p)), 0, Math.PI * 2)
    ctx.fillStyle = th.accent
    ctx.fill()
    if (i < n - 1) {
      ctx.beginPath()
      ctx.arc(axisX, cy, dot * 0.5, 0, Math.PI * 2)
      ctx.fillStyle = th.box
      ctx.fill()
    }
    const dx = (1 - easeOutCubic(p)) * -S * 0.03
    let textTop = y
    if (row.when) {
      ctx.font = fontString({ family: 'sans', size: whenSize, weight: 800 })
      ctx.fillStyle = th.accent
      ctx.textAlign = 'left'
      ctx.textBaseline = 'middle'
      let shown = row.when
      while (shown.length > 1 && textWidth(ctx, shown) > room) shown = shown.slice(0, -1)
      ctx.fillText(shown, textX + dx, cy)
      textTop = y + whenSize * 1.45
    }
    const tf = fitText(ctx, row.what, room, Math.max(8, y + rowH - textTop - S * 0.01), { max: S * 0.038, min: S * 0.022, maxLines: 2, lineH: 1.3, family, weight: 600 })
    ctx.font = fontString({ family, size: tf.size, weight: 600 })
    const ty = row.when ? textTop : cy - (tf.lines.length * tf.size * tf.lineH) / 2
    tf.lines.forEach((line, j) => drawLine(ctx, line, textX + dx, ty + tf.size * tf.lineH * (j + 0.5), tf.size, 'left', { ink: th.ink, accent: th.accent, soft: th.soft }))
    ctx.restore()
  })
}

/** 名词解释（词典卡）：左边一道强调色竖条，大字名词 + 英文 / 拼音小字 + 细线 + 解释 */
function drawTerm(ctx: Ctx, r: Rect, term: string, alt: string, def: string, age: number, st: Style): void {
  const th = st.theme
  const S = st.S
  if ((!term.trim() && !def.trim()) || r.w < 8 || r.h < 8) return
  const family = fontFamily(st)
  const bar = Math.max(3, S * 0.008)
  const x0 = r.x + bar + S * 0.03
  const w0 = Math.max(8, r.x + r.w - x0)
  const tf = term.trim() ? fitText(ctx, term, w0, Math.min(r.h * 0.36, S * 0.24), { max: Math.min(S * 0.1, r.h * 0.26), min: S * 0.04, maxLines: 2, lineH: 1.18, family, weight: 900 }) : null
  const termH = tf ? tf.lines.length * tf.size * tf.lineH : 0
  const altSize = alt.trim() ? Math.min(S * 0.03, (tf?.size ?? S * 0.06) * 0.42) : 0
  const altH = altSize ? altSize * 1.7 : 0
  const gap = S * 0.028
  const df = def.trim() ? fitText(ctx, def, w0, Math.max(8, r.h - termH - altH - gap * 2), { max: S * 0.042, min: S * 0.025, maxLines: 6, lineH: 1.5, family, weight: 500 }) : null
  const defH = df ? df.lines.length * df.size * df.lineH : 0
  const blockH = termH + altH + (df ? gap * 2 + defH : 0)
  const top = r.y + Math.max(0, (r.h - blockH) * 0.35)
  ctx.save()
  ctx.fillStyle = th.accent
  ctx.fillRect(r.x, top, bar, blockH * easeOutCubic(clamp01(age / 0.4)))
  ctx.restore()
  if (tf) {
    const p = clamp01((age - 0.05) / 0.3)
    ctx.save()
    ctx.globalAlpha *= p
    ctx.font = fontString({ family, size: tf.size, weight: 900 })
    const lh = tf.size * tf.lineH
    tf.lines.forEach((line, j) => drawLine(ctx, line, x0, top + lh * (j + 0.5) + (1 - easeOutCubic(p)) * tf.size * 0.3, tf.size, 'left', { ink: th.accent, accent: th.ink }))
    ctx.restore()
  }
  if (altSize) {
    ctx.save()
    ctx.globalAlpha *= clamp01((age - 0.2) / 0.3)
    ctx.font = fontString({ family: 'sans', size: altSize, weight: 500 })
    ctx.fillStyle = th.muted
    ctx.textAlign = 'left'
    ctx.textBaseline = 'middle'
    let shown = alt.trim()
    while (shown.length > 1 && textWidth(ctx, shown) > w0) shown = shown.slice(0, -1)
    ctx.fillText(shown, x0, top + termH + altH * 0.5)
    ctx.restore()
  }
  if (df) {
    const ry = top + termH + altH + gap
    ctx.save()
    ctx.globalAlpha *= clamp01((age - 0.25) / 0.3)
    ctx.fillStyle = th.line
    ctx.fillRect(x0, ry, w0 * easeOutCubic(clamp01((age - 0.25) / 0.4)), Math.max(1, S * 0.0018))
    ctx.restore()
    ctx.font = fontString({ family, size: df.size, weight: 500 })
    const lh = df.size * df.lineH
    df.lines.forEach((line, j) => {
      const a = clamp01((age - 0.35 - j * 0.08) / 0.3)
      if (a <= 0) return
      ctx.save()
      ctx.globalAlpha *= a
      drawLine(ctx, line, x0, ry + gap + lh * (j + 0.5), df.size, 'left', { ink: th.ink, accent: th.accent, soft: th.soft })
      ctx.restore()
    })
  }
}

/** 新闻标题卡：强调色来源条（新华社 / 快讯…）从左边擦出来 + 宋体粗标题 + 报纸双线 + 话题标签 */
function drawHeadline(ctx: Ctx, r: Rect, headline: string, source: string, tags: string[], age: number, st: Style): void {
  const th = st.theme
  const S = st.S
  if (!headline.trim() || r.w < 8 || r.h < 8) return
  const stripH = Math.min(S * 0.058, r.h * 0.2)
  const src = source.trim() || st.topic.labels.headline || '最新消息'
  const tagText = tags
    .map((t) => t.trim().replace(/^#/, ''))
    .filter(Boolean)
    .slice(0, 4)
    .map((t) => `#${t}`)
    .join('  ')
  const tagSize = S * 0.028
  const tagH = tagText ? tagSize * 2 : 0
  const ruleH = S * 0.03
  const bodyH = Math.max(8, r.h - stripH - S * 0.03 - ruleH - tagH)
  const hf = fitText(ctx, headline, r.w, bodyH, { max: Math.min(S * 0.074, bodyH * 0.42), min: S * 0.034, maxLines: 4, lineH: 1.3, family: 'serif', weight: 900, balance: true })
  const textH = hf.lines.length * hf.size * hf.lineH
  const blockH = stripH + S * 0.03 + textH + ruleH + tagH
  const top = r.y + Math.max(0, (r.h - blockH) * 0.3)
  const ps = easeOutCubic(clamp01(age / 0.3))
  ctx.save()
  ctx.font = fontString({ family: 'sans', size: stripH * 0.5, weight: 800 })
  let shown = src
  while (shown.length > 1 && textWidth(ctx, shown) + stripH > r.w * 0.8) shown = shown.slice(0, -1)
  const sw = textWidth(ctx, shown) + stripH * 0.9
  ctx.beginPath()
  ctx.rect(r.x, top, sw * ps, stripH)
  ctx.clip()
  ctx.fillStyle = th.accent
  ctx.fillRect(r.x, top, sw, stripH)
  ctx.fillStyle = onAccent(th)
  ctx.textAlign = 'left'
  ctx.textBaseline = 'middle'
  ctx.fillText(shown, r.x + stripH * 0.45, top + stripH / 2 + stripH * 0.02)
  ctx.restore()
  const thick = Math.max(2, S * 0.003)
  ctx.save()
  ctx.fillStyle = th.ink
  ctx.fillRect(r.x + sw, top + stripH - thick, Math.max(0, r.w - sw) * ps, thick)
  ctx.restore()
  const ty = top + stripH + S * 0.03
  ctx.font = fontString({ family: 'serif', size: hf.size, weight: 900 })
  const lh = hf.size * hf.lineH
  hf.lines.forEach((line, i) => {
    const a = clamp01((age - 0.15 - i * 0.09) / 0.32)
    if (a <= 0) return
    ctx.save()
    ctx.globalAlpha *= a
    drawLine(ctx, line, r.x, ty + lh * (i + 0.5) + (1 - easeOutCubic(a)) * hf.size * 0.3, hf.size, 'left', { ink: th.ink, accent: th.accent, soft: th.soft, hl: clamp01((age - 0.45 - i * 0.09) / 0.35) })
    ctx.restore()
  })
  const ry = ty + textH + ruleH * 0.35
  const pr = easeOutCubic(clamp01((age - 0.3) / 0.4))
  ctx.save()
  ctx.fillStyle = th.ink
  ctx.fillRect(r.x, ry, r.w * pr, thick)
  ctx.fillRect(r.x, ry + thick * 2.2, r.w * pr, Math.max(1, thick * 0.45))
  ctx.restore()
  if (tagText) {
    ctx.save()
    ctx.globalAlpha *= clamp01((age - 0.5) / 0.3)
    const tf = fitText(ctx, tagText, r.w, tagH, { max: tagSize, min: S * 0.02, maxLines: 1, lineH: 1.4, family: 'sans', weight: 600 })
    ctx.font = fontString({ family: 'sans', size: tf.size, weight: 600 })
    if (tf.lines[0]) drawLine(ctx, tf.lines[0], r.x, ry + ruleH * 0.65 + tagH * 0.5, tf.size, 'left', { ink: th.muted, accent: th.accent })
    ctx.restore()
  }
}

const SWATCH_FALLBACK = ['#c2456b', '#d9776a', '#b5838d', '#8e5572', '#e8a598', '#6d4c5c']
const HEX_RE = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i

/** 色号色卡：一排圆形色块（带一点高光）弹出来，下面是名字和色值 */
function drawSwatch(ctx: Ctx, r: Rect, names: string[], colors: string | undefined, age: number, st: Style): void {
  const th = st.theme
  const S = st.S
  const hex = listOf(colors).filter((c) => HEX_RE.test(c))
  const list = names.map((w) => w.trim()).filter(Boolean)
  const n = Math.min(6, Math.max(list.length, hex.length))
  if (!n || r.w < 8 || r.h < 8) return
  // 窄高的格一列一个（色块大、名字读得清）
  const narrow = r.w < S * 0.5 && r.h > r.w * 1.5
  const per = narrow ? 1 : n <= 3 ? n : n === 4 ? 2 : 3
  const rowsN = Math.ceil(n / per)
  const gap = S * 0.03
  const cellW = (r.w - (per - 1) * gap) / per
  const nameSize = Math.min(S * (narrow ? 0.04 : 0.034), cellW * 0.16)
  const codeSize = nameSize * 0.68
  const nameH = nameSize * 1.5 + (hex.length ? codeSize * 1.5 : 0) + S * 0.012
  const cellH = Math.min((r.h - (rowsN - 1) * gap) / rowsN, cellW * (narrow ? 0.62 : 0.86) + nameH)
  const d = Math.max(8, Math.min(cellW * (narrow ? 0.6 : 0.82), cellH - nameH))
  const top = r.y + Math.max(0, (r.h - (rowsN * cellH + (rowsN - 1) * gap)) * 0.35)
  for (let i = 0; i < n; i += 1) {
    const row = Math.floor(i / per)
    const inRow = Math.min(per, n - row * per)
    const rowW = inRow * cellW + (inRow - 1) * gap
    const x = r.x + (r.w - rowW) / 2 + (i - row * per) * (cellW + gap)
    const y = top + row * (cellH + gap)
    const p = clamp01((age - i * 0.1) / 0.36)
    if (p <= 0) continue
    const color = hex[i] ?? SWATCH_FALLBACK[i % SWATCH_FALLBACK.length]
    const cx = x + cellW / 2
    const cy = y + d / 2
    const s = lerp(0.5, 1, easeOutBack(p))
    ctx.save()
    ctx.globalAlpha *= clamp01(p * 1.6)
    ctx.save()
    ctx.shadowColor = `${th.shadow}${(0.1 + 0.12 * st.shadow).toFixed(3)})`
    ctx.shadowBlur = S * 0.02
    ctx.shadowOffsetY = S * 0.006
    ctx.beginPath()
    ctx.arc(cx, cy, (d / 2) * s, 0, Math.PI * 2)
    ctx.fillStyle = color
    ctx.fill()
    ctx.restore()
    const hl = ctx.createRadialGradient(cx - d * 0.18, cy - d * 0.2, 0, cx - d * 0.18, cy - d * 0.2, d * 0.5)
    hl.addColorStop(0, 'rgba(255,255,255,0.38)')
    hl.addColorStop(1, 'rgba(255,255,255,0)')
    ctx.beginPath()
    ctx.arc(cx, cy, (d / 2) * s, 0, Math.PI * 2)
    ctx.fillStyle = hl
    ctx.fill()
    ctx.lineWidth = Math.max(1.5, S * 0.003)
    ctx.strokeStyle = th.dark ? 'rgba(255,255,255,0.2)' : 'rgba(255,255,255,0.85)'
    ctx.stroke()
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    const name = list[i] ?? ''
    if (name) {
      ctx.font = fontString({ family: fontFamily(st), size: nameSize, weight: 700 })
      let shown = name
      while (shown.length > 1 && textWidth(ctx, shown) > cellW) shown = shown.slice(0, -1)
      ctx.fillStyle = th.ink
      ctx.fillText(shown, cx, y + d + S * 0.012 + nameSize * 0.75)
    }
    if (hex[i]) {
      ctx.font = fontString({ family: 'sans', size: codeSize, weight: 500 })
      ctx.fillStyle = th.muted
      ctx.fillText(hex[i].toUpperCase(), cx, y + d + S * 0.012 + nameSize * 1.5 + codeSize * 0.75)
    }
    ctx.restore()
  }
}

/** 价格写法：纯数字前面加 ¥，其它照原样 */
const priceText = (p: string): string => (/^\d+(?:\.\d+)?$/.test(p) ? `¥${p}` : p)

/** 单品价签：一行一个吊牌（左边尖角 + 打孔），名字在左、价格（强调色）在右，从右边滑进来 */
function drawTags(ctx: Ctx, r: Rect, names: string[], prices: string | undefined, age: number, st: Style): void {
  const th = st.theme
  const S = st.S
  const list = names.map((w) => w.trim()).filter(Boolean).slice(0, 5)
  const ps = listOf(prices)
  if (!list.length || r.w < 8 || r.h < 8) return
  const n = list.length
  const gap = S * 0.022
  const rowH = Math.min((r.h - (n - 1) * gap) / n, S * (n === 1 ? 0.2 : n <= 2 ? 0.16 : 0.125))
  const top = r.y + Math.max(0, (r.h - (n * rowH + (n - 1) * gap)) * 0.32)
  const notch = rowH * 0.34
  const family = fontFamily(st)
  list.forEach((name, i) => {
    const p = clamp01((age - i * 0.13) / 0.36)
    if (p <= 0) return
    const y = top + i * (rowH + gap)
    const x = r.x + (1 - easeOutCubic(p)) * S * 0.06
    const w = r.w
    const rad = Math.min(S * 0.02, rowH * 0.22)
    ctx.save()
    ctx.globalAlpha *= p
    ctx.beginPath()
    ctx.moveTo(x + notch, y)
    ctx.lineTo(x + w - rad, y)
    ctx.arcTo(x + w, y, x + w, y + rad, rad)
    ctx.lineTo(x + w, y + rowH - rad)
    ctx.arcTo(x + w, y + rowH, x + w - rad, y + rowH, rad)
    ctx.lineTo(x + notch, y + rowH)
    ctx.lineTo(x, y + rowH / 2)
    ctx.closePath()
    ctx.save()
    ctx.shadowColor = `${th.shadow}${(0.05 + 0.08 * st.shadow).toFixed(3)})`
    ctx.shadowBlur = S * 0.014
    ctx.shadowOffsetY = S * 0.004
    ctx.fillStyle = i === 0 ? mix(th.box, th.accent, 0.08) : th.box
    ctx.fill()
    ctx.restore()
    ctx.lineWidth = Math.max(1, S * 0.0018)
    ctx.strokeStyle = th.line
    ctx.stroke()
    ctx.beginPath()
    ctx.arc(x + notch * 0.82, y + rowH / 2, Math.max(2, rowH * 0.075), 0, Math.PI * 2)
    ctx.fillStyle = th.card
    ctx.fill()
    ctx.strokeStyle = th.line
    ctx.stroke()
    const pad = rowH * 0.24
    const price = ps[i] ? priceText(ps[i]) : ''
    const priceSize = Math.min(S * 0.056, rowH * 0.42)
    ctx.font = fontString({ family: 'sans', size: priceSize, weight: 900 })
    const pw = price ? textWidth(ctx, price) : 0
    if (price) {
      ctx.fillStyle = th.accent
      ctx.textAlign = 'right'
      ctx.textBaseline = 'middle'
      ctx.fillText(price, x + w - pad, y + rowH / 2 + priceSize * 0.02)
    }
    const nx = x + notch * 1.55
    const room = Math.max(8, x + w - pad - (price ? pw + pad : 0) - nx)
    const nf = fitText(ctx, name, room, rowH * 0.8, { max: Math.min(S * 0.042, rowH * 0.34), min: S * 0.024, maxLines: 2, lineH: 1.25, family, weight: 700 })
    ctx.font = fontString({ family, size: nf.size, weight: 700 })
    const lh = nf.size * nf.lineH
    const ty = y + (rowH - nf.lines.length * lh) / 2
    nf.lines.forEach((line, j) => drawLine(ctx, line, nx, ty + lh * (j + 0.5), nf.size, 'left', { ink: th.ink, accent: th.accent }))
    ctx.restore()
  })
}

/** 一颗五角星，fill = 填满的比例（0..1，从左往右） */
function star(ctx: Ctx, cx: number, cy: number, R: number, fill: number, on: string, off: string): void {
  const path = (): void => {
    ctx.beginPath()
    for (let k = 0; k < 10; k += 1) {
      const rr = k % 2 === 0 ? R : R * 0.45
      const a = -Math.PI / 2 + (k * Math.PI) / 5
      const px = cx + Math.cos(a) * rr
      const py = cy + Math.sin(a) * rr
      if (k === 0) ctx.moveTo(px, py)
      else ctx.lineTo(px, py)
    }
    ctx.closePath()
  }
  path()
  ctx.fillStyle = off
  ctx.fill()
  if (fill <= 0) return
  ctx.save()
  ctx.beginPath()
  ctx.rect(cx - R, cy - R, R * 2 * clamp01(fill), R * 2)
  ctx.clip()
  path()
  ctx.fillStyle = on
  ctx.fill()
  ctx.restore()
}

/** 评分：一项 = 大分数 + 一排大星星 + 说明；几项 = 每行「维度名 ★★★★☆ 4.0」。超过 5 分的按 10 分制 */
function drawRating(ctx: Ctx, r: Rect, labels: string[], scores: string | undefined, caption: string, age: number, st: Style): void {
  const th = st.theme
  const S = st.S
  const vals = listOf(scores)
    .map((v) => Number(v))
    .filter((v) => Number.isFinite(v))
  const items = labels.map((w) => w.trim()).filter(Boolean)
  if ((!vals.length && !items.length) || r.w < 8 || r.h < 8) return
  const max = vals.some((v) => v > 5) ? 10 : 5
  const off = th.dark ? 'rgba(255,255,255,0.12)' : mix(th.box, th.line, 0.9)
  const family = fontFamily(st)
  if (vals.length <= 1 && items.length <= 1) {
    const v = clamp(vals[0] ?? 0, 0, max)
    const p = easeOutCubic(clamp01((age - 0.05) / 0.9))
    const cap = (caption || items[0] || '').trim()
    const capFit = cap ? fitText(ctx, cap, r.w, Math.min(r.h * 0.26, S * 0.12), { max: S * 0.042, min: S * 0.026, maxLines: 2, lineH: 1.32, family, weight: 600, balance: true }) : null
    const capH = capFit ? capFit.lines.length * capFit.size * capFit.lineH : 0
    const numSize = Math.min(S * 0.2, r.h * 0.34, r.w * 0.3)
    const R = Math.min(r.w / 12, numSize * 0.32)
    const blockH = numSize * 0.8 + S * 0.03 + R * 2 + (capFit ? S * 0.035 + capH : 0)
    const top = r.y + Math.max(0, (r.h - blockH) * 0.38)
    ctx.save()
    ctx.globalAlpha *= clamp01(age / 0.25)
    const shown = (v * p).toFixed(Number.isInteger(v) ? 0 : 1)
    ctx.font = fontString({ family: 'sans', size: numSize, weight: 900 })
    const nw = textWidth(ctx, shown)
    ctx.font = fontString({ family: 'sans', size: numSize * 0.32, weight: 700 })
    const uw = textWidth(ctx, ` / ${max}`)
    const x0 = r.x + (r.w - nw - uw) / 2
    ctx.textAlign = 'left'
    ctx.textBaseline = 'alphabetic'
    ctx.font = fontString({ family: 'sans', size: numSize, weight: 900 })
    ctx.fillStyle = th.accent
    ctx.fillText(shown, x0, top + numSize * 0.76)
    ctx.font = fontString({ family: 'sans', size: numSize * 0.32, weight: 700 })
    ctx.fillStyle = th.muted
    ctx.fillText(` / ${max}`, x0 + nw, top + numSize * 0.76)
    const sy = top + numSize * 0.8 + S * 0.03 + R
    const filled = (v / max) * 5 * p
    for (let k = 0; k < 5; k += 1) star(ctx, r.x + r.w / 2 + (k - 2) * R * 2.3, sy, R, filled - k, th.accent, off)
    ctx.restore()
    if (capFit) {
      ctx.save()
      ctx.globalAlpha *= clamp01((age - 0.4) / 0.3)
      ctx.font = fontString({ family, size: capFit.size, weight: 600 })
      const ct = sy + R + S * 0.035
      capFit.lines.forEach((line, j) => drawLine(ctx, line, r.x + r.w / 2, ct + capFit.size * capFit.lineH * (j + 0.5), capFit.size, 'center', { ink: th.ink, accent: th.accent, soft: th.soft }))
      ctx.restore()
    }
    return
  }
  const n = Math.min(6, Math.max(items.length, vals.length))
  const gap = S * 0.018
  const rowH = Math.min((r.h - (n - 1) * gap) / n, S * 0.11)
  const top = r.y + Math.max(0, (r.h - (n * rowH + (n - 1) * gap)) * 0.32)
  const R = Math.min(rowH * 0.26, r.w * 0.035)
  const numW = S * 0.1
  const starsW = R * 2.3 * 5
  const labelW = Math.max(8, r.w - starsW - numW - S * 0.03)
  for (let i = 0; i < n; i += 1) {
    const p = clamp01((age - i * 0.12) / 0.32)
    if (p <= 0) continue
    const y = top + i * (rowH + gap)
    const cy = y + rowH / 2
    const v = clamp(vals[i] ?? 0, 0, max)
    ctx.save()
    ctx.globalAlpha *= p
    rrPath(ctx, r.x, y, r.w, rowH, Math.min(S * 0.02, rowH * 0.3))
    ctx.fillStyle = th.box
    ctx.fill()
    ctx.lineWidth = Math.max(1, S * 0.0016)
    ctx.strokeStyle = th.line
    ctx.stroke()
    const lf = fitText(ctx, items[i] ?? '', labelW - S * 0.03, rowH * 0.8, { max: Math.min(S * 0.038, rowH * 0.4), min: S * 0.022, maxLines: 1, lineH: 1.2, family, weight: 700 })
    ctx.font = fontString({ family, size: lf.size, weight: 700 })
    if (lf.lines[0]) drawLine(ctx, lf.lines[0], r.x + S * 0.024, cy, lf.size, 'left', { ink: th.ink, accent: th.accent })
    const fillNow = (v / max) * 5 * easeOutCubic(clamp01((age - 0.15 - i * 0.12) / 0.6))
    const sx = r.x + labelW + R
    for (let k = 0; k < 5; k += 1) star(ctx, sx + k * R * 2.3, cy, R, fillNow - k, th.accent, off)
    ctx.font = fontString({ family: 'sans', size: Math.min(S * 0.04, rowH * 0.42), weight: 900 })
    ctx.fillStyle = th.accent
    ctx.textAlign = 'right'
    ctx.textBaseline = 'middle'
    ctx.fillText(v.toFixed(Number.isInteger(v) ? 0 : 1), r.x + r.w - S * 0.024, cy)
    ctx.restore()
  }
}

/** 百分比环：底环 + 强调色弧从 12 点钟方向转到目标值，中间数字跟着数，下面说明 */
function drawRing(ctx: Ctx, r: Rect, value: string, caption: string, age: number, st: Style): void {
  const th = st.theme
  const S = st.S
  const m = /(\d+(?:\.\d+)?)/.exec(value)
  if (!m || r.w < 8 || r.h < 8) return
  let pct = Number(m[1])
  if (!value.includes('%') && pct <= 1 && m[1].includes('.')) pct *= 100
  pct = clamp(pct, 0, 100)
  const decimals = m[1].includes('.') && value.includes('%') ? (m[1].split('.')[1]?.length ?? 0) : 0
  const family = fontFamily(st)
  const capFit = caption.trim() ? fitText(ctx, caption, r.w, Math.min(r.h * 0.28, S * 0.12), { max: S * 0.042, min: S * 0.026, maxLines: 2, lineH: 1.32, family, weight: 600, balance: true }) : null
  const capH = capFit ? capFit.lines.length * capFit.size * capFit.lineH : 0
  const capGap = capFit ? S * 0.04 : 0
  const R = Math.max(8, Math.min(r.w * 0.34, (r.h - capH - capGap) * 0.44, S * 0.26))
  const lw = R * 0.2
  const cx = r.x + r.w / 2
  const cy = r.y + Math.max(0, (r.h - 2 * R - lw - capGap - capH) * 0.4) + R + lw / 2
  const a = clamp01(age / 0.25)
  if (a <= 0) return
  const p = easeOutCubic(clamp01((age - 0.05) / 1.1))
  ctx.save()
  ctx.globalAlpha *= a
  ctx.lineWidth = lw
  ctx.beginPath()
  ctx.arc(cx, cy, R, 0, Math.PI * 2)
  ctx.strokeStyle = th.dark ? 'rgba(255,255,255,0.1)' : mix(th.box, th.line, 0.9)
  ctx.stroke()
  if (pct * p > 0.1) {
    ctx.beginPath()
    ctx.arc(cx, cy, R, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (pct / 100) * p)
    ctx.strokeStyle = th.accent
    ctx.lineCap = 'round'
    ctx.stroke()
  }
  const shown = (pct * p).toFixed(decimals)
  const size = R * 0.62
  ctx.font = fontString({ family: 'sans', size, weight: 900 })
  const nw = textWidth(ctx, shown)
  ctx.font = fontString({ family: 'sans', size: size * 0.45, weight: 800 })
  const pw = textWidth(ctx, '%')
  const x0 = cx - (nw + pw) / 2
  ctx.textAlign = 'left'
  ctx.textBaseline = 'alphabetic'
  ctx.font = fontString({ family: 'sans', size, weight: 900 })
  ctx.fillStyle = th.ink
  ctx.fillText(shown, x0, cy + size * 0.36)
  ctx.font = fontString({ family: 'sans', size: size * 0.45, weight: 800 })
  ctx.fillStyle = th.accent
  ctx.fillText('%', x0 + nw, cy + size * 0.36)
  ctx.restore()
  if (capFit) {
    ctx.save()
    ctx.globalAlpha *= clamp01((age - 0.4) / 0.35)
    ctx.font = fontString({ family, size: capFit.size, weight: 600 })
    const top = cy + R + lw / 2 + capGap
    capFit.lines.forEach((line, j) => drawLine(ctx, line, cx, top + capFit.size * capFit.lineH * (j + 0.5), capFit.size, 'center', { ink: th.ink, accent: th.accent, soft: th.soft }))
    ctx.restore()
  }
}

/** 公式（搭配公式 / 配方）：「白衬衫 + 牛仔裤 + 乐福鞋 = 通勤风」，一块块弹出来；一行放不下就竖着排 */
function drawFormula(ctx: Ctx, r: Rect, parts: string[], result: string, age: number, st: Style): void {
  const th = st.theme
  const S = st.S
  const items = parts.map((w) => w.trim()).filter(Boolean).slice(0, 4)
  if (!items.length || r.w < 8 || r.h < 8) return
  const res = result.trim()
  const family = fontFamily(st)
  type Tok = { text: string; kind: 'item' | 'op' | 'res' }
  const toks: Tok[] = []
  items.forEach((t, i) => {
    if (i) toks.push({ text: '+', kind: 'op' })
    toks.push({ text: t, kind: 'item' })
  })
  if (res) toks.push({ text: '=', kind: 'op' }, { text: res, kind: 'res' })
  const widthAt = (size: number): number => {
    let w = 0
    for (const t of toks) {
      ctx.font = fontString({ family, size, weight: t.kind === 'op' ? 900 : 700 })
      w += t.kind === 'op' ? size * 1.3 : textWidth(ctx, t.text) + size * 1.3
    }
    return w
  }
  let size = Math.min(S * 0.05, r.h * 0.22)
  const horiz = widthAt(S * 0.032) <= r.w
  const at = (i: number): number => i * 0.14
  const drawChip = (t: Tok, x: number, y: number, w: number, h: number, sz: number, p: number): void => {
    const s = lerp(0.6, 1, easeOutBack(p))
    ctx.save()
    ctx.globalAlpha *= clamp01(p * 1.6)
    ctx.translate(x + w / 2, y + h / 2)
    ctx.scale(s, s)
    if (t.kind === 'op') {
      ctx.font = fontString({ family: 'sans', size: sz * 1.1, weight: 900 })
      ctx.fillStyle = th.muted
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText(t.text, 0, sz * 0.02)
      ctx.restore()
      return
    }
    rrPath(ctx, -w / 2, -h / 2, w, h, h * 0.3)
    ctx.fillStyle = t.kind === 'res' ? th.accent : th.box
    ctx.fill()
    if (t.kind !== 'res') {
      ctx.lineWidth = Math.max(1, S * 0.0018)
      ctx.strokeStyle = th.line
      ctx.stroke()
    }
    ctx.font = fontString({ family, size: sz, weight: 700 })
    ctx.fillStyle = t.kind === 'res' ? onAccent(th) : th.ink
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    let shown = t.text
    while (shown.length > 1 && textWidth(ctx, shown) > w * 0.9) shown = shown.slice(0, -1)
    ctx.fillText(shown === t.text ? shown : `${shown}…`, 0, sz * 0.02)
    ctx.restore()
  }
  if (horiz) {
    while (size > S * 0.032 && widthAt(size) > r.w) size *= 0.94
    const total = widthAt(size)
    const h = size * 2.1
    let x = r.x + (r.w - total) / 2
    const y = r.y + Math.max(0, (r.h - h) * 0.4)
    toks.forEach((t, i) => {
      ctx.font = fontString({ family, size, weight: 700 })
      const w = t.kind === 'op' ? size * 1.3 : textWidth(ctx, t.text) + size * 1.3
      const p = clamp01((age - at(i)) / 0.32)
      if (p > 0) drawChip(t, x, y, w, h, size, p)
      x += w
    })
    return
  }
  const chips = toks.filter((t) => t.kind !== 'op').length
  const ops = toks.length - chips
  size = Math.max(S * 0.024, Math.min(S * 0.046, r.h / (chips * 2.1 + ops * 1.3)))
  const chipH = size * 2.1
  const opH = size * 1.3
  const total = chips * chipH + ops * opH
  let y = r.y + Math.max(0, (r.h - total) * 0.35)
  toks.forEach((t, i) => {
    const h = t.kind === 'op' ? opH : chipH
    ctx.font = fontString({ family, size, weight: 700 })
    const w = t.kind === 'op' ? r.w : Math.min(r.w, Math.max(r.w * 0.6, textWidth(ctx, t.text) + size * 1.6))
    const p = clamp01((age - at(i)) / 0.32)
    if (p > 0) drawChip(t, r.x + (r.w - w) / 2, y, w, h, size, p)
    y += h
  })
}

/** 标题栏里的标题（头像标题栏 / 新闻播报的第二格）：左边一道强调色竖条 + 粗体大字，上下居中 */
function drawTitle(ctx: Ctx, r: Rect, text: string, age: number, st: Style): void {
  const th = st.theme
  const S = st.S
  if (!text.trim() || r.w < 8 || r.h < 8) return
  const bar = Math.max(3, S * 0.008)
  const x0 = r.x + bar + S * 0.024
  const family = fontFamily(st)
  const fit = fitText(ctx, text, Math.max(8, r.x + r.w - x0), r.h * 0.94, { max: Math.min(S * 0.064, r.h * 0.4), min: S * 0.03, maxLines: 3, lineH: 1.28, family, weight: 900, balance: true })
  const lh = fit.size * fit.lineH
  const total = lh * fit.lines.length
  const top = r.y + (r.h - total) / 2
  ctx.save()
  ctx.fillStyle = th.accent
  ctx.fillRect(r.x, top + total * 0.06, bar, total * 0.88 * easeOutCubic(clamp01(age / 0.35)))
  ctx.restore()
  ctx.font = fontString({ family, size: fit.size, weight: 900 })
  fit.lines.forEach((line, i) => {
    const a = clamp01((age - 0.05 - i * 0.09) / 0.3)
    if (a <= 0) return
    ctx.save()
    ctx.globalAlpha *= a
    drawLine(ctx, line, x0, top + lh * (i + 0.5) + (1 - easeOutCubic(a)) * fit.size * 0.3, fit.size, 'left', { ink: th.ink, accent: th.accent, soft: th.soft, hl: clamp01((age - 0.3 - i * 0.09) / 0.35) })
    ctx.restore()
  })
}

// ── 一个状态的内容 ─────────────────────────────────────────────────────

/** 素材在哪条片段上：视频比这一段短时工具把同一条视频接着摆了几段，这一刻在场的是哪段就画哪段 */
function srcFor(sources: SplitPaintSource[], ids: string[]): SplitPaintSource | null {
  return ids.length ? sources.find((s) => Boolean(s.clipId) && ids.includes(s.clipId as string)) ?? null : null
}

/** 一份内容画进一个格：小标题 + 内容（role = title 是标题栏：不画小标题，重点句当标题画） */
function drawContent(ctx: Ctx, part: PartLike, r: Rect, age: number, sources: SplitPaintSource[], st: Style, role: 'a' | 'b' | 'title'): void {
  if (age <= 0 || part.k === 'host' || r.w < 8 || r.h < 8) return
  // Position the label and short sentence together, using the real font metrics.
  const label = labelOf(part, st, role)
  if (part.k === 'sentence' && role !== 'title' && part.tx?.trim() && r.h > st.S * 0.33) {
    const lh = label ? st.S * 0.093 : 0
    const fit = sentenceFit(ctx, { ...r, h: r.h - lh }, part.tx, st, false)
    const used = fit.size * fit.lineH * fit.lines.length + lh
    const room = Math.max(0, r.h - used)
    const dy = room * 0.465
    r = { ...r, y: r.y + dy, h: r.h - dy }
  }
  const lh = drawLabel(ctx, r, label, st, clamp01(age / 0.25))
  const off = lh ? lh + st.S * 0.016 : 0
  const body: Rect = { x: r.x, y: r.y + off, w: r.w, h: r.h - off }
  const words = part.w ?? []
  switch (part.k) {
    case 'sentence':
      if (role === 'title') drawTitle(ctx, body, part.tx ?? '', age, st)
      else drawSentence(ctx, body, part.tx ?? '', age, st)
      break
    case 'keywords':
      drawChips(ctx, body, words, age, st)
      break
    case 'list':
      drawRows(ctx, body, words, age, st, false)
      break
    case 'media': {
      const groups = [part.m ? [part.m, ...(part.mx ?? [])] : [], ...(part.g ?? [])].filter((g) => g.length)
      if (groups.length >= 2) drawGallery(ctx, body, groups.map((g) => srcFor(sources, g)), words, part.fit ?? 'cover', part.tx ?? '', age, st)
      else drawMedia(ctx, body, srcFor(sources, groups[0] ?? []), part.fit ?? 'cover', part.tx ?? '', age, st)
      break
    }
    case 'mg':
      switch (part.mg ?? 'steps') {
        case 'steps':
          drawSteps(ctx, body, words, age, st)
          break
        case 'counter':
          drawCounter(ctx, body, part.n ?? '', part.tx ?? '', age, st)
          break
        case 'bars':
          drawBars(ctx, body, words, part.n ?? '', age, st)
          break
        case 'checklist':
          drawRows(ctx, body, words, age, st, true)
          break
        case 'compare':
          drawCompare(ctx, body, words, age, st)
          break
        case 'quote':
          drawQuote(ctx, body, part.tx ?? '', age, st)
          break
        case 'timeline':
          drawTimeline(ctx, body, words, part.n, age, st)
          break
        case 'term':
          drawTerm(ctx, body, part.n || words[0] || '', (part.n ? words[0] : words[1]) ?? '', part.tx ?? '', age, st)
          break
        case 'headline':
          drawHeadline(ctx, body, part.tx ?? '', part.n ?? '', words, age, st)
          break
        case 'swatch':
          drawSwatch(ctx, body, words, part.n, age, st)
          break
        case 'tags':
          drawTags(ctx, body, words, part.n, age, st)
          break
        case 'rating':
          drawRating(ctx, body, words, part.n, part.tx ?? '', age, st)
          break
        case 'ring':
          drawRing(ctx, body, part.n ?? '', part.tx ?? '', age, st)
          break
        case 'formula':
          drawFormula(ctx, body, words, part.tx ?? '', age, st)
          break
      }
      break
  }
}

function drawState(ctx: Ctx, state: TalkCardState, geom: StateGeom, age: number, sources: SplitPaintSource[], st: Style): void {
  if (age <= 0 || state.k === 'host') return
  /** 海报版：格子先铺一张自己的小卡（跟着内容进场），内容画进缩进去的那一块 */
  const cell = (r: Rect, a: number): Rect => {
    if (!st.poster) return r
    paintPosterCell(ctx, r, st.S, 'paper', easeOutCubic(a / 0.35))
    return posterInset(r, st.S)
  }
  if (geom.a && geom.b && !geom.tpl.b && state.k === 'media' && state.tx?.trim()) {
    drawContent(ctx, { ...state, tx: undefined }, cell(geom.a, age), age, sources, st, 'a')
    drawContent(ctx, { k: 'sentence', tx: state.tx, lb: '' }, cell(geom.b, age), age, sources, st, 'b')
    return
  }
  if (geom.a) drawContent(ctx, state, cell(geom.a, age), age, sources, st, 'a')
  const b0 = geom.b
  if (!b0) return
  if (state.x) {
    // 标题栏和主内容一起出；第二个内容格晚 0.3 秒
    const title = Boolean(geom.tpl.bTitle)
    const ageB = title ? age : age - 0.3
    drawContent(ctx, state.x, cell(b0, ageB), ageB, sources, st, title ? 'title' : 'b')
  } else if (state.k === 'sentence' && state.w?.length) {
    // 老方案：重点句 + 关键词（三明治 / 两栏）
    const b = cell(b0, age - 0.3)
    const label = st.labels === 'none' ? '' : topicLabel(st.topic, 'keywords', st.labels)
    const lh = drawLabel(ctx, b, label, st, clamp01((age - 0.3) / 0.25))
    drawChips(ctx, { x: b.x, y: b.y + (lh ? lh + st.S * 0.016 : 0), w: b.w, h: b.h - (lh ? lh + st.S * 0.016 : 0) }, state.w, age - 0.3, st)
  }
}

/** 字幕格里的字幕：居中，最多两行（窄格三行），放不下就缩字；ink / accent 不写用主题的（海报版黑卡上用白字） */
function drawSub(ctx: Ctx, r: Rect, text: string, alpha: number, st: Style, ink?: string, accent?: string): void {
  const th = { ...st.theme, ink: ink ?? st.theme.ink, accent: accent ?? st.theme.accent }
  const S = st.S
  if (!text.trim() || alpha <= 0) return
  const narrow = r.w < S * 0.6
  const fit = fitText(ctx, text, r.w * 0.96, r.h * 0.92, { max: S * 0.041 * st.subScale, min: S * 0.026, maxLines: narrow ? 3 : 2, lineH: 1.34, family: 'sans', weight: 500, balance: true })
  ctx.save()
  ctx.globalAlpha *= alpha
  ctx.font = fontString({ family: 'sans', size: fit.size, weight: 500 })
  const total = fit.lines.length * fit.size * fit.lineH
  const top = r.y + (r.h - total) / 2
  fit.lines.forEach((line, i) => drawLine(ctx, line, r.x + r.w / 2, top + fit.size * fit.lineH * (i + 0.5), fit.size, 'center', { ink: th.ink, accent: th.accent }))
  ctx.restore()
}

// ── 没有方案时：轮着演示 ──────────────────────────────────────────────

const DEMO_STEP = 2.6
const M0 = '__demo_media_0__'
const M1 = '__demo_media_1__'

/** 演示里的一段：版式写竖屏的（横屏按对应表换）；need = 要几路演示素材，不够就换成 alt */
type DemoState = Omit<TalkCardState, 't'> & { need?: number; alt?: Omit<TalkCardState, 't'> }

/** 每套题材模板的演示（效果面板缩略图、手动加的效果条没有方案时轮着放） */
const DEMOS: Record<TalkTopicKey, DemoState[]> = {
  talk: [
    { k: 'sentence', tp: 'p-top-circle', tx: '今天和你分享\n**一个很实用的方法**' },
    { k: 'keywords', tp: 'p-bottom-circle', w: ['专注', '成长', '复利'] },
    { k: 'media', tp: 'p-corner', m: M0, tx: '才九十九元', need: 1, alt: { k: 'mg', tp: 'p-corner', mg: 'counter', n: '99元', tx: '才九十九元' } },
    { k: 'list', tp: 'p-side', w: ['看手腕内侧血管', '在嘴唇上试色', '别信不沾杯'] }
  ],
  science: [
    { k: 'mg', tp: 'p-corner-left', mg: 'term', n: '黑洞', w: ['Black Hole'], tx: '引力大到连**光**都逃不出去的天体' },
    { k: 'media', tp: 'p-badge', m: M0, x: { k: 'sentence', tx: '它是怎么**形成**的？' }, need: 1, alt: { k: 'mg', tp: 'p-badge', mg: 'steps', w: ['恒星燃尽', '核心坍缩', '形成黑洞'], x: { k: 'sentence', tx: '它是怎么**形成**的？' } } },
    { k: 'mg', tp: 'p-top-circle', mg: 'ring', n: '85%', tx: '宇宙里的物质大多是**暗物质**' },
    { k: 'mg', tp: 'p-top-mini', mg: 'timeline', w: ['1916：广义相对论预言', '1971：发现天鹅座 X-1', '2019：第一张黑洞照片'] }
  ],
  news: [
    { k: 'media', tp: 'p-news', m: M0, x: { k: 'mg', mg: 'headline', tx: '多国就**关税**问题展开新一轮磋商', n: '快讯' }, need: 1, alt: { k: 'mg', tp: 'p-news', mg: 'bars', w: ['一月', '二月', '三月'], n: '32,48,61', x: { k: 'mg', mg: 'headline', tx: '多国就**关税**问题展开新一轮磋商', n: '快讯' } } },
    { k: 'mg', tp: 'p-top-wide', mg: 'timeline', w: ['3月：首轮谈判', '6月：达成框架', '9月：正式签署'] },
    { k: 'mg', tp: 'p-corner', mg: 'bars', w: ['2022', '2023', '2024'], n: '120,168,215', lb: '贸易额（亿美元）' },
    { k: 'mg', tp: 'p-bottom-wide', mg: 'quote', tx: '对话比对抗**更有力量**' }
  ],
  explain: [
    { k: 'mg', tp: 'p-badge', mg: 'steps', w: ['审题', '找等量关系', '列方程', '验算'], x: { k: 'sentence', tx: '**四步**解出应用题' } },
    { k: 'mg', tp: 'p-corner-left', mg: 'formula', w: ['读懂题意', '等量关系'], tx: '方程' },
    { k: 'mg', tp: 'p-top-circle', mg: 'compare', w: ['死记硬背公式', '理解推导过程'] },
    { k: 'mg', tp: 'p-side', mg: 'checklist', w: ['单位统一了吗', '答句写了吗', '验算过吗'] }
  ],
  beauty: [
    { k: 'mg', tp: 'p-top-circle', mg: 'swatch', w: ['豆沙', '枫叶', '番茄'], n: '#b5656b,#b5462f,#d6402a' },
    { k: 'media', tp: 'p-duo', m: M0, lb: '上妆前', x: { k: 'media', m: M1, lb: '上妆后' }, need: 2, alt: { k: 'mg', tp: 'p-bottom-wide', mg: 'compare', w: ['厚涂一层', '薄涂两层'] } },
    { k: 'mg', tp: 'p-corner', mg: 'steps', w: ['妆前乳', '遮瑕', '散粉定妆'] },
    { k: 'mg', tp: 'p-bottom-wide', mg: 'rating', w: ['持妆', '显色', '滋润'], n: '4.5,5,3.5' }
  ],
  fashion: [
    { k: 'mg', tp: 'p-tall-left', mg: 'tags', w: ['白衬衫', '直筒牛仔裤', '乐福鞋'], n: '199,259,399' },
    { k: 'mg', tp: 'p-tall-right', mg: 'formula', w: ['白衬衫', '牛仔裤', '乐福鞋'], tx: '通勤风' },
    { k: 'mg', tp: 'p-tall-left', mg: 'swatch', w: ['燕麦', '驼色', '奶白'], n: '#d8c8b0,#b08457,#f3ecdf' },
    { k: 'media', tp: 'p-duo', m: M0, lb: '搭配一', x: { k: 'media', m: M1, lb: '搭配二' }, need: 2, alt: { k: 'keywords', tp: 'p-tall-right', w: ['简约', '通勤', '显高'] } }
  ],
  finance: [
    { k: 'mg', tp: 'p-top-circle', mg: 'counter', n: '3.1%', tx: '一年期贷款市场报价利率' },
    { k: 'mg', tp: 'p-corner', mg: 'bars', w: ['一季度', '二季度', '三季度'], n: '5.3,4.7,4.6', lb: 'GDP 增速（%）' },
    { k: 'mg', tp: 'p-badge', mg: 'ring', n: '62%', tx: '家庭资产里房产的占比', x: { k: 'sentence', tx: '**六成**家底在房子上' } },
    { k: 'media', tp: 'p-news', m: M0, x: { k: 'mg', mg: 'headline', tx: '央行宣布**降准** 0.5 个百分点', n: '财经快讯' }, need: 1, alt: { k: 'mg', tp: 'p-news', mg: 'counter', n: '0.5%', tx: '降准幅度', x: { k: 'mg', mg: 'headline', tx: '央行宣布**降准** 0.5 个百分点', n: '财经快讯' } } }
  ],
  tech: [
    { k: 'list', tp: 'p-side', w: ['6.7 英寸 OLED', '5000mAh 电池', '一亿像素主摄'], lb: '参数' },
    { k: 'mg', tp: 'p-corner', mg: 'bars', w: ['A 机', 'B 机', 'C 机'], n: '1480,1720,2050', lb: '多核跑分' },
    { k: 'mg', tp: 'p-top-circle', mg: 'rating', w: ['性能', '续航', '拍照'], n: '4.5,4,5' },
    { k: 'media', tp: 'p-corner-left', m: M0, tx: '实拍样张', need: 1, alt: { k: 'mg', tp: 'p-bottom-wide', mg: 'tags', w: ['8+256G', '12+512G'], n: '3999,4799' } }
  ],
  food: [
    { k: 'list', tp: 'p-side', w: ['五花肉 500 克', '冰糖 30 克', '生抽两勺', '老抽一勺'] },
    { k: 'mg', tp: 'p-corner', mg: 'steps', w: ['焯水', '炒糖色', '小火炖一小时'] },
    { k: 'media', tp: 'p-bottom-circle', m: M0, tx: '出锅的样子', need: 1, alt: { k: 'mg', tp: 'p-bottom-circle', mg: 'rating', n: '4.8', tx: '这家红烧肉**真的绝**' } },
    { k: 'mg', tp: 'p-bottom-wide', mg: 'tags', w: ['招牌红烧肉', '梅菜扣肉'], n: '58,48' }
  ]
}

function demoPlan(topic: TalkTopicKey, mediaCount: number): TalkCardPlan {
  const list = DEMOS[topic] ?? DEMOS.talk
  const states: TalkCardState[] = list.map((d, i) => {
    const use = (d.need ?? 0) > mediaCount && d.alt ? d.alt : d
    const { need: _need, alt: _alt, ...rest } = use as DemoState
    // 未编排的三路预览也要展示人像以外的两路素材。正式方案仍按保存的素材 ID 绘制。
    if (topic === 'talk' && mediaCount >= 2 && rest.k === 'media' && rest.m === M0 && !rest.x) {
      return { ...rest, t: DEMO_STEP * i, tp: 'p-duo', x: { k: 'media', m: M1 } }
    }
    return { ...rest, t: DEMO_STEP * i }
  })
  return { v: 1, s: states, c: [] }
}

// ── 入口 ─────────────────────────────────────────────────────────────

/** 方案里所有素材格用到的片段（主内容、多图、第二格） */
function planMediaIds(plan: TalkCardPlan): Set<string> {
  const out = new Set<string>()
  const add = (p: Omit<TalkCardPart, 'k'> | undefined): void => {
    if (!p) return
    for (const id of [p.m, ...(p.mx ?? []), ...(p.g ?? []).flat()]) if (id) out.add(id)
  }
  for (const s of plan.s) {
    add(s)
    add(s.x)
  }
  return out
}

/** 人像片段：方案里记着的那几段优先；对不上就用最下面一条不是素材的 */
function pickPerson(plan: TalkCardPlan, sources: SplitPaintSource[], demo: boolean): SplitPaintSource | null {
  if (!sources.length) return null
  if (!demo && plan.h?.length) {
    const ids = new Set(plan.h)
    const hit = sources.filter((s) => s.clipId && ids.has(s.clipId)).sort((a, b) => (a.lane ?? 1) - (b.lane ?? 1))
    if (hit.length) return hit[hit.length - 1]
    // 抠像模式：抠好的人像这一刻不在就空着，不拿没抠的原画面顶上（形状上沿会露出原来的背景）
    if (plan.pm === 'cutout') return null
  }
  const mats = planMediaIds(plan)
  const rest = sources.filter((s) => !s.clipId || !mats.has(s.clipId)).sort((a, b) => (a.lane ?? 1) - (b.lane ?? 1))
  return rest[0] ?? null
}

// A card can change layout many times while the video stays on the same track.
// Keep the fading copy of the previous state associated with its own clip.
function cardSection(plan: TalkCardPlan, index: number, role: string, name: string, frameSec: number, trans: number) {
  const state = plan.s[index]
  const next = plan.s[index + 1]
  const startFrame = frameSec > 0 && index ? Math.max(0, Math.floor((state.t - 0.001) / frameSec + 0.5)) : 0
  let endFrame: number | undefined
  if (next && frameSec > 0) {
    const continuous = state.k === 'media' && next.k === 'media' && state.tp === next.tp &&
      state.sh === next.sh && !!state.tx === !!next.tx
    const fade = continuous ? Math.max(0.06, Math.min(trans * 0.3 + 0.063, 0.245)) : phaseOf(plan, index + 1, trans).outEnd
    endFrame = Math.ceil((next.t + (role === 'host' ? -0.001 : fade)) / frameSec - 0.5)
  }
  return { id: 'card-' + role + index, name: '第' + (index + 1) + '段' + name, startFrame, endFrame }
}

export function paintTalkCard(
  dest: CanvasRenderingContext2D,
  width: number,
  height: number,
  sources: SplitPaintSource[],
  values: MotionValues,
  time: number,
  frameSec = 0
): void {
  dest.save()
  dest.globalCompositeOperation = 'source-over'
  dest.filter = 'none'
  dest.globalAlpha = 1
  try {
    const st = styleOf(values, width, height)
    const fr = cardFrame(width, height, st.poster ? 'poster' : 'card')
    const stored = decodeTalkCardPlan(values.plan)
    // 效果面板缩略图：几路演示素材同一刻开始、没有片段 id → 演示
    const thumb = sources.length > 0 && !sources.some((s) => s.clipId)
    const demo = !stored || !stored.s.length || thumb
    const ordered = [...sources].sort((a, b) => (a.lane ?? 1) - (b.lane ?? 1))
    const plan = demo ? demoPlan(st.topic.key, Math.max(0, ordered.length - 1)) : (stored as TalkCardPlan)
    const t = demo ? (time % (DEMO_STEP * plan.s.length)) + (frameSec || 0) / 2 : time + (frameSec || 0) / 2
    paintBack(dest, width, height, fr, st)
    const f = talkCardFrameAt(width, height, plan, t, st.trans, fr)
    if (!f) return
    const section = (index: number, role: string, name: string) => cardSection(plan, index, role, name, demo ? 0 : frameSec, st.trans)
    if (st.tintShift && f.tint > 1e-3) paintSection(dest, section(f.cur.index, 'tint', '换色'),
      surface => paintCardSurface(surface, fr, st.theme.card2, f.tint, st))
    // 卡片边框带的花纹和边框：换底色那层会盖住它，所以每帧在上面再贴一次（缓存图）
    if (st.bgPat !== 'none' || st.border !== 'none') {
      paintSection(dest, { id: 'card-edge', name: '卡片边框' }, surface => drawOverlay(surface, fr, st),
        () => overlayOf(width, height, fr, st))
    }
    // 间隙的线、空白处的小图形：跟着各自状态的内容淡入淡出
    if (f.prev) {
      dest.save()
      dest.globalAlpha = f.prev.alpha
      const prev = f.prev
      paintSection(dest, section(prev.index, 'decor', '装饰'), surface =>
        drawDecor(surface, prev.state, prev.geom, Math.max(prev.age, 30), st, fr, width, height))
      dest.restore()
    }
    paintSection(dest, section(f.cur.index, 'decor', '装饰'), surface =>
      drawDecor(surface, f.cur.state, f.cur.geom, f.cur.age, st, fr, width, height))
    const person = pickPerson(plan, ordered, demo)
    const mediaSources = demo ? ordered.slice(1).map((s, i) => ({ ...s, clipId: `__demo_media_${i}__` })) : sources
    // 每段自己的取景（工具在这一段中间量的人脸框）；换版式时跟着窗口一起从上一段的取景挪过去
    const boxOf = (s: TalkCardState | undefined): FaceBox | undefined => {
      if (!s?.fb || !person || (s.fc && s.fc !== person.clipId)) return person?.face ?? undefined
      return { x: s.fb[0], y: s.fb[1], w: s.fb[2], h: s.fb[3] }
    }
    const curBox = boxOf(f.cur.state)
    const fromBox = f.move < 1 && f.cur.index > 0 ? boxOf(plan.s[f.cur.index - 1]) : undefined
    const faceBox = curBox && fromBox ? { x: lerp(fromBox.x, curBox.x, f.move), y: lerp(fromBox.y, curBox.y, f.move), w: lerp(fromBox.w, curBox.w, f.move), h: lerp(fromBox.h, curBox.h, f.move) } : curBox
    // 全身窗（穿搭）按全身取景；换版式时从上一段的取景方式渐变过去
    const bodyOf = (s: TalkCardState | undefined): number => (s && stateGeom(width, height, s, fr).tpl.face.body ? 1 : 0)
    const curBody = f.cur.geom.tpl.face.body ? 1 : 0
    const body = f.move < 1 && f.cur.index > 0 ? lerp(bodyOf(plan.s[f.cur.index - 1]), curBody, f.move) : curBody
    paintSection(dest, section(f.cur.index, 'host', '人物窗'), surface =>
      drawFace(surface, f.face, f.faceSlot, person, !demo && plan.pm === 'cutout', st, numParam(values, 'zoom', 1), demo ? undefined : faceBox, body))
    const drawPanel = (part: typeof f.cur, age: number) =>
      paintSection(dest, section(part.index, 'body', '内容'), surface => drawState(surface, part.state, part.geom, age, mediaSources, st))
    if (f.prev) {
      dest.save()
      dest.globalAlpha = f.mediaMix === undefined ? f.prev.alpha : 1
      if (f.mediaMix === undefined) dest.translate(0, -(1 - f.prev.alpha) * st.S * 0.012)
      drawPanel(f.prev, Math.max(f.prev.age, 30))
      dest.restore()
    }
    if (f.mediaMix !== undefined) {
      dest.save()
      dest.globalAlpha *= f.mediaMix
      drawPanel(f.cur, Math.max(1, f.cur.age))
      dest.restore()
    } else drawPanel(f.cur, f.cur.age)
    if (st.subtitles) {
      // 海报版：字幕格是一张黑色小卡（一直在，跟着版式挪），白字、亮红强调
      // 换版式挪位置的中段字幕卡先隐掉（挪到一半会和正在挪的人像窗叠在一起），到了新位置再出来
      const subA = st.poster && f.move < 1 ? clamp01((Math.abs(f.move * 2 - 1) - 0.5) / 0.4) : 1
      if (st.poster) paintSection(dest, { id: 'card-strip', name: '字幕底板' }, surface => paintPosterCell(surface, f.sub, st.S, 'ink', subA))
      const cue = demo ? null : cueAt(plan, t)
      if (cue && subA > 0) {
        paintSection(dest, {
          id: 'card-sub' + cue.index, name: '字幕 ' + (cue.index + 1),
          startFrame: frameSec > 0 ? Math.max(0, Math.ceil((cue.start - 0.001) / frameSec - 0.5)) : undefined,
          endFrame: frameSec > 0 ? Math.floor((cue.end + 0.001) / frameSec + 0.5) : undefined
        }, surface => {
          if (st.poster) drawSub(surface, posterInset(f.sub, st.S), cue.text, cue.alpha * subA, st, '#ffffff', '#ff5c7a')
          else drawSub(surface, f.sub, cue.text, cue.alpha, st)
        })
      }
    }
  } finally {
    dest.restore()
  }
}
