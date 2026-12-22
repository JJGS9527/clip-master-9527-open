export function formatTimecode(frame: number, fps: number): string {
  const totalSec = Math.max(0, frame) / fps
  const minutes = Math.floor(totalSec / 60)
  const seconds = Math.floor(totalSec % 60)
  const frames = Math.floor(frame % fps)
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}:${String(frames).padStart(2, '0')}`
}
