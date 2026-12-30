import { runEditorStep } from '../editorSteps'
import { previewLog } from '@kb/preview-engine'
import type { Project } from '@kb/project-schema'
import type { PreEditAction, PreEditShot, PreEditState, PreEditStatus } from '../../../../shared/preEdit'
import { beginPreEditRealSide, endPreEditRealSide, editorStateFor, visibleEditorState, useEditor } from '../../store'
import { useSettings } from '../../store/settingsStore'
import { agentEditDelta } from '../agentEditDelta'
import type { AgentToolResult } from '../agentTools'
import { captureCompositeFrames } from '../compositeFrame'
import { beginHistoryGroup, endHistoryGroup, holdHistoryForRealSide, stashHistory } from '../history'
import { setPreEditSwapping } from './preEditFlag'
import { mergeStaged } from './preEditMerge'
import { buildShots, changedClipIds, type PreEditStep } from './preEditShots'
/**
 * 剪辑前先出效果图：试剪会话。
 *
 * ## 为什么在对话循环里拦，而不是改各个风格工具
 *
 * 剪辑风格工具有 40 多个，它们的 dryRun 只返回文字摘要（人脸避让、字幕、卡片音效都还没算），出不了真实画面。
 * 这里换个办法：开关开着、会话还没确认方案时，AI 调的每个工具都在「试剪副本」上真跑 ——
 * 调用前把 store 的 project 临时换成试剪工程，调用完把结果存回试剪工程，再换回用户原来的工程并恢复撤销栈。
 * 每个改了工程的调用记成计划的一步。出图用的就是确认后要落到时间线的那份工程，所以效果图和成片那一帧是同一份数据。
 *
 * 一次试剪调用执行期间 store 里临时是试剪工程，但界面看的是「真实这一侧」（store.ts 的 beginPreEditRealSide）：
 * 时间线和预览不显示试剪内容；用户这时在界面上的操作改真实这一侧，换回时整份写回。
 * 这段时间撤销栈一直是真实工程的那份（history.ts 的 holdHistoryForRealSide）：换引用和试剪改动不记，
 * 用户的每次编辑照常记一步，用户按的撤销 / 重做作用在真实这一侧；MCP / 菜单这类不在用户输入里的撤销这几秒里拒绝；
 * 后台回写（转写、代理路径、镜头、素材理解）换回后再对真实工程写一遍（2026-12-01）。
 * 还管不到的：用户在这几秒里发起、要等文件对话框 / 读盘之后才落地的操作（导入素材这类），落地那一下不在用户事件里，仍会写进试剪副本。
 */
