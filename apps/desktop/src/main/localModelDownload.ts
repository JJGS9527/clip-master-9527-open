import { createWriteStream, readdirSync, existsSync, linkSync, mkdirSync, renameSync, statSync, unlinkSync } from 'node:fs'
import { request as httpRequest } from 'node:http'
import { request as httpsRequest } from 'node:https'
import { basename, dirname, join } from 'node:path'
import type { IncomingMessage } from 'node:http'
import {
  LOCAL_MODEL_PACKS,
  getLocalModelPack,
  type LocalModelDownloadProgress,
  type LocalModelDownloadResult,
  type LocalModelProviderId
} from '../shared/localModelPacks'
import { listLocalModels, resolveLibRoot } from './localRuntime'
import { mainCount, mainError, mainLog, mainSpan } from './fileLog'
import { redactUrl, runLogged } from './runLog'

type ProgressFn = (progress: LocalModelDownloadProgress) => void

function emit(
  onProgress: ProgressFn | undefined,
  providerId: LocalModelProviderId,
  modelId: string,
  patch: Partial<LocalModelDownloadProgress>
): void {
  const received = patch.received ?? 0
  const total = patch.total ?? 0
  try {
    onProgress?.({
      providerId,
      modelId,
      received,
      total,
      percent: total > 0 ? Math.min(100, Math.round((received / total) * 100)) : 0,
      phase: patch.phase ?? 'download',
      message: patch.message ?? ''
    })
  } catch (error) {
    // 进度回调是往渲染进程发 IPC，窗口关了会抛；不能让它中断下载
    mainLog('modelDownload', 'debug', '进度回调失败（窗口可能已关闭）', {
      detail: error instanceof Error ? error.message : String(error)
    })
  }
}

function followRequest(
  url: string,
  headers: Record<string, string>,
  hops = 0
): Promise<IncomingMessage> {
  if (hops > 8) {
    mainError('modelDownload', '下载重定向超过 8 跳，放弃', undefined, { url: redactUrl(url) })
    return Promise.reject(new Error('下载重定向过多'))
  }
  const target = new URL(url)
  const send = target.protocol === 'http:' ? httpRequest : httpsRequest
  return new Promise((resolve, reject) => {
    const startedAt = Date.now()
    const req = send(
      {
        protocol: target.protocol,
        hostname: target.hostname,
        port: target.port,
        path: `${target.pathname}${target.search}`,
        method: 'GET',
        headers: {
          'User-Agent': 'kb-editor/local-model-downloader',
          Accept: '*/*',
          ...headers
        }
      },
      (res) => {
        const code = res.statusCode ?? 0
        const location = res.headers.location
        mainLog('modelDownload', 'debug', `HTTP ${code}`, {
          host: target.hostname,
          hops,
          ms: Date.now() - startedAt,
          contentLength: res.headers['content-length'],
          hasRange: Boolean(headers.Range)
        })
        if (code >= 300 && code < 400 && location) {
          res.resume()
          const next = new URL(location, target).toString()
          mainLog('modelDownload', 'debug', '跟随重定向', {
            from: target.hostname,
            to: new URL(next).hostname,
            hops: hops + 1
          })
          resolve(followRequest(next, headers, hops + 1))
          return
        }
        resolve(res)
      }
    )
    req.setTimeout(60000, () => {
      // 连接超时是国内拉 HuggingFace 的常态，必须能区分「超时」和「404」
      mainCount('modelDownload.connectTimeout')
      mainError('modelDownload', '连接下载地址超时（60s）', undefined, {
        host: target.hostname,
        url: redactUrl(url)
      })
      req.destroy(new Error('连接下载地址超时'))
    })
    req.on('error', (error) => {
      mainError('modelDownload', '下载请求出错', error, {
        host: target.hostname,
        url: redactUrl(url)
      })
      reject(error)
    })
    req.end()
  })
}

/**
 * 下载过程的进度回报。
 *
 * 把它从 `LocalModelDownloadProgress` 抽出来，是为了让**字体下载**复用同一条
 * 经过实战的路径（多源换源 / 断点续传 / content-length 校验 / 逐段日志），
 * 而不是照抄一份 190 行的网络代码 —— 抄出来的那份一定会和这份慢慢分叉，
 * 而分叉的表现是「模型能下、字体下一半就坏」这种极难联想的问题。
 */
