/**
 * 视频效果「节奏快切」风格 2 / 3：画面里一个手绘涂抹边的矩形滤镜框。
 *
 * - fx-eb5-paintframe（风格 2 涂抹滤镜框）：画面照常播，中间一块矩形（位置大小可调）里的画面换成一种滤镜，
 *   框的边是干刷子一笔笔横着刷出来的（刷子收尾处拉出毛糙的丝、上下边起伏、偶尔断开），入场时一行行刷出来；一条只用一种滤镜。
 * - fx-eb5-filterbeat（风格 3 卡点换滤镜）：同一个涂抹框（或整屏），踩着拍点换滤镜：每个拍点换下一种，
 *   框轻轻弹一下、闪一下白，刷边也重刷一遍（每次换的笔触都不一样，像一张张手刷出来的）。
 *
 * 滤镜库在 fxEb5FilterLib.ts（多层版式 已有的十一种 + 新做的十种）。效果加在画面上（不抠像）：
 * 效果条放在画面上方一条轨，作用在它下面那层画面上，剪切点前后都照常吃。
 */
import { boolParam, numParam as wnum, strParam as wstr, type MotionValues } from './motionParams'
import { EffectMembers } from './effectMembers'
import { beatIndex, beatTime, DEFAULT_BEAT_FILTERS, filterAtIndex } from './filterCues'
import type { ObjectChange } from './objectLayers'
import type { Eb3EffectDef, Eb3Painter } from './fxEb3'
import { B, R, Sel, T, clamp, clamp01, frameOf, hash, sec, timeOf, type Box, type Ctx } from './fxWgKit'
import { layer } from './fxEb3h'
import { FILTERS, FILTER_IDS, clampFilter, filterSwatch, runFilter } from './fxEb5FilterLib'

const FRAME_ID = 'fx-eb5-paintframe'
const BEAT_ID = 'fx-eb5-filterbeat'
const FILTER_OPTS: Array<[string, string]> = FILTERS.map(([id, name, from]) => [id, `${name}（${from === '新' ? '新' : from}）`])

/** 两个效果共用的框 / 刷边参数 */
const frameParams = () => [
  R('x', '框中心 x（占画面宽）', 'look', 0, 1, 0.01, 0.5),
  R('y', '框中心 y（占画面高）', 'look', 0, 1, 0.01, 0.53),
  R('w', '框宽（占画面宽，0 = 自动：竖屏 0.5 / 横屏 0.34）', 'look', 0, 1, 0.01, 0),
  R('h', '框高（占画面高，0 = 自动：竖屏 0.5 / 横屏 0.62）', 'look', 0, 1, 0.01, 0),
  R('tilt', '框歪一点（度）', 'look', -12, 12, 0.5, 0),
  R('rough', '刷边毛糙程度', 'look', 0, 2, 0.05, 1),
  R('boil', '刷边抖动（每秒换几次笔触，0 = 不动）', 'anim', 0, 12, 1, 0),
  R('shadow', '框的投影', 'look', 0, 1, 0.05, 0),
  R('seed', '笔触样子（换个数换一套）', 'look', 0, 99, 1, 7),
  Sel('enter', '入场', 'anim', 'paint', [
    ['paint', '一行行刷出来（默认）'],
    ['pop', '弹出来'],
    ['cut', '直接出现']
  ]),
  sec(R('inSec', '入场用多久', 'anim', 0, 3, 0.05, 0.7)),
  sec(R('outSec', '出场（倒着擦掉）用多久，0 = 直接消失', 'anim', 0, 3, 0.05, 0))
]

