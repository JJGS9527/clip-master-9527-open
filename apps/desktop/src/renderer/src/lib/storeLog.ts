import { previewLog } from '@kb/preview-engine'
import type { StoreApi } from 'zustand'

/**
 * zustand store 的自动打点。
 *
 * 为什么不逐个 action 手写日志：editor store 有 120 多个 action，逐个包一层
 * 既啰嗦又容易漏。这里在 `set` 上套一层，**任何**状态变更都会记下「变了哪些键、
 * 从什么变成什么」。剪辑类问题（片段没了 / 撤销没生效 / 选中丢了 / 时长变了）
 * 靠这条时间线就能复盘。
 *
 * 语义信息（这次变更是哪个用户动作触发的、为什么是空操作）仍需在具体 action 里
 * 用 storeAction / storeNoop 补充 —— 两者互补。
 */

type SetFn<T> = StoreApi<T>['setState']

/** 播放/拖动时每帧都在变的键：全量记会把日志冲掉，只按节流记。 */
const HOT_KEYS = new Set([
  'playheads',
  'scrubbing',
  'playing',
  'timelineScrollX',
  'pixelsPerFrame',
  'previewVolume',
  'status'
])

/** 值摘要：绝不把整个 project / 大数组写进日志，只留能定位问题的形状。 */
function brief(value: unknown): unknown {
  if (value === null || value === undefined) return value
  const type = typeof value
  if (type === 'number' || type === 'boolean') return value
  if (type === 'string') {
    const str = value as string
    return str.length > 80 ? `<字符串 ${str.length}字>` : str
  }
  if (Array.isArray(value)) {
    if (value.length <= 4 && value.every((item) => typeof item === 'string')) return value
    return `<数组 ${value.length}项>`
  }
  if (type === 'object') {
    const record = value as Record<string, unknown>
    // 工程对象只报规模：这几个数字变化就是「片段没了/素材丢了」的直接证据
    if (Array.isArray(record.timelines) && Array.isArray(record.assets)) {
      return projectShape(record)
    }
    const keys = Object.keys(record)
    if (keys.length <= 4) {
      const out: Record<string, unknown> = {}
      for (const key of keys) out[key] = brief(record[key])
      return out
    }
    return `<对象 ${keys.length}键>`
  }
  return `<${type}>`
}

/** 工程规模快照。片段/轨道/素材数量的变化是剪辑类问题最有力的线索。 */
export function projectShape(project: unknown): Record<string, unknown> {
  const record = project as Record<string, unknown> | null
  if (!record || !Array.isArray(record.timelines)) return { '<非工程对象>': true }
  const timelines = record.timelines as Array<{ id?: string; clips?: unknown[]; tracks?: unknown[] }>
  return {
    素材: Array.isArray(record.assets) ? record.assets.length : -1,
    时间线: timelines.length,
    片段: timelines.reduce((sum, item) => sum + (item.clips?.length ?? 0), 0),
    轨道: timelines.reduce((sum, item) => sum + (item.tracks?.length ?? 0), 0),
    当前时间线: record.activeTimelineId,
    fps: record.fps,
    尺寸: `${record.width}x${record.height}`
  }
}

const throttleAt = new Map<string, number>()

/**
 * 包装 zustand 的 set。用法：
 *
 *   export const useEditor = create<EditorState>((rawSet, get) => {
 *     const set = trackedSet<EditorState>('editor', rawSet, get)
 *     return { ... }
 *   })
 */
