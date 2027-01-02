import { OPEN_APP_VERSION } from '../../../shared/versionLabel'
import { revealTimeline } from '../layout/flexLayout'
import './AgentTargets.css'
import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ClipboardEvent,
  type DragEvent,
  type FocusEvent,
  type KeyboardEvent,
  type ReactElement
} from 'react'
import {
  API_PROVIDERS,
  FALLBACK_MODELS,
  modelsOfKind,
  isChatProvider,
  providerReadiness,
  type ApiProviderId
} from '../../../shared/apiSettings'
import { agentProvider, agentSelection, isAgentProvider } from '../../../shared/localAgents'
import { AgentModelPicker, useAgentModels } from './AgentModelPicker'
import { AgentConnections, useAgentConnections } from './AgentConnections'
import { useApiSettings } from '../lib/useApiSettings'
import { MAX_DRAFT_TEXTS, useAgent, type AgentHubTab } from '../store/agentStore'
import { useAiEvalProgress } from '../lib/aiEvalProgress'

/** 一键任务「AI 剪辑大测评」：点它先开设置窗口（AiEvalSetupDialog） */
const AI_EVAL_WORKFLOW = 'wf-ai-eval'
import { agentPlanSnapshot, subscribeAgentPlan, type AgentPlanStep } from '../lib/agentPlan'
import { findSkill } from '../lib/agentSkills'
import { usePluginAi } from '../lib/pluginTools'
import { DOC_PICKER_EXTENSIONS } from '../../../shared/documentText'
import { agentAttachmentSink, attachBlobToChat, attachPathToChat, attachTextToChat, sendCompositeFrameToChat } from '../lib/chatAttach'
import { ASSET_DND, droppedFilePaths, readAssetId } from '../lib/dnd'
import { uiFail } from '../lib/uiLog'
import { buildChatReport } from '../lib/chatReport'
import { useEditor } from '../store'
import { useSettings } from '../store/settingsStore'
// 思考块 / 工具卡 / 运行状态条与动效设计窗口共用，见 AgentThread.tsx
import { RunStatusBar, ThinkingBlock, ToolRow } from './AgentThread'
import { ManualUploadReply } from './ManualUploadReply'
import { appendManualUploads } from '../../../shared/manualUpload'
import { DraftAttachmentStrip, MessageImages, MessageTexts } from './ChatAttachments'
import { AgentSkillsTab } from './AgentSkillsTab'
import { AgentSkillPreviews } from './AgentSkillPreviews'
import { AgentProfileTab } from './AgentProfileTab'
import { SKILL_CATEGORY_LABEL, skillCategory, type SkillCategory } from '../lib/skillCategory'
import { getProfile, subscribeProfile } from '../lib/creatorProfile'
import { GENRE_PRESETS, genrePreset, isGenreId } from '../lib/genrePresets'
import { contextWindowOf } from '../lib/agentHistory'
import { formatTokens, runStatsLine, runStatsTitle } from '../lib/agentRunStats'
import {
  THINKING_UNSUPPORTED_HINT,
  effectiveThinkingChoice,
  isThinkingChoice,
  thinkingOptions,
  thinkingVendorNote,
  type ThinkingOption
} from '../../../shared/thinking'

/**
 * 这些工具只读、不改工程：重试前判断「上一轮有没有动过时间线」时不算它们。
 * 和循环判「还在推进、该不该自动延长轮数」是同一份口径，放在 agentLoopPolicy 里。
 */
import { READ_ONLY_TOOL, continueCardText } from '../lib/agentLoopPolicy'

/** 一段会话里「最后一条用户消息之后」成功改过工程的工具步数 */
function editsAfterLastUser(messages: Array<{ role: string; toolName?: string; toolOk?: boolean }>): number {
  let count = 0
  for (let index = messages.length - 1; index >= 0; index -= 1) {
    const item = messages[index]
    if (!item || item.role === 'user') break
    if (item.role === 'tool' && item.toolOk !== false && item.toolName && !READ_ONLY_TOOL.test(item.toolName)) count += 1
  }
  return count
}

/** 会话标题：双击改名 */
function ChatTitle({
  title,
  editing,
  onStart,
  onCommit
}: {
  title: string
  editing: boolean
  onStart: () => void
  onCommit: (value: string | null) => void
}) {
  if (editing) {
    return (
      <input
        className="agent-rename"
        defaultValue={title}
        autoFocus
        maxLength={60}
        aria-label="会话标题"
        onClick={(event) => event.stopPropagation()}
        onBlur={(event) => onCommit(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Enter') event.currentTarget.blur()
          if (event.key === 'Escape') onCommit(null)
        }}
      />
    )
  }
  return (
    <span title={`${title}\n双击改名`} onDoubleClick={onStart}>
      {title}
    </span>
  )
}

const MEDIA_EXTENSIONS = ['png', 'jpg', 'jpeg', 'webp', 'bmp', 'gif', 'mp4', 'mov', 'm4v', 'mkv', 'webm', 'avi', 'flv', 'wmv', 'mts']

/** 「＋ 附件」按钮的文件类型过滤：默认一组全都能选，也可以切到只看某一类 */
/** 音频：克隆音色（clone_voice）、导入素材都从这里附 */
const AUDIO_EXTENSIONS = ['wav', 'mp3', 'm4a', 'aac', 'flac', 'ogg', 'opus', 'wma', 'aif', 'aiff']
const ATTACH_FILTERS = [
  { name: '图片、视频、音频、文档和文本', extensions: [...MEDIA_EXTENSIONS, ...AUDIO_EXTENSIONS, ...DOC_PICKER_EXTENSIONS] },
  { name: '图片和视频', extensions: MEDIA_EXTENSIONS },
  { name: '音频（克隆音色用）', extensions: AUDIO_EXTENSIONS },
  { name: '文档和文本（Word / Excel / PDF / txt / md / 代码 / 字幕…）', extensions: DOC_PICKER_EXTENSIONS },
  { name: '所有文件（能读出文字的都行）', extensions: ['*'] }
]

/**
 * 粘贴的文字超过这么长就当成附件（输入框里只留一个附件条），不整段塞进输入框。
 * 几千字的稿子铺满输入框既没法编辑也看不见自己要问什么。
 */
const LONG_PASTE_CHARS = 2000

/** 素材库里能读出文字的素材文件（字幕文件） */
const TEXT_ASSET_FILE = /\.(srt|vtt|ass|ssa|lrc|txt|md)$/i

/** 拖进来的东西是不是文件 / 素材库里的素材（普通文字拖拽照常交给输入框） */
function isAttachDrag(event: DragEvent<HTMLElement>): boolean {
  const types = Array.from(event.dataTransfer.types)
  return types.includes('Files') || types.includes(ASSET_DND)
}

/**
 * 输入框右下角的上下文额度：左边一个小圆环、右边百分比（不放圈里），这个会话最近一次请求占了模型上下文窗口的多少。
 *
 * 用的是厂商回报的输入 + 输出 token（输入 = 当时整段上下文：系统提示、工具清单、历史、工具结果）。
 * 厂商的余额 / 套餐额度拿不到（各家口径不同，也没有给 API key 用的查询接口），这里只显示上下文，title 里写清楚口径。
 * 窗口在模型清单里没标注时按厂商估算，title 里注明「估算」。
 */
