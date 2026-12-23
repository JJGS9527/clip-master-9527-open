import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, extname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const app = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const repo = resolve(app, '../..')

const textExtensions = new Set(['.cjs', '.mjs', '.ts', '.tsx', '.jsx', '.js', '.json', '.map', '.html', '.css', '.py', '.ps1'])
const skipDirs = new Set(['node_modules', '.git', 'dist', 'release', 'tmp-audit', '.cache', 'coverage'])
const known = [
  { path: /^c:\/(?:windows|program files(?: \(x86\))?|programdata)$/i, reason: 'Windows 标准系统目录，优先读取系统环境变量' },
  { path: /^c:\/program files\/nvidia corporation\/nvsmi\/nvidia-smi\.exe$/i, reason: 'NVIDIA 驱动的标准可选探测位置' },
  { path: /^c:\/program files\/ffmpeg\/bin\//i, reason: 'FFmpeg 常见可选安装位置' },
  { file: /(?:metahumanInstall\.ts|out\/main\/)/, path: /^c:\/program files\/epic games\/ue_5\.8(?:[）)]|$)/i, reason: '虚幻引擎目录选择提示' },
  { path: /^c:\/ffmpeg\/bin\//i, reason: 'FFmpeg 常见可选安装位置，另有随包和 PATH 查找' },
  { file: /(?:mcpBridge\.ts|shared\/mcp\.ts|out\/(?:main|preload|renderer)\/)/, path: /^d:\/视频\/第12期\.jjgs9527/i, reason: 'MCP 工程路径示例' },
  { file: /(?:McpSection\.tsx|out\/renderer\/)/, path: /^d:\/素材\/第12期\.mp4/i, reason: 'MCP 素材路径示例' },
  { file: /(?:WebMediaSection\.tsx|out\/renderer\/)/, path: /^c:\/tools\/yt-dlp\.exe/i, reason: '可选填写的路径示例' },
  { file: /(?:ingestMedia|relinkMedia)\.ts$/, path: /^d:\/素材\//i, reason: '素材路径注释示例' },
  { file: /blenderService\.ts$/, path: /^d:\/(?:\.\.\.|blender\/blender-)/i, reason: 'Blender 注册表和便携版路径注释示例' },
  { file: /paths\.ts$/, path: /^c:\/users\/x\//i, reason: '媒体访问文档中的虚构账号' },
  // pluginFiles.ts 的注释列举「插件版式里不允许写的本机绝对路径」长什么样（C:\…、\\server\…、/…），是省略号示例，不是路径
  { file: /pluginFiles\.ts$/, path: /^c:\/…/i, reason: '插件版式拒绝绝对路径的注释示例' }
]

const absolute = /(?:file:\/{3}|(?<![\w:/\\-]))[a-z]:(?:\\{1,4}(?![nrt]\s)|\/(?!\/))(?=[^"'<>|\\/\r\n])[^"'\x60+<>|\r\n,;}]{0,210}|(?<![\w:/\\])\/(?:home|Users)\/[\w.-]+\/[^"'\x60<>\s]{1,170}/gi
// 账号名单字母 x 是文档里的虚构账号（见 known 里 paths.ts 那条），不当作开发机账号；它仍要命中 known 才放行
const workstation = /(?:[a-z]:(?:\\{1,4}|\/)Users(?:\\{1,4}|\/)(?!Public\b|Default\b|x(?:\\{1,4}|\/))[^\\/"\x27\x60$<>]{1,32}(?:\\{1,4}|\/)|DHS_Build|[a-z]:(?:\\{1,4}|\/)kb-lipsync)/gi
// Emscripten 把 Wasm 二进制放进无插值的 JS 模板字符串。指令字节 r: 后的 \0 是 NUL。
// 仅排除已验证模块内的这个转义，模块之外、普通路径和开发机标记仍照常检查。
function embeddedWasm(source, label) {
  if (!/^out\/renderer\/assets\/emscripten-module\.browser-[\w-]+\.js$/.test(label)) return []
  const ts = createRequire(import.meta.url)('typescript')
  const file = ts.createSourceFile(label, source, ts.ScriptTarget.ESNext, false, ts.ScriptKind.JS)
  const ranges = []
  function visit(node) {
    if (ts.isNoSubstitutionTemplateLiteral(node) && node.text.startsWith('\0asm') &&
      WebAssembly.validate(Buffer.from(node.text, 'latin1'))) ranges.push([node.getStart(file), node.end])
    ts.forEachChild(node, visit)
  }
  visit(file)
  return ranges
}

export function scanHardcodedPaths(source, label, allowed = new Map()) {
  const problems = []
  const wasm = embeddedWasm(source, label)
  const matches = [...source.matchAll(absolute)]
  function report(hit, value) {
    const line = source.slice(0, hit.index).split('\n').length
    problems.push(label + ':' + line + ' ' + value.slice(0, 140))
  }
  for (const hit of matches) {
    if (/^[a-z]:\\0(?!\d)/i.test(hit[0]) && wasm.some(([lo, hi]) => hit.index > lo && hit.index + 4 < hi)) {
      const reason = '已验证的 WebAssembly 数据中的空字节转义'
      allowed.set(reason, (allowed.get(reason) ?? 0) + 1)
      continue
    }
    const value = hit[0].replace(/^file:\/\/\//i, '').replace(/\\+/g, '/').trim()
    const rule = !value.match(workstation) && known.find((entry) => entry.path.test(value) && (!entry.file || entry.file.test(label)))
    if (rule) allowed.set(rule.reason, (allowed.get(rule.reason) ?? 0) + 1)
    else report(hit, value)
  }
  for (const hit of source.matchAll(workstation)) {
    if (!matches.some((match) => match.index <= hit.index && hit.index < match.index + match[0].length)) report(hit, hit[0])
  }
  return problems
}

function main() {
  const args = process.argv.slice(2)
  const outAt = args.indexOf('--out')
  if (outAt >= 0 && (!args[outAt + 1] || args[outAt + 1].startsWith('--'))) {
    console.error('--out 需要构建目录参数')
    process.exitCode = 1
    return
  }
  const out = outAt < 0 ? join(app, 'out') : resolve(args[outAt + 1])
  const problems = []
  const allowed = new Map()
  let scanned = 0
  function walk(dir, labelFor) {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const file = join(dir, entry.name)
      if (entry.isDirectory() && !skipDirs.has(entry.name)) walk(file, labelFor)
      else if (entry.isFile() && textExtensions.has(extname(entry.name))) {
        scanned += 1
        problems.push(...scanHardcodedPaths(readFileSync(file, 'utf8'), labelFor(file), allowed))
      }
    }
  }

  const label = (file) => relative(repo, file).replaceAll('\\', '/')
  walk(join(app, 'src'), label)
  walk(join(repo, 'packages'), label)
  // 随软件自带的插件（packaging/stage-plugins.mjs 带进安装包的那些：有 plugin.json 的子目录；score-writer-dev 这类开发自检脚本不带，不查）
  const pluginsDir = join(repo, 'plugins')
  if (existsSync(pluginsDir)) {
    for (const entry of readdirSync(pluginsDir, { withFileTypes: true })) {
      const dir = join(pluginsDir, entry.name)
      if (entry.isDirectory() && existsSync(join(dir, 'plugin.json'))) walk(dir, label)
    }
  }
  if (!args.includes('--source')) {
    for (const target of ['main', 'preload', 'renderer']) {
      const folder = join(out, target)
      if (existsSync(folder)) walk(folder, (file) => 'out/' + relative(out, file).replaceAll('\\', '/'))
      else problems.push(folder + ' 未找到构建产物，请先构建')
    }
  }
  for (const [reason, count] of allowed) console.log('[允许] ' + reason + ' × ' + count)
  for (const problem of problems) console.error(problem)
  console.log('[路径检查] 扫描 ' + scanned + ' 个文本文件，' + problems.length + ' 个待处理路径')
  if (problems.length) process.exitCode = 1
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main()
