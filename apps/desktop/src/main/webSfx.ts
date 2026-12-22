/**
 * 联网找音效（主进程）：搜 CC 授权的真实录音、下载到 web-media/audio、旁边写一份出处旁注。
 * 类型见 shared/webSfx.ts；落轨在渲染进程（lib/webSfxTools.ts → 我的音效 → placeSfx）。
 *
 * | 源 | 接口 | 备注 |
 * |---|---|---|
 * | Openverse | `api.openverse.org/v1/audio/` | 不要 key（匿名每秒 1 次、每页 20 条）；汇总了 Freesound、Jamendo、维基等，Freesound 的条目直接给 128k mp3 预览直链 |
 * | 维基共享资源 | MediaWiki API（`filetype:audio`） | 全是自由授权；Lingua Libre 的单词发音文件不是音效，过滤掉 |
 *
 * Freesound 自己的 API 要申请 key（没 key 拿不到搜索结果），所以经 Openverse 用它的库。
 * 两边都要能访问外网（国内一般要开代理）；连不上会如实报，模型可以改用内置合成音效（list_sfx）。
 */
import { createHash } from 'node:crypto'
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { httpGet, queryTerms, stripTags, type Rec } from './webMedia'
import { webMediaDir } from './paths'
import { mainLog } from './fileLog'
import type { WebMediaRights } from '../shared/webMedia'
import { sfxIsAmbient, sfxQueries } from '../shared/sfxLexicon'
import {
  WEB_SFX_SOURCE_LABEL,
  type WebSfxCandidate,
  type WebSfxFetchRequest,
  type WebSfxFetchResult,
  type WebSfxSearchRequest,
  type WebSfxSearchResult,
  type WebSfxSource
} from '../shared/webSfx'

const rec = (value: unknown): Rec => (value && typeof value === 'object' ? (value as Rec) : {})
const arr = (value: unknown): unknown[] => (Array.isArray(value) ? value : [])
const str = (value: unknown): string => (typeof value === 'string' ? value : typeof value === 'number' ? String(value) : '')
const numOr = (value: unknown): number | undefined => (typeof value === 'number' && Number.isFinite(value) ? value : undefined)

const UA_API = 'ClipMaster9527/1.0 (desktop video editor; sound effects search)'
/** 一条音效最大多少字节（音效都很短；超过多半是整首音乐或长录音） */
const MAX_SFX_BYTES = 30 * 1024 * 1024

async function getJson(url: string): Promise<{ ok: boolean; status: number; json: unknown; error: string }> {
  const out = await httpGet(url, { headers: { Accept: 'application/json', 'User-Agent': UA_API }, timeoutMs: 15_000 })
  if (!out.ok) return { ok: false, status: out.status, json: null, error: out.error }
  try {
    return { ok: true, status: out.status, json: JSON.parse(out.text), error: '' }
  } catch {
    return { ok: false, status: out.status, json: null, error: '返回的不是 JSON' }
  }
}

/** CC 协议代码 → 显示名 + 能不能放心用 */
function licenseOf(code: string, version = ''): { license: string; rights: WebMediaRights } {
  const c = code.toLowerCase().replace(/^cc[-\s]?/, '').trim()
  if (c === '0' || c === 'zero' || c === 'cc0' || c === 'pdm' || /public\s*domain|^pd/.test(c)) return { license: c === 'pdm' || /public|^pd/.test(c) ? '公有领域' : 'CC0（公有领域）', rights: 'free' }
  const name = `CC ${c.toUpperCase()}${version ? ` ${version}` : ''}`
  if (/nc|nd/.test(c)) return { license: name, rights: 'restricted' }
  if (/^by/.test(c)) return { license: name, rights: 'attribution' }
  return { license: code || '未知授权', rights: 'restricted' }
}

/** 搜到的候选留着，下载时按 id 取（最多 300 条） */
const cache = new Map<string, WebSfxCandidate>()
function remember(list: WebSfxCandidate[]): void {
  for (const item of list) {
    cache.delete(item.id)
    cache.set(item.id, item)
  }
  while (cache.size > 300) {
    const first = cache.keys().next().value
    if (first === undefined) break
    cache.delete(first)
  }
}

