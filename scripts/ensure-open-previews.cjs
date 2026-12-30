// SPDX-License-Identifier: GPL-3.0-only
// Optional previews must not stop the editor in a partial or read-only checkout.
const { spawnSync } = require('node:child_process')
const { join } = require('node:path')

module.exports = function ensureOpenPreviews(env = process.env) {
  if (env.KB_OPEN_SKILL_PREVIEW_DIR?.trim()) return
  const result = spawnSync(process.execPath, [join(__dirname, 'stage-open-previews.mjs'), '--if-needed'], {
    env, windowsHide:true, stdio:['ignore', 'ignore', 'pipe'], encoding:'utf8'
  })
  // Keep the panel's JSON response on stdout clean.
  if (result.status !== 0) {
    const reason = result.error?.message || result.stderr?.match(/^(?:Error|AssertionError).*$/m)?.[0]
    console.warn('[样片] 自动准备未完成，可继续剪辑。请检查仓库媒体并运行 npm run stage:previews。', reason || '')
  } else if (result.stderr) process.stderr.write(result.stderr)
}
