/**
 * 扩展姿态库：在 fxPose.ts（animate.css 那 29 入场 / 19 强调 / 12 出场，行为保持不变）之上补齐
 * animate.css 缺的那些、vivify / Animista / micron / magic.css / manim / eva-icons 的入场 · 强调 · 出场，
 * 外加 animxyz 式的「可组合」入场/出场（`fade up small rotate-right` 这种写法）、强度缩放、2.5D 近似。
 *
 * 数据模型：每个预设 = 时长（秒）+ 锚点 + 逐属性关键帧轨道（CSS 规则：关键帧上的缓动控制它到下一帧这段；
 * 轨道缺 0% / 100% 时补一个静止值）。位移单位：x/y = 元件尺寸（E，与 fxPose 一致），xS/yS = 画面短边，
 * xF/yF = 画面宽 / 高（「Big」类大位移），blurS / zS 同样按短边。求值时按 PoseFrame 换算成 E。
 *
 * 保证：入场在 u=1 恰好回到静止；出场在 u=0 是静止、u=1 不可见或出画；强调在 u=0 和 u=1 都是静止
 * （停留段循环无接缝；个别整圈旋转在 360° 处与静止视觉一致）。
 *
 * 2.5D（Canvas 2D 退化）：rotateX → scaleY·cosθ，rotateY → scaleX·cosθ（cos<0 即背面、内容镜像），
 * z 配透视 P → 整体缩放 P/(P−z)，另加一点梯形感的斜切。真透视请用 space.ts 的 draw3D。
 *
 * 来源：animate.css、vivify、Animista、micron、magic.css、animxyz、manim、eva-icons、dynamics.js（报告 16、16b、06、28、03）。
 */

import type { Pose } from '../fxPose'
import { ATTENTION_NAMES, ENTRANCE_NAMES, EXIT_NAMES, POSE_LABELS, attentionPose, entrancePose, exitPose } from '../fxPose'
import { easeFn, easeCheck, smootherstep, type EaseFn, type EaseSpec } from './ease'

export interface MgPose extends Pose {
  /** 度 */
  rotateX: number
  rotateY: number
  /** 深度（元件尺寸 E），正 = 靠近镜头 */
  z: number
  /** 透视距离（元件尺寸 E） */
  perspective: number
  /** 字距（em，只对文字有意义） */
  letterSpacing: number
  /** 背面是否可见 */
  backface?: 'visible' | 'hidden'
}

export const MG_IDENTITY: MgPose = {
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
  blur: 0,
  rotateX: 0,
  rotateY: 0,
  z: 0,
  perspective: 0,
  letterSpacing: 0
}

/** 求值时的尺寸（像素）：元件宽高 ew/eh、画面短边 S、画面宽高 W/H。缺省按「元件占短边 30%、16:9」 */
export interface PoseFrame {
  ew: number
  eh: number
  S: number
  W: number
  H: number
}

const DEFAULT_FRAME: PoseFrame = { ew: 1, eh: 1, S: 1 / 0.3, W: (1 / 0.3) * (16 / 9), H: 1 / 0.3 }

type Field =
  | 'x'
  | 'y'
  | 'xS'
  | 'yS'
  | 'xF'
  | 'yF'
  | 'scale'
  | 'scaleX'
  | 'scaleY'
  | 'rotate'
  | 'skewX'
  | 'skewY'
  | 'opacity'
  | 'blurS'
  | 'rotateX'
  | 'rotateY'
  | 'zS'
  | 'letterSpacing'

/** [t, v, 这一段的缓动] */
type K = readonly [number, number, string?]

interface Def {
  label: string
  dur: number
  origin?: readonly [number, number]
  ease?: string
  tracks?: Partial<Record<Field, readonly K[]>>
  /** 不适合写成关键帧的（阶跃闪烁、周期函数）直接给函数，返回 E 单位的增量字段 */
  fn?: (u: number, amp: number) => Partial<MgPose>
  doc?: string
  /** 透视（短边 S 的比例），缺省 0.93S（vivify / Animista 1000px@1080） */
  perspS?: number
}

const REST: Record<Field, number> = {
  x: 0,
  y: 0,
  xS: 0,
  yS: 0,
  xF: 0,
  yF: 0,
  scale: 1,
  scaleX: 1,
  scaleY: 1,
  rotate: 0,
  skewX: 0,
  skewY: 0,
  opacity: 1,
  blurS: 0,
  rotateX: 0,
  rotateY: 0,
  zS: 0,
  letterSpacing: 0
}

const k = (t: number, v: number, e?: string): K => (e ? [t, v, e] : [t, v])
type Dir4 = 'Left' | 'Right' | 'Up' | 'Down'
const DIRS: Dir4[] = ['Left', 'Right', 'Up', 'Down']
const DIR_CN: Record<Dir4, string> = { Left: '从左', Right: '从右', Up: '从下', Down: '从上' }
const EXIT_CN: Record<Dir4, string> = { Left: '向左', Right: '向右', Up: '向上', Down: '向下' }
/** 入场：从哪一侧来 → 起始偏移符号 */
const inSign = (d: Dir4): [number, number] => (d === 'Left' ? [-1, 0] : d === 'Right' ? [1, 0] : d === 'Up' ? [0, 1] : [0, -1])
/** 出场：往哪一侧去 → 终点偏移符号 */
const outSign = (d: Dir4): [number, number] => (d === 'Left' ? [-1, 0] : d === 'Right' ? [1, 0] : d === 'Up' ? [0, -1] : [0, 1])
const axisOf = (d: Dir4): { pos: 'xS' | 'yS'; posF: 'xF' | 'yF'; pos1: 'x' | 'y'; sc: 'scaleX' | 'scaleY' } =>
  d === 'Left' || d === 'Right' ? { pos: 'xS', posF: 'xF', pos1: 'x', sc: 'scaleX' } : { pos: 'yS', posF: 'yF', pos1: 'y', sc: 'scaleY' }
const sgn = (d: Dir4, inbound: boolean): number => {
  const [sx, sy] = inbound ? inSign(d) : outSign(d)
  return sx || sy
}

// ── 入场（fxPose 里没有的） ──────────────────────────────────────────

