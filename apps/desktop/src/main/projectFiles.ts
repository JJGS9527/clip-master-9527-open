import { randomUUID } from 'node:crypto'
import { constants, existsSync, statSync } from 'node:fs'
import { copyFile, link, mkdir, readFile, readdir, rename, rm, writeFile } from 'node:fs/promises'
import { basename, dirname, join, resolve } from 'node:path'
import { app } from 'electron'
import {
  checkProjectLoadable,
  getTimeline,
  normalizeProjectPayloads,
  parseProjectWithReport,
  PROJECT_EXT,
  PROJECT_VERSION,
  type Project
} from '@kb/project-schema'
import {
  hasProjectExtension,
  isAutosaveDraftPath,
  projectFileStem,
  resolveProjectSaveTarget,
  PROJECT_COVER_KEY,
  PROJECT_META_KEY,
  PROJECT_SESSION_KEY,
  type AutosaveEntry,
  type OpenProjectResult,
  type ProjectFileMeta,
  type RecentProject,
  type RelinkResult
} from '../shared/projectFile'
import { mainCount, mainError, mainLog } from './fileLog'
import { autosaveDir as pathsAutosaveDir, recentProjectsFile, registerMediaFiles } from './paths'
import { collectProjectMedia } from './projectMedia'
import { restoreBundledLogos } from './bundledLogos'
import { carryProxies } from './proxyMedia'
import { applyRelink, autoRelink, findMissingAssets, registerProjectMediaRoots } from './relinkMedia'
import { carryCoverFiles, projectCacheDir, projectMediaRoots } from './storage'
import { carryBallSources,registerBallSources } from './ballSources'
import { carryProjectScenes } from './projectMgSources'

/** 封面配方（{@link PROJECT_COVER_KEY}）里用到的本地图片：底图 + 图片图层。data: / 网络地址不算 */
function coverImageSources(cover: unknown): string[] {
  if (!cover || typeof cover !== 'object') return []
  const spec = cover as { bgSrc?: unknown; layers?: unknown; variants?: unknown }
  const out: string[] = []
  if (typeof spec.bgSrc === 'string') out.push(spec.bgSrc)
  if (Array.isArray(spec.layers)) {
    for (const layer of spec.layers) {
      if (!layer || typeof layer !== 'object' || (layer as { kind?: unknown }).kind !== 'image') continue
      const src = (layer as { src?: unknown }).src
      if (typeof src === 'string') out.push(src)
    }
  }
  // 比例版本（自动封面的 4:3 / 3:4…）里的图一样要带进工程缓存、一样要放行
  if (spec.variants && typeof spec.variants === 'object') {
    for (const one of Object.values(spec.variants as Record<string, unknown>)) {
      if (one && typeof one === 'object' && one !== cover) out.push(...coverImageSources({ ...(one as Record<string, unknown>), variants: undefined }))
    }
  }
  return [...new Set(out.filter((src) => src && !/^(data|blob|https?|kb-media):/i.test(src)))]
}

/** 按「旧路径 → 新路径」改写封面配方里的图片路径（比例版本里的也改） */
function rewriteCoverSources(cover: Record<string, unknown>, moved: Record<string, string>): Record<string, unknown> {
  const swap = (value: unknown): unknown => (typeof value === 'string' && moved[value] ? moved[value] : value)
  const layers = Array.isArray(cover.layers)
    ? cover.layers.map((layer) =>
      layer && typeof layer === 'object' && (layer as { kind?: unknown }).kind === 'image'
        ? { ...(layer as Record<string, unknown>), src: swap((layer as { src?: unknown }).src) }
        : layer
    )
    : cover.layers
  const variants =
    cover.variants && typeof cover.variants === 'object'
      ? Object.fromEntries(
        Object.entries(cover.variants as Record<string, unknown>).map(([ratio, one]) => [
          ratio,
          one && typeof one === 'object' ? rewriteCoverSources({ ...(one as Record<string, unknown>), variants: undefined }, moved) : one
        ])
      )
      : cover.variants
  return { ...cover, bgSrc: swap(cover.bgSrc), layers, ...(variants !== undefined ? { variants } : {}) }
}

/**
 * 保存前把封面引用的缓存图片带进这个工程自己的缓存，并改写配方里的路径。
 * 首次保存（图在「未保存工程」缓存里）、另存为（图在旧工程缓存里）都靠这一步。
 */
async function carryProjectCover(
  project: Project,
  path: string
): Promise<{ project: Project; moved?: Record<string, string> }> {
  const record = project as unknown as Record<string, unknown>
  const cover = record[PROJECT_COVER_KEY]
  const sources = coverImageSources(cover)
  if (!sources.length) return { project }
  const moved = await carryCoverFiles(sources, dirname(path)).catch(() => ({}) as Record<string, string>)
  if (!Object.keys(moved).length) return { project }
  const next = { ...record, [PROJECT_COVER_KEY]: rewriteCoverSources(cover as Record<string, unknown>, moved) }
  return { project: next as unknown as Project, moved }
}

