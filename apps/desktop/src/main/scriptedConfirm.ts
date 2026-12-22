/**
 * 端到端自检用：确认框按脚本回答（tmp-audit/plugin-p2-e2e.cjs、tmp-audit/douyin-open-cli/test）。
 *
 * 只在**非正式构建**、并且带 `--enable-automation` 启动、并且设了 KB_E2E_CONFIRM_FILE 时生效：
 * 文件里是 { answers: number[], asked: string[] }，每弹一次框取走一个答案、把问题记进 asked；
 * answers 空了就返回 null，照常弹原生框。正式构建（IS_HARDENED_BUILD）里这段永远不生效。
 */
import { app } from 'electron'
import { readFileSync, writeFileSync } from 'node:fs'
import { mainLog } from './fileLog'
import { IS_HARDENED_BUILD } from './security/buildFlags'

export function scriptedConfirmAnswer(message: string): number | null {
  const file = process.env.KB_E2E_CONFIRM_FILE
  if (IS_HARDENED_BUILD || !file || !app.commandLine.hasSwitch('enable-automation')) return null
  try {
    const state = JSON.parse(readFileSync(file, 'utf8')) as { answers?: unknown[]; asked?: string[] }
    const answers = Array.isArray(state.answers) ? state.answers : []
    if (!answers.length) return null
    const answer = Number(answers.shift())
    writeFileSync(file, JSON.stringify({ answers, asked: [...(state.asked ?? []), message] }))
    mainLog('dialog:confirm', 'info', '确认框按自检脚本回答', { message, answer })
    return Number.isFinite(answer) ? answer : null
  } catch {
    return null
  }
}
