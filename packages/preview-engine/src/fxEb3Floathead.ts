/**
 * 视频效果「多层版式」第五十三种剪辑风格「漂浮大头」（fx-eb3-floathead）。
 *
 * 画面（照参考）：蓝天白云慢慢飘，天上一颗大大的粉色星星（也能换爱心 / 圆 / 爆炸贴 / 云朵 / 花），
 * 抠出来的**一整颗会说话的头**（抠像视频，不是照片、不是定格）镶嵌在图形正中，轻轻浮动、微微摆；四周几颗小粉星一闪一闪。
 * 图形下面是一组大字：上面一行白色小字、中间一行巨大的白色粗字、下面一行粉色斜体字（参考里「How to create this / floating / head」）。
 * 素材 / MG 动画：头连同图形缩到一角，素材卡从左 / 右 / 上 / 下**飞进来**（带一点过冲回弹），下一张飞进来时上一张往反方向被推出去。
 * 字幕：最下面白色粗体 + 柔和投影，**词** 粉色。
 *
 * 编排时间串 beats（「秒 内容」| 分隔，「编排工具」按 plan 换算）：
 * - `小字/大字/粉字//小注` 关键词大字组（/ 分行：三行 = 上小白 / 中大白 / 下粉；两行 = 大白 / 粉；一行 = 大白）
 * - `"一句话`  重点句（两三行白字，**词** 粉色）
 * - `#标题`    标题大字组（同关键词，停得久一点）
 * - `@left` / `@right` / `@top` / `@bottom`  单张素材从这一边飞进来（不写 = 轮着来）
 * - `@@right`  多张素材（2–4 张拼在一起，一张张从不同方向飞进来）
 * - `~heart`   从这里起换图形（star / heart / circle / burst / cloud / flower）
 */
import { strParam as wstr, numParam as wnum } from './motionParams'
import { trySubFx } from './fxEb3Subs'
import type { Eb3EffectDef, Eb3Painter } from './fxEb3'
import { C, I, R, Sel, T, faceRect, frameOf, isMatted, sec, timeOf } from './fxWgKit'
import {
  breakLines,
  clamp,
  clamp01,
  coverPict,
  drawLine,
  easeInOut,
  easeOut,
  fitText,
  hash,
  lerp,
  mkCanvas,
  prog,
  rgba,
  rrPath,
  type Box,
  type Ctx,
  type Pict,
  type TextOpt
} from './fxCleanKit'
import { SLOTS, parseBeats, pictAt, scenesOf, slotKey, type Row, type Scene } from './fxEb3Engrave'

const ID = 'fx-eb3-floathead'
const SHAPES = ['star', 'heart', 'circle', 'burst', 'cloud', 'flower'] as const
type Shape = (typeof SHAPES)[number]
const DIRS = ['left', 'right', 'top', 'bottom'] as const
type Dir = (typeof DIRS)[number]

const THEMES: Record<string, { sky0: string; sky1: string; shape: string; pink: string; ink: string; cloud: string }> = {
  sky: { sky0: '#3f78b8', sky1: '#86b3df', shape: '#ff9bd6', pink: '#ff4fae', ink: '#ffffff', cloud: '255,255,255' },
  sunset: { sky0: '#f39a6b', sky1: '#ffd9b8', shape: '#ffe066', pink: '#ff5d8f', ink: '#ffffff', cloud: '255,244,236' },
  night: { sky0: '#121a3d', sky1: '#3b3f7a', shape: '#ffd93d', pink: '#ffd93d', ink: '#ffffff', cloud: '190,200,255' },
  mint: { sky0: '#4fb3a3', sky1: '#c6efe4', shape: '#ffffff', pink: '#ff7aa8', ink: '#ffffff', cloud: '255,255,255' }
}

