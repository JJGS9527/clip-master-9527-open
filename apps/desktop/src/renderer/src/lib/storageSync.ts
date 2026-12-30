/**
 * 把「当前是哪个工程」同步给主进程，并在工程变了之后重载自定义资产。
 *
 * 主进程的所有生成物（出图、配乐、配音、分镜、抠像、定格…）都落在**当前工程缓存**里
 * （见 main/storage.ts），而当前工程只有渲染进程知道。这里订阅 `projectFilePath`：
 * 一变就推一次 `storageSetProject`。
 *
 * 自定义动效 / 贴纸 / 效果的文档一部分在工程缓存里，所以换工程之后要重载一遍，
 * 否则面板里还挂着上一个工程的自制动效、新工程引用的又画不出来。
 *
 * 另存为是特殊情况：工程目录变了，但还是同一个工程。旧缓存里的自定义文档要带过去
 * （工程里只存 id 引用），由 {@link markSaveTransition} 在保存前打个标记。
 */

import { projectDirFromFile } from './aiMatting'
import { loadCustomAssets, type CustomAssetLoad } from './customAssets'
import { loadCustomSkills } from './customSkills'
import { reportMissingPlugins } from './plugins'
import { useEditor } from '../store'
import { previewLog } from '@kb/preview-engine'

let installed = false
let lastPath: string | null | undefined
/** 下一次路径变化是「保存 / 另存为」造成的（同一个工程换了位置），要把自定义文档带过去 */
let carryNext = false
let chain: Promise<unknown> = Promise.resolve()

/** 工程切换会排队。依赖当前缓存目录的渲染和保存要等前面的切换完成。 */
export async function waitForProjectStorage(): Promise<void> {
  let pending: Promise<unknown>
  do {
    pending = chain
    await pending
  } while (chain !== pending)
}

/** 保存 / 另存为之前调：接下来的路径变化是同一个工程换目录。 */
export function markSaveTransition(): void {
  carryNext = true
}

async function apply(path: string | null, previous: string | null | undefined, carry: boolean): Promise<CustomAssetLoad | null> {
  const dir = projectDirFromFile(path) ?? null
  try {
    await window.desktop.storageSetProject(
      dir,
      carry && previous !== undefined ? { carryFrom: projectDirFromFile(previous) ?? null } : undefined
    )
  } catch (error) {
    previewLog.error('storage', '同步当前工程目录失败（生成物会落到未保存工程的缓存里）', error, { dir })
  }
  // 自定义技能在资产目录（和工程无关），但资产目录可能在设置里被换掉，跟着重读一遍很便宜
  void loadCustomSkills()
  // 换了工程目录才需要重载；首次同步也要装一次（启动时就是这条）
  const result = await loadCustomAssets()
  // 打开的工程用到了没装的插件：在状态栏说清楚缺了谁（等插件第一次加载完再查，不然会误报）
  void reportMissingPlugins()
  return result
}

/**
 * 装上订阅。首次调用会立即同步一次并装载自定义资产，返回首次装载的结果。
 * 之后路径每变一次重做一遍（串行，避免两次重载交错）。
 */
export function installStorageSync(onLoaded?: (result: CustomAssetLoad) => void): () => void {
  if (installed) return () => undefined
  installed = true
  const run = (path: string | null): void => {
    const previous = lastPath
    const carry = carryNext
    carryNext = false
    lastPath = path
    chain = chain
      .then(() => apply(path, previous, carry))
      .then((result) => {
        if (result) onLoaded?.(result)
      })
      .catch((error: unknown) => {
        // 链要续下去（下一次切工程照常同步），但失败本身不能吞：onLoaded 是渲染侧自己的回调，底层没人记它抛的错
        previewLog.error('storage', '同步「当前工程目录」到主进程失败，工程缓存可能还落在旧位置', error, { path })
      })
  }
  run(useEditor.getState().projectFilePath)
  const unsubscribe = useEditor.subscribe((state, prev) => {
    if (state.projectFilePath === prev.projectFilePath) return
    run(state.projectFilePath)
  })
  return () => {
    unsubscribe()
    installed = false
  }
}
