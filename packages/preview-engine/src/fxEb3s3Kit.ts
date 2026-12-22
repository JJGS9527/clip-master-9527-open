/**
 * 「多层版式」第三种剪辑风格（人在最前、信息长在身后）的元件车间 —— 共用画法。
 *
 * 风格 3 的画面是三层：背景（原画 / 处理过的原画 / 换掉的背景）→ 身后层（素材、巨字、数字、图形、跑马灯）→ 人（抠像）→ 身前层（标签、重点卡）。
 * 一层效果条只能「在这一层上按顺序画」，所以人要等身后层都画完才画：
 * - 舞台 fx-eb3s3-stage 最先画：清空本层、画背景，把抠好的人收进 pending（不马上画）；
 * - 身后层元件画在背景上（人还没画）；
 * - 身前层元件开画前先 flushPerson 把人画上去；都没有身前层时，effects.ts 在这一层画完后 flushPerson 收尾。
 * 这样同一层上不管叠几个身后 / 身前元件，人永远夹在中间。
 *
 * 眉头注释不 import 引擎（技能索引自检会把引擎换成桩），元件表照本文件写，改元件时一起改。
 */
import { numParam as wnum, strParam as wstr, type MotionValues } from './motionParams'
import { clamp, clamp01, lerp, pictOf, type Box, type Ctx } from './fxWgKit'
import { drawPaper, type Accent } from './fxEb3s1Kit'

// ── 人（抠像）：先收起来，身后层画完再画 ───────────────────────────────

type Pending = { canvas: HTMLCanvasElement; edge: string; acc: Accent; S: number; t: number } | null
let pending: Pending = null
let personCopy: HTMLCanvasElement | null = null
const scratchPool = new Map<string, HTMLCanvasElement>()

/** 一块复用画布（每个 slot 一张，尺寸不对就重设） */
export function scratch(slot: string, w: number, h: number): { c: HTMLCanvasElement; g: Ctx } | null {
  if (typeof document === 'undefined' || w < 1 || h < 1) return null
  let c = scratchPool.get(slot)
  if (!c) {
    c = document.createElement('canvas')
    scratchPool.set(slot, c)
  }
  if (c.width !== w || c.height !== h) {
    c.width = w
    c.height = h
  }
  const g = c.getContext('2d')
  if (!g) return null
  g.setTransform(1, 0, 0, 1, 0, 0)
  g.globalAlpha = 1
  g.globalCompositeOperation = 'source-over'
  g.filter = 'none'
  g.clearRect(0, 0, w, h)
  return { c, g }
}

/** 舞台把这一帧抠好的人交过来（复制一份：快照画布会被别的效果复用） */
export function holdPerson(snap: HTMLCanvasElement, edge: string, acc: Accent, S: number, t: number): void {
  if (typeof document === 'undefined') return
  personCopy ??= document.createElement('canvas')
  if (personCopy.width !== snap.width || personCopy.height !== snap.height) {
    personCopy.width = snap.width
    personCopy.height = snap.height
  }
  const g = personCopy.getContext('2d')
  if (!g) return
  g.setTransform(1, 0, 0, 1, 0, 0)
  g.clearRect(0, 0, snap.width, snap.height)
  g.drawImage(snap, 0, 0)
  pending = { canvas: personCopy, edge, acc, S, t }
}

/** 有收着的人就画上去（身前层元件开画前、这一层画完时各调一次；画过就清掉） */
export function flushPerson(ctx: Ctx): void {
  const p = pending
  if (!p) return
  pending = null
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalAlpha = 1
  drawPersonWithEdge(ctx, p.canvas, p.edge, p.acc, p.S, p.t)
  ctx.restore()
}

/** 这一层画完：人还没画就补上，记下的头清掉（下一层 / 下一帧重新记） */
export function endEb3s3Layer(ctx: Ctx): void {
  flushPerson(ctx)
  head = null
}

/** 这一层还有没画的人（身后层元件用来判断「人会盖在我上面」） */
export const personPending = (): boolean => pending !== null

/** 人的剪影（同形状、纯色） */
export function silhouette(person: HTMLCanvasElement, color: string, slot = 's3-sil'): HTMLCanvasElement | null {
  const s = scratch(slot, person.width, person.height)
  if (!s) return null
  s.g.drawImage(person, 0, 0)
  s.g.globalCompositeOperation = 'source-in'
  s.g.fillStyle = color
  s.g.fillRect(0, 0, person.width, person.height)
  return s.c
}

export const S3_EDGES: Array<[string, string]> = [
  ['none', '不要（默认）'],
  ['glow', '强调色柔光（人后面一圈光晕）'],
  ['rim', '轮廓光（人边上一道亮边，像逆光）'],
  ['sticker', '贴纸白边（人外面一圈粗白边，像贴纸）'],
  ['shadow', '投影（人往右下投一道影子，像站在背景前面）']
]

