import { randomUUID } from 'node:crypto'
import { readFile, readdir, rename, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'

const sessions = () => join(process.env.LOCALAPPDATA || tmpdir(), 'AirSuitMV', 'sessions')
const sessionId = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/
type Request = { operation?: unknown; session?: unknown; scene?: unknown; plan?: unknown }

async function discover() {
  const ids = await readdir(sessions()).catch(() => [] as string[])
  const peers = await Promise.all(ids.filter((id) => sessionId.test(id)).map(async (id) => {
    try {
      const live = JSON.parse(await readFile(join(sessions(), id, 'live.json'), 'utf8'))
      if (Math.abs(Date.now() / 1000 - live.time) < 15) return { id, scene: live.scene, file: live.file }
    } catch { /* Session closed between enumeration and read. */ }
    return null
  }))
  return peers.filter((peer) => peer !== null)
}

/** Only a fixed set of MV operations crosses into the selected Blender session. */
export async function airSuitMv(request: Request) {
  const peers = await discover()
  const peer = request.session ? peers.find((p) => p.id === request.session) : peers.length === 1 ? peers[0] : undefined
  if (!peer) return { ok: false, sessions: peers, message: peers.length
    ? '请选择要控制的 Blender 会话，然后传入完整 session。'
    : '请在 Blender 打开 AIR SUIT.blend，启用「AIR SUIT · 动捕歌舞 MV」，在侧栏「歌舞 MV」点「连接 9527 对话控制」。' }
  const op = request.operation ?? 'status'
  if (op !== 'build' && op !== 'edit' && op !== 'status') throw new Error('未知的 MV 操作')
  const base = join(sessions(), peer.id, randomUUID())
  const text = JSON.stringify({ operation: op, scene: request.scene || (op === 'status' ? undefined : peer.scene), plan: request.plan ?? {}, expires: Date.now()/1000 + 25 })
  if (Buffer.byteLength(text) > 1024*1024) throw new Error('导演方案超过 1 MB')
  const pending = base + '.req'
  const result = base + '.res'
  try {
    await writeFile(base + '.tmp', text, { flag: 'wx' })
    await rename(base + '.tmp', pending)
    const deadline = Date.now() + 300_000
    while (Date.now() < deadline) {
      let reply
      try {
        reply = await readFile(result, 'utf8')
      } catch (e) {
        if ((e as NodeJS.ErrnoException).code !== 'ENOENT') throw e
      }
      if (reply) return { ...JSON.parse(reply), session: peer.id }
      await delay(200)
    }
    return { ok: false, message: 'Blender 尚未返回结果。请先查询会话状态再决定是否重试。' }
  } finally {
    await Promise.all([pending, result, base+'.tmp'].map((path) => rm(path,{force:true}).catch(() => {})))
  }
}

