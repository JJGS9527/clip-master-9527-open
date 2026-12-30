import { getTimeline } from '@kb/project-schema'
import { completeAssets } from './completeAsset'
import { FREE_SFX_PREFIX } from '../../../shared/freeSfx'
import { freeSfxEntry } from './freeSfx'
import { SFX_ASSETS, presetItem, type SfxEntry } from './sfxCatalog'
import { renderSfx, renderToWav } from './sfx/client'
import { SFX_ENGINE_VERSION, presetFingerprint } from './sfx/engine'
import { freshSeed } from './sfx/rng'
import { uiFail, uiAction } from './uiLog'
import { toolEditor as useEditor } from '../store'
import { useSfx } from '../store/sfxStore'
import { useSfxPresets } from '../store/sfxPresetStore'

/**
 * 把一条音效放到时间线上。
 *
 * ## 为什么音效落轨要绕这么一圈
 *
 * 内置音效**不是文件**，是一组 WebAudio 合成参数。时间线上的片段必须指向一个真实素材
 * （预览要解码、导出要喂给 ffmpeg、片段长度要靠 ffprobe 探出来），所以顺序固定是：
 * 离线渲染 → 编码 wav → 落盘 → 导入成 Asset → 补齐时长 → 放到轨道。
 * 少任何一步的症状都很具体：不落盘则预览黑屏无声；不走 `completeAssets` 则片段长度是 0。
 *
 * 自定义音效本身就是 wav 文件，跳过前三步直接从导入开始。
 *
 * ## 为什么抽成一个函数
 *
 * 三个入口要做同一件事：面板拖到时间线、AI 工具 `add_sfx`、以后可能的双击落轨。
 * 之前只有 AI 工具那一份（写在 agentTools 里），拖拽要用就得抄一遍 —— 抄出来的两份
 * 迟早在「文件名怎么起」「复用已有音频轨还是新建」这些细节上走偏。
 */
export type PlaceSfxResult = {
  ok: boolean
  message: string
  assetId?: string
  trackId?: string
  startFrame?: number
  /** 调用方请求的起点帧（被避让挪动时和 startFrame 不同） */
  requestedFrame?: number
  /** 是否因落点被占而被挪动过 */
  moved?: boolean
  durationSec?: number
  /** 新放上去的片段 id */
  clipId?: string
  /** 落轨用的音频文件（文件型 = 原文件；合成的 = 渲出来的 wav） */
  path?: string
}

/**
 * 落盘用的文件名。同一条音效在一支片子里加十几次，只应该写一个文件。
 *
 * 文件名 = 引擎版本 + 预设内容指纹（含 seed 和变体强度）+ 音量。
 * 主进程见到同名文件会直接复用，所以**声音可能不同的情况必须换名字**：
 * 引擎版本号防旧引擎渲的文件被当成新的；指纹防「我的音效」改了参数还复用旧文件；
 * 随机变体每次用新 seed，指纹自然不同。
 */
function stemOf(entry: Extract<SfxEntry, { kind: 'synth' }>, volume: number, variation: number, seed: number | undefined): string {
  const safeId = entry.id.replace(/[^\w-]/g, '_').slice(0, 40)
  const print = presetFingerprint(entry.item.preset, { seed, variation })
  return `sfx${SFX_ENGINE_VERSION}-${safeId}-${print}-v${Math.round(volume * 100)}`
}

/**
 * 挑一条放音效的音频轨。
 *
 * ## 改过什么
 *
 * 旧实现是 `tracks.find((t) => t.kind === 'audio')` —— 永远拿到 A1。
 * 注释当时写的理由是「每个音效新建一条轨会把时间线堆爆」，这个担心是对的，
 * 但实现把它做成了「所有音频共用一条轨」，于是配音占住 A1 之后，
 * 音效挤不进去、被横向避让推到配音末尾，9 个音效串成一条紧密的链堆在片尾。
 *
 * 现在按**用途**分轨（`ensureAudioTrack('sfx', …)`）：所有音效共用一条音效轨
 * （所以不会堆爆），但和配音、配乐各自分开（所以不会互相挤）。
 * 只有当同一时刻真的要叠两个音效时才会再开一条。
 */
