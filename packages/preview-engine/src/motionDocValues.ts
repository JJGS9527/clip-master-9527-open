/**
 * MotionDoc 的「值」：属性值的全部写法（schema + 求值 + 给 AI 的纠错提示）。
 *
 * 写法（向后兼容：旧文档里只会出现前 6 种，求值结果与旧实现逐像素一致）：
 * - 常量：`12` / `'#fff'` / `true`
 * - 关键帧：`{ keys: [{ t, v, ease }] }` —— v 可以是数字或**颜色**；t（进度 0..1）或 s（秒，负数 = 距结尾）；
 *   `hold:true` 停在左值；`v:null` 保持上一个值；轨道选项 loop / extrapolate / colorSpace / easeEach / rotate / scale / interp
 * - 参数绑定：`{ param, scale?, offset? }`
 * - 周期摆动：`{ wave: { amp, base?, cycles?, phase? } }`
 * - AE 式抖动：`{ wiggle: { amp, freq?, octaves?, ampMult?, seed?, base?, loop? } }`（freq 为每秒次数）
 * - 噪声：`{ noise: { amp, freq?, seed?, octaves?, type?, loop?, base? } }`（freq 为整段几个周期）
 * - 每份不同：`{ rand: [min, max], seed?, round? }`、`{ stagger: [base, step] }`、`{ cycle: [a, b, c] }`、`{ pick: [a, b, c] }`
 * - 叠加：`{ add: [值, 值, …] }`（例如关键帧 + 抖动）
 *
 * 缓动：所有 ease 字段接受 mg/ease.ts 的完整写法（名字 / cubic-bezier / steps / spring / wiggle …），
 * 认不出的名字在校验时报错（附最接近的名字），不会再悄悄退回 smoothstep。
 */

import { z } from 'zod'
import { easeCheck, type EaseSpec } from './mg/ease'
import { evalTrack, type TrackSpec } from './mg/track'
import { parseColor } from './mg/color'
import { wiggle, fractal1, loop1 } from './mg/noise'
import { rand, hashStr } from './mg/random'
import type { MotionValues } from './motionParams'
import { boolParam, numParam, strParam } from './motionParams'

// ── schema ──────────────────────────────────────────────────────────

/** 任意缓动写法：字符串 / [x1,y1,x2,y2] / {type,…}；不合法时报中文原因 */
export const easeSpecSchema: z.ZodType<EaseSpec> = z
  .union([z.string(), z.array(z.number()), z.object({ type: z.string() }).passthrough()])
  .superRefine((v, ctx) => {
    const msg = easeCheck(v)
    if (msg) ctx.addIssue({ code: z.ZodIssueCode.custom, message: msg })
  }) as unknown as z.ZodType<EaseSpec>

const keySchema = z
  .object({
    t: z.number().optional(),
    s: z.number().optional(),
    v: z.union([z.number(), z.string(), z.null()]),
    ease: easeSpecSchema.optional(),
    hold: z.boolean().optional()
  })
  .strict()

const loopSchema = z.union([
  z.boolean(),
  z
    .object({
      count: z.number().optional(),
      type: z.enum(['loop', 'reverse', 'mirror']).optional(),
      delay: z.number().min(0).optional()
    })
    .strict()
])

const EXTRAP = ['clamp', 'extend', 'hold', 'cycle', 'pingpong', 'offset', 'continue'] as const

const keysSchema = z
  .object({
    keys: z.array(keySchema).min(1),
    loop: loopSchema.optional(),
    extrapolate: z.union([z.enum(EXTRAP), z.tuple([z.enum(EXTRAP), z.enum(EXTRAP)])]).optional(),
    colorSpace: z.enum(['oklab', 'linear', 'oklch', 'srgb', 'hsl']).optional(),
    easeEach: easeSpecSchema.optional(),
    rotate: z.enum(['none', 'short', 'cw', 'ccw']).optional(),
    scale: z.enum(['linear', 'perceptual', 'log']).optional(),
    interp: z.enum(['segment', 'smooth']).optional()
  })
  .strict()
  .superRefine((track, ctx) => {
    // 一条轨道里的值要么全是数字，要么全是颜色
    let kind: 'number' | 'color' | null = null
    track.keys.forEach((k, i) => {
      if (k.v === null) return
      const here = typeof k.v === 'number' ? 'number' : parseColor(k.v) ? 'color' : null
      if (!here) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['keys', i, 'v'], message: `keys[${i}].v「${String(k.v)}」既不是数字也不是颜色` })
        return
      }
      if (kind && kind !== here) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['keys', i, 'v'], message: `keys[${i}].v 是${here === 'number' ? '数字' : '颜色'}，但前面的关键帧是${kind === 'number' ? '数字' : '颜色'}；一条轨道只能是一种` })
      kind = kind ?? here
    })
  })

