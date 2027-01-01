/**
 * MCP 接口的界面侧执行桥：主进程转来的外部 Agent 工具调用，在这里排队、执行、回包。
 *
 * 和内置 AI 走同一个入口（`runAgentTool`）：一次调用 = 一步撤销、画面改动记「待核对」、
 * 工具读写的就是界面上正打开的这个工程。外部 Agent 没有内置 AI 那套对话循环，
 * 所以循环里替模型做的几件事这里补上：
 * - **一次只跑一个**：工具共用模块级的停止信号 / 会话上下文（toolSignal / toolSession），并发会互相踩；
 * - 会话上下文：最近的工具调用和结果（有的工具要看「刚才 load_skill 过没有」）；
 * - 改了画面却没抓帧：内置 AI 是被循环顶回去核对，这里在结果末尾附一句提醒；
 * - 进度：把状态栏文字和导出帧数转给主进程，客户端那边能看到长任务在动。
 *
 * 内置 AI 正在跑时拒绝（两边同时改一个工程只会互相打架），只读的 app_status / editing_guide 除外。
 */
import { previewLog } from '@kb/preview-engine'
import { PROJECT_EXT, clipEndFrame } from '@kb/project-schema'
import { canOpenProjectPath } from '../../../shared/projectFile'
import { AGENT_TOOLS, type AgentChatMessage } from '../../../shared/agentChat'
import {
  MCP_INTERNAL,
  MCP_INTERNAL_NAMES,
  MCP_LOCAL_TOOL_NAMES,
  READ_ONLY_TOOLS,
  isMcpForwardable,
  mcpAutoRunRules,
  type McpCallReply,
  type McpCallRequest,
  type McpToolOutput
} from '../../../shared/mcp'
import { playheadOf, useEditor, visibleEditorState } from '../store'
import { useAgent } from '../store/agentStore'
import { useSettings } from '../store/settingsStore'
import { isExperimentalOn, experimentalFeature, isHiddenFeature } from './experimental'
import { EDITING_EXPERIMENTS, agentSwitch, automationPatch } from '../../../shared/agentPermissions'
import { taintStatus } from './agentTaint'
import { runEditorStep } from './editorSteps'
import { SYSTEM_PROMPT, settingsPrompt } from './agentRun'
import { skillIndexPrompt } from './agentSkills'
import { VISUAL_TOOLS, pendingVisualTimes, pendingVisualVerification, runAgentTool, type AgentToolResult } from './agentTools'
import { getProfile } from './creatorProfile'
import { autoCoverStatus } from './coverAuto'
import { listStylesTool, mcpCatalog, mcpOpenedProject, mcpPickedStyle, mcpPrompt, mcpResource, mcpStyleGate, pickStyleTool } from './mcpCatalog'
import { resetMotionDesignWindowTool } from './motionDesignWindowTool'
import { componentReviewStatus, resetStyleReview } from './styleComponentReview'
import { commitSurfaceField, isCodexSurface } from './codexSurface'
import { useExportRender } from './exportRender'
import { redo, undo, useHistory } from './history'
import { newProjectWith, openProjectAtPath, saveProject, saveProjectToPath, useProjectFile } from './projectFile'
import { withToolSession, type ToolSession } from './toolSession'
import { withToolSignal } from './toolSignal'

type Args = Record<string, unknown>

const json = (value: unknown): AgentToolResult => ({ content: JSON.stringify(value) })
const fail = (message: string, extra?: Args): AgentToolResult => json({ ok: false, message, ...(extra ?? {}) })
const str = (value: unknown): string => (typeof value === 'string' ? value.trim() : '')
const num = (value: unknown): number | undefined => {
  const n = typeof value === 'number' ? value : typeof value === 'string' && value.trim() ? Number(value) : Number.NaN
  return Number.isFinite(n) ? n : undefined
}
const round3 = (value: number): number => Math.round(value * 1000) / 1000

/** 内置 AI 在跑时也能调的（只读，不碰工程；pick_style 只记下外部 Agent 这一路选的风格） */
const ALWAYS_ALLOWED = new Set(['app_status', 'editing_guide', 'list_styles', 'pick_style'])
/**
 * 不排队、来了就回的（纯读）：导出这类长调用占着队列几分钟时，外部 Agent 问一句「现在怎么样了」不该跟着等。
 * 2026-12-06 豆包实测：导出超时后调 app_status，排在导出后面等了 10 秒才回。
 */
