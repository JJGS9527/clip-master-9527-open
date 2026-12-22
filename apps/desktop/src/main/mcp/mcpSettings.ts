import { randomBytes } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { app, safeStorage } from 'electron'
import { mainCount, mainError, mainLog } from '../fileLog'
import { DEFAULT_MCP_SETTINGS, normalizeMcpSettings, type McpSettings } from '../../shared/mcp'

/**
 * MCP 接口的设置：开关、端口、工具清单模式 + 访问令牌，存在 `userData\mcp-settings.json`。
 *
 * 放主进程而不是渲染进程的 localStorage：服务要在**界面加载之前**就按设置起来，
 * 而且令牌不该让渲染进程以外的地方（例如联网素材那些加载外部网页的隐藏窗口）摸到。
 * 令牌照 apiSettingsStore 的做法用系统密钥链（safeStorage）加密落盘。
 */

type EncodedField = string | { enc: string }

type DiskMcpSettings = Partial<McpSettings> & { token?: EncodedField }

function settingsFile(): string {
  return join(app.getPath('userData'), 'mcp-settings.json')
}

let cache: { settings: McpSettings; token: string } | null = null
let encryptionWarned = false

function encodeToken(value: string): EncodedField {
  if (!value) return ''
  if (!safeStorage.isEncryptionAvailable()) {
    if (!encryptionWarned) {
      encryptionWarned = true
      mainLog('mcp', 'warn', '系统加密不可用，MCP 访问令牌以明文保存在 mcp-settings.json')
      mainCount('mcp.encryptionUnavailable')
    }
    return value
  }
  try {
    return { enc: safeStorage.encryptString(value).toString('base64') }
  } catch (error) {
    mainError('mcp', '访问令牌加密失败，退回明文保存', error)
    return value
  }
}

function decodeToken(value: EncodedField | undefined): string {
  if (!value) return ''
  if (typeof value === 'string') return value
  if (!value.enc) return ''
  try {
    return safeStorage.decryptString(Buffer.from(value.enc, 'base64'))
  } catch (error) {
    // 换机器 / 换系统账户后解不开：当成没有令牌，下面会重新生成一个（IDE 里的配置要跟着更新）
    mainError('mcp', '访问令牌解密失败，将重新生成（外部 IDE 里的 MCP 配置需要更新令牌）', error)
    return ''
  }
}

/** 32 个字符的随机令牌（base64url，不含会被 shell / JSON 误解的字符） */
export function newMcpToken(): string {
  return randomBytes(24).toString('base64url')
}

function persist(settings: McpSettings, token: string): boolean {
  const disk: DiskMcpSettings = { ...settings, token: encodeToken(token) }
  try {
    writeFileSync(settingsFile(), JSON.stringify(disk, null, 2), 'utf8')
    return true
  } catch (error) {
    mainError('mcp', 'MCP 设置写盘失败（本次会话生效，重启后回到上一次保存的值）', error)
    return false
  }
}

export function readMcpConfig(): { settings: McpSettings; token: string } {
  if (cache) return cache
  let raw: DiskMcpSettings = {}
  try {
    raw = JSON.parse(readFileSync(settingsFile(), 'utf8')) as DiskMcpSettings
  } catch {
    // 没有设置文件 = 全部默认（默认关着），正常
    raw = {}
  }
  const settings = raw && typeof raw === 'object' ? normalizeMcpSettings(raw) : { ...DEFAULT_MCP_SETTINGS }
  let token = decodeToken(raw?.token)
  if (!token) {
    token = newMcpToken()
    // 只有用户开过服务才值得落盘：从来没开过的用户不该多出一个设置文件
    if (settings.enabled) persist(settings, token)
  }
  cache = { settings, token }
  return cache
}

/** 改设置。返回 false = 没写进盘（本次会话照样生效） */
export function writeMcpConfig(next: { settings: McpSettings; token: string }): boolean {
  cache = { settings: normalizeMcpSettings(next.settings), token: next.token || newMcpToken() }
  return persist(cache.settings, cache.token)
}
