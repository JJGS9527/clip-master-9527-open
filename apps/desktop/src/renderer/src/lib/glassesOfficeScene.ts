/**
 * 黑框眼镜球 · 风格1「白色办公室口播」的 3D合成节点图（make_glasses_ball_style1 用，见 glassesBallTools.ts）。
 *
 * 一整条口播就是一个 3D合成，WebGL2 实时渲染（three.js），双击时间线上的片段就进 3D合成改：
 *   白色影棚（纯白地面和背景融成一片、地上只留柔和投影）+ 办公桌、办公椅、笔记本电脑、咖啡杯、小盆栽（内置办公家具，每块能改颜色）
 *   + 黑框眼镜球坐在桌子后面（表情、手势、打字、转向镜头都是关键帧 / 手势时间轴，嘴型按口播生成）
 *   + 一台摄像机（每句一个机位：中景 / 特写 / 侧面 / 全景 / 电脑后 / 俯拍 / 仰拍，硬切或滑过去，镜头里慢慢推）
 *   + 教程扩展（screen）：桌子左边一块投屏大屏幕，讲教程的句子镜头运镜到大屏幕（大屏幕 / 同框两个机位），
 *     屏幕上是一个「图层」节点：教程素材（3D合成内部时间线上的一条轨）、每页文字、没投屏时的标题
 *   → 渲染3D（照片感 PBR）→ 输出。
 * 场景单位毫米，地面 y = 0，桌子正面朝镜头（+Z），角色坐在桌子后面（-Z）。
 */
import { OFFICE_DESK_TOP, OFFICE_DISPLAY, OFFICE_DISPLAY_V, OFFICE_SEAT_TOP, type ModelAsset } from '@kb/preview-engine'
import type { Scene3d, Scene3dParam } from '@kb/project-schema'
import type { ScienceDemo } from '@kb/preview-engine'
import { addNode, attachToScene, connect, mainChain } from './scene3dGraph'
import { buildModelImport } from './scene3dModelBuild'

export type OfficeItem = 'desk' | 'chair' | 'laptop' | 'mug' | 'plant' | 'display' | 'displayV'
export const OFFICE_ITEM_FILE: Record<OfficeItem, string> = {
  desk: 'builtin:office-desk',
  chair: 'builtin:office-chair',
  laptop: 'builtin:office-laptop',
  mug: 'builtin:office-mug',
  plant: 'builtin:office-plant',
  display: 'builtin:office-display',
  displayV: 'builtin:office-display-v'
}
/** 测评的 3D 物件（风格2 用，见 glassesEvalScene.ts） */
export const OFFICE_PROP_FILE = {
  card: 'builtin:office-card',
  toolCard: 'builtin:office-tool-card',
  contestantCard: 'builtin:office-contestant-card',
  titleCard: 'builtin:office-title-card',
  scoreCard: 'builtin:office-score-card',
  medal: 'builtin:office-medal',
  bar: 'builtin:office-bar',
  podium: 'builtin:office-podium',
  trophy: 'builtin:office-trophy'
} as const
/** 投屏：landscape = 教程的横屏大屏幕，portrait = 测评的立式竖屏 */
export type DisplayKind = 'landscape' | 'portrait'

export const OFFICE_SHOTS = [
  { id: 'medium', cn: '中景（桌子以上、正面偏左）' },
  { id: 'close', cn: '特写（脸和眼镜）' },
  { id: 'side', cn: '侧面（看得到电脑屏幕）' },
  { id: 'wide', cn: '全景（整个白色办公室）' },
  { id: 'laptop', cn: '电脑旁（前景是笔记本，角色在后面）' },
  { id: 'screen', cn: '过肩看屏幕（从角色身后看电脑屏幕，适合讲电脑上的东西、打字）' },
  { id: 'top', cn: '俯拍（桌面和角色）' },
  { id: 'low', cn: '仰拍（桌子前面往上看）' },
  { id: 'display', cn: '大屏幕（镜头运镜到左边的投屏大屏幕，屏幕上放教程内容）' },
  { id: 'presenter', cn: '同框（角色和大屏幕都在画面里，适合指着屏幕讲）' }
] as const
export type OfficeShot = (typeof OFFICE_SHOTS)[number]['id']
/** 机位：内置的（OfficeShot）或者调用方自己算好的（`x:名字`，摆在 OfficeInput.shots 里） */
export type OfficeCam = OfficeShot | `x:${string}`
export type Vec3 = [number, number, number]

export const OFFICE_EMOTIONS = ['neutral', 'happy', 'laugh', 'surprised', 'think', 'sad', 'shy', 'angry', 'proud', 'love', 'worry'] as const
export type OfficeEmotion = (typeof OFFICE_EMOTIONS)[number]
export const OFFICE_GESTURES = ['wave', 'point', 'present', 'think', 'cheer', 'clap', 'nod', 'shake', 'shrug', 'bow', 'heart', 'type'] as const
export type OfficeGesture = (typeof OFFICE_GESTURES)[number]

/** 一句：t0..t1 是这句念的时间（秒，3D合成里的时间） */
export type OfficeBeat = {
  t0: number
  t1: number
  text: string
  cam: OfficeCam
  /** true = 硬切到这个机位；false = 镜头从上一个机位滑过来 */
  cut: boolean
  emotion: OfficeEmotion | null
  /** 手势（秒 = 3D合成里的时间） */
  gestures: Array<{ at: number; sec: number; gesture: OfficeGesture; side: 'left' | 'right' }>
  /** 边打字边说（身子朝电脑，眼睛看镜头） */
  type: boolean
  /** 这句在讲大屏幕上的教程内容（镜头运镜到大屏幕） */
  show: boolean
  /** 这句角色面向哪（世界坐标，毫米）：不写 = 看镜头（打字 = 电脑，大屏幕镜头 = 大屏幕） */
  face?: Vec3
  /** 这句不说话（放原声）：嘴闭着，不跟着别的声音动 */
  silent?: boolean
}

export type OfficePalette = {
  /** 桌面（乘在木纹上）、桌腿、椅子布面、电脑外壳、角色、底色 */
  desk?: string
  frame?: string
  chair?: string
  laptop?: string
  ball?: string
  background?: string
}

export type OfficeInput = {
  fps: number
  width: number
  height: number
  /** 整个 3D合成多长（秒） */
  duration: number
  beats: OfficeBeat[]
  assets: Record<OfficeItem, ModelAsset>
  /** 杯子、盆栽要不要 */
  props: boolean
  palette: OfficePalette
  /** 开场先在电脑前打字（第一句前这么多秒，0 = 一开始就对着镜头） */
  intro: number
  /** 最后一句说完挥手 */
  outroWave: boolean
  /** 投屏大屏幕（教程扩展）：null = 不放大屏幕 */
  screen?: OfficeScreen | null
  /** 放哪种投屏（默认 landscape；测评用 portrait 立式竖屏） */
  displayKind?: DisplayKind
  /** 通用屏幕画面（测评用）：display = 投屏上的、laptop = 笔记本屏幕上的；给了 display 就放投屏（不用 screen） */
  pictures?: { display?: ScreenPicture; laptop?: ScreenPicture }
  /** 自定义机位（beats 里 cam 写 `x:名字`）：调用方按画面比例算好的 */
  shots?: Record<string, Pose>
}

/**
 * 屏幕上的一层（从上到下排，第一层在最上面）。x / y / w / h、size 都按屏幕那一条的宽高算（0..1，x / y 是相对正中的偏移，
 * 右 / 下为正）；spans = 亮着的时间段（秒，前后各淡 fade 秒），不写 = 一直亮着
 */
export type ScreenLayer =
  | { kind: 'media'; name: string; trackId: string; aspect: number; box?: { x?: number; y?: number; w?: number; h?: number }; spans?: Array<[number, number]> }
  | {
    kind: 'text'
    name: string
    text: string
    /** 字号（屏幕宽的几分之几） */
    size: number
    color?: string
    weight?: string
    align?: 'left' | 'center' | 'right'
    lineHeight?: number
    x?: number
    y?: number
    spans?: Array<[number, number]>
  }
  | {
    kind: 'solid'
    name: string
    color: string
    colorB?: string
    angle?: number
    w: number
    h: number
    x?: number
    y?: number
    spans?: Array<[number, number]>
    /** 进度条：这段时间里从左往右长满（秒） */
    grow?: [number, number]
  }
