/**
 * 风格18「3D 科技金融卡」· 公司与人物（tf-org）：timeline-ruler（FEAT-002 试点）+ FEAT-006 补的 11 张。
 */
import { E, clamp, hash, lerp, mixColor, rgba } from './motionLib/kit'
import { B, C, I, R, Sel, T } from './fxWgKit'
import { TF_LOGOS, TF_LOGO_OPTIONS } from './fxEb7TfLogo'
import { c01, chain, ensureContrast, gridTex, fmtDate, headText, label, mApply, mRotAt, mRx, mRy, mRz, mS, mT, slab, txt, type Mat, type TfCard, type Tx, type V3 } from './fxEb7TfKit'
import { acc2Bar, dk, flat, logoCn, logoId, orb, tile, tileBg, wrap } from './fxEb7TfB6'

// ── timeline-ruler 3D 时间刻度尺 ─────────────────────────────────────

function timelineRuler(x: Tx): void {
  const { fw, fh, sc, pal, root } = x
  let from = Math.round(x.n('from', 1990))
  let to = Math.round(x.n('to', 2026))
  if (to < from) [from, to] = [to, from]
  if (to - from < 2) to = from + 2
  const year = clamp(Math.round(x.n('year', 1999)), from, to)
  const rollSec = clamp(x.n('rollSec', 1.6), 0.2, 5)
  const ticks = Math.round(clamp(x.n('ticks', 5), 1, 50))
  const title = x.s('title', '1999').trim() || String(year)
  const event = x.s('event', '上市 + GeForce 256')
  const rulerW = fw * 0.98
  const rulerH = Math.min(fh * 0.3, fw * 0.2)
  const rulerD = rulerH * 0.4
  const rY = fh / 2 - rulerH / 2
  const span = clamp(Math.round((to - from) / 2.5), 6, 14)
  const ppy = rulerW / span
  const kRoll = x.k(0.2, rollSec, E.io3)
  const cur = lerp(from, year, kRoll)
  const mRuler: Mat = chain(root, mT(0, rY, 0), mRy(-8))
  // 尺子：正面贴刻度（随游标滚动），上面一条起止年的进度条
  sc.box(mRuler, 0, 0, 0, rulerW, rulerH, rulerD, {
    fill: pal.dark ? '#1B2A44' : '#C4CCD8',
    top: { fill: pal.dark ? '#26395A' : '#E4E9F0' },
    front: {
      texBg: pal.solid,
      under: { c0: pal.face0, c1: pal.face1, sheen: pal.dark ? 0.06 : 0.25 },
      tex: (g, w, h) => {
        // 进度条（起止年）
        const pad = w * 0.02
        const barY = h * 0.2
        const fs = h * 0.2
        const lw0 = txt(g, String(from), pad, barY, { size: fs, weight: 700, fam: 'num', color: pal.mute })
        const lw1 = txt(g, String(to), w - pad, barY, { size: fs, weight: 700, fam: 'num', color: pal.mute, align: 'right' })
        const bx0 = pad + lw0 + fs * 0.6
        const bx1 = w - pad - lw1 - fs * 0.6
        g.fillStyle = pal.chip
        g.fillRect(bx0, barY - h * 0.025, bx1 - bx0, h * 0.05)
        const p = (cur - from) / (to - from)
        g.fillStyle = pal.acc2
        g.fillRect(bx0, barY - h * 0.025, (bx1 - bx0) * p, h * 0.05)
        g.beginPath()
        g.arc(bx0 + (bx1 - bx0) * p, barY, h * 0.06, 0, Math.PI * 2)
        g.fill()
        // 刻度：每年一小格，每 ticks 年一个年份
        const base = h * 0.98
        g.strokeStyle = pal.dark ? 'rgba(255,255,255,0.55)' : 'rgba(14,23,38,0.55)'
        g.lineWidth = Math.max(1, w * 0.002)
        const y0 = Math.floor(cur - span / 2) - 1
        const ls = h * 0.24
        // 年份字之间至少留出一个字宽：刻度太密时隔几个标一个（「每隔几年」的整数倍）
        const every = ticks * Math.max(1, Math.ceil((ls * 2.9) / Math.max(1, ppy * ticks)))
        const landed = kRoll > 0.98
        for (let Y = y0; Y <= y0 + span + 2; Y += 1) {
          if (Y < from || Y > to) continue
          const tx = w / 2 + (Y - cur) * ppy
          if (tx < -ppy || tx > w + ppy) continue
          const isYear = Y === year && landed
          const major = (Y - from) % every === 0
          g.beginPath()
          g.moveTo(tx, base)
          g.lineTo(tx, base - h * (major || isYear ? 0.3 : (Y - from) % ticks === 0 ? 0.2 : 0.12))
          g.stroke()
          // 停住后目标年份要标出来，挨得太近的普通年份让开
          const crowd = landed && Y !== year && Math.abs(Y - year) * ppy < ls * 2.9
          if ((major && !crowd) || isYear) txt(g, String(Y), tx, h * 0.5, { size: ls, weight: isYear ? 900 : 600, fam: 'num', color: isYear ? pal.accInk : pal.sub, align: 'center' })
        }
      }
    },
    layer: 1
  })
  // 游标：尺子正中上方一个小块 + 指针
  const curH = rulerH * 0.32
  sc.box(mRuler, 0, -rulerH / 2 - curH / 2, -rulerD * 0.2, rulerH * 0.42, curH, rulerD * 0.6, { fill: pal.acc2, top: { fill: pal.acc2, flat: true }, layer: 2 })
  sc.line(mRuler, [[0, -rulerH / 2, -rulerD / 2 - 1], [0, -rulerH * 0.16, -rulerD / 2 - 1]], pal.acc2, Math.max(2, rulerH * 0.03), { layer: 2, glow: 12 * x.U })
  sc.line(mRuler, [[0, rulerH * 0.2, -rulerD / 2 - 1], [0, rulerH * 0.48, -rulerD / 2 - 1]], pal.acc2, Math.max(2, rulerH * 0.03), { layer: 2, glow: 12 * x.U })
  // 年份牌：游标停下后从尺子上翻起
  const kFlip = x.k(0.2 + rollSec + 0.1, 0.6, E.outBack)
  if (kFlip > 0.001) {
    const plateH = Math.max(fh - rulerH - curH - fh * 0.06, fh * 0.3)
    const plateW = Math.min(fw * 0.78, plateH * 2.6)
    const bottom = rY - rulerH / 2 - curH - fh * 0.02
    const mPlate: Mat = chain(root, mRotAt(0, bottom, 0, 90 * (1 - kFlip), 0), mT(0, bottom - plateH / 2, 0))
    slab(x, mPlate, plateW, plateH, (g, w, h) => {
      const pad = Math.min(w, h) * 0.08
      const big = Math.min(h * 0.46, w * 0.22)
      const tw = txt(g, title, w / 2, pad + big * 0.55, { size: big, weight: 900, fam: 'num', color: pal.ink, align: 'center', maxW: w - pad * 2 })
      g.fillStyle = pal.acc
      g.fillRect(w / 2 - Math.min(tw, w * 0.5) / 2, pad + big * 1.12, Math.min(tw, w * 0.5), Math.max(2, big * 0.05))
      txt(g, event, w / 2, Math.min(h - pad - big * 0.2, pad + big * 1.55), { size: Math.max(big * 0.34, h * 0.13), weight: 700, color: pal.accInk, align: 'center', maxW: w - pad * 2 })
    }, { shadow: x.n('shadow', 0.6) * kFlip })
  }
  // 起点前：尺子上方的提示线（滚动中）
  if (kRoll < 1) sc.line(mRuler, [[-rulerW * 0.3, -rulerH * 0.7, -rulerD], [rulerW * 0.3, -rulerH * 0.7, -rulerD]], rgba(pal.acc, 0.5 * (1 - kRoll)), 2, { layer: 2, noFit: true })
}

// ── 公司与人物（FEAT-006 补的 11 张）共用 ────────────────────────────

/** 下拉用的 logo 表（去掉「自己的图」：这几张卡没有图片位） */
const LOGO_PICK: Array<[string, string]> = TF_LOGO_OPTIONS.filter(([id]) => id !== 'custom')

const headSlab = (x: Tx, title: string, hh: number, o: { sub?: string; logo?: boolean } = {}): void => {
  slab(x, chain(x.root, mT(0, -x.fh / 2 + hh / 2, 0)), x.fw, hh, (g, w, h) => {
    acc2Bar(x, g, w, h)
    headText(x, g, w, h, title, { sub: o.sub, logo: o.logo, size: Math.min(h * (o.sub ? 0.3 : 0.4), w * 0.065) })
  })
}

/** 卡背花纹（翻过来之前看到的那面） */
const backPat = (x: Tx): ((g: CanvasRenderingContext2D, w: number, h: number) => void) => (g, w, h) => {
  g.fillStyle = dk(x, '#0B1424', '#D5DCE6')
  g.fillRect(0, 0, w, h)
  g.strokeStyle = rgba(x.pal.acc, 0.35)
  g.lineWidth = Math.max(1, Math.min(w, h) * 0.02)
  for (let i = -h; i < w; i += Math.min(w, h) * 0.18) {
    g.beginPath()
    g.moveTo(i, h)
    g.lineTo(i + h, 0)
    g.stroke()
  }
}

// ── logo-wall logo 墙翻转点亮 ────────────────────────────────────────