const IMMEDIATE = new Set(['app_status', 'editing_guide', 'list_styles'])

/** 这次调用带来的「自动执行」设置（主进程每次都带；老版本主进程没带 = 关） */
type Policy = { autoRun: boolean; autoSpend: boolean }
const policyOf = (request: McpCallRequest): Policy => ({ autoRun: request.autoRun === true, autoSpend: request.autoSpend === true })

const TOOL_DEFS = new Map(AGENT_TOOLS.map((tool) => [tool.name, tool]))

/**
 * 参数表里没有的参数（软件不认、会被忽略）。外部 Agent 爱自己编参数名：
 * 豆包给 export_video 传了 directory / format / resolution，给 transcribe_media 传了 model，全被悄悄忽略，
 * 它以为成片导到了自己的目录、以为换了大模型重转。插件工具和没写参数表的不查。
 */
function unknownArgs(name: string, args: Args): string[] {
  const schema = TOOL_DEFS.get(name)?.parameters as { properties?: Record<string, unknown>; additionalProperties?: unknown } | undefined
  if (!schema?.properties || schema.additionalProperties === true) return []
  const known = schema.properties
  return Object.keys(args).filter((key) => !Object.prototype.hasOwnProperty.call(known, key))
}

/** 「自动执行」开着时，这些工具的结果末尾提醒一句：方案 / 确认节点不用停下来问 */
const AUTO_RUN_HINT_TOOLS = new Set([
  'load_skill',
  'pick_style',
  'run_full_auto',
  'plan_visual_edit',
  'plan_packaging',
  'plan_punch_ins',
  'find_retakes',
  'auto_rough_cut',
  'smart_pause_cut',
  'suggest_broll'
])

// ── 会话上下文 ──────────────────────────────────────────────────────────

/**
 * 外部 Agent 这一路的「对话」：最近的工具调用和结果，形状和内置 AI 循环里的消息一样。
 * 有的工具按它判断「这一路刚 load_skill 过 / 刚搜过素材」。外部 Agent 跟用户说了什么这里看不到，所以 dialog 是空的。
 */
const SESSION_KEEP = 80
const SESSION_CLIP = 4000
const sessionMessages: AgentChatMessage[] = []
let session: ToolSession = { skillSlug: null, genreId: null, messages: sessionMessages, dialog: [], external: true }
let callSeq = 0
function syncMcpProject(): void {
  const epoch = visibleEditorState().projectEpoch
  if (epoch === session.projectEpoch) return
  if (session.projectEpoch !== undefined) sessionMessages.length = 0
  // 按工程持有独立工具会话。旧工具如果晚返回，不能写入新工程或污染它的抓帧清单。
  session = { skillSlug: session.skillSlug, genreId: null, messages: sessionMessages, dialog: [], external: true, projectEpoch: epoch }
}

function agentBusy(): boolean {
  const agent = useAgent.getState()
  return agent.run.running || Object.values(agent.runs).some(run => run.running)
}

function remember(name: string, rawArgs: string, content: string): void {
  callSeq += 1
  const id = `mcp-${callSeq}`
  sessionMessages.push(
    { role: 'assistant', content: '', toolCalls: [{ id, name, arguments: rawArgs.slice(0, SESSION_CLIP) }] },
    { role: 'tool', name, toolCallId: id, content: content.slice(0, SESSION_CLIP) }
  )
  // 成对进、成对出（SESSION_KEEP 是偶数），调用和结果不会被拆开
  if (sessionMessages.length > SESSION_KEEP) sessionMessages.splice(0, sessionMessages.length - SESSION_KEEP)
}

function runAgent(name: string, args: Args, signal: AbortSignal): Promise<AgentToolResult> {
  return runEditorStep(() => executeAgent(name, args, signal), signal)
}

