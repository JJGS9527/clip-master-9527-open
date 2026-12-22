/**
 * 摄像机跟踪（COLMAP）在渲染进程和主进程之间传的东西。
 *
 * 流程和 polyfjord 的 AutoTracker 一样：ffmpeg 逐帧抽图 → COLMAP 特征（SIFT）→ 顺序匹配 → 全局重建（GLOMAP，
 * COLMAP 4 里叫 global_mapper）→ 读出每帧摄像机和点云。我们多做一步「针孔精修」：3D合成的渲染是针孔摄像机、
 * 不带镜头畸变，所以重建完把畸变清零、固定住，再整体平差一次，让点按针孔投回画面时误差最小。
 *
 * COLMAP 是引擎包（shared/enginePacks.ts 的 colmap-cpu），第一次用时下载；主进程只认那个目录里的 colmap.exe。
 * 有 N 卡时用 N 卡加速版（colmap-cuda）：特征换成 ALIKED、匹配换成 ALIKED 暴力匹配，都在显卡上跑（ONNX Runtime CUDA），
 * 重建还在 CPU 上（官方包没编进 GPU 平差）。
 * 2026-10 路面推进镜头 378 帧实测（RTX 4070 SUPER + 16 线程 CPU，含针孔精修；参考 = SIFT 8192 点那次重建；CPU 版 / 加速版）：
 *   快档：  259 秒 / 103 秒；和参考的转角差中位 0.34° / 1.11°、位置差 0.32% / 0.96%；点投回画面的误差中位 0.47 / 0.70 px
 *   标准档：约 765 秒 / 约 240 秒（软件里整段跑一遍 277 秒）；转角差 0.52° / 0.13°、位置差 0.37% / 0.10%；投回误差 0.42 / 0.80 px
 *   精细档：（CPU 版没测）/ 386 秒；转角差 — / 0.84°、位置差 — / 0.63%；投回误差 — / 0.66 px
 * （投回误差换算到长边 1280。）ALIKED 的点定位比 SIFT 粗一点，投回误差大 1.5～2 倍，中位仍在 1 px 以内；和参考的差距各档有好有坏，
 * 主要差在焦距上（推进镜头焦距本来就定不住，见 COLMAP_QUALITY）。见 tmp-audit/_out/gpu-compare.txt、gpu-min.txt。
 */

/** 引擎包 id（shared/enginePacks.ts） */
export const COLMAP_PACK_ID = 'colmap-cpu'
/** N 卡加速版（ALIKED 特征 + 暴力匹配在显卡上跑；要 cuDNN 9 和 CUDA 12 运行库，见 enginePacks.ts） */
export const COLMAP_GPU_PACK_ID = 'colmap-cuda'

/** 这台电脑上 COLMAP 能怎么跑（主进程按库目录和 N 卡算，渲染进程只管显示和下载哪个包） */
export type ColmapEngineStatus = {
  /** 有 N 卡（nvidia-smi 认得） */
  nvidia: { ok: boolean; name: string }
  /** CPU 版装好了 */
  cpu: boolean
  /** N 卡加速版本身装好了（依赖可能还缺） */
  gpuPack: boolean
  /** 这一次跟踪会用显卡：加速版 + cuDNN 9 + CUDA 12 运行库都在、有 N 卡 */
  gpuReady: boolean
  /** 能跟踪（CPU 版或加速版至少有一个） */
  ready: boolean
  /** 还要下载多少字节才能用上加速版 / CPU 版（已装的不算） */
  gpuDownloadBytes: number
  cpuDownloadBytes: number
  /** 正在下载的包 id */
  downloading: string[]
}

export type ColmapQuality = 'fast' | 'standard' | 'fine'

/**
 * 质量档：抽帧长边、每帧最多多少个特征点、每帧和后面多少帧做匹配、重建要不要省掉后面几轮。
 *
 * 2026-10 在路面推进镜头（竖屏 4K、378 帧、16 线程 CPU）上实测（针孔精修后投回画面的误差，换算到长边 1280）：
 *   长边 1280、8192 点（AutoTracker 的设置）  中位 0.40 px、p99 2.95，约 13 分钟（匹配 6 分多、重建 5 分多）
 *   长边 1280、2048 点                       中位 0.42 px、p99 3.01，约 8 分钟 —— 点数砍到四分之一几乎不掉精度，匹配快 3 倍
 *   长边 960、2048 点                        中位 0.49 px、p99 3.63，约 7 分钟
 *   上一行再省掉重建的补点和两轮平差（lean）    中位 0.40 px、但 p99 3.74、个别帧位移跳一下，重建从 5 分钟降到 2 分钟
 * 焦距在纯推进镜头里本来就估不准（几次跑出来 36～68mm 不等，误差几乎一样），各档都一样，知道焦距就填上。
 */
