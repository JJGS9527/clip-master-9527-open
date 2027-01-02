/** Local processes and authorized assistants share the same editor tool loop. */
export const AGENT_PROVIDER = 'agent-cli'
export const agentProtocols = {
  acp: 'ACP · 无参数',
  subcommand: 'ACP · acp 子命令',
  flag: 'ACP · --acp 参数',
  stdin: '标准输入输出 · 文本或 JSON',
  codex: 'Codex CLI',
  claude: 'Claude Code'
} as const
export type AgentProtocol = keyof typeof agentProtocols
export type AgentSource = {
  id: string
  name: string
  protocol: AgentProtocol | 'workbuddy'
  path: string
  custom?: boolean
  available: boolean
  note: string
}
export type AgentCatalog = { items: AgentSource[]; notices: string[]; workBuddyConfigured: boolean }
export type AgentSetup =
  | { action: 'scan' }
  | { action: 'add'; name: string; protocol: AgentProtocol }
  | { action: 'remove'; id: string }
  | { action: 'workbuddy'; token: string }
export const AGENT_SETUP_CHANNEL = 'agent:localSetup'


// A connection is a provider. Earlier versions stored its ID in modelId.
export type AgentProviderId = typeof AGENT_PROVIDER | `agent-cli:${string}`
export type AgentModel = { id: string; name: string }
export type AgentModels = { items: AgentModel[]; current?: string; note: string }
export const AGENT_MODELS_CHANNEL = 'agent:connectionModels'
export const isAgentProvider = (id: string): id is AgentProviderId =>
  typeof id === 'string' && (id === AGENT_PROVIDER || id.startsWith(AGENT_PROVIDER + ':'))
export const agentProvider = (id: string): AgentProviderId => `agent-cli:${id}`
export function agentSelection(providerId: string, modelId = '') {
  if (providerId === AGENT_PROVIDER) return { id: modelId, model: '' }
  if (isAgentProvider(providerId)) return { id: providerId.slice(AGENT_PROVIDER.length + 1), model: modelId }
  return { id: '', model: '' }
}
export function validAgentModel(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0 && value.length <= 200 &&
    value.trim() === value && !/^[\-@]|[\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]/.test(value)
}
export const canEnterModel = (p: AgentSource['protocol']) => p === 'codex' || p === 'claude'
export const isAcp = (p: AgentSource['protocol']) => p === 'acp' || p === 'flag' || p === 'subcommand'
export function builtInModels(protocol: AgentSource['protocol']): AgentModel[] {
  return protocol === 'claude'
    ? ['sonnet', 'opus', 'haiku'].map(id => ({ id, name: id[0].toUpperCase() + id.slice(1) }))
    : []
}
