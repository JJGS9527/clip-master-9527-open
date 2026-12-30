import type { Project } from '@kb/project-schema'
/**
 * 剪辑前先出效果图：确认时把试剪工程合并回当前工程（三方合并）。
 *
 * base = 开始试剪时的工程，staged = 试剪副本，current = 用户现在的工程。
 * 工程是不可变更新的，没改过的部分引用不变，所以按引用比就能知道谁改了什么：
 * - 只有试剪改了 → 取试剪的；只有用户改了 → 取用户的；
 * - 两边都改了 assets / timelines → 再按 id 逐项照这个规则合并；
 * - 同一项两边都改了，或者别的顶层字段两边都改了 → 冲突，返回 null 交给用户复核。
 */
type WithId = { id: string }
function mergeById<T extends WithId>(base: T[], staged: T[], current: T[]): T[] | null {
  const baseMap = new Map(base.map((item) => [item.id, item]))
  const currentMap = new Map(current.map((item) => [item.id, item]))
  const stagedIds = new Set(staged.map((item) => item.id))
  const out: T[] = []
  for (const s of staged) {
    const b = baseMap.get(s.id)
    const c = currentMap.get(s.id)
    if (!b) {
      // 试剪新加的；用户那边恰好也有同 id 的新项且不是同一份 → 冲突
      if (c && c !== s) return null
      out.push(s)
      continue
    }
    if (!c) {
      // 用户删了它：试剪也没动过就跟着删；试剪改过就是冲突
      if (s === b) continue
      return null
    }
    if (c === b) out.push(s)
    else if (s === b) out.push(c)
    else return null
  }
  for (const c of current) {
    if (stagedIds.has(c.id)) continue
    const b = baseMap.get(c.id)
    if (!b) {
      // 用户新加的，追加在后面
      out.push(c)
      continue
    }
    // 试剪删了它：用户也没动过就删；用户改过就是冲突
    if (c !== b) return null
  }
  return out
}
export function mergeStaged(base: Project, staged: Project, current: Project): Project | null {
  const keys = new Set<string>([...Object.keys(base), ...Object.keys(staged), ...Object.keys(current)])
  const b = base as unknown as Record<string, unknown>
  const s = staged as unknown as Record<string, unknown>
  const c = current as unknown as Record<string, unknown>
  const out: Record<string, unknown> = {}
  for (const key of keys) {
    if (key === 'activeTimelineId') out[key] = c[key]
    else if (s[key] === c[key] || c[key] === b[key]) out[key] = s[key]
    else if (s[key] === b[key]) out[key] = c[key]
    else if (key === 'assets' || key === 'timelines') {
      const merged = mergeById(
        (b[key] ?? []) as WithId[],
        (s[key] ?? []) as WithId[],
        (c[key] ?? []) as WithId[]
      )
      if (!merged) return null
      out[key] = merged
    } else return null
    if (out[key] === undefined) delete out[key]
  }
  return out as unknown as Project
}
