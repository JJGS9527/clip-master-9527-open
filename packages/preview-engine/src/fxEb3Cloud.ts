/**
 * 视频效果「多层版式」：第三十二种剪辑风格「祥云镂空」（fx-eb3-cloudcut）。
 *
 * 照参考图（正红底上一朵朵米白色的祥云：圆鼓鼓的云头、云头里一圈圈红色卷涡、一条细长的云尾）提炼：
 * 整条片子是一张**正红的剪纸**。主画面、素材 / MG、重点词、字幕都是从红纸上**镂空**出来的矩形窗：
 * 主画面窗里是原画（按脸取景，不抠像），素材窗里是素材，字幕窗 / 重点词窗是米白的底、红色的字；
 * 窗边有一圈纸的厚度（红纸的影子落进窗里）和一道细金线。窗与窗各占一块，**互相不重叠**。
 * 米白的祥云是另一层剪纸，贴在红纸上的空当里（可以压一点窗边，不压脸、不压字），慢慢飘、一圈圈卷涡；
 * 红纸上还有一层暗红的大祥云暗纹。讲到素材时窗子挪位让出位置，素材窗再镂空出来；祥云跟着换位置（缩回去、在新空当里长出来）。
 *
 * 眉头注释不 import 引擎（技能索引自检会把引擎换成桩），元件表照本文件写，改元件时一起改。
 */

import { withCards } from './fxEb3Cards'
import { trySubFx } from './fxEb3Subs'
import { boolParam, numParam as wnum, strParam as wstr, type MotionValues } from './motionParams'
import { effectFont } from './effectFonts'
import { easeInOut, easeOut, type Eb3EffectDef, type Eb3Painter } from './fxEb3'
import { B, C, I, R, Sel, T, clamp, clamp01, faceRect, frameOf, hash, pictOf, sec, timeOf, type Box, type Ctx, type FxItem, type Pict } from './fxWgKit'

export const EB3CLOUD_EFFECT_ASSETS: Eb3EffectDef[] = [
  {
    id: 'fx-eb3-cloudcut',
    name: '祥云镂空（整片：一张正红剪纸，主画面、素材 / MG、重点词、字幕都是红纸上镂空的矩形窗，各占一块不重叠，窗边有纸的厚度和细金线；米白祥云贴在空当里慢慢飘，红纸上有暗红祥云暗纹；讲到素材窗子挪位、素材窗镂空出来。加在口播片段上，不抠像）',
    category: 'eb3',
    durationFrames: 300,
    params: [
      T('title', '顶上印在红纸上的标题（空 = 不要）', '选色日记'),
      T('words', '重点词窗（「秒 文字」用 | 分隔，停 hold 秒；字前面加 % = 大数字卡（数字/说明）、> = 清单卡（a/b/c）、" = 金句卡、= = 对比卡（左/右））', ''),
      T('mlayouts', '素材出来时的版式轮着用（逗号分隔：top 上素材下主画面 / side 左素材右主画面）', 'top,side'),
      C('red', '红纸颜色', '#c1080c'),
      C('cream', '祥云 / 字窗底色', '#fff3d9'),
      C('gold', '窗边金线', '#f0c46a'),
      Sel('font', '字体', 'look', 'serif', [
        ['serif', '思源宋体 Heavy'],
        ['heavy', '思源黑体 Heavy'],
        ['longcang', '龙藏体（毛笔行书）'],
        ['kuaile', '站酷快乐体']
      ]),
      R('clouds', '祥云多少', 'look', 0, 1, 0.01, 0.7),
      R('drift', '祥云飘动', 'anim', 0, 2, 0.01, 1),
      R('depth', '镂空的纸厚（窗里的影子）', 'look', 0, 1, 0.01, 0.6),
      B('rim', '窗边细金线', 'look', true),
      B('pattern', '红纸上的暗红祥云暗纹', 'look', true),
      R('grain', '纸纹', 'look', 0, 1, 0.01, 0.4),
      B('subs', '字幕写进底下的字幕窗（收时间线上的字幕）', 'look', true),
      ...Array.from({ length: 6 }, (_, i) => I(i ? `img${i + 1}` : 'img', `素材 ${i + 1}（进素材窗，按素材起点出来）`)),
      sec(R('hold', '一张素材 / 一个重点词停多久', 'anim', 0.8, 10, 0.01, 3)),
      sec(R('morph', '窗子挪位用时', 'anim', 0.2, 2, 0.01, 0.7))
    ]
  }
]

export const EB3CLOUD_IDS: ReadonlySet<string> = new Set(EB3CLOUD_EFFECT_ASSETS.map((item) => item.id))

type Tools = { values: (i: FxItem) => MotionValues; snapshot: (s: string, w: HTMLCanvasElement) => HTMLCanvasElement | null; image: (p: string) => CanvasImageSource | null }

