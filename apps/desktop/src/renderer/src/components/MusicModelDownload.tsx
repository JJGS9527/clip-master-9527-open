import { useEffect, useMemo, useState } from 'react'
import type { ApiModelInfo } from '../../../shared/apiSettings'
import {
  formatDownloadBytes,
  isDownloadableLocalModel,
  type LocalModelDownloadProgress
} from '../../../shared/localModelPacks'
import { uiAction, uiFail } from '../lib/uiLog'

/**
 * 歌词对齐要用到的模型。
 *
 * 放在音乐面板里就能下，省得为了对齐一次歌词跑去「API 配置」翻列表。
 * 走的是和那边**完全同一条链路**（`downloadLocalModel` + `onLocalModelDownload`），
 * 不是另写一套下载 —— 否则两处的落盘位置和校验行为迟早会不一致。
 */
type NeededModel = {
  id: string
  label: string
  /** 体积和「什么时候才需要它」 */
  note: string
  /** false = 只有开了「先分离人声」才需要 */
  alwaysNeeded: boolean
}

/** 体积是对 HF 实际发 HEAD 请求量到的，不是估的 */
const NEEDED: NeededModel[] = [
  {
    id: 'qwen3-forced-aligner-0.6b',
    label: 'Qwen3 强制对齐 0.6B',
    note: '1.05 GB · 对齐必需',
    alwaysNeeded: true
  },
  {
    id: 'htdemucs',
    label: 'HTDemucs 人声分离',
    note: '80 MB · 勾了「先分离人声」才需要',
    alwaysNeeded: false
  }
]

function progressText(progress: LocalModelDownloadProgress): string {
  if (progress.phase === 'extract') return progress.message || '解压中…'
  if (progress.total > 0) {
    return `${progress.percent}% · ${formatDownloadBytes(progress.received)} / ${formatDownloadBytes(progress.total)}`
  }
  return progress.message || '下载中…'
}

export function MusicModelDownload({
  models,
  musicModel,
  separateOn,
  onModels
}: {
  /** 父组件已经拉过的 yue 模型列表，避免这里再发一次 IPC */
  models: ApiModelInfo[]
  musicModel?: ApiModelInfo
  /** 当前是否开了「对齐前先分离人声」，决定分离模型算不算必需 */
  separateOn: boolean
  /** 下载完拿到的新列表回传给父组件，两边的「已安装」状态保持一致 */
  onModels: (models: ApiModelInfo[]) => void
}) {
  /** 真正扫到文件的才算已安装：官方目录补齐的条目 ownedBy 不是 installed */
  const installed = useMemo(
    () => new Set(models.filter((item) => item.ownedBy === 'installed').map((item) => item.id)),
    [models]
  )
  const [busyId, setBusyId] = useState('')
  const [progress, setProgress] = useState<Record<string, LocalModelDownloadProgress>>({})
  const [message, setMessage] = useState('')

  const needed = useMemo(() => musicModel
    ? [{ id: musicModel.id, label: musicModel.name, note: musicModel.license || '歌曲生成模型', alwaysNeeded: true }]
    : NEEDED, [musicModel])
  useEffect(() => {
    return window.desktop.onLocalModelDownload((item) => {
      if (!needed.some((need) => need.id === item.modelId)) return
      setProgress((prev) => ({ ...prev, [item.modelId]: item }))
    })
  }, [needed])

  const download = async (model: NeededModel): Promise<void> => {
    if (busyId) return
    setBusyId(model.id)
    setMessage(`开始下载 ${model.label}…`)
    uiAction('music', '从音乐面板下载模型', { modelId: model.id })
    try {
      const result = await window.desktop.downloadLocalModel('yue', model.id)
      if (result.models?.length) onModels(result.models)
      setMessage(result.message || (result.ok ? `${model.label} 下载完成` : `${model.label} 下载失败`))
      if (!result.ok) uiFail('music', '对齐模型下载未成功', undefined, { modelId: model.id, message: result.message })
    } catch (error) {
      setMessage(uiFail('music', '对齐模型下载异常', error, { modelId: model.id }))
    } finally {
      setBusyId('')
      setProgress((prev) => {
        const next = { ...prev }
        delete next[model.id]
        return next
      })
    }
  }

  return (
    <div className="msc-dl">
      {needed.map((model) => {
        const done = installed.has(model.id)
        const live = progress[model.id]
        const running = busyId === model.id
        const downloadable = isDownloadableLocalModel('yue', model.id)
        // 没开分离时，分离模型只是「可选」，不该显示成缺东西
        const dim = !model.alwaysNeeded && !separateOn
        return (
          <div key={model.id} className={`msc-dl__row${dim ? ' is-dim' : ''}`}>
            <div className="msc-dl__text">
              <strong>{model.label}</strong>
              <em>{running && live ? progressText(live) : model.note}</em>
            </div>
            {done ? (
              <span className="msc-dl__done" title="模型目录里已经有这个文件">
                已安装
              </span>
            ) : downloadable ? (
              <button
                type="button"
                className="btn"
                disabled={Boolean(busyId)}
                title={running ? '正在下载' : `下载到「API 配置 → audio.cpp」设置的模型目录`}
                onClick={() => void download(model)}
              >
                {running ? '下载中…' : '下载'}
              </button>
            ) : (
              <span className="msc-dl__done" title="这个模型没有配下载源，需要手动放进模型目录">
                需手动
              </span>
            )}
            {running && live && live.total > 0 ? (
              <div className="msc-dl__bar" style={{ width: `${Math.min(100, live.percent)}%` }} />
            ) : null}
          </div>
        )
      })}
      {message ? <p className="msc-gen__msg">{message}</p> : null}
    </div>
  )
}
