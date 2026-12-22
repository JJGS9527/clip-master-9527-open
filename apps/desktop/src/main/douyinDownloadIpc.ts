import { app, BrowserWindow, dialog, type WebContents } from 'electron'
import { existsSync } from 'node:fs'
import { join, resolve } from 'node:path'
import type { DouyinDownloadRequest, DouyinDownloadResult, DouyinProfileResult } from '../shared/douyinDownload'
import { listDouyinProfile } from './douyinProfile'
import { singleExportDir } from './directoryPaths'
import { downloadDouyin, recentDouyinReferences } from './douyinDownload'
import { scanDouyinCorner } from './douyinScan'
import { repairDouyinCorner } from './douyinRepair'
import { runFfprobeJson } from './ffmpeg'
import { handleLogged } from './ipcLog'
import { registerMediaFiles } from './paths'
import { readStorageConfig, writeStorageConfig } from './storageConfig'

function referenceDir(): string {
  const configured = readStorageConfig().douyinReferenceDir
  if (configured) return configured
  // 工作区原有的「参考」与工程、素材、缓存分开。其他环境首次使用时请用户挑目录。
  if (!app.isPackaged) {
    const root = resolve(app.getAppPath(), '../../..', '参考')
    if (existsSync(root)) return join(root, '抖音')
  }
  return ''
}

function message(error: unknown): string {
  const code = (error as NodeJS.ErrnoException)?.code
  if (code === 'ENOSPC') return '保存目录磁盘空间不足，请更换目录'
  if (code === 'EPERM' || code === 'EACCES') return '保存目录不可写，请更换目录'
  if (code && /^(?:EAI_|ENOTFOUND|ECONN|ETIMEDOUT|ERR_TLS|ENET|EHOST|ERR_STREAM_PREMATURE_CLOSE)/.test(code)) {
    return '无法连接抖音或下载中断，请检查网络后重试（' + code + '）'
  }
  return error instanceof Error ? error.message : '下载失败，请稍后再试'
}

export function registerDouyinDownload(): void {
  const active = new WeakMap<WebContents, AbortController>()
  handleLogged('douyinDownload:recent', async () => {
    const recent = await recentDouyinReferences(referenceDir())
    registerMediaFiles(recent.map((item) => item.path))
    return recent
  })
  handleLogged('douyinDownload:directory', async ({ sender }, pick: boolean) => {
    const current = referenceDir()
    if (!pick) return current
    const parent = BrowserWindow.fromWebContents(sender)
    const options: Electron.OpenDialogOptions = {
      title: '选择抖音参考视频保存目录', defaultPath: current || undefined, properties: ['openDirectory', 'createDirectory']
    }
    const result = parent ? await dialog.showOpenDialog(parent, options) : await dialog.showOpenDialog(options)
    if (result.canceled || !result.filePaths[0]) return current
    const dir = singleExportDir(result.filePaths[0])
    writeStorageConfig({ ...readStorageConfig(), douyinReferenceDir: dir })
    return dir
  })
  handleLogged('douyinDownload:cancel', ({ sender }) => active.get(sender)?.abort())
  handleLogged('douyinDownload:existing', async (_event, directory: string, ids: string[]) => {
    if (!directory || directory !== referenceDir()) throw new Error('请重新选择参考目录')
    if (!Array.isArray(ids) || ids.some(id => typeof id !== 'string' || !/^\d{15,20}$/.test(id))) throw new Error('作品编号无效')
    const matches = await recentDouyinReferences(directory, new Set(ids))
    registerMediaFiles(matches.map(item => item.path))
    return matches
  })
  handleLogged('douyinDownload:profile', async ({ sender }, link: string, interactive: boolean): Promise<DouyinProfileResult> => {
    if (active.has(sender)) return { ok: false, message: '请等当前任务结束后再读取主页' }
    const controller = new AbortController()
    const abort = () => controller.abort()
    active.set(sender, controller)
    sender.once('destroyed', abort)
    try {
      const profile = await listDouyinProfile(sender, link, interactive === true, AbortSignal.any([controller.signal, AbortSignal.timeout(425000)]), p => {
        if (!sender.isDestroyed()) sender.send('douyinDownload:profileProgress', p)
      })
      return { ok: true, profile }
    } catch (error) {
      if (controller.signal.aborted) return { ok: false, canceled: true, message: '已取消读取' }
      return { ok: false, message: message(error) }
    } finally {
      active.delete(sender)
      sender.removeListener('destroyed', abort)
    }
  })
  handleLogged('douyinDownload:start', async ({ sender }, request: DouyinDownloadRequest): Promise<DouyinDownloadResult> => {
    if (active.has(sender)) return { ok: false, message: '已有参考视频正在下载' }
    if (!request?.directory || request.directory !== referenceDir()) return { ok: false, stopBatch: true, message: '请重新选择参考视频保存目录' }
    const controller = new AbortController()
    const abort = () => controller.abort()
    active.set(sender, controller)
    sender.once('destroyed', abort)
    const timeout = AbortSignal.timeout(14 * 60_000)
    try {
      const directory = singleExportDir(request.directory)
      const result = await downloadDouyin({ links: request.links, directory, mode: request.mode, profileId: request.profileId }, AbortSignal.any([controller.signal, timeout]), (progress) => {
        if (!sender.isDestroyed()) sender.send('douyinDownload:progress', progress)
      }, runFfprobeJson, scanDouyinCorner, request.mode === 'repair' ? repairDouyinCorner : undefined)
      // 只允许本地播放器打开这个文件，不运行导入、转录、代理生成或时间线操作。
      if (result.ok) registerMediaFiles([result.path])
      return result
    } catch (error) {
      if (controller.signal.aborted) return { ok: false, canceled: true, message: '已取消下载' }
      const stopBatch = ['ENOSPC', 'EACCES', 'EPERM', 'EROFS', 'ENODEV', 'RATE_LIMIT'].includes((error as NodeJS.ErrnoException)?.code ?? '')
      return { ok: false, stopBatch, message: timeout.aborted ? '下载超时，请稍后重试' : message(error) }
    } finally {
      active.delete(sender)
      sender.removeListener('destroyed', abort)
    }
  })
}
