/**
 * 视频效果「节奏快切」卡点风格（风格 4 起）：一组素材踩着拍点快切，整条片子一种「画面语言」。
 * 每种风格一个效果 fx-eb5-beat-<look>，加在画面上方一条轨，一条效果条盖住整段（跨过所有剪切点），作用在它下面那层画面上。
 *
 * 节奏由工具写进参数（相对效果条开头的秒，逗号分隔）：
 * - cuts：换镜头的时刻（每个剪切点上的重音：闪、砸、换版式）；
 * - beats：每一拍（段内的小重音：推一下、换镜像、换格子）；
 * - bars：小节第一拍（最重的那一下：冲击帧、转一圈、大闪）。
 * 没写就按 rate 秒一拍假设（效果单独拖到画面上也能动）。
 *
 * 十种风格（LOOKS 表）：胶片闪切、霓虹描边、数码故障、漫画分格、镜像万花筒、格子快闪、瑞士网格、动漫冲击、双色波普、复古录像；
 * 另有像素街机、孔版印刷两种。所有画法只用下面那层画面 + 自己画的图形（不抠像），所以任何素材都能直接用。
 */
import { numParam as wnum, strParam as wstr, type MotionParamDef, type MotionValues } from './motionParams'
import type { Eb3EffectDef, Eb3Painter, Eb3Tools } from './fxEb3'
import { C, R, T, clamp, clamp01, frameOf, hash, sec, timeOf, type Ctx, type FxItem } from './fxWgKit'
import { layer } from './fxEb3h'

const DISPLAY = '"Bahnschrift","Arial Black","Noto Sans SC","Microsoft YaHei",sans-serif'
const MONO = '"Consolas","JetBrains Mono","Courier New",monospace'
const TAU = Math.PI * 2

export type BeatLook = {
  id: string
  /** 中文名 */
  cn: string
  /** 一句话说明（面板 / 技能正文） */
  note: string
  /** 默认节奏：每段几拍（mixed = 1 / 1 / 半 / 半 / 1 / 2 轮着来） */
  rhythm: 'beat' | 'half' | '2beats' | 'mixed' | 'bar'
  /** 这种风格自己的参数 */
  extra: MotionParamDef[]
}

const COMMON = (): MotionParamDef[] => [
  T('cuts', '换镜头的时刻（相对效果条的秒，逗号分隔；工具按拍点写）', ''),
  T('beats', '每一拍的时刻（逗号分隔；空 = 每 rate 秒一拍）', ''),
  T('bars', '小节第一拍的时刻（逗号分隔；空 = 每 4 拍）', ''),
  sec(R('rate', '没写拍点时一拍多长', 'anim', 0.15, 2, 0.01, 0.5)),
  R('amount', '重音强度（闪 / 推 / 抖的力度）', 'anim', 0, 1.5, 0.05, 0.85),
  R('seed', '随机样子（换个数换一套）', 'look', 0, 99, 1, 7)
]

export const BEAT_LOOKS: ReadonlyArray<BeatLook> = [
  {
    id: 'film',
    cn: '胶片闪切',
    note: '暖调胶片：2.35 宽银幕黑边、颗粒、片门轻晃，每个剪切点过曝闪一下，小节头漏光从边上烧进来；黑边里印着片名和片号',
    rhythm: '2beats',
    extra: [T('title', '黑边里的片名', 'SUMMER REEL'), T('stock', '片号', 'KODAK 5219'), R('bars235', '宽银幕黑边（0 = 不要）', 'look', 0, 1, 0.05, 1)]
  },
  {
    id: 'neon',
    cn: '霓虹描边',
    note: '画面压暗褪色，轮廓变成发光的霓虹线，每一拍换一种颜色（品红 / 青 / 荧光绿 / 金）、亮一下推一下，小节头整屏只剩线',
    rhythm: 'beat',
    extra: [T('colors', '霓虹色（逗号分隔，按拍轮换）', '#ff2bd6,#00e5ff,#b6ff00,#ffd400'), R('dim', '底下画面压多暗', 'look', 0, 1, 0.05, 0.62)]
  },
  {
    id: 'glitch',
    cn: '数码故障',
    note: '平时只有一点色差和扫描线，踩拍时 RGB 拆开、横条错位、色块花屏、一截反色，剪切点最狠；小节头闪一行 SIGNAL LOST',
    rhythm: 'mixed',
    extra: [T('hud', '小节头闪的那行字（空 = 不要）', 'SIGNAL LOST')]
  },
  {
    id: 'comic',
    cn: '漫画分格',
    note: '画面变成黑白网点漫画，装进粗黑边的分格里（每个镜头歪一点、砸进来），底下是彩色网点纸，剪切点角上蹦出爆炸拟声字',
    rhythm: '2beats',
    extra: [T('words', '拟声字（/ 分开，按剪切点轮换）', '砰！/燃！/冲！/哇！/BAM!'), T('papers', '网点纸颜色（逗号分隔）', '#ffd23f,#ff5d8f,#3fd0ff,#9bff6a')]
  },
  {
    id: 'mirror',
    cn: '镜像万花筒',
    note: '每一拍换一种镜像：左右对称 → 上下对称 → 四宫格 → 三联 → 六瓣万花筒；小节头万花筒转一圈，拍点上轻推一下',
    rhythm: '2beats',
    extra: []
  },
  {
    id: 'grid',
    cn: '格子快闪',
    note: '每个镜头把画面拆成格子（2×2 / 3×3 / 竖三条 / 横三条），格子一个个弹出来，每一拍点亮一格（彩色、描白边），其余压成黑白',
    rhythm: '2beats',
    extra: []
  },
  {
    id: 'swiss',
    cn: '瑞士网格',
    note: '米白纸 + 十二栏网格，画面是一块按网格跳位置、跳大小的矩形（每一拍跳一次），旁边超大的黑色拍号、红色方块和细线',
    rhythm: '2beats',
    extra: [T('title', '竖排小字', 'BEAT / VOL.05'), C('red', '强调色', '#e63322'), C('paper', '纸色', '#efede6')]
  },
  {
    id: 'impact',
    cn: '动漫冲击',
    note: '颜色拉饱和，每一拍砸近一下 + 抖 + 放射速度线，剪切点和小节头插三帧黑白反色冲击帧（红底），像动画里的必杀技',
    rhythm: 'mixed',
    extra: []
  },
  {
    id: 'duotone',
    cn: '双色波普',
    note: '整屏双色印刷（蓝粉 / 紫黄 / 青橙…每个镜头换一套），每一拍深浅两色对调，网点阴影 + 跟着拍子放大的圆环 + 底部大字条',
    rhythm: 'beat',
    extra: [T('title', '底部大字', 'POP / BEAT / LOUD'), T('palettes', '配色（深:浅，逗号分隔）', '#1a1aff:#ff5ac8,#2b0a3d:#ffd400,#003b46:#ff6a3d,#0b0b0b:#36f1cd,#5b0e2d:#ffa62b')]
  },
  {
    id: 'vhs',
    cn: '复古录像',
    note: '家用录像带：色差、色彩溢出、扫描线、一道慢慢往下滚的跟踪条，剪切点信号乱一下；左上 PLAY ▶、左下日期、右下走时码',
    rhythm: '2beats',
    extra: [T('date', '左下日期', 'NOV. 14 1998'), T('osd', '左上字', 'PLAY ▶')]
  },
  {
    id: 'arcade',
    cn: '像素街机',
    note: '画面变成低分辨率像素画（街机调色），每一拍像素格大小跳一下，剪切点「READY」闪屏；上面一行分数踩拍往上涨、命数红心',
    rhythm: 'beat',
    extra: [T('player', '左上玩家名', '1UP'), T('ready', '剪切点闪的字（/ 分开轮换）', 'READY!/GO!/COMBO!/BONUS!')]
  },
  {
    id: 'riso',
    cn: '孔版印刷',
    note: '两色孔版（粉 + 蓝）套色故意没对准、纸纹颗粒，每一拍套色错位跳一下，剪切点整张纸滑进来；角上印着期号',
    rhythm: 'beat',
    extra: [C('ink1', '第一色', '#ff48b0'), C('ink2', '第二色', '#0078bf'), T('title', '角上的字', 'RISO PRINT · NO.05')]
  }
]

export const EB5BEAT_LOOK_IDS: readonly string[] = BEAT_LOOKS.map((l) => l.id)
export const eb5BeatId = (look: string): string => `fx-eb5-beat-${look}`

/** 这一款画法里不读的共用参数（参数体检 12-01：画法里没有 r.cut / r.ci、r.bar / r.bari、r.seed），面板上不摆。
 * 工具（beatStyleTools.ts）照样把 cuts / bars 写进效果参数，节奏计算还读它们 */
const UNUSED_COMMON: Record<string, readonly string[]> = {
  neon: ['cuts', 'seed'],
  mirror: ['cuts'],
  grid: ['bars'],
  swiss: ['bars'],
  duotone: ['bars'],
  vhs: ['bars'],
  arcade: ['bars', 'seed'],
  riso: ['bars']
}
export const EB5BEAT_EFFECT_ASSETS: Eb3EffectDef[] = BEAT_LOOKS.map((l) => ({
  id: eb5BeatId(l.id),
  name: `卡点·${l.cn}（${l.note}；加在画面上方一条轨，盖住整段快切）`,
  category: 'eb3',
  durationFrames: 300,
  params: [...COMMON().filter((p) => !UNUSED_COMMON[l.id]?.includes(p.key)), ...l.extra]
}))
export const EB5BEAT_IDS: ReadonlySet<string> = new Set(EB5BEAT_EFFECT_ASSETS.map((d) => d.id))

// ── 节奏 ─────────────────────────────────────────────────────────────

const listCache = new Map<string, number[]>()
function times(raw: string): number[] {
  const hit = listCache.get(raw)
  if (hit) return hit
  const out = raw
    .split(/[,\s|]+/)
    .map((s) => parseFloat(s))
    .filter((x) => Number.isFinite(x) && x >= 0)
    .sort((a, b) => a - b)
  listCache.set(raw, out)
  if (listCache.size > 96) listCache.delete(listCache.keys().next().value as string)
  return out
}

/** 第几个（t 之前有几个时刻）+ 离上一个过了多久 + 这一个多长 */
function at(list: number[], t: number, dur: number): { i: number; since: number; len: number } {
  let i = 0
  while (i < list.length && list[i] <= t + 1e-6) i += 1
  const prev = i > 0 ? list[i - 1] : 0
  const next = i < list.length ? list[i] : dur
  return { i, since: t - prev, len: Math.max(0.05, next - prev) }
}

