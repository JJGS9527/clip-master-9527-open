/**
 * 把磁盘上的自定义动效 / 贴纸 / 效果装进资产库。
 *
 * 自定义文档一份一个 json，分两处（见 `main/motionDocFiles.ts`）：
 * - **资产**：所有工程都能用，软件里删不掉；
 * - **当前工程缓存**：只属于这个工程，清缓存会一起清掉。
 * 内存里则是 preview-engine 的注册表。这个模块是两者之间的搬运，
 * 并且记住每份文档「在哪」，面板上的「保存为资产 / 删除」要靠它判断能不能做。
 *
 * ## 为什么校验放在这一侧
 *
 * schema 是 zod 写的，住在 preview-engine（渲染进程的包）。主进程读文件时只确认
 * 「是合法 JSON」，内容层面的判定全在这里由 `loadMotionDocs` 做 ——
 * 两处各写一份校验会慢慢走偏，而这一处是无论如何都省不掉的。
 */

import { loadEffectDocs, loadMotionDocs, previewLog, unregisterEffectDoc, unregisterMotionDoc } from '@kb/preview-engine'
import type { DocCategory } from '../../../shared/storage'
import { useEditor } from '../store'
import { loadAnimDocsFromDisk } from './animDocs'
import { pluginContentDocs, setPluginDocsReloader } from './plugins'

/** asset = 资产目录；cache = 当前工程缓存；plugin = 第三方插件提供（只读，到「设置 → 插件」里停用或卸载） */
export type CustomDocScope = 'asset' | 'cache' | 'plugin'

/** 面板角标上的字 */
export function customDocScopeLabel(scope: CustomDocScope | undefined): string {
  return scope === 'asset' ? '资产' : scope === 'plugin' ? '插件' : '缓存'
}

export type CustomDocInfo = {
  scope: CustomDocScope
  category: DocCategory
  path: string
}

/** id → 这份文档存在哪。面板靠它显示「资产」角标、决定能不能删。 */
const docInfo = new Map<string, CustomDocInfo>()
/** id → 文档原文。注册表里只有包好的 draw 闭包，想把一份已存的动效载回设计器编辑就得靠这份原文 */
const docJson = new Map<string, string>()

export function customDocInfo(id: string): CustomDocInfo | null {
  return docInfo.get(id) ?? null
}

export function customDocJson(id: string): string | null {
  return docJson.get(id) ?? null
}

/** 保存之后更新位置信息与原文（不重读磁盘）。 */
export function noteCustomDoc(id: string, info: CustomDocInfo, json?: string): void {
  docInfo.set(id, info)
  if (json !== undefined) docJson.set(id, json)
}

export type CustomAssetLoad = {
  motions: number
  stickers: number
  effects: number
  /** 其中有多少是资产 */
  assets: number
  /** 坏掉的那几份：跳过了，但要让用户知道是哪个文件、为什么 */
  failed: Array<{ id?: string; message: string; issues: string[] }>
}

export async function loadCustomAssets(): Promise<CustomAssetLoad> {
  const started = performance.now()
  let files: Awaited<ReturnType<typeof window.desktop.listMotionDocs>> = []
  try {
    files = await window.desktop.listMotionDocs()
  } catch (error) {
    // 读不到目录不该拦住启动：内置资产照常可用，只是自制的这次不出现
    previewLog.error('motion', '读取自定义文档目录失败，本次不加载自制资产', error)
    /**
     * 版本号照样要敲：插件重载走的是这里（plugins.ts 先换掉插件效果 / 转场注册表，再调本函数），
     * 提前返回不敲的话，面板上还列着已卸载的插件效果、缺着新装的。
     */
    useEditor.getState().bumpCustomAssets()
    return { motions: 0, stickers: 0, effects: 0, assets: 0, failed: [] }
  }
  docInfo.clear()
  docJson.clear()
  const motionDocs: unknown[] = []
  const effectDocs: unknown[] = []
  const broken: CustomAssetLoad['failed'] = []
  for (const file of files) {
    try {
      const parsed = JSON.parse(file.json) as unknown
      if (file.category === 'effect') effectDocs.push(parsed)
      else motionDocs.push(parsed)
      docInfo.set(file.id, { scope: file.scope, category: file.category, path: file.path })
      docJson.set(file.id, file.json)
    } catch (error) {
      // 主进程读的时候已经 JSON.parse 过一遍，走到这里说明文件在两次读之间被改坏了
      broken.push({ id: file.id, message: error instanceof Error ? error.message : 'JSON 解析失败', issues: [] })
    }
  }
  // 插件提供的文档（id 已带插件前缀，不会和自制的撞车），和自制资产一起整批装载
  for (const item of pluginContentDocs()) {
    if (item.category === 'effect') effectDocs.push(item.doc)
    else motionDocs.push(item.doc)
    docInfo.set(item.id, { scope: 'plugin', category: item.category, path: item.path })
    docJson.set(item.id, item.json)
  }
  /**
   * 注册表整批替换（motion / sticker 由 loadMotionDocs 管、效果由 loadEffectDocs 管）。
   * 换工程时上一个工程缓存里的自制资产要从面板里消失，所以哪怕这次一份都没有也要调一遍。
   */
  const motionResult = loadMotionDocs(motionDocs)
  const effectResult = loadEffectDocs(effectDocs)
  // 手绘动画单独一张注册表、单独一个目录（几 MB 一份，不和动效文档挤一个口子）
  const animResult = await loadAnimDocsFromDisk()
  const failed = [
    ...broken,
    ...motionResult.failed.map((item) => ({ id: item.id, message: item.message, issues: item.issues })),
    ...effectResult.failed.map((item) => ({ id: item.id, message: item.message, issues: item.issues }))
  ]
  // 只要装进去了就得敲版本号，否则面板的列表是 useMemo 算的、不会重新算
  useEditor.getState().bumpCustomAssets()
  const assets = files.filter((item) => item.scope === 'asset').length
  previewLog.log('motion', failed.length ? 'warn' : 'info', '已装载自定义资产', {
    动效: motionResult.motions,
    贴纸: motionResult.stickers,
    效果: effectResult.loaded,
    手绘动画: animResult.loaded,
    其中资产: assets,
    失败: failed.length,
    ms: Math.round(performance.now() - started)
  })
  for (const item of failed) {
    previewLog.log('motion', 'warn', `这份自定义资产没能装载：${item.id ?? '(无 id)'}`, {
      原因: item.message,
      明细: item.issues.slice(0, 5)
    })
  }
  return {
    motions: motionResult.motions,
    stickers: motionResult.stickers,
    effects: effectResult.loaded,
    assets,
    failed
  }
}

