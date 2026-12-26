import { writeFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { z } from 'zod/v4'
import { gsManifest, gsTheme, gsScenes, gsRules, gsProgramFrame } from '../../packages/project-schema/src/gsMotion'
import { decodeGsArchive, readGsArchive } from '../../apps/desktop/src/main/gsArchive'

import { pack } from './pack'
export { pack }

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
