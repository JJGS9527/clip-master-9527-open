import { Fragment, useEffect, useMemo, useState, type ReactElement } from 'react'
import {
  API_MODEL_KINDS,
  API_PROVIDERS,
  API_PROVIDER_IDS,
  MODEL_KIND_FIELD,
  MODEL_KIND_LABELS,
  applyDerivedFields,
  createDefaultApiSettings,
  getProviderDef,
  isComponentModel,
  isDefaultModelField,
  isLocalProvider,
  kindsInModels,
  modelsOfKind,
  providerConfigured,
  type ApiFieldDef,
  type ApiModelInfo,
  type ApiModelKind,
  type ApiProviderId,
  type ApiSettings
} from '../../../shared/apiSettings'
import {
  formatDownloadBytes,
  getLocalModelPack,
  isDownloadableLocalModel,
  type LocalModelDownloadProgress
} from '../../../shared/localModelPacks'
import { sdFamilyComponentsFor, sdFolderGuideLines, sdModelSupportsAlpha } from '../../../shared/sdFolders'
import { uiAction, uiFail, uiWarn } from '../lib/uiLog'
import { EngineDownloads } from './EngineDownloads'
import { LipSyncSettings } from './LipSyncSettings'
import { AudioUnderstandSettings } from './AudioUnderstandSettings'
import { MaximizeButton, useMaximized } from './MaximizeButton'
import { ModelBundleButton } from './ModelBundleDialog'

const DERIVED_KEYS = new Set(['region', 'workspaceId', 'plan', 'endpoint'])

