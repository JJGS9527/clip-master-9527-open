/**
 * 手绘动画文档：磁盘（main/animDocFiles.ts）↔ preview-engine 注册表（动效面板「手绘动画」分类）之间的搬运。
 *
 * 和自定义动效一样分两处：工程缓存（默认）/ 资产（所有工程通用，软件里删不掉）。
 * 这里记住每份「在哪」，窗口里的「存为资产」「删除」靠它判断能不能做。
 */
import { loadAnimDocs, previewLog, registerAnimDoc, unregisterAnimDoc, type AnimDoc } from '@kb/preview-engine'
import { useEditor } from '../store'

export type AnimDocPlace = { scope: 'asset' | 'cache'; path: string }

const places = new Map<string, AnimDocPlace>()

export function animDocPlace(id: string): AnimDocPlace | null {
  return places.get(id) ?? null
}

/** 启动 / 换工程时调：整批替换注册表（上一个工程缓存里的动画要从面板里消失） */
export async function loadAnimDocsFromDisk(): Promise<{ loaded: number; failed: number }> {
  let files: Awaited<ReturnType<typeof window.desktop.listAnimDocs>> = []
  try {
    files = await window.desktop.listAnimDocs()
  } catch (error) {
    previewLog.error('motion', '读取手绘动画目录失败，本次不装载手绘动画', error)
    return { loaded: 0, failed: 0 }
  }
  places.clear()
  const raws: unknown[] = []
  for (const file of files) {
    try {
      raws.push(JSON.parse(file.json) as unknown)
      places.set(file.id, { scope: file.scope, path: file.path })
    } catch {
      // 主进程已经确认过是合法 JSON；走到这里说明两次读之间文件被改坏了，跳过
    }
  }
  const result = loadAnimDocs(raws)
  for (const item of result.failed) previewLog.log('motion', 'warn', `这份手绘动画没能装载：${item.id ?? '(无 id)'}`, { 原因: item.message })
  return { loaded: result.loaded, failed: result.failed.length }
}

/** 存盘 + 注册（注册先于落盘：写盘失败本次会话照样能用，把差别明说） */
export async function saveAnimDocToDisk(
  doc: AnimDoc,
  options: { asAsset?: boolean; noOverwrite?: boolean } = {}
): Promise<{ ok: boolean; message: string; scope?: 'asset' | 'cache'; registered: boolean }> {
  const reg = registerAnimDoc(doc)
  if (!reg.ok) return { ok: false, message: reg.message, registered: false }
  useEditor.getState().bumpCustomAssets()
  try {
    const json = JSON.stringify(doc)
    const result = await window.desktop.saveAnimDoc(doc.id, json, { scope: options.asAsset ? 'asset' : undefined, noOverwrite: options.noOverwrite })
    if (!result.ok) return { ok: false, message: result.message, registered: true }
    places.set(doc.id, { scope: result.scope ?? 'cache', path: result.path ?? '' })
    return { ok: true, message: result.message, scope: result.scope ?? 'cache', registered: true }
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : '写文件失败', registered: true }
  }
}

export async function animDocToAssetOnDisk(id: string): Promise<{ ok: boolean; message: string }> {
  try {
    const result = await window.desktop.animDocToAsset(id)
    if (result.ok) places.set(id, { scope: 'asset', path: result.path ?? places.get(id)?.path ?? '' })
    return { ok: result.ok, message: result.ok ? '已存为资产，所有工程都能用了' : result.message }
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : '存为资产失败' }
  }
}

export async function deleteAnimDocOnDisk(id: string): Promise<{ ok: boolean; message: string }> {
  if (places.get(id)?.scope === 'asset') return { ok: false, message: '这是资产，软件里不能删除（到资产目录「手绘动画」里手动删）' }
  try {
    const result = await window.desktop.deleteAnimDoc(id)
    if (!result.ok) return { ok: false, message: result.message }
    unregisterAnimDoc(id)
    places.delete(id)
    useEditor.getState().bumpCustomAssets()
    return { ok: true, message: '已从工程缓存删除' }
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : '删除失败' }
  }
}
