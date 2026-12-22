/**
 * 视频效果「三维动效」风格5「手绘科普」（fx-eb7s-sketch）：真人口播 + 手绘 MG 演示，整片一条加在口播片段上，不抠像。
 *
 * 画面全是手绘漫画：奶油色纸底上慢慢转的放射光、熔岩灯一样的色块、飘着的小涂鸦（闪电 / 六边形 / 星星），
 * 粗墨线 + 平涂 + 错版阴影，线条每秒「沸腾」8 次。主播装在一个手画的歪框里，每一段换一种版式：
 * - host   主播大框（关键词 / 标题 / 数字这种大字直接贴在主播胸前）
 * - side   演示在左、主播在右（竖屏：演示在上、主播在下）
 * - sideL  演示在右、主播在左（竖屏：主播在上、演示在下）
 * - corner 演示铺大，主播缩成角上一个圆框
 * - full   演示铺满，主播滑出画面
 * 版式之间用弹簧过去（会冲过头再回来）；带章节名的那一段先来一次「墨团转场」：一团颜料涨满整屏、写上章节名、中间开洞露出新版式。
 * 镜头一直在轻轻漂，每段开头弹一下，关键词砸下来时震一下。字幕是一条手写纸条（引擎把字幕交给 __sub / __subT）。
 *
 * 编排 plan 是 JSON：[{ t: 秒（相对效果条起点）, k: 场景, l: 版式, p: {字段}, c: 章节名 }]，由「编排工具」按原话对时间生成。
 * 场景（演示动画）在 fxEb7SciScenes.ts（通用）、fxEb7SciElec.ts（电学）、fxEb7SciChem.ts（化学）。
 */
import { drawHostCrop, solveHostCrop } from './hostFraming'
import { strParam as wstr, numParam as wnum } from './motionParams'
import type { Eb3EffectDef, Eb3Painter } from './fxEb3'
import { I, R, Sel, T, faceRect, frameOf, matteHead, timeOf } from './fxWgKit'
import {
  SCI_PALS,
  back,
  blobPts,
  boltPts,
  clamp,
  clamp01,
  dots,
  easeIn,
  easeOut,
  ellPts,
  grain,
  insetB,
  lerp,
  lerpBox,
  makeInk,
  mix,
  paint,
  popChars,
  prog,
  rectPts,
  rgba,
  rnd,
  sciPalOf,
  smooth,
  sparkle,
  spring,
  starPts,
  stroke,
  text,
  textWidth,
  wob,
  wrap,
  type Box,
  type Ctx,
  type Ink,
  type P
} from './fxEb7SciKit'
import { GEN_SCENES, type Props, type SceneDef } from './fxEb7SciScenes'
import { ELEC_SCENES } from './fxEb7SciElec'
import { CHEM_SCENES } from './fxEb7SciChem'

export const EB7SCI_ID = 'fx-eb7s-sketch'

/** 全部场景（工具按这份校验 plan、写说明） */
export const EB7SCI_SCENES: Record<string, SceneDef> = { ...GEN_SCENES, ...ELEC_SCENES, ...CHEM_SCENES }
export type Eb7SciLayout = 'host' | 'side' | 'sideL' | 'corner' | 'full'
export const EB7SCI_LAYOUTS: Array<{ id: Eb7SciLayout; cn: string }> = [
  { id: 'host', cn: '主播大框（大字贴在主播胸前）' },
  { id: 'side', cn: '演示在左、主播在右（竖屏：演示在上、主播在下）' },
  { id: 'sideL', cn: '演示在右、主播在左（竖屏：主播在上、演示在下）' },
  { id: 'corner', cn: '演示铺大、主播缩到角上圆框' },
  { id: 'full', cn: '演示铺满、主播滑出画面' }
]
const LAYOUT_SET = new Set<string>(EB7SCI_LAYOUTS.map((l) => l.id))

export const EB7SCI_EFFECT_ASSETS: Eb3EffectDef[] = [
  {
    id: EB7SCI_ID,
    name: '三维动效·手绘科普（整片，加在口播片段上，不抠像：手绘漫画背景，主播装在手画的歪框里，每段换版式弹过去，旁边是手绘 MG 演示——波形、发电机、变压器、输电线路、分子、化学反应、原子、烧瓶、燃烧、时间轴…；字幕是手写纸条）',
    category: 'eb3',
    durationFrames: 300,
    params: [
      T('plan', '编排（JSON：[{t:秒, k:场景, l:版式, p:{字段}, c:章节名}]）', ''),
      T('title', '左上角栏目名（空 = 不要）', ''),
      Sel('pal', '配色', 'look', 'psy', SCI_PALS.map((p) => [p.id, p.name])),
      Sel('theme', '背景小涂鸦', 'look', 'auto', [
        ['auto', '跟着这一段的学科'],
        ['elec', '电学（闪电 / 波形）'],
        ['chem', '化学（六边形 / 气泡）'],
        ['gen', '通用（星星 / 螺旋）']
      ]),
      R('boilFps', '线条抖动帧率（手绘感，0 = 不抖）', 'anim', 0, 12, 1, 8),
      R('wobble', '线条抖动幅度', 'anim', 0, 2, 0.05, 1),
      R('cam', '镜头运动强度', 'anim', 0, 2, 0.05, 1),
      R('subSize', '字幕字号（占短边）', 'look', 0.03, 0.08, 0.001, 0.05),
      R('grain', '纸纹', 'look', 0, 0.4, 0.01, 0.12),
      I('img1', '素材图 1（照片场景用）'),
      I('img2', '素材图 2'),
      I('img3', '素材图 3'),
      I('img4', '素材图 4')
    ]
  }
]
export const EB7SCI_IDS: ReadonlySet<string> = new Set([EB7SCI_ID])

