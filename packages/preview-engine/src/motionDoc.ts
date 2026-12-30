/**
 * `MotionDoc` —— 声明式动效文档（自定义动效的中间表示 / IR）。
 *
 * ## 为什么需要它
 *
 * 内置动效资产是 `MotionAssetDef`，它的核心字段是
 *
 *     draw: (ctx, p, w, h, params) => void
 *
 * 一个 **JS 闭包**。这让「让 AI 做一个动效并保存成可复用文件」在架构上做不到：
 * 函数不能序列化，全部 593 个资产都写死在代码里，全仓没有任何运行时注册机制。
 *
 * ## 为什么不走别的路
 *
 * - **存代码字符串 + `eval`**：Electron 渲染进程执行外部 JS，安全边界直接破了，
 *   CSP 与打包都要改。而且用户互传动效文件就等于互传可执行代码。
 * - **存 Lottie JSON**：它是 AE 工具链的**产物**格式，不是给人/模型手写的；
 *   模型直接写极易出错，而且要额外引入渲染器，和现有 Canvas 2D 合成管线接不上。
 * - **自定义声明式 IR（本文件）**：表达力可控（只覆盖 MG 真正需要的图形与关键帧），
 *   可用 zod 校验，模型好写，可渐进扩展，而且渲染直接复用现有的 Canvas 2D 工具箱。
 *
 * ## 两条硬约束
 *
 * 1. **不重写内置资产**。`MotionDoc` 经 `motionDocToAsset()` 包成一个普通
 *    `MotionAssetDef`，下游（面板、缩略图、引擎、关键帧）完全不用改。
 * 2. **不可能出现裸像素**。所有长度单位都是「相对短边」的比例，由解释器统一乘
 *    `min(w, h)`。这从根上堵掉了之前在效果库里反复出现的那一类缺陷
 *    （同一个数值在 1080p 合适、4K 上只有一半相对粗细）。
 */

import { z } from 'zod'
import { paintText } from './paintKit'
import { previewLog } from './previewLog'
import type { MotionParamDef, MotionValues } from './motionParams'
import { strParam } from './motionParams'
import { drawPhotoFrame, motionPicture } from './motionImages'
import { easeCheck, easeFn, isOvershootEase, type EaseSpec } from './mg/ease'
import {
  easeSpecSchema,
  evalBool,
  evalNum,
  evalStr,
  explainValue as explainValueKind,
  isAnimatedValue,
  sortedKeys,
  valueSchema as valueSchemaV,
  type EvalCtx,
  type MotionDocValue as ValueOfDoc
} from './motionDocValues'
import { MG_LAYER_TYPES, mgLayerIssues, needsMg, paintLayerMg, type LegacyHelpers } from './motionDocPaint'
import type { XyzSpec } from './mg/pose'
import { MOTION_SOUND_MAX_CUES, type MotionSoundCue } from './motionSound'
import { elementModsOf, motionDocElements } from './motionDocElements'

/** 当前 schema 版本。读到更高版本时拒绝加载而不是猜。 */
export const MOTION_DOC_SCHEMA = 1

/**
 * 插值曲线。前 6 个是最初的集合（与关键帧系统同名），后面是专业 MG 常用的扩展：
 * 三次/四次/指数缓动决定了「高级感」—— smoothstep 的起停太对称，看着像 PPT。
 */
export const MOTION_DOC_EASES = [
  'linear',
  'ease',
  'easeIn',
  'easeOut',
  'easeOutBack',
  'hold',
  'easeInOut',
  'easeInCubic',
  'easeOutCubic',
  'easeInOutCubic',
  'easeOutQuart',
  'easeInOutQuart',
  'easeOutExpo',
  'easeInOutExpo',
  'easeInBack',
  'easeInOutBack',
  'easeOutElastic',
  'easeOutBounce',
  'spring'
] as const
export type MotionDocEase = (typeof MOTION_DOC_EASES)[number]

/** 会冲过目标值的曲线：只能用在位置/缩放/旋转上，不能用在有上界的量上 */
export const OVERSHOOT_EASES: ReadonlySet<MotionDocEase> = new Set([
  'easeOutBack',
  'easeInBack',
  'easeInOutBack',
  'easeOutElastic',
  'spring'
])

/**
 * 常见的「别家命名」→ 本 IR 的名字。
 *
 * 写动画的人（和模型）肌肉记忆里是 GSAP / CSS / Framer 的叫法：`power2.out`、`back.out`、
 * `ease-in-out`、`easeOutQuad`。以前这些一律校验失败，模型要来回改好几轮。
 * 能无歧义映射的就在校验前自动改掉，并在返回里告知。
 */
const EASE_ALIASES: Record<string, MotionDocEase> = {
  smooth: 'ease',
  smoothstep: 'ease',
  default: 'ease',
  step: 'hold',
  steps: 'hold',
  'ease-in': 'easeIn',
  'ease-out': 'easeOut',
  'ease-in-out': 'easeInOut',
  easeinout: 'easeInOut',
  inout: 'easeInOut',
  easeInQuad: 'easeIn',
  easeOutQuad: 'easeOut',
  easeInOutQuad: 'easeInOut',
  easeInSine: 'easeIn',
  easeOutSine: 'easeOut',
  easeInOutSine: 'easeInOut',
  easeInQuart: 'easeInCubic',
  easeInExpo: 'easeInCubic',
  easeOutQuint: 'easeOutQuart',
  easeInOutQuint: 'easeInOutQuart',
  easeOutCirc: 'easeOutCubic',
  outBack: 'easeOutBack',
  backOut: 'easeOutBack',
  inBack: 'easeInBack',
  outElastic: 'easeOutElastic',
  elastic: 'easeOutElastic',
  outBounce: 'easeOutBounce',
  bounce: 'easeOutBounce',
  'power1.out': 'easeOut',
  'power1.in': 'easeIn',
  'power1.inout': 'easeInOut',
  'power2.out': 'easeOutCubic',
  'power2.in': 'easeInCubic',
  'power2.inout': 'easeInOutCubic',
  'power3.out': 'easeOutQuart',
  'power3.inout': 'easeInOutQuart',
  'power4.out': 'easeOutExpo',
  'expo.out': 'easeOutExpo',
  'expo.inout': 'easeInOutExpo',
  'back.out': 'easeOutBack',
  'back.in': 'easeInBack',
  'back.inout': 'easeInOutBack',
  'elastic.out': 'easeOutElastic',
  'bounce.out': 'easeOutBounce',
  'sine.out': 'easeOut',
  'sine.in': 'easeIn',
  'sine.inout': 'easeInOut',
  'circ.out': 'easeOutCubic',
  'cubic.out': 'easeOutCubic',
  'quart.out': 'easeOutQuart'
}

/**
 * 规范一个 ease 写法：完整缓动语法（mg/ease.ts）认得的原样返回（GSAP / CSS / Penner 名、cubic-bezier、
 * spring、steps …都精确支持）；语法认不出、但属于旧别名表的，映射成旧名字；都不行返回 null。
 */
export function normalizeEase(raw: unknown): string | null {
  if (typeof raw !== 'string') return null
  const trimmed = raw.trim()
  if ((MOTION_DOC_EASES as readonly string[]).includes(trimmed)) return trimmed
  if (easeCheck(trimmed) === null) return trimmed
  const direct = EASE_ALIASES[trimmed] ?? EASE_ALIASES[trimmed.toLowerCase()]
  if (direct) return direct
  // 大小写不一致的正式名（easeoutcubic / EaseOutCubic）
  const hit = MOTION_DOC_EASES.find((name) => name.toLowerCase() === trimmed.toLowerCase().replace(/[-_\s]/g, ''))
  return hit ?? null
}

// ── 值 ──────────────────────────────────────────────────────────────

/**
 * 属性值的全部写法（常量 / 关键帧（数字或颜色，t 进度或 s 秒）/ 参数绑定 / wave / wiggle / noise /
 * rand / stagger / cycle / pick / add）定义在 motionDocValues.ts —— 效果定义文档等别处复用同一套。
 *
 * 绑定是「让用户可调」的唯一途径 —— 参数在 `MotionDoc.params` 里自己声明，
 * 不再像内置资产那样靠 id 去 `motionParams.ts` 的硬编码集合里反查。
 */
const valueSchema = valueSchemaV

export type MotionDocValue = ValueOfDoc

// ── 参数声明 ─────────────────────────────────────────────────────────

/**
 * 参数自己声明。这是 `MotionDoc` 与内置资产最本质的差别：
 * 内置资产的控件是 `motionParams.ts` 按 id / category 反查出来的，
 * 新 id 不在那些集合里就只能拿到 4 个通用位置参数 —— 自定义动效因此无法声明自己的参数。
 */
const paramSchema = z.object({
  key: z.string().min(1),
  label: z.string().min(1),
  /** image = 配图选择（属性面板里是选图按钮），值是图片路径 */
  type: z.enum(['range', 'color', 'text', 'toggle', 'select', 'image']),
  group: z.enum(['transform', 'anim', 'look', 'text', 'image']).default('look'),
  min: z.number().optional(),
  max: z.number().optional(),
  step: z.number().optional(),
  unit: z.string().optional(),
  default: z.union([z.number(), z.string(), z.boolean()]),
  options: z.array(z.object({ value: z.string(), label: z.string() })).optional()
})

// ── 图层 ─────────────────────────────────────────────────────────────

export const MOTION_DOC_LAYER_TYPES = [
  'group',
  'rect',
  'ellipse',
  'line',
  'polyline',
  'polygon',
  'text',
  'arc',
  'star',
  'path',
  /**
   * 图片位（排版 / 图文版式用）：画用户在属性面板里选的配图，没选就画占位块。
   * `slot`（1..6）对应参数 img / img2…img6；也可以 `src:{param:"img"}` 显式绑定。
   * 和内置的 113 个图文版式走同一套取图与缓存（motionImages.ts）。
   */
  'image',
  /**
   * MG 工具箱的新图层（motionDocPaint.ts 绘制）：shape 参数化形状、particles 粒子、background 程序化背景、
   * annotation 手绘标注、counter 计数器、textPath 路径文字、chart 图表、data 数据贴纸、loader 加载动画、
   * burst 放射爆发、repeater 重复器、handText 笔画艺术字（handLetter.ts：按笔画画出来的书法 / 手写 / 涂鸦字）。
   */
  ...MG_LAYER_TYPES
] as const

/**
 * 入场 / 出场预设。
 *
 * 为什么要有预设：AI 生成的动效「没有规范」的根源是每一层都手写关键帧 ——
 * 时长、曲线、位移距离每次都不一样，同一个元件里几层的节奏对不上，看着就廉价。
 * 预设把专业 MG 的入场/出场固化下来（时长、曲线、位移量都是调过的），
 * 配合 group 的 `stagger` 做逐个错开，写一行就是一套规范的动画。
 */
