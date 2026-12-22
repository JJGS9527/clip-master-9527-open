/**
 * 三维动效 风格8「发布会大字」零件库：一份画法，三个地方用 ——
 * - 动效窗口「发布会大字」三个分类（大字文字 / MG 演示 / 背景与转场）：eb7k-<id>（motionLib/eb7k.ts，带音效）；
 * - 视频效果窗口「三维动效 · 发布会大字」：fx-eb7k-<id>（叠在任何画面上，painter 见 EB7K_PAINTERS）；
 * - 编排工具 做发布会式宣传片 / 观点片：留白底垫底，每句一段零件，转场压在换章处。
 *
 * 零件按类分文件：大字 fxEb7KeyText / 演示 fxEb7KeyDemo / 背景转场角标 fxEb7KeyPack；画法工具在 fxEb7KeyKit（复用风格6 fxEb7SaasKit 的排版和形状）。
 * 每个零件都带：配色 theme（浅灰 / 纯白 / 纯黑 / 石墨）、主色 accent、辅色 accent2（AI 渐变的两头）；
 * 非背景 / 转场的还有 zone（整个画面 / 留字幕位 / 左右半边…）、drift（镜头慢推）和 fill（铺满底色，单独拿去叠在别的画面上时用）。
 * 大字类结尾逐字往上散去（发布会大字的 wordsOut），演示类最后 0.55 秒整体「模糊 + 缩一点 + 淡出」。
 */
import type { MotionAssetDef, MotionCategory } from './motion'
import type { Eb3EffectDef, Eb3Painter } from './fxEb3'
import { motionPicture } from './motionImages'
import { motion, type M } from './motionLib/kit'
import { timeOf } from './fxWgKit'
import { EZ, P_ZONE, c01, clamp, zoneBox, type Box } from './fxEb7SaasKit'
import { P_KACCENT, P_KACCENT2, P_KDRIFT, P_KFILL, P_KFILLIN, P_KTHEME, kPal, p2in, type KPal, type KSx, type KeyCat, type KeyDesign } from './fxEb7KeyKit'
import { KEY_TEXT } from './fxEb7KeyText'
import { KEY_DEMO } from './fxEb7KeyDemo'
import { KEY_PACK } from './fxEb7KeyPack'

export type { KeyDesign, KeyCat } from './fxEb7KeyKit'
export { K_THEMES as EB7K_THEMES } from './fxEb7KeyKit'

/** 面板分类（动效窗口的分类 id、中文名） */
export const EB7K_CATS: Record<KeyCat, { id: MotionCategory; cn: string }> = {
  text: { id: 'key-text', cn: '大字文字' },
  demo: { id: 'key-demo', cn: 'MG 演示' },
  pack: { id: 'key-pack', cn: '背景与转场' }
}

/** 退场时长（秒）：大字逐字散去 / 演示整体淡出都用它 */
const EXIT = 0.55

const RAW: KeyDesign[] = [...KEY_TEXT, ...KEY_DEMO, ...KEY_PACK]

/** 画法不读配色 / 主色 / 辅色的零件（参数体检 12-01：每种配色、每个选项下改了都不变）：不给它们拼这几个参数 */
const NO_THEME = new Set(['tr-flash'])
const NO_ACCENT = new Set(['bg-plain', 'chip', 'chores', 'clock', 'end', 'grid', 'line', 'name', 'ov-corner', 'photo', 'relay', 'tr-flash', 'tr-iris', 'tr-sheet', 'wave'])
const NO_ACCENT2 = new Set(['bg-plain', 'chip', 'chores', 'end', 'grid', 'line', 'name', 'ov-corner', 'photo', 'relay', 'subs', 'tr-flash', 'tr-iris', 'tr-sheet'])
/** 全部零件（参数已经拼上配色 / 区域 / 慢推 / 铺底色） */
export const EB7K_DESIGNS: ReadonlyArray<KeyDesign> = RAW.map((d) => ({
  ...d,
  params: [...d.params, ...(NO_THEME.has(d.id) ? [] : [P_KTHEME]), ...(NO_ACCENT.has(d.id) ? [] : [P_KACCENT]), ...(NO_ACCENT2.has(d.id) ? [] : [P_KACCENT2]), ...(d.role === 'bg' || d.role === 'tr' ? [] : [...(d.full ? [] : [P_ZONE]), P_KDRIFT, P_KFILL, P_KFILLIN])]
}))
const BY_ID = new Map(EB7K_DESIGNS.map((d) => [d.id, d]))
export const eb7kDesign = (id: string): KeyDesign | undefined => BY_ID.get(id)

function sxOf(m: M, box: Box, pal: KPal): KSx {
  const S = Math.max(1, Math.min(box.w, box.h))
  const ex = Math.min(EXIT, m.D * 0.22)
  const o = m.t - (m.D - ex)
  return {
    c: m.c,
    w: box.w,
    h: box.h,
    S,
    u: S / 60,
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
    pic: (key) => {
      const p = m.s(key, '').trim()
      return p ? motionPicture(p) : null
    },
    o,
    ex,
    out: (i, n, dur = 0.36) => {
      if (o <= 0) return 0
      const st = Math.min(0.025, Math.max(0, ex - dur) / Math.max(1, n - 1))
      return p2in((o - i * st) / dur)
    },
    fw: m.w,
    fh: m.h,
    bx: box.x,
    by: box.y
  }
}

