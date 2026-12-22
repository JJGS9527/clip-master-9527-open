/**
 * 3D合成的卡通水果角色（橘子 / 苹果 / 草莓）：水果身体 + 表情（眼睛、眉毛、嘴、腮红…）+ 两只球形小手，没有腿，走路、移动都靠跳。
 *
 * 纯函数（不碰 three.js）：节点参数 + 片段内帧号 → 一棵对象树（组套着一块块模型）。几何体是程序生成的内置模型
 * （characterModel.ts，形状和尺寸在 characterShape.ts），渲染、视口、投影、景深都走模型那一套。
 * 动作全按时间算（同一帧永远同一个姿态，预览和导出一致）：
 * - 跳着走：位置照常打关键帧，角色把路线按「每跳时长」切成一跳一跳 —— 蹲、起跳、空中赶路、落地压扁，
 *   每一跳落在路线上那一刻的位置；不动的时候站着呼吸
 * - 表情：开心、满足、惊讶、震惊、难过、大哭、生气、暴怒、害怕、惊恐、嫌弃、晕、爱心眼、星星眼、期待、害羞、困、尴尬、得意、坏笑、调皮、无语，
 *   还有一批 Q 版的：晕乎乎、呆住、瞪眼、叉叉眼、放空、卖萌、斜眼、眯眼笑、豆眼张嘴、豆眼微笑、竖条眼、小豆眼、小虎牙，
 *   一批照参考图做的：惬意、嘿嘿、憧憬、嘲笑、吓呆、慌张、怒瞪，
 *   再一批：委屈、不爽、馋、大笑、笑哭、泪崩、飞吻、眨眼、吐舌头、气鼓鼓、想吐、疑惑、咬牙忍、尬笑，
 *   每种 0..100 能混着用、能打关键帧过渡；嘴角、张嘴、嘴宽、睁眼、视线单独调；自动眨眼
 * - 说话：「说话」打关键帧（0..100），嘴按音节一张一合；要跟口播对上，属性面板「按口播生成嘴型」把嘴型烘焙成
 *   「张嘴」「嘴宽」两条关键帧（desktop 的 lib/characterLipsync.ts）
 * - 手势：自然 / 挥手 / 指向 / 摊手 / 欢呼 / 托腮 / 鼓掌，「手势幅度」打关键帧过渡；有的表情自己会带手（大哭揉脸、害羞对手指…）
 *
 * 坐标：角色自己的局部坐标（毫米，没乘节点缩放），原点在脚底（身体最低点），Y 朝上，正脸朝 +Z（朝摄像机）。
 */
import { paramTrackAt } from '@kb/composition-graph'
import type { Scene3dNode } from '@kb/project-schema'
import {
  CHARACTER_MODEL_FILE,
  CHARACTER_PARTS as P,
  FRUIT_SPECS,
  MOUTH_D_HALF,
  STRAWBERRY_SEED_COLOR,
  fruitShape,
  isCharacterFruit,
  isReactionBall,
  REACTION_LOOKS,
  type CharacterFruit
} from './characterShape'
import type { GroupDesc, MaterialDesc, ModelDesc, SceneObject, TextureDesc, TextureSource, Vec3 } from './evaluate'

export { CHARACTER_FRUITS, CHARACTER_MODEL_FILE, FRUIT_LABELS, FRUIT_SPECS, isCharacterFruit, type CharacterFruit } from './characterShape'
export { REACTION_LOOKS, REACTION_BALLS, isReactionBall } from './characterShape'

/**
 * 手势。后面几个是水果助手闲着时的小动作（也能在 3D合成里用）：
 * phone 两手捧在胸前看手机、拇指点点 / read 两手捧着书 / mahjong 两手伸到身前低处摸牌、推牌 /
 * box 拳击：两只拳头护着脸、轮流往前直拳 / brawl 打架：两只拳头抡圈乱挥 / scrub 洗澡：两只手在头顶搓
 */
export const CHARACTER_GESTURES = ['idle', 'wave', 'point', 'present', 'cheer', 'think', 'clap', 'phone', 'read', 'mahjong', 'box', 'brawl', 'scrub', 'type'] as const
export type CharacterGesture = (typeof CHARACTER_GESTURES)[number]
export type CharacterHop = 'move' | 'always' | 'off'

/** 表情（参数名 → 名字）：每种 0..100，能混着用、打关键帧过渡 */
export const CHARACTER_EMOTIONS = [
  { key: 'happy', label: '开心' },
  { key: 'content', label: '满足' },
  { key: 'surprise', label: '惊讶' },
  { key: 'shock', label: '震惊' },
  { key: 'sad', label: '难过' },
  { key: 'cry', label: '大哭' },
  { key: 'angry', label: '生气' },
  { key: 'furious', label: '暴怒' },
  { key: 'scared', label: '害怕' },
  { key: 'terrified', label: '惊恐' },
  { key: 'disgust', label: '嫌弃' },
  { key: 'dizzy', label: '晕' },
  { key: 'love', label: '爱心眼' },
  { key: 'starEyes', label: '星星眼' },
  { key: 'sparkle', label: '期待' },
  { key: 'shy', label: '害羞' },
  { key: 'sleepy', label: '困' },
  { key: 'sweat', label: '尴尬' },
  { key: 'smug', label: '得意' },
  { key: 'scheming', label: '坏笑' },
  { key: 'cheeky', label: '调皮' },
  { key: 'speechless', label: '无语' },
  // Q 版表情（照参考图做的）
  { key: 'giddy', label: '晕乎乎' },
  { key: 'blank', label: '呆住' },
  { key: 'googly', label: '瞪眼' },
  { key: 'xEyes', label: '叉叉眼' },
  { key: 'spaceOut', label: '放空' },
  { key: 'cute', label: '卖萌' },
  { key: 'sideEye', label: '斜眼' },
  { key: 'beam', label: '眯眼笑' },
  { key: 'beadOpen', label: '豆眼张嘴' },
  { key: 'beadSmile', label: '豆眼微笑' },
  { key: 'barEyes', label: '竖条眼' },
  { key: 'beadSmall', label: '小豆眼' },
  { key: 'fang', label: '小虎牙' },
  // 第一批参考图（照着重新做的，和上面的满足、坏笑…并存）
  { key: 'cozy', label: '惬意' },
  { key: 'heh', label: '嘿嘿' },
  { key: 'bright', label: '憧憬' },
  { key: 'sneer', label: '嘲笑' },
  { key: 'stunned', label: '吓呆' },
  { key: 'panic', label: '慌张' },
  { key: 'glare', label: '怒瞪' },
  // 第三批（表情合集参考图里，上面还没有的）
  { key: 'puppy', label: '委屈' },
  { key: 'annoyed', label: '不爽' },
  { key: 'drool', label: '馋' },
  { key: 'laugh', label: '大笑' },
  { key: 'lolcry', label: '笑哭' },
  { key: 'bawl', label: '泪崩' },
  { key: 'kiss', label: '飞吻' },
  { key: 'wink', label: '眨眼' },
  { key: 'blep', label: '吐舌头' },
  { key: 'pout', label: '气鼓鼓' },
  { key: 'sick', label: '想吐' },
  { key: 'puzzled', label: '疑惑' },
  { key: 'strain', label: '咬牙忍' },
  { key: 'cringe', label: '尬笑' }
] as const
export type CharacterEmotion = (typeof CHARACTER_EMOTIONS)[number]['key']

/** 参数默认值（界面上的参数表 scene3dGraph.ts 用同一份；颜色按水果，见 FRUIT_SPECS） */
export const CHARACTER_DEFAULTS = {
  fruit: 'orange',
  hop: 'move',
  /** 秒 / 跳 */
  hopTime: 0.5,
  /** 跳多高：身体高度的 % */
  hopHeight: 45,
  /** 挤压拉伸的弹性 % */
  squash: 100,
  /** 待机动作（呼吸、手轻轻晃）% */
  idle: 100,
  /** 嘴角：-100 撇嘴 … 100 笑 */
  smile: 20,
  mouthOpen: 0,
  /** 嘴宽 %：对口型时「诶」宽、「哦」「乌」窄 */
  mouthWidth: 100,
  talk: 0,
  eyeOpen: 100,
  lookX: 0,
  lookY: 0,
  autoBlink: true,
  blush: 35,
  brows: true,
  gesture: 'idle',
  /** 挥手 / 指向 / 托腮用哪只手：画面右边那只 / 左边那只 */
  gestureSide: 'right',
  gestureAmount: 100,
  gestureSpeed: 100,
  /** 手势时间轴（「秒 手势」用 | 分开，手势后面可以写 :left / :right 选手）；空 = 一直用「手势」那一项 */
  gestureTrack: '',
  /** 打字：手往身前伸多远、比手的平常高度低多少（毫米，按角色 100% 大小） */
  typeReach: 150,
  typeDrop: 70,
  handSize: 100,
  ball: {
    eyeOpen: 65,
    lookX: -91,
    smile: 55,
    blush: 0,
    hands: false,
    grain: 36,
    glasses: true,
    frameColor: '#09090b',
    frameHeight: 100,
    frameY: 0,
    frameDepth: 0,
    frameWeight: 'regular',
    frameRoughness: 31,
    pupilSize: 100,
    smirk: 100
  },
  leaf: true,
  castShadow: true
} as const

/** 手离身体侧面留多宽的空（手是飘着的小球） */
const HAND_GAP = 24
/** 一跳里：前面多少是蹲（准备起跳）、后面多少是落地缓冲，中间在空中 */
const CROUCH = 0.16
const LAND = 0.2

const RAD = Math.PI / 180
const TAU = Math.PI * 2

// ── 参数取值（和 evaluate.ts 的 numAt / strOf 一样的规则；这里单独写一份，免得两个文件互相引用） ──

function num(node: Scene3dNode, key: string, frame: number, fallback: number): number {
  const value = node.params?.[key]
  if (typeof value === 'number' && Number.isFinite(value)) return value
  if (value && typeof value === 'object' && Array.isArray(value.keys)) {
    const at = paramTrackAt(value.keys, frame)
    if (at !== null && Number.isFinite(at)) return at
  }
  return fallback
}

function str(node: Scene3dNode, key: string, fallback: string): string {
  const value = node.params?.[key]
  return typeof value === 'string' ? value : fallback
}

function bool(node: Scene3dNode, key: string, fallback: boolean): boolean {
  const value = node.params?.[key]
  return typeof value === 'boolean' ? value : fallback
}

const HEX_COLOR = /^#([0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})$/i
const RGB_COLOR = /^rgba?\(\s*[\d.]+\s*[,\s]\s*[\d.]+\s*[,\s]\s*[\d.]+/i

function color(node: Scene3dNode, key: string, fallback: string): string {
  const value = str(node, key, '').trim()
  return HEX_COLOR.test(value) || RGB_COLOR.test(value) ? value : fallback
}

/** 两个颜色按 t 混（认不出来的颜色原样返回 a） */
function mixColor(a: string, b: string, t: number): string {
  if (t <= 0) return a
  const rgb = (c: string): [number, number, number] | null => {
    const hex = /^#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.exec(c.trim())
    if (hex) {
      const h = hex[1] as string
      const full = h.length <= 4 ? [...h.slice(0, 3)].map((x) => x + x).join('') : h.slice(0, 6)
      return [0, 2, 4].map((i) => Number.parseInt(full.slice(i, i + 2), 16)) as [number, number, number]
    }
    const m = /^rgba?\(\s*([\d.]+)\s*[,\s]\s*([\d.]+)\s*[,\s]\s*([\d.]+)/i.exec(c.trim())
    return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null
  }
  const x = rgb(a)
  const y = rgb(b)
  if (!x || !y) return a
  const k = Math.min(1, t)
  const to = (i: number): string =>
    Math.round(Math.min(255, Math.max(0, (x[i] as number) + ((y[i] as number) - (x[i] as number)) * k)))
      .toString(16)
      .padStart(2, '0')
  return `#${to(0)}${to(1)}${to(2)}`
}

/** 这几个参数里最早的一个关键帧（都没打关键帧返回 null） */
function firstKeyFrame(node: Scene3dNode, keys: readonly string[]): number | null {
  let first: number | null = null
  for (const key of keys) {
    const value = node.params?.[key]
    if (!value || typeof value !== 'object' || !Array.isArray(value.keys)) continue
    for (const k of value.keys) if (first === null || k.frame < first) first = k.frame
  }
  return first
}

export function characterHopOf(node: Scene3dNode): CharacterHop {
  const raw = str(node, 'hop', CHARACTER_DEFAULTS.hop)
  return raw === 'always' || raw === 'off' ? raw : 'move'
}

export function characterGestureOf(node: Scene3dNode): CharacterGesture {
  const raw = str(node, 'gesture', CHARACTER_DEFAULTS.gesture)
  return (CHARACTER_GESTURES as readonly string[]).includes(raw) ? (raw as CharacterGesture) : 'idle'
}

export type CharacterGestureCue = { sec: number; gesture: CharacterGesture; side: 'left' | 'right' | null }

/**
 * 手势时间轴「秒 手势[:left|right]」（| 或换行分开，如「0 idle | 1.2 wave | 4 present:left | 6.5 type」），按秒排好。
 * 认不出的手势、秒数跳过。换手势时把「手势幅度」打成 0（关键帧），两段之间就是先垂手再抬起来
 */
export function parseGestureTrack(raw: string): CharacterGestureCue[] {
  const out: CharacterGestureCue[] = []
  for (const piece of raw.split(/[|\n]/)) {
    const m = /^\s*(-?\d+(?:\.\d+)?)\s*(?:s|秒)?\s+([a-z]+)(?:\s*[:：]\s*(left|right))?\s*$/i.exec(piece)
    if (!m) continue
    const gesture = (m[2] as string).toLowerCase()
    if (!(CHARACTER_GESTURES as readonly string[]).includes(gesture)) continue
    const side = m[3]?.toLowerCase()
    out.push({ sec: Math.max(0, Number(m[1])), gesture: gesture as CharacterGesture, side: side === 'left' || side === 'right' ? side : null })
  }
  return out.sort((a, b) => a.sec - b.sec)
}

/** 这个角色用不用得着手势的细项（「手势」不是自然，或者手势时间轴里有手势） */
export function characterUsesGestures(node: Scene3dNode): boolean {
  if (characterGestureOf(node) !== 'idle') return true
  return parseGestureTrack(str(node, 'gestureTrack', '')).some((cue) => cue.gesture !== 'idle')
}

/** 时间轴里有没有某种手势（属性面板按它显示打字的细项） */
export function characterHasGesture(node: Scene3dNode, gesture: CharacterGesture): boolean {
  if (characterGestureOf(node) === gesture) return true
  return parseGestureTrack(str(node, 'gestureTrack', '')).some((cue) => cue.gesture === gesture)
}

const trackCache = new Map<string, CharacterGestureCue[]>()
/** t 秒时手势时间轴上的那一段（时间轴空着 / 还没到第一段 = null） */
function gestureCueAt(node: Scene3dNode, t: number): CharacterGestureCue | null {
  const raw = str(node, 'gestureTrack', '')
  if (!raw.trim()) return null
  let cues = trackCache.get(raw)
  if (!cues) {
    cues = parseGestureTrack(raw)
    if (trackCache.size > 64) trackCache.clear()
    trackCache.set(raw, cues)
  }
  let hit: CharacterGestureCue | null = null
  for (const cue of cues) {
    if (cue.sec > t + 1e-6) break
    hit = cue
  }
  return hit
}

/** 哪种水果（没写 / 写坏了 = 橘子：最早只有橘子） */
export function characterFruitOf(node: Scene3dNode): CharacterFruit {
  const raw = str(node, 'fruit', CHARACTER_DEFAULTS.fruit)
  return isCharacterFruit(raw) ? raw : 'orange'
}

// ── 小工具 ──

const clamp = (value: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, value))
const clamp01 = (value: number): number => clamp(value, 0, 1)
function smoothstep(e0: number, e1: number, x: number): number {
  const t = clamp01((x - e0) / (e1 - e0))
  return t * t * (3 - 2 * t)
}
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t
const frac = (x: number): number => x - Math.floor(x)

function hashString(text: string): number {
  let h = 2166136261
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

/** 整数 → [0, 1) 的确定性随机数（同一个角色、同一个序号永远一样） */
function hash01(n: number, seed: number): number {
  let h = (Math.imul(n | 0, 0x27d4eb2d) ^ seed) >>> 0
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b)
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35)
  h ^= h >>> 16
  return (h >>> 0) / 4294967296
}

const pulse = (dt: number, duration: number): number => (dt > 0 && dt < duration ? Math.sin((Math.PI * dt) / duration) : 0)

/** 自动眨眼：每 3.2 秒里随机一个时刻眨一下（0.16 秒），偶尔连眨两下。返回闭眼的程度 0..1 */
function blinkAt(t: number, seed: number): number {
  const slot = 3.2
  const n = Math.floor(t / slot)
  const start = n * slot + 0.35 + hash01(n, seed ^ 0xb1) * 2.3
  const duration = 0.16
  let amount = pulse(t - start, duration)
  if (hash01(n, seed ^ 0xd2) < 0.22) amount = Math.max(amount, pulse(t - start - 0.27, duration))
  return amount
}

/** 说话时嘴张多大（0..1）：一秒四五个音节，每个音节大小不一，偶尔停一下换气 */
function syllableAt(t: number, seed: number): number {
  const x = t * 4.6
  const n = Math.floor(x)
  const p = x - n
  const pause = hash01(Math.floor(t * 2.2), seed ^ 0x51ed) < 0.15
  const amp = (0.35 + 0.65 * hash01(n, seed)) * (pause ? 0.12 : 1)
  return amp * (0.08 + 0.92 * Math.pow(Math.sin(Math.PI * p), 1.3))
}

/**
 * 父级坐标里的一段位移 → 角色自己的局部坐标（节点的旋转按 YXZ、缩放按轴）：
 * 组的变换是 T·R·S，R = Ry·Rx·Rz，所以先转回 Y、再 X、再 Z，最后除掉缩放
 */
