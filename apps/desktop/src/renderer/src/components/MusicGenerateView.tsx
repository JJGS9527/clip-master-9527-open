import { useCallback, useEffect, useMemo, useState } from 'react'
import { isComponentModel, modelsOfKind, type ApiModelInfo } from '../../../shared/apiSettings'
import { parseChoiceKey, type CapabilityOption } from '../../../shared/capabilities'
import { cloudMusicProblem, cloudMusicRetired, cloudMusicSpec } from '../../../shared/cloudMusic'
import {
  YUE_DEFAULT_STEPS,
  YUE_MAX_DURATION_SEC,
  localMusicFamily,
  yueTokensForSeconds
} from '../../../shared/yueMusic'
import { apiSettingsForPick, capabilityChoices } from '../lib/capabilityPick'
import { droppedFilePaths } from '../lib/dnd'
import { formatClock } from '../lib/musicLyrics'
import { uiFail } from '../lib/uiLog'
import { MusicModelDownload } from './MusicModelDownload'
import { MusicGenerationTimer } from './MusicGenerationTimer'
import { MusicTrackList } from './MusicTrackList'
import { useMusic, type MusicCot } from '../store/musicStore'

/** 秒 → 「3:00」这种好读的写法，给提示文字用 */
function durationLabel(sec: number): string {
  return formatClock(sec)
}

/**
 * 能当主模型选的音乐模型。
 *
 * 要排掉配套件（YuE2 VAE）—— 它是引擎自己按主模型配的，
 * 出现在下拉里只会让人选中后一头雾水地失败。
 * `ownedBy` 在本地扫目录时不一定填得上，所以名字前缀也一并挡掉。
 */
function pickableMusicModels(models: ApiModelInfo[]): ApiModelInfo[] {
  return modelsOfKind(models, 'music').filter(
    (item) => !isComponentModel(item) && !item.name.startsWith('组件·') && !/^audiosr/i.test(item.id)
  )
}

const AUDIO_FILTERS = [{ name: '音频 / 视频', extensions: ['mp3', 'wav', 'flac', 'm4a', 'aac', 'ogg', 'mp4', 'mov', 'mkv'] }]

