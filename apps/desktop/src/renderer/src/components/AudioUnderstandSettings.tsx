import { useEffect, useState, type ReactElement } from 'react'
import type { AudioModelDownloadProgress, AudioModelsStatus, AudioModelWhich } from '../../../shared/audioUnderstand'
import { uiAction, uiFail } from '../lib/uiLog'

const size = (bytes: number): string => (bytes >= 1e9 ? `${(bytes / 1e9).toFixed(1)} GB` : `${Math.round(bytes / 1048576)} MB`)

/**
 * 「API 配置 → 听音模型 → 引擎配置」最上面那块：CLAP 和描述模型各一张卡片（装没装、缺哪些文件、下载和进度）。
 * 模型不打进安装包，在这里下到「模型目录」；没装时音效搜索 / 写描述这些功能是灰的，提示到这里下载。
 */
export function AudioUnderstandSettings(): ReactElement {
  const [status, setStatus] = useState<AudioModelsStatus | null>(null)
  const [progress, setProgress] = useState<Partial<Record<AudioModelWhich, AudioModelDownloadProgress>>>({})
  const [busy, setBusy] = useState<Partial<Record<AudioModelWhich, boolean>>>({})
  const [message, setMessage] = useState('')

  const refresh = async (): Promise<void> => {
    try {
      const st = await window.desktop.audioModelsStatus()
      setStatus(st)
      setBusy((cur) => ({ ...cur, clap: cur.clap || st.clap.downloading, caption: cur.caption || st.caption.downloading }))
    } catch (error) {
      setMessage(uiFail('audiounderstand', '读听音模型状态失败', error))
    }
  }

  useEffect(() => {
    void refresh()
    return window.desktop.onAudioModelsDownloadProgress((p) => setProgress((cur) => ({ ...cur, [p.which]: p })))
  }, [])

  const download = async (which: AudioModelWhich): Promise<void> => {
    setBusy((cur) => ({ ...cur, [which]: true }))
    setMessage('')
    uiAction('audiounderstand', '下载听音模型', { which })
    try {
      const result = await window.desktop.audioModelsDownload(which)
      setStatus(result.status)
      setMessage(result.message)
    } catch (error) {
      setMessage(uiFail('audiounderstand', '下载听音模型失败', error))
    } finally {
      setBusy((cur) => ({ ...cur, [which]: false }))
      setProgress((cur) => ({ ...cur, [which]: undefined }))
    }
  }

  const bar = (which: AudioModelWhich): ReactElement | null => {
    const p = progress[which]
    if (!busy[which] || !p) return null
    return (
      <>
        <div className="track-progress" title={p.message}>
          <span style={{ width: `${p.percent}%` }} />
        </div>
        <p className="hint">{p.message}</p>
      </>
    )
  }

  const clap = status?.clap
  const cap = status?.caption
  return (
    <div className="api-dialog__defaults" data-audio-understand>
      <div className="api-dialog__defaults-title">CLAP（音效搜索 / 归类 / AI 按声音挑音效）</div>
      {clap ? (
        <div className="api-dialog__fields" data-model="clap">
          <p className={`hint${clap.installed ? '' : ' hint--warn'}`} data-state={clap.installed ? 'installed' : 'missing'}>
            {clap.installed
              ? `已装好（${size(clap.bytes)}，CPU 跑、不占显存）。已建声音索引 ${clap.indexed} 条`
              : `还没下载：缺 ${clap.missing.length} 个文件（${clap.missing.map((m) => m.split('/').pop()).join('、')}），共约 ${size(clap.bytes)}`}
          </p>
          {bar('clap')}
          {!clap.installed || busy.clap ? (
            <span>
              <button type="button" className="btn" disabled={Boolean(busy.clap)} onClick={() => void download('clap')}>
                {busy.clap ? '下载中…' : '下载 CLAP'}
              </button>
            </span>
          ) : null}
          <p className="api-dialog__catalog-note">
            LAION larger_clap_general 的 ONNX 版（Hugging Face Xenova/larger_clap_general，Apache 2.0），国内走 hf-mirror。评测：英文查询前 5 条命中 66.7%，自动归类前 3 类含正确的
            75%；只认英文，中文查询会先翻成英文再搜。
          </p>
        </div>
      ) : (
        <p className="hint">正在检查…</p>
      )}
      <div className="api-dialog__defaults-title">描述模型（右键「用 AI 写描述」）</div>
      {cap ? (
        <div className="api-dialog__fields" data-model="caption">
          <p className={`hint${cap.installed ? '' : ' hint--warn'}`} data-state={cap.installed ? 'installed' : 'missing'}>
            {cap.installed ? `已装好（${size(cap.bytes)}）` : `还没下载：缺 ${cap.missing.length} 个文件，共约 ${size(cap.bytes)}`}
          </p>
          <p className={`hint${cap.engineOk ? '' : ' hint--warn'}`}>
            {cap.engineOk ? `运行引擎：${cap.engineDir}（软件带的 llama.cpp）` : '没找到软件带的 llama.cpp（llama-server.exe），写描述用不了'}
          </p>
          {cap.message ? <p className="hint hint--warn">{cap.message}</p> : null}
          {bar('caption')}
          {!cap.installed || busy.caption ? (
            <span>
              <button type="button" className="btn" disabled={Boolean(busy.caption)} onClick={() => void download('caption')}>
                {busy.caption ? '下载中…' : '下载描述模型'}
              </button>
            </span>
          ) : null}
          <p className="api-dialog__catalog-note">
            Qwen3-Omni-30B-A3B-Captioner Q4_K_M（GGUF，Apache 2.0，约 20 GB），要显存 8–9 GB + 内存约 12 GB；写描述时和配音、出图排队，用完就关掉释放显存。
            只提供这一个：评测写对率 34%、短设计音效 39%；MiDashengLM-7B 是 20% / 13%，而且要装 Python 运行时，所以不提供。
          </p>
        </div>
      ) : null}
      <span>
        <button type="button" className="btn" onClick={() => void refresh()}>
          重新检查
        </button>
      </span>
      {message ? <p className="hint">{message}</p> : null}
    </div>
  )
}
