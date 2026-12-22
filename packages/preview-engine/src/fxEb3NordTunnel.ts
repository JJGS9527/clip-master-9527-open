/**
 * 视频效果「多层版式」：第四十三种剪辑风格「橙色隧道」（fx-eb3-nord-tunnel），霓虹海报九色系列的橙色。
 *
 * 黑底 + 一种荧光橙（参考图六月那张：橙色同心圆 + 放射线组成的隧道）：
 * - 背景：橙色同心圆环（越往外越粗、越疏）+ 放射线（细楔形），整体缓慢旋转；圆环一直往外扩散，像往隧道深处飞。
 * - 主画面是中间偏上的一个圆形遮罩（直径约屏宽 66%，粗橙边），按脸取景，不抠像；
 *   圆边外一圈沿圆排的小号信息字跟着转。
 * - 字幕：圆下方一块橙色色块，黑字撑满；换句时色块从中心向两边展开。
 * - 讲到素材：隧道加速（圆环急冲向外），主画面圆缩成中心一点，素材圆从中心弹出来；讲完同样换回。
 * - 重点词：圆外贴一圈橙色环带，黑色大字沿环排满（重点词 · 重点词 · …），一边转一边放大入场，停 hold 秒缩回。
 * - 顶上橙色标题块，最下面一行撑满的橙色大字 + 小号信息字。横屏时圆在左，标题 / 字幕 / 大字排在右栏。
 *
 * 眉头注释不 import 引擎（技能索引自检会把引擎换成桩），元件表照本文件写，改元件时一起改。
 */

import { withCards } from './fxEb3Cards'
import { strParam as wstr, numParam as wnum, type MotionValues } from './motionParams'
import { effectFont } from './effectFonts'
import { type Eb3EffectDef, type Eb3Painter } from './fxEb3'
import { B, C, I, R, T, clamp, clamp01, frameOf, sec, timeOf, type Box, type Ctx, type FxItem, type Pict } from './fxWgKit'
import {
  NORD,
  activeAt,
  autoLines,
  backOut,
  drawCover,
  drawFace,
  faceYOf,
  fillText,
  hash,
  hold3,
  inSecOf,
  infoText,
  isCjk,
  matSpans,
  outCubic,
  smooth,
  subOf,
  tag,
  wordSpans,
  type NordTools
} from './fxEb3Nord'
import { trySubFx } from './fxEb3Subs'

export const EB3NTUN_EFFECT_ASSETS: Eb3EffectDef[] = [
  {
    id: 'fx-eb3-nord-tunnel',
    name: '橙色隧道（整片：黑底荧光橙海报；背景是一直往外飞的同心圆 + 放射线隧道，主画面在中间偏上的圆里，下面橙底黑字字幕；讲到素材隧道加速、圆缩成一点换成素材；重点词沿圆外排成一圈转着放大。加在口播片段上）',
    category: 'eb3',
    durationFrames: 300,
    params: [
      T('title', '顶上色块里的标题', '六月隧道计划'),
      T('foot', '最下面一行撑满的大字', 'JUNI'),
      T('ring', '圆外一圈跟着转的小字（空 = 标题 + 系列名）', ''),
      T('words', '重点词环（「秒 文字」用 | 分隔，停 hold 秒；字前面加 % = 大数字卡（数字/说明）、> = 清单卡（a/b/c）、" = 金句卡、= = 对比卡（左/右））', ''),
      C('color', '主色', NORD.orange),
      R('faceY', '圆里脸的高度位置（× 圆直径）', 'transform', 0.2, 0.6, 0.01, 0.42),
      B('subs', '收时间线上的字幕（橙底黑字放在圆下面）', 'look', true),
      ...Array.from({ length: 6 }, (_, i) => I(i ? `img${i + 1}` : 'img', `素材 ${i + 1}（按素材起点换进圆里）`)),
      sec(R('hold', '一张素材 / 一个重点词停多久', 'anim', 0.8, 12, 0.01, 3)),
      R('spin', '隧道转速 / 飞行速度（倍）', 'anim', 0, 3, 0.05, 1),
      sec(R('swap', '素材换进换出用时', 'anim', 0.3, 1.5, 0.01, 0.6)),
      sec(R('inSec', '开场用时', 'anim', 0.2, 2, 0.01, 0.8))
    ]
  }
]

