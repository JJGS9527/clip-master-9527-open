import { setTimeout as sleep } from 'node:timers/promises'
import type { DouyinDesktopOptions, PublishCopy } from '../../shared/autoPublish'
import type { DesktopNode, DesktopPage, DesktopUi } from './douyinUi'

export type DesktopTask = DouyinDesktopOptions & {
  video: string
  landscape: string
  portrait: string
  copy: PublishCopy
  visibility: '公开' | '仅自己可见' | '好友可见'
  allowDownload: boolean
  autoSubmit: boolean
  edge?: boolean
  directEdge?: boolean
  requireAccountBeforeUpload?: boolean
  resumeDraft?: boolean
  /** 仅在本次发布中持有。应用重启后只能核对回执或由用户核对原稿。 */
  originalDraft?: string
  onDraft?: (key: string) => void
  onUploadStart?: () => void
}

const AI = '内容由AI生成'
const plain = (s: string): string => s.replace(/[\s\u200b\ufeff]/g, '')
const route = (p: DesktopPage, name: string): boolean => {
  if (p.url === 'home') return false
  const u = new URL(p.url)
  return u.origin === 'https://creator.douyin.com' && u.pathname.replace(/\/$/, '') === '/creator-micro/content/' + name
}
const home = (p: DesktopPage): boolean => /^https:\/\/creator\.douyin\.com\/creator-micro\/home\/?(?:[?#]|$)/.test(p.url)
const manage = (p: DesktopPage): boolean => route(p, 'manage')
const post = (p: DesktopPage): boolean => route(p, 'post/video')
const find = (p: DesktopPage, name: string, kind = 'Text'): DesktopNode | undefined =>
  p.nodes.find(n => n.kind === kind && n.name.trim() === name)
const has = (p: DesktopPage, name: string, kind?: string): boolean => Boolean(find(p, name, kind))
const title = (p: DesktopPage): DesktopNode | undefined => p.nodes.find(n => n.kind === 'Edit' && n.name.includes('填写作品标题'))
// 按完整的文本节点匹配。标签可拆成多段，但不能把带额外前后缀的另一份文案认成原稿。
function descriptionMatches(p: DesktopPage, body: string): boolean {
  const expected = plain(body)
  const end = p.nodes.findIndex(n => /^\d+\/1000$/.test(plain(n.name)))
  if (!expected) return end < 0 || plain(p.nodes[end].name) === '0/1000'
  if (end >= 0 && plain(p.nodes[end].name) === '0/1000') return false
  const parts = (end >= 0 ? p.nodes.slice(0,end) : p.nodes)
    .filter(n => n.kind === 'Text' || n.kind === 'Hyperlink' || (n.kind === 'Edit' && n !== title(p)))
    .map(n => plain(n.value || n.name)).filter(Boolean)
  for (let i = 0; i < parts.length; i++) {
    if (!expected.startsWith(parts[i])) continue
    let value = ''
    for (let j = i; j < parts.length && value.length < expected.length; j++) {
      value += parts[j]
      if (value === expected) return true
      if (!expected.startsWith(value)) break
    }
  }
  return false
}
const loggedOut = (p: DesktopPage): boolean => p.nodes.some(n => /^(扫码登录|登录后发布|请先登录|登录抖音|登录|登录\/注册|验证码登录|密码登录)$/.test(n.name))


type WindowError = { stale?: boolean; disconnected?: boolean; dispatched?: boolean }
const changed = (e: unknown): boolean => Boolean((e as WindowError)?.stale || (e as WindowError)?.disconnected)
const entered = (e: unknown): boolean => (e as WindowError)?.dispatched === true
const blocked = /^(请完成验证|请完成安全验证|安全验证|拖动滑块|请验证身份|身份验证|请完成手机验证|请先验证|发布失败|上传失败|视频上传失败|投稿过于频繁|今日发布数量已达上限|请勿重复发布)/
const workingPage = (p: DesktopPage): boolean => /^https:\/\/creator\.douyin\.com\/creator-micro\//.test(p.url)
const draft = (p: DesktopPage): boolean => Boolean(title(p) || /\/(?:edit|post)(?:[/?#]|$)/.test(p.url))
const profileName = (p: DesktopPage): string => {
  if (manage(p)) return p.creatorOwner?.trim() || ''
  if (!home(p)) return ''
  const marker = p.nodes.findIndex(n => n.kind === 'Text' && /^抖音号(?:[：:]|$)/.test(n.name.trim()))
  return marker < 1 ? '' : p.nodes.slice(0, marker).filter(n => n.kind === 'Text' || n.kind === 'Button').at(-1)?.name.trim() || ''
}
function usable(p: DesktopPage): void {
  if (!workingPage(p)) throw new Error('当前窗口不是抖音创作者中心，已停止')
  if (loggedOut(p)) throw new Error('请先在目标抖音窗口完成登录')
  const blocker = p.nodes.find(n => blocked.test(n.name.trim()))
  if (blocker) throw new Error('抖音提示「' + blocker.name + '」，请到抖音窗口处理')
}
function countReceipts(p: DesktopPage, expected: string): number {
  return p.nodes.filter(n => n.kind === 'Button' && plain(n.name) === expected).length
}
// 只重读快照。窗口切换期间不能拿上一次扫描的控件继续输入。
async function stableRead(ui: DesktopUi, signal: AbortSignal, step?: (label: string) => void): Promise<DesktopPage> {
  for (let i = 0; ; i++) {
    signal.throwIfAborted()
    try {
      const p = await ui.scan()
      signal.throwIfAborted()
      if (p?.url && Array.isArray(p.nodes)) return p
      throw Object.assign(new Error('抖音正在切换页面'), { stale: true })
    } catch (e) {
      if (!(e as WindowError)?.stale || i >= 8) throw e
      if (i === 1) step?.('页面切换中 · 重新读取当前窗口')
      await sleep(Math.min(550, 100 * (i + 1)), undefined, { signal })
    }
  }
}

export async function probeDesktop(ui: DesktopUi): Promise<string> {
  await ui.act('probe')
  const page = await ui.scan()
  if (page.url === 'home') return '已识别抖音桌面版和「投稿」入口。运行任务时会进入创作者中心。'
  if (loggedOut(page)) throw new Error('请先在抖音桌面版登录')
  if (post(page)) throw new Error('创作者中心有在编辑的作品，请先处理并回到内容管理')
  if (!has(page, '作品发布', 'Button') && !has(page, '上传视频', 'Button')) throw new Error('请先打开抖音桌面版的创作者中心')
  return '已连接抖音桌面版的创作者中心，已找到作品发布入口'
}

/** 只把明确的页面状态当作完成信号。超时、选择器失效、主动停止都不能推进到下一次点击。 */
export async function fillDesktop(
  ui: DesktopUi, task: DesktopTask, signal: AbortSignal, step: (label: string) => void,
  beforeSubmit: () => void, confirmPublish?: (coverAdvice?: string) => Promise<boolean>, initial?: DesktopPage
): Promise<{ submitted: boolean; message: string }> {
  const { account, collection, episode, declareAi, copy } = task
  const body = [copy.description.replace(/[\r\n]+/g, ' '), ...copy.tags.map(t => '#' + t)].filter(Boolean).join(' ')
  const full = plain(copy.title + body)
  const listed = (p: DesktopPage): boolean => {
    const hits = countReceipts(p, full)
    if (hits > 1) throw new Error('同标题和文案的记录不唯一，请核对作品列表')
    return hits === 1
  }
  const emptyDescription = (p: DesktopPage): boolean => has(p, '添加作品简介') && p.nodes.some(n => plain(n.name) === '0/1000')
  const matchesCopy = (p: DesktopPage): boolean => title(p)?.value === copy.title && descriptionMatches(p, body)
  // 主页核验后，仍可能在上传或最终确认时换号。预览作者冲突时，即使正文中出现了目标昵称也要停。
  const verifyPreviewOwner = (p: DesktopPage): void => {
    if (!account || !post(p)) return
    const authors = p.nodes.filter(n => n.kind === 'Text' && n.name.includes('创作的原声 - @'))
    if (authors.some(n => n.name.split('创作的原声 - @')[0].trim() !== account))
      throw new Error('预览作者与目标账号不符，已停止操作')
  }
  const checkAccount = (p: DesktopPage): boolean => {
    verifyPreviewOwner(p)
    return !account || p.nodes.some(n => ['Text', 'Button', 'MenuItem'].includes(n.kind) &&
      (n.name.trim() === account || n.name.trim() === '@' + account))
  }
  const checkCollection = (p: DesktopPage): boolean => !collection || (has(p, collection) &&
    !has(p, '请选择合集') && p.nodes.some(n => n.kind === 'Text' && (episode ? n.name === `第${episode}集` : /^第\d+集$/.test(n.name))))
  const choosingAi = (p: DesktopPage): boolean => p.nodes.some(n => n.name.startsWith('请选择声明类型')) || has(p, AI, 'RadioButton')
  const checkAi = (p: DesktopPage): boolean => !choosingAi(p) && (declareAi ? has(p, AI) : !has(p, AI))
  const coversSaved = (p: DesktopPage): boolean => !has(p, '竖封面预览（3:4）') && !has(p, '选择封面') &&
    has(p, '横封面4:3') && has(p, '竖封面3:4') && !p.nodes.some(n => /双封面缺失|上传封面失败/.test(n.name))

  let page: DesktopPage
  const draftKey = (p: DesktopPage): string => post(p) && p.documentKey ? JSON.stringify([p.documentKey, p.url]) : ''
  let original = task.originalDraft || ''
  const read = async (): Promise<DesktopPage> => {
    const p = await stableRead(ui, signal, step)
    usable(p)
    if (original && post(p) && draftKey(p) !== original) throw new Error('原稿件页面已改变，未继续')
    if (account && profileName(p) && profileName(p) !== account)
      throw new Error('当前账号不是「' + account + '」，未继续。请先切换账号')
    verifyPreviewOwner(p)
    return p
  }
  const wait = async (label: string, ready: (p: DesktopPage) => boolean, ms = 45_000, onPending?: (p: DesktopPage) => Promise<void>, initial?: DesktopPage): Promise<DesktopPage> => {
    step(label)
    const start = Date.now()
    const until = start + ms
    let diagnosis = 0
    do {
      signal.throwIfAborted()
      const p = initial ?? await read()
      initial = undefined
      usable(p)
      if (p && Array.isArray(p.nodes) && p.url) {
        if (ready(p)) return p
        if (onPending) await onPending(p)
        const elapsed = Date.now() - start
        if (elapsed >= (diagnosis + 1) * 15_000) {
          diagnosis++
          const detail = p.nodes.map(n=>n.name.trim()).find(t=>/^(?:当前检测人数过多|已上传[：:]|正在上传|当前速度[：:]|转码中|检测中|作品检测中)/.test(t))
          const state = detail ? detail.slice(0,48) : post(p)
            ? !title(p) ? '已进入投稿页，尚未读到标题栏' : has(p,'作品未见异常') ? '作品已通过，等待封面' :
              label.startsWith('等待视频') ? '等待平台返回检测结果' : '正在复核原稿'
            : p.nodes.some(n => /^(加载中|正在加载)/.test(n.name)) ? '页面加载中' : '重新读取当前页面'
          step(label + ' · 已等 ' + Math.floor(elapsed / 1000) + ' 秒 · ' + state)
        }
      }
      await sleep(ms > 60_000 ? 750 : 300, undefined, { signal })
    } while (Date.now() < until)
    throw new Error('未能确认「' + label + '」，请检查抖音窗口')
  }
  // 页面按钮只在未开始编辑的工作页重定位，切换已到达目标页时不回放点击。
  async function navigation(label: string, ready: (p: DesktopPage) => boolean, menu?: string, initial?: DesktopPage, sourceUrl?: string): Promise<DesktopPage> {
    let retryAt = Date.now() + 5_000
    let retries = 0
    return wait(label, ready, 35_000, async p => {
      if (draft(p)) throw new Error('已发现未处理的稿件，请先核对，未重新上传')
      const failed = p.nodes.some(n => /^(加载失败|页面加载超时|网络异常|加载超时|网络开小差)/.test(n.name))
      if (!menu || retries >= 2 || (!failed || retries > 0) && Date.now() < retryAt) return
      const buttonNav = menu === '作品发布' || menu === '返回内容管理'
      if (buttonNav && (sourceUrl !== p.url || retries > 0)) return
      const entries = p.nodes.filter(n => n.kind === (buttonNav ? 'Button' : 'MenuItem') && n.name === menu)
      if (entries.length !== 1) return
      step(label + ' · 重新进入' + menu + ' ' + (++retries) + '/2')
      retryAt = Date.now() + 8_000 * retries
      try { await ui.act('click', entries[0]) }
      catch (e) { if (!changed(e)) throw e }
    }, initial)
  }
  const go = async (from: DesktopPage, name: string, kind: string, label: string, ready: (p: DesktopPage) => boolean): Promise<DesktopPage> => {
    if (draft(from)) throw new Error('发现未处理的稿件，已停止导航')
    const entries = from.nodes.filter(n => n.kind === kind && n.name.trim() === name)
    if (entries.length !== 1) throw new Error((name === '首页' ? '未能核对抖音账号，' : '') + '无法核实唯一的「' + name + '」入口')
    signal.throwIfAborted()
    try { await ui.act('click', entries[0]) }
    catch (e) {
      if (!changed(e) && !/控件已变化或不可用|控件不可见/.test(String(e))) throw e
      step('导航过渡 · 先核实「' + name + '」是否已到达')
    }
    return navigation(label, ready, kind === 'MenuItem' || name === '作品发布' || name === '返回内容管理' ? name : undefined, undefined, from.url)
  }
  const click = async (n: DesktopNode | undefined, label: string): Promise<void> => {
    signal.throwIfAborted()
    if (!n) throw new Error('未找到「' + label + '」')
    try {
      await ui.act('click', n)
    } catch (err) {
      // UIA 仅在真实点击前访问控件。重找时必须还是同一页、同一控件，且绝不重试发布。
      if (label === '发布' || entered(err) || !(err as { stale?: boolean }).stale) throw err
      const refreshed = await wait('重新定位「' + label + '」', p => p.url === page.url)
      const same = refreshed.nodes.filter(x => x.name === n.name && x.kind === n.kind && x.selected === n.selected)
      if (same.length !== 1 || (post(refreshed) && (!checkAccount(refreshed) || !matchesCopy(refreshed)))) throw err
      await ui.act('click', same[0])
    }
  }
  const button = (p: DesktopPage, name: string): Promise<void> => {
    const buttons = p.nodes.filter(n => n.kind === 'Button' && n.name.trim() === name)
    if (buttons.length > 1) throw new Error('检测到多个「' + name + '」按钮，已停止')
    return click(buttons[0], name)
  }
  const file = (path: string): Promise<void> => ui.act('file', undefined, path)
  const option = (p: DesktopPage, name: string): DesktopNode | undefined =>
    find(p, name, 'CheckBox') ?? find(p, name, 'RadioButton')
  const settings = [task.visibility, task.allowDownload ? '允许' : '不允许', '立即发布']

  if (task.directEdge && (!task.edge || !task.requireAccountBeforeUpload || !confirmPublish || !task.landscape || !task.portrait))
    throw new Error('网页直发需要核对账号、双封面和单条授权')
  if (task.edge && (task.autoSubmit || !account?.trim() || Boolean(task.landscape) !== Boolean(task.portrait)))
    throw new Error('Edge 仅支持核对昵称后填写，不可直接投稿或只上传单张封面')
  const writeTitle = async (label: string): Promise<DesktopPage> => {
    for (let attempt = 0; ; attempt++) {
      const field = title(page)
      if (!post(page) || !checkAccount(page) || !field || field.value || !emptyDescription(page))
        throw new Error('原稿件或标题已变化，未覆盖')
      let retryEmpty = false
      try {
        signal.throwIfAborted()
        await ui.act('title', field, copy.title)
      } catch (e) {
        // 只在明确未发送输入、原稿仍空白时允许重新定位。SetValue 回报不一致只读不重写。
        if (!changed(e) && !/输入值与任务不一致|控件已变化或不可用/.test(String(e))) throw e
        retryEmpty = (e as WindowError).dispatched === false && !attempt
        step('标题栏更新中 · 只读核对原稿')
      }
      const start = Date.now()
      page = await wait(label, p => {
        if (!post(p)) throw new Error('原稿件已关闭，停止核对标题')
        const value = title(p)?.value
        if (value && value !== copy.title && !copy.title.startsWith(value))
          throw new Error('稿件标题已改变，未覆盖')
        return checkAccount(p) && (value === copy.title || retryEmpty && value === '' && emptyDescription(p) && Date.now() - start >= 700)
      }, 6_000)
      if (title(page)?.value === copy.title) return page
    }
  }
  if (task.resumeDraft && initial) throw new Error('原稿续填不能复用其他页面')
  signal.throwIfAborted()
  if (task.originalDraft) {
    if (!task.resumeDraft) throw new Error('不允许把原稿校验用于新上传')
    await ui.act(task.edge ? 'probeEdge' : 'probe')
    const existing = await read()
    if (!post(existing) || draftKey(existing) !== original || title(existing)?.value !== copy.title || !checkAccount(existing) ||
        (!matchesCopy(existing) && !emptyDescription(existing))) throw new Error('原稿账号或内容不一致，未继续')
    await ui.act('resume')
  } else if (!initial) {
    step(task.edge ? '最大化现有 Edge 创作者中心' : '连接并最大化抖音桌面版')
    await ui.act(task.edge ? 'attachEdge' : 'attach')
  }
  page = await navigation('核对作品发布入口', p => draft(p) || has(p, '上传视频', 'Button') || has(p, '作品发布', 'Button') ||
    has(p, '返回内容管理', 'Button') || has(p,'首页','MenuItem') || home(p) && has(p,'内容管理','MenuItem'), undefined, initial)
  if (task.resumeDraft) {
    const blankUpload = task.edge && !!title(page) && !title(page)?.value && emptyDescription(page) &&
      has(page, '预览视频') && has(page, '重新上传') && has(page, '选择封面') && has(page, '请选择自主声明')
    if (task.autoSubmit || !account || !post(page) || !checkAccount(page) || (!blankUpload && title(page)?.value !== copy.title) ||
        (task.edge && (!task.requireAccountBeforeUpload || !has(page,'预览视频') || !has(page,'重新上传'))) ||
        (!matchesCopy(page) && !emptyDescription(page)) || (!checkCollection(page) && !has(page, '请选择合集')))
      throw new Error('当前稿件与原账号、标题、正文或合集不一致，未继续')
    step('已匹配当前稿件，沿用已上传的视频')
    if (blankUpload) {
      page = await writeTitle('核对续填标题')
    }
  } else {
    if (post(page) || title(page) || /\/(edit|post)(?:[/?]|$)/.test(page.url)) throw new Error('抖音里有未处理的稿件，已保留，请先回到内容管理')
    if (task.edge || task.requireAccountBeforeUpload) {
      if (!account) throw new Error('未指定要核对的账号，未上传')
      // 当前工作页可直接确认本人身份且没有筛选时，直接使用这张快照。
      // 没有身份信息的版本仍走一次首页。不能用本地上次选中的账号替代平台身份。
      const unfiltered = (p: DesktopPage): boolean => !p.nodes.some(n => n.kind === 'Edit' &&
        n.name.startsWith('搜索作品') && n.value?.trim()) && !/[?&]enter_from=publish/.test(p.url)
      let emptySince = 0
      const recent = (p: DesktopPage): boolean => {
        if (!manage(p) || !has(p, '作品发布', 'Button') || !unfiltered(p)) { emptySince = 0; return false }
        if (p.nodes.some(n => n.name === '预览作品' || /^作品\s*[(（]0[)）]/.test(n.name) || /^暂无作品/.test(n.name))) return true
        if (!task.edge || !has(p,'作品','Button') || !has(p,'没有更多作品') || !has(p,'审核状态') ||
            !has(p,'体裁') || !has(p,'发布日期','Button') || !p.nodes.some(n => n.kind === 'Edit' &&
              n.name.startsWith('搜索作品标题') && !n.value?.trim())) {
          emptySince = 0
          return false
        }
        if (!emptySince) emptySince = Date.now()
        return Date.now() - emptySince >= 1500
      }
      if (profileName(page) && profileName(page) !== account) throw new Error('当前账号不是「' + account + '」，未上传。请先切换账号')
      if (profileName(page) === account && recent(page)) {
        step('复用已核实的内容管理页 · 检查近期作品')
      } else {
        if (!manage(page) && !home(page) && !route(page, 'upload') && has(page, '返回内容管理', 'Button')) {
          page = await go(page, '返回内容管理', 'Button', '返回作品列表', p => manage(p) && has(p,'首页','MenuItem'))
        }
        const verified = (p: DesktopPage): boolean => home(p) && has(p, '内容管理', 'MenuItem') && !!profileName(p)
        if (!home(page)) {
          page = await go(page, '首页', 'MenuItem', '核对创作者首页账号', verified)
        } else if (!verified(page)) {
          page = await navigation('核对创作者首页账号', verified, '首页')
        }
        if (profileName(page) !== account) throw new Error('当前账号不是「' + account + '」，未上传。请先切换账号')
        page = await go(page, '内容管理', 'MenuItem', '检查近期作品', recent)
      }
    }
    if (manage(page) && listed(page)) throw new Error('作品列表已有同标题和文案，请先确认是否已发布')
    if (manage(page) && page.nodes.some(n => n.kind === 'Button' && plain(n.name).startsWith(plain(copy.title))))
      throw new Error('近期作品存在相同标题，请先核对发布记录')
    if (!has(page, '上传视频', 'Button')) {
      page = await go(page, '作品发布', 'Button', '进入视频上传页', p => route(p, 'upload') && has(p, '上传视频', 'Button'))
    }
    if (!route(page, 'upload')) throw new Error('未进入抖音视频上传页')
    task.onUploadStart?.()
    step('上传视频')
    await button(page, '上传视频')
    try { await file(task.video) }
    catch (e) {
      if (!entered(e) || !changed(e)) throw e
      step('选片后窗口切换 · 核对上传进度，不重放选片操作')
    }
    step('视频文件已选择，核对上传状态')
    const entry = (p: DesktopPage): DesktopNode[] => p.nodes.filter(n =>
      (route(p, 'upload') && n.kind === 'Button' && n.name === '上传视频') ||
      (post(p) && ['Button', 'Text'].includes(n.kind) && n.name.trim() === '点击上传'))
    const progress = (p: DesktopPage): boolean => (post(p) || route(p, 'upload')) && p.nodes.some(n =>
      /^(?:已上传[：:]|上传中|上传过程|取消上传|正在上传|当前速度[：:]|上传成功|重新上传|预览视频|转码中|检测中|作品未见异常|\d+%)/.test(n.name.trim()))
    let accepted = false
    let noSignalSince = 0
    let emptySince = 0
    let previous = ''
    let retries = 0
    const blank = (p: DesktopPage): boolean => {
      if (accepted || entry(p).length !== 1 || progress(p)) return false
      if (route(p, 'upload')) return !title(p)
      // 首次选片未生效时右侧仍是“点击上传”，预览昵称也可能尚未出现。
      return !!title(p) && !title(p)?.value && emptyDescription(p) && has(p, '请选择自主声明') &&
        has(p, '选择封面') && !p.nodes.some(n => /^@\S/.test(n.name.trim()) && n.name !== '@好友' && n.name !== '@' + account)
    }
    const uploadedForm = (p: DesktopPage): boolean => {
      if (progress(p)) accepted = true
      verifyPreviewOwner(p)
      if (post(p) && title(p)?.value) throw new Error('稿件已有标题，停止补选')
      return post(p) && !!title(p) && has(p, '添加作品简介') && checkAccount(p) &&
        (accepted || !entry(p).length)
    }
    page = await wait('核对空白稿件和账号' + (account ? '「' + account + '」' : ''), uploadedForm,
      15 * 60_000, async p => {
        if (!post(p) && !route(p, 'upload')) throw new Error('已离开原上传页，已停止选片，请核对当前稿件')
        // 长文件允许平台继续处理 15 分钟。始终没有上传信号、也没有安全补选入口的失效页面不空等。
        if (!accepted && !blank(p)) {
          noSignalSince ||= Date.now()
          if (Date.now() - noSignalSince >= 30_000)
            throw new Error('未见上传进度且无法确认空白上传区，已保留当前页面，未再次选片')
        } else noSignalSince = 0
        if (!account || !(task.requireAccountBeforeUpload || task.edge) || !blank(p)) { emptySince = 0; return }
        if (previous !== p.url || !emptySince) { previous = p.url; emptySince = Date.now(); return }
        if (Date.now() - emptySince < 8_000) return
        if (retries >= 2) throw new Error('文件连续未被接收，请检查格式和网络，未提交')
        // 再读一次防止延迟开始的上传被覆盖。进度出现后本次任务永久禁止补选。
        const live = await read()
        if (uploadedForm(live)) return
        emptySince = 0
        if (live.url !== previous || !blank(live) || loggedOut(live) ||
            live.nodes.some(n => /验证|失败|禁止上传|过于频繁|请勿重复/.test(n.name))) return
        step('抖音未接收文件 · 在空白上传区补选原视频 ' + (++retries) + '/2')
        await ui.act('click', entry(live)[0])
        await file(task.video)
      })
    if (title(page)?.value || !page.nodes.some(n => plain(n.name) === '0/1000')) throw new Error('已有标题或简介，未覆盖')
    page = await writeTitle('核对标题')
  }
  if (!original && draftKey(page) && post(page) && checkAccount(page) && title(page)?.value === copy.title) {
    original = draftKey(page)
    task.onDraft?.(original)
  }
  if (body && !matchesCopy(page)) {
    // 上传进度刷新会替换简介占位符。仅在原账号同标题、简介仍为空的情况下重新定位。
    for (let attempt = 0; ; attempt++) {
      if (!post(page) || !checkAccount(page) || title(page)?.value !== copy.title || !emptyDescription(page))
        throw new Error('简介或稿件已改变，未覆盖')
      try {
        await ui.act('description', find(page, '添加作品简介'), body + ' ')
        break
      } catch (err) {
        if (!changed(err)) throw err
        if (entered(err)) {
          page = await wait('核对已输入的简介', p => post(p) && checkAccount(p) && matchesCopy(p), 6_000)
          break
        }
        if (attempt >= 2) throw err
        page = await wait('重新定位原稿的简介栏', p => post(p) && !!title(p))
        if (matchesCopy(page)) break
      }
    }
    page = await wait('核对简介和话题', p => post(p) && checkAccount(p) && matchesCopy(p), 10_000)
  }
  if (collection && !checkCollection(page)) {
    await click(find(page, '请选择合集'), '请选择合集')
    const choices = (p: DesktopPage): DesktopNode[] => p.nodes.filter(n =>
      n.kind === 'ListItem' && n.name.replace(/\s+共\s*\d+\s*个作品$/, '').trim() === collection)
    page = await wait('查找合集「' + collection + '」', p => choices(p).length > 0)
    const items = choices(page)
    if (items.length !== 1) throw new Error('存在多个同名合集，请手动确认')
    const count = /共\s*(\d+)\s*个作品$/.exec(items[0].name)
    if (episode && count && Number(count[1]) !== episode - 1) throw new Error(`合集已有 ${count[1]} 条，本课应为第 ${episode} 集，已暂停`)
    await click(items[0], collection)
    page = await wait('核对合集和集数', checkCollection)
  }
  if (declareAi && (choosingAi(page) || !has(page, AI))) {
    if (!choosingAi(page)) await click(find(page, '请选择自主声明'), '请选择自主声明')
    page = await wait('查找自主声明', p => has(p, AI, 'RadioButton') && has(p, '确定', 'Button'))
    for (let attempt = 0; ; attempt++) {
      const radio = find(page, AI, 'RadioButton')
      if (radio?.selected === true) break
      // 弹层动画会重建文字所在的 Group。仅在命中自身上层而尚未发出鼠标点击时才重新读取。
      try {
        await click(attempt === 2 ? radio : find(page, AI) ?? radio, AI)
        break
      } catch (err) {
        if (attempt >= 2 || !(err instanceof Error) || err.message !== '「' + AI + '」被其他控件遮挡 ControlType.Group 父容器') throw err
        await sleep(650, undefined, { signal })
        page = await wait('重新核对自主声明弹窗', p => post(p) && has(p, AI, 'RadioButton'))
        if (!checkAccount(page) || !matchesCopy(page) || !checkCollection(page) || !has(page, '确定', 'Button') ||
            page.nodes.filter(n => n.kind === 'RadioButton' && n.name === AI).length !== 1) throw err
      }
    }
    page = await wait('选择内容由AI生成', p => has(p, '确定', 'Button') || checkAi(p))
    if (choosingAi(page)) await button(page, '确定')
    page = await wait('核对自主声明', checkAi)
  }
  if (!matchesCopy(page) || !checkAccount(page) || !checkCollection(page) || !checkAi(page)) throw new Error('账号、文案、合集或声明不一致')
  if (collection) {
    const selected = page.nodes.find(n => n.kind === 'Text' && /^第\d+集$/.test(n.name))
    step('已核对「' + collection + '」' + (selected?.name || '') + (declareAi ? ' · 内容由AI生成' : ''))
  }
  if (task.edge && !task.landscape) {
    return { submitted: false, message: '文案已填好。请在抖音点「选择封面」使用平台 AI 生成双封面，检查可见范围、下载权限与声明后再发布。' }
  }
  if (task.resumeDraft && coversSaved(page)) {
    step('已核实当前页面保存了双封面')
  } else {
    const horizontal = page.nodes.findIndex(n => n.name === '横封面4:3')
    const entry = horizontal > 0 ? page.nodes.slice(0, horizontal).reverse().find(n => n.kind === 'Text' || n.kind === 'Button') : undefined
    if (entry?.name !== '选择封面' || !has(page, '竖封面3:4')) throw new Error('未找到横竖双封面入口')
    const inPortrait = task.resumeDraft && has(page, '竖封面预览（3:4）')
    if (!inPortrait && !has(page, '横封面预览（4:3）')) await click(entry, '选择横封面')
    for (const [name, path, next] of [
      ['横封面预览（4:3）', task.landscape, '设置竖封面'],
      ['竖封面预览（3:4）', task.portrait, '完成']
    ]) {
      if (inPortrait && path === task.landscape) continue
      page = await wait('上传' + name, p => has(p, name) && has(p, '上传封面'))
      await click(find(page, '上传封面'), '上传封面')
      await file(path)
      page = await wait('确认' + name, p => has(p, name) && has(p, '增强') && has(p, next, 'Button'), 45_000)
      await button(page, next)
    }
    page = await wait('保存横竖两张封面', coversSaved, 45_000)
  }
  for (const name of settings) {
    if (option(page, name)?.selected === true) continue
    if (option(page, name)?.selected !== false) throw new Error('无法读取「' + name + '」选中状态，已停止')
    await click(find(page, name) ?? option(page, name), name)
    page = await wait('核对「' + name + '」', p => option(p, name)?.selected === true)
  }
  const sameDraft = (p: DesktopPage): boolean => post(p) && (!original || original === draftKey(p)) &&
    matchesCopy(p) && checkAccount(p) && checkCollection(p) && checkAi(p) && coversSaved(p) &&
    settings.every(name => option(p, name)?.selected === true)
  let busyRetries=0, nextCheck=Date.now()
  let lostSince = 0
  page = await wait('等待视频和双封面检测', p => has(p, '作品未见异常') &&
    (has(p, '封面检测通过') || has(p, '封面优化建议')) && has(p, '发布', 'Button'), 15 * 60_000, async p=>{
      if (!post(p)) throw new Error('已离开原稿，停止等待平台检测，未提交')
      if (!title(p) || p.nodes.some(n => /^(页面加载失败|页面加载超时|加载失败，请重试|网络异常，请重试)$/.test(n.name.trim()))) {
        lostSince ||= Date.now()
        if (Date.now() - lostSince >= 8_000) throw new Error('原稿页面加载超时')
      } else lostSince = 0
      if (!has(p,'作品检测失败') || Date.now()<nextCheck) return
      if (!p.nodes.some(n=>n.name.includes('当前检测人数过多')) || busyRetries>=3)
        throw new Error('平台作品检测未完成，保留原稿，请稍后重试检测')
      if (account && sameDraft(p) && await retryBusyCheck(ui,account,copy.title,p,sameDraft)) {
        nextCheck=Date.now()+15000*2**busyRetries++
        step('平台检测繁忙 · 已在原稿重新检测 '+busyRetries+'/3')
      }
    })
  if (!sameDraft(page)) throw new Error('提交前复核未通过，请检查稿件')
  const adviceOf = (p: DesktopPage): string => {
    const i = p.nodes.findIndex(n => n.name === '封面优化建议')
    if (i === -1) return ''
    const details: string[] = []
    for (const n of p.nodes.slice(i + 1, i + 24)) {
      if (n.name === '重新检测' || n.name === '发布') break
      if (n.kind === 'ListItem' || /^(横|竖)封面$/.test(n.name)) details.push(n.name)
    }
    return details.join(' · ') || '请在抖音窗口查看详情'
  }
  const advice = adviceOf(page)
  if (advice && (task.autoSubmit || !confirmPublish || task.edge || !advice.includes('请勿使用截屏当封面') ||
      advice.split(' · ').some(x => !['横封面','竖封面','请勿使用截屏当封面'].includes(x))))
    return { submitted: false, message: '封面有优化建议，请在抖音检查并手动处理 · ' + advice }
  if (!task.autoSubmit) {
    if (task.edge && !task.directEdge) return { submitted: false, message: '视频、文案和双封面已填好，请在抖音确认发布' }
    if (advice) step('等待单独确认原封面 · ' + advice)
    if (!confirmPublish || !await confirmPublish(advice)) return { submitted: false, message: '视频、文案和双封面已填好，请在抖音确认发布' }
    signal.throwIfAborted()
    await ui.act('resume')
    step('检查发布按钮位置及遮挡')
    for (let attempt = 0; ; attempt++) {
      page = await read()
      const submit = page.nodes.filter(n => n.kind === 'Button' && n.name.trim() === '发布')
      if (submit.length !== 1 || !post(page) || !checkAccount(page)) throw new Error('未找到原稿件的唯一发布入口')
      if (!sameDraft(page)) throw new Error('确认后稿件或检测结果发生变化，已停止提交')
      try { await ui.act('checkClick', submit[0]); break }
      catch (e) {
        // checkClick 只测位置，不执行点击。校验期间页面重排可以重新测，实际发布永不重试。
        if (attempt > 0 || !changed(e)) throw e
        step('发布按钮布局变化 · 只重新核对原稿及按钮位置')
      }
    }
    signal.throwIfAborted()
    page = await read()
    if (!sameDraft(page) || !has(page, '作品未见异常') ||
        (!advice && !has(page, '封面检测通过')) || adviceOf(page) !== advice) throw new Error('确认后稿件或检测结果发生变化，已停止提交')
  }
  if (!account || !checkAccount(page)) throw new Error('发布前未能核对账号昵称，请手动确认')
  if (!post(page) || page.nodes.filter(n => n.kind === 'Button' && n.name.trim() === '发布').length !== 1)
    throw new Error('未找到唯一发布入口，未进入提交阶段')
  signal.throwIfAborted()
  step('提交作品并核对回执')
  beforeSubmit()
  await button(page, '发布')
  page = await wait('返回内容管理', p => manage(p) && (listed(p) || has(p, '作品发布', 'Button') &&
    p.nodes.some(n => /^作品合集\s*[(（]/.test(n.name) || n.name === '预览作品')), 60_000)
  if (!listed(page) && has(page, '首页', 'MenuItem')) {
    // enter_from=publish 可能一直显示提交前的缓存，回到常规管理页后只核对，不再投稿。
    page = await go(page, '首页', 'MenuItem', '打开创作者首页',
      p => home(p) && has(p, '内容管理', 'MenuItem') && profileName(p) === account)
    await go(page, '内容管理', 'MenuItem', '在作品列表核对新稿件', p => manage(p) && listed(p))
  } else if (!listed(page) && (task.edge || task.requireAccountBeforeUpload)) {
    // 已经进过提交阶段。交给只读回执核对，不允许再次进入作品发布或上传页。
    throw new Error('作品列表尚未更新，等待核对回执')
  } else if (!listed(page)) {
    // 旧客户端没有首页菜单时，沿用原来的刷新入口。
    await button(page, '作品发布')
    page = await wait('刷新作品列表', p => has(p, '上传视频', 'Button') && has(p, '发布视频'))
    await click(find(page, '发布视频'), '发布视频')
    page = await wait('打开内容管理', p => has(p, '内容管理', 'MenuItem') && !has(p, '发布图文', 'MenuItem'))
    await click(find(page, '内容管理', 'MenuItem'), '内容管理')
    await navigation('在作品列表核对标题和文案', p => manage(p) && listed(p), '内容管理')
  }
  return { submitted: true, message: '已提交并在作品列表核对标题和文案' }
}

/** 抖音自检繁忙时仍停留在同一稿件，只点击「重新检测」，不重选文件，不提交。 */
export async function retryBusyCheck(ui:DesktopUi, account:string, expectedTitle:string, page?:DesktopPage,
  matches?: (page: DesktopPage) => boolean):Promise<boolean> {
  if(!page) return false
  const busy=(p:DesktopPage):boolean => post(p) && has(p,'作品检测失败') &&
    p.nodes.some(n=>n.name.includes('当前检测人数过多')) && title(p)?.value===expectedTitle &&
    has(p,account) && !loggedOut(p) && has(p,'预览视频') && has(p,'重新上传') &&
    !p.nodes.some(n=>/安全验证|请验证|发布成功|作品未见异常/.test(n.name))
  if(!busy(page))return false
  const p=await ui.scan()
  if(!busy(p) || matches && !matches(p))return false
  const buttons=p.nodes.filter(n=>['Text','Button'].includes(n.kind)&&n.name.trim()==='重新检测')
  if(buttons.length!==1)throw new Error('没有找到唯一的重新检测入口，请检查原稿')
  await ui.act('click',buttons[0]);return true
}

export async function inspectWorks(ui: DesktopUi, edge: boolean, account: string, signal: AbortSignal): Promise<DesktopPage> {
  await ui.act(edge ? 'attachEdge' : 'attach')
  const limit = Date.now() + 50_000
  let toHome = false, toList = false, returned = false
  while (Date.now() < limit) {
    signal.throwIfAborted()
    const p = await ui.scan().catch((e: unknown) => {
      if ((e as { stale?: boolean }).stale) return null
      throw e
    })
    if (p) {
      if (title(p) || post(p) || loggedOut(p) || p.nodes.some(n=>/^(请完成验证|请完成安全验证|请验证身份)/.test(n.name))) throw new Error('有在编稿件或账号需要验证，停止导航')
      if (!returned && !toHome && !toList && !home(p) && !manage(p) && !route(p,'upload') &&
          new URL(p.url,'https://invalid.local').origin === 'https://creator.douyin.com') {
        const back = p.nodes.filter(n=>n.kind==='Button' && n.name==='返回内容管理')
        if (back.length===1) { await ui.act('click',back[0]); returned=true }
      }
      if (toList && manage(p) && (has(p,'预览作品') || has(p,'没有更多作品') || has(p,'暂无作品'))) return p
      if (!toList && home(p)) {
        const i = p.nodes.findIndex(n => n.kind === 'Text' && /^抖音号[：:]?$/.test(n.name.trim()))
        const menu = find(p,'内容管理','MenuItem')
        if (i>0 && menu) {
          const name=p.nodes.slice(0,i).filter(n=>n.kind==='Button'||n.kind==='Text').at(-1)?.name.trim()
          if (!account || name!==account) throw new Error('创作者首页与预期账号不一致')
          await ui.act('click',menu); toList=true
        }
      } else if (!toHome && !toList && (manage(p) || route(p,'upload'))) {
        const start = find(p,'首页','MenuItem')
        if (start) { await ui.act('click',start); toHome=true }
      }
    }
    await sleep(400,undefined,{signal})
  }
  throw new Error('未在目标账号中核实作品列表')
}

export async function inspectCollections(ui:DesktopUi, edge:boolean, account:string, signal:AbortSignal):Promise<string[]> {
  const page=await inspectWorks(ui,edge,account,signal)
  const nav=page.nodes.filter(n=>n.name==='合集管理'&&n.kind==='Button')
  if (nav.length!==1) throw new Error('未找到唯一的合集管理入口')
  await ui.act('click',nav[0])
  for(let i=0;i<18;i++) {
    await sleep(450,undefined,{signal})
    const p=await ui.scan().catch((e:unknown)=>{if ((e as {stale?:boolean}).stale) return null;throw e})
    if(!p)continue
    const records=p.nodes.filter(n=>n.kind==='Text'||n.kind==='Button').map(n=>n.name.trim()).filter(Boolean)
    if (records.includes('创建合集') && records.some(s=>/^(编辑合集|暂无合集|暂无数据|还没有创建合集)/.test(s))) return records
  }
  throw new Error('合集管理未加载')
}

/** 点击发布后只读回执。允许导航的入口是「首页」「内容管理」和详情页的返回按钮。
 * 旧的 enter_from=publish 可能仍展示上一次列表。只有昵称与整条文案均可验证才登记。 */
export async function recoverReceipt(ui: DesktopUi, task: Pick<DesktopTask,'account'|'edge'|'copy'>, signal: AbortSignal): Promise<boolean> {
  if (!task.account) return false
  signal.throwIfAborted()
  const expected = plain([task.copy.title, task.copy.description, ...task.copy.tags.map(t => '#' + t)].join(' '))
  await ui.act(task.edge ? 'attachEdge' : 'probe')
  const started = Date.now()
  let checkedHome = false
  const attempts = new Map<string, number>()
  let next = 0, last = ''
  for (let i = 0; i < 60 && Date.now() - started < 30_000; i++) {
    if (i) await sleep(i < 5 ? 200 : 550, undefined, { signal })
    const p = await stableRead(ui, signal)
    if (!workingPage(p) || loggedOut(p) || p.nodes.some(n => blocked.test(n.name.trim()))) return false
    if (draft(p)) {
      // 网络中断后，成功提交的页面可能尚未跳转。不能接触仍在载入的编辑器。
      if (post(p) && Date.now() - started < 5_000) continue
      return false
    }
    const owner = profileName(p)
    if (owner && owner !== task.account) return false
    let name = '', kind = 'MenuItem'
    if (manage(p)) {
      const hits = countReceipts(p, expected)
      if (hits > 1) return false
      if ((checkedHome || owner === task.account) && hits === 1) return true
      // 等待已核验账号的作品列表加载。页面明确报错时才重新进入。
      if (checkedHome && !p.nodes.some(n => /^(页面加载超时|加载失败|网络异常|加载超时)/.test(n.name))) continue
      name = '首页'
    } else if (home(p)) {
      if (!owner) continue
      name = '内容管理'
    } else if (!route(p, 'upload') && has(p, '返回内容管理', 'Button')) {
      name = '返回内容管理'
      kind = 'Button'
    } else {
      if (!p.nodes.length || p.nodes.some(n => /^正在?加载|^加载中/.test(n.name))) continue
      return false
    }
    const entries = p.nodes.filter(n => n.kind === kind && n.name.trim() === name)
    if (entries.length > 1) return false
    if (entries.length !== 1 || last === name && Date.now() < next) continue
    const count = attempts.get(name) ?? 0
    if (count >= 2) return false
    attempts.set(name, count + 1)
    next = Date.now() + 5_000
    last = name
    try {
      await ui.act('resume')
      signal.throwIfAborted()
      await ui.act('click', entries[0])
      if (name === '内容管理') checkedHome = true
    } catch (e) {
      if (!changed(e)) throw e
      if (entered(e) && name === '内容管理') checkedHome = true
      // 页面已重建时先重读。没有任何路径可以进入发布、上传或再次提交。
    }
  }
  return false
}
