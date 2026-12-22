/**
 * 姿态动画库：animate.css 那一整套入场 / 强调 / 出场，翻成 Canvas 可用的确定性函数。
 *
 * ## 为什么要这一层
 *
 * 贴纸和动效原来的「动」只有几种写死的节奏（贴纸 `poseOf` 四档：平稳 / 呼吸 / 弹 / 漂），
 * 八百多张贴纸共用这四档，所以看上去「全都一样，只是换了字和颜色」。
 *
 * 专业动效库（animate.css、Animista、mo.js 的 tween 预设）的丰富感来自一套**成体系的动作词汇**：
 * 弹入、果冻、橡皮筋、心跳、摇摆、翻转、光速切入、盒子弹出……每个动作都是调好的关键帧。
 * 这里把它们做成纯函数 `poseAt(name, t)`：给局部进度 t ∈ [0,1]，返回这一刻的变换。
 * 纯函数意味着任意帧可以直接求值（拖动时间线、逐帧导出都不需要状态）。
 *
 * 关键帧数值照 animate.css 源码（MIT，`库/动画库/animate.css-main/source`）逐条转写，
 * 位移单位换成「元件尺寸的比例」，所以在贴纸 / 标题 / 整幅动效上都能直接用。
 */

export type Pose = {
  /** 位移，单位是元件尺寸（1 = 一个元件宽/高） */
  x: number
  y: number
  scaleX: number
  scaleY: number
  /** 度 */
  rotate: number
  skewX: number
  skewY: number
  opacity: number
  /** 旋转/缩放的锚点：相对元件中心的偏移（元件尺寸比例）。0,0 = 中心；0,0.5 = 底边中点 */
  originX: number
  originY: number
  /** 模糊（元件尺寸比例） */
  blur: number
}

export const IDENTITY_POSE: Pose = {
  x: 0,
  y: 0,
  scaleX: 1,
  scaleY: 1,
  rotate: 0,
  skewX: 0,
  skewY: 0,
  opacity: 1,
  originX: 0,
  originY: 0,
  blur: 0
}

type Frame = Partial<Pose> & { t: number }

/** 三次贝塞尔缓动（和 CSS cubic-bezier 同义），牛顿迭代求 x → y */
function bezier(x1: number, y1: number, x2: number, y2: number): (t: number) => number {
  const cx = 3 * x1
  const bx = 3 * (x2 - x1) - cx
  const ax = 1 - cx - bx
  const cy = 3 * y1
  const by = 3 * (y2 - y1) - cy
  const ay = 1 - cy - by
  const sampleX = (t: number): number => ((ax * t + bx) * t + cx) * t
  const sampleY = (t: number): number => ((ay * t + by) * t + cy) * t
  const derivX = (t: number): number => (3 * ax * t + 2 * bx) * t + cx
  return (x: number) => {
    if (x <= 0) return 0
    if (x >= 1) return 1
    let t = x
    for (let i = 0; i < 6; i += 1) {
      const dx = sampleX(t) - x
      const d = derivX(t)
      if (Math.abs(dx) < 1e-5 || Math.abs(d) < 1e-6) break
      t -= dx / d
    }
    return sampleY(Math.min(1, Math.max(0, t)))
  }
}

const EASE = bezier(0.25, 0.1, 0.25, 1)
const EASE_OUT_CUBIC = bezier(0.215, 0.61, 0.355, 1)
const EASE_IN_OUT = bezier(0.42, 0, 0.58, 1)
const BACK_OUT = bezier(0.34, 1.56, 0.64, 1)

