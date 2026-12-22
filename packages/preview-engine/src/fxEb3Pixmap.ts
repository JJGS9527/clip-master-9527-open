/**
 * 视频效果「多层版式」第四十九种剪辑风格「像素地图桌面」（fx-eb3-pixmap）。
 *
 * 照一张展览海报（淡蓝网格纸 + 四周积木一样的倒角像素方块 + 叠着纸的复古窗口卡 + 红色地图钉 + 一颗颗键帽拼出来的标题 +
 * 鼠标箭头 + 圆角对话气泡 + 右边 / 下边的窗口滚动条）提炼，但不照搬版面，按视觉设计的思路重新组织：
 *
 * 整个画面是一块「桌面 / 展览地图」——
 * - 主画面、素材 / MG 都装在复古窗口卡里：黑色标题栏伸出卡片左沿，卡片后面错开叠两层淡紫白的纸；窗口一出现，红色地图钉从上面落下来钉住它；
 * - 标题是一颗颗键帽（白面、黑边、硬投影），一行比一行往右错开成台阶；讲到关键词，键帽一颗颗按下去、翻成新字，停一会儿再翻回标题；
 * - 字幕在一个圆角对话气泡里，一个字一个字打出来，后面一个闪的光标；气泡尾巴旁边一颗蓝色定位点一圈圈地闪；
 * - 一只鼠标箭头在桌面上走：素材出来时它先过去「点开」（按下 → 波纹），讲到关键词时它去敲键帽；
 * - 四周边缘堆着倒角的像素方块，开场一块块落下来，后面偶尔有几块闪一下 / 换位置（像积木在动）；方块只长在空地上，不压任何元素；
 * - 右边一条竖滚动条（上面竖排一行小字，滚动块跟着播放进度往下走），下边一条横滚动条（< 一行小字 >）；左上角一条黑到白的竖渐变。
 *
 * 版面：键帽标题、主画面窗口、素材窗口、字幕气泡各占一块，互不重叠；素材出来 / 收走时分几步挪位（气泡先让开 → 主画面原地缩小 →
 * 主画面挪到空出来的那一格 → 素材窗口从钉子那里展开），每一步都不穿过别的元素。
 *
 * 眉头注释不 import 引擎（技能索引自检会把引擎换成桩），元件表照本文件写，改元件时一起改。
 */

import { withCards } from './fxEb3Cards'
import { trySubFx } from './fxEb3Subs'
import { boolParam, numParam as wnum, strParam as wstr, type MotionValues } from './motionParams'
import { effectFont } from './effectFonts'
import { easeBack, easeInOut, easeOut, type Eb3EffectDef, type Eb3Painter } from './fxEb3'
import { B, C, I, R, T, clamp, clamp01, faceRect, frameOf, hash, pictOf, sec, timeOf, type Box, type Ctx, type FxItem } from './fxWgKit'

const SLOTS = 6
const slotKey = (k: number): string => (k ? `img${k + 1}` : 'img')

export const EB3PIX_EFFECT_ASSETS: Eb3EffectDef[] = [
  {
    id: 'fx-eb3-pixmap',
    name: '像素地图桌面（整片：淡蓝网格桌面，主画面 / 素材装在叠纸的复古窗口卡里、红色地图钉钉住，键帽标题讲到关键词时按下翻字，字幕在对话气泡里打出来，鼠标箭头点开每样东西，四周积木像素方块；各占一块不重叠。加在口播片段上）',
    category: 'eb3',
    durationFrames: 300,
    params: [
      T('title', '键帽标题（| 分行，一个字一颗键；× 是一颗打叉的键）', '选色|小课×|开课啦!'),
      T('tagline', '键帽下面一行等宽小字', 'A tiny lesson about lipstick!'),
      T('words', '关键词（「秒 文字」用 | 分隔，键帽翻成这几个字，/ 分行，停 hold 秒翻回标题；字前面加 % = 大数字卡（数字/说明）、> = 清单卡（a/b/c）、" = 金句卡、= = 对比卡（左/右））', ''),
      T('bar', '主画面窗口标题栏上的字', '4.30 ——— 5.5'),
      T('bars', '素材窗口标题栏上的字（| 分隔，按素材出现先后；空 = Nº 01、Nº 02…）', ''),
      T('info', '右边竖滚动条上的竖排小字', '2026 第 49 期 · 选色小课 · 每周二晚 8 点'),
      T('foot', '下边横滚动条上的小字', '2026 Lipstick Lab        49th Little Talk Show'),
      C('bg', '桌面底色', '#c6d8f2'),
      C('ink', '墨色（边框、字、标题栏）', '#121214'),
      C('pin', '地图钉颜色', '#e0242b'),
      C('dot', '定位点颜色', '#2a9df4'),
      R('grid', '网格大小（× 短边）', 'look', 0.015, 0.06, 0.001, 0.032),
      R('tiles', '四周像素方块多少', 'look', 0, 1, 0.01, 0.6),
      R('subSize', '字幕字号（× 短边）', 'look', 0.025, 0.07, 0.001, 0.046),
      B('subs', '字幕放进对话气泡（收时间线上的字幕）', 'look', true),
      B('cursor', '鼠标箭头', 'look', true),
      ...Array.from({ length: SLOTS }, (_, i) => I(slotKey(i), `素材 ${i + 1}（进素材窗口，按素材起点）`)),
      sec(R('hold', '一张素材 / 一个关键词最多停多久', 'anim', 0.8, 12, 0.01, 3)),
      sec(R('morph', '素材进出时挪位用时', 'anim', 0.4, 2.5, 0.01, 1.1)),
      sec(R('inSec', '开场：方块落下、窗口展开、钉子落下', 'anim', 0, 3, 0.01, 1.2))
    ]
  }
]

export const EB3PIX_IDS: ReadonlySet<string> = new Set(EB3PIX_EFFECT_ASSETS.map((item) => item.id))

type Tools = { values: (i: FxItem) => MotionValues; snapshot: (s: string, w: HTMLCanvasElement) => HTMLCanvasElement | null; image: (p: string) => CanvasImageSource | null }
type Pt = { x: number; y: number }

