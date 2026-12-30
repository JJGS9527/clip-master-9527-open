/**
 * 动效 / 贴纸自带的声音。
 *
 * 动效文档（MotionDoc）顶层可以声明 `sounds: [{ at, sfx, gain, pan, pitch, align }]`。
 * 这里盯着工程：时间线上用到了这种动效 / 贴纸的片段，就按**这条片段的长度**把音效合成一段 wav
 * （自研音效引擎，和 MG 场景同一套 renderSceneSound：at 是重音点、同一音效连用自动变体、总线限幅），
 * 写进工程缓存，挂到片段上（clip.sound）。之后预览引擎和导出把它当普通音频混进去 ——
 * 声音跟着片段移动 / 复制 / 删除 / 撤销，不用另放一条音效片段去对齐。
 *
 * ## 为什么在这里订阅，而不是在「放上时间线」的地方配
 *
 * 放动效的入口有七八个（面板拖 / 双击、时间线拖放、AI 的 add_motion / add_sticker、粘贴、复制、分割…），
 * 还有「片段被拉长 / 缩短」（出场的声音按距结尾算，要重新合成）、「文档后来改了声音」、「自制资产晚于工程装载」。
 * 挨个入口去配迟早漏一个；盯着结果（片段声明了什么、挂着的是不是对应这一版）只有一处。
 *
 * ## 挂上去不进撤销历史、不把干净的工程弄脏
 *
 * 挂上去的是「由片段推导出来的缓存」，和预览代理路径回写是同一类东西：setState 前先 skipNextHistory()，
 * 否则每挂一次都算一步「编辑」，还会清掉重做栈 —— 撤销回去它又自动挂回来，又压一步，Ctrl+Z 就退不回去了。
 * 撤销回到还没挂声音的那一步时，这里会再挂一次（文件按内容命名，写过的直接复用，不重新合成），不碰历史。
 * 工程本来是干净的（刚打开、缓存被清过要重新合成）就连脏标记也跳过；本来就有未保存修改时照常走，
 * 不然「把基准挪到现在」会把用户那些还没存的改动一起当成已保存。
 *
 * ## sound.path 为空的几种标记（都不再自动配）
 *
 * - 没有 key：用户在属性面板里关掉了；
 * - key = 'detached'：分离成了音效轨上的一条音效片段（它的 detachedFromClipId 指回这条动效）；
 * - key = '<指纹>:failed'：这一版没合成出来（音效 id 全写错了之类）。声明 / 长度 / 音效变了指纹就变，会再试。
 */
import { motionAssetById, stickerAssetById, type MotionSoundCue } from '@kb/preview-engine'
import { clipDurationFrames, compoundAssetOfTimeline, getTimeline, mapTimeline, type Clip, type Project } from '@kb/project-schema'
import type { MgSoundCue } from '../../../shared/mgScene'
import { toolEditor as useEditor } from '../store'
import { completeAssets } from './completeAsset'
import { historyGroup, skipNextHistory } from './history'
import { renderSceneSound, resolveSfx, type SceneSoundReport } from './mgSound'
import { channelFilesReady, currentSfxChannel, ensureChannelFiles, onSfxChannelChange } from './sfxChannel'
import { skipNextDirty } from './projectDirtyFlag'
import { useProjectFile } from './projectFile'
import { SFX_ENGINE_VERSION, presetFingerprint } from './sfx/engine'
import { hashString } from './sfx/rng'
import { uiAction, uiWarn } from './uiLog'

type ClipSound = NonNullable<Clip['sound']>

/** 分离成音效片段后的标记 */
export const SOUND_DETACHED = 'detached'
const FAILED_SUFFIX = ':failed'

/** 这段声音是不是这里按声明自动配的（motionSoundKey 的格式：ms<引擎版本>-<指纹>，失败的再带 :failed） */
const isWatcherKey = (key: string): boolean => /^ms\d+-/.test(key)

