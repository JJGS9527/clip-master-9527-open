/**
 * 风格18「3D 科技金融卡」· 片头 · 章节 · 结尾（tf-common）：title-hero chapter-gate ending-cta（FEAT-006）。
 */
import { E, clamp, lerp, mixColor, rgba } from './motionLib/kit'
import { B, C, R, T } from './fxWgKit'
import { c01, chain, mApply, mRotAt, mS, mT, slab, txt, type Mat, type TfCard, type Tx } from './fxEb7TfKit'
import { acc2Bar, dk, flat, tile, tileBg, wrap } from './fxEb7TfB6'

// ── title-hero 片头 3D 大标题 ────────────────────────────────────────

function titleHero(x: Tx): void {
  const { fw, fh, sc, pal, root } = x
  const title = x.s('title', '为什么英伟达会成就如此高的市值')
  const sub = x.s('sub', '从显卡公司到 AI 算力之王')
  const kicker = x.s('kicker', '科技 · 金融')
  const ext = Math.round(clamp(x.n('extrude', 0.5), 0, 1) * 12)
  const ring = x.b('ring', true)
  const pushSec = clamp(x.n('pushSec', 0.9), 0.2, 3)
  const kP = x.k(0, pushSec, E.out3)
  const m: Mat = chain(root, mT(0, 0, lerp(fh * 2.2, 0, kP)))
  const g0 = x.c
  let fs = Math.min(fh * 0.16, fw * 0.11)
  let lines = wrap(g0, title, fs, 900, fw * 0.9, 2)
  if (lines.length > 1) {
    fs = Math.min(fh * 0.13, fw * 0.085)
    lines = wrap(g0, title, fs, 900, fw * 0.92, 3)
  }
  const lh = fs * 1.25
  const blockH = lines.length * lh
  const ty = -fh * 0.06
  // 背后光环
  if (ring) {
    const kR = x.k(pushSec * 0.6, 0.8)
    const rr = Math.min(fw * 0.48, fh * 0.6)
    const a0 = x.t * 1.2
    sc.custom(m, [0, ty, fh * 0.15], (c, P) => {
      const q = P(mApply(m, [0, ty, fh * 0.15]))
      const e = P(mApply(m, [rr, ty, fh * 0.15]))
      if (!q || !e) return
      const r = Math.hypot(e.x - q.x, e.y - q.y)
      c.globalAlpha *= kR
      c.strokeStyle = rgba(pal.acc, 0.35)
      c.lineWidth = Math.max(2, r * 0.012)
      c.beginPath()
      c.ellipse(q.x, q.y, r, r * 0.42, 0, 0, Math.PI * 2)
      c.stroke()
      c.shadowColor = pal.acc2
      c.shadowBlur = r * 0.08
      c.strokeStyle = pal.acc2
      c.lineWidth = Math.max(3, r * 0.024)
      c.beginPath()
      c.ellipse(q.x, q.y, r, r * 0.42, 0, a0, a0 + Math.PI * 0.6 * kR)
      c.stroke()
    }, { layer: 1 })
  }
  // 地台
  const floorY = fh / 2 - fh * 0.1
  sc.box(m, 0, floorY, fh * 0.05, fw * 0.9, fh * 0.03, fh * 0.3, {
    fill: dk(x, '#101C30', '#C3CAD6'),
    top: {
      tex: (g, w, h) => {
        g.fillStyle = dk(x, '#0E1A2E', '#E3E8EF')
        g.fillRect(0, 0, w, h)
        g.strokeStyle = rgba(pal.acc, 0.7 * clamp(x.n('grid', 0.5), 0, 1))
        g.lineWidth = Math.max(1, w * 0.002)
        for (let i = 1; i < 16; i += 1) {
          g.beginPath()
          g.moveTo((w * i) / 16, 0)
          g.lineTo((w * i) / 16, h)
          g.stroke()
        }
      }
    },
    layer: 1
  })
  // 挤出的立体字：后面一层层深色，最前面一层亮色
  lines.forEach((l, i) => {
    const y = ty - blockH / 2 + lh * (i + 0.5)
    const qw = fw * 0.96
    const qh = fs * 1.3
    const layerTex = (col: string, bg: string, floor: boolean) => (g: CanvasRenderingContext2D, w: number, h: number): void => {
      txt(g, l, w / 2, h / 2, { size: fs, weight: 900, color: col, align: 'center', maxW: w * 0.98, bg, floor })
    }
    for (let e = ext; e >= 1; e -= 1) {
      sc.quad(m, -qw / 2, y - qh / 2, e * fs * 0.035, qw, qh, { layer: 2, flat: true, texBg: '#FFFFFF', tex: layerTex(mixColor(pal.acc, '#000000', 0.45 + 0.4 * (e / Math.max(1, ext))), '#FFFFFF', false) })
    }
    sc.quad(m, -qw / 2, y - qh / 2, 0, qw, qh, { layer: 3, flat: true, texBg: '#0A1226', tex: layerTex('#FFFFFF', '#0A1226', true) })
  })
  // 小标签和副标题：推近后出现
  const kS = x.k(pushSec, 0.45, E.outBack)
  if (kS > 0.01 && kicker) {
    const kw = Math.min(fw * 0.4, fs * (kicker.length * 0.6 + 1.6))
    const face = mixColor(pal.acc, '#000000', 0.45)
    tile(x, chain(m, mT(0, ty - blockH / 2 - fs * 0.75, -fs * 0.2), mS(kS)), 0, 0, 0, kw, fs * 0.62, fs * 0.15, {
      col: pal.acc, face, layer: 4, glow: 0.5,
      paint: (g, w, h) => txt(g, kicker, w / 2, h / 2, { size: h * 0.56, weight: 800, color: '#FFFFFF', align: 'center', maxW: w * 0.9, bg: face })
    })
  }
  const kSub = x.k(pushSec + 0.15, 0.45)
  if (kSub > 0.01 && sub) {
    const sw = fw * 0.8
    slab(x, chain(m, mT(0, ty + blockH / 2 + fs * 0.85, -fs * 0.1), mRotAt(0, -fs * 0.4, 0, 70 * (1 - kSub), 0)), sw, fs * 0.9, (g, w, h) => {
      acc2Bar(x, g, w, h)
      txt(g, sub, w / 2, h / 2, { size: h * 0.55, weight: 700, color: pal.ink, align: 'center', maxW: w * 0.92 })
    }, { layer: 4 })
  }
}

