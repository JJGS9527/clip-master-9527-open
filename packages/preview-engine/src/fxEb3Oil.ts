/**
 * 视频效果「多层版式」：第三十四种剪辑风格「厚涂油画」（fx-eb3-oilpaint）。
 *
 * 照参考图（钴蓝底上一刀刀刮出来的油画笔触；上半页两行厚涂的荧光绿大字，笔画圆鼓鼓、边上有颜料堆起来的高光和阴影；
 * 中间一盆茉莉、两只厚涂的白兔子；左右两列竖排的白色小字）提炼：
 * 整条片子是**一张还没干的厚涂油画**。所有东西都是颜料堆出来的，带笔触的起伏、落一点影子：
 * - 底：一整张亮色油画布（默认钴蓝），刷子来回刷的笔触 + 颜料的起伏，一直在。
 * - 上半页：两行厚涂大字（标题），讲到重点词时一笔笔被底色刷掉、再一笔笔刷出重点词（换色）。
 * - 中间：抠像的人也被画成油画（色块化 + 笔触 + 加饱和），外面一圈厚厚的奶白颜料边，像参考图里的白兔子；
 *   没抠像就是一张带厚涂画框的小油画。
 * - 讲到素材：人缩到下面一角，上面一笔笔刷出一张带奶白厚涂边框的素材油画（素材也可以画成油画）。
 * - 底下一道深一点的颜料刷痕，字幕是上面一行厚涂奶白字，一个字一个字刷出来。
 * - 空白处厚涂小东西：白兔子、小白花、叶子、颜料点（都躲开人、脸、字、素材），左右两列竖排小字（side）。
 * - 片头：几道大刷子从左往右刷过原画面，刷过的地方就是油画。
 *
 * 眉头注释不 import 引擎（技能索引自检会把引擎换成桩），元件表照本文件写，改元件时一起改。
 */

import { withCards } from './fxEb3Cards'
import { trySubFx } from './fxEb3Subs'
import { boolParam, numParam as wnum, strParam as wstr, type MotionValues } from './motionParams'
import { effectFont } from './effectFonts'
import { easeInOut, type Eb3EffectDef, type Eb3Painter } from './fxEb3'
import { B, C, I, R, Sel, T, clamp, clamp01, faceRect, frameOf, hash, isMatted, pictOf, sec, timeOf, type Box, type Ctx, type FxItem, type Pict } from './fxWgKit'

/** bg 画布底色、title 标题颜料、accent 重点词颜料、cream 奶白（人边 / 字幕 / 兔子）、leaf 叶子 */
const THEMES: Record<string, { bg: string; title: string; accent: string; cream: string; leaf: string }> = {
  jasmine: { bg: '#1d8ef0', title: '#bff23c', accent: '#ff9a2e', cream: '#f4f1e8', leaf: '#3fbf3a' },
  sunset: { bg: '#f2662b', title: '#ffe14a', accent: '#2a5bff', cream: '#fff3e2', leaf: '#2f9e57' },
  forest: { bg: '#2d8a4e', title: '#ffd84a', accent: '#ff6f91', cream: '#f6f2e4', leaf: '#b7e34a' },
  rose: { bg: '#f06c9b', title: '#fff36b', accent: '#2c5cff', cream: '#fff6ee', leaf: '#3fae5a' },
  night: { bg: '#1c2c78', title: '#ffd23f', accent: '#ff7a45', cream: '#f3efe2', leaf: '#56c46a' }
}

export const EB3OIL_EFFECT_ASSETS: Eb3EffectDef[] = [
  {
    id: 'fx-eb3-oilpaint',
    name: '厚涂油画（整片：一张没干的厚涂油画，亮色油画布上刷子笔触一直在；上半页两行厚涂大字标题，讲到重点词一笔笔刷掉换成重点词；抠像的人画成油画、外面一圈厚厚的奶白颜料边；讲到素材人缩到一角，上面刷出一张带厚涂边框的素材油画；底下一道颜料刷痕上是厚涂字幕；空白处厚涂白兔子、小白花、叶子。最好加在 matte_layer 抠好的层上，没抠就是一张带厚涂画框的小油画）',
    category: 'eb3',
    durationFrames: 300,
    params: [
      T('title', '上半页的厚涂大字（/ 换行，最多 2 行）', '今日/色号'),
      T('words', '重点词（「秒 文字」用 | 分隔，/ 换行；刷掉标题换成它，停 hold 秒；字前面加 % = 大数字卡（数字/说明）、> = 清单卡（a/b/c）、" = 金句卡、= = 对比卡（左/右））', ''),
      T('side', '左右两列竖排小字（左|右，空 = 不要）', '每天一支|涂对颜色'),
      Sel('theme', '配色', 'look', 'jasmine', [
        ['jasmine', '钴蓝底 + 荧光绿字（参考图）'],
        ['sunset', '橘红底 + 柠檬黄字'],
        ['forest', '森林绿底 + 鹅黄字'],
        ['rose', '玫粉底 + 柠檬黄字'],
        ['night', '深蓝底 + 金黄字']
      ]),
      C('bg', '画布底色（空 = 跟配色）', ''),
      Sel('font', '大字字体', 'look', 'kuaile', [
        ['kuaile', '站酷快乐体（圆鼓鼓）'],
        ['fraunces', 'Fraunces Soft（英文圆润衬线）'],
        ['luckiest', 'Luckiest Guy（英文卡通）'],
        ['heavy', '思源黑体 Heavy']
      ]),
      Sel('sfont', '字幕字体', 'look', 'heavy', [
        ['heavy', '思源黑体 Heavy'],
        ['kuaile', '站酷快乐体'],
        ['marker', '霞鹜漫黑（手写感）']
      ]),
      R('paint', '人 / 主画面画成油画的程度（0 = 原画）', 'look', 0, 1, 0.01, 0.75),
      Sel('mtone', '素材', 'look', 'oil', [
        ['oil', '画成油画'],
        ['color', '原画']
      ]),
      Sel('person', '主画面', 'look', 'auto', [
        ['auto', '抠了像就是人形，没抠就是带画框的小油画'],
        ['cutout', '抠像人形（奶白颜料边）'],
        ['window', '带厚涂画框的小油画']
      ]),
      R('rim', '人形外面奶白颜料边的粗细（0 = 不要）', 'look', 0, 2, 0.01, 1),
      R('scale', '人物大小', 'look', 0.6, 1.5, 0.01, 1),
      R('deco', '空白处厚涂小东西多少', 'look', 0, 1, 0.01, 0.7),
      B('rabbit', '空白处画厚涂白兔子', 'look', true),
      R('relief', '颜料起伏（笔触多明显）', 'look', 0, 1.5, 0.01, 1),
      B('subs', '字幕写成底下的厚涂字（收时间线上的字幕）', 'look', true),
      ...Array.from({ length: 6 }, (_, i) => I(i ? `img${i + 1}` : 'img', `素材 ${i + 1}（刷成一张素材油画，按素材起点出来）`)),
      sec(R('hold', '一张素材 / 一个重点词停多久', 'anim', 0.8, 10, 0.01, 3)),
      sec(R('morph', '人挪位 / 刷出来用时', 'anim', 0.2, 2, 0.01, 0.7))
    ]
  }
]

