import { installedModels } from '../../../shared/apiSettings'
import { aiMattingPreferences, type AiMattingEffectId } from '../../../shared/matting'

/**
 * 所有 AI 风格共用一个能力判断。效果条仅定位时间段和存修边参数，实际算法由
 * matting:apply 在主进程选择。SAM 单独安装时也能使用，不能让旧的人像模型检查提前挡住。
 */
export async function availableMattingTarget(): Promise<AiMattingEffectId | null> {
  const { aiMethod } = aiMattingPreferences()
  if (aiMethod === 'algorithm') return 'fx-auto-matte'
  const sam = await window.desktop.samStatus?.().catch(() => null)
  if (sam?.installed && aiMethod === 'custom') return 'fx-auto-matte'
  const listed = await window.desktop.listApiModels?.('matting').catch(() => null)
  const settings = listed?.models?.length ? null : await window.desktop.getApiSettings?.().catch(() => null)
  const models = listed?.models?.length ? listed.models : settings?.providers.matting?.models ?? []
  const ids = installedModels(models).map(m => m.id.toLowerCase())
  const mod = ids.some(id => id.includes('modnet'))
  const bi = ids.some(id => id.includes('birefnet'))
  return mod || bi || sam?.installed ? 'fx-auto-matte' : null
}