export type ScreenPicture = {
  /** 屏幕宽 / 高 */
  aspect: number
  layers: ScreenLayer[]
  /** 最底下的底色（渐变） */
  bg?: { colorA: string; colorB?: string; angle?: number }
  fade?: number
}

/**
 * 大屏幕上放的一段（秒，3D合成里的时间）：media = 素材（视频 / 图片，片段放在 3D合成内部时间线的 trackId 那条轨上，这里只管什么时候亮）；
 * slide = 一页文字（标题 + 几条要点）
 */
export type OfficeShow = { t0: number; t1: number; kind: 'media' | 'slide'; title?: string; points?: string[]; demo?: ScienceDemo; distance?: number; startPct?: number; endPct?: number }
export type OfficeScreen = {
  shows: OfficeShow[]
  /** 内部时间线上放教程素材的那条轨（没有素材只有文字页时 null） */
  trackId: string | null
  /** 没投屏的时候屏幕上显示的标题（这一集的名字） */
  idleTitle: string
  idleSub: string
}

// ── 布局（毫米） ──

/** 角色坐在椅子上：脚底在坐垫上表面，离桌子后沿留一点空（球身最宽处不碰桌面） */
export const BALL_AT: [number, number, number] = [0, OFFICE_SEAT_TOP * 1000, -640]
const BALL_R = 300
/** 头（球心） */
const HEAD: [number, number, number] = [BALL_AT[0], BALL_AT[1] + BALL_R, BALL_AT[2]]
const DESK_TOP = OFFICE_DESK_TOP * 1000
/** 笔记本放在桌子右后方、正对着角色 */
const LAPTOP_AT: [number, number, number] = [330, DESK_TOP, -190]
const LAPTOP_YAW = (Math.atan2(BALL_AT[0] - LAPTOP_AT[0], BALL_AT[2] - LAPTOP_AT[2]) * 180) / Math.PI
/** 键盘中间（笔记本自己的坐标里在 z = -44 毫米）：打字时转向它、手伸到这么远 */
const KEYBOARD: [number, number, number] = (() => {
  const a = (LAPTOP_YAW * Math.PI) / 180
  const lz = -44
  return [LAPTOP_AT[0] + Math.sin(a) * lz, DESK_TOP + 18, LAPTOP_AT[2] + Math.cos(a) * lz]
})()
const TYPE_YAW = (Math.atan2(KEYBOARD[0] - BALL_AT[0], KEYBOARD[2] - BALL_AT[2]) * 180) / Math.PI
const TYPE_REACH = Math.round(Math.hypot(KEYBOARD[0] - BALL_AT[0], KEYBOARD[2] - BALL_AT[2]) - BALL_R)
/** 手（球心下面 60 毫米）放到键盘上面一点：手是半径 62 毫米的小球 */
const TYPE_DROP = Math.round(BALL_AT[1] + BALL_R - 60 - (KEYBOARD[1] + 50))
/** 投屏大屏幕：放在桌子左边、稍微往后，屏幕转过来朝着镜头和角色之间 */
export const DISPLAY_AT: [number, number, number] = [-1950, 0, -600]
export const DISPLAY_YAW = 28
/** 屏幕画面正中（世界坐标）和屏幕朝向（单位向量） */
const DISPLAY_CENTER: [number, number, number] = [DISPLAY_AT[0], (OFFICE_DISPLAY.bottom + OFFICE_DISPLAY.height / 2) * 1000, DISPLAY_AT[2]]
const DISPLAY_NORMAL: [number, number, number] = [Math.sin((DISPLAY_YAW * Math.PI) / 180), 0, Math.cos((DISPLAY_YAW * Math.PI) / 180)]
/** 角色转向大屏幕要转多少度（转身子的七成，剩下的眼睛看过去） */
const SCREEN_YAW_FULL = (Math.atan2(DISPLAY_CENTER[0] - HEAD[0], DISPLAY_CENTER[2] - HEAD[2]) * 180) / Math.PI

/** 一块投屏摆在哪、多大（毫米）：屏幕画面正中、朝向、宽高 */
export type DisplayGeom = { kind: DisplayKind; item: OfficeItem; at: Vec3; yaw: number; center: Vec3; normal: Vec3; w: number; h: number }
function displayGeom(kind: DisplayKind, at: Vec3, yaw: number, size: { width: number; height: number; bottom: number }): DisplayGeom {
  const a = (yaw * Math.PI) / 180
  return {
    kind,
    item: kind === 'portrait' ? 'displayV' : 'display',
    at,
    yaw,
    center: [at[0], (size.bottom + size.height / 2) * 1000, at[2]],
    normal: [Math.sin(a), 0, Math.cos(a)],
    w: size.width * 1000,
    h: size.height * 1000
  }
}
/** 横屏大屏幕（教程）和立式竖屏（测评，比大屏幕窄，离桌子近一点） */
export const DISPLAYS: Record<DisplayKind, DisplayGeom> = {
  landscape: displayGeom('landscape', DISPLAY_AT, DISPLAY_YAW, OFFICE_DISPLAY),
  portrait: displayGeom('portrait', [-1350, 0, -450], 26, OFFICE_DISPLAY_V)
}

export type Pose = { pos: [number, number, number]; target: [number, number, number]; focal: number }
/**
 * tall：画面有多「竖」，0 = 16:9（或更宽），1 = 9:16（或更窄），中间的比例（4:3、1:1、4:5、3:4）按宽高比插在中间；
 * display = 场景里放了哪种投屏（null = 没放）；aspect = 画面宽 / 高；shots = 自定义机位
 */
type ShotOpts = { tall: number; display: DisplayKind | null; aspect?: number; shots?: Record<string, Pose> }

/**
 * 按画面比例框住一堆点：镜头从 dir 方向（单位向量，从目标指向摄像机）看包围盒的中心，退到所有点都在画面里（占 fill 那么满）。
 * 焦距按 36 毫米宽的底片算水平视角，aspect = 画面宽 / 高。lift = 目标点往上挪多少毫米（字幕在下面时人往上一点）
 */
export function fitPoints(points: Vec3[], dir: Vec3, aspect: number, focal: number, fill = 0.86, lift = 0): Pose {
  const min: Vec3 = [Infinity, Infinity, Infinity]
  const max: Vec3 = [-Infinity, -Infinity, -Infinity]
  for (const p of points) for (let i = 0; i < 3; i += 1) {
    min[i] = Math.min(min[i] as number, p[i] as number)
    max[i] = Math.max(max[i] as number, p[i] as number)
  }
  const target: Vec3 = [((min[0] as number) + (max[0] as number)) / 2, ((min[1] as number) + (max[1] as number)) / 2 + lift, ((min[2] as number) + (max[2] as number)) / 2]
  const len = Math.hypot(dir[0], dir[1], dir[2]) || 1
  const f: Vec3 = [-dir[0] / len, -dir[1] / len, -dir[2] / len]
  // 摄像机坐标轴：右 = f × 上，上 = 右 × f
  let r: Vec3 = [-f[2], 0, f[0]]
  const rl = Math.hypot(r[0], r[2]) || 1
  r = [r[0] / rl, 0, r[2] / rl]
  const u: Vec3 = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]]
  const tanH = 18 / focal
  const tanV = tanH / Math.max(0.2, aspect)
  const fits = (d: number): boolean => {
    const cam: Vec3 = [target[0] - f[0] * d, target[1] - f[1] * d, target[2] - f[2] * d]
    return points.every((p) => {
      const v: Vec3 = [p[0] - cam[0], p[1] - cam[1], p[2] - cam[2]]
      const z = v[0] * f[0] + v[1] * f[1] + v[2] * f[2]
      if (z <= 50) return false
      const x = v[0] * r[0] + v[1] * r[1] + v[2] * r[2]
      const y = v[0] * u[0] + v[1] * u[1] + v[2] * u[2]
      return Math.abs(x) <= z * tanH * fill && Math.abs(y) <= z * tanV * fill
    })
  }
  let lo = 100
  let hi = 40000
  for (let k = 0; k < 40; k += 1) {
    const mid = (lo + hi) / 2
    if (fits(mid)) hi = mid
    else lo = mid
  }
  const d = hi
  return { pos: [target[0] - f[0] * d, target[1] - f[1] * d, target[2] - f[2] * d], target, focal }
}