/** 片段对应的动效 / 贴纸定义里声明的音效点（没有 = undefined） */
export function clipSoundCues(clip: Pick<Clip, 'motion' | 'sticker'>): MotionSoundCue[] | undefined {
  const cues = clip.motion ? motionAssetById(clip.motion.id)?.sounds : clip.sticker ? stickerAssetById(clip.sticker.id)?.sounds : undefined
  return cues && cues.length ? cues : undefined
}

/** 片段自带声音现在是什么状态（属性面板显示用） */
export type ClipSoundState = 'none' | 'pending' | 'on' | 'off' | 'detached' | 'failed'

export function clipSoundState(clip: Clip): ClipSoundState {
  if (!clipSoundCues(clip)) return 'none'
  const sound = clip.sound
  if (!sound) return 'pending'
  if (sound.path) return 'on'
  if (sound.key === SOUND_DETACHED) return 'detached'
  if (sound.key?.endsWith(FAILED_SUFFIX)) return 'failed'
  return 'off'
}

/**
 * 声明 + 片段长度 + 帧率 + 引擎版本 + **每个音效实际找到的是哪一条**（内置 / 我的音效的预设指纹、文件型的路径）。
 * 这些都没变，挂着的那段声音就是对的；用户改了被引用的「我的音效」、后来才装上某个音效，指纹都会变，自动重合成。
 */
export function motionSoundKey(cues: MotionSoundCue[], lengthFrames: number, fps: number): string {
  const resolved = cues.map((cue) => {
    const hit = resolveSfx(cue.sfx)
    if (!hit) return '-'
    return hit.entry.kind === 'file' ? `f:${hit.entry.item.path}` : `s:${hit.entry.id}:${presetFingerprint(hit.entry.item.preset)}`
  })
  return `ms${SFX_ENGINE_VERSION}-${hashString(JSON.stringify({ c: cues, r: resolved, n: lengthFrames, f: fps })).toString(36)}`
}

/** 声明 → MG 场景那套音效点（负数 at = 距结尾；超出片段的丢掉） */
export function motionCuesToSceneCues(cues: MotionSoundCue[], durationSec: number): MgSoundCue[] {
  return cues
    .map((cue) => ({
      id: cue.sfx,
      at: Math.round((cue.at < 0 ? Math.max(0, durationSec + cue.at) : cue.at) * 1000) / 1000,
      gain: cue.gain,
      pan: cue.pan,
      pitch: cue.pitch,
      align: cue.align,
      timed: true
    }))
    .filter((cue) => cue.at < durationSec)
}

export type MotionSoundRender = { sound: ClipSound | null; report: SceneSoundReport | null; message?: string }

/** 按片段长度合成、落盘。没有能响的（音效 id 全都找不到）返回 sound = null，报告里写着为什么 */
export async function renderMotionSound(cues: MotionSoundCue[], lengthFrames: number, fps: number): Promise<MotionSoundRender> {
  const durationSec = Math.max(1, lengthFrames) / Math.max(1, fps)
  const key = motionSoundKey(cues, lengthFrames, fps)
  const sceneCues = motionCuesToSceneCues(cues, durationSec)
  if (!sceneCues.length) return { sound: null, report: null, message: '音效点都在片段结束之后' }
  const { wav, report } = await renderSceneSound({ cues: sceneCues, music: null }, durationSec)
  if (!wav) return { sound: null, report, message: report.问题?.join('；') || '没有能响的音效' }
  const written = await window.desktop.writeGeneratedAudio(key, wav, 'sfxRender')
  if (!written.ok || !written.path) return { sound: null, report, message: `声音落盘失败：${written.message}` }
  return { sound: { path: written.path, durationSec: Math.round(durationSec * 1000) / 1000, key }, report }
}

// ── 盯着工程 ────────────────────────────────────────────────────────────

type Need = { clipId: string; timelineId: string; key: string; cues: MotionSoundCue[]; lengthFrames: number; fps: number; name: string }

