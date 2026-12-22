import { existsSync, mkdirSync, openSync, readSync, closeSync, statSync, unlinkSync } from 'node:fs'
import { join } from 'node:path'
import {
  BUNDLED_FONTS,
  FONT_PACKS,
  fontPackById,
  formatFontBytes,
  type FontDownloadProgress,
  type FontDownloadResult,
  type FontPack,
  type FontPackStatus,
  type InstalledFontFile
} from '../shared/fontPacks'
import { app } from 'electron'
import { fontsDir, registerMediaRoot } from './paths'
import { downloadToFile } from './localModelDownload'
import { mainCount, mainError, mainLog, registerDiagnosticsSection } from './fileLog'
import { EFFECT_FONTS } from '../../../../packages/preview-engine/src/effectFonts'

/**
 * 随安装包带的字体（resources/mg/styles/_shared/fonts，原来只给 MG 风格模板的场景页用）里，
 * 视频效果（文字遮罩）要用的那几个：Anton、Bebas、思源黑体 Heavy、抖音美好体…（清单在 effectFonts.ts）。
 * 和下载的字体一起交给渲染进程注册；目录登记成可读素材目录（渲染进程走 kb-media 读）。
 */
function bundledFontDir(): string | null {
  const parts = ['mg', 'styles', '_shared', 'fonts']
  const candidates = [join(app.getAppPath(), 'resources', ...parts), join(__dirname, '..', '..', 'resources', ...parts), join(process.resourcesPath ?? '', ...parts)]
  for (const p of candidates) if (existsSync(p)) return p
  return null
}

function bundledEffectFonts(): InstalledFontFile[] {
  const dir = bundledFontDir()
  if (!dir) {
    mainLog('fonts', 'warn', '找不到随包的效果字体目录（resources/mg/styles/_shared/fonts），文字遮罩会用系统字体')
    return []
  }
  registerMediaRoot(dir)
  const out: InstalledFontFile[] = []
  for (const font of EFFECT_FONTS) {
    const file = join(dir, font.file)
    try {
      const size = statSync(file).size
      if (size <= 0) continue
      out.push({ packId: 'bundled-effect', family: font.family, weight: String(font.weight), file, license: font.license, bytes: size })
    } catch {
      mainLog('fonts', 'warn', '随包的效果字体缺文件', { file })
    }
  }
  return out
}

/**
 * 同一批随包字体文件里，按真实族名注册的那几个（清单在 shared/fontPacks.ts 的 BUNDLED_FONTS）：
 * 思源黑体 / 思源宋体 / JetBrains Mono / 缝合像素 12px / 站酷快乐体 / 龙藏体 / 霞鹜漫黑 / 抖音美好体，
 * 外加 Anton / Unbounded / Mr Dafoe / Cormorant 四个西文标题字。
 * 注册之后默认的黑体 / 宋体 / 等宽档就是这几个开源字体，不再落到系统里的雅黑 / 宋体这些商业字体上。
 * 缺文件只记日志：那一档按 stack 继续往后回退，不影响启动。
 */
let bundledBaseCache: InstalledFontFile[] | null = null

function bundledBaseFonts(): InstalledFontFile[] {
  if (bundledBaseCache) return bundledBaseCache
  const dir = bundledFontDir()
  if (!dir) return []
  registerMediaRoot(dir)
  const out: InstalledFontFile[] = []
  for (const font of BUNDLED_FONTS) {
    const file = join(dir, font.file)
    try {
      const size = statSync(file).size
      if (size <= 0) continue
      out.push({ packId: 'bundled-base', family: font.family, weight: font.weight, file, license: font.license, bytes: size })
    } catch {
      mainLog('fonts', 'warn', '随包的基础字体缺文件', { file, family: font.family, weight: font.weight })
    }
  }
  bundledBaseCache = out
  return out
}

/** 这个下载包里的这个字重，随程序已经带了（文件确实在） */
function bundledCovers(pack: FontPack, file: FontPack['files'][number]): boolean {
  return bundledBaseFonts().some((item) => item.family === pack.family && item.weight === file.weight)
}

/** 还要下载的文件（随程序带了的字重不用再下） */
function filesToDownload(pack: FontPack): FontPack['files'] {
  return pack.files.filter((file) => !bundledCovers(pack, file))
}

