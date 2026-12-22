/** Onsets in the source animation at 30 fps. An empty list means ordinary foley.
 * Keep intentional silence out of the correction windows and verify it separately. */
export type BallCueKind = 'listen' | 'contrast' | 'rhythm' | 'dialogue'
export type BallCuePlan = {
  kind: BallCueKind
  frames: number[]
  silent: number[]
}
export type BallCueReport = {
  voiceDb: number | null
  phoneVoiceDb: number | null
  headroomDb: number
  aacPreview?: { peakDbTP: number; attempts: number }
  warnings: string[]
  events: { frame: number; before: number; after: number; phoneBefore: number; phoneAfter: number; speech: boolean }[]
}

const range = (first: number, last: number, step: number) =>
  Array.from({length: 1 + Math.floor((last - first) / step)}, (_, i) => first + step * i)

const rhythm: Record<string, number[]> = {
  拿早餐打个鼓: [61,76,83.5,99,112,127,140,184,191,199,206,214,221,229,236,244,251,259,266,274,281,289,296],
  最终版又改了一版: [0,15,22,30,45,52,60,68,75,86,90,98,105,116,120,128,131,135,142,150,154,158,165,172,180,184,188,195,202,206,210,218,221,225,229,232,240,248,255,265,...range(363,432,3)],
  // Ball contact only. Do not promote the shoe squeaks, crowd or the fading final bounces.
  空心球落在重拍上: [0,18,36,45,54,72,90,99,108,126,135,144,153,162,171,180,198,207,216,225,234,243],
  快门一响就变装: [0,60,90,120,150,180,210,240,270,330],
  铁轨上的日出: [0,20,40,60,80,98,116,134,152,168,184,200,216,230,244,258,272,284,296,308,320,332,344,356,368,380,392,404,416,432,448,464],
  红球到底跳了几次: [115,179,212,340,426,470]
}
export function ballCuePlan(title: string, sourceFrames: number, override?: number[]): BallCuePlan | undefined {
  const silent = title === '哪一下没声音' ? [210,364] : []
  if (override !== undefined) {
    if (!Array.isArray(override) || !override.length || override.length > 128 ||
        override.some((f,i) => !Number.isFinite(f) || f < 0 || f >= sourceFrames ||
          (i > 0 && f - override[i-1] < 2) || silent.some(g => Math.abs(f-g) < 5))) {
      throw Error('听辨落点请用原动画 30 fps 的帧号，按时间递增，间隔至少 2 帧。请避开静音拍。')
    }
    return {kind: title === '哪颗球最重' ? 'contrast' : 'listen', frames: override, silent}
  }
  if (title === '哪颗球最重') return {kind:'contrast',frames:[66,114,162],silent}
  if (title === '哪一下没声音') return {kind:'listen',frames:[135,160,185,235,339,389],silent}
  if (title === '哪颗球偷偷敲了两下') return {kind:'listen',frames:[126,169,175,212,320,356,365,391],silent}
  if (title === '雨把杯子弹成了琴') return {kind:'dialogue',frames:[0,27,45],silent}
  if (Object.hasOwn(rhythm,title)) return {kind:'rhythm',frames:rhythm[title],silent}
  return undefined
}
