import type { Asset } from '@kb/project-schema'
import { useEditor } from '../store'
import { captureImportTarget, ingestImported } from './ingestMedia'
import { uiAction, uiFail } from './uiLog'

/**
 * 视频素材的「音画分离成新素材」：
 * - `audio`：把视频的音轨导出成一条**音频素材**（m4a / mp3…，能原样拷就不重编码）。
 *   卡点、配乐适配、歌词对齐这些功能只认音频素材 —— 拿音乐视频里的歌当卡点音乐靠的就是它；
 * - `silent`：生成一份去掉声音的视频素材（画面原样拷贝）。
 *
 * 新素材放进原视频所在的素材文件夹，名字是「原名（音频）」「原名（无声）」，带 `derivedFrom` 记着来历：
 * 同一条视频再分一次直接复用已有的那份（文件还在的话），不重复导出。
 *
 * 和时间线上的「分离音频」不是一回事：那个只是把同一个视频文件拆成画面、声音两个片段。
 */
export type SplitKind = 'audio' | 'silent'
export type SplitResult = { ok: true; asset: Asset; reused: boolean; message: string } | { ok: false; message: string }

const SUFFIX: Record<SplitKind, string> = { audio: '（音频）', silent: '（无声）' }

function stemOf(name: string): string {
  return name.replace(/\.[^.\\/]+$/, '') || name
}

export async function splitVideoAsset(assetId: string, kind: SplitKind): Promise<SplitResult> {
  const state = useEditor.getState()
  const belongs = captureImportTarget()
  const source = state.project.assets.find((item) => item.id === assetId)
  if (!source) return { ok: false, message: '素材库里没有这个素材' }
  if (source.kind !== 'video') return { ok: false, message: `「${source.name}」不是视频，没有音画可分` }
  if (source.path.startsWith('kb-')) return { ok: false, message: `「${source.name}」是内置素材，没有磁盘文件可分` }
  if (kind === 'audio' && !source.hasAudio) return { ok: false, message: `「${source.name}」没有音轨` }

  // 之前分过、文件也还在：直接复用
  const current = () => belongs() && useEditor.getState().project.assets.some(a => a.id === assetId && a.path === source.path)
  const canceled = { ok: false as const, message: '工程或原片已更换，未导入分离素材' }
  const previous = state.project.assets.find((item) => item.derivedFrom?.assetId === source.id && item.derivedFrom.kind === kind)
  if (previous) {
    const [exists] = await window.desktop.storageExists([previous.path]).catch(() => [false])
    if (!current()) return canceled
    if (exists && useEditor.getState().project.assets.some(a => a.id === previous.id && a.path === previous.path)) return { ok: true, asset: previous, reused: true, message: `用之前分出来的「${previous.name}」` }
  }

  const name = `${stemOf(source.name)}${SUFFIX[kind]}`
  uiAction('media', kind === 'audio' ? '视频音轨导出为音频素材' : '生成无声视频素材', { 素材: source.name })
  state.setStatus(kind === 'audio' ? `正在导出「${source.name}」的音轨…` : `正在生成「${source.name}」的无声版本…`)
  let result: Awaited<ReturnType<typeof window.desktop.splitMediaStreams>>
  try {
    result = await window.desktop.splitMediaStreams({ path: source.path, mode: kind, name })
  } catch (error) {
    return { ok: false, message: uiFail('media', '音画分离失败', error, { 素材: source.name, kind }) }
  }
  if (!result.ok || !result.path) return { ok: false, message: result.message || '音画分离失败' }

  if (!current()) return canceled
  const fps = state.project.fps
  let raw: Awaited<ReturnType<typeof window.desktop.importMediaPaths>>
  try {
    raw = await window.desktop.importMediaPaths([result.path], fps)
  } catch (error) {
    return { ok: false, message: uiFail('media', '分离出来的文件导入失败', error, { path: result.path }) }
  }
  const fileName = result.path.split(/[\\/]/).pop() ?? name
  const tagged = {
    ...raw,
    assets: raw.assets.map((item, index) =>
      index === 0
        ? {
            ...item,
            name: fileName.startsWith(name) ? fileName : `${name}${fileName.slice(fileName.lastIndexOf('.'))}`,
            folderId: source.folderId,
            derivedFrom: { assetId: source.id, kind }
          }
        : item
    )
  }
  const editor = useEditor.getState()
  const added = await ingestImported(tagged, fps, editor.addAssets, editor.setStatus, undefined, current)
  if (!current()) return canceled
  const asset = added[0]
  if (!asset) return { ok: false, message: raw.errors[0] ?? '分离出来的文件没能进素材库' }
  const message = `${result.message}，已放进素材库：「${asset.name}」`
  useEditor.getState().setStatus(message)
  return { ok: true, asset, reused: false, message }
}

/**
 * 卡点 / 配乐类工具的 `music` 点名的是一条**带声音的视频**时，先把它的音轨分成音频素材，
 * 再把 `args.music` 换成新素材的 id —— 下游（拍点检测、配乐上轨）就和点名一首歌完全一样。
 *
 * 必须在工具读工程快照**之前**调用（新素材要在快照里）。点名的本来就是音频、或者没点名，什么都不做。
 * 返回给用户看的说明（换了就说一句），失败返回 error。
 */
export async function resolveVideoMusicArg(args: Record<string, unknown>): Promise<{ note?: string; error?: string }> {
  const ref = typeof args.music === 'string' ? args.music.trim() : ''
  if (!ref) return {}
  const assets = useEditor.getState().project.assets
  const named = assets.find((item) => item.id === ref) ?? assets.find((item) => item.name === ref) ?? assets.find((item) => item.name.includes(ref))
  if (!named || named.kind !== 'video') return {}
  // 名字也能对上一首音频：按原来的规则走（音频优先）
  if (assets.some((item) => item.kind === 'audio' && (item.id === ref || item.name.includes(ref)))) return {}
  if (!named.hasAudio) return { error: `「${named.name}」是视频而且没有音轨，当不了配乐` }
  const split = await splitVideoAsset(named.id, 'audio')
  if (!split.ok) return { error: `「${named.name}」是视频，分离它的音轨失败：${split.message}` }
  args.music = split.asset.id
  return {
    note: split.reused
      ? `「${named.name}」是视频，用的是之前从它分出来的音频「${split.asset.name}」`
      : `「${named.name}」是视频，已把它的音轨分离成音频素材「${split.asset.name}」当配乐`
  }
}