const ENTER: Record<string, Def> = {
  fadeIn: { label: '淡入', dur: 0.6, tracks: { opacity: [k(0, 0), k(1, 1)] } },
  fadeInLeft: { label: '左侧淡入', dur: 0.8, tracks: { opacity: [k(0, 0), k(1, 1)], x: [k(0, -1), k(1, 0)] } },
  fadeInRight: { label: '右侧淡入', dur: 0.8, tracks: { opacity: [k(0, 0), k(1, 1)], x: [k(0, 1), k(1, 0)] } },
  fadeInUpBig: { label: '从画外下方淡入', dur: 1, tracks: { opacity: [k(0, 0), k(1, 1)], yF: [k(0, 1.1), k(1, 0)] } },
  fadeInDownBig: { label: '从画外上方淡入', dur: 1, tracks: { opacity: [k(0, 0), k(1, 1)], yF: [k(0, -1.1), k(1, 0)] } },
  fadeInLeftBig: { label: '从画外左侧淡入', dur: 1, tracks: { opacity: [k(0, 0), k(1, 1)], xF: [k(0, -1.1), k(1, 0)] } },
  fadeInRightBig: { label: '从画外右侧淡入', dur: 1, tracks: { opacity: [k(0, 0), k(1, 1)], xF: [k(0, 1.1), k(1, 0)] } },
  fadeInTopLeft: { label: '左上淡入', dur: 0.8, tracks: { opacity: [k(0, 0), k(1, 1)], x: [k(0, -1), k(1, 0)], y: [k(0, -1), k(1, 0)] } },
  fadeInTopRight: { label: '右上淡入', dur: 0.8, tracks: { opacity: [k(0, 0), k(1, 1)], x: [k(0, 1), k(1, 0)], y: [k(0, -1), k(1, 0)] } },
  fadeInBottomLeft: { label: '左下淡入', dur: 0.8, tracks: { opacity: [k(0, 0), k(1, 1)], x: [k(0, -1), k(1, 0)], y: [k(0, 1), k(1, 0)] } },
  fadeInBottomRight: { label: '右下淡入', dur: 0.8, tracks: { opacity: [k(0, 0), k(1, 1)], x: [k(0, 1), k(1, 0)], y: [k(0, 1), k(1, 0)] } },
  backInLeft: {
    label: '从左后撤入场',
    dur: 1,
    tracks: { xF: [k(0, -1.1), k(0.8, 0)], scale: [k(0, 0.7), k(0.8, 0.7), k(1, 1)], opacity: [k(0, 0.7), k(0.8, 0.7), k(1, 1)] }
  },
  backInRight: {
    label: '从右后撤入场',
    dur: 1,
    tracks: { xF: [k(0, 1.1), k(0.8, 0)], scale: [k(0, 0.7), k(0.8, 0.7), k(1, 1)], opacity: [k(0, 0.7), k(0.8, 0.7), k(1, 1)] }
  },
  slideInDown: { label: '从上滑入', dur: 0.8, tracks: { y: [k(0, -1), k(1, 0)] } },
  rotateInDownRight: { label: '右下旋入', dur: 1, origin: [1, 1], tracks: { rotate: [k(0, 45), k(1, 0)], opacity: [k(0, 0), k(1, 1)] } },
  rotateInUpLeft: { label: '左上旋入', dur: 1, origin: [0, 1], tracks: { rotate: [k(0, 45), k(1, 0)], opacity: [k(0, 0), k(1, 1)] } },
  rotateInUpRight: { label: '右上旋入', dur: 1, origin: [1, 1], tracks: { rotate: [k(0, -90), k(1, 0)], opacity: [k(0, 0), k(1, 1)] } },
  unfold: {
    label: '展开',
    dur: 0.8,
    tracks: {
      scaleX: [k(0, 0, 'quad.out'), k(0.3, 0.4, 'quad.inOut'), k(0.6, 0.4, 'quad.inOut'), k(1, 1)],
      scaleY: [k(0, 0, 'quad.out'), k(0.3, 0.4, 'quad.inOut'), k(0.6, 1), k(1, 1)],
      opacity: [k(0, 0), k(0.3, 1)]
    }
  },
  spinInWindup: {
    label: '蓄力旋入',
    dur: 1,
    tracks: { rotate: [k(0, -360, 'quint.out'), k(0.7, 20, 'css.ease'), k(1, 0)], scale: [k(0, 0), k(0.7, 1)], opacity: [k(0, 0), k(0.5, 1)] }
  },
  puffIn: { label: '膨胀聚拢', dur: 0.6, ease: 'sine.in', tracks: { scale: [k(0, 2), k(1, 1)], blurS: [k(0, 0.0037), k(1, 0)], opacity: [k(0, 0), k(1, 1)] } },
  puffInHor: { label: '横向聚拢', dur: 0.6, ease: 'sine.in', tracks: { scaleX: [k(0, 2), k(1, 1)], blurS: [k(0, 0.0037), k(1, 0)], opacity: [k(0, 0), k(1, 1)] } },
  puffInVer: { label: '纵向聚拢', dur: 0.6, ease: 'sine.in', tracks: { scaleY: [k(0, 2), k(1, 1)], blurS: [k(0, 0.0037), k(1, 0)], opacity: [k(0, 0), k(1, 1)] } },
  vanishIn: { label: '虚化聚合', dur: 1, tracks: { opacity: [k(0, 0), k(1, 1)], scale: [k(0, 2), k(1, 1)], blurS: [k(0, 0.083), k(1, 0)] } },
  focusIn: { label: '对焦入场', dur: 0.8, ease: 'quad.in', tracks: { blurS: [k(0, 0.011), k(1, 0)], opacity: [k(0, 0), k(1, 1)] } },
  tiltInUp: {
    label: '倾斜落入',
    dur: 0.6,
    ease: 'quad.out',
    tracks: { yS: [k(0, -0.28), k(1, 0)], skewY: [k(0, -30), k(1, 0)], rotateY: [k(0, 30), k(1, 0)], opacity: [k(0, 0), k(1, 1)] }
  },
  tiltInDown: {
    label: '倾斜升入',
    dur: 0.6,
    ease: 'quad.out',
    tracks: { yS: [k(0, 0.28), k(1, 0)], skewY: [k(0, 30), k(1, 0)], rotateY: [k(0, -30), k(1, 0)], opacity: [k(0, 0), k(1, 1)] }
  },
  swingInTopFwd: { label: '上铰链摆入', dur: 0.5, ease: 'back.out', origin: [0.5, 0], tracks: { rotateX: [k(0, -100), k(1, 0)], opacity: [k(0, 0), k(1, 1)] } },
  swingInBottomFwd: { label: '下铰链摆入', dur: 0.5, ease: 'back.out', origin: [0.5, 1], tracks: { rotateX: [k(0, 100), k(1, 0)], opacity: [k(0, 0), k(1, 1)] } },
  swingInLeftFwd: { label: '左铰链摆入', dur: 0.5, ease: 'back.out', origin: [0, 0.5], tracks: { rotateY: [k(0, -100), k(1, 0)], opacity: [k(0, 0), k(1, 1)] } },
  swingInRightFwd: { label: '右铰链摆入', dur: 0.5, ease: 'back.out', origin: [1, 0.5], tracks: { rotateY: [k(0, 100), k(1, 0)], opacity: [k(0, 0), k(1, 1)] } },
  slitInV: {
    label: '纵向裂隙入场',
    dur: 0.6,
    ease: 'css.easeOut',
    tracks: { zS: [k(0, -0.74), k(0.54, -0.15), k(1, 0)], rotateY: [k(0, 90), k(0.54, 87), k(1, 0)], opacity: [k(0, 0), k(0.54, 1)] }
  },
  slitInH: {
    label: '横向裂隙入场',
    dur: 0.6,
    ease: 'css.easeOut',
    tracks: { zS: [k(0, -0.74), k(0.54, -0.15), k(1, 0)], rotateX: [k(0, 90), k(0.54, 87), k(1, 0)], opacity: [k(0, 0), k(0.54, 1)] }
  },
  unwindIn: { label: '回旋入场', dur: 1, tracks: { rotate: [k(0, -300), k(1, 0)], opacity: [k(0, 0), k(1, 1)] } },
  bounceInGravityDown: {
    label: '重力落下弹入',
    dur: 1.1,
    tracks: {
      yS: [
        k(0, -0.46, 'quad.in'),
        k(0.38, 0, 'quad.out'),
        k(0.55, -0.06, 'quad.in'),
        k(0.72, 0, 'quad.out'),
        k(0.81, -0.026, 'quad.in'),
        k(0.9, 0, 'quad.out'),
        k(0.95, -0.0074, 'quad.in'),
        k(1, 0)
      ],
      opacity: [k(0, 0), k(0.38, 1)]
    }
  },
  bounceInGravityUp: {
    label: '反重力弹入',
    dur: 1.1,
    tracks: {
      yS: [
        k(0, 0.46, 'quad.in'),
        k(0.38, 0, 'quad.out'),
        k(0.55, 0.06, 'quad.in'),
        k(0.72, 0, 'quad.out'),
        k(0.81, 0.026, 'quad.in'),
        k(0.9, 0, 'quad.out'),
        k(0.95, 0.0074, 'quad.in'),
        k(1, 0)
      ],
      opacity: [k(0, 0), k(0.38, 1)]
    }
  },
  trackingInExpand: {
    label: '字距展开入场',
    dur: 0.7,
    ease: 'cubic.out',
    tracks: { letterSpacing: [k(0, -0.5), k(0.4, 0)], opacity: [k(0, 0), k(0.4, 0.6), k(1, 1)] }
  },
  trackingInContract: {
    label: '字距收拢入场',
    dur: 0.7,
    ease: 'cubic.out',
    tracks: { letterSpacing: [k(0, 1), k(0.4, 0)], opacity: [k(0, 0), k(0.4, 0.6), k(1, 1)] }
  },
  flickerIn: {
    label: '灯管闪烁入场',
    dur: 1.2,
    fn: (u) => {
      const on: Array<[number, number]> = [
        [0.101, 0.102],
        [0.201, 0.206],
        [0.301, 0.305],
        [0.451, 0.55],
        [0.571, 0.6],
        [0.651, 0.75],
        [0.771, 0.85],
        [0.861, 1.01]
      ]
      return { opacity: on.some(([a, b]) => u >= a && u <= b) ? 1 : 0 }
    }
  },
  boingInUp: { label: '翻板弹起', dur: 1, origin: [0.5, 0], tracks: { opacity: [k(0, 0), k(0.5, 1)], rotateX: [k(0, -90), k(0.5, 50), k(1, 0)] } },
  swashIn: { label: '花式缩放入场', dur: 1, tracks: { opacity: [k(0, 0), k(0.9, 1)], scale: [k(0, 0), k(0.9, 0.9), k(1, 1)] } },
  spinIn: { label: '旋转放大', dur: 1, ease: 'smoother', tracks: { scale: [k(0, 0), k(1, 1)], rotate: [k(0, 90), k(1, 0)] } },
  growFromCenter: { label: '从中心生长', dur: 0.6, ease: 'smoother', tracks: { scale: [k(0, 0), k(1, 1)] } },
  growFromBottom: { label: '从底部生长', dur: 0.6, ease: 'smoother', origin: [0.5, 1], tracks: { scale: [k(0, 0), k(1, 1)] } },
  growFromTop: { label: '从顶部生长', dur: 0.6, ease: 'smoother', origin: [0.5, 0], tracks: { scale: [k(0, 0), k(1, 1)] } },
  growFromLeft: { label: '从左侧生长', dur: 0.6, ease: 'smoother', origin: [0, 0.5], tracks: { scale: [k(0, 0), k(1, 1)] } },
  growFromRight: { label: '从右侧生长', dur: 0.6, ease: 'smoother', origin: [1, 0.5], tracks: { scale: [k(0, 0), k(1, 1)] } },
  growX: { label: '横向伸展', dur: 0.5, ease: 'cubic.out', origin: [0, 0.5], tracks: { scaleX: [k(0, 0), k(1, 1)] } },
  growY: { label: '纵向伸展', dur: 0.5, ease: 'cubic.out', origin: [0.5, 1], tracks: { scaleY: [k(0, 0), k(1, 1)] } },
  reveal: { label: '上浮显现', dur: 0.6, ease: 'reveal', tracks: { yS: [k(0, 0.05), k(1, 0)], opacity: [k(0, 0), k(1, 1)] } },
  softAdd: { label: '轻量加入', dur: 0.375, tracks: { opacity: [k(0, 0), k(0.5, 0, 'quad.in'), k(1, 1)], scale: [k(0, 0.98), k(0.5, 0.98, 'quad.in'), k(1, 1)] } },
  iconFlipInY: {
    label: '图标翻入',
    dur: 1,
    tracks: {
      rotateY: [k(0, 90, 'quad.in'), k(0.4, -20, 'quad.in'), k(0.6, 10), k(0.8, -5), k(1, 0)],
      opacity: [k(0, 0), k(0.6, 1)]
    }
  },
  riseIn: { label: '柔和上浮', dur: 0.55, ease: 'ui.enter', tracks: { yS: [k(0, 0.045), k(1, 0)], opacity: [k(0, 0), k(0.6, 1)], blurS: [k(0, 0.006), k(0.6, 0)] } },
  scaleIn: { label: '缩放入场', dur: 0.45, ease: 'back.out(1.6)', tracks: { scale: [k(0, 0.4), k(1, 1)], opacity: [k(0, 0, 'linear'), k(0.35, 1)] } },
  elasticIn: { label: '弹性入场', dur: 0.9, ease: 'elastic.out(1,0.45)', tracks: { scale: [k(0, 0), k(1, 1)], opacity: [k(0, 0, 'linear'), k(0.15, 1)] } }
}