type SessionStatus = 'staging' | 'reviewing' | 'confirmed'
type Session = {
  id: string
  chatId: string
  /** 开始试剪时的真实工程（三方合并的基准） */
  epoch: number
  base: Project
  /** 试剪副本：AI 的工具都改它 */
  staged: Project
  /** 计划：每一步改了试剪工程的工具调用（跨轮累加） */
  steps: PreEditStep[]
  round: number
  status: SessionStatus
  shots: PreEditShot[]
  /** 最近一次推给窗口的状态（补一条提示时用） */
  last: PreEditState | null
}
export type PreEditTurn = {
  chatId: string
  /** 在试剪副本上执行一次工具调用 */
  run(name: string, rawArgs: string, exec: (rawArgs: string) => Promise<AgentToolResult>): Promise<{ output: AgentToolResult; edits: string[] }>
  /** 同步地把试剪副本换进 store 读一下（拼 <editor_state> 用），读完换回 */
  project(): Project
  withStaged<T>(read: () => T): T
  /** 拼到这一轮发给模型的消息末尾 */
  prompt(): string
}
const sessions = new Map<string, Session>()
/** 这一轮开始时计划有几步（一轮结束时判断这一轮有没有改动） */
const turnStart = new WeakMap<PreEditTurn, number>()
/** 每批出几帧：captureCompositeFrames 整批时限 45 秒 */
const BATCH = 6
/** 确认前不能做的工具：导出 / 审片都要用真实时间线 */
const BLOCKED_TOOLS = new Set(['export_video', 'review_video'])
const STAGED_NOTE = '这一步只改了试剪副本，时间线没动'
/** 试剪调用串行执行：上一轮被停止、工具还在后台跑时，下一次调用要等它把真实工程换回来 */
let lane: Promise<unknown> = Promise.resolve()
let swapped = false
/** 自检用：开着时 bridge 不发起对话，只把消息存起来 */
let captureOn = false
const capturedMessages: Array<{ chatId: string; text: string }> = []
function uid(): string {
  return `pe-${crypto.randomUUID().slice(0, 12)}`
}
function push(session: Session, patch: Partial<PreEditState> & { status: PreEditStatus }): void {
  const prev = session.last
  const state: PreEditState = {
    sessionId: session.id,
    chatId: session.chatId,
    timelineName: session.staged.timelines.find(t => t.id === session.staged.activeTimelineId)?.name,
    round: session.round,
    width: session.staged.width,
    height: session.staged.height,
    total: prev?.total ?? session.shots.length,
    rendered: prev?.rendered ?? session.shots.filter((shot) => shot.image || shot.error).length,
    shots: session.shots,
    edits: prev?.edits ?? [],
    ...patch
  }
  if (!('message' in patch)) delete state.message
  session.last = state
  void window.desktop.preEditPush(state).catch(() => undefined)
}
/** 真实状态：换进试剪工程前拍下，换回时整份写回 */
type RealState = Pick<
  ReturnType<typeof useEditor.getState>,
  | 'project'
  | 'playheads'
  | 'selectedClipId'
  | 'selectedClipIds'
  | 'selectedTrackId'
  | 'selectedAssetId'
  | 'selectedTransition'
  | 'focusedParamTrack'
>
function snapReal(): RealState {
  const s = useEditor.getState()
  return {
    project: s.project,
    playheads: s.playheads,
    selectedClipId: s.selectedClipId,
    selectedClipIds: s.selectedClipIds,
    selectedTrackId: s.selectedTrackId,
    selectedAssetId: s.selectedAssetId,
    selectedTransition: s.selectedTransition,
    focusedParamTrack: s.focusedParamTrack
  }
}
function pickReal(state: ReturnType<typeof useEditor.getState>): RealState {
  return {
    project: state.project,
    playheads: state.playheads,
    selectedClipId: state.selectedClipId,
    selectedClipIds: state.selectedClipIds,
    selectedTrackId: state.selectedTrackId,
    selectedAssetId: state.selectedAssetId,
    selectedTransition: state.selectedTransition,
    focusedParamTrack: state.focusedParamTrack
  }
}
/**
 * 试剪调用的参数：render_mg_scene({ wait:false }) 改成等它渲完 —— 后台渲染跑完时早已换回真实工程，
 * 结果会写进真实时间线、试剪副本里反而没有（原来靠提示词让 AI 记得 wait_mg_renders）
 */