export const MOTION_DOC_ANIM_PRESETS = [
  'fade',
  'fadeUp',
  'fadeDown',
  'fadeLeft',
  'fadeRight',
  'slideUp',
  'slideDown',
  'slideLeft',
  'slideRight',
  'pop',
  'zoomIn',
  'zoomOut',
  'blurIn',
  'drop',
  'spin',
  'flipX',
  'wipeRight',
  'wipeLeft',
  'wipeUp',
  'wipeDown',
  'typewriter',
  'draw'
] as const
export type MotionDocAnimPreset = (typeof MOTION_DOC_ANIM_PRESETS)[number]

export type AnimSpec = {
  /** 预设名：上面 22 个经典预设，或姿态库（mg/pose.ts POSE_CATALOG）里的任意入场 / 出场名 */
  preset?: MotionDocAnimPreset | (string & {})
  /** 开始的元件内进度（入场默认 0；出场默认 1 - dur） */
  at?: number
  /** 持续多久（元件内进度比例；入场默认 0.2，出场默认 0.16） */
  dur?: number
  ease?: EaseSpec
  /** 位移距离（相对短边），slide/fade 方向类用。不写用预设默认值 */
  dist?: number
  /** 时长（秒，优先于 dur）——入场 / 出场按秒写，片段长短不影响快慢 */
  sec?: number
  /** 入场：开始前等多少秒 */
  delay?: number
  /** 出场：提前多少秒结束（出场默认锚定片段末尾） */
  lead?: number
  /** 幅度倍数（0.4 = 更克制，1.5 = 更夸张） */
  intensity?: number
  /** 组合写法（animxyz）："fade up-3 small rotate-right" 或对象 */
  xyz?: string | XyzSpec
}

const animSchema: z.ZodType<AnimSpec> = z
  .object({
    preset: z.string().min(1).optional(),
    at: z.number().min(0).max(1).optional(),
    dur: z.number().min(0.01).max(1).optional(),
    ease: easeSpecSchema.optional(),
    dist: z.number().min(0).max(2).optional(),
    sec: z.number().min(0.02).max(30).optional(),
    delay: z.number().min(0).max(600).optional(),
    lead: z.number().min(0).max(600).optional(),
    intensity: z.number().min(0).max(3).optional(),
    xyz: z.union([z.string().min(1), z.record(z.string(), z.unknown())]).optional()
  })
  .strict() as z.ZodType<AnimSpec>

/**
 * 图层。
 *
 * 位置（x/y）是**画面比例**（0..1）；描边宽度、圆角、字号是「相对短边的比例」，
 * 由解释器乘 `min(w,h)`。所以这里写不出裸像素。
 *
 * 尺寸有两种写法，**这是最容易写错的地方**：
 * - `w` / `h`：各自相对画面的宽和高。适合「铺满整宽的字幕条」这类跟着画幅走的东西。
 *   注意 `w === h` 在非正方形画幅上**不是正方形** —— 1920×1080 上 `w:0.3,h:0.3`
 *   是 576×324，圆会变成横向拉长的椭圆。
 * - `size`：等比尺寸，都相对短边。**圆、正方形、正多边形、勾这类要保持形状的一律用它。**
 *   给了 `size` 就忽略 `w`/`h`。
 */
export type LayerShape = {
  id?: string
  type: (typeof MOTION_DOC_LAYER_TYPES)[number]
  props?: Record<string, MotionDocValue>
  /**
   * `polyline` / `polygon` 的顶点，**相对图层框的 0..1 坐标**（左上角是 [0,0]）。
   *
   * 放在 props 外面是因为它是结构而不是可动画的属性值：`MotionDocValue` 只覆盖
   * 数字/字符串/布尔/关键帧/参数绑定，塞不进一个坐标数组。
   */
  points?: Array<[number, number]>
  /** `path` 的 SVG 路径数据，坐标系是 0..100 的图层框（左上 0,0 / 右下 100,100） */
  d?: string
  /** 入场预设 */
  enter?: AnimSpec
  /** 出场预设 */
  exit?: AnimSpec
  /**
   * 子图层的入场依次错开：数字 = 元件内进度比例（旧写法）；
   * 对象 = 秒级错开 { each | amount, from: start|center|end|edges|random|下标, grid:[列,行], ease, reversed, jitter, seed }
   */
  stagger?: number | Record<string, unknown>
  children?: LayerShape[]
  // ── MG 工具箱（motionDocPaint.ts） ──
  /** 停留期间的循环强调：预设名，或 { preset, period(秒), intensity, delay } */
  loop?: string | { preset: string; period?: number; intensity?: number; delay?: number }
  /** 图层效果链（发光 / 投影 / 描边 / 运动模糊 / 色散 / 故障 / 扫光 …，长度单位 S） */
  effects?: Array<{ type: string;[k: string]: unknown }>
  /** 矢量遮罩（局部坐标）：{ shape | d, props, mode: add|subtract|intersect|difference, inverted, feather, expand, opacity } */
  masks?: Array<Record<string, unknown>>
  /** 轨道蒙版：只在 layer 画出（alpha）/ 亮（luma）的地方显示本层 */
  matte?: { layer: LayerShape; mode?: 'alpha' | 'alphaInverted' | 'luma' | 'lumaInverted' }
  /** 网格变形：{ kind: wave|flag|bulge|pinch|twist|arc|ripple, amount, wavelength, speed, … } */
  warp?: Record<string, unknown>
  /** 重复器：{ mode: step|linear|radial|grid|path|points, count, … }（长度单位 S） */
  repeat?: Record<string, unknown>
  /** 路径修改器（圆角 / 鼓起 / 锯齿 / 扭转 / 抖动 / 偏移 / 镜像 …） */
  modifiers?: Array<{ type: string;[k: string]: unknown }>
  /** 形状变形目标：{ d | shape, params }；进度用属性 morph（0..1，可打关键帧） */
  morph?: { d?: string; shape?: string; params?: Record<string, unknown>; mode?: 'auto' | 'resample' | 'direct' }
  /** 沿路径运动：{ d（画面坐标 0..100）, orient, offsetDeg, loop }；进度用属性 pathT */
  motionPath?: { d: string; orient?: boolean; offsetDeg?: number; loop?: boolean }
  /** 文字逐字 / 逐词动画：{ enter, hold, exit, emphasis }（见 mg/text.ts TEXT_PRESETS） */
  animate?: Record<string, unknown>
  /** 这一层按多少 fps 抽帧（12 = 一拍二） */
  fps?: number
  /** shape 图层的形状名（见 mg/shapes.ts SHAPE_KINDS） */
  shape?: string
  /** particles / background 的预设名 */
  preset?: string
  /** particles：覆盖预设的字段 */
  particles?: Record<string, unknown>
  /** background：预设参数 */
  params?: Record<string, unknown>
  /** annotation 的种类 */
  kind?: string
  /** chart 图层的图表 */
  chart?: Record<string, unknown>
  /** data 图层：{ kind: progress|gauge|barGauge|stat|sparkline, … } */
  data?: Record<string, unknown>
  /** loader 图层的加载动画名 */
  loader?: string
  /** burst 图层：{ count, degree, radius:[起,止](S), angle, spin, scale, swirl, … } */
  burst?: Record<string, unknown>
  /** counter 的数字格式：{ mode: auto|wan|yi|pct|si, digits, decimals, prefix, suffix } */
  format?: Record<string, unknown>
  /** counter 的样式：roll / odometer = 数字滚轮 */
  style?: string
  /** particles 的种子 */
  seed?: number
}

const obj = z.record(z.string(), z.unknown())

const layerSchema: z.ZodType<LayerShape> = z.lazy(() =>
  z.object({
    id: z.string().optional(),
    type: z.enum(MOTION_DOC_LAYER_TYPES),
    props: z.record(z.string(), valueSchema).optional(),
    points: z.array(z.tuple([z.number(), z.number()])).min(2).optional(),
    d: z.string().min(1).optional(),
    enter: animSchema.optional(),
    exit: animSchema.optional(),
    stagger: z.union([z.number().min(0).max(0.5), obj]).optional(),
    children: z.array(layerSchema).optional(),
    loop: z.union([z.string().min(1), z.object({ preset: z.string().min(1), period: z.number().min(0.05).max(60).optional(), intensity: z.number().min(0).max(3).optional(), delay: z.number().min(0).optional() }).strict()]).optional(),
    effects: z.array(z.object({ type: z.string().min(1) }).passthrough()).max(8).optional(),
    masks: z.array(obj).max(8).optional(),
    matte: z.object({ layer: layerSchema, mode: z.enum(['alpha', 'alphaInverted', 'luma', 'lumaInverted']).optional() }).strict().optional(),
    warp: obj.optional(),
    repeat: obj.optional(),
    modifiers: z.array(z.object({ type: z.string().min(1) }).passthrough()).max(12).optional(),
    morph: z.object({ d: z.string().min(1).optional(), shape: z.string().optional(), params: obj.optional(), mode: z.enum(['auto', 'resample', 'direct']).optional() }).strict().optional(),
    motionPath: z.object({ d: z.string().min(1), orient: z.boolean().optional(), offsetDeg: z.number().optional(), loop: z.boolean().optional() }).strict().optional(),
    animate: obj.optional(),
    fps: z.number().min(1).max(60).optional(),
    shape: z.string().optional(),
    preset: z.string().optional(),
    particles: obj.optional(),
    params: obj.optional(),
    kind: z.string().optional(),
    chart: obj.optional(),
    data: obj.optional(),
    loader: z.string().optional(),
    burst: obj.optional(),
    format: obj.optional(),
    style: z.string().optional(),
    seed: z.number().optional()
  })
) as z.ZodType<LayerShape>

// ── 文档 ─────────────────────────────────────────────────────────────

/** 自定义动效只落在「自定义」这一类里，不混进内置分类。 */
export const MOTION_DOC_CATEGORY = 'custom'

export const motionDocSchema = z.object({
  schema: z.literal(MOTION_DOC_SCHEMA),
  id: z.string().min(1),
  name: z.string().min(1),
  /** 做成动效还是贴纸 —— 决定它出现在哪个面板的「自定义」分类下。 */
  kind: z.enum(['motion', 'sticker']).default('motion'),
  durationFrames: z.number().int().positive().max(3600).default(150),
  /** 一句话说明它是什么、什么时候用。AI 生成时一并写，面板上当 tooltip。 */
  note: z.string().optional(),
  params: z.array(paramSchema).default([]),
  layers: z.array(layerSchema).default([]),
  /** 整份文档的随机种子（{rand} / 抖动 / 粒子 / 手绘笔触都从它派生；换一个数就换一套随机） */
  seed: z.number().optional(),
  /**
   * 版式区域：按竖屏排好的卡片 / 气泡 / 清单放进横屏时不被横向拉长。
   *
   * x / w 相对画面宽、y / h 相对画面高，于是 16:9 下一张竖屏排好的卡片会被横向拉长 3 倍多。
   * 写了 layout 之后，画面宽高比大于 maxAspect 时，整份文档改在一块「高 = 画面高、宽 = 高 × maxAspect」
   * 的区域里排版（x / w / 短边都换成这块区域的）；竖屏（宽高比 ≤ maxAspect）与不写完全一样。
   *
   * anchor 决定区域的水平位置：区域左边 = anchor × (画面宽 − 区域宽)，
   * 也就是「x = anchor 这条竖线在任何画幅下都落在画面的同一比例处」。
   * 0 贴左、0.5 居中（默认）、1 贴右；写参数名（贴纸写 "x"）就取该参数当前值 ——
   * 贴纸的位置参数因此仍是整幅画面的绝对位置，只是自身形状不再被拉长。
   */
  layout: z
    .object({
      maxAspect: z.number().min(0.3).max(4),
      anchor: z.union([z.number().min(0).max(1), z.string().min(1)]).optional()
    })
    .strict()
    .optional(),
  /**
   * 声音：元件在哪一刻响什么音效（见 motionSound.ts）。放到时间线上时，桌面端用自研音效引擎
   * 把它们按这条片段的长度混成一段 wav 挂在片段上，预览和导出都会响，移动 / 复制 / 删除跟着片段走。
   */
  sounds: z
    .array(
      z
        .object({
          at: z.number().min(-60).max(120),
          sfx: z.string().trim().min(1).max(80),
          gain: z.number().min(-40).max(12).optional(),
          pan: z.number().min(-1).max(1).optional(),
          pitch: z.number().min(-24).max(24).optional(),
          align: z.enum(['start', 'peak']).optional()
        })
        .strict()
    )
    .max(MOTION_SOUND_MAX_CUES)
    .optional()
})