export type DownloadReport = (patch: {
  phase?: LocalModelDownloadProgress['phase']
  received?: number
  total?: number
  message?: string
}) => void

/**
 * 从若干候选地址下载一个文件。
 *
 * @param label 只用于日志与进度文案（模型侧传 modelId，字体侧传字体名）
 * @param scope 只用于日志归类（模型侧传 providerId，字体侧传 'font'）
 */
export async function downloadToFile(
  urls: string[],
  dest: string,
  label: string,
  scope: string,
  report?: DownloadReport
): Promise<void> {
  const modelId = label
  const part = `${dest}.part`
  mkdirSync(dirname(dest), { recursive: true })
  let lastError: Error | undefined
  mainLog('modelDownload', 'info', '开始下载', {
    modelId,
    provider: scope,
    dest,
    候选地址数: urls.length,
    候选主机: urls.map((item) => {
      try {
        return new URL(item).hostname
      } catch {
        return '(非法URL)'
      }
    })
  })
  for (const [index, url] of urls.entries()) {
    try {
      const existing = existsSync(part) ? statSync(part).size : 0
      const headers: Record<string, string> = {}
      if (existing > 0) {
        headers.Range = `bytes=${existing}-`
        // 续传是否生效直接决定「下载进度从 0 开始还是接着走」
        mainLog('modelDownload', 'info', '发现未完成的分片，尝试断点续传', {
          part: basename(part),
          已有字节: existing
        })
      }
      report?.({
        phase: 'download',
        received: existing,
        total: existing,
        message: `正在连接 ${new URL(url).hostname}…`
      })
      const res = await followRequest(url, headers)
      const code = res.statusCode ?? 0
      if (code === 404) {
        res.resume()
        mainLog('modelDownload', 'warn', '这个地址返回 404，试下一个候选', {
          候选序号: index + 1,
          url: redactUrl(url)
        })
        lastError = new Error(`官网没有这个包：${url}`)
        continue
      }
      if (code !== 200 && code !== 206) {
        res.resume()
        mainLog('modelDownload', 'warn', `HTTP ${code}，试下一个候选`, {
          候选序号: index + 1,
          url: redactUrl(url)
        })
        lastError = new Error(`下载失败 HTTP ${code}`)
        continue
      }
      const start = code === 206 ? existing : 0
      if (code === 200 && existing > 0) {
        // 服务端不支持 Range，只能从头下 —— 用户会看到进度条「退回去了」
        mainLog('modelDownload', 'warn', '服务端不支持续传（返回 200），已有分片作废重新下载', {
          作废字节: existing
        })
        mainCount('modelDownload.resumeRejected')
        try {
          unlinkSync(part)
        } catch (error) {
          mainLog('modelDownload', 'warn', '删除旧分片失败，续写可能产生坏文件', {
            part,
            detail: error instanceof Error ? error.message : String(error)
          })
        }
      }
      const len = Number(res.headers['content-length'] || 0)
      const total = len > 0 ? start + len : 0
      if (!total) {
        // 没有 content-length，进度条会一直是 0%，需要说明这不是卡住了
        mainLog('modelDownload', 'info', '服务端没给 content-length，进度百分比不可用')
      }
      const startedAt = Date.now()
      let lastLogAt = 0
      await new Promise<void>((resolve, reject) => {
        const stream = createWriteStream(part, { flags: start > 0 ? 'a' : 'w' })
        let received = start
        res.on('data', (chunk: Buffer) => {
          received += chunk.length
          report?.({
            phase: 'download',
            received,
            total,
            message: total
              ? `正在下载 ${modelId} · ${Math.min(100, Math.round((received / total) * 100))}%`
              : `正在下载 ${modelId}…`
          })
          const now = Date.now()
          if (now - lastLogAt > 10_000) {
            lastLogAt = now
            const elapsed = (now - startedAt) / 1000
            mainLog('modelDownload', 'debug', '下载进度', {
              modelId,
              已收MB: Number((received / 1048576).toFixed(1)),
              总MB: total ? Number((total / 1048576).toFixed(1)) : undefined,
              速度MBps: elapsed > 0 ? Number(((received - start) / 1048576 / elapsed).toFixed(2)) : undefined
            })
          }
        })
        res.on('error', (error) => {
          mainError('modelDownload', '下载流中断', error, { modelId, 已收: received })
          reject(error)
        })
        stream.on('error', (error) => {
          // 写盘失败通常是磁盘满或没权限，和网络失败要分开
          mainError('modelDownload', '写入分片文件失败（磁盘满 / 无权限？）', error, { part })
          reject(error)
        })
        stream.on('finish', resolve)
        res.pipe(stream)
      })
      const finalSize = existsSync(part) ? statSync(part).size : 0
      if (!finalSize || (total > 0 && finalSize !== total)) {
        // 大小对不上说明文件是截断的，直接改名会得到一个坏模型，加载时报莫名的错
        mainCount('modelDownload.sizeMismatch')
        mainError('modelDownload', '下载完成但文件大小与 content-length 不符，判为不完整', undefined, {
          modelId,
          期望字节: total,
          实际字节: finalSize
        })
        lastError = new Error(`下载不完整（${finalSize}/${total} 字节）`)
        continue
      }
      renameSync(part, dest)
      const elapsed = (Date.now() - startedAt) / 1000
      mainLog('modelDownload', 'info', '下载完成', {
        modelId,
        dest,
        字节: finalSize,
        MB: Number((finalSize / 1048576).toFixed(1)),
        耗时秒: Number(elapsed.toFixed(1)),
        平均MBps: elapsed > 0 ? Number((finalSize / 1048576 / elapsed).toFixed(2)) : undefined
      })
      return
    } catch (error) {
      lastError = error instanceof Error ? error : new Error(String(error))
      mainLog('modelDownload', 'warn', '这个候选地址失败，试下一个', {
        候选序号: index + 1,
        剩余候选: urls.length - index - 1,
        detail: lastError.message
      })
    }
  }
  mainCount('modelDownload.allUrlsFailed')
  mainError('modelDownload', '所有候选下载地址都失败', lastError, {
    modelId,
    provider: scope,
    候选数: urls.length
  })
  throw lastError ?? new Error('下载失败')
}

