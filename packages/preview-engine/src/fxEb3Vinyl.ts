/**
 * 视频效果「多层版式」：第三十六种剪辑风格「黑胶唱片」（fx-eb3-vinyl）。
 *
 * 照参考图（深灰底上一张方形唱片封套：封面是一张大图，左边一条竖着的色条印着竖排大标题、小字、条码和圆形小标；
 * 一张半透明蓝色黑胶从封套右边抽出一半，标签上是封面的缩小版）提炼：
 * 画面里**三张唱片排成一列**，三张封套的封面都一样（主画面 + 侧条标题），只是颜色和滤镜不同：
 * 上面一张冷蓝双色、中间一张原色、下面一张绯红双色（可换）。
 * - **中间那张唱片是字幕**：字幕按 1–3 个字一组刻在唱片的纹路上，唱片一直顺时针转，字从右边转进来、
 *   转到正下方那一刻就是在念它（亮起来、放大一点），再往左转进封套里。转是连续的（只看效果条里的秒数，
 *   不按圈重复），每句的字按念的快慢排开，转到哪念到哪。
 * 三张唱片一样大、位置固定，标签上都是原色主画面（滤镜只在封套上）。
 * - **上面那张是素材 / MG**：讲到素材时只把这一行的封套往左挪开（封套样子不变、唱片不动），露出整张唱片，
 *   素材印在外环上（纹路叠在上面），讲完封套挪回来。
 * - **下面那张是重点词**：讲到重点词时同样只挪开封套，外环铺一圈米白，重点词沿外环印一圈跟着转。
 * 每张唱片只有外环放内容，中间的封面标签任何时候都不换、不缩。
 * 不抠像。
 *
 * 眉头注释不 import 引擎（技能索引自检会把引擎换成桩），元件表照本文件写，改元件时一起改。
 */

import { withCards } from './fxEb3Cards'
import { trySubFx } from './fxEb3Subs'
import { boolParam, numParam as wnum, strParam as wstr, type MotionValues } from './motionParams'
import { effectFont } from './effectFonts'
import { easeInOut, easeOut, type Eb3EffectDef, type Eb3Painter } from './fxEb3'
import { B, C, I, R, Sel, T, clamp, clamp01, faceRect, frameOf, hash, pictOf, sec, timeOf, type Box, type Ctx, type FxItem, type Pict } from './fxWgKit'

const TONES: Array<[string, string]> = [
  ['blue', '冷蓝双色'],
  ['red', '绯红双色'],
  ['gold', '暖金双色'],
  ['green', '墨绿双色'],
  ['violet', '紫罗兰双色'],
  ['mono', '黑白高反差'],
  ['none', '原色']
]
/** 双色滤镜：暗部色、亮部色 */
const TONE_INK: Record<string, [string, string]> = {
  blue: ['#071463', '#c4dcff'],
  red: ['#4a0612', '#ffcdbd'],
  gold: ['#3a2104', '#ffe3a3'],
  green: ['#05301d', '#c9f6d9'],
  violet: ['#230946', '#ead4ff']
}
const FONTS: Array<[string, string]> = [
  ['heavy', '思源黑体 Heavy'],
  ['anton', 'Anton（英文窄粗，像参考图）'],
  ['bebas', 'Bebas Neue（英文窄体）'],
  ['serif', '思源宋体 Heavy'],
  ['kuaile', '站酷快乐体']
]

export const EB3VINYL_EFFECT_ASSETS: Eb3EffectDef[] = [
  {
    id: 'fx-eb3-vinyl',
    name: '黑胶唱片（整片：三张唱片排成一列，封套封面都是主画面 + 侧条标题、只是颜色滤镜不同；中间那张唱片顺时针转着把字幕一组组刻出来，讲到素材 / 重点词只把上 / 下那只封套往左挪开，唱片外环印出素材 / 一圈重点词（中间封面标签不变）；三张唱片一样大、不动。加在口播片段上，不抠像）',
    category: 'eb3',
    durationFrames: 300,
    params: [
      T('title', '封面侧条上的竖排大标题（三张一样）', '色号日记'),
      T('tag', '侧条顶上的小标（空 = 不要）', 'VOL.36'),
      T('note', '侧条里一行竖排小字（空 = 不要）', 'SIDE A · 每天一支'),
      T('words', '重点词（「秒 文字」用 | 分隔，/ 换行；下面那只封套挪开，沿唱片外环印一圈，停 hold 秒；字前面加 % = 大数字卡（数字/说明）、> = 清单卡（a/b/c）、" = 金句卡、= = 对比卡（左/右））', ''),
      Sel('topTone', '上面那张封面的滤镜', 'look', 'blue', TONES),
      Sel('botTone', '下面那张封面的滤镜', 'look', 'red', TONES),
      C('topDisc', '上面唱片 / 侧条颜色', '#2443e6'),
      C('midDisc', '中间唱片颜色', '#141416'),
      C('midPanel', '中间封面侧条颜色', '#f2eee6'),
      C('botDisc', '下面唱片 / 侧条颜色', '#e0262f'),
      C('bg', '背景', '#1d1d20'),
      Sel('font', '标题 / 重点词字体', 'look', 'heavy', FONTS),
      Sel('sfont', '刻在唱片上的字幕字体', 'look', 'heavy', [
        ['heavy', '思源黑体 Heavy'],
        ['serif', '思源宋体 Heavy'],
        ['kuaile', '站酷快乐体']
      ]),
      R('size', '字幕字号（相对唱片半径）', 'look', 0.15, 0.32, 0.01, 0.24),
      R('zoom', '封面里主画面放大多少', 'look', 1, 2, 0.01, 1.25),
      R('grooves', '唱片纹路多明显', 'look', 0, 1, 0.01, 0.75),
      B('sheen', '唱片上的反光', 'look', true),
      R('spin', '唱片转速（度 / 秒，顺时针；字幕跟着转出来）', 'anim', 40, 240, 1, 100),
      B('subs', '字幕刻在中间那张唱片上（收时间线上的字幕）', 'look', true),
      ...Array.from({ length: 6 }, (_, i) => I(i ? `img${i + 1}` : 'img', `素材 ${i + 1}（印在上面那张唱片上，按素材起点挪开封套）`)),
      sec(R('hold', '一张素材 / 一个重点词停多久', 'anim', 0.8, 10, 0.01, 3)),
      sec(R('morph', '封套挪开 / 挪回用时', 'anim', 0.2, 2, 0.01, 0.6))
    ]
  }
]