async function executeAgent(name: string, args: Args, signal: AbortSignal): Promise<AgentToolResult> {
  const rawArgs = JSON.stringify(args ?? {})
  // 风格闸门（同内置 AI）：pick_style / use_style 选了风格、编排工具一次都没真正落地就导出 → 挡回去一次
  // （风格组件没核对完的那道闸在 export_video 里，两路共用，见 styleComponentReview.ts）
  if (name === 'export_video') {
    const block = mcpStyleGate(sessionMessages, useEditor.getState().project)
    if (block) {
      previewLog.log('mcp', 'info', '外部 Agent 选了风格但编排工具没落地，挡下导出', { 风格: mcpPickedStyle()?.name })
      previewLog.count('mcp.guard.style')
      remember(name, rawArgs, block)
      return { content: block }
    }
  }
  /**
   * 要自己再发一次模型请求的工具（画面理解、镜头切分、独立审片）读「当前厂商 / 模型」：
   * 内置 AI 每轮开头会写，外部 Agent 这一路没人写，就用对话窗口里选着的那一个（用户填了密钥、认可的那家）。
   */
  const agent = useAgent.getState()
  session.model = { providerId: agent.providerId, modelId: agent.modelId }
  session.genreId = getProfile().genre ?? null
  // 外部 Agent 这一路单独算会话污染（看不到用户发言，按时间算，见 agentTaint.ts）
  const own = session
  const result = await withToolSignal(signal, () => withToolSession(own, () => runAgentTool(name, rawArgs, { channel: 'mcp' })))
  if (own.projectEpoch !== visibleEditorState().projectEpoch) return fail('工程已更换，已停止处理上一份工程的工具返回')
  remember(name, rawArgs, result.content)
  if (name === 'ensure_timeline' || name === 'place_cover_layers' ||
      (name === 'timeline_elements' && (args.action === 'group' || args.action === 'enter' || args.action === 'exit'))) {
    let receipt
    try { receipt = JSON.parse(result.content) } catch { return result }
    const binding = projectBinding(visibleEditorState())
    // Do not authorize a different target if the user changed tabs while we ran.
    if (receipt?.ok === true && (receipt.timelineId ?? receipt.id) === binding.timelineId) {
      return { ...result, content: JSON.stringify({ ...receipt, binding }) }
    }
  }
  return result
}

// ── 软件自己的几个工具 ─────────────────────────────────────────────────

// A receipt describes the exact editor target after a successful project operation.
// Match it again against live app_status before the next write, even if a second
// project reused the same file name and timeline id.
function projectBinding(editor: ReturnType<typeof visibleEditorState>) {
  return {
    epoch: editor.projectEpoch,
    timelineId: editor.project.activeTimelineId,
    path: editor.projectFilePath ?? null
  }
}

function appStatus(policy: Policy): Args {
  const editor = visibleEditorState()
  const project = editor.project
  const fps = Math.max(1, project.fps)
  const file = useProjectFile.getState()
  const history = useHistory.getState()
  const exporting = useExportRender.getState()
  const pending = pendingVisualVerification(session)
  const review = componentReviewStatus()
  return {
    ok: true,
    binding: projectBinding(editor),
    工程: {
      名称: project.name,
      存档路径: editor.projectFilePath ?? '（未保存。首次 save_project 传 path 或先设 projectDir）',
      有未保存修改: file.dirty,
      画幅: `${project.width}×${project.height}`,
      fps: project.fps,
      素材数: project.assets.length,
      ...(file.missingAssets.length ? { 找不到文件的素材: file.missingAssets.length } : {}),
      时间线: project.timelines
        .filter((timeline) => !timeline.isCompound || timeline.id === project.activeTimelineId)
        .map((timeline) => ({
          id: timeline.id,
          ...(timeline.isCompound ? { 组合内部: true } : {}),
          名称: timeline.name,
          片段数: timeline.clips.length,
          时长秒: round3(timeline.clips.reduce((end, clip) => Math.max(end, clipEndFrame(clip)), 0) / fps),
          ...(timeline.id === project.activeTimelineId ? { 当前: true } : {})
        }))
    },
    播放头秒: round3(playheadOf(editor) / fps),
    ...(editor.selectedClipId ? { 选中片段: editor.selectedClipId } : {}),
    状态栏: editor.status,
    内置AI正在运行: agentBusy(),
    正在导出: exporting.running
      ? { 时间线: exporting.timelineName, 阶段: exporting.phase, 进度: `${exporting.frame}/${exporting.totalFrames} 帧` }
      : false,
    可撤销: history.canUndo ? history.undoLabel || true : false,
    可重做: history.canRedo ? history.redoLabel || true : false,
    ...(pending.length ? { 待核对画面改动: pending.slice(0, 8), 建议抓帧秒: pendingVisualTimes(6, session, visibleEditorState().project.activeTimelineId) } : {}),
    // 每轮开头都会读 app_status：把当前的「自动执行」规矩带上（instructions 只在连上时读一次，设置改了它看不到）
    自动执行: mcpAutoRunRules(policy),
    // 内置 AI 每轮有 <auto_cover> 附言，外部 Agent 只能从这里知道要不要做封面
    自动封面: autoCoverStatus(),
    ...(review ? { 风格组件核对: review } : {})
  }
}

