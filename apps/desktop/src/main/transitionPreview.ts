import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { basename, dirname, join } from 'node:path'
import { app } from 'electron'
import type {
  EffectPreviewSources,
  TransitionPreviewEntry,
  TransitionPreviewInfo
} from '../shared/transitionPreview'
import { resolveLibRoot } from './localRuntime'
import { mainCount, mainError, mainLog } from './fileLog'
import { registerMediaRoot, transitionPreviewDir } from './paths'

/**
 * 转场缩略预览的素材与缓存。
 *
 * 素材约定放在项目根下的 `素材\视频素材\转场`：`前一段.mp4` + `后一段.mp4`，
 * 渲染进程用它们现场合成每个转场的预览小视频，这里只负责找素材、读写缓存。
 */

const CLIP_DIR_PARTS = ['素材', '视频素材', '转场']
const FROM_NAMES = ['前一段.mp4', '前一段.mov', 'from.mp4']
const TO_NAMES = ['后一段.mp4', '后一段.mov', 'to.mp4']
// 缓存目录由 paths.ts 的 transitionPreviewDir() 统一给（那里也登记了它的容量上限）
/**
 * 缓存格式版本：改了预览生成方式就 +1，旧缓存自动作废。
 * v4：修了「错开推入」类多轨效果录出来是空白的问题（预览侧 localSec 恒为 0，
 * 导致 pushIn 格子全被跳过）。v3 缓存里那批 15~20KB 的纯背景录像必须丢掉重录。
 * v5：素材位（并列句每个词的图）改由轨道提供，面板预览填演示素材；旧录像里是 emoji 占位。
 */
const CACHE_VERSION = '5'

function clipDirCandidates(): string[] {
  const dirs: string[] = []
  const fromEnv = process.env.KB_OPEN_TRANSITION_DIR?.trim()
  if (fromEnv) dirs.push(fromEnv)
  // 安装版：转场预览的两段素材随安装包装在 resources\素材\视频素材\转场
  if (app.isPackaged) dirs.push(join(process.resourcesPath, ...CLIP_DIR_PARTS))
  // `库` 的同级就是项目根，素材挂在那里
  dirs.push(join(dirname(resolveLibRoot()), ...CLIP_DIR_PARTS))
  let dir = process.cwd()
  for (let i = 0; i < 6; i += 1) {
    dirs.push(join(dir, ...CLIP_DIR_PARTS))
    const parent = dirname(dir)
    if (parent === dir) break
    dir = parent
  }
  return dirs.filter((item, index) => dirs.indexOf(item) === index)
}

function findInDir(dir: string, names: string[]): string {
  if (!dir || !existsSync(dir)) return ''
  for (const name of names) {
    const full = join(dir, name)
    if (existsSync(full)) return full
  }
  let entries: string[] = []
  try {
    entries = readdirSync(dir)
  } catch (error) {
    // 目录存在但读不了（权限/占用）是「素材明明放了却找不到」的隐蔽原因
    mainLog('transitionPreview', 'warn', '素材目录不可读', {
      dir,
      detail: error instanceof Error ? error.message : String(error)
    })
    return ''
  }
  // 后缀/大小写不一致时按主文件名再宽匹配一次
  for (const name of names) {
    const stem = name.replace(/\.[^.]+$/, '').toLowerCase()
    const hit = entries.find((item) => item.replace(/\.[^.]+$/, '').toLowerCase() === stem)
    if (hit) {
      mainLog('transitionPreview', 'debug', '按主文件名宽匹配到素材', {
        dir,
        期望: name,
        实际: hit
      })
      return join(dir, hit)
    }
  }
  return ''
}

function findClip(names: string[]): string {
  const tried: string[] = []
  for (const dir of clipDirCandidates()) {
    const hit = findInDir(dir, names)
    if (hit) {
      mainLog('transitionPreview', 'debug', '找到转场素材', { file: hit, 试过目录数: tried.length + 1 })
      return hit
    }
    tried.push(dir)
  }
  // 找不到素材 → 转场面板悬停没有预览。把找过的目录全列出来，用户才知道该放哪
  mainLog('transitionPreview', 'warn', '没有找到转场素材', {
    期望文件名: names,
    找过的目录: tried
  })
  mainCount('transitionPreview.clipMissing')
  return ''
}

