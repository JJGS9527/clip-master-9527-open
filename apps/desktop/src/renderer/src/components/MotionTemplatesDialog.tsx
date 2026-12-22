/**
 * 素材库「.motion 模板」窗口：导入 MotionGit 的 .motion 视频模板、看导入过的模板、交给 AI 制作、删除。
 *
 * 模板不由本软件渲染：出片靠模板自己的运行脚本（个人包走随包官方助手），主进程准备环境（随软件带的 Node 22、
 * ffmpeg 转接器、本机 Chrome / Edge），见 main/motionTemplates.ts。制作流程（读说明 → 放素材 → 写参数 → 预览 → 出片）
 * 由 AI 照模板自己的 guide.json 走，所以这里的「用 AI 制作」只是把一句请求填进对话框。
 *
 * 也能把 .motion 文件直接拖进素材库（MediaLibrary 拖放时分流到这里的 importMotionPaths）。
 * 挂到 body 上：素材库在可停靠面板里，fixed 定位会被带 transform 的容器困住（同 SkillStyleGallery）。
 */
import { useCallback, useEffect, useRef, useState, type DragEvent, type ReactElement } from 'react'
import { createPortal } from 'react-dom'
import type { MotionTemplateInfo } from '../../../shared/motionTemplate'
import { droppedFilePaths, isFileDrag } from '../lib/dnd'
import { uiAction, uiFail } from '../lib/uiLog'
import { openWindow } from '../lib/windowOpeners'
import { useAgent } from '../store/agentStore'

type HostState = { ok: boolean; message: string; notes: string[] } | null
export type ImportNote = { file: string; ok: boolean; text: string }

const fileName = (path: string): string => path.split(/[\\/]/).pop() ?? path

/** 导入一批 .motion（拖放和对话框共用），返回每个文件的结果 */
export async function importMotionPaths(paths: string[]): Promise<ImportNote[]> {
  const notes: ImportNote[] = []
  for (const path of paths) {
    const r = await window.desktop.motionImport(path).catch((error: unknown) => ({ ok: false as const, message: error instanceof Error ? error.message : String(error) }))
    if (r.ok) {
      notes.push({ file: fileName(path), ok: true, text: `已导入「${r.info.name}」${r.warnings.length ? `：${r.warnings.join('；')}` : ''}` })
      uiAction('motion', '导入 .motion 模板', { key: r.info.key, 运行方式: r.info.profile, 核心: r.info.protection })
    } else {
      notes.push({ file: fileName(path), ok: false, text: r.message })
      uiFail('motion', '导入 .motion 模板失败', undefined, { file: path, 原因: r.message })
    }
  }
  return notes
}

/** 「用 AI 制作」：在对话输入框里填一句请求（原来的字留着），打开对话窗口 */
function askAi(t: MotionTemplateInfo): void {
  const agent = useAgent.getState()
  const line = `用 MotionGit 模板「${t.name}」（模板键 ${t.key}）把时间线上的口播做成视频：`
  const rest = agent.draft.replace(/^用 MotionGit 模板「[^\n]*\n?/, '')
  agent.setDraft(rest.trim() ? `${line}\n${rest}` : line)
  agent.setSideTab('chats')
  openWindow('chat')
  requestAnimationFrame(() => {
    const input = document.querySelector<HTMLTextAreaElement>('.agent-composer__row textarea')
    if (!input) return
    input.focus()
    input.setSelectionRange(input.value.length, input.value.length)
  })
}

const PROTECTION: Record<MotionTemplateInfo['protection'], string> = {
  open: '公开核心 · 可离线',
  protected: '加密核心 · 第一次制作要联网解锁',
  none: '作者源码包'
}

