import {
  capabilityDef,
  capabilityOptions,
  resolveCapability,
  type CapabilityOption,
  type CapabilityResolution,
  type ModelCapability
} from '../../../shared/capabilities'
import type { ApiSettings } from '../../../shared/apiSettings'
import { useSettings } from '../store/settingsStore'
import { currentAgentModel } from './agentModelRef'
import { previewLog } from '@kb/preview-engine'

/**
 * 渲染进程侧的能力解析入口。
 *
 * `shared/capabilities.ts` 是纯函数（主进程、渲染进程、以后做 CLI 都能用），
 * 这里负责把两个「当前状态」喂给它：厂商配置（要走 IPC 拿）和用户在设置里钉的选择
 * （在 zustand 里）。分开是为了让那份判定逻辑可以在任何地方复用、也好讲清楚。
 *
 * ## 为什么要缓存 settings
 *
 * `getApiSettings()` 每次都会把 5 个本地 provider 的模型目录重扫一遍
 * （`refreshLocalModels` → `listLocalModels`，日志里那串「本地模型扫描完成」就是它）。
 * 一次 AI 回合里可能连着解析好几项能力（配音 + 配乐 + 出图），
 * 每次都重扫等于白花几百毫秒、还把日志刷满。
 *
 * 缓存**只活很短一段时间**：模型是用户在别处下载 / 删除的，缓存久了会出现
 * 「刚装完还说没装」。2 秒足够覆盖一次工具调用的连续解析，又不至于跨越一次下载。
 */
const SETTINGS_TTL_MS = 2000
let cached: { at: number; value: ApiSettings } | null = null

export async function apiSettingsForPick(force = false): Promise<ApiSettings | null> {
  if (!force && cached && Date.now() - cached.at < SETTINGS_TTL_MS) return cached.value
  try {
    const value = await window.desktop.getApiSettings()
    cached = { at: Date.now(), value }
    return value
  } catch (error) {
    previewLog.log('agent', 'warn', '读厂商配置失败，能力解析只能退回失败', {
      detail: error instanceof Error ? error.message : String(error)
    })
    return null
  }
}

/** 下载 / 删模型之后调一次，别让 2 秒缓存挡住刚变的状态。 */
export function invalidateApiSettingsCache(): void {
  cached = null
}

/**
 * 定下这次用哪个模型。
 *
 * 调用方只需要说「我要做配音」，不需要知道本地装了什么、云端配了什么。
 * `requested` 是 AI 或界面显式点名的那一个 —— 给了但不可用会**失败**，
 * 不静默换（理由见 `resolveCapability` 的注释）。
 */
export async function pickCapability(
  cap: ModelCapability,
  requested?: { providerId?: string; modelId?: string }
): Promise<CapabilityResolution> {
  const settings = await apiSettingsForPick()
  const prefs = useSettings.getState().modelPrefs
  const result = resolveCapability(cap, settings, prefs, requested)
  if (result.ok) {
    previewLog.log('agent', 'info', '能力模型已选定', {
      能力: capabilityDef(cap)?.label ?? cap,
      选中: `${result.providerId}/${result.modelId}`,
      来源: result.source,
      本地: result.local
    })
  } else {
    // 「为什么又用错模型了」的排查起点：这里会列出当时到底有什么可用
    previewLog.count(`agent.capability.unavailable.${cap}`)
    previewLog.log('agent', 'warn', '没有可用的能力模型', {
      能力: capabilityDef(cap)?.label ?? cap,
      请求的: requested?.modelId || '(未指定)',
      原因: result.message
    })
  }
  return result
}

/**
 * 只在**云端**选项里挑（「缺素材时自动生成 = 云模型生成」、AI 视频窗口用）。
 *
 * `pickCapability` 的排序是本地优先（免费、不出网）——用户在设置里明确选了「云模型生成」时，
 * 还挑中本地 SD 就等于这个设置不生效。优先级同 resolveCapability：调用方指定 > 设置里钉的（得是云端的）> 自动挑。
 */
