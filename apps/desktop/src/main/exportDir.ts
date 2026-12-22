import { existsSync } from 'node:fs'
import { basename, isAbsolute, join, resolve } from 'node:path'
import { app, dialog, shell, type BrowserWindow } from 'electron'
import type { ExportDirChangeResult, ExportDirInfo, ExportTargetsResult } from '../shared/exportDir'
import { mainError, mainLog } from './fileLog'
import { checkWritable, singleExportDir } from './directoryPaths'
import { programDir } from './paths'
import { readStorageConfig, writeStorageConfig } from './storageConfig'

/**
 * 导出目录：导出窗口里设一次，之后导出直接写到这里，不再每次弹保存对话框。
 *
 * - 默认是本版用户数据目录旁的「导出」文件夹。
 *   不直接放在 exe 旁边：安装目录里有上百个程序文件，成品混在里面不好找；
 *   而且升级时安装包会先清空安装目录，单独一个文件夹才能在 build/installer.nsh 里整个留下来。
 * - 换过的目录记在 `userData\storage-settings.json` 的 `exportDir`（和资产目录、总缓存目录同一个文件），重启后照样用。
 * - 设定的目录写不进去（移动硬盘拔了、没权限）时，这一次退回默认目录；默认目录也写不进去（装在 Program Files 下）
 *   就退回系统的「视频」文件夹。导出窗口会把原因显示出来，不悄悄换地方。
 */

const CAT = 'export:dir'

export function defaultExportDir(): string {
  return join(programDir(), '导出')
}

function keyOf(path: string): string {
  const full = resolve(path)
  return process.platform === 'win32' ? full.toLowerCase() : full
}

/**
 * 目录能不能写：建得出来、写得进一个探针文件。返回 null = 能写，否则是原因。
 * 不像 paths.ts 的 dirWritable 那样按进程记住结果：导出目录随时会换（插上移动硬盘、改了权限），每次都现探。
 */
function writeProblem(dir: string, inspectOnly = false): string | null {
  try {
    checkWritable(dir, inspectOnly)
    return null
  } catch (error) {
    return error instanceof Error ? error.message : String(error)
  }
}

export function exportDirInfo(inspectOnly = false): ExportDirInfo {
  const defaultDir = defaultExportDir()
  const configured = readStorageConfig().exportDir?.trim()
  let reason = ''
  if (configured) {
    if (!isAbsolute(configured)) reason = `设定的导出目录不是完整路径（${configured}）`
    else {
      const problem = writeProblem(configured, inspectOnly)
      if (!problem) return { dir: resolve(configured), source: 'custom', defaultDir }
      reason = `设定的导出目录写不进去（${configured}）`
      mainLog(CAT, 'warn', reason, { detail: problem })
    }
  }
  const defaultProblem = writeProblem(defaultDir, inspectOnly)
  if (!defaultProblem) {
    return reason ? { dir: defaultDir, source: 'fallback', defaultDir, reason } : { dir: defaultDir, source: 'default', defaultDir }
  }
  mainLog(CAT, 'warn', '默认导出目录写不进去', { dir: defaultDir, detail: defaultProblem })
  return {
    dir: app.getPath('videos'),
    source: 'fallback',
    defaultDir,
    reason: reason || `程序目录写不进去（${defaultDir}）`
  }
}

function saveExportDir(dir: string | null): boolean {
  const next = { ...readStorageConfig() }
  if (dir) next.exportDir = dir
  else delete next.exportDir
  return writeStorageConfig(next)
}

/** 「更改…」：弹选目录框（打开在当前导出目录），选中的目录要能写才记下来 */
export async function pickExportDir(window: BrowserWindow | null): Promise<ExportDirChangeResult> {
  const current = exportDirInfo()
  const options: Electron.OpenDialogOptions = {
    title: '选择导出目录',
    defaultPath: current.dir,
    properties: ['openDirectory', 'createDirectory']
  }
  const result = window ? await dialog.showOpenDialog(window, options) : await dialog.showOpenDialog(options)
  const picked = result.canceled ? '' : (result.filePaths[0] ?? '')
  if (!picked) {
    mainLog(CAT, 'info', '用户取消了选择导出目录')
    return { ok: false, canceled: true, message: '导出目录没有变', info: current }
  }
  const dir = resolve(picked)
  const problem = writeProblem(dir)
  if (problem) {
    mainLog(CAT, 'warn', '选的导出目录写不进去', { dir, detail: problem })
    return { ok: false, message: `这个目录写不进去，换一个吧（${problem}）`, info: current }
  }
  // 选的就是默认目录：不记成自定义，以后程序搬了家也还跟着程序目录走
  const isDefault = keyOf(dir) === keyOf(current.defaultDir)
  const saved = saveExportDir(isDefault ? null : dir)
  mainLog(CAT, 'info', '导出目录已更换', { 旧: current.dir, 新: dir, 默认目录: isDefault, 已写盘: saved })
  return {
    ok: true,
    message: saved ? `导出目录已改为 ${dir}` : `导出目录已改为 ${dir}（设置没能写盘，重启后会回到默认目录）`,
    info: exportDirInfo()
  }
}

export function resetExportDir(): ExportDirChangeResult {
  const saved = saveExportDir(null)
  const info = exportDirInfo()
  mainLog(CAT, 'info', '导出目录恢复默认', { dir: info.dir, 已写盘: saved })
  return {
    ok: true,
    message: saved ? `导出目录已恢复默认：${info.dir}` : `导出目录已恢复默认：${info.dir}（设置没能写盘）`,
    info
  }
}

