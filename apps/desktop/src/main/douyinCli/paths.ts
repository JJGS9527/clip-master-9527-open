/**
 * 抖音官方组件（douyin-open-cli）放在哪、用哪一份。
 *
 * 找可执行文件的顺序（工作区规则 packaging-paths）：
 * 1. 设置里填的路径（custom）；
 * 2. 本软件从官方 CDN 下载的那份：userData\douyin-cli\versions\<版本>\douyin-open-cli.exe（managed）；
 * 3. 官方安装脚本的默认位置：%LOCALAPPDATA%\douyin-open-cli\bin\douyin-open-cli.exe（official）。
 * 开发版自测可以用环境变量 KB_DOUYIN_CLI_FAKE 指一个假 CLI 脚本（node 跑），正式版不认。
 */
import { app } from 'electron'
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { isAbsolute, join } from 'node:path'
import type { DouyinCliSource } from '../../shared/douyinCli'
import type { CliExe } from './core/runner'

export const EXE_NAME = 'douyin-open-cli.exe'

export function douyinCliDir(): string {
  const dir = join(app.getPath('userData'), 'douyin-cli')
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true })
  return dir
}

export const versionsDir = (): string => join(douyinCliDir(), 'versions')
export const downloadDir = (): string => join(douyinCliDir(), 'download')
export const cliTmpDir = (): string => join(douyinCliDir(), 'tmp')
const installFile = (): string => join(douyinCliDir(), 'install.json')
const settingsFile = (): string => join(douyinCliDir(), 'settings.json')

export type InstallRecord = { version: string; exe: string; sha256: string; zip: string; installedAt: number; previous?: string }

export function readInstallRecord(): InstallRecord | null {
  try {
    if (!existsSync(installFile())) return null
    const raw = JSON.parse(readFileSync(installFile(), 'utf8')) as Partial<InstallRecord>
    if (typeof raw.version !== 'string' || typeof raw.exe !== 'string') return null
    return raw as InstallRecord
  } catch {
    return null
  }
}

export function writeInstallRecord(record: InstallRecord): void {
  writeFileSync(installFile(), JSON.stringify(record, null, 2), 'utf8')
}

export type DouyinCliSettings = { customExe?: string }

export function readCliSettings(): DouyinCliSettings {
  try {
    if (!existsSync(settingsFile())) return {}
    const raw = JSON.parse(readFileSync(settingsFile(), 'utf8')) as DouyinCliSettings
    return typeof raw.customExe === 'string' && raw.customExe.trim() ? { customExe: raw.customExe.trim() } : {}
  } catch {
    return {}
  }
}

export function writeCliSettings(next: DouyinCliSettings): void {
  writeFileSync(settingsFile(), JSON.stringify(next, null, 2), 'utf8')
}

const isFile = (p: string): boolean => {
  try {
    return existsSync(p) && statSync(p).isFile()
  } catch {
    return false
  }
}

/** 官方安装脚本的默认位置 */
export function officialExe(): string {
  const local = process.env.LOCALAPPDATA
  return local ? join(local, 'douyin-open-cli', 'bin', EXE_NAME) : ''
}

/** 现在用哪一份（找不到返回 null） */
export function resolveCliExe(): { exe: string; source: DouyinCliSource } | null {
  const custom = readCliSettings().customExe
  if (custom && isAbsolute(custom) && /douyin-open-cli(\.exe)?$/i.test(custom) && isFile(custom)) return { exe: custom, source: 'custom' }
  const record = readInstallRecord()
  if (record && isFile(record.exe)) return { exe: record.exe, source: 'managed' }
  const official = officialExe()
  if (official && isFile(official)) return { exe: official, source: 'official' }
  return null
}

/** 给 runner 用：开发版可以换成假 CLI */
export function cliSpawnTarget(): CliExe | null {
  const fake = process.env.KB_DOUYIN_CLI_FAKE
  if (!app.isPackaged && fake && isFile(fake)) return { cmd: process.execPath, prefix: [fake], env: { ELECTRON_RUN_AS_NODE: '1' } }
  const found = resolveCliExe()
  return found ? { cmd: found.exe, prefix: [] } : null
}

export function usingFakeCli(): boolean {
  const fake = process.env.KB_DOUYIN_CLI_FAKE
  return !app.isPackaged && Boolean(fake && isFile(fake))
}
