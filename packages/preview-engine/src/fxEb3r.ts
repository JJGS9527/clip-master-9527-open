/**
 * 视频效果「多层版式」第十八批：第二十一种剪辑风格「大字镶嵌」（fx-eb3-inlay）。
 *
 * 照参考图（白纸上一行红色小字「two years of」+ 一行撑满的红色斜体大字「DESIGN」，右上角一块蓝框矩形里裁着人物的眼睛，框里两颗闪星、一角排线）提炼：
 * **字幕就是画面中间的主角**：每句字幕拆成上下两行，一行小字、一行撑满整幅的斜体大字；
 * 哪一行是大字看这句话的内容 —— 标了 **词** 或命中 keys 的那一段是大字，其次带数字 / 英文大写的那段，再其次短的那段（一样长就是后半句，像包袱）。
 * 大字在上还是在下就跟着变，主画面（带遮罩的矩形框）、素材 / MG、关键词、标签都镶嵌在两行字的周围：
 * - 主画面框贴着小字那一行：小字短、旁边空得多，框就一直落进小字旁边的空当里（像参考图那样卡在字的肩上）；
 * - 另一侧（大字外面）放素材框 / MG，没有素材时放一条主画面眼睛的双色裁切（echo）；
 * - 关键词、标签都是**自带矩形底**的字块（实心色块 + 错开的投影块），不会和字幕的光字混在一起；
 * - 闪星、排线、刻度尺这些小动效挂在框和边上。
 * 换句的时候整版连续变形过去（主画面框从上半滑到下半、从左到右），新字小字滑进、大字一笔擦出来。
 *
 * 眉头注释不 import 引擎（技能索引自检会把引擎换成桩），元件表照本文件写，改元件时一起改。
 */

import { withCards } from './fxEb3Cards'
import { trySubFx } from './fxEb3Subs'
import { boolParam, numParam as wnum, strParam as wstr, type MotionValues } from './motionParams'
import { effectFont } from './effectFonts'
import { easeInOut, easeOut, type Eb3EffectDef, type Eb3Painter } from './fxEb3'
import { B, C, I, R, Sel, T, clamp, clamp01, faceRect, frameOf, pictOf, sec, timeOf, type Box, type Ctx, type FxItem, type Pict } from './fxWgKit'

const FONT_OPTS: Array<[string, string]> = [
  ['serif', '宋体粗（斜体衬线，默认）'],
  ['heavy', '中文粗黑'],
  ['douyin', '抖音美好体'],
  ['anton', '英文窄粗'],
  ['poppins', '英文圆粗'],
  ['unbounded', '英文宽体']
]

export const EB3R_EFFECT_ASSETS: Eb3EffectDef[] = [
  {
    id: 'fx-eb3-inlay',
    name: '大字镶嵌（整片：字幕拆成上下两行放在画面中间，一行小字、一行撑满的斜体大字，哪行大看内容；主画面是带框的遮罩矩形，素材 / MG、自带矩形底的关键词和标签镶嵌在两行字周围，换句时整版连续变形。加在口播片段上）',
    category: 'eb3',
    durationFrames: 300,
    params: [
      T('title', '没有字幕时中间的两行（「上行/下行」，**词** = 大字；空着的地方就显示它）', 'two years of/DESIGN'),
      T('keys', '命中就当大字的词（逗号分隔，长的优先）', ''),
      T('words', '关键词字块（「秒 文字」用 | 分隔，停 hold 秒；字前面加 % = 大数字卡（数字/说明）、> = 清单卡（a/b/c）、" = 金句卡、= = 对比卡（左/右））', ''),
      T('tags', '角上的标签字块（| 分隔）', 'VOL.21|TALK'),
      Sel('flip', '大字在上还是在下', 'look', 'auto', [
        ['auto', '看内容（默认）'],
        ['top', '大字总在上'],
        ['bottom', '大字总在下'],
        ['alt', '一句上一句下']
      ]),
      Sel('side', '小字靠哪边（主画面框落在另一边）', 'look', 'auto', [
        ['auto', '每句自己挑'],
        ['left', '靠左'],
        ['right', '靠右']
      ]),
      Sel('theme', '配色', 'look', 'poster', [
        ['poster', '正红字 + 蓝框（默认）'],
        ['noir', '黑字 + 柠檬黄'],
        ['navy', '藏青字 + 橙框'],
        ['mint', '墨绿字 + 粉框'],
        ['riso', '玫红字 + 青框']
      ]),
      Sel('font', '大字字体', 'look', 'serif', FONT_OPTS),
      Sel('sfont', '小字字体', 'look', 'poppins', [['poppins', '圆粗（默认）'], ['heavy', '中文粗黑'], ['douyin', '抖音美好体'], ['unbounded', '英文宽体']]),
      R('size', '大字大小', 'look', 0.6, 1.4, 0.01, 1),
      R('slant', '大字斜度', 'look', 0, 0.35, 0.01, 0.2),
      Sel('tone', '主画面', 'look', 'color', [['color', '原色'], ['duo', '双色（框色）'], ['mono', '黑白']]),
      Sel('mtone', '素材', 'look', 'color', [['color', '原色'], ['duo', '双色（框色）'], ['mono', '黑白']]),
      R('faceFill', '主画面框里脸占多高', 'transform', 0.2, 0.8, 0.01, 0.42),
      B('echo', '没素材时放一条眼睛裁切（双色）', 'look', true),
      B('sparkle', '框上的闪星', 'look', true),
      B('hatch', '框角排线', 'look', true),
      B('grid', '纸上淡点阵', 'look', false),
      C('paper', '纸色（空 = 跟配色）', ''),
      B('subs', '收时间线上的字幕（拆成两行大小字）', 'look', true),
      ...Array.from({ length: 6 }, (_, i) => I(i ? `img${i + 1}` : 'img', `素材 ${i + 1}（进大字外面的素材框，按素材起点出现）`)),
      sec(R('hold', '一张素材 / 一个关键词最多停多久', 'anim', 0.8, 10, 0.01, 3)),
      sec(R('morph', '换句时整版变形用时', 'anim', 0.15, 1.5, 0.01, 0.45))
    ]
  }
]

