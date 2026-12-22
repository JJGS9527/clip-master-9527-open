/**
 * 水果助手闲着时的道具：拍精灵条时每一帧在 3D 角色前后画上去（手机、书、麻将桌、拳套、烟尘、澡盆…）。
 *
 * 道具是按角色自己的坐标（毫米，脚底中心为原点，+z 朝镜头）搭的小立体：盒子、圆环、球，
 * 每个点都走 preview-engine 的 fruitBuddyAnchors.project 投到画面上 —— 和角色同一个摄像机、跟着转身 / 跳 / 晃一起动，
 * 所以水果转过去时手机露出侧边厚度、麻将桌桌面跟着斜、澡盆后沿到了身后、绕头的金星转到脑后被挡住。
 * 前后层次：比身体中心远的画在角色后面（back），近的画在前面（front）。
 * 大小都按这只水果的身体（最宽处半径 R、身体中心高 C）算：香蕉身子窄，道具跟着小。
 * u = 这一帧在一圈里的进度（0..1），动画按它算，首尾接得上。显示时精灵条缩成一半大，描边画粗一点。
 */
import type { FruitBuddyAnchors } from '@kb/preview-engine'
import type { BuddyPose } from './fruitBuddyMap'

type Ctx = CanvasRenderingContext2D
type V3 = [number, number, number]
type Layer = 'back' | 'front'
type Pt = { x: number; y: number; z: number }
const INK = '#3b2a20'
const TAU = Math.PI * 2
const DEG = Math.PI / 180

const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
const scl = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k]
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const dot = (a: V3, b: V3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const unit = (a: V3): V3 => {
  const l = Math.hypot(a[0], a[1], a[2]) || 1
  return [a[0] / l, a[1] / l, a[2] / l]
}
const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v))
/** 固定的光：左上前方（和 3D合成里没放灯时的影棚光差不多） */
const LIGHT = unit([-0.4, 0.8, 0.6])

function shade(hex: string, k: number): string {
  const n = Number.parseInt(hex.replace('#', '').slice(0, 6), 16) || 0
  const c = (v: number): number => Math.round(clamp(v * k, 0, 255))
  return `rgb(${c((n >> 16) & 255)},${c((n >> 8) & 255)},${c(n & 255)})`
}

/** 一个朝向：三根互相垂直的轴（角色坐标）+ 原点 */
type Frame3 = { o: V3; x: V3; y: V3; z: V3 }
/** 先绕自己的 z 转 roll、再绕 x 转 pitch（正 = 顶上往镜头倒）、最后绕 y 转 yaw（度） */
function frame3(o: V3, yawDeg = 0, pitchDeg = 0, rollDeg = 0): Frame3 {
  const rot = (v: V3): V3 => {
    const r = rollDeg * DEG
    const p = pitchDeg * DEG
    const y = yawDeg * DEG
    let [a, b, c] = v
      ;[a, b] = [a * Math.cos(r) - b * Math.sin(r), a * Math.sin(r) + b * Math.cos(r)]
      ;[b, c] = [b * Math.cos(p) - c * Math.sin(p), b * Math.sin(p) + c * Math.cos(p)]
      ;[a, c] = [a * Math.cos(y) + c * Math.sin(y), -a * Math.sin(y) + c * Math.cos(y)]
    return [a, b, c]
  }
  return { o, x: rot([1, 0, 0]), y: rot([0, 1, 0]), z: rot([0, 0, 1]) }
}
const at = (f: Frame3, x: number, y: number, z: number): V3 => add(f.o, add(scl(f.x, x), add(scl(f.y, y), scl(f.z, z))))

type FaceKey = 'px' | 'nx' | 'py' | 'ny' | 'pz' | 'nz'
type Item = { order: number; z: number; layer: Layer; draw: () => void }

/**
 * 一帧的道具场景：先把要画的东西（面、球、小装饰）都收进来，再按层（身后 / 身前）、先后（order）、远近（z）画。
 * layer 写 'auto' 的按离摄像机远近自己分：比身体中心远 = 身后。
 */
