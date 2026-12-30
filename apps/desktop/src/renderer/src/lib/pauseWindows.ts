import type { SilenceSpan, TimedWord } from './cutDoctrine'
import type { SmartPauseItem } from './smartPauseCut'

export type PauseRange = Pick<SmartPauseItem, 'startMs' | 'endMs' | 'safeStartFrame' | 'safeEndFrame' | 'originalFrames' | 'keepFrames' | 'edge'>

function timing(start: number, end: number, fps: number) {
  return { startMs:start * 1000 / fps, endMs:end * 1000 / fps }
}

export function changePauseLength<T extends PauseRange>(range:T, frames:number, fps:number):T {
  const { safeStartFrame:lo, safeEndFrame:hi, originalFrames:total, edge } = range
  if (lo === undefined || hi === undefined || !total || !Number.isFinite(frames)) return range
  const remove = Math.max(0, Math.min(hi-lo, total-Math.round(frames)))
  const slack = hi-lo-remove
  const start = edge==='start' ? lo : edge==='end' ? hi-remove : lo+Math.round(slack*.6)
  return { ...range, ...timing(start,start+remove,fps), keepFrames:total-remove }
}

/** Keep only whole frames inside a measured quiet interval. At the head and
 * tail the uncut pad belongs on the speech side, not on the outside. */
export function planPauseWindow(
  span: SilenceSpan, fps: number, guardMs: number, targetFrames: number,
  minCut: number, edge?: 'start' | 'end'
): PauseRange | null {
  const total = Math.round((span.toSec-span.fromSec)*fps)
  const lo = Math.ceil((span.fromSec+(edge==='start'?0:guardMs/1000))*fps-1e-7)
  const hi = Math.floor((span.toSec-(edge==='end'?0:guardMs/1000))*fps+1e-7)
  if (Math.min(hi-lo,total-targetFrames)<minCut) return null
  return changePauseLength<PauseRange>({
    startMs:0, endMs:0, safeStartFrame:lo, safeEndFrame:hi, originalFrames:total, edge
  },targetFrames,fps)
}

const spoken = /[\p{L}\p{N}]/u
export function assessSpeech(words:TimedWord[], range:PauseRange, guardMs:number):string | undefined {
  const from = range.startMs - Math.min(guardMs,40)
  const to = range.endMs + Math.min(guardMs,40)
  const hit = words.find(w => w.endMs>from && w.startMs<to && spoken.test(w.text??''))
  if (hit) return '逐字时间在这里标有“'+(hit.text??'').slice(0,16)+'”，请先试听'
  return undefined
}

/** A hesitation may be adjacent to another syllable. Never extend the end
 * of a filler into the following rest or silently combine it with that rest. */
export function fitSpokenCut(
  words: TimedWord[], from:number, to:number, fps:number, inFrame:number, outFrame:number
): { startMs:number; endMs:number; risk?:'high' } | null {
  const first=words[from], last=words[to]
  if (!first || !last) return null
  const before=words[from-1], after=words[to+1]
  const min = Math.max(inFrame*1000/fps, (before?.endMs ?? -100)+30)
  const max = Math.min(outFrame*1000/fps, (after?.startMs ?? Infinity)-35)
  const a=Math.ceil(Math.max(min,first.startMs-35)*fps/1000-1e-7)
  const b=Math.floor(Math.min(max,last.endMs+45)*fps/1000+1e-7)
  if (b-a < Math.max(2,Math.ceil(fps*.04))) return null
  const risk = a*1000/fps>first.startMs+10 || b*1000/fps<last.endMs-10 ||
    first.startMs<min || last.endMs>max
  return { ...timing(a,b,fps), ...(risk ? {risk:'high' as const} : {}) }
}