export const EB3R_IDS: ReadonlySet<string> = new Set(EB3R_EFFECT_ASSETS.map((item) => item.id))

type Tools = { values: (i: FxItem) => MotionValues; snapshot: (s: string, w: HTMLCanvasElement) => HTMLCanvasElement | null; image: (p: string) => CanvasImageSource | null }

// ── 配色 ────────────────────────────────────────────────────────────

/** text 两行字 / 闪星；frame 主画面框、素材框、排线；chip / chipInk 关键词字块；ink 标签底、刻度；paper 纸 */
type Theme = { text: string; frame: string; chip: string; chipInk: string; ink: string; paper: string }
const THEMES: Record<string, Theme> = {
  poster: { text: '#ff2b13', frame: '#2d7be0', chip: '#2d7be0', chipInk: '#ffffff', ink: '#151515', paper: '#ffffff' },
  noir: { text: '#121212', frame: '#121212', chip: '#ffd400', chipInk: '#121212', ink: '#121212', paper: '#f4f1ea' },
  navy: { text: '#1d2b6e', frame: '#ff6a1a', chip: '#ff6a1a', chipInk: '#ffffff', ink: '#1d2b6e', paper: '#fbf7ef' },
  mint: { text: '#0f6b4a', frame: '#ff7aa8', chip: '#ff7aa8', chipInk: '#ffffff', ink: '#0f6b4a', paper: '#f6f8f1' },
  riso: { text: '#ff4f9a', frame: '#00a19a', chip: '#00a19a', chipInk: '#ffffff', ink: '#222222', paper: '#fff8ee' }
}

// ── 一句话拆成上下两行 ───────────────────────────────────────────────

const PUNCT = /[，,、：:；;。！？!?…\s/]/
const PARTICLES = '的了是就都在把和让给也还要会能被跟比'
const NUMS = /[0-9一二三四五六七八九十百千万两几半]/
/** 数量开头：阿拉伯数字，或数词 + 量词（「一定」「一起」不算） */
const NUM_HEAD = /^(?:[0-9]|[一二三四五六七八九十百千万两几半]+[个种点步成支年天次倍块元岁件款招%])/
const cjk = (s: string): boolean => /[\u3400-\u9fff]/.test(s)
const trimP = (s: string): string => s.replace(/^[，,、：:；;。！？!?…\s/]+|[，,、：:；;。！？!?…\s/]+$/g, '')

/** first = 上行，second = 下行，bigFirst = 上行是大字；只有一行时 first 为空 */
type Split = { first: string; second: string; bigFirst: boolean }

/** 不靠分词找断开的地方：有标点 / 斜杠就挑离中间最近的；英文按空格；中文挑虚词后面；都没有就对半 */
function cutPoint(s: string): number {
  const n = s.length
  const slash = s.indexOf('/')
  if (slash > 0 && slash < n - 1) return slash
  if (n <= (cjk(s) ? 4 : 8)) return -1
  let best = -1
  let bd = Infinity
  for (let i = 1; i < n - 1; i += 1) {
    if (!PUNCT.test(s[i])) continue
    const d = Math.abs(i - n / 2)
    if (d < bd) {
      bd = d
      best = i
    }
  }
  if (best > 0 && bd < n * 0.36) return best
  if (!cjk(s)) return -1
  // 数字 / 数词前面断（「你买的口红 / 九成都选错了」），数词常常就是这句的包袱
  best = -1
  bd = Infinity
  for (let i = 2; i < n - 1; i += 1) {
    if (NUMS.test(s[i - 1]) || !NUM_HEAD.test(s.slice(i))) continue
    const d = Math.abs(i - n / 2)
    if (d < bd && d <= n * 0.3) {
      bd = d
      best = i
    }
  }
  if (best > 0) return best
  best = -1
  bd = Infinity
  for (let i = 0; i < n; i += 1) {
    const cut = i + 1
    if (!PARTICLES.includes(s[i]) || cut < 2 || n - cut < 2) continue
    const d = Math.abs(cut - n * 0.5)
    if (d < bd && d <= n * 0.3) {
      bd = d
      best = cut
    }
  }
  return best > 0 ? best : Math.ceil(n / 2)
}

/** 大字该是哪段：数字 > 英文大写 > 短的；一样长就后半句 */
const weight = (x: string): number => (/[0-9]/.test(x) || /[一二三四五六七八九十百千万两几半][个种点步成支年天次倍块元岁件款招%]/.test(x) ? 6 : 0) + (/[A-Z]{2,}/.test(x) ? 3 : 0) - Array.from(x).length * (cjk(x) ? 1 : 0.45)

export function splitLine(raw: string, keys: string[]): Split {
  let s = raw.trim().replace(/[。！？!?.，,、；;…\s]+$/u, '')
  let a = -1
  let b = -1
  const mk = s.match(/\*\*(.+?)\*\*/)
  if (mk && mk.index !== undefined) {
    const pre = s.slice(0, mk.index).replace(/\*\*/g, '')
    const post = s.slice(mk.index + mk[0].length).replace(/\*\*/g, '')
    s = pre + mk[1] + post
    a = pre.length
    b = a + mk[1].length
  } else {
    s = s.replace(/\*\*/g, '')
    for (const k of keys) {
      const i = k ? s.indexOf(k) : -1
      if (i >= 0) {
        a = i
        b = i + k.length
        break
      }
    }
  }
  if (a >= 0) {
    const pre = trimP(s.slice(0, a))
    const k = s.slice(a, b)
    const post = trimP(s.slice(b))
    if (!pre && !post) return { first: '', second: trimP(k), bigFirst: false }
    // 词靠后：上行是前半句（小），下行是词 + 尾巴（大）；词靠前反过来
    if (pre.length >= post.length) return { first: pre, second: trimP(k + post), bigFirst: false }
    return { first: trimP(pre + k), second: post, bigFirst: true }
  }
  const cut = cutPoint(s)
  if (cut <= 0) return { first: '', second: trimP(s.replace('/', ' ')), bigFirst: false }
  const A = trimP(s.slice(0, cut))
  const Bs = trimP(s.slice(cut))
  if (!A || !Bs) return { first: '', second: A || Bs, bigFirst: false }
  return { first: A, second: Bs, bigFirst: weight(A) > weight(Bs) }
}