/** 一块屏幕（或卡片）的四个角：中心 c、朝向 n（水平）、宽 w、高 h */
export function rectCorners(c: Vec3, n: Vec3, w: number, h: number): Vec3[] {
  const r: Vec3 = [n[2], 0, -n[0]]
  const out: Vec3[] = []
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) out.push([c[0] + r[0] * sx * (w / 2), c[1] + sy * (h / 2), c[2] + r[2] * sx * (w / 2)])
  return out
}

/** 角色（坐着的球、头顶多出一点）的几个包围点 */
const BALL_BOX: Vec3[] = [
  [BALL_AT[0] - 340, BALL_AT[1] - 40, BALL_AT[2]],
  [BALL_AT[0] + 340, BALL_AT[1] - 40, BALL_AT[2]],
  [BALL_AT[0], BALL_AT[1] + 2 * BALL_R + 40, BALL_AT[2]]
]
/** 桌子（桌面四角和桌脚） */
const DESK_BOX: Vec3[] = [
  [-720, 0, 370],
  [720, 0, 370],
  [-720, DESK_TOP, -370],
  [720, DESK_TOP, -370]
]
export const OFFICE_BOXES = { BALL_BOX, DESK_BOX }

/** 竖屏（立式竖屏）的几个机位：都按画面比例框，不走 tall 插值 */
function portraitDisplayPose(shot: OfficeShot, aspect: number, tall: number): Pose | null {
  const D = DISPLAYS.portrait
  const screen = rectCorners(D.center, D.normal, D.w + 80, D.h + 80)
  if (shot === 'display') {
    const dir: Vec3 = [D.normal[0], 0.06, D.normal[2]]
    // 屏幕下面再留一截（屏幕高的 20%）给字幕：屏幕下沿在画面八成高以上，字幕（画面 86% 处）不压屏幕上的字
    const below = rectCorners([D.center[0], D.center[1] - D.h * 0.7, D.center[2]], D.normal, D.w + 80, 1)
    return fitPoints([...screen, ...below], dir, aspect, 40, 0.92)
  }
  if (shot === 'presenter') {
    // 竖屏和角色同框：从两者中间偏前的地方看
    return fitPoints([...screen, ...BALL_BOX, [600, DESK_TOP, 200]], [0.08, 0.16, 1], aspect, 34, 0.9 - 0.04 * tall)
  }
  if (shot === 'wide') {
    const floor: Vec3[] = [D.at, [D.at[0] - 450, 0, D.at[2] + 400]]
    return fitPoints([...screen, ...floor, ...DESK_BOX, ...BALL_BOX], [-0.22, 0.3, 1], aspect, 34, 0.9)
  }
  return null
}

/** 宽高比 → tall（见 ShotOpts）：16:9 = 0、4:3 ≈ 0.37、1:1 ≈ 0.64、4:5 ≈ 0.81、3:4 ≈ 0.85、9:16 = 1 */
export function officeTallness(width: number, height: number): number {
  const a = width / Math.max(1, height)
  return Math.max(0, Math.min(1, (16 / 9 - a) / (16 / 9 - 9 / 16)))
}

/**
 * 每个机位的摄像机（按 16:9 调的）。焦距按画面宽度算视角（各种比例看到的宽度一样、越竖上下越多），
 * 所以画面越竖焦距拉得越长（画面窄，角色要撑得住宽度），目标点压低一点（角色在画面中间偏上，字幕在下面）。
 * 9:16 用满（tall = 1），4:3、1:1、3:4 这些按 tall 插在 16:9 和 9:16 之间
 */
function shotPose(cam: OfficeCam, opts: ShotOpts): Pose {
  if (cam.startsWith('x:')) {
    const own = opts.shots?.[cam.slice(2)]
    if (own) return own
    cam = 'medium'
  }
  const shot = cam as OfficeShot
  if (opts.display === 'portrait') {
    const own = portraitDisplayPose(shot, opts.aspect ?? 16 / 9, opts.tall)
    if (own) return own
  }
  const pose = shotPoseLandscape(shot, opts.display === 'landscape')
  const t = opts.tall
  if (t <= 0) return pose
  const mix = (full: number): number => 1 + (full - 1) * t
  // 大屏幕、同框是横着的东西：按宽度撑满就够，不往下压
  if (shot === 'display') return { ...pose, focal: pose.focal * mix(1.1) }
  if (shot === 'presenter') return pose
  const k = shot === 'wide' ? (opts.display ? 1.15 : 1.55) : shot === 'top' ? 1.2 : shot === 'close' ? 1.15 : 1.3
  const drop = (shot === 'wide' || shot === 'top' || shot === 'screen' ? 0 : 120) * t
  return { pos: pose.pos, target: [pose.target[0], pose.target[1] - drop, pose.target[2]], focal: pose.focal * mix(k) }
}

function shotPoseLandscape(shot: OfficeShot, display: boolean): Pose {
  const k = 1
  switch (shot) {
    case 'display': {
      // 正对屏幕、离 2.55 米：屏幕占画面宽度的八成多，镜头稍微低一点往上看一点点
      const d = 2550
      const pos: [number, number, number] = [DISPLAY_CENTER[0] + DISPLAY_NORMAL[0] * d, DISPLAY_CENTER[1] - 60, DISPLAY_CENTER[2] + DISPLAY_NORMAL[2] * d]
      return { pos, target: DISPLAY_CENTER, focal: 40 }
    }
    case 'presenter':
      // 大屏幕和角色同框：从两者中间的前方往回拉（屏幕左边到角色右边 3.1 米宽，两边各留 0.4 米）
      return { pos: [-950, 1350, 2900], target: [-1150, 1180, -600], focal: 30 }
    case 'wide':
      if (display) return { pos: [-1900, 1800, 4600], target: [-760, 880, -420], focal: 34 }
      return { pos: [-1350, 1650, 3900], target: [40, 700, -260], focal: 38 * k }
    case 'close':
      return { pos: [-170, 1000, 1000], target: [10, 875, -560], focal: 52 * k }
    case 'side':
      // 从左边（盆栽、杯子这一侧）拍：笔记本在角色另一边，挡不住脸
      return { pos: [-1900, 1250, 1150], target: [-40, 840, -420], focal: 44 * k }
    case 'laptop':
      // 笔记本在前景左下，角色在后面（视线从电脑右边擦过去，不被屏幕挡住）
      return { pos: [1050, 1260, 230], target: [-40, 850, -620], focal: 40 * k }
    case 'screen':
      // 过肩：从角色右后方看过去（视线从球和椅背的右边擦过），看得到屏幕上的画面
      return { pos: [520, 1380, -1420], target: [300, 860, -210], focal: 45 * k }
    case 'top':
      return { pos: [-300, 2300, 1500], target: [40, 800, -350], focal: 40 * k }
    case 'low':
      return { pos: [-520, 900, 1700], target: [40, 900, -420], focal: 42 * k }
    default:
      return { pos: [-380, 1300, 2050], target: [60, 890, -420], focal: 47 * k }
  }
}

/** 镜头里慢慢推：终点往目标点靠 amount（0..1），再横着挪一点 */
function drift(p: Pose, amount: number, side: number): Pose {
  const d = p.target.map((v, i) => v - (p.pos[i] as number)) as [number, number, number]
  const len = Math.hypot(d[0], d[2]) || 1
  const lateral: [number, number, number] = [(-d[2] / len) * side, 0, (d[0] / len) * side]
  return {
    pos: [p.pos[0] + d[0] * amount + lateral[0] * 90, p.pos[1] + d[1] * amount * 0.6, p.pos[2] + d[2] * amount + lateral[2] * 90],
    target: p.target,
    focal: p.focal
  }
}

/** 角色面向这个机位要转多少度（只转身子的六成多，剩下的交给眼睛） */
function yawToward(pos: [number, number, number]): { body: number; eyes: number; full: number } {
  const full = (Math.atan2(pos[0] - HEAD[0], pos[2] - HEAD[2]) * 180) / Math.PI
  const body = Math.max(-48, Math.min(48, full * 0.7))
  return { body, eyes: eyesFor(full - body), full }
}

/** 眼睛往旁边看多少度 → lookX（正数 = 往 +X 看，面对镜头时是画面右边；眼睛最多转 40° 左右） */
function eyesFor(deg: number): number {
  return Math.max(-85, Math.min(85, (deg / 40) * 100))
}

const r1 = (v: number): number => Math.round(v * 10) / 10
type Key = [number, number, string?]

