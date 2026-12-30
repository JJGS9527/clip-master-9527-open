import { toolSession } from './toolSession'
/**
 * 「当前这轮对话用的是哪个厂商 / 哪个模型」的一个模块级引用。
 *
 * ## 为什么需要它
 *
 * 有些工具（`detect_scenes` 的画面理解、`suggest_broll` 的编排推理）要**自己再发一次
 * 模型请求**。它们最该沿用用户在对话窗口里选的那个厂商 —— 那是用户填了密钥、
 * 认可质量、愿意付费的那一家。
 *
 * 但工具实现读不到 `useAgent`：`agentStore → agentRun → agentTools → agentStore`
 * 会成环。`agentRun` 也不行，`agentRun → agentTools → agentRun` 同样成环。
 *
 * 所以用一个**谁都不 import 的**模块当中转站：`runAgentTurn` 开始时写进来，
 * 工具实现直接读。这和项目里 `agentPlan` 的做法是同一个路子（store 之外的模块级总线）。
 *
 * ## 它不是「该用哪个模型」的最终答案
 *
 * 这里只是「用户的偏好」。工具拿到之后还要自己校验能力 ——
 * 比如 `pickVisionModel` 会在这个厂商里挑一个真能看图的模型，
 * 因为用户用来聊天的那个（比如 `mimo-v2.5-pro`）很可能是纯文本的。
 */

export type AgentModelRef = {
  providerId: string
  modelId: string
}

let current: AgentModelRef | null = null

/** `runAgentTurn` 每轮开始时调用。 */
export function setCurrentAgentModel(ref: AgentModelRef | null): void {
  current = ref && ref.providerId ? { providerId: ref.providerId, modelId: ref.modelId ?? '' } : null
}

/**
 * 读当前偏好。没有正在跑的对话时返回 null（例如工具被界面按钮直接触发），
 * 调用方应当能在 null 下继续工作（退回按 API 配置里的默认厂商挑）。
 */
export function currentAgentModel(): AgentModelRef | null {
  return toolSession()?.model ?? current
}