export const EB3OIL_IDS: ReadonlySet<string> = new Set(EB3OIL_EFFECT_ASSETS.map((item) => item.id))

type Tools = { values: (i: FxItem) => MotionValues; snapshot: (s: string, w: HTMLCanvasElement) => HTMLCanvasElement | null; image: (p: string) => CanvasImageSource | null }

const lerp = (a: number, b: number, k: number): number => a + (b - a) * k
const hit = (a: Box, b: Box): boolean => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h
const grow = (b: Box, d: number): Box => ({ x: b.x - d, y: b.y - d, w: b.w + d * 2, h: b.h + d * 2 })
const seg = (u: number, a: number, b: number): number => clamp01((u - a) / (b - a))
const easeBack = (u: number): number => {
  const k = clamp01(u) - 1
  return 1 + 2.4 * k * k * k + 1.4 * k * k
}
const isCjk = (s: string): boolean => /[\u3400-\u9fff\u3040-\u30ff\uac00-\ud7af]/.test(s)
function canvasOf(cv: HTMLCanvasElement | null, W: number, H: number): HTMLCanvasElement {
  const c = cv ?? document.createElement('canvas')
  if (c.width !== W) c.width = W
  if (c.height !== H) c.height = H
  return c
}
const hex = (s: string): [number, number, number] => {
  const n = parseInt(s.replace('#', '').slice(0, 6), 16) || 0
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}
/** 颜色往白 (k > 0) / 往黑 (k < 0) 推 */
function shade(c: string, k: number): string {
  const [r, g, b] = hex(c)
  const f = (x: number): number => Math.round(k >= 0 ? x + (255 - x) * k : x * (1 + k))
  return `rgb(${f(r)},${f(g)},${f(b)})`
}

// ── 笔触纹理（中灰底上一道道带亮边 / 暗边的短笔触：overlay 叠上去就是颜料的起伏） ──

const ridgeCache = new Map<string, HTMLCanvasElement>()
function ridgeTex(W: number, H: number, S: number): HTMLCanvasElement {
  const key = `${W}x${H}`
  const hitC = ridgeCache.get(key)
  if (hitC) return hitC
  const cv = document.createElement('canvas')
  cv.width = W
  cv.height = H
  const g = cv.getContext('2d')
  if (g) {
    g.fillStyle = '#808080'
    g.fillRect(0, 0, W, H)
    g.lineCap = 'round'
    const n = Math.round((W * H) / (S * S * 0.0035))
    for (let i = 0; i < n; i += 1) {
      const x = hash(i * 1.37 + 0.2) * W
      const y = hash(i * 2.91 + 0.7) * H
      // 刷子来回刷：长、接近水平、彼此差不多平行，起伏柔和（太碎太硬就像一地小棍）
      const a = (hash(i * 0.73 + 5.1) - 0.5) * 0.55
      const L = S * (0.06 + hash(i * 4.7) * 0.12)
      const w = S * (0.009 + hash(i * 6.1) * 0.016)
      const dx = Math.cos(a) * L
      const dy = Math.sin(a) * L
      const nx = -Math.sin(a) * w * 0.4
      const ny = Math.cos(a) * w * 0.4
      const bow = (hash(i * 7.7) - 0.5) * S * 0.012
      g.lineWidth = w
      g.strokeStyle = `rgba(255,255,255,${0.07 + hash(i * 8.3) * 0.1})`
      g.beginPath()
      g.moveTo(x - nx, y - ny)
      g.quadraticCurveTo(x + dx / 2 - nx, y + dy / 2 - ny + bow, x + dx - nx, y + dy - ny)
      g.stroke()
      g.strokeStyle = `rgba(0,0,0,${0.07 + hash(i * 9.7) * 0.1})`
      g.beginPath()
      g.moveTo(x + nx, y + ny)
      g.quadraticCurveTo(x + dx / 2 + nx, y + dy / 2 + ny + bow, x + dx + nx, y + dy + ny)
      g.stroke()
    }
  }
  if (ridgeCache.size > 4) ridgeCache.clear()
  ridgeCache.set(key, cv)
  return cv
}

/** 油画布：底色 + 一大片深深浅浅的刷痕 + 笔触起伏（只按尺寸和颜色缓存） */
const canvasCache = new Map<string, HTMLCanvasElement>()
function paintedCanvas(W: number, H: number, S: number, color: string, relief: number): HTMLCanvasElement {
  const key = `${W}x${H}:${color}:${relief.toFixed(2)}`
  const c0 = canvasCache.get(key)
  if (c0) return c0
  const cv = document.createElement('canvas')
  cv.width = W
  cv.height = H
  const g = cv.getContext('2d')
  if (g) {
    g.fillStyle = color
    g.fillRect(0, 0, W, H)
    g.lineCap = 'round'
    const n = Math.round((W * H) / (S * S * 0.012))
    for (let i = 0; i < n; i += 1) {
      const x = hash(i * 5.17 + 1.1) * W
      const y = hash(i * 7.31 + 2.3) * H
      const a = (hash(i * 1.9) - 0.5) * 0.7
      const L = S * (0.15 + hash(i * 2.2) * 0.3)
      g.lineWidth = S * (0.04 + hash(i * 3.1) * 0.06)
      g.strokeStyle = shade(color, (hash(i * 4.4) - 0.5) * 0.16)
      g.globalAlpha = 0.25 + hash(i * 6.6) * 0.25
      g.beginPath()
      g.moveTo(x, y)
      g.quadraticCurveTo(x + Math.cos(a) * L * 0.5, y + Math.sin(a) * L * 0.5 + (hash(i * 8.8) - 0.5) * S * 0.02, x + Math.cos(a) * L, y + Math.sin(a) * L)
      g.stroke()
    }
    g.globalAlpha = Math.min(1, 0.7 * relief)
    g.globalCompositeOperation = 'overlay'
    g.drawImage(ridgeTex(W, H, S), 0, 0)
    g.globalAlpha = 1
    g.globalCompositeOperation = 'source-over'
  }
  if (canvasCache.size > 6) canvasCache.clear()
  canvasCache.set(key, cv)
  return cv
}

/**
 * 把 layer 上画好的东西变成「颜料」：笔触起伏叠在它自己身上（source-atop），再带一点影子画到 ctx 上。
 * layer 用完就清掉，可以反复用。
 */
