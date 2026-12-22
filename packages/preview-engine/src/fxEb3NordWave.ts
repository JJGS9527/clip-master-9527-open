/**
 * 视频效果「多层版式」：第四十种剪辑风格「青色水纹」（fx-eb3-nord-wave），霓虹海报九色系列的天蓝色。
 *
 * 黑底 + 一种天蓝（参考图七月那张：黑底上天蓝色的水面焦散网纹）：
 * - 背景：动态的水面焦散网纹（天蓝细亮线在黑底上流动）。在约 1/7 分辨率的小离屏画布上逐像素算，
 *   再放大并轻微模糊铺满（性能：竖屏 1080 下每帧只算约 4 万个点）。
 * - 顶上一条天蓝色块，里面窄粗黑字标题撑满；下面两行小号天蓝信息字。
 * - 主画面在居中的矩形遮罩里（按脸取景，不抠像），细天蓝框；框的四个角外面各一行小号信息字（左上频道、右上走动的时间码等）。
 * - 字幕：主画面下方黑底、天蓝描边的框里天蓝撑满字；换句时字像从水里浮上来：
 *   横向切成几十段，每段按正弦上下错开，从下往上浮起，错开逐渐归零。
 * - 讲到素材：主画面窗里先出现越来越强的水波扭曲（横条按正弦左右错开 + 天蓝泛光），扭到最强时换成素材，再慢慢平静；
 *   讲完同样扭回主画面。两张素材首尾相接时直接从这张扭到下一张。
 * - 重点词：焦散网纹突然变亮变密，主画面里脸下方浮起一行天蓝撑满大字（带水波扭曲、后面垫半透明黑带），
 *   停 hold 秒沉回水线下面。
 * - 最下面一行撑满的天蓝大字。
 * - 开场：网纹淡入，主画面从中线上下展开，标题色块从左擦出。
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
  canvasOf,
  drawCover,
  drawFace,
  faceIn,
  faceYOf,
  fillText,
  hold3,
  inSecOf,
  infoText,
  isCjk,
  matSpans,
  outCubic,
  subOf,
  wordSpans,
  type NordTools,
  type Span
} from './fxEb3Nord'
import { trySubFx } from './fxEb3Subs'

export const EB3NWAVE_EFFECT_ASSETS: Eb3EffectDef[] = [
  {
    id: 'fx-eb3-nord-wave',
    name: '青色水纹（整片：黑底天蓝海报；背景是流动的水面焦散网纹；居中矩形主画面，四角小号信息字；字幕在下方描边框里像水面一样波动着浮出；讲素材时画面水波扭曲到最强换成素材；重点词时网纹变亮变密、脸下方浮起一行大字。加在口播片段上）',
    category: 'eb3',
    durationFrames: 300,
    params: [
      T('title', '顶上色块里的标题', '本期好物清单'),
      T('foot', '最下面一行撑满的大字', 'JULI'),
      T('kicker', '主画面左上角的小号信息字', 'CH-07 · LIVE'),
      T('words', '重点词（「秒 文字」用 | 分隔，停 hold 秒；字前面加 % = 大数字卡（数字/说明）、> = 清单卡（a/b/c）、" = 金句卡、= = 对比卡（左/右））', ''),
      C('color', '主色', NORD.cyan),
      R('faceY', '主画面里脸的高度位置（× 框高）', 'transform', 0.2, 0.6, 0.01, 0.36),
      B('subs', '收时间线上的字幕（主画面下方描边框里的天蓝字）', 'look', true),
      ...Array.from({ length: 6 }, (_, i) => I(i ? `img${i + 1}` : 'img', `素材 ${i + 1}（主画面扭曲后换成它，按素材起点）`)),
      R('density', '水纹网格密度', 'look', 0.5, 2, 0.01, 1),
      R('glow', '水纹亮度', 'look', 0.2, 2, 0.01, 1),
      R('ripple', '换素材时水波扭曲强度', 'anim', 0, 1.5, 0.01, 0.8),
      sec(R('hold', '一张素材 / 一个重点词停多久', 'anim', 0.8, 12, 0.01, 3)),
      sec(R('inSec', '开场用时', 'anim', 0.2, 2, 0.01, 0.8))
    ]
  }
]

export const EB3NWAVE_IDS: ReadonlySet<string> = new Set(EB3NWAVE_EFFECT_ASSETS.map((item) => item.id))

function rgbOf(hex: string): [number, number, number] {
  const m = /^#?([0-9a-f]{6}|[0-9a-f]{3})$/i.exec(hex.trim())
  if (!m) return [56, 198, 244]
  const s = m[1].length === 3 ? m[1].replace(/./g, (c) => c + c) : m[1]
  return [parseInt(s.slice(0, 2), 16), parseInt(s.slice(2, 4), 16), parseInt(s.slice(4, 6), 16)]
}

// ── 水面焦散：小画布逐像素算 ──────────────────────────────────────────

const imgMemo = new Map<string, ImageData>()

/**
 * 焦散网纹（经典的迭代扭曲公式：几次 sin/cos 互相扭曲坐标，再取 1/距离 叠出细亮线）。
 * scale = 横向铺几个网格单位，gain = 亮度。
 */
