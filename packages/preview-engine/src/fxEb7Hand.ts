/**
 * 三维动效 风格16「青柠手绘」零件库：一份画法，三个地方用 ——
 * - 动效窗口「青柠手绘」三个分类（大字文字 / MG 演示 / 背景与转场）：eb7h-<id>（motionLib/eb7h.ts，带音效）；
 * - 视频效果窗口「三维动效 · 青柠手绘」：fx-eb7h-<id>（叠在任何画面上，painter 见 EB7H_PAINTERS）；
 * - 编排工具 做整篇 MG（讲 AI 剪辑 / 视频即代码的文章，也能讲别的）：手绘底垫底，每 1–3 句一段零件，转场压在换章处。
 *
 * 画风只取一张孔版手绘海报的配色和笔触（青柠绿 / 奶油黄 / 玫红 / 薄荷四个专色、错版描边、沸腾线、四角星），内容全是自己画的。
 * 零件按类分文件：大字 fxEb7HandText / 演示 fxEb7HandDemo / 背景转场角标 fxEb7HandPack；画法工具在 fxEb7HandKit。
 * 每个零件都带：配色 theme（青柠 / 奶油 / 薄荷 / 玫红 / 夜墨）、描边色 accent、线稿色 accent2、手绘抖动 boil；
 * 非背景 / 转场的还有 zone（整个画面 / 留字幕位 / 左右半边…）和 fill（铺满底色，单独拿去叠在别的画面上时用）。
 * 大字类结尾逐个往下掉，演示类最后 0.45 秒整体「缩一下 + 淡掉」（不模糊：孔版印刷没有虚的地方）。
 */
import type { MotionAssetDef, MotionCategory } from './motion'
import type { Eb3EffectDef, Eb3Painter } from './fxEb3'
import { motion, type M } from './motionLib/kit'
import { timeOf } from './fxWgKit'
import { EZ, P_ZONE, c01, zoneBox, type Box } from './fxEb7SaasKit'
import { P_HACCENT, P_HACCENT2, P_HBOIL, P_HFILL, P_HFILLIN, P_HTHEME, grain, hPal, p2in, type HCat, type HPal, type HSx, type HandDesign } from './fxEb7HandKit'
import { HAND_TEXT } from './fxEb7HandText'
import { HAND_DEMO } from './fxEb7HandDemo'
import { HAND_PACK } from './fxEb7HandPack'

export type { HandDesign, HCat } from './fxEb7HandKit'
export { H_THEMES as EB7H_THEMES } from './fxEb7HandKit'

/** 面板分类（动效窗口的分类 id、中文名） */
export const EB7H_CATS: Record<HCat, { id: MotionCategory; cn: string }> = {
  text: { id: 'hand-text', cn: '大字文字' },
  demo: { id: 'hand-demo', cn: 'MG 演示' },
  pack: { id: 'hand-pack', cn: '背景与转场' }
}

/** 退场时长（秒） */
const EXIT = 0.45

const RAW: HandDesign[] = [...HAND_TEXT, ...HAND_DEMO, ...HAND_PACK]

/** 画法不读线稿色的零件（参数体检 12-01：每种配色、每个选项下改了都不变）：不给它们拼这个参数 */
const NO_ACCENT2 = new Set(['ov-corner', 'tr-blob', 'tr-tear'])
/** 全部零件（参数已经拼上配色 / 抖动 / 区域 / 铺底色） */
export const EB7H_DESIGNS: ReadonlyArray<HandDesign> = RAW.map((d) => ({
  ...d,
  params: [...d.params, P_HTHEME, P_HACCENT, ...(NO_ACCENT2.has(d.id) ? [] : [P_HACCENT2]), P_HBOIL, ...(d.role === 'bg' || d.role === 'tr' ? [] : [...(d.full ? [] : [P_ZONE]), P_HFILL, P_HFILLIN])]
}))
const BY_ID = new Map(EB7H_DESIGNS.map((d) => [d.id, d]))
export const eb7hDesign = (id: string): HandDesign | undefined => BY_ID.get(id)

function sxOf(m: M, box: Box, pal: HPal): HSx {
  const S = Math.max(1, Math.min(box.w, box.h))
  const u = S / 60
  const ex = Math.min(EXIT, m.D * 0.22)
  const o = m.t - (m.D - ex)
  const boil = c01(m.n('boil', 0.6))
  return {
    c: m.c,
    w: box.w,
    h: box.h,
    S,
    u,
    P: box.h > box.w * 1.08,
    W: box.w > box.h * 1.3,
    T: m.T,
    t: m.t,
    D: m.D,
    X: m.X,
    k: (a, d, ease = EZ.out) => ease(c01((m.T - a) / Math.max(1e-4, d))),
    v: m.v,
    s: (key, def = '') => m.s(key, def),
    n: (key, def = 0) => m.n(key, def),
    b: (key, def = false) => m.b(key, def),
    pal,
    o,
    ex,
    out: (i, n, dur = 0.3) => {
      if (o <= 0) return 0
      const st = Math.min(0.03, Math.max(0, ex - dur) / Math.max(1, n - 1))
      return p2in((o - i * st) / dur)
    },
    fw: m.w,
    fh: m.h,
    bx: box.x,
    by: box.y,
    bo: boil > 0.01 ? Math.floor(m.t * 8) : 0,
    amp: u * 0.24 * boil
  }
}