function paintDown(ctx: Ctx, layer: HTMLCanvasElement, S: number, relief: number, lift = 1): void {
  const g = layer.getContext('2d')
  if (!g) return
  g.save()
  g.setTransform(1, 0, 0, 1, 0, 0)
  // 笔触用 overlay 混进颜料；overlay 会把透明的地方也染上灰，混完按事先存好的 alpha 剪回去
  if (relief > 0.01) {
    g.globalCompositeOperation = 'overlay'
    g.globalAlpha = Math.min(1, relief)
    g.drawImage(ridgeTex(layer.width, layer.height, S), 0, 0)
    g.globalCompositeOperation = 'destination-in'
    g.globalAlpha = 1
    g.drawImage(layerAlpha(layer), 0, 0)
  }
  g.restore()
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.shadowColor = 'rgba(10,20,60,0.38)'
  ctx.shadowBlur = S * 0.012 * lift
  ctx.shadowOffsetX = S * 0.004 * lift
  ctx.shadowOffsetY = S * 0.007 * lift
  ctx.drawImage(layer, 0, 0)
  ctx.restore()
  g.setTransform(1, 0, 0, 1, 0, 0)
  g.clearRect(0, 0, layer.width, layer.height)
}

/** overlay 会把透明处也染上灰：画 overlay 前先存一份 alpha，混完用 destination-in 剪回去 */
let alphaCv: HTMLCanvasElement | null = null
const alphaStash = new WeakMap<HTMLCanvasElement, HTMLCanvasElement>()
function stashAlpha(layer: HTMLCanvasElement): void {
  alphaCv = canvasOf(alphaCv, layer.width, layer.height)
  const g = alphaCv.getContext('2d')
  if (!g) return
  g.setTransform(1, 0, 0, 1, 0, 0)
  g.clearRect(0, 0, alphaCv.width, alphaCv.height)
  g.drawImage(layer, 0, 0)
  alphaStash.set(layer, alphaCv)
}
function layerAlpha(layer: HTMLCanvasElement): HTMLCanvasElement {
  return alphaStash.get(layer) ?? layer
}

/** 厚涂字：底下一层暗色（阴影那面），上面错开一点的本色，再一道细高光（颜料堆起来的边） */
function impastoText(g: Ctx, text: string, font: string, fs: number, x: number, y: number, color: string, seed: number, align: CanvasTextAlign = 'center', bold = 1): void {
  const f = isCjk(text) && (font === 'fraunces' || font === 'luckiest') ? 'kuaile' : font
  g.font = effectFont(f, fs)
  g.textAlign = align
  g.textBaseline = 'middle'
  g.lineJoin = 'round'
  g.lineCap = 'round'
  const d = fs * 0.024
  // 暗面：几遍抖一点的描边，字边像颜料堆出来的不规整
  g.fillStyle = shade(color, -0.3)
  g.strokeStyle = shade(color, -0.3)
  for (let i = 0; i < 2; i += 1) {
    const jx = (hash(seed + i * 3.1) - 0.5) * fs * 0.02
    const jy = (hash(seed + i * 5.7) - 0.5) * fs * 0.02
    g.lineWidth = fs * (0.07 + i * 0.012) * bold
    g.strokeText(text, x + jx + d * 0.6, y + jy + d * 0.6)
    g.fillText(text, x + jx + d * 0.6, y + jy + d * 0.6)
  }
  // 本色
  g.fillStyle = color
  g.strokeStyle = color
  g.lineWidth = fs * 0.06 * bold
  g.strokeText(text, x - d * 0.4, y - d * 0.4)
  g.fillText(text, x - d * 0.4, y - d * 0.4)
  // 高光：只在本色上面，再往左上挪一点、细一点
  g.save()
  g.globalCompositeOperation = 'source-atop'
  g.strokeStyle = shade(color, 0.55)
  g.globalAlpha = 0.55
  g.lineWidth = fs * 0.025
  g.strokeText(text, x - d * 1.3, y - d * 1.3)
  g.restore()
}

/** 刷子遮罩：n 道横着的粗笔触从左往右刷过 b（错开一点出发），k = 进度；加到当前路径上 */
function brushPath(g: Ctx, b: Box, k: number, n: number, seed: number): void {
  const bh = b.h / n
  for (let i = 0; i < n; i += 1) {
    const ki = clamp01(k * 1.35 - (i / n) * 0.35 - hash(seed + i) * 0.05)
    if (ki <= 0) continue
    const pad = bh * 0.6
    const x0 = (i % 2 ? b.x + b.w + pad : b.x - pad)
    const len = (b.w + pad * 2) * easeInOut(ki)
    const y = b.y + bh * (i + 0.5) + (hash(seed + i * 3) - 0.5) * bh * 0.2
    const th = bh * 1.45
    const xa = i % 2 ? x0 - len : x0
    const xb = i % 2 ? x0 : x0 + len
    const r = th / 2
    // 胶囊（顺时针，几道合在一起剪）
    g.moveTo(xa + r, y - r)
    g.lineTo(xb - r, y - r)
    g.arc(xb - r, y, r, -Math.PI / 2, Math.PI / 2)
    g.lineTo(xa + r, y + r)
    g.arc(xa + r, y, r, Math.PI / 2, (Math.PI * 3) / 2)
    g.closePath()
  }
}

// ── 厚涂小东西 ──────────────────────────────────────────────────────

type Deco = { kind: 'rabbit' | 'flower' | 'leaf' | 'dab'; x: number; y: number; r: number; dir: number; seed: number }

