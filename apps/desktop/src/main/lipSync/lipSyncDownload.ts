/**
 * AI 对口型模型下载：MuseTalk 模型包是一个 1 GB 的 tar，按清单（shared/lipSync.ts）里每个文件的字节位置
 * 用 HTTP Range 只取要的那几段，不用下整个包、也不用解压。
 *
 * 为什么不直接用 localModelDownload 的 downloadToFile：它只会「从头 / 从断点下整个地址」，取不了 tar 里的一段，也只开一条连接。
 * 实测 hf-mirror：长连接几分钟就会被掐断；按单条连接限速（单条 290 KB/s 时，4 条一起 650 KB/s）。所以：
 * - 文件切成 8 MB 一块，同时开 4 条连接各取一块，取到的块按位置写进 .part（先按文件大小建好），
 *   哪几块做完了记在旁边的 .part.json 里 —— 中途断了、关了软件，下次只补没做完的块；
 * - 边收边报进度（网慢时一块要好一会儿，整块收完才报的话进度条一直不动，像卡死了）；
 * - 一条连接 30 秒平均不到 16 KB/s 就断开换一条；核对服务器回的 Content-Range 起点；
 * - 一个文件下齐后整体核对 sha256，对不上就删掉（错误页、被劫持都挡在这里）。
 */
import { createHash } from 'node:crypto'
import { closeSync, createReadStream, existsSync, ftruncateSync, mkdirSync, openSync, readFileSync, renameSync, statSync, unlinkSync, writeFileSync, writeSync } from 'node:fs'
import { request } from 'node:https'
import { setTimeout as wait } from 'node:timers/promises'
import { join } from 'node:path'
import type { IncomingMessage } from 'node:http'
import type { LipSyncModelFile } from '../../shared/lipSync'

const CHUNK = 8 * 1024 * 1024
const PARALLEL = 4
const SLOW_BPS = 16 * 1024
const SLOW_AFTER_MS = 30_000

function get(url: string, range: string, hops = 0, signal?: AbortSignal): Promise<IncomingMessage> {
  return new Promise((resolve, reject) => {
    const target = new URL(url)
    const req = request(
      { signal, hostname: target.hostname, port: target.port || 443, path: `${target.pathname}${target.search}`, method: 'GET', headers: { 'User-Agent': 'kb-editor/lipsync-downloader', Accept: '*/*', Range: range } },
      (res) => {
        const code = res.statusCode ?? 0
        if (code >= 300 && code < 400 && res.headers.location && hops < 6) {
          res.resume()
          resolve(get(new URL(res.headers.location, target).toString(), range, hops + 1, signal))
          return
        }
        resolve(res)
      }
    )
    req.setTimeout(60_000, () => req.destroy(new Error('连接超时')))
    req.on('error', reject)
    req.end()
  })
}