const CAT = 'project:file'

/** 最近项目最多留多少条。再多也没人翻，而且每条都要 stat 一次文件。 */
const RECENT_MAX = 24
// Isolated development runs do not write to the user's system-wide recent list.
const isolatedTest = !app.isPackaged && process.argv.includes('--enable-automation') &&
  process.argv.some(arg => arg.startsWith('--user-data-dir='))

/** 同一个工程保留几份自动保存草稿。 */
const AUTOSAVE_KEEP_PER_PROJECT = 3

/** 自动保存目录里总共最多留多少份（防止长期使用后攒出上千个文件）。 */
const AUTOSAVE_KEEP_TOTAL = 40

function recentFile(): string {
  return recentProjectsFile()
}

function autosaveDir(): string {
  return pathsAutosaveDir()
}

/** 主时间线时长（秒）。给最近项目列表显示一行摘要用，算不出来就当 0。 */
function mainTimelineSeconds(project: Project): number {
  try {
    const timeline = getTimeline(project)
    const end = timeline.clips.reduce(
      (max, clip) => Math.max(max, clip.startFrame + Math.max(0, clip.outFrame - clip.inFrame)),
      0
    )
    return Number((end / Math.max(1, project.fps)).toFixed(2))
  } catch {
    return 0
  }
}

export function buildProjectMeta(project: Project): ProjectFileMeta {
  return {
    app: 'clip-master-9527',
    appVersion: app.getVersion(),
    savedAt: new Date().toISOString(),
    projectVersion: PROJECT_VERSION,
    stats: {
      timelines: project.timelines.length,
      clips: project.timelines.reduce((sum, item) => sum + item.clips.length, 0),
      assets: project.assets.length,
      durationSec: mainTimelineSeconds(project)
    }
  }
}

/**
 * 把工程序列化成存档文本。
 *
 * 缩进保留（`null, 2`）：存档是纯文本的，用户偶尔会手改一两个数值、或者用 git 管它，
 * 压成一行省下的空间远不值这点可维护性。
 */
/** 保存前「打开得了吗」自检只查这么大以内的存档（字符数），见 serializeProject */
const SAVE_CHECK_MAX_CHARS = 8_000_000

export function serializeProject(project: Project): { body: string; meta: ProjectFileMeta } {
  /**
   * 存下来的文件一定要打得开。
   *
   * 2026-10-13：编辑器改字幕样式时往 `subtitle.durationFrames` 写了 0，schema 不认，
   * 罗斯福那份工程（连同三份自动保存草稿）保存得好好的、打开时整份被拒。写入那一侧已经改了，
   * 这里再兜两层：① 已知的这类非法值存之前就去掉；② 按「打开工程」那条路自检一遍，
   * 打开时会被去掉字段 / 根本打不开的话记进日志 —— 下一个同类 bug 在保存时就能看到，不用等到重开工程。
   * 自检只读，不拦保存：用户的编辑永远先落盘。
   */
  const normalized = normalizeProjectPayloads(project)
  if (normalized.fixed) mainLog(CAT, 'info', '保存前去掉了片段载荷里不合法的时长', { 条数: normalized.fixed })
  const safe = normalized.project
  const meta = buildProjectMeta(safe)
  const body = JSON.stringify({ ...safe, [PROJECT_META_KEY]: meta }, null, 2)
  // 自检在主进程同步跑：320 KB 的工程 7ms；带词级转写的几十 MB 存档要几百毫秒，会卡住预览取帧，太大就不查了
  if (body.length <= SAVE_CHECK_MAX_CHARS) {
    const check = checkProjectLoadable(safe)
    if (check.issues.length) {
      mainCount('project.save.unloadable')
      mainError(CAT, '这份工程存下来之后打不开（schema 不认），照常保存，请把日志发给开发者', undefined, {
        问题: check.issues.slice(0, 10)
      })
    } else if (check.repairs.length) {
      mainCount('project.save.needsRepair')
      mainLog(CAT, 'warn', '这份工程里有字段 schema 不认，下次打开时会被去掉', { 明细: check.repairs.slice(0, 10) })
    }
  }
  return { body, meta }
}

export class ProjectNameConflict extends Error {
  constructor(path: string) {
    super(`「${basename(path)}」已存在，未覆盖。请用「另存为」选择其他名称，或明确选择要替换的 ${PROJECT_EXT} 文件。`)
  }
}

