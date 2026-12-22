import { create } from 'zustand'
import { persistRead, persistWrite, storeAction, storeFail, storeNoop, trackedSet } from '../lib/storeLog'
import { randomMusicThumb } from '../lib/musicThumb'
import { grantMedia } from '../lib/mediaGrant'
import { generatedCategoryDef } from '../../../shared/storage'
import { localMusicFamily, YUE_DEFAULT_STEPS, type YueCot } from '../../../shared/yueMusic'
import {
  SFX_FAMILY_SPECS,
  clampSfxSeconds,
  sfxFamilyOfModel,
  sfxNameFromPrompt
} from '../../../shared/sfxAudio'
import { cloudMusicProblem, cloudMusicSpec, type CloudMusicRequest } from '../../../shared/cloudMusic'
import { parseChoiceKey } from '../../../shared/capabilities'
import { decodeAudioFile } from '../lib/sfx/client'
import { logSfxOrphan, useSfx } from './sfxStore'
import { useEditor } from '../store'
import { saveFileAsAsset } from '../lib/assetSave'

/** 和 AI 画布 / 对话窗口同一套三态：隐藏 / 浮窗 / 停靠成页签 */
export type MusicDockMode = 'hidden' | 'float' | 'docked'

/**
 * 面板第一行左侧的页面。
 *
 * 音效生成挂在这个窗口里而不是另开一个：它和音乐生成共用同一台本地引擎
 * （audio.cpp，主进程里是**串行队列**），放在一起用户才看得出「这两件事不能同时跑」。
 * roll = 钢琴卷帘：用 SoundFont 音色（内置自研 GM 音色 / 免费可商用音色库 / 导入的 sf2、sf3）写 MIDI 音乐，可以让 AI 对话编曲。
 * video2midi = 视频扒谱：把「音符往下落到键盘上」的钢琴卷帘视频逐帧识别成 MIDI，结果能直接打开到钢琴卷帘。
 */
export type MusicTab = 'generate' | 'player' | 'sfx' | 'roll' | 'video2midi'

const MUSIC_TABS: readonly MusicTab[] = ['generate', 'player', 'sfx', 'roll', 'video2midi']

/** 播放器左侧的两种预览：歌词滚动 / 黑胶唱片 */
export type MusicPreviewMode = 'lyrics' | 'vinyl'

/**
 * 播放顺序。
 * order  = 顺序播放，播到列表末尾就停
 * all    = 列表循环
 * one    = 单曲循环
 * shuffle= 随机播放
 */
export type MusicRepeatMode = 'order' | 'all' | 'one' | 'shuffle'

export type MusicRect = { x: number; y: number; width: number; height: number }

/** YuE2 的「规划」档位，透传给引擎的 cot 参数 */
export type MusicCot = YueCot

export type MusicTrack = {
  id: string
  /** 歌名。用户没填标题时从歌词首句凑一个，列表里总得有个能认的名字 */
  title: string
  /** 音频落盘路径。播放和入库都用它 */
  path: string
  durationSec: number
  /**
   * 16:9 封面图的**本地路径**（从多轨效果素材里随机挑的）。
   * 存路径而不是 url：kb-media 的 url 是渲染层现算的，存下来以后换协议就全失效了。
   */
  thumbPath: string
  lyrics: string
  style: string
  composer: string
  writer: string
  modelId: string
  cot: MusicCot
  steps: number
  seed: number
  /**
   * 当时**请求**的目标时长（秒），0 = 没限制。
   * 和上面的 durationSec（实际音频长度）是两回事 —— 只当上限时模型可能提前收尾，
   * 两个值对不上正是「为什么没到我要的长度」的答案。
   */
  targetSec: number
  exactDuration: boolean
  /**
   * 歌词对齐偏移（秒），每首歌各记一份。
   *
   * 正数 = 歌词整体延后（修「当前句超前音频」），负数 = 提前。
   * 裸歌词没有时间戳，排布只能按时长估算，估得再准也是估的 ——
   * 所以留一个手动微调，调好一次这首歌就记住了。
   */
  lyricOffsetSec: number
  /**
   * 强制对齐产出的带时间戳歌词（LRC 文本）。
   *
   * 有这个就是**真同步**，播放器会走 LRC 分支，不再按音节估算。
   * 原始 lyrics 保留不动 —— 对齐结果不满意可以丢掉重来。
   */
  lyricsLrc?: string
  /** 对齐后仍需按相邻唱词估算的行数。 */
  lyricEstimatedLines?: number
  createdAt: string
  /**
   * 已保存为资产（path 指向资产目录里的那份）。
   *
   * 生成出来的歌默认在**当前工程缓存**的「AI音乐」里，清缓存就没了；
   * 存成资产之后换工程、清缓存都还在。资产在软件里删不掉（从列表移除只是不显示）。
   */
  savedAsset?: boolean
  /** 这首歌是谁生成的：面板上点「生成」，还是 AI 对话里的配乐工具 */
  origin?: 'panel' | 'agent'
  /** 云端生成的厂商（minimax / qwen）；本地 YuE 为空 */
  providerId?: string
}

/** addGeneratedTrack 的入参：路径 + 歌词风格必填，其余按生成时知道多少填多少 */
export type GeneratedTrackInput = Pick<MusicTrack, 'path' | 'lyrics' | 'style'> &
  Partial<
    Pick<
      MusicTrack,
      | 'title'
      | 'durationSec'
      | 'modelId'
      | 'cot'
      | 'steps'
      | 'seed'
      | 'targetSec'
      | 'exactDuration'
      | 'composer'
      | 'writer'
      | 'origin'
      | 'providerId'
    >
  >

/** 生成页左右两列填的东西，整份存下来，关了面板再开还在 */
export type MusicForm = {
  title: string
  lyrics: string
  style: string
  composer: string
  writer: string
  modelId: string
  cot: MusicCot
  /** NAR 中点 ODE 步数，官方默认 32 */
  steps: number
  /** 0 = 随机 */
  seed: number
  /** 目标时长（秒）。0 = 不限制，模型自己决定 */
  durationSec: number
  /** true = 固定跑满这个时长；false = 只作为上限 */
  exactDuration: boolean
  /** 语义 CFG 强度，0 = 用引擎默认（cot=off 时是 1.01） */
  cfgScale: number
  temperature: number
  topP: number
  topK: number
  repetitionPenalty: number
  /** 高级采样区是否展开（纯界面状态，但值得记住） */
  advancedOpen: boolean
  /**
   * 用哪条路生成：本地 YuE2（audio.cpp），或云端（MiniMax music-3.0 / 2.6 / 翻唱、千问 Fun-Music）。
   * 两边的参数完全不同（云端没有规划 / 步数 / 时长），界面按它切换右列。
   */
  engine: 'local' | 'cloud'
  /** 云端模型：`providerId/modelId`（capabilities 的 choiceKey）。空 = 没选 */
  cloudKey: string
  /** 纯音乐（无人声）。只有 MiniMax music-3.0 / 2.6 支持 */
  instrumental: boolean
  /** 歌词留空时按风格描述自动写词（MiniMax music-3.0 / 2.6 的 lyrics_optimizer；Fun-Music 只给描述时本来就自动写） */
  autoLyrics: boolean
  /** 演唱者性别（只有 Fun-Music 认） */
  gender: 'male' | 'female'
  /** 翻唱的参考歌曲（只有 MiniMax music-cover 用） */
  referenceAudioPath: string
}

