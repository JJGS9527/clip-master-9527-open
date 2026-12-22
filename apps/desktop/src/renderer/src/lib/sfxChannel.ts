/**
 * 音效渠道路由（渠道定义见 shared/sfxChannel.ts，设置项是 settingsStore 的 ai.sfxChannel）。
 *
 * AI 的 list_sfx / add_sfx（所有剪辑风格都经 add_sfx 放音效）、动效 / 贴纸 / MG 场景自带的音效（mgSound.ts 的 resolveSfx）
 * 都先经过这里的 routeSfx：
 * - 选的是「自研音效 + 音色音效」：内置 / 我的音效 / 文件型照原样放，外部资产（ext:）和无版权音效（free:）拒掉；
 * - 选的是外部资产或无版权音效：内置 id（whoosh / pop …）按用途类别换成这个渠道里同类的文件
 *   （同一个 id 总换成同一个文件），这个渠道没有这一类就报缺口，**不去别的渠道拿**。
 * 用户在音效面板里手动拖放的不经过这里，不受影响。
 */
import { useSettings } from '../store/settingsStore'
import {
  SFX_CHANNEL_LABEL,
  SFX_ROLES,
  builtinRoleOfId,
  builtinVariantWords,
  requiresSfxVariant,
  sfxLengthOf,
  sfxRoleLabel,
  type SfxChannel,
  type SfxLength,
  type SfxRole
} from '../../../shared/sfxChannel'
import type { ExternalAssetFile, ExternalAssetListing } from '../../../shared/externalAssets'
import { SFX_PRESET_CATEGORIES } from './sfx/presets'
import { hashString } from './sfx/rng'
import { freeFileEntry, freeSfxNow, loadFreeSfx, onFreeSfxChange } from './freeSfx'
import { EXTERNAL_SFX_PREFIX } from './externalSfx'
import type { SfxEntry, SfxItem } from './sfxCatalog'
import { FREE_SFX_PREFIX, type FreeSfxListing } from '../../../shared/freeSfx'

export type FileChannel = Exclude<SfxChannel, 'builtin'>

export type ChannelFile = {
  /** `free:<rel>` / `ext:<rel>` */
  id: string
  rel: string
  path: string
  /** 文件自带的名称标签，没有就是去掉扩展名的文件名 */
  name: string
  description: string
  /** 所在文件夹（无版权音效 = 分类文件夹名；外部资产 = 「音效」下面的子文件夹，用 › 连） */
  folder: string
  roles: SfxRole[]
  entry: SfxEntry
}

type ChannelCache = {
  files: ChannelFile[]
  byRole: Map<SfxRole, ChannelFile[]>
  dir: string
  error?: string
}

const caches: Partial<Record<FileChannel, ChannelCache>> = {}
const inflight: Partial<Record<FileChannel, Promise<ChannelFile[]>>> = {}
const listeners = new Set<() => void>()

function emit(): void {
  for (const listener of listeners) listener()
}

/** 当前设置里选的渠道 */
export function currentSfxChannel(): SfxChannel {
  return useSettings.getState().ai.sfxChannel
}

function stemOf(name: string): string {
  return name.replace(/\.[^.]+$/, '')
}

function buildCache(files: ChannelFile[], dir: string, error?: string): ChannelCache {
  const sorted = [...files].sort((a, b) => a.rel.localeCompare(b.rel))
  const byRole = new Map<SfxRole, ChannelFile[]>()
  for (const file of sorted) {
    for (const role of file.roles) {
      const list = byRole.get(role) ?? []
      list.push(file)
      byRole.set(role, list)
    }
  }
  return { files: sorted, byRole, dir, ...(error ? { error } : {}) }
}

function freeCache(listing: FreeSfxListing): ChannelCache {
  const files = listing.files.map((file): ChannelFile => {
    const entry = freeFileEntry(file)
    const role = SFX_ROLES.find((item) => item.label === file.category)?.id
    return {
      id: file.id,
      rel: file.rel,
      path: file.path,
      name: entry.name,
      description: file.description ?? '',
      folder: file.category,
      roles: role ? [role] : [],
      entry
    }
  })
  return buildCache(files, listing.dir, listing.error)
}