function drawDeco(g: Ctx, d: Deco, th: { cream: string; leaf: string; accent: string; title: string }, k: number, tw: number): void {
  const r = d.r * k
  if (r < 1) return
  g.save()
  g.translate(d.x, d.y)
  g.rotate(Math.sin(tw * 0.9 + d.seed) * 0.05)
  g.scale(d.dir, 1)
  g.lineCap = 'round'
  g.lineJoin = 'round'
  if (d.kind === 'rabbit') {
    // 坐着的兔子：身子、头、两只耳朵、尾巴，粉色眼睛；身上几道灰白的笔触
    const c = th.cream
    g.fillStyle = c
    g.beginPath()
    g.ellipse(-r * 0.05, r * 0.32, r * 0.78, r * 0.52, 0, 0, Math.PI * 2)
    g.moveTo(r * 0.72, -r * 0.1)
    g.ellipse(r * 0.48, -r * 0.12, r * 0.36, r * 0.32, 0, 0, Math.PI * 2)
    g.moveTo(r * 0.45, -r * 0.4)
    g.ellipse(r * 0.34, -r * 0.62, r * 0.11, r * 0.34, -0.25, 0, Math.PI * 2)
    g.moveTo(r * 0.68, -r * 0.4)
    g.ellipse(r * 0.58, -r * 0.62, r * 0.1, r * 0.32, 0.2, 0, Math.PI * 2)
    g.moveTo(-r * 0.72, r * 0.3)
    g.arc(-r * 0.82, r * 0.3, r * 0.14, 0, Math.PI * 2)
    g.fill()
    g.strokeStyle = shade(c, -0.2)
    g.lineWidth = r * 0.05
    for (let i = 0; i < 4; i += 1) {
      g.beginPath()
      g.arc(-r * 0.05, r * 0.36, r * (0.2 + i * 0.12), Math.PI * 0.9, Math.PI * 1.55)
      g.stroke()
    }
    g.fillStyle = '#ff2f8f'
    g.beginPath()
    g.arc(r * 0.58, -r * 0.16, r * 0.05, 0, Math.PI * 2)
    g.fill()
  } else if (d.kind === 'flower') {
    g.fillStyle = th.cream
    for (let i = 0; i < 5; i += 1) {
      const a = (i / 5) * Math.PI * 2 + hash(d.seed) * 0.6
      g.beginPath()
      g.ellipse(Math.cos(a) * r * 0.42, Math.sin(a) * r * 0.42, r * 0.36, r * 0.2, a, 0, Math.PI * 2)
      g.fill()
    }
    g.fillStyle = '#ffd23a'
    g.beginPath()
    g.arc(0, 0, r * 0.2, 0, Math.PI * 2)
    g.fill()
  } else if (d.kind === 'leaf') {
    // 一根小枝上三片叶子
    g.strokeStyle = shade(th.title, -0.05)
    g.lineWidth = r * 0.1
    g.beginPath()
    g.moveTo(-r * 0.9, r * 0.5)
    g.quadraticCurveTo(-r * 0.1, r * 0.1, r * 0.9, -r * 0.5)
    g.stroke()
    const leaves: Array<[number, number, number]> = [
      [-0.35, 0.22, -0.9],
      [0.15, -0.02, 0.9],
      [0.6, -0.3, -0.7]
    ]
    for (const [lx, ly, la] of leaves) {
      g.save()
      g.translate(lx * r, ly * r)
      g.rotate(la)
      g.fillStyle = th.leaf
      g.beginPath()
      g.moveTo(0, 0)
      g.quadraticCurveTo(r * 0.28, -r * 0.2, r * 0.6, 0)
      g.quadraticCurveTo(r * 0.28, r * 0.2, 0, 0)
      g.fill()
      g.strokeStyle = shade(th.leaf, 0.35)
      g.lineWidth = r * 0.035
      g.beginPath()
      g.moveTo(r * 0.04, 0)
      g.lineTo(r * 0.52, 0)
      g.stroke()
      g.restore()
    }
  } else {
    // 颜料点：一团挤出来的颜料
    g.fillStyle = th.accent
    g.beginPath()
    const n = 14
    for (let i = 0; i <= n; i += 1) {
      const a = (i / n) * Math.PI * 2
      const rr = r * (0.5 + hash(d.seed + (i % n) * 1.9) * 0.18)
      if (i === 0) g.moveTo(Math.cos(a) * rr, Math.sin(a) * rr)
      else g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr)
    }
    g.closePath()
    g.fill()
  }
  g.restore()
}

// ── 主体 ────────────────────────────────────────────────────────────

type Shot = { t: number; mat: number; side: number }

let frameCv: HTMLCanvasElement | null = null
let layerCv: HTMLCanvasElement | null = null
let personCv: HTMLCanvasElement | null = null
let smallCv: HTMLCanvasElement | null = null
let tmpCv: HTMLCanvasElement | null = null
/** 每张素材最后一帧（「特效 id:素材序号」），素材片段结束后刷掉的那一下还要画它 */
const lastPict = new Map<string, HTMLCanvasElement>()

/** 把 src 的 b 区域「画成油画」画到 g 的 b 上：缩小再放大（色块化）、加饱和、笔触起伏 */
export function oilify(g: Ctx, src: CanvasImageSource, sx: number, sy: number, sw: number, sh: number, b: Box, amount: number): void {
  if (amount <= 0.01) {
    g.drawImage(src, sx, sy, sw, sh, b.x, b.y, b.w, b.h)
    return
  }
  // 色块别太大：太糊就认不出人了
  const f = lerp(1, 3.4, amount)
  const w = Math.max(4, Math.round(b.w / f))
  const h = Math.max(4, Math.round(b.h / f))
  smallCv = canvasOf(smallCv, w, h)
  const sg = smallCv.getContext('2d')
  if (!sg) return
  sg.setTransform(1, 0, 0, 1, 0, 0)
  sg.clearRect(0, 0, w, h)
  sg.imageSmoothingEnabled = true
  sg.imageSmoothingQuality = 'high'
  sg.filter = `saturate(${(1 + amount * 0.5).toFixed(2)}) contrast(${(1 + amount * 0.12).toFixed(2)})`
  sg.drawImage(src, sx, sy, sw, sh, 0, 0, w, h)
  sg.filter = 'none'
  g.save()
  g.imageSmoothingEnabled = true
  g.imageSmoothingQuality = 'high'
  g.drawImage(smallCv, 0, 0, w, h, b.x, b.y, b.w, b.h)
  // 再叠一层错开半格的，像刷子把色块抹开
  g.globalAlpha = 0.3 * amount
  g.drawImage(smallCv, 0, 0, w, h, b.x + f * 0.6, b.y - f * 0.35, b.w, b.h)
  g.restore()
}