/** 关键帧插值：相邻两帧之间用给定缓动插值；未写的属性沿用上一帧的值（CSS 语义） */
function keyframes(frames: Frame[], t: number, curve: (t: number) => number = EASE): Pose {
  const filled: Pose[] = []
  let last: Pose = { ...IDENTITY_POSE }
  for (const frame of frames) {
    last = { ...last, ...frame }
    filled.push(last)
  }
  const p = Math.min(1, Math.max(0, t))
  for (let i = 0; i < frames.length - 1; i += 1) {
    const a = frames[i] as Frame
    const b = frames[i + 1] as Frame
    if (p >= a.t && p <= b.t) {
      const span = b.t - a.t
      const k = span > 0 ? curve((p - a.t) / span) : 1
      const pa = filled[i] as Pose
      const pb = filled[i + 1] as Pose
      const mix = (key: keyof Pose): number => pa[key] + (pb[key] - pa[key]) * k
      return {
        x: mix('x'),
        y: mix('y'),
        scaleX: mix('scaleX'),
        scaleY: mix('scaleY'),
        rotate: mix('rotate'),
        skewX: mix('skewX'),
        skewY: mix('skewY'),
        opacity: mix('opacity'),
        originX: pb.originX,
        originY: pb.originY,
        blur: mix('blur')
      }
    }
  }
  return p <= (frames[0]?.t ?? 0) ? (filled[0] as Pose) : (filled[filled.length - 1] as Pose)
}

const s = (v: number): Partial<Pose> => ({ scaleX: v, scaleY: v })

/* ═════════════ 入场 ═════════════ */