export type MotionDoc = z.infer<typeof motionDocSchema>

/** 文档声明的音效点（没有 / 空数组 → undefined，下游用「有没有 sounds」判断要不要配声音） */
export function motionDocSounds(doc: Pick<MotionDoc, 'sounds'>): MotionSoundCue[] | undefined {
  return doc.sounds && doc.sounds.length ? doc.sounds.map((cue) => ({ ...cue })) : undefined
}

/**
 * 求 layout 版式区域在画面里的水平位置与宽度（像素）。没写 layout 或画面不比 maxAspect 宽时就是整幅画面。
 * 高度永远是整幅画面高，所以只返回 x / w。
 */
export function motionDocLayoutBox(
  doc: Pick<MotionDoc, 'layout'>,
  w: number,
  h: number,
  values?: MotionValues
): { x: number; w: number } {
  const layout = doc.layout
  if (!layout || !(w > 0) || !(h > 0)) return { x: 0, w }
  const boxW = h * layout.maxAspect
  if (!(boxW < w)) return { x: 0, w }
  let anchor = 0.5
  if (typeof layout.anchor === 'number') anchor = layout.anchor
  else if (typeof layout.anchor === 'string') {
    const value = Number(values?.[layout.anchor])
    if (Number.isFinite(value)) anchor = value
  }
  anchor = anchor < 0 ? 0 : anchor > 1 ? 1 : anchor
  return { x: anchor * (w - boxW), w: boxW }
}

/**
 * 参数与图层的 schema 单独导出：效果定义文档（effectDoc.ts）的分屏装饰层、
 * 排版 / 文字的图层都复用这一套，保证同一种图层在哪里写都是同一套规则。
 */
export const motionDocParamSchema = paramSchema
export const motionDocLayerSchema = layerSchema
export type MotionDocLayer = LayerShape

/** 校验结果。失败时给**可以直接展示给人看**的中文原因，而不是 zod 的原始报文。 */
export type MotionDocParsed =
  | { ok: true; doc: MotionDoc; fixes?: string[] }
  | { ok: false; message: string; issues: string[] }

/**
 * 校验一份 MotionDoc。
 *
 * 这是 AI 产出与渲染之间唯一的门：**校验不过就不注册**，
 * 绝不让半成品进到逐帧绘制里（那会变成每帧抛异常、画面整块消失）。
 */
/** 按 zod 的 issue path 从原始输入里取回那个值，用来给出定向诊断。 */
function valueAt(root: unknown, path: ReadonlyArray<string | number | symbol>): unknown {
  let cur: unknown = root
  for (const key of path) {
    if (cur === null || typeof cur !== 'object') return undefined
    cur = (cur as Record<string | number, unknown>)[key as string | number]
  }
  return cur
}

/**
 * 把「属性值不合法」翻译成能照着改的一句话。
 *
 * 属性值是个四选一的 union（常量 / {keys} / {param} / 布尔），zod 对 union 失败
 * 只会吐一句 `Invalid input` —— 而这份报文是**模型自我纠错的唯一依据**，
 * 说不清原因就等于让它瞎猜。自检台里随手写了一个 `ease:'outBack'`
 * （GSAP 那套命名，写动画的人的肌肉记忆），拿到的就是一句 `Invalid input`。
 *
 * 返回 null 表示「没什么可补充的」，这时保留 zod 自己的报文 ——
 * 像 `Expected number, received string` 这种已经足够精确了。
 */
function explainValue(value: unknown): string | null {
  // 全部写法的逐条诊断在 motionDocValues.ts（与值的定义放在一起，新增写法时不会漏改）
  return explainValueKind(value)
}

/** 图层类型的常见别名（模型会写 circle / rectangle / label 这种直觉名字） */
const LAYER_TYPE_ALIASES: Record<string, (typeof MOTION_DOC_LAYER_TYPES)[number]> = {
  circle: 'ellipse',
  oval: 'ellipse',
  rectangle: 'rect',
  square: 'rect',
  box: 'rect',
  label: 'text',
  title: 'text',
  svg: 'path',
  ring: 'arc',
  img: 'image',
  photo: 'image',
  picture: 'image'
}

/**
 * 校验前的自动修正：只修**能无歧义确定意图**的写法，并逐条记下来告诉模型。
 *
 * 修的是「别家命名」—— GSAP/CSS 的 ease 名、circle/rectangle 这类图层名。
 * 这些以前全部校验失败，模型要来回改好几轮才撞对名字，而意图其实一眼就能看出来。
 * 拿不准的（拼写错误、不存在的属性）一律不动，交给校验报错。
 */
export function normalizeMotionDocInput(input: unknown): { value: unknown; fixes: string[] } {
  const fixes: string[] = []
  if (!input || typeof input !== 'object') return { value: input, fixes }
  const clone = JSON.parse(JSON.stringify(input)) as Record<string, unknown>
  const fixEase = (holder: Record<string, unknown>, where: string): void => {
    if (holder.ease === undefined) return
    // 缓动语法本来就认得的写法（名字 / 数组 / 对象）不动 —— 精确曲线胜过旧别名表的近似
    if (easeCheck(holder.ease) === null) return
    const next = normalizeEase(holder.ease)
    if (next) {
      fixes.push(`${where}.ease「${String(holder.ease)}」→「${next}」`)
      holder.ease = next
    }
  }
  const walkValue = (value: unknown, where: string): void => {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return
    const keys = (value as Record<string, unknown>).keys
    if (Array.isArray(keys)) {
      keys.forEach((key, index) => {
        if (key && typeof key === 'object') fixEase(key as Record<string, unknown>, `${where}.keys[${index}]`)
      })
    }
  }
  const walkLayers = (layers: unknown, path: string): void => {
    if (!Array.isArray(layers)) return
    layers.forEach((raw, index) => {
      if (!raw || typeof raw !== 'object') return
      const layer = raw as Record<string, unknown>
      const here = `${path}[${index}]`
      if (typeof layer.type === 'string' && !(MOTION_DOC_LAYER_TYPES as readonly string[]).includes(layer.type)) {
        const alias = LAYER_TYPE_ALIASES[layer.type.toLowerCase()]
        if (alias) {
          fixes.push(`${here}.type「${layer.type}」→「${alias}」`)
          layer.type = alias
        }
      }
      const props = layer.props
      if (props && typeof props === 'object') {
        for (const [key, value] of Object.entries(props as Record<string, unknown>)) walkValue(value, `${here}.props.${key}`)
      }
      for (const slot of ['enter', 'exit'] as const) {
        const spec = layer[slot]
        if (typeof spec === 'string') {
          // 简写：enter: "fadeUp" → { preset: "fadeUp" }
          layer[slot] = { preset: spec }
          fixes.push(`${here}.${slot}「${spec}」→ { preset: "${spec}" }`)
        } else if (spec && typeof spec === 'object') {
          fixEase(spec as Record<string, unknown>, `${here}.${slot}`)
        }
      }
      walkLayers(layer.children, `${here}.children`)
    })
  }
  walkLayers(clone.layers, 'layers')
  return { value: clone, fixes }
}

export function parseMotionDoc(input: unknown): MotionDocParsed {
  const normalized = normalizeMotionDocInput(input)
  input = normalized.value
  const result = motionDocSchema.safeParse(input)
  if (!result.success) {
    const issues = result.error.issues.map((item) => {
      const where = item.path.join('.') || '(根)'
      /**
       * 只在 zod 给的是泛化报文时才接手。判断条件放宽到「不含具体类型名」，
       * 因为 union 失败在不同 zod 版本里叫法不一样（Invalid input / Invalid union / …），
       * 写死一个字符串会在升级后静默失效。
       */
      const vague = !/Expected|expected|Required|Unrecognized|at least|greater|less/.test(item.message)
      const hint = vague && item.path.length ? explainValue(valueAt(input, item.path)) : null
      return `${where}：${hint ?? item.message}`
    })
    return { ok: false, message: `动效文档不合法（${issues.length} 处）`, issues }
  }
  const doc = result.data
  const extra: string[] = []
  // 参数 key 重复会让后声明的顶掉前面那个，面板上出现无效控件
  const seen = new Set<string>()
  for (const p of doc.params) {
    if (seen.has(p.key)) extra.push(`params：参数 key「${p.key}」重复`)
    seen.add(p.key)
    if (p.type === 'range') {
      const min = p.min ?? 0
      const max = p.max ?? 1
      if (min > max) extra.push(`params.${p.key}：min(${min}) 大于 max(${max})`)
      if (typeof p.default === 'number' && (p.default < min || p.default > max)) {
        extra.push(`params.${p.key}：默认值 ${p.default} 落在 ${min}..${max} 之外（滑杆会停在边界，显示值和生效值不一致）`)
      }
    }
    if (p.type === 'select') {
      const values = (p.options ?? []).map((o) => o.value)
      if (!values.length) extra.push(`params.${p.key}：select 没有任何选项`)
      else if (!values.includes(String(p.default))) {
        extra.push(`params.${p.key}：默认值「${p.default}」不在选项里（下拉框打开时无选中项）`)
      }
    }
  }
  // 绑定到不存在的参数 → 那个属性会静默取 0，画面「莫名不对」且无处可查
  const declared = new Set(doc.params.map((p) => p.key))
  const walk = (layers: LayerShape[], path: string): void => {
    layers.forEach((layer, index) => {
      const here = `${path}[${index}]${layer.id ? `#${layer.id}` : ''}`
      for (const [key, value] of Object.entries(layer.props ?? {})) {
        if (
          value &&
          typeof value === 'object' &&
          'param' in value &&
          !declared.has(value.param) &&
          // 图片位参数 img / img2…img6 会由 motionDocParams 自动补声明
          !(layer.type === 'image' && /^img[2-6]?$/.test(value.param))
        ) {
          extra.push(`${here}.${key}：绑定了未声明的参数「${value.param}」`)
        }
      }
      // 新字段（新图层类型、效果、姿态预设、重复器…）的名字 / 参数检查
      extra.push(...mgLayerIssues(layer, here, HELPERS))
      if (layer.matte?.layer) walk([layer.matte.layer], `${here}.matte.layer`)
      if (layer.children) walk(layer.children, `${here}.children`)
    })
  }
  walk(doc.layers, 'layers')
  if (extra.length) return { ok: false, message: `动效文档有 ${extra.length} 处问题`, issues: extra }
  return { ok: true, doc, ...(normalized.fixes.length ? { fixes: normalized.fixes } : {}) }
}