export const EB3VINYL_IDS: ReadonlySet<string> = new Set(EB3VINYL_EFFECT_ASSETS.map((item) => item.id))

type Tools = { values: (i: FxItem) => MotionValues; snapshot: (s: string, w: HTMLCanvasElement) => HTMLCanvasElement | null; image: (p: string) => CanvasImageSource | null }

const TAU = Math.PI * 2
const lerp = (a: number, b: number, k: number): number => a + (b - a) * k
const smooth = (u: number): number => {
  const k = clamp01(u)
  return k * k * (3 - 2 * k)
}
const CJK = /[\u3400-\u9fff\u3040-\u30ff\uf900-\ufaff]/
const isCjk = (s: string): boolean => CJK.test(s)
function canvasOf(cv: HTMLCanvasElement | null, W: number, H: number): HTMLCanvasElement {
  const c = cv ?? document.createElement('canvas')
  if (c.width !== W) c.width = W
  if (c.height !== H) c.height = H
  return c
}
function lum(hex: string): number {
  const m = hex.trim().replace('#', '')
  const v = m.length === 3 ? m.split('').map((c) => parseInt(c + c, 16)) : [0, 2, 4].map((i) => parseInt(m.slice(i, i + 2), 16))
  if (v.length < 3 || v.some((x) => Number.isNaN(x))) return 0.3
  return (0.299 * v[0] + 0.587 * v[1] + 0.114 * v[2]) / 255
}

// ── 唱片纹路（只有纹路，透明底；按半径分档缓存，画的时候跟着唱片转） ─────────

const grooveCache = new Map<number, HTMLCanvasElement>()
function grooveTex(Rpx: number): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null
  const key = Math.max(32, Math.round(Rpx / 16) * 16)
  const got = grooveCache.get(key)
  if (got) return got
  const N = key * 2
  const cv = document.createElement('canvas')
  cv.width = N
  cv.height = N
  const g = cv.getContext('2d')
  if (!g) return null
  const c = key
  // 一圈圈细纹：亮暗交替，深浅随机
  g.lineWidth = 1
  let i = 0
  for (let r = key * 0.34; r < key * 0.985; r += 1.15) {
    i += 1
    const a = 0.035 + hash(i * 1.37) * 0.09
    g.strokeStyle = i % 2 ? `rgba(0,0,0,${a})` : `rgba(255,255,255,${a * 0.9})`
    g.beginPath()
    g.arc(c, c, r, 0, TAU)
    g.stroke()
  }
  // 曲目之间那几道平滑的暗圈
  for (const f of [0.47, 0.6, 0.73, 0.86]) {
    g.strokeStyle = 'rgba(0,0,0,0.3)'
    g.lineWidth = Math.max(1.5, key * 0.012)
    g.beginPath()
    g.arc(c, c, key * f, 0, TAU)
    g.stroke()
  }
  // 几道亮弧和灰点：唱片一转就看得出在转
  for (let k = 0; k < 10; k += 1) {
    const r = key * (0.38 + hash(k * 5.1) * 0.58)
    const a0 = hash(k * 2.3) * TAU
    g.strokeStyle = `rgba(255,255,255,${0.08 + hash(k * 7.7) * 0.12})`
    g.lineWidth = 1 + hash(k + 0.3) * 1.4
    g.beginPath()
    g.arc(c, c, r, a0, a0 + 0.3 + hash(k * 3.9) * 0.9)
    g.stroke()
  }
  g.fillStyle = 'rgba(255,255,255,0.25)'
  for (let k = 0; k < 220; k += 1) {
    const r = key * (0.36 + hash(k * 9.3) * 0.6)
    const a = hash(k * 4.1) * TAU
    g.fillRect(c + Math.cos(a) * r, c + Math.sin(a) * r, 1.2, 1.2)
  }
  if (grooveCache.size > 8) grooveCache.delete(grooveCache.keys().next().value as number)
  grooveCache.set(key, cv)
  return cv
}

// ── 封面：主画面（按脸取景）+ 滤镜 + 左边竖着的色条 ──────────────────────

const coverCvs: Array<HTMLCanvasElement | null> = [null, null, null]

type CoverOpt = { tone: string; panel: string; title: string; tag: string; note: string; font: string; zoom: number }