function toLocal(d: Vec3, rotation: Vec3, scale: number, scale3: Vec3): Vec3 {
  let [x, y, z] = d
  {
    const a = -rotation[1] * RAD
    const c = Math.cos(a)
    const s = Math.sin(a)
      ;[x, z] = [x * c + z * s, -x * s + z * c]
  }
  {
    const a = -rotation[0] * RAD
    const c = Math.cos(a)
    const s = Math.sin(a)
      ;[y, z] = [y * c - z * s, y * s + z * c]
  }
  {
    const a = -rotation[2] * RAD
    const c = Math.cos(a)
    const s = Math.sin(a)
      ;[x, y] = [x * c - y * s, x * s + y * c]
  }
  return [x / Math.max(1e-4, scale * scale3[0]), y / Math.max(1e-4, scale * scale3[1]), z / Math.max(1e-4, scale * scale3[2])]
}

/** 一跳里身体竖直方向的缩放：蹲（压扁）→ 起跳（拉长）→ 空中（顶点圆、两头长）→ 落地（压扁再弹回） */
function hopStretch(u: number, a: number, amp: number): number {
  if (u < CROUCH) {
    const p = u / CROUCH
    return 1 - 0.18 * amp * Math.sin(Math.PI * p) + 0.12 * amp * smoothstep(0.6, 1, p)
  }
  if (u < 1 - LAND) return 1 + 0.12 * amp * Math.abs(1 - 2 * a)
  const q = (u - (1 - LAND)) / LAND
  return 1 + 0.12 * amp * (1 - smoothstep(0, 0.3, q)) - 0.2 * amp * Math.sin(Math.PI * q)
}

function ballTexture(source: TextureSource, repeat: [number, number] = [1, 1]): TextureDesc {
  return {
    nodeId: 'glassesBall', source, repeat, offset: [0, 0], rotation: 0, channel: 0, strength: 1, pixelated: false,
    wrap: source.kind === 'embedded' ? 'repeat' : 'clamp', flipY: source.kind === 'embedded' ? 'off' : 'on'
  }
}

function material(colorValue: string, roughness: number, extra: Partial<MaterialDesc> = {}): MaterialDesc {
  return {
    color: colorValue,
    metalness: 0,
    roughness,
    emissive: '#000000',
    emissiveIntensity: 1,
    opacity: 1,
    alphaMode: 'opaque',
    alphaCutoff: 0.5,
    doubleSided: false,
    flatShading: false,
    wireframe: false,
    vertexColors: false,
    normalScale: 1,
    aoIntensity: 1,
    maps: {},
    shading: 'auto',
    outline: -1,
    outlineColor: '',
    autoColor: 'off',
    ...extra
  }
}

/** 这一帧不露出来的部件：缩成 0（渲染按最小 0.0001 画，看不见；留着它省得网格、材质反复建了又扔） */
const hidden = (): Vec3 => [0, 0, 0]
const uniform = (s: number): Vec3 => [s, s, s]
/** 只在脸上那个平面里缩放（前后不变） */
const flat = (s: number): Vec3 => [s, s, 1]

/**
 * 预览、导出和属性面板共用一套五官底值。每种表情只采样一次。
 * 自然神态只占未分配的权重，两个表情交接时不会中途跳回招牌脸。
 */
export function characterFaceDefaults(node: Scene3dNode, frame: number) {
  const D = CHARACTER_DEFAULTS
  const fruit = characterFruitOf(node)
  const reaction = isReactionBall(fruit) ? REACTION_LOOKS[fruit] : null
  const ball = fruit === 'glassesBall' || !!reaction
  const weights = {} as Record<CharacterEmotion, number>
  let total = 0
  for (const { key } of CHARACTER_EMOTIONS) {
    weights[key] = clamp01(num(node, key, frame, 0) / 100)
    total += weights[key]
  }
  const natural = ball ? 1 - smoothstep(0, 0.9, total) : 0
  const rest = reaction ?? D.ball
  const mouthOpen = 100 * clamp01(
    (reaction?.mouthOpen ?? 0) * natural / 100 +
    0.5 * weights.surprise +
    0.6 * weights.cry +
    0.35 * weights.starEyes +
    0.2 * weights.love +
    0.3 * weights.scared +
    0.28 * weights.cheeky +
    0.55 * weights.scheming +
    0.95 * weights.shock +
    0.55 * weights.giddy +
    0.75 * weights.blank +
    0.6 * weights.beadOpen +
    0.5 * weights.fang +
    0.32 * weights.barEyes +
    0.9 * weights.stunned +
    0.6 * weights.panic +
    0.6 * weights.sneer +
    0.35 * weights.drool +
    0.85 * Math.max(weights.laugh, weights.lolcry) +
    0.9 * weights.bawl +
    0.35 * weights.wink +
    0.3 * weights.blep +
    0.22 * weights.puzzled
  )
  return {
    weights, natural, mouthOpen,
    eyeOpen: lerp(D.eyeOpen, rest.eyeOpen, natural),
    smile: lerp(D.smile, rest.smile, natural),
    lookX: lerp(D.lookX, rest.lookX, natural),
    blush: lerp(ball ? 0 : D.blush, rest.blush, natural),
    smirk: D.ball.smirk * natural,
    winkAmount: 100 * natural
  }
}

export type CharacterContext = {
  /** 这只角色在这一帧的对象键（evaluate 的 keyOf 给的，保证唯一） */
  key: string
  fps: number
  /** 叠放序号（一样远时后画的在上面） */
  seq: () => number
}

/**
 * 这一帧的角色：一个可以选中、拖动的组（节点的变换），里面是
 * 动作层（跳的位移、身体倾斜）→ 挤压层（压扁 / 拉长）→ 身体、果柄、叶子、五官；
 * 两只手、头顶飘着的东西（晕的星星、困的 Z、冒的气…）挂在动作层上（不跟着压扁变形）
 */
