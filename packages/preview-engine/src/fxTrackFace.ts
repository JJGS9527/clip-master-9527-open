/**
 * 「跟踪」分类里靠逐帧 478 个五官点（faceMeshes.ts，和人脸分类同一套识别）做的几款：
 *
 * - 人脸贴纸：墨镜、猫耳、兔耳、胡子、皇冠、头顶问号、汗滴、爱心眼、害羞腮红 —— 按五官点定位，
 *   跟着歪头转、跟着远近缩放，侧脸时往转过去的那边挪一点、压窄一点；
 * - 说话气泡：挂在嘴角旁边，按嘴张开的程度弹一下；可以只在说话时出现；
 * - 多人打码：画面里所有的脸（多人识别，一张脸一个五官点文件），按脸型 / 椭圆 / 方框打马赛克、模糊、
 *   纯色、盖表情，或者给每个人画眼部黑条；
 * - 跟脸构图：整层推近、把脸放在画面中间 / 三分线上，镜头带惯性地跟着脸走；横屏素材放进竖屏时
 *   自动铺满、跟着人裁。这两款改的是整层的变换（effects.ts 的 foldTransform 里加 framingTransform），
 *   不画东西，走直绘（DIRECT_BLIT）时缩放后的画面照样清楚。
 *
 * 五官点由属性面板的 FacePanel 自动识别（效果一上时间线就在后台跑），参数 mesh 里只记引用；
 * 贴纸 / 气泡 / 打码画在 work 阶段（srcToWork 换到 work 坐标，镜像、绘制框都对得上）。
 * id / 参数名 / 选项值会存进工程，发布后不能改。
 */
import { FACE_IDS } from './fxFace'
import { faceMeshAtTime, faceMeshesFor, faceMeshFor, type FaceMeshItem, type FaceMeshSample } from './faceMeshes'
import { srcToWork, trackScratch, type SrcMap } from './fxTrack'
import { boolParam, numParam, strParam, type MotionParamDef, type MotionValues } from './motionParams'
import { effectFont, effectFontOptions } from './effectFonts'
import { lockDraw, lockShotPlan, lockSource, type LockCam } from './editor19Lock'

type Ctx = CanvasRenderingContext2D
type Box = { x: number; y: number; w: number; h: number }
type P = [number, number]

export type TrackFaceEffectDef = { id: string; name: string; category: 'track' | 'eb3'; durationFrames: number; params: MotionParamDef[] }

export type TrackFaceItem = FaceMeshItem & {
  id: string
  time?: number
  duration?: number
  frameSec?: number
  face?: Box
}

export type TrackFaceTools = {
  values: (item: TrackFaceItem) => MotionValues
  map: SrcMap
}

// ── 参数 ──────────────────────────────────────────────────────────────

type Group = MotionParamDef['group']
const R = (key: string, label: string, group: Group, min: number, max: number, step: number, def: number, unit?: string): MotionParamDef => ({
  key,
  label,
  type: 'range',
  group,
  min,
  max,
  step,
  default: def,
  ...(unit ? { unit } : {})
})
const C = (key: string, label: string, def: string): MotionParamDef => ({ key, label, type: 'color', group: 'look', default: def })
const B = (key: string, label: string, group: Group, def: boolean): MotionParamDef => ({ key, label, type: 'toggle', group, default: def })
const S = (key: string, label: string, group: Group, def: string, options: Array<[string, string]>): MotionParamDef => ({
  key,
  label,
  type: 'select',
  group,
  default: def,
  options: options.map(([value, name]) => ({ value, label: name }))
})
const T = (key: string, label: string, def: string): MotionParamDef => ({ key, label, type: 'text', group: 'text', default: def })
/** 五官点的引用（识别完写进来，面板不显示；多人打码时一张脸一个引用） */
const MESH: MotionParamDef = { key: 'mesh', label: '五官点（自动识别生成）', type: 'text', group: 'text', default: '', hidden: true }

const STICKER_KINDS: Array<[string, string, string]> = [
  // [值, 名字, 默认颜色]
  ['glasses', '墨镜', '#111318'],
  ['catears', '猫耳', '#3B2A26'],
  ['bunny', '兔耳', '#FFFFFF'],
  ['mustache', '胡子', '#2B1D18'],
  ['crown', '皇冠', '#FFC83D'],
  ['question', '头顶问号', '#FFD43B'],
  ['sweat', '汗滴', '#5EC8FF'],
  ['hearteyes', '爱心眼', '#FF3B6B'],
  ['blush', '害羞腮红', '#FF7A9C']
]

function stickerParams(kind: string, color: string): MotionParamDef[] {
  return [
    S(
      'kind',
      '贴纸',
      'look',
      kind,
      STICKER_KINDS.map(([value, name]) => [value, name])
    ),
    C('color', '颜色', color),
    R('size', '大小', 'look', 0.4, 2.5, 0.01, 1),
    R('offsetX', '左右挪（脸宽比例）', 'transform', -1, 1, 0.01, 0),
    R('offsetY', '上下挪（脸宽比例）', 'transform', -1, 1, 0.01, 0),
    R('opacity', '不透明度', 'look', 0, 1, 0.01, 1),
    B('tilt', '跟着歪头转', 'look', true),
    B('pop', '开头弹出来', 'anim', true),
    MESH
  ]
}

const BUBBLE_PARAMS: MotionParamDef[] = [
  T('text', '气泡里的字（换行 = 换行）', '真的假的？'),
  S('style', '气泡样式', 'look', 'round', [
    ['round', '圆角对话框'],
    ['comic', '漫画爆炸框'],
    ['think', '云朵（心里想）']
  ]),
  S('side', '放在哪边', 'look', 'auto', [
    ['auto', '自动（脸的哪边空就放哪边）'],
    ['left', '画面左边'],
    ['right', '画面右边']
  ]),
  C('fill', '气泡颜色', '#FFFFFF'),
  C('ink', '文字颜色', '#111111'),
  S('font', '字体', 'look', 'douyin', effectFontOptions()),
  R('size', '字号（画面短边比例）', 'look', 0.02, 0.12, 0.002, 0.05),
  R('bounce', '张嘴时弹的幅度', 'anim', 0, 1, 0.01, 0.6),
  B('talking', '只在说话时出现', 'anim', false),
  R('offsetY', '上下挪（脸高比例）', 'transform', -1, 1, 0.01, 0),
  MESH
]

function privacyParams(mode: string, shape: string): MotionParamDef[] {
  return [
    S('mode', '打码方式', 'look', mode, [
      ['mosaic', '马赛克'],
      ['blur', '模糊'],
      ['color', '纯色遮挡'],
      ['emoji', '盖表情'],
      ['eyebar', '眼部黑条']
    ]),
    S('shape', '形状', 'look', shape, [
      ['oval', '按脸型（贴着脸的轮廓）'],
      ['ellipse', '椭圆'],
      ['box', '方框']
    ]),
    R('cells', '马赛克格数（一张脸横向）', 'look', 4, 30, 1, 9),
    R('blurAmt', '模糊强度', 'look', 0, 1, 0.01, 0.6),
    C('color', '遮挡颜色', '#111111'),
    T('emoji', '表情（盖表情用）', '😎'),
    R('expand', '范围扩大（脸的比例）', 'transform', -0.2, 0.8, 0.01, 0.14),
    R('feather', '边缘羽化', 'look', 0, 1, 0.01, 0.15),
    R('opacity', '不透明度', 'look', 0, 1, 0.01, 1),
    MESH
  ]
}

function framingParams(d: { zoom: number; fill: boolean; pos: string; y: number }): MotionParamDef[] {
  return [
    R('zoom', '推近倍数', 'transform', 1, 2.5, 0.01, d.zoom),
    B('fill', '铺满画面（横屏素材放进竖屏时自动裁成竖屏）', 'transform', d.fill),
    S('pos', '脸放在哪', 'transform', d.pos, [
      ['center', '画面中间'],
      ['thirdL', '左三分线'],
      ['thirdR', '右三分线']
    ]),
    R('y', '脸的高度（画面高度比例，小 = 靠上）', 'transform', 0.2, 0.7, 0.005, d.y),
    R('follow', '镜头跟随（越大越稳、越慢）', 'anim', 0.05, 2, 0.01, 0.6, '秒'),
    R('inSec', '推近用时（开头）', 'anim', 0, 3, 0.05, 0.6, '秒'),
    R('outSec', '拉回用时（结尾，0 = 不拉回）', 'anim', 0, 3, 0.05, 0, '秒'),
    MESH
  ]
}

/** 头部锁定运镜（人物叙事 风格13 的运镜单独拿出来用）：脸钉住、镜头缓缓拉远，取景算法在 editor19Lock.ts */
const HEADLOCK_PARAMS: MotionParamDef[] = [
  R('zoom', '拉远后的放大倍数', 'transform', 1, 1.8, 0.01, 1.08),
  R('pull', '拉远幅度（开头比结尾大多少）', 'transform', 0, 0.6, 0.01, 0.18),
  R('pullSec', '拉远用时（0 = 整条效果）', 'anim', 0, 30, 0.1, 0, '秒'),
  R('lock', '锁头力度（0 = 只拉远）', 'transform', 0, 1, 0.01, 1),
  { ...R('follow', '跟头平滑（越小钉得越紧）', 'anim', 0.02, 1, 0.01, 0.12, '秒'), when: [{ key: 'lock', not: [0] }] },
  { ...R('maxZoom', '为锁头最多放大到', 'transform', 1, 2.5, 0.01, 1.45), when: [{ key: 'lock', not: [0] }] },
  S('place', '脸钉在哪', 'transform', 'auto', [
    ['auto', '按原片取景'],
    ['fixed', '自己定位置']
  ]),
  { ...R('x', '固定点 · 横向（画面比例）', 'transform', 0.25, 0.75, 0.005, 0.5), when: [{ key: 'place', is: ['fixed'] }] },
  { ...R('y', '固定点 · 纵向（画面比例）', 'transform', 0.2, 0.7, 0.005, 0.44), when: [{ key: 'place', is: ['fixed'] }] },
  MESH
]

