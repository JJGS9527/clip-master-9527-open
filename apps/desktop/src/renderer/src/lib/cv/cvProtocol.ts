/**
 * 主线程 ⇄ OpenCV Worker 的消息格式（只有类型，两边共用）。
 *
 * 坐标一律是源画面归一化（0..1），时间一律是素材时间（秒）。
 */
import type { GrabCutInput } from './trackCore'

/** 一张脸（源画面归一化）。lm = 右眼、左眼、鼻尖、右嘴角、左嘴角（人物自己的左右），各 (x, y) */
export type CvFace = { x: number; y: number; w: number; h: number; score: number; lm: number[] }

export type CvTrackKind = 'plane' | 'face'
export type CvTrackModel = 'perspective' | 'affine' | 'similarity' | 'translation'

export type CvTrackRequest = {
  kind: CvTrackKind
  model: CvTrackModel
  /** 参考帧（区域是在这一帧上画的） */
  refTime: number
  /** 跟踪范围（素材时间，含两端） */
  startTime: number
  endTime: number
  /** 参考帧上的区域四角（左上、右上、右下、左下） */
  region: number[]
  /** 人脸跟踪：参考帧上选中的那张脸（不给就挑区域里最大的一张） */
  face?: { x: number; y: number; w: number; h: number } | null
  /** 人脸跟踪：位姿的跨帧高斯平滑（帧，默认 1.5）。0 = 原样给出，自己按跳切分段平滑时用 */
  faceSmooth?: number
  /** 分析帧长边（越大越准越慢）；默认平面 960、人脸 640 */
  maxSide?: number
  /**
   * 自定义抠像的智能遮罩（encodeMask）：平面跟踪只在主体上挑特征点。
   * 只给外框的话，框里的背景点会把跟踪拖走（人在动、背景不动）。
   */
  maskRaw?: string
}

export type CvTrackResult = {
  kind: CvTrackKind
  model: CvTrackModel
  fps: number
  /** 第一帧的素材帧号 */
  first: number
  count: number
  /** 参考帧的素材帧号 */
  ref: number
  /** count × 8，源画面归一化 */
  quads: Float32Array
  lost: Uint8Array
  /** 解码出来的素材画面尺寸（摆正后） */
  width: number
  height: number
}

/** 点云跟踪（摄像机反求）：跟踪一段素材里静止场景的特征点，解出每一帧的摄像机和三维点 */
export type CvCameraSolveRequest = {
  /** 素材时间范围（秒，含两端） */
  startTime: number
  endTime: number
  /** 分析帧长边（默认 960） */
  maxSide?: number
  /** 每帧最多跟多少个点（默认 1000） */
  maxFeatures?: number
  /** 已知焦距：35mm 等效焦距（毫米）；不给 = 自动估 */
  focal35?: number | null
  /** 镜头在变焦：只转不移的镜头每帧单独解焦距（结果里带 focalsPx） */
  zoom?: boolean
  /** 只试只转不移（核对 COLMAP 的变焦结果用）：对不上就报失败，不做完整跟踪 */
  rotationOnly?: boolean
  /** 识别人脸，人身上（脸往下到画面底的一条）不挑跟踪点：走动的人不是静止场景，跟着人的点会把摄像机带偏 */
  excludePeople?: boolean
  /**
   * 这段素材上智能抠像（SAM）的 .kbroto 文件原样字节：抠出来的主体上不挑跟踪点。
   * 主线程只挑「这条素材、参数没改过、时间对得上」的，Worker 按帧时间取最近一帧遮罩。
   */
  roto?: ArrayBuffer[]
  /** 反过来：只在抠像主体上挑点（跟踪这个物体），主体以外全遮；主体不在画面里的帧整张遮住 */
  rotoOnly?: boolean
}

/** 字段含义见 preview-engine 的 CameraSolveRaw（两边结构一样，主线程直接拿去烤） */
export type CvCameraSolveResult = {
  mode: 'full' | 'rotation' | 'static'
  fps: number
  first: number
  /** 隔几个素材帧分析一帧（高帧率素材 > 1） */
  step: number
  count: number
  width: number
  height: number
  videoWidth: number
  videoHeight: number
  focalPx: number
  /** 变焦解出来了：每个分析帧的焦距（count 个，没真解出来的是 NaN） */
  focalsPx?: Float32Array
  cams: Float32Array
  solved: Uint8Array
  points: Float32Array
  colors: Uint8Array
  rmsPx: number
  message: string
  /** 一共跟出几条特征轨迹（诊断用） */
  tracks: number
  /** 各阶段用时（毫秒，诊断用） */
  ms: { track: number; solve: number }
  /** 遮住了多少分析帧：人物（按人脸）、抠像主体；rotoFiles = 读进来能用的遮罩文件数 */
  masked?: { people: number; roto: number; rotoFiles: number }
}

export type CvGrabCutResult = {
  /** encodeMask 的结果；null = 没分出东西（框里只有背景 / 笔迹全在一侧） */
  mask: string | null
  /** 前景占框（或遮罩区域）的比例，界面上用来提示「什么也没选中」 */
  coverage: number
}

export type CvJob =
  | { type: 'faces'; id: number; url: string; time: number }
  | { type: 'grabcut'; id: number; url: string; time: number; input: GrabCutInput; key?: string }
  | { type: 'track'; id: number; url: string; req: CvTrackRequest }
  | { type: 'camsolve'; id: number; url: string; req: CvCameraSolveRequest }

export type CvInbound = CvJob | { type: 'model'; bytes: Uint8Array } | { type: 'cancel'; id: number }

export type CvOutbound =
  /** stage：点云跟踪分阶段报（跟踪特征点 / 解关键帧…），这时 done / total 是千分比 */
  | { type: 'progress'; id: number; done: number; total: number; lost: number; stage?: string }
  | { type: 'done'; id: number; result: CvFace[] | CvGrabCutResult | CvTrackResult | CvCameraSolveResult }
  | { type: 'fail'; id: number; message: string; cancelled?: boolean }
