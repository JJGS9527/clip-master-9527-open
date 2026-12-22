import { createHash, randomUUID } from 'node:crypto'
import { createReadStream, existsSync, mkdirSync, readFileSync, renameSync, statSync, writeFileSync, openSync, closeSync, unlinkSync, fsyncSync } from 'node:fs'
import { readdir, realpath, stat } from 'node:fs/promises'
import { basename, dirname, extname, isAbsolute, join, relative, resolve, sep } from 'node:path'
import {
  channelNames, channelOf, deskEpisode, deskLabels, deskPlatforms, type ExportCopy, type DeskAccount, type DeskAgent, type DeskData, type DeskDraft,
  type DeskSeries, type DeskStatus, type DeskVideo, type DirectPost
} from '../../shared/accountDesk'

const videoExt = /^\.(mp4|mov|mkv|webm|m4v)$/i
const imageExt = /^\.(png|jpe?g|webp)$/i
const key = (s: string): string => process.platform === 'win32' ? resolve(s).toLowerCase() : resolve(s)
const clean = (s: string, length = 120): string => {
  if (typeof s !== 'string' || s.length > length) throw new Error('请检查文字内容和长度，上限 ' + length + ' 字')
  return s.trim()
}
const required = (s: string): string => {
  const value = clean(s)
  if (!value) throw new Error('请填写名称或标题')
  return value
}
const timeKey = (file: string): string => {
  const s = statSync(file, { throwIfNoEntry: false })
  return s?.isFile() && s.size ? [s.size, s.mtimeMs, s.ctimeMs, s.ino].join('/') : ''
}
async function digest(path: string, pattern: RegExp): Promise<string> {
  if (!isAbsolute(path) || !pattern.test(extname(path))) throw new Error('不支持的文件类型')
  const stamp = timeKey(path)
  if (!stamp) throw new Error('文件不存在或为空，请检查 ' + basename(path))
  const h = createHash('sha256')
  // 长视频仍做完整内容校验，用较大读取块减少跨磁盘的读请求次数。
  for await (const chunk of createReadStream(path, { highWaterMark: 1024 * 1024 })) h.update(chunk)
  if (timeKey(path) !== stamp) throw new Error('文件正在写入，请稍后刷新')
  return h.digest('hex')
}
function transition(v: DeskVideo, status: DeskStatus, what: string): void {
  if (status !== 'verify') {
    delete v.submissionPending
    delete v.resumable
  }
  v.status = status
  v.message = what
  v.revision++
  v.history.push({ when: Date.now(), what })
  if (status !== 'review' && status !== 'approved') delete v.seal
}
const editable = (v: DeskVideo): boolean => ['ready', 'returned'].includes(v.status)
const episode = (v: DeskVideo): string | undefined => deskEpisode(v.path)
const titleKey = (s: string): string => s.normalize('NFKC').replace(/[\s\u200b\ufeff]/g, '')
function byEpisode(a: string, b: string): number {
  const number = (name: string): number => Number(deskEpisode(name) ?? Number.MAX_SAFE_INTEGER)
  return number(a) - number(b) || a.localeCompare(b, 'zh-CN', { numeric: true })
}
function lookup<T extends { id: string }>(rows: T[], id: string): T {
  const row = rows.find(x => x.id === id)
  if (!row) throw new Error('未找到对应记录，请刷新后重新选择')
  return row
}

// 只写入导出目录旁的同名资料，原视频被替换时不会误读旧文案。
export async function saveExportCopy(path: string, copy: ExportCopy): Promise<string> {
  const title = required(copy.title)
  const description = clean(copy.description, 1000)
  if ([...title].length > 30) throw new Error('发布标题上限为 30 字')
  const hash = await digest(path, videoExt)
  const file = path.slice(0, -extname(path).length) + '.publish.json'
  if (existsSync(file) && (statSync(file).size > 32_768 ||
    JSON.parse(readFileSync(file, 'utf8')).format !== 'kb-publish-copy/1')) throw new Error('已有其他同名资料，未覆盖')
  const tmp = file + '.' + randomUUID() + '.tmp'
  writeFileSync(tmp, JSON.stringify({ format: 'kb-publish-copy/1', hash, title, description }, null, 2), { flag: 'wx' })
  renameSync(tmp, file)
  return file
}