/** 取 [from, to] 这一段，正好这么长才算数；onData 边收边报这一段收到了多少 */
async function fetchRange(url: string, from: number, to: number, signal: { cancelled: boolean; abort?: AbortSignal }, onData: (got: number) => void): Promise<Buffer> {
  const res = await get(url, `bytes=${from}-${to}`, 0, signal.abort)
  const code = res.statusCode ?? 0
  const full = code === 200 && from === 0 && Number(res.headers['content-length']) === to + 1
  if (!full && code !== 206) {
    res.resume()
    throw new Error(code === 200 ? '服务器不支持按字节取（返回了整个文件）' : `HTTP ${code}`)
  }
  const start = Number(/bytes\s+(\d+)-/.exec(String(res.headers['content-range'] ?? ''))?.[1] ?? NaN)
  if (!full && start !== from) {
    res.resume()
    throw new Error(`服务器回的字节位置不对（要 ${from}，回了 ${String(res.headers['content-range'] ?? '无')}）`)
  }
  const want = to - from + 1
  return new Promise<Buffer>((resolve, reject) => {
    const parts: Buffer[] = []
    let got = 0
    let lastReport = 0
    const began = Date.now()
    const timer = setInterval(() => {
      if (signal.cancelled) res.destroy(new Error('已取消'))
      const el = Date.now() - began
      if (el > SLOW_AFTER_MS && (got / el) * 1000 < SLOW_BPS) res.destroy(new Error('这条连接太慢，换一条'))
    }, 500)
    res.setTimeout(90_000, () => res.destroy(new Error('读取超时')))
    res.on('data', (d: Buffer) => {
      if (got + d.length > want) {
        res.destroy(new Error('服务器返回的分块超出要求长度'))
        return
      }
      parts.push(d)
      got += d.length
      const now = Date.now()
      if (now - lastReport > 300) {
        lastReport = now
        onData(Math.min(got, want))
      }
    })
    res.on('error', (e) => {
      clearInterval(timer)
      reject(e)
    })
    res.on('close', () => {
      clearInterval(timer)
      if (got >= want) resolve(Buffer.concat(parts).subarray(0, want))
      else reject(new Error(signal.cancelled ? '已取消' : `这一块没收完（${got}/${want} 字节）`))
    })
  })
}

export function sha256File(path: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const hash = createHash('sha256')
    const s = createReadStream(path)
    s.on('data', (c) => hash.update(c))
    s.on('error', reject)
    s.on('end', () => resolve(hash.digest('hex')))
  })
}

export function fileComplete(dir: string, f: LipSyncModelFile): boolean {
  try {
    return statSync(join(dir, f.name)).size === f.bytes
  } catch {
    return false
  }
}

/** .part.json：哪几块已经写好（和这个文件的 sha256 绑在一起，清单换了就作废） */
type ChunkState = { sha256: string; bytes: number; chunk: number; done: number[] }

function loadState(statePath: string, part: string, f: LipSyncModelFile, count: number, chunk: number): Set<number> {
  const done = new Set<number>()
  try {
    const s = JSON.parse(readFileSync(statePath, 'utf8')) as ChunkState
    if (s.sha256 === f.sha256 && s.bytes === f.bytes && s.chunk === chunk && existsSync(part) && statSync(part).size === f.bytes) {
      for (const i of s.done) if (Number.isInteger(i) && i >= 0 && i < count) done.add(i)
      return done
    }
  } catch {
    // 没有记录：看下面
  }
  // 没有记录但有 .part：老版本按顺序写的，开头这么长是连续写好的
  if (existsSync(part)) {
    const have = Math.min(statSync(part).size, f.bytes)
    for (let i = 0; i < count && (i + 1) * chunk <= have; i += 1) done.add(i)
    if (have === f.bytes) for (let i = 0; i < count; i += 1) done.add(i)
  }
  return done
}

/**
 * 下一个文件：从 tar 的 [offset, offset + bytes) 取，写到 dir/name。
 * onBytes 报这个文件已经有多少字节；一块连续失败 12 次（中间没有收到任何东西）才放弃整个下载。
 */
