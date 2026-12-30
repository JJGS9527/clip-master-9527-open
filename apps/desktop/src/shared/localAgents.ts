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
