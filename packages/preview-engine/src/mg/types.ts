/**
 * MG 工具箱共享类型。
 *
 * 单位约定（所有 mg 模块一致）：
 * - 内部计算一律用**像素 + 弧度**；DSL（MotionDoc）里位置是画面比例、长度是短边 S 的比例、角度是度，
 *   由解释器换算后再调用这里的函数。
 * - 形状 / 弧 / 放射类的角度：0° = 12 点钟、顺时针（d3 / Chart.js / mo.js 惯例），canvas 角 = θ − 90°。
 * - 一切绘制都是 (p, params) 的纯函数：随机只用 random.ts 的 rand(seed,i,k)，缓存只按结构键（不按时间）。
 */

export interface Pt {
  x: number
  y: number
}

export interface Box {
  x: number
  y: number
  w: number
  h: number
}

/** 规范化路径段：只有直线 L 与三次贝塞尔 C（Q/T/A/H/V 解析时都转成这两种） */
export type Seg = { k: 'L'; p0: Pt; p1: Pt } | { k: 'C'; p0: Pt; c1: Pt; c2: Pt; p1: Pt }

export interface SubPath {
  segs: Seg[]
  closed: boolean
}

export interface PathData {
  subs: SubPath[]
  fillRule?: 'nonzero' | 'evenodd'
}

/** 沿路径取样：位置 + 切线角（弧度） */
export interface PathSample {
  x: number
  y: number
  angle: number
}

/** 可按弧长取样的路径（path.ts 的 measurePath 返回它的超集） */
export interface PathSampler {
  /** 总长（px） */
  length: number
  /** s = 弧长（px），超出两端时沿端点切线外推 */
  at(s: number): PathSample
}

/** 画一帧时的环境（mg 各模块的绘制函数共用） */
export interface MgEnv {
  /** 画面宽高（px） */
  w: number
  h: number
  /** 短边 min(w,h) */
  S: number
  /** 片段进度 0..1 */
  p: number
  /** 片段内秒数 = p·clipSec */
  t: number
  clipSec: number
  seed: number
  /** 帧率（抽帧 / 量化抖动用），默认 30 */
  fps?: number
}

export type Ctx2D = CanvasRenderingContext2D
