/**
 * 方块人的表演：每帧算一次姿势和表情。
 *
 * 几层叠起来：
 * 1. 待机：呼吸、轻微晃动（重心左右换）、眨眼（2–5 秒一次，偶尔连眨两下）、视线小幅游移；
 * 2. 表情：目标参数表，按时间常数平滑过渡（不会一下跳过去）；
 * 3. 说话：音量 → 张嘴（快张慢合），高频占比 → 嘴宽（「i / s」咧开、「o / u」收圆）；
 *    说话时头跟着重音轻点、偶尔带一下手（「自动动作」开着时）；
 * 4. 手势：挥手、点头、托腮…… 每个是一段带淡入淡出的关键动作，叠在上面。
 */
import type { BlockEmotion, BlockGesture } from './types'
import { REST_POSE, type ArmPose, type BodyPose } from './avatar'
import { NEUTRAL_FACE, type FaceParams } from './face'

type EmotionTarget = Partial<FaceParams> & { headPitch?: number; headRoll?: number; bounce?: number }
const EMOTIONS: Record<BlockEmotion, EmotionTarget> = {
  neutral: { smile: 0.15 },
  happy: { smile: 0.85, browY: 0.25, eyeSmile: 0.3, blush: 0.15 },
  laugh: { smile: 1, browY: 0.4, eyeSmile: 1, mouthOpen: 0.35, blush: 0.35, bounce: 1, headPitch: -0.08 },
  sad: { smile: -0.7, browY: 0.15, browTilt: 0.9, eyeL: 0.7, eyeR: 0.7, gazeY: 0.4, headPitch: 0.12 },
  surprised: { smile: 0, browY: 1, eyeL: 1.28, eyeR: 1.28, mouthOpen: 0.32, mouthWide: -0.45, headPitch: -0.06 },
  angry: { smile: -0.45, browY: -0.45, browTilt: -1, eyeL: 0.82, eyeR: 0.82, headPitch: 0.05 },
  think: { smile: 0, browY: 0.3, browTilt: 0.25, gazeX: 0.6, gazeY: -0.6, headRoll: 0.1 },
  shy: { smile: 0.5, blush: 1, gazeY: 0.55, gazeX: -0.35, eyeL: 0.8, eyeR: 0.8, headRoll: -0.1, headPitch: 0.08 }
}

/** 手势时长（秒） */
const GESTURE_SEC: Record<BlockGesture | 'beat' | 'present', number> = {
  wave: 2.2,
  nod: 1.0,
  shake: 1.3,
  think: 2.8,
  cheer: 1.9,
  shrug: 1.5,
  point: 1.8,
  bow: 1.9,
  clap: 1.9,
  heart: 2.4,
  beat: 0.95,
  present: 1.9
}
/** 手势顺带的表情 */
const GESTURE_EMOTION: Partial<Record<BlockGesture, BlockEmotion>> = { wave: 'happy', cheer: 'laugh', think: 'think', heart: 'happy', clap: 'happy', shrug: 'neutral' }

const clamp = (v: number, a: number, b: number): number => Math.max(a, Math.min(b, v))
const smoothstep = (x: number): number => {
  const t = clamp(x, 0, 1)
  return t * t * (3 - 2 * t)
}
/** 淡入 a 秒、淡出 b 秒的包络（p 是 0..1 的进度，dur 总时长） */
const env = (p: number, dur: number, a = 0.3, b = 0.35): number => Math.min(smoothstep((p * dur) / a), smoothstep(((1 - p) * dur) / b))
/** 便宜的平滑噪声（几个正弦叠起来） */
const noise = (t: number, seed: number): number => Math.sin(t * 0.61 + seed) * 0.5 + Math.sin(t * 1.37 + seed * 2.1) * 0.3 + Math.sin(t * 2.71 + seed * 3.7) * 0.2

type ActiveGesture = { name: BlockGesture | 'beat' | 'present'; start: number; side: 1 | -1 }

export class Performer {
  private t = 0
  private face: FaceParams = { ...NEUTRAL_FACE }
  private emotion: BlockEmotion = 'neutral'
  private emotionUntil = 0
  private gestures: ActiveGesture[] = []
  private nextBlink = 2
  private blinkStart = -1
  private doubleBlink = false
  private gaze = { x: 0, y: 0, tx: 0, ty: 0, next: 1 }
  private level = 0
  private open = 0
  private wide = 0
  private talkTime = 0
  private silentTime = 10
  private nextBeat = 2
  private nodKick = 0
  private lastLevel = 0
  /** 口型幅度 */
  mouthScale = 0.55
  autoActions = true
  idleSway = true
  /**
   * 重音点头的幅度（1 = 直播默认）。点头是音量一跳就猛点一下再慢慢回：直播麦克风里重音少，看着像在强调；
   * 角色主播的合成配音几乎每个字都「跳」一下，一秒点三五下，头一直在抖 —— 那边设成 0，自己按句子点头
   */
  accentNod = 1
  /** 宣传屏在哪（null = 没开）：胸前举着时双手一直托着屏幕，手上的手势不做 */
  screenAt: 'overhead' | 'chest' | 'side' | 'wall' | null = null
  private nextGlance = 6
  private glanceStart = -10

