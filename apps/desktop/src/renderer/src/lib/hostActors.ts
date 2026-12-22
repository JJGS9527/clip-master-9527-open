/**
 * 角色主播的两种角色：一帧一帧照着表演规划（hostPerformance.ts）画成透明底的画面。
 *
 * - 水果：3D合成里的水果角色（preview-engine 的 renderFruitHostFrame，共用 3D合成那个 WebGL 渲染器）。
 *   每帧把张嘴 / 嘴宽 / 表情 / 手势 / 点头转头算成角色参数传进去；眨眼、呼吸、待机晃动是角色自己带的（按 key 固定，每次一样）。
 * - 方块人：内置方块模型（blockActor/avatar.ts）和表演（blockActor/motion.ts 的 Performer），自己开一个 WebGL 渲染器离屏画。
 *   Performer 按 dt 一步步走（不看墙上时间），里面的随机数换成固定种子，同一段配音每次出的动作一样。
 *
 * 两种都给出：脸在画面里的框（0..1，写进 clip.face，按人脸取景的剪辑风格用它）、脚在哪（画影子用）。
 */
import * as THREE from 'three'
import { disposeFruitHost, fruitHostCamera, renderFruitHostFrame, type CharacterFruit } from '@kb/preview-engine'
import type { CharacterHostId, CharacterHostShot, StorybookHostId } from '../../../shared/characterHost'
import type { BlockEmotion, BlockGesture } from '../blockActor/types'
import { BlockAvatar } from '../blockActor/avatar'
import { Performer } from '../blockActor/motion'
import { presetSkin } from '../blockActor/skin'
import { cueEnvelope, wobble, type HostCue, type HostEmotion, type HostGesture, type HostPlan } from './hostPerformance'

export type HostBox = { x: number; y: number; w: number; h: number }

export interface HostActor {
  /** 脸的框（0..1，左上角起） */
  readonly face: HostBox
  /** 脚底中心和身体宽度（0..1）；出画了是 null */
  readonly feet: { x: number; y: number; w: number } | null
  /** 身子本身（不算手）被画面左右边切掉了（特写） */
  readonly sidesCut: boolean
  /** 画第 f 帧（透明底，out 先清空）。false = 这一帧没画出来（3D 渲染暂时不可用，等一下重试） */
  draw(f: number, out: CanvasRenderingContext2D): boolean
  dispose(): void
}

export type HostActorOptions = {
  width: number
  height: number
  shot: CharacterHostShot
  /** 左右偏移（占画面宽度，-0.35..0.35） */
  offsetX: number
  /** 口型幅度（1 = 正常） */
  mouth: number
  plan: HostPlan
  /** 方块人自定义皮肤（64×64 的 Minecraft 皮肤画布） */
  skin?: HTMLCanvasElement | null
}

const clamp = (v: number, a: number, b: number): number => Math.max(a, Math.min(b, v))

/** 这一帧在做的手势（同时有几个取最强的那个）和它的分量 */
function activeGesture(cues: HostCue[], t: number): { cue: HostCue; e: number } | null {
  let best: { cue: HostCue; e: number } | null = null
  for (const c of cues) {
    if (!c.gesture || t <= c.start || t >= c.end) continue
    const e = cueEnvelope(c, t) * clamp(c.weight, 0, 1.2)
    if (!best || e > best.e) best = { cue: c, e }
  }
  return best
}

// ── 水果 ──

const FRUIT_EMOTION: Record<HostEmotion, Record<string, number>> = {
  neutral: {},
  happy: { happy: 60 },
  laugh: { happy: 92 },
  // 不带「期待」（sparkle）：它会让整个身子原地一颠一颠
  surprised: { surprise: 45 },
  think: { puzzled: 50 },
  sad: { sad: 55 },
  shy: { shy: 65 },
  angry: { angry: 45 },
  proud: { smug: 55 },
  love: { love: 60, happy: 40 },
  worry: { sweat: 70 }
}