function ContextRing({
  usage,
  windowTokens,
  estimated,
  live
}: {
  usage: { inputTokens?: number; outputTokens?: number } | undefined
  windowTokens: number
  estimated: boolean
  live: boolean
}) {
  const used = (usage?.inputTokens ?? 0) + (usage?.outputTokens ?? 0)
  const known = used > 0
  const ratio = known ? Math.min(1, used / windowTokens) : 0
  // 有用量但不到 1% 时显示 <1%，别显示成 0% 让人以为没在算
  const pct = !known ? '—' : ratio > 0 && ratio < 0.01 ? '<1%' : `${Math.round(ratio * 100)}%`
  const level = ratio >= 0.85 ? 'is-high' : ratio >= 0.6 ? 'is-mid' : ''
  const radius = 14
  const circumference = 2 * Math.PI * radius
  const title = [
    `上下文额度：${known ? `已用 ${formatTokens(used)} / ${formatTokens(windowTokens)} token（${pct}）` : '这个会话还没有用量数据（发出第一条消息后显示）'}`,
    `窗口 ${formatTokens(windowTokens)} token${estimated ? '（模型清单里没标注，按厂商估算）' : ''}`,
    '按最近一次请求算：输入（整段上下文）+ 输出。快满时会话前面的历史会被裁掉，可以开个新对话接着做。',
    '账户余额 / 套餐额度各家口径不同、软件拿不到实时数据，去厂商控制台看。'
  ].join('\n')
  return (
    <div
      className={`agent-ctx-ring ${level}${live ? ' is-live' : ''}`}
      role="meter"
      aria-label="上下文额度"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(ratio * 100)}
      aria-valuetext={known ? `已用 ${pct}` : '还没有用量数据'}
      title={title}
    >
      <svg className="agent-ctx-ring__dial" viewBox="0 0 34 34" aria-hidden="true">
        <circle className="agent-ctx-ring__track" cx="17" cy="17" r={radius} />
        {/* 0 的时候不画：圆头线帽画 0 长度也会留一个点 */}
        {ratio > 0 ? (
          <circle
            className="agent-ctx-ring__bar"
            cx="17"
            cy="17"
            r={radius}
            strokeDasharray={`${Math.max(0.5, circumference * ratio).toFixed(2)} ${circumference.toFixed(2)}`}
            transform="rotate(-90 17 17)"
          />
        ) : null}
      </svg>
      <span className="agent-ctx-ring__pct">{pct}</span>
    </div>
  )
}

/** 把相邻的同组选项包进 optgroup（DeepSeek 的 low / high / max 归在「每轮思考 · 强度」下） */
function thinkingOptionNodes(options: ThinkingOption[]): ReactElement[] {
  const nodes: ReactElement[] = []
  for (let index = 0; index < options.length;) {
    const group = options[index]?.group
    if (!group) {
      const item = options[index] as ThinkingOption
      nodes.push(
        <option key={item.value} value={item.value}>
          {item.label}
        </option>
      )
      index += 1
      continue
    }
    const members: ThinkingOption[] = []
    while (index < options.length && options[index]?.group === group) {
      members.push(options[index] as ThinkingOption)
      index += 1
    }
    nodes.push(
      <optgroup key={group} label={group}>
        {members.map((item) => (
          <option key={item.value} value={item.value}>
            {item.label}
          </option>
        ))}
      </optgroup>
    )
  }
  return nodes
}

/**
 * 输入框右下角、上下文额度圈下面的深度思考档位。
 *
 * 能选哪几档按厂商官方文档来（见 shared/thinking.ts）：DeepSeek 有开关和 low / high / max 三档强度，
 * 小米 MiMo 只有开 / 关，别家还没接思考参数（下拉框置灰，按厂商默认）。
 * 存在设置里（和「设置 → AI 剪辑 → 深度思考」是同一项），所有对话窗口共用；运行中改，下一轮就生效。
 */
function ThinkingPicker({ providerId }: { providerId: string }): ReactElement {
  const choice = useSettings((state) => state.ai.agentThinking)
  const setAi = useSettings((state) => state.setAi)
  const options = thinkingOptions(providerId)
  if (!options.length) {
    return (
      <label className="agent-think" title={THINKING_UNSUPPORTED_HINT}>
        <select value="" disabled aria-label="深度思考（这家厂商还没接入）">
          <option value="">厂商默认</option>
        </select>
      </label>
    )
  }
  // 档位是全局存的：MiMo 下存着的 max 显示成「每轮思考」，DeepSeek 下存着的「每轮思考」显示成默认强度 high
  const shown = effectiveThinkingChoice(choice, providerId)
  const current = options.find((item) => item.value === shown) ?? (options[0] as ThinkingOption)
  const forced = current.value !== 'auto' && current.value !== 'off'
  const title = [
    `深度思考：${current.label}`,
    current.hint,
    thinkingVendorNote(providerId),
    '和「设置 → AI 剪辑 → 深度思考」是同一项，所有对话窗口共用；运行中改，下一轮就生效。'
  ].join('\n')
  return (
    <label className={`agent-think${forced ? ' is-on' : ''}${current.value === 'off' ? ' is-off' : ''}`} title={title}>
      <select
        value={current.value}
        aria-label="深度思考"
        onChange={(event) => {
          const value = event.target.value
          if (isThinkingChoice(value)) setAi({ agentThinking: value })
        }}
      >
        {thinkingOptionNodes(options)}
      </select>
    </label>
  )
}

/** 「技能与任务」页左边那一列 */
const HUB_TABS: { id: AgentHubTab; label: string; title: string; category?: SkillCategory }[] = [
  { id: 'skills', label: '技能', title: '所有分类的技能总列表，可选中锁定、新建、导入、另存为我的技能或复制用法' },
  { id: 'tools', category: 'tool', label: SKILL_CATEGORY_LABEL.tool, title: '不直接出剪辑效果、干一件事的技能（清理口播、批量剪、补素材、一键成片、自检导出、封面…），带小样片' },
  { id: 'styles', category: 'style', label: SKILL_CATEGORY_LABEL.style, title: '按题材查看成片编排、局部效果与样片，进入风格列表选择使用范围' },
  { id: 'industrySkills', category: 'industry', label: SKILL_CATEGORY_LABEL.industry, title: '按行业和工作场景查看剪辑技能与风格' },
  { id: 'workflows', label: '一键任务', title: '点一下直接开跑一整条流程' },
  { id: 'profile', label: '画像', title: '创作者画像：账号定位、受众、风格和禁忌，AI 每次剪辑都会参考' }
]

/** 鼠标停在触发条上多久才展开（顺手划过去不弹），离开浮层多久收回（手抖出界一下不收） */
const DRAWER_OPEN_MS = 120
const DRAWER_CLOSE_MS = 260

/**
 * 对话页左边的会话列表浮层：鼠标停在左边那条细触发条上展开，移出浮层收回；
 * 点触发条（键盘 Tab 过去按回车）也能开关，焦点离开、按 Esc 收回。
 * 正在搜索 / 改名（输入框有焦点）时鼠标出界不收，免得打一半字没了；输完离开输入框再收。
 */