export async function downloadPackFile(
  urls: string[],
  dir: string,
  f: LipSyncModelFile,
  onBytes: (have: number) => void,
  signal: { cancelled: boolean; abort?: AbortSignal },
  log: (message: string, data?: Record<string, unknown>) => void,
  /** 同时开几条连接（GitHub / 加速站按单条连接限速，国内实测单条 100–200 KB/s：一键配置外部备用开 8 条） */
  parallel = PARALLEL,
  options: { chunk?: number; maxAttempts?: number } = {}
): Promise<void> {
  mkdirSync(dir, { recursive: true })
  const dest = join(dir, f.name)
  const part = `${dest}.part`
  const statePath = `${part}.json`
  const chunk = options.chunk ?? CHUNK
  const count = Math.max(1, Math.ceil(f.bytes / chunk))
  const done = loadState(statePath, part, f, count, chunk)
  // .part 按文件大小建好，各块按位置写
  const fd = openSync(part, existsSync(part) ? 'r+' : 'w+')
  try {
    if (statSync(part).size !== f.bytes) ftruncateSync(fd, f.bytes)
    const saveState = (): void => {
      const s: ChunkState = { sha256: f.sha256, bytes: f.bytes, chunk, done: [...done].sort((a, b) => a - b) }
      writeFileSync(statePath, JSON.stringify(s))
    }
    saveState()
    const len = (i: number): number => Math.min(chunk, f.bytes - i * chunk)
    const inflight = new Map<number, number>()
    let doneBytes = [...done].reduce((s, i) => s + len(i), 0)
    let lastEmit = 0
    const report = (force = false): void => {
      const now = Date.now()
      if (!force && now - lastEmit < 300) return
      lastEmit = now
      let flying = 0
      for (const v of inflight.values()) flying += v
      onBytes(Math.min(f.bytes, doneBytes + flying))
    }
    report(true)
    const queue: number[] = []
    for (let i = 0; i < count; i += 1) if (!done.has(i)) queue.push(i)
    let fatal: Error | null = null
    let rr = 0
    // 刚失败过的地址（加速站断连 / 502）先避开一分钟，别的地址都在冷却时才再试它
    const coolUntil = new Map<string, number>()
    const pickUrl = (): string => {
      const now = Date.now()
      for (let k = 0; k < urls.length; k += 1) {
        const u = urls[rr++ % urls.length]
        if ((coolUntil.get(u) ?? 0) <= now) return u
      }
      return urls[rr++ % urls.length]
    }
    const worker = async (): Promise<void> => {
      for (; ;) {
        if (fatal || signal.cancelled) return
        const i = queue.shift()
        if (i === undefined) return
        let fails = 0
        for (; ;) {
          if (fatal || signal.cancelled) return
          const from = f.offset + i * chunk
          const to = from + len(i) - 1
          inflight.set(i, 0)
          let gotAny = false
          const url = pickUrl()
          try {
            const buf = await fetchRange(url, from, to, signal, (got) => {
              if (got > 0) gotAny = true
              inflight.set(i, got)
              report()
            })
            writeSync(fd, buf, 0, buf.length, i * chunk)
            inflight.delete(i)
            done.add(i)
            doneBytes += buf.length
            saveState()
            report(true)
            break
          } catch (error) {
            inflight.delete(i)
            report(true)
            if (signal.cancelled) return
            const message = error instanceof Error ? error.message : String(error)
            fails = gotAny && !options.maxAttempts ? 0 : fails + 1
            if (!gotAny) coolUntil.set(url, Date.now() + 60_000)
            log('这一块没取完，重试', { file: f.name, 块: i, 连续失败: fails, 地址: new URL(url).hostname, detail: message })
            if (fails >= (options.maxAttempts ?? 13)) {
              fatal = new Error(`${f.name} 下载失败：${message}`)
              return
            }
            if (fails) await wait(Math.min(10_000, 1000 * fails), undefined, {signal: signal.abort}).catch(() => {})
          }
        }
      }
    }
    await Promise.all(Array.from({ length: Math.min(Math.max(1, parallel), Math.max(1, queue.length)) }, () => worker()))
    if (signal.cancelled) throw new Error('已取消')
    if (fatal) throw fatal
  } finally {
    closeSync(fd)
  }
  const sha = await sha256File(part)
  if (sha !== f.sha256) {
    unlinkSync(part)
    try {
      unlinkSync(statePath)
    } catch {
      // 没有就算了
    }
    throw new Error(`${f.name} 下载到的文件和清单对不上（可能是镜像站返回了错误内容），已丢弃，请重试`)
  }
  renameSync(part, dest)
  try {
    unlinkSync(statePath)
  } catch {
    // 没有就算了
  }
}