export function trackedSet<T extends object>(
  storeName: string,
  set: SetFn<T>,
  get: () => T
): SetFn<T> {
  const wrapped = (
    partial: T | Partial<T> | ((state: T) => T | Partial<T>),
    replace?: boolean
  ): void => {
    const before = get() as Record<string, unknown>
    // replace 的类型在 zustand 里是重载的，这里按原样透传
    ;(set as (p: typeof partial, r?: boolean) => void)(partial, replace)
    const after = get() as Record<string, unknown>

    // 只比数据键：函数键（120 个 action）永远不变，比它们纯浪费
    const changed: string[] = []
    for (const key of Object.keys(after)) {
      if (typeof after[key] === 'function') continue
      if (before[key] !== after[key]) changed.push(key)
    }
    if (!changed.length) return

    const onlyHot = changed.every((key) => HOT_KEYS.has(key))
    if (onlyHot) {
      // 播放时每帧都会走到这里，按 key 组合节流到 1 秒一条
      const throttleKey = `${storeName}:${changed.join(',')}`
      const now = performance.now()
      const last = throttleAt.get(throttleKey) ?? -Infinity
      if (now - last < 1000) return
      throttleAt.set(throttleKey, now)
      previewLog.debug(`store:${storeName}`, `变更 ${changed.join(',')}（高频，已节流）`, {
        值: Object.fromEntries(changed.map((key) => [key, brief(after[key])]))
      })
      return
    }

    const detail: Record<string, unknown> = {}
    for (const key of changed) {
      if (key === 'project') {
        // 工程变了就报「前后规模」，能直接看出这次操作增删了多少片段
        detail.project = { 变更前: projectShape(before[key]), 变更后: projectShape(after[key]) }
        continue
      }
      detail[key] = { 从: brief(before[key]), 到: brief(after[key]) }
    }
    previewLog.debug(`store:${storeName}`, `变更 ${changed.join(',')}`, detail)
    previewLog.count(`store.${storeName}.set`)
  }
  return wrapped as SetFn<T>
}

/**
 * 显式记一条 store 动作。用在「语义比状态差异更重要」的地方：
 * 用户点了分割、建了复合片段、删了轨道 —— 这些要能在日志里按名字搜到。
 */
export function storeAction(store: string, action: string, data?: Record<string, unknown>): void {
  previewLog.info(`store:${store}`, action, data)
  previewLog.count(`store.${store}.${action}`)
}

/**
 * 记一次「什么都没做」。
 *
 * 这是本项目最需要补的一类日志：store 里大量 `if (!found) return` /
 * `if (locked) return`，用户点了按钮却毫无反应，界面上什么提示都没有。
 * 把空操作显式记下来，「为什么我的操作没生效」才有答案。
 */
export function storeNoop(store: string, action: string, reason: string, data?: Record<string, unknown>): void {
  previewLog.warn(`store:${store}`, `${action} 未生效：${reason}`, data)
  previewLog.count(`store.${store}.${action}.noop`)
}

/** 记一条 store 层的失败（数据不一致、schema 校验失败）。 */
export function storeFail(
  store: string,
  action: string,
  err: unknown,
  data?: Record<string, unknown>
): void {
  previewLog.error(`store:${store}`, `${action} 失败`, err, data)
  previewLog.count(`store.${store}.${action}.failed`)
}

/**
 * localStorage 持久化的统一包装。
 *
 * 六个子 store 都在往 localStorage 写，且**全部**是空 catch：
 * 配额写满（画布节点存 base64 就会）时设置静默丢失，用户重启后发现白干了。
 */
export function persistWrite(store: string, key: string, value: string): boolean {
  try {
    localStorage.setItem(key, value)
    previewLog.debug(`store:${store}`, '已持久化', { key, 字节: value.length })
    return true
  } catch (error) {
    const quota =
      error instanceof DOMException &&
      (error.name === 'QuotaExceededError' || error.name === 'NS_ERROR_DOM_QUOTA_REACHED')
    previewLog.error(`store:${store}`, quota ? 'localStorage 配额已满，设置无法保存' : '持久化失败', error, {
      key,
      字节: value.length,
      提示: quota ? '存的内容太大（例如画布里嵌了 base64 图片），重启后这部分设置会丢' : undefined
    })
    previewLog.count(`store.${store}.persistFailed`)
    return false
  }
}

/** localStorage 读取 + JSON 解析的统一包装。解析失败会退回默认值，必须留痕。 */
export function persistRead<T>(store: string, key: string, fallback: T): T {
  let raw: string | null = null
  try {
    raw = localStorage.getItem(key)
  } catch (error) {
    previewLog.error(`store:${store}`, 'localStorage 读取失败', error, { key })
    return fallback
  }
  if (raw === null) return fallback
  try {
    return JSON.parse(raw) as T
  } catch (error) {
    // 存的内容坏了 → 用户的设置/布局静默回到默认，之前完全看不出发生了什么
    previewLog.error(`store:${store}`, '持久化内容损坏，已退回默认值', error, {
      key,
      字节: raw.length,
      开头: raw.slice(0, 80)
    })
    previewLog.count(`store.${store}.persistCorrupt`)
    return fallback
  }
}