  setEmotion(name: BlockEmotion, holdSec = 0): void {
    this.emotion = name
    this.emotionUntil = holdSec > 0 ? this.t + holdSec : 0
  }

  /** 换视频了：指一下屏幕 / 看一眼 */
  present(): void {
    if (!this.screenAt || this.screenAt === 'wall') return
    if (this.screenAt === 'chest') this.glanceStart = this.t
    else this.gesture('present')
  }

  gesture(name: BlockGesture | 'beat' | 'present'): void {
    if (this.screenAt === 'chest' && name !== 'nod' && name !== 'shake' && name !== 'bow') {
      // 双手举着屏幕：手上的动作改成点头 / 看一眼屏幕
      if (name !== 'beat') this.glanceStart = this.t
      return
    }
    // 同一只手上的手势别叠：新的顶掉旧的（点头 / 摇头只动头，可以和手上的叠）
    const headOnly = name === 'nod' || name === 'shake'
    this.gestures = this.gestures.filter((g) => (headOnly ? g.name !== 'nod' && g.name !== 'shake' : g.name === 'nod' || g.name === 'shake'))
    this.gestures.push({ name, start: this.t, side: Math.random() < 0.5 ? 1 : -1 })
    const emo = name !== 'beat' && name !== 'present' ? GESTURE_EMOTION[name] : undefined
    if (emo && (this.emotion === 'neutral' || this.emotionUntil)) this.setEmotion(emo, GESTURE_SEC[name] + 0.8)
  }

  /** 这一帧的说话音量（0..1）与高频占比（0..1，越大越「咧」） */
  setVoice(level: number, bright: number): void {
    this.level = clamp(level, 0, 1)
    this.wide += (clamp((bright - 0.32) * 2.4, -0.7, 0.9) - this.wide) * 0.25
  }

  get speaking(): boolean {
    return this.talkTime > 0.15
  }

