/**
 * 蓝阶实验室新一批组件的「场景」：构图区、倾角、入场 / 出场 / 悬浮、卡面文字排版。
 * 动效（motionLib/aiDepthMore.ts）和视频效果（fxAdEffects.ts）共用，参数名在两边一致。
 */
import { AD_DEFAULT_ITEMS, adItems, type AdGroup } from '@kb/project-schema'
import { clamp, E, fam, P, seg } from './motionLib/kit'
import { numParam, strParam, type MotionParamDef, type MotionValues } from './motionParams'
import { AD_BLUE, AD_INK, AD_SKY, DEG, ENTER_MODES, EXIT_MODES, moved, panel, skinOf, write, type Ctx, type PanelOpt, type Pose, type Skin } from './fxAdKit'

export type Box = { x: number; y: number; w: number; h: number }

export type Scene = {
  c: Ctx
  w: number
  h: number
  S: number
  /** 真实秒（循环动画） */
  t: number
  /** 入场时间轴秒 */
  T: number
  D: number
  v: MotionValues
  sk: Skin
  /** 构图区 */
  box: Box
  studio: boolean
  portrait: boolean
  /** 整组卡片朝哪边转：构图在右侧时朝左（-1），在左侧时朝右（1） */
  F: number
  /** 基础倾角（弧度，正数 = 朝画面内侧转） */
  yaw: number
  pitch: number
  thick: number
  enter: string
  inSec: number
  stagger: number
  exit: string
  /** 出场进度 0..1 */
  X: number
  sway: number
  swaySec: number
}

/** 构图区：演示台居中铺开；口播旁放在一侧（竖屏放在胸前、字幕上方） */
export function areaOf(w: number, h: number, studio: boolean, side: string): Box {
  const portrait = h > w * 1.08
  if (studio) return portrait ? { x: w * 0.05, y: h * 0.12, w: w * 0.9, h: h * 0.62 } : { x: w * 0.05, y: h * 0.07, w: w * 0.9, h: h * 0.69 }
  if (portrait) {
    const x = side === 'left' ? 0.04 : side === 'right' ? 0.14 : 0.05
    return { x: w * x, y: h * 0.45, w: w * (side === 'center' ? 0.9 : 0.82), h: h * 0.32 }
  }
  if (side === 'center') return { x: w * 0.2, y: h * 0.08, w: w * 0.6, h: h * 0.66 }
  // 横屏口播的脸一般在 0.41–0.59 宽之间：卡片区从 0.56 起，默认就不压脸（add_motion 还会按真实人脸再挪）
  return { x: w * (side === 'left' ? 0.03 : 0.56), y: h * 0.08, w: w * 0.41, h: h * 0.67 }
}

export type SceneInput = { c: Ctx; w: number; h: number; t: number; T: number; D: number; v: MotionValues }

export function sceneOf(i: SceneInput, yaw0: number, pitch0: number): Scene {
  const { c, w, h, v } = i
  const studio = strParam(v, 'stage', 'host') === 'studio'
  const side = strParam(v, 'side', 'right')
  const box = areaOf(w, h, studio, side)
  const mid = box.x + box.w / 2
  const outSec = Math.min(numParam(v, 'outSec', 0.35), i.D * 0.3)
  return {
    c, w, h, S: Math.min(w, h), t: i.t, T: i.T, D: i.D, v,
    sk: skinOf(v),
    box,
    studio,
    portrait: h > w * 1.08,
    F: mid > w * 0.53 ? -1 : mid < w * 0.47 ? 1 : -1,
    yaw: numParam(v, 'yaw', yaw0) * DEG,
    pitch: numParam(v, 'pitch', pitch0) * DEG,
    thick: clamp(numParam(v, 'thick', 1), 0, 3),
    enter: strParam(v, 'enter', 'flip') || 'flip',
    inSec: Math.max(0.05, numParam(v, 'inSec', 0.7)),
    stagger: Math.max(0, numParam(v, 'stagger', 0.14)),
    exit: strParam(v, 'exit', 'fade') || 'fade',
    X: E.io2(seg(i.t, i.D - outSec, i.D)),
    sway: Math.max(0, numParam(v, 'sway', 1)),
    swaySec: Math.max(0.5, numParam(v, 'swaySec', 4))
  }
}