// 先按进入主进程的顺序排队。同一文件的素材收集、源码、工程和回执一起串行。
const fileWriters = new Map<string, Promise<unknown>>()
function orderedWrite<T>(key: string, job: () => Promise<T>): Promise<T> {
  const last = fileWriters.get(key) ?? Promise.resolve()
  const current = last.then(job, job)
  fileWriters.set(key, current)
  return current.finally(() => {
    if (fileWriters.get(key) === current) fileWriters.delete(key)
  })
}

async function writeFileAtomic(path: string, body: string, createOnly = false): Promise<void> {
  const tmp = `${path}.${process.pid}.${randomUUID()}.tmp`
  try {
    await writeFile(tmp, body, { encoding: 'utf8', flag: 'wx' })
    if (createOnly) {
      try {
        await link(tmp, path).catch((error: NodeJS.ErrnoException) => {
          if (error.code === 'EEXIST') throw error
          return copyFile(tmp, path, constants.COPYFILE_EXCL)
        })
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code === 'EEXIST') throw new ProjectNameConflict(path)
        throw error
      }
      return
    }
    for (let i = 0; ; i++) {
      try {
        await rename(tmp, path)
        return
      } catch (error) {
        if (i < 4 && ['EACCES','EPERM','EBUSY'].includes((error as NodeJS.ErrnoException).code ?? '')) {
          await new Promise(resolve => setTimeout(resolve, 25 * (2 ** i)))
          continue
        }
        mainCount('project.save.renameFailed')
        mainError(CAT, '替换工程失败，保留原文件', error, { path, tmp })
        throw error
      }
    }
  } finally {
    await rm(tmp, { force: true }).catch((error: unknown) => mainError(CAT, '临时文件未清理', error, { tmp }))
  }
}

/** 保存结果里「收进工程文件夹的素材」那部分（渲染进程按 mediaPaths 同步改内存里的路径） */
export type SavedMediaReport = {
  /** 旧路径 → 新路径 */
  mediaPaths?: Record<string, string>
  /** 这次新复制进工程的文件数 / 字节数 */
  mediaCopied?: number
  mediaBytes?: number
  /** 复制失败的（保持原路径） */
  mediaFailed?: number
  /** 未能随工程保存的可编辑源文件，原渲染仍保留。 */
  sourceWarnings?: string[]
}

/** 保存到指定路径（无对话框）。返回实际写入的字节数与元数据。 */
export function saveProjectToPath(project: Project, requestedPath: string) {
  const target = resolve(resolveProjectSaveTarget(requestedPath, () => false).path)
  const key = process.platform === 'win32' ? target.toLowerCase() : target
  return orderedWrite(key, () => saveProjectSnapshot(project, requestedPath))
}