export const EB5FILTER_EFFECT_ASSETS: Eb3EffectDef[] = [
  {
    id: FRAME_ID,
    name: '涂抹滤镜框（画面中间一块手绘涂抹边的矩形，框里的画面换成一种滤镜：平涂插画 / 像素画 / 热成像 / 网点 / 点阵屏…；加在画面上方一条轨）',
    category: 'eb3',
    durationFrames: 150,
    params: [
      Sel('filter', '框里的滤镜', 'look', 'paint', FILTER_OPTS),
      ...frameParams()
    ]
  },
  {
    id: BEAT_ID,
    name: '卡点换滤镜（同一个涂抹框或整屏，踩着拍点一下换一种滤镜：框弹一下、闪一下白、刷边重刷；加在画面上方一条轨）',
    category: 'eb3',
    durationFrames: 240,
    params: [
      T('filters', `轮着换的滤镜（逗号分隔，按顺序）：${FILTER_IDS.join(' / ')}`, DEFAULT_BEAT_FILTERS),
      T('cuts', '换滤镜的时刻（相对效果条的秒，逗号分隔；工具按拍点写；空 = 每 rate 秒换一次）', ''),
      sec(R('rate', '没写 cuts 时多久换一次', 'anim', 0.1, 4, 0.05, 0.5)),
      Sel('area', '滤镜在哪', 'look', 'frame', [
        ['frame', '涂抹框里（默认）'],
        ['full', '整屏']
      ]),
      R('punch', '换的时候框弹一下', 'anim', 0, 1, 0.05, 0.5),
      R('flash', '换的时候闪白', 'anim', 0, 1, 0.05, 0.3),
      B('reseed', '每换一次重刷一遍刷边', 'anim', true),
      R('jump', '换的时候框跳位置', 'anim', 0, 1, 0.05, 0),
      ...frameParams()
    ]
  }
]
export const EB5FILTER_IDS: ReadonlySet<string> = new Set(EB5FILTER_EFFECT_ASSETS.map((d) => d.id))

// ── 框的位置 ─────────────────────────────────────────────────────────

function frameBox(v: MotionValues, W: number, H: number, land: boolean, S: number, jump: Box | null): Box {
  const fw = wnum(v, 'w', 0) || (land ? 0.34 : 0.5)
  const fh = wnum(v, 'h', 0) || (land ? 0.62 : 0.5)
  let w = clamp(fw, 0.08, 1) * W
  let h = clamp(fh, 0.08, 1) * H
  let cx = clamp(wnum(v, 'x', 0.5), 0, 1) * W
  let cy = clamp(wnum(v, 'y', 0.53), 0, 1) * H
  if (jump) {
    cx += jump.x
    cy += jump.y
    w *= jump.w
    h *= jump.h
  }
  // 框（连刷边）不出画
  const m = S * 0.04
  w = Math.min(w, W - m * 2)
  h = Math.min(h, H - m * 2)
  cx = clamp(cx, w / 2 + m, W - w / 2 - m)
  cy = clamp(cy, h / 2 + m, H - h / 2 - m)
  return { x: cx - w / 2, y: cy - h / 2, w, h }
}

// ── 刷边遮罩：横着一行行刷，刷子收尾拉丝、上下边起伏 ────────────────────

type Mask = { key: string; c: HTMLCanvasElement }
const maskCache: Mask[] = []
/**
 * 遮罩画布尺寸 = 框 + 四周 m 的余量；p = 刷了多少（0..1，一行行从上往下、每行从左往右）。
 * p = 1 的结果按 key 缓存（换框大小 / 种子 / 毛糙才重画）。
 */
