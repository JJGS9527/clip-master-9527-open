/**
 * 风格18「3D 科技金融卡」· 内存与存储（tf-mem）。
 */
import { E, clamp, mixColor, rgba } from './motionLib/kit'
import { R, T } from './fxWgKit'
import { c01, chain, headText, mRx, mRy, mT, rollNum, slab, txt, type Mat, type TfCard, type Tx } from './fxEb7TfKit'
import { MEM_A_CARDS } from './fxEb7TfMemA'
import { MEM_B_CARDS } from './fxEb7TfMemB'

// ── hbm-stack HBM 层层堆叠 ───────────────────────────────────────────

function hbmStack(x: Tx): void {
  const { fw, fh, sc, pal, root } = x
  const layers = Math.round(clamp(x.n('layers', 12), 2, 16))
  const gapK = clamp(x.n('gap', 0.35), 0, 1.5)
  const tsvN = Math.round(clamp(x.n('tsv', 6), 1, 14))
  const tsvGlow = clamp(x.n('tsvGlow', 1), 0, 2)
  const dropSec = clamp(x.n('dropSec', 1.6), 0.3, 4)
  const vert = fw / fh < 1.15
  // 布局：竖向 = 上面塔、下面字牌；横向 = 左塔右字牌
  const towerW = vert ? fw * 0.9 : fw * 0.5
  const towerH = vert ? fh * 0.6 : fh
  const capW = vert ? fw : fw * 0.48
  const capH = vert ? fh * 0.36 : Math.min(fh * 0.8, capW * 0.85)
  const tX = vert ? 0 : -fw / 2 + towerW / 2
  const tY = vert ? -fh / 2 + towerH / 2 : 0
  const cX = vert ? 0 : fw / 2 - capW / 2
  const cY = vert ? fh / 2 - capH / 2 : 0
  const t0 = 0.25
  const landed = Math.min(layers, Math.floor(clamp((x.T - t0 - 0.3) / (dropSec / layers), 0, layers + 1)))
  // 字牌
  const title = x.s('title', 'HBM4 · 12 层堆叠')
  const sub = x.s('sub', '硅通孔把 12 层 DRAM 连起来')
  const value = x.s('value', '2048 位接口')
  slab(x, chain(root, mT(cX, cY, 0)), capW, capH, (g, w, h) => {
    const pad = Math.min(w, h) * 0.07
    const y = headText(x, g, w, h, title, { size: Math.min(h * 0.17, w * 0.085) })
    // 剩下的高度：大数字一行 + 说明一行
    const room = h - y - pad
    const big = Math.min(room * 0.62, w * 0.24)
    const by = y + big * 0.6
    const nw = txt(g, String(landed), pad, by, { size: big, weight: 900, fam: 'num', color: pal.accInk })
    txt(g, '层', pad + nw + big * 0.1, by + big * 0.16, { size: big * 0.36, weight: 700, color: pal.sub })
    const kV = x.k(t0 + dropSec + 0.5, 0.5)
    txt(g, rollNum(value, kV), w - pad, by + big * 0.1, { size: Math.min(big * 0.42, w * 0.07), weight: 800, fam: 'num', color: pal.acc2Ink, align: 'right', maxW: w * 0.46, a: Math.max(0.15, kV) })
    txt(g, sub, pad, Math.min(h - pad - room * 0.12, by + big * 0.62 + room * 0.14), { size: Math.min(room * 0.2, w * 0.05), weight: 500, color: pal.sub, maxW: w - pad * 2 })
  })
  // 塔：再往后倒一点、侧转，看得到顶面和侧面
  const mTower: Mat = chain(root, mT(tX, tY, 0), mRx(16), mRy(-24))
  const pw = Math.min(towerW * 0.72, towerH * 0.9)
  const pd = pw * 0.6
  const unit = (towerH * 0.62) / (layers * (1 + gapK) + 1.8)
  const lt = unit
  const gap = unit * gapK
  const baseY = towerH * 0.36
  // 底座（中介层）
  sc.box(mTower, 0, baseY + lt * 0.4, 0, pw * 1.12, lt * 0.8, pd * 1.12, { fill: pal.dark ? '#16233A' : '#C7CFDA', top: { fill: pal.dark ? '#1E2E4A' : '#DCE2EA', edge: rgba(pal.acc, 0.3), edgeW: 1 }, layer: 1 })
  // 逻辑层
  const logicY = baseY - lt * 0.8
  sc.box(mTower, 0, logicY, 0, pw * 1.08, lt * 1.6, pd * 1.08, { fill: mixColor(pal.acc2, '#000000', 0.25), top: { fill: pal.acc2 }, layer: 1 })
  // DRAM 层：从上空依次落下
  const step = dropSec / layers
  const topY = logicY - lt * 0.8
  // 每层从整座塔的顶上（再高一点点）落到自己的位置：动作都在塔的外框里，不出卡片区域
  const stackTop = topY - layers * (lt + gap) + gap
  const dropFrom = stackTop - lt * 1.5
  sc.line(mTower, [[-pw / 2, dropFrom, 0], [pw / 2, dropFrom, 0]], 'rgba(0,0,0,0)', 1, { layer: 0, alpha: 0 })
  for (let i = 0; i < layers; i += 1) {
    const k = x.k(t0 + i * step, 0.35, E.outBounce)
    if (k <= 0.001) continue
    const yRest = topY - lt / 2 - i * (lt + gap)
    const y = yRest + (1 - k) * (dropFrom - yRest)
    const glow = i < landed ? 0.35 : 0
    sc.box(mTower, 0, y, 0, pw, lt, pd, {
      fill: pal.dark ? '#22344F' : '#AEB9C8',
      top: { fill: pal.dark ? '#2C4366' : '#E3E8EF', edge: rgba(pal.acc, 0.35 + glow), edgeW: 1.2 },
      front: { fill: pal.dark ? '#1A2940' : '#9AA6B6', edge: rgba(pal.acc, 0.25 + glow), edgeW: 1 },
      alpha: c01(k * 2.2),
      layer: 1
    })
  }
  // 硅通孔：贴着正面的发光细柱，从下往上点亮
  const kT = x.k(t0 + dropSec + 0.15, 0.7, E.io2)
  if (kT > 0.001 && tsvGlow > 0.001) {
    const yb = logicY + lt * 0.8
    const yt = topY - layers * (lt + gap) + gap
    const ye = yb + (yt - yb) * kT
    for (let j = 0; j < tsvN; j += 1) {
      const px = -pw / 2 + (pw * (j + 0.5)) / tsvN
      sc.line(mTower, [[px, yb, -pd / 2 - 1], [px, ye, -pd / 2 - 1]], rgba(pal.acc, Math.min(1, 0.45 + 0.4 * tsvGlow)), Math.max(1.5, pw * 0.012), { layer: 2, glow: 16 * x.U * tsvGlow, bias: 1e4 })
    }
  }
}