function drawHand(d: HandDesign, m: M): void {
  const c = m.c
  const pal = hPal(m.v)
  if (d.role === 'bg' || d.role === 'tr') {
    d.draw(sxOf(m, { x: 0, y: 0, w: m.w, h: m.h }, pal))
    return
  }
  // 铺满底色：单独叠在别的画面上时用（入场 fillIn 秒淡进来；退场跟着走）
  if (m.b('fill', false)) {
    const fin = m.n('fillIn', 0.3)
    c.save()
    c.globalAlpha *= (fin > 0.01 ? c01(m.t / fin) : 1) * (1 - EZ.in(m.X))
    c.fillStyle = pal.bg
    c.fillRect(0, 0, m.w, m.h)
    grain(sxOf(m, { x: 0, y: 0, w: m.w, h: m.h }, pal), 0.5)
    c.restore()
  }
  const box = d.full ? { x: 0, y: 0, w: m.w, h: m.h } : zoneBox(m.s('zone', 'full'), m.w, m.h)
  const sx = sxOf(m, box, pal)
  const X = d.exit === 'self' ? 0 : m.X
  if (X >= 0.999) return
  c.save()
  c.globalAlpha *= 1 - p2in(X)
  c.translate(box.x, box.y)
  if (X > 0.001) {
    const z = 1 - X * 0.12
    c.translate(box.w / 2, box.h / 2)
    c.rotate(X * 0.03)
    c.scale(z, z)
    c.translate(-box.w / 2, -box.h / 2)
  }
  try {
    d.draw(sx)
  } finally {
    c.restore()
  }
}

// ── 动效窗口：eb7h-<id> ─────────────────────────────────────────────

const PART_MOTIONS: MotionAssetDef[] = EB7H_DESIGNS.map((d) => ({
  ...motion({
    id: `eb7h-${d.id}`,
    name: `青柠手绘·${EB7H_CATS[d.cat].cn}·${d.cn}`,
    cat: EB7H_CATS[d.cat].id,
    sec: d.sec,
    note: d.note,
    params: d.params,
    // 入场时长 = 画完整的那一刻：口播一句只有 3–4 秒时整段演示等比加快，结果一定在这一句里出来
    build: d.build ?? d.still,
    exit: d.role === 'bg' || d.role === 'tr' ? 0.01 : EXIT,
    exitMode: 'self',
    draw: (m) => drawHand(d, m)
  }),
  sounds: d.sounds
}))
const MOTION_BY_ID = new Map(PART_MOTIONS.map((m) => [m.id.slice('eb7h-'.length), m]))
/** 动效窗口的全部条目 */
export const EB7H_MOTIONS: MotionAssetDef[] = PART_MOTIONS

// ── 视频效果窗口：fx-eb7h-<id> ───────────────────────────────────────

export const EB7H_EFFECT_ASSETS: Eb3EffectDef[] = EB7H_DESIGNS.map((d) => ({
  id: `fx-eb7h-${d.id}`,
  name: `三维动效·青柠手绘·${EB7H_CATS[d.cat].cn}·${d.cn}（${d.note}）`,
  category: 'eb3',
  durationFrames: Math.round(d.sec * 30),
  params: d.params
}))
export const EB7H_IDS: ReadonlySet<string> = new Set(EB7H_EFFECT_ASSETS.map((d) => d.id))

const paintHand: Eb3Painter = (work, ctx, _box, item, v) => {
  const id = item.id.slice('fx-eb7h-'.length)
  const def = MOTION_BY_ID.get(id)
  const d = BY_ID.get(id)
  if (!def?.draw || !d) return
  const D = Math.max(0.2, item.duration ?? d.sec)
  const t = timeOf(item)
  ctx.save()
  def.draw(ctx, c01(t / D), work.width, work.height, { ...v, __clipSec: D })
  ctx.restore()
}
export const EB7H_PAINTERS: Record<string, Eb3Painter> = Object.fromEntries(EB7H_EFFECT_ASSETS.map((d) => [d.id, paintHand]))

/** 缩略图：手绘内框底 + 这个零件画完整的那一帧（背景直接画自己，转场画正中那一刻） */
export function paintEb7hThumb(ctx: CanvasRenderingContext2D, id: string, width: number, height: number): boolean {
  const key = id.startsWith('fx-eb7h-') ? id.slice('fx-eb7h-'.length) : id.startsWith('eb7h-') ? id.slice('eb7h-'.length) : ''
  const d = BY_ID.get(key)
  const def = MOTION_BY_ID.get(key)
  if (!d || !def?.draw) return false
  ctx.save()
  if (d.role !== 'bg') MOTION_BY_ID.get('bg-frame')?.draw?.(ctx, 2 / 12, width, height, { __clipSec: 12 })
  const sec = Math.max(d.sec, d.still + 0.8)
  def.draw(ctx, d.role === 'tr' ? 0.42 : d.still / sec, width, height, { __clipSec: sec })
  ctx.restore()
  return true
}
