// SPDX-License-Identifier: GPL-3.0-only
// Optional dependencies go next to the checkout. Never install system-wide.
import { createHash } from 'node:crypto'
import { spawnSync } from 'node:child_process'
import { createReadStream, existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { basename, dirname, join, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createRequire } from 'node:module'

const repo = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const root = dirname(repo)
const lib = resolve(process.env.KB_OPEN_LIB_ROOT || join(root, '库'))
const temp = join(root, '临时文件', '依赖下载')
const ffName = 'ffmpeg-n8.1.3-1018-g945159fc5b-win64-lgpl-shared-8.1'
const ffURL = 'https://github.com/FFmpeg-Builds/FFmpeg-Builds/releases/download/autobuild-2026-11-30-12-45/' + ffName + '.zip'
const ffHash = 'ee25bbe9f737686b2184ff119cada3f3db3371e73d9a5839c63feaee84537d4e'
const clipRev = '6b7c523703ae26e39be4b03774966f8571c7f523'
const clipURL = 'https://huggingface.co/Xenova/clip-vit-base-patch32/resolve/' + clipRev + '/'
const clipFiles = {
  'onnx/text_model_quantized.onnx': '73baab855d406190da9faa498cfedf65f15cf309f4cc7385b7b032e6d08e5c3a',
  'onnx/vision_model_quantized.onnx': '583fd1110a514667812fee7d684952aaf82a99b959760c8d7dca7e0ab9839299',
  'tokenizer.json': 'f7f3b7af117d467b58374797691a6438d3e6b9e9cef800dfd5dced7f697a90cd'
}

async function check(file, expected) {
  const hash = createHash('sha256')
  for await (const data of createReadStream(file)) hash.update(data)
  if (hash.digest('hex') !== expected) throw Error('SHA-256 校验未通过，已停止安装。' + basename(file))
}
async function get(url, expected, file) {
  console.log('下载', url)
  const result = spawnSync(process.platform === 'win32' ? 'curl.exe' : 'curl', [
    '-q', '--fail', '--location', '--proto', '=https', '--proto-redir', '=https',
    '--connect-timeout', '35', '--max-time', '1200', '--retry', '2',
    '--silent', '--show-error', '--output', file, url
  ], { stdio: 'inherit', windowsHide: true })
  if (result.error) throw result.error
  if (result.status !== 0) throw Error('下载失败，请检查网络或按 docs/setup.md 中的链接手动安装。')
  await check(file, expected)
  console.log('SHA-256 通过', basename(file))
}
function checkFF(dir) {
  for (const name of ['ffmpeg.exe', 'ffprobe.exe']) {
    if (!existsSync(join(dir, 'bin', name))) throw Error('目录不完整，保留现有目录。缺少 ' + name)
  }
}
async function installFF(scratch, stage) {
  if (process.platform !== 'win32' || process.arch !== 'x64') throw Error('本命令提供 Windows x64 版 FFmpeg。')
  const archive = join(scratch, ffName + '.zip')
  await get(ffURL, ffHash, archive)
  const require = createRequire(join(repo, 'apps/desktop/package.json'))
  const { unzipSync } = require('fflate')
  const members = unzipSync(readFileSync(archive), {
    filter: e => !e.name.endsWith('/') && /^(?:[^/]+\/)?(?:bin\/[^/]+|(?:LICENSE|README)[^/]*)$/i.test(e.name)
  })
  for (const [name, bytes] of Object.entries(members)) {
    const parts = name.split('/')
    if (parts[0] === ffName) parts.shift()
    if (parts.some(part => !/^[A-Za-z0-9_.+-]+$/.test(part) || part === '.' || part === '..')) throw Error('压缩包成员路径异常')
    const dest = resolve(stage, ...parts)
    if (!dest.startsWith(stage + sep)) throw Error('路径超出目标目录')
    mkdirSync(dirname(dest), { recursive: true })
    writeFileSync(dest, bytes, { flag: 'wx' })
  }
  checkFF(stage)
}
async function main() {
  const mode = process.argv[2]
  if (!['ffmpeg', 'clip'].includes(mode)) throw Error('请选择 npm run setup:ffmpeg 或 npm run models:clip')
  const isFF = mode === 'ffmpeg'
  const dest = join(lib, isFF ? ffName : 'visual-clip')
  if (existsSync(dest)) {
    if (isFF) checkFF(dest)
    else for (const [name, hash] of Object.entries(clipFiles)) await check(join(dest, basename(name)), hash)
    console.log('已有此目录，不覆盖', dest)
    return
  }
  mkdirSync(lib, { recursive: true })
  mkdirSync(temp, { recursive: true })
  const scratch = mkdtempSync(join(temp, 'fetch-'))
  const stage = mkdtempSync(join(lib, '.fetch-'))
  let moved = false
  try {
    if (isFF) await installFF(scratch, stage)
    else for (const [name, hash] of Object.entries(clipFiles)) await get(clipURL + name, hash, join(stage, basename(name)))
    if (existsSync(dest)) throw Error('已有同名目录，保留现有目录。')
    renameSync(stage, dest)
    moved = true
    console.log('安装完成', dest)
  } finally {
    if (!moved && dirname(stage) === lib && basename(stage).startsWith('.fetch-')) rmSync(stage, { recursive: true, force: true })
    if (dirname(scratch) === temp && basename(scratch).startsWith('fetch-')) rmSync(scratch, { recursive: true, force: true })
  }
}
main().catch(e => { console.error(e.message); process.exitCode = 1 })