function useChatDrawer(): {
  open: boolean
  close: () => void
  hostProps: {
    onMouseEnter: () => void
    onMouseLeave: () => void
    onFocus: (event: FocusEvent<HTMLElement>) => void
    onBlur: (event: FocusEvent<HTMLElement>) => void
    onKeyDown: (event: KeyboardEvent<HTMLElement>) => void
  }
  railProps: { onMouseEnter: () => void; onClick: () => void }
} {
  const [open, setOpen] = useState(false)
  const timer = useRef<number | null>(null)
  /** 鼠标在触发条或浮层里 */
  const hover = useRef(false)
  /** 浮层里的输入框有焦点 */
  const typing = useRef(false)
  const clear = (): void => {
    if (timer.current !== null) window.clearTimeout(timer.current)
    timer.current = null
  }
  const later = (job: () => void, ms: number): void => {
    clear()
    timer.current = window.setTimeout(() => {
      timer.current = null
      job()
    }, ms)
  }
  const closeIfIdle = (ms: number): void => later(() => {
    if (!hover.current && !typing.current) setOpen(false)
  }, ms)
  useEffect(() => clear, [])
  const close = (): void => {
    clear()
    typing.current = false
    setOpen(false)
  }
  return {
    open,
    close,
    hostProps: {
      onMouseEnter: () => {
        hover.current = true
        // 浮层开着时移回来：取消正在等的收回（关着时只有停在触发条上才展开）
        if (open) clear()
      },
      onMouseLeave: () => {
        hover.current = false
        closeIfIdle(DRAWER_CLOSE_MS)
      },
      onFocus: (event) => {
        if (event.target instanceof HTMLInputElement) typing.current = true
      },
      onBlur: (event) => {
        if (event.target instanceof HTMLInputElement) typing.current = false
        // 焦点移到整块（触发条 + 浮层）外面了
        const next = event.relatedTarget
        if (!(next instanceof Node) || !event.currentTarget.contains(next)) closeIfIdle(0)
      },
      onKeyDown: (event) => {
        if (event.key !== 'Escape' || !open) return
        event.preventDefault()
        close()
        document.querySelector<HTMLTextAreaElement>('.agent-composer__row textarea')?.focus()
      }
    },
    railProps: {
      onMouseEnter: () => {
        hover.current = true
        if (!open) later(() => setOpen(true), DRAWER_OPEN_MS)
      },
      // 点一下也能开 / 关（触屏、或者鼠标停着没反应时）；键盘 Tab 过来按回车 / 空格同样是点
      onClick: () => {
        clear()
        setOpen((value) => !value)
      }
    }
  }
}

function PlanList({ steps }: { steps: AgentPlanStep[] }) {
  if (!steps.length) return null
  const doneCount = steps.filter((step) => step.status === 'done').length
  return (
    <div className="agent-plan">
      <header>
        执行计划
        <em>
          {doneCount}/{steps.length}
        </em>
      </header>
      <ol>
        {steps.map((step, index) => (
          <li key={`${step.title}-${index}`} className={`is-${step.status}`}>
            <i />
            <span>{step.title}</span>
            {step.note ? <em>{step.note}</em> : null}
          </li>
        ))}
      </ol>
    </div>
  )
}

