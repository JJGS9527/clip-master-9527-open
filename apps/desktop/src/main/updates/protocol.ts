import { createHash, createPublicKey, verify } from 'node:crypto'
import { createReadStream } from 'node:fs'
import { lstat, mkdir, open, readFile, rename, rm } from 'node:fs/promises'
import { join } from 'node:path'
import key from './trust.json'

export interface Patch {
  from: string
  to: string
  file: string
  size: number
  sha256: string
}
export interface Channel {
  schema: 1
  edition: string
  version: string
  notes: string
  patches: Patch[]
}
export type Request = (url: string, init: RequestInit) => Promise<Response>

const publicKey = createPublicKey({
  format: 'jwk',
  key: {
    kty: 'RSA',
    n: Buffer.from(key.modulus, 'base64').toString('base64url'),
    e: Buffer.from(key.exponent, 'base64').toString('base64url')
  }
})
const versionPattern = /^(?:0|[1-9]\d{0,5})\.(?:0|[1-9]\d{0,5})\.(?:0|[1-9]\d{0,5})$/
const hashPattern = /^[a-f0-9]{64}$/
const maxIndex = 256 * 1024
function ensure(condition: unknown, message = '更新清单无效，请稍后重试。'): asserts condition {
  if (!condition) throw new UpdateError(message)
}
export class UpdateError extends Error {}
export function compare(a: string, b: string): number {
  ensure(versionPattern.test(a) && versionPattern.test(b))
  const x = a.split('.').map(Number),
    y = b.split('.').map(Number)
  return x[0] - y[0] || x[1] - y[1] || x[2] - y[2]
}
export function decodeChannel(text: string): Channel {
  ensure(Buffer.byteLength(text) <= maxIndex)
  const envelope = JSON.parse(text)
  ensure(typeof envelope?.payload === 'string' && typeof envelope.signature === 'string')
  const payload = Buffer.from(envelope.payload, 'base64')
  ensure(
    verify('sha256', payload, publicKey, Buffer.from(envelope.signature, 'base64')),
    '更新清单未通过发布签名校验。'
  )
  return validateChannel(JSON.parse(payload.toString('utf8')))
}
export function validateChannel(channel: Channel): Channel {
  ensure(channel?.schema === 1 && channel.edition === key.edition && versionPattern.test(channel.version))
  ensure(
    typeof channel.notes === 'string' &&
      channel.notes.length <= 4000 &&
      Array.isArray(channel.patches) &&
      channel.patches.length <= 512
  )
  const seen = new Set<string>()
  for (const p of channel.patches) {
    ensure(p && compare(p.from, p.to) < 0 && compare(p.to, channel.version) <= 0)
    ensure(p.file === `${key.product}-${p.from}-to-${p.to}.kbu` && !seen.has(p.file))
    ensure(Number.isSafeInteger(p.size) && p.size > 396 && p.size <= 2 ** 31 && hashPattern.test(p.sha256))
    seen.add(p.file)
  }
  return channel
}
// Only offer a step that can reach the latest version. Prefer a direct patch if one exists.
export function choosePatch(channel: Channel, current: string): Patch | undefined {
  const reachable = new Set([channel.version])
  const paths = new Map<string, Patch>()
  for (const p of [...channel.patches].sort((a, b) => compare(b.to, a.to))) {
    if (reachable.has(p.to) && !paths.has(p.from)) {
      paths.set(p.from, p)
      reachable.add(p.from)
    }
  }
  return paths.get(current)
}
export async function fileSize(path: string): Promise<number> {
  try {
    const stat = await lstat(path)
    ensure(stat.isFile() && !stat.isSymbolicLink(), '更新缓存位置无效。')
    return stat.size
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'ENOENT') return 0
    throw e
  }
}
export async function sha256(path: string, start = 0): Promise<string> {
  const h = createHash('sha256')
  for await (const part of createReadStream(path, { start, highWaterMark: 1024 * 1024 })) h.update(part)
  return h.digest('hex')
}
export async function readPackage(file: string, current: string) {
  const size = await fileSize(file)
  ensure(size >= 396 && size <= 2 ** 31, '请选择有效的 .kbu 更新包。')
  const fd = await open(file, 'r')
  try {
    const prefix = Buffer.alloc(396)
    ensure(
      (await fd.read(prefix, 0, 396, 0)).bytesRead === 396 && prefix.toString('ascii', 0, 8) === 'CM9527D1',
      '无法识别增量包。'
    )
    const n = prefix.readUInt32LE(8)
    ensure(n > 0 && n <= 8 * 1024 * 1024 && n + 396 <= size)
    const data = Buffer.allocUnsafe(n)
    ensure((await fd.read(data, 0, n, 396)).bytesRead === n)
    ensure(verify('sha256', data, publicKey, prefix.subarray(12)), '增量包签名无效。请检查来源及版本类型。')
    const info = JSON.parse(data.toString('utf8'))
    ensure(
      info.schema === 1 &&
        info.edition === key.edition &&
        info.from === current &&
        compare(info.version, current) > 0,
      '这个增量包与当前版本不匹配。'
    )
    ensure(
      typeof info.notes === 'string' &&
        info.notes.length <= 4000 &&
        info.bytes === size - 396 - n &&
        hashPattern.test(info.body) &&
        (await sha256(file, 396 + n)) === info.body,
      '更新包不完整或已损坏。'
    )
    return { version: String(info.version), notes: String(info.notes), size }
  } finally {
    await fd.close()
  }
}

