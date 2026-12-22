import { useEditor } from '../store'
import { useAgent } from '../store/agentStore'
import { isCanvasSilentWrite, useCanvas } from '../store/canvasStore'
import { useStoryboard } from '../store/storyboardStore'
import { exportInspectCache, restoreInspectCache } from './agentTools'
import { registerSessionPart, touchSession, type SessionRestoreContext } from './projectSession'
import { exportLedger, restoreLedger } from './researchLedger'
import { clampTimelineZoom } from './timelineZoom'

/**
 * 随工程保存的工作区状态都在这里注册（注册表本身见 projectSession.ts）。
 *
 * | 部分 | 内容 | 打开工程 | 新建工程 |
 * |---|---|---|---|
 * | agent | AI 对话（全部会话）+ 当前会话的步骤计划 | 和本机副本 / 暂存按会话合并 | 空白对话（上一个工程的暂存起来） |
 * | research | 查过的资料：编号、标题、地址（不存正文） | 换成存档里的 | 清空 |
 * | inspect | 素材理解结论的**遗留 / 兜底**那份：结论本体存在 asset.analysis 上（见 assetAnalysis.ts）；这里只剩被撤销冲掉、还没补回素材上的，老存档的 inspect 缓存也在这 | 迁进对应素材的 asset.analysis | 清空 |
 * | view | 各时间线的播放头、缩放、横向滚动 | 换成存档里的 | 不动 |
 * | storyboard | 故事板（原文、画风、角色、场景、分镜和它们的图路径） | 换成存档里的；老存档没有时，本机那份升级前的故事板交给这个工程 | 空白（画风留着） |
 * | canvas | AI 画布的节点和视口（引擎 / 主模型这些管线设置不跟工程走） | 换成存档里的；老存档没有时同上 | 空画布 |
 *
 * 对话、画布、故事板的变化算「有未保存修改」：资料和素材结论只在 AI 干活时变（那时对话一定在变；素材结论写进 asset.analysis 时工程本身也会标脏），
 * 播放头 / 缩放每动一下都标脏太烦人 —— 它们跟着下一次保存一起写。
 *
 * 单独成一个模块、由 App 挂载时安装：注册方要依赖 agentStore / agentTools，
 * 放进 projectFile.ts 会绕出一圈循环依赖。
 */

type ViewData = { playheads: Record<string, number>; pixelsPerFrame: number; timelineScrollX: number }

function captureView(): ViewData | undefined {
  const state = useEditor.getState()
  const ids = new Set(state.project.timelines.map((timeline) => timeline.id))
  const playheads = Object.fromEntries(
    Object.entries(state.playheads).filter(([id, frame]) => ids.has(id) && Number.isFinite(frame) && frame > 0)
  )
  return { playheads, pixelsPerFrame: state.pixelsPerFrame, timelineScrollX: state.timelineScrollX }
}

function restoreView(raw: unknown, context: SessionRestoreContext): void {
  // 新建工程：setProject / newProject 已经把播放头清零了，缩放留着用户习惯的那档
  if (context.reason !== 'open' || !raw || typeof raw !== 'object') return
  const data = raw as Partial<ViewData>
  const state = useEditor.getState()
  const ids = new Set(state.project.timelines.map((timeline) => timeline.id))
  const playheads = { ...state.playheads }
  if (data.playheads && typeof data.playheads === 'object') {
    for (const [id, frame] of Object.entries(data.playheads)) {
      if (ids.has(id) && typeof frame === 'number' && Number.isFinite(frame) && frame >= 0) playheads[id] = Math.floor(frame)
    }
  }
  useEditor.setState({
    playheads,
    ...(typeof data.pixelsPerFrame === 'number' && Number.isFinite(data.pixelsPerFrame)
      ? { pixelsPerFrame: clampTimelineZoom(data.pixelsPerFrame) }
      : {}),
    ...(typeof data.timelineScrollX === 'number' && Number.isFinite(data.timelineScrollX)
      ? { timelineScrollX: Math.max(0, data.timelineScrollX) }
      : {})
  })
  // 播放头的显示走命令式广播（见 store.setPlayhead），光改 store 画面上的播放头不动
  const active = useEditor.getState().project.activeTimelineId
  useEditor.getState().setPlayhead(playheads[active] ?? 0, active)
}

let installed = false

