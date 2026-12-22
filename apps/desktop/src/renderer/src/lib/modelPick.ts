/**
 * 「工具要自己发一次模型请求时，用哪个模型」的挑选逻辑。
 *
 * 两个工具用它：`detect_scenes`（要能看图）和 `suggest_broll`（纯文本够用）。
 * 它们都不能走 `useAgent`（会成环，见 `agentModelRef.ts`），所以偏好由调用方
 * 从 `currentAgentModel()` 取出来再传进来。
 *
 * ## 挑选顺序
 *
 * 1. 调用方偏好的厂商（通常就是用户在对话窗口选的那家）—— 他在这家填了密钥、认可质量
 * 2. API 配置里的「默认厂商」
 * 3. 其余已启用且填了密钥的厂商，按 `API_PROVIDERS` 的顺序
 *
 * ## 同一厂商内部怎么挑
 *
 * - 偏好的 `modelId` 本身满足要求（比如要看图而它真能看图）→ 就用它
 * - 否则看 `preferLargeContext`：
 *   - `true`（镜头切分）→ 挑上下文最大的。窗口越大越可能一批送完，
 *     分批会让压在批边界上的镜头切换两边都只看到一半
 *   - `false`（文本推理）→ 按**目录顺序**取第一个。`FALLBACK_MODELS` 是手写的，
 *     主力模型排在前面；按上下文排序会挑出一个长文专用的偏门型号
 */

import type { ApiModelInfo, ApiProviderId, ApiSettings } from '../../../shared/apiSettings'
import { API_PROVIDERS, FALLBACK_MODELS, modelsOfKind } from '../../../shared/apiSettings'

export type ModelPick = {
  providerId: ApiProviderId
  modelId: string
  modelName: string
  /** 上下文窗口。标注缺失时为 undefined，调用方该走保守预算 */
  contextTokens?: number
}

export type ModelPickOptions = {
  /** 偏好的厂商与模型（一般传 `currentAgentModel()`） */
  prefer?: { providerId?: string; modelId?: string } | null
  /** 只要能看图的模型 */
  vision?: boolean
  /** 同厂商内挑上下文最大的，而不是目录里的第一个 */
  preferLargeContext?: boolean
}

/** 这家厂商配好了吗：启用了、而且至少有一个密钥类字段填了东西。 */
function usable(settings: ApiSettings, id: ApiProviderId): boolean {
  const config = settings.providers[id]
  if (!config?.enabled) return false
  return Object.entries(config.fields).some(
    ([key, value]) => /key|token|secret/i.test(key) && String(value ?? '').trim().length > 0
  )
}

/** 这家厂商里满足条件的对话模型。 */
function candidatesOf(settings: ApiSettings, id: ApiProviderId, vision?: boolean): ApiModelInfo[] {
  const models = settings.providers[id]?.models ?? FALLBACK_MODELS[id] ?? []
  const chat = modelsOfKind(models, 'chat')
  return vision ? chat.filter((item) => item.vision) : chat
}

function chooseIn(list: ApiModelInfo[], preferLargeContext?: boolean): ApiModelInfo | undefined {
  if (!list.length) return undefined
  if (!preferLargeContext) return list[0]
  return [...list].sort((a, b) => (b.contextTokens ?? 0) - (a.contextTokens ?? 0))[0]
}

function toPick(providerId: ApiProviderId, model: ApiModelInfo): ModelPick {
  return {
    providerId,
    modelId: model.id,
    modelName: model.name,
    contextTokens: model.contextTokens
  }
}

/**
 * 挑一个可用的对话模型。挑不到返回 null —— 调用方要报「去 API 配置里开一家」，
 * 这比拿一个不合格的模型去发请求、然后收到厂商那句指不到病因的报错好得多。
 */
export function pickModel(settings: ApiSettings | null, options: ModelPickOptions = {}): ModelPick | null {
  if (!settings) return null
  const tried = new Set<ApiProviderId>()

  const tryProvider = (id: ApiProviderId | undefined, exactModelId?: string): ModelPick | null => {
    if (!id || tried.has(id)) return null
    tried.add(id)
    if (!usable(settings, id)) return null
    const list = candidatesOf(settings, id, options.vision)
    // 偏好的那个模型本身就满足要求时优先用它，别自作主张换一个
    const exact = exactModelId ? list.find((item) => item.id === exactModelId) : undefined
    const hit = exact ?? chooseIn(list, options.preferLargeContext)
    return hit ? toPick(id, hit) : null
  }

  const preferred = tryProvider(options.prefer?.providerId as ApiProviderId | undefined, options.prefer?.modelId)
  if (preferred) return preferred

  const byDefault = tryProvider(settings.defaultProvider)
  if (byDefault) return byDefault

  for (const provider of API_PROVIDERS) {
    // 本地后端（Whisper / audio.cpp 之类）没有对话能力，跳过
    if (provider.kind === 'local') continue
    const hit = tryProvider(provider.id)
    if (hit) return hit
  }
  return null
}
