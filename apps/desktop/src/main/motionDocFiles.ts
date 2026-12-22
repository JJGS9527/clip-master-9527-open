/**
 * 自定义动效 / 贴纸 / 效果文档（MotionDoc、EffectDoc）的落盘。
 *
 * 一份文档一个 `<id>.json`，按「存在哪」分两处（分类目录见 `shared/storage.ts`）：
 * - **工程缓存** `<工程目录>\缓存\动效|贴纸动画|自定义效果`：在动效设计窗口里存的、
 *   AI 在对话里造的，默认都在这里 —— 属于这个工程，清缓存会一起清掉；
 * - **资产** `<资产目录>\动效|贴纸动画|自定义效果`：用户点「保存为资产」之后复制过去，
 *   所有工程都能用，软件里删不掉。
 *
 * 读的时候两处合并，**同 id 资产优先**。
 *
 * ## 为什么一个文档一个文件，而不是一张大表
 *
 * - 用户可以直接把某个 json 发给别人，对方丢进目录就能用 —— 素材互传是这类东西的常见需求
 * - 某一份被手改坏了，只影响它自己；换成一张大表的话，一个语法错会让全部自制资产消失
 * - 删除就是删文件，不需要读改写整张表（那期间断电会丢别的文档）
 *
 * ## 校验在哪
 *
 * **不在这里。** 主进程不认识 MotionDoc 的 schema（zod 校验在 preview-engine 里，
 * 那是渲染进程的包）。这里只保证「是合法 JSON」并把文件名限制成安全字符，
 * 内容层面的校验由渲染进程装载时统一做（`loadMotionDocs` 会逐条校验、坏的隔离）。
 */

