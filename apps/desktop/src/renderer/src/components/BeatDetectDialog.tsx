import { useState } from 'react'
import type { Asset, Clip } from '@kb/project-schema'
import { detectBeats, isAiBeatMethod } from '../lib/beatDetect'
import { useEditor } from '../store'
import { useSettings, type BeatMethod } from '../store/settingsStore'

export function BeatDetectDialog({ clipId, onClose }: { clipId: string | null; onClose: () => void }) {
  const project = useEditor((state) => state.project)
  const beat = useSettings((state) => state.beat)
  const setBeat = useSettings((state) => state.setBeat)
  const [method, setMethod] = useState<BeatMethod>(beat.method)
  /** 这次打开弹窗后亲手换过检测方式（存设置时带上，下次启动不被换回默认） */
  const [picked, setPicked] = useState(false)
  const [sensitivity, setSensitivity] = useState(beat.sensitivity)
  const [minInterval, setMinInterval] = useState(beat.minInterval)
  const [bpm, setBpm] = useState(beat.bpm)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')

  let clip: Clip | null = null
  let asset: Asset | null = null
  if (clipId) {
    for (const timeline of project.timelines) {
      const found = timeline.clips.find((item) => item.id === clipId)
      if (found) {
        clip = found
        asset = project.assets.find((item) => item.id === found.assetId) ?? null
        break
      }
    }
  }
  if (!clipId || !clip || !asset) return null
  const targetClip = clip
  const targetAsset = asset
  const ai = isAiBeatMethod(method)

  const run = async (): Promise<void> => {
    if (busy) return
    setBusy(true)
    setMessage(ai ? 'AI 节拍检测中…（首次要几秒到十几秒，算过的有缓存）' : '检测中…（首次需要解码整段音频）')
    setBeat({ method, sensitivity, minInterval, bpm, ...(picked ? { methodPicked: true } : {}) })
    const url = window.desktop.toMediaUrl(targetAsset.proxyPath ?? targetAsset.path)
    // AI 节拍在主进程读原文件（代理文件是压过的预览副本，不拿它测）
    const result = await detectBeats(url, { method, sensitivity, minInterval, bpm, path: targetAsset.path })
    if (!result.ok) {
      setBusy(false)
      setMessage(result.message)
      return
    }
    const store = useEditor.getState()
    store.clearClipMarkers(targetClip.id)
    let count = 0
    const fps = Math.max(1, project.fps)
    for (const time of result.times) {
      const assetFrame = Math.round(time * fps)
      if (assetFrame < targetClip.inFrame || assetFrame >= targetClip.outFrame) continue
      store.addClipMarker(targetClip.id, targetClip.startFrame + (assetFrame - targetClip.inFrame), beat.color)
      count += 1
    }
    setBusy(false)
    setMessage(`${result.message}；已写入 ${count} 个标记`)
  }

  return (
    <div className="music-dialog__backdrop" onClick={onClose}>
      <div className="music-dialog" onClick={(event) => event.stopPropagation()}>
        <header className="music-dialog__head">
          <strong>音频节拍检测 · {targetAsset.name}</strong>
          <button type="button" className="btn" onClick={onClose}>
            关闭
          </button>
        </header>
        <label className="music-dialog__field">
          <span>检测方式</span>
          <select
            value={method}
            onChange={(event) => {
              setMethod(event.target.value as BeatMethod)
              setPicked(true)
            }}
          >
            <option value="ai">AI 节拍 · 每一拍（推荐）</option>
            <option value="ai-bar">AI 强拍 · 每小节第一拍</option>
            <option value="hybrid">波峰 + 节奏混合</option>
            <option value="flux">频谱通量（Spectral Flux）</option>
            <option value="hfc">高频内容（HFC）</option>
            <option value="energy">能量峰值</option>
            <option value="grid">固定 BPM 网格</option>
          </select>
        </label>
        {ai ? (
          <p className="hint">
            本机 AI 模型（Beat This!）直接认出每一拍和每小节的第一拍，不用调灵敏度、间隔和 BPM；
            模型随软件安装，在 CPU 上跑，算不了时自动改用「波峰 + 节奏混合」。
          </p>
        ) : null}
        <div className="story-grid">
          <label className="music-dialog__field">
            <span>灵敏度 {sensitivity.toFixed(2)}</span>
            <input
              type="range"
              min={0.2}
              max={2.4}
              step={0.05}
              value={sensitivity}
              disabled={ai}
              onChange={(event) => setSensitivity(Number(event.target.value))}
            />
          </label>
          <label className="music-dialog__field">
            <span>最小间隔（秒）</span>
            <input
              type="number"
              min={0.05}
              max={2}
              step={0.05}
              value={minInterval}
              disabled={ai}
              onChange={(event) => setMinInterval(Math.max(0.05, Number(event.target.value) || 0.2))}
            />
          </label>
          <label className="music-dialog__field">
            <span>BPM</span>
            <input
              type="number"
              min={40}
              max={220}
              step={1}
              value={bpm}
              disabled={ai}
              onChange={(event) => setBpm(Math.max(40, Math.min(220, Number(event.target.value) || 120)))}
            />
          </label>
        </div>
        <footer className="music-dialog__foot">
          <span className="music-dialog__msg">{message}</span>
          <div className="story-actions">
            <button
              type="button"
              className="btn"
              disabled={busy}
              onClick={() => {
                useEditor.getState().clearClipMarkers(targetClip.id)
                setMessage('已清空该片段标记')
              }}
            >
              清空标记
            </button>
            <button type="button" className="btn btn--primary" disabled={busy} onClick={() => void run()}>
              {busy ? '检测中…' : '开始检测'}
            </button>
          </div>
        </footer>
      </div>
    </div>
  )
}