// ── chapter-gate 章节门牌 ────────────────────────────────────────────

function chapterGate(x: Tx): void {
  const { fw, fh, sc, pal, root } = x
  const no = x.s('no', '01')
  const title = x.s('title', '起点')
  const passSec = clamp(x.n('passSec', 0.8), 0.2, 3)
  const frameCol = x.s('frameColor', '#2A3B5C') || '#2A3B5C'
  const kRise = x.k(0, 0.6, E.outBack)
  const kNo = x.k(0.55, 0.45, E.outBack)
  const tPass = 1.1
  const kPass = x.k(tPass, passSec, E.in3)
  const gw = Math.min(fw * 0.7, fh * 0.75)
  const gh = Math.min(fh * 0.8, gw * 1.2)
  const bar = gw * 0.08
  const gy = -fh / 2 + gh / 2 + fh * 0.02
  const fade = 1 - c01((kPass - 0.4) / 0.6)
  if (fade > 0.001) {
    const m: Mat = chain(root, mT(0, gy, lerp(0, -fh * 0.1, kPass)), mT(0, gh / 2, 0), mS(1, Math.max(0.01, kRise), 1), mT(0, -gh / 2, 0))
    const st = { fill: frameCol, top: { fill: mixColor(frameCol, '#FFFFFF', 0.2) }, front: { fill: mixColor(frameCol, pal.acc, 0.2), edge: pal.acc, edgeW: 2 * x.U, glow: pal.acc, glowA: 0.6, glowBlur: 18 * x.U }, layer: 2, alpha: fade }
    // 门框进深跟「卡片厚度」走（默认 0.05 = 原来的进深）
    const dz = x.thick / (0.05 * Math.min(fw, fh))
    sc.box(m, -gw / 2 + bar / 2, 0, 0, bar, gh, bar * 1.4 * dz, st)
    sc.box(m, gw / 2 - bar / 2, 0, 0, bar, gh, bar * 1.4 * dz, st)
    sc.box(m, 0, -gh / 2 + bar * 0.9, 0, gw, bar * 1.8, bar * 1.6 * dz, st)
    sc.box(m, 0, gh / 2 - bar * 0.25, 0, gw * 1.06, bar * 0.5, bar * 2.2 * dz, { ...st, front: { fill: frameCol } })
    // 门楣上的编号牌：翻出来
    if (kNo > 0.01) {
      const face = mixColor(pal.acc, '#000000', 0.45)
      tile(x, chain(m, mRotAt(0, -gh / 2 + bar * 1.8, -bar, -90 * (1 - kNo), 0)), 0, -gh / 2 + bar * 0.9, -bar * 1.1, gw * 0.42, bar * 1.5, bar * 0.4, {
        col: pal.acc, face, layer: 3, alpha: fade,
        paint: (g, w, h) => {
          txt(g, x.s('label', 'CHAPTER'), w * 0.08, h / 2, { size: h * 0.28, weight: 800, color: '#FFFFFF', bg: face, floor: false })
          txt(g, no, w * 0.92, h / 2, { size: h * 0.62, weight: 900, fam: 'num', color: '#FFFFFF', align: 'right', bg: face })
        }
      })
    }
    // 门里的光
    sc.quad(m, -gw / 2 + bar, -gh / 2 + bar * 1.8, bar * 0.5, gw - bar * 2, gh - bar * 2.3, {
      layer: 1, flat: true, alpha: fade * 0.9,
      tex: (g, w, h) => {
        const gr = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, Math.max(w, h) * 0.6)
        gr.addColorStop(0, rgba(pal.acc, 0.45))
        gr.addColorStop(1, rgba(pal.acc2, 0.05))
        g.fillStyle = gr
        g.fillRect(0, 0, w, h)
      }
    })
  }
  // 穿过门以后：章节名
  const kT = x.k(tPass + passSec * 0.55, 0.5, E.outBack)
  if (kT > 0.01) {
    const tw = Math.min(fw * 0.86, fh * 1.3)
    const th = Math.min(fh * 0.42, tw * 0.45)
    slab(x, chain(root, mT(0, gy, 0), mS(lerp(0.4, 1, kT))), tw, th, (g, w, h) => {
      acc2Bar(x, g, w, h)
      txt(g, `第 ${no} 章`, w / 2, h * 0.28, { size: h * 0.16, weight: 800, fam: 'num', color: pal.accInk, align: 'center', maxW: w * 0.9 })
      txt(g, title, w / 2, h * 0.62, { size: h * 0.36, weight: 900, color: pal.ink, align: 'center', maxW: w * 0.9 })
    }, { layer: 4 })
  }
}

