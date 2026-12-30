import { defaultVoiceEntry } from '../voiceBank'
/**
 * 快捷工作流：主窗口 ↔ 快捷工作流窗口（flow.html）。
 * - 主窗口把状态（工作流、素材库一级文件夹、音色、任务表、进度）推给窗口；
 * - 窗口发来的动作（已经在主进程校验过一遍，这里再按当前状态判断能不能做）在主窗口执行；
 * - 跑的时候锁住主窗口：快捷键只放行播放、定位、看时间线、开窗口这几类（见 shortcuts/dispatcher 的 setCommandGate）。
 */
import { assetIdsInFolder, rootFolders } from '@kb/project-schema'
import { BUILTIN_FLOWS, sanitizeFlow, sanitizeQfAction, type QfAction, type QfFlow, type QfFolderInfo, type QfVoiceInfo, type QfWindowState } from '../../../../shared/quickFlow'
import { taskForVideo, MAX_FLOW_ROWS } from '../../../../shared/quickFlowRows'
import type { QfMediaInfo, QfTaskInput } from '../../../../shared/quickFlow'
import { completeAssets } from '../completeAsset'
import { useEditor } from '../../store'
import { useAgent } from '../../store/agentStore'
import { useQuickFlow } from '../../store/quickFlowStore'
import { useSettings } from '../../store/settingsStore'
import { useVoiceBank } from '../../store/voiceBankStore'
import { isExperimentalOn } from '../experimental'
import { commandById } from '../shortcuts/commands'
import { setCommandGate } from '../shortcuts/dispatcher'
import { allVoiceEntries } from '../voiceBank'
import { planTasks, estimateOf } from './plan'
import { confirmStep, isLooping, pauseBatch, projectKey, resumeBatch, retryFailed, startBatch, stopBatch } from './runner'
import { taskTimeline } from './nodes'

const BUILTIN_IDS = new Set(BUILTIN_FLOWS.map((f) => f.id))

function folderInfos(): QfFolderInfo[] {
  const p = useEditor.getState().project
  return rootFolders(p.folders).map((folder) => {
    const ids = new Set(assetIdsInFolder(p.assets, p.folders, folder.id))
    const list = p.assets.filter((a) => ids.has(a.id))
    return {
      id: folder.id,
      name: folder.name,
      videos: list.filter((a) => a.kind === 'video').length,
      audios: list.filter((a) => a.kind === 'audio').length,
      images: list.filter((a) => a.kind === 'image').length,
      docs: 0,
      voiced: list.filter((a) => a.hasAudio && (a.kind === 'video' || a.kind === 'audio')).length
    }
  })
}

let voicesLoaded = false
function voiceInfos(): QfVoiceInfo[] {
  if (!voicesLoaded) {
    voicesLoaded = true
    void useVoiceBank.getState().loadBuiltin().then(() => push())
  }
  return allVoiceEntries()
    .slice(0, 400)
    .map((v) => ({ code: v.code, name: v.name, engine: v.engine, tags: v.tags.slice(0, 6), ready: true }))
}

function videoLibrary(): QfMediaInfo[] {
  const library: QfMediaInfo[] = []
  for (const a of useEditor.getState().project.assets) {
    if ((a.kind === 'video' && !a.alpha) || (a.kind === 'audio' && !a.synthesized)) {
      library.push({ id:a.id, name:a.name, kind:a.kind, durationSec:a.durationSec, hasAudio:Boolean(a.hasAudio) })
    }
  }
  return library
}

function buildState(): QfWindowState {
  const qf = useQuickFlow.getState()
  const agent = useAgent.getState()
  return {
    enabled: isExperimentalOn('quickFlow'),
    projectEpoch: useEditor.getState().projectEpoch, media: videoLibrary(),
    flows: qf.allFlows(),
    folders: folderInfos(),
    voices: voiceInfos(),
    defaultVoice: defaultVoiceEntry()?.code,
    ...(qf.draft ? { draft: qf.draft } : {}),
    ...(qf.batch ? { batch: qf.batch } : {}),
    model: agent.modelId ? `${agent.providerId} / ${agent.modelId}` : '（AI 对话里还没选模型）',
    ...(qf.message ? { message: qf.message } : {})
  }
}

