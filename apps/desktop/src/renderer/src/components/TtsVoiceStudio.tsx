import type { Asset } from '@kb/project-schema'
import { useEffect, useState, type ReactElement } from 'react'
import type { CustomVoice, VoiceCreateMode, VoiceVendor } from '../../../shared/voiceLibrary'
import { uiAction, uiWarn } from '../lib/uiLog'
import { useVoiceLibrary } from '../store/voiceLibraryStore'

const VENDOR_LABEL: Record<VoiceVendor, string> = { minimax: 'MiniMax', doubao: '豆包 / 火山', qwen: '千问 / 百炼' }

/** 每家对样本 / 前置条件的要求（照各家文档），在表单下面直接写出来，免得点了才报错 */
const VENDOR_NOTE: Record<VoiceVendor, Record<VoiceCreateMode, string>> = {
  minimax: {
    clone:
      '样本 10 秒–5 分钟（会转成 mp3）；账号要先完成实名认证。复刻出来是临时音色：7 天内用它正式合成一次才会保留，第一次正式合成时收复刻费。填了试听文本会按字符收试听费。',
    design: '一句话描述音色（性别年龄、音色质感、情绪语速），试听文本必填（≤500 字，按字符收费）。同样 7 天内要正式用一次。'
  },
  doubao: {
    clone:
      '要先在火山控制台购买「声音复刻」槽位，把 S_ 开头的 ID 填在下面；结果存进这个槽位（会覆盖原来的）。样本 ≤10MB，第一次正式合成时收槽位费。',
    design: '同样存进 S_ 槽位：描述 ≤200 字，试听文本 ≤300 字。每个槽位的设计次数有限。'
  },
  qwen: {
    clone:
      '样本 10–20 秒最好（最长 60 秒，会转成 24kHz 单声道），安静环境、正常说话、不要背景音乐。每个 0.01 元。合成用 Qwen3 TTS 复刻音色（实时）模型。',
    design: '描述仅中英文（≤2048 字），试听文本必填。合成用 Qwen3 TTS 设计音色（实时）模型。'
  }
}

type Props = {
  audioAssets: Asset[]
  onImportReference: () => Promise<void>
  refAssetId: string
  onRefAssetChange: (id: string) => void
  onUse: (voice: CustomVoice) => void
}

/**
 * TTS 窗口的「我的音色」页：在 MiniMax / 豆包 / 千问上复刻或设计音色，列出创建过的，点一下拿去合成。
 */