/** 一个关键词对不对得上：中文按包含；英文按整词（允许复数），免得 hit 对上 white、rise 对上 surprise */
function wordHit(hay: string, word: string): boolean {
  if (!/^[a-z0-9-]+$/.test(word)) return hay.includes(word)
  return new RegExp(`(^|[^a-z])${word.replace(/-/g, '\\-')}(s|es)?([^a-z]|$)`).test(hay)
}

/**
 * 外部资产文件按关键词判的类别：从最具体的一层往外找，哪一层对上了就只用那一层 ——
 * 先看文件名 + 文件里的名称 / 描述，再看最里层文件夹，再往外。
 * 例如 `转场音效/上升铺垫/刮擦-4.wav` 算「上升铺垫」，不会因为外层的「转场音效」也算成转场嗖声。
 */
function keywordRoles(file: ExternalAssetFile): SfxRole[] {
  const parts = file.rel.split('/')
  const levels = [`${stemOf(parts[parts.length - 1] ?? '')} ${file.title ?? ''} ${file.description ?? ''}`, ...parts.slice(0, -1).reverse()]
  for (const level of levels) {
    const hay = level.toLowerCase()
    const roles = SFX_ROLES.filter((role) => role.words.some((word) => wordHit(hay, word))).map((role) => role.id)
    if (roles.length) return roles
  }
  return []
}

/** 听音模型（CLAP）给外部资产文件排的类别（小写路径 → 按相似度降序），由 lib/sfxClap.ts 补索引后交过来 */
type ClapRanked = ReadonlyArray<{ role: SfxRole; score: number }>
let externalClap = new Map<string, ClapRanked>()
let externalClapSig = ''
/** 最近一次的外部资产清单：CLAP 结果换了就用它重建缓存 */
let lastExternalListing: ExternalAssetListing | null = null

