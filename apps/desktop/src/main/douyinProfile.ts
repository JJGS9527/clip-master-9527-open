import { BrowserWindow, session, type WebContents } from 'electron'
import { setTimeout as delay } from 'node:timers/promises'
import type { DouyinPost, DouyinProfile, DouyinProfileProgress } from '../shared/douyinDownload'
import { resolveProfileId } from './douyinDownload'

// 只读作品栏中的可见作品卡。页面底部另有其他作者的热门推荐，绝不回退到全页链接。
const snapshot = String.raw`(() => {
  const list = document.querySelector('[data-e2e="user-post-list"]')
  const info = document.querySelector('[data-e2e="user-info"]')
  const author = (info?.querySelector('h1')?.innerText || document.title.replace(/的抖音\s*[-–].*$/, '')).trim().slice(0,80)
  const count = document.querySelector('[data-e2e="user-tab-count"]')?.innerText.trim()
  const total = /^\d+$/.test(count) ? Number(count) : undefined
  const visible = list && list.getClientRects().length && !list.closest('[aria-hidden="true"]')
  const posts = []
  const notes = []
  const cards = visible ? list.querySelectorAll('a[href]') : []
  let last
  for (const card of cards) {
    if (!card.getClientRects().length) continue
    const u = new URL(card.href, location.href)
    if (u.origin !== location.origin) continue
    const match = /^\/(video|note)\/(\d{15,20})\/?$/.exec(u.pathname)
    if (!match) continue
    last = card
    if (match[1] === 'note') { notes.push(match[2]); continue }
    const lines = card.innerText.split(/\n+/).map(t => t.trim()).filter(Boolean)
    const caption = lines.filter(t => !/^(置顶|新发布|刚刚|\d+(\.\d+)?[万亿]?|\d{1,2}:\d\d)$/.test(t)).join(' ')
    const title = (caption || card.querySelector('img')?.alt || card.title || '').slice(0,240)
    posts.push({id:match[2],title,pinned:lines.includes('置顶')})
  }
  const tail = visible ? list.innerText.slice(-240) : ''
  const wall = /登录后查看(更多)?作品|登录后查看更多|登录后继续浏览/.test(tail)
  const verify = !!document.querySelector('#captcha_container, #captcha-verify-container') ||
    /请完成安全验证|请完成下方验证|拖动滑块完成拼图/.test(document.body?.innerText.slice(-600) || '')
  const empty = /暂时没有作品|还没有发布作品|暂无作品|该用户设置了隐私|私密账号|账号已注销/.test((list || document.body)?.innerText || '')
  const end = /暂时没有更多了|没有更多(作品|内容)?了|已经到底了|到底啦/.test(tail)
  if (last && !wall && !verify && !end) {
    last.scrollIntoView({block:'end',behavior:'instant'})
    for (let el = list; el; el = el.parentElement) {
      if (el.scrollHeight > el.clientHeight+1 && /auto|scroll/.test(getComputedStyle(el).overflowY)) {
        el.scrollTop = el.scrollHeight
        break
      }
    }
  }
  return { author,total,posts,notes,wall,verify,empty,end }
})()`

type Snapshot = Pick<DouyinProfile,'author'|'total'|'posts'> & {
  notes: string[]; wall: boolean; verify: boolean; empty: boolean; end: boolean
}

const sessions = new WeakMap<WebContents, Electron.Session>()
function profileSession(sender: WebContents) {
  const current = sessions.get(sender)
  if (current) return current
  // 临时分区与编辑器及用户的浏览器隔离，不读写登录信息，关闭编辑器窗口后清空。
  const isolated = session.fromPartition('douyin-profile-' + sender.id, { cache: false })
  isolated.setPermissionRequestHandler((_wc, _permission, callback) => callback(false))
  isolated.setPermissionCheckHandler(() => false)
  isolated.on('will-download', event => event.preventDefault())
  sessions.set(sender, isolated)
  sender.once('destroyed', () => { void isolated.clearStorageData().catch(() => {}) })
  return isolated
}