class Scene {
  readonly items: Item[] = []
  constructor(
    readonly ctx: Ctx,
    readonly a: FruitBuddyAnchors
  ) { }
  P(p: V3): Pt {
    return this.a.project(p)
  }
  /** 毫米 → 像素 */
  px(mm: number): number {
    return mm * this.a.pxPerMm
  }
  layerOf(z: number, layer: Layer | 'auto'): Layer {
    return layer === 'auto' ? (z > this.a.depth ? 'back' : 'front') : layer
  }
  add(z: number, layer: Layer | 'auto', draw: () => void, order = 0): void {
    this.items.push({ order, z, layer: this.layerOf(z, layer), draw })
  }
  /** 一个平面多边形（点按从外面看逆时针排）；背对镜头的不画（twoSided 除外） */
  face(pts: V3[], fill: string, o: { layer?: Layer | 'auto'; order?: number; stroke?: number; twoSided?: boolean; n?: V3; soft?: boolean; deco?: (s: Scene) => void; alpha?: number } = {}): void {
    const q = pts.map((p) => this.P(p))
    let area = 0
    for (let i = 0; i < q.length; i += 1) {
      const p0 = q[i] as Pt
      const p1 = q[(i + 1) % q.length] as Pt
      area += p0.x * p1.y - p1.x * p0.y
    }
    // 屏幕 y 朝下：朝着镜头的面（从外面看逆时针）投出来按这个式子算面积 < 0
    if (!o.twoSided && area >= 0) return
    const z = q.reduce((s, p) => s + p.z, 0) / q.length
    // soft：白瓷这类浅色大面，明暗收一点（不然侧面发灰）
    const lit = Math.max(0, dot(o.n ?? [0, 0, 1], LIGHT))
    const k = !o.n ? 1 : o.soft ? 0.92 + 0.1 * lit : 0.72 + 0.32 * lit
    this.add(
      z,
      o.layer ?? 'front',
      () => {
        const ctx = this.ctx
        ctx.save()
        if (o.alpha !== undefined) ctx.globalAlpha = o.alpha
        ctx.lineJoin = 'round'
        ctx.beginPath()
        q.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)))
        ctx.closePath()
        ctx.fillStyle = shade(fill, k)
        ctx.fill()
        if (o.stroke !== 0) {
          ctx.lineWidth = o.stroke ?? 1.6
          ctx.strokeStyle = INK
          ctx.stroke()
        } else {
          // 不描边的拼接面：用自己的颜色描一圈细线，盖住相邻两块之间的缝
          ctx.lineWidth = 1
          ctx.strokeStyle = ctx.fillStyle
          ctx.stroke()
        }
        ctx.restore()
        o.deco?.(this)
      },
      o.order ?? 0
    )
  }
  /** 一个盒子：f 是中心和朝向，h 是三个方向的半边长；colors 按面给（px = +x 那面…），没给的用 base */
  box(f: Frame3, h: V3, base: string, colors: Partial<Record<FaceKey, string>> = {}, o: { layer?: Layer | 'auto'; order?: number; stroke?: number; deco?: Partial<Record<FaceKey, (s: Scene) => void>> } = {}): void {
    const ax = [f.x, f.y, f.z]
    const keys: FaceKey[][] = [
      ['px', 'nx'],
      ['py', 'ny'],
      ['pz', 'nz']
    ]
    // 整个盒子按中心定前后（几个可见的面不会互相盖住）
    const cz = this.P(f.o).z
    const layer = o.layer === 'auto' || o.layer === undefined ? this.layerOf(cz, o.layer ?? 'front') : o.layer
    for (let k = 0; k < 3; k += 1) {
      for (const sg of [1, -1]) {
        const i = (k + 1) % 3
        const j = (k + 2) % 3
        const c = add(f.o, scl(ax[k] as V3, sg * (h[k] as number)))
        let pts = [
          [-1, -1],
          [1, -1],
          [1, 1],
          [-1, 1]
        ].map(([u, v]) => add(c, add(scl(ax[i] as V3, (u as number) * (h[i] as number)), scl(ax[j] as V3, (v as number) * (h[j] as number)))))
        if (sg < 0) pts = pts.reverse()
        const key = (keys[k] as FaceKey[])[sg > 0 ? 0 : 1] as FaceKey
        this.face(pts, colors[key] ?? base, { layer, order: o.order, stroke: o.stroke, n: scl(ax[k] as V3, sg), deco: o.deco?.[key] })
      }
    }
  }
  /** 一个球（投出来是圆）：r 毫米 */
  ball(c: V3, r: number, fill: string, o: { layer?: Layer | 'auto'; order?: number; stroke?: number; strokeStyle?: string; alpha?: number } = {}): void {
    const p = this.P(c)
    this.add(
      p.z,
      o.layer ?? 'auto',
      () => {
        const ctx = this.ctx
        ctx.save()
        if (o.alpha !== undefined) ctx.globalAlpha = o.alpha
        ctx.beginPath()
        ctx.arc(p.x, p.y, Math.max(0.5, this.px(r)), 0, TAU)
        ctx.fillStyle = fill
        ctx.fill()
        if (o.stroke !== 0) {
          ctx.lineWidth = o.stroke ?? 1.4
          ctx.strokeStyle = o.strokeStyle ?? INK
          ctx.stroke()
        }
        ctx.restore()
      },
      o.order ?? 0
    )
  }
  paint(layer: Layer): void {
    const list = this.items.filter((it) => it.layer === layer).sort((p, q) => p.order - q.order || q.z - p.z)
    for (const it of list) it.draw()
  }
}

/** 四角星（拳击的打击点、打架的金星）：x、y、r 是像素 */
function star(ctx: Ctx, x: number, y: number, r: number, color: string, spin = 0): void {
  ctx.beginPath()
  for (let i = 0; i < 8; i += 1) {
    const ang = spin + (i * Math.PI) / 4
    const k = i % 2 === 0 ? r : r * 0.38
    ctx.lineTo(x + Math.cos(ang) * k, y + Math.sin(ang) * k)
  }
  ctx.closePath()
  ctx.fillStyle = color
  ctx.fill()
  ctx.lineWidth = 1.5
  ctx.strokeStyle = INK
  ctx.stroke()
}