for (const d of DIRS) {
  const s = sgn(d, true)
  const ax = axisOf(d)
  // zoomInDown 在 fxPose 里已有（行为不变），这里只补 Left / Right / Up
  if (d !== 'Down') {
    ENTER[`zoomIn${d}`] = {
      label: `${DIR_CN[d]}缩放入场`,
      dur: 1,
      tracks: {
        opacity: [k(0, 0, 'zoom.in'), k(0.6, 1)],
        scale: [k(0, 0.1, 'zoom.in'), k(0.6, 0.475, 'zoom.out'), k(1, 1)],
        [ax.pos]: [k(0, 0.093 * s, 'zoom.in'), k(0.6, d === 'Up' ? -0.026 : -0.0044 * s, 'zoom.out'), k(1, 0)]
      }
    }
  }
  const drive0 = d === 'Up' ? 0.28 : 0.37
  ENTER[`driveIn${d}`] = {
    label: `${DIR_CN[d]}驶入`,
    dur: 1,
    tracks: { [ax.pos]: [k(0, drive0 * s, 'quart.out'), k(0.6, -0.028 * s, 'cubic.in'), k(1, 0)], opacity: [k(0, 0, 'quart.out'), k(0.3, 1)] }
  }
  ENTER[`swoopIn${d}`] = {
    label: `${DIR_CN[d]}俯冲入场`,
    dur: 0.5,
    tracks: {
      [ax.pos]: [k(0, 0.55 * s, 'cubic.out'), k(0.4, 0, 'quad.inOut'), k(0.65, -0.019 * s, 'css.ease'), k(1, 0)],
      [ax.sc]: [k(0, 1.5), k(0.4, 1.2), k(0.65, 1), k(1, 1)],
      opacity: [k(0, 0), k(0.4, 1)]
    }
  }
  ENTER[`popIn${d}`] = {
    label: `${DIR_CN[d]}弹入`,
    dur: 0.8,
    tracks: {
      [ax.pos]: [k(0, 0.185 * s, 'css.ease'), k(0.4, 0)],
      scale: [k(0, 0.1, 'css.ease'), k(0.4, 1.08, 'sine.in'), k(0.6, 1, 'quad.inOut'), k(0.8, 1.03, 'quad.inOut'), k(1, 1)],
      opacity: [k(0, 0), k(0.4, 1)]
    }
  }
  ENTER[`slideInBlurred${d}`] = {
    label: `${DIR_CN[d]}模糊滑入`,
    dur: 0.6,
    ease: 'quint.out',
    tracks: {
      [ax.posF]: [k(0, s), k(1, 0)],
      [ax.sc]: [k(0, 2.5), k(1, 1)],
      [ax.sc === 'scaleX' ? 'scaleY' : 'scaleX']: [k(0, 0.2), k(1, 1)],
      blurS: [k(0, 0.037), k(1, 0)],
      opacity: [k(0, 0), k(1, 1)]
    }
  }
  const rollDeg = d === 'Left' ? -540 : d === 'Right' ? 720 : d === 'Up' ? 720 : -720
  ENTER[`rollInBlurred${d}`] = {
    label: `${DIR_CN[d]}模糊滚入`,
    dur: 0.65,
    ease: 'quint.out',
    tracks: { [ax.posF]: [k(0, s), k(1, 0)], rotate: [k(0, rollDeg), k(1, 0)], blurS: [k(0, 0.046), k(1, 0)], opacity: [k(0, 0), k(1, 1)] }
  }
  const pullOrigin: Record<Dir4, [number, number]> = { Up: [0.5, 1], Down: [0.5, 0], Left: [0, 0.5], Right: [1, 0.5] }
  ENTER[`pull${d}`] = {
    label: `${d === 'Up' ? '向上' : d === 'Down' ? '向下' : d === 'Left' ? '向左' : '向右'}拉出`,
    dur: 0.8,
    origin: pullOrigin[d],
    tracks: {
      [ax.sc === 'scaleX' ? 'scaleY' : 'scaleX']: [k(0, 0), k(0.3, 1)],
      [ax.sc]: [k(0, 0), k(0.3, 0, 'cubic.out'), k(1, 1)]
    }
  }
  const pageOrigin: Record<Dir4, [number, number]> = { Down: [0, 1], Up: [0, 0], Left: [0, 0], Right: [1, 0] }
  ENTER[`pageUnflip${d}`] = {
    label: `翻页回正（${d}）`,
    dur: 1,
    origin: pageOrigin[d],
    tracks: d === 'Left' || d === 'Right' ? { rotateY: [k(0, d === 'Left' ? -180 : 180), k(1, 0)] } : { rotateX: [k(0, d === 'Down' ? -180 : 180), k(1, 0)] }
  }
}
for (const d of ['Left', 'Right'] as const) {
  const s = d === 'Left' ? -1 : 1
  ENTER[`jumpIn${d}`] = {
    label: `${DIR_CN[d]}跳入`,
    dur: 0.8,
    ease: 'quad.out',
    tracks: { opacity: [k(0, 0), k(0.5, 1)], scale: [k(0, 0.5), k(0.5, 1.2), k(0.7, 0.9), k(0.9, 1)], rotate: [k(0, 90 * s), k(0.5, -10 * s), k(0.7, 5 * s), k(0.9, 0)] }
  }
  ENTER[`rollInSpin${d}`] = {
    label: `${DIR_CN[d]}旋滚入场`,
    dur: 0.9,
    tracks: {
      xS: [k(0, 0.37 * s, 'quad.out'), k(0.5, -0.019 * s, 'css.ease'), k(1, 0)],
      rotate: [k(0, -445 * s), k(0.5, -20 * s), k(1, 0)],
      opacity: [k(0, 0), k(0.3, 1)]
    }
  }
}
const DOOR: Record<string, { o: [number, number]; r: number; cn: string }> = {
  DL: { o: [0, 1], r: -110, cn: '左下' },
  DR: { o: [1, 1], r: 110, cn: '右下' },
  UL: { o: [0, 0], r: 110, cn: '左上' },
  UR: { o: [1, 0], r: -110, cn: '右上' }
}
for (const [key, v] of Object.entries(DOOR)) {
  ENTER[`doorIn${key}`] = { label: `${v.cn}开门入场`, dur: 1, ease: 'quad.inOut', origin: v.o, tracks: { rotate: [k(0, v.r), k(1, 0)] } }
}

// ── 强调循环（全部首尾静止） ─────────────────────────────────────────

