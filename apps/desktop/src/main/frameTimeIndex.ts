/**
 * stderr is a byte stream. A read can contain half of a frame log, a
 * progress update and many whole lines. Keep the sequence number emitted
 * by showinfo *after* select, so missing diagnostics cannot shift the rest
 * of a shot. Inputs are decoded chunks, nothing is buffered past a line.
 */
export function frameTimeIndex(){
  const stamps = new Map<number,number>()
  let tail = ''
  const line = (text:string) => {
    if (!text.includes('showinfo')) return
    const found = /\bn:\s*(\d+)\s+pts:\s*\S+\s+pts_time:\s*([+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?)\b/i.exec(text)
    if (!found) return
    const index = Number(found[1]), sec = Number(found[2])
    if (Number.isSafeInteger(index) && Number.isFinite(sec)) stamps.set(index,sec)
  }
  function push(chunk:string){
    const lines = (tail + chunk).split(/[\r\n]/)
    tail = lines.pop()!.slice(-8192)
    for (const v of lines) line(v)
  }
  function finish(){
    if (tail) line(tail)
    tail = ''
    return stamps
  }
  return {push,finish}
}

/** Only for a missing log line. A decoder selects a rounded number of native
 * frames, so the requested decimal interval is not a substitute for its PTS. */
export function frameTimeAt(stamps:ReadonlyMap<number,number>, index:number, fps:number, step:number, offset:number){
  const measured = stamps.get(index)
  if (measured !== undefined) return measured
  const before = stamps.get(index-1), after = stamps.get(index+1)
  if (before !== undefined && after !== undefined) return (before+after)/2
  if (before !== undefined) return before + step/fps
  if (after !== undefined) return Math.max(0, after-step/fps)
  return (offset + index*step)/fps
}
