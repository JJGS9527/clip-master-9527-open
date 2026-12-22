/**
 * 宣传展示 风格 45「GitHub 项目推荐」的主进程部分：
 *
 * 1. repoTourInfo：仓库资料（GitHub 公开接口，不要 token）—— 星标、Fork、协议、话题、主页、语言、最新版本、README 原文、LICENSE 原文、主人头像。
 *    接口被限流（未登录每小时 60 次）或连不上时，改从仓库页面上读（星标数、简介、话题、协议名），返回里标出哪些是从页面读的。
 * 2. captureTourPage：「录」网页 —— 隐藏窗口按 1280×800 的桌面视口打开页面（窗口放大约 2 倍，截出来的像素是 CSS 的 2 倍，视频里推近到 2 倍也清楚），
 *    先从上到下滚一遍（懒加载的图片、滚动触发的动画都出来），再量出镜头要指的元素位置（GitHub 页面认识星标、协议、简介、README 标题、代码块…，
 *    别的网站认首屏大标题、按钮、文档入口；另外收一批标题 / 段落 / 列表 / 按钮，按页面上的字找），最后一屏一屏截图。
 *    窗口是离屏渲染的（一直按 30 帧在画）：截每一屏时先看这一屏有没有东西在动，在动就真录 6 秒视频（tourRecord.ts）；
 *    页面上的示例视频 / GIF / 大图下载下来转成 H.264，给开场示例快剪用。
 *    画面在 resources/mg/kit/githubtour.js 里拼回长图，按时间表滚动、移鼠标、框选、推近。
 *
 * 和截图走同一套隐藏窗口（webMedia.openHiddenPage：独立 session、沙箱、禁弹窗、禁下载、跟随代理）。
 * 录过的页面按「地址 + 配色 + 屏数」缓存 12 小时（webMediaDir()/tour/），改镜头重做不用再开一遍网页。
 */
import { createHash } from 'node:crypto'
import { existsSync } from 'node:fs'
import { mkdir, readFile, stat, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { nativeImage, screen, type BrowserWindow } from 'electron'
import { parseRepoRef, type RepoInfo, type RepoInfoRequest, type RepoInfoResult, type TourExample, type TourExampleRequest, type TourExampleResult, type TourLive, type TourPageRequest, type TourPageResult, type TourTarget, type TourTile } from '../shared/repoTour'
import { mainLog } from './fileLog'
import { webMediaDir } from './paths'
import { hasMotion, hexColor, liveAsExample, paintTracker, prepareExample, recordPaints, type MediaHit } from './tourRecord'
import { effectiveProxy, httpGet, loadWithTimeout, openHiddenPage, queued, routeFor, runInPage, within, type Route } from './webMedia'

type Rec = Record<string, unknown>
const rec = (v: unknown): Rec => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Rec) : {})
const str = (v: unknown): string => (typeof v === 'string' ? v : typeof v === 'number' ? String(v) : '')
const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0)
const wait = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms))
const hash = (text: string): string => createHash('sha1').update(text).digest('hex').slice(0, 16)
/** 缓存格式变了就改这个数（旧缓存自动作废） */
const CACHE_VERSION = 5
const CACHE_MS = 12 * 3600_000
/** 录制视口（CSS 像素） */
const VIEW_W = 1280
const VIEW_H = 800

function tourDir(): string {
  return join(webMediaDir(), 'tour')
}

// ---------------------------------------------------------------------------
// 仓库资料
// ---------------------------------------------------------------------------