const lerp = (a: number, b: number, k: number): number => a + (b - a) * k
const lerpBox = (a: Box, b: Box, k: number): Box => ({ x: lerp(a.x, b.x, k), y: lerp(a.y, b.y, k), w: lerp(a.w, b.w, k), h: lerp(a.h, b.h, k) })
const scaleBox = (b: Box, k: number): Box => ({ x: b.x + (b.w * (1 - k)) / 2, y: b.y + (b.h * (1 - k)) / 2, w: b.w * k, h: b.h * k })
const grow = (b: Box, d: number): Box => ({ x: b.x - d, y: b.y - d, w: b.w + d * 2, h: b.h + d * 2 })
const hit = (a: Box, b: Box): boolean => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h
const overlap = (a: Box, b: Box): number => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y))
const seg = (u: number, a: number, b: number): number => clamp01((u - a) / (b - a))
const easeBack = (u: number): number => {
  const k = clamp01(u) - 1
  return 1 + 2.4 * k * k * k + 1.4 * k * k
}
function canvasOf(cv: HTMLCanvasElement | null, W: number, H: number): HTMLCanvasElement {
  const c = cv ?? document.createElement('canvas')
  if (c.width !== W) c.width = W
  if (c.height !== H) c.height = H
  return c
}
const isCjk = (s: string): boolean => /[\u3400-\u9fff\u3040-\u30ff]/.test(s)

// ── 祥云 ────────────────────────────────────────────────────────────

/** 云头（单位 r）：x, y, 半径；第四位 = 这个云头里画不画卷涡 */
const BUMPS: Array<[number, number, number, number]> = [
  [-0.6, 0.14, 0.32, 0],
  [-0.2, -0.2, 0.44, 1],
  [0.34, -0.1, 0.38, 1],
  [0.74, 0.16, 0.28, 0],
  [0.12, 0.22, 0.34, 0],
  [-0.34, 0.26, 0.28, 1]
]
/** 一朵祥云占的框（不含尾巴 = body；dir = 1 时尾巴朝左） */
function cloudBoxes(cx: number, cy: number, r: number, dir: number): { body: Box; all: Box } {
  const bx0 = dir > 0 ? cx - 0.95 * r : cx - 1.05 * r
  const body: Box = { x: bx0, y: cy - 0.68 * r, w: 2 * r, h: 1.24 * r }
  const all: Box = dir > 0 ? { x: cx - 1.8 * r, y: body.y, w: 2.85 * r, h: body.h } : { x: cx - 1.05 * r, y: body.y, w: 2.85 * r, h: body.h }
  return { body, all }
}

/** 一条卷涡：从中心往外转 turns 圈，最外面贴着云头的边 */
function spiral(g: Ctx, x: number, y: number, R0: number, phase: number, turns: number): void {
  const n = 40
  g.beginPath()
  for (let i = 0; i <= n; i += 1) {
    const u = i / n
    const a = phase + u * turns * Math.PI * 2
    const rr = R0 * (0.1 + 0.9 * u)
    const px = x + Math.cos(a) * rr
    const py = y + Math.sin(a) * rr
    if (i === 0) g.moveTo(px, py)
    else g.lineTo(px, py)
  }
  g.stroke()
}

/** 画一朵祥云（实心的云头 + 云尾 + 红色卷涡）；spin = 卷涡慢慢转的角度 */
function drawCloud(g: Ctx, cx: number, cy: number, r: number, dir: number, fill: string, line: string, spin: number, seed: number): void {
  g.save()
  g.translate(cx, cy)
  g.scale(dir, 1)
  g.beginPath()
  for (const [x, y, rr] of BUMPS) {
    g.moveTo((x + rr) * r, y * r)
    g.arc(x * r, y * r, rr * r, 0, Math.PI * 2)
  }
  g.moveTo(0.85 * r, 0.3 * r)
  g.ellipse(0.06 * r, 0.32 * r, 0.8 * r, 0.22 * r, 0, 0, Math.PI * 2)
  // 云尾：从云底往外甩出去的一条细尖
  g.moveTo(-0.5 * r, 0.5 * r)
  g.quadraticCurveTo(-1.1 * r, 0.52 * r, -1.8 * r, 0.26 * r + Math.sin(spin * 0.7 + seed) * 0.04 * r)
  g.quadraticCurveTo(-1.2 * r, 0.32 * r, -0.72 * r, 0.12 * r)
  g.closePath()
  g.fillStyle = fill
  g.fill()
  g.strokeStyle = line
  g.lineCap = 'round'
  g.lineWidth = Math.max(1, r * 0.055)
  BUMPS.forEach(([x, y, rr, sp], i) => {
    if (!sp) return
    spiral(g, x * r, y * r, rr * r * 0.78, spin * (i % 2 ? 1 : -1) + hash(seed + i) * 6, 1.25)
  })
  g.restore()
}