const ENTRANCES = {
  /** 弹入：0.3 → 1.1 → 0.9 → 1.03 → 0.97 → 1 */
  bounceIn: (t: number) =>
    keyframes(
      [
        { t: 0, ...s(0.3), opacity: 0 },
        { t: 0.2, ...s(1.1) },
        { t: 0.4, ...s(0.9) },
        { t: 0.6, ...s(1.03), opacity: 1 },
        { t: 0.8, ...s(0.97) },
        { t: 1, ...s(1), opacity: 1 }
      ],
      t,
      EASE_OUT_CUBIC
    ),
  bounceInDown: (t: number) =>
    keyframes(
      [
        { t: 0, y: -3, scaleY: 3, opacity: 0 },
        { t: 0.6, y: 0.25, scaleY: 0.9, opacity: 1 },
        { t: 0.75, y: -0.1, scaleY: 0.95 },
        { t: 0.9, y: 0.05, scaleY: 0.985 },
        { t: 1, y: 0, scaleY: 1 }
      ],
      t,
      EASE_OUT_CUBIC
    ),
  bounceInUp: (t: number) =>
    keyframes(
      [
        { t: 0, y: 3, scaleY: 5, opacity: 0 },
        { t: 0.6, y: -0.2, scaleY: 0.9, opacity: 1 },
        { t: 0.75, y: 0.1, scaleY: 0.95 },
        { t: 0.9, y: -0.05, scaleY: 0.985 },
        { t: 1, y: 0, scaleY: 1 }
      ],
      t,
      EASE_OUT_CUBIC
    ),
  bounceInLeft: (t: number) =>
    keyframes(
      [
        { t: 0, x: -3, scaleX: 3, opacity: 0 },
        { t: 0.6, x: 0.25, scaleX: 1, opacity: 1 },
        { t: 0.75, x: -0.1, scaleX: 0.98 },
        { t: 0.9, x: 0.05, scaleX: 0.995 },
        { t: 1, x: 0, scaleX: 1 }
      ],
      t,
      EASE_OUT_CUBIC
    ),
  bounceInRight: (t: number) =>
    keyframes(
      [
        { t: 0, x: 3, scaleX: 3, opacity: 0 },
        { t: 0.6, x: -0.25, scaleX: 1, opacity: 1 },
        { t: 0.75, x: 0.1, scaleX: 0.98 },
        { t: 0.9, x: -0.05, scaleX: 0.995 },
        { t: 1, x: 0, scaleX: 1 }
      ],
      t,
      EASE_OUT_CUBIC
    ),
  /** 后撤入场：从远处（缩小、半透明）飞入 */
  backInDown: (t: number) =>
    keyframes(
      [
        { t: 0, y: -2.4, ...s(0.7), opacity: 0.7 },
        { t: 0.8, y: 0, ...s(0.7), opacity: 0.7 },
        { t: 1, y: 0, ...s(1), opacity: 1 }
      ],
      t
    ),
  backInUp: (t: number) =>
    keyframes(
      [
        { t: 0, y: 2.4, ...s(0.7), opacity: 0.7 },
        { t: 0.8, y: 0, ...s(0.7), opacity: 0.7 },
        { t: 1, y: 0, ...s(1), opacity: 1 }
      ],
      t
    ),
  fadeInUp: (t: number) => keyframes([{ t: 0, y: 0.5, opacity: 0 }, { t: 1, y: 0, opacity: 1 }], t, EASE_OUT_CUBIC),
  fadeInDown: (t: number) => keyframes([{ t: 0, y: -0.5, opacity: 0 }, { t: 1, y: 0, opacity: 1 }], t, EASE_OUT_CUBIC),
  /** 翻转入场（绕水平轴）：用 scaleY 近似 3D 透视翻转 */
  flipInX: (t: number) =>
    keyframes(
      [
        { t: 0, scaleY: 0.02, opacity: 0 },
        { t: 0.4, scaleY: 1.18, opacity: 1 },
        { t: 0.6, scaleY: 0.9 },
        { t: 0.8, scaleY: 1.04 },
        { t: 1, scaleY: 1 }
      ],
      t,
      EASE_IN_OUT
    ),
  flipInY: (t: number) =>
    keyframes(
      [
        { t: 0, scaleX: 0.02, opacity: 0 },
        { t: 0.4, scaleX: 1.18, opacity: 1 },
        { t: 0.6, scaleX: 0.9 },
        { t: 0.8, scaleX: 1.04 },
        { t: 1, scaleX: 1 }
      ],
      t,
      EASE_IN_OUT
    ),
  /** 光速切入：斜切着冲进来，冲过头回弹 */
  lightSpeedInRight: (t: number) =>
    keyframes(
      [
        { t: 0, x: 2, skewX: -30, opacity: 0 },
        { t: 0.6, x: 0, skewX: 20, opacity: 1 },
        { t: 0.8, skewX: -5 },
        { t: 1, skewX: 0 }
      ],
      t,
      EASE_OUT_CUBIC
    ),
  lightSpeedInLeft: (t: number) =>
    keyframes(
      [
        { t: 0, x: -2, skewX: 30, opacity: 0 },
        { t: 0.6, x: 0, skewX: -20, opacity: 1 },
        { t: 0.8, skewX: 5 },
        { t: 1, skewX: 0 }
      ],
      t,
      EASE_OUT_CUBIC
    ),
  rotateIn: (t: number) => keyframes([{ t: 0, rotate: -200, opacity: 0 }, { t: 1, rotate: 0, opacity: 1 }], t, EASE_OUT_CUBIC),
  rotateInDownLeft: (t: number) =>
    keyframes(
      [
        { t: 0, rotate: -45, originX: -0.5, originY: 0.5, opacity: 0 },
        { t: 1, rotate: 0, originX: -0.5, originY: 0.5, opacity: 1 }
      ],
      t,
      EASE_OUT_CUBIC
    ),
  /** 盒子弹出：从底边弹起，左右摇摆后站稳 */
  jackInTheBox: (t: number) =>
    keyframes(
      [
        { t: 0, ...s(0.1), rotate: 30, originY: 0.5, opacity: 0 },
        { t: 0.5, ...s(0.95), rotate: -10, originY: 0.5, opacity: 1 },
        { t: 0.7, ...s(1), rotate: 3, originY: 0.5 },
        { t: 1, ...s(1), rotate: 0, originY: 0.5, opacity: 1 }
      ],
      t
    ),
  /** 滚入：从左侧转着滚进来 */
  rollIn: (t: number) => keyframes([{ t: 0, x: -1, rotate: -120, opacity: 0 }, { t: 1, x: 0, rotate: 0, opacity: 1 }], t, EASE_OUT_CUBIC),
  zoomIn: (t: number) => keyframes([{ t: 0, ...s(0.3), opacity: 0 }, { t: 0.5, opacity: 1 }, { t: 1, ...s(1), opacity: 1 }], t, EASE_OUT_CUBIC),
  zoomInDown: (t: number) =>
    keyframes(
      [
        { t: 0, ...s(0.1), y: -1.8, opacity: 0 },
        { t: 0.6, ...s(0.475), y: 0.12, opacity: 1 },
        { t: 1, ...s(1), y: 0 }
      ],
      t,
      bezier(0.55, 0.055, 0.675, 0.19)
    ),
  slideInUp: (t: number) => keyframes([{ t: 0, y: 1.2, opacity: 0 }, { t: 0.3, opacity: 1 }, { t: 1, y: 0 }], t, EASE_OUT_CUBIC),
  slideInLeft: (t: number) => keyframes([{ t: 0, x: -1.6, opacity: 0 }, { t: 0.3, opacity: 1 }, { t: 1, x: 0 }], t, EASE_OUT_CUBIC),
  slideInRight: (t: number) => keyframes([{ t: 0, x: 1.6, opacity: 0 }, { t: 0.3, opacity: 1 }, { t: 1, x: 0 }], t, EASE_OUT_CUBIC),
  /** 弹出（带过冲的缩放），短视频贴纸最常用 */
  popIn: (t: number) => keyframes([{ t: 0, ...s(0), opacity: 0 }, { t: 0.25, opacity: 1 }, { t: 1, ...s(1), opacity: 1 }], t, BACK_OUT),
  /** 掉落：从上方掉下，落地压扁再回弹 */
  dropIn: (t: number) =>
    keyframes(
      [
        { t: 0, y: -1.6, opacity: 0 },
        { t: 0.2, opacity: 1 },
        { t: 0.55, y: 0, scaleX: 1, scaleY: 1 },
        { t: 0.65, y: 0.06, scaleX: 1.2, scaleY: 0.8, originY: 0.5 },
        { t: 0.8, y: -0.12, scaleX: 0.95, scaleY: 1.06, originY: 0.5 },
        { t: 1, y: 0, scaleX: 1, scaleY: 1, originY: 0.5 }
      ],
      t,
      bezier(0.33, 0, 0.67, 1)
    ),
  /** 盖章：从大到小砸下来，落地微震 */
  stampIn: (t: number) =>
    keyframes(
      [
        { t: 0, ...s(2.4), opacity: 0, rotate: -8 },
        { t: 0.45, ...s(0.92), opacity: 1, rotate: -6 },
        { t: 0.6, ...s(1.04), x: 0.02 },
        { t: 0.75, ...s(0.99), x: -0.015 },
        { t: 1, ...s(1), x: 0, rotate: -6 }
      ],
      t,
      bezier(0.5, 0, 0.75, 0)
    ),
  /** 漩涡入场：边转边放大 */
  swirlIn: (t: number) => keyframes([{ t: 0, ...s(0), rotate: -540, opacity: 0 }, { t: 1, ...s(1), rotate: 0, opacity: 1 }], t, EASE_OUT_CUBIC),
  /** 模糊聚焦入场 */
  blurIn: (t: number) => keyframes([{ t: 0, ...s(1.4), blur: 0.08, opacity: 0 }, { t: 1, ...s(1), blur: 0, opacity: 1 }], t, EASE_OUT_CUBIC),
  /** 果冻弹入：拉伸 → 压扁 → 站稳 */
  jellyIn: (t: number) =>
    keyframes(
      [
        { t: 0, scaleX: 0, scaleY: 0, opacity: 0 },
        { t: 0.3, scaleX: 1.25, scaleY: 0.75, opacity: 1 },
        { t: 0.45, scaleX: 0.75, scaleY: 1.25 },
        { t: 0.6, scaleX: 1.15, scaleY: 0.85 },
        { t: 0.75, scaleX: 0.95, scaleY: 1.05 },
        { t: 0.9, scaleX: 1.05, scaleY: 0.95 },
        { t: 1, scaleX: 1, scaleY: 1 }
      ],
      t
    ),
  none: () => ({ ...IDENTITY_POSE })
} satisfies Record<string, (t: number) => Pose>