/** 一张卡的姿态：中心 (x, y)、宽高（像素）；yaw / pitch 是相对基础倾角的倍数，厚度按短边算 */
export function pose(s: Scene, x: number, y: number, w: number, h: number,
  o: { yaw?: number; pitch?: number; roll?: number; z?: number; depth?: number } = {}): Pose {
  return {
    x, y, w, h,
    z: o.z ?? 0,
    yaw: s.yaw * (o.yaw ?? s.F),
    pitch: s.pitch * (o.pitch ?? 1),
    roll: o.roll ?? 0,
    depth: Math.min(w, h) * 0.09 * s.thick * (o.depth ?? 1)
  }
}

export type CardOpt = PanelOpt & {
  /** 入场延迟（秒），默认按序号 × 逐张间隔 */
  delay?: number
  /** 从哪边进 / 出（1 右，-1 左），默认看卡在画面哪一侧 */
  dir?: number
  /** 不悬浮摆动 */
  still?: boolean
}

/** 入场进度（线性 0..1） */
export const entry = (s: Scene, delay: number): number => clamp((s.T - delay) / s.inSec)
/** 非卡片元素（连线、标签）的显隐：跟着入场淡入、跟着出场淡出 */
export const shown = (s: Scene, delay: number): number => E.out3(entry(s, delay)) * (1 - s.X)

/** 画一张卡（带入场、出场、悬浮）；还没开始入场时返回 false */
export function card(s: Scene, i: number, p: Pose, inside?: (g: Ctx, w: number, h: number) => void, o: CardOpt = {}): boolean {
  const k = entry(s, o.delay ?? i * s.stagger)
  if (k <= 0) return false
  const dir = o.dir ?? (p.x >= s.w / 2 ? 1 : -1)
  let q = p
  if (!o.still && s.sway > 0) {
    const ph = (s.t / s.swaySec) * Math.PI * 2 + i * 0.9
    q = { ...q, y: q.y + Math.sin(ph) * s.sway * s.S * 0.006, yaw: q.yaw + Math.cos(ph) * s.sway * 0.022 }
  }
  const a = moved(q, s.enter, k, dir, s.w, s.h)
  const b = s.X > 0 ? moved(a.pose, s.exit, s.X, dir, s.w, s.h, true) : { pose: a.pose, alpha: 1 }
  panel(s.c, b.pose, s.sk, inside, { ...o, alpha: (o.alpha ?? 1) * a.alpha * b.alpha })
  return true
}

/** 构图区顶上的标题条（一张薄卡），返回占掉的高度；标题为空不画、返回 0 */
export function headerBar(s: Scene, title: string): number {
  if (!title) return 0
  const b = s.box
  const hh = Math.min(b.h * 0.15, b.w * 0.11)
  const w = Math.min(b.w * 0.8, hh * 9)
  card(s, 0, pose(s, b.x + b.w / 2, b.y + hh / 2, w, hh, { pitch: 0.4, depth: 0.7 }), (g, cw, ch) => {
    g.fillStyle = s.sk.accent
    g.fillRect(cw * 0.04, ch * 0.3, ch * 0.08, ch * 0.4)
    write(g, title, cw / 2, ch / 2, ch * 0.5 * s.sk.titleScale, cw * 0.84, s.sk.ink, 800, 'center', s.sk.font)
  }, { delay: 0 })
  return hh + b.h * 0.05
}

// ── 卡面文字 ───────────────────────────────────────────────────────────