async function saveProjectSnapshot(
  project: Project,
  requestedPath: string
): Promise<{ path: string; bytes: number; meta: ProjectFileMeta; coverPaths?: Record<string, string> } & SavedMediaReport> {
  // Ctrl+S、MCP 和直接调用都走这里。旧文件保留原样，首存新后缀时保护可能存在的同名工程。
  const { path, needsConfirm } = resolveProjectSaveTarget(requestedPath, existsSync)
  if (needsConfirm) throw new ProjectNameConflict(path)
  const createOnly = path.toLowerCase() !== requestedPath.toLowerCase()
  await mkdir(dirname(path), { recursive: true })
  // 封面图带进这个工程的缓存（首次保存 / 另存为），存档里写新路径；渲染进程按 coverPaths 同步改内存里的封面
  const carried = await carryProjectCover(project, path)
  /**
   * 软件生成 / 下载的素材（配音、AI 音乐图片、MG 渲染、联网素材…）收进工程文件夹，存档里写新路径。
   * 见 projectMedia.ts：以前它们留在 userData，工程文件夹里只有一个工程文件，清缓存 / 拷走工程就全没了。
   * 收不成的保持原路径，不影响这次保存。
   */
  const collected = await collectProjectMedia(carried.project, projectMediaRoots(path)).catch((error: unknown) => {
    mainError(CAT, '把素材收进工程文件夹失败（照常保存，素材仍引用原位置）', error, { path })
    return null
  })
  const saving = collected?.project ?? carried.project
  if (collected && Object.keys(collected.moved).length) {
    // 代理的缓存键含源路径：已有的代理跟着带到新路径名下，免得下次打开把收进来的视频整段重转
    try {
      carryProxies(collected.moved, [saving.fps])
    } catch (error) {
      mainError(CAT, '把代理带到素材的新位置失败（下次打开会重新生成）', error, { path })
    }
  }
  if (collected && (collected.copied || collected.reused || collected.failed.length)) {
    mainLog(CAT, collected.failed.length ? 'warn' : 'info', '素材已收进工程文件夹', {
      复制: collected.copied,
      已在: collected.reused,
      MB: Number((collected.bytes / 1048576).toFixed(1)),
      失败: collected.failed.length ? collected.failed.slice(0, 5) : undefined,
      文件已不在: collected.missing.length || undefined
    })
  }
  const sourceWarnings:string[]=[]
  if(saving.assets.some(a=>a.mgScene)){
    const current=projectCacheDir('mgScene')
    const target=projectCacheDir('mgScene',dirname(path))
    const failed=await carryProjectScenes(saving,[current,join(projectMediaRoots(path).unsavedCacheRoot,basename(current))],target)
    for(const issue of failed)sourceWarnings.push('MG '+issue)
    if(failed.length)mainLog(CAT,'warn','部分 MG 源码未带入工程，保留原渲染',{失败:failed.slice(0,8)})
  }
  if(saving.assets.some(a=>a.ballRig)){
    const failed=await carryBallSources(saving,path)
    for(const issue of failed)sourceWarnings.push('Blender '+String(issue))
    if(failed.length)mainLog(CAT,'warn','部分眼镜球 Blender 源文件缺失，保留缓存视频',{failed})
  }
  const { body, meta } = serializeProject(saving)
  await writeFileAtomic(path, body, createOnly)
  /**
   * 另存到新位置后，新工程目录也要能读。
   *
   * 定格画面和抠像结果都写在 `<工程目录>\缓存\...`，那是工程目录的子目录 ——
   * 不登记的话「另存为到别的盘 → 定格一张 → 画面是黑的」。
   */
  registerProjectMediaRoots(saving, path)
  // 工程体积是「保存越来越慢」的直接指标
  mainLog(CAT, 'info', '工程已保存', {
    path,
    字节: body.length,
    时间线数: meta.stats?.timelines,
    素材数: meta.stats?.assets,
    片段总数: meta.stats?.clips
  })
  await rememberRecent(path, saving, meta, body.length)
  const moved = collected?.moved ?? {}
  return {
    path,
    bytes: body.length,
    meta,
    ...(carried.moved ? { coverPaths: carried.moved } : {}),
    ...(Object.keys(moved).length ? { mediaPaths: moved } : {}),
    ...(collected?.copied ? { mediaCopied: collected.copied, mediaBytes: collected.bytes } : {}),
    ...(sourceWarnings.length ? {sourceWarnings} : {}),
    ...(collected?.failed.length ? { mediaFailed: collected.failed.length } : {})
  }
}

/**
 * 动效 / 贴纸自带的声音（clip.sound）是缓存里合成的 wav：缓存被清、工程拷到别的机器上，文件就不在了。
 * 打开时把指向不存在文件的那几条摘掉，渲染进程（lib/motionSound.ts）看到没挂声音会按声明重新合成一份；
 * 用户关掉声音的标记（path 为空）原样保留。
 */
function dropMissingClipSounds(project: Project): Project {
  let dropped = 0
  const timelines = project.timelines.map((timeline) => {
    let touched = false
    const clips = timeline.clips.map((clip) => {
      if (!clip.sound?.path || existsSync(clip.sound.path)) return clip
      touched = true
      dropped += 1
      return { ...clip, sound: undefined }
    })
    return touched ? { ...timeline, clips } : timeline
  })
  if (!dropped) return project
  mainLog(CAT, 'info', '动效自带声音的缓存文件不在了，打开后重新合成', { 条数: dropped })
  return { ...project, timelines }
}