export const EB3NTUN_IDS: ReadonlySet<string> = new Set(EB3NTUN_EFFECT_ASSETS.map((item) => item.id))

type Lay = { cx: number; cy: number; r: number; band: number; gap: number; title: Box; tinfo: Box; sub: Box; info: Box; foot: Box; panel: Box }

function layoutOf(W: number, H: number, land: boolean): Lay {
  const S = Math.min(W, H)
  if (!land) {
    return {
      cx: W / 2,
      cy: H * 0.355,
      r: W * 0.33,
      band: S * 0.085,
      gap: S * 0.022,
      title: { x: 0, y: H * 0.04, w: W, h: H * 0.075 },
      tinfo: { x: W * 0.04, y: H * 0.122, w: W * 0.92, h: H * 0.018 },
      sub: { x: W * 0.06, y: H * 0.615, w: W * 0.88, h: H * 0.13 },
      info: { x: W * 0.05, y: H * 0.835, w: W * 0.9, h: H * 0.034 },
      foot: { x: W * 0.04, y: H * 0.877, w: W * 0.92, h: H * 0.088 },
      // 底部大字后面垫黑，压住隧道
      panel: { x: 0, y: H * 0.822, w: W, h: H * 0.178 }
    }
  }
  return {
    cx: W * 0.29,
    cy: H * 0.5,
    r: H * 0.3,
    band: S * 0.085,
    gap: S * 0.022,
    title: { x: W * 0.56, y: H * 0.08, w: W * 0.4, h: H * 0.13 },
    tinfo: { x: W * 0.56, y: H * 0.225, w: W * 0.4, h: H * 0.028 },
    sub: { x: W * 0.56, y: H * 0.36, w: W * 0.4, h: H * 0.24 },
    info: { x: W * 0.56, y: H * 0.7, w: W * 0.4, h: H * 0.05 },
    foot: { x: W * 0.56, y: H * 0.78, w: W * 0.4, h: H * 0.14 },
    // 右栏整块垫黑，左边一道橙线
    panel: { x: W * 0.53, y: 0, w: W * 0.47, h: H }
  }
}

/** 沿圆逐字排一串字（字的底朝圆心），按 stretch 横向拉宽，返回这串字占的角度 */
function arcText(ctx: Ctx, text: string, cx: number, cy: number, rad: number, a0: number, px: number, color: string, stretch = 1): number {
  const font = isCjk(text) ? 'heavy' : 'anton'
  ctx.save()
  ctx.font = effectFont(font, px)
  ctx.fillStyle = color
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  let a = a0
  for (const ch of Array.from(text)) {
    const cw = ctx.measureText(ch).width * stretch
    const da = cw / rad
    ctx.save()
    ctx.translate(cx, cy)
    ctx.rotate(a + da / 2)
    ctx.translate(0, -rad)
    ctx.scale(stretch, 1)
    ctx.fillText(ch, 0, 0)
    ctx.restore()
    a += da
  }
  ctx.restore()
  return a - a0
}

/** 一串字 + 分隔符重复几遍正好绕满一圈：返回 [整串, 横向拉伸] */
function ringRun(ctx: Ctx, unit: string, rad: number, px: number): [string, number] {
  const font = isCjk(unit) ? 'heavy' : 'anton'
  ctx.save()
  ctx.font = effectFont(font, px)
  const uw = Math.max(1, ctx.measureText(unit).width)
  ctx.restore()
  const n = Math.max(1, Math.round((Math.PI * 2 * rad) / uw))
  return [unit.repeat(n), (Math.PI * 2 * rad) / (n * uw)]
}

