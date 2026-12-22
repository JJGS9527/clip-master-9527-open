/**
 * 视频效果「多层版式」：第四十八种剪辑风格「釉粉瓷展」（fx-eb3-ceramic）。
 *
 * 照参考图（一张陶艺毕业展海报：米白纸上一大片孔版印刷的粉色颗粒网点，中间一只俯视的白瓷盘，盘边颗粒阴影；
 * 盘子上下两道粉色横杠；几块歪歪扭扭的方瓷砖，每块上一个粗圆的字，字和砖边都是双线描边、像窑里烧出来的轮廓；
 * 空当里散着青色细框小标签；左上 / 右中 / 左下几块黑色细框的瑞士风排版信息）提炼，自己的做法：
 * - **画面是一张展览海报**：米白纸 + 极淡的青色参考线；中间一大片粉色颗粒（边上密、中间稀），上下两道粉色横杠。
 * - **主画面盛在白瓷盘里**：盘子是白瓷，盘沿一圈颗粒阴影；主画面印成粉色孔版颗粒（riso），也可以换成粉色双色或原色。
 * - **字幕烧在瓷砖上**：一句字幕的每个字各占一块方瓷砖（白底 + 粉色双线描边的字和砖边，右下角一个小落款），
 *   在下面错落地排一到两行，念到哪块哪块落下来。
 * - **重点词是黑色细框排版**：右边一块黑框白底的粗字（下面可以再跟一行小框字），像海报上的展名。
 * - **素材是一块大瓷砖**：讲到素材时盘子缩小挪到右下，上面落下一块大方砖，素材印在砖里（同样是粉色颗粒），讲完反过来。
 * - 空当里散着青色细框小标签（tags），躲开脸、盘子中间、瓷砖和字。
 * 不抠像。
 *
 * 眉头注释不 import 引擎（技能索引自检会把引擎换成桩），元件表照本文件写，改元件时一起改。
 */

import { withCards } from './fxEb3Cards'
import { trySubFx } from './fxEb3Subs'
import { boolParam, numParam as wnum, strParam as wstr, type MotionValues } from './motionParams'
import { effectFont } from './effectFonts'
import { easeInOut, easeOut, type Eb3EffectDef, type Eb3Painter } from './fxEb3'
import { C, I, R, Sel, T, clamp, clamp01, faceRect, frameOf, hash, pictOf, sec, timeOf, B, type Box, type Ctx, type FxItem, type Pict } from './fxWgKit'

export const EB3CERAMIC_EFFECT_ASSETS: Eb3EffectDef[] = [
  {
    id: 'fx-eb3-ceramic',
    name: '釉粉瓷展（整片：一张陶艺展海报，米白纸上粉色孔版颗粒，主画面盛在白瓷盘里印成粉色颗粒，字幕一字一块烧在歪歪扭扭的方瓷砖上，重点词是黑色细框排版，讲到素材落下一块大瓷砖；青色细框小标签散在空当里。加在口播片段上，不抠像）',
    category: 'eb3',
    durationFrames: 300,
    params: [
      T('title', '左上第一行粗字（空 = 不要）', '2026 Daily Shade'),
      T('sub', '左上第二行细字', 'Lipstick Color Notes'),
      T('boxed', '左上第三行（细框里）', '每日色号研究所 · 第 48 期'),
      T('note', '左下细框里的两行（/ 换行，空 = 不要）', '今日试色/每晚 8 点'),
      T('words', '重点词（「秒 大字」或「秒 大字/小字」，| 分隔；右边黑框排版，停 hold 秒；字前面加 % = 大数字卡（数字/说明）、> = 清单卡（a/b/c）、" = 金句卡、= = 对比卡（左/右））', ''),
      T('tags', '空当里的青色小标签（| 分隔，空 = 不要）', '豆沙色 2|显白 1|黄皮友好|日常 3|通勤 2|秋冬'),
      C('ink', '粉色（颗粒 / 描边）', '#ee4b98'),
      C('ink2', '青色（标签 / 参考线）', '#45b3c0'),
      C('paper', '纸色', '#fbfaf6'),
      Sel('tone', '盘子里的主画面', 'look', 'riso', [
        ['riso', '粉色孔版颗粒（参考图）'],
        ['duo', '粉色双色（平滑）'],
        ['color', '原色']
      ]),
      Sel('mtone', '素材', 'look', 'duo', [
        ['riso', '粉色孔版颗粒'],
        ['duo', '粉色双色'],
        ['color', '原色']
      ]),
      Sel('font', '瓷砖上的字', 'look', 'heavy', [
        ['heavy', '思源黑体 Heavy（粗圆，像参考图）'],
        ['kuaile', '站酷快乐体'],
        ['serif', '思源宋体 Heavy']
      ]),
      R('grain', '颗粒多密', 'look', 0.2, 1.5, 0.01, 1),
      R('tilt', '瓷砖歪多少', 'look', 0, 2, 0.01, 1),
      R('plate', '盘子大小', 'look', 0.7, 1.2, 0.01, 1),
      R('zoom', '盘子里主画面放大', 'look', 1, 2.5, 0.01, 1.2),
      B('grid', '青色参考线', 'look', true),
      B('subs', '字幕烧在瓷砖上（收时间线上的字幕）', 'look', true),
      ...Array.from({ length: 6 }, (_, i) => I(i ? `img${i + 1}` : 'img', `素材 ${i + 1}（印在大瓷砖上，按素材起点落下来）`)),
      sec(R('hold', '一张素材 / 一个重点词停多久', 'anim', 0.8, 10, 0.01, 3)),
      sec(R('morph', '盘子挪位 / 大瓷砖落下用时', 'anim', 0.2, 2, 0.01, 0.7))
    ]
  }
]

export const EB3CERAMIC_IDS: ReadonlySet<string> = new Set(EB3CERAMIC_EFFECT_ASSETS.map((item) => item.id))

type Tools = { values: (i: FxItem) => MotionValues; snapshot: (s: string, w: HTMLCanvasElement) => HTMLCanvasElement | null; image: (p: string) => CanvasImageSource | null }

