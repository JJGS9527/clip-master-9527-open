// SPDX-License-Identifier: GPL-3.0-only
// Offline regression suite. All files belong to one new directory in the caller's temp folder.
import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../', import.meta.url))
const work = mkdtempSync(join(tmpdir(), 'clip-master-regression-'))
const run = (...args) => execFileSync(process.execPath, args, { cwd: root, windowsHide: true, stdio: 'inherit' })
try {
  run('scripts/clip-master-codex-tools.mjs', '--check')
  run('--test', 'scripts/clip-master-codex.test.mjs', 'scripts/test-whisper-progress.mjs')
  run('scripts/test-algorithm-matting.mjs')
  run('scripts/test-ai-matting-defaults.mjs')
  run('scripts/test-inference-queue.cjs')
  run('scripts/test-chat-gateways.cjs', join(work, 'chat'))
  run('scripts/test-speed-precision.mjs')
  run('scripts/test-project-media-roundtrip.mjs', work)
  run('scripts/test-scene-rotation.mjs', join(work, 'rotation'))
} finally {
  rmSync(work, { recursive: true, force: true, maxRetries: 3 })
}