export const MEM_CARDS: TfCard[] = [
  {
    id: 'hbm-stack',
    cn: 'HBM 层层堆叠',
    cat: 'tf-mem',
    family: 'tech',
    sec: 6,
    still: 2.9,
    aspect: [0.55, 1.9],
    alpha: true,
    fit: 'tall',
    tags: ['HBM', '高带宽内存', '堆叠', 'DRAM', '硅通孔', 'TSV', '显存', '内存'],
    note: '口播说到 HBM、内存堆叠、几层 DRAM、硅通孔时用：一层层 DRAM 从上空落下叠成塔，通孔从下往上点亮，层数跟着数。',
    defaults: { yaw: 14, pitch: 8, appear: 'swing' },
    layout: 'overlay-side',
    params: [
      T('title', '标题', 'HBM4 · 12 层堆叠'),
      R('layers', '堆叠层数', 'text', 4, 16, 1, 12),
      T('sub', '说明', '硅通孔把 12 层 DRAM 连起来'),
      T('value', '右上角的规格', '2048 位接口'),
      R('gap', '层间距（层厚的倍数）', 'look', 0, 1.5, 0.05, 0.35),
      R('tsv', '硅通孔数量', 'look', 1, 14, 1, 6),
      R('tsvGlow', '硅通孔亮度', 'look', 0, 2, 0.05, 1),
      R('dropSec', '全部落下用时', 'anim', 0.6, 3.5, 0.05, 1.6, '秒')
    ],
    sounds: [
      { at: 0.05, sfx: 'whoosh-soft', gain: -14 },
      { at: 0.4, sfx: 'tick', gain: -14 },
      { at: 2.0, sfx: 'electric-charge', gain: -16 },
      { at: 2.6, sfx: 'data', gain: -14 }
    ],
    draw: hbmStack
  },
  ...MEM_A_CARDS,
  ...MEM_B_CARDS
]