/**
 * 视频效果预览用的真实素材：
 * - `多轨效果素材/` → 给多轨（分屏）效果用，多张
 * - `其他效果/`     → 给其它（单层）效果用，通常一张
 * 目录都可以放在 `16x9` 子目录下或原目录下；找不到子目录时退回该目录下的图片。
 */

function imageFilesIn(dir: string, limit: number): string[] {
  if (!dir || !existsSync(dir)) return []
  let names: string[] = []
  try {
    names = readdirSync(dir)
  } catch (error) {
    mainLog('effectPreview', 'warn', '效果素材目录不可读', {
      dir,
      detail: error instanceof Error ? error.message : String(error)
    })
    return []
  }
  const picked = names
    .filter((name) => /\.(jpg|jpeg|png|webp)$/i.test(name))
    .sort()
    .slice(0, limit)
    .map((name) => join(dir, name))
  mainLog('effectPreview', 'debug', '扫描效果素材目录', {
    dir,
    目录内条目: names.length,
    命中图片: picked.length,
    上限: limit
  })
  return picked
}

/**
 * 效果素材图可能在的几个根目录，按优先级排：
 * 环境变量 > 库目录旁边的 `素材/视频效果素材图像`（含 16x9 子目录）> 开发机硬编码兜底。
 *
 * 提取成函数是因为有两个调用方：效果卡片的固定预览（effectPreviewSources）和
 * 音乐封面的随机图池（effectImagePool）。两边必须找同一批目录，否则会出现
 * 「效果面板有图、音乐封面空白」这种查不出原因的不一致。
 */
const EFFECT_DIR_PARTS = ['素材', '视频效果素材图像']

/**
 * 一个素材根下面要看的几层。
 *
 * `16x9` 是主布局（下面再分 `多轨效果素材` / `其他效果`），但用户完全可能把图
 * 直接放在 `素材\` 这一层 —— 实际就有这么一份 29 张的副本，而改造前**没有任何
 * 代码会扫到它**。图明明在磁盘上，界面上却是空的，这种落差最难自查。
 *
 * 空串代表「根目录自己」，放在最后：优先用有结构的那层。
 */
const EFFECT_SUB_DIRS = ['16x9', '素材', '']

function effectImageRoots(): string[] {
  const roots: string[] = []
  const fromEnv = process.env.KB_OPEN_EFFECT_DIR?.trim()
  if (fromEnv) roots.push(fromEnv)
  /**
   * 打包态：素材要作为 extraResources 一起装进安装包，落点是 `resources\素材\…`。
   *
   * 排在 `库` 同级之前 —— 装机之后 `resolveLibRoot()` 指向的就是
   * `resources\库`，它的同级正好也是 `resources`，两条会重合；但万一用户用
   * `KB_OPEN_LIB_ROOT` 把库指到别处，这一条还能兜住随包带的素材。
   */
  if (app.isPackaged) roots.push(join(process.resourcesPath, ...EFFECT_DIR_PARTS))
  // `库` 的同级就是项目根，素材挂在那里
  roots.push(join(dirname(resolveLibRoot()), ...EFFECT_DIR_PARTS))
  /**
   * 最后从工作目录往上查找素材。
   */
  let dir = process.cwd()
  for (let i = 0; i < 6; i += 1) {
    roots.push(join(dir, ...EFFECT_DIR_PARTS))
    const parent = dirname(dir)
    if (parent === dir) break
    dir = parent
  }
  return roots.filter((item, index) => roots.indexOf(item) === index)
}

/**
 * 效果素材图可能在的几个目录，按优先级排：
 * 环境变量 > 打包资源目录 > 库目录旁边 > cwd 向上；
 * 每个根下再按 {@link EFFECT_SUB_DIRS} 展开。
 *
 * 提取成函数是因为有三个调用方：效果卡片的固定预览（effectPreviewSources）、
 * 音乐封面的随机图池（effectImagePool）、以及启动时的白名单登记
 * （registerEffectAssetRoots）。三边必须找同一批目录，否则会出现
 * 「效果面板有图、音乐封面空白」这种查不出原因的不一致。
 */
