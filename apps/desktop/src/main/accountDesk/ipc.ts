import { app, BrowserWindow, dialog, ipcMain, shell, type WebContents } from 'electron'
import { existsSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import type { ExportCopy, DeskAgent, DeskCommand, DeskNotice, DeskVideo, DeskView, DirectPost } from '../../shared/accountDesk'
import { AccountBook, saveExportCopy } from './book'
import { desktopTask } from '../autoPublish/douyinDesktop'
import { runSession, SwitchLoginRequired } from '../autoPublish/session'
import { checkReceipt, deliver } from './delivery'
import { withDesktopUi } from '../autoPublish/douyinUi'
import { hideMenuBar } from '../editMenu'
import { exportDirInfo } from '../exportDir'
import { labelWebContents, mainError, mainLog } from '../fileLog'
import { IS_HARDENED_BUILD } from '../security/buildFlags'
import { hardenedWebPreferences } from '../security/hardening'
import { cacheBaseInfo, registerMediaFiles, userDataRoot } from '../paths'
import { RENDERER_ORIGIN, rendererEntryUrl } from '../rendererOrigin'

let editor: WebContents | undefined
let panel: BrowserWindow | undefined
let enabled = false
let notice: DeskNotice = {}
let warnings: string[] = []
let filling: { id: string; signal: AbortController; step: string } | undefined
let queue = Promise.resolve()

export function attachDeskEditor(contents: WebContents): void {
  editor = contents
  contents.once('destroyed', () => {
    if (contents === editor) {
      editor = undefined
      disableDesk()
    }
  })
}
function disableDesk(): void {
  enabled = false
  filling?.signal.abort()
  panel?.close()
  notice = {}
}
function check(on: boolean): asserts on {
  if (!on) throw new Error('请在剪辑高手「设置 → 实验功能」打开账号管理并使用对应窗口')
}
// 主进程串行写入。失败时丢弃工作副本，不让半次导入、重复点击覆盖已确认的状态。
function transact<T>(operation: (book: AccountBook) => Promise<T>): Promise<T> {
  const current = queue.then(() => {
    check(enabled)
    const book = new AccountBook(join(userDataRoot(), 'account-desk', 'ledger.json'))
    book.warnings = warnings.slice()
    return operation(book)
  })
  queue = current.then(() => {}, () => {})
  return current
}
function commit(book: AccountBook): void {
  check(enabled)
  book.save()
  warnings = book.warnings
}
function notify(n: DeskNotice = {}): void {
  if (n.focus) notice = n
  if (panel && !panel.isDestroyed()) panel.webContents.send('accountDesk:changed', n)
}
/** 仅用于开发时独立启动同一个交互窗口，与主程序共用发布校验和回执流程。 */
export function openDeskStandalone(): void {
  if (app.isPackaged || IS_HARDENED_BUILD) throw new Error('请在编辑器中打开账号管理')
  // 独立开发窗口也使用与 electron-builder.yml 对应的任务栏分组，避免继承启动宿主的应用身份。
  if (process.platform === 'win32') app.setAppUserModelId('com.kb.clipmaster9527.open')
  if (process.argv.some(arg => arg.startsWith('--user-data-dir='))) {
    const temp = app.getPath('userData')
    process.env.TEMP = process.env.TMP = process.env.TMPDIR = temp
    app.setPath('temp', temp)
  }
  enabled = true
  openDesk()
}
function openDesk(n: DeskNotice = {}): void {
  check(enabled)
  if (panel && !panel.isDestroyed()) {
    if (panel.isMinimized()) panel.restore()
    panel.show()
    panel.focus()
    notify(n)
    return
  }
  notice = n
  const preload = join(__dirname, '../preload/index.mjs')
  const w = new BrowserWindow({
    width: 1280, height: 828, minWidth: 980, minHeight: 640, title: '账号管理',
    autoHideMenuBar: true, show: false, backgroundColor: '#121419',
    webPreferences: {
      preload: existsSync(preload) ? preload : join(__dirname, '../preload/index.js'),
      contextIsolation: true, sandbox: false, ...hardenedWebPreferences(),
      additionalArguments: ['--kb-packaged=' + (app.isPackaged ? '1' : '0')]
    }
  })
  panel = w
  labelWebContents(w.webContents, '账号管理')
  hideMenuBar(w)
  w.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  w.webContents.on('will-navigate', e => e.preventDefault())
  w.once('ready-to-show', () => { if (enabled) w.show() })
  w.once('closed', () => { if (panel === w) panel = undefined })
  const dev = !IS_HARDENED_BUILD && process.env.ELECTRON_RENDERER_URL
  if (!dev) rendererEntryUrl(join(__dirname, '../renderer'))
  void w.loadURL((dev || RENDERER_ORIGIN).replace(/\/+$/, '') + '/accounts.html').catch(e => {
    mainError('accountDesk', '账号管理加载失败', e)
    if (!w.isDestroyed()) w.close()
  })
}
function view(book: AccountBook): DeskView {
  const n = notice
  notice = {}
  registerMediaFiles(book.data.videos.flatMap(v => v.missing ? [] : [v.path, v.portrait, v.landscape].filter(Boolean)))
  return { ...book.data, ...n, warnings: book.warnings, working: filling && { id: filling.id, step: filling.step } }
}
async function ask(w: BrowserWindow, message: string, detail: string, yes: string): Promise<boolean> {
  if (w.isDestroyed() || !enabled) return false
  if (w.isMinimized()) w.restore()
  if (!w.isVisible()) w.show()
  w.focus()
  const answer = await dialog.showMessageBox(w, { type: 'question', buttons: ['取消', yes], message, detail,
    defaultId: 0, cancelId: 0, noLink: true, title: '账号管理' })
  return answer.response === 1 && !w.isDestroyed() && enabled
}

// 仅明确选择的一条直发任务可以跳过审批。导出、扫描、送审不会进入这里。
async function directPost(book: AccountBook, request: DirectPost, win: () => BrowserWindow): Promise<DeskVideo> {
  if (filling) throw new Error('已有发布正在进行')
  const notBefore=request.notBefore ?? 0
  if (!Number.isSafeInteger(notBefore) || notBefore < 0 || notBefore > Date.now()+20*60_000) throw new Error('直发最早提交时间必须在未来 20 分钟内或已经到达')
  const v = await book.prepareDirect(request)
  await handoff(book, v, win(), undefined, request.continueUploaded === true, true, notBefore)
  return v
}

type PublicationBatch = { remaining: { id: string; revision: number; seal?: string }[]; index: number; total: number; series: string }
async function handoff(book: AccountBook, v: DeskVideo, w: BrowserWindow, batch?: PublicationBatch, resume = false, direct = false, notBefore = 0): Promise<void> {
  const { account, series } = book.owner(v.seriesId)
  const edgeResume = resume && account.channel === 'edge'
  if (filling || (!direct && v.status !== (resume && !edgeResume ? 'verify' : 'approved')) || account.platform !== '抖音') throw new Error('请先完成审批及上一条填写')
  if (edgeResume && !direct && !v.history.some(h => h.what.startsWith('填写中止，请核对Edge'))) throw new Error('没有网页填表中断记录，请先核实稿件')
  if (account.channel === 'manual') throw new Error('此账号设为手动发布')
  const edge = account.channel === 'edge'
  const label = edge ? 'Edge 抖音网页版' : '抖音桌面版'
  const target = { platform: 'douyin', status: 'pending' } as const
  const task = desktopTask({
    id: v.id, createdAt: v.created, targets: [target], videoPath: v.path, autoSubmit: false, scheduleAt: null,
    covers: { '4:3': v.landscape, '3:4': v.portrait },
    copy: { title: v.title, description: v.description, tags: [] },
    douyin: { visibility: 0, allowDownload: false, coverSec: null },
    douyinDesktop: { account: account.name, collection: series.remote, declareAi: v.ai }
  }, target, edge)
  if (batch && (edge || v.seriesId !== batch.series)) throw new Error('批次通道或合集改变')
  if (resume && batch) throw new Error('续填只支持单条稿件')
  if (!batch && !direct && !await ask(w, resume ? '继续填写当前' + label + '稿件？' : '上传并填写到' + label + '？', [account.name, series.remote || '不加入平台合集', v.title,
    task.landscape ? '使用横竖双封面' : '留在抖音用平台 AI 制作双封面，请检查发布选项',
    '公开 · 立即发布 · 禁止下载 · ' + (v.ai ? '声明 AI 生成' : '无 AI 声明'),
    (resume ? '请先核实未提交，当前视频和已保存的封面是本条原稿。只继续填写，不会重新上传视频。' :
      edge ? '请保持目标账号的 Edge 窗口打开，首次从搜索结果进入抖音。' : '请保持抖音桌面版打开。') +
    (edge ? '填写后请在抖音确认发布。' : '检测通过后将在账号管理中再次请你确认公开发布。')].join('\n'), resume ? '继续填写' : '上传并填写')) return
  const approved = { ...v }
  if (direct && edgeResume) {
    if (v.status !== 'verify' || v.submissionPending || !v.seal) throw new Error('请核对原稿，不能重复提交')
    v.history.push({ when: Date.now(), what: '指定原稿继续填写，不重新上传' })
    v.revision++
  } else if (direct) book.beginDirect(v)
  else if (edgeResume) {
    // 旧版 Edge 中断后不保留审批指纹。必须对核实未发的原稿重新预览、批准、核对完整封印。
    await book.beginFill(v)
    v.message = '沿用已上传的 Edge 原稿，仅填写未完成资料'
    v.history.push({ when: Date.now(), what: v.message })
  } else if (resume) {
    approved.seal = await book.resumeSeal(v)
    if (v.seal && approved.seal !== v.seal) throw new Error('审批后素材或文案已改变，未续填')
    v.revision++
    v.message = '正在继续填写已上传的稿件'
    v.history.push({ when: Date.now(), what: '用户确认继续填写现有桌面稿件' })
  } else await book.beginFill(v)
  v.resumable = false
  if (edge && direct) v.seal=approved.seal
  else delete v.seal
  commit(book)
  const signal = new AbortController()
  filling = { id: v.id, signal, step: '正在连接' + label }
  let uploadStarted = resume
  let attempted = false
  let returnToPanel = false
  // 直发时让出窗口焦点。避免账号管理窗口和浏览器在开始查重时争夺前台。
  if (direct && w.isVisible() && !w.isMinimized()) {
    w.minimize()
    returnToPanel = true
  }
  let authorized = false
  let submitted = false
  let expectedRevision = v.revision
  const recoveries: {when:number; what:string}[] = []
  // 只记录几个关键阶段。区分平台耗时、用户指定的间隔和客户端处理时间。
  const stages: {when:number; name:string}[] = [{when:Date.now(),name:resume?'恢复原稿':'连接查重'}]
  const mark = (name:string):void => { stages.push({when:Date.now(),name}) }
  const report = (step: string): void => {
    recoveries.push({when:Date.now(), what:step})
    if (filling) filling.step = step
    mainLog('accountDesk', 'info', step, { id: v.id })
    notify()
  }
  const run = async (): Promise<string> => {
    try {
      const result = await deliver({
        dir: cacheBaseInfo().dir, signal: signal.signal, active: () => enabled && !w.isDestroyed(),
        task: { ...task, autoSubmit: false, requireAccountBeforeUpload: true, resumeDraft: resume, directEdge: edge && direct },
        report, progress: step => {
          if (step === '上传视频') { uploadStarted = true; mark('选片到表单') }
          if (step === '核对标题' || step === '已匹配当前稿件，沿用已上传的视频') mark('填写及双封面')
          if (step === '等待视频和双封面检测') mark('平台检测')
          if (step.startsWith('平台检测繁忙')) recoveries.push({when:Date.now(),what:step})
          if (step === '提交作品并核对回执') mark('回执')
          if (/重新进入|补选原视频/.test(step)) recoveries.push({when:Date.now(), what:step})
          if (batch) step = batch.index + '/' + batch.total + ' · ' + v.title + ' · ' + step
          mainLog('accountDesk', 'info', step, { id: v.id })
          if (filling) filling.step = step
          notify()
        }, beforeSubmit: () => {
          if (!authorized || !enabled || w.isDestroyed()) throw new Error('账号管理不允许自动投稿')
          if (attempted || signal.signal.aborted) throw new Error('本次提交已结束')
          if (Date.now() < notBefore) throw new Error('未到最早允许提交时间，已停止')
          const fresh = new AccountBook(book.file)
          expectedRevision = fresh.markSubmitting(v.id, expectedRevision)
          commit(fresh)
          attempted = true
          authorized = false
        }, confirm: edge && !direct ? undefined : async coverAdvice => {
          if (!enabled || w.isDestroyed()) return false
          mark(direct ? (notBefore > Date.now() ? '指定间隔' : '复核') : '确认')
          if (direct || (batch && !coverAdvice)) {
            if (direct) {
              if (notBefore > Date.now()) {
                report('检测已通过 · 等待发布间隔至 ' + new Date(notBefore).toLocaleTimeString('zh-CN',{hour12:false}))
                while (Date.now() < notBefore) {
                  signal.signal.throwIfAborted()
                  if (!enabled || w.isDestroyed()) return false
                  await new Promise(resolve=>setTimeout(resolve,Math.min(1000, Math.max(1, notBefore-Date.now()))))
                }
                signal.signal.throwIfAborted()
                if (!enabled || w.isDestroyed()) return false
              }
              if (stages.at(-1)?.name === '指定间隔') mark('复核')
              // 与磁盘台账再对照一次，防止另一窗口在上传途中改了资料。
              const current = new AccountBook(book.file)
              const live = current.video(v.id, v.revision)
              if (live.status !== 'verify' || live.seriesId !== approved.seriesId) throw new Error('直发任务状态已变化')
              await current.verifySeal({ ...live, seal: approved.seal })
              if (coverAdvice) mainLog('accountDesk', 'info', '直发保留原封面', { advice: coverAdvice })
            } else {
              await book.verifySeal(approved)
            }
            authorized = true
            return true
          }
          if (w.isMinimized()) w.restore()
          w.show()
          w.focus()
          authorized = await ask(w, coverAdvice ? '作品未见异常，封面有优化建议。保留原封面公开发布？' : '作品和双封面检测通过，现在公开发布？', [
            ...(coverAdvice ? ['抖音提示 · ' + coverAdvice, '建议可能影响流量，请核对原封面后决定。'] : []),
            label + ' · ' + account.name, series.remote || '不加入平台合集', task.copy.title, task.copy.description,
            '公开 · 立即发布 · 禁止下载 · ' + (v.ai ? '声明 AI 生成' : '无 AI 声明')
          ].join('\n'), '确认公开发布')
          if (authorized) {
            await book.verifySeal(approved)
            // Windows 会将模态框的焦点交还给父窗口。主动让位，随后仍由桌面适配器核验原窗口、前台和稿件。
            if (w.isDestroyed() || !w.isFocused()) throw new Error('确认窗口已失去焦点，请重新核对')
            w.minimize()
            returnToPanel = true
          }
          return authorized
        }
      })
      submitted = result.submitted
      return result.message
    } catch (e) {
      if (attempted) return '可能已提交，禁止自动重发，请核对抖音作品列表。' + String(e)
      return (uploadStarted ? '填写中止，请核对' + label + '，勿重复投稿。' : '尚未上传，可重新填写。') + String(e)
    }
  }
  void run().then(async message => {
    if (!enabled) { filling = undefined; return }
    await transact(async current => {
      const item = current.video(v.id, expectedRevision)
      const end = Date.now()
      const stats = stages.map(({when,name}, i) => name + ' ' + (Math.max(0,(stages[i+1]?.when ?? end)-when)/1000).toFixed(1) + ' 秒')
      item.history.push(...recoveries, {when:end,what:label+'耗时 · '+stats.join('，')})
      item.history.sort((a,b) => a.when - b.when)
      if (submitted && item.status === 'verify') await current.record(item, Date.now(), message, true)
      if (!uploadStarted && item.status === 'verify') {
        item.status = approved.status
        if (item.status !== 'ready') item.seal = approved.seal
      }
      if (uploadStarted && !attempted && (!edge || direct) && item.status === 'verify') {
        item.seal = approved.seal
        item.resumable = true
      }
      item.message = message
      item.history.push({ when: Date.now(), what: message })
      item.revision++
      commit(current)
      const next = batch?.remaining.shift()
      if (batch && next && submitted && !signal.signal.aborted && !w.isDestroyed()) {
        const row = current.video(next.id, next.revision)
        if (!next.seal || next.seal !== row.seal || row.seriesId !== batch.series) throw new Error('批次资料变化，已停止')
        filling = undefined
        await handoff(current, row, w, { ...batch, index: batch.index + 1 })
        notify({ focus: row.id })
      } else if ((batch || returnToPanel) && !w.isDestroyed()) {
        if (w.isMinimized()) w.restore()
        w.show()
        w.focus()
      }
    })
  }).catch(e => {
    mainError('accountDesk', '未能保存填写结果或继续下一条', e)
    warnings.push('已停止，请核对作品列表。' + String(e))
  }).finally(() => { if (filling?.signal === signal) filling = undefined; notify() })
}

// 手动/Agent 重查不会重新上传。只有持久化的「已进入提交阶段」才有这种入口。
async function verifyPending(book: AccountBook, id: string, revision: number): Promise<DeskVideo> {
  const v = book.video(id, revision)
  const {account} = book.owner(v.seriesId)
  if (!Number.isSafeInteger(revision) || filling || account.platform !== '抖音' || account.channel === 'manual' ||
      v.status !== 'verify' || !v.submissionPending || v.receipt || v.published)
    throw new Error('只能复核已提交且尚无回执的抖音作品')
  const signal = AbortSignal.timeout(75_000)
  const confirmed = await checkReceipt(cacheBaseInfo().dir, signal, {
    edge: account.channel === 'edge', account: account.name, copy: { title: v.title, description: v.description, tags: [] }
  }, label => mainLog('accountDesk','info',label,{id}))
  if (!confirmed) throw new Error('没有核实唯一匹配的作品。已保留待核实状态，未再次发布')
  const when = v.history.slice().reverse().find(h => h.what.startsWith('已进入提交阶段'))?.when ?? Date.now()
  await book.record(v, when, '已从目标账号作品列表复查唯一匹配的标题及文案', true)
  commit(book)
  notify({ focus: v.id })
  return v
}

async function runCommand(w: BrowserWindow, book: AccountBook, c: DeskCommand): Promise<DeskView> {
  if (c.type === 'read') return view(book)
  if (c.type === 'publish') {
    const v = await directPost(book, c, () => w)
    notice = { focus: v.id }
    return view(book)
  }
  if (c.type === 'receipt') {
    const row = await verifyPending(book, c.id, c.revision)
    notice = { focus: row.id }
    return view(book)
  }
  if (c.type === 'batch') {
    if (filling || !c.items.length || c.items.length > 10 || new Set(c.items.map(x => x.id)).size !== c.items.length)
      throw new Error('每次限同一合集的 1 至 10 条不同作品，且不能有正在填写的任务')
    const rows = c.items.map(x => book.video(x.id, x.revision))
    const { account, series } = book.owner(rows[0].seriesId)
    if (account.platform !== '抖音' || account.channel !== 'desktop' || !series.remote ||
        rows.some(x => x.seriesId !== series.id || x.missing || !['ready', 'review', 'approved'].includes(x.status)))
      throw new Error('请先确定同一个桌面端账号和平台合集，排除缺失、退回、已发及待核实稿件')
    for (const row of rows) {
      if (row.status !== 'approved') {
        await book.request(row, series.id, '用户')
        await book.approve(row)
      } else await book.verifySeal(row)
    }
    if (!await ask(w, '批准并立即公开发布这 ' + rows.length + ' 条作品？', [
      '抖音桌面版 · ' + account.name + ' · ' + series.remote,
      '逐条上传 · 横竖双封面 · 公开 · 禁止下载 · 单条失败即暂停',
      ...rows.map((r,i) => (i + 1) + '. ' + r.title + (r.ai ? '（声明 AI 生成）' : '（无 AI 声明）'))
    ].join('\n'), '确认本批公开发布')) return view(new AccountBook(book.file))
    const remaining = rows.slice(1).map(({id, revision, seal}) => ({id, revision, seal}))
    await handoff(book, rows[0], w, { remaining, total: rows.length, index: 1, series: series.id })
    notice = { focus: rows[0].id }
    return view(book)
  }
  if (c.type === 'session') {
    const a = book.data.accounts.find(item => item.id === c.id)
    if (!a || a.platform !== '抖音' || a.channel === 'manual' || filling) throw new Error('请先结束正在填写的任务，并选择抖音账号')
    if (c.action === 'logout' && !await ask(w, '退出平台登录？', a.name + ' · ' + (a.channel === 'edge' ? 'Edge 网页版' : '抖音桌面版') + '\n将退出当前登录。账号资料与发布记录会保留。', '退出登录')) return view(book)
    const perform = async (from?: string): Promise<string> => {
      const timeout = AbortSignal.timeout(130_000)
      for (let attempt = 0; ; attempt++) {
        let bound = false
        try {
          return await withDesktopUi(cacheBaseInfo().dir, timeout,
            ui => runSession({ scan: ui.scan, act: async (op, node, text) => {
              if (!op.startsWith('session')) bound = true
              await ui.act(op, node, text)
            } }, a.channel === 'edge', a.name, c.action, from, false, timeout))
        } catch (err) {
          if (bound || timeout.aborted || attempt || !/读取抖音窗口超时|主窗口失去焦点|未找到抖音主窗口|正在切换页面|连接已断开/.test(String(err))) throw err
          mainLog('accountDesk', 'info', '重新连接抖音主页，未点击切换账号')
        }
      }
    }
    try { return { ...view(book), sessionNote: await perform() } }
    catch (e) {
      if (!(e instanceof SwitchLoginRequired) || c.action !== 'switch') throw e
      if (!enabled || w.isDestroyed() || !await ask(w, '切换登录账号？',
        '将先退出「' + e.current + '」，再登录「' + a.name + '」。如平台提供同名的一键登录，将使用该入口，否则请在抖音完成验证。',
        '退出并重新登录')) return view(book)
      check(enabled && !w.isDestroyed())
      return { ...view(book), sessionNote: await perform(e.current) }
    }
  }
  // MCP 直发会同步打开管理页。避免开窗自动扫库与进行中的发布争用台账和磁盘。
  if (c.type === 'scan' && filling) return view(book)
  if (c.type === 'scan') await book.scan()
  else if (c.type === 'account') notice = { focus: book.account(c.value).id }
  else if (c.type === 'series') {
    notice = { focus: (await book.series(c.value)).id }
    await book.scan()
  } else if (c.type === 'remove') book.remove(c.kind, c.id)
  else if (c.type === 'pickVideo' || c.type === 'import') {
    const sheet = c.type === 'import'
    const { canceled, filePaths } = await dialog.showOpenDialog(w, {
      properties: sheet ? ['openFile'] : ['openFile', 'multiSelections'],
      filters: [{ name: sheet ? '账号合集清单' : '成片', extensions: sheet ? ['json'] : ['mp4', 'mov', 'webm', 'mkv', 'm4v'] }]
    })
    if (canceled) return view(book)
    if (sheet) {
      const before = book.data.videos.length
      const published = book.data.videos.filter(x => x.status === 'published').length
      await book.importSheet(filePaths[0])
      const count = book.data.videos.filter(x => x.status === 'published').length - published
      if (!await ask(w, '导入本地合集与发布记录？', (book.data.videos[before] ? book.owner(book.data.videos[before].seriesId).account.name + ' · ' + (book.owner(book.data.videos[before].seriesId).series.remote || '无平台合集') + '\n' : '') + '新增 ' + (book.data.videos.length - before) + ' 条成片，登记 ' + count +
        ' 条历史发布。请只导入已核对的清单。\n' + filePaths[0], '确认导入')) {
        return view(new AccountBook(book.file))
      }
      notice = { focus: book.data.videos[before]?.seriesId }
    } else notice = { focus: (await book.receive(filePaths, '手动添加'))[0]?.id }
  } else if ('revision' in c) {
    const v = book.video(c.id, c.revision)
    if (c.type === 'stop') {
      if (filling?.id === v.id) filling.signal.abort()
      return view(book)
    }
    if (filling?.id === v.id && c.type !== 'show') throw new Error('正在填写，请稍后再操作')
    if (c.type === 'show') shell.showItemInFolder(v.path)
    if (c.type === 'edit') { book.edit(v, c.seriesId, c.draft); notice = { focus: v.id } }
    if (c.type === 'request') {
      await book.request(v, v.seriesId, '用户')
      notice = { focus: v.id, prompt: true }
    }
    if (c.type === 'return') book.reject(v, c.message, false)
    if (c.type === 'approve') await book.approve(v)
    if (c.type === 'fill' || c.type === 'resume') {
      await handoff(book, v, w, undefined, c.type === 'resume')
      return view(book)
    }
    if (c.type === 'reset' && await ask(w, '确认平台没有发布这条作品？', v.title + '\n请先检查平台草稿及投稿记录，以免重复上传。', '已核实未发'))
      book.reject(v, c.message, true)
    if (c.type === 'record' && await ask(w, '已在平台核对发布成功？', [book.owner(v.seriesId).account.name, v.title,
      new Date(c.when).toLocaleString(), c.receipt, '只登记结果，不会上传。'].join('\n'), '登记已发布'))
      await book.record(v, c.when, c.receipt)
  }
  commit(book)
  return view(book)
}

export function registerAccountDesk(): void {
  const onlyPanel = (sender: WebContents): BrowserWindow => {
    const w = panel
    check(!!w && enabled && sender === w.webContents)
    return w
  }
  ipcMain.handle('accountDesk:enable', (e, on: boolean) => {
    check(e.sender === editor)
    if (on === true) enabled = true
    else disableDesk()
  })
  ipcMain.handle('accountDesk:open', e => { check(e.sender === editor); openDesk() })
  ipcMain.handle('accountDesk:run', (e, cmd: DeskCommand) => transact(book => runCommand(onlyPanel(e.sender), book, cmd)))
  ipcMain.handle('accountDesk:pick', async (e, kind: string) => {
    const w = onlyPanel(e.sender)
    const folder = kind === 'folder'
    const result = await dialog.showOpenDialog(w, folder ? { properties: ['openDirectory', 'createDirectory'] } :
      { properties: ['openFile'], filters: [{ name: '图片', extensions: ['png', 'jpg', 'jpeg', 'webp'] }] })
    if (result.canceled) return ''
    if (!folder) registerMediaFiles(result.filePaths)
    return result.filePaths[0]
  })
  ipcMain.handle('accountDesk:exports', async (e, paths: string[], copy?: ExportCopy) => {
    check(e.sender === editor)
    const dir = resolve(exportDirInfo().dir)
    const files = paths.filter(p => resolve(dirname(p)) === dir)
    if (copy && (paths.length !== 1 || files.length !== 1)) throw new Error('每条文案只能关联导出目录中的一条视频')
    const sidecar = copy ? await saveExportCopy(files[0], copy) : undefined
    if (!enabled) return { sidecar }
    return transact(async book => {
      const previous = new Set(book.data.videos.map(v => v.id))
      const rows = await book.receive(files, '视频导出')
      if (copy) for (const v of rows) {
        if (previous.has(v.id) && v.status === 'ready' && v.revision === 1) book.edit(v, v.seriesId, { ...v, ...copy })
        else if (previous.has(v.id)) book.warnings.push('已保存同名文案，保留账号管理中已有的编辑或审批记录')
      }
      commit(book)
      if (rows.length) openDesk({ focus: rows[0].id })
      return { sidecar, videoIds: rows.map(v => v.id), warnings: [...book.warnings, ...(files.length < paths.length ? ['非导出目录的文件请手动添加'] : [])] }
    })
  })
  ipcMain.handle('accountDesk:agent', (e, args: DeskAgent) => transact(async book => {
    check(e.sender === editor)
    if (args.type === 'list') {
      if (args.verifyReceipt === true) {
        if (!args.videoId || args.refresh || args.seriesId && args.seriesId !== book.video(args.videoId).seriesId)
          throw new Error('核对回执需要指定一个待核实作品，不能同时扫描目录')
        const target = book.video(args.videoId)
        if (target.status !== 'published') await verifyPending(book, target.id, target.revision)
      }
      if (args.refresh === true && !filling) {
        await book.scan()
        commit(book)
        notify()
      }
      return { ...book.list(args), working: filling && { videoId: filling.id, step: filling.step } }
    }
    if (args.type === 'publish') {
      const v = await directPost(book, args, () => {
        openDesk({ focus: args.videoId })
        if (!panel || panel.isDestroyed()) throw new Error('账号管理窗口未打开')
        return panel
      })
      notify({ focus: v.id })
      return { ok: true, videoId: v.id, status: v.status, message: '已开始直发，请用 account_list 查询回执，未核实前不要重试。' }
    }
    if (args.type !== 'review') throw new Error('不支持的账号管理操作')
    const v = book.video(args.videoId)
    await book.request(v, args.seriesId, 'Agent')
    commit(book)
    openDesk({ focus: v.id, prompt: true })
    return { ok: true, videoId: v.id, status: v.status, message: '已弹出预览，等待用户审批。尚未上传或发布，请勿代替用户操作。' }
  }))
}
