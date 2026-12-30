import type { Asset, Project } from '@kb/project-schema'
import type { ProxyProgress, ProxyRequestItem } from '../../../shared/proxyMedia'
import { useSettings } from '../store/settingsStore'
import { useEditor } from '../store'
import { desktopCall, uiAction, uiFail, uiWarn } from './uiLog'

/**
 * 预览代理的调度。
 *
 * 代理只影响预览取流：engine 里所有取源都收口在 `sourceUrlOf` 一个方法上，
 * 导出侧靠 `setUseOriginalSources(true)` 把它整体切到原始文件。
 * 抠像、画面定格这类「产出会进成品」的功能也一律读原始文件（产物是烧死的，事后救不回来）。
 * 这里做三件事：
 * 1. 决定哪些素材需要代理（只有视频）
 * 2. 交给主进程串行转码，把进度写进状态栏
 * 3. 完成后把代理路径回写到 store，引擎下一帧就会改用代理
 *
 * 刻意不 await：导入后用户马上就能拖片段，代理在后台补。没补上的素材照旧解原文件，
 * 只是拖动会慢一些，不会出错。
 *
 * 「代理文件还在不在」由主进程判断（它本来就要 existsSync 后决定复用还是重建），
 * 渲染进程不碰文件系统，所以打开旧工程时统一走 force 重新确认一遍就够了。
 */

/** 已经派过任务的素材，避免同一个素材被重复排队。 */
type Dispatch = {
  epoch: number
  path: string
  requestId: string
  height: number
  conformFps: number
}
const dispatched = new Map<string, Dispatch>()
let sequence = 0
let unsubscribe: (() => void) | null = null

function currentAsset(id: string, requestId?: string): Asset | undefined {
  const job = dispatched.get(id)
  if (!job || job.requestId !== requestId) return
  const { project, projectEpoch } = useEditor.getState()
  if (projectEpoch !== job.epoch) return
  const settings = useSettings.getState()
  if (!settings.proxy.enabled || settings.proxy.height !== job.height ||
    (settings.timeline.proxyConformFps ? project.fps : 0) !== job.conformFps) return
  return project.assets.find((a) => a.id === id && a.path === job.path)
}

function isProxyCandidate(asset: Asset): boolean {
  if (asset.kind !== 'video') return false
  if (!asset.path) return false
  // 带透明通道的不做代理：代理是不透明的 H.264，叠加层会变成一块黑底（预览引擎对它们也只解原文件）
  if (asset.alpha) return false
  // 复合片段的 path 是 kb-compound:<id>，不是真实文件
  if (asset.path.startsWith('kb-')) return false
  return true
}

/** 进度只订阅一次，写进状态栏。 */
function ensureProgressBridge(): void {
  if (unsubscribe) return
  unsubscribe = window.desktop.onProxyProgress((progress: ProxyProgress) => {
    if (!currentAsset(progress.assetId, progress.requestId)) return
    const { setStatus } = useEditor.getState()
    if (progress.phase === 'skipped' && progress.alpha) {
      /**
       * 源带透明通道（多半是旧版抠像产物，存档里漏了 alpha 标记）：当场补标记、清代理路径，
       * 引擎下一帧就改解原文件 —— 不等整批代理转完（可能还要好几分钟），抠像的透明区和描边马上回来。
       */
      useEditor.getState().setAssetProxies({}, [progress.assetId])
      return
    }
    if (progress.phase === 'encode') {
      setStatus(
        `正在生成预览代理（${progress.index}/${progress.total}）${progress.percent}% · ${progress.name}`
      )
      return
    }
    if (progress.phase === 'error') {
      // 单个失败不该打断整批，但要让用户知道这个素材的预览会慢
      uiWarn('proxy', '代理生成失败，该素材预览会继续解原文件', {
        素材: progress.name,
        原因: progress.message
      })
      setStatus(`代理生成失败：${progress.name} — ${progress.message}`)
      return
    }
    if (progress.phase === 'done' && progress.index === progress.total) {
      setStatus('预览代理已就绪')
    }
  })
}