/**
 * 设计规范检查（不拦截，只提醒）。
 *
 * 校验管的是「能不能画」，这里管的是「画得专不专业」—— 把口播包装的行业惯例写成可执行的规则：
 * 有入场有出场、元件别贴边出安全区、字别小到看不清、过冲曲线别用在透明度上……
 * 结果交回给模型当修改依据；每条都说明为什么，让它能判断是不是有意为之。
 */
export function lintMotionDoc(doc: MotionDoc): string[] {
  const notes: string[] = []
  let animated = false
  let hasExit = false
  let hasEnter = false
  const numV = (v: unknown): number => (typeof v === 'number' ? v : Number.NaN)
  const endsHidden = (value: MotionDocValue | undefined): boolean => {
    const sorted = sortedKeys(value)
    const last = sorted?.[sorted.length - 1]
    return Boolean(last && last.t >= 0.85 && numV(last.v) <= 0.05)
  }
  let effectsTotal = 0
  const walk = (layers: LayerShape[], path: string, depth: number): void => {
    layers.forEach((layer, index) => {
      const here = `${path}[${index}]${layer.id ? `#${layer.id}` : ''}`
      const props = layer.props ?? {}
      if (layer.enter) hasEnter = true
      if (layer.exit) hasExit = true
      // 新图层类型自带时间（粒子、背景、加载、计数、标注、图表…）也算动画
      const selfTimed = ['particles', 'background', 'loader', 'counter', 'annotation', 'chart', 'data', 'burst', 'handText'].includes(layer.type)
      if (layer.enter || layer.exit || layer.loop || layer.animate || selfTimed || Object.values(props).some(isAnimatedValue)) animated = true
      if (layer.animate || selfTimed) hasEnter = true
      if (endsHidden(props.opacity) || endsHidden(props.scale)) hasExit = true
      const op = sortedKeys(props.opacity)
      if (op?.[0] && op[0].t <= 0.05 && numV(op[0].v) <= 0.05) hasEnter = true
      // 从很小缩放到原大、或描边从 0 画出，也算入场
      for (const key of ['scale', 'draw', 'w', 'sweep', 'reveal', 'trimEnd', 'pathT'] as const) {
        const sorted = sortedKeys(props[key])
        const first = sorted?.[0]
        const last = sorted?.[sorted.length - 1]
        if (first && last && first.t <= 0.1 && Math.abs(numV(first.v)) < Math.abs(numV(last.v)) * 0.5) hasEnter = true
      }
      for (const key of ['opacity', 'draw', 'reveal', 'trimStart', 'trimEnd'] as const) {
        const sorted = sortedKeys(props[key])
        if (sorted?.some((item) => item.ease !== undefined && isOvershootEase(item.ease))) {
          notes.push(`${here}.${key} 用了会过冲 / 往返的曲线（back / elastic / spring / wiggle …），${key} 有上界，会冲出 0..1。改用 cubic.out`)
        }
      }
      effectsTotal += layer.effects?.length ?? 0
      if ((layer.effects?.length ?? 0) > 3) notes.push(`${here} 挂了 ${layer.effects?.length} 个效果；每个效果都要多画一遍，一层 1–3 个就够`)
      if (layer.effects?.some((e) => e.type === 'motionBlur' || e.type === 'echo') && !Object.values(props).some(isAnimatedValue) && !layer.enter && !layer.exit) {
        notes.push(`${here} 用了 motionBlur / echo 但本身不动，白白多渲染 N 遍；只给快速运动的图层加`)
      }
      if (layer.type === 'background' && depth === 0 && index > 0) notes.push(`${here} 背景图层不在最底下，会把前面的图层盖住；background 放在 layers 的第一个`)
      if (layer.type === 'background' && (layer.enter || endsHidden(props.opacity))) notes.push(`${here} 背景应从第 0 帧就在，不要给背景做入场 / 出场`)
      if (depth === 0) {
        for (const axis of ['x', 'y'] as const) {
          const value = props[axis]
          if (typeof value === 'number' && (value < 0.06 || value > 0.94) && !layer.enter && !layer.exit) {
            notes.push(`${here}.${axis}=${value} 贴着画面边缘（安全区是 0.06..0.94），平台 UI 会盖住它`)
          }
        }
      }
      if (layer.type === 'text') {
        const size = props.size
        if (typeof size === 'number') {
          // 要读的字按最终像素量：辅助字 ≥ 短边 3%（1080 上约 32px），正文 0.035 起（阈值参考 video-shotcraft 审美准则 Q11，Apache-2.0）
          if (size < 0.03) notes.push(`${here} 字号 ${size} 太小（1080 宽画面上不到 32px）：要读的辅助字至少 0.03，正文 0.035 起，标题 0.06 起；只当纹理不指望人读的字要明显压暗或虚化`)
          if (size > 0.22) notes.push(`${here} 字号 ${size} 过大，一屏装不下几个字，标题一般 0.06–0.12`)
        }
        const hasEdge = typeof props.stroke === 'string' && props.stroke && typeof props.strokeWidth === 'number' && props.strokeWidth > 0
        const hasShadow = props.shadowBlur !== undefined || props.glow !== undefined
        if (depth === 0 && !hasEdge && !hasShadow) {
          notes.push(`${here} 文字直接压在视频上却没有描边/阴影/底板，浅色画面上会看不清。加 shadowBlur 或放进带底板的 group`)
        }
      }
      if (layer.children?.length) walk(layer.children, `${here}.children`, depth + 1)
    })
  }
  walk(doc.layers, 'layers', 0)
  if (effectsTotal > 8) notes.push(`整份文档一共挂了 ${effectsTotal} 个效果，逐帧渲染会明显变慢；只给主体 / 高潮时刻加效果`)
  if (!animated) notes.push('整份文档没有任何动画（没有关键帧/wave/入场出场预设），拖到时间线上是一张静态图。至少给主体一个 enter 预设')
  if (animated && !hasEnter) notes.push('没有入场动画：元件第一帧就整块出现，显得生硬。给主体加 enter（例如 pop / fadeUp / wipeRight）')
  if (animated && !hasExit) notes.push('没有出场动画：元件在最后一帧硬切消失。给主体加 exit（例如 fade / fadeUp），或 opacity 在 0.85–1 降到 0')
  if (doc.durationFrames < 45) notes.push(`时长 ${doc.durationFrames} 帧太短（30fps 下不到 1.5 秒），入场动画还没播完就结束了`)
  return notes
}

// ── 求值 ─────────────────────────────────────────────────────────────

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v
}

/**
 * 缓动：统一交给 mg/ease.ts 的缓动语法（旧的 19 个名字逐位一致，已验证）。
 * 关键帧曲线由 mg/track.ts 求值（左关键帧的 ease 控制到下一帧这段、首尾外取端点值，与旧实现一致）。
 */
function ease(kind: unknown, t: number): number {
  return easeFn(kind ?? 'ease')(clamp01(t))
}

/**
 * 当前图层的求值上下文。paintLayer 进入每一层时设置、退出时还原（栈式，纯函数：每帧从根重新建立）。
 * 旧的 num / str / bool 签名保持不变，内部都转到 motionDocValues 的求值。
 */
let EC: EvalCtx = { progress: 0, values: {}, clipSec: 5, seed: 0, index: 0, key: '' }

function setEC(next: EvalCtx): EvalCtx {
  const prev = EC
  EC = next
  return prev
}

/** 调用方给的时间 / 参数与当前上下文一致时直接用（旧代码全部如此），否则临时拼一个 */
function ecAt(progress: number, values: MotionValues): EvalCtx {
  return progress === EC.progress && values === EC.values ? EC : { ...EC, progress, values }
}

/** 求一个属性的数值（关键帧 / 摆动 / 参数绑定…，见 motionDocValues.evalNum） */
function num(value: MotionDocValue | undefined, fallback: number, progress: number, values: MotionValues): number {
  return evalNum(value, fallback, ecAt(progress, values))
}

/** 求一个属性的字符串（颜色 / 文案；颜色关键帧在这里插值） */
function str(value: MotionDocValue | undefined, fallback: string, values: MotionValues): string {
  return evalStr(value, fallback, ecAt(EC.progress, values))
}

function bool(value: MotionDocValue | undefined, fallback: boolean, progress: number, values: MotionValues): boolean {
  return evalBool(value, fallback, ecAt(progress, values))
}

// ── 绘制 ─────────────────────────────────────────────────────────────

type Ctx = {
  ctx: CanvasRenderingContext2D
  w: number
  h: number
  /**
   * 短边像素数，即 `min(w, h)`。描边宽度、圆角、字号、`size` 全部乘它。
   *
   * ⚠️ 这里**刻意不用** `uScale()`。那个函数返回的是「相对参考分辨率（1024×576）
   * 的缩放系数」，1920×1080 上等于 1.875 —— 拿它当短边用的话，
   * 按文档写的 `strokeWidth: 0.02` 会算出 0.0375 像素，描边直接看不见。
   * 而文字那一路当时用的是 `Math.min(w,h)`，于是同一份文档里两套单位并存，
   * 文档却把它们都说成「相对短边的比例」。统一成真正的短边。
   */
  short: number
  progress: number
  values: MotionValues
  /** 片段秒数（引擎注入的 __clipSec；缩略图没有时按 durationFrames/30） */
  clipSec: number
  /** 文档种子 */
  seed: number
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  const radius = Math.max(0, Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2))
  ctx.beginPath()
  ctx.moveTo(x + radius, y)
  ctx.arcTo(x + w, y, x + w, y + h, radius)
  ctx.arcTo(x + w, y + h, x, y + h, radius)
  ctx.arcTo(x, y + h, x, y, radius)
  ctx.arcTo(x, y, x + w, y, radius)
  ctx.closePath()
}

/**
 * 填充色：普通颜色，或者 `fill` → `fill2` 的渐变。
 *
 * 渐变是 MG 质感的第一来源 —— 纯色块压在视频上就是「贴上去的」。
 * `gradientAngle`（度，默认 90 = 从上到下）决定方向；`gradient: 'radial'` 改成由中心向外。
 * 渐变范围按图层框算，所以同一份文档在任何尺寸下观感一致。
 */