function def(id: string, name: string, params: MotionParamDef[]): TrackFaceEffectDef {
  return { id, name, category: 'track', durationFrames: 150, params }
}

export const TRACK_FACE_ASSETS: TrackFaceEffectDef[] = [
  ...STICKER_KINDS.map(([kind, name, color]) => def(`fx-tk-sticker-${kind}`, `人脸贴纸·${name}（跟着脸走）`, stickerParams(kind, color))),
  def('fx-tk-bubble', '说话气泡（挂在嘴边，张嘴时弹）', BUBBLE_PARAMS),
  def('fx-tk-faces-mosaic', '多人自动打码·马赛克（画面里所有的脸）', privacyParams('mosaic', 'ellipse')),
  def('fx-tk-faces-blur', '按脸型精确打码·模糊（所有的脸）', privacyParams('blur', 'oval')),
  def('fx-tk-faces-eyebar', '眼部黑条（所有的脸）', privacyParams('eyebar', 'oval')),
  def('fx-tk-faces-emoji', '表情遮脸（所有的脸）', privacyParams('emoji', 'oval')),
  def('fx-tk-framing', '跟脸推近（脸保持在画面中间）', framingParams({ zoom: 1.35, fill: false, pos: 'center', y: 0.4 })),
  def('fx-tk-reframe', '横屏转竖屏·跟着人裁', framingParams({ zoom: 1, fill: true, pos: 'center', y: 0.42 })),
  def('fx-e19-headlock', '头部锁定运镜（锁头：脸钉住，镜头缓缓拉远）', HEADLOCK_PARAMS),
  // 多层版式 第二种剪辑风格：放在效果窗口「多层版式」组里（category eb3），但走的是这里的五官点跟踪和整层变换
  {
    id: 'fx-eb3-sway',
    name: '跟头摇晃（跟踪头部，整个画面跟着自然晃）',
    category: 'eb3',
    durationFrames: 300,
    params: [
      R('gain', '跟头幅度（头动多少画面跟着动多少倍）', 'transform', 0, 4, 0.05, 1.6),
      R('amp', '最大晃动（画面比例）', 'transform', 0.005, 0.08, 0.001, 0.03),
      S('axis', '晃动方向', 'transform', 'xy', [
        ['xy', '上下左右'],
        ['x', '只左右'],
        ['y', '只上下']
      ]),
      S('dir', '跟头方向', 'transform', 'with', [
        ['with', '跟着头走（头往左画面往左）'],
        ['against', '反着走（像镜头在追）']
      ]),
      R('calm', '基准位置的平滑（越大越只留快的晃动）', 'anim', 0.4, 4, 0.05, 1.6, '秒'),
      R('smooth', '晃动的柔和度（越大越柔）', 'anim', 0.02, 0.5, 0.01, 0.1, '秒'),
      R('drift', '没识别到脸时的自然漂移', 'transform', 0, 1, 0.01, 0.5),
      R('inSec', '开头渐入', 'anim', 0, 2, 0.05, 0.3, '秒'),
      R('outSec', '结尾渐出', 'anim', 0, 2, 0.05, 0.3, '秒'),
      MESH
    ]
  }
]

export const TRACK_FACE_IDS: ReadonlySet<string> = new Set(TRACK_FACE_ASSETS.map((item) => item.id))

/** 多人识别（一张脸一个五官点文件）的那几款 */
export const FACE_MULTI_IDS: ReadonlySet<string> = new Set(['fx-tk-faces-mosaic', 'fx-tk-faces-blur', 'fx-tk-faces-eyebar', 'fx-tk-faces-emoji'])

/** 改整层变换（foldTransform）的那两款：work 阶段什么都不画 */
export const FRAMING_IDS: ReadonlySet<string> = new Set(['fx-tk-framing', 'fx-tk-reframe', 'fx-eb3-sway', 'fx-e19-headlock'])

/**
 * 所有要逐帧五官点的效果（人脸分类 + 这里这几款）：自动识别、FacePanel、引擎预读 / 导出等待都按它。
 * 注意 FACE_IDS 本身另有用处（逐像素阶段、GL 着色器），不能把这几款并进去。
 */
export const FACE_MESH_IDS: ReadonlySet<string> = new Set([...FACE_IDS, ...TRACK_FACE_IDS])

// ── 五官点 → work 坐标的脸 ────────────────────────────────────────────

const OVAL = [10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377, 152, 148, 176, 149, 150, 136, 172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109]

const clamp = (v: number, a: number, b: number): number => Math.min(b, Math.max(a, v))
const clamp01 = (v: number): number => clamp(v, 0, 1)
const smoothstep = (a: number, b: number, x: number): number => {
  const t = clamp01((x - a) / (b - a))
  return t * t * (3 - 2 * t)
}
function easeOutBack(t: number): number {
  const c1 = 1.70158
  const p = clamp01(t) - 1
  return 1 + (c1 + 1) * p * p * p + c1 * p * p
}
const timeOf = (item: TrackFaceItem): number => Math.max(0, (item.time ?? 0) + (item.frameSec ?? 0) / 2)
const mid = (a: P, b: P): P => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
const dist = (a: P, b: P): number => Math.hypot(a[0] - b[0], a[1] - b[1])

/** 画贴纸要用的那些位置（work 像素）。缩略图用一张画出来的脸填同一个结构 */
export type FaceGeo = {
  /** 脸的「往右」（立着时 = 画面往右）和「往下」（眼睛 → 下巴）单位向量；roll = 往右那个方向的角度 */
  right: P
  down: P
  roll: number
  faceW: number
  faceH: number
  /** 贴纸的尺寸单位（脸宽、脸高折中，侧脸时比单看脸宽稳） */
  unit: number
  /** 侧脸程度：-1 … 1（鼻尖偏向画面右边为正） */
  yaw: number
  center: P
  top: P
  chin: P
  /** 画面左边那只眼（人物自己的右眼）/ 右边那只 */
  eyeA: P
  eyeB: P
  eyeAW: number
  eyeBW: number
  irisA: P
  irisB: P
  eyeOuterA: P
  eyeOuterB: P
  noseTip: P
  noseBase: P
  lipTop: P
  mouthA: P
  mouthB: P
  /** 嘴张开的程度（上下唇内缘距离 / 脸高） */
  open: number
  cheekA: P
  cheekB: P
  templeA: P
  templeB: P
  oval: P[]
}

export function faceGeoOf(sample: FaceMeshSample, map: SrcMap): FaceGeo | null {
  const pts = sample.pts
  if (pts.length < 478 * 2) return null
  const p = (i: number): P => srcToWork(map, pts[i * 2], pts[i * 2 + 1])
  const eyeOuterA = p(33)
  const eyeOuterB = p(263)
  const eyeMid = mid(eyeOuterA, eyeOuterB)
  const chin = p(152)
  const top = p(10)
  let dx = chin[0] - eyeMid[0]
  let dy = chin[1] - eyeMid[1]
  const dl = Math.hypot(dx, dy)
  if (dl < 1e-6) return null
  dx /= dl
  dy /= dl
  const right: P = [dy, -dx]
  const faceW = dist(p(234), p(454))
  const faceH = dist(top, chin)
  if (!(faceW > 4) || !(faceH > 4)) return null
  // 两只眼里画面左边的那只记 A（镜像过的画面里人物右眼跑到右边，按位置排，别按左右眼）
  let a = { outer: eyeOuterA, inner: p(133), iris: p(468) }
  let b = { outer: eyeOuterB, inner: p(362), iris: p(473) }
  const along = (q: P): number => q[0] * right[0] + q[1] * right[1]
  if (along(a.outer) > along(b.outer)) [a, b] = [b, a]
  let mouthA = p(61)
  let mouthB = p(291)
  if (along(mouthA) > along(mouthB)) [mouthA, mouthB] = [mouthB, mouthA]
  let cheekA = p(50)
  let cheekB = p(280)
  if (along(cheekA) > along(cheekB)) [cheekA, cheekB] = [cheekB, cheekA]
  let templeA = p(54)
  let templeB = p(284)
  if (along(templeA) > along(templeB)) [templeA, templeB] = [templeB, templeA]
  const edgeMid = mid(p(234), p(454))
  const noseTip = p(1)
  const yaw = clamp((along(noseTip) - along(edgeMid)) / Math.max(1, faceW / 2), -1, 1)
  return {
    right,
    down: [dx, dy],
    roll: Math.atan2(right[1], right[0]),
    faceW,
    faceH,
    unit: 0.5 * (faceW + faceH * 0.85),
    yaw,
    center: mid(eyeMid, mid(mouthA, mouthB)),
    top,
    chin,
    eyeA: mid(a.outer, a.inner),
    eyeB: mid(b.outer, b.inner),
    eyeAW: dist(a.outer, a.inner),
    eyeBW: dist(b.outer, b.inner),
    irisA: a.iris,
    irisB: b.iris,
    eyeOuterA: a.outer,
    eyeOuterB: b.outer,
    noseTip,
    noseBase: p(2),
    lipTop: p(0),
    mouthA,
    mouthB,
    open: dist(p(13), p(14)) / faceH,
    cheekA,
    cheekB,
    templeA,
    templeB,
    oval: OVAL.map(p)
  }
}

/** 脸坐标（往右 x、往下 y，单位像素）→ work 坐标 */
const at = (g: FaceGeo, o: P, x: number, y: number): P => [o[0] + g.right[0] * x + g.down[0] * y, o[1] + g.right[1] * x + g.down[1] * y]