/** 音效生成页填的东西。整份记住 —— 调好一组参数之后通常要连着生成好几条 */
export type SfxForm = {
  /** 提示词。三个家族的文本编码器都是英文训练的，中文效果差很多 */
  prompt: string
  negativePrompt: string
  /** 模型 id（决定家族，进而决定认哪些参数） */
  modelId: string
  durationSec: number
  /** 扩散步数。家族不支持时界面会隐藏 */
  steps: number
  /** CFG 强度 */
  guidance: number
  /** 0 = 随机 */
  seed: number
  /** 视频条件输入（只有 ControlFoley 支持，按画面配音） */
  videoPath: string
}

type MusicState = {
  mode: MusicDockMode
  rect: MusicRect
  tab: MusicTab
  previewMode: MusicPreviewMode
  repeat: MusicRepeatMode
  form: MusicForm
  /** 生成中（引擎串行，同一时刻只有一首） */
  busy: boolean
  musicStartedAt: number
  localMusicBusy: boolean
  /** 生成页底部那行提示 */
  message: string
  tracks: MusicTrack[]
  currentId: string | null
  playing: boolean
  /** 播放进度（秒）。由 audio 的 timeupdate 推，约 4 次/秒 */
  currentTime: number
  /** 当前曲目的真实时长（元数据读出来的，比记录里的更准） */
  duration: number
  volume: number
  /** 正在对齐的曲目 id（对齐很慢，界面要能看出在跑） */
  aligningId: string | null
  /** 是否先分离人声再对齐。关掉更快但精度低 */
  alignSeparate: boolean
  sfxForm: SfxForm
  /** 音效生成中。和音乐的 busy 分开，但底层引擎是同一个串行队列 */
  sfxBusy: boolean
  sfxStartedAt: number
  /** 音效生成页底部那行提示 */
  sfxMessage: string

  openFloat: (rect: MusicRect) => void
  dock: () => void
  hide: () => void
  setRect: (rect: MusicRect) => void
  setTab: (tab: MusicTab) => void
  setPreviewMode: (previewMode: MusicPreviewMode) => void
  cycleRepeat: () => void
  setRepeat: (repeat: MusicRepeatMode) => void
  setForm: (patch: Partial<MusicForm>) => void
  /** 发起生成。成功后入曲库 + 入素材库，并自动选中 */
  generate: (defaultModelId?: string) => Promise<void>
  /** 「AI 写词」进行中 */
  lyricsBusy: boolean
  pendingLyrics: string
  /**
   * AI 写词（MiniMax 歌词生成）：按「风格」里的描述写一首完整歌词，替换当前歌词；
   * 歌名为空时顺手填上，风格为空时填上它给的风格标签。
   */
  writeLyrics: () => Promise<void>
  removeTrack: (id: string) => void
  /** 换一张封面（撞图了或者不喜欢当前这张） */
  rerollThumb: (id: string) => Promise<void>
  /**
   * 微调这首歌的歌词偏移。`delta` 为秒，正数让歌词更晚出现。
   * 传 null 归零。
   */
  nudgeLyricOffset: (id: string, delta: number | null) => void
  /** 跑一次强制对齐，拿到真时间戳歌词 */
  alignLyrics: (id: string) => Promise<void>
  /** 丢掉对齐结果，回到按音节估算 */
  clearAlignment: (id: string) => void
  setAlignSeparate: (alignSeparate: boolean) => void
  setSfxForm: (patch: Partial<SfxForm>) => void
  /**
   * 生成一条音效。成功后**直接进音效面板的「自定义音效」分类**（useSfx），
   * 不进工程素材库 —— 素材库应该只放真正用上的东西，音效是拖到时间线那一刻才入库的。
   */
  generateSfx: () => Promise<void>
  /** 选中并播放某首。不传 id = 播当前选中的 */
  play: (id?: string) => void
  pause: () => void
  toggle: () => void
  /** 只选中不播（列表单击） */
  select: (id: string) => void
  next: () => void
  prev: () => void
  seek: (sec: number) => void
  setVolume: (volume: number) => void
  /** 把某首歌加进素材库（生成时会自动做一次，这里是手动补） */
  addToAssets: (id: string) => Promise<void>
  /**
   * 把一首已经生成好的歌登记进曲库（AI 对话的配乐工具走这条）。
   *
   * 同一个文件只登记一次（按路径去重），返回登记好的那一条。
   * 正在播别的歌时不抢当前曲目 —— 否则歌词和进度会和正在响的声音对不上。
   */
  addGeneratedTrack: (input: GeneratedTrackInput) => Promise<MusicTrack>
  /** 保存为资产：复制到资产目录「AI音乐」，曲库和工程素材都改指向资产那份 */
  saveTrackAsAsset: (id: string) => Promise<{ ok: boolean; message: string }>
  /** 文件已经不在的曲目 id（缓存被清理了）。只在内存里，打开面板时查一次 */
  missing: Record<string, boolean>
  checkMissing: () => Promise<void>
}

const STORAGE_KEY = 'kb.music.v1'

function uid(prefix: string): string {
  return `${prefix}-${crypto.randomUUID().slice(0, 8)}`
}

const FORM_DEFAULT: MusicForm = {
  title: '',
  lyrics:
    '[Verse]\nSoft morning light is touching the window.\nI hear the city waking below.\n[Chorus]\nStay with the rhythm, let it carry us home.',
  style: 'English, indie pop, bright acoustic guitar, soft drums, warm lead vocal, polished demo mix',
  composer: '',
  writer: '',
  modelId: '',
  cot: 'off',
  // 官方默认 32（模型 generation-config 的 ode_steps）。原来写 8 是凭空调低的，
  // NAR 是整条链里最便宜的一段，为省这点时间换来细节变糊不值得
  steps: YUE_DEFAULT_STEPS,
  seed: 0,
  durationSec: 0,
  exactDuration: false,
  // 0 = 交给引擎默认值，不主动覆盖（cot=off 时引擎用 1.01）
  cfgScale: 0,
  temperature: 1,
  topP: 0.95,
  topK: 100,
  repetitionPenalty: 1.2,
  advancedOpen: false,
  engine: 'local',
  cloudKey: '',
  instrumental: false,
  autoLyrics: false,
  gender: 'female',
  referenceAudioPath: ''
}