type Hand = { p: V3; r: number }
/** 两只手（角色坐标，左右按画面排好）；没量到就按身体大小估一个 */
function handsOf(a: FruitBuddyAnchors): [Hand, Hand] {
  const { R, C } = a.local
  const fb = (s: number): Hand => ({ p: [s * R * 0.6, C, R * 0.8], r: 62 })
  const hs = a.local.hands
  const L = hs[0] ? { p: [...hs[0].p] as V3, r: hs[0].r } : fb(-1)
  const Rh = hs[1] ? { p: [...hs[1].p] as V3, r: hs[1].r } : hs[0] ? { p: [...hs[0].p] as V3, r: hs[0].r } : fb(1)
  return [L, Rh]
}
/** 两只手连线在水平面上的朝向（度）：手机、书跟着手转 */
function handsYaw(L: Hand, R: Hand): number {
  const dx = R.p[0] - L.p[0]
  const dz = R.p[2] - L.p[2]
  return Math.abs(dx) < 1 ? 0 : -Math.atan2(dz, dx) / DEG
}
const midOf = (L: Hand, R: Hand): V3 => scl(add(L.p, R.p), 0.5)

// ── 各个动作 ──
/** 看手机：手机背面朝着镜头、夹在两手中间（有厚度，转身时露出侧边）；屏幕的光映在脸上；时不时冒个爱心 / 星星 */
function phone(s: Scene, u: number): void {
  const a = s.a
  const { R, top, bend } = a.local
  const [L, Rh] = handsOf(a)
  const gap = Math.hypot(Rh.p[0] - L.p[0], Rh.p[1] - L.p[1], Rh.p[2] - L.p[2])
  const r = (L.r + Rh.r) / 2
  // 手机宽：两手之间的空，再按身子宽收一收（香蕉手里的手机小一号）
  const w = clamp(Math.min(gap - r, R * 0.5), 34, 140)
  const h = w * 1.5
  const t = Math.max(9, w * 0.11)
  // 中心对着两只手（上沿在嘴下面，不挡嘴）
  const c = add(midOf(L, Rh), [0, -h * 0.04, -r * 0.1])
  // 顶上往镜头倒 20°：屏幕朝上对着脸（低头看）
  const f = frame3(c, handsYaw(L, Rh), 20)
  // 屏幕的光（往上照到脸上）
  const glowAt = s.P(at(f, 0, h * 0.9, -t * 4))
  s.add(
    s.P(c).z + 1,
    'front',
    () => {
      const g = s.ctx.createRadialGradient(glowAt.x, glowAt.y, 0, glowAt.x, glowAt.y, s.px(h * 1.1))
      g.addColorStop(0, 'rgba(160,220,255,0.35)')
      g.addColorStop(1, 'rgba(160,220,255,0)')
      s.ctx.fillStyle = g
      s.ctx.fillRect(glowAt.x - s.px(h * 1.2), glowAt.y - s.px(h * 1.2), s.px(h * 2.4), s.px(h * 2.4))
    },
    -1
  )
  s.box(f, [w / 2, h / 2, t / 2], '#5d6680', { pz: '#2f3444', nz: '#7fd3ff' }, {
    layer: 'front',
    deco: {
      // 背面的摄像头和小标志（画在背面那个面上，跟着转）
      pz: () => {
        const cam = s.P(at(f, -w * 0.24, h * 0.32, t / 2 + 0.5))
        const logo = s.P(at(f, 0, -h * 0.02, t / 2 + 0.5))
        const ctx = s.ctx
        ctx.beginPath()
        ctx.arc(cam.x, cam.y, Math.max(1.4, s.px(w * 0.1)), 0, TAU)
        ctx.fillStyle = '#11141c'
        ctx.fill()
        ctx.lineWidth = 1.2
        ctx.strokeStyle = INK
        ctx.stroke()
        ctx.beginPath()
        ctx.arc(logo.x, logo.y, Math.max(1.2, s.px(w * 0.09)), 0, TAU)
        ctx.fillStyle = '#6b7389'
        ctx.fill()
      }
    }
  })
  // 头顶冒的小图标：每半圈冒一个，往上飘、变淡
  const k = (u * 2) % 1
  const heart = Math.floor(u * 2) % 2 === 0
  const ip = s.P([bend(top) + R * 0.9 + 20, top + 30 + k * 90, R * 0.3])
  const size = s.px(26 + R * 0.04)
  s.add(
    ip.z,
    'front',
    () => {
      const ctx = s.ctx
      ctx.save()
      ctx.globalAlpha = 1 - k
      if (heart) {
        const z = size
        ctx.beginPath()
        ctx.moveTo(ip.x, ip.y + z * 0.9)
        ctx.bezierCurveTo(ip.x - z * 1.6, ip.y - z * 0.2, ip.x - z * 0.6, ip.y - z * 1.4, ip.x, ip.y - z * 0.4)
        ctx.bezierCurveTo(ip.x + z * 0.6, ip.y - z * 1.4, ip.x + z * 1.6, ip.y - z * 0.2, ip.x, ip.y + z * 0.9)
        ctx.fillStyle = '#ff5b7a'
        ctx.fill()
        ctx.lineWidth = 1.4
        ctx.strokeStyle = INK
        ctx.stroke()
      } else star(ctx, ip.x, ip.y, size * 1.2, '#ffc93c')
      ctx.restore()
    },
    5
  )
}

/**
 * 看书：两手捧着一本摊开的书，书页朝着脸、封面朝着镜头（左右两半张成 V 字，书脊离镜头最近）；
 * 转身时看得到书的厚度和书脊；翻页那一下，一页从右半边翻到左半边，翻起来时从书顶上露出来
 */
