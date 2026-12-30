import type { MotionValues } from './motionParams'
import type { ObjectChange, ObjectState } from './objectLayers'

/** Shared state of a single scene. Uncontrolled keys keep their original values.
 * A controlled key with no live instances is hidden. A duplicated clip can have
 * a different clock and transform even when the source object is the same. */
export class EffectMembers {
  readonly state?: ObjectState
  readonly keys = new Set<string>()
  readonly changes = new Map<string, ObjectChange[]>()
  readonly order = new Map<ObjectChange, number>()
  constructor(values: MotionValues) {
    const raw = values.__objectState
    if (typeof raw !== 'string') return
    const state = JSON.parse(raw) as ObjectState
    if (!Array.isArray(state?.items) || !Array.isArray(state.keys)) return
    // Painter clocks sampling at a frame centre supply their own offset.
    // Clip timing in the project itself always stays on integer frame edges.
    const offset = Number(values.__sampleCenter ?? 0)
    if (Number.isFinite(offset) && offset) for(const edit of state.items)edit.time+=offset
    this.state = state
    for (const key of state.keys) this.keys.add(key)
    for (const edit of state.items) {
      const list = this.changes.get(edit.key) ?? []
      list.push(edit)
      this.changes.set(edit.key, list)
      this.order.set(edit, this.order.size)
    }
  }
  at(key: string, time = 0): ObjectChange[] {
    return this.keys.has(key) ? this.changes.get(key) ?? [] : [{key,time}]
  }
  first(key: string, time = 0): ObjectChange {
    return this.at(key, time)[0] ?? {key,time,alpha:0}
  }
  // Drawing ink is static on the sheet. Do not lose the texture cache every
  // frame because the animated book, camera or scene clock has advanced.
  staticKey(prefix: string): string {
    const changed: unknown[] = []
    for (const key of this.keys) {
      if (!key.startsWith(prefix)) continue
      const edits = this.at(key)
      if (edits.length===1 && Object.keys(edits[0]).length===2 && !this.state?.reordered) continue
      changed.push([key,edits.map(e => ({...e,time:undefined,at:this.state?.reordered ? this.order.get(e) : undefined}))])
    }
    return changed.length ? JSON.stringify(changed) : ''
  }
}

export function rgbOf(hex: string | undefined, fallback: [number,number,number]): [number,number,number] {
  if (!hex || !/^#[0-9a-f]{6}$/i.test(hex)) return fallback
  const n = parseInt(hex.slice(1),16)
  return [((n>>16)&255)/255,((n>>8)&255)/255,(n&255)/255]
}