// ── 版面（内容区 [0,1]² 里的框；竖屏 / 横屏各一套） ────────────────────────

type State = { keys: Box; main: Box; mat: Box; bub: Box }
const bx = (x: number, y: number, w: number, h: number): Box => ({ x, y, w, h })
const dot = (b: Box): Box => ({ x: b.x + b.w / 2, y: b.y + b.h * 0.05, w: 0, h: 0 })

/**
 * 素材进出的五个关键状态（k = 0 / 0.25 / 0.5 / 0.7 / 1）：
 * 0 平时 → 0.25 气泡让到右边 → 0.5 主画面原地缩小到空出来那一列 → 0.7 主画面挪进空格 → 1 素材窗口从钉子那里展开到大格。
 */
function statesOf(land: boolean): State[] {
  if (!land) {
    const keys = bx(0.04, 0.03, 0.92, 0.24)
    const big = bx(0.05, 0.31, 0.9, 0.38)
    const bubN = bx(0.1, 0.75, 0.84, 0.15)
    const bubM = bx(0.47, 0.74, 0.51, 0.18)
    const mainMid = bx(0.04, 0.42, 0.38, 0.17)
    const mainSmall = bx(0.03, 0.73, 0.4, 0.2)
    const matHide = dot(big)
    return [
      { keys, main: big, mat: matHide, bub: bubN },
      { keys, main: big, mat: matHide, bub: bubM },
      { keys, main: mainMid, mat: matHide, bub: bubM },
      { keys, main: mainSmall, mat: matHide, bub: bubM },
      { keys, main: mainSmall, mat: big, bub: bubM }
    ]
  }
  const keys = bx(0.02, 0.04, 0.45, 0.38)
  const bub = bx(0.03, 0.7, 0.43, 0.22)
  const big = bx(0.52, 0.05, 0.46, 0.84)
  const mainMid = bx(0.56, 0.45, 0.26, 0.21)
  const mainSmall = bx(0.06, 0.45, 0.26, 0.21)
  const matHide = dot(big)
  return [
    { keys, main: big, mat: matHide, bub },
    { keys, main: big, mat: matHide, bub },
    { keys, main: mainMid, mat: matHide, bub },
    { keys, main: mainSmall, mat: matHide, bub },
    { keys, main: mainSmall, mat: big, bub }
  ]
}
const STOPS = [0, 0.25, 0.5, 0.7, 1]
const lerp = (a: number, b: number, k: number): number => a + (b - a) * k
const lerpBox = (a: Box, b: Box, k: number): Box => ({ x: lerp(a.x, b.x, k), y: lerp(a.y, b.y, k), w: lerp(a.w, b.w, k), h: lerp(a.h, b.h, k) })
function stateAt(ss: State[], k: number): State {
  let i = 0
  while (i < STOPS.length - 2 && k > STOPS[i + 1]) i += 1
  const f = easeInOut(clamp01((k - STOPS[i]) / (STOPS[i + 1] - STOPS[i])))
  const a = ss[i]
  const b = ss[i + 1]
  return { keys: lerpBox(a.keys, b.keys, f), main: lerpBox(a.main, b.main, f), mat: lerpBox(a.mat, b.mat, f), bub: lerpBox(a.bub, b.bub, f) }
}

// ── 时间表 ────────────────────────────────────────────────────────────

type Mat = { t: number; end: number; k: number; n: number }
function matsOf(v: MotionValues, dur: number, hold: number, morph: number): Mat[] {
  const at = wstr(v, '__materialAt', '').split(',').map((s) => (s.trim() ? parseFloat(s) : Number.NaN))
  const list = at
    .map((t, k) => ({ t, k }))
    .filter((m) => Number.isFinite(m.t) && wstr(v, slotKey(m.k), '').trim())
    .sort((a, b) => a.t - b.t)
  return list.map((m, i) => {
    const next = list[i + 1]
    // 下一张来得早：直接换（不收回去），否则停 hold 秒收回
    const end = Math.min(m.t + hold, next ? next.t : Infinity, dur - morph * 0.5)
    return { t: Math.max(0, m.t - morph * 0.7), end, k: m.k, n: i }
  })
}
function timed(raw: string): Array<{ t: number; text: string }> {
  const out: Array<{ t: number; text: string }> = []
  for (const part of raw.split('|')) {
    const m = part.trim().match(/^(\d+(?:\.\d+)?)\s+(.+)$/)
    if (m) out.push({ t: parseFloat(m[1]), text: m[2].trim() })
  }
  return out.sort((a, b) => a.t - b.t)
}

// ── 画法小件 ──────────────────────────────────────────────────────────

const hasCjk = (s: string): boolean => /[\u3400-\u9fff\uac00-\ud7af\uff00-\uffef]/.test(s)
const fontOf = (s: string, px: number): string => effectFont(hasCjk(s) ? 'heavy' : 'poppins', px)
const mono = (px: number, weight = 700): string => `${weight} ${Math.max(1, Math.round(px))}px "JetBrains Mono", "Consolas", "Courier New", "Microsoft YaHei", monospace`
const small = (px: number, weight = 500): string => `${weight} ${Math.max(1, Math.round(px))}px "Helvetica Neue", "Segoe UI", Arial, "Microsoft YaHei", sans-serif`

function rr(x: number, y: number, w: number, h: number, r: number): Path2D {
  const p = new Path2D()
  const q = Math.max(0, Math.min(r, w / 2, h / 2))
  p.moveTo(x + q, y)
  p.arcTo(x + w, y, x + w, y + h, q)
  p.arcTo(x + w, y + h, x, y + h, q)
  p.arcTo(x, y + h, x, y, q)
  p.arcTo(x, y, x + w, y, q)
  p.closePath()
  return p
}

/** 倒角像素方块：浅面、左上亮边、右下暗边 */
function tile(ctx: Ctx, x: number, y: number, s: number, dark = 0): void {
  const e = Math.max(1, s * 0.16)
  ctx.fillStyle = dark > 0.5 ? '#1c1d22' : '#eef1fb'
  ctx.fillRect(x, y, s, s)
  ctx.fillStyle = dark > 0.5 ? '#3a3c45' : '#ffffff'
  ctx.fillRect(x, y, s, e)
  ctx.fillRect(x, y, e, s)
  ctx.fillStyle = dark > 0.5 ? '#000' : '#9aa6c8'
  ctx.fillRect(x, y + s - e, s, e)
  ctx.fillRect(x + s - e, y, e, s)
  ctx.strokeStyle = 'rgba(70,84,120,0.55)'
  ctx.lineWidth = Math.max(1, s * 0.04)
  ctx.strokeRect(x + 0.5, y + 0.5, s - 1, s - 1)
}