const strHash = (s: string): number => {
  let h = 2166136261
  for (let i = 0; i < s.length; i += 1) h = Math.imul(h ^ s.charCodeAt(i), 16777619)
  return h >>> 0
}

// ── 字的墨迹（像素扫出来的实际外框） ───────────────────────────────────

type Glyph = { cv: HTMLCanvasElement; w: number; h: number }
const glyphCache = new Map<string, Glyph>()
function glyphOf(text: string, font: string, color: string, F: number): Glyph | null {
  if (!text || typeof document === 'undefined') return null
  const key = `${text}|${font}|${color}|${F}`
  const hit = glyphCache.get(key)
  if (hit) return hit
  const css = effectFont(font, F)
  const probe = document.createElement('canvas').getContext('2d')
  if (!probe) return null
  probe.font = css
  const tw = Math.ceil(probe.measureText(text).width)
  const pad = Math.ceil(F * 0.6)
  const cw = tw + pad * 2
  const ch = F * 2 + pad
  const raw = document.createElement('canvas')
  raw.width = cw
  raw.height = ch
  const rg = raw.getContext('2d', { willReadFrequently: true })
  if (!rg) return null
  rg.font = css
  rg.textBaseline = 'alphabetic'
  rg.fillStyle = color
  rg.fillText(text, pad, F * 1.4)
  const px = rg.getImageData(0, 0, cw, ch).data
  let x0 = cw
  let x1 = -1
  let y0 = ch
  let y1 = -1
  for (let yy = 0; yy < ch; yy++) {
    for (let xx = 0; xx < cw; xx++) {
      if (px[(yy * cw + xx) * 4 + 3] > 24) {
        if (xx < x0) x0 = xx
        if (xx > x1) x1 = xx
        if (yy < y0) y0 = yy
        if (yy > y1) y1 = yy
      }
    }
  }
  if (x1 < x0 || y1 < y0) return null
  const w = x1 - x0 + 1
  const h = y1 - y0 + 1
  const cv = document.createElement('canvas')
  cv.width = w
  cv.height = h
  cv.getContext('2d')?.drawImage(raw, x0, y0, w, h, 0, 0, w, h)
  const out = { cv, w, h }
  let ready = true
  try {
    ready = document.fonts ? document.fonts.check(css, text) : true
  } catch {
    ready = true
  }
  if (ready) {
    if (glyphCache.size > 80) glyphCache.clear()
    glyphCache.set(key, out)
  }
  return out
}

/** 墨迹画进 (x,y,w,h)：skew = 斜体（上沿往右错 skew×h，w 已经含这一截）；reveal 从左往右擦出来 */
function drawGlyph(ctx: Ctx, gl: Glyph, b: Box, skew: number, reveal: number, fromRight = false): void {
  const r = clamp01(reveal)
  if (r <= 0 || b.w < 1 || b.h < 1) return
  const dw = Math.max(1, b.w - skew * b.h)
  ctx.save()
  ctx.beginPath()
  if (fromRight) ctx.rect(b.x + b.w * (1 - r) - 2, b.y - 4, b.w * r + 4, b.h + 8)
  else ctx.rect(b.x - 2, b.y - 4, b.w * r + 4, b.h + 8)
  ctx.clip()
  ctx.translate(b.x, b.y + b.h)
  ctx.transform(1, 0, -skew, 1, 0, 0)
  ctx.drawImage(gl.cv, 0, 0, gl.w, gl.h, 0, -b.h, dw, b.h)
  ctx.restore()
}

// ── 版面 ────────────────────────────────────────────────────────────

/** 一句话的整版：主画面框 main、大字外面那块 other、两行字的框；smallTop 小字在上；side 0 = 小字靠左（框在右） */
type Lay = { main: Box; other: Box; small: Box; big: Box; smallTop: boolean; side: number; drop: boolean }