// ── 编排 ─────────────────────────────────────────────────────────────

type Beat = { t: number; kind: string; lay: Eb7SciLayout; p: Props; ch: string; i: number; chIdx: number }
let planKey = ''
let planVal: Beat[] = []

function parsePlan(raw: string): Beat[] {
  if (raw === planKey) return planVal
  let list: unknown[] = []
  try {
    const j = JSON.parse(raw || '[]') as unknown
    list = Array.isArray(j) ? j : j && typeof j === 'object' && Array.isArray((j as Props).steps) ? ((j as Props).steps as unknown[]) : []
  } catch {
    list = []
  }
  const out: Beat[] = []
  for (const x of list) {
    if (!x || typeof x !== 'object') continue
    const o = x as Props
    const t = Number(o.t ?? o.at ?? o.sec)
    if (!Number.isFinite(t)) continue
    const kind = String(o.k ?? o.kind ?? '').trim()
    const lay0 = String(o.l ?? o.layout ?? '').trim()
    const p = o.p && typeof o.p === 'object' ? (o.p as Props) : o.props && typeof o.props === 'object' ? (o.props as Props) : {}
    const ch = String(o.c ?? o.chapter ?? '').trim()
    out.push({ t: Math.max(0, t), kind: EB7SCI_SCENES[kind] ? kind : '', lay: (LAYOUT_SET.has(lay0) ? lay0 : 'auto') as Eb7SciLayout, p, ch, i: 0, chIdx: 0 })
  }
  out.sort((a, b) => a.t - b.t)
  let chIdx = 0
  let side = 0
  out.forEach((b, i) => {
    b.i = i
    if (b.ch) chIdx += 1
    b.chIdx = chIdx
    if ((b.lay as string) === 'auto') {
      const def = EB7SCI_SCENES[b.kind]
      if (!def) b.lay = 'host'
      else if (def.big) b.lay = i % 2 ? 'full' : 'corner'
      else if (def.sticker && i % 3 === 0) b.lay = 'host'
      else {
        b.lay = side % 2 ? 'sideL' : 'side'
        side += 1
      }
    }
  })
  planKey = raw
  planVal = out
  return out
}

// ── 版式（随画面比例） ───────────────────────────────────────────────

type Lay = { host: Box; hr: number; scene: Box; subY: number; subW: number }

