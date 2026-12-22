/** 捕获保持原始采样，只有写入时才根据用户选择限制像素。 */
export type TutorialQuality = 'source' | '1080' | '720'

export function tutorialSize(w: number, h: number, quality: TutorialQuality = 'source'): { w: number; h: number } {
  if (![w,h].every(n => Number.isFinite(n) && n >= 2)) throw Error('录屏没有有效的画面尺寸')
  const [long,short] = quality === '720' ? [1280,720] : quality === '1080' ? [1920,1080] : [3840,2160]
  const scale = Math.min(1, long / Math.max(w,h), short / Math.min(w,h))
  const even = (v: number) => Math.max(2, Math.floor(v * scale / 2 + 1e-7) * 2)
  return {w: even(w), h: even(h)}
}

export function tutorialBitrate(w: number, h: number, fps: number): number {
  return Math.round(Math.min(96_000_000, Math.max(4_000_000, w * h * fps * .23)))
}

export function preferDetail(stream: MediaStream): void {
  for (const track of stream.getVideoTracks()) {
    if ('contentHint' in track) track.contentHint = 'detail'
  }
}

// 等比完整放入画布时，镜头在这个倍率以内不需要扩大源像素。
export function nativeZoom(w: number, h: number, width: number, height: number): number {
  if (![w,h,width,height].every(n => Number.isFinite(n) && n > 0)) return 1
  return Math.max(1, w / width, h / height)
}

export type RecordingOptions = { quality?: TutorialQuality; fps?: number }
export type CaptureInfo = {
  width: number; height: number; cropWidth: number; cropHeight: number
  quality: TutorialQuality; targetFps: number; targetBitrate: number
}

/** CSS 面板四边分别对齐捕获像素，避免半像素偏移和超出窗口。 */
export function panelPixels(
  box: { left: number; top: number; width: number; height: number },
  viewport: { width: number; height: number }, videoW: number, videoH: number, cropH: number
) {
  if (!(viewport.width > 0 && viewport.height > 0 && videoW > 0 && videoH > 0 && cropH > 0)) return null
  const h = Math.min(videoH, Math.round(cropH))
  const x = (v: number) => Math.round(Math.min(1, Math.max(0, v / viewport.width)) * videoW)
  const y = (v: number) => videoH - h + Math.round(Math.min(1, Math.max(0, v / viewport.height)) * h)
  const left = x(box.left), top = y(box.top)
  const w = x(box.left + box.width) - left, span = y(box.top + box.height) - top
  if (w < 4 || span < 4) return null
  // YUV 4:2:0 需要偶数宽高，去除边缘一像素比缩整张图更清楚。
  return { x: left, y: top, w: w - w % 2, h: span - span % 2 }
}

export function captureInfo(w: number, h: number, opts: RecordingOptions = {}): CaptureInfo {
  const quality = opts.quality ?? 'source'
  const size = tutorialSize(w, h, quality)
  const targetFps = opts.fps === 60 ? 60 : 30
  return { width: size.w, height: size.h, cropWidth: w, cropHeight: h,
    quality, targetFps, targetBitrate: tutorialBitrate(size.w, size.h, targetFps) }
}

// 录屏里的预览窗口也会被放大。录制期间临时读取原始素材，不改用户的代理偏好。
const previewListeners = new Set<() => void>()
let previewUsers = 0
export const recordingPreviewActive = () => previewUsers > 0
export function subscribeRecordingPreview(notify: () => void) {
  previewListeners.add(notify)
  return () => { previewListeners.delete(notify) }
}

export function requireOriginalPreview(): () => void {
  let active = true
  if (++previewUsers === 1) for (const notify of previewListeners) notify()
  return () => {
    if (!active) return
    active = false
    if (--previewUsers === 0) for (const notify of previewListeners) notify()
  }
}