const TAU = Math.PI * 2
const lerp = (a: number, b: number, k: number): number => a + (b - a) * k
const hit = (a: Box, b: Box): boolean => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h
const grow = (b: Box, d: number): Box => ({ x: b.x - d, y: b.y - d, w: b.w + d * 2, h: b.h + d * 2 })
const seg = (u: number, a: number, b: number): number => clamp01((u - a) / (b - a))
const easeBack = (u: number): number => {
  const k = clamp01(u) - 1
  return 1 + 2.2 * k * k * k + 1.2 * k * k
}
function canvasOf(cv: HTMLCanvasElement | null, W: number, H: number): HTMLCanvasElement {
  const c = cv ?? document.createElement('canvas')
  if (c.width !== W) c.width = W
  if (c.height !== H) c.height = H
  return c
}
function rgbOf(hex: string): [number, number, number] {
  const m = hex.trim().replace('#', '')
  const v = m.length === 3 ? m.split('').map((c) => parseInt(c + c, 16)) : [0, 2, 4].map((i) => parseInt(m.slice(i, i + 2), 16))
  return v.length === 3 && v.every((x) => Number.isFinite(x)) ? [v[0], v[1], v[2]] : [238, 75, 152]
}
/** 细字（瑞士风排版用系统无衬线；粗字用思源黑体 Heavy） */
const light = (px: number, w = 500): string => `${w} ${Math.max(1, Math.round(px))}px "Helvetica Neue", "PingFang SC", "Microsoft YaHei", "Noto Sans SC", sans-serif`

// ── 颗粒：固定的随机阈值表（孔版印刷的网点不会每帧跳） ─────────────────

const NZ = 512
let noiseTab: Float32Array | null = null
function noise(): Float32Array {
  if (noiseTab) return noiseTab
  const a = new Float32Array(NZ * NZ)
  for (let i = 0; i < a.length; i += 1) a[i] = hash(i * 0.7131 + 3.17)
  noiseTab = a
  return a
}

/** 粉色孔版：亮度 → 颗粒概率，印到 dw×dh（颗粒 1.5 像素） */
let ditherSmall: HTMLCanvasElement | null = null
const ditherOuts: Array<HTMLCanvasElement | null> = [null, null]
export function riso(slot: number, draw: (g: Ctx, w: number, h: number) => void, dw: number, dh: number, ink: string, grain: number, mode: string): HTMLCanvasElement | null {
  const out = canvasOf(ditherOuts[slot], Math.max(2, Math.round(dw)), Math.max(2, Math.round(dh)))
  ditherOuts[slot] = out
  const og = out.getContext('2d')
  if (!og) return null
  og.setTransform(1, 0, 0, 1, 0, 0)
  og.globalCompositeOperation = 'source-over'
  og.clearRect(0, 0, out.width, out.height)
  if (mode === 'color') {
    draw(og, out.width, out.height)
    return out
  }
  if (mode === 'duo') {
    og.filter = 'grayscale(1) contrast(1.15) brightness(1.05)'
    draw(og, out.width, out.height)
    og.filter = 'none'
    og.globalCompositeOperation = 'multiply'
    og.fillStyle = ink
    og.globalAlpha = 0.85
    og.fillRect(0, 0, out.width, out.height)
    og.globalAlpha = 1
    og.globalCompositeOperation = 'source-over'
    return out
  }
  const k = 1.15
  const sw = Math.max(2, Math.round(dw / k))
  const sh = Math.max(2, Math.round(dh / k))
  ditherSmall = canvasOf(ditherSmall, sw, sh)
  const sg = ditherSmall.getContext('2d', { willReadFrequently: true })
  if (!sg) return null
  sg.setTransform(1, 0, 0, 1, 0, 0)
  sg.clearRect(0, 0, sw, sh)
  // 先提亮、拉开对比：亮部留成白纸，五官的暗部才印得出
  sg.filter = 'brightness(1.14) contrast(1.28)'
  draw(sg, sw, sh)
  sg.filter = 'none'
  const img = sg.getImageData(0, 0, sw, sh)
  const d = img.data
  const nz = noise()
  const [r, g, b] = rgbOf(ink)
  const gain = clamp(grain, 0.2, 2)
  for (let y = 0; y < sh; y += 1) {
    const row = (y % NZ) * NZ
    for (let x = 0; x < sw; x += 1) {
      const i = (y * sw + x) * 4
      const a = d[i + 3] / 255
      const L = (0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]) / 255
      // 暗处颗粒密、亮处留白（亮部直接不印），中间调压稀一点，五官才看得清
      const p = Math.pow(clamp01((0.9 - L) / 0.78), 1.45) * 0.92 * gain * a
      if (nz[row + (x % NZ)] < p) {
        d[i] = r
        d[i + 1] = g
        d[i + 2] = b
        d[i + 3] = 255
      } else d[i + 3] = 0
    }
  }
  sg.putImageData(img, 0, 0)
  og.imageSmoothingEnabled = false
  og.drawImage(ditherSmall, 0, 0, out.width, out.height)
  og.imageSmoothingEnabled = true
  return out
}

// ── 背景：米白纸 + 青色参考线 + 一大片粉色颗粒（边上密中间稀）+ 两道横杠（按画幅缓存） ──

