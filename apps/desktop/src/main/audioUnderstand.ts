/**
 * 听音模型（本地提供方 `audiounderstand`）在主进程这一侧：模型状态和下载、CLAP 推理进程、声音向量索引、IPC。
 *
 * - CLAP 用 onnxruntime-node 在 CPU 上跑（理由见 shared/audioUnderstand.ts）：推理在 clap/clapWorker.ts（独立进程），
 *   懒启动、闲置 2 分钟退出释放内存；特征提取（clap/clapDsp.ts）在主线程算，一条 10 秒的音频几十毫秒。
 * - 索引：<缓存根>\clap-index\index-v1.json，按「小写路径 + 大小 + 修改时间」缓存，文件变了才重算。
 * - 只读 kb-media 白名单里的文件（isMediaReadable），渲染进程不能借这里读任意文件。
 * - 模型不打进安装包：设置 → API 配置 → 听音模型 里下载到模型目录（默认 {LIB}\audio-understand-models）。
 */
import { existsSync, mkdirSync, readFileSync, renameSync, statSync, writeFileSync } from 'node:fs'
import { readFile, rm } from 'node:fs/promises'
import { cpus, totalmem } from 'node:os'
import { join, resolve } from 'node:path'
import type { ChildProcess } from 'node:child_process'
import { utilityProcess, type UtilityProcess } from 'electron'
import {
  CAPTION_FILES,
  CAPTION_REPO,
  CLAP_FILES,
  CLAP_MODEL_ID,
  CLAP_NOT_INSTALLED,
  CLAP_REPO,
  AUDIO_UNDERSTAND_DIR_NAME,
  SFX_ROLE_CLAP_PROMPTS,
  type AudioModelDownloadProgress,
  type AudioModelDownloadResult,
  type AudioModelFile,
  type AudioModelsStatus,
  type AudioModelWhich,
  type ClapClassifyResult,
  type ClapIndexProgress,
  type ClapIndexResult,
  type ClapSearchRequest,
  type ClapSearchResult
} from '../shared/audioUnderstand'
import { SFX_ROLES, type SfxRole } from '../shared/sfxChannel'
import { loadApiSettings } from './apiSettingsStore'
import { CLAP_SAMPLE_RATE, clapFeatures } from './clap/clapDsp'
import type { ClapWorkerData, ClapWorkerIn, ClapWorkerOut } from './clap/clapProtocol'
import clapEntry from './clap/clapWorker?modulePath'
import { runFfmpeg } from './ffmpeg'
import { mainCount, mainError, mainLog, registerDiagnosticsSection } from './fileLog'
import { handleLogged } from './ipcLog'
import { findLlamaEngine } from './llamaServer'
import { downloadToFile } from './localModelDownload'
import { resolveLibRoot } from './localRuntime'
import { cacheRoot, isMediaReadable, tempWorkDir } from './paths'

/** 特征算法 / 截取方式改了就加一：旧索引作废 */
const INDEX_ALGO = 1
const IDLE_MS = 2 * 60 * 1000
/** 解码时多取一点，保证截够 10 秒（480000 个采样） */
const DECODE_SECONDS = 10.1

// ── 模型目录和状态 ───────────────────────────────────────────────────

export async function audioModelDir(): Promise<string> {
  try {
    const settings = await loadApiSettings()
    const dir = settings.providers.audiounderstand?.fields.modelDir?.trim()
    if (dir) return dir
  } catch (error) {
    mainError('audioModels', '读听音模型目录失败，用默认目录', error)
  }
  return join(resolveLibRoot(), AUDIO_UNDERSTAND_DIR_NAME)
}

function fileOk(dir: string, file: AudioModelFile): boolean {
  const path = join(dir, ...file.rel.split('/'))
  try {
    return existsSync(path) && statSync(path).size === file.bytes
  } catch {
    return false
  }
}

const missingOf = (dir: string, files: readonly AudioModelFile[]): string[] => files.filter((f) => !fileOk(dir, f)).map((f) => f.rel)
const sumBytes = (files: readonly AudioModelFile[]): number => files.reduce((s, f) => s + f.bytes, 0)

