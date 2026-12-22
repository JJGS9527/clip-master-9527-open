/**
 * 三维动效「十万个不小心 · 二维 MG」的布景：横版侧视的扁平 MG 场景，地面以下是剖面（坑里、水里看得见）。
 *
 * 一层层画：天空（不动）→ 远山（视差 0.3）→ 中景（0.65）→ 地面和布景（1，和主角同一层）→ 主角 → 前景（坑里的水面、粪水盖在人身上）。
 * 世界坐标：地面 y = 0（往上为负），布景横向大约 -1100 … 1100；位置（spots）只有 x，站在地面上。
 */
import { O2_INK, clamp, disc, hash, paint, rr, rgba, shade, type G } from './fxEb7Oops2dKit'

/** 镜头：世界点 (cx, cy) 落在画面正中，1 单位 = S 像素 */
export type O2View = { W: number; H: number; cx: number; cy: number; S: number; rot: number; zoom: number }

/** 坑 / 水：剖面里的一个空腔，里面装着液体 */
export type O2Hole = { x0: number; x1: number; depth: number; surface: number; liquid: string; kind: 'pit' | 'water' }

export type O2SetDef = {
  id: string
  cn: string
  start: string
  hole?: string
  holes: Record<string, O2Hole>
  spots: Record<string, { x: number; cn: string }>
  back: (g: G, v: O2View, t: number) => void
  front: (g: G, v: O2View, t: number) => void
}

/** 视差层：p = 1 就是世界坐标；p 越小动得越少（远景） */
export function withLayer(g: G, v: O2View, p: number, fn: () => void): void {
  const S = v.S / v.zoom * (1 + (v.zoom - 1) * p)
  g.save()
  g.translate(v.W / 2, v.H / 2)
  if (v.rot) g.rotate(v.rot)
  g.scale(S, S)
  g.translate(-v.cx * p, -v.cy * (p < 1 ? Math.max(0.35, p) : 1))
  try {
    fn()
  } finally {
    g.restore()
  }
}

function sky(g: G, v: O2View, top: string, bottom: string, t: number, sun = true): void {
  const gr = g.createLinearGradient(0, 0, 0, v.H)
  gr.addColorStop(0, top)
  gr.addColorStop(1, bottom)
  g.fillStyle = gr
  g.fillRect(0, 0, v.W, v.H)
  const u = Math.min(v.W, v.H) / 100
  if (sun) {
    const sx = v.W * 0.8 - v.cx * 0.02 * u
    const sy = v.H * 0.16
    g.fillStyle = 'rgba(255,240,180,0.35)'
    g.beginPath()
    g.arc(sx, sy, u * 11, 0, Math.PI * 2)
    g.fill()
    g.fillStyle = '#ffe28a'
    g.beginPath()
    g.arc(sx, sy, u * 7, 0, Math.PI * 2)
    g.fill()
  }
  // 云：慢慢飘（视差很小）
  for (let i = 0; i < 5; i += 1) {
    const w = u * (14 + hash(i, 4) * 10)
    const span = v.W + w * 4
    const x = ((hash(i, 1) * span + t * u * (0.6 + hash(i, 2))) % span) - w * 2 - v.cx * 0.04 * u
    const y = v.H * (0.08 + hash(i, 3) * 0.22)
    g.fillStyle = 'rgba(255,255,255,0.92)'
    g.beginPath()
    g.ellipse(x, y, w, w * 0.32, 0, 0, Math.PI * 2)
    g.ellipse(x - w * 0.42, y + w * 0.06, w * 0.5, w * 0.28, 0, 0, Math.PI * 2)
    g.ellipse(x + w * 0.38, y - w * 0.08, w * 0.55, w * 0.34, 0, 0, Math.PI * 2)
    g.fill()
  }
}

/** 一排连绵的山（远景） */
function hills(g: G, color: string, base: number, amp: number, seed: number): void {
  g.beginPath()
  g.moveTo(-4000, 3000)
  for (let x = -4000; x <= 4000; x += 160) g.lineTo(x, base - amp * (0.55 + 0.45 * Math.sin(x * 0.0021 + seed) * Math.sin(x * 0.0007 + seed * 2)))
  g.lineTo(4000, 3000)
  g.closePath()
  g.fillStyle = color
  g.fill()
}

