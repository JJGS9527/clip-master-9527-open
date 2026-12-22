import { SR, type Stereo } from './dsp'

/**
 * 声音的「重音点」：画面上的动作该对上的那一刻（从声音开头算，秒）。
 *
 * - 一开头就有声音的（叮、砸、弹出、点击，以及打字、滴答、叮叮两下、提示音琶音这种一串的）：开头，0；
 * - 从很轻开始铺垫到顶的（气流扫过、上升铺垫、标题砸入前面那口「吸气」、反向吸入）：最响那一段的开头
 *   （包络从最响处往回找，找到比最响低 3 dB 的地方）——这类声音要提前这么多起声，最响的那一下才落在画面上。
 * 判断只看开头 60ms 离最响差多少（差 10 dB 以上 = 从很轻开始），规则简单、结果好预期；
 * 开头就有声音、又该按冲到顶对齐的少数几个（蓄力）由调用方指定 'peak'（见 mgSfxGroups.ts 的 MG_SFX_ALIGN）。
 *
 * align：'auto'（默认，按上面判断）/ 'peak'（最响处对齐）/ 'start'（就从开头对齐）。
 * 包络用 30ms 窗、5ms 一步（电流噼啪这种毛刺抹平一点），时间取窗的中点：陡的起音半个窗进来时正好低 3 dB，中点就是起音那一刻。
 * 纯计算（48k 立体声），MG 场景合成声音、动效文档的音效落轨都用它。
 */
export type HitAlign = 'auto' | 'peak' | 'start'

const HOP = Math.round(0.005 * SR) // 5ms 一步
const WIN = HOP * 6 // 30ms 窗
/** auto 模式下最多提前这么多秒起声（再长的是环境声 / 长铺底，按开头对齐更稳） */
const AUTO_MAX_LEAD = 6

export function hitPoint(sound: Stereo, align: HitAlign = 'auto'): number {
  if (align === 'start') return 0
  const n = Math.min(sound.l.length, sound.r.length)
  const frames = Math.floor((n - WIN) / HOP) + 1
  if (frames < 3) return 0
  const env = new Float32Array(frames)
  let max = -Infinity
  let iMax = 0
  // 滑动窗：每步加进 5ms、减掉 5ms
  const power = (from: number, to: number): number => {
    let s = 0
    for (let i = from; i < to; i += 1) s += sound.l[i] * sound.l[i] + sound.r[i] * sound.r[i]
    return s
  }
  let sum = power(0, WIN)
  for (let k = 0; k < frames; k += 1) {
    if (k > 0) sum += power((k - 1) * HOP + WIN, k * HOP + WIN) - power((k - 1) * HOP, k * HOP)
    const db = 10 * Math.log10(Math.max(0, sum) / (2 * WIN) + 1e-12)
    env[k] = db
    if (db > max) {
      max = db
      iMax = k
    }
  }
  if (max < -70) return 0
  // 最响那一段的开头：往回走，直到比最响低 3 dB
  let run = iMax
  while (run > 0 && env[run - 1] >= max - 3) run -= 1
  if (run === 0) return 0
  if (align === 'auto') {
    // 开头 60ms 里就已经有声音（离最响不到 10 dB）：一下就响的 / 一串的，按开头
    let head = -Infinity
    for (let k = 0; k <= Math.min(6, frames - 1); k += 1) head = Math.max(head, env[k])
    if (head >= max - 10) return 0
  }
  const sec = (run * HOP + WIN / 2) / SR
  if (align === 'auto' && sec > AUTO_MAX_LEAD) return 0
  return sec
}
