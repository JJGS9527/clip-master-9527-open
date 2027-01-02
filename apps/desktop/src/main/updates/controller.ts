import { app, BrowserWindow, dialog, ipcMain } from 'electron'
import { spawn } from 'node:child_process'
import { copyFile, lstat, mkdir, readFile, readdir, rename, unlink, writeFile } from 'node:fs/promises'
import { basename, dirname, join } from 'node:path'
import type { ProgramUpdate, UpdateCommand } from '../../shared/programUpdate'
import { allowed, checkSource, online, patchUrl } from './source'
import {
  cacheNames,
  cachedChannel,
  choosePatch,
  compare,
  download,
  fileSize,
  readPackage,
  UpdateError
} from './protocol'
import type { Channel, Patch } from './protocol'
import key from './trust.json'
import { RENDERER_ORIGIN } from '../rendererOrigin'

const day = 86_400_000
const busy = (state: ProgramUpdate) => ['checking', 'verifying', 'downloading', 'installing'].includes(state.phase)

async function save(path: string, data: string) {
  await writeFile(path + '.tmp', data, { encoding: 'utf8', mode: 0o600 })
  await rename(path + '.tmp', path)
}
function userMessage(error: unknown) {
  if (error instanceof UpdateError) return error.message
  const code = (error as NodeJS.ErrnoException)?.code
  if (code === 'ENOSPC') return '磁盘空间不足。清理空间后可继续。'
  if (code === 'EACCES' || code === 'EPERM') return '更新目录不可写。请关闭占用文件的程序并检查目录权限。'
  if (code === 'ENOENT') return '找不到更新工具或文件，请重新导入更新包或使用完整便携包。'
  return '操作没有完成，请检查网络、可用空间及文件后重试。'
}
async function healthReceipt() {
  const token = app.commandLine.getSwitchValue('clip-update-health')
  if (!/^[0-9a-f]{32}$/.test(token) || !app.isPackaged) return
  const root = join(dirname(process.execPath), '.clipmaster-update')
  if ((await lstat(root)).isSymbolicLink() || !(await lstat(join(root, 'pending'))).isFile()) return
  await writeFile(join(root, 'live-' + token), app.getVersion() + '|' + process.pid, { flag: 'wx' })
}

