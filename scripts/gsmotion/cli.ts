import { readFileSync, writeFileSync, readdirSync, mkdirSync, lstatSync } from 'node:fs'
import { join } from 'node:path'
import { zipSync } from 'fflate'
import { z } from 'zod/v4'
import { gsManifest, gsTheme, gsScenes, gsRules, gsProgramFrame } from '../../packages/project-schema/src/gsMotion'
import { decodeGsArchive, readGsArchive } from '../../apps/desktop/src/main/gsArchive'

export function pack(dir: string): Buffer {
  if (!lstatSync(dir).isDirectory()) throw Error('输入必须是普通目录')
  const files: Record<string,Uint8Array> = Object.create(null)
  function visit(prefix = '') {
    for (const entry of readdirSync(join(dir, prefix), { withFileTypes: true }).sort((a,b) => a.name < b.name ? -1 : 1)) {
      const name = prefix + entry.name
      if (entry.isDirectory() && !prefix) {
        if (!['AI','Design','Scenes','Preview','License','Drawing','Motion','Camera','Layout','Components','Shaders','3D','Assets','Typography','Audio'].includes(name)) throw Error('不支持的目录 ' + name)
        visit(name + '/')
      } else {
        if (!entry.isFile() || !/^[a-zA-Z0-9/._-]+$/.test(name)) throw Error('不支持的文件 ' + name)
        const file = join(dir, name)
        if (lstatSync(file).size > 12 * 1024 * 1024) throw Error('文件过大 ' + name)
        files[name] = readFileSync(file)
      }
    }
  }
  visit()
  const bytes = Buffer.from(zipSync(files, { level: 6, mtime: new Date(2025, 0, 1) }))
  decodeGsArchive(bytes)
  return bytes
}
async function main() {
  const [cmd, path, out] = process.argv.slice(2)
  if (cmd === 'schema' && path) {
    mkdirSync(path, { recursive: true })
    for (const [name, schema] of Object.entries({ manifest: gsManifest, rules: gsRules, theme: gsTheme, scenes: gsScenes, frame:gsProgramFrame })) {
      writeFileSync(join(path, name + '.schema.json'), JSON.stringify(z.toJSONSchema(schema, { target: 'draft-2020-12', reused: 'ref' }), null, 2) + '\n')
    }
    return
  }
  if (!path || (cmd !== 'check' && cmd !== 'pack') || (cmd === 'pack' && !/\.gsmotion$/i.test(out ?? ''))) {
    throw Error('node gsmotion.cjs pack 源目录 新文件.GSmotion | check 文件.GSmotion | schema 输出目录')
  }
  const { bytes, loaded } = cmd === 'pack' ? (() => {
    const bytes = pack(path)
    writeFileSync(out, bytes, { flag: 'wx' })
    return { bytes, loaded: decodeGsArchive(bytes) }
  })() : await readGsArchive(path)
  console.log(JSON.stringify({ ok: true, key: loaded.key, bytes: bytes.length, sha256: loaded.digest,
    scenes: loaded.data.scenes.length, rules: loaded.data.rules.rules.length, preview: !!loaded.manifest.preview }, null, 2))
}
main().catch(e => { console.error(String(e)); process.exitCode = 1 })
