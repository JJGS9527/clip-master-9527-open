/**
 * 主窗口这一头的「抖音助手」桥（实验功能，见 shared/douyinAssistant.ts）：
 * - 把实验开关、AI 剪辑选的模型、抖音助手能调的四个剪辑工具的说明报给主进程（hello）；
 * - 抖音助手要调剪辑工具（导出当前工程 / 读时间线 / 读字幕 / 查素材库）：在这里用 runAgentTool 执行，结果交回去；
 * - 抖音助手转交来的剪辑任务：用 AI 剪辑的对话跑一轮（runScripted，新开一个会话），把最后的回复交回去。
 */
import { AGENT_TOOLS } from '../../../shared/agentChat'
import { FROM_ASSISTANT_MARK, isEditorToolForAssistant, type DaEditorRequest, type DaTab } from '../../../shared/douyinAssistant'
import { useEditor } from '../store'
import { useAgent } from '../store/agentStore'
import { useSettings } from '../store/settingsStore'
import { runAgentTool } from './agentTools'
import { isExperimentalOn } from './experimental'

function hello(): void {
  const agent = useAgent.getState()
  const path = useEditor.getState().projectFilePath ?? ''
  void window.desktop
    .douyinAssistantHello({
      enabled: isExperimentalOn('douyinAssistant'),
      ...(agent.providerId ? { providerId: agent.providerId } : {}),
      ...(agent.modelId ? { modelId: agent.modelId } : {}),
      ...(path ? { projectName: path.split(/[\\/]/).pop() ?? '' } : {}),
      editorTools: AGENT_TOOLS.filter((tool) => isEditorToolForAssistant(tool.name))
    })
    .catch(() => undefined)
}

async function handle(req: DaEditorRequest): Promise<void> {
  const reply = (ok: boolean, content: string): void => void window.desktop.douyinAssistantEditorReply(req.reqId, { ok, content }).catch(() => undefined)
  if (!isExperimentalOn('douyinAssistant')) return reply(false, '「抖音助手」实验功能关着：到主窗口「设置 → 实验功能」里打开')
  try {
    if (req.kind === 'tool') {
      if (!isEditorToolForAssistant(req.name)) return reply(false, `抖音助手不能调 ${req.name}`)
      const result = await runAgentTool(req.name, req.args)
      return reply(true, result.content)
    }
    const agent = useAgent.getState()
    if (agent.run.running) return reply(false, 'AI 剪辑正在跑一轮别的事，等它停了再转交（或者让用户先停掉）')
    const out = await agent.runScripted({ text: `${FROM_ASSISTANT_MARK}\n${req.text}`, title: '抖音助手转交' })
    if (!out) return reply(false, 'AI 剪辑正在忙，没接上')
    if (out.aborted) return reply(false, '用户在 AI 剪辑里停掉了这件事')
    return reply(out.ok, out.content || (out.exhausted ? 'AI 剪辑这一轮的步数用完了，还没做完（让用户在 AI 剪辑里点继续）' : '（AI 剪辑没写回复）'))
  } catch (error) {
    return reply(false, error instanceof Error ? error.message : String(error))
  }
}

/** App 挂载时装一次；返回卸载函数 */
export function installDouyinBridge(): () => void {
  const off = window.desktop.onDouyinAssistantEditorRequest((req) => void handle(req))
  const unsubs = [
    useSettings.subscribe((s, p) => {
      if (s.experimental !== p.experimental) hello()
    }),
    useAgent.subscribe((s, p) => {
      if (s.modelId !== p.modelId || s.providerId !== p.providerId) hello()
    })
  ]
  hello()
  return () => {
    off()
    for (const u of unsubs) u()
  }
}

/** 菜单栏按钮：打开抖音助手窗口（信息先报一份过去） */
export function openDouyinAssistantWindow(tab?: DaTab): void {
  hello()
  void window.desktop.douyinAssistantOpen(tab)
}