function paintTunnel(work: HTMLCanvasElement, ctx: Ctx, box: Box, item: FxItem, v: MotionValues, tools: NordTools): void {
  const { W, H, S, land } = frameOf(work)
  const t = timeOf(item)
  const snap = tools.snapshot('eb3-nord-tunnel', work)
  if (!snap || typeof document === 'undefined') return
  const col = wstr(v, 'color', NORD.orange) || NORD.orange
  const ink = NORD.black
  const hold = hold3(v)
  const inSec = inSecOf(v)
  const spin = clamp(wnum(v, 'spin', 1), 0, 3)
  const swap = clamp(wnum(v, 'swap', 0.6), 0.2, 3)
  const L = layoutOf(W, H, land)
  const intro = (d: number, len = inSec): number => outCubic(clamp01((t - d) / len))
  const lw = Math.max(1.5, S * 0.003)

  // ── 弹信息卡时给它让位：圆（连同隧道圆心）以圆顶为准缩小（竖屏 ×0.6、横屏 ×0.55），
  //    竖屏字幕块往下挪一点、稍微压扁；卡片放在缩小后的圆和字幕之间（横屏放在圆下面、右栏左边） ──
  {
    const SR = land ? 0.55 : 0.6
    const ck = smooth(clamp01(wnum(v, '__cardK', 0)))
    const top0 = L.cy - L.r
    const r0 = L.r
    // 圆外一圈信息字 + 黑垫大约占这么宽
    const ringPad = S * 0.075
    const y0 = top0 + r0 * SR * 2 + ringPad
    if (land) {
      const x1 = L.panel.x - S * 0.03
      v.__cardSlot = `${W * 0.03},${y0},${Math.max(10, x1 - W * 0.03)},${Math.max(10, H * 0.96 - y0)}`
    } else {
      const subY = H * 0.69
      v.__cardSlot = `${W * 0.06},${y0},${W * 0.88},${Math.max(10, subY - S * 0.04 - y0)}`
    }
    if (ck > 0) {
      L.r = r0 * (1 - (1 - SR) * ck)
      L.cy = top0 + L.r
      if (!land) {
        const U = L.sub
        L.sub = { ...U, y: U.y + (H * 0.69 - U.y) * ck, h: U.h + (H * 0.115 - U.h) * ck }
      }
    }
  }

  // ── 素材换进换出：-1 = 主画面，其余 = 第几张素材 ──
  const mats = matSpans(v, tools, hold)
  const sws: Array<{ t: number; to: number }> = []
  mats.forEach((m, i) => {
    sws.push({ t: m.a, to: i })
    const nx = mats[i + 1]
    if (!nx || nx.a > m.b + 0.05) sws.push({ t: m.b, to: -1 })
  })
  let prev = -1
  let cur = -1
  let at = -Infinity
  for (const e of sws) {
    if (e.t > t) break
    prev = cur
    cur = e.to
    at = e.t
  }
  const u = t - at
  const half = swap / 2
  // 圆里现在画哪个、缩放多少（缩成一点 → 从一点弹出来）
  let show = cur
  let sc = 1
  if (u < half) {
    show = prev
    sc = 1 - smooth(u / half)
  } else if (u < swap) sc = backOut((u - half) / half, 1.4)
  sc *= backOut(clamp01(t / (inSec * 0.9)), 1.2)

  // 隧道飞行量：匀速 + 开场冲一下 + 每次换素材急冲一下
  let phase = t * 0.32 * spin + 1.6 * outCubic(t / Math.max(0.2, inSec * 1.4))
  for (const e of sws) if (e.t <= t) phase += 2.2 * smooth((t - e.t) / (swap * 1.8))
  const rot = t * 0.08 * spin + phase * 0.05

  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalAlpha = 1
  ctx.globalCompositeOperation = 'source-over'
  ctx.fillStyle = ink
  ctx.fillRect(0, 0, W, H)

  // ── 背景隧道 ──
  {
    const { cx, cy } = L
    const rMax = Math.hypot(Math.max(cx, W - cx), Math.max(cy, H - cy)) * 1.05
    const r0 = S * 0.015
    const N = 15
    const fr = phase - Math.floor(phase)
    ctx.save()
    ctx.strokeStyle = col
    ctx.fillStyle = col
    // 放射线：细楔形，内细外宽，每四根一根粗的
    const nRay = 36
    for (let j = 0; j < nRay; j += 1) {
      const a = (j / nRay) * Math.PI * 2 + rot
      const hw = j % 4 === 0 ? 0.011 : 0.0035
      const ri = L.r * 0.8
      ctx.globalAlpha = j % 4 === 0 ? 0.9 : 0.55
      ctx.beginPath()
      ctx.moveTo(cx + Math.cos(a) * ri, cy + Math.sin(a) * ri)
      ctx.lineTo(cx + Math.cos(a - hw) * rMax, cy + Math.sin(a - hw) * rMax)
      ctx.lineTo(cx + Math.cos(a + hw) * rMax, cy + Math.sin(a + hw) * rMax)
      ctx.closePath()
      ctx.fill()
    }
    // 同心圆环：位置 p = 序号 + 飞行量，越往外越粗越疏；有几道是虚线环（反向转）
    for (let i = 0; i < N; i += 1) {
      const p = (i + fr) / N
      const n = i - Math.floor(phase)
      const rr = r0 + (rMax - r0) * p ** 1.9
      ctx.globalAlpha = clamp01(p * 5)
      ctx.lineWidth = S * (0.0015 + 0.03 * p ** 1.6)
      const dashed = hash(n * 3.7) < 0.3
      if (dashed) {
        const seg = (Math.PI * 2 * rr) / 48
        ctx.setLineDash([seg * 0.55, seg * 0.45])
        ctx.lineDashOffset = -rot * rr * 2
      } else ctx.setLineDash([])
      ctx.beginPath()
      ctx.arc(cx, cy, rr, 0, Math.PI * 2)
      ctx.stroke()
    }
    ctx.setLineDash([])
    ctx.restore()
  }

  // ── 主画面 / 素材圆 ──
  const { cx, cy, r } = L
  const bw = S * 0.014
  {
    // 圆外一圈黑垫，把隧道和圆边隔开
    const rs = r * sc
    if (rs > 1) {
      ctx.fillStyle = ink
      ctx.beginPath()
      ctx.arc(cx, cy, rs + bw * 2.2, 0, Math.PI * 2)
      ctx.fill()
      ctx.save()
      ctx.beginPath()
      ctx.arc(cx, cy, rs, 0, Math.PI * 2)
      ctx.clip()
      ctx.translate(cx, cy)
      ctx.scale(sc, sc)
      ctx.translate(-cx, -cy)
      const sq: Box = { x: cx - r, y: cy - r, w: r * 2, h: r * 2 }
      const m = show >= 0 ? mats[show] : undefined
      if (!m) drawFace(ctx, snap, item, box, sq, faceYOf(v))
      else if (m.pict) drawCover(ctx, m.pict as Pict, sq)
      else {
        ctx.fillStyle = ink
        ctx.fillRect(sq.x, sq.y, sq.w, sq.h)
        // 素材画面还拿不到（片段刚开始那一两帧）时先垫主画面
        drawFace(ctx, snap, item, box, sq, faceYOf(v))
      }
      ctx.restore()
      ctx.strokeStyle = col
      ctx.lineWidth = bw * Math.max(0.3, sc)
      ctx.beginPath()
      ctx.arc(cx, cy, rs, 0, Math.PI * 2)
      ctx.stroke()
      ctx.lineWidth = lw * 0.8
      ctx.beginPath()
      ctx.arc(cx, cy, Math.max(0, rs - bw * 1.6), 0, Math.PI * 2)
      ctx.stroke()
      // 素材时在圆里左上角挂个编号
      if (show >= 0 && sc > 0.9) tag(ctx, cx - r * 0.55, cy - r * 0.78, S * 0.026, `CLIP ${String(show + 1).padStart(2, '0')}/${String(mats.length).padStart(2, '0')}`, col, ink)
    } else {
      // 缩成一点的那一下：中心一个橙点
      ctx.fillStyle = col
      ctx.beginPath()
      ctx.arc(cx, cy, S * 0.008, 0, Math.PI * 2)
      ctx.fill()
    }
  }

  // ── 重点词环 / 信息字环 ──
  const words = wordSpans(v, hold)
  const w = activeAt(words, t)
  let wk = 0
  if (w) {
    const kin = backOut(clamp01((t - w.a) / 0.45), 1.3)
    const kout = smooth((t - (w.b - 0.3)) / 0.3)
    wk = clamp01(kin) * (1 - kout)
    const rIn = r + L.gap
    const rOut = rIn + L.band
    const rm = (rIn + rOut) / 2
    const k = 0.55 + 0.45 * kin * (1 - kout)
    const spinA = -(t - w.a) * 0.32 - (1 - clamp01(kin)) * 1.6 + kout * 1.2
    ctx.save()
    ctx.globalAlpha = clamp01(wk * 1.6)
    ctx.translate(cx, cy)
    ctx.scale(k, k)
    ctx.translate(-cx, -cy)
    // 橙色环带
    ctx.fillStyle = col
    ctx.beginPath()
    ctx.arc(cx, cy, rOut, 0, Math.PI * 2)
    ctx.arc(cx, cy, rIn, 0, Math.PI * 2, true)
    ctx.fill('evenodd')
    // 黑字绕满一圈
    const px = L.band * 0.8
    const [run, st] = ringRun(ctx, `${w.text} · `, rm, px)
    arcText(ctx, run, cx, cy, rm, spinA, px, ink, st)
    ctx.restore()
    // 入场那一下整屏橙闪
    const fl = 1 - clamp01((t - w.a) / 0.14)
    if (fl > 0) {
      ctx.save()
      ctx.globalAlpha = fl * 0.35
      ctx.fillStyle = col
      ctx.fillRect(0, 0, W, H)
      ctx.restore()
    }
  }
  if (wk < 0.99 && sc > 0.6) {
    const k = intro(0.3, inSec * 0.8) * (1 - wk)
    if (k > 0.01) {
      const px = S * 0.02
      const rr = r * sc + bw * 2.2 + px * 0.9
      const unit = (wstr(v, 'ring', '').trim() || `${wstr(v, 'title', '六月隧道计划').trim()} · NORD SERIES 06 · ${String(mats.length).padStart(2, '0')} CLIPS`) + ' · '
      const [run, st] = ringRun(ctx, unit, rr, px)
      ctx.save()
      ctx.globalAlpha = k
      // 字后面一圈黑，免得和隧道纹搅在一起
      ctx.strokeStyle = ink
      ctx.lineWidth = px * 1.5
      ctx.beginPath()
      ctx.arc(cx, cy, rr, 0, Math.PI * 2)
      ctx.stroke()
      arcText(ctx, run, cx, cy, rr, -t * 0.22 * Math.max(0.3, spin), px, col, st)
      ctx.restore()
    }
  }

  // ── 右栏 / 底部垫黑 ──
  {
    const k = intro(0.15, inSec * 0.6)
    const P = L.panel
    ctx.save()
    ctx.globalAlpha = k
    ctx.fillStyle = ink
    ctx.fillRect(P.x, P.y, P.w, P.h)
    ctx.fillStyle = col
    if (land) ctx.fillRect(P.x, P.y, lw * 1.6, P.h)
    else ctx.fillRect(P.x, P.y, P.w, lw * 1.6)
    ctx.restore()
  }

  // ── 字幕：橙色色块从中心向两边展开 ──
  {
    const sub = subOf(v, item, t)
    const U = L.sub
    const k = intro(0.3, 0.4)
    if (k > 0.01) {
      ctx.save()
      ctx.globalAlpha = k
      // 没字时只留一道细框
      ctx.fillStyle = ink
      ctx.fillRect(U.x, U.y, U.w, U.h)
      ctx.strokeStyle = col
      ctx.lineWidth = lw
      ctx.strokeRect(U.x, U.y, U.w, U.h)
      // 选了字幕动画：照它画在字幕框里（每行一块橙底），原来展开的色块字幕不画
      const fxDone = trySubFx(ctx, v, { x: U.x + U.h * 0.1, y: U.y, w: U.w - U.h * 0.2, h: U.h }, { fg: ink, hl: '#ffffff', pill: col, family: isCjk(sub.plain) ? 'heavy' : 'anton', size: U.h * 0.26 })
      if (!fxDone && sub.plain) {
        const e = outCubic(clamp01(sub.at / 0.28))
        const ww = U.w * e
        const r2: Box = { x: U.x + (U.w - ww) / 2, y: U.y, w: ww, h: U.h }
        ctx.beginPath()
        ctx.rect(r2.x, r2.y, r2.w, r2.h)
        ctx.clip()
        ctx.fillStyle = col
        ctx.fillRect(r2.x, r2.y, r2.w, r2.h)
        const lines = autoLines(sub.plain, land ? 6 : 8, 3)
        const pad = U.h * 0.1
        const lh = (U.h - pad * 2) / Math.max(lines.length, 2)
        const y0 = U.y + pad + (U.h - pad * 2 - lh * lines.length) / 2
        lines.forEach((ln, i) => fillText(ctx, ln, { x: U.x + pad, y: y0 + i * lh + lh * 0.05, w: U.w - pad * 2, h: lh * 0.9 }, ink, { maxStretch: 1.3, minSqueeze: 0.45 }))
      }
      ctx.restore()
      if (k > 0.9) tag(ctx, U.x, U.y - S * 0.03, S * 0.024, `ON AIR · ${String(Math.floor(t / 60)).padStart(2, '0')}:${String(Math.floor(t % 60)).padStart(2, '0')}`, col, ink)
    }
  }

  // ── 顶上标题色块 + 底下大字 ──
  {
    const k = intro(0.05, inSec * 0.6)
    const Tt = L.title
    const tw = Tt.w * k
    ctx.fillStyle = col
    ctx.fillRect(Tt.x + (Tt.w - tw) / 2, Tt.y, tw, Tt.h)
    if (k > 0.5) {
      ctx.save()
      ctx.beginPath()
      ctx.rect(Tt.x + (Tt.w - tw) / 2, Tt.y, tw, Tt.h)
      ctx.clip()
      fillText(ctx, wstr(v, 'title', '六月隧道计划').trim(), { x: Tt.x + S * 0.03, y: Tt.y + Tt.h * 0.12, w: Tt.w - S * 0.06, h: Tt.h * 0.76 }, ink, { maxStretch: 1.4 })
      ctx.restore()
      infoText(ctx, L.tinfo, col, 61, 1, `NORD SERIES · 06 · TUNNEL · ${String(mats.length).padStart(2, '0')} CLIPS · ${String(words.length).padStart(2, '0')} WORDS`)
    }
    const f = intro(0.25, inSec * 0.6)
    if (f > 0.01) {
      ctx.save()
      ctx.globalAlpha = f
      infoText(ctx, L.info, col, 67, 2)
      fillText(ctx, wstr(v, 'foot', 'JUNI').trim(), L.foot, col, { maxStretch: 1.7 })
      ctx.restore()
    }
  }
  ctx.restore()
}

