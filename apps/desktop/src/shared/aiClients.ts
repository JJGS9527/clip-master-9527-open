/**
 * 「AI 操控鼠标键盘去用别的软件」这一系列支持的 AI 客户端（AI 剪辑大测评的参赛客户端）。
 *
 * 每个客户端一个驱动（主进程 main/aiEval/clients/<id>.ts）：找主窗口、没开就打开、检查并修好它和剪辑高手9527 的连接器、
 * 新开任务、切模型、发提示词、读界面忙闲、点掉权限框、点停止。现在只有豆包电脑版做完了，其他的先登记在这里（ready:false），
 * 设置窗口和 AI 工具里显示「计划中」，选了会直接说还没接。
 */
export type AiClientId = 'doubao-desktop' | 'trae' | 'cherry-studio' | 'qwen-work' | 'kimi-work' | 'qoderwork'

export type AiClientInfo = {
  id: AiClientId
  label: string
  /** 驱动做完了能用 */
  ready: boolean
  /** 一句话：能做什么 / 还差什么 */
  note: string
}

export const AI_CLIENTS: readonly AiClientInfo[] = [
  {
    id: 'doubao-desktop',
    label: '豆包电脑版',
    ready: true,
    note: '没开会自动打开；开跑前检查连接器 kb-clip-open，启动失败自动去设置里点「重新启动」；新开工作任务、在模型菜单里切模型、发提示词、盯界面忙闲、替你拒绝本机操作、超时点停止'
  },
  { id: 'trae', label: 'Trae', ready: false, note: '计划中' },
  { id: 'cherry-studio', label: 'Cherry Studio', ready: false, note: '计划中' },
  { id: 'qwen-work', label: '千问办公', ready: false, note: '计划中' },
  { id: 'kimi-work', label: 'Kimi Work', ready: false, note: '计划中' },
  { id: 'qoderwork', label: 'QoderWork', ready: false, note: '计划中' }
]

export function aiClientInfo(id: string | undefined): AiClientInfo | undefined {
  return AI_CLIENTS.find((item) => item.id === (id || 'doubao-desktop'))
}

/** 主进程推给界面的测评进度（IPC 频道 aiEval:progress）：哪一步、日志一行、计数，按了停止快捷键时 cancelRequested */
export type AiEvalProgressEvent = {
  id?: string
  phase?: string
  note?: string
  elapsedSec?: number
  calls?: number
  failed?: number
  asks?: number
  ui?: string
  cancelRequested?: boolean
}
export const AI_EVAL_PROGRESS_CHANNEL = 'aiEval:progress'
/** 测评跑着时按它停（全局快捷键：豆包在最前面时也能按） */
export const AI_EVAL_STOP_ACCELERATOR = 'CommandOrControl+Alt+Q'
export const AI_EVAL_STOP_KEYS_LABEL = 'Ctrl+Alt+Q'
