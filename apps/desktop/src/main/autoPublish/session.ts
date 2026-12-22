import type { SessionAction } from '../../shared/accountDesk'
import type { DesktopNode, DesktopPage, DesktopUi } from './douyinUi'
import { setTimeout as delay } from 'node:timers/promises'

export class SwitchLoginRequired extends Error {
  readonly current: string
  constructor(current: string) { super('此页面需要先退出当前账号再登录'); this.current = current }
}
type EntryOptions = { signal: AbortSignal; step: (message: string) => void }
type Failure = { stale?: boolean; dispatched?: boolean; disconnected?: boolean }
const confirmBlocker = /^(请完成验证|请完成安全验证|安全验证|拖动滑块|请验证身份|请完成手机验证|请先验证|身份验证|请勿重复发布)/
const accountLogin = /^(登录|立即登录|扫码登录|登录抖音|登录后发布|请先登录|登录\/注册|验证码登录|密码登录)$/
const isDraft = (p: DesktopPage): boolean => /\/(edit|post)(\/|$)/.test(new URL(p.url).pathname) ||
  p.nodes.some(n => n.kind === 'Edit' && n.name.includes('填写作品标题'))

function checkSource(p: DesktopPage): URL {
  const u = new URL(p.url)
  if (u.username || u.password || !['https://creator.douyin.com', 'https://www.douyin.com'].includes(u.origin))
    throw new Error('当前不是抖音官方页面')
  if (isDraft(p)) throw new Error('请先处理未完成的稿件，未切换账号')
  if (p.nodes.some(n => confirmBlocker.test(n.name.trim())))
    throw new Error('平台要求本人验证，已暂停，请在抖音完成验证')
  return u
}
function homeOwner(p: DesktopPage): string {
  const u = new URL(p.url)
  const self = u.origin === 'https://www.douyin.com' && /^\/user\/self\/?$/.test(u.pathname)
  const home = u.origin === 'https://creator.douyin.com' && /^\/creator-micro\/home\/?$/.test(u.pathname)
  if (!self && !home) return ''
  const mark = p.nodes.findIndex(n => n.kind === 'Text' && /^抖音号(?:[：:]|$)/.test(n.name.trim()))
  if (mark < 1) return ''
  const rows = p.nodes.slice(0, mark).filter(n => n.kind === 'Text' || home && n.kind === 'Button')
  if (home) return rows.at(-1)?.name.trim() || ''
  const follow = rows.map(n => n.name.trim()).lastIndexOf('关注')
  return follow > 0 ? rows[follow - 1].name.trim() : ''
}
async function readPage(ui: DesktopUi, signal?: AbortSignal): Promise<DesktopPage> {
  // 网页导航与桌面主页退出后的文档会多次重建。只重读，绝不在这里点击。
  for (let i = 0; ; i++) {
    signal?.throwIfAborted()
    try {
      const p = await ui.scan()
      if (p.url && Array.isArray(p.nodes)) return p
      throw Object.assign(new Error('抖音正在切换页面'), { stale: true })
    } catch (e) {
      if (!(e as Failure)?.stale || i >= 8) throw e
      await delay(Math.min(550, 120 + i * 80), undefined, { signal })
    }
  }
}

/** 发布流程只绑定已有创作者页。身份交给紧接着的上传前核验，不重复进首页。
 * 其他调用者仍用独立的个人页核对。新入口只从已有 Edge 的抖音搜索结果进入。 */
