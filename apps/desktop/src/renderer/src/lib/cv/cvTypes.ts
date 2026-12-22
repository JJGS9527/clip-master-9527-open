/**
 * opencv.js 里实际用到的那一小部分接口。
 *
 * 不直接用 @techstark/opencv-js 自带的类型：那份声明有几百个文件、还往全局塞一个 `cv`，
 * 而这里只用十几个函数。自己描述一遍，Worker 和 Node 自检（tmp-audit/track-check.cjs，
 * 直接加载 node_modules 里同一份 opencv.js）就共用同一套跟踪代码。
 *
 * 所有 Mat 都在 WASM 堆上，**必须手动 delete()**，否则内存只涨不降。
 */
export type CvMat = {
  rows: number
  cols: number
  data: Uint8Array
  data32F: Float32Array
  data64F: Float64Array
  delete(): void
  type(): number
  empty(): boolean
  clone(): CvMat
  roi(rect: unknown): CvMat
}

export type CvFaceDetector = {
  detect(image: CvMat, faces: CvMat): number
  setInputSize(size: unknown): void
  delete(): void
}

export type CvLike = {
  Mat: {
    new(): CvMat
    new(rows: number, cols: number, type: number): CvMat
    new(rows: number, cols: number, type: number, scalar: unknown): CvMat
    zeros(rows: number, cols: number, type: number): CvMat
  }
  Size: new (width: number, height: number) => unknown
  Point: new (x: number, y: number) => unknown
  Rect: new (x: number, y: number, width: number, height: number) => unknown
  Scalar: new (...values: number[]) => unknown
  TermCriteria: new (type: number, maxCount: number, epsilon: number) => unknown
  FaceDetectorYN: new (
    model: string,
    config: string,
    inputSize: unknown,
    scoreThreshold: number,
    nmsThreshold: number,
    topK: number,
    backendId: number,
    targetId: number
  ) => CvFaceDetector
  matFromArray(rows: number, cols: number, type: number, array: ArrayLike<number>): CvMat
  cvtColor(src: CvMat, dst: CvMat, code: number, dstCn?: number): void
  resize(src: CvMat, dst: CvMat, size: unknown, fx?: number, fy?: number, interpolation?: number): void
  goodFeaturesToTrack(
    image: CvMat,
    corners: CvMat,
    maxCorners: number,
    qualityLevel: number,
    minDistance: number,
    mask: CvMat,
    blockSize: number,
    useHarrisDetector: boolean,
    k: number
  ): void
  calcOpticalFlowPyrLK(
    prevImg: CvMat,
    nextImg: CvMat,
    prevPts: CvMat,
    nextPts: CvMat,
    status: CvMat,
    err: CvMat,
    winSize: unknown,
    maxLevel: number,
    criteria: unknown
  ): void
  findHomography(
    srcPoints: CvMat,
    dstPoints: CvMat,
    method: number,
    ransacReprojThreshold: number,
    mask: CvMat,
    maxIters: number,
    confidence: number
  ): CvMat
  estimateAffine2D(
    from: CvMat,
    to: CvMat,
    inliers: CvMat,
    method: number,
    ransacReprojThreshold: number,
    maxIters: number,
    confidence: number,
    refineIters: number
  ): CvMat
  /** 点云跟踪：已知三维点 ↔ 这一帧的像素，求摄像机位姿（rvec / tvec 都是 3×1 CV_64F） */
  solvePnPRansac(
    objectPoints: CvMat,
    imagePoints: CvMat,
    cameraMatrix: CvMat,
    distCoeffs: CvMat,
    rvec: CvMat,
    tvec: CvMat,
    useExtrinsicGuess: boolean,
    iterationsCount: number,
    reprojectionError: number,
    confidence: number,
    inliers: CvMat,
    flags: number
  ): boolean
  warpPerspective(src: CvMat, dst: CvMat, M: CvMat, dsize: unknown, flags: number, borderMode: number, borderValue: unknown): void
  grabCut(img: CvMat, mask: CvMat, rect: unknown, bgdModel: CvMat, fgdModel: CvMat, iterCount: number, mode: number): void
  FS_createDataFile(parent: string, name: string, data: Uint8Array, canRead: boolean, canWrite: boolean, canOwn: boolean): void
  FS_unlink?(path: string): void
  CV_8UC1: number
  CV_8UC3: number
  CV_8UC4: number
  CV_32FC2: number
  CV_32F: number
  CV_64F: number
  CV_64FC2: number
  CV_64FC3: number
  /** 老版本没导出这个常量时按 0 用 */
  SOLVEPNP_ITERATIVE?: number
  COLOR_RGBA2GRAY: number
  COLOR_RGBA2RGB: number
  COLOR_RGBA2BGR: number
  INTER_AREA: number
  INTER_LINEAR: number
  WARP_INVERSE_MAP: number
  BORDER_CONSTANT: number
  RANSAC: number
  GC_INIT_WITH_RECT: number
  GC_INIT_WITH_MASK: number
  GC_BGD: number
  GC_FGD: number
  GC_PR_BGD: number
  GC_PR_FGD: number
  TermCriteria_COUNT: number
  TermCriteria_EPS: number
}