function layoutOf(W: number, H: number, S: number, land: boolean, sm: Glyph | null, bg: Glyph | null, smallTop: boolean, side: number, size: number, skew: number): Lay {
  const M = S * 0.06
  const zg = S * 0.035
  const gap = S * 0.03
  let stage: Box = { x: M, y: M, w: W - M * 2, h: H - M * 2 }
  let mainCol: Box | null = null
  if (land) {
    const mw = W * 0.34
    const rest = W - M * 2 - mw - zg
    mainCol = side === 0 ? { x: W - M - mw, y: M, w: mw, h: H - M * 2 } : { x: M, y: M, w: mw, h: H - M * 2 }
    stage = side === 0 ? { x: M, y: M, w: rest, h: H - M * 2 } : { x: M + mw + zg, y: M, w: rest, h: H - M * 2 }
  }
  const cw = stage.w
  const hb = (land ? H * 0.2 : Math.min(H * 0.13, cw * 0.32)) * size
  // 大字：先按「横向不拉不压正好撑满」定高，夹在 0.5–1.5 倍基准高之间，再横向拉 / 压一点补齐
  let bh = 0
  let bw = 0
  if (bg) {
    const ar = bg.w / bg.h
    let h = clamp(cw / (ar * 1.05 + skew), hb * 0.5, hb * 1.5)
    const sx = clamp((cw - skew * h) / (ar * h), 0.78, 1.4)
    let w = ar * h * sx + skew * h
    if (w > cw) {
      h *= cw / w
      w = cw
    }
    bh = h
    bw = w
  }
  // 小字：基准高的三成，太长先缩字号（留出旁边的空当给主画面框），再不行就占满一行
  let sh = 0
  let sw = 0
  if (sm) {
    const ar = sm.w / sm.h
    sh = hb * 0.32
    sw = ar * sh
    if (sw > cw * 0.62) {
      const k = Math.max(0.62, (cw * 0.62) / sw)
      sh *= k
      sw *= k
    }
    if (sw > cw) {
      sh *= cw / sw
      sw = cw
    }
  }
  const tg = sm ? hb * 0.1 : 0
  const blockH = sh + tg + bh
  const avail = stage.h - blockH - zg * 2
  const bottom = stage.y + stage.h
  let smallY: number
  let bigY: number
  let other: Box
  let main: Box
  let drop = false
  if (!land) {
    const mainH = avail * 0.57
    const othH = avail - mainH
    if (smallTop) {
      smallY = stage.y + mainH + zg
      bigY = smallY + sh + tg
      const oy = bigY + bh + zg
      other = { x: stage.x, y: oy, w: cw, h: bottom - oy }
    } else {
      bigY = stage.y + othH + zg
      smallY = bigY + bh + tg
      other = { x: stage.x, y: stage.y, w: cw, h: bigY - zg - stage.y }
    }
    // 主画面框：小字旁边空当够宽就落进空当（卡在小字的肩上），不够就整块放在小字外面
    const notchW = cw - sw - gap
    drop = !!sm && notchW >= cw * 0.5
    const rw = drop ? notchW : cw * 0.86
    const rx = side === 0 ? stage.x + cw - rw : stage.x
    if (smallTop) {
      const by = drop ? smallY + sh : smallY - zg
      const h = Math.max(S * 0.1, Math.min(by - stage.y, rw * 1.45))
      main = { x: rx, y: by - h, w: rw, h }
    } else {
      const ty = drop ? smallY : smallY + sh + zg
      const h = Math.max(S * 0.1, Math.min(bottom - ty, rw * 1.45))
      main = { x: rx, y: ty, w: rw, h }
    }
  } else {
    // 横屏：主画面是一侧整列，两行字在另一边的舞台里；小字那侧留一小条，大字那侧放素材 / 关键词
    const near = avail * (smallTop ? 0.3 : 0.7)
    if (smallTop) {
      smallY = stage.y + near + zg
      bigY = smallY + sh + tg
      const oy = bigY + bh + zg
      other = { x: stage.x, y: oy, w: cw, h: bottom - oy }
    } else {
      bigY = stage.y + near + zg
      smallY = bigY + bh + tg
      other = { x: stage.x, y: stage.y, w: cw, h: bigY - zg - stage.y }
    }
    main = mainCol ?? { x: M, y: M, w: W * 0.34, h: H - M * 2 }
  }
  const smallX = side === 0 ? stage.x + bh * 0.04 : stage.x + cw - sw - bh * 0.04
  const bigX = side === 0 ? stage.x : stage.x + cw - bw
  return {
    main,
    other: { ...other, h: Math.max(0, other.h) },
    small: { x: smallX, y: smallY, w: sw, h: sh },
    big: { x: bigX, y: bigY, w: bw, h: bh },
    smallTop,
    side,
    drop
  }
}

const lerp = (a: number, b: number, k: number): number => a + (b - a) * k
const lerpBox = (a: Box, b: Box, k: number): Box => ({ x: lerp(a.x, b.x, k), y: lerp(a.y, b.y, k), w: lerp(a.w, b.w, k), h: lerp(a.h, b.h, k) })
const norm = (b: Box, W: number, H: number): Box => ({ x: b.x / W, y: b.y / H, w: b.w / W, h: b.h / H })
const denorm = (b: Box, W: number, H: number): Box => ({ x: b.x * W, y: b.y * H, w: b.w * W, h: b.h * H })

/**
 * 每个效果实例记住上一帧画的版面（按画幅归一化，预览窗口变大小也接得上）和正在显示的那句：
 * 换句时从上一帧的版面变形过去；两句字幕之间的空当（< 6 秒）继续显示上一句，不闪回标题（标题只在第一句之前 / 长停顿里出现）。
 * 拖时间线跳着看时记忆对不上就直接画终态（导出是一帧接一帧，连续）。
 */
type Memo = { key: string; start: number; held: string; lastT: number; from: { main: Box; other: Box } | null; shown: { main: Box; other: Box } | null }
const memos = new Map<string, Memo>()

// ── 小块：画面裁切 / 字块 / 闪星 / 排线 ───────────────────────────────

let tmpCv: HTMLCanvasElement | null = null
/** 在 r 里画一块画面（draw 用画布坐标），按 mode 印成原色 / 黑白 / 双色（暗部 = color，亮部 = 白） */
function toneInto(ctx: Ctx, r: Box, mode: string, color: string, draw: (g: Ctx) => void): void {
  const w = Math.max(1, Math.ceil(r.w))
  const h = Math.max(1, Math.ceil(r.h))
  tmpCv ??= document.createElement('canvas')
  if (tmpCv.width !== w) tmpCv.width = w
  if (tmpCv.height !== h) tmpCv.height = h
  const g = tmpCv.getContext('2d')
  if (!g) return
  g.setTransform(1, 0, 0, 1, 0, 0)
  g.globalCompositeOperation = 'source-over'
  g.globalAlpha = 1
  g.filter = mode === 'color' ? 'none' : 'grayscale(1) contrast(1.25)'
  g.fillStyle = '#ffffff'
  g.fillRect(0, 0, w, h)
  g.translate(-r.x, -r.y)
  draw(g)
  g.setTransform(1, 0, 0, 1, 0, 0)
  g.filter = 'none'
  if (mode === 'duo') {
    g.globalCompositeOperation = 'screen'
    g.fillStyle = color
    g.fillRect(0, 0, w, h)
    g.globalCompositeOperation = 'source-over'
  }
  ctx.drawImage(tmpCv, 0, 0, w, h, r.x, r.y, r.w, r.h)
}