export async function openEdgeCreator(ui: DesktopUi, account: string, searchEntry = false, posting?: EntryOptions): Promise<DesktopPage> {
  if (!account.trim()) throw new Error('请先指定抖音账号')
  const signal = posting?.signal
  signal?.throwIfAborted()
  if (posting && !searchEntry) {
    let bound = false
    try {
      await ui.act('attachEdge')
      bound = true
    } catch (e) {
      // 仅「未找到」允许走个人页。多个窗口、遮挡、验证、已有草稿等不能换入口。
      if (!(e instanceof Error) || e.message !== '请从「我的」主页进入创作者中心') throw e
    }
    if (bound) {
      const p = await readPage(ui, signal)
      if (checkSource(p).origin !== 'https://creator.douyin.com') throw new Error('当前不是创作者中心')
      posting.step('复用已有 Edge 创作者中心，核对当前账号')
      return p
    }
  }
  const state = await runSession(ui, true, account, 'check', undefined, searchEntry, signal)
  if (!state.includes('已核对')) throw new Error(state)
  let p = await readPage(ui, signal)
  // 个人页模式不会返回输入框值。在交给填表流程时切回创作者模式。
  const creator = async (): Promise<DesktopPage> => {
    await ui.act('attachEdge')
    const next = await readPage(ui, signal)
    if (checkSource(next).origin !== 'https://creator.douyin.com') throw new Error('未进入官方创作者中心')
    return next
  }
  if (checkSource(p).origin === 'https://creator.douyin.com') return posting ? creator() : p
  for (let attempt = 0; attempt < 2; attempt++) {
    signal?.throwIfAborted()
    if (homeOwner(p) !== account || p.nodes.some(n => accountLogin.test(n.name.trim())))
      throw new Error('抖音「我的」昵称或登录状态已改变，已停止')
    const entry = p.nodes.filter(n => n.name === '投稿' && ['Text','Button','Hyperlink'].includes(n.kind))
    if (entry.length !== 1) throw new Error('未定位到唯一的投稿入口')
    let safeToClickAgain = false, uncertain = false
    try {
      await ui.act('creatorEdge', entry[0])
    } catch (e) {
      const error = e as Failure
      if (!error.stale && !error.disconnected && !/正在切换页面|未从页面按钮进入|未进入官方创作者中心/.test(String(e))) throw e
      uncertain = true
      safeToClickAgain = error.dispatched === false
      posting?.step('投稿入口切换中，先检查创作者中心是否已打开')
    }
    // 点击返回过早时，原来「我的」和新页面都可能暂时存在。
    for (let i = 0; i < 16; i++) {
      p = await readPage(ui, signal)
      if (checkSource(p).origin === 'https://creator.douyin.com') return uncertain ? creator() : p
      if (safeToClickAgain && homeOwner(p) === account && i >= 1) break
      if (homeOwner(p) && homeOwner(p) !== account) throw new Error('账号已改变，未继续进入投稿')
      await delay(320, undefined, { signal })
    }
    if (!safeToClickAgain) break
  }
  throw new Error('投稿入口已操作，未能确认创作者中心，保留当前窗口')
}
// 仅操作平台可见的登录和账号菜单。不会接触密码框、验证码、二维码或 Cookie。
export async function runSession(ui: DesktopUi, edge: boolean, account: string, action: SessionAction, confirmedFrom?: string, searchEntry = false, signal?: AbortSignal): Promise<string> {
  if (!account.trim() || !['check', 'login', 'logout', 'switch'].includes(action)) throw new Error('无效的账号操作')
  signal?.throwIfAborted()
  await ui.act(edge ? (searchEntry || action === 'switch' || action === 'logout' ? 'edgeSearch' : 'sessionEdge') : 'sessionDesktop')
  const read = async (): Promise<DesktopPage> => {
    const p = await readPage(ui, signal)
    const u = checkSource(p)
    if (!edge && u.hostname !== 'www.douyin.com')
      throw new Error('请打开抖音桌面版「我的」主页，不能从投稿窗口操作账号')
    if (edge && action === 'switch' && u.hostname !== 'www.douyin.com')
      throw new Error('请在 Edge 打开抖音「我的」主页，不能从投稿窗口切换账号')
    return p
  }
  const exact = (p: DesktopPage, re: RegExp): DesktopNode | undefined => {
    const rows = p.nodes.filter(n => n.kind !== 'Edit' && re.test(n.name.trim()))
    return rows.length === 1 ? rows[0] : undefined
  }
  const login = /^(登录|立即登录|扫码登录|登录抖音|登录后发布|请先登录|登录\/注册)$/
  const exit = /^(退出登录|退出登陆|退出账号)$/
  const swap = /^(切换账号|切换帐号|账号切换|切换账户)$/
  const until = async (ok: (v: DesktopPage) => boolean, attempts = 12): Promise<DesktopPage> => {
    let latest: DesktopPage | undefined
    for (let i = 0; i < attempts; i++) {
      await delay(i < 2 ? 175 : 330, undefined, { signal })
      try { latest = await read() } catch (e) { if ((e as { stale?: boolean }).stale) continue; throw e }
      if (ok(latest)) return latest
    }
    if (!latest) throw new Error('页面正在切换，请稍后核对登录')
    return latest
  }
  // 只允许重查导航是否到达。退出、登录、确认、选账号不经过导航重试。
  async function navigate(n: DesktopNode, page: DesktopPage, ready: (p: DesktopPage) => boolean): Promise<DesktopPage> {
    for (let attempt = 0; ; attempt++) {
      signal?.throwIfAborted()
      try { await ui.act('click', n) }
      catch (err) {
        if (!(err as Failure)?.stale && !(err as Failure)?.disconnected) throw err
      }
      const next = await until(p => ready(p) || !!exact(p, login), 16)
      if (ready(next) || exact(next, login) || next.url !== page.url || attempt >= 1) return next
      const again = next.nodes.filter(row => row.kind === n.kind && row.name === n.name)
      if (again.length !== 1) return next
      n = again[0]
    }
  }
  let page = await read()
  if (!page.nodes.length || page.nodes.some(n => /^加载中/.test(n.name)) && !page.nodes.some(n => n.name.includes('抖音号'))) {
    page = await until(p => p.nodes.some(n => /^(抖音号|一键登录|登录|我的)/.test(n.name)), 36)
  }
  const self = (p: DesktopPage): boolean => /^\/user\/self\/?$/.test(new URL(p.url).pathname)
  const creator = (p: DesktopPage): boolean => new URL(p.url).hostname === 'creator.douyin.com'
  const home = (p: DesktopPage): boolean => creator(p) && /^\/creator-micro\/home\/?$/.test(new URL(p.url).pathname)
  if (!creator(page) && !self(page) && !exact(page, login)) {
    const me = page.nodes.find(n => n.kind === 'Hyperlink' && n.name === '我的')
    if (me) {
      page = await navigate(me, page, p => self(p) && !!homeOwner(p))
    }
  }
  if (edge && creator(page) && !home(page)) {
    const back = page.nodes.filter(n=>n.kind === 'Button' && n.name === '返回内容管理')
    if (back.length===1) {
      page=await navigate(back[0],page,p=>new URL(p.url).pathname.endsWith('/content/manage') && p.nodes.some(n=>n.kind==='MenuItem' && n.name==='首页'))
    }
  }
  const entry = page.nodes.find(n => n.kind === 'MenuItem' && n.name === '首页')
  if (creator(page) && !home(page) && entry && !exact(page, login)) {
    page = await navigate(entry, page, p => home(p) && !!homeOwner(p))
  }
  const owner = homeOwner
  const signedIn = (p: DesktopPage): boolean => owner(p) === account
  const label = (edge ? 'Edge 网页版' : '桌面版') + ' · ' + account
  const verified = label + ' 已核对，上传前会再次检查'
  // 两端「上次登录」里的按钮同名。只认抖音官网个人页中紧跟目标昵称的官方按钮。
  // 仅对原生适配器确认没有发送鼠标事件的瞬态错误重定位，退出和已执行的一键登录都不回放。
  const preClick = (err: unknown): boolean => !(err as Failure)?.dispatched &&
    (!!(err as Failure)?.stale || err instanceof Error && /^(控件不可见，|控件已变化或不可用，)/.test(err.message))
  const quick = async (p: DesktopPage, retry = 0): Promise<string | undefined> => {
    if (creator(p) || (edge && !self(p)) || owner(p) || !p.nodes.some(n => n.name === '登录其他账号') ||
        !p.nodes.some(n => n.name === '一键登录') || !p.nodes.some(n => n.name === '登录即同意')) return
    const rows = p.nodes.filter((n, i, all) => n.name === '一键登录' &&
      all[i - 1]?.id === 'douyin_login_comp_btn_id' && all[i - 2]?.kind === 'Text' && all[i - 2].name.trim() === account)
    if (rows.length > 1) throw new Error('发现多个同名账号，已停止一键登录')
    if (rows.length === 0) return '没有找到「' + account + '」的唯一一键登录入口，请选择登录其他账号并完成验证'
    try { await ui.act('click', rows[0]) }
    catch (err) {
      if (!preClick(err) || retry >= 2) throw err
      const next = await until(v => !!owner(v) || v.nodes.some(n => n.name === '一键登录'))
      if (signedIn(next)) return verified
      if (owner(next) || next.url !== p.url) throw new Error('登录页已改变，请重新核对账号')
      return quick(next, retry + 1)
    }
    const result = await until(v => !!owner(v) || v.nodes.some(n => /请完成验证|扫码登录|验证码登录|安全验证/.test(n.name)), 48)
    if (signedIn(result)) return verified
    if (owner(result)) throw new Error('当前昵称与目标不一致，已停止登录操作')
    return '已选择「' + account + '」的一键登录，请完成平台验证，再核对登录'
  }
  const openLogin = async (p: DesktopPage): Promise<string | undefined> => {
    const saved = await quick(p)
    if (saved) return saved
    const open = exact(p, login)
    if (open && !p.nodes.some(n => /扫码登录|验证码登录|密码登录/.test(n.name))) {
      try { await ui.act('click', open) }
      catch (err) {
        if (!preClick(err)) throw err
        const next = await until(v => !!owner(v) || v.nodes.some(n => /一键登录|扫码登录|验证码登录/.test(n.name)))
        if (signedIn(next)) return verified
        if (owner(next)) throw new Error('当前昵称与目标不一致，未继续')
        const recovered = await quick(next)
        if (recovered) return recovered
        const again = exact(next, login)
        if (!again || !self(next) || next.nodes.some(n => /一键登录|扫码登录|验证码登录|密码登录/.test(n.name))) throw err
        await ui.act('click', again)
      }
      if (!edge || self(p)) return quick(await until(v => v.nodes.some(n => /一键登录|扫码登录|验证码登录|密码登录/.test(n.name))))
    }
  }
  if ((self(page) || home(page)) && !owner(page) && !page.nodes.some(n => /登录/.test(n.name)))
    page = await until(v => !!owner(v) || v.nodes.some(n => /登录/.test(n.name)), 36)
  const sign = exact(page, login)
  if (sign || page.nodes.some(n => /扫码登录|验证码登录|密码登录|^一键登录$/.test(n.name))) {
    if (action === 'check' || action === 'logout') return '当前窗口未登录'
    const result = await openLogin(page)
    if (result) return result
    return '请在抖音窗口完成「' + account + '」的扫码或验证，再点「核对登录」'
  }
  if (!edge && (!self(page) || !owner(page))) throw new Error('未核实抖音桌面版「我的」主页昵称，请打开自己的账号主页后重试')
  if (action === 'check') return signedIn(page) ? verified : owner(page)
    ? '当前登录「' + owner(page) + '」，目标「' + account + '」，请先切换账号'
    : label + ' 未核对成功，请检查创作者首页昵称'
  if (action !== 'logout' && signedIn(page)) return verified
  if (action === 'logout' && !signedIn(page)) throw new Error('未核实当前登录的是「' + account + '」，已取消退出')
  if (action === 'login') return '平台已登录其他账号，请选择「切换到此账号」'
  const originalOwner = owner(page)
  if (confirmedFrom && originalOwner !== confirmedFrom) throw new Error('平台账号已改变，已停止切换')
  const wanted = action === 'logout' || confirmedFrom ? exit : swap
  const menuReady = (p: DesktopPage) => !!exact(p, wanted) || !!exact(p, exit)
  if (!exact(page, wanted)) {
    const menu = page.nodes.find(n => n.id === 'header-avatar')
      ?? (edge ? page.nodes.find(n => /avatar|user-menu|userMenu/.test(n.id || '')) : undefined)
      ?? exact(page, /^(头像|个人头像|用户头像|个人中心|账号菜单|个人设置|设置与隐私)$/)
      ?? page.nodes.find(n => n.kind === 'Image' && n.name === account)
    if (menu) {
      await ui.act('hover', menu)
      page = await until(menuReady)
      if (!menuReady(page)) {
        const opener = page.nodes.find(n => n.id === 'header-avatar' && n.kind === 'Group') ?? exact(page, /^(账号菜单|个人设置|设置与隐私)$/)
        if (opener) { await ui.act('click', opener); page = await until(menuReady) }
      }
    }
  }
  const control = exact(page, wanted)
  if (!edge && (!self(page) || owner(page) !== originalOwner)) throw new Error('账号主页已变化，已停止切换')
  if (!control && action === 'switch' && exact(page, exit) && owner(page)) throw new SwitchLoginRequired(owner(page))
  if (confirmedFrom && owner(page) !== confirmedFrom) throw new Error('平台账号已改变，已停止切换')
  if (!control) throw new Error('没有找到唯一的「' + (action === 'logout' ? '退出登录' : '切换账号') + '」。请在平台展开头像菜单后重试，未清除登录信息')
  if (action === 'logout' && !signedIn(page)) throw new Error('账号页面已变化，已停止退出')
  try { await ui.act('click', control) }
  catch (err) {
    if (!preClick(err)) throw err
    const fresh = await read()
    if (!self(fresh) || !originalOwner || owner(fresh) !== originalOwner) throw err
    const avatar = fresh.nodes.find(n => n.id === 'header-avatar')
    if (avatar) await ui.act('hover', avatar)
    const next = await until(v => !!exact(v, wanted))
    const button = exact(next, wanted)
    if (!self(next) || owner(next) !== originalOwner || !button) throw err
    await ui.act('click', button)
  }
  if (action === 'logout' || confirmedFrom) {
    page = await until(p => !!exact(p, login) || p.nodes.some(n => /确定.*退出|确认.*退出|是否.*退出/.test(n.name)))
    const yes = exact(page, /^(确认退出|确定退出|确认|确定|退出)$/) ?? exact(page, /^退出登录$/)
    if (yes && page.nodes.some(n => /确定.*退出|确认.*退出|是否.*退出/.test(n.name)) && (yes.kind === 'Button' ||
        (yes.kind === 'Text' && !!exact(page, /^取消$/) && /^(退出|确定|确认退出|确定退出)$/.test(yes.name)))) {
      // 退出确认后页面可能立即销毁，不能再次退出或直接重放登录。
      try { await ui.act('click', yes) }
      catch (e) { if (!(e as Failure)?.dispatched || !(e as Failure)?.stale && !(e as Failure)?.disconnected) throw e }
      page = await until(p => !!exact(p, login) || p.nodes.some(n => n.name === '一键登录'), 24)
    }
    if (confirmedFrom) {
      // 退出后主页会二次重载。只刷新页面引用，不能重试已经执行的点击。
      if (!edge && !owner(page)) {
        await delay(440, undefined, { signal })
        page = await until(p => !!owner(p) || p.nodes.some(n => /^(一键登录|扫码登录|验证码登录|登录)$/.test(n.name)))
        if (signedIn(page)) return verified
        if (owner(page)) throw new Error('登录状态已变化，请核对当前主页')
      }
      const result = await openLogin(page)
      if (result) return result
      return '请在平台确认已退出「' + confirmedFrom + '」并扫码登录「' + account + '」，然后核对登录'
    }
    return exact(page, login) ? label + ' 已退出' : '请在平台确认退出，再点「核对登录」检查结果'
  }
  const picker = (p: DesktopPage): boolean => p.nodes.some(n => /^(添加账号|登录其他账号|添加新账号|选择账号|切换至其他账号)$/.test(n.name))
  page = await until(picker)
  if (signedIn(page)) return verified
  if (picker(page)) {
    const targets = page.nodes.filter(n => ['Button', 'ListItem', 'MenuItem'].includes(n.kind) && n.name.replace(/^@/, '').trim() === account)
    const add = exact(page, /^(添加账号|登录其他账号|添加新账号|切换至其他账号)$/)
    if (targets.length === 1 || (!targets.length && add)) {
      await ui.act('click', targets[0] || add)
      page = await until(p => signedIn(p) && !picker(p) || !!exact(p, login))
      if (signedIn(page) && !picker(page)) return verified
    }
  }
  return '请在抖音选择「' + account + '」或完成登录，再点「核对登录」。未上传任何作品'
}