function effectImageBases(): string[] {
  const bases: string[] = []
  for (const root of effectImageRoots()) {
    for (const sub of EFFECT_SUB_DIRS) bases.push(sub ? join(root, sub) : root)
  }
  return bases.filter((item, index) => bases.indexOf(item) === index)
}

/**
 * 启动时就把素材图目录登记进 kb-media 白名单。
 *
 * ## 为什么不能等到扫目录时再登记
 *
 * 音乐封面（`track.thumbPath`）是**持久化**在 localStorage 里的，而图池是懒加载的
 * （`lib/musicThumb.ts` 的 `loadPool`，只有"生成歌曲"和"换封面"才触发）。
 * 于是这个顺序必然出事：开程序 → 直接打开 AI 音乐窗口 → 列表用存档里的旧路径
 * 渲染 `<img src="kb-media://…">` → 这个目录本次会话还没被登记 → **全部 403**。
 * 而 `<img>` 失败是静默的，界面上就是「封面全不见了」，日志里才有
 * `media:protocol 路径不在允许读取的范围内，已拒绝`。
 *
 * 素材图目录是**程序自带的只读资源**（要跟着安装包走），和 `缓存/` `proxies/`
 * 是同一类东西，本来就该和它们一起在启动时进白名单，而不是等谁碰巧扫过一次。
 */
export function registerEffectAssetRoots(): void {
  const bases = effectImageBases()
  const granted: string[] = []
  for (const base of bases) {
    if (!base || !existsSync(base)) continue
    registerMediaRoot(base)
    granted.push(base)
    // 子目录也各自登记：白名单是前缀匹配，登记父目录本来就覆盖子目录，
    // 但显式登记能让诊断里看得见「到底认了哪几层」
    for (const name of ['多轨效果素材', '其他效果']) {
      const sub = join(base, name)
      if (existsSync(sub)) {
        registerMediaRoot(sub)
        granted.push(sub)
      }
    }
  }
  if (granted.length) {
    mainLog('effectPreview', 'info', '素材图目录已进 kb-media 白名单', { 目录数: granted.length, 目录: granted })
    return
  }
  // 一个都不存在 → 效果缩略图会退回色块、音乐封面会全空，提前说出来
  mainLog('effectPreview', 'warn', '一个素材图目录都不存在，效果缩略图与音乐封面会是空的', {
    找过的目录: bases,
    怎么修: '设 KB_OPEN_EFFECT_DIR 环境变量指向「素材\\视频效果素材图像」，或把素材放到「库」的同级'
  })
  mainCount('effectPreview.rootsMissing')
}

/** 图池上限：够大以覆盖整个目录，又不至于一次 IPC 传回几万条路径 */
const POOL_LIMIT = 400

/**
 * 16:9 缩略图池：`多轨效果素材/` 下的**全部**图片。
 *
 * 和 `effectPreviewSources().multi` 的区别是不设 8 张上限 —— 那个是给效果卡片做
 * 固定预览的（要稳定、要少、每次同一批），这个是给「随机挑一张当音乐封面」用的，
 * 池子越大越不容易几首歌撞同一张图。
 */
export function effectImagePool(): string[] {
  /** 交给渲染进程的路径都要登记，理由见 {@link effectPreviewSources} 末尾 */
  const grant = (list: string[]): string[] => {
    for (const path of list) registerMediaRoot(path)
    return list
  }
  const bases = effectImageBases()
  for (const base of bases) {
    if (!base || !existsSync(base)) continue
    const picked = imageFilesIn(join(base, '多轨效果素材'), POOL_LIMIT)
    if (picked.length) return grant(picked)
  }
  // 兜底：没有「多轨效果素材」子目录就用平铺在根目录的图片
  for (const base of bases) {
    if (!base || !existsSync(base)) continue
    const picked = imageFilesIn(base, POOL_LIMIT)
    if (picked.length) {
      mainLog('effectPreview', 'debug', '多轨效果素材缺失，图池退回平铺图片', { 数量: picked.length })
      return grant(picked)
    }
  }
  // 一张图都没有 → 音乐列表的封面会全是空位，用户会以为生成没成功
  mainLog('effectPreview', 'warn', '没有找到 16:9 图池素材，音乐封面会是空的', { 找过的目录: bases })
  mainCount('effectPreview.poolMissing')
  return []
}