/** 工程里有多少片段引用了这个自定义 id（删之前要提醒）。 */
export function customDocUsage(id: string): number {
  const project = useEditor.getState().project
  const paths = new Set([`kb-motion:${id}`, `kb-sticker:${id}`, `kb-effect:${id}`])
  const assetIds = new Set(project.assets.filter((asset) => paths.has(asset.path)).map((asset) => asset.id))
  let count = 0
  for (const timeline of project.timelines) {
    for (const clip of timeline.clips) {
      if (
        assetIds.has(clip.assetId) ||
        clip.motion?.id === id ||
        clip.sticker?.id === id ||
        clip.effect?.id === id
      ) {
        count += 1
      }
    }
  }
  return count
}

/** 把工程缓存里的一份自定义文档保存为资产。 */
export async function saveCustomDocAsAsset(id: string): Promise<{ ok: boolean; message: string }> {
  const info = docInfo.get(id)
  if (info?.scope === 'asset') return { ok: true, message: '已经是资产了' }
  if (info?.scope === 'plugin') return { ok: false, message: '这是插件提供的，装着插件的电脑上所有工程都能用，不用另存为资产' }
  try {
    const result = await window.desktop.motionDocToAsset(id)
    if (result.ok) {
      docInfo.set(id, { scope: 'asset', category: info?.category ?? 'motion', path: result.path ?? info?.path ?? '' })
      useEditor.getState().bumpCustomAssets()
    }
    return { ok: result.ok, message: result.ok ? '已保存为资产，所有工程都能用了' : result.message }
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : '保存为资产失败' }
  }
}

/**
 * 删掉一份自定义文档 —— **只限工程缓存里的**。资产在软件里删不掉（主进程也会拒绝）。
 */
export async function deleteCustomDoc(id: string): Promise<{ ok: boolean; message: string }> {
  const info = docInfo.get(id)
  if (info?.scope === 'asset') {
    return { ok: false, message: '这是资产，软件里不能删除。要删请到资产目录里手动删除对应的 json' }
  }
  if (info?.scope === 'plugin') {
    return { ok: false, message: '这是插件提供的，到「设置 → 插件」里停用或卸载插件' }
  }
  try {
    const result = await window.desktop.deleteMotionDoc(id)
    if (!result.ok) return { ok: false, message: result.message }
    if (info?.category === 'effect') unregisterEffectDoc(id)
    else unregisterMotionDoc(id)
    docInfo.delete(id)
    docJson.delete(id)
    useEditor.getState().bumpCustomAssets()
    return { ok: true, message: '已从工程缓存删除' }
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : '删除失败' }
  }
}

/** 在文件管理器里打开这份文档所在的分类目录。 */
export async function revealCustomDoc(id: string): Promise<void> {
  const info = docInfo.get(id)
  // 插件文档在插件的安装目录里，不归「缓存与资产」管：打开插件目录
  if (info?.scope === 'plugin') {
    await window.desktop.pluginsOpenDir().catch(() => undefined)
    return
  }
  await window.desktop.storageOpen(info?.scope ?? 'cache', info?.category ?? 'motion').catch(() => undefined)
}

// 插件重载后要把插件文档和自制资产一起重新装一遍（plugins.ts 不直接 import 这里，免得成环）
setPluginDocsReloader(() => loadCustomAssets())