function brushMask(iw: number, ih: number, m: number, S: number, seed: number, rough: number, p: number, slot: string): HTMLCanvasElement | null {
  const W = Math.max(4, Math.round(iw + m * 2))
  const H = Math.max(4, Math.round(ih + m * 2))
  const full = p >= 0.999
  const key = `${W}x${H}|${seed}|${rough.toFixed(2)}`
  if (full) {
    const hit = maskCache.find((x) => x.key === key)
    if (hit) return hit.c
  }
  let c: HTMLCanvasElement
  if (full) {
    c = document.createElement('canvas')
    c.width = W
    c.height = H
  } else {
    const l = layer(`eb5-mask-${slot}`, W, H)
    if (!l) return null
    c = l.c
  }
  const g = c.getContext('2d')
  if (!g) return null
  g.setTransform(1, 0, 0, 1, 0, 0)
  g.clearRect(0, 0, W, H)
  g.strokeStyle = '#fff'
  g.lineCap = 'round'
  const rnd = (n: number): number => hash(seed * 13.17 + n * 0.731)
  const rows = clamp(Math.round(ih / (S * 0.055)), 5, 20)
  const pitch = ih / rows
  const th = pitch * 1.5
  const rk = clamp(rough, 0, 2)
  for (let r = 0; r < rows; r += 1) {
    // 这一行什么时候刷：从上往下排，每行用 0.3 的进度
    const rp = clamp01((p - (r / rows) * 0.7) / 0.3)
    if (rp <= 0) continue
    const ease = 1 - (1 - rp) ** 2
    const yc = m + (r + 0.5) * pitch
    const outer = r === 0 ? -1 : r === rows - 1 ? 1 : 0
    // 起笔、收笔：左边比较齐，右边拉丝
    const x0 = m + (rnd(r * 3.1) - 0.5) * m * 0.5 * rk
    const x1 = m + iw + (rnd(r * 5.7) - 0.4) * m * 0.7 * rk
    const nb = clamp(Math.round(th / Math.max(1.4, S * 0.0022)), 10, 60)
    const lw = (th / nb) * 1.75
    g.lineWidth = lw
    // 低频起伏：这一行整体上下波一点（上下边就不是直线）
    const amp = pitch * 0.16 * rk
    const ph = rnd(r * 9.3) * 6.28
    const freq = (Math.PI * 2) / Math.max(40, iw * (0.35 + rnd(r * 2.2) * 0.4))
    for (let b = 0; b < nb; b += 1) {
      const fb = b / (nb - 1)
      const y = yc - th / 2 + fb * th
      // 最外面那几根毛：上边那一行的上沿、下边那一行的下沿 —— 断断续续
      const edgeSide = outer === -1 ? 1 - fb : outer === 1 ? fb : 0
      const dry = edgeSide > 0.7 ? (edgeSide - 0.7) / 0.3 : 0
      const sx = x0 + rnd(r * 31 + b * 1.7) * m * 0.35 * rk
      let ex = x1 - rnd(r * 17 + b * 2.9) ** 2 * m * 1.3 * rk
      // 少数几根拉得很长（刷子收尾的丝）
      if (rnd(r * 7 + b * 3.3) > 0.88) ex += rnd(r * 11 + b * 5.1) * m * 0.9 * rk
      const end = sx + (ex - sx) * ease
      if (end <= sx + 1) continue
      const seg = Math.max(6, th * 0.55)
      g.beginPath()
      let pen = false
      for (let x = sx; x < end; x += seg) {
        const xb = Math.min(end, x + seg)
        const u = (x - sx) / Math.max(1, ex - sx)
        // 越靠收笔越干：断开的机会越大；外沿那几根本来就干
        const gap = (u > 0.78 ? (u - 0.78) * 1.6 : 0) + dry * 0.55
        const skip = rnd(r * 101 + b * 13.7 + Math.floor(x / seg) * 3.9) < gap
        const ya = y + Math.sin(x * freq + ph) * amp + (rnd(r * 3 + b) - 0.5) * pitch * 0.06
        const yb = y + Math.sin(xb * freq + ph) * amp + (rnd(r * 3 + b) - 0.5) * pitch * 0.06
        if (skip) {
          pen = false
          continue
        }
        if (!pen) g.moveTo(x, ya)
        g.lineTo(xb, yb)
        pen = true
      }
      g.stroke()
    }
  }
  if (full) {
    maskCache.push({ key, c })
    while (maskCache.length > 10) maskCache.shift()
  }
  return c
}

// ── 画一帧框 ─────────────────────────────────────────────────────────

type Look = { filter: string; box: Box; seed: number; paint: number; scale: number; alpha: number; flash: number; flashColor?: string }