export function effectPreviewSources(): EffectPreviewSources {
  const bases = effectImageBases()
  let multi: string[] = []
  let single: string[] = []
  let flat: string[] = []
  for (const base of bases) {
    if (!base || !existsSync(base)) continue
    if (multi.length === 0) multi = imageFilesIn(join(base, '多轨效果素材'), 8)
    if (single.length === 0) single = imageFilesIn(join(base, '其他效果'), 2)
    if (flat.length === 0) flat = imageFilesIn(base, 8)
  }
  // 兜底：没有子目录就用平铺的图片
  if (multi.length === 0) {
    multi = flat
    if (flat.length) {
      mainLog('effectPreview', 'debug', '多轨效果素材缺失，退回平铺图片', { 数量: flat.length })
    }
  }
  if (single.length === 0) {
    single = [...flat].reverse()
    if (flat.length) {
      mainLog('effectPreview', 'debug', '单层效果素材缺失，退回平铺图片', { 数量: flat.length })
    }
  }
  if (!multi.length && !single.length) {
    // 一张图都没有 → 效果面板缩略图全是空的，用户会以为效果坏了
    mainLog('effectPreview', 'warn', '完全没有找到效果预览素材，效果面板缩略图会是空的', {
      找过的目录: bases
    })
    mainCount('effectPreview.sourcesMissing')
  } else {
    mainLog('effectPreview', 'info', '效果预览素材就绪', {
      多轨: multi.length,
      单层: single.length
    })
  }
  /**
   * 交给渲染进程之前必须登记进 kb-media 白名单。
   *
   * 渲染进程拿到这些路径是要 `fetch(toMediaUrl(path))` 的，不在白名单里就一律 403。
   * 而失败是**静默**的：`loadEffectSources` 逐张 catch 跳过，素材池变空，
   * `paintEffectFrame` 返回 false，于是 299 张效果卡片**全部**退回
   * `paintEffectThumb` 画的色块示意图 —— 看起来像「缩略图被改成了示意图」，
   * 完全联想不到是路径权限。
   *
   * 这里和 {@link effectImagePool}、`transitionPreviewInfo` 是同一类调用点：
   * **主进程自己扫目录、把本地绝对路径交给渲染进程**。这类地方每一个都要登记。
   */
  for (const path of multi) registerMediaRoot(path)
  for (const path of single) registerMediaRoot(path)
  return { multi, single }
}

export function transitionPreviewCacheDir(): string {
  const dir = transitionPreviewDir()
  mkdirSync(dir, { recursive: true })
  const stamp = join(dir, 'version.txt')
  let current = ''
  try {
    current = readFileSync(stamp, 'utf8').trim()
  } catch {
    current = ''
  }
  if (current !== CACHE_VERSION) {
    // 预览实现变了（静帧 → 真播素材）就作废旧缓存，免得悬停还是死的画面
    mainLog('transitionPreview', 'info', '缓存版本变化，清空旧预览', {
      旧版本: current || '(无)',
      新版本: CACHE_VERSION,
      dir
    })
    let removed = 0
    let locked = 0
    try {
      for (const name of readdirSync(dir)) {
        if (!name.toLowerCase().endsWith('.webm')) continue
        try {
          rmSync(join(dir, name))
          removed += 1
        } catch {
          // 占用中就算了，下面写版本号时会再尝试
          locked += 1
        }
      }
      writeFileSync(stamp, CACHE_VERSION)
      mainLog('transitionPreview', 'info', '旧缓存已清理', { 已删: removed, 占用中: locked })
    } catch (error) {
      // 缓存目录不可写 → 每次悬停都要重录，表现为「预览特别慢」
      mainLog('transitionPreview', 'warn', '缓存目录不可写，预览每次都要重录', {
        dir,
        已删: removed,
        detail: error instanceof Error ? error.message : String(error)
      })
      mainCount('transitionPreview.cacheNotWritable')
    }
  }
  return dir
}