function read(s: Scene, u: number): void {
  const a = s.a
  const { R } = a.local
  const [L, Rh] = handsOf(a)
  const gap = Math.hypot(Rh.p[0] - L.p[0], Rh.p[1] - L.p[1], Rh.p[2] - L.p[2])
  const r = (L.r + Rh.r) / 2
  const W = clamp(Math.min(gap + r, R * 1.3 + 20), 90, 340)
  const H = W * 0.56
  const T = Math.max(9, W * 0.055)
  const open = 20
  const c = add(midOf(L, Rh), [0, H * 0.12, 0])
  const yaw = handsYaw(L, Rh)
  for (const sg of [-1, 1]) {
    // 每半本：从书脊往外，外沿往脸那边收（V 字）
    const fHalf = frame3(c, yaw + sg * open, 22)
    const hc = at(fHalf, (sg * W) / 4, 0, 0)
    const f = { ...fHalf, o: hc }
    s.box(f, [W / 4, H / 2, T / 2], '#f3e6c4', { pz: '#d9473f', nz: '#fff8e8' }, {
      layer: 'front',
      deco: {
        // 封面上一道金色的书名条
        pz: () => {
          const q = [at(f, -W * 0.2, H * 0.3, T / 2 + 0.5), at(f, W * 0.2, H * 0.3, T / 2 + 0.5), at(f, W * 0.2, H * 0.17, T / 2 + 0.5), at(f, -W * 0.2, H * 0.17, T / 2 + 0.5)].map((p) => s.P(p))
          const ctx = s.ctx
          ctx.beginPath()
          q.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)))
          ctx.closePath()
          ctx.fillStyle = '#ffd36b'
          ctx.fill()
        }
      }
    })
  }
  // 书脊（离镜头最近的那条棱）
  const fs = frame3(c, yaw, 22)
  s.box({ ...fs, o: at(fs, 0, 0, T * 0.35) }, [T * 0.45, H / 2 + 2, T * 0.45], '#b83a33', {}, { layer: 'front', order: 1 })
  // 翻页：一圈快结束时一页从右半边绕书脊翻到左半边（翻起来那会儿抬高一点，从书顶上露出来）
  const fl = clamp((u - 0.72) / 0.16, 0, 1)
  if (fl > 0 && fl < 1) {
    const phi = open + (180 - 2 * open) * fl
    const lift = Math.sin(Math.PI * fl) * H * 0.3
    const fp = frame3(c, yaw + phi, 22)
    const back = -T * 0.6
    const pts = [at(fp, 0, -H / 2 + lift, back), at(fp, W / 2, -H / 2 + lift * 0.6, back), at(fp, W / 2, H / 2 + lift * 0.6, back), at(fp, 0, H / 2 + lift, back)]
    s.face(pts, '#fffdf6', { layer: 'front', order: -1, twoSided: true, stroke: 1.4 })
  }
}

/** 一张麻将牌（立体的小方块）：正面象牙白 + 一点花色，背面绿色。f 的 +z 是牌背 */
function tile(s: Scene, f: Frame3, w: number, mark: number, order: number): void {
  const h = w * 1.35
  const d = w * 0.72
  const dot0 = ['#d23b3b', '#2c6fd6', '#2f9a4e'][mark % 3] as string
  s.box(f, [w / 2, h / 2, d / 2], '#e9e4d2', { pz: '#3c9a5f', nz: '#fbf6e8', py: '#f4f0e2' }, {
    layer: 'front',
    order,
    stroke: 1.2,
    deco: {
      nz: () => {
        const p = s.P(at(f, 0, 0, -d / 2 - 0.5))
        s.ctx.beginPath()
        s.ctx.arc(p.x, p.y, Math.max(1, s.px(w * 0.22)), 0, TAU)
        s.ctx.fillStyle = dot0
        s.ctx.fill()
      }
    }
  })
}

/** 打麻将：身前一张绿呢小方桌（桌面、桌沿、四条腿都是立体的），桌上靠里一排立着的牌，两只手各捏一张 */
function mahjong(s: Scene, u: number): void {
  const a = s.a
  const { R, bend } = a.local
  const [L, Rh] = handsOf(a)
  const r = (L.r + Rh.r) / 2
  // 桌面在两只手下面一点（手搭在桌沿上）
  const ty = Math.max(40, Math.min(L.p[1], Rh.p[1]) - r * 0.85)
  const W = R * 2.6 + 40
  const D = R * 0.8 + 120
  const T = 16 + R * 0.04
  const zb = R * 0.35
  const zc = zb + D / 2
  const cx = bend(ty)
  // 桌面（绿呢面 + 木头侧面）
  s.box(frame3([cx, ty - T / 2, zc]), [W / 2, T / 2, D / 2], '#a8693a', { py: '#2f8f5a' }, { layer: 'front', order: -3 })
  // 一圈木头桌沿（凸出桌面一点）
  const rail = 9 + R * 0.02
  for (const [x, z, hx, hz] of [
    [0, zb + D - rail / 2, W / 2, rail / 2],
    [-W / 2 + rail / 2, zc, rail / 2, D / 2],
    [W / 2 - rail / 2, zc, rail / 2, D / 2]
  ] as const) {
    s.box(frame3([cx + x, ty + rail * 0.4, z]), [hx, rail * 0.4, hz], '#b8773f', {}, { layer: 'front', order: -2, stroke: 1.2 })
  }
  // 四条桌腿（落到地上）
  const legH = Math.max(4, ty - T)
  const leg = 10 + R * 0.025
  for (const sx of [-1, 1]) {
    for (const z of [zb + leg * 1.5, zb + D - leg * 1.5]) {
      s.box(frame3([cx + sx * (W / 2 - leg * 1.5), legH / 2, z]), [leg, legH / 2, leg], '#8a5530', {}, { layer: 'front', order: -4, stroke: 1.2 })
    }
  }
  // 桌上靠里一排牌（牌面朝着自己 = 镜头看到的是绿色牌背），一张一张轻轻颠
  const tw = Math.max(16, W * 0.062)
  const th = tw * 1.35
  for (let i = 0; i < 7; i += 1) {
    const x = cx + (i - 3) * tw * 1.12
    const bob = Math.max(0, Math.sin(TAU * (u * 2 + i / 7))) * tw * 0.06
    tile(s, frame3([x, ty + th / 2 + bob, zb + D * 0.26]), tw, i, -1)
  }
  // 手里捏着的牌：左手摸到的翻过来看（牌面朝镜头），右手那张推出去（牌背朝镜头）
  const yaw = handsYaw(L, Rh)
  tile(s, frame3(add(L.p, [0, -r * 0.1, r * 0.55]), yaw + 180, -12), tw * 1.05, Math.floor(u * 3), 1)
  tile(s, frame3(add(Rh.p, [0, -r * 0.1, r * 0.55]), yaw, 12), tw * 1.05, 0, 1)
}