function paintCaustics(c: HTMLCanvasElement, time: number, scale: number, gain: number, rgb: [number, number, number]): void {
  const g = c.getContext('2d')
  if (!g) return
  const w = c.width
  const h = c.height
  const key = `${w}x${h}`
  let img = imgMemo.get(key)
  if (!img) {
    if (imgMemo.size > 4) imgMemo.clear()
    img = g.createImageData(w, h)
    imgMemo.set(key, img)
  }
  const d = img.data
  const TAU = Math.PI * 2
  const inten = 0.005
  const ITER = 4
  const tt = [0, 1, 2, 3].map((n) => time * (1 - 3.5 / (n + 1)))
  const [cr, cg, cb] = rgb
  let o = 0
  for (let y = 0; y < h; y += 1) {
    const py = (y / w) * scale * TAU - 250
    for (let x = 0; x < w; x += 1) {
      const px = (x / w) * scale * TAU - 250
      let ix = px
      let iy = py
      let s = 1
      for (let n = 0; n < ITER; n += 1) {
        const q = tt[n]
        const nx = px + Math.cos(q - ix) + Math.sin(q + iy)
        const ny = py + Math.sin(q - iy) + Math.cos(q + ix)
        ix = nx
        iy = ny
        const a = (px * inten) / (Math.sin(ix + q) || 1e-4)
        const b = (py * inten) / (Math.cos(iy + q) || 1e-4)
        s += 1 / Math.sqrt(a * a + b * b)
      }
      s /= ITER
      let k = 1.17 - Math.pow(s, 1.4)
      k = Math.abs(k)
      k = k * k
      k = k * k
      k = clamp01(k * k * gain)
      d[o] = 11 + (cr - 11) * k
      d[o + 1] = 11 + (cg - 11) * k
      d[o + 2] = 12 + (cb - 12) * k
      d[o + 3] = 255
      o += 4
    }
  }
  g.putImageData(img, 0, 0)
}

type Lay = { title: Box; info: Box; main: Box; sub: Box; foot: Box; side: Box | null; ch: number }

function layoutOf(W: number, H: number, land: boolean): Lay {
  if (!land) {
    return {
      title: { x: W * 0.06, y: H * 0.035, w: W * 0.88, h: H * 0.075 },
      info: { x: W * 0.06, y: H * 0.118, w: W * 0.62, h: H * 0.03 },
      main: { x: W * 0.08, y: H * 0.18, w: W * 0.84, h: H * 0.49 },
      sub: { x: W * 0.08, y: H * 0.71, w: W * 0.84, h: H * 0.12 },
      foot: { x: W * 0.06, y: H * 0.855, w: W * 0.88, h: H * 0.11 },
      side: null,
      ch: H * 0.015
    }
  }
  return {
    title: { x: W * 0.03, y: H * 0.1, w: W * 0.17, h: H * 0.11 },
    info: { x: W * 0.03, y: H * 0.24, w: W * 0.17, h: H * 0.06 },
    main: { x: W * 0.23, y: H * 0.1, w: W * 0.54, h: H * 0.6 },
    sub: { x: W * 0.23, y: H * 0.78, w: W * 0.54, h: H * 0.16 },
    foot: { x: W * 0.03, y: H * 0.64, w: W * 0.17, h: H * 0.3 },
    side: { x: W * 0.8, y: H * 0.1, w: W * 0.17, h: H * 0.2 },
    ch: H * 0.026
  }
}

