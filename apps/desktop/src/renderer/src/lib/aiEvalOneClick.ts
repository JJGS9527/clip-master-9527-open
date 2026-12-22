import { autoCollect } from './evalAssets'
import { assembleComparison } from './evalComparison'
import { experimentalOffMessage, isExperimentalOn } from './experimental'
import { aiClientInfo } from '../../../shared/aiClients'
import { runAgentTool } from './agentTools'
import { aiEvalCancelled, useAiEvalProgress } from './aiEvalProgress'

export type AiEvalOneClickOptions = {
  source: string
  topic?: string
  models: string[]
  prompt: string
  client: string
  timeoutMin: number
  aspect: string
  voice?: string
  recordAudio: boolean
  exportAfter: boolean
}

const PROVIDERS: Array<[RegExp, string]> = [
  [/^(豆包|doubao)/i, '豆包'],
  [/^deepseek/i, 'DeepSeek'],
  [/^(qwen|通义)/i, '通义千问'],
  [/^kimi/i, 'Kimi'],
  [/^glm/i, '智谱'],
  [/^minimax/i, 'MiniMax'],
  [/^step/i, '阶跃'],
  [/^mimo/i, '小米 MiMo']
]
/** 豆包模型菜单里的名字 → 厂商（资料卡和随包 logo 按它找） */
export function providerOf(model: string): string {
  return PROVIDERS.find(([re]) => re.test(model.trim()))?.[1] ?? (model.trim().split(/\s+/)[0] || '厂商')
}

const parse = (content: string): Record<string, unknown> => {
  try {
    return JSON.parse(content) as Record<string, unknown>
  } catch {
    return { ok: false, message: content.slice(0, 300) }
  }
}

export async function runAiEvalOneClick(o: AiEvalOneClickOptions): Promise<void> {
  const progress = useAiEvalProgress.getState()
  progress.begin({ title: 'AI 剪辑大测评 · 一键任务', total: o.models.length, client: aiClientInfo(o.client)?.label ?? o.client })
  let message = '没做完'
  let ok = false
  try {
    if (!isExperimentalOn('desktopControl')) throw new Error(experimentalOffMessage('desktopControl'))
    const args = {
      auto: true,
      source: { path: o.source, ...(o.topic ? { topic: o.topic } : {}) },
      prompt: o.prompt,
      contestants: o.models.map((model) => ({ provider: providerOf(model), model })),
      client: o.client,
      timeoutMin: o.timeoutMin,
      aspect: o.aspect,
      ...(o.voice ? { voice: o.voice } : {}),
      recordAudio: o.recordAudio
    }
    const result = await autoCollect(args)
    if ('content' in result) throw new Error(String(parse(result.content).message ?? '测评采集失败'))
    progress.setPhase('按参赛顺序编排录屏和原声成片')
    message = await assembleComparison(result.evalDir, o.aspect, o.voice)
    if (aiEvalCancelled()) throw new Error('已停止，编排好的片段仍保留在时间线上')
    ok = true
    if (o.exportAfter) {
      progress.setPhase('导出测评片')
      const ex = parse((await runAgentTool('export_video', JSON.stringify({ name: 'AI 剪辑大测评' }))).content)
      const file = Array.isArray(ex.outputs) ? String(ex.outputs[0] ?? '') : ''
      if (ex.ok === true && file) message += `；导出：${file}`
      else {
        ok = false
        message += `；导出没成：${String(ex.message ?? '')}`
      }
    }
  } catch (error) {
    ok = false
    message = `没做完：${error instanceof Error ? error.message : String(error)}`
  } finally {
    useAiEvalProgress.getState().finish(message, ok)
  }
}
