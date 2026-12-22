/**
 * kb-plugin —— 插件开发者的命令行工具。
 *
 *   kb-plugin init <目录> [--id com.example.my-look] [--name 我的效果] [--script | --style]   新建插件骨架（着色器 / 脚本 / 剪辑风格）
 *   kb-plugin validate [目录]                                            校验 plugin.json 和它引用的文件
 *   kb-plugin pack [目录] [--out 文件.kbplugin]                          校验通过后打成 .kbplugin
 *
 * 校验规则和软件安装时完全一样（同一份 parsePluginManifest）。着色器只做静态检查，
 * 真正的编译要在软件的「开发者模式」里加载插件目录时才做（Node 里没有 WebGL）。
 *
 * 打包用系统自带的 bsdtar（Windows 10 1803 起自带 tar.exe；macOS 自带；Linux 装 libarchive-tools）。
 */

import { spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { mkdir, readFile, readdir, stat, writeFile } from 'node:fs/promises'
import { basename, dirname, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { pluginDocId, pluginToolDescription, pluginToolName } from './aiTools'
import { PLUGIN_FILE_EXT, PLUGIN_LIMITS, PLUGIN_MANIFEST_FILE } from './constants'
import { parseCubeLut } from './cube'
import { isSafeRelPath, lintPluginShader, parsePluginManifest, type PluginManifest } from './manifest'
import { parseTransitionShader } from './transition'

const IGNORED = new Set(['.git', 'node_modules', '.DS_Store', 'Thumbs.db', '.vscode', '.idea'])

type Report = {
  manifest?: PluginManifest
  errors: string[]
  warnings: string[]
  injectionHints: string[]
  /** 开放给 AI / MCP 的命令：模型最终看到的工具名和描述 */
  aiTools: Array<{ name: string; description: string; flagged: boolean }>
  /** 版式描述 / 文档：在软件里的 id（命令里用 kb.docs.id 拿到的就是它） */
  docs: Array<{ file: string; id: string; name: string }>
}

type LayoutChecker = (doc: Record<string, unknown>) => { category: string; errors: string[]; warnings: string[]; fixes: string[] }

/** 版式里能引用的插件图片（同软件 main/pluginFiles.ts 的 DOC_IMAGE_EXTS；不收 svg） */
const DOC_IMAGE_EXTS = ['.png', '.jpg', '.jpeg', '.webp', '.gif', '.bmp', '.avif']

/**
 * 版式引用的插件图片（图片图层的 props.src、type:"image" 参数的默认值）：
 * 要写插件目录里的相对路径（从插件根目录算），文件要在、要是图片、不能超过单文件上限。和软件装载时同一套规则。
 */
async function checkDocImages(root: string, doc: Record<string, unknown>): Promise<string[]> {
  const problems: string[] = []
  const refs: Array<{ value: string; where: string }> = []
  const walk = (layers: unknown, path: string): void => {
    if (!Array.isArray(layers)) return
    layers.forEach((layer, index) => {
      if (!layer || typeof layer !== 'object') return
      const record = layer as Record<string, unknown>
      const props = record.props && typeof record.props === 'object' ? (record.props as Record<string, unknown>) : {}
      if (record.type === 'image' && typeof props.src === 'string') refs.push({ value: props.src, where: `${path}[${index}].props.src` })
      walk(record.children, `${path}[${index}].children`)
    })
  }
  walk(doc.layers, 'layers')
  if (Array.isArray(doc.params)) {
    doc.params.forEach((param, index) => {
      const record = param && typeof param === 'object' ? (param as Record<string, unknown>) : {}
      if (record.type === 'image' && typeof record.default === 'string') refs.push({ value: record.default, where: `params[${index}].default` })
    })
  }
  for (const { value, where } of refs) {
    const raw = value.trim()
    if (!raw) continue
    if (/^[a-zA-Z]:[\\/]/.test(raw) || raw.startsWith('\\\\') || raw.startsWith('/')) {
      problems.push(`${where} 写了本机绝对路径「${raw.slice(0, 80)}」：别人电脑上没有这个文件。把图片放进插件目录，写相对路径（例如 docs/images/logo.png）`)
      continue
    }
    if (!/[\\/]/.test(raw) && !DOC_IMAGE_EXTS.some((ext) => raw.toLowerCase().endsWith(ext))) continue
    const rel = raw.replace(/\\/g, '/').replace(/^\.\//, '')
    if (!isSafeRelPath(rel)) {
      problems.push(`${where}：图片路径「${raw.slice(0, 80)}」要是插件目录里的相对路径（用 / 分隔，不能有 ..）`)
      continue
    }
    if (!DOC_IMAGE_EXTS.some((ext) => rel.toLowerCase().endsWith(ext))) {
      problems.push(`${where}：「${rel}」不是支持的图片（${DOC_IMAGE_EXTS.join(' / ')}）`)
      continue
    }
    const full = resolve(root, ...rel.split('/'))
    if (!inside(root, full) || !existsSync(full)) {
      problems.push(`${where}：找不到图片 ${rel}（路径从插件根目录算）`)
      continue
    }
    const info = await stat(full)
    if (!info.isFile()) problems.push(`${where}：${rel} 不是文件`)
    else if (info.size > PLUGIN_LIMITS.fileBytes) problems.push(`${where}：${rel} 太大（上限 ${PLUGIN_LIMITS.fileBytes / 1048576} MB）`)
  }
  return problems
}

/** 版式校验在单独的 dist/kb-plugin-layouts.mjs 里（连着软件的动效库，太大，不进主文件）；找不到就返回 null */
async function loadLayoutChecker(): Promise<LayoutChecker | null> {
  const url = new URL('./kb-plugin-layouts.mjs', import.meta.url)
  if (!existsSync(fileURLToPath(url))) return null
  // 动效库装载时会往控制台打几行自检日志，和开发者无关：装载期间先静音
  const { log, warn, info, debug } = console
  console.log = console.warn = console.info = console.debug = () => undefined
  try {
    const mod = (await import(url.href)) as { checkLayoutDoc?: LayoutChecker }
    return mod.checkLayoutDoc ?? null
  } catch {
    return null
  } finally {
    Object.assign(console, { log, warn, info, debug })
  }
}

/**
 * 插件技能的位置：<skills 目录>/<名字>.md 或 <skills 目录>/<名字>/SKILL.md。
 * 软件（main/pluginFiles.ts）按同样的规则找。
 */
export async function listSkillFiles(root: string, skillsDir: string): Promise<{ files: string[]; error?: string }> {
  const full = resolve(root, ...skillsDir.split('/'))
  if (!inside(root, full) || !existsSync(full)) return { files: [], error: `contributes.content.skills：找不到目录 ${skillsDir}` }
  const files: string[] = []
  for (const entry of await readdir(full, { withFileTypes: true })) {
    if (entry.isFile() && entry.name.toLowerCase().endsWith('.md')) files.push(`${skillsDir}/${entry.name}`)
    else if (entry.isDirectory() && existsSync(join(full, entry.name, 'SKILL.md'))) files.push(`${skillsDir}/${entry.name}/SKILL.md`)
  }
  if (files.length > 50) return { files: [], error: `contributes.content.skills：技能太多（${files.length} 个，上限 50）` }
  return { files: files.sort() }
}

function inside(root: string, target: string): boolean {
  const rel = relative(resolve(root), resolve(target))
  return Boolean(rel) && !rel.startsWith('..') && !rel.includes(':')
}

async function listFiles(root: string): Promise<Array<{ path: string; size: number }>> {
  const out: Array<{ path: string; size: number }> = []
  const stack = [root]
  while (stack.length) {
    const dir = stack.pop() as string
    for (const entry of await readdir(dir, { withFileTypes: true })) {
      if (IGNORED.has(entry.name) || entry.name.endsWith(`.${PLUGIN_FILE_EXT}`)) continue
      const full = join(dir, entry.name)
      if (entry.isSymbolicLink()) throw new Error(`插件目录里不能有符号链接：${relative(root, full)}`)
      if (entry.isDirectory()) stack.push(full)
      else if (entry.isFile()) out.push({ path: full, size: (await stat(full)).size })
      if (out.length > PLUGIN_LIMITS.files) throw new Error(`文件太多（超过 ${PLUGIN_LIMITS.files} 个）`)
    }
  }
  return out
}

async function readText(root: string, rel: string, report: Report, where: string): Promise<string | null> {
  const full = resolve(root, ...rel.split('/'))
  if (!inside(root, full)) {
    report.errors.push(`${where}：路径跑到了插件目录外面（${rel}）`)
    return null
  }
  if (!existsSync(full)) {
    report.errors.push(`${where}：找不到文件 ${rel}`)
    return null
  }
  const info = await stat(full)
  if (!info.isFile()) {
    report.errors.push(`${where}：${rel} 不是文件`)
    return null
  }
  if (info.size > PLUGIN_LIMITS.fileBytes) {
    report.errors.push(`${where}：${rel} 太大（${(info.size / 1048576).toFixed(1)} MB，上限 ${PLUGIN_LIMITS.fileBytes / 1048576} MB）`)
    return null
  }
  return readFile(full, 'utf8')
}

export async function validatePluginDir(dirArg: string): Promise<Report> {
  const root = resolve(dirArg)
  const report: Report = { errors: [], warnings: [], injectionHints: [], aiTools: [], docs: [] }
  const manifestPath = join(root, PLUGIN_MANIFEST_FILE)
  if (!existsSync(manifestPath)) {
    report.errors.push(`找不到 ${PLUGIN_MANIFEST_FILE}（要放在插件根目录）：${manifestPath}`)
    return report
  }
  let raw: unknown
  try {
    raw = JSON.parse((await readFile(manifestPath, 'utf8')).replace(/^\uFEFF/, ''))
  } catch (error) {
    report.errors.push(`${PLUGIN_MANIFEST_FILE} 不是合法 JSON：${error instanceof Error ? error.message : String(error)}`)
    return report
  }
  const parsed = parsePluginManifest(raw)
  report.errors.push(...parsed.errors)
  report.warnings.push(...parsed.warnings)
  report.injectionHints.push(...parsed.injectionHints)
  if (!parsed.manifest) return report
  const manifest = parsed.manifest
  report.manifest = manifest
  for (const command of manifest.contributes.commands) {
    if (!command.ai) continue
    report.aiTools.push({
      name: pluginToolName(manifest.id, command.id),
      description: pluginToolDescription(manifest, command),
      flagged: parsed.aiFlagged.includes(command.id)
    })
  }

  try {
    const files = await listFiles(root)
    const total = files.reduce((sum, item) => sum + item.size, 0)
    if (total > PLUGIN_LIMITS.packageBytes) report.errors.push(`插件目录总共 ${(total / 1048576).toFixed(1)} MB，超过 ${PLUGIN_LIMITS.packageBytes / 1048576} MB`)
  } catch (error) {
    report.errors.push(error instanceof Error ? error.message : String(error))
  }

  for (const [index, effect] of manifest.contributes.effects.entries()) {
    const where = `contributes.effects[${index}]（${effect.id}）`
    const source = await readText(root, effect.shader, report, where)
    if (source === null) continue
    const lint = lintPluginShader(source)
    report.errors.push(...lint.errors.map((item) => `${where} ${effect.shader}：${item}`))
    report.warnings.push(...lint.warnings.map((item) => `${where} ${effect.shader}：${item}`))
    for (const param of effect.params) {
      if (!new RegExp(`\\bu_${param.key}\\b`).test(source)) {
        report.warnings.push(`${where}：参数「${param.key}」在着色器里没有对应的 uniform u_${param.key}（调它不会有反应）`)
      }
    }
  }
  for (const [index, lut] of manifest.contributes.luts.entries()) {
    const where = `contributes.luts[${index}]（${lut.id}）`
    const text = await readText(root, lut.file, report, where)
    if (text === null) continue
    const result = parseCubeLut(text)
    if (!result.ok) report.errors.push(`${where} ${lut.file}：${result.error}`)
  }
  for (const [index, transition] of manifest.contributes.transitions.entries()) {
    const where = `contributes.transitions[${index}]（${transition.id}）`
    const source = await readText(root, transition.shader, report, where)
    if (source === null) continue
    const info = parseTransitionShader(source)
    report.errors.push(...info.errors.map((item) => `${where} ${transition.shader}：${item}`))
    report.warnings.push(...info.warnings.map((item) => `${where} ${transition.shader}：${item}`))
  }
  if (manifest.main) await readText(root, manifest.main, report, 'main')
  for (const [index, panel] of manifest.contributes.panels.entries()) {
    const html = await readText(root, panel.page, report, `contributes.panels[${index}]（${panel.id}）`)
    if (html !== null && /<script(?![^>]*\bsrc=)[^>]*>\s*\S/i.test(html)) {
      report.errors.push(`contributes.panels[${index}] ${panel.page}：页面里有内联脚本。沙箱禁止内联脚本，请把代码放进单独的 .js 文件用 <script src> 引用`)
    }
  }
  const skillsDir = manifest.contributes.content.skills
  const skillNames = new Set<string>()
  if (skillsDir) {
    const skills = await listSkillFiles(root, skillsDir)
    if (skills.error) report.errors.push(skills.error)
    for (const rel of skills.files) {
      const text = await readText(root, rel, report, 'contributes.content.skills')
      if (text === null) continue
      const front = /^\uFEFF?---\r?\n([\s\S]*?)\r?\n---/.exec(text)?.[1] ?? ''
      if (!/^name:\s*\S/m.test(front) || !/^description:\s*\S/m.test(front)) {
        report.errors.push(`${rel}：开头要有 --- 包起来的 name 和 description（同软件里自定义技能的 SKILL.md）`)
      }
      const name = /^name:\s*["']?([^"'\r\n]+?)["']?\s*$/m.exec(front)?.[1]
      if (name) skillNames.add(name.trim())
      // allowed-tools 里的 command:<命令 id> 软件会换成这个插件的工具名：命令要真的有
      const allowed = /^allowed-tools:\s*(.+)$/m.exec(front)?.[1] ?? ''
      for (const item of allowed.split(/[\s,，;；|]+/)) {
        if (!item.startsWith('command:')) continue
        const id = item.slice('command:'.length)
        if (!manifest.contributes.commands.some((command) => command.id === id)) report.errors.push(`${rel}：allowed-tools 里的 ${item} 不是 contributes.commands 里的命令`)
      }
      // 目录式技能的引用文档
      if (rel.endsWith('/SKILL.md')) {
        const refDir = resolve(root, ...rel.slice(0, -'SKILL.md'.length).split('/').filter(Boolean), 'references')
        if (existsSync(refDir)) {
          const refs = (await readdir(refDir)).filter((item) => item.toLowerCase().endsWith('.md'))
          if (refs.length > 30) report.errors.push(`${rel}：references 里引用太多（${refs.length} 份，上限 30）`)
          for (const ref of refs) {
            if (!/^[\p{L}\p{N}][\p{L}\p{N}_-]{0,63}\.md$/iu.test(ref) || ref.toLowerCase().startsWith('style-')) {
              report.warnings.push(`${rel} 的引用 ${ref}：文件名只能用字母、数字、- 和 _，也不能以 style- 开头（留给风格配方），软件会跳过它`)
            }
          }
        }
      }
    }
  }
  for (const [index, style] of manifest.contributes.styles.entries()) {
    const where = `contributes.styles[${index}]（${style.id}）`
    if (skillsDir && !skillNames.has(style.skill)) report.errors.push(`${where}：skill「${style.skill}」不是 skills 目录里任何一份技能的 name`)
    if (style.recipe) await readText(root, style.recipe, report, `${where}.recipe`)
    for (const [field, rel] of [
      ['preview', style.preview],
      ['poster', style.poster]
    ] as const) {
      if (!rel) continue
      const full = resolve(root, ...rel.split('/'))
      if (!inside(root, full) || !existsSync(full)) report.errors.push(`${where}.${field}：找不到文件 ${rel}`)
      else if ((await stat(full)).size > PLUGIN_LIMITS.fileBytes) report.errors.push(`${where}.${field}：${rel} 太大（上限 ${PLUGIN_LIMITS.fileBytes / 1048576} MB）`)
    }
  }
  const docsDir = manifest.contributes.content.docs
  if (docsDir) {
    const full = resolve(root, ...docsDir.split('/'))
    if (!inside(root, full) || !existsSync(full)) report.errors.push(`contributes.content.docs：找不到目录 ${docsDir}`)
    else {
      const names = (await readdir(full)).filter((name) => name.toLowerCase().endsWith('.json'))
      if (names.length > PLUGIN_LIMITS.docs) report.errors.push(`contributes.content.docs：文档太多（${names.length} 份，上限 ${PLUGIN_LIMITS.docs}）`)
      const checker = names.length ? await loadLayoutChecker() : null
      if (names.length && !checker) report.warnings.push('contributes.content.docs：没找到版式校验（dist/kb-plugin-layouts.mjs），只查了 JSON 和 id；装进软件后插件管理器里会再校验一遍')
      for (const name of names.slice(0, PLUGIN_LIMITS.docs)) {
        const where = `contributes.content.docs/${name}`
        const text = await readText(root, `${docsDir}/${name}`, report, 'contributes.content.docs')
        if (text === null) continue
        let doc: Record<string, unknown>
        try {
          doc = JSON.parse(text.replace(/^\uFEFF/, '')) as Record<string, unknown>
        } catch {
          report.errors.push(`${where}：不是合法 JSON`)
          continue
        }
        if (!doc || typeof doc !== 'object' || Array.isArray(doc) || typeof doc.id !== 'string') {
          report.errors.push(`${where}：缺少字符串 id`)
          continue
        }
        report.docs.push({ file: name, id: pluginDocId(manifest.id, doc.id), name: typeof doc.name === 'string' ? doc.name : doc.id })
        for (const problem of await checkDocImages(root, doc)) report.errors.push(`${where}：${problem}`)
        if (!checker) continue
        const check = checker(doc)
        report.errors.push(...check.errors.map((item) => `${where}：${item}`))
        report.warnings.push(...check.warnings.map((item) => `${where}：${item}`))
        report.warnings.push(...check.fixes.map((item) => `${where}：自动改了写法 ${item}（建议直接改成这样）`))
      }
    }
  }
  return report
}

function printReport(report: Report): void {
  for (const item of report.errors) console.log(`  ✗ ${item}`)
  for (const item of report.warnings) console.log(`  ! ${item}`)
  for (const item of report.injectionHints) console.log(`  ! 像是给 AI 下指令的文字（用户安装时会看到这条提醒）：${item}`)
  if (report.docs.length) {
    console.log('\n  版式描述 / 文档（命令里 kb.docs.id("文档 id") 拿到的就是右边这个 id）：')
    for (const doc of report.docs) console.log(`    ${doc.file}「${doc.name}」→ ${doc.id}`)
  }
  if (report.aiTools.length) {
    console.log('\n  开放给内置 AI / MCP 的命令（模型看到的就是下面这段文字）：')
    for (const tool of report.aiTools) {
      console.log(`    ${tool.name}${tool.flagged ? '（有注入特征：默认不开放，要用户手动打开）' : ''}`)
      console.log(`      ${tool.description}`)
    }
  }
}

function tarCommand(): string {
  if (process.platform === 'win32') {
    const sys = join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'tar.exe')
    if (existsSync(sys)) return sys
  }
  return 'tar'
}

async function pack(dirArg: string, outArg?: string): Promise<number> {
  const root = resolve(dirArg)
  const report = await validatePluginDir(root)
  printReport(report)
  if (report.errors.length || !report.manifest) {
    console.log('\n校验没通过，没有打包。')
    return 1
  }
  const manifest = report.manifest
  const out = resolve(outArg ?? join(dirname(root), `${manifest.id}-${manifest.version}.${PLUGIN_FILE_EXT}`))
  if (inside(root, out)) {
    console.log(`输出文件不能放在插件目录里面：${out}`)
    return 1
  }
  await mkdir(dirname(out), { recursive: true })
  const entries = (await readdir(root)).filter((name) => !IGNORED.has(name) && !name.endsWith(`.${PLUGIN_FILE_EXT}`))
  const args = ['--format', 'zip', '-c', '-f', out, ...[...IGNORED].map((name) => `--exclude=${name}`), `--exclude=*.${PLUGIN_FILE_EXT}`, '-C', root, ...entries]
  const run = spawnSync(tarCommand(), args, { encoding: 'utf8' })
  if (run.error || run.status !== 0) {
    console.log(`打包失败：${run.error?.message ?? run.stderr ?? `tar 退出码 ${run.status}`}`)
    console.log('需要系统自带的 bsdtar：Windows 10 1803 起自带；macOS 自带；Linux 请装 libarchive-tools。')
    return 1
  }
  const size = (await stat(out)).size
  if (size > PLUGIN_LIMITS.packageBytes) {
    console.log(`插件包 ${(size / 1048576).toFixed(1)} MB，超过上限 ${PLUGIN_LIMITS.packageBytes / 1048576} MB，软件会拒绝安装`)
    return 1
  }
  console.log(`\n已打包：${out}（${(size / 1024).toFixed(1)} KB）`)
  return 0
}

const SAMPLE_SHADER = `// 宿主已经在前面拼好了 #version 300 es、精度声明和公共头：
//   in vec2 vUv;  out vec4 fragColor;
//   uniform sampler2D uTex;  uniform vec2 uSize;  uniform float uProgress;
//   uniform float uTime, uDuration, uFrameSec;  uniform vec2 uCanvasSize, uBoxOrigin;
//   以及 luma()、toLinear()、toSrgb()、rgb2hsv()、hsv2rgb()、hash() 等函数。
// 参数 key 对应 uniform u_<key>，类型：range → float，toggle → bool，color → vec3，select → int（选项序号）。

uniform float u_amount;
uniform vec3 u_tint;

void main() {
  vec4 src = texture(uTex, vUv);
  vec3 c = mix(src.rgb, src.rgb * u_tint, u_amount);
  fragColor = vec4(clamp(c, 0.0, 1.0), src.a);
}
`

const SAMPLE_MAIN = `// 脚本插件的后台脚本：跑在软件的沙箱里（没有 Node、不能直接联网），能力都通过全局对象 kb 调。
// API 说明见 @kb/plugin-sdk 的 README.md（kb 的类型定义在 kb.d.ts）。

kb.commands.register('remove-short', async (args, ctx) => {
  const minSec = Number(args.minSec)
  const project = await kb.project.get()
  const timeline = project.timelines.find((item) => item.id === project.activeTimelineId)
  if (!timeline) return { ok: false, message: '没有当前时间线' }
  const minFrames = Math.round(project.fps * minSec)
  const victims = timeline.clips.filter((clip) => clip.outFrame - clip.inFrame < minFrames)
  if (!victims.length) return { ok: true, deleted: 0 }
  // 用户从菜单点的：自己问一句；AI / MCP 调的：宿主按规则决定要不要确认
  if (ctx.caller === 'user' && !(await kb.ui.confirm(\`删除 \${victims.length} 个短于 \${minSec} 秒的片段？\`))) return { ok: false, message: '用户取消' }
  await kb.edit('删除过短片段', async () => {
    for (const clip of victims) await kb.tools.call('delete_clip', { clipId: clip.id })
  })
  kb.ui.toast(\`删除了 \${victims.length} 个过短片段\`)
  return { ok: true, deleted: victims.length }
})
`

const SAMPLE_PANEL_HTML = `<!doctype html>
<html lang="zh-CN">
  <head>
    <meta charset="utf-8" />
    <link rel="stylesheet" href="panel.css" />
  </head>
  <body>
    <h3>片段统计</h3>
    <p id="summary">读取中…</p>
    <button id="run">删除过短片段（0.3 秒）</button>
    <!-- 沙箱不许内联脚本：代码放在单独的文件里 -->
    <script src="panel.js"></script>
  </body>
</html>
`

const SAMPLE_PANEL_JS = `async function refresh() {
  const project = await kb.project.get()
  const timeline = project.timelines.find((item) => item.id === project.activeTimelineId)
  document.getElementById('summary').textContent = timeline ? \`当前时间线「\${timeline.name}」有 \${timeline.clips.length} 个片段\` : '没有时间线'
}

document.getElementById('run').addEventListener('click', async () => {
  const result = await kb.commands.run('remove-short', { minSec: 0.3 })
  if (result) kb.ui.toast(\`删除了 \${result.deleted ?? 0} 个片段\`)
})

kb.project.onChange(refresh)
refresh()
`

const SAMPLE_PANEL_CSS = `body { font: 13px/1.5 system-ui, sans-serif; color: #ddd; background: transparent; margin: 12px; }
button { padding: 4px 10px; }
`

async function initScript(root: string, pluginId: string, name?: string): Promise<number> {
  const manifest = {
    id: pluginId,
    name: name ?? '我的工具',
    version: '0.1.0',
    apiVersion: 1,
    author: { name: '你的名字' },
    main: 'main.js',
    permissions: ['project.read', 'tools.edit', 'ui.panel'],
    contributes: {
      commands: [
        {
          id: 'remove-short',
          title: '删除过短片段',
          summary: '删除当前时间线上时长小于给定秒数的片段',
          params: {
            type: 'object',
            properties: { minSec: { type: 'number', description: '短于多少秒算过短', minimum: 0.05, maximum: 10, default: 0.3 } }
          }
        }
      ],
      panels: [{ id: 'stats', title: '片段统计', page: 'panel/index.html' }]
    }
  }
  await mkdir(join(root, 'panel'), { recursive: true })
  await writeFile(join(root, PLUGIN_MANIFEST_FILE), `${JSON.stringify(manifest, null, 2)}\n`, 'utf8')
  await writeFile(join(root, 'main.js'), SAMPLE_MAIN, 'utf8')
  await writeFile(join(root, 'panel', 'index.html'), SAMPLE_PANEL_HTML, 'utf8')
  await writeFile(join(root, 'panel', 'panel.js'), SAMPLE_PANEL_JS, 'utf8')
  await writeFile(join(root, 'panel', 'panel.css'), SAMPLE_PANEL_CSS, 'utf8')
  console.log(`已新建脚本插件骨架：${root}`)
  console.log('下一步：在软件「设置 → 插件」里点「添加开发目录」选这个文件夹；命令在顶部「插件」菜单里，面板也从那里打开。')
  return 0
}

const STYLE_MAIN = `// 剪辑风格的编排命令：一个命令做完这种风格的全部画面（字幕、强调、动效、效果），用 kb.edit 合成一步撤销。
// API 说明见 @kb/plugin-sdk 的 README.md「做一个剪辑风格」。

kb.commands.register('apply-look', async (args, ctx) => {
  const project = await kb.project.get()
  const timeline = project.timelines.find((item) => item.id === project.activeTimelineId)
  if (!timeline) return { ok: false, message: '没有当前时间线' }
  const kindOf = new Map(project.assets.map((asset) => [asset.id, asset.kind]))
  // 时间线上最长的有声片段：口播 / 配音一般就是它
  let clip = null
  for (const item of timeline.clips) {
    const kind = kindOf.get(item.assetId)
    if ((kind === 'video' || kind === 'audio') && (!clip || item.outFrame - item.inFrame > clip.outFrame - clip.inFrame)) clip = item
  }
  if (!clip) return { ok: false, message: '时间线上没有口播 / 配音片段' }
  const steps = ['按转写落字幕', '字幕样式：黄字黑边、弹出入场', '自动强调关键词']
  // AI 会先 dryRun 看一遍
  if (args.dryRun) return { ok: true, dryRun: true, clipId: clip.id, steps }
  if (ctx.caller === 'user' && !(await kb.ui.confirm('给当前时间线套用这个风格？', steps.join('\\n')))) return { ok: false, message: '用户取消' }
  return kb.edit('套用我的风格', async () => {
    const made = await kb.tools.call('add_subtitles_from_transcript', { clipId: clip.id })
    if (!made.ok) return { ok: false, message: \`落字幕没成功：\${made.message ?? '未知原因'}\` }
    await kb.tools.call('style_subtitles', { params: { style: 'outline', anim: 'pop', color: '#FFE600', strokeColor: '#000000', scale: 1.2 } })
    await kb.tools.call('emphasize_keywords', { auto: true, mode: 'scale', color: '#FF4D4F' })
    return { ok: true, clipId: clip.id, steps }
  })
})
`

function styleSkill(skillName: string, title: string): string {
  return `---
name: ${skillName}
description: 给口播视频套上「${title}」这种剪辑风格。用户说「用${title}」「套这个风格」时用。
allowed-tools: command:apply-look read_timeline capture_preview
metadata:
  title: ${title}
---
# ${title}

1. read_timeline 看当前时间线有没有口播 / 配音片段。
2. 用户在「效果预览」里点过「用这个风格」时，先 load_skill 读风格配方（ref 是 style-main），按配方做。
3. 风格本身交给编排命令：先 dryRun:true 看一遍，再真正跑。
4. capture_preview 核对画面。
`
}

const STYLE_RECIPE = `# 风格配方

写清楚这种风格长什么样、AI 该怎么做：

1. 调编排命令（先 dryRun:true 看一遍，再去掉 dryRun 落地）。
2. 返回 ok:false 时按 message 处理。
3. capture_preview 核对：字幕没挡脸、风格的样子出来了。

不要：用别的工具去仿这个风格。
`

async function initStyle(root: string, pluginId: string, name?: string): Promise<number> {
  const title = name ?? '我的风格'
  const skillName = 'my-style'
  const manifest = {
    id: pluginId,
    name: title,
    version: '0.1.0',
    apiVersion: 1,
    author: { name: '你的名字' },
    main: 'main.js',
    permissions: ['project.read', 'tools.edit'],
    contributes: {
      commands: [
        {
          id: 'apply-look',
          title: `套用${title}`,
          summary: `给当前时间线的口播落字幕并套上「${title}」`,
          params: { type: 'object', properties: { dryRun: { type: 'boolean', description: 'true = 只返回会做什么，不改工程', default: false } } }
        }
      ],
      content: { skills: 'skills' },
      styles: [
        {
          id: 'main',
          name: title,
          description: '一句话说明这种风格长什么样',
          skill: skillName,
          command: 'apply-look',
          recipe: 'styles/main.md'
        }
      ]
    }
  }
  await mkdir(join(root, 'skills', skillName, 'references'), { recursive: true })
  await mkdir(join(root, 'styles'), { recursive: true })
  await writeFile(join(root, PLUGIN_MANIFEST_FILE), `${JSON.stringify(manifest, null, 2)}\n`, 'utf8')
  await writeFile(join(root, 'main.js'), STYLE_MAIN, 'utf8')
  await writeFile(join(root, 'skills', skillName, 'SKILL.md'), styleSkill(skillName, title), 'utf8')
  await writeFile(join(root, 'styles', 'main.md'), STYLE_RECIPE, 'utf8')
  console.log(`已新建剪辑风格插件骨架：${root}`)
  console.log(`编排命令在 AI 那边叫 ${pluginToolName(pluginId, 'apply-look')}。`)
  console.log('下一步：')
  console.log('  1. 改 main.js 里的编排命令和 styles/main.md 配方；')
  console.log('  2. 录一段 5–9 秒的横屏样片放进 styles/（.webm / .mp4），在 plugin.json 的 styles 里写上 preview / poster；')
  console.log('  3. 软件「设置 → 插件」里点「添加开发目录」选这个文件夹，在插件详情里看过全文后启用技能；')
  console.log('  4. 对话窗口「技能 → 效果预览」里点开这个技能，点「用这个风格」试一次。')
  return 0
}

async function init(dirArg: string, id?: string, name?: string, kind: 'shader' | 'script' | 'style' = 'shader'): Promise<number> {
  const root = resolve(dirArg)
  if (existsSync(join(root, PLUGIN_MANIFEST_FILE))) {
    console.log(`这里已经有 ${PLUGIN_MANIFEST_FILE} 了：${root}`)
    return 1
  }
  const pluginId = id ?? `com.example.${basename(root).toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '') || 'my-plugin'}`
  if (kind === 'script') return initScript(root, pluginId, name)
  if (kind === 'style') return initStyle(root, pluginId, name)
  const manifest = {
    id: pluginId,
    name: name ?? '我的效果',
    version: '0.1.0',
    apiVersion: 1,
    author: { name: '你的名字' },
    contributes: {
      effects: [
        {
          id: 'tint',
          name: name ?? '我的效果',
          category: 'color',
          shader: 'shaders/tint.frag',
          params: [
            { key: 'amount', label: '强度', type: 'range', min: 0, max: 1, step: 0.01, default: 0.5 },
            { key: 'tint', label: '颜色', type: 'color', default: '#ffcc88' }
          ]
        }
      ]
    }
  }
  await mkdir(join(root, 'shaders'), { recursive: true })
  await writeFile(join(root, PLUGIN_MANIFEST_FILE), `${JSON.stringify(manifest, null, 2)}\n`, 'utf8')
  await writeFile(join(root, 'shaders', 'tint.frag'), SAMPLE_SHADER, 'utf8')
  console.log(`已新建插件骨架：${root}`)
  console.log('下一步：在软件「设置 → 插件」里点「添加开发目录」选这个文件夹，改着色器保存后会自动重新加载。')
  return 0
}

function usage(): void {
  console.log(`kb-plugin —— 剪辑高手9527 插件工具

  kb-plugin init <目录> [--id com.example.my-look] [--name 我的效果] [--script | --style]
      （--script：脚本插件骨架，带一个命令和一个面板；
        --style：剪辑风格插件骨架，带一份技能、一种风格、一个编排命令；不加是着色器效果插件）
  kb-plugin validate [目录]
  kb-plugin pack [目录] [--out 文件.${PLUGIN_FILE_EXT}]
`)
}

function option(args: string[], name: string): string | undefined {
  const index = args.indexOf(name)
  return index >= 0 ? args[index + 1] : undefined
}

async function main(argv: string[]): Promise<number> {
  const [command, ...rest] = argv
  // 带值的选项后面那一个不是位置参数（--script 不带值）
  const valued = new Set(['--id', '--name', '--out'])
  const positional = rest.filter((item, index) => !item.startsWith('--') && !valued.has(rest[index - 1] ?? ''))
  switch (command) {
    case 'init':
      if (!positional[0]) {
        usage()
        return 1
      }
      return init(positional[0], option(rest, '--id'), option(rest, '--name'), rest.includes('--style') ? 'style' : rest.includes('--script') ? 'script' : 'shader')
    case 'validate': {
      const dir = positional[0] ?? '.'
      const report = await validatePluginDir(dir)
      printReport(report)
      if (report.errors.length) {
        console.log(`\n校验没通过：${report.errors.length} 个错误`)
        return 1
      }
      console.log(`\n校验通过${report.manifest ? `：${report.manifest.name} ${report.manifest.version}（${report.manifest.id}）` : ''}`)
      return 0
    }
    case 'pack':
      return pack(positional[0] ?? '.', option(rest, '--out'))
    default:
      usage()
      return command && command !== 'help' && command !== '--help' ? 1 : 0
  }
}

// 只在直接运行时执行（被测试 import 时不跑）
const entry = process.argv[1] ? resolve(process.argv[1]) : ''
if (entry && (entry.endsWith(`${sep}kb-plugin.mjs`) || entry.endsWith(`${sep}cli.ts`))) {
  main(process.argv.slice(2)).then(
    (code) => process.exit(code),
    (error: unknown) => {
      console.error(error instanceof Error ? error.message : error)
      process.exit(1)
    }
  )
}
