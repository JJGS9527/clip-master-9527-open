/**
 * 风格3「双色海报」的逐字动画（字幕动画、文字入场共用）。
 *
 * 每种动画给「第 g 个字在进场进度 k 时」的位移 / 缩放 / 旋转 / 透明度。k 是进场时间的比例（0..1，过了 1 还会继续传，
 * 持续的小动作按 age 秒数算）；字与字的先后错开由各动画自己用 stag 做。
 */
import {
  backOut,
  bounceOut,
  c01,
  cubicIn,
  cubicOut,
  elasticOut,
  expoOut,
  hash,
  jit,
  paintLaid,
  quartOut,
  spring,
  stag,
  type Env3,
  type GFx,
  type Glyph,
  type Laid,
  type LaidLine
} from './fxR3Kit'

export type AnimIn = { k: number; age: number; n: number; e: Env3; laid: Laid }
export type Anim = (g: Glyph, l: LaidLine, a: AnimIn) => GFx

const lineCx = (l: LaidLine): number => l.x + l.w / 2

export const ANIMS: Record<string, Anim> = {
  /** 逐字弹出（从 0 放大、冲过头再回来） */
  pop: (g, _l, a) => {
    const ki = stag(a.k, g.gi, a.n, 0.55)
    return { s: backOut(ki, 2.4), a: c01(ki * 4) }
  },
  /** 从上面掉下来弹两下 */
  drop: (g, l, a) => {
    const ki = stag(a.k, g.gi, a.n, 0.6)
    return { dy: -(1 - bounceOut(ki)) * l.size * 1.8, a: c01(ki * 5) }
  },
  /** 从基线下面的遮罩里升上来 */
  rise: (g, l, a) => {
    const ki = stag(a.k, g.gi, a.n, 0.5)
    const dy = (1 - quartOut(ki)) * l.size * 1.05
    return { dy, clipTop: -0.62 - dy / l.size, clipBot: 0.56 - dy / l.size }
  },
  /** 打字（一个个出现，新出来的那个弹一下） */
  type: (g, _l, a) => {
    const shown = a.k * a.n * 1.05
    if (g.gi >= shown) return { hide: true }
    const fresh = c01((shown - g.gi) / 1.6)
    return { s: 0.6 + 0.4 * backOut(fresh, 3) }
  },
  /** 波浪升起，之后一直轻轻起伏 */
  wave: (g, l, a) => {
    const ki = stag(a.k, g.gi, a.n, 0.6)
    const live = Math.sin(a.age * 5 - g.gi * 0.7) * l.size * 0.045
    return { dy: (1 - backOut(ki)) * l.size * 0.9 + live, a: c01(ki * 4) }
  },
  /** 盖章：整行从很大砸下来，落地抖一下 */
  stamp: (g, l, a) => {
    const k = c01(a.k)
    const land = k >= 1 ? 0 : 1
    const shake = k > 0.55 && k < 1 ? jit(a.e, g.gi + 3) * l.size * 0.05 : 0
    return { s: 1 + Math.pow(1 - cubicIn(k * 1.05), 2) * 1.8 * land, a: c01(k * 3), dx: shake, dy: shake * 0.6 }
  },
  /** 从左边滑进来（弹簧） */
  slideL: (g, l, a) => {
    const ki = stag(a.k, g.gi, a.n, 0.3)
    return { dx: -(1 - spring(ki * 1.2)) * l.size * 7, a: c01(ki * 6), sx: 1 + (1 - c01(ki * 1.6)) * 0.4 }
  },
  /** 从右边滑进来 */
  slideR: (g, l, a) => {
    const ki = stag(a.k, a.n - 1 - g.gi, a.n, 0.3)
    return { dx: (1 - spring(ki * 1.2)) * l.size * 7, a: c01(ki * 6), sx: 1 + (1 - c01(ki * 1.6)) * 0.4 }
  },
  /** 翻牌（横向翻过来，背面是副色） */
  flip: (g, _l, a) => {
    const ki = stag(a.k, g.gi, a.n, 0.6)
    const c = Math.cos((1 - cubicOut(ki)) * Math.PI)
    return { sx: Math.abs(c) < 0.02 ? 0.02 : Math.abs(c), fill: c < 0 ? a.e.pal.b : undefined, a: c01(ki * 6) }
  },
  /** 转着放大进来 */
  spin: (g, _l, a) => {
    const ki = stag(a.k, g.gi, a.n, 0.5)
    return { rot: (1 - backOut(ki)) * Math.PI * 1.1, s: backOut(ki), a: c01(ki * 4) }
  },
  /** 果冻（压扁拉长几下） */
  jelly: (g, _l, a) => {
    const ki = stag(a.k, g.gi, a.n, 0.5)
    const w = Math.sin(ki * Math.PI * 3.2) * (1 - ki) * 0.55
    return { s: c01(ki * 3.5), sx: 1 + w, sy: 1 - w * 0.7 }
  },
  /** 四散的字飞回来拼好 */
  scatter: (g, l, a) => {
    const ki = stag(a.k, g.gi, a.n, 0.35)
    const e = cubicOut(ki)
    return { dx: (hash(g.gi * 3.1 + 1) - 0.5) * l.size * 7 * (1 - e), dy: (hash(g.gi * 5.7 + 2) - 0.5) * l.size * 5 * (1 - e), rot: (hash(g.gi + 9) - 0.5) * 3 * (1 - e), a: c01(ki * 3) }
  },
  /** 从镜头前推回来（很大 → 正常） */
  zoom: (g, _l, a) => {
    const ki = stag(a.k, g.gi, a.n, 0.3)
    return { s: 1 + (1 - expoOut(ki)) * 3.2, a: c01(ki * 2.5) }
  },
  /** 滚进来（像轮子从左边滚到位） */
  roll: (g, l, a) => {
    const ki = stag(a.k, g.gi, a.n, 0.45)
    const e = cubicOut(ki)
    return { dx: -(1 - e) * l.size * 3.2, rot: -(1 - e) * Math.PI * 2, a: c01(ki * 4) }
  },
  /** 摆进来（像挂着的牌子晃几下停住） */
  swing: (g, l, a) => {
    const ki = stag(a.k, g.gi, a.n, 0.5)
    const r = (1 - elasticOut(ki)) * 1.1
    return { rot: r, dx: Math.sin(r) * l.size * 0.5, dy: (1 - Math.cos(r)) * l.size * 0.5, a: c01(ki * 4) }
  },
  /** 弹性放大 */
  elastic: (g, _l, a) => {
    const ki = stag(a.k, g.gi, a.n, 0.4)
    return { s: elasticOut(ki), a: c01(ki * 5) }
  },
  /** 灯牌闪亮（一个个闪两下亮起来） */
  blink: (g, _l, a) => {
    const ki = stag(a.k, g.gi, a.n, 0.7)
    if (ki <= 0) return { hide: true }
    const on = ki >= 1 || hash(g.gi * 13 + a.e.seed * 7) > 0.45
    return { a: on ? 1 : 0.18 }
  },
  /** 乱码洗牌后定住（字先在本句的字里乱跳） */
  shuffle: (g, l, a) => {
    const ki = stag(a.k, g.gi, a.n, 0.6)
    if (ki <= 0) return { hide: true }
    if (ki >= 1) return {}
    const pool = l.glyphs
    const pick = pool[Math.floor(hash(g.gi * 7 + a.e.seed * 3.3) * pool.length)]
    return { ch: pick?.ch ?? g.ch, a: 0.55, fill: a.e.pal.b }
  },
  /** 一个个蹦起来再落下 */
  hop: (g, l, a) => {
    const ki = stag(a.k, g.gi, a.n, 0.65)
    return { dy: -Math.sin(c01(ki) * Math.PI) * l.size * 0.55, s: 0.55 + 0.45 * cubicOut(ki * 1.4), a: c01(ki * 5) }
  },
  /** 掉下来歪着落定（贴纸随手贴的感觉） */
  tossed: (g, l, a) => {
    const ki = stag(a.k, g.gi, a.n, 0.6)
    const tilt = (hash(g.gi * 2.3 + 4) - 0.5) * 0.32
    return { dy: -(1 - bounceOut(ki)) * l.size * 1.4, rot: tilt + (1 - ki) * (hash(g.gi) - 0.5) * 2, a: c01(ki * 5) }
  },
  /** 从底下长出来（底边不动） */
  grow: (g, l, a) => {
    const ki = stag(a.k, g.gi, a.n, 0.5)
    const sy = backOut(ki, 2.2)
    return { sy: Math.max(0.01, sy), dy: (1 - sy) * l.size * 0.45, a: c01(ki * 6) }
  },
  /** 横向拉长后收回（窄字最合适） */
  stretch: (g, l, a) => {
    const k = c01(a.k)
    const c = lineCx(l)
    const sx = 1 + (1 - cubicOut(k)) * 2.6
    return { sx, dx: (g.cx - c) * (sx - 1), a: c01(k * 3) }
  },
  /** 绕着圈飞进来 */
  orbit: (g, l, a) => {
    const ki = stag(a.k, g.gi, a.n, 0.5)
    const e = cubicOut(ki)
    const ang = (1 - e) * Math.PI * 1.6 + g.gi
    const r = (1 - e) * l.size * 3
    return { dx: Math.cos(ang) * r, dy: Math.sin(ang) * r, s: 0.3 + 0.7 * e, a: c01(ki * 4) }
  },
  /** 拉链（单数字从上、双数字从下） */
  zipper: (g, l, a) => {
    const ki = stag(a.k, g.gi, a.n, 0.45)
    return { dy: (g.gi % 2 ? 1 : -1) * (1 - backOut(ki)) * l.size * 1.5, a: c01(ki * 4) }
  },
  /** 多米诺（躺着的字一个个立起来） */
  domino: (g, l, a) => {
    const ki = stag(a.k, g.gi, a.n, 0.6)
    const r = -(1 - bounceOut(ki)) * (Math.PI / 2)
    return { rot: r, dx: -Math.sin(r) * l.size * 0.5 * -1, dy: (1 - Math.cos(r)) * l.size * 0.5, a: c01(ki * 6) }
  },
  /** 心跳（出来后跳两下） */
  beat: (g, _l, a) => {
    const ki = stag(a.k, g.gi, a.n, 0.25)
    const pulse = ki < 1 ? Math.sin(ki * Math.PI * 2) * (1 - ki) * 0.35 : 0
    return { s: c01(ki * 4) * (1 + pulse), a: c01(ki * 4) }
  },
  /** 原地抖着亮起来 */
  shake: (g, l, a) => {
    const ki = stag(a.k, g.gi, a.n, 0.3)
    const amp = (1 - ki) * l.size * 0.18
    return { dx: jit(a.e, g.gi * 2) * amp, dy: jit(a.e, g.gi * 2 + 1) * amp, a: c01(ki * 6) }
  },
  /** 从中间炸开回到位置 */
  burst: (g, l, a) => {
    const ki = stag(a.k, Math.abs(g.gi - (a.n - 1) / 2), a.n / 2 + 1, 0.4)
    const e = backOut(ki)
    const c = lineCx(l)
    return { dx: (c - g.cx) * (1 - e), s: e, a: c01(ki * 4) }
  },
  /** 斜着一个个落下（左上往右下） */
  cascade: (g, l, a) => {
    const ki = stag(a.k, g.gi, a.n, 0.7)
    const e = backOut(ki)
    return { dx: -(1 - e) * l.size * 0.9, dy: -(1 - e) * l.size * 1.1, a: c01(ki * 4) }
  },
  /** 一个个盖章 */
  stampEach: (g, l, a) => {
    const ki = stag(a.k, g.gi, a.n, 0.7)
    const s = ki < 1 ? 1 + Math.pow(1 - ki, 2) * 2 : 1
    const sh = ki > 0.7 && ki < 1 ? jit(a.e, g.gi) * l.size * 0.04 : 0
    return { s, a: c01(ki * 3), dx: sh }
  },
  /** 整行弹簧拉伸（像橡皮筋） */
  rubber: (g, l, a) => {
    const k = c01(a.k * 1.1)
    const c = lineCx(l)
    const sp = spring(k * 1.3, 1.2)
    return { dx: (g.cx - c) * (sp - 1), sy: 1 + (1 - sp) * 0.5, a: c01(k * 5) }
  },
  /** 整行从上面掉下来 */
  dropLine: (_g, l, a) => {
    const k = c01(a.k)
    return { dy: -(1 - bounceOut(k)) * l.size * 2.2, a: c01(k * 5) }
  },
  /** 整行从右边远处飞进来（带拖影的那种快） */
  dash: (_g, l, a) => {
    const k = c01(a.k)
    return { dx: (1 - expoOut(k)) * l.size * 10, sx: 1 + (1 - c01(k * 1.5)) * 0.6, a: c01(k * 6) }
  },
  /** 跳一下 + 落地压扁 */
  squash: (g, l, a) => {
    const ki = stag(a.k, g.gi, a.n, 0.5)
    const up = ki < 0.6 ? -Math.sin((ki / 0.6) * Math.PI) * l.size * 0.7 : 0
    const sq = ki >= 0.6 && ki < 1 ? Math.sin(((ki - 0.6) / 0.4) * Math.PI) * 0.3 : 0
    return { dy: up + sq * l.size * 0.2, sx: 1 + sq, sy: 1 - sq, a: c01(ki * 6) }
  },
  /** 一直轻轻晃（像挂在绳子上） */
  dangle: (g, _l, a) => {
    const ki = stag(a.k, g.gi, a.n, 0.5)
    return { rot: Math.sin(a.age * 3.2 + g.gi * 0.8) * 0.09, s: backOut(ki), a: c01(ki * 4) }
  },
  /** 一直轻轻浮动 */
  float: (g, l, a) => {
    const ki = stag(a.k, g.gi, a.n, 0.5)
    return { dy: Math.sin(a.age * 2.6 + g.gi * 0.75) * l.size * 0.07 + (1 - cubicOut(ki)) * l.size * 0.6, a: c01(ki * 3) }
  },
  /** 螺旋转进来 */
  spiral: (g, l, a) => {
    const ki = stag(a.k, g.gi, a.n, 0.5)
    const e = cubicOut(ki)
    const ang = (1 - e) * Math.PI * 3
    return { dx: Math.cos(ang) * (1 - e) * l.size * 2, dy: Math.sin(ang) * (1 - e) * l.size * 2, rot: (1 - e) * Math.PI * 2, s: e, a: c01(ki * 4) }
  },
  /** 竖着压下来（从很高的瘦字压成正常） */
  press: (g, _l, a) => {
    const ki = stag(a.k, g.gi, a.n, 0.4)
    const sp = spring(ki * 1.3)
    return { sy: 2 - sp, sx: Math.max(0.2, sp), a: c01(ki * 5) }
  },
  /** 虚影到实（先淡淡放大，再收紧） */
  ghost: (g, _l, a) => {
    const ki = stag(a.k, g.gi, a.n, 0.5)
    return { s: 1.4 - 0.4 * quartOut(ki), a: quartOut(ki) }
  },
  /** 逐字翻转落位（上下翻） */
  tumble: (g, l, a) => {
    const ki = stag(a.k, g.gi, a.n, 0.6)
    const c = Math.cos((1 - cubicOut(ki)) * Math.PI)
    return { sy: Math.max(0.02, Math.abs(c)), dy: (1 - ki) * -l.size * 0.4, fill: c < 0 ? a.e.pal.b : undefined, a: c01(ki * 6) }
  }
}