let timer: ReturnType<typeof setTimeout> | null = null
function push(): void {
  if (timer) return
  timer = setTimeout(() => {
    timer = null
    void window.desktop.quickFlowPush(buildState()).catch(() => undefined)
  }, 200)
}

const say = (message: string): void => {
  useQuickFlow.getState().setMessage(message)
  push()
}

function flowById(id: string): QfFlow | undefined {
  return useQuickFlow.getState().allFlows().find((f) => f.id === id)
}

function appendRows(flow: QfFlow, rows: QfTaskInput[], estimate: string[]): boolean {
  const qf = useQuickFlow.getState()
  const previous = qf.draft?.tasks ?? []
  if (!rows.length) return false
  if (previous.length + rows.length > MAX_FLOW_ROWS) {
    say('每批最多 ' + MAX_FLOW_ROWS + ' 条任务，请减少选择或分批处理')
    return false
  }
  qf.setDraft({ flowId: flow.id, requestId: crypto.randomUUID(), estimate,
    tasks: [...previous, ...rows.map(t => ({ ...t, flow: t.flow ?? flow }))] })
  return true
}

async function importVideos(flow: QfFlow): Promise<void> {
  const before = useEditor.getState()
  const raw = await window.desktop.importMedia(before.project.fps)
  const videos = raw.assets.filter(a => a.kind === 'video' || a.kind === 'audio')
  if (!videos.length) return say(raw.errors[0] || (raw.assets.length ? '请选视频或音频素材' : ''))
  const assets = await completeAssets(videos, before.project.fps)
  const live = useEditor.getState()
  if (live.projectEpoch !== before.projectEpoch || live.project.fps !== before.project.fps || isLooping()) return say('工程状态已更换，请重新添加')
  const known = new Set(live.project.assets.map(a => a.path))
  const fresh = assets.filter(a => !known.has(a.path))
  if (fresh.length) live.addAssets(fresh)
  const lib = new Map(videoLibrary().map(a => [a.id,a]))
  const byPath = new Map(useEditor.getState().project.assets.map(a => [a.path,a.id]))
  const rows = assets.flatMap(a => {
    const m = lib.get(byPath.get(a.path) ?? '')
    return m ? [taskForVideo(flow,m)] : []
  })
  if (appendRows(flow, rows, [])) say('已添加 ' + rows.length + ' 条工作流')
}

function handle(raw: QfAction): void {
  const action = sanitizeQfAction(raw)
  if (!action) return
  const qf = useQuickFlow.getState()
  say('')
  switch (action.kind) {
    case 'saveFlow': {
      const flow = sanitizeFlow(action.flow)
      if (!flow) return say('工作流格式不对，没存')
      // 内置的不能覆盖：改过的内置工作流另存一份
      if (BUILTIN_IDS.has(flow.id)) flow.id = `my-${Date.now().toString(36)}`
      qf.saveFlow(flow)
      return say(`存好了「${flow.name}」`)
    }
    case 'deleteFlow':
      if (BUILTIN_IDS.has(action.flowId)) return say('内置工作流不能删')
      qf.deleteFlow(action.flowId)
      return say('删掉了')
    case 'editRows':
      if (action.projectEpoch !== undefined && action.projectEpoch !== useEditor.getState().projectEpoch) return
      qf.setDraft({ flowId: action.flowId, tasks: action.tasks, estimate: [] })
      return
    case 'importVideos': {
      if (isLooping() || !isExperimentalOn('quickFlow')) return
      const flow = flowById(action.flowId)
      if (!flow) return say('找不到这条工作流')
      void importVideos(flow).catch(e => say('导入失败 ' + String(e)))
      return
    }
    case 'plan': {
      const flow = flowById(action.flowId)
      if (!flow) return say('找不到这条工作流')
      const r = planTasks(useEditor.getState().project, flow, action.source, action)
      if (!useEditor.getState().projectFilePath) r.estimate.push('工程还没保存过：中途关掉软件后做过的步骤接不上（建议先保存工程，跑的时候每做完一步自动存一次）')
      if (r.tasks.length && !appendRows(flow,r.tasks,r.estimate)) return
      return say(r.tasks.length ? `拆出 ${r.tasks.length} 条任务，看一下再点「开始」` : action.source === 'folders' ? '素材库里没有一级文件夹（先在素材页建文件夹、把素材放进去）' : '没拆出任务')
    }
    case 'start': {
      if (action.projectEpoch !== undefined && action.projectEpoch !== useEditor.getState().projectEpoch) return say('工程已更换，请重新核对任务')
      const flow = flowById(action.flowId) ?? action.tasks[0]?.flow
      if (!flow) return say('找不到这条工作流')
      if (!isExperimentalOn('quickFlow')) return say('「快捷工作流」实验功能关着：到「设置 → 实验功能」里打开')
      const err = startBatch(flow, action.tasks)
      if (err) return say(err)
      return say(`正在处理 ${action.tasks.filter(t=>t.enabled).length} 条工作流 · ${estimateOf(flow, action.tasks).at(-1) ?? ''}`)
    }
    case 'pause':
      pauseBatch()
      return say('当前这一步做完就停')
    case 'resume': {
      const err = resumeBatch()
      return say(err ?? '接着跑')
    }
    case 'stop':
      stopBatch()
      return say(isLooping() ? '正在停止本批' : '本批已停止，已完成的步骤会保留')
    case 'retryFailed': {
      const err = retryFailed()
      return say(err ?? '重跑失败的任务')
    }
    case 'confirm':
      if (!confirmStep(action.taskId, action.nodeId, { ...(action.text !== undefined ? { text: action.text } : {}), ...(action.redo ? { redo: action.redo } : {}) })) say('这一步已经不在等确认了')
      return
    case 'reveal': {
      const task = qf.batch?.tasks.find((t) => t.id === action.taskId)
      if (task?.ctx.timelineId) {
        taskTimeline(task)
        void window.desktop.quickFlowFocusMain()
      }
      return
    }
    case 'clearBatch':
      if (isLooping()) return say('还在跑，先停止')
      qf.setBatch(null)
      return say('清掉了这一批的记录')
    case 'refresh':
      return push()
  }
}