const clapKey = (path: string): string => path.replace(/\//g, '\\').toLowerCase()

function clapTop3(file: ExternalAssetFile): SfxRole[] {
  return (externalClap.get(clapKey(file.path)) ?? []).slice(0, 3).map((item) => item.role)
}

/**
 * 外部资产文件的类别。有 CLAP 结果时：关键词判得出，就取 CLAP 前 3 类和关键词结果的交集里 CLAP 分最高的那类，交集为空照关键词；
 * 关键词判不出（文件名、标签、文件夹名都对不上）才用 CLAP 第 1 类。没有 CLAP 结果（没装模型 / 还没建到索引）时只用关键词。
 * 理由：评测里 CLAP 单独归类只有 45%（前 3 含正确的 75%）；文件名 / 文件夹名写清楚时关键词更准，乱起名时关键词判不出。
 * 原先「交集为空用 CLAP 第 1 类」在文件夹名明确的测试组里把对的 11/13 降到 3/13（ext-classify-compare.md，12-01），所以改成交集为空照关键词。
 */
function externalRoles(file: ExternalAssetFile): SfxRole[] {
  const top3 = clapTop3(file)
  const keyword = keywordRoles(file)
  if (!top3.length) return keyword
  if (!keyword.length) return [top3[0]]
  const both = top3.find((role) => keyword.includes(role))
  return both ? [both] : keyword
}

/** 换上 CLAP 的归类结果（键是小写路径）；内容变了才用最近一次的清单重建外部资产缓存。传空 Map = 退回关键词 */
export function setExternalClapRoles(map: Map<string, ClapRanked>): void {
  const next = new Map<string, ClapRanked>()
  for (const [path, ranked] of map) next.set(clapKey(path), ranked)
  const sig = JSON.stringify([...next].map(([path, ranked]) => [path, ranked.slice(0, 3).map((item) => item.role)]).sort())
  if (sig === externalClapSig) return
  externalClap = next
  externalClapSig = sig
  if (lastExternalListing && caches.external) setCache('external', externalCache(lastExternalListing))
}

/** 自检 / 对比表用：最近一次外部资产清单里每个文件的关键词结果、CLAP 前 3、最终类别 */
export function externalRoleDebug(): Array<{ rel: string; path: string; keyword: SfxRole[]; clapTop3: SfxRole[]; final: SfxRole[] }> {
  if (!lastExternalListing) return []
  return externalFilesOf(lastExternalListing).map((file) => ({
    rel: file.rel,
    path: file.path,
    keyword: keywordRoles(file),
    clapTop3: clapTop3(file),
    final: externalRoles(file)
  }))
}

function externalFilesOf(listing: ExternalAssetListing): ExternalAssetFile[] {
  return [...listing.loose, ...listing.groups.flatMap((group) => [...group.files, ...group.subs.flatMap((sub) => sub.files)])]
}

function externalCache(listing: ExternalAssetListing): ChannelCache {
  lastExternalListing = listing
  const all = [...listing.loose, ...listing.groups.flatMap((group) => [...group.files, ...group.subs.flatMap((sub) => sub.files)])]
  const files = all.map((file): ChannelFile => {
    const id = `${EXTERNAL_SFX_PREFIX}${file.rel}`
    const name = file.title || stemOf(file.name)
    const entry: SfxEntry = {
      kind: 'file',
      id,
      name,
      item: {
        id,
        name,
        path: file.path,
        durationSec: 0,
        prompt: file.description ?? '',
        negativePrompt: '',
        modelId: '',
        family: 'external',
        seed: 0,
        steps: 0,
        guidance: 0,
        createdAt: new Date(file.mtimeMs || Date.now()).toISOString()
      }
    }
    return {
      id,
      rel: file.rel,
      path: file.path,
      name,
      description: file.description ?? '',
      folder: file.rel.split('/').slice(1, -1).join(' › ') || '未分类',
      roles: externalRoles(file),
      entry
    }
  })
  return buildCache(files, listing.dir, listing.error)
}

function cacheSignature(cache: ChannelCache | undefined): string {
  if (!cache) return ''
  return JSON.stringify([cache.dir, cache.error ?? '', cache.files.map((file) => [file.id, file.path, file.name, file.description, file.roles])])
}

/** 换上新清单；内容和原来一样就不通知（外部资产页每次切回程序都会重读，免得动效音效白白重合成） */
function setCache(channel: FileChannel, cache: ChannelCache): void {
  const changed = cacheSignature(caches[channel]) !== cacheSignature(cache)
  caches[channel] = cache
  if (changed) emit()
}

/**
 * 外部资产面板重读了「音效」页（改过标签、放了新文件、切回程序）：用这份清单直接重建外部资产渠道的缓存。
 * 和 ensureChannelFiles 读的是同一个 externalAssetsList('音效')。
 */
export function refreshExternalChannel(listing: ExternalAssetListing): void {
  setCache('external', externalCache(listing))
}

/** 读好这个渠道的文件清单（builtin 没有文件，返回空）；force = 不用缓存重读 */
export function ensureChannelFiles(channel: SfxChannel, force = false): Promise<ChannelFile[]> {
  if (channel === 'builtin') return Promise.resolve([])
  const hit = caches[channel]
  if (hit && !force) return Promise.resolve(hit.files)
  const running = inflight[channel]
  if (running) return running
  const job = (async (): Promise<ChannelFile[]> => {
    let cache: ChannelCache
    try {
      cache = channel === 'free' ? freeCache(await loadFreeSfx(force)) : externalCache(await window.desktop.externalAssetsList('音效'))
    } catch (error) {
      cache = buildCache([], '', error instanceof Error ? error.message : String(error))
    }
    setCache(channel, cache)
    return cache.files
  })().finally(() => {
    delete inflight[channel]
  })
  inflight[channel] = job
  return job
}

/** 已读好的文件清单（还没读好是空数组） */
export function channelFilesNow(channel: SfxChannel): ChannelFile[] {
  return channel === 'builtin' ? [] : caches[channel]?.files ?? []
}

export function channelFilesReady(channel: SfxChannel): boolean {
  return channel === 'builtin' || Boolean(caches[channel])
}

/** 读清单时的错误（找不到文件夹之类） */
export function channelError(channel: SfxChannel): string | undefined {
  return channel === 'builtin' ? undefined : caches[channel]?.error
}

/** 这个渠道一个文件都没有的类别（builtin 不缺） */
export function channelMissingRoles(channel: SfxChannel): SfxRole[] {
  if (channel === 'builtin') return []
  const cache = caches[channel]
  return SFX_ROLES.filter((role) => !cache?.byRole.get(role.id)?.length).map((role) => role.id)
}

/**
 * 这个渠道里算作这一类的文件（routeSfx 挑的就是这一份；还没读好 / builtin 是空数组）。
 * lengthId：给了（空串 = 只按类别）就再按「这个音效点该有多长」（shared/sfxChannel.ts 的 sfxLengthOf）筛一遍，
 * 不给就是这一类全部（音效面板按类别列文件时用）。
 */
export function channelRoleFiles(channel: SfxChannel, role: SfxRole, preferredId?: string, lengthId?: string): ChannelFile[] {
  const files = channel === 'builtin' ? [] : caches[channel]?.byRole.get(role) ?? []
  const words = preferredId ? builtinVariantWords(preferredId) : []
  let pool = files
  if (words.length) {
    const matches = files.filter((file) => words.some((word) => `${file.rel} ${file.name}`.toLowerCase().includes(word)))
    pool = matches.length || (preferredId && requiresSfxVariant(preferredId)) ? matches : files
  }
  return lengthId === undefined ? pool : fitLength(pool, sfxLengthOf(lengthId, role))
}

/** 文件时长（秒）；不知道（外部资产文件没探过时长）是 0 */
const durationOf = (file: ChannelFile): number => (file.entry.kind === 'file' ? Number(file.entry.item.durationSec) || 0 : 0)

/**
 * 按长度筛：先要 min–max 之内的，没有就要不超过 cap 的，还没有就原样（宁可放一个长的再剪短，也不报缺）。
 * 时长不知道的文件留着（放上去以后 add_sfx 会按 cap 剪）。
 */
function fitLength(pool: ChannelFile[], len: SfxLength | null): ChannelFile[] {
  if (!len || len.max <= 0 || pool.length < 2) return pool
  const fit = pool.filter((file) => {
    const d = durationOf(file)
    return d <= 0 || (d >= len.min && d <= len.max)
  })
  if (fit.length) return fit
  const short = pool.filter((file) => durationOf(file) <= len.cap)
  return short.length ? short : pool
}

/** 渠道换了、或渠道清单重读了就通知（返回取消订阅） */
export function onSfxChannelChange(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/**
 * App 启动时调一次：先读当前渠道的清单；设置里换了渠道就读新渠道并通知；
 * 无版权音效清单重读了（改过标签）就重建缓存并通知。返回清理函数。
 */
export function installSfxChannelWatch(): () => void {
  void ensureChannelFiles(currentSfxChannel())
  const offSettings = useSettings.subscribe((state, prev) => {
    if (state.ai.sfxChannel === prev.ai.sfxChannel) return
    emit()
    void ensureChannelFiles(state.ai.sfxChannel)
  })
  const offFree = onFreeSfxChange(() => {
    const listing = freeSfxNow()
    if (!listing) return
    caches.free = freeCache(listing)
    emit()
  })
  // 外部资产「音效」文件夹的后台文件监视（main/externalAssets.ts）：补了 / 删了 / 改了文件就重读；
  // 选的是外部资产渠道才马上读，否则只把旧缓存作废，换到这个渠道时再读
  const offExternal =
    window.desktop.onExternalSfxChanged?.(() => {
      if (currentSfxChannel() === 'external') void ensureChannelFiles('external', true)
      else delete caches.external
    }) ?? (() => undefined)
  return () => {
    offSettings()
    offFree()
    offExternal()
  }
}

/** 内置 / 我的音效 → 用途类别（null = 外部资产 / 无版权音效渠道没有这一类） */
export function builtinRoleOf(item: SfxItem): SfxRole | null {
  return builtinRoleOfId(item.id, item.category)
}

export { builtinRoleOfId }

export type SfxRoute =
  | { entry: SfxEntry }
  | { missing: { role: SfxRole | null; label: string; wanted: string } }
  | { foreign: SfxChannel }
  | { pending: true }

/** 这条音效属于哪个渠道 */
export function entryChannel(entry: SfxEntry): SfxChannel {
  if (entry.id.startsWith(EXTERNAL_SFX_PREFIX)) return 'external'
  if (entry.id.startsWith(FREE_SFX_PREFIX)) return 'free'
  return 'builtin'
}

/** 一条音效按选中的渠道走：原样放行 / 换成本渠道同类文件 / 缺这一类 / 属于别的渠道 / 渠道清单还没读好 */
export function routeSfx(entry: SfxEntry, channel: SfxChannel): SfxRoute {
  const owner = entryChannel(entry)
  if (owner !== 'builtin') return owner === channel ? { entry } : { foreign: owner }
  if (channel === 'builtin') return { entry }
  // AI 生成 / SoundFont 渲出的文件（csfx-）是渠道一自己的文件，没法按类别换
  if (entry.kind === 'file') return { foreign: 'builtin' }
  const cache = caches[channel]
  if (!cache) return { pending: true }
  const role = builtinRoleOf(entry.item)
  if (!role) {
    const category = SFX_PRESET_CATEGORIES.find((item) => item.id === entry.item.category)?.label ?? entry.item.category
    return { missing: { role: null, label: category, wanted: entry.id } }
  }
  // 按这个音效点该有多长挑（「轻柔短转场」8 秒、「电子数据流」7 秒这种不会再被当成一下轻嗖声 / 数据音，2026-12-11）
  const pool = channelRoleFiles(channel, role, entry.id, entry.id)
  if (!pool.length) return { missing: { role, label: sfxRoleLabel(role), wanted: entry.id } }
  return { entry: pool[hashString(entry.id) % pool.length].entry }
}

// ── 缺口收集：一次最外层的 AI 工具调用（含它里面嵌套调的 add_sfx）缺了哪些类别 ──

/** ambiguous = 记这条时另一路（聊天 / MCP）的工具也在跑，分不清是哪一个的 */
export type SfxGap = { channel: SfxChannel; role: SfxRole | null; label: string; wanted: string; ambiguous?: boolean }

/**
 * 每一路调用来源（聊天 'agent' / MCP 'mcp' / …）各自一个收集范围：同一路里的嵌套调用并进外层，
 * 两路同时在跑时各收各的（原来是一个模块级计数，先结束的那个拿到空、后结束的把两边的缺口都拿走，12-01 改）。
 * 两路同时开着时记下的缺口两边都挂上并标 ambiguous，结果里说明「可能是另一个同时在跑的工具的」，不会悄悄挂错。
 */
type GapScope = { depth: number; gaps: SfxGap[] }
const gapScopes = new Map<string, GapScope>()

export function beginSfxGapScope(source = 'agent'): void {
  const hit = gapScopes.get(source)
  if (hit) hit.depth += 1
  else gapScopes.set(source, { depth: 1, gaps: [] })
}

/** 和 beginSfxGapScope 配对；只有收这一路最外层时返回收集到的缺口，里层返回空 */
export function endSfxGapScope(source = 'agent'): SfxGap[] {
  const hit = gapScopes.get(source)
  if (!hit) return []
  hit.depth -= 1
  if (hit.depth > 0) return []
  gapScopes.delete(source)
  return hit.gaps
}

/** 记一条缺口（没开收集时不记） */
export function noteSfxGap(gap: SfxGap): void {
  if (!gapScopes.size) return
  const ambiguous = gapScopes.size > 1
  for (const scope of gapScopes.values()) scope.gaps.push(ambiguous ? { ...gap, ambiguous } : gap)
}

/** 缺口按类别 + 要的音效合并计数 */
export function summarizeSfxGaps(list: SfxGap[]): Array<{ 类别: string; 要的音效: string; 次数: number }> {
  const map = new Map<string, { 类别: string; 要的音效: string; 次数: number }>()
  for (const gap of list) {
    const key = `${gap.label}|${gap.wanted}`
    const hit = map.get(key)
    if (hit) hit.次数 += 1
    else map.set(key, { 类别: gap.label, 要的音效: gap.wanted, 次数: 1 })
  }
  return [...map.values()]
}

/** 「当前音效渠道「无版权音效」里缺：上升铺垫（riser ×2）…；没有从别的渠道补」 */
export function channelGapText(list: SfxGap[]): string {
  if (!list.length) return ''
  const channel = list[0].channel
  const byLabel = new Map<string, Map<string, number>>()
  for (const gap of list) {
    const ids = byLabel.get(gap.label) ?? new Map<string, number>()
    ids.set(gap.wanted, (ids.get(gap.wanted) ?? 0) + 1)
    byLabel.set(gap.label, ids)
  }
  const parts = [...byLabel].map(
    ([label, ids]) => `${label}（${[...ids].map(([id, n]) => (n > 1 ? `${id} ×${n}` : id)).join('、')}）`
  )
  return `当前音效渠道「${SFX_CHANNEL_LABEL[channel]}」里缺：${parts.join('、')}；没有从别的渠道补`
}