function logoWall(x: Tx): void {
  const { fw, fh, sc, pal, root } = x
  const ids = flat(x, 'logos', 'apple,google,meta,nvidia,intel,amd').slice(0, 18)
  if (!ids.length) return
  const focus = new Set(flat(x, 'focus', 'meta').map((s) => s.toLowerCase()))
  const cols = Math.round(clamp(x.n('cols', 3), 2, 6))
  const flipSec = clamp(x.n('flipSec', 0.5), 0.1, 2)
  const wave = x.s('wave', 'lr')
  const lift = clamp(x.n('focusLift', 0.5), 0, 1)
  const headH = Math.min(fh * 0.2, fw * 0.14)
  headSlab(x, x.s('title', '湾区巨头'), headH)
  const n = ids.length
  const c = Math.min(cols, n)
  const rows = Math.ceil(n / c)
  const top = -fh / 2 + headH + fh * 0.05
  const cellW = (fw * 0.96) / c
  const cellH = Math.min((fh / 2 - top - fh * 0.02) / rows, cellW * 0.72)
  const tw = cellW * 0.9
  const th = cellH * 0.86
  const td = Math.min(tw, th) * 0.22
  const tEnd = 0.3 + 0.9 + flipSec
  const wallH = cellH * rows
  sc.shadow(root, [[-fw * 0.48, top, td], [fw * 0.48, top, td], [fw * 0.48, top + wallH, td], [-fw * 0.48, top + wallH, td]], clamp(x.n('shadow', 0.6), 0, 1.2) * 0.45, Math.min(fw, wallH) * 0.08, Math.min(fw, wallH) * 0.07)
  ids.forEach((raw, i) => {
    const r = Math.floor(i / c)
    const ci = i % c
    const inRow = Math.min(c, n - r * c)
    const cx = (ci - (inRow - 1) / 2) * cellW
    const cy = top + cellH * (r + 0.5)
    const ord = wave === 'rl' ? (c - 1 - ci) / Math.max(1, c - 1) : wave === 'center' ? Math.hypot(ci - (c - 1) / 2, r - (rows - 1) / 2) / Math.max(1, Math.hypot(c / 2, rows / 2)) : wave === 'random' ? hash(i, 3) : ci / Math.max(1, c - 1)
    const k = x.k(0.3 + ord * 0.9 + (r * 0.08), flipSec, E.io3)
    const id = logoId(raw)
    const on = focus.has(raw.toLowerCase()) ? x.k(tEnd + 0.1, 0.45, E.outBack) : 0
    const face = mixColor(tileBg(x), pal.acc, on * 0.18)
    const m: Mat = chain(root, mT(cx, cy, -lift * td * 3 * on), mRy(180 * (1 - k)))
    sc.box(m, 0, 0, 0, tw, th, td, {
      fill: dk(x, '#22324F', '#C3CAD6'),
      layer: 1 + (on > 0 ? 1 : 0),
      back: { tex: backPat(x), texBg: dk(x, '#0B1424', '#D5DCE6') },
      front: {
        texBg: face,
        tex: (g, w, h) => {
          g.fillStyle = face
          g.fillRect(0, 0, w, h)
          if (id) x.logo(g, w / 2, h * 0.42, h * 0.4, { id, align: 'center', maxW: w * 0.78 })
          txt(g, id ? logoCn(id) : raw, w / 2, id ? h * 0.8 : h / 2, { size: h * (id ? 0.15 : 0.24), weight: 700, color: on > 0.5 ? pal.accInk : pal.sub, align: 'center', maxW: w * 0.9, bg: face })
        },
        glow: on > 0.01 ? pal.acc : undefined,
        glowA: on,
        glowBlur: 22 * x.U,
        edge: on > 0.01 ? pal.acc : undefined,
        edgeW: 2 * x.U
      }
    })
  })
}

// ── logo-cube logo 立方体 ────────────────────────────────────────────

function logoCube(x: Tx): void {
  const { fw, fh, sc, pal, root } = x
  const ids = flat(x, 'logos', 'intel,amd,nvidia,tsmc').slice(0, 4)
  while (ids.length < 4) ids.push(ids[ids.length - 1] ?? 'none')
  const want = x.s('face', 'intel').trim().toLowerCase()
  let idx = ids.findIndex((s) => s.toLowerCase() === want)
  if (idx < 0 && logoId(want)) ids[0] = want
  idx = Math.max(0, idx)
  const turns = clamp(x.n('spinTurns', 1), 0, 4)
  const settle = clamp(x.n('settleSec', 1.4), 0.3, 4)
  const edgeGlow = clamp(x.n('edgeGlow', 0.6), 0, 1)
  const capH = Math.min(fh * 0.26, fw * 0.3)
  const s = Math.min(fw * 0.62, fh - capH - fh * 0.12, fh * 0.6)
  const h = s / 2
  const cyC = -fh / 2 + s * 0.62
  const k = x.k(0.2, settle, E.out3)
  const ang = -90 * idx - 360 * turns * (1 - k)
  const lit = x.k(0.2 + settle, 0.4)
  const m: Mat = chain(root, mT(0, cyC, 0), mRx(14), mRy(ang))
  const depth = mApply(m, [0, 0, 0])[2]
  const faces: Array<{ pts: V3[]; n: V3; id: string; i: number }> = [
    { pts: [[-h, -h, -h], [h, -h, -h], [h, h, -h], [-h, h, -h]], n: [0, 0, -1], id: ids[0], i: 0 },
    { pts: [[h, -h, -h], [h, -h, h], [h, h, h], [h, h, -h]], n: [1, 0, 0], id: ids[1], i: 1 },
    { pts: [[h, -h, h], [-h, -h, h], [-h, h, h], [h, h, h]], n: [0, 0, 1], id: ids[2], i: 2 },
    { pts: [[-h, -h, h], [-h, -h, -h], [-h, h, -h], [-h, h, h]], n: [-1, 0, 0], id: ids[3], i: 3 }
  ]
  for (const f of faces) {
    const id = logoId(f.id)
    const hot = f.i === idx ? lit : 0
    const face = mixColor(tileBg(x), pal.acc, hot * 0.15)
    sc.face(m, f.pts, f.n, {
      texBg: face, tw: s, th: s, layer: 1, cull: true,
      tex: (g, w, hh) => {
        g.fillStyle = face
        g.fillRect(0, 0, w, hh)
        g.strokeStyle = rgba(pal.acc, 0.3 + hot * 0.6)
        g.lineWidth = Math.max(2, w * 0.012)
        g.strokeRect(w * 0.04, hh * 0.04, w * 0.92, hh * 0.92)
        if (id) x.logo(g, w / 2, hh * 0.46, hh * 0.3, { id, align: 'center', maxW: w * 0.74 })
        txt(g, id ? logoCn(id) : f.id, w / 2, hh * 0.8, { size: hh * 0.1, weight: 800, color: hot > 0.5 ? pal.accInk : pal.sub, align: 'center', maxW: w * 0.86, bg: face })
      }
    }, { depth, sub: f.i * 0.01 })
  }
  sc.face(m, [[-h, -h, h], [h, -h, h], [h, -h, -h], [-h, -h, -h]], [0, -1, 0], { fill: dk(x, '#22324F', '#C3CAD6'), layer: 1 }, { depth, sub: 0.05 })
  if (edgeGlow > 0.01) {
    const E8: V3[][] = [
      [[-h, -h, -h], [h, -h, -h], [h, -h, h], [-h, -h, h], [-h, -h, -h]],
      [[-h, h, -h], [h, h, -h], [h, h, h], [-h, h, h], [-h, h, -h]],
      [[-h, -h, -h], [-h, h, -h]], [[h, -h, -h], [h, h, -h]], [[h, -h, h], [h, h, h]], [[-h, -h, h], [-h, h, h]]
    ]
    for (const e of E8) sc.line(m, e, rgba(pal.acc, 0.5 + 0.5 * edgeGlow), Math.max(1.5, 2.5 * x.U), { layer: 2, glow: 18 * x.U * edgeGlow, alpha: edgeGlow })
  }
  const kc = x.k(0.2 + settle * 0.8, 0.45, E.outBack)
  if (kc > 0.01) {
    const cw = Math.min(fw * 0.96, fh * 1.4)
    slab(x, chain(root, mT(0, fh / 2 - capH / 2, -fh * 0.03), mRotAt(0, capH / 2, 0, 70 * (1 - kc), 0)), cw, capH, (g, w, hh) => {
      acc2Bar(x, g, w, hh)
      txt(g, x.s('title', '英特尔 · 1968'), w / 2, hh * 0.38, { size: hh * 0.34, weight: 900, color: pal.ink, align: 'center', maxW: w * 0.92 })
      txt(g, x.s('sub', '诺伊斯和摩尔创立'), w / 2, hh * 0.76, { size: hh * 0.2, weight: 600, color: pal.sub, align: 'center', maxW: w * 0.92 })
    }, { layer: 3 })
  }
}

// ── hq-map 湾区 3D 斜视地图 ──────────────────────────────────────────

/**
 * 地图板 0..1 坐标：按真实经纬度线性换算（2026-12-01 改，原来是手摆的示意位置）。
 * 板子框住 西经 122.55°–121.80°、北纬 37.90°–37.20°（u = 经度、v = 纬度，北在上）；板子比真实地形宽，
 * 东西方向拉宽了约 1.6 倍，南北次序、东西次序和相对远近都对。挨得近的城市（门洛帕克 / 帕洛阿尔托）靠立牌错开。
 * 海岸线 / 海湾轮廓按同一套换算描的大致轮廓（旧金山湾到南端阿尔维索、太平洋海岸到半月湾以南）。
 * 第三项是默认 logo（总部在那里的公司）。
 */