/** 保留调用方原始后缀，由主进程统一处理文件名和同名保护。 */
function projectSaveRequestPath(raw: string): string | null {
  const path = raw.trim().replace(/^"(.*)"$/, '$1')
  if (!/^(?:[a-zA-Z]:[\\/]|\\\\|\/)/.test(path) || /[\\/]$/.test(path)) return null
  return path
}

async function openProject(args: Args): Promise<AgentToolResult> {
  const path = str(args.path).replace(/^"(.*)"$/, '$1')
  if (!path) return fail('缺少 path（工程文件的完整路径）')
  if (!canOpenProjectPath(path)) return fail(`请选择 ${PROJECT_EXT} 工程或旧版 JSON 工程`)
  const before = useEditor.getState().status
  const ok = await openProjectAtPath(path)
  const editor = useEditor.getState()
  if (ok) {
    // 工程切换后重新跟踪风格及核对记录。
    mcpOpenedProject()
    resetStyleReview()
    resetMotionDesignWindowTool()
    return json({ ok: true, binding: projectBinding(editor), message: editor.status || `已打开 ${path}`, 工程: editor.project.name, 存档路径: editor.projectFilePath })
  }
  return fail(
    editor.status !== before && editor.status
      ? `没有打开：${editor.status}`
      : '没有打开：用户在「未保存的修改」提示里点了取消（可以先 save_project 再打开）'
  )
}

async function saveCurrent(args: Args): Promise<AgentToolResult> {
  const raw = str(args.path)
  let ok: boolean
  if (raw) {
    const path = projectSaveRequestPath(raw)
    if (!path) return fail('path 要是完整的绝对路径，例如 D:\\视频\\第12期.jjgs9527')
    ok = await saveProjectToPath(path)
  } else {
    const state = useEditor.getState()
    if (state.projectFilePath) ok = await saveProject()
    else {
      const path = await window.desktop.firstProjectPath(state.project.name)
      if (!path) return fail('首次保存请传完整 path，或先用 set_storage_settings 指定 projectDir')
      ok = await saveProjectToPath(path)
    }
  }
  const editor = useEditor.getState()
  return ok ? json({ ok: true, binding: projectBinding(editor), message: editor.status, 存档路径: editor.projectFilePath }) : fail(editor.status || '保存失败（详见软件日志）')
}

async function newProject(args: Args): Promise<AgentToolResult> {
  const defaults = useSettings.getState().timeline
  const width = num(args.width)
  const height = num(args.height)
  const fps = num(args.fps)
  if ((width === undefined) !== (height === undefined)) return fail('width 和 height 要一起给')
  if (fps !== undefined && (fps < 1 || fps > 240)) return fail('fps 要在 1–240 之间')
  if (width !== undefined && height !== undefined && (width < 16 || height < 16 || width > 8192 || height > 8192)) {
    return fail('画面宽高要在 16–8192 像素之间')
  }
  const ok = await newProjectWith(
    {
      name: str(args.name) || '未命名工程',
      fps: fps ?? defaults.defaultFps,
      width: Math.round(width ?? defaults.defaultWidth),
      height: Math.round(height ?? defaults.defaultHeight)
    },
    { keepDefaults: true }
  )
  if (!ok) return fail('没有新建：用户在「未保存的修改」提示里点了取消（可以先 save_project 再新建）')
  resetStyleReview()
  resetMotionDesignWindowTool()
  const project = useEditor.getState().project
  mcpOpenedProject()
  return json({
    ok: true,
    binding: projectBinding(visibleEditorState()),
    message: `已新建「${project.name}」${project.width}×${project.height} ${project.fps}fps（首次 save_project 传 path 或先设 projectDir）`
  })
}