export const EB3FLOATHEAD_EFFECT_ASSETS: Eb3EffectDef[] = [
  {
    id: ID,
    name: '漂浮大头（整片，加在抠好的那层上：蓝天白云里一颗粉色大星星，抠出来的整颗会说话的头镶在星星上浮着；下面一组大字（白色小字 / 巨大白字 / 粉色斜体）；素材卡从左右上下飞进来，头缩到一角）',
    category: 'eb3',
    durationFrames: 300,
    params: [
      T('beats', '编排（「秒 内容」| 分隔）：小字/大字/粉字//小注 = 关键词大字组；"一句话 = 重点句；#标题 = 标题；@left / @right / @top / @bottom = 单张素材从这边飞进来；@@right = 多张；~heart = 换图形', ''),
      T('title', '开场 / 平时图形下面的大字组（/ 分行，三行 = 上小白 / 中大白 / 下粉）', ''),
      Sel('shape', '图形（默认）', 'look', 'star', [
        ['star', '五角星'],
        ['heart', '爱心'],
        ['circle', '圆'],
        ['burst', '爆炸贴'],
        ['cloud', '云朵'],
        ['flower', '花']
      ]),
      Sel('theme', '天空', 'look', 'sky', [
        ['sky', '蓝天白云 + 粉星（默认）'],
        ['sunset', '日落橙 + 黄星'],
        ['night', '夜空 + 黄星'],
        ['mint', '薄荷绿 + 白星']
      ]),
      C('shapeColor', '图形颜色（空 = 按天空）', ''),
      C('accent', '粉色字 / 强调色（空 = 按天空）', ''),
      R('headSize', '头多大（占短边）', 'look', 0.25, 0.7, 0.01, 0.5),
      R('float', '浮动幅度', 'anim', 0, 2, 0.01, 1),
      R('subSize', '字幕字号（占短边）', 'look', 0.03, 0.08, 0.001, 0.05),
      sec(R('hold', '关键词 / 重点句最多停多久', 'anim', 1, 10, 0.1, 3.4)),
      sec(R('matHold', '素材最多停多久', 'anim', 1, 15, 0.1, 5)),
      sec(R('flySec', '素材飞进来用多久', 'anim', 0.2, 1.2, 0.01, 0.55)),
      ...Array.from({ length: SLOTS }, (_, i) => I(slotKey(i), `素材 ${i + 1}（按出现先后，配 @ 行）`))
    ]
  }
]
export const EB3FLOATHEAD_IDS: ReadonlySet<string> = new Set([ID])

// ── 时间串：在风格 51 的基础上，素材的「入场」是方向，~ 行是图形 ──

type ShapeRow = { t: number; shape: Shape }
function shapeRows(raw: string): ShapeRow[] {
  const out: ShapeRow[] = []
  for (const part of raw.split('|')) {
    const m = /^\s*(\d+(?:\.\d+)?)\s*~\s*([a-z]+)/i.exec(part)
    if (!m) continue
    const s = (m[2] as string).toLowerCase()
    if ((SHAPES as readonly string[]).includes(s)) out.push({ t: parseFloat(m[1] as string), shape: s as Shape })
  }
  return out.sort((a, b) => a.t - b.t)
}
/** 风格 51 的解析器把 ~ 行当成「换形状」，这里先把 ~ 行摘掉，其余照用 */
function beatsOf(raw: string): Row[] {
  return parseBeats(raw.split('|').filter((p) => !/^\s*\d+(?:\.\d+)?\s*~/.test(p)).join('|'))
}

// ── 背景：天空 + 云（云层缓存一张两倍宽的图，慢慢往左飘） ──────────

let cloudCv: { key: string; cv: HTMLCanvasElement } | null = null
function clouds(W: number, H: number, S: number, rgb: string): HTMLCanvasElement | null {
  const key = `${W}x${H}:${rgb}`
  if (cloudCv && cloudCv.key === key) return cloudCv.cv
  const cv = mkCanvas(W * 2, H)
  const g = cv?.getContext('2d')
  if (!cv || !g) return null
  for (let i = 0; i < 16; i += 1) {
    // 一朵云：几团圆叠在一起（左右两份各画一遍，接缝处无缝）
    const cx = hash(i * 3.7) * W
    const cy = H * (0.05 + hash(i * 1.9) * 0.95)
    const r = S * (0.12 + hash(i * 5.3) * 0.22)
    for (const ox of [0, W]) {
      for (let j = 0; j < 6; j += 1) {
        const x = cx + ox + (hash(i * 7 + j) - 0.5) * r * 2.2
        const y = cy + (hash(i * 11 + j) - 0.5) * r * 0.6
        const rr = r * (0.45 + hash(i * 13 + j) * 0.55)
        const gr = g.createRadialGradient(x, y, 0, x, y, rr)
        gr.addColorStop(0, `rgba(${rgb},0.42)`)
        gr.addColorStop(0.6, `rgba(${rgb},0.16)`)
        gr.addColorStop(1, `rgba(${rgb},0)`)
        g.fillStyle = gr
        g.fillRect(x - rr, y - rr, rr * 2, rr * 2)
      }
    }
  }
  cloudCv = { key, cv }
  return cv
}

// ── 图形 ─────────────────────────────────────────────────────────────