const ATT: Record<string, Def> = {
  microJelly: { label: '微果冻', dur: 0.45, ease: 'md.standard', tracks: { scaleX: [k(0, 1), k(0.2, 0.9), k(0.5, 1.25), k(0.85, 0.8), k(1, 1)] } },
  opacityDip: { label: '透明呼吸', dur: 0.45, tracks: { opacity: [k(0, 1), k(0.33, 0.65), k(0.67, 0.85), k(1, 1)] } },
  pressDip: { label: '按压', dur: 0.45, tracks: { scale: [k(0, 1), k(0.25, 0.95), k(0.5, 0.97), k(0.75, 0.93), k(1, 1)] } },
  microBounce: { label: '微弹跳', dur: 0.45, tracks: { y: [k(0, 0), k(0.1, 0.05), k(0.5, -0.175), k(0.9, 0.1), k(1, 0)] } },
  skewFlicker: { label: '斜切抖动', dur: 0.45, tracks: { skewX: [k(0, 0), k(0.2, 8), k(0.4, -8), k(0.6, 4), k(0.8, -4), k(1, 0)] } },
  groove: {
    label: '律动',
    dur: 0.45,
    tracks: { skewY: [k(0, 0), k(0.15, -10), k(0.35, 10), k(0.55, -6), k(0.85, 6), k(1, 0)], rotate: [k(0, 0), k(0.15, 8), k(0.35, -8), k(0.55, -4), k(0.85, 4), k(1, 0)] }
  },
  jerk: {
    label: '抽动',
    dur: 0.45,
    tracks: { x: [k(0, 0), k(0.2, -0.125), k(0.4, 0.125), k(0.6, -0.075), k(0.8, 0.075), k(1, 0)], rotate: [k(0, 0), k(0.2, -15), k(0.4, 15), k(0.6, 5), k(0.8, -5), k(1, 0)] }
  },
  squashPop: {
    label: '压扁弹起',
    dur: 0.45,
    tracks: { scaleX: [k(0, 1), k(0.2, 1.35), k(0.45, 1.35), k(0.65, 0.8), k(0.8, 0.6), k(1, 1)], scaleY: [k(0, 1), k(0.2, 0.1), k(0.45, 0.1), k(0.65, 1.7), k(0.8, 0.85), k(1, 1)] }
  },
  microShake: { label: '微摇', dur: 0.45, tracks: { x: [k(0, 0), k(0.15, -0.075), k(0.25, 0.075), k(0.45, -0.05), k(0.65, 0.075), k(0.85, -0.05), k(1, 0)] } },
  squeeze: { label: '挤压', dur: 0.45, tracks: { scaleY: [k(0, 1), k(0.15, 0.95), k(0.3, 0.9), k(0.55, 0.75), k(0.7, 1.3), k(0.85, 0.95), k(1, 1)] } },
  microTada: {
    label: '微惊喜',
    dur: 0.45,
    tracks: { scale: [k(0, 1), k(0.2, 1.1), k(0.4, 0.97), k(0.6, 0.99), k(0.8, 1.05), k(1, 1)], rotate: [k(0, 0), k(0.2, 3), k(0.6, -3), k(1, 0)] }
  },
  pulsate: { label: '脉动', dur: 0.8, tracks: { scale: [k(0, 1, 'quad.out'), k(0.5, 0.8, 'css.ease'), k(1, 1)] } },
  hitLeft: { label: '左撞', dur: 0.8, tracks: { xS: [k(0, 0, 'quint.out'), k(0.4, -0.019, 'sine.in'), k(1, 0)], rotate: [k(0, 0, 'quint.out'), k(0.4, -4, 'sine.in'), k(1, 0)] } },
  hitRight: { label: '右撞', dur: 0.8, tracks: { xS: [k(0, 0, 'quint.out'), k(0.4, 0.019, 'sine.in'), k(1, 0)], rotate: [k(0, 0, 'quint.out'), k(0.4, 4, 'sine.in'), k(1, 0)] } },
  ballBounce3: {
    label: '三连弹跳',
    dur: 2,
    tracks: { yS: [k(0, 0, 'back.out'), k(0.2, -0.093, 'quad.in'), k(0.4, 0, 'quad.out'), k(0.6, -0.028, 'quad.in'), k(0.75, 0, 'quad.out'), k(0.85, -0.014, 'quad.in'), k(1, 0)] }
  },
  spinWindup: { label: '蓄力转圈', dur: 1.2, tracks: { rotate: [k(0, 0, 'quint.in'), k(0.2, -20, 'quart.out'), k(0.7, 380, 'quad.inOut'), k(1, 360)] } },
  flipY360: { label: '水平翻转一周', dur: 0.8, tracks: { rotateY: [k(0, -360, 'quad.out'), k(0.5, -180, 'quad.out'), k(1, 0)], scale: [k(0, 1), k(0.5, 1.2), k(1, 1)] } },
  vibrate: {
    label: '震动',
    dur: 0.3,
    ease: 'linear',
    tracks: { x: [k(0, 0), k(0.2, -1 / 80), k(0.4, -1 / 80), k(0.6, 1 / 80), k(0.8, 1 / 80), k(1, 0)], y: [k(0, 0), k(0.2, 1 / 80), k(0.4, -1 / 80), k(0.6, 1 / 80), k(0.8, -1 / 80), k(1, 0)] }
  },
  shakeLR: {
    label: '左右摇摆',
    dur: 0.8,
    ease: 'quad.inOut',
    tracks: { rotate: [k(0, 0), k(0.1, 8), k(0.2, -10), k(0.3, 10), k(0.4, -10), k(0.5, 10), k(0.6, -10), k(0.7, 10), k(0.8, -8), k(0.9, 8), k(1, 0)] }
  },
  pendulumTop: {
    label: '顶部钟摆',
    dur: 0.8,
    ease: 'quad.inOut',
    origin: [0.5, 0],
    tracks: { rotate: [k(0, 0), k(0.1, 2), k(0.2, -4), k(0.3, 4), k(0.4, -4), k(0.5, 4), k(0.6, -4), k(0.7, 4), k(0.8, -2), k(0.9, 2), k(1, 0)] }
  },
  jelloVertical: {
    label: '纵向果冻',
    dur: 0.9,
    tracks: {
      scaleX: [k(0, 1), k(0.3, 0.75), k(0.4, 1.25), k(0.5, 0.85), k(0.65, 1.05), k(0.75, 0.95), k(1, 1)],
      scaleY: [k(0, 1), k(0.3, 1.25), k(0.4, 0.75), k(0.5, 1.15), k(0.65, 0.95), k(0.75, 1.05), k(1, 1)]
    }
  },
  jelloDiagonal: {
    label: '斜向果冻',
    dur: 0.9,
    tracks: {
      skewX: [k(0, 0), k(0.3, 25), k(0.5, -15), k(0.65, 15), k(0.8, -5), k(0.9, 5), k(1, 0)],
      skewY: [k(0, 0), k(0.3, 25), k(0.5, -15), k(0.65, 15), k(0.8, -5), k(0.9, 5), k(1, 0)]
    }
  },
  rotateScaleUp: { label: '旋转放大一周', dur: 0.7, ease: 'linear', tracks: { scale: [k(0, 1), k(0.5, 2), k(1, 1)], rotate: [k(0, 0), k(0.5, 180), k(1, 360)] } },
  rotateScaleDown: { label: '旋转缩小一周', dur: 0.7, ease: 'linear', tracks: { scale: [k(0, 1), k(0.5, 0.5), k(1, 1)], rotate: [k(0, 0), k(0.5, 180), k(1, 360)] } },
  bellRing: {
    label: '摇铃',
    dur: 2,
    ease: 'linear',
    origin: [0.5, 0.05],
    tracks: { rotate: [k(0, 0), k(0.07, 0), k(0.15, -15), k(0.2, 10), k(0.25, -10), k(0.3, 6), k(0.35, -4), k(0.4, 0), k(1, 0)] }
  },
  pendulum2: { label: '单摆', dur: 2, origin: [0.5, 0], ease: 'sine.inOut', tracks: { rotate: [k(0, 0), k(0.25, 60), k(0.5, 0), k(1, 0)] } },
  flip: {
    label: '空翻',
    dur: 1,
    perspS: 0.37,
    tracks: {
      rotateY: [k(0, -360, 'css.easeOut'), k(0.4, -190, 'css.easeOut'), k(0.5, -170, 'css.easeIn'), k(0.8, 0, 'css.easeIn'), k(1, 0)],
      zS: [k(0, 0), k(0.4, 0.12), k(0.5, 0.12), k(0.8, 0), k(1, 0)],
      scale: [k(0, 1), k(0.8, 0.95), k(1, 1)]
    }
  },
  indicate: { label: '指示放大', dur: 1, fn: (u, amp) => ({ scaleX: 1 + 0.2 * amp * there(u), scaleY: 1 + 0.2 * amp * there(u) }) },
  wiggleOutThenIn: {
    label: '放大摇摆',
    dur: 2,
    fn: (u, amp) => {
      const s = 1 + 0.1 * amp * there(u)
      return { scaleX: s, scaleY: s, rotate: amp * 3.6 * easeFn('wiggle(6)')(u) * 3 }
    }
  },
  iconShake: {
    label: '图标抖动',
    dur: 1,
    tracks: { x: [k(0, 0), k(0.1, -0.125), k(0.2, 0.125), k(0.3, -0.125), k(0.4, 0.125), k(0.5, -0.125), k(0.6, 0.125), k(0.7, -0.125), k(0.8, 0.125), k(0.9, -0.125), k(1, 0)] }
  },
  jiggle: { label: '左右扭', dur: 0.6, fn: (u, amp) => ({ skewX: 40 * 0.25 * amp * Math.sin(2 * Math.PI * u) }) },
  seesaw: { label: '跷跷板', dur: 0.8, fn: (u, amp) => ({ rotate: 8 * amp * Math.sin(2 * Math.PI * u) }) },
  heartBeat2: { label: '双跳心动', dur: 1.4, ease: 'linear', tracks: { scale: [k(0, 1), k(0.25, 1), k(0.3, 1.4), k(0.5, 1.2), k(0.7, 1.4), k(1, 1)] } },
  tinPulse3: {
    label: '三连跳动',
    dur: 1,
    tracks: { scale: [k(0, 1), k(0.1, 1.1), k(0.2, 1), k(0.3, 1.1), k(0.4, 1), k(0.5, 1.1), k(0.6, 1), k(1, 1)] }
  },
  dynShake: { label: '阻尼摇晃', dur: 1, fn: (u, amp) => ({ x: 0.06 * amp * easeFn('dyn.bounce')(u) }) },
  dynJelly: { label: '阻尼果冻', dur: 1, fn: (u, amp) => ({ scaleX: 1 + 0.06 * amp * easeFn('dyn.bounce')(u), scaleY: 1 - 0.06 * amp * easeFn('dyn.bounce')(u) }) },
  dynHop: { label: '跳一下', dur: 1, fn: (u, amp) => ({ y: -0.15 * amp * easeFn('dyn.forceWithGravity')(u) }) },
  glowPulse: { label: '亮度呼吸', dur: 1.6, fn: (u, amp) => ({ opacity: 1 - 0.25 * amp * (0.5 - 0.5 * Math.cos(2 * Math.PI * u)) }) },
  floatSway: { label: '漂浮摇曳', dur: 3, fn: (u, amp) => ({ y: -0.04 * amp * Math.sin(2 * Math.PI * u), rotate: 2.5 * amp * Math.sin(4 * Math.PI * u) }) }
}
for (const d of ['Top', 'Bottom'] as const) {
  const s = d === 'Top' ? 1 : -1
  ATT[`wobbleHor${d}`] = {
    label: `${d === 'Top' ? '顶部' : '底部'}横向晃动`,
    dur: 0.8,
    origin: d === 'Top' ? [0.5, 0] : [0.5, 1],
    tracks: {
      xS: [k(0, 0), k(0.15, -0.028), k(0.3, 0.014), k(0.45, -0.014), k(0.6, 0.0083), k(0.75, -0.0056), k(1, 0)],
      rotate: [k(0, 0), k(0.15, -6 * s), k(0.3, 6 * s), k(0.45, -3.6 * s), k(0.6, 2.4 * s), k(0.75, -1.2 * s), k(1, 0)]
    }
  }
}
for (const d of ['Left', 'Right'] as const) {
  const s = d === 'Left' ? 1 : -1
  ATT[`wobbleVer${d}`] = {
    label: `${d === 'Left' ? '左侧' : '右侧'}纵向晃动`,
    dur: 0.8,
    origin: d === 'Left' ? [0, 0.5] : [1, 0.5],
    tracks: {
      yS: [k(0, 0), k(0.15, -0.028), k(0.3, 0.014), k(0.45, -0.014), k(0.6, 0.0083), k(0.75, -0.0056), k(1, 0)],
      rotate: [k(0, 0), k(0.15, 6 * s), k(0.3, -6 * s), k(0.45, 3.6 * s), k(0.6, -2.4 * s), k(0.75, 1.2 * s), k(1, 0)]
    }
  }
}