type Rh = {
  t: number
  dur: number
  /** 第几个镜头（0 起）、镜头里过了多久、镜头多长 */
  ci: number
  cut: number
  cutLen: number
  /** 第几拍、这一拍过了多久、一拍多长 */
  bi: number
  beat: number
  beatLen: number
  /** 第几小节、小节过了多久 */
  bari: number
  bar: number
  amount: number
  seed: number
}

function rhythm(v: MotionValues, t: number, dur: number): Rh {
  const rate = clamp(wnum(v, 'rate', 0.5), 0.15, 2)
  let beats = times(wstr(v, 'beats', ''))
  if (!beats.length) beats = Array.from({ length: Math.ceil(dur / rate) }, (_, k) => k * rate)
  let cuts = times(wstr(v, 'cuts', ''))
  if (!cuts.length) cuts = beats.filter((_, k) => k % 2 === 0)
  let bars = times(wstr(v, 'bars', ''))
  if (!bars.length) bars = beats.filter((_, k) => k % 4 === 0)
  const c = at(cuts, t, dur)
  const b = at(beats, t, dur)
  const r = at(bars, t, dur)
  return {
    t,
    dur,
    ci: Math.max(0, c.i - (cuts[0] !== undefined && cuts[0] <= 1e-3 ? 1 : 0)),
    cut: c.i === 0 ? t : c.since,
    cutLen: c.len,
    bi: b.i,
    beat: b.i === 0 ? t + 1 : b.since,
    beatLen: b.len,
    bari: r.i,
    bar: r.i === 0 ? t + 1 : r.since,
    amount: clamp(wnum(v, 'amount', 0.85), 0, 1.5),
    seed: Math.round(wnum(v, 'seed', 7))
  }
}

/** 重音包络：刚过去 0 秒 = 1，d 秒后衰减到 0（平方衰减，起手更冲） */
const hit = (since: number, d: number): number => {
  const k = clamp01(1 - since / Math.max(0.01, d))
  return k * k
}
const easeOut = (x: number): number => 1 - (1 - clamp01(x)) ** 3
const lerpN = (a: number, b: number, k: number): number => a + (b - a) * k

// ── 共用画法 ─────────────────────────────────────────────────────────

/** 画面整张按中心缩放 / 平移 / 旋转画回去（scale ≥ 1 时铺满不露底） */
function drawPic(ctx: Ctx, src: CanvasImageSource, W: number, H: number, s = 1, dx = 0, dy = 0, rot = 0, filter = ''): void {
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  if (filter) ctx.filter = filter
  ctx.translate(W / 2 + dx, H / 2 + dy)
  if (rot) ctx.rotate(rot)
  ctx.scale(s, s)
  ctx.drawImage(src, -W / 2, -H / 2, W, H)
  ctx.restore()
}

/** 画面按 cover 裁进一个矩形（fx / fy = 取景中心，zoom ≥ 1 再推近一点） */
function coverInto(ctx: Ctx, src: HTMLCanvasElement, x: number, y: number, w: number, h: number, fx = 0.5, fy = 0.5, zoom = 1): void {
  const iw = src.width
  const ih = src.height
  if (w < 1 || h < 1) return
  const s = Math.max(w / iw, h / ih) * zoom
  const sw = w / s
  const sh = h / s
  const sx = clamp(iw * fx - sw / 2, 0, iw - sw)
  const sy = clamp(ih * fy - sh / 2, 0, ih - sh)
  ctx.drawImage(src, sx, sy, sw, sh, x, y, w, h)
}

/** 颗粒：一张 256² 的噪声图平铺，每帧换个偏移 */
let grainTile: HTMLCanvasElement | null = null
function grain(ctx: Ctx, W: number, H: number, t: number, alpha: number, mode: GlobalCompositeOperation = 'overlay'): void {
  if (alpha <= 0.01 || typeof document === 'undefined') return
  if (!grainTile) {
    grainTile = document.createElement('canvas')
    grainTile.width = 256
    grainTile.height = 256
    const g = grainTile.getContext('2d')
    if (!g) return
    const img = g.createImageData(256, 256)
    for (let i = 0; i < 256 * 256; i += 1) {
      const n = Math.floor(hash(i * 0.7131 + 3.3) * 255)
      img.data[i * 4] = n
      img.data[i * 4 + 1] = n
      img.data[i * 4 + 2] = n
      img.data[i * 4 + 3] = 255
    }
    g.putImageData(img, 0, 0)
  }
  const pat = ctx.createPattern(grainTile, 'repeat')
  if (!pat) return
  const f = Math.floor(t * 24)
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalAlpha = alpha
  ctx.globalCompositeOperation = mode
  ctx.translate(-Math.floor(hash(f * 1.3) * 256), -Math.floor(hash(f * 2.1) * 256))
  ctx.fillStyle = pat
  ctx.fillRect(0, 0, W + 256, H + 256)
  ctx.restore()
}

function vignette(ctx: Ctx, W: number, H: number, a: number, color = '0,0,0'): void {
  if (a <= 0.01) return
  const g = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.hypot(W, H) * 0.56)
  g.addColorStop(0, `rgba(${color},0)`)
  g.addColorStop(1, `rgba(${color},${a.toFixed(3)})`)
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.fillStyle = g
  ctx.fillRect(0, 0, W, H)
  ctx.restore()
}

function scanlines(ctx: Ctx, W: number, H: number, S: number, a: number): void {
  if (a <= 0.01) return
  const step = Math.max(2, Math.round(S / 270))
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.fillStyle = `rgba(0,0,0,${a.toFixed(3)})`
  for (let y = 0; y < H; y += step * 2) ctx.fillRect(0, y, W, step)
  ctx.restore()
}

function flash(ctx: Ctx, W: number, H: number, a: number, color = '#ffffff', mode: GlobalCompositeOperation = 'source-over'): void {
  if (a <= 0.01) return
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalAlpha = clamp01(a)
  ctx.globalCompositeOperation = mode
  ctx.fillStyle = color
  ctx.fillRect(0, 0, W, H)
  ctx.restore()
}

/** RGB 三个通道错开画（dxR / dxB 像素；ctx 上原来的内容被盖掉） */
function rgbSplit(ctx: Ctx, src: CanvasImageSource, W: number, H: number, dxR: number, dxB: number, dyR = 0, dyB = 0): void {
  const L = layer('eb5b-rgb', W, H)
  if (!L) return
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalCompositeOperation = 'source-over'
  ctx.fillStyle = '#000'
  ctx.fillRect(0, 0, W, H)
  const ch: Array<[string, number, number]> = [
    ['#ff0000', dxR, dyR],
    ['#00ff00', 0, 0],
    ['#0000ff', dxB, dyB]
  ]
  for (const [col, dx, dy] of ch) {
    L.g.setTransform(1, 0, 0, 1, 0, 0)
    L.g.globalCompositeOperation = 'source-over'
    L.g.clearRect(0, 0, W, H)
    L.g.drawImage(src, dx, dy, W, H)
    L.g.globalCompositeOperation = 'multiply'
    L.g.fillStyle = col
    L.g.fillRect(0, 0, W, H)
    L.g.globalCompositeOperation = 'source-over'
    ctx.globalCompositeOperation = 'lighter'
    ctx.drawImage(L.c, 0, 0)
  }
  ctx.restore()
}

/** 横条错位：n 条随机高度的横条往左右挪 */
function slices(ctx: Ctx, src: CanvasImageSource, W: number, H: number, S: number, n: number, amp: number, key: number): void {
  if (amp <= 0.5) return
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  for (let i = 0; i < n; i += 1) {
    const y = Math.floor(hash(key * 3.1 + i * 7.7) * H)
    const h = Math.max(2, Math.floor((0.008 + hash(key * 1.9 + i * 3.3) ** 2 * 0.08) * H))
    const dx = (hash(key * 5.3 + i * 1.1) - 0.5) * 2 * amp
    ctx.drawImage(src, 0, y, W, h, dx, y, W, h)
    if (hash(key + i * 9.1) > 0.82) ctx.drawImage(src, 0, y, W, h, dx - W * Math.sign(dx || 1), y, W, h)
  }
  ctx.restore()
  void S
}

function fontPx(ctx: Ctx, weight: number, px: number, fam: string): void {
  ctx.font = `${weight} ${Math.max(6, Math.round(px))}px ${fam}`
}

/** 字太宽就缩到放得下 */
function fitText(ctx: Ctx, text: string, weight: number, px: number, maxW: number, fam: string): number {
  fontPx(ctx, weight, px, fam)
  const w = ctx.measureText(text).width
  if (w <= maxW || w <= 0) return px
  const f = Math.max(6, Math.floor((px * maxW) / w))
  fontPx(ctx, weight, f, fam)
  return f
}

const listOfText = (raw: string): string[] =>
  raw
    .split(/[\/|｜\n]/)
    .map((s) => s.trim())
    .filter(Boolean)