function argsFor(name: string, rawArgs: string): string {
  if (name !== 'render_mg_scene') return rawArgs
  try {
    const args = JSON.parse(rawArgs || '{}') as Record<string, unknown>
    if (args && typeof args === 'object' && args.wait === false) return JSON.stringify({ ...args, wait: true })
  } catch {
    // 参数不是 JSON：原样交给工具报错
  }
  return rawArgs
}
function tagOutput(output: AgentToolResult): AgentToolResult {
  try {
    const parsed: unknown = JSON.parse(output.content)
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      // 放在最前面：工具结果很长、被截断时 AI 也能看到这一步只改了试剪副本
      return { ...output, content: JSON.stringify({ 效果图模式: STAGED_NOTE, ...(parsed as Record<string, unknown>) }) }
    }
  } catch {
    // 不是 JSON：原样返回
  }
  return output
}
const PROMPT = [
  '<pre_edit_preview>',
  '用户开了「剪辑前先出效果图」，这个会话的方案还没确认：',
  '- 剪辑工具照常调用，但只改试剪副本，时间线没动；下面的 <editor_state> 是试剪副本。',
  '- 用户确认效果图方案之前不能导出（export_video）、不能审片（review_video）。render_mg_scene 在这期间一律等渲完再返回（wait:false 不生效）。',
  '- 方案做完就结束这一轮，用一两句话说明方案；软件会用真实引擎把每个加效果的时间点渲染出来，弹出「效果预览」窗口给用户看。',
  '- 收到「效果图修改意见」消息时，每条意见对应第几张、第几步、哪个片段：只改这几处，其余保持不变，改完同样结束这一轮，软件会重新出图。',
  '- 用户确认后会收到「效果图已确认」消息，方案已经落到时间线，按用户原来的要求接着做后续（用户没要求导出就不要导出，不要重做已确认的部分）。',
  '</pre_edit_preview>'
].join('\n')
function makeTurn(session: Session): PreEditTurn {
  const turn: PreEditTurn = {
    chatId: session.chatId,
    project: () => session.staged,
    run(name, rawArgs, exec) {
      if (BLOCKED_TOOLS.has(name)) {
        return Promise.resolve({
          output: { content: JSON.stringify({ ok: false, message: '效果图模式：用户确认效果图方案之前不能导出 / 审片，确认后再做' }) },
          edits: []
        })
      }
      const job = async (): Promise<{ output: AgentToolResult; edits: string[] }> => {
        const real = snapReal()
        if (session.epoch !== useEditor.getState().projectEpoch || sessions.get(session.chatId) !== session) throw new Error('该试剪已失效')
        // 这次调用期间撤销栈一直是真实工程的那份：换引用、试剪改动都不记，用户的编辑 / 撤销 / 重做作用在真实这一侧
        const releaseHistory = holdHistoryForRealSide()
        const before = session.staged
        let after = before
        let output: AgentToolResult
        setPreEditSwapping(true)
        swapped = true
        // 界面和用户的操作这段时间对着真实这一侧（store.ts 的 beginPreEditRealSide），时间线和预览不会闪出试剪内容
        beginPreEditRealSide()
        useEditor.setState({ project: before })
        try {
          output = await exec(argsFor(name, rawArgs))
        } finally {
          after = useEditor.getState().project
          const side = endPreEditRealSide()
          // 换回真实这一侧（含用户这几秒的编辑 / 撤销 / 重做，它们已经逐步记进真实的撤销栈），这一下不进历史
          if (session.epoch === useEditor.getState().projectEpoch) useEditor.setState(side ? pickReal(side.state) : real)
          releaseHistory()
          swapped = false
          setPreEditSwapping(false)
          if (side && session.epoch === useEditor.getState().projectEpoch) {
            const project = side.state.project
            // 试剪期间到的后台回写（转写、代理路径…）补写到真实工程上
            for (const replay of side.replays) {
              try {
                replay()
              } catch (error) {
                previewLog.warn('preEdit', '补写后台回写失败', { detail: error instanceof Error ? error.message : String(error) })
              }
            }
            if (project !== real.project || side.replays.length) {
              previewLog.info('preEdit', '试剪期间的编辑 / 后台回写已写回真实工程', { 用户改了工程: project !== real.project, 后台回写: side.replays.length })
            }
          }
        }
        if (after === before) return { output, edits: [] }
        const edits = agentEditDelta(before, after)
        session.steps.push({
          index: session.steps.length + 1,
          tool: name,
          args: rawArgs,
          edits,
          clipIds: changedClipIds(before, after)
        })
        session.staged = after
        previewLog.info('preEdit', '试剪一步', { 工具: name, 第几步: session.steps.length, 改动: edits.slice(0, 6) })
        return { output: tagOutput(output), edits }
      }
      const next = lane.then(job, job)
      lane = next.catch(() => undefined)
      return next
    },
    withStaged(read) {
      // 正在试剪调用中（store 里已经是试剪工程）就直接读
      if (swapped) return read()
      const real = useEditor.getState().project
      const restore = stashHistory()
      setPreEditSwapping(true)
      useEditor.setState({ project: session.staged })
      try {
        return read()
      } finally {
        useEditor.setState({ project: real })
        restore()
        setPreEditSwapping(false)
      }
    },
    prompt: () => PROMPT
  }
  turnStart.set(turn, session.steps.length)
  return turn
}
/** 一轮开始：开关关着、或这个会话已经确认过方案，返回 null（照原流程直接剪） */
export function clearPreEditSessions(chatId?: string): void {
  for (const [id, session] of sessions) {
    if (chatId !== undefined && id !== chatId) continue
    sessions.delete(id)
    if (session.last && session.status !== 'confirmed') {
      push(session, { status: 'cancelled' })
      void window.desktop.preEditClose().catch(() => false)
    }
  }
}