// ── ending-cta 结尾关注卡 ────────────────────────────────────────────

function iconFor(g: CanvasRenderingContext2D, name: string, cx: number, cy: number, r: number, col: string): void {
  g.save()
  g.fillStyle = col
  g.strokeStyle = col
  g.lineWidth = r * 0.22
  g.beginPath()
  if (/赞|喜欢|like/i.test(name)) {
    g.moveTo(cx, cy + r * 0.8)
    g.bezierCurveTo(cx - r * 1.4, cy - r * 0.1, cx - r * 0.6, cy - r * 1.1, cx, cy - r * 0.35)
    g.bezierCurveTo(cx + r * 0.6, cy - r * 1.1, cx + r * 1.4, cy - r * 0.1, cx, cy + r * 0.8)
    g.fill()
  } else if (/收藏|星|star/i.test(name)) {
    for (let i = 0; i < 10; i += 1) {
      const a = -Math.PI / 2 + (i * Math.PI) / 5
      const rr = i % 2 ? r * 0.45 : r
      if (i) g.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr)
      else g.moveTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr)
    }
    g.closePath()
    g.fill()
  } else if (/关注|订阅|follow/i.test(name)) {
    g.moveTo(cx - r * 0.8, cy)
    g.lineTo(cx + r * 0.8, cy)
    g.moveTo(cx, cy - r * 0.8)
    g.lineTo(cx, cy + r * 0.8)
    g.stroke()
  } else {
    g.arc(cx, cy, r * 0.6, 0, Math.PI * 2)
    g.fill()
  }
  g.restore()
}