/** 地面：表面一条 + 剖面泥土（分层、小石子），挖掉坑 / 水的空腔 */
function ground(g: G, surface: string, soil: string, holes: O2Hole[]): void {
  g.save()
  g.beginPath()
  g.rect(-4000, 0, 8000, 3000)
  for (const h of holes) {
    // 空腔挖掉（逆时针）
    g.moveTo(h.x0, 0)
    g.lineTo(h.x0 + 14, h.depth)
    g.lineTo(h.x1 - 14, h.depth)
    g.lineTo(h.x1, 0)
    g.closePath()
  }
  g.clip('evenodd')
  g.fillStyle = soil
  g.fillRect(-4000, 0, 8000, 3000)
  g.fillStyle = shade(soil, -0.12)
  g.fillRect(-4000, 150, 8000, 3000)
  g.fillStyle = shade(soil, -0.22)
  g.fillRect(-4000, 380, 8000, 3000)
  for (let i = 0; i < 70; i += 1) {
    const x = -2400 + hash(i, 7) * 4800
    const y = 40 + hash(i, 8) * 520
    g.fillStyle = rgba(shade(soil, -0.35), 0.6)
    g.beginPath()
    g.ellipse(x, y, 8 + hash(i, 9) * 12, 5 + hash(i, 10) * 6, 0, 0, Math.PI * 2)
    g.fill()
  }
  g.fillStyle = surface
  g.fillRect(-4000, 0, 8000, 16)
  g.fillStyle = shade(surface, -0.15)
  g.fillRect(-4000, 13, 8000, 5)
  g.restore()
  for (const h of holes) {
    // 空腔里面：暗一点的后墙 + 液体
    g.beginPath()
    g.moveTo(h.x0, 0)
    g.lineTo(h.x0 + 14, h.depth)
    g.lineTo(h.x1 - 14, h.depth)
    g.lineTo(h.x1, 0)
    g.closePath()
    g.fillStyle = shade(soil, -0.45)
    g.fill()
    g.beginPath()
    g.moveTo(h.x0 + 2, h.surface)
    g.lineTo(h.x0 + 14, h.depth)
    g.lineTo(h.x1 - 14, h.depth)
    g.lineTo(h.x1 - 2, h.surface)
    g.closePath()
    g.fillStyle = shade(h.liquid, -0.25)
    g.fill()
  }
}

/** 液体的前面一层（盖在掉进去的人身上，半透明，水面有波纹） */
function liquidFront(g: G, h: O2Hole, t: number): void {
  g.beginPath()
  g.moveTo(h.x0 + 2, h.surface)
  for (let x = h.x0 + 2; x <= h.x1 - 2; x += 10) g.lineTo(x, h.surface + Math.sin(x * 0.05 + t * 3) * 3)
  g.lineTo(h.x1 - 14, h.depth)
  g.lineTo(h.x0 + 14, h.depth)
  g.closePath()
  g.fillStyle = rgba(h.liquid, h.kind === 'water' ? 0.62 : 0.84)
  g.fill()
  g.beginPath()
  for (let x = h.x0 + 2; x <= h.x1 - 2; x += 10) {
    const y = h.surface + Math.sin(x * 0.05 + t * 3) * 3
    if (x === h.x0 + 2) g.moveTo(x, y)
    else g.lineTo(x, y)
  }
  g.lineWidth = 4
  g.strokeStyle = rgba('#ffffff', h.kind === 'water' ? 0.7 : 0.25)
  g.stroke()
  // 坑壁一圈墨线
  g.beginPath()
  g.moveTo(h.x0, 0)
  g.lineTo(h.x0 + 14, h.depth)
  g.lineTo(h.x1 - 14, h.depth)
  g.lineTo(h.x1, 0)
  g.lineWidth = 4
  g.strokeStyle = rgba(O2_INK, 0.55)
  g.stroke()
}