// ── 人脸贴纸 ─────────────────────────────────────────────────────────

function heartPath(ctx: Ctx, x: number, y: number, s: number): void {
  ctx.beginPath()
  ctx.moveTo(x, y + s * 0.35)
  ctx.bezierCurveTo(x - s * 0.95, y - s * 0.3, x - s * 0.45, y - s * 0.95, x, y - s * 0.42)
  ctx.bezierCurveTo(x + s * 0.45, y - s * 0.95, x + s * 0.95, y - s * 0.3, x, y + s * 0.35)
  ctx.closePath()
}

function shade(hex: string, k: number): string {
  const s = hex.trim().replace('#', '')
  const full = s.length === 3 ? s.split('').map((ch) => ch + ch).join('') : s
  const v = Number.parseInt(full.slice(0, 6), 16)
  if (full.length < 6 || !Number.isFinite(v)) return hex
  const f = (c: number): number => Math.round(clamp(k >= 0 ? c + (255 - c) * k : c * (1 + k), 0, 255))
  return `rgb(${f((v >> 16) & 255)},${f((v >> 8) & 255)},${f(v & 255)})`
}

/**
 * 画一张贴纸（g = 脸，已在 work 坐标）。size / 挪动 / 颜色来自参数；t = 效果条内秒数（动画用）。
 * 缩略图也走这里（用画出来的脸），所以卡片上看到的就是真效果的样子。
 */