let fieldCv: HTMLCanvasElement | null = null
let fieldKey = ''
function fieldTex(W: number, H: number, F: Box, ink: string, grain: number): HTMLCanvasElement | null {
  const key = `${W}x${H}|${ink}|${grain.toFixed(2)}|${Math.round(F.x)},${Math.round(F.y)},${Math.round(F.w)},${Math.round(F.h)}`
  if (fieldCv && fieldKey === key) return fieldCv
  const cv = canvasOf(fieldCv, W, H)
  const g = cv.getContext('2d')
  if (!g) return null
  g.setTransform(1, 0, 0, 1, 0, 0)
  g.clearRect(0, 0, W, H)
  const img = g.createImageData(W, H)
  const d = img.data
  const [r, gg, b] = rgbOf(ink)
  const nz = noise()
  const cx = F.x + F.w / 2
  const cy = F.y + F.h * 0.47
  const bars = [F.y + F.h * 0.1, F.y + F.h * 0.86]
  const barH = F.h * 0.028
  for (let y = 0; y < H; y += 1) {
    const row = ((y * 7) % NZ) * NZ
    for (let x = 0; x < W; x += 1) {
      // 场边缘软软地散开（不是一刀切）
      const ex = Math.min(x - F.x, F.x + F.w - x) / (F.w * 0.06)
      const ey = Math.min(y - F.y, F.y + F.h - y) / (F.h * 0.05)
      const edge = clamp01(Math.min(ex, ey))
      if (edge <= 0) continue
      const dx = (x - cx) / (F.w * 0.5)
      const dy = (y - cy) / (F.h * 0.5)
      const rr = Math.sqrt(dx * dx + dy * dy)
      // 中间稀、外圈密，左上偏亮（像有光）
      let p = 0.015 + 0.3 * Math.pow(clamp01((rr - 0.45) / 0.75), 1.4) + 0.06 * clamp01(dx * 0.5 + dy * 0.5)
      // 横杠：实心一条，两头散成颗粒
      for (const by of bars) {
        if (Math.abs(y - by) < barH / 2) {
          const ends = clamp01(Math.min(x - (F.x + F.w * 0.08), F.x + F.w * 0.92 - x) / (F.w * 0.12))
          p = Math.max(p, 0.35 + 0.65 * ends)
        }
      }
      p = p * edge * grain
      if (nz[row + ((x * 3) % NZ)] < p) {
        const i = (y * W + x) * 4
        d[i] = r
        d[i + 1] = gg
        d[i + 2] = b
        d[i + 3] = 255
      }
    }
  }
  g.putImageData(img, 0, 0)
  fieldCv = cv
  fieldKey = key
  return cv
}

/** 白瓷盘：白盘 + 盘沿一圈颗粒阴影 + 盘心一圈浅浅的凹（按半径缓存） */
const plateCache = new Map<string, HTMLCanvasElement>()
function plateTex(Rp: number, ink: string, grain: number): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null
  const Rk = Math.max(16, Math.round(Rp / 8) * 8)
  const key = `${Rk}|${ink}|${grain.toFixed(2)}`
  const got = plateCache.get(key)
  if (got) return got
  const N = Rk * 2 + 4
  const cv = document.createElement('canvas')
  cv.width = N
  cv.height = N
  const g = cv.getContext('2d')
  if (!g) return null
  const img = g.createImageData(N, N)
  const d = img.data
  const [r, gg, b] = rgbOf(ink)
  const nz = noise()
  const c = N / 2
  for (let y = 0; y < N; y += 1) {
    const row = ((y * 5 + 11) % NZ) * NZ
    for (let x = 0; x < N; x += 1) {
      const dx = (x - c) / Rk
      const dy = (y - c) / Rk
      const rr = Math.sqrt(dx * dx + dy * dy)
      if (rr > 1) continue
      const i = (y * N + x) * 4
      // 光从左上来：右下的盘沿暗、盘心那一圈凹进去的边也暗一点
      const dir = clamp01(0.5 + (dx + dy) * 0.45)
      let p = 0.01
      p += Math.pow(clamp01((rr - 0.88) / 0.12), 1.5) * (0.12 + 0.4 * dir)
      p += Math.exp(-Math.pow((rr - 0.8) / 0.03, 2)) * (0.06 + 0.22 * (1 - dir))
      if (nz[row + ((x * 3 + 7) % NZ)] < p * grain) {
        d[i] = r
        d[i + 1] = gg
        d[i + 2] = b
      } else {
        d[i] = 255
        d[i + 1] = 255
        d[i + 2] = 255
      }
      d[i + 3] = 255
    }
  }
  g.putImageData(img, 0, 0)
  // 边缘抗锯齿
  g.globalCompositeOperation = 'destination-in'
  g.beginPath()
  g.arc(c, c, Rk, 0, TAU)
  g.fill()
  if (plateCache.size > 8) plateCache.delete(plateCache.keys().next().value as string)
  plateCache.set(key, cv)
  return cv
}

// ── 瓷砖：白底 + 粉色双线砖边 + 双线描边的字 + 右下小落款（按字 / 尺寸缓存） ─────────

/** 砖边：四个角带一点随机的圆角方形，边线有一点抖（同一块砖每次一样） */
function tilePath(g: Ctx, x: number, y: number, w: number, h: number, seed: number, wob: number): void {
  const pts: Array<[number, number]> = []
  const n = 7
  const j = (k: number): number => (hash(seed * 13.1 + k * 1.77) - 0.5) * wob
  for (let i = 0; i < n; i += 1) pts.push([x + (w * i) / n, y + j(i)])
  for (let i = 0; i < n; i += 1) pts.push([x + w + j(i + 20), y + (h * i) / n])
  for (let i = 0; i < n; i += 1) pts.push([x + w - (w * i) / n, y + h + j(i + 40)])
  for (let i = 0; i < n; i += 1) pts.push([x + j(i + 60), y + h - (h * i) / n])
  g.beginPath()
  const L = pts.length
  for (let i = 0; i < L; i += 1) {
    const p0 = pts[i]
    const p1 = pts[(i + 1) % L]
    const mx = (p0[0] + p1[0]) / 2
    const my = (p0[1] + p1[1]) / 2
    if (i === 0) g.moveTo(mx, my)
    else g.quadraticCurveTo(p0[0], p0[1], mx, my)
  }
  g.quadraticCurveTo(pts[0][0], pts[0][1], (pts[0][0] + pts[1][0]) / 2, (pts[0][1] + pts[1][1]) / 2)
  g.closePath()
}