type ProgressFn = (progress: FontDownloadProgress) => void

function emit(onProgress: ProgressFn | undefined, packId: string, patch: Partial<FontDownloadProgress>): void {
  const received = patch.received ?? 0
  const total = patch.total ?? 0
  try {
    onProgress?.({
      packId,
      received,
      total,
      percent: total > 0 ? Math.min(100, Math.round((received / total) * 100)) : 0,
      phase: patch.phase ?? 'download',
      message: patch.message ?? ''
    })
  } catch (error) {
    // 进度回调是往渲染进程发 IPC，窗口关了会抛；不能让它中断下载
    mainLog('fonts', 'debug', '进度回调失败（窗口可能已关闭）', {
      detail: error instanceof Error ? error.message : String(error)
    })
  }
}

// ---------------------------------------------------------------------------
// 校验
// ---------------------------------------------------------------------------

/**
 * 字体文件的魔数。
 *
 * **这一步不能省。** 下载失败的典型形态不是「连不上」，而是拿回来一个 200 的
 * HTML 页面（CDN 的错误页、运营商的劫持页、需要登录的跳转页）。那种文件大小对得上、
 * 扩展名也对，`new FontFace().load()` 会静默 reject，于是表现成
 * 「显示已下载，但字体还是没变」—— 最难查的一类问题。
 *
 * - `wOF2` / `wOFF`：WebFont 容器
 * - `\0\1\0\0`：TrueType
 * - `OTTO`：CFF 轮廓的 OpenType
 * - `true` / `ttcf`：macOS 的 TrueType 与字体集合
 */
const FONT_MAGIC: readonly Buffer[] = [
  Buffer.from('wOF2', 'ascii'),
  Buffer.from('wOFF', 'ascii'),
  Buffer.from([0x00, 0x01, 0x00, 0x00]),
  Buffer.from('OTTO', 'ascii'),
  Buffer.from('true', 'ascii'),
  Buffer.from('ttcf', 'ascii')
]

function readHead(file: string, bytes = 4): Buffer | null {
  let fd: number | null = null
  try {
    fd = openSync(file, 'r')
    const buf = Buffer.alloc(bytes)
    const read = readSync(fd, buf, 0, bytes, 0)
    return read === bytes ? buf : null
  } catch {
    return null
  } finally {
    if (fd !== null) {
      try {
        closeSync(fd)
      } catch {
        // 关不掉只是句柄泄漏一次，不影响判断结果
      }
    }
  }
}

/** 这个文件看起来是不是一个真的字体。 */
export function looksLikeFont(file: string): boolean {
  const head = readHead(file)
  if (!head) return false
  return FONT_MAGIC.some((magic) => head.equals(magic))
}

/**
 * 声明体积与实际体积差太多就判为坏文件。
 *
 * 上游发新版时文件会小幅变化，所以给 ±25% 的余量 —— 只用来抓「下到一个 3 KB 的
 * 错误页」这种量级的错，不是做精确校验（精确校验要 hash，而上游没有稳定的 hash 源）。
 */
function sizePlausible(actual: number, declared: number): boolean {
  if (declared <= 0) return actual > 1024
  return actual > declared * 0.75 && actual < declared * 1.25
}

// ---------------------------------------------------------------------------
// 状态
// ---------------------------------------------------------------------------

function filePath(pack: FontPack, fileName: string): string {
  return join(fontsDir(), pack.id, fileName)
}

/** 一个文件是否装好了（存在 + 像字体 + 大小合理）。 */
function fileInstalled(pack: FontPack, file: FontPack['files'][number]): { ok: boolean; bytes: number } {
  const target = filePath(pack, file.fileName)
  if (!existsSync(target)) return { ok: false, bytes: 0 }
  let bytes = 0
  try {
    bytes = statSync(target).size
  } catch {
    return { ok: false, bytes: 0 }
  }
  if (!sizePlausible(bytes, file.bytes) || !looksLikeFont(target)) {
    // 坏文件留着比删掉更糟：列表会一直显示「已下载」而字体始终不生效
    mainCount('fonts.brokenFileDropped')
    mainLog('fonts', 'warn', '发现损坏的字体文件，已删除（下次可重新下载）', {
      file: target,
      实际字节: bytes,
      声明字节: file.bytes,
      像字体: looksLikeFont(target)
    })
    try {
      unlinkSync(target)
    } catch (error) {
      mainLog('fonts', 'warn', '删除损坏字体失败', {
        file: target,
        detail: error instanceof Error ? error.message : String(error)
      })
    }
    return { ok: false, bytes: 0 }
  }
  return { ok: true, bytes }
}