// ── 版式（整幅归一化坐标；竖屏 / 横屏各一套，窗与窗不重叠） ──────────

type Lay = { main: number[]; mat: number[] | null; kw: number[] }
const LAY_P: Record<string, Lay> = {
  solo: { main: [0.13, 0.145, 0.74, 0.555], mat: null, kw: [0.2, 0.725, 0.6, 0.1] },
  top: { main: [0.31, 0.47, 0.62, 0.355], mat: [0.07, 0.145, 0.86, 0.3], kw: [0.07, 0.5, 0.21, 0.29] },
  side: { main: [0.6, 0.145, 0.33, 0.68], mat: [0.07, 0.145, 0.5, 0.42], kw: [0.07, 0.6, 0.5, 0.1] }
}
const LAY_L: Record<string, Lay> = {
  solo: { main: [0.24, 0.16, 0.52, 0.65], mat: null, kw: [0.795, 0.28, 0.16, 0.4] },
  top: { main: [0.585, 0.16, 0.37, 0.5], mat: [0.045, 0.16, 0.51, 0.65], kw: [0.585, 0.69, 0.37, 0.12] },
  side: { main: [0.045, 0.16, 0.37, 0.5], mat: [0.445, 0.16, 0.51, 0.65], kw: [0.045, 0.69, 0.37, 0.12] }
}

type Shot = { t: number; name: string; mat: number }
type Cloud = { x: number; y: number; r: number; dir: number; seed: number }

let redCv: HTMLCanvasElement | null = null
let cloudCv: HTMLCanvasElement | null = null
let grainCv: HTMLCanvasElement | null = null
/** 每张素材最后一帧（「特效 id:素材序号」），素材片段结束后收窗时用；只留最近 12 张 */
const lastPict = new Map<string, HTMLCanvasElement>()

function grainTile(): HTMLCanvasElement | null {
  if (grainCv) return grainCv
  if (typeof document === 'undefined') return null
  const N = 192
  const cv = document.createElement('canvas')
  cv.width = N
  cv.height = N
  const g = cv.getContext('2d')
  if (!g) return null
  const img = g.createImageData(N, N)
  for (let i = 0; i < N * N; i += 1) {
    const v = 255 - hash(i * 3.17 + 0.7) * 34
    img.data[i * 4] = v
    img.data[i * 4 + 1] = v
    img.data[i * 4 + 2] = v - 2
    img.data[i * 4 + 3] = 255
  }
  g.putImageData(img, 0, 0)
  // 几道纸的纤维
  g.strokeStyle = 'rgba(90,40,30,0.12)'
  g.lineWidth = 1
  for (let i = 0; i < 40; i += 1) {
    const x = hash(i * 9.1) * N
    const y = hash(i * 4.3 + 2) * N
    const a = hash(i * 1.7) * Math.PI
    g.beginPath()
    g.moveTo(x, y)
    g.lineTo(x + Math.cos(a) * 14, y + Math.sin(a) * 14)
    g.stroke()
  }
  grainCv = cv
  return cv
}