function layoutOf(id: Eb7SciLayout, W: number, H: number): Lay {
  const S = Math.min(W, H)
  const ar = W / H
  const m = S * 0.045
  const subH = S * 0.13
  if (ar >= 1.25) {
    const y0 = m
    const y1 = H - subH - m * 0.4
    const h = y1 - y0
    const subY = H - subH / 2 - m * 0.3
    switch (id) {
      case 'side':
        return { scene: { x: m, y: y0, w: W * 0.58 - m, h }, host: { x: W * 0.6 + m * 0.2, y: y0 + h * 0.06, w: W * 0.4 - m * 1.2, h: h * 0.88 }, hr: 0.12, subY, subW: W * 0.8 }
      case 'sideL':
        return { scene: { x: W * 0.42, y: y0, w: W * 0.58 - m, h }, host: { x: m, y: y0 + h * 0.06, w: W * 0.4 - m * 1.2, h: h * 0.88 }, hr: 0.12, subY, subW: W * 0.8 }
      case 'corner': {
        const hw = H * 0.36
        return { scene: { x: m, y: y0, w: W - m * 2 - hw * 0.62, h }, host: { x: W - m * 0.7 - hw, y: y1 - hw * 1.08 + m * 0.3, w: hw, h: hw * 1.08 }, hr: 1, subY, subW: W * 0.72 }
      }
      case 'full':
        return { scene: { x: m, y: y0, w: W - m * 2, h }, host: { x: W + m * 2, y: y0 + h * 0.25, w: W * 0.3, h: h * 0.6 }, hr: 0.5, subY, subW: W * 0.8 }
      default:
        return { scene: { x: m * 1.2, y: y0 + h * 0.12, w: W * 0.46, h: h * 0.76 }, host: { x: W * 0.33, y: y0, w: W * 0.67 - m, h }, hr: 0.08, subY, subW: W * 0.8 }
    }
  }
  if (ar <= 0.8) {
    const y0 = H * 0.06
    const subY = H * 0.83
    const y1 = subY - subH * 0.62
    const h = y1 - y0
    switch (id) {
      case 'side':
        return { scene: { x: m, y: y0, w: W - m * 2, h: h * 0.53 }, host: { x: m * 1.6, y: y0 + h * 0.56, w: W - m * 3.2, h: h * 0.44 }, hr: 0.12, subY, subW: W * 0.9 }
      case 'sideL':
        return { scene: { x: m, y: y0 + h * 0.44, w: W - m * 2, h: h * 0.56 }, host: { x: m * 1.6, y: y0, w: W - m * 3.2, h: h * 0.41 }, hr: 0.12, subY, subW: W * 0.9 }
      case 'corner': {
        const hw = W * 0.4
        return { scene: { x: m, y: y0, w: W - m * 2, h: h - hw * 0.78 }, host: { x: W - m - hw, y: y1 - hw * 1.08 + subH * 0.25, w: hw, h: hw * 1.08 }, hr: 1, subY, subW: W * 0.9 }
      }
      case 'full':
        return { scene: { x: m, y: y0, w: W - m * 2, h }, host: { x: W * 0.3, y: H + m * 2, w: W * 0.4, h: H * 0.3 }, hr: 0.5, subY, subW: W * 0.9 }
      default:
        return { scene: { x: m, y: y0 + h * 0.58, w: W - m * 2, h: h * 0.4 }, host: { x: m, y: y0, w: W - m * 2, h }, hr: 0.08, subY, subW: W * 0.9 }
    }
  }
  const y0 = m
  const y1 = H - subH - m * 0.3
  const h = y1 - y0
  const subY = H - subH / 2 - m * 0.2
  switch (id) {
    case 'side':
      return { scene: { x: m, y: y0, w: W * 0.62 - m, h }, host: { x: W * 0.63, y: y0 + h * 0.16, w: W * 0.37 - m, h: h * 0.68 }, hr: 0.14, subY, subW: W * 0.88 }
    case 'sideL':
      return { scene: { x: W * 0.38, y: y0, w: W * 0.62 - m, h }, host: { x: m, y: y0 + h * 0.16, w: W * 0.37 - m, h: h * 0.68 }, hr: 0.14, subY, subW: W * 0.88 }
    case 'corner': {
      const hw = W * 0.34
      return { scene: { x: m, y: y0, w: W - m * 2, h: h - hw * 0.62 }, host: { x: W - m - hw, y: y1 - hw * 1.08 + m * 0.6, w: hw, h: hw * 1.08 }, hr: 1, subY, subW: W * 0.88 }
    }
    case 'full':
      return { scene: { x: m, y: y0, w: W - m * 2, h }, host: { x: W + m * 2, y: y0 + h * 0.25, w: W * 0.35, h: h * 0.5 }, hr: 0.5, subY, subW: W * 0.88 }
    default:
      return { scene: { x: m, y: y0 + h * 0.34, w: W * 0.5, h: h * 0.6 }, host: { x: W * 0.3, y: y0, w: W * 0.7 - m, h }, hr: 0.08, subY, subW: W * 0.88 }
  }
}

const shrink = (b: Box, s: number): Box => ({ x: b.x + (b.w * (1 - s)) / 2, y: b.y + (b.h * (1 - s)) / 2, w: b.w * s, h: b.h * s })

// ── 背景 ─────────────────────────────────────────────────────────────

function background(k: Ink, W: number, H: number, chIdx: number, theme: string, cam: P): void {
  const { c, pal, t, S } = k
  c.fillStyle = pal.paper
  c.fillRect(0, 0, W, H)
  // 慢慢转的放射光
  const cx = W * 0.5 + Math.sin(t * 0.11) * W * 0.12 + cam[0] * 0.3
  const cy = H * 0.46 + Math.cos(t * 0.09) * H * 0.08 + cam[1] * 0.3
  const Rr = Math.hypot(W, H)
  const n = 22
  c.fillStyle = pal.paper2
  for (let i = 0; i < n; i += 2) {
    const a0 = (i / n) * Math.PI * 2 + t * 0.035
    const a1 = ((i + 1) / n) * Math.PI * 2 + t * 0.035
    c.beginPath()
    c.moveTo(cx, cy)
    c.lineTo(cx + Math.cos(a0) * Rr, cy + Math.sin(a0) * Rr)
    c.lineTo(cx + Math.cos(a1) * Rr, cy + Math.sin(a1) * Rr)
    c.closePath()
    c.fill()
  }
  // 熔岩灯色块
  for (let i = 0; i < 5; i += 1) {
    const col = pal.cycle[(i + chIdx * 2) % pal.cycle.length] as string
    const bx = W * (0.08 + rnd(i, 11) * 0.84) + Math.sin(t * (0.1 + rnd(i, 12) * 0.1) + i) * W * 0.06 + cam[0] * 0.45
    const by = H * (0.1 + rnd(i, 13) * 0.8) + Math.cos(t * (0.08 + rnd(i, 14) * 0.08) + i * 2) * H * 0.06 + cam[1] * 0.45
    const r = S * (0.14 + rnd(i, 15) * 0.14)
    const path = wob(k, blobPts(bx, by, r, i + 1, t * 0.6), true, 300 + i, 1.4)
    paint(k, path, mix(col, pal.paper, pal.dark ? 0.35 : 0.5), { shade: null, lw: k.lw * 0.7, ink: rgba(pal.ink, pal.dark ? 0.9 : 0.6) })
    dots(k, path, rgba(col, 1), 0.02, 0.24, 0.35)
  }
  // 飘着的小涂鸦
  for (let i = 0; i < 16; i += 1) {
    const sp = 0.012 + rnd(i, 21) * 0.02
    const x = ((rnd(i, 22) * 1.2 - 0.1) * W + Math.sin(t * 0.5 + i) * S * 0.02 + cam[0] * 0.7)
    const yy = ((((rnd(i, 23) - t * sp) % 1) + 1) % 1) * (H + S * 0.2) - S * 0.1 + cam[1] * 0.7
    const sz = S * (0.016 + rnd(i, 24) * 0.022)
    const rot = t * (rnd(i, 25) - 0.5) * 1.2 + i
    const col = pal.cycle[(i + chIdx) % pal.cycle.length] as string
    const kind = (theme === 'elec' ? ['bolt', 'plus', 'wave', 'ring'] : theme === 'chem' ? ['hex', 'bubble', 'plus', 'ring'] : ['star', 'spiral', 'plus', 'ring'])[i % 4] as string
    doodle(k, kind, x, yy, sz, rot, col, 400 + i)
  }
}