/* ═════════════ 强调（循环） ═════════════ */

const ATTENTION = {
  bounce: (t: number) =>
    keyframes(
      [
        { t: 0, y: 0 },
        { t: 0.2, y: 0 },
        { t: 0.4, y: -0.3, scaleY: 1.1 },
        { t: 0.43, y: -0.3, scaleY: 1.1 },
        { t: 0.53, y: 0, scaleY: 1 },
        { t: 0.7, y: -0.15, scaleY: 1.05 },
        { t: 0.8, y: 0, scaleY: 0.95 },
        { t: 0.9, y: -0.04, scaleY: 1.02 },
        { t: 1, y: 0, scaleY: 1 }
      ],
      t,
      EASE_OUT_CUBIC
    ),
  flash: (t: number) =>
    keyframes([{ t: 0, opacity: 1 }, { t: 0.25, opacity: 0 }, { t: 0.5, opacity: 1 }, { t: 0.75, opacity: 0 }, { t: 1, opacity: 1 }], t),
  pulse: (t: number) => keyframes([{ t: 0, ...s(1) }, { t: 0.5, ...s(1.05) }, { t: 1, ...s(1) }], t, EASE_IN_OUT),
  rubberBand: (t: number) =>
    keyframes(
      [
        { t: 0, scaleX: 1, scaleY: 1 },
        { t: 0.3, scaleX: 1.25, scaleY: 0.75 },
        { t: 0.4, scaleX: 0.75, scaleY: 1.25 },
        { t: 0.5, scaleX: 1.15, scaleY: 0.85 },
        { t: 0.65, scaleX: 0.95, scaleY: 1.05 },
        { t: 0.75, scaleX: 1.05, scaleY: 0.95 },
        { t: 1, scaleX: 1, scaleY: 1 }
      ],
      t
    ),
  shakeX: (t: number) =>
    keyframes(
      [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1].map((k, i) => ({
        t: k,
        x: i === 0 || i === 10 ? 0 : i % 2 ? -0.1 : 0.1
      })),
      t
    ),
  shakeY: (t: number) =>
    keyframes(
      [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1].map((k, i) => ({
        t: k,
        y: i === 0 || i === 10 ? 0 : i % 2 ? -0.1 : 0.1
      })),
      t
    ),
  headShake: (t: number) =>
    keyframes(
      [
        { t: 0, x: 0, rotate: 0 },
        { t: 0.065, x: -0.06, rotate: -9 },
        { t: 0.185, x: 0.05, rotate: 7 },
        { t: 0.315, x: -0.03, rotate: -5 },
        { t: 0.435, x: 0.02, rotate: 3 },
        { t: 0.5, x: 0, rotate: 0 },
        { t: 1, x: 0, rotate: 0 }
      ],
      t,
      EASE_IN_OUT
    ),
  /** 秋千：绕顶边中点摆 */
  swing: (t: number) =>
    keyframes(
      [
        { t: 0, rotate: 0, originY: -0.5 },
        { t: 0.2, rotate: 15, originY: -0.5 },
        { t: 0.4, rotate: -10, originY: -0.5 },
        { t: 0.6, rotate: 5, originY: -0.5 },
        { t: 0.8, rotate: -5, originY: -0.5 },
        { t: 1, rotate: 0, originY: -0.5 }
      ],
      t
    ),
  tada: (t: number) =>
    keyframes(
      [
        { t: 0, ...s(1), rotate: 0 },
        { t: 0.1, ...s(0.9), rotate: -3 },
        { t: 0.2, ...s(0.9), rotate: -3 },
        { t: 0.3, ...s(1.1), rotate: 3 },
        { t: 0.4, ...s(1.1), rotate: -3 },
        { t: 0.5, ...s(1.1), rotate: 3 },
        { t: 0.6, ...s(1.1), rotate: -3 },
        { t: 0.7, ...s(1.1), rotate: 3 },
        { t: 0.8, ...s(1.1), rotate: -3 },
        { t: 0.9, ...s(1.1), rotate: 3 },
        { t: 1, ...s(1), rotate: 0 }
      ],
      t
    ),
  wobble: (t: number) =>
    keyframes(
      [
        { t: 0, x: 0, rotate: 0 },
        { t: 0.15, x: -0.25, rotate: -5 },
        { t: 0.3, x: 0.2, rotate: 3 },
        { t: 0.45, x: -0.15, rotate: -3 },
        { t: 0.6, x: 0.1, rotate: 2 },
        { t: 0.75, x: -0.05, rotate: -1 },
        { t: 1, x: 0, rotate: 0 }
      ],
      t
    ),
  jello: (t: number) =>
    keyframes(
      [
        { t: 0, skewX: 0, skewY: 0 },
        { t: 0.111, skewX: 0, skewY: 0 },
        { t: 0.222, skewX: -12.5, skewY: -12.5 },
        { t: 0.333, skewX: 6.25, skewY: 6.25 },
        { t: 0.444, skewX: -3.125, skewY: -3.125 },
        { t: 0.555, skewX: 1.5625, skewY: 1.5625 },
        { t: 0.666, skewX: -0.78, skewY: -0.78 },
        { t: 0.777, skewX: 0.39, skewY: 0.39 },
        { t: 0.888, skewX: -0.2, skewY: -0.2 },
        { t: 1, skewX: 0, skewY: 0 }
      ],
      t
    ),
  heartBeat: (t: number) =>
    keyframes(
      [
        { t: 0, ...s(1) },
        { t: 0.14, ...s(1.3) },
        { t: 0.28, ...s(1) },
        { t: 0.42, ...s(1.3) },
        { t: 0.7, ...s(1) },
        { t: 1, ...s(1) }
      ],
      t,
      EASE_IN_OUT
    ),
  /** 漂浮：上下缓慢浮动 + 轻微摆动 */
  float: (t: number) => ({
    ...IDENTITY_POSE,
    y: Math.sin(t * Math.PI * 2) * 0.06,
    rotate: Math.sin(t * Math.PI * 2 + 1.2) * 3
  }),
  /** 左右摇头晃脑 */
  wiggle: (t: number) => ({ ...IDENTITY_POSE, rotate: Math.sin(t * Math.PI * 4) * 8 }),
  /** 呼吸：缓慢缩放 */
  breathe: (t: number) => ({ ...IDENTITY_POSE, ...s(1 + Math.sin(t * Math.PI * 2) * 0.05) }),
  /** 匀速自转 */
  spin: (t: number) => ({ ...IDENTITY_POSE, rotate: t * 360 }),
  /** 眨眼式闪烁 */
  blink: (t: number) => ({ ...IDENTITY_POSE, opacity: t % 0.5 < 0.08 ? 0.25 : 1 }),
  /** 蹦跳：弹跳 + 落地挤压 */
  hop: (t: number) => {
    const phase = t % 1
    const air = Math.sin(phase * Math.PI)
    const squash = phase < 0.08 || phase > 0.92 ? 0.12 : 0
    return { ...IDENTITY_POSE, y: -air * 0.22, scaleX: 1 + squash, scaleY: 1 - squash, originY: 0.5 }
  },
  none: () => ({ ...IDENTITY_POSE })
} satisfies Record<string, (t: number) => Pose>

