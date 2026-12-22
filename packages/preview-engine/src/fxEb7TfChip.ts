/**
 * 风格18「3D 科技金融卡」· 芯片与算力（tf-chip）。
 */
import { E, clamp, hash, mixColor, rgba } from './motionLib/kit'
import { R, Sel, T } from './fxWgKit'
import { chain, headText, mRx, mS, mT, slab, txt, type Mat, type TfCard, type Tx } from './fxEb7TfKit'
import { CHIP_A_CARDS } from './fxEb7TfChipA'
import { CHIP_B_CARDS } from './fxEb7TfChipB'

// ── chip-die 芯片核心阵列 ────────────────────────────────────────────

function chipDie(x: Tx): void {
  const { fw, fh, sc, pal, root } = x
  const cols = Math.round(clamp(x.n('cells', 8), 2, 16))
  const rows = x.n('rows', 0) > 0 ? Math.round(clamp(x.n('rows', 0), 1, 12)) : cols
  const order = x.s('lightOrder', 'row')
  const lightSec = clamp(x.n('lightSec', 1.4), 0.2, 4)
  const lift = clamp(x.n('lift', 0.5), 0, 1.5)
  const horiz = fw / fh >= 1.2
  // 布局：横向 = 左字右芯片；竖向 = 上字下芯片
  let q: number
  let capW: number
  let capH: number
  let chipX = 0
  let chipY = 0
  let capX = 0
  let capY = 0
  if (horiz) {
    q = Math.min(fh * 0.96, fw * 0.54)
    capW = fw - q - fw * 0.04
    capH = Math.min(fh * 0.7, capW * 0.75)
    chipX = fw / 2 - q / 2
    capX = -fw / 2 + capW / 2
  } else {
    capH = Math.min(fh * 0.3, fw * 0.4)
    capW = fw
    q = Math.min(fw * 0.82, fh - capH - fh * 0.04)
    capY = -fh / 2 + capH / 2
    chipY = fh / 2 - q / 2
  }
  // 标题牌
  const title = x.s('title', 'GeForce 256')
  const sub = x.s('sub', '1999 · 第一款 GPU')
  slab(x, chain(root, mT(capX, capY, 0)), capW, capH, (g, w, h) => {
    const y = headText(x, g, w, h, title, { sub, logo: true, size: Math.min(h * 0.28, w * 0.13) })
    // 下面一行小芯片规格条
    const pad = Math.min(w, h) * 0.07
    const bh = Math.max(4, h * 0.035)
    const lit = x.k(0.6, lightSec)
    g.fillStyle = pal.chip
    g.fillRect(pad, Math.min(h - pad - bh, y + h * 0.08), w - pad * 2, bh)
    const gr = g.createLinearGradient(pad, 0, w - pad, 0)
    gr.addColorStop(0, pal.acc)
    gr.addColorStop(1, pal.acc2)
    g.fillStyle = gr
    g.fillRect(pad, Math.min(h - pad - bh, y + h * 0.08), (w - pad * 2) * lit, bh)
  })
  // 芯片：基板倾斜升起
  const kRise = x.k(0.02, 0.75, E.outBack)
  const tilt = 72 - 44 * kRise
  const mChip: Mat = chain(root, mT(chipX, chipY + (1 - kRise) * q * 0.25, 0), mRx(tilt))
  const die = q * 0.7
  slab(x, mChip, q, q, (g, w, h) => {
    // 封装上的金手指 / 走线
    const n = 14
    g.fillStyle = rgba(pal.acc, pal.dark ? 0.55 : 0.7)
    for (let i = 0; i < n; i += 1) {
      const p = w * (0.12 + (0.76 * (i + 0.5)) / n)
      const s = w * 0.022
      g.fillRect(p - s / 2, h * 0.035, s, h * 0.05)
      g.fillRect(p - s / 2, h * 0.915, s, h * 0.05)
      g.fillRect(w * 0.035, p - s / 2, w * 0.05, s)
      g.fillRect(w * 0.915, p - s / 2, w * 0.05, s)
    }
    g.strokeStyle = rgba(pal.acc2, 0.5)
    g.lineWidth = Math.max(1, w * 0.004)
    g.strokeRect((w - die) / 2 - w * 0.02, (h - die) / 2 - w * 0.02, die + w * 0.04, die + w * 0.04)
  }, { d: Math.max(x.thick, q * 0.04) })
  // 裸片阵列
  const gap = die * 0.018
  const cw = (die - gap * (cols - 1)) / cols
  const chh = (die - gap * (rows - 1)) / rows
  const plateW = die * 0.44
  const plateH = die * 0.28
  const total = cols * rows
  const tLabel = 0.6 + lightSec
  const kPlate = x.k(tLabel, 0.45, E.outBack)
  const orderOf = (cI: number, rI: number): number => {
    if (order === 'random') return hash(rI * 31 + cI, 5)
    if (order === 'spiral') {
      const dx = cI - (cols - 1) / 2
      const dy = rI - (rows - 1) / 2
      const ang = (Math.atan2(dy, dx) / (Math.PI * 2) + 1) % 1
      return clamp((Math.hypot(dx, dy) / Math.hypot(cols / 2, rows / 2)) * 0.8 + ang * 0.2, 0, 1)
    }
    return (rI * cols + cI) / Math.max(1, total - 1)
  }
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      const cx = -die / 2 + cw / 2 + c * (cw + gap)
      const cy = -die / 2 + chh / 2 + r * (chh + gap)
      if (kPlate > 0.05 && Math.abs(cx) < plateW / 2 + cw * 0.3 && Math.abs(cy) < plateH / 2 + chh * 0.3) continue
      const k = x.k(0.6 + orderOf(c, r) * lightSec * 0.85, 0.22)
      const hc = q * 0.012 + lift * q * 0.06 * k
      const u = (c + r) / Math.max(1, cols + rows - 2)
      const on = mixColor(pal.acc, pal.acc2, u)
      const off = pal.dark ? '#1B2638' : '#B9C2CF'
      sc.box(mChip, cx, cy, -hc / 2, cw, chh, hc, {
        fill: mixColor(off, on, k * 0.55),
        front: { fill: mixColor(off, on, k), glow: k > 0.5 ? on : undefined, glowA: (k - 0.5) * 1.2, glowBlur: 10 * x.U, flat: k > 0.9 },
        layer: 1
      })
    }
  }
  // 中间的标签块
  if (kPlate > 0.01) {
    const hp = q * 0.05
    const mPlate = chain(mChip, mT(0, 0, -hp / 2), mS(Math.max(0.01, kPlate)))
    const label = x.s('label', 'GPU')
    sc.box(mPlate, 0, 0, 0, plateW, plateH, hp, {
      fill: pal.dark ? '#22324C' : '#D5DCE6',
      front: {
        tex: (g, w, h) => {
          const gr = g.createLinearGradient(0, 0, w, h)
          gr.addColorStop(0, pal.dark ? '#0F1C30' : '#FFFFFF')
          gr.addColorStop(1, pal.dark ? '#18283F' : '#E6EBF2')
          g.fillStyle = gr
          g.fillRect(0, 0, w, h)
          g.strokeStyle = pal.acc
          g.lineWidth = Math.max(1, h * 0.04)
          g.strokeRect(h * 0.05, h * 0.05, w - h * 0.1, h - h * 0.1)
          txt(g, label, w / 2, h / 2, { size: h * 0.5, weight: 900, fam: 'num', color: pal.accInk, align: 'center', maxW: w * 0.86, bg: pal.dark ? '#14233A' : '#F0F3F7' })
        },
        texBg: pal.dark ? '#14233A' : '#F0F3F7',
        glow: pal.acc,
        glowA: 0.8,
        glowBlur: 18 * x.U
      },
      layer: 2
    })
  }
  // 半透明金属盖：一开始盖着，基板立起来时掀开
  const kLid = x.k(0.25, 0.6, E.in2)
  if (kLid < 0.999) {
    const mLid = chain(mChip, mT(0, -kLid * q * 0.35, -q * 0.06 - kLid * q * 0.5))
    sc.box(mLid, 0, 0, 0, die * 1.08, die * 1.08, q * 0.02, { fill: pal.dark ? '#9AA7B8' : '#C9D0DA', alpha: 0.45 * (1 - kLid), edge: rgba('#FFFFFF', 0.4 * (1 - kLid)), layer: 3, noFit: true })
  }
}