  update(dt: number): { pose: BodyPose; face: FaceParams } {
    this.t += dt
    const t = this.t
    if (this.emotionUntil && t > this.emotionUntil) {
      this.emotion = 'neutral'
      this.emotionUntil = 0
    }
    const target = EMOTIONS[this.emotion]

    // ── 说话 ──
    const lv = this.level
    if (lv > 0.06) {
      this.talkTime += dt
      this.silentTime = 0
    } else {
      this.silentTime += dt
      if (this.silentTime > 0.35) this.talkTime = 0
    }
    // 快张（约 30ms）慢合（约 90ms）
    const want = lv
    const k = want > this.open ? 1 - Math.exp(-dt / 0.03) : 1 - Math.exp(-dt / 0.09)
    this.open += (want - this.open) * k
    // 重音（音量突然上来）→ 头轻轻点一下
    if (lv - this.lastLevel > 0.22 && this.talkTime > 0.2) this.nodKick = Math.min(1, this.nodKick + 0.6)
    this.lastLevel = lv
    this.nodKick *= Math.exp(-dt / 0.18)
    // 说着话偶尔带一下手
    if (this.autoActions && this.talkTime > 1.2 && t > this.nextBeat && !this.gestures.some((g) => g.name !== 'nod' && g.name !== 'shake')) {
      this.gesture('beat')
      this.nextBeat = t + 2.2 + Math.random() * 3
    }

    // ── 眨眼 ──
    if (t > this.nextBlink && this.blinkStart < 0) {
      this.blinkStart = t
      this.doubleBlink = Math.random() < 0.18
    }
    let blink = 0
    if (this.blinkStart >= 0) {
      const bt = t - this.blinkStart
      const one = (x: number): number => (x < 0.06 ? x / 0.06 : x < 0.14 ? 1 - (x - 0.06) / 0.08 : 0)
      blink = Math.max(one(bt), this.doubleBlink ? one(bt - 0.2) : 0)
      if (bt > (this.doubleBlink ? 0.36 : 0.16)) {
        this.blinkStart = -1
        this.nextBlink = t + 2 + Math.random() * 3.2
      }
    }

    // ── 视线游移 ──
    if (t > this.gaze.next) {
      const talking = this.speaking
      this.gaze.tx = (Math.random() - 0.5) * (talking ? 0.35 : 0.9)
      this.gaze.ty = (Math.random() - 0.5) * (talking ? 0.25 : 0.5)
      this.gaze.next = t + (talking ? 1.4 : 0.8) + Math.random() * 2.2
    }
    this.gaze.x += (this.gaze.tx - this.gaze.x) * (1 - Math.exp(-dt / 0.06))
    this.gaze.y += (this.gaze.ty - this.gaze.y) * (1 - Math.exp(-dt / 0.06))

    // ── 表情平滑 ──
    const f = this.face
    const ease = 1 - Math.exp(-dt / 0.18)
    const keys = Object.keys(NEUTRAL_FACE) as Array<keyof FaceParams>
    for (const key of keys) {
      if (key === 'gazeX' || key === 'gazeY' || key === 'mouthOpen' || key === 'mouthWide') continue
      const goal = (target[key] ?? NEUTRAL_FACE[key]) as number
      f[key] += (goal - f[key]) * ease
    }
    const baseOpen = target.mouthOpen ?? 0
    const ms = this.mouthScale
    const out: FaceParams = {
      ...f,
      eyeL: f.eyeL * (1 - blink),
      eyeR: f.eyeR * (1 - blink),
      gazeX: clamp(this.gaze.x + (target.gazeX ?? 0), -1, 1),
      gazeY: clamp(this.gaze.y + (target.gazeY ?? 0), -1, 1),
      mouthOpen: clamp(baseOpen + this.open * 1.05 * ms, 0, 1),
      mouthWide: clamp((target.mouthWide ?? 0) + this.wide * Math.min(1, 0.3 + ms) * (this.open > 0.05 ? 1 : 0.3), -1, 1)
    }

    // ── 姿势 ──
    const p: BodyPose = { ...REST_POSE, armR: { ...REST_POSE.armR }, armL: { ...REST_POSE.armL } }
    const breath = Math.sin(t * Math.PI * 2 * 0.24)
    p.breath = breath
    p.rootY = breath * 0.004
    if (this.idleSway) {
      p.rootYaw = noise(t * 0.5, 1) * 0.07
      p.hipsRoll = noise(t * 0.35, 4) * 0.015
      p.torsoRoll = noise(t * 0.4, 7) * 0.02
    }
    p.headYaw = noise(t * 0.6, 2) * 0.08 + this.gaze.x * 0.06
    p.headPitch =
      noise(t * 0.5, 3) * 0.04 + (target.headPitch ?? 0) + this.nodKick * 0.09 * this.accentNod + (this.speaking ? Math.sin(t * 5.3) * 0.015 * lv * this.accentNod : 0)
    p.headRoll = noise(t * 0.45, 5) * 0.035 + (target.headRoll ?? 0)
    p.armR.out = 0.07 + breath * 0.01
    p.armL.out = 0.07 + breath * 0.01
    p.armR.raise = noise(t * 0.3, 8) * 0.03
    p.armL.raise = noise(t * 0.3, 9) * 0.03
    if (target.bounce) p.rootY += Math.abs(Math.sin(t * 9)) * 0.02 * target.bounce
    // 胸前举着屏幕：双手托着下沿
    if (this.screenAt === 'chest') {
      p.armR = { raise: 0.98 + breath * 0.01, out: -0.2, twist: 0.1 }
      p.armL = { raise: 0.98 + breath * 0.01, out: -0.2, twist: 0.1 }
    }
    // 不说话时隔一会儿看一眼屏幕（头顶的往上看、身旁的往旁边看、胸前的低头看）
    if (this.screenAt && this.screenAt !== 'wall' && !this.speaking && t > this.nextGlance && t - this.glanceStart > 4) {
      this.glanceStart = t
      this.nextGlance = t + 7 + Math.random() * 6
    }
    const gl = this.screenAt && this.screenAt !== 'wall' ? env(Math.min(1, (t - this.glanceStart) / 1.6), 1.6, 0.35, 0.45) * (t - this.glanceStart < 1.6 ? 1 : 0) : 0
    if (gl > 0) {
      if (this.screenAt === 'overhead') {
        p.headPitch += -0.3 * gl
        out.gazeY = out.gazeY * (1 - gl) - 0.95 * gl
      } else if (this.screenAt === 'side') {
        p.headYaw += 0.5 * gl
        out.gazeX = out.gazeX * (1 - gl) + 0.95 * gl
      } else {
        p.headPitch += 0.32 * gl
        out.gazeY = out.gazeY * (1 - gl) + 0.9 * gl
      }
    }

    // ── 手势 ──
    this.gestures = this.gestures.filter((g) => t - g.start < GESTURE_SEC[g.name])
    for (const g of this.gestures) {
      const dur = GESTURE_SEC[g.name]
      const pr = (t - g.start) / dur
      const e = env(pr, dur)
      const lt = t - g.start
      applyGesture(g, p, out, pr, lt, e, this.screenAt)
    }
    return { pose: p, face: out }
  }
}