/** 自带矩形底的字块：实心底 + 错开的投影块；reveal 从左往右展开 */
function chipSize(ctx: Ctx, text: string, size: number, font = 'heavy'): { w: number; h: number } {
  ctx.font = effectFont(font, size)
  const tw = ctx.measureText(text).width
  return { w: tw + size * 0.76, h: size * 1.5 }
}
function chip(ctx: Ctx, text: string, x: number, y: number, size: number, fill: string, ink: string, shadow: string | null, reveal = 1, font = 'heavy'): void {
  const r = clamp01(reveal)
  if (r <= 0 || !text) return
  const { w, h } = chipSize(ctx, text, size, font)
  const off = size * 0.16
  ctx.save()
  ctx.beginPath()
  ctx.rect(x - 2, y - 2, (w + off) * r + 4, h + off + 4)
  ctx.clip()
  if (shadow) {
    ctx.fillStyle = shadow
    ctx.fillRect(x + off, y + off, w, h)
  }
  ctx.fillStyle = fill
  ctx.fillRect(x, y, w, h)
  ctx.fillStyle = ink
  ctx.font = effectFont(font, size)
  ctx.textAlign = 'left'
  ctx.textBaseline = 'middle'
  ctx.fillText(text, x + size * 0.38, y + h / 2 + size * 0.04)
  ctx.restore()
}

/** 四角闪星 */
function sparkle(ctx: Ctx, cx: number, cy: number, r: number, color: string): void {
  if (r <= 0.5) return
  const k = 0.16
  ctx.beginPath()
  ctx.moveTo(cx, cy - r)
  ctx.quadraticCurveTo(cx + r * k, cy - r * k, cx + r, cy)
  ctx.quadraticCurveTo(cx + r * k, cy + r * k, cx, cy + r)
  ctx.quadraticCurveTo(cx - r * k, cy + r * k, cx - r, cy)
  ctx.quadraticCurveTo(cx - r * k, cy - r * k, cx, cy - r)
  ctx.closePath()
  ctx.fillStyle = color
  ctx.fill()
}

/** 一小块斜排线（往一个方向慢慢走） */
function hatchPatch(ctx: Ctx, b: Box, color: string, S: number, t: number): void {
  if (b.w < 4 || b.h < 4) return
  const step = S * 0.013
  ctx.save()
  ctx.beginPath()
  ctx.rect(b.x, b.y, b.w, b.h)
  ctx.clip()
  ctx.strokeStyle = color
  ctx.lineWidth = Math.max(1, S * 0.0028)
  const o = (t * S * 0.02) % step
  ctx.beginPath()
  for (let x = b.x - b.h + o; x < b.x + b.w + step; x += step) {
    ctx.moveTo(x, b.y + b.h)
    ctx.lineTo(x + b.h, b.y)
  }
  ctx.stroke()
  ctx.restore()
}

/** 矩形描边，u 从左上角顺时针画出来 */
function strokeRect(ctx: Ctx, r: Box, color: string, lw: number, u = 1): void {
  if (u <= 0) return
  ctx.save()
  ctx.strokeStyle = color
  ctx.lineWidth = lw
  ctx.lineJoin = 'miter'
  const x = r.x + lw / 2
  const y = r.y + lw / 2
  const w = r.w - lw
  const h = r.h - lw
  if (u < 1) {
    const L = (w + h) * 2
    ctx.setLineDash([L * u, L])
  }
  ctx.beginPath()
  ctx.moveTo(x, y)
  ctx.lineTo(x + w, y)
  ctx.lineTo(x + w, y + h)
  ctx.lineTo(x, y + h)
  ctx.closePath()
  ctx.stroke()
  ctx.restore()
}

// ── fx-eb3-inlay ────────────────────────────────────────────────────