const GH_HEADERS = { Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' }
const infoCache = new Map<string, { at: number; result: RepoInfoResult }>()

async function ghJson(path: string): Promise<{ ok: boolean; status: number; json: unknown; error: string }> {
  const out = await httpGet(`https://api.github.com${path}`, { headers: GH_HEADERS, timeoutMs: 20_000 })
  if (!out.ok) {
    const limited = out.status === 403 && /rate limit/i.test(out.text)
    return { ok: false, status: out.status, json: null, error: limited ? 'GitHub 接口限流了（未登录每小时 60 次），过一会再试' : out.error }
  }
  try {
    return { ok: true, status: out.status, json: JSON.parse(out.text), error: '' }
  } catch {
    return { ok: false, status: out.status, json: null, error: '返回的不是 JSON' }
  }
}

async function ghRaw(path: string, maxChars: number): Promise<string> {
  const out = await httpGet(`https://api.github.com${path}`, { headers: { ...GH_HEADERS, Accept: 'application/vnd.github.raw' }, timeoutMs: 20_000 })
  return out.ok ? out.text.slice(0, maxChars) : ''
}

/** README 给模型读：去掉徽章、图片、HTML 注释和标签，留文字和代码块 */
function cleanReadme(md: string): string {
  return md
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/\[!\[[^\]]*\]\([^)]*\)\]\([^)]*\)/g, '')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/<img[^>]*>/gi, '')
    .replace(/<\/?(p|div|picture|source|br|a|span|sup|sub|center|details|summary)[^>]*>/gi, '')
    .replace(/<h([1-6])[^>]*>/gi, (_m, n: string) => `\n${'#'.repeat(Number(n))} `)
    .replace(/<\/h[1-6]>/gi, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

function readmeHeadings(md: string): string[] {
  const out: string[] = []
  let fence = false
  for (const line of md.split(/\r?\n/)) {
    if (/^\s*```/.test(line)) fence = !fence
    if (fence) continue
    const m = /^\s{0,3}(#{1,3})\s+(.+?)\s*#*\s*$/.exec(line)
    if (m) out.push(`${m[1]} ${m[2].replace(/<[^>]+>/g, '').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').trim()}`)
    if (out.length >= 40) break
  }
  return out.filter((h) => h.length > 2)
}

async function downloadTo(url: string, dir: string, base: string): Promise<string | undefined> {
  if (!/^https?:\/\//i.test(url)) return undefined
  const out = await httpGet(url, { binary: true, timeoutMs: 20_000, maxBytes: 8 * 1024 * 1024 })
  if (!out.ok || !out.bytes?.length) return undefined
  await mkdir(dir, { recursive: true })
  const type = out.contentType.toLowerCase()
  if (/png|jpe?g|webp|gif/.test(type)) {
    const ext = type.includes('png') ? '.png' : type.includes('webp') ? '.webp' : type.includes('gif') ? '.gif' : '.jpg'
    const path = join(dir, `${base}${ext}`)
    await writeFile(path, out.bytes)
    return path
  }
  // ico / svg / 别的：交给 nativeImage 转成 png（转不了就算了）
  const img = nativeImage.createFromBuffer(out.bytes)
  if (img.isEmpty()) return undefined
  const path = join(dir, `${base}.png`)
  await writeFile(path, img.toPNG())
  return path
}

/** 「75.2k stars」→ 75200 */
function parseCount(text: string): number {
  const m = /([\d.,]+)\s*([kKmM万]?)/.exec(text)
  if (!m) return 0
  const n = Number(m[1].replace(/,/g, ''))
  const unit = m[2].toLowerCase()
  return Math.round(n * (unit === 'k' ? 1e3 : unit === 'm' ? 1e6 : unit === '万' ? 1e4 : 1))
}

export async function repoTourInfo(req: RepoInfoRequest): Promise<RepoInfoResult> {
  const ref = parseRepoRef(req.repo)
  if (!ref) return { ok: false, message: `认不出仓库地址「${str(req.repo).slice(0, 80)}」：写 owner/repo 或 https://github.com/owner/repo` }
  const readmeMax = Math.max(500, Math.min(20_000, Math.round(num(req.readmeChars) || 6000)))
  const cacheKey = `${ref.fullName.toLowerCase()}|${readmeMax}`
  const hit = infoCache.get(cacheKey)
  if (hit && Date.now() - hit.at < 10 * 60_000) return hit.result
  const dir = join(tourDir(), 'repo', hash(ref.fullName.toLowerCase()))
  const main = await ghJson(`/repos/${ref.fullName}`)
  const fallback: string[] = []
  let info: RepoInfo
  if (main.ok) {
    const j = rec(main.json)
    const lic = rec(j.license)
    const owner = rec(j.owner)
    info = {
      owner: str(owner.login) || ref.owner,
      name: str(j.name) || ref.name,
      fullName: str(j.full_name) || ref.fullName,
      url: str(j.html_url) || ref.url,
      description: str(j.description),
      homepage: str(j.homepage),
      stars: num(j.stargazers_count),
      forks: num(j.forks_count),
      watchers: num(j.subscribers_count),
      openIssues: num(j.open_issues_count),
      language: str(j.language),
      languages: [],
      topics: Array.isArray(j.topics) ? (j.topics as unknown[]).map(str).filter(Boolean) : [],
      license: { spdx: str(lic.spdx_id), name: str(lic.name) },
      createdAt: str(j.created_at),
      pushedAt: str(j.pushed_at),
      archived: j.archived === true,
      defaultBranch: str(j.default_branch) || 'main'
    }
    const avatarUrl = str(owner.avatar_url)
    const [langs, release, readme, licenseText, avatar] = await Promise.all([
      ghJson(`/repos/${ref.fullName}/languages`),
      ghJson(`/repos/${ref.fullName}/releases/latest`),
      ghRaw(`/repos/${ref.fullName}/readme`, 200_000),
      info.license.spdx || info.license.name ? ghRaw(`/repos/${ref.fullName}/license`, 4000) : Promise.resolve(''),
      avatarUrl ? downloadTo(`${avatarUrl}${avatarUrl.includes('?') ? '&' : '?'}s=256`, dir, 'avatar').catch(() => undefined) : Promise.resolve(undefined)
    ])
    if (langs.ok) {
      const entries = Object.entries(rec(langs.json)).map(([k, v]) => [k, num(v)] as const)
      const total = entries.reduce((s, [, v]) => s + v, 0) || 1
      info.languages = entries.sort((a, b) => b[1] - a[1]).slice(0, 6).map(([name, v]) => ({ name, percent: Math.round((v / total) * 1000) / 10 }))
    }
    if (release.ok) {
      const r = rec(release.json)
      if (str(r.tag_name)) info.latestRelease = { tag: str(r.tag_name), name: str(r.name), publishedAt: str(r.published_at) }
    }
    if (avatar) info.avatarPath = avatar
    const cleaned = cleanReadme(readme)
    const result: RepoInfoResult = {
      ok: true,
      message: `读到 ${info.fullName}：${info.stars} 星、${info.forks} Fork，协议 ${info.license.spdx || info.license.name || '没写'}${readme ? `，README ${cleaned.length} 字` : '，没有 README'}`,
      info,
      readme: cleaned.slice(0, readmeMax),
      readmeChars: cleaned.length,
      readmeHeadings: readmeHeadings(readme),
      ...(licenseText ? { licenseText } : {})
    }
    infoCache.set(cacheKey, { at: Date.now(), result })
    mainLog('repoTour', 'info', '读仓库资料', { repo: info.fullName, stars: info.stars, license: info.license.spdx })
    return result
  }
  // 接口不通：从仓库页面上读
  if (main.status === 404) return { ok: false, message: `GitHub 上没有仓库 ${ref.fullName}（私有仓库或者地址写错了）` }
  const page = await captureTourPage({ url: ref.url })
  if (!page.ok) return { ok: false, message: `GitHub 接口不通（${main.error}），打开仓库页面也失败：${page.message}` }
  const t = (id: string): string => page.targets?.find((x) => x.id === id)?.text ?? ''
  info = {
    ...ref,
    description: t('description').replace(/^\W+/, ''),
    homepage: t('homepage') ? `https://${t('homepage').replace(/^https?:\/\//, '')}` : '',
    stars: parseCount(t('stars') || t('star-button').replace(/^Star/i, '')),
    forks: parseCount(t('forks') || t('fork-button').replace(/^Fork/i, '')),
    watchers: parseCount(t('watchers')),
    openIssues: parseCount(t('issues').replace(/^Issues/i, '')),
    language: (/^Languages\s+(\S+)/.exec(t('languages')) ?? [])[1] ?? '',
    languages: [],
    topics: t('topics') ? t('topics').split(' · ').filter(Boolean) : [],
    license: { spdx: '', name: t('license') && !/^license$/i.test(t('license')) ? t('license').replace(/\s*license$/i, ' License') : '' },
    createdAt: '',
    pushedAt: '',
    archived: false,
    defaultBranch: 'main'
  }
  fallback.push('星标 / Fork / 简介 / 话题 / 协议名都是从网页上读的（GitHub 接口：' + main.error + '）')
  const result: RepoInfoResult = { ok: true, message: `GitHub 接口不通，从仓库页面读到 ${info.fullName} 的基本资料`, info, fallback }
  infoCache.set(cacheKey, { at: Date.now(), result })
  return result
}

// ---------------------------------------------------------------------------
// 录网页
// ---------------------------------------------------------------------------

/** 录制前注入：去滚动条、关平滑滚动、藏 cookie 横幅 */
const TOUR_CSS =
  '::-webkit-scrollbar{display:none!important;width:0!important;height:0!important}' +
  'html{scroll-behavior:auto!important;scrollbar-width:none!important}*{scroll-behavior:auto!important}' +
  '#onetrust-banner-sdk,#onetrust-consent-sdk,#CybotCookiebotDialog,.cookie-banner,.cookie-consent,.cc-window,[class*="cookie-banner" i],[class*="cookieBanner"],[id*="cookie-banner" i],[aria-label*="cookie" i][role="dialog"]{display:none!important}'

/**
 * 页面里跑的量元素脚本（坐标 = CSS 像素，相对整页左上角）。
 * 注意：整段放在 String.raw 里原样交给页面，里面不能出现反引号和美元符加花括号。
 */
const COLLECT = String.raw`(() => {
  const out = []
  const seen = new Set()
  const sx = scrollX
  const sy = scrollY
  const vis = (el) => {
    if (!el) return false
    const b = el.getBoundingClientRect()
    if (b.width < 3 || b.height < 3) return false
    const cs = getComputedStyle(el)
    return cs.visibility !== 'hidden' && cs.display !== 'none' && Number(cs.opacity) > 0.05
  }
  const clean = (s) => String(s || '').replace(/\s+/g, ' ').trim()
  const rectOf = (el) => {
    const b = el.getBoundingClientRect()
    return { x: Math.round(b.left + sx), y: Math.round(b.top + sy), w: Math.round(b.width), h: Math.round(b.height) }
  }
  const union = (els) => {
    const rs = els.filter(vis).map(rectOf)
    if (!rs.length) return null
    const x0 = Math.min.apply(null, rs.map((r) => r.x))
    const y0 = Math.min.apply(null, rs.map((r) => r.y))
    const x1 = Math.max.apply(null, rs.map((r) => r.x + r.w))
    const y1 = Math.max.apply(null, rs.map((r) => r.y + r.h))
    return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 }
  }
  const put = (id, kind, r, text) => {
    if (!r || r.w < 3 || r.h < 3 || seen.has(id)) return
    if (r.x + r.w < 0 || r.x > innerWidth) return
    seen.add(id)
    out.push({ id: id, kind: kind, text: clean(text).slice(0, 160), x: r.x, y: r.y, w: r.w, h: r.h })
  }
  const add = (id, kind, el, text) => {
    if (vis(el)) put(id, kind, rectOf(el), text !== undefined ? text : el.innerText || el.getAttribute('aria-label') || el.getAttribute('alt') || '')
  }
  const all = (sel, root) => Array.from((root || document).querySelectorAll(sel)).filter(vis)
  const first = (sel, root) => all(sel, root)[0] || null
  const byText = (sel, re, root) => all(sel, root).find((el) => re.test(clean(el.innerText || el.getAttribute('aria-label') || ''))) || null
  const isGithub = /(^|\.)github\.com$/.test(location.hostname)
  if (isGithub) {
    add('owner', 'link', first('#repository-container-header a[rel="author"], [itemprop="author"] a, a[data-hovercard-type="organization"], a[data-hovercard-type="user"]'))
    add('title', 'title', first('#repo-title-component, strong[itemprop="name"], [itemprop="name"]') || byText('#repository-container-header strong, #repository-container-header h1', /\S/))
    const topBtn = (re) => all('a, button').find((el) => el.getBoundingClientRect().top + sy < 360 && re.test(clean(el.innerText))) || null
    add('star-button', 'button', topBtn(/^Star\s*[\d.,]*[kKmM]?/))
    add('fork-button', 'button', topBtn(/^Fork\s*[\d.,]*[kKmM]?/))
    add('sponsor-button', 'button', topBtn(/^Sponsor$/))
    add('tabs', 'nav', first('nav[aria-label="Repository"], #repository-container-header nav'))
    add('issues', 'link', byText('nav[aria-label="Repository"] a, #repository-container-header nav a', /^Issues/i))
    add('pulls', 'link', byText('nav[aria-label="Repository"] a, #repository-container-header nav a', /^Pull requests/i))
    add('branch', 'button', first('#branch-picker-repos-header-ref-selector, button[id^="ref-picker"]') || byText('button', /^(main|master)$/i))
    add('code-button', 'button', byText('button', /^Code$/))
    add('files', 'table', first('[aria-labelledby="folders-and-files"], table[aria-labelledby], .js-details-container table'))
    add('commits', 'link', byText('a', /^[\d,.]+k?\s+Commits$/i))
    const aboutH = all('h2').find((h) => /^About$/i.test(clean(h.innerText)))
    const aboutCell = aboutH ? aboutH.closest('.BorderGrid-cell') || aboutH.parentElement : null
    add('about', 'section', aboutCell)
    add('description', 'text', (aboutCell && first('p', aboutCell)) || first('.BorderGrid-cell p.f4, [data-testid="repo-description"], p.f4.my-3'))
    const home = aboutCell ? all('a[href^="http"]', aboutCell).find((a) => !/github\.com/.test(a.href)) : null
    add('homepage', 'link', home)
    const topics = all('a.topic-tag, a[href*="/topics/"]').filter((a) => !aboutCell || aboutCell.contains(a))
    put('topics', 'tags', union(topics), topics.map((t) => clean(t.innerText)).join(' · '))
    const sideEl = (re) => {
      const root = aboutCell || document.querySelector('.Layout-sidebar') || document.body
      const area = (el) => { const b = el.getBoundingClientRect(); return b.width * b.height }
      const hits = all('a, span, strong, li', root).filter((el) => re.test(clean(el.innerText))).sort((a, b) => area(a) - area(b))
      const el = hits[0]
      if (!el) return null
      const a = el.closest('a')
      return a && root.contains(a) ? a : el
    }
    add('license', 'link', sideEl(/license$/i))
    add('readme-link', 'link', sideEl(/^Readme$/i))
    add('stars', 'stat', sideEl(/^[\d.,]+\s*[kKmM]?\s+stars?$/i) || first('a[href$="/stargazers"]'))
    add('watchers', 'stat', sideEl(/^[\d.,]+\s*[kKmM]?\s+watching$/i))
    add('forks', 'stat', sideEl(/^[\d.,]+\s*[kKmM]?\s+forks?$/i))
    add('activity', 'link', sideEl(/^Activity$/i))
    const cells = [['releases', /^Releases/i], ['packages', /^Packages/i], ['contributors', /^Contributors/i], ['languages', /^Languages$/i], ['used-by', /^Used by/i], ['deployments', /^Deployments/i]]
    for (const c of cells) {
      const h = all('h2').find((x) => c[1].test(clean(x.innerText)))
      if (h) add(c[0], 'section', h.closest('.BorderGrid-cell') || h.parentElement)
    }
    const readme = first('article.markdown-body')
    add('readme', 'section', readme, readme ? clean(readme.innerText).slice(0, 120) : '')
    if (readme) {
      all('h1, h2, h3', readme).forEach((h) => add('readme:' + clean(h.innerText).slice(0, 60), h.tagName.toLowerCase(), h.closest('.markdown-heading') || h))
      all('pre', readme).slice(0, 12).forEach((p, i) => add('code:' + (i + 1), 'code', p.closest('.highlight, .snippet-clipboard-content') || p))
      all('img', readme).filter((im) => im.getBoundingClientRect().width > 160).slice(0, 10).forEach((im, i) => add('image:' + (i + 1), 'image', im, im.alt || ''))
      all('table', readme).slice(0, 6).forEach((t, i) => add('table:' + (i + 1), 'table', t))
    }
  } else {
    const hdr = first('header, nav, [role="banner"]')
    if (hdr && hdr.getBoundingClientRect().top + sy < 200) add('nav', 'nav', hdr)
    const hero = all('h1').find((h) => h.getBoundingClientRect().top + sy < innerHeight * 1.2) || all('h2')[0]
    if (hero) {
      add('hero', 'title', hero)
      const sec = hero.closest('section, header, main > div') || hero.parentElement
      if (sec && sec.getBoundingClientRect().height < innerHeight * 1.6) add('hero-section', 'section', sec)
    }
    const ctas = all('a, button').filter((el) => {
      const b = el.getBoundingClientRect()
      if (b.top + sy > innerHeight * 1.3 || b.left < 0 || b.right > innerWidth || b.width < 60 || b.height < 26 || b.height > 120) return false
      const t = clean(el.innerText)
      if (t.length < 2 || t.length > 40 || /skip to|跳到|search|搜索/i.test(t)) return false
      if (el.closest('header, nav, [role="banner"], [role="navigation"]')) return false
      const bg = getComputedStyle(el).backgroundColor
      return bg && !/rgba\(0, 0, 0, 0\)|transparent/.test(bg)
    })
    // 首屏大标题下面最近的那个按钮最像主按钮
    if (hero) {
      const hb = hero.getBoundingClientRect().bottom
      ctas.sort((a, b) => Math.abs(a.getBoundingClientRect().top - hb) - Math.abs(b.getBoundingClientRect().top - hb))
    }
    if (ctas[0]) add('cta', 'button', ctas[0])
    const docs = byText('a', /^(Docs|Documentation|文档|Get started|Getting started|快速开始)$/i)
    if (docs) add('docs', 'link', docs)
    const pre = first('pre')
    if (pre) add('code', 'code', pre)
    const foot = first('footer')
    if (foot) add('footer', 'section', foot)
  }
  let n = 0
  const generic = all('h1, h2, h3, h4, p, li, pre, code, a, button, img, td, th, label, span, strong, summary, figcaption, blockquote, [role="heading"]')
  for (const el of generic) {
    if (n >= 700) break
    const tag = el.tagName.toLowerCase()
    const b = el.getBoundingClientRect()
    if (b.width > innerWidth * 0.98 && b.height > innerHeight * 0.6) continue
    if (tag === 'img') {
      if (b.width < 120 || b.height < 60) continue
    } else {
      const t = clean(el.innerText)
      if (t.length < 2 || t.length > 400) continue
      if ((tag === 'span' || tag === 'code' || tag === 'strong') && el.children.length > 3) continue
    }
    n += 1
    put('el' + n, tag, rectOf(el), tag === 'img' ? el.alt || '' : el.innerText)
  }
  // 示例素材：视频（官网首页的示例动画、README 里的演示视频）、GIF、大图；记下旁边最近的标题当说明
  const media = []
  const seenSrc = new Set()
  const nearTitle = (el) => {
    const fig = el.closest('figure')
    const cap = fig && fig.querySelector('figcaption')
    if (cap) return clean(cap.innerText).slice(0, 60)
    let node = el
    for (let k = 0; k < 6 && node; k += 1) {
      let p = node.previousElementSibling
      while (p) {
        const h = /^H[1-4]$/.test(p.tagName) ? p : p.querySelector ? p.querySelector('h1, h2, h3, h4') : null
        if (h && clean(h.innerText)) return clean(h.innerText).slice(0, 60)
        p = p.previousElementSibling
      }
      node = node.parentElement
    }
    return ''
  }
  const pushMedia = (kind, src, el, label) => {
    if (!/^https?:/i.test(src || '') || seenSrc.has(src) || media.length >= 14) return
    const b = el.getBoundingClientRect()
    seenSrc.add(src)
    media.push({ kind: kind, src: src, w: Math.round(b.width), h: Math.round(b.height), y: Math.round(b.top + sy), label: label || nearTitle(el) })
  }
  Array.from(document.querySelectorAll('video')).forEach((v) => {
    const b = v.getBoundingClientRect()
    if (b.width < 160 || b.height < 90) return
    const s = v.currentSrc || v.src || ((v.querySelector('source') || {}).src) || ''
    pushMedia('video', s, v, clean(v.getAttribute('aria-label') || v.getAttribute('title') || ''))
  })
  const mediaRoot = (isGithub && document.querySelector('article.markdown-body')) || document.querySelector('main') || document.body
  Array.from(mediaRoot.querySelectorAll('img')).forEach((im) => {
    const b = im.getBoundingClientRect()
    if (b.width < 240 || b.height < 120) return
    const canon = im.getAttribute('data-canonical-src') || ''
    const s = im.currentSrc || im.src || ''
    if (/badge|shields\.io|avatar|sponsor|logo|icon/i.test(s + ' ' + canon + ' ' + (im.alt || ''))) return
    const gif = /\.gif(\?|$)/i.test(canon) || /\.gif(\?|$)/i.test(s) || !!im.closest('animated-image')
    if (!gif && (im.naturalWidth < 560 || im.naturalHeight < 240)) return
    pushMedia(gif ? 'gif' : 'image', s, im, clean(im.alt || ''))
  })
  const meta = (s) => (document.querySelector(s) || {}).content || ''
  const bgOf = (el) => { const c = el ? getComputedStyle(el).backgroundColor : ''; return c && !/rgba\(0, 0, 0, 0\)|transparent/.test(c) ? c : '' }
  const icon = document.querySelector('link[rel="apple-touch-icon"]') || document.querySelector('link[rel~="icon"][type="image/png"]') || document.querySelector('link[rel~="icon"]')
  return {
    href: location.href,
    title: document.title,
    description: meta('meta[name="description"]') || meta('meta[property="og:description"]'),
    siteName: meta('meta[property="og:site_name"]') || location.hostname,
    favicon: icon ? icon.href : '',
    bg: bgOf(document.body) || bgOf(document.documentElement) || bgOf(document.querySelector('main')) || 'rgb(255, 255, 255)',
    media: media,
    scrollHeight: Math.round(document.documentElement.scrollHeight),
    width: innerWidth,
    height: innerHeight,
    targets: out
  }
})()`

type Collected = { href: string; title: string; description: string; siteName: string; favicon: string; bg: string; scrollHeight: number; width: number; height: number; targets: TourTarget[]; media?: MediaHit[] }

async function readCache(dir: string): Promise<TourPageResult | null> {
  const file = join(dir, 'page.json')
  try {
    const st = await stat(file)
    if (Date.now() - st.mtimeMs > CACHE_MS) return null
    const data = JSON.parse(await readFile(file, 'utf8')) as TourPageResult & { version?: number }
    if (data.version !== CACHE_VERSION || !data.ok || !data.tiles?.length || !data.tiles.every((t) => existsSync(t.path))) return null
    if (data.live?.some((l) => !existsSync(l.path)) || data.examples?.some((x) => !existsSync(x.path))) return null
    return { ...data, cached: true }
  } catch {
    return null
  }
}

export async function captureTourPage(req: TourPageRequest): Promise<TourPageResult> {
  const url = str(req.url).trim()
  if (!/^https?:\/\//i.test(url)) return { ok: false, message: '要给 http(s) 开头的网址', url }
  const isGithub = /^https?:\/\/(www\.)?github\.com\//i.test(url)
  const theme = req.theme === 'dark' ? 'dark' : 'light'
  const screens = Math.max(1, Math.min(12, Math.round(num(req.maxScreens) || (isGithub ? 8 : 6))))
  const dir = join(tourDir(), hash(`${url}|${theme}|${screens}|${CACHE_VERSION}`))
  if (!req.refresh) {
    const cached = await readCache(dir)
    if (cached) return cached
  }
  return queued(async () => {
    const started = Date.now()
    const first = routeFor(url)
    const run = (route: Route): Promise<TourPageResult> =>
      within(captureOnce(url, { theme, screens, dir, isGithub }, route), 240_000, '录网页').catch((error: unknown): TourPageResult => ({ ok: false, message: `录网页失败：${error instanceof Error ? error.message : String(error)}`, url }))
    let out = await run(first)
    if (!out.ok && (await effectiveProxy())) {
      const second: Route = first === 'proxy' ? 'direct' : 'proxy'
      const retry = await run(second)
      out = retry.ok ? retry : { ...retry, message: `${out.message}；换${second === 'direct' ? '直连' : '代理'}也失败：${retry.message}` }
    }
    if (out.ok) {
      out.ms = Date.now() - started
      await writeFile(join(dir, 'page.json'), JSON.stringify({ ...out, version: CACHE_VERSION }), 'utf8').catch(() => undefined)
      mainLog('repoTour', 'info', '录网页', { url, 屏数: out.tiles?.length, 录像: out.live?.length, 示例: out.examples?.length, 元素: out.targets?.length, ms: out.ms })
    } else mainLog('repoTour', 'warn', '录网页失败', { url, message: out.message.slice(0, 200) })
    return out
  })
}

/** 一个页面最多录几屏动画、每屏录几秒 */
const MAX_LIVE = 3
const LIVE_SEC = 6

/** 截图视口放大倍数：截出来的像素约是 CSS 的 2.25 倍（视频里推近 2 倍还清楚）；窗口放大倍数要把屏幕缩放除掉 */
function captureZoom(): number {
  const sf = screen.getPrimaryDisplay().scaleFactor || 1
  return Math.max(1, Math.min(2.5, 2.25 / sf))
}

async function openTourPage(url: string, route: Route): Promise<{ win: BrowserWindow; failed: string }> {
  let failed = ''
  const zoom = captureZoom()
  const win = await openHiddenPage(
    async (w) => {
      w.webContents.once('did-fail-load', (_event, code, description, _url, isMainFrame) => {
        if (isMainFrame && code !== -3) failed = `${description}（${code}）`
      })
      await loadWithTimeout(w, url, 22_000)
    },
    'desktop',
    route,
    // 离屏渲染：页面一直按 30 帧在画，会动的那几屏能真的录下来
    { w: VIEW_W, h: VIEW_H, zoom, offscreen: true }
  )
  win.webContents.setZoomFactor(zoom)
  return { win, failed }
}

async function captureOnce(url: string, o: { theme: 'light' | 'dark'; screens: number; dir: string; isGithub: boolean }, route: Route): Promise<TourPageResult> {
  let win: BrowserWindow | null = null
  let tracker: ReturnType<typeof paintTracker> | null = null
  try {
    const opened = await openTourPage(url, route)
    win = opened.win
    if (opened.failed) return { ok: false, message: `页面打不开：${opened.failed}`, url }
    const page = win
    tracker = paintTracker(page)
    await wait(900)
    await page.webContents.insertCSS(TOUR_CSS).catch(() => undefined)
    if (o.isGithub) await runInPage(page, `(() => { const h = document.documentElement; if (h.hasAttribute('data-color-mode')) h.setAttribute('data-color-mode', ${JSON.stringify(o.theme)}); return true })()`)
    // 等骨架屏（GitHub 的提交信息、文件列表是后加载的）
    for (let i = 0; i < 14; i += 1) {
      const n = await runInPage<number>(page, `Array.from(document.querySelectorAll('[class*="skeleton" i]')).filter((e) => { const b = e.getBoundingClientRect(); return b.width > 4 && b.height > 2 && b.top < innerHeight * 2 }).length`)
      if (!n) break
      await wait(450)
    }
    const dims = await runInPage<{ sh: number; vh: number; vw: number }>(page, '({ sh: Math.round(document.documentElement.scrollHeight), vh: innerHeight, vw: innerWidth })')
    if (!dims || !dims.vh) return { ok: false, message: '页面没渲染出来（读不到页面尺寸）', url }
    const vh = dims.vh
    const total0 = Math.min(dims.sh, vh * o.screens)
    // 从上到下滚一遍：懒加载的图片、滚到才出现的动画都触发出来
    for (let y = 0; y < total0; y += vh * 0.8) {
      await runInPage(page, `scrollTo(0, ${Math.round(y)})`)
      await wait(230)
    }
    await runInPage(page, 'scrollTo(0, 0)')
    await wait(800)
    const meta = await runInPage<Collected>(page, COLLECT, 12_000)
    if (!meta) return { ok: false, message: '读不到页面元素（页面脚本卡住了）', url }
    const total = Math.min(meta.scrollHeight || dims.sh, vh * o.screens)
    await mkdir(o.dir, { recursive: true })
    const tiles: TourTile[] = []
    const live: TourLive[] = []
    for (let i = 0; i * vh < total; i += 1) {
      await runInPage(page, `scrollTo(0, ${i * vh})`)
      // 第二屏起把固定 / 吸顶的东西藏掉（不然每一屏顶上都有一条导航）
      if (i === 1)
        await runInPage(page, `(() => { for (const el of document.querySelectorAll('body *')) { const p = getComputedStyle(el).position; if (p === 'fixed' || p === 'sticky') el.style.setProperty('visibility', 'hidden', 'important') } return true })()`)
      await wait(450)
      page.webContents.invalidate()
      await wait(120)
      const image = await within(page.webContents.capturePage(), 15_000, '截图')
      if (image.isEmpty()) return { ok: false, message: `第 ${i + 1} 屏截图是空的`, url }
      const y = (await runInPage<number>(page, 'Math.round(scrollY)')) ?? i * vh
      const size = image.getSize()
      const path = join(o.dir, `tile${i}.jpg`)
      await writeFile(path, image.toJPEG(90))
      tiles.push({ path, y, w: size.width, h: size.height })
      // 这一屏有东西在动（首屏动画、自动播放的示例视频、GIF）：真录几秒
      if (live.length < MAX_LIVE && (await hasMotion(tracker, 1500))) {
        const rec = await recordPaints(tracker, join(o.dir, `live${i}.mp4`), LIVE_SEC)
        if (rec) live.push({ path: rec.path, y, w: rec.w, h: rec.h, sec: rec.sec })
      }
    }
    if (!tiles.length) return { ok: false, message: '一屏都没截到', url }
    const scale = tiles[0].w / (meta.width || VIEW_W)
    const height = Math.min(meta.scrollHeight || total, (tiles[tiles.length - 1]?.y ?? 0) + vh)
    tracker.stop()
    tracker = null
    if (win && !win.isDestroyed()) win.destroy()
    win = null
    const faviconPath = !o.isGithub && meta.favicon ? await downloadTo(meta.favicon, o.dir, 'favicon').catch(() => undefined) : undefined
    const examples = await collectExamples(meta, o.dir, o.isGithub)
    return {
      ok: true,
      message: `录了 ${tiles.length} 屏（${meta.width}×${height} CSS 像素）${live.length ? `，其中 ${live.length} 屏在动、录了视频` : ''}，认出 ${meta.targets.length} 个元素${examples.length ? `、${examples.length} 个示例` : ''}`,
      url,
      finalUrl: meta.href,
      title: meta.title,
      siteName: meta.siteName,
      description: meta.description,
      width: meta.width || VIEW_W,
      viewH: vh,
      scale: Math.round(scale * 1000) / 1000,
      height,
      scrollHeight: meta.scrollHeight,
      bg: meta.bg,
      tiles,
      ...(live.length ? { live } : {}),
      ...(examples.length ? { examples } : {}),
      targets: meta.targets.filter((t) => t.y < height - 4),
      ...(faviconPath ? { faviconPath } : {})
    }
  } catch (error) {
    return { ok: false, message: `录网页失败：${error instanceof Error ? error.message : String(error)}`, url }
  } finally {
    tracker?.stop()
    if (win && !win.isDestroyed()) win.destroy()
  }
}

/** 页面上的示例视频 / GIF / 大图：视频和 GIF 优先，最多 5 个；两个一起下 */
async function collectExamples(meta: Collected, dir: string, isGithub: boolean): Promise<TourExample[]> {
  // 讲协议 / 价格 / 客户 logo / 答疑那几块的配图不是「这个项目能做出来的东西」，开场不放
  const NOT_EXAMPLE = /licen[cs]e|pricing|price|faq|question|support|contact|company|companies|sponsor|customer|testimonial|trusted|team|expert|newsletter|community|careers|协议|价格|常见问题|客户|赞助/i
  const hits = (meta.media ?? []).filter((m) => m && m.src && !NOT_EXAMPLE.test(m.label || ''))
  const moving = hits.filter((m) => m.kind !== 'image')
  const still = hits.filter((m) => m.kind === 'image')
  const want = [...moving.slice(0, 5), ...still.slice(0, Math.max(0, 3 - Math.min(3, moving.length)))]
  const bg = hexColor(meta.bg, isGithub ? '0xffffff' : '0x111111')
  const out: TourExample[] = []
  for (let i = 0; i < want.length; i += 2) {
    const batch = want.slice(i, i + 2)
    const done = await Promise.all(
      batch.map((m, k) =>
        within(prepareExample(m, join(dir, 'ex'), `ex${i + k}`, bg, isGithub ? 'readme' : 'site'), 90_000, '示例').catch((error: unknown) => {
          mainLog('repoTour', 'warn', '示例没下成', { src: m.src.slice(0, 160), error: error instanceof Error ? error.message : String(error) })
          return null
        })
      )
    )
    for (const x of done) if (x) out.push(x)
  }
  return out
}

/**
 * 等网页「真的画出来了」：three.js 这类示例页面打开以后还要下模型、贴图、HDR 环境图，固定等几秒录到的是一片黑。
 * 每 400 毫秒看一次：页面（含同源 iframe）的资源请求数不再变、画面里亮的像素够多（不是一片黑），并且这样稳住 1.6 秒才算好；
 * 最多等 maxMs（等不到也照录，返回 false）。
 */
async function settleExample(win: BrowserWindow, tracker: ReturnType<typeof paintTracker>, maxMs: number): Promise<boolean> {
  const COUNT = `(() => { let n = performance.getEntriesByType('resource').length; for (const f of document.querySelectorAll('iframe')) { try { n += f.contentWindow.performance.getEntriesByType('resource').length } catch { } } return n + (document.readyState === 'complete' ? 0 : 100000) })()`
  const end = Date.now() + maxMs
  let lastCount = -1
  let since = 0
  while (Date.now() < end) {
    await wait(400)
    if (win.isDestroyed()) return false
    const count = (await runInPage<number>(win, COUNT, 3000)) ?? -2
    const img = tracker.last()
    let lit = 0
    if (img) {
      const bmp = img.resize({ width: 96, quality: 'good' }).toBitmap()
      let n = 0
      for (let i = 0; i < bmp.length; i += 4) if (Math.max(bmp[i], bmp[i + 1], bmp[i + 2]) > 46) n += 1
      lit = n / Math.max(1, bmp.length / 4)
    }
    const ok = count === lastCount && count >= 0 && lit > 0.06
    lastCount = count
    if (!ok) {
      since = 0
      continue
    }
    if (!since) since = Date.now()
    if (Date.now() - since >= 1600) return true
  }
  mainLog('repoTour', 'warn', '示例网页等不到画面稳定，照录', { url: win.webContents.getURL().slice(0, 160) })
  return false
}

/**
 * 用户另给的示例：视频 / GIF / 图片地址直接下载转码；别的网址当网页打开，等画面加载好再录首屏 sec 秒。
 */
export async function captureTourExample(req: TourExampleRequest): Promise<TourExampleResult> {
  const url = str(req.url).trim()
  if (!/^https?:\/\//i.test(url)) return { ok: false, message: '示例要给 http(s) 开头的网址' }
  const label = str(req.label).slice(0, 40)
  // settle2：等画面加载好再录（旧缓存可能是一片黑，换个目录不复用）
  const dir = join(tourDir(), 'user', hash(`${url}|${CACHE_VERSION}|settle2|${num(req.wait) || 0}`))
  const cacheFile = join(dir, 'example.json')
  try {
    const st = await stat(cacheFile)
    if (Date.now() - st.mtimeMs < CACHE_MS) {
      const ex = JSON.parse(await readFile(cacheFile, 'utf8')) as TourExample
      if (existsSync(ex.path)) return { ok: true, message: '用的缓存', example: { ...ex, ...(label ? { label } : {}) } }
    }
  } catch {
    // 没缓存
  }
  const path = new URL(url).pathname.toLowerCase()
  const kind = /\.(mp4|webm|mov|m4v|mkv)$/.test(path) ? 'video' : /\.gif$/.test(path) ? 'gif' : /\.(png|jpe?g|webp|avif)$/.test(path) ? 'image' : ''
  let ex: TourExample | null = null
  if (kind) {
    ex = await prepareExample({ kind, src: url, w: 0, h: 0, y: 0, label: label || path.split('/').pop() || '示例' }, dir, 'ex', '0x111111', 'user')
    if (!ex) return { ok: false, message: `示例 ${url.slice(0, 80)} 没下载成或者转不了码` }
  } else {
    ex = await queued(async () => {
      let win: BrowserWindow | null = null
      let tracker: ReturnType<typeof paintTracker> | null = null
      try {
        const opened = await openTourPage(url, routeFor(url))
        win = opened.win
        if (opened.failed) return null
        tracker = paintTracker(win)
        await wait(1200)
        await win.webContents.insertCSS(TOUR_CSS).catch(() => undefined)
        // 3D / 动画示例要先下模型、贴图、环境图：等画面亮起来、网络请求停下来再录（固定等三秒，录到的常是一片黑）
        await settleExample(win, tracker, 18_000)
        await wait(Math.max(0, Math.min(10, num(req.wait) || 0)) * 1000 + 600)
        await mkdir(dir, { recursive: true })
        const title = (await runInPage<string>(win, 'document.title')) ?? ''
        const rec = await recordPaints(tracker, join(dir, 'page.mp4'), Math.max(3, Math.min(12, num(req.sec) || 6)))
        if (!rec) return null
        return liveAsExample(rec.path, rec.w, rec.h, rec.sec, label || title.slice(0, 30) || '示例', 'user')
      } finally {
        tracker?.stop()
        if (win && !win.isDestroyed()) win.destroy()
      }
    })
    if (!ex) return { ok: false, message: `示例网页 ${url.slice(0, 80)} 没录下来（打不开或者没画出来）` }
  }
  await writeFile(cacheFile, JSON.stringify(ex), 'utf8').catch(() => undefined)
  return { ok: true, message: `示例准备好了（${ex.kind === 'video' ? `${ex.sec} 秒视频` : '图片'}）`, example: ex }
}
