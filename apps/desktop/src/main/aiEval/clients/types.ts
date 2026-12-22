/**
 * AI 客户端驱动：测评采集器（aiEvalRunner）通过它操作一个 AI 客户端（豆包电脑版、以后的 Trae / Cherry Studio …）。
 * 每个客户端一个文件（clients/<id>.ts），登记在 clients/index.ts；客户端列表和「能不能用」在 shared/aiClients.ts。
 *
 * 新接一个客户端要做的：找主窗口、没开时打开、检查 / 修好它和剪辑高手9527 的连接（MCP），
 * 新开一个任务、切模型、往输入框里发一段话、看它这会儿忙不忙（在不在等人点权限框）、替用户拒绝、点停止。
 */
import type { AiClientId } from '../../../shared/aiClients'
import type { WinInfo } from '../winHelper'

export type ClientUiState = 'permission' | 'busy' | 'idle' | 'unknown'
export type DriverResult = { ok: boolean; message: string }

export type EnsureConnectorOptions = {
  /** 这一份剪辑高手9527 的命令行桥脚本（豆包「命令」方式的连接器跑的就是它） */
  bridgeScript: string
  /** 客户端里连接器的名字（默认 kb-clip-open） */
  connectorName: string
  /** 重启连接器以后最多等几秒连上 */
  waitSec: number
  /** 写进测评日志 */
  note: (text: string) => void
}

export interface AiClientDriver {
  id: AiClientId
  label: string
  findWindow(): Promise<WinInfo | null>
  /** 没开（或缩在托盘里）时打开，等到界面能用；exe 给了就用它 */
  launch(exe?: string): Promise<DriverResult & { win?: WinInfo }>
  /** 开跑前：它的连接器有没有连着这一份剪辑高手9527，没连上就去修；修不了的说清楚怎么办 */
  ensureConnector(hwnd: number, options: EnsureConnectorOptions): Promise<DriverResult & { warn?: boolean }>
  newTask(hwnd: number): Promise<DriverResult>
  currentModel(hwnd: number): Promise<string>
  modelOptions(hwnd: number): Promise<{ current: string; options: string[]; message?: string }>
  setModel(hwnd: number, want: string): Promise<DriverResult & { current: string }>
  send(hwnd: number, text: string): Promise<DriverResult>
  state(hwnd: number): Promise<{ state: ClientUiState; ask: string }>
  /** 点掉权限请求（拒绝） */
  deny(hwnd: number): Promise<boolean>
  /** 让它停下这一轮 */
  stop(hwnd: number): Promise<DriverResult>
  /** 只看一眼连接器在客户端界面上的状态（不重启；开跑前检查、自检用） */
  inspectConnector?(hwnd: number, name: string): Promise<DriverResult & { found: boolean; status: string }>
}