function makeCover(slot: number, n: number, snap: HTMLCanvasElement, box: Box, face: Box, o: CoverOpt): HTMLCanvasElement | null {
  const cv = canvasOf(coverCvs[slot], n, n)
  coverCvs[slot] = cv
  const g = cv.getContext('2d')
  if (!g) return null
  g.setTransform(1, 0, 0, 1, 0, 0)
  g.globalAlpha = 1
  g.globalCompositeOperation = 'source-over'
  g.fillStyle = '#000'
  g.fillRect(0, 0, n, n)
  // 主画面：铺满方形封面，脸在右边（左边让给色条）、42% 高，不露出源画面外
  const sc = Math.max(n / box.w, n / box.h) * o.zoom
  const fx = face.x + face.w / 2 - box.x
  const fy = face.y + face.h / 2 - box.y
  const tx = clamp(n * 0.6 - fx * sc, n - box.w * sc, 0)
  const ty = clamp(n * 0.42 - fy * sc, n - box.h * sc, 0)
  g.filter = o.tone === 'none' ? 'none' : o.tone === 'mono' ? 'grayscale(1) contrast(1.35)' : 'grayscale(1) contrast(1.18)'
  g.drawImage(snap, box.x, box.y, box.w, box.h, tx, ty, box.w * sc, box.h * sc)
  g.filter = 'none'
  const ink2 = TONE_INK[o.tone]
  if (ink2) {
    // 双色：灰度 × 亮部色，再「滤色」叠暗部色
    g.globalCompositeOperation = 'multiply'
    g.fillStyle = ink2[1]
    g.fillRect(0, 0, n, n)
    g.globalCompositeOperation = 'screen'
    g.fillStyle = ink2[0]
    g.fillRect(0, 0, n, n)
    g.globalCompositeOperation = 'source-over'
  }
  // 一层光泽
  const gl = g.createLinearGradient(0, 0, n, n)
  gl.addColorStop(0, 'rgba(255,255,255,0.12)')
  gl.addColorStop(0.45, 'rgba(255,255,255,0)')
  gl.addColorStop(1, 'rgba(0,0,0,0.12)')
  g.fillStyle = gl
  g.fillRect(0, 0, n, n)

  // 色条
  const pw = n * 0.19
  const py0 = n * 0.21
  const py1 = n * 0.955
  const rr = n * 0.012
  g.fillStyle = o.panel
  g.beginPath()
  g.moveTo(0, py0)
  g.lineTo(pw - rr, py0)
  g.quadraticCurveTo(pw, py0, pw, py0 + rr)
  g.lineTo(pw, py1 - rr)
  g.quadraticCurveTo(pw, py1, pw - rr, py1)
  g.lineTo(0, py1)
  g.closePath()
  g.fill()
  const ink = lum(o.panel) > 0.6 ? '#141416' : '#ffffff'
  g.fillStyle = ink
  g.strokeStyle = ink
  const lw = Math.max(1, n * 0.004)
  g.lineWidth = lw
  // 底下：圆形小标 + 一组条码
  const lgY = py1 - pw * 0.34
  g.beginPath()
  g.arc(pw * 0.5, lgY, pw * 0.2, 0, TAU)
  g.stroke()
  g.beginPath()
  g.arc(pw * 0.5, lgY, pw * 0.08, 0, TAU)
  g.stroke()
  for (let b = 0; b < 5; b += 1) {
    const bw = pw * (b % 2 ? 0.05 : 0.1)
    g.fillRect(pw * 0.12 + b * pw * 0.16, py1 - pw * 1.08, bw, pw * 0.42)
  }
  const textBot = py1 - pw * 1.22
  const textTop = py0 + pw * 1.02
  const L = Math.max(4, textBot - textTop)
  // 中间一道竖分隔线
  g.globalAlpha = 0.85
  g.beginPath()
  g.moveTo(pw * 0.42, textTop)
  g.lineTo(pw * 0.42, textBot)
  g.stroke()
  g.globalAlpha = 1
  g.textAlign = 'left'
  g.textBaseline = 'middle'
  const vtext = (txt: string, x: number, y: number, fs0: number, maxL: number, font: string): void => {
    if (!txt) return
    let fs = fs0
    g.font = effectFont(font, fs)
    const w = g.measureText(txt).width
    if (w > maxL) fs *= maxL / w
    g.font = effectFont(font, fs)
    g.save()
    g.translate(x, y)
    g.rotate(-Math.PI / 2)
    g.fillText(txt, 0, 0)
    g.restore()
  }
  vtext(o.title, pw * 0.72, textBot, pw * 0.48, L, o.font)
  vtext(o.note, pw * 0.22, textBot, pw * 0.14, L, 'heavy')
  vtext(o.tag, pw * 0.5, py0 + pw * 0.9, pw * 0.3, pw * 0.75, o.font)
  return cv
}

// ── 字幕刻字：一句拆成 1–3 个字一组，按念的快慢排在纹路上 ──────────────