import { existsSync } from 'node:fs'
import { copyFile, mkdir, readFile, readdir, unlink, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { docCategoryOfKind, type DocCategory } from '../shared/storage'
import { mainCount, mainCounterOf, mainError, mainLog, registerDiagnosticsSection } from './fileLog'
import { assetDir, docDirs, projectCacheDir, storageReady } from './storage'

export type MotionDocScope = 'asset' | 'cache'

export type MotionDocFile = {
  id: string
  json: string
  scope: MotionDocScope
  category: DocCategory
  path: string
}

export type MotionDocWriteResult = {
  ok: boolean
  message: string
  scope?: MotionDocScope
  path?: string
  /** noOverwrite 模式下撞上已有文档 */
  exists?: boolean
}

export type MotionDocSaveOptions = {
  /** 存到哪：cache（默认）= 当前工程缓存；asset = 资产目录 */
  scope?: MotionDocScope
  /** 不传就按文档的 kind 推 */
  category?: DocCategory
  /** true = 这个 id 已经有文档时拒绝写入（「另存为新的」用，防止覆盖） */
  noOverwrite?: boolean
}

const DOC_CATEGORIES: DocCategory[] = ['motion', 'sticker', 'effect']

/** 单份文档的字符上限。正常的几千字符，这个量级只可能是写出问题了。 */
const MAX_DOC_CHARS = 200_000

/**
 * 文件名安全化。
 *
 * id 来自渲染进程，最终会拼进文件路径 —— 不过滤的话 `../../foo` 就能写到目录外面去。
 * 只放行字母数字和横线下划线，其余一概拒绝（而不是替换：替换会让两个不同的 id
 * 映射到同一个文件，后存的那个静默覆盖前一个）。
 */
function safeId(id: string): string | null {
  if (!id || id.length > 120) return null
  return /^[A-Za-z0-9_-]+$/.test(id) ? id : null
}

/** 这个 id 现在存在哪些位置（可能同时在缓存和资产里）。 */
function locate(id: string): Array<{ scope: MotionDocScope; category: DocCategory; path: string }> {
  const out: Array<{ scope: MotionDocScope; category: DocCategory; path: string }> = []
  for (const category of DOC_CATEGORIES) {
    for (const place of docDirs(category)) {
      const path = join(place.dir, `${id}.json`)
      if (existsSync(path)) out.push({ scope: place.scope, category, path })
    }
  }
  return out
}

/** 读出资产 + 当前工程缓存里的全部文档。坏掉的那份跳过并留痕，不影响其余。同 id 资产优先。 */
export async function listMotionDocs(): Promise<MotionDocFile[]> {
  // 升级后第一次启动要先把旧版动效复制进资产目录，不等的话这一次会漏掉它们
  await storageReady()
  const byId = new Map<string, MotionDocFile>()
  let broken = 0
  for (const category of DOC_CATEGORIES) {
    for (const place of docDirs(category)) {
      if (!existsSync(place.dir)) continue
      let names: string[] = []
      try {
        names = await readdir(place.dir)
      } catch (error) {
        mainError('motionDocs', '读不出自定义文档目录，跳过', error, { dir: place.dir })
        mainCount('motionDocs.listFailed')
        continue
      }
      for (const name of names) {
        if (!name.endsWith('.json')) continue
        const path = join(place.dir, name)
        const id = name.slice(0, -'.json'.length)
        try {
          const json = await readFile(path, 'utf8')
          // 这里只确认是合法 JSON；schema 校验留给渲染进程（见文件头注释）
          JSON.parse(json)
          const existing = byId.get(id)
          // 资产优先：资产目录先遍历，缓存里的同 id 不覆盖它
          if (existing && existing.scope === 'asset') continue
          byId.set(id, { id, json, scope: place.scope, category, path })
        } catch (error) {
          broken += 1
          mainError('motionDocs', `这份自定义文档读不出来，已跳过：${name}`, error, { path })
          mainCount('motionDocs.readFailed')
        }
      }
    }
  }
  const out = [...byId.values()]
  mainLog('motionDocs', 'info', '已读出自定义文档', {
    数量: out.length,
    资产: out.filter((item) => item.scope === 'asset').length,
    工程缓存: out.filter((item) => item.scope === 'cache').length,
    损坏跳过: broken
  })
  return out
}

/**
 * 写入一份文档。
 *
 * - 默认写进当前工程缓存；`scope:'asset'` 写进资产目录（更新一份已有的资产文档也走这里）
 * - 同 id 在**同一位置的其它分类**里有旧文件（kind 改了）：缓存里的删掉，资产里的保留并拒绝换分类
 *   —— 资产只能手动删，所以资产文档的分类在软件里不能改，要改请「另存为新的」
 */
export async function saveMotionDoc(
  id: string,
  json: string,
  options: MotionDocSaveOptions = {}
): Promise<MotionDocWriteResult> {
  const clean = safeId(id)
  if (!clean) {
    mainLog('motionDocs', 'warn', 'id 含不允许的字符，拒绝写入', { id })
    mainCount('motionDocs.badId')
    return { ok: false, message: `id「${id}」只能用字母、数字、短横线和下划线` }
  }
  if (json.length > MAX_DOC_CHARS) {
    mainLog('motionDocs', 'warn', '文档过大，拒绝写入', { id: clean, 字数: json.length, 上限: MAX_DOC_CHARS })
    return { ok: false, message: `文档太大（${json.length} 字，上限 ${MAX_DOC_CHARS}）` }
  }
  let kind: unknown
  try {
    kind = (JSON.parse(json) as { kind?: unknown }).kind
  } catch (error) {
    return { ok: false, message: `不是合法 JSON：${error instanceof Error ? error.message : String(error)}` }
  }
  const scope: MotionDocScope = options.scope === 'asset' ? 'asset' : 'cache'
  const category = options.category ?? docCategoryOfKind(kind)
  const existing = locate(clean)
  if (options.noOverwrite && existing.length) {
    return { ok: false, exists: true, message: `id「${clean}」已经有一份文档了` }
  }
  const sameScopeOther = existing.filter((item) => item.scope === scope && item.category !== category)
  if (scope === 'asset' && sameScopeOther.length) {
    return {
      ok: false,
      message: '这份资产原来存在另一个分类里。资产不能在软件里挪动或删除，想换分类请「另存为新的」'
    }
  }
  try {
    const dir = scope === 'asset' ? assetDir(category) : projectCacheDir(category)
    if (!existsSync(dir)) await mkdir(dir, { recursive: true })
    const path = join(dir, `${clean}.json`)
    await writeFile(path, json, 'utf8')
    // kind 改了：缓存里其它分类的旧文件删掉，否则下次装载会读到两份同 id 的文档
    for (const stale of sameScopeOther) {
      await unlink(stale.path).catch(() => undefined)
    }
    mainLog('motionDocs', 'info', '已保存自定义文档', { id: clean, 位置: scope, 分类: category, 字数: json.length })
    mainCount('motionDocs.saved')
    return { ok: true, scope, path, message: `已保存 ${clean}.json` }
  } catch (error) {
    // 写失败必须抛回界面。静默失败的后果是用户以为存好了，重启后发现白做
    mainError('motionDocs', '保存自定义文档失败', error, { id: clean, 位置: scope })
    mainCount('motionDocs.saveFailed')
    return { ok: false, message: error instanceof Error ? error.message : '写文件失败' }
  }
}

/**
 * 删掉一份文档 —— **只删工程缓存里的**。
 *
 * 资产里有同 id 的就拒绝：资产不能在软件内删除，只能去资产目录手动删。
 */
export async function deleteMotionDoc(id: string): Promise<MotionDocWriteResult> {
  const clean = safeId(id)
  if (!clean) return { ok: false, message: `id「${id}」不合法` }
  const places = locate(clean)
  if (places.some((item) => item.scope === 'asset')) {
    mainLog('motionDocs', 'warn', '拒绝删除资产文档', { id: clean })
    return { ok: false, scope: 'asset', message: '这是资产，软件里不能删除。要删请到资产目录里手动删除这个 json' }
  }
  const cached = places.filter((item) => item.scope === 'cache')
  if (!cached.length) return { ok: true, message: '文件不存在' }
  try {
    for (const item of cached) await unlink(item.path)
    mainLog('motionDocs', 'info', '已删除工程缓存里的自定义文档', { id: clean })
    mainCount('motionDocs.deleted')
    return { ok: true, scope: 'cache', message: `已删除 ${clean}.json` }
  } catch (error) {
    mainError('motionDocs', '删除自定义文档失败', error, { id: clean })
    mainCount('motionDocs.deleteFailed')
    return { ok: false, message: error instanceof Error ? error.message : '删文件失败' }
  }
}

/** 把工程缓存里的一份文档保存为资产（复制到资产目录，缓存里那份删掉，免得同 id 两份）。 */
export async function saveMotionDocAsAsset(id: string): Promise<MotionDocWriteResult> {
  const clean = safeId(id)
  if (!clean) return { ok: false, message: `id「${id}」不合法` }
  const places = locate(clean)
  if (places.some((item) => item.scope === 'asset')) return { ok: true, scope: 'asset', message: '已经是资产' }
  const cached = places.find((item) => item.scope === 'cache')
  if (!cached) return { ok: false, message: '找不到这份文档（可能已被清理）' }
  try {
    const target = join(assetDir(cached.category), `${clean}.json`)
    await copyFile(cached.path, target)
    await unlink(cached.path).catch(() => undefined)
    mainLog('motionDocs', 'info', '自定义文档已保存为资产', { id: clean, 分类: cached.category, 资产: target })
    mainCount('motionDocs.toAsset')
    return { ok: true, scope: 'asset', path: target, message: '已保存为资产' }
  } catch (error) {
    mainError('motionDocs', '保存为资产失败', error, { id: clean })
    return { ok: false, message: error instanceof Error ? error.message : '复制失败' }
  }
}

/** 动效资产目录，给「在文件管理器里打开」用。 */
export function motionDocsDir(): string {
  return assetDir('motion')
}

registerDiagnosticsSection('自定义动效', () =>
  [
    ...DOC_CATEGORIES.flatMap((category) => docDirs(category).map((place) => `${category}/${place.scope}：${place.dir}`)),
    `已保存：${mainCounterOf('motionDocs.saved')}`,
    `保存失败：${mainCounterOf('motionDocs.saveFailed')}`,
    `读取失败：${mainCounterOf('motionDocs.readFailed')}`,
    `已删除：${mainCounterOf('motionDocs.deleted')}`,
    `转为资产：${mainCounterOf('motionDocs.toAsset')}`
  ].join('\n')
)