const tileCache = new Map<string, HTMLCanvasElement>()
function tileTex(ch: string, size: number, font: string, ink: string, seed: number, stamp: string): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null
  const sz = Math.max(16, Math.round(size / 4) * 4)
  const key = `${ch}|${sz}|${font}|${ink}|${seed % 97}|${stamp}`
  const got = tileCache.get(key)
  if (got) return got
  const pad = Math.ceil(sz * 0.06)
  const N = sz + pad * 2
  const cv = document.createElement('canvas')
  cv.width = N
  cv.height = N
  const g = cv.getContext('2d')
  if (!g) return null
  const lw = Math.max(1, sz * 0.012)
  // 白砖
  tilePath(g, pad, pad, sz, sz, seed, sz * 0.025)
  g.fillStyle = '#ffffff'
  g.fill()
  // 砖边：两道线（外粗内细），像烧出来的轮廓
  g.strokeStyle = ink
  g.lineWidth = lw * 1.3
  g.stroke()
  tilePath(g, pad + sz * 0.035, pad + sz * 0.035, sz * 0.93, sz * 0.93, seed + 5, sz * 0.03)
  g.lineWidth = lw
  g.stroke()
  // 砖边内侧几粒颗粒
  g.fillStyle = ink
  for (let k = 0; k < 40; k += 1) {
    const side = k % 4
    const u = hash(seed + k * 3.3)
    const v = hash(seed + k * 7.1) * sz * 0.07
    const px = side === 0 ? pad + u * sz : side === 1 ? pad + sz - v : side === 2 ? pad + u * sz : pad + v
    const py = side === 0 ? pad + v : side === 1 ? pad + u * sz : side === 2 ? pad + sz - v : pad + u * sz
    g.fillRect(px, py, 1.2, 1.2)
  }
  // 字：粗描边一道粉 + 里面一道白 = 双线轮廓；最里面再一道细粉线
  const fs = sz * 0.66
  g.font = effectFont(font, fs)
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  const tx = pad + sz / 2
  const ty = pad + sz * 0.47
  g.lineJoin = 'round'
  g.strokeStyle = ink
  g.lineWidth = fs * 0.14
  g.strokeText(ch, tx, ty)
  g.strokeStyle = '#ffffff'
  g.lineWidth = fs * 0.1
  g.strokeText(ch, tx, ty)
  g.fillStyle = '#ffffff'
  g.fillText(ch, tx, ty)
  g.strokeStyle = ink
  g.lineWidth = Math.max(1, fs * 0.022)
  g.strokeText(ch, tx, ty)
  // 釉面上的小斑：字边上几处颗粒
  for (let k = 0; k < 26; k += 1) {
    const a = hash(seed * 1.7 + k) * TAU
    const rr = fs * (0.2 + hash(seed + k * 2.1) * 0.3)
    g.fillRect(tx + Math.cos(a) * rr, ty + Math.sin(a) * rr, 1.3, 1.3)
  }
  // 右下角落款
  if (stamp) {
    g.font = light(sz * 0.075, 600)
    g.textAlign = 'right'
    g.textBaseline = 'alphabetic'
    g.fillText(stamp, pad + sz * 0.9, pad + sz * 0.92)
  }
  if (tileCache.size > 120) tileCache.delete(tileCache.keys().next().value as string)
  tileCache.set(key, cv)
  return cv
}

/** 大瓷砖（素材）：白砖 + 双线砖边，素材印在里面 */
function drawBigTile(g: Ctx, b: Box, rot: number, seed: number, ink: string, art: HTMLCanvasElement | null, S: number): void {
  g.save()
  g.translate(b.x + b.w / 2, b.y + b.h / 2)
  g.rotate(rot)
  const x = -b.w / 2
  const y = -b.h / 2
  g.shadowColor = 'rgba(120,30,70,0.22)'
  g.shadowBlur = S * 0.02
  g.shadowOffsetY = S * 0.008
  tilePath(g, x, y, b.w, b.h, seed, Math.min(b.w, b.h) * 0.012)
  g.fillStyle = '#ffffff'
  g.fill()
  g.shadowColor = 'transparent'
  const inset = Math.min(b.w, b.h) * 0.06
  if (art) {
    g.save()
    g.beginPath()
    g.rect(x + inset, y + inset, b.w - inset * 2, b.h - inset * 2)
    g.clip()
    g.drawImage(art, x + inset, y + inset, b.w - inset * 2, b.h - inset * 2)
    g.restore()
  }
  const lw = Math.max(1, S * 0.0028)
  g.strokeStyle = ink
  g.lineWidth = lw * 1.3
  tilePath(g, x, y, b.w, b.h, seed, Math.min(b.w, b.h) * 0.012)
  g.stroke()
  g.lineWidth = lw
  tilePath(g, x + inset * 0.45, y + inset * 0.45, b.w - inset * 0.9, b.h - inset * 0.9, seed + 3, Math.min(b.w, b.h) * 0.014)
  g.stroke()
  g.strokeRect(x + inset, y + inset, b.w - inset * 2, b.h - inset * 2)
  g.restore()
}

// ── 素材时间段 ──────────────────────────────────────────────────────────

type Seg = { a: number; b: number; ks: Array<{ at: number; k: number }> }
function segsOf(at: number[], hold: number, dur: number): Seg[] {
  const list = at
    .map((x, k) => ({ at: x, k }))
    .filter((m) => Number.isFinite(m.at) && m.at < dur)
    .sort((p, q) => p.at - q.at)
  const out: Seg[] = []
  for (const m of list) {
    const last = out[out.length - 1]
    if (last && m.at < last.b + 0.8) {
      last.ks.push(m)
      last.b = Math.max(last.b, m.at + hold)
    } else out.push({ a: m.at, b: m.at + hold, ks: [m] })
  }
  return out
}

/** 每条效果上一句字幕和它结束的时刻（空当里接着显示） */
const subMemo = new Map<string, { text: string; end: number }>()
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

// ── 主体 ──────────────────────────────────────────────────────────────