function tree(g: G, x: number, s: number, round = true): void {
  rr(g, x - 12 * s, -150 * s, 24 * s, 150 * s, 6 * s)
  paint(g, '#8a5a35', 3)
  if (round) {
    disc(g, x - 40 * s, -170 * s, 58 * s, '#5bb85c', 3)
    disc(g, x + 42 * s, -180 * s, 62 * s, '#5bb85c', 3)
    disc(g, x, -230 * s, 72 * s, '#6cc66b', 3)
    disc(g, x - 22 * s, -250 * s, 22 * s, rgba('#ffffff', 0.18), 0)
  } else {
    for (let i = 0; i < 3; i += 1) {
      g.beginPath()
      g.moveTo(x, -330 * s + i * 60 * s)
      g.lineTo(x + (80 - i * 10) * s, -170 * s + i * 50 * s)
      g.lineTo(x - (80 - i * 10) * s, -170 * s + i * 50 * s)
      g.closePath()
      paint(g, i % 2 ? '#3f9a5a' : '#4aa864', 3)
    }
  }
}

function bush(g: G, x: number, s = 1): void {
  disc(g, x - 30 * s, -26 * s, 30 * s, '#5bb85c', 3)
  disc(g, x + 26 * s, -24 * s, 28 * s, '#5bb85c', 3)
  disc(g, x, -42 * s, 34 * s, '#6cc66b', 3)
}

function rock(g: G, x: number, s = 1): void {
  g.beginPath()
  g.moveTo(x - 60 * s, 4)
  g.quadraticCurveTo(x - 58 * s, -50 * s, x - 10 * s, -58 * s)
  g.quadraticCurveTo(x + 50 * s, -60 * s, x + 64 * s, 4)
  g.closePath()
  paint(g, '#a8adb5', 3)
  g.beginPath()
  g.moveTo(x - 20 * s, -40 * s)
  g.quadraticCurveTo(x + 10 * s, -50 * s, x + 30 * s, -30 * s)
  g.lineWidth = 4
  g.strokeStyle = rgba('#ffffff', 0.4)
  g.stroke()
}

function wheat(g: G, x0: number, x1: number, t: number, h = 120): void {
  for (let x = x0; x < x1; x += 22) {
    const k = hash(x, 3)
    const hh = h * (0.8 + k * 0.4)
    const sway = Math.sin(t * 1.6 + x * 0.02) * 6
    g.beginPath()
    g.moveTo(x, 4)
    g.quadraticCurveTo(x + sway * 0.4, -hh * 0.5, x + sway, -hh)
    g.lineWidth = 3
    g.strokeStyle = '#c99b3a'
    g.stroke()
    g.beginPath()
    g.ellipse(x + sway, -hh - 12, 6, 16, sway * 0.02, 0, Math.PI * 2)
    g.fillStyle = k > 0.5 ? '#f2c14e' : '#e6b23c'
    g.fill()
  }
}

function fence(g: G, x0: number, x1: number, color = '#d9a35a'): void {
  rr(g, x0, -64, x1 - x0, 10, 3)
  paint(g, color, 2.5)
  rr(g, x0, -34, x1 - x0, 10, 3)
  paint(g, color, 2.5)
  for (let x = x0; x <= x1; x += 70) {
    g.beginPath()
    g.moveTo(x - 9, 0)
    g.lineTo(x - 9, -80)
    g.lineTo(x, -92)
    g.lineTo(x + 9, -80)
    g.lineTo(x + 9, 0)
    g.closePath()
    paint(g, shade(color, 0.08), 2.5)
  }
}

function house(g: G, x: number, w: number, h: number, wall: string, roof: string, door = true): void {
  rr(g, x - w / 2, -h, w, h, 4)
  paint(g, wall, 3.5)
  g.beginPath()
  g.moveTo(x - w / 2 - 26, -h + 4)
  g.lineTo(x, -h - w * 0.42)
  g.lineTo(x + w / 2 + 26, -h + 4)
  g.closePath()
  paint(g, roof, 3.5)
  if (door) {
    rr(g, x - 30, -110, 60, 110, 8)
    paint(g, '#8a5a35', 3)
    disc(g, x + 18, -55, 4.5, '#f2c14e', 1.5)
  }
  for (const side of [-1, 1]) {
    rr(g, x + side * w * 0.3 - 26, -h * 0.72, 52, 46, 5)
    paint(g, '#bfe6f7', 3)
    g.beginPath()
    g.moveTo(x + side * w * 0.3, -h * 0.72)
    g.lineTo(x + side * w * 0.3, -h * 0.72 + 46)
    g.lineWidth = 3
    g.strokeStyle = O2_INK
    g.stroke()
  }
}

