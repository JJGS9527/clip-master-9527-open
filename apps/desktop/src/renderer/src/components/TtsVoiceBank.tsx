import { DASHAN_CODE, DASHAN_HINT, dashanModelChoice } from '../../../shared/dashanVoice'
import { useVoiceProfile } from '../lib/voiceProfile'
import type { Asset } from '@kb/project-schema'
import { useCallback, useEffect, useMemo, useState, type MouseEvent, type ReactElement } from 'react'
import { TTS_ENGINES, type TtsRequest } from '../../../shared/tts'
import {
  describeVoiceEntry,
  engineLabel,
  localModelKey,
  localModelSupports,
  searchVoiceEntries,
  VOICE_KIND_HOW,
  VOICE_KIND_LABEL,
  type VoiceEntry,
  type VoiceKind
} from '../../../shared/voiceBank'
import { capabilityChoices } from '../lib/capabilityPick'
import type { MenuAnchor } from '../lib/floatingMenu'
import { uiAction, uiFail, uiWarn } from '../lib/uiLog'
import { previewCacheKey, previewTextFor, resolveVoiceSynthesis, useVoiceEntries } from '../lib/voiceBank'
import { useVoiceBank } from '../store/voiceBankStore'
import { ContextMenu, type ContextMenuItem } from './ContextMenu'

type Props = {
  choice?: { code: string; speed: number }
  /** 「文本」页的内容（合成念的就是它） */
  text: string
  busy: boolean
  audioAssets: Asset[]
  /** 从磁盘导入一个参考音频，返回素材 id */
  onImportReference: () => Promise<string | null>
  /** 合成并落轨（和 TTS 页同一条路） */
  onSynthesize: (request: TtsRequest, entry: VoiceEntry, note?: string) => Promise<void>
  onGoText: () => void
  setStatus: (message: string) => void
}

type Category = { id: string; label: string; test: (entry: VoiceEntry) => boolean }

const KIND_ORDER: VoiceKind[] = ['reference', 'cloud', 'design', 'preset']

/** 「存新音色」表单里，参考音频 / 描述音色能选的模型（照 modelSupports，本地写家族名） */
const LOCAL_MODELS = TTS_ENGINES.find((item) => item.id === 'local')?.models ?? []
const CLONE_TARGETS = [
  ...LOCAL_MODELS.filter((item) => localModelSupports(item.id).clone).map((item) => ({ key: `local|${item.id}`, label: `本地 · ${item.name}` })),
  { key: 'mimo|mimo-v2.5-tts-voiceclone', label: 'MiMo 音色复刻（云端，每次合成上传参考音频）' }
]
const DESIGN_TARGETS = [
  ...LOCAL_MODELS.filter((item) => localModelSupports(item.id).design && item.id !== 'moss-voicegen').map((item) => ({ key: `local|${item.id}`, label: `本地 · ${item.name}` })),
  { key: 'mimo|mimo-v2.5-tts-voicedesign', label: 'MiMo 音色设计（云端）' }
]

/** 窄面板里先显示内置音色的角色标签。引擎和模型仍可在悬停说明里查看。 */
function voiceMeta(entry: VoiceEntry, why: string): string {
  const source = [VOICE_KIND_LABEL[entry.kind], engineLabel(entry.engine), entry.model]
  const tags = entry.tags.slice(0, 4)
  const fields = entry.origin === 'builtin' ? [...tags.filter((tag) => tag !== '内置'), ...source] : [...source, ...tags]
  return [...fields, entry.note, why ? `⚠ ${why}` : ''].filter(Boolean).join(' · ')
}

/**
 * TTS 窗口的「音色」页：选音色 → 调语速音调 → 合成，一步到位。
 * 列表里是各引擎的预置音色、随包音色、自己存的参考音频 / 描述音色、云端复刻 / 设计音色；
 * 右键可以设默认音色（AI 配音没指定音色时用它）、收藏、复制音色编号（粘进对话里 AI 就用它）。
 */