const waveSchema = z.object({ wave: z.object({ base: z.number().optional(), amp: z.number(), cycles: z.number().optional(), phase: z.number().optional() }).strict() }).strict()

const wiggleSchema = z
  .object({
    wiggle: z
      .object({
        amp: z.number(),
        freq: z.number().min(0).max(60).optional(),
        octaves: z.number().int().min(1).max(6).optional(),
        ampMult: z.number().min(0).max(1).optional(),
        seed: z.number().optional(),
        base: z.number().optional(),
        loop: z.boolean().optional()
      })
      .strict()
  })
  .strict()

const noiseSchema = z
  .object({
    noise: z
      .object({
        amp: z.number(),
        freq: z.number().min(0).max(200).optional(),
        seed: z.number().optional(),
        octaves: z.number().int().min(1).max(6).optional(),
        type: z.enum(['simplex', 'fbm', 'ridged']).optional(),
        loop: z.boolean().optional(),
        base: z.number().optional()
      })
      .strict()
  })
  .strict()

const randSchema = z.object({ rand: z.tuple([z.number(), z.number()]), seed: z.number().optional(), round: z.boolean().optional() }).strict()
const staggerValueSchema = z.object({ stagger: z.tuple([z.number(), z.number()]) }).strict()
const listItem = z.union([z.number(), z.string()])
const cycleSchema = z.object({ cycle: z.array(listItem).min(1) }).strict()
const pickSchema = z.object({ pick: z.array(listItem).min(1), seed: z.number().optional() }).strict()
const paramSchema = z.object({ param: z.string().min(1), scale: z.number().optional(), offset: z.number().optional() }).strict()

export type KeyframeValue = z.infer<typeof keysSchema>

/** 属性值（全部写法的并集） */
export type MotionDocValue =
  | number
  | string
  | boolean
  | KeyframeValue
  | z.infer<typeof paramSchema>
  | z.infer<typeof waveSchema>
  | z.infer<typeof wiggleSchema>
  | z.infer<typeof noiseSchema>
  | z.infer<typeof randSchema>
  | z.infer<typeof staggerValueSchema>
  | z.infer<typeof cycleSchema>
  | z.infer<typeof pickSchema>
  | { add: MotionDocValue[] }

export const valueSchema: z.ZodType<MotionDocValue> = z.lazy(() =>
  z.union([
    z.number(),
    z.string(),
    z.boolean(),
    keysSchema,
    paramSchema,
    waveSchema,
    wiggleSchema,
    noiseSchema,
    randSchema,
    staggerValueSchema,
    cycleSchema,
    pickSchema,
    z.object({ add: z.array(valueSchema).min(1).max(8) }).strict()
  ])
) as z.ZodType<MotionDocValue>

// ── 求值 ────────────────────────────────────────────────────────────

/** 求值上下文：一层图层在一帧里的时间与身份 */
export interface EvalCtx {
  /** 这一层看到的进度 0..1（已含重复副本的时间偏移） */
  progress: number
  values: MotionValues
  /** 片段秒数（引擎注入的 __clipSec，缩略图缺省 durationFrames/30） */
  clipSec: number
  /** 文档种子 */
  seed: number
  /** 在父级里的序号（或重复器的副本序号）——{rand}/{stagger}/{cycle} 用 */
  index: number
  /** 图层的稳定路径键（id 或下标路径）——每层的随机互不相同 */
  key: string
}

const trackCache = new WeakMap<object, TrackSpec>()

function trackOf(v: KeyframeValue): TrackSpec {
  let t = trackCache.get(v)
  if (!t) {
    t = v as unknown as TrackSpec
    trackCache.set(v, t)
  }
  return t
}