const downloading: Partial<Record<AudioModelWhich, Promise<AudioModelDownloadResult>>> = {}

export async function audioModelsStatus(): Promise<AudioModelsStatus> {
  const modelDir = await audioModelDir()
  let engineDir = ''
  try {
    const settings = await loadApiSettings()
    engineDir = findLlamaEngine(settings.providers.llama?.fields ?? {})
  } catch (error) {
    mainError('audioModels', '找 llama.cpp 引擎失败', error)
  }
  const ramGb = Math.round((totalmem() / 2 ** 30) * 10) / 10
  const clapMissing = missingOf(modelDir, CLAP_FILES)
  const captionMissing = missingOf(modelDir, CAPTION_FILES)
  const notes: string[] = []
  if (!engineDir) notes.push('没找到软件带的 llama.cpp（llama-server.exe），写描述用不了')
  if (ramGb < 24) notes.push(`这台电脑内存 ${ramGb} GB：描述模型要约 12 GB 内存 + 8–9 GB 显存，可能跑不动`)
  return {
    modelDir,
    clap: { installed: clapMissing.length === 0, missing: clapMissing, bytes: sumBytes(CLAP_FILES), indexed: Object.keys(loadIndex().entries).length, downloading: Boolean(downloading.clap) },
    caption: {
      installed: captionMissing.length === 0,
      missing: captionMissing,
      bytes: sumBytes(CAPTION_FILES),
      engineDir,
      engineOk: Boolean(engineDir),
      ramGb,
      message: notes.join('；'),
      downloading: Boolean(downloading.caption)
    }
  }
}

export function downloadAudioModel(which: AudioModelWhich, onProgress?: (p: AudioModelDownloadProgress) => void): Promise<AudioModelDownloadResult> {
  const running = downloading[which]
  if (running) return running
  const emit = (patch: Omit<AudioModelDownloadProgress, 'which' | 'percent'>): void => {
    try {
      onProgress?.({ which, ...patch, percent: patch.total > 0 ? Math.min(100, Math.round((patch.received / patch.total) * 100)) : 0 })
    } catch {
      // 窗口关了发不出去，不影响下载
    }
  }
  const job = (async (): Promise<AudioModelDownloadResult> => {
    const files = which === 'clap' ? CLAP_FILES : CAPTION_FILES
    const repo = which === 'clap' ? CLAP_REPO : CAPTION_REPO
    const name = which === 'clap' ? 'CLAP' : '描述模型'
    const dir = await audioModelDir()
    try {
      mkdirSync(dir, { recursive: true })
      const total = sumBytes(files)
      let doneBytes = 0
      for (const file of files) {
        const dest = join(dir, ...file.rel.split('/'))
        if (fileOk(dir, file)) {
          doneBytes += file.bytes
          continue
        }
        const urls = ['https://hf-mirror.com', 'https://huggingface.co'].map((host) => `${host}/${repo}/resolve/main/${file.repoFile}`)
        const base = doneBytes
        await downloadToFile(urls, dest, `${name} · ${file.repoFile}`, 'audiounderstand', (patch) =>
          emit({ file: file.rel, received: base + (patch.received ?? 0), total, phase: 'download', message: patch.message ?? `正在下载 ${file.repoFile}` })
        )
        if (!fileOk(dir, file)) throw new Error(`${file.repoFile} 下完了但大小不对（要 ${file.bytes} 字节）`)
        doneBytes += file.bytes
      }
      mainCount(`audioModels.download.${which}.ok`)
      const message = `${name}已下载到 ${dir}`
      emit({ file: '', received: total, total, phase: 'done', message })
      delete downloading[which]
      return { ok: true, message, status: await audioModelsStatus() }
    } catch (error) {
      mainCount(`audioModels.download.${which}.failed`)
      mainError('audioModels', `下载${name}失败`, error, { dir })
      const message = `下载${name}失败：${error instanceof Error ? error.message : String(error)}（再点一次会接着下）`
      emit({ file: '', received: 0, total: 0, phase: 'error', message })
      delete downloading[which]
      return { ok: false, message, status: await audioModelsStatus() }
    } finally {
      delete downloading[which]
    }
  })()
  downloading[which] = job
  return job
}

