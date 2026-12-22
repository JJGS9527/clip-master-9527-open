/**
 * 骨骼角色（rig 节点）这一帧的姿态：纯函数，不碰 three.js（渲染在 rig.ts）。
 *
 * 动作和表情都写成「时间轴」字符串，一段一个：`0 idle | 2.6 fallBack | 4.1 flail`（秒是片段里的时间，名字是动画名）。
 * 换动作时前后两段交叉淡入淡出（fade 秒）；表情按时间直接换（表情贴图是画出来的，不插值），另外自动眨眼、说话时嘴一张一合。
 * 动画名先在文件自带的动画里找（不分大小写、包含就算，「Armature|Walk」找 walk 也行），找不到用内置角色的那套。
 */
import type { Scene3dNode } from '@kb/project-schema'
import { KID_GAIT } from './kidGait'
import { boolOf, colorOf, numAt, strOf } from './evaluate'
import { XIAOJU_COLORS, XIAOJU_FILE, xiaojuFaceAt, type XiaojuFace } from './xiaoju'

export const RIG_DEFAULTS = {
  file: 'builtin:toon-kid',
  actions: 'idle',
  speed: 100,
  autoTravel: true,
  fade: 0.25,
  expressions: 'neutral',
  talk: 0,
  blink: true,
  hat: true,
  hair: true,
  mustache: false,
  skinColor: '#f6ead6',
  shirtColor: '#4f7fbf',
  pantsColor: '#6b4a2f',
  hatColor: '#b08b52',
  hatBandColor: '#5e3f27',
  hairColor: '#4a3426',
  bootColor: '#5b3b24',
  gloveColor: '#ffffff',
  limbColor: '#2a211c'
} as const

export type RigClipWeight = { name: string; time: number; weight: number }

export type RigPose = {
  /** 这一帧在播的动画（一般一段；换动作那 fade 秒里两段混着） */
  clips: RigClipWeight[]
  travel?: { x: number; z: number }
  xiaoju?: XiaojuFace
  kidOutfit?: string
  expression: string
  /** 嘴张开多少（0..1，说话 / 口型关键帧） */
  mouth: number
  /** 有台词时，包括停顿在内，嘴形由口型控制。 */
  mouthDriven: boolean
  /** 眼睛闭上多少（0..1，自动眨眼） */
  blink: number
  /** 部件名 → 颜色（内置角色的皮肤、衣服、裤子…；带骨骼的模型文件里同名材质也认） */
  colors: Record<string, string>
  hat: boolean
  hair: boolean
  mustache: boolean
  /** 秒（片段内）：表情贴图里的小动画（汗珠、眼泪往下流）用 */
  time: number
}

export type RigCue = { at: number; name: string }

/** 「0 idle | 2.6 fallBack」→ 按时间排好的几段；没写秒的当 0 秒 */
export function parseRigCues(raw: string): RigCue[] {
  const out: RigCue[] = []
  for (const piece of raw.split(/[|｜;\n]+/)) {
    const text = piece.trim()
    if (!text) continue
    // 秒数后的 s 必须是独立单位，不能吞掉 sad、scared、sleepy 等名字的首字母。
    const m = /^(-?\d+(?:\.\d+)?)\s*(?:s(?=[\s:：,，])|秒)?\s*[:：,，]?\s*(.+)$/.exec(text)
    if (m) out.push({ at: Math.max(0, Number(m[1])), name: (m[2] as string).trim() })
    else out.push({ at: 0, name: text })
  }
  out.sort((a, b) => a.at - b.at)
  return out
}

/** 这一刻的那一段（和它的上一段） */
function cueAt(cues: RigCue[], t: number): { k: number; cur: RigCue | null; prev: RigCue | null } {
  let k = -1
  for (let i = 0; i < cues.length; i += 1) if ((cues[i] as RigCue).at <= t + 1e-6) k = i
  if (k < 0 && cues.length) k = 0
  return { k, cur: k >= 0 ? (cues[k] as RigCue) : null, prev: k > 0 ? (cues[k - 1] as RigCue) : null }
}

function hash(n: number): number {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453
  return x - Math.floor(x)
}

/** 自动眨眼：大约每 3 秒一次（间隔有点随机），闭眼 0.14 秒 */
function blinkAt(t: number, seed: number): number {
  let start = 0.6 + hash(seed) * 1.5
  for (let i = 0; i < 400 && start <= t; i += 1) {
    const d = t - start
    if (d < 0.14) return Math.sin((d / 0.14) * Math.PI)
    start += 2.4 + hash(seed + i * 7.3) * 1.8
  }
  return 0
}

/** 说话：音节一张一合（不对口型时用；对口型用「张嘴」关键帧） */
function talkAt(t: number, amount: number): number {
  if (amount <= 0) return 0
  const syll = Math.abs(Math.sin(t * 12.6)) * (0.55 + 0.45 * Math.sin(t * 4.1 + 1.3))
  const pause = Math.sin(t * 1.7) > 0.82 ? 0.2 : 1
  return Math.max(0, Math.min(1, syll * pause * amount))
}

