import { readFile, stat, writeFile } from 'node:fs/promises'
import { basename, extname, join } from 'node:path'
import { app, dialog, type BrowserWindow } from 'electron'
import { MIDI_MAX_BYTES, type MidiOpenResult, type MidiSaveRequest, type MidiSaveResult } from '../shared/pianoRoll'
import { mainCount, mainError, mainLog } from './fileLog'

/**
 * 钢琴卷帘的 MIDI 导入 / 导出。
 *
 * 两个方向的文件框都在主进程弹：渲染进程只拿到用户选的那个文件的字节（导入），
 * 或者只能写到用户在保存框里选的位置（导出）—— 不存在「让主进程读写任意路径」的口子。
 */
export async function openMidiFile(window: BrowserWindow | null): Promise<MidiOpenResult> {
  const options: Electron.OpenDialogOptions = {
    title: '导入 MIDI',
    properties: ['openFile'],
    filters: [{ name: 'MIDI', extensions: ['mid', 'midi', 'kar', 'rmi'] }]
  }
  const picked = window ? await dialog.showOpenDialog(window, options) : await dialog.showOpenDialog(options)
  const path = picked.filePaths[0]
  if (picked.canceled || !path) return { ok: false, message: '已取消' }
  try {
    const info = await stat(path)
    if (!info.isFile()) return { ok: false, message: '选中的不是文件' }
    if (info.size > MIDI_MAX_BYTES) return { ok: false, message: `文件有 ${(info.size / 1024 / 1024).toFixed(1)}MB，不像是 MIDI（上限 16MB）` }
    const data = await readFile(path)
    mainLog('pianoRoll', 'info', '导入 MIDI', { path, 字节: data.length })
    mainCount('pianoRoll.midiOpened')
    return { ok: true, path, name: basename(path, extname(path)), bytes: new Uint8Array(data.buffer, data.byteOffset, data.byteLength) }
  } catch (error) {
    mainError('pianoRoll', '读取 MIDI 失败', error, { path })
    return { ok: false, message: error instanceof Error ? error.message : '读取文件失败' }
  }
}

export async function saveMidiFile(window: BrowserWindow | null, request: MidiSaveRequest): Promise<MidiSaveResult> {
  const bytes = request?.bytes
  if (!(bytes instanceof Uint8Array) || bytes.byteLength < 14) return { ok: false, message: 'MIDI 数据是空的' }
  if (bytes.byteLength > MIDI_MAX_BYTES) return { ok: false, message: 'MIDI 数据太大' }
  // 只写真正的 MIDI：开头必须是 MThd
  if (String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3]) !== 'MThd') return { ok: false, message: '不是 MIDI 数据' }
  const safe = String(request.name ?? '').replace(/[\\/:*?"<>|]+/g, '_').trim().slice(0, 80) || '钢琴卷帘'
  const options: Electron.SaveDialogOptions = {
    title: '导出 MIDI',
    defaultPath: join(app.getPath('documents'), `${safe}.mid`),
    filters: [{ name: 'MIDI', extensions: ['mid'] }]
  }
  const result = window ? await dialog.showSaveDialog(window, options) : await dialog.showSaveDialog(options)
  if (result.canceled || !result.filePath) return { ok: false, message: '已取消' }
  try {
    await writeFile(result.filePath, Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength))
    mainLog('pianoRoll', 'info', '导出 MIDI', { path: result.filePath, 字节: bytes.byteLength })
    mainCount('pianoRoll.midiSaved')
    return { ok: true, path: result.filePath, message: `已导出到 ${result.filePath}` }
  } catch (error) {
    mainError('pianoRoll', '导出 MIDI 失败', error, { path: result.filePath })
    return { ok: false, message: error instanceof Error ? error.message : '写文件失败' }
  }
}