// ── CLAP 推理进程 ────────────────────────────────────────────────────

type ClapPaths = ClapWorkerData & { key: string }

async function clapPaths(): Promise<ClapPaths | null> {
  const dir = await audioModelDir()
  if (missingOf(dir, CLAP_FILES).length) return null
  const [audioModel, textModel, vocab, merges] = CLAP_FILES.map((f) => join(dir, ...f.rel.split('/')))
  return { audioModel, textModel, vocab, merges, threads: Math.max(1, Math.min(4, cpus().length - 2)), key: dir.toLowerCase() }
}

// Windows 下 worker_threads 销毁时，仍在运行的 onnxruntime_binding 可能使整个编辑器异常退出。
let worker: UtilityProcess | null = null
let stopping = false
const retiring = new Set<Promise<void>>()
const decoders = new Set<ChildProcess>()
const decodes = new Set<Promise<Float32Array>>()
const STOPPED = '编辑器正在退出，已停止听音任务'
let workerKey = ''
let nextId = 1
const pending = new Map<number, (msg: ClapWorkerOut) => void>()
let idleTimer: ReturnType<typeof setTimeout> | null = null

function failAll(message: string): void {
  for (const [id, done] of pending) done({ t: 'error', id, message })
  pending.clear()
}

function stopWorker(reason: string): void {
  const old = worker
  worker = null
  workerKey = ''
  if (idleTimer) clearTimeout(idleTimer)
  idleTimer = null
  failAll(reason)
  if (!old) return
  const stopped = new Promise<void>(resolveExit => {
    const timeout = setTimeout(() => {
      mainLog('clap', 'warn', '等待 CLAP 进程释放超时，收回独立进程')
      old.kill()
      resolveExit()
    }, 12000)
    old.once('exit', () => {
      clearTimeout(timeout)
      resolveExit()
    })
    try {
      old.postMessage({ t: 'dispose' } satisfies ClapWorkerIn)
    } catch {
      old.kill()
    }
  })
  retiring.add(stopped)
  void stopped.then(() => retiring.delete(stopped))
}

function scheduleIdle(): void {
  if (pending.size || !worker) return
  if (idleTimer) clearTimeout(idleTimer)
  idleTimer = setTimeout(() => {
    idleTimer = null
    if (pending.size || !worker) return
    mainLog('clap', 'info', 'CLAP 推理进程闲置，退出')
    stopWorker('听音模型闲置')
  }, IDLE_MS)
}

function ensureWorker(paths: ClapPaths): UtilityProcess {
  if (stopping) throw Error(STOPPED)
  if (idleTimer) {
    clearTimeout(idleTimer)
    idleTimer = null
  }
  if (worker && workerKey === paths.key) return worker
  if (worker) stopWorker('听音模型目录已更改，请重试')
  const data: ClapWorkerData = { audioModel: paths.audioModel, textModel: paths.textModel, vocab: paths.vocab, merges: paths.merges, threads: paths.threads }
  const made = utilityProcess.fork(clapEntry, [], { serviceName: 'CLAP' })
  made.on('message', (msg: ClapWorkerOut) => {
    if (msg.t === 'log') {
      mainLog('clap', msg.level, msg.message, msg.data)
      return
    }
    if (worker !== made) return
    if (msg.t === 'ready') {
      mainLog('clap', 'info', `CLAP ${msg.which === 'audio' ? '音频' : '文字'}模型就绪`, { 加载毫秒: msg.ms, 输入: msg.input, 输出: msg.output })
      return
    }
    const done = pending.get(msg.id)
    if (!done) return
    pending.delete(msg.id)
    done(msg)
    scheduleIdle()
  })
  made.on('error', type => {
    if (worker !== made) return
    mainCount('clap.workerError')
    mainError('clap', 'CLAP 推理进程出错', new Error(String(type)))
    stopWorker('CLAP 推理进程出错：' + String(type))
  })
  made.on('exit', code => {
    mainLog('clap', code === 0 ? 'info' : 'warn', 'CLAP 推理进程退出', { code })
    // 旧模型慢于新模型退出时，不能拒绝新模型手上的任务。
    if (worker !== made) return
    worker = null
    workerKey = ''
    if (pending.size) {
      mainError('clap', 'CLAP 推理进程意外退出', undefined, { code, 未完成: pending.size })
      failAll(`CLAP 推理进程意外退出（${code}）`)
    }
  })
  worker = made
  workerKey = paths.key
  try {
    made.postMessage({ t: 'init', config: data } satisfies ClapWorkerIn)
  } catch (error) {
    stopWorker('无法初始化听音进程')
    throw error
  }
  return made
}