async function openverseAudio(query: string, count: number, commercial: boolean): Promise<WebSfxCandidate[]> {
  const base = `https://api.openverse.org/v1/audio/?q=${encodeURIComponent(query)}&page_size=20&mature=false${commercial ? '&license_type=commercial' : ''}`
  // 先只要「音效」类；这一类一条都没有（冷门词）再放开分类
  let out = await getJson(`${base}&category=sound_effect`)
  let list = out.ok ? arr(rec(out.json).results) : []
  if (out.ok && list.length === 0) {
    out = await getJson(base)
    list = out.ok ? arr(rec(out.json).results) : []
  }
  if (!out.ok) throw new Error(out.status === 429 ? '查得太快被限流了（匿名每秒 1 次），隔几秒再查' : out.error.slice(0, 100))
  // 单词发音不是音效（见 NOT_SFX）
  list = list.filter((raw) => !NOT_SFX.test(str(rec(raw).title)))
  return list.slice(0, Math.max(count * 2, 12)).map((raw): WebSfxCandidate => {
    const item = rec(raw)
    const { license, rights } = licenseOf(str(item.license), str(item.license_version))
    const durationMs = numOr(item.duration)
    return {
      id: `openverse:${str(item.id)}`,
      source: 'openverse',
      provider: str(item.provider) || str(item.source) || undefined,
      title: str(item.title) || query,
      url: str(item.url),
      pageUrl: str(item.foreign_landing_url) || str(item.detail_url),
      ...(durationMs ? { durationSec: Math.round(durationMs / 100) / 10 } : {}),
      ...(str(item.creator) ? { author: str(item.creator) } : {}),
      license,
      ...(str(item.license_url) ? { licenseUrl: str(item.license_url) } : {}),
      rights,
      tags: arr(item.tags).map((tag) => str(rec(tag).name)).filter(Boolean).slice(0, 10),
      ...(str(item.filetype) ? { format: str(item.filetype) } : {})
    }
  })
}

/**
 * 维基共享资源的音频：Lingua Libre 的单词发音（File:LL-Q…）不是音效。
 * Openverse 也汇总维基的音频，标题不带「File:」（2026-10-13 实测「咖啡机」搜出「LL-Q1860 (eng)-…-coffee grinder」）。
 */
const NOT_SFX = /^(?:File:)?LL-Q\d+|pronunciation|\bpronounce|\((?:eng|zho|cmn|fra|deu|spa|jpn|rus)\)/i

