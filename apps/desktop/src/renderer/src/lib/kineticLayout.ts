import type { KineticUnit } from '../../../shared/kineticType'
import type { KineticEngine } from './kineticEngine'
import { joinSpeech } from './speechWords'

/** A fast ASR word can start in the same frame as the next one. Make a readable
 * group at the original start instead of pushing the voice or hiding words. */
export function groupFastWords(units: KineticUnit[], seconds: number, focus?: Set<number>, preferLeft = false) {
  const groups = units.map((u, i) => ({ ...u, troubled: !!focus?.has(i) }))
  for (let i = 0; i < groups.length; i++) {
    const u = groups[i]
    const span = Math.min(u.end, groups[i + 1]?.at ?? Infinity) - u.at
    if (!u.troubled && span >= seconds - 0.0001) continue
    const neighbors = preferLeft ? [i - 1, i] : [i, i - 1]
    for (const k of neighbors) {
      const left = groups[k], right = groups[k + 1]
      if (!left || !right || left.phrase !== right.phrase || right.at - left.end > 0.18) continue
      const text = joinSpeech([left.text, right.text])
      const cjk = /[\u2e80-\u9fff]/u.test(text)
      if (Array.from(text).length > (cjk ? 8 : 23) || right.end - left.at > 2.1) continue
      groups.splice(k, 2, {
        ...left, text, emph: Math.max(left.emph, right.emph) as 0 | 1 | 2,
        end: Math.max(left.end, right.end), troubled: false
      })
      i = k - 1
      break
    }
  }
  return groups.map(({ text, at, end, emph, phrase }) => ({ text, at, end, emph, phrase }))
}

/** Fit only colliding words with the chosen engine and seed. Never waive its
 * layout check. Persist the exact groups that the real renderer validated. */
export function fitKineticLayout(engine: KineticEngine, spec: Record<string, unknown>, units: KineticUnit[],
  width: number, height: number, allowRegroup: boolean) {
  const test = (candidate: KineticUnit[]) => {
    const sheet = engine.plan({ ...spec, units: candidate, width, height })
    const report = engine.layoutReport(sheet)
    return { sheet, report, units: candidate, blocks: report.filter(r => r.block) }
  }
  if (!allowRegroup) return test(units)
  let best = test(groupFastWords(units, 0.16))
  for (let pass = 0; pass < 3 && best.blocks.length; pass++) {
    const focus = new Set(best.blocks.flatMap(r => typeof r.word === 'number' ? [r.word] : []))
    if (!focus.size) break
    const base = best
    for (const left of [false, true]) {
      const candidate = groupFastWords(base.units, 0.16, focus, left)
      if (candidate.length === base.units.length) continue
      const result = test(candidate)
      if (result.blocks.length < best.blocks.length) best = result
      if (!best.blocks.length) return best
    }
    if (best === base) break
  }
  return best
}