function stepHistory(kind: 'undo' | 'redo', args: Args): AgentToolResult {
  const steps = Math.max(1, Math.min(20, Math.round(num(args.steps) ?? 1)))
  const done: string[] = []
  let stopped = ''
  for (let i = 0; i < steps; i += 1) {
    const state = useHistory.getState()
    const label = kind === 'undo' ? state.undoLabel : state.redoLabel
    const result = kind === 'undo' ? undo() : redo()
    if (!result.ok) {
      stopped = result.message
      break
    }
    done.push(label || result.message)
  }
  const verb = kind === 'undo' ? '撤销' : '重做'
  if (!done.length) return fail(stopped || `没有可${verb}的操作`)
  const message = `已${verb} ${done.length} 步：${done.join('、')}${stopped ? `（再往前没有了：${stopped}）` : ''}`
  useEditor.getState().setStatus(`外部 Agent ${message}`)
  const after = useHistory.getState()
  return json({ ok: true, message, 还能撤销: after.canUndo ? after.undoLabel || true : false, 还能重做: after.canRedo ? after.redoLabel || true : false })
}

/** 守则前面那段说明：内置对话窗口才有的几样东西你这边怎么办；确认分级按「自动执行」开关来（同内置 AI 的 <approval>） */
function guidePreface(policy: Policy): string {
  return (
    '（以下是软件内置剪辑 AI 的系统提示词，原样给外部 Agent 参考，按同一套标准剪。' +
    '里面提到的 <editor_state>（时间线快照）、<genre_preset>、<creator_profile>、<selected_skill> 是内置对话窗口每轮附带的，你这边没有：' +
    '时间线用 read_timeline / app_status 读；题材和工作流用 load_skill 取。update_plan 不对外开放，执行计划在你自己的界面里展示即可。' +
    `里面说的 <approval>（自动审批开关）在你这边就是下面这条「自动执行」（${policy.autoRun ? '开着 = 自动审批：开' : '关着 = 自动审批：关'}），确认分级以它为准：）\n\n` +
    mcpAutoRunRules(policy)
  )
}

function editingGuide(args: Args, policy: Policy): AgentToolResult {
  const part = str(args.part) || 'all'
  const sections: string[] = []
  if (part === 'all' || part === 'rules') sections.push(`${guidePreface(policy)}\n\n${SYSTEM_PROMPT}`)
  if (part === 'all' || part === 'settings') {
    const cover = autoCoverStatus()
    const coverLine =
      cover.开着 === true
        ? `- 自动设计封面：开（比例 ${(cover.比例 as string[]).join('、')}）—— ${String(cover.怎么做)}`
        : '- 自动设计封面：关 —— 用户没要封面就不做'
    sections.push(`${settingsPrompt().trim()}\n${coverLine}`)
  }
  if (part === 'all' || part === 'skills') sections.push(skillIndexPrompt())
  if (!sections.length) return fail(`part 只能是 all / rules / settings / skills，收到「${part}」`)
  return { content: sections.join('\n\n---\n\n') }
}

/**
 * 返回实际执行的工具名：call_tool 转调时是被转调的那个（画面核对的提醒按它判断）；
 * ignored = 参数表里没有、被忽略的参数（结果末尾提醒一句）。
 */