function shapePath(g: Ctx, s: Shape, R: number): void {
  g.beginPath()
  if (s === 'circle') g.arc(0, 0, R, 0, Math.PI * 2)
  else if (s === 'star' || s === 'burst') {
    const n = s === 'star' ? 5 : 14
    const ri = s === 'star' ? 0.5 : 0.8
    for (let i = 0; i < n * 2; i += 1) {
      const a = -Math.PI / 2 + (i * Math.PI) / n
      const r = i % 2 ? R * ri : R
      if (i) g.lineTo(Math.cos(a) * r, Math.sin(a) * r)
      else g.moveTo(Math.cos(a) * r, Math.sin(a) * r)
    }
    g.closePath()
  } else if (s === 'heart') {
    const k = R / 1.05
    g.moveTo(0, k * 0.95)
    g.bezierCurveTo(-k * 1.5, -k * 0.1, -k * 0.75, -k * 1.15, 0, -k * 0.45)
    g.bezierCurveTo(k * 0.75, -k * 1.15, k * 1.5, -k * 0.1, 0, k * 0.95)
    g.closePath()
  } else if (s === 'cloud') {
    const bumps: Array<[number, number, number]> = [[-0.55, 0.15, 0.48], [-0.15, -0.25, 0.58], [0.38, -0.12, 0.52], [0.62, 0.22, 0.4], [0, 0.3, 0.5], [-0.75, 0.32, 0.3]]
    for (const [x, y, r] of bumps) {
      g.moveTo(x * R + r * R, y * R)
      g.arc(x * R, y * R, r * R, 0, Math.PI * 2)
    }
  } else {
    // flower：八瓣
    for (let i = 0; i < 8; i += 1) {
      const a = (i * Math.PI) / 4
      const x = Math.cos(a) * R * 0.55
      const y = Math.sin(a) * R * 0.55
      g.moveTo(x + R * 0.45, y)
      g.arc(x, y, R * 0.45, 0, Math.PI * 2)
    }
    g.moveTo(R * 0.6, 0)
    g.arc(0, 0, R * 0.6, 0, Math.PI * 2)
  }
}
/** 小星星（四角的闪光星） */
function sparkle(g: Ctx, x: number, y: number, r: number, color: string): void {
  g.save()
  g.translate(x, y)
  g.fillStyle = color
  g.beginPath()
  for (let i = 0; i < 10; i += 1) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5
    const rr = i % 2 ? r * 0.45 : r
    if (i) g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr)
    else g.moveTo(Math.cos(a) * rr, Math.sin(a) * rr)
  }
  g.closePath()
  g.fill()
  g.restore()
}

// ── 头：抠像视频按脸框剪成一整颗头（头发留着，脖子往下剪掉） ─────────

function drawHead(g: Ctx, snap: HTMLCanvasElement | null, face: Box, matted: boolean, cx: number, cy: number, h: number, rot: number): void {
  if (!snap || face.w < 4) return
  // 源里头的范围：横向脸宽 3.6 倍（头发披下来也留得住）、纵向从脸顶往上 0.9 脸高（头发）到下巴下面 0.15 脸高
  const top = face.y - face.h * 0.9
  const bottom = face.y + face.h * 1.15
  const sh = bottom - top
  const sw = face.w * 3.6
  const sx = face.x + face.w / 2 - sw / 2
  const k = h / sh
  const w = sw * k
  g.save()
  g.translate(cx, cy)
  g.rotate(rot)
  // 剪形：蛋形——上半个宽椭圆（留住头发），下半个窄一点的椭圆收到下巴下面（剪掉肩膀，只留一点点脖子）
  const ecy = (face.y + face.h * 0.3 - (top + sh / 2)) * k
  const path = (): void => {
    g.beginPath()
    if (matted) {
      g.ellipse(0, ecy, face.w * 1.4 * k, face.h * 1.25 * k, 0, Math.PI, Math.PI * 2)
      // 下半：一个半椭圆收到下巴下面一点——两边披下来的头发留到下巴，再往下只剩一截脖子，肩膀剪掉
      g.ellipse(0, ecy, face.w * 1.15 * k, face.h * 1.0 * k, 0, 0, Math.PI)
    } else {
      // 没抠像：剪成一颗椭圆脸（带一点头发），外面加白边，像剪下来贴上去的
      g.ellipse(0, ecy + face.h * 0.05 * k, face.w * 0.85 * k, face.h * 0.95 * k, 0, 0, Math.PI * 2)
    }
    g.closePath()
  }
  path()
  g.save()
  g.clip()
  g.drawImage(snap, sx, top, sw, sh, -w / 2, -h / 2, w, h)
  g.restore()
  if (!matted) {
    path()
    g.strokeStyle = '#ffffff'
    g.lineWidth = Math.max(3, h * 0.025)
    g.stroke()
  }
  g.restore()
}

