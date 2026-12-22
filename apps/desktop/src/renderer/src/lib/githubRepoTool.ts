import { previewLog } from '@kb/preview-engine'
import { licenseGuideOf, parseRepoRef, zhCount, type RepoInfo, type RepoInfoResult, type TourPageResult } from '../../../shared/repoTour'
import type { AgentToolResult } from './agentTools'

type Raw = Record<string, unknown>

const json = (value: unknown): AgentToolResult => ({ content: JSON.stringify(value) })

const fail = (message: string, extra?: Raw): AgentToolResult => json({ ok: false, message, ...(extra ?? {}) })

const str = (v: unknown): string => (typeof v === 'string' ? v.trim() : typeof v === 'number' ? String(v) : '')

const num = (v: unknown): number | undefined => (typeof v === 'number' && Number.isFinite(v) ? v : typeof v === 'string' && v.trim() && Number.isFinite(Number(v)) ? Number(v) : undefined)

const infoCache = new Map<string, RepoInfoResult>()

const pageCache = new Map<string, TourPageResult>()

type PageKey = 'github' | 'site'

type Pages = Partial<Record<PageKey, TourPageResult>>

async function loadInfo(repo: string, readmeChars?: number): Promise<RepoInfoResult> {
  const ref = parseRepoRef(repo)
  const key = `${(ref?.fullName ?? repo).toLowerCase()}|${readmeChars ?? 6000}`
  const hit = infoCache.get(key)
  if (hit?.ok) return hit
  const r = await window.desktop.repoTourInfo({ repo, ...(readmeChars ? { readmeChars } : {}) })
  if (r.ok) infoCache.set(key, r)
  return r
}

async function loadPage(url: string, theme: 'light' | 'dark', refresh: boolean): Promise<TourPageResult> {
  const key = `${url}|${theme}`
  const hit = pageCache.get(key)
  if (hit?.ok && !refresh) return hit
  const r = await window.desktop.repoTourCapture({ url, theme, ...(refresh ? { refresh: true } : {}) })
  if (r.ok) pageCache.set(key, r)
  return r
}