/** 在文件管理器里打开导出目录（只打开这一个目录，不接受渲染进程给的路径） */
export async function openExportDir(): Promise<{ ok: boolean; dir: string; message: string }> {
  const { dir } = exportDirInfo()
  const error = await shell.openPath(dir)
  if (error) mainError(CAT, '打开导出目录失败', new Error(error), { dir })
  return error ? { ok: false, dir, message: error } : { ok: true, dir, message: '已打开' }
}

/** 时间线名 → 文件名：去掉 Windows 文件名里不能有的字符和末尾的点、空格 */
function safeFileStem(name: string): string {
  const cleaned = String(name ?? '').replace(/[<>:"/\\|?*\u0000-\u001f]/g, '_').replace(/[. ]+$/g, '').trim().slice(0, 120)
  return cleaned || '时间线'
}

/** 同一批里重名（两条时间线同名）就加「-2」「-3」… */
function uniqueStem(stem: string, used: Set<string>): string {
  let next = stem
  for (let index = 2; used.has(next.toLowerCase()); index += 1) next = `${stem}-${index}`
  used.add(next.toLowerCase())
  return next
}

/**
 * 定好每条成品的路径：`导出目录\时间线名.扩展名`。
 *
 * 不弹保存对话框以后，系统对话框自带的「要替换吗」也没了；导出用的 ffmpeg 一律带 `-y`，
 * 不在这里拦一下就会悄悄盖掉上次导出的成片。所以目录里已经有同名文件时问一次（批量也只问一次）：
 * 自动改名（默认）/ 覆盖 / 取消。
 */
export async function resolveExportTargets(
  window: BrowserWindow | null,
  names: string[],
  container: string,
  onClash: 'ask' | 'rename' = 'ask',
  outputDir?: string
): Promise<ExportTargetsResult> {
  const list = (Array.isArray(names) ? names : []).slice(0, 500)
  if (!list.length) return { canceled: true, message: '没有要导出的时间线' }
  const ext = /^[a-z0-9]{1,8}$/i.test(String(container ?? '')) ? String(container).toLowerCase() : 'mp4'
  // 指定本次目录时严格使用该目录。无效时报告失败，不能悄悄换盘。
  const info: ExportDirInfo = outputDir === undefined ? exportDirInfo() :
    { dir: singleExportDir(outputDir), source: 'custom', defaultDir: defaultExportDir() }
  const used = new Set<string>()
  const stems = list.map((name) => uniqueStem(safeFileStem(name), used))
  const paths = stems.map((stem) => join(info.dir, `${stem}.${ext}`))
  const clashes = paths.filter((path) => existsSync(path))
  let renamed = 0
  let overwritten = 0
  if (clashes.length) {
    const shown = clashes.slice(0, 6).map((path) => `· ${basename(path)}`)
    if (clashes.length > shown.length) shown.push(`…… 共 ${clashes.length} 个`)
    const options: Electron.MessageBoxOptions = {
      type: 'question',
      buttons: ['自动改名', '覆盖', '取消'],
      defaultId: 0,
      cancelId: 2,
      noLink: true,
      title: '导出目录里有同名文件',
      message:
        clashes.length === 1
          ? `导出目录里已经有「${basename(clashes[0] as string)}」`
          : `导出目录里已经有 ${clashes.length} 个同名文件`,
      detail: `${shown.join('\n')}\n\n自动改名：这次的成品在名字后面加「-2」「-3」…，旧文件不动。\n覆盖：用这次的成品替换旧文件。\n\n导出目录：${info.dir}`
    }
    // 外部 AI 开着「自动执行」：不弹框，按默认的「自动改名」走（旧文件不动）
    const choice = onClash === 'rename' ? { response: 0 } : window ? await dialog.showMessageBox(window, options) : await dialog.showMessageBox(options)
    mainLog(CAT, 'info', '导出目录里有同名文件', {
      数量: clashes.length,
      首个: clashes[0],
      选择: options.buttons?.[choice.response] ?? choice.response,
      ...(onClash === 'rename' ? { 没弹框: '外部 AI 自动执行，按自动改名' } : {})
    })
    if (choice.response !== 0 && choice.response !== 1) {
      return { canceled: true, message: '导出目录里有同名文件，已取消导出' }
    }
    if (choice.response === 1) overwritten = clashes.length
    else {
      paths.forEach((path, index) => {
        if (!existsSync(path)) return
        const stem = stems[index] as string
        let next = ''
        for (let n = 2; n < 1000 && !next; n += 1) {
          const candidate = `${stem}-${n}`
          const target = join(info.dir, `${candidate}.${ext}`)
          if (!used.has(candidate.toLowerCase()) && !existsSync(target)) {
            used.add(candidate.toLowerCase())
            next = target
          }
        }
        // 一千个序号都占满了（几乎不可能）：用时间戳，总之不能落回已有的文件上
        paths[index] = next || join(info.dir, `${stem}-${Date.now()}-${index + 1}.${ext}`)
        renamed += 1
      })
    }
  }
  mainLog(CAT, 'info', '导出路径已定', {
    目录: info.dir,
    来源: info.source,
    条数: paths.length,
    首个: paths[0],
    自动改名: renamed,
    覆盖: overwritten
  })
  return {
    canceled: false,
    dir: info.dir,
    paths,
    renamed,
    overwritten,
    ...(info.source === 'fallback' && info.reason ? { note: `${info.reason}，这次导出到 ${info.dir}` } : {})
  }
}