function paintOil(work: HTMLCanvasElement, ctx: Ctx, box: Box, item: FxItem, v: MotionValues, tools: Tools): void {
  const { W, H, S, land } = frameOf(work)
  const t = timeOf(item)
  const dur = Math.max(0.5, item.duration ?? 5)
  const matted = isMatted(work, ctx, box, item)
  const snap = tools.snapshot('eb3-oilpaint', work)
  if (!snap || typeof document === 'undefined') return
  const th0 = THEMES[wstr(v, 'theme', 'jasmine')] ?? THEMES.jasmine
  const bgCol = wstr(v, 'bg', '').trim() || th0.bg
  const th = { ...th0, bg: bgCol }
  const font = wstr(v, 'font', 'kuaile')
  const sfont = wstr(v, 'sfont', 'heavy')
  const hold = clamp(wnum(v, 'hold', 3), 0.5, 20)
  const morph = clamp(wnum(v, 'morph', 0.7), 0.2, 3)
  const relief = clamp(wnum(v, 'relief', 1), 0, 2)
  const amount = clamp01(wnum(v, 'paint', 0.75))
  const pmode = wstr(v, 'person', 'auto')
  const cutout = pmode !== 'window' && matted
  const pscale = clamp(wnum(v, 'scale', 1), 0.5, 1.6)
  const orig = matted ? pictOf(tools.image(wstr(v, '__orig', '')) ?? null) : null

  // ── 版面 ──
  const M = S * 0.05
  const titleZ: Box = land ? { x: M, y: H * 0.04, w: W - M * 2, h: H * 0.24 } : { x: M, y: H * 0.03, w: W - M * 2, h: H * 0.2 }
  const subZ: Box = land ? { x: W * 0.12, y: H * 0.82, w: W * 0.76, h: H * 0.13 } : { x: M * 0.6, y: H * 0.858, w: W - M * 1.2, h: H * 0.088 }
  const stageTop = titleZ.y + titleZ.h + S * 0.02
  const stageBot = subZ.y + subZ.h * 0.5
  const stage: Box = { x: 0, y: stageTop, w: W, h: stageBot - stageTop }

  // ── 时间表：讲到素材 → 素材版式（人缩到一角，左右轮着），停 hold 秒回主版式 ──
  const matAt = wstr(v, '__materialAt', '').split(',').map((s) => (s.trim() ? parseFloat(s) : Number.NaN))
  const mats = matAt.map((at, k) => ({ at, k })).filter((m) => Number.isFinite(m.at) && m.at < dur).sort((a, b) => a.at - b.at)
  const shots: Shot[] = [{ t: 0, mat: -1, side: 0 }]
  mats.forEach((m, i) => {
    shots.push({ t: Math.max(m.at, shots[shots.length - 1].t + 0.05), mat: m.k, side: i % 2 ? -1 : 1 })
    const nx = mats[i + 1]
    const back = m.at + hold
    if (!nx || nx.at > back + 0.8) shots.push({ t: back, mat: -1, side: 0 })
  })
  let si = 0
  shots.forEach((s, i) => {
    if (s.t <= t + 1e-6) si = i
  })
  const cur = shots[si]
  const prev = si > 0 ? shots[si - 1] : null
  const raw = prev ? clamp01((t - cur.t) / morph) : 1

  // ── 人怎么放：脸宽 fw、脸中心 x、头顶 y；身子被字幕刷痕挡住 ──
  const face0 = faceRect(item, box, matted ? snap : null)
  const fcx0 = face0.x + face0.w / 2
  const headTop0 = face0.y - face0.h * 0.45
  type Pose = { fw: number; cx: number; top: number }
  let matBox: Box = land ? { x: M, y: stageTop, w: W * 0.52, h: stage.h * 0.9 } : { x: M, y: stageTop + S * 0.01, w: W - M * 2, h: stage.h * 0.5 }
  const poseOf = (sh: Shot): Pose => {
    if (sh.mat < 0) return { fw: Math.min(W * (land ? 0.13 : 0.215), (stage.h * 0.3 * face0.w) / Math.max(1, face0.h)) * pscale, cx: W / 2, top: stageTop + stage.h * 0.04 }
    const fw = Math.min(W * (land ? 0.1 : 0.15), (stage.h * 0.2 * face0.w) / Math.max(1, face0.h)) * pscale
    if (land) return { fw, cx: W * 0.78, top: stageTop + stage.h * 0.18 }
    return { fw, cx: W / 2 + sh.side * W * 0.24, top: matBox.y + matBox.h + S * 0.035 }
  }
  const pc = poseOf(cur)
  const pp = prev ? poseOf(prev) : pc
  const hadMat = !!prev && prev.mat >= 0
  const hasMat = cur.mat >= 0
  // 进素材：人先挪、素材再刷出来；退素材：素材先刷掉、人再挪回来
  const pMove = easeInOut(hasMat ? seg(raw, 0, 0.55) : hadMat ? seg(raw, 0.4, 1) : raw)
  const pose: Pose = { fw: lerp(pp.fw, pc.fw, pMove), cx: lerp(pp.cx, pc.cx, pMove), top: lerp(pp.top, pc.top, pMove) }
  // 弹信息卡（withCards 给的 __cardK）：和出素材一样，人缩小、沉到素材框下面（竖屏居中、横屏去右边），卡片放进素材框那块；
  // 正在出素材时人已经在下面：素材框一分为二（竖屏左右、横屏上下），素材收进前一半，卡片放后一半，谁也不盖谁
  const ck = clamp01(wnum(v, '__cardK', 0))
  if (ck > 0) {
    if (!hasMat) {
      const pk = poseOf({ t: 0, mat: 0, side: 0 })
      const e = easeInOut(ck)
      pose.fw = lerp(pose.fw, pk.fw, e)
      pose.cx = lerp(pose.cx, pk.cx, e)
      pose.top = lerp(pose.top, pk.top, e)
      v.__cardSlot = `${matBox.x},${matBox.y},${matBox.w},${matBox.h}`
    } else {
      const e = easeInOut(ck)
      const g = S * 0.03
      const full = matBox
      const card: Box = land
        ? { x: full.x, y: full.y + full.h * 0.52 + g / 2, w: full.w, h: full.h * 0.48 - g / 2 }
        : { x: full.x + full.w * 0.5 + g / 2, y: full.y, w: full.w * 0.5 - g / 2, h: full.h }
      const half: Box = land ? { ...full, h: full.h * 0.52 - g / 2 } : { ...full, w: full.w * 0.5 - g / 2 }
      matBox = { x: lerp(full.x, half.x, e), y: lerp(full.y, half.y, e), w: lerp(full.w, half.w, e), h: lerp(full.h, half.h, e) }
      v.__cardSlot = `${card.x},${card.y},${card.w},${card.h}`
    }
  }
  // 抠像的人身子要一直伸到字幕刷痕后面（不然底下一条平平的切口浮在半空）：先放大（最多 1.5 倍），还不够再整个往下挪
  const sFw = clamp(pose.fw / Math.max(1, face0.w), 0.1, 4)
  const sFit = (stageBot + 2 - pose.top) / Math.max(1, box.y + box.h - headTop0)
  const s = cutout ? Math.min(Math.max(sFw, sFit), sFw * 1.5) : sFw
  const tx = pose.cx - fcx0 * s
  let ty = pose.top - headTop0 * s
  if (cutout) {
    const bottomY = (box.y + box.h) * s + ty
    if (bottomY < stageBot + 2) ty += stageBot + 2 - bottomY
  }
  const face: Box = { x: face0.x * s + tx, y: face0.y * s + ty, w: face0.w * s, h: face0.h * s }

  frameCv = canvasOf(frameCv, W, H)
  const fg = frameCv.getContext('2d', { willReadFrequently: true })
  layerCv = canvasOf(layerCv, W, H)
  const lay = layerCv
  const lg = lay.getContext('2d')
  personCv = canvasOf(personCv, W, H)
  const pg = personCv.getContext('2d', { willReadFrequently: true })
  if (!fg || !lg || !pg) return
  fg.setTransform(1, 0, 0, 1, 0, 0)
  fg.globalAlpha = 1
  fg.globalCompositeOperation = 'source-over'
  lg.setTransform(1, 0, 0, 1, 0, 0)
  lg.clearRect(0, 0, W, H)

  // ── 1. 油画布 ──
  fg.drawImage(paintedCanvas(W, H, S, th.bg, relief), 0, 0)

  // ── 2. 人（油画人形 + 奶白颜料边）/ 带画框的小油画 ──
  pg.setTransform(1, 0, 0, 1, 0, 0)
  pg.clearRect(0, 0, W, H)
  let personBox: Box
  if (cutout) {
    pg.save()
    pg.beginPath()
    pg.rect(0, 0, W, stageBot)
    pg.clip()
    pg.setTransform(s, 0, 0, s, tx, ty)
    pg.drawImage(snap, 0, 0)
    pg.restore()
    personBox = { x: box.x * s + tx, y: Math.max(0, box.y * s + ty), w: box.w * s, h: stageBot - Math.max(0, box.y * s + ty) }
    // 油画化：从人形本身取色块，再按原来的 alpha 剪回去（边缘不糊）
    const pb = { x: Math.max(0, Math.floor(personBox.x)), y: Math.max(0, Math.floor(personBox.y)), w: 0, h: 0 }
    pb.w = Math.min(W - pb.x, Math.ceil(personBox.w))
    pb.h = Math.min(H - pb.y, Math.ceil(personBox.h))
    const rimW = S * 0.016 * clamp(wnum(v, 'rim', 1), 0, 3)
    if (rimW > 0.5) {
      // 奶白颜料边：人形往一圈方向挪着叠出来
      lg.save()
      for (let a = 0; a < 12; a += 1) {
        const ang = (a / 12) * Math.PI * 2
        const rr = rimW * (0.85 + hash(a * 2.3) * 0.3)
        lg.drawImage(personCv, Math.cos(ang) * rr, Math.sin(ang) * rr)
      }
      lg.globalCompositeOperation = 'source-in'
      lg.fillStyle = th.cream
      lg.fillRect(0, 0, W, H)
      lg.restore()
    }
    if (pb.w > 4 && pb.h > 4) {
      lg.save()
      // 先在一张临时画上画油画化的人，再按人形 alpha 剪
      tmpCv = canvasOf(tmpCv, pb.w, pb.h)
      const tmp = tmpCv
      const tg = tmp.getContext('2d')
      if (tg) {
        tg.setTransform(1, 0, 0, 1, 0, 0)
        tg.globalCompositeOperation = 'source-over'
        tg.clearRect(0, 0, pb.w, pb.h)
        oilify(tg, personCv, pb.x, pb.y, pb.w, pb.h, { x: 0, y: 0, w: pb.w, h: pb.h }, amount)
        tg.globalCompositeOperation = 'destination-in'
        tg.drawImage(personCv, pb.x, pb.y, pb.w, pb.h, 0, 0, pb.w, pb.h)
        lg.drawImage(tmp, pb.x, pb.y)
      }
      lg.restore()
    }
  } else {
    // 带厚涂画框的小油画：按脸取景，脸在 38% 高
    const ww = Math.min(W - M * 2, pose.fw * 3.3)
    const wb: Box = { x: pose.cx - ww / 2, y: pose.top - pose.fw * 0.25, w: ww, h: stageBot - (pose.top - pose.fw * 0.25) }
    personBox = wb
    const vs = Math.max(wb.w / box.w, wb.h / box.h, (wb.w * 0.32) / Math.max(1, face0.w))
    const vx = clamp(wb.x + wb.w / 2 - fcx0 * vs, wb.x + wb.w - (box.x + box.w) * vs, wb.x - box.x * vs)
    const vy = clamp(wb.y + wb.h * 0.38 - (face0.y + face0.h / 2) * vs, wb.y + wb.h - (box.y + box.h) * vs, wb.y - box.y * vs)
    pg.save()
    pg.beginPath()
    pg.rect(wb.x, wb.y, wb.w, wb.h)
    pg.clip()
    pg.setTransform(vs, 0, 0, vs, vx, vy)
    if (orig) pg.drawImage(orig.img, box.x, box.y, box.w, box.h)
    pg.drawImage(snap, 0, 0)
    pg.restore()
    face.x = face0.x * vs + vx
    face.y = face0.y * vs + vy
    face.w = face0.w * vs
    face.h = face0.h * vs
    const ib = { x: Math.max(0, Math.floor(wb.x)), y: Math.max(0, Math.floor(wb.y)), w: Math.ceil(wb.w), h: Math.ceil(wb.h) }
    if (ib.w > 4 && ib.h > 4) oilify(lg, personCv, ib.x, ib.y, ib.w, ib.h, ib, amount)
    // 画框：一圈厚厚的奶白颜料
    lg.save()
    lg.strokeStyle = th.cream
    lg.lineJoin = 'round'
    for (let i = 0; i < 3; i += 1) {
      lg.lineWidth = S * (0.022 + i * 0.004)
      const j = (hash(i * 3.7) - 0.5) * S * 0.004
      lg.strokeRect(wb.x + j, wb.y - j, wb.w, wb.h)
    }
    lg.restore()
  }
  const pa = clamp01((t - 0.05) / 0.35)
  stashAlpha(lay)
  fg.save()
  fg.globalAlpha = pa
  // 人身上的笔触轻一点：脸要看得清
  paintDown(fg, lay, S, relief * 0.3, 1.2)
  fg.restore()

  // ── 3. 素材油画：带奶白厚涂边框，刷子一笔笔刷出来 / 刷掉 ──
  let matShown: Box | null = null
  const matK = (() => {
    if (hasMat) return { k: hadMat ? seg(raw, 0.5, 1) : seg(raw, 0.45, 1), mi: cur.mat, in: true }
    if (hadMat && prev) return { k: 1 - seg(raw, 0, 0.45), mi: prev.mat, in: false }
    return null
  })()
  if (matK && matK.k > 0.001) {
    const mb = matBox
    const mkey = `${item.id}:${matK.mi}`
    let pict: Pict | null = pictOf(tools.image(wstr(v, matK.mi ? `img${matK.mi + 1}` : 'img', '')) ?? null)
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
    lg.save()
    lg.beginPath()
    brushPath(lg, grow(mb, S * 0.03), matK.k, 5, 17 + matK.mi * 5)
    lg.clip()
    if (pict) {
      const sc = Math.max(mb.w / pict.iw, mb.h / pict.ih)
      const sw = mb.w / sc
      const sh2 = mb.h / sc
      const sx = (pict.iw - sw) / 2
      const sy = (pict.ih - sh2) / 2
      lg.save()
      lg.beginPath()
      lg.rect(mb.x, mb.y, mb.w, mb.h)
      lg.clip()
      if (wstr(v, 'mtone', 'oil') === 'oil') oilify(lg, pict.img, sx, sy, sw, sh2, mb, Math.max(0.35, amount * 0.8))
      else lg.drawImage(pict.img, sx, sy, sw, sh2, mb.x, mb.y, mb.w, mb.h)
      lg.restore()
    } else {
      lg.fillStyle = shade(th.bg, -0.25)
      lg.fillRect(mb.x, mb.y, mb.w, mb.h)
    }
    lg.strokeStyle = th.cream
    lg.lineJoin = 'round'
    for (let i = 0; i < 3; i += 1) {
      lg.lineWidth = S * (0.02 + i * 0.004)
      const j = (hash(i * 5.3 + 1) - 0.5) * S * 0.005
      lg.strokeRect(mb.x - j, mb.y + j, mb.w, mb.h)
    }
    lg.restore()
    stashAlpha(lay)
    paintDown(fg, lay, S, relief * 0.35, 1.3)
    matShown = grow(mb, S * 0.02)
  }

  // ── 4. 上半页大字：标题 / 重点词（换的时候先被底色一笔笔刷掉，再一笔笔刷出新的） ──
  const title = wstr(v, 'title', '今日/色号').trim()
  const words: Array<{ t: number; text: string; end: number }> = []
  for (const part of wstr(v, 'words', '').split('|')) {
    const m = part.trim().match(/^(\d+(?:\.\d+)?)\s+(.+)$/)
    if (m) words.push({ t: parseFloat(m[1]), text: m[2].trim(), end: 0 })
  }
  words.sort((a, b) => a.t - b.t)
  words.forEach((w2, i) => (w2.end = Math.min(w2.t + hold, words[i + 1]?.t ?? Infinity)))
  type Head = { text: string; color: string; t0: number; seed: number }
  const heads: Head[] = [{ text: title, color: th.title, t0: 0, seed: 3 }]
  words.forEach((w2, i) => {
    heads.push({ text: w2.text, color: th.accent, t0: w2.t, seed: 11 + i * 7 })
    const nx = words[i + 1]
    if (!nx || nx.t > w2.end + 0.05) heads.push({ text: title, color: th.title, t0: w2.end, seed: 5 + i * 3 })
  })
  let hi = 0
  heads.forEach((h, i) => {
    if (h.t0 <= t + 1e-6) hi = i
  })
  const drawHead = (h: Head, k: number): void => {
    if (!h.text || k <= 0.001) return
    const lines = h.text.split('/').map((x) => x.trim()).filter(Boolean).slice(0, 2)
    const lh = titleZ.h / lines.length
    lg.save()
    lg.beginPath()
    brushPath(lg, grow(titleZ, S * 0.02), k, lines.length * 2 + 1, h.seed)
    lg.clip()
    lines.forEach((ln, i) => {
      const f = isCjk(ln) && (font === 'fraunces' || font === 'luckiest') ? 'kuaile' : font
      let fs = lh * (isCjk(ln) ? 0.84 : 0.95)
      lg.font = effectFont(f, fs)
      // 厚涂的描边 / 错位会往外多出一点：按 90% 宽度撑
      const tw = lg.measureText(ln).width + fs * 0.2
      if (tw > titleZ.w * 0.92) fs *= (titleZ.w * 0.92) / tw
      // 中文字少时字距撑开一点，像参考图那样一行撑满
      const chars = Array.from(ln)
      const cy = titleZ.y + lh * (i + 0.5)
      if (isCjk(ln) && chars.length <= 4 && chars.length > 1) {
        lg.font = effectFont(f, fs)
        const cw = chars.map((c) => lg.measureText(c).width)
        const tot = cw.reduce((a, b) => a + b, 0)
        const gap = Math.max(0, Math.min(fs * 0.35, (titleZ.w * 0.92 - tot - fs * 0.2) / (chars.length - 1)))
        let x = W / 2 - (tot + gap * (chars.length - 1)) / 2
        chars.forEach((c, j) => {
          impastoText(lg, c, f, fs, x + cw[j] / 2, cy + (hash(h.seed + j) - 0.5) * fs * 0.06, h.color, h.seed + j * 13)
          x += cw[j] + gap
        })
      } else impastoText(lg, ln, f, fs, W / 2, cy, h.color, h.seed + i * 13)
    })
    lg.restore()
    stashAlpha(lay)
    paintDown(fg, lay, S, relief * 0.65, 1)
  }
  const ch = heads[hi]
  const kNew = hi === 0 ? seg(t, 0.25, 0.95) : seg(t - ch.t0, 0.32, 0.9)
  if (hi > 0 && t - ch.t0 < 0.4) {
    // 旧字还在，底色刷子从左往右把它刷掉
    drawHead(heads[hi - 1], 1)
    const kc = seg(t - ch.t0, 0, 0.4)
    fg.save()
    fg.beginPath()
    brushPath(fg, grow(titleZ, S * 0.03), kc, 5, ch.seed + 99)
    fg.clip()
    fg.drawImage(paintedCanvas(W, H, S, th.bg, relief), 0, 0)
    fg.restore()
  }
  drawHead(ch, kNew)

  // ── 5. 字幕：底下一道深一点的颜料刷痕，上面一行厚涂奶白字 ──
  const subOn = boolParam(v, 'subs', true)
  if (subOn) {
    const kS = seg(t, 0.3, 0.8)
    // 选了共享字幕动画（subFx）就换成它画在刷痕那一块（一样画进颜料层，带笔触起伏），原来的刷痕 + 厚涂字不画
    const subFs = subZ.h * 0.5
    const fxZone: Box = { x: subZ.x, y: subZ.y + subZ.h / 2 - Math.max(subZ.h, subFs * 3) / 2, w: subZ.w, h: Math.max(subZ.h, subFs * 3) }
    const fxDone = trySubFx(lg, v, fxZone, { fg: th.cream, hl: th.accent, pill: shade(th.bg, -0.3), family: sfont, size: subFs })
    if (!fxDone) {
      lg.save()
      lg.beginPath()
      brushPath(lg, subZ, kS, 1, 41)
      lg.clip()
      lg.fillStyle = shade(th.bg, -0.3)
      lg.beginPath()
      // 刷痕：两头毛糙的长条
      const n = 22
      for (let i = 0; i <= n; i += 1) {
        const u = i / n
        const x = subZ.x + subZ.w * u
        const y = subZ.y + subZ.h * (0.06 + (hash(41 + i) - 0.5) * 0.08)
        if (i === 0) lg.moveTo(x, y)
        else lg.lineTo(x, y)
      }
      for (let i = n; i >= 0; i -= 1) {
        const u = i / n
        lg.lineTo(subZ.x + subZ.w * u, subZ.y + subZ.h * (0.94 + (hash(77 + i) - 0.5) * 0.08))
      }
      lg.closePath()
      lg.fill()
      lg.restore()
      const sub = wstr(v, '__sub', '').replace(/\*\*/g, '').trim()
      if (sub && kS > 0.5) {
        const subT = Math.max(0, wnum(v, '__subT', 0))
        const chars = Array.from(sub)
        const n2 = Math.ceil(chars.length * clamp01((subT - 0.03) / 0.3))
        let fs = subZ.h * 0.5
        lg.font = effectFont(sfont, fs)
        const tw = lg.measureText(sub).width
        if (tw > subZ.w * 0.88) fs *= (subZ.w * 0.88) / tw
        lg.font = effectFont(sfont, fs)
        const fw = lg.measureText(sub).width
        impastoText(lg, chars.slice(0, n2).join(''), sfont, fs, subZ.x + (subZ.w - fw) / 2, subZ.y + subZ.h * 0.52, th.cream, 61, 'left', 0.4)
      }
    }
    stashAlpha(lay)
    paintDown(fg, lay, S, relief * 0.3, 0.8)
  }

  // ── 6. 左右两列竖排小字 + 空白处厚涂小东西：用人形 alpha 精确躲开 ──
  const pd = pg.getImageData(0, 0, W, H).data
  const personHit = (b: Box): boolean => {
    const x0 = Math.max(0, Math.floor(b.x))
    const y0 = Math.max(0, Math.floor(b.y))
    const x1 = Math.min(W - 1, Math.ceil(b.x + b.w))
    const y1 = Math.min(H - 1, Math.ceil(b.y + b.h))
    const st = Math.max(2, Math.round(S * 0.006))
    for (let y = y0; y <= y1; y += st) for (let x = x0; x <= x1; x += st) if (pd[(y * W + x) * 4 + 3] > 30) return true
    return false
  }
  const rimPad = S * 0.022 * clamp(wnum(v, 'rim', 1), 0, 3) + S * 0.01
  const faceGuard = grow({ x: face.x, y: face.y - face.h * 0.3, w: face.w, h: face.h * 1.4 }, S * 0.03)
  const busy: Box[] = [grow(titleZ, S * 0.005), grow(subZ, S * 0.01), faceGuard]
  if (matShown) busy.push(matShown)
  // 卡片那块不放小东西（会被卡片盖住一半）
  if (ck > 0) {
    busy.push(grow(matBox, S * 0.02))
    // 卡片那一块也不许放别的（素材框一分为二时它不在 matBox 里）
    const cs = wstr(v, '__cardSlot', '').split(',').map(Number)
    if (cs.length === 4 && cs.every(Number.isFinite)) busy.push(grow({ x: cs[0], y: cs[1], w: cs[2], h: cs[3] }, S * 0.02))
  }
  if (!cutout) busy.push(grow(personBox, S * 0.02))
  const free = (b: Box): boolean => b.x >= M * 0.3 && b.x + b.w <= W - M * 0.3 && b.y >= stageTop && b.y + b.h <= subZ.y && !busy.some((z) => hit(z, b)) && !(cutout && personHit(grow(b, rimPad)))

  // 竖排小字：人左右两边的空当，自上而下
  const sides = wstr(v, 'side', '每天一支|涂对颜色').split('|').map((x) => x.trim())
  const sfs = S * 0.036
  const sideK = seg(t, 0.7, 1.3)
  if (sideK > 0) {
    fg.save()
    fg.globalAlpha = sideK
    fg.fillStyle = '#ffffff'
    fg.font = effectFont('heavy', sfs)
    fg.textAlign = 'center'
    fg.textBaseline = 'middle'
    sides.slice(0, 2).forEach((txt, i) => {
      if (!txt) return
      const chars = Array.from(txt).slice(0, 10)
      const hh = chars.length * sfs * 1.25
      const cands = [0.42, 0.55, 0.3, 0.65, 0.2, 0.12, 0.78].map((f) => stageTop + stage.h * f - hh / 2)
      const x = i === 0 ? M * 0.9 + sfs / 2 : W - M * 0.9 - sfs / 2
      for (const y of cands) {
        const b: Box = { x: x - sfs * 0.7, y, w: sfs * 1.4, h: hh }
        if (!free(b)) continue
        if (isCjk(txt)) chars.forEach((c, j) => fg.fillText(c, x, y + sfs * 0.62 + j * sfs * 1.25))
        else {
          fg.save()
          fg.translate(x, y + hh / 2)
          fg.rotate(Math.PI / 2)
          fg.fillText(txt, 0, 0)
          fg.restore()
        }
        busy.push(grow(b, S * 0.01))
        break
      }
    })
    fg.restore()
  }

  // 小东西：大的（兔子）先找地方，再小花 / 叶子 / 颜料点
  const density = clamp01(wnum(v, 'deco', 0.7))
  if (density > 0) {
    const plan: Array<[Deco['kind'], number, number]> = []
    if (boolParam(v, 'rabbit', true)) plan.push(['rabbit', S * 0.085, Math.round(2 * density)])
    plan.push(['leaf', S * 0.05, Math.round(2 * density)], ['flower', S * 0.035, Math.round(3 * density)], ['dab', S * 0.02, Math.round(3 * density)])
    const step = S * 0.03
    const cands: Array<{ x: number; y: number; o: number }> = []
    for (let x = step; x < W; x += step) for (let y = stageTop + step; y < subZ.y; y += step) cands.push({ x, y, o: hash(x * 0.017 + y * 0.051 + si * 3.1) })
    cands.sort((a, b) => a.o - b.o)
    const placed: Deco[] = []
    plan.forEach(([kind, r, n], pi) => {
      let got = 0
      for (const c of cands) {
        if (got >= n) break
        const ex = kind === 'rabbit' ? r * 1.05 : r * 1.1
        const b: Box = { x: c.x - ex, y: c.y - (kind === 'rabbit' ? r * 1.05 : ex), w: ex * 2, h: kind === 'rabbit' ? r * 1.95 : ex * 2 }
        if (!free(b)) continue
        if (placed.some((p) => Math.hypot(p.x - c.x, p.y - c.y) < (p.r + r) * 1.4)) continue
        // 兔子朝着人
        const dir = c.x < pose.cx ? 1 : -1
        placed.push({ kind, x: c.x, y: c.y, r, dir, seed: pi * 17 + got * 5 })
        busy.push(b)
        got += 1
      }
    })
    // 每次换版式小东西重新长出来
    const lt = t - cur.t
    for (const d of placed) {
      const k = easeBack(clamp01((lt - (si === 0 ? 0.8 : morph * 0.9) - (d.seed % 7) * 0.05) / 0.4))
      drawDeco(lg, d, th, k, t)
    }
    stashAlpha(lay)
    paintDown(fg, lay, S, relief, 0.9)
  }

  // ── 7. 落到画面上：片头几道大刷子从左往右刷过原画面 ──
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalAlpha = 1
  ctx.globalCompositeOperation = 'source-over'
  const kIntro = seg(t, 0, 0.6)
  if (kIntro < 1) {
    if (orig) ctx.drawImage(orig.img, box.x, box.y, box.w, box.h)
    ctx.drawImage(snap, 0, 0)
    ctx.beginPath()
    brushPath(ctx, { x: 0, y: 0, w: W, h: H }, kIntro, 6, 3)
    ctx.clip()
  }
  ctx.drawImage(frameCv, 0, 0)
  ctx.restore()
}