/** 工程里需要（重新）配声音的片段；声明被删掉的片段顺带列出来（要把旧声音摘掉） */
function scan(project: Project): { needs: Need[]; stale: Array<{ clipId: string; timelineId: string }> } {
  const needs: Need[] = []
  const stale: Array<{ clipId: string; timelineId: string }> = []
  for (const timeline of project.timelines) {
    for (const clip of timeline.clips) {
      if (!clip.motion && !clip.sticker) continue
      const sound = clip.sound
      const failed = Boolean(sound && !sound.path && sound.key?.endsWith(FAILED_SUFFIX))
      if (sound && !sound.path && !failed) continue // 用户关掉了 / 分离出去了
      const cues = clipSoundCues(clip)
      if (!cues) {
        // 文档后来删掉了声音：摘掉自动配的那段（定义还没装载进来的不动，等装载完再看）。
        // 只摘这里自己配的（key 是 motionSoundKey 的 ms 指纹）：AI 工具按参数合成后挂上去的声音
        // （比如同词快切片头，key 是 matchcut-…）不归这里管，摘了就再也配不回来了
        const known = clip.motion ? motionAssetById(clip.motion.id) : stickerAssetById(clip.sticker?.id ?? '')
        if (sound?.key && known && isWatcherKey(sound.key)) stale.push({ clipId: clip.id, timelineId: timeline.id })
        continue
      }
      const lengthFrames = clipDurationFrames(clip)
      if (lengthFrames <= 0) continue
      const key = motionSoundKey(cues, lengthFrames, project.fps)
      if (sound?.key === key || (failed && sound?.key === `${key}${FAILED_SUFFIX}`)) continue
      const name = project.assets.find((asset) => asset.id === clip.assetId)?.name ?? '动效'
      needs.push({ clipId: clip.id, timelineId: timeline.id, key, cues, lengthFrames, fps: project.fps, name })
    }
  }
  return { needs, stale }
}

/**
 * 复合片段的子时间线里挂上 / 摘掉了声音：宿主素材和宿主片段的 hasAudio 跟着改（预览和导出只在宿主 hasAudio 时才进去收声音）。
 * 只改 hasAudio 这一项：完整的 syncCompoundAsset 还会按子时间线长度收宿主片段，那是退出复合片段时才做的事。
 */
function syncCompoundAudio(project: Project, timelineId: string): Project {
  const child = project.timelines.find((item) => item.id === timelineId)
  if (!child?.isCompound) return project
  const asset = compoundAssetOfTimeline(project, timelineId)
  if (!asset || asset.compoundRole === 'effect') return project
  const hasAudio = child.clips.some((clip) => clip.hasAudio || Boolean(clip.sound?.path))
  if (asset.hasAudio === hasAudio) return project
  return {
    ...project,
    assets: project.assets.map((item) => (item.id === asset.id ? { ...item, hasAudio } : item)),
    timelines: project.timelines.map((timeline) =>
      timeline.clips.some((clip) => clip.assetId === asset.id && clip.hasAudio !== hasAudio)
        ? { ...timeline, clips: timeline.clips.map((clip) => (clip.assetId === asset.id ? { ...clip, hasAudio } : clip)) }
        : timeline
    )
  }
}

/** 静默改一条片段（不进撤销历史；工程干净时也不标脏）。只在片段还在、而且 apply 同意改的时候改；没改就不碰 store */
function patchClipQuietly(timelineId: string, clipId: string, apply: (clip: Clip) => Clip | null): boolean {
  const current = useEditor.getState().project
  const clip = current.timelines.find((item) => item.id === timelineId)?.clips.find((item) => item.id === clipId)
  if (!clip) return false
  const next = apply(clip)
  if (!next || next === clip) return false
  const project = syncCompoundAudio(
    mapTimeline(current, timelineId, (item) => ({ ...item, clips: item.clips.map((entry) => (entry.id === clipId ? next : entry)) })),
    timelineId
  )
  skipNextHistory()
  if (!useProjectFile.getState().dirty) skipNextDirty()
  useEditor.setState({ project })
  return true
}

