/**
 * 手绘动画文档的落盘（「手绘动画」窗口存的逐帧动画）。
 *
 * 和自定义动效同一套口径（见 motionDocFiles.ts）：一份一个 `<id>.json`，
 * 默认存**工程缓存** `<工程目录>\缓存\手绘动画`，点「存为资产」后放进 `<资产目录>\手绘动画`（所有工程通用、软件里删不掉）；
 * 读的时候两处合并，同 id 资产优先。
 *
 * 和动效不同的是体积：一张画几十笔、一笔几十个点，几十张画下来就是几 MB，所以上限放宽到 80 MB。
 * 内容校验在渲染进程（preview-engine 的 parseAnimDoc），这里只确认是合法 JSON、文件名安全。
 */

import { existsSync } from 'node:fs'
import { copyFile, mkdir, readFile, readdir, rename, unlink, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { mainCount, mainCounterOf, mainError, mainLog, registerDiagnosticsSection } from './fileLog'
import { assetDir, docDirs, projectCacheDir, storageReady } from './storage'

export type AnimDocScope = 'asset' | 'cache'

export type AnimDocFile = { id: string; json: string; scope: AnimDocScope; path: string }

export type AnimDocWriteResult = { ok: boolean; message: string; scope?: AnimDocScope; path?: string; exists?: boolean }

const MAX_DOC_CHARS = 80_000_000

function safeId(id: string): string | null {
  if (!id || id.length > 120) return null
  return /^[A-Za-z0-9_-]+$/.test(id) ? id : null
}

function locate(id: string): Array<{ scope: AnimDocScope; path: string }> {
  const out: Array<{ scope: AnimDocScope; path: string }> = []
  for (const place of docDirs('handAnim')) {
    const path = join(place.dir, `${id}.json`)
    if (existsSync(path)) out.push({ scope: place.scope, path })
  }
  return out
}

export async function listAnimDocs(): Promise<AnimDocFile[]> {
  await storageReady()
  const byId = new Map<string, AnimDocFile>()
  let broken = 0
  for (const place of docDirs('handAnim')) {
    if (!existsSync(place.dir)) continue
    let names: string[] = []
    try {
      names = await readdir(place.dir)
    } catch (error) {
      mainError('animDocs', '读不出手绘动画目录，跳过', error, { dir: place.dir })
      continue
    }
    for (const name of names) {
      if (!name.endsWith('.json')) continue
      const id = name.slice(0, -'.json'.length)
      if (!safeId(id)) continue
      const path = join(place.dir, name)
      try {
        const json = await readFile(path, 'utf8')
        JSON.parse(json)
        const existing = byId.get(id)
        if (existing && existing.scope === 'asset') continue
        byId.set(id, { id, json, scope: place.scope, path })
      } catch (error) {
        broken += 1
        mainError('animDocs', `这份手绘动画读不出来，已跳过：${name}`, error, { path })
        mainCount('animDocs.readFailed')
      }
    }
  }
  const out = [...byId.values()]
  mainLog('animDocs', 'info', '已读出手绘动画', { 数量: out.length, 资产: out.filter((item) => item.scope === 'asset').length, 损坏跳过: broken })
  return out
}

export async function saveAnimDoc(
  id: string,
  json: string,
  options: { scope?: AnimDocScope; noOverwrite?: boolean } = {}
): Promise<AnimDocWriteResult> {
  const clean = safeId(id)
  if (!clean) return { ok: false, message: `id「${id}」只能用字母、数字、短横线和下划线` }
  if (json.length > MAX_DOC_CHARS) return { ok: false, message: `动画太大（${json.length} 字，上限 ${MAX_DOC_CHARS}）` }
  try {
    JSON.parse(json)
  } catch (error) {
    return { ok: false, message: `不是合法 JSON：${error instanceof Error ? error.message : String(error)}` }
  }
  const existing = locate(clean)
  if (options.noOverwrite && existing.length) return { ok: false, exists: true, message: `id「${clean}」已经有一份动画了` }
  // 已经是资产的那份，更新时继续写资产（不悄悄在缓存里另起一份同 id）
  const scope: AnimDocScope = options.scope === 'asset' || existing.some((item) => item.scope === 'asset') ? 'asset' : 'cache'
  try {
    const dir = scope === 'asset' ? assetDir('handAnim') : projectCacheDir('handAnim')
    if (!existsSync(dir)) await mkdir(dir, { recursive: true })
    const path = join(dir, `${clean}.json`)
    // 先写临时文件再改名：几 MB 的文件写到一半断电，不能把原来那份也弄坏
    const tmp = `${path}.tmp`
    await writeFile(tmp, json, 'utf8')
    await rename(tmp, path)
    mainLog('animDocs', 'info', '已保存手绘动画', { id: clean, 位置: scope, 字数: json.length })
    mainCount('animDocs.saved')
    return { ok: true, scope, path, message: `已保存 ${clean}.json` }
  } catch (error) {
    mainError('animDocs', '保存手绘动画失败', error, { id: clean, 位置: scope })
    mainCount('animDocs.saveFailed')
    return { ok: false, message: error instanceof Error ? error.message : '写文件失败' }
  }
}

/** 只删工程缓存里的；资产在软件里删不掉 */
export async function deleteAnimDoc(id: string): Promise<AnimDocWriteResult> {
  const clean = safeId(id)
  if (!clean) return { ok: false, message: `id「${id}」不合法` }
  const places = locate(clean)
  if (places.some((item) => item.scope === 'asset')) {
    return { ok: false, scope: 'asset', message: '这是资产，软件里不能删除。要删请到资产目录「手绘动画」里手动删除这个 json' }
  }
  try {
    for (const item of places) await unlink(item.path)
    mainCount('animDocs.deleted')
    return { ok: true, scope: 'cache', message: places.length ? `已删除 ${clean}.json` : '文件不存在' }
  } catch (error) {
    mainError('animDocs', '删除手绘动画失败', error, { id: clean })
    return { ok: false, message: error instanceof Error ? error.message : '删文件失败' }
  }
}

/** 工程缓存里的一份存为资产（复制过去，缓存里那份删掉，免得同 id 两份） */
export async function saveAnimDocAsAsset(id: string): Promise<AnimDocWriteResult> {
  const clean = safeId(id)
  if (!clean) return { ok: false, message: `id「${id}」不合法` }
  const places = locate(clean)
  if (places.some((item) => item.scope === 'asset')) return { ok: true, scope: 'asset', message: '已经是资产' }
  const cached = places.find((item) => item.scope === 'cache')
  if (!cached) return { ok: false, message: '找不到这份动画（可能还没保存，或已被清理）' }
  try {
    const target = join(assetDir('handAnim'), `${clean}.json`)
    await copyFile(cached.path, target)
    await unlink(cached.path).catch(() => undefined)
    mainCount('animDocs.toAsset')
    return { ok: true, scope: 'asset', path: target, message: '已存为资产' }
  } catch (error) {
    mainError('animDocs', '存为资产失败', error, { id: clean })
    return { ok: false, message: error instanceof Error ? error.message : '复制失败' }
  }
}

registerDiagnosticsSection('手绘动画', () =>
  [
    ...docDirs('handAnim').map((place) => `${place.scope}：${place.dir}`),
    `已保存：${mainCounterOf('animDocs.saved')}`,
    `保存失败：${mainCounterOf('animDocs.saveFailed')}`,
    `读取失败：${mainCounterOf('animDocs.readFailed')}`,
    `转为资产：${mainCounterOf('animDocs.toAsset')}`
  ].join('\n')
)
