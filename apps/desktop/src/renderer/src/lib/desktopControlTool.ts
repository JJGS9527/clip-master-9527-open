/**
 * 实验功能「鼠标键盘操控（AI 对话）」的 AI 工具 desktop_control：把参数转给主进程（main/aiEval/desktopControl.ts）。
 * 开没开、是不是外部 Agent 调的，在 agentTools.ts 的 runAgentTool 入口统一拦（DESKTOP_GATED_TOOLS）。
 * shot 的截图作为图片交给模型看，结果文字里不放图片数据。
 */
import { DESKTOP_CONTROL_TOOL, type DesktopControlAction, type DesktopControlRequest } from '../../../shared/desktopControl'
import { toolEditor as useEditor } from '../store'
import type { AgentToolResult } from './agentTools'

export { DESKTOP_CONTROL_TOOL }

type Raw = Record<string, unknown>
const ACTIONS: ReadonlySet<string> = new Set(['windows', 'shot', 'controls', 'front', 'click', 'type', 'key', 'record_start', 'record_stop'])
const str = (v: unknown): string | undefined => (typeof v === 'string' && v.trim() ? v : undefined)
const num = (v: unknown): number | undefined => (typeof v === 'number' && Number.isFinite(v) ? v : typeof v === 'string' && v.trim() && Number.isFinite(Number(v)) ? Number(v) : undefined)

export async function runDesktopControl(args: Raw): Promise<AgentToolResult> {
  const action = String(args.action ?? '')
  if (!ACTIONS.has(action)) return { content: JSON.stringify({ ok: false, message: `action 只能是 ${[...ACTIONS].join(' / ')}` }) }
  const req: DesktopControlRequest = {
    action: action as DesktopControlAction,
    ...(num(args.hwnd) !== undefined ? { hwnd: num(args.hwnd) } : {}),
    ...(str(args.title) ? { title: str(args.title) } : {}),
    ...(str(args.process) ? { process: str(args.process)?.replace(/\.exe$/i, '') } : {}),
    ...(num(args.maxW) !== undefined ? { maxW: num(args.maxW) } : {}),
    ...(Array.isArray(args.types) ? { types: (args.types as unknown[]).map(String) } : {}),
    ...(str(args.name) ? { name: str(args.name) } : {}),
    ...(str(args.exact) ? { exact: str(args.exact) } : {}),
    ...(num(args.x) !== undefined ? { x: num(args.x) } : {}),
    ...(num(args.y) !== undefined ? { y: num(args.y) } : {}),
    ...(typeof args.text === 'string' ? { text: args.text } : {}),
    ...(str(args.keys) ? { keys: str(args.keys) } : {}),
    ...(num(args.fps) !== undefined ? { fps: num(args.fps) } : {})
  }
  // 会抢键盘鼠标的动作：状态栏先说一声，用户看得到是 AI 在动
  if (['front', 'click', 'type', 'key'].includes(action)) useEditor.getState().setStatus(`AI 在操作别的程序（${action}）：先别动键盘鼠标`)
  const r = await window.desktop.desktopControl(req)
  if (action === 'shot' && r.ok && typeof r.data === 'string') {
    const { data, mime, ...rest } = r
    return { content: JSON.stringify(rest), images: [{ mime: mime === 'image/png' ? 'image/png' : 'image/jpeg', data }] }
  }
  return { content: JSON.stringify(r) }
}
