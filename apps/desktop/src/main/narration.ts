import { existsSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { mainCount, mainError, mainLog } from './fileLog'
import { assetDir } from './storage'

/**
 * 时间线工具栏「旁白」录音的落盘。
 *
 * 录音是用户自己的声音，丢了没法重新生成，所以写进**资产目录**「旁白录音」，
 * 不放工程缓存（缓存会被按分类清理）。渲染进程已经编码成 wav，这里只负责起名和写文件。
 */
export function saveNarration(stem: string, bytes: Uint8Array): { ok: boolean; path: string; message: string } {
  if (!bytes?.byteLength || bytes.byteLength <= 44) {
    mainLog('narration', 'warn', '旁白录音：数据为空', { bytes: bytes?.byteLength ?? 0 })
    return { ok: false, path: '', message: '录音数据为空' }
  }
  const clean =
    String(stem ?? '')
      .replace(/[<>:"/\\|?*\u0000-\u001f]/g, '_')
      .replace(/[. ]+$/g, '')
      .trim()
      .slice(0, 60) || `旁白 ${Date.now()}`
  try {
    const dir = assetDir('narration')
    let target = join(dir, `${clean}.wav`)
    for (let i = 2; existsSync(target); i += 1) target = join(dir, `${clean} (${i}).wav`)
    writeFileSync(target, bytes)
    mainCount('narration.saved')
    mainLog('narration', 'info', '旁白录音已保存', { target, KB: Math.round(bytes.byteLength / 1024) })
    return { ok: true, path: target, message: '已保存' }
  } catch (error) {
    mainCount('narration.saveFailed')
    mainError('narration', '旁白录音写文件失败', error, { stem: clean, bytes: bytes.byteLength })
    return { ok: false, path: '', message: `录音写文件失败：${error instanceof Error ? error.message : String(error)}` }
  }
}