function drawFrame(ctx: Ctx, snap: HTMLCanvasElement, W: number, H: number, S: number, t: number, key: string, v: MotionValues, L: Look, slot: string): void {
  const rough = clamp(wnum(v, 'rough', 1), 0, 2)
  const m = S * 0.035 * Math.max(0.35, rough)
  const b = L.box
  // 源上取框 + 余量那一块（夹在画面里）
  const rx = Math.max(0, b.x - m)
  const ry = Math.max(0, b.y - m)
  const rw = Math.min(W, b.x + b.w + m) - rx
  const rh = Math.min(H, b.y + b.h + m) - ry
  if (rw < 8 || rh < 8 || L.paint <= 0 || L.alpha <= 0.01) return
  const f = runFilter(L.filter, snap, rx, ry, rw, rh, rw, rh, { t, S, key })
  const mask = brushMask(b.w, b.h, m, S, L.seed, rough, L.paint, slot)
  const comp = layer(`eb5-comp-${slot}`, Math.round(rw), Math.round(rh))
  if (!comp || !mask) return
  const g = comp.g
  if (f) {
    g.drawImage(f, 0, 0, comp.c.width, comp.c.height)
    // 只留下面那层画面有的地方（竖屏里放横屏素材时上下是空的，滤镜别把空处也涂上颜色）
    g.globalCompositeOperation = 'destination-in'
    g.drawImage(snap, rx, ry, rw, rh, 0, 0, comp.c.width, comp.c.height)
    g.globalCompositeOperation = 'source-over'
  } else g.drawImage(snap, rx, ry, rw, rh, 0, 0, comp.c.width, comp.c.height)
  if (L.flash > 0.01) {
    g.globalAlpha = clamp01(L.flash)
    g.globalCompositeOperation = 'source-atop'
    g.fillStyle = L.flashColor ?? '#fff'
    g.fillRect(0, 0, comp.c.width, comp.c.height)
    g.globalCompositeOperation = 'source-over'
    g.globalAlpha = 1
  }
  // 遮罩：mask 的 (0,0) 对着 b.x - m
  g.globalCompositeOperation = 'destination-in'
  g.drawImage(mask, b.x - m - rx, b.y - m - ry)
  g.globalCompositeOperation = 'source-over'
  const tilt = (wnum(v, 'tilt', 0) * Math.PI) / 180
  const shadow = clamp01(wnum(v, 'shadow', 0))
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalAlpha = L.alpha
  const cx = b.x + b.w / 2
  const cy = b.y + b.h / 2
  ctx.translate(cx, cy)
  if (tilt) ctx.rotate(tilt)
  if (Math.abs(L.scale - 1) > 1e-3) ctx.scale(L.scale, L.scale)
  if (shadow > 0.01) {
    ctx.shadowColor = `rgba(0,0,0,${(0.45 * shadow).toFixed(3)})`
    ctx.shadowBlur = S * 0.03 * shadow
    ctx.shadowOffsetY = S * 0.012 * shadow
  }
  ctx.drawImage(comp.c, rx - cx, ry - cy)
  ctx.restore()
}

/** 入场 / 出场：paint = 刷了多少，scale / alpha 给 pop 用 */
function enterExit(v: MotionValues, t: number, dur: number): { paint: number; scale: number; alpha: number } {
  const enter = wstr(v, 'enter', 'paint')
  const inSec = clamp(wnum(v, 'inSec', 0.7), 0, 3)
  const outSec = clamp(wnum(v, 'outSec', 0), 0, 3)
  const kIn = inSec > 0 ? clamp01(t / inSec) : 1
  const kOut = outSec > 0 ? clamp01((dur - t) / outSec) : 1
  let paint = 1
  let scale = 1
  let alpha = 1
  if (enter === 'paint') paint = kIn
  else if (enter === 'pop') {
    const e = 1 - (1 - kIn) ** 3
    scale = 0.82 + 0.18 * e + Math.sin(kIn * Math.PI) * 0.05
    alpha = Math.min(1, kIn * 3)
  }
  // 出场：倒着擦掉
  paint = Math.min(paint, kOut)
  return { paint, scale, alpha }
}

