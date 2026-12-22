/**
 * 测评采集器的 Windows 小助手（脚本见 winHelperScript.ts）：起一个常驻的 Windows PowerShell，一行一条 JSON 命令。
 * 启动约 3 秒；之后每条命令几毫秒到几百毫秒（UI 自动化扫一遍控件树要几百毫秒）。
 */
import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process'
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { createInterface } from 'node:readline'
import { tmpdir } from 'node:os'
import { mainError, mainLog } from '../fileLog'
import { WIN_HELPER_PS1 } from './winHelperScript'

export type WinReply = { id: number; ok: boolean; message?: string;[key: string]: unknown }
export type WinInfo = { hwnd: number; pid: number; min: boolean; cls: string; title: string; rect: string; max?: boolean }

let proc: ChildProcessWithoutNullStreams | null = null
let starting: Promise<void> | null = null
let seq = 0
const waiting = new Map<number, (r: WinReply) => void>()

function start(): Promise<void> {
  if (proc && !proc.killed && proc.exitCode === null) return Promise.resolve()
  if (starting) return starting
  starting = new Promise<void>((resolve, reject) => {
    const file = join(tmpdir(), `kb-aieval-helper-${process.pid}.ps1`)
    writeFileSync(file, `\uFEFF${WIN_HELPER_PS1}`, 'utf8')
    // KB_HELPER_PARENT：小助手看着这个进程，它没了自己退出（主进程被强杀时不会留下一个一直在录屏的孤儿）
    const p = spawn('powershell.exe', ['-NoProfile', '-STA', '-ExecutionPolicy', 'Bypass', '-File', file], { windowsHide: true, env: { ...process.env, KB_HELPER_PARENT: String(process.pid) } })
    proc = p
    let err = ''
    const timer = setTimeout(() => reject(new Error(`测评助手 15 秒没起来：${err.slice(0, 300)}`)), 15000)
    p.stderr.on('data', (d: Buffer) => {
      err += d.toString()
      if (err.length > 4000) err = err.slice(-4000)
    })
    createInterface({ input: p.stdout }).on('line', (line) => {
      let m: WinReply & { ready?: boolean }
      try {
        m = JSON.parse(line) as WinReply & { ready?: boolean }
      } catch {
        return
      }
      if (m.ready) {
        clearTimeout(timer)
        mainLog('aiEval', 'info', '测评助手已启动')
        resolve()
        return
      }
      const w = waiting.get(m.id)
      if (w) {
        waiting.delete(m.id)
        w(m)
      }
    })
    p.on('exit', (code) => {
      clearTimeout(timer)
      if (code) mainError('aiEval', '测评助手退出了', undefined, { code, stderr: err.slice(-600) })
      for (const w of waiting.values()) w({ id: 0, ok: false, message: '测评助手退出了' })
      waiting.clear()
      proc = null
      reject(new Error(`测评助手退出（${code}）：${err.slice(0, 300)}`))
    })
  }).finally(() => {
    starting = null
  })
  return starting
}

/** 发一条命令，等回包（默认 20 秒超时） */
export async function win(cmd: string, args: Record<string, unknown> = {}, timeoutMs = 20000): Promise<WinReply> {
  await start()
  const id = ++seq
  return new Promise<WinReply>((resolve) => {
    const timer = setTimeout(() => {
      waiting.delete(id)
      resolve({ id, ok: false, message: `「${cmd}」${Math.round(timeoutMs / 1000)} 秒没回` })
    }, timeoutMs)
    waiting.set(id, (r) => {
      clearTimeout(timer)
      resolve(r)
    })
    proc?.stdin.write(`${JSON.stringify({ id, cmd, ...args })}\n`)
  })
}

export async function findWindows(process: string, title = ''): Promise<WinInfo[]> {
  const r = await win('find', { process, title })
  return Array.isArray(r.windows) ? (r.windows as WinInfo[]) : []
}

export function stopWinHelper(): void {
  try {
    proc?.stdin.write(`${JSON.stringify({ id: 0, cmd: 'quit' })}\n`)
  } catch {
    // 已经退了
  }
  setTimeout(() => proc?.kill(), 800)
}
