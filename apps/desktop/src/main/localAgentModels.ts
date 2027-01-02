import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { builtInModels, isAcp, validAgentModel, type AgentModels, type AgentModel } from '../shared/localAgents'
import type { ResolvedAgent } from './localAgentDiscovery'
import { runProcessTurn } from './localAgentProcess'

export function codexModels(raw: string): AgentModels {
  let data: unknown
  try { data = JSON.parse(raw) } catch { throw Error('Codex 未返回可用的模型目录，可手动填写模型 ID。') }
  const rows = Array.isArray(data) ? data : (data as { models?: unknown[] } | null)?.models
  const items: AgentModel[] = []
  if (Array.isArray(rows)) {
    for (const m of rows.slice(0, 4096).sort((a,b) => (a?.priority ?? 999) - (b?.priority ?? 999))) {
      const id = m?.slug ?? m?.model ?? m?.id
      if (m?.hidden || (m?.visibility && m.visibility !== 'list') || !validAgentModel(id) || items.some(i => i.id === id)) continue
      const label = m.display_name ?? m.displayName
      items.push({ id, name: validAgentModel(label) ? label : id })
      if (items.length >= 500) break
    }
  }
  if (!items.length) throw Error('此版本的 Codex 没有返回公开模型，可手动填写模型 ID。')
  return { items, note: '来自本机 Codex 版本。实际可用范围取决于登录账号。' }
}

// Invoked only on explicit selection or refresh. Discovery never runs a CLI.
// No prompt, project, media, or generation request is part of this query.
export async function queryAgentModels(agent: ResolvedAgent): Promise<AgentModels> {
  if (agent.protocol === 'claude') return { items: builtInModels('claude'), note: '可选择 Claude 别名，也可输入完整模型 ID。' }
  if (agent.protocol !== 'codex' && !isAcp(agent.protocol)) return { items: [], note: '此连接由工具管理模型。' }
  const dir = await mkdtemp(join(tmpdir(), 'jjgs-models-'))
  const signal = AbortSignal.timeout(18_000)
  try {
    const raw = await runProcessTurn(agent, dir, signal, undefined, { listModels: true })
    return agent.protocol === 'codex' ? codexModels(raw) : JSON.parse(raw) as AgentModels
  } catch (e) {
    if (signal.aborted) throw Error('模型列表读取超时，可重新读取或使用默认模型。')
    if (agent.protocol === 'codex') throw Error('当前 Codex 无法列出模型。可输入模型 ID，或更新 CLI 后刷新。')
    throw e
  } finally {
    await rm(dir, { recursive: true, force: true, maxRetries: 4, retryDelay: 180 }).catch(() => undefined)
  }
}