/** 一组 [秒, 值, 缓动] → 参数（同一帧后写的覆盖先写的；只有一个值就写死） */
function keys(fps: number, list: Key[]): Scene3dParam {
  const byFrame = new Map<number, { frame: number; value: number; ease?: string }>()
  for (const [t, v, ease] of list) {
    const frame = Math.max(0, Math.round(t * fps))
    byFrame.set(frame, { frame, value: r1(v), ...(ease ? { ease } : {}) })
  }
  const out = [...byFrame.values()].sort((a, b) => a.frame - b.frame)
  if (out.length === 1) return (out[0] as { value: number }).value
  return { keys: out }
}

/** 角色表情（OfficeEmotion → 角色节点上的表情参数和浓度） */
const EMOTION_KEY: Record<Exclude<OfficeEmotion, 'neutral'>, [string, number]> = {
  happy: ['happy', 60],
  laugh: ['laugh', 65],
  surprised: ['surprise', 80],
  think: ['puzzled', 55],
  sad: ['sad', 65],
  shy: ['shy', 70],
  angry: ['angry', 55],
  proud: ['smug', 70],
  love: ['love', 70],
  worry: ['sweat', 65]
}

/** OfficeGesture → 角色节点的手势（点头、摇头、鞠躬是身子的动作，不用手） */
const HAND_GESTURE: Partial<Record<OfficeGesture, string>> = {
  wave: 'wave',
  point: 'point',
  present: 'present',
  think: 'think',
  cheer: 'cheer',
  clap: 'clap',
  shrug: 'present',
  heart: 'present',
  type: 'type'
}

type Seg = { a: number; b: number; v: number }

/** 合并同一个参数上挨得很近的几段（0.6 秒内接上的连成一段，浓度取大的） */
function mergeSegs(list: Seg[]): Seg[] {
  const sorted = [...list].sort((x, y) => x.a - y.a)
  const out: Seg[] = []
  for (const s of sorted) {
    const last = out[out.length - 1]
    if (last && s.a <= last.b + 0.6) {
      last.b = Math.max(last.b, s.b)
      last.v = Math.max(last.v, s.v)
    } else out.push({ ...s })
  }
  return out
}

/** 家具按真实尺寸摆进主链的合并3D（每件一个节点组）：桌子在原点、椅子在桌后、笔记本在桌子右后方对着椅子，杯子和盆栽在桌子左边 */
export function placeFurniture(
  graph: Scene3d,
  assets: Partial<Record<OfficeItem, ModelAsset>>,
  comp: { width: number; height: number },
  props: boolean,
  displayIn: boolean | DisplayKind | null = false,
  plantScale = 1
): { graph: Scene3d; notes: string[]; displayScreenTexture: string | null; laptopScreenTexture: string | null } {
  let g = graph
  const notes: string[] = []
  const display: DisplayKind | null = displayIn === true ? 'landscape' : displayIn || null
  const geom = display ? DISPLAYS[display] : null
  const place = (item: OfficeItem, position: [number, number, number], rotationY: number, row: number): void => {
    const asset = assets[item]
    if (!asset) {
      notes.push(`内置模型 ${OFFICE_ITEM_FILE[item]} 没读出来，场景里少了它`)
      return
    }
    g = buildModelImport(g, asset, { x: 0, y: row * 260 }, null, comp, { position, rotationY, scale: item === 'plant' ? plantScale : 1 }).graph
  }
  place('desk', [0, 0, 0], 0, 0)
  place('chair', [BALL_AT[0], 0, BALL_AT[2] + 20], 0, 1)
  place('laptop', LAPTOP_AT, LAPTOP_YAW, 2)
  if (props) {
    // 盆栽在左前角、杯子在它右后：从左边拍、从正面拍都挡不住脸
    place('mug', [-390, DESK_TOP, 40], 25, 3)
    place('plant', [-585, DESK_TOP, 205], 0, 4)
  }
  if (geom) place(geom.item, geom.at, geom.yaw, 5)
  // 大屏幕「屏幕」那一块左边接的纹理节点（投屏时给它的「画面」口接图）
  const displayScreenTexture = geom ? screenTextureOf(g, OFFICE_ITEM_FILE[geom.item]) : null
  const laptopScreenTexture = screenTextureOf(g, OFFICE_ITEM_FILE.laptop)
  // 屏幕纹理固定「翻转」：自带的等待投屏图本来就是翻转的（不变），手动给「画面」口接图 / 视频时也是正的
  if (displayScreenTexture) {
    g = { ...g, nodes: g.nodes.map((n) => (n.id === displayScreenTexture ? { ...n, params: { ...n.params, flipY: 'on' } } : n)) }
  }
  return { graph: g, notes, displayScreenTexture, laptopScreenTexture }
}

/** 某个内置模型「屏幕」那一块（part = screen / face）基础色口接的纹理节点 */
export function screenTextureOf(g: Scene3d, file: string, part = 'screen', after?: Set<string>): string | null {
  const model = g.nodes.find((n) => n.type === 'model' && n.params?.file === file && n.params?.part === part && (!after || !after.has(n.id)))
  return model ? (g.links.find((l) => l.to[0] === model.id && l.to[1] === 'baseColor')?.from[0] ?? null) : null
}

/**
 * 大屏幕上的画面（接到屏幕纹理的「画面」口）：一个「图层」节点，从上到下 = 教程素材（素材输入，只要素材本身）→ 每一页文字（标题 + 要点，
 * 只在那一段出现）→ 没投屏时的标题 → 浅色渐变底。画面按 16:9 排在工程画面正中那一条（竖屏时是中间一条横带），
 * 纹理按这一条裁（平铺 / 偏移），贴到 16:9 的屏幕上不变形。每段亮起 / 熄灭 0.3 秒淡入淡出
 */