function doodle(k: Ink, kind: string, x: number, y: number, s: number, rot: number, col: string, seed: number): void {
  const lw = Math.max(1, k.lw * 0.6)
  switch (kind) {
    case 'bolt':
      paint(k, wob(k, boltPts(x, y, s * 2, rot * 0.3), true, seed, 0.4), col, { shade: null, lw })
      return
    case 'star':
      paint(k, wob(k, starPts(x, y, s, s * 0.45, 5, rot), true, seed, 0.4), col, { shade: null, lw })
      return
    case 'hex': {
      const pts: P[] = []
      for (let i = 0; i < 6; i += 1) pts.push([x + Math.cos(rot + (i * Math.PI) / 3) * s, y + Math.sin(rot + (i * Math.PI) / 3) * s])
      stroke(k, wob(k, pts, true, seed, 0.4), lw * 1.4, col)
      stroke(k, wob(k, ellPts(x, y, s * 0.5, s * 0.5, 12), true, seed + 1, 0.3), lw, col)
      return
    }
    case 'bubble':
      stroke(k, wob(k, ellPts(x, y, s, s, 14), true, seed, 0.4), lw * 1.2, col)
      stroke(k, wob(k, ellPts(x - s * 0.35, y - s * 0.35, s * 0.2, s * 0.12, 8, -0.7), true, seed + 1, 0.2), lw, col)
      return
    case 'wave': {
      const pts: P[] = []
      for (let i = 0; i <= 8; i += 1) pts.push([x - s * 1.4 + (i / 8) * s * 2.8, y + Math.sin(i * 0.8 + rot * 2) * s * 0.5])
      stroke(k, wob(k, pts, false, seed, 0.3), lw * 1.4, col)
      return
    }
    case 'spiral': {
      const pts: P[] = []
      for (let i = 0; i <= 18; i += 1) {
        const a = rot + i * 0.6
        const r = (i / 18) * s * 1.1
        pts.push([x + Math.cos(a) * r, y + Math.sin(a) * r])
      }
      stroke(k, wob(k, pts, false, seed, 0.3), lw * 1.3, col)
      return
    }
    case 'plus':
      stroke(k, wob(k, [[x - s * 0.7, y], [x + s * 0.7, y]], false, seed, 0.3), lw * 1.8, col)
      stroke(k, wob(k, [[x, y - s * 0.7], [x, y + s * 0.7]], false, seed + 1, 0.3), lw * 1.8, col)
      return
    default:
      stroke(k, wob(k, ellPts(x, y, s * 0.7, s * 0.7, 12), true, seed, 0.4), lw * 1.6, col)
  }
}

// ── 主播框 / 面板 ────────────────────────────────────────────────────

/**
 * 按脸取景，只从口播真正有画面的那块（area：片段在画布上的框，和画布取交集）里取 —— 横屏素材放进竖屏工程时上下的黑边不会被取进主播框。
 */
function hostCrop(c: Ctx, src: CanvasImageSource, area: Box, face: Box, b: Box, faceFrac: number, fy: number, free: boolean): void {
  if (!free) {
    drawHostCrop(c, src, area, solveHostCrop(area, b, face, { headFrac: faceFrac*1.64, faceAt: fy }), b)
    return
  }
  const ar = b.w / b.h
  // 透明背景的主播（free）：框外是透明的，取景可以超出素材边（头顶留够空、拉远也行），底色由框自己画
  let sh = free ? Math.max(face.h * 1.3, face.h / faceFrac) : Math.min(area.h, Math.max(face.h * 1.3, face.h / faceFrac))
  let sw = sh * ar
  if (!free && sw > area.w) {
    sw = area.w
    sh = sw / ar
  }
  const cx = face.x + face.w / 2
  const cy = face.y + face.h / 2
  const sx = free ? cx - sw / 2 : clamp(cx - sw / 2, area.x, area.x + area.w - sw)
  const sy = free ? Math.min(cy - sh * fy, area.y + area.h - sh * 0.55) : clamp(cy - sh * fy, area.y, area.y + area.h - sh)
  c.drawImage(src, sx, sy, sw, sh, b.x, b.y, b.w, b.h)
}

