import { fontDiagnostics, fontLicenseReport, previewLog } from '@kb/preview-engine'
import { PROJECT_EXT, type Project } from '@kb/project-schema'
import { create } from 'zustand'
import {
  PROJECT_COVER_KEY,
  PROJECT_SESSION_KEY,
  type AutosaveEntry,
  type MissingAsset,
  type OpenProjectResult,
  type ProjectSaveResult,
  type RecentProject
} from '../../../shared/projectFile'
import { rewriteMediaPaths } from '../../../shared/projectMediaPaths'
import { useEditor, visibleEditorState } from '../store'
import { savedCoverVariants, useCover } from '../store/coverStore'
import { AUTO_COVER_RATIOS, useSettings } from '../store/settingsStore'
import type { CoverSpec } from './coverDraw'
import { coverIsDesigned } from './coverExport'
import { historyDiagnostics, markHistory, onHistoryRebase, resetHistory, skipNextHistory } from './history'
import { consumeSkipNextDirty, skipNextDirty } from './projectDirtyFlag'
import { isPreEditSwapping } from './preEdit/preEditFlag'
import { captureSession, restoreSession, sessionRevision, sessionSaved, subscribeSession } from './projectSession'
import { backfillProxies, resetProxyDispatch } from './proxyQueue'
import { markSaveTransition, waitForProjectStorage } from './storageSync'
import {
  desktopCall,
  registerDiagnosticsSection,
  uiAction,
  uiFail,
  unregisterDiagnosticsSection
} from './uiLog'

/**
 * 工程文件的门面：保存 / 打开 / 新建 / 脏标记 / 自动保存都走这里。
 *
 * 为什么要收口到一个模块：这套逻辑原来散在 App.tsx 的快捷键处理和菜单回调里，
 * 各自 `window.desktop.saveProject(...)` 一遍，于是
 * - 「保存」实际上只有「另存为」（每次都弹对话框，`projectFilePath` 存了没人用）；
 * - 没有任何地方知道「工程改过了没有」，Ctrl+N、打开、关窗口都能静默丢掉一整天的编辑；
 * - 打开工程的两条路径（快捷键 / 菜单）各写了一份，只有一条记了日志。
 *
 * 现在所有入口都调这里的函数，脏标记由 store 订阅自动维护。
 */

type ProjectFileState = {
  /** 工程有未保存的修改 */
  dirty: boolean
  /** 最后一次成功保存的时间（毫秒时间戳），0 = 本次会话还没保存过 */
  savedAt: number
  /** 正在写盘（Ctrl+S 连按时用它挡住重入） */
  saving: boolean
  /** 最后一次自动保存草稿的时间 */
  autosavedAt: number
  recent: RecentProject[]
  autosaves: AutosaveEntry[]
  /**
   * 当前工程里文件已经不在的素材。
   *
   * 打开工程时主进程会先自动重链一轮，这里放的是**仍然**找不到的那些。
   * 界面靠它显示「N 个素材找不到」和「定位素材…」入口 —— 在这之前失链
   * 完全没有提示，用户只能看到预览一片黑。
   */
  missingAssets: MissingAsset[]
}

export const useProjectFile = create<ProjectFileState>(() => ({
  dirty: false,
  savedAt: 0,
  saving: false,
  autosavedAt: 0,
  recent: [],
  autosaves: [],
  missingAssets: []
}))

/**
 * 最后一次「落盘时的那个 project 对象引用」。
 *
 * 用引用比较而不是布尔开关来判断脏状态，好处是**撤销回到保存点会自动变回未修改** ——
 * 所有 action 都是不可变更新，所以只要 `project === savedRef` 就一定是同一份数据。
 */
let savedRef: Project | null = null

// ---------------------------------------------------------------------------
// 封面随工程保存
// ---------------------------------------------------------------------------

/**
 * 封面窗口里设计的封面属于这个工程：随工程存盘、打开时还原、新建时清空。
 *
 * 以前封面只活在内存里 —— 重启就没了，换一个工程还会带着上一个工程的封面，
 * 「导出视频时一并导出封面」也就可能导出一张别的工程的封面。
 *
 * 存法是存档根上的信封键（见 shared/projectFile.ts 的 PROJECT_COVER_KEY），不动 ProjectSchema。
 */
type CoverSnap = {
  aspect: string
  bgColor: string
  bgSrc: string
  bgDataUrl: string
  bgFit: string
  layers: unknown
  prompt: string
  /** 封面的比例版本（自动封面做的 4:3 / 3:4…），整份不可变替换，比引用就够 */
  variants: unknown
}

function coverSnap(): CoverSnap {
  const state = useCover.getState()
  return {
    aspect: state.aspect,
    bgColor: state.bgColor,
    bgSrc: state.bgSrc,
    bgDataUrl: state.bgDataUrl,
    bgFit: state.bgFit,
    layers: state.layers,
    prompt: state.prompt,
    variants: state.variants
  }
}

function sameCover(a: CoverSnap | null, b: CoverSnap): boolean {
  return (
    Boolean(a) &&
    a?.aspect === b.aspect &&
    a.bgColor === b.bgColor &&
    a.bgSrc === b.bgSrc &&
    a.bgDataUrl === b.bgDataUrl &&
    a.bgFit === b.bgFit &&
    a.prompt === b.prompt &&
    a.variants === b.variants &&
    // 所有改动都是不可变更新：图层数组引用没变 = 图层没改
    a.layers === b.layers
  )
}

/** 最后一次落盘 / 打开时的封面状态（和 savedRef 同一个用途） */
let savedCover: CoverSnap | null = null
/** 换工程时整份替换封面：这一下不算用户改动 */
let suppressCoverDirty = false

/**
 * 最后一次落盘 / 打开时工作区状态的修订号（见 projectSession.ts）。
 * 对话、计划、查过的资料也随工程保存了：只聊了天没动时间线，同样算「有未保存修改」。
 */
let savedSessionRev = 0