function fillStyleOf(
  env: Ctx,
  props: Record<string, MotionDocValue>,
  key: 'fill' | 'stroke',
  box: { w: number; h: number } | undefined
): string | CanvasGradient {
  const { ctx, progress, values } = env
  const base = str(props[key], '', values)
  if (!base) return ''
  const second = str(props[`${key}2`], '', values)
  if (!second || !box) return base
  if (str(props.gradient, 'linear', values) === 'radial') {
    const r = Math.max(1, Math.hypot(box.w, box.h) / 2)
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r)
    g.addColorStop(0, base)
    g.addColorStop(1, second)
    return g
  }
  const angle = (num(props.gradientAngle, 90, progress, values) * Math.PI) / 180
  const dx = (Math.cos(angle) * box.w) / 2
  const dy = (Math.sin(angle) * box.h) / 2
  const g = ctx.createLinearGradient(-dx, -dy, dx, dy)
  g.addColorStop(0, base)
  g.addColorStop(1, second)
  return g
}

/**
 * 描边 + 填充的公共收尾。fill/stroke 为空字符串表示不画那一层。
 *
 * `pathLength` 是当前路径的总长（像素）。给了它就支持 `draw` 属性 ——
 * 描边只画出前 `draw` 比例的长度，用来做「线条逐渐画出来」的动画。
 * 勾、箭头、签名、圆形进度圈都靠它，这类东西淡入和描出完全是两种观感。
 *
 * `path` 给了就画这个 Path2D（`path` 图层），否则画 ctx 上的当前路径。
 */
function paintShapeCommon(
  env: Ctx,
  props: Record<string, MotionDocValue>,
  pathLength?: number,
  box?: { w: number; h: number },
  path?: Path2D,
  drawScale = 1
): void {
  const { ctx, short, progress, values } = env
  const fill = fillStyleOf(env, props, 'fill', box)
  const stroke = fillStyleOf(env, props, 'stroke', box)
  // 描边宽度是「相对短边的比例」，乘短边像素数才是实际宽度 —— 这里写不出裸像素
  const strokeWidth = num(props.strokeWidth, 0, progress, values) * short
  if (fill) {
    ctx.fillStyle = fill
    if (path) ctx.fill(path)
    else ctx.fill()
    // 阴影/发光只给第一层（填充）：描边再投一次影会出现一圈脏边
    ctx.shadowColor = 'rgba(0,0,0,0)'
  }
  if (stroke && strokeWidth > 0) {
    ctx.strokeStyle = stroke
    ctx.lineWidth = strokeWidth
    ctx.lineJoin = 'round'
    ctx.lineCap = str(props.lineCap, 'round', values) as CanvasLineCap
    const drawRatio = clamp01(num(props.draw, 1, progress, values) * drawScale)
    const dash = num(props.dash, 0, progress, values) * short
    if (pathLength && pathLength > 0 && drawRatio < 1) {
      if (drawRatio <= 0) {
        // 一点都没画出来时直接跳过：dash 长度 0 在部分实现上会画出一个点
        ctx.setLineDash([])
        return
      }
      /**
       * 用一段「实线长度 = 总长 × 进度、空白 = 总长」的虚线来截断描边。
       *
       * 这是 Canvas2D 里做描出动画的标准手法（SVG 那边是 stroke-dashoffset）。
       * 空白给满总长是必要的：给小了会在路径尾部又冒出第二段实线。
       */
      ctx.setLineDash([pathLength * drawRatio, pathLength])
    } else if (dash > 0) {
      // 虚线：dash 是实线段长、dashGap 是间隔（都相对短边）；dashOffset 做「蚂蚁线」流动
      ctx.setLineDash([dash, num(props.dashGap, 0, progress, values) * short || dash])
      ctx.lineDashOffset = -num(props.dashOffset, 0, progress, values) * short
    } else {
      ctx.setLineDash([])
    }
    if (path) ctx.stroke(path)
    else ctx.stroke()
    // dash 是 ctx 上的状态，画完必须清掉 —— 不清会漏给同一层里后面的兄弟图层
    ctx.setLineDash([])
  }
}

/** 折线（或闭合多边形）的周长，单位像素。`draw` 要用它换算 dash 长度。 */
function polyLength(pts: Array<{ x: number; y: number }>, close: boolean): number {
  let total = 0
  for (let i = 1; i < pts.length; i += 1) {
    total += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y)
  }
  if (close && pts.length > 2) {
    const first = pts[0]
    const last = pts[pts.length - 1]
    total += Math.hypot(first.x - last.x, first.y - last.y)
  }
  return total
}

/** 椭圆周长的 Ramanujan 近似（误差在千分之一以内，做 dash 足够）。 */
function ellipseLength(rx: number, ry: number): number {
  const a = Math.abs(rx)
  const b = Math.abs(ry)
  if (a === 0 && b === 0) return 0
  const h = (a - b) ** 2 / (a + b) ** 2
  return Math.PI * (a + b) * (1 + (3 * h) / (10 + Math.sqrt(4 - 3 * h)))
}

/** 入场/出场预设求出来的修饰量，叠加到图层自己的属性上 */
type AnimMods = {
  opacity: number
  dx: number
  dy: number
  scale: number
  scaleX: number
  rotate: number
  blur: number
  /** 可见部分比例（wipe 用），1 = 全部可见 */
  wipe: number
  wipeDir: 'right' | 'left' | 'up' | 'down' | null
  /** 文字显示比例（typewriter） */
  reveal: number
  /** 描边比例（draw） */
  draw: number
}

const DIRECTION: Partial<Record<MotionDocAnimPreset, [number, number]>> = {
  fadeUp: [0, 1],
  fadeDown: [0, -1],
  fadeLeft: [1, 0],
  fadeRight: [-1, 0],
  slideUp: [0, 1],
  slideDown: [0, -1],
  slideLeft: [1, 0],
  slideRight: [-1, 0],
  drop: [0, -1]
}

/**
 * 求一层的入场/出场修饰量。
 *
 * s = 「离开常态的程度」：入场时从 1 走到 0，出场时从 0 走到 1。
 * 方向类预设在出场时**沿同一方向继续走**（fadeUp 入场从下往上浮进来，出场继续往上飘走），
 * 这是 MG 里最自然的一对动作。
 */
function animMods(env: Ctx, layer: LayerShape, delay: number): AnimMods {
  const mods: AnimMods = {
    opacity: 1,
    dx: 0,
    dy: 0,
    scale: 1,
    scaleX: 1,
    rotate: 0,
    blur: 0,
    wipe: 1,
    wipeDir: null,
    reveal: 1,
    draw: 1
  }
  const apply = (spec: AnimSpec | undefined, entering: boolean): void => {
    if (!spec) return
    /**
     * 秒写法（sec / delay / lead）在这里换算成进度。
     *
     * 新渲染器（motionDocPaint 的 animLayer / strip）交过来之前已经换算好了，但**只用了经典预设和普通属性**
     * 的图层直接走这条旧实现，以前 sec / delay / lead 在这里被整个忽略：写了 delay 的几条要点同时冒出来、
     * 写了 sec 的入场按默认 20% 片段时长走 —— 和 MOTION_DOC_GUIDE 里「按秒走」的承诺对不上。
     */
    const clip = Math.max(1e-6, env.clipSec)
    const dur = spec.sec !== undefined ? clamp01(spec.sec / clip) : (spec.dur ?? (entering ? 0.2 : 0.16))
    const baseAt = entering
      ? spec.delay !== undefined
        ? clamp01(spec.delay / clip)
        : (spec.at ?? 0)
      : spec.lead !== undefined
        ? clamp01(1 - spec.lead / clip - dur)
        : (spec.at ?? 1 - dur)
    const at = Math.min(1, baseAt + (entering ? delay : 0))
    const defaultEase: MotionDocEase = entering
      ? spec.preset === 'pop'
        ? 'easeOutBack'
        : spec.preset === 'drop'
          ? 'easeOutBounce'
          : 'easeOutCubic'
      : 'easeInCubic'
    const raw = dur > 0 ? (env.progress - at) / dur : 1
    const k = raw <= 0 ? 0 : raw >= 1 ? 1 : ease(spec.ease ?? defaultEase, raw)
    // 过冲曲线的 k 会超过 1：位移/缩放可以用这部分弹一下，透明度必须夹住
    const s = entering ? 1 - k : k
    const sClamped = clamp01(s)
    const sign = entering ? 1 : -1
    // 只处理 22 个经典预设；姿态库的新预设与 xyz 组合写法由 motionDocPaint 处理
    const preset = spec.preset ?? ''
    if (!LEGACY_PRESETS.has(preset)) return
    const dir = DIRECTION[preset as MotionDocAnimPreset]
    if (dir) {
      const isSlide = preset.startsWith('slide') || preset === 'drop'
      const dist = (spec.dist ?? (isSlide ? (preset === 'drop' ? 0.35 : 0.3) : 0.07)) * env.short
      mods.dx += dir[0] * s * dist * sign
      mods.dy += dir[1] * s * dist * sign
      mods.opacity *= isSlide ? clamp01(1 - sClamped * 1.4) : 1 - sClamped
      return
    }
    if (preset === 'fade') mods.opacity *= 1 - sClamped
    else if (preset === 'pop') {
      mods.scale *= entering ? 0.35 + 0.65 * (1 - s) : 1 - 0.35 * sClamped
      mods.opacity *= clamp01(1 - sClamped * (entering ? 2.2 : 1))
    } else if (preset === 'zoomIn') {
      mods.scale *= 1 - 0.4 * s
      mods.opacity *= 1 - sClamped
    } else if (preset === 'zoomOut') {
      mods.scale *= 1 + 0.6 * s
      mods.opacity *= 1 - sClamped
    } else if (preset === 'blurIn') {
      mods.blur += sClamped * 0.035 * env.short
      mods.opacity *= 1 - sClamped
      mods.scale *= 1 + 0.06 * sClamped
    } else if (preset === 'spin') {
      mods.rotate += s * 180 * sign
      mods.scale *= 1 - 0.5 * sClamped
      mods.opacity *= 1 - sClamped
    } else if (preset === 'flipX') {
      mods.scaleX *= Math.max(0.02, 1 - sClamped)
    } else if (preset.startsWith('wipe')) {
      mods.wipe = Math.min(mods.wipe, 1 - sClamped)
      mods.wipeDir = preset === 'wipeLeft' ? 'left' : preset === 'wipeUp' ? 'up' : preset === 'wipeDown' ? 'down' : 'right'
    } else if (preset === 'typewriter') {
      mods.reveal = Math.min(mods.reveal, 1 - sClamped)
    } else if (preset === 'draw') {
      mods.draw = Math.min(mods.draw, 1 - sClamped)
    }
  }
  apply(layer.enter, true)
  apply(layer.exit, false)
  return mods
}

const BLEND: Record<string, GlobalCompositeOperation> = {
  normal: 'source-over',
  add: 'lighter',
  lighter: 'lighter',
  screen: 'screen',
  multiply: 'multiply',
  overlay: 'overlay',
  softLight: 'soft-light',
  'soft-light': 'soft-light',
  colorDodge: 'color-dodge'
}