/** 标题：一行放得下就一行（可缩到 66%），放不下折成两行 */
export function fitTitle(g: Ctx, text: string, x: number, y: number, size: number, maxW: number, color: string,
  font: Skin['font'], align: CanvasTextAlign = 'left', weight = 800, maxLines = 2): number {
  const value = String(text ?? '').trim()
  if (!value || maxW <= 0 || size < 1) return 0
  g.font = `${weight} ${size}px ${fam(font)}`
  const full = g.measureText(value).width
  g.fillStyle = color
  g.textAlign = align
  g.textBaseline = 'middle'
  if (full <= maxW / 0.66 || maxLines < 2) {
    const k = clamp(maxW / Math.max(1, full), 0.3, 1)
    g.font = `${weight} ${size * k}px ${fam(font)}`
    g.fillText(value, x, y, maxW)
    return 1
  }
  const chars = Array.from(value)
  const half = Math.ceil(chars.length / 2)
  const rows = [chars.slice(0, half).join(''), chars.slice(half).join('')]
  const s2 = size * 0.8
  g.font = `${weight} ${s2}px ${fam(font)}`
  const wide = Math.max(...rows.map((r) => g.measureText(r).width))
  const k = clamp(maxW / Math.max(1, wide), 0.3, 1)
  g.font = `${weight} ${s2 * k}px ${fam(font)}`
  rows.forEach((r, i) => g.fillText(r, x, y + (i - 0.5) * s2 * k * 1.15, maxW))
  return 2
}

export type Copy = { kicker?: string; title?: string; note?: string }

/** 卡面上「眉题 / 标题 / 说明」三层字，整体垂直居中；bar 在左边加一根强调色竖条 */
export function stackText(g: Ctx, w: number, h: number, sk: Skin, cp: Copy,
  o: { align?: 'left' | 'center'; size?: number; bar?: boolean; lines?: number; pad?: number; top?: number; bottom?: number; color?: string } = {}): void {
  const pad = o.pad ?? Math.min(w * 0.09, h * 0.22)
  const align = o.align ?? 'left'
  const x0 = pad + (o.bar && align === 'left' ? w * 0.045 : 0)
  const maxW = w - x0 - pad
  const top = o.top ?? 0
  const bottom = o.bottom ?? h
  const room = bottom - top
  const ts = Math.min(room * (o.size ?? 0.3), maxW * 0.5) * sk.titleScale
  const ks = Math.max(ts * 0.36, room * 0.075)
  const ns = Math.min(Math.max(ts * 0.48, room * 0.1), maxW * 0.12)
  const lines = o.lines ?? 2
  g.font = `800 ${ts}px ${fam(sk.font)}`
  const long = g.measureText(cp.title ?? '').width > maxW / 0.66
  const tH = cp.title ? ts * (long ? 1.9 : 1.15) : 0
  const kH = cp.kicker ? ks * 1.7 : 0
  g.font = `520 ${ns}px ${fam(sk.font)}`
  const nLines = cp.note ? Math.min(lines, Math.ceil(g.measureText(cp.note).width / Math.max(1, maxW)) || 1) : 0
  const nH = nLines ? ns * (0.5 + 1.38 * nLines) : 0
  let y = top + (room - kH - tH - nH) / 2
  const x = align === 'center' ? w / 2 : x0
  if (o.bar && align === 'left') {
    g.fillStyle = sk.accent
    g.fillRect(pad, y + kH * 0.2, w * 0.016, Math.max(ts, kH + tH + nH - kH * 0.2))
  }
  if (cp.kicker) {
    g.font = `700 ${ks}px ${fam(sk.font)}`
    const k = clamp(maxW / Math.max(1, g.measureText(cp.kicker).width), 0.38, 1)
    g.font = `700 ${ks * k}px ${fam(sk.font)}`
    g.fillStyle = sk.accent
    g.textAlign = align
    g.textBaseline = 'middle'
    g.fillText(cp.kicker, x, y + ks * 0.7, maxW)
    y += kH
  }
  if (cp.title) {
    fitTitle(g, cp.title, x, y + tH / 2, ts, maxW, o.color ?? sk.ink, sk.font, align)
    y += tH
  }
  if (cp.note) {
    g.font = `520 ${ns}px ${fam(sk.font)}`
    g.fillStyle = sk.sub
    g.textAlign = align
    g.textBaseline = 'middle'
    const out: string[] = []
    let cur = ''
    for (const ch of Array.from(cp.note)) {
      if (ch === '\n' || (g.measureText(cur + ch).width > maxW && cur)) { out.push(cur); cur = ch === '\n' ? '' : ch } else cur += ch
    }
    if (cur) out.push(cur)
    const shown2 = out.slice(0, lines)
    if (out.length > lines) shown2[lines - 1] = shown2[lines - 1]!.slice(0, -1) + '…'
    shown2.forEach((line, i) => g.fillText(line, x, y + ns * (0.95 + i * 1.38), maxW))
  }
}