/** 按路径读工程。文件损坏/schema 不符时抛出**人能看懂**的错误。 */
export async function readProjectFile(path: string): Promise<OpenProjectResult> {
  if (!existsSync(path)) {
    mainCount('project.open.missing')
    throw new Error(`工程文件不在了：${basename(path)}`)
  }
  const raw = await readFile(path, 'utf8')
  mainLog(CAT, 'debug', '工程文件已读入', { path, 字节: raw.length })
  let parsedJson: unknown
  try {
    parsedJson = JSON.parse(raw)
  } catch (error) {
    // 文件被截断 / 编码不对时，原来抛的是裸 SyntaxError，界面只显示一句乱码般的提示
    mainCount('project.open.badJson')
    mainError(CAT, '工程文件不是合法 JSON', error, {
      path,
      字节: raw.length,
      开头: raw.slice(0, 120)
    })
    throw new Error(`工程文件已损坏，无法解析：${basename(path)}`)
  }
  const record = (parsedJson ?? {}) as Record<string, unknown>
  const meta = record[PROJECT_META_KEY] as ProjectFileMeta | undefined
  const storedVersion = typeof record.version === 'number' ? record.version : undefined
  try {
    const report = parseProjectWithReport(parsedJson)
    let project = report.project
    if(project.assets.some(a=>a.ballRig))await registerBallSources(project,path)
    /**
     * 打开时为了能打开去掉了不合规的字段（见 project-schema 的 dropInvalidLeaves）：
     * 原文件先原样备份一份（同目录 `.修复前备份`，不带工程后缀，不会混进打开对话框），用户保存后正式存档才会变。
     * 备份失败不拦着打开 —— 原文件本身此刻还没被动过。
     */
    let backupPath: string | undefined
    if (report.repairs.length) {
      mainCount('project.open.repaired')
      const target = `${path}.修复前备份`
      try {
        if (!existsSync(target)) await copyFile(path, target)
        backupPath = target
      } catch (error) {
        mainError(CAT, '打开时修正了不合规字段，但原文件备份失败', error, { path, target })
      }
      mainLog(CAT, 'warn', `打开时去掉了 ${report.repairs.length} 个不合规的字段`, {
        path,
        备份: backupPath ?? '(失败)',
        明细: report.repairs.slice(0, 20)
      })
    }
    /**
     * 打开时先给素材做一次失链体检，能自动找回的就地修好。
     *
     * 在这之前，打开工程**完全不校验** `asset.path` 是否存在（渲染进程刻意不碰
     * 文件系统），于是素材或工程一搬家就是整条时间线黑片 + 静音，而用户看不到任何
     * 解释：唯一的线索是 `media:protocol` 的 404 日志，以及导出跑到那一段才报的
     * 「分段素材文件不存在」——前面已经白等了几分钟。
     */
    let relink: RelinkResult | undefined
    /**
     * 先把这个工程的素材目录登记成 kb-media 可读。
     *
     * 必须在返回之前做：可读范围只活在内存里，重开一个上次做的工程时那些目录
     * 对程序来说是陌生的，不登记就会被 403 挡掉 —— 表现是整条时间线黑屏，
     * 而素材其实好好地在原处。
     */
    project = restoreBundledLogos(project)
    registerProjectMediaRoots(project, path)
    const missing = findMissingAssets(project)
    if (missing.length) {
      mainCount('project.open.missingAssets')
      mainLog(CAT, 'warn', `${missing.length} 个素材的文件不在了，尝试自动重链接`, {
        明细: missing.slice(0, 10).map((item) => `${item.name} @ ${item.path}`)
      })
      relink = autoRelink(path, missing)
      if (relink.fixed.length) {
        project = applyRelink(project, new Map(relink.fixed.map((item) => [item.path, item.newPath])))
        // 接到新位置之后，新目录同样要能读
        registerProjectMediaRoots(project, path)
      }
    }
    project = dropMissingClipSounds(project)
    /**
     * 自动保存草稿旁边的 `.origin` 记着「这份草稿本来该存到哪」。
     *
     * 一定要在这里读出来带回去：恢复草稿之后 `projectFilePath` 必须指回正式存档，
     * 不然用户按 Ctrl+S 会把内容写回 autosave 目录里的临时文件，正式存档永远不更新。
     * 渲染进程那边也能从草稿列表反查，但那依赖列表是热的 —— 真实来源在这里。
     */
    let originPath: string | undefined
    try {
      const raw = await readFile(`${path}.origin`, 'utf8')
      originPath = raw.trim() || undefined
    } catch {
      originPath = undefined
    }
    mainLog(CAT, 'info', '工程已打开', {
      path,
      name: project.name,
      时间线数: project.timelines.length,
      素材数: project.assets.length,
      片段总数: project.timelines.reduce((sum, tl) => sum + tl.clips.length, 0),
      fps: project.fps,
      尺寸: `${project.width}x${project.height}`,
      存档保存于: meta?.savedAt ?? '(老存档，无元数据)',
      写入程序版本: meta?.appVersion ?? '(未知)',
      自动重链接: relink ? `修好 ${relink.fixed.length} / 仍缺 ${relink.stillMissing.length}` : '（没有失链素材）'
    })
    await rememberRecent(path, project, meta, raw.length)
    // 封面配方挂在根上（parseProject 会把它当未知键剥掉，所以从原始 JSON 里取）
    const cover = record[PROJECT_COVER_KEY]
    const session = record[PROJECT_SESSION_KEY]
    /**
     * 封面里的图（取的帧、导入的图片）是绝对路径，kb-media 的放行名单只活在内存里。
     * 在这里（返回之前）放行，渲染进程拿到结果就能同步还原封面 —— 以前是渲染进程先异步放行再还原，
     * 还原晚于「恢复草稿后标脏」，会把脏标记冲掉。
     */
    const coverFiles = coverImageSources(cover)
    if (coverFiles.length) registerMediaFiles(coverFiles)
    return {
      project,
      path,
      meta,
      originPath,
      migrated: storedVersion !== undefined && storedVersion !== PROJECT_VERSION,
      relink,
      ...(report.repairs.length ? { repairs: report.repairs.slice(0, 50), ...(backupPath ? { backupPath } : {}) } : {}),
      ...(cover && typeof cover === 'object' ? { cover } : {}),
      // 工作区状态（对话、计划、查过的资料…）同样挂在根上、会被 parseProject 剥掉，从原始 JSON 里取，渲染进程自己校验
      ...(session && typeof session === 'object' ? { session } : {})
    }
  } catch (error) {
    // schema 校验失败：说明是旧版本工程或被手改坏了。parseProject 已经把 zod 的
    // 精确路径写进日志，这里补一条带文件名的说明，界面上至少知道是哪份存档
    mainCount('project.open.schemaFailed')
    mainError(CAT, '工程数据不符合 schema，打开失败', error, { path, 存档版本: storedVersion })
    throw new Error(
      storedVersion !== undefined && storedVersion > PROJECT_VERSION
        ? `「${basename(path)}」来自更新版本的程序（存档版本 ${storedVersion}，本程序支持 ${PROJECT_VERSION}），请升级后再打开`
        : `「${basename(path)}」的工程数据不完整，无法打开（详情见日志）`
    )
  }
}