export class AccountBook {
  data: DeskData
  warnings: string[] = []
  private snapshot?: string
  constructor(readonly file: string) {
    this.snapshot = existsSync(file) ? readFileSync(file, 'utf8') : undefined
    this.data = this.snapshot !== undefined ? JSON.parse(this.snapshot) :
      { version: 1, accounts: [], series: [], videos: [] }
    const { version, accounts, series, videos } = this.data
    if (version !== 1 || ![accounts, series, videos].every(Array.isArray))
      throw new Error('账号记录格式不支持，已停止写入，请保留原文件')
    for (const a of accounts) a.channel = channelOf(a.platform, a.channel)
    for (const v of videos) {
      if (v.status === 'published' && !v.publishedVia && v.seriesId) v.publishedVia = this.owner(v.seriesId).account.channel
    }
  }
  save(): void {
    mkdirSync(dirname(this.file), { recursive: true })
    // 安装版与独立窗口会共享同一台账。独占临时文件直到原子替换，过期的读者不能把已提交状态改回待发布。
    const tmp = this.file + '.writing'
    const data = JSON.stringify(this.data, null, 2)
    let fd: number
    try { fd = openSync(tmp, 'wx') }
    catch (e) {
      if ((e as NodeJS.ErrnoException).code === 'EEXIST') throw new Error('账号台账正在写入或上次写入中断，请核对后刷新，未覆盖记录')
      throw e
    }
    try {
      try {
        if (this.snapshot !== (existsSync(this.file) ? readFileSync(this.file, 'utf8') : undefined))
          throw new Error('其他窗口已更新账号台账，请刷新后再操作')
        writeFileSync(fd, data, 'utf8')
        fsyncSync(fd)
      } finally { closeSync(fd) }
      renameSync(tmp, this.file)
      this.snapshot = data
    } catch (e) {
      unlinkSync(tmp)
      throw e
    }
  }
  video(id: string, revision?: number): DeskVideo {
    const row = lookup(this.data.videos, id)
    if (revision !== undefined && revision !== row.revision) throw new Error('这条成片已更新，请重新预览')
    return row
  }
  owner(seriesId: string): { account: DeskAccount; series: DeskSeries } {
    const series = lookup(this.data.series, seriesId)
    return { series, account: lookup(this.data.accounts, series.accountId) }
  }
  account(input: Omit<DeskAccount, 'channel'> & Partial<Pick<DeskAccount, 'channel'>>): DeskAccount {
    const { accounts, series, videos } = this.data
    const name = required(input.name)
    const platform = required(input.platform)
    if (!deskPlatforms.some(p => p === platform)) throw new Error('请先选择平台')
    if (accounts.some(a => a.id !== input.id && a.name === name && a.platform === platform))
      throw new Error('这个平台已经有同名账号')
    const channel = channelOf(platform, input.channel ?? accounts.find(a => a.id === input.id)?.channel)
    const row = { id: input.id || randomUUID(), name, platform, channel, note: clean(input.note, 500) }
    if (!input.id) accounts.push(row)
    else {
      const old = lookup(accounts, input.id)
      if (old.channel !== channel && videos.some(v => series.some(s => s.accountId === old.id && s.id === v.seriesId)
          && ['review', 'approved', 'verify'].includes(v.status)))
        throw new Error('请先退回审批中的稿件、撤回批准或核实上传结果，再切换发布通道')
      if ((old.name !== name || old.platform !== platform) &&
          videos.some(v => series.some(s => s.accountId === old.id && s.id === v.seriesId) && !editable(v)))
        throw new Error('此账号已有审批或发布记录，不能更换身份。可新建账号或修改备注')
      Object.assign(old, row)
    }
    return row
  }
  async series(input: DeskSeries): Promise<DeskSeries> {
    const { series, videos } = this.data
    lookup(this.data.accounts, input.accountId)
    const name = required(input.name)
    if (!isAbsolute(input.folder) || !(await stat(input.folder)).isDirectory()) throw new Error('请选择成片文件夹')
    const folder = await realpath(input.folder)
    if (series.some(s => s.id !== input.id && s.accountId === input.accountId && (s.name === name || key(s.folder) === key(folder))))
      throw new Error('该账号已有同名合集或已绑定此目录')
    const row = { id: input.id || randomUUID(), name, folder, accountId: input.accountId, remote: clean(input.remote) }
    if (!input.id) series.push(row)
    else {
      const old = lookup(series, input.id)
      if (old.accountId !== input.accountId) throw new Error('不能把整个合集转移到另一个账号')
      if (videos.some(v => v.seriesId === old.id && ['review', 'approved', 'verify'].includes(v.status)))
        throw new Error('请先处理本合集的审批和待核实作品')
      Object.assign(old, row)
    }
    return row
  }
  remove(kind: 'account' | 'series', id: string): void {
    if (kind === 'account') {
      if (this.data.series.some(s => s.accountId === id)) throw new Error('请先移除账号下的空合集')
      this.data.accounts = this.data.accounts.filter(a => a.id !== id)
    } else {
      if (this.data.videos.some(v => v.seriesId === id)) throw new Error('为保留成片记录，只能移除空合集')
      this.data.series = this.data.series.filter(s => s.id !== id)
    }
  }
  // 同账号跨合集按内容去重。不同账号可以共用同一份成片，每次单独审批。
  private same(hash: string, seriesId: string, except?: string): DeskVideo | undefined {
    const accountId = seriesId && this.owner(seriesId).account.id
    return this.data.videos.find(v => v.id !== except && v.hash === hash &&
      (v.seriesId && this.owner(v.seriesId).account.id) === accountId)
  }
  async add(file: string, seriesId: string, source: string): Promise<DeskVideo> {
    if (!isAbsolute(file) || !videoExt.test(extname(file))) throw new Error('请选择视频文件')
    const path = await realpath(file)
    const stamp = timeKey(path)
    if (!stamp) throw new Error('视频为空或已移走')
    const prior = this.data.videos.filter(v => key(v.path) === key(path))
    const cached = prior.find(v => v.stamp === stamp && !v.missing)
    const hash = cached?.hash ?? await digest(path, videoExt)
    for (const old of prior) {
      if (old.hash !== hash) {
        old.missing = true
        if (['approved', 'review'].includes(old.status)) transition(old, 'returned', '原视频已替换，请审核新版本')
      }
    }
    const manuallyRouted = prior.find(v => v.hash === hash && v.routedFrom?.includes(seriesId))
    if (manuallyRouted) return manuallyRouted
    const existing = this.same(hash, seriesId) ?? (!seriesId ? prior.find(v => v.hash === hash) : undefined)
    if (existing) {
      if (existing.missing || key(existing.path) === key(path)) {
        if (existing.missing && ['review', 'approved'].includes(existing.status)) transition(existing, 'returned', '已重新定位文件，请复审')
        Object.assign(existing, { path, stamp, missing: false })
      }
      return existing
    }
    const inbox = seriesId && this.same(hash, '')
    if (inbox) {
      Object.assign(inbox, { seriesId, path, stamp, missing: false })
      transition(inbox, 'ready', '已按目录归入合集')
      return inbox
    }
    const stem = path.slice(0, -extname(path).length)
    const cover = (suffix: string): string => ['.png', '.jpg', '.webp'].map(e => stem + '-' + suffix + e).find(existsSync) || ''
    const row: DeskVideo = {
      id: randomUUID(), seriesId, path, hash, stamp, source, created: Date.now(), revision: 1, status: 'ready',
      title: basename(stem).replace(/^(?:.*?第\s*\d+\s*集\s*[-_－]\s*|\d{1,3}[ .、_－-]+)/, '') || basename(stem), description: '',
      landscape: cover('4x3'), portrait: cover('3x4'), ai: true,
      history: [{ when: Date.now(), what: source + ' · 收录成片' }]
    }
    const sidecar = stem + '.publish.json'
    if (existsSync(sidecar)) {
      try {
        if (statSync(sidecar).size > 32_768) throw new Error('资料太大')
        const copy = JSON.parse(readFileSync(sidecar, 'utf8'))
        if (copy.format !== 'kb-publish-copy/1' || copy.hash !== hash) throw new Error('与当前视频不匹配')
        Object.assign(row, { title: required(copy.title), description: clean(copy.description, 1000) })
      } catch (e) { this.warnings.push(basename(sidecar) + ' · 已忽略发布资料 · ' + String(e)) }
    }
    this.data.videos.push(row)
    return row
  }
  async receive(files: string[], source: string): Promise<DeskVideo[]> {
    const rows: DeskVideo[] = []
    for (const file of files) {
      try {
        const matches = this.data.series.filter(s => key(s.folder) === key(dirname(file)))
        for (const s of matches.length ? matches : [null]) rows.push(await this.add(file, s?.id ?? '', source))
      } catch (e) { this.warnings.push(basename(file) + ' · ' + String(e)) }
    }
    return rows
  }
  async scan(): Promise<void> {
    this.warnings = []
    for (const v of [...this.data.videos]) {
      try {
        const stamp = timeKey(v.path)
        v.missing = !stamp
        if (stamp && stamp !== v.stamp && !this.data.videos.some(x => x.path === v.path && x.stamp === stamp && x.id !== v.id))
          await this.add(v.path, v.seriesId, '更新版本')
        else if (stamp && stamp !== v.stamp) v.missing = true
      } catch { v.missing = true }
      if (v.missing && ['review', 'approved'].includes(v.status)) transition(v, 'returned', '原文件缺失或已更换，请重新审批')
    }
    for (const s of this.data.series) {
      try {
        const paths = (await readdir(s.folder, { withFileTypes: true })).filter(e => e.isFile() && videoExt.test(extname(e.name)))
          .map(e => e.name).sort(byEpisode)
        for (const name of paths) {
          try { await this.add(join(s.folder, name), s.id, '目录扫描') }
          catch (e) { this.warnings.push(name + ' · ' + String(e)) }
        }
      } catch { this.warnings.push('无法读取「' + s.name + '」的目录，请检查磁盘或修改路径') }
    }
  }
  edit(v: DeskVideo, seriesId: string, d: DeskDraft): void {
    if (!editable(v)) throw new Error('请先退回再编辑')
    if (seriesId) this.owner(seriesId)
    if (this.same(v.hash, seriesId, v.id)) throw new Error('该账号已有这条成片，请查看原记录')
    const cover = (p: string): string => {
      if (p && (!isAbsolute(p) || !imageExt.test(extname(p)) || !timeKey(p))) throw new Error('封面不可用')
      return p
    }
    if (v.seriesId && v.seriesId !== seriesId) {
      v.routedFrom = [...new Set([...(v.routedFrom || []), v.seriesId])].filter(id => id !== seriesId)
    }
    Object.assign(v, { seriesId, title: required(d.title), description: clean(d.description, 4000),
      landscape: cover(d.landscape), portrait: cover(d.portrait), ai: d.ai === true })
    transition(v, 'ready', '已更新发布资料')
  }
  private duplicate(v: DeskVideo): DeskVideo | undefined {
    const { account } = this.owner(v.seriesId)
    const ep = episode(v)
    const key = titleKey(v.title)
    const sameAccount = new Set(this.data.series.filter(s => s.accountId === account.id).map(s => s.id))
    return this.data.videos.find(x => x.id !== v.id && !editable(x) && sameAccount.has(x.seriesId) &&
      (x.hash === v.hash || (key && titleKey(x.title) === key) ||
        (ep && x.seriesId === v.seriesId && episode(x) === ep)))
  }
  private async fingerprint(v: DeskVideo): Promise<string> {
    const { account, series } = this.owner(v.seriesId)
    const dupe = this.duplicate(v)
    if (dupe) throw new Error('同一集或同标题作品' + deskLabels[dupe.status] + '，请先核对，避免重复')
    if (v.missing || await digest(v.path, videoExt) !== v.hash) throw new Error('视频已更换，请刷新目录后重新送审')
    const photos = await Promise.all([v.landscape, v.portrait].map(p => p ? digest(p, imageExt) : ''))
    return createHash('sha256').update(JSON.stringify([account.id, account.platform, account.name, series,
      v.path, v.hash, v.title, v.description, v.ai, photos,
      ...(account.channel === 'desktop' ? [] : [account.channel])])).digest('hex')
  }
  // 直发是单独的用户意图，不写入虚假的送审或人工批准历史。
  async prepareDirect(input: DirectPost): Promise<DeskVideo> {
    if (!Number.isSafeInteger(input.revision)) throw new Error('请先刷新成片版本')
    const v = this.video(input.videoId, input.revision)
    const { account, series } = this.owner(v.seriesId)
    if (account.platform !== '抖音' || account.channel === 'manual' || account.channel !== (input.channel ?? 'desktop'))
      throw new Error('请明确核对直发通道，未指定时直接发布仅支持抖音桌面版')
    if (input.seriesId !== series.id || input.accountId !== account.id || input.accountName !== account.name ||
        input.collection !== series.remote || input.title !== v.title) throw new Error('直发账号、合集或标题已变化，请刷新')
    if (input.continueUploaded) {
      if (account.channel !== 'edge' || v.status !== 'verify' || v.submissionPending || !v.resumable || !v.seal || v.published || v.receipt ||
          !v.portrait || !v.landscape || v.missing || !v.history.some(h=>h.what.startsWith('已发起直接公开发布，等待抖音网页版')) ||
          this.same(v.hash, series.id, v.id)) throw new Error('不允许对该上传续填或二次提交')
      await this.verifySeal(v)
      return v
    }
    if (!['ready', 'review', 'approved'].includes(v.status) || v.missing) throw new Error('作品已发、待核实、已退回或文件缺失，不能直发')
    if (!v.portrait || !v.landscape) throw new Error('直接发布需要横竖双封面')
    if (this.same(v.hash, series.id, v.id)) throw new Error('此账号已有相同成片')
    if (v.status === 'ready') v.seal = await this.fingerprint(v)
    else await this.verifySeal(v)
    return v
  }
  beginDirect(v: DeskVideo): void {
    if (!v.seal || !['ready', 'review', 'approved'].includes(v.status)) throw new Error('直发资料未经核对')
    transition(v, 'verify', '已发起直接公开发布，等待' + channelNames[this.owner(v.seriesId).account.channel] + '回执')
  }
  // 发送前落盘。就算进程在鼠标按下后崩溃，重启也只能核对回执，不能续填或再次直发。
  markSubmitting(id: string, revision: number): number {
    const v = this.video(id, revision)
    if (v.status !== 'verify' || v.resumable || v.submissionPending) throw new Error('本稿件不可重复提交')
    v.submissionPending = true
    transition(v, 'verify', '已进入提交阶段，等待作品列表回执，勿重复发布')
    return v.revision
  }
  async request(v: DeskVideo, seriesId: string, by: string): Promise<void> {
    if (!seriesId || (v.seriesId && v.seriesId !== seriesId)) throw new Error('请指定正确的目标合集')
    if (v.status === 'review') {
      await this.verifySeal(v)
      return
    }
    if (!editable(v)) throw new Error('作品' + deskLabels[v.status] + '，不能重复送审')
    if (!v.seriesId) {
      if (this.same(v.hash, seriesId, v.id)) throw new Error('此账号已有相同成片')
      v.seriesId = seriesId
    }
    v.seal = await this.fingerprint(v)
    v.submitted = Date.now()
    transition(v, 'review', by + ' 提交审批 · ' + channelNames[this.owner(seriesId).account.channel])
  }
  async verifySeal(v: DeskVideo): Promise<void> {
    if (!v.seal || v.seal !== await this.fingerprint(v)) throw new Error('送审资料已变动，请退回并重新预览')
  }
  async approve(v: DeskVideo): Promise<void> {
    if (v.status !== 'review') throw new Error('请先提交审批')
    await this.verifySeal(v)
    transition(v, 'approved', '用户已批准，尚未发布')
  }
  reject(v: DeskVideo, message: string, reset: boolean): void {
    if (reset ? v.status !== 'verify' : !['review', 'approved'].includes(v.status)) throw new Error('当前状态不可退回')
    transition(v, 'returned', (reset ? '人工核实未发' : '退回修改') + ' · ' + (clean(message, 500) || '请检查成片及发布资料'))
  }
  async resumeSeal(v: DeskVideo): Promise<string> {
    if (v.status !== 'verify' || this.owner(v.seriesId).account.channel !== 'desktop' ||
        v.submissionPending || !v.resumable || !v.seal)
      throw new Error('不确定是否已提交，请核对平台投稿列表')
    return this.fingerprint(v)
  }
  async beginFill(v: DeskVideo): Promise<void> {
    if (v.status !== 'approved' || this.owner(v.seriesId).account.platform !== '抖音') throw new Error('请先批准抖音稿件')
    await this.verifySeal(v)
    const channel = this.owner(v.seriesId).account.channel
    if (channel === 'manual') throw new Error('此账号仅支持手动登记')
    transition(v, 'verify', channelNames[channel] + '已开始填写，请核实结果，勿重复上传')
  }
  async record(v: DeskVideo, when: number, receipt: string, verified = false): Promise<void> {
    if (!v.seriesId || !['ready', 'approved', 'verify', 'returned'].includes(v.status)) throw new Error('当前无法登记，请先检查作品状态')
    if (!Number.isFinite(when) || when <= 0 || when > Date.now() + 60000) throw new Error('请填写实际发布时间')
    if (v.status === 'approved') await this.verifySeal(v)
    else if (v.status !== 'verify') await this.fingerprint(v)
    v.receipt = clean(receipt, 500)
    v.publishedVia = this.owner(v.seriesId).account.channel
    v.published = when
    transition(v, 'published', verified ? '已由账号管理核对作品列表' : '已由用户核对发布记录')
  }
  list(args: Extract<DeskAgent, { type: 'list' }>) {
    const { accounts, series, videos } = this.data
    const summaries = series.map(s => {
      const pool = videos.filter(v => v.seriesId === s.id)
      const published = pool.filter(v => v.status === 'published').sort((a, b) => (b.published || 0) - (a.published || 0))
      const inProgress = pool.filter(v => ['review', 'verify', 'approved'].includes(v.status))
      const waiting = pool.filter(v => v.status === 'ready' && !v.missing)
      const next = waiting.sort((a, b) => byEpisode(a.path, b.path)).find(v => !this.duplicate(v))
      const brief = (v?: DeskVideo) => v && ({ videoId: v.id, file: basename(v.path), status: v.status })
      return { ...s, published: published.length, latest: brief(published[0]), ready: waiting.length,
        inProgress: inProgress.map(brief), next: inProgress.length ? null : brief(next) ?? null }
    })
    const filter = videos.filter(v => (!args.videoId || args.videoId === v.id) && (!args.seriesId || v.seriesId === args.seriesId))
    const offset = Math.max(0, Math.floor(Number(args.offset) || 0))
    return { ok: true, accounts, series: summaries, warnings: this.warnings, total: filter.length, offset,
      videos: filter.slice(offset, offset + 50).map(v => ({
        videoId: v.id, revision: v.revision, seriesId: v.seriesId, path: v.path, title: v.title,
        status: v.status, label: deskLabels[v.status], message: v.message, missing: !!v.missing,
        submissionPending: !!v.submissionPending, resumable: !!v.resumable && !v.submissionPending,
        channel: v.publishedVia ?? (v.seriesId ? this.owner(v.seriesId).account.channel : undefined),
        published: v.published && new Date(v.published).toISOString(), receipt: v.receipt,
        ...(args.videoId ? { history: v.history, description: v.description, declareAi: v.ai } : {})
      })) }
  }

