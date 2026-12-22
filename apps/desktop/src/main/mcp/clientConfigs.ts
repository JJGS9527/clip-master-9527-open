import { copyFileSync, existsSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { basename, join } from 'node:path'
import { MCP_SERVER_KEY, mcpClientConfigEntry, type McpConfigTarget, type McpStdioInfo, type McpWriteConfigResult } from '../../shared/mcp'

/**
 * 「一键写进配置」：只认配置文件、没有添加 MCP 界面的客户端，把 kb-clip-open 合并进它们的配置文件。
 *
 * - Kimi Code：命令行和桌面版共用 ~/.kimi-code/mcp.json（设了 KIMI_CODE_HOME 就是 $KIMI_CODE_HOME/mcp.json），mcpServers 里一项；
 * - MiMo Code / 小米 MiMo 电脑版：~/.config/mimocode/mimocode.json 或 .jsonc（设了 XDG_CONFIG_HOME 就在它下面），mcp 里一项。
 *
 * 写法见 shared/mcp.ts 的 mcpClientConfigEntry（命令行方式，不含令牌）。规矩：
 * - 只动 kb-clip-open 这一项，别的内容原样保留；改之前把原文件复制成 <文件名>.bak-<时间>；
 * - 文件里有注释、尾逗号（JSONC）就不改：为加一项把用户的注释弄丢不值得，请用户手动合并；
 * - 配置目录不存在（多半没装这个客户端）就不建，免得在用户目录里留一个空的配置。
 */

type TargetSpec = {
  label: string
  /** 配置目录：不存在 = 没装或者没打开过 */
  dir: (home: string, env: NodeJS.ProcessEnv) => string
  /** 配置文件名：已经有的优先，都没有就建第一个 */
  files: string[]
  /** 新建文件时放在最前面的字段 */
  header?: Record<string, unknown>
  after: string
}

/** Kimi Code 的数据根目录（命令行和桌面版共用）：KIMI_CODE_HOME，没设就是 ~/.kimi-code */
export function kimiCodeHome(home = homedir(), env: NodeJS.ProcessEnv = process.env): string {
  return env.KIMI_CODE_HOME?.trim() || join(home, '.kimi-code')
}

const TARGETS: Record<McpConfigTarget, TargetSpec> = {
  kimiCode: {
    label: 'Kimi Code',
    dir: kimiCodeHome,
    files: ['mcp.json'],
    after: '新开的会话就能用（已经开着的会话不变）；命令行里输入 /mcp 能看到连接状态。'
  },
  mimocode: {
    label: 'MiMo Code / 小米 MiMo 电脑版',
    dir: (home, env) => join(env.XDG_CONFIG_HOME?.trim() || join(home, '.config'), 'mimocode'),
    files: ['mimocode.json', 'mimocode.jsonc'],
    header: { $schema: 'https://mimo.xiaomi.com/mimocode/config.json' },
    after: '重开 MiMo Code / MiMo 电脑版后生效；命令行里 mimo mcp list 能看到连接状态。'
  }
}

export function isMcpConfigTarget(value: unknown): value is McpConfigTarget {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(TARGETS, value)
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

function errorText(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

const pad = (n: number): string => String(n).padStart(2, '0')
const stamp = (at: Date): string =>
  `${at.getFullYear()}${pad(at.getMonth() + 1)}${pad(at.getDate())}-${pad(at.getHours())}${pad(at.getMinutes())}${pad(at.getSeconds())}`

/** 这个客户端的配置文件在哪（目录不存在时 exists=false） */
export function clientConfigPath(target: McpConfigTarget, home = homedir(), env: NodeJS.ProcessEnv = process.env): { dir: string; file: string; exists: boolean } {
  const spec = TARGETS[target]
  const dir = spec.dir(home, env)
  const name = spec.files.find((file) => existsSync(join(dir, file))) ?? spec.files[0]
  return { dir, file: join(dir, name), exists: existsSync(dir) }
}

export function writeClientConfig(
  target: McpConfigTarget,
  stdio: McpStdioInfo,
  options: { home?: string; env?: NodeJS.ProcessEnv; now?: Date } = {}
): McpWriteConfigResult {
  const spec = TARGETS[target]
  const { dir, file, exists } = clientConfigPath(target, options.home ?? homedir(), options.env ?? process.env)
  if (!exists) {
    return { ok: false, message: `没找到 ${spec.label} 的配置目录（${dir}）：装好 ${spec.label}、打开一次后再点；也可以复制上面的配置自己写进去。` }
  }
  const { section, entry } = mcpClientConfigEntry(target, stdio)
  let data: Record<string, unknown> = { ...(spec.header ?? {}) }
  const existed = existsSync(file)
  if (existed) {
    let text: string
    try {
      text = readFileSync(file, 'utf8').replace(/^\uFEFF/, '')
    } catch (error) {
      return { ok: false, path: file, message: `读不了 ${file}：${errorText(error)}` }
    }
    if (text.trim()) {
      let parsed: unknown
      try {
        parsed = JSON.parse(text)
      } catch {
        return {
          ok: false,
          path: file,
          message: `${file} 里有注释或尾逗号（不是纯 JSON），没有自动改，免得弄丢你写的注释：复制上面的配置，把 ${section} 里的 ${MCP_SERVER_KEY} 那一项手动合并进去。`
        }
      }
      if (!isPlainObject(parsed)) return { ok: false, path: file, message: `${file} 的内容不是 JSON 对象，没有改` }
      data = parsed
    }
  }
  const current = data[section]
  if (current !== undefined && !isPlainObject(current)) return { ok: false, path: file, message: `${file} 里的 ${section} 不是对象，没有改` }
  const servers: Record<string, unknown> = { ...(current ?? {}) }
  if (JSON.stringify(servers[MCP_SERVER_KEY]) === JSON.stringify(entry)) {
    return { ok: true, path: file, message: `${spec.label} 的配置里已经有这一项（${file}），不用再写。${spec.after}` }
  }
  const replaced = servers[MCP_SERVER_KEY] !== undefined
  servers[MCP_SERVER_KEY] = entry
  // 已有的 section 留在原位置（对象展开时同名键保持第一次出现的顺序）
  const next = { ...data, [section]: servers }
  let backup: string | undefined
  const temp = `${file}.${MCP_SERVER_KEY}-${process.pid}.tmp`
  try {
    if (existed) {
      backup = `${file}.bak-${stamp(options.now ?? new Date())}`
      copyFileSync(file, backup)
    }
    writeFileSync(temp, `${JSON.stringify(next, null, 2)}\n`, 'utf8')
    renameSync(temp, file)
  } catch (error) {
    rmSync(temp, { force: true })
    return { ok: false, path: file, message: `写不进 ${file}：${errorText(error)}` }
  }
  return {
    ok: true,
    path: file,
    ...(backup ? { backup } : {}),
    message: `已${replaced ? '更新' : '写进'} ${file}${backup ? `（原文件备份成 ${basename(backup)}）` : ''}。${spec.after}`
  }
}