// 绝对帧求值，拖动播放头和倒序导出不积累历史状态。有手排水平路径时只读里程，不重复叠加位移。
function kidTravel(node: Scene3dNode, actions: RigCue[], clips: RigClipWeight[], frame: number, fps: number) {
  const keyed = (key: string): boolean => {
    const p = node.params?.[key]
    return !!p && typeof p === 'object' && Array.isArray(p.keys) && p.keys.length > 0
  }
  const path = keyed('positionX') || keyed('positionZ')
  const varying = keyed('scale') || (!path && (keyed('speed') || keyed('rotationY')))
  const offset = { x: 0, z: 0 }
  const active = cueAt(actions, frame / fps).k
  for (let i = path ? Math.max(0, active - 1) : 0; i <= active; i++) {
    const cue = actions[i] as RigCue
    const mode = cue.name.toLowerCase()
    if (mode !== 'walk' && mode !== 'run') continue
    const gait = KID_GAIT[mode]
    const start = Math.round(cue.at * fps)
    const end = Math.min(frame, Math.round((actions[i + 1]?.at ?? Infinity) * fps))
    let time = 0
    // 静态朝向 / 速度一段只算一次。按路径拐点分段；朝向与行进方向相反时，脚步也按后退处理。
    const cuts = new Set<number>([end])
    if (path) for (const key of ['positionX', 'positionZ']) {
      const p = node.params?.[key]
      if (p && typeof p === 'object' && Array.isArray(p.keys)) {
        for (const k of p.keys) if (k.frame > start && k.frame < end) cuts.add(k.frame)
      }
    }
    if (varying) for (let f = start + 1; f < end; f++) cuts.add(f)
    let a = start
    for (const b of [...cuts].sort((l, r) => l - r)) {
      if (b <= a) continue
      const mid = (a + b) / 2
      const stride = gait.stride * Math.max(0, numAt(node, 'scale', mid, 100) / 100)
      if (path) {
        const delta = (key: string): number => numAt(node, key, b, 0) - numAt(node, key, a, 0)
        const dx = delta('positionX'), dz = delta('positionZ')
        const length = Math.hypot(dx, dz)
        const yaw = numAt(node, 'rotationY', mid, 0) * Math.PI / 180
        const back = dx * Math.sin(yaw) + dz * Math.cos(yaw) < -0.65 * length
        if (stride > 0) time += (back ? -length : length) * gait.duration / stride
      } else {
        const dt = (b - a) / fps * Math.max(0, numAt(node, 'speed', mid, 100) / 100)
        const angle = numAt(node, 'rotationY', mid, 0) * Math.PI / 180
        offset.x += Math.sin(angle) * dt * stride / gait.duration
        offset.z += Math.cos(angle) * dt * stride / gait.duration
        time += dt
      }
      a = b
    }
    const clip = clips[active - i]
    if (clip) clip.time = time
  }
  return offset
}

export function rigPoseAt(node: Scene3dNode, frame: number, fps = 30): RigPose {
  const D = RIG_DEFAULTS
  const t = frame / Math.max(1, fps)
  const speed = Math.max(0, numAt(node, 'speed', frame, D.speed) / 100)
  const fade = Math.max(0, Math.min(2, numAt(node, 'fade', frame, D.fade)))
  const actions = parseRigCues(strOf(node, 'actions', D.actions))
  const { cur, prev } = cueAt(actions, t)
  const clips: RigClipWeight[] = []
  if (cur) {
    const since = Math.max(0, t - cur.at)
    const w = prev && fade > 0 && since < fade ? since / fade : 1
    clips.push({ name: cur.name, time: since * speed, weight: w })
    if (prev && w < 1) clips.push({ name: prev.name, time: Math.max(0, t - prev.at) * speed, weight: 1 - w })
  }
  const kid = (strOf(node, 'file', D.file).trim() || D.file) === D.file
  const travel = kid && boolOf(node, 'autoTravel', D.autoTravel) ? kidTravel(node, actions, clips, frame, Math.max(1, fps)) : undefined
  const exprs = parseRigCues(strOf(node, 'expressions', D.expressions))
  const expression = cueAt(exprs, t).cur?.name ?? 'neutral'
  const seed = node.id.split('').reduce((a, ch) => a + ch.charCodeAt(0), 0)
  const jaw = node.params?.mouthOpen
  const keyed = !!jaw && typeof jaw === 'object' && Array.isArray(jaw.keys) && jaw.keys.length > 0
  const talk = numAt(node, 'talk', frame, D.talk) / 100
  const mouthKey = numAt(node, 'mouthOpen', frame, 0) / 100
  const mouth = Math.max(0, Math.min(1, keyed ? mouthKey : Math.max(mouthKey, talkAt(t, talk))))
  const colors: Record<string, string> = {
    skin: colorOf(node, 'skinColor', D.skinColor),
    shirt: colorOf(node, 'shirtColor', D.shirtColor),
    pants: colorOf(node, 'pantsColor', D.pantsColor),
    hat: colorOf(node, 'hatColor', D.hatColor),
    hatBand: colorOf(node, 'hatBandColor', D.hatBandColor),
    hair: colorOf(node, 'hairColor', D.hairColor),
    boot: colorOf(node, 'bootColor', D.bootColor),
    glove: colorOf(node, 'gloveColor', D.gloveColor),
    limb: colorOf(node, 'limbColor', D.limbColor)
  }
  const ju = strOf(node, 'file', '').trim() === XIAOJU_FILE
  const xiaoju = ju ? xiaojuFaceAt((key, base) => numAt(node, key, frame, base), boolOf(node, 'juPin', true)) : undefined
  return {
    clips,
    ...(travel ? { travel } : {}),
    ...(xiaoju ? { xiaoju } : {}),
    ...(strOf(node, 'file', D.file) === D.file ? { kidOutfit: strOf(node, 'kidOutfit', 'plain') } : {}),
    expression,
    mouth,
    mouthDriven: keyed || talk > 0 || typeof jaw === 'number',
    blink: boolOf(node, 'blink', D.blink) ? blinkAt(t, seed) : 0,
    colors: ju ? Object.fromEntries(XIAOJU_COLORS.map(([role,, base]) => [role, colorOf(node, 'ju_' + role, base)])) : colors,
    hat: boolOf(node, 'hat', D.hat),
    hair: boolOf(node, 'hair', D.hair),
    mustache: boolOf(node, 'mustache', D.mustache),
    time: t
  }
}