export function transitionPreviewInfo(): TransitionPreviewInfo {
  const from = findClip(FROM_NAMES)
  const to = findClip(TO_NAMES)
  const ready = Boolean(from && to)
  /**
   * 这两个路径会交给渲染进程去现场合成预览，所以它们所在的目录必须登记进
   * kb-media 的可读范围 —— 不登记就会被 403 挡掉，表现是「转场预览全是黑的」，
   * 而素材其实就在 `素材\视频素材\转场` 里躺着。
   */
  if (from) registerMediaRoot(from)
  if (to) registerMediaRoot(to)
  const cacheDir = transitionPreviewCacheDir()
  mainLog('transitionPreview', ready ? 'info' : 'warn', ready ? '转场预览素材就绪' : '转场预览素材不全', {
    from,
    to,
    cacheDir,
    缺失: ready ? undefined : { 前一段: !from, 后一段: !to }
  })
  return {
    from,
    to,
    cacheDir,
    ready,
    message: ready
      ? '转场预览素材就绪'
      : `没有找到「前一段.mp4 / 后一段.mp4」，找过：${clipDirCandidates().join(' | ')}`
  }
}

export function listTransitionPreviews(): TransitionPreviewEntry[] {
  const dir = transitionPreviewCacheDir()
  const entries: TransitionPreviewEntry[] = []
  let names: string[] = []
  try {
    names = readdirSync(dir)
  } catch (error) {
    mainError('transitionPreview', '缓存目录不可读，已生成的预览全部取不到', error, { dir })
    return entries
  }
  for (const name of names) {
    if (!name.toLowerCase().endsWith('.webm')) continue
    entries.push({ id: name.replace(/\.webm$/i, ''), path: join(dir, name) })
  }
  mainLog('transitionPreview', 'debug', '列出已缓存预览', { dir, 数量: entries.length })
  return entries
}

export function writeTransitionPreview(id: string, bytes: Uint8Array): string {
  const safe = String(id ?? '').replace(/[^a-zA-Z0-9._-]/g, '_')
  if (!safe) {
    mainLog('transitionPreview', 'warn', '预览 id 为空或全是非法字符，拒绝写入', { id })
    return ''
  }
  if (!bytes?.length) {
    // 渲染进程录制失败时可能传空数据，写下去会得到一个 0 字节的坏缓存
    mainError('transitionPreview', '预览数据为空，拒绝写入（否则会缓存一个坏文件）', undefined, {
      id: safe
    })
    mainCount('transitionPreview.emptyWrite')
    return ''
  }
  const file = join(transitionPreviewCacheDir(), `${safe}.webm`)
  try {
    writeFileSync(file, Buffer.from(bytes))
    mainLog('transitionPreview', 'debug', '预览已写入缓存', {
      id: safe,
      file: basename(file),
      字节: bytes.length
    })
    return file
  } catch (error) {
    mainError('transitionPreview', '预览写入失败，下次悬停还要重录', error, {
      id: safe,
      file,
      字节: bytes.length
    })
    mainCount('transitionPreview.writeFailed')
    return ''
  }
}

export function clearTransitionPreviews(): number {
  const dir = transitionPreviewCacheDir()
  let names: string[] = []
  try {
    names = readdirSync(dir)
  } catch (error) {
    mainError('transitionPreview', '清空缓存失败：目录不可读', error, { dir })
    return 0
  }
  let count = 0
  let locked = 0
  for (const name of names) {
    if (!name.toLowerCase().endsWith('.webm')) continue
    try {
      rmSync(join(dir, name))
      count += 1
    } catch {
      // 占用中就算了，下次覆盖写
      locked += 1
    }
  }
  mainLog('transitionPreview', 'info', '缓存已清空', { 已删: count, 占用中: locked, dir })
  return count
}