let installed = false
let timer: ReturnType<typeof setTimeout> | null = null
let running = false
let rerun = false
/** 最近一次合成的报告（按片段）：AI 工具回话、属性面板说明失败原因用 */
const reports = new Map<string, { report: SceneSoundReport | null; message?: string }>()

export function motionSoundReport(clipId: string): { report: SceneSoundReport | null; message?: string } | undefined {
  return reports.get(clipId)
}

async function work(): Promise<void> {
  if (running) {
    rerun = true
    return
  }
  running = true
  try {
    do {
      rerun = false
      // 音效渠道的清单还没读好时先等它（不然音效都算「找不到」、片段被标成没合成出来）；读好了指纹自然对上新渠道的文件
      const channel = currentSfxChannel()
      if (!channelFilesReady(channel)) await ensureChannelFiles(channel)
      const { project } = useEditor.getState()
      const { needs, stale } = scan(project)
      for (const item of stale) patchClipQuietly(item.timelineId, item.clipId, (clip) => (clip.sound?.key ? { ...clip, sound: undefined } : null))
      for (const need of needs) {
        let result: MotionSoundRender
        try {
          result = await renderMotionSound(need.cues, need.lengthFrames, need.fps)
        } catch (error) {
          result = { sound: null, report: null, message: `合成出错：${error instanceof Error ? error.message : String(error)}` }
        }
        reports.set(need.clipId, { report: result.report, message: result.message })
        // 合成期间片段可能又被改了：长度 / 声明变了（指纹对不上）、用户关掉了，就不挂这一版，下一轮按新的来
        const stillWanted = (clip: Clip): boolean => {
          if (clip.sound && !clip.sound.path && !clip.sound.key?.endsWith(FAILED_SUFFIX)) return false
          const cues = clipSoundCues(clip)
          return Boolean(cues && motionSoundKey(cues, clipDurationFrames(clip), useEditor.getState().project.fps) === need.key)
        }
        const sound = result.sound
        if (!sound) {
          uiWarn('motionSound', '动效声明了声音，但一个都没合成出来', { 动效: need.name, clipId: need.clipId, 原因: result.message })
          // 记在片段上：面板能显示「没合成出来」给重试，也不会每次工程一变就再白合成一遍
          patchClipQuietly(need.timelineId, need.clipId, (clip) => (stillWanted(clip) ? { ...clip, sound: { path: '', durationSec: 0, key: `${need.key}${FAILED_SUFFIX}` } } : null))
          continue
        }
        const attached = patchClipQuietly(need.timelineId, need.clipId, (clip) => (stillWanted(clip) ? { ...clip, sound } : null))
        if (attached) {
          uiAction('motionSound', '动效的声音已挂到片段上', {
            动效: need.name,
            clipId: need.clipId,
            音效点: result.report?.音效点.map((cue) => `${cue.秒}s ${cue.音效}`),
            问题: result.report?.问题
          })
        }
      }
    } while (rerun)
  } finally {
    running = false
  }
}

function schedule(delay = 250): void {
  if (timer) clearTimeout(timer)
  timer = setTimeout(() => {
    timer = null
    void work()
  }, delay)
}

/**
 * 由 App 挂载时调一次：工程变了 / 自制资产重新装载了，就看一遍有没有要配声音的片段。
 * 拖动片段时每帧都在变，所以等停下来 250ms 再看。返回清理函数。
 */
export function installMotionSoundWatch(): () => void {
  if (installed) return () => undefined
  installed = true
  schedule(0)
  const unsubscribe = useEditor.subscribe((state, prev) => {
    if (state.project !== prev.project || state.customAssetsRev !== prev.customAssetsRev) schedule()
  })
  // 换了音效渠道 / 渠道清单重读了：motionSoundKey 里算的是实际找到的文件，指纹变了的片段会重新合成
  const offChannel = onSfxChannelChange(() => schedule())
  return () => {
    unsubscribe()
    offChannel()
    if (timer) clearTimeout(timer)
    timer = null
    installed = false
  }
}