function buildScreenImage(
  graph: Scene3d,
  screen: OfficeScreen,
  textureId: string,
  comp: { width: number; height: number },
  fps: number,
  duration: number
): Scene3d {
  let g = graph
  const SW = Math.min(comp.width, Math.round((comp.height * 16) / 9))
  const SH = Math.round((SW * 9) / 16)
  const s = SW / 1920
  const X = -1500
  let row = 0
  const node = (type: string, name: string, params: Record<string, Scene3dParam>): string => {
    const r = addNode(g, type, X, 1500 + row * 90, { name, params })
    row += 1
    g = r.graph
    return r.id
  }
  const fade = 0.3
  const frame = (t: number): number => Math.max(0, Math.round(t * fps))
  /** 一层的不透明度关键帧：这几段里亮（100），段外 0（idle = 反过来：段外亮、段里暗） */
  const opacityKeys = (spans: Array<[number, number]>, invert = false): Scene3dParam => {
    const on = invert ? 0 : 100
    const off = invert ? 100 : 0
    // 挨着的几段（淡出还没完下一段就要淡入）连成一段，不然中间会闪一下
    const merged: Array<[number, number]> = []
    for (const [a, b] of [...spans].sort((x, y) => x[0] - y[0])) {
      const last = merged[merged.length - 1]
      if (last && a - fade <= last[1] + fade) last[1] = Math.max(last[1], b)
      else merged.push([a, b])
    }
    const list: Key[] = [[0, off]]
    for (const [a, b] of merged) list.push([Math.max(0, a - fade), off], [a, on], [b, on], [b + fade, off])
    return keys(fps, list)
  }
  const layers: Array<{ id: string; params: Record<string, Scene3dParam> }> = []
  const media = screen.shows.filter((x) => x.kind === 'media')
  if (screen.trackId && media.length) {
    const input = node('input', '大屏幕 · 教程素材', { trackId: screen.trackId, fit: 'media' })
    layers.push({ id: input, params: { opacity: opacityKeys(media.map((x) => [x.t0, x.t1])) } })
  }
  screen.shows.forEach((x, i) => {
    if (x.kind !== 'slide') return
    const span = { timeIn: frame(x.t0 - fade - 0.05), timeOut: frame(x.t1 + fade + 0.05) + 1 }
    const op = { opacity: opacityKeys([[x.t0, x.t1]]) }
    if (x.demo) {
      const id = node('scienceBoard', `科普演示 · ${x.title || i + 1}`, {
        demo: x.demo, title: x.title ?? '', left: x.points?.[0] ?? '', right: x.points?.[1] ?? '',
        distance: x.distance ?? 10, ...span,
        progress: keys(fps, [[x.t0 + 0.35, x.startPct ?? 0], [Math.max(x.t0 + 0.5, x.t1 - 0.35), x.endPct ?? 100]])
      })
      layers.push({ id, params: op })
      return
    }
    if (x.title) {
      const t = node('text', `大屏幕 · 第 ${i + 1} 页标题`, { text: x.title, size: r1(92 * s), weight: '800', color: '#1f2a44', align: 'center', ...span })
      layers.push({ id: t, params: { ...op, offsetY: r1(-SH * (x.points?.length ? 0.27 : 0)) } })
    }
    if (x.points?.length) {
      const t = node('text', `大屏幕 · 第 ${i + 1} 页要点`, {
        text: x.points.map((p) => `•  ${p}`).join('\n'),
        size: r1(54 * s),
        weight: '500',
        color: '#2b3a5c',
        align: 'left',
        lineHeight: 1.65,
        ...span
      })
      layers.push({ id: t, params: { ...op, offsetY: r1(SH * (x.title ? 0.1 : 0)) } })
    }
  })
  const spans = screen.shows.map((x): [number, number] => [x.t0, x.t1])
  const idle = node('text', '大屏幕 · 没投屏时的标题', { text: screen.idleTitle, size: r1(108 * s), weight: '800', color: '#1f2a44', align: 'center' })
  layers.push({ id: idle, params: { opacity: opacityKeys(spans, true), offsetY: r1(-SH * 0.04) } })
  if (screen.idleSub) {
    const sub = node('text', '大屏幕 · 没投屏时的小字', { text: screen.idleSub, size: r1(46 * s), weight: '500', color: '#5a6a8c', align: 'center' })
    layers.push({ id: sub, params: { opacity: opacityKeys(spans, true), offsetY: r1(SH * 0.14) } })
  }
  const bg = node('solid', '大屏幕 · 底', { mode: 'linear', colorA: '#f6f8fc', colorB: '#dde5f2', angle: 160, width: SW, height: SH })
  layers.push({ id: bg, params: {} })
  // 图层：插口 1 在最上面
  const params: Record<string, Scene3dParam> = {}
  layers.forEach((layer, i) => {
    for (const [k, v] of Object.entries(layer.params)) params[`in${i + 1}_${k}`] = v
  })
  const stack = node('layers2d', '大屏幕画面', params)
  layers.forEach((layer, i) => {
    g = connect(g, [layer.id, 'image'], [stack, `in${i + 1}`])
  })
  g = connect(g, [stack, 'image'], [textureId, 'image'])
  // 纹理按 16:9 那一条裁；画面是画布（不按模型格式翻转），这里固定翻转一次才是正的
  const rx = SW / comp.width
  const ry = SH / comp.height
  g = {
    ...g,
    nodes: g.nodes.map((n) =>
      n.id === textureId
        ? { ...n, params: { ...n.params, flipY: 'on', repeatX: r1(rx * 1000) / 1000, repeatY: r1(ry * 1000) / 1000, offsetX: r1(((1 - rx) / 2) * 1000) / 1000, offsetY: r1(((1 - ry) / 2) * 1000) / 1000 } }
        : n
    )
  }
  void duration
  return g
}

/** 不透明度关键帧：这几段里亮（100），段外 0；挨着的几段连成一段。spans 空 = 一直亮着 */
export function spanOpacity(spans: Array<[number, number]> | undefined, fps: number, fade = 0.3): Scene3dParam {
  if (!spans || !spans.length) return 100
  const merged: Array<[number, number]> = []
  for (const [a, b] of [...spans].sort((x, y) => x[0] - y[0])) {
    const last = merged[merged.length - 1]
    if (last && a - fade <= last[1] + fade) last[1] = Math.max(last[1], b)
    else merged.push([a, b])
  }
  const list: Key[] = [[0, 0]]
  for (const [a, b] of merged) list.push([Math.max(0, a - fade), 0], [a, 100], [b, 100], [b + fade, 0])
  return keys(fps, list)
}

/** 画面比例为 aspect 的一条（宽 / 高）在工程画面正中占多大（像素） */
export function bandOf(aspect: number, comp: { width: number; height: number }): { SW: number; SH: number } {
  if (comp.width / comp.height > aspect) {
    const SH = comp.height
    return { SW: Math.round(SH * aspect), SH }
  }
  const SW = comp.width
  return { SW, SH: Math.round(SW / aspect) }
}

/** 纹理按画面正中那一条裁（平铺 / 偏移），固定翻转（画面是画布） */
export function cropTexture(g: Scene3d, textureId: string, aspect: number, comp: { width: number; height: number }): Scene3d {
  const { SW, SH } = bandOf(aspect, comp)
  const rx = SW / comp.width
  const ry = SH / comp.height
  const q = (v: number): number => Math.round(v * 10000) / 10000
  return {
    ...g,
    nodes: g.nodes.map((n) => (n.id === textureId ? { ...n, params: { ...n.params, flipY: 'on', repeatX: q(rx), repeatY: q(ry), offsetX: q((1 - rx) / 2), offsetY: q((1 - ry) / 2) } } : n))
  }
}

/**
 * 通用屏幕画面（测评的竖屏、笔记本屏幕、3D 卡片正面用）：一个「图层」节点（layers 从上到下）+ 渐变底，
 * 按 picture.aspect 排在工程画面正中那一条，纹理按这一条裁，接到 textureId 的「画面」口。返回图层节点 id
 */
export function buildPicture(
  graph: Scene3d,
  picture: ScreenPicture,
  textureId: string,
  comp: { width: number; height: number },
  fps: number,
  title: string,
  at: { x: number; y: number }
): { graph: Scene3d; layersId: string } {
  let g = graph
  const { SW, SH } = bandOf(picture.aspect, comp)
  const fade = picture.fade ?? 0.3
  let row = 0
  const node = (type: string, name: string, params: Record<string, Scene3dParam>): string => {
    const r = addNode(g, type, at.x, at.y + row * 80, { name, params })
    row += 1
    g = r.graph
    return r.id
  }
  const frameOf = (t: number): number => Math.max(0, Math.round(t * fps))
  const span = (spans: Array<[number, number]> | undefined): Record<string, Scene3dParam> => {
    if (!spans?.length) return {}
    const a = Math.min(...spans.map((s) => s[0]))
    const b = Math.max(...spans.map((s) => s[1]))
    return { timeIn: frameOf(a - fade - 0.05), timeOut: frameOf(b + fade + 0.05) + 1 }
  }
  const layers: Array<{ id: string; params: Record<string, Scene3dParam> }> = []
  for (const L of picture.layers) {
    const op: Record<string, Scene3dParam> = L.spans?.length ? { opacity: spanOpacity(L.spans, fps, fade) } : {}
    if (L.kind === 'media') {
      // 素材按「只要素材本身」出图：大小是素材按比例放进工程画面的那个框，再缩到 box 里
      const fitW = Math.min(comp.width, comp.height * L.aspect)
      const fitH = fitW / L.aspect
      const bw = (L.box?.w ?? 1) * SW
      const bh = (L.box?.h ?? 1) * SH
      const scale = Math.min(bw / fitW, bh / fitH) * 100
      const id = node('input', `${title} · ${L.name}`, { trackId: L.trackId, fit: 'media' })
      layers.push({ id, params: { ...op, scale: r1(scale), offsetX: r1((L.box?.x ?? 0) * SW), offsetY: r1((L.box?.y ?? 0) * SH) } })
    } else if (L.kind === 'text') {
      const id = node('text', `${title} · ${L.name}`, {
        text: L.text,
        size: r1(Math.max(4, L.size * SW)),
        weight: L.weight ?? '700',
        color: L.color ?? '#1f2a44',
        align: L.align ?? 'center',
        ...(L.lineHeight ? { lineHeight: L.lineHeight } : {}),
        ...span(L.spans)
      })
      layers.push({ id, params: { ...op, offsetX: r1((L.x ?? 0) * SW), offsetY: r1((L.y ?? 0) * SH) } })
    } else {
      const full = Math.max(1, Math.round(L.w * SW))
      const x = (L.x ?? 0) * SW
      const id = node('solid', `${title} · ${L.name}`, {
        mode: L.colorB ? 'linear' : 'solid',
        colorA: L.color,
        ...(L.colorB ? { colorB: L.colorB, angle: L.angle ?? 180 } : {}),
        width: L.grow ? keys(fps, [[0, 1], [L.grow[0], 1, 'linear'], [L.grow[1], full]]) : full,
        height: Math.max(1, Math.round(L.h * SH))
      })
      // 进度条左边贴住：宽 w 时中心在 x - (full - w) / 2
      const offsetX = L.grow ? keys(fps, [[0, r1(x - (full - 1) / 2)], [L.grow[0], r1(x - (full - 1) / 2), 'linear'], [L.grow[1], r1(x)]]) : r1(x)
      layers.push({ id, params: { ...op, offsetX, offsetY: r1((L.y ?? 0) * SH) } })
    }
  }
  const bg = picture.bg ?? { colorA: '#f6f8fc', colorB: '#dde5f2', angle: 160 }
  const bgId = node('solid', `${title} · 底`, { mode: bg.colorB ? 'linear' : 'solid', colorA: bg.colorA, ...(bg.colorB ? { colorB: bg.colorB, angle: bg.angle ?? 160 } : {}), width: SW, height: SH })
  layers.push({ id: bgId, params: {} })
  const params: Record<string, Scene3dParam> = {}
  layers.forEach((layer, i) => {
    for (const [k, v] of Object.entries(layer.params)) params[`in${i + 1}_${k}`] = v
  })
  const stack = node('layers2d', title, params)
  layers.forEach((layer, i) => {
    g = connect(g, [layer.id, 'image'], [stack, `in${i + 1}`])
  })
  g = connect(g, [stack, 'image'], [textureId, 'image'])
  g = cropTexture(g, textureId, picture.aspect, comp)
  return { graph: g, layersId: stack }
}