const colorsOf = (raw: string, def: string[]): string[] => {
  const out = raw
    .split(/[,\s]+/)
    .map((s) => s.trim())
    .filter((s) => /^#[0-9a-f]{3,8}$/i.test(s))
  return out.length ? out : def
}

// ── 1 胶片闪切 ───────────────────────────────────────────────────────

function paintFilm(ctx: Ctx, snap: HTMLCanvasElement, W: number, H: number, S: number, r: Rh, v: MotionValues): void {
  const a = r.amount
  // 片门轻晃：低频抖 + 偶尔跳一下
  const f = Math.floor(r.t * 24)
  const wx = (Math.sin(r.t * 2.3) * 0.6 + (hash(f * 0.37) - 0.5) * 0.5) * S * 0.0025 * a
  const wy = (Math.sin(r.t * 1.7 + 1) * 0.6 + (hash(f * 0.91) - 0.5) * 0.6) * S * 0.003 * a
  // 剪切点一砸：从 1.06 落到 1.02
  const k = hit(r.cut, 0.35)
  drawPic(ctx, snap, W, H, 1.025 + k * 0.035 * a, wx, wy, 0, 'contrast(1.08) saturate(0.88) sepia(0.16)')
  // 暖高光、青阴影
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalCompositeOperation = 'soft-light'
  const g = ctx.createLinearGradient(0, 0, W, H)
  g.addColorStop(0, 'rgba(255,170,90,0.55)')
  g.addColorStop(1, 'rgba(20,90,110,0.45)')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, W, H)
  ctx.restore()
  vignette(ctx, W, H, 0.5)
  grain(ctx, W, H, r.t, 0.16 + 0.06 * a)
  // 剪切点过曝（前两帧最亮）
  const over = r.ci > 0 ? hit(r.cut, 0.18) : 0
  flash(ctx, W, H, over * 0.8 * a, '#fff2dc', 'screen')
  // 小节头漏光：橙红光从一边烧进来
  const leak = hit(r.bar, 0.9) * a
  if (leak > 0.01) {
    const side = hash(r.bari * 3.7 + r.seed) > 0.5
    const lx = side ? W * (0.05 + (1 - leak) * 0.2) : W * (0.95 - (1 - leak) * 0.2)
    const rg = ctx.createRadialGradient(lx, H * 0.4, 0, lx, H * 0.4, S * 0.95)
    rg.addColorStop(0, `rgba(255,140,40,${(0.85 * leak).toFixed(3)})`)
    rg.addColorStop(0.45, `rgba(255,60,30,${(0.45 * leak).toFixed(3)})`)
    rg.addColorStop(1, 'rgba(255,40,0,0)')
    ctx.save()
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.globalCompositeOperation = 'screen'
    ctx.fillStyle = rg
    ctx.fillRect(0, 0, W, H)
    ctx.restore()
  }
  // 宽银幕黑边 + 片名 / 片号
  const bk = clamp01(wnum(v, 'bars235', 1))
  if (bk > 0.01) {
    const target = W / 2.35
    const bh = Math.max(0, ((H - Math.min(H, target)) / 2) * bk * easeOut(r.t / 0.6))
    ctx.save()
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.fillStyle = '#050505'
    ctx.fillRect(0, 0, W, bh)
    ctx.fillRect(0, H - bh, W, bh)
    if (bh > S * 0.05) {
      ctx.fillStyle = 'rgba(255,236,210,0.85)'
      ctx.textBaseline = 'middle'
      const title = wstr(v, 'title', 'SUMMER REEL')
      fontPx(ctx, 600, bh * 0.26, DISPLAY)
      ctx.textAlign = 'left'
      if (title) {
        ctx.save()
          ; (ctx as Ctx & { letterSpacing?: string }).letterSpacing = `${Math.round(bh * 0.12)}px`
        ctx.fillText(title.toUpperCase(), W * 0.04, bh * 0.5)
        ctx.restore()
      }
      fontPx(ctx, 500, bh * 0.2, MONO)
      ctx.fillStyle = 'rgba(255,200,120,0.8)'
      const stock = wstr(v, 'stock', 'KODAK 5219')
      const frameNo = String(f % 10000).padStart(4, '0')
      ctx.fillText(`${stock}  ▸ 24FPS  ${frameNo}`, W * 0.04, H - bh * 0.5)
      ctx.textAlign = 'right'
      ctx.fillText(`SC.${String(r.ci + 1).padStart(2, '0')}  TK.${(r.bari % 9) + 1}`, W * 0.96, H - bh * 0.5)
      // 片孔：黑边上方一排小方孔
      ctx.fillStyle = 'rgba(255,236,210,0.12)'
      const hole = bh * 0.16
      const step = hole * 2.6
      const off = (r.t * 90) % step
      for (let x = -off; x < W; x += step) ctx.fillRect(x, bh * 0.08, hole, hole * 0.7)
    }
    ctx.restore()
  }
}

// ── 2 霓虹描边 ───────────────────────────────────────────────────────

/** 画面缩到 sw 宽取像素（逐像素的画法都在小图上做，再放大回去） */
function smallPixels(snap: HTMLCanvasElement, W: number, H: number, sw: number, name: string, filter = ''): { c: HTMLCanvasElement; g: Ctx; sw: number; sh: number; img: ImageData } | null {
  const w = Math.max(8, Math.round(Math.min(sw, W)))
  const h = Math.max(8, Math.round((w * H) / W))
  const L = layer(name, w, h)
  if (!L) return null
  L.g.setTransform(1, 0, 0, 1, 0, 0)
  L.g.globalCompositeOperation = 'source-over'
  L.g.imageSmoothingEnabled = true
  if (filter) L.g.filter = filter
  L.g.drawImage(snap, 0, 0, w, h)
  L.g.filter = 'none'
  return { c: L.c, g: L.g, sw: w, sh: h, img: L.g.getImageData(0, 0, w, h) }
}

/** 亮度的 2% / 98% 分位：夜景、逆光这种整体很暗 / 很亮的素材先拉开再上色，不然整屏一个颜色 */
function lumLevels(d: Uint8ClampedArray): { lo: number; hi: number } {
  const hist = new Uint32Array(256)
  const n = d.length / 4
  for (let i = 0; i < d.length; i += 4) hist[Math.round(d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114)] += 1
  let acc = 0
  let lo = 0
  let hi = 255
  for (let v = 0; v < 256; v += 1) {
    acc += hist[v]
    if (acc >= n * 0.02) {
      lo = v
      break
    }
  }
  acc = 0
  for (let v = 255; v >= 0; v -= 1) {
    acc += hist[v]
    if (acc >= n * 0.02) {
      hi = v
      break
    }
  }
  if (hi - lo < 24) {
    const mid = (hi + lo) / 2
    lo = Math.max(0, mid - 12)
    hi = Math.min(255, mid + 12)
  }
  return { lo, hi }
}