function resolveSfxTrack(startFrame: number, durationFrames: number, timelineId?: string): string {
  return useEditor
    .getState()
    .ensureAudioTrack('sfx', startFrame, startFrame + Math.max(1, durationFrames), timelineId)
}

/**
 * 调用方指定的轨能不能直接用来放这个音效。
 *
 * 只有「是音频轨、没锁、这段时间空着、并且是音效轨（或还没标用途的空轨）」才照办。
 * 面板把音效拖到配音那条轨上、AI 把 trackId 指到 A1 上，都会落到这里被拒 ——
 * 否则音效落到配音轨上又被横向避让推到配音末尾，就是「音效全堆在片尾」。
 * 返回空字符串表示不能用，调用方改走按用途分轨。
 */
function usableSfxTrack(trackId: string, startFrame: number, durationFrames: number, timelineId?: string): string {
  if (!trackId) return ''
  const timeline = getTimeline(useEditor.getState().project, timelineId)
  const track = timeline.tracks.find((item) => item.id === trackId)
  if (!track || track.kind !== 'audio' || track.locked) return ''
  const end = startFrame + Math.max(1, durationFrames)
  const clips = timeline.clips.filter((clip) => clip.trackId === track.id)
  const busy = clips.some((clip) => clip.startFrame < end && startFrame < clip.startFrame + (clip.outFrame - clip.inFrame))
  if (busy) return ''
  if (track.role && track.role !== 'sfx') return ''
  if (!track.role && clips.length) return ''
  if (!track.role) useEditor.getState().setTrackRole(track.id, 'sfx', timeline.id)
  return track.id
}

/**
 * 把音效渲染/取文件，然后放到轨道上。
 *
 * @param trackId 目标轨道。传空字符串表示「自己找一条音频轨」（拖到非音频轨上时用）
 * @param volume  合成音量（只对合成音效有效；文件型音效的音量在片段属性里调）
 * @param variation 随机变体强度（只对合成音效有效）
 * @param seed 用哪一版随机（面板把「刚才试听的那一版」的 seed 传进来，放上去的就是听到的那一条）
 */