function hostFrame(k: Ink, snap: CanvasImageSource | null, W: number, H: number, area: Box, face: Box, free: boolean, b: Box, hr: number, tilt: number, col: string, seed: number): void {
  if (b.w < 4 || b.h < 4 || b.x > W || b.y > H || b.x + b.w < 0 || b.y + b.h < 0) return
  const { c, S, pal } = k
  const rr = (clamp01(hr) * Math.min(b.w, b.h)) / 2
  c.save()
  c.translate(b.x + b.w / 2, b.y + b.h / 2)
  c.rotate(tilt)
  c.translate(-(b.x + b.w / 2), -(b.y + b.h / 2))
  const path = wob(k, rectPts(b, rr, S * 0.035), true, seed, 1.3)
  c.save()
  c.translate(S * 0.016, S * 0.02)
  c.fillStyle = col
  c.fill(path)
  dots(k, path, rgba(pal.ink, 1), 0.014, 0.25, 0.3)
  c.restore()
  c.save()
  c.clip(path)
  // 框里的底：透明背景的主播（Blender 方块人、抠好的人像）站在一块手绘色底上；不透明的口播会整块盖住它
  c.fillStyle = mix(col, '#fffaf0', 0.55)
  c.fillRect(b.x, b.y, b.w, b.h)
  const sun = new Path2D()
  sun.arc(b.x + b.w * 0.5, b.y + b.h * 0.42, Math.min(b.w, b.h) * 0.36, 0, Math.PI * 2)
  c.fillStyle = mix(col, '#fffaf0', 0.25)
  c.fill(sun)
  dots(k, path, rgba(col, 1), 0.016, 0.26, 0.45)
  c.fillStyle = mix(col, pal.ink, 0.25)
  c.fillRect(b.x, b.y + b.h * 0.86, b.w, b.h * 0.14)
  if (snap) hostCrop(c, snap, area, face, b, hr > 0.6 ? 0.46 : 0.34, hr > 0.6 ? 0.45 : 0.38, free)
  c.restore()
  stroke(k, path, k.lw * 1.8)
  // 胶带
  const tw = Math.min(b.w * 0.3, S * 0.13)
  c.save()
  c.translate(b.x + b.w * 0.5, b.y + S * 0.004)
  c.rotate(-0.06 + tilt)
  paint(k, wob(k, rectPts({ x: -tw / 2, y: -S * 0.018, w: tw, h: S * 0.036 }, 2, S * 0.02), true, seed + 3, 0.4), rgba(pal.y, 0.78), { shade: null, ink: rgba(pal.ink, 0.5), lw: 1.2 })
  c.restore()
  c.restore()
}

function panel(k: Ink, b: Box, col: string, seed: number): void {
  const { S, pal, c } = k
  const r = Math.min(b.w, b.h) * 0.06
  const path = wob(k, rectPts(b, r, S * 0.035), true, seed, 1.2)
  paint(k, path, mix(col, '#fffaf0', 0.64), { off: 0.014, shade: mix(col, pal.ink, 0.45) })
  c.save()
  c.clip(path)
  const corner = new Path2D()
  corner.arc(b.x + b.w, b.y, Math.min(b.w, b.h) * 0.42, 0, Math.PI * 2)
  dots(k, corner, rgba(col, 1), 0.016, 0.3, 0.55)
  c.restore()
  stroke(k, wob(k, rectPts(insetB(b, S * 0.009), r * 0.8, S * 0.04), true, seed + 1, 0.8), Math.max(1, k.lw * 0.45), rgba(pal.ink, 0.45))
}

// ── 墨团转场 ─────────────────────────────────────────────────────────

const WIPE_IN = 0.4
const WIPE_HOLD = 0.35
const WIPE_OUT = 0.42

function inkWipe(k: Ink, W: number, H: number, beat: Beat, t: number, title: string): void {
  const { c, S, pal } = k
  const t0 = beat.t
  const u0 = prog(t, t0 - WIPE_IN, WIPE_IN)
  if (u0 <= 0 || t > t0 + WIPE_HOLD + WIPE_OUT) return
  const cx = W * (0.3 + rnd(beat.i, 1) * 0.4)
  const cy = H * (0.35 + rnd(beat.i, 2) * 0.3)
  const Rmax = Math.hypot(Math.max(cx, W - cx), Math.max(cy, H - cy)) * 1.15
  const R = Rmax * easeIn(u0) ** 0.7
  const hole = Rmax * 1.05 * easeIn(prog(t, t0 + WIPE_HOLD, WIPE_OUT))
  const col = pal.cycle[(beat.chIdx * 2 + 1) % pal.cycle.length] as string
  const col2 = pal.cycle[(beat.chIdx * 2 + 4) % pal.cycle.length] as string
  for (const [rr, cc, sd] of [[R * 1.04, col2, 7], [R, col, 3]] as Array<[number, string, number]>) {
    if (rr < 2) continue
    const p = wob(k, blobPts(cx, cy, rr, beat.i + sd, t * 2, 0.08, 34), true, 500 + sd, 2)
    if (hole > 2) p.addPath(wob(k, blobPts(cx, cy, hole, beat.i + sd + 1, t * 2, 0.1, 34).reverse(), true, 510 + sd, 2))
    c.save()
    c.fillStyle = cc
    c.fill(p)
    if (cc === col) dots(k, p, rgba(pal.ink, 1), 0.02, 0.22, 0.18)
    c.lineWidth = k.lw * 1.4
    c.strokeStyle = pal.ink
    c.lineJoin = 'round'
    c.stroke(p)
    c.restore()
  }
  // 章节名
  const ta = clamp01((t - (t0 - 0.12)) / 0.12) * (1 - clamp01((t - (t0 + WIPE_HOLD + 0.05)) / 0.15))
  if (ta > 0.01) {
    const ch = beat.ch
    const sz = Math.min(S * 0.13, (W * 0.84) / Math.max(1, textWidth(k, ch, 1)))
    c.save()
    c.translate(W / 2, H / 2)
    c.rotate(-0.04)
    text(k, ch, 0, sz * 0.25, sz, { fill: '#fffdf5', shade: mix(col, pal.ink, 0.65), lw: sz * 0.16, alpha: ta, fx: popChars(t - (t0 - 0.12), 0.05, 0.35, 0.3, sz * 0.3) })
    const no = `第 ${beat.chIdx} 章${title ? ` · ${title}` : ''}`
    text(k, no, 0, -sz * 0.75, sz * 0.32, { fill: pal.y, lw: sz * 0.05, shade: null, alpha: ta })
    c.restore()
  }
}