// ---------------------------------------------------------------------------
// 最近项目列表
// ---------------------------------------------------------------------------

/**
 * 自动保存草稿不算「最近项目」。
 *
 * 原来打开任何路径都会记进最近列表，「恢复草稿」打开的是 autosave 目录里的临时文件，于是草稿一条条混进来：
 * 名字都叫「未命名工程」、过几天被草稿清理删掉就变成「文件已丢失」，真正存过的工程反而被挤得认不出来。
 */
function isAutosaveDraft(path: string): boolean {
  return isAutosaveDraftPath(path, autosaveDir())
}

async function loadRecentRaw(): Promise<RecentProject[]> {
  const file = recentFile()
  if (!existsSync(file)) return []
  try {
    const parsed = JSON.parse(await readFile(file, 'utf8')) as unknown
    if (!Array.isArray(parsed)) return []
    return parsed.filter(
      (item): item is RecentProject =>
        Boolean(item) && typeof (item as RecentProject).path === 'string'
    )
  } catch (error) {
    // 列表坏了不该阻塞启动，清空重来即可 —— 但要留痕，否则用户会觉得「我的历史项目没了」
    mainCount('project.recent.corrupt')
    mainError(CAT, '最近项目列表损坏，已按空列表处理', error, { file })
    return []
  }
}

async function writeRecentRaw(list: RecentProject[]): Promise<void> {
  try {
    await writeFileAtomic(recentFile(), JSON.stringify(list, null, 2))
  } catch (error) {
    // 写不进去只影响「下次还能不能看到这条历史」，不能让它把保存/打开整条链路带崩
    mainCount('project.recent.writeFailed')
    mainError(CAT, '最近项目列表写入失败', error, { file: recentFile() })
  }
}

/** 保存/打开成功后把这个路径顶到最近列表最前面。 */
function rememberRecent(path: string, project: Project, meta: ProjectFileMeta | undefined, sizeBytes: number): Promise<void> {
  return orderedWrite('recent', () => updateRecent(path, project, meta, sizeBytes))
}

async function updateRecent(
  path: string,
  project: Project,
  meta: ProjectFileMeta | undefined,
  sizeBytes: number
): Promise<void> {
  if (isAutosaveDraft(path)) {
    mainLog(CAT, 'debug', '自动保存草稿不记进最近项目', { path })
    return
  }
  const list = await loadRecentRaw()
  const entry: RecentProject = {
    path,
    name: project.name,
    touchedAt: Date.now(),
    savedAt: meta?.savedAt,
    sizeBytes,
    fps: project.fps,
    width: project.width,
    height: project.height,
    stats:
      meta?.stats ?? {
        timelines: project.timelines.length,
        clips: project.timelines.reduce((sum, item) => sum + item.clips.length, 0),
        assets: project.assets.length,
        durationSec: mainTimelineSeconds(project)
      }
  }
  // 同一路径只留一条（按 Windows 习惯不区分大小写）；以前混进来的草稿顺手清掉
  const key = path.toLowerCase()
  const rest = list.filter((item) => item.path.toLowerCase() !== key && !isAutosaveDraft(item.path))
  await writeRecentRaw([entry, ...rest].slice(0, RECENT_MAX))
  // 系统层面的「最近使用」也顺手登记一下：Windows 任务栏跳转列表会用到
  try {
    if (!isolatedTest) app.addRecentDocument(path)
  } catch {
    // 某些 Linux 桌面环境没有这个能力，静默即可
  }
}