class UpdateController {
  private readonly current = app.getVersion()
  private readonly root = dirname(process.execPath)
  private readonly folder = join(app.getPath('userData'), 'program-updates', key.edition)
  private readonly prefs = join(this.folder, 'preferences.json')
  private readonly index = join(this.folder, 'channel.json')
  private state: ProgramUpdate = {
    current: this.current,
    online,
    phase: 'idle',
    size: 0,
    downloaded: 0,
    autoCheck: true,
    autoDownload: false,
    packaged:
      app.isPackaged &&
      process.platform === 'win32' &&
      process.arch === 'x64' &&
      basename(process.execPath).toLowerCase() === (key.product + '.exe').toLowerCase()
  }
  private patch?: Patch
  private local?: string
  private job?: AbortController
  private highest?: string
  private initial?: Promise<void>
  private checkTimer?: ReturnType<typeof setTimeout>
  private staged?: { helper: string; file: string }
  private asking = false
  private healthSent = false
  constructor(
    private editor: BrowserWindow,
    private closeBusy: () => boolean
  ) {
    ipcMain.removeHandler('program-update:command')
    ipcMain.handle('program-update:command', async (event, action: UpdateCommand) => {
      const frame = event.senderFrame
      if (editor.isDestroyed() || event.sender !== editor.webContents || !frame || event.sender.mainFrame !== frame)
        throw new Error('仅主编辑器可以管理程序更新。')
      if (app.isPackaged && frame.url.split(/[?#]/, 1)[0] !== RENDERER_ORIGIN + '/index.html')
        throw new Error('更新请求来源无效。')
      if (action === 'read' && !this.healthSent) {
        this.healthSent = true
        void healthReceipt().catch(() => {
          this.healthSent = false
        })
      }
      try {
        await (this.initial ??= this.init())
        await this.act(action)
      } catch (e) {
        this.fail(e)
      }
      return { ...this.state }
    })
    editor.once('closed', () => {
      this.job?.abort()
      clearTimeout(this.checkTimer)
      // "quit" runs only after the save handshake and all asynchronous shutdown guards have succeeded.
      if (this.staged) {
        const { helper, file } = this.staged
        app.once('quit', () => {
          const profile = app.commandLine.getSwitchValue('user-data-dir')
          const child = spawn(
            helper,
            ['--apply', this.root, file, String(process.pid), ...(profile ? [app.getPath('userData')] : [])],
            {
              stdio: 'ignore',
              detached: true,
              windowsHide: false,
              cwd: dirname(helper)
            }
          )
          child.on('error', () => dialog.showErrorBox('更新工具启动失败', '旧版本仍可使用，请重新打开软件后再试。'))
          child.unref()
        })
      }
    })
  }
  get installing() {
    return !!this.staged
  }
  cancelClose() {
    if (!this.staged || this.editor.isDestroyed()) return
    this.staged = undefined
    this.set({ phase: 'ready', message: '已取消重启，更新包仍可使用。' })
  }
  private set(changes: Partial<ProgramUpdate>) {
    this.state = { ...this.state, ...changes }
    if (!this.editor.isDestroyed() && !this.editor.webContents.isDestroyed())
      this.editor.webContents.send('program-update:state', this.state)
  }
  private fail(e: unknown) {
    this.set({ phase: 'error', message: userMessage(e), canResume: !!this.patch })
  }
  private savePreferences() {
    const { autoCheck, autoDownload, checkedAt } = this.state
    return save(this.prefs, JSON.stringify({ autoCheck, autoDownload, checkedAt }))
  }
  private async init() {
    if (!this.state.packaged) return
    await mkdir(this.folder, { recursive: true })
    try {
      const data = JSON.parse(await readFile(this.prefs, 'utf8'))
      this.set({
        autoCheck: data.autoCheck !== false,
        autoDownload: data.autoDownload === true,
        checkedAt: Number.isSafeInteger(data.checkedAt) && data.checkedAt <= Date.now() ? data.checkedAt : undefined
      })
    } catch {
      /* first launch or missing preferences */
    }
    const cache = await cachedChannel(this.index)
    if (cache) await this.offer(cache)
    const keep = this.patch?.sha256
    // Never clean user-selected packages, projects, settings, models or the installation tree.
    for (const name of await readdir(this.folder)) {
      if (/^[a-f0-9]{64}\.(?:part|kbu)$/.test(name) && !name.startsWith(keep ?? '!'))
        await unlink(join(this.folder, name)).catch(() => {})
    }
    this.schedule()
  }
  private schedule() {
    clearTimeout(this.checkTimer)
    if (!online || !this.state.autoCheck || !this.state.packaged || this.editor.isDestroyed()) return
    const delay = Math.max(12000, Math.min(day, (this.state.checkedAt ?? 0) + day - Date.now()))
    this.checkTimer = setTimeout(() => {
      if (busy(this.state) || this.asking || this.state.phase === 'ready') {
        this.scheduleLater()
        return
      }
      void this.check().catch((e) => {
        this.fail(e)
        this.scheduleLater()
      })
    }, delay)
  }
  private scheduleLater() {
    clearTimeout(this.checkTimer)
    if (!this.editor.isDestroyed() && this.state.autoCheck)
      this.checkTimer = setTimeout(() => this.schedule(), 30 * 60_000)
  }
  private async offer(channel: Channel) {
    const { version, notes } = channel
    if (this.highest && compare(version, this.highest) < 0) throw new UpdateError('已忽略比上次更旧的更新清单。')
    this.highest = version
    this.local = undefined
    this.patch = undefined
    this.set({
      latest: version,
      notes: undefined,
      target: undefined,
      message: undefined,
      size: 0,
      downloaded: 0,
      canResume: false
    })
    if (compare(version, this.current) <= 0) {
      this.set({ phase: 'current' })
      return
    }
    this.patch = choosePatch(channel, this.current)
    if (!this.patch) {
      this.set({ phase: 'manual', notes, message: '当前版本没有可用的增量路径，请下载对应版本的完整便携包。' })
      return
    }
    const p = this.patch,
      { partial, complete } = cacheNames(this.folder, p)
    const downloaded = Math.min(p.size, await fileSize(partial))
    this.set({
      target: p.to,
      notes,
      size: p.size,
      downloaded,
      phase: downloaded ? 'paused' : 'available',
      canResume: true
    })
    if ((await fileSize(complete)) === p.size) {
      try {
        await this.ready(complete, p.to)
      } catch {
        await unlink(complete).catch(() => {})
        this.set({ phase: 'available', downloaded: 0 })
      }
    }
  }
  private async check() {
    if (!online || busy(this.state) || this.asking) return
    this.set({ phase: 'checking', message: undefined })
    const { channel, raw } = await checkSource()
    await this.offer(channel)
    await save(this.index, raw)
    this.set({ checkedAt: Date.now() })
    await this.savePreferences()
    this.schedule()
    if (this.state.autoDownload && this.state.autoCheck && this.patch && this.state.phase === 'available')
      await this.getPatch()
  }
  private async ready(file: string, expected?: string) {
    this.set({ phase: 'verifying', message: undefined })
    const info = await readPackage(file, this.current)
    if (expected && info.version !== expected) throw new UpdateError('更新包与清单版本不一致。')
    if (!expected) this.patch = undefined
    this.local = file
    this.set({
      phase: 'ready',
      target: info.version,
      latest: expected ? this.state.latest : info.version,
      notes: info.notes,
      size: info.size,
      downloaded: info.size,
      canResume: false
    })
  }
  private async getPatch() {
    const p = this.patch
    if (!p || !online || this.job || busy(this.state)) return
    const job = (this.job = new AbortController())
    let last = 0
    this.set({ phase: 'downloading', message: undefined })
    try {
      const file = await download(fetch, await patchUrl(p), allowed, this.folder, p, job.signal, (downloaded) => {
        if (Date.now() - last > 160 || downloaded === p.size) {
          this.set({ downloaded })
          last = Date.now()
        }
      })
      await this.ready(file, p.to)
    } catch (e) {
      const downloaded = await fileSize(cacheNames(this.folder, p).partial).catch(() => 0)
      this.set({ downloaded })
      if (job.signal.aborted) this.set({ phase: 'paused', message: '已暂停，下载进度已保留。' })
      else throw e
    } finally {
      this.job = undefined
    }
  }
  private async install() {
    const file = this.local
    if (!file || this.state.phase !== 'ready' || this.closeBusy()) return
    const ask = await dialog.showMessageBox(this.editor, {
      type: 'question',
      buttons: ['保存并重启更新', '稍后'],
      defaultId: 1,
      cancelId: 1,
      noLink: true,
      title: '重启更新',
      message: '准备更新到 ' + this.state.target,
      detail:
        '请先结束导出、转录和模型下载。未保存的工程会先请求保存，取消保存也会取消更新。新版启动失败时将尝试恢复原版。'
    })
    if (ask.response !== 0 || this.editor.isDestroyed() || this.closeBusy()) return
    this.set({ phase: 'verifying', message: '正在复核更新包…' })
    const pkg = await readPackage(file, this.current)
    if (pkg.version !== this.state.target) throw new UpdateError('所选更新文件已变化，请重新导入。')
    const name = key.product + 'Updater.exe'
    const helper = join(this.folder, name)
    await copyFile(join(this.root, name), helper)
    if (this.editor.isDestroyed() || this.closeBusy()) {
      this.set({ phase: 'ready' })
      return
    }
    this.staged = { file, helper }
    this.set({ phase: 'installing', message: '正在等待工程保存和编辑器退出…' })
    this.editor.close()
  }
  private async act(action: UpdateCommand) {
    if (action === 'read' || !this.state.packaged || this.asking || this.editor.isDestroyed()) return
    if (action === 'pause') {
      this.job?.abort()
      return
    }
    if (busy(this.state)) return
    if (typeof action === 'object' && action && online) {
      if ('autoCheck' in action && typeof action.autoCheck === 'boolean') this.set({ autoCheck: action.autoCheck })
      if ('autoDownload' in action && typeof action.autoDownload === 'boolean')
        this.set({ autoDownload: action.autoDownload })
      await this.savePreferences()
      this.schedule()
      return
    }
    if (action === 'check') return this.check()
    if (action === 'download') return this.getPatch()
    this.asking = true
    try {
      if (action === 'install') await this.install()
      else if (action === 'import') {
        const result = await dialog.showOpenDialog(this.editor, {
          title: '选择增量更新包',
          properties: ['openFile'],
          filters: [{ name: '剪辑高手增量包', extensions: ['kbu'] }]
        })
        if (!result.canceled && result.filePaths[0]) await this.ready(result.filePaths[0])
      }
    } finally {
      this.asking = false
    }
  }
}

export function registerProgramUpdates(window: BrowserWindow, closeBusy: () => boolean) {
  return new UpdateController(window, closeBusy)
}