const BAY_LON: [number, number] = [-122.55, -121.8]
const BAY_LAT: [number, number] = [37.9, 37.2]
const bayUV = (lat: number, lon: number): [number, number] => [(lon - BAY_LON[0]) / (BAY_LON[1] - BAY_LON[0]), (BAY_LAT[0] - lat) / (BAY_LAT[0] - BAY_LAT[1])]
const BAY_GEO: Record<string, [number, number, string]> = {
  旧金山: [37.7749, -122.4194, 'openai'],
  伯克利: [37.8716, -122.2727, ''],
  奥克兰: [37.8044, -122.2712, ''],
  圣马特奥: [37.563, -122.3255, ''],
  雷德伍德城: [37.4852, -122.2364, 'oracle'],
  门洛帕克: [37.453, -122.1817, 'meta'],
  帕洛阿尔托: [37.4419, -122.143, 'hp'],
  山景城: [37.3861, -122.0839, 'google'],
  桑尼维尔: [37.3688, -122.0363, ''],
  库比蒂诺: [37.323, -122.0322, 'apple'],
  圣克拉拉: [37.3541, -121.9552, 'nvidia'],
  圣何塞: [37.3382, -121.8863, 'cisco'],
  弗里蒙特: [37.5485, -121.9886, ''],
  洛斯加托斯: [37.2358, -121.9624, 'netflix']
}
const BAY_CITY: Record<string, [number, number, string]> = Object.fromEntries(Object.entries(BAY_GEO).map(([k, [la, lo, logo]]): [string, [number, number, string]] => {
  const [u, v] = bayUV(la, lo)
  return [k, [u, v, logo]]
})
)
/** 旧金山湾：从北边界（里士满以北）沿索萨利托 → 金门海峡 → 旧金山东岸 → 半岛湾岸 → 阿尔维索 → 东岸（弗里蒙特、海沃德、奥克兰、伯克利）回到北边界 */
const BAY_WATER: Array<[number, number]> = [
  [0.133, 0], [0.093, 0.057], [0.03, 0.1], [0.04, 0.125], [0.107, 0.129], [0.213, 0.157], [0.227, 0.3], [0.227, 0.4], [0.333, 0.471], [0.453, 0.557],
  [0.587, 0.629], [0.7, 0.66], [0.773, 0.671], [0.7, 0.58], [0.667, 0.529], [0.533, 0.371], [0.467, 0.286], [0.36, 0.171], [0.32, 0.043], [0.293, 0]
]
/** 太平洋：马林岬角 → 旧金山西海岸 → 帕西菲卡 → 半月湾 → 往南 */
const BAY_OCEAN: Array<[number, number]> = [[0, 0], [0.03, 0], [0.03, 0.1], [0.05, 0.15], [0.053, 0.25], [0.08, 0.4], [0.16, 0.63], [0.2, 0.8], [0.23, 0.95], [0.24, 1], [0, 1]]
function hqMap(x: Tx): void {
  const { fw, fh, sc, pal, root } = x
  const pins = x.list('pins', '旧金山,门洛帕克,帕洛阿尔托,山景城,库比蒂诺,圣克拉拉,圣何塞').flat().map((s) => s.trim()).filter(Boolean)
  // 「城市,logo」也认：logo id 跟在城市后面
  const list: Array<{ name: string; logo: string }> = []
  for (const p of pins) {
    if (logoId(p) && list.length && !list[list.length - 1].logo) list[list.length - 1].logo = logoId(p)
    else list.push({ name: p, logo: '' })
  }
  const focus = x.s('focus', '圣克拉拉').trim()
  const tilt = clamp(x.n('mapTilt', 40), 20, 75)
  const pinK = clamp(x.n('pinH', 0.5), 0.1, 1)
  const riseSec = clamp(x.n('riseSec', 0.35), 0.1, 1.5)
  const coast = x.b('coast', true)
  const cityLogo = x.b('cityLogo', true)
  const headH = Math.min(fh * 0.18, fw * 0.12)
  headSlab(x, x.s('title', '硅谷在哪'), headH)
  const mw = fw * 0.94
  const mh = Math.min(((fh - headH) * 0.9) / Math.cos((tilt * Math.PI) / 180), mw * 0.78)
  const kT = x.k(0.1, 0.6, E.out3)
  const tl = tilt * kT
  const mMapL: Mat = chain(mT(0, fh / 2 - mh * 0.5 * Math.cos((tl * Math.PI) / 180) - fh * 0.02, 0), mRx(tl))
  const mMap: Mat = chain(root, mMapL)
  const land = dk(x, '#15233A', '#E4E9F0')
  const water = dk(x, '#0A2A44', '#BFD9EE')
  sc.box(mMap, 0, 0, mh * 0.01, mw, mh, mh * 0.02, {
    fill: dk(x, '#22324F', '#C3CAD6'),
    front: {
      texBg: land,
      tex: (g, w, h) => {
        g.fillStyle = land
        g.fillRect(0, 0, w, h)
        g.strokeStyle = rgba(pal.acc, 0.12)
        g.lineWidth = Math.max(1, w * 0.0015)
        for (let i = 1; i < 12; i += 1) {
          g.beginPath()
          g.moveTo((w * i) / 12, 0)
          g.lineTo((w * i) / 12, h)
          g.stroke()
          g.beginPath()
          g.moveTo(0, (h * i) / 12)
          g.lineTo(w, (h * i) / 12)
          g.stroke()
        }
        if (!coast) return
        for (const poly of [BAY_OCEAN, BAY_WATER]) {
          g.beginPath()
          poly.forEach(([u, v], i) => (i ? g.lineTo(u * w, v * h) : g.moveTo(u * w, v * h)))
          g.closePath()
          g.fillStyle = water
          g.fill()
          g.strokeStyle = rgba(pal.acc, 0.7)
          g.lineWidth = Math.max(1.5, w * 0.004)
          g.stroke()
        }
      }
    },
    layer: 1
  })
  const fs = Math.min(fh * 0.065, fw * 0.04)
  // 先按升到顶的位置给每个立牌排好不重叠的高度（挨着的往上让），再按时间画
  const lh = fs * 1.5
  const items = list.slice(0, 12).map((p, i) => {
    const known = BAY_CITY[p.name]
    const u = known ? known[0] : 0.2 + (0.6 * i) / Math.max(1, list.length - 1)
    const v = known ? known[1] : 0.5
    const logo = cityLogo ? p.logo || (known ? known[2] : '') : ''
    const ph1 = mh * pinK * (0.14 + 0.2 * (i % 3))
    const px = (u - 0.5) * mw
    const py = (v - 0.5) * mh
    const tip = mApply(mMapL, [px, py, -ph1])
    // 字标 logo（OpenAI、Google 这种横着长的）比方块图标宽，立牌按它画出来的宽度留够，城市名不被截成「旧…」
    const lg = logo ? TF_LOGOS[logo] : undefined
    const logoW = lg ? Math.min(lh * 1.8, lh * 0.56 * (lg.text ? 4 : (lg.vb[2] ?? 1) / Math.max(1e-6, lg.vb[3] ?? 1))) : 0
    const nameW = Math.max(2, Array.from(p.name).length) * lh * 0.5 * 1.1
    const lw0 = Math.max(fs * (Math.max(2, p.name.length) * 1.05 + (logo ? 2.4 : 0.9)), lh * 0.25 + (logo ? logoW + lh * 0.2 : 0) + nameW + lh * 0.3)
    const lw = lw0 * (p.name === focus ? 1.3 : 1)
    return { p, i, logo, ph1, px, py, tip, lw, lx: tip[0], ly: tip[1] - lh * 0.6 }
  })
  const placed: Array<{ x0: number; x1: number; y0: number; y1: number }> = []
  for (const it of items.slice().sort((a, b) => b.tip[1] - a.tip[1])) {
    // 候选：正上方 / 靠左 / 靠右，都挤就往上一格再试
    const free = (cx: number, y: number): boolean => {
      const x0 = cx - it.lw / 2
      const x1 = cx + it.lw / 2
      return x0 >= -fw / 2 && x1 <= fw / 2 && !placed.some((r) => x0 < r.x1 + fs * 0.15 && x1 > r.x0 - fs * 0.15 && y - lh / 2 < r.y1 && y + lh / 2 > r.y0)
    }
    let best: [number, number] = [clamp(it.tip[0], -fw / 2 + it.lw / 2, fw / 2 - it.lw / 2), it.ly]
    search: for (let row = 0; row < 6; row += 1) {
      const y = it.ly - row * lh * 1.08
      for (const dx of [0, -it.lw / 2 + fs * 0.3, it.lw / 2 - fs * 0.3]) {
        if (free(it.tip[0] + dx, y)) {
          best = [it.tip[0] + dx, y]
          break search
        }
      }
    }
    it.lx = best[0]
    it.ly = best[1]
    placed.push({ x0: best[0] - it.lw / 2, x1: best[0] + it.lw / 2, y0: best[1] - lh / 2, y1: best[1] + lh / 2 })
  }
  for (const it of items) {
    const { p, i, logo } = it
    const k = x.k(0.6 + i * riseSec * 0.6, riseSec, E.outBack)
    if (k <= 0.005) continue
    const hot = p.name === focus ? x.k(0.6 + list.length * riseSec * 0.6 + 0.1, 0.4, E.outBack) : 0
    const ph = it.ph1 * k
    const col = hot > 0 ? pal.acc2 : pal.acc
    sc.box(mMap, it.px, it.py, -ph / 2, fs * 0.35, fs * 0.35, ph, { fill: mixColor(col, '#000000', 0.25), front: { fill: col, flat: true }, layer: 2 })
    orb(x, mMap, [it.px, it.py, -1], fs * 0.3, col, { layer: 2, glow: 0.6 })
    const tip = mApply(mMapL, [it.px, it.py, -ph])
    const ly = lerp(tip[1] - lh * 0.6, it.ly, k)
    const lx = lerp(tip[0], it.lx, k)
    if (ly < tip[1] - lh * 0.6 - 1) sc.line(root, [[tip[0], tip[1], tip[2] - 2], [tip[0], ly + lh / 2, tip[2] - 2]], rgba(col, 0.8), Math.max(1.5, 2 * x.U), { layer: 3 })
    const s = (1 + 0.3 * hot) * k
    const lw = it.lw / (p.name === focus ? 1.3 : 1)
    const face = hot > 0.01 ? mixColor(pal.acc2, '#000000', 0.45) : tileBg(x)
    tile(x, chain(root, mT(lx, ly, tip[2] - 2), mS(Math.max(0.01, s))), 0, 0, 0, lw, lh, fs * 0.3, {
      col, face, layer: 3 + (hot > 0 ? 2 : 0), glow: hot, glowCol: pal.acc2,
      paint: (g, w, h) => {
        let lx = h * 0.25
        if (logo) lx += x.logo(g, lx, h / 2, h * 0.56, { id: logo, align: 'left', maxW: h * 1.8 }) + h * 0.2
        txt(g, p.name, (lx + w - h * 0.2) / 2, h / 2, { size: h * 0.5, weight: 800, color: hot > 0.5 ? '#FFFFFF' : pal.ink, align: 'center', maxW: w - lx - h * 0.2, bg: face })
      }
    })
  }
}

// ── founder-card 人物卡 ──────────────────────────────────────────────