/* ═════════════ 出场 ═════════════ */

const EXITS = {
  fadeOut: (t: number) => keyframes([{ t: 0, opacity: 1 }, { t: 1, opacity: 0 }], t),
  fadeOutUp: (t: number) => keyframes([{ t: 0, y: 0, opacity: 1 }, { t: 1, y: -0.5, opacity: 0 }], t),
  zoomOut: (t: number) => keyframes([{ t: 0, ...s(1), opacity: 1 }, { t: 0.5, ...s(0.3), opacity: 0 }, { t: 1, ...s(0.3), opacity: 0 }], t),
  bounceOut: (t: number) =>
    keyframes(
      [
        { t: 0, ...s(1), opacity: 1 },
        { t: 0.2, ...s(0.9) },
        { t: 0.5, ...s(1.1), opacity: 1 },
        { t: 1, ...s(0.3), opacity: 0 }
      ],
      t
    ),
  backOutUp: (t: number) =>
    keyframes(
      [
        { t: 0, ...s(1), opacity: 1 },
        { t: 0.2, y: 0, ...s(0.7), opacity: 0.7 },
        { t: 1, y: -2.4, ...s(0.7), opacity: 0.7 }
      ],
      t
    ),
  flipOutX: (t: number) => keyframes([{ t: 0, scaleY: 1, opacity: 1 }, { t: 0.3, scaleY: 1.15 }, { t: 1, scaleY: 0.02, opacity: 0 }], t),
  rotateOut: (t: number) => keyframes([{ t: 0, rotate: 0, opacity: 1 }, { t: 1, rotate: 200, opacity: 0 }], t),
  rollOut: (t: number) => keyframes([{ t: 0, x: 0, rotate: 0, opacity: 1 }, { t: 1, x: 1, rotate: 120, opacity: 0 }], t),
  slideOutDown: (t: number) => keyframes([{ t: 0, y: 0, opacity: 1 }, { t: 1, y: 1.2, opacity: 0 }], t),
  lightSpeedOut: (t: number) => keyframes([{ t: 0, x: 0, skewX: 0, opacity: 1 }, { t: 1, x: 2, skewX: 30, opacity: 0 }], t),
  popOut: (t: number) => keyframes([{ t: 0, ...s(1), opacity: 1 }, { t: 0.3, ...s(1.15) }, { t: 1, ...s(0), opacity: 0 }], t),
  none: () => ({ ...IDENTITY_POSE })
} satisfies Record<string, (t: number) => Pose>

