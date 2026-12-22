/**
 * 抖音官方组件的共用服务：一个串行的 CLI 调用器、安装状态、登录状态（自动发布和抖音助手共用一份，见 shared/douyinCli.ts）。
 * 状态一变就推给所有窗口（DOUYIN_CLI_STATE_CHANNEL）。
 */
import { BrowserWindow } from 'electron'
import { existsSync, statSync } from 'node:fs'
import { extname } from 'node:path'
import {
  DOUYIN_CLI_STATE_CHANNEL,
  DOUYIN_CLI_PROGRESS_CHANNEL,
  type DouyinAccount,
  type DouyinCliState,
  type DouyinInstallInfo,
  type DouyinInstallProgress,
  type DouyinLoginStep
} from '../../shared/douyinCli'
import { mainLog } from '../fileLog'
import { registerMediaFiles } from '../paths'
import { createCliRunner, type CliRunner } from './core/runner'
import { profileOf, str } from './core/extract'
import { compareVersions, fetchLatestVersion, installLatest, isInstalling } from './install'
import { cliSpawnTarget, cliTmpDir, readInstallRecord, resolveCliExe, usingFakeCli } from './paths'

/** 本软件用得到的权限（auth status 的 missing_scopes 里只看这几项） */
const NEEDED_SCOPES = [
  'video.create',
  'user.video.list.info',
  'user.video.engagement.records',
  'douyin_comment_write',
  'user_info',
  'aweme.dy.search_v3',
  'aweme.dy.video_search_v3',
  'aweme.experience.search_v3',
  'aweme.discover.search_v3'
]

let cli: CliRunner | null = null

export function douyinCli(): CliRunner {
  if (!cli) {
    cli = createCliRunner({
      exe: cliSpawnTarget,
      tmpDir: cliTmpDir,
      log: (level, message, extra) => mainLog('douyinCli', level, message, extra)
    })
  }
  return cli
}

let latest: { version: string; checkedAt: number } | null = null
let account: DouyinAccount = { loggedIn: null }
let installMessage = ''

export function installInfo(): DouyinInstallInfo {
  const found = resolveCliExe()
  const record = readInstallRecord()
  const fake = usingFakeCli()
  const version = found?.source === 'managed' ? record?.version : undefined
  const info: DouyinInstallInfo = {
    installed: Boolean(found) || fake,
    ...(version ? { version } : {}),
    ...(found ? { exe: found.exe, source: found.source } : {}),
    ...(latest ? { latest: latest.version, checkedAt: latest.checkedAt } : {}),
    ...(isInstalling() ? { installing: true } : {}),
    ...(installMessage ? { message: installMessage } : {})
  }
  if (fake) info.message = '开发版自测：正在用假的官方组件（KB_DOUYIN_CLI_FAKE）'
  if (latest && version) info.updateAvailable = compareVersions(latest.version, version) > 0
  return info
}

export function cliState(): DouyinCliState {
  return { install: installInfo(), account }
}

export function broadcastCliState(): void {
  const state = cliState()
  for (const win of BrowserWindow.getAllWindows()) if (!win.isDestroyed()) win.webContents.send(DOUYIN_CLI_STATE_CHANNEL, state)
}

function broadcastProgress(p: DouyinInstallProgress): void {
  for (const win of BrowserWindow.getAllWindows()) if (!win.isDestroyed()) win.webContents.send(DOUYIN_CLI_PROGRESS_CHANNEL, p)
}

/** 查官方最新版本（一天最多一次，force 时马上查） */
export async function checkLatest(force = false): Promise<DouyinInstallInfo> {
  if (!force && latest && Date.now() - latest.checkedAt < 24 * 3600_000) return installInfo()
  try {
    latest = { version: await fetchLatestVersion(), checkedAt: Date.now() }
  } catch (error) {
    mainLog('douyinCli', 'warn', '查官方最新版本失败', { 原因: error instanceof Error ? error.message : String(error) })
  }
  broadcastCliState()
  return installInfo()
}

export async function installOrUpdate(): Promise<{ ok: boolean; message: string; info: DouyinInstallInfo }> {
  const promise = installLatest((p) => {
    installMessage = p.stage === 'done' || p.stage === 'error' ? '' : p.message
    broadcastProgress(p)
    if (p.stage === 'check' || p.stage === 'done' || p.stage === 'error') broadcastCliState()
  })
  broadcastCliState()
  const r = await promise
  installMessage = ''
  if (r.ok && r.version) latest = { version: r.version, checkedAt: Date.now() }
  broadcastCliState()
  return { ...r, info: installInfo() }
}

function reasonOf(data: Record<string, unknown>): string {
  const r = str(data.reauthorization_reason)
  if (r === 'credentials_missing' || str(data.credential_status) === 'missing') return '还没登录'
  if (r) return `要重新授权（${r}）`
  return ''
}