function founderCard(x: Tx): void {
  const { fw, fh, pal, root } = x
  const names = flat(x, 'names', '黄仁勋,克里斯·马拉科夫斯基,柯蒂斯·普里姆').slice(0, 4)
  if (!names.length) names.push('？')
  const n = names.length
  const fan = clamp(x.n('fan', 6), 0, 20)
  const round = x.s('photoShape', 'circle') === 'circle'
  const role = x.s('role', '1993 · 英伟达联合创始人')
  const stampText = x.s('stampText', '创始人')
  const headH = Math.min(fh * 0.16, fw * 0.12)
  headSlab(x, x.s('title', '三位创始人'), headH)
  const top = -fh / 2 + headH + fh * 0.04
  const avail = fh / 2 - top - fh * 0.02
  const cw = Math.min((fw * 0.96) / n * 0.9, avail * 0.7)
  const ch = Math.min(avail, cw * 1.45)
  const slot = Math.min((fw * 0.96) / n, cw * 1.08)
  const pics = ['photo1', 'photo2', 'photo3', 'photo4'].map((k) => x.pic(k))
  names.forEach((name, i) => {
    const t0 = 0.3 + i * 0.25
    const k = x.k(t0, 0.6, E.outBack)
    const rel = i - (n - 1) / 2
    const cx = rel * slot
    const cy = top + avail / 2 + Math.abs(rel) * ch * 0.04 * (fan / 6)
    const m: Mat = chain(root, mT(cx, cy, Math.abs(rel) * cw * 0.05), mRotAt(0, ch * 0.6, 0, 0, 0, rel * fan), mRy(180 * (1 - k)))
    const shown = Math.floor(Array.from(name).length * x.k(t0 + 0.55, 0.5, E.lin))
    const img = pics[i]
    slab(x, m, cw, ch, (g, w, h) => {
      acc2Bar(x, g, w, h)
      const pr = w * 0.34
      const pcx = w / 2
      const pcy = h * 0.34
      g.save()
      g.beginPath()
      if (round) g.arc(pcx, pcy, pr, 0, Math.PI * 2)
      else g.rect(pcx - pr, pcy - pr, pr * 2, pr * 2)
      g.clip()
      if (img) {
        const iw = Number((img as { width?: number }).width ?? 1)
        const ih = Number((img as { height?: number }).height ?? 1)
        const sc2 = Math.max((pr * 2) / iw, (pr * 2) / ih)
        g.drawImage(img, pcx - (iw * sc2) / 2, pcy - (ih * sc2) / 2, iw * sc2, ih * sc2)
      } else {
        // 没给照片：剪影 + 名字首字
        g.fillStyle = mixColor(pal.acc2, dk(x, '#0B1424', '#FFFFFF'), 0.55)
        g.fillRect(pcx - pr, pcy - pr, pr * 2, pr * 2)
        g.fillStyle = mixColor(pal.acc2, '#000000', 0.25)
        g.beginPath()
        g.arc(pcx, pcy - pr * 0.18, pr * 0.42, 0, Math.PI * 2)
        g.fill()
        g.beginPath()
        g.ellipse(pcx, pcy + pr * 0.95, pr * 0.85, pr * 0.62, 0, 0, Math.PI * 2)
        g.fill()
        txt(g, Array.from(name)[0] ?? '', pcx, pcy - pr * 0.18, { size: pr * 0.5, weight: 900, color: '#FFFFFF', align: 'center', bg: mixColor(pal.acc2, '#000000', 0.25) })
      }
      g.restore()
      g.strokeStyle = pal.acc
      g.lineWidth = Math.max(2, w * 0.015)
      g.beginPath()
      if (round) g.arc(pcx, pcy, pr, 0, Math.PI * 2)
      else g.rect(pcx - pr, pcy - pr, pr * 2, pr * 2)
      g.stroke()
      txt(g, Array.from(name).slice(0, shown).join(''), w / 2, h * 0.73, { size: Math.min(h * 0.09, w * 0.13), weight: 900, color: pal.ink, align: 'center', maxW: w * 0.92 })
      const rs = Math.min(h * 0.06, w * 0.09)
      let rl = wrap(g, role, rs, 600, w * 0.9, 2)
      // 第二行只剩一两个字：在中间附近重新断（优先「 · 」/ 空格 / 逗号后面，没有就按字数对半）
      if (rl.length === 2 && Array.from(rl[1].replace(/[\s\p{P}…]/gu, '')).length <= 2) {
        const cs = Array.from(role.trim())
        const mid = cs.length / 2
        let cut = -1
        cs.forEach((ch, i) => {
          if (i > 0 && i < cs.length - 1 && /[·\s,，、]/.test(ch) && Math.abs(i + 1 - mid) <= cs.length * 0.15 && (cut < 0 || Math.abs(i + 1 - mid) < Math.abs(cut - mid))) cut = i + 1
        })
        if (cut < 0) cut = Math.ceil(mid)
        rl = [cs.slice(0, cut).join('').trim(), cs.slice(cut).join('').trim()].filter(Boolean)
      }
      // 两行时整块往上提：第二行别压到卡底的色条（色条从 h − 1.6×色条高 开始）
      rl.forEach((l, j) => txt(g, l, w / 2, h * (rl.length > 1 ? 0.825 : 0.88) + j * rs * 1.15, { size: rs, weight: 600, color: pal.sub, align: 'center', maxW: w * 0.94 }))
      x.logo(g, w - w * 0.08, h * 0.06, h * 0.05, { align: 'right', maxW: w * 0.4 })
    }, { backTex: backPat(x) })
  })
  // 头衔章：最后一张翻完后盖上
  const kS = x.k(0.3 + n * 0.25 + 0.6, 0.35, E.outBack)
  if (stampText && kS > 0.01) {
    const sr = Math.min(cw * 0.36, ch * 0.2)
    const sx = Math.min(((n - 1) / 2) * slot + cw * 0.5, fw / 2 - sr * 0.7)
    const sy = top + avail / 2 - ch * 0.5 + sr * 0.4
    const col = pal.acc2
    const bg = pal.solid
    x.sc.quad(chain(root, mT(sx, sy, -cw * 0.3), mRz(-14), mS(1.6 - 0.6 * kS)), -sr, -sr, 0, sr * 2, sr * 2, {
      layer: 6, alpha: kS, texBg: bg, flat: true,
      tex: (g, w, h) => {
        g.strokeStyle = col
        g.lineWidth = w * 0.04
        g.beginPath()
        g.arc(w / 2, h / 2, w * 0.46, 0, Math.PI * 2)
        g.stroke()
        g.beginPath()
        g.arc(w / 2, h / 2, w * 0.38, 0, Math.PI * 2)
        g.stroke()
        g.fillStyle = rgba(col, 0.16)
        g.fill()
        // 章上的字长（「1956 诺贝尔奖」）：有空格就拆两行，还放不下就缩字，不截成「1956 诺…」
        const st = Array.from(stampText.trim()).length > 5 && /\s/.test(stampText.trim()) ? stampText.trim().replace(/\s+/, '\n') : stampText
        const two = st.includes('\n')
        txt(g, st, w / 2, h / 2, { size: w * (two ? 0.15 : 0.2), weight: 900, color: col, align: 'center', maxW: w * 0.7, bg, keep: true, lh: 1.1 })
      }
    })
  }
}

// ── company-profile 公司档案 ─────────────────────────────────────────

function companyProfile(x: Tx): void {
  const { fw, fh, pal, root } = x
  const rows = x.list('rows', '成立,1993 年 4 月|地点,加州桑尼维尔|最初主营,图形芯片').slice(0, 7)
  const openSec = clamp(x.n('openSec', 0.7), 0.2, 3)
  const rowSec = clamp(x.n('rowSec', 0.35), 0.05, 1.5)
  const stamp = x.b('stamp', true)
  const title = x.s('title', '英伟达档案')
  const w = fw
  const h = fh
  const t0 = 0.3
  const tRows = t0 + openSec * 0.8
  const tStamp = tRows + rows.length * rowSec + 0.1
  const kStamp = stamp ? x.k(tStamp, 0.35, E.outBack) : 0
  const stampText = x.s('stampText', '已归档')
  // 内页
  slab(x, root, w, h, (g, tw, th) => {
    acc2Bar(x, g, tw, th)
    const pad = Math.min(tw, th) * 0.08
    txt(g, title, pad, pad + th * 0.05, { size: Math.min(th * 0.08, tw * 0.07), weight: 900, color: pal.ink, maxW: tw * 0.7 })
    g.fillStyle = pal.acc
    g.fillRect(pad, pad + th * 0.11, tw * 0.18, Math.max(2, th * 0.008))
    const y0 = pad + th * 0.2
    const rh = Math.min((th - y0 - pad - th * 0.18) / Math.max(1, rows.length), th * 0.14)
    rows.forEach((f, i) => {
      const k = x.k(tRows + i * rowSec, rowSec * 0.9)
      if (k <= 0.01) return
      const y = y0 + rh * (i + 0.5)
      const val = f.slice(1).join('，')
      const vs = Array.from(val)
      g.strokeStyle = pal.line
      g.lineWidth = Math.max(1, th * 0.003)
      g.beginPath()
      g.moveTo(pad, y + rh * 0.45)
      g.lineTo(tw - pad, y + rh * 0.45)
      g.stroke()
      txt(g, f[0] ?? '', pad, y, { size: rh * 0.36, weight: 700, color: pal.mute, maxW: tw * 0.3, a: k })
      txt(g, vs.slice(0, Math.ceil(vs.length * k)).join(''), pad + tw * 0.32, y, { size: rh * 0.42, weight: 800, color: pal.ink, maxW: tw * 0.62 - pad })
    })
    if (kStamp > 0.01) {
      const sr = Math.min(tw, th) * 0.13
      const sx = tw - pad - sr * 1.1
      const sy = th - pad - sr
      g.save()
      g.globalAlpha *= kStamp
      g.translate(sx, sy)
      g.rotate(-0.22)
      g.scale(1.6 - 0.6 * kStamp, 1.6 - 0.6 * kStamp)
      g.strokeStyle = pal.acc2
      g.lineWidth = sr * 0.08
      g.beginPath()
      g.arc(0, 0, sr, 0, Math.PI * 2)
      g.stroke()
      const lw = x.logo(g, 0, -sr * 0.12, sr * 0.5, { align: 'center', maxW: sr * 1.5 })
      txt(g, stampText, 0, lw > 0 ? sr * 0.5 : 0, { size: sr * (lw > 0 ? 0.26 : 0.36), weight: 900, color: pal.acc2Ink, align: 'center', maxW: sr * 1.6 })
      g.restore()
    }
  })
  // 封面：绕左边铰链翻开
  const kO = x.k(t0, openSec, E.io3)
  if (kO >= 0.999) return
  const cover = dk(x, '#1D2C47', '#C9B48A')
  const m: Mat = chain(root, mRotAt(-w / 2, 0, -x.thick - 2, 0, -168 * kO), mT(0, 0, -x.thick - 2))
  x.sc.box(m, 0, 0, 0, w, h, Math.max(2, x.thick * 0.6), {
    fill: mixColor(cover, '#000000', 0.2),
    layer: 2,
    back: { fill: mixColor(cover, '#FFFFFF', 0.1) },
    front: {
      texBg: cover,
      tex: (g, tw, th) => {
        g.fillStyle = cover
        g.fillRect(0, 0, tw, th)
        g.fillStyle = mixColor(cover, '#000000', 0.25)
        g.fillRect(tw * 0.62, 0, tw * 0.22, th * 0.08)
        x.logo(g, tw / 2, th * 0.36, th * 0.14, { align: 'center', maxW: tw * 0.6 })
        txt(g, title, tw / 2, th * 0.58, { size: Math.min(th * 0.09, tw * 0.09), weight: 900, color: dk(x, '#F2F7FF', '#2A1E08'), align: 'center', maxW: tw * 0.86, bg: cover })
        txt(g, 'CONFIDENTIAL · 档案', tw / 2, th * 0.7, { size: Math.min(th * 0.04, tw * 0.05), weight: 700, color: dk(x, '#AFC2DC', '#4A3A18'), align: 'center', maxW: tw * 0.8, bg: cover })
      }
    }
  })
}

// ── org-tree 投资控股关系树 ──────────────────────────────────────────