export type EntranceName = keyof typeof ENTRANCES
export type AttentionName = keyof typeof ATTENTION
export type ExitName = keyof typeof EXITS

export const ENTRANCE_NAMES = Object.keys(ENTRANCES) as EntranceName[]
export const ATTENTION_NAMES = Object.keys(ATTENTION) as AttentionName[]
export const EXIT_NAMES = Object.keys(EXITS) as ExitName[]

/** 面板下拉框用的中文名 */
export const POSE_LABELS: Record<string, string> = {
  none: '无',
  bounceIn: '弹入',
  bounceInDown: '上方弹落',
  bounceInUp: '下方弹起',
  bounceInLeft: '左侧弹入',
  bounceInRight: '右侧弹入',
  backInDown: '远处落下',
  backInUp: '远处升起',
  fadeInUp: '上浮淡入',
  fadeInDown: '下沉淡入',
  flipInX: '横轴翻入',
  flipInY: '竖轴翻入',
  lightSpeedInRight: '光速右入',
  lightSpeedInLeft: '光速左入',
  rotateIn: '旋转入场',
  rotateInDownLeft: '左下旋入',
  jackInTheBox: '盒子弹出',
  rollIn: '滚入',
  zoomIn: '放大入场',
  zoomInDown: '俯冲放大',
  slideInUp: '底部滑入',
  slideInLeft: '左侧滑入',
  slideInRight: '右侧滑入',
  popIn: '弹出',
  dropIn: '掉落回弹',
  stampIn: '盖章砸下',
  swirlIn: '漩涡入场',
  blurIn: '模糊聚焦',
  jellyIn: '果冻弹入',
  bounce: '弹跳',
  flash: '闪烁',
  pulse: '脉冲',
  rubberBand: '橡皮筋',
  shakeX: '左右抖动',
  shakeY: '上下抖动',
  headShake: '摇头',
  swing: '秋千摆动',
  tada: '惊喜抖动',
  wobble: '晃动',
  jello: '果冻',
  heartBeat: '心跳',
  float: '漂浮',
  wiggle: '摇摆',
  breathe: '呼吸',
  spin: '自转',
  blink: '眨眼',
  hop: '蹦跳',
  fadeOut: '淡出',
  fadeOutUp: '上浮淡出',
  zoomOut: '缩小消失',
  bounceOut: '弹出消失',
  backOutUp: '后撤升起',
  flipOutX: '翻转消失',
  rotateOut: '旋转消失',
  rollOut: '滚出',
  slideOutDown: '下滑消失',
  lightSpeedOut: '光速离场',
  popOut: '弹跳消失'
}

