/**
 * MetaHuman 主播：调虚幻引擎「数字人演播室」插件的本机出片接口（UE 那边渲染，成片文件交回来）。
 *
 * - 连接信息：%LOCALAPPDATA%\DigitalHumanStudio\connection.json（UE 面板「出片 → 开启本机接口」后才有）；
 * - 只连 127.0.0.1，直接用 node:http（不经过系统代理）；令牌放 Authorization 头，不写日志。
 */
import { request } from 'node:http'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import type {
  MetahumanCharacter,
  MetahumanJob,
  MetahumanStatus,
  MetahumanSubmitResult,
  MetahumanTalkRequest
} from '../shared/metahuman'
import { mainError, mainLog } from './fileLog'
import { adoptResultPaths } from './storage'

const CAT = 'metahuman'
const NOT_OPEN = '虚幻引擎没开本机出片接口：打开装了「数字人演播室」插件的 UE 编辑器，在「窗口 → 数字人 → 数字人演播室 → 出片」里勾选「开启本机接口」'

type Conn = { url: string; token: string }

function connectionFile(): string {
  return join(process.env.LOCALAPPDATA ?? '', 'DigitalHumanStudio', 'connection.json')
}

async function readConnection(): Promise<Conn> {
  let raw: string
  try {
    raw = await readFile(connectionFile(), 'utf8')
  } catch {
    throw new Error(NOT_OPEN)
  }
  const info = JSON.parse(raw.replace(/^\uFEFF/, '')) as { enabled?: boolean; url?: string; token?: string }
  if (!info.enabled || !info.url || !info.token) throw new Error(NOT_OPEN)
  const url = new URL(info.url)
  if (url.hostname !== '127.0.0.1' && url.hostname !== 'localhost') throw new Error(`连接信息里的地址不是本机：${info.url}`)
  return { url: info.url.replace(/\/+$/, ''), token: info.token }
}

function call<T>(method: 'GET' | 'POST', path: string, body?: unknown, timeoutMs = 20_000): Promise<T> {
  return readConnection().then(
    (conn) =>
      new Promise<T>((resolve, reject) => {
        const url = new URL(conn.url + path)
        const payload = body === undefined ? undefined : Buffer.from(JSON.stringify(body), 'utf8')
        const req = request(
          {
            host: url.hostname,
            port: url.port,
            path: url.pathname + url.search,
            method,
            timeout: timeoutMs,
            headers: {
              Authorization: `Bearer ${conn.token}`,
              Accept: 'application/json',
              ...(payload ? { 'Content-Type': 'application/json; charset=utf-8', 'Content-Length': payload.length } : {})
            }
          },
          (res) => {
            const chunks: Buffer[] = []
            res.on('data', (c: Buffer) => chunks.push(c))
            res.on('end', () => {
              const text = Buffer.concat(chunks).toString('utf8')
              let data: Record<string, unknown> = {}
              try {
                data = text ? (JSON.parse(text) as Record<string, unknown>) : {}
              } catch {
                data = { ok: false, message: text.slice(0, 300) }
              }
              if ((res.statusCode ?? 500) >= 400) {
                reject(new Error(`UE 返回 ${res.statusCode}：${String(data.message ?? text.slice(0, 200))}`))
                return
              }
              resolve(data as T)
            })
          }
        )
        req.on('timeout', () => req.destroy(new Error('UE 本机接口没响应（超时）')))
        req.on('error', (error) => {
          const code = (error as NodeJS.ErrnoException).code
          reject(code === 'ECONNREFUSED' ? new Error(`连不上 UE（${conn.url}）：UE 编辑器是否开着、本机接口是否开启？`) : error)
        })
        if (payload) req.write(payload)
        req.end()
      })
  )
}

const errText = (error: unknown): string => (error instanceof Error ? error.message : String(error))

export async function metahumanStatus(): Promise<MetahumanStatus> {
  try {
    const s = await call<Record<string, unknown>>('GET', '/status')
    const conn = await readConnection()
    return {
      ok: true,
      message: 'UE 已连接',
      url: conn.url,
      engineVersion: String(s.engineVersion ?? ''),
      project: String(s.project ?? ''),
      activeJobs: Number(s.activeJobs ?? 0)
    }
  } catch (error) {
    return { ok: false, message: errText(error) }
  }
}

export async function metahumanCharacters(): Promise<{ ok: boolean; message: string; characters: MetahumanCharacter[] }> {
  try {
    const r = await call<{ characters?: MetahumanCharacter[] }>('GET', '/characters')
    return { ok: true, message: '', characters: Array.isArray(r.characters) ? r.characters : [] }
  } catch (error) {
    return { ok: false, message: errText(error), characters: [] }
  }
}

export async function metahumanSubmit(req: MetahumanTalkRequest): Promise<MetahumanSubmitResult> {
  try {
    const job = await call<MetahumanJob>('POST', '/talk', req, 60_000)
    mainLog(CAT, 'info', 'MetaHuman 出片任务已提交', { jobId: job.jobId, character: req.character, shot: req.shot })
    return { ok: true, job }
  } catch (error) {
    mainError(CAT, 'MetaHuman 出片任务提交失败', error, { character: req.character })
    return { ok: false, message: errText(error) }
  }
}

export async function metahumanJob(jobId: string): Promise<MetahumanJob | { ok: false; message: string }> {
  try {
    return await call<MetahumanJob>('GET', `/talk?id=${encodeURIComponent(jobId)}`)
  } catch (error) {
    return { ok: false, message: errText(error) }
  }
}

/**
 * 成片搬进工程缓存（和角色主播一样归到 aiVideo）：UE 输出在它自己的 Saved 目录，
 * 留在那里的话 UE 工程一清理，剪辑高手的工程就失链了。搬不动时返回原路径（文件还能用）。
 */
export async function metahumanAdopt(paths: string[]): Promise<string[]> {
  const list = (Array.isArray(paths) ? paths : []).filter((p): p is string => typeof p === 'string' && Boolean(p))
  const adopted = await adoptResultPaths({ ok: true, paths: list }, 'aiVideo')
  return adopted.paths ?? list
}

export async function metahumanCancel(jobId: string): Promise<boolean> {
  try {
    const r = await call<{ ok?: boolean }>('POST', `/talk/cancel?id=${encodeURIComponent(jobId)}`)
    return r.ok === true
  } catch {
    return false
  }
}