function siteUrlOf(info: RepoInfo, site: unknown): string {
  if (site === false || site === 'none' || site === '') return ''
  const want = typeof site === 'string' && site.trim() ? site.trim() : info.homepage
  if (!want) return ''
  const url = /^https?:\/\//i.test(want) ? want : `https://${want}`
  if (/^https?:\/\/(www\.)?github\.com\//i.test(url) && !/\.github\.io/i.test(url)) return ''
  return url
}

async function loadPages(info: RepoInfo, site: unknown, theme: 'light' | 'dark', refresh: boolean, notes: string[]): Promise<Pages> {
  const pages: Pages = {}
  const gh = await loadPage(info.url, theme, refresh)
  if (gh.ok) pages.github = gh
  else notes.push(`GitHub 仓库页没录下来：${gh.message}`)
  const siteUrl = siteUrlOf(info, site)
  if (siteUrl) {
    const s = await loadPage(siteUrl, theme, refresh)
    if (s.ok) pages.site = s
    else notes.push(`官网 ${siteUrl} 没录下来（${s.message}），讲官网的镜头改在 GitHub 页面上讲`)
  }
  return pages
}

function showList(pages: Pages): Raw {
  const out: Raw = {}
  const gh = pages.github?.targets ?? []
  if (gh.length) {
    const special = gh.filter((t) => !/^el\d+$/.test(t.id) && !t.id.startsWith('readme:') && !t.id.startsWith('code:') && !t.id.startsWith('image:') && !t.id.startsWith('table:'))
    out.GitHub页面 = special.map((t) => `${t.id}${t.text ? `「${t.text.slice(0, 28)}」` : ''}`).slice(0, 34)
    out.README标题 = gh.filter((t) => t.id.startsWith('readme:')).map((t) => t.id).slice(0, 30)
    const codes = gh.filter((t) => t.id.startsWith('code:'))
    if (codes.length) out.README代码块 = codes.map((t) => `${t.id}「${t.text.slice(0, 50)}」`).slice(0, 8)
  }
  const site = pages.site?.targets ?? []
  if (site.length) {
    const special = site.filter((t) => !/^el\d+$/.test(t.id)).map((t) => `site:${t.id}${t.text ? `「${t.text.slice(0, 28)}」` : ''}`)
    const heads = site.filter((t) => /^h[1-3]$/.test(t.kind)).map((t) => `site:${t.text.slice(0, 40)}`)
    out.官网 = [...special, ...[...new Set(heads)].slice(0, 20)]
  }
  return out
}

async function repoInfoTool(args: Raw): Promise<AgentToolResult> {
  const repo = str(args.repo ?? args.url)
  if (!parseRepoRef(repo)) return fail('repo 要写 owner/repo 或 GitHub 仓库地址，例如 "remotion-dev/remotion"')
  const r = await loadInfo(repo, num(args.readmeChars))
  if (!r.ok || !r.info) return fail(r.message)
  const info = r.info
  const guide = licenseGuideOf(info.license.spdx, info.license.name)
  const notes: string[] = []
  const pages = args.capture === false ? {} : await loadPages(info, args.site, args.theme === 'dark' ? 'dark' : 'light', args.refresh === true, notes)
  return json({
    ok: true,
    message: r.message,
    仓库: {
      名字: info.fullName,
      地址: info.url,
      简介: info.description,
      主页: info.homepage || '没写',
      Stars: `${info.stars}（${zhCount(info.stars)}）`,
      Forks: info.forks,
      Watching: info.watchers,
      开着的Issue: info.openIssues,
      主要语言: info.languages.length ? info.languages.map((l) => `${l.name} ${l.percent}%`).join('、') : info.language,
      话题: info.topics,
      创建于: info.createdAt.slice(0, 10),
      最近提交: info.pushedAt.slice(0, 10),
      ...(info.latestRelease ? { 最新版本: `${info.latestRelease.tag}（${info.latestRelease.publishedAt.slice(0, 10)}）` } : {}),
      ...(info.archived ? { 已归档: '这个仓库已经归档（不再维护），解说里要提醒' } : {})
    },
    协议: {
      SPDX: info.license.spdx || '没识别出来',
      名字: info.license.name || '没写',
      白话: guide.short,
      可以: guide.allow,
      要做到: guide.must,
      不可以: guide.deny,
      注意: guide.note,
      ...(guide.kind === 'custom' ? { 必读: '这是自定义协议：先读下面 LICENSE 原文，再在项目介绍中写清楚它到底允许什么、限制什么（不要凭印象编）' } : {})
    },
    ...(r.licenseText && guide.kind === 'custom' ? { LICENSE原文: r.licenseText.slice(0, 3000) } : {}),
    README: { 字数: r.readmeChars ?? 0, 标题: r.readmeHeadings ?? [], 正文: r.readme ?? '' },
    ...(Object.keys(pages).length
      ? {
        能指的地方: showList(pages),
        录下来的页面: Object.entries(pages).map(([k, p]) => `${k === 'site' ? '官网' : 'GitHub'} ${p?.url}：${p?.tiles?.length ?? 0} 屏${p?.live?.length ? `，${p.live.length} 屏在动、录了视频` : ''}`),
        开场能用的示例: [
          ...[pages.site, pages.github].flatMap((p) => (p?.live ?? []).map(() => `${p === pages.site ? '官网' : 'GitHub'}页面录像`)),
          ...[...(pages.site?.examples ?? []), ...(pages.github?.examples ?? [])].map((x) => `${x.label || '示例'}（${x.kind === 'video' ? `视频 ${x.sec} 秒` : '图'}，来自${x.from === 'readme' ? ' README' : '官网'}）`)
        ]
      }
      : {}),
    ...(r.fallback?.length ? { 提醒: r.fallback } : {}),
    ...(notes.length ? { 录网页: notes } : {}),
    下一步:
      '核对 README、协议、版本和原始页面。写介绍时可以引用上方列出的元素位置。'
  })
}

export const GITHUB_REPO_TOOL_NAMES: ReadonlySet<string> = new Set(['github_repo_info'])

export async function runGithubRepoTool(name: string, args: Raw): Promise<AgentToolResult | null> {
  if (!GITHUB_REPO_TOOL_NAMES.has(name)) return null
  try {
    return await repoInfoTool(args)
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    previewLog.error('agent', name + ' 失败', { message })
    return fail(name + ' 失败，' + message)
  }
}