// The source image is captured once. Each pass has its own source clock.
// Moving a filter to another beat preserves its filter, seed and entrance.
function filterPainter(beat: boolean): Eb3Painter {
  return (work, ctx, _box, item, values, tools) => {
    const { W, H, S, land } = frameOf(work)
    const now = timeOf(item)
    const dur = Math.max(.2, item.duration ?? 5)
    const snap = tools.snapshot(beat ? 'eb5-filterbeat' : 'eb5-paintframe', work)
    if (!snap) return
    const parts = new EffectMembers({...values, __sampleCenter:(item.frameSec ?? 0) / 2})
    const current = beat ? beatIndex(values, now) : 0
    const controls = (family: string) => {
      const prefix = 'fb-' + family + '/'
      if (parts.state) return parts.state.items.filter(edit => edit.key.startsWith(prefix))
      return [{ key:prefix+current, time:now }] as ObjectChange[]
    }
    const indexOf = (edit: ObjectChange) => Number(edit.key.slice(edit.key.lastIndexOf('/')+1))
    const edge = parts.first('fb-edge', now)
    const shadow = parts.first('fb-shadow', now)
    let flash = 0, flashColor = '#fff', punch = 0
    if (beat) {
      for (const edit of controls('pulse')) {
        const k = indexOf(edit)
        if (!k) continue
        const hit = clamp01(1 - (edit.time - beatTime(values,k)) / .2)
        punch += clamp01(wnum(values,'punch',.5)) * hit * hit * (edit.size ?? 1) * (edit.alpha ?? 1)
      }
      for (const edit of controls('flash')) {
        const k = indexOf(edit)
        if (!k) continue
        const hit = clamp01(1 - (edit.time - beatTime(values,k)) / .12)
        flash += clamp01(wnum(values,'flash',.3)) * hit * (edit.alpha ?? 1)
        flashColor = edit.tint ?? flashColor
      }
      flash = clamp01(flash)
    }
    for (const edit of controls('look')) {
      if (edit.alpha === 0) continue
      const ci = indexOf(edit)
      const t = edit.time
      const since = t - beatTime(values,ci)
      const filter = edit.filter ? clampFilter(edit.filter) : filterAtIndex(values,ci,beat)
      const baseSeed = Math.round(wnum(values,'seed',7))
      const boil = clamp(Math.round(wnum(values,'boil',0)),0,12)
      const seed = baseSeed + (boolParam(values,'reseed',true) ? ci * 29 : 0) +
        (boil > 0 ? (Math.floor(edge.time * boil) % 3) * 17 : 0)
      const key = item.clipId ?? 'eb5'
      const alpha = clamp01(edit.alpha ?? 1)
      const full = (beat && wstr(values,'area','frame') === 'full') || edge.alpha === 0
      if (full) {
        const f0 = runFilter(filter,snap,0,0,W,H,W,H,{t,S,key})
        const keep = f0 ? layer('eb5-full',W,H) : null
        if (!f0 || !keep) continue
        keep.g.drawImage(f0,0,0,W,H)
        keep.g.globalCompositeOperation = 'destination-in'
        keep.g.drawImage(snap,0,0)
        keep.g.globalCompositeOperation = 'source-over'
        ctx.save()
        ctx.setTransform(1,0,0,1,0,0)
        ctx.globalAlpha *= alpha
        const s = (1 + punch * .05) * (edit.size ?? 1)
        ctx.translate(W / 2 + (edit.x ?? 0) * W, H / 2 + (edit.y ?? 0) * H)
        if (edit.angle) ctx.rotate(edit.angle * Math.PI / 180)
        ctx.scale(s,s)
        ctx.drawImage(keep.c,-W/2,-H/2,W,H)
        if (flash > .01) {
          ctx.globalAlpha = flash * alpha
          ctx.fillStyle = flashColor
          ctx.fillRect(-W/2,-H/2,W,H)
        }
        ctx.restore()
        continue
      }
      const jumpK = clamp01(wnum(values,'jump',0))
      const jump: Box | null = jumpK > 0 && ci > 0
        ? {x:(hash(ci*3.7+baseSeed)-.5)*W*.22*jumpK, y:(hash(ci*5.1+baseSeed)-.5)*H*.16*jumpK,
          w:1+(hash(ci*7.3)-.5)*.3*jumpK, h:1+(hash(ci*9.9)-.5)*.25*jumpK}
        : null
      const v: MotionValues = {
        ...values,
        rough: edge.roughness ?? wnum(values,'rough',1),
        shadow: wnum(values,'shadow',0) * (shadow.alpha ?? 1),
        tilt: wnum(values,'tilt',0) + (edit.angle ?? 0) + (edge.angle ?? 0)
      }
      const box = frameBox(v,W,H,land,S,jump)
      box.x += ((edit.x ?? 0) + (edge.x ?? 0)) * W
      box.y += ((edit.y ?? 0) + (edge.y ?? 0)) * H
      const ee = enterExit(v, edge.time, dur)
      const repaint = boolParam(v,'reseed',true) && ci > 0 ? clamp01(.55 + since/.12) : 1
      drawFrame(ctx,snap,W,H,S,t,key,v,{
        filter,box,seed,flash,flashColor,paint:Math.min(ee.paint,repaint),
        scale:ee.scale * (1+punch*.07) * (edit.size ?? 1) * (edge.size ?? 1),
        alpha:ee.alpha * alpha * (edge.alpha ?? 1)
      },beat ? 'beat' : 'frame')
    }
  }
}

