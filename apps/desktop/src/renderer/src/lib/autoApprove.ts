import { useSettings } from '../store/settingsStore'

/**
 * 内置 AI 对话的「自动审批」现在开没开：输入框上的开关，或者快捷工作流跑一批时临时当成开（选了工作流、点了运行就算批准过了，不去拨用户的开关）。
 * agentRun 每轮按它写 <approval>；导出遇到同名文件时按它决定弹不弹框（开着 = 自动加序号，旧文件不动）。
 * 从 agentRun.ts 挪出来：agentTools.ts 也要读，放在 agentRun 里会成循环引用。
 */
let forcedAutoApprove = false
export function setForcedAutoApprove(on: boolean): void {
  forcedAutoApprove = on
}
export function autoApproveOn(): boolean {
  return forcedAutoApprove || useSettings.getState().ai.agentAutoApprove
}
