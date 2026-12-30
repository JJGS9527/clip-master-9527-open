/**
 * 当前这次 AI 工具调用所在的**会话上下文**：选了哪个技能、这一轮的消息、用户亲口说过的话。
 *
 * 和 toolSignal.ts 同一个套路：剪辑场景的工具入口 runAgentTool 一路只收 (name, rawArgs)，
 * 要按「这个会话在做什么」改默认值的工具自己来取。Vox2 第五版起视频默认放行，但素材搜索仍按会话默认先找图片，
 * reelSession 也会记录用户提到视频的原话供日志使用。这些工具自己判断不了，因为它们既不知道这是不是 Vox2 会话，也看不到用户说了什么。
 *
 * 主循环一次只跑一个工具，所以记住「正在跑的那个工具」的上下文就够了；不在 AI 工具调用里时是 undefined。
 */
import type { AgentChatMessage } from '../../../shared/agentChat'

/** 对话里的一句话：只有用户**亲手写的**和助手的正文（不含工具结果、旁注、一键任务的预置请求），给工具判断「用户说过什么」用 */
export type ToolDialogLine = { role: 'user' | 'assistant'; text: string }

export type ToolSession = {
  sessionId?: string
  timelineId?: string
  /** 试剪中的切换只写临时工程，确认后再更新对话。 */
  staging?: boolean
  projectEpoch?: number
  onTimelineChange?: (timelineId: string) => void
  model?: { providerId: string; modelId: string }
  signal?: AbortSignal
  workflowId?: string
  /** 工作流只允许在自己的时间线上落片，显式新建的结果除外。 */
  restrictTimeline?: boolean
  /** 侧栏选中的技能 slug（没选是 null） */
  skillSlug?: string | null
  /** 这个会话的题材（genrePresets 的 id；没选是 null）：add_source_credits 按它带免责声明 */
  genreId?: string | null
  /**
   * 这一轮发给模型的消息（裁过的历史 + 本轮已经发生的工具调用和工具结果）。
   * 是主循环里那个数组的**活引用**：本轮前几步刚 load_skill 过、刚搜过素材，后面的工具马上看得到。
   * 工具结果（role:'tool'）的 content 可能被裁过（太长的截断），按前缀读、别指望能整段 JSON.parse。
   */
  messages?: ReadonlyArray<Pick<AgentChatMessage, 'role' | 'toolCalls' | 'content' | 'name' | 'toolCallId'>>
  /** 会话里用户亲手写的话和助手的回复，从旧到新（开跑时拍一次：跑的过程中用户插不进话） */
  dialog?: ReadonlyArray<ToolDialogLine>
  /**
   * 外部 Agent（MCP）这一路，设置里开着「自动执行」：没人坐在软件前面点对话框，
   * 会弹框问用户的地方按默认的稳妥做法走（导出同名文件 → 自动改名，旧文件不动）。内置 AI 那一路不设。
   */
  autoRun?: boolean
  approval?: () => boolean | undefined
  /** 外部 Agent（MCP）这一路的会话；内置 AI 那一路不设。内置那一路导出同名时看输入框上的「自动审批」 */
  external?: boolean
}

let current: ToolSession | undefined
/** 还没跑完的工具调用有几层（含被停止按钮放弃、还在后台跑的） */
let depth = 0

/** 正在跑的工具所在的会话；不在 AI 工具调用里（用户手动点按钮）时为 undefined */
export function toolSession(): ToolSession | undefined {
  return current
}

/**
 * 带着会话上下文跑一个工具。嵌套调用（工具里再调工具）结束后恢复外层的。
 *
 * 全都跑完（depth 回到 0）就清空：被停止按钮放弃的工具可能比下一轮的工具还晚结束，
 * 只靠「恢复外层」的话，后结束的那个会把早就过期的会话恢复回来、一直留着。
 */
export async function withToolSession<T>(session: ToolSession | undefined, run: () => Promise<T>): Promise<T> {
  const outer = current
  current = session ?? outer
  const mine = current
  depth += 1
  try {
    return await run()
  } finally {
    depth = Math.max(0, depth - 1)
    if (depth === 0) current = undefined
    // 被放弃的工具很晚才跑完时，别把后来那个工具的上下文冲掉
    else if (current === mine) current = outer
  }
}