/** 水果角色自己有的手势；没有的用相近的换（点头 / 摇头 / 鞠躬不做：水果没有脖子，整只转起来像在抖） */
const FRUIT_GESTURE: Partial<Record<HostGesture, { gesture: string; amount: number; extra?: Record<string, number> }>> = {
  wave: { gesture: 'wave', amount: 1 },
  point: { gesture: 'point', amount: 1 },
  present: { gesture: 'present', amount: 0.85 },
  think: { gesture: 'think', amount: 1 },
  cheer: { gesture: 'cheer', amount: 1 },
  clap: { gesture: 'clap', amount: 1 },
  shrug: { gesture: 'present', amount: 0.55, extra: { puzzled: 35 } },
  heart: { gesture: 'cheer', amount: 0.8, extra: { love: 45 } }
}

class FruitActor implements HostActor {
  readonly face: HostBox
  readonly feet: { x: number; y: number; w: number } | null
  readonly sidesCut: boolean
  private readonly camera: ReturnType<typeof fruitHostCamera>
  private readonly key: string
  /** 上一帧手势 / 歪头朝哪边（帧是按顺序画的） */
  private side: 'left' | 'right' | null = null

  constructor(
    private readonly fruit: CharacterFruit,
    private readonly opts: HostActorOptions
  ) {
    // 水果一律拍全身、离远一点：整只连手都在画面里，剪辑风格把它装进小窗时也看得见全身（不按半身 / 特写切脸）
    this.camera = fruitHostCamera(fruit, 'full', opts.width, opts.height, opts.offsetX)
    this.face = this.camera.face
    this.sidesCut = this.camera.sidesCut
    const f = this.camera.feet
    this.feet = f.y > 0 && f.y < 1.02 ? f : null
    this.key = `host-${fruit}-${Date.now().toString(36)}`
  }

  private paramsAt(f: number): Record<string, string | number | boolean> {
    const { plan, mouth } = this.opts
    const t = f / plan.fps
    const open = clamp((plan.mouthOpen[f] ?? 0) * mouth, 0, 100)
    const em: Record<string, number> = { happy: plan.baseHappy * 100 }
    const add = (table: Record<string, number>, w: number): void => {
      for (const [k, v] of Object.entries(table)) em[k] = Math.max(em[k] ?? 0, v * w)
    }
    for (const c of plan.cues) {
      if (!c.emotion || t <= c.start || t >= c.end) continue
      add(FRUIT_EMOTION[c.emotion], cueEnvelope(c, t, 0.25, 0.35) * clamp(c.weight, 0, 1.2))
    }
    // 说话时把会撑开嘴的表情压一压（不然嘴合不上，口型看不出来）
    if (open > 8) for (const k of ['surprise', 'shock', 'puzzled']) if (em[k]) em[k] = (em[k] as number) * 0.6
    let gesture = 'idle'
    let amount = 0
    let side: 'left' | 'right' = 'right'
    // 水果没有脖子、不点头：身子只在原地慢慢轻轻摇（左右歪一点、转一点，几秒一个来回），不跟着说话一下一下动
    const rotX = 0
    const rotY = 3 * wobble(t * 0.22, 1.3)
    let rotZ = 2 * wobble(t * 0.3, 2.7)
    const lift = 0
    const g = activeGesture(plan.cues, t)
    if (g) {
      const map = g.cue.gesture ? FRUIT_GESTURE[g.cue.gesture] : undefined
      if (map) {
        gesture = map.gesture
        amount = 100 * map.amount * g.e
        side = g.cue.side ?? 'right'
        if (map.extra) add(map.extra, g.e)
        // 欢呼只举手，不原地蹦（蹦起来整只一上一下，看着在抖）；托腮想时身子慢慢歪过去一点
        if (map.gesture === 'think') rotZ += 3 * g.e
      }
      // 点头 / 摇头 / 鞠躬：水果不做（整只转起来就是在抖），这几个手势什么都不动
    }
    // 歪头、别开身子这些表情按「哪一边」歪（托腮想歪 10°）：表情还在的时候不换边，不然一帧里整只从一边甩到另一边
    const leaning = ['puzzled', 'smug', 'shy', 'disgust', 'cute'].some((k) => (em[k] ?? 0) > 3)
    if (leaning && this.side) side = this.side
    else this.side = side
    return {
      mouthOpen: Math.round(open * 10) / 10,
      mouthWidth: Math.round(clamp(plan.mouthWidth[f] ?? 100, 30, 200)),
      smile: Math.round(15 + plan.baseHappy * 35),
      gesture,
      gestureAmount: Math.round(amount),
      gestureSide: side,
      rotationX: rotX,
      rotationY: rotY,
      rotationZ: rotZ,
      positionY: lift,
      lookX: 9 * wobble(t * 0.5, 3.1),
      lookY: 5 * wobble(t * 0.45, 4.2),
      // 待机呼吸（身子一伸一缩）减一点：主播占满画面，100% 的呼吸看着像身子一鼓一鼓
      idle: 65,
      autoBlink: true,
      ...Object.fromEntries(Object.entries(em).map(([k, v]) => [k, Math.round(v)]))
    }
  }