/** 工程、封面或工作区状态有没有改过（相对最后一次落盘 / 打开） */
function isDirtyNow(): boolean {
  return useEditor.getState().project !== savedRef || !sameCover(savedCover, coverSnap()) || sessionRevision() !== savedSessionRev
}

/**
 * 封面值不值得写进存档：设计过（有图层 / 底图），或者至少改过比例 / 底色。
 * 和脏标记同一个口径 —— 只改了底色也会出现「未保存」，那保存时就得真的存下来。
 */
function coverWorthSaving(spec: CoverSpec): boolean {
  return (
    spec.layers.length > 0 || // Keep drafts with hidden layers editable.
    coverIsDesigned(spec) ||
    Boolean(spec.variants && Object.keys(spec.variants).length) ||
    spec.aspect !== 'auto' ||
    spec.bgColor.toLowerCase() !== '#1b2130' ||
    Boolean(spec.prompt?.trim())
  )
}

/**
 * 保存时发给主进程的工程：封面值得存就把配方挂在根上，工作区状态（对话、计划、查过的资料…）也挂上，一起写出去。
 * 正式保存和自动保存草稿走同一份：草稿恢复时对话一样回来。
 */
function withEnvelopes(project: Project): Project {
  // 比例版本挂在封面配方里一起存（spec() 不带它：存模板、套用都只要当前这一张）
  const variants = savedCoverVariants(useCover.getState().variants)
  const spec: CoverSpec = { ...useCover.getState().spec(), ...(Object.keys(variants).length ? { variants } : {}) }
  const session = captureSession()
  if (!coverWorthSaving(spec) && !session) return project
  return Object.assign(
    {},
    project,
    coverWorthSaving(spec) ? { [PROJECT_COVER_KEY]: spec } : {},
    session ? { [PROJECT_SESSION_KEY]: session } : {}
  ) as Project
}

/**
 * 主进程保存时把软件生成 / 下载的素材收进了工程文件夹（mediaPaths：旧路径 → 新路径，见 main/projectMedia.ts）。
 *
 * 内存里的工程同步改过去（不进撤销、不算改动：画面一帧都没变）。不改的话下次保存又按旧路径写回去，
 * 等于白收。返回「已保存」基准该用的那份工程：写盘期间工程没被改过，基准就挪到改好路径的这份上；
 * 改过的话基准留在写出去的那份上（照样是脏的）。
 */
function adoptMediaPaths(saved: Project, moved: Record<string, string> | undefined): Project {
  if (!moved || !Object.keys(moved).length) return saved
  // 画布节点上的图 / 视频也跟着指过去（画布随工程存，见 projectSessionParts 的 canvas 部分）。动态 import：避免和画布 store 互相引用成环
  const epoch = visibleEditorState().projectEpoch
  void import('../store/canvasStore')
    .then(({ useCanvas }) => { if (epoch === visibleEditorState().projectEpoch) useCanvas.getState().adoptMovedPaths(moved) })
    .catch((error: unknown) => previewLog.error('project', '画布节点改指新路径失败', error))
  const current = useEditor.getState().project
  const next = rewriteMediaPaths(current, moved)
  if (next === current) return saved
  skipNextHistory()
  skipNextDirty()
  useEditor.setState({ project: next })
  previewLog.info('project', '素材已收进工程文件夹，内存里的路径改指向新位置', { 数量: Object.keys(moved).length })
  return current === saved ? next : saved
}

/** 保存结果里「收进工程文件夹」那部分的一句话（状态栏用） */
function mediaNote(result: ProjectSaveResult): string {
  const parts: string[] = []
  if (result.mediaCopied) {
    parts.push(`把 ${result.mediaCopied} 个素材（${((result.mediaBytes ?? 0) / 1048576).toFixed(1)} MB）收进了工程文件夹`)
  }
  if (result.sourceWarnings?.length) parts.push('有 ' + result.sourceWarnings.length + ' 项可编辑源码未带入工程，已保留原画面。' + result.sourceWarnings.slice(0, 3).join('、'))
  if (result.mediaFailed) parts.push(`${result.mediaFailed} 个素材没收进去（仍引用原位置，详见日志）`)
  return parts.length ? `；${parts.join('；')}` : ''
}

/**
 * 主进程保存时把封面图带进了这个工程的缓存（coverPaths：旧路径 → 新路径）：改内存里的封面，
 * 并把「已保存」的封面基准挪到改好的那份上 —— 画面没变，不该因此变成「未保存」。
 * 写盘期间封面又被改过的话，基准留在写出去的那份上（照样是脏的）。
 */
function adoptCoverPaths(moved: Record<string, string> | undefined, written: CoverSnap): CoverSnap {
  if (!moved || !Object.keys(moved).length) return written
  const untouched = sameCover(written, coverSnap())
  suppressCoverDirty = true
  try {
    useCover.getState().relinkImages(moved)
  } finally {
    suppressCoverDirty = false
  }
  previewLog.info('project', '封面图已带进工程缓存，内存里的封面改指向新位置', { 数量: Object.keys(moved).length })
  return untouched ? coverSnap() : written
}

/** 存档里读出来的封面：文件可能被手改过，结构不对就当没有 */
function parseCoverSpec(raw: unknown): CoverSpec | null {
  if (!raw || typeof raw !== 'object') return null
  const record = raw as Record<string, unknown>
  if (!Array.isArray(record.layers)) return null
  const layers = record.layers.filter(
    (layer): layer is CoverSpec['layers'][number] =>
      Boolean(layer) && typeof layer === 'object' && typeof (layer as { kind?: unknown }).kind === 'string'
  )
  return {
    aspect: typeof record.aspect === 'string' ? record.aspect : 'auto',
    bgColor: typeof record.bgColor === 'string' ? record.bgColor : '#1b2130',
    ...(typeof record.bgSrc === 'string' && record.bgSrc ? { bgSrc: record.bgSrc } : {}),
    ...(typeof record.bgDataUrl === 'string' && record.bgDataUrl ? { bgDataUrl: record.bgDataUrl } : {}),
    bgFit: record.bgFit === 'contain' ? 'contain' : 'cover',
    layers,
    ...(typeof record.prompt === 'string' && record.prompt ? { prompt: record.prompt } : {}),
    ...parseCoverVariants(record.variants)
  }
}