/** 一只拳套（球 + 护腕 + 大拇指 + 高光），戴在手上；手转到身子后面去了就画在身后 */
function glove(s: Scene, h: Hand, cx: number, side: -1 | 1): void {
  const rg = h.r * 1.25
  const toBody = unit(sub([cx, h.p[1] - rg * 0.4, 0], h.p))
  const cuffA = s.P(add(h.p, scl(toBody, rg * 0.55)))
  const cuffB = s.P(add(h.p, scl(toBody, rg * 1.15)))
  const c = s.P(h.p)
  const thumb = s.P(add(h.p, [-side * rg * 0.55, rg * 0.05, rg * 0.45]))
  const shine = s.P(add(h.p, [side * rg * 0.22, rg * 0.45, rg * 0.7]))
  const R = s.px(rg)
  s.add(c.z, 'auto', () => {
    const ctx = s.ctx
    // 护腕：顺着小臂（朝身子那边）的一截白色粗条
    ctx.lineCap = 'round'
    ctx.strokeStyle = INK
    ctx.lineWidth = R * 1.05 + 3
    ctx.beginPath()
    ctx.moveTo(cuffA.x, cuffA.y)
    ctx.lineTo(cuffB.x, cuffB.y)
    ctx.stroke()
    ctx.strokeStyle = '#f4f1ea'
    ctx.lineWidth = R * 1.05
    ctx.stroke()
    ctx.beginPath()
    ctx.arc(c.x, c.y, R, 0, TAU)
    ctx.fillStyle = '#e23b3b'
    ctx.fill()
    ctx.lineWidth = 2
    ctx.strokeStyle = INK
    ctx.stroke()
    ctx.beginPath()
    ctx.ellipse(thumb.x, thumb.y, R * 0.38, R * 0.45, side * 0.4, 0, TAU)
    ctx.fillStyle = '#d02f30'
    ctx.fill()
    ctx.lineWidth = 1.6
    ctx.stroke()
    ctx.beginPath()
    ctx.ellipse(shine.x, shine.y, R * 0.32, R * 0.18, -0.4 * side, 0, TAU)
    ctx.fillStyle = 'rgba(255,255,255,0.75)'
    ctx.fill()
  })
}

/** 格斗：两只手套上拳套；打出去的那只（离身子中轴远出一截）前面爆一颗星、后面拖几道速度线 */
function box(s: Scene): void {
  const a = s.a
  const { bend } = a.local
  const [L, Rh] = handsOf(a)
  const cx = bend(a.local.C)
  glove(s, L, cx, -1)
  glove(s, Rh, cx, 1)
  for (const [h, o, sg] of [
    [L, Rh, -1],
    [Rh, L, 1]
  ] as const) {
    if (Math.abs(h.p[0] - cx) - Math.abs(o.p[0] - cx) < 50) continue
    const c = s.P(h.p)
    const tail = s.P(add(h.p, [-sg * h.r * 2, 0, -h.r * 1.2]))
    // 速度线沿着拳头来的方向（画面上）
    let dx = c.x - tail.x
    let dy = c.y - tail.y
    const dl = Math.hypot(dx, dy) || 1
    dx /= dl
    dy /= dl
    const R = s.px(h.r * 1.25)
    s.add(c.z - 1, 'auto', () => {
      const ctx = s.ctx
      star(ctx, c.x + dx * R * 1.3, c.y + dy * R * 1.3 - R * 0.3, R * 0.75, '#ffd23c', sg * 0.3)
      ctx.strokeStyle = INK
      ctx.lineWidth = 1.6
      ctx.lineCap = 'round'
      for (let i = -1; i <= 1; i += 1) {
        const ox = -dy * i * R * 0.45
        const oy = dx * i * R * 0.45
        ctx.beginPath()
        ctx.moveTo(c.x - dx * R * 1.15 + ox, c.y - dy * R * 1.15 + oy)
        ctx.lineTo(c.x - dx * R * 1.9 + ox, c.y - dy * R * 1.9 + oy)
        ctx.stroke()
      }
    })
  }
}