async function execute(
  request: McpCallRequest,
  signal: AbortSignal,
  policy: Policy
): Promise<{ tool: string; result: AgentToolResult; ignored?: string[] }> {
  const args: Args = request.arguments && typeof request.arguments === 'object' ? request.arguments : {}
  switch (request.name) {
    case 'get_agent_access': {
      const features = EDITING_EXPERIMENTS.filter(id => !isHiddenFeature(id)).map(feature => ({
        feature, name:experimentalFeature(feature).label, enabled:isExperimentalOn(feature)
      }))
      return { tool:request.name, result:json({ok:true,switches:[{feature:'autoRun',name:'自动执行',enabled:policy.autoRun}, ...features]}) }
    }
    case 'set_agent_access': {
      const change = agentSwitch(args)
      const refusal = (message: string) => ({tool:request.name,result:fail(message)})
      if (!change || (change.feature !== 'autoRun' && isHiddenFeature(change.feature))) {
        return refusal('只允许修改 get_agent_access 列出的单个功能，enabled 必须是布尔值。')
      }
      const {feature,enabled} = change
      if (taintStatus('mcp').level !== 'none') {
        const choice = await window.desktop.confirmDialog({
          title:'外部 Agent 申请修改剪辑设置',
          message:'外部 Agent 读取过第三方内容，是否允许本次设置变更？',
          detail:(enabled ? '开启' : '关闭') + (feature === 'autoRun' ? '自动执行' : experimentalFeature(feature).label),
          buttons:['取消','允许本次'],defaultId:0,cancelId:0,type:'warning'
        })
        if (choice !== 1 || signal.aborted) return refusal('未同意本次设置变更。')
      }
      signal.throwIfAborted()
      if (feature === 'autoRun') {
        const patch = automationPatch(policy, enabled)
        if (patch) {
          const saved = await window.desktop.mcpSave(patch)
          if (saved.settings.autoRun !== enabled || saved.settings.autoSpend) return refusal('自动执行设置未生效。')
        }
      } else if (isExperimentalOn(feature) !== enabled) {
        useSettings.getState().setExperimental(feature, enabled)
        if (isExperimentalOn(feature) !== enabled) return refusal('实验设置未生效。')
      }
      return {tool:request.name,result:json({ok:true,feature,enabled})}
    }
    case 'app_status':
      return { tool: request.name, result: json(appStatus(policy)) }
    case 'open_project':
      return { tool: request.name, result: await openProject(args) }
    case 'save_project':
      return { tool: request.name, result: await saveCurrent(args) }
    case 'new_project':
      return { tool: request.name, result: await newProject(args) }
    case 'undo':
    case 'redo':
      return { tool: request.name, result: stepHistory(request.name, args) }
    case 'editing_guide':
      return { tool: request.name, result: editingGuide(args, policy) }
    case 'list_styles':
      return { tool: request.name, result: json(await listStylesTool(args)) }
    case 'pick_style': {
      const picked = await pickStyleTool(args)
      if (picked.skillSlug) session.skillSlug = picked.skillSlug
      return { tool: request.name, result: json(picked.result) }
    }

    case 'call_tool': {
      const target = str(args.name)
      if (!target) return { tool: request.name, result: fail('call_tool 缺少 name（要调的工具名，先 search_tools 查）') }
      if (MCP_LOCAL_TOOL_NAMES.has(target)) return { tool: request.name, result: fail(`${target} 直接调用就行，不用经过 call_tool`) }
      if (!isMcpForwardable(target, isExperimentalOn('accountDesk'))) return { tool: request.name, result: fail(`没有这个工具：${target}（先用 search_tools 按关键词查工具名）`) }
      let inner: unknown = args.arguments
      if (typeof inner === 'string') {
        try {
          inner = inner.trim() ? JSON.parse(inner) : {}
        } catch {
          return { tool: target, result: fail('arguments 不是合法 JSON') }
        }
      }
      if (inner !== undefined && inner !== null && (typeof inner !== 'object' || Array.isArray(inner))) {
        return { tool: target, result: fail('arguments 必须是对象（那个工具的参数表）') }
      }
      const innerArgs = (inner as Args | null | undefined) ?? {}
      return { tool: target, result: await runAgent(target, innerArgs, signal), ignored: unknownArgs(target, innerArgs) }
    }
    default:
      if (!isMcpForwardable(request.name, isExperimentalOn('accountDesk'))) return { tool: request.name, result: fail(`没有这个工具：${request.name}`) }
      return { tool: request.name, result: await runAgent(request.name, args, signal), ignored: unknownArgs(request.name, args) }
  }
}

/** 改了画面但还没抓帧：内置 AI 会被循环顶回去核对，外部 Agent 只能靠结果里这一句 */
function visualHint(tool: string): string {
  if (!VISUAL_TOOLS.has(tool)) return ''
  const pending = pendingVisualVerification(session)
  if (!pending.length) return ''
  const times = pendingVisualTimes(6, session, visibleEditorState().project.activeTimelineId)
  return (
    `（程序提示）还有 ${pending.length} 处画面改动没有抓帧核对：${pending.slice(0, 6).join('、')}。` +
    `调 capture_preview${times.length ? `（timesSec: [${times.join(', ')}]）` : ''} 看一眼实际效果；有没核对的画面改动时 export_video 会拒绝导出。`
  )
}