/**
 * 画一层：用到新能力（needsMg）的交给 motionDocPaint；其余走下面的旧实现（旧文档逐像素不变）。
 * index / key = 在父级里的序号与稳定路径键（{rand} / 抖动 / 粒子等每层互不相同的随机由它派生）。
 */
function paintLayer(env: Ctx, layer: LayerShape, nested = false, delay = 0, index = 0, key = ''): void {
  const k = key || layer.id || `L${index}`
  if (needsMg(layer, HELPERS)) {
    paintLayerMg(env, layer, nested, delay, index, k, HELPERS)
    return
  }
  const prev = setEC({ progress: env.progress, values: env.values, clipSec: env.clipSec, seed: env.seed, index, key: k })
  try {
    paintLayerLegacy(env, layer, nested, delay, k)
  } finally {
    setEC(prev)
  }
}

function paintLayerLegacy(env: Ctx, layer: LayerShape, nested: boolean, delay: number, key: string): void {
  const { ctx, w, h, short, progress, values } = env
  const props = layer.props ?? {}
  if (!bool(props.visible, true, progress, values)) return
  const mods = animMods(env, layer, delay)
  // 属性面板里这个元件的调整（见 motionDocElements.ts）：叠在入场 / 出场动画之上（animMods 每次返回新对象，可以就地改）
  const el = elementModsOf(layer, values, w, h)
  if (el) {
    mods.dx += el.dx
    mods.dy += el.dy
    mods.scale *= el.scale
    mods.rotate += el.rotate
    mods.opacity *= el.opacity
  }
  const opacity = clamp01(num(props.opacity, 1, progress, values) * mods.opacity)
  if (opacity <= 0.001) return

  ctx.save()
  ctx.globalAlpha *= opacity
  const blend = str(props.blend, '', values)
  if (blend && BLEND[blend]) ctx.globalCompositeOperation = BLEND[blend] as GlobalCompositeOperation

  /**
   * 变换的锚点是图层自己的中心，不是画面左上角 —— 否则「旋转」「缩放」
   * 会把元件甩到画面外，这是手写动效最常踩的坑。
   *
   * ## x / y 的默认值取决于层级，**这是当初漏掉的一处**
   *
   * 顶层图层：默认 0.5，语义是「画面正中」。
   * 子图层：默认 **0**，语义是「叠在父图层中心」——
   * 因为画到 children 时 `ctx` 已经被父图层 translate 到它自己的中心了，
   * 子层的 x/y 是在那个坐标系里的偏移。
   */
  const defaultPos = nested ? 0 : 0.5
  const cx = num(props.x, defaultPos, progress, values) * w + mods.dx
  const cy = num(props.y, defaultPos, progress, values) * h + mods.dy
  const rotate = num(props.rotate, 0, progress, values) + mods.rotate
  const scale = num(props.scale, 1, progress, values) * mods.scale
  const scaleX = num(props.scaleX, 1, progress, values) * mods.scaleX
  const scaleY = num(props.scaleY, 1, progress, values)
  const skewX = num(props.skewX, 0, progress, values)
  ctx.translate(cx, cy)
  if (rotate) ctx.rotate((rotate * Math.PI) / 180)
  if (scale !== 1) ctx.scale(scale, scale)
  if (scaleX !== 1 || scaleY !== 1) ctx.scale(scaleX, scaleY)
  if (skewX) ctx.transform(1, 0, Math.tan((skewX * Math.PI) / 180), 1, 0, 0)

  // 模糊（属性 + blurIn 预设），单位相对短边
  const blurPx = num(props.blur, 0, progress, values) * short + mods.blur
  if (blurPx > 0.3) ctx.filter = `blur(${blurPx.toFixed(2)}px)`

  // 投影 / 发光。发光 = 零偏移的彩色大投影，glow 优先
  const glow = num(props.glow, 0, progress, values)
  if (glow > 0) {
    ctx.shadowColor = str(props.glowColor, '', values) || str(props.fill, '#ffffff', values)
    ctx.shadowBlur = glow * short
    ctx.shadowOffsetX = 0
    ctx.shadowOffsetY = 0
  } else if (props.shadowBlur !== undefined || props.shadowColor !== undefined) {
    ctx.shadowColor = str(props.shadowColor, 'rgba(0,0,0,0.45)', values)
    ctx.shadowBlur = num(props.shadowBlur, 0.02, progress, values) * short
    ctx.shadowOffsetX = num(props.shadowX, 0, progress, values) * short
    ctx.shadowOffsetY = num(props.shadowY, 0.008, progress, values) * short
  }

  /**
   * 尺寸：`size` 优先。
   *
   * `size` 是等比尺寸（宽高都取 `min(w,h)` 的比例），这样 `size: 0.3` 在任何画幅下
   * 都是正圆 / 正方形。`w`/`h` 各自相对画面宽高，`w === h` 在 16:9 上会横向拉长 1.78 倍 ——
   * 圆变椭圆、勾被拉斜，都是这么来的。
   */
  const sizeValue = props.size === undefined || layer.type === 'text' ? null : num(props.size, 0, progress, values)
  const bw = sizeValue !== null ? sizeValue * short : num(props.w, 0.2, progress, values) * w
  const bh = sizeValue !== null ? sizeValue * short : num(props.h, 0.1, progress, values) * h
  const box = { w: bw, h: bh }

  // 擦除入场/出场：把可见区域裁成框的一部分。group 没有自己的框，按整个画面算
  if (mods.wipeDir && mods.wipe < 1) {
    const clipW = layer.type === 'group' || layer.type === 'text' ? w * 2 : Math.abs(bw) + short * 0.2
    const clipH = layer.type === 'group' || layer.type === 'text' ? h * 2 : Math.abs(bh) + short * 0.2
    const f = clamp01(mods.wipe)
    ctx.beginPath()
    if (mods.wipeDir === 'right') ctx.rect(-clipW / 2, -clipH / 2, clipW * f, clipH)
    else if (mods.wipeDir === 'left') ctx.rect(clipW / 2 - clipW * f, -clipH / 2, clipW * f, clipH)
    else if (mods.wipeDir === 'down') ctx.rect(-clipW / 2, -clipH / 2, clipW, clipH * f)
    else ctx.rect(-clipW / 2, clipH / 2 - clipH * f, clipW, clipH * f)
    ctx.clip()
  }

  if (layer.type === 'rect') {
    roundRect(ctx, -bw / 2, -bh / 2, bw, bh, num(props.radius, 0, progress, values) * short)
    paintShapeCommon(env, props, (Math.abs(bw) + Math.abs(bh)) * 2, box, undefined, mods.draw)
  } else if (layer.type === 'ellipse') {
    ctx.beginPath()
    ctx.ellipse(0, 0, Math.abs(bw) / 2, Math.abs(bh) / 2, 0, 0, Math.PI * 2)
    paintShapeCommon(env, props, ellipseLength(bw / 2, bh / 2), box, undefined, mods.draw)
  } else if (layer.type === 'line') {
    ctx.beginPath()
    ctx.moveTo(-bw / 2, -bh / 2)
    ctx.lineTo(bw / 2, bh / 2)
    // 线只有描边，没有填充
    paintShapeCommon(env, { ...props, fill: '' }, Math.hypot(bw, bh), box, undefined, mods.draw)
  } else if (layer.type === 'polyline') {
    /**
     * 折线。顶点是相对图层框的 0..1 坐标，所以画勾、箭头、任意路径都是一层搞定。
     *
     * 加这个类型之前，「勾」只能用两个 `line` 各自 rotate 去拼 —— 角度和接缝
     * 几乎不可能对上，而且没法做描出动画。配合 `size` 用（框是正方形）形状才不会被拉变形。
     */
    const pts = (layer.points ?? []).map(([px, py]) => ({
      x: (px - 0.5) * bw,
      y: (py - 0.5) * bh
    }))
    if (pts.length >= 2) {
      const close = bool(props.close, false, progress, values)
      ctx.beginPath()
      ctx.moveTo(pts[0].x, pts[0].y)
      for (let i = 1; i < pts.length; i += 1) ctx.lineTo(pts[i].x, pts[i].y)
      if (close) ctx.closePath()
      // 不闭合时默认不填充：一条折线被填上色几乎总是写错了
      paintShapeCommon(
        env,
        close ? props : { ...props, fill: str(props.fill, '', values) },
        polyLength(pts, close),
        box,
        undefined,
        mods.draw
      )
    }
  } else if (layer.type === 'polygon' || layer.type === 'star') {
    const star = layer.type === 'star'
    const sides = Math.max(3, Math.round(num(props.sides ?? props.points, star ? 5 : 6, progress, values)))
    const r = Math.min(Math.abs(bw), Math.abs(bh)) / 2
    const inner = r * clamp01(num(props.inner, 0.45, progress, values))
    const count = star ? sides * 2 : sides
    const pts: Array<{ x: number; y: number }> = []
    ctx.beginPath()
    for (let i = 0; i < count; i += 1) {
      // -90° 起始角：让多边形/星星有一个顶点朝上，观感上更「正」
      const a = (i / count) * Math.PI * 2 - Math.PI / 2
      const rr = star && i % 2 === 1 ? inner : r
      const px = Math.cos(a) * rr
      const py = Math.sin(a) * rr
      pts.push({ x: px, y: py })
      if (i === 0) ctx.moveTo(px, py)
      else ctx.lineTo(px, py)
    }
    ctx.closePath()
    paintShapeCommon(env, props, polyLength(pts, true), box, undefined, mods.draw)
  } else if (layer.type === 'arc') {
    /**
     * 圆弧 / 扇形 / 进度环。`start`（度，默认 -90 即 12 点方向）、`sweep`（度，默认 360）。
     * 只给 stroke 是进度环（sweep 打关键帧就是转圈进度）；给 fill 是扇形（饼图一块）。
     */
    const r = Math.min(Math.abs(bw), Math.abs(bh)) / 2
    const start = (num(props.start, -90, progress, values) * Math.PI) / 180
    const sweep = (num(props.sweep, 360, progress, values) * Math.PI) / 180
    const pie = Boolean(str(props.fill, '', values))
    ctx.beginPath()
    if (pie) ctx.moveTo(0, 0)
    ctx.arc(0, 0, r, start, start + sweep, sweep < 0)
    if (pie) ctx.closePath()
    paintShapeCommon(env, props, Math.abs(sweep) * r, box, undefined, mods.draw)
  } else if (layer.type === 'path') {
    /**
     * 任意矢量路径：SVG 的 d 字符串，坐标系是 0..100 的图层框。
     * 心形、闪电、对话框尾巴、手绘箭头这种 polyline 画不圆滑的，用它。
     */
    if (layer.d && typeof Path2D !== 'undefined') {
      try {
        const shape = new Path2D()
        shape.addPath(new Path2D(layer.d), new DOMMatrix([bw / 100, 0, 0, bh / 100, -bw / 2, -bh / 2]))
        // Path2D 量不出长度，按框周长估：描出动画的节奏会略有偏差，但方向和终点都对
        const estimate = num(props.pathLength, 0, progress, values) * short || (Math.abs(bw) + Math.abs(bh)) * 2
        paintShapeCommon(env, props, estimate, box, shape, mods.draw)
      } catch {
        // d 写坏了：跳过这一层，别让整帧崩
      }
    }
  } else if (layer.type === 'text') {
    paintDocText(env, props, mods.reveal)
  } else if (layer.type === 'image') {
    const src = str(props.src, '', values) || strParam(values, imageSlotKey(num(props.slot, 1, progress, values)), '')
    const radius = num(props.radius, 0.02, progress, values) * short
    const fit = str(props.fit, 'cover', values)
    if (fit === 'contain') {
      const pic = motionPicture(src)
      if (pic) {
        const scale = Math.min(Math.abs(bw) / Math.max(1, pic.width), Math.abs(bh) / Math.max(1, pic.height))
        const dw = pic.width * scale
        const dh = pic.height * scale
        ctx.save()
        roundRect(ctx, -dw / 2, -dh / 2, dw, dh, radius)
        ctx.clip()
        ctx.drawImage(pic.image, -dw / 2, -dh / 2, dw, dh)
        ctx.restore()
      } else {
        drawPhotoFrame(ctx, -bw / 2, -bh / 2, bw, bh, 210, '', radius)
      }
    } else {
      // focusY：cover 裁切保留哪一段（0 顶部 / 0.5 居中 / 1 底部），网页截图卡用 0 留住标题
      drawPhotoFrame(ctx, -bw / 2, -bh / 2, bw, bh, num(props.tone, 210, progress, values), src, radius, num(props.focusY, 0.5, progress, values))
    }
    // 图片也能描边（相框）
    if (str(props.stroke, '', values)) {
      roundRect(ctx, -bw / 2, -bh / 2, bw, bh, radius)
      paintShapeCommon(env, { ...props, fill: '' }, (Math.abs(bw) + Math.abs(bh)) * 2, box, undefined, mods.draw)
    }
  }

  // clip：rect/ellipse 可以当遮罩，把子图层裁在自己的形状里（揭示、进度条填充都靠它）
  const clip = bool(props.clip, false, progress, values)
  if (clip && (layer.type === 'rect' || layer.type === 'ellipse')) {
    ctx.beginPath()
    if (layer.type === 'rect') roundRect(ctx, -bw / 2, -bh / 2, bw, bh, num(props.radius, 0, progress, values) * short)
    else ctx.ellipse(0, 0, Math.abs(bw) / 2, Math.abs(bh) / 2, 0, 0, Math.PI * 2)
    ctx.clip()
  }

  // 子层画之前把本层的投影清掉：否则每个子层都会再投一次，阴影叠成一团
  ctx.shadowColor = 'rgba(0,0,0,0)'
  // group 只做变换与分组，不自己画东西。nested=true：子层的 x/y 是相对父中心的偏移
  const stagger = typeof layer.stagger === 'number' ? layer.stagger : 0
    ; (layer.children ?? []).forEach((child, index) => paintLayer(env, child, true, delay + index * stagger, index, `${key}/${child.id ?? index}`))
  ctx.restore()
}

