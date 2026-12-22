import { useEffect, useState, type ReactElement } from 'react'
import { SFX_RENAME_FILE_WITH_TITLE, SFX_TAG_DESCRIPTION_MAX, SFX_TAG_TITLE_MAX, type SfxTagWriteResult } from '../../../shared/sfxTags'
import { desktopCall, uiFail } from '../lib/uiLog'

/**
 * 右键「编辑名称和描述」：把音效的名称 / 描述直接写进音频文件自带的标签（主进程 sfxTags:write，ffmpeg -c copy 不重新编码）。
 * 外部资产「音效」和「无版权音效」页共用。写不成（只读、被占用、格式不支持）时原因显示在对话框里，对话框不关。
 */
export function SfxMetaDialog({
  path,
  fileName,
  title,
  description,
  onClose,
  onSaved
}: {
  path: string
  fileName: string
  title: string
  description: string
  onClose: () => void
  onSaved: (result: SfxTagWriteResult) => void
}): ReactElement {
  const [name, setName] = useState(title)
  const [desc, setDesc] = useState(description)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape' && !saving) {
        event.stopPropagation()
        onClose()
      }
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [onClose, saving])

  const save = async (): Promise<void> => {
    if (saving) return
    setSaving(true)
    setError('')
    try {
      const result = await desktopCall('sfx', 'sfxTagsWrite', () => window.desktop.sfxTagsWrite({ path, title: name, description: desc }), {
        data: { path },
        summarize: (value) => ({ ok: value.ok, message: value.message })
      })
      if (result.ok) onSaved(result)
      else setError(result.message)
    } catch (err) {
      setError(uiFail('sfx', '写音效名称和描述失败', err, { path }))
    } finally {
      setSaving(false)
    }
  }

  return (
    <div
      className="export-dialog-backdrop"
      onPointerDown={() => {
        if (!saving) onClose()
      }}
    >
      <div className="export-dialog" role="dialog" aria-labelledby="sfx-meta-dialog-title" onPointerDown={(event) => event.stopPropagation()}>
        <div className="export-dialog__title" id="sfx-meta-dialog-title">
          编辑名称和描述
        </div>
        <p className="export-dialog__hint">
          直接写进音频文件自带的信息（不重新编码）；{SFX_RENAME_FILE_WITH_TITLE ? '文件名会跟着改成新名称。' : '文件名不变。'}
        </p>
        <div className="export-dialog__item">
          <span className="export-dialog__name">{fileName}</span>
        </div>
        <label className="music-dialog__field">
          <span>名称</span>
          <input
            value={name}
            maxLength={SFX_TAG_TITLE_MAX}
            autoFocus
            disabled={saving}
            onChange={(event) => setName(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') void save()
            }}
          />
        </label>
        <label className="music-dialog__field">
          <span>描述</span>
          <textarea rows={4} value={desc} maxLength={SFX_TAG_DESCRIPTION_MAX} disabled={saving} onChange={(event) => setDesc(event.target.value)} />
        </label>
        {error ? (
          <p className="asset-note ext-warn" role="alert">
            {error}
          </p>
        ) : null}
        <div className="export-dialog__actions">
          <button type="button" className="btn" onClick={onClose} disabled={saving}>
            取消
          </button>
          <button type="button" className="btn btn--primary" disabled={saving} onClick={() => void save()}>
            {saving ? '写入中…' : '保存'}
          </button>
        </div>
      </div>
    </div>
  )
}