function paintCloud(work: HTMLCanvasElement, ctx: Ctx, box: Box, item: FxItem, v: MotionValues, tools: Tools): void {
  const { W, H, S, land } = frameOf(work)
  const t = timeOf(item)
  const dur = Math.max(0.5, item.duration ?? 5)
  const snap = tools.snapshot('eb3-cloudcut', work)
  if (!snap || typeof document === 'undefined') return
  const red = wstr(v, 'red', '#c1080c')
  const cream = wstr(v, 'cream', '#fff3d9')
  const gold = wstr(v, 'gold', '#f0c46a')
  const font = wstr(v, 'font', 'serif')
  const hold = clamp(wnum(v, 'hold', 3), 0.5, 20)
  const morph = clamp(wnum(v, 'morph', 0.7), 0.2, 3)
  const drift = clamp(wnum(v, 'drift', 1), 0, 3)
  const depth = clamp01(wnum(v, 'depth', 0.6))
  const LAYS = land ? LAY_L : LAY_P
  const toBox = (q: number[]): Box => ({ x: q[0] * W, y: q[1] * H, w: q[2] * W, h: q[3] * H })

  // ── 固定的几块：标题（印在红纸上）、字幕窗 ──
  const title = wstr(v, 'title', '选色日记').trim()
  const titleZ: Box = land ? { x: W * 0.3, y: H * 0.035, w: W * 0.4, h: H * 0.09 } : { x: W * 0.2, y: H * 0.04, w: W * 0.6, h: H * 0.07 }
  const subOn = boolParam(v, 'subs', true)
  const subZ: Box = land ? { x: W * 0.2, y: H * 0.855, w: W * 0.6, h: H * 0.095 } : { x: W * 0.07, y: H * 0.855, w: W * 0.86, h: H * 0.078 }

  // ── 时间表：讲到素材换素材版式，停 hold 秒回 solo ──
  const matAt = wstr(v, '__materialAt', '').split(',').map((s) => (s.trim() ? parseFloat(s) : Number.NaN))
  const mls = wstr(v, 'mlayouts', 'top,side')
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter((s) => LAYS[s] && s !== 'solo')
  if (!mls.length) mls.push('top')
  const shots: Shot[] = [{ t: 0, name: 'solo', mat: -1 }]
  const mats = matAt.map((at, k) => ({ at, k })).filter((m) => Number.isFinite(m.at) && m.at < dur).sort((a, b) => a.at - b.at)
  mats.forEach((m, i) => {
    shots.push({ t: Math.max(m.at, shots[shots.length - 1].t + 0.05), name: mls[i % mls.length], mat: m.k })
    const nx = mats[i + 1]
    const back = m.at + hold
    if (!nx || nx.at > back + 0.8) shots.push({ t: back, name: 'solo', mat: -1 })
  })
  const shotAt = (tt: number): number => {
    let si = 0
    shots.forEach((s, i) => {
      if (s.t <= tt + 1e-6) si = i
    })
    return si
  }
  const si = shotAt(t)
  const cur = shots[si]
  const prev = si > 0 ? shots[si - 1] : null
  const lc = LAYS[cur.name] ?? LAYS.solo
  const lp = prev ? (LAYS[prev.name] ?? LAYS.solo) : lc

  // 重点词
  const words: Array<{ t: number; text: string; end: number }> = []
  for (const part of wstr(v, 'words', '').split('|')) {
    const m = part.trim().match(/^(\d+(?:\.\d+)?)\s+(.+)$/)
    if (m) words.push({ t: parseFloat(m[1]), text: m[2].trim(), end: 0 })
  }
  words.sort((a, b) => a.t - b.t)
  words.forEach((w2, i) => (w2.end = Math.min(w2.t + hold, words[i + 1]?.t ?? Infinity)))
  const wordAt = (tt: number): number => words.findIndex((w2) => tt >= w2.t && tt < w2.end)

  // ── 窗子挪位分三段：旧素材窗先收、主画面窗挪、新素材窗再镂空出来（窗与窗任何时刻都不叠） ──
  const raw = prev ? clamp01((t - cur.t) / morph) : 1
  const hadMat = !!prev && prev.mat >= 0
  const hasMat = cur.mat >= 0
  let pMain: number
  let pOld = 1
  let pNew = 1
  if (hadMat && hasMat) {
    pOld = seg(raw, 0, 0.35)
    pMain = seg(raw, 0.3, 0.72)
    pNew = seg(raw, 0.65, 1)
  } else if (hadMat) {
    pOld = seg(raw, 0, 0.38)
    pMain = seg(raw, 0.32, 1)
  } else if (hasMat) {
    pMain = seg(raw, 0, 0.6)
    pNew = seg(raw, 0.55, 1)
  } else pMain = raw
  const em = easeInOut(pMain)
  // 弹信息卡（withCards 给的 __cardK）：没素材时主画面窗照「上素材下主画面」的版式挪下去，卡片放进上面让出来的那块；
  // 正在出素材时：side 竖屏放左下的空当，别的版式卡片暂时盖在素材窗上（不压脸）
  const ck = clamp01(wnum(v, '__cardK', 0))
  const cardMode = ck > 0 && !hasMat
  const ek = easeInOut(ck)
  const LC = LAYS.top
  // 片头：每个窗从中心镂空出来（主画面先、字幕窗后）
  const kIn = (d: number): number => easeOut(clamp01((t - d) / 0.5))
  let mainBase = lerpBox(toBox(lp.main), toBox(lc.main), em)
  let kwSlot = lerpBox(toBox(lp.kw), toBox(lc.kw), em)
  if (cardMode) {
    mainBase = lerpBox(mainBase, toBox(LC.main), ek)
    kwSlot = lerpBox(kwSlot, toBox(LC.kw), ek)
  }
  const mainBox = scaleBox(mainBase, kIn(0.05))
  if (ck > 0) {
    const sl = cardMode ? toBox(LC.mat ?? LC.main) : !land && cur.name === 'side' ? toBox([0.07, 0.585, 0.5, 0.24]) : lc.mat ? toBox(lc.mat) : null
    if (sl) v.__cardSlot = `${sl.x},${sl.y},${sl.w},${sl.h}`
  }
  const matDraws: Array<{ b: Box; k: number; since: number }> = []
  if (hadMat && pOld < 1 && lp.mat && prev) matDraws.push({ b: scaleBox(toBox(lp.mat), 1 - easeInOut(pOld)), k: prev.mat, since: t - prev.t })
  if (hasMat && lc.mat && pNew > 0) matDraws.push({ b: scaleBox(toBox(lc.mat), easeOut(pNew)), k: cur.mat, since: t - cur.t - (hadMat ? morph * 0.65 : morph * 0.55) })
  const subBox = subOn ? scaleBox(subZ, kIn(0.25)) : null

  const wi = wordAt(t)
  let kwBox: Box | null = null
  if (wi >= 0) {
    const w2 = words[wi]
    const kin = easeBack(clamp01((t - w2.t) / 0.38))
    const kout = Number.isFinite(w2.end) ? 1 - easeInOut(clamp01((t - (w2.end - 0.25)) / 0.25)) : 1
    const k = Math.min(kin, kout)
    if (k > 0.01) kwBox = scaleBox(kwSlot, k)
  }

  // 主画面窗里怎么取景：铺满窗（cover），脸在窗的 42% 高，不露出源画面外
  const face0 = faceRect(item, box, null)
  const viewOf = (r: Box): { s: number; tx: number; ty: number } => {
    const s = Math.max(r.w / box.w, r.h / box.h, (r.w * 0.3) / Math.max(1, face0.w))
    const fx = face0.x + face0.w / 2
    const fy = face0.y + face0.h / 2
    const tx = clamp(r.x + r.w / 2 - fx * s, r.x + r.w - (box.x + box.w) * s, r.x - box.x * s)
    const ty = clamp(r.y + r.h * 0.42 - fy * s, r.y + r.h - (box.y + box.h) * s, r.y - box.y * s)
    return { s, tx, ty }
  }
  const faceIn = (r: Box): Box => {
    const vw = viewOf(r)
    return { x: face0.x * vw.s + vw.tx, y: face0.y * vw.s + vw.ty - face0.h * vw.s * 0.3, w: face0.w * vw.s, h: face0.h * vw.s * 1.5 }
  }

  // ── 1. 窗里的东西（下面一层） ──
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalAlpha = 1
  ctx.globalCompositeOperation = 'source-over'
  ctx.fillStyle = cream
  ctx.fillRect(0, 0, W, H)
  if (mainBox.w > 2 && mainBox.h > 2) {
    const vw = viewOf(mainBox)
    ctx.save()
    ctx.beginPath()
    ctx.rect(mainBox.x, mainBox.y, mainBox.w, mainBox.h)
    ctx.clip()
    ctx.setTransform(vw.s, 0, 0, vw.s, vw.tx, vw.ty)
    ctx.drawImage(snap, 0, 0)
    ctx.restore()
  }
  for (const md of matDraws) {
    const b = md.b
    if (b.w < 3 || b.h < 3) continue
    const mkey = `${item.id}:${md.k}`
    let pict: Pict | null = pictOf(tools.image(wstr(v, md.k ? `img${md.k + 1}` : 'img', '')) ?? null)
    if (pict) {
      const sc = Math.min(1, 720 / Math.max(pict.iw, pict.ih))
      const cw = Math.max(2, Math.round(pict.iw * sc))
      const ch = Math.max(2, Math.round(pict.ih * sc))
      const keep = canvasOf(lastPict.get(mkey) ?? null, cw, ch)
      const kg = keep.getContext('2d')
      if (kg) {
        kg.setTransform(1, 0, 0, 1, 0, 0)
        kg.clearRect(0, 0, cw, ch)
        kg.drawImage(pict.img, 0, 0, cw, ch)
        lastPict.delete(mkey)
        lastPict.set(mkey, keep)
        if (lastPict.size > 12) lastPict.delete(lastPict.keys().next().value as string)
      }
    } else {
      const keep = lastPict.get(mkey)
      if (keep) pict = { img: keep, iw: keep.width, ih: keep.height }
    }
    // 素材窗的完整大小按版式算（窗是从中心镂空开的，画面不跟着缩）
    const full = md === matDraws[matDraws.length - 1] && hasMat && lc.mat ? toBox(lc.mat) : lp.mat ? toBox(lp.mat) : b
    ctx.save()
    ctx.beginPath()
    ctx.rect(b.x, b.y, b.w, b.h)
    ctx.clip()
    if (pict) {
      const s = Math.max(full.w / pict.iw, full.h / pict.ih)
      ctx.drawImage(pict.img, full.x + full.w / 2 - (pict.iw * s) / 2, full.y + full.h / 2 - (pict.ih * s) / 2, pict.iw * s, pict.ih * s)
    } else {
      // 素材还没给画面：米白底上一朵红祥云
      drawCloud(ctx, b.x + b.w * 0.56, b.y + b.h / 2, Math.min(b.w, b.h) * 0.28, 1, red, cream, t * 0.6, 3)
    }
    ctx.restore()
  }
  // 字幕：米白窗里红字，一个字一个字印出来（窗一直开着，换句子窗不动）
  // 选了别的字幕动画：照它画进字幕窗（窗矮，字号按两行放得下取；窗外会被红纸盖住）
  const fxDone = !!subBox && subBox.w > 4 && trySubFx(ctx, v, subBox, { fg: red, hl: '#5e0306', family: font, size: subBox.h * 0.34 })
  if (!fxDone && subBox && subBox.w > 4) {
    const sub = wstr(v, '__sub', '').replace(/\*\*/g, '').trim()
    if (sub) {
      const subT = Math.max(0, wnum(v, '__subT', 0))
      const chars = Array.from(sub)
      const n = Math.ceil(chars.length * clamp01((subT - 0.03) / 0.32))
      let fs = subBox.h * 0.56
      ctx.font = effectFont(font, fs)
      const tw = ctx.measureText(sub).width
      if (tw > subBox.w * 0.9) fs *= (subBox.w * 0.9) / tw
      ctx.font = effectFont(font, fs)
      const fw = ctx.measureText(sub).width
      ctx.fillStyle = red
      ctx.textAlign = 'left'
      ctx.textBaseline = 'middle'
      ctx.fillText(chars.slice(0, n).join(''), subBox.x + (subBox.w - fw) / 2, subBox.y + subBox.h * 0.53)
    }
  }
  // 重点词：米白窗里撑满的红字（窗是竖的、字是中文就竖着写）
  if (kwBox && wi >= 0) {
    const text = words[wi].text
    const full = kwSlot
    const vert = full.h > full.w * 1.3 && isCjk(text)
    ctx.save()
    ctx.beginPath()
    ctx.rect(kwBox.x, kwBox.y, kwBox.w, kwBox.h)
    ctx.clip()
    ctx.fillStyle = red
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    const cx = kwBox.x + kwBox.w / 2
    const cy = kwBox.y + kwBox.h / 2
    const kk = kwBox.w / Math.max(1, full.w)
    if (vert) {
      const chars = Array.from(text).slice(0, 6)
      const fs = Math.min(full.w * 0.66, (full.h * 0.84) / chars.length) * kk
      ctx.font = effectFont(font, fs)
      chars.forEach((ch, i) => ctx.fillText(ch, cx, cy + (i - (chars.length - 1) / 2) * fs * 1.04))
    } else {
      let fs = full.h * 0.6
      ctx.font = effectFont(font, fs)
      const tw = ctx.measureText(text).width
      if (tw > full.w * 0.86) fs *= (full.w * 0.86) / tw
      ctx.font = effectFont(font, fs * kk)
      ctx.fillText(text, cx, cy + fs * kk * 0.03)
    }
    ctx.restore()
  }

  // ── 2. 红纸：暗纹 → 挖掉所有窗 → 带影子盖上去（影子落进窗里就是纸的厚度） ──
  const holes: Box[] = [mainBox, ...matDraws.map((m) => m.b)]
  if (subBox) holes.push(subBox)
  if (kwBox) holes.push(kwBox)
  redCv = canvasOf(redCv, W, H)
  const rg = redCv.getContext('2d')
  if (!rg) {
    ctx.restore()
    return
  }
  rg.setTransform(1, 0, 0, 1, 0, 0)
  rg.globalCompositeOperation = 'source-over'
  rg.globalAlpha = 1
  rg.fillStyle = red
  rg.fillRect(0, 0, W, H)
  if (boolParam(v, 'pattern', true)) {
    // 暗纹：几朵大祥云，比红纸深一点，几乎不动
    rg.globalAlpha = 0.16
    const pr = S * 0.2
    for (let i = 0; i < 7; i += 1) {
      const x = (((i * 0.37 + 0.12) % 1) + (Math.sin(t * 0.05 + i) * 0.01)) * W
      const y = ((i * 0.53 + 0.07) % 1) * H
      drawCloud(rg, x, y, pr * (0.8 + hash(i * 3.3) * 0.5), i % 2 ? 1 : -1, '#5e0003', red, t * 0.1, i * 7)
    }
    rg.globalAlpha = 1
  }
  rg.globalCompositeOperation = 'destination-out'
  rg.fillStyle = '#000'
  for (const b of holes) if (b.w > 1 && b.h > 1) rg.fillRect(b.x, b.y, b.w, b.h)
  rg.globalCompositeOperation = 'source-over'
  ctx.save()
  if (depth > 0) {
    ctx.shadowColor = `rgba(50,0,0,${0.35 + depth * 0.35})`
    ctx.shadowBlur = S * 0.022 * depth
    ctx.shadowOffsetX = S * 0.005 * depth
    ctx.shadowOffsetY = S * 0.008 * depth
  }
  ctx.drawImage(redCv, 0, 0)
  ctx.restore()
  if (boolParam(v, 'rim', true)) {
    ctx.strokeStyle = gold
    const lw = Math.max(1, S * 0.0035)
    ctx.lineWidth = lw
    for (const b of holes) if (b.w > lw * 6 && b.h > lw * 6) ctx.strokeRect(b.x - lw * 1.2, b.y - lw * 1.2, b.w + lw * 2.4, b.h + lw * 2.4)
  }

  // ── 3. 标题：米白宋体印在红纸上，两边一道金线 ──
  let titleBox: Box | null = null
  if (title) {
    const k = easeOut(clamp01((t - 0.1) / 0.5))
    let fs = titleZ.h * 0.78
    ctx.font = effectFont(font, fs)
    const tw0 = ctx.measureText(title).width
    if (tw0 > titleZ.w) fs *= titleZ.w / tw0
    ctx.font = effectFont(font, fs)
    const tw = ctx.measureText(title).width
    const cx = W / 2
    const cy = titleZ.y + titleZ.h / 2
    ctx.save()
    ctx.globalAlpha = k
    ctx.fillStyle = cream
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(title, cx, cy + (1 - k) * fs * 0.3)
    ctx.strokeStyle = gold
    ctx.lineWidth = Math.max(1, S * 0.003)
    const lx = tw / 2 + fs * 0.4
    const ll = Math.min(W * 0.1, (W - tw) / 2 - fs * 0.6) * k
    if (ll > 4) {
      ctx.beginPath()
      ctx.moveTo(cx - lx, cy)
      ctx.lineTo(cx - lx - ll, cy)
      ctx.moveTo(cx + lx, cy)
      ctx.lineTo(cx + lx + ll, cy)
      ctx.stroke()
    }
    ctx.restore()
    titleBox = { x: cx - tw / 2 - fs * 0.3, y: cy - fs * 0.62, w: tw + fs * 0.6, h: fs * 1.24 }
  }

  // ── 4. 祥云：贴在空当里（压一点窗边可以，不压脸 / 字 / 标题），每换一次「状态」就缩回去、在新空当里长出来 ──
  const density = clamp01(wnum(v, 'clouds', 0.7))
  /** 某个状态（版式 + 有没有重点词窗）下祥云放哪：网格取点，大的先放 */
  const cloudsOf = (shotIdx: number, kwOn: boolean, card = false): Cloud[] => {
    if (density <= 0) return []
    // card = 弹卡片时主画面挪下去的版式（上面那块留给卡片，不算窗）
    const L = card ? LC : (LAYS[shots[shotIdx].name] ?? LAYS.solo)
    const main = toBox(L.main)
    const wins: Box[] = [main]
    if (!card && shots[shotIdx].mat >= 0 && L.mat) wins.push(toBox(L.mat))
    const hard: Box[] = [grow(faceIn(main), S * 0.02)]
    if (subOn) hard.push(grow(subZ, S * 0.01))
    if (kwOn) hard.push(grow(toBox(L.kw), S * 0.01))
    if (titleBox) hard.push(grow(titleBox, S * 0.01))
    const out: Cloud[] = []
    const classes: Array<[number, number]> = [
      [S * 0.17, Math.round(2 * density)],
      [S * 0.12, Math.round(3 * density)],
      [S * 0.08, Math.round(3 * density)],
      [S * 0.055, Math.round(4 * density)]
    ]
    const step = S * 0.028
    const cands: Array<{ x: number; y: number; o: number }> = []
    for (let x = step; x < W; x += step) for (let y = step; y < H; y += step) cands.push({ x, y, o: hash(x * 0.013 + y * 0.071 + shotIdx * 3.7 + (kwOn ? 9 : 0)) })
    cands.sort((a, b) => a.o - b.o)
    classes.forEach(([r, n], ci) => {
      let got = 0
      for (const c of cands) {
        if (got >= n) break
        const dir = c.x < W / 2 ? 1 : -1
        const { body, all } = cloudBoxes(c.x, c.y, r, dir)
        if (body.x < 2 || body.x + body.w > W - 2 || body.y < 2 || body.y + body.h > H - 2) continue
        if (hard.some((h) => hit(h, all))) continue
        // 窗边：云身压进窗里不超过 18%
        const ba = body.w * body.h
        if (wins.some((w2) => overlap(w2, body) > ba * 0.18)) continue
        if (out.some((o) => hit(grow(cloudBoxes(o.x, o.y, o.r, o.dir).body, S * 0.015), body))) continue
        out.push({ x: c.x, y: c.y, r, dir, seed: ci * 31 + got * 7 + shotIdx })
        got += 1
      }
    })
    return out
  }
  // 状态切换的时刻：换版式、重点词窗开 / 关
  const changes = [...shots.map((s) => s.t), ...words.flatMap((w2) => [w2.t, w2.end])].filter((x) => Number.isFinite(x) && x <= t + 1e-6)
  const tc = changes.length ? Math.max(...changes) : 0
  const curKey = { s: si, kw: wi >= 0 }
  const before = tc > 0.001 ? { s: shotAt(tc - 0.001), kw: wordAt(tc - 0.001) >= 0 } : null
  const curCl = cloudsOf(curKey.s, curKey.kw)
  const oldCl = before && (before.s !== curKey.s || before.kw !== curKey.kw) ? cloudsOf(before.s, before.kw) : null
  const layoutMoved = !!before && before.s !== curKey.s
  const delay = layoutMoved ? morph * 0.85 : 0.12
  const same = (a: Cloud, b: Cloud): boolean => a.r === b.r && a.dir === b.dir && Math.abs(a.x - b.x) < a.r * 0.4 && Math.abs(a.y - b.y) < a.r * 0.4
  type DrawC = Cloud & { k: number }
  const drawList: DrawC[] = []
  const lt = t - tc
  if (oldCl) {
    for (const o of oldCl) {
      if (curCl.some((n) => same(n, o))) continue
      const k = 1 - easeInOut(clamp01(lt / 0.3))
      if (k > 0.01) drawList.push({ ...o, k })
    }
  }
  for (const n of curCl) {
    const keep = oldCl ? oldCl.some((o) => same(n, o)) : false
    // 片头：祥云在窗子都开好以后一朵朵长出来
    const d0 = oldCl ? delay : 0.55
    const k = keep || (!oldCl && tc > 0.001) ? 1 : easeBack(clamp01((t - tc - d0 - (n.seed % 5) * 0.05) / 0.45))
    if (k > 0.01) drawList.push({ ...n, k })
  }
  // 弹卡片挪窗时：原来的祥云里会压到新主画面窗 / 脸的先缩回去，卡片版式下的祥云后长出来
  if (cardMode) {
    const cardCl = cloudsOf(si, wi >= 0, true)
    const kOut = 1 - easeInOut(seg(ck, 0, 0.5))
    const kNew = easeBack(seg(ck, 0.5, 1))
    for (let i = drawList.length - 1; i >= 0; i -= 1) {
      if (cardCl.some((n) => same(n, drawList[i]))) continue
      drawList[i].k *= kOut
      if (drawList[i].k <= 0.01) drawList.splice(i, 1)
    }
    for (const n of cardCl) if (!curCl.some((o) => same(n, o)) && kNew > 0.01) drawList.push({ ...n, k: kNew })
  }
  if (drawList.length) {
    cloudCv = canvasOf(cloudCv, W, H)
    const cg = cloudCv.getContext('2d')
    if (cg) {
      cg.setTransform(1, 0, 0, 1, 0, 0)
      cg.clearRect(0, 0, W, H)
      for (const c of drawList) {
        const dx = Math.sin(t * 0.35 + c.seed * 1.7) * c.r * 0.16 * drift
        const dy = Math.sin(t * 0.52 + c.seed * 2.3) * c.r * 0.07 * drift
        drawCloud(cg, c.x + dx, c.y + dy, c.r * c.k, c.dir, cream, red, t * 0.5 * drift, c.seed)
      }
      ctx.save()
      // 祥云是另一层剪纸：落一点影子在红纸上
      ctx.shadowColor = 'rgba(60,0,0,0.4)'
      ctx.shadowBlur = S * 0.012
      ctx.shadowOffsetX = S * 0.003
      ctx.shadowOffsetY = S * 0.005
      ctx.drawImage(cloudCv, 0, 0)
      ctx.restore()
    }
  }

  // ── 5. 纸纹 ──
  const gr = clamp01(wnum(v, 'grain', 0.4))
  const tile = gr > 0.01 ? grainTile() : null
  if (tile) {
    const pat = ctx.createPattern(tile, 'repeat')
    if (pat) {
      ctx.globalCompositeOperation = 'multiply'
      ctx.globalAlpha = gr
      ctx.fillStyle = pat
      ctx.fillRect(0, 0, W, H)
    }
  }
  ctx.restore()
}

export const EB3CLOUD_PAINTERS: Record<string, Eb3Painter> = {
  'fx-eb3-cloudcut': withCards(paintCloud, { paper: '#fff8ee', edge: '#c0392b', fg: '#7a1f1f', accent: '#c0392b' }, 'words')
}

/** 效果面板缩略图：红纸上一块镂空的米白窗 + 一朵祥云 */
export function paintEb3CloudThumb(ctx: Ctx, id: string, width: number, height: number): boolean {
  if (!EB3CLOUD_IDS.has(id)) return false
  const W = width
  const H = height
  const S = Math.min(W, H)
  ctx.save()
  ctx.fillStyle = '#c1080c'
  ctx.fillRect(0, 0, W, H)
  ctx.fillStyle = '#fff3d9'
  ctx.fillRect(W * 0.18, H * 0.16, W * 0.64, H * 0.4)
  ctx.strokeStyle = '#f0c46a'
  ctx.lineWidth = Math.max(1, S * 0.012)
  ctx.strokeRect(W * 0.18, H * 0.16, W * 0.64, H * 0.4)
  drawCloud(ctx, W * 0.58, H * 0.76, S * 0.17, 1, '#fff3d9', '#c1080c', 0, 2)
  ctx.restore()
  return true
}