/**
 * 3D合成素材库「白色办公室（整套）」：往现有的节点图里加白色影棚、整套家具、坐在桌后的黑框眼镜球，主链的摄像机摆到中景。
 * 不带动画（要整条口播用 make_glasses_ball_style1）
 */
export function addOfficeSet(graph: Scene3d, assets: Partial<Record<OfficeItem, ModelAsset>>, comp: { width: number; height: number }): { graph: Scene3d; notes: string[] } {
  let g = graph
  const chain = mainChain(g)
  const x0 = (chain.merge?.x ?? 400) - 260
  const y0 = (chain.merge?.y ?? 0) + 200
  const studio = addNode(g, 'studio', x0, y0, { name: '白色影棚', params: { shadowOpacity: 30, shadowSoftness: 7, keyElevation: 62, keyAzimuth: 212, keyIntensity: 1.25 } })
  g = attachToScene(studio.graph, studio.id)
  const furnished = placeFurniture(g, assets, comp, true, assets.display ? 'landscape' : null)
  g = furnished.graph
  const ball = addNode(g, 'character', x0, y0 + 120, {
    name: '黑框眼镜球',
    params: {
      fruit: 'glassesBall',
      positionX: BALL_AT[0],
      positionY: BALL_AT[1],
      positionZ: BALL_AT[2],
      rotationY: -6,
      lookX: 0,
      hop: 'off',
      idle: 45,
      ballHands: true,
      handSize: 70,
      typeReach: TYPE_REACH,
      typeDrop: TYPE_DROP
    }
  })
  g = attachToScene(ball.graph, ball.id)
  const camera = mainChain(g).camera
  if (camera) {
    // 带大屏幕的整套：摄像机摆到同框（角色和大屏幕都拍得到），不然中景
    const pose = shotPose(assets.display ? 'presenter' : 'medium', { tall: officeTallness(comp.width, comp.height), display: assets.display ? 'landscape' : null, aspect: comp.width / comp.height })
    g = {
      ...g,
      nodes: g.nodes.map((n) =>
        n.id === camera.id
          ? {
            ...n,
            params: {
              ...n.params,
              mode: 'target',
              positionX: pose.pos[0],
              positionY: pose.pos[1],
              positionZ: pose.pos[2],
              targetX: pose.target[0],
              targetY: pose.target[1],
              targetZ: pose.target[2],
              focal: r1(pose.focal)
            }
          }
          : n
      )
    }
  }
  const render = mainChain(g).render
  if (render && render.params?.style === 'toon') furnished.notes.push('渲染3D 现在是卡通风格：白色办公室按照片感（标准）调的，要的话把渲染3D 的风格改回「标准」')
  return { graph: g, notes: furnished.notes }
}

export type OfficeBuilt = {
  graph: Scene3d
  characterId: string
  cameraId: string
  studioId: string
  laptopScreenId: string | null
  /** 大屏幕画面（图层节点；没放大屏幕时 null） */
  displayImageId: string | null
  /** 笔记本屏幕画面（图层节点；没给 pictures.laptop 时 null） */
  laptopImageId: string | null
  /** 每句的机位（返回给 AI 看） */
  shots: Array<{ at: number; cam: OfficeCam; cut: boolean }>
  notes: string[]
}