export function TtsVoiceBank({ text, busy, audioAssets, onImportReference, onSynthesize, onGoText, setStatus, choice }: Props): ReactElement {
  const entries = useVoiceEntries()
  const favorites = useVoiceBank((s) => s.favorites)
  const { afeng, defaultCode } = useVoiceProfile()
  const recent = useVoiceBank((s) => s.recent)
  const loadBuiltin = useVoiceBank((s) => s.loadBuiltin)
  const toggleFavorite = useVoiceBank((s) => s.toggleFavorite)
  const setDefault = useVoiceBank((s) => s.setDefault)
  const rename = useVoiceBank((s) => s.rename)
  const remove = useVoiceBank((s) => s.remove)
  const saveReference = useVoiceBank((s) => s.saveReference)
  const saveDesign = useVoiceBank((s) => s.saveDesign)

  const [query, setQuery] = useState(choice?.code ?? '')
  const [speed, setSpeed] = useState(choice?.speed ?? 1)
  const [pitch, setPitch] = useState(0)
  const [category, setCategory] = useState('all')
  const [selection, setSelected] = useState(choice?.code ?? '')
  const selected = selection || defaultCode
  useEffect(() => { setSelected(choice?.code ?? '') }, [afeng, choice?.code])
  const [onlyUsable, setOnlyUsable] = useState(false)
  const [menu, setMenu] = useState<{ anchor: MenuAnchor; entry: VoiceEntry } | null>(null)
  const [player, setPlayer] = useState<{ code: string; audio: HTMLAudioElement } | null>(null)
  const [previewing, setPreviewing] = useState('')
  const [renaming, setRenaming] = useState<{ code: string; name: string } | null>(null)
  const [confirmDelete, setConfirmDelete] = useState('')
  /** 哪些引擎现在能用（云端看 Key，本地看装了哪些模型）。还没探测完时一律当能用 */
  const [cloudReady, setCloudReady] = useState<Record<string, boolean>>({})
  const [installed, setInstalled] = useState<string[] | null>(null)
  // 存新音色
  const [creating, setCreating] = useState(false)
  const [form, setForm] = useState({ mode: 'reference' as 'reference' | 'design', name: '', assetId: '', refText: '', instruct: '', target: '' })
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    void loadBuiltin()
  }, [loadBuiltin])

  useEffect(() => {
    let alive = true
    void capabilityChoices('tts')
      .then((options) => alive && setInstalled(options.filter((item) => item.local && item.ready).map((item) => item.modelId)))
      .catch(() => alive && setInstalled([]))
    for (const engine of TTS_ENGINES) {
      if (engine.kind === 'local' || engine.kind === 'unsupported') continue
      void window.desktop
        .ttsReady(engine.id)
        .then((ready) => alive && setCloudReady((prev) => ({ ...prev, [engine.id]: ready.ready })))
        .catch(() => undefined)
    }
    return () => {
      alive = false
    }
  }, [])

  useEffect(() => () => player?.audio.pause(), [player])

  /** 这条音色现在用不用得了：能用返回空串，不能用返回原因 */
  const blocker = useCallback(
    (entry: VoiceEntry): string => {
      if (entry.engine !== 'local') return cloudReady[entry.engine] === false ? `${engineLabel(entry.engine)}还没配 Key` : ''
      if (!installed) return ''
      if (entry.code === DASHAN_CODE) return dashanModelChoice(installed) ? '' : DASHAN_HINT
      if (entry.kind === 'preset') return installed.some((id) => localModelKey(id) === localModelKey(entry.model)) ? '' : `本机没装 ${entry.model}`
      const need = entry.kind === 'design' ? 'design' : 'clone'
      return installed.some((id) => localModelSupports(id)[need]) ? '' : '本机没装能克隆的本地模型'
    },
    [cloudReady, installed]
  )

  const categories = useMemo((): Array<{ title?: string; items: Category[] }> => {
    const recentSet = new Set(recent.map((item) => item.code))
    return [
      {
        items: [
          { id: 'all', label: '全部', test: () => true },
          { id: 'fav', label: '★ 收藏', test: (entry) => favorites.includes(entry.code) },
          { id: 'recent', label: '最近用过', test: (entry) => recentSet.has(entry.code) },
          { id: 'mine', label: '我的音色', test: (entry) => entry.origin === 'saved' || entry.origin === 'cloud' },
          { id: 'builtin', label: '内置', test: (entry) => entry.origin === 'builtin' }
        ]
      },
      {
        title: '类型',
        items: KIND_ORDER.map((kind) => ({ id: `kind:${kind}`, label: VOICE_KIND_LABEL[kind], test: (entry: VoiceEntry) => entry.kind === kind }))
      },
      {
        title: '引擎',
        items: TTS_ENGINES.filter((item) => item.kind !== 'unsupported').map((engine) => ({
          id: `engine:${engine.id}`,
          label: engine.label,
          test: (entry: VoiceEntry) => entry.engine === engine.id
        }))
      }
    ]
  }, [favorites, recent])

  const activeCategory = categories.flatMap((group) => group.items).find((item) => item.id === category) ?? categories[0].items[0]

  const visible = useMemo(() => {
    let list = searchVoiceEntries(entries.filter(activeCategory.test), query)
    if (onlyUsable) list = list.filter((entry) => !blocker(entry))
    if (category === 'recent') {
      // 「最近用过」只按用的先后排，不把默认音色顶上来
      const order = new Map(recent.map((item, index) => [item.code, index]))
      return [...list].sort((a, b) => (order.get(a.code) ?? 99) - (order.get(b.code) ?? 99))
    }
    // 其它分类：默认音色排最前
    return [...list].sort((a, b) => Number(b.code === defaultCode) - Number(a.code === defaultCode))
  }, [entries, activeCategory, query, onlyUsable, blocker, category, recent, defaultCode])

  const current = entries.find((item) => item.code === selected) ?? null

  const stop = (): void => {
    player?.audio.pause()
    setPlayer(null)
  }

  const playPath = (code: string, path: string): void => {
    stop()
    const audio = new Audio(window.desktop.toMediaUrl(path))
    audio.onended = () => setPlayer(null)
    audio.onerror = () => {
      uiWarn('tts', '音色试听播不出来', { code, path, mediaError: audio.error?.code })
      setStatus('试听文件播不出来（可能被清理了）')
      setPlayer(null)
    }
    void audio.play().catch(() => setPlayer(null))
    setPlayer({ code, audio })
  }

  const preview = async (entry: VoiceEntry): Promise<void> => {
    if (player?.code === entry.code) {
      stop()
      return
    }
    if (entry.previewPath) {
      playPath(entry.code, entry.previewPath)
      return
    }
    if (previewing) return
    const resolved = await resolveVoiceSynthesis(entry)
    if (!resolved.ok) {
      setStatus(resolved.message)
      return
    }
    setPreviewing(entry.code)
    setStatus(`正在合成「${entry.name}」的试听…（第一次要合成，之后直接播缓存${entry.engine === 'local' ? '' : '；云端会按字数计费'}）`)
    uiAction('tts', '音色试听', { code: entry.code, engine: resolved.request.engine, model: resolved.request.model })
    try {
      const result = await window.desktop.ttsPreview(
        { ...resolved.request, text: previewTextFor(entry) },
        previewCacheKey(entry, resolved.request.model ?? '')
      )
      if (!result.ok || !result.path) {
        setStatus(`「${entry.name}」试听没合成出来：${result.message}`)
        return
      }
      setStatus(`试听「${entry.name}」${result.cached ? '' : '（已缓存，下次直接播）'}`)
      playPath(entry.code, result.path)
    } catch (error) {
      setStatus(uiFail('tts', '音色试听失败', error, { code: entry.code }))
    } finally {
      setPreviewing('')
    }
  }

  const synthesize = async (entry: VoiceEntry | null): Promise<void> => {
    if (!entry) {
      setStatus('先在列表里选一个音色')
      return
    }
    if (!text.trim()) {
      setStatus('「文本」页还没有内容：先把要念的文字写进去')
      onGoText()
      return
    }
    const resolved = await resolveVoiceSynthesis(entry)
    if (!resolved.ok) {
      setStatus(resolved.message)
      return
    }
    await onSynthesize({ ...resolved.request, text, speed, pitchShift: pitch || undefined }, entry, resolved.note)
  }

  const copy = async (value: string, label: string): Promise<void> => {
    try {
      await navigator.clipboard.writeText(value)
      setStatus(`已复制${label}：${value}`)
    } catch {
      setStatus(`复制失败，手动复制：${value}`)
    }
  }

  const openMenu = (event: MouseEvent, entry: VoiceEntry): void => {
    event.preventDefault()
    setSelected(entry.code)
    setMenu({ anchor: { x: event.clientX, y: event.clientY }, entry })
  }

  const menuItems = (entry: VoiceEntry): ContextMenuItem[] => {
    const items: ContextMenuItem[] = [
      { kind: 'title', label: `${entry.name} · ${entry.code}` },
      { label: '用这个音色合成「文本」页的内容', onClick: () => void synthesize(entry), disabled: busy },
      { label: player?.code === entry.code ? '停止试听' : '试听', onClick: () => void preview(entry) },
      { kind: 'sep' },
      entry.code === defaultCode
        ? { label: afeng ? '取消科普旁白默认音色' : '取消默认音色', onClick: () => { setDefault('', afeng); setStatus('已取消默认音色：AI 配音回到自动挑选') } }
        : {
          label: afeng ? '设为科普旁白默认音色' : '设为默认音色',
          title: '对话里 AI 配音没指定音色时就用它（引擎和模型跟着这个音色走）',
          onClick: () => {
            setDefault(entry.code, afeng)
            setSelected(entry.code)
            setStatus(`默认音色：${entry.name}（${entry.code}）。对话里没指定音色时 AI 配音就用它`)
          }
        },
      { label: favorites.includes(entry.code) ? '取消收藏' : '收藏', onClick: () => toggleFavorite(entry.code) },
      { kind: 'sep' },
      { label: '复制音色编号', title: '粘进对话框里，AI 配音就用这个音色', onClick: () => void copy(entry.code, '音色编号') },
      { label: '复制音色参数', onClick: () => void copy(describeVoiceEntry(entry), '音色参数') }
    ]
    if (entry.voice) items.push({ label: '复制音色 ID', onClick: () => void copy(entry.voice as string, '音色 ID') })
    if (entry.origin === 'saved') {
      items.push(
        { kind: 'sep' },
        { label: '重命名', onClick: () => setRenaming({ code: entry.code, name: entry.name }) },
        { label: '删除这个音色…', onClick: () => setConfirmDelete(entry.code) }
      )
    }
    if (entry.origin === 'cloud') items.push({ kind: 'sep' }, { kind: 'title', label: '云端音色在「我的音色」页删除' })
    return items
  }

  const startCreate = (): void => {
    const cloneInstalled = (installed ?? []).find((id) => localModelSupports(id).clone)
    const target = cloneInstalled ? `local|${localModelKey(cloneInstalled)}` : 'local|voxcpm2'
    setForm({ mode: 'reference', name: '', assetId: '', refText: '', instruct: '', target })
    setCreating(true)
  }

  const submitCreate = async (): Promise<void> => {
    const [engine, model] = form.target.split('|')
    setSaving(true)
    try {
      if (form.mode === 'reference') {
        const asset = audioAssets.find((item) => item.id === form.assetId)
        if (!asset) {
          setStatus('先选一个参考音频')
          return
        }
        const result = await saveReference({
          name: form.name,
          sourcePath: asset.path,
          refText: form.refText,
          engine: engine === 'mimo' ? 'mimo' : 'local',
          model
        })
        setStatus(result.message)
        if (result.entry) {
          setCreating(false)
          setCategory('mine')
          setSelected(result.entry.code)
        }
      } else {
        const result = saveDesign({ name: form.name, instruct: form.instruct, engine, model })
        setStatus(result.message)
        if (result.entry) {
          setCreating(false)
          setCategory('mine')
          setSelected(result.entry.code)
        }
      }
    } finally {
      setSaving(false)
    }
  }

  const formAsset = audioAssets.find((item) => item.id === form.assetId) ?? null
  const targets = form.mode === 'reference' ? CLONE_TARGETS : DESIGN_TARGETS

  return (
    <div className="vb">
      <div className="sub-topbar vb-top">
        <input
          className="sub-select vb-search"
          placeholder="搜索：名字 / 编号 / 标签 / 引擎（空格分开多个词）"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
        <span className="sub-select-label">语速</span>
        <input
          className="sub-select tts-speed"
          type="number"
          min={0.5}
          max={2}
          step={0.05}
          value={speed}
          title="1 = 原速（0.5–2）"
          onChange={(event) => setSpeed(Math.min(2, Math.max(0.5, Number(event.target.value) || 1)))}
        />
        <span className="sub-select-label">音调</span>
        <input
          className="sub-select tts-speed"
          type="number"
          min={-12}
          max={12}
          step={1}
          value={pitch}
          title="半音，0 = 不变（-12…12）。豆包 / MiniMax / 千问实时用引擎自己的参数，其余引擎合成后变调不变速"
          onChange={(event) => setPitch(Math.min(12, Math.max(-12, Math.round(Number(event.target.value) || 0))))}
        />
        <button
          type="button"
          className="sub-mini sub-mini--primary"
          disabled={busy || !current}
          title={current ? `用「${current.name}」合成「文本」页的内容` : '先选一个音色'}
          onClick={() => void synthesize(current)}
        >
          {busy ? '合成中…' : '合成'}
        </button>
      </div>

      <div className="vb-body">
        <div className="vb-cats">
          {categories.map((group, index) => (
            <div key={group.title ?? `g${index}`} className="vb-cat-group">
              {group.title ? <span className="vb-cat-title">{group.title}</span> : null}
              {group.items.map((item) => {
                const count = entries.filter(item.test).length
                return (
                  <button
                    type="button"
                    key={item.id}
                    className={`vb-cat${category === item.id && !creating ? ' vb-cat--on' : ''}`}
                    onClick={() => {
                      setCategory(item.id)
                      setCreating(false)
                    }}
                  >
                    <span>{item.label}</span>
                    <span className="vb-cat-count">{count}</span>
                  </button>
                )
              })}
            </div>
          ))}
          <label className="msc-check vb-usable">
            <input type="checkbox" checked={onlyUsable} onChange={(event) => setOnlyUsable(event.target.checked)} />
            <span>只看现在能用的</span>
          </label>
          <button type="button" className={`sub-mini${creating ? ' sub-mini--primary' : ''}`} onClick={startCreate}>
            ＋ 存新音色
          </button>
        </div>

        <div className="vb-list">
          {creating ? (
            <div className="vb-form">
              <div className="sub-topbar">
                <select
                  className="sub-select"
                  value={form.mode}
                  onChange={(event) => {
                    const mode = event.target.value === 'design' ? 'design' : 'reference'
                    setForm((prev) => ({ ...prev, mode, target: mode === 'design' ? 'local|voxcpm2' : prev.target.startsWith('mimo|mimo-v2.5-tts-voicedesign') ? 'local|voxcpm2' : prev.target }))
                  }}
                >
                  <option value="reference">参考音频（克隆）：存一段声音，用时自动带给模型</option>
                  <option value="design">音色描述（设计）：一段文字描述一个声音</option>
                </select>
                <input
                  className="sub-select tts-custom-voice"
                  placeholder="音色名字"
                  value={form.name}
                  onChange={(event) => setForm((prev) => ({ ...prev, name: event.target.value }))}
                />
              </div>
              {form.mode === 'reference' ? (
                <>
                  <div className="sub-topbar">
                    <select
                      className="sub-select tts-custom-voice"
                      value={form.assetId}
                      onChange={(event) => setForm((prev) => ({ ...prev, assetId: event.target.value }))}
                    >
                      <option value="">（选参考音频：素材页里有声音的素材）</option>
                      {audioAssets.map((item) => (
                        <option key={item.id} value={item.id}>
                          {item.name}（{item.durationSec.toFixed(1)}s{item.kind === 'audio' ? '' : '，视频取音轨'}）
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      className="sub-mini"
                      onClick={() => {
                        void onImportReference().then((id) => id && setForm((prev) => ({ ...prev, assetId: id })))
                      }}
                    >
                      导入文件…
                    </button>
                    <button
                      type="button"
                      className="sub-mini"
                      disabled={!formAsset}
                      onClick={() => (player?.code === '__form__' ? stop() : formAsset && playPath('__form__', formAsset.path))}
                    >
                      {player?.code === '__form__' ? '■ 停' : '▶ 听'}
                    </button>
                  </div>
                  {formAsset ? (
                    <span className="tts-hint">
                      {formAsset.durationSec < 3
                        ? `只有 ${formAsset.durationSec.toFixed(1)} 秒，偏短，建议 3–15 秒`
                        : formAsset.durationSec > 30
                          ? `${formAsset.durationSec.toFixed(1)} 秒，只会存前 30 秒（建议剪到 3–15 秒的干净人声）`
                          : `${formAsset.durationSec.toFixed(1)} 秒，长度合适`}
                    </span>
                  ) : null}
                  <textarea
                    className="tts-editor tts-editor--half"
                    placeholder="跟读文本：参考音频里念的原话（填准了克隆更像；Qwen3-TTS 不填容易把参考的话念出来）"
                    value={form.refText}
                    onChange={(event) => setForm((prev) => ({ ...prev, refText: event.target.value }))}
                  />
                </>
              ) : (
                <textarea
                  className="tts-editor tts-editor--half"
                  placeholder="音色描述：性别年龄、音色质感、情绪语气、语速节奏，例如：三十岁左右的男声，低沉有磁性，语速中等，适合知识类口播"
                  value={form.instruct}
                  onChange={(event) => setForm((prev) => ({ ...prev, instruct: event.target.value }))}
                />
              )}
              <div className="sub-topbar">
                <span className="sub-select-label">合成用</span>
                <select
                  className="sub-select tts-custom-voice"
                  value={form.target}
                  onChange={(event) => setForm((prev) => ({ ...prev, target: event.target.value }))}
                >
                  {targets.map((item) => {
                    const [eng, model] = item.key.split('|')
                    const ok = eng === 'local' ? (installed ?? []).some((id) => localModelKey(id) === model) : cloudReady[eng] !== false
                    return (
                      <option key={item.key} value={item.key}>
                        {item.label}
                        {ok ? '' : eng === 'local' ? '（没装）' : '（没配 Key）'}
                      </option>
                    )
                  })}
                </select>
                <button
                  type="button"
                  className="sub-mini sub-mini--primary"
                  disabled={saving || !form.name.trim() || (form.mode === 'reference' ? !formAsset : !form.instruct.trim())}
                  onClick={() => void submitCreate()}
                >
                  {saving ? '保存中…' : '保存音色'}
                </button>
                <button type="button" className="sub-mini" onClick={() => setCreating(false)}>
                  取消
                </button>
              </div>
              <p className="asset-note">
                参考音频音色存的是一份 24k 单声道 wav（最长 30 秒），素材删了也能用；用它合成时程序自动把参考音频和跟读文本交给模型。
                本地模型没装时会换一个本机装了的克隆模型。MiniMax / 豆包 / 千问的云端复刻（拿到一个音色 ID）在「我的音色」页做，做完也会出现在这里。
              </p>
            </div>
          ) : (
            <>
              {visible.length === 0 ? (
                <p className="asset-note">
                  {category === 'fav'
                    ? '还没有收藏：在音色上右键 →「收藏」。'
                    : category === 'recent'
                      ? '还没用过：用这页或对话里的 AI 合成过的音色会出现在这里。'
                      : category === 'mine'
                        ? '还没有自己的音色：点左下「＋ 存新音色」存一段参考音频，或去「我的音色」页做云端复刻。'
                        : '没有符合条件的音色。'}
                </p>
              ) : null}
              {visible.map((entry) => {
                const why = blocker(entry)
                const isDefault = entry.code === defaultCode
                return (
                  <div
                    key={entry.code}
                    className={`vb-row${entry.code === selected ? ' vb-row--on' : ''}${why ? ' vb-row--off' : ''}`}
                    title={`${describeVoiceEntry(entry)}\n${VOICE_KIND_HOW[entry.kind]}${entry.detail ? `\n${entry.detail}` : ''}${why ? `\n现在用不了：${why}` : ''}\n双击合成，右键更多`}
                    onClick={() => setSelected(entry.code)}
                    onDoubleClick={() => void synthesize(entry)}
                    onContextMenu={(event) => openMenu(event, entry)}
                  >
                    <button
                      type="button"
                      className="vb-play"
                      disabled={previewing !== '' && previewing !== entry.code}
                      title={entry.previewPath ? '试听' : '试听（第一次要合成一小段）'}
                      onClick={(event) => {
                        event.stopPropagation()
                        void preview(entry)
                      }}
                    >
                      {previewing === entry.code ? '…' : player?.code === entry.code ? '■' : '▶'}
                    </button>
                    <div className="vb-main">
                      {renaming?.code === entry.code ? (
                        <input
                          className="sub-select"
                          autoFocus
                          value={renaming.name}
                          onClick={(event) => event.stopPropagation()}
                          onChange={(event) => setRenaming({ code: entry.code, name: event.target.value })}
                          onKeyDown={(event) => {
                            if (event.key === 'Enter') {
                              rename(entry.code, renaming.name)
                              setRenaming(null)
                            } else if (event.key === 'Escape') setRenaming(null)
                          }}
                          onBlur={() => {
                            rename(entry.code, renaming.name)
                            setRenaming(null)
                          }}
                        />
                      ) : (
                        <span className="vb-name">
                          {entry.name}
                          {isDefault ? <span className="vb-badge">默认</span> : null}
                        </span>
                      )}
                      <span className="vb-meta">{voiceMeta(entry, why)}</span>
                    </div>
                    {confirmDelete === entry.code ? (
                      <span className="sub-topbar" onClick={(event) => event.stopPropagation()}>
                        <button
                          type="button"
                          className="sub-mini"
                          onClick={() => {
                            setConfirmDelete('')
                            void remove(entry.code).then(() => setStatus(`已删除音色「${entry.name}」`))
                          }}
                        >
                          确认删除
                        </button>
                        <button type="button" className="sub-mini" onClick={() => setConfirmDelete('')}>
                          取消
                        </button>
                      </span>
                    ) : (
                      <>
                        <span className="vb-code" title="音色编号：右键可复制，粘进对话里 AI 就用这个音色">
                          {entry.code}
                        </span>
                        <button
                          type="button"
                          className={`vb-star${favorites.includes(entry.code) ? ' vb-star--on' : ''}`}
                          title={favorites.includes(entry.code) ? '取消收藏' : '收藏'}
                          onClick={(event) => {
                            event.stopPropagation()
                            toggleFavorite(entry.code)
                          }}
                        >
                          {favorites.includes(entry.code) ? '★' : '☆'}
                        </button>
                      </>
                    )}
                  </div>
                )
              })}
            </>
          )}
        </div>
      </div>

      <p className="asset-note vb-foot">
        {current
          ? `${describeVoiceEntry(current)} · ${VOICE_KIND_HOW[current.kind]}${current.detail ? ` · ${current.detail}` : ''}`
          : '选中音色 → 调语速 / 音调 → 合成，念的是「文本」页的内容。双击直接合成，右键可设默认音色、收藏、复制音色编号（粘进对话里 AI 就用它配音）。'}
        {afeng && ' 默认音色设置仅用于科普旁白。'}
        {defaultCode ? '' : ' 现在没设默认音色：AI 配音按「设置 → 模型与工具」或本机能用的模型自动挑。'}
      </p>
      <ContextMenu anchor={menu?.anchor ?? null} items={menu ? menuItems(menu.entry) : []} onClose={() => setMenu(null)} />
    </div>
  )
}