export function beginPreEditTurn(chatId: string, timelineId?: string): PreEditTurn | null {
  if (!useSettings.getState().ai.preEditPreview) return null
  let session = sessions.get(chatId)
  if (session?.status === 'confirmed') return null
  if (!session) {
    const visible = visibleEditorState()
    const project = editorStateFor({ timelineId }, visible).project
    session = { id: uid(), chatId, epoch: visible.projectEpoch, base: project, staged: project, steps: [], round: 0, status: 'staging', shots: [], last: null }
    sessions.set(chatId, session)
  }
  const wasReviewing = session.status === 'reviewing'
  session.status = 'staging'
  if (wasReviewing) push(session, { status: 'revising' })
  return makeTurn(session)
}
async function renderShots(session: Session): Promise<void> {
  const staged = session.staged
  const shots = session.shots
  for (let i = 0; i < shots.length; i += BATCH) {
    // 期间用户已经确认 / 放弃 / 又开了一轮：这批不出了
    if (sessions.get(session.chatId) !== session || session.staged !== staged) return
    const batch = shots.slice(i, i + BATCH)
    const results = await captureCompositeFrames({
      project: staged,
      timelineId: staged.activeTimelineId,
      frames: batch.map((shot) => shot.frame),
      maxSide: 720,
      mime: 'image/jpeg',
      quality: 0.82
    })
    if (sessions.get(session.chatId) !== session || session.staged !== staged || session.shots !== shots) return
    batch.forEach((shot, k) => {
      const result = results[k]
      if (result?.ok) shot.image = `data:${result.mime};base64,${result.data}`
      else shot.error = result?.message ?? '没有渲染出画面'
    })
    const rendered = shots.filter((shot) => shot.image || shot.error).length
    push(session, { status: 'rendering', shots: [...shots], rendered })
  }
}
/** 一轮结束：这一轮有改动就出图并弹出效果预览窗口，返回给会话的旁注 */
export async function endPreEditTurn(turn: PreEditTurn, result: { aborted?: boolean }): Promise<{ note: string } | null> {
  const session = sessions.get(turn.chatId)
  if (!session || session.status === 'confirmed') return null
  const changedThisTurn = session.steps.length > (turnStart.get(turn) ?? 0)
  if (result.aborted || !session.steps.length || !changedThisTurn) {
    // 之前出过图、这一轮被停了或没改动：窗口退回可操作状态，不重新出图
    if (session.round > 0) {
      session.status = 'reviewing'
      push(session, {
        status: 'ready',
        message: result.aborted ? '这一轮被停止了，效果图还是上一轮的' : 'AI 这一轮没有改动方案，效果图还是上一轮的'
      })
    }
    return null
  }
  session.round += 1
  session.status = 'reviewing'
  const { shots, skipped } = buildShots(session.base, session.staged, session.steps)
  session.shots = shots
  session.last = null
  const edits = agentEditDelta(session.base, session.staged).slice(0, 40)
  const skippedNote = skipped ? `出图点太多，按时间选取了 ${shots.length} 张（还有 ${skipped} 处没出）` : undefined
  await window.desktop.preEditOpen().catch(() => false)
  push(session, {
    status: 'rendering',
    total: shots.length,
    rendered: 0,
    edits,
    ...(skippedNote ? { message: skippedNote } : {})
  })
  try {
    await renderShots(session)
  } catch (error) {
    previewLog.warn('preEdit', '效果图出图失败', { detail: error instanceof Error ? error.message : String(error) })
  }
  if (sessions.get(session.chatId) !== session || session.shots !== shots || session.status !== 'reviewing') return null
  const failed = shots.filter((shot) => !shot.image).length
  push(session, {
    status: 'ready',
    shots: [...shots],
    rendered: shots.length,
    ...(skippedNote ? { message: skippedNote } : {})
  })
  previewLog.info('preEdit', '效果图已出', { 第几轮: session.round, 张数: shots.length, 失败: failed, 步数: session.steps.length })
  return {
    note: shots.length
      ? `效果图已出：${shots.length} 张${failed ? `（${failed} 张没出成）` : ''}，在「效果预览」窗口里看，写修改意见或确认`
      : '方案里没有带画面的改动，「效果预览」窗口里列了其他改动，确认后落到时间线'
  }
}
function feedbackMessage(session: Session, action: PreEditAction): string {
  const lines = [`效果图修改意见（第 ${session.round} 轮）：`]
  for (const note of action.notes) {
    const shot = session.shots.find((item) => item.id === note.shotId)
    if (!shot) continue
    const steps = shot.steps.map((s) => `第 ${s.step} 步 ${s.tool}，片段 ${s.clipId}`).join('；')
    const quote = shot.quote ? `原话「${shot.quote}」` : ''
    lines.push(
      `- 第 ${shot.index} 张 · ${shot.timeSec.toFixed(1)} 秒 · ${shot.effects.join('、')}${steps ? `（${steps}）` : ''}${quote}：${note.text}`
    )
  }
  if (action.general) lines.push(`总体意见：${action.general}`)
  lines.push('只改上面提到的地方，其余保持不变；改完结束这一轮，软件会重新出图。')
  return lines.join('\n')
}
/** 效果预览窗口发来的动作。返回要发给 AI 的下一条消息（有的话） */
export function handlePreEditAction(action: PreEditAction): Promise<{ chatId: string; startTurn?: string }> {
  return runEditorStep(() => applyPreEditAction(action))
}

