/** Build a matched pair of Windows x64 ZIPs. Keep prior, already delivered versions intact. */
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { createReadStream, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync, statSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { basename, join, resolve } from 'node:path'
import { appDir, packFreeLibrary } from './free-library.mjs'

const product = '剪辑高手9527开源版'
const { version } = JSON.parse(readFileSync(join(appDir, 'package.json'), 'utf8'))
const build = JSON.parse(readFileSync(join(appDir, 'out/main/build-info.json'), 'utf8'))
if (build.edition !== 'open' || build.version !== version || !/^\d+\.\d+\.\d+$/.test(version)) {
  throw new Error('需要与版本匹配的开源版构建，请运行 npm run dist')
}

const req = createRequire(import.meta.url)
const base = resolve(process.env.KB_OPEN_PORTABLE_WORK?.trim() || join(appDir, 'out/portable'))
const release = join(appDir, 'release')
mkdirSync(base, { recursive: true })
mkdirSync(release, { recursive: true })
const work = mkdtempSync(join(base, version + '-'))
const bundle = join(work, '交付')
const output = join(work, 'builder')
console.log('[portable] 本次构建目录 ' + work)

async function sha256(file) {
  const hash = createHash('sha256')
  for await (const bytes of createReadStream(file)) hash.update(bytes)
  return hash.digest('hex')
}

function writeLauncher(values) {
  const source = readFileSync(join(appDir, 'packaging/portable-unpack.ps1'), 'utf8')
  const script = source.split(/\r?\n/).map(line => line.trim())
    .filter(line => line && !line.startsWith('#')).join(' ')
    .replace(/\{\{([A-Z_]+)\}\}/g, (_, key) => {
      const value = String(values[key] ?? '')
      if (!value || /['"%\r\n]/.test(value)) throw new Error('解压参数无效：' + key)
      return value
    })
  if (script.length > 7000 || /["%\r\n]|\{\{/.test(script)) throw new Error('解压脚本不适合嵌入 CMD')
  const lines = [
    '@echo off',
    'setlocal EnableExtensions DisableDelayedExpansion',
    'for /f "tokens=2 delims=:" %%C in (\'chcp\') do set "KB_PAIR_CP=%%C"',
    'chcp 65001 >nul',
    'set "KB_PAIR_ROOT=%~dp0"',
    '"%SystemRoot%\\System32\\WindowsPowerShell\\v1.0\\powershell.exe" -NoLogo -NoProfile -NonInteractive -Command "' + script + '"',
    'set "KB_PAIR_CODE=%errorlevel%"',
    'if not defined KB_PAIR_NO_PAUSE pause',
    'if defined KB_PAIR_CP chcp %KB_PAIR_CP% >nul',
    'exit /b %KB_PAIR_CODE%', ''
  ]
  writeFileSync(join(bundle, '一键解压程序和音效.cmd'), lines.join('\r\n'), 'utf8')
}

const sfx = packFreeLibrary('sfx', {
  portableVersion: version, destination: bundle, staging: join(work, 'sfx-stage')
})
const pack = {
  fileName: basename(sfx.zip), bytes: statSync(sfx.zip).size,
  count: sfx.count, sha256: await sha256(sfx.zip)
}
// 主程序只解压与受保护 ASAR 中清单匹配的伴随包。
writeFileSync(join(appDir, 'out/main/portable-sfx.json'), JSON.stringify(pack, null, 2) + '\n')
const result = spawnSync(process.execPath, [
  req.resolve('electron-builder/cli.js'), '--win', 'zip', '--x64', '--publish', 'never',
  '--config.directories.output=' + output
], { cwd: appDir, stdio: 'inherit' })
if (result.status !== 0) throw result.error ?? new Error('便携版 ZIP 打包失败，退出码 ' + result.status)
if (readdirSync(output).some(name => /\.(exe|blockmap)$/i.test(name))) throw new Error('意外生成安装文件')
const program = product + '-便携版-' + version + '.zip'
const programZip = join(bundle, program)
renameSync(join(output, program), programZip)
const programSha = await sha256(programZip)
const folder = basename(program, '.zip')
writeLauncher({ PROGRAM: program, PROGRAM_SHA: programSha, SFX: pack.fileName, SFX_SHA: pack.sha256, COUNT: pack.count, FOLDER: folder })
const instructions = [
  product + '  ' + build.versionLabel + '  Windows x64 便携版', '',
  '1. 将以下三个文件放在同一文件夹，保持原文件名。',
  '   ' + program, '   ' + pack.fileName, '   一键解压程序和音效.cmd',
  '2. 双击“一键解压程序和音效.cmd”。脚本会校验两个 ZIP，并一起解压到新文件夹。',
  '3. 打开“' + folder + '”，双击 ClipMaster9527Open.exe。',
  '   打开“音效 → 无版权音效”，应有 ' + pack.count + ' 条音效，分为 ' + sfx.categories + ' 类。', '',
  '也可以用解压软件把两个 ZIP 解压到同一个空文件夹。“素材”文件夹与 ClipMaster9527Open.exe 并列即可。',
  '如果只解压了程序，请保留同版音效 ZIP 在主程序旁或其上一级文件夹。启动程序时会自动校验并解压音效。',
  '启动前请确认当前文件夹可写。没有单独指定音效位置时，程序会自动使用这份音效库。',
  '自定义过音效路径的用户若想切换到这份库，请在“完整音效库…”里选“改回默认位置”。',
  '如需移动，请保留整个解压目录。升级时请解压到新目录，避免覆盖自定义文件。',
  '音效明细及来源位于 素材\\无版权音效\\LICENSES.md。', ''
]
writeFileSync(join(bundle, '使用说明.txt'), '\uFEFF' + instructions.join('\r\n'))
const sums = [[program, programSha], [pack.fileName, pack.sha256]]
for (const name of ['一键解压程序和音效.cmd', '使用说明.txt']) sums.push([name, await sha256(join(bundle, name))])
writeFileSync(join(bundle, 'SHA256.txt'), sums.map(([name, hash]) => hash + '  ' + name + '\r\n').join(''))
let dest = join(release, version)
for (let i = 2; existsSync(dest); ++i) dest = join(release, version + '-' + i)
renameSync(bundle, dest)
console.log('[portable] ' + sfx.count + ' 个音效，' + sfx.categories + ' 个分类。交付目录 ' + dest)