const rgbOf = (hex: string): [number, number, number] => {
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(hex.trim())
  if (!m) return [255, 255, 255]
  const s = m[1].length === 3 ? m[1].split('').map((c) => c + c).join('') : m[1]
  const n = parseInt(s, 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

function edgeLayer(snap: HTMLCanvasElement, W: number, H: number, color: string, thick: number): HTMLCanvasElement | null {
  const sw = 400
  const sh = Math.max(8, Math.round((sw * H) / W))
  const small = layer('eb5b-edge-src', sw, sh)
  const out = layer('eb5b-edge', sw, sh)
  if (!small || !out) return null
  small.g.setTransform(1, 0, 0, 1, 0, 0)
  small.g.drawImage(snap, 0, 0, sw, sh)
  const src = small.g.getImageData(0, 0, sw, sh).data
  const lum = new Float32Array(sw * sh)
  for (let i = 0; i < sw * sh; i += 1) lum[i] = src[i * 4] * 0.299 + src[i * 4 + 1] * 0.587 + src[i * 4 + 2] * 0.114
  const img = out.g.createImageData(sw, sh)
  const d = img.data
  const m = /^#([0-9a-f]{6})$/i.exec(color)
  const n = m ? parseInt(m[1], 16) : 0xffffff
  const cr = (n >> 16) & 255
  const cg = (n >> 8) & 255
  const cb = n & 255
  // 梯度幅值：先全算出来，按分位定阈值（细节多的街景也只留最强的那一成多轮廓，不会整片涂满）
  const mags = new Float32Array(sw * sh)
  const hist = new Uint32Array(256)
  for (let y = 1; y < sh - 1; y += 1) {
    for (let x = 1; x < sw - 1; x += 1) {
      const i = y * sw + x
      const gx = -lum[i - sw - 1] - 2 * lum[i - 1] - lum[i + sw - 1] + lum[i - sw + 1] + 2 * lum[i + 1] + lum[i + sw + 1]
      const gy = -lum[i - sw - 1] - 2 * lum[i - sw] - lum[i - sw + 1] + lum[i + sw - 1] + 2 * lum[i + sw] + lum[i + sw + 1]
      const mag = Math.sqrt(gx * gx + gy * gy)
      mags[i] = mag
      hist[Math.min(255, Math.floor(mag / 4))] += 1
    }
  }
  const pct = (p: number): number => {
    const need = sw * sh * p
    let acc = 0
    for (let v = 255; v >= 0; v -= 1) {
      acc += hist[v]
      if (acc >= need) return v * 4
    }
    return 0
  }
  // 留下最强的约 12%（thick 越大留得越多）
  const lo = Math.max(24, pct(0.12 * thick))
  const hi = Math.max(lo + 30, pct(0.03))
  for (let y = 1; y < sh - 1; y += 1) {
    for (let x = 1; x < sw - 1; x += 1) {
      const i = y * sw + x
      const k = clamp01((mags[i] - lo) / (hi - lo))
      if (k <= 0) continue
      d[i * 4] = cr
      d[i * 4 + 1] = cg
      d[i * 4 + 2] = cb
      d[i * 4 + 3] = Math.round(255 * Math.min(1, k * 1.4))
    }
  }
  out.g.putImageData(img, 0, 0)
  return out.c
}

function paintNeon(ctx: Ctx, snap: HTMLCanvasElement, W: number, H: number, S: number, r: Rh, v: MotionValues): void {
  const a = r.amount
  const cols = colorsOf(wstr(v, 'colors', ''), ['#ff2bd6', '#00e5ff', '#b6ff00', '#ffd400'])
  const col = cols[r.bi % cols.length]
  const kb = hit(r.beat, Math.min(0.32, r.beatLen * 0.8))
  const kbar = hit(r.bar, 0.22)
  const dim = clamp01(wnum(v, 'dim', 0.62))
  // 底下的画面：褪色压暗；小节头那几帧整屏黑，只剩线
  const s = 1 + kb * 0.04 * a
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.fillStyle = '#05030a'
  ctx.fillRect(0, 0, W, H)
  ctx.restore()
  const keep = (1 - dim) * (1 - kbar * 0.9)
  if (keep > 0.02) {
    ctx.save()
    ctx.globalAlpha = keep
    drawPic(ctx, snap, W, H, s, 0, 0, 0, 'grayscale(0.75) contrast(1.15)')
    ctx.restore()
  }
  // 颜色底光
  flash(ctx, W, H, 0.12 + kb * 0.1, col, 'soft-light')
  const edges = edgeLayer(snap, W, H, col, 1 + kb * 0.5)
  if (!edges) return
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.translate(W / 2, H / 2)
  ctx.scale(s, s)
  ctx.imageSmoothingEnabled = true
  ctx.globalCompositeOperation = 'lighter'
  // 外发光（糊开的一层）+ 灯管本身（清楚的一层）+ 白芯
  ctx.filter = `blur(${(S * (0.009 + kb * 0.008)).toFixed(1)}px)`
  ctx.globalAlpha = 0.75 + kb * 0.25
  ctx.drawImage(edges, -W / 2, -H / 2, W, H)
  ctx.filter = 'none'
  ctx.globalAlpha = 0.9
  ctx.drawImage(edges, -W / 2, -H / 2, W, H)
  ctx.globalAlpha = 0.25 + kb * 0.35
  ctx.filter = 'brightness(3) saturate(0.2)'
  ctx.drawImage(edges, -W / 2, -H / 2, W, H)
  ctx.filter = 'none'
  ctx.restore()
  // 拍点上的一圈光
  flash(ctx, W, H, kb * 0.18 * a, col, 'screen')
  scanlines(ctx, W, H, S, 0.08)
  vignette(ctx, W, H, 0.55)
}

// ── 3 数码故障 ───────────────────────────────────────────────────────

function paintGlitch(ctx: Ctx, snap: HTMLCanvasElement, W: number, H: number, S: number, r: Rh, v: MotionValues): void {
  const a = r.amount
  const kc = hit(r.cut, 0.3)
  const kb = hit(r.beat, Math.min(0.2, r.beatLen * 0.6))
  const k = Math.max(kc, kb * 0.6) * a
  const f = Math.floor(r.t * 24)
  // 平时一点点色差
  const base = S * 0.0025
  const dx = base + k * S * 0.025 * (hash(f * 1.7) > 0.5 ? 1 : -1)
  if (k > 0.04) rgbSplit(ctx, snap, W, H, dx, -dx * 0.8, k * S * 0.004, 0)
  else rgbSplit(ctx, snap, W, H, base, -base)
  if (k > 0.05) {
    // 横条错位
    const tmp = layer('eb5b-gl', W, H)
    if (tmp) {
      tmp.g.setTransform(1, 0, 0, 1, 0, 0)
      tmp.g.drawImage(ctx.canvas, 0, 0)
      slices(ctx, tmp.c, W, H, S, Math.round(4 + k * 14), k * S * 0.12, f * 13 + r.seed)
    }
    // 色块花屏
    const blocks = Math.round(k * 10)
    ctx.save()
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    for (let i = 0; i < blocks; i += 1) {
      const bw = S * (0.04 + hash(f * 2.3 + i) * 0.18)
      const bh = S * (0.02 + hash(f * 3.1 + i) * 0.06)
      const x = hash(f * 4.7 + i * 1.3) * (W - bw)
      const y = hash(f * 5.9 + i * 2.1) * (H - bh)
      const sx = hash(f * 6.1 + i * 3.7) * (W - bw)
      const sy = hash(f * 7.3 + i * 4.1) * (H - bh)
      ctx.drawImage(snap, sx, sy, bw, bh, x, y, bw, bh)
      if (hash(f + i * 11.3) > 0.6) {
        ctx.globalCompositeOperation = 'difference'
        ctx.fillStyle = hash(i * 2.7 + f) > 0.5 ? '#00ffd0' : '#ff00a8'
        ctx.fillRect(x, y, bw, bh)
        ctx.globalCompositeOperation = 'source-over'
      }
    }
    // 一截反色
    if (kc > 0.3) {
      const y = hash(f * 9.1 + r.ci) * H * 0.8
      ctx.globalCompositeOperation = 'difference'
      ctx.fillStyle = '#fff'
      ctx.fillRect(0, y, W, H * (0.06 + hash(f * 3.3) * 0.12))
      ctx.globalCompositeOperation = 'source-over'
    }
    ctx.restore()
  }
  scanlines(ctx, W, H, S, 0.1 + k * 0.1)
  // 小节头一行字
  const hud = wstr(v, 'hud', 'SIGNAL LOST')
  const kh = hit(r.bar, 0.5)
  if (hud && kh > 0.02 && f % 4 < 3) {
    ctx.save()
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    const px = S * 0.06
    fontPx(ctx, 800, px, MONO)
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    const y = H * (0.2 + hash(r.bari * 1.3) * 0.6)
    const tw = ctx.measureText(hud).width
    ctx.fillStyle = 'rgba(0,0,0,0.75)'
    ctx.fillRect(W / 2 - tw / 2 - px * 0.4, y - px * 0.7, tw + px * 0.8, px * 1.4)
    ctx.fillStyle = '#00ffd0'
    ctx.fillText(hud, W / 2 + px * 0.06, y)
    ctx.fillStyle = '#ff00a8'
    ctx.fillText(hud, W / 2 - px * 0.06, y)
    ctx.fillStyle = '#fff'
    ctx.fillText(hud, W / 2, y)
    ctx.restore()
  }
}

// ── 4 漫画分格 ───────────────────────────────────────────────────────

function dotPaper(ctx: Ctx, W: number, H: number, S: number, color: string, t: number): void {
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.fillStyle = color
  ctx.fillRect(0, 0, W, H)
  ctx.fillStyle = 'rgba(0,0,0,0.16)'
  const step = S * 0.03
  const off = (t * S * 0.02) % step
  for (let y = -step; y < H + step; y += step) {
    const odd = Math.round(y / step) % 2 === 0
    for (let x = -step; x < W + step; x += step) {
      ctx.beginPath()
      ctx.arc(x + (odd ? step / 2 : 0) + off, y + off, step * 0.2, 0, TAU)
      ctx.fill()
    }
  }
  ctx.restore()
}

/**
 * 漫画三调：亮度先按这一帧拉开，亮部留白、中间调画网点（越暗点越大）、暗部涂黑，再描一层墨线（最强的一成多轮廓）。
 * 在 720 宽的小图上逐像素做，网点格子 4 像素（放大回去约 10 像素一格）。
 */
function mangaPx(snap: HTMLCanvasElement, W: number, H: number, S: number): HTMLCanvasElement | null {
  const px = smallPixels(snap, W, H, 720, 'eb5b-manga')
  if (!px) return null
  const { sw, sh } = px
  const d = px.img.data
  const { lo, hi } = lumLevels(d)
  const span = Math.max(1, hi - lo)
  const lum = new Float32Array(sw * sh)
  for (let i = 0, p = 0; i < d.length; i += 4, p += 1) lum[p] = clamp01((d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114 - lo) / span)
  // 墨线：梯度幅值的前 12%
  const mag = new Float32Array(sw * sh)
  const hist = new Uint32Array(256)
  for (let y = 1; y < sh - 1; y += 1) {
    for (let x = 1; x < sw - 1; x += 1) {
      const i = y * sw + x
      const gx = lum[i + 1] - lum[i - 1] + (lum[i - sw + 1] - lum[i - sw - 1] + lum[i + sw + 1] - lum[i + sw - 1]) * 0.5
      const gy = lum[i + sw] - lum[i - sw] + (lum[i + sw - 1] - lum[i - sw - 1] + lum[i + sw + 1] - lum[i - sw + 1]) * 0.5
      const m = Math.sqrt(gx * gx + gy * gy)
      mag[i] = m
      hist[Math.min(255, Math.floor(m * 200))] += 1
    }
  }
  let acc = 0
  let edge = 1
  for (let v = 255; v >= 0; v -= 1) {
    acc += hist[v]
    if (acc >= sw * sh * 0.12) {
      edge = Math.max(0.06, v / 200)
      break
    }
  }
  const cell = 4
  for (let y = 0; y < sh; y += 1) {
    for (let x = 0; x < sw; x += 1) {
      const p = y * sw + x
      const l = lum[p]
      let ink: boolean
      if (mag[p] > edge) ink = true
      else if (l > 0.66) ink = false
      else if (l < 0.2) ink = true
      else {
        // 网点：45° 格子，点的半径随暗度变大
        const u = (x + y) / cell
        const v = (x - y) / cell
        const du = u - Math.round(u)
        const dv = v - Math.round(v)
        const r = (0.66 - l) / 0.46
        ink = du * du + dv * dv < r * 0.32
      }
      const o = p * 4
      const c = ink ? 16 : 250
      d[o] = c
      d[o + 1] = c
      d[o + 2] = ink ? 18 : 244
      d[o + 3] = 255
    }
  }
  px.g.putImageData(px.img, 0, 0)
  void S
  return px.c
}

function starburst(ctx: Ctx, cx: number, cy: number, r: number, spikes: number, seed: number, fill: string, stroke: string, lw: number): void {
  ctx.beginPath()
  for (let i = 0; i < spikes * 2; i += 1) {
    const ang = (i / (spikes * 2)) * TAU
    const rr = i % 2 === 0 ? r * (0.92 + hash(seed + i) * 0.25) : r * (0.55 + hash(seed * 2 + i) * 0.12)
    const x = cx + Math.cos(ang) * rr
    const y = cy + Math.sin(ang) * rr * 0.78
    if (i === 0) ctx.moveTo(x, y)
    else ctx.lineTo(x, y)
  }
  ctx.closePath()
  ctx.fillStyle = fill
  ctx.fill()
  ctx.lineWidth = lw
  ctx.strokeStyle = stroke
  ctx.lineJoin = 'round'
  ctx.stroke()
}

function paintComic(ctx: Ctx, snap: HTMLCanvasElement, W: number, H: number, S: number, r: Rh, v: MotionValues, key: string): void {
  const a = r.amount
  const papers = colorsOf(wstr(v, 'papers', ''), ['#ffd23f', '#ff5d8f', '#3fd0ff', '#9bff6a'])
  dotPaper(ctx, W, H, S, papers[r.ci % papers.length], r.t)
  // 分格：每个镜头歪一点，砸进来
  const m = S * 0.08
  const tilt = (hash(r.ci * 4.1 + r.seed) - 0.5) * 0.07
  const slam = hit(r.cut, 0.18)
  const pw = W - m * 2
  const ph = H - m * 2
  void key
  const comic = mangaPx(snap, W, H, S)
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.translate(W / 2 + (hash(r.ci * 2.9) - 0.5) * S * 0.02, H / 2)
  ctx.rotate(tilt)
  ctx.scale(1 + slam * 0.08 * a, 1 + slam * 0.08 * a)
  // 白边 + 黑粗框 + 投影
  ctx.fillStyle = '#111'
  ctx.fillRect(-pw / 2 + S * 0.012, -ph / 2 + S * 0.016, pw, ph)
  ctx.fillStyle = '#fff'
  ctx.fillRect(-pw / 2 - S * 0.008, -ph / 2 - S * 0.008, pw + S * 0.016, ph + S * 0.016)
  ctx.save()
  ctx.beginPath()
  ctx.rect(-pw / 2, -ph / 2, pw, ph)
  ctx.clip()
  const kb = hit(r.beat, 0.2)
  const z = 1.04 + kb * 0.04 * a
  ctx.scale(z, z)
  if (comic) ctx.drawImage(comic, -pw / 2, -ph / 2, pw, ph)
  else ctx.drawImage(snap, -pw / 2, -ph / 2, pw, ph)
  ctx.restore()
  // 小节头：分格里画集中线
  const kl = hit(r.bar, 0.45) * a
  if (kl > 0.03) {
    ctx.save()
    ctx.beginPath()
    ctx.rect(-pw / 2, -ph / 2, pw, ph)
    ctx.clip()
    ctx.strokeStyle = `rgba(0,0,0,${(0.75 * kl).toFixed(3)})`
    const R0 = Math.hypot(pw, ph) / 2
    for (let i = 0; i < 90; i += 1) {
      const ang = (i / 90) * TAU + hash(i * 3.1) * 0.05
      const inner = R0 * (0.42 + hash(i * 7.3 + r.bari) * 0.22)
      ctx.lineWidth = S * (0.002 + hash(i * 1.9) * 0.004)
      ctx.beginPath()
      ctx.moveTo(Math.cos(ang) * inner, Math.sin(ang) * inner)
      ctx.lineTo(Math.cos(ang) * R0, Math.sin(ang) * R0)
      ctx.stroke()
    }
    ctx.restore()
  }
  ctx.lineWidth = S * 0.012
  ctx.strokeStyle = '#111'
  ctx.strokeRect(-pw / 2, -ph / 2, pw, ph)
  ctx.restore()
  // 拟声字：剪切点在一个角上蹦出来
  const words = listOfText(wstr(v, 'words', '砰！/燃！/冲！/哇！/BAM!'))
  if (words.length) {
    const life = clamp01(1 - r.cut / Math.min(0.9, r.cutLen))
    const pop = r.cut < 0.12 ? easeOut(r.cut / 0.12) * 1.15 : 1 + Math.sin(r.cut * 9) * 0.02
    if (life > 0.02) {
      const word = words[r.ci % words.length]
      const corner = Math.floor(hash(r.ci * 5.7 + r.seed) * 4)
      const cx = corner % 2 === 0 ? W * 0.24 : W * 0.76
      const cy = corner < 2 ? H * 0.26 : H * 0.72
      const rad = S * 0.17
      ctx.save()
      ctx.setTransform(1, 0, 0, 1, 0, 0)
      ctx.globalAlpha = clamp01(life * 3)
      ctx.translate(cx, cy)
      ctx.rotate((hash(r.ci * 1.3) - 0.5) * 0.4)
      ctx.scale(pop, pop)
      starburst(ctx, S * 0.012, S * 0.014, rad, 13, r.ci * 7 + r.seed, '#111', '#111', S * 0.008)
      starburst(ctx, 0, 0, rad, 13, r.ci * 7 + r.seed, r.ci % 2 ? '#ffe600' : '#ff3b30', '#111', S * 0.008)
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      fitText(ctx, word, 900, rad * 0.62, rad * 1.45, DISPLAY)
      ctx.lineJoin = 'round'
      ctx.lineWidth = S * 0.022
      ctx.strokeStyle = '#111'
      ctx.strokeText(word, 0, rad * 0.04)
      ctx.lineWidth = S * 0.009
      ctx.strokeStyle = '#fff'
      ctx.strokeText(word, 0, rad * 0.04)
      ctx.fillStyle = r.ci % 2 ? '#ff3b30' : '#ffe600'
      ctx.fillText(word, 0, rad * 0.04)
      ctx.restore()
    }
  }
}

// ── 5 镜像万花筒 ─────────────────────────────────────────────────────

const MIRROR_MODES = ['h', 'v', 'quad', 'tri', 'k6'] as const

function paintMirror(ctx: Ctx, snap: HTMLCanvasElement, W: number, H: number, S: number, r: Rh): void {
  const a = r.amount
  const kb = hit(r.beat, Math.min(0.25, r.beatLen * 0.7))
  // 小节头起万花筒转一拍（最多 0.6 秒），其余时间每拍换一种镜像
  const kWin = Math.min(0.6, r.beatLen)
  const barSpin = clamp01(r.bar / kWin)
  const onBar = r.bar < kWin
  const mode = onBar ? 'k6' : MIRROR_MODES[(r.bi + r.seed) % (MIRROR_MODES.length - 1)]
  const z = 1 + kb * 0.05 * a
  const src = layer('eb5b-mir-src', W, H)
  if (!src) return
  src.g.setTransform(1, 0, 0, 1, 0, 0)
  src.g.drawImage(snap, 0, 0)
  const sc = src.c
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.fillStyle = '#000'
  ctx.fillRect(0, 0, W, H)
  ctx.translate(W / 2, H / 2)
  ctx.scale(z, z)
  ctx.translate(-W / 2, -H / 2)
  const half = (sx: number, sy: number, sw: number, sh: number, dx: number, dy: number, dw: number, dh: number, fx: boolean, fy: boolean): void => {
    ctx.save()
    ctx.translate(dx + (fx ? dw : 0), dy + (fy ? dh : 0))
    ctx.scale(fx ? -1 : 1, fy ? -1 : 1)
    ctx.drawImage(sc, sx, sy, sw, sh, 0, 0, dw, dh)
    ctx.restore()
  }
  if (mode === 'h') {
    half(W * 0.25, 0, W / 2, H, 0, 0, W / 2, H, false, false)
    half(W * 0.25, 0, W / 2, H, W / 2, 0, W / 2, H, true, false)
  } else if (mode === 'v') {
    half(0, H * 0.25, W, H / 2, 0, 0, W, H / 2, false, false)
    half(0, H * 0.25, W, H / 2, 0, H / 2, W, H / 2, false, true)
  } else if (mode === 'quad') {
    const sx = W * 0.25
    const sy = H * 0.25
    half(sx, sy, W / 2, H / 2, 0, 0, W / 2, H / 2, false, false)
    half(sx, sy, W / 2, H / 2, W / 2, 0, W / 2, H / 2, true, false)
    half(sx, sy, W / 2, H / 2, 0, H / 2, W / 2, H / 2, false, true)
    half(sx, sy, W / 2, H / 2, W / 2, H / 2, W / 2, H / 2, true, true)
  } else if (mode === 'tri') {
    const w3 = W / 3
    half(w3, 0, w3, H, w3, 0, w3, H, false, false)
    half(w3, 0, w3, H, 0, 0, w3, H, true, false)
    half(w3, 0, w3, H, w3 * 2, 0, w3, H, true, false)
    ctx.fillStyle = '#000'
    ctx.fillRect(w3 - S * 0.004, 0, S * 0.008, H)
    ctx.fillRect(w3 * 2 - S * 0.004, 0, S * 0.008, H)
  } else {
    const cx = W / 2
    const cy = H / 2
    const Rr = Math.hypot(W, H) * 0.6
    const rot = (onBar ? easeOut(barSpin) * (TAU / 6) : 0) + r.t * 0.15
    for (let i = 0; i < 6; i += 1) {
      ctx.save()
      ctx.translate(cx, cy)
      ctx.rotate(rot + (i * TAU) / 6)
      if (i % 2) ctx.scale(1, -1)
      ctx.beginPath()
      ctx.moveTo(0, 0)
      ctx.arc(0, 0, Rr, -Math.PI / 6 - 0.004, Math.PI / 6 + 0.004)
      ctx.closePath()
      ctx.clip()
      ctx.drawImage(sc, W * 0.1, H * 0.1, W * 0.8, H * 0.8, -S * 0.08, -H * 0.4, W * 0.8, H * 0.8)
      ctx.restore()
    }
  }
  ctx.restore()
  flash(ctx, W, H, kb * 0.12 * a, '#ffffff', 'screen')
  vignette(ctx, W, H, 0.35)
}

// ── 6 格子快闪 ───────────────────────────────────────────────────────

const GRIDS: ReadonlyArray<readonly [number, number]> = [
  [2, 2],
  [3, 3],
  [3, 1],
  [1, 3],
  [3, 2]
]

function paintGrid(ctx: Ctx, snap: HTMLCanvasElement, W: number, H: number, S: number, r: Rh): void {
  const a = r.amount
  const [cols, rows] = GRIDS[(r.ci + r.seed) % GRIDS.length]
  const n = cols * rows
  const gap = S * 0.012
  const cw = (W - gap * (cols + 1)) / cols
  const ch = (H - gap * (rows + 1)) / rows
  // 这个镜头里的第几拍：点亮第几格
  const lit = (r.bi * 5 + r.ci * 3 + r.seed) % n
  const kb = hit(r.beat, 0.25)
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.fillStyle = '#0b0b0d'
  ctx.fillRect(0, 0, W, H)
  for (let j = 0; j < n; j += 1) {
    const cx = j % cols
    const cy = Math.floor(j / cols)
    // 剪切点：格子一个个弹出来
    const order = (j * 5 + r.ci) % n
    const p = easeOut((r.cut - order * 0.018) / 0.1)
    if (p <= 0) continue
    const x = gap + cx * (cw + gap)
    const y = gap + cy * (ch + gap)
    const on = j === lit
    const s = (0.85 + 0.15 * p) * (on ? 1 + kb * 0.04 * a : 1)
    ctx.save()
    ctx.translate(x + cw / 2, y + ch / 2)
    ctx.scale(s, s)
    ctx.globalAlpha = p
    ctx.beginPath()
    ctx.rect(-cw / 2, -ch / 2, cw, ch)
    ctx.clip()
    ctx.filter = on ? 'saturate(1.25) contrast(1.05) brightness(1.1)' : 'grayscale(1) brightness(1.05) contrast(1.15)'
    // 每格取画面不同的一块（像多机位）
    const fx = cols === 1 ? 0.5 : 0.2 + (cx / Math.max(1, cols - 1)) * 0.6
    const fy = rows === 1 ? 0.5 : 0.2 + (cy / Math.max(1, rows - 1)) * 0.6
    coverInto(ctx, snap, -cw / 2, -ch / 2, cw, ch, fx, fy, n > 4 ? 1.25 : 1.1)
    ctx.filter = 'none'
    ctx.restore()
    if (on) {
      ctx.save()
      ctx.translate(x + cw / 2, y + ch / 2)
      ctx.scale(s, s)
      ctx.lineWidth = S * 0.006
      ctx.strokeStyle = '#ffffff'
      ctx.strokeRect(-cw / 2, -ch / 2, cw, ch)
      // 格子编号
      fontPx(ctx, 800, S * 0.035, DISPLAY)
      ctx.fillStyle = '#ffffff'
      ctx.textAlign = 'left'
      ctx.textBaseline = 'top'
      ctx.fillText(String(j + 1).padStart(2, '0'), -cw / 2 + S * 0.015, -ch / 2 + S * 0.012)
      ctx.restore()
    }
  }
  ctx.restore()
  flash(ctx, W, H, (r.ci > 0 ? hit(r.cut, 0.1) : 0) * 0.5 * a)
}

// ── 7 瑞士网格 ───────────────────────────────────────────────────────

/** 12 栏 × 8 行网格里的矩形：[栏, 行, 宽, 高] */
const SWISS: ReadonlyArray<readonly [number, number, number, number]> = [
  [1, 1, 7, 5],
  [5, 2, 7, 5],
  [0, 3, 6, 5],
  [3, 0, 9, 5],
  [6, 1, 6, 6],
  [2, 2, 8, 5],
  [0, 0, 8, 4],
  [4, 4, 8, 4],
  [1, 2, 5, 6],
  [7, 0, 5, 7]
]

function swissRect(i: number, seed: number, W: number, H: number, m: number): { x: number; y: number; w: number; h: number } {
  const [c, rr, w, h] = SWISS[(i * 7 + seed) % SWISS.length]
  const cw = (W - m * 2) / 12
  const rh = (H - m * 2) / 8
  return { x: m + c * cw, y: m + rr * rh, w: w * cw, h: h * rh }
}

function paintSwiss(ctx: Ctx, snap: HTMLCanvasElement, W: number, H: number, S: number, r: Rh, v: MotionValues): void {
  const a = r.amount
  const red = wstr(v, 'red', '#e63322')
  const paper = wstr(v, 'paper', '#efede6')
  const m = S * 0.06
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.fillStyle = /^#[0-9a-f]{3,8}$/i.test(paper) ? paper : '#efede6'
  ctx.fillRect(0, 0, W, H)
  // 网格细线
  ctx.strokeStyle = 'rgba(0,0,0,0.07)'
  ctx.lineWidth = Math.max(1, S * 0.0012)
  for (let c = 0; c <= 12; c += 1) {
    const x = m + ((W - m * 2) / 12) * c
    ctx.beginPath()
    ctx.moveTo(x, 0)
    ctx.lineTo(x, H)
    ctx.stroke()
  }
  for (let rr = 0; rr <= 8; rr += 1) {
    const y = m + ((H - m * 2) / 8) * rr
    ctx.beginPath()
    ctx.moveTo(0, y)
    ctx.lineTo(W, y)
    ctx.stroke()
  }
  // 矩形：每一拍跳到网格上另一处（0.14 秒滑过去）
  const from = swissRect(Math.max(0, r.bi - 1), r.seed, W, H, m)
  const to = swissRect(r.bi, r.seed, W, H, m)
  const k = r.bi === 0 ? 1 : easeOut(r.beat / 0.14)
  const box = { x: lerpN(from.x, to.x, k), y: lerpN(from.y, to.y, k), w: lerpN(from.w, to.w, k), h: lerpN(from.h, to.h, k) }
  // 超大拍号：放在矩形没占的那一边
  const num = String((r.bi % 99) + 1).padStart(2, '0')
  const leftFree = to.x + to.w / 2 > W / 2
  const numPx = H * 0.42
  fontPx(ctx, 900, numPx, DISPLAY)
  ctx.fillStyle = '#111111'
  ctx.textBaseline = 'alphabetic'
  ctx.textAlign = leftFree ? 'left' : 'right'
  const kb = hit(r.beat, 0.2)
  const nx = leftFree ? m * 0.9 : W - m * 0.9
  ctx.save()
  ctx.translate(nx, H - m * 0.6 + kb * S * 0.015 * a)
  ctx.fillText(num, 0, 0)
  ctx.restore()
  // 画面
  ctx.save()
  ctx.beginPath()
  ctx.rect(box.x, box.y, box.w, box.h)
  ctx.clip()
  coverInto(ctx, snap, box.x, box.y, box.w, box.h, 0.5, 0.45, 1 + kb * 0.04 * a)
  ctx.restore()
  // 红方块贴在矩形一角、细线从矩形边伸出去
  const q = S * 0.06
  const corner = (r.bi + r.seed) % 4
  const qx = corner % 2 === 0 ? box.x - q * 0.5 : box.x + box.w - q * 0.5
  const qy = corner < 2 ? box.y - q * 0.5 : box.y + box.h - q * 0.5
  ctx.fillStyle = red
  ctx.fillRect(qx, qy, q * (1 + kb * 0.25), q * (1 + kb * 0.25))
  ctx.strokeStyle = '#111'
  ctx.lineWidth = Math.max(1, S * 0.002)
  ctx.beginPath()
  ctx.moveTo(0, box.y + box.h + S * 0.012)
  ctx.lineTo(W, box.y + box.h + S * 0.012)
  ctx.moveTo(box.x - S * 0.012, 0)
  ctx.lineTo(box.x - S * 0.012, H)
  ctx.stroke()
  // 竖排小字 + 页脚
  const title = wstr(v, 'title', 'BEAT / VOL.05')
  ctx.fillStyle = '#111'
  fontPx(ctx, 700, S * 0.022, DISPLAY)
  ctx.save()
  ctx.translate(W - m * 0.45, m)
  ctx.rotate(Math.PI / 2)
  ctx.textAlign = 'left'
  ctx.textBaseline = 'middle'
  ctx.fillText(title.toUpperCase(), 0, 0)
  ctx.restore()
  fontPx(ctx, 500, S * 0.018, MONO)
  ctx.textAlign = leftFree ? 'right' : 'left'
  ctx.textBaseline = 'top'
  ctx.fillText(`${(r.t).toFixed(2).padStart(6, '0')}  /  ${String(r.ci + 1).padStart(2, '0')}`, leftFree ? W - m : m, m * 0.35)
  ctx.restore()
}

// ── 8 动漫冲击 ───────────────────────────────────────────────────────

function speedLines(ctx: Ctx, W: number, H: number, S: number, k: number, seed: number, color: string): void {
  if (k <= 0.02) return
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  const cx = W / 2
  const cy = H / 2
  const R0 = Math.hypot(W, H) / 2
  ctx.fillStyle = color
  ctx.globalAlpha = clamp01(k)
  for (let i = 0; i < 70; i += 1) {
    const ang = (i / 70) * TAU + hash(i * 3.7 + seed) * 0.08
    const inner = R0 * (0.38 + hash(i * 5.1 + seed) * 0.3) * (1 + (1 - k) * 0.3)
    const wid = (0.004 + hash(i * 1.3 + seed) * 0.012) * S
    const ca = Math.cos(ang)
    const sa = Math.sin(ang)
    ctx.beginPath()
    ctx.moveTo(cx + ca * inner, cy + sa * inner)
    ctx.lineTo(cx + ca * R0 * 1.1 - sa * wid, cy + sa * R0 * 1.1 + ca * wid)
    ctx.lineTo(cx + ca * R0 * 1.1 + sa * wid, cy + sa * R0 * 1.1 - ca * wid)
    ctx.closePath()
    ctx.fill()
  }
  ctx.restore()
}

function paintImpact(ctx: Ctx, snap: HTMLCanvasElement, W: number, H: number, S: number, r: Rh): void {
  const a = r.amount
  const kb = hit(r.beat, Math.min(0.28, r.beatLen * 0.8))
  const f = Math.floor(r.t * 24)
  const sh = kb * S * 0.018 * a
  const dx = (hash(f * 1.31) - 0.5) * 2 * sh
  const dy = (hash(f * 2.17) - 0.5) * 2 * sh
  // 冲击帧：剪切点 / 小节头的前三帧
  const impactCut = r.ci > 0 && r.cut < 0.125
  const impactBar = r.t > 0.2 && r.bar < 0.125
  if (impactCut || impactBar) {
    const frame = Math.floor((impactCut ? r.cut : r.bar) * 24)
    ctx.save()
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.fillStyle = frame === 1 ? '#ffffff' : '#d4001a'
    ctx.fillRect(0, 0, W, H)
    ctx.restore()
    ctx.save()
    ctx.globalCompositeOperation = frame === 1 ? 'multiply' : 'screen'
    drawPic(ctx, snap, W, H, 1.12, dx, dy, (hash(f) - 0.5) * 0.03, frame === 1 ? 'grayscale(1) brightness(1.6) contrast(3)' : 'grayscale(1) brightness(1.6) contrast(3) invert(1)')
    ctx.restore()
    speedLines(ctx, W, H, S, 1, f, frame === 1 ? '#000000' : '#ffffff')
    return
  }
  drawPic(ctx, snap, W, H, 1.03 + kb * 0.09 * a, dx, dy, 0, 'saturate(1.4) contrast(1.12)')
  // 拍点上的边缘色差
  if (kb > 0.1) {
    ctx.save()
    ctx.globalCompositeOperation = 'screen'
    ctx.globalAlpha = kb * 0.4
    drawPic(ctx, snap, W, H, 1.06 + kb * 0.12 * a, dx + S * 0.01, dy, 0, 'sepia(1) saturate(6) hue-rotate(-50deg)')
    ctx.restore()
  }
  speedLines(ctx, W, H, S, kb * 0.85 * a, r.bi * 13 + r.seed, '#ffffff')
  vignette(ctx, W, H, 0.4 + kb * 0.25)
}

// ── 9 双色波普 ───────────────────────────────────────────────────────

let dotTile: { c: HTMLCanvasElement; size: number } | null = null
function dots(ctx: Ctx, W: number, H: number, S: number, color: string, alpha: number): void {
  const size = Math.max(6, Math.round(S * 0.016))
  if (!dotTile || dotTile.size !== size) {
    if (typeof document === 'undefined') return
    const c = document.createElement('canvas')
    c.width = size
    c.height = size
    const g = c.getContext('2d')
    if (!g) return
    g.fillStyle = '#000'
    g.beginPath()
    g.arc(size / 2, size / 2, size * 0.3, 0, TAU)
    g.fill()
    dotTile = { c, size }
  }
  const tint = layer('eb5b-dots', W, H)
  if (!tint) return
  tint.g.setTransform(1, 0, 0, 1, 0, 0)
  tint.g.globalCompositeOperation = 'source-over'
  tint.g.clearRect(0, 0, W, H)
  const pat = tint.g.createPattern(dotTile.c, 'repeat')
  if (!pat) return
  tint.g.fillStyle = pat
  tint.g.fillRect(0, 0, W, H)
  tint.g.globalCompositeOperation = 'source-in'
  tint.g.fillStyle = color
  tint.g.fillRect(0, 0, W, H)
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalAlpha = alpha
  ctx.drawImage(tint.c, 0, 0)
  ctx.restore()
}

/** 双色映射：亮度先按这一帧拉开（2% / 98%），暗处 = dark、亮处 = light，中间一条 S 曲线 */
function duotone(ctx: Ctx, snap: HTMLCanvasElement, W: number, H: number, dark: string, light: string, s: number): void {
  const px = smallPixels(snap, W, H, 720, 'eb5b-duo')
  if (!px) return
  const d = px.img.data
  const { lo, hi } = lumLevels(d)
  const [dr, dg, db] = rgbOf(dark)
  const [lr, lg, lb] = rgbOf(light)
  const span = Math.max(1, hi - lo)
  for (let i = 0; i < d.length; i += 4) {
    let l = clamp01((d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114 - lo) / span)
    l = l * l * (3 - 2 * l)
    d[i] = dr + (lr - dr) * l
    d[i + 1] = dg + (lg - dg) * l
    d[i + 2] = db + (lb - db) * l
    d[i + 3] = 255
  }
  px.g.putImageData(px.img, 0, 0)
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.imageSmoothingEnabled = true
  ctx.translate(W / 2, H / 2)
  ctx.scale(s, s)
  ctx.drawImage(px.c, -W / 2, -H / 2, W, H)
  ctx.restore()
}

function paintDuotone(ctx: Ctx, snap: HTMLCanvasElement, W: number, H: number, S: number, r: Rh, v: MotionValues): void {
  const a = r.amount
  const pals = wstr(v, 'palettes', '')
    .split(/[,\s]+/)
    .map((p) => p.split(':'))
    .filter((p) => p.length === 2 && p.every((c) => /^#[0-9a-f]{3,8}$/i.test(c)))
  const list = pals.length ? pals : [
    ['#1a1aff', '#ff5ac8'],
    ['#2b0a3d', '#ffd400'],
    ['#003b46', '#ff6a3d'],
    ['#0b0b0b', '#36f1cd'],
    ['#5b0e2d', '#ffa62b']
  ]
  const [d0, l0] = list[r.ci % list.length]
  // 每一拍深浅对调（第一拍正着）
  const swap = r.bi % 2 === 1
  const dark = swap ? l0 : d0
  const light = swap ? d0 : l0
  const kb = hit(r.beat, 0.25)
  duotone(ctx, snap, W, H, dark, light, 1.02 + kb * 0.05 * a)
  dots(ctx, W, H, S, dark, 0.22)
  // 圆环：跟着拍子放大
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  const rr = S * (0.3 + kb * 0.12 * a)
  ctx.lineWidth = S * (0.02 + kb * 0.02)
  ctx.strokeStyle = light
  ctx.globalAlpha = 0.85
  ctx.beginPath()
  ctx.arc(W * (0.5 + (hash(r.ci * 2.1 + r.seed) - 0.5) * 0.3), H * 0.45, rr, 0, TAU)
  ctx.stroke()
  ctx.globalAlpha = 1
  // 底部大字条
  const words = listOfText(wstr(v, 'title', 'POP / BEAT / LOUD'))
  if (words.length) {
    const bh = S * 0.13
    const y = H - bh - S * 0.05
    const slide = easeOut(r.cut / 0.18)
    ctx.fillStyle = light
    ctx.fillRect(-W * (1 - slide), y, W, bh)
    ctx.fillStyle = dark
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    const word = words[r.bi % words.length]
    fitText(ctx, word.toUpperCase(), 900, bh * 0.78, W * 0.9, DISPLAY)
    ctx.save()
    ctx.translate(W / 2 - W * (1 - slide), y + bh * 0.54)
    ctx.scale(1 + kb * 0.06, 1 + kb * 0.06)
    ctx.fillText(word.toUpperCase(), 0, 0)
    ctx.restore()
  }
  ctx.restore()
  flash(ctx, W, H, (r.ci > 0 ? hit(r.cut, 0.08) : 0) * 0.6 * a, light)
}

// ── 10 复古录像 ──────────────────────────────────────────────────────

function vcrText(ctx: Ctx, text: string, x: number, y: number, px: number, align: CanvasTextAlign): void {
  fontPx(ctx, 700, px, MONO)
  ctx.textAlign = align
  ctx.textBaseline = 'middle'
  ctx.fillStyle = 'rgba(0,0,0,0.55)'
  ctx.fillText(text, x + px * 0.08, y + px * 0.08)
  ctx.fillStyle = '#f2f2f2'
  ctx.fillText(text, x, y)
}

function paintVhs(ctx: Ctx, snap: HTMLCanvasElement, W: number, H: number, S: number, r: Rh, v: MotionValues): void {
  const a = r.amount
  const f = Math.floor(r.t * 24)
  const kc = r.ci > 0 ? hit(r.cut, 0.4) * a : 0
  // 色彩溢出：先缩小再放大（横向糊一点）+ 色差
  const soft = layer('eb5b-vhs-soft', Math.max(8, Math.round(W * 0.42)), Math.max(8, Math.round(H * 0.6)))
  if (!soft) return
  soft.g.setTransform(1, 0, 0, 1, 0, 0)
  soft.g.filter = 'saturate(1.35) contrast(1.05) brightness(1.04)'
  soft.g.drawImage(snap, 0, 0, soft.c.width, soft.c.height)
  soft.g.filter = 'none'
  const sh = S * (0.004 + kc * 0.02)
  rgbSplit(ctx, soft.c, W, H, sh, -sh * 0.6)
  // 跟踪条：一道慢慢往下滚，剪切点乱成一片
  const tmp = layer('eb5b-vhs-tmp', W, H)
  if (tmp) {
    tmp.g.setTransform(1, 0, 0, 1, 0, 0)
    tmp.g.drawImage(ctx.canvas, 0, 0)
    const bandY = ((r.t * 0.22 + hash(r.seed) * 1.2) % 1.25) * H - H * 0.1
    const bandH = H * 0.09
    ctx.save()
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    const rows = 14
    for (let i = 0; i < rows; i += 1) {
      const y = bandY + (i / rows) * bandH
      const dx = Math.sin(i * 1.7 + r.t * 30) * S * 0.012 + (hash(f * 3 + i) - 0.5) * S * 0.01
      ctx.drawImage(tmp.c, 0, y, W, bandH / rows + 1, dx, y, W, bandH / rows + 1)
    }
    ctx.fillStyle = 'rgba(255,255,255,0.12)'
    ctx.fillRect(0, bandY + bandH * 0.4, W, Math.max(1, S * 0.003))
    ctx.restore()
    if (kc > 0.05) slices(ctx, tmp.c, W, H, S, Math.round(6 + kc * 18), kc * S * 0.08, f * 7 + r.seed)
  }
  // 雪花：剪切点那一下最多
  grain(ctx, W, H, r.t, 0.12 + kc * 0.45, kc > 0.2 ? 'screen' : 'overlay')
  // 白色噪线
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.fillStyle = 'rgba(255,255,255,0.35)'
  for (let i = 0; i < 3 + Math.round(kc * 10); i += 1) {
    if (hash(f * 1.9 + i) < 0.55) continue
    ctx.fillRect(hash(f * 2.3 + i) * W, hash(f * 3.7 + i) * H, W * (0.05 + hash(f + i) * 0.3), Math.max(1, S * 0.002))
  }
  ctx.restore()
  scanlines(ctx, W, H, S, 0.12)
  vignette(ctx, W, H, 0.45)
  // 屏幕字
  const px = S * 0.045
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  const osd = wstr(v, 'osd', 'PLAY ▶')
  if (osd && (r.t > 2 || f % 12 < 8)) vcrText(ctx, osd, S * 0.07, S * 0.08, px, 'left')
  const date = wstr(v, 'date', 'NOV. 14 1998')
  if (date) vcrText(ctx, date, S * 0.07, H - S * 0.08, px * 0.85, 'left')
  const sec = Math.floor(r.t)
  const tc = `SP ${Math.floor(sec / 3600)}:${String(Math.floor(sec / 60) % 60).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`
  vcrText(ctx, tc, W - S * 0.07, H - S * 0.08, px * 0.85, 'right')
  ctx.restore()
}

// ── 11 像素街机 ──────────────────────────────────────────────────────

const ARCADE = ['#0f0f1b', '#565a75', '#c6b7be', '#fafbf6', '#ff004d', '#ffa300', '#ffec27', '#00e436', '#29adff', '#83769c', '#ff77a8', '#7e2553']

function paintArcade(ctx: Ctx, snap: HTMLCanvasElement, W: number, H: number, S: number, r: Rh, v: MotionValues): void {
  const a = r.amount
  const kb = hit(r.beat, 0.2)
  // 像素格：平时 S/120，踩拍时变粗
  const cell = Math.max(2, Math.round((S / 120) * (1 + kb * 1.6 * a)))
  const pw = Math.max(8, Math.round(W / cell))
  const ph = Math.max(8, Math.round(H / cell))
  const px = layer('eb5b-px', pw, ph)
  if (!px) return
  px.g.setTransform(1, 0, 0, 1, 0, 0)
  px.g.imageSmoothingEnabled = true
  px.g.filter = 'saturate(1.5) contrast(1.15)'
  px.g.drawImage(snap, 0, 0, pw, ph)
  px.g.filter = 'none'
  // 调色板量化
  const img = px.g.getImageData(0, 0, pw, ph)
  const d = img.data
  const pal = ARCADE.map((h) => {
    const n = parseInt(h.slice(1), 16)
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
  })
  // 先把这一帧的亮度拉开，暗的夜景也挑得到亮色
  const lv = lumLevels(d)
  const gain = 255 / Math.max(24, lv.hi - lv.lo)
  for (let i = 0; i < d.length; i += 4) {
    d[i] = (d[i] - lv.lo) * gain
    d[i + 1] = (d[i + 1] - lv.lo) * gain
    d[i + 2] = (d[i + 2] - lv.lo) * gain
  }
  for (let i = 0; i < d.length; i += 4) {
    let best = 0
    let bd = Infinity
    for (let p = 0; p < pal.length; p += 1) {
      const dr = d[i] - pal[p][0]
      const dg = d[i + 1] - pal[p][1]
      const db = d[i + 2] - pal[p][2]
      const dd = dr * dr * 0.3 + dg * dg * 0.59 + db * db * 0.11
      if (dd < bd) {
        bd = dd
        best = p
      }
    }
    d[i] = pal[best][0]
    d[i + 1] = pal[best][1]
    d[i + 2] = pal[best][2]
  }
  px.g.putImageData(img, 0, 0)
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.imageSmoothingEnabled = false
  ctx.drawImage(px.c, 0, 0, W, H)
  ctx.imageSmoothingEnabled = true
  // 顶上一行：玩家 + 分数 + 红心
  const bar = S * 0.075
  ctx.fillStyle = 'rgba(15,15,27,0.82)'
  ctx.fillRect(0, 0, W, bar)
  const fpx = bar * 0.5
  fontPx(ctx, 800, fpx, MONO)
  ctx.textBaseline = 'middle'
  ctx.textAlign = 'left'
  ctx.fillStyle = '#ff004d'
  ctx.fillText(wstr(v, 'player', '1UP'), S * 0.04, bar / 2)
  ctx.fillStyle = '#fafbf6'
  const score = r.bi * 120 + Math.floor(r.beat * 30)
  ctx.fillText(String(score).padStart(7, '0'), S * 0.04 + fpx * 2.6, bar / 2)
  ctx.textAlign = 'right'
  ctx.fillStyle = '#ffec27'
  ctx.fillText(`HI ${String(Math.max(score, 99999)).padStart(7, '0')}`, W * 0.62, bar / 2)
  const hearts = 3 - (r.ci % 3)
  for (let i = 0; i < 3; i += 1) {
    const hx = W - S * 0.05 - i * bar * 0.8
    const hy = bar / 2
    const u = bar * 0.09
    ctx.fillStyle = i < hearts ? '#ff004d' : '#565a75'
    // 像素心
    const P = ['.xx.xx.', 'xxxxxxx', 'xxxxxxx', '.xxxxx.', '..xxx..', '...x...']
    P.forEach((row, ry) => {
      for (let rx = 0; rx < row.length; rx += 1) if (row[rx] === 'x') ctx.fillRect(hx + (rx - 3.5) * u, hy + (ry - 3) * u, u, u)
    })
  }
  ctx.restore()
  // 剪切点 READY! 闪屏
  const words = listOfText(wstr(v, 'ready', 'READY!/GO!/COMBO!/BONUS!'))
  const kc = r.ci > 0 ? hit(r.cut, 0.45) : 0
  if (words.length && kc > 0.02 && Math.floor(r.cut * 12) % 2 === 0) {
    ctx.save()
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    const word = words[(r.ci - 1 + words.length) % words.length]
    const wpx = S * 0.13
    fontPx(ctx, 900, wpx, MONO)
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillStyle = '#0f0f1b'
    ctx.fillText(word, W / 2 + wpx * 0.08, H / 2 + wpx * 0.08)
    ctx.fillStyle = '#ffec27'
    ctx.fillText(word, W / 2, H / 2)
    ctx.restore()
  }
}

// ── 12 孔版印刷 ──────────────────────────────────────────────────────

/**
 * 孔版两版：亮度拉开以后，第二色（蓝）印暗部、第一色（粉）印中间调到暗部；
 * 墨量按一张固定的噪点阈值抖开（孔版那种颗粒感），出两张带透明的墨版。
 */
function risoPlates(snap: HTMLCanvasElement, W: number, H: number, ink1: string, ink2: string): [HTMLCanvasElement, HTMLCanvasElement] | null {
  const px = smallPixels(snap, W, H, 960, 'eb5b-riso-src')
  if (!px) return null
  const { sw, sh } = px
  const p1 = layer('eb5b-riso1', sw, sh)
  const p2 = layer('eb5b-riso2', sw, sh)
  if (!p1 || !p2) return null
  const d = px.img.data
  const { lo, hi } = lumLevels(d)
  const span = Math.max(1, hi - lo)
  const a = p1.g.createImageData(sw, sh)
  const b = p2.g.createImageData(sw, sh)
  const [r1, g1, b1] = rgbOf(ink1)
  const [r2, g2, b2] = rgbOf(ink2)
  for (let i = 0, p = 0; i < d.length; i += 4, p += 1) {
    const l = clamp01((d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114 - lo) / span)
    const n = hash(p * 0.6131 + 1.7)
    const c1 = clamp01((0.92 - l) / 0.7)
    const c2 = clamp01((0.55 - l) / 0.5)
    a.data[i] = r1
    a.data[i + 1] = g1
    a.data[i + 2] = b1
    a.data[i + 3] = c1 > n * 0.9 + 0.05 ? 235 : c1 * 60
    b.data[i] = r2
    b.data[i + 1] = g2
    b.data[i + 2] = b2
    b.data[i + 3] = c2 > hash(p * 1.137 + 9.1) * 0.9 + 0.05 ? 235 : c2 * 60
  }
  p1.g.putImageData(a, 0, 0)
  p2.g.putImageData(b, 0, 0)
  return [p1.c, p2.c]
}

function paintRiso(ctx: Ctx, snap: HTMLCanvasElement, W: number, H: number, S: number, r: Rh, v: MotionValues): void {
  const a = r.amount
  const ink1 = wstr(v, 'ink1', '#ff48b0')
  const ink2 = wstr(v, 'ink2', '#0078bf')
  const kb = hit(r.beat, 0.22)
  const slide = easeOut(r.cut / 0.22)
  const ox = (1 - slide) * W * 0.9 * (r.ci % 2 ? -1 : 1)
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  // 纸滑进来时，后面露出的是上一张纸（深一点的同色纸）
  ctx.fillStyle = '#d8d0bf'
  ctx.fillRect(0, 0, W, H)
  ctx.translate(ox, 0)
  ctx.fillStyle = '#f4efe3'
  ctx.fillRect(0, 0, W, H)
  if (Math.abs(ox) > 1) {
    ctx.fillStyle = 'rgba(0,0,0,0.18)'
    ctx.fillRect(ox > 0 ? -S * 0.02 : W, 0, S * 0.02, H)
  }
  // 两版错开（踩拍跳一下）
  const mis = S * (0.006 + kb * 0.02 * a)
  const ang = hash(r.bi * 1.7 + r.seed) * TAU
  const plates = risoPlates(snap, W, H, ink1, ink2)
  ctx.globalCompositeOperation = 'multiply'
  ctx.imageSmoothingEnabled = true
  if (plates) {
    ctx.drawImage(plates[1], Math.cos(ang) * mis, Math.sin(ang) * mis, W, H)
    ctx.drawImage(plates[0], -Math.cos(ang) * mis, -Math.sin(ang) * mis, W, H)
  }
  ctx.globalCompositeOperation = 'source-over'
  ctx.restore()
  grain(ctx, W, H, r.t * 0.25, 0.22, 'multiply')
  // 角上印着期号
  const title = wstr(v, 'title', 'RISO PRINT · NO.05')
  if (title) {
    ctx.save()
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.translate(ox, 0)
    fontPx(ctx, 800, S * 0.03, DISPLAY)
    ctx.textAlign = 'left'
    ctx.textBaseline = 'top'
    ctx.globalCompositeOperation = 'multiply'
    ctx.fillStyle = ink1
    ctx.fillText(title.toUpperCase(), S * 0.05 + mis, S * 0.045)
    ctx.fillStyle = ink2
    ctx.fillText(title.toUpperCase(), S * 0.05, S * 0.045 + mis)
    ctx.globalCompositeOperation = 'source-over'
    ctx.fillStyle = ink1
    fontPx(ctx, 900, S * 0.09, DISPLAY)
    ctx.textAlign = 'right'
    ctx.textBaseline = 'bottom'
    ctx.globalCompositeOperation = 'multiply'
    ctx.fillText(String(r.ci + 1).padStart(2, '0'), W - S * 0.05, H - S * 0.04)
    ctx.restore()
  }
}

// ── 分派 ─────────────────────────────────────────────────────────────

function paintLook(look: string, ctx: Ctx, snap: HTMLCanvasElement, W: number, H: number, S: number, r: Rh, v: MotionValues, key: string): void {
  switch (look) {
    case 'film':
      return paintFilm(ctx, snap, W, H, S, r, v)
    case 'neon':
      return paintNeon(ctx, snap, W, H, S, r, v)
    case 'glitch':
      return paintGlitch(ctx, snap, W, H, S, r, v)
    case 'comic':
      return paintComic(ctx, snap, W, H, S, r, v, key)
    case 'mirror':
      return paintMirror(ctx, snap, W, H, S, r)
    case 'grid':
      return paintGrid(ctx, snap, W, H, S, r)
    case 'swiss':
      return paintSwiss(ctx, snap, W, H, S, r, v)
    case 'impact':
      return paintImpact(ctx, snap, W, H, S, r)
    case 'duotone':
      return paintDuotone(ctx, snap, W, H, S, r, v)
    case 'vhs':
      return paintVhs(ctx, snap, W, H, S, r, v)
    case 'arcade':
      return paintArcade(ctx, snap, W, H, S, r, v)
    case 'riso':
      return paintRiso(ctx, snap, W, H, S, r, v)
    default:
  }
}

function paintAt(look: string, work: HTMLCanvasElement, ctx: Ctx, item: FxItem, v: MotionValues, tools: Pick<Eb3Tools, 'snapshot'>): void {
  const { W, H, S } = frameOf(work)
  const t = timeOf(item)
  const dur = Math.max(0.2, item.duration ?? 10)
  const snap = tools.snapshot(`eb5b-${look}`, work)
  if (!snap) return
  const r = rhythm(v, t, dur)
  ctx.save()
  try {
    paintLook(look, ctx, snap, W, H, S, r, v, item.clipId ?? `eb5b-${look}`)
  } finally {
    ctx.restore()
  }
}

export const EB5BEAT_PAINTERS: Record<string, Eb3Painter> = Object.fromEntries(
  BEAT_LOOKS.map((l) => [eb5BeatId(l.id), ((work, ctx, _box, item, v, tools) => paintAt(l.id, work, ctx, item, v, tools)) as Eb3Painter])
)

// ── 面板缩略图：一张合成的街景（天空、太阳、楼、人影）跑一遍真画法 ──────────

function fakeScene(W: number, H: number): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null
  const c = document.createElement('canvas')
  c.width = W
  c.height = H
  const g = c.getContext('2d')
  if (!g) return null
  const sky = g.createLinearGradient(0, 0, 0, H)
  sky.addColorStop(0, '#ff9a5a')
  sky.addColorStop(0.55, '#ffcf8a')
  sky.addColorStop(1, '#2e3a5c')
  g.fillStyle = sky
  g.fillRect(0, 0, W, H)
  g.fillStyle = '#fff2c4'
  g.beginPath()
  g.arc(W * 0.7, H * 0.38, Math.min(W, H) * 0.14, 0, TAU)
  g.fill()
  g.fillStyle = '#26304a'
  for (let i = 0; i < 9; i += 1) {
    const bw = W * (0.07 + hash(i) * 0.06)
    const bh = H * (0.25 + hash(i * 3) * 0.35)
    g.fillRect((i / 9) * W, H - bh, bw, bh)
  }
  g.fillStyle = '#111827'
  g.beginPath()
  g.arc(W * 0.35, H * 0.5, Math.min(W, H) * 0.08, 0, TAU)
  g.fill()
  g.fillRect(W * 0.29, H * 0.58, W * 0.12, H * 0.42)
  return c
}

export function paintEb5BeatThumb(ctx: Ctx, id: string, width: number, height: number): boolean {
  if (!EB5BEAT_IDS.has(id)) return false
  const look = id.slice('fx-eb5-beat-'.length)
  const W = Math.max(16, Math.round(width))
  const H = Math.max(16, Math.round(height))
  const scene = fakeScene(W, H)
  const work = layer('eb5b-thumb', W, H)
  if (!scene || !work) return false
  work.g.setTransform(1, 0, 0, 1, 0, 0)
  work.g.drawImage(scene, 0, 0)
  const def = BEAT_LOOKS.find((l) => l.id === look)
  const v: MotionValues = {}
  for (const p of [...COMMON(), ...(def?.extra ?? [])]) v[p.key] = p.default as string | number | boolean
  // 停在第二个镜头刚切进来一点点、第 3 拍
  const snapTool = {
    snapshot: (_slot: string, w: HTMLCanvasElement): HTMLCanvasElement | null => {
      const copy = document.createElement('canvas')
      copy.width = w.width
      copy.height = w.height
      copy.getContext('2d')?.drawImage(w, 0, 0)
      return copy
    }
  }
  paintAt(look, work.c, work.g, { id, time: 1.12, duration: 4, params: { ...v, cuts: '0,1,2,3', beats: '0,0.5,1,1.5,2,2.5,3,3.5', bars: '0,2' } }, { ...v, cuts: '0,1,2,3', beats: '0,0.5,1,1.5,2,2.5,3,3.5', bars: '0,2' }, snapTool)
  ctx.save()
  ctx.drawImage(work.c, 0, 0, width, height)
  ctx.restore()
  return true
}