/** 画人 + 边（光晕 / 轮廓光 / 贴纸白边 / 投影） */
export function drawPersonWithEdge(ctx: Ctx, person: HTMLCanvasElement, edge: string, acc: Accent, S: number, t: number): void {
  if (edge === 'glow') {
    const sil = silhouette(person, acc.hi)
    if (sil) {
      ctx.save()
      ctx.filter = `blur(${(S * 0.04).toFixed(1)}px)`
      ctx.globalAlpha = 0.9 + 0.1 * Math.sin(t * 2.4)
      for (let i = 0; i < 3; i += 1) ctx.drawImage(sil, 0, 0)
      ctx.restore()
    }
  } else if (edge === 'shadow') {
    const sil = silhouette(person, 'rgba(0,0,0,0.55)')
    if (sil) {
      ctx.save()
      ctx.filter = `blur(${(S * 0.012).toFixed(1)}px)`
      ctx.drawImage(sil, S * 0.035, S * 0.025)
      ctx.restore()
    }
  } else if (edge === 'sticker') {
    const sil = silhouette(person, '#ffffff')
    if (sil) {
      const r = S * 0.012
      ctx.save()
      ctx.shadowColor = 'rgba(0,0,0,0.35)'
      ctx.shadowBlur = S * 0.02
      for (let i = 0; i < 12; i += 1) {
        const a = (i / 12) * Math.PI * 2
        ctx.drawImage(sil, Math.cos(a) * r, Math.sin(a) * r)
        if (i === 0) ctx.shadowColor = 'transparent'
      }
      ctx.restore()
    }
  }
  ctx.drawImage(person, 0, 0)
  if (edge === 'rim') {
    // 轮廓光：剪影往左上挪一点、用人自己挖掉，只剩边上一道亮边
    const s = scratch('s3-rim', person.width, person.height)
    const sil = silhouette(person, '#ffffff', 's3-rim-sil')
    if (s && sil) {
      const d = S * 0.011
      s.g.drawImage(sil, -d, -d)
      s.g.drawImage(sil, d * 0.6, -d)
      s.g.globalCompositeOperation = 'destination-out'
      s.g.drawImage(person, d * 0.5, d * 0.5)
      ctx.save()
      ctx.globalCompositeOperation = 'screen'
      ctx.filter = `blur(${(S * 0.002).toFixed(1)}px)`
      ctx.globalAlpha = 0.9
      ctx.drawImage(s.c, 0, 0)
      ctx.restore()
    }
  }
}

// ── 背景 ──────────────────────────────────────────────────────────────

export const S3_BGS: Array<[string, string]> = [
  ['keep', '原背景（默认）'],
  ['dim', '原背景压暗'],
  ['blur', '原背景虚化（像大光圈，人更突出）'],
  ['mono', '背景黑白、人是彩色'],
  ['duotone', '背景双色（强调色 + 深色）'],
  ['color', '换成强调色渐变底（人像海报）'],
  ['studio', '换成深色影棚（一束顶光打在人身后）'],
  ['paper', '换成浅色方格纸'],
  ['dots', '换成波点底（强调色）']
]

/** 原画（引擎交给参数 __orig 的那段原画素材位） */
export function origPict(image: (path: string) => CanvasImageSource | null, v: MotionValues): ReturnType<typeof pictOf> {
  const token = wstr(v, '__orig', '')
  return token ? pictOf(image(token) ?? null) : null
}

/**
 * 画背景（铺满整个画布）。zoom = 背景慢推倍数（人不动、背景往里推，有纵深感）；k = 换背景的进度（0 = 原画，1 = 完全换掉）。
 * 原画按 box（这一层的位置）画，和人对齐。
 */