// ── 大字组 ───────────────────────────────────────────────────────────

/** 白字压在白云上也看得清：先画一圈贴字的深蓝晕（不描边），再画一层柔和投影 */
function halo(g: Ctx, size: number, draw: () => void): void {
  g.save()
  g.shadowColor = 'rgba(28,52,110,0.7)'
  g.shadowBlur = Math.max(2, size * 0.09)
  g.shadowOffsetY = 0
  draw()
  g.shadowColor = 'rgba(28,52,110,0.45)'
  g.shadowBlur = Math.max(3, size * 0.22)
  g.shadowOffsetY = size * 0.05
  draw()
  g.restore()
}

/** 上小白 / 中大白 / 下粉（行数决定样式）；k = 入场进度 */
function textStack(g: Ctx, S: number, area: Box, raw: string, note: string, age: number, pink: string, ink: string, out: number): void {
  const lines = raw.split('/').map((x) => x.trim()).filter(Boolean).slice(0, 3)
  if (!lines.length) return
  type L = { text: string; o: TextOpt; role: 'small' | 'big' | 'pink' }
  const roles: Array<L['role']> = lines.length >= 3 ? ['small', 'big', 'pink'] : lines.length === 2 ? ['big', 'pink'] : ['big']
  const ls: L[] = lines.map((text, i) => {
    const role = roles[i] as L['role']
    const size = role === 'big' ? S * 0.2 : role === 'pink' ? S * 0.14 : S * 0.06
    return { text, role, o: { size, weight: role === 'small' ? 700 : 900, fam: role === 'pink' ? 'kai' : 'heavy', color: role === 'pink' ? pink : ink, accent: pink } }
  })
  for (const l of ls) l.o.size = Math.min(l.o.size, fitText(g, [l.text], l.o, area.w * (l.role === 'small' ? 0.9 : 0.96)))
  const nOpt: TextOpt = { size: S * 0.034, weight: 700, fam: 'heavy', color: ink }
  const total = ls.reduce((s, l) => s + l.o.size * (l.role === 'big' ? 1.12 : 1.3), 0) + (note ? nOpt.size * 1.6 : 0)
  const sc = Math.min(1, area.h / Math.max(1, total))
  let y = area.y + (area.h - total * sc) / 2
  ls.forEach((l, i) => {
    l.o.size *= sc
    const lh = l.o.size * (l.role === 'big' ? 1.12 : 1.3)
    const q = clamp01((age - i * 0.12) / 0.38)
    const pop = q < 1 ? 1 + Math.sin(q * Math.PI) * 0.12 : 1
    const a = Math.min(1, q * 2.5) * (1 - out)
    if (a > 0.01) {
      g.save()
      g.globalAlpha *= a
      const cx = area.x + area.w / 2
      const cy = y + lh / 2 + (1 - easeOut(q)) * S * 0.04 - out * S * 0.03
      g.translate(cx, cy)
      if (l.role === 'pink') g.transform(1, 0, -0.18, 1, 0, 0)
      g.scale(pop, pop)
      halo(g, l.o.size, () => drawLine(g, l.text, 0, 0, 'center', l.o))
      g.restore()
    }
    y += lh
  })
  if (note) {
    const a = clamp01((age - 0.4) / 0.3) * (1 - out)
    g.save()
    g.globalAlpha *= a
    let w = 0
    halo(g, nOpt.size, () => {
      w = drawLine(g, note, area.x + area.w / 2, y + nOpt.size * 0.9, 'center', nOpt)
    })
    g.fillStyle = ink
    g.fillRect(area.x + area.w / 2 - w / 2, y + nOpt.size * 1.5, w, Math.max(2, S * 0.003))
    g.restore()
  }
}

// ── 主画法 ───────────────────────────────────────────────────────────