function paintInlay(work: HTMLCanvasElement, ctx: Ctx, box: Box, item: FxItem, v: MotionValues, tools: Tools): void {
  const { W, H, S, land } = frameOf(work)
  const t = timeOf(item)
  const snap = tools.snapshot('eb3-inlay', work)
  if (!snap || typeof document === 'undefined') return
  const th = THEMES[wstr(v, 'theme', 'poster')] ?? THEMES.poster
  const paper = wstr(v, 'paper', '').trim() || th.paper
  const hold = clamp(wnum(v, 'hold', 3), 0.5, 20)
  const morph = clamp(wnum(v, 'morph', 0.45), 0.1, 3)
  const skew = clamp(wnum(v, 'slant', 0.2), 0, 0.5)
  const size = clamp(wnum(v, 'size', 1), 0.4, 2)
  const bigFont = wstr(v, 'font', 'serif')
  const smallFont = wstr(v, 'sfont', 'poppins')
  const keys = wstr(v, 'keys', '')
    .split(/[,，|]/)
    .map((s) => s.trim())
    .filter(Boolean)
    .sort((a, b) => b.length - a.length)

  // ── 这一帧显示哪句 ──
  const mk = `${item.clipId ?? '?'}|${item.id}`
  let m = memos.get(mk)
  if (!m) {
    if (memos.size > 32) memos.clear()
    m = { key: '', start: 0, held: '', lastT: -1, from: null, shown: null }
    memos.set(mk, m)
  }
  const sub = boolParam(v, 'subs', true) ? wstr(v, '__sub', '').trim() : ''
  const subT = Math.max(0, wnum(v, '__subT', 0))
  let line = ''
  if (sub) {
    line = sub
    m.held = sub
    m.lastT = t
  } else if (m.held && t >= m.lastT && t - m.lastT < 6) line = m.held
  const key = line || '\u0000title'
  if (key !== m.key) {
    m.from = m.shown
    m.key = key
    m.start = sub ? t - subT : key === '\u0000title' && t < 0.6 ? 0 : t
  } else if (sub) m.start = t - subT
  if (t < m.start) {
    m.start = t
    m.from = null
  }
  const since = t - m.start

  const sp = splitLine(line || wstr(v, 'title', 'two years of/DESIGN'), keys)
  const flip = wstr(v, 'flip', 'auto')
  const hk = strHash(key)
  let bigFirst = sp.bigFirst
  if (sp.first) {
    if (flip === 'top') bigFirst = true
    else if (flip === 'bottom') bigFirst = false
    else if (flip === 'alt') bigFirst = (hk & 1) === 1
  }
  const bigText = sp.first ? (bigFirst ? sp.first : sp.second) : sp.second
  const smallText = sp.first ? (bigFirst ? sp.second : sp.first) : ''
  const smallTop = sp.first ? !bigFirst : ((hk >> 3) & 1) === 1
  const sideP = wstr(v, 'side', 'auto')
  const side = sideP === 'left' ? 0 : sideP === 'right' ? 1 : (hk >> 1) & 1

  const isLatin = (s: string): boolean => !cjk(s)
  const bigG = glyphOf(isLatin(bigText) ? bigText.toUpperCase() : bigText, bigFont, th.text, 240)
  const smallG = smallText ? glyphOf(smallText, smallFont, th.text, 140) : null
  const lay = layoutOf(W, H, S, land, smallG, bigG, smallTop, side, size, skew)

  // 主画面框 / 外侧块从上一帧的位置变形过去
  const p = m.from ? easeInOut(clamp01(since / morph)) : 1
  const fromMain = m.from ? denorm(m.from.main, W, H) : lay.main
  const fromOther = m.from ? denorm(m.from.other, W, H) : lay.other
  const main = lerpBox(fromMain, lay.main, p)
  const other = lerpBox(fromOther, lay.other, p)
  m.shown = { main: norm(main, W, H), other: norm(other, W, H) }

  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalAlpha = 1
  ctx.globalCompositeOperation = 'source-over'
  ctx.fillStyle = paper
  ctx.fillRect(0, 0, W, H)
  if (boolParam(v, 'grid', false)) {
    ctx.fillStyle = th.ink
    ctx.globalAlpha = 0.12
    const st = S * 0.045
    const dr = Math.max(1, S * 0.0022)
    for (let y = st / 2; y < H; y += st) for (let x = st / 2; x < W; x += st) ctx.fillRect(x - dr / 2, y - dr / 2, dr, dr)
    ctx.globalAlpha = 1
  }

  const face = faceRect(item, box, null)
  const lw = Math.max(2, S * 0.007)
  const intro = easeOut(clamp01((t - 0.05) / 0.6))
  const otherBelow = lay.smallTop // 小字在上 → 大字在下 → 外侧块在大字下面
  const otherLeft = land ? true : lay.side === 0 // 竖屏素材放在主画面框的对角那边

  // ── 大字外面：素材框 / 眼睛裁切 + 关键词字块 + 标签 ──
  const matAt = wstr(v, '__materialAt', '').split(',').map((s) => (s.trim() ? parseFloat(s) : Number.NaN))
  const pictAt = (k: number): Pict | null => pictOf(tools.image(wstr(v, k ? `img${k + 1}` : 'img', '')) ?? null)
  let mat: { k: number; at: number; pict: Pict } | null = null
  matAt.forEach((at, k) => {
    if (!Number.isFinite(at) || t < at || t >= at + hold) return
    if (mat && mat.at > at) return
    const pict = pictAt(k)
    if (pict) mat = { k, at, pict }
  })
  const tags = wstr(v, 'tags', '')
    .split('|')
    .map((s) => s.trim())
    .filter(Boolean)
  const tagSize = S * 0.028
  const tagRow = tags.length ? tagSize * 1.5 + S * 0.02 : 0
  const cw = other.w
  let anchor: Box | null = null
  // 换句时外侧的素材框 / 眼睛裁切 / 关键词先收起来，等整版快变形完再从贴着大字的那条边重新展开（不在变形途中压到字）
  const gate = m.from ? easeOut(clamp01((since - morph * 0.6) / 0.35)) : 1
  if (other.h > S * 0.08) {
    const room = Math.max(0, other.h - tagRow)
    const place = (w: number, h: number): Box => ({
      x: otherLeft ? other.x : other.x + other.w - w,
      y: otherBelow ? other.y : other.y + other.h - h,
      w,
      h
    })
    const cur = mat as { k: number; at: number; pict: Pict } | null
    if (cur) {
      const ar = clamp(cur.pict.iw / cur.pict.ih, 0.8, 1.78)
      let w = cw * (land ? 0.62 : 0.72)
      let h = w / ar
      if (h > room * 0.96) {
        h = room * 0.96
        w = h * ar
      }
      const r = place(w, h)
      // 从贴着大字的那条边展开，最后 0.25 秒收回去
      const uin = easeOut(clamp01((t - cur.at) / 0.38))
      const uout = easeInOut(clamp01((cur.at + hold - t) / 0.25))
      const u = Math.min(uin, uout, gate)
      const vis: Box = otherBelow ? { ...r, h: r.h * u } : { ...r, y: r.y + r.h * (1 - u), h: r.h * u }
      if (vis.h > 2) {
        const off = S * 0.016
        ctx.fillStyle = th.text
        ctx.fillRect(vis.x + off, vis.y + off, vis.w, vis.h)
        ctx.save()
        ctx.beginPath()
        ctx.rect(vis.x, vis.y, vis.w, vis.h)
        ctx.clip()
        toneInto(ctx, r, wstr(v, 'mtone', 'color'), th.frame, (g) => {
          const s = Math.max(r.w / cur.pict.iw, r.h / cur.pict.ih)
          g.drawImage(cur.pict.img, r.x + (r.w - cur.pict.iw * s) / 2, r.y + (r.h - cur.pict.ih * s) / 2, cur.pict.iw * s, cur.pict.ih * s)
        })
        ctx.restore()
        strokeRect(ctx, vis, th.frame, lw)
        // 编号按出现先后（素材位是按轨道排的，和时间先后不一定一致）
        const rank = matAt.filter((x) => Number.isFinite(x) && x < cur.at).length
        const no = `N°${String(rank + 1).padStart(2, '0')}`
        const cs = chipSize(ctx, no, S * 0.026)
        chip(ctx, no, otherLeft ? vis.x - S * 0.008 : vis.x + vis.w - cs.w + S * 0.008, otherBelow ? vis.y + vis.h - cs.h * 0.6 : vis.y - cs.h * 0.4, S * 0.026, th.ink, paper, null, u)
      }
      anchor = r
    } else if (boolParam(v, 'echo', true)) {
      // 眼睛一条，印成框色双色（参考图右上角那块）
      const w = cw * (land ? 0.52 : 0.66)
      const h = Math.min(room * 0.72, w * 0.46)
      if (h > S * 0.05) {
        const r = place(w, h)
        const u = Math.min(easeOut(clamp01((t - 0.25) / 0.5)), gate)
        const vis: Box = otherBelow ? { ...r, h: r.h * u } : { ...r, y: r.y + r.h * (1 - u), h: r.h * u }
        if (vis.h > 2) {
          ctx.save()
          ctx.beginPath()
          ctx.rect(vis.x, vis.y, vis.w, vis.h)
          ctx.clip()
          toneInto(ctx, r, 'duo', th.frame, (g) => {
            const cover = Math.max(r.w / box.w, r.h / box.h)
            const s = Math.max(cover, (r.w * 0.95) / face.w, (r.h * 1.6) / face.h)
            const hw = r.w / s / 2
            const hh = r.h / s / 2
            const cx = clamp(face.x + face.w / 2, box.x + hw, box.x + box.w - hw)
            const cy = clamp(face.y + face.h * 0.42, box.y + hh, box.y + box.h - hh)
            g.translate(r.x + r.w / 2, r.y + r.h / 2)
            g.scale(s, s)
            g.translate(-cx, -cy)
            g.drawImage(snap, 0, 0)
          })
          ctx.restore()
          strokeRect(ctx, vis, th.frame, lw * 0.8)
          if (boolParam(v, 'hatch', true)) hatchPatch(ctx, { x: otherLeft ? vis.x + vis.w * 0.62 : vis.x + vis.w * 0.08, y: vis.y + vis.h * 0.72, w: vis.w * 0.3, h: vis.h * 0.16 }, th.frame, S, t)
        }
        anchor = r
      }
    }

    // 标签：外侧块离大字最远的那条边，和素材框错开在另一边；后面一条刻度尺
    if (tags.length) {
      const ty = otherBelow ? other.y + other.h - tagSize * 1.5 : other.y
      let x = otherLeft ? other.x + other.w : other.x
      const u = easeOut(clamp01((t - 0.35) / 0.5))
      const widths = tags.map((s) => chipSize(ctx, s, tagSize).w)
      const total = widths.reduce((a, b) => a + b, 0) + S * 0.012 * (tags.length - 1)
      x = otherLeft ? other.x + other.w - total : other.x
      tags.forEach((s, i) => {
        const r = clamp01(u * 1.4 - i * 0.25)
        chip(ctx, s, x, ty, tagSize, i === 0 ? th.ink : paper, i === 0 ? paper : th.ink, null, r)
        if (i > 0 && widths[i] * r > S * 0.01) strokeRect(ctx, { x, y: ty, w: widths[i] * r, h: tagSize * 1.5 }, th.ink, Math.max(1, S * 0.003))
        x += widths[i] + S * 0.012
      })
      // 刻度尺（往外慢慢走）
      const ry = ty + tagSize * 0.75
      const rx0 = otherLeft ? other.x : other.x + total + S * 0.03
      const rx1 = otherLeft ? other.x + other.w - total - S * 0.03 : other.x + other.w
      if (rx1 - rx0 > S * 0.1 && u > 0.05) {
        const len = (rx1 - rx0) * u
        const a = otherLeft ? rx1 - len : rx0
        ctx.save()
        ctx.strokeStyle = th.ink
        ctx.lineWidth = Math.max(1, S * 0.0025)
        ctx.beginPath()
        ctx.moveTo(a, ry)
        ctx.lineTo(a + len, ry)
        const step = S * 0.022
        const o = (t * S * 0.03) % step
        for (let x2 = a + o; x2 < a + len; x2 += step) {
          ctx.moveTo(x2, ry)
          ctx.lineTo(x2, ry - S * 0.012)
        }
        ctx.stroke()
        ctx.restore()
      }
    }
  }

  // ── 主画面：带遮罩的矩形框 ──
  if (main.w > 4 && main.h > 4) {
    const enter = easeOut(clamp01((t - 0.02) / 0.5))
    ctx.save()
    ctx.beginPath()
    ctx.rect(main.x, main.y, main.w, main.h)
    ctx.clip()
    toneInto(ctx, main, wstr(v, 'tone', 'color'), th.frame, (g) => {
      const cover = Math.max(main.w / box.w, main.h / box.h)
      const fill = clamp(wnum(v, 'faceFill', 0.42), 0.1, 0.9)
      const s = Math.max(cover, (main.h * fill) / face.h) * (1.08 - 0.08 * enter)
      const hw = main.w / s / 2
      const hh = main.h / s / 2
      const cx = clamp(face.x + face.w / 2, box.x + hw, box.x + box.w - hw)
      const cy = clamp(face.y + face.h / 2 + (main.h * 0.08) / s, box.y + hh, box.y + box.h - hh)
      g.translate(main.x + main.w / 2, main.y + main.h / 2)
      g.scale(s, s)
      g.translate(-cx, -cy)
      g.drawImage(snap, 0, 0)
    })
    ctx.restore()
    strokeRect(ctx, main, th.frame, lw, enter)
    // 闪星挂在靠字那侧的角里，排线在对角
    const nearX = lay.side === 0 ? main.x : main.x + main.w
    const inX = lay.side === 0 ? 1 : -1
    const nearY = otherBelow ? main.y : main.y + main.h
    const inY = otherBelow ? 1 : -1
    if (boolParam(v, 'sparkle', true)) {
      const tw = (ph: number): number => 0.82 + 0.18 * Math.sin(t * 4.2 + ph)
      const r0 = Math.min(main.w, main.h) * 0.075 * intro
      sparkle(ctx, nearX + inX * main.w * 0.16, nearY + inY * main.h * 0.2, r0 * tw(0), th.text)
      sparkle(ctx, nearX + inX * main.w * 0.11, nearY + inY * main.h * 0.33, r0 * 0.5 * tw(1.9), th.text)
    }
    if (boolParam(v, 'hatch', true)) {
      const hw = main.w * 0.24
      const hh = Math.max(S * 0.02, main.h * 0.05)
      const hx = lay.side === 0 ? main.x + main.w - hw - main.w * 0.06 : main.x + main.w * 0.06
      const hy = otherBelow ? main.y + main.h - hh - main.h * 0.05 : main.y + main.h * 0.05
      ctx.globalAlpha = 0.85 * intro
      hatchPatch(ctx, { x: hx, y: hy, w: hw, h: hh }, '#ffffff', S, t)
      ctx.globalAlpha = 1
    }
  }

  // 选了共享字幕动画（subFx）：这两行字本身就是字幕，换成它画在两行字合起来那块（版面还按原来的字形排）；
  // 没字幕时的标题照原来画；句间空档（原来留着上一句）这时不画字
  const lb = lay.big
  const ls = smallG && lay.small.w > 1 ? lay.small : lb
  const fxX = Math.min(lb.x, ls.x)
  const fxY = Math.min(lb.y, ls.y)
  const fxZone: Box = { x: fxX, y: fxY, w: Math.max(lb.x + lb.w, ls.x + ls.w) - fxX, h: Math.max(lb.y + lb.h, ls.y + ls.h) - fxY }
  // 信息卡（withCards）不压中间这两行大字：放在大字上面或下面空得多的那一边
  {
    const upT = H * 0.08
    const upB = fxY - S * 0.02
    const dnT = fxY + fxZone.h + S * 0.02
    const dnB = H * 0.93
    const up = upB - upT >= dnB - dnT
    v.__cardSlot = up ? `${W * 0.06},${upT},${W * 0.88},${Math.max(10, upB - upT)}` : `${W * 0.06},${dnT},${W * 0.88},${Math.max(10, dnB - dnT)}`
  }
  const fxDone = !!line && trySubFx(ctx, v, fxZone, { fg: th.text, hl: th.frame, family: cjk(line) ? 'heavy' : bigFont, size: clamp(lb.h * 0.45, S * 0.05, S * 0.1) })
  // ── 中间两行字：小字从靠边那侧滑进，大字一笔从左擦到右 ──
  if (!fxDone && smallG && lay.small.w > 1) {
    const u = easeOut(clamp01((since - 0.02) / 0.26))
    const dx = (lay.side === 0 ? -1 : 1) * S * 0.04 * (1 - u)
    drawGlyph(ctx, smallG, { ...lay.small, x: lay.small.x + dx }, 0, u, lay.side === 1)
  }
  if (!fxDone && bigG && lay.big.w > 1) {
    const u = easeOut(clamp01((since - (smallG ? 0.08 : 0)) / 0.32))
    drawGlyph(ctx, bigG, lay.big, skew, u)
  }

  // ── 关键词字块（自带矩形底 + 错开的投影块），压在素材框 / 眼睛裁切的一角 ──
  const words: Array<{ t: number; text: string }> = []
  for (const part of wstr(v, 'words', '').split('|')) {
    const w2 = part.trim().match(/^(\d+(?:\.\d+)?)\s+(.+)$/)
    if (w2) words.push({ t: parseFloat(w2[1]), text: w2[2].trim() })
  }
  words.sort((a, b) => a.t - b.t)
  let word: { t: number; text: string } | null = null
  words.forEach((w2, i) => {
    const end = Math.min(w2.t + hold, words[i + 1]?.t ?? Infinity)
    if (t >= w2.t && t < end) word = { t: w2.t, text: w2.text }
  })
  const wd = word as { t: number; text: string } | null
  if (wd && other.h > S * 0.06) {
    let fs = S * (land ? 0.06 : 0.072)
    let sz = chipSize(ctx, wd.text, fs)
    if (sz.w > other.w * 0.9) {
      fs *= (other.w * 0.9) / sz.w
      sz = chipSize(ctx, wd.text, fs)
    }
    const a = anchor ?? { x: otherLeft ? other.x : other.x + other.w, y: other.y + other.h * 0.2, w: 0, h: other.h * 0.6 }
    let x = otherLeft ? a.x + a.w - sz.w * 0.28 : a.x - sz.w * 0.72
    x = clamp(x, other.x, other.x + other.w - sz.w)
    let y = otherBelow ? a.y + a.h * 0.62 - sz.h / 2 : a.y + a.h * 0.38 - sz.h / 2
    y = clamp(y, other.y, other.y + Math.max(0, other.h - sz.h))
    const u = Math.min(easeOut(clamp01((t - wd.t) / 0.3)), gate)
    const lift = (1 - u) * S * 0.02
    chip(ctx, wd.text, x, y + lift, fs, th.chip, th.chipInk, th.ink, u)
  }
  ctx.restore()
}