/**
 * 文字图层。
 *
 * 支持：多行（`\n`）、行距 `lineHeight`、字距 `letterSpacing`（相对字号）、渐变字 `fill2`、
 * 描边、打字机显示比例 `reveal`（或 typewriter 预设）。
 * 打字机要保持**最终排版不动**：居中文字逐字出现时如果每帧重新居中，整行会左右抖，
 * 所以按全文宽度算好起点、改成左对齐往后画。
 */
function paintDocText(env: Ctx, props: Record<string, MotionDocValue>, revealMod: number): void {
  const { ctx, w, short, progress, values } = env
  const label = str(props.text, '', values)
  if (!label) return
  const px = Math.max(1, num(props.size, 0.06, progress, values) * short)
  const weight = Math.round(num(props.weight, 700, progress, values))
  const align = str(props.align, 'center', values) as CanvasTextAlign
  const edge = str(props.stroke, '', values)
  const edgePx = num(props.strokeWidth, 0, progress, values) * short
  const tracking = num(props.letterSpacing, 0, progress, values)
  const lineHeight = num(props.lineHeight, 1.25, progress, values)
  const maxWidth = num(props.maxWidth, 0, progress, values) * w || undefined
  const reveal = clamp01(num(props.reveal, 1, progress, values) * revealMod)
  const lines = label.split('\n')
  const total = [...label.replace(/\n/g, '')].length
  let budget = reveal >= 1 ? Number.POSITIVE_INFINITY : Math.round(total * reveal)
  const boxH = px * 1.1
  const fill = fillStyleOf(env, { ...props, fill: str(props.fill, '#ffffff', values) || '#ffffff' }, 'fill', {
    w: px * 4,
    h: boxH
  })
  lines.forEach((line, index) => {
    if (budget <= 0) return
    const chars = [...line]
    const shown = budget >= chars.length ? line : chars.slice(0, budget).join('')
    budget -= chars.length
    const y = (index - (lines.length - 1) / 2) * px * lineHeight
    let x = 0
    let lineAlign = align
    if (shown !== line) {
      // 打字机：量全行宽度，固定起点左对齐画，避免逐字重新居中造成抖动
      ctx.save()
      ctx.font = `${weight} ${Math.round(px)}px sans-serif`
      const full = ctx.measureText(line).width + tracking * px * Math.max(0, chars.length - 1)
      ctx.restore()
      if (align === 'center') x = -full / 2
      else if (align === 'right' || align === 'end') x = -full
      lineAlign = 'left'
    }
    if (!shown) return
    paintText(ctx, shown, x, y, px, {
      size: 1,
      weight,
      color: fill || '#ffffff',
      align: lineAlign,
      edge: edge && edgePx > 0 ? edge : null,
      edgeRatio: edgePx > 0 ? edgePx / px : 0,
      shadow: edge && edgePx > 0 ? 1 : 0,
      tracking: tracking ? `${(tracking * px).toFixed(2)}px` : undefined,
      maxWidth
    })
  })
}

/**
 * 把一份 MotionDoc 画到画布上。
 *
 * `progress` 是元件内进度 0..1（和内置资产的 `draw` 第二参一致）。
 * 逐帧调用，所以这里**不做校验** —— 校验在 `parseMotionDoc` 注册时一次性做完。
 */
export function paintMotionDoc(
  ctx: CanvasRenderingContext2D,
  doc: MotionDoc,
  progress: number,
  w: number,
  h: number,
  params?: MotionValues,
  sourceIndex?: number
): void {
  const values: MotionValues = {
    ...Object.fromEntries(doc.params.map((p) => [p.key, p.default])),
    ...(params ?? {})
  }
  const clip = Number(values.__clipSec)
  // 版式区域（见 motionDocSchema.layout）：横屏里按竖屏比例排版，整体平移到区域左边
  const box = motionDocLayoutBox(doc, w, h, values)
  const env: Ctx = {
    ctx,
    w: box.w,
    h,
    // 真正的短边像素数。不用 uScale()，理由见 Ctx.short 的注释
    short: Math.min(box.w, h),
    progress: clamp01(progress),
    values,
    // 按秒计时的一切（秒关键帧、入场秒数、抖动、粒子）都靠它；缩略图没有注入时按文档时长估
    clipSec: Number.isFinite(clip) && clip > 0 ? clip : Math.max(1, doc.durationFrames) / 30,
    seed: doc.seed ?? 0
  }
  const prevEC = EC
  const shifted = box.x !== 0
  if (shifted) {
    ctx.save()
    ctx.translate(box.x, 0)
  }
  try {
    doc.layers.forEach((layer, index) => paintLayer(env, layer, false, 0, sourceIndex ?? index, layer.id ?? `L${sourceIndex ?? index}`))
  } catch (error) {
    // 单个自定义动效画崩不该让整帧变黑
    previewLog.warnOnce(`motionDoc-draw:${doc.id}`, 'motion', `自定义动效绘制出错：${doc.name}`, {
      id: doc.id,
      detail: error instanceof Error ? error.message : String(error)
    })
  } finally {
    if (shifted) ctx.restore()
    // 嵌套调用（效果文档里画 MotionDoc）也不串味
    EC = prevEC
  }
}

// ── 新渲染器用的旧实现入口（motionDocPaint.ts 通过它复用旧画法，不形成循环 import） ─────────

const LEGACY_PRESETS: ReadonlySet<string> = new Set<string>(MOTION_DOC_ANIM_PRESETS)

const HELPERS: LegacyHelpers = {
  paintLayer: (env, layer, nested, delay, index, key) => paintLayer(env as Ctx, layer, nested, delay, index, key),
  paintShapeCommon: (env, props, pathLength, box, path, drawScale) => paintShapeCommon(env as Ctx, props, pathLength, box, path, drawScale),
  fillStyleOf: (env, props, key, box) => fillStyleOf(env as Ctx, props, key, box),
  animMods: (env, layer, delay) => animMods(env as Ctx, layer, delay),
  setEC,
  legacyPresets: LEGACY_PRESETS,
  legacyBlends: new Set(Object.keys(BLEND))
}

/**
 * MotionDoc → 一个普通的动效资产。
 *
 * 这是整套设计的关键一步：包成 `MotionAssetDef` 之后，**下游全部代码不用改** ——
 * 面板网格、缩略图绘制、引擎的图层合成、关键帧求值，都按内置资产一样对待它。
 * 返回的类型故意用结构化声明而不是 import `MotionAssetDef`，避免
 * `motion.ts ↔ motionDoc.ts` 互相 import 形成循环。
 */
const sourceByDraw = new WeakMap<object, MotionDoc>()
export function motionSourceOf(def: {draw: object}): MotionDoc | undefined {
  return sourceByDraw.get(def.draw)
}

export function motionDocToAsset(
  source: MotionDoc,
  options: MotionDocWrapOptions = {}
): {
  id: string
  name: string
  category: 'custom'
  durationFrames: number
  /** 自定义动效没有「给人脸留洞」的语义，统一为透明叠加层 */
  transparent: true
  /** 逐帧重画：关键帧曲线本来就是随进度变的，不能缓存成静态板 */
  animated: true
  ownParams: MotionParamDef[]
  note?: string
  /** 文档声明的声音（放上时间线时由桌面端合成、挂到片段上） */
  sounds?: MotionSoundCue[]
  /** 图片图层里直接写的本地图片路径（引擎提前解码，导出第一帧就有图，见 motionDocImagePaths） */
  imagePaths?: string[]
  draw: (ctx: CanvasRenderingContext2D, p: number, w: number, h: number, params?: MotionValues) => void
} {
  const { doc, elements } = wrapSource(source, options)
  const params = [...motionDocParams(doc), ...elements]
  const imagePaths = motionDocImagePaths(doc)
  const draw = (ctx: CanvasRenderingContext2D, p: number, w: number, h: number, values?: MotionValues) =>
    paintMotionDoc(ctx, doc, p, w, h, values, options.sourceIndex)
  sourceByDraw.set(draw, source)
  return {
    id: doc.id,
    name: doc.name,
    category: 'custom',
    durationFrames: doc.durationFrames,
    transparent: true,
    animated: true,
    ownParams: params,
    note: doc.note,
    sounds: motionDocSounds(doc),
    ...(imagePaths.length ? { imagePaths } : {}),
    draw
  }
}

