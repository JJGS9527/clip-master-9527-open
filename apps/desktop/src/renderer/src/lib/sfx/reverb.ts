/**
 * 算法混响：8 路反馈延迟网络（FDN）+ 输入扩散。
 *
 * - 每条线按「T60 秒衰减 60dB」算自己的反馈增益，所以混响时长不随房间大小漂；
 * - Householder 反馈矩阵（能量守恒、各线充分混合），尾巴平滑不「颤」；
 * - 每条线里一个一阶低通做高频阻尼（真实房间高频衰得更快）；
 * - 左右声道取不同符号组合的线，天然去相关（有宽度、不发闷）；
 * - 延迟线长度用互质的毫秒数，避免梳状共振。
 * 全部确定性，同一输入永远同一条尾巴。
 */
import { Allpass, OnePole, SR, clamp } from './dsp'

const BASE_MS = [29.7, 37.1, 41.1, 43.7, 53.3, 59.9, 67.7, 73.1]
const SIGN_L = [1, -1, 1, -1, 1, -1, 1, -1]
const SIGN_R = [1, 1, -1, -1, 1, 1, -1, -1]

export type ReverbOptions = {
  /** 房间大小 0..1（延迟线整体伸缩） */
  size: number
  /** 混响时长（秒，T60） */
  decay: number
  /** 高频阻尼 0..1（越大越暗） */
  damp: number
  /** 预延迟（秒） */
  predelay: number
}

export class Fdn {
  private readonly lines: Float32Array[]
  private readonly pos: Int32Array
  private readonly len: Int32Array
  private readonly fb: Float32Array
  private readonly lp: OnePole[]
  private readonly diffusers: Allpass[]
  private readonly pre: Float32Array
  private preIdx = 0
  private readonly state = new Float32Array(8)

  constructor(options: ReverbOptions) {
    const size = clamp(options.size, 0, 1)
    const scaleLen = 0.35 + size * 1.35
    const decay = clamp(options.decay, 0.1, 20)
    this.len = new Int32Array(8)
    this.pos = new Int32Array(8)
    this.fb = new Float32Array(8)
    this.lines = []
    this.lp = []
    const dampHz = 18000 * Math.pow(0.05, clamp(options.damp, 0, 1))
    for (let i = 0; i < 8; i += 1) {
      const n = Math.max(32, Math.round((BASE_MS[i] * scaleLen * SR) / 1000))
      this.len[i] = n
      this.lines.push(new Float32Array(n))
      // 每绕一圈要掉 60*n/(T60*SR) dB
      this.fb[i] = Math.pow(10, (-3 * n) / (decay * SR))
      this.lp.push(new OnePole(dampHz))
    }
    const d = (ms: number): number => Math.round((ms * (0.6 + size * 0.8) * SR) / 1000)
    this.diffusers = [new Allpass(d(4.77), 0.62), new Allpass(d(3.59), 0.62), new Allpass(d(12.73), 0.55), new Allpass(d(9.31), 0.55)]
    this.pre = new Float32Array(Math.max(1, Math.round(clamp(options.predelay, 0, 0.25) * SR)))
  }

  /** 输入一对干声样本，返回湿声 [l, r] 写进 out */
  process(inL: number, inR: number, out: Float32Array): void {
    // 预延迟
    let x = (inL + inR) * 0.5
    if (this.pre.length > 1) {
      const delayed = this.pre[this.preIdx]
      this.pre[this.preIdx] = x
      this.preIdx = (this.preIdx + 1) % this.pre.length
      x = delayed
    }
    for (const ap of this.diffusers) x = ap.process(x)

    // 读出各线的末端
    const s = this.state
    let sum = 0
    for (let i = 0; i < 8; i += 1) {
      const v = this.lines[i][this.pos[i]]
      s[i] = v
      sum += v
    }
    // Householder：y = v - 2/N * Σv
    const h = sum * 0.25
    let outL = 0
    let outR = 0
    for (let i = 0; i < 8; i += 1) {
      outL += s[i] * SIGN_L[i]
      outR += s[i] * SIGN_R[i]
      const back = (s[i] - h) * this.fb[i]
      const damped = this.lp[i].lowpass(back)
      const inject = x * (i % 2 === 0 ? 0.35 : -0.35)
      this.lines[i][this.pos[i]] = damped + inject
      this.pos[i] += 1
      if (this.pos[i] >= this.len[i]) this.pos[i] = 0
    }
    out[0] = outL * 0.3
    out[1] = outR * 0.3
  }
}