export function entrancePose(name: string, t: number): Pose {
  const fn = (ENTRANCES as Record<string, (t: number) => Pose>)[name] ?? ENTRANCES.none
  return fn(t)
}

export function attentionPose(name: string, t: number): Pose {
  const fn = (ATTENTION as Record<string, (t: number) => Pose>)[name] ?? ATTENTION.none
  return fn(t)
}

export function exitPose(name: string, t: number): Pose {
  const fn = (EXITS as Record<string, (t: number) => Pose>)[name] ?? EXITS.none
  return fn(t)
}

/** 两个姿态叠加：位移相加、缩放相乘、旋转/斜切相加、透明度相乘 */
export function combinePose(a: Pose, b: Pose): Pose {
  return {
    x: a.x + b.x,
    y: a.y + b.y,
    scaleX: a.scaleX * b.scaleX,
    scaleY: a.scaleY * b.scaleY,
    rotate: a.rotate + b.rotate,
    skewX: a.skewX + b.skewX,
    skewY: a.skewY + b.skewY,
    opacity: a.opacity * b.opacity,
    originX: a.originX || b.originX,
    originY: a.originY || b.originY,
    blur: a.blur + b.blur
  }
}

export type LifeAnim = {
  enter: string
  loop: string
  exit: string
  /** 入场时长（秒） */
  enterSec?: number
  /** 出场时长（秒） */
  exitSec?: number
  /** 循环一个周期多少秒 */
  loopSec?: number
  /** 速度倍率 */
  speed?: number
}