function endingCta(x: Tx): void {
  const { fw, fh, pal, root } = x
  let btns = flat(x, 'buttons', '关注,点赞,收藏').slice(0, 4)
  if (!btns.length) btns = ['关注']
  const n = btns.length
  const pressSec = clamp(x.n('pressSec', 0.35), 0.1, 1.5)
  const pulse = clamp(x.n('pulse', 0.5), 0, 1)
  const t0 = 0.7
  const tEnd = t0 + n * pressSec
  slab(x, root, fw, fh, (g, w, h) => {
    acc2Bar(x, g, w, h)
    const pad = Math.min(w, h) * 0.08
    txt(g, x.s('title', '关注我，下期见'), w / 2, pad + h * 0.12, { size: Math.min(h * 0.14, w * 0.09), weight: 900, color: pal.ink, align: 'center', maxW: w - pad * 2 })
    const kS = x.k(tEnd + 0.1, 0.45)
    if (kS > 0.01) txt(g, x.s('sub', '下一期：为什么 AI 这么缺内存'), w / 2, h - pad - h * 0.06, { size: Math.min(h * 0.07, w * 0.05), weight: 700, color: pal.accInk, align: 'center', maxW: w - pad * 2, a: kS })
  })
  const bw = Math.min((fw * 0.86) / n * 0.82, fh * 0.42)
  const bh = Math.min(fh * 0.26, bw * 0.7)
  btns.forEach((b, i) => {
    const tp = t0 + i * pressSec
    const u = c01((x.T - tp) / pressSec)
    const press = u > 0 && u < 1 ? Math.sin(u * Math.PI) : 0
    const on = x.T >= tp + pressSec * 0.5 ? 1 : 0
    const br = x.T > tEnd ? 1 + pulse * 0.05 * Math.sin((x.T - tEnd) * 4 + i * 0.9) : 1
    const cx = (i - (n - 1) / 2) * ((fw * 0.86) / n)
    const face = on ? mixColor(pal.acc, '#000000', 0.35) : tileBg(x)
    tile(x, chain(root, mT(cx, fh * 0.04, -x.thick - bh * 0.25 + press * bh * 0.22), mS(br)), 0, 0, 0, bw, bh, bh * 0.4, {
      col: on ? pal.acc : dk(x, '#22324F', '#C9D0DA'), face, layer: 2, glow: on * 0.7,
      paint: (g, w, h) => {
        iconFor(g, b, w * 0.3, h / 2, h * 0.2, on ? '#FFFFFF' : pal.accInk)
        txt(g, b, w * 0.64, h / 2, { size: h * 0.3, weight: 900, color: on ? '#FFFFFF' : pal.ink, align: 'center', maxW: w * 0.5, bg: face })
      }
    })
  })
}