export function drawFaceSticker(ctx: Ctx, g: FaceGeo, kind: string, v: MotionValues, t: number, alpha: number): void {
  const color = strParam(v, 'color', STICKER_KINDS.find(([k]) => k === kind)?.[2] ?? '#111111')
  const size = clamp(numParam(v, 'size', 1), 0.2, 4)
  const u = g.unit * size
  const ox = numParam(v, 'offsetX', 0) * g.faceW
  const oy = numParam(v, 'offsetY', 0) * g.faceW
  const tilt = boolParam(v, 'tilt', true)
  const popOn = boolParam(v, 'pop', true)
  const pop = popOn ? easeOutBack(clamp01(t / 0.35)) : 1
  if (pop <= 0.01 || alpha <= 0.01) return
  // 侧脸：往转过去的那边挪一点、压窄一点（贴在脸上的那几种）
  const squash = 1 - 0.28 * Math.abs(g.yaw)
  ctx.save()
  ctx.globalAlpha *= alpha
  const frameAt = (o: P, extraRot = 0): void => {
    const [x, y] = at(g, o, ox, oy)
    ctx.translate(x, y)
    ctx.rotate((tilt ? g.roll : 0) + extraRot)
    ctx.scale(pop, pop)
  }
  if (kind === 'glasses') {
    // 两片镜片各贴在自己的眼睛上（侧脸时远的那片自然变小），外侧宽、靠鼻子那侧窄（左右镜像），鼻梁架、镜腿
    const lensW = (w: number): number => Math.max(w * 1.95, u * 0.25) * size
    const lens = (c: P, w: number, side: -1 | 1): void => {
      const lw = lensW(w)
      const lh = lw * 0.76
      ctx.save()
      frameAt(c)
      // 镜片中心比眼睛中心略高一点（墨镜上沿压着眉毛）
      ctx.translate(0, -lh * 0.1)
      ctx.scale(side, 1)
      const gr = ctx.createLinearGradient(0, -lh / 2, 0, lh / 2)
      gr.addColorStop(0, shade(color, 0.22))
      gr.addColorStop(1, shade(color, -0.35))
      ctx.fillStyle = gr
      ctx.beginPath()
      ctx.moveTo(-lw * 0.5, -lh * 0.36)
      ctx.lineTo(lw * 0.5, -lh * 0.44)
      ctx.quadraticCurveTo(lw * 0.58, lh * 0.12, lw * 0.28, lh * 0.46)
      ctx.quadraticCurveTo(0, lh * 0.62, -lw * 0.3, lh * 0.4)
      ctx.quadraticCurveTo(-lw * 0.54, lh * 0.18, -lw * 0.5, -lh * 0.36)
      ctx.closePath()
      ctx.fill()
      ctx.strokeStyle = shade(color, -0.55)
      ctx.lineWidth = Math.max(1, lw * 0.055)
      ctx.lineJoin = 'round'
      ctx.stroke()
      // 镜腿：从外侧上角往耳朵那边伸一小截
      ctx.lineCap = 'round'
      ctx.beginPath()
      ctx.moveTo(lw * 0.5, -lh * 0.4)
      ctx.lineTo(lw * 0.78, -lh * 0.36)
      ctx.stroke()
      // 反光
      ctx.fillStyle = 'rgba(255,255,255,0.3)'
      ctx.beginPath()
      ctx.ellipse(lw * 0.12, -lh * 0.12, lw * 0.16, lh * 0.07, -0.45, 0, Math.PI * 2)
      ctx.fill()
      ctx.restore()
    }
    lens(g.eyeA, g.eyeAW, -1)
    lens(g.eyeB, g.eyeBW, 1)
    // 鼻梁架：连两片镜片靠鼻子那侧的上沿
    const wa = lensW(g.eyeAW)
    const wb = lensW(g.eyeBW)
    ctx.strokeStyle = shade(color, -0.55)
    ctx.lineCap = 'round'
    ctx.lineWidth = Math.max(1.2, Math.min(wa, wb) * 0.07)
    const [ax, ay] = at(g, g.eyeA, ox + wa * 0.47, oy - wa * 0.76 * 0.36)
    const [bx, by] = at(g, g.eyeB, ox - wb * 0.47, oy - wb * 0.76 * 0.36)
    const [mx, my] = at(g, mid(g.eyeA, g.eyeB), ox, oy - (wa + wb) * 0.5 * 0.76 * 0.5)
    ctx.beginPath()
    ctx.moveTo(ax, ay)
    ctx.quadraticCurveTo(mx, my, bx, by)
    ctx.stroke()
  } else if (kind === 'catears' || kind === 'bunny') {
    const base = at(g, g.top, ox, oy - g.faceH * 0.06)
    ctx.save()
    ctx.translate(base[0], base[1])
    ctx.rotate(tilt ? g.roll : 0)
    ctx.scale(pop * squash, pop)
    for (const side of [-1, 1]) {
      ctx.save()
      if (kind === 'catears') {
        ctx.translate(side * u * 0.3, -u * 0.06)
        ctx.rotate(side * 0.28)
        const w = u * 0.36
        const h = u * 0.42
        ctx.fillStyle = color
        ctx.beginPath()
        ctx.moveTo(-w / 2, 0)
        ctx.quadraticCurveTo(-w * 0.3, -h * 0.7, 0, -h)
        ctx.quadraticCurveTo(w * 0.3, -h * 0.7, w / 2, 0)
        ctx.closePath()
        ctx.fill()
        ctx.fillStyle = '#FF9DB5'
        ctx.beginPath()
        ctx.moveTo(-w * 0.26, -h * 0.06)
        ctx.quadraticCurveTo(-w * 0.14, -h * 0.55, 0, -h * 0.76)
        ctx.quadraticCurveTo(w * 0.14, -h * 0.55, w * 0.26, -h * 0.06)
        ctx.closePath()
        ctx.fill()
      } else {
        // 兔耳：长长的两只，轻轻晃
        const sway = Math.sin(t * 2.2 + side) * 0.06
        ctx.translate(side * u * 0.17, -u * 0.04)
        ctx.rotate(side * 0.16 + sway)
        const w = u * 0.2
        const h = u * 0.78
        ctx.fillStyle = color
        ctx.beginPath()
        ctx.ellipse(0, -h / 2, w / 2, h / 2, 0, 0, Math.PI * 2)
        ctx.fill()
        ctx.strokeStyle = 'rgba(0,0,0,0.12)'
        ctx.lineWidth = Math.max(1, w * 0.06)
        ctx.stroke()
        ctx.fillStyle = '#FFB3C7'
        ctx.beginPath()
        ctx.ellipse(0, -h * 0.52, w * 0.24, h * 0.36, 0, 0, Math.PI * 2)
        ctx.fill()
      }
      ctx.restore()
    }
    ctx.restore()
  } else if (kind === 'mustache') {
    const o = mid(g.noseBase, g.lipTop)
    const w = dist(g.mouthA, g.mouthB) * 1.2 * size
    ctx.save()
    frameAt([o[0] + (g.lipTop[0] - g.noseBase[0]) * 0.05, o[1] + (g.lipTop[1] - g.noseBase[1]) * 0.05])
    ctx.scale(squash, 1)
    ctx.fillStyle = color
    for (const side of [-1, 1]) {
      ctx.save()
      ctx.scale(side, 1)
      ctx.beginPath()
      ctx.moveTo(0, -w * 0.04)
      ctx.bezierCurveTo(w * 0.18, -w * 0.2, w * 0.42, -w * 0.12, w * 0.5, w * 0.02)
      ctx.bezierCurveTo(w * 0.56, w * 0.1, w * 0.62, -w * 0.02, w * 0.58, -w * 0.08)
      ctx.bezierCurveTo(w * 0.66, w * 0.02, w * 0.6, w * 0.16, w * 0.46, w * 0.12)
      ctx.bezierCurveTo(w * 0.32, w * 0.08, w * 0.16, w * 0.12, 0, w * 0.06)
      ctx.closePath()
      ctx.fill()
      ctx.restore()
    }
    ctx.restore()
  } else if (kind === 'crown') {
    ctx.save()
    frameAt(at(g, g.top, 0, -g.faceH * 0.03))
    ctx.scale(squash, 1)
    const w = u * 0.62
    const h = u * 0.34
    const gr = ctx.createLinearGradient(0, -h, 0, 0)
    gr.addColorStop(0, shade(color, 0.35))
    gr.addColorStop(1, shade(color, -0.25))
    ctx.fillStyle = gr
    ctx.beginPath()
    ctx.moveTo(-w / 2, 0)
    ctx.lineTo(-w / 2, -h * 0.55)
    ctx.lineTo(-w * 0.27, -h * 0.3)
    ctx.lineTo(0, -h)
    ctx.lineTo(w * 0.27, -h * 0.3)
    ctx.lineTo(w / 2, -h * 0.55)
    ctx.lineTo(w / 2, 0)
    ctx.closePath()
    ctx.fill()
    ctx.strokeStyle = shade(color, -0.45)
    ctx.lineWidth = Math.max(1, w * 0.02)
    ctx.stroke()
    for (const [x, y, c] of [
      [0, -h * 0.28, '#E8344E'],
      [-w * 0.3, -h * 0.16, '#3A86FF'],
      [w * 0.3, -h * 0.16, '#3A86FF']
    ] as Array<[number, number, string]>) {
      ctx.fillStyle = c
      ctx.beginPath()
      ctx.arc(x, y, w * 0.05, 0, Math.PI * 2)
      ctx.fill()
    }
    for (const x of [-w / 2, 0, w / 2]) {
      ctx.fillStyle = shade(color, 0.5)
      ctx.beginPath()
      ctx.arc(x, x === 0 ? -h : -h * 0.55, w * 0.035, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.restore()
  } else if (kind === 'question') {
    const bob = Math.sin(t * Math.PI * 1.6) * u * 0.05
    const base = at(g, g.top, ox + g.faceW * 0.42, oy - g.faceH * 0.38 + bob)
    ctx.save()
    ctx.translate(base[0], base[1])
    ctx.rotate((tilt ? g.roll : 0) + Math.sin(t * 2.4) * 0.12)
    ctx.scale(pop, pop)
    const px = u * 0.62
    ctx.font = effectFont('heavy', px)
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.lineJoin = 'round'
    ctx.strokeStyle = 'rgba(20,20,24,0.9)'
    ctx.lineWidth = px * 0.12
    ctx.strokeText('?', 0, 0)
    ctx.fillStyle = color
    ctx.fillText('?', 0, 0)
    ctx.restore()
  } else if (kind === 'sweat') {
    // 太阳穴旁边一滴汗，慢慢往下滑、到底淡掉，循环
    const loop = (t % 1.8) / 1.8
    const slide = loop * g.faceH * 0.22
    const fade = loop < 0.8 ? 1 : 1 - (loop - 0.8) / 0.2
    const base = at(g, g.templeB, ox + g.faceW * 0.04, oy + slide)
    ctx.save()
    ctx.globalAlpha *= fade
    ctx.translate(base[0], base[1])
    ctx.rotate(tilt ? g.roll : 0)
    ctx.scale(pop, pop)
    const s2 = u * 0.17
    const gr = ctx.createLinearGradient(0, -s2, 0, s2)
    gr.addColorStop(0, shade(color, 0.5))
    gr.addColorStop(1, color)
    ctx.fillStyle = gr
    ctx.beginPath()
    ctx.moveTo(0, -s2)
    ctx.bezierCurveTo(s2 * 0.15, -s2 * 0.4, s2 * 0.7, s2 * 0.05, s2 * 0.6, s2 * 0.45)
    ctx.arc(0, s2 * 0.45, s2 * 0.6, 0, Math.PI)
    ctx.bezierCurveTo(-s2 * 0.7, s2 * 0.05, -s2 * 0.15, -s2 * 0.4, 0, -s2)
    ctx.closePath()
    ctx.fill()
    ctx.fillStyle = 'rgba(255,255,255,0.75)'
    ctx.beginPath()
    ctx.ellipse(-s2 * 0.2, s2 * 0.35, s2 * 0.1, s2 * 0.2, 0.3, 0, Math.PI * 2)
    ctx.fill()
    ctx.restore()
  } else if (kind === 'hearteyes') {
    const beat = 1 + 0.12 * Math.max(0, Math.sin(t * Math.PI * 2 * 1.4)) ** 2
    for (const [c, w] of [
      [g.irisA, g.eyeAW],
      [g.irisB, g.eyeBW]
    ] as Array<[P, number]>) {
      ctx.save()
      frameAt(c)
      ctx.scale(beat, beat)
      const s2 = Math.max(w * 1.25, u * 0.16) * size
      const gr = ctx.createLinearGradient(0, -s2 * 0.5, 0, s2 * 0.4)
      gr.addColorStop(0, shade(color, 0.3))
      gr.addColorStop(1, shade(color, -0.2))
      ctx.fillStyle = gr
      heartPath(ctx, 0, 0, s2)
      ctx.fill()
      ctx.fillStyle = 'rgba(255,255,255,0.6)'
      ctx.beginPath()
      ctx.ellipse(-s2 * 0.28, -s2 * 0.3, s2 * 0.1, s2 * 0.06, -0.6, 0, Math.PI * 2)
      ctx.fill()
      ctx.restore()
    }
  } else if (kind === 'blush') {
    for (const c of [g.cheekA, g.cheekB]) {
      ctx.save()
      frameAt(c)
      ctx.scale(squash, 1)
      const w = u * 0.24
      const gr = ctx.createRadialGradient(0, 0, 0, 0, 0, w)
      gr.addColorStop(0, shade(color, 0))
      gr.addColorStop(1, 'rgba(255,122,156,0)')
      ctx.globalAlpha *= 0.75
      ctx.fillStyle = gr
      ctx.beginPath()
      ctx.ellipse(0, 0, w, w * 0.55, 0, 0, Math.PI * 2)
      ctx.fill()
      // 动漫式的三道斜线
      ctx.globalAlpha /= 0.75
      ctx.strokeStyle = shade(color, -0.25)
      ctx.lineWidth = Math.max(1, w * 0.07)
      ctx.lineCap = 'round'
      for (let i = -1; i <= 1; i += 1) {
        ctx.beginPath()
        ctx.moveTo(i * w * 0.32 - w * 0.08, -w * 0.18)
        ctx.lineTo(i * w * 0.32 + w * 0.08, w * 0.18)
        ctx.stroke()
      }
      ctx.restore()
    }
  }
  ctx.restore()
}

// ── 说话气泡 ─────────────────────────────────────────────────────────

/** 嘴张开的程度（0–1）在 t 前后几个时刻的平均（slow：说没说话；fast：这一下张没张嘴） */
function mouthOpenAround(item: TrackFaceItem, v: MotionValues, span: number, n: number): number | null {
  const t0 = item.srcTime
  if (typeof t0 !== 'number' || !Number.isFinite(t0)) return null
  let sum = 0
  let count = 0
  for (let i = 0; i < n; i += 1) {
    const t = t0 + (n === 1 ? 0 : (i / (n - 1) - 0.5) * 2 * span)
    const s = faceMeshAtTime(item, v, t)
    if (!s || s === 'pending' || s.weight < 0.3) continue
    const pts = s.pts
    // 归一化坐标横竖比例不同：两个距离都取竖直分量（上下唇、额头到下巴本来就是竖着的），比值和画面比例无关
    const gap = Math.abs(pts[13 * 2 + 1] - pts[14 * 2 + 1])
    const fh = Math.abs(pts[10 * 2 + 1] - pts[152 * 2 + 1])
    if (fh <= 1e-6) continue
    sum += smoothstep(0.02, 0.09, gap / fh)
    count += 1
  }
  return count ? sum / count : null
}

/** 气泡本体（圆角框 / 爆炸框 / 云朵）和尾巴（只有圆角框有）分开给：描边时先描两者再填两者，接缝处不留线 */
function bubbleParts(style: string, w: number, h: number, tail: P): { body: Path2D; tail: Path2D | null } {
  if (style === 'comic' || style === 'think') return { body: bubblePath(style, w, h, tail), tail: null }
  const body = bubblePath(style, w, h, tail)
  const t = new Path2D()
  const ang = Math.atan2(tail[1], tail[0])
  const bx = Math.cos(ang) * w * 0.3
  const by = Math.sin(ang) * h * 0.28
  const nx = -Math.sin(ang)
  const ny = Math.cos(ang)
  const bw = Math.min(w, h) * 0.16
  t.moveTo(bx + nx * bw, by + ny * bw)
  t.lineTo(tail[0], tail[1])
  t.lineTo(bx - nx * bw, by - ny * bw)
  t.closePath()
  return { body, tail: t }
}

function bubblePath(style: string, w: number, h: number, tail: P): Path2D {
  const p = new Path2D()
  void tail
  if (style === 'comic') {
    const n = 18
    for (let i = 0; i < n * 2; i += 1) {
      const a = (i / (n * 2)) * Math.PI * 2
      const k = i % 2 === 0 ? 1.12 : 0.9
      const x = Math.cos(a) * (w / 2) * k
      const y = Math.sin(a) * (h / 2) * k
      if (i === 0) p.moveTo(x, y)
      else p.lineTo(x, y)
    }
    p.closePath()
    return p
  }
  if (style === 'think') {
    const n = 9
    for (let i = 0; i < n; i += 1) {
      const a = (i / n) * Math.PI * 2
      p.moveTo(Math.cos(a) * w * 0.42 + w * 0.12, Math.sin(a) * h * 0.4)
      p.arc(Math.cos(a) * w * 0.38, Math.sin(a) * h * 0.36, Math.min(w, h) * 0.24, 0, Math.PI * 2)
    }
    p.moveTo(w * 0.42, 0)
    p.ellipse(0, 0, w * 0.44, h * 0.42, 0, 0, Math.PI * 2)
    return p
  }
  const r = Math.min(h * 0.45, w * 0.3)
  const x = -w / 2
  const y = -h / 2
  p.moveTo(x + r, y)
  p.arcTo(x + w, y, x + w, y + h, r)
  p.arcTo(x + w, y + h, x, y + h, r)
  p.arcTo(x, y + h, x, y, r)
  p.arcTo(x, y, x + w, y, r)
  p.closePath()
  return p
}

function drawBubble(ctx: Ctx, W: number, H: number, g: FaceGeo, item: TrackFaceItem, v: MotionValues, alpha: number): void {
  const text = strParam(v, 'text', '').trim()
  if (!text) return
  const t = timeOf(item)
  const S = Math.min(W, H)
  const px = Math.max(8, numParam(v, 'size', 0.05) * S)
  const style = strParam(v, 'style', 'round')
  const sideRaw = strParam(v, 'side', 'auto')
  // 自动：脸在画面左半边就放右边（空的那边）
  const side = sideRaw === 'left' ? -1 : sideRaw === 'right' ? 1 : g.center[0] < W / 2 ? 1 : -1
  let vis = 1
  if (boolParam(v, 'talking', false)) {
    const talk = mouthOpenAround(item, v, 0.6, 7)
    vis = talk === null ? 1 : smoothstep(0.12, 0.4, talk)
  }
  const fast = mouthOpenAround(item, v, 0.05, 2) ?? clamp01(g.open / 0.09)
  const pop = easeOutBack(clamp01(t / 0.35))
  const scale = pop * (1 + clamp01(numParam(v, 'bounce', 0.6)) * 0.16 * fast) * (0.85 + 0.15 * vis)
  const a = alpha * vis
  if (scale <= 0.02 || a <= 0.01) return
  ctx.font = effectFont(strParam(v, 'font', 'douyin'), px)
  const lines = text.split('\n')
  const tw = Math.max(...lines.map((line) => ctx.measureText(line).width), px)
  const bw = tw + px * (style === 'comic' ? 1.9 : style === 'think' ? 1.8 : 1.2)
  const bh = lines.length * px * 1.2 + px * (style === 'comic' ? 1.4 : style === 'think' ? 1.3 : 0.75)
  const corner = side > 0 ? g.mouthB : g.mouthA
  const along = g.faceW * 0.45 + bw / 2
  const up = g.faceH * (0.42 - numParam(v, 'offsetY', 0))
  let cx = corner[0] + g.right[0] * side * along - g.down[0] * up
  let cy = corner[1] + g.right[1] * side * along - g.down[1] * up
  cx = clamp(cx, bw / 2 + 4, W - bw / 2 - 4)
  cy = clamp(cy, bh / 2 + 4, H - bh / 2 - 4)
  const tail: P = [corner[0] - cx, corner[1] - cy]
  const tl = Math.hypot(tail[0], tail[1]) || 1
  const reach = Math.min(tl, Math.max(bw, bh) * 0.85)
  const tailLocal: P = [(tail[0] / tl) * reach, (tail[1] / tl) * reach]
  ctx.save()
  ctx.globalAlpha *= a
  ctx.translate(cx, cy)
  ctx.scale(scale, scale)
  const parts = bubbleParts(style, bw, bh, tailLocal)
  // 投影 → 描边（两倍粗，本体 + 尾巴）→ 填色盖住里面那半圈：只剩外轮廓，尾巴和本体之间没有接缝线
  ctx.save()
  ctx.shadowColor = 'rgba(0,0,0,0.3)'
  ctx.shadowBlur = px * 0.5
  ctx.shadowOffsetY = px * 0.12
  ctx.fillStyle = strParam(v, 'fill', '#FFFFFF')
  ctx.fill(parts.body)
  if (parts.tail) ctx.fill(parts.tail)
  ctx.restore()
  ctx.strokeStyle = 'rgba(20,20,24,0.85)'
  ctx.lineWidth = Math.max(2, px * 0.14)
  ctx.lineJoin = 'round'
  ctx.stroke(parts.body)
  if (parts.tail) ctx.stroke(parts.tail)
  ctx.fillStyle = strParam(v, 'fill', '#FFFFFF')
  ctx.fill(parts.body)
  if (parts.tail) ctx.fill(parts.tail)
  if (style === 'think') {
    // 心里想：两个小圈连到嘴边
    for (const [k, r] of [
      [0.55, 0.16],
      [0.8, 0.1]
    ]) {
      ctx.beginPath()
      ctx.arc(tailLocal[0] * k * 1.3, tailLocal[1] * k * 1.3, px * r * 2, 0, Math.PI * 2)
      ctx.fill()
      ctx.stroke()
    }
  }
  ctx.fillStyle = strParam(v, 'ink', '#111111')
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  lines.forEach((line, i) => ctx.fillText(line, 0, (i - (lines.length - 1) / 2) * px * 1.2 + px * 0.04))
  ctx.restore()
}

// ── 多人打码 ─────────────────────────────────────────────────────────

/** 打码按的脸宽：侧脸时两颊的距离变窄，至少按脸高的 0.8 算 */
function privacySize(g: FaceGeo): number {
  return Math.max(g.faceW, g.faceH * 0.8)
}

/** 一张脸的打码区域（work 坐标的封闭路径）和外接框 */
function privacyShape(g: FaceGeo, shape: string, expand: number): { path: Path2D; box: Box } {
  const k = 1 + expand
  let c = g.center
  const pts: P[] = []
  if (shape === 'box' || shape === 'ellipse') {
    // 侧脸时两颊的距离（faceW）变窄、眼嘴中点偏向远的那边：宽度至少按脸高的 0.8 算，中心横着挪到轮廓的中心
    let ocx = 0
    let ocy = 0
    for (const q of g.oval) {
      ocx += q[0]
      ocy += q[1]
    }
    ocx /= Math.max(1, g.oval.length)
    ocy /= Math.max(1, g.oval.length)
    const off = (ocx - c[0]) * g.right[0] + (ocy - c[1]) * g.right[1]
    c = [c[0] + g.right[0] * off, c[1] + g.right[1] * off]
    const hw = (privacySize(g) / 2) * k
    // 往上多留一截（额头、头发），往下到下巴
    const top = g.faceH * (0.62 + 0.25 * expand)
    const bottom = g.faceH * (0.48 + 0.15 * expand)
    if (shape === 'box') {
      for (const [x, y] of [
        [-hw, -top],
        [hw, -top],
        [hw, bottom],
        [-hw, bottom]
      ])
        pts.push(at(g, c, x, y))
    } else {
      const cy = (bottom - top) / 2
      const ry = (top + bottom) / 2
      for (let i = 0; i < 48; i += 1) {
        const a = (i / 48) * Math.PI * 2
        pts.push(at(g, c, Math.cos(a) * hw * 1.04, cy + Math.sin(a) * ry))
      }
    }
  } else {
    // 按脸型：脸轮廓绕中心放大，额头那一段再往上推（轮廓顶只到发际线）
    let ocx = 0
    let ocy = 0
    for (const q of g.oval) {
      ocx += q[0]
      ocy += q[1]
    }
    ocx /= g.oval.length
    ocy /= g.oval.length
    for (const q of g.oval) {
      const dx = q[0] - ocx
      const dy = q[1] - ocy
      const upness = Math.max(0, -(dx * g.down[0] + dy * g.down[1])) / Math.max(1, g.faceH / 2)
      const kk = k + 0.18 * upness * (0.5 + expand)
      pts.push([ocx + dx * kk, ocy + dy * kk])
    }
  }
  const path = new Path2D()
  let x0 = Number.POSITIVE_INFINITY
  let y0 = Number.POSITIVE_INFINITY
  let x1 = Number.NEGATIVE_INFINITY
  let y1 = Number.NEGATIVE_INFINITY
  pts.forEach(([x, y], i) => {
    if (i === 0) path.moveTo(x, y)
    else path.lineTo(x, y)
    x0 = Math.min(x0, x)
    y0 = Math.min(y0, y)
    x1 = Math.max(x1, x)
    y1 = Math.max(y1, y)
  })
  path.closePath()
  return { path, box: { x: x0, y: y0, w: x1 - x0, h: y1 - y0 } }
}

function eyeBarPath(g: FaceGeo, expand: number): Path2D {
  const a = g.eyeOuterA
  const b = g.eyeOuterB
  const span = dist(a, b)
  const ext = span * (0.22 + expand * 0.5)
  const half = span * (0.2 + expand * 0.2)
  const ux = (b[0] - a[0]) / Math.max(1e-6, span)
  const uy = (b[1] - a[1]) / Math.max(1e-6, span)
  const nx = -uy
  const ny = ux
  const c = mid(a, b)
  const hl = span / 2 + ext
  const path = new Path2D()
  path.moveTo(c[0] - ux * hl - nx * half, c[1] - uy * hl - ny * half)
  path.lineTo(c[0] + ux * hl - nx * half, c[1] + uy * hl - ny * half)
  path.lineTo(c[0] + ux * hl + nx * half, c[1] + uy * hl + ny * half)
  path.lineTo(c[0] - ux * hl + nx * half, c[1] - uy * hl + ny * half)
  path.closePath()
  return path
}

const EMOJI_FONT = '"Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji",sans-serif'
/** 图块边长 / 字号：彩色 emoji 的字形比字号略大，四周留一圈 */
const EMOJI_PAD = 1.3
const emojiSprites = new Map<string, HTMLCanvasElement>()

/**
 * 彩色 emoji 先画成一张图块再缩放着贴：人群里二十张脸、每张脸大小每帧都在变，
 * 直接 fillText 每个新字号都要重新栅格化一遍字形（一张五毫秒上下），贴图块不到十分之一毫秒。
 * 图块按 64 / 128 / 256 / 512 四档，取不小于要画的字号的那档。
 */
function emojiSprite(ch: string, px: number): HTMLCanvasElement | null {
  const size = px <= 64 ? 64 : px <= 128 ? 128 : px <= 256 ? 256 : 512
  const key = `${ch}|${size}`
  const hit = emojiSprites.get(key)
  if (hit) return hit
  if (typeof document === 'undefined') return null
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = Math.round(size * EMOJI_PAD)
  const x = canvas.getContext('2d')
  if (!x) return null
  x.font = `${size}px ${EMOJI_FONT}`
  x.textAlign = 'center'
  x.textBaseline = 'middle'
  x.fillText(ch, canvas.width / 2, canvas.height / 2 + size * 0.06)
  if (emojiSprites.size >= 24) emojiSprites.delete(emojiSprites.keys().next().value as string)
  emojiSprites.set(key, canvas)
  return canvas
}

function drawPrivacy(work: HTMLCanvasElement, ctx: Ctx, faces: FaceGeo[], v: MotionValues, weights: number[]): void {
  const W = work.width
  const H = work.height
  const mode = strParam(v, 'mode', 'mosaic')
  const shape = strParam(v, 'shape', 'ellipse')
  const expand = clamp(numParam(v, 'expand', 0.14), -0.3, 1)
  const opacity = clamp01(numParam(v, 'opacity', 1))
  if (opacity <= 0.002 || !faces.length) return
  if (mode === 'eyebar') {
    ctx.save()
    ctx.fillStyle = strParam(v, 'color', '#111111')
    faces.forEach((g, i) => {
      ctx.globalAlpha = opacity * weights[i]
      ctx.fill(eyeBarPath(g, Math.max(0, expand)))
    })
    ctx.restore()
    return
  }
  if (mode === 'emoji') {
    const ch = strParam(v, 'emoji', '😎').trim() || '😎'
    ctx.save()
    ctx.imageSmoothingEnabled = true
    ctx.imageSmoothingQuality = 'high'
    faces.forEach((g, i) => {
      const size = Math.max(g.faceW, g.faceH) * (1.32 + expand)
      const sprite = emojiSprite(ch, size)
      ctx.globalAlpha = opacity * weights[i]
      ctx.save()
      ctx.translate(g.center[0] - g.down[0] * g.faceH * 0.06, g.center[1] - g.down[1] * g.faceH * 0.06)
      ctx.rotate(g.roll)
      if (sprite) {
        const s = size * EMOJI_PAD
        ctx.drawImage(sprite, -s / 2, -s / 2, s, s)
      } else {
        ctx.font = `${Math.round(size)}px ${EMOJI_FONT}`
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.fillText(ch, 0, size * 0.06)
      }
      ctx.restore()
    })
    ctx.restore()
    return
  }
  const shapes = faces.map((g) => privacyShape(g, shape, expand))
  // 羽化、模糊半径、马赛克格子都按每张脸自己的宽：近处的大脸和远处的小脸格数差不多。
  // 不能整块按最小那张脸算 —— 人群里有一张十来像素的小脸，大脸的格子就跟着细到两三个像素，等于没打码
  const feather = clamp01(numParam(v, 'feather', 0.15))
  const blurAmt = clamp01(numParam(v, 'blurAmt', 0.6))
  const cells = Math.round(clamp(numParam(v, 'cells', 9), 3, 40))
  // 远处的小脸本来就只有二三十个像素，按格数切出来的格子只有两三个像素，跟没打一样：
  // 格子、模糊半径都不小于画面短边的一个比例（但一张脸至少还是切成三格）
  const short = Math.min(W, H)
  const per = faces.map((g, i) => {
    const size = privacySize(g)
    const featherPx = feather * size * 0.12
    const blurPx = mode === 'blur' ? Math.max(1, blurAmt * Math.max(size * 0.16, short / 100)) : 0
    const pad = featherPx * 2 + blurPx * 2 + 2
    const b = shapes[i].box
    const cell = Math.max(2, Math.min(size / 3, Math.max(size / cells, short / 120)))
    return { i, featherPx, blurPx, x: b.x - pad, y: b.y - pad, w: b.w + pad * 2, h: b.h + pad * 2, cell }
  })
  // 小脸先画、大脸后画：两张脸的框叠在一起时，叠住的那块用粗的那套（宁可更糊）
  per.sort((a, b) => a.cell - b.cell)
  let x0 = Number.POSITIVE_INFINITY
  let y0 = Number.POSITIVE_INFINITY
  let x1 = Number.NEGATIVE_INFINITY
  let y1 = Number.NEGATIVE_INFINITY
  for (const p of per) {
    x0 = Math.min(x0, p.x)
    y0 = Math.min(y0, p.y)
    x1 = Math.max(x1, p.x + p.w)
    y1 = Math.max(y1, p.y + p.h)
  }
  const bx = Math.max(0, Math.floor(x0))
  const by = Math.max(0, Math.floor(y0))
  const bw = Math.min(W, Math.ceil(x1)) - bx
  const bh = Math.min(H, Math.ceil(y1)) - by
  if (bw < 1 || bh < 1) return
  const layer = trackScratch('face-privacy', bw, bh)
  const mask = trackScratch('face-privacy-mask', bw, bh)
  if (!layer || !mask) return
  /** 这张脸的框（夹在画面里，整像素） */
  const rectOf = (p: (typeof per)[number]): { sx: number; sy: number; sw: number; sh: number } => {
    const sx = Math.max(0, Math.floor(p.x))
    const sy = Math.max(0, Math.floor(p.y))
    return { sx, sy, sw: Math.min(W, Math.ceil(p.x + p.w)) - sx, sh: Math.min(H, Math.ceil(p.y + p.h)) - sy }
  }
  if (mode === 'color') {
    layer.ctx.fillStyle = strParam(v, 'color', '#111111')
    layer.ctx.fillRect(0, 0, bw, bh)
  } else if (mode === 'blur') {
    for (const p of per) {
      const r = rectOf(p)
      if (r.sw < 1 || r.sh < 1) continue
      // 只画进这张脸的框里；源多取一圈，框边上模糊进来的是真画面而不是透明
      const m = Math.ceil(p.blurPx * 2)
      const qx = Math.max(0, r.sx - m)
      const qy = Math.max(0, r.sy - m)
      const qw = Math.min(W, r.sx + r.sw + m) - qx
      const qh = Math.min(H, r.sy + r.sh + m) - qy
      layer.ctx.save()
      layer.ctx.beginPath()
      layer.ctx.rect(r.sx - bx, r.sy - by, r.sw, r.sh)
      layer.ctx.clip()
      layer.ctx.filter = `blur(${p.blurPx.toFixed(2)}px)`
      layer.ctx.drawImage(work, qx, qy, qw, qh, qx - bx, qy - by, qw, qh)
      layer.ctx.restore()
    }
  } else {
    let maxW = 1
    let maxH = 1
    for (const p of per) {
      maxW = Math.max(maxW, Math.ceil(p.w / p.cell) + 1)
      maxH = Math.max(maxH, Math.ceil(p.h / p.cell) + 1)
    }
    const small = trackScratch('face-privacy-small', maxW, maxH)
    if (!small) return
    small.ctx.imageSmoothingEnabled = true
    small.ctx.imageSmoothingQuality = 'medium'
    layer.ctx.imageSmoothingEnabled = false
    for (const p of per) {
      const r = rectOf(p)
      if (r.sw < 1 || r.sh < 1) continue
      const sw = Math.max(1, Math.min(maxW, Math.round(r.sw / p.cell)))
      const sh = Math.max(1, Math.min(maxH, Math.round(r.sh / p.cell)))
      small.ctx.clearRect(0, 0, sw, sh)
      small.ctx.drawImage(work, r.sx, r.sy, r.sw, r.sh, 0, 0, sw, sh)
      layer.ctx.drawImage(small.canvas, 0, 0, sw, sh, r.sx - bx, r.sy - by, r.sw, r.sh)
    }
    layer.ctx.imageSmoothingEnabled = true
  }
  mask.ctx.translate(-bx, -by)
  mask.ctx.fillStyle = '#fff'
  for (const p of per) {
    mask.ctx.filter = p.featherPx > 0.5 ? `blur(${p.featherPx.toFixed(2)}px)` : 'none'
    mask.ctx.globalAlpha = weights[p.i]
    mask.ctx.fill(shapes[p.i].path)
  }
  mask.ctx.setTransform(1, 0, 0, 1, 0, 0)
  mask.ctx.globalAlpha = 1
  mask.ctx.filter = 'none'
  layer.ctx.globalCompositeOperation = 'destination-in'
  layer.ctx.drawImage(mask.canvas, 0, 0)
  layer.ctx.globalCompositeOperation = 'source-over'
  ctx.save()
  ctx.globalAlpha = opacity
  ctx.drawImage(layer.canvas, 0, 0, bw, bh, bx, by, bw, bh)
  ctx.restore()
}

// ── 分发（work 阶段） ────────────────────────────────────────────────

/** 人脸贴纸 / 说话气泡 / 多人打码：按效果顺序逐个画（跟脸构图不在这里，见 framingTransform） */
export function applyTrackFaceWork(work: HTMLCanvasElement, ctx: Ctx, effects: TrackFaceItem[], tools: TrackFaceTools): void {
  for (const item of effects) {
    if (!TRACK_FACE_IDS.has(item.id) || FRAMING_IDS.has(item.id)) continue
    const values = tools.values(item)
    ctx.save()
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.globalCompositeOperation = 'source-over'
    ctx.globalAlpha = 1
    ctx.filter = 'none'
    try {
      if (FACE_MULTI_IDS.has(item.id)) {
        const list = faceMeshesFor(item, values)
        if (list === 'pending' || !list.length) continue
        const geos: FaceGeo[] = []
        const weights: number[] = []
        for (const s of list) {
          const g = faceGeoOf(s, tools.map)
          if (!g) continue
          geos.push(g)
          weights.push(clamp01(s.weight * 1.4))
        }
        drawPrivacy(work, ctx, geos, values, weights)
        continue
      }
      const sample = faceMeshFor(item, values)
      if (!sample || sample === 'pending') continue
      const g = faceGeoOf(sample, tools.map)
      if (!g) continue
      const alpha = clamp01(sample.weight) * clamp01(numParam(values, 'opacity', 1))
      if (item.id === 'fx-tk-bubble') drawBubble(ctx, work.width, work.height, g, item, values, clamp01(sample.weight))
      else drawFaceSticker(ctx, g, strParam(values, 'kind', 'glasses'), values, timeOf(item), alpha)
    } finally {
      ctx.restore()
    }
  }
}

// ── 跟脸构图（foldTransform 里套） ───────────────────────────────────

type XfFrame = { box: Box; width: number; height: number }

/** 一帧五官点的「脸的中心」（两眼中点和嘴中点的中间，约在鼻梁）：源画面归一化 */
function faceCenterOf(s: FaceMeshSample): [number, number] {
  const p = s.pts
  const ex = (p[33 * 2] + p[263 * 2]) / 2
  const ey = (p[33 * 2 + 1] + p[263 * 2 + 1]) / 2
  const mx = (p[61 * 2] + p[291 * 2]) / 2
  const my = (p[61 * 2 + 1] + p[291 * 2 + 1]) / 2
  return [(ex + mx) / 2, (ey + my) / 2]
}

/**
 * 脸在当帧前后一段时间里的加权平均位置（镜头惯性）：不跟每一下点头晃。'pending' = 点文件还在读。
 * 没识别 / 这段没找到脸返回 null。
 */
function smoothedFace(item: TrackFaceItem, v: MotionValues, span: number): [number, number] | 'pending' | null {
  const t0 = item.srcTime
  if (typeof t0 !== 'number' || !Number.isFinite(t0)) {
    const s = faceMeshFor(item, v)
    if (s === 'pending') return 'pending'
    return s ? faceCenterOf(s) : null
  }
  const K = 6
  const sigma = Math.max(0.02, span / 2)
  let sx = 0
  let sy = 0
  let sw = 0
  for (let k = -K; k <= K; k += 1) {
    const dt = (k / K) * span
    const s = faceMeshAtTime(item, v, t0 + dt)
    if (s === 'pending') return 'pending'
    if (!s || s.weight < 0.3) continue
    const w = Math.exp(-(dt * dt) / (2 * sigma * sigma)) * s.weight
    const [u, vv] = faceCenterOf(s)
    sx += u * w
    sy += vv * w
    sw += w
  }
  return sw > 1e-6 ? [sx / sw, sy / sw] : null
}

/** 和 smoothedFace 一样做加权平均，但不跨过原片跳切：逐帧往两边走，脸心一帧挪了画面 4% 以上就到头 */
function smoothedFaceNoCut(item: TrackFaceItem, v: MotionValues, span: number): [number, number] | 'pending' | null {
  const t0 = item.srcTime
  if (typeof t0 !== 'number' || !Number.isFinite(t0)) return smoothedFace(item, v, span)
  const mid = faceMeshAtTime(item, v, t0)
  if (mid === 'pending') return 'pending'
  if (!mid || mid.weight < 0.3) return smoothedFace(item, v, span)
  const step = 1 / 30
  const sigma = Math.max(0.02, span / 2)
  const first = faceCenterOf(mid)
  let sx = first[0]
  let sy = first[1]
  let sw = 1
  for (const dir of [-1, 1]) {
    let last = first
    for (let k = 1; k <= Math.min(45, Math.ceil(span / step)); k += 1) {
      const s = faceMeshAtTime(item, v, t0 + dir * k * step)
      if (s === 'pending') return 'pending'
      if (!s || s.weight < 0.3) continue
      const c = faceCenterOf(s)
      if (Math.hypot(c[0] - last[0], c[1] - last[1]) > 0.04) break
      last = c
      const w = Math.exp(-((k * step) ** 2) / (2 * sigma * sigma)) * s.weight
      sx += c[0] * w
      sy += c[1] * w
      sw += w
    }
  }
  return [sx / sw, sy / sw]
}

/**
 * 跟脸构图的整层变换（x / y = 画布宽高的比例，scale 乘到层缩放上）：
 * 脸挪到目标位置（中间 / 三分线、给定高度），按推近倍数放大；铺满模式下先放大到盖满画布（横屏进竖屏）。
 * 挪动夹在「画面不露边」的范围里（画面比画布小时夹在「不出画」的范围里）。
 */
export function framingTransform(item: TrackFaceItem, values: MotionValues, frame: XfFrame | undefined): { x: number; y: number; scale: number } | null {
  if (!FRAMING_IDS.has(item.id) || !frame || frame.width <= 0 || frame.height <= 0) return null
  const { box, width: W, height: H } = frame
  if (box.w <= 1 || box.h <= 1) return null
  if (item.id === 'fx-eb3-sway') return swayTransform(item, values, frame)
  if (item.id === 'fx-e19-headlock') return headLockTransform(item, values, frame)
  const fill = boolParam(values, 'fill', item.id === 'fx-tk-reframe')
  const zoom = clamp(numParam(values, 'zoom', 1.35), 1, 4)
  const t = timeOf(item)
  const dur = item.duration && item.duration > 0 ? item.duration : 5
  const inSec = Math.max(0, numParam(values, 'inSec', 0.6))
  const outSec = Math.max(0, numParam(values, 'outSec', 0))
  const kin = inSec > 0.01 ? smoothstep(0, inSec, t) : 1
  const kout = outSec > 0.01 ? smoothstep(0, outSec, dur - t) : 1
  const k = Math.min(kin, kout)
  const cover = fill ? Math.max(W / box.w, H / box.h) : 1
  const s = cover * (1 + (zoom - 1) * k)
  const face = smoothedFace(item, values, clamp(numParam(values, 'follow', 0.6), 0.05, 3))
  let fu: number
  let fv: number
  if (face && face !== 'pending') [fu, fv] = face
  else if (item.face && item.face.w > 0) {
    fu = item.face.x + item.face.w / 2
    fv = item.face.y + item.face.h * 0.55
  } else {
    fu = 0.5
    fv = 0.45
  }
  const fx = box.x + fu * box.w
  const fy = box.y + fv * box.h
  const pos = strParam(values, 'pos', 'center')
  const txp = pos === 'thirdL' ? W / 3 : pos === 'thirdR' ? (2 * W) / 3 : W / 2
  const typ = clamp(numParam(values, 'y', 0.42), 0.05, 0.95) * H
  const bcx = box.x + box.w / 2
  const bcy = box.y + box.h / 2
  // 脸 f → 目标 T：T = boxC + t + s·(f − boxC)
  let tx = txp - bcx - s * (fx - bcx)
  let ty = typ - bcy - s * (fy - bcy)
  // 不铺满时，跟着推近一起从「不挪」过渡到「挪到位」（开头一帧不跳）
  if (!fill) {
    tx *= k
    ty *= k
  }
  const range = (lo0: number, hi0: number, c: number, span: number): [number, number] => {
    // 缩放后的绘制框 [c + t + s(lo0 − c), c + t + s(hi0 − c)] 要盖住 [0, span]（或者待在里面）
    const a = -c - s * (lo0 - c)
    const b = span - c - s * (hi0 - c)
    return a < b ? [a, b] : [b, a]
  }
  const [xa, xb] = range(box.x, box.x + box.w, bcx, W)
  const [ya, yb] = range(box.y, box.y + box.h, bcy, H)
  tx = clamp(tx, xa, xb)
  ty = clamp(ty, ya, yb)
  return { x: tx / W, y: ty / H, scale: s }
}

/**
 * 跟头摇晃（fx-eb3-sway，多层版式 第二种剪辑风格）：头部的二维运动正向加到整层的 x / y 上，画面跟着说话人自然地晃。
 *
 * 运动 = 短窗平滑后的脸中心 − 长窗（calm 秒）平滑的脸中心：只留「点头、侧身」这些快动作，人慢慢挪位置不会把画面带走；
 * 乘 gain、夹在 amp 以内。防黑边：整层先放大 1 + 2.2·amp（四周各留出 amp 多一点的余量），再把位移夹在「缩放后的画面盖住画布」的范围里，
 * 所以和推镜（fx-transform）叠在一起也不露底 —— 两边的余量是相加的。
 * 没识别到脸（还没识别完、这段没脸）时按 drift 用几个慢正弦凑一点自然漂移，不至于整段死板。
 */
function swayTransform(item: TrackFaceItem, values: MotionValues, frame: XfFrame): { x: number; y: number; scale: number } | null {
  const { box, width: W, height: H } = frame
  const amp = clamp(numParam(values, 'amp', 0.03), 0.002, 0.12)
  const gain = clamp(numParam(values, 'gain', 1.6), 0, 6) * (strParam(values, 'dir', 'with') === 'against' ? -1 : 1)
  const axis = strParam(values, 'axis', 'xy')
  const t = timeOf(item)
  const dur = item.duration && item.duration > 0 ? item.duration : 5
  const inSec = Math.max(0, numParam(values, 'inSec', 0.3))
  const outSec = Math.max(0, numParam(values, 'outSec', 0.3))
  const k = Math.min(inSec > 0.01 ? smoothstep(0, inSec, t) : 1, outSec > 0.01 ? smoothstep(0, outSec, dur - t) : 1)
  // 画面比画布小（横屏素材放在竖屏里）时先铺满，再留晃动余量
  const cover = Math.max(1, W / box.w, H / box.h)
  const s = cover * (1 + 2.2 * amp)
  const now = smoothedFace(item, values, clamp(numParam(values, 'smooth', 0.1), 0.02, 0.6))
  const base = smoothedFace(item, values, clamp(numParam(values, 'calm', 1.6), 0.3, 5))
  let dx = 0
  let dy = 0
  if (now && now !== 'pending' && base && base !== 'pending') {
    dx = (now[0] - base[0]) * box.w * s * gain
    dy = (now[1] - base[1]) * box.h * s * gain
  } else {
    const drift = clamp01(numParam(values, 'drift', 0.5))
    const tt = typeof item.srcTime === 'number' && Number.isFinite(item.srcTime) ? item.srcTime : t
    dx = (Math.sin(tt * 1.13) * 0.6 + Math.sin(tt * 2.71 + 1.3) * 0.4) * amp * W * 0.5 * drift
    dy = (Math.sin(tt * 0.87 + 0.6) * 0.6 + Math.sin(tt * 2.13 + 2.1) * 0.4) * amp * H * 0.35 * drift
  }
  const lim = amp * Math.min(W, H)
  // 软限幅：大动作平滑地压在 amp 以内，不会撞到上限突然停住
  const soft = (d: number): number => lim * Math.tanh(d / Math.max(1e-6, lim))
  let tx = axis === 'y' ? 0 : soft(dx) * k
  let ty = axis === 'x' ? 0 : soft(dy) * k
  // 和跟脸构图同一套防黑边：缩放后的绘制框要盖住画布
  const bcx = box.x + box.w / 2
  const bcy = box.y + box.h / 2
  const range = (lo0: number, hi0: number, c: number, span: number): [number, number] => {
    const a = -c - s * (lo0 - c)
    const b = span - c - s * (hi0 - c)
    return a < b ? [a, b] : [b, a]
  }
  const [xa, xb] = range(box.x, box.x + box.w, bcx, W)
  const [ya, yb] = range(box.y, box.y + box.h, bcy, H)
  // 铺满（cover）时把框的中心挪回画布中心再晃：横屏放竖屏时 box 不在正中也能盖满
  const ox = W / 2 - bcx
  const oy = H / 2 - bcy
  tx = clamp(tx + ox, xa, xb)
  ty = clamp(ty + oy, ya, yb)
  return { x: tx / W, y: ty / H, scale: s }
}

/**
 * 头部锁定运镜（fx-e19-headlock）：按整条效果里的头定固定点和放大倍数，逐帧反向挪画面把脸钉住，同时缓缓拉远。
 * 和风格13 同一套取景（lockShotPlan / lockDraw），只是换成改整层变换。
 */
function headLockTransform(item: TrackFaceItem, values: MotionValues, frame: XfFrame): { x: number; y: number; scale: number } {
  const { box, width: W, height: H } = frame
  const geo = lockSource(box, W, H)
  const t = timeOf(item)
  const dur = item.duration && item.duration > 0 ? item.duration : 5
  const at = (u: number, v: number): Box => ({ x: u - 0.05, y: v - 0.06, w: 0.1, h: 0.12 })
  const faces: Box[] = []
  const src0 = typeof item.srcTime === 'number' && Number.isFinite(item.srcTime) ? item.srcTime - t : null
  if (src0 !== null) {
    for (let j = 0; j <= 16; j += 1) {
      const s = faceMeshAtTime(item, values, src0 + (dur * j) / 16)
      if (!s || s === 'pending' || s.weight < 0.3) continue
      const [u, v] = faceCenterOf(s)
      faces.push(at(u, v))
    }
  }
  if (!faces.length) faces.push(item.face && item.face.w > 0 ? item.face : at(0.5, 0.45))
  const cam: LockCam = {
    lock: clamp01(numParam(values, 'lock', 1)),
    place: strParam(values, 'place', 'auto') === 'fixed' ? 'fixed' : 'auto',
    x: numParam(values, 'x', 0.5),
    y: numParam(values, 'y', 0.44),
    zoomBase: numParam(values, 'zoom', 1.08),
    zoomMax: numParam(values, 'maxZoom', 1.45),
    nearZoom: 1,
    pull: numParam(values, 'pull', 0.18)
  }
  const plan = lockShotPlan(geo, faces, false, cam)
  const pullSec = numParam(values, 'pullSec', 0)
  const now = smoothedFaceNoCut(item, values, clamp(numParam(values, 'follow', 0.12), 0.02, 1))
  const draw = lockDraw(geo, plan, now && now !== 'pending' ? at(now[0], now[1]) : null, t / (pullSec > 0.05 ? pullSec : dur), cam.lock)
  // 画布点 w → ox + s·(w − src)，写成整层变换 boxC + t + s·(w − boxC)
  const s = geo.cover * draw.s
  const x = draw.ox - s * geo.src.x + (s - 1) * (box.x + box.w / 2)
  const y = draw.oy - s * geo.src.y + (s - 1) * (box.y + box.h / 2)
  return { x: x / W, y: y / H, scale: s }
}

// ── 缩略图（示例图没脸时） ───────────────────────────────────────────

/** 画一张示意的脸，返回它的 FaceGeo（贴纸直接画在它上面） */
function thumbFace(ctx: Ctx, cx: number, cy: number, s: number, skin = '#F4C9AD'): FaceGeo {
  const fw = s * 0.5
  const fh = s * 0.62
  ctx.fillStyle = '#3B2A26'
  ctx.beginPath()
  ctx.ellipse(cx, cy - fh * 0.16, fw * 0.56, fh * 0.54, 0, Math.PI, 0)
  ctx.fill()
  ctx.fillStyle = skin
  ctx.beginPath()
  ctx.ellipse(cx, cy, fw / 2, fh / 2, 0, 0, Math.PI * 2)
  ctx.fill()
  const eyeY = cy - fh * 0.08
  ctx.fillStyle = '#2B1D18'
  for (const side of [-1, 1]) {
    ctx.beginPath()
    ctx.arc(cx + side * fw * 0.2, eyeY, s * 0.022, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.strokeStyle = '#B8323F'
  ctx.lineWidth = Math.max(1, s * 0.015)
  ctx.beginPath()
  ctx.arc(cx, cy + fh * 0.2, fw * 0.12, 0.15 * Math.PI, 0.85 * Math.PI)
  ctx.stroke()
  const p = (x: number, y: number): P => [cx + x * fw, cy + y * fh]
  const oval: P[] = []
  for (let i = 0; i < 36; i += 1) {
    const a = -Math.PI / 2 + (i / 36) * Math.PI * 2
    oval.push(p(Math.cos(a) * 0.5, Math.sin(a) * 0.5))
  }
  return {
    right: [1, 0],
    down: [0, 1],
    roll: 0,
    faceW: fw,
    faceH: fh,
    unit: 0.5 * (fw + fh * 0.85),
    yaw: 0,
    center: p(0, 0.02),
    top: p(0, -0.5),
    chin: p(0, 0.5),
    eyeA: p(-0.2, -0.08),
    eyeB: p(0.2, -0.08),
    eyeAW: fw * 0.16,
    eyeBW: fw * 0.16,
    irisA: p(-0.2, -0.08),
    irisB: p(0.2, -0.08),
    eyeOuterA: p(-0.29, -0.08),
    eyeOuterB: p(0.29, -0.08),
    noseTip: p(0, 0.06),
    noseBase: p(0, 0.1),
    lipTop: p(0, 0.17),
    mouthA: p(-0.12, 0.2),
    mouthB: p(0.12, 0.2),
    open: 0.05,
    cheekA: p(-0.27, 0.1),
    cheekB: p(0.27, 0.1),
    templeA: p(-0.36, -0.28),
    templeB: p(0.36, -0.28),
    oval
  }
}

export function paintTrackFaceThumb(ctx: Ctx, id: string, width: number, height: number): boolean {
  if (!TRACK_FACE_IDS.has(id)) return false
  const asset = TRACK_FACE_ASSETS.find((item) => item.id === id)
  const values: MotionValues = Object.fromEntries((asset?.params ?? []).map((p) => [p.key, p.default]))
  const s = Math.min(width, height)
  ctx.save()
  const bg = ctx.createLinearGradient(0, 0, 0, height)
  bg.addColorStop(0, '#26303f')
  bg.addColorStop(1, '#151a22')
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, width, height)
  if (FACE_MULTI_IDS.has(id)) {
    const faces = [thumbFace(ctx, width * 0.32, height * 0.56, s * 0.9), thumbFace(ctx, width * 0.7, height * 0.5, s * 0.75, '#E8B896')]
    const canvas = ctx.canvas
    // 缩略图的画布本身就是 work：直接在上面打码
    drawPrivacy(canvas as HTMLCanvasElement, ctx, faces, values, [1, 1])
  } else if (FRAMING_IDS.has(id)) {
    const reframe = id === 'fx-tk-reframe'
    // 外框 = 原画面，里面一个推近 / 竖着裁出来的框跟着脸
    ctx.strokeStyle = 'rgba(148,163,184,0.7)'
    ctx.lineWidth = Math.max(1, s * 0.012)
    ctx.strokeRect(width * 0.08, height * 0.12, width * 0.84, height * 0.76)
    thumbFace(ctx, width * 0.58, height * 0.52, s * 0.62)
    ctx.strokeStyle = '#38bdf8'
    ctx.lineWidth = Math.max(1.5, s * 0.02)
    const fw = reframe ? height * 0.76 * (9 / 16) : width * 0.5
    const fh = reframe ? height * 0.76 : height * 0.5
    ctx.strokeRect(width * 0.58 - fw / 2, height * 0.5 - fh / 2, fw, fh)
  } else {
    const g = thumbFace(ctx, width / 2, height * 0.58, s * 0.78)
    if (id === 'fx-tk-bubble') drawBubble(ctx, width, height, g, { id, time: 1, srcTime: undefined }, { ...values, size: 0.11 }, 1)
    else drawFaceSticker(ctx, g, strParam(values, 'kind', 'glasses'), values, 0.9, 1)
  }
  ctx.restore()
  return true
}