export const CHIP_CARDS: TfCard[] = [
  {
    id: 'chip-die',
    cn: '芯片核心阵列',
    cat: 'tf-chip',
    family: 'tech',
    sec: 6,
    still: 2.3,
    aspect: [0.7, 2.2],
    alpha: true,
    fit: 'any',
    tags: ['芯片', 'GPU', 'CPU', '核心', '集成电路', '晶体管', '算力', '并行', 'IC'],
    note: '口播说到某一款芯片 / GPU / 集成电路，或者「很多核心一起算」时用：封装升起、盖子掀开、核心一块块点亮，中间亮出芯片名。',
    uses: ['logo'],
    defaults: { yaw: 16, pitch: 8, appear: 'tip' },
    layout: 'pip-corner',
    params: [
      T('title', '标题（芯片名）', 'GeForce 256'),
      T('sub', '副标题', '1999 · 第一款 GPU'),
      T('label', '中间标签块上的字', 'GPU'),
      R('cells', '每行核心数', 'look', 2, 16, 1, 8),
      R('rows', '核心行数（0 = 和每行一样）', 'look', 0, 12, 1, 0),
      Sel('lightOrder', '点亮顺序', 'anim', 'row', [
        ['row', '按行'],
        ['spiral', '从中间往外'],
        ['random', '随机']
      ]),
      R('lightSec', '核心点亮用时', 'anim', 0.3, 3, 0.05, 1.4, '秒'),
      R('lift', '点亮时核心抬起高度', 'look', 0, 1.5, 0.05, 0.5)
    ],
    sounds: [
      { at: 0.05, sfx: 'whoosh-soft', gain: -14 },
      { at: 0.6, sfx: 'computer', gain: -16 },
      { at: 2.0, sfx: 'sci-powerup', gain: -14 }
    ],
    draw: chipDie
  },
  ...CHIP_A_CARDS,
  ...CHIP_B_CARDS
]
