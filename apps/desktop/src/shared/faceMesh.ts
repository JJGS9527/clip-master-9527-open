/**
 * 五官识别（478 点人脸关键点，美颜 / 人脸变形用）在渲染进程和主进程之间的请求 / 结果。只有类型和常量。
 *
 * 模型随安装包带（resources/mg/models/facemesh，4.9 MB，Apache-2.0）：MediaPipe Face Mesh V2 的关键点网络
 * 转成 ONNX 的版本，找脸用同目录旁边的 YuNet。推理在主进程的 worker 线程里（onnxruntime-node，CPU），
 * 结果写进工程缓存的「抠像」目录（.kbface），效果参数 mesh 里只记引用。
 */

/** 识别一段素材（视频的一段素材时间，或者一张图片） */
export type FaceMeshTrackRequest = {
  /** 渲染进程给的任务号（取消用） */
  jobId: string
  path: string
  assetId: string
  /** 素材时间范围（秒，含两端）；图片素材忽略 */
  startSec: number
  endSec: number
  /** 素材帧率（不给就探） */
  fps?: number
  /** 图片素材：只解一帧 */
  image?: boolean
  /** 不用缓存，重新算 */
  force?: boolean
  /** 多人模式：画面里所有的脸各跟一条，一张脸一个 .kbface（多人打码用） */
  multi?: boolean
}

/** 多人模式里的一张脸 */
export type FaceMeshTrackFace = { path: string; count: number; lost: number; t0: number; t1: number }

export type FaceMeshTrackProgress = {
  jobId: string
  done: number
  total: number
  /** 没找到脸的帧数 */
  lost: number
  phase: 'load' | 'track' | 'write'
  message: string
}

export type FaceMeshTrackResult =
  | {
    ok: true
    /** .kbface 的绝对路径（工程缓存里） */
    path: string
    count: number
    lost: number
    /** 实际覆盖的素材时间 */
    t0: number
    t1: number
    fps: number
    ms: number
    /** 命中缓存（同一段素材算过） */
    cached: boolean
    /** 多人模式：每张脸一个文件（path / count 等是第一张脸的） */
    faces?: FaceMeshTrackFace[]
  }
  | { ok: false; message: string; cancelled?: boolean }

/** 一张图片里最大那张脸的 478 个点（源画面归一化 x0, y0, x1, y1…），找不到脸返回 null（效果面板的示例图用） */
export type FaceMeshImageResult = { ok: true; pts: number[] | null; ms: number } | { ok: false; message: string }

/** 模型文件（resources/mg/models/facemesh/ 下） */
export const FACE_MESH_MODEL_FILE = 'face_landmarks_478.onnx'