async function extractArchive(archive: string, modelDir: string): Promise<void> {
  const result = await runLogged('modelDownload:tar', 'tar', ['-xf', archive, '-C', modelDir], {
    timeoutMs: 20 * 60 * 1000,
    slowMs: 60_000,
    data: { archive: basename(archive), modelDir }
  })
  if (!result.ok) {
    // 解压失败会留下一个压缩包和不完整的目录，下次进来判断「已安装」可能误判
    mainCount('modelDownload.extractFailed')
    mainError('modelDownload', '解压失败，模型目录可能不完整', undefined, {
      archive,
      code: result.code,
      spawnError: result.spawnError,
      stderr: result.stderr.slice(-500),
      提示: result.spawnError ? '系统里没有 tar 命令' : undefined
    })
    throw new Error(`解压失败：${result.spawnError || `退出码 ${result.code}`}`)
  }
  mainLog('modelDownload', 'info', '解压完成', { archive: basename(archive), modelDir })
  try {
    unlinkSync(archive)
  } catch (error) {
    // keep archive if delete fails
    mainLog('modelDownload', 'debug', '压缩包删除失败，保留在原处', {
      archive,
      detail: error instanceof Error ? error.message : String(error)
    })
  }
}

function modelFileReady(path: string, directory = false): boolean {
  try {
    const stat = statSync(path)
    return directory ? stat.isDirectory() && readdirSync(path).length > 0 : stat.isFile() && stat.size > 0
  } catch { return false }
}

/** Check files on disk, including component directories and every shard. */
export function localModelInventory(settings: import('../shared/apiSettings').ApiSettings): string[] {
  const ready: string[] = []
  for (const pack of LOCAL_MODEL_PACKS) {
    const root = settings.providers[pack.providerId]?.fields.modelDir?.trim()
    if (!root) continue
    const component = pack.providerId === 'sd' && pack.id.startsWith('comp-')
    const main = join(root, component ? 'components' : '', pack.extract ? pack.id : pack.fileName)
    if (modelFileReady(main,pack.extract) && (pack.extraFiles ?? []).every(p =>
      modelFileReady(join(root,p.root ? '' : 'components',p.fileName)))) ready.push(pack.providerId + ':' + pack.id)
  }
  return ready
}

const installing = new Map<string,ReturnType<typeof installPack>>()
export function downloadLocalModel(...args: Parameters<typeof installPack>): ReturnType<typeof installPack> {
  const [provider,id,fields] = args
  const key = JSON.stringify([provider,id,fields.modelDir])
  const existing = installing.get(key)
  if (existing) return existing
  const pending = installPack(...args).finally(()=>installing.delete(key))
  installing.set(key,pending)
  return pending
}