const SFX_FORM_DEFAULT: SfxForm = {
  // 默认提示词就是文档里那个示例：一看就知道该怎么写（物体 + 动作 + 距离/材质）
  prompt: 'footsteps on gravel, close perspective, crisp natural stone texture',
  negativePrompt: '',
  modelId: '',
  durationSec: SFX_FAMILY_SPECS.stable_audio.defaultSeconds,
  steps: SFX_FAMILY_SPECS.stable_audio.steps.default,
  guidance: SFX_FAMILY_SPECS.stable_audio.guidance.default,
  seed: 0,
  videoPath: ''
}

type PersistShape = Pick<
  MusicState,
  | 'rect'
  | 'tab'
  | 'previewMode'
  | 'repeat'
  | 'form'
  | 'tracks'
  | 'currentId'
  | 'volume'
  | 'alignSeparate'
  | 'sfxForm'
>

function loadPersist(): Partial<PersistShape> | null {
  const parsed = persistRead<Partial<PersistShape> | null>('music', STORAGE_KEY, null)
  if (!parsed) return parsed
  /**
   * 老曲目没有时长相关字段（那时还不能控制时长）。
   * 不补默认值的话列表里的「详情」会渲染出 undefined。
   */
  const tracks = (Array.isArray(parsed.tracks) ? parsed.tracks : []).filter((item) =>
    item && typeof item.id === 'string' && item.id && typeof item.path === 'string' && item.path
  ).map((item) => ({
    ...item,
    title: String(item.title || '未命名'),
    style: String(item.style ?? ''),
    lyrics: String(item.lyrics ?? ''),
    composer: String(item.composer ?? ''),
    writer: String(item.writer ?? ''),
    modelId: String(item.modelId ?? ''),
    thumbPath: String(item.thumbPath ?? ''),
    durationSec: Number(item.durationSec) || 0,
    targetSec: Number(item.targetSec) || 0,
    exactDuration: Boolean(item.exactDuration),
    lyricOffsetSec: Number(item.lyricOffsetSec) || 0
  }))
  storeAction('music', 'load', {
    曲目数: tracks.length,
    缺封面: tracks.filter((item) => !item.thumbPath).length,
    tab: parsed.tab,
    repeat: parsed.repeat
  })
  return { ...parsed, tracks, currentId: tracks.some((t) => t.id === parsed.currentId) ? parsed.currentId : tracks[0]?.id ?? null }
}

function persist(state: MusicState): void {
  const body = JSON.stringify({
    rect: state.rect,
    tab: state.tab,
    previewMode: state.previewMode,
    repeat: state.repeat,
    // 表单整份记住：写了两百字歌词，关面板再开发现没了是最气人的
    form: state.form,
    tracks: state.tracks,
    currentId: state.currentId,
    volume: state.volume,
    alignSeparate: state.alignSeparate,
    // 音效表单也整份记住：调好一组参数通常要连着生成好几条
    sfxForm: state.sfxForm
  } satisfies PersistShape)
  persistWrite('music', STORAGE_KEY, body)
}

const saved = loadPersist()
// 换过缓存根目录时，旧的生成音频仍在曲库里，但不在本次启动的缓存目录中。
// 仅在用户播放已存档的面板产物时登记单个音频文件，不登记目录和工具传入的任意路径。
const generatedFolders = new Set([generatedCategoryDef('aiMusic').folder, generatedCategoryDef('pianoRoll').folder])
const savedPanelAudio = new Set(saved?.tracks?.filter((t) => {
  const parts = t.path.split(/[\\/]/)
  return t.origin === 'panel' && generatedFolders.has(parts[parts.length - 2])
    && !parts.includes('..') && /\.(wav|mp3|m4a|aac|flac|ogg)$/i.test(t.path)
}).map((t) => t.path))

/**
 * 全局唯一的 audio 元素。
 *
 * 放模块作用域而不是组件里：浮窗↔停靠切换、生成页↔播放器页切换都会卸载组件，
 * 挂在组件上的话每次切换都会断掉播放。用户正听着歌去看一眼参数，音乐不该停。
 */
let audioEl: HTMLAudioElement | null = null
/** 上一次随机到的封面，连续两首尽量不撞同一张 */
let lastThumb = ''

function mediaUrl(path: string): string {
  return window.desktop.toMediaUrl(path)
}