/** 比例版本：只认四种预设比例，每份按同样的规则校验（版本里不再嵌套版本） */
function parseCoverVariants(raw: unknown): Pick<CoverSpec, 'variants'> {
  if (!raw || typeof raw !== 'object') return {}
  const out: NonNullable<CoverSpec['variants']> = {}
  for (const ratio of AUTO_COVER_RATIOS) {
    const one = parseCoverSpec((raw as Record<string, unknown>)[ratio])
    if (one) out[ratio] = { ...one, variants: undefined }
  }
  return Object.keys(out).length ? { variants: out } : {}
}

/** 整份替换封面（不记撤销、不算改动），并把「已保存」的基准挪过来 */
function replaceCover(spec: CoverSpec | null): void {
  suppressCoverDirty = true
  try {
    useCover.getState().resetFor(spec)
  } finally {
    suppressCoverDirty = false
  }
  savedCover = coverSnap()
}

/**
 * 打开工程时换成它自己的封面（没有就是空封面），同步完成。
 *
 * 封面图片的 kb-media 放行由主进程在读存档时顺手做了（projectFiles.readProjectFile），
 * 所以这里不用等 IPC —— 以前异步还原会晚于「恢复草稿后标脏」，把脏标记冲掉。
 */
function restoreProjectCover(raw: unknown): void {
  const spec = parseCoverSpec(raw)
  replaceCover(spec)
  if (spec) {
    previewLog.info('project', '已还原工程里的封面', { 图层数: spec.layers.length, 有底图: Boolean(spec.bgSrc || spec.bgDataUrl) })
  }
}

export async function syncDirtyToMain(): Promise<boolean> {
  const { dirty } = useProjectFile.getState()
  const state = useEditor.getState()
  // 关窗口的拦截点在主进程，它读不到渲染进程的 store，所以脏状态必须主动推过去
  return (await window.desktop
    ?.setProjectDirty({
      dirty,
      name: state.project.name,
      hasPath: Boolean(state.projectFilePath)
    })
    .catch((error: unknown) => {
      // 主进程不知道工程脏了 = 关窗口时不会拦「未保存的修改」。底层 preload 已记失败，这里补上后果
      previewLog.warnOnce('dirty-sync-failed', 'project', '「有未保存修改」没同步到主进程，关窗口时可能不会提示保存', {
        dirty,
        detail: error instanceof Error ? error.message : String(error)
      })
      return false
    })) ?? false
}

function setDirty(dirty: boolean): void {
  if (useProjectFile.getState().dirty === dirty) return
  useProjectFile.setState({ dirty })
  syncDirtyToMain()
}

/**
 * 保存成功后把「已保存」的基准挪到刚落盘的那份工程上。
 *
 * `dirty` 不能无条件写 false：几十 MB 的工程写盘要几秒，这期间用户完全可能又改了
 * 几刀。把那些改动判成「已保存」的后果是静默丢数据 —— 关窗口不会拦，
 * 自动保存也会因为 `!dirty` 而跳过。所以拿**当前**工程和刚写出去的那份比一下。
 */
function markSaved(project: Project, cover: CoverSnap, sessionRev: number, path: string, savedAt: number): void {
  savedRef = project
  savedCover = cover
  // 写盘期间又聊了几句的话，修订号已经往前走了，照样是脏的
  savedSessionRev = sessionRev
  /**
   * 另存为 / 首次保存 = 同一个工程换了目录：工程缓存里的自定义文档要带到新目录去
   * （工程只存动效 id 引用）。只有路径真的变了才打标记，否则标记会留到下一次
   * 打开别的工程时被误用。
   */
  if (useEditor.getState().projectFilePath !== path) markSaveTransition()
  useEditor.getState().setProjectFilePath(path)
  // 对话的本机工作副本记到这个工程名下（另存为换了路径也跟过去），见 agentStore.markProjectSaved
  sessionSaved(path)
  // 写盘期间工程或封面又改过的话仍然是脏的
  const stillDirty = isDirtyNow()
  useProjectFile.setState({ savedAt, dirty: stillDirty })
  if (stillDirty) {
    previewLog.info('project', '保存期间工程又被改过，仍标记为有未保存修改', { path })
  }
  syncDirtyToMain()
}

/**
 * 打开/新建工程后重置基准。
 *
 * 新建的空工程没有落盘路径，但它也不该一上来就是「有未保存修改」——
 * 否则用户什么都没做就会被关闭确认拦一下。
 */
function markPristine(project: Project): void {
  savedRef = project
  savedCover = coverSnap()
  savedSessionRev = sessionRevision()
  useProjectFile.setState({ dirty: false })
  syncDirtyToMain()
}

// ---------------------------------------------------------------------------
// 保存
// ---------------------------------------------------------------------------

/**
 * 等当前那次写盘结束，返回「结束后是否已经是干净的」。
 *
 * 用在「保存请求撞上正在进行的保存」这种情况：不能简单当成失败（会让关窗口
 * 静默取消），也不能重入写盘（两个写盘任务只会互相拖慢）。
 */
// 已开始的文件写入属于发起它的工程。切换工程后不能用旧回执修改新工程路径、素材或脏标记。
async function canApplyReceipt(epoch: number): Promise<boolean> {
  while (isPreEditSwapping() && visibleEditorState().projectEpoch === epoch) {
    await new Promise(resolve => setTimeout(resolve, 40))
  }
  return visibleEditorState().projectEpoch === epoch
}