export const EB3NTUN_PAINTERS: Record<string, Eb3Painter> = {
  'fx-eb3-nord-tunnel': withCards(paintTunnel, { paper: '#1a0f08', fg: '#ffffff', accent: '#ff7a1a' }, 'words')
}

/** 效果面板缩略图：黑底 + 橙色同心圆隧道 + 中间圆 + 下面橙块 */
export function paintEb3NordTunnelThumb(ctx: Ctx, id: string, width: number, height: number): boolean {
  if (!EB3NTUN_IDS.has(id)) return false
  const W = width
  const H = height
  const S = Math.min(W, H)
  const cx = W / 2
  const cy = H * 0.42
  ctx.save()
  ctx.fillStyle = NORD.black
  ctx.fillRect(0, 0, W, H)
  ctx.strokeStyle = NORD.orange
  for (let i = 1; i <= 6; i += 1) {
    const p = i / 6
    ctx.lineWidth = Math.max(1, S * (0.006 + 0.03 * p * p))
    ctx.beginPath()
    ctx.arc(cx, cy, S * 0.22 + S * 0.55 * p * p, 0, Math.PI * 2)
    ctx.stroke()
  }
  ctx.fillStyle = NORD.black
  ctx.beginPath()
  ctx.arc(cx, cy, S * 0.25, 0, Math.PI * 2)
  ctx.fill()
  ctx.lineWidth = Math.max(1.5, S * 0.03)
  ctx.beginPath()
  ctx.arc(cx, cy, S * 0.21, 0, Math.PI * 2)
  ctx.stroke()
  ctx.fillStyle = NORD.orange
  ctx.fillRect(W * 0.12, H * 0.76, W * 0.76, H * 0.13)
  ctx.restore()
  return true
}