// ── 字幕：手写纸条 ───────────────────────────────────────────────────

function subtitle(k: Ink, sub: string, subT: number, cx: number, cy: number, maxW: number, size: number): void {
  if (!sub) return
  const { c, pal } = k
  let sz = size
  let lines = wrap(k, sub, sz, maxW * 0.92, 2)
  const widest = (): number => Math.max(...lines.map((l) => textWidth(k, l.replace(/\*\*/g, ''), sz)))
  if (widest() > maxW * 0.92) {
    sz *= (maxW * 0.92) / widest()
    lines = wrap(k, sub, sz, maxW * 0.92, 2)
  }
  const w = Math.min(maxW, widest() + sz * 1.3)
  const lh = sz * 1.22
  const h = lines.length * lh + sz * 0.55
  const e = back(prog(subT, 0, 0.22), 2)
  const rot = (rnd(sub.length, sub.charCodeAt(0) || 1) - 0.5) * 0.03
  c.save()
  c.translate(cx, cy)
  c.rotate(rot)
  c.scale(lerp(0.85, 1, e), lerp(0.85, 1, e))
  c.globalAlpha *= clamp01(subT / 0.08)
  const b: Box = { x: -w / 2, y: -h / 2, w, h }
  paint(k, wob(k, rectPts(b, sz * 0.25, k.S * 0.03), true, 61, 0.7), '#fffaf0', { off: 0.007, shade: rgba(pal.ink, 0.85) })
  let base = 0
  lines.forEach((ln, i) => {
    const fx = popChars(subT, 0.016, 0.2, 0.6, sz * 0.2)
    text(k, ln, 0, -((lines.length - 1) * lh) / 2 + i * lh, sz, { fill: pal.ink, hot: pal.r, lw: 0, shade: null, tilt: 0.03, fx: (j) => fx(base + j) })
    base += Array.from(ln.replace(/\*\*/g, '')).length
  })
  c.restore()
}

// ── 主画法 ───────────────────────────────────────────────────────────