function outhouse(g: G, x: number): void {
  rr(g, x - 64, -200, 128, 200, 4)
  paint(g, '#b9864f', 3.5)
  for (let i = -48; i <= 48; i += 32) {
    g.beginPath()
    g.moveTo(x + i, -196)
    g.lineTo(x + i, -4)
    g.lineWidth = 2.5
    g.strokeStyle = rgba(O2_INK, 0.35)
    g.stroke()
  }
  g.beginPath()
  g.moveTo(x - 80, -196)
  g.lineTo(x + 80, -230)
  g.lineTo(x + 80, -206)
  g.lineTo(x - 80, -176)
  g.closePath()
  paint(g, '#8a5a35', 3.5)
  rr(g, x - 38, -162, 76, 158, 6)
  paint(g, '#a87542', 3)
  // 门上的月牙
  g.save()
  g.beginPath()
  g.arc(x, -134, 13, 0, Math.PI * 2)
  g.fillStyle = O2_INK
  g.fill()
  g.globalCompositeOperation = 'source-over'
  g.beginPath()
  g.arc(x + 6, -138, 12, 0, Math.PI * 2)
  g.fillStyle = '#a87542'
  g.fill()
  g.restore()
}

function pitRim(g: G, h: O2Hole): void {
  // 坑边几块歪掉的木板
  g.save()
  g.translate(h.x0 - 10, -4)
  g.rotate(-0.12)
  rr(g, -60, -8, 80, 14, 4)
  paint(g, '#b9864f', 3)
  g.restore()
  g.save()
  g.translate(h.x1 + 10, -2)
  g.rotate(0.18)
  rr(g, -16, -8, 90, 14, 4)
  paint(g, '#a87542', 3)
  g.restore()
}

function reeds(g: G, x0: number, x1: number, t: number): void {
  for (let x = x0; x < x1; x += 18) {
    const k = hash(x, 5)
    const hh = 90 + k * 70
    const sway = Math.sin(t * 1.4 + x * 0.03) * 5
    g.beginPath()
    g.moveTo(x, 6)
    g.quadraticCurveTo(x, -hh * 0.6, x + sway, -hh)
    g.lineWidth = 3.5
    g.strokeStyle = '#5a9a3a'
    g.stroke()
    if (k > 0.45) {
      rr(g, x + sway - 5, -hh - 24, 10, 28, 5)
      paint(g, '#8a5a35', 0)
    }
  }
}

function flowers(g: G, x0: number, x1: number): void {
  for (let x = x0; x < x1; x += 46) {
    const k = hash(x, 11)
    if (k < 0.4) continue
    g.beginPath()
    g.moveTo(x, 2)
    g.lineTo(x, -22)
    g.lineWidth = 2.5
    g.strokeStyle = '#4a9a4a'
    g.stroke()
    disc(g, x, -26, 7, k > 0.7 ? '#ff8fb8' : '#ffd23f', 0)
    disc(g, x, -26, 3, '#ffffff', 0)
  }
}

const H = (x0: number, x1: number, depth: number, surface: number, liquid: string, kind: O2Hole['kind']): O2Hole => ({ x0, x1, depth, surface, liquid, kind })