async function applyPreEditAction(action: PreEditAction): Promise<{ chatId: string; startTurn?: string }> {
  let session: Session | undefined
  for (const item of sessions.values()) if (item.id === action.sessionId) session = item
  if (!session || session.status !== 'reviewing' || session.last?.status !== 'ready' ||
    (action.round !== undefined && action.round !== session.round)) return { chatId: '' }
  const { chatId } = session
  if (action.kind === 'feedback') {
    if (!action.notes.length && !action.general) return { chatId }
    push(session, { status: 'revising' })
    return { chatId, startTurn: feedbackMessage(session, action) }
  }
  if (action.kind === 'cancel') {
    sessions.delete(chatId)
    push(session, { status: 'cancelled' })
    void window.desktop.preEditClose().catch(() => false)
    previewLog.info('preEdit', '用户放弃了效果图方案', { 步数: session.steps.length })
    return { chatId }
  }
  // confirm
  const cur = useEditor.getState().project
  if (session.epoch !== useEditor.getState().projectEpoch) return { chatId }
  const merged = cur === session.base ? session.staged : mergeStaged(session.base, session.staged, cur)
  if (!merged) {
    // 不能把旧工具序列重放到用户正在剪的新版本上。用户看到的预览并不包含这些更改。
    push(session, { status: 'ready', message: '同一段内容已经被改动。已保护当前编辑，请放弃旧方案，按最新时间线重新试剪。' })
    return { chatId }
  }
  const target = session.staged.activeTimelineId
  if (!merged.timelines.some(t => t.id === target)) {
    push(session, { status: 'ready', message: '目标时间线已被删除。请放弃旧方案后在对话中重新选择时间线。' })
    return { chatId }
  }
  beginHistoryGroup('AI · 按确认的效果图方案剪辑')
  try {
    useEditor.setState({ project: merged.timelines.some((t) => t.id === cur.activeTimelineId)
      ? { ...merged, activeTimelineId: cur.activeTimelineId } : merged })
  } finally {
    endHistoryGroup()
  }
  const how = '直接合并'
  session.status = 'confirmed'
  push(session, { status: 'done' })
  if (target !== session.base.activeTimelineId) {
    const { useAgent } = await import('../../store/agentStore')
    if (session.epoch === useEditor.getState().projectEpoch && sessions.get(chatId) === session) {
      useAgent.setState(state => ({ chats: state.chats.map(c => c.id === chatId ? { ...c, timelineId: target } : c) }))
    }
  }
  session.base = session.staged = useEditor.getState().project
  session.last = null
  session.shots = []
  session.steps = []
  void window.desktop.preEditClose().catch(() => false)
  previewLog.info('preEdit', '效果图方案已确认', { 方式: how, 步数: session.steps.length })
  return {
    chatId,
    startTurn: `效果图已确认：方案已落到时间线（${how}）。按用户原来的要求接着做剩下的部分（用户没要求导出就不要导出），不要重做已确认的部分。`
  }
}
/** bridge 用：AI 还在忙时给窗口补一条提示 */
export function pushPreEditMessage(chatId: string, message: string): void {
  const session = sessions.get(chatId)
  if (!session) return
  push(session, { status: session.last?.status === 'revising' ? 'ready' : (session.last?.status ?? 'ready'), message })
}
export function preEditCapturing(): boolean {
  return captureOn
}
export function recordPreEditMessage(chatId: string, text: string): void {
  capturedMessages.push({ chatId, text })
}
/** FNV-1a：「确认前时间线没变」的检查用 */
function hashProject(project: Project): string {
  const text = JSON.stringify(project)
  let h = 0x811c9dc5
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  return (h >>> 0).toString(16).padStart(8, '0')
}
/** 自检钩子（window.__kbPreview.preEdit()） */
export function preEditDebug() {
  return {
    state(chatId: string) {
      const session = sessions.get(chatId)
      const project = useEditor.getState().project
      return {
        gate: useSettings.getState().ai.preEditPreview && session?.status !== 'confirmed',
        sessionId: session?.id ?? null,
        status: session?.status ?? null,
        round: session?.round ?? 0,
        steps: (session?.steps ?? []).map((step) => ({ index: step.index, tool: step.tool, edits: step.edits.slice(0, 5), clips: step.clipIds.length })),
        shots: (session?.shots ?? []).map(({ image, ...rest }) => ({ ...rest, hasImage: Boolean(image) })),
        windowStatus: session?.last?.status ?? null,
        baseIsCurrent: session ? session.base === project : null,
        hash: hashProject(project),
        stagedHash: session ? hashProject(session.staged) : null
      }
    },
    /** holdMs：工具跑完后在试剪调用里多停这么久再换回（自检在这段时间里发键盘事件） */
    async simulateTurn(chatId: string, calls: Array<{ name: string; args: Record<string, unknown> | string; holdMs?: number }>) {
      const turn = beginPreEditTurn(chatId)
      if (!turn) return { ok: false, message: '闸门没开（开关关着或这个会话已确认）' }
      const { runAgentTool } = await import('../agentTools')
      const outputs: string[] = []
      for (const call of calls) {
        const raw = typeof call.args === 'string' ? call.args : JSON.stringify(call.args)
        const r = await turn.run(call.name, raw, async (args) => {
          const output = await runAgentTool(call.name, args)
          if (call.holdMs) await new Promise((resolve) => setTimeout(resolve, call.holdMs))
          return output
        })
        outputs.push(r.output.content.slice(0, 600))
      }
      const note = await endPreEditTurn(turn, {})
      return { ok: true, note: note?.note ?? null, outputs }
    },
    captureMessages(on: boolean) {
      captureOn = on
      if (on) capturedMessages.length = 0
    },
    act: (action: PreEditAction) => handlePreEditAction(action),
    /** 自检：把 AI 标成「正在跑」ms 毫秒（不发请求），验证 AI 忙时确认消息会等它空下来再发 */
    async holdAgentBusy(ms: number) {
      const { useAgent } = await import('../../store/agentStore')
      const run = useAgent.getState().run
      useAgent.setState({ run: { ...run, running: true } })
      setTimeout(() => useAgent.setState({ run: { ...useAgent.getState().run, running: false } }), Math.max(0, ms))
      return true
    },
    captured: () => capturedMessages.slice()
  }
}
