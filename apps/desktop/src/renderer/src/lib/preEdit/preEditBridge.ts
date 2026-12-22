import { previewLog } from '@kb/preview-engine'
import { handlePreEditAction, preEditCapturing, pushPreEditMessage, recordPreEditMessage } from './preEditSession'
/**
 * 剪辑前先出效果图：接住效果预览窗口发来的动作（意见 / 确认 / 放弃），
 * 交给试剪会话处理；要发给 AI 的消息以新一轮对话发出去。
 *
 * agentStore 用动态 import：agentStore → preEditSession 已经是静态依赖，这里再静态引 agentStore 会成环。
 */
/** AI 正忙时隔多久再试一次、最多等多久（确认已经把方案落到时间线了，消息必须送到 AI 手里） */
const RETRY_MS = 1500
const RETRY_MAX_MS = 30 * 60 * 1000
async function sendWhenIdle(chatId: string, text: string): Promise<void> {
  const { useAgent } = await import('../../store/agentStore')
  const started = Date.now()
  let told = false
  for (; ;) {
    const sent = useAgent.getState().sendPreEditMessage(chatId, text)
    if (sent.ok) {
      if (told) previewLog.info('preEdit', 'AI 忙完了，效果预览的消息已补发', { 等了秒: Math.round((Date.now() - started) / 1000) })
      return
    }
    // 会话没了（被删）就不再等
    if (/找不到这个会话/.test(sent.message)) {
      previewLog.warn('preEdit', '效果预览的消息没发出去：会话不在了', { chatId })
      pushPreEditMessage(chatId, `消息没发出去：${sent.message}`)
      return
    }
    if (!told) {
      told = true
      pushPreEditMessage(chatId, `AI 还在忙（${sent.message}），这一轮结束后会自动发出`)
    }
    if (Date.now() - started > RETRY_MAX_MS) {
      previewLog.warn('preEdit', '效果预览的消息等了太久还没发出去，放弃', { chatId, 等了分钟: Math.round((Date.now() - started) / 60000) })
      pushPreEditMessage(chatId, 'AI 一直在忙，消息没发出去，请在对话里手动说一声')
      return
    }
    await new Promise((ok) => setTimeout(ok, RETRY_MS))
  }
}
export function installPreEditBridge(): () => void {
  return window.desktop.onPreEditAction((action) => {
    void (async () => {
      try {
        const r = await handlePreEditAction(action)
        if (!r.startTurn) return
        if (preEditCapturing()) {
          recordPreEditMessage(r.chatId, r.startTurn)
          return
        }
        // AI 正忙（上一轮还没结束）时不丢：等它这一轮结束再自动发（12-01：原来只提示一句，确认消息就没了）
        await sendWhenIdle(r.chatId, r.startTurn)
      } catch (error) {
        previewLog.warn('preEdit', '处理效果预览窗口的动作失败', {
          kind: action.kind,
          detail: error instanceof Error ? error.message : String(error)
        })
      }
    })()
  })
}