/** 读最近项目列表，并实时探测文件是否还在（被移走的条目要能看出来，而不是点了才报错）。 */
export async function listRecentProjects(): Promise<RecentProject[]> {
  const raw = await loadRecentRaw()
  // 以前混进来的自动保存草稿不列（草稿走开始页上方的「恢复」横幅），下次写列表时会从文件里清掉
  const list = raw.filter((item) => !isAutosaveDraft(item.path))
  let missing = 0
  const out = list.map((item) => {
    let exists = false
    let sizeBytes = item.sizeBytes
    let savedAt = item.savedAt
    try {
      const stat = statSync(item.path)
      exists = stat.isFile()
      sizeBytes = stat.size
      // 老存档没有 kbMeta，用文件 mtime 顶上，界面上至少有个时间可看
      if (!savedAt) savedAt = stat.mtime.toISOString()
    } catch {
      exists = false
    }
    if (!exists) missing += 1
    return { ...item, sizeBytes, savedAt, missing: !exists }
  })
  mainLog(CAT, 'debug', '读取最近项目列表', { 条数: out.length, 已丢失: missing, 略过的草稿: raw.length - list.length })
  return out
}

/** 这个路径在不在最近列表里（缩略图只给列表里的工程生成，不替任意路径读文件、跑 ffmpeg） */
export async function isRecentProjectPath(path: string): Promise<boolean> {
  const key = path.toLowerCase()
  return (await loadRecentRaw()).some((item) => item.path.toLowerCase() === key && !isAutosaveDraft(item.path))
}

/** 从最近列表里移掉一条（用户手动清理，或者点了一个已丢失的条目）。 */
export function forgetRecentProject(path: string): Promise<RecentProject[]> {
  return orderedWrite('recent', () => forgetRecent(path))
}

async function forgetRecent(path: string): Promise<RecentProject[]> {
  const key = path.toLowerCase()
  const list = await loadRecentRaw()
  const next = list.filter((item) => item.path.toLowerCase() !== key && !isAutosaveDraft(item.path))
  await writeRecentRaw(next)
  mainLog(CAT, 'info', '已从最近项目里移除', { path, 剩余: next.length })
  return listRecentProjects()
}

/** 清空最近列表。 */
export function clearRecentProjects(): Promise<void> {
  return orderedWrite('recent', clearRecent)
}

async function clearRecent(): Promise<void> {
  await writeRecentRaw([])
  try {
    if (!isolatedTest) app.clearRecentDocuments()
  } catch {
    // 同上，不是所有平台都支持
  }
  mainLog(CAT, 'info', '最近项目列表已清空')
}

// ---------------------------------------------------------------------------
// 自动保存草稿
// ---------------------------------------------------------------------------