function FieldControl({
  field,
  value,
  onChange
}: {
  field: ApiFieldDef
  value: string
  onChange: (next: string) => void
}) {
  const [reveal, setReveal] = useState(false)
  if (field.kind === 'select') {
    return (
      <select value={value} onChange={(event) => onChange(event.target.value)}>
        {(field.options ?? []).map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    )
  }
  if (field.kind === 'path') {
    return (
      <div className="api-dialog__secret">
        <input
          type="text"
          spellCheck={false}
          autoComplete="off"
          placeholder={field.placeholder}
          value={value}
          onChange={(event) => onChange(event.target.value)}
        />
        <button
          type="button"
          className="btn api-dialog__reveal"
          onClick={() => {
            void window.desktop
              .pickPath({
                type: field.pathKind === 'file' ? 'file' : 'directory',
                title: field.label
              })
              .then((next) => {
                if (next) onChange(next)
              })
          }}
        >
          浏览
        </button>
      </div>
    )
  }
  if (field.kind === 'password') {
    return (
      <div className="api-dialog__secret">
        <input
          type={reveal ? 'text' : 'password'}
          spellCheck={false}
          autoComplete="off"
          placeholder={field.placeholder}
          value={value}
          onChange={(event) => onChange(event.target.value)}
        />
        <button type="button" className="btn api-dialog__reveal" onClick={() => setReveal((current) => !current)}>
          {reveal ? '隐藏' : '显示'}
        </button>
      </div>
    )
  }
  return (
    <input
      type="text"
      spellCheck={false}
      autoComplete="off"
      placeholder={field.placeholder}
      value={value}
      onChange={(event) => onChange(event.target.value)}
    />
  )
}

function formatProgress(progress: LocalModelDownloadProgress): string {
  if (progress.total > 0) {
    return `${progress.message || '下载中'} ${formatDownloadBytes(progress.received)} / ${formatDownloadBytes(progress.total)}`
  }
  return progress.message || '下载中…'
}

function formatFetchedAt(value?: string): string {
  if (!value) return '尚未从官网拉取'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return date.toLocaleString()
}

function kindSummary(models: ApiModelInfo[]): string {
  return kindsInModels(models)
    .map((kind) => `${MODEL_KIND_LABELS[kind]} ${modelsOfKind(models, kind).length}`)
    .join(' · ')
}

const VRAM_TIER_ORDER = ['t4', 't6', 't8', 't12', 't16', 't24', 't32', 'unknown'] as const

function vramTier(vram?: number): { key: string; label: string } {
  if (vram == null) return { key: 'unknown', label: '显存未标注' }
  if (vram <= 4) return { key: 't4', label: '≤4G 显存（8G 卡可跑）' }
  if (vram <= 6) return { key: 't6', label: '6G 显存档' }
  if (vram <= 8) return { key: 't8', label: '8G 显存档' }
  if (vram <= 12) return { key: 't12', label: '10–12G 显存档' }
  if (vram <= 16) return { key: 't16', label: '16G 显存档' }
  if (vram <= 24) return { key: 't24', label: '24G 显存档' }
  return { key: 't32', label: '32G+ 显存档' }
}


/** 按家族归类：同一家族的模型需要同一套配套，列表里按家族一段一段排 */
const SD_FAMILIES: Array<{ key: string; label: string; test: RegExp; need: string }> = [
  {
    key: 'flux2',
    label: 'Flux2 家族',
    test: /flux2/i,
    need: 'VAE flux2_ae + 文本编码器（dev 用 Mistral-Small-3.2，klein 4B / 9B 用 Qwen3-4B / 8B）'
  },
  { key: 'flux', label: 'Flux 家族', test: /flux|schnell|kontext|chroma/i, need: 'clip_l + clip_g + t5xxl + VAE ae_flux1' },
  { key: 'zimage', label: 'Z-Image 家族', test: /z[_-]?image/i, need: '文本编码器 qwen3-4b + VAE ae_z_image' },
  { key: 'ovis', label: 'Ovis-Image', test: /ovis/i, need: '文本编码器 ovis_2.5 + VAE ae_z_image' },
  // 要排在老 Qwen-Image 前面（/qwen.?image/ 也认它）；组件和老版一个都不通用
  {
    key: 'qwenimage21',
    label: 'Qwen-Image 2.1（能出透明 PNG · 非商用许可）',
    test: /qwen[-_]?image[-_]?2[._-]?1/i,
    need: 'Qwen3-VL-8B + VAE qwen_image_2.1_vae（编辑另要 mmproj）· 引擎要 1d0a58a 及以后'
  },
  { key: 'qwenimage', label: 'Qwen-Image 家族', test: /qwen.?image/i, need: 'Qwen2.5-VL + mmproj + VAE qwen_image_vae' },
  { key: 'sd35', label: 'SD 3.5 家族', test: /sd3\.?5|sd_?3\.?5/i, need: 'clip_l + clip_g + t5xxl + VAE' },
  // 排在 wan 前面：`ltx-…-i2v` 这种名字会被 wan 的 /i2v/ 抢走
  {
    key: 'ltx25',
    label: 'LTX-2.5 音视频（暂无生成入口）',
    test: /ltx[-_]?2[._-]?5/i,
    need: 'LTX 版 Gemma 4 12B（自带投影）+ conv 视频 VAE + 音频 VAE'
  },
  { key: 'ltx2', label: 'LTX-2.3 音视频（暂无生成入口）', test: /ltx/i, need: 'Gemma-3-12B + connectors + 视频 / 音频 VAE' },
  // 本机生视频（AI 画布的视频节点 / AI 对话的 generate_video）：规格表在 shared/localVideo.ts
  {
    key: 'wan22-5b',
    label: 'Wan2.2 TI2V 5B 视频（8G 卡可用 · 可生成）',
    test: /wan2[._-]?2[^a-z]*ti2v|ti2v[^a-z]*5b/i,
    need: 'VAE wan2.2_vae（只有 5B 用）+ umt5-xxl'
  },
  {
    key: 'wan',
    label: 'Wan2.1 / Wan2.2 A14B 视频（可生成）',
    test: /wan2|i2v|t2v|flf2v/i,
    need: 'VAE wan_2.1_vae + umt5-xxl（Wan2.1 图生 / 首尾帧另要 CLIP Vision H；A14B 带高噪专家文件）'
  },
  {
    key: 'hunyuan15',
    label: 'HunyuanVideo 1.5 视频（可生成）',
    test: /hunyuan[-_]?video/i,
    need: 'VAE hunyuanvideo15_vae + Qwen2.5-VL 7B + byt5 glyph'
  },
  { key: 'minimax', label: 'MiniMax-H3 音视频（暂无生成入口）', test: /minimax/i, need: 'MiniMax 视频 / 音频 VAE + MiniMax 版 Qwen3-VL 32B' },
  { key: 'sdxl', label: 'SDXL 家族', test: /sdxl|juggernaut|pony|illustrious/i, need: '单文件即可' },
  { key: 'sd15', label: 'SD1.5 / 其它单文件', test: /.*/, need: '单文件即可' }
]

/** 内置目录里的「组件·」条目（comp-*）：只能单独补下载，不是能选的主模型（扫到的配套文件另算，见 isComponentModel） */
function isCatalogComponent(model: ApiModelInfo): boolean {
  return model.id.startsWith('comp-')
}

function sdFamilyOf(modelId: string): { key: string; label: string; need: string } {
  const hit = SD_FAMILIES.find((family) => family.test.test(modelId))
  return hit ?? { key: 'other', label: '其它', need: '' }
}

/** 只在下拉目录里的模型：按家族报它需要哪些配套（不带本机状态） */
function sdFamilyRequirementsOf(
  modelId: string
): Array<{ role: string; fileName: string; present?: boolean }> {
  const family = sdFamilyComponentsFor(modelId)
  return Object.entries(family.roles).map(([role, patterns]) => ({
    role: SD_ROLE_LABELS_UI[role] ?? role,
    fileName: patterns?.[0] ? `${patterns[0]}*` : ''
  }))
}

const SD_ROLE_LABELS_UI: Record<string, string> = {
  vae: 'VAE',
  llm: '文本编码器',
  llmVision: '视觉投影',
  clipL: '文本编码器 CLIP-L',
  clipG: '文本编码器 CLIP-G',
  t5xxl: '文本编码器 T5-XXL',
  clipVision: '图像编码器'
}

/** 按能力分类（对话/图像/视频/音乐/ASR/TTS/声音复刻/向量/3D/抠像）分组，组内按名称排序 */
function groupByKind(models: ApiModelInfo[]): { key: string; label: string; models: ApiModelInfo[] }[] {
  const groups = new Map<ApiModelKind, ApiModelInfo[]>()
  for (const model of models) {
    const list = groups.get(model.kind) ?? []
    list.push(model)
    groups.set(model.kind, list)
  }
  return API_MODEL_KINDS.filter((kind) => groups.has(kind)).map((kind) => ({
    key: kind,
    label: MODEL_KIND_LABELS[kind],
    models: [...(groups.get(kind) as ApiModelInfo[])].sort(
      (left, right) => left.name.localeCompare(right.name) || left.id.localeCompare(right.id)
    )
  }))
}

function groupByVram(models: ApiModelInfo[]): { key: string; label: string; models: ApiModelInfo[] }[] {
  const sorted = [...models].sort(
    (left, right) => (left.vram ?? 999) - (right.vram ?? 999) || left.id.localeCompare(right.id)
  )
  const groups = new Map<string, { key: string; label: string; models: ApiModelInfo[] }>()
  for (const model of sorted) {
    const tier = vramTier(model.vram)
    const group = groups.get(tier.key) ?? { key: tier.key, label: tier.label, models: [] }
    group.models.push(model)
    groups.set(tier.key, group)
  }
  return VRAM_TIER_ORDER.filter((key) => groups.has(key)).map((key) => groups.get(key) as {
    key: string
    label: string
    models: ApiModelInfo[]
  })
}

function ModelPicker({
  value,
  models,
  placeholder,
  onChange
}: {
  value: string
  models: ApiModelInfo[]
  placeholder?: string
  onChange: (next: string) => void
}) {
  // 配套文件（VAE/文本编码器/LoRA…）不能当主模型选，先过滤掉
  const pickable = useMemo(() => models.filter((model) => !isComponentModel(model)), [models])
  const ids = pickable.map((item) => item.id)
  const extra = value && !ids.includes(value)
  // 下拉按能力分类分组（对话/图像/视频/音乐/ASR/TTS/声音复刻/向量/3D/抠像），
  // 模型多的时候不再是几百条平铺，选起来有章法
  const groups = useMemo(() => groupByKind(pickable), [pickable])
  return (
    <div className="api-dialog__model">
      <select value={value} onChange={(event) => onChange(event.target.value)}>
        {placeholder && !value ? <option value="">{placeholder}</option> : null}
        {extra ? <option value={value}>{value}（当前）</option> : null}
        {groups.map((group) => (
          <optgroup key={group.key} label={`${group.label}（${group.models.length}）`}>
            {group.models.map((model) => (
              <option key={model.id} value={model.id}>
                {model.name !== model.id ? `${model.name} · ${model.id}` : model.id}
              </option>
            ))}
          </optgroup>
        ))}
      </select>
      <input
        type="text"
        spellCheck={false}
        autoComplete="off"
        placeholder="也可手填模型 ID"
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
    </div>
  )
}

export function ApiSettingsDialog({
  open,
  onClose,
  onSaved
}: {
  open: boolean
  onClose: () => void
  onSaved: (message: string) => void
}) {
  const [draft, setDraft] = useState<ApiSettings>(createDefaultApiSettings)
  const [active, setActive] = useState<ApiProviderId>('qwen')
  const [busy, setBusy] = useState(false)
  const [downloadingId, setDownloadingId] = useState<string>('')
  const [testMessage, setTestMessage] = useState('')
  const [testOk, setTestOk] = useState<boolean | null>(null)
  const [query, setQuery] = useState('')
  /** 本地推理引擎的两级页面：引擎配置（路径/引擎/DLL）/ 模型列表（已装+可下载+依赖） */
  const [localTab, setLocalTab] = useState<'engine' | 'models'>('engine')
  const [maximized, toggleMaximized] = useMaximized('dialog:api')


  useEffect(() => {
    if (!open) return
    setTestMessage('')
    setTestOk(null)
    setQuery('')
    void window.desktop.getApiSettings().then((settings) => {
      setDraft(settings)
      setActive(settings.defaultProvider)
    })
  }, [open])

  useEffect(() => {
    if (!open) return
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape' && !busy && !downloadingId) onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [busy, downloadingId, onClose, open])

  useEffect(() => {
    if (!open) return
    return window.desktop.onLocalModelDownload((progress: LocalModelDownloadProgress) => {
      setTestMessage(progress.message || formatProgress(progress))
      setTestOk(progress.phase === 'error' ? false : progress.phase === 'done' ? true : null)
    })
  }, [open])

  const filtered = useMemo(() => {
    const keyword = query.trim().toLowerCase()
    if (!keyword) return API_PROVIDERS
    return API_PROVIDERS.filter((provider) =>
      [provider.name, provider.subtitle, provider.id, provider.group].some((text) =>
        text.toLowerCase().includes(keyword)
      )
    )
  }, [query])

  if (!open) return null

  const provider = getProviderDef(active)
  const config = draft.providers[active]

  const patchProvider = (id: ApiProviderId, updater: (current: ApiSettings['providers'][ApiProviderId]) => void): void => {
    setDraft((current) => {
      const next = {
        ...current,
        providers: {
          ...current.providers,
          [id]: {
            ...current.providers[id],
            fields: { ...current.providers[id].fields }
          }
        }
      }
      updater(next.providers[id])
      return next
    })
    setTestMessage('')
    setTestOk(null)
  }

  const setField = (key: string, value: string): void => {
    patchProvider(active, (current) => {
      current.fields[key] = value
      if (DERIVED_KEYS.has(key)) current.fields = applyDerivedFields(active, current.fields)
    })
  }

  const save = async (): Promise<void> => {
    setBusy(true)
    // 只记「哪些厂商被启用」，密钥本身绝不入日志
    uiAction('apiSettings', '保存 API 配置', {
      默认厂商: draft.defaultProvider,
      已启用: API_PROVIDER_IDS.filter((id) => draft.providers[id]?.enabled)
    })
    try {
      const saved = await window.desktop.saveApiSettings(draft)
      setDraft(saved)
      onSaved('API 配置已保存')
      onClose()
    } catch (error) {
      setTestOk(false)
      setTestMessage(uiFail('apiSettings', '保存 API 配置失败，本次修改不会生效', error))
    } finally {
      setBusy(false)
    }
  }

  const applyModels = (id: ApiProviderId, models: ApiModelInfo[], fetchedAt: string, source: 'live' | 'catalog'): void => {
    patchProvider(id, (current) => {
      current.models = models
      current.modelsFetchedAt = fetchedAt
      current.modelsSource = source
      for (const kind of kindsInModels(models)) {
        const field = MODEL_KIND_FIELD[kind]
        if (!current.fields[field]) {
          const first = modelsOfKind(models, kind)[0]
          if (first) current.fields[field] = first.id
        }
      }
    })
  }

  const pullModels = async (id: ApiProviderId): Promise<void> => {
    setBusy(true)
    setTestMessage(
      isLocalProvider(id)
        ? `正在扫描 ${getProviderDef(id).name} 本机模型…`
        : `正在从 ${getProviderDef(id).name} 官网拉取模型…`
    )
    setTestOk(null)
    try {
      const result = await window.desktop.listApiModels(id, draft)
      applyModels(id, result.models, result.fetchedAt, result.source)
      uiAction('apiSettings', '拉取模型列表完成', {
        provider: id,
        ok: result.ok,
        数量: result.models.length,
        // source=catalog 说明是官网文档兜底而非账号真实可见的模型
        来源: result.source
      })
      setTestOk(result.ok)
      setTestMessage(result.message)
    } catch (error) {
      setTestOk(false)
      setTestMessage(uiFail('apiSettings', '拉取模型列表失败', error, { provider: id }))
    } finally {
      setBusy(false)
    }
  }

  const pullAll = async (): Promise<void> => {
    setBusy(true)
    setTestOk(null)
    const notes: string[] = []
    try {
      for (const id of API_PROVIDER_IDS) {
        setTestMessage(`正在拉取 ${getProviderDef(id).name}…`)
        const result = await window.desktop.listApiModels(id, draft)
        applyModels(id, result.models, result.fetchedAt, result.source)
        notes.push(`${getProviderDef(id).name} ${result.models.length}`)
      }
      setTestOk(true)
      setTestMessage(`已更新全部厂商模型：${notes.join(' · ')}`)
    } catch (error) {
      setTestOk(false)
      setTestMessage(uiFail('apiSettings', '批量拉取模型失败，后面的厂商没有拉到', error, { 已完成: notes.length }))
    } finally {
      setBusy(false)
    }
  }

  const downloadModel = async (modelId: string): Promise<void> => {
    if (!isLocalProvider(active) || !isDownloadableLocalModel(active, modelId)) return
    setDownloadingId(modelId)
    setTestOk(null)
    setTestMessage(`开始下载 ${modelId}…`)
    try {
      const result = await window.desktop.downloadLocalModel(active, modelId, draft)
      if (result.models?.length) applyModels(active, result.models, result.fetchedAt || new Date().toISOString(), result.source || 'live')
      setTestOk(result.ok)
      setTestMessage(result.message)
    } catch (error) {
      setTestOk(false)
      setTestMessage(uiFail('apiSettings', '下载模型失败', error, { provider: active, modelId }))
    } finally {
      setDownloadingId('')
    }
  }

  const test = async (): Promise<void> => {
    setBusy(true)
    setTestMessage('正在检测…')
    setTestOk(null)
    try {
      uiAction('apiSettings', '点了连接检测', { provider: active })
      const result = await window.desktop.testApiProvider(active, draft)
      if (!result.ok) {
        // 主进程 apiSettings:test 里有完整原因，这里保证「用户看到的结论」也在日志里
        uiWarn('apiSettings', '连接检测未通过', { provider: active, message: result.message })
      }
      setTestOk(result.ok)
      setTestMessage(result.message)
    } catch (error) {
      setTestOk(false)
      setTestMessage(uiFail('apiSettings', '连接检测调用异常', error, { provider: active }))
    } finally {
      setBusy(false)
    }
  }

  /** 渲染一个分组里的模型卡片（按 ComfyUI 类目分组时复用同一套卡片） */
  const renderModelCards = (
    group: { key: string; label: string; models: ApiModelInfo[] },
    kind: ApiModelKind,
    showTier: boolean
  ): ReactElement => (
    <>
      {showTier ? <div className="api-dialog__tier">{group.label}</div> : null}
      {group.models.map((model) => {
        const selected = config.fields[MODEL_KIND_FIELD[kind]] === model.id
        const installed = model.ownedBy === 'installed'
        const canDownload = isLocalProvider(active) && isDownloadableLocalModel(active, model.id)
        return (
          <div
            key={model.id}
            className={`api-dialog__chip-wrap${selected ? ' is-on' : ''}${installed ? ' is-in' : ''}`}
          >
            <button
              type="button"
              className="api-dialog__chip"
              onClick={() => setField(MODEL_KIND_FIELD[kind], model.id)}
              title={[model.id, model.note].filter(Boolean).join(' · ')}
            >
              {model.name}
              {model.folder ? <em className="is-folder">{model.folder}</em> : null}
              {isComponentModel(model) ? <em>配套文件</em> : null}
              {installed ? <em className="is-in">已下载</em> : canDownload ? <em>未下载</em> : null}
              {model.vram != null ? <em className="is-vram">~{model.vram}G</em> : null}
              {model.license ? <em className="is-license">{model.license}</em> : null}
            </button>
            {/**
             * 选中的那个模型把说明摊开显示。
             *
             * 以前 note 只挂在 title 里，等于「要靠悬停才能发现」——
             * 而这些说明恰恰是最该看见的东西（需要哪个文本编码器、蒸馏版该用几步、
             * 是不是 gated 仓库）。全都摊开会太吵，所以只展开当前选中的那一个。
             */}
            {selected && model.note ? <p className="api-dialog__note">{model.note}</p> : null}
            {/* 依赖清单：这个模型还要哪些配套文件才能跑通 */}
            {model.requires?.length ? (
              <div className="api-dialog__deps">
                {model.requires.map((requirement) => (
                  <span
                    key={`${requirement.role}-${requirement.fileName}`}
                    className={`api-dialog__dep${requirement.present === false ? ' is-missing' : ''}`}
                    title={`${requirement.role}：${requirement.fileName}${requirement.present === false ? '（本机没有，需要下载）' : ''
                      }`}
                  >
                    {requirement.role} {requirement.present === false ? '缺' : '✓'}
                  </span>
                ))}
              </div>
            ) : null}
            {canDownload && !installed ? (
              <button
                type="button"
                className="api-dialog__dl"
                disabled={Boolean(downloadingId)}
                onClick={() => void downloadModel(model.id)}
              >
                {downloadingId === model.id ? '下载中' : '下载'}
              </button>
            ) : null}
          </div>
        )
      })}
    </>
  )

  return (
    <div className="api-dialog-backdrop" onPointerDown={() => !busy && onClose()}>
      <div
        className={`api-dialog${maximized ? ' is-max' : ''}`}
        role="dialog"
        aria-labelledby="api-dialog-title"
        onPointerDown={(event) => event.stopPropagation()}
      >
        <div
          className="api-dialog__head"
          onDoubleClick={(event) => {
            if (!(event.target as HTMLElement).closest('button, input, select, textarea')) toggleMaximized()
          }}
        >
          <div>
            <div className="api-dialog__title" id="api-dialog-title">
              API 配置
            </div>
            <p className="api-dialog__lead">
              管理云端密钥、本地 GPU 语音 / 抠像 / 文生图模型。密钥加密保存在本机；Whisper 走 CUDA，Sherpa 有 CUDA / CPU 两种，sd.cpp 支持 CUDA 12 与 Vulkan，抠像走 ONNX。模型和安装包里没带的引擎都可在此下载，不依赖 Python。
            </p>
          </div>
          <span className="win-head-tools">
            <MaximizeButton maximized={maximized} onToggle={toggleMaximized} />
            <button type="button" className="btn" onClick={onClose} disabled={busy || Boolean(downloadingId)}>
              关闭
            </button>
          </span>
        </div>

        <div className="api-dialog__toolbar">
          <label className="api-dialog__default">
            <span>默认厂商</span>
            <select
              value={draft.defaultProvider}
              onChange={(event) => {
                const next = event.target.value as ApiProviderId
                setDraft((current) => ({ ...current, defaultProvider: next }))
              }}
            >
              {API_PROVIDER_IDS.map((id) => (
                <option key={id} value={id}>
                  {getProviderDef(id).name}
                </option>
              ))}
            </select>
          </label>
          <input
            className="api-dialog__search"
            type="search"
            placeholder="搜索厂商…"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
          <button type="button" className="btn" onClick={() => void pullAll()} disabled={busy || Boolean(downloadingId)}>
            拉取全部模型
          </button>
          <span style={{ marginLeft: 'auto' }} />
          <ModelBundleButton
            draft={draft}
            disabled={busy || Boolean(downloadingId)}
            onModels={(id, result) => applyModels(id, result.models, result.fetchedAt || new Date().toISOString(), result.source || 'live')}
            onDefaults={(patch) => setDraft((current) => patch(current))}
          />
        </div>

        <div className="api-dialog__body">
          <aside className="api-dialog__nav">
            {filtered.map((item) => {
              const ready = providerConfigured(item.id, draft.providers[item.id])
              return (
                <button
                  type="button"
                  key={item.id}
                  className={`api-dialog__nav-item${item.id === active ? ' is-active' : ''}`}
                  onClick={() => {
                    setActive(item.id)
                    setTestMessage('')
                    setTestOk(null)
                  }}
                >
                  <span className={`api-dialog__dot${ready ? ' is-ready' : ''}`} />
                  <span className="api-dialog__nav-text">
                    <strong>{item.name}</strong>
                    <em>{item.group}</em>
                  </span>
                </button>
              )
            })}
          </aside>

          <section className="api-dialog__panel">
            <div className="api-dialog__panel-head">
              <div>
                <h2>{provider.name}</h2>
                <p>{provider.subtitle}</p>
              </div>
              <label className="api-dialog__enable">
                <input
                  type="checkbox"
                  checked={config.enabled}
                  onChange={(event) => {
                    const enabled = event.target.checked
                    patchProvider(active, (current) => {
                      current.enabled = enabled
                    })
                  }}
                />
                启用此厂商
              </label>
            </div>

            <div className="api-dialog__meta">
              <span>环境变量 {provider.envKey}</span>
              <button
                type="button"
                className="api-dialog__link"
                onClick={() => void window.desktop.openExternal(provider.consoleUrl)}
              >
                {provider.linkLabel || '打开控制台获取密钥'}
              </button>
            </div>

            {/* 本地推理引擎分两级页面：引擎配置（路径/引擎/DLL）与模型列表（已装/可下载 + 依赖） */}
            {isLocalProvider(active) ? (
              <div className="api-dialog__sub-tabs">
                <button
                  type="button"
                  className={`api-dialog__sub-tab${localTab === 'engine' ? ' is-on' : ''}`}
                  onClick={() => setLocalTab('engine')}
                >
                  引擎配置
                </button>
                <button
                  type="button"
                  className={`api-dialog__sub-tab${localTab === 'models' ? ' is-on' : ''}`}
                  onClick={() => setLocalTab('models')}
                >
                  模型列表
                  <em>{config.models.length}</em>
                </button>
              </div>
            ) : null}

            {!isLocalProvider(active) || localTab === 'engine' ? (
              <>
                {/* 安装包里没带的引擎（sherpa / sd CUDA 版 / CUDA 运行库）：放在最上面，新装的电脑第一眼就看得到 */}
                {/* key：换个引擎就是新的一块，上一个引擎的「已装好…」提示不会带过来 */}
                {active === 'sherpa' || active === 'sd' || active === 'yue' ? <EngineDownloads key={active} provider={active} /> : null}
                {active === 'lipsync' ? <LipSyncSettings /> : null}
                {active === 'audiounderstand' ? <AudioUnderstandSettings /> : null}

                <div className="api-dialog__fields">
                  {provider.fields
                    .filter((field) => !isDefaultModelField(field.key))
                    .map((field) => (
                      <label key={field.key} className="api-dialog__field">
                        <span>
                          {field.label}
                          {field.required ? <i>必填</i> : null}
                        </span>
                        <FieldControl
                          field={field}
                          value={config.fields[field.key] ?? ''}
                          onChange={(next) => setField(field.key, next)}
                        />
                        {field.hint ? <em>{field.hint}</em> : null}
                      </label>
                    ))}
                </div>

                {/* 图像生成引擎：目录规范（对齐 ComfyUI 的分类表），照着放就能被扫到 */}
                {active === 'sd' ? (
                  <div className="api-dialog__defaults">
                    <div className="api-dialog__defaults-title">目录规范（对齐 ComfyUI，可直接指向 ComfyUI 的 models 目录）</div>
                    <ul className="api-dialog__folder-guide">
                      {sdFolderGuideLines().map((line) => (
                        <li key={line}>{line}</li>
                      ))}
                    </ul>
                    <p className="api-dialog__catalog-note">
                      一句话记法：主模型放 <code>checkpoints</code>（或 <code>unet</code> / <code>diffusion_models</code>）；
                      文本编码器放 <code>text_encoders</code>（老版本叫 <code>clip</code>）；VAE 放 <code>vae</code>；
                      LoRA 放 <code>loras</code>；ControlNet 放 <code>controlnet</code>；参考图编辑的图像编码器放 <code>clip_vision</code>。
                      「模型列表」页每个模型下面会标出它还缺哪些文件。
                    </p>
                  </div>
                ) : null}

                <div className="api-dialog__defaults">
                  <div className="api-dialog__defaults-title">默认模型（按能力）</div>
                  <div className="api-dialog__fields">
                    {kindsInModels(config.models).map((kind) => {
                      const field = MODEL_KIND_FIELD[kind]
                      const options = modelsOfKind(config.models, kind)
                      return (
                        <label key={kind} className="api-dialog__field is-wide">
                          <span>{MODEL_KIND_LABELS[kind]}</span>
                          <ModelPicker
                            value={config.fields[field] ?? ''}
                            models={options}
                            placeholder={`选择${MODEL_KIND_LABELS[kind]}`}
                            onChange={(next) => setField(field, next)}
                          />
                        </label>
                      )
                    })}
                  </div>
                </div>
              </>
            ) : null}

            {!isLocalProvider(active) || localTab === 'models' ? (
              <>
                <div className="api-dialog__models-bar">
                  <span>
                    {config.models.length} 个模型 · {kindSummary(config.models)} ·{' '}
                    {isLocalProvider(active)
                      ? config.modelsSource === 'live'
                        ? '本机已下载 + 官方 GPU 目录'
                        : '官方 GPU 目录'
                      : config.modelsSource === 'live'
                        ? '官网接口 + 文档目录'
                        : '官网文档目录'}{' '}
                    ·{' '}
                    {formatFetchedAt(config.modelsFetchedAt)}
                  </span>
                  {isLocalProvider(active) ? (
                    <button
                      type="button"
                      className="btn"
                      onClick={() => {
                        const kinds = kindsInModels(config.models)
                        const id =
                          kinds.map((kind) => config.fields[MODEL_KIND_FIELD[kind]]).find(Boolean) ||
                          config.models[0]?.id
                        if (id) void downloadModel(id)
                      }}
                      disabled={busy || Boolean(downloadingId)}
                    >
                      {downloadingId ? `下载中 ${downloadingId}` : '下载默认模型'}
                    </button>
                  ) : null}
                  <button type="button" className="btn" onClick={() => void pullModels(active)} disabled={busy || Boolean(downloadingId)}>
                    {isLocalProvider(active) ? '扫描本机模型' : '拉取最新模型'}
                  </button>
                </div>

                <div className="api-dialog__catalog">
                  <p className="api-dialog__catalog-note">
                    模型按默认量化下的近似显存分档；显存为估算值，长视频 / 高分辨率请留余量。协议标签仅供参考，商用前请自行核对模型原始许可；标注「非商用」的模型不可用于商业服务。
                  </p>
                  {kindsInModels(config.models).map((kind) => {
                    const list = modelsOfKind(config.models, kind)
                    /**
                     * 图像生成（SD）：**行列表（表格）**
                     * 第一行是表头（模型 / 类型 + 各组件类目，来自 ComfyUI 的分类）；
                     * 之后每一行 = 一个主模型，右边的格子直接显示「用到的配套文件」或「缺什么」。
                     */
                    if (active === 'sd') {
                      /**
                       * 目录里的「组件·」条目（comp-*）单独成一段，不进家族分组。
                       *
                       * 以前它们和主模型混在一起按名字归家族：`comp-qwen-image-2.1-vae` 排进 Qwen-Image 2.1 组、
                       * 自己底下还列一排「需要 VAE / 文本编码器」；点一下就被设成默认出图模型；
                       * 下载完扫回来的是 `component:components/<文件>`，id 对不上，于是永远显示「未下载」。
                       */
                      const mains = list.filter((item) => !isComponentModel(item) && !isCatalogComponent(item))
                      const catalogComps = list.filter((item) => !isComponentModel(item) && isCatalogComponent(item))
                      const components = list.filter((item) => isComponentModel(item))
                      /**
                       * 「已下载」只认放在子目录（components / vae / text_encoders…）里的：出图只在子目录里找组件，
                       * 丢在模型目录根的那份挑不到。这种显示「未下载」、留着下载按钮 —— 点了会把它挪进 components/，不重下。
                       */
                      const localFiles = new Set(components.filter((item) => item.folder !== '模型目录根').map((item) => item.name.toLowerCase()))
                      // 先按家族分段（Flux / Z-Image / Ovis / Qwen-Image / Wan…），段内一个模型一行，
                      // 模型下面再一行一条列出它需要的配套（VAE / 文本编码器 / …）
                      const families = new Map<string, { label: string; need: string; models: ApiModelInfo[] }>()
                      for (const model of mains) {
                        const family = sdFamilyOf(model.id)
                        const bucket = families.get(family.key) ?? { label: family.label, need: family.need, models: [] }
                        bucket.models.push(model)
                        families.set(family.key, bucket)
                      }
                      const ordered = SD_FAMILIES.map((family) => family.key)
                        .map((key) => [key, families.get(key)] as const)
                        .filter((entry): entry is readonly [string, { label: string; need: string; models: ApiModelInfo[] }] =>
                          Boolean(entry[1])
                        )
                      return (
                        <div key={kind} className="sd-family-wrap">
                          {ordered.map(([key, family]) => (
                            <section key={key} className="sd-family">
                              <div className="sd-family__head">
                                {family.label}
                                <em>{family.models.length}</em>
                                <span className="sd-family__need">需要：{family.need}</span>
                              </div>
                              {family.models.map((model) => {
                                const selected = config.fields[MODEL_KIND_FIELD[kind]] === model.id
                                const installed = model.ownedBy === 'installed'
                                const canDownload =
                                  isLocalProvider(active) && isDownloadableLocalModel(active, model.id)
                                return (
                                  <div key={model.id} className="sd-family__model">
                                    <button
                                      type="button"
                                      className={`sd-row${selected ? ' is-on' : ''}`}
                                      onClick={() => setField(MODEL_KIND_FIELD[kind], model.id)}
                                      title={[model.id, model.note].filter(Boolean).join(' · ')}
                                    >
                                      <span className="sd-row__name">{model.name}</span>
                                      {model.folder ? <em className="is-folder">{model.folder}</em> : null}
                                      {installed ? <em className="is-in">已下载</em> : canDownload ? <em>未下载</em> : null}
                                      {/* 能直接出透明背景 PNG（AI 剪辑出贴纸 / 物件不用再抠像）：Qwen-Image 2.1 / Turbo */}
                                      {sdModelSupportsAlpha(model.id) ? (
                                        <em className="is-alpha" title="能直接出透明背景的 PNG：generate_asset 传 transparent，或画布上勾「透明背景」">
                                          透明 PNG
                                        </em>
                                      ) : null}
                                      {model.vram != null ? <em className="is-vram">~{model.vram}G</em> : null}
                                      {model.license ? <em className="is-license">{model.license}</em> : null}
                                    </button>
                                    {/* 选中才摊开说明：组件要求、蒸馏版的推荐步数、gated 之类 */}
                                    {selected && model.note ? (
                                      <p className="api-dialog__note">{model.note}</p>
                                    ) : null}
                                    {canDownload && !installed ? (
                                      <button
                                        type="button"
                                        className="api-dialog__dl"
                                        disabled={Boolean(downloadingId)}
                                        onClick={() => void downloadModel(model.id)}
                                      >
                                        {downloadingId === model.id ? '下载中' : '下载'}
                                      </button>
                                    ) : null}
                                    {/* 一行一条：这个模型需要哪些配套 */}
                                    <ul className="sd-reqs">
                                      {(() => {
                                        // 已下载的模型：本机扫描给出真实的 ✓/缺；
                                        // 只在下拉目录里的模型：按家族报「需要哪些」，但不盖章（不显示 ✓）
                                        const requirements =
                                          model.requires?.length
                                            ? model.requires
                                            : sdFamilyRequirementsOf(model.id)
                                        if (!requirements.length) {
                                          return (
                                            <li className="is-ok">
                                              <span className="sd-reqs__role">单文件</span>
                                              <span className="sd-reqs__file">不需要额外配套</span>
                                              <span className="sd-reqs__state">✓</span>
                                            </li>
                                          )
                                        }
                                        return requirements.map((requirement) => (
                                          <li
                                            key={`${requirement.role}-${requirement.fileName}`}
                                            className={
                                              requirement.present === false
                                                ? 'is-missing'
                                                : requirement.present === true
                                                  ? 'is-ok'
                                                  : 'is-unknown'
                                            }
                                            title={`${requirement.role}：${requirement.fileName}${requirement.present === undefined ? '（下载后用「扫描本机模型」会标出缺哪个）' : ''
                                              }`}
                                          >
                                            <span className="sd-reqs__role">{requirement.role}</span>
                                            <span className="sd-reqs__file">{requirement.fileName}</span>
                                            <span className="sd-reqs__state">
                                              {requirement.present === false ? '缺' : requirement.present === true ? '✓' : ''}
                                            </span>
                                          </li>
                                        ))
                                      })()}
                                    </ul>
                                  </div>
                                )
                              })}
                            </section>
                          ))}
                          {catalogComps.length ? (
                            <section className="sd-family sd-family--comps">
                              <div className="sd-family__head">
                                配套组件（单独补下载）
                                <em>{catalogComps.length}</em>
                                <span className="sd-family__need">主模型点「下载」会把它要的配套一起下好，这里只在缺某一件时单独补</span>
                              </div>
                              {catalogComps.map((model) => {
                                const pack = getLocalModelPack(active, model.id)
                                // 组件下完扫回来是 component:<目录>/<文件名>，按文件名对上才知道它在不在
                                const have = Boolean(pack && localFiles.has(pack.fileName.toLowerCase()))
                                const canDownload = isLocalProvider(active) && isDownloadableLocalModel(active, model.id)
                                return (
                                  <div key={model.id} className="sd-family__model">
                                    <span
                                      className="sd-row is-static"
                                      title={[model.id, pack?.fileName ? `存成 components/${pack.fileName}` : ''].filter(Boolean).join(' · ')}
                                    >
                                      <span className="sd-row__name">{model.name}</span>
                                      {have ? <em className="is-in">已下载</em> : canDownload ? <em>未下载</em> : null}
                                      {model.license ? <em className="is-license">{model.license}</em> : null}
                                    </span>
                                    {canDownload && !have ? (
                                      <button
                                        type="button"
                                        className="api-dialog__dl"
                                        disabled={Boolean(downloadingId)}
                                        onClick={() => void downloadModel(model.id)}
                                      >
                                        {downloadingId === model.id ? '下载中' : '下载'}
                                      </button>
                                    ) : null}
                                  </div>
                                )
                              })}
                            </section>
                          ) : null}
                          {components.length ? (
                            <p className="api-dialog__catalog-note">
                              本机已有的配套文件（{components.length} 个）：{components.map((item) => item.name).join('、')}
                            </p>
                          ) : null}
                        </div>
                      )
                    }
                    const groups = groupByVram(list.filter((item) => !isComponentModel(item)))
                    const anyVram = list.some((item) => item.vram != null)
                    return (
                      <div key={kind} className="api-dialog__kind">
                        <div className="api-dialog__kind-head">
                          {MODEL_KIND_LABELS[kind]}
                          <em>{list.length}</em>
                        </div>
                        <div className="api-dialog__kind-list">
                          {groups.map((group) => (
                            <Fragment key={group.key}>{renderModelCards(group, kind, anyVram)}</Fragment>
                          ))}
                        </div>
                      </div>
                    )
                  })}
                </div>
              </>
            ) : null}
          </section>
        </div>

        <div className="api-dialog__foot">
          <span className={`api-dialog__status${testOk === true ? ' is-ok' : testOk === false ? ' is-bad' : ''}`}>
            {testMessage}
          </span>
          <div className="api-dialog__actions">
            <button type="button" className="btn" onClick={() => void pullModels(active)} disabled={busy || Boolean(downloadingId)}>
              {isLocalProvider(active) ? '扫描本机模型' : '拉取最新模型'}
            </button>
            <button type="button" className="btn" onClick={() => void test()} disabled={busy || Boolean(downloadingId)}>
              测试连接
            </button>
            <button type="button" className="btn" onClick={onClose} disabled={busy || Boolean(downloadingId)}>
              取消
            </button>
            <button type="button" className="btn btn--primary" onClick={() => void save()} disabled={busy || Boolean(downloadingId)}>
              {busy || downloadingId ? '处理中…' : '保存'}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