/** 查登录状态（只读本地票据，不发授权请求）；登录着的话顺便取昵称和头像 */
export async function refreshAccount(withProfile = true): Promise<DouyinAccount> {
  if (!installInfo().installed) {
    account = { loggedIn: false, reason: '还没装抖音官方组件', checkedAt: Date.now() }
    broadcastCliState()
    return account
  }
  const r = await douyinCli().run<Record<string, unknown>>(['auth', 'status'], { timeoutMs: 30_000, label: '查登录状态' })
  if (!r.ok) {
    account = { ...account, loggedIn: account.loggedIn ?? false, reason: `查不了登录状态：${r.error.message}`, checkedAt: Date.now() }
    broadcastCliState()
    return account
  }
  const d = r.data ?? {}
  const missingCredential = str(d.credential_status) === 'missing' || str(d.reauthorization_reason) === 'credentials_missing'
  // token 过期但有续期凭据：业务命令会先自动续期，不算没登录
  const loggedIn = d.logged_in === true || (!missingCredential && d.token_expired === true)
  const missing = Array.isArray(d.missing_scopes) ? (d.missing_scopes as unknown[]).map(String).filter((s) => NEEDED_SCOPES.includes(s)) : []
  const next: DouyinAccount = {
    loggedIn,
    checkedAt: Date.now(),
    ...(str(d.expires_at) ? { expiresAt: str(d.expires_at) } : {}),
    ...(d.token_expired === true ? { tokenExpired: true } : {}),
    ...(loggedIn && missing.length ? { missingScopes: missing, reason: '这次登录缺少本软件要用的权限，重新扫码一次' } : {}),
    ...(!loggedIn ? { reason: reasonOf(d) || '还没登录' } : {})
  }
  if (loggedIn && withProfile) {
    const p = await douyinCli().run(['user', 'profile'], { timeoutMs: 30_000, label: '取账号资料' })
    if (p.ok) Object.assign(next, profileOf(p.data))
    else if (account.nickname) Object.assign(next, { nickname: account.nickname, ...(account.avatar ? { avatar: account.avatar } : {}) })
  }
  account = next
  broadcastCliState()
  return account
}

export function currentAccount(): DouyinAccount {
  return account
}

/** 业务命令报了要重新登录：标成没登录（不清凭据，只改显示） */
export function markLoggedOut(reason: string): void {
  account = { loggedIn: false, reason, checkedAt: Date.now() }
  broadcastCliState()
}

function loginStepOf(data: Record<string, unknown>, fallback: string): DouyinLoginStep {
  const status = str(data.status)
  const qr = str(data.qr_image_path)
  const step: DouyinLoginStep = {
    status: status === 'success' ? 'success' : status === 'pending' ? 'pending' : 'failed',
    message: status === 'success' ? '已登录' : status === 'pending' ? '等你用抖音扫码确认' : fallback
  }
  if (qr && extname(qr).toLowerCase() === '.png' && existsSync(qr) && statSync(qr).isFile()) {
    // 二维码只给发起登录的这几个窗口看：放行给界面读这一个文件
    registerMediaFiles([qr])
    step.qrPath = qr
  }
  if (str(data.expires_at)) step.expiresAt = str(data.expires_at)
  const retry = Number(data.retry_after_seconds)
  if (Number.isFinite(retry) && retry > 0) step.retryAfterSec = Math.min(30, retry)
  const url = str(data.verification_url)
  if (/^https:\/\/([a-z0-9-]+\.)*(douyin\.com|amemv\.com|douyinpic\.com)\//i.test(url)) step.verificationUrl = url
  return step
}

let completing: Promise<DouyinLoginStep> | null = null

/** 发起扫码（不阻塞）：返回二维码；已经登录着就直接成功 */
export async function loginBegin(force = false): Promise<DouyinLoginStep> {
  if (!installInfo().installed) return { status: 'failed', message: '还没装抖音官方组件：先点「安装」' }
  const r = await douyinCli().run<Record<string, unknown>>(['auth', 'login', '--begin', ...(force ? ['--force'] : [])], { timeoutMs: 120_000, label: '发起扫码登录' })
  if (!r.ok) return { status: 'failed', message: `发起登录失败：${r.error.message}${r.logId ? `（LogID ${r.logId}）` : ''}` }
  const step = loginStepOf(r.data ?? {}, '发起登录没成功')
  mainLog('douyinCli', 'info', '发起扫码登录', { 状态: step.status, 有二维码: Boolean(step.qrPath), 到期: step.expiresAt })
  if (step.status === 'success') void refreshAccount(true)
  return step
}

/** 检查一次扫码结果（串行：同一时间只查一次，官方要求不能并发轮询） */
export function loginComplete(): Promise<DouyinLoginStep> {
  if (completing) return completing
  completing = (async (): Promise<DouyinLoginStep> => {
    const r = await douyinCli().run<Record<string, unknown>>(['auth', 'login', '--complete'], { timeoutMs: 60_000, label: '检查扫码结果' })
    if (!r.ok) return { status: 'failed', message: `检查扫码结果失败：${r.error.message}${r.logId ? `（LogID ${r.logId}）` : ''}` }
    const data = r.data ?? {}
    // --complete 成功时可能不带 status 字段：ok 就算登录成功
    const step = str(data.status) ? loginStepOf(data, '扫码没完成') : { status: 'success' as const, message: '已登录' }
    if (step.status === 'success') {
      mainLog('douyinCli', 'info', '扫码登录完成')
      await refreshAccount(true)
    }
    return step
  })().finally(() => {
    completing = null
  })
  return completing
}

export async function logout(): Promise<{ ok: boolean; message: string }> {
  const r = await douyinCli().run(['auth', 'logout'], { timeoutMs: 30_000, label: '退出登录' })
  if (!r.ok) return { ok: false, message: `退出失败：${r.error.message}` }
  account = { loggedIn: false, reason: '已退出登录', checkedAt: Date.now() }
  broadcastCliState()
  mainLog('douyinCli', 'info', '已退出抖音登录')
  return { ok: true, message: '已退出登录（这台电脑上保存的抖音登录已删除）' }
}
