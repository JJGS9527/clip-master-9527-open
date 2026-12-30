import { FACE_INPUT, faceDecode, followFace, type EyeTrackProgress, type EyeTrackRequest, type FaceBox } from '../shared/faceDetect'
import { openFrames } from './sam/samFrames'

/** 顺序解码，按工程帧率逐帧定位。沿用预览端 544 像素的长边和同一组 YuNet 权重。 */
export async function readEyeTrack(
  req: EyeTrackRequest, ffmpeg: string, model: Uint8Array, width: number, height: number,
  onProgress: (p: EyeTrackProgress) => void, check: () => void
): Promise<Float32Array> {
  const { jobId, fps, startFrame, count } = req
  const scale = Math.min(1, 544 / Math.max(width, height))
  const w = Math.max(16, Math.round(width * scale)), h = Math.max(16, Math.round(height * scale))
  const result = new Float32Array(6 * count)
  // 复用一个输入，右边和下边补零，和 OpenCV 的可变输入 YuNet 相同。
  const n = FACE_INPUT, plane = n * n
  const pixels = new Float32Array(3 * plane)
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const ort = require('onnxruntime-node') as typeof import('onnxruntime-node')
  const session = await ort.InferenceSession.create(model, { executionProviders: ['cpu'], intraOpNumThreads: 3 })
  let source: ReturnType<typeof openFrames> | undefined
  let lost = 0, lastProgress = 0, last: FaceBox | undefined
  try {
    check()
    source = openFrames({ ffmpeg, file: req.path, fromSec: startFrame / fps, maxFrames: count, size: n, width: w, height: h, fps, outputFps: fps })
    const tensor = new ort.Tensor('float32', pixels, [1, 3, n, n])
    const inputs = { [session.inputNames[0] ?? 'input']: tensor }
    for (let i = 0; i < count; i++) {
      check()
      const frame = await source.next()
      if (!frame) throw new Error('眼线检测只解出 ' + i + ' / ' + count + ' 帧')
      const rgb = frame.rgb
      for (let y = 0, j = 0; y < h; y++) {
        for (let k = y * n, end = k + w; k < end; k++, j += 3) {
          pixels[k] = rgb[j + 2]
          pixels[plane + k] = rgb[j + 1]
          pixels[2 * plane + k] = rgb[j]
        }
      }
      const output = await session.run(inputs)
      const faces = faceDecode(output as Record<string, { data: Float32Array }>, w, h, 1, n, 0.63, 30, true)
        .map(f => ({ ...f, x: f.x * w, y: f.y * h, w: f.w * w, h: f.h * h }))
        .filter(f => f.w > 2 && f.h > 2)
      const face: FaceBox | undefined = (last && followFace(faces, last)) ?? faces.sort((a, b) => b.w * b.h - a.w * a.h)[0]
      // 没有人脸的帧留空，保留剪点和遮挡。交给版式的取景逻辑处理。
      if (face?.eyes) result.set([face.x / w, face.y / h, face.w / w, face.h / h, ...face.eyes], 6 * i)
      else lost++
      last = face
      const now = Date.now()
      if (i + 1 === count || now - lastProgress >= 400) {
        lastProgress = now
        onProgress({ jobId, done: i + 1, total: count, lost })
      }
    }
    return result
  } finally {
    source?.close()
    await session.release().catch(() => undefined)
  }
}
