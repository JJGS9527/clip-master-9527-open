import { useCallback, useEffect, useRef, useState, type ReactElement } from 'react'
import { CAPTION_SHORT_SEC, type CaptionItem, type CaptionProgress } from '../../../shared/audioUnderstand'
import { SFX_TAG_DESCRIPTION_MAX, type SfxTagWriteResult } from '../../../shared/sfxTags'
import { captionReady, ensureClapStatus, onClapStatusChange, refreshClapStatus } from '../lib/sfxClap'
import { decodeAudioFile, playAudioBuffer, stopPreview, unlockAudio } from '../lib/sfx/client'
import { desktopCall, uiFail } from '../lib/uiLog'
import { useSfx } from '../store/sfxStore'

export type CaptionFile = { path: string; fileName: string; title: string; description: string }

type Row = {
  file: CaptionFile
  item: CaptionItem | null
  text: string
  checked: boolean
  showEn: boolean
  save: { ok: boolean; message: string } | null
}

/** 右键「用 AI 写描述」能不能用：读一次状态，状态变了重画；返回 [能用, 重读] */
export function useCaptionReady(): [boolean, () => void] {
  const [ready, setReady] = useState(captionReady)
  useEffect(() => {
    const off = onClapStatusChange(() => setReady(captionReady()))
    void ensureClapStatus().then(() => setReady(captionReady()))
    return off
  }, [])
  const refresh = useCallback(() => void refreshClapStatus().then(() => setReady(captionReady())), [])
  return [ready, refresh]
}

/**
 * 右键「用 AI 写描述」：听音模型（Qwen3-Omni-Captioner）写英文描述，再用对话模型改写成中文三句（main/audioCaption.ts）。
 * 写完先在这里给用户看、可以改；点「写进文件」才逐个用 sfxTagsWrite 写进音频文件自带的描述（名称不变、文件名不变）。
 * 外部资产「音效」和「无版权音效」页共用。
 */
