import { createRequire } from 'node:module'
import { join } from 'node:path'
import assert from 'node:assert/strict'

export function checkBuild(folder, version) {
  const asar = createRequire(import.meta.url)('@electron/asar')
  const pack = join(folder, 'resources', 'app.asar')
  const info = JSON.parse(asar.extractFile(pack, join('out', 'main', 'build-info.json')).toString('utf8'))
  assert.equal(info.edition, 'open', 'Only official open edition builds are eligible')
  assert.equal(info.version, version, 'Application version mismatch')
}