/** 0 → 1 → 0 的鼓包（u 在 0..1 外为 0） */
const bump = (u: number): number => (u <= 0 || u >= 1 ? 0 : Math.sin(u * Math.PI) ** 1.5)

/** 把一张画（src 的 sw×sh 区域）按竖条上下错开画到 (x,y)：每条错开 offOf(列号) */
function drawColumns(ctx: Ctx, src: HTMLCanvasElement, x: number, y: number, n: number, offOf: (c: number) => number): void {
  const w = src.width
  const h = src.height
  const cw = w / n
  for (let c = 0; c < n; c += 1) ctx.drawImage(src, c * cw, 0, cw, h, x + c * cw, y + offOf(c), cw + 0.6, h)
}

function paintWave(work: HTMLCanvasElement, ctx: Ctx, box: Box, item: FxItem, v: MotionValues, tools: NordTools): void {
  const { W, H, S, land } = frameOf(work)
  const t = timeOf(item)
  const snap = tools.snapshot('eb3-nord-wave', work)
  if (!snap || typeof document === 'undefined') return
  const col = wstr(v, 'color', NORD.cyan) || NORD.cyan
  const rgb = rgbOf(col)
  const ink = NORD.black
  const hold = hold3(v)
  const inSec = inSecOf(v)
  const faceY = faceYOf(v)
  const density = clamp(wnum(v, 'density', 1), 0.2, 4)
  const glow = clamp(wnum(v, 'glow', 1), 0, 4)
  const ripple = clamp(wnum(v, 'ripple', 0.8), 0, 3)
  const L = layoutOf(W, H, land)
  // 信息卡：主画面窗下沿往上收（顶边不动，按脸重新取景），窗下面到字幕框之间空出来放卡片；__cardK = 0 时窗照原样
  // 横屏：窗本来就扁，再收高度卡片只剩一条缝；改成窗右沿往左收（左边不动），右边整列给卡片
  const CARD_CUT = land ? 0.55 : 0.42
  const cardK = outCubic(clamp01(wnum(v, '__cardK', 0)))
  const M: Box = cardK <= 0 ? L.main : land ? { ...L.main, w: L.main.w * (1 - CARD_CUT * cardK) } : { ...L.main, h: L.main.h * (1 - CARD_CUT * cardK) }
  if (cardK > 0 && land) {
    // 卡片区一直伸到右边那栏（那栏只有装饰小字，可以压），卡片才够大
    const sx = L.main.x + L.main.w * (1 - CARD_CUT) + L.ch
    const ex = L.side ? L.side.x + L.side.w : L.main.x + L.main.w
    v.__cardSlot = `${sx},${L.main.y + L.ch},${ex - sx},${L.main.h - L.ch * 2}`
  } else if (cardK > 0) {
    // 按收到底以后的窗算（卡片不跟着收窗动画跑）；下面让出角标那一行
    const sy = L.main.y + L.main.h * (1 - CARD_CUT) + L.ch * 2
    v.__cardSlot = `${L.main.x},${sy},${L.main.w},${Math.max(0, L.sub.y - L.ch * 0.8 - sy)}`
  }
  const lw = Math.max(1.5, S * 0.003)
  const intro = (d: number, len = inSec): number => outCubic(clamp01((t - d) / len))

  // ── 重点词（网纹变亮变密用） ──
  const words = wordSpans(v, hold)
  const word = activeAt(words, t) ?? [...words].reverse().find((w) => t >= w.b && t < w.b + 0.6)
  let boost = 0
  if (word) boost = outCubic((t - word.a) / 0.3) * (1 - (t < word.b ? 0 : outCubic((t - word.b) / 0.5)))

  // ── 素材：切换事件（扭到最强时换内容） ──
  const mats = matSpans(v, tools, hold)
  type Ev = { e: number; to: Span | null }
  const evs: Ev[] = []
  mats.forEach((m, i) => {
    evs.push({ e: m.a, to: m })
    const nx = mats[i + 1]
    if (!nx || nx.a > m.b + 0.05) evs.push({ e: m.b, to: null })
  })
  const dur = 0.9
  let content: Span | null = null
  let amp = 0
  for (const ev of evs) {
    // 素材起点就开始扭，扭到一半（最强）换内容
    if (ev.e + dur / 2 <= t) content = ev.to
    amp = Math.max(amp, bump((t - ev.e) / dur))
  }

  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalAlpha = 1
  ctx.globalCompositeOperation = 'source-over'
  ctx.fillStyle = ink
  ctx.fillRect(0, 0, W, H)

  // ── 背景焦散网纹 ──
  {
    const cw = Math.round(clamp(W / 7, 48, 150))
    const chh = Math.round((cw * H) / W)
    const cv = canvasOf('eb3-nord-wave-caustic', cw, chh)
    if (cv) {
      const scale = (land ? 2.4 : 1.5) * density * (1 + 0.6 * boost)
      paintCaustics(cv, t * 0.45 + 23, scale, glow * (0.85 + 1.3 * boost), rgb)
      ctx.save()
      ctx.globalAlpha = intro(0, inSec * 1.2)
      ctx.imageSmoothingEnabled = true
      ctx.imageSmoothingQuality = 'high'
      ctx.filter = `blur(${Math.max(0.5, S * 0.0018).toFixed(2)}px)`
      ctx.drawImage(cv, 0, 0, W, H)
      ctx.filter = 'none'
      ctx.restore()
    }
  }

  // ── 主画面窗 ──
  {
    const k = intro(0.1, inSec * 0.7)
    const hh = M.h * k
    const r: Box = { x: M.x, y: M.y + (M.h - hh) / 2, w: M.w, h: hh }
    const win = canvasOf('eb3-nord-wave-win', M.w, M.h)
    if (hh > 2 && win) {
      const g = win.getContext('2d')
      if (g) {
        const wb: Box = { x: 0, y: 0, w: win.width, h: win.height }
        g.setTransform(1, 0, 0, 1, 0, 0)
        g.globalAlpha = 1
        g.globalCompositeOperation = 'source-over'
        g.fillStyle = ink
        g.fillRect(0, 0, wb.w, wb.h)
        if (content) {
          const p: Pict | null = content.pict
          if (p) drawCover(g, p, wb)
          // 素材画面还拿不到（片段刚开始那一两帧）时先垫主画面
          else drawFace(g, snap, item, box, wb, faceY)
        } else drawFace(g, snap, item, box, wb, faceY)
      }
      ctx.save()
      ctx.beginPath()
      ctx.rect(r.x, r.y, r.w, r.h)
      ctx.clip()
      ctx.fillStyle = ink
      ctx.fillRect(r.x, r.y, r.w, r.h)
      const A = amp * ripple * M.w * 0.13
      if (A < 0.5) ctx.drawImage(win, M.x, M.y, M.w, M.h)
      else {
        // 横条按正弦左右错开（两组频率叠一起，像水面），越扭越强
        const rows = 64
        const rh = M.h / rows
        const sh = win.height / rows
        for (let i = 0; i < rows; i += 1) {
          const dx = A * Math.sin(i * 0.42 + t * 13) + A * 0.5 * Math.sin(i * 0.13 - t * 7)
          ctx.drawImage(win, 0, i * sh, win.width, sh, M.x + dx, M.y + i * rh, M.w, rh + 0.6)
        }
        ctx.globalCompositeOperation = 'screen'
        ctx.globalAlpha = clamp01(amp * 0.45 * Math.min(1, ripple))
        ctx.fillStyle = col
        ctx.fillRect(M.x, M.y, M.w, M.h)
      }
      ctx.restore()
      ctx.strokeStyle = col
      ctx.lineWidth = lw
      ctx.strokeRect(r.x, r.y, r.w, r.h)
    }
    // 四角小号信息字（在框外）
    if (k > 0.9) {
      const ch = L.ch
      const tc = `T+${String(Math.floor(t / 60)).padStart(2, '0')}:${(t % 60).toFixed(1).padStart(4, '0')}`
      const kick = wstr(v, 'kicker', '').trim() || 'CH-07 · LIVE'
      const lab = (s: string, x: number, y: number, align: 'left' | 'right'): void => {
        ctx.font = effectFont('anton', ch)
        ctx.fillStyle = col
        ctx.textAlign = align
        ctx.textBaseline = 'top'
        ctx.fillText(s, x, y)
      }
      ctx.save()
      lab(kick, M.x, M.y - ch * 1.35, 'left')
      lab(tc, M.x + M.w, M.y - ch * 1.35, 'right')
      lab(content ? `CLIP ${String(content.k + 1).padStart(2, '0')} · SURFACE` : 'N 52°31′ · E 13°24′', M.x, M.y + M.h + ch * 0.35, 'left')
      lab(`DEPTH ${(4 + amp * 30).toFixed(1)} M`, M.x + M.w, M.y + M.h + ch * 0.35, 'right')
      ctx.restore()
    }
  }

  // ── 重点词：脸下方浮起一行大字，带水波扭曲 ──
  if (word) {
    const bh = Math.min(H * 0.1, M.h * 0.2)
    // 放在脸的实际下沿下面（drawFace 铺满后脸比 faceY 估的大）
    const fr = faceIn(item, box, M, faceY)
    const cy = Math.min(M.y + M.h - bh * 0.7, Math.max(M.y + M.h * 0.62, fr.y + fr.h * 1.06 + bh * 0.62))
    const bw = M.w * 0.92
    const band: Box = { x: M.x, y: cy - bh * 0.62, w: M.w, h: bh * 1.24 }
    const kin = outCubic((t - word.a) / 0.6)
    const kout = t < word.b ? 0 : outCubic((t - word.b) / 0.5)
    const wc = canvasOf('eb3-nord-wave-word', bw, bh)
    const g = wc?.getContext('2d')
    if (wc && g && kin > 0) {
      g.setTransform(1, 0, 0, 1, 0, 0)
      g.clearRect(0, 0, wc.width, wc.height)
      fillText(g, word.text, { x: 0, y: 0, w: wc.width, h: wc.height }, col, { maxStretch: 1.8, minSqueeze: 0.4 })
      ctx.save()
      ctx.beginPath()
      ctx.rect(band.x, band.y, band.w, band.h)
      ctx.clip()
      ctx.fillStyle = `rgba(11,11,12,${(0.72 * kin * (1 - kout)).toFixed(3)})`
      ctx.fillRect(band.x, band.y, band.w, band.h)
      const rise = (1 - kin) * bh * 1.1 + kout * bh * 1.25
      const wob = bh * (0.28 * (1 - kin) + 0.035 + 0.2 * kout)
      drawColumns(ctx, wc, M.x + (M.w - bw) / 2, cy - bh / 2, 40, (c) => rise + wob * Math.sin(c * 0.5 + t * 9))
      ctx.restore()
      // 水线
      ctx.fillStyle = col
      ctx.globalAlpha = (1 - kout) * clamp01(kin * 2)
      ctx.fillRect(band.x, band.y + band.h - lw, band.w * kin, lw)
      ctx.globalAlpha = 1
    }
  }

  // ── 字幕：黑底天蓝描边框，字像水面一样波动着浮出 ──
  {
    const sub = subOf(v, item, t)
    const U = L.sub
    const k = intro(0.3, 0.4)
    if (k > 0.01) {
      ctx.save()
      ctx.globalAlpha = k
      ctx.fillStyle = ink
      ctx.fillRect(U.x, U.y, U.w, U.h)
      ctx.strokeStyle = col
      ctx.lineWidth = lw * 1.4
      ctx.strokeRect(U.x, U.y, U.w, U.h)
      // 选了字幕动画：照它画在框里（天蓝字直接压黑底），原来波动浮出的字幕不画
      const fxDone = trySubFx(ctx, v, { x: U.x + U.h * 0.17, y: U.y, w: U.w - U.h * 0.34, h: U.h }, { fg: col, hl: '#ffffff', family: isCjk(sub.plain) ? 'heavy' : 'anton', size: U.h * 0.28 })
      const sc = !fxDone && sub.plain ? canvasOf('eb3-nord-wave-sub', U.w, U.h) : null
      const g = sc?.getContext('2d')
      if (sc && g) {
        g.setTransform(1, 0, 0, 1, 0, 0)
        g.clearRect(0, 0, sc.width, sc.height)
        const lines = autoLines(sub.plain, 8, 2)
        const pad = sc.height * 0.12
        const lh = (sc.height - pad * 2) / lines.length
        lines.forEach((ln, i) => fillText(g, ln, { x: pad * 1.4, y: pad + i * lh + lh * 0.05, w: sc.width - pad * 2.8, h: lh * 0.9 }, col, { maxStretch: 1.5, minSqueeze: 0.42 }))
        const u = outCubic(sub.at / 0.75)
        ctx.beginPath()
        ctx.rect(U.x + lw, U.y + lw, U.w - lw * 2, U.h - lw * 2)
        ctx.clip()
        ctx.globalAlpha = k * clamp01(sub.at / 0.2)
        const at = sub.at
        drawColumns(ctx, sc, U.x, U.y, 36, (c) => (1 - u) * (U.h * 0.55 + U.h * 0.3 * Math.sin(c * 0.55 - at * 14)))
      }
      ctx.restore()
    }
  }

  // ── 顶上标题色块 + 信息字 + 底下大字 ──
  {
    const k = intro(0.05, inSec * 0.6)
    const Tt = L.title
    ctx.fillStyle = col
    ctx.fillRect(Tt.x, Tt.y, Tt.w * k, Tt.h)
    if (k > 0.3) {
      ctx.save()
      ctx.beginPath()
      ctx.rect(Tt.x, Tt.y, Tt.w * k, Tt.h)
      ctx.clip()
      fillText(ctx, wstr(v, 'title', '本期好物清单').trim(), { x: Tt.x + S * 0.025, y: Tt.y + Tt.h * 0.12, w: Tt.w - S * 0.05, h: Tt.h * 0.76 }, ink, { maxStretch: 1.5 })
      ctx.restore()
    }
    const f = intro(0.25, inSec * 0.6)
    if (f > 0.01) {
      ctx.save()
      ctx.globalAlpha = f
      infoText(ctx, L.info, col, 40, 2, `${String(mats.length).padStart(2, '0')} CLIPS · ${String(words.length).padStart(2, '0')} WORDS · NORD SERIES`)
      if (L.side) infoText(ctx, L.side, col, 77, 6)
      fillText(ctx, wstr(v, 'foot', 'JULI').trim(), L.foot, col, { maxStretch: 1.7 })
      ctx.restore()
    }
  }
  ctx.restore()
}