async function waitForSaveIdle(timeoutMs = 60_000): Promise<boolean> {
  const epoch = visibleEditorState().projectEpoch
  const startedAt = Date.now()
  while (useProjectFile.getState().saving && Date.now() - startedAt < timeoutMs) {
    await new Promise((resolve) => setTimeout(resolve, 100))
  }
  const state = useProjectFile.getState()
  if (state.saving) {
    previewLog.warn('project', '等待进行中的保存超时', { 等待秒: Math.round(timeoutMs / 1000) })
    return false
  }
  // 写盘期间又改过的话这里仍然是脏的，那就再存一次（递归只会发生一次，saving 已经为 false）
  if (epoch !== visibleEditorState().projectEpoch) return false
  if (state.dirty) return saveProject()
  return true
}

/** 有路径就静默写回，没路径才弹另存为。这才是「保存」该有的行为。 */
export async function saveProject(): Promise<boolean> {
  const state = visibleEditorState()
  const path = state.projectFilePath
  if (useProjectFile.getState().saving) {
    /**
     * 已经在写盘：等它写完，把那次的结果当成本次的结果。
     *
     * 早期这里直接 `return false`，而「关窗口前保存」把 false 当成「保存失败/取消」——
     * 于是在自动保存或上一次 Ctrl+S 还没写完时点 ×，窗口不会关、界面也没有任何变化，
     * 就是典型的「点了 × 没反应」。
     */
    previewLog.info('project', '保存已在进行中，等它完成', {})
    return waitForSaveIdle()
  }
  if (!path) return saveProjectAs()
  return writeProjectTo(path, '保存工程')
}

/** 静默写到给定路径（不弹框）。保存 / 指定路径保存共用这一份，写完 projectFilePath 指向它 */
async function writeProjectTo(path: string, label: string): Promise<boolean> {
  const state = visibleEditorState()
  uiAction('project', label, { path, 脏: useProjectFile.getState().dirty })
  useProjectFile.setState({ saving: true })
  try {
    const project = state.project
    const cover = coverSnap()
    const sessionRev = sessionRevision()
    const payload = withEnvelopes(project)
    await waitForProjectStorage()
    if (state.projectEpoch !== visibleEditorState().projectEpoch) return false
    const result = await desktopCall('project', 'saveProjectTo', () =>
      window.desktop.saveProjectTo(payload, path)
    )
    if (!await canApplyReceipt(state.projectEpoch)) return false
    if ('reason' in result) {
      useEditor.getState().setStatus(result.message)
      return false
    }
    // 基准用原来那个 project 引用（不是带封面的副本）：脏标记是按引用比较的；素材收进工程后换成改好路径的那份
    const saved = adoptMediaPaths(project, result.mediaPaths)
    markSaved(saved, adoptCoverPaths(result.coverPaths, cover), sessionRev, result.path, Date.parse(result.savedAt) || Date.now())
    useEditor.getState().setStatus(`已保存 ${result.path}（${(result.bytes / 1024).toFixed(0)} KB）${mediaNote(result)}`)
    void refreshRecent()
    return true
  } catch (error) {
    useEditor.getState().setStatus(uiFail('project', '保存工程失败', error, { path }))
    return false
  } finally {
    useProjectFile.setState({ saving: false })
  }
}

/**
 * 不弹框保存到指定路径 —— 等于「另存为」时选了这个路径，之后的 Ctrl+S 都写到这里。
 * 给 MCP 接口的 save_project 用：外部 Agent 没法在保存对话框里点选。
 *
 * 撞上正在进行的保存就等它写完（最多 60 秒）再写；不走 waitForSaveIdle：
 * 那条路在「还是脏的」时会再存一次当前路径，没路径时还会弹另存为。
 */
export async function saveProjectToPath(path: string): Promise<boolean> {
  const epoch = visibleEditorState().projectEpoch
  const startedAt = Date.now()
  while (useProjectFile.getState().saving && Date.now() - startedAt < 60_000) {
    await new Promise((resolve) => setTimeout(resolve, 100))
  }
  if (useProjectFile.getState().saving) {
    useEditor.getState().setStatus('上一次保存还没结束（等了 60 秒），这次没有保存')
    return false
  }
  if (visibleEditorState().projectEpoch !== epoch) return false
  return writeProjectTo(path, '保存工程（指定路径）')
}

/** 另存为（也用于首次保存）。 */
export async function saveProjectAs(): Promise<boolean> {
  const epoch = visibleEditorState().projectEpoch
  if (useProjectFile.getState().saving && !await waitForSaveIdle()) return false
  const state = visibleEditorState()
  if (epoch !== state.projectEpoch) return false
  uiAction('project', '另存为工程', { 当前路径: state.projectFilePath ?? '(未保存过)' })
  useProjectFile.setState({ saving: true })
  try {
    const project = state.project
    const cover = coverSnap()
    const sessionRev = sessionRevision()
    const payload = withEnvelopes(project)
    await waitForProjectStorage()
    if (state.projectEpoch !== visibleEditorState().projectEpoch) return false
    const suggested = state.projectFilePath || `${project.name}${PROJECT_EXT}`
    const result = await desktopCall('project', 'saveProjectAs', () =>
      window.desktop.saveProjectAs(payload, suggested)
    )
    if (!await canApplyReceipt(state.projectEpoch)) return false
    if (!result) {
      uiAction('project', '另存为被取消（用户没选路径）')
      return false
    }
    const saved = adoptMediaPaths(project, result.mediaPaths)
    markSaved(saved, adoptCoverPaths(result.coverPaths, cover), sessionRev, result.path, Date.parse(result.savedAt) || Date.now())
    useEditor.getState().setStatus(`已保存 ${result.path}（${(result.bytes / 1024).toFixed(0)} KB）${mediaNote(result)}`)
    void refreshRecent()
    return true
  } catch (error) {
    useEditor.getState().setStatus(uiFail('project', '另存为失败', error))
    return false
  } finally {
    useProjectFile.setState({ saving: false })
  }
}

// ---------------------------------------------------------------------------
// 丢弃确认
// ---------------------------------------------------------------------------