  /** 用户选择的单合集清单。路径限于清单目录内部，历史回执必须匹配本机成片 SHA-256。 */
  async importSheet(file: string): Promise<void> {
    const root = await realpath(dirname(file))
    const inside = async (path: string): Promise<string> => {
      if (!path || isAbsolute(path)) throw new Error('清单中请使用相对路径')
      const full = await realpath(resolve(root, path))
      const rel = relative(root, full)
      if (rel === '..' || rel.startsWith('..' + sep) || isAbsolute(rel)) throw new Error('文件超出清单目录')
      return full
    }
    if (statSync(file).size > 4_000_000) throw new Error('清单过大')
    const sheet = JSON.parse(readFileSync(file, 'utf8').replace(/^\uFEFF/, ''))
    if (sheet.format !== 'kb-account-series/1' || !Array.isArray(sheet.items)) throw new Error('请选择账号管理的合集清单')
    const a = this.data.accounts.find(x => x.name === sheet.account && x.platform === sheet.platform)
      ?? this.account({ name: sheet.account, platform: sheet.platform, channel: sheet.channel, id: '', note: '' })
    if (sheet.channel && a.channel !== channelOf(a.platform, sheet.channel))
      throw new Error('清单通道与同名账号设置不一致，请核对账号后再导入')
    const folder = await inside(sheet.folder)
    const s = this.data.series.find(x => x.accountId === a.id && x.name === sheet.series)
      ?? await this.series({ id: '', name: sheet.series, accountId: a.id, folder, remote: sheet.remote || '' })
    if (key(s.folder) !== key(folder)) throw new Error('同名合集已有其他目录')
    if (sheet.remote && s.remote !== sheet.remote) throw new Error('平台合集与已有设置不一致，请先核对')
    for (const item of sheet.items) {
      const parts = String(item.file).split(/[\\/]/)
      if (parts.length > (sheet.projectFolders === true ? 2 : 1) || parts.some(x => !x || x === '.' || x === '..' || x.includes(':')))
        throw new Error('无效的视频名')
      const path = await inside(join(sheet.folder, item.file))
      const rel = relative(folder, path)
      if (isAbsolute(rel) || rel === '..' || rel.startsWith('..' + sep) || rel.split(sep).length !== parts.length)
        throw new Error('请使用合集目录中的视频')
      const v = await this.add(path, s.id, '导入清单')
      if (v.hash !== item.hash || v.seriesId !== s.id) throw new Error('文件不匹配，已取消整次导入 · ' + item.file)
      if (!editable(v) || v.revision > 1) {
        // 同一清单再次导入时仅补齐已核验的回执，保留手工修改、退回与在途审批。
        if (item.published && v.status === 'ready' && v.title === item.title &&
            v.description === (item.description || '').trim() && v.ai === (item.ai === true))
          await this.record(v, Date.parse(item.published), item.receipt || '导入历史记录')
        continue
      }
      this.edit(v, s.id, { title: item.title, description: item.description || '', ai: item.ai === true,
        portrait: item.portrait ? await inside(item.portrait) : '',
        landscape: item.landscape ? await inside(item.landscape) : '' })
      if (item.published) await this.record(v, Date.parse(item.published), item.receipt || '导入历史记录')
    }
  }
}