export function MusicGenerateView() {
  const form = useMusic((s) => s.form)
  const setForm = useMusic((s) => s.setForm)
  const busy = useMusic((s) => s.busy)
  const sfxBusy = useMusic((s) => s.sfxBusy)
  const pendingLyrics = useMusic((s) => s.pendingLyrics)
  const message = useMusic((s) => s.message)
  const generate = useMusic((s) => s.generate)
  const alignSeparate = useMusic((s) => s.alignSeparate)
  const setAlignSeparate = useMusic((s) => s.setAlignSeparate)
  const lyricsBusy = useMusic((s) => s.lyricsBusy)
  const writeLyrics = useMusic((s) => s.writeLyrics)

  /**
   * 音乐模型列表。
   *
   * 数据源和「API 配置 → audio.cpp」是同一个（主进程扫模型目录），
   * 两边看到的必须一致，否则会出现「配置里有、这里没有」这种查不出原因的问题。
   */
  const [models, setModels] = useState<ApiModelInfo[]>([])
  const [modelsNote, setModelsNote] = useState('')
  const [defaultModelId, setDefaultModelId] = useState('')
  const [scanning, setScanning] = useState(true)
  /** 云端候选（MiniMax / 千问 Fun-Music），没配密钥的也列出来并写明原因 */
  const [cloudOptions, setCloudOptions] = useState<CapabilityOption[]>([])

  /** 拿到列表后统一更新提示语，下载完也走这里，两处状态不会打架 */
  const applyModels = useCallback((next: ApiModelInfo[], source?: 'live' | 'catalog') => {
    setModels(next)
    const pickable = pickableMusicModels(next)
    const installed = pickable.filter((item) => item.ownedBy === 'installed')
    setModelsNote(installed.length
      ? `已安装 ${installed.length} 个音乐模型，列表共 ${pickable.length} 个`
      : source === 'catalog' || pickable.length
        ? '未扫描到已安装的音乐模型，选择具体型号后可下载'
        : '模型目录里没有音乐模型，请检查「API 配置 → audio.cpp」')
  }, [])

  const refresh = useCallback(async (alive: () => boolean) => {
    setScanning(true)
    try {
      const [result, settings] = await Promise.all([window.desktop.listApiModels('yue'), apiSettingsForPick()])
      if (!alive()) return
      setDefaultModelId(settings?.providers.yue?.fields.defaultMusicModel?.trim() ?? '')
      applyModels(result.models, result.source)
    } catch (error) {
      if (alive()) setModelsNote(uiFail('music', '读取音乐模型列表失败', error))
    } finally {
      if (alive()) setScanning(false)
    }
  }, [applyModels])

  useEffect(() => {
    let alive = true
    void refresh(() => alive)
    return () => {
      alive = false
    }
  }, [refresh])

  useEffect(() => {
    if (form.engine !== 'cloud') return
    let alive = true
    void capabilityChoices('music')
      .then((options) => {
        if (alive) setCloudOptions(options.filter((item) => !item.local))
      })
      .catch((error: unknown) => {
        if (alive) uiFail('music', '读取云端音乐模型失败', error)
      })
    return () => {
      alive = false
    }
  }, [form.engine])

  const cloud = form.engine === 'cloud'
  const cloudChoice = parseChoiceKey(form.cloudKey)
  const cloudSpec = cloud ? cloudMusicSpec(cloudChoice.providerId, cloudChoice.modelId) : null
  const cloudPicked = cloudOptions.find((item) => item.key === form.cloudKey)
  const localId = form.modelId || defaultModelId
  const family = localMusicFamily(localId)
  const yue = family === 'yue2'
  const instrumental = cloud ? Boolean(cloudSpec?.instrumental && form.instrumental) : family === 'stable_audio'

  /** 云端这组输入发出去会不会被拒（和主进程同一份规则） */
  const cloudProblem = useMemo(() => {
    if (!cloud) return ''
    if (!cloudSpec) {
      if (!form.cloudKey) return '先选一个云端音乐模型'
      // 上次选的是已停服的 MiniMax 限免型号：直接说清楚，而不是一句「不能云端配乐」
      return cloudMusicRetired(cloudChoice.providerId, cloudChoice.modelId) || '这个模型不能云端配乐，请重选'
    }
    return cloudMusicProblem(cloudSpec, {
      providerId: cloudChoice.providerId,
      modelId: cloudChoice.modelId,
      lyrics: instrumental ? '' : form.lyrics,
      prompt: form.style,
      instrumental,
      autoLyrics: cloudSpec.autoLyrics && form.autoLyrics,
      referenceAudioPath: cloudSpec.needsReferenceAudio ? form.referenceAudioPath : undefined
    })
  }, [
    cloud,
    cloudSpec,
    cloudChoice.providerId,
    cloudChoice.modelId,
    form.cloudKey,
    form.lyrics,
    form.style,
    form.autoLyrics,
    form.referenceAudioPath,
    instrumental
  ])

  // 本地歌曲用风格设置配器，纯音乐模型直接用风格作为提示词。
  const styleMissing = !cloud && !form.style.trim()

  /** YuE 的时长包含前奏和间奏。固定时长既可能截断歌词，也可能在唱完后重复。 */
  const durationNote = useMemo(() => {
    if (form.durationSec <= 0) {
      return `模型自行收尾，最长 ${durationLabel(YUE_MAX_DURATION_SEC)}`
    }
    const length = durationLabel(form.durationSec)
    return form.exactDuration
      ? `固定 ${length}，含前奏。歌词可能截断或重复，设为 0 可让模型自行收尾。`
      : `最长 ${length}，含前奏。模型可提前结束，歌词唱不完时可延长或设为 0。`
  }, [form.durationSec, form.exactDuration])

  const options = useMemo(() => {
    const list = pickableMusicModels(models)
    // 用户手填过一个列表里没有的模型名也要留着，不然一进面板就被清掉
    const current = form.modelId.trim()
    if (current && !list.some((item) => item.id === current)) {
      return [{ id: current, name: `${current}（手填）`, kind: 'music' as const }, ...list]
    }
    return list
  }, [models, form.modelId])

  const pickReference = async (): Promise<void> => {
    try {
      const path = await window.desktop.pickPath({ type: 'file', title: '选一首参考歌曲（6 秒–6 分钟）', filters: AUDIO_FILTERS })
      if (path) setForm({ referenceAudioPath: path })
    } catch (error) {
      uiFail('music', '选择参考歌曲失败', error)
    }
  }

  const lyricsHint = !cloud && instrumental ? '纯音乐只使用下方风格描述，保留原歌词' : cloud
    ? instrumental
      ? '纯音乐不用歌词'
      : cloudSpec?.family === 'fun-music'
        ? '填了歌词就只按歌词唱（风格描述不生效）；留空按描述自动写词'
        : cloudSpec?.family === 'minimax-cover'
          ? '可留空：从参考歌曲里识别原词；填了就按新词翻唱（10–1000 字）'
          : '段落用 [Verse] / [Chorus] / [Bridge] 标记，最多 3500 字'
    : '段落用 [Verse] / [Chorus] 标记；带 [00:12.30] 这样的时间戳会用于歌词对齐'

  const styleHint = cloud
    ? cloudSpec?.family === 'minimax-cover'
      ? '必填（10–300 字）：翻唱成什么风格，例如「慵懒爵士，女声，钢琴伴奏」'
      : cloudSpec?.family === 'fun-music'
        ? '只写描述不写歌词时，模型按它写词作曲'
        : instrumental
          ? '必填：曲风、情绪、配器、适用场景'
          : '曲风、情绪、场景，例如「独立民谣，忧郁，适合下雨的夜晚」'
    : styleMissing
      ? '必填：留空无法生成'
      : '语种、曲风、配器、人声质感、混音风格，越具体越稳'

  const pickedLocal = models.find((m) => m.id === localId)
  const localProblem = sfxBusy ? '音效正在生成，请等待本地引擎空闲'
    : scanning ? '正在检查本地模型…'
    : /^audiosr/i.test(localId) ? '音频超分模型不能生成音乐，请换一个音乐模型'
    : pickedLocal && pickedLocal.ownedBy !== 'installed' ? '选中的本地模型尚未安装，请先下载或刷新列表'
    : !form.modelId && models.length && !pickableMusicModels(models).some((m) => m.ownedBy === 'installed') ? '请先选择并安装本地音乐模型'
    : !instrumental && !form.lyrics.trim() ? '请填写歌词'
    : styleMissing ? '请填写乐器或风格' : ''
  const problem = lyricsBusy ? '正在写词，请稍候'
    : cloud ? cloudProblem || (!cloudPicked?.ready ? '请先在 API 配置中启用这个云端模型' : '') : localProblem
  const runDisabled = busy || Boolean(problem)
  const runTitle = problem || (cloud ? '开始生成（云端按次计费）' : '开始生成')

  return (
    <div className="msc-gen">
      {/* 左列：两个输入框，上歌词下风格 */}
      <div className="msc-gen__left">
        <div className="msc-gen__field msc-gen__field--grow">
          <span>
            歌词
            <em title={lyricsHint}>{lyricsHint}</em>
            <button
              type="button"
              className="btn msc-gen__aibtn"
              disabled={lyricsBusy || busy || instrumental}
              title="用 MiniMax 歌词生成，按「风格」里的描述（和歌名）写一首完整歌词，替换当前歌词（MiniMax 歌词接口 2026-08-20 起只对历史付费用户开放）"
              onClick={() => void writeLyrics()}
            >
              {lyricsBusy ? '写词中…' : 'AI 写词'}
            </button>
          </span>
          {pendingLyrics && (
            <details className="msc-lyrics-draft">
              <summary>AI 新词待确认</summary>
              <pre>{pendingLyrics}</pre>
              <button type="button" className="btn btn--mini" onClick={() => {
                setForm({ lyrics: pendingLyrics })
                useMusic.setState({ pendingLyrics: '', message: '已采用 AI 新词' })
              }}>采用新词</button>
              <button type="button" className="btn btn--mini" onClick={() => useMusic.setState({ pendingLyrics: '', message: '已保留手写歌词' })}>保留原词</button>
            </details>
          )}
          <textarea
            aria-label="歌词"
            value={form.lyrics}
            disabled={instrumental}
            onChange={(event) => setForm({ lyrics: event.target.value })}
            spellCheck={false}
            placeholder={instrumental ? '纯音乐：不需要歌词' : '[Verse]\n第一段词…\n[Chorus]\n副歌…'}
          />
        </div>
        {/* 风格是 YuE2 的必填项，留空引擎会直接退出，所以这里标出来并禁用生成按钮 */}
        <label className={`msc-gen__field msc-gen__field--half${styleMissing ? ' is-required' : ''}`}>
          <span>
            {cloud ? '风格描述' : '乐器 / 风格'}
            <em title={styleHint}>{styleHint}</em>
          </span>
          <textarea
            value={form.style}
            onChange={(event) => setForm({ style: event.target.value })}
            spellCheck={false}
            placeholder={
              cloud
                ? '轻快的 vlog 背景音乐，温暖，吉他与轻打击乐'
                : 'Chinese, city pop, electric piano, slap bass, soft female vocal, warm analog mix'
            }
          />
        </label>
      </div>

      {/* 中列：生成的音乐列表，整列全高 */}
      <div className="msc-gen__mid">
        <div className="msc-pane__title">生成的音乐</div>
        <div className="msc-gen__list-body">
          <MusicTrackList dense />
        </div>
      </div>

      {/* 右列：模型与参数，内容比一屏高时这一列自己滚 */}
      <div className="msc-gen__right">
        <div className="msc-gen__setup">
          <div className="msc-pane__title">模型与参数</div>
          <label className="msc-field">
            <span>引擎</span>
            <select
              value={form.engine}
              onChange={(event) => setForm({ engine: event.target.value === 'cloud' ? 'cloud' : 'local' })}
            >
              <option value="local">本地生成（audio.cpp）</option>
              <option value="cloud">云端（MiniMax / 千问 Fun-Music）</option>
            </select>
          </label>

          {cloud ? (
            <>
              <label className="msc-field">
                <span>模型</span>
                <select value={form.cloudKey} onChange={(event) => setForm({ cloudKey: event.target.value })}>
                  <option value="">（选一个）</option>
                  {cloudOptions.map((item) => (
                    <option key={item.key} value={item.key}>
                      {item.providerName} · {item.label}
                      {item.ready ? '' : '（未配置）'}
                    </option>
                  ))}
                </select>
              </label>
              <p className="msc-gen__note">
                {cloudPicked && !cloudPicked.ready
                  ? `不可用：${cloudPicked.note || '这家厂商还没配好'}（去「菜单栏 → API 配置」）`
                  : cloudSpec?.note ??
                  (cloudOptions.length
                    ? '云端按次计费，一首一般要一到几分钟'
                    : '没有云端音乐模型：去「API 配置」填 MiniMax 或千问的 Key')}
              </p>
              {cloudSpec?.instrumental ? (
                <label className="msc-check">
                  <input
                    type="checkbox"
                    checked={form.instrumental}
                    onChange={(event) => setForm({ instrumental: event.target.checked })}
                  />
                  <span>纯音乐（无人声，做口播 BGM 用这个）</span>
                </label>
              ) : null}
              {cloudSpec?.autoLyrics && cloudSpec.family === 'minimax-music' ? (
                <label className="msc-check">
                  <input
                    type="checkbox"
                    checked={form.autoLyrics}
                    disabled={instrumental}
                    onChange={(event) => setForm({ autoLyrics: event.target.checked })}
                  />
                  <span>歌词留空时按描述自动写词</span>
                </label>
              ) : null}
              {cloudSpec?.gender ? (
                <label className="msc-field">
                  <span>演唱</span>
                  <select
                    value={form.gender}
                    onChange={(event) => setForm({ gender: event.target.value === 'male' ? 'male' : 'female' })}
                  >
                    <option value="female">女声</option>
                    <option value="male">男声</option>
                  </select>
                </label>
              ) : null}
              {cloudSpec?.needsReferenceAudio ? (
                <>
                  <div className="msc-pane__title">参考歌曲</div>
                  <div className="sfx-gen__videorow">
                    <input
                      className="sfx-gen__videopath"
                      value={form.referenceAudioPath}
                      placeholder="选一首歌，或把音频 / 视频拖到这里"
                      onChange={(event) => setForm({ referenceAudioPath: event.target.value })}
                      onDragOver={(event) => {
                        event.preventDefault()
                        event.dataTransfer.dropEffect = 'copy'
                      }}
                      onDrop={(event) => {
                        const paths = droppedFilePaths(event.dataTransfer)
                        if (!paths.length) return
                        event.preventDefault()
                        setForm({ referenceAudioPath: paths[0] })
                      }}
                    />
                    <button type="button" className="btn" onClick={() => void pickReference()}>
                      选择…
                    </button>
                  </div>
                  <p className="msc-gen__note">6 秒–6 分钟，视频也行（只取音轨）。发送前会转成 mp3。</p>
                </>
              ) : null}
              <p className="msc-gen__note">没有时长参数：长度由歌词决定，做 BGM 时在时间线上裁剪或循环。</p>
            </>
          ) : (
            <>
              <label className="msc-field">
                <span>模型</span>
                <select value={form.modelId} onChange={(event) => setForm({ modelId: event.target.value })}>
                  <option value="">{defaultModelId ? `默认 · ${defaultModelId}` : '（引擎默认）'}</option>
                  {options.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name}{'ownedBy' in item && item.ownedBy === 'installed' ? '（已安装）' : models.some((m) => m.id === item.id) ? '（未下载）' : ''}
                    </option>
                  ))}
                </select>
              </label>
              <div className="msc-model-note">
                <span>{modelsNote}</span>
                <button type="button" className="btn btn--mini" disabled={scanning} onClick={() => void refresh(() => true)}>{scanning ? '扫描中' : '刷新'}</button>
              </div>
              {pickedLocal && pickedLocal.ownedBy !== 'installed' && (
                <MusicModelDownload models={models} separateOn={false} onModels={applyModels} musicModel={pickedLocal} />
              )}
              {yue && (
                <label className="msc-field">
                  <span>规划</span>
                  <select value={form.cot} onChange={(event) => setForm({ cot: event.target.value as MusicCot })}>
                    <option value="off">关闭（直接生成）</option>
                    <option value="full">完整规划</option>
                    <option value="melody">旋律条件</option>
                  </select>
                </label>
              )}

              {/* 时长：引擎没有「秒」这个参数，只有语义 token 上限，换算写在 shared 里 */}
              <label className="msc-field">
                <span>时长</span>
                <span className="msc-field__pair">
                  <input
                    type="number"
                    min={0}
                    max={YUE_MAX_DURATION_SEC}
                    step={5}
                    value={form.durationSec}
                    title={`0 = 不限制，由模型自己收尾（上限 ${durationLabel(YUE_MAX_DURATION_SEC)}）`}
                    onChange={(event) =>
                      setForm({
                        durationSec: Math.max(
                          0,
                          Math.min(YUE_MAX_DURATION_SEC, Math.round(Number(event.target.value) || 0))
                        )
                      })
                    }
                  />
                  <em>秒</em>
                </span>
              </label>
              {yue && (
                <label className="msc-check">
                  <input
                    type="checkbox"
                    checked={form.exactDuration}
                    disabled={form.durationSec <= 0}
                    onChange={(event) => setForm({ exactDuration: event.target.checked })}
                  />
                  <span>固定时长（不勾选时只设上限）</span>
                </label>
              )}
              <p className="msc-gen__note" title={yue && form.durationSec > 0 ? `${durationLabel(form.durationSec)} ≈ ${yueTokensForSeconds(form.durationSec)} 个语义 token` : undefined}>
                {yue ? durationNote : family === 'heartmula' ? '时长为上限，0 使用模型默认时长' : '目标时长，0 使用模型默认时长'}
              </p>

              {family !== 'heartmula' && (
                <label className="msc-field">
                  <span>细化步数</span>
                  <input
                    type="number"
                    min={1}
                    max={64}
                    value={form.steps}
                    title={yue ? 'NAR 中点 ODE 步数，默认 32' : '生成的推理步数'}
                    onChange={(event) =>
                      setForm({ steps: Math.round(Math.max(1, Math.min(64, Number(event.target.value) || YUE_DEFAULT_STEPS))) })
                    }
                  />
                </label>
              )}
              <label className="msc-field">
                <span>seed</span>
                <input
                  type="number"
                  min={0}
                  value={form.seed}
                  title="0 = 每次随机。填固定值可以复现同一首"
                  onChange={(event) => setForm({ seed: Math.max(0, Number(event.target.value) || 0) })}
                />
              </label>

              {/* 高级采样：默认收起，展开的是引擎 semantic_* 那一组真实参数 */}
              {yue && (
                <button
                  type="button"
                  className="msc-fold"
                  onClick={() => setForm({ advancedOpen: !form.advancedOpen })}
                >
                  <i>{form.advancedOpen ? '▾' : '▸'}</i>
                  高级采样
                </button>
              )}
              {yue && form.advancedOpen ? (
                <>
                  <label className="msc-field">
                    <span>CFG</span>
                    <input
                      type="number"
                      min={0}
                      max={20}
                      step={0.05}
                      value={form.cfgScale}
                      title="语义 classifier-free guidance。0 = 用引擎默认（cot=off 时 1.01）。越大越贴风格描述，过大会发干"
                      onChange={(event) =>
                        setForm({ cfgScale: Math.max(0, Math.min(20, Number(event.target.value) || 0)) })
                      }
                    />
                  </label>
                  <label className="msc-field">
                    <span>温度</span>
                    <input
                      type="number"
                      min={0}
                      max={5}
                      step={0.05}
                      value={form.temperature}
                      title="语义采样温度，引擎默认 1.0。调低更稳，调高更野"
                      onChange={(event) =>
                        setForm({ temperature: Math.max(0, Math.min(5, Number(event.target.value) || 0)) })
                      }
                    />
                  </label>
                  <label className="msc-field">
                    <span>top-p</span>
                    <input
                      type="number"
                      min={0}
                      max={1}
                      step={0.01}
                      value={form.topP}
                      title="nucleus 采样，引擎默认 0.95"
                      onChange={(event) =>
                        setForm({ topP: Math.max(0, Math.min(1, Number(event.target.value) || 0)) })
                      }
                    />
                  </label>
                  <label className="msc-field">
                    <span>top-k</span>
                    <input
                      type="number"
                      min={1}
                      value={form.topK}
                      title="引擎默认 100"
                      onChange={(event) => setForm({ topK: Math.max(1, Number(event.target.value) || 1) })}
                    />
                  </label>
                  <label className="msc-field">
                    <span>重复惩罚</span>
                    <input
                      type="number"
                      min={0.01}
                      step={0.05}
                      value={form.repetitionPenalty}
                      title="引擎默认 1.2。唱到后面同一句循环不停时往上调"
                      onChange={(event) =>
                        setForm({ repetitionPenalty: Math.max(0.01, Number(event.target.value) || 1.2) })
                      }
                    />
                  </label>
                </>
              ) : null}
            </>
          )}

          <div className="icv-pane__sep" />
          <div className="msc-pane__title">歌词对齐</div>
          <label className="msc-check msc-check--flush">
            <input
              type="checkbox"
              checked={alignSeparate}
              onChange={(event) => setAlignSeparate(event.target.checked)}
            />
            <span>对齐前先分离人声（慢但准）</span>
          </label>
          <p className="msc-gen__note">
            在「音乐播放器」里点「对齐歌词」会跑强制对齐，拿到逐字时间戳。模型在这里直接下，
            不用去「API 配置」。
          </p>
          <MusicModelDownload models={models} separateOn={alignSeparate} onModels={applyModels} />

          <div className="icv-pane__sep" />
          <div className="msc-pane__title">署名</div>
          <label className="msc-field">
            <span>歌名</span>
            <input
              value={form.title}
              placeholder={instrumental ? '留空则取风格描述' : '留空则取歌词首句'}
              onChange={(event) => setForm({ title: event.target.value })}
            />
          </label>
          <label className="msc-field">
            <span>作曲</span>
            <input value={form.composer} onChange={(event) => setForm({ composer: event.target.value })} />
          </label>
          <label className="msc-field">
            <span>作词</span>
            <input disabled={instrumental} value={form.writer} onChange={(event) => setForm({ writer: event.target.value })} />
          </label>
        </div>
        <div className="msc-actions">
          <div className="msc-gen__run">
            <button
              type="button"
              className="btn btn--primary icv-run"
              disabled={runDisabled}
              title={runTitle}
              onClick={() => void generate(defaultModelId)}
            >
              {busy ? <MusicGenerationTimer /> : cloud ? '云端生成' : instrumental ? '生成纯音乐' : '生成歌曲'}
            </button>
          </div>
          {problem && !busy ? <p className="msc-gen__note">{problem}</p> : null}
          {message ? <p className="msc-gen__msg">{message}</p> : null}
        </div>
      </div>
    </div>
  )
}