export const EB3OIL_PAINTERS: Record<string, Eb3Painter> = {
  'fx-eb3-oilpaint': withCards(paintOil, { paper: '#f2e6cf', fg: '#2b2118', accent: '#b5452b', radius: 0.01 }, 'words')
}

/** 效果面板缩略图：钴蓝油画布 + 两道荧光绿厚涂笔触 + 一朵小白花 */
export function paintEb3OilThumb(ctx: Ctx, id: string, width: number, height: number): boolean {
  if (!EB3OIL_IDS.has(id)) return false
  const W = width
  const H = height
  const S = Math.min(W, H)
  const th = THEMES.jasmine
  ctx.save()
  ctx.fillStyle = th.bg
  ctx.fillRect(0, 0, W, H)
  ctx.lineCap = 'round'
  for (let i = 0; i < 2; i += 1) {
    ctx.strokeStyle = shade(th.title, -0.3)
    ctx.lineWidth = S * 0.14
    ctx.beginPath()
    ctx.moveTo(W * 0.2 + S * 0.01, H * (0.25 + i * 0.22) + S * 0.01)
    ctx.lineTo(W * 0.8 + S * 0.01, H * (0.25 + i * 0.22) + S * 0.01)
    ctx.stroke()
    ctx.strokeStyle = th.title
    ctx.beginPath()
    ctx.moveTo(W * 0.2, H * (0.25 + i * 0.22))
    ctx.lineTo(W * 0.8, H * (0.25 + i * 0.22))
    ctx.stroke()
  }
  drawDeco(ctx, { kind: 'flower', x: W * 0.5, y: H * 0.78, r: S * 0.14, dir: 1, seed: 1 }, th, 1, 0)
  ctx.restore()
  return true
}