export const COLMAP_QUALITY: Record<ColmapQuality, { label: string; maxSide: number; maxFeatures: number; overlap: number; lean: boolean }> = {
  fast: { label: '快', maxSide: 960, maxFeatures: 2048, overlap: 8, lean: true },
  standard: { label: '标准', maxSide: 1280, maxFeatures: 2048, overlap: 10, lean: false },
  fine: { label: '精细', maxSide: 1600, maxFeatures: 4096, overlap: 15, lean: false }
}

export type ColmapTrackRequest = {
  /** 取消、进度用 */
  jobId: string
  /** 素材文件（原始文件：导出读的是它，帧号要和它对上） */
  path: string
  /** 预览取帧用的帧率（@kb/frame-source 从真实时间戳推出来的）：帧号 = round(素材时间 × fps) */
  fps: number
  /** 要跟的第一帧、最后一帧（素材帧号，含两头） */
  first: number
  last: number
  quality?: ColmapQuality
  /** 已知焦距（35mm 等效，毫米）：给了就固定不估 */
  focal35?: number | null
  /**
   * 遮罩（遮住的地方不取特征点，见 shared/trackMasks.ts）：
   * people = 按人脸把人身上那一条遮住；roto = 工程里给这段素材做过的智能抠像遮罩文件（.kbroto 的绝对路径）；
   * rotoOnly = 反过来只在抠像主体上取点（跟踪这个物体），主体以外全遮住
   */
  masks?: { people?: boolean; roto?: string[]; rotoOnly?: boolean }
  /** 精确模式：CPU 上的 DSP-SIFT + 仿射形状 + 引导匹配（慢几倍；有 N 卡加速版也按 CPU 跑） */
  accurate?: boolean
  /** 镜头在变焦：每帧一个相机（各自的焦距），结果里带每帧焦距；和 focal35 互斥（给了 zoom 就不用 focal35） */
  zoom?: boolean
}

/** 这次跟踪的遮罩用了多少（结果里给界面看） */
export type ColmapMaskStats = {
  /** 写了遮罩的帧数、其中有人物 / 有抠像主体的帧数 */
  frames: number
  people: number
  roto: number
  /** 遮住的面积占画面的平均比例（只算写了遮罩的帧） */
  coverage: number
  /** 没用上的原因（抠像文件读不了、模型找不到…） */
  notes: string[]
}

export type ColmapTrackStage = 'extract' | 'features' | 'match' | 'map' | 'refine' | 'read'

export type ColmapTrackProgress = {
  jobId: string
  stage: ColmapTrackStage
  /** 0..1，整个任务 */
  progress: number
  message: string
}

/**
 * 解出来的东西：字段和 preview-engine 的 CameraSolveRaw 一样（OpenCV 约定：x 右、y 下、z 朝前；
 * cams 每帧 7 个数 = R（世界 → 摄像机）的四元数 x y z w + 摄像机中心，解不出的帧是 NaN），
 * 渲染进程直接交给 bakeCameraSolve。
 */
export type ColmapSolve = {
  mode: 'full'
  fps: number
  first: number
  step: number
  count: number
  /** 抽帧尺寸（焦距按它算） */
  width: number
  height: number
  /** 素材画面尺寸（摆正后） */
  videoWidth: number
  videoHeight: number
  focalPx: number
  /** 变焦：每个分析帧的焦距（抽帧像素，解不出的帧是 NaN）；不变焦时没有 */
  focalsPx?: Float32Array
  cams: Float32Array
  /** 1 = 这一帧 COLMAP 真解出来了；0 = 前后插出来的 */
  solved: Uint8Array
  points: Float32Array
  colors: Uint8Array
  /** 平均重投影误差（抽帧像素，针孔精修之后的） */
  rmsPx: number
  message: string
}

export type ColmapTrackStats = {
  /** 抽了多少帧、COLMAP 解出多少帧 */
  frames: number
  registered: number
  points: number
  /** 用的哪个重建器 */
  mapper: 'global' | 'incremental'
  /** 特征和匹配在哪跑：gpu = ALIKED + 暴力匹配（显卡），cpu = SIFT */
  engine: 'gpu' | 'cpu'
  /** 想用显卡但没跑起来、改回 CPU 的原因 */
  gpuFallback?: string
  /** 精修前（带畸变）的焦距和畸变系数 */
  focalBefore: number
  k1: number
  /** 遮罩（没要遮罩时没有） */
  masks?: ColmapMaskStats
  /** 用了精确模式 */
  accurate?: boolean
  /** 变焦：解出的焦距范围（抽帧像素） */
  zoom?: { min: number; max: number }
  /** 各阶段毫秒 */
  ms: Record<string, number>
}

export type ColmapTrackResult =
  | { ok: true; solve: ColmapSolve; stats: ColmapTrackStats }
  | { ok: false; message: string; cancelled?: boolean; missingEngine?: boolean }