async function wikimediaAudio(query: string, count: number): Promise<WebSfxCandidate[]> {
  const url =
    'https://commons.wikimedia.org/w/api.php?action=query&format=json&generator=search&gsrnamespace=6' +
    `&gsrsearch=${encodeURIComponent(`${query} filetype:audio`)}&gsrlimit=30&prop=imageinfo&iiprop=url|size|mime|extmetadata`
  const out = await getJson(url)
  if (!out.ok) throw new Error(out.error.slice(0, 100))
  const pages = Object.values(rec(rec(rec(out.json).query).pages)).map(rec)
  pages.sort((a, b) => (numOr(a.index) ?? 0) - (numOr(b.index) ?? 0))
  const items: WebSfxCandidate[] = []
  for (const page of pages) {
    const title = str(page.title)
    if (!title || NOT_SFX.test(title)) continue
    const info = rec(arr(page.imageinfo)[0])
    const mime = str(info.mime)
    if (!/^audio\//.test(mime) && !/^application\/ogg/.test(mime)) continue
    if (/midi/i.test(mime)) continue
    const meta = rec(info.extmetadata)
    const value = (key: string): string => stripTags(str(rec(meta[key]).value))
    const { license, rights } = licenseOf(value('LicenseShortName') || value('License'))
    items.push({
      id: `wikimedia:${str(page.pageid)}`,
      source: 'wikimedia',
      provider: 'wikimedia',
      title: title.replace(/^File:/, '').replace(/\.[a-z0-9]+$/i, ''),
      url: str(info.url).replace(/\?.*$/, ''),
      pageUrl: str(info.descriptionurl),
      ...(numOr(info.duration) ? { durationSec: Math.round((numOr(info.duration) as number) * 10) / 10 } : {}),
      ...(value('Artist') ? { author: value('Artist').slice(0, 80) } : {}),
      license,
      ...(value('LicenseUrl') ? { licenseUrl: value('LicenseUrl') } : {}),
      rights,
      format: (/\.([a-z0-9]+)$/i.exec(title)?.[1] ?? '').toLowerCase() || undefined
    })
    if (items.length >= count * 2) break
  }
  return items
}

/** 标题 + 标签里命中了几个关键词（0–1） */
function relevance(item: WebSfxCandidate, terms: string[]): number {
  if (!terms.length) return 1
  const text = `${item.title} ${(item.tags ?? []).join(' ')}`.toLowerCase()
  return terms.filter((term) => text.includes(term)).length / terms.length
}

const RIGHTS_RANK: Record<WebMediaRights, number> = { free: 0, attribution: 1, restricted: 2 }

export async function searchWebSfx(req: WebSfxSearchRequest): Promise<WebSfxSearchResult> {
  const query = String(req.query ?? '').trim()
  if (!query) return { ok: false, message: '缺少 query（音效关键词，用英文：whoosh / camera shutter / cash register…）', candidates: [], sources: [] }
  const count = Math.max(1, Math.min(24, Math.round(req.count ?? 10)))
  /**
   * 中文说法先联想成音效库里的英文叫法（「快门声」→ camera shutter、「做饭」→ sizzling frying），
   * 几条一起搜、按条合并（shared/sfxLexicon.ts）。本来就是英文的只搜它自己。
   */
  const variants = sfxQueries(query)
  /**
   * 环境声（雨、风、海浪、咖啡馆…）没给 maxSec 时放宽到 120 秒、长的排前：
   * 2026-10-13 实测「下雨」按 20 秒上限只剩两条（雨声录音大多几十秒到几分钟），还有一条 1 秒的。
   */
  const ambient = sfxIsAmbient(variants)
  const maxSec = Math.max(1, Math.min(600, req.maxSec ?? (ambient ? 120 : 20)))
  const commercial = req.commercial === true
  const sources: WebSfxSource[] = req.sources?.length ? req.sources : ['openverse', 'wikimedia']
  const reports: WebSfxSearchResult['sources'] = []
  const started = Date.now()
  const lists = await Promise.all(
    sources.map(async (source) => {
      const got = await Promise.all(
        variants.map(async (variant) => {
          try {
            return { list: source === 'openverse' ? await openverseAudio(variant, count, commercial) : await wikimediaAudio(variant, count) }
          } catch (error) {
            return { list: [] as WebSfxCandidate[], message: error instanceof Error ? error.message : String(error) }
          }
        })
      )
      const list = got.flatMap((entry) => entry.list)
      const failed = got.filter((entry) => entry.message)
      reports.push(
        failed.length === got.length
          ? { source, ok: false, count: 0, message: failed[0]?.message ?? '失败' }
          : { source, ok: true, count: list.length }
      )
      return list
    })
  )
  const termSets = variants.map((variant) => queryTerms(variant))
  const seen = new Set<string>()
  const merged = lists
    .flat()
    .filter((item) => {
      if (!/^https?:\/\//i.test(item.url) || seen.has(item.url)) return false
      seen.add(item.url)
      if (item.durationSec !== undefined && (item.durationSec > maxSec || item.durationSec < 0.15)) return false
      if (commercial && item.rights === 'restricted') return false
      return true
    })
    .map((item) => ({ item, score: Math.max(0, ...termSets.map((terms) => relevance(item, terms))) }))
  // 一个关键词都没命中的去掉（够两条才筛）；再按「命中多 → 授权宽 → 短」排（环境声长的排前，一两秒的雨声铺不了底）
  const relevant = merged.filter((entry) => entry.score > 0)
  const pool = relevant.length >= 2 ? relevant : merged
  const lengthKey = (item: WebSfxCandidate): number => (ambient ? -Math.min(item.durationSec ?? 0, 90) : item.durationSec ?? 99)
  const candidates = pool
    .sort((a, b) => b.score - a.score || RIGHTS_RANK[a.item.rights] - RIGHTS_RANK[b.item.rights] || lengthKey(a.item) - lengthKey(b.item))
    .slice(0, count)
    .map((entry) => entry.item)
  remember(candidates)
  const translated = variants.length > 1 || variants[0] !== query
  mainLog('webSfx', 'info', '联网找音效', {
    query,
    ...(translated ? { 检索词: variants } : {}),
    条: candidates.length,
    ms: Date.now() - started,
    来源: reports.map((r) => `${r.source}:${r.ok ? r.count : '失败'}`)
  })
  return {
    ok: candidates.length > 0,
    ...(translated ? { queries: variants } : {}),
    message: candidates.length
      ? `找到 ${candidates.length} 条${translated ? `（按 ${variants.join(' / ')} 搜的）` : ''}`
      : `一条都没找到：${reports.map((r) => `${WEB_SFX_SOURCE_LABEL[r.source]}${r.ok ? ` ${r.count} 条（都太长 / 不对题 / 授权不符）` : `失败（${r.message}）`}`).join('；')}`,
    candidates,
    sources: reports
  }
}

const EXT_BY_TYPE: Array<[RegExp, string]> = [
  [/audio\/mpeg|audio\/mp3/, '.mp3'],
  [/audio\/ogg|application\/ogg|audio\/vorbis|audio\/opus/, '.ogg'],
  [/audio\/(?:x-)?wav|audio\/wave/, '.wav'],
  [/audio\/(?:x-)?flac/, '.flac'],
  [/audio\/(?:mp4|aac|x-m4a)/, '.m4a'],
  [/audio\/webm/, '.webm']
]

export async function fetchWebSfx(req: WebSfxFetchRequest): Promise<WebSfxFetchResult> {
  const candidate = cache.get(String(req.candidateId ?? ''))
  if (!candidate) return { ok: false, message: '没有这条候选（要先 search_web_sfx，用返回里的 candidateId）' }
  const out = await httpGet(candidate.url, { binary: true, timeoutMs: 90_000, maxBytes: MAX_SFX_BYTES })
  if (!out.ok || !out.bytes?.length) return { ok: false, message: `下载失败：${out.error || '空文件'}`, candidate }
  const byType = EXT_BY_TYPE.find(([pattern]) => pattern.test(out.contentType))?.[1]
  const byUrl = /\.(mp3|ogg|oga|opus|wav|flac|m4a|webm)(?:$|[?#])/i.exec(candidate.url)?.[1]
  const ext = byType ?? (byUrl ? `.${byUrl.toLowerCase().replace(/^(oga|opus)$/, 'ogg')}` : '')
  if (!ext) return { ok: false, message: `下回来的不是音频（${out.contentType || '未知类型'}）`, candidate }
  const dir = join(webMediaDir(), 'audio')
  await mkdir(dir, { recursive: true })
  const path = join(dir, `${createHash('sha1').update(candidate.url).digest('hex').slice(0, 16)}${ext}`)
  await writeFile(path, out.bytes)
  // 出处旁注：和图片 / 视频同一个格式，片尾出处卡、来源角标都认它
  const providerName = candidate.provider === 'freesound' ? 'Freesound' : candidate.provider === 'jamendo' ? 'Jamendo' : candidate.provider === 'ccmixter' ? 'ccMixter' : 'Wikimedia Commons'
  await writeFile(
    `${path}.source.json`,
    JSON.stringify(
      { title: candidate.title, source: providerName, pageUrl: candidate.pageUrl, author: candidate.author, license: candidate.license, rights: candidate.rights, fetchedAt: new Date().toISOString() },
      null,
      2
    )
  ).catch(() => undefined)
  mainLog('webSfx', 'info', '音效已下载', { id: candidate.id, 字节: out.bytes.length, path })
  return { ok: true, message: '已下载', path, candidate }
}