export function TtsVoiceStudio({ audioAssets, onImportReference, refAssetId, onRefAssetChange, onUse }: Props): ReactElement {
  const voices = useVoiceLibrary((s) => s.voices)
  const busy = useVoiceLibrary((s) => s.busy)
  const message = useVoiceLibrary((s) => s.message)
  const create = useVoiceLibrary((s) => s.create)
  const remove = useVoiceLibrary((s) => s.remove)

  const [vendor, setVendor] = useState<VoiceVendor>('minimax')
  const [mode, setMode] = useState<VoiceCreateMode>('clone')
  const [name, setName] = useState('')
  const [sampleText, setSampleText] = useState('')
  const [prompt, setPrompt] = useState('')
  const [previewText, setPreviewText] = useState('')
  const [speakerId, setSpeakerId] = useState('')
  const [model, setModel] = useState('speech-2.8-hd')
  const [language, setLanguage] = useState('zh')
  const [denoise, setDenoise] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState('')
  const [player, setPlayer] = useState<HTMLAudioElement | null>(null)

  useEffect(() => () => player?.pause(), [player])

  const sample = audioAssets.find((item) => item.id === refAssetId) ?? null
  const canCreate =
    !busy &&
    Boolean(name.trim()) &&
    (mode === 'clone' ? Boolean(sample) : Boolean(prompt.trim()) && Boolean(previewText.trim())) &&
    (vendor !== 'doubao' || /^S_/i.test(speakerId.trim()))

  const play = (path: string): void => {
    if (player) {
      player.pause()
      setPlayer(null)
      return
    }
    const audio = new Audio(window.desktop.toMediaUrl(path))
    audio.onended = () => setPlayer(null)
    audio.onerror = () => {
      uiWarn('tts', '试听音频播不出来（可能已被清理）', { path })
      setPlayer(null)
    }
    void audio.play().catch(() => setPlayer(null))
    setPlayer(audio)
  }

  const submit = async (): Promise<void> => {
    uiAction('tts', '创建云端音色', { vendor, mode, name })
    const voice = await create({
      vendor,
      mode,
      name: name.trim(),
      samplePath: mode === 'clone' ? sample?.path : undefined,
      sampleText: mode === 'clone' ? sampleText.trim() || undefined : undefined,
      prompt: mode === 'design' ? prompt.trim() : undefined,
      previewText: previewText.trim() || undefined,
      speakerId: vendor === 'doubao' ? speakerId.trim() : undefined,
      model: vendor === 'minimax' ? model : undefined,
      language,
      denoise
    })
    if (voice?.demoPath) play(voice.demoPath)
  }

  return (
    <div className="asset-scroll">
      <div className="tts-cols">
        <div className="tts-col">
          <div className="sub-topbar">
            <span className="sub-asr-label">厂商</span>
            <select
              className="sub-select"
              value={vendor}
              onChange={(event) => {
                const next = event.target.value as VoiceVendor
                setVendor(next)
                if (next === 'minimax') setModel(mode === 'design' ? 'speech-02-hd' : 'speech-2.8-hd')
              }}
            >
              <option value="minimax">MiniMax</option>
              <option value="doubao">豆包 / 火山</option>
              <option value="qwen">千问 / 百炼</option>
            </select>
            <select
              className="sub-select"
              value={mode}
              onChange={(event) => {
                const next = event.target.value === 'design' ? 'design' : 'clone'
                setMode(next)
                if (vendor === 'minimax') setModel(next === 'design' ? 'speech-02-hd' : 'speech-2.8-hd')
              }}
            >
              <option value="clone">音色复刻（用一段我的声音）</option>
              <option value="design">音色设计（一句话描述）</option>
            </select>
          </div>
          <p className="asset-note">{VENDOR_NOTE[vendor][mode]}</p>
          <label className="tts-field">
            <span>音色名字</span>
            <input
              className="sub-select tts-wide"
              value={name}
              placeholder="例如：我的口播声音"
              onChange={(event) => setName(event.target.value)}
            />
          </label>
          {vendor === 'doubao' ? (
            <label className="tts-field">
              <span>复刻槽位 ID（火山控制台买的，S_ 开头）</span>
              <input
                className="sub-select tts-wide"
                value={speakerId}
                placeholder="S_xxxxxxxx"
                onChange={(event) => setSpeakerId(event.target.value)}
              />
            </label>
          ) : null}
          {mode === 'clone' ? (
            <>
              <label className="tts-field">
                <span>样本音频（素材页里有声音的素材，视频取音轨）</span>
                <div className="sub-topbar">
                  <select
                    className="sub-select tts-custom-voice"
                    value={refAssetId}
                    onChange={(event) => onRefAssetChange(event.target.value)}
                  >
                    <option value="">（选一个）</option>
                    {audioAssets.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.name}（{item.durationSec.toFixed(1)}s）
                      </option>
                    ))}
                  </select>
                  <button type="button" className="sub-mini" onClick={() => void onImportReference()}>
                    导入文件…
                  </button>
                </div>
              </label>
              <label className="tts-field">
                <span>样本里念的原文（可留空；填了用来校验，对不上会被拒）</span>
                <textarea
                  className="tts-editor tts-editor--half"
                  value={sampleText}
                  onChange={(event) => setSampleText(event.target.value)}
                />
              </label>
              <label className="msc-check">
                <input type="checkbox" checked={denoise} onChange={(event) => setDenoise(event.target.checked)} />
                <span>样本降噪（手机录的、有底噪的勾上）</span>
              </label>
            </>
          ) : (
            <label className="tts-field">
              <span>音色描述</span>
              <textarea
                className="tts-editor tts-editor--half"
                value={prompt}
                placeholder="例如：三十岁左右的男声，低沉有磁性，语速中等，适合知识类口播"
                onChange={(event) => setPrompt(event.target.value)}
              />
            </label>
          )}
          <label className="tts-field">
            <span>{mode === 'design' ? '试听文本（必填）' : '试听文本（可留空；MiniMax 按字符收试听费）'}</span>
            <textarea
              className="tts-editor tts-editor--half"
              value={previewText}
              placeholder="大家好，欢迎来到我的频道。"
              onChange={(event) => setPreviewText(event.target.value)}
            />
          </label>
          <div className="sub-topbar">
            {vendor === 'minimax' ? (
              <select
                className="sub-select"
                value={model}
                title={mode === 'clone' ? '试听用的模型（之后合成也默认用它）' : '之后合成用的模型（官方推荐 speech-02-hd）'}
                onChange={(event) => setModel(event.target.value)}
              >
                {['speech-2.8-hd', 'speech-2.8-turbo', 'speech-2.6-hd', 'speech-2.6-turbo', 'speech-02-hd', 'speech-02-turbo'].map(
                  (item) => (
                    <option key={item} value={item}>
                      {item}
                    </option>
                  )
                )}
              </select>
            ) : (
              <select className="sub-select" value={language} onChange={(event) => setLanguage(event.target.value)} title="样本 / 试听文本的语种">
                <option value="zh">中文</option>
                <option value="en">英文</option>
                <option value="ja">日语</option>
                <option value="ko">韩语</option>
              </select>
            )}
            <button type="button" className="sub-mini sub-mini--primary" disabled={!canCreate} onClick={() => void submit()}>
              {busy ? '创建中…' : mode === 'clone' ? '开始复刻' : '生成音色'}
            </button>
          </div>
          {message ? <p className="asset-note">{message}</p> : null}
        </div>

        <div className="tts-col">
          <span className="sub-asr-label">我的音色（{voices.length}）</span>
          {voices.length === 0 ? <p className="asset-note">还没有。创建好的音色会出现在这里，也会出现在 TTS 页对应引擎的音色列表最前面。</p> : null}
          <div className="tts-voices">
            {voices.map((item) => {
              const key = `${item.vendor}:${item.id}`
              const days = item.expiresAt && !item.activated ? Math.ceil((Date.parse(item.expiresAt) - Date.now()) / 86_400_000) : null
              return (
                <div key={key} className="tts-voice" title={`${item.id} · ${item.model}`}>
                  <span className="tts-voice-name">{item.name}</span>
                  <span className="tts-voice-tags">
                    {[
                      VENDOR_LABEL[item.vendor],
                      item.mode === 'clone' ? '复刻' : '设计',
                      item.detail ?? '',
                      days === null ? (item.activated ? '已转正' : '') : days > 0 ? `${days} 天内要用一次` : '可能已过期'
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </span>
                  <span className="sub-topbar">
                    <button type="button" className="sub-mini sub-mini--primary" onClick={() => onUse(item)}>
                      用这个音色
                    </button>
                    {item.demoPath ? (
                      <button type="button" className="sub-mini" onClick={() => play(item.demoPath as string)}>
                        {player ? '■' : '▶ 试听'}
                      </button>
                    ) : null}
                    <button
                      type="button"
                      className="sub-mini"
                      onClick={() => {
                        if (confirmDelete !== key) {
                          setConfirmDelete(key)
                          return
                        }
                        setConfirmDelete('')
                        void remove(item.id, item.vendor)
                      }}
                    >
                      {confirmDelete === key ? (item.vendor === 'doubao' ? '确认移除' : '确认删除（云端也删）') : '删除'}
                    </button>
                  </span>
                </div>
              )
            })}
          </div>
        </div>
      </div>
    </div>
  )
}