/**
 * 一个元件完整生命周期的姿态：入场 → 循环强调 → 出场。
 *
 * 按**秒**而不是进度切段：一张 3 秒的贴纸和一张 8 秒的贴纸，入场都应该是 0.6 秒，
 * 按进度切的话长贴纸的入场会慢得拖沓。循环段在入场完成后才开始，所以入场和强调不会打架。
 */
export function lifePose(progress: number, durationSec: number, anim: LifeAnim): Pose {
  const speed = Math.max(0.1, anim.speed ?? 1)
  const total = Math.max(0.1, durationSec)
  const time = Math.min(1, Math.max(0, progress)) * total
  const enterSec = Math.min(total * 0.45, (anim.enterSec ?? 0.7) / speed)
  const exitSec = Math.min(total * 0.3, (anim.exitSec ?? 0.45) / speed)
  const loopSec = Math.max(0.2, (anim.loopSec ?? 1.4) / speed)
  let pose = { ...IDENTITY_POSE }
  if (anim.enter !== 'none' && time < enterSec) {
    pose = entrancePose(anim.enter, time / Math.max(1e-3, enterSec))
  }
  if (anim.loop !== 'none' && time >= enterSec) {
    const phase = ((time - enterSec) / loopSec) % 1
    pose = combinePose(pose, attentionPose(anim.loop, phase))
  }
  if (anim.exit !== 'none' && time > total - exitSec) {
    pose = combinePose(pose, exitPose(anim.exit, (time - (total - exitSec)) / Math.max(1e-3, exitSec)))
  }
  return pose
}

/**
 * 把姿态施加到 ctx 上。调用前 ctx 的原点应当已经在元件中心，`size` 是元件尺寸（像素）。
 * 返回 false 表示完全透明，调用方可以跳过绘制。
 */
export function applyPose(ctx: CanvasRenderingContext2D, pose: Pose, size: number): boolean {
  if (pose.opacity <= 0.002) return false
  ctx.globalAlpha *= Math.min(1, Math.max(0, pose.opacity))
  ctx.translate(pose.x * size, pose.y * size)
  const ox = pose.originX * size
  const oy = pose.originY * size
  if (ox || oy) ctx.translate(ox, oy)
  if (pose.rotate) ctx.rotate((pose.rotate * Math.PI) / 180)
  if (pose.skewX || pose.skewY) {
    ctx.transform(1, Math.tan((pose.skewY * Math.PI) / 180), Math.tan((pose.skewX * Math.PI) / 180), 1, 0, 0)
  }
  if (pose.scaleX !== 1 || pose.scaleY !== 1) ctx.scale(pose.scaleX || 0.0001, pose.scaleY || 0.0001)
  if (ox || oy) ctx.translate(-ox, -oy)
  if (pose.blur > 0.001) ctx.filter = `blur(${(pose.blur * size).toFixed(2)}px)`
  return true
}

/** 稳定的字符串哈希：给内置资产按 id 分配默认动作，同一张贴纸永远同一套动作 */
export function hashId(id: string): number {
  let h = 2166136261
  for (let i = 0; i < id.length; i += 1) {
    h ^= id.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}