const paintSci: Eb3Painter = (work, ctx, box, item, v, tools) => {
  const { W, H, S } = frameOf(work)
  const t = timeOf(item)
  const pal = sciPalOf(wstr(v, 'pal', 'psy'))
  const boil = clamp(wnum(v, 'boilFps', 8), 0, 24)
  const k0 = makeInk(ctx, S, t, pal, boil, clamp(wnum(v, 'wobble', 1), 0, 3))
  const k: Ink = boil <= 0 ? { ...k0, b: 0 } : k0
  const snap = tools.snapshot('eb7s-sketch', work)
  const face = faceRect(item, box, null)
  const beats = parsePlan(wstr(v, 'plan', ''))
  const title = wstr(v, 'title', '').trim()
  const camAmt = clamp(wnum(v, 'cam', 1), 0, 3)
  const sub = wstr(v, '__sub', '').trim()
  const subT = Math.max(0, wnum(v, '__subT', 0))

  // 当前这一段 / 上一段
  let ci = -1
  for (let i = 0; i < beats.length; i += 1) if ((beats[i] as Beat).t <= t + 1e-6) ci = i
  const cur = ci >= 0 ? (beats[ci] as Beat) : null
  const prev = ci > 0 ? (beats[ci - 1] as Beat) : null
  const age = cur ? t - cur.t : t
  const curDef = cur ? EB7SCI_SCENES[cur.kind] : undefined
  const prevDef = prev ? EB7SCI_SCENES[prev.kind] : undefined
  const stickerOf = (b: Beat | null, d: SceneDef | undefined): boolean => Boolean(b && d && b.lay === 'host' && d.sticker)
  const layCur = cur ? layoutOf(cur.lay, W, H) : layoutOf('host', W, H)
  // 这一段没有演示（none）：主播框居中
  const solo = (l: Lay): Lay => ({ ...l, host: { ...l.host, x: (W - l.host.w) / 2 } })
  if (cur && !curDef && cur.lay === 'host') Object.assign(layCur, solo(layCur))
  const layPrev = prev ? (!prevDef && prev.lay === 'host' ? solo(layoutOf(prev.lay, W, H)) : layoutOf(prev.lay, W, H)) : { ...layCur, host: shrink(layCur.host, 0.3), scene: shrink(layCur.scene, 0.3) }
  // 换章节的那一段：墨团盖住时直接换好版式
  const wiped = Boolean(cur?.ch && ci > 0)
  const ls = wiped ? 1 : spring(age + (prev ? 0 : 0.05), 1.05)
  const L: Lay = {
    host: lerpBox(layPrev.host, layCur.host, ls),
    hr: lerp(layPrev.hr, layCur.hr, clamp01(ls)),
    scene: lerpBox(layPrev.scene, layCur.scene, ls),
    subY: lerp(layPrev.subY, layCur.subY, clamp01(ls)),
    subW: lerp(layPrev.subW, layCur.subW, clamp01(ls))
  }
  const tiltOf = (b: Beat | null): number => (b ? (rnd(b.i, 77) - 0.5) * 0.035 : 0)
  const tilt = lerp(tiltOf(prev), tiltOf(cur), ls)

  // 镜头
  const kick = cur ? Math.exp(-age * 4.2) * Math.sin(age * 13) : 0
  let shakeX = 0
  let shakeY = 0
  const shakeAt = (t0: number, amp: number): void => {
    const u = age - t0
    if (u < 0 || u > 0.45) return
    const e = Math.exp(-u * 9) * amp * S
    shakeX += (rnd(k.b, 1, t0) - 0.5) * 2 * e
    shakeY += (rnd(k.b, 2, t0) - 0.5) * 2 * e
  }
  if (cur?.kind === 'keyword') shakeAt(0.16, 0.012)
  if (cur?.kind === 'reaction') shakeAt(1.5, 0.01)
  if (cur?.kind === 'compare') shakeAt(0.35, 0.006)
  const camRot = (Math.sin(t * 0.45) * 0.006 + kick * 0.01) * camAmt
  const camSc = 1.015 + (0.01 * (0.5 + 0.5 * Math.sin(t * 0.33)) + kick * 0.022) * camAmt
  const camX = (Math.sin(t * 0.27) * S * 0.008 + shakeX) * camAmt
  const camY = (Math.cos(t * 0.31) * S * 0.006 + shakeY) * camAmt

  const theme0 = wstr(v, 'theme', 'auto')
  const theme = theme0 === 'auto' ? (curDef?.subject === 'chem' ? 'chem' : curDef?.subject === 'elec' ? 'elec' : 'gen') : theme0
  const c: Ctx = ctx
  c.save()
  c.setTransform(1, 0, 0, 1, 0, 0)
  c.globalAlpha = 1
  c.globalCompositeOperation = 'source-over'
  c.filter = 'none'
  background(k, W, H, cur?.chIdx ?? 0, theme, [camX * 2, camY * 2])

  c.save()
  c.translate(W / 2 + camX, H / 2 + camY)
  c.rotate(camRot)
  c.scale(camSc, camSc)
  c.translate(-W / 2, -H / 2)

  const sceneCol = (b: Beat): [string, string] => [pal.cycle[(b.i * 2 + 1) % pal.cycle.length] as string, pal.cycle[(b.i * 2 + 4) % pal.cycle.length] as string]
  const img = (n: number): CanvasImageSource | null => {
    const path = wstr(v, `img${Math.max(1, Math.min(4, n))}`, '').trim()
    return path ? tools.image(path) : null
  }
  const drawScene = (b: Beat, def: SceneDef, bx: Box, a: number, alpha: number, sc: number, rot: number): void => {
    if (alpha <= 0.01 || sc <= 0.01 || bx.w < 8 || bx.h < 8) return
    const sticker = stickerOf(b, def)
    const [col, col2] = sceneCol(b)
    const nextT = beats[b.i + 1]?.t
    const d = Math.max(1, (nextT ?? Math.max(b.t + 4, item.duration ?? b.t + 4)) - b.t)
    c.save()
    c.globalAlpha *= alpha
    c.translate(bx.x + bx.w / 2, bx.y + bx.h / 2)
    c.rotate(rot)
    c.scale(sc, sc)
    c.translate(-(bx.x + bx.w / 2), -(bx.y + bx.h / 2))
    if (!sticker) {
      panel(k, bx, col, 600 + b.i)
      // 演示不出面板
      c.beginPath()
      c.rect(bx.x - 1, bx.y - 1, bx.w + 2, bx.h + 2)
      c.clip()
    }
    const inner = sticker ? bx : insetB(bx, Math.min(bx.w, bx.h) * 0.065)
    try {
      def.fn({ k, b: inner, a, d, p: b.p, col, col2, seed: 101 + b.i * 37, sticker, img })
    } catch {
      // 场景字段写坏了：这一块空着，别的照常画
    }
    c.restore()
  }

  // 主播 → 场景（场景压在主播上面；host 版式的大字贴在主播胸前）
  const hostCol = cur ? (sceneCol(cur)[1] as string) : pal.m
  const x0 = Math.max(0, box.x)
  const y0 = Math.max(0, box.y)
  const area: Box = { x: x0, y: y0, w: Math.max(8, Math.min(W, box.x + box.w) - x0), h: Math.max(8, Math.min(H, box.y + box.h) - y0) }
  // 透明背景的主播（方块人、抠好的人像）：从 alpha 里找头，按头取景（每帧跟着头走）
  const head = snap && !item.face ? matteHead(snap, area) : null
  const hostFace: Box = head ? { x: head.cx - head.hw * 0.42, y: head.top + head.hw * 0.08, w: head.hw * 0.84, h: head.hw * 1.0 } : face
  hostFrame(k, snap, W, H, area, hostFace, Boolean(head), L.host, L.hr, tilt + Math.sin(t * 0.8) * 0.004, hostCol, 700)
  // 上一段退场
  if (prev && prevDef && age < 0.24 && !wiped) {
    // 上一段：缩小、转着甩走（不半透明叠在主播上）
    const u = age / 0.24
    drawScene(prev, prevDef, layPrev.scene, t - prev.t, 1 - clamp01((u - 0.7) / 0.3), 1 - 0.85 * easeIn(u), (prev.i % 2 ? 0.5 : -0.5) * easeIn(u))
  }
  if (cur && curDef) {
    const ea = wiped ? 1 : back(prog(age, 0.04, 0.42), 1.7)
    const rot = (1 - clamp01(ea)) * (cur.i % 2 ? -0.18 : 0.18) + (rnd(cur.i, 78) - 0.5) * 0.02
    drawScene(cur, curDef, L.scene, age, clamp01(ea * 3), lerp(0.55, 1, ea), rot)
  }
  c.restore()

  // 墨团转场（下一段 / 这一段有章节名）
  const nxt = beats[ci + 1]
  if (nxt?.ch && nxt.i > 0) inkWipe(k, W, H, nxt, t, title)
  if (cur?.ch && cur.i > 0) inkWipe(k, W, H, cur, t, title)

  // 字幕
  subtitle(k, sub, subT, W / 2, L.subY, L.subW, clamp(wnum(v, 'subSize', 0.05), 0.02, 0.1) * S)

  // 左上角栏目牌 + 进度引线
  if (title || cur?.ch) {
    const lastCh = [...beats.slice(0, ci + 1)].reverse().find((b) => b.ch)?.ch ?? ''
    const s = [title, lastCh].filter(Boolean).join(' · ')
    if (s) {
      const sz = S * 0.026
      const w = textWidth(k, s, sz) + sz * 1.4
      const ta = easeOut(prog(t, 0.3, 0.4))
      c.save()
      c.globalAlpha *= ta
      c.translate(S * 0.035 + w / 2, S * 0.032 + sz)
      c.rotate(-0.03)
      paint(k, wob(k, rectPts({ x: -w / 2, y: -sz * 0.85, w, h: sz * 1.7 }, sz * 0.4, S * 0.03), true, 81, 0.5), pal.ink, { shade: null, ink: pal.ink })
      text(k, s, 0, 0, sz, { fill: pal.y, lw: 0, shade: null })
      c.restore()
    }
  }
  const dur = Math.max(1, item.duration ?? 1)
  const pu = clamp01(t / dur)
  if (pu > 0.002) {
    const y = H - S * 0.012
    const x1 = S * 0.03 + (W - S * 0.06) * pu
    const pts: P[] = []
    for (let i = 0; i <= 10; i += 1) pts.push([lerp(S * 0.03, x1, i / 10), y + Math.sin(i * 1.9) * S * 0.002])
    stroke(k, smooth(pts, false), Math.max(1.5, S * 0.004), rgba(pal.ink, 0.55))
    sparkle(k, x1, y, S * 0.012 * (0.8 + 0.3 * Math.sin(t * 20)), pal.o, t * 6, 90)
  }
  grain(k, W, H, clamp(wnum(v, 'grain', 0.12), 0, 0.5))
  c.restore()
}