/**
 * 包成资产时的选项。
 *
 * `elements`：给带 id 的图层生成「元件参数」（见 motionDocElements.ts）。只对**用户自制**的文档开
 * （动效设计窗口保存的、启动时从磁盘装回来的，都走 motionDocRegistry）：
 * 内置文档（builtinDocs.ts）的参数是逐个调过的，AI 工具也按那份清单填参数，
 * 平白多出几十个元件参数只会让面板和工具清单变长，而且内置文档的图层 id 是给程序用的，不是给人看的。
 */
export type MotionDocWrapOptions = { elements?: boolean; sourceIndex?: number }

function wrapSource(source: MotionDoc, options: MotionDocWrapOptions): { doc: MotionDoc; elements: MotionParamDef[] } {
  if (!options.elements) return { doc: source, elements: [] }
  const processed = motionDocElements(source, options.sourceIndex !== undefined)
  return { doc: processed.doc, elements: processed.params }
}

/** 像本地文件路径的字符串（盘符 / 绝对路径 / 带目录分隔符）。不认网络地址：kb-media 只解本地文件 */
function looksLikeLocalPath(value: string): boolean {
  return /^[a-zA-Z]:[\\/]/.test(value) || value.startsWith('/') || value.startsWith('\\\\') || /[\\/]/.test(value)
}

/**
 * 图片图层 `src` 里直接写死的本地图片路径（用户在动效设计里附的 logo / 产品图会这样写进去）。
 *
 * 画法本身会按路径懒加载（motionPicture），但懒加载第一次一定画成占位块 —— 导出时第一帧就是占位块。
 * 引擎在准备素材时按这份清单提前解码，导出会等它们（和参数里写的图片路径同一条路，见 engine.fillMaterialSlots）。
 */
export function motionDocImagePaths(doc: Pick<MotionDoc, 'layers'>): string[] {
  const out = new Set<string>()
  const walk = (layers: MotionDoc['layers']): void => {
    for (const layer of layers) {
      if (layer.type === 'image') {
        const src = layer.props?.src
        if (typeof src === 'string' && src.trim() && looksLikeLocalPath(src.trim())) out.add(src.trim())
      }
      if (layer.children?.length) walk(layer.children)
    }
  }
  walk(doc.layers)
  return [...out]
}

/**
 * 贴纸型文档的外层变换：位置 / 大小 / 旋转。
 *
 * 动效型文档有 drawMotionAsset 统一施加的外层控制（位移 / 缩放 / 旋转 / 强度），贴纸型没有 ——
 * `stickerControls()` 只返回文档自己声明的参数，drawStickerAsset 也不加外层变换。
 * AI 设计的贴纸十有八九没声明这几项，放上时间线后属性面板里连位置都调不了（用户反馈的就是这个）。
 *
 * 参数名、含义和内置贴纸包（stickerPack/kit.ts 的 pack）一致：x / y 是画面比例的位置（0.5 = 不挪），
 * size 是大小倍数，rotate 是角度。**文档自己声明了某一项就不加那一项**，按文档自己的语义来，老作品不变。
 */
const STICKER_OUTER: Array<{ key: 'x' | 'y' | 'size' | 'rotate'; def: MotionParamDef }> = [
  { key: 'x', def: { key: 'x', label: '水平位置', type: 'range', group: 'transform', min: 0, max: 1, step: 0.005, default: 0.5, hardMin: -1, hardMax: 2 } },
  { key: 'y', def: { key: 'y', label: '垂直位置', type: 'range', group: 'transform', min: 0, max: 1, step: 0.005, default: 0.5, hardMin: -1, hardMax: 2 } },
  { key: 'size', def: { key: 'size', label: '大小', type: 'range', group: 'transform', min: 0.2, max: 3, step: 0.01, default: 1, hardMin: 0, hardMax: 20 } },
  { key: 'rotate', def: { key: 'rotate', label: '旋转', type: 'range', group: 'transform', min: -180, max: 180, step: 1, unit: '°', default: 0, hardMin: -3600, hardMax: 3600 } }
]

function stickerOuterOf(doc: MotionDoc): { params: MotionParamDef[]; own: Set<'x' | 'y' | 'size' | 'rotate'> } {
  const declared = new Set(doc.params.map((item) => item.key))
  const own = new Set<'x' | 'y' | 'size' | 'rotate'>()
  const params: MotionParamDef[] = []
  for (const item of STICKER_OUTER) {
    if (declared.has(item.key)) continue
    own.add(item.key)
    params.push(item.def)
  }
  return { params, own }
}

function finite(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback
}

/**
 * 按外层变换画一份贴纸型文档。
 *
 * 先平移、再绕「贴纸所在的点」旋转 / 缩放：这个点是位置参数指的地方（文档自己声明了 x / y 就用它的值，
 * 和内置贴纸一样 x / y 就是贴纸的落点），所以转起来是原地转，不会绕着画面中心甩出去。
 * 全是默认值时直接画，和加这层之前逐像素一致。
 */
function paintStickerDoc(
  ctx: CanvasRenderingContext2D,
  doc: MotionDoc,
  own: Set<'x' | 'y' | 'size' | 'rotate'>,
  p: number,
  w: number,
  h: number,
  values: MotionValues | undefined
): void {
  const v = values ?? {}
  const px = finite(v.x, 0.5)
  const py = finite(v.y, 0.5)
  const tx = own.has('x') ? (px - 0.5) * w : 0
  const ty = own.has('y') ? (py - 0.5) * h : 0
  const size = own.has('size') ? Math.max(0, finite(v.size, 1)) : 1
  const rot = own.has('rotate') ? finite(v.rotate, 0) : 0
  if (tx === 0 && ty === 0 && size === 1 && rot === 0) {
    paintMotionDoc(ctx, doc, p, w, h, values)
    return
  }
  const cx = px * w
  const cy = py * h
  ctx.save()
  ctx.translate(cx, cy)
  if (rot) ctx.rotate((rot * Math.PI) / 180)
  if (size !== 1) ctx.scale(size, size)
  ctx.translate(-cx + tx, -cy + ty)
  try {
    paintMotionDoc(ctx, doc, p, w, h, values)
  } finally {
    ctx.restore()
  }
}

/**
 * MotionDoc → 一个普通的贴纸资产。
 *
 * `kind: 'sticker'` 的文档走这条，于是它落在**贴纸面板**的「自定义」分类里、
 * 拖到时间线上是一条真正的贴纸片段（时间线配色、Inspector 归属、agent 工具的
 * `kind` 判定全都按贴纸算），而不是「看起来在贴纸库里、其实是动效」。
 *
 * 贴纸侧比动效侧更省事：`stickerControls()` 本来就是 `return def.params`，
 * 所以参数只要填进 `params` 字段，调参链路零改动就通了。
 *
 * 返回类型同样用结构化声明而不是 import `StickerAssetDef`，避免
 * `stickers.ts ↔ motionDoc.ts` 互相 import 形成循环。
 */
export function motionDocToSticker(
  source: MotionDoc,
  options: MotionDocWrapOptions = {}
): {
  id: string
  name: string
  category: 'custom'
  /** 走 `draw` 时 `poseOf` 不会被调用，这个字段只是类型上必填 */
  format: 'motion'
  durationFrames: number
  style: 'icon'
  text: string
  text2: string
  colors: [string, string, string]
  x: number
  y: number
  note?: string
  params: MotionParamDef[]
  /** 文档声明的声音（放上时间线时由桌面端合成、挂到片段上） */
  sounds?: MotionSoundCue[]
  /** 见 motionDocToAsset 的同名字段 */
  imagePaths?: string[]
  draw: (ctx: CanvasRenderingContext2D, p: number, w: number, h: number, params?: MotionValues) => void
} {
  const { doc, elements } = wrapSource(source, options)
  // 外层位置 / 大小 / 旋转排最前（属性面板「位置」组），然后是文档自己的参数，元件参数在最后
  const outer = stickerOuterOf(doc)
  const draw = (ctx:CanvasRenderingContext2D,p:number,w:number,h:number,values?:MotionValues) => paintStickerDoc(ctx,doc,outer.own,p,w,h,values)
  sourceByDraw.set(draw,source)
  const imagePaths = motionDocImagePaths(doc)
  return {
    id: doc.id,
    name: doc.name,
    category: 'custom',
    format: 'motion',
    durationFrames: doc.durationFrames,
    style: 'icon',
    text: '',
    text2: '',
    // 内置贴纸用 colors 给 drawStickerShape 配色；自定义的颜色写在图层里，
    // 这三个值只被缩略图的底光用到，取一个与「自定义」分类一致的紫调
    colors: ['#eef2ff', '#818cf8', '#1e1b4b'],
    x: 0,
    y: 0,
    note: doc.note,
    params: [...outer.params, ...motionDocParams(doc), ...elements],
    sounds: motionDocSounds(doc),
    ...(imagePaths.length ? { imagePaths } : {}),
    draw
  }
}

/** 图片位编号 → 参数 key：1 → img，2 → img2 … 6 → img6（和内置图文版式同一套命名）。 */
export function imageSlotKey(slot: number): string {
  const n = Math.max(1, Math.min(6, Math.round(slot) || 1))
  return n === 1 ? 'img' : `img${n}`
}

/** 文档里用到了哪些图片位（按 slot 或 src 绑定的参数名收集）。 */
export function motionDocImageKeys(doc: Pick<MotionDoc, 'layers'>): string[] {
  const keys = new Set<string>()
  const walk = (layers: MotionDoc['layers']): void => {
    for (const layer of layers) {
      if (layer.type === 'image') {
        const src = layer.props?.src
        if (src && typeof src === 'object' && 'param' in src) keys.add(src.param)
        else if (typeof src !== 'string' || !src) {
          const slot = layer.props?.slot
          keys.add(imageSlotKey(typeof slot === 'number' ? slot : 1))
        }
      }
      if (layer.children?.length) walk(layer.children)
    }
  }
  walk(doc.layers)
  return [...keys]
}

/**
 * MotionDoc 声明的参数 → 面板用的 `MotionParamDef[]`。
 *
 * 用到了图片位却没声明对应的 image 参数时自动补上 —— 否则属性面板里没有选图按钮，
 * 那一格永远是占位块，而 AI 写文档时最容易漏的就是这一条。
 */
export function motionDocParams(doc: MotionDoc): MotionParamDef[] {
  const out: MotionParamDef[] = doc.params.map((p) => ({
    key: p.key,
    label: p.label,
    type: p.type,
    group: p.group,
    min: p.min,
    max: p.max,
    step: p.step,
    unit: p.unit,
    default: p.default,
    options: p.options
  }))
  const declared = new Set(out.map((item) => item.key))
  motionDocImageKeys(doc).forEach((key, index) => {
    if (declared.has(key)) return
    out.push({ key, label: `配图 ${key === 'img' ? 1 : key.replace(/^img/, '') || index + 1}`, type: 'image', group: 'image', default: '' })
  })
  return out
}
