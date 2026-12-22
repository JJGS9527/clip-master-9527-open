/**
 * 动效 / 视频效果窗口里「不是画布零件」的条目（比如三维 MG 模板 eb7p-mg-*）：
 * store 的 addMotionToTrack / addEffectToTrack 先问这里，认领了就不建 motion / effect 片段，由认领方异步渲染、再放上时间线。
 * 单独一个没有依赖的小文件，store 引它不会绕出循环引用；认领方（saasMg.ts）在启动时登记。
 */
export type ExternalInsertKind = 'motion' | 'effect'
export type ExternalInsertHandler = (kind: ExternalInsertKind, id: string, trackId: string, startFrame: number, timelineId?: string) => boolean

const handlers: ExternalInsertHandler[] = []

export function registerExternalInsert(handler: ExternalInsertHandler): () => void {
  handlers.push(handler)
  return () => {
    const i = handlers.indexOf(handler)
    if (i >= 0) handlers.splice(i, 1)
  }
}

/** 有认领方接手就返回 true（调用方直接 return） */
export function tryExternalInsert(kind: ExternalInsertKind, id: string, trackId: string, startFrame: number, timelineId?: string): boolean {
  for (const h of handlers) if (h(kind, id, trackId, startFrame, timelineId)) return true
  return false
}