function chunksOf(text: string): string[] {
  const out: string[] = []
  const runs = text.replace(/\*\*/g, '').split(/[\s，。,.!?！？、；;：:「」“”"…—]+/).filter(Boolean)
  for (const run of runs) {
    const parts = run.match(/[\u3400-\u9fff\u3040-\u30ff\uf900-\ufaff]+|[^\u3400-\u9fff\u3040-\u30ff\uf900-\ufaff]+/g) ?? []
    for (const p of parts) {
      if (!isCjk(p)) {
        out.push(p)
        continue
      }
      // 先按词切（Intl.Segmenter），再把词拼成 ≤ 3 个字一组；超过 3 个字的词拆成 2 / 3 个字
      const words: string[] = []
      const Seg = (Intl as unknown as { Segmenter?: new (l: string, o: { granularity: string }) => { segment: (s: string) => Iterable<{ segment: string }> } }).Segmenter
      if (Seg) for (const x of new Seg('zh', { granularity: 'word' }).segment(p)) words.push(x.segment)
      else words.push(...Array.from(p))
      let acc = ''
      const flush = (): void => {
        if (acc) out.push(acc)
        acc = ''
      }
      for (const w of words) {
        const cs = Array.from(w)
        if (cs.length > 3) {
          flush()
          let i = 0
          while (i < cs.length) {
            const left = cs.length - i
            const n = left <= 3 ? left : left === 4 ? 2 : 3
            out.push(cs.slice(i, i + n).join(''))
            i += n
          }
          continue
        }
        if (Array.from(acc).length + cs.length > 3) flush()
        acc += w
        // 两个字以上就收一组，单字词留着和后面拼
        if (Array.from(acc).length >= 2 && cs.length >= 2) flush()
      }
      flush()
    }
  }
  return out
}

type Glyph = { ch: string; c: number; w: number; chunk: number }
type Eng = { glyphs: Glyph[]; fs: number; chunkAt: number[] }

/** 排字：c = 这个字的中心离第一个字中心多少弧度（逆时针往后排）；整句尽量排满「转速 × 句长」 */
function engrave(g: Ctx, text: string, font: string, fs0: number, rt: number, omega: number, D: number): Eng {
  const chunks = chunksOf(text)
  const layout = (fs: number, extra: number): Eng => {
    g.font = effectFont(font, fs)
    const glyphs: Glyph[] = []
    const chunkAt: number[] = []
    let c = 0
    let prevHalf = 0
    chunks.forEach((ch, j) => {
      const units = isCjk(ch) ? Array.from(ch) : [ch]
      units.forEach((u, k) => {
        const w = g.measureText(u).width
        if (glyphs.length) c += (prevHalf + w / 2 + (k === 0 ? fs * 0.55 + extra * rt : fs * 0.05)) / rt
        if (k === 0) chunkAt.push(c - w / 2 / rt)
        glyphs.push({ ch: u, c, w, chunk: j })
        prevHalf = w / 2
      })
    })
    return { glyphs, fs, chunkAt }
  }
  let e = layout(fs0, 0)
  const span = (x: Eng): number => (x.glyphs.length ? x.glyphs[x.glyphs.length - 1].c : 0)
  const target = omega * Math.max(0.3, D) * 0.85
  const A = span(e)
  if (A > target && A > 0) {
    // 念得快：字缩小一点（最多缩到 72%）
    e = layout(fs0 * Math.max(0.72, target / A), 0)
  } else if (chunks.length > 1 && A < target) {
    // 念得慢：组与组之间拉开（最多再空 2.4 个字）
    const extra = Math.min((target - A) / (chunks.length - 1), (fs0 * 2.4) / rt)
    e = layout(fs0, extra)
  }
  return e
}

type Sent = { text: string; S0: number; D: number }
const subMemo = new Map<string, { cur: Sent | null; prev: Sent | null }>()

// ── 时间段：素材 / 重点词（挨得近的连成一段，唱片不收回去） ───────────────────

type SegItem = { at: number; k: number; text: string }
type Seg = { a: number; b: number; items: SegItem[] }
function segsOf(list: Array<SegItem & { end: number }>): Seg[] {
  const out: Seg[] = []
  for (const it of list.sort((x, y) => x.at - y.at)) {
    const last = out[out.length - 1]
    if (last && it.at < last.b + 0.8) {
      last.items.push(it)
      last.b = Math.max(last.b, it.end)
    } else out.push({ a: it.at, b: it.end, items: [it] })
  }
  return out
}
function segState(segs: Seg[], t: number, morph: number): { k: number; cur: SegItem | null; prev: SegItem | null; cross: number } {
  for (let i = segs.length - 1; i >= 0; i -= 1) {
    const s = segs[i]
    if (t < s.a || t >= s.b + morph) continue
    const k = easeInOut(clamp01((t - s.a) / morph)) * (1 - easeInOut(clamp01((t - s.b) / morph)))
    let ci = 0
    s.items.forEach((it, j) => {
      if (it.at <= t) ci = j
    })
    const cur = s.items[ci]
    const prev = ci > 0 ? s.items[ci - 1] : null
    return { k, cur, prev, cross: prev ? clamp01((t - cur.at) / 0.3) : 1 }
  }
  return { k: 0, cur: null, prev: null, cross: 1 }
}

/** 每张素材最后一帧（「特效 id:素材序号」），素材片段结束后唱片收回去时用；只留最近 12 张 */
const lastPict = new Map<string, HTMLCanvasElement>()
function keepPict(key: string, pict: Pict | null): Pict | null {
  if (pict) {
    const sc = Math.min(1, 640 / Math.max(pict.iw, pict.ih))
    const cw = Math.max(2, Math.round(pict.iw * sc))
    const ch = Math.max(2, Math.round(pict.ih * sc))
    const keep = canvasOf(lastPict.get(key) ?? null, cw, ch)
    const kg = keep.getContext('2d')
    if (kg) {
      kg.setTransform(1, 0, 0, 1, 0, 0)
      kg.clearRect(0, 0, cw, ch)
      kg.drawImage(pict.img, 0, 0, cw, ch)
      lastPict.delete(key)
      lastPict.set(key, keep)
      if (lastPict.size > 12) lastPict.delete(lastPict.keys().next().value as string)
    }
    return pict
  }
  const keep = lastPict.get(key)
  return keep ? { img: keep, iw: keep.width, ih: keep.height } : null
}

// ── 一张唱片 ──────────────────────────────────────────────────────────

type DiscOpt = {
  cx: number
  cy: number
  R: number
  color: string
  theta: number
  grooves: number
  sheen: boolean
  bg: string
  cover: HTMLCanvasElement | null
  /** 画片唱片：盘面上印的素材（可以两张交叉淡入） */
  picts: Array<[Pict, number]>
  pk: number
  /** 外环上印一圈的重点词（可以两个交叉淡入） */
  kws: Array<[string, number]>
  kk: number
  font: string
  /** 纹路上的刻字（中间那张） */
  engrave?: (g: Ctx) => void
}

function drawDisc(g: Ctx, o: DiscOpt): void {
  const { cx, cy, R } = o
  if (R < 4) return
  // 盘面 + 落在背景上的影子
  g.save()
  g.shadowColor = 'rgba(0,0,0,0.55)'
  g.shadowBlur = R * 0.14
  g.shadowOffsetX = R * 0.03
  g.shadowOffsetY = R * 0.06
  g.fillStyle = o.color
  g.beginPath()
  g.arc(cx, cy, R, 0, TAU)
  g.fill()
  g.restore()
  g.save()
  g.beginPath()
  g.arc(cx, cy, R, 0, TAU)
  g.clip()
  // 彩胶的通透感：边上一圈亮、最外沿压暗
  const rg = g.createRadialGradient(cx, cy, R * 0.3, cx, cy, R)
  rg.addColorStop(0, 'rgba(255,255,255,0.06)')
  rg.addColorStop(0.82, 'rgba(255,255,255,0)')
  rg.addColorStop(0.95, 'rgba(255,255,255,0.12)')
  rg.addColorStop(1, 'rgba(0,0,0,0.3)')
  g.fillStyle = rg
  g.fillRect(cx - R, cy - R, R * 2, R * 2)
  // 画片：素材正着印在外环上（中间被封面标签盖住；素材不转，纹路和标签在转）
  if (o.pk > 0.01) {
    for (const [p, a] of o.picts) {
      if (a <= 0.01) continue
      const s = Math.max((R * 2) / p.iw, (R * 2) / p.ih)
      g.globalAlpha = o.pk * a
      g.drawImage(p.img, cx - (p.iw * s) / 2, cy - (p.ih * s) / 2, p.iw * s, p.ih * s)
    }
    g.globalAlpha = 1
  }
  // 纹路
  const tex = o.grooves > 0.01 ? grooveTex(R) : null
  if (tex) {
    g.save()
    g.translate(cx, cy)
    g.rotate(o.theta)
    g.globalAlpha = o.grooves * (1 - o.pk * 0.45)
    g.drawImage(tex, -R, -R, R * 2, R * 2)
    g.restore()
  }
  o.engrave?.(g)
  // 重点词：外环铺一圈米白，重点词沿着外环印一圈（整数遍绕满，跟着唱片转；字头朝圆心，转到正下方是正的）
  const ek = easeInOut(o.kk)
  if (ek > 0.01 && o.kws.length) {
    const r0 = R * 0.36
    const r1 = R * 0.95
    g.globalAlpha = ek
    g.fillStyle = '#f4efe4'
    g.beginPath()
    g.arc(cx, cy, r1, 0, TAU)
    g.arc(cx, cy, r0, 0, TAU, true)
    g.fill()
    if (tex) {
      g.save()
      g.translate(cx, cy)
      g.rotate(o.theta)
      g.globalAlpha = ek * o.grooves * 0.5
      g.drawImage(tex, -R, -R, R * 2, R * 2)
      g.restore()
    }
    const rr = (r0 + r1) / 2
    const fs = (r1 - r0) * 0.5
    g.font = effectFont(o.font, fs)
    g.fillStyle = o.color
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    for (const [kw, a] of o.kws) {
      if (a <= 0.01) continue
      const unit = Array.from(`${kw.replace(/\s*\/\s*/g, ' ').trim()} · `)
      const ws = unit.map((ch) => g.measureText(ch).width + fs * 0.06)
      const uw = ws.reduce((x, y) => x + y, 0)
      const reps = Math.max(1, Math.floor((TAU * rr) / Math.max(1, uw)))
      const per = TAU / reps
      g.globalAlpha = ek * a
      for (let r = 0; r < reps; r += 1) {
        // 往逆时针方向排（正下方读起来是从左往右）
        let ac = Math.PI / 2 + o.theta + r * per
        unit.forEach((ch, j) => {
          const da = (ws[j] / uw) * per
          const am = ac - da / 2
          g.save()
          g.translate(cx + Math.cos(am) * rr, cy + Math.sin(am) * rr)
          g.rotate(am - Math.PI / 2)
          g.fillText(ch, 0, 0)
          g.restore()
          ac -= da
        })
      }
    }
    g.globalAlpha = 1
  }
  // 反光：两道扇形亮光，固定在灯的方向（不跟着转）
  if (o.sheen) {
    const cg = g.createConicGradient(-Math.PI * 0.32, cx, cy)
    cg.addColorStop(0, 'rgba(255,255,255,0)')
    cg.addColorStop(0.06, 'rgba(255,255,255,0.2)')
    cg.addColorStop(0.13, 'rgba(255,255,255,0)')
    cg.addColorStop(0.5, 'rgba(255,255,255,0)')
    cg.addColorStop(0.56, 'rgba(255,255,255,0.13)')
    cg.addColorStop(0.63, 'rgba(255,255,255,0)')
    cg.addColorStop(1, 'rgba(255,255,255,0)')
    g.fillStyle = cg
    g.fillRect(cx - R, cy - R, R * 2, R * 2)
  }
  g.restore()
  // 标签：一直是原色封面的缩小版（跟着转），大小不变；素材 / 重点词只占外环
  const Rl = R * 0.31
  g.save()
  g.beginPath()
  g.arc(cx, cy, Rl, 0, TAU)
  g.clip()
  if (o.cover) {
    g.save()
    g.translate(cx, cy)
    g.rotate(o.theta)
    g.drawImage(o.cover, -Rl, -Rl, Rl * 2, Rl * 2)
    g.restore()
  } else {
    g.fillStyle = '#e8e4da'
    g.fillRect(cx - Rl, cy - Rl, Rl * 2, Rl * 2)
  }
  g.restore()
  // 标签边一道细线、中心的轴孔
  g.strokeStyle = 'rgba(0,0,0,0.35)'
  g.lineWidth = Math.max(1, R * 0.008)
  g.beginPath()
  g.arc(cx, cy, Rl, 0, TAU)
  g.stroke()
  {
    g.fillStyle = o.bg
    g.beginPath()
    g.arc(cx, cy, R * 0.024, 0, TAU)
    g.fill()
    g.strokeStyle = 'rgba(255,255,255,0.35)'
    g.beginPath()
    g.arc(cx, cy, R * 0.05, 0, TAU)
    g.stroke()
    g.globalAlpha = 1
  }
  // 唱片外沿一道细亮边
  g.strokeStyle = 'rgba(255,255,255,0.16)'
  g.lineWidth = Math.max(1, R * 0.006)
  g.beginPath()
  g.arc(cx, cy, R - g.lineWidth / 2, 0, TAU)
  g.stroke()
}

// ── 主体 ──────────────────────────────────────────────────────────────

function paintVinyl(work: HTMLCanvasElement, ctx: Ctx, box: Box, item: FxItem, v: MotionValues, tools: Tools): void {
  const { W, H, S, land } = frameOf(work)
  const t = timeOf(item)
  const dur = Math.max(0.5, item.duration ?? 5)
  const snap = tools.snapshot('eb3-vinyl', work)
  if (!snap || typeof document === 'undefined') return
  const hold = clamp(wnum(v, 'hold', 3), 0.5, 20)
  const morph = clamp(wnum(v, 'morph', 0.6), 0.2, 3)
  const omega = (clamp(wnum(v, 'spin', 100), 10, 400) * Math.PI) / 180
  const bg = wstr(v, 'bg', '#1d1d20')
  const font = wstr(v, 'font', 'heavy')
  const sfont = wstr(v, 'sfont', 'heavy')
  const grooves = clamp01(wnum(v, 'grooves', 0.75))
  const sheen = boolParam(v, 'sheen', true)
  const discCol = [wstr(v, 'topDisc', '#2443e6'), wstr(v, 'midDisc', '#141416'), wstr(v, 'botDisc', '#e0262f')]
  const panels = [discCol[0], wstr(v, 'midPanel', '#f2eee6'), discCol[2]]
  const tones = [wstr(v, 'topTone', 'blue'), 'none', wstr(v, 'botTone', 'red')]
  const face = faceRect(item, box, null)

  // ── 版面：三行，每行一个方封套 + 一张从右边露出一大半的唱片 ──
  const gap = H * 0.02
  const m = S * 0.03
  const gp = S * 0.02
  // 每一行的几何：s 封套边长、y 顶边、x0 封套平时的左边、R 唱片半径、cxMid 唱片中心、xA 展示内容时封套挪到的左边
  type Row = { s: number; y: number; x0: number; R: number; cxMid: number; xA: number }
  const rowOf = (s: number, y: number, x0: number, rg: number): Row => {
    // 唱片和封套一样大、从封套右边露出一大半；展示内容时只把封套往左挪开，让整张唱片露出来
    const R = Math.min(s * 0.53, (s + rg * 0.9) / 2)
    const cxMid = Math.min(x0 + s + R * 0.5, W - m - R)
    return { s, y, x0, R, cxMid, xA: cxMid - R - gp - s }
  }
  let rows: Row[]
  if (!land) {
    // 竖屏：三行一列，一样大
    const s = Math.min(W * 0.52, (H * 0.93 - gap * 2) / 3)
    const top = (H - (s * 3 + gap * 2)) / 2
    rows = [0, 1, 2].map((i) => rowOf(s, top + i * (s + gap), W * 0.04, gap))
  } else {
    // 横屏：一列三行只能按高度算，左右空一大半。改成中间那行（原色人 + 刻字幕）放大在右边，
    // 上下两行（素材 / 重点词）缩小叠在左边；小行的封套展示时往左挪，左边留出挪动的地方
    const gL = H * 0.04
    // 宽度：挪动余量(0.27 s2 + gp) + 小行(1.8 s2) + 间隔(1.5 gL) + 大行(1.8 s1) ≤ W − 2m
    const s2 = Math.min(H * 0.34, (H * 0.86 - gL) / 2)
    const s1 = Math.max(s2, Math.min(H * 0.6, (W - m * 2 - gp - gL * 1.5 - s2 * 2.07) / 1.8))
    const w1 = s1 * 1.8
    const w2 = s2 * 1.8
    const shift = s2 * 0.53 * 0.5 + gp
    const total = shift + w2 + gL * 1.5 + w1
    const xs = Math.max(m, (W - total) / 2) + shift
    const yTop = (H - (s2 * 2 + gL)) / 2
    rows = [rowOf(s2, yTop, xs, gL), rowOf(s1, (H - s1) / 2, xs + w2 + gL * 1.5, gap), rowOf(s2, yTop + s2 + gL, xs, gL)]
  }
  const rowY = (i: number): number => rows[i].y

  // ── 素材 / 重点词时间段 ──
  const matAt = wstr(v, '__materialAt', '').split(',').map((x) => (x.trim() ? parseFloat(x) : Number.NaN))
  const matSegs = segsOf(
    matAt
      .map((at, k) => ({ at, k, text: '', end: at + hold }))
      .filter((x) => Number.isFinite(x.at) && x.at < dur)
  )
  const wl: Array<SegItem & { end: number }> = []
  for (const part of wstr(v, 'words', '').split('|')) {
    const mm = part.trim().match(/^(\d+(?:\.\d+)?)\s+(.+)$/)
    if (mm) wl.push({ at: parseFloat(mm[1]), k: wl.length, text: mm[2].trim(), end: 0 })
  }
  wl.sort((a, b) => a.at - b.at)
  wl.forEach((w2, i) => (w2.end = Math.min(w2.at + hold, wl[i + 1]?.at ?? Infinity)))
  const wSegs = segsOf(wl.filter((w2) => Number.isFinite(w2.end)))
  const topSt = segState(matSegs, t, morph)
  const botSt = segState(wSegs, t, morph)

  // ── 信息卡让位：竖屏时下面那一行（封套是滤镜版的人，和中间重复）往下淡出，卡片放进那一行；
  //    横屏三行一列居中、两边空得多，卡片放右边空当，三行不动。中间那行（原色人 + 字幕唱片）任何时候都不盖 ──
  const cardK = clamp01(wnum(v, '__cardK', 0))
  // 横屏同理：左下那一小行淡出，卡片放进它那块（左边挪动余量也算上），右边的大行不动
  const cardOut = easeInOut(cardK)
  if (cardK > 0) {
    const r2 = rows[2]
    const rx = r2.cxMid + r2.R
    const lx = land ? Math.max(m * 0.5, r2.xA) : Math.max(m * 0.5, r2.x0)
    const sl: Box = { x: lx, y: r2.y, w: Math.min(W - m * 0.5, rx) - lx, h: r2.s }
    v.__cardSlot = `${sl.x},${sl.y},${sl.w},${sl.h}`
  }

  // ── 封面（三张一样，滤镜 / 色条不同；按最大那行的尺寸做，画的时候缩放） ──
  const n = Math.max(8, Math.round(Math.max(...rows.map((r) => r.s))))
  const copt = { title: wstr(v, 'title', '色号日记').trim(), tag: wstr(v, 'tag', 'VOL.36').trim(), note: wstr(v, 'note', 'SIDE A · 每天一支').trim(), font, zoom: clamp(wnum(v, 'zoom', 1.25), 1, 3) }
  const covers = [0, 1, 2].map((i) => makeCover(i, n, snap, box, face, { ...copt, tone: tones[i], panel: panels[i] }))

  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalAlpha = 1
  ctx.globalCompositeOperation = 'source-over'
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, W, H)
  const vg = ctx.createRadialGradient(W * 0.5, H * 0.45, S * 0.1, W * 0.5, H * 0.45, Math.max(W, H) * 0.75)
  vg.addColorStop(0, 'rgba(255,255,255,0.06)')
  vg.addColorStop(1, 'rgba(0,0,0,0.38)')
  ctx.fillStyle = vg
  ctx.fillRect(0, 0, W, H)

  // ── 中间那张的刻字 ──
  const subOn = boolParam(v, 'subs', true)
  const mk = `${item.clipId ?? '?'}|${item.id}`
  let memo = subMemo.get(mk)
  if (!memo) {
    memo = { cur: null, prev: null }
    subMemo.set(mk, memo)
    if (subMemo.size > 32) subMemo.delete(subMemo.keys().next().value as string)
  }
  if (memo.cur && memo.cur.S0 > t + 0.05) memo = Object.assign(memo, { cur: null, prev: null })
  if (memo.prev && memo.prev.S0 > t + 0.05) memo.prev = null
  if (subOn) {
    const sub = wstr(v, '__sub', '').replace(/\*\*/g, '').trim()
    if (sub) {
      const subT = Math.max(0, wnum(v, '__subT', 0))
      const subD = Math.max(0.3, wnum(v, '__subD', 2))
      const S0 = t - subT
      if (!memo.cur || memo.cur.text !== sub || Math.abs(memo.cur.S0 - S0) > 0.25) {
        memo.prev = memo.cur
        memo.cur = { text: sub, S0, D: subD }
      }
    }
  }
  const engraveMid = (cx: number, cy: number, R: number, coverR: number): ((g: Ctx) => void) => (g: Ctx) => {
    if (!subOn || !memo) return
    const rt = R * 0.66
    const fs0 = R * clamp(wnum(v, 'size', 0.24), 0.1, 0.4)
    const ink = lum(discCol[1]) > 0.6 ? '#1a1a1c' : '#f4f4f8'
    const dim = lum(discCol[1]) > 0.6 ? 'rgba(20,20,24,0.55)' : 'rgba(205,206,216,0.6)'
    // 正下方「正在念」的那一处：一点柔光
    const sp = g.createRadialGradient(cx, cy + rt, 0, cx, cy + rt, fs0 * 1.6)
    sp.addColorStop(0, 'rgba(255,255,255,0.1)')
    sp.addColorStop(1, 'rgba(255,255,255,0)')
    g.fillStyle = sp
    g.fillRect(cx - fs0 * 1.6, cy + rt - fs0 * 1.6, fs0 * 3.2, fs0 * 3.2)
    const drawSent = (st: Sent, alpha: number, live: boolean): void => {
      if (alpha <= 0.01) return
      const e = engrave(g, st.text, sfont, fs0, rt, omega, st.D)
      const el = omega * (t - st.S0)
      let curChunk = -1
      if (live && t - st.S0 < st.D + 0.1) e.chunkAt.forEach((c, j) => (curChunk = c <= el + 0.02 ? j : curChunk))
      g.font = effectFont(sfont, e.fs)
      g.textAlign = 'center'
      g.textBaseline = 'middle'
      for (const gl of e.glyphs) {
        // 屏幕上的角度：0 = 正右，顺时针变大；π/2 = 正下方（念到它）
        const a = Math.PI / 2 + el - gl.c
        const fin = smooth((a + Math.PI * 0.25) / (Math.PI * 0.4))
        const fout = 1 - smooth((a - Math.PI * 0.82) / (Math.PI * 0.15))
        const k = alpha * fin * fout
        if (k <= 0.01) continue
        const hl = gl.chunk === curChunk
        g.save()
        g.translate(cx + Math.cos(a) * rt, cy + Math.sin(a) * rt)
        g.rotate(a - Math.PI / 2)
        if (hl) g.scale(1.14, 1.14)
        // 刻进去：下面一道暗、上面一道亮
        g.globalAlpha = k * 0.7
        g.fillStyle = 'rgba(0,0,0,0.75)'
        g.fillText(gl.ch, e.fs * 0.04, e.fs * 0.05)
        g.fillStyle = 'rgba(255,255,255,0.22)'
        g.fillText(gl.ch, -e.fs * 0.025, -e.fs * 0.03)
        g.globalAlpha = k
        if (hl) {
          g.shadowColor = 'rgba(255,255,255,0.5)'
          g.shadowBlur = e.fs * 0.35
        }
        g.fillStyle = hl ? ink : dim
        g.fillText(gl.ch, 0, 0)
        g.restore()
      }
    }
    // 选了别的字幕动画：不沿圆周刻字，改成横排画在盘面下半圈（中间标签下沿到盘边，跟着唱片不转）
    const lightDisc = lum(discCol[1]) > 0.6
    // 唱片左边被封套盖住一截：横排区左沿不越过封套右边，免得字被封套挡掉
    const zx0 = Math.max(cx - R * 0.64, coverR + R * 0.06)
    // 右沿收到 0.64R：拆成两行时下面那行在 0.78R 高处，盘边弦只剩半宽 0.63R，再宽字就被盘边裁掉
    // 高收到 0.5R（到 0.86R 为止）：两行时第二行的字底不碰盘边，不被盘面裁掉
    const fxZone: Box = { x: zx0, y: cy + R * 0.34, w: cx + R * 0.64 - zx0, h: R * 0.5 }
    if (trySubFx(g, v, fxZone, { fg: ink, hl: '#e8b04a', stroke: lightDisc ? undefined : '#0b0b0d', family: sfont, weight: 900, size: fs0 })) return
    const cur = memo.cur
    if (memo.prev) drawSent(memo.prev, cur ? 1 - clamp01((t - cur.S0) / 0.35) : 1, false)
    if (cur) drawSent(cur, 1, true)
  }

  // ── 三行：先唱片，再封套盖上去 ──
  const pictOfK = (k: number): Pict | null => keepPict(`${item.id}:${k}`, pictOf(tools.image(wstr(v, k ? `img${k + 1}` : 'img', '')) ?? null))
  for (let i = 0; i < 3; i += 1) {
    // 下面那一行给信息卡让位：整行往下沉一点、淡出（cardOut = 0 时和原来一样）
    const out = i === 2 ? cardOut : 0
    const kin = easeOut(clamp01((t - 0.05 - i * 0.12) / 0.5)) * (1 - out)
    const kd = easeOut(clamp01((t - 0.4 - i * 0.12) / 0.55))
    const { s, x0, xA, cxMid, R } = rows[i]
    const e = i === 0 ? topSt.k : i === 2 ? botSt.k : 0
    const sx = i === 1 ? x0 : lerp(x0, xA, e)
    const sy = rowY(i) + (1 - kin) * s * 0.3
    const cy = rowY(i) + s / 2 + out * s * 0.3
    const cx = lerp(x0 + s * 0.5, cxMid, kd)
    const theta = omega * t + i * 1.3
    if (kd > 0.01 && kin > 0.01) {
      const picts: Array<[Pict, number]> = []
      let pk = 0
      if (i === 0 && topSt.cur) {
        pk = smooth((topSt.k - 0.5) / 0.5)
        const pc = pictOfK(topSt.cur.k)
        if (topSt.prev && topSt.cross < 1) {
          const pp = pictOfK(topSt.prev.k)
          if (pp) picts.push([pp, 1])
        }
        if (pc) picts.push([pc, topSt.cross])
      }
      const kws: Array<[string, number]> = []
      let kk = 0
      if (i === 2 && botSt.cur) {
        kk = smooth((botSt.k - 0.35) / 0.65)
        if (botSt.prev && botSt.cross < 1) kws.push([botSt.prev.text, 1 - botSt.cross])
        kws.push([botSt.cur.text, botSt.cross])
      }
      ctx.save()
      ctx.globalAlpha = kin
      drawDisc(ctx, {
        cx,
        cy,
        R,
        color: discCol[i],
        theta,
        grooves,
        sheen,
        bg,
        // 唱片标签上的主画面都是原色（滤镜只在封套上）
        cover: covers[1],
        picts,
        pk,
        kws,
        kk,
        font,
        engrave: i === 1 ? engraveMid(cx, cy, R, sx + s) : undefined
      })
      ctx.restore()
    }
    const cv = covers[i]
    if (cv && kin > 0.01) {
      ctx.save()
      ctx.globalAlpha = kin
      ctx.shadowColor = 'rgba(0,0,0,0.6)'
      ctx.shadowBlur = S * 0.03
      ctx.shadowOffsetX = S * 0.006
      ctx.shadowOffsetY = S * 0.012
      ctx.drawImage(cv, sx, sy, s, s)
      ctx.restore()
      ctx.save()
      ctx.globalAlpha = kin
      // 封套开口那边一道暗边、一圈细亮边
      const eg = ctx.createLinearGradient(sx + s * 0.965, 0, sx + s, 0)
      eg.addColorStop(0, 'rgba(0,0,0,0)')
      eg.addColorStop(1, 'rgba(0,0,0,0.35)')
      ctx.fillStyle = eg
      ctx.fillRect(sx + s * 0.965, sy, s * 0.035, s)
      ctx.strokeStyle = 'rgba(255,255,255,0.14)'
      ctx.lineWidth = 1
      ctx.strokeRect(sx + 0.5, sy + 0.5, s - 1, s - 1)
      ctx.restore()
    }
  }
  ctx.restore()
}

export const EB3VINYL_PAINTERS: Record<string, Eb3Painter> = {
  'fx-eb3-vinyl': withCards(paintVinyl, { paper: '#151515', fg: '#f5f0e6', accent: '#e8b04a' }, 'words')
}

/** 效果面板缩略图：深灰底上一张蓝色侧条的封套 + 抽出一半的蓝色唱片 */
export function paintEb3VinylThumb(ctx: Ctx, id: string, width: number, height: number): boolean {
  if (!EB3VINYL_IDS.has(id)) return false
  const W = width
  const H = height
  const S = Math.min(W, H)
  ctx.save()
  ctx.fillStyle = '#1d1d20'
  ctx.fillRect(0, 0, W, H)
  const s = S * 0.62
  const x = W * 0.12
  const y = (H - s) / 2
  drawDisc(ctx, { cx: x + s, cy: y + s / 2, R: s * 0.47, color: '#2443e6', theta: 0, grooves: 0.8, sheen: true, bg: '#1d1d20', cover: null, picts: [], pk: 0, kws: [], kk: 0, font: 'heavy' })
  const gr = ctx.createLinearGradient(x, y, x + s, y + s)
  gr.addColorStop(0, '#dfe9ff')
  gr.addColorStop(1, '#1b2a7a')
  ctx.fillStyle = gr
  ctx.fillRect(x, y, s, s)
  ctx.fillStyle = '#2443e6'
  ctx.fillRect(x, y + s * 0.21, s * 0.19, s * 0.745)
  ctx.restore()
  return true
}