/** 等手上这一轮配完（自检 / AI 工具要马上读结果时用） */
export async function flushMotionSounds(): Promise<void> {
  if (timer) {
    clearTimeout(timer)
    timer = null
  }
  await work()
  while (running) await new Promise((resolve) => setTimeout(resolve, 50))
}

// ── 用户操作 ────────────────────────────────────────────────────────────

function findClip(clipId: string | null | undefined): { clip: Clip; timelineId: string } | null {
  if (!clipId) return null
  for (const timeline of useEditor.getState().project.timelines) {
    const clip = timeline.clips.find((item) => item.id === clipId)
    if (clip) return { clip, timelineId: timeline.id }
  }
  return null
}

/** 当前选中的是一条挂着自带声音的动效 / 贴纸片段 → 它的 id（Ctrl+U / 右键「分离音频」用） */
export function selectedClipWithSound(): string | null {
  const found = findClip(useEditor.getState().selectedClipId)
  return found && found.clip.sound?.path && !found.clip.hasAudio ? found.clip.id : null
}

/** 「分离音频」的统一出口：选中的是带自带声音的动效 → 分离成音效片段；否则走普通的分离音频 */
export function unlinkSelectedAudioOrSound(): void {
  const soundClipId = selectedClipWithSound()
  if (!soundClipId) {
    useEditor.getState().unlinkSelectedAudio()
    return
  }
  void detachClipSound(soundClipId).then((result) => useEditor.getState().setStatus(result.message))
}

/** 选中的动效（或从它分离出去的那条音效片段）→ 动效片段的 id；不是这种情况返回 null */
function detachedMotionOfSelection(): string | null {
  const found = findClip(useEditor.getState().selectedClipId)
  if (!found) return null
  const { clip } = found
  if ((clip.motion || clip.sticker) && clip.sound?.key === SOUND_DETACHED) return clip.id
  const source = findClip(clip.detachedFromClipId)
  if (source && (source.clip.motion || source.clip.sticker) && source.clip.sound?.key === SOUND_DETACHED && !clip.hasVideo) return source.clip.id
  return null
}

/** 「恢复音频」的统一出口：分离出去的动效声音 → 删掉那条音效片段、动效重新自带声音；否则走普通的恢复音频 */
export function relinkSelectedAudioOrSound(): void {
  const motionId = detachedMotionOfSelection()
  if (!motionId) {
    useEditor.getState().relinkSelectedAudio()
    return
  }
  const result = restoreClipSound(motionId)
  useEditor.getState().setStatus(result.message)
}

/** 分离过的动效声音收回来（一步撤销）：音效轨上从它分离出去的片段删掉，动效重新自带声音 */
export function restoreClipSound(clipId: string): { ok: boolean; message: string } {
  const found = findClip(clipId)
  if (!found) return { ok: false, message: '找不到该片段' }
  const partners = getTimeline(useEditor.getState().project, found.timelineId).clips.filter(
    (clip) => clip.detachedFromClipId === clipId && !clip.hasVideo
  )
  historyGroup('恢复动效的声音', () => {
    for (const partner of partners) useEditor.getState().deleteClip(partner.id)
    useEditor.getState().patchClip(clipId, { sound: undefined }, found.timelineId)
  })
  schedule(0)
  return { ok: true, message: partners.length ? `已删掉分离出去的 ${partners.length} 条音效片段，动效重新自带声音` : '动效重新自带声音' }
}

/** 关掉 / 重新打开这条片段自带的声音（进撤销历史） */
export function setClipSoundEnabled(clipId: string, enabled: boolean): { ok: boolean; message: string } {
  const found = findClip(clipId)
  if (!found) return { ok: false, message: '找不到该片段' }
  if (!clipSoundCues(found.clip)) return { ok: false, message: '这个动效没有自带声音' }
  if (enabled && found.clip.sound?.key === SOUND_DETACHED) return restoreClipSound(clipId)
  // 打开 = 摘掉「不要」的标记（关掉 / 没合成出来），盯着工程的那一轮会重新挂上（文件还在就直接复用）
  useEditor.getState().patchClip(clipId, { sound: enabled ? undefined : { path: '', durationSec: 0 } }, found.timelineId)
  if (enabled) schedule(0)
  return { ok: true, message: enabled ? '已打开动效自带的声音' : '已关掉动效自带的声音' }
}