const salt = (ec: EvalCtx, prop: string, extra = 0): number => (ec.seed | 0) ^ hashStr(ec.key) ^ Math.imul(hashStr(prop) + extra, 0x9e3779b1)

function isObj(v: unknown): v is Record<string, unknown> {
  return Boolean(v && typeof v === 'object' && !Array.isArray(v))
}

/** 求数值。prop = 属性名（给 wiggle / noise / rand 分配互不相关的随机序列） */
export function evalNum(value: MotionDocValue | undefined, fallback: number, ec: EvalCtx, prop = ''): number {
  if (value === undefined) return fallback
  if (typeof value === 'number') return value
  if (typeof value === 'boolean') return value ? 1 : 0
  if (typeof value === 'string') {
    const parsed = Number(value)
    return Number.isFinite(parsed) ? parsed : fallback
  }
  if (!isObj(value)) return fallback
  if ('keys' in value) {
    const out = evalTrack(trackOf(value as KeyframeValue), ec.progress, { clipSec: ec.clipSec })
    return typeof out === 'number' && Number.isFinite(out) ? out : fallback
  }
  if ('wave' in value) {
    const wave = (value as z.infer<typeof waveSchema>).wave
    return (wave.base ?? 0) + wave.amp * Math.sin(2 * Math.PI * ((wave.cycles ?? 1) * ec.progress + (wave.phase ?? 0)))
  }
  if ('param' in value) {
    const v = value as z.infer<typeof paramSchema>
    return numParam(ec.values, v.param, fallback) * (v.scale ?? 1) + (v.offset ?? 0)
  }
  if ('wiggle' in value) {
    const w = (value as z.infer<typeof wiggleSchema>).wiggle
    const t = ec.progress * ec.clipSec
    return (w.base ?? 0) + wiggle(t, { freq: w.freq ?? 2, amp: w.amp, octaves: w.octaves ?? 1, ampMult: w.ampMult ?? 0.5, seed: salt(ec, prop, w.seed ?? 0), loop: w.loop ? ec.clipSec : undefined })
  }
  if ('noise' in value) {
    const n = (value as z.infer<typeof noiseSchema>).noise
    const seed = salt(ec, prop, n.seed ?? 0)
    const freq = n.freq ?? 1
    const type = n.type ?? 'simplex'
    let v: number
    if (n.loop ?? true) {
      // 整段一个圆：首尾同值；半径 ∝ 频率，保持观感上的变化快慢
      v = loop1(seed, ec.progress, Math.max(0.15, freq * 0.45))
      if (type === 'ridged') v = 1 - 2 * Math.abs(v)
    } else v = fractal1(seed, ec.progress * freq, { type: type === 'simplex' ? 'fbm' : type, octaves: n.octaves ?? 1 })
    return (n.base ?? 0) + n.amp * v
  }
  if ('rand' in value) {
    const r = value as z.infer<typeof randSchema>
    const u = rand(salt(ec, prop, r.seed ?? 0), ec.index, 3)
    const v = r.rand[0] + (r.rand[1] - r.rand[0]) * u
    return r.round ? Math.round(v) : v
  }
  if ('stagger' in value) {
    const s = (value as z.infer<typeof staggerValueSchema>).stagger
    return s[0] + s[1] * ec.index
  }
  if ('cycle' in value) {
    const list = (value as z.infer<typeof cycleSchema>).cycle
    const item = list[((ec.index % list.length) + list.length) % list.length]
    return typeof item === 'number' ? item : Number(item) || fallback
  }
  if ('pick' in value) {
    const p = value as z.infer<typeof pickSchema>
    const item = p.pick[Math.min(p.pick.length - 1, Math.floor(rand(salt(ec, prop, p.seed ?? 0), ec.index, 5) * p.pick.length))]
    return typeof item === 'number' ? item : Number(item) || fallback
  }
  if ('add' in value) {
    let sum = 0
      ; (value as { add: MotionDocValue[] }).add.forEach((part, i) => {
        sum += evalNum(part, 0, ec, `${prop}#${i}`)
      })
    return sum
  }
  return fallback
}