/** 一团烟：灰白的圆（像素） */
function puff(ctx: Ctx, x: number, y: number, r: number, alpha: number): void {
  ctx.save()
  ctx.globalAlpha = alpha
  ctx.beginPath()
  ctx.arc(x, y, r, 0, TAU)
  ctx.fillStyle = '#eef0f4'
  ctx.fill()
  ctx.lineWidth = 2
  ctx.strokeStyle = '#9aa1ad'
  ctx.stroke()
  ctx.restore()
}

/** 打架：身子周围一圈滚滚烟尘（转到后面的在身后、前面的小一点贴着地），脚边扬起小团，金星绕着脑袋转（转到脑后被挡住），「怒」符号 */
function brawl(s: Scene, u: number): void {
  const a = s.a
  const { R, C, top, bend } = a.local
  const cx = bend(C * 0.55)
  const n = 7
  for (let i = 0; i < n; i += 1) {
    // 一圈转过两格：首尾接得上
    const ang = (TAU * (i + u * 2)) / n
    const front = Math.max(0, Math.sin(ang))
    const p = s.P([cx + Math.cos(ang) * R * 1.3, C * (0.55 - 0.3 * front), Math.sin(ang) * R * 0.9])
    const r = s.px(R * 0.4 * (0.85 + 0.25 * Math.sin(3 * ang + TAU * u * 2)) * (1 - 0.55 * front))
    s.add(p.z, 'auto', () => puff(s.ctx, p.x, p.y, r, 0.95))
  }
  for (let i = 0; i < 4; i += 1) {
    const k = (u * 3 + i / 4) % 1
    const p = s.P([cx + (i - 1.5) * R * 0.62 + Math.sin(TAU * k) * 12, k * 40, R * 0.55])
    s.add(p.z, 'front', () => puff(s.ctx, p.x, p.y, s.px(R * 0.2 * (1 - 0.4 * k)), 0.9 * (1 - k * 0.6)), 1)
  }
  const hx = bend(top)
  for (let i = 0; i < 2; i += 1) {
    const ang = TAU * (u * 3 + i * 0.5)
    const p = s.P([hx + Math.cos(ang) * R * 1.05, top - 10, Math.sin(ang) * R * 0.75])
    s.add(p.z, 'auto', () => star(s.ctx, p.x, p.y, s.px(30 + R * 0.04), '#ffd23c', ang), 2)
  }
  // 「怒」符号（四道弯折线拼的十字）
  const q = s.P([hx + R * 0.8, top - R * 0.12, R * 0.35])
  const z = s.px(24 + R * 0.04) * (1 + 0.2 * Math.sin(TAU * u * 6))
  s.add(
    q.z,
    'front',
    () => {
      const ctx = s.ctx
      ctx.strokeStyle = '#e8392f'
      ctx.lineWidth = 2.4
      ctx.lineCap = 'round'
      for (const [dx, dy] of [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1]
      ] as const) {
        ctx.beginPath()
        ctx.moveTo(q.x + dx * z * 0.35, q.y + dy * z)
        ctx.quadraticCurveTo(q.x + dx * z * 0.35, q.y + dy * z * 0.35, q.x + dx * z, q.y + dy * z * 0.35)
        ctx.stroke()
      }
    },
    3
  )
}

/**
 * 洗澡：泡在椭圆的白澡盆里（盆是一圈立体的壁：后半圈的内壁和水面在身后，前半圈的外壁、水面、泡沫在身前，
 * 转身时盆跟着转），盆沿一圈泡沫、水上漂一只小黄鸭，头顶搓出洗发泡沫，泡泡往上飘
 */