export function SfxCaptionDialog({
  files,
  onClose,
  onSaved
}: {
  files: CaptionFile[]
  onClose: () => void
  /** 写成了至少一个就调（页面重读清单）；全部写成时对话框随后关掉 */
  onSaved: (results: SfxTagWriteResult[]) => void
}): ReactElement {
  const jobId = useRef(`cap-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`)
  const [rows, setRows] = useState<Row[]>(() => files.map((file) => ({ file, item: null, text: '', checked: true, showEn: false, save: null })))
  const [progress, setProgress] = useState<CaptionProgress | null>(null)
  const [running, setRunning] = useState(true)
  const [cancelling, setCancelling] = useState(false)
  const [runMessage, setRunMessage] = useState('')
  const [saving, setSaving] = useState(false)
  const runningRef = useRef(true)
  const volume = useSfx((s) => s.previewVolume)

  useEffect(() => {
    const id = jobId.current
    const off = window.desktop.onCaptionProgress((p) => {
      if (p.jobId === id) setProgress(p)
    })
    void desktopCall('sfx', 'captionRun', () => window.desktop.captionRun({ jobId: id, paths: files.map((f) => f.path) }), {
      data: { 个数: files.length },
      summarize: (value) => ({ ok: value.ok, message: value.message, 写成: value.items.filter((x) => x.en).length })
    })
      .then((result) => {
        const byPath = new Map(result.items.map((item) => [item.path, item]))
        setRows((prev) =>
          prev.map((row) => {
            const item = byPath.get(row.file.path) ?? null
            const text = (item?.zh || item?.en || '').slice(0, SFX_TAG_DESCRIPTION_MAX)
            return { ...row, item, text, checked: Boolean(text) }
          })
        )
        setRunMessage(result.message)
      })
      .catch((error: unknown) => setRunMessage(uiFail('sfx', '听音写描述失败', error)))
      .finally(() => {
        runningRef.current = false
        setRunning(false)
        setCancelling(false)
      })
    return () => {
      off()
      if (runningRef.current) void window.desktop.captionCancel(id).catch(() => undefined)
    }
    // 打开时跑一次
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const close = (): void => {
    if (saving) return
    stopPreview()
    onClose()
  }

  useEffect(() => {
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape' && !saving && !running) {
        event.stopPropagation()
        close()
      }
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  })

  const cancel = (): void => {
    if (!running) {
      close()
      return
    }
    setCancelling(true)
    void window.desktop.captionCancel(jobId.current).catch((error: unknown) => uiFail('sfx', '取消听音写描述失败', error))
  }

  const patch = (index: number, next: Partial<Row>): void => setRows((prev) => prev.map((row, i) => (i === index ? { ...row, ...next } : row)))

  const play = async (path: string): Promise<void> => {
    await unlockAudio()
    try {
      const buffer = await decodeAudioFile(path)
      if (buffer) playAudioBuffer(buffer, volume)
    } catch (error) {
      uiFail('sfx', '试听失败', error, { path })
    }
  }

  const todo = rows.filter((row) => row.checked && row.text.trim() && !row.save?.ok)

  const save = async (): Promise<void> => {
    if (saving || running || !todo.length) return
    setSaving(true)
    stopPreview()
    const results: SfxTagWriteResult[] = []
    let allOk = true
    for (let i = 0; i < rows.length; i += 1) {
      const row = rows[i]
      if (!row.checked || !row.text.trim() || row.save?.ok) continue
      try {
        const result = await desktopCall('sfx', 'sfxTagsWrite', () => window.desktop.sfxTagsWrite({ path: row.file.path, title: row.file.title, description: row.text.trim() }), {
          data: { path: row.file.path, 来源: 'AI 写描述' },
          summarize: (value) => ({ ok: value.ok, message: value.message })
        })
        patch(i, { save: { ok: result.ok, message: result.ok ? '已写进文件' : result.message } })
        if (result.ok) results.push(result)
        else allOk = false
      } catch (error) {
        allOk = false
        patch(i, { save: { ok: false, message: uiFail('sfx', 'AI 描述写进文件失败', error, { path: row.file.path }) } })
      }
    }
    setSaving(false)
    if (results.length) onSaved(results)
    if (allOk) onClose()
  }

  const total = progress?.total ?? files.length
  const done = progress?.done ?? 0
  let status = ''
  if (running) {
    const step = progress?.phase === 'rewrite' ? '' : `第 ${Math.min(done + 1, total)}/${total} 个 · `
    status = cancelling ? '正在停下（写完手上这一个就停）…' : `${step}${progress?.message ?? '正在准备…'}`
  }

  return (
    <div className="export-dialog-backdrop" onPointerDown={() => (!running && !saving ? close() : undefined)}>
      <div
        className="export-dialog sfx-caption-dialog"
        role="dialog"
        aria-labelledby="sfx-caption-dialog-title"
        onPointerDown={(event) => event.stopPropagation()}
      >
        <div className="export-dialog__title" id="sfx-caption-dialog-title">
          用 AI 写描述（{files.length} 个）
        </div>
        <p className="export-dialog__hint">
          听音模型听一遍写英文描述，再用你配的对话模型改写成中文三句。先看、可以改，点「写进文件」才写进音频文件自带的描述（名称和文件名不变）。
        </p>
        {running ? (
          <div className="export-dialog__progress sfx-caption-dialog__progress" role="status">
            <div className="export-dialog__bar" style={{ width: `${total ? Math.round((done / total) * 100) : 0}%` }} />
            <span style={{ position: 'relative' }}>{status}</span>
          </div>
        ) : runMessage ? (
          <p className="export-dialog__sub sfx-caption-dialog__result">{runMessage}</p>
        ) : null}
        <div className="export-dialog__list sfx-caption-dialog__list">
          {rows.map((row, index) => {
            const item = row.item
            return (
              <div key={row.file.path} className="sfx-caption-row" data-caption-path={row.file.path}>
                <div className="sfx-caption-row__head">
                  <input
                    type="checkbox"
                    checked={row.checked}
                    disabled={running || saving || !row.text.trim() || Boolean(row.save?.ok)}
                    onChange={(event) => patch(index, { checked: event.target.checked })}
                    aria-label={`写进「${row.file.fileName}」`}
                  />
                  <span className="export-dialog__name" title={row.file.path}>
                    {row.file.fileName}
                  </span>
                  <button type="button" className="btn btn--mini" onClick={() => void play(row.file.path)}>
                    试听
                  </button>
                </div>
                <p className="sfx-caption-row__old">现有描述：{row.file.description || '（没有）'}</p>
                {item?.error ? <p className="asset-note ext-warn">没写成：{item.error}</p> : null}
                {!item && running ? <p className="sfx-caption-row__old">等待中…</p> : null}
                {item && !item.error ? (
                  <>
                    {item.short ? (
                      <p className="export-dialog__warn sfx-caption-row__short">不到 {CAPTION_SHORT_SEC} 秒，模型常写错，请试听核对</p>
                    ) : null}
                    {item.note ? <p className="sfx-caption-row__old">{item.note}</p> : null}
                    <textarea
                      className="sfx-caption-row__text"
                      rows={3}
                      value={row.text}
                      maxLength={SFX_TAG_DESCRIPTION_MAX}
                      disabled={saving || Boolean(row.save?.ok)}
                      onChange={(event) => patch(index, { text: event.target.value, checked: Boolean(event.target.value.trim()) })}
                    />
                    {item.zh ? (
                      <button type="button" className="sfx-caption-row__toggle" onClick={() => patch(index, { showEn: !row.showEn })}>
                        {row.showEn ? '收起英文原文' : '看英文原文'}
                      </button>
                    ) : null}
                    {row.showEn ? <p className="sfx-caption-row__old">{item.en}</p> : null}
                  </>
                ) : null}
                {row.save ? (
                  <p className={row.save.ok ? 'sfx-caption-row__ok' : 'asset-note ext-warn'} role={row.save.ok ? undefined : 'alert'}>
                    {row.save.message}
                  </p>
                ) : null}
              </div>
            )
          })}
        </div>
        <div className="export-dialog__actions">
          <button type="button" className="btn" onClick={cancel} disabled={saving || cancelling}>
            {running ? '取消' : '关闭'}
          </button>
          <button type="button" className="btn btn--primary sfx-caption-dialog__save" disabled={running || saving || !todo.length} onClick={() => void save()}>
            {saving ? '写入中…' : `写进文件（${todo.length} 个）`}
          </button>
        </div>
      </div>
    </div>
  )
}