/** 求字符串（颜色 / 文案）：颜色关键帧在这里插值（缺省 OKLab） */
export function evalStr(value: MotionDocValue | undefined, fallback: string, ec: EvalCtx, prop = ''): string {
  if (value === undefined) return fallback
  if (typeof value === 'string') return value
  if (typeof value === 'number') return String(value)
  if (typeof value === 'boolean') return value ? '1' : ''
  if (!isObj(value)) return fallback
  if ('param' in value) return strParam(ec.values, (value as z.infer<typeof paramSchema>).param, fallback) || fallback
  if ('keys' in value) {
    const out = evalTrack(trackOf(value as KeyframeValue), ec.progress, { clipSec: ec.clipSec })
    return typeof out === 'string' ? out : typeof out === 'number' ? String(out) : fallback
  }
  if ('cycle' in value) {
    const list = (value as z.infer<typeof cycleSchema>).cycle
    return String(list[((ec.index % list.length) + list.length) % list.length])
  }
  if ('pick' in value) {
    const p = value as z.infer<typeof pickSchema>
    return String(p.pick[Math.min(p.pick.length - 1, Math.floor(rand(salt(ec, prop, p.seed ?? 0), ec.index, 5) * p.pick.length))])
  }
  // 其余数值写法（wave / wiggle / rand …）当数字求出来再转字符串
  const n = evalNum(value, Number.NaN, ec, prop)
  return Number.isFinite(n) ? String(n) : fallback
}

export function evalBool(value: MotionDocValue | undefined, fallback: boolean, ec: EvalCtx, prop = ''): boolean {
  if (value === undefined) return fallback
  if (typeof value === 'boolean') return value
  if (isObj(value) && 'param' in value) return boolParam(ec.values, (value as z.infer<typeof paramSchema>).param, fallback)
  return evalNum(value, fallback ? 1 : 0, ec, prop) > 0.5
}

/** 这个值会随时间变化吗（lint 判断「有没有动画」用） */
export function isAnimatedValue(value: MotionDocValue | undefined): boolean {
  if (!isObj(value)) return false
  if ('add' in value) return (value as { add: MotionDocValue[] }).add.some(isAnimatedValue)
  return 'keys' in value || 'wave' in value || 'wiggle' in value || 'noise' in value
}

/** 关键帧轨道（排好序），不是关键帧返回 null */
export function sortedKeys(value: MotionDocValue | undefined): Array<{ t: number; v: number | string | null; ease?: EaseSpec }> | null {
  if (!isObj(value) || !('keys' in value)) return null
  const keys = (value as KeyframeValue).keys
  const n = keys.length
  return keys
    .map((k, i) => ({ t: typeof k.t === 'number' ? k.t : typeof k.s === 'number' ? (k.s < 0 ? 1 + k.s / 5 : k.s / 5) : n > 1 ? i / (n - 1) : 0, v: k.v, ease: k.ease }))
    .sort((a, b) => a.t - b.t)
}

const KIND_HINT =
  '属性值的写法：常量（数字 / 颜色字符串 / true）、关键帧 { keys: [{ t, v, ease? }] }（v 可以是颜色）、' +
  '参数绑定 { param }、摆动 { wave: { amp } }、抖动 { wiggle: { amp, freq } }、噪声 { noise: { amp } }、' +
  '每份随机 { rand: [min, max] }、每份递增 { stagger: [base, step] }、轮换 { cycle: [a, b] }、叠加 { add: [值, 值] }'

/**
 * 把「属性值不合法」翻译成能照着改的一句话（zod 对 union 失败只会给 Invalid input）。
 * 返回 null = 没什么可补充的，保留 zod 原报文。
 */