function there(u: number): number {
  return smootherstep(u < 0.5 ? 2 * u : 2 - 2 * u)
}

// ── 出场（fxPose 里没有的） ──────────────────────────────────────────

const EXIT: Record<string, Def> = {
  fadeOutDown: { label: '向下淡出', dur: 0.8, tracks: { opacity: [k(0, 1), k(1, 0)], y: [k(0, 0), k(1, 1)] } },
  fadeOutLeft: { label: '向左淡出', dur: 0.8, tracks: { opacity: [k(0, 1), k(1, 0)], x: [k(0, 0), k(1, -1)] } },
  fadeOutRight: { label: '向右淡出', dur: 0.8, tracks: { opacity: [k(0, 1), k(1, 0)], x: [k(0, 0), k(1, 1)] } },
  fadeOutLeftSoft: { label: '向左轻淡出', dur: 0.8, ease: 'quad.inOut', tracks: { opacity: [k(0, 1), k(1, 0)], xS: [k(0, 0), k(1, -0.37)] } },
  fadeOutUpBig: { label: '向上飞出画外', dur: 1, tracks: { opacity: [k(0, 1), k(1, 0)], yF: [k(0, 0), k(1, -1.1)] } },
  fadeOutDownBig: { label: '向下飞出画外', dur: 1, tracks: { opacity: [k(0, 1), k(1, 0)], yF: [k(0, 0), k(1, 1.1)] } },
  fadeOutLeftBig: { label: '向左飞出画外', dur: 1, tracks: { opacity: [k(0, 1), k(1, 0)], xF: [k(0, 0), k(1, -1.1)] } },
  fadeOutRightBig: { label: '向右飞出画外', dur: 1, tracks: { opacity: [k(0, 1), k(1, 0)], xF: [k(0, 0), k(1, 1.1)] } },
  fadeOutTopLeft: { label: '左上淡出', dur: 0.8, tracks: { opacity: [k(0, 1), k(1, 0)], x: [k(0, 0), k(1, -1)], y: [k(0, 0), k(1, -1)] } },
  fadeOutTopRight: { label: '右上淡出', dur: 0.8, tracks: { opacity: [k(0, 1), k(1, 0)], x: [k(0, 0), k(1, 1)], y: [k(0, 0), k(1, -1)] } },
  fadeOutBottomLeft: { label: '左下淡出', dur: 0.8, tracks: { opacity: [k(0, 1), k(1, 0)], x: [k(0, 0), k(1, -1)], y: [k(0, 0), k(1, 1)] } },
  fadeOutBottomRight: { label: '右下淡出', dur: 0.8, tracks: { opacity: [k(0, 1), k(1, 0)], x: [k(0, 0), k(1, 1)], y: [k(0, 0), k(1, 1)] } },
  backOutDown: { label: '后撤下落', dur: 1, tracks: { scale: [k(0, 1), k(0.2, 0.7)], opacity: [k(0, 1), k(0.2, 0.7), k(0.9, 0.7), k(1, 0)], yF: [k(0, 0), k(0.2, 0), k(1, 0.65)] } },
  backOutLeft: { label: '后撤左移', dur: 1, tracks: { scale: [k(0, 1), k(0.2, 0.7)], opacity: [k(0, 1), k(0.2, 0.7), k(0.9, 0.7), k(1, 0)], xF: [k(0, 0), k(0.2, 0), k(1, -1.1)] } },
  backOutRight: { label: '后撤右移', dur: 1, tracks: { scale: [k(0, 1), k(0.2, 0.7)], opacity: [k(0, 1), k(0.2, 0.7), k(0.9, 0.7), k(1, 0)], xF: [k(0, 0), k(0.2, 0), k(1, 1.1)] } },
  bounceOutDown: {
    label: '弹跳下落',
    dur: 1,
    tracks: { y: [k(0, 0), k(0.2, 0.1), k(0.4, -0.2), k(0.45, -0.2)], yF: [k(0, 0), k(0.45, 0), k(1, 1.1)], scaleY: [k(0, 1), k(0.2, 0.985), k(0.4, 0.9), k(0.45, 0.9), k(1, 3)], opacity: [k(0, 1), k(0.45, 1), k(1, 0)] }
  },
  bounceOutUp: {
    label: '弹跳上飞',
    dur: 1,
    tracks: { y: [k(0, 0), k(0.2, -0.1), k(0.4, 0.2), k(0.45, 0.2)], yF: [k(0, 0), k(0.45, 0), k(1, -1.1)], scaleY: [k(0, 1), k(0.2, 0.985), k(0.4, 0.9), k(0.45, 0.9), k(1, 3)], opacity: [k(0, 1), k(0.45, 1), k(1, 0)] }
  },
  bounceOutLeft: { label: '弹跳左飞', dur: 1, tracks: { x: [k(0, 0), k(0.2, 0.2)], xF: [k(0, 0), k(0.2, 0), k(1, -1.1)], scaleX: [k(0, 1), k(0.2, 0.9), k(1, 2)], opacity: [k(0, 1), k(0.2, 1), k(1, 0)] } },
  bounceOutRight: { label: '弹跳右飞', dur: 1, tracks: { x: [k(0, 0), k(0.2, -0.2)], xF: [k(0, 0), k(0.2, 0), k(1, 1.1)], scaleX: [k(0, 1), k(0.2, 0.9), k(1, 2)], opacity: [k(0, 1), k(0.2, 1), k(1, 0)] } },
  flipOutY: { label: '纵轴翻出', dur: 0.75, perspS: 0.37, tracks: { rotateY: [k(0, 0), k(0.3, -15), k(1, 90)], opacity: [k(0, 1), k(0.3, 1), k(1, 0)] } },
  lightSpeedOutLeft: { label: '光速左离', dur: 1, ease: 'css.easeIn', tracks: { x: [k(0, 0), k(1, -1)], skewX: [k(0, 0), k(1, -30)], opacity: [k(0, 1), k(1, 0)] } },
  lightSpeedOutRight: { label: '光速右离', dur: 1, ease: 'css.easeIn', tracks: { x: [k(0, 0), k(1, 1)], skewX: [k(0, 0), k(1, 30)], opacity: [k(0, 1), k(1, 0)] } },
  rotateOutDownLeft: { label: '左下旋出', dur: 1, origin: [0, 1], tracks: { rotate: [k(0, 0), k(1, 45)], opacity: [k(0, 1), k(1, 0)] } },
  rotateOutDownRight: { label: '右下旋出', dur: 1, origin: [1, 1], tracks: { rotate: [k(0, 0), k(1, -45)], opacity: [k(0, 1), k(1, 0)] } },
  rotateOutUpLeft: { label: '左上旋出', dur: 1, origin: [0, 1], tracks: { rotate: [k(0, 0), k(1, -45)], opacity: [k(0, 1), k(1, 0)] } },
  rotateOutUpRight: { label: '右上旋出', dur: 1, origin: [1, 1], tracks: { rotate: [k(0, 0), k(1, 90)], opacity: [k(0, 1), k(1, 0)] } },
  slideOutUp: { label: '向上滑出', dur: 0.8, tracks: { y: [k(0, 0), k(1, -1)], opacity: [k(0, 1), k(0.99, 1), k(1, 0)] } },
  slideOutLeft: { label: '向左滑出', dur: 0.8, tracks: { x: [k(0, 0), k(1, -1)], opacity: [k(0, 1), k(0.99, 1), k(1, 0)] } },
  slideOutRight: { label: '向右滑出', dur: 0.8, tracks: { x: [k(0, 0), k(1, 1)], opacity: [k(0, 1), k(0.99, 1), k(1, 0)] } },
  zoomOutDown: {
    label: '缩小下坠',
    dur: 1,
    origin: [0.5, 1],
    tracks: { opacity: [k(0, 1, 'zoom.in'), k(0.4, 1, 'zoom.out'), k(1, 0)], scale: [k(0, 1, 'zoom.in'), k(0.4, 0.475, 'zoom.out'), k(1, 0.1)], yS: [k(0, 0, 'zoom.in'), k(0.4, -0.026, 'zoom.out'), k(1, 0.185)] }
  },
  zoomOutUp: {
    label: '缩小上飞',
    dur: 1,
    origin: [0.5, 1],
    tracks: { opacity: [k(0, 1, 'zoom.in'), k(0.4, 1, 'zoom.out'), k(1, 0)], scale: [k(0, 1, 'zoom.in'), k(0.4, 0.475, 'zoom.out'), k(1, 0.1)], yS: [k(0, 0, 'zoom.in'), k(0.4, 0.026, 'zoom.out'), k(1, -0.185)] }
  },
  zoomOutLeft: {
    label: '缩小左飞',
    dur: 1,
    origin: [0, 0.5],
    tracks: { opacity: [k(0, 1), k(0.4, 1), k(1, 0)], scale: [k(0, 1), k(0.4, 0.475), k(1, 0.1)], xS: [k(0, 0), k(0.4, 0.018), k(1, -0.185)] }
  },
  zoomOutRight: {
    label: '缩小右飞',
    dur: 1,
    origin: [1, 0.5],
    tracks: { opacity: [k(0, 1), k(0.4, 1), k(1, 0)], scale: [k(0, 1), k(0.4, 0.475), k(1, 0.1)], xS: [k(0, 0), k(0.4, -0.018), k(1, 0.185)] }
  },
  hinge: {
    label: '合页脱落',
    dur: 2,
    ease: 'quad.inOut',
    origin: [0, 0],
    tracks: { rotate: [k(0, 0), k(0.2, 80), k(0.4, 60), k(0.6, 80), k(0.8, 60), k(1, 0)], yF: [k(0, 0), k(0.8, 0), k(1, 0.65)], opacity: [k(0, 1), k(0.8, 1), k(1, 0)] }
  },
  spinOutWindup: { label: '蓄力旋出', dur: 1, tracks: { rotate: [k(0, 0, 'quint.out'), k(0.2, -20, 'quart.out'), k(1, 360)], scale: [k(0, 1), k(0.2, 1), k(1, 0)], opacity: [k(0, 1), k(1, 0)] } },
  fold: {
    label: '折叠',
    dur: 0.8,
    tracks: {
      scaleX: [k(0, 1, 'quad.out'), k(0.3, 1, 'quad.inOut'), k(0.6, 0.4, 'quad.inOut'), k(1, 0.2)],
      scaleY: [k(0, 1, 'quad.out'), k(0.3, 0.4, 'quad.inOut'), k(0.6, 0.4, 'quad.inOut'), k(1, 0.2)],
      opacity: [k(0, 1), k(0.6, 1), k(1, 0)]
    }
  },
  tumbleOutUp: { label: '向上翻滚离场', dur: 0.5, ease: 'quad.inOut', origin: [0.5, 0], tracks: { y: [k(0, 0), k(1, -1)], rotateX: [k(0, 0), k(1, -180)], opacity: [k(0, 1), k(0.9, 1), k(1, 0)] } },
  puffOut: { label: '膨胀消散', dur: 1, tracks: { opacity: [k(0, 1), k(1, 0)], scale: [k(0, 1), k(1, 2)], blurS: [k(0, 0), k(1, 0.0019)] } },
  vanishOut: { label: '虚化消失', dur: 1, tracks: { opacity: [k(0, 1), k(1, 0)], scale: [k(0, 1), k(1, 2)], blurS: [k(0, 0), k(1, 0.019)] } },
  swashOut: { label: '花式缩出', dur: 1, tracks: { scale: [k(0, 1), k(0.8, 0.9), k(1, 0)], opacity: [k(0, 1), k(0.8, 1), k(1, 0)] } },
  holeOut: { label: '黑洞吸入', dur: 1, tracks: { scale: [k(0, 1), k(1, 0)], rotateY: [k(0, 0), k(1, 180)], opacity: [k(0, 1), k(1, 0)] } },
  bombLeftOut: { label: '向左炸飞', dur: 1, origin: [-1, 0.5], tracks: { rotate: [k(0, 0), k(0.5, -160)], opacity: [k(0, 1), k(0.5, 1), k(1, 0)], blurS: [k(0, 0), k(0.5, 0), k(1, 0.019)] } },
  bombRightOut: { label: '向右炸飞', dur: 1, origin: [2, 0.5], tracks: { rotate: [k(0, 0), k(0.5, 160)], opacity: [k(0, 1), k(0.5, 1), k(1, 0)], blurS: [k(0, 0), k(0.5, 0), k(1, 0.019)] } },
  softRemove: { label: '轻量移除', dur: 0.25, ease: 'css.easeOut', tracks: { opacity: [k(0, 1), k(1, 0)], scale: [k(0, 1), k(1, 0.98)] } },
  shrinkOut: { label: '缩小消失', dur: 0.4, ease: 'back.in(1.4)', tracks: { scale: [k(0, 1), k(1, 0)], opacity: [k(0, 1), k(0.7, 1, 'linear'), k(1, 0)] } },
  sinkOut: { label: '下沉淡出', dur: 0.45, ease: 'cubic.in', tracks: { yS: [k(0, 0), k(1, 0.045)], opacity: [k(0, 1), k(1, 0)], blurS: [k(0, 0), k(1, 0.006)] } }
}
for (const d of DIRS) {
  const s = sgn(d, false)
  const ax = axisOf(d)
  EXIT[`driveOut${d}`] = {
    label: `${EXIT_CN[d]}驶离`,
    dur: 1,
    tracks: { [ax.pos]: [k(0, 0, 'quart.out'), k(0.3, -0.028 * s, 'cubic.in'), k(1, 0.37 * s)], opacity: [k(0, 1), k(0.6, 1, 'css.ease'), k(1, 0)] }
  }
  EXIT[`swoopOut${d}`] = {
    label: `${EXIT_CN[d]}俯冲离场`,
    dur: 0.5,
    tracks: {
      [ax.pos]: [k(0, 0, 'quad.inOut'), k(0.4, -0.019 * s, 'css.ease'), k(0.6, 0, 'quad.inOut'), k(1, 0.55 * s)],
      [ax.sc]: [k(0, 1), k(0.4, 1), k(0.6, 1.2), k(1, 1.5)],
      opacity: [k(0, 1), k(0.4, 1), k(1, 0)]
    }
  }
  EXIT[`popOut${d}`] = {
    label: `${EXIT_CN[d]}弹出离场`,
    dur: 0.5,
    tracks: { scale: [k(0, 1, 'quad.out'), k(0.4, 1.08, 'quad.inOut'), k(1, 0.5)], [ax.pos]: [k(0, 0), k(0.4, 0), k(1, 0.093 * s)], opacity: [k(0, 1), k(0.4, 1), k(1, 0)] }
  }
  const pageOrigin: Record<Dir4, [number, number]> = { Down: [0, 1], Up: [0, 0], Left: [0, 0], Right: [1, 0] }
  EXIT[`pageFlip${d}`] = {
    label: `翻页离场（${d}）`,
    dur: 1,
    origin: pageOrigin[d],
    tracks: d === 'Left' || d === 'Right' ? { rotateY: [k(0, 0), k(1, d === 'Left' ? -180 : 180)], opacity: [k(0, 1), k(0.5, 1), k(0.51, 0)] } : { rotateX: [k(0, 0), k(1, d === 'Down' ? -180 : 180)], opacity: [k(0, 1), k(0.5, 1), k(0.51, 0)] }
  }
}
for (const d of ['Left', 'Right'] as const) {
  const s = d === 'Left' ? -1 : 1
  EXIT[`jumpOut${d}`] = {
    label: `${EXIT_CN[d]}跳出`,
    dur: 0.8,
    ease: 'quad.out',
    tracks: { scale: [k(0, 1), k(0.3, 0.9), k(0.7, 1.2), k(1, 0.5)], rotate: [k(0, 0), k(0.3, 5 * s), k(0.7, -10 * s), k(1, 90 * s)], opacity: [k(0, 1), k(0.7, 1), k(1, 0)] }
  }
  EXIT[`rollOutSpin${d}`] = {
    label: `${EXIT_CN[d]}旋滚离场`,
    dur: 0.9,
    tracks: { xS: [k(0, 0, 'quad.inOut'), k(0.4, -0.019 * s, 'css.ease'), k(1, 0.37 * s)], rotate: [k(0, 0), k(0.4, -20 * s), k(1, 445 * s)], opacity: [k(0, 1), k(0.4, 1), k(1, 0)] }
  }
}
for (const [key, v] of Object.entries(DOOR)) {
  EXIT[`doorOut${key}`] = { label: `${v.cn}关门离场`, dur: 1, ease: 'css.easeOut', origin: v.o, tracks: { rotate: [k(0, 0), k(1, v.r)], opacity: [k(0, 1), k(1, 0)] } }
}