/**
 * 给一批素材补齐代理。不抛异常：代理失败只是慢，不该影响导入流程。
 * force=true 时忽略「已经有 proxyPath / 已经派过」，重新向主进程确认一遍
 * （打开旧工程用，能顺带修掉指向已删缓存的死路径）。
 */
export async function ensureProxiesFor(assets: Asset[], options?: { force?: boolean }): Promise<number> {
  const force = Boolean(options?.force)
  const { proxy, timeline } = useSettings.getState()
  const { project, projectEpoch } = useEditor.getState()
  const sources = new Map(project.assets.map((a) => [a.id, a]))
  assets = assets.flatMap((asset) => {
    const current = sources.get(asset.id)
    return current && current.path === asset.path ? [current] : []
  })
  /**
   * 已经标了透明通道、却还挂着代理路径的素材（标记是后补的）：把路径清掉。
   * 引擎对 alpha 素材本来就只解原文件，这一步只是别让存档里留一条永远不会用、指向不透明代理的路径。
   */
  const staleAlpha = assets.filter((asset) => asset.alpha && asset.proxyPath)
  if (staleAlpha.length) {
    useEditor.getState().setAssetProxies(Object.fromEntries(staleAlpha.map((asset) => [asset.id, ''])))
  }
  const candidates = assets.filter(isProxyCandidate)
  if (!proxy.enabled) {
    if (candidates.length) {
      uiAction('proxy', '代理已关闭，跳过生成', {
        待处理视频数: candidates.length,
        提示: '设置 → 代理素材 里可以开启；关闭时高分辨率素材拖动会明显更慢'
      })
    }
    return 0
  }
  const conformFps = timeline.proxyConformFps ? project.fps : 0
  const pending = candidates.filter((asset) => {
    if (force) return true
    if (asset.proxyPath) return false
    const last = dispatched.get(asset.id)
    return !last || last.epoch !== projectEpoch || last.path !== asset.path ||
      last.height !== proxy.height || last.conformFps !== conformFps
  })
  if (!pending.length) return 0
  const requestId = String(++sequence)
  for (const asset of pending) {
    dispatched.set(asset.id, { epoch: projectEpoch, requestId, path: asset.path, height: proxy.height, conformFps })
  }
  const items: ProxyRequestItem[] = pending
    .map((asset) => ({
      assetId: asset.id,
      path: asset.path,
      kind: asset.kind,
      height: asset.height,
      width: asset.width
    }))
    /**
     * 可能带透明通道的容器（webm / mov / mkv）排最前：主进程对它们只是探测一下，
     * 认出透明素材就能马上改回解原文件，不用排在几个大文件的转码后面等。
     * sort 是稳定的，其余素材保持原来的顺序。
     */
    .sort((a, b) => Number(/\.(mp4|m4v)$/i.test(a.path)) - Number(/\.(mp4|m4v)$/i.test(b.path)))
  // 帧率 conform 是可选的（设置 → 时间线 → 素材处理），开了就把代理也转成时间线帧率
  uiAction('proxy', '开始生成预览代理', {
    素材数: items.length,
    目标高度: proxy.height,
    帧率conform: conformFps ? `${conformFps}fps` : '保持源帧率',
    强制重新确认: force,
    素材: pending.slice(0, 8).map((asset) => asset.name)
  })
  ensureProgressBridge()

  try {
    const result = await desktopCall('proxy', 'ensureProxies', () =>
      window.desktop.ensureProxies({ requestId, items, height: proxy.height, conformFps })
    )
    // 把结果整理成回写表。skipped/failed 也要回写空串，
    // 目的是清掉存档里指向已删缓存文件的死路径 —— 那种路径比没有代理更糟（预览直接 404 黑屏）。
    const map: Record<string, string> = {}
    const alphaIds: string[] = []
    for (const item of result.items) {
      const current = currentAsset(item.assetId, requestId)
      if (!current) continue
      if (item.alpha) alphaIds.push(item.assetId)
      else if (item.proxyPath && !current.alpha) map[item.assetId] = item.proxyPath
      else if (current?.proxyPath) map[item.assetId] = ''
      if (item.state === 'failed' || (item.state === 'skipped' && item.message === '已取消')) {
        dispatched.delete(item.assetId)
      }
    }
    // 进度回调里已经补过一次透明标记；这里再兜一次（进度消息丢了 / 窗口刚刷新时也能纠正过来）
    if (Object.keys(map).length || alphaIds.length) useEditor.getState().setAssetProxies(map, alphaIds)
    uiAction('proxy', '代理生成结束', {
      复用: result.reused,
      新建: result.built,
      跳过: result.skipped,
      失败: result.failed,
      已回写: Object.keys(map).length,
      ...(result.failed
        ? { 注意: '失败的素材预览仍解原文件，拖动会明显更慢，原因见主进程日志的 proxy 分类' }
        : {})
    })
    return items.length
  } catch (error) {
    // 整批失败（主进程没起来 / 通道没注册）：把标记放出来，下次导入还能再试
    const active = pending.some((asset) => currentAsset(asset.id, requestId))
    for (const asset of pending) {
      if (dispatched.get(asset.id)?.requestId === requestId) dispatched.delete(asset.id)
    }
    const message = uiFail('proxy', '预览代理生成失败', error, { 素材数: items.length })
    if (active) useEditor.getState().setStatus(message)
    return 0
  }
}