export const EB7SCI_PAINTERS: Record<string, Eb3Painter> = { [EB7SCI_ID]: paintSci }

/** 效果面板缩略图：纸底 + 色块 + 一块面板（闪电）+ 主播歪框 */
export function paintEb7SciThumb(ctx: Ctx, id: string, width: number, height: number): boolean {
  if (id !== EB7SCI_ID) return false
  const W = width
  const H = height
  const S = Math.min(W, H)
  const pal = sciPalOf('psy')
  const k = { ...makeInk(ctx, S, 0, pal, 8, 1), lw: Math.max(1.2, S * 0.012) }
  ctx.save()
  background(k, W, H, 0, 'elec', [0, 0])
  const pb: Box = { x: W * 0.06, y: H * 0.1, w: W * 0.54, h: H * 0.78 }
  panel(k, pb, pal.y, 3)
  paint(k, wob(k, boltPts(pb.x + pb.w / 2, pb.y + pb.h / 2, pb.h * 0.6, 0.2), true, 4, 0.4), pal.y)
  const hb: Box = { x: W * 0.64, y: H * 0.2, w: W * 0.3, h: H * 0.62 }
  const hp = wob(k, rectPts(hb, S * 0.04, S * 0.04), true, 5, 0.6)
  ctx.save()
  ctx.translate(S * 0.03, S * 0.03)
  ctx.fillStyle = pal.m
  ctx.fill(hp)
  ctx.restore()
  ctx.fillStyle = '#7a6a64'
  ctx.fill(hp)
  stroke(k, hp, k.lw * 1.4)
  ctx.restore()
  return true
}