async function installPack(
  providerId: LocalModelProviderId,
  modelId: string,
  fields: Record<string, string>,
  onProgress?: ProgressFn
): Promise<LocalModelDownloadResult & Awaited<ReturnType<typeof listLocalModels>>> {
  const pack = getLocalModelPack(providerId, modelId)
  if (!pack) {
    mainLog('modelDownload', 'warn', '模型目录里没有这个包的下载地址', { provider: providerId, modelId })
    return {
      ok: false,
      message: `没有 ${modelId} 的官方下载地址`,
      source: 'catalog',
      fetchedAt: new Date().toISOString(),
      models: []
    }
  }
  const modelDir = fields.modelDir?.trim()
  if (!modelDir) {
    mainLog('modelDownload', 'warn', '模型目录未配置，无法下载', { provider: providerId, modelId })
    return {
      ok: false,
      message: '请先填写模型目录',
      source: 'catalog',
      fetchedAt: new Date().toISOString(),
      models: []
    }
  }
  try {
    mkdirSync(modelDir, { recursive: true })
  } catch (error) {
    mainError('modelDownload', '模型目录无法创建', error, { modelDir })
    return {
      ok: false,
      message: `模型目录无法创建：${modelDir}`,
      source: 'catalog',
      fetchedAt: new Date().toISOString(),
      models: []
    }
  }
  /**
   * sd 的「组件·」单项下载落在 components/ 里，和主模型包顺带下的配套文件放一处。
   *
   * 原来落在模型目录根 —— 可出图挑组件只搜 components / text_encoders / vae 这些子目录
   * （根目录是主模型的地盘，见 SD_COMPONENT_DIRS），于是单独补下的 VAE / 编码器 / mmproj
   * 下完了也用不上，照样报缺件。以前下到根目录的，这里顺手挪进去（同盘改名，不重下）。
   */
  const isSdComponentPack = providerId === 'sd' && pack.id.startsWith('comp-')
  const dest = isSdComponentPack ? join(modelDir, 'components', pack.fileName) : join(modelDir, pack.fileName)
  if (isSdComponentPack && !existsSync(dest) && existsSync(join(modelDir, pack.fileName))) {
    try {
      mkdirSync(dirname(dest), { recursive: true })
      renameSync(join(modelDir, pack.fileName), dest)
      mainLog('modelDownload', 'info', '组件原来下在模型目录根，挪进 components/（出图只在子目录里找组件）', {
        modelId,
        文件: pack.fileName
      })
    } catch (error) {
      mainLog('modelDownload', 'warn', '把根目录里的组件挪进 components/ 失败，按没下过处理', {
        modelId,
        detail: error instanceof Error ? error.message : String(error)
      })
    }
  }
  /**
   * llama.cpp 的对话模型和出图那边的文本编码器是同一个 GGUF（Qwen3-8B / 4B / VL-8B）：
   * sd 模型目录 components/ 里已经有的，硬链接过来（同盘瞬间完成、不占第二份空间），不重下。
   */
  if (providerId === 'llama' && !existsSync(dest)) {
    for (const name of [pack.fileName, ...(pack.extraFiles ?? []).map((x) => x.fileName)]) {
      let shared = ''
      try {
        shared = join(resolveLibRoot(), 'sd-models', 'components', name)
      } catch {
        break
      }
      const target = name === pack.fileName ? dest : join(modelDir, 'components', name)
      if (!existsSync(shared) || existsSync(target)) continue
      try {
        mkdirSync(dirname(target), { recursive: true })
        linkSync(shared, target)
        mainLog('modelDownload', 'info', '出图那边已经有同一个文件，硬链接过来（不重下）', { modelId, 文件: name, 来源: shared })
      } catch (error) {
        mainLog('modelDownload', 'warn', '硬链接失败，照常下载', { modelId, 文件: name, detail: error instanceof Error ? error.message : String(error) })
      }
    }
  }
  const installedPath = pack.extract ? join(modelDir, pack.id) : dest
  const extraDir = join(modelDir, 'components')
  const extras = pack.extraFiles ?? []
  // 分卷模型（llama.cpp 的 -00002-of-0000N.gguf）要和第一卷放在同一个目录：root 的配套落在模型目录根，其余落 components/
  const extraTarget = (item: { fileName: string; root?: boolean }): string => (item.root ? join(modelDir, item.fileName) : join(extraDir, item.fileName))
  /**
   * 主模型包的配套文件也一样：以前单独补下（落在模型目录根）的同名文件，先挪进 components/ 再算缺不缺。
   * 不挪的话下面只认 components/，根目录里那份（Qwen3-VL-8B 就有 5GB）会被当成没下过、再下一遍，
   * 而且挪之前出图也挑不到它（组件只在子目录里找）。同盘改名，不重下。
   */
  if (providerId === 'sd') {
    for (const item of extras) {
      const target = extraTarget(item)
      const atRoot = join(modelDir, item.fileName)
      if (existsSync(target) || !existsSync(atRoot)) continue
      try {
        mkdirSync(extraDir, { recursive: true })
        renameSync(atRoot, target)
        mainLog('modelDownload', 'info', '配套文件原来在模型目录根，挪进 components/（不重下）', { modelId, 文件: item.fileName })
      } catch (error) {
        mainLog('modelDownload', 'warn', '把根目录里的配套文件挪进 components/ 失败，按没下过处理', {
          modelId,
          文件: item.fileName,
          detail: error instanceof Error ? error.message : String(error)
        })
      }
    }
  }
  const missingExtras = extras.filter((item) => !modelFileReady(extraTarget(item)))
  mainLog('modelDownload', 'info', '准备安装模型', {
    provider: providerId,
    modelId,
    modelDir,
    包文件: pack.fileName,
    需解压: Boolean(pack.extract),
    主体已存在: existsSync(installedPath),
    配套文件数: extras.length,
    缺失配套: missingExtras.map((item) => item.fileName)
  })
  if (modelFileReady(installedPath,pack.extract) && missingExtras.length === 0) {
    mainLog('modelDownload', 'info', '模型已完整安装，跳过下载', { modelId, installedPath })
    const listed = await listLocalModels(providerId, fields)
    return { ...listed, ok: true, message: `${modelId} 已经在模型目录里` }
  }
  try {
    return await mainSpan(
      'modelDownload:install',
      async () => {
        if (!modelFileReady(installedPath,pack.extract)) {
          emit(onProgress, providerId, modelId, { phase: 'download', message: `开始下载 ${modelId}` })
          await downloadToFile(pack.urls, dest, modelId, providerId, (patch) =>
            emit(onProgress, providerId, modelId, patch)
          )
          if (pack.extract) {
            emit(onProgress, providerId, modelId, {
              phase: 'extract',
              received: 1,
              total: 1,
              message: `正在解压 ${pack.fileName}…`
            })
            await extractArchive(dest, modelDir)
          }
        }
        for (const item of extras) {
          const target = extraTarget(item)
          if (modelFileReady(target)) continue
          mkdirSync(extraDir, { recursive: true })
          mainLog('modelDownload', 'info', '下载配套文件', { modelId, 配套: item.fileName })
          emit(onProgress, providerId, modelId, {
            phase: 'download',
            message: `正在下载组件 ${item.fileName}…`
          })
          await downloadToFile(item.urls, target, `${modelId} · ${item.fileName}`, providerId, (patch) =>
            emit(onProgress, providerId, modelId, patch)
          )
        }
        if (!modelFileReady(installedPath,pack.extract) || extras.some(e=>!modelFileReady(extraTarget(e)))) throw Error('下载后模型或配套文件不完整，请重新检查。')
        const listed = await listLocalModels(providerId, fields)
        emit(onProgress, providerId, modelId, {
          phase: 'done',
          received: 1,
          total: 1,
          percent: 100,
          message: `${modelId} 已下载到 ${modelDir}`
        })
        mainLog('modelDownload', 'info', '模型安装完成', { modelId, modelDir })
        return { ...listed, ok: true, message: `${modelId} 已下载到 ${modelDir}` }
      },
      { slowMs: 600_000, data: { provider: providerId, modelId } }
    )
  } catch (error) {
    const message = error instanceof Error ? error.message : '下载失败'
    mainCount(`modelDownload.${providerId}.failed`)
    mainError('modelDownload', '模型安装失败', error, { provider: providerId, modelId, modelDir })
    emit(onProgress, providerId, modelId, { phase: 'error', message })
    const listed = await listLocalModels(providerId, fields)
    return { ...listed, ok: false, message }
  }
}