/** 打开工程后补齐/校正代理。 */
export async function backfillProxies(project: Project): Promise<void> {
  resetProxyDispatch()
  await ensureProxiesFor(project.assets, { force: true })
}

let settingsWatchInstalled = false

/**
 * 由 App 挂载时调一次：设置里「启用代理」从关到开、换了档位、或者改了「代理帧率转成时间线帧率」，
 * 就给当前工程按新口径补一遍代理（后台排队，转完自动换用）。返回清理函数。
 *
 * 原来代理只在导入 / 打开工程 / 重新链接时排队：在设置里把代理打开，当前工程一个素材都不会转，
 * 要关掉工程再打开才开始生成（日志里开启和第一次生成之间隔了 6 分钟，这段时间的预览全在解 4K 原片）；
 * 换档位同理，素材上记着的还是旧档位的代理。
 */
export function installProxySettingsWatch(): () => void {
  if (settingsWatchInstalled) return () => undefined
  settingsWatchInstalled = true
  const unsubscribe = useSettings.subscribe((state, prev) => {
    if (state.proxy === prev.proxy && state.timeline.proxyConformFps === prev.timeline.proxyConformFps) return
    if (!state.proxy.enabled) {
      if (prev.proxy.enabled) {
        resetProxyDispatch()
        void window.desktop.cancelProxies().catch(() => false)
      }
      return
    }
    const turnedOn = !prev.proxy.enabled
    const heightChanged = state.proxy.height !== prev.proxy.height
    const conformChanged = state.timeline.proxyConformFps !== prev.timeline.proxyConformFps
    if (!turnedOn && !heightChanged && !conformChanged) return
    uiAction('proxy', '代理设置变了，给当前工程按新口径补生成代理', {
      开启代理: turnedOn || undefined,
      档位: heightChanged ? `${prev.proxy.height}p → ${state.proxy.height}p` : undefined,
      帧率转换: conformChanged ? state.timeline.proxyConformFps : undefined
    })
    // 换口径前排着的旧任务没用了（转出来的是旧档位）；正在转的那一个由 ffmpeg 跑完
    if (heightChanged || conformChanged) void window.desktop.cancelProxies().catch(() => false)
    void backfillProxies(useEditor.getState().project)
  })
  return () => {
    unsubscribe()
    settingsWatchInstalled = false
  }
}

/** 换工程时清掉派发记录，否则新工程里的素材会被误判为「已经排过」。 */
export function resetProxyDispatch(): void {
  if (!dispatched.size) return
  uiAction('proxy', '重置代理派发记录', { 原有记录数: dispatched.size })
  dispatched.clear()
}