export const EB3NWAVE_PAINTERS: Record<string, Eb3Painter> = {
  'fx-eb3-nord-wave': withCards(paintWave, { paper: '#0e2a33', fg: '#e8fbff', accent: '#29c6d8' }, 'words')
}

/** 效果面板缩略图：黑底天蓝水纹线 + 居中细框 + 下方描边字幕框 */
export function paintEb3NordWaveThumb(ctx: Ctx, id: string, width: number, height: number): boolean {
  if (!EB3NWAVE_IDS.has(id)) return false
  const W = width
  const H = height
  const S = Math.min(W, H)
  const col = NORD.cyan
  ctx.save()
  ctx.fillStyle = NORD.black
  ctx.fillRect(0, 0, W, H)
  ctx.strokeStyle = col
  ctx.globalAlpha = 0.55
  ctx.lineWidth = Math.max(1, S * 0.012)
  for (let j = 0; j < 7; j += 1) {
    ctx.beginPath()
    for (let x = 0; x <= W; x += Math.max(2, W / 40)) {
      const y = H * (0.08 + j * 0.14) + Math.sin(x * 0.09 + j * 1.7) * H * 0.035
      if (x === 0) ctx.moveTo(x, y)
      else ctx.lineTo(x, y)
    }
    ctx.stroke()
  }
  ctx.globalAlpha = 1
  ctx.fillStyle = NORD.black
  ctx.fillRect(W * 0.18, H * 0.2, W * 0.64, H * 0.44)
  ctx.lineWidth = Math.max(1, S * 0.02)
  ctx.strokeRect(W * 0.18, H * 0.2, W * 0.64, H * 0.44)
  ctx.fillRect(W * 0.18, H * 0.7, W * 0.64, H * 0.14)
  ctx.strokeRect(W * 0.18, H * 0.7, W * 0.64, H * 0.14)
  ctx.fillStyle = col
  ctx.fillRect(W * 0.26, H * 0.73, W * 0.48, H * 0.08)
  ctx.restore()
  return true
}