const mixArm = (a: ArmPose, goal: Partial<ArmPose>, w: number): void => {
  if (goal.raise !== undefined) a.raise += (goal.raise - a.raise) * w
  if (goal.out !== undefined) a.out += (goal.out - a.out) * w
  if (goal.twist !== undefined) a.twist += (goal.twist - a.twist) * w
}

function applyGesture(g: ActiveGesture, p: BodyPose, f: FaceParams, pr: number, lt: number, e: number, screenAt: Performer['screenAt']): void {
  switch (g.name) {
    case 'wave': {
      mixArm(p.armR, { raise: 0.25, out: 2.55 + Math.sin(lt * Math.PI * 2 * 2.1) * 0.28, twist: 0.2 }, e)
      p.headRoll += 0.08 * e
      p.torsoRoll += -0.03 * e
      break
    }
    case 'nod': {
      p.headPitch += 0.22 * Math.max(0, Math.sin(pr * Math.PI * 3)) * e
      break
    }
    case 'shake': {
      p.headYaw += 0.32 * Math.sin(pr * Math.PI * 2 * 2.5) * e
      break
    }
    case 'think': {
      // 手停在下巴前面（再高就挡眼睛了）
      mixArm(p.armR, { raise: 1.62, out: -0.6, twist: 0.3 }, e)
      mixArm(p.armL, { raise: 0.75, out: -0.25 }, e * 0.8)
      p.headRoll += 0.12 * e
      p.headPitch += -0.06 * e
      f.gazeY = f.gazeY * (1 - e) - 0.5 * e
      f.gazeX = f.gazeX * (1 - e) + 0.5 * e
      break
    }
    case 'cheer': {
      const b = Math.sin(lt * Math.PI * 2 * 1.6)
      mixArm(p.armR, { raise: 0.3, out: 2.75 + b * 0.12 }, e)
      mixArm(p.armL, { raise: 0.3, out: 2.75 - b * 0.12 }, e)
      p.rootY += Math.max(0, b) * 0.035 * e
      break
    }
    case 'shrug': {
      mixArm(p.armR, { raise: 0.75, out: 0.62, twist: -0.5 }, e)
      mixArm(p.armL, { raise: 0.75, out: 0.62, twist: -0.5 }, e)
      p.headRoll += 0.16 * e
      f.browY += 0.5 * e
      f.smile += (-0.1 - f.smile) * e * 0.5
      break
    }
    case 'point': {
      mixArm(p.armR, { raise: 1.45, out: 0.18 }, e)
      p.headYaw += -0.12 * e
      break
    }
    case 'bow': {
      p.torsoPitch += 0.5 * Math.sin(Math.min(1, pr * 1.15) * Math.PI) * e
      mixArm(p.armR, { raise: 0.15, out: -0.05 }, e)
      mixArm(p.armL, { raise: 0.15, out: -0.05 }, e)
      break
    }
    case 'clap': {
      const c = Math.abs(Math.sin(lt * Math.PI * 3.2))
      mixArm(p.armR, { raise: 1.25, out: -0.32 + c * 0.32 }, e)
      mixArm(p.armL, { raise: 1.25, out: -0.32 + c * 0.32 }, e)
      break
    }
    case 'heart': {
      // 两手从两侧举过头顶、手在头顶上合拢（往前抬会挡脸）
      mixArm(p.armR, { raise: 0.12, out: 3.35 }, e)
      mixArm(p.armL, { raise: 0.12, out: 3.35 }, e)
      p.headRoll += 0.1 * e
      f.blush = Math.max(f.blush, 0.7 * e)
      break
    }
    case 'present': {
      // 指屏幕：头顶的 → 右手从侧面斜举往上指、抬头看；身旁的 → 左手（画面右边）伸向屏幕、转头看
      if (screenAt === 'side') {
        mixArm(p.armL, { raise: 0.55, out: 1.15, twist: -0.4 }, e)
        p.headYaw += 0.42 * e
        f.gazeX = f.gazeX * (1 - e) + 0.9 * e
      } else {
        mixArm(p.armR, { raise: 0.35, out: 2.35, twist: 0.2 }, e)
        p.headPitch += -0.26 * e
        f.gazeY = f.gazeY * (1 - e) - 0.9 * e
      }
      f.smile = Math.max(f.smile, 0.6 * e)
      break
    }
    case 'beat': {
      // 说话时带一下：一只手往前一摆
      const arm = g.side > 0 ? p.armL : p.armR
      mixArm(arm, { raise: 0.55 + Math.sin(pr * Math.PI) * 0.25, out: 0.2, twist: -0.3 }, e)
      break
    }
  }
}