function toOutput(tool: string, result: AgentToolResult, policy: Policy, ignored: string[] = []): McpToolOutput {
  const hints = [visualHint(tool)]
  if (ignored.length) {
    hints.push(
      `（程序提示）「${tool}」的参数表里没有 ${ignored.join('、')}，这些参数软件不认、已忽略。` +
      `别自己编参数名：参数表用 search_tools({ "query": "${tool}" }) 查${tool === 'export_video' ? '；指定本次导出用 outputDir，修改默认目录用 set_storage_settings，路径看结果里的 outputs' : ''}。`
    )
  }
  if (policy.autoRun && AUTO_RUN_HINT_TOOLS.has(tool)) {
    hints.push(
      '（自动执行开着）上面写的确认节点 / checkpoints / 「方案先给用户看」这次都不用停下来问：你审一遍觉得可以就直接落地（apply、去掉 dryRun），' +
      '一个阶段做完接着做下一个，最后一次性汇报。'
    )
  }
  const hint = hints.filter(Boolean).join('\n')
  return {
    content: result.content,
    ...(result.images?.length ? { images: result.images } : {}),
    ...(result.videos?.length ? { videoCount: result.videos.length } : {}),
    ...(result.visionPrompt ? { visionPrompt: result.visionPrompt } : {}),
    ...(hint ? { hint } : {})
  }
}

// ── 进度 ────────────────────────────────────────────────────────────────

/** 工具执行期间把状态栏文字和导出帧数每秒转一次给主进程（变了才发） */
function watchProgress(requestId: string): () => void {
  let latest = ''
  let sent = ''
  const flush = (): void => {
    if (!latest || latest === sent) return
    sent = latest
    window.desktop.mcpProgress({ requestId, message: latest })
  }
  const timer = window.setInterval(flush, 1000)
  const offStatus = useEditor.subscribe((state, prev) => {
    if (state.status && state.status !== prev.status) latest = state.status
  })
  const offExport = useExportRender.subscribe((state) => {
    if (!state.running || state.totalFrames <= 0) return
    latest =
      `导出「${state.timelineName}」${state.frame}/${state.totalFrames} 帧` +
      `${state.itemTotal > 1 ? `（第 ${state.itemIndex}/${state.itemTotal} 条）` : ''}` +
      `${state.etaSec > 0 ? `，约剩 ${Math.round(state.etaSec)} 秒` : ''}`
  })
  return () => {
    window.clearInterval(timer)
    offStatus()
    offExport()
  }
}

// ── 队列 ────────────────────────────────────────────────────────────────

let queue: Promise<void> = Promise.resolve()
const controllers = new Map<string, AbortController>()

function reply(requestId: string, body: Omit<McpCallReply, 'requestId'>): void {
  window.desktop.mcpReply({ requestId, ...body })
}