/**
 * 分离成单独的音效片段：把挂着的那段 wav 导入成素材、放到音效轨同一位置，片段自己不再发声。
 *
 * 和普通视频的「分离音频」一样：新片段的 detachedFromClipId 指回动效，移动 / 复制 / 分割时两边联动，
 * 「恢复音频」（Ctrl+Shift+U）能收回来；音量、音量曲线、声像 / 淡入淡出 / 修声跟着带过去，分离前后听起来一样。
 * 导入完之后的几步（放素材、建轨、落轨、裁长度、改标记）合成一步撤销。
 */
export async function detachClipSound(clipId: string): Promise<{ ok: boolean; message: string }> {
  const found = findClip(clipId)
  if (!found) return { ok: false, message: '找不到该片段' }
  const sound = found.clip.sound
  if (!sound?.path) return { ok: false, message: '这个片段没有自带的声音' }
  const fps = useEditor.getState().project.fps
  const raw = await window.desktop.importMediaPaths([sound.path], fps)
  const name = `${useEditor.getState().project.assets.find((asset) => asset.id === found.clip.assetId)?.name ?? '动效'}的声音`
  const assets = (await completeAssets(raw.assets, fps)).map((item) => ({ ...item, name, synthesized: 'sfx' as const }))
  const asset = assets[0]
  if (!asset) return { ok: false, message: `声音文件导入失败：${raw.errors[0] ?? sound.path}` }
  // await 期间片段可能被删 / 被改：按现在的样子来
  const now = findClip(clipId)
  if (!now || !now.clip.sound?.path) return { ok: false, message: '片段在导入期间被改了，没有分离' }
  const clip = now.clip
  const timelineId = now.timelineId
  let createdId: string | undefined
  let trackId = ''
  historyGroup('分离动效的声音', () => {
    const editor = useEditor.getState()
    editor.addAssets(assets)
    const length = Math.min(clipDurationFrames(clip), Math.max(1, Math.round((clip.sound?.durationSec ?? 0) * fps)))
    trackId = editor.ensureAudioTrack('sfx', clip.startFrame, clip.startFrame + length, timelineId)
    if (!trackId) return
    const before = new Set(getTimeline(useEditor.getState().project, timelineId).clips.map((item) => item.id))
    useEditor.getState().addAssetToTrack(asset.id, trackId, clip.startFrame, timelineId)
    const created = getTimeline(useEditor.getState().project, timelineId).clips.find((item) => !before.has(item.id))
    if (!created) return
    createdId = created.id
    if (clipDurationFrames(created) > length) useEditor.getState().trimClip(created.id, 'out', created.startFrame + length, timelineId)
    useEditor.getState().patchClip(
      created.id,
      {
        detachedFromClipId: clip.id,
        volume: clip.volume,
        volumeKeyframes: clip.volumeKeyframes,
        ...(clip.audio ? { audio: { ...clip.audio, speed: 1, pitch: 0 } } : {})
      },
      timelineId
    )
    useEditor.getState().patchClip(clip.id, { sound: { path: '', durationSec: 0, key: SOUND_DETACHED } }, timelineId)
  })
  if (!trackId) return { ok: false, message: '没有可用的音频轨' }
  if (!createdId) return { ok: false, message: '音效片段没放上去（那一段被占住了？）' }
  uiAction('motionSound', '动效的声音已分离成音效片段', { clipId, 音效片段: createdId, 轨道: trackId })
  return { ok: true, message: `已把「${name}」分离到音效轨（Ctrl+Shift+U 恢复）` }
}