export const EB3R_PAINTERS: Record<string, Eb3Painter> = {
  'fx-eb3-inlay': withCards(paintInlay, { paper: '#ffffff', fg: '#111111', accent: '#ff5a1f' }, 'words')
}

/** 效果面板缩略图：白纸 + 一条红色小字 + 一块红色斜体大字 + 右上角蓝框 */
export function paintEb3rThumb(ctx: Ctx, id: string, width: number, height: number): boolean {
  if (!EB3R_IDS.has(id)) return false
  const W = width
  const H = height
  const S = Math.min(W, H)
  const m = S * 0.1
  ctx.save()
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, W, H)
  ctx.strokeStyle = '#2d7be0'
  ctx.lineWidth = Math.max(1, S * 0.03)
  ctx.fillStyle = '#cfe0f7'
  ctx.fillRect(W * 0.5, m, W * 0.5 - m, H * 0.36)
  ctx.strokeRect(W * 0.5, m, W * 0.5 - m, H * 0.36)
  ctx.fillStyle = '#ff2b13'
  ctx.fillRect(m, m + H * 0.26, W * 0.34, H * 0.08)
  ctx.beginPath()
  const y0 = m + H * 0.4
  const y1 = y0 + H * 0.26
  ctx.moveTo(m + S * 0.06, y0)
  ctx.lineTo(W - m, y0)
  ctx.lineTo(W - m - S * 0.06, y1)
  ctx.lineTo(m, y1)
  ctx.closePath()
  ctx.fill()
  ctx.restore()
  return true
}