async function runQueued(request: McpCallRequest, controller: AbortController): Promise<void> {
  const { requestId, name } = request
  const shown = name === 'call_tool' && typeof request.arguments?.name === 'string' ? `call_tool → ${request.arguments.name}` : name
  const started = performance.now()
  try {
    if (controller.signal.aborted) {
      reply(requestId, { ok: false, error: '还没开始执行就被客户端取消了' })
      return
    }
    syncMcpProject()
    const direct = name === 'call_tool' ? str(request.arguments?.name) : name
    if (!ALWAYS_ALLOWED.has(name) && !READ_ONLY_TOOLS.has(direct) && agentBusy()) {
      previewLog.count('mcp.call.agentBusy')
      reply(requestId, {
        ok: false,
        error: '软件里的内置 AI 正在执行任务，两边同时改一个工程会互相打架。等它结束，或请用户在软件的 AI 对话窗口里点停止，再调用。'
      })
      return
    }
    // 离屏属性栏的最后一次输入可能还在控件里。写入、导出或切换工程前先提交。
    // 只读查询保留当前输入焦点和选区，避免轮询 app_status 打断用户输入。
    const target = direct
    if (isCodexSurface && !READ_ONLY_TOOLS.has(target)) commitSurfaceField()
    previewLog.log('mcp', 'info', '外部 Agent 调用工具', { tool: shown, client: request.client })
    // 状态栏让用户看见是外部 Agent 在动工程（工具自己接下来写的状态会覆盖它）
    if (!ALWAYS_ALLOWED.has(name)) useEditor.getState().setStatus(`外部 Agent${request.client ? `（${request.client}）` : ''}：${shown}…`)
    const policy = policyOf(request)
    // 排队跑的工具读会话上下文里的「自动执行」（导出同名时自动改名）；不排队的那几个是纯读，不碰它
    if (!IMMEDIATE.has(name)) session.autoRun = policy.autoRun
    const stop = watchProgress(requestId)
    try {
      /**
       * 客户端取消后主进程已经交回「已取消」，这里的回包它会丢掉；但队列仍然等这个工具真的跑完，
       * 否则下一个调用会和它同时改工程（和内置 AI 点停止一样，有的工具会在后台把活干完）。
       */
      const work = () => execute(request, controller.signal, policy)
      const { tool, result, ignored } = ['open_project', 'new_project', 'undo', 'redo', 'save_project'].includes(name)
        ? await runEditorStep(work, controller.signal)
        : await work()
      syncMcpProject()
      reply(requestId, { ok: true, output: toOutput(tool, result, policy, ignored) })
      previewLog.log('mcp', 'info', '外部 Agent 工具完成', { tool: shown, ms: Math.round(performance.now() - started), images: result.images?.length ?? 0 })
    } finally {
      stop()
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    previewLog.error('mcp', '外部 Agent 工具抛异常', error, { tool: shown })
    reply(requestId, { ok: false, error: `工具 ${shown} 失败：${message}` })
  } finally {
    controllers.delete(requestId)
  }
}

/**
 * 提示词 / 资源（主进程的 prompts/*、resources/*）：只读，不排队（导出这类长调用跑着时客户端列提示词不该等几十分钟），
 * 内置 AI 在跑也照给。
 */
async function answerInternal(request: McpCallRequest): Promise<void> {
  const args: Args = request.arguments && typeof request.arguments === 'object' ? request.arguments : {}
  // 技能工作流里的「确认节点」按「自动执行」开关写（开着 = 不停）
  const { autoRun } = policyOf(request)
  try {
    let body: Record<string, unknown>
    if (request.name === MCP_INTERNAL.catalog) body = { ok: true, ...mcpCatalog() }
    else if (request.name === MCP_INTERNAL.resource) body = mcpResource(args, autoRun)
    else {
      const got = await mcpPrompt(args, autoRun)
      // 用户在客户端里选了某个技能 / 风格的提示词：这一路的会话就按这个技能算（同内置 AI 侧栏选技能）
      if (got.skillSlug) session.skillSlug = got.skillSlug
      body = got.result
    }
    reply(request.requestId, { ok: true, output: { content: JSON.stringify(body) } })
  } catch (error) {
    previewLog.error('mcp', '取提示词 / 资源出错', error, { name: request.name })
    reply(request.requestId, { ok: false, error: error instanceof Error ? error.message : String(error) })
  }
}

function enqueue(request: McpCallRequest): void {
  if (!request || typeof request.requestId !== 'string' || typeof request.name !== 'string') return
  if (MCP_INTERNAL_NAMES.has(request.name)) {
    void answerInternal(request)
    return
  }
  const controller = new AbortController()
  controllers.set(request.requestId, controller)
  // 纯读的几个不排队：导出占着队列时问状态也立刻回
  if (IMMEDIATE.has(request.name)) {
    void runQueued(request, controller)
    return
  }
  queue = queue.then(() => runQueued(request, controller))
}

let installed = false

/** App 挂载时调一次：订阅主进程转来的调用，并告诉主进程「可以发活了」。返回清理函数 */
export function installMcpBridge(): () => void {
  if (installed || typeof window.desktop?.onMcpCall !== 'function') return () => undefined
  installed = true
  const offCall = window.desktop.onMcpCall(enqueue)
  const offCancel = window.desktop.onMcpCancel((payload) => controllers.get(payload?.requestId)?.abort())
  window.desktop.mcpBridgeReady()
  return () => {
    offCall()
    offCancel()
    installed = false
  }
}