export const O2_SETS: O2SetDef[] = [
  {
    id: 'farm',
    cn: '农村：麦田、土路、茅房、粪坑（剖面看得见坑里）',
    start: 'road',
    hole: 'pit',
    holes: { pit: H(-60, 190, 250, 40, '#7a5a2a', 'pit') },
    spots: {
      road: { x: -640, cn: '路上' },
      field: { x: -880, cn: '麦田里' },
      edge: { x: -150, cn: '坑边' },
      pit: { x: 65, cn: '粪坑' },
      outhouse: { x: 470, cn: '茅房门口' },
      far: { x: 820, cn: '远处' }
    },
    back: (g, v, t) => {
      sky(g, v, '#8fd3f4', '#e3f6ff', t)
      withLayer(g, v, 0.3, () => {
        hills(g, '#e8c872', -40, 220, 1)
        hills(g, '#d4b05a', 10, 140, 3)
      })
      withLayer(g, v, 0.65, () => {
        tree(g, -900, 0.8)
        tree(g, 980, 0.75, false)
        fence(g, -420, 420, '#c99b5a')
      })
      withLayer(g, v, 1, () => {
        const holes = [O2_SETS[0]?.holes.pit as O2Hole]
        ground(g, '#d9b47a', '#9a6a3a', holes)
        wheat(g, -1200, -760, t)
        wheat(g, 640, 1300, t, 110)
        outhouse(g, 470)
        pitRim(g, holes[0] as O2Hole)
        rock(g, -300, 0.6)
      })
    },
    front: (g, v, t) => {
      withLayer(g, v, 1, () => liquidFront(g, O2_SETS[0]?.holes.pit as O2Hole, t))
    }
  },
  {
    id: 'meadow',
    cn: '野外：草地、大树、石头、野花',
    start: 'center',
    holes: {},
    spots: {
      center: { x: 0, cn: '草地中间' },
      tree: { x: -520, cn: '树下' },
      rock: { x: 360, cn: '石头边' },
      far: { x: 820, cn: '远处' }
    },
    back: (g, v, t) => {
      sky(g, v, '#86cdf2', '#e6f7ff', t)
      withLayer(g, v, 0.3, () => {
        hills(g, '#a6d98a', -30, 230, 2)
        hills(g, '#8fcb74', 20, 150, 5)
      })
      withLayer(g, v, 0.65, () => {
        tree(g, -1000, 0.7, false)
        tree(g, 260, 0.6, false)
        tree(g, 1100, 0.7)
      })
      withLayer(g, v, 1, () => {
        ground(g, '#7fbf4d', '#8a5a35', [])
        tree(g, -620, 1.05)
        bush(g, 120)
        rock(g, 470)
        tree(g, 900, 0.9, false)
        flowers(g, -1200, 1200)
      })
    },
    front: () => undefined
  },
  {
    id: 'yard',
    cn: '家门口：小房子、院子、栅栏、木箱',
    start: 'yard',
    holes: {},
    spots: {
      door: { x: -300, cn: '门口' },
      yard: { x: 120, cn: '院子' },
      tree: { x: -760, cn: '树下' },
      crate: { x: 470, cn: '木箱边' }
    },
    back: (g, v, t) => {
      sky(g, v, '#8fd3f4', '#eaf8ff', t)
      withLayer(g, v, 0.3, () => hills(g, '#a6d98a', -20, 200, 4))
      withLayer(g, v, 0.65, () => {
        house(g, 760, 260, 180, '#f4e0c0', '#c4503f', false)
        tree(g, -1050, 0.7)
      })
      withLayer(g, v, 1, () => {
        ground(g, '#7fbf4d', '#8a5a35', [])
        house(g, -300, 330, 240, '#fff1d6', '#e8573a')
        tree(g, -820, 1)
        fence(g, 250, 1250)
        rr(g, 420, -96, 100, 96, 6)
        paint(g, '#c8913f', 3.5)
        g.beginPath()
        g.moveTo(420, -96)
        g.lineTo(520, 0)
        g.moveTo(520, -96)
        g.lineTo(420, 0)
        g.lineWidth = 4
        g.strokeStyle = shade('#c8913f', -0.3)
        g.stroke()
        flowers(g, -100, 240)
      })
    },
    front: () => undefined
  },
  {
    id: 'pond',
    cn: '池塘边：水面（剖面看得见水下）、芦苇、大树',
    start: 'shore',
    hole: 'water',
    holes: { water: H(-60, 640, 300, 22, '#4aa3df', 'water') },
    spots: {
      shore: { x: -360, cn: '岸边' },
      water: { x: 280, cn: '水里' },
      tree: { x: -760, cn: '树下' },
      far: { x: 860, cn: '对岸' }
    },
    back: (g, v, t) => {
      sky(g, v, '#86cdf2', '#e6f7ff', t)
      withLayer(g, v, 0.3, () => hills(g, '#9fd486', -20, 210, 6))
      withLayer(g, v, 0.65, () => {
        tree(g, 1100, 0.7)
        tree(g, -1000, 0.7, false)
      })
      withLayer(g, v, 1, () => {
        const hole = O2_SETS[3]?.holes.water as O2Hole
        ground(g, '#7fbf4d', '#8a5a35', [hole])
        tree(g, -820, 1.05)
        reeds(g, -150, -60, t)
        reeds(g, 650, 760, t)
        // 水下：几根水草、一条小鱼
        for (let i = 0; i < 6; i += 1) {
          const x = hole.x0 + 60 + i * 100
          g.beginPath()
          g.moveTo(x, hole.depth)
          g.quadraticCurveTo(x + Math.sin(t * 2 + i) * 14, hole.depth - 60, x + Math.sin(t * 2 + i + 1) * 10, hole.depth - 110)
          g.lineWidth = 5
          g.strokeStyle = '#2f7a4a'
          g.stroke()
        }
        const fx = hole.x0 + 80 + (((t * 40) % 480) + 480) % 480
        g.beginPath()
        g.ellipse(fx, hole.depth - 120, 20, 10, 0, 0, Math.PI * 2)
        paint(g, '#f08a3a', 2.5)
      })
    },
    front: (g, v, t) => {
      withLayer(g, v, 1, () => liquidFront(g, O2_SETS[3]?.holes.water as O2Hole, t))
    }
  },
  {
    id: 'town',
    cn: '村口 / 街上：马路、几栋房子、路灯',
    start: 'road',
    holes: {},
    spots: {
      road: { x: -600, cn: '路上' },
      corner: { x: 0, cn: '路口' },
      door: { x: 420, cn: '房子门口' },
      far: { x: 860, cn: '远处' }
    },
    back: (g, v, t) => {
      sky(g, v, '#8fd3f4', '#f0f8ff', t)
      withLayer(g, v, 0.3, () => {
        for (let i = -12; i < 12; i += 1) {
          const w = 120 + hash(i, 2) * 80
          const h = 160 + hash(i, 3) * 260
          rr(g, i * 190, -h, w, h + 600, 4)
          paint(g, i % 2 ? '#b9c7d8' : '#a6b6ca', 0)
        }
      })
      withLayer(g, v, 0.65, () => {
        house(g, -900, 260, 200, '#f4e0c0', '#4f8fd8', false)
        house(g, 980, 240, 190, '#fde2e2', '#5bb85c', false)
      })
      withLayer(g, v, 1, () => {
        ground(g, '#8a8f98', '#6b6f78', [])
        g.fillStyle = '#ffffff'
        for (let x = -1400; x < 1400; x += 120) g.fillRect(x, 5, 60, 5)
        house(g, 420, 300, 230, '#fff1d6', '#e8573a')
        house(g, -460, 280, 210, '#e9f2ff', '#4f8fd8', false)
        rr(g, -8, -300, 16, 300, 5)
        paint(g, '#4a4f57', 3)
        rr(g, -8, -306, 70, 14, 6)
        paint(g, '#4a4f57', 3)
        disc(g, 56, -286, 14, '#ffe28a', 3)
      })
    },
    front: () => undefined
  },
  {
    id: 'kitchen',
    cn: '厨房（室内）：灶台、水池、冰箱、窗户',
    start: 'center',
    holes: {},
    spots: {
      stove: { x: -330, cn: '灶台前' },
      center: { x: 0, cn: '厨房中间' },
      sink: { x: 170, cn: '水池边' },
      fridge: { x: 480, cn: '冰箱前' }
    },
    back: (g, v, t) => {
      g.fillStyle = '#fdf0d5'
      g.fillRect(0, 0, v.W, v.H)
      withLayer(g, v, 1, () => {
        // 墙砖
        g.fillStyle = '#fdf0d5'
        g.fillRect(-2000, -1400, 4000, 1400)
        g.strokeStyle = rgba('#d9b98a', 0.55)
        g.lineWidth = 3
        for (let y = -300; y < -100; y += 50) {
          g.beginPath()
          g.moveTo(-620, y)
          g.lineTo(300, y)
          g.stroke()
        }
        for (let x = -620; x <= 300; x += 50) {
          g.beginPath()
          g.moveTo(x, -300)
          g.lineTo(x, -100)
          g.stroke()
        }
        // 窗户
        rr(g, -150, -560, 240, 190, 10)
        paint(g, '#bfe6f7', 4)
        g.beginPath()
        g.moveTo(-30, -560)
        g.lineTo(-30, -370)
        g.moveTo(-150, -465)
        g.lineTo(90, -465)
        g.lineWidth = 4
        g.strokeStyle = O2_INK
        g.stroke()
        // 地板
        g.fillStyle = '#c8913f'
        g.fillRect(-4000, 0, 8000, 3000)
        g.fillStyle = shade('#c8913f', -0.15)
        for (let x = -2000; x < 2000; x += 160) g.fillRect(x, 0, 4, 3000)
        g.fillRect(-4000, 0, 8000, 6)
        // 灶台柜 + 灶
        rr(g, -560, -100, 600, 100, 4)
        paint(g, '#f4f4f0', 3.5)
        rr(g, -580, -118, 640, 20, 4)
        paint(g, '#8a8f98', 3)
        for (const x of [-420, -250]) {
          g.beginPath()
          g.ellipse(x, -122, 50, 9, 0, 0, Math.PI * 2)
          paint(g, '#2b2d42', 3)
        }
        // 锅（会冒热气）
        rr(g, -470, -186, 100, 62, 14)
        paint(g, '#4a4f57', 3.5)
        for (let i = 0; i < 3; i += 1) {
          const y = -200 - ((t * 40 + i * 30) % 90)
          g.beginPath()
          g.moveTo(-440 + i * 20, y + 30)
          g.quadraticCurveTo(-430 + i * 20, y + 15, -440 + i * 20, y)
          g.lineWidth = 5
          g.strokeStyle = rgba('#ffffff', clamp(1 - ((t * 40 + i * 30) % 90) / 90))
          g.stroke()
        }
        // 水池柜
        rr(g, 60, -100, 230, 100, 4)
        paint(g, '#cfe8ff', 3.5)
        rr(g, 50, -118, 250, 20, 4)
        paint(g, '#8a8f98', 3)
        rr(g, 160, -170, 10, 52, 4)
        paint(g, '#c9ced6', 2.5)
        rr(g, 160, -172, 50, 10, 4)
        paint(g, '#c9ced6', 2.5)
        // 冰箱
        rr(g, 420, -330, 150, 330, 16)
        paint(g, '#f4f4f0', 3.5)
        g.beginPath()
        g.moveTo(420, -210)
        g.lineTo(570, -210)
        g.lineWidth = 3.5
        g.strokeStyle = O2_INK
        g.stroke()
        rr(g, 436, -300, 8, 60, 4)
        paint(g, '#8a8f98', 2)
        rr(g, 436, -190, 8, 80, 4)
        paint(g, '#8a8f98', 2)
      })
    },
    front: () => undefined
  },
  {
    id: 'blank',
    cn: '空白底（只有一条地平线，道具自己摆）',
    start: 'center',
    holes: {},
    spots: {
      center: { x: 0, cn: '中间' },
      left: { x: -440, cn: '左边' },
      right: { x: 440, cn: '右边' },
      far: { x: 820, cn: '远处' }
    },
    back: (g, v) => {
      g.fillStyle = '#fff6df'
      g.fillRect(0, 0, v.W, v.H)
      const u = Math.min(v.W, v.H) / 100
      g.fillStyle = rgba('#e8c872', 0.35)
      for (let y = u * 3; y < v.H; y += u * 6) for (let x = ((y / (u * 6)) % 2) * u * 3; x < v.W; x += u * 6) g.fillRect(x, y, u * 0.6, u * 0.6)
      withLayer(g, v, 1, () => {
        g.fillStyle = '#f2dfb0'
        g.fillRect(-4000, 0, 8000, 3000)
        g.fillStyle = O2_INK
        g.fillRect(-4000, -2, 8000, 5)
      })
    },
    front: () => undefined
  }
]

export function o2Set(id: string): O2SetDef {
  return O2_SETS.find((s) => s.id === id) ?? (O2_SETS[0] as O2SetDef)
}