export function explainValue(value: unknown): string | null {
  if (Array.isArray(value)) return `属性值不能直接写数组；关键帧要包一层：{ keys: [{ t: 0, v: 0 }, { t: 1, v: 1 }] }，每份不同用 { cycle: [a, b, c] }`
  if (value === null || value === undefined) return '属性值不能是 null；不需要这个属性就整个删掉'
  if (typeof value !== 'object') return null
  const obj = value as Record<string, unknown>
  const stray = (allowed: string[]): string[] => Object.keys(obj).filter((n) => !allowed.includes(n))
  if ('keys' in obj) {
    const keys = obj.keys
    if (!Array.isArray(keys)) return '{ keys: … } 里的 keys 必须是数组'
    if (!keys.length) return '关键帧数组是空的；至少要一个 { t, v }，不需要动画就直接写常量'
    for (let i = 0; i < keys.length; i += 1) {
      const k = keys[i] as Record<string, unknown> | null
      if (!k || typeof k !== 'object') return `keys[${i}] 必须是 { t, v, ease? } 这样的对象`
      if (k.t !== undefined && typeof k.t !== 'number') return `keys[${i}].t 要是数字（元件内进度 0..1，不是帧号）`
      if (k.s !== undefined && typeof k.s !== 'number') return `keys[${i}].s 要是数字（秒；负数 = 距片段结尾多少秒）`
      if (!('v' in k)) return `keys[${i}] 缺 v（这一刻的值：数字或颜色）`
      if (k.v !== null && typeof k.v !== 'number' && !(typeof k.v === 'string' && parseColor(k.v))) return `keys[${i}].v「${String(k.v)}」要是数字或颜色（如 "#ff3366"）`
      if (k.ease !== undefined) {
        const msg = easeCheck(k.ease)
        if (msg) return `keys[${i}].${msg}`
      }
      const extra = Object.keys(k).filter((n) => !['t', 's', 'v', 'ease', 'hold'].includes(n))
      if (extra.length) return `keys[${i}] 里有多余字段 ${extra.join('/')}；只认 t / s / v / ease / hold`
    }
    const extra = stray(['keys', 'loop', 'extrapolate', 'colorSpace', 'easeEach', 'rotate', 'scale', 'interp'])
    if (extra.length) return `{ keys: … } 旁边只能放 loop / extrapolate / colorSpace / easeEach / rotate / scale / interp，多了 ${extra.join('/')}`
    return null
  }
  if ('param' in obj) {
    if (typeof obj.param !== 'string' || !obj.param) return '{ param: … } 的 param 必须是参数名字符串'
    const extra = stray(['param', 'scale', 'offset'])
    return extra.length ? `{ param: … } 只认 param / scale / offset，多了 ${extra.join('/')}` : null
  }
  if ('wave' in obj) {
    const wave = obj.wave as Record<string, unknown> | null
    if (!wave || typeof wave !== 'object') return '{ wave: … } 里要是 { amp, base?, cycles?, phase? } 对象'
    if (typeof wave.amp !== 'number') return '{ wave: … } 缺 amp（摆动幅度，数字）'
    const extra = Object.keys(wave).filter((n) => !['base', 'amp', 'cycles', 'phase'].includes(n))
    return extra.length ? `{ wave: … } 只认 base / amp / cycles / phase，多了 ${extra.join('/')}` : null
  }
  if ('wiggle' in obj) {
    const w = obj.wiggle as Record<string, unknown> | null
    if (!w || typeof w !== 'object' || typeof w.amp !== 'number') return '{ wiggle: … } 要写成 { wiggle: { amp: 0.01, freq: 3 } }（amp 必填；freq = 每秒几次）'
    const extra = Object.keys(w).filter((n) => !['amp', 'freq', 'octaves', 'ampMult', 'seed', 'base', 'loop'].includes(n))
    return extra.length ? `{ wiggle: … } 只认 amp / freq / octaves / ampMult / seed / base / loop，多了 ${extra.join('/')}` : null
  }
  if ('noise' in obj) {
    const n = obj.noise as Record<string, unknown> | null
    if (!n || typeof n !== 'object' || typeof n.amp !== 'number') return '{ noise: … } 要写成 { noise: { amp: 0.02, freq: 2 } }（amp 必填；freq = 整段几个起伏）'
    return null
  }
  if ('rand' in obj) return Array.isArray(obj.rand) && obj.rand.length === 2 ? null : '{ rand: … } 要写成 { rand: [最小, 最大] }'
  if ('stagger' in obj) return Array.isArray(obj.stagger) && obj.stagger.length === 2 ? null : '{ stagger: … } 要写成 { stagger: [第一份的值, 每份增加多少] }'
  if ('cycle' in obj || 'pick' in obj) return null
  if ('add' in obj) return Array.isArray(obj.add) && obj.add.length ? null : '{ add: … } 要写成 { add: [值1, 值2] }（结果相加）'
  return KIND_HINT
}