// ── 编译与求值 ──────────────────────────────────────────────────────

interface CTrack {
  field: Field
  ts: number[]
  vs: number[]
  eases: EaseFn[]
}
interface CDef {
  def: Def
  tracks: CTrack[]
}
const compiled = new Map<string, CDef>()

function compile(key: string, def: Def): CDef {
  const hit = compiled.get(key)
  if (hit) return hit
  const tracks: CTrack[] = []
  for (const [field, keys] of Object.entries(def.tracks ?? {}) as Array<[Field, readonly K[]]>) {
    if (!keys?.length) continue
    const list = [...keys].sort((a, b) => a[0] - b[0])
    // CSS 规则：缺 0% / 100% 关键帧就补静止值
    if (list[0][0] > 0) list.unshift([0, REST[field]])
    if (list[list.length - 1][0] < 1) list.push([1, list[list.length - 1][1]])
    tracks.push({
      field,
      ts: list.map((q) => q[0]),
      vs: list.map((q) => q[1]),
      eases: list.map((q) => easeFn(q[2] ?? def.ease ?? 'css.ease'))
    })
  }
  const c = { def, tracks }
  compiled.set(key, c)
  return c
}

function sampleTrack(tr: CTrack, u: number): number {
  const { ts, vs, eases } = tr
  if (u <= ts[0]) return vs[0]
  const n = ts.length
  if (u >= ts[n - 1]) return vs[n - 1]
  let i = 0
  while (i < n - 2 && u >= ts[i + 1]) i += 1
  const span = ts[i + 1] - ts[i]
  if (span <= 1e-9) return vs[i + 1]
  const e = eases[i]((u - ts[i]) / span)
  return vs[i] + (vs[i + 1] - vs[i]) * e
}