function orgTree(x: Tx): void {
  const { fw, fh, sc, pal, root } = x
  const kids = flat(x, 'children', 'OpenAI Group 公益公司,微软 约 27%,员工和投资人').slice(0, 6)
  const n = Math.max(1, kids.length)
  const gapK = clamp(x.n('depthGap', 0.5), 0, 1)
  const growSec = clamp(x.n('growSec', 0.8), 0.2, 3)
  const hiN = Math.round(clamp(x.n('highlight', 2), 0, 6))
  const headH = Math.min(fh * 0.16, fw * 0.12)
  headSlab(x, x.s('title', 'OpenAI 的结构'), headH)
  const top = -fh / 2 + headH + fh * 0.05
  const rootW = Math.min(fw * 0.7, fh * 0.9)
  const rootH = Math.min(fh * 0.16, rootW * 0.3)
  const ry = top + rootH / 2
  const kw = Math.min((fw * 0.96) / n * 0.9, fw * 0.5)
  const kh = Math.min(fh * 0.2, kw * 0.6)
  const ky = fh / 2 - kh / 2 - fh * 0.03
  const kz = -gapK * fh * 0.22
  const kR = x.k(0.2, 0.5, E.outBounce)
  const rf = mixColor(pal.acc, '#000000', 0.45)
  tile(x, chain(root, mT(0, lerp(-fh * 0.3, 0, kR), 0)), 0, ry, 0, rootW, rootH, rootH * 0.3, {
    col: pal.acc, face: rf, layer: 2, alpha: c01(kR * 3),
    paint: (g, w, h) => txt(g, x.s('root', 'OpenAI 基金会（非营利）'), w / 2, h / 2, { size: h * 0.36, weight: 900, color: '#FFFFFF', align: 'center', maxW: w * 0.92, bg: rf })
  })
  const midY = (ry + rootH / 2 + ky - kh / 2) / 2
  kids.forEach((s, i) => {
    const cx = (i - (n - 1) / 2) * ((fw * 0.96) / n)
    const kL = x.k(0.7 + i * 0.12, growSec * 0.6, E.io2)
    sc.line(root, [[0, ry + rootH / 2, -rootH * 0.15], [0, midY, lerp(-rootH * 0.15, kz, 0.5)], [cx, midY, lerp(-rootH * 0.15, kz, 0.5)], [cx, ky - kh / 2, kz]], rgba(pal.acc, 0.8), Math.max(2, 2.5 * x.U), { layer: 1, k: kL, glow: 8 * x.U })
    const k = x.k(0.7 + i * 0.12 + growSec * 0.6, 0.4, E.outBack)
    if (k <= 0.005) return
    const hot = i + 1 === hiN ? x.k(0.7 + n * 0.12 + growSec, 0.4) : 0
    const face = mixColor(tileBg(x), pal.acc2, hot * 0.3)
    tile(x, chain(root, mT(cx, ky, kz), mS(k)), 0, 0, 0, kw, kh, kh * 0.3, {
      col: mixColor(dk(x, '#22324F', '#C9D0DA'), pal.acc2, hot), face, layer: 3, glow: hot, glowCol: pal.acc2,
      paint: (g, w, h) => {
        const lines = wrap(g, s, h * 0.3, 800, w * 0.88, 2)
        lines.forEach((l, j) => txt(g, l, w / 2, h / 2 + (j - (lines.length - 1) / 2) * h * 0.36, { size: h * 0.3, weight: 800, color: hot > 0.5 ? pal.acc2Ink : pal.ink, align: 'center', maxW: w * 0.92, bg: face }))
      }
    })
  })
}

// ── milestone-flip 年份翻牌 ──────────────────────────────────────────

function milestoneFlip(x: Tx): void {
  const { fw, fh, sc, pal, root } = x
  const title = x.s('title', '2015-12-11')
  const chars = Array.from(title).slice(0, 12)
  const speed = clamp(x.n('flipSpeed', 14), 3, 30)
  const stag = clamp(x.n('settleSec', 0.15), 0.03, 0.6)
  const flap = x.s('flapColor', '#141B26') || '#141B26'
  const n = Math.max(1, chars.length)
  const isSep = (c: string): boolean => !/[0-9A-Za-z\u4e00-\u9fff]/.test(c)
  const units = chars.map((c) => (isSep(c) ? 0.45 : 1))
  const sumU = units.reduce((s, u) => s + u, 0)
  const evH = Math.min(fh * 0.26, fw * 0.16)
  const cw = Math.min((fw * 0.96) / sumU, (fh - evH - fh * 0.08) / 1.45)
  const chh = cw * 1.4
  const cy = -fh / 2 + chh / 2 + fh * 0.03
  const ink = ensureContrast('#FFFFFF', flap)
  const t0 = 0.3
  let xx = -(sumU * cw) / 2
  chars.forEach((ch, i) => {
    const uw = units[i] * cw
    const cx = xx + uw / 2
    xx += uw
    if (isSep(ch)) {
      label(x, root, ch, cx, cy, -2, { size: cw * 0.6, weight: 900, fam: 'num', color: pal.ink, layer: 2 })
      return
    }
    const tStop = t0 + 0.5 + i * stag
    const tick = Math.floor(Math.max(0, x.T - t0) * speed)
    const settled = x.T >= tStop
    const glyph = (tk: number): string => (/[0-9]/.test(ch) ? String(Math.floor(hash(i * 7 + tk, 11) * 10)) : ch)
    const cur = settled ? ch : glyph(tick)
    const prev = settled ? (x.T - tStop < 1 / speed ? glyph(Math.floor((tStop - t0) * speed)) : ch) : glyph(tick - 1)
    const f = settled ? c01((x.T - tStop) * speed) : (Math.max(0, x.T - t0) * speed) % 1
    const w = uw * 0.92
    const half = chh / 2
    const face = (g: CanvasRenderingContext2D, tw: number, th: number, s: string, topHalf: boolean): void => {
      g.fillStyle = flap
      g.fillRect(0, 0, tw, th)
      txt(g, s, tw / 2, topHalf ? th : 0, { size: th * 1.5, weight: 900, fam: 'num', color: ink, align: 'center', bg: flap, floor: false })
      g.fillStyle = 'rgba(0,0,0,0.35)'
      g.fillRect(0, topHalf ? th - th * 0.03 : 0, tw, th * 0.03)
    }
    const m: Mat = chain(root, mT(cx, cy, 0))
    sc.box(m, 0, 0, chh * 0.06, w * 1.04, chh * 1.04, chh * 0.1, { fill: mixColor(flap, '#000000', 0.3), layer: 1 })
    sc.quad(m, -w / 2, -half, 0, w, half, { layer: 2, flat: true, texBg: flap, tex: (g, tw, th) => face(g, tw, th, cur, true) })
    sc.quad(m, -w / 2, 0, 0, w, half, { layer: 2, flat: true, texBg: flap, tex: (g, tw, th) => face(g, tw, th, f < 0.5 ? prev : cur, false) })
    if (f > 0 && f < 1) {
      const a = f * 180
      if (a < 90) sc.quad(chain(m, mRotAt(0, 0, -1, -a, 0)), -w / 2, -half, -1, w, half, { layer: 3, texBg: flap, tex: (g, tw, th) => face(g, tw, th, prev, true) })
      else sc.quad(chain(m, mRotAt(0, 0, -1, 180 - a, 0)), -w / 2, 0, -1, w, half, { layer: 3, texBg: flap, tex: (g, tw, th) => face(g, tw, th, cur, false) })
    }
  })
  const kE = x.k(t0 + 0.5 + n * stag + 0.15, 0.4, E.outBack)
  if (kE > 0.01) {
    const ew = Math.min(fw * 0.96, Math.max(fw * 0.5, sumU * cw))
    slab(x, chain(root, mT(0, fh / 2 - evH / 2 - fh * 0.02, -chh * 0.1), mRotAt(0, -evH / 2, 0, 70 * (1 - kE), 0)), ew, evH, (g, w, h) => {
      acc2Bar(x, g, w, h)
      g.fillStyle = pal.acc
      g.fillRect(0, 0, h * 0.06, h)
      txt(g, x.s('event', 'OpenAI 宣布成立'), w / 2, h / 2, { size: h * 0.4, weight: 900, color: pal.ink, align: 'center', maxW: w * 0.9 })
    }, { layer: 3 })
  }
}

// ── product-launch 发布会卡 ──────────────────────────────────────────

function productLaunch(x: Tx): void {
  const { fw, fh, sc, pal, root } = x
  const beam = x.b('beam', true)
  const beamCol = x.s('beamColor', '#BFE9FF') || '#BFE9FF'
  const riseSec = clamp(x.n('riseSec', 0.7), 0.2, 3)
  const sweep = clamp(x.n('beamSweep', 18), 0, 45)
  const stage = '#070D1A'
  // 背板
  slab(x, chain(root, mT(0, 0, fh * 0.12)), fw, fh, (g, w, h) => {
    acc2Bar(x, g, w, h)
    const gr = g.createLinearGradient(0, 0, 0, h)
    gr.addColorStop(0, mixColor(stage, pal.acc2, 0.25))
    gr.addColorStop(1, stage)
    g.fillStyle = gr
    g.fillRect(0, 0, w, h)
    gridTex(g, w, h, pal, x.n('grid', 0.5) * 1.6)
    g.strokeStyle = rgba(pal.acc, 0.12)
    g.lineWidth = Math.max(1, w * 0.002)
    for (let i = 1; i < 16; i += 1) {
      g.beginPath()
      g.moveTo((w * i) / 16, 0)
      g.lineTo((w * i) / 16, h)
      g.stroke()
    }
  }, { face0: stage, face1: stage, texBg: stage, grid: x.n('grid', 0.5) * 0.4 })
  // 地面
  const floorY = fh / 2 - fh * 0.08
  sc.box(root, 0, floorY + fh * 0.02, -fh * 0.02, fw * 0.98, fh * 0.04, fh * 0.26, { fill: '#0C1526', top: { fill: mixColor('#0C1526', pal.acc, 0.12) }, layer: 1 })
  // 光锥：从上沿两角往台中间扫
  if (beam) {
    for (const sgn of [-1, 1]) {
      const kB = x.k(0.15, 0.5)
      const a = ((sgn * (22 + sweep * Math.sin(x.t * 1.3 + sgn))) * Math.PI) / 180
      const ox = sgn * fw * 0.42
      const oy = -fh / 2 + fh * 0.04
      const L = fh * 1.05
      const tx = ox - Math.sin(a) * L
      const ty = oy + Math.cos(a) * L
      const spread = fw * 0.12
      sc.custom(root, [ox, oy, -fh * 0.05], (c, P) => {
        const p0 = P(mApply(root, [ox, oy, -fh * 0.05]))
        const p1 = P(mApply(root, [tx - spread, ty, -fh * 0.05]))
        const p2 = P(mApply(root, [tx + spread, ty, -fh * 0.05]))
        if (!p0 || !p1 || !p2) return
        const gr = c.createLinearGradient(p0.x, p0.y, (p1.x + p2.x) / 2, (p1.y + p2.y) / 2)
        gr.addColorStop(0, rgba(beamCol, 0.55 * kB))
        gr.addColorStop(1, rgba(beamCol, 0))
        c.fillStyle = gr
        c.globalCompositeOperation = 'lighter'
        c.beginPath()
        c.moveTo(p0.x, p0.y)
        c.lineTo(p1.x, p1.y)
        c.lineTo(p2.x, p2.y)
        c.closePath()
        c.fill()
      }, { layer: 2 })
    }
  }
  // 产品名牌：从地面升起
  const kR = x.k(0.5, riseSec, E.outBack)
  const pw = Math.min(fw * 0.8, fh * 1.4)
  const ph = Math.min(fh * 0.36, pw * 0.4)
  const py = lerp(floorY + ph * 0.3, floorY - ph * 0.5 - fh * 0.16, kR)
  const face = mixColor('#0B1424', pal.acc, 0.12)
  if (kR > 0.005) {
    tile(x, chain(root, mT(0, py, -fh * 0.06), mS(Math.max(0.01, lerp(0.6, 1, kR)))), 0, 0, 0, pw, ph, ph * 0.22, {
      col: mixColor(pal.acc, '#000000', 0.3), top: mixColor(pal.acc, '#FFFFFF', 0.2), face, layer: 3, glow: kR * 0.8,
      paint: (g, w, h) => {
        const lw = x.logo(g, w * 0.06, h / 2, h * 0.42, { align: 'left', maxW: w * 0.25 })
        txt(g, x.s('title', 'GPT-4'), lw > 0 ? (w * 0.06 + lw + w) / 2 : w / 2, h / 2, { size: h * 0.5, weight: 900, color: '#FFFFFF', align: 'center', maxW: w * (lw > 0 ? 0.62 : 0.9), bg: face })
      }
    })
  }
  const kD = x.k(0.5 + riseSec, 0.4, E.outBack)
  if (kD > 0.01) {
    const dw = Math.min(fw * 0.9, pw * 1.1)
    const dh = ph * 0.5
    const f2 = tileBg(x)
    tile(x, chain(root, mT(0, floorY - dh * 0.55, -fh * 0.12), mRotAt(0, dh / 2, 0, 80 * (1 - kD), 0)), 0, 0, 0, dw, dh, dh * 0.15, {
      col: pal.acc2, face: f2, layer: 4,
      paint: (g, w, h) => {
        const d = fmtDate(x.s('date', '2023-03-14'))
        const dw2 = txt(g, d, h * 0.3, h / 2, { size: h * 0.42, weight: 900, fam: 'num', color: pal.acc2Ink, bg: f2, maxW: w * 0.4 })
        txt(g, x.s('sub', '能看懂图片'), h * 0.3 + dw2 + h * 0.4, h / 2, { size: h * 0.36, weight: 700, color: pal.ink, bg: f2, maxW: w - dw2 - h * 1.0 })
      }
    })
  }
}