export function MotionTemplatesDialog({ onClose, initialNotes }: { onClose: () => void; initialNotes?: ImportNote[] }): ReactElement {
  const [list, setList] = useState<MotionTemplateInfo[] | null>(null)
  const [host, setHost] = useState<HostState>(null)
  const [busy, setBusy] = useState(false)
  const [notes, setNotes] = useState<ImportNote[]>(initialNotes ?? [])
  const [open, setOpen] = useState<string | null>(null)
  const closeRef = useRef<HTMLButtonElement>(null)

  const refresh = useCallback(async (): Promise<void> => {
    try {
      setList(await window.desktop.motionList())
    } catch (error) {
      uiFail('motion', '读模板列表失败', error)
      setList([])
    }
  }, [])

  useEffect(() => {
    closeRef.current?.focus({ preventScroll: true })
    void refresh()
    window.desktop
      .motionStatus()
      .then(setHost)
      .catch((error: unknown) => setHost({ ok: false, message: error instanceof Error ? error.message : String(error), notes: [] }))
  }, [refresh])

  useEffect(() => {
    const onKey = (event: KeyboardEvent): void => {
      if (event.key !== 'Escape' || event.defaultPrevented || busy) return
      event.preventDefault()
      onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [busy, onClose])

  const runImport = async (paths: string[]): Promise<void> => {
    if (!paths.length) return
    setBusy(true)
    setNotes([{ file: '', ok: true, text: `正在导入 ${paths.length} 个模板（大的包要拷一会儿）…` }])
    try {
      setNotes(await importMotionPaths(paths))
      await refresh()
    } finally {
      setBusy(false)
    }
  }
  const pick = async (): Promise<void> => {
    const paths = await window.desktop.motionPick().catch(() => [] as string[])
    await runImport(paths)
  }
  const remove = async (t: MotionTemplateInfo): Promise<void> => {
    const choice = await window.desktop.confirmDialog({
      title: '删除 .motion 模板',
      message: `删除模板「${t.name}」？`,
      detail: '只删软件里装的这份模板；做过的制作实例、已经出的成片和素材库里的视频都不动。要再用就重新导入原来的 .motion 文件。',
      buttons: ['删除', '取消'],
      defaultId: 1,
      cancelId: 1,
      type: 'question'
    })
    if (choice !== 0) return
    const r = await window.desktop.motionRemove(t.key)
    setNotes([{ file: '', ok: r.ok, text: r.message }])
    await refresh()
  }
  const onDrop = (event: DragEvent<HTMLDivElement>): void => {
    if (!isFileDrag(event.dataTransfer)) return
    event.preventDefault()
    const paths = droppedFilePaths(event.dataTransfer).filter((p) => /\.motion$/i.test(p))
    if (!paths.length) {
      setNotes([{ file: '', ok: false, text: '拖进来的不是 .motion 文件' }])
      return
    }
    void runImport(paths)
  }

  return createPortal(
    <div
      className="music-dialog__backdrop"
      onPointerDown={(event) => {
        if (event.target === event.currentTarget && !busy) onClose()
      }}
    >
      <div
        className="music-dialog motion-tpl"
        role="dialog"
        aria-modal="true"
        aria-labelledby="motion-tpl-title"
        onDragOver={(event) => event.preventDefault()}
        onDrop={onDrop}
      >
        <header className="music-dialog__head">
          <strong id="motion-tpl-title">.motion 模板（MotionGit）</strong>
          <span className="win-head-tools">
            <button type="button" className="btn btn--primary" onClick={() => void pick()} disabled={busy}>
              导入 .motion…
            </button>
            <button ref={closeRef} type="button" className="btn" onClick={onClose} disabled={busy}>
              关闭
            </button>
          </span>
        </header>
        <p className="hint motion-tpl__intro">
          motiongit.com 下载的 .motion 视频模板（ZIP 包，不是 Apple Motion 工程）。导入后点「用 AI 制作」，AI 照模板自己的说明放素材、写参数、出预览和成片，成片自动进素材库。
          出片靠模板自带的制作脚本，用随软件带的 Node 和本机的 Chrome / Edge；也可以把 .motion 文件直接拖到这里或素材库里。
        </p>
        <div className={`motion-tpl__host${host && !host.ok ? ' is-bad' : ''}`}>
          {host ? (
            <>
              <strong>{host.ok ? '本机能跑 .motion 模板' : `还不能跑：${host.message}`}</strong>
              {host.notes.length ? <span>{host.notes.join(' · ')}</span> : null}
            </>
          ) : (
            <span>正在检查本机环境…</span>
          )}
        </div>
        {notes.length ? (
          <ul className="motion-tpl__notes">
            {notes.map((n, i) => (
              <li key={i} className={n.ok ? '' : 'is-bad'}>
                {n.file ? <b>{n.file}：</b> : null}
                {n.text}
              </li>
            ))}
          </ul>
        ) : null}
        <div className="motion-tpl__list">
          {list === null ? (
            <p className="hint">读取中…</p>
          ) : !list.length ? (
            <p className="hint">还没有导入过模板：点右上角「导入 .motion…」，或者把 .motion 文件拖进来。</p>
          ) : (
            list.map((t) => (
              <section key={t.key} className="motion-tpl__card">
                <div className="motion-tpl__row">
                  <div className="motion-tpl__title">
                    <strong>{t.name}</strong>
                    <span>
                      v{t.version} · {t.profile} · {PROTECTION[t.protection]} · {(t.bytes / 1048576).toFixed(1)} MB
                    </span>
                  </div>
                  <span className="win-head-tools">
                    <button
                      type="button"
                      className="btn btn--primary btn--mini"
                      onClick={() => {
                        // 先关窗口再开对话：不关的话这个窗口盖在对话窗口上面，输入框点不到
                        onClose()
                        askAi(t)
                      }}
                      title="在对话输入框里填好请求，补上要求后发送"
                    >
                      用 AI 制作
                    </button>
                    <button type="button" className="btn btn--mini" onClick={() => setOpen(open === t.key ? null : t.key)} aria-expanded={open === t.key}>
                      {open === t.key ? '收起说明' : '说明'}
                    </button>
                    <button type="button" className="btn btn--mini" onClick={() => void remove(t)}>
                      删除
                    </button>
                  </span>
                </div>
                {open === t.key ? <pre className="motion-tpl__doc">{t.startHere || '（包里没有 00-START-HERE.md / README.md）'}</pre> : null}
              </section>
            ))
          )}
        </div>
        <footer className="music-dialog__foot">
          <span className="music-dialog__msg">模板、字体、音乐各有各的许可（见模板说明）；加密模板解锁会用你账号的 Key 联网，AI 会先问你。</span>
        </footer>
      </div>
    </div>,
    document.body
  )
}