export function buildGlassesOfficeGraph(input: OfficeInput): OfficeBuilt {
  const { fps, duration: D } = input
  const tall = officeTallness(input.width, input.height)
  const notes: string[] = []
  let g: Scene3d = { version: 1, nodes: [], links: [] }
  const add = (type: string, name: string, params: Record<string, Scene3dParam>, x: number, y: number): string => {
    const r = addNode(g, type, x, y, { name, params })
    g = r.graph
    return r.id
  }
  // ① 主链：合并3D → 渲染3D → 输出，摄像机接渲染3D
  const merge = add('merge3d', '合并3D', {}, 900, 0)
  const render = add('render3d', '渲染3D', { style: 'standard', toneMapping: 'neutral', exposure: 0.15 }, 1150, 40)
  const output = add('output', '输出', {}, 1400, 40)
  g = connect(g, [merge, 'scene'], [render, 'scene'])
  g = connect(g, [render, 'image'], [output, 'image'])

  // ② 白色影棚
  const studio = add(
    'studio',
    '白色影棚',
    { ...(input.palette.background ? { background: input.palette.background } : {}), shadowOpacity: 30, shadowSoftness: 7, keyElevation: 62, keyAzimuth: 212, keyIntensity: 1.25 },
    640,
    -160
  )
  g = attachToScene(g, studio)

  // ③ 家具：按真实尺寸摆（每件一个节点组，双击进去改每一块的颜色）；教程扩展再摆一块投屏大屏幕
  const comp = { width: input.width, height: input.height }
  const geom = DISPLAYS[input.displayKind ?? 'landscape']
  const wantDisplay = Boolean(input.screen || input.pictures?.display)
  const display: DisplayKind | null = wantDisplay && input.assets[geom.item] ? geom.kind : null
  if (wantDisplay && !display) notes.push(`内置模型 ${OFFICE_ITEM_FILE[geom.item]} 没读出来：没放投屏，屏幕上的内容按普通机位拍`)
  const so: ShotOpts = { tall, display, aspect: input.width / input.height, shots: input.shots }
  // 投屏拉回到讲解者的侧面时，给眼镜和嘴型留出无遮挡的空间。
  const science = input.screen?.shows.some((show) => show.demo)
  const furnished = placeFurniture(g, input.assets, comp, input.props, display, science ? 0.55 : 1)
  g = furnished.graph
  notes.push(...furnished.notes)
  let displayImageId: string | null = null
  let laptopImageId: string | null = null
  if (display) {
    const tex = furnished.displayScreenTexture
    if (!tex) notes.push('投屏的屏幕那一块没找到纹理节点：屏幕上没接画面')
    else if (input.pictures?.display) {
      const r = buildPicture(g, input.pictures.display, tex, comp, fps, '投屏画面', { x: -1500, y: 1500 })
      g = r.graph
      displayImageId = r.layersId
    } else if (input.screen) {
      g = buildScreenImage(g, input.screen, tex, comp, fps, D)
      displayImageId = g.nodes.find((n) => n.type === 'layers2d' && n.name === '大屏幕画面')?.id ?? null
    }
  }
  if (input.pictures?.laptop) {
    if (furnished.laptopScreenTexture) {
      const r = buildPicture(g, input.pictures.laptop, furnished.laptopScreenTexture, comp, fps, '笔记本屏幕', { x: -1900, y: 1500 })
      g = r.graph
      laptopImageId = r.layersId
    } else notes.push('笔记本屏幕那一块没找到纹理节点：笔记本上没接画面')
  }
  // 配色：改导入后那几块模型节点的颜色
  const recolor = (file: string, part: string, color: string | undefined): void => {
    if (!color) return
    g = { ...g, nodes: g.nodes.map((n) => (n.type === 'model' && n.params?.file === file && n.params?.part === part ? { ...n, params: { ...n.params, color } } : n)) }
  }
  recolor(OFFICE_ITEM_FILE.desk, 'top', input.palette.desk)
  recolor(OFFICE_ITEM_FILE.desk, 'frame', input.palette.frame)
  recolor(OFFICE_ITEM_FILE.desk, 'panel', input.palette.frame)
  recolor(OFFICE_ITEM_FILE.chair, 'cushion', input.palette.chair)
  recolor(OFFICE_ITEM_FILE.laptop, 'base', input.palette.laptop)
  recolor(OFFICE_ITEM_FILE.laptop, 'lid', input.palette.laptop)
  const laptopScreen = g.nodes.find((n) => n.type === 'model' && n.params?.file === OFFICE_ITEM_FILE.laptop && n.params?.part === 'screen')?.id ?? null

  // ④ 机位：开场全景（在打字）→ 每句一个机位；讲教程的句子运镜到大屏幕（滑过去），讲完再滑回来
  const onScreen = (cam: OfficeCam): boolean => cam === 'display' || cam === 'presenter'
  const beats = [...input.beats]
    .sort((a, b) => a.t0 - b.t0)
    .map((b) => {
      if (!display) return onScreen(b.cam) ? { ...b, cam: 'medium' as OfficeCam } : b
      return b.show && !onScreen(b.cam) ? { ...b, cam: 'display' as OfficeCam, cut: false } : b
    })
  type CamSeg = { start: number; end: number; pose: Pose; cut: boolean; cam: OfficeCam }
  const segs: CamSeg[] = []
  const first = beats[0]
  const intro = first ? Math.max(0, Math.min(input.intro, first.t0)) : 0
  if (intro >= 0.8) segs.push({ start: 0, end: 0, pose: shotPose('wide', so), cut: true, cam: 'wide' })
  beats.forEach((b, i) => {
    // 换镜头比开口早 0.2 秒（运镜到大屏幕早 0.5 秒：开口时镜头已经在路上）；离上一个镜头至少 1.2 秒，太短的句子接着用上一个镜头
    const toScreen = b.cam === 'display'
    const want = i === 0 && !segs.length ? 0 : Math.max(0, b.t0 - (toScreen ? 0.5 : 0.2))
    const prev = segs[segs.length - 1]
    // 开场全景到第一句：一开口就切（开场本来就短）；去大屏幕的句子只要离上一个镜头 0.6 秒
    const gap = i === 0 || toScreen ? 0.6 : 1.2
    // 一连几句都在大屏幕上：镜头停在那儿不动
    if (prev && prev.cam === b.cam && (b.cut || onScreen(b.cam))) return
    if (prev && want - prev.start < gap) {
      // 上一个镜头刚换上、这句就要去大屏幕：上一个镜头直接改成去大屏幕（教程内容不能漏拍）
      if (toScreen && !onScreen(prev.cam) && (segs.length > 1 || prev.start > 0 || i > 0)) {
        prev.cam = 'display'
        prev.pose = shotPose('display', so)
        prev.cut = false
      }
      return
    }
    // 从大屏幕回来：滑回去，不硬切
    const cut = prev && onScreen(prev.cam) && !onScreen(b.cam) ? false : b.cut
    const pose = shotPose(b.cam, so)
    if (science && b.cam === 'side' && comp.width >= comp.height) pose.pos = [-2150, 1385, 450]
    segs.push({ start: want, end: 0, pose, cut, cam: b.cam })
  })
  if (!segs.length) segs.push({ start: 0, end: 0, pose: shotPose('medium', so), cut: true, cam: 'medium' })
  segs.forEach((s, i) => {
    s.end = i + 1 < segs.length ? (segs[i + 1] as CamSeg).start : D
  })
  const cx: Key[] = []
  const cy: Key[] = []
  const cz: Key[] = []
  const tx: Key[] = []
  const ty: Key[] = []
  const tz: Key[] = []
  const fl: Key[] = []
  const pushPose = (t: number, p: Pose, ease?: string): void => {
    cx.push([t, p.pos[0], ease])
    cy.push([t, p.pos[1], ease])
    cz.push([t, p.pos[2], ease])
    tx.push([t, p.target[0], ease])
    ty.push([t, p.target[1], ease])
    tz.push([t, p.target[2], ease])
    fl.push([t, p.focal, ease])
  }
  const frame = 1 / fps
  segs.forEach((s, i) => {
    const side = i % 2 === 0 ? 1 : -1
    const endPose = drift(s.pose, Math.min(0.09, 0.012 * (s.end - s.start)), side * 0.6)
    // 硬切：这一帧直接是新机位；滑过去：上一段的终点平滑地挪到这一段的起点（用这一段前四成、最多 1.1 秒；
    // 去大屏幕、从大屏幕回来走得远，最多 1.4 秒）
    const far = onScreen(s.cam) || onScreen(segs[i - 1]?.cam ?? 'medium')
    const glide = i > 0 && !s.cut ? Math.min(far ? 1.4 : 1.1, (s.end - s.start) * (far ? 0.5 : 0.4)) : 0
    pushPose(s.start + glide, s.pose, 'linear')
    // 这一段最后一帧：下一段硬切就停住（hold，下一帧跳过去），滑过去就平滑接上
    const next = segs[i + 1]
    pushPose(Math.max(s.start + glide + frame, s.end - frame), endPose, next && next.cut ? 'hold' : 'ease')
  })
  const camera = add(
    'camera',
    '摄像机',
    {
      mode: 'target',
      positionX: keys(fps, cx),
      positionY: keys(fps, cy),
      positionZ: keys(fps, cz),
      targetX: keys(fps, tx),
      targetY: keys(fps, ty),
      targetZ: keys(fps, tz),
      focal: keys(fps, fl)
    },
    900,
    220
  )
  g = connect(g, [camera, 'camera'], [render, 'camera'])

  // ⑤ 角色：朝向（转向当前机位 / 转向电脑打字）、手势时间轴、表情、点头摇头
  const yaw: Key[] = []
  const lookX: Key[] = []
  const lookY: Key[] = []
  const pitch: Key[] = []
  const amount: Key[] = []
  const track: string[] = []
  const camAt = (t: number): CamSeg => segs.filter((s) => s.start <= t + 1e-6).pop() ?? (segs[0] as CamSeg)
  /** 某一刻要面向哪：打字 = 电脑；不然 = 那一刻的镜头 */
  type Face = { body: number; eyes: number; down: number }
  const typingFace: Face = { body: TYPE_YAW, eyes: 0, down: 0 }
  const screenYawFull = display ? (Math.atan2(geom.center[0] - HEAD[0], geom.center[2] - HEAD[2]) * 180) / Math.PI : SCREEN_YAW_FULL
  const screenBody = Math.max(-48, Math.min(48, screenYawFull * 0.7))
  const screenFace: Face = { body: screenBody, eyes: eyesFor(screenYawFull - screenBody), down: 0 }
  /** 面向场景里的一个点（选手卡、奖牌、数据柱…）：身子转七成（最多 48°），剩下的眼睛看过去 */
  const pointFace = (p: Vec3): Face => {
    const full = (Math.atan2(p[0] - HEAD[0], p[2] - HEAD[2]) * 180) / Math.PI
    const body = Math.max(-48, Math.min(48, full * 0.7))
    return { body, eyes: eyesFor(full - body), down: 0 }
  }
  const camFace = (t: number): Face => {
    const seg = camAt(t)
    // 过肩镜头在角色身后：不回头，照旧对着电脑
    if (seg.cam === 'screen') return { ...typingFace }
    // 大屏幕镜头：转过去看着大屏幕；同框：身子转到镜头和大屏幕中间（像讲解员），眼睛看镜头
    if (seg.cam === 'display') return { ...screenFace }
    if (seg.cam === 'presenter') {
      const cam = yawToward(seg.pose.pos).full
      const body = Math.max(-48, Math.min(48, (cam + screenYawFull) / 2))
      return { body, eyes: eyesFor(cam - body), down: 0 }
    }
    const f = yawToward(seg.pose.pos)
    return { body: f.body, eyes: f.eyes, down: 0 }
  }
  const faceTo = (t: number, f: Face, turn = 0.45): void => {
    // 先停在原来的样子，再用 turn 秒转过去
    const last = yaw[yaw.length - 1]
    if (last && t > last[0] + 1e-3) {
      yaw.push([t, last[1]])
      lookX.push([t, (lookX[lookX.length - 1] ?? [0, 0])[1]])
    }
    yaw.push([t + turn, f.body])
    lookX.push([t + turn, f.eyes])
  }
  /** 手上的动作先收齐，最后按时间排开（前一个让后一个：后一个开始前 0.1 秒收完） */
  const hands: Array<{ a: number; b: number; kind: string; side: 'left' | 'right'; keep: boolean }> = []
  const gestureOn = (a: number, b: number, kind: string, side: 'left' | 'right', keep = false): void => {
    if (b - a >= 0.45) hands.push({ a: Math.max(0, a), b, kind, side, keep })
  }
  // 开场：在电脑上打字，第一句前转过来
  yaw.push([0, intro >= 0.8 ? TYPE_YAW : camFace(0).body])
  lookX.push([0, intro >= 0.8 ? 0 : camFace(0).eyes])
  lookY.push([0, 0])
  amount.push([0, 0])
  pitch.push([0, 0])
  if (intro >= 0.8 && first) {
    gestureOn(0, Math.max(0.4, first.t0 - 0.35), 'type', 'right', true)
    lookY.push([0.01, -20], [Math.max(0.3, first.t0 - 0.5), -20], [Math.max(0.5, first.t0 - 0.1), 0])
  }
  const emo = new Map<string, Seg[]>()
  beats.forEach((b, i) => {
    const next = beats[i + 1]
    // 这句开口前转向这一句的镜头（打字的句子转向电脑）
    const turnAt = Math.max(0, b.t0 - (i === 0 && intro >= 0.8 ? 0.45 : 0.15))
    // 边打字边说：身子朝电脑，眼睛瞟向镜头（过肩镜头在身后，就看着屏幕）
    const camSeg = camAt(b.t0)
    const typingEyes = camSeg.cam === 'screen' ? 0 : eyesFor(yawToward(camSeg.pose.pos).full - TYPE_YAW)
    faceTo(turnAt, b.type ? { ...typingFace, eyes: typingEyes } : b.face ? pointFace(b.face) : camFace(b.t0))
    if (b.type) gestureOn(b.t0, b.t1, 'type', 'right', true)
    // 换镜头的时候（句中）也跟着转
    for (const s of segs) {
      if (s.start > b.t0 + 0.3 && s.start < b.t1 - 0.4 && !b.type && !b.face) faceTo(s.start + 0.05, camFace(s.start + 0.06), 0.4)
    }
    for (const gst of b.gestures) {
      const kind = HAND_GESTURE[gst.gesture]
      if (kind && !(b.type && kind !== 'type')) gestureOn(gst.at, Math.min(gst.at + gst.sec, next ? next.t0 - 0.05 : D), kind, gst.side)
      if (gst.gesture === 'nod' || gst.gesture === 'bow') {
        const deep = gst.gesture === 'bow' ? 12 : 6
        pitch.push([gst.at, 0], [gst.at + 0.2, deep], [gst.at + 0.42, 0], [gst.at + 0.62, deep * 0.6], [gst.at + 0.84, 0])
      }
      if (gst.gesture === 'shake') {
        const base = yaw[yaw.length - 1]?.[1] ?? 0
        const s0 = Math.max(gst.at, (yaw[yaw.length - 1]?.[0] ?? 0) + 0.05)
        yaw.push([s0, base], [s0 + 0.16, base + 9], [s0 + 0.38, base - 9], [s0 + 0.6, base + 5], [s0 + 0.8, base])
      }
      if (gst.gesture === 'shrug') {
        const list = emo.get('puzzled') ?? []
        list.push({ a: gst.at, b: gst.at + gst.sec, v: 60 })
        emo.set('puzzled', list)
      }
      if (gst.gesture === 'heart') {
        const list = emo.get('love') ?? []
        list.push({ a: gst.at, b: gst.at + gst.sec, v: 75 })
        emo.set('love', list)
      }
    }
    if (b.emotion && b.emotion !== 'neutral') {
      const [k, v] = EMOTION_KEY[b.emotion]
      const list = emo.get(k) ?? []
      list.push({ a: b.t0 - 0.1, b: b.t1 + 0.25, v })
      emo.set(k, list)
    }
    // 两句之间停得久（1.3 秒以上）：低头看一眼电脑、敲两下再转回来
    if (next && next.t0 - b.t1 > 1.3 && !b.type && !next.type && !(display && (b.show || next.show))) {
      const a = b.t1 + 0.15
      faceTo(a, { ...typingFace }, 0.4)
      gestureOn(a + 0.25, next.t0 - 0.4, 'type', 'right')
      lookY.push([a, 0], [a + 0.35, -22], [next.t0 - 0.45, -22], [next.t0 - 0.2, 0])
    }
  })
  // 片尾：转向最后一个镜头，挥手
  const last = beats[beats.length - 1]
  if (last && input.outroWave && D - last.t1 > 0.9) gestureOn(last.t1 + 0.1, Math.min(D - 0.1, last.t1 + 2.2), 'wave', 'right')
  // 排开手上的动作，写成手势时间轴 + 手势幅度（每段开头从 0 抬起、结尾放回 0，换手势时手先垂下）
  hands.sort((a, b) => a.a - b.a)
  const laid: typeof hands = []
  for (const h of hands) {
    const prev = laid[laid.length - 1]
    if (prev && h.a < prev.b + 0.1) {
      // 打字（要保住的）不让；别的往后让
      if (prev.keep && !h.keep) {
        h.a = prev.b + 0.1
        if (h.b - h.a < 0.45) continue
      } else {
        prev.b = h.a - 0.1
        if (prev.b - prev.a < 0.45) laid.pop()
      }
    }
    laid.push(h)
  }
  for (const h of laid) {
    const fadeIn = Math.min(0.3, (h.b - h.a) * 0.3)
    const fadeOut = Math.min(0.3, (h.b - h.a) * 0.3)
    track.push(`${Math.max(0, h.a - 0.03).toFixed(2)} ${h.kind}:${h.side}`)
    amount.push([Math.max(0, h.a - 0.02), 0], [h.a + fadeIn, 100], [Math.max(h.a + fadeIn, h.b - fadeOut), 100], [h.b, 0])
  }
  const emotionParams: Record<string, Scene3dParam> = {}
  for (const [k, list] of emo) {
    const out: Key[] = [[0, 0]]
    for (const s of mergeSegs(list)) out.push([Math.max(0, s.a - 0.3), 0], [s.a, s.v], [s.b, s.v], [s.b + 0.35, 0])
    emotionParams[k] = keys(fps, out)
  }
  const sortKeys = (list: Key[]): Key[] => [...list].sort((a, b) => a[0] - b[0])
  const character = add(
    'character',
    '黑框眼镜球',
    {
      fruit: 'glassesBall',
      positionX: BALL_AT[0],
      positionY: BALL_AT[1],
      positionZ: BALL_AT[2],
      rotationY: keys(fps, sortKeys(yaw)),
      rotationX: keys(fps, sortKeys(pitch)),
      lookX: keys(fps, sortKeys(lookX)),
      lookY: keys(fps, sortKeys(lookY)),
      hop: 'off',
      idle: 45,
      ballHands: true,
      handSize: 70,
      gestureTrack: track.join(' | '),
      gestureAmount: keys(fps, sortKeys(amount)),
      typeReach: TYPE_REACH,
      typeDrop: TYPE_DROP,
      ...(input.palette.ball ? { bodyColor: input.palette.ball, handColor: input.palette.ball } : {}),
      ...emotionParams
    },
    640,
    40
  )
  g = attachToScene(g, character)
  return {
    graph: g,
    characterId: character,
    cameraId: camera,
    studioId: studio,
    laptopScreenId: laptopScreen,
    displayImageId,
    laptopImageId,
    shots: segs.map((s) => ({ at: Math.round(s.start * 100) / 100, cam: s.cam, cut: s.cut })),
    notes
  }
}

/** 一组 [秒, 值, 缓动] → 参数（测评的 3D 物件动画用，同 keys） */
export const officeKeys = keys
export type OfficeKey = Key

export const OFFICE_LAYOUT = { BALL_AT, LAPTOP_AT, LAPTOP_YAW, KEYBOARD, TYPE_YAW, TYPE_REACH, TYPE_DROP, DISPLAY_AT, DISPLAY_YAW, DISPLAY_CENTER, SCREEN_YAW_FULL }
