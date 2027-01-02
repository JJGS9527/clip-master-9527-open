// Build only from two clean, unpacked *release* directories. Never use a live installation.
import { checkBuild } from './edition.mjs'
import fs from 'node:fs'
import path from 'node:path'
import { createHash, createPublicKey, verify } from 'node:crypto'
import { deflateRawSync } from 'node:zlib'
import { spawnSync } from 'node:child_process'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { pipeline } from 'node:stream/promises'
import { tmpdir } from 'node:os'
import assert from 'node:assert/strict'

const here = path.dirname(fileURLToPath(import.meta.url))
const trustPath = path.resolve(here, '../../src/main/updates/trust.json')
const trust = JSON.parse(fs.readFileSync(trustPath, 'utf8'))
const toUrl = (s) => Buffer.from(s, 'base64').toString('base64url')
const publicKey = createPublicKey({
  format: 'jwk',
  key: { kty: 'RSA', n: toUrl(trust.modulus), e: toUrl(trust.exponent) }
})
const digest = (buf) => createHash('sha256').update(buf).digest('hex')
const MAX_LITERAL = 2 * 1024 * 1024
const MAX_FILE = 1024 * 1024 * 1024
const reserved = /^(?:con|prn|aux|nul|clock\$|conin\$|conout\$|com[0-9¹²³]|lpt[0-9¹²³])(?:\.|$)/i
const version = /^(?:0|[1-9]\d{0,5})\.(?:0|[1-9]\d{0,5})\.(?:0|[1-9]\d{0,5})$/
const order = (v) => v.split('.').reduce((n, i) => n * 1000000n + BigInt(i), 0n)
const sorted = (a, b) => (a < b ? -1 : a > b ? 1 : 0)
const safeTop = /^(?:resources|locales|Codex|说明|风格包)$/i
const rootFiles =
  /^(?:ClipMaster9527(?:Open)?(?:Updater)?\.exe|AGENTS\.md|kb-agent\.cmd|先读我\.txt|version|LICENSE\.electron\.txt|LICENSES\.chromium\.html|chrome_(?:100|200)_percent\.pak|resources\.pak|(?:d3dcompiler_47|dxcompiler|dxil|ffmpeg|libEGL|libGLESv2|vk_swiftshader|vulkan-1)\.dll|icudtl\.dat|(?:snapshot_blob|v8_context_snapshot)\.bin|vk_swiftshader_icd\.json)$/i