export function listFontPacks(): FontPackStatus[] {
  return FONT_PACKS.map((pack) => {
    let have = 0
    let diskBytes = 0
    const pending = filesToDownload(pack)
    for (const file of pack.files) {
      if (!pending.includes(file)) {
        // 随程序带了这个字重：算已装好，不占字体目录
        have += 1
        continue
      }
      const state = fileInstalled(pack, file)
      if (state.ok) {
        have += 1
        diskBytes += state.bytes
      }
    }
    return {
      id: pack.id,
      family: pack.family,
      label: pack.label,
      group: pack.group,
      faceKeys: [...pack.faceKeys],
      license: pack.license,
      note: pack.note,
      bytes: pending.reduce((sum, file) => sum + file.bytes, 0),
      have,
      total: pack.files.length,
      installed: have === pack.files.length,
      bundled: pending.length === 0,
      diskBytes
    }
  })
}

/**
 * 已装好的字体文件，转成渲染进程能直接注册的形式。
 *
 * 按文件粒度返回，不要求整包装齐 —— 少一个字重不该让整个字体用不上（浏览器会自己
 * 用合成加粗顶上，比整档回退到别的字体好得多）。
 * 随程序带了的字重不再返回下载目录里的那份（老版本下载过的同名文件），免得同一个字重注册两遍。
 */
export function installedFontFiles(): InstalledFontFile[] {
  const out: InstalledFontFile[] = [...bundledEffectFonts(), ...bundledBaseFonts()]
  for (const pack of FONT_PACKS) {
    for (const file of filesToDownload(pack)) {
      const state = fileInstalled(pack, file)
      if (!state.ok) continue
      out.push({
        packId: pack.id,
        family: pack.family,
        weight: file.weight,
        file: filePath(pack, file.fileName),
        license: pack.license,
        bytes: state.bytes
      })
    }
  }
  return out
}

// ---------------------------------------------------------------------------
// 下载 / 删除
// ---------------------------------------------------------------------------

export async function downloadFontPack(packId: string, onProgress?: ProgressFn): Promise<FontDownloadResult> {
  const pack = fontPackById(packId)
  if (!pack) {
    mainLog('fonts', 'warn', '没有这个字体包', { packId })
    return { ok: false, message: `没有字体包 ${packId}` }
  }
  const files = filesToDownload(pack)
  if (!files.length) {
    return { ok: true, message: `${pack.label} 随程序自带，不用下载。` }
  }
  const dir = join(fontsDir(), pack.id)
  try {
    mkdirSync(dir, { recursive: true })
  } catch (error) {
    mainError('fonts', '建字体目录失败', error, { dir })
    return { ok: false, message: '建字体目录失败（磁盘满或没权限？）' }
  }

  const declaredTotal = files.reduce((sum, file) => sum + file.bytes, 0)
  /**
   * 多文件包的进度要合成一条。
   *
   * 逐文件各报一次 0→100% 的话，进度条会来回跳（思源黑体有常规和加粗两个文件）。
   * 这里把「之前文件已完成的字节」当基线累加上去。
   */
  let doneBytes = 0
  mainLog('fonts', 'info', '开始下载字体', {
    packId: pack.id,
    family: pack.family,
    文件数: files.length,
    随程序自带的字重: pack.files.length - files.length,
    声明体积: formatFontBytes(declaredTotal)
  })

  for (const file of files) {
    const target = filePath(pack, file.fileName)
    if (fileInstalled(pack, file).ok) {
      doneBytes += file.bytes
      mainLog('fonts', 'debug', '这个文件已经在了，跳过', { file: file.fileName })
      continue
    }
    try {
      await downloadToFile(file.urls, target, `${pack.label} · ${file.fileName}`, 'font', (patch) => {
        emit(onProgress, pack.id, {
          phase: 'download',
          received: doneBytes + (patch.received ?? 0),
          total: declaredTotal,
          message: patch.message ?? ''
        })
      })
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error)
      mainCount('fonts.downloadFailed')
      mainError('fonts', '字体下载失败', error, { packId: pack.id, file: file.fileName })
      emit(onProgress, pack.id, { phase: 'error', message: detail })
      return {
        ok: false,
        message:
          files.length > 1
            ? `${pack.label} 下载失败（${file.fileName}）：${detail}`
            : `${pack.label} 下载失败：${detail}`
      }
    }

    // 下完立刻校验。放到最后统一校验的话，坏文件已经被算进进度里了
    emit(onProgress, pack.id, {
      phase: 'verify',
      received: doneBytes + file.bytes,
      total: declaredTotal,
      message: `正在检查 ${file.fileName}…`
    })
    if (!fileInstalled(pack, file).ok) {
      mainCount('fonts.verifyFailed')
      emit(onProgress, pack.id, { phase: 'error', message: '下载到的不是字体文件' })
      return {
        ok: false,
        message: `${pack.label} 下载到的不是字体文件（可能是网络劫持或错误页），已丢弃，请重试或换网络`
      }
    }
    doneBytes += file.bytes
  }

  const status = listFontPacks().find((item) => item.id === pack.id)
  mainLog('fonts', 'info', '字体下载完成', {
    packId: pack.id,
    family: pack.family,
    实际占用: formatFontBytes(status?.diskBytes ?? 0)
  })
  emit(onProgress, pack.id, {
    phase: 'done',
    received: declaredTotal,
    total: declaredTotal,
    message: `${pack.label} 已装好`
  })
  return {
    ok: true,
    message: `${pack.label} 已装好（${formatFontBytes(status?.diskBytes ?? 0)}）。新字体立即生效，已经做好的画面会按新字体重排。`
  }
}