function paintCeramic(work: HTMLCanvasElement, ctx: Ctx, box: Box, item: FxItem, v: MotionValues, tools: Tools): void {
  const { W, H, S, land } = frameOf(work)
  const t = timeOf(item)
  const dur = Math.max(0.5, item.duration ?? 5)
  const snap = tools.snapshot('eb3-ceramic', work)
  if (!snap || typeof document === 'undefined') return
  const ink = wstr(v, 'ink', '#ee4b98')
  const ink2 = wstr(v, 'ink2', '#45b3c0')
  const paper = wstr(v, 'paper', '#fbfaf6')
  const grain = clamp(wnum(v, 'grain', 1), 0.2, 1.5)
  const tilt = clamp(wnum(v, 'tilt', 1), 0, 3)
  const hold = clamp(wnum(v, 'hold', 3), 0.5, 20)
  const morph = clamp(wnum(v, 'morph', 0.7), 0.2, 3)
  const tone = wstr(v, 'tone', 'riso')
  const mtone = wstr(v, 'mtone', 'duo')
  const font = wstr(v, 'font', 'heavy')
  const face = faceRect(item, box, null)
  const M = S * 0.06

  // ── 版面 ──
  const F: Box = land ? { x: W * 0.27, y: H * 0.08, w: W * 0.46, h: H * 0.86 } : { x: W * 0.07, y: H * 0.17, w: W * 0.86, h: H * 0.67 }
  const pScale = clamp(wnum(v, 'plate', 1), 0.5, 1.4)
  const R0 = (land ? H * 0.33 : W * 0.37) * pScale
  const P0 = { x: W / 2, y: land ? H * 0.47 : H * 0.45, r: R0 }
  const P1 = land ? { x: W * 0.64, y: H * 0.6, r: R0 * 0.62 } : { x: W * 0.64, y: H * 0.6, r: R0 * 0.6 }
  const matBox: Box = land ? { x: W * 0.3, y: H * 0.12, w: W * 0.3, h: H * 0.52 } : { x: W * 0.08, y: H * 0.18, w: W * 0.7, h: H * 0.32 }
  const subBand: Box = land ? { x: W * 0.25, y: H * 0.76, w: W * 0.5, h: H * 0.2 } : { x: W * 0.06, y: H * 0.715, w: W * 0.88, h: H * 0.165 }

  // ── 素材状态：盘子先缩小挪走，大瓷砖再落下；收的时候反过来 ──
  const matAt = wstr(v, '__materialAt', '').split(',').map((x) => (x.trim() ? parseFloat(x) : Number.NaN))
  const segs = segsOf(matAt, hold, dur)
  let mk = 0
  let tk = 0
  let curK = -1
  let prevK = -1
  let cross = 1
  for (const sgm of segs) {
    if (t < sgm.a || t >= sgm.b + morph) continue
    const inK = (t - sgm.a) / morph
    const outK = (t - sgm.b) / morph
    mk = easeInOut(seg(inK, 0, 0.6)) * (1 - easeInOut(seg(outK, 0.4, 1)))
    tk = seg(inK, 0.45, 1) * (1 - seg(outK, 0, 0.55))
    let ci = 0
    sgm.ks.forEach((m, j) => {
      if (m.at <= t) ci = j
    })
    curK = sgm.ks[ci].k
    if (ci > 0) {
      prevK = sgm.ks[ci - 1].k
      cross = clamp01((t - sgm.ks[ci].at) / 0.35)
    }
  }
  // 弹信息卡：和讲素材一样盘子缩小挪到右下，卡片放进大瓷砖那一块；正在讲素材时卡片放到盘子左边空出来的那块
  const cardK = easeInOut(clamp01(wnum(v, '__cardK', 0)))
  let cardSlot: Box | null = null
  if (cardK > 0) {
    mk = Math.max(mk, cardK)
    cardSlot = tk > 0.001 ? (land ? { x: W * 0.03, y: H * 0.3, w: W * 0.23, h: H * 0.4 } : { x: W * 0.04, y: H * 0.5, w: W * 0.44, h: H * 0.21 }) : matBox
    v.__cardSlot = `${cardSlot.x},${cardSlot.y},${cardSlot.w},${cardSlot.h}`
  }
  // 竖屏讲素材时弹卡：盘子再往右让一点，左边那块卡片才放得下（字不至于太小）
  const p1x = !land && cardSlot && tk > 0.001 ? lerp(P1.x, W * 0.72, cardK) : P1.x
  const P = { x: lerp(P0.x, p1x, mk), y: lerp(P0.y, P1.y, mk), r: lerp(P0.r, P1.r, mk) }
  const kIn = easeOut(clamp01((t - 0.15) / 0.6))
  const pr = P.r * (0.6 + 0.4 * easeBack(clamp01((t - 0.05) / 0.55)))

  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalAlpha = 1
  ctx.globalCompositeOperation = 'source-over'
  ctx.fillStyle = paper
  ctx.fillRect(0, 0, W, H)

  // 青色参考线：极淡的版心线
  if (boolParam(v, 'grid', true)) {
    ctx.save()
    ctx.strokeStyle = ink2
    ctx.globalAlpha = 0.22
    ctx.lineWidth = 1
    const xs = [F.x, F.x + F.w * 0.5, F.x + F.w]
    const ys = [F.y, F.y + F.h * 0.5, F.y + F.h, H * 0.9]
    ctx.beginPath()
    for (const x of xs) {
      ctx.moveTo(Math.round(x) + 0.5, H * 0.03)
      ctx.lineTo(Math.round(x) + 0.5, H * 0.97)
    }
    for (const y of ys) {
      ctx.moveTo(W * 0.03, Math.round(y) + 0.5)
      ctx.lineTo(W * 0.97, Math.round(y) + 0.5)
    }
    ctx.stroke()
    ctx.restore()
  }

  // 粉色颗粒场：片头从上往下「印」出来
  const field = fieldTex(W, H, F, ink, grain)
  if (field) {
    const reveal = easeInOut(clamp01(t / 0.7))
    ctx.save()
    ctx.beginPath()
    ctx.rect(0, 0, W, F.y + F.h * reveal + 2)
    ctx.clip()
    ctx.drawImage(field, 0, 0)
    ctx.restore()
  }

  // ── 白瓷盘 + 盘子里的主画面 ──
  const plate = plateTex(pr, ink, grain)
  if (plate && pr > 4) {
    ctx.save()
    ctx.globalAlpha = kIn
    ctx.shadowColor = 'rgba(150,30,80,0.18)'
    ctx.shadowBlur = pr * 0.08
    ctx.shadowOffsetX = pr * 0.03
    ctx.shadowOffsetY = pr * 0.05
    ctx.drawImage(plate, P.x - pr, P.y - pr, pr * 2, pr * 2)
    ctx.restore()
    const ri = pr * 0.78
    const zoom = clamp(wnum(v, 'zoom', 1.2), 1, 3)
    // 按脸取景：脸在盘心偏上，铺满盘心，不露出源画面外
    const d = ri * 2
    const sc = Math.max(d / box.w, d / box.h, (d * 0.34) / Math.max(1, face.w)) * zoom
    const fx = face.x + face.w / 2 - box.x
    const fy = face.y + face.h / 2 - box.y
    const ox = clamp(ri - fx * sc, d - box.w * sc, 0)
    const oy = clamp(ri * 0.88 - fy * sc, d - box.h * sc, 0)
    const art = riso(
      0,
      (g, w, h) => {
        const k = w / d
        g.drawImage(snap, box.x, box.y, box.w, box.h, ox * k, oy * k, box.w * sc * k, box.h * sc * k)
        void h
      },
      d,
      d,
      ink,
      grain,
      tone
    )
    if (art) {
      ctx.save()
      ctx.globalAlpha = kIn
      ctx.beginPath()
      ctx.arc(P.x, P.y, ri, 0, TAU)
      ctx.clip()
      if (tone !== 'color') {
        ctx.fillStyle = '#ffffff'
        ctx.fillRect(P.x - ri, P.y - ri, d, d)
      }
      ctx.drawImage(art, P.x - ri, P.y - ri, d, d)
      ctx.restore()
      // 盘心凹进去的那一圈细线
      ctx.save()
      ctx.globalAlpha = kIn * 0.7
      ctx.strokeStyle = ink
      ctx.lineWidth = Math.max(1, S * 0.0022)
      ctx.beginPath()
      ctx.arc(P.x, P.y, ri, 0, TAU)
      ctx.stroke()
      ctx.restore()
    }
  }
  // 盘子里的脸（躲脸用）
  const faceOnScreen = ((): Box => {
    const ri = pr * 0.78
    const d = ri * 2
    const zoom = clamp(wnum(v, 'zoom', 1.2), 1, 3)
    const sc = Math.max(d / box.w, d / box.h, (d * 0.34) / Math.max(1, face.w)) * zoom
    const fx = face.x + face.w / 2 - box.x
    const fy = face.y + face.h / 2 - box.y
    const ox = clamp(ri - fx * sc, d - box.w * sc, 0)
    const oy = clamp(ri * 0.88 - fy * sc, d - box.h * sc, 0)
    const x = P.x - ri + ox + (face.x - box.x) * sc
    const y = P.y - ri + oy + (face.y - box.y) * sc
    return { x, y: y - face.h * sc * 0.3, w: face.w * sc, h: face.h * sc * 1.5 }
  })()

  // ── 大瓷砖（素材） ──
  const busy: Box[] = [grow(faceOnScreen, S * 0.02)]
  if (tk > 0.001 && curK >= 0) {
    const pictK = (k: number): Pict | null => keepPict(`${item.id}:${k}`, pictOf(tools.image(wstr(v, k ? `img${k + 1}` : 'img', '')) ?? null))
    const inset = Math.min(matBox.w, matBox.h) * 0.06
    const aw = matBox.w - inset * 2
    const ah = matBox.h - inset * 2
    const layers: Array<[Pict, number]> = []
    if (prevK >= 0 && cross < 1) {
      const pp = pictK(prevK)
      if (pp) layers.push([pp, 1])
    }
    const pc = pictK(curK)
    if (pc) layers.push([pc, cross])
    const art = layers.length
      ? riso(
        1,
        (g, w, h) => {
          for (const [p, a] of layers) {
            const s2 = Math.max(w / p.iw, h / p.ih)
            g.globalAlpha = a
            g.drawImage(p.img, (w - p.iw * s2) / 2, (h - p.ih * s2) / 2, p.iw * s2, p.ih * s2)
          }
          g.globalAlpha = 1
        },
        aw,
        ah,
        ink,
        grain,
        mtone
      )
      : null
    // 落下来：从上面一点、大一点、更歪，落定回弹
    const e = easeBack(tk)
    const drop = (1 - e) * -S * 0.12
    const sc = 1.12 - 0.12 * e
    const rot = (-0.035 + (1 - e) * -0.08) * tilt
    const b: Box = { x: matBox.x + (matBox.w * (1 - sc)) / 2, y: matBox.y + drop + (matBox.h * (1 - sc)) / 2, w: matBox.w * sc, h: matBox.h * sc }
    ctx.save()
    ctx.globalAlpha = clamp01(tk * 3)
    drawBigTile(ctx, b, rot, curK * 7 + 3, ink, art, S)
    ctx.restore()
    busy.push(grow(matBox, S * 0.01))
  }
  // 卡片那块也算占着（小标签躲开）
  if (cardSlot) busy.push(grow(cardSlot, S * 0.01))

  // ── 左上：瑞士风排版三行 ──
  const tx0 = land ? W * 0.035 : M * 0.75
  let ty = land ? H * 0.06 : H * 0.035
  const tfs = S * (land ? 0.032 : 0.034)
  ctx.save()
  ctx.globalAlpha = easeOut(clamp01((t - 0.2) / 0.5))
  ctx.fillStyle = '#111111'
  ctx.strokeStyle = '#111111'
  ctx.textAlign = 'left'
  ctx.textBaseline = 'top'
  const title = wstr(v, 'title', '2026 Daily Shade').trim()
  const sub = wstr(v, 'sub', 'Lipstick Color Notes').trim()
  const boxed = wstr(v, 'boxed', '每日色号研究所 · 第 48 期').trim()
  if (title) {
    ctx.font = light(tfs, 700)
    ctx.fillText(title, tx0, ty)
    ty += tfs * 1.18
  }
  if (sub) {
    ctx.font = light(tfs, 400)
    ctx.fillText(sub, tx0, ty)
    ty += tfs * 1.22
  }
  if (boxed) {
    ctx.font = light(tfs * 0.92, 700)
    const bw = ctx.measureText(boxed).width
    ctx.lineWidth = Math.max(1, S * 0.0018)
    ctx.strokeRect(tx0 - tfs * 0.2 + 0.5, ty - tfs * 0.06 + 0.5, bw + tfs * 0.4, tfs * 1.18)
    ctx.fillText(boxed, tx0, ty + tfs * 0.05)
    ty += tfs * 1.3
  }
  busy.push({ x: 0, y: 0, w: W * (land ? 0.25 : 0.75), h: ty + S * 0.01 })
  // 左下：细框里两行
  const note = wstr(v, 'note', '今日试色/每晚 8 点')
    .split('/')
    .map((x) => x.trim())
    .filter(Boolean)
    .slice(0, 2)
  if (note.length) {
    const nfs = tfs * 0.86
    ctx.font = light(nfs, 700)
    const w0 = ctx.measureText(note[0]).width
    ctx.font = light(nfs, 400)
    const w1 = note[1] ? ctx.measureText(note[1]).width : 0
    const bw = Math.max(w0, w1) + nfs * 0.6
    const bh = nfs * (note.length * 1.25 + 0.5)
    const bx = tx0 - nfs * 0.3
    const by = land ? H * 0.94 - bh : H * 0.965 - bh
    ctx.lineWidth = Math.max(1, S * 0.0018)
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(bx, by, bw, bh)
    ctx.strokeRect(bx + 0.5, by + 0.5, bw, bh)
    ctx.fillStyle = '#111111'
    ctx.font = light(nfs, 700)
    ctx.fillText(note[0], bx + nfs * 0.3, by + nfs * 0.28)
    if (note[1]) {
      ctx.font = light(nfs, 400)
      ctx.fillText(note[1], bx + nfs * 0.3, by + nfs * 1.5)
    }
    busy.push({ x: bx, y: by, w: bw, h: bh })
  }
  ctx.restore()

  // ── 字幕瓷砖 ──
  const tiles: Box[] = []
  // 选了别的字幕动画：照它画在字幕砖那一条里（白底粉字），瓷砖就不烧了
  const fxDone = trySubFx(ctx, v, subBand, { fg: ink, hl: ink2, pill: '#ffffff', family: font === 'heavy' ? 'sans' : font, size: Math.min(subBand.h * 0.32, S * 0.075) })
  if (!fxDone && boolParam(v, 'subs', true)) {
    let raw = wstr(v, '__sub', '').replace(/\*\*/g, '').trim()
    let subT = Math.max(0, wnum(v, '__subT', 0))
    const subD = Math.max(0.3, wnum(v, '__subD', 2))
    // 两句之间的短空当（< 1.2 秒）：上一句的瓷砖留着，不空着
    const memoKey = `${item.clipId ?? '?'}|${item.id}`
    const memo = subMemo.get(memoKey)
    if (raw) {
      subMemo.set(memoKey, { text: raw, end: t - subT + subD })
      if (subMemo.size > 32) subMemo.delete(subMemo.keys().next().value as string)
    } else if (memo && t >= memo.end - 0.05 && t - memo.end < 1.2) {
      raw = memo.text
      subT = 99
    }
    const chars = Array.from(raw.replace(/[\s，。,.!?！？、；;：:「」“”"'…—\-]+/g, '')).slice(0, 16)
    if (chars.length) {
      const rows = chars.length > 8 ? 2 : 1
      const per = Math.ceil(chars.length / rows)
      const sz = Math.min(subBand.w / (Math.max(per, 4) * 1.04), (subBand.h / rows) * (rows > 1 ? 0.92 : 0.82), S * 0.2)
      const seed0 = Math.floor(hash(raw.length * 3.1 + (raw.codePointAt(0) ?? 0) * 0.01) * 1000)
      const step = Math.min(0.13, (subD * 0.55) / chars.length)
      chars.forEach((ch, i) => {
        const r = Math.floor(i / per)
        const c = i % per
        const nIn = Math.min(per, chars.length - r * per)
        const rowW = nIn * sz * 1.04
        const jx = (hash(seed0 + i * 1.3) - 0.5) * sz * 0.12
        const jy = (hash(seed0 + i * 2.7) - 0.5) * sz * 0.22 + (c % 2 ? sz * 0.06 : -sz * 0.04)
        const cx = subBand.x + (subBand.w - rowW) / 2 + c * sz * 1.04 + sz / 2 + jx
        const cy = subBand.y + (rows > 1 ? r * sz * 1.04 + sz / 2 : subBand.h / 2) + jy
        const rot = (hash(seed0 + i * 5.9) - 0.5) * 0.22 * tilt
        const k = clamp01((subT - i * step) / 0.28)
        if (k <= 0) return
        const e = easeBack(k)
        const tex = tileTex(ch, sz, font, ink, seed0 + i * 17, hash(seed0 + i) < 0.4 ? `${11 + Math.floor(hash(seed0 + i * 9) * 18)}.${1 + Math.floor(hash(seed0 + i * 4) * 9)}` : '')
        if (!tex) return
        const sz2 = (tex.width * sz) / Math.max(1, Math.round(sz / 4) * 4)
        ctx.save()
        ctx.translate(cx, cy - (1 - e) * sz * 0.35)
        ctx.rotate(rot + (1 - e) * 0.15)
        ctx.scale(0.75 + 0.25 * e, 0.75 + 0.25 * e)
        ctx.globalAlpha = clamp01(k * 2.5)
        ctx.shadowColor = 'rgba(140,30,80,0.18)'
        ctx.shadowBlur = sz * 0.06
        ctx.shadowOffsetY = sz * 0.03
        ctx.drawImage(tex, -sz2 / 2, -sz2 / 2, sz2, sz2)
        ctx.restore()
        tiles.push({ x: cx - sz * 0.55, y: cy - sz * 0.55, w: sz * 1.1, h: sz * 1.1 })
      })
    }
  }
  busy.push(...tiles, grow(subBand, -S * 0.01))

  // ── 重点词：右边黑框排版（大字一框，小字一框） ──
  const words: Array<{ t: number; a: string; b: string; end: number }> = []
  for (const part of wstr(v, 'words', '').split('|')) {
    const m = part.trim().match(/^(\d+(?:\.\d+)?)\s+(.+)$/)
    if (!m) continue
    const [a, b] = m[2].split('/').map((x) => x.trim())
    words.push({ t: parseFloat(m[1]), a: a ?? '', b: b ?? '', end: 0 })
  }
  words.sort((p, q) => p.t - q.t)
  words.forEach((w2, i) => (w2.end = Math.min(w2.t + hold, words[i + 1]?.t ?? Infinity)))
  const wi = words.findIndex((w2) => t >= w2.t && t < w2.end + 0.3)
  if (wi >= 0) {
    const w2 = words[wi]
    const lt = t - w2.t
    const out = Number.isFinite(w2.end) ? clamp01((t - w2.end) / 0.3) : 0
    const bfs = S * (land ? 0.05 : 0.058)
    ctx.save()
    ctx.font = light(bfs, 700)
    const aw = ctx.measureText(w2.a).width
    ctx.font = light(bfs * 0.5, 500)
    const bw2 = w2.b ? ctx.measureText(w2.b).width : 0
    const boxA = { w: aw + bfs * 0.5, h: bfs * 1.32 }
    const boxB = { w: bw2 + bfs * 0.36, h: bfs * 0.78 }
    const totalH = boxA.h + (w2.b ? boxB.h + bfs * 0.18 : 0)
    const right = W - (land ? W * 0.04 : M * 0.6)
    // 候选位置：盘子右下 / 右上 / 中间，挑第一个不压脸、不压素材砖和字幕砖的
    const cands = land ? [H * 0.55, H * 0.35, H * 0.7] : [H * 0.56, H * 0.62, H * 0.5, H * 0.4]
    let y0 = cands[0]
    for (const cy of cands) {
      const bb: Box = { x: right - Math.max(boxA.w, boxB.w), y: cy, w: Math.max(boxA.w, boxB.w), h: totalH }
      if (!busy.some((q) => hit(q, bb))) {
        y0 = cy
        break
      }
    }
    // 先画框（线从左往右拉开），再出字（打字机）
    const kb = easeOut(clamp01(lt / 0.25)) * (1 - out)
    const kt = clamp01((lt - 0.15) / 0.3)
    ctx.lineWidth = Math.max(1, S * 0.0022)
    ctx.strokeStyle = '#111111'
    ctx.textAlign = 'left'
    ctx.textBaseline = 'middle'
    const drawBox = (txt: string, x: number, y: number, bwv: number, bh: number, fsz: number, weight: number): void => {
      ctx.globalAlpha = 1 - out
      ctx.fillStyle = '#ffffff'
      ctx.fillRect(x + bwv * (1 - kb), y, bwv * kb, bh)
      ctx.strokeRect(x + bwv * (1 - kb) + 0.5, y + 0.5, bwv * kb, bh)
      const chars = Array.from(txt)
      const n = Math.ceil(chars.length * kt)
      ctx.fillStyle = '#111111'
      ctx.font = light(fsz, weight)
      ctx.fillText(chars.slice(0, n).join(''), x + (bwv - ctx.measureText(txt).width) / 2, y + bh / 2 + fsz * 0.04)
    }
    drawBox(w2.a, right - boxA.w, y0, boxA.w, boxA.h, bfs, 700)
    if (w2.b) drawBox(w2.b, right - boxB.w, y0 + boxA.h + bfs * 0.18, boxB.w, boxB.h, bfs * 0.5, 500)
    ctx.restore()
    busy.push({ x: right - Math.max(boxA.w, boxB.w), y: y0, w: Math.max(boxA.w, boxB.w), h: totalH })
  }

  // ── 青色细框小标签：散在空当里（躲开脸、盘心、素材砖、字幕砖、排版） ──
  const tags = wstr(v, 'tags', '豆沙色 2|显白 1|黄皮友好|日常 3|通勤 2|秋冬')
    .split('|')
    .map((x) => x.trim())
    .filter(Boolean)
    .slice(0, 10)
  if (tags.length) {
    const gfs = S * 0.026
    const hardP = { x: P.x, y: P.y, r: pr * 0.55 }
    ctx.save()
    ctx.font = light(gfs, 500)
    ctx.strokeStyle = ink2
    ctx.fillStyle = ink2
    ctx.lineWidth = 1
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    const step = S * 0.035
    const cands: Array<{ x: number; y: number; o: number }> = []
    for (let x = step; x < W - step; x += step) for (let y = H * 0.14; y < H * 0.9; y += step) cands.push({ x, y, o: hash(x * 0.031 + y * 0.017 + mk * 0.0) })
    cands.sort((p, q) => p.o - q.o)
    const placed: Box[] = []
    tags.forEach((tg, i) => {
      const tw = ctx.measureText(tg).width + gfs * 0.8
      const th = gfs * 1.5
      const rot = (hash(i * 3.7 + 1) - 0.5) * 1.2
      const k = easeOut(clamp01((t - 0.6 - i * 0.08) / 0.4))
      if (k <= 0) return
      for (const c of cands) {
        const r = Math.max(tw, th) / 2 + 2
        const bb: Box = { x: c.x - r, y: c.y - r, w: r * 2, h: r * 2 }
        if (bb.x < 2 || bb.x + bb.w > W - 2) continue
        if (Math.hypot(c.x - hardP.x, c.y - hardP.y) < hardP.r + r) continue
        if (busy.some((q) => hit(q, bb)) || placed.some((q) => hit(grow(q, gfs * 0.4), bb))) continue
        placed.push(bb)
        const fl = Math.sin(t * 0.9 + i * 1.7) * S * 0.003
        ctx.save()
        ctx.globalAlpha = k * 0.95
        ctx.translate(c.x, c.y + fl)
        ctx.rotate(rot)
        ctx.strokeRect(-tw / 2 + 0.5, -th / 2 + 0.5, tw, th)
        ctx.fillText(tg, 0, gfs * 0.04)
        ctx.restore()
        break
      }
    })
    ctx.restore()
  }
  ctx.restore()
}

export const EB3CERAMIC_PAINTERS: Record<string, Eb3Painter> = {
  'fx-eb3-ceramic': withCards(paintCeramic, { paper: '#fdf1f2', edge: '#111111', fg: '#111111', accent: '#d98a9a', radius: 0 }, 'words')
}

/** 效果面板缩略图：米白纸上一片粉色颗粒、一只白盘、一块歪着的字砖 */
export function paintEb3CeramicThumb(ctx: Ctx, id: string, width: number, height: number): boolean {
  if (!EB3CERAMIC_IDS.has(id)) return false
  const W = width
  const H = height
  const S = Math.min(W, H)
  ctx.save()
  ctx.fillStyle = '#fbfaf6'
  ctx.fillRect(0, 0, W, H)
  ctx.fillStyle = '#ee4b98'
  for (let i = 0; i < 900; i += 1) {
    const x = W * 0.1 + hash(i * 1.3) * W * 0.8
    const y = H * 0.15 + hash(i * 2.9) * H * 0.7
    ctx.fillRect(x, y, 1.4, 1.4)
  }
  ctx.fillStyle = '#ffffff'
  ctx.beginPath()
  ctx.arc(W / 2, H / 2, S * 0.28, 0, TAU)
  ctx.fill()
  const tex = tileTex('瓷', S * 0.3, 'heavy', '#ee4b98', 5, '')
  if (tex) {
    ctx.translate(W * 0.3, H * 0.32)
    ctx.rotate(-0.12)
    ctx.drawImage(tex, -S * 0.16, -S * 0.16, S * 0.32, S * 0.32)
  }
  ctx.restore()
  return true
}
