/** 按区间在本机顺序解码人脸。并行时间线共用一个 CPU 槽，缓存仅存坐标。 */
import { stat } from 'node:fs/promises'
import { isAbsolute } from 'node:path'
import type { EyeTrackProgress, EyeTrackRequest } from '../shared/faceDetect'
import { faceModelBytes } from './faceDetect'
import { resolveBinaries } from './ffmpeg'
import { probeAsset } from './media'
import { readEyeTrack } from './videoEyesCore'

let tail: Promise<void> = Promise.resolve()
const recent = new Map<string, Float32Array>()
const MAX_BYTES = 8 * 1024 * 1024

export function trackVideoEyes(
  request: EyeTrackRequest, progress: (value: EyeTrackProgress) => void, check: () => void
): Promise<Float32Array> {
  const { path, startFrame, count, fps, jobId } = request
  if (!jobId || !isAbsolute(path) || !Number.isSafeInteger(startFrame) || startFrame < 0 ||
    !Number.isSafeInteger(count) || count < 1 || count > 216000 || !Number.isFinite(fps) || fps < 1 || fps > 240) {
    return Promise.reject(new Error('检测区间无效，请核对视频与工程帧率'))
  }
  const run = async (): Promise<Float32Array> => {
    check()
    const file = await stat(path)
    if (!file.isFile()) throw new Error('眼线检测需要视频文件')
    const key = JSON.stringify([path, file.size, file.mtimeMs, startFrame, count, fps])
    const hit = recent.get(key)
    if (hit) {
      recent.delete(key)
      recent.set(key, hit)
      let lost = 0
      for (let i = 2; i < hit.length; i += 6) if (!hit[i]) lost++
      progress({ jobId, done: count, total: count, lost })
      return hit
    }
    const model = faceModelBytes()
    const { ffmpeg } = await resolveBinaries()
    if (!model || !ffmpeg) throw new Error('找不到本机检测模型或视频解码器')
    const media = await probeAsset(path, fps)
    if (media.kind !== 'video' || !media.width || !media.height) throw new Error('读不到视频尺寸')
    const result = await readEyeTrack(request, ffmpeg, model, media.width, media.height, progress, check)
    check()
    let used = result.byteLength
    for (const item of recent.values()) used += item.byteLength
    while (recent.size && (recent.size >= 16 || used > MAX_BYTES)) {
      const first = recent.keys().next().value!
      used -= recent.get(first)!.byteLength
      recent.delete(first)
    }
    if (result.byteLength <= MAX_BYTES) recent.set(key, result)
    return result
  }
  const next = tail.then(run)
  tail = next.then(() => undefined, () => undefined)
  return next
}
