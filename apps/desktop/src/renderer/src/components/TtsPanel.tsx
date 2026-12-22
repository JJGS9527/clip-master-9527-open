import { useVoiceProfile } from '../lib/voiceProfile'
import { QWEN_CUSTOM, RYAN_CODE } from '../../../shared/qwenCustomVoice'
import { getTimeline } from '@kb/project-schema'
import { useEffect, useMemo, useRef, useState, type ReactElement } from 'react'
import { TTS_ENGINES, ttsEngineById, type TtsRequest, type TtsVoice } from '../../../shared/tts'
import { effectiveTtsLanguage, TTS_LANGUAGES } from '../../../shared/ttsLanguage'
import type { VoiceEntry } from '../../../shared/voiceBank'
import type { CustomVoice } from '../../../shared/voiceLibrary'
import { completeAssets } from '../lib/completeAsset'
import { uiAction, uiFail, uiWarn } from '../lib/uiLog'
import { describeVoiceUsed, fitLanguage } from '../lib/voiceBank'
import { playheadOf, useEditor } from '../store'
import { useVoiceBank } from '../store/voiceBankStore'
import { useVoiceLibrary } from '../store/voiceLibraryStore'
import { planVoice, voiceScriptText, type VoiceTiming } from '../../../shared/voiceTiming'
import { TtsScriptEditor } from './TtsScriptEditor'
import { TtsVoiceBank } from './TtsVoiceBank'
import { TtsVoiceStudio } from './TtsVoiceStudio'

import { ExplainerSound } from './ExplainerSound'

type TtsPage = 'text' | 'bank' | 'tts' | 'clone' | 'voices' | 'explainer'

/** 「我的音色」→ 音色卡片。过期时间算成剩余天数，MiniMax 临时音色要在 7 天内用一次 */
function customVoiceCard(voice: CustomVoice): TtsVoice {
  const tags = ['我的音色', voice.mode === 'clone' ? '复刻' : '设计']
  if (voice.expiresAt && !voice.activated) {
    const days = Math.ceil((Date.parse(voice.expiresAt) - Date.now()) / 86_400_000)
    tags.push(days > 0 ? `${days} 天内要用一次` : '可能已过期')
  }
  return { id: voice.id, name: voice.name, tags }
}

/**
 * TTS 窗口：文本 / TTS / 音色克隆 三页。
 * - 文本页只放文本框，TTS 与克隆页都用这里的文本（克隆页另有目标文本框）。
 * - 引擎行格式跟字幕列表第一行一致：标签 + 小下拉 + 小按钮。
 * - 生成的音频导入素材页，并放到引擎行选的音频轨（可选"新建音频轨"）。
 */