export function drawBackdrop(ctx: Ctx, W: number, H: number, S: number, box: Box, kind: string, acc: Accent, orig: ReturnType<typeof pictOf>, v: MotionValues, t: number, zoom: number, k = 1): void {
  const fcx = W / 2
  const fcy = H * 0.4
  const drawOrig = (filter = 'none'): void => {
    if (!orig) return
    ctx.save()
    ctx.translate(fcx, fcy)
    ctx.scale(zoom, zoom)
    ctx.translate(-fcx, -fcy)
    ctx.filter = filter
    ctx.drawImage(orig.img, box.x, box.y, box.w, box.h)
    ctx.restore()
  }
  const replaced = kind === 'color' || kind === 'studio' || kind === 'paper' || kind === 'dots'
  if (!replaced || k < 1) drawOrig()
  const amt = clamp01(k)
  if (amt <= 0.001) return
  ctx.save()
  ctx.globalAlpha = amt
  if (kind === 'dim') {
    ctx.fillStyle = `rgba(6,8,14,${clamp(wnum(v, 'dim', 0.45), 0, 0.9)})`
    ctx.fillRect(0, 0, W, H)
  } else if (kind === 'blur') {
    drawOrig(`blur(${(S * clamp(wnum(v, 'blurAmt', 0.022), 0.002, 0.08)).toFixed(1)}px)`)
    ctx.fillStyle = 'rgba(0,0,0,0.12)'
    ctx.fillRect(0, 0, W, H)
  } else if (kind === 'mono') {
    drawOrig('grayscale(1) contrast(1.1)')
    ctx.fillStyle = 'rgba(0,0,0,0.15)'
    ctx.fillRect(0, 0, W, H)
  } else if (kind === 'duotone') {
    // 双色：先黑白提反差，再用 color 混合换成强调色的色相（保留明暗层次），暗部压一层深色
    drawOrig('grayscale(1) contrast(1.35) brightness(0.95)')
    ctx.globalCompositeOperation = 'color'
    ctx.fillStyle = acc.solid
    ctx.fillRect(0, 0, W, H)
    ctx.globalCompositeOperation = 'multiply'
    ctx.globalAlpha = amt * 0.35
    ctx.fillStyle = acc.ext
    ctx.fillRect(0, 0, W, H)
  } else if (kind === 'color') {
    const g = ctx.createLinearGradient(0, 0, W * 0.4, H)
    g.addColorStop(0, acc.hi)
    g.addColorStop(0.55, acc.solid)
    g.addColorStop(1, acc.ext)
    ctx.fillStyle = g
    ctx.fillRect(0, 0, W, H)
    const rg = ctx.createRadialGradient(W / 2, H * 0.42, 0, W / 2, H * 0.42, S * 0.75)
    rg.addColorStop(0, 'rgba(255,255,255,0.35)')
    rg.addColorStop(1, 'rgba(255,255,255,0)')
    ctx.fillStyle = rg
    ctx.fillRect(0, 0, W, H)
  } else if (kind === 'studio') {
    ctx.fillStyle = '#0c0d12'
    ctx.fillRect(0, 0, W, H)
    const sway = Math.sin(t * 0.6) * W * 0.03
    const rg = ctx.createRadialGradient(W / 2 + sway, H * 0.32, 0, W / 2 + sway, H * 0.38, S * 0.85)
    rg.addColorStop(0, 'rgba(255,248,235,0.55)')
    rg.addColorStop(0.45, 'rgba(120,130,160,0.18)')
    rg.addColorStop(1, 'rgba(0,0,0,0)')
    ctx.fillStyle = rg
    ctx.fillRect(0, 0, W, H)
    // 地面一圈淡光
    const fg = ctx.createRadialGradient(W / 2, H * 0.98, 0, W / 2, H * 0.98, S * 0.6)
    fg.addColorStop(0, `${acc.solid}55`)
    fg.addColorStop(1, 'rgba(0,0,0,0)')
    ctx.fillStyle = fg
    ctx.fillRect(0, H * 0.6, W, H * 0.4)
  } else if (kind === 'paper') {
    drawPaper(ctx, W, H, { ...v, paper: wstr(v, 'paper', 'lavender'), drift: 0.15 }, t)
  } else if (kind === 'dots') {
    ctx.fillStyle = acc.soft
    ctx.fillRect(0, 0, W, H)
    const step = S * 0.06
    const off = (t * step * 0.3) % step
    ctx.fillStyle = acc.solid
    for (let y = -step; y < H + step; y += step) {
      for (let x = -step; x < W + step; x += step) {
        const odd = Math.round(y / step) % 2 ? step / 2 : 0
        const d = Math.hypot(x - W / 2, y - H * 0.4) / Math.hypot(W, H)
        ctx.globalAlpha = amt * clamp(0.9 - d * 1.4, 0.15, 0.9)
        ctx.beginPath()
        ctx.arc(x + odd + off, y + off, step * lerp(0.28, 0.1, d * 1.6), 0, Math.PI * 2)
        ctx.fill()
      }
    }
  }
  ctx.restore()
}

/**
 * 身后层的「头」：人头顶和脸的位置（work 坐标）。抠像层上从 alpha 里找头顶，找不到就按人脸框估。
 * zoneBottom = 身后素材的下沿（脸的 45% 高处，头压住素材下沿）。
 */
export type HeadInfo = { top: number; cx: number; face: Box; zoneBottom: number }

let head: HeadInfo | null = null
/** 舞台每帧记下这一帧的头（身后层元件按它摆） */
export function setHead(h: HeadInfo | null): void {
  head = h
}
/** 这一帧的头；舞台没给（没有舞台 / 没抠像）就按人脸框估 */
export function headOf(face: Box): HeadInfo {
  if (head) return head
  return { top: face.y - face.h * 0.35, cx: face.x + face.w / 2, face, zoneBottom: face.y + face.h * 0.45 }
}
