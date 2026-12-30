import { useSettings } from '../store/settingsStore'

// 工作流的授权由对应的 ToolSession 携带，不能改变其他对话的默认值。
export function autoApproveOn(): boolean {
  return useSettings.getState().ai.agentAutoApprove
}