/** 红色地图钉：尖在 tip；k 0..1 落下（从上面掉下来、弹一下） */
function pinAt(ctx: Ctx, tip: Pt, size: number, k: number, color: string): void {
  if (k <= 0) return
  const drop = (1 - clamp(easeBack(k, 2.2), 0, 1.2)) * size * 3
  const y = tip.y - drop
  // 落地阴影
  ctx.save()
  ctx.globalAlpha *= clamp01(k * 2) * 0.35
  ctx.fillStyle = '#000'
  ctx.beginPath()
  ctx.ellipse(tip.x + size * 0.15, tip.y + size * 0.04, size * 0.32 * (0.6 + 0.4 * k), size * 0.09, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()
  ctx.save()
  ctx.globalAlpha *= clamp01(k * 3)
  const r = size * 0.38
  const cy = y - size * 0.72
  ctx.beginPath()
  ctx.moveTo(tip.x, y)
  ctx.bezierCurveTo(tip.x - r * 0.25, y - size * 0.25, tip.x - r, cy + r * 0.55, tip.x - r, cy)
  ctx.arc(tip.x, cy, r, Math.PI, 0)
  ctx.bezierCurveTo(tip.x + r, cy + r * 0.55, tip.x + r * 0.25, y - size * 0.25, tip.x, y)
  ctx.closePath()
  const g = ctx.createRadialGradient(tip.x - r * 0.35, cy - r * 0.4, r * 0.1, tip.x, cy, r * 1.4)
  g.addColorStop(0, '#ff7b7b')
  g.addColorStop(0.45, color)
  g.addColorStop(1, '#8a0d12')
  ctx.fillStyle = g
  ctx.fill()
  ctx.restore()
}

/** 正常朝向的鼠标箭头：白芯黑边，尖在 tip */
function cursorIcon(ctx: Ctx, tip: Pt, size: number, press: number, ink: string): void {
  const s = (size * (1 - press * 0.14)) / 20
  const pts: Array<[number, number]> = [
    [0, 0],
    [0, 17],
    [4.4, 12.9],
    [7.3, 19.6],
    [10.2, 18.4],
    [7.4, 11.8],
    [13, 11.8]
  ]
  ctx.save()
  ctx.translate(tip.x, tip.y)
  ctx.beginPath()
  pts.forEach(([u, w], i) => (i ? ctx.lineTo(u * s, w * s) : ctx.moveTo(u * s, w * s)))
  ctx.closePath()
  ctx.fillStyle = '#ffffff'
  ctx.fill()
  ctx.lineJoin = 'miter'
  ctx.lineWidth = Math.max(1.5, s * 1.6)
  ctx.strokeStyle = ink
  ctx.stroke()
  ctx.restore()
}

// ── fx-eb3-pixmap ────────────────────────────────────────────────────

function paintPixmap(work: HTMLCanvasElement, ctx: Ctx, box: Box, item: FxItem, v: MotionValues, tools: Tools): void {
  const { W, H, S, land } = frameOf(work)
  const t = timeOf(item)
  const dur = Math.max(0.5, item.duration ?? 5)
  const snap = tools.snapshot('eb3-pixmap', work)
  if (!snap) return
  const face = faceRect(item, box, null)
  const ink = wstr(v, 'ink', '#121214')
  const pinC = wstr(v, 'pin', '#e0242b')
  const hold = clamp(wnum(v, 'hold', 3), 0.5, 30)
  const morph = clamp(wnum(v, 'morph', 1.1), 0.2, 4)
  const inSec = clamp(wnum(v, 'inSec', 1.2), 0, 5)
  const g = clamp(wnum(v, 'grid', 0.032), 0.01, 0.08) * S
  const lw = Math.max(1.5, S * 0.003)

  // ── 窗口外框：右边竖滚动条、下边横滚动条，内容区在它们里面 ──
  const sb = Math.max(14, S * 0.044)
  const M = S * 0.045
  const area: Box = { x: M + S * 0.02, y: M, w: W - sb - M * 2 - S * 0.02, h: H - sb - M * 2 }
  const place = (q: Box): Box => ({ x: area.x + q.x * area.w, y: area.y + q.y * area.h, w: q.w * area.w, h: q.h * area.h })

  // ── 素材进出：k 0 → 1（见 statesOf） ──
  const mats = matsOf(v, dur, hold, morph)
  let k = 0
  let curMat: Mat | null = null
  for (const m of mats) {
    if (t < m.t) break
    const kin = clamp01((t - m.t) / morph)
    const kout = clamp01((t - m.end) / morph)
    // 下一张紧接着来：不收回（k 停在 1），只换窗口里的素材
    const next = mats[m.n + 1]
    const cont = next && next.t <= m.end + 0.01
    const km = cont ? kin : Math.min(kin, 1 - kout)
    if (t < m.end + morph) {
      k = Math.max(k, km)
      curMat = m
    }
  }
  // 弹信息卡：和出素材一样走前半段（气泡让开、主画面缩到空格，k 到 0.7 为止，不展开素材窗口），
  // 卡片放进主画面让出来的大格；正在出素材（大格被素材窗口占着）就放进键帽标题那一块
  const cardK = clamp01(wnum(v, '__cardK', 0))
  const matOn = k > 0.7
  if (cardK > 0) k = Math.max(k, 0.7 * cardK)
  const ss = statesOf(land)
  const st = stateAt(ss, k)
  if (cardK > 0) {
    const s0 = ss[ss.length - 1]
    const c = place(matOn ? s0.keys : s0.mat)
    v.__cardSlot = `${c.x},${c.y},${c.w},${c.h}`
  }
  const keysB = place(st.keys)
  const mainB = place(st.main)
  const matB = place(st.mat)
  const bubB = place(st.bub)

  // 关键词：键帽翻字
  const words = timed(wstr(v, 'words', ''))
  let word: { t: number; text: string } | null = null
  for (const w of words) if (w.t <= t && t < w.t + hold + 0.6) word = w

  // 开场进度
  const intro = (d: number, len = 0.5): number => (inSec > 0 ? clamp01((t - d * inSec) / (len * Math.max(0.4, inSec))) : 1)

  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalAlpha = 1

  // ① 桌面：淡蓝底 + 细网格
  ctx.fillStyle = wstr(v, 'bg', '#c6d8f2')
  ctx.fillRect(0, 0, W, H)
  ctx.strokeStyle = 'rgba(70,100,165,0.16)'
  ctx.lineWidth = 1
  ctx.beginPath()
  for (let x = 0; x <= W; x += g) {
    ctx.moveTo(Math.round(x) + 0.5, 0)
    ctx.lineTo(Math.round(x) + 0.5, H)
  }
  for (let y = 0; y <= H; y += g) {
    ctx.moveTo(0, Math.round(y) + 0.5)
    ctx.lineTo(W, Math.round(y) + 0.5)
  }
  ctx.stroke()

  // ② 四周的积木方块：只长在空地上（不压任何元素、不压滚动条），开场从下往上一块块落下来
  {
    const amount = clamp01(wnum(v, 'tiles', 0.6))
    const cols = Math.floor((W - sb) / g)
    const rows = Math.floor((H - sb) / g)
    const pad = g * 0.6
    const blocks = [keysB, mainB, bubB, matB.w > 2 ? matB : null].filter((b): b is Box => !!b)
    const hitB = (x: number, y: number): boolean => blocks.some((b) => x + g > b.x - pad && x < b.x + b.w + pad * 2 && y + g > b.y - pad && y < b.y + b.h + pad * 2)
    const s = g * 0.94
    const beat = Math.floor(t / 1.4)
    for (let r = 0; r < rows; r += 1) {
      for (let c = 0; c < cols; c += 1) {
        const d = Math.min(c, r, cols - 1 - c, rows - 1 - r)
        if (d > 3) {
          // 中间零星几块
          if (hash(c * 3.1 + r * 7.7 + 0.3) > 0.012 * amount) continue
        } else {
          const vv = hash(Math.floor(c / 2) * 1.7 + Math.floor(r / 2) * 9.3) * 0.62 + hash(c * 5.3 + r * 2.1) * 0.38
          const th = [0.78, 0.48, 0.22, 0.08][d] * (0.4 + amount * 0.9)
          if (vv > th) continue
        }
        const x = c * g + (g - s) / 2
        const y = r * g + (g - s) / 2
        if (hitB(x, y)) continue
        // 偶尔几块空掉 / 冒出来（积木在动）
        if (hash(c * 1.9 + r * 4.4 + beat * 0.77) < 0.035) continue
        const drop = intro((1 - r / rows) * 0.45 + hash(c + r * 0.1) * 0.1, 0.35)
        if (drop <= 0) continue
        const yy = y - (1 - easeOut(drop)) * g * 3
        ctx.save()
        ctx.globalAlpha = clamp01(drop * 2)
        tile(ctx, x, yy, s, 0)
        ctx.restore()
      }
    }
  }

  // ③ 外框装饰：左上角黑块 + 黑到白的竖渐变 + 「+」
  {
    const a = intro(0, 0.4)
    ctx.save()
    ctx.globalAlpha = a
    const x = M * 0.35
    const w = Math.max(6, S * 0.018)
    ctx.fillStyle = ink
    ctx.fillRect(x, M * 0.35, w * 1.6, w * 1.6)
    const gy = M * 0.35 + w * 2.6
    const gh = H * 0.13
    const gr = ctx.createLinearGradient(0, gy, 0, gy + gh)
    gr.addColorStop(0, '#111')
    gr.addColorStop(1, 'rgba(255,255,255,0.9)')
    ctx.fillStyle = gr
    ctx.fillRect(x + w * 0.3, gy, w, gh)
    ctx.font = small(w * 1.4, 700)
    ctx.fillStyle = ink
    ctx.textAlign = 'center'
    ctx.textBaseline = 'bottom'
    ctx.fillText('+', x + w * 0.8, gy - w * 0.1)
    ctx.restore()
  }

  // ④ 键帽标题 / 关键词
  const keyHits: Pt[] = []
  {
    const kb = keysB
    const titleRows = wstr(v, 'title', '选色|小课×|开课啦!').split('|').map((s) => Array.from(s.trim())).filter((r) => r.length)
    const wordRows = word
      ? word.text.split('/').flatMap((s) => {
        const ch = Array.from(s.trim())
        const out: string[][] = []
        for (let i = 0; i < ch.length; i += 5) out.push(ch.slice(i, i + 5))
        return out
      })
      : null
    // 翻字：0 → 0.45 旧的按下收掉、0.45 → 1 新的弹起；回到标题同理
    let rows = titleRows
    let flip = 1
    if (word && wordRows) {
      const tin = t - word.t
      const tout = t - (word.t + hold)
      if (tout > 0) {
        rows = tout < 0.3 ? wordRows : titleRows
        flip = tout < 0.3 ? 1 - tout / 0.3 : clamp01((tout - 0.3) / 0.3)
      } else {
        rows = tin < 0.25 ? titleRows : wordRows
        flip = tin < 0.25 ? 1 - tin / 0.25 : clamp01((tin - 0.25) / 0.35)
      }
    }
    // 卡片占了键帽那块（正在出素材时）：键一颗颗按下去让位，卡片收走再弹回来
    if (matOn && cardK > 0) flip *= 1 - cardK
    const tag = wstr(v, 'tagline', 'A tiny lesson about lipstick!')
    // 键的大小：按行数 / 最长行 + 台阶错开 放进框里
    const step = 1.5
    const n = rows.length
    const maxC = Math.max(...rows.map((r, i) => r.length + i * step), 1)
    const tagH = tag ? kb.h * 0.12 : 0
    const ks = Math.min(kb.w / (maxC * 1.08 + 0.2), (kb.h - tagH) / (n * 1.16 + 0.1))
    const gap = ks * 0.08
    const totalW = maxC * (ks + gap)
    const x0 = kb.x + (kb.w - totalW) / 2
    const y0 = kb.y + (kb.h - tagH - n * (ks * 1.16)) / 2
    const shadow = ks * 0.11
    let idx = 0
    rows.forEach((row, ri) => {
      row.forEach((ch, ci) => {
        const x = x0 + (ri * step + ci) * (ks + gap)
        const y = y0 + ri * ks * 1.16
        const i0 = idx++
        // 开场：键一颗颗弹出来；翻字时按下去再弹起
        const ik = clamp(easeBack(intro(0.25 + i0 * 0.03, 0.35), 1.8), 0, 1.15)
        const fk = clamp(easeBack(clamp01(flip * 1.3 - (i0 % 7) * 0.04), 1.8), 0, 1.12)
        const sc = ik * fk
        if (sc <= 0.01) return
        const press = word && Math.abs(t - word.t - 0.25 - i0 * 0.05) < 0.08 ? 1 : 0
        const cx = x + ks / 2
        const cy = y + ks / 2
        keyHits.push({ x: cx, y: cy })
        ctx.save()
        ctx.translate(cx, cy)
        ctx.scale(sc, sc)
        const off = press ? shadow * 0.8 : 0
        // 硬投影
        ctx.fillStyle = ink
        ctx.fillRect(-ks / 2 + shadow, -ks / 2 + shadow, ks, ks)
        ctx.fillStyle = '#ffffff'
        ctx.fillRect(-ks / 2 + off, -ks / 2 + off, ks, ks)
        ctx.lineWidth = Math.max(1.5, ks * 0.045)
        ctx.strokeStyle = ink
        ctx.strokeRect(-ks / 2 + off, -ks / 2 + off, ks, ks)
        if (ch === '×' || ch === 'x' || ch === 'X') {
          ctx.lineWidth = Math.max(1.2, ks * 0.035)
          ctx.beginPath()
          ctx.moveTo(-ks / 2 + off, -ks / 2 + off)
          ctx.lineTo(ks / 2 + off, ks / 2 + off)
          ctx.moveTo(ks / 2 + off, -ks / 2 + off)
          ctx.lineTo(-ks / 2 + off, ks / 2 + off)
          ctx.stroke()
        } else {
          ctx.font = fontOf(ch, ks * 0.56)
          ctx.fillStyle = ink
          ctx.textAlign = 'center'
          ctx.textBaseline = 'middle'
          ctx.fillText(ch, off, off + ks * 0.03)
        }
        ctx.restore()
      })
    })
    if (tag) {
      const a = intro(0.6, 0.4)
      ctx.save()
      ctx.globalAlpha = a
      let fs = tagH * 0.62
      ctx.font = mono(fs)
      const tw = ctx.measureText(tag).width
      if (tw > kb.w * 0.96) fs *= (kb.w * 0.96) / tw
      ctx.font = mono(fs)
      ctx.fillStyle = ink
      ctx.textAlign = 'left'
      ctx.textBaseline = 'middle'
      const lastX = x0 + (n - 1) * step * (ks + gap)
      // 打字出来
      const shown = Math.floor(Array.from(tag).length * clamp01(a * 1.2))
      ctx.fillText(Array.from(tag).slice(0, shown).join(''), Math.min(lastX, kb.x + kb.w - ctx.measureText(tag).width), y0 + n * ks * 1.16 + tagH * 0.55)
      ctx.restore()
    }
  }

  // ⑤ 窗口卡：后面错开叠两层纸，黑色标题栏伸出左沿，右上角一颗小方块；内容在白框里
  const windowCard = (b: Box, title: string, appear: number, paint: (inner: Box) => void): void => {
    if (b.w < 6 || b.h < 6 || appear <= 0) return
    const bh = clamp(b.h * 0.1, S * 0.03, S * 0.052)
    const d = Math.max(4, S * 0.012)
    ctx.save()
    ctx.globalAlpha *= clamp01(appear * 2)
    // 展开：先是一条标题栏，再往下拉出卡片
    const open = easeOut(clamp01(appear * 1.25))
    const h = bh + (b.h - bh) * open
    const sheet = (x: number, y: number): void => {
      ctx.fillStyle = '#e7e5f4'
      ctx.fillRect(x, y, b.w - d * 2, h - bh)
      ctx.lineWidth = lw
      ctx.strokeStyle = ink
      ctx.strokeRect(x, y, b.w - d * 2, h - bh)
    }
    if (open > 0.3) {
      sheet(b.x + d * 2, b.y + bh + d * 2)
      sheet(b.x + d, b.y + bh + d)
    }
    // 正面
    const fw = b.w - d * 2
    ctx.fillStyle = '#f4f3fb'
    ctx.fillRect(b.x, b.y + bh, fw, h - bh)
    ctx.lineWidth = lw
    ctx.strokeStyle = ink
    ctx.strokeRect(b.x, b.y + bh, fw, h - bh)
    // 标题栏：伸出左沿
    const ext = bh * 0.9
    ctx.fillStyle = ink
    ctx.fillRect(b.x - ext, b.y, fw + ext, bh)
    ctx.fillStyle = '#ffffff'
    ctx.font = small(bh * 0.46, 700)
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(title, b.x + fw * 0.5, b.y + bh / 2, fw * 0.75)
    const q = bh * 0.32
    ctx.strokeStyle = '#ffffff'
    ctx.lineWidth = Math.max(1, bh * 0.06)
    ctx.strokeRect(b.x + fw - bh * 0.75, b.y + (bh - q) / 2, q, q)
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(b.x + fw - bh * 0.75 + q * 0.3, b.y + (bh - q) / 2 + q * 0.3, q * 0.4, q * 0.4)
    // 内容
    const pad = Math.max(3, bh * 0.22)
    const inner: Box = { x: b.x + pad, y: b.y + bh + pad, w: fw - pad * 2, h: h - bh - pad * 2 }
    if (inner.h > 4) {
      ctx.save()
      ctx.beginPath()
      ctx.rect(inner.x, inner.y, inner.w, inner.h)
      ctx.clip()
      paint({ ...inner, h: b.h - bh - pad * 2 })
      ctx.restore()
      ctx.lineWidth = Math.max(1, lw * 0.6)
      ctx.strokeStyle = ink
      ctx.strokeRect(inner.x, inner.y, inner.w, inner.h)
    }
    ctx.restore()
  }
  const drawMain = (r: Box): void => {
    const cover = Math.max(r.w / box.w, r.h / box.h)
    const s = Math.max(cover, (r.h * 0.4) / Math.max(1, face.h))
    const hw = r.w / s / 2
    const hh = r.h / s / 2
    const cx = clamp(face.x + face.w / 2, box.x + hw, box.x + box.w - hw)
    const cy = clamp(face.y + face.h * 0.8, box.y + hh, box.y + box.h - hh)
    ctx.drawImage(snap, r.x + r.w / 2 - cx * s, r.y + r.h / 2 - cy * s, W * s, H * s)
  }
  const pinSize = S * 0.055
  const mainAppear = intro(0.35, 0.6)
  windowCard(mainB, wstr(v, 'bar', '4.30 ——— 5.5'), mainAppear, drawMain)
  pinAt(ctx, { x: mainB.x + mainB.w * 0.18, y: mainB.y - pinSize * 0.05 }, pinSize, intro(0.55, 0.5), pinC)

  // 素材窗口：钉子先落下，窗口从钉子那里展开（k 0.7 → 1）
  let matPin: Pt | null = null
  let matClick = -99
  if (curMat) {
    const ka = clamp01((k - 0.7) / 0.3)
    const bars = wstr(v, 'bars', '').split('|').map((s) => s.trim())
    const title = bars[curMat.n] || `Nº ${String(curMat.n + 1).padStart(2, '0')}`
    const p = pictOf(tools.image(wstr(v, slotKey(curMat.k), '')) ?? null)
    windowCard(matB, title, ka, (r) => {
      ctx.fillStyle = '#d8d6e4'
      ctx.fillRect(r.x, r.y, r.w, r.h)
      if (p) {
        const s = Math.max(r.w / p.iw, r.h / p.ih)
        ctx.drawImage(p.img, r.x + (r.w - p.iw * s) / 2, r.y + (r.h - p.ih * s) / 2, p.iw * s, p.ih * s)
      }
    })
    const big = place(ss[4].mat)
    matPin = { x: big.x + big.w * 0.8, y: big.y - pinSize * 0.05 }
    // 钉子在主画面挪开的时候就落下（k 0.45 起），窗口展开时已经钉好
    pinAt(ctx, matPin, pinSize, clamp01((k - 0.45) / 0.3), pinC)
    matClick = curMat.t + morph * 0.7
  }

  // ⑥ 字幕气泡：圆角、黑边、尾巴朝右下；字一个个打出来 + 闪的光标；尾巴旁边一颗蓝色定位点
  const sub = boolParam(v, 'subs', true) ? wstr(v, '__sub', '').replace(/\*\*/g, '').trim() : ''
  {
    const b = bubB
    const a = intro(0.5, 0.5)
    if (a > 0 && b.w > 10) {
      const rad = Math.min(b.h * 0.42, S * 0.07)
      const tailW = Math.min(b.w * 0.08, S * 0.05)
      const body = rr(b.x, b.y, b.w, b.h * 0.86, rad)
      ctx.save()
      ctx.globalAlpha = a
      ctx.translate(b.x + b.w / 2, b.y + b.h / 2)
      const sc = clamp(easeBack(a, 1.6), 0, 1.1)
      ctx.scale(sc, sc)
      ctx.translate(-(b.x + b.w / 2), -(b.y + b.h / 2))
      ctx.fillStyle = 'rgba(0,0,0,0.9)'
      ctx.save()
      ctx.translate(lw * 1.5, lw * 1.5)
      ctx.fill(body)
      ctx.restore()
      ctx.fillStyle = '#ffffff'
      ctx.fill(body)
      // 尾巴
      const tx = b.x + b.w * 0.78
      const ty = b.y + b.h * 0.86
      ctx.beginPath()
      ctx.moveTo(tx - tailW, ty - lw)
      ctx.lineTo(tx + tailW * 0.2, b.y + b.h)
      ctx.lineTo(tx, ty - lw)
      ctx.closePath()
      ctx.fill()
      ctx.lineWidth = lw * 1.3
      ctx.strokeStyle = ink
      ctx.lineJoin = 'round'
      ctx.stroke(body)
      ctx.beginPath()
      ctx.moveTo(tx - tailW, ty)
      ctx.lineTo(tx + tailW * 0.2, b.y + b.h)
      ctx.lineTo(tx, ty)
      ctx.stroke()
      ctx.fillStyle = '#ffffff'
      ctx.fillRect(tx - tailW + lw, ty - lw * 1.6, tailW - lw * 1.5, lw * 2.4)
      // 选了共享字幕动画（subFx）就画在气泡肚子里（气泡本身是版面，照画），打字机那套不画
      const fxSize = Math.min(clamp(wnum(v, 'subSize', 0.046), 0.02, 0.08) * S, (b.h * 0.86) / 2.9)
      const fxDone = trySubFx(ctx, v, { x: b.x + rad * 0.6, y: b.y, w: b.w - rad * 1.2, h: b.h * 0.86 }, { fg: ink, hl: pinC, family: 'heavy', size: fxSize })
      // 字
      if (sub && !fxDone) {
        const subT = Math.max(0, wnum(v, '__subT', 0))
        const subD = Math.max(0.2, wnum(v, '__subD', 2))
        const kOut = clamp01((subT - (subD - 0.12)) / 0.12)
        const chars = Array.from(sub)
        let fs = clamp(wnum(v, 'subSize', 0.046), 0.02, 0.08) * S
        const innerW = b.w - rad * 1.2
        const innerH = b.h * 0.86 - fs * 0.4
        const fnt = (px: number): string => (hasCjk(sub) ? effectFont('heavy', px) : mono(px))
        let lines: string[] = []
        for (let it = 0; it < 8; it += 1) {
          ctx.font = fnt(fs)
          lines = []
          let cur = ''
          for (const ch of chars) {
            if (cur && ctx.measureText(cur + ch).width > innerW) {
              lines.push(cur)
              cur = ch.trim() ? ch : ''
            } else cur += ch
          }
          if (cur) lines.push(cur)
          if (lines.length <= 2 && lines.length * fs * 1.25 <= innerH) break
          fs *= 0.88
        }
        ctx.font = fnt(fs)
        ctx.fillStyle = ink
        ctx.textAlign = 'left'
        ctx.textBaseline = 'middle'
        ctx.globalAlpha = a * (1 - kOut)
        let shown = Math.floor(subT / 0.04) + 1
        const cy0 = b.y + b.h * 0.43 - ((lines.length - 1) * fs * 1.25) / 2
        let caret: Pt | null = null
        lines.forEach((ln, i) => {
          const lw2 = ctx.measureText(ln).width
          const lx = b.x + (b.w - lw2) / 2
          const part = Array.from(ln).slice(0, Math.max(0, shown)).join('')
          shown -= Array.from(ln).length
          ctx.fillText(part, lx, cy0 + i * fs * 1.25)
          if (part.length && (shown <= 0 || i === lines.length - 1)) caret = caret ?? { x: lx + ctx.measureText(part).width, y: cy0 + i * fs * 1.25 }
        })
        const cpt = caret as Pt | null
        if (cpt && Math.floor(t * 2.4) % 2 === 0) ctx.fillRect(cpt.x + fs * 0.12, cpt.y - fs * 0.45, Math.max(2, fs * 0.09), fs * 0.9)
      }
      ctx.restore()
      // 定位点：尾巴尖右下，一圈圈地闪
      const dp: Pt = { x: tx + tailW * 1.4, y: b.y + b.h + S * 0.02 }
      if (dp.x < W - sb - S * 0.02 && dp.y < H - sb - S * 0.02) {
        const dc = wstr(v, 'dot', '#2a9df4')
        const ph = (t * 0.8) % 1
        ctx.save()
        ctx.globalAlpha = a * (1 - ph)
        ctx.strokeStyle = dc
        ctx.lineWidth = Math.max(1, S * 0.003)
        ctx.beginPath()
        ctx.arc(dp.x, dp.y, S * (0.012 + ph * 0.03), 0, Math.PI * 2)
        ctx.stroke()
        ctx.globalAlpha = a
        ctx.fillStyle = dc
        ctx.beginPath()
        ctx.arc(dp.x, dp.y, S * 0.011, 0, Math.PI * 2)
        ctx.fill()
        ctx.strokeStyle = '#ffffff'
        ctx.lineWidth = Math.max(1, S * 0.003)
        ctx.stroke()
        ctx.restore()
      }
    }
  }

  // ⑦ 滚动条：右边竖条（竖排小字 + 跟着进度走的滚动块），下边横条（< 小字 >），右下角一格
  {
    const a = intro(0, 0.4)
    ctx.save()
    ctx.globalAlpha = a
    const rx = W - sb
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(rx, 0, sb, H - sb)
    ctx.fillRect(0, H - sb, W, sb)
    ctx.lineWidth = lw
    ctx.strokeStyle = ink
    ctx.strokeRect(rx + lw / 2, lw / 2, sb - lw, H - sb - lw / 2)
    ctx.strokeRect(lw / 2, H - sb + lw / 2, W - lw, sb - lw)
    // 竖排小字（上半）
    const info = wstr(v, 'info', '')
    const trackY0 = (H - sb) * 0.46
    if (info) {
      ctx.save()
      ctx.translate(rx + sb / 2, S * 0.03)
      ctx.rotate(Math.PI / 2)
      let fs = sb * 0.46
      ctx.font = small(fs, 600)
      const tw = ctx.measureText(info).width
      if (tw > trackY0 - S * 0.06) fs *= (trackY0 - S * 0.06) / tw
      ctx.font = small(fs, 600)
      ctx.fillStyle = ink
      ctx.textAlign = 'left'
      ctx.textBaseline = 'middle'
      ctx.fillText(info, 0, 0)
      ctx.restore()
    }
    // 滚动轨道 + 滚动块（跟着播放进度）
    ctx.fillStyle = '#d7dbe8'
    ctx.fillRect(rx + lw, trackY0, sb - lw * 2, (H - sb) - trackY0 - lw)
    ctx.strokeRect(rx + lw / 2, trackY0, sb - lw, (H - sb) - trackY0)
    const thumbH = sb * 1.6
    const ty = trackY0 + ((H - sb) - trackY0 - thumbH) * clamp01(t / dur)
    tile(ctx, rx + lw * 1.5, ty, sb - lw * 3, 0)
    ctx.fillStyle = 'rgba(120,130,160,0.9)'
    ctx.fillRect(rx + sb * 0.28, ty + thumbH * 0.15, sb * 0.44, thumbH * 0.7)
    // 下边：< 小字 > + 右下角斜线格
    const by = H - sb
    ctx.strokeRect(lw / 2, by + lw / 2, sb, sb - lw)
    ctx.strokeRect(rx - sb, by + lw / 2, sb, sb - lw)
    ctx.strokeRect(rx, by + lw / 2, sb - lw / 2, sb - lw)
    ctx.font = small(sb * 0.5, 700)
    ctx.fillStyle = ink
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText('<', sb / 2, by + sb / 2)
    ctx.fillText('>', rx - sb / 2, by + sb / 2)
    ctx.beginPath()
    ctx.moveTo(rx + sb * 0.3, by + sb * 0.75)
    ctx.lineTo(rx + sb * 0.6, by + sb * 0.25)
    ctx.moveTo(rx + sb * 0.5, by + sb * 0.75)
    ctx.lineTo(rx + sb * 0.8, by + sb * 0.25)
    ctx.stroke()
    const foot = wstr(v, 'foot', '')
    if (foot) {
      let fs = sb * 0.42
      ctx.font = small(fs, 500)
      const room = rx - sb * 3
      const tw = ctx.measureText(foot).width
      if (tw > room) fs *= room / tw
      ctx.font = small(fs, 500)
      ctx.fillText(foot, (sb + rx - sb) / 2, by + sb / 2)
    }
    ctx.restore()
  }

  // ⑧ 鼠标箭头：素材出来前先走过去点开（钉子那里），关键词时去敲键帽；平时停在主画面窗口右下角附近慢慢挪
  if (boolParam(v, 'cursor', true)) {
    const idle: Pt = {
      x: clamp(mainB.x + mainB.w * 0.86 + Math.sin(t * 0.7) * S * 0.02, S * 0.05, W - sb - S * 0.08),
      y: clamp(mainB.y + mainB.h * 0.92 + Math.cos(t * 0.9) * S * 0.015, S * 0.05, H - sb - S * 0.08)
    }
    type Go = { t: number; to: Pt }
    const goes: Go[] = []
    for (const m of mats) {
      const big = place(ss[4].mat)
      goes.push({ t: m.t + morph * 0.7, to: { x: big.x + big.w * 0.5, y: big.y + big.h * 0.5 } })
    }
    for (const w of words) if (keyHits.length) goes.push({ t: w.t + 0.25, to: { x: keysB.x + keysB.w * 0.62, y: keysB.y + keysB.h * 0.6 } })
    goes.sort((a, b) => a.t - b.t)
    let tip = idle
    let press = 0
    for (const gg of goes) {
      const before = t - (gg.t - 0.55)
      const after = t - gg.t
      if (before < 0 || after > 1.1) continue
      // 0.55 秒走过去，点一下，停 0.4 秒，0.7 秒回去
      if (after < 0) tip = { x: lerp(idle.x, gg.to.x, easeInOut(before / 0.55)), y: lerp(idle.y, gg.to.y, easeInOut(before / 0.55)) }
      else if (after < 0.4) tip = gg.to
      else tip = { x: lerp(gg.to.x, idle.x, easeInOut((after - 0.4) / 0.7)), y: lerp(gg.to.y, idle.y, easeInOut((after - 0.4) / 0.7)) }
      if (after >= 0 && after < 0.16) press = Math.sin((after / 0.16) * Math.PI)
      if (after >= 0 && after < 0.45) {
        const q = after / 0.45
        ctx.save()
        ctx.strokeStyle = ink
        ctx.globalAlpha = 0.6 * (1 - q)
        ctx.lineWidth = Math.max(1.5, S * 0.004)
        ctx.strokeRect(gg.to.x - S * (0.01 + q * 0.04), gg.to.y - S * (0.01 + q * 0.04), S * (0.02 + q * 0.08), S * (0.02 + q * 0.08))
        ctx.restore()
      }
    }
    void matPin
    void matClick
    const ca = intro(0.8, 0.3)
    if (ca > 0) {
      ctx.save()
      ctx.globalAlpha = ca
      cursorIcon(ctx, tip, S * 0.05, press, ink)
      ctx.restore()
    }
  }

  // 左上一串小像素点（参考图上那一小撮）
  {
    const a = intro(0.7, 0.3)
    if (a > 0) {
      ctx.save()
      ctx.globalAlpha = a
      ctx.fillStyle = ink
      const px = Math.max(2, S * 0.005)
      const ox = keysB.x + keysB.w * 0.62
      const oy = Math.max(M * 0.5, keysB.y - px * 2)
      const pat = [1, 0, 1, 1, 0, 1, 0, 1]
      pat.forEach((on, i) => on && Math.floor(t * 3 + i) % 5 !== 0 && ctx.fillRect(ox + i * px * 1.6, oy + (i % 3) * px, px, px))
      ctx.restore()
    }
  }
  ctx.restore()
}

export const EB3PIX_PAINTERS: Record<string, Eb3Painter> = {
  'fx-eb3-pixmap': withCards(paintPixmap, { paper: '#ffffff', edge: '#111111', fg: '#111111', accent: '#3b6cff', radius: 0.012 }, 'words')
}

/** 效果面板缩略图：淡蓝网格 + 边上几块像素方块 + 一张黑标题栏窗口卡 + 红钉 + 两颗键帽 */
export function paintEb3PixmapThumb(ctx: Ctx, id: string, width: number, height: number): boolean {
  if (!EB3PIX_IDS.has(id)) return false
  const W = width
  const H = height
  const S = Math.min(W, H)
  const g = S * 0.08
  ctx.save()
  ctx.fillStyle = '#c6d8f2'
  ctx.fillRect(0, 0, W, H)
  ctx.strokeStyle = 'rgba(70,100,165,0.2)'
  ctx.lineWidth = 1
  for (let x = 0; x < W; x += g) ctx.strokeRect(x, -1, g, H + 2)
  for (let i = 0; i < 6; i += 1) tile(ctx, i * g, H - g, g * 0.94)
  for (let i = 0; i < 3; i += 1) tile(ctx, W - (i + 1) * g, 0, g * 0.94)
  const bw = W * 0.56
  const bh = H * 0.42
  const x = W * 0.3
  const y = H * 0.36
  ctx.fillStyle = '#e7e5f4'
  ctx.fillRect(x + S * 0.04, y + S * 0.08, bw, bh)
  ctx.strokeStyle = '#121214'
  ctx.lineWidth = Math.max(1, S * 0.012)
  ctx.strokeRect(x + S * 0.04, y + S * 0.08, bw, bh)
  ctx.fillStyle = '#f4f3fb'
  ctx.fillRect(x, y + S * 0.06, bw, bh)
  ctx.strokeRect(x, y + S * 0.06, bw, bh)
  ctx.fillStyle = '#121214'
  ctx.fillRect(x - S * 0.05, y, bw + S * 0.05, S * 0.07)
  pinAt(ctx, { x: x + bw * 0.2, y }, S * 0.14, 1, '#e0242b')
  for (let i = 0; i < 2; i += 1) {
    const kx = W * 0.1 + i * S * 0.14
    ctx.fillStyle = '#121214'
    ctx.fillRect(kx + S * 0.015, H * 0.12 + S * 0.015, S * 0.12, S * 0.12)
    ctx.fillStyle = '#fff'
    ctx.fillRect(kx, H * 0.12, S * 0.12, S * 0.12)
    ctx.strokeRect(kx, H * 0.12, S * 0.12, S * 0.12)
  }
  ctx.restore()
  return true
}
