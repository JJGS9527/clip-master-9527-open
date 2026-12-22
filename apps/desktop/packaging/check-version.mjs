/**
 * 打安装包前核对版本号（npm run dist 在 electron-vite build 之后跑；2026-12-13 用户要求写进打包流程）：
 * - package.json 的 version 必须是完整的三段版本号（如 0.1.1）；
 * - 界面上显示的版本号（out/main/build-info.json 的 versionLabel，由 src/shared/versionLabel.ts 生成，主进程用的是同一个函数）
 *   必须带着完整的版本号（「构建日期-0.1.1」），不能只显示到 0.1；
 * - out/ 必须是用当前 package.json 版本构建的（改了版本号没重新 electron-vite build 会被拦下）。
 * 可选：设 KB_EXPECT_VERSION=0.1.2，核对这次打的就是这个版本（防止忘改 package.json）。
 * 不通过就让 dist 失败。
 */
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
const app = join(dirname(fileURLToPath(import.meta.url)), '..')
const problems = []
const version = String(JSON.parse(readFileSync(join(app, 'package.json'), 'utf8')).version ?? '')
if (!/^\d+\.\d+\.\d+$/.test(version)) problems.push(`package.json 的 version 不是三段版本号：「${version}」（要写成 0.1.1 这样）`)
const expect = process.env.KB_EXPECT_VERSION?.trim()
if (expect && expect !== version) problems.push(`这次要打 ${expect}，但 package.json 的 version 是 ${version}：先改 apps/desktop/package.json`)
let info = null
try {
  info = JSON.parse(readFileSync(join(app, 'out', 'main', 'build-info.json'), 'utf8'))
} catch {
  problems.push('找不到 out/main/build-info.json：先运行 electron-vite build')
}
if (info) {
  if (info.version !== version) problems.push(`out/ 是用 ${info.version ?? '（旧格式，没有版本号）'} 构建的，package.json 现在是 ${version}：重新运行 npm run dist`)
  const label = String(info.versionLabel ?? '')
  if (!label || !(label === version || label.endsWith(`-${version}`))) problems.push(`界面显示的版本号是「${label || '（空）'}」，没有带完整版本号 ${version}（看 src/shared/versionLabel.ts）`)
  else console.log(`[check-version] 版本 ${version}，软件界面显示「${label}」`)
}
if (problems.length) {
  console.error('[check-version] 不能打包：\n' + problems.map((p) => '  - ' + p).join('\n'))
  process.exit(1)
}