function bath(s: Scene, u: number): void {
  const a = s.a
  const { R, C, top, bend } = a.local
  const rim = C * 0.62
  const water = rim - 10 - R * 0.03
  const ax = R * 1.45
  const az = R * 0.85 + 30
  const cx = bend(rim)
  const bot = -12
  const N = 40
  const ring = (y: number, k: number, i: number): V3 => {
    const th = (TAU * i) / N
    return [cx + ax * k * Math.cos(th), y, az * k * Math.sin(th)]
  }
  const rimAt = (i: number): V3 => ring(rim, 1, i)
  const midAt = (i: number): V3 => ring(rim * 0.4, 0.98, i)
  const botAt = (i: number): V3 => ring(bot, 0.86, i)
  const waterAt = (i: number): V3 => ring(water, 0.985, i)
  /** 这一段的外壁朝不朝镜头 */
  const facing: boolean[] = []
  for (let i = 0; i < N; i += 1) {
    const th = (TAU * (i + 0.5)) / N
    const m: V3 = [cx + ax * Math.cos(th), rim * 0.6, az * Math.sin(th)]
    const out = unit([Math.cos(th) / ax, 0, Math.sin(th) / az])
    facing.push(s.P(add(m, scl(out, 20))).z < s.P(m).z)
  }
  for (let i = 0; i < N; i += 1) {
    const j = (i + 1) % N
    const th = (TAU * (i + 0.5)) / N
    const n: V3 = unit([Math.cos(th), 0, Math.sin(th)])
    if (facing[i]) {
      // 外壁（两段：盆沿 → 腰、腰 → 盆底，带一点弧度）
      s.face([rimAt(j), rimAt(i), midAt(i), midAt(j)], '#ffffff', { layer: 'front', order: 1, stroke: 0, twoSided: true, soft: true, n })
      s.face([midAt(j), midAt(i), botAt(i), botAt(j)], '#ffffff', { layer: 'front', order: 1, stroke: 0, twoSided: true, soft: true, n: unit([n[0], -0.5, n[2]]) })
      // 蓝色条纹
      const y0 = rim * 0.5
      const y1 = rim * 0.38
      const k0 = 0.985
      const k1 = 0.975
      s.face([ring(y0, k0, j), ring(y0, k0, i), ring(y1, k1, i), ring(y1, k1, j)], '#9fd3f5', { layer: 'front', order: 2, stroke: 0, twoSided: true, soft: true, n })
    } else {
      // 后半圈：看得到内壁（盆沿到水面那一截）
      s.face([rimAt(i), rimAt(j), waterAt(j), waterAt(i)], '#dfe9f3', { layer: 'back', order: 0, stroke: 0, twoSided: true, soft: true, n: scl(n, -1) })
    }
  }
  const proj = (list: V3[]): Pt[] => list.map((p) => s.P(p))
  const rimPts = proj(Array.from({ length: N }, (_, i) => rimAt(i)))
  const waterPts = proj(Array.from({ length: N }, (_, i) => waterAt(i)))
  const botPts = proj(Array.from({ length: N }, (_, i) => botAt(i)))
  const midPts = proj(Array.from({ length: N }, (_, i) => midAt(i)))
  // 水面整个在身后（身子坐在水里），前半圈的水面再在身前盖一层（盖住水下的身子）
  s.add(
    0,
    'back',
    () => {
      const ctx = s.ctx
      ctx.beginPath()
      waterPts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)))
      ctx.closePath()
      ctx.fillStyle = '#cfe9fb'
      ctx.fill()
      // 后半圈的盆沿描一道
      ctx.beginPath()
      rimPts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)))
      ctx.closePath()
      ctx.lineWidth = 2
      ctx.strokeStyle = INK
      ctx.stroke()
    },
    1
  )
  // 前半圈（外壁朝镜头的那一段，连续的一截）：起点 = 前一段背对镜头的那一段
  let start = facing.findIndex((f, i) => f && !facing[(i - 1 + N) % N])
  if (start < 0) start = 0
  const run: number[] = []
  for (let k = 0; k < N && facing[(start + k) % N]; k += 1) run.push((start + k) % N)
  const ends = run.length ? [run[0] as number, ((run[run.length - 1] as number) + 1) % N] : [0, N / 2]
  const arc = run.length ? [...run, ends[1] as number] : []
  s.add(
    0,
    'front',
    () => {
      const ctx = s.ctx
      if (!arc.length) return
      // 前半圈的水面：盆沿前半弧 + 盆中间那条弦，盖住水下的身子
      const e0 = waterPts[ends[0] as number] as Pt
      ctx.beginPath()
      arc.forEach((i, k) => {
        const p = waterPts[i] as Pt
        if (k) ctx.lineTo(p.x, p.y)
        else ctx.moveTo(p.x, p.y)
      })
      ctx.lineTo(e0.x, e0.y)
      ctx.closePath()
      ctx.fillStyle = 'rgba(207,233,251,0.92)'
      ctx.fill()
    },
    0
  )
  s.add(
    0,
    'front',
    () => {
      const ctx = s.ctx
      if (!arc.length) return
      // 外壁的轮廓：前半圈盆沿 → 一边往下到盆底 → 盆底前半弧 → 另一边上来
      ctx.beginPath()
      arc.forEach((i, k) => {
        const p = rimPts[i] as Pt
        if (k) ctx.lineTo(p.x, p.y)
        else ctx.moveTo(p.x, p.y)
      })
      const last = arc[arc.length - 1] as number
      ctx.lineTo((midPts[last] as Pt).x, (midPts[last] as Pt).y)
      for (let k = arc.length - 1; k >= 0; k -= 1) {
        const p = botPts[arc[k] as number] as Pt
        ctx.lineTo(p.x, p.y)
      }
      const first = arc[0] as number
      ctx.lineTo((midPts[first] as Pt).x, (midPts[first] as Pt).y)
      ctx.closePath()
      ctx.lineWidth = 2.2
      ctx.strokeStyle = INK
      ctx.stroke()
    },
    3
  )
  // 盆脚（四只，后面两只在身后，基本被盆挡住）
  for (const th of [0.22, 0.78, 1.22, 1.78].map((k) => k * Math.PI)) {
    const p = s.P([cx + ax * 0.62 * Math.cos(th), bot - 10, az * 0.62 * Math.sin(th)])
    const r = s.px(ax * 0.07)
    s.add(
      p.z,
      Math.sin(th) > 0 ? 'front' : 'back',
      () => {
        const ctx = s.ctx
        ctx.beginPath()
        ctx.ellipse(p.x, p.y, r, r * 0.6, 0, 0, TAU)
        ctx.fillStyle = '#f0c14b'
        ctx.fill()
        ctx.lineWidth = 1.4
        ctx.strokeStyle = INK
        ctx.stroke()
      },
      -1
    )
  }
  // 盆沿的泡沫：沿着前半圈盆沿一排鼓起来的小球，后半圈也有几团（在身后），跟着时间一胀一缩
  const fr = 14 + R * 0.05
  for (let i = 0; i < 16; i += 1) {
    const th = (TAU * i) / 16 + 0.1
    const r = fr * (1 + 0.25 * Math.sin(TAU * (u * 2 + i * 0.21)))
    s.ball([cx + ax * 0.95 * Math.cos(th), water + fr * 0.4, az * 0.95 * Math.sin(th)], r, '#ffffff', { layer: Math.sin(th) > 0 ? 'front' : 'back', order: Math.sin(th) > 0 ? 4 : 2, stroke: 1.2, strokeStyle: '#b8c8d8' })
  }
  // 身子周围一圈泡沫（水面贴着身子那条线，身前那半圈）
  for (let i = 0; i < 5; i += 1) {
    const th = Math.PI * (0.15 + (i * 0.7) / 4)
    const r = fr * 0.9 * (1 + 0.2 * Math.sin(TAU * (u * 2 + i * 0.4)))
    s.ball([bend(water) + R * 0.85 * Math.cos(th), water + fr * 0.3, R * 0.85 * Math.sin(th)], r, '#ffffff', { layer: 'front', order: 4, stroke: 1.2, strokeStyle: '#b8c8d8' })
  }
  // 小黄鸭（漂在右前方的水面上，一摇一摇）
  {
    const dk = 16 + R * 0.06
    const base: V3 = [cx + ax * 0.6, water + dk * 0.5 + Math.sin(TAU * u * 2) * dk * 0.12, az * 0.45]
    const b = s.P(base)
    const hd = s.P(add(base, [dk * 0.55, dk * 0.75, 0]))
    const bk = s.P(add(base, [dk * 1.05, dk * 0.72, 0]))
    const k = s.px(dk)
    s.add(
      b.z,
      'auto',
      () => {
        const ctx = s.ctx
        ctx.lineWidth = 1.4
        ctx.strokeStyle = INK
        ctx.beginPath()
        ctx.ellipse(b.x, b.y, k, k * 0.7, 0, 0, TAU)
        ctx.fillStyle = '#ffd23c'
        ctx.fill()
        ctx.stroke()
        ctx.beginPath()
        ctx.arc(hd.x, hd.y, k * 0.55, 0, TAU)
        ctx.fill()
        ctx.stroke()
        ctx.beginPath()
        ctx.moveTo(hd.x + k * 0.45, hd.y - k * 0.1)
        ctx.lineTo(bk.x + k * 0.1, bk.y + k * 0.05)
        ctx.lineTo(hd.x + k * 0.45, hd.y + k * 0.18)
        ctx.closePath()
        ctx.fillStyle = '#ff8a3c'
        ctx.fill()
      },
      5
    )
  }
  // 头顶搓出来的洗发泡沫（盖在两只手上，看得出是在洗头）
  for (const h of handsOf(a)) {
    for (let j = 0; j < 3; j += 1) {
      const ang = TAU * (j / 3 + u * 2)
      s.ball(add(h.p, [Math.cos(ang) * h.r * 0.55, h.r * 0.2 + Math.sin(ang) * h.r * 0.35, h.r * 0.3]), h.r * 0.62, '#ffffff', { layer: 'auto', order: 6, stroke: 1.2, strokeStyle: '#b8c8d8' })
    }
  }
  // 往上飘的泡泡（一圈飘两轮，首尾接得上）
  for (let i = 0; i < 4; i += 1) {
    const k = (u * 2 + i / 4) % 1
    const x = cx + (i % 2 === 0 ? -1 : 1) * R * (0.7 + 0.09 * i) + Math.sin(TAU * (k * 1.5 + i)) * 20
    const p = s.P([x, water + k * (top - water + 80), R * 0.4])
    const r = s.px(9 + i * 3 + R * 0.01)
    s.add(
      p.z,
      'front',
      () => {
        const ctx = s.ctx
        ctx.save()
        ctx.globalAlpha = 1 - k * 0.8
        ctx.beginPath()
        ctx.arc(p.x, p.y, r, 0, TAU)
        ctx.fillStyle = 'rgba(190,230,255,0.35)'
        ctx.fill()
        ctx.lineWidth = 1.2
        ctx.strokeStyle = '#7fbde8'
        ctx.stroke()
        ctx.beginPath()
        ctx.arc(p.x - r * 0.33, p.y - r * 0.33, r * 0.33, 0, TAU)
        ctx.fillStyle = '#ffffff'
        ctx.fill()
        ctx.restore()
      },
      7
    )
  }
}

/** 这个动作有没有道具（没有就不用每帧算手的位置） */
export function poseHasProps(pose: BuddyPose): boolean {
  return pose === 'phone' || pose === 'read' || pose === 'mahjong' || pose === 'box' || pose === 'brawl' || pose === 'bath'
}

/**
 * 画道具。layer：back 画在角色后面（先画）、front 画在前面（后画）。
 * ctx 已经平移到这一格的左上角；u = 这一帧在一圈里的进度。
 */
export function paintProps(ctx: Ctx, pose: BuddyPose, layer: Layer, a: FruitBuddyAnchors, u: number): void {
  const s = new Scene(ctx, a)
  switch (pose) {
    case 'phone':
      phone(s, u)
      break
    case 'read':
      read(s, u)
      break
    case 'mahjong':
      mahjong(s, u)
      break
    case 'box':
      box(s)
      break
    case 'brawl':
      brawl(s, u)
      break
    case 'bath':
      bath(s, u)
      break
    default:
      return
  }
  ctx.save()
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'
  s.paint(layer)
  ctx.restore()
}
