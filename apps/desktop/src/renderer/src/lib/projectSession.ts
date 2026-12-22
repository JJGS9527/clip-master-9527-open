import { previewLog } from '@kb/preview-engine'
import type { ProjectSession } from '../../../shared/projectFile'

/**
 * 随工程保存的工作区状态：AI 对话、步骤计划、查过的资料、看过的素材、时间线视图……
 *
 * 以前这些全在 localStorage 或内存里、和工程没关系：换个工程还是那几条对话；重开工程，
 * AI 不记得看过哪些素材、查过哪些资料；AI 跑到一半软件卡死被关掉，整段对话直接没了
 * （对话只在一轮结束时才落盘，2026-10-13 罗斯福那条 40 分钟的对话就是这么丢的）。
 *
 * 做法：各部分自己注册 capture / restore（见 projectSessionParts.ts），这里只管收和发：
 * - 保存（含自动保存草稿）时 projectFile.ts 调 {@link captureSession}，挂在存档根上（PROJECT_SESSION_KEY）；
 * - 打开工程 / 恢复草稿时 {@link restoreSession} 把各部分的数据交回去；新建工程时传 null（各部分回到空白）。
 *
 * 「有没有改过」用一个修订号：某部分内容变了调 {@link touchSession}，projectFile 拿它和保存时记下的比 ——
 * 只聊了天、没动时间线，关窗口照样会提醒保存（对话已经是工程的一部分）。还原过程中的变化不算改动。
 *
 * 这个模块不依赖任何 store（谁都能安全引用），注册方自己去依赖它要收集的东西。
 */

export type SessionRestoreContext = {
  /** open = 打开工程 / 恢复草稿；new = 新建工程 */
  reason: 'open' | 'new'
  /** 这个工程的正式存档路径（恢复草稿时是草稿对应的那份；新建、没保存过为 null） */
  projectPath: string | null
}

export type SessionPart = {
  key: string
  /** 返回 undefined = 这部分这次没东西要存 */
  capture: () => unknown
  /** data 为 undefined：存档里没有这部分（老存档 / 新建工程）。各部分自己决定是清空还是保留 */
  restore: (data: unknown, context: SessionRestoreContext) => void
  /** 工程刚保存到 projectPath（首次保存 / 另存为会换路径）：需要知道「自己属于哪个工程」的部分在这里更新 */
  saved?: (projectPath: string) => void
}

const parts = new Map<string, SessionPart>()
const listeners = new Set<() => void>()
let revision = 0
let restoring = 0

/** 注册一个部分（同一个 key 再注册会顶掉旧的）。返回注销函数 */
export function registerSessionPart(part: SessionPart): () => void {
  parts.set(part.key, part)
  return () => {
    if (parts.get(part.key) === part) parts.delete(part.key)
  }
}

export function sessionRevision(): number {
  return revision
}

/** 某部分的内容变了（还原过程中的变化不算） */
export function touchSession(): void {
  if (restoring) return
  revision += 1
  for (const listener of listeners) {
    try {
      listener()
    } catch (error) {
      previewLog.error('project', '工作区状态订阅回调抛异常', error)
    }
  }
}

export function subscribeSession(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/** 收集各部分要随工程保存的数据；一部分都没有返回 null（不往存档里写这个键） */
export function captureSession(): ProjectSession | null {
  const out: Record<string, unknown> = {}
  for (const part of parts.values()) {
    try {
      const data = part.capture()
      if (data !== undefined) out[part.key] = data
    } catch (error) {
      // 一部分收不上来不能拖累保存：这部分这次不随工程保存，别的照存
      previewLog.error('project', '工作区状态收集失败（这部分这次没随工程保存）', error, { part: part.key })
    }
  }
  return Object.keys(out).length ? { version: 1, savedAt: new Date().toISOString(), parts: out } : null
}

/** 工程刚保存到 projectPath（正式保存，不含自动保存草稿） */
export function sessionSaved(projectPath: string): void {
  for (const part of parts.values()) {
    try {
      part.saved?.(projectPath)
    } catch (error) {
      previewLog.error('project', '工作区状态的保存回调抛异常', error, { part: part.key })
    }
  }
}

/** 存档里读出来的：文件可能被手改过、也可能来自更新的版本，结构不对就当没有 */
function parseSession(raw: unknown): ProjectSession | null {
  if (!raw || typeof raw !== 'object') return null
  const record = raw as Record<string, unknown>
  if (record.version !== 1 || !record.parts || typeof record.parts !== 'object' || Array.isArray(record.parts)) return null
  return { version: 1, savedAt: typeof record.savedAt === 'string' ? record.savedAt : '', parts: record.parts as Record<string, unknown> }
}

/**
 * 把存档里的工作区状态交回各部分（raw 为 null / 结构不对 = 每部分都按「存档里没有」处理）。
 * 返回真的从存档里还原了的部分。
 */
export function restoreSession(raw: unknown, context: SessionRestoreContext): string[] {
  const session = parseSession(raw)
  const restored: string[] = []
  restoring += 1
  try {
    for (const part of parts.values()) {
      const data = session?.parts[part.key]
      try {
        part.restore(data, context)
        if (data !== undefined) restored.push(part.key)
      } catch (error) {
        previewLog.error('project', '工作区状态还原失败（这部分保持原样）', error, { part: part.key, 原因: context.reason })
      }
    }
  } finally {
    restoring -= 1
  }
  if (restored.length) {
    previewLog.info('project', '已还原随工程保存的工作区状态', { 部分: restored, 保存于: session?.savedAt })
  }
  return restored
}