export function AgentPanel({
  mode,
  onDock,
  onFloat,
  onClose
}: {
  mode: 'float' | 'docked'
  onDock?: () => void
  onFloat?: () => void
  onClose?: () => void
}) {
  const sideTab = useAgent((state) => state.sideTab)
  const hubTab = useAgent((state) => state.hubTab)
  const chats = useAgent((state) => state.chats)
  const activeChatId = useAgent((state) => state.activeChatId)
  const skills = useAgent((state) => state.skills)
  const workflows = useAgent((state) => state.workflows)
  const providerId = useAgent((state) => state.providerId)
  const modelId = useAgent((state) => state.modelId)
  const draft = useAgent((state) => state.draft)
  const run = useAgent((state) => state.run)
  const running = run.running
  const runs = useAgent((state) => state.runs)
  const pendingCount = Object.keys(runs).length
  const bindTimeline = useAgent((state) => state.bindTimeline)
  const timelines = useEditor((state) => state.project.timelines)
  const visibleTimeline = useEditor((state) => state.project.activeTimelineId)
  const selectedSkillId = useAgent((state) => state.selectedSkillId)
  const setSideTab = useAgent((state) => state.setSideTab)
  const setDraft = useAgent((state) => state.setDraft)
  const setModel = useAgent((state) => state.setModel)
  const newChat = useAgent((state) => state.newChat)
  const selectChat = useAgent((state) => state.selectChat)
  const deleteChat = useAgent((state) => state.deleteChat)
  const selectSkill = useAgent((state) => state.selectSkill)
  const runWorkflow = useAgent((state) => state.runWorkflow)
  const sendDraft = useAgent((state) => state.sendDraft)
  const resume = useAgent((state) => state.resume)
  const stop = useAgent((state) => state.stop)
  const attachCount = useAgent(
    (state) => state.draftImages.length + state.draftFiles.length + state.draftTexts.length
  )
  const setChatMode = useAgent((state) => state.setChatMode)
  const renameChat = useAgent((state) => state.renameChat)
  const setChatGenre = useAgent((state) => state.setChatGenre)
  const retryLast = useAgent((state) => state.retryLast)
  const editMessage = useAgent((state) => state.editMessage)
  const chatMarkdown = useAgent((state) => state.chatMarkdown)
  const profile = useSyncExternalStore(subscribeProfile, getProfile)
  /** 会话列表的搜索词（标题 + 正文） */
  const [chatQuery, setChatQuery] = useState('')
  /** 正在改名的会话 id */
  const [renamingId, setRenamingId] = useState<string | null>(null)
  // API 配置存盘后会自动重读（见 useApiSettings）：刚启用的厂商不用重启就能选
  const settings = useApiSettings('agent')
  const connection = useAgentConnections()
  const [showAgents, setShowAgents] = useState(false)
  const isAgent = isAgentProvider(providerId)
  const installed = connection.catalog?.items.filter(m => m.available) ?? []
  const activeAgent = agentSelection(providerId, modelId)
  const currentAgent = installed.find(m => m.id === activeAgent.id)
  const cliModels = useAgentModels(setModel)
  const chooseConnection = (id: string, model: string) => cliModels.connect(id, model, installed)
  const defaultChat = (id: string) => settings?.providers[id as ApiProviderId]?.fields.defaultModel?.trim() ?? ''
  const [attachBusy, setAttachBusy] = useState(false)
  const [dropOver, setDropOver] = useState(false)
  const scroller = useRef<HTMLDivElement>(null)
  /** 用户手动往上翻过就不要再抢滚动条 */
  const pinnedRef = useRef(true)

  const notify = (message: string): void => {
    if (message) useEditor.getState().setStatus(message)
  }

  /** 重试：上一轮已经改过工程的话先提醒 —— 重试不会自动撤销那些改动 */
  const onRetry = async (): Promise<void> => {
    const current = useAgent.getState().chats.find((item) => item.id === useAgent.getState().activeChatId)
    const edits = editsAfterLastUser(current?.messages ?? [])
    if (edits > 0) {
      const choice = await window.desktop.confirmDialog({
        title: '重试这一轮',
        message: `上一轮 AI 已经改过工程（${edits} 步）。重试不会自动撤销这些改动。`,
        detail: '想从头来：先取消，在时间线上按 Ctrl+Z 撤销这几步（每一步 AI 操作是一次撤销），再点重试。',
        buttons: ['取消', '保留改动，直接重试'],
        defaultId: 0,
        cancelId: 0,
        type: 'question'
      })
      if (choice !== 1) return
    }
    notify(retryLast().message)
  }

  /** 编辑某条用户消息：后面的历史会被删掉，先确认 */
  const onEdit = async (messageId: string): Promise<void> => {
    const current = useAgent.getState().chats.find((item) => item.id === useAgent.getState().activeChatId)
    const index = current?.messages.findIndex((item) => item.id === messageId) ?? -1
    const after = current ? current.messages.length - index - 1 : 0
    if (after > 0) {
      const choice = await window.desktop.confirmDialog({
        title: '编辑这条消息',
        message: `这条消息之后的 ${after} 条记录（回复、工具步骤）会从会话里删掉，文字和附件放回输入框。`,
        detail: '已经改过的时间线不会自动撤销，需要的话先在时间线上 Ctrl+Z。',
        buttons: ['取消', '编辑'],
        defaultId: 1,
        cancelId: 0,
        type: 'question'
      })
      if (choice !== 1) return
    }
    notify(editMessage(messageId).message)
  }

  const onExport = async (): Promise<void> => {
    const current = useAgent.getState().chats.find((item) => item.id === useAgent.getState().activeChatId)
    if (!current?.messages.length) {
      notify('这个会话还是空的')
      return
    }
    // 剪辑记录：每一步工具的完整入参和结果、最终时间线、用到的素材（反馈剪辑效果用，见 lib/chatReport.ts）
    const agent = useAgent.getState()
    const selected = findSkill(agent.selectedSkillId)
    let content: string
    try {
      content = buildChatReport(current, useEditor.getState().project, {
        appVersion: OPEN_APP_VERSION,
        skillName: (slug) => findSkill(slug)?.name,
        selectedSkill: selected?.slug,
        model: `${agent.providerId}/${agent.modelId}`
      })
    } catch (error) {
      // 记录拼不出来也别什么都不给：退回原来的聊天文字
      uiFail('agent', '剪辑记录生成失败，改导出聊天文字', error)
      content = chatMarkdown(current.id)
    }
    const stamp = new Date().toISOString().slice(0, 16).replace(/[-:T]/g, '')
    const result = await window.desktop.saveTextFile({
      title: '导出剪辑记录',
      defaultName: `剪辑记录-${(current.title || '对话').replace(/[\\/:*?"<>|]+/g, '_')}-${stamp}.md`,
      content
    })
    notify(result.message)
  }

  const onCopy = async (content: string): Promise<void> => {
    try {
      await navigator.clipboard.writeText(content)
      notify('已复制')
    } catch (error) {
      notify(uiFail('agent', '复制失败', error))
    }
  }

  /** 附件的异步动作（读图、渲染合成帧）期间按钮置灰，防止连点并发出好几张一样的图 */
  const runAttach = async (job: () => Promise<string>): Promise<void> => {
    setAttachBusy(true)
    try {
      notify(await job())
    } catch (error) {
      notify(uiFail('agent', '附件处理失败', error))
    } finally {
      setAttachBusy(false)
    }
  }

  /**
   * 粘贴：
   * - 文字：短的照常进输入框；很长的（稿子、文章、日志）当成文本附件，输入框里只留一个附件条；
   * - 资源管理器里复制的文件：按文件附（图片、视频、文档都行）；
   * - 纯截图：当附图。
   */
  const onPaste = (event: ClipboardEvent<HTMLTextAreaElement>): void => {
    const data = event.clipboardData
    const types = Array.from(data?.types ?? [])
    /**
     * 从 Word / Excel / 网页复制的内容会同时带一份「图片版」。那种时候用户要的是文字，
     * 截走图片、吞掉文字就不对了 —— 有文字就按文字处理。
     */
    const plain = data?.getData('text/plain') ?? ''
    // 只看纯文本有没有字：浏览器「复制图片」会带一段 <img> 的 HTML 但没有文字，那种要按图片附
    if (plain.trim()) {
      if (plain.length < LONG_PASTE_CHARS) return
      // 文本附件满了就照常粘进输入框，别把用户的文字吞掉
      if (useAgent.getState().draftTexts.length >= MAX_DRAFT_TEXTS) return
      event.preventDefault()
      const attached = attachTextToChat(plain)
      if (!attached.ok) {
        // 附件额度满了：退回成普通粘贴（接在输入框末尾）
        const current = useAgent.getState().draft
        setDraft(current ? `${current}\n${plain}` : plain)
      }
      notify(attached.message)
      return
    }
    if (types.includes('text/html') && !Array.from(data?.items ?? []).some((item) => item.kind === 'file')) return
    const files = Array.from(data?.items ?? [])
      .filter((item) => item.kind === 'file')
      .map((item) => item.getAsFile())
      .filter((file): file is File => Boolean(file))
    if (!files.length) return
    event.preventDefault()
    void runAttach(async () => {
      const sink = agentAttachmentSink(activeChatId)
      const messages: string[] = []
      for (const file of files.slice(0, 6)) {
        // 从资源管理器复制来的文件有真实路径：按文件附（文档也能读）；截图没有路径，按图片附
        let path = ''
        try {
          path = window.desktop.pathFromFile(file).trim()
        } catch {
          path = ''
        }
        if (path) messages.push(await attachPathToChat(path, { sink, reveal: false }))
        else if (file.type.startsWith('image/')) messages.push(await attachBlobToChat(file, '粘贴的截图', sink))
        else messages.push(`「${file.name || '粘贴的内容'}」没有附上：拿不到文件路径`)
      }
      return messages.join('；')
    })
  }

  /** 拖入：资源管理器里的图片 / 视频文件，或素材库里的素材 */
  const onDropAttach = (event: DragEvent<HTMLElement>): void => {
    setDropOver(false)
    if (!isAttachDrag(event)) return
    event.preventDefault()
    const assetId = readAssetId(event.dataTransfer)
    const items: Array<{ path: string; assetId?: string; name?: string }> = []
    if (assetId) {
      const asset = useEditor.getState().project.assets.find((item) => item.id === assetId)
      // 图片、视频直接附；字幕这类有文字文件的素材按文档读
      const readable =
        asset && (asset.kind === 'video' || asset.kind === 'image' || (Boolean(asset.path) && TEXT_ASSET_FILE.test(asset.path)))
      if (!asset || !readable) {
        notify('只能把图片、视频或字幕文件素材拖进对话框（音频请描述需求，让 AI 调工具去听）')
        return
      }
      // 素材库里的带上 assetId：剪辑模式下 AI 可以直接用它，不必再导入一遍
      items.push({ path: asset.path, assetId: asset.id, name: asset.name })
    } else {
      items.push(...droppedFilePaths(event.dataTransfer).map((path) => ({ path })))
    }
    if (!items.length) return
    void runAttach(async () => {
      const sink = agentAttachmentSink(activeChatId)
      const messages: string[] = []
      for (const item of items.slice(0, 6)) {
        messages.push(await attachPathToChat(item.path, { sink, reveal: false, assetId: item.assetId, name: item.name }))
      }
      return messages.join('；')
    })
  }

  const pickAttachment = (): void => {
    void runAttach(async () => {
      const sink = agentAttachmentSink(activeChatId)
      const paths = await window.desktop.pickPaths({
        title: '选择要给 AI 的文件（图片、视频、Word / Excel / PDF、文本、代码、字幕…，可多选）',
        filters: ATTACH_FILTERS
      })
      if (!paths.length) return ''
      const messages: string[] = []
      for (const path of paths.slice(0, 8)) messages.push(await attachPathToChat(path, { sink, reveal: false }))
      return messages.join('；')
    })
  }

  const plan = useSyncExternalStore(subscribeAgentPlan, () => agentPlanSnapshot(activeChatId))

  const chat = chats.find((item) => item.id === activeChatId) ?? chats[0]
  const learnMode = chat?.mode === 'learn'
  const targetId = chat?.timelineId ?? visibleTimeline
  const target = timelines.find((t) => t.id === targetId)
  const defaultApproval = useSettings((state) => state.ai.agentAutoApprove)
  const autoApprove = useAgent((state) => state.approvals[activeChatId] ?? defaultApproval)
  const setChatApproval = useAgent((state) => state.setChatApproval)
  /**
   * 厂商下拉：**已配置好的排在前面，没配好的标出原因**。
   *
   * 原来只按 `kind !== 'local'` 过滤，完全不看配置状态 —— 于是能从下拉框里选中一个
   * 没启用的厂商，选完面板才弹「『小米 MiMo』在 API 配置里是关闭状态」，
   * 发送按钮直接变灰。让用户先选、再告诉他这个不能选，是这里的问题。
   */
  const chatProviders = useMemo(() => {
    const list = API_PROVIDERS.filter((item) => isChatProvider(item)).map((item) => {
      const { ready, note } = providerReadiness(settings?.providers[item.id])
      return { id: item.id, name: item.name, ready, note }
    })
    // 稳定排序：已就绪的提到前面，同组内保持注册表原顺序
    return [...list.filter((item) => item.ready), ...list.filter((item) => !item.ready)]
  }, [settings])

  /**
   * 当前这套配置到底能不能发起对话。
   *
   * 和主进程 runAgentChatStream 的前置校验对齐：厂商要 enabled、密钥要填、模型要选出来。
   * 三者缺哪个都发不出去，所以这里逐个点名，而不是笼统说一句「未配置」。
   */
  const { modelReady, modelHint } = useMemo(() => {
    if (isAgent) return {
      modelReady: !!currentAgent,
      modelHint: currentAgent ? '' : connection.busy ? '正在扫描本机 Agent' :
        connection.notice || (modelId ? '上次选用的 Agent 已不可用，请重新扫描或切换模型' : '请选择已安装的 Agent 或添加连接')
    }
    const id = (providerId || '') as ApiProviderId
    const config = id ? settings?.providers[id] : undefined
    if (!config) return { modelReady: false, modelHint: '还没选厂商' }
    // 厂商侧的判断（启用 / 密钥）走共用的 providerReadiness，和下拉框的标注同源
    const { ready, note } = providerReadiness(config)
    if (!ready) {
      const name = API_PROVIDERS.find((item) => item.id === id)?.name ?? id
      return {
        modelReady: false,
        modelHint:
          note === '未启用'
            ? `「${name}」在 API 配置里是关闭状态`
            : note === '缺密钥'
              ? `「${name}」还没填密钥`
              : `「${name}」还没配置`
      }
    }
    if (!modelId.trim() && !config.fields.defaultModel?.trim()) {
      return { modelReady: false, modelHint: '还没选具体的对话模型' }
    }
    return { modelReady: true, modelHint: '' }
  }, [providerId, modelId, settings, currentAgent, isAgent, connection.busy, connection.notice])
  /**
   * 技能注册表是模块级变量：自定义技能变了会刷新 skills（agentStore 的 subscribeCustomSkills），
   * 插件技能变了只更新 usePluginAi —— 订阅它，插件装载完 / 启用 / 停用之后输入框上的「技能：xxx」才跟着变。
   */
  const pluginSkillRecords = usePluginAi((state) => state.skills)
  const selectedSkill = useMemo(
    () => findSkill(selectedSkillId),
    // skills / pluginSkillRecords 只是刷新信号
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [selectedSkillId, skills, pluginSkillRecords]
  )

  const visibleChats = useMemo(() => {
    const key = chatQuery.trim().toLowerCase()
    if (!key) return chats
    return chats.filter(
      (item) =>
        item.title.toLowerCase().includes(key) ||
        item.messages.some((message) => (message.role === 'user' || message.role === 'assistant') && message.content.toLowerCase().includes(key))
    )
  }, [chats, chatQuery])
  /** 题材：会话自己选的优先，没选就跟随画像默认 */
  const chatGenre = chat?.genre ?? null
  const effectiveGenre = genrePreset(chatGenre ?? profile.genre)
  const canRetry = !running && Boolean(chat?.messages.some((item) => item.role === 'user'))

  const providerModels = useMemo(() => {
    const id = (providerId || 'qwen') as ApiProviderId
    if (isAgentProvider(providerId)) return []
    const config = settings?.providers[id]
    const models = config?.models?.length ? config.models : FALLBACK_MODELS[id] ?? []
    const options: { id: string; name: string }[] = [...modelsOfKind(models, 'chat')]
    // An explicitly configured deployment (e.g. an Ark endpoint ID) may
    // not be listed by the vendor, but is still a valid chat target.
    for (const custom of [config?.fields.defaultModel?.trim(), modelId]) {
      if (custom && !options.some(v => v.id === custom)) options.unshift({ id: custom, name: custom })
    }
    return options
  }, [providerId, settings, modelId])
  /** 上下文额度圈的分母：当前选的模型的窗口（换了模型就按新模型算「下一条还装不装得下」） */
  const contextWindow = useMemo(() => contextWindowOf(settings, providerId, modelId), [settings, providerId, modelId])

  // 流式输出时消息内容一直在变，用「内容总长」当依赖才能跟着滚
  const streamLength = chat?.messages.reduce((sum, item) => sum + item.content.length, 0) ?? 0
  useEffect(() => {
    const node = scroller.current
    if (!node || !pinnedRef.current) return
    node.scrollTop = node.scrollHeight
  }, [chat?.messages.length, streamLength, running, plan.updatedAt])

  const onScroll = (): void => {
    const node = scroller.current
    if (!node) return
    pinnedRef.current = node.scrollHeight - node.scrollTop - node.clientHeight < 60
  }

  /** 现在是不是「技能与任务」页（否则是对话页）；那一页停在哪个分页 */
  const onHub = sideTab !== 'chats'
  const activeHub: AgentHubTab = onHub ? sideTab : hubTab
  const activeTab = HUB_TABS.find((tab) => tab.id === activeHub)
  const drawer = useChatDrawer()
  const drawerId = useId()
  // 从「技能与任务」切回对话页：对话区是重新挂上的（滚动位置在最上面），滚到最新一条
  useEffect(() => {
    if (onHub) return
    pinnedRef.current = true
    const node = scroller.current
    if (node) node.scrollTop = node.scrollHeight
  }, [onHub])
  /** 左边那一列每项后面的数字 */
  const hubCounts = useMemo((): Partial<Record<AgentHubTab, number>> => {
    const byCategory: Record<SkillCategory, number> = { tool: 0, style: 0, industry: 0 }
    for (const skill of skills) byCategory[skillCategory(skill)] += 1
    // 「技能」列表里是内置 + 我的技能（插件技能在「设置 → 插件」里管）
    const counts: Partial<Record<AgentHubTab, number>> = {
      skills: skills.filter((skill) => skill.source !== 'plugin').length,
      workflows: workflows.length
    }
    for (const tab of HUB_TABS) {
      if (tab.category) counts[tab.id] = byCategory[tab.category]
    }
    return counts
    // pluginSkillRecords：插件重载后插件技能的类别可能变了
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [skills, workflows, pluginSkillRecords])

  /** 两页共用的顶栏：最左边是切页按钮（两页上位置不变，来回点），右边是窗口按钮 */
  const topBar = (
    <header className="agent-main__bar agent-bar">
      <button
        type="button"
        className={`btn agent-page-switch${onHub ? ' is-on' : ''}`}
        aria-pressed={onHub}
        title={onHub ? '回到对话页' : '切到「技能与任务」页，查看' + HUB_TABS.map((tab) => tab.label).join('、')}
        onClick={() => setSideTab(onHub ? 'chats' : hubTab)}
      >
        {onHub ? '‹ 回到对话' : '技能与任务 ›'}
      </button>
      {onHub ? (
        <strong className="agent-bar__title">
          技能与任务
          <small>{activeTab?.label}</small>
        </strong>
      ) : (
        <strong>
          <ChatTitle
            title={chat?.title || '对话'}
            editing={Boolean(chat && renamingId === chat.id)}
            onStart={() => chat && setRenamingId(chat.id)}
            onCommit={(value) => {
              setRenamingId(null)
              if (chat && value !== null) renameChat(chat.id, value)
            }}
          />
        </strong>
      )}
      {/*
        模式跟着会话走：已经聊过的会话切模式会新开一个会话（换了提示词和工具，不能接着同一段历史聊）。
      */}
      {!onHub ? (
        <div className="agent-mode" role="group" aria-label="对话模式">
          <button
            type="button"
            className={`btn btn--mini${!learnMode ? ' is-on' : ''}`}
            aria-pressed={!learnMode}
            disabled={running}
            title="剪辑模式：AI 直接改你的时间线（剪口播、字幕、包装、导出…）"
            onClick={() => setChatMode('edit')}
          >
            剪辑
          </button>
          <button
            type="button"
            className={`btn btn--mini${learnMode ? ' is-on' : ''}`}
            aria-pressed={learnMode}
            disabled={running}
            title="学习复刻：放一段参考视频 / 图片，AI 逐帧分析剪辑技巧、包装和风格，再用动效设计把它复刻出来"
            onClick={() => setChatMode('learn')}
          >
            学习复刻
          </button>
        </div>
      ) : null}
      <div className="agent-main__actions">
        {mode === 'float' ? (
          <button type="button" className="btn" onClick={onDock}>
            停靠
          </button>
        ) : (
          <button type="button" className="btn" onClick={onFloat}>
            弹出
          </button>
        )}
        {!onHub ? (
          <button
            type="button"
            className="btn"
            disabled={!chat?.messages.length}
            title="导出剪辑记录（Markdown）：每一步工具的参数和结果、出过的问题、最终时间线和用到的素材，拿去反馈剪辑效果"
            onClick={() => void onExport()}
          >
            导出
          </button>
        ) : null}
        <button type="button" className="btn" onClick={onClose}>
          关闭
        </button>
      </div>
    </header>
  )

  if (onHub) {
    return (
      <div className="agent agent--hub">
        {topBar}
        <div className="agent-body agent-hub">
          <nav className="agent-hub__nav" role="tablist" aria-orientation="vertical" aria-label="技能与任务">
            {HUB_TABS.map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={activeHub === tab.id}
                className={activeHub === tab.id ? 'is-on' : ''}
                title={tab.title}
                onClick={() => setSideTab(tab.id)}
              >
                <span>{tab.label}</span>
                {hubCounts[tab.id] !== undefined ? <small>{hubCounts[tab.id]}</small> : null}
              </button>
            ))}
          </nav>
          <div className="agent-hub__body" role="tabpanel" aria-label={activeTab?.label}>
            {activeHub === 'skills' ? (
              <AgentSkillsTab skills={skills} selectedSkillId={selectedSkillId} onSelect={selectSkill} notify={notify} />
            ) : null}
            {activeTab?.category ? (
              <AgentSkillPreviews
                key={activeHub}
                category={activeTab.category}
                skills={skills}
                selectedSkillId={selectedSkillId}
                onSelect={selectSkill}
              />
            ) : null}
            {activeHub === 'workflows' ? (
              <>
                <p className="agent-side__hint">点一下直接开跑：自动选好技能、发布步骤清单、发起任务，并切回对话页看进度。</p>
                {!modelReady ? (
                  <p className="agent-note is-error">
                    ⚠ 还不能开跑：{modelHint}。请在对话页选择可用模型，或打开「连接」添加 Agent。
                  </p>
                ) : null}
                {running ? <p className="agent-side__hint">当前对话正在运行。新建对话可以同时处理其他任务。</p> : null}
                <ul className="agent-list agent-hub__grid">
                  {workflows.map((item) => (
                    <li key={item.id}>
                      <button
                        type="button"
                        className="agent-list__main"
                        // 「AI 剪辑大测评」先开设置窗口：可以不经过 AI 对话直接开跑（不用配模型 API），也可以在窗口里交给 AI 对话
                        disabled={item.id === AI_EVAL_WORKFLOW ? false : running || !modelReady}
                        title={item.id === AI_EVAL_WORKFLOW ? `${item.name}\n先选原片和参赛模型，可以直接开跑，也可以交给 AI 对话` : modelReady ? `${item.name}\n${item.steps.join(' → ')}` : `还不能开跑：${modelHint}`}
                        onClick={() => (item.id === AI_EVAL_WORKFLOW ? useAiEvalProgress.getState().openSetup() : runWorkflow(item.id))}
                      >
                        <strong>{item.name}</strong>
                        <em>{item.description}</em>
                      </button>
                    </li>
                  ))}
                </ul>
              </>
            ) : null}
            {activeHub === 'profile' ? <AgentProfileTab notify={notify} /> : null}
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="agent">
      {topBar}
      <div className="agent-body">
        {/*
          会话列表：左边一条细触发条，鼠标停上去从左边浮出列表（盖在对话区上面，不挤它），移出就收回。
          触发条和浮层包在同一块里：从触发条移进浮层不算离开。
        */}
        <div className={`agent-chats${drawer.open ? ' is-open' : ''}`} {...drawer.hostProps}>
          <button
            type="button"
            className="agent-rail"
            aria-expanded={drawer.open}
            aria-controls={drawerId}
            title="会话列表：鼠标停在这条边上展开（也可以点一下）"
            {...drawer.railProps}
          >
            <span className="agent-rail__grip" aria-hidden="true" />
            <span className="agent-rail__label">会话{pendingCount > 0 ? ' · ' + pendingCount : ''}</span>
          </button>
          <aside id={drawerId} className="agent-drawer" aria-label="会话列表" inert={!drawer.open}>
            <div className="agent-drawer__head">
              <button type="button" className="btn agent-side__new" onClick={newChat}>
                新对话
              </button>
              <input
                className="agent-side__search"
                type="search"
                value={chatQuery}
                placeholder="搜索会话（标题 / 内容）"
                aria-label="搜索会话"
                onChange={(event) => setChatQuery(event.target.value)}
              />
            </div>
            <ul className="agent-list agent-drawer__list">
              {visibleChats.map((item) => (
                <li key={item.id} className={item.id === activeChatId ? 'is-on' : ''}>
                  <button
                    type="button"
                    className="agent-list__main"
                    title={`${item.title}\n双击标题改名`}
                    onClick={() => selectChat(item.id)}
                  >
                    <strong>
                      {item.mode === 'learn' ? <i className="agent-list__tag">学习</i> : null}
                      {item.genre ? <i className="agent-list__tag agent-list__tag--genre">{genrePreset(item.genre)?.name}</i> : null}
                      <ChatTitle
                        title={item.title}
                        editing={renamingId === item.id}
                        onStart={() => setRenamingId(item.id)}
                        onCommit={(value) => {
                          setRenamingId(null)
                          if (value !== null) renameChat(item.id, value)
                        }}
                      />
                    </strong>
                    <em className="agent-dialog-info">
                      {runs[item.id] && <span className="agent-job-active">运行中</span>}
                      {item.timelineId ? timelines.find((t) => t.id === item.timelineId)?.name ?? '时间线已删除' : new Date(item.updatedAt).toLocaleString()}
                    </em>
                  </button>
                  {runs[item.id] ? (
                    <button type="button" className="agent-dialog-stop" title="仅停止这个对话" onClick={() => stop(item.id)}>停止</button>
                  ) : (
                    <button type="button" className="agent-list__del" title="删除这个会话" onClick={() => deleteChat(item.id)}>删</button>
                  )}
                </li>
              ))}
            </ul>
            {chatQuery.trim() && !visibleChats.length ? <p className="agent-side__hint">没有匹配的会话。</p> : null}
          </aside>
        </div>
        <section className="agent-main">
          {/*
            data-select-scope：Ctrl+A 在这里只全选**这段对话**，不做浏览器那种文档级全选。
            全局快捷键按焦点所在区域分流（见 lib/shortcuts/editorCommands.ts 的 edit.selectAll）——
            原来时间线上按 Ctrl+A 会把这里的文字高亮起来，因为整个 body 是
            user-select:none，只有对话区放行，文档级全选的高亮就只在这儿显出来。
          */}
          <div className="agent-thread" data-select-scope ref={scroller} onScroll={onScroll}>
            {/**
             * 没有可用的对话模型时，把这件事摆在最显眼的位置。
             *
             * 之前是等用户发了消息才在气泡里回一句「请先在 API 设置里填好密钥并保存」——
             * 而全套工具和技能全都摆在界面上，看起来一切就绪，
             * 用户很容易以为是 AI 剪辑本身坏了。没有模型就是没有大脑，这条得先说。
             */}
            {!modelReady ? (
              <div className="agent-note is-error">
                ⚠ 还没有可用的对话模型：{modelHint}
                。{isAgent ? '使用输入框下方的「连接」管理本机 Agent。' : '选择已配置的 API 模型，或通过「连接」选用本机 Agent。'}
              </div>
            ) : null}
            {!chat?.messages.length ? (
              learnMode ? (
                <div className="agent-empty">
                  <h3>学习复刻</h3>
                  <p>
                    把一段<strong>参考视频</strong>或几张<strong>参考图</strong>拖进下面的输入框（也可以点「＋ 图片 / 视频」），
                    说一句想学什么，例如「学它的字幕和包装，做成我能用的动效」。
                  </p>
                  <p>
                    AI 会按「设置 → AI 剪辑 → 学习复刻」的间隔逐帧阅读（默认每 2 帧读 1 帧），检测镜头切换、统计节奏，
                    分析字幕、包装、转场、调色，然后用动效设计和自定义效果把风格复刻出来，放进各面板的「自定义」里。
                  </p>
                </div>
              ) : (
                <div className="agent-empty">
                  <h3>AI 剪辑</h3>
                  <p>
                    直接说要什么成片就行，<strong>不需要先选技能或任务</strong>。
                    全部工具一直都给它，它会自己判断该取哪套工作流、读转写、改时间线、加包装，
                    然后抓合成帧自检。
                  </p>
                  <p>
                    顶栏左边「技能与任务」里是快捷入口，不是前提：「一键任务」= 点一下直接开跑一整条流程；
                    在「技能」或各分类预览页选中技能，就能锁定接下来使用的流程或风格（点 × 取消）。
                    以前的会话在窗口最左边那条细边上，鼠标停上去就展开。
                  </p>
                </div>
              )
            ) : (
              chat.messages.map((message) => {
                if (message.role === 'tool') return <ToolRow key={message.id} message={message} />
                if (message.role === 'system') {
                  if (message.noteKind === 'continue') {
                    // 轮数用完（content 是轮数）或者自动恢复用尽停下来（被过滤 / 连续失败，content 是说明）
                    return (
                      <div key={message.id} className="agent-continue">
                        <span>{continueCardText(message.content)}</span>
                        <button type="button" className="btn" disabled={running} onClick={resume}>
                          继续
                        </button>
                      </div>
                    )
                  }
                  return (
                    <div
                      key={message.id}
                      className={`agent-note${message.noteKind === 'error' ? ' is-error' : ''}`}
                    >
                      {message.noteKind === 'error' ? '⚠ ' : ''}
                      {message.content}
                    </div>
                  )
                }
                return (
                  <article key={message.id} className={`agent-msg agent-msg--${message.role}${message.manualUpload?.length ? ' agent-msg--delivery' : ''}`}>
                    <span>{message.role === 'user' ? '你' : 'AI'}</span>
                    {message.role === 'user' && message.images?.length ? <MessageImages images={message.images} /> : null}
                    {message.role === 'user' && message.texts?.length ? <MessageTexts texts={message.texts} /> : null}
                    {message.thinking?.trim() ? (
                      <ThinkingBlock text={message.thinking} live={Boolean(message.streaming)} />
                    ) : null}
                    {message.role === 'assistant' && message.manualUpload?.length ? (
                      <ManualUploadReply text={message.content} items={message.manualUpload} copy={onCopy} />
                    ) : message.content ? (
                      <p className={message.streaming ? 'is-streaming' : ''}>{message.content}</p>
                    ) : null}
                    {message.role === 'assistant' && message.runStats && !message.streaming && message.content.trim() ? (
                      <small className="agent-msg__stats" title={runStatsTitle(message.runStats)}>
                        {runStatsLine(message.runStats)}
                      </small>
                    ) : null}
                    {!message.streaming && message.content.trim() ? (
                      <div className="agent-msg__acts">
                        <button type="button" title="复制这条消息" onClick={() => void onCopy(message.manualUpload?.length ? appendManualUploads(message.content, message.manualUpload) : message.content)}>
                          复制
                        </button>
                        {message.role === 'user' ? (
                          <button
                            type="button"
                            disabled={running}
                            title="编辑后重发：文字和附件放回输入框，这条之后的记录会删掉"
                            onClick={() => void onEdit(message.id)}
                          >
                            编辑
                          </button>
                        ) : null}
                      </div>
                    ) : null}
                  </article>
                )
              })
            )}
            {canRetry && chat?.messages.length ? (
              <div className="agent-retry">
                <button
                  type="button"
                  className="btn btn--mini"
                  disabled={!modelReady}
                  title={modelReady ? '用最后一条消息重新跑一轮（上一轮的回复和工具步骤会被替换）' : `还不能发送：${modelHint}`}
                  onClick={() => void onRetry()}
                >
                  ↻ 重试这一轮
                </button>
              </div>
            ) : null}
            <PlanList steps={plan.steps} />
            <RunStatusBar run={run} onStop={() => stop(activeChatId)} />
          </div>
          <footer
            className={`agent-composer${dropOver ? ' is-drop' : ''}`}
            onDragOver={(event) => {
              if (!isAttachDrag(event)) return
              event.preventDefault()
              event.dataTransfer.dropEffect = 'copy'
              if (!dropOver) setDropOver(true)
            }}
            onDragLeave={(event) => {
              // 在子元素之间移动也会触发 dragleave，只有真正离开整个输入区才取消高亮
              if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDropOver(false)
            }}
            onDrop={onDropAttach}
          >
            {selectedSkill && !learnMode ? (
              <div className="agent-chip">
                <span title={`${selectedSkill.name}${selectedSkill.description ? `\n${selectedSkill.description}` : ''}`}>技能：{selectedSkill.name}</span>
                <button type="button" onClick={() => selectSkill(null)} title="取消选择">
                  ×
                </button>
              </div>
            ) : null}
            <div className="agent-target-row">
              <label className={target ? '' : 'is-missing'}>
                <span>时间线</span>
                <select aria-label="当前对话的剪辑时间线" value={targetId} disabled={running}
                  title={running ? '本轮操作绑定这条时间线，结束后可切换' : '选择此对话的剪辑目标，切换编辑器标签不会改变绑定'}
                  onChange={(event) => bindTimeline(event.target.value)}>
                  {!target && <option disabled value={targetId}>已删除，请重新选择</option>}
                  {timelines.map((t) => (
                    <option key={t.id} value={t.id}>{t.isCompound ? '子时间线 · ' : ''}{t.name}{t.id === visibleTimeline ? '（当前）' : ''}</option>
                  ))}
                </select>
              </label>
              {target && targetId !== visibleTimeline && (
                <button type="button" className="btn" onClick={() => {
                  useEditor.getState().setActiveTimeline(target.id)
                  revealTimeline({ id: target.id, name: target.name })
                }}>定位</button>
              )}
              <button type="button" className="btn agent-target-new" title="当前任务继续运行" onClick={newChat}>＋ 新对话</button>
            </div>
            <DraftAttachmentStrip />
            <div className="agent-composer__tools">
              {!learnMode ? (
                <label
                  className={`agent-genre${effectiveGenre ? ' is-on' : ''}`}
                  title={
                    '题材：决定这个会话默认的配色、字体、字幕样式、包装组件、音效和节奏（跟着会话走；合规角标看「设置 → AI 剪辑 → 角标与片尾」，默认不加）。\n' +
                    (effectiveGenre ? `当前：${effectiveGenre.name}（${effectiveGenre.scope}）` : '不选也行，AI 会按内容判断')
                  }
                >
                  <span className="agent-tools__text">题材</span>
                  <select
                    value={chatGenre ?? ''}
                    aria-label="这个会话的题材"
                    onChange={(event) => setChatGenre(isGenreId(event.target.value) ? event.target.value : null)}
                  >
                    <option value="">{profile.genre ? `跟随画像（${genrePreset(profile.genre)?.name}）` : '不限'}</option>
                    {GENRE_PRESETS.map((preset) => (
                      <option key={preset.id} value={preset.id}>
                        {preset.name}
                      </option>
                    ))}
                  </select>
                </label>
              ) : null}
              {!learnMode ? (
                <label
                  className={`agent-approve${autoApprove ? ' is-on' : ''}`}
                  title={
                    '仅此对话自动审批，打开后删减 / 重排 / 整片调色 / 改画幅这类结构改动，以及付费生成、下载模型、覆盖导出，' +
                    'AI 都不再停下来问，直接按它的判断做完再统一汇报（都能撤销的照样能撤销）。\n' +
                    '删除磁盘上的文件仍然会问。运行中拨开关，下一步就生效。'
                  }
                >
                  <input
                    type="checkbox"
                    role="switch"
                    aria-label="自动审批"
                    aria-checked={autoApprove}
                    checked={autoApprove}
                    onChange={(event) => setChatApproval(event.target.checked)}
                  />
                  {/* 输入区窄了这行字会藏掉，只留开关本体（见 styles.css 的 @container agent-tools） */}
                  <span className="agent-tools__text">自动审批</span>
                </label>
              ) : null}
              <button
                type="button"
                className="btn btn--mini"
                disabled={attachBusy}
                onClick={pickAttachment}
                title={
                  '附文件给 AI（可多选）：图片、视频，以及能读出文字的文档 —— Word（docx）、Excel（xlsx）、PDF、' +
                  'txt / md / csv / json、字幕（srt / ass / vtt）、代码等。\n' +
                  '也可以直接粘贴截图或长文本、从资源管理器或素材库拖进来。'
                }
              >
                ＋ 附件
              </button>
              <button
                type="button"
                className="btn btn--mini"
                disabled={attachBusy}
                onClick={() => void runAttach(() => sendCompositeFrameToChat({ timelineId: targetId }))}
                title="把当前时间线播放头那一帧的合成画面（字幕、包装、分屏都在）附进来"
              >
                {attachBusy ? (
                  '处理中…'
                ) : (
                  <>
                    ＋ 合成帧<span className="agent-tools__long">（播放头）</span>
                  </>
                )}
              </button>
              <em>可粘贴截图 / 长文本，或把图片、视频、文档拖到这里</em>
            </div>
            <div className="agent-composer__row">
              <textarea
                rows={3}
                placeholder={
                  learnMode
                    ? chat?.messages.length
                      ? '接着说想学 / 想复刻什么，Enter 发送'
                      : '拖入参考视频或图片，例如「学它的字幕样式和转场，复刻成我能用的动效」'
                    : chat?.messages.length
                      ? '说要改什么，Enter 发送，Shift+Enter 换行'
                      : '例如「把这段口播的气口和口误清一下，方案先给我看」'
                }
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                onPaste={onPaste}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
                    event.preventDefault()
                    if (!running && modelReady && target) sendDraft()
                  }
                }}
              />
              {/* 右侧一列：上面按钮、下面上下文额度圈（原来按钮占满整个输入框高度，太大） */}
              <div className="agent-composer__side">
                {running ? (
                  <button type="button" className="btn agent-composer__stop agent-composer__send" onClick={() => stop(activeChatId)}>
                    停止
                  </button>
                ) : (
                  /*
                    没配好模型就不让发。
                    以前照样能点，请求一路走到主进程才失败，用户看到的是一条报错气泡 ——
                    而横幅里早就写清了缺什么。直接把按钮禁掉并把原因挂在 title 上更省事。
                  */
                  <button
                    type="button"
                    className="btn btn--primary agent-composer__send"
                    disabled={(!draft.trim() && !attachCount) || !modelReady || !target}
                    title={modelReady ? '发送（Enter）' : `还不能发送：${modelHint}`}
                    onClick={sendDraft}
                  >
                    发送
                  </button>
                )}
                {/* 上下文额度和思考档位贴在一起放在底部：额度圈在上，思考下拉框在它正下方 */}
                <div className="agent-composer__meta">
                  <ContextRing
                    usage={chat?.lastUsage}
                    windowTokens={contextWindow.tokens}
                    estimated={contextWindow.estimated}
                    live={running}
                  />
                  {isAgent ? <span title="使用所选工具自己的思考设置">跟随工具</span> : <ThinkingPicker providerId={providerId} />}
                </div>
              </div>
            </div>
            {/* 输入框下面一行：模型厂商 + 对话模型（原来在顶栏上，和标题、模式挤在一起） */}
            <div className="agent-composer__models">
              <span className="agent-composer__models-label">模型</span>
              <div className="agent-model">
                <select
                  value={isAgent ? agentProvider(activeAgent.id) : providerId}
                  aria-label="模型厂商"
                  disabled={running}
                  onChange={(event) => {
                    const id = event.target.value
                    if (id === '#connect') setShowAgents(true)
                    else chooseConnection(id, isAgentProvider(id) ? '' : defaultChat(id))
                  }}
                  title={currentAgent?.path || '选择模型厂商或本机 CLI。选用 CLI 时会读取其模型目录。'}
                >
                  <optgroup label="本机 Agent / CLI">
                    {isAgent && !currentAgent && <option value={agentProvider(activeAgent.id)} disabled>{connection.busy ? '扫描中…' : '原连接不可用'}</option>}
                    {installed.map(m => <option key={m.id} title={m.path} value={agentProvider(m.id)}>
                      {m.name}{m.protocol === 'workbuddy' ? '' : ' · CLI'}{m.custom ? '（手动）' : ''}
                    </option>)}
                    <option value="#connect">{connection.busy ? '扫描 Agent…' : '管理连接…'}</option>
                  </optgroup>
                  <optgroup label="模型 API">
                  {chatProviders.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.ready ? item.name : `${item.name}（${item.note}）`}
                    </option>
                  ))}
                  </optgroup>
                </select>
                {isAgent ? <AgentModelPicker key={activeAgent.id} agent={currentAgent} value={activeAgent.model}
                  running={running} models={cliModels} select={setModel}/> :
                  <select
                    value={modelId || defaultChat(providerId)}
                    disabled={running}
                    aria-label="对话模型"
                    title="选择驱动 AI 剪辑的模型"
                    onChange={(event) => setModel(providerId, event.target.value)}
                  >
                    <option value="">选择对话模型</option>
                    {providerModels.map((model) => <option key={model.id} value={model.id}>{model.name}</option>)}
                  </select>}
              </div>
              <button type="button" className="btn agent-links-open" title="扫描本机 CLI、连接 WorkBuddy 和其他 Agent"
                disabled={running} onClick={()=>setShowAgents(true)}>连接</button>
              {showAgents && <AgentConnections connection={connection} settings={settings} choose={chooseConnection} close={()=>setShowAgents(false)} />}
            </div>
          </footer>
        </section>
      </div>
    </div>
  )
}
