/**
 * 打包前把 VC++ 运行库（msvcp140 / vcruntime140 / vcomp140…）放进 out/vcrt，
 * electron-builder 再把它们复制到每个原生引擎旁边（app-local 部署，见 electron-builder.yml）。
 *
 * 为什么：whisper-cli / sd-cli / audiocpp_cli 都是 MSVC 编出来的，启动时就要这几个 DLL。
 * 开发机装过 VC++ 运行库所以一直没事；没装的机器上引擎一启动就是 0xC0000135（找不到 DLL），
 * 字幕识别、出图、配音全部不可用。这几个文件属于 Visual C++ 可再发行组件，允许随程序一起分发。
 *
 * 来源：优先 Visual Studio 自带的 Redist 目录（版本号最大的一份），没有再退回 System32。
 * 找不全就让打包失败 —— 少了它们的安装包在别的机器上是坏的。
 */
import { copyFileSync, existsSync, mkdirSync, readdirSync, rmSync, statSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

// ONNX Runtime's Windows wheel also imports msvcp140_1.dll.
const DLLS = ['msvcp140.dll', 'msvcp140_1.dll', 'msvcp140_codecvt_ids.dll', 'vcruntime140.dll', 'vcruntime140_1.dll', 'vcomp140.dll']
const out = join(dirname(fileURLToPath(import.meta.url)), '..', 'out', 'vcrt')

const subdirs = (dir) => {
  try {
    return readdirSync(dir, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name)
  } catch {
    return []
  }
}

const compareVersion = (a, b) => {
  const x = a.split('.').map(Number)
  const y = b.split('.').map(Number)
  for (let i = 0; i < Math.max(x.length, y.length); i += 1) {
    const d = (x[i] ?? 0) - (y[i] ?? 0)
    if (d) return d
  }
  return 0
}

/** Visual Studio 各版本里的 VC\Redist\MSVC\<版本>\x64\Microsoft.VC*.CRT + OpenMP，版本大的在前 */
function redistSources() {
  const found = []
  const roots = [process.env.ProgramFiles, process.env['ProgramFiles(x86)']]
    .filter(Boolean)
    .map((dir) => join(dir, 'Microsoft Visual Studio'))
  for (const root of roots) {
    for (const release of subdirs(root)) {
      for (const edition of subdirs(join(root, release))) {
        const msvc = join(root, release, edition, 'VC', 'Redist', 'MSVC')
        for (const version of subdirs(msvc).filter((name) => /^\d+(\.\d+)+$/.test(name))) {
          const x64 = join(msvc, version, 'x64')
          const names = subdirs(x64)
          const crt = names.find((name) => /^Microsoft\.VC\d+\.CRT$/i.test(name))
          const omp = names.find((name) => /^Microsoft\.VC\d+\.OpenMP$/i.test(name))
          if (crt && omp) found.push({ label: `Visual Studio Redist ${version}`, version, dirs: [join(x64, crt), join(x64, omp)] })
        }
      }
    }
  }
  return found.sort((a, b) => compareVersion(b.version, a.version))
}

const system32 = { label: 'System32', dirs: [join(process.env.SystemRoot || 'C:\\Windows', 'System32')] }
const locate = (source) => DLLS.map((name) => source.dirs.map((dir) => join(dir, name)).find((path) => existsSync(path)))

let picked = null
for (const source of [...redistSources(), system32]) {
  const paths = locate(source)
  if (paths.every(Boolean)) {
    picked = { source, paths }
    break
  }
}
if (!picked) {
  console.error(`[stage-vcrt] 找不全 VC++ 运行库（${DLLS.join(', ')}）。装 Visual Studio 的 C++ 工作负载或 VC++ 可再发行组件后再打包。`)
  process.exit(1)
}

rmSync(out, { recursive: true, force: true })
mkdirSync(out, { recursive: true })
for (const path of picked.paths) copyFileSync(path, join(out, path.split(/[\\/]/).pop()))
const total = picked.paths.reduce((sum, path) => sum + statSync(path).size, 0)
console.log(`[stage-vcrt] ${DLLS.length} 个 DLL（${(total / 1024).toFixed(0)} KB）来自 ${picked.source.label} → ${out}`)