function drawKey(d: KeyDesign, m: M): void {
  const c = m.c
  const pal = kPal(m.v)
  if (d.role === 'bg' || d.role === 'tr') {
    d.draw(sxOf(m, { x: 0, y: 0, w: m.w, h: m.h }, pal))
    return
  }
  // 铺满底色：单独叠在别的画面上时用（入场 fillIn 秒淡进来，默认 0.4；退场跟着走）
  if (m.b('fill', false)) {
    const fin = m.n('fillIn', 0.4)
    c.save()
    c.globalAlpha *= (fin > 0.01 ? c01(m.t / fin) : 1) * (1 - EZ.in(m.X))
    c.fillStyle = pal.bg
    c.fillRect(0, 0, m.w, m.h)
    c.restore()
  }
  const box = d.full ? { x: 0, y: 0, w: m.w, h: m.h } : zoneBox(m.s('zone', 'full'), m.w, m.h)
  const sx = sxOf(m, box, pal)
  const X = d.exit === 'self' ? 0 : m.X
  if (X >= 0.999) return
  c.save()
  c.globalAlpha *= 1 - p2in(X)
  c.translate(box.x, box.y)
  const drift = clamp(m.n('drift', 0.4), 0, 1)
  const z = 1 + drift * 0.025 * c01(m.t / Math.max(1, m.D)) - X * 0.06
  c.translate(box.w / 2, box.h / 2)
  c.scale(z, z)
  c.translate(-box.w / 2, -box.h / 2)
  if (X > 0.02) c.filter = `blur(${(X * sx.u * 0.7).toFixed(1)}px)`
  try {
    d.draw(sx)
  } finally {
    c.restore()
  }
}

// ── 动效窗口：eb7k-<id> ─────────────────────────────────────────────

const PART_MOTIONS: MotionAssetDef[] = EB7K_DESIGNS.map((d) => ({
  ...motion({
    id: `eb7k-${d.id}`,
    name: `发布会·${EB7K_CATS[d.cat].cn}·${d.cn}`,
    cat: EB7K_CATS[d.cat].id,
    sec: d.sec,
    note: d.note,
    params: d.params,
    // 入场时长 = 画完整的那一刻：口播一句只有 3–4 秒时整段演示等比加快，结果卡 / 结论胶囊一定在这一句里出来
    build: d.build ?? d.still,
    exit: d.role === 'bg' || d.role === 'tr' ? 0.01 : EXIT,
    exitMode: 'self',
    draw: (m) => drawKey(d, m)
  }),
  sounds: d.sounds
}))
const MOTION_BY_ID = new Map(PART_MOTIONS.map((m) => [m.id.slice('eb7k-'.length), m]))
/** 动效窗口的全部条目 */
export const EB7K_MOTIONS: MotionAssetDef[] = PART_MOTIONS

// ── 视频效果窗口：fx-eb7k-<id> ───────────────────────────────────────

export const EB7K_EFFECT_ASSETS: Eb3EffectDef[] = EB7K_DESIGNS.map((d) => ({
  id: `fx-eb7k-${d.id}`,
  name: `三维动效·发布会·${EB7K_CATS[d.cat].cn}·${d.cn}（${d.note}）`,
  category: 'eb3',
  durationFrames: Math.round(d.sec * 30),
  params: d.params
}))
export const EB7K_IDS: ReadonlySet<string> = new Set(EB7K_EFFECT_ASSETS.map((d) => d.id))

const paintKey: Eb3Painter = (work, ctx, _box, item, v) => {
  const id = item.id.slice('fx-eb7k-'.length)
  const def = MOTION_BY_ID.get(id)
  const d = BY_ID.get(id)
  if (!def?.draw || !d) return
  const D = Math.max(0.2, item.duration ?? d.sec)
  const t = timeOf(item)
  ctx.save()
  def.draw(ctx, c01(t / D), work.width, work.height, { ...v, __clipSec: D })
  ctx.restore()
}
export const EB7K_PAINTERS: Record<string, Eb3Painter> = Object.fromEntries(EB7K_EFFECT_ASSETS.map((d) => [d.id, paintKey]))

/** 缩略图：留白底 + 这个零件画完整的那一帧（背景直接画自己，转场画正中那一刻） */
export function paintEb7kThumb(ctx: CanvasRenderingContext2D, id: string, width: number, height: number): boolean {
  const key = id.startsWith('fx-eb7k-') ? id.slice('fx-eb7k-'.length) : id.startsWith('eb7k-') ? id.slice('eb7k-'.length) : ''
  const d = BY_ID.get(key)
  const def = MOTION_BY_ID.get(key)
  if (!d || !def?.draw) return false
  ctx.save()
  if (d.role !== 'bg') MOTION_BY_ID.get('bg-plain')?.draw?.(ctx, 2 / 12, width, height, { __clipSec: 12 })
  const sec = Math.max(d.sec, d.still + 0.8)
  def.draw(ctx, d.role === 'tr' ? 0.42 : d.still / sec, width, height, { __clipSec: sec })
  ctx.restore()
  return true
}
