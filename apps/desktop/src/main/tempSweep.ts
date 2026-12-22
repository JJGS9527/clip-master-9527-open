import { mainError } from './fileLog'
import { clearAllCaches, refreshCacheUsage, sweepLongTermCache, sweepTempWork } from './paths'

/**
 * 启动时的缓存清理。
 *
 * 实际逻辑已经搬进 `paths.ts` —— 这个文件只剩「启动时调什么」这层薄壳，保留是为了
 * 不动 index.ts 的调用点。
 *
 * ## 为什么要搬
 *
 * 原实现自己维护一份要清理的目录名单：`['kb-canvas', 'kb-audio', 'kb-canvas-edit']`。
 * 这份名单和实际落盘位置已经漂移了：
 *
 * - `kb-audio`（音乐 / 音效产物）早就搬到了 `userData\kb-audio`，所以这里每次启动
 *   都在扫一个**不存在**的 `temp\kb-audio`，真正的产物永远不会被清；
 * - `kb-canvas-preview`、`kb-canvas-mask`、`kb-matting`、`kb-frames`、`kb-frameseq`、
 *   `kb-enc-probe-*` 六个目录压根不在名单里；
 * - 代理、胶片条、转场预览、生成素材这些长期缓存**一个上限都没有**，
 *   只有设置里的「清空」按钮。
 *
 * 现在名单由 `paths.ts` 的 `TEMP_WORK_DIRS` 派生 —— 申请临时目录和登记清理是同一处，
 * 结构上不可能再漂移。
 */
export async function sweepGeneratedTemp(maxAgeMs = 24 * 60 * 60 * 1000): Promise<void> {
  try {
    await sweepTempWork(maxAgeMs)
    // 长期缓存按容量 / 时效淘汰，顺手刷一份占用快照给诊断报告用
    await sweepLongTermCache()
    await refreshCacheUsage()
  } catch (error) {
    // 清理失败不该影响应用启动
    mainError('tempSweep', '启动清理失败', error)
  }
}

/** 手动清理（设置里的「清理缓存」）。返回给 UI 的摘要。 */
export async function sweepGeneratedTempNow(): Promise<{ ok: boolean; message: string }> {
  const result = await clearAllCaches()
  await refreshCacheUsage().catch(() => undefined)
  return result
}