/** 文件名里不能出现的字符换成下划线。 */
function safeStem(text: string): string {
  return (text || '未命名工程').replace(/[\\/:*?"<>|]/g, '_').slice(0, 40)
}

/**
 * 写一份自动保存草稿。
 *
 * 草稿**不动**用户的正式存档：自动保存最怕的就是「我只是开着没动，它把我上次保存的
 * 好版本覆盖成了误操作后的样子」。所以草稿全部落在 userData/autosave 下，
 * 由用户在启动弹窗里显式选择恢复。
 */
let lastDraftMs = 0
export function writeAutosave(project: Project, originPath?: string): Promise<AutosaveEntry> {
  return orderedWrite('drafts', () => writeDraft(project, originPath))
}

async function writeDraft(
  project: Project,
  originPath?: string
): Promise<AutosaveEntry> {
  const dir = autosaveDir()
  await mkdir(dir, { recursive: true })
  const { body, meta } = serializeProject(project)
  // 旧文件名的重复后缀也要去掉，草稿只保留工程名、时间和当前后缀。
  const stem = safeStem(originPath ? projectFileStem(originPath) : project.name)
  let path: string
  // 多个对话可能在同一毫秒请求保存。创建时独占目标，不覆盖另一个实例的草稿。
  for (;;) {
    lastDraftMs = Math.max(Date.now(), lastDraftMs + 1)
    const stamp = new Date(lastDraftMs).toISOString().replace(/[:.]/g, '-')
    path = join(dir, `${stem}__${stamp}${PROJECT_EXT}`)
    try {
      await writeFileAtomic(path, body, true)
      break
    } catch (error) {
      if (!(error instanceof ProjectNameConflict)) throw error
    }
  }
  if (originPath) {
    try {
      await writeFile(`${path}.origin`, originPath, 'utf8')
    } catch (error) {
      // 附带信息丢了不影响恢复本身，但恢复后会问用户存到哪 —— 记下来，免得被当成「草稿把位置弄丢了」的 bug
      mainLog(CAT, 'warn', '草稿的「原工程位置」旁注写不进去，恢复后需要重新选保存位置', {
        path,
        detail: error instanceof Error ? error.message : String(error)
      })
    }
  }
  mainLog(CAT, 'info', '已写入自动保存草稿', { path, 字节: body.length, origin: originPath })
  await pruneAutosaves(stem, originPath)
  return {
    path,
    name: project.name,
    savedAt: meta.savedAt,
    sizeBytes: body.length,
    originPath,
    stats: meta.stats
  }
}

/** 清掉同一工程的老草稿，以及全局超量的部分。 */
async function pruneAutosaves(stem: string, originPath?: string): Promise<void> {
  const dir = autosaveDir()
  let names: string[]
  try {
    names = await readdir(dir)
  } catch {
    return
  }
  const drafts = names.filter(hasProjectExtension)
  const withTime = drafts.map((name) => {
    let mtime = 0
    try {
      mtime = statSync(join(dir, name)).mtimeMs
    } catch {
      mtime = 0
    }
    return { name, mtime }
  })
  withTime.sort((a, b) => b.mtime - a.mtime || b.name.localeCompare(a.name))

  const remove = new Set<string>()
  // 1) 同一工程只留最近 N 份
  const sameProject: typeof withTime = []
  const identity = (file?: string): string => file ? (process.platform === 'win32' ? resolve(file).toLowerCase() : resolve(file)) : ''
  for (const item of withTime) {
    if (!item.name.startsWith(stem + '__')) continue
    let source: string | undefined
    try { source = (await readFile(join(dir, item.name + '.origin'), 'utf8')).trim() }
    catch (err) { if ((err as NodeJS.ErrnoException).code !== 'ENOENT') continue }
    if (identity(source) === identity(originPath)) sameProject.push(item)
  }
  for (const item of sameProject.slice(AUTOSAVE_KEEP_PER_PROJECT)) remove.add(item.name)
  // 2) 总量兜底
  for (const item of withTime.slice(AUTOSAVE_KEEP_TOTAL)) remove.add(item.name)

  for (const name of remove) {
    try {
      await rm(join(dir, name), { force: true })
      await rm(join(dir, `${name}.origin`), { force: true })
    } catch (error) {
      mainError(CAT, '清理自动保存草稿失败', error, { name })
    }
  }
  if (remove.size) {
    mainLog(CAT, 'debug', '已清理旧草稿', { 数量: remove.size, 剩余: withTime.length - remove.size })
  }
}

/** 列出自动保存草稿（最新在前）。启动弹窗用它提供「上次意外退出，要不要恢复」。 */
export async function listAutosaves(): Promise<AutosaveEntry[]> {
  const dir = autosaveDir()
  let names: string[]
  try {
    names = await readdir(dir)
  } catch {
    return []
  }
  const out: AutosaveEntry[] = []
  for (const name of names) {
    if (!hasProjectExtension(name)) continue
    const path = join(dir, name)
    let sizeBytes = 0
    let savedAt = ''
    try {
      const stat = statSync(path)
      sizeBytes = stat.size
      savedAt = stat.mtime.toISOString()
    } catch {
      continue
    }
    let originPath: string | undefined
    try {
      originPath = (await readFile(`${path}.origin`, 'utf8')).trim() || undefined
    } catch {
      originPath = undefined
    }
    /**
     * 只读 JSON 的头部拿工程名：草稿可能有几十 MB，为了在列表里显示一行摘要
     * 去 parse 整个文件是不值当的。拿不到就退回文件名。
     */
    let displayName = name.split('__')[0]
    let stats: ProjectFileMeta['stats'] | undefined
    try {
      const head = await readFile(path, 'utf8')
      const parsed = JSON.parse(head) as Record<string, unknown>
      if (typeof parsed.name === 'string') displayName = parsed.name
      const meta = parsed[PROJECT_META_KEY] as ProjectFileMeta | undefined
      if (meta?.savedAt) savedAt = meta.savedAt
      stats = meta?.stats
    } catch (error) {
      // 草稿写到一半被杀掉就会解析失败，仍然列出来（用户可以尝试恢复，失败会有明确提示）
      mainLog(CAT, 'warn', '自动保存草稿的头部解析不了（可能写到一半被中断），仍列出供尝试恢复', {
        path,
        sizeBytes,
        detail: error instanceof Error ? error.message.slice(0, 160) : String(error)
      })
    }
    out.push({ path, name: displayName, savedAt, sizeBytes, originPath, stats })
  }
  out.sort((a, b) => (a.savedAt < b.savedAt ? 1 : -1))
  mainLog(CAT, 'debug', '读取自动保存草稿列表', { 条数: out.length })
  return out
}

/** 删掉一份草稿（用户明确说「不用恢复」时调）。 */
export async function dropAutosave(path: string): Promise<void> {
  await rm(path, { force: true })
  await rm(`${path}.origin`, { force: true })
  mainLog(CAT, 'info', '已删除自动保存草稿', { path })
}