/** App 挂载时装一次（要在 installProjectFileWatch 之前：它开始监听工作区状态的修订号）。返回清理函数 */
export function installProjectSessionParts(): () => void {
  if (installed) return () => undefined
  installed = true
  const unregister = [
    registerSessionPart({
      key: 'agent',
      capture: () => useAgent.getState().captureForProject(),
      restore: (data, context) => useAgent.getState().restoreForProject(data, context),
      saved: (projectPath) => useAgent.getState().markProjectSaved(projectPath)
    }),
    registerSessionPart({
      key: 'research',
      capture: () => exportLedger(),
      restore: (data) => {
        restoreLedger(data)
      }
    }),
    registerSessionPart({
      key: 'inspect',
      capture: () => exportInspectCache(useEditor.getState().project),
      restore: (data) => {
        restoreInspectCache(data, useEditor.getState().project)
      }
    }),
    registerSessionPart({ key: 'view', capture: captureView, restore: restoreView }),
    // 故事板要排在画布前面：画布恢复时按故事板数据对一遍故事板节点
    registerSessionPart({
      key: 'storyboard',
      capture: () => useStoryboard.getState().captureForProject(),
      restore: (data, context) => useStoryboard.getState().restoreForProject(data, context.reason)
    }),
    registerSessionPart({
      key: 'canvas',
      capture: () => useCanvas.getState().captureForProject(),
      restore: (data, context) => useCanvas.getState().restoreForProject(data, context.reason)
    })
  ]
  /**
   * AI 画布 / 故事板改了 = 工程有未保存修改（节点增删、出图结果、接线、参数；视口移动和出图进度不算）。
   * 进度条每一步都改 nodes，只看「去掉运行态字段后」有没有变太贵，所以按节点的结构性字段粗比一下。
   */
  const structure = (nodes: ReturnType<typeof useCanvas.getState>['nodes']): string =>
    nodes.map((node) => `${node.id}|${node.kind}|${node.x}|${node.y}|${node.w}|${node.h}|${node.text ?? ''}|${node.imagePath ?? ''}|${node.videoPath ?? ''}|${JSON.stringify(node.inputs ?? {})}|${JSON.stringify(node.multi ?? {})}|${JSON.stringify(node.params ?? {})}|${node.strokes?.length ?? 0}`).join('\n')
  let lastCanvas = structure(useCanvas.getState().nodes)
  const unsubscribeCanvas = useCanvas.subscribe((state, prev) => {
    if (state.nodes === prev.nodes) return
    const next = structure(state.nodes)
    if (next === lastCanvas) return
    lastCanvas = next
    // 保存后把图的路径改指进工程文件夹：画面没变，不算未保存
    if (isCanvasSilentWrite()) return
    touchSession()
  })
  // 故事板同理：出图进度 / 运行态字段的变化不算改动
  const RUNTIME_KEYS = new Set(['progress', 'previewUrl', 'progressLabel', 'requestId', 'status'])
  const storyKey = (state: ReturnType<typeof useStoryboard.getState>): string =>
    JSON.stringify([state.title, state.style, state.source, state.layout, state.shots, state.characters, state.scenes], (key, value) =>
      RUNTIME_KEYS.has(key) ? undefined : value
    )
  let lastStory = storyKey(useStoryboard.getState())
  const unsubscribeStory = useStoryboard.subscribe((state, prev) => {
    if (state.shots === prev.shots && state.characters === prev.characters && state.scenes === prev.scenes && state.source === prev.source && state.style === prev.style && state.title === prev.title && state.layout === prev.layout) return
    const next = storyKey(state)
    if (next === lastStory) return
    lastStory = next
    touchSession()
  })
  /**
   * 对话变了 = 工程有未保存修改（还原过程中的变化由 projectSession 自己忽略）。
   * 只看聊过的会话：点「新对话」多出一个空白会话、删掉一个空白会话，存档里那份不变，不该冒出「未保存」。
   */
  const unsubscribeAgent = useAgent.subscribe((state, prev) => {
    if (state.chats === prev.chats) return
    const now = state.chats.filter((chat) => chat.messages.length)
    const before = prev.chats.filter((chat) => chat.messages.length)
    if (now.length === before.length && now.every((chat, index) => chat === before[index])) return
    touchSession()
  })
  return () => {
    for (const off of unregister) off()
    unsubscribeAgent()
    unsubscribeCanvas()
    unsubscribeStory()
    installed = false
  }
}