function runJob(paths: ClapPaths, job: { t: 'audio'; features: Float32Array } | { t: 'text'; texts: string[] }): Promise<Float32Array> {
  const w = ensureWorker(paths)
  const id = nextId++
  return new Promise((resolveJob, reject) => {
    pending.set(id, (msg) => {
      if (msg.t === 'done') resolveJob(msg.embeds)
      else reject(new Error(msg.t === 'error' ? msg.message : 'CLAP 推理进程没有回结果'))
    })
    try {
      w.postMessage({ ...job, id } satisfies ClapWorkerIn)
    } catch (error) {
      pending.delete(id)
      reject(error)
      scheduleIdle()
    }
  })
}

/**
 * ffmpeg 解成 48 kHz float32 WAV（保留原声道），这里把各声道取平均变单声道，最多 10 秒多一点。
 * 不用 ffmpeg 的 -ac 1：它的立体声 → 单声道是 (L+R)·0.707，比评测用的 librosa（L/R 平均）响 3 dB，单声道 → 立体声也会改音量。
 */
function decodePcm(path: string): Promise<Float32Array> {
  if (stopping) return Promise.reject(Error(STOPPED))
  const decode = decodeFile(path)
  decodes.add(decode)
  return decode.finally(() => decodes.delete(decode))
}

async function decodeFile(path: string): Promise<Float32Array> {
  let child: ChildProcess | undefined
  const work = tempWorkDir('kb-sfx-ai')
  const out = join(work, `clap-${process.pid}-${nextId++}.wav`)
  try {
    await runFfmpeg(['-y', '-v', 'error', '-i', path, '-vn', '-t', String(DECODE_SECONDS), '-ar', String(CLAP_SAMPLE_RATE), '-c:a', 'pcm_f32le', '-f', 'wav', out], undefined, {
      阶段: 'CLAP 解码',
      源: path
    }, {
      cancelled: () => stopping,
      onChild: proc => {
        child = proc
        decoders.add(proc)
        if (stopping) proc.kill()
      }
    })
    if (stopping) throw Error(STOPPED)
    return wavToMono(await readFile(out))
  } finally {
    if (child) decoders.delete(child)
    await rm(out, { force: true }).catch(() => undefined)
  }
}

/** pcm_f32le 的 WAV → 各声道平均的单声道 */
function wavToMono(buf: Buffer): Float32Array {
  let channels = 1
  for (let p = 12; p + 8 <= buf.length;) {
    const id = buf.toString('latin1', p, p + 4)
    const size = buf.readUInt32LE(p + 4)
    if (id === 'fmt ') channels = Math.max(1, buf.readUInt16LE(p + 10))
    if (id === 'data') {
      // ffmpeg 写到管道外的文件时 size 是真值；保险起见按文件剩余长度截
      const end = Math.min(buf.length, p + 8 + (size || buf.length))
      const frames = Math.floor((end - p - 8) / 4 / channels)
      const mono = new Float32Array(frames)
      for (let i = 0, o = p + 8; i < frames; i += 1) {
        let s = 0
        for (let c = 0; c < channels; c += 1, o += 4) s += buf.readFloatLE(o)
        mono[i] = s / channels
      }
      return mono
    }
    p += 8 + size + (size & 1)
  }
  throw new Error('解码出来的 WAV 里没有数据块')
}