const paintFloathead: Eb3Painter = (work, ctx, box, item, v, tools) => {
  const { W, H, S, land } = frameOf(work)
  const t = timeOf(item)
  const dur = Math.max(0.5, item.duration ?? 5)
  const th = THEMES[wstr(v, 'theme', 'sky')] ?? (THEMES.sky as (typeof THEMES)['sky'])
  const shapeColor = wstr(v, 'shapeColor', '') || th.shape
  const pink = wstr(v, 'accent', '') || th.pink
  const matted = isMatted(work, ctx, box, item)
  const snap = tools.snapshot('eb3-floathead', work)
  const face = faceRect(item, box, matted ? snap : null)
  const raw = wstr(v, 'beats', '')
  const rows = beatsOf(raw)
  const shapes = shapeRows(raw)
  const shapeAt = (tt: number): Shape => {
    const r = [...shapes].reverse().find((x) => x.t <= tt + 1e-6)
    const def = wstr(v, 'shape', 'star')
    return r ? r.shape : (SHAPES as readonly string[]).includes(def) ? (def as Shape) : 'star'
  }
  const slotsOn = Array.from({ length: SLOTS }, (_, k) => !!wstr(v, slotKey(k), '').trim())
  const at = wstr(v, '__materialAt', '').split(',').map((s) => (s.trim() ? parseFloat(s) : Number.NaN))
  const scenes = scenesOf(rows, dur, v, slotsOn, at)
  const flySec = clamp(wnum(v, 'flySec', 0.55), 0.15, 2)
  const fl = clamp(wnum(v, 'float', 1), 0, 3)
  const ci = scenes.findIndex((s) => s.t <= t + 1e-6 && t < s.end)
  const cur = ci >= 0 ? (scenes[ci] as Scene) : null
  const matIdx = (s: Scene): number => scenes.filter((x) => x.row.kind === 'mat' && x.t < s.t).length
  const dirOf = (s: Scene): Dir => {
    const r = s.row
    const e = r.kind === 'mat' ? r.enter : ''
    return (DIRS as readonly string[]).includes(e) ? (e as Dir) : (DIRS[matIdx(s) % 4] as Dir)
  }

  // 头 + 图形的位置：平时在中上（横屏在左），素材在的时候缩到一角
  const headSize = clamp(wnum(v, 'headSize', 0.5), 0.15, 0.9)
  const home = land ? { x: W * 0.3, y: H * 0.47, r: H * 0.4 } : { x: W / 2, y: H * 0.33, r: W * 0.44 }
  const corner = land ? { x: W * 0.13, y: H * 0.72, r: H * 0.2 } : { x: W * 0.78, y: H * 0.15, r: W * 0.18 }
  const matOn = (s: Scene | null, skipIn: boolean): number => {
    if (!s || s.row.kind !== 'mat') return 0
    const ki = skipIn ? 1 : easeInOut(prog(t, s.t, 0.45))
    const nx = scenes[scenes.indexOf(s) + 1]
    const adj = nx && nx.row.kind === 'mat' && Math.abs(nx.t - s.end) < 0.05
    const ko = adj ? 0 : easeInOut(prog(t, s.end - 0.45, 0.45))
    return ki * (1 - ko)
  }
  // 前一个素材场景紧挨着这一个：头一直待在角上
  const prevAdjMat = cur && ci > 0 && (scenes[ci - 1] as Scene).row.kind === 'mat' && Math.abs((scenes[ci - 1] as Scene).end - cur.t) < 0.05
  const mk = matOn(cur, !!prevAdjMat)
  const hx = lerp(home.x, corner.x, mk)
  const hy = lerp(home.y, corner.y, mk)
  const hr = lerp(home.r, corner.r, mk)

  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalAlpha = 1
  ctx.globalCompositeOperation = 'source-over'
  ctx.filter = 'none'
  // 天空 + 云
  const sky = ctx.createLinearGradient(0, 0, 0, H)
  sky.addColorStop(0, th.sky0)
  sky.addColorStop(1, th.sky1)
  ctx.fillStyle = sky
  ctx.fillRect(0, 0, W, H)
  const cl = clouds(W, H, S, th.cloud)
  if (cl) ctx.drawImage(cl, -((t * S * 0.012) % W), 0)
  // 小星星：一圈围着大图形（跟着图形走、缩到角上也跟着），一闪一闪、慢慢转
  const k0s = easeOut(prog(t, 0.2, 0.8))
  for (let i = 0; i < 7; i += 1) {
    const a = -2.3 + i * 0.78 + hash(i * 3.3) * 0.3 + t * 0.05
    const rr = hr * (1.12 + hash(i * 5.7) * 0.22)
    const x = hx + Math.cos(a) * rr
    const y = hy + Math.sin(a) * rr * 0.92 + Math.sin(t * 0.8 + i) * S * 0.008
    const tw = 0.7 + 0.3 * Math.sin(t * 2.2 + i * 1.7)
    const r = hr * (0.06 + hash(i * 9.3) * 0.07) * tw * k0s
    if (r < 1) continue
    ctx.save()
    ctx.globalAlpha = 0.95
    sparkle(ctx, x, y, r, shapeColor)
    ctx.restore()
  }
  // 画面四角再撒几颗
  for (let i = 0; i < 4; i += 1) {
    const spot = (land ? [[0.05, 0.08], [0.95, 0.07], [0.52, 0.9], [0.95, 0.8]] : [[0.08, 0.06], [0.93, 0.52], [0.07, 0.8], [0.93, 0.82]])[i] as number[]
    const x = W * (spot[0] as number)
    const y = H * (spot[1] as number) + Math.sin(t * 0.7 + i * 2) * S * 0.01
    const r = S * (0.022 + hash(i * 7.7) * 0.02) * (0.7 + 0.3 * Math.sin(t * 1.9 + i * 2.3)) * k0s
    if (r < 1) continue
    sparkle(ctx, x, y, r, shapeColor)
  }
  // 大图形 + 头
  const bob = Math.sin(t * 1.3) * S * 0.012 * fl
  const sway = Math.sin(t * 0.9 + 0.4) * 0.05 * fl
  const shape = shapeAt(t)
  const k0 = easeOut(prog(t, 0, 0.6))
  ctx.save()
  ctx.translate(hx, hy + bob)
  ctx.rotate(sway * 0.6 + (shape === 'burst' ? t * 0.15 : 0))
  ctx.scale(lerp(0.6, 1, k0), lerp(0.6, 1, k0))
  ctx.shadowColor = 'rgba(30,40,80,0.18)'
  ctx.shadowBlur = hr * 0.08
  ctx.shadowOffsetY = hr * 0.03
  shapePath(ctx, shape, hr)
  ctx.fillStyle = shapeColor
  ctx.fill('nonzero')
  ctx.restore()
  const headH = (hr / home.r) * S * headSize * (land ? 1.15 : 1.05)
  drawHead(ctx, snap, face, matted, hx, hy + bob * 1.4 + headH * 0.02, headH * lerp(0.5, 1, k0), sway * 0.5)

  // 大字组：平时是 title；关键词 / 重点句 / 标题替换它；素材在的时候收起来
  const textArea: Box = land ? { x: W * 0.56, y: H * 0.16, w: W * 0.4, h: H * 0.56 } : { x: W * 0.05, y: H * 0.6, w: W * 0.9, h: H * 0.24 }
  const title = wstr(v, 'title', '').trim()
  if (cur && (cur.row.kind === 'kw' || cur.row.kind === 'title')) {
    const out = prog(t, cur.end - 0.3, 0.3)
    textStack(ctx, S, textArea, cur.row.text, cur.row.note, t - cur.t, pink, th.ink, out)
  } else if (cur && cur.row.kind === 'phrase') {
    const r = cur.row
    const age = t - cur.t
    const out = prog(t, cur.end - 0.3, 0.3)
    const o: TextOpt = { size: S * 0.08, weight: 900, fam: 'heavy', color: th.ink, accent: pink }
    const ls = breakLines(ctx, r.text, o, textArea.w * 0.92, 3)
    o.size = Math.min(o.size, fitText(ctx, ls, o, textArea.w * 0.92), (textArea.h * 0.8) / Math.max(1, ls.length) / 1.2)
    const lh = o.size * 1.2
    ls.forEach((ln, i) => {
      const q = clamp01((age - i * 0.15) / 0.35)
      ctx.save()
      ctx.globalAlpha *= Math.min(1, q * 2) * (1 - out)
      halo(ctx, o.size, () => drawLine(ctx, ln, textArea.x + textArea.w / 2, textArea.y + textArea.h / 2 - ((ls.length - 1) * lh) / 2 + i * lh + (1 - easeOut(q)) * S * 0.03, 'center', o))
      ctx.restore()
    })
    if (r.note) {
      ctx.save()
      ctx.globalAlpha *= clamp01((age - 0.4) / 0.3) * (1 - out)
      halo(ctx, S * 0.04, () => drawLine(ctx, `— ${r.note}`, textArea.x + textArea.w / 2, textArea.y + textArea.h * 0.86, 'center', { size: S * 0.036, weight: 800, fam: 'heavy', color: th.ink }))
      ctx.restore()
    }
  } else if (title && mk < 0.5) {
    // 平时的大字组：每次回到「没东西」时重新弹一次
    const lastEnd = [...scenes].reverse().find((s) => s.end <= t + 1e-6)?.end ?? 0
    textStack(ctx, S, textArea, title, '', t - lastEnd, pink, th.ink, mk * 2)
  }

  // 素材卡：从左右上下飞进来；紧接着的下一张飞进来时上一张往反方向被推出去
  const cardArea: Box = land ? { x: W * 0.3, y: H * 0.08, w: W * 0.64, h: H * 0.7 } : { x: W * 0.06, y: H * 0.3, w: W * 0.88, h: H * 0.46 }
  const drawMat = (s: Scene, kIn: number, kOut: number, outDir: Dir): void => {
    const r = s.row
    if (r.kind !== 'mat') return
    const n = Math.max(1, s.slots.length)
    const g = S * 0.02
    const cells: Box[] = splitCells(cardArea, n, g, land)
    const dir = dirOf(s)
    const order: Dir[] = [dir, opp(dir), dir === 'left' || dir === 'right' ? 'top' : 'left', dir === 'left' || dir === 'right' ? 'bottom' : 'right']
    cells.forEach((cb, i) => {
      const kk = clamp01((kIn * (1 + n * 0.25) - i * 0.25))
      if (kk <= 0) return
      const d = r.multi ? (order[i % 4] as Dir) : dir
      const back = 1 + 2.2 * (kk - 1) ** 3 + 1.2 * (kk - 1) ** 2
      const off = flyOff(d, W, H, cb)
      const oo = flyOff(outDir, W, H, cb)
      const x = cb.x + off.x * (1 - back) + oo.x * easeInOut(kOut)
      const y = cb.y + off.y * (1 - back) + oo.y * easeInOut(kOut)
      const rot = (1 - kk) * (d === 'left' ? -0.12 : d === 'right' ? 0.12 : d === 'top' ? 0.06 : -0.06)
      const k = s.slots[i]
      const p: Pict | null = k === undefined ? null : pictAt(tools, wstr(v, slotKey(k), ''))
      card(ctx, S, { x, y, w: cb.w, h: cb.h }, rot, p, t - s.t)
    })
  }
  if (cur && cur.row.kind === 'mat') {
    const prev = ci > 0 ? (scenes[ci - 1] as Scene) : null
    const age = t - cur.t
    const kIn = clamp01(age / flySec)
    const nx = scenes[ci + 1]
    const adjNext = nx && nx.row.kind === 'mat' && Math.abs(nx.t - cur.end) < 0.05
    const kOut = adjNext ? 0 : prog(t, cur.end - 0.4, 0.4)
    if (prev && prev.row.kind === 'mat' && Math.abs(prev.end - cur.t) < 0.05 && age < flySec) drawMat(prev, 1, clamp01(age / flySec), opp(dirOf(cur)))
    drawMat(cur, kIn, kOut, opp(dirOf(cur)))
  }

  // 字幕
  const sub = wstr(v, '__sub', '').trim()
  const subZone: Box = land ? { x: W * 0.1, y: H * 0.84, w: W * 0.8, h: H * 0.12 } : { x: W * 0.06, y: H * 0.86, w: W * 0.88, h: H * 0.1 }
  // 选了别的字幕动画就照它画在字幕位（native = 照原样，trySubFx 返回 false）
  const subFxDone = trySubFx(ctx, v, subZone, { fg: '#ffffff', hl: pink, family: 'heavy', weight: 900, size: clamp(wnum(v, 'subSize', 0.05), 0.02, 0.1) * S })
  if (sub && !subFxDone) {
    const subT = Math.max(0, wnum(v, '__subT', 0))
    const size = clamp(wnum(v, 'subSize', 0.05), 0.02, 0.1) * S
    const zone: Box = subZone
    const o: TextOpt = { size, weight: 900, fam: 'heavy', color: '#ffffff', accent: pink }
    const ls = breakLines(ctx, sub, o, zone.w, 2)
    o.size = Math.min(size, fitText(ctx, ls, o, zone.w), (zone.h * 0.9) / Math.max(1, ls.length) / 1.18)
    const k = easeOut(prog(subT, 0, 0.25))
    const lh = o.size * 1.18
    ls.forEach((ln, i) => {
      ctx.save()
      ctx.globalAlpha *= k
      halo(ctx, o.size * 1.6, () => drawLine(ctx, ln, zone.x + zone.w / 2, zone.y + zone.h / 2 - ((ls.length - 1) * lh) / 2 + i * lh + (1 - k) * o.size * 0.3, 'center', o))
      ctx.restore()
    })
  }
  ctx.restore()
}

