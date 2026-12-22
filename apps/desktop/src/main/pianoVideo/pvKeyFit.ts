import { BLACK_SEMITONES, whiteIndex } from './pvShared'

/** 一个琴键可能被手指或反光一直盖住。先用实际可见的两端给出网格假设，
 * 再用所有形状、位置都吻合的黑键重估间距。只内插，绝不把画面外的键补进来。
 * 普通无遮挡的键盘仍走原来的完整分组拟合。 */
export function fitWithGaps(runs: Array<[number, number]>) {
  const n = runs.length
  if (n < 10 || n > 38) return null
  const cx = runs.map(([a, b]) => (a + b - 1) / 2)
  const width = runs.map(([a, b]) => b - a)
  const maxEdits = Math.min(4, Math.floor(n / 6))
  const positions = Array.from({ length: 41 }, (_, i) =>
    Math.floor(i / 5) * 7 + whiteIndex(BLACK_SEMITONES[i % 5] + 1))
  const matches = new Int16Array(36)
  let best = null
  for (let phase = 0; phase < 5; phase++) {
    // 真实首末两键只可能被一两条边框或分隔线包围。
    for (let first = 0; first <= 2; first++) {
      for (let last = n - 1; last >= n - 3; last--) {
        const seen = last - first + 1
        for (let count = Math.max(10, seen - 2); count <= Math.min(36, seen + maxEdits); count++) {
          if (count === 36 && phase !== 4) continue
          const x0 = positions[phase]
          const step = (cx[last] - cx[first]) / (positions[phase + count - 1] - x0)
          if (step < 4) continue
          let matched = 0
          let sx = 0, sy = 0, sxx = 0, sxy = 0
          let j = first
          let gap = 0
          for (let i = 0; i < count; i++) {
            const k = positions[phase + i] - x0
            const x = cx[first] + k * step
            while (j < last && Math.abs(cx[j + 1] - x) < Math.abs(cx[j] - x)) j++
            if (Math.abs(cx[j] - x) > step * 0.38 || width[j] < step * 0.3 || width[j] > step * 0.97) {
              matches[i] = -1
              if (++gap > 2) break
              continue
            }
            gap = 0
            matches[i] = j
            sx += k
            sy += cx[j]
            sxx += k * k
            sxy += k * cx[j]
            matched++
          }
          const missing = count - matched
          const extras = n - matched
          if (gap || matches[0] !== first || matches[count - 1] !== last ||
            missing + extras > maxEdits || extras > 2 || matched < 9) continue
          const ww = (matched * sxy - sx * sy) / (matched * sxx - sx * sx)
          const origin = (sy - ww * sx) / matched
          let score = matched - missing * 0.55 - extras * 0.8
          let error = 0
          const centers: number[] = []
          for (let i = 0; i < count; i++) {
            const predicted = origin + (positions[phase + i] - x0) * ww
            const measured = matches[i] < 0 ? predicted : cx[matches[i]]
            const residual = Math.abs(predicted - measured) / ww
            score -= 2.5 * residual ** 2
            error = Math.max(error, residual)
            centers.push(measured)
          }
          if (error > 0.32 || score < count * 0.7) continue
          if (!best || score > best.score) best = { centers, phase, score, error, missing, extras }
        }
      }
    }
  }
  return best
}