  draw(f: number, out: CanvasRenderingContext2D): boolean {
    return renderFruitHostFrame(out, this.fruit, this.paramsAt(f), f, this.opts.plan.fps, this.camera, this.key)
  }

  dispose(): void {
    disposeFruitHost(this.key)
  }
}

// ── 方块人 ──

const BLOCK_EMOTION: Record<HostEmotion, BlockEmotion> = {
  neutral: 'neutral',
  happy: 'happy',
  laugh: 'laugh',
  surprised: 'surprised',
  think: 'think',
  sad: 'sad',
  shy: 'shy',
  angry: 'angry',
  proud: 'happy',
  love: 'happy',
  worry: 'sad'
}
/** present（摊手讲）方块人没有：用说话时那一下「带手」 */
const BLOCK_GESTURE: Record<HostGesture, BlockGesture | 'beat'> = {
  wave: 'wave',
  point: 'point',
  present: 'beat',
  think: 'think',
  cheer: 'cheer',
  clap: 'clap',
  nod: 'nod',
  shake: 'shake',
  shrug: 'shrug',
  bow: 'bow',
  heart: 'heart'
}

/** 固定种子的随机数（mulberry32） */
function seeded(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

class BlockActor implements HostActor {
  readonly face: HostBox
  readonly feet: { x: number; y: number; w: number } | null
  /** 方块人按真人取景（不量整只的范围），用不到 */
  readonly sidesCut = false
  private readonly gl: HTMLCanvasElement
  private readonly renderer: THREE.WebGLRenderer
  private readonly scene = new THREE.Scene()
  private readonly camera: THREE.PerspectiveCamera
  private readonly avatar: BlockAvatar
  private readonly performer = new Performer()
  private readonly random = seeded(9527)
  private stepped = -1
  private fired = new Set<HostCue>()

  constructor(
    preset: 'female' | 'male',
    private readonly opts: HostActorOptions
  ) {
    const { width, height } = opts
    this.gl = document.createElement('canvas')
    this.gl.width = width
    this.gl.height = height
    this.renderer = new THREE.WebGLRenderer({ canvas: this.gl, antialias: true, alpha: true, premultipliedAlpha: true, preserveDrawingBuffer: true })
    this.renderer.setPixelRatio(1)
    this.renderer.setSize(width, height, false)
    this.renderer.outputColorSpace = THREE.SRGBColorSpace
    this.renderer.setClearColor(0x000000, 0)
    // 灯光使用三点布光
    this.scene.add(new THREE.HemisphereLight(0xffffff, 0x8a8f9a, 1.35))
    const key = new THREE.DirectionalLight(0xffffff, 1.7)
    key.position.set(-1.6, 3.2, 3.4)
    this.scene.add(key)
    const fill = new THREE.DirectionalLight(0xdfe8ff, 0.55)
    fill.position.set(2.5, 1.2, 2)
    this.scene.add(fill)
    const rim = new THREE.DirectionalLight(0xffffff, 0.6)
    rim.position.set(0, 2.5, -3)
    this.scene.add(rim)
    this.avatar = new BlockAvatar(opts.skin ?? presetSkin(preset), false, preset, Boolean(opts.skin))
    this.scene.add(this.avatar.root)
    this.performer.mouthScale = 0.6 * opts.mouth
    this.performer.autoActions = true
    this.performer.idleSway = true
    // 合成配音每个字都是一个「重音」：不按音量点头（一秒点三五下，头在抖），改成每句开头缓缓点一下（见 stepTo）
    this.performer.accentNod = 0
    // 取景（和直播窗口的景别一样：全身 / 半身 / 特写，四周留 4%）
    this.camera = new THREE.PerspectiveCamera(28, width / height, 0.05, 50)
    const box = opts.shot === 'full' ? { y0: -0.15, y1: 2.3, w: 1.5 } : opts.shot === 'close' ? { y0: 1.3, y1: 2.12, w: 0.7 } : { y0: 0.72, y1: 2.18, w: 1.25 }
    const tan = Math.tan(THREE.MathUtils.degToRad(14))
    const aspect = width / height
    const hNeed = (box.y1 - box.y0) / 0.92
    const y0 = box.y0 - hNeed * 0.04
    const y1 = box.y1 + hNeed * 0.04
    const d = Math.max((y1 - y0) / 2 / tan, (box.w * 1.08) / 2 / (tan * aspect))
    // 竖屏：宽度先装满（上下空出来很多），头放在画面 38% 高的地方，下面留给字幕
    const halfH = d * tan
    const cy = aspect < 0.9 && opts.shot !== 'close' ? 1.75 - (0.5 - 0.38) * 2 * halfH : (y0 + y1) / 2
    const cx = -clamp(opts.offsetX, -0.35, 0.35) * 2 * halfH * aspect
    this.camera.position.set(cx, cy + 0.06, d)
    this.camera.lookAt(cx, cy, 0)
    this.camera.updateProjectionMatrix()
    this.camera.updateMatrixWorld(true)
    // 脸 = 头的正面（头 8×8 像素 = 0.5 个单位，脖子在 1.5 高处）
    const proj = (x: number, y: number, z: number): { x: number; y: number } => {
      const v = new THREE.Vector3(x, y, z).project(this.camera)
      return { x: (v.x + 1) / 2, y: (1 - v.y) / 2 }
    }
    const a = proj(-0.25, 2.0, 0.25)
    const b = proj(0.25, 1.5, 0.25)
    this.face = { x: clamp(a.x, 0, 1), y: clamp(a.y, 0, 1), w: clamp(b.x, 0, 1) - clamp(a.x, 0, 1), h: clamp(b.y, 0, 1) - clamp(a.y, 0, 1) }
    const foot = proj(0, 0, 0)
    const footR = proj(0.35, 0, 0)
    this.feet = foot.y < 1.02 ? { x: foot.x, y: foot.y, w: Math.abs(footR.x - foot.x) * 2 } : null
  }

  /** 表演往前走到第 f 帧（只能往前；dt 固定，随机数换成固定种子） */
  private stepTo(f: number): void {
    const { plan } = this.opts
    const dt = 1 / plan.fps
    const orig = Math.random
    Math.random = this.random
    try {
      while (this.stepped < f) {
        const i = this.stepped + 1
        const t = i / plan.fps
        for (const c of plan.cues) {
          if (this.fired.has(c) || c.start > t) continue
          this.fired.add(c)
          if (c.emotion) this.performer.setEmotion(BLOCK_EMOTION[c.emotion], Math.max(0.6, c.end - c.start))
          if (c.gesture) this.performer.gesture(BLOCK_GESTURE[c.gesture])
        }
        this.performer.setVoice(plan.voice.level[i] ?? 0, plan.voice.bright[i] ?? 0.3)
        const { pose, face } = this.performer.update(i === 0 ? 0 : dt)
        // 句首轻轻点一下头（0.8 秒一个来回、两头缓，约 2°）
        for (const s of plan.sentences) {
          const k = t - s.start
          if (k > 0 && k < 0.8) pose.headPitch += 0.035 * Math.sin((Math.PI * k) / 0.8) ** 2
        }
        this.avatar.setPose(pose)
        this.avatar.setFace(face)
        this.stepped = i
      }
    } finally {
      Math.random = orig
    }
  }

  draw(f: number, out: CanvasRenderingContext2D): boolean {
    this.stepTo(f)
    this.renderer.render(this.scene, this.camera)
    out.clearRect(0, 0, out.canvas.width, out.canvas.height)
    out.drawImage(this.gl, 0, 0)
    return true
  }

  dispose(): void {
    this.scene.remove(this.avatar.root)
    this.avatar.dispose()
    this.renderer.dispose()
    this.renderer.forceContextLoss()
  }
}

export function createHostActor(id: Exclude<CharacterHostId, StorybookHostId>, opts: HostActorOptions): HostActor {
  if (id === 'block-female' || id === 'block-male') return new BlockActor(id === 'block-male' ? 'male' : 'female', opts)
  return new FruitActor(id, opts)
}