function fromPose(p: Pose): MgPose {
  return { ...MG_IDENTITY, ...p }
}

function evalDef(key: string, def: Def, u: number, amp: number, frame: PoseFrame): MgPose {
  const c = compile(key, def)
  const out: MgPose = { ...MG_IDENTITY }
  const ew = frame.ew || 1
  const eh = frame.eh || 1
  const em = Math.min(ew, eh) || 1
  const uu = Math.max(0, Math.min(1, u))
  for (const tr of c.tracks) {
    const v = sampleTrack(tr, uu)
    switch (tr.field) {
      case 'x':
        out.x += v
        break
      case 'y':
        out.y += v
        break
      case 'xS':
        out.x += (v * frame.S) / ew
        break
      case 'yS':
        out.y += (v * frame.S) / eh
        break
      case 'xF':
        out.x += (v * frame.W) / ew
        break
      case 'yF':
        out.y += (v * frame.H) / eh
        break
      case 'scale':
        out.scaleX *= v
        out.scaleY *= v
        break
      case 'scaleX':
        out.scaleX *= v
        break
      case 'scaleY':
        out.scaleY *= v
        break
      case 'blurS':
        out.blur += (v * frame.S) / em
        break
      case 'zS':
        out.z += (v * frame.S) / em
        break
      default:
        ; (out as unknown as Record<string, number>)[tr.field] = v
    }
  }
  if (def.fn) Object.assign(out, def.fn(uu, amp))
  if (def.origin) {
    out.originX = def.origin[0] - 0.5
    out.originY = def.origin[1] - 0.5
  }
  if (c.tracks.some((t) => t.field === 'rotateX' || t.field === 'rotateY' || t.field === 'zS')) {
    out.perspective = ((def.perspS ?? 0.93) * frame.S) / em
  }
  return out
}

/** 强度缩放：v' = 静止 + k·(v − 静止)；缩放类 1 + k(s−1)；透明度默认不缩放 */
export function scalePose(p: MgPose, k: number, scaleOpacity = false): MgPose {
  const kk = Math.max(0, Math.min(3, k))
  if (Math.abs(kk - 1) < 1e-9) return p
  return {
    ...p,
    x: p.x * kk,
    y: p.y * kk,
    scaleX: 1 + kk * (p.scaleX - 1),
    scaleY: 1 + kk * (p.scaleY - 1),
    rotate: p.rotate * kk,
    skewX: p.skewX * kk,
    skewY: p.skewY * kk,
    blur: p.blur * kk,
    rotateX: p.rotateX * kk,
    rotateY: p.rotateY * kk,
    z: p.z * kk,
    letterSpacing: p.letterSpacing * kk,
    opacity: scaleOpacity ? 1 + kk * (p.opacity - 1) : p.opacity
  }
}

const FX_ENTER = new Set<string>(ENTRANCE_NAMES.filter((n) => n !== 'none'))
const FX_ATT = new Set<string>(ATTENTION_NAMES.filter((n) => n !== 'none'))
const FX_EXIT = new Set<string>(EXIT_NAMES.filter((n) => n !== 'none'))

/** 入场姿态：u=1 为静止 */
export function enterPoseAt(name: string, u: number, intensity = 1, frame: PoseFrame = DEFAULT_FRAME): MgPose {
  const n = resolvePose('enter', name)
  if (!n) return { ...MG_IDENTITY }
  const p = FX_ENTER.has(n) ? fromPose(entrancePose(n, Math.max(0, Math.min(1, u)))) : evalDef(`e:${n}`, ENTER[n], u, intensity, frame)
  return scalePose(p, intensity)
}

/** 强调循环：u = 循环相位 0..1，两端静止 */
export function attentionPoseAt(name: string, u: number, amp = 1, frame: PoseFrame = DEFAULT_FRAME): MgPose {
  const n = resolvePose('attention', name)
  if (!n) return { ...MG_IDENTITY }
  const uu = ((u % 1) + 1) % 1
  if (FX_ATT.has(n)) return scalePose(fromPose(attentionPose(n, uu)), amp)
  const def = ATT[n]
  return def.fn && !def.tracks ? evalDef(`a:${n}`, def, uu, amp, frame) : scalePose(evalDef(`a:${n}`, def, uu, 1, frame), amp)
}

/** 出场姿态：u=0 为静止，u=1 不可见或出画 */
export function exitPoseAt(name: string, u: number, intensity = 1, frame: PoseFrame = DEFAULT_FRAME): MgPose {
  const n = resolvePose('exit', name)
  if (!n) return { ...MG_IDENTITY }
  const p = FX_EXIT.has(n) ? fromPose(exitPose(n, Math.max(0, Math.min(1, u)))) : evalDef(`x:${n}`, EXIT[n], u, intensity, frame)
  return scalePose(p, intensity)
}

/** 两个姿态叠加：位移 / 旋转 / 斜切 / 模糊 / 深度相加，缩放 / 透明度相乘 */
export function combineMgPose(a: MgPose, b: MgPose): MgPose {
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
    blur: a.blur + b.blur,
    rotateX: a.rotateX + b.rotateX,
    rotateY: a.rotateY + b.rotateY,
    z: a.z + b.z,
    perspective: a.perspective || b.perspective,
    letterSpacing: a.letterSpacing + b.letterSpacing,
    backface: a.backface ?? b.backface
  }
}

// ── 目录 / 校验 ─────────────────────────────────────────────────────

type Kind = 'enter' | 'attention' | 'exit'
const DOC_FX: Record<Kind, string> = {
  enter: 'animate.css entrance (legacy library, tuned)',
  attention: 'animate.css-style attention loop (plays during hold)',
  exit: 'animate.css exit'
}

function catalogOf(kind: Kind): Record<string, { label: string; doc: string; dur: number }> {
  const out: Record<string, { label: string; doc: string; dur: number }> = {}
  const fxNames = kind === 'enter' ? FX_ENTER : kind === 'attention' ? FX_ATT : FX_EXIT
  const fxDur = kind === 'enter' ? 0.7 : kind === 'attention' ? 1.4 : 0.45
  for (const n of fxNames) out[n] = { label: POSE_LABELS[n] ?? n, doc: DOC_FX[kind], dur: fxDur }
  const table = kind === 'enter' ? ENTER : kind === 'attention' ? ATT : EXIT
  for (const [n, d] of Object.entries(table)) out[n] = { label: d.label, doc: d.doc ?? `${d.label}（${d.dur}s）`, dur: d.dur }
  return out
}

/** 全部预设（中文名 + 给 AI 的说明 + 推荐时长秒） */
export const POSE_CATALOG: Record<Kind, Record<string, { label: string; doc: string; dur: number }>> = {
  enter: catalogOf('enter'),
  attention: catalogOf('attention'),
  exit: catalogOf('exit')
}

const lower = new Map<string, Map<string, string>>()
function resolvePose(kind: Kind, name: string): string | null {
  const cat = POSE_CATALOG[kind]
  if (cat[name]) return name
  let m = lower.get(kind)
  if (!m) {
    m = new Map(Object.keys(cat).map((n) => [n.toLowerCase(), n]))
    lower.set(kind, m)
  }
  return m.get(String(name).toLowerCase()) ?? null
}

function nearest(input: string, names: string[], count = 5): string[] {
  const a = input.toLowerCase()
  const dist = (b0: string): number => {
    const b = b0.toLowerCase()
    const row = Array.from({ length: b.length + 1 }, (_, j) => j)
    for (let i = 1; i <= a.length; i += 1) {
      let prev = row[0]
      row[0] = i
      for (let j = 1; j <= b.length; j += 1) {
        const tmp = row[j]
        row[j] = Math.min(row[j] + 1, row[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1))
        prev = tmp
      }
    }
    return row[b.length]
  }
  return [...names].sort((x, y) => dist(x) - dist(y)).slice(0, count)
}

/** 预设名校验：认不出时给最接近的名字 */
export function poseIssue(kind: Kind, name: string): string | null {
  if (resolvePose(kind, name)) return null
  const cn = kind === 'enter' ? '入场' : kind === 'attention' ? '循环强调' : '出场'
  return `${cn}预设「${name}」不存在；最接近：${nearest(String(name), Object.keys(POSE_CATALOG[kind])).join(' / ')}`
}

export function poseKindOf(name: string): Kind | null {
  if (resolvePose('enter', name)) return 'enter'
  if (resolvePose('exit', name)) return 'exit'
  if (resolvePose('attention', name)) return 'attention'
  return null
}