/**
 * 当前工程有未保存修改时，先问一句。
 *
 * 返回 true 表示「可以继续」（用户已保存或明确选择放弃）。
 * 弹窗走主进程的原生 dialog 而不是 `window.confirm`：三个选项（保存/不保存/取消）
 * 是这里的关键，confirm 只有两个，用它就必然丢掉「保存后再继续」这个最常用的选择。
 */
export async function confirmDiscardChanges(what: string): Promise<boolean> {
  if (!useProjectFile.getState().dirty) return true
  const state = useEditor.getState()
  const choice = await desktopCall('project', 'confirmDiscard', () =>
    window.desktop.confirmDialog({
      title: '还有未保存的修改',
      message: `「${state.project.name}」有未保存的修改`,
      detail: `继续${what}会丢掉这些修改。`,
      buttons: ['保存后继续', '不保存，继续', '取消'],
      defaultId: 0,
      cancelId: 2
    })
  )
  uiAction('project', '未保存修改确认', { 操作: what, 选择: choice })
  if (choice === 2 || choice < 0) return false
  if (choice === 1) return true
  return (await saveProject()) && !useProjectFile.getState().dirty
}

// ---------------------------------------------------------------------------
// 打开 / 新建
// ---------------------------------------------------------------------------

function afterOpen(result: OpenProjectResult, options?: { asDraft?: boolean }): void {
  const editor = useEditor.getState()
  editor.setProject(result.project)
  editor.setProjectFilePath(result.path)
  // 换成这个工程自己的封面（没有就清空），再定「已保存」的基准
  restoreProjectCover(result.cover)
  /**
   * 工作区状态（对话、计划、查过的资料、看过的素材、时间线视图）随工程还原，见 projectSession.ts。
   * projectPath 用来认「是不是同一个工程」（对话要和本机还没存进工程的那份合并）：
   * 草稿用它对应的正式存档；没保存过的工程的草稿记成 null。
   */
  restoreSession(result.session, {
    reason: 'open',
    projectPath: result.originPath ?? (options?.asDraft ? null : result.path)
  })
  markPristine(useEditor.getState().project)
  useProjectFile.setState({ savedAt: Date.parse(result.meta?.savedAt ?? '') || Date.now() })
  // 换工程了：旧素材 id 的派发记录会挡住新工程的代理排队
  resetProxyDispatch()
  /**
   * 失链素材要当场说清楚。
   *
   * 工程里的素材是绝对路径，素材或工程一搬家就全部打不开。原来打开时不校验，
   * 用户看到的是「预览一片黑」，而真正的原因只在日志里 —— 导出还要跑到那一段
   * 才中断。现在主进程打开时已经自动试过一轮重链（工程目录 + 历史导入目录），
   * 这里把结果说出来，没修好的给一句可操作的提示。
   */
  const relink = result.relink
  const stillMissing = relink?.stillMissing.length ?? 0
  if (relink?.fixed.length) {
    previewLog.info('project', '打开时自动重链接了失链素材', {
      修好: relink.fixed.length,
      仍缺: stillMissing,
      明细: relink.fixed.slice(0, 8).map((item) => `${item.name} → ${item.newPath}`)
    })
  }
  if (stillMissing > 0) {
    useProjectFile.setState({ missingAssets: relink?.stillMissing ?? [] })
    editor.setStatus(
      `已打开 ${result.project.name}，但有 ${stillMissing} 个素材找不到文件（菜单 文件 → 定位素材…）`
    )
  } else {
    useProjectFile.setState({ missingAssets: [] })
    const fixedNote = relink?.fixed.length ? `（自动找回 ${relink.fixed.length} 个搬过家的素材）` : ''
    editor.setStatus(
      result.migrated
        ? `已打开并升级「${result.project.name}」（另存一次即写入新格式）${fixedNote}`
        : `已打开 ${result.project.name}${fixedNote}`
    )
  }
  /**
   * 打开时为了能打开去掉了不合规的字段（主进程已备份原文件）：说清楚，并标成未保存，
   * 用户存一次正式存档才是修好的版本（不存的话下次打开还会再修一遍，也不会丢东西）。
   */
  if (result.repairs?.length) {
    previewLog.warn('project', '打开时去掉了不合规的字段', {
      条数: result.repairs.length,
      备份: result.backupPath ?? '(没备份成)',
      明细: result.repairs.slice(0, 10)
    })
    setDirty(true)
    editor.setStatus(
      `已打开 ${result.project.name}：修正了 ${result.repairs.length} 处软件读不了的设置（回到默认值），按 Ctrl+S 保存修好的版本` +
      `${result.backupPath ? `；原文件备份在 ${result.backupPath}` : ''}`
    )
  }
  // 补齐预览代理：顺带修掉存档里指向已清缓存的死路径
  void backfillProxies(useEditor.getState().project)
  void refreshRecent()
}

/**
 * 让用户指一个文件夹，把还找不到的素材接回去。
 *
 * 不传 folder 时主进程会弹目录选择框。找回的素材直接写回工程并标脏 ——
 * 路径改了就是真的改了工程，用户得存一次才算落地。
 */
export async function relinkMissingAssets(folder?: string): Promise<boolean> {
  const editor = useEditor.getState()
  uiAction('project', '重链接失链素材', { folder: folder ?? '(弹窗选择)' })
  try {
    const result = await desktopCall('project', 'relinkFromFolder', () =>
      window.desktop.relinkFromFolder(editor.project, folder)
    )
    if (!result.fixed.length) {
      editor.setStatus(result.message ?? '没有找回任何素材')
      useProjectFile.setState({ missingAssets: result.stillMissing })
      return false
    }
    const byOldPath = new Map(result.fixed.map((item) => [item.path, item.newPath]))
    markHistory(`重链接 ${result.fixed.length} 个素材`)
    editor.setProject({
      ...editor.project,
      assets: editor.project.assets.map((asset) => {
        const next = byOldPath.get(asset.path)
        // 代理缓存键里混了源文件的 size + mtime，换了源就必须作废，否则预览继续放老画面
        return next ? { ...asset, path: next, proxyPath: undefined } : asset
      })
    })
    useProjectFile.setState({ missingAssets: result.stillMissing })
    editor.setStatus(result.message ?? `已找回 ${result.fixed.length} 个素材`)
    resetProxyDispatch()
    void backfillProxies(useEditor.getState().project)
    return true
  } catch (error) {
    editor.setStatus(uiFail('project', '重链接素材失败', error, { folder }))
    return false
  }
}

