/**
 * 一轮对话的用时 / token 统计：怎么累计、怎么写成给人看的一行字。
 *
 * 纯函数，不碰 store 和 window（tmp-audit 的自检台直接打包进 Node 跑）。
 * 数据来源：agentRun 的 runAgentTurn 在返回值上带 ms + usage，agentStore 收尾时贴到最后一条回复上。
 */

/** 贴在一轮收尾回复上的统计（同一条用户消息下点「继续」接着跑的几段会累计在一起） */
export type AgentRunStats = {
  /** 用时（毫秒） */
  ms: number
  inputTokens: number
  outputTokens: number
  /** 发了几次模型请求 */
  requests: number
  /** 厂商没回用量的请求数（不为 0 时 token 数是下限） */
  missing: number
  /** 调了几次工具 */
  tools: number
  /** 合计了几段（1 = 一口气跑完；点过「继续」就是 2、3…） */
  runs: number
  /** 这一轮用的对话模型（厂商/模型），导出剪辑记录时写进去 */
  model?: string
  /** 这一轮选中的技能（slug） */
  skill?: string
}

/** 两段统计相加（前面几段已经累计过的 + 这一段） */
export function addRunStats(carried: AgentRunStats, own: AgentRunStats): AgentRunStats {
  return {
    ms: carried.ms + own.ms,
    inputTokens: carried.inputTokens + own.inputTokens,
    outputTokens: carried.outputTokens + own.outputTokens,
    requests: carried.requests + own.requests,
    missing: carried.missing + own.missing,
    tools: carried.tools + own.tools,
    runs: carried.runs + own.runs,
    // 点「继续」时可能换过模型：记最后用的那个
    ...(own.model ?? carried.model ? { model: own.model ?? carried.model } : {}),
    ...(own.skill ?? carried.skill ? { skill: own.skill ?? carried.skill } : {})
  }
}

/** 42 秒 / 3 分 12 秒 / 1 小时 5 分 */
export function formatDuration(ms: number): string {
  const seconds = Math.max(0, Math.round(ms / 1000))
  if (seconds < 60) return `${seconds} 秒`
  const minutes = Math.floor(seconds / 60)
  if (minutes < 60) return `${minutes} 分 ${seconds % 60} 秒`
  return `${Math.floor(minutes / 60)} 小时 ${minutes % 60} 分`
}

/** 8,532 / 5.2 万 / 123 万 */
export function formatTokens(count: number): string {
  const value = Math.max(0, Math.round(count))
  if (value < 10_000) return value.toLocaleString('en-US')
  const wan = value / 10_000
  return `${wan >= 100 ? Math.round(wan) : Number(wan.toFixed(1))} 万`
}

/**
 * 气泡下面那一行：「本次用时 3 分 12 秒 · 调用工具 14 次 · token 输入 52.3 万 / 输出 1.2 万（共 53.5 万）」。
 * 厂商有请求没回用量时总数前面加「≥」，原因写在 title 里。
 */
export function runStatsLine(stats: AgentRunStats): string {
  const parts = [`本次用时 ${formatDuration(stats.ms)}`]
  if (stats.tools > 0) parts.push(`调用工具 ${stats.tools} 次`)
  const total = stats.inputTokens + stats.outputTokens
  if (total > 0) {
    const atLeast = stats.missing > 0 ? '≥' : ''
    parts.push(
      `token 输入 ${formatTokens(stats.inputTokens)} / 输出 ${formatTokens(stats.outputTokens)}（共 ${atLeast}${formatTokens(total)}）`
    )
  } else if (stats.requests > 0) {
    parts.push('token：厂商没回用量')
  }
  return parts.join(' · ')
}

/** 鼠标悬停时的细节说明 */
export function runStatsTitle(stats: AgentRunStats): string {
  const lines = [
    `用时 ${formatDuration(stats.ms)}${stats.runs > 1 ? `（${stats.runs} 段合计：中途点过「继续」）` : ''}`,
    `模型请求 ${stats.requests} 次，输入 ${stats.inputTokens.toLocaleString('en-US')} token，输出 ${stats.outputTokens.toLocaleString('en-US')} token`,
    '输入 token 每次请求都重新计一遍整段上下文（历史 + 工具结果），所以多轮工具调用时它会比输出大很多。',
    '只算对话模型本身；工具内部另外发的模型请求（画面理解、编排推理等）不在里面。'
  ]
  if (stats.missing > 0) lines.push(`有 ${stats.missing} 次请求厂商没回用量（被中断、截停或网关不报），实际用量只多不少。`)
  return lines.join('\n')
}