export function characterAt(node: Scene3dNode, frame: number, ctx: CharacterContext): GroupDesc {
  const D = CHARACTER_DEFAULTS
  const fps = ctx.fps > 0 ? ctx.fps : 30
  const t = frame / fps
  const seed = hashString(node.id)
  const key = ctx.key
  const fruit = characterFruitOf(node)
  const reaction = isReactionBall(fruit) ? fruit : null
  const ball = fruit === 'glassesBall' || reaction !== null
  const handsOn = !ball || bool(node, 'ballHands', D.ball.hands)
  const spec = FRUIT_SPECS[fruit]
  const shape = fruitShape(fruit)
  const C = shape.C
  const face = spec.face
  const EYE_X = face.eyeX
  const EYE_Y = C + face.eyeY
  const BROW_X = face.browX
  const BROW_Y = C + face.browY
  const MOUTH_Y = C + face.mouthY
  const CHEEK_X = face.cheekX
  const CHEEK_Y = C + face.cheekY
  const HAND_Y = C + face.handY
  const FOREHEAD_Y = C + face.forehead
  /** 身体最宽处离中轴多远：手势按它往外摆（按橘子量的距离 = 这个 + 多少） */
  const R = shape.maxRho
  const onFace = shape.surface
  /** 脸上的一点，x 换回「离中轴多远」（手的位置都按中轴算，最后再加上弯的中轴） */
  const rel = (x: number, y: number, liftMm: number): Vec3 => {
    const p = onFace(x, y, liftMm).position
    return [p[0] - shape.bendAt(p[1]), p[1], p[2]]
  }

  // ── 节点自己的变换（和模型、空物体一样） ──
  const rawAt = (f: number): Vec3 => [num(node, 'positionX', f, 0), num(node, 'positionY', f, 0), num(node, 'positionZ', f, 0)]
  const position = rawAt(frame)
  const rotation: Vec3 = [num(node, 'rotationX', frame, 0), num(node, 'rotationY', frame, 0), num(node, 'rotationZ', frame, 0)]
  const scale = Math.max(0, num(node, 'scale', frame, 100) / 100)
  const scale3: Vec3 = [
    Math.max(0, num(node, 'scaleX', frame, 100) / 100),
    Math.max(0, num(node, 'scaleY', frame, 100) / 100),
    Math.max(0, num(node, 'scaleZ', frame, 100) / 100)
  ]

  // ── 表情的分量（0..1） ──
  const pose = characterFaceDefaults(node, frame)
  const { natural } = pose
  const base = (key: 'eyeOpen' | 'smile' | 'lookX' | 'blush'): number => num(node, key, frame, pose[key]) / 100
  const {
    happy, surprise, sad, angry, cry, dizzy, love, starEyes, shy,
    sleepy, sweat, smug, cheeky, scared, speechless, content, shock, furious,
    disgust, sparkle, scheming, terrified, giddy, blank, googly, xEyes, spaceOut,
    cute, sideEye, beam, beadOpen, beadSmile, barEyes, beadSmall, fang, cozy,
    heh, bright, sneer, stunned, panic, glare, puppy, annoyed, drool,
    laugh, lolcry, bawl, kiss, wink, blep, pout, sick, puzzled,
    strain, cringe
  } = pose.weights
  // Q 版表情
  const bead = Math.max(beadOpen, beadSmile, beadSmall, fang)
  /** 这批 Q 版表情（参考图里眉毛都被刘海挡着：用这些表情时眉毛收起来，腮红加重） */
  const chibi = Math.max(giddy, blank, googly, xEyes, spaceOut, cute, sideEye, beam, bead, barEyes)
  /** 用这些表情时眉毛收起来（参考图里眉毛被刘海挡着） */
  const bangs = Math.max(chibi, cozy, heh, bright, sneer, stunned, panic, glare)
  /** 笑得前仰后合（大笑、笑哭）：张大嘴、往后仰、一颠一颠 */
  const roar = Math.max(laugh, lolcry)
  /** 闭着嘴、小小一个微笑的那几种（嘴窄一点） */
  const smallSmile = Math.max(googly, xEyes, sideEye, beam, beadSmile, beadSmall)
  /** 生气、暴怒都会脸红（腮红） */
  const rage = Math.max(angry, furious)

  // ── 跳 ──
  const hopMode = characterHopOf(node)
  const idle = clamp(num(node, 'idle', frame, D.idle) / 100, 0, 3)
  const squashAmount = clamp(num(node, 'squash', frame, D.squash) / 100, 0, 3)
  const hopHeight = Math.max(0, num(node, 'hopHeight', frame, D.hopHeight) / 100) * shape.rimY
  // 每跳时长不打关键帧（改了会把跳的节拍整个打乱）
  const period = Math.max(4, num(node, 'hopTime', 0, D.hopTime) * fps)
  let offset: Vec3 = [0, 0, 0]
  let lift = 0
  let stretch = 1
  let air = 0
  let crouch = 0
  let leanAmount = 0
  let leanDir: [number, number] = [0, 0]
  let hopping = false
  if (hopMode !== 'off') {
    // 跳的节拍从第一个位置关键帧算起（一开始走就是起跳），没有关键帧从出现的那一帧算起
    const anchor = firstKeyFrame(node, ['positionX', 'positionY', 'positionZ']) ?? num(node, 'timeIn', 0, 0)
    const phase = (frame - anchor) / period
    const n = Math.floor(phase)
    const u = phase - n
    const from = anchor + n * period
    const A = rawAt(from)
    const B = rawAt(from + period)
    const d: Vec3 = [B[0] - A[0], B[1] - A[1], B[2] - A[2]]
    const dist = Math.hypot(d[0], d[1], d[2])
    const width = 2 * shape.maxRho * scale * Math.max(scale3[0], scale3[2], 1e-3)
    // 挪得很少的那一跳跳得低（关键帧缓入缓出的尾巴不会多出一个大跳）
    const stride = hopMode === 'always' ? 1 : smoothstep(0, 0.25, dist / Math.max(1, width))
    if (stride > 0.02) {
      hopping = true
      const a = clamp01((u - CROUCH) / (1 - CROUCH - LAND))
      // 空中匀速赶路（抛物线）：蹲着的时候在起点，落地缓冲的时候已经到了终点
      offset = [A[0] + d[0] * a - position[0], A[1] + d[1] * a - position[1], A[2] + d[2] * a - position[2]]
      const far = hopMode === 'always' ? 1 : 0.85 + 0.3 * Math.min(1.5, dist / Math.max(1, width * 1.2))
      lift = hopHeight * stride * far * 4 * a * (1 - a)
      stretch = hopStretch(u, a, squashAmount * Math.min(1, stride))
      air = u >= CROUCH && u < 1 - LAND ? Math.sin(Math.PI * a) : 0
      crouch = u < CROUCH ? Math.sin((Math.PI * u) / CROUCH) * stride : 0
      leanAmount = Math.sin(Math.PI * u) * stride
      const local = toLocal(d, rotation, scale, scale3)
      const flat = Math.hypot(local[0], local[2])
      if (flat > 1e-6) leanDir = [local[0] / flat, local[2] / flat]
    }
  }
  if (!hopping) {
    // 站着的时候呼吸；大哭时一抽一抽
    stretch *= 1 + 0.018 * idle * Math.sin((TAU * t) / 2.6)
    stretch *= 1 + 0.03 * cry * Math.max(0, Math.sin(TAU * 2.6 * t))
    // 震惊：整个人往上一窜、拉长；惊恐：缩成一团
    stretch *= 1 + 0.07 * shock - 0.05 * terrified
    // 吓呆：僵住、往上一挺；慌张：缩着
    stretch *= 1 + 0.05 * stunned - 0.03 * panic
    // 咬牙忍：憋着劲往下压；尬笑：僵着缩一点；泪崩：一抽一抽
    stretch *= 1 - 0.05 * strain - 0.025 * cringe + 0.03 * bawl * Math.max(0, Math.sin(TAU * 2.2 * t))
  }
  const wide = 1 / Math.sqrt(Math.max(0.2, stretch))

  // ── 嘴、眼睛的基本量 ──
  const talk = clamp01(num(node, 'talk', frame, D.talk) / 100)
  const flap = talk > 0 ? talk * syllableAt(t, seed) : 0
  // 困的时候隔一阵打个哈欠
  const yawn = sleepy > 0.4 ? sleepy * 0.75 * pulse(((t + (seed % 5)) % 6) - 2, 1.6) : 0
  const jaw = node.params?.mouthOpen
  const lipKeys = typeof jaw === 'object' && jaw !== null && Array.isArray(jaw.keys) && jaw.keys.length > 0
  const poseOpen = clamp01(pose.mouthOpen / 100 + yawn
    - 0.09 * cry * (1 - Math.sin(TAU * 3 * t))
    - 0.085 * roar * (1 - Math.sin(TAU * 5 * t)))
  // 有口型时，停顿必须能合嘴。手调的张嘴数值也可覆盖表情自带的开合量。
  const driven = lipKeys || typeof jaw === 'number' || talk > 0
  const open = lipKeys
    ? clamp01(num(node, 'mouthOpen', frame, 0) / 100)
    : clamp01(num(node, 'mouthOpen', frame, poseOpen * 100) / 100 * (1 - talk) + flap)
  // 坏笑、满足咧着嘴，期待抿着小嘴（嫌弃、暴怒咬着牙，嘴的大小在下面单独算）
  const mouthWidth =
    clamp(num(node, 'mouthWidth', frame, D.mouthWidth) / 100, 0.3, 2) *
    (1 + 0.45 * scheming + 0.35 * content - 0.15 * sparkle) *
    (1 - 0.25 * smallSmile - 0.1 * barEyes) *
    // 惬意咧开一道宽宽的笑，憧憬抿着小嘴
    (1 + 0.8 * cozy - 0.2 * bright) *
    // 不爽、疑惑的嘴小小的
    (1 - 0.3 * annoyed - 0.25 * puzzled)
  const smile = clamp(
    base('smile') +
    0.8 * happy -
    0.9 * sad -
    0.85 * angry -
    0.2 * surprise -
    0.9 * cry -
    0.85 * bawl +
    0.6 * love +
    0.45 * starEyes +
    0.35 * shy +
    0.65 * smug +
    0.6 * cheeky -
    0.6 * scared -
    0.3 * speechless -
    0.15 * sweat +
    0.55 * content +
    0.9 * scheming +
    0.4 * sparkle -
    0.35 * disgust -
    0.2 * shock -
    0.6 * furious -
    0.8 * glare -
    0.7 * strain -
    0.5 * terrified +
    0.8 * giddy -
    0.2 * blank +
    0.45 * googly +
    0.45 * xEyes +
    0.3 * sideEye +
    0.5 * beam +
    0.6 * beadOpen +
    0.45 * beadSmile +
    0.45 * beadSmall +
    0.7 * fang -
    0.1 * barEyes +
    0.55 * cozy +
    0.9 * heh +
    0.5 * bright +
    0.3 * sneer -
    0.2 * stunned -
    0.5 * panic -
    0.6 * glare -
    0.45 * puppy -
    0.6 * annoyed +
    0.6 * drool +
    0.9 * roar +
    0.2 * kiss +
    0.75 * wink +
    0.55 * blep -
    0.4 * pout -
    0.3 * sick -
    0.15 * puzzled,
    -1,
    1
  )
  const blink = bool(node, 'autoBlink', D.autoBlink) ? blinkAt(t, seed) : 0
  const eyeOpen = clamp01(base('eyeOpen')) * (1 - blink)
  let lookX = clamp(base('lookX'), -1, 1)
  let lookY = clamp(num(node, 'lookY', frame, D.lookY) / 100, -1, 1)

  // ── 手势 ──
  // 手势时间轴（写了就按它，每一段可以自己选手）；没写就是「手势」那一项
  const cue = handsOn ? gestureCueAt(node, t) : null
  const gesture: CharacterGesture = handsOn ? (cue?.gesture ?? characterGestureOf(node)) : 'idle'
  const side = (cue?.side ?? str(node, 'gestureSide', D.gestureSide)) === 'left' ? -1 : 1
  const g0 = gesture === 'idle' ? 0 : clamp01(num(node, 'gestureAmount', frame, D.gestureAmount) / 100)
  const g = g0 * g0 * (3 - 2 * g0)
  const gt = t * clamp(num(node, 'gestureSpeed', frame, D.gestureSpeed) / 100, 0, 5)
  const handScale = Math.max(0, num(node, 'handSize', frame, D.handSize) / 100)
  const handR = P.hand * handScale
  let tilt = 0
  if (gesture === 'point') {
    lookX += side * 0.5 * g
    tilt -= side * 3 * g
  } else if (gesture === 'think') {
    lookX -= side * 0.35 * g
    lookY += 0.55 * g
    tilt += side * 4 * g
  } else if (gesture === 'wave') {
    tilt -= side * 2 * g
  } else if (gesture === 'phone' || gesture === 'read') {
    // 低头看手里的东西
    lookY -= 0.75 * g
  } else if (gesture === 'type') {
    // 打字：盯着屏幕（往前、稍微往下看），脑袋跟着敲键盘轻轻点
    lookX *= 1 - 0.85 * g
    lookY -= 0.35 * g
    tilt += 1.2 * g * Math.sin(TAU * 0.6 * gt)
  } else if (gesture === 'mahjong') {
    lookY -= 0.6 * g
    // 和摸牌同一个节拍（一圈 1.6 秒），精灵条首尾接得上
    lookX += 0.25 * g * Math.sin((TAU * gt) / 1.6)
  } else if (gesture === 'box' || gesture === 'brawl') {
    // 盯着前面的对手，身子跟着出拳晃（和出拳同一个节拍）
    tilt += 3 * g * Math.sin(TAU * (gesture === 'box' ? 1 / 0.9 : 2.6) * gt)
  } else if (gesture === 'scrub') {
    lookY += 0.2 * g
    tilt += 4 * g * Math.sin(TAU * 1 * gt)
  }
  // 表情带的视线：害羞往下躲、尴尬往旁边瞟、困了往下耷拉、害怕眼睛乱转
  // 期待往上看、嫌弃把眼睛别开、坏笑斜着眼瞟
  lookX += 0.45 * side * shy - 0.55 * side * sweat - 0.2 * smug + 0.35 * scared * Math.sin(TAU * 1.7 * t) - 0.45 * side * disgust + 0.35 * side * scheming
  lookY += -0.55 * shy - 0.3 * sleepy + 0.1 * smug + 0.2 * sweat + 0.25 * sparkle - 0.1 * disgust
  // 委屈往上瞅着人；疑惑往斜上方想
  lookX += 0.35 * side * puzzled
  lookY += 0.3 * puppy + 0.4 * puzzled
  lookX = clamp(lookX, -1, 1)
  lookY = clamp(lookY, -1, 1)

  const wave = (hz: number, phase = 0): number => Math.sin(TAU * hz * gt + phase)
  /** 做手势时这只手（s = -1 画面左边、1 右边）要去的地方；null = 这个手势不用这只手 */
  const gestureTarget = (s: number): Vec3 | null => {
    const both =
      gesture === 'present' ||
      gesture === 'cheer' ||
      gesture === 'clap' ||
      gesture === 'phone' ||
      gesture === 'read' ||
      gesture === 'mahjong' ||
      gesture === 'box' ||
      gesture === 'brawl' ||
      gesture === 'scrub' ||
      gesture === 'type'
    if (gesture === 'idle' || (!both && s !== side)) return null
    switch (gesture) {
      case 'wave':
        return [s * (R + 35 + 42 * wave(2.2)), shape.rimY - 30 - 12 * Math.abs(wave(2.2)), 70]
      case 'point': {
        const poke = Math.max(0, wave(1.2)) ** 2
        return [s * (R + 170 + 18 * poke), C + 85, 110 + 8 * poke]
      }
      case 'present':
        return [s * (R + 145), C + 25 + 10 * wave(0.9, s > 0 ? 0 : 1.4), 120]
      case 'cheer':
        return [s * (R + 25), shape.rimY + 84 + 26 * Math.abs(wave(1.6, s > 0 ? 0 : Math.PI / 2)), 40]
      case 'think': {
        const chin = rel(s * 58, MOUTH_Y - 70, handR + 8)
        return [chin[0], chin[1] + 6 * wave(1.4), chin[2]]
      }
      case 'clap': {
        const apart = 0.5 + 0.5 * Math.cos(TAU * 2.4 * gt)
        const front = rel(0, MOUTH_Y - 57, 0)[2]
        return [s * (handR + 1 + 70 * apart), MOUTH_Y - 57, front + handR * 0.7]
      }
      case 'phone': {
        // 两手捧在胸前（中间夹着手机），画面右边那只拇指一下下点屏幕
        const p = rel(s * (handR + 22), MOUTH_Y - 92, handR + 34)
        const tap = s === side ? 6 * Math.max(0, Math.sin(TAU * 2.2 * gt)) : 0
        return [p[0] - s * tap * 0.6, p[1] + tap, p[2]]
      }
      case 'read': {
        // 两手捧着书（比手机分得开、稍低），偶尔翻一页：一只手往另一边一扫
        const p = rel(s * (handR + 48), MOUTH_Y - 104, handR + 40)
        const flip = s === side ? smoothstep(0.72, 0.86, frac(gt / 3.2)) * (1 - smoothstep(0.88, 1, frac(gt / 3.2))) : 0
        return [p[0] - s * 80 * flip, p[1] + 14 * flip, p[2] + 10 * flip]
      }
      case 'type': {
        // 打字：两只手伸到身前低处（键盘上），左右手轮流快速敲（一秒五下左右，两只错开），手在键盘上慢慢左右挪
        const reach = Math.max(0, num(node, 'typeReach', frame, D.typeReach))
        const drop = num(node, 'typeDrop', frame, D.typeDrop)
        const ph = gt * 5.2 + (s > 0 ? 0 : 0.47)
        const tap = Math.max(0, Math.sin(TAU * ph)) ** 3
        const drift = 9 * Math.sin(TAU * (gt * 0.45 + (s > 0 ? 0.2 : 0.7)))
        return [s * (R * 0.4 + handR * 0.6) + drift, HAND_Y - drop + 16 * tap, R + reach - 6 * tap]
      }
      case 'mahjong': {
        // 两手伸到身前低处（桌面）：一只摸牌往回拿，另一只把牌推出去，轮着来
        const ph = frac(gt / 1.6 + (s > 0 ? 0 : 0.5))
        const reach = Math.sin(Math.PI * ph)
        return [s * (R * 0.55 + 20 * reach), HAND_Y - 20 + 26 * reach, 150 + 50 * reach]
      }
      case 'box': {
        // 拳击：两只拳头护在胸前两边，轮流往斜前方打直拳（打出去那一下快、收回来慢；
        // 往外打得够远，正面镜头里看得出来，不是只往镜头方向戳）
        const ph = frac(gt / 0.9 + (s > 0 ? 0 : 0.5))
        const jab = ph < 0.25 ? smoothstep(0, 0.25, ph) : 1 - smoothstep(0.25, 0.6, ph)
        const guard = rel(s * (handR + 34), MOUTH_Y - 52, handR + 36)
        return [guard[0] + s * 110 * jab, guard[1] + 24 * jab, guard[2] + 70 * jab]
      }
      case 'brawl': {
        // 打架：两只拳头在身前抡圈乱挥（两只错开半圈）
        const a = TAU * 2.6 * gt + (s > 0 ? 0 : Math.PI)
        return [s * (R + 30) + 40 * Math.cos(a) * s, C + 40 + 46 * Math.sin(a), 110 + 40 * Math.cos(a)]
      }
      case 'scrub': {
        // 洗澡：两只手在头顶搓（一前一后画小圈）
        const a = TAU * 2 * gt + (s > 0 ? 0 : Math.PI)
        const y = shape.rimY - 10
        return [s * (shape.widthAt(y) * 0.55 + 18 * Math.cos(a)), y + 34 + 12 * Math.sin(a), 40 + 20 * Math.sin(a)]
      }
      default:
        return null
    }
  }
  /** 表情自己带的手：去哪、多大分量 */
  const emotionHands = (s: number): Array<{ at: Vec3; w: number }> => {
    const out: Array<{ at: Vec3; w: number }> = []
    const put = (w: number, at: Vec3): void => {
      if (w > 0.001) out.push({ at, w })
    }
    // 大哭：两只手在脸两边揉（不挡住嘴和眼泪）
    {
      const p = rel(s * Math.min(EYE_X + 122, shape.widthAt(EYE_Y - 26) * 0.92), EYE_Y - 26, handR + 2)
      put(smoothstep(0.3, 0.8, cry), [p[0] + 7 * Math.cos(TAU * 2 * t) * s, p[1] + 7 * Math.sin(TAU * 2 * t), p[2]])
    }
    // 害羞：两只手在身前对着点手指
    {
      const p = rel(s * handR * 0.95, MOUTH_Y - 77, handR + 4)
      put(smoothstep(0.3, 0.8, shy), [p[0] + s * 6 * Math.max(0, Math.sin(TAU * 1.4 * t + (s > 0 ? 0 : Math.PI))), p[1], p[2]])
    }
    // 尴尬：一只手挠头
    if (s === side) {
      const y = FOREHEAD_Y + 15
      const p = rel(s * 0.8 * shape.widthAt(y), y, handR + 4)
      put(smoothstep(0.3, 0.8, sweat), [p[0], p[1] + 10 * Math.sin(TAU * 3.2 * t), p[2]])
    }
    // 害怕：两只手挡在嘴前面
    put(smoothstep(0.3, 0.8, scared), rel(s * 62, MOUTH_Y - 6, handR + 30))
    // 惊恐：两只手捂着两边脸颊，跟着打哆嗦
    {
      const p = rel(s * Math.min(CHEEK_X + 40, shape.widthAt(CHEEK_Y - 34) * 0.92), CHEEK_Y - 34, handR + 6)
      put(smoothstep(0.3, 0.8, terrified), [p[0] + 3 * Math.sin(TAU * 9 * t + s), p[1] + 3 * Math.cos(TAU * 11 * t + s), p[2]])
    }
    // 满足：两只手搭在肚子上，慢慢拍两下
    {
      const p = rel(s * (handR + 10), MOUTH_Y - 100, handR + 4)
      put(smoothstep(0.4, 0.9, content), [p[0], p[1] + 6 * Math.max(0, Math.sin(TAU * 0.9 * t + (s > 0 ? 0 : 0.6))), p[2]])
    }
    // 震惊：两只手举到脑袋两边
    put(smoothstep(0.3, 0.8, shock), rel(s * shape.widthAt(EYE_Y + 20) * 0.95, EYE_Y + 20, handR * 0.8))
    // 坏笑：两只手在胸前搓
    {
      const a = TAU * 2.4 * t + (s > 0 ? 0 : Math.PI)
      const p = rel(s * handR * 0.85, MOUTH_Y - 90, handR + 14)
      put(smoothstep(0.3, 0.8, scheming), [p[0] + 5 * s * Math.sin(a), p[1] + 7 * Math.cos(a), p[2]])
    }
    // 嫌弃：一只手往旁边推开
    if (s === side) put(smoothstep(0.3, 0.8, disgust), [s * (R + 60), EYE_Y - 10, 130])
    // 暴怒：两只拳头在身体两边举着、攥紧了抖
    put(smoothstep(0.4, 0.85, furious), [s * (R + 40) + 4 * Math.sin(TAU * 10 * t + s), HAND_Y + 70 + 4 * Math.cos(TAU * 12 * t), 60])
    // 期待：两只手握在下巴底下
    put(smoothstep(0.4, 0.9, sparkle), rel(s * handR * 0.9, MOUTH_Y - 72, handR + 12))
    // 爱心眼：捧着脸
    put(0.9 * smoothstep(0.4, 0.9, love), rel(s * Math.min(CHEEK_X + 44, shape.widthAt(CHEEK_Y) * 0.9), CHEEK_Y - 6, handR + 2))
    // 星星眼：两只手握在下巴底下
    put(smoothstep(0.4, 0.9, starEyes), rel(s * handR * 0.9, MOUTH_Y - 72, handR + 12))
    // 叉叉眼：两只手合在胸前
    put(smoothstep(0.4, 0.9, xEyes), rel(s * handR * 0.88, MOUTH_Y - 84, handR + 12))
    // 卖萌：两只小拳头举在下巴两边，一颠一颠
    {
      const y = MOUTH_Y - 34
      const p = rel(s * Math.min(CHEEK_X + 18, shape.widthAt(y) * 0.86), y, handR + 10)
      put(smoothstep(0.4, 0.9, cute), [p[0], p[1] + 6 * Math.abs(Math.sin(TAU * 1.6 * t + (s > 0 ? 0 : 0.5))), p[2]])
    }
    // 小虎牙：两只手在胸前分开攥着（像攥着书包带）
    put(smoothstep(0.4, 0.9, fang), rel(s * (handR + 26), MOUTH_Y - 100, handR + 6))
    // 嘿嘿：两只手并在胸前（像捏着一张卡片），跟着「嘿嘿嘿」一抖一抖
    {
      const p = rel(s * (handR * 0.95 + 12), MOUTH_Y - 108, handR + 12)
      put(smoothstep(0.3, 0.8, heh), [p[0], p[1] + 3 * Math.abs(Math.sin(TAU * 3 * t)), p[2]])
    }
    // 憧憬：两只小拳头攥在胸前，激动得一颠一颠
    {
      const p = rel(s * (handR + 34), MOUTH_Y - 96, handR + 10)
      put(smoothstep(0.4, 0.9, bright), [p[0], p[1] + 6 * Math.abs(Math.sin(TAU * 2.4 * t + (s > 0 ? 0 : 0.8))), p[2]])
    }
    // 嘲笑：一只手指着人（在身子旁边伸出去），笑得一抖一抖
    if (s === side) put(smoothstep(0.4, 0.9, sneer), [s * (R + 120), C + 40 + 4 * Math.sin(TAU * 4 * t), 100])
    // 吓呆：两只手僵在身体两边举着
    put(smoothstep(0.3, 0.8, stunned), [s * (R + 72), EYE_Y - 10, 50])
    // 慌张：两只手缩在胸前直哆嗦
    {
      const p = rel(s * handR * 0.9, MOUTH_Y - 86, handR + 12)
      put(smoothstep(0.3, 0.8, panic), [p[0] + 3 * Math.sin(TAU * 9 * t + s), p[1] + 3 * Math.cos(TAU * 11 * t + s), p[2]])
    }
    // 怒瞪：两只拳头攥在身体两边，攥得发抖
    put(smoothstep(0.4, 0.85, glare), [s * (R + 34) + 3 * Math.sin(TAU * 11 * t + s), HAND_Y + 6 + 3 * Math.cos(TAU * 13 * t), 40])
    // ── 第三批 ──
    // 委屈：两只手合在胸前（求求你），轻轻晃
    {
      const p = rel(s * handR * 0.9, MOUTH_Y - 80, handR + 12)
      put(smoothstep(0.3, 0.8, puppy), [p[0], p[1] + 3 * Math.sin(TAU * 1.4 * t), p[2]])
    }
    // 不爽：抱着胳膊（两只手在胸前叠着，一只在前）
    put(smoothstep(0.3, 0.8, annoyed), rel(-s * handR * 0.55, MOUTH_Y - 112, handR + (s > 0 ? 22 : 6)))
    // 馋：两只手捧在下巴底下
    put(smoothstep(0.4, 0.9, drool), rel(s * handR * 0.95, MOUTH_Y - 70, handR + 12))
    // 大笑 / 笑哭：两只手捂着肚子，笑得一颠一颠
    {
      const p = rel(s * (handR + 18), MOUTH_Y - 118, handR + 6)
      put(smoothstep(0.3, 0.8, roar), [p[0], p[1] + 8 * Math.abs(Math.sin(TAU * 2.6 * t)), p[2]])
    }
    // 泪崩：两只手举起来乱挥
    put(smoothstep(0.3, 0.8, bawl), [s * (R + 46) + 8 * Math.sin(TAU * 2.4 * t + s), shape.rimY + 10 + 12 * Math.sin(TAU * 2.4 * t + 1.3 * s), 30])
    // 飞吻：一只手从嘴边往外一送，一下一下
    if (s === side) {
      const p = frac(t / 1.6)
      const k = smoothstep(0.3, 0.55, p) * (1 - smoothstep(0.75, 1, p))
      const from = rel(s * (handR + 9), MOUTH_Y - 28, handR + 18)
      const to: Vec3 = [s * (R + 110), MOUTH_Y + 50, 150]
      put(smoothstep(0.3, 0.8, kiss), [lerp(from[0], to[0], k), lerp(from[1], to[1], k), lerp(from[2], to[2], k)])
    }
    // 眨眼：一只手往前伸（朝镜头比一下）
    if (s === side) put(smoothstep(0.4, 0.9, wink), [s * (R + 50), C + 30 + 4 * Math.sin(TAU * 1.2 * t), 170])
    // 吐舌头：两只手贴在脑袋两边扇（略略略）
    {
      const y = EYE_Y + 30
      put(smoothstep(0.3, 0.8, blep), [s * (shape.widthAt(y) + handR * 0.55), y + 8 * Math.sin(TAU * 4 * t + (s > 0 ? 0 : Math.PI)), 50])
    }
    // 气鼓鼓：叉着腰
    {
      const y = HAND_Y - 40
      put(smoothstep(0.3, 0.8, pout), [s * (shape.widthAt(y) + handR * 0.5), y, 20])
    }
    // 想吐：一只手捂着嘴，另一只按着肚子
    if (s === side) put(smoothstep(0.3, 0.8, sick), rel(s * 22, MOUTH_Y - (fruit === 'banana' ? 52 : 36), handR + 24))
    else put(smoothstep(0.3, 0.8, sick), rel(s * (handR + 10), MOUTH_Y - 112, handR + 4))
    // 疑惑：一只手托着下巴
    if (s === side) {
      const p = rel(s * 56, MOUTH_Y - 68, handR + 8)
      put(smoothstep(0.4, 0.9, puzzled), [p[0], p[1] + 4 * Math.max(0, Math.sin(TAU * 1.6 * t)), p[2]])
    }
    // 咬牙忍：拳头攥在两边，憋得发抖
    put(smoothstep(0.4, 0.85, strain), [s * (R + 26) + 3 * Math.sin(TAU * 13 * t + s), HAND_Y - 14 + 3 * Math.cos(TAU * 11 * t), 40])
    // 尬笑：一只手挠头
    if (s === side) {
      const y = FOREHEAD_Y + 15
      const p = rel(s * 0.8 * shape.widthAt(y), y, handR + 4)
      put(smoothstep(0.3, 0.8, cringe), [p[0], p[1] + 10 * Math.sin(TAU * 3.2 * t), p[2]])
    }
    return out
  }
  const handAt = (s: number): Vec3 => {
    let p: Vec3 = [s * (shape.widthAt(HAND_Y) + handR + HAND_GAP), HAND_Y, 20]
    p[1] += 7 * idle * Math.sin((TAU * t) / 2.6 + (s > 0 ? 1.1 : 0)) - 34 * sleepy
    // 晕的时候手也晃晃悠悠
    p[0] += 14 * dizzy * Math.sin(TAU * 0.8 * t + s)
    p[1] += 14 * dizzy * Math.cos(TAU * 0.8 * t + s)
    const target = gestureTarget(s)
    const w = target ? g : 0
    if (target) p = [lerp(p[0], target[0], w), lerp(p[1], target[1], w), lerp(p[2], target[2], w)]
    const extra = emotionHands(s)
    if (extra.length) {
      const total = extra.reduce((sum, item) => sum + item.w, 0)
      const at: Vec3 = [0, 0, 0]
      for (const item of extra) for (let i = 0; i < 3; i += 1) at[i] = (at[i] as number) + ((item.at[i] as number) * item.w) / total
      const pull = Math.min(1, Math.max(...extra.map((item) => item.w)))
      p = [lerp(p[0], at[0], pull), lerp(p[1], at[1], pull), lerp(p[2], at[2], pull)]
    }
    // 跳的时候两只手跟着扑腾（做着手势的那只少动点）
    if (hopping) {
      p[1] += (70 * air - 28 * crouch) * (1 - 0.7 * w)
      p[0] += s * 22 * air * (1 - 0.7 * w)
    }
    // 加上弯的中轴（香蕉），再跟着身体压扁 / 拉长（手自己不变形）
    return [(p[0] + shape.bendAt(p[1])) * wide, p[1] * stretch, p[2] * wide]
  }

  // ── 拼成对象树 ──
  const castShadow = bool(node, 'castShadow', D.castShadow)
  const nodeId = node.id
  const group = (name: string, at: Vec3, rot: Vec3, s3: Vec3 | undefined, children: SceneObject[]): GroupDesc => ({
    kind: 'group',
    role: 'instance',
    key: `${key}/${name}`,
    nodeId,
    position: at,
    rotation: rot,
    scale: 1,
    ...(s3 ? { scale3: s3 } : {}),
    children
  })
  const part = (
    name: string,
    partId: string,
    at: Vec3,
    rot: Vec3,
    s3: Vec3,
    mat: MaterialDesc,
    options: { shadow?: boolean; box?: boolean } = {}
  ): ModelDesc => ({
    kind: 'model',
    key: `${key}/${name}`,
    nodeId,
    instance: true,
    file: CHARACTER_MODEL_FILE,
    part: partId,
    position: at,
    rotation: rot,
    scale: 1,
    scale3: s3,
    material: mat,
    castShadow: Boolean(options.shadow) && castShadow,
    receiveShadow: Boolean(options.shadow),
    seq: ctx.seq(),
    noBox: !options.box
  })
  /** 贴在脸上的一块：x、y 在正脸上，lift = 离表面多高，spin = 绕自己法线再转多少度 */
  const onSkin = (name: string, partId: string, x: number, y: number, liftMm: number, spin: number, s3: Vec3, mat: MaterialDesc): ModelDesc => {
    const at = onFace(x, y, liftMm)
    return part(name, partId, at.position, [at.rotation[0], at.rotation[1], spin], s3, mat)
  }

  const colors = spec.colors
  const baseBody = color(node, 'bodyColor', colors.body)
  // 生气时果皮涨红（暴怒红得更深），害怕时发白，惊恐时发青
  // 咬牙忍憋得发红、气鼓鼓微微发红，想吐脸发绿
  const flush = Math.max(0.45 * smoothstep(0.3, 1, angry), 0.68 * smoothstep(0.2, 0.9, furious), 0.4 * smoothstep(0.3, 0.9, strain), 0.18 * pout)
  const bodyColor = mixColor(
    mixColor(mixColor(mixColor(baseBody, colors.angry, reaction ? flush * 0.28 : flush), '#fff1d6', 0.22 * scared), '#dfe6ff', 0.3 * terrified),
    '#9fd86a',
    0.22 * sick
  )
  const bodyMat = material(bodyColor, spec.roughness, { vertexColors: true })
  if (ball) {
    bodyMat.roughness = clamp(num(node, 'ballRoughness', frame, spec.roughness * 100) / 100, 0.05, 1)
    bodyMat.normalScale = clamp01(num(node, 'ballGrain', frame, D.ball.grain) / 100)
    bodyMat.maps.normalMap = ballTexture({ kind: 'embedded', file: CHARACTER_MODEL_FILE, index: 0 }, [7, 3.5])
  }
  const handMat = material(color(node, 'handColor', colors.hand), 0.42)
  const leafMat = material(color(node, 'leafColor', colors.leaf), 0.5, { doubleSided: true })
  const stemMat = material('#5b4426', 0.8)
  const eyeMat = material('#0d0b0c', 0.1)
  const glintMat = material('#ffffff', 0.3, { emissive: '#ffffff', emissiveIntensity: 0.9 })
  const browMat = material(ball ? '#070407' : '#5a2a12', 0.6, { metalness: ball ? 0.68 : 0 })
  const mouthMat = material(colors.mouth, ball ? 0.7 : 0.35, { metalness: ball ? 0.8 : 0 })
  const tongueMat = material('#ff6b81', 0.5)
  // 眼皮：和果皮一个颜色（盖在眼睛上面）
  const lidMat = material(bodyColor, spec.roughness)
  const heartMat = material('#ff2d55', 0.25, { emissive: '#ff2d55', emissiveIntensity: 0.25 })
  const starMat = material('#ffc93c', 0.3, { emissive: '#ffb000', emissiveIntensity: 0.45 })
  // 眼睛里的星星、爱心：和果皮撞色的水果换一个颜色
  const heartEyeMat = colors.heartEye ? material(colors.heartEye, 0.25, { emissive: colors.heartEye, emissiveIntensity: 0.15 }) : heartMat
  const starEyeMat = colors.starEye ? material(colors.starEye, 0.3, { emissive: colors.starEye, emissiveIntensity: 0.3 }) : starMat
  const tearMat = material('#8fd8ff', 0.05, { opacity: 0.85, alphaMode: 'blend' })
  const zeeMat = material('#6b8cff', 0.4, { emissive: '#6b8cff', emissiveIntensity: 0.2 })
  const gloomMat = material('#3a3550', 0.6)
  // 震惊 / 惊恐的眼白（带一点自发光，暗处也是白的）、咬着的牙
  const whiteMat = material('#ffffff', 0.25, { emissive: '#ffffff', emissiveIntensity: 0.18 })
  const teethMat = material('#fffaf0', 0.3, { emissive: '#ffffff', emissiveIntensity: 0.08 })
  const fearMat = material('#5b6fd6', 0.5, { opacity: 0.85, alphaMode: 'blend' })
  // Q 版表情：豆豆眼是哑光的纯黑；卖萌的大眼睛是蓝的（上深下浅）；放空的 ω 嘴是粉的；卖萌头边的粉星星；放空冒的小白气
  const beadMat = material('#141012', 0.55)
  const irisMat = material('#3f7fdc', 0.2, { emissive: '#3f7fdc', emissiveIntensity: 0.15 })
  const irisLightMat = material('#9fd2ff', 0.2, { emissive: '#9fd2ff', emissiveIntensity: 0.25 })
  const pupilMat = material('#14204a', 0.2)
  const catPinkMat = material('#e0607e', 0.4)
  const pinkStarMat = material('#ff7aa8', 0.3, { emissive: '#ff7aa8', emissiveIntensity: 0.35 })
  // 第一批参考图：憧憬、吓呆、慌张的绿眼睛（深绿外圈、浅绿眼仁、更深的瞳孔边）
  const irisGreenMat = material('#3f9a4a', 0.2, { emissive: '#3f9a4a', emissiveIntensity: 0.15 })
  const irisGreenLightMat = material('#9be07a', 0.2, { emissive: '#9be07a', emissiveIntensity: 0.22 })
  const pupilGreenMat = material('#173a20', 0.25)

  // 身体、果柄、叶子（草莓：萼片 + 籽；西红柿：星形萼片；香蕉：果柄；火龙果：一身鳞片）
  const leafSway = hopping ? -16 * air + 8 * crouch : 3 * idle * Math.sin((TAU * t) / 3.1 + 0.6)
  const showLeaf = bool(node, 'leaf', D.leaf)
  const squashed: SceneObject[] = [part('body', ball ? 'glassesBall/body' : `${fruit}/body`, [0, 0, 0], [0, 0, 0], [1, 1, 1], bodyMat, { shadow: true, box: true })]
  if (ball) {
    if (fruit === 'glassesBall' && bool(node, 'glasses', D.ball.glasses)) {
      const weight = str(node, 'frameWeight', D.ball.frameWeight)
      const id = weight === 'thin' || weight === 'bold' ? weight : 'regular'
      const height = clamp(num(node, 'frameHeight', frame, D.ball.frameHeight) / 100, 0.8, 1.25)
      const y = clamp(num(node, 'frameY', frame, D.ball.frameY), -30, 30)
      const z = clamp(num(node, 'frameDepth', frame, D.ball.frameDepth), -6, 24)
      const rim = material(color(node, 'frameColor', D.ball.frameColor), clamp(num(node, 'frameRoughness', frame, D.ball.frameRoughness) / 100, 0.05, 1))
      rim.metalness = 0.68
      squashed.push(part('glasses', `glassesBall/${id}`, [0, C + y, z], [0, 0, 0], [1, height, 1], rim, { shadow: true }))
    }
  } else if (fruit === 'orange') {
    squashed.push(part('stem', 'stem', [0, shape.topY - 4, 0], [0, 0, -6 + leafSway * 0.3], [1, 1, 1], stemMat, { shadow: true }))
    if (showLeaf) squashed.push(part('leaf', 'leaf', [4, shape.topY + 2, 2], [0, -35, 16 + leafSway], [1, 1, 1], leafMat, { shadow: true }))
  } else if (fruit === 'apple') {
    squashed.push(part('stem', 'apple/stem', [0, shape.topY - 6, 0], [0, 0, -4 + leafSway * 0.3], [1, 1, 1], stemMat, { shadow: true }))
    if (showLeaf) squashed.push(part('leaf', 'leaf', [9, shape.topY + 46, 2], [0, -30, 24 + leafSway], uniform(0.78), leafMat, { shadow: true }))
  } else if (fruit === 'strawberry' || fruit === 'tomato') {
    if (fruit === 'strawberry') squashed.push(part('seeds', 'strawberry/seeds', [0, 0, 0], [0, 0, 0], [1, 1, 1], material(STRAWBERRY_SEED_COLOR, 0.45)))
    if (showLeaf) {
      squashed.push(part('calyx', `${fruit}/calyx`, [0, 0, 0], [0, 0, leafSway * 0.15], [1, 1, 1], leafMat, { shadow: true }))
      squashed.push(part('stem', `${fruit}/stem`, [0, shape.topSurfaceY(0) + 2, 0], [6, 0, -8 + leafSway * 0.3], [1, 1, 1], leafMat, { shadow: true }))
    }
  } else if (fruit === 'banana') {
    // 果柄顺着弯过去的脖子再往外伸
    if (showLeaf) {
      const top = shape.topY - 14
      const lean = (-Math.atan(shape.slopeAt(top)) * 180) / Math.PI
      squashed.push(part('stem', 'banana/stem', [shape.bendAt(top), top, 0], [0, 0, lean + leafSway * 0.25], [1, 1, 1], leafMat, { shadow: true }))
    }
  } else if (showLeaf) {
    // 火龙果：鳞片下半截跟果皮一个颜色（亮一点），尖是绿的
    squashed.push(part('bracts', 'dragonfruit/bracts', [0, 0, 0], [0, 0, 0], [1, 1, 1], material(mixColor(bodyColor, '#ffffff', 0.12), spec.roughness), { shadow: true }))
    squashed.push(part('tips', 'dragonfruit/tips', [0, 0, 0], [0, 0, 0], [1, 1, 1], leafMat, { shadow: true }))
  }

  const inkMaterial = (source: TextureSource): MaterialDesc =>
    material('#ffffff', 0.83, { maps: { map: ballTexture(source) }, alphaMode: 'mask', outline: 0, metalness: 0.55 })
  if (reaction && natural > 0.001) {
    const blush = clamp01(base('blush')) * natural
    if (blush > 0) {
      const pink = material('#ff7796', 0.65)
      for (const s of [-1, 1]) {
        for (const dx of (s < 0 ? [-15, 15] : [-26, 0, 26])) {
          squashed.push(onSkin('blush' + s + '/' + dx, 'ball', s * 186 + dx, C - 23, 3, 47, [17 * blush, 7 * blush, 2], pink))
        }
      }
    }
    if (bool(node, 'reactionMark', true)) {
      const size = uniform(natural * clamp(num(node, 'markScale', frame, 100) / 100, 0.1, 2))
      if (reaction === 'surprisedBall') {
        squashed.push(part('rays', 'reaction/rays', [-278, C + 241, 55], [0, 0, 0], size, material(color(node, 'markColor', '#ffbd00'), 0.5)))
      } else if (reaction === 'angryBall') {
        const pos: Vec3 = [289, C + 268, 55]
        squashed.push(part('puff', 'reaction/puff', pos, [0, 0, 0], size, material(color(node, 'markColor', '#fffdf8'), 0.8)))
        squashed.push(part('puffInk', 'reaction/puffInk', pos, [0, 0, 0], size, browMat))
      }
    }
  }
  const faceSides = [-1, 1]
  const nativeBrow = reaction !== null && natural >= 0.75
  const showBrows = bool(node, 'brows', D.brows)

  // 腮红；害羞、满足时脸颊上多三道斜线
  // 第一批参考图：惬意、憧憬、慌张脸红（慌张红到眼睛底下），嘿嘿、嘲笑、怒瞪不红
  const blushAlpha =
    clamp01(
      base('blush') * (reaction ? 1 - natural : 1) +
      0.35 * happy +
      0.2 * rage +
      0.65 * shy +
      0.25 * love +
      0.2 * cheeky +
      0.45 * content +
      0.3 * sparkle +
      0.35 * chibi +
      0.35 * cozy +
      0.45 * bright +
      0.55 * panic +
      0.1 * stunned -
      0.3 * heh -
      0.3 * sneer -
      0.3 * glare +
      0.3 * puppy +
      0.25 * drool +
      0.3 * roar +
      0.5 * kiss +
      0.2 * wink +
      0.2 * blep +
      0.3 * strain -
      0.3 * sick -
      0.15 * annoyed
    ) * 0.7
  const hatch = smoothstep(0.3, 0.7, Math.max(shy, content, cute, beam, giddy, cozy, bright, panic, kiss, puppy))
  for (const s of faceSides) {
    const at = onFace(s * (CHEEK_X - 8 * panic), CHEEK_Y + 16 * panic, 1.2)
    squashed.push(
      part(`cheek${s}`, 'cheek', at.position, at.rotation, blushAlpha > 0.01 ? [1, 1, 1] : hidden(), material(colors.blush, 0.7, { opacity: blushAlpha, alphaMode: 'blend' }))
    )
    if (hatch > 0.01) {
      for (const [i, dx] of [-14, 0, 14].entries()) {
        squashed.push(onSkin(`hatch${s}/${i}`, 'ball', s * (CHEEK_X - 8 * panic) + dx, CHEEK_Y + 16 * panic + 1, 3.2, 62, [9 * hatch, 2.1, 1.4], material(colors.hatch, 0.6)))
      }
    }
  }

  // 眉毛：正 = 眉头（靠鼻子那头）往上（难过），负 = 眉头往下（生气）
  if (showBrows && !nativeBrow) {
    const browLift =
      16 * surprise + 5 * sad - 7 * angry + 2 * happy + 8 * cry + 16 * scared + 5 * love + 6 * starEyes - 5 * sleepy - 2 * speechless + 3 * shy + 4 * sweat +
      4 * content + 24 * shock - 12 * furious + 20 * terrified + 9 * sparkle - 5 * scheming +
      // 第三批：委屈眉头往上皱，不爽、气鼓鼓压低，笑得眉毛扬起来，想吐、咬牙忍皱着
      10 * puppy - 9 * annoyed + 6 * roar + 8 * bawl - 6 * pout + 4 * sick - 8 * strain + 6 * cringe + 4 * wink
    const browTurn =
      22 * sad - 26 * angry + 4 * surprise + 28 * cry + 18 * scared + 10 * shy + 12 * sweat + 6 * content - 36 * furious + 26 * terrified + 16 * sparkle - 20 * scheming +
      30 * puppy - 8 * annoyed + 6 * roar + 30 * bawl - 24 * pout + 22 * sick - 26 * strain + 14 * cringe
    for (const s of [-1, 1]) {
      const mine = s === side
      // 得意：一边眉毛挑起来；晕：两边一上一下地晃；调皮：眨眼那边压下来；嫌弃：推手那边皱、另一边挑
      const sideLift =
        smug * (mine ? 13 : -2) + 9 * dizzy * Math.sin(TAU * 0.8 * t + (s > 0 ? 0 : Math.PI)) + cheeky * (mine ? -5 : 6) + disgust * (mine ? -9 : 14) +
        // 疑惑：一边眉毛挑得老高、另一边压下来；眨眼、飞吻：眨的那边压一点
        puzzled * (mine ? 18 : -6) + Math.max(wink, kiss) * (mine ? -4 : 2)
      const sideTurn = smug * (mine ? -12 : 4) + 10 * dizzy * s * Math.sin(TAU * 0.8 * t) + disgust * (mine ? -30 : 10) + puzzled * (mine ? -14 : -12)
      const at = onFace(s * (BROW_X - 6 * angry - 8 * furious), BROW_Y + browLift + sideLift + lookY * 4, 3.5)
      const turn = browTurn + sideTurn
      // Q 版表情：眉毛收起来（参考图里被刘海挡着）
      const browShow = (1 - smoothstep(0.3, 0.7, bangs)) * (reaction ? 1 - smoothstep(0.45, 0.92, natural) : 1)
      squashed.push(part(`brow${s}`, ball ? 'glassesBall/brow' : 'brow', at.position, [at.rotation[0], at.rotation[1], s < 0 ? turn : -turn], browShow > 0.01 ? uniform(browShow) : hidden(), browMat))
    }
  }

  // 眼睛：椭圆的黑眼珠 + 两个高光；开心拉满变成笑眯眯的 ∩；晕 / 爱心 / 星星 / 大哭（><）/ 调皮眨眼换成别的样子
  const eyeSize = 1 + 0.18 * surprise - 0.06 * sad - 0.04 * angry + 0.05 * love + 0.22 * sparkle - 0.06 * furious
  // 害怕：眼珠缩成小点
  const shrink = 1 - 0.45 * scared
  const pupilSize = ball ? clamp(num(node, 'pupilSize', frame, D.ball.pupilSize) / 100, 0.4, 1.7) : 1
  const squint = smoothstep(0.35, 0.8, happy)
  const arc = happy >= content ? smoothstep(0.38, 0.75, happy) : 0
  // 满足：眼睛闭成两道往下弯的 ‿（和开心的 ∩ 反着）
  const calmSquint = smoothstep(0.35, 0.8, content)
  const calm = content > happy ? smoothstep(0.38, 0.75, content) : 0
  const closedArc = Math.max(arc, calm)
  // 期待：眼睛里多几颗高光，一闪一闪
  const shine = sparkle * (1 + 0.12 * Math.sin(TAU * 2.4 * t))
  const [ew, eh, ed] = P.eye
  const eyeFront = (x: number, y: number): number => ed * Math.sqrt(Math.max(0, 1 - (x / ew) ** 2 - (y / eh) ** 2)) + 0.8
  // 困：眼皮最多盖到八成（再往下眼皮边那一圈会整个露出来），剩下的靠眼睛本身眯成一条缝
  const sleepyCover = sleepy > 0 ? sleepy * (0.45 + 0.3 * sleepy) + 0.04 * sleepy * Math.sin((TAU * t) / 3) : 0
  const sleepySquint = 1 - 0.75 * smoothstep(0.55, 1, sleepy)
  for (const s of faceSides) {
    // 这只眼睛换成哪个特殊的样子（取分量最大的那个）
    const specials: Array<[string, number]> = [
      ['spiral', Math.max(dizzy, giddy)],
      ['heart', love],
      ['star', starEyes],
      // >< ：大哭、调皮（眨的那只）、大笑、吐舌头、咬牙忍
      ['chevron', Math.max(cry, s === side ? cheeky : 0, laugh, blep, strain)],
      ['white', Math.max(shock, terrified)],
      ['cross', xEyes],
      ['blankRound', blank],
      ['blankTall', spaceOut],
      ['googly', googly],
      ['sideEye', sideEye],
      ['cute', cute],
      ['crescent', beam],
      ['bead', bead],
      ['bar', barEyes],
      ['slit', cozy],
      ['heh', heh],
      ['bright', bright],
      ['sneer', sneer],
      ['stunned', stunned],
      ['panic', panic],
      ['glare', glare],
      ['puppy', puppy],
      ['annoyed', annoyed],
      ['dreamy', drool],
      // 笑眯眯闭上的 ∩：笑哭两只都闭，飞吻、眨眼只闭一只
      ['closed', Math.max(lolcry, s === side ? Math.max(kiss, wink) : 0)],
      ['bawl', bawl],
      ['sick', sick],
      ['ring', cringe]
    ]
    const [specialId, specialRaw] = specials.reduce((best, item) => (item[1] > best[1] ? item : best), ['', 0] as [string, number])
    // 同一只眼一次只显示一种轮廓。交接处轻微收眼，避免双眼皮叠影和缩成针尖。
    const special = specialRaw >= 0.5
    const specialScale = special ? lerp(0.79, 1, smoothstep(0.5, 0.8, specialRaw)) : 0
    const closed = closedArc >= 0.5
    const fade = special || closed ? 0 : 1
    const squintY = (1 - 0.92 * Math.max(squint, calmSquint)) * (1 - 0.38 * smoothstep(0.25, 0.5, specialRaw))
    let ovalY = eyeOpen * squintY * (1 - 0.25 * angry) * (1 - 0.3 * furious) * (1 - 0.1 * sad) * (1 - 0.93 * speechless) * sleepySquint
    if (ball && !special) {
      const cover = 0.38 * smug + 0.32 * disgust + 0.3 * scheming + 0.42 * sleepyCover + (s === side ? 0 : 0.3 * puzzled)
      const opening = closed || sleepy > 0.96 ? 0 : clamp01(ovalY * (1 - cover) * (1 + 0.55 * surprise + 0.25 * sparkle))
      const slant = s * clamp(sad - angry - furious - 0.7 * scheming - 0.6 * pout, -1, 1) * (1 - blink)
      const pupil = pupilSize * shrink
      const laughingToHappy = reaction === 'laughingBall' && happy > 0 && natural + happy > 0.8 && node.params?.eyeOpen === undefined
      const curve = laughingToHappy ? 1 : arc - calm - 0.35 * sleepy
      if (reaction) {
        const wink = clamp01(num(node, 'winkAmount', frame, pose.winkAmount) / 100)
        const eye = inkMaterial({
          kind: 'reactionEye', actor: reaction, side: s, open: laughingToHappy ? 0 : opening, lookX, lookY, pupil,
          brows: showBrows && nativeBrow, wink, natural, slant, curve, shine
        })
        squashed.push(part('face' + s, 'reaction/patch' + s, [0, 0, 0], [0, 0, 0], [1, 1, 1], eye))
      } else {
        const eye = inkMaterial({ kind: 'characterEye', x: lookX, y: lookY, open: opening, slant, pupil, shine, curve })
        squashed.push(part('eyePatch' + s, 'glassesBall/eye' + s, [0, 0, 0], [0, 0, 0], [1, 1, 1], eye))
      }
      continue
    }
    ovalY = Math.max(0.07, ovalY)
    const glint = smoothstep(0.35, 0.6, ovalY) * fade
    const sx = eyeSize * (1 + 0.04 * happy) * (1 + 0.15 * speechless) * shrink * fade
    const sy = eyeSize * ovalY * shrink * fade
    // 镜框和球眼的位置固定。视线移动瞳孔，不能把整只眼睛推出镜框。
    const gaze = ball ? 0 : fruit === 'banana' ? 0.55 : 1
    const at = onFace(s * EYE_X + lookX * 22 * gaze, EYE_Y + lookY * 16 * gaze - 6 * sad, 2)
    const children: SceneObject[] = [
      group(`eye${s}/shape`, [0, 0, 0], [0, 0, 0], sy > 0 && sx > 0 ? [sx, sy, 1] : hidden(), [
        part(`eye${s}/ball`, 'eye', [0, 0, 0], [0, 0, 0], [1, 1, 1], eyeMat),
        part(`eye${s}/glint1`, 'glint', [-8, 15, eyeFront(-8, 15)], [0, 0, 0], glint > 0 ? flat(0.85 * glint * (1 + 0.35 * shine)) : hidden(), glintMat),
        part(`eye${s}/glint2`, 'glint', [9, -15, eyeFront(9, -15)], [0, 0, 0], glint > 0 ? [0.42 * glint, 0.42 * glint, 1] : hidden(), glintMat),
        ...(shine > 0.01 && glint > 0
          ? [
            part(`eye${s}/glint3`, 'glint', [11, 17, eyeFront(11, 17)], [0, 0, 0], flat(0.45 * shine * glint), glintMat),
            part(`eye${s}/glint4`, 'glint', [-10, -19, eyeFront(-10, -19)], [0, 0, 0], flat(0.3 * shine * glint), glintMat),
            part(`eye${s}/glint5`, 'glint', [-1, 1, eyeFront(-1, 1)], [0, 0, 0], flat(0.2 * shine * glint), glintMat)
          ]
          : [])
      ]),
      part(`eye${s}/arc`, 'eyeArc', [0, 6, 1], [0, 0, 0], closed && !special && arc > 0 ? [eyeSize, eyeSize, 1] : hidden(), eyeMat)
    ]
    if (closed && !special && calm > 0) {
      children.push(part(`eye${s}/calm`, 'eyeArc', [0, -2, 1], [0, 0, 180], [eyeSize, eyeSize, 1], eyeMat))
    }
    if (specialScale > 0.001) {
      // Q 版眼睛也跟着眨（「睁眼」参数、自动眨眼）：竖着压扁
      const lidY = Math.max(0.08, eyeOpen)
      /** 眼白 + 粗黑边（gx、gy = 眼白按 P.eyeWhite 的倍数），extra 是放在眼白前面的东西（坐标按眼白缩放之后的毫米） */
      const whiteEye = (
        name: string,
        gx: number,
        gy: number,
        blinkY: number,
        extra: (sx: number, sy: number) => SceneObject[],
        rim: 'eyeRimBold' | 'eyeRim' = 'eyeRimBold'
      ): SceneObject => {
        const kx = specialScale * gx
        const ky = specialScale * gy * blinkY
        return group(`eye${s}/${name}`, [0, 0, 0], [0, 0, 0], [kx, ky, 1], [
          part(`eye${s}/${name}/ball`, 'eyeWhite', [0, 0, 0], [0, 0, 0], [1, 1, 1], whiteMat),
          part(`eye${s}/${name}/rim`, rim, [0, 0, 0], [0, 0, 0], [1, 1, 1], eyeMat),
          ...extra(gx, gy)
        ])
      }
      /**
       * 盖在眼白（按 gx、gy 缩放过）上的眼皮：cover = 盖住几成，lean = 眼角往里压多少度（正 = 眉心那头低，生气的 V），
       * below = 从下往上盖（下眼皮）；眼皮边那道线是黑的
       */
      const whiteLid = (name: string, gx: number, gy: number, cover: number, lean: number, below = false): SceneObject => {
        const [wa, wb] = P.eyeWhite
        const L = P.lid
        const droop = Math.asin(clamp(2 * cover - 1, -1, 1)) / RAD
        const rot: Vec3 = below ? [-droop, 0, 180 - s * lean] : [droop, 0, s * lean]
        return group(`eye${s}/${name}`, [0, 0, 0], [0, 0, 0], [specialScale * (wa * gx * L.grow + L.pad + P.eyeRim), specialScale * (wb * gy * L.grow + L.pad + P.eyeRim), wd * L.depth + L.pad + 3], [
          part(`eye${s}/${name}/skin`, 'lid', [0, 0, 0], rot, [1, 1, 1], lidMat),
          part(`eye${s}/${name}/line`, 'lidRing', [0, 0, 0], rot, [1, 1, 1], eyeMat)
        ])
      }
      /** 眼白前面的一个圆片（黑眼珠）：半径 r 毫米、圆心 (x, y)，在按 (gx, gy) 缩放过的眼白里 */
      const disc = (name: string, gx: number, gy: number, r: number, x: number, y: number, z: number, mat: MaterialDesc): ModelDesc =>
        part(name, 'eye', [x / gx, y / gy, z], [0, 0, 0], [r / (P.eye[0] * gx), r / (P.eye[1] * gy), 0.1], mat)
      const wd = P.eyeWhite[2]
      if (specialId === 'spiral') {
        // 晕乎乎的螺旋眼比晕的大一圈
        const k = specialScale * (giddy > dizzy ? 1.55 : 1)
        children.push(part(`eye${s}/spiral`, 'spiral', [0, 0, 2], [0, 0, -s * 430 * t], [k, k, 1], eyeMat))
      } else if (specialId === 'cross') {
        // 叉叉眼：两道粗黑线
        children.push(part(`eye${s}/cross`, 'cross', [0, 0, 2], [0, 0, 0], [specialScale * 1.3, specialScale * 1.3, 1], eyeMat))
      } else if (specialId === 'blankRound') {
        // 呆住：圆圆的白眼、粗黑边，没有眼珠
        children.push(whiteEye('blankRound', 1.3, 1.03, lidY, () => []))
      } else if (specialId === 'blankTall') {
        // 放空：竖长的白眼、粗黑边，没有眼珠
        children.push(whiteEye('blankTall', 0.85, 1.13, lidY, () => []))
      } else if (specialId === 'googly') {
        // 瞪眼：又大又圆的白眼 + 粗黑边 + 一颗大黑眼珠（跟着视线挪一点）
        children.push(
          whiteEye('googly', 1.42, 1.13, lidY, (gx, gy) => [
            disc(`eye${s}/googly/pupil`, gx, gy, Math.min(31, 25 * pupilSize), clamp(lookX * 8, -8, 8), clamp(lookY * 8, -8, 8), wd + 0.6, eyeMat)
          ])
        )
      } else if (specialId === 'sideEye') {
        // 斜眼：扁扁的白眼，上半截被平平的眼皮压着，黑眼珠挤到一边（两只眼都往同一边瞟）
        const gx = 1.4
        const gy = 0.82
        children.push(whiteEye('sideEye', gx, gy, lidY, () => [disc(`eye${s}/sideEye/iris`, gx, gy, Math.min(23, 21 * pupilSize), side * 15, -5, wd + 0.8, eyeMat)]))
        const [wa, wb] = P.eyeWhite
        const L = P.lid
        const cover = 0.42
        const droop = Math.asin(2 * cover - 1) / RAD
        children.push(
          group(`eye${s}/sideEye/lid`, [0, 0, 0], [0, 0, 0], [specialScale * (wa * gx * L.grow + L.pad + P.eyeRimBold), specialScale * (wb * gy * lidY * L.grow + L.pad + P.eyeRimBold), wd * L.depth + L.pad + 3], [
            part(`eye${s}/sideEye/lid/skin`, 'lid', [0, 0, 0], [droop, 0, s * 4], [1, 1, 1], lidMat),
            part(`eye${s}/sideEye/lid/line`, 'lidRing', [0, 0, 0], [droop, 0, s * 4], [1, 1, 1], eyeMat)
          ])
        )
      } else if (specialId === 'cute') {
        // 卖萌：大眼睛 = 黑眼眶 + 蓝眼仁（下半截浅）+ 深色瞳孔 + 三个高光 + 上沿一道粗睫毛
        const k = specialScale * 1.32
        children.push(
          group(`eye${s}/cute`, [0, 0, 0], [0, 0, 0], [k, k * lidY, 1], [
            part(`eye${s}/cute/ball`, 'eye', [0, 0, 0], [0, 0, 0], [1, 1, 1], eyeMat),
            part(`eye${s}/cute/iris`, 'eye', [0, -3, 11.6], [0, 0, 0], [0.8, 0.8, 0.1], irisMat),
            part(`eye${s}/cute/irisLow`, 'eye', [0, -16, 12.4], [0, 0, 0], [0.6, 0.36, 0.08], irisLightMat),
            part(`eye${s}/cute/pupil`, 'eye', [0, 5, 13.1], [0, 0, 0], [0.44, 0.4, 0.08], pupilMat),
            part(`eye${s}/cute/glint1`, 'glint', [-8, 15, 14.4], [0, 0, 0], flat(1.05), glintMat),
            part(`eye${s}/cute/glint2`, 'glint', [9, -17, 14.4], [0, 0, 0], flat(0.55), glintMat),
            part(`eye${s}/cute/glint3`, 'glint', [11, 9, 14.4], [0, 0, 0], flat(0.32), glintMat),
            part(`eye${s}/cute/lash`, 'lash', [0, 0, 5], [0, 0, 0], [1, 1, 1], eyeMat)
          ])
        )
      } else if (specialId === 'crescent') {
        // 眯眼笑：粗粗的 ◠
        children.push(part(`eye${s}/crescent`, 'crescent', [0, 2, 2], [0, 0, 0], [specialScale * 1.3, specialScale * 1.3, 1], eyeMat))
      } else if (specialId === 'bead') {
        // 豆豆眼：纯黑、没有高光；几种按分量混大小（张嘴的大圆、微笑的大竖椭圆、小竖椭圆、虎牙的小圆点）
        const sizes: Array<[number, number, number]> = [
          [beadOpen, 40, 40],
          [beadSmile, 31, 44],
          [beadSmall, 22, 31],
          [fang, 16, 16]
        ]
        const total = sizes.reduce((sum, [w]) => sum + w, 0) || 1
        const bw = sizes.reduce((sum, [w, x]) => sum + w * x, 0) / total
        const bh = sizes.reduce((sum, [w, , y]) => sum + w * y, 0) / total
        children.push(part(`eye${s}/bead`, 'eye', [0, -2, 0], [0, 0, 0], [(specialScale * bw) / P.eye[0], (specialScale * bh * lidY) / P.eye[1], 0.6], beadMat))
      } else if (specialId === 'bar') {
        // 竖条眼：两根黑竖条
        children.push(part(`eye${s}/bar`, 'barEye', [0, 0, 2], [0, 0, 0], [specialScale, specialScale * lidY, 1], beadMat))
      } else if (specialId === 'slit') {
        // 惬意：眯成一道往下兜的线 ︶，眼尾往外下方带一笔睫毛
        children.push(
          group(`eye${s}/slit`, [0, -6, 2], [0, 0, 0], [specialScale, specialScale, 1], [
            part(`eye${s}/slit/line`, 'eyeSlit', [0, 0, 0], [0, 0, 0], [1, 1, 1], eyeMat),
            part(`eye${s}/slit/lash`, 'ball', [s * (P.eyeSlit.half + 4), P.eyeSlit.sag / 2 - 2.5, 0], [0, 0, -s * 32], [8, 2.3, 1.6], eyeMat)
          ])
        )
      } else if (specialId === 'heh') {
        // 嘿嘿：扁扁的眼白、平平的上眼皮压下来一半，小黑眼珠贴着眼皮底下盯着人
        const gx = 1.36
        const gy = 0.8
        children.push(whiteEye('heh', gx, gy, lidY, () => [disc(`eye${s}/heh/pupil`, gx, gy, 9.5, clamp(lookX * 6, -8, 8), -4, wd + 0.8, eyeMat)], 'eyeRim'))
        children.push(whiteLid('heh/lid', gx, gy * lidY, 0.46, 7))
      } else if (specialId === 'bright') {
        // 憧憬：大大的绿眼睛 = 黑眼眶 + 深绿外圈 + 浅绿眼仁 + 深绿内圈 + 小瞳孔 + 一大几小的高光，上沿粗睫毛；
        // 下眼皮被笑起来的脸颊往上顶一点
        const kx = specialScale * 1.32
        const ky = specialScale * 1.26 * lidY
        const pop = 1 + 0.18 * Math.sin(TAU * 2.2 * t + s)
        children.push(
          group(`eye${s}/bright`, [0, 0, 0], [0, 0, 0], [kx, ky, 1], [
            part(`eye${s}/bright/ball`, 'eye', [0, 0, 0], [0, 0, 0], [1, 1, 1], eyeMat),
            part(`eye${s}/bright/iris`, 'eye', [0, -2, 11.6], [0, 0, 0], [0.86, 0.88, 0.1], irisGreenMat),
            part(`eye${s}/bright/irisLight`, 'eye', [0, -4, 12.3], [0, 0, 0], [0.66, 0.66, 0.08], irisGreenLightMat),
            part(`eye${s}/bright/ring`, 'eye', [0, -3, 12.9], [0, 0, 0], [0.42, 0.42, 0.06], irisGreenMat),
            part(`eye${s}/bright/pupil`, 'eye', [0, -3, 13.5], [0, 0, 0], [0.24, 0.24, 0.06], pupilGreenMat),
            part(`eye${s}/bright/glint1`, 'glint', [-9, 15, 14.6], [0, 0, 0], flat(1.15), glintMat),
            part(`eye${s}/bright/glint2`, 'glint', [10, -16, 14.6], [0, 0, 0], flat(0.5), glintMat),
            part(`eye${s}/bright/glint3`, 'glint', [12, 12, 14.6], [0, 0, 0], flat(0.3 * pop), glintMat),
            part(`eye${s}/bright/glint4`, 'glint', [-11, -9, 14.6], [0, 0, 0], flat(0.24 * pop), glintMat),
            part(`eye${s}/bright/lash`, 'lash', [0, 0, 5], [0, 0, 0], [1, 1, 1], eyeMat)
          ])
        )
      } else if (specialId === 'sneer') {
        // 嘲笑：眯成一条缝 —— 上面一道粗粗的拱线 ⌒、下面一道细一点的 ︶，缝里一颗小黑眼珠斜着瞟人；眼尾往下耷拉
        const k = specialScale
        const squeeze = Math.max(0.3, lidY)
        children.push(
          group(`eye${s}/sneer`, [0, -4, 2], [0, 0, -s * 8], [k, k, 1], [
            part(`eye${s}/sneer/upper`, 'eyeSlit', [0, 7 * squeeze, 0], [0, 0, 180], [1.12, 1.1, 1], eyeMat),
            part(`eye${s}/sneer/lower`, 'eyeSlit', [0, -7 * squeeze, 0], [0, 0, 0], [0.86, 0.62, 1], eyeMat),
            part(`eye${s}/sneer/pupil`, 'eye', [-side * 9, -1, 0], [0, 0, 0], [7.5 / P.eye[0], (7.5 * squeeze) / P.eye[1], 0.25], eyeMat)
          ])
        )
      } else if (specialId === 'stunned') {
        // 吓呆：又大又圆的眼白、细黑边，眼珠缩成一个小小的绿点（中间一点黑）
        const gx = 1.22
        const gy = 1.18
        const px = clamp(lookX * 8, -8, 8)
        const py = 2 + clamp(lookY * 8, -8, 8)
        children.push(
          whiteEye('stunned', gx, gy, lidY, () => [
            disc(`eye${s}/stunned/iris`, gx, gy, 10, px, py, wd + 0.8, irisGreenMat),
            disc(`eye${s}/stunned/pupil`, gx, gy, 4.6, px, py, wd + 1.5, eyeMat)
          ], 'eyeRim')
        )
      } else if (specialId === 'panic') {
        // 慌张：圆眼白、细黑边，大一圈的绿眼仁（深绿边）+ 小瞳孔 + 一点高光，一直在抖
        const gx = 1.1
        const gy = 1.06
        const n = frame * 2 + (s > 0 ? 1 : 0)
        const px = clamp(lookX * 8, -8, 8) + 2.2 * (2 * hash01(n, seed ^ 0x6d1) - 1)
        const py = clamp(lookY * 8, -8, 8) + 2.2 * (2 * hash01(n, seed ^ 0x2b9) - 1)
        children.push(
          whiteEye('panic', gx, gy, lidY, () => [
            disc(`eye${s}/panic/ring`, gx, gy, 18, px, py, wd + 0.8, pupilGreenMat),
            disc(`eye${s}/panic/iris`, gx, gy, 15.5, px, py, wd + 1.4, irisGreenMat),
            disc(`eye${s}/panic/pupil`, gx, gy, 5, px, py, wd + 2, eyeMat),
            disc(`eye${s}/panic/glint`, gx, gy, 3.6, px - 6, py + 6, wd + 2.6, glintMat)
          ], 'eyeRim')
        )
      } else if (specialId === 'glare') {
        // 怒瞪：眼白 + 小黑眼珠，上眼皮斜着狠狠压下来（眉心那头低，V 字）
        const gx = 1.26
        const gy = 0.95
        children.push(whiteEye('glare', gx, gy, lidY, () => [disc(`eye${s}/glare/pupil`, gx, gy, 8.5, -s * 3 + clamp(lookX * 6, -6, 6), -7, wd + 0.8, eyeMat)], 'eyeRim'))
        children.push(whiteLid('glare/lid', gx, gy * lidY, 0.44, 26))
      } else if (specialId === 'puppy') {
        // 委屈：大大的黑眼珠 + 一大一小两个大高光，眼睛下沿汪着一包眼泪（一闪一闪）
        const k = specialScale * 1.22
        const shimmer = 1 + 0.08 * Math.sin(TAU * 3 * t + s)
        children.push(
          group(`eye${s}/puppy`, [0, 0, 0], [0, 0, 0], [k, k * lidY, 1], [
            part(`eye${s}/puppy/ball`, 'eye', [0, 0, 0], [0, 0, 0], [1, 1, 1], eyeMat),
            part(`eye${s}/puppy/glint1`, 'glint', [-7, 13, eyeFront(-7, 13)], [0, 0, 0], flat(1.45 * shimmer), glintMat),
            part(`eye${s}/puppy/glint2`, 'glint', [9, -14, eyeFront(9, -14)], [0, 0, 0], flat(0.8 * shimmer), glintMat),
            part(`eye${s}/puppy/glint3`, 'glint', [12, 6, eyeFront(12, 6)], [0, 0, 0], flat(0.35), glintMat),
            part(`eye${s}/puppy/tears`, 'ball', [0, -31, eyeFront(0, -31) + 1], [0, 0, 0], [21, 7 * shimmer, 3], tearMat)
          ])
        )
      } else if (specialId === 'annoyed') {
        // 不爽：眼白 + 平平的上眼皮压下一半（眼尾那头稍微低），小黑眼珠贴着眼皮底下
        const gx = 1.3
        const gy = 0.86
        children.push(whiteEye('annoyed', gx, gy, lidY, () => [disc(`eye${s}/annoyed/pupil`, gx, gy, 9, clamp(lookX * 6, -8, 8), -9, wd + 0.8, eyeMat)], 'eyeRim'))
        children.push(whiteLid('annoyed/lid', gx, gy * lidY, 0.5, -4))
      } else if (specialId === 'dreamy') {
        // 馋：眼睛闭成拱起来的一道 ⌒（美滋滋地想着吃的）
        children.push(part(`eye${s}/dreamy`, 'eyeSlit', [0, 4, 2], [0, 0, 180], [specialScale * 1.05, specialScale * 1.25, 1], eyeMat))
      } else if (specialId === 'closed') {
        // 笑眯眯闭上的 ∩（笑哭的粗一点）
        const k = specialScale * eyeSize * (1 + 0.15 * lolcry)
        children.push(part(`eye${s}/closed`, 'eyeArc', [0, 6, 1], [0, 0, 0], [k, k, 1], eyeMat))
      } else if (specialId === 'bawl') {
        // 泪崩：圆圆的白眼、粗黑边，没有眼珠（哭傻了）
        children.push(whiteEye('bawl', 1.12, 1.0, lidY, () => []))
      } else if (specialId === 'sick') {
        // 想吐：眼白 + 小眼珠，上眼皮耷拉下来、眉心那头抬起（难受）
        const gx = 1.14
        const gy = 0.86
        children.push(whiteEye('sick', gx, gy, lidY, () => [disc(`eye${s}/sick/pupil`, gx, gy, 8, 0, -9, wd + 0.8, eyeMat)], 'eyeRim'))
        children.push(whiteLid('sick/lid', gx, gy * lidY, 0.45, -14))
      } else if (specialId === 'ring') {
        // 尬笑：小小的白圆眼、粗黑边、正中一个小黑点，往上挪一点（瞪得眼睛都往上跑了）
        children.push(
          group(`eye${s}/ringAt`, [0, 10, 0], [0, 0, 0], undefined, [
            whiteEye('ring', 0.8, 0.76, lidY, (gx, gy) => [disc(`eye${s}/ring/pupil`, gx, gy, 4.6, 0, 0, wd + 0.8, eyeMat)])
          ])
        )
      } else if (specialId === 'heart') {
        const beat = 1 + 0.12 * Math.max(0, Math.sin(TAU * 2.2 * t)) ** 2
        children.push(part(`eye${s}/heart`, 'heart', [0, -2, 3], [0, 0, 0], uniform(specialScale * beat * 1.05), heartEyeMat))
      } else if (specialId === 'star') {
        const twinkle = 1 + 0.08 * Math.sin(TAU * 3 * t + s)
        children.push(part(`eye${s}/star`, 'star', [0, 0, 3], [0, 0, 9 * Math.sin(TAU * 1.3 * t)], uniform(specialScale * twinkle), starEyeMat))
      } else if (specialId === 'white') {
        // 震惊 / 惊恐：瞪圆的眼白 + 黑边，眼珠缩成一个小黑点（惊恐时眼珠一直在抖）
        const [wa, wb, wd] = P.eyeWhite
        const k = specialScale * (1 + 0.1 * shock)
        const quiver = 2.6 * terrified
        const jx = quiver > 0 ? quiver * (2 * hash01(frame * 2 + (s > 0 ? 1 : 0), seed ^ 0x3a7) - 1) : 0
        const jy = quiver > 0 ? quiver * (2 * hash01(frame * 2 + (s > 0 ? 1 : 0), seed ^ 0x5c1) - 1) : 0
        const px = clamp(lookX * 12 + jx, -0.55 * wa, 0.55 * wa)
        const py = clamp(lookY * 14 + jy, -0.55 * wb, 0.55 * wb)
        const front = wd * Math.sqrt(Math.max(0, 1 - (px / wa) ** 2 - (py / wb) ** 2))
        const dot = (1 - 0.28 * terrified) * pupilSize
        children.push(
          group(`eye${s}/white`, [0, 0, 0], [0, 0, 0], [k, k * lidY, 1], [
            part(`eye${s}/white/ball`, 'eyeWhite', [0, 0, 0], [0, 0, 0], [1, 1, 1], whiteMat),
            part(`eye${s}/white/rim`, 'eyeRim', [0, 0, 0], [0, 0, 0], [1, 1, 1], eyeMat),
            part(`eye${s}/white/pupil`, 'eye', [px, py, front - 1], [0, 0, 0], [0.36 * dot, 0.25 * dot, 0.4], eyeMat)
          ])
        )
      } else {
        // >< ：左边那只眼是 >（尖朝鼻子），右边那只转半圈成 <
        children.push(part(`eye${s}/chevron`, 'chevron', [0, 0, 2], [0, 0, s < 0 ? 0 : 180], [specialScale * eyeSize, specialScale * eyeSize, 1], eyeMat))
      }
    }
    // 眼皮：生气（眼角往里压）、难过（往外耷拉）、得意（半睁）、困（越来越睁不开，闭上是一道 ‿）；
    // 暴怒压得更狠，坏笑眯着、眼角往里压，嫌弃懒懒地耷拉着半睁
    const cover =
      Math.min(
        0.8,
        0.32 * angry + 0.16 * sad + 0.46 * smug + sleepyCover + 0.42 * furious + 0.42 * scheming + 0.4 * disgust +
        // 气鼓鼓瞪着；疑惑眯起一只眼（眉毛压下来的那只）
        0.26 * pout + (s === side ? 0 : 0.34 * puzzled)
      ) *
      fade *
      (1 - closedArc)
    if (cover > 0.01 && sy > 0.05) {
      const L = P.lid
      // 盖住几成 → 眼皮绕横轴转多少：正中那一点的边落在 1 - 2·cover（单位球里）
      const droop = Math.asin(clamp(2 * cover - 1, -1, 1)) / RAD
      const lean = 24 * angry - 16 * sad - 3 * smug + 30 * furious + 14 * scheming - 4 * disgust + 18 * pout + (s === side ? 0 : 8 * puzzled)
      children.push(
        group(`eye${s}/lid`, [0, 0, 0], [0, 0, 0], [ew * sx * L.grow + L.pad, eh * sy * L.grow + L.pad, ed * L.depth + L.pad], [
          part(`eye${s}/lid/skin`, 'lid', [0, 0, 0], [droop, 0, s * lean], [1, 1, 1], lidMat),
          part(`eye${s}/lid/line`, 'lidRing', [0, 0, 0], [droop, 0, s * lean], [1, 1, 1], eyeMat)
        ])
      )
    }
    const symbol = ['chevron', 'closed', 'crescent', 'cross', 'slit', 'dreamy'].includes(specialId) || (specialId === 'spiral' && dizzy >= giddy)
    const eyeScale: Vec3 | undefined = reaction ? (symbol ? [1.89, 1.89, 1] : [1.48, 1.4, 1])
      : ball ? (symbol ? [1.73, 1.5, 1] : [1.18, 0.93, 1])
      : fruit === 'banana' && special ? [0.88, 0.84, 1] : undefined
    squashed.push(group(`eye${s}`, at.position, at.rotation, eyeScale, children))
  }

  // 嘴：闭着是一条弧线（按嘴角弯成 ‿ 或 ⌒，晕 / 害怕 / 惊恐 / 害羞是波浪线，得意是歪嘴笑），张开是 O（普通、惊讶、说话）、D（笑）或倒过来的 D（大哭）；
  // 暴怒、嫌弃咬着牙，坏笑咧开嘴露出上牙
  const wavy = Math.max(dizzy, 0.9 * scared, 0.8 * shy, 0.6 * sweat, terrified, puppy, sick)
  const cat = Math.max(cute, spaceOut)
  const grit = Math.max(furious, 0.9 * disgust)
  const gasp = Math.max(stunned, panic)
  const refMouth = Math.max(heh, glare, sneer, gasp)
  const grimace = Math.max(cringe, strain)
  const mouth3 = Math.max(kiss, grimace, pout, bawl)
  // 说话时用连续开合的嘴，暂停时保留猫嘴、波浪嘴等闭口造型。
  const specialMouth = Math.max(cry, cheeky, blep, fang, scheming, drool,
    driven ? 0 : Math.max(grit, refMouth, mouth3), open < 0.08 ? Math.max(cat, wavy) : 0)
  if (reaction && specialMouth <= 0.45) {
    const mouth = inkMaterial({
      kind: 'reactionMouth', actor: reaction, open, width: mouthWidth, smile, natural,
      round: Math.max(surprise, shock, blank, scared, puzzled, gasp, bawl)
    })
    squashed.push(part('face0', 'reaction/patch0', [0, 0, 0], [0, 0, 0], [1, 1, 1], mouth))
  } else {
    const smirk = fruit === 'glassesBall'
      ? clamp(num(node, 'smirk', frame, pose.smirk) / 100, -1, 1) * clamp(smile * 2, 0, 1)
      : 0
    const at = onFace(ball ? smirk * 17 : lookX * 6, MOUTH_Y, 2)
    let partId: string
    let shape3: Vec3
    let turn = 0
    let half = 0
    let mouthX = 0
    let tongueOk = true
    /** 咬着牙：牙的上下要画几道缝 */
    let gritted = false
    /** 猫猫嘴 ω（卖萌是黑的，放空是粉的） */
    let catMat = mouthMat
    /** 第一批参考图的嘴：嘿嘿咧嘴笑露一排咬着的牙、怒瞪龇牙、嘲笑张嘴露上下两排牙、吓呆 / 慌张张大嘴 */
    let sneerTeeth = false
    /** 嘴绕竖轴转半圈（飞吻的「3」朝另一边鼓） */
    let flipY = 0
    if (!driven && mouth3 > 0.45 && mouth3 >= refMouth && mouth3 >= wavy && mouth3 >= grit && mouth3 >= cat) {
      if (kiss === mouth3) {
        partId = 'mouthKiss'
        shape3 = [1, 1, 1]
        mouthX = 6 * side
        flipY = side > 0 ? 0 : 180
      } else if (grimace === mouth3) {
        // 尬笑咧得宽；咬牙忍窄一点、一直在抖
        partId = 'grimace'
        const f = cringe / Math.max(1e-3, cringe + strain)
        shape3 = [lerp(0.92, 1.08, f), lerp(0.88 * (1 + 0.07 * Math.sin(TAU * 14 * t)), 1, f), 1]
      } else if (pout === mouth3) {
        partId = 'mouthO'
        shape3 = [0.42, 0.34, 1]
      } else {
        partId = 'mouthGasp'
        shape3 = [1.35, 1.2 * (1 + 0.08 * Math.sin(TAU * 7 * t)), 1]
        half = P.mouthGasp.bottom * shape3[1]
      }
      tongueOk = partId === 'mouthGasp'
    } else if (!driven && refMouth > 0.45 && refMouth >= wavy && refMouth >= grit && refMouth >= cat) {
      if (heh === refMouth) {
        partId = 'grin'
        shape3 = [1.1, 1.1 * (1 + 0.5 * open), 1]
      } else if (glare === refMouth) {
        partId = 'snarl'
        shape3 = [1.1, (1 + 0.4 * open) * (1 + 0.05 * Math.sin(TAU * 12 * t)), 1]
      } else if (sneer === refMouth) {
        // 嘲笑：上沿平、下沿圆的张嘴（D），往一边歪，上下各露一排牙；笑得一抽一抽
        partId = 'mouthD'
        shape3 = [1.15, (0.45 + 0.55 * open) * (1 + 0.06 * Math.sin(TAU * 4 * t)), 1]
        half = MOUTH_D_HALF * shape3[1]
        turn = -6 * side
        mouthX = -8 * side
        sneerTeeth = true
      } else {
        // 吓呆的嘴张得大；慌张的小一些、上下打颤
        partId = 'mouthGasp'
        const f = stunned / Math.max(1e-3, stunned + panic)
        const k = 0.45 + 0.55 * open
        shape3 = [lerp(1.1, 1.45, f) * k, lerp(0.9 * (1 + 0.12 * Math.sin(TAU * 9 * t)), 1.25, f) * k, 1]
        half = P.mouthGasp.bottom * shape3[1]
      }
      tongueOk = partId === 'mouthGasp'
    } else if (open < 0.08 && cat > 0.45 && cat >= wavy && cat >= grit) {
      partId = 'mouthCat'
      shape3 = [1.45, 1.45, 1]
      if (spaceOut > cute) catMat = catPinkMat
      tongueOk = false
    } else if (!driven && grit > 0.45 && grit >= wavy) {
      // 暴怒：大大的方嘴咬紧了牙、一直在抖；嫌弃：扁扁的、往一边歪
      const f = furious / Math.max(1e-3, furious + disgust)
      partId = 'mouthBox'
      shape3 = [lerp(1.1, 1.55, f), lerp(0.78, 1.35, f) * (1 + 0.45 * open) * (1 + 0.05 * f * Math.sin(TAU * 12 * t)), 1]
      turn = -9 * side * (1 - f)
      mouthX = -12 * side * (1 - f)
      gritted = true
      tongueOk = false
    } else if (open < 0.08 && wavy > 0.45) {
      partId = 'mouthWave'
      // 惊恐：波浪更大，上下打颤
      // 委屈：小小的、嘴唇一直在抖；想吐：憋着、上下拱
      shape3 = [
        0.7 + 0.25 * scared + 0.15 * dizzy - 0.2 * shy + 0.35 * terrified - 0.12 * puppy + 0.15 * sick,
        0.7 + 0.5 * scared + terrified * (0.9 + 0.35 * Math.sin(TAU * 9 * t)) + puppy * 0.25 * Math.sin(TAU * 6 * t) + sick * (0.3 + 0.3 * Math.sin(TAU * 1.5 * t)),
        1
      ]
      tongueOk = false
    } else if (open < 0.08) {
      const level = Math.min(3, Math.round(Math.abs(smile) * 3))
      partId = `mouthLine${level}`
      shape3 = [1 + 0.3 * happy - 0.25 * surprise + 0.1 * angry - 0.2 * speechless, 1, 1]
      turn = smile < 0 && level > 0 ? 180 : 0
      // 得意：歪着嘴笑
      turn += 14 * smug * side
      mouthX = 10 * smug * side
    } else if (smile > 0.35) {
      partId = 'mouthD'
      // 晕乎乎、豆眼张嘴、小虎牙：Q 版的嘴张得大
      // 大笑、笑哭：嘴咧得更大
      const big = 1 + 0.45 * giddy + 0.4 * beadOpen + 0.35 * fang + 0.3 * roar
      shape3 = [(0.85 + 0.3 * smile) * big, (0.35 + 0.65 * open) * big, 1]
      half = MOUTH_D_HALF * shape3[1]
    } else if (smile < -0.4 && cry > 0.3) {
      // 大哭：嘴咧成倒着的 D
      partId = 'mouthD'
      shape3 = [0.85 + 0.35 * cry, 0.4 + 0.6 * open, 1]
      turn = 180
      tongueOk = false
    } else {
      partId = 'mouthO'
      // 震惊、呆住：嘴张成一个大 O
      const big = (1 + 0.45 * shock) * (1 + 0.5 * blank)
      const sy = (0.3 + 0.7 * open) * (1 - 0.25 * Math.max(0, -smile)) * big
      shape3 = [(0.75 + 0.25 * open) * (1 + 0.2 * Math.max(0, smile) - 0.15 * surprise) * big, sy, 1]
      half = P.mouthO[1] * sy
      // 疑惑：小 o 嘴撇到一边
      if (puzzled > 0) mouthX = -12 * side * puzzled
    }
    // 宽嘴和贴脸的一圈牙同步缩放，避免在窄脸或镜框下伸出轮廓。
    const halfWidth = partId === 'grin' ? P.grin.half : partId === 'snarl' ? P.snarl.half : partId === 'grimace' ? P.grimace.half : 28
    const widthCap = ball ? 65 : fruit === 'banana' ? 60 : 96
    shape3[0] = Math.min(widthCap / halfWidth, shape3[0] * mouthWidth)
    // 震惊的大 O 嘴哑光一点（往后仰的时候亮面会反光，看着发灰）
    // Q 版几种张着的嘴也一样（香蕉脸朝上，亮面嘴反光发灰）
    const matte = Math.max(shock, blank, giddy, beadOpen, fang, barEyes, refMouth, mouth3, roar)
    const shapeMat = partId === 'mouthCat' ? catMat : matte > 0.01 ? material(colors.mouth, lerp(0.35, 0.85, matte)) : mouthMat
    const children: SceneObject[] = [part('mouth/shape', partId, [mouthX, 0, 0], [0, flipY, turn], shape3, shapeMat)]
    // 小虎牙：笑着张开的嘴，上沿一边露出一颗小尖牙
    const fangShow = partId === 'mouthD' && turn === 0 ? smoothstep(0.3, 0.7, fang) : 0
    if (fangShow > 0.01) {
      children.push(
        part('mouth/fang', 'fang', [side * 0.42 * P.mouthD.half * shape3[0], half - 1.2 * shape3[1], 2.4], [0, 0, 0], [fangShow, fangShow * Math.min(1.2, shape3[1] * 1.4), 1], teethMat)
      )
    }
    if (gritted) {
      // 牙：比嘴小一圈的白方块，中间一道横缝、三道竖缝（缝和嘴一个颜色）
      const tw = P.teeth.half * shape3[0]
      const th = P.teeth.height * shape3[1]
      const front = 2.2 + 1.6
      const rows: SceneObject[] = [
        part('mouth/teeth/white', 'teeth', [0, 0, 2.2], [0, 0, 0], [shape3[0], shape3[1], 1], teethMat),
        part('mouth/teeth/gap', 'ball', [0, 0, front], [0, 0, 0], [tw * 0.96, 1.3, 0.8], mouthMat)
      ]
      for (const [i, k] of [-0.5, 0, 0.5].entries()) {
        rows.push(part(`mouth/teeth/gap${i}`, 'ball', [k * tw, 0, front], [0, 0, 0], [1.2, th * 0.96, 0.8], mouthMat))
      }
      children.push(group('mouth/teeth', [mouthX, 0, 0], [0, 0, turn], undefined, rows))
    }
    // 嘿嘿 / 怒瞪：带子形状的嘴里一排咬着的牙 + 牙缝（跟着嘴一起缩放）
    if (partId === 'grin' || partId === 'snarl' || partId === 'grimace') {
      children.push(
        group('mouth/band', [mouthX, 0, 0], [0, 0, turn], shape3, [
          part('mouth/band/teeth', `${partId}Teeth`, [0, 0, 2.2], [0, 0, 0], [1, 1, 1], teethMat),
          part('mouth/band/lines', `${partId}Lines`, [0, 0, 3.6], [0, 0, 0], [1, 1, 1], mouthMat)
        ])
      )
    }
    // 嘲笑：张着的嘴里上下各露一排牙
    if (sneerTeeth) {
      // 上牙贴着平的上沿，下牙在圆的下沿（窄一些）
      const band = Math.min(6.5, 0.36 * half)
      const top = half - 1.5 * shape3[1] - 0.6
      const low = -half + 2.2 * shape3[1] + 0.6
      const w = P.mouthD.half * shape3[0]
      children.push(
        group('mouth/sneerTeeth', [mouthX, 0, 0], [0, 0, turn], undefined, [
          part('mouth/sneerTeeth/top', 'teeth', [0, top - band / 2, 2.2], [0, 0, 0], [(0.84 * w) / P.teeth.half, band / (2 * P.teeth.height), 1], teethMat),
          part('mouth/sneerTeeth/bottom', 'teeth', [0, low + (0.8 * band) / 2, 2.2], [0, 0, 0], [(0.42 * w) / P.teeth.half, (0.8 * band) / (2 * P.teeth.height), 1], teethMat)
        ])
      )
      tongueOk = false
    }
    // 坏笑：咧开的嘴里露出一排上牙（贴着嘴的上沿）
    const grin = partId === 'mouthD' && turn === 0 ? smoothstep(0.3, 0.7, scheming) : 0
    if (grin > 0.01) {
      const band = Math.min(6, 0.38 * 2 * half) * grin
      const top = half - 1.5 * shape3[1] - 0.6
      const sx = (0.84 * P.mouthD.half * shape3[0]) / P.teeth.half
      children.push(part('mouth/upperTeeth', 'teeth', [0, top - band / 2, 2.2], [0, 0, 0], [sx, band / (2 * P.teeth.height), 1], teethMat))
      tongueOk = false
    }
    // 舌头：张大了才露出来，贴在嘴的下半边；调皮的时候吐出来
    const out = smoothstep(0.3, 0.8, Math.max(cheeky, blep)) * (driven ? smoothstep(0.08, 0.4, open) : 1)
    const ts = tongueOk && half > 0 ? smoothstep(0.34, 0.7, open) * (1 - out) : 0
    const tongueY = Math.min(ts, (0.4 * half) / P.tongue[1])
    const tongueShape: Vec3 = ts > 0.09 ? [ts * shape3[0] * 0.9, tongueY, 1] : hidden()
    children.push(part('mouth/tongue', 'tongue', [0, -(half - P.tongue[1] * tongueY - 1.5), 3], [0, 0, 0], tongueShape, tongueMat))
    if (out > 0.01 && tongueOk) {
      children.push(part('mouth/tongueOut', 'tongue', [side * 3, -half - 6 * out, 5], [-25, 0, side * 8], [1.25 * out, 1.9 * out, 2.2 * out], tongueMat))
    }
    if (fruit === 'glassesBall') at.rotation[2] += smirk * 13
    squashed.push(group('mouth', at.position, at.rotation, ball ? [2.05, 1.53, 1] : undefined, children))
  }

  // ── 脸上、头上多出来的东西 ──
  // 大哭：眼泪一颗颗顺着脸往下流
  const tears = smoothstep(0.1, 0.5, cry)
  if (tears > 0.01) {
    for (const s of [-1, 1]) {
      for (let i = 0; i < 3; i += 1) {
        const p = frac(t / 0.9 + i / 3 + (s > 0 ? 0.15 : 0))
        const size = 0.95 * tears * smoothstep(0, 0.12, p) * (1 - smoothstep(0.82, 1, p))
        squashed.push(onSkin(`tear${s}/${i}`, 'tear', s * (EYE_X + 6 + 26 * p), EYE_Y - 34 - 150 * p, 6, 0, size > 0.01 ? [size, size, size] : hidden(), tearMat))
      }
    }
  }
  // 汗珠：尴尬、无语一颗大的挂在头侧面往下滑；害怕、惊恐、怒瞪两边都冒
  const sweatDrop = Math.max(sweat, 0.8 * speechless, 0.6 * scared, 0.7 * terrified, 0.7 * glare, 0.9 * cringe, 0.6 * strain)
  if (sweatDrop > 0.01) {
    const sides = scared > 0.3 || terrified > 0.3 || glare > 0.3 ? [-side, side] : [-side]
    for (const s of sides) {
      const slide = smoothstep(0, 1, frac(t / 2.4 + (s === side ? 0.5 : 0)))
      const y = FOREHEAD_Y - 10 - 30 * slide
      squashed.push(onSkin(`sweat${s}`, 'tear', s * 0.8 * shape.widthAt(y), y, 8, 0, uniform(3.1 * smoothstep(0.1, 0.5, sweatDrop)), tearMat))
    }
  }
  // 生气：头上一个跳动的青筋；暴怒的更大，另一边再爆一个
  // 咬牙忍也憋出一个
  const vein = Math.max(smoothstep(0.45, 0.85, angry), smoothstep(0.3, 0.75, furious), 0.85 * smoothstep(0.4, 0.8, strain))
  if (vein > 0.01) {
    const y = FOREHEAD_Y + 5
    const throb = 1 + 0.16 * Math.max(0, Math.sin(TAU * 2.2 * t))
    squashed.push(onSkin('vein', 'vein', -side * 0.55 * shape.widthAt(y), y, 3, 20, uniform(vein * throb * (1 + 0.3 * furious)), material(colors.vein, 0.4)))
  }
  const vein2 = smoothstep(0.4, 0.8, furious)
  if (vein2 > 0.01) {
    const y = FOREHEAD_Y - 24
    const throb = 1 + 0.18 * Math.max(0, Math.sin(TAU * 2.2 * t + 1.7))
    squashed.push(onSkin('vein2', 'vein', side * 0.66 * shape.widthAt(y), y, 3, -15, uniform(0.95 * vein2 * throb), material(colors.vein, 0.4)))
  }
  // 无语：额头上三道黑线
  const gloom = smoothstep(0.3, 0.7, speechless)
  if (gloom > 0.01) {
    for (const [i, dx] of [-38, 0, 38].entries()) {
      squashed.push(onSkin(`gloom${i}`, 'ball', dx - side * 30, FOREHEAD_Y + 6 - 10 * (1 - gloom), 2.5, 90, [28 * gloom, 2.4, 1.6], gloomMat))
    }
  }
  // 惊恐：额头上一排发青的竖线（吓得脸发青）
  const fear = smoothstep(0.3, 0.7, terrified)
  if (fear > 0.01) {
    for (const [i, dx] of [-60, -20, 20, 60].entries()) {
      const len = (i === 1 || i === 2 ? 30 : 24) * fear
      squashed.push(onSkin(`fear${i}`, 'ball', dx, FOREHEAD_Y + 8 - (i === 1 || i === 2 ? 0 : 6) - 10 * (1 - fear), 2.5, 90, [len, 2.6, 1.6], fearMat))
    }
  }

  // 怒瞪：额头到眼睛上面一排深色的竖线（气得脸都黑了）
  const glareLines = smoothstep(0.3, 0.7, glare)
  if (glareLines > 0.01) {
    const y0 = EYE_Y + (ball ? 112 : 72)
    const w = Math.min(0.52 * shape.widthAt(y0), 125)
    for (let i = 0; i < 9; i += 1) {
      const u = -1 + (2 * i) / 8
      const len = (i % 2 ? 17 : 23) * glareLines
      squashed.push(onSkin(`glare${i}`, 'ball', u * w, y0 + (i % 2 ? 4 : 0) - 8 * (1 - glareLines), 2.5, 90, [len, 2.3, 1.5], gloomMat))
    }
  }
  // 嘿嘿：两只眼睛底下各一道弯弯的眼袋线
  const bags = smoothstep(0.4, 0.8, heh)
  if (bags > 0.01) {
    for (const s of [-1, 1]) {
      squashed.push(onSkin(`bag${s}`, 'ball', s * EYE_X + (ball ? 0 : lookX * 22) + s * 4, EYE_Y - 47, 2.5, s * 10, [15 * bags, 1.9, 1.3], eyeMat))
    }
  }
  // 嘲笑：鼻梁上皱起来的几道短横线
  const wrinkle = smoothstep(0.4, 0.8, sneer)
  if (wrinkle > 0.01) {
    for (const [i, [dy, len]] of ([[-6, 9], [4, 11], [14, 8]] as Array<[number, number]>).entries()) {
      squashed.push(onSkin(`wrinkle${i}`, 'ball', 0, EYE_Y + dy, 2.5, 0, [len * wrinkle, 1.7, 1.3], eyeMat))
    }
  }

  // ── 第三批脸上的东西 ──
  // 泪崩：两道眼泪像瀑布一样从眼睛底下一路流下来（一节节的水流，边上晃）
  const streams = smoothstep(0.3, 0.7, bawl)
  if (streams > 0.01) {
    for (const s of [-1, 1]) {
      for (let i = 0; i < 7; i += 1) {
        const y = EYE_Y - (reaction ? 54 : fruit === 'banana' ? 32 : 40) - 22 * i
        const wob = 3 * Math.sin(TAU * (2.2 * t - 0.35 * i) + s)
        const w = (8 + 1.6 * i) * streams * (1 + 0.12 * Math.sin(TAU * (3 * t - 0.5 * i)))
        squashed.push(onSkin(`stream${s}/${i}`, 'ball', s * (EYE_X + 2 + 2 * i) + wob, y, 3, 0, [w, 15 * streams, 2.6], tearMat))
      }
    }
  }
  // 馋：嘴角挂着一滴口水，慢慢拉长、掉下去再冒出来
  const slobber = smoothstep(0.4, 0.8, drool)
  if (slobber > 0.01) {
    const p = frac(t / 1.8)
    const grow = smoothstep(0, 0.8, p)
    const k = slobber * (1 - smoothstep(0.9, 1, p))
    squashed.push(
      onSkin('drool', 'tear', side * 20, MOUTH_Y - 14 - 12 * grow, 6, 0, k > 0.01 ? [0.85 * k, (0.9 + 1.1 * grow) * k, 0.85 * k] : hidden(), material('#dff6ff', 0.05, { opacity: 0.85, alphaMode: 'blend' }))
    )
  }
  // 气鼓鼓：两边脸颊鼓起来（果皮颜色带一点红，跟着一鼓一鼓）
  const puff = smoothstep(0.3, 0.7, pout)
  if (puff > 0.01) {
    const k = puff * Math.min(1, Math.max(0.6, shape.widthAt(CHEEK_Y) / 300)) * (1 + 0.05 * Math.sin(TAU * 1.3 * t))
    const puffMat = material(mixColor(bodyColor, colors.blush, 0.3), spec.roughness)
    for (const s of [-1, 1]) {
      squashed.push(onSkin(`puff${s}`, 'ball', s * (CHEEK_X - 6), CHEEK_Y + 4, -16 * k, 0, [44 * k, 36 * k, 26 * k], puffMat))
    }
  }
  // 想吐：眼睛底下几道发绿的竖线
  const queasy = smoothstep(0.3, 0.7, sick)
  if (queasy > 0.01) {
    const greenMat = material('#6fc23a', 0.5, { opacity: 0.9, alphaMode: 'blend' })
    for (const s of [-1, 1]) {
      for (const [i, dx] of [-16, 0, 16].entries()) {
        squashed.push(onSkin(`queasy${s}/${i}`, 'ball', s * EYE_X + dx, EYE_Y - 52 + (i === 1 ? -3 : 0), 2.5, 90, [13 * queasy, 2.8, 1.6], greenMat))
      }
    }
  }
  // 眨眼：眨的那只眼睛旁边一颗小星星一闪一闪
  const winkStar = smoothstep(0.4, 0.8, wink)
  if (winkStar > 0.01) {
    const pop = 0.8 + 0.25 * Math.abs(Math.sin(TAU * 1.6 * t))
    squashed.push(onSkin('winkStar', 'star', side * (EYE_X + (reaction ? 75 : 54)), EYE_Y + (ball ? 42 : 30), 6, 15 * Math.sin(TAU * t), uniform(0.42 * winkStar * pop), starEyeMat))
  }

  // 头顶上飘着的（挂在动作层上，不跟着压扁）
  const floating: SceneObject[] = []
  /** 头顶那里的中轴（香蕉弯过去了） */
  const topX = shape.bendAt(shape.rimY)
  // 晕：三颗小星星绕着头转
  const orbit = smoothstep(0.35, 0.75, dizzy)
  if (orbit > 0.01) {
    for (let i = 0; i < 3; i += 1) {
      const a = TAU * (0.6 * t + i / 3)
      floating.push(
        part(`orbit${i}`, 'star', [topX + 0.85 * shape.maxRho * Math.cos(a), shape.rimY + 50 + 12 * Math.sin(2 * a + i), 0.6 * shape.maxRho * Math.sin(a)], [0, 0, 300 * t + 40 * i], uniform(0.62 * orbit), starMat)
      )
    }
  }
  // 爱心眼：头顶冒小爱心
  const hearts = smoothstep(0.4, 0.8, love)
  if (hearts > 0.01) {
    for (let i = 0; i < 2; i += 1) {
      const p = frac(t / 1.8 + i / 2)
      const s = i ? 1 : -1
      const size = 0.62 * hearts * Math.pow(Math.sin(Math.PI * p), 0.6)
      floating.push(part(`heart${i}`, 'heart', [topX + s * (70 + 50 * p) + 15 * Math.sin(TAU * 1.5 * p), shape.rimY + 20 + 170 * p, 40], [0, 0, s * 12], size > 0.01 ? uniform(size) : hidden(), heartMat))
    }
  }
  // 困：Z 一个个飘上去
  const zees = smoothstep(0.45, 0.85, sleepy)
  if (zees > 0.01) {
    for (let i = 0; i < 3; i += 1) {
      const p = frac(t / 2.6 + i / 3)
      const size = (0.5 + 0.7 * p) * zees * smoothstep(0, 0.15, p) * (1 - smoothstep(0.75, 1, p))
      floating.push(part(`zee${i}`, 'zee', [topX + side * (0.55 * shape.maxRho + 70 * p), shape.rimY - 30 + 190 * p, 30], [0, 0, side * (15 - 25 * p)], size > 0.01 ? uniform(size) : hidden(), zeeMat))
    }
  }
  // 气炸了：头顶两边冒白气
  const steam = smoothstep(0.6, 0.95, angry)
  if (steam > 0.01) {
    for (const s of [-1, 1]) {
      for (let i = 0; i < 2; i += 1) {
        const p = frac(t / 1.1 + i / 2 + (s > 0 ? 0.25 : 0))
        const size = (18 + 30 * p) * steam
        floating.push(
          part(`steam${s}/${i}`, 'ball', [topX + s * (0.45 * shape.maxRho + 70 * p), shape.rimY + 10 + 130 * p, 0], [0, 0, 0], uniform(size), material('#ffffff', 0.9, { opacity: 0.8 * (1 - p) ** 1.2 * steam, alphaMode: 'blend' }))
        )
      }
    }
  }
  // 暴怒：头顶两边呼呼地喷气，更大、更快、更多
  const fury = smoothstep(0.3, 0.8, furious)
  if (fury > 0.01) {
    for (const s of [-1, 1]) {
      for (let i = 0; i < 3; i += 1) {
        const p = frac(t / 0.75 + i / 3 + (s > 0 ? 0.17 : 0))
        const size = (24 + 44 * p) * fury
        floating.push(
          part(`fury${s}/${i}`, 'ball', [topX + s * (0.4 * shape.maxRho + 95 * p), shape.rimY + 5 + 175 * p, 0], [0, 0, 0], uniform(size), material('#ffffff', 0.9, { opacity: 0.85 * (1 - p) ** 1.2 * fury, alphaMode: 'blend' }))
        )
      }
    }
  }
  // 晕乎乎：身边一圈黄星星一闪一闪（参考图背景上那些）
  const giddyStars = smoothstep(0.4, 0.8, giddy)
  if (giddyStars > 0.01) {
    const spots: Array<[number, number]> = [[-1.2, 1.0], [1.18, 0.82], [-1.25, 0.25], [1.25, 0.2], [0.8, 1.2]]
    for (const [i, [sx, sy]] of spots.entries()) {
      const p = frac(t / 1.6 + i * 0.37)
      const size = 0.55 * giddyStars * (0.35 + 0.65 * Math.sin(Math.PI * p) ** 2)
      floating.push(part(`giddyStar${i}`, 'star', [topX + sx * shape.maxRho, sy * shape.rimY, 40], [0, 0, 15 * Math.sin(TAU * p) + 30 * i], uniform(size), starMat))
    }
  }
  // 卖萌：脑袋两边各一颗粉星星，一跳一跳
  const cuteStars = smoothstep(0.4, 0.8, cute)
  if (cuteStars > 0.01) {
    for (const s of [-1, 1]) {
      const y = EYE_Y + 10
      const pop = 1 + 0.15 * Math.max(0, Math.sin(TAU * 1.6 * t + (s > 0 ? 0 : 1.2)))
      floating.push(part(`cuteStar${s}`, 'star', [shape.bendAt(y) + s * (shape.widthAt(y) + 75), y, 30], [0, 0, s * 12], uniform(0.62 * cuteStars * pop), pinkStarMat))
    }
  }
  // 放空：脑袋一边慢慢冒出两朵小白气（一朵三个小球）
  const puffs = smoothstep(0.4, 0.8, spaceOut)
  if (puffs > 0.01) {
    for (let i = 0; i < 2; i += 1) {
      const p = frac(t / 2.4 + i / 2)
      const fadeIn = smoothstep(0, 0.15, p) * (1 - smoothstep(0.7, 1, p))
      const y = EYE_Y + 30 + 90 * p
      const x = shape.bendAt(y) + side * (shape.widthAt(Math.min(y, shape.rimY - 20)) + 40 + 60 * p)
      const k = puffs * fadeIn * (0.7 + 0.5 * p)
      const puffMat = material('#ffffff', 0.85, { opacity: 0.92 * fadeIn, alphaMode: 'blend' })
      for (const [j, [dx, dy, r]] of ([[0, 0, 15], [14, 6, 12], [-12, 7, 11]] as Array<[number, number, number]>).entries()) {
        floating.push(part(`puff${i}/${j}`, 'ball', [x + dx * k, y + dy * k, 40], [0, 0, 0], k > 0.01 ? uniform(r * k) : hidden(), puffMat))
      }
    }
  }
  // 期待：头边上几颗小星星一闪一闪
  const twinkles = smoothstep(0.4, 0.8, sparkle)
  if (twinkles > 0.01) {
    const spots: Array<[number, number]> = [[-1.08, 0.8], [1.08, 0.9], [0.7, 1.1], [-0.66, 1.08]]
    for (const [i, [sx, sy]] of spots.entries()) {
      const p = frac(t / 1.3 + i * 0.29)
      const size = 0.62 * twinkles * (0.25 + 0.75 * Math.sin(Math.PI * p) ** 2)
      floating.push(part(`twinkle${i}`, 'star', [topX + sx * shape.maxRho, sy * shape.rimY, 50], [0, 0, 40 * p + 20 * i], size > 0.01 ? uniform(size) : hidden(), starMat))
    }
  }

  // 飞吻：嘴边飞出一颗小爱心，往手送出去的方向飘
  const kissHeart = smoothstep(0.4, 0.8, kiss)
  if (kissHeart > 0.01) {
    const p = frac(t / 1.6)
    const q = smoothstep(0.42, 1, p)
    const size = 0.5 * kissHeart * smoothstep(0.42, 0.55, p) * (1 - smoothstep(0.85, 1, p))
    const from = onFace(side * 40, MOUTH_Y + 10, 30).position
    floating.push(
      part('kissHeart', 'heart', [from[0] + side * (40 + 190 * q), from[1] + 30 + 70 * q + 10 * Math.sin(TAU * 2 * q), from[2] + 80], [0, 0, -side * 15], size > 0.01 ? uniform(size) : hidden(), heartMat)
    )
  }
  // 笑哭：眼角飙出来的眼泪，往两边甩出去
  const lolTears = smoothstep(0.3, 0.7, lolcry)
  if (lolTears > 0.01) {
    for (const s of [-1, 1]) {
      const from = onFace(s * (EYE_X + 26), EYE_Y - 6, 10).position
      for (let i = 0; i < 2; i += 1) {
        const p = frac(t / 0.7 + i / 2 + (s > 0 ? 0.25 : 0))
        const size = 2 * lolTears * smoothstep(0, 0.1, p) * (1 - smoothstep(0.75, 1, p))
        floating.push(
          part(`lolTear${s}/${i}`, 'tear', [from[0] + s * (18 + 110 * p), from[1] + 26 * p - 90 * p * p, from[2] + 10], [0, 0, s * (60 - 40 * p)], size > 0.01 ? uniform(size) : hidden(), tearMat)
        )
      }
    }
  }
  // 疑惑：脑袋旁边冒一个问号，歪来歪去
  const ask = smoothstep(0.4, 0.8, puzzled)
  if (ask > 0.01) {
    // 挂在脑袋侧边、眼睛稍上的高度，紧贴轮廓外面：各种水果、拉近看脸都在画面里
    const y = EYE_Y + 15 + 6 * Math.sin(TAU * 0.9 * t)
    const x = shape.bendAt(y) + side * (shape.widthAt(y) + 34)
    floating.push(part('question', 'question', [x, y, 40], [0, 0, -side * 14 + 8 * Math.sin(TAU * 0.9 * t)], uniform(1.9 * ask), material('#4a5bd4', 0.35, { emissive: '#4a5bd4', emissiveIntensity: 0.2 })))
  }

  // ── 动作层：跳的位移、往前进的方向倾斜、手势带的身体倾斜、待机轻轻晃、说话时点头、表情带的动作 ──
  const lean = 10 * leanAmount
  const sway = hopping ? 0 : 1.5 * idle * Math.sin((TAU * t) / 4.4 + (seed % 7))
  // 发抖（害怕、惊恐、气炸了、暴怒）：每帧随机抖一点
  const shake = 5 * scared + 4 * smoothstep(0.6, 1, angry) + 6 * smoothstep(0.3, 0.9, furious) + 6 * terrified + 4 * panic + 3 * smoothstep(0.3, 0.9, glare) + 4 * smoothstep(0.3, 0.9, strain) + 2 * bawl
  const jitter = shake > 0 ? (hash01(frame, seed ^ 0x77) - 0.5) * 2 * shake : 0
  // 新表情带的身体动作：震惊、惊恐、嫌弃往后仰，暴怒、坏笑、期待往前探；嫌弃把身子别开；满足、期待左右轻轻晃
  // Q 版：晕乎乎晃着画圈，呆住往后一仰，卖萌歪头，斜眼歪向一边，眯眼笑、叉叉眼、放空左右轻轻摇
  const newLean =
    -4 * shock - 4 * terrified + 6 * furious - 5 * disgust + 5 * scheming - 2 * content + 3 * sparkle + 4 * giddy * Math.sin(TAU * 0.7 * t) - 4 * blank + 2 * cute
  const newTilt =
    6 * side * disgust -
    3 * side * scheming +
    4 * content * Math.sin((TAU * t) / 3) +
    4 * sparkle * Math.sin(TAU * 1.2 * t) +
    5 * giddy * Math.cos(TAU * 0.7 * t) -
    7 * side * cute -
    5 * side * sideEye +
    4 * beam * Math.sin(TAU * 0.8 * t) +
    3 * xEyes * Math.sin(TAU * 0.9 * t) +
    3 * spaceOut * Math.sin((TAU * t) / 4)
  // 第一批参考图：惬意慢慢晃；嘿嘿低着头往前探；憧憬往前凑；嘲笑仰着头、歪向一边、身子别开；吓呆往后一仰；怒瞪往前顶
  const refLean = -2 * cozy + 6 * heh + 3 * bright - 5 * sneer - 4 * stunned + 1 * panic + 5 * glare
  const refTilt = 3 * cozy * Math.sin((TAU * t) / 3.4) + 5 * side * sneer + 2 * bright * Math.sin(TAU * 1.2 * t)
  // 第三批：委屈歪着头往前凑；不爽往后靠、头一偏；馋晃晃悠悠；笑得往后仰、左右晃；泪崩仰头嚎；
  // 飞吻、眨眼歪向一边；吐舌头摇头晃脑；气鼓鼓往前顶；想吐弯着腰晃；疑惑歪头；咬牙忍往前使劲；尬笑往后缩
  const lean3 =
    3 * puppy - 3 * annoyed + 3 * drool - 7 * roar + 2 * roar * Math.sin(TAU * 2.6 * t) - 5 * bawl + 3 * pout + 6 * sick + 4 * strain - 2 * cringe
  const tilt3 =
    6 * side * puppy -
    5 * side * annoyed +
    3 * drool * Math.sin((TAU * t) / 2.6) +
    4 * roar * Math.sin(TAU * 1.3 * t) +
    6 * side * Math.max(kiss, wink) +
    9 * blep * Math.sin(TAU * 2.2 * t) +
    4 * sick * Math.sin(TAU * 0.6 * t) +
    10 * side * puzzled
  const motionRotation: Vec3 = [
    leanDir[1] * lean + 1.5 * flap + 6 * dizzy * Math.sin(TAU * 0.8 * t) + sleepy * (5 + 5 * Math.sin((TAU * t) / 2.8)) - 5 * smug + 4 * sad + 5 * cry + newLean + refLean + lean3,
    12 * shy * Math.sin((TAU * t) / 2.4) - 10 * side * disgust + 8 * side * sideEye - 4 * side * sneer,
    -leanDir[0] * lean + tilt + sway + 6 * dizzy * Math.cos(TAU * 0.8 * t) + 3 * shy + 4 * side * smug - 6 * side * cheeky + 0.3 * jitter + newTilt + refTilt + tilt3
  ]
  const local = toLocal(offset, rotation, scale, scale3)
  // 期待：原地一颠一颠
  // 期待、卖萌、小虎牙、眯眼笑：原地一颠一颠
  const bob = hopping
    ? 0
    : (10 * sparkle + 8 * cute) * Math.abs(Math.sin(TAU * 1.5 * t)) +
    9 * fang * Math.abs(Math.sin(TAU * 2 * t)) +
    5 * beam * Math.abs(Math.sin(TAU * 1.2 * t)) +
    // 嘿嘿：肩膀一耸一耸地笑；憧憬：激动得一颠一颠
    4 * heh * Math.abs(Math.sin(TAU * 3 * t)) +
    7 * bright * Math.abs(Math.sin(TAU * 1.8 * t)) +
    // 大笑、笑哭：笑得一颠一颠；气鼓鼓：跺脚
    10 * roar * Math.abs(Math.sin(TAU * 2.6 * t)) +
    6 * pout * Math.abs(Math.sin(TAU * 1.4 * t))
  const motionAt: Vec3 = [local[0] + jitter, local[1] + lift + bob, local[2]]
  const hands = handsOn ? [-1, 1].map((s) => part(`hand${s}`, 'hand', handAt(s), [0, 0, 0], uniform(handScale), handMat, { shadow: true })) : []

  return {
    kind: 'group',
    role: 'transform',
    key,
    nodeId,
    position,
    rotation,
    scale,
    scale3,
    // 视口里不画辅助图形，只挂一个看不见的点选球（身体本身也能点中）
    helper: { display: 'none', size: 1 },
    children: [group('m', motionAt, motionRotation, undefined, [group('m/s', [0, 0, 0], [0, 0, 0], [wide, stretch, wide], squashed), ...hands, ...floating])]
  }
}