const textCache = new Map<string, Float32Array>()

/** 文字向量（512 维、已归一），带内存缓存 */
async function embedTexts(paths: ClapPaths, texts: string[]): Promise<Float32Array[]> {
  const want = [...new Set(texts.filter((t) => !textCache.has(t)))]
  for (let i = 0; i < want.length; i += 16) {
    const batch = want.slice(i, i + 16)
    const flat = await runJob(paths, { t: 'text', texts: batch })
    const dim = flat.length / batch.length
    batch.forEach((t, k) => textCache.set(t, flat.slice(k * dim, (k + 1) * dim)))
  }
  return texts.map((t) => textCache.get(t)!)
}

// ── 索引 ─────────────────────────────────────────────────────────────

type IndexEntry = { size: number; mtimeMs: number; emb: string }
type IndexFile = { model: string; algo: number; entries: Record<string, IndexEntry> }

let index: IndexFile | null = null
const vecCache = new Map<string, Float32Array>()

const indexPath = (): string => join(cacheRoot(), 'clap-index', 'index-v1.json')
const keyOf = (path: string): string => resolve(path).toLowerCase()

function loadIndex(): IndexFile {
  if (index) return index
  const empty: IndexFile = { model: CLAP_MODEL_ID, algo: INDEX_ALGO, entries: {} }
  try {
    const file = indexPath()
    if (existsSync(file)) {
      const raw = JSON.parse(readFileSync(file, 'utf8')) as IndexFile
      index = raw && raw.model === CLAP_MODEL_ID && raw.algo === INDEX_ALGO && raw.entries ? raw : empty
    } else index = empty
  } catch (error) {
    mainError('clap', '读声音向量索引失败，重新建', error)
    index = empty
  }
  return index
}

function saveIndex(): void {
  const data = loadIndex()
  const file = indexPath()
  try {
    mkdirSync(join(cacheRoot(), 'clap-index'), { recursive: true })
    const tmp = `${file}.tmp`
    writeFileSync(tmp, JSON.stringify(data), 'utf8')
    renameSync(tmp, file)
  } catch (error) {
    mainError('clap', '写声音向量索引失败', error, { file })
  }
}

function vectorOf(key: string): Float32Array | null {
  const entry = loadIndex().entries[key]
  if (!entry) return null
  let v = vecCache.get(key)
  if (!v) {
    const buf = Buffer.from(entry.emb, 'base64')
    v = new Float32Array(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength))
    vecCache.set(key, v)
  }
  return v
}

/** 已有向量、且大小和修改时间都没变 */
function freshVector(path: string): Float32Array | null {
  const key = keyOf(path)
  const entry = loadIndex().entries[key]
  if (!entry) return null
  try {
    const st = statSync(path)
    if (st.size !== entry.size || Math.abs(st.mtimeMs - entry.mtimeMs) > 1) return null
  } catch {
    return null
  }
  return vectorOf(key)
}

let indexChain: Promise<unknown> = Promise.resolve()
let batches = 0

/** 窗口确认退出后先停源头，再等 FFmpeg 清理、索引落盘和原生模型释放。 */
export function disposeAudioUnderstand(): Promise<void> | undefined {
  stopping = true
  stopWorker(STOPPED)
  for (const child of decoders) child.kill()
  if (!batches && !decodes.size && !retiring.size) return
  return Promise.allSettled([indexChain, ...decodes, ...retiring]).then(() => undefined)
}

const cancelledIndex = (added = 0): ClapIndexResult => ({ ok: false, message: STOPPED, indexed: added, added, failed: [] })