export async function listDouyinProfile(
  sender: WebContents, link: string, interactive: boolean, signal: AbortSignal,
  report: (p: DouyinProfileProgress) => void
): Promise<DouyinProfile> {
  const profileId = await resolveProfileId(link, signal)
  signal.throwIfAborted()
  const target = 'https://www.douyin.com/user/' + profileId
  const matches = (href: string) => {
    try {
      const u = new URL(href)
      return u.origin === 'https://www.douyin.com' && !u.username && !u.password &&
        u.pathname.replace(/\/$/, '') === '/user/' + profileId
    } catch { return false }
  }
  const win = new BrowserWindow({
    width: 1280, height: 860, show: interactive, autoHideMenuBar: true,
    title: '抖音官网 · 只读取作品列表',
    webPreferences: {
      session: profileSession(sender), sandbox: true, contextIsolation: true,
      nodeIntegration: false, webSecurity: true, backgroundThrottling: false
    }
  })
  const web = win.webContents
  web.setAudioMuted(true)
  web.setWindowOpenHandler(() => ({ action: 'deny' }))
  web.on('will-navigate', (event, href) => { if (!matches(href)) event.preventDefault() })
  web.on('will-redirect', (event, href, _inPlace, isMainFrame) => { if (isMainFrame && !matches(href)) event.preventDefault() })
  const destroy = () => { if (!win.isDestroyed()) win.destroy() }
  signal.addEventListener('abort', destroy, { once: true })
  const found = new Map<string, DouyinPost>()
  const notes = new Set<string>()
  let author = '', total: number | undefined, login = false
  let reason = '', failure = '', lastProgress = '', idle = Date.now()
  const start = idle
  try {
    void web.loadURL(target).catch(e => { if (e.code !== 'ERR_ABORTED') failure = '抖音主页加载失败，请检查网络或稍后重试' })
    while (true) {
      await delay(850, undefined, { signal })
      if (win.isDestroyed()) { reason = '已关闭主页窗口'; break }
      if (failure) { reason = failure; break }
      if (Date.now() - start > (interactive ? 400_000 : 175_000)) { reason = '已到本次读取时限，可能还有更多作品'; break }
      if (!matches(web.getURL())) {
        if (Date.now() - idle > 20000) { reason = '无法打开指定博主主页，请核对链接'; break }
        continue
      }
      let page: Snapshot
      try {
        page = await web.executeJavaScriptInIsolatedWorld(1001, [{ code: snapshot }])
      } catch {
        signal.throwIfAborted()
        if (Date.now() - idle > 20000) { reason = '无法读取作品栏，页面可能正在验证或已改版'; break }
        continue
      }
      if (web.isDestroyed() || !matches(web.getURL())) continue
      const before = found.size + notes.size
      if (page.author && page.author !== '抖音') author = page.author
      if (page.total) total = page.total
      for (const p of page.posts) if (!found.get(p.id)?.title) found.set(p.id, p)
      for (const id of page.notes) notes.add(id)
      const seen = found.size + notes.size
      if (before !== seen) idle = Date.now()
      login = page.wall || page.verify
      const progress = { count: found.size, total, waiting: login }
      const token = JSON.stringify(progress)
      if (token !== lastProgress) { report(progress); lastProgress = token }
      if (total && seen >= total) { login = false; break }
      if (login) {
        if (!interactive) { reason = '抖音要求登录或验证后才能继续读取'; break }
        idle = Date.now()
        continue
      }
      if (page.end || (page.empty && !seen && Date.now() - idle > 4000)) break
      if (Date.now() - idle > (seen ? 8000 : 17000)) {
        reason = '页面没有继续加载，可能还有更多作品'
        break
      }
    }
    signal.throwIfAborted()
    if (!found.size && !login) throw new Error(notes.size ? '主页只读到图文作品' :
      reason || '未读到公开视频，请确认主页有效且作品可见')
    const note = [reason, notes.size ? '已排除 ' + notes.size + ' 条图文' : ''].filter(Boolean).join('。')
    return { profileId, author: author || '抖音博主', posts: [...found.values()], total, login, note }
  } finally {
    signal.removeEventListener('abort', destroy)
    destroy()
  }
}