/** 锁住时放行的命令：播放与定位、时间线视图、窗口、帮助、素材预览 */
function allowedWhileLocked(id: string): boolean {
  const cat = commandById(id)?.category
  return cat === 'playback' || cat === 'timeline' || cat === 'view' || cat === 'help' || cat === 'source'
}

/** App 挂载时装一次；返回卸载函数 */
export function installQuickFlowBridge(): () => void {
  const offAction = window.desktop.onQuickFlowAction((a) => handle(a))
  const unsubs = [
    useQuickFlow.subscribe(push),
    useEditor.subscribe((s, p) => {
      if (s.projectEpoch !== p.projectEpoch) {
        if (isLooping()) stopBatch()
        useQuickFlow.getState().setDraft(null)
      } else if (s.projectFilePath !== p.projectFilePath && s.projectFilePath) {
        const qf=useQuickFlow.getState()
        if(qf.batch && qf.batch.projectKey === projectKey(p)){
          qf.batch.projectKey = projectKey(s)
          qf.touchBatch()
        }
      }
      if (s.projectEpoch !== p.projectEpoch || s.project.folders !== p.project.folders || s.project.assets !== p.project.assets) push()
    }),
    useSettings.subscribe((s, p) => {
      if (s.experimental !== p.experimental) push()
    }),
    useAgent.subscribe((s, p) => {
      if (s.modelId !== p.modelId || s.providerId !== p.providerId) push()
    })
  ]
  setCommandGate((id) => !useQuickFlow.getState().locked || allowedWhileLocked(id))
    // 自检脚本用（和 window.__kbPreview 一样）：不经过窗口直接发动作、读状态
    ; (window as unknown as Record<string, unknown>).__kbQuickFlow = {
      act: (a: QfAction) => handle(a),
      state: () => buildState(),
      store: () => useQuickFlow.getState(),
      setModel: (providerId: string, modelId: string) => useAgent.setState({ providerId, modelId }),
      saveTo: async (path: string) => (await import('../projectFile')).saveProjectToPath(path),
      openAt: async (path: string) => (await import('../projectFile')).openProjectAtPath(path)
    }
  push()
  return () => {
    offAction()
    for (const u of unsubs) u()
    setCommandGate(null)
  }
}

/** 菜单栏按钮：打开窗口（状态先推一份过去） */
export function openQuickFlowWindow(): void {
  push()
  void window.desktop.quickFlowOpen()
}