export async function pickCloudCapability(
  cap: ModelCapability,
  requested?: { providerId?: string; modelId?: string }
): Promise<CapabilityResolution> {
  const settings = await apiSettingsForPick()
  const options = capabilityOptions(cap, settings).filter((item) => !item.local)
  const usable = options.filter((item) => item.ready)
  const available = usable.map((item) => `${item.providerId}/${item.modelId}（${item.providerName}）`)
  const ok = (item: CapabilityOption, source: '调用方指定' | '设置里指定' | '自动挑选'): CapabilityResolution => ({
    ok: true,
    providerId: item.providerId,
    modelId: item.modelId,
    source,
    local: false,
    engineId: item.providerId
  })
  const wantedModel = requested?.modelId?.trim() ?? ''
  const wantedProvider = requested?.providerId?.trim() ?? ''
  if (wantedModel || wantedProvider) {
    const hit = usable.find(
      (item) => (!wantedModel || item.modelId === wantedModel) && (!wantedProvider || item.providerId === wantedProvider)
    )
    if (hit) return ok(hit, '调用方指定')
    const known = options.find((item) => item.modelId === wantedModel)
    return {
      ok: false,
      message:
        (known ? `「${wantedModel}」现在不能用：${known.note || '这家厂商还没配好'}。` : `没有名为「${wantedModel || wantedProvider}」的云端${capabilityDef(cap)?.label ?? cap}模型。`) +
        (available.length ? `现在能用的是：${available.join('、')}` : '云端一个可用的都没有。'),
      available
    }
  }
  const saved = useSettings.getState().modelPrefs[cap]
  if (saved?.modelId) {
    const hit = usable.find(
      (item) => item.modelId === saved.modelId && (!saved.providerId || item.providerId === saved.providerId)
    )
    if (hit) return ok(hit, '设置里指定')
  }
  if (usable[0]) return ok(usable[0], '自动挑选')
  return {
    ok: false,
    message:
      `没有可用的云端${capabilityDef(cap)?.label ?? cap}模型：` +
      (options.length ? `${options.length} 个候选的厂商都还没配密钥。` : '这项能力没有接云端厂商。') +
      '去「菜单栏 → API 配置」填千问 / 豆包 / MiniMax 的 Key。',
    available: []
  }
}

/** 设置页用：这项能力现在有哪些选项（含不可用的，带原因）。 */
export async function capabilityChoices(cap: ModelCapability): Promise<CapabilityOption[]> {
  const settings = await apiSettingsForPick()
  return capabilityOptions(cap, settings)
}

/**
 * 给 `modelPick.ts` 那条老链路用的「偏好」。
 *
 * `pickVisionModel` / `pickModel` 收一个 `prefer`，原来一律传 `currentAgentModel()`——
 * 也就是「用户在对话窗口里选的那个厂商」。那个默认是对的，但它**压不住设置里的指定**：
 * 用户在「设置 → 模型与工具」里把画面理解钉到某个模型上之后，
 * 抽帧看画面仍然会按对话窗口那家去挑，等于那个设置对这条路无效。
 *
 * 所以这里做一层：设置里钉了就用钉的，没钉才退回对话窗口那家。
 * 返回的形状和 `currentAgentModel()` 一致，调用点只要换个函数名。
 *
 * 注意这**不是** `pickCapability`：那条路会自己校验可用性并可能失败，
 * 而 `pickModel` 是「挑一个尽量合适的，挑不到返回 null」的老语义，
 * 两者的失败处理方式不同，不宜强行合并。
 */
export function preferredFor(cap: ModelCapability): { providerId?: string; modelId?: string } | null {
  const saved = useSettings.getState().modelPrefs[cap]
  if (saved?.modelId) return { providerId: saved.providerId, modelId: saved.modelId }
  return currentAgentModel()
}
