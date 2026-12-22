/**
 * Adaptive two-tier ruler ticks, aligned with nocc's timelineView.buildTicks.
 * minor = finest visible tick; major = labeled tick (~every 5 minors).
 */

export function minorTickSec(pxPerFrame: number, fps: number): number {
  const frameDur = 1 / fps
  const pps = pxPerFrame * fps
  if (pxPerFrame >= 5) return frameDur
  if (pxPerFrame >= 2.5) return frameDur * 5
  if (pxPerFrame >= 1.5) return frameDur * 15
  if (pps >= 30) return 1
  if (pps >= 6) return 5
  if (pps >= 1.5) return 15
  if (pps >= 0.5) return 60
  if (pps >= 0.1) return 300
  if (pps >= 0.02) return 1800
  return 3600
}

export function majorTickSec(pxPerFrame: number, fps: number): number {
  const minor = minorTickSec(pxPerFrame, fps)
  if (minor < 15 / fps + 1e-9) return 1
  if (minor <= 1) return 5
  if (minor <= 5) return 30
  if (minor <= 15) return 60
  if (minor <= 60) return 300
  if (minor <= 300) return 1800
  if (minor <= 1800) return 3600
  return 21600
}

export function tickLabel(sec: number, majorTi: number): string {
  const s = Math.round(sec)
  if (majorTi >= 3600) {
    const h = Math.floor(s / 3600)
    const m = Math.floor((s % 3600) / 60)
    return `${h}:${m.toString().padStart(2, '0')}:${(s % 60).toString().padStart(2, '0')}`
  }
  return `${Math.floor(s / 60)}:${(s % 60).toString().padStart(2, '0')}`
}

export type Tick = {
  x: number
  major: boolean
  label?: string
  frameLabel?: string
}

export function buildTicks(
  pxPerFrame: number,
  fps: number,
  scrollX: number,
  viewW: number,
  timelineFrames: number
): Tick[] {
  const pxPerSecond = pxPerFrame * fps
  const minorTi = minorTickSec(pxPerFrame, fps)
  const majorTi = majorTickSec(pxPerFrame, fps)
  const frameMode = minorTi <= 1 / fps + 1e-9
  const showFrameNumbers = frameMode && pxPerFrame >= 8
  const ticks: Tick[] = []
  const tStart = Math.max(0, scrollX / pxPerSecond - minorTi)
  const tEnd = (scrollX + viewW) / pxPerSecond + minorTi
  const totalSec = timelineFrames / fps
  const first = Math.floor(tStart / minorTi)
  const last = Math.ceil(Math.min(tEnd, totalSec) / minorTi)
  for (let i = first; i <= last; i++) {
    const t = i * minorTi
    if (t < 0) continue
    const mod = Math.abs(t % majorTi)
    const isMajor = mod < minorTi * 0.5 || Math.abs(mod - majorTi) < minorTi * 0.5
    const tick: Tick = { x: t * pxPerSecond, major: isMajor }
    if (isMajor) tick.label = tickLabel(t, majorTi)
    else if (showFrameNumbers) {
      const fnum = Math.round(t * fps) % Math.round(fps)
      if (fnum !== 0 && fnum % 5 === 0) tick.frameLabel = String(fnum)
    }
    ticks.push(tick)
  }
  return ticks
}