export function removeFontPack(packId: string): FontDownloadResult {
  const pack = fontPackById(packId)
  if (!pack) return { ok: false, message: `没有字体包 ${packId}` }
  let removed = 0
  for (const file of pack.files) {
    const target = filePath(pack, file.fileName)
    if (!existsSync(target)) continue
    try {
      unlinkSync(target)
      removed += 1
    } catch (error) {
      mainError('fonts', '删除字体文件失败', error, { file: target })
      return { ok: false, message: `删除失败：${error instanceof Error ? error.message : String(error)}` }
    }
  }
  mainLog('fonts', 'info', '已删除字体', { packId, 删除文件数: removed })
  if (filesToDownload(pack).length < pack.files.length) {
    return {
      ok: true,
      message: `已删除下载的 ${pack.label}。随程序自带的字重还在，用到这一档的画面照常显示。`
    }
  }
  return {
    ok: true,
    message: `已删除 ${pack.label}。用到这一档的画面会回退成别的字体，版式可能变化。`
  }
}

// ---------------------------------------------------------------------------
// 诊断
// ---------------------------------------------------------------------------

export function registerFontDiagnostics(): void {
  registerDiagnosticsSection('内置字体', () => {
    const lines: string[] = []
    lines.push(`字体目录：${fontsDir()}`)
    lines.push('（这个目录**不参与**缓存清理：它是用户下载的资产，删掉会让所有工程版式变样）')
    lines.push('')
    const list = listFontPacks()
    for (const item of list) {
      const mark = item.installed ? '已装' : item.have > 0 ? `残缺 ${item.have}/${item.total}` : '未装'
      lines.push(
        `[${mark}] ${item.label}  族名=${item.family}  档位=${item.faceKeys.join(',')}  ` +
        `授权=${item.license}  声明=${formatFontBytes(item.bytes)}  实占=${formatFontBytes(item.diskBytes)}`
      )
    }
    const installed = list.filter((item) => item.have > 0 && !item.bundled)
    lines.push('')
    lines.push(`下载装了 ${installed.length} 个字体包，共 ${formatFontBytes(
      installed.reduce((sum, item) => sum + item.diskBytes, 0)
    )}`)
    const base = bundledBaseFonts()
    lines.push(
      `随程序自带并注册：${base.length} / ${BUNDLED_FONTS.length} 个文件` +
      `（${[...new Set(base.map((item) => item.family))].join('、') || '无'}）`
    )
    if (base.length < BUNDLED_FONTS.length) {
      lines.push('⚠ 有随包字体文件找不到：对应档位会回退成系统字体，换台机器打开同一个工程版式会变。')
    }
    return lines.join('\n')
  })
}