// ── versus-duel 两家对决 ─────────────────────────────────────────────

function versusDuel(x: Tx): void {
  const { fw, fh, pal, root } = x
  const tilt = clamp(x.n('tiltIn', 18), 0, 45)
  const crash = clamp(x.n('crashSec', 0.5), 0.15, 2)
  const shakeK = clamp(x.n('shake', 0.5), 0, 1)
  const vs = x.s('vsText', 'VS')
  const headH = Math.min(fh * 0.17, fw * 0.1)
  headSlab(x, x.s('title', '谁先上市'), headH)
  const sides: Array<{ f: string[]; logo: string; s: number; col: string }> = [
    { f: x.list('left', 'Anthropic,2026-11-19 上市').flat(), logo: logoId(x.s('leftLogo', 'anthropic')), s: -1, col: pal.acc },
    { f: x.list('right', 'OpenAI,2026 年不上市').flat(), logo: logoId(x.s('rightLogo', 'openai')), s: 1, col: pal.acc2 }
  ]
  const tVs = 0.3 + crash
  const kVs = x.k(tVs, 0.45, E.outBounce)
  const sh = x.T > tVs + 0.3 && x.T < tVs + 0.75 ? Math.sin((x.T - tVs) * 60) * (1 - (x.T - tVs - 0.3) / 0.45) * shakeK * fw * 0.012 : 0
  const cw = fw * 0.42
  const top = -fh / 2 + headH + fh * 0.04
  const ch = Math.min(fh / 2 - top - fh * 0.02, cw * 1.1)
  const cy = top + ch / 2
  sides.forEach((sd) => {
    const k = x.k(0.3, crash, E.out3)
    const cx = sd.s * (fw * 0.27 + (1 - k) * fw * 0.6) + sh
    const m: Mat = chain(root, mT(cx, cy, 0), mRy(-sd.s * tilt))
    slab(x, m, cw, ch, (g, w, h) => {
      acc2Bar(x, g, w, h)
      g.fillStyle = sd.col
      g.fillRect(0, 0, w, h * 0.04)
      const lw = sd.logo ? x.logo(g, w / 2, h * 0.27, h * 0.2, { id: sd.logo, align: 'center', maxW: w * 0.72 }) : 0
      txt(g, sd.f[0] ?? '', w / 2, lw > 0 ? h * 0.52 : h * 0.36, { size: Math.min(h * 0.12, w * 0.12), weight: 900, color: pal.ink, align: 'center', maxW: w * 0.9 })
      const det = sd.f.slice(1).join('，')
      const lines = wrap(g, det, Math.min(h * 0.09, w * 0.09), 800, w * 0.86, 2)
      lines.forEach((l, j) => txt(g, l, w / 2, h * 0.72 + j * h * 0.12, { size: Math.min(h * 0.09, w * 0.09), weight: 800, color: sd.s < 0 ? pal.accInk : pal.acc2Ink, align: 'center', maxW: w * 0.9 }))
    }, { rim: sd.col })
  })
  if (kVs > 0.005 && vs) {
    const vsz = Math.min(fw * 0.16, ch * 0.42)
    const face = mixColor('#F04438', '#000000', 0.2)
    tile(x, chain(root, mT(sh, lerp(-fh * 0.6, cy, kVs), -fh * 0.1), mRz(-8)), 0, 0, 0, vsz, vsz * 0.8, vsz * 0.4, {
      col: mixColor('#F04438', '#000000', 0.4), top: '#FF6A5C', face, layer: 4, glow: 0.7, glowCol: '#F04438',
      paint: (g, w, h) => txt(g, vs, w / 2, h / 2, { size: h * 0.62, weight: 900, fam: 'num', color: '#FFFFFF', align: 'center', maxW: w * 0.9, bg: face })
    })
  }
}

// ── quote-card 名言卡 ────────────────────────────────────────────────

const QUOTE_MARK: Record<string, [string, string]> = { cn: ['open', 'close'], en: ['open', 'close'], bar: ['open', ''] }

/** 引号画成图形（不靠字体：各家字体里的引号位置差很多） */
const markTex = (style: string, open: boolean, col: string) => (g: CanvasRenderingContext2D, w: number, h: number): void => {
  g.fillStyle = col
  g.strokeStyle = col
  if (style === 'bar') {
    g.fillRect(w * 0.36, h * 0.08, w * 0.2, h * 0.84)
    return
  }
  if (style === 'cn') {
    g.lineWidth = w * 0.14
    g.beginPath()
    if (open) {
      g.moveTo(w * 0.82, h * 0.18)
      g.lineTo(w * 0.28, h * 0.18)
      g.lineTo(w * 0.28, h * 0.86)
    } else {
      g.moveTo(w * 0.18, h * 0.82)
      g.lineTo(w * 0.72, h * 0.82)
      g.lineTo(w * 0.72, h * 0.14)
    }
    g.stroke()
    return
  }
  const r = w * 0.14
  for (const ox of [0.3, 0.7]) {
    const cx = w * ox
    const cy = h * (open ? 0.62 : 0.38)
    g.beginPath()
    g.arc(cx, cy, r, 0, Math.PI * 2)
    g.fill()
    g.beginPath()
    if (open) {
      g.moveTo(cx - r * 0.95, cy - r * 0.2)
      g.lineTo(cx + r * 0.4, cy - r * 2.5)
      g.lineTo(cx + r * 0.95, cy - r * 2.1)
      g.lineTo(cx + r * 0.6, cy - r * 0.4)
    } else {
      g.moveTo(cx + r * 0.95, cy + r * 0.2)
      g.lineTo(cx - r * 0.4, cy + r * 2.5)
      g.lineTo(cx - r * 0.95, cy + r * 2.1)
      g.lineTo(cx - r * 0.6, cy + r * 0.4)
    }
    g.closePath()
    g.fill()
  }
}

function quoteCard(x: Tx): void {
  const { fw, fh, pal, root } = x
  const quote = x.s('quote', '两个人名字谁在前，靠抛硬币决定')
  const by = x.s('by', '惠普创立 · 1939')
  const style = QUOTE_MARK[x.s('quoteMark', 'en')] ? x.s('quoteMark', 'en') : 'en'
  const mk = QUOTE_MARK[style]
  const lineSec = clamp(x.n('lineSec', 0.45), 0.1, 2)
  const layers = Math.round(clamp(x.n('markDepth', 6), 1, 12))
  const pad = Math.min(fw, fh) * 0.1
  const fs = Math.min(fh * 0.12, fw * 0.075)
  const lines = wrap(x.c, quote, fs, 800, fw - pad * 2.2, 4)
  const t0 = 0.7
  slab(x, root, fw, fh, (g, w, h) => {
    acc2Bar(x, g, w, h)
    const y0 = h * 0.44 - ((lines.length - 1) * fs * 1.4) / 2
    lines.forEach((l, i) => {
      const k = x.k(t0 + i * lineSec, lineSec * 0.8)
      if (k > 0.01) txt(g, l, pad * 1.1 + (1 - k) * fs, y0 + i * fs * 1.4, { size: fs, weight: 800, color: pal.ink, maxW: w - pad * 2.2, a: k })
    })
    const kB = x.k(t0 + lines.length * lineSec, 0.4)
    if (kB > 0.01) {
      g.fillStyle = pal.acc
      g.fillRect(pad * 1.1, h * 0.84, w * 0.05 * kB, Math.max(2, h * 0.008))
      txt(g, by, pad * 1.1 + w * 0.07, h * 0.84, { size: fs * 0.55, weight: 700, color: pal.sub, maxW: w * 0.62, a: kB })
    }
  })
  // 立体大引号：一层层叠出厚度，从上面砸下来
  const kM = x.k(0.15, 0.55, E.outBounce)
  const msz = Math.min(fh * 0.5, fw * 0.3)
  for (const [j, ch] of mk.entries()) {
    if (!ch) continue
    const mx = j === 0 ? -fw / 2 + msz * 0.22 : fw / 2 - msz * 0.22
    const my = j === 0 ? -fh / 2 + msz * 0.2 : fh / 2 - msz * 0.2
    const yy = lerp(-fh * 0.8, my, kM)
    for (let l = layers - 1; l >= 0; l -= 1) {
      const z = -x.thick - msz * 0.04 - (layers - 1 - l) * msz * 0.012
      const col = l === 0 ? pal.acc : mixColor(pal.acc, '#000000', 0.35 + 0.3 * (l / layers))
      x.sc.quad(root, mx - msz * 0.3, yy - msz * 0.3, z, msz * 0.6, msz * 0.6, { tex: markTex(style, j === 0, col), flat: true, layer: 2 + (layers - l) * 0.01 })
    }
  }
}

// ── news-headline 新闻标题 ───────────────────────────────────────────