async function indexBatch(paths: string[], onProgress?: (p: ClapIndexProgress) => void): Promise<ClapIndexResult> {
  if (stopping) return cancelledIndex()
  const model = await clapPaths()
  if (stopping) return cancelledIndex()
  if (!model) return { ok: false, message: CLAP_NOT_INSTALLED, indexed: 0, added: 0, failed: [] }
  const unique = [...new Map(paths.filter((p) => typeof p === 'string' && p).map((p) => [keyOf(p), p])).values()]
  const failed: ClapIndexResult['failed'] = []
  const todo: string[] = []
  for (const path of unique) {
    if (!isMediaReadable(path)) failed.push({ path, message: '不在可读的素材目录里' })
    else if (!existsSync(path)) failed.push({ path, message: '文件不存在' })
    else if (!freshVector(path)) todo.push(path)
  }
  const data = loadIndex()
  let added = 0
  const started = Date.now()
  for (const [i, path] of todo.entries()) {
    if (stopping) break
    try {
      const st = statSync(path)
      const pcm = await decodePcm(path)
      if (stopping) break
      if (!pcm.length) throw new Error('解出来是空的')
      const emb = await runJob(model, { t: 'audio', features: clapFeatures(pcm) })
      const key = keyOf(path)
      data.entries[key] = { size: st.size, mtimeMs: st.mtimeMs, emb: Buffer.from(emb.buffer, emb.byteOffset, emb.byteLength).toString('base64') }
      vecCache.set(key, emb)
      added += 1
    } catch (error) {
      if (stopping) break
      failed.push({ path, message: error instanceof Error ? error.message : String(error) })
    }
    if ((i + 1) % 20 === 0) saveIndex()
    try {
      onProgress?.({ done: i + 1, total: todo.length })
    } catch {
      // 窗口关了
    }
  }
  if (added) saveIndex()
  if (stopping) {
    mainLog('clap', 'info', '退出时停止声音索引', { 已完成: added, 待处理: todo.length - added - failed.length })
    return cancelledIndex(added)
  }
  const indexed = unique.filter((p) => vectorOf(keyOf(p))).length
  if (todo.length) mainLog('clap', 'info', '声音向量索引更新', { 请求: unique.length, 新算: added, 失败: failed.length, ms: Date.now() - started })
  mainCount('clap.indexAdded', added)
  return { ok: true, indexed, added, failed }
}

/** 给这些文件补声音向量（串行：同一时间只跑一批，后来的排在后面，已经算过的直接命中缓存） */
export function clapIndex(paths: string[], onProgress?: (p: ClapIndexProgress) => void): Promise<ClapIndexResult> {
  if (stopping) return Promise.resolve(cancelledIndex())
  batches += 1
  const job = indexChain.then(() => indexBatch(Array.isArray(paths) ? paths : [], onProgress))
  indexChain = job.catch(() => undefined).finally(() => { batches -= 1 })
  return job
}

const dot = (a: Float32Array, b: Float32Array): number => {
  let s = 0
  for (let i = 0; i < a.length; i += 1) s += a[i] * b[i]
  return s
}

export async function clapSearch(request: ClapSearchRequest): Promise<ClapSearchResult> {
  const query = typeof request?.query === 'string' ? request.query.trim() : ''
  const paths = Array.isArray(request?.paths) ? request.paths.filter((p) => typeof p === 'string') : []
  const model = await clapPaths()
  if (!model) return { ok: false, message: CLAP_NOT_INSTALLED, hits: [], notIndexed: paths.length }
  if (!query) return { ok: false, message: '没给查询文字', hits: [], notIndexed: 0 }
  try {
    const [q] = await embedTexts(model, [query])
    const hits: ClapSearchResult['hits'] = []
    let notIndexed = 0
    for (const path of paths) {
      const v = freshVector(path)
      if (!v) notIndexed += 1
      else hits.push({ path, score: dot(q, v) })
    }
    hits.sort((a, b) => b.score - a.score)
    return { ok: true, hits: hits.slice(0, Math.max(1, Math.min(5000, request.topK ?? 30))), notIndexed }
  } catch (error) {
    mainError('clap', 'CLAP 搜索失败', error, { query })
    return { ok: false, message: `按声音搜索失败：${error instanceof Error ? error.message : String(error)}`, hits: [], notIndexed: 0 }
  }
}

let roleVectors: Array<{ role: SfxRole; v: Float32Array }> | null = null

