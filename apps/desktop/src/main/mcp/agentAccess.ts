/**
 * One narrow, local-only request for an editor whose HTTP server is off.
 * No port, credentials, command or path is supplied by the requesting program.
 * A fresh marker for each editor session keeps stale requests from working.
 */
import { randomBytes } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, readdirSync, unlinkSync, watch, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'

type Marker = { pid: number; id: string; edition: string }
const markerName = (pid: number) => 'agent-' + pid + '.json'
const requestName = (id: string) => 'enable-all-' + id + '.request'

function remove(path: string) {
  try { unlinkSync(path) } catch { /* already consumed or editor closed */ }
}
function read(path: string) {
  try { return JSON.parse(readFileSync(path, 'utf8')) } catch { return null }
}
export function availableEditors(dir: string, edition: string): Marker[] {
  if (!existsSync(dir)) return []
  const found: Marker[] = []
  for (const name of readdirSync(dir)) {
    if (!/^agent-[1-9]\d{0,9}\.json$/.test(name)) continue
    const m = read(join(dir,name))
    if (!m || !Number.isSafeInteger(m.pid) || m.pid <= 0 || name !== markerName(m.pid) ||
        typeof m.id !== 'string' || !/^[a-f0-9]{32}$/.test(m.id) || m.edition !== edition) continue
    try { process.kill(m.pid,0); found.push(m) } catch { /* stale marker */ }
  }
  return found
}
export function registerLocalAccess(dir: string, edition: string, activate: () => Promise<void>, onError: (e: unknown) => void) {
  mkdirSync(dir,{ recursive:true, mode:0o700 })
  const id = randomBytes(16).toString('hex')
  const marker = join(dir,markerName(process.pid))
  const request = join(dir,requestName(id))
  let closed = false
  function consume() {
    if (closed) return
    try { unlinkSync(request) } catch { return }
    void activate().catch(onError)
  }
  const watcher = watch(dir, { persistent:false }, (_event,name) => {
    if (!name || name === requestName(id)) consume()
  })
  watcher.on('error',onError)
  writeFileSync(marker, JSON.stringify({ pid:process.pid, id, edition }), {mode:0o600})
  return () => {
    closed = true
    watcher.close()
    remove(request)
    remove(marker)
  }
}
export async function requestFullAccess(dir: string, edition: string): Promise<boolean> {
  const editors = availableEditors(dir,edition)
  if (!editors.length) return false
  if (editors.length !== 1) throw Error('同一数据目录有多个剪辑高手实例，请只保留目标窗口。')
  const {id,pid} = editors[0]
  const request = join(dir,requestName(id))
  const ready = () => {
    const c = read(join(dir,'connection.json'))
    return c?.enabled === true && c.pid === pid && c.toolMode === 'all'
  }
  if (ready()) return true
  try { writeFileSync(request,'',{flag:'wx',mode:0o600}) }
  catch (error) { if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error }
  for (let n=0;n<100;n++) {
    await delay(100)
    if (ready()) return true
    if (read(join(dir,markerName(pid)))?.id !== id) throw Error('编辑器已退出或切换，请重新连接。')
  }
  remove(request)
  throw Error('未能启用全部 MCP 工具，请检查编辑器是否响应、端口是否占用。')
}