export async function placeSfx(
  entry: SfxEntry,
  options: {
    trackId?: string
    startFrame: number
    timelineId?: string
    volume?: number
    variation?: number
    seed?: number
  }
): Promise<PlaceSfxResult> {
  const volume = Math.min(1, Math.max(0.05, options.volume ?? 0.7))
  const variation = Math.min(1, Math.max(0, options.variation ?? 0))
  const startFrame = Math.max(0, Math.round(options.startFrame))
  const fps = useEditor.getState().project.fps

  let path = ''
  let reused = false
  if (entry.kind === 'file') {
    path = entry.item.path
  } else {
    // 有随机变体又没指定 seed：每次落轨抽一版新的（连放几次不会是同一声）
    const seed = options.seed ?? (variation > 0 ? freshSeed() : undefined)
    let bytes: Uint8Array
    let stem: string
    try {
      // 渲染不带音量（和试听共用缓存：刚听过的那一版直接编码，不用再渲一遍），音量在编码时乘
      bytes = renderToWav(await renderSfx(entry.item.preset, { seed, variation }, true), volume)
      stem = stemOf(entry, volume, variation, seed)
    } catch (error) {
      return {
        ok: false,
        message: uiFail('sfx', `音效「${entry.name}」离线渲染失败，放不到时间线上`, error, {
          sfxId: entry.id,
          volume,
          variation
        })
      }
    }
    const written = await window.desktop.writeGeneratedAudio(stem, bytes)
    if (!written.ok || !written.path) {
      return { ok: false, message: `音效落盘失败：${written.message}` }
    }
    path = written.path
    reused = Boolean(written.reused)
  }

  const raw = await window.desktop.importMediaPaths([path], fps)
  /**
   * `completeAssets` 不能省：`importMediaPaths` 只做基础探测，时长要补齐了才能算出片段长度。
   * 漏掉这一步的表现是「片段放上去了但宽度是 0」，在时间线上等于看不见。
   *
   * 标上 `synthesized: 'sfx'`：分轨靠它认出「这是音效」（`inferAudioRole`），
   * 机剪也靠它拒绝去剪一条音效里的「气口」。
   */
  const assets = (await completeAssets(raw.assets, fps)).map((item) => ({ ...item, synthesized: 'sfx' as const }))
  const asset = assets[0]
  if (!asset) {
    return {
      ok: false,
      message: `音效已落盘但导入素材失败：${raw.errors[0] ?? path}`
    }
  }
  useEditor.getState().addAssets(assets)

  const durationFrames = Math.max(1, asset.durationFrames || Math.round((asset.durationSec ?? 0) * fps))
  const trackId = usableSfxTrack(options.trackId?.trim() ?? '', startFrame, durationFrames, options.timelineId) ||
    resolveSfxTrack(startFrame, durationFrames, options.timelineId)
  if (!trackId) {
    return { ok: false, message: '没有可用的音频轨，也没能新建一条', assetId: asset.id }
  }
  /**
   * 落轨前记下已有片段，落完 diff 出新片段拿**实际**落点。
   *
   * 旧实现直接把请求的 `startFrame` 当结果返回，而 `addAssetToTrack` 会在落点被占时
   * 静默把片段挪走（`resolveUnoccupiedStart`，它从不报错）。于是调用方和 AI 都以为
   * 音效落在了自己要的位置，实际上被推到了别处 —— 这正是「音效全跑到片尾」
   * 却没有任何报错的原因。
   */
  const before = new Set(
    getTimeline(useEditor.getState().project, options.timelineId).clips.map((clip) => clip.id)
  )
  useEditor.getState().addAssetToTrack(asset.id, trackId, startFrame, options.timelineId)
  const created = getTimeline(useEditor.getState().project, options.timelineId).clips.find(
    (clip) => !before.has(clip.id)
  )
  const landedFrame = created?.startFrame ?? startFrame
  const moved = landedFrame !== startFrame
  uiAction('sfx', '音效已放到时间线', {
    name: entry.name,
    kind: entry.kind,
    trackId,
    请求起点帧: startFrame,
    实际起点帧: landedFrame,
    被避让挪动: moved || undefined,
    时长秒: Number((asset.durationSec ?? 0).toFixed(2)),
    复用已有文件: reused || undefined
  })
  return {
    ok: true,
    // 被挪走了必须说出来，否则调用方会按请求值去对齐后续的字幕/包装
    message: moved
      ? `已放入音效「${entry.name}」，但第 ${startFrame} 帧那里被占用，实际落在第 ${landedFrame} 帧`
      : `已放入音效「${entry.name}」`,
    assetId: asset.id,
    trackId,
    startFrame: landedFrame,
    requestedFrame: startFrame,
    moved,
    durationSec: asset.durationSec,
    clipId: created?.id,
    path
  }
}

/**
 * 按 id 找一条音效：内置 → 我的音效 → 文件型（AI 生成 / SoundFont 渲染）。
 *
 * 拖拽时 dataTransfer 里只能放字符串，所以拖的是 id；落下时要在这里还原成完整的 entry。
 * 三边 id 不会撞：我的音效是 `usfx-` 前缀，文件型是 `csfx-` 前缀。
 */
export function findSfxEntry(id: string): SfxEntry | null {
  // 无版权音效（`free:<rel>`）：从渲染层缓存同步取，音效窗口的「无版权音效」页打开时已经读过清单
  if (id.startsWith(FREE_SFX_PREFIX)) return freeSfxEntry(id)
  const builtin = SFX_ASSETS.find((item) => item.id === id)
  if (builtin) return { kind: 'synth', id: builtin.id, name: builtin.name, item: builtin }
  const mine = useSfxPresets.getState().presets.find((preset) => preset.id === id)
  if (mine) {
    const item = presetItem(mine, false)
    return { kind: 'synth', id: item.id, name: item.name, item }
  }
  const custom = useSfx.getState().items.find((item) => item.id === id)
  if (custom) return { kind: 'file', id: custom.id, name: custom.name, item: custom }
  return null
}