// ── 可组合入场 / 出场（animxyz） ─────────────────────────────────────

export interface XyzSpec {
  /** 1 = 从透明开始；true 同 1 */
  fade?: number | boolean
  /** 位移（unit 默认 E = 元件尺寸；S = 画面短边） */
  x?: number
  y?: number
  z?: number
  rotate?: number
  rotateX?: number
  rotateY?: number
  scale?: number
  scaleX?: number
  scaleY?: number
  skewX?: number
  skewY?: number
  /** 模糊（画面短边比例） */
  blur?: number
  origin?: string | readonly [number, number]
  perspective?: number
  ease?: EaseSpec
  dur?: number
  unit?: 'E' | 'S'
}

const ORIGINS: Record<string, [number, number]> = {
  center: [0.5, 0.5],
  top: [0.5, 0],
  bottom: [0.5, 1],
  left: [0, 0.5],
  right: [1, 0.5],
  'top-left': [0, 0],
  'top-right': [1, 0],
  'bottom-left': [0, 1],
  'bottom-right': [1, 1]
}

const xyzCache = new Map<string, XyzSpec>()

/** 解析 animxyz 词串：`fade up-3 small rotate-right-25% ease-out-back` */
export function parseXyz(src: string): { spec: XyzSpec; unknown: string[] } {
  const spec: XyzSpec = {}
  const unknown: string[] = []
  const T = 0.0093 // 10px@1080 一级
  for (const tok of String(src).trim().toLowerCase().split(/\s+/).filter(Boolean)) {
    if (tok.startsWith('ease')) {
      if (easeCheck(tok) === null) spec.ease = tok
      else unknown.push(tok)
      continue
    }
    const m = /^([a-z-]+?)(?:-(\d+(?:\.\d+)?)(%)?)?$/.exec(tok)
    if (!m) {
      unknown.push(tok)
      continue
    }
    const base = m[1]
    const n = m[2] !== undefined ? Number(m[2]) : undefined
    const pct = Boolean(m[3])
    const move = (): number => (n === undefined ? 0.0185 * 3.3 : pct ? n / 100 : n * T * 3.3)
    const turn = (): number => (n === undefined ? 90 : pct ? (n / 100) * 360 : n * 10)
    const sc = (big: boolean): number => (n === undefined ? (big ? 1.5 : 0.5) : big ? 1 + n * 0.025 : 1 - n * 0.025)
    const skew = (): number => (n === undefined ? 30 : n * 10)
    switch (base) {
      case 'fade':
        spec.fade = n === undefined ? 1 : pct ? n / 100 : Math.min(1, n * 0.25)
        break
      case 'up':
        spec.y = move()
        break
      case 'down':
        spec.y = -move()
        break
      case 'left':
        spec.x = -move()
        break
      case 'right':
        spec.x = move()
        break
      case 'front':
        spec.z = move()
        break
      case 'back':
        spec.z = -move()
        break
      case 'small':
        spec.scale = sc(false)
        break
      case 'big':
        spec.scale = sc(true)
        break
      case 'narrow':
        spec.scaleX = sc(false)
        break
      case 'wide':
        spec.scaleX = sc(true)
        break
      case 'short':
        spec.scaleY = sc(false)
        break
      case 'tall':
        spec.scaleY = sc(true)
        break
      case 'rotate-left':
        spec.rotate = -turn()
        break
      case 'rotate-right':
        spec.rotate = turn()
        break
      case 'flip-up':
        spec.rotateX = turn()
        break
      case 'flip-down':
        spec.rotateX = -turn()
        break
      case 'flip-left':
        spec.rotateY = -turn()
        break
      case 'flip-right':
        spec.rotateY = turn()
        break
      case 'skew-left':
        spec.skewX = skew()
        break
      case 'skew-right':
        spec.skewX = -skew()
        break
      case 'skew-up':
        spec.skewY = -skew()
        break
      case 'skew-down':
        spec.skewY = skew()
        break
      case 'blur':
        spec.blur = n === undefined ? 0.01 : n * 0.0046
        break
      case 'perspective':
        spec.perspective = n === undefined ? 0.93 : n * 0.093
        break
      case 'duration':
        if (n !== undefined) spec.dur = n * 0.1
        break
      default:
        if (base.startsWith('origin-') && ORIGINS[base.slice(7)]) spec.origin = base.slice(7)
        else if (base === 'origin' && n === undefined) spec.origin = 'center'
        else unknown.push(tok)
    }
  }
  return { spec, unknown }
}

/**
 * animxyz 式组合姿态：dir 'in' 从 from 状态缓到静止；'out' 同一 from 状态、时间反向（出场的 ease-in 看起来像 ease-out）。
 * spec 可以是对象，也可以是词串。
 */
export function xyzPose(spec: XyzSpec | string, u: number, dir: 'in' | 'out', frame: PoseFrame = DEFAULT_FRAME): MgPose {
  let s: XyzSpec
  if (typeof spec === 'string') {
    let hit = xyzCache.get(spec)
    if (!hit) {
      hit = parseXyz(spec).spec
      if (xyzCache.size > 256) xyzCache.clear()
      xyzCache.set(spec, hit)
    }
    s = hit
  } else s = spec
  const e = easeFn(s.ease ?? (dir === 'in' ? 'css.ease' : 'css.ease'))
  const uu = Math.max(0, Math.min(1, u))
  // w = 离开静止的程度
  const w = dir === 'in' ? 1 - e(uu) : 1 - e(1 - uu)
  const ew = frame.ew || 1
  const eh = frame.eh || 1
  const em = Math.min(ew, eh) || 1
  const toE = (v: number | undefined, axis: 'x' | 'y'): number => {
    if (!v) return 0
    if (s.unit === 'S') return (v * frame.S) / (axis === 'x' ? ew : eh)
    return v
  }
  const fade = s.fade === true ? 1 : typeof s.fade === 'number' ? s.fade : 0
  const origin = typeof s.origin === 'string' ? ORIGINS[s.origin] : s.origin
  const pose: MgPose = {
    ...MG_IDENTITY,
    x: toE(s.x, 'x') * w,
    y: toE(s.y, 'y') * w,
    z: ((s.z ?? 0) * (s.unit === 'S' ? frame.S / em : 1)) * w,
    rotate: (s.rotate ?? 0) * w,
    rotateX: (s.rotateX ?? 0) * w,
    rotateY: (s.rotateY ?? 0) * w,
    scaleX: 1 + ((s.scale ?? 1) * (s.scaleX ?? 1) - 1) * w,
    scaleY: 1 + ((s.scale ?? 1) * (s.scaleY ?? 1) - 1) * w,
    skewX: (s.skewX ?? 0) * w,
    skewY: (s.skewY ?? 0) * w,
    blur: (((s.blur ?? 0) * frame.S) / em) * w,
    opacity: 1 - fade * w,
    perspective: ((s.perspective ?? 0.93) * frame.S) / em
  }
  if (origin) {
    pose.originX = origin[0] - 0.5
    pose.originY = origin[1] - 0.5
  }
  return pose
}

// ── 施加到 ctx ───────────────────────────────────────────────────────

/**
 * 把姿态施加到 ctx（调用前原点应在元件中心；w/h = 元件尺寸 px）。
 * 2.5D 退化：rotateX/rotateY 余弦压缩 + 梯形斜切，z 按透视整体缩放；背面隐藏时返回 false。
 */
export function applyMgPose(ctx: CanvasRenderingContext2D, pose: MgPose, w: number, h: number): boolean {
  if (pose.opacity <= 0.002) return false
  const rx = (pose.rotateX * Math.PI) / 180
  const ry = (pose.rotateY * Math.PI) / 180
  const cx = Math.cos(rx)
  const cy = Math.cos(ry)
  if (pose.backface === 'hidden' && (cx < 0 || cy < 0)) return false
  let zs = 1
  if (pose.z) {
    const P = pose.perspective > 0 ? pose.perspective : 3
    if (P - pose.z <= 0.01) return false
    zs = P / (P - pose.z)
  }
  const sx = (pose.scaleX || 0.0001) * cy * zs
  const sy = (pose.scaleY || 0.0001) * cx * zs
  const skx = pose.skewX + (pose.rotateX ? 0.15 * Math.sin(rx) * (180 / Math.PI) : 0)
  const sky = pose.skewY + (pose.rotateY ? 0.15 * Math.sin(ry) * (180 / Math.PI) : 0)
  ctx.globalAlpha *= Math.min(1, Math.max(0, pose.opacity))
  ctx.translate(pose.x * w, pose.y * h)
  const ox = pose.originX * w
  const oy = pose.originY * h
  if (ox || oy) ctx.translate(ox, oy)
  if (pose.rotate) ctx.rotate((pose.rotate * Math.PI) / 180)
  if (skx || sky) ctx.transform(1, Math.tan((sky * Math.PI) / 180), Math.tan((skx * Math.PI) / 180), 1, 0, 0)
  if (Math.abs(sx - 1) > 1e-9 || Math.abs(sy - 1) > 1e-9) ctx.scale(Math.abs(sx) < 1e-4 ? 1e-4 * Math.sign(sx || 1) : sx, Math.abs(sy) < 1e-4 ? 1e-4 * Math.sign(sy || 1) : sy)
  if (ox || oy) ctx.translate(-ox, -oy)
  if (pose.blur > 0.001) {
    const px = pose.blur * Math.min(Math.abs(w), Math.abs(h))
    if (px > 0.3) ctx.filter = `blur(${px.toFixed(2)}px)`
  }
  return true
}