async function responseFor(
  request: Request,
  url: string,
  allowed: (host: string) => boolean,
  start: number,
  signal: AbortSignal
) {
  let next = new URL(url)
  for (let i = 0; i <= 5; i++) {
    ensure(
      next.protocol === 'https:' && !next.username && !next.password && !next.port && allowed(next.hostname),
      '更新下载地址不在可信范围。'
    )
    const response = await request(next.href, {
      method: 'GET',
      redirect: 'manual',
      signal,
      credentials: 'omit',
      headers: {
        'Cache-Control': 'no-cache',
        'Accept-Encoding': 'identity',
        ...(start ? { Range: `bytes=${start}-` } : {})
      }
    })
    if (![301, 302, 303, 307, 308].includes(response.status)) return response
    await response.body?.cancel()
    const location = response.headers.get('location')
    ensure(location, '下载地址已失效。')
    next = new URL(location, next)
  }
  throw new UpdateError('更新下载地址重定向次数过多。')
}
export async function fetchChannel(request: Request, url: string, allowed: (host: string) => boolean) {
  const response = await responseFor(request, url, allowed, 0, AbortSignal.timeout(25000))
  const bytes: Buffer[] = []
  let size = 0
  try {
    ensure(response.status === 200 && response.body, '暂时无法获取正式版清单，请稍后重试。')
    const reader = response.body.getReader()
    try {
      for (;;) {
        const { done, value } = await reader.read()
        if (done) break
        size += value.byteLength
        ensure(size <= maxIndex)
        bytes.push(Buffer.from(value))
      }
    } finally {
      reader.releaseLock()
    }
    const raw = Buffer.concat(bytes).toString('utf8')
    return { channel: decodeChannel(raw), raw }
  } finally {
    await response.body?.cancel().catch(() => {})
  }
}
export async function cachedChannel(path: string) {
  try {
    if ((await fileSize(path)) > maxIndex) return undefined
    return decodeChannel(await readFile(path, 'utf8'))
  } catch {
    return undefined
  }
}
export function cacheNames(folder: string, p: Patch) {
  return { partial: join(folder, p.sha256 + '.part'), complete: join(folder, p.sha256 + '.kbu') }
}
export async function download(
  request: Request,
  url: string,
  allowed: (host: string) => boolean,
  folder: string,
  p: Patch,
  signal: AbortSignal,
  progress: (bytes: number) => void
): Promise<string> {
  await mkdir(folder, { recursive: true })
  const { partial, complete } = cacheNames(folder, p)
  if ((await fileSize(complete)) === p.size && (await sha256(complete)) === p.sha256) return complete
  await rm(complete, { force: true })
  let start = await fileSize(partial)
  if (start > p.size) {
    await rm(partial)
    start = 0
  }
  if (start < p.size) {
    const stall = new AbortController()
    const combined = AbortSignal.any([signal, stall.signal])
    const timer = setTimeout(() => stall.abort(), 45000)
    try {
      const response = await responseFor(request, url, allowed, start, combined)
      try {
        ensure(response.body && (response.status === 200 || response.status === 206), '下载暂时不可用，稍后可继续。')
        if (response.status === 200) start = 0
        else
          ensure(
            response.headers.get('content-range') === `bytes ${start}-${p.size - 1}/${p.size}`,
            '续传位置不符，已停止下载。'
          )
        const length = response.headers.get('content-length')
        ensure(length === null || Number(length) === p.size - start, '更新包长度异常。')
        progress(start)
        const out = await open(partial, start ? 'a' : 'w')
        try {
          const reader = response.body.getReader()
          try {
            for (;;) {
              combined.throwIfAborted()
              const { done, value } = await reader.read()
              if (done) break
              timer.refresh()
              ensure(start + value.byteLength <= p.size, '更新包超过预期大小。')
              await out.writeFile(value)
              start += value.byteLength
              progress(start)
            }
          } finally {
            reader.releaseLock()
          }
          await out.sync()
        } finally {
          await out.close()
        }
      } finally {
        await response.body?.cancel().catch(() => {})
      }
    } finally {
      clearTimeout(timer)
    }
  }
  ensure(start === p.size, '下载中断，已保留进度。')
  signal.throwIfAborted()
  if ((await sha256(partial)) !== p.sha256) {
    await rm(partial, { force: true })
    throw new UpdateError('文件完整性校验失败，请重新下载。')
  }
  signal.throwIfAborted()
  await rename(partial, complete)
  return complete
}