const opp = (d: Dir): Dir => (d === 'left' ? 'right' : d === 'right' ? 'left' : d === 'top' ? 'bottom' : 'top')
/** 从 d 那一边飞进来：起点偏移（整张卡在画外） */
function flyOff(d: Dir, W: number, H: number, b: Box): { x: number; y: number } {
  if (d === 'left') return { x: -(b.x + b.w + W * 0.05), y: 0 }
  if (d === 'right') return { x: W - b.x + W * 0.05, y: 0 }
  if (d === 'top') return { x: 0, y: -(b.y + b.h + H * 0.05) }
  return { x: 0, y: H - b.y + H * 0.05 }
}
function splitCells(M: Box, n: number, g: number, land: boolean): Box[] {
  if (n <= 1) return [M]
  if (n === 2) return land ? [{ ...M, w: (M.w - g) / 2 }, { ...M, x: M.x + (M.w + g) / 2, w: (M.w - g) / 2 }] : [{ ...M, h: (M.h - g) / 2 }, { ...M, y: M.y + (M.h + g) / 2, h: (M.h - g) / 2 }]
  if (n === 3) {
    const a = land ? { ...M, w: (M.w - g) * 0.6 } : { ...M, h: (M.h - g) * 0.58 }
    const rest = land ? { x: M.x + a.w + g, y: M.y, w: M.w - a.w - g, h: M.h } : { x: M.x, y: M.y + a.h + g, w: M.w, h: M.h - a.h - g }
    return [a, ...splitCells(rest, 2, g, !land)]
  }
  const w = (M.w - g) / 2
  const h = (M.h - g) / 2
  return [
    { x: M.x, y: M.y, w, h },
    { x: M.x + w + g, y: M.y, w, h },
    { x: M.x, y: M.y + h + g, w, h },
    { x: M.x + w + g, y: M.y + h + g, w, h }
  ]
}
/** 素材卡：白边圆角卡 + 投影，停着时慢慢推近 */
function card(g: Ctx, S: number, b: Box, rot: number, p: Pict | null, age: number): void {
  const bw = Math.max(3, S * 0.012)
  const r = S * 0.03
  g.save()
  g.translate(b.x + b.w / 2, b.y + b.h / 2)
  g.rotate(rot)
  const bb = { x: -b.w / 2, y: -b.h / 2, w: b.w, h: b.h }
  g.shadowColor = 'rgba(20,30,70,0.32)'
  g.shadowBlur = S * 0.04
  g.shadowOffsetY = S * 0.015
  rrPath(g, bb.x, bb.y, bb.w, bb.h, r)
  g.fillStyle = '#ffffff'
  g.fill()
  g.shadowColor = 'transparent'
  const inner = { x: bb.x + bw, y: bb.y + bw, w: bb.w - bw * 2, h: bb.h - bw * 2 }
  if (p) coverPict(g, p, inner, { r: r * 0.7, zoom: 1.02 + 0.05 * clamp01(age / 5) })
  else {
    rrPath(g, inner.x, inner.y, inner.w, inner.h, r * 0.7)
    g.fillStyle = rgba('#7a9cc6', 0.4)
    g.fill()
  }
  g.restore()
}