/** 卡面底纹：浅色网格（density 是每短边多少格） */
export function gridFace(g: Ctx, w: number, h: number, color: string, cells = 8, alpha = 0.12): void {
  const step = Math.min(w, h) / Math.max(2, cells)
  g.save()
  g.strokeStyle = color
  g.globalAlpha *= alpha
  g.lineWidth = Math.max(0.6, step * 0.03)
  g.beginPath()
  for (let x = step; x < w; x += step) { g.moveTo(x, 0); g.lineTo(x, h) }
  for (let y = step; y < h; y += step) { g.moveTo(0, y); g.lineTo(w, y) }
  g.stroke()
  g.restore()
}

// ── 条目 ──────────────────────────────────────────────────────────────

export type Item = { name: string; note: string; value: number | null }

export function itemsOf(v: MotionValues, group: AdGroup, min: number, max: number): Item[] {
  const raw = strParam(v, 'items', AD_DEFAULT_ITEMS[group] ?? '')
  const list = adItems(raw).slice(0, max)
  if (list.length >= min) return list
  const fill = adItems(AD_DEFAULT_ITEMS[group] ?? '')
  return [...list, ...fill.slice(list.length, min)]
}

// ── 参数表 ────────────────────────────────────────────────────────────

const FONTS: Array<[string, string]> = [['sans', '黑体'], ['round', '圆体'], ['serif', '宋体'], ['kai', '楷体']]

/** 每一款都有的外观 / 动作参数（文字参数由各组自己给） */
export function commonParams(o: { yaw: number; pitch: number; multi: boolean; enter?: string; host?: boolean; sway?: number }): MotionParamDef[] {
  const hostOnly = [{ key: 'stage', is: ['host'] }]
  return [
    ...(o.host === false ? [] : [
      P.pick('stage', '构图', 'host', [['host', '口播旁（避开人物一侧）'], ['studio', '演示台居中铺开']]),
      { ...P.pick('side', '卡片放在哪一侧', 'right', [['right', '右侧'], ['left', '左侧'], ['center', '居中']]), when: hostOnly }
    ]),
    P.accent(AD_BLUE, '主色（侧边 / 强调）'),
    P.color('accent2', '辅助色', AD_SKY),
    P.color('face', '卡面颜色', '#FFFFFF'),
    P.color('ink', '文字颜色', AD_INK),
    P.pick('font', '字体', 'sans', FONTS),
    P.num('titleScale', '标题字号倍数', 1, 0.6, 1.6, 0.05),
    P.num('yaw', '朝内倾角（左右）', o.yaw, 0, 50, 1, '°'),
    P.num('pitch', '俯仰倾角（正数 = 上沿往后倒）', o.pitch, -30, 40, 1, '°'),
    P.num('thick', '卡片厚度', 1, 0, 2.5, 0.05),
    P.num('chamfer', '切角大小', 1, 0, 2.5, 0.05),
    P.num('shadow', '投影浓度', 1, 0, 2, 0.05),
    P.num('sway', '悬浮摆动幅度', o.sway ?? 1, 0, 3, 0.05),
    { ...P.num('swaySec', '摆动周期', 4, 1.5, 10, 0.1, '秒', 'anim'), when: [{ key: 'sway', not: [0] }] },
    P.pick('enter', '入场方式', o.enter ?? 'flip', ENTER_MODES),
    P.num('inSec', '入场时长', 0.7, 0.2, 2, 0.02, '秒', 'anim'),
    ...(o.multi ? [P.num('stagger', '逐张出现间隔', 0.14, 0, 0.5, 0.01, '秒', 'anim')] : []),
    P.pick('exit', '出场方式', 'fade', EXIT_MODES),
    P.num('outSec', '出场时长', 0.35, 0.1, 1.2, 0.01, '秒', 'anim')
  ]
}

export const ink = (s: Scene): string => s.sk.ink
export { AD_BLUE, AD_INK, AD_SKY }
export type { Pose, Skin, Ctx }