async function roleVecs(model: ClapPaths): Promise<Array<{ role: SfxRole; v: Float32Array }>> {
  if (roleVectors) return roleVectors
  const out: Array<{ role: SfxRole; v: Float32Array }> = []
  for (const { id } of SFX_ROLES) {
    const vs = await embedTexts(model, [...SFX_ROLE_CLAP_PROMPTS[id]])
    const mean = new Float32Array(vs[0].length)
    for (const v of vs) for (let i = 0; i < v.length; i += 1) mean[i] += v[i]
    const n = Math.sqrt(dot(mean, mean)) || 1
    for (let i = 0; i < mean.length; i += 1) mean[i] /= n
    out.push({ role: id, v: mean })
  }
  roleVectors = out
  return out
}

/** 按声音给已建索引的文件排 SFX_ROLES 的各类（没建索引的不出现在结果里） */
export async function clapClassify(paths: string[]): Promise<ClapClassifyResult> {
  const list = Array.isArray(paths) ? paths.filter((p) => typeof p === 'string') : []
  const model = await clapPaths()
  if (!model) return { ok: false, message: CLAP_NOT_INSTALLED, results: [] }
  try {
    const roles = await roleVecs(model)
    const results: ClapClassifyResult['results'] = []
    for (const path of list) {
      const v = freshVector(path)
      if (!v) continue
      results.push({ path, ranked: roles.map((r) => ({ role: r.role, score: dot(v, r.v) })).sort((a, b) => b.score - a.score) })
    }
    return { ok: true, results }
  } catch (error) {
    mainError('clap', 'CLAP 归类失败', error)
    return { ok: false, message: `按声音归类失败：${error instanceof Error ? error.message : String(error)}`, results: [] }
  }
}

/**
 * 硬件自检的深度检测：一段音频和几句文字各过一遍 CLAP（和建索引、搜索同一个推理进程），返回每句的相似度。
 * 不写进声音向量索引：测试音频是临时文件，跑完就删。
 */
export async function clapSelfTest(path: string, texts: string[]): Promise<{ ok: true; scores: number[] } | { ok: false; message: string }> {
  const model = await clapPaths()
  if (!model) return { ok: false, message: CLAP_NOT_INSTALLED }
  try {
    const pcm = await decodePcm(path)
    if (!pcm.length) return { ok: false, message: '测试音频解出来是空的' }
    const audio = await runJob(model, { t: 'audio', features: clapFeatures(pcm) })
    const vectors = await embedTexts(model, texts)
    return { ok: true, scores: vectors.map((v) => dot(audio, v)) }
  } catch (error) {
    mainError('clap', '深度检测：CLAP 推理失败', error)
    return { ok: false, message: error instanceof Error ? error.message : String(error) }
  }
}

// ── IPC ──────────────────────────────────────────────────────────────

export function registerAudioUnderstandIpc(): void {
  handleLogged('audioModels:status', () => audioModelsStatus())
  handleLogged('audioModels:download', (event, which: unknown) => {
    if (which !== 'clap' && which !== 'caption') return Promise.reject(new Error(`不认识的模型：${String(which)}`))
    return downloadAudioModel(which, (progress) => {
      if (!event.sender.isDestroyed()) event.sender.send('audioModels:downloadProgress', progress)
    })
  })
  handleLogged('clap:index', (event, paths: unknown) =>
    clapIndex(Array.isArray(paths) ? (paths as string[]) : [], (progress) => {
      if (!event.sender.isDestroyed()) event.sender.send('clap:indexProgress', progress)
    })
  )
  handleLogged('clap:search', (_event, request: unknown) => clapSearch(request as ClapSearchRequest))
  handleLogged('clap:classify', (_event, paths: unknown) => clapClassify(Array.isArray(paths) ? (paths as string[]) : []))
  registerDiagnosticsSection('听音模型', () => {
    const entries = index ? Object.keys(index.entries).length : -1
    return [
      `声音向量索引：${entries < 0 ? '还没读' : `${entries} 条`}（${indexPath()}）`,
      `CLAP 推理进程：${worker ? `运行中，排队 ${pending.size}` : '没在跑'}`,
      `下载中：${Object.keys(downloading).join('、') || '无'}`
    ].join('\n')
  })
}