export const useMusic = create<MusicState>((rawSet, get) => {
  const set = trackedSet<MusicState>('music', rawSet, get)
  let playRequest = 0
  let missingRequest = 0

  /** 换曲时撤销旧的异步播放请求。旧元素排队的事件不能再改写新曲进度。 */
  const releaseAudio = (): void => {
    playRequest++
    const previous = audioEl
    audioEl = null
    if (!previous) return
    previous.pause()
    previous.removeAttribute('src')
    previous.load()
  }

  const insertTrack = (track: MusicTrack): void => {
    const keepPlaying = get().playing
    if (!keepPlaying) releaseAudio()
    set((state) => ({
      tracks: [track, ...state.tracks],
      ...(!keepPlaying ? { currentId: track.id, currentTime: 0, duration: track.durationSec } : {})
    }))
  }

  /** 拿到（必要时创建并接好事件的）audio 元素 */
  const audio = (): HTMLAudioElement => {
    if (audioEl) return audioEl
    const el = new Audio()
    el.preload = 'metadata'
    el.volume = get().volume
    el.addEventListener('timeupdate', () => {
      if (audioEl !== el) return
      // timeupdate 约 4 次/秒，直接进 store 足够歌词高亮和进度条用，
      // 不用 rAF —— 那会让整个面板一秒重渲染 60 次
      set({ currentTime: el.currentTime })
    })
    el.addEventListener('loadedmetadata', () => {
      if (audioEl !== el) return
      const duration = Number.isFinite(el.duration) ? el.duration : 0
      set({ duration })
      // 元数据里的时长比 ffprobe 记下来的更贴合实际解码结果，顺手校准列表显示
      const id = get().currentId
      if (id && duration > 0) {
        set((state) => ({
          tracks: state.tracks.map((item) =>
            item.id === id && Math.abs(item.durationSec - duration) > 0.5
              ? { ...item, durationSec: duration }
              : item
          )
        }))
      }
    })
    el.addEventListener('ended', () => {
      if (audioEl !== el || !get().playing) return
      const { repeat } = get()
      if (repeat === 'one') {
        el.currentTime = 0
        if (get().currentId) startPlay(get().currentId!)
        return
      }
      advance(1, repeat === 'shuffle')
    })
    el.addEventListener('error', () => {
      if (audioEl !== el) return
      // 最常见的原因是文件被清掉了（早期版本把歌落在 %TEMP%）
      const track = get().tracks.find((item) => item.id === get().currentId)
      storeFail('music', 'play', el.error ?? new Error('audio error'), { path: track?.path })
      set({ playing: false, message: track ? `播不出来，文件可能已被清理：${track.path}` : '音频加载失败' })
    })
    audioEl = el
    return el
  }

  /** 真正开始播某首 */
  const startPlay = (id: string): void => {
    const track = get().tracks.find((item) => item.id === id)
    if (!track) {
      storeNoop('music', 'play', '找不到这首歌', { id })
      return
    }
    if (get().missing[id]) {
      set({ message: `《${track.title}》的音频文件已缺失，请检查路径或重新生成` })
      return
    }
    const url = mediaUrl(track.path)
    const changed = id !== get().currentId
    if (changed || audioEl?.error || (audioEl?.hasAttribute('src') && audioEl.getAttribute('src') !== url)) releaseAudio()
    const el = audio()
    const request = ++playRequest
    set({ currentId: id, playing: true, ...(changed ? { currentTime: 0, duration: track.durationSec } : {}) })
    const play = async (): Promise<void> => {
      try {
        if (savedPanelAudio.has(track.path)) {
          await grantMedia([track.path])
          if (request !== playRequest) return
          savedPanelAudio.delete(track.path)
        }
        if (!el.hasAttribute('src')) {
          el.src = url
          if (get().currentTime > 0) el.currentTime = get().currentTime
        }
        await el.play()
        if (request !== playRequest) return
        storeAction('music', 'play', { title: track.title, 时长秒: Math.round(track.durationSec) })
      } catch (error) {
        if (request !== playRequest) return
        storeFail('music', 'play', error, { path: track.path })
        set({ playing: false, message: `无法播放《${track.title}》：${error instanceof Error ? error.message : '请检查音频文件'}` })
      }
    }
    void play()
    persist(get())
  }

  /**
   * 刚生成好的一首：入工程素材（标成配乐）+ 配封面 + 进曲库并选中。本地 YuE 和云端两条路共用。
   * 返回登记好的曲目，以及有没有成功进素材库（失败时歌还在，列表里能手动再加）。
   */
  const registerFresh = async (
    path: string,
    fields: Omit<MusicTrack, 'id' | 'path' | 'durationSec' | 'thumbPath' | 'createdAt' | 'lyricOffsetSec'>,
    reportedSec = 0
  ): Promise<{ track: MusicTrack; imported: boolean }> => {
    const fps = useEditor.getState().project.fps
    const imported = await window.desktop.importMediaPaths([path], fps)
    const asset = imported.assets[0]
    if (!asset) {
      storeFail('music', 'generate.import', new Error('导入素材失败'), {
        path,
        导入错误: imported.errors.slice(0, 3)
      })
    } else {
      // 标成配乐：落轨时按用途分到配乐轨（inferAudioRole），机剪也不会去剪它
      useEditor.getState().addAssets(imported.assets.map((item) => ({ ...item, synthesized: 'music' as const })))
    }
    const thumbPath = await randomMusicThumb(lastThumb)
    if (thumbPath) lastThumb = thumbPath
    const track: MusicTrack = {
      ...fields,
      id: uid('song'),
      path,
      // 素材探测出来的时长最准；导入失败时退回厂商报的
      durationSec: asset?.durationSec ?? reportedSec,
      thumbPath,
      lyricOffsetSec: 0,
      createdAt: new Date().toISOString()
    }
    // 新歌放最前面：生成完最想听的就是刚出来这首
    insertTrack(track)
    return { track, imported: Boolean(asset) }
  }

  /** 云端配乐（MiniMax / 千问 Fun-Music）。参数规则见 shared/cloudMusic.ts */
  const generateCloud = async (): Promise<void> => {
    const { form } = get()
    const { providerId, modelId } = parseChoiceKey(form.cloudKey)
    const spec = cloudMusicSpec(providerId, modelId)
    if (!spec) {
      storeNoop('music', 'generateCloud', '没选能用的云端模型', { cloudKey: form.cloudKey })
      set({
        message: form.cloudKey
          ? `「${form.cloudKey}」不能云端配乐，请在右边重选`
          : '先在右边选一个云端音乐模型（MiniMax 或千问 Fun-Music）'
      })
      return
    }
    const instrumental = spec.instrumental && form.instrumental
    const lyrics = instrumental ? '' : form.lyrics.trim()
    const prompt = form.style.trim()
    const request: CloudMusicRequest = {
      providerId,
      modelId,
      lyrics,
      prompt,
      instrumental,
      autoLyrics: spec.autoLyrics && form.autoLyrics,
      gender: spec.gender ? form.gender : undefined,
      referenceAudioPath: spec.needsReferenceAudio ? form.referenceAudioPath.trim() : undefined
    }
    const problem = cloudMusicProblem(spec, request)
    if (problem) {
      storeNoop('music', 'generateCloud', problem, { modelId })
      set({ message: problem })
      return
    }
    set({ busy: true, musicStartedAt: Date.now(), message: `云端生成中…（${modelId}，可切换页面等待）` })
    storeAction('music', 'generateCloud', {
      provider: providerId,
      modelId,
      纯音乐: instrumental,
      自动写词: request.autoLyrics,
      歌词字数: lyrics.length,
      描述字数: prompt.length,
      翻唱参考: request.referenceAudioPath || undefined
    })
    const startedAt = performance.now()
    try {
      const result = await window.desktop.generateCloudMusic(request)
      if (!result.ok || !result.path) {
        storeFail('music', 'generateCloud', new Error(result.message), { message: result.message, modelId })
        set({ message: result.message })
        return
      }
      // 自动写词 / Fun-Music 只给描述时，真正唱的词是厂商回的那份
      const sung = instrumental ? '' : result.lyrics?.trim() || lyrics
      const { track, imported } = await registerFresh(
        result.path,
        {
          title:
            form.title.trim() ||
            titleFromLyrics(sung, instrumental ? '纯音乐' : spec.needsReferenceAudio ? '翻唱' : 'AI 配乐'),
          lyrics: sung,
          style: prompt,
          composer: form.composer.trim(),
          writer: form.writer.trim(),
          modelId,
          providerId,
          cot: 'off',
          steps: 0,
          seed: 0,
          targetSec: 0,
          exactDuration: false,
          origin: 'panel'
        },
        result.durationSec ?? 0
      )
      storeAction('music', 'generateCloud.done', {
        title: track.title,
        时长秒: Math.round(track.durationSec),
        耗时ms: Math.round(performance.now() - startedAt),
        入素材库: imported
      })
      set({
        message: imported
          ? `已生成《${track.title}》并加入素材（${result.message}）`
          : `已生成《${track.title}》，但导入素材库失败（歌还在，可在列表里手动加入）`
      })
      persist(get())
    } catch (error) {
      storeFail('music', 'generateCloud', error, { modelId })
      set({ message: error instanceof Error ? error.message : '云端配乐异常' })
    } finally {
      set({ busy: false, musicStartedAt: 0 })
    }
  }

  /**
   * 往前/往后挪一首。
   * `random` 为真时随机挑一首（尽量不挑到当前这首）。
   */
  const advance = (step: number, random: boolean): void => {
    const { tracks, currentId, repeat, missing } = get()
    if (!tracks.length) {
      storeNoop('music', 'advance', '曲库是空的')
      return
    }
    const playable = tracks.filter((t) => !missing[t.id])
    if (!playable.length) {
      get().pause()
      set({ message: '列表中的音频文件均已失效，请检查文件路径' })
      return
    }
    if (random) {
      const pool = playable.filter((item) => item.id !== currentId)
      const pick = (pool.length ? pool : playable)[Math.floor(Math.random() * (pool.length || playable.length))]
      startPlay(pick.id)
      return
    }
    const index = tracks.findIndex((item) => item.id === currentId)
    let nextIndex = index < 0 ? 0 : index + step
    for (let i = 0; i < tracks.length; i++, nextIndex += step) {
      if (repeat === 'order' && (nextIndex < 0 || nextIndex >= tracks.length)) break
      const track = tracks[(nextIndex + tracks.length) % tracks.length]
      if (missing[track.id]) continue
      startPlay(track.id)
      return
    }
    get().pause()
  }

  return {
    mode: 'hidden',
    rect: saved?.rect ?? { x: 120, y: 96, width: 1180, height: 760 },
    // 存档里的页签不认识（别的版本写的）就回到生成页，不然页面映射表取不到内容、整块空白
    tab: saved?.tab && MUSIC_TABS.includes(saved.tab) ? saved.tab : 'generate',
    previewMode: saved?.previewMode ?? 'lyrics',
    repeat: saved?.repeat ?? 'all',
    form: { ...FORM_DEFAULT, ...(saved?.form ?? {}) },
    busy: false,
    musicStartedAt: 0,
    localMusicBusy: false,
    message: '',
    tracks: saved?.tracks ?? [],
    currentId: saved?.currentId ?? null,
    playing: false,
    currentTime: 0,
    duration: 0,
    volume: typeof saved?.volume === 'number' && Number.isFinite(saved.volume) ? Math.min(1, Math.max(0, saved.volume)) : 0.9,
    aligningId: null,
    alignSeparate: saved?.alignSeparate ?? true,
    // 老存档没有 sfxForm，逐字段合并而不是整体替换：以后加字段时老用户也能拿到默认值
    sfxForm: { ...SFX_FORM_DEFAULT, ...(saved?.sfxForm ?? {}) },
    sfxBusy: false,
    sfxStartedAt: 0,
    sfxMessage: '',

    openFloat: (rect) => {
      set({ mode: 'float', rect })
      persist(get())
    },
    dock: () => {
      set({ mode: 'docked' })
      persist(get())
    },
    hide: () => {
      if (get().playing) get().pause()
      set({ mode: 'hidden' })
      persist(get())
    },
    setRect: (rect) => {
      set({ rect })
      persist(get())
    },
    setTab: (tab) => {
      set({ tab })
      storeAction('music', 'setTab', { tab })
      persist(get())
    },
    setAlignSeparate: (alignSeparate) => {
      set({ alignSeparate })
      storeAction('music', 'setAlignSeparate', { alignSeparate })
      persist(get())
    },
    setSfxForm: (patch) => {
      set((state) => ({ sfxForm: { ...state.sfxForm, ...patch } }))
      persist(get())
    },
    generateSfx: async () => {
      const { sfxForm, sfxBusy, localMusicBusy } = get()
      const prompt = sfxForm.prompt.trim()
      if (!prompt) {
        storeNoop('music', 'generateSfx', '提示词是空的')
        set({ sfxMessage: '先写一句音效提示词（英文效果最好）' })
        return
      }
      if (sfxBusy) {
        storeNoop('music', 'generateSfx', '上一条还在生成中')
        return
      }
      /**
       * 音乐正在生成时不让排队。
       *
       * 引擎在主进程是串行队列，真排进去也只是干等 —— 而音乐一首要跑几分钟，
       * 界面上「生成中…」转十分钟没有任何进度，用户只会以为卡死了。
       * 宁可直接说清楚在等什么。
       */
      if (localMusicBusy) {
        storeNoop('music', 'generateSfx', '音乐正在生成，引擎被占用')
        set({ sfxMessage: '音乐正在生成中，等它跑完再生成音效（本地引擎同一时刻只能跑一个）' })
        return
      }
      const family = sfxFamilyOfModel(sfxForm.modelId)
      if (!family) {
        set({
          sfxMessage: sfxForm.modelId
            ? `「${sfxForm.modelId}」不是音效模型，请在上面重选`
            : '先选一个音效模型。没有可选项就点下面的「下载音效模型」'
        })
        return
      }
      const spec = SFX_FAMILY_SPECS[family]
      const seconds = clampSfxSeconds(spec, sfxForm.durationSec)
      set({ sfxBusy: true, sfxStartedAt: Date.now(), sfxMessage: `生成中…（${spec.label}，目标 ${seconds} 秒，首次加载模型较慢）` })
      storeAction('music', 'generateSfx', {
        提示词长度: prompt.length,
        family,
        modelId: sfxForm.modelId,
        时长秒: seconds,
        步数: spec.steps.supported ? sfxForm.steps : '(该模型不支持)',
        CFG: spec.guidance.supported ? sfxForm.guidance : '(该模型不支持)',
        seed: sfxForm.seed || '(随机)',
        视频条件: sfxForm.videoPath || undefined
      })
      const startedAt = performance.now()
      try {
        const result = await window.desktop.generateSfx({
          prompt,
          negativePrompt: spec.negativePrompt ? sfxForm.negativePrompt.trim() : undefined,
          modelId: sfxForm.modelId,
          durationSec: seconds,
          steps: spec.steps.supported ? sfxForm.steps : undefined,
          guidance: spec.guidance.supported ? sfxForm.guidance : undefined,
          seed: sfxForm.seed > 0 ? sfxForm.seed : undefined,
          videoPath: spec.video ? sfxForm.videoPath.trim() || undefined : undefined
        })
        if (!result.ok || !result.path) {
          storeFail('music', 'generateSfx', new Error(result.message), { message: result.message, family })
          set({ sfxMessage: result.message })
          return
        }
        /**
         * 时长靠解码 wav 现算，不走 `importMediaPaths`。
         *
         * 生成的音效**不进工程素材库** —— 素材库该只放真正用上的东西，
         * 而一次调参可能生成十几条废品。真正入库是拖到时间线那一刻（见 lib/sfxPlace.ts）。
         * 但列表里要显示时长，所以这里解码一次（结果会被 decodeAudioFile 缓存，
         * 后面画缩略图、试听都直接复用，不会重复解码）。
         */
        const buffer = await decodeAudioFile(result.path)
        if (!buffer) logSfxOrphan(result.path, '文件解码失败，时长记为 0')
        const entry = useSfx.getState().add({
          name: sfxNameFromPrompt(prompt),
          path: result.path,
          durationSec: buffer?.duration ?? 0,
          prompt,
          negativePrompt: spec.negativePrompt ? sfxForm.negativePrompt.trim() : '',
          modelId: sfxForm.modelId,
          family,
          seed: result.seed ?? sfxForm.seed,
          steps: spec.steps.supported ? sfxForm.steps : 0,
          guidance: spec.guidance.supported ? sfxForm.guidance : 0
        })
        storeAction('music', 'generateSfx.done', {
          name: entry.name,
          时长秒: Number(entry.durationSec.toFixed(2)),
          耗时ms: Math.round(performance.now() - startedAt)
        })
        set({
          sfxMessage: `已生成「${entry.name}」（${entry.durationSec.toFixed(2)}s），去「音效」窗口的「自定义音效」里试听或拖到时间线`
        })
      } catch (error) {
        storeFail('music', 'generateSfx', error, { family, modelId: sfxForm.modelId })
        set({ sfxMessage: error instanceof Error ? error.message : '音效生成异常' })
      } finally {
        set({ sfxBusy: false, sfxStartedAt: 0 })
      }
    },
    setPreviewMode: (previewMode) => {
      set({ previewMode })
      storeAction('music', 'setPreviewMode', { previewMode })
      persist(get())
    },
    setRepeat: (repeat) => {
      set({ repeat })
      storeAction('music', 'setRepeat', { repeat })
      persist(get())
    },
    cycleRepeat: () => {
      const order: MusicRepeatMode[] = ['order', 'all', 'one', 'shuffle']
      const next = order[(order.indexOf(get().repeat) + 1) % order.length]
      set({ repeat: next })
      storeAction('music', 'cycleRepeat', { repeat: next })
      persist(get())
    },
    setForm: (patch) => {
      set((state) => ({ form: { ...state.form, ...patch } }))
      persist(get())
    },

    lyricsBusy: false,
    pendingLyrics: '',
    writeLyrics: async () => {
      const { form, lyricsBusy } = get()
      if (lyricsBusy) {
        storeNoop('music', 'writeLyrics', '上一次还在写')
        return
      }
      set({ lyricsBusy: true, message: 'MiniMax 写词中…（一般十几秒）' })
      storeAction('music', 'writeLyrics', { 描述字数: form.style.trim().length, 有歌名: Boolean(form.title.trim()) })
      try {
        const result = await window.desktop.generateCloudLyrics({
          prompt: [form.title.trim() ? `歌名：${form.title.trim()}` : '', form.style.trim()].filter(Boolean).join('；'),
          title: form.title.trim() || undefined
        })
        if (!result.ok || !result.lyrics) {
          storeFail('music', 'writeLyrics', new Error(result.message), { message: result.message })
          set({ message: result.message })
          return
        }
        const current = get().form
        if (current.lyrics !== form.lyrics) {
          set({ pendingLyrics: result.lyrics, message: '写词期间你修改了歌词，已保留你的编辑。可以手动采用 AI 新词。' })
          return
        }
        get().setForm({
          lyrics: result.lyrics,
          title: current.title.trim() || result.title || current.title,
          // 用户写了风格就不动它；空着才用写词接口给的风格标签
          style: current.style.trim() || result.styleTags || current.style
        })
        set({
          pendingLyrics: '', message: `${result.message}${result.styleTags ? `，风格标签：${result.styleTags}` : ''}`
        })
      } catch (error) {
        storeFail('music', 'writeLyrics', error)
        set({ message: error instanceof Error ? error.message : 'AI 写词异常' })
      } finally {
        set({ lyricsBusy: false })
      }
    },

    generate: async (defaultModelId) => {
      const { form, busy } = get()
      if (get().lyricsBusy) {
        set({ message: '正在写词，完成后再生成歌曲' })
        return
      }
      if (busy) {
        storeNoop('music', 'generate', '上一首还在生成中')
        return
      }
      if (form.engine === 'cloud') {
        await generateCloud()
        return
      }
      if (get().sfxBusy) {
        set({ message: '音效正在生成，请等本地引擎空闲后再生成歌曲' })
        return
      }
      if (!form.style.trim()) {
        set({ message: '请填写乐器或风格' })
        return
      }
      const modelId = form.modelId.trim() || defaultModelId || ''
      const family = localMusicFamily(modelId)
      const instrumental = family === 'stable_audio'
      const lyrics = instrumental ? '' : form.lyrics.trim()
      const cot = family === 'yue2' ? form.cot : 'off'
      const exactDuration = family === 'yue2' && form.durationSec > 0 && form.exactDuration
      const steps = family === 'heartmula' ? undefined : form.steps
      if (!instrumental && !lyrics) {
        storeNoop('music', 'generate', '歌词是空的')
        set({ message: '先写点歌词' })
        return
      }
      set({
        busy: true,
        musicStartedAt: Date.now(),
        localMusicBusy: true,
        message: form.durationSec > 0
          ? `生成中…（目标 ${Math.round(form.durationSec)} 秒，首次加载模型较慢）`
          : '生成中…（时长由模型决定，首次加载模型较慢）'
      })
      storeAction('music', 'generate', {
        歌词字数: lyrics.length,
        style: form.style,
        modelId: modelId || '(默认)',
        cot,
        步数: steps,
        seed: form.seed || '(随机)',
        时长秒: form.durationSec || '(不限制)',
        固定时长: exactDuration
      })
      const startedAt = performance.now()
      try {
        const result = await window.desktop.generateMusic({
          // Stable Audio 只接收文字提示，不能把 style 当作 request-option 发送。
          lyrics: instrumental ? form.style.trim() : lyrics,
          style: instrumental ? undefined : form.style,
          cot,
          steps,
          // 0 表示交给引擎随机，不要把 0 当成一个固定 seed 传下去
          seed: form.seed > 0 ? form.seed : undefined,
          modelId: modelId || undefined,
          durationSec: form.durationSec,
          exactDuration,
          // 0 = 不覆盖引擎默认
          cfgScale: form.cfgScale > 0 ? form.cfgScale : undefined,
          temperature: form.temperature,
          topP: form.topP,
          topK: form.topK,
          repetitionPenalty: form.repetitionPenalty
        })
        if (!result.ok || !result.path) {
          // 引擎侧的具体原因在主进程 yue 日志里，这里记的是「界面看到的结论」
          storeFail('music', 'generate', new Error(result.message), { message: result.message })
          set({ message: result.message })
          return
        }
        const { track, imported } = await registerFresh(result.path, {
          title: form.title.trim() || titleFromLyrics(lyrics || form.style),
          lyrics,
          style: form.style.trim(),
          composer: form.composer.trim(),
          writer: instrumental ? '' : form.writer.trim(),
          modelId,
          cot,
          steps: steps ?? 0,
          seed: form.seed,
          targetSec: form.durationSec,
          exactDuration,
          origin: 'panel'
        })
        storeAction('music', 'generate.done', {
          title: track.title,
          时长秒: Math.round(track.durationSec),
          耗时ms: Math.round(performance.now() - startedAt),
          入素材库: imported
        })
        set({
          message: imported
            ? `已生成《${track.title}》并加入素材`
            : `已生成《${track.title}》，但导入素材库失败（歌还在，可在列表里手动加入）`
        })
        persist(get())
      } catch (error) {
        storeFail('music', 'generate', error, { steps, cot })
        set({ message: error instanceof Error ? error.message : '音乐生成异常' })
      } finally {
        set({ busy: false, musicStartedAt: 0, localMusicBusy: false })
      }
    },

    removeTrack: (id) => {
      const track = get().tracks.find((item) => item.id === id)
      if (!track) {
        storeNoop('music', 'removeTrack', '找不到这首歌', { id })
        return
      }
      // 正在播的被删掉就停下来，否则声音还在响但列表里已经没这一项了
      if (get().currentId === id) {
        releaseAudio()
        set({ playing: false, currentId: null, currentTime: 0, duration: 0 })
      }
      set((state) => ({ tracks: state.tracks.filter((item) => item.id !== id) }))
      storeAction('music', 'removeTrack', { title: track.title })
      persist(get())
    },

    rerollThumb: async (id) => {
      const track = get().tracks.find((item) => item.id === id)
      if (!track) {
        storeNoop('music', 'rerollThumb', '找不到这首歌', { id })
        return
      }
      const thumbPath = await randomMusicThumb(track.thumbPath)
      if (!thumbPath) {
        set({ message: '没找到 16:9 素材图，封面换不了' })
        return
      }
      lastThumb = thumbPath
      set((state) => ({
        tracks: state.tracks.map((item) => (item.id === id ? { ...item, thumbPath } : item))
      }))
      storeAction('music', 'rerollThumb', { title: track.title })
      persist(get())
    },

    nudgeLyricOffset: (id, delta) => {
      const track = get().tracks.find((item) => item.id === id)
      if (!track) {
        storeNoop('music', 'nudgeLyricOffset', '找不到这首歌', { id })
        return
      }
      // 夹在 ±30 秒：超出这个范围说明不是对齐问题，而是歌词和这首歌压根不匹配
      const next =
        delta === null ? 0 : Math.max(-30, Math.min(30, Number((track.lyricOffsetSec + delta).toFixed(2))))
      set((state) => ({
        tracks: state.tracks.map((item) => (item.id === id ? { ...item, lyricOffsetSec: next } : item))
      }))
      storeAction('music', 'nudgeLyricOffset', { title: track.title, 偏移秒: next })
      persist(get())
    },

    alignLyrics: async (id) => {
      const track = get().tracks.find((item) => item.id === id)
      if (!track) {
        storeNoop('music', 'alignLyrics', '找不到这首歌', { id })
        return
      }
      if (get().aligningId) {
        storeNoop('music', 'alignLyrics', '已经有一首在对齐中', { 正在对齐: get().aligningId })
        return
      }
      const separate = get().alignSeparate
      set({
        aligningId: id,
        message: separate
          ? '正在对齐歌词…（先分离人声，这一步比生成还慢）'
          : '正在对齐歌词…（未分离人声）'
      })
      storeAction('music', 'alignLyrics', { title: track.title, 分离人声: separate })
      const startedAt = performance.now()
      try {
        const result = await window.desktop.alignLyrics({
          audioPath: track.path,
          lyrics: track.lyrics,
          separate
        })
        if (!result.ok || !result.lrc) {
          storeFail('music', 'alignLyrics', new Error(result.message), {
            failedAt: result.failedAt,
            message: result.message
          })
          // 主进程返回的 message 已经自带「对齐失败：」前缀，这里不能再套一层
          set({ message: result.message })
          return
        }
        // 对齐成功就不需要手动偏移了，顺手归零，免得两套修正叠加
        const lyricEstimatedLines = result.detail ? Math.max(0, result.detail.linesTotal - result.detail.linesMatched) : 0
        set((state) => ({
          tracks: state.tracks.map((item) =>
            item.id === id ? { ...item, lyricsLrc: result.lrc, lyricEstimatedLines, lyricOffsetSec: 0 } : item
          ),
          message: result.message
        }))
        storeAction('music', 'alignLyrics.done', {
          title: track.title,
          ...result.detail,
          耗时ms: Math.round(performance.now() - startedAt)
        })
        persist(get())
      } catch (error) {
        storeFail('music', 'alignLyrics', error, { path: track.path })
        set({ message: error instanceof Error ? error.message : '歌词对齐异常' })
      } finally {
        set({ aligningId: null })
      }
    },

    clearAlignment: (id) => {
      const track = get().tracks.find((item) => item.id === id)
      if (!track?.lyricsLrc) {
        storeNoop('music', 'clearAlignment', '这首歌没有对齐结果', { id })
        return
      }
      set((state) => ({
        tracks: state.tracks.map((item) =>
          item.id === id ? { ...item, lyricsLrc: undefined, lyricEstimatedLines: undefined } : item
        ),
        message: '已丢掉对齐结果，回到按音节估算'
      }))
      storeAction('music', 'clearAlignment', { title: track.title })
      persist(get())
    },

    play: (id) => {
      const { currentId, tracks, missing } = get()
      const target = id ?? (currentId && !missing[currentId] ? currentId : tracks.find((t) => !missing[t.id])?.id)
      if (!target) {
        if (tracks.length) {
          set({ message: '列表中的音频文件均已失效，请检查文件路径' })
          return
        }
        storeNoop('music', 'play', '曲库是空的')
        return
      }
      startPlay(target)
    },
    pause: () => {
      playRequest++
      audioEl?.pause()
      set({ playing: false })
    },
    toggle: () => {
      if (get().playing) get().pause()
      else get().play()
    },
    select: (id) => {
      if (get().currentId === id) return
      const track = get().tracks.find((item) => item.id === id)
      if (!track) return
      releaseAudio()
      set({ currentId: id, playing: false, currentTime: 0, duration: track.durationSec })
      if (!get().missing[id] && !savedPanelAudio.has(track.path)) audio().src = mediaUrl(track.path)
      persist(get())
    },
    next: () => advance(1, get().repeat === 'shuffle'),
    prev: () => advance(-1, get().repeat === 'shuffle'),
    seek: (sec) => {
      const track = get().tracks.find((item) => item.id === get().currentId)
      if (!track || get().missing[track.id] || !Number.isFinite(sec)) return
      const el = audio()
      const max = Number.isFinite(el.duration) && el.duration > 0 ? el.duration : get().duration || track.durationSec
      const next = Math.max(0, Math.min(max || 0, sec))
      // 首次播放前也能点歌词定位；文件准备好后用最新位置起播。
      if (el.hasAttribute('src')) el.currentTime = next
      set({ currentTime: next })
    },
    setVolume: (volume) => {
      const next = Math.max(0, Math.min(1, volume))
      audio().volume = next
      set({ volume: next })
      persist(get())
    },

    addToAssets: async (id) => {
      const track = get().tracks.find((item) => item.id === id)
      if (!track) {
        storeNoop('music', 'addToAssets', '找不到这首歌', { id })
        return
      }
      // 工程里已经有这个文件就不再导一份（AI 配乐工具生成时已经入过库）
      if (useEditor.getState().project.assets.some((asset) => asset.path === track.path)) {
        set({ message: `《${track.title}》已经在素材里了` })
        return
      }
      try {
        const fps = useEditor.getState().project.fps
        const imported = await window.desktop.importMediaPaths([track.path], fps)
        if (!imported.assets.length) {
          storeFail('music', 'addToAssets', new Error('导入失败'), {
            path: track.path,
            导入错误: imported.errors.slice(0, 3)
          })
          set({ message: `加入素材失败：${imported.errors[0] ?? track.path}` })
          return
        }
        // 标成配乐：落轨时按用途分到配乐轨，机剪也不会去剪它
        useEditor.getState().addAssets(imported.assets.map((item) => ({ ...item, synthesized: 'music' as const })))
        storeAction('music', 'addToAssets', { title: track.title })
        set({ message: `《${track.title}》已加入素材` })
      } catch (error) {
        storeFail('music', 'addToAssets', error, { path: track.path })
        set({ message: error instanceof Error ? error.message : '加入素材失败' })
      }
    },

    addGeneratedTrack: async (input) => {
      const dup = get().tracks.find((item) => item.path === input.path)
      if (dup) {
        storeNoop('music', 'addGeneratedTrack', '这首歌已经在曲库里', { path: input.path })
        return dup
      }
      const thumbPath = await randomMusicThumb(lastThumb)
      if (thumbPath) lastThumb = thumbPath
      // await 期间可能被重复调用（工具重试），再查一次
      const again = get().tracks.find((item) => item.path === input.path)
      if (again) return again
      const lyrics = input.lyrics ?? ''
      const track: MusicTrack = {
        id: uid('song'),
        title: input.title?.trim() || titleFromLyrics(lyrics, input.origin === 'agent' ? 'AI 配乐' : undefined),
        path: input.path,
        durationSec: Number(input.durationSec) || 0,
        thumbPath,
        lyrics,
        style: (input.style ?? '').trim(),
        composer: input.composer?.trim() ?? '',
        writer: input.writer?.trim() ?? '',
        modelId: input.modelId?.trim() ?? '',
        cot: input.cot ?? 'off',
        steps: Number.isFinite(input.steps) ? (input.steps as number) : YUE_DEFAULT_STEPS,
        seed: Number.isFinite(input.seed) ? (input.seed as number) : 0,
        targetSec: Number(input.targetSec) || 0,
        exactDuration: Boolean(input.exactDuration),
        lyricOffsetSec: 0,
        createdAt: new Date().toISOString(),
        origin: input.origin ?? 'panel',
        ...(input.providerId ? { providerId: input.providerId } : {})
      }
      insertTrack(track)
      storeAction('music', 'addGeneratedTrack', {
        title: track.title,
        来源: track.origin,
        时长秒: Math.round(track.durationSec)
      })
      persist(get())
      return track
    },

    saveTrackAsAsset: async (id) => {
      const track = get().tracks.find((item) => item.id === id)
      if (!track) return { ok: false, message: '找不到这首歌' }
      if (track.savedAsset) return { ok: true, message: `《${track.title}》已经是资产了` }
      try {
        const result = await saveFileAsAsset(track.path, 'aiMusic', track.title)
        if (!result.ok) {
          set({ message: `保存为资产失败：${result.message}` })
          return { ok: false, message: result.message }
        }
        const wasCurrent = get().currentId === id
        set((state) => ({
          tracks: state.tracks.map((item) =>
            item.id === id ? { ...item, path: result.path, savedAsset: true } : item
          ),
          missing: { ...state.missing, [id]: false }
        }))
        // 正在播这首时 audio 的 src 还指着缓存那份，等下次切歌自然换过来；不打断播放
        if (wasCurrent && !get().playing) audio().src = mediaUrl(result.path)
        storeAction('music', 'saveTrackAsAsset', { title: track.title, 资产: result.path, 改引用素材: result.relinked })
        const message = `《${track.title}》已保存为资产${result.relinked ? `（工程里 ${result.relinked} 个素材改用资产那份）` : ''}`
        set({ message })
        persist(get())
        return { ok: true, message }
      } catch (error) {
        storeFail('music', 'saveTrackAsAsset', error, { path: track.path })
        const message = error instanceof Error ? error.message : '保存为资产失败'
        set({ message })
        return { ok: false, message }
      }
    },

    missing: {},
    checkMissing: async () => {
      const request = ++missingRequest
      const tracks = get().tracks
      if (!tracks.length) {
        set({ missing: {} })
        return
      }
      try {
        const exists = await window.desktop.storageExists(tracks.map((item) => item.path))
        if (request !== missingRequest) return
        const paths = new Map(get().tracks.map((item) => [item.id, item.path]))
        const missing: Record<string, boolean> = {}
        tracks.forEach((item, index) => {
          if (!exists[index] && paths.get(item.id) === item.path) missing[item.id] = true
        })
        set({ missing })
        const count = Object.keys(missing).length
        if (count) storeAction('music', 'checkMissing', { 文件已不在: count })
      } catch {
        // 查不到就当都在：宁可播放时报错，也不要把好好的歌标成失效
      }
    }
  }
})

/**
 * 歌词首句当歌名：结构标记（[Verse] 之类）不是名字。
 *
 * 纯器乐的「歌词」是一行行括号里的器乐描述（`(soft piano intro, gentle)`），
 * 拿它当歌名没有意义 —— 这种情况用 fallback（AI 配乐 + 时间）。
 */
function titleFromLyrics(lyrics: string, fallback?: string): string {
  const line = lyrics
    .split('\n')
    .map((item) => item.trim())
    .find((item) => item && !/^\[.*\]$/.test(item))
  const instrumental = !line || /^\(.*\)$/.test(line)
  if (instrumental && fallback) {
    const now = new Date()
    const hh = String(now.getHours()).padStart(2, '0')
    const mm = String(now.getMinutes()).padStart(2, '0')
    return `${fallback} ${hh}:${mm}`
  }
  if (!line) return '未命名歌曲'
  return line.length > 18 ? `${line.slice(0, 18)}…` : line
}