export function TtsPanel(): ReactElement {
  const project = useEditor((s) => s.project)
  const addAssets = useEditor((s) => s.addAssets)
  const addAssetToTrack = useEditor((s) => s.addAssetToTrack)
  const setStatus = useEditor((s) => s.setStatus)

  const [page, setPage] = useState<TtsPage>('bank')
  const [plainText, setPlainText] = useState('')
  const [script, setScript] = useState('')
  const [timed, setTimed] = useState(false)
  const [report, setReport] = useState<VoiceTiming>()
  const [lastTimed, setLastTimed] = useState<{ assetId: string; timing: VoiceTiming }>()
  const { defaultCode } = useVoiceProfile()
  const useRyan = defaultCode === RYAN_CODE
  const [voiceChoice, setVoiceChoice] = useState<{code: string; speed: number}>()
  const [scriptError, setScriptError] = useState('')
  const [qcWarning, setQcWarning] = useState('')
  const text = timed ? script : plainText
  const [engineId, setEngineId] = useState('local')
  const [model, setModel] = useState('')
  const [voice, setVoice] = useState('')
  const [speed, setSpeed] = useState(1)
  const [trackId, setTrackId] = useState('__new__')
  const [busy, setBusy] = useState(false)
  // 音色克隆页
  const [refAssetId, setRefAssetId] = useState('')
  const [refText, setRefText] = useState('')
  const [cloneText, setCloneText] = useState('')
  const [voiceName, setVoiceName] = useState('')
  const [instruct, setInstruct] = useState('')
  const [emotion, setEmotion] = useState('')
  // 克隆页的高级设置
  const [language, setLanguage] = useState('')
  const [pitchShift, setPitchShift] = useState(0)
  const [energyScale, setEnergyScale] = useState(1)
  const [styleTag, setStyleTag] = useState('')
  const [audition, setAudition] = useState<HTMLAudioElement | null>(null)
  const [engineReady, setEngineReady] = useState<{ ready: boolean; message: string }>({ ready: true, message: '' })
  /** MiniMax 用 get_voice 拉到的全部音色（300+），只在点了「拉全部音色」之后有 */
  const [remoteVoices, setRemoteVoices] = useState<TtsVoice[]>([])
  const [remoteBusy, setRemoteBusy] = useState(false)
  /** 从「我的音色」页点「用这个音色」时，换引擎后要落到的模型 + 音色（换引擎的副作用会重置它们） */
  const pendingPick = useRef<{ engineId: string; model: string; voice: string } | null>(null)
  const customVoices = useVoiceLibrary((s) => s.voices)
  const markActivated = useVoiceLibrary((s) => s.markActivated)
  const noteVoiceUsed = useVoiceBank((s) => s.noteUsed)

  const engine = ttsEngineById(engineId)
  const fps = Math.max(1, project.fps)
  const timeline = getTimeline(project)
  const audioTracks = timeline.tracks.filter((track) => track.kind === 'audio')
  const audioAssets = useMemo(
    () => project.assets.filter((item) => item.hasAudio && (item.kind === 'audio' || item.kind === 'video')),
    [project.assets]
  )

  /**
   * 当前模型的音色表：本地按模型给（Kokoro 有真实音色表），云端给引擎级的；
   * 云端再在最前面拼上「我的音色」里这个引擎 + 模型能用的（千问只认同一个 target_model）。
   * voicesByModel 里显式给了空数组的模型（复刻专用模型）只列「我的音色」。
   */
  const effectiveVoices = useMemo(() => {
    if (!engine) return []
    const byModel = model ? engine.voicesByModel?.[model] : undefined
    const builtIn = byModel ? byModel : engine.voices
    const mine = useVoiceLibrary.getState().voicesFor(engine.id, model).map(customVoiceCard)
    const remote = engine.id === 'minimax' && !(byModel && byModel.length === 0) ? remoteVoices : []
    const seen = new Set<string>()
    return [...mine, ...builtIn, ...remote].filter((item) => {
      if (seen.has(item.id)) return false
      seen.add(item.id)
      return true
    })
    // customVoices 进依赖：创建 / 删除音色后列表要跟着变
  }, [engine, model, remoteVoices, customVoices])
  const modelOptions = useMemo(() => {
    if (!engine) return []
    if (engine.models?.length) return engine.models
    return engine.model ? [{ id: engine.model, name: engine.model }] : []
  }, [engine])
  const modelNote = (model ? engine?.modelNotes?.[model] : '') ?? ''
  /** 当前模型支持的能力（音色描述 / 情感），来自 model_specs */
  const supports = (model ? engine?.modelSupports?.[model] : undefined) ?? {}

  // 换引擎：带出默认模型 + 该模型的第一个音色，并问一下能不能用（缺 Key 直接提示）
  useEffect(() => {
    const next = ttsEngineById(engineId)
    if (!next) return
    const pick = pendingPick.current?.engineId === engineId ? pendingPick.current : null
    pendingPick.current = null
    const nextModel = pick?.model ?? (next.id === 'local' && useRyan ? QWEN_CUSTOM : next.model ?? '')
    setModel(nextModel)
    const list = next.voicesByModel?.[nextModel] ?? next.voices
    setVoice(pick?.voice ?? list[0]?.id ?? '')
    uiAction('tts', '切换引擎', { engineId, model: nextModel, 音色数: list.length })
    void window.desktop
      .ttsReady(engineId)
      .then((ready) => {
        if (!ready.ready) {
          uiWarn('tts', '引擎未就绪', { engineId, message: ready.message })
        }
        setEngineReady(ready)
      })
      .catch((error: unknown) => {
        // 探测失败时原来直接假定「可用」，用户点下去才在深处失败。
        // 保留这个乐观降级（否则探测一抖就用不了），但必须留痕。
        uiFail('tts', '引擎就绪探测失败，乐观按「可用」处理', error, { engineId })
        setEngineReady({ ready: true, message: '' })
      })
  }, [engineId, useRyan])

  const run = async (payload: {
    text: string
    referencePath?: string
    referenceText?: string
  }): Promise<void> => {
    if (busy) return
    const content = payload.text.trim()
    if (!content) {
      setStatus(payload.referencePath ? '克隆页的「要合成的文本」还没填' : '「文本」页还没有内容')
      setPage(payload.referencePath ? 'clone' : 'text')
      return
    }
    await synthesizeToTrack({
      engine: engineId,
      model,
      voice: voice || undefined,
      text: content,
      speed,
      referencePath: payload.referencePath,
      referenceText: payload.referenceText,
      voiceName: voiceName || undefined,
      /**
       * 判据是**模型声明支持**（modelSupports），不是引擎是本地还是云端。
       *
       * 原来这里多了一个 `engine?.kind === 'local' &&`，于是云引擎永远拿不到
       * 这两个字段 —— 而输入框的显示条件只看 `supports.design`，
       * 所以界面上框子在、填了也没用，一个字都传不出去。
       * MiMo 的 voicedesign 整个能力就靠这段描述，拿不到就只能报「请填音色描述」。
       */
      instruct: supports.design ? instruct.trim() || undefined : undefined,
      // 同上：按模型声明下发。`pitchShift` / `energyScale` / `styleTags`
      // 保持只对 local —— 那三个是 audio.cpp CLI 的参数，云端确实没有对应项
      emotion: supports.emotion ? emotion.trim() || undefined : undefined,
      language: language.trim() || undefined,
      // 音调各引擎通用（主进程：有参数的用参数，没有的 ffmpeg 变调）；energyScale / styleTags 是 audio.cpp CLI 的参数，只给本地
      pitchShift: pitchShift !== 0 ? pitchShift : undefined,
      energyScale: engine?.kind === 'local' && energyScale !== 1 ? energyScale : undefined,
      styleTags: engine?.kind === 'local' && styleTag.trim() ? [styleTag.trim()] : undefined
    })
  }

  /**
   * 合成 → 导入素材 → 落轨。TTS 页、克隆页、音色页都走这一条。
   * entry 是音色页选中的那条音色（记进「最近用过」，状态栏写明用了哪个音色）。
   */
  const synthesizeToTrack = async (incoming: TtsRequest, from?: { entry?: VoiceEntry; note?: string }): Promise<void> => {
    if (busy) return
    // 克隆页另填了独立台词时，沿用普通配音。语种判断只看要读的字。
    const parsed = timed && !(page === 'clone' && cloneText.trim()) ? planVoice(script) : null
    if (parsed && !parsed.ok) {
      setPage('text')
      setStatus(parsed.message)
      return
    }
    const anchor = parsed ? { at: playheadOf(useEditor.getState()), id: timeline.id } : null
    if (parsed) {
      setScriptError('')
      setQcWarning('')
      setReport(undefined)
    }
    setBusy(true)
    const fitted = await fitLanguage({
      ...incoming, text: parsed ? voiceScriptText(parsed.plan) : incoming.text,
      language: incoming.language || language.trim() || undefined
    })
    const request = fitted.request
    if (fitted.note) setStatus(fitted.note)
    if (fitted.error) {
      setStatus(fitted.error)
      setBusy(false)
      return
    }
    // 界面侧的入参记一条：主进程 tts 日志会接着记请求全貌与落盘结果
    uiAction('tts', '发起合成', {
      engineId: request.engine,
      model: request.model,
      voice: request.voice,
      音色编号: from?.entry?.code,
      文本长度: request.text.length,
      speed: request.speed,
      pitch: request.pitchShift,
      有参考音频: Boolean(request.referencePath),
      trackId
    })
    try {
      const result = await window.desktop.ttsGenerate(parsed ? { ...request, text: script, timed: true } : request)
      if (parsed && !result.ok) {
        setScriptError(result.message || '按时间配音失败')
        setPage('text')
      }
      if (result.timing) {
        setReport(result.timing)
        if (result.qc?.bad.length) {
          setQcWarning('需要回听的台词有 ' + result.qc.bad.map((s) => '「' + s.text + '」').join('、'))
        }
      }
      if (!result.ok || !result.path) {
        uiWarn('tts', '合成未成功', { engineId: request.engine, model: request.model, message: result.message })
        setStatus(result.message || 'TTS 失败')
        return
      }
      // 用「我的音色」正式合成过一次：MiniMax 临时音色就此转正，不再有 7 天期限
      if (request.voice && customVoices.some((item) => item.id === request.voice && item.vendor === request.engine)) {
        markActivated(request.voice, request.engine as CustomVoice['vendor'])
      }
      if (from?.entry) noteVoiceUsed(from.entry.code)
      const voiceLine = String(
        describeVoiceUsed({ entry: from?.entry, used: result.used, speed: request.speed, source: from?.entry ? '音色页选的' : 'TTS 页选的' }).回复里写 ?? ''
      )
      const raw = await window.desktop.importMediaPaths([result.path], fps)
      // 标成 TTS：机剪靠它拒绝剪合成配音的停顿，分轨靠它认出这是「配音」；记下念的语种，「AI 转录」生成字幕时按它识别
      const spokenLanguage = effectiveTtsLanguage(request.language, request.text).id
      const assets = (await completeAssets(raw.assets, fps)).map((item) => ({ ...item, synthesized: 'tts' as const, spokenLanguage }))
      if (!assets.length) {
        // 合成成功但导入失败：音频文件在磁盘上，只是进不了素材库
        uiFail('tts', '合成出的音频导入素材失败（文件已生成但没入库）', undefined, {
          path: result.path,
          导入错误: raw.errors.slice(0, 3)
        })
        setStatus(raw.errors[0] ?? '生成的音频导入素材失败')
        return
      }
      addAssets(assets)
      const asset = assets[0]
      if (anchor && getTimeline(useEditor.getState().project).id !== anchor.id) {
        setStatus('合成期间切换了时间线，按时间配音只放进了素材库。')
        return
      }
      const at = anchor?.at ?? playheadOf(useEditor.getState())
      let target = trackId
      if (target === '__new__' || !target) {
        // 按用途挑配音轨（没有就新建一条排在音效/配乐之上），不再无脑追加一条到最底下
        const frames = Math.max(1, asset.durationFrames || Math.round(asset.durationSec * fps))
        target = useEditor.getState().ensureAudioTrack('voice', at, at + frames)
      }
      if (target) {
        addAssetToTrack(asset.id, target, at)
        if (result.timing) setLastTimed({ assetId: asset.id, timing: result.timing })
        if (parsed) setPage('text')
        uiAction('tts', '合成完成并入轨', {
          asset: asset.name,
          时长秒: asset.durationSec,
          trackId: target
        })
        setStatus(`已合成「${asset.name}」：放进轨道了，素材页也能看到。${voiceLine}${from?.note ? `（${from.note}）` : ''}`)
      } else {
        // 没有可用音频轨：素材进了库但没上时间线，用户容易以为没生成
        uiWarn('tts', '合成完成但没有可用音频轨，只进了素材页', { asset: asset.name })
        setStatus(`已合成「${asset.name}」：只进了素材页（没找到可用音频轨）。${voiceLine}`)
      }
    } catch (error) {
      // 原来只有 finally 没有 catch：ttsGenerate/importMediaPaths 抛异常会变成
      // 未处理的 Promise 拒绝，界面只是 busy 解除，没有任何提示
      setStatus(uiFail('tts', '合成过程异常', error, { engineId: request.engine, model: request.model }))
    } finally {
      setBusy(false)
    }
  }

  const clearCloneVoice = (): void => {
    setRefAssetId('')
    setRefText('')
    setCloneText('')
    setVoiceName('')
    setInstruct('')
    setEmotion('')
    setLanguage('')
    setPitchShift(0)
    setEnergyScale(1)
    setStyleTag('')
  }

  /** 参考音频：试听 / 停止 */
  const toggleAudition = (path: string): void => {
    if (audition) {
      audition.pause()
      setAudition(null)
      return
    }
    const audio = new Audio(window.desktop.toMediaUrl(path))
    audio.onended = () => setAudition(null)
    audio.onerror = () => {
      // 试听没声音的两种原因（文件不存在 / 编码不支持）都会走到这里
      uiWarn('tts', '参考音频试听加载失败', {
        path,
        mediaError: audio.error?.code,
        message: audio.error?.message
      })
      setAudition(null)
    }
    void audio.play().catch((error: unknown) => {
      uiFail('tts', '参考音频试听播放被拒', error, { path })
      setAudition(null)
    })
    setAudition(audio)
  }

  useEffect(
    () => () => {
      audition?.pause()
    },
    [audition]
  )

  /** 参考音频：从磁盘导入一个文件并直接选中，返回新素材的 id（取消 / 失败返回 null） */
  const importReference = async (): Promise<string | null> => {
    const raw = await window.desktop.importMedia(fps).catch((error: unknown) => {
      setStatus(uiFail('tts', '导入参考音频失败', error))
      return null
    })
    if (!raw) return null
    if (raw.assets.length === 0) {
      // 用户取消 与 全部识别失败 长得一样，用 errors 区分
      if (raw.errors.length) {
        uiWarn('tts', '参考音频全部识别失败', { 失败原因: raw.errors.slice(0, 3) })
        setStatus(raw.errors[0] ?? '参考音频导入失败')
      } else {
        uiAction('tts', '导入参考音频被取消')
      }
      return null
    }
    const assets = await completeAssets(raw.assets, fps)
    if (!assets.length) {
      setStatus(raw.errors[0] ?? '参考音频导入失败')
      return null
    }
    addAssets(assets)
    setRefAssetId(assets[0].id)
    setStatus(`参考音频已导入并选中：${assets[0].name}`)
    return assets[0].id
  }

  const refAsset = audioAssets.find((item) => item.id === refAssetId) ?? null
  const refSeconds = refAsset?.durationSec ?? 0
  const refHint =
    !refAsset
      ? ''
      : refSeconds < 1.5
        ? `参考音频只有 ${refSeconds.toFixed(1)}s：太短，克隆容易不像，建议 3–15 秒`
        : refSeconds > 13.5
          ? `参考音频 ${refSeconds.toFixed(1)}s：偏长，本地模型会自动在 12 秒内的停顿处截断、重新转写原文再克隆；想自己挑段落就先剪到 3–12 秒`
          : refSeconds > 12
            ? `参考音频 ${refSeconds.toFixed(1)}s：偏长但能用（存成音色时只留前 12 秒）`
            : `参考音频 ${refSeconds.toFixed(1)}s，长度合适`

  return (
    <div className="asset-library">
      <div className="page-tabs">
        <button
          type="button"
          className={`page-tab${page === 'text' ? ' page-tab--active' : ''}`}
          onClick={() => setPage('text')}
        >
          {timed ? '文本 · 按时间' : '文本'}
        </button>
        <button
          type="button"
          className={`page-tab${page === 'bank' ? ' page-tab--active' : ''}`}
          onClick={() => setPage('bank')}
          title="所有引擎的音色 + 自己存的音色：选中、调语速音调、点合成"
        >
          音色
        </button>
        <button type="button" className={page === 'explainer' ? 'page-tab page-tab--active' : 'page-tab'}
          onClick={() => setPage('explainer')}>讲解选声</button>
        <button
          type="button"
          className={`page-tab${page === 'tts' ? ' page-tab--active' : ''}`}
          onClick={() => setPage('tts')}
        >
          TTS
        </button>
        <button
          type="button"
          className={`page-tab${page === 'clone' ? ' page-tab--active' : ''}`}
          onClick={() => setPage('clone')}
        >
          音色克隆
        </button>
        <button
          type="button"
          className={`page-tab${page === 'voices' ? ' page-tab--active' : ''}`}
          onClick={() => setPage('voices')}
          title="在 MiniMax / 豆包 / 千问上复刻自己的声音，或用一句话设计一个新音色"
        >
          我的音色
        </button>
      </div>

      {page === 'explainer' && (
        <ExplainerSound text={text} take={lastTimed} onVoice={(code, speed) => {
          setVoiceChoice({ code, speed })
          setPage('bank')
        }} />
      )}

      {page === 'bank' ? (
        <TtsVoiceBank
          choice={voiceChoice}
          text={text}
          busy={busy}
          audioAssets={audioAssets}
          onImportReference={importReference}
          onSynthesize={(request, entry, note) => synthesizeToTrack(request, { entry, note })}
          onGoText={() => setPage('text')}
          setStatus={setStatus}
        />
      ) : null}

      {page === 'voices' ? (
        <TtsVoiceStudio
          audioAssets={audioAssets}
          onImportReference={async () => {
            await importReference()
          }}
          refAssetId={refAssetId}
          onRefAssetChange={setRefAssetId}
          onUse={(voiceItem) => {
            // 换引擎会触发重置模型 / 音色的副作用：先记下要落到哪，副作用里取用
            pendingPick.current = { engineId: voiceItem.vendor, model: voiceItem.model, voice: voiceItem.id }
            if (engineId === voiceItem.vendor) {
              pendingPick.current = null
              setModel(voiceItem.model)
              setVoice(voiceItem.id)
            } else {
              setEngineId(voiceItem.vendor)
            }
            setPage('tts')
            setStatus(`已选用「${voiceItem.name}」（${voiceItem.vendor} · ${voiceItem.model}）`)
          }}
        />
      ) : null}

      {page === 'text' ? (
        <div className="asset-scroll">
          <TtsScriptEditor
            timed={timed} busy={busy} plain={plainText} script={script} report={report} error={scriptError}
            onMode={setTimed}
            onText={(value) => {
              if (!timed) return setPlainText(value)
              setReport(undefined)
              setScriptError('')
              setScript(value)
            }}
          />
          {timed && report && qcWarning && <p className="tts-warn">{qcWarning}</p>}
          <div className="sub-topbar">
            <span className="sub-asr-label">配音语言</span>
            <select
              className="sub-select"
              value={language}
              onChange={(event) => setLanguage(event.target.value)}
              title="选了语言，本地模型念不了这个语言时会自动换成念得最好的那个（粤语用 VoxCPM2，没装用 OmniVoice）"
            >
              <option value="">自动（按文字判断）</option>
              {TTS_LANGUAGES.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
          </div>

        </div>
      ) : null}

      {page === 'tts' || page === 'clone' ? (
        <div className="asset-scroll">
          {/* 引擎设置行：格式与字幕列表第一行一致 */}
          <div className="sub-topbar">
            <span className="sub-asr-label">TTS 引擎</span>
            <select className="sub-select" value={engineId} onChange={(event) => setEngineId(event.target.value)}>
              {TTS_ENGINES.map((item) => (
                <option key={item.id} value={item.id} disabled={item.kind === 'unsupported'}>
                  {item.kind === 'unsupported' ? `${item.label}（${item.note ?? '还没接'}）` : item.label}
                </option>
              ))}
            </select>
            <select
              className="sub-select"
              value={model}
              onChange={(event) => {
                const nextModel = event.target.value
                setModel(nextModel)
                const list = engine?.voicesByModel?.[nextModel] ?? engine?.voices ?? []
                setVoice(list[0]?.id ?? '')
                // 情感是固定枚举的模型（如 NeuTTS）默认第一项
                const emotions = engine?.emotionOptions?.[nextModel] ?? []
                setEmotion(emotions[0] ?? '')
              }}
              title="模型"
            >
              {modelOptions.length === 0 ? <option value="">（默认模型）</option> : null}
              {modelOptions.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
            <select
              className="sub-select"
              value={voice}
              onChange={(event) => setVoice(event.target.value)}
              title="音色"
            >
              {effectiveVoices.length === 0 ? <option value="">（手填音色 id）</option> : null}
              {effectiveVoices.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
            {engineId === 'minimax' ? (
              <button
                type="button"
                className="sub-mini"
                disabled={remoteBusy}
                title="用 MiniMax get_voice 拉全部 300+ 系统音色（还有正式用过的复刻 / 设计音色）"
                onClick={() => {
                  setRemoteBusy(true)
                  void window.desktop
                    .listMinimaxVoices()
                    .then((result) => {
                      setRemoteVoices(result.voices)
                      setStatus(result.message)
                    })
                    .catch((error: unknown) => setStatus(uiFail('tts', '拉 MiniMax 音色失败', error)))
                    .finally(() => setRemoteBusy(false))
                }}
              >
                {remoteBusy ? '拉取中…' : '拉全部音色'}
              </button>
            ) : null}
            <span className="sub-select-label">速度</span>
            <input
              className="sub-select tts-speed"
              type="number"
              min={0.5}
              max={2}
              step={0.05}
              value={speed}
              onChange={(event) => setSpeed(Math.min(2, Math.max(0.5, Number(event.target.value) || 1)))}
            />
            <select className="sub-select" value={trackId} onChange={(event) => setTrackId(event.target.value)} title="生成的音频放哪条轨道">
              <option value="__new__">新建音频轨</option>
              {audioTracks.map((track) => (
                <option key={track.id} value={track.id}>
                  {track.name}
                </option>
              ))}
            </select>
            {engineReady.ready ? null : <span className="tts-warn">{engineReady.message}</span>}
          </div>

          {page === 'tts' ? (
            <>
              <p className="asset-note">
                {timed ? '按时间配音，逐段合成后合并成一条音频。' : '将合成「文本」页的普通配音稿。'}
                {modelNote || '音色可选卡片，也可以在下面手填音色 id。'}
              </p>
              <div className="tts-voices">
                {effectiveVoices.map((item) => (
                  <button
                    type="button"
                    key={item.id}
                    className={`tts-voice${item.id === voice ? ' tts-voice--on' : ''}`}
                    onClick={() => setVoice(item.id)}
                    title={item.id}
                  >
                    <span className="tts-voice-name">{item.name}</span>
                    <span className="tts-voice-tags">{(item.tags ?? []).join(' · ')}</span>
                  </button>
                ))}
                {effectiveVoices.length === 0 ? (
                  <p className="asset-note">
                    {modelNote || '这个模型没有内置音色清单，用手填音色 id，或用参考音频克隆。'}
                  </p>
                ) : null}
              </div>
              <div className="sub-topbar">
                <input
                  className="sub-select tts-custom-voice"
                  placeholder="手填音色 id（可留空）"
                  value={effectiveVoices.some((item) => item.id === voice) ? '' : voice}
                  onChange={(event) => setVoice(event.target.value)}
                />
                {supports.design ? (
                  <input
                    className="sub-select tts-custom-voice"
                    placeholder="音色描述（voice design，如：低沉男声、语速偏慢）"
                    value={instruct}
                    onChange={(event) => setInstruct(event.target.value)}
                  />
                ) : null}
                {supports.emotion ? (
                  (engine?.emotionOptions?.[model]?.length ?? 0) > 0 ? (
                    <select
                      className="sub-select"
                      value={emotion}
                      onChange={(event) => setEmotion(event.target.value)}
                      title="情感（模型规格里给的固定取值）"
                    >
                      {(engine?.emotionOptions?.[model] ?? []).map((item) => (
                        <option key={item || '__auto__'} value={item}>
                          {item || '情感：自动'}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      className="sub-select"
                      placeholder="情感（如 happy / sad / angry）"
                      value={emotion}
                      onChange={(event) => setEmotion(event.target.value)}
                    />
                  )
                ) : null}
                <button
                  type="button"
                  className="sub-mini sub-mini--primary"
                  disabled={busy || !engineReady.ready}
                  onClick={() => void run({ text })}
                >
                  {busy ? '合成中…' : '开始合成'}
                </button>
              </div>
            </>
          ) : (
            <div className="tts-cols">
              <div className="tts-col">
                <label className="tts-field">
                  <span>跟读文本（参考音频里念的内容，用来校准音色）</span>
                  <textarea
                    className="tts-editor tts-editor--half"
                    placeholder="把参考音频里说的话原样写在这里，越准克隆越像"
                    value={refText}
                    onChange={(event) => setRefText(event.target.value)}
                  />
                </label>
                <label className="tts-field">
                  <span>要克隆的文本（用这个音色念出来）</span>
                  <textarea
                    className="tts-editor tts-editor--half"
                    placeholder="要用克隆音色合成的内容"
                    value={cloneText}
                    onChange={(event) => setCloneText(event.target.value)}
                  />
                </label>
              </div>
              <div className="tts-col">
                <label className="tts-field">
                  <span>参考音频（素材页里有音频的素材，或点导入）</span>
                  <div className="sub-topbar">
                    <select
                      className="sub-select tts-custom-voice"
                      value={refAssetId}
                      onChange={(event) => setRefAssetId(event.target.value)}
                    >
                      <option value="">（不选）</option>
                      {audioAssets.map((item) => (
                        <option key={item.id} value={item.id}>
                          {item.name}
                          {item.kind === 'audio' ? '' : '（视频取音轨）'}
                        </option>
                      ))}
                    </select>
                    <button type="button" className="sub-mini" onClick={() => void importReference()}>
                      导入文件…
                    </button>
                    <button
                      type="button"
                      className="sub-mini"
                      disabled={!refAsset}
                      onClick={() => refAsset && toggleAudition(refAsset.path)}
                    >
                      {audition ? '■ 停' : '▶ 试听'}
                    </button>
                  </div>
                  {refHint ? <span className="tts-hint">{refHint}</span> : null}
                </label>

                {/* 紧凑参数两列排：名字/语言、音高/能量 */}
                <div className="tts-grid2">
                  <label className="tts-field">
                    <span>新音色名字（可留空）</span>
                    <input
                      className="sub-select tts-wide"
                      value={voiceName}
                      onChange={(event) => setVoiceName(event.target.value)}
                      placeholder="例如：我的声音"
                    />
                  </label>

                  <label className="tts-field">
                    <span>语言（留空=自动）</span>
                    <select
                      className="sub-select tts-wide"
                      value={language}
                      onChange={(event) => setLanguage(event.target.value)}
                      title="本地下发 --language"
                    >
                      <option value="">自动</option>
                      <option value="zh">中文 zh</option>
                      <option value="yue">粤语 yue</option>
                      <option value="en">英文 en</option>
                      <option value="ja">日语 ja</option>
                      <option value="ko">韩语 ko</option>
                      <option value="es">西语 es</option>
                      <option value="fr">法语 fr</option>
                      <option value="de">德语 de</option>
                      <option value="it">意语 it</option>
                      <option value="pt">葡语 pt</option>
                      <option value="ru">俄语 ru</option>
                      <option value="ar">阿语 ar</option>
                    </select>
                  </label>

                  <label className="tts-field">
                    <span>音高（半音，0=不变）</span>
                    <input
                      className="sub-select tts-wide"
                      type="number"
                      min={-12}
                      max={12}
                      step={0.5}
                      value={pitchShift}
                      onChange={(event) =>
                        setPitchShift(Math.min(12, Math.max(-12, Number(event.target.value) || 0)))
                      }
                    />
                  </label>

                  <label className="tts-field">
                    <span>能量（1=不变）</span>
                    <input
                      className="sub-select tts-wide"
                      type="number"
                      min={0.2}
                      max={2}
                      step={0.05}
                      value={energyScale}
                      onChange={(event) =>
                        setEnergyScale(Math.min(2, Math.max(0.2, Number(event.target.value) || 1)))
                      }
                    />
                  </label>

                  <label className="tts-field tts-grid2-span">
                    <span>风格标签（key=value，可留空）</span>
                    <input
                      className="sub-select tts-wide"
                      value={styleTag}
                      onChange={(event) => setStyleTag(event.target.value)}
                      placeholder="例如 style=news"
                    />
                  </label>
                </div>

                {supports.design ? (
                  <label className="tts-field">
                    <span>音色描述（voice design，克隆也吃这个描述）</span>
                    <input
                      className="sub-select tts-wide"
                      value={instruct}
                      onChange={(event) => setInstruct(event.target.value)}
                      placeholder="例如：低沉男声、语速偏慢、解说感"
                    />
                  </label>
                ) : null}

                {supports.emotion ? (
                  <label className="tts-field">
                    <span>情感</span>
                    {(engine?.emotionOptions?.[model]?.length ?? 0) > 0 ? (
                      <select
                        className="sub-select tts-wide"
                        value={emotion}
                        onChange={(event) => setEmotion(event.target.value)}
                      >
                        {(engine?.emotionOptions?.[model] ?? []).map((item) => (
                          <option key={item || '__auto__'} value={item}>
                            {item || '自动'}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <input
                        className="sub-select tts-wide"
                        value={emotion}
                        onChange={(event) => setEmotion(event.target.value)}
                        placeholder="例如 happy / sad / angry"
                      />
                    )}
                  </label>
                ) : null}

                <p className="asset-note">
                  {supports.clone === false
                    ? '⚠ 这个模型不支持参考音频克隆（用内置音色或音色描述），克隆参数不会下发。'
                    : '本地引擎用「参考音频 + 跟读文本」做零样本克隆；云端引擎走各自的音色复刻接口。'}
                  克隆文本也可以用「文本」页的内容。
                </p>
                <div className="sub-topbar">
                  <button
                    type="button"
                    className="sub-mini sub-mini--primary"
                    disabled={busy || !engineReady.ready}
                    onClick={() => {
                      void run({
                        text: cloneText.trim() || text,
                        referencePath: refAsset?.path,
                        referenceText: refText
                      })
                    }}
                  >
                    {busy ? '克隆合成中…' : '用参考音色合成'}
                  </button>
                  <button type="button" className="sub-mini" onClick={clearCloneVoice} disabled={busy}>
                    清空
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      ) : null}
    </div>
  )
}