const paintFrame = filterPainter(false)
const paintBeat = filterPainter(true)

export const EB5FILTER_PAINTERS: Record<string, Eb3Painter> = { [FRAME_ID]: paintFrame, [BEAT_ID]: paintBeat }

// ── 面板缩略图：街景色块上一块涂抹边的滤镜框 ──────────────────────────

export function paintEb5FilterThumb(g: Ctx, id: string, width: number, height: number): boolean {
  if (!EB5FILTER_IDS.has(id)) return false
  const W = width
  const H = height
  const S = Math.min(W, H)
  g.save()
  const sky = g.createLinearGradient(0, 0, 0, H)
  sky.addColorStop(0, '#e9dcc4')
  sky.addColorStop(1, '#6b6a66')
  g.fillStyle = sky
  g.fillRect(0, 0, W, H)
  g.fillStyle = '#4b6b3a'
  g.fillRect(0, H * 0.35, W * 0.25, H * 0.4)
  g.fillRect(W * 0.78, H * 0.4, W * 0.22, H * 0.5)
  // 框：风格 2 一色插画，风格 3 拆成三条不同滤镜的色带
  const bx = { x: W * 0.27, y: H * 0.24, w: W * 0.46, h: H * 0.58 }
  const sw = id === BEAT_ID ? ['paint', 'pixel', 'thermal'] : ['paint']
  g.beginPath()
  const rows = 7
  for (let r = 0; r < rows; r += 1) {
    const y = bx.y + (r / rows) * bx.h
    const j = (hash(r * 3.1) - 0.3) * S * 0.04
    g.rect(bx.x + (hash(r * 1.7) - 0.5) * S * 0.02, y, bx.w + j, bx.h / rows + 1)
  }
  g.clip()
  sw.forEach((f, i) => {
    const [a, b2] = filterSwatch(f)
    const x = bx.x + (i / sw.length) * bx.w
    const w = bx.w / sw.length + S * 0.05
    g.fillStyle = a
    g.fillRect(x, bx.y - S * 0.05, w, bx.h + S * 0.1)
    g.fillStyle = b2
    g.fillRect(x, bx.y + bx.h * 0.55, w, bx.h * 0.2)
  })
  g.restore()
  return true
}