/** 重新体检一遍失链素材（导入、删除素材之后想刷新提示时用）。 */
export async function refreshMissingAssets(): Promise<number> {
  try {
    const list = await desktopCall('project', 'listMissingAssets', () =>
      window.desktop.listMissingAssets(useEditor.getState().project)
    )
    useProjectFile.setState({ missingAssets: list })
    return list.length
  } catch (error) {
    uiFail('project', '体检失链素材失败', error)
    return 0
  }
}

/** 菜单/快捷键的「打开…」。 */
export async function openProjectDialog(): Promise<boolean> {
  if (!(await confirmDiscardChanges('打开其它工程'))) return false
  uiAction('project', '打开工程（对话框）')
  try {
    const result = await desktopCall('project', 'openProject', () => window.desktop.openProject())
    if (!result) {
      uiAction('project', '打开被取消（用户没选文件）')
      return false
    }
    afterOpen(result)
    return true
  } catch (error) {
    useEditor.getState().setStatus(uiFail('project', '打开工程失败', error))
    return false
  }
}

/** 按路径打开（最近项目列表、恢复草稿、拖入工程文件都走这条）。 */
export async function openProjectAtPath(path: string, options?: { asDraft?: boolean }): Promise<boolean> {
  if (!(await confirmDiscardChanges('打开其它工程'))) return false
  uiAction('project', '打开工程（按路径）', { path, 草稿: Boolean(options?.asDraft) })
  try {
    const result = await desktopCall('project', 'openProjectPath', () =>
      window.desktop.openProjectPath(path)
    )
    afterOpen(result, { asDraft: options?.asDraft })
    if (options?.asDraft) {
      /**
       * 恢复草稿时**不能**把 projectFilePath 指向草稿文件本身：
       * 那样用户按 Ctrl+S 就会把内容写回 autosave 目录里的临时文件，
       * 正式存档反而一直没更新。指回它原本的工程文件（没有就留空，走另存为）。
       *
       * 权威来源是主进程读的 `.origin` 边文件；草稿列表只作为兜底 ——
       * 列表可能还没刷新（比如从别处直接调这个函数），那时反查会拿到 undefined。
       */
      const origin =
        result.originPath ??
        useProjectFile.getState().autosaves.find((item) => item.path === path)?.originPath
      useEditor.getState().setProjectFilePath(origin ?? null)
      // 草稿本身就是「未保存的状态」，恢复后应当立刻是脏的，提醒用户存一次
      setDirty(true)
      useEditor.getState().setStatus(
        origin
          ? `已从自动保存恢复，按 Ctrl+S 写回 ${origin}`
          : '已从自动保存恢复，这个工程还没有保存位置，请另存为'
      )
    }
    return true
  } catch (error) {
    useEditor.getState().setStatus(uiFail('project', '打开工程失败', error, { path }))
    /**
     * 只有文件真的不在了才从最近列表里摘掉（主进程报的是「工程文件不在了」）。
     * 以前打不开就摘：文件还在、只是一时读不了（数据不合规、被别的程序占着）的工程也从列表里消失，
     * 用户看到的就是「工程丢了」—— 2026-10-13 罗斯福那份就是这样。
     */
    if (/工程文件不在了/.test(error instanceof Error ? error.message : String(error))) void forgetRecent(path)
    return false
  }
}

/** 新建工程（带未保存确认）。 */
export async function newProjectSafely(): Promise<boolean> {
  if (!(await confirmDiscardChanges('新建工程'))) return false
  uiAction('project', '新建工程')
  useEditor.getState().newProject()
  // 新工程从空封面开始：上一个工程的封面不该带过来（导出时会被当成这个工程的封面）
  replaceCover(null)
  // 对话、计划、查过的资料也从空白开始：上一个工程的对话接着聊会去改这个新工程
  restoreSession(null, { reason: 'new', projectPath: null })
  markPristine(useEditor.getState().project)
  resetProxyDispatch()
  return true
}

/** 用指定画幅/帧率/名称新建（开始页用）。 */
export async function newProjectWith(
  options: {
    name: string
    fps: number
    width: number
    height: number
  },
  /**
   * keepDefaults：不改「设置 → 时间线」里的新建默认值，只让这一个工程用这组画幅 / 帧率。
   * 开始页是用户亲手选的，记成默认符合预期；MCP 接口的 new_project 是外部 Agent 调的，不该顺手改用户的设置。
   * skipConfirm：不问「有未保存的修改」。只给调用方自己建、自己已经存过的工程用（AI 测评换下一位参赛者时）。
   */
  behavior?: { keepDefaults?: boolean; skipConfirm?: boolean }
): Promise<boolean> {
  if (!behavior?.skipConfirm && !(await confirmDiscardChanges('新建工程'))) return false
  uiAction('project', '新建工程（指定参数）', { ...options, 不改默认值: Boolean(behavior?.keepDefaults) })
  const settings = useSettings.getState()
  // newProject 读的是设置里的默认值，所以先把设置改成用户在开始页选的那组，
  // 这样「下次新建」也会沿用同一套（符合预期，也省得再去设置里改一遍）
  if (!behavior?.keepDefaults) {
    settings.setTimeline({ defaultFps: options.fps, defaultWidth: options.width, defaultHeight: options.height })
  }
  const editor = useEditor.getState()
  editor.newProject()
  if (behavior?.keepDefaults) {
    // 空工程上改画幅 / 帧率没有片段要重算；产生的历史和脏标记下面 markPristine / resetHistory 会一起清掉
    const fresh = useEditor.getState().project
    if (fresh.width !== options.width || fresh.height !== options.height) editor.setProjectAspect(options.width, options.height)
    if (fresh.fps !== options.fps) editor.setProjectFps(options.fps)
  }
  const clean = options.name.trim()
  if (clean && clean !== '未命名工程') editor.setProjectName(clean)
  replaceCover(null)
  restoreSession(null, { reason: 'new', projectPath: null })
  markPristine(useEditor.getState().project)
  resetProxyDispatch()
  /**
   * 新建是一次干净的起点，历史里不该留下「改名」这一步。
   *
   * `swallowNext: false` 很关键：`newProject()` 内部已经清过一次历史并消费掉了那个
   * 「吞掉下一次变更」的标记，这里再置位就没人消费了 —— 用户进来后的**第一次编辑**
   * 会被当成非用户操作跳过，凭空少一步撤销。
   */
  resetHistory('新建工程（开始页）', false)
  return true
}

