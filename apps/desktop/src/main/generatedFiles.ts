import { existsSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { GeneratedCategory } from '../shared/storage'
import { mainCount, mainError, mainLog } from './fileLog'
import { adoptIntoCache, isAssetPath, isProjectCachePath, projectCacheDir } from './storage'

/**
 * 进了素材库的生成物，落到**当前工程缓存**的分类目录里（见 `main/storage.ts`）。
 *
 * 以前这里是 `userData\kb-generated`：一个不属于任何工程、又会被容量上限悄悄淘汰的目录。
 * 现在生成物默认跟着工程走，用户想长期留着就「保存为资产」，想腾空间就在设置里按分类清。
 */

/**
 * 把生成产物放进工程缓存，返回新路径。
 *
 * 已经在工程缓存或资产目录里的直接返回原路径（幂等：同一个文件重复入库不该攒出一串副本）。
 * 复制失败时**退回原路径**而不是报错——图还能用，这比让整个生成流程失败要好。
 */
export async function keepGeneratedAsset(
  sourcePath: string,
  category: GeneratedCategory = 'aiImage'
): Promise<{ ok: boolean; path: string; message: string }> {
  const source = (sourcePath ?? '').trim()
  if (!source || !existsSync(source)) {
    mainLog('generated', 'warn', '要另存的生成产物不存在', { source: source || '(空)' })
    return { ok: false, path: '', message: '生成的文件不存在' }
  }
  if (isProjectCachePath(source) || isAssetPath(source)) {
    return { ok: true, path: source, message: '已在工程缓存 / 资产目录' }
  }
  const target = await adoptIntoCache(source, category, { copy: true })
  if (target === source) {
    mainCount('generated.keepFailed')
    return { ok: false, path: source, message: '存进工程缓存失败，文件仍可用但可能被临时目录清理' }
  }
  mainCount('generated.kept')
  return { ok: true, path: target, message: '已存进工程缓存' }
}

/**
 * 把渲染进程合成好的音频字节写成文件，返回路径。
 *
 * 用在音效上：音效库是 WebAudio 的合成参数，没有音频文件，要上时间线就得先渲成 wav。
 * 渲染只能在渲染进程做（OfflineAudioContext 在主进程不存在），所以字节从那边传过来。
 *
 * `name` 由调用方给成稳定值（音效 id + 音量 + 变体），命中已有文件就直接复用：
 * 同一个音效在一条片子里会加十几次，每次都写一个新文件既浪费也让素材库变成一团。
 */
export function writeGeneratedAudio(
  name: string,
  bytes: Uint8Array,
  category: unknown = 'sfxRender'
): { ok: boolean; path: string; message: string; reused: boolean } {
  const safe = (name ?? '').trim().replace(/[^\w.-]/g, '_') || `audio-${Date.now()}`
  if (!bytes?.byteLength) {
    mainLog('generated', 'warn', '写音频：字节为空', { name: safe })
    return { ok: false, path: '', message: '音频数据为空', reused: false }
  }
  // 只认这三个分类：渲染进程传别的也只会落进「音效渲染」，不会写到任意目录
  const dir = projectCacheDir(category === 'pianoRoll' ? 'pianoRoll' : category === 'audioProcess' ? 'audioProcess' : 'sfxRender')
  const target = join(dir, `${safe}.wav`)
  // 同名且非空 → 复用。内容由 name 唯一决定，所以不需要比对字节。
  if (existsSync(target)) {
    try {
      if (statSync(target).size > 44) {
        mainLog('generated', 'debug', '复用已有音频文件', { target })
        return { ok: true, path: target, message: '复用已有文件', reused: true }
      }
    } catch {
      // 读不了属性就当不存在，往下重写
    }
  }
  try {
    writeFileSync(target, bytes)
    mainLog('generated', 'info', '已写入音频文件', {
      target,
      KB: Math.round(bytes.byteLength / 1024)
    })
    mainCount('generated.audioWritten')
    return { ok: true, path: target, message: '已写入', reused: false }
  } catch (error) {
    mainCount('generated.audioWriteFailed')
    mainError('generated', '写音频文件失败', error, { target, 字节: bytes.byteLength })
    return { ok: false, path: '', message: '写音频文件失败', reused: false }
  }
}