export const COMMON_CARDS: TfCard[] = [
  {
    id: 'title-hero', cn: '片头 3D 大标题', cat: 'tf-common', family: 'common', sec: 6, still: 1.5, aspect: [0.7, 2.4], alpha: false, fit: 'any',
    tags: ['片头', '标题', '开场', '这一期', '今天聊', '为什么', '是什么', '发展史'],
    note: '片头第一步用：立体挤出的大标题从远处推近，背后光环扫过，落定后出小标签和副标题。标题、副标题、小标签都改成这一期的内容。',
    defaults: { yaw: 0, pitch: 4, appear: 'fly', drift: 2 }, layout: 'full-stage',
    params: [
      T('title', '大标题', '为什么英伟达会成就如此高的市值'),
      T('sub', '副标题（空 = 不显示）', '从显卡公司到 AI 算力之王'),
      T('kicker', '小标签（空 = 不显示）', '科技 · 金融'),
      R('extrude', '标题挤出厚度', 'look', 0, 1, 0.05, 0.5),
      B('ring', '背后光环', 'look', true),
      R('pushSec', '推近用时', 'anim', 0.2, 3, 0.05, 0.9, '秒')
    ],
    sounds: [{ at: 0.02, sfx: 'riser', gain: -14 }, { at: 0.85, sfx: 'thud', gain: -8 }, { at: 1.1, sfx: 'reveal', gain: -12 }],
    draw: titleHero
  },
  {
    id: 'chapter-gate', cn: '章节门牌', cat: 'tf-common', family: 'common', sec: 4, still: 2.4, aspect: [0.7, 2.2], alpha: false, fit: 'any',
    tags: ['章节', '第一部分', '接下来', '下面', '开始讲', '历史', '换个话题', '第二章'],
    note: '换章节时用：门框立起、门楣翻出编号，镜头推进穿过门，落定后亮出章节名。',
    defaults: { yaw: 0, pitch: 4, appear: 'tip', drift: 2 }, layout: 'zoom-through',
    params: [
      T('no', '章节编号', '01'),
      T('title', '章节名', '起点'),
      T('label', '门楣上的小字', 'CHAPTER'),
      R('passSec', '穿门用时', 'anim', 0.2, 3, 0.05, 0.8, '秒'),
      C('frameColor', '门框颜色', '#2A3B5C')
    ],
    sounds: [{ at: 0.05, sfx: 'thud', gain: -12 }, { at: 0.6, sfx: 'tick', gain: -10 }, { at: 1.1, sfx: 'whoosh-soft', gain: -8 }, { at: 1.85, sfx: 'reveal', gain: -12 }],
    draw: chapterGate
  },
  {
    id: 'ending-cta', cn: '结尾关注卡', cat: 'tf-common', family: 'common', sec: 6, still: 2.2, aspect: [0.8, 2.2], alpha: false, fit: 'any',
    tags: ['结尾', '关注', '点赞', '收藏', '下期', '再见', '订阅', '感谢'],
    note: '最后一步用：卡片翻正，关注 / 点赞 / 收藏按钮依次按下，最后出下一期预告。',
    defaults: { yaw: 0, pitch: 4, appear: 'flip', drift: 2 }, layout: 'full-stage',
    params: [
      T('title', '标题', '关注我，下期见'),
      T('sub', '下一期预告', '下一期：为什么 AI 这么缺内存'),
      T('buttons', '按钮（逗号隔开，最多 4 个）', '关注,点赞,收藏'),
      R('pressSec', '每个按钮用时', 'anim', 0.1, 1.5, 0.05, 0.35, '秒'),
      R('pulse', '按完后按钮呼吸', 'anim', 0, 1, 0.05, 0.5)
    ],
    sounds: [{ at: 0.05, sfx: 'whoosh-soft', gain: -12 }, { at: 0.8, sfx: 'tick', gain: -8 }, { at: 1.15, sfx: 'tick', gain: -8 }, { at: 1.5, sfx: 'tick', gain: -8 }, { at: 1.95, sfx: 'ding', gain: -10 }],
    draw: endingCta
  }
]