const PAPER: Record<string, [string, string]> = { news: ['#EFE6D2', '#1C1A16'], white: ['#FAFAF7', '#121417'], dark: ['#151A22', '#F2F2EE'] }

function newsHeadline(x: Tx): void {
  const { fw, fh, pal, root } = x
  const [paper, ink] = PAPER[x.s('paper', 'news')] ?? PAPER.news
  const spins = clamp(x.n('spinIn', 1), 0, 3)
  const stamp = x.b('stamp', true)
  const kIn = x.k(0, 0.8, E.out3)
  const m: Mat = chain(root, mRz(-360 * spins * (1 - kIn)), mS(lerp(0.35, 1, kIn)))
  const title = x.s('title', '硅谷 · Silicon Valley')
  const kT = x.k(0.85, 0.35, E.outBack)
  const kS = stamp ? x.k(1.25, 0.3, E.outBack) : 0
  slab(x, m, fw, fh, (g, w, h) => {
    acc2Bar(x, g, w, h)
    const pad = Math.min(w, h) * 0.06
    txt(g, x.s('source', '《电子新闻》'), w / 2, pad + h * 0.06, { size: Math.min(h * 0.08, w * 0.07), weight: 900, color: ink, align: 'center', maxW: w * 0.8, bg: paper })
    g.fillStyle = ink
    g.fillRect(pad, pad + h * 0.13, w - pad * 2, Math.max(2, h * 0.008))
    g.fillRect(pad, pad + h * 0.15, w - pad * 2, Math.max(1, h * 0.003))
    // 正文的灰条
    g.fillStyle = rgba(ink, 0.18)
    for (let c = 0; c < 3; c += 1) for (let r = 0; r < 5; r += 1) g.fillRect(pad + c * ((w - pad * 2) / 3) + pad * 0.3, h * 0.66 + r * h * 0.055, (w - pad * 2) / 3 - pad * 0.6, h * 0.022)
    if (kT > 0.01) {
      const fs = Math.min(h * 0.15, w * 0.1)
      const lines = wrap(g, title, fs, 900, w - pad * 2, 2)
      g.save()
      g.globalAlpha *= c01(kT)
      g.translate(w / 2, h * 0.42)
      g.scale(lerp(1.4, 1, kT), lerp(1.4, 1, kT))
      lines.forEach((l, i) => txt(g, l, 0, (i - (lines.length - 1) / 2) * fs * 1.2, { size: fs, weight: 900, color: ink, align: 'center', maxW: w - pad * 2, bg: paper }))
      g.restore()
    }
    if (kS > 0.01) {
      const d = fmtDate(x.s('date', '1971-01-11'))
      const sw = Math.min(w * 0.46, h * 0.7)
      const sh = sw * 0.3
      g.save()
      g.globalAlpha *= c01(kS) * 0.92
      g.translate(w - pad - sw / 2, h * 0.6)
      g.rotate(-0.12)
      g.scale(lerp(1.8, 1, kS), lerp(1.8, 1, kS))
      g.strokeStyle = '#C0302A'
      g.lineWidth = sh * 0.08
      g.strokeRect(-sw / 2, -sh / 2, sw, sh)
      txt(g, d, 0, 0, { size: sh * 0.5, weight: 900, fam: 'num', color: '#B3261E', align: 'center', maxW: sw * 0.9, bg: paper })
      g.restore()
    }
  }, { face0: paper, face1: mixColor(paper, '#000000', 0.06), texBg: paper, grid: x.n('grid', 0.5) * 0.3, rim: pal.acc })
}

const ORG_SFX = { at: 0.05, sfx: 'whoosh-soft', gain: -14 }