export const ANIM_KEYS = Object.keys(ANIMS)

/** 取动画（名字不对用 pop） */
export const animOf = (name: string): Anim => ANIMS[name] ?? (ANIMS.pop as Anim)

/**
 * 按动画画一组排好的字。inDur 进场秒数；extra 叠加在动画上的变化（比如读到的字换色）。
 */
export function playLaid(e: Env3, laid: Laid, anim: string, age: number, inDur: number, extra?: (g: Glyph, l: LaidLine) => GFx | null): void {
  const fn = animOf(anim)
  const k = age / Math.max(0.05, inDur)
  const a: AnimIn = { k, age, n: Math.max(1, laid.n), e, laid }
  paintLaid(e, laid, (g, l) => {
    const f = fn(g, l, a)
    if (!extra) return f
    const x = extra(g, l)
    if (!x) return f
    return {
      ...f,
      ...x,
      dx: (f.dx ?? 0) + (x.dx ?? 0),
      dy: (f.dy ?? 0) + (x.dy ?? 0),
      s: (f.s ?? 1) * (x.s ?? 1),
      rot: (f.rot ?? 0) + (x.rot ?? 0),
      a: (f.a ?? 1) * (x.a ?? 1),
      fill: x.fill ?? f.fill
    }
  })
}

/** 读到哪亮到哪：读过的字用 on 色，没读的用 off 色 */
export const readTint = (read: number, n: number, on: string, off: string) => (g: Glyph): GFx => ({ fill: g.gi < read * n + 0.5 ? on : off })

/** 正在读的那个字跳起来 */
export const readHop = (read: number, n: number) => (g: Glyph, l: LaidLine): GFx => {
  const pos = read * n
  const d = Math.abs(g.gi + 0.5 - pos)
  return d < 1 && read < 1 ? { dy: -Math.cos(d * Math.PI * 0.5) * l.size * 0.16, s: 1 + (1 - d) * 0.12 } : {}
}