// ---------------------------------------------------------------------------
// 最近项目 / 自动保存草稿
// ---------------------------------------------------------------------------

export async function refreshRecent(): Promise<RecentProject[]> {
  try {
    const list = await desktopCall('project', 'listRecentProjects', () =>
      window.desktop.listRecentProjects()
    )
    useProjectFile.setState({ recent: list })
    return list
  } catch (error) {
    uiFail('project', '读取最近项目失败', error)
    return []
  }
}

export async function forgetRecent(path: string): Promise<void> {
  try {
    const list = await desktopCall('project', 'forgetRecentProject', () =>
      window.desktop.forgetRecentProject(path)
    )
    useProjectFile.setState({ recent: list })
  } catch (error) {
    uiFail('project', '移除最近项目失败', error, { path })
  }
}

export async function clearRecent(): Promise<void> {
  try {
    const list = await desktopCall('project', 'clearRecentProjects', () =>
      window.desktop.clearRecentProjects()
    )
    useProjectFile.setState({ recent: list })
  } catch (error) {
    uiFail('project', '清空最近项目失败', error)
  }
}

/**
 * 最近项目的缩略图（data URL；没有画面 / 素材找不到 / 抽帧失败返回 null，开始页画占位）。
 *
 * 按「路径 + 保存时间 + 大小」缓存在内存里：同一次运行里反复打开开始页不用再要；
 * 工程保存过之后这三样会变，自然换新图（主进程那边按文件修改时间缓存在 userData/缓存/工程缩略图）。
 */
const recentThumbs = new Map<string, Promise<string | null>>()

export function loadRecentThumb(item: RecentProject): Promise<string | null> {
  const key = `${item.path}|${item.savedAt ?? ''}|${item.sizeBytes ?? ''}`
  let job = recentThumbs.get(key)
  if (!job) {
    job = desktopCall('project', 'recentProjectThumb', () => window.desktop.recentProjectThumb(item.path))
      .then((result) => {
        if (result.ok) return result.dataUrl
        previewLog.info('project', '最近项目没有缩略图', { path: item.path, 原因: result.reason })
        return null
      })
      .catch((error: unknown) => {
        uiFail('project', '读取最近项目缩略图失败', error, { path: item.path })
        // 出错的不缓存：下次打开开始页再试
        recentThumbs.delete(key)
        return null
      })
    recentThumbs.set(key, job)
  }
  return job
}

export async function refreshAutosaves(): Promise<AutosaveEntry[]> {
  try {
    const list = await desktopCall('project', 'listAutosaves', () => window.desktop.listAutosaves())
    useProjectFile.setState({ autosaves: list })
    return list
  } catch (error) {
    uiFail('project', '读取自动保存草稿失败', error)
    return []
  }
}

export async function dropAutosaveDraft(path: string): Promise<void> {
  try {
    const list = await desktopCall('project', 'dropAutosave', () => window.desktop.dropAutosave(path))
    useProjectFile.setState({ autosaves: list })
  } catch (error) {
    uiFail('project', '删除自动保存草稿失败', error, { path })
  }
}

/** 立刻写一份自动保存草稿。没有未保存修改时什么都不做。 */
export async function autosaveNow(force = false): Promise<boolean> {
  // 试剪工程临时放在 store 里（剪辑前先出效果图）：这时写的草稿是试剪内容，不是用户的工程
  if (isPreEditSwapping()) return false
  const { dirty, saving } = useProjectFile.getState()
  if (!force && !dirty) return false
  // 正在正式保存时跳过：两个写盘任务叠在一起只会互相拖慢
  if (saving) return false
  const state = useEditor.getState()
  try {
    const entry = await desktopCall('project', 'autosaveProject', () =>
      window.desktop.autosaveProject(withEnvelopes(state.project), state.projectFilePath ?? undefined)
    )
    if (state.projectEpoch !== visibleEditorState().projectEpoch) return false
    useProjectFile.setState({ autosavedAt: Date.now() })
    previewLog.info('project', '已写入自动保存草稿', {
      path: entry.path,
      字节: entry.sizeBytes,
      原工程: entry.originPath ?? '(未保存过)'
    })
    return true
  } catch (error) {
    // 自动保存失败绝不能打断用户，但必须留痕 —— 否则「我以为它一直在自动保存」
    uiFail('project', '自动保存失败', error)
    return false
  }
}

let autosaveTimer: ReturnType<typeof setInterval> | null = null

/** 按设置里的间隔启动自动保存。设置变了要重新调一次（内部会先清掉旧定时器）。 */
export function startAutosave(): void {
  stopAutosave()
  const { autosaveEnabled, autosaveMinutes } = useSettings.getState().project
  if (!autosaveEnabled) {
    previewLog.info('project', '自动保存已关闭', {})
    return
  }
  const intervalMs = Math.max(1, autosaveMinutes) * 60_000
  autosaveTimer = setInterval(() => void autosaveNow(), intervalMs)
  previewLog.info('project', '自动保存已启动', { 间隔分钟: autosaveMinutes })
}

export function stopAutosave(): void {
  if (autosaveTimer) {
    clearInterval(autosaveTimer)
    autosaveTimer = null
  }
}