export const EB3FLOATHEAD_PAINTERS: Record<string, Eb3Painter> = { [ID]: paintFloathead }

/** 效果面板缩略图：蓝天 + 粉星 + 中间一颗头的剪影 */
export function paintEb3FloatheadThumb(g: Ctx, id: string, width: number, height: number): boolean {
  if (id !== ID) return false
  const W = width
  const H = height
  const S = Math.min(W, H)
  const th = THEMES.sky as (typeof THEMES)['sky']
  g.save()
  const sky = g.createLinearGradient(0, 0, 0, H)
  sky.addColorStop(0, th.sky0)
  sky.addColorStop(1, th.sky1)
  g.fillStyle = sky
  g.fillRect(0, 0, W, H)
  g.translate(W / 2, H * 0.42)
  shapePath(g, 'star', S * 0.36)
  g.fillStyle = th.shape
  g.fill()
  g.beginPath()
  g.ellipse(0, 0, S * 0.11, S * 0.14, 0, 0, Math.PI * 2)
  g.fillStyle = '#6b4a3a'
  g.fill()
  g.restore()
  sparkle(g, W * 0.15, H * 0.2, S * 0.06, th.shape)
  sparkle(g, W * 0.86, H * 0.72, S * 0.05, th.shape)
  drawLine(g, 'floating', W / 2, H * 0.86, 'center', { size: S * 0.16, weight: 900, fam: 'heavy', color: '#ffffff' })
  return true
}