const ORG_MORE: TfCard[] = [
  {
    id: 'logo-wall', cn: 'logo 墙翻转点亮', cat: 'tf-org', family: 'tech', sec: 6, still: 2.2, aspect: [0.8, 2.2], alpha: true, fit: 'wide',
    tags: ['巨头', '公司', 'logo', '品牌', '有哪些', '一排', '万亿俱乐部', '芯片公司'],
    note: '口播点名一串公司（湾区巨头 / 万亿俱乐部 / 某地的芯片公司）时用：一面 logo 砖墙按波浪翻到正面，点名的那几块抬起发光。',
    defaults: { yaw: 12, pitch: 8 }, layout: 'host-panel',
    params: [
      T('title', '标题', '湾区巨头'),
      T('logos', '墙上的 logo（logo id，逗号隔开）', 'apple,google,meta,nvidia,intel,amd'),
      T('focus', '抬起发光的（logo id，逗号隔开）', 'meta'),
      R('cols', '每行几块', 'look', 2, 6, 1, 3),
      R('flipSec', '每块翻转用时', 'anim', 0.1, 2, 0.05, 0.5, '秒'),
      Sel('wave', '翻转顺序', 'anim', 'lr', [['lr', '从左到右'], ['rl', '从右到左'], ['center', '从中间往外'], ['random', '随机']]),
      R('focusLift', '点名的抬起高度', 'look', 0, 1, 0.05, 0.5)
    ],
    sounds: [ORG_SFX, { at: 0.35, sfx: 'scroll', gain: -14 }, { at: 1.85, sfx: 'reveal', gain: -12 }],
    draw: logoWall
  },
  {
    id: 'logo-cube', cn: 'logo 立方体', cat: 'tf-org', family: 'tech', sec: 6, still: 2.1, aspect: [0.6, 1.6], alpha: true, fit: 'any',
    tags: ['公司', 'logo', '创立', '同一家', '几家', '立方体', '品牌', '英特尔'],
    note: '口播说到「几家公司里重点是这一家」或「某公司哪年创立」时用：四面贴 logo 的立方体转一圈，停在要讲的那家，下面出公司名和一句话。',
    defaults: { yaw: 10, pitch: 6 }, layout: 'split-diagonal',
    params: [
      T('title', '标题', '英特尔 · 1968'),
      T('sub', '副标题', '诺伊斯和摩尔创立'),
      T('logos', '四个面的 logo（logo id，逗号隔开）', 'intel,amd,nvidia,tsmc'),
      Sel('face', '停在哪个 logo（不在四个面里就换到正面）', 'look', 'intel', LOGO_PICK.filter(([id]) => id !== 'none')),
      R('spinTurns', '转几圈', 'anim', 0, 4, 0.25, 1),
      R('settleSec', '转到停稳用时', 'anim', 0.3, 4, 0.05, 1.4, '秒'),
      R('edgeGlow', '棱边发光', 'look', 0, 1, 0.05, 0.6)
    ],
    sounds: [ORG_SFX, { at: 0.25, sfx: 'whoosh-soft', gain: -12 }, { at: 1.6, sfx: 'thud', gain: -12 }],
    draw: logoCube
  },
  {
    id: 'hq-map', cn: '湾区 3D 斜视地图', cat: 'tf-org', family: 'tech', sec: 6, still: 2.6, aspect: [1, 2.4], alpha: true, fit: 'wide',
    tags: ['硅谷', '湾区', '地图', '总部', '在哪', '城市', '旧金山', '圣何塞'],
    note: '口播说到「硅谷 / 湾区在哪、谁的总部在哪个城市」时用：湾区地图板倒成斜视，城市立牌一个个升起（带总部公司的 logo），点名的城市放大。城市位置按真实经纬度画（东西方向拉宽铺满板子），认得的城市：旧金山、伯克利、奥克兰、圣马特奥、雷德伍德城、门洛帕克、帕洛阿尔托、山景城、桑尼维尔、库比蒂诺、圣克拉拉、圣何塞、弗里蒙特、洛斯加托斯；别的城市名只能在板子中间一排平均摆开（不是真实位置）。',
    defaults: { yaw: 6, pitch: 6 }, layout: 'host-push',
    params: [
      T('title', '标题', '硅谷在哪'),
      T('pins', '城市（逗号隔开；城市后面可跟 logo id）', '旧金山,门洛帕克,帕洛阿尔托,山景城,库比蒂诺,圣克拉拉,圣何塞'),
      T('focus', '放大哪个城市', '圣克拉拉'),
      R('mapTilt', '地图倾角', 'look', 20, 75, 1, 40, '°'),
      R('pinH', '立牌高度', 'look', 0.1, 1, 0.05, 0.5),
      R('riseSec', '每个立牌升起用时', 'anim', 0.1, 1.5, 0.05, 0.35, '秒'),
      B('coast', '画海湾和海岸线', 'look', true),
      B('cityLogo', '立牌上带总部公司的 logo', 'look', true)
    ],
    sounds: [ORG_SFX, { at: 0.6, sfx: 'tick', gain: -14 }, { at: 1.4, sfx: 'tick', gain: -14 }, { at: 2.3, sfx: 'ding', gain: -12 }],
    draw: hqMap
  },
  {
    id: 'founder-card', cn: '人物卡', cat: 'tf-org', family: 'tech', sec: 6, still: 2.3, aspect: [0.8, 2.4], alpha: true, fit: 'tall',
    tags: ['创始人', '人物', '发明者', '联合创始人', '谁', '教授', '团队', '成员'],
    note: '口播介绍一到四个人（创始人、发明者、早期成员）时用：竖版人物卡从背面翻过来扇形排开，名字逐字出现，最后盖上头衔章。没给照片时画剪影和名字首字。',
    uses: ['logo'], defaults: { yaw: 10, pitch: 6 }, layout: 'pip-corner',
    params: [
      T('title', '标题', '三位创始人'),
      T('names', '名字（逗号隔开，最多 4 个）', '黄仁勋,克里斯·马拉科夫斯基,柯蒂斯·普里姆'),
      T('role', '身份（每张卡底部）', '1993 · 英伟达联合创始人'),
      T('stampText', '头衔章上的字（空 = 不盖章）', '创始人'),
      { ...I('photo1', '第 1 位的照片'), material: false },
      { ...I('photo2', '第 2 位的照片'), material: false, when: [{ key: 'names', has: ',' }] },
      { ...I('photo3', '第 3 位的照片（名字有 3 个时）'), material: false, when: [{ key: 'names', has: ',' }] },
      { ...I('photo4', '第 4 位的照片（名字有 4 个时）'), material: false, when: [{ key: 'names', has: ',' }] },
      Sel('photoShape', '照片形状', 'look', 'circle', [['circle', '圆'], ['square', '方']]),
      R('fan', '扇形展开角', 'look', 0, 20, 1, 6, '°')
    ],
    sounds: [ORG_SFX, { at: 0.3, sfx: 'whoosh-soft', gain: -12 }, { at: 0.8, sfx: 'reveal', gain: -14 }, { at: 1.95, sfx: 'stamp', gain: -10 }],
    draw: founderCard
  },
  {
    id: 'company-profile', cn: '公司档案', cat: 'tf-org', family: 'tech', sec: 6, still: 2.4, aspect: [0.6, 1.6], alpha: true, fit: 'tall',
    tags: ['公司', '档案', '成立', '总部', '主营', '创始人', '介绍', '资料'],
    note: '口播介绍一家公司的基本资料（哪年成立、在哪、做什么）时用：档案夹封面翻开，内页字段一行行打出来，最后盖上 logo 印章。',
    uses: ['logo'], defaults: { yaw: 14, pitch: 6 }, layout: 'split-half',
    params: [
      T('title', '标题', '英伟达档案'),
      T('rows', '字段（名称,内容｜…）', '成立,1993 年 4 月|地点,加州桑尼维尔|最初主营,图形芯片'),
      R('openSec', '翻开用时', 'anim', 0.2, 3, 0.05, 0.7, '秒'),
      R('rowSec', '每行用时', 'anim', 0.05, 1.5, 0.05, 0.35, '秒'),
      B('stamp', '最后盖印章', 'look', true),
      { ...T('stampText', '印章上的字', '已归档'), when: [{ key: 'stamp', is: [true] }] }
    ],
    sounds: [ORG_SFX, { at: 0.3, sfx: 'scroll', gain: -12 }, { at: 0.9, sfx: 'data', gain: -18 }, { at: 2.0, sfx: 'stamp', gain: -10 }],
    draw: companyProfile
  },
  {
    id: 'org-tree', cn: '投资控股关系树', cat: 'tf-org', family: 'tech', sec: 6, still: 2.2, aspect: [0.8, 2.2], alpha: true, fit: 'tall',
    tags: ['结构', '控股', '母公司', '子公司', '股权', '非营利', '分出', '关系'],
    note: '口播讲公司结构（谁控股谁、母公司下面有哪些、从哪家分出来的）时用：根节点落下，连线往下长出子节点，点名的那个亮起。',
    defaults: { yaw: 10, pitch: 8 }, layout: 'host-panel',
    params: [
      T('title', '标题', 'OpenAI 的结构'),
      T('root', '根节点', 'OpenAI 基金会（非营利）'),
      T('children', '子节点（逗号隔开）', 'OpenAI Group 公益公司,微软 约 27%,员工和投资人'),
      R('depthGap', '层间前后距离', 'look', 0, 1, 0.05, 0.5),
      R('growSec', '连线长出用时', 'anim', 0.2, 3, 0.05, 0.8, '秒'),
      R('highlight', '高亮第几个子节点（0 = 不高亮）', 'look', 0, 6, 1, 2)
    ],
    sounds: [ORG_SFX, { at: 0.25, sfx: 'thud', gain: -12 }, { at: 0.75, sfx: 'data-transfer', gain: -16 }, { at: 1.95, sfx: 'ding', gain: -12 }],
    draw: orgTree
  },
  {
    id: 'milestone-flip', cn: '年份翻牌', cat: 'tf-org', family: 'tech', sec: 6, still: 2.4, aspect: [0.9, 2.6], alpha: true, fit: 'any',
    tags: ['年份', '日期', '那一天', '成立', '里程碑', '翻牌', '时间', '宣布'],
    note: '口播说到一个关键日期（年份或年月日）时用：机场翻牌器每一位数字快速翻动，依次停到那个日期，下面翻起事件。',
    defaults: { yaw: 10, pitch: 8 }, layout: 'host-push',
    params: [
      T('title', '翻牌上的日期 / 年份', '2015-12-11'),
      T('event', '下面的事件', 'OpenAI 宣布成立'),
      R('flipSpeed', '翻页速度（次 / 秒）', 'anim', 3, 30, 1, 14),
      R('settleSec', '每一位错开停下', 'anim', 0.03, 0.6, 0.01, 0.15, '秒'),
      C('flapColor', '翻片颜色', '#141B26')
    ],
    sounds: [ORG_SFX, { at: 0.3, sfx: 'tick', gain: -10 }, { at: 0.9, sfx: 'tick', gain: -10 }, { at: 2.1, sfx: 'thud', gain: -10 }],
    draw: milestoneFlip
  },
  {
    id: 'product-launch', cn: '发布会卡', cat: 'tf-org', family: 'tech', sec: 6, still: 1.9, aspect: [0.8, 2.2], alpha: true, fit: 'any',
    tags: ['发布', '发布会', '新产品', '推出', '上线', '亮相', '第一款', '型号'],
    note: '口播说到「某天发布了某个产品」时用：发布会舞台背板、两道光锥扫过，产品名牌从地面升起，下面翻起日期和一句话。',
    uses: ['logo'], defaults: { yaw: 8, pitch: 6 }, layout: 'card-wall',
    params: [
      T('title', '产品名', 'GPT-4'),
      T('date', '日期', '2023-03-14'),
      T('sub', '一句话', '能看懂图片'),
      B('beam', '光锥', 'look', true),
      { ...C('beamColor', '光锥颜色', '#BFE9FF'), when: [{ key: 'beam', is: [true] }] },
      { ...R('beamSweep', '光锥摆动幅度', 'anim', 0, 45, 1, 18, '°'), when: [{ key: 'beam', is: [true] }] },
      R('riseSec', '名牌升起用时', 'anim', 0.2, 3, 0.05, 0.7, '秒')
    ],
    sounds: [ORG_SFX, { at: 0.2, sfx: 'riser', gain: -16 }, { at: 1.2, sfx: 'reveal', gain: -10 }],
    draw: productLaunch
  },
  {
    id: 'versus-duel', cn: '两家对决', cat: 'tf-org', family: 'tech', sec: 6, still: 1.6, aspect: [1, 2.6], alpha: true, fit: 'wide',
    tags: ['对决', '对比', '竞争', 'VS', '两家', '谁先', '对手', '较量'],
    note: '口播拿两家公司 / 两个产品对比时用：左右两块卡从两边冲进来、相向倾斜，中间 VS 砸下来一震，两边亮出各自的情况。',
    defaults: { yaw: 0, pitch: 6 }, layout: 'host-fold',
    params: [
      T('title', '标题', '谁先上市'),
      T('left', '左边（名字,说明）', 'Anthropic,2026-11-19 上市'),
      T('right', '右边（名字,说明）', 'OpenAI,2026 年不上市'),
      Sel('leftLogo', '左边 logo', 'look', 'anthropic', LOGO_PICK),
      Sel('rightLogo', '右边 logo', 'look', 'openai', LOGO_PICK),
      T('vsText', '中间的字', 'VS'),
      R('tiltIn', '相向倾角', 'look', 0, 45, 1, 18, '°'),
      R('crashSec', '冲入用时', 'anim', 0.15, 2, 0.05, 0.5, '秒'),
      { ...R('shake', 'VS 落下时的震动', 'anim', 0, 1, 0.05, 0.5), when: [{ key: 'vsText', not: [''] }] }
    ],
    sounds: [ORG_SFX, { at: 0.3, sfx: 'whoosh-soft', gain: -10 }, { at: 1.1, sfx: 'thud', gain: -8 }],
    draw: versusDuel
  },
  {
    id: 'quote-card', cn: '名言卡', cat: 'tf-org', family: 'tech', sec: 6, still: 2.0, aspect: [0.9, 2.2], alpha: true, fit: 'any',
    tags: ['名言', '说过', '一句话', '引用', '原话', '故事', '据说', '难题'],
    note: '口播引用一句话、一个小故事或一句结论时用：立体大引号先砸下来，文字一行行出现，最后署名。',
    defaults: { yaw: 12, pitch: 6 }, layout: 'overlay-side',
    params: [
      T('quote', '引用的话', '两个人名字谁在前，靠抛硬币决定'),
      T('by', '署名', '惠普创立 · 1939'),
      Sel('quoteMark', '引号样式', 'look', 'en', [['en', '“ ” 弯引号'], ['cn', '「 」直角引号'], ['bar', '▍ 竖条']]),
      R('markDepth', '引号厚度（层数）', 'look', 1, 12, 1, 6),
      R('lineSec', '每行出现用时', 'anim', 0.1, 2, 0.05, 0.45, '秒')
    ],
    sounds: [ORG_SFX, { at: 0.45, sfx: 'thud', gain: -10 }, { at: 0.75, sfx: 'reveal', gain: -16 }],
    draw: quoteCard
  },
  {
    id: 'news-headline', cn: '新闻标题', cat: 'tf-org', family: 'tech', sec: 6, still: 1.7, aspect: [0.7, 1.9], alpha: true, fit: 'any',
    tags: ['新闻', '报道', '标题', '宣布', '离开', '辞任', '发布', '首次'],
    note: '口播说到「某报道 / 某公告说……」或一条新闻时用：报纸转着飞进来摊平，大标题盖上去，再盖一个日期章。',
    defaults: { yaw: 10, pitch: 6 }, layout: 'split-half',
    params: [
      T('title', '大标题', '硅谷 · Silicon Valley'),
      T('source', '报头（来源）', '《电子新闻》'),
      { ...T('date', '日期章', '1971-01-11'), when: [{ key: 'stamp', is: [true] }] },
      R('spinIn', '飞入旋转圈数', 'anim', 0, 3, 0.25, 1),
      Sel('paper', '纸色', 'look', 'news', [['news', '旧报纸'], ['white', '白纸'], ['dark', '深色']]),
      B('stamp', '日期章', 'look', true)
    ],
    sounds: [ORG_SFX, { at: 0.1, sfx: 'whoosh-soft', gain: -10 }, { at: 0.9, sfx: 'thud', gain: -12 }, { at: 1.3, sfx: 'stamp', gain: -10 }],
    draw: newsHeadline
  }
]

export const ORG_CARDS: TfCard[] = [
  {
    id: 'timeline-ruler',
    cn: '3D 时间刻度尺',
    cat: 'tf-org',
    family: 'tech',
    sec: 6,
    still: 2.55,
    aspect: [0.8, 2.4],
    alpha: true,
    fit: 'wide',
    tags: ['年份', '时间', '那一年', '成立', '上市', '发布', '历史', '时间线', '刻度'],
    note: '口播说到「某一年发生了什么」时用：刻度尺从起始年滚到那一年，游标停住，年份牌从尺子上翻起，下面写事件。',
    defaults: { yaw: 12, pitch: 10, appear: 'tip' },
    layout: 'split-half',
    params: [
      T('title', '年份牌上的大字（空 = 年份）', '1999'),
      T('event', '事件', '上市 + GeForce 256'),
      R('from', '刻度尺起始年', 'text', 1900, 2030, 1, 1990),
      R('to', '刻度尺结束年', 'text', 1910, 2040, 1, 2026),
      R('year', '停在哪一年', 'text', 1900, 2040, 1, 1999),
      R('rollSec', '滚动用时', 'anim', 0.3, 4, 0.05, 1.6, '秒'),
      R('ticks', '每隔几年标一个年份', 'look', 1, 20, 1, 5)
    ],
    sounds: [
      { at: 0.05, sfx: 'whoosh-soft', gain: -14 },
      { at: 0.3, sfx: 'scroll', gain: -12 },
      { at: 1.9, sfx: 'reveal', gain: -12 }
    ],
    draw: timelineRuler
  },
  ...ORG_MORE
]