// ---------------------------------------------------------------------------
// 安装：脏标记订阅 + 关闭前保存握手
// ---------------------------------------------------------------------------

let installed = false

/** 由 App 在挂载时调一次。返回清理函数。 */
export function installProjectFileWatch(): () => void {
  if (installed) return () => undefined
  installed = true

  // 初始基准就是启动时那个空工程（和空封面、启动时读回来的工作区状态）
  savedRef = useEditor.getState().project
  savedCover = coverSnap()
  savedSessionRev = sessionRevision()
  syncDirtyToMain()

  const unsubscribe = useEditor.subscribe((state, prev) => {
    if (state.project === prev.project) return
    if (consumeSkipNextDirty()) {
      /**
       * 代理路径回写属于可重建的缓存信息，把基准一起挪过去，
       * 否则「打开工程后什么都没做」也会被判定成有未保存修改。
       *
       * 只有回写前**本来就是干净的**（上一版就是基准）才挪。原来是无条件挪到当前工程：
       * 先剪了一刀没存 → 代理回写 → 基准被挪到「含那一刀」的版本 → 再剪一刀、撤销一步 →
       * 引用又对上了，显示「已保存」—— 关窗口不拦，第一刀就静默丢了。
       * 本来就脏的话基准不动（基准如果在历史里，rebaseHistory 会把派生数据补进去，见下面的订阅）。
       */
      if (prev.project === savedRef) savedRef = state.project
      return
    }
    setDirty(isDirtyNow())
  })
  // 后台派生数据补进历史快照时，「已保存」基准如果正是其中一份，跟着换成补过的那份（见 history.ts rebaseHistory）
  const unsubscribeRebase = onHistoryRebase((map) => {
    const next = savedRef ? map.get(savedRef) : undefined
    if (next) savedRef = next
  })

  // 封面也随工程保存：只改了封面同样算「有未保存修改」（关窗口要拦、自动保存要写）
  const unsubscribeCover = useCover.subscribe((state, prev) => {
    if (suppressCoverDirty) return
    if (
      state.layers === prev.layers &&
      state.aspect === prev.aspect &&
      state.bgColor === prev.bgColor &&
      state.bgSrc === prev.bgSrc &&
      state.bgDataUrl === prev.bgDataUrl &&
      state.bgFit === prev.bgFit &&
      state.prompt === prev.prompt
    ) {
      return
    }
    setDirty(isDirtyNow())
  })

  // 对话、计划、查过的资料也随工程保存：它们变了同样算「有未保存修改」（关窗口要拦、自动保存要写）
  const unsubscribeSession = subscribeSession(() => setDirty(isDirtyNow()))

  /**
   * 主进程要关窗口但工程还脏时会推这条信号。
   * 不管成功失败都必须回报一次，否则主进程会挂在 60 秒兜底超时上，
   * 用户看到的就是「点了 × 没反应」。
   */
  const unsubscribeClose = window.desktop.onSaveBeforeClose(() => {
    void (async () => {
      let ok = false
      try {
        ok = await saveProject()
      } catch (error) {
        uiFail('project', '关闭前保存失败', error)
        ok = false
      }
      // 保存期间如果又改了工程，保留窗口，避免关掉尚未写盘的内容。
      window.desktop.reportCloseSave(ok && !useProjectFile.getState().dirty)
    })()
  })

  /**
   * 把工程文件状态与撤销栈接进诊断报告。
   *
   * 「我的修改没保存上」「它把我的工程覆盖了」「撤销了不该撤的」这几类反馈，
   * 光看日志流很难判断，但看这两段摘要基本能当场定位。
   */
  registerDiagnosticsSection('projectFile', () => {
    const editor = useEditor.getState()
    const file = useProjectFile.getState()
    return [
      '==== 工程文件 ====',
      `工程名：${editor.project.name}`,
      `存档路径：${editor.projectFilePath ?? '（还没保存过）'}`,
      `未保存修改：${file.dirty ? '有' : '无'}`,
      `最近保存：${file.savedAt ? new Date(file.savedAt).toISOString() : '（本次会话未保存）'}`,
      `最近自动保存草稿：${file.autosavedAt ? new Date(file.autosavedAt).toISOString() : '（无）'}`,
      `最近项目列表：${file.recent.length} 条，自动保存草稿：${file.autosaves.length} 份`,
      file.missingAssets.length
        ? `失链素材：${file.missingAssets.length} 个（预览会黑屏/静音，导出会中断）\n${file.missingAssets
          .slice(0, 12)
          .map((item) => `  ${item.name}  ${item.path}`)
          .join('\n')}`
        : '失链素材：无',
      `自动保存：${useSettings.getState().project.autosaveEnabled ? `每 ${useSettings.getState().project.autosaveMinutes} 分钟` : '已关闭'}`
    ].join('\n')
  })
  registerDiagnosticsSection(
    'history',
    () => `==== 撤销历史 ====\n${JSON.stringify(historyDiagnostics(), null, 2)}`
  )
  /**
   * 字体体检 + 授权清单。
   *
   * 「为什么我换了字体画面没变」和「这些字体能不能商用」是两个高频问题，
   * 而在这之前两者都只能靠翻源码回答。`fontDiagnostics` 会点名说出每一档在**本机**
   * 实际落到了哪个字体、以及哪两档其实画出同一个字（圆体在没装圆体的 Windows 上
   * 就会塌成黑体）；`fontLicenseReport` 把每个族名的授权类别列出来。
   */
  registerDiagnosticsSection('fonts', () => `${fontDiagnostics()}\n\n${fontLicenseReport()}`)

  startAutosave()
  void refreshRecent()
  void refreshAutosaves()

  return () => {
    unsubscribe()
    unsubscribeCover()
    unsubscribeRebase()
    unsubscribeSession()
    unsubscribeClose()
    stopAutosave()
    unregisterDiagnosticsSection('projectFile')
    unregisterDiagnosticsSection('history')
    unregisterDiagnosticsSection('fonts')
    installed = false
  }
}