export function validPath(name) {
  const parts = name.split('/')
  return (
    (parts.length > 1 ? safeTop.test(parts[0]) : rootFiles.test(name)) &&
    parts.every(
      (part) =>
        part &&
        !/[\x00-\x1f\\:*?"<>|]|[. ]$|~\d/.test(part) &&
        !reserved.test(part) &&
        !/^(?:\.git|\.env(?:\..*)?|\.kb-resource-secret|用户数据|缓存|模型下载|userData)$/i.test(part)
    ) &&
    !/\.(?:dpapi|pfx|pem|key|jjgs9527)$/i.test(name)
  )
}
async function fileHash(file) {
  const hash = createHash('sha256')
  for await (const data of fs.createReadStream(file, { highWaterMark: 1024 * 1024 })) hash.update(data)
  return hash.digest('hex')
}
async function inventory(root) {
  const out = new Map(),
    names = new Set()
  async function scan(folder, prefix) {
    for (const item of fs.readdirSync(folder, { withFileTypes: true })) {
      const name = prefix + item.name
      const file = path.join(folder, item.name)
      assert(!item.isSymbolicLink(), 'Release contains a link: ' + name)
      if (item.isDirectory()) {
        await scan(file, name + '/')
        continue
      }
      assert(item.isFile() && validPath(name) && !names.has(name.toLowerCase()), 'Unexpected program file: ' + name)
      names.add(name.toLowerCase())
      out.set(name, { file, size: fs.statSync(file).size, hash: await fileHash(file) })
    }
  }
  await scan(root, '')
  for (const name of [trust.product + '.exe', 'resources/app.asar'])
    assert(out.has(name), 'Wrong program folder, missing ' + name)
  assert(!out.has((trust.edition === 'open' ? 'ClipMaster9527' : 'ClipMaster9527Open') + '.exe'))
  return out
}

// Content-defined boundaries let later ASAR entries match even after bytes were inserted near the front.
const gear = Uint32Array.from({ length: 256 }, (_, i) =>
  createHash('sha256').update(Buffer.of(i)).digest().readUInt32LE(0)
)
export function* chunks(buf) {
  let start = 0
  while (start < buf.length) {
    const max = Math.min(buf.length, start + 192 * 1024)
    let end = Math.min(start + 16 * 1024, max),
      h = 0
    while (end < max) {
      h = ((h << 1) + gear[buf[end++]]) >>> 0
      if ((h & 32767) === 0) break
    }
    yield { start, length: end - start, key: digest(buf.subarray(start, end)) }
    start = end
  }
}
// [0, length, oldOffset] copy, [1, length, compressedLength] inline deflate in file order.
export function plan(old, next, emit) {
  const index = new Map(),
    ops = []
  if (old && next.length >= 32768) for (const c of chunks(old)) index.set(c.key, c.start)
  let pending = 0
  function literals(to) {
    while (pending < to) {
      const end = Math.min(pending + MAX_LITERAL, to)
      const compressed = deflateRawSync(next.subarray(pending, end), { level: 8 })
      emit(compressed)
      ops.push([1, end - pending, compressed.length])
      pending = end
    }
  }
  if (index.size)
    for (const c of chunks(next)) {
      const offset = index.get(c.key)
      if (offset === undefined) continue
      literals(c.start)
      const last = ops.at(-1)
      if (last?.[0] === 0 && last[2] + last[1] === offset) last[1] += c.length
      else ops.push([0, c.length, offset])
      pending = c.start + c.length
    }
  literals(next.length)
  return ops
}
function signature(work, keyPath, input) {
  const src = path.join(work, 'input')
  fs.writeFileSync(src, input)
  const result = spawnSync(
    'pwsh',
    [
      '-NoProfile',
      '-NonInteractive',
      '-File',
      path.join(here, 'sign.ps1'),
      '-Mode',
      'sign',
      '-KeyFile',
      keyPath,
      '-Trust',
      trustPath,
      '-InputFile',
      src
    ],
    { encoding: 'utf8', windowsHide: true }
  )
  assert.equal(result.status, 0, result.stderr || 'PowerShell signing failed')
  const sig = Buffer.from(result.stdout, 'base64')
  assert.equal(sig.length, 384)
  assert(verify('sha256', input, publicKey, sig), 'Invalid signature')
  return sig
}
function previousChannel(file, from) {
  if (!file) return []
  const envelope = JSON.parse(fs.readFileSync(file, 'utf8'))
  const buf = Buffer.from(envelope.payload, 'base64')
  assert(verify('sha256', buf, publicKey, Buffer.from(envelope.signature, 'base64')))
  const previous = JSON.parse(buf)
  assert(previous.schema === 1 && previous.edition === trust.edition && previous.version === from)
  return previous.patches
}
function emitAll(fd, buf) {
  let done = 0
  while (done < buf.length) done += fs.writeSync(fd, buf, done, buf.length - done)
}
export async function makeDelta([oldDir, newDir, from, to, notesFile, output, previous]) {
  assert(
    oldDir && newDir && output && version.test(from) && version.test(to) && order(from) < order(to),
    'delta.mjs <clean-old> <clean-new> <from> <to> <plain-notes> <output> [previous signed index]'
  )
  const keyPath = process.env.CLIP_UPDATE_KEY
  assert(keyPath && path.isAbsolute(keyPath), 'CLIP_UPDATE_KEY is required')
  const notes = fs.readFileSync(notesFile, 'utf8').trim()
  assert(notes.length > 0 && notes.length <= 4000)
  const patches = previousChannel(previous, from)
  fs.mkdirSync(output, { recursive: true })
  const file = `${trust.product}-${from}-to-${to}.kbu`
  const target = path.join(output, file),
    channelPath = path.join(output, trust.product + '-update.json')
  assert(!fs.existsSync(target) && !fs.existsSync(channelPath), 'Use an empty output directory')
  const work = fs.mkdtempSync(path.join(tmpdir(), 'clip-delta-'))
  try {
    checkBuild(oldDir, from, false)
    checkBuild(newDir, to, true)
    const base = await inventory(oldDir)
    const dest = await inventory(newDir)
    const names = Array.from(new Set([...base.keys(), ...dest.keys()])).sort(sorted)
    assert.equal(new Set(names.map((n) => n.toLowerCase())).size, names.length, 'Case-only renames are not supported')
    assert(dest.has(trust.product + 'Updater.exe'))
    const body = path.join(work, 'body')
    const fd = fs.openSync(body, 'wx')
    const files = []
    let reused = 0
    try {
      for (const name of names) {
        const a = base.get(name),
          b = dest.get(name)
        if (a?.hash === b?.hash) continue
        assert((a?.size ?? 0) <= MAX_FILE && (b?.size ?? 0) <= MAX_FILE, 'Changed file exceeds 1 GiB')
        const ops = b ? plan(a ? fs.readFileSync(a.file) : null, fs.readFileSync(b.file), (z) => emitAll(fd, z)) : []
        reused += ops.reduce((n, op) => n + (op[0] === 0 ? op[1] : 0), 0)
        files.push({ path: name, before: a?.hash ?? null, after: b?.hash ?? null, size: b?.size ?? 0, ops })
      }
    } finally {
      fs.closeSync(fd)
    }
    const exe = trust.product + '.exe',
      asar = 'resources/app.asar'
    assert(
      files.some((f) => f.path === asar && f.after),
      'Application unchanged'
    )
    const manifest = {
      schema: 1,
      edition: trust.edition,
      from,
      version: to,
      notes,
      files,
      baseExe: base.get(exe).hash,
      baseAsar: base.get(asar).hash,
      nextExe: dest.get(exe).hash,
      nextAsar: dest.get(asar).hash,
      bytes: fs.statSync(body).size,
      body: await fileHash(body)
    }
    const payload = Buffer.from(JSON.stringify(manifest))
    assert(payload.length <= 8 * 1024 * 1024 && manifest.bytes <= 2 * 1024 * 1024 * 1024 - 10 * 1024 * 1024)
    const header = Buffer.alloc(12)
    header.write('CM9527D1')
    header.writeUInt32LE(payload.length, 8)
    const start = Buffer.concat([header, signature(work, keyPath, payload), payload])
    const packagePath = path.join(work, file)
    fs.writeFileSync(packagePath, start)
    await pipeline(fs.createReadStream(body), fs.createWriteStream(packagePath, { flags: 'a' }))
    const patch = { from, to, file, size: fs.statSync(packagePath).size, sha256: await fileHash(packagePath) }
    patches.push(patch)
    const index = Buffer.from(JSON.stringify({ schema: 1, edition: trust.edition, version: to, notes, patches }))
    assert(index.length < 180000)
    const signature64 = signature(work, keyPath, index).toString('base64')
    fs.copyFileSync(packagePath, target, fs.constants.COPYFILE_EXCL)
    fs.writeFileSync(
      channelPath,
      JSON.stringify({ payload: index.toString('base64'), signature: signature64 }) + '\n',
      { flag: 'wx' }
    )
    console.log(
      JSON.stringify(
        { patch, oldCount: base.size, newCount: dest.size, changed: files.length, reused, header: start.length },
        null,
        2
      )
    )
  } finally {
    fs.rmSync(work, { recursive: true, force: true })
  }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await makeDelta(process.argv.slice(2))
