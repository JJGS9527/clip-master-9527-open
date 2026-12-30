import { useEffect, useRef, useState } from 'react'
import { useEditor } from '../store'
import { captureImportTarget, ingestImported } from '../lib/ingestMedia'
import {
  cancelTutorial,
  loadTutorialOptions,
  pauseTutorial,
  resetTutorialStatus,
  resumeTutorial,
  saveTutorialOptions,
  startTutorialRecording,
  stopTutorial,
  tutorialBusy,
  useTutorialStatus,
  type TutorialOptions
} from '../lib/tutorialRecorder'
import { TUT_WALLPAPERS } from '@kb/preview-engine'

/**
 * 「教程（实验）」的录制控制面板：录什么、怎么跟随放大、声音、画质，开始 / 暂停 / 停止。
 *
 * 点「开始录制」后这个面板自己关掉（录本窗口时它会被录进去），倒数和暂停 / 停止在屏幕顶上的浮动条上；
 * 录的过程中再点菜单栏的「教程（实验）」也能回到这里停止。录完的文件进素材库（资产目录「教程录屏」里也有一份）。
 */

function fmt(ms: number): string {
  const s = Math.floor(ms / 1000)
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`
}

const baseName = (p: string): string => p.split(/[\\/]/).pop() ?? p

export function TutorialRecorderDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [opts, setOpts] = useState<TutorialOptions>(() => loadTutorialOptions())
  const [mics, setMics] = useState<MediaDeviceInfo[]>([])
  const st = useTutorialStatus()
  const startRef = useRef<HTMLButtonElement>(null)
  const busy = tutorialBusy()

  const patch = (p: Partial<TutorialOptions>): void => {
    setOpts((prev) => {
      const next = { ...prev, ...p }
      saveTutorialOptions(next)
      return next
    })
  }

  useEffect(() => {
    if (!open) return
    startRef.current?.focus({ preventScroll: true })
    const onKey = (event: KeyboardEvent): void => {
      if (event.key !== 'Escape' || event.defaultPrevented) return
      event.preventDefault()
      onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  // 麦克风列表（没授权过时名字是空的，显示成「麦克风 1」…）
  useEffect(() => {
    if (!open || !opts.mic) return
    let alive = true
    void navigator.mediaDevices
      ?.enumerateDevices()
      .then((list) => {
        if (alive) setMics(list.filter((d) => d.kind === 'audioinput' && d.deviceId !== 'default' && d.deviceId !== 'communications'))
      })
      .catch(() => undefined)
    return () => {
      alive = false
    }
  }, [open, opts.mic])

  if (!open) return null

  const close = (): void => {
    resetTutorialStatus()
    onClose()
  }

  const start = (): void => {
    const fps = useEditor.getState().project.fps
    const current = captureImportTarget()
    void startTutorialRecording(opts, async (paths) => {
      if (!current()) return '录屏文件已保存，工程已切换，未导入其他工程'
      const raw = await window.desktop.importMediaPaths(paths, fps)
      let msg = ''
      const added = await ingestImported(raw, fps, useEditor.getState().addAssets, (text) => {
        msg = text
      }, undefined, current)
      if (!current()) return '录屏文件已保存，工程已切换，未导入其他工程'
      return added.length ? `已保存并导入素材库：${added.map((a) => a.name).join('、')}` : msg || '文件已保存，导入素材库没成功'
    })
    // 面板自己关掉，免得录进去（倒数在浮动条上）
    onClose()
  }

  // 录完自动做后期只认本窗口：录整个屏幕时按「点一下推近」边录边放大
  const postMode = opts.zoomMode === 'post' && opts.source === 'window'
  const zoomOn = opts.zoomMode !== 'off'
  const phaseText =
    st.phase === 'starting'
      ? '正在准备…'
      : st.phase === 'countdown'
        ? st.message
        : st.phase === 'recording'
          ? `正在录制 ${fmt(st.elapsedMs)}`
          : st.phase === 'paused'
            ? `已暂停 ${fmt(st.elapsedMs)}`
            : st.phase === 'saving'
              ? '正在保存…'
              : st.message

  return (
    <div
      className="music-dialog__backdrop"
      onPointerDown={(event) => {
        if (event.target === event.currentTarget) close()
      }}
    >
      <div className="settings-dialog tutorial-dialog" role="dialog" aria-modal="true" aria-labelledby="tutorial-title">
        <header className="music-dialog__head settings-dialog__head">
          <strong id="tutorial-title">教程录屏（实验）</strong>
          <span className="dialog-spacer" />
          <button type="button" className="btn" onClick={close}>
            关闭
          </button>
        </header>
        <div className="settings-page">
          {phaseText ? (
            <div className={`tutorial-status tutorial-status--${st.phase}`}>
              <span className="tutorial-status__dot" />
              <span>{phaseText}</span>
            </div>
          ) : null}
          {st.phase === 'done' && st.saved.length ? (
            <div className="settings-list">
              {st.saved.map((p) => (
                <div key={p} className="settings-list__row">
                  <div className="settings-list__main">
                    <strong>{baseName(p)}</strong>
                    <span className="hint">{p}</span>
                  </div>
                  <button type="button" className="btn" onClick={() => void window.desktop.revealProjectFile(p)}>
                    打开所在文件夹
                  </button>
                </div>
              ))}
            </div>
          ) : null}
          {st.warnings.length && (st.phase === 'done' || st.phase === 'error') ? (
            <ul className="about-list hint hint--warn">
              {st.warnings.map((w, i) => (
                <li key={i}>{w}</li>
              ))}
            </ul>
          ) : null}

          {busy ? (
            <>
              <p className="hint">
                正在录制时这个面板也会被录进去（录本窗口时）。一般用屏幕顶上的浮动条暂停 / 停止就行，不用回到这里。
              </p>
              <div className="settings-row">
                {st.phase === 'paused' ? (
                  <button type="button" className="btn" onClick={resumeTutorial}>
                    继续
                  </button>
                ) : (
                  <button type="button" className="btn" disabled={st.phase !== 'recording'} onClick={pauseTutorial}>
                    暂停
                  </button>
                )}
                <button type="button" className="btn btn--primary" disabled={st.phase === 'saving'} onClick={() => void stopTutorial()}>
                  停止并保存
                </button>
                <button type="button" className="btn" disabled={st.phase === 'saving'} onClick={() => void cancelTutorial()}>
                  取消（不保存）
                </button>
              </div>
            </>
          ) : (
            <>
              <h4 className="settings-subtitle">录什么</h4>
              <div className="settings-row">
                <label className="tutorial-field">
                  <span>范围</span>
                  <select value={opts.source} onChange={(e) => patch({ source: e.target.value === 'screen' ? 'screen' : 'window' })}>
                    <option value="window">本窗口（只录这个软件）</option>
                    <option value="screen">整个屏幕（本窗口所在的那块）</option>
                  </select>
                </label>
              </div>
              {opts.source === 'window' ? (
                <label className="settings-check">
                  <input type="checkbox" checked={opts.cropTitle} onChange={(e) => patch({ cropTitle: e.target.checked })} />
                  只录内容区（去掉系统标题栏）
                </label>
              ) : (
                <p className="hint">录整个屏幕时，只有在这个软件里的点击能触发「点一下推近」；别的程序里的点击这里收不到，画面照样跟着鼠标走。</p>
              )}

              <h4 className="settings-subtitle">放大和后期</h4>
              <div className="settings-row">
                <label className="tutorial-field">
                  <span>方式</span>
                  <select
                    value={opts.zoomMode}
                    onChange={(e) => patch({ zoomMode: e.target.value === 'post' ? 'post' : e.target.value === 'always' ? 'always' : e.target.value === 'off' ? 'off' : 'auto' })}
                  >
                    <option value="post" disabled={opts.source !== 'window'}>录完自动做后期（推荐：按点过的地方推近，画框 + 壁纸，能改）</option>
                    <option value="auto">边录边放大：点一下推近，停一会儿拉回原大</option>
                    <option value="always">一直放大，跟着鼠标走</option>
                    <option value="off">不放大（只录原样）</option>
                  </select>
                </label>
              </div>
              {postMode ? (
                <p className="hint">
                  建议先最大化窗口，再选原始像素。实际像素取决于窗口大小。录制时记下点击、拖动和快捷键，停止后自动新建时间线，镜头跟着操作推近、平移、拉回，
                  外面一圈圆角画框和壁纸，点击有波纹，快捷键在下方弹出键帽。推近的位置和倍数之后在时间线上还能改。
                </p>
              ) : null}
              {postMode ? (
                <div className="settings-row">
                  <label className="tutorial-field">
                    <span>壁纸</span>
                    <select value={opts.wallpaper} onChange={(e) => patch({ wallpaper: e.target.value })}>
                      {TUT_WALLPAPERS.map(([k, label]) => (
                        <option key={k} value={k}>
                          {label}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
              ) : null}
              {zoomOn ? (
                <>
                  <label className="tutorial-range">
                    <span>{postMode ? '最大倍数' : '放大倍数'}</span>
                    <input type="range" min={1.2} max={3} step={0.1} value={opts.zoom} onChange={(e) => patch({ zoom: Number(e.target.value) })} />
                    <em>{opts.zoom.toFixed(1)} 倍</em>
                  </label>
                  {postMode && (
                    <label className="settings-check">
                      <input type="checkbox" checked={opts.allowPostUpscale ?? false} onChange={e => patch({ allowPostUpscale: e.target.checked })} />
                      允许超过源像素放大（文字可能变糊）。默认按录屏和工程分辨率限制推近，同分辨率时保留原大。
                    </label>
                  )}
                  {postMode ? null : (
                    <label className="tutorial-range">
                      <span>跟随</span>
                      <input type="range" min={0} max={1} step={0.05} value={opts.smooth} onChange={(e) => patch({ smooth: Number(e.target.value) })} />
                      <em>{opts.smooth < 0.34 ? '跟手' : opts.smooth < 0.67 ? '适中' : '柔和'}</em>
                    </label>
                  )}
                  {opts.zoomMode === 'auto' || (opts.zoomMode === 'post' && !postMode) ? (
                    <label className="tutorial-range">
                      <span>多久拉回</span>
                      <input type="range" min={0.5} max={8} step={0.5} value={opts.holdSec} onChange={(e) => patch({ holdSec: Number(e.target.value) })} />
                      <em>不点 {opts.holdSec} 秒</em>
                    </label>
                  ) : null}
                </>
              ) : null}
              <label className="settings-check">
                <input type="checkbox" checked={opts.ripple} onChange={(e) => patch({ ripple: e.target.checked })} />
                点击波纹（点一下画一圈扩散的光环）
              </label>
              <label className="settings-check">
                <input type="checkbox" checked={opts.halo} onChange={(e) => patch({ halo: e.target.checked })} />
                光标高亮圈（鼠标周围一圈淡黄）
              </label>

              <h4 className="settings-subtitle">声音</h4>
              <label className="settings-check">
                <input type="checkbox" checked={opts.mic} onChange={(e) => patch({ mic: e.target.checked })} />
                录麦克风（边录边讲解）
              </label>
              {opts.mic ? (
                <div className="settings-row">
                  <label className="tutorial-field">
                    <span>麦克风</span>
                    <select value={opts.micId} onChange={(e) => patch({ micId: e.target.value })}>
                      <option value="">系统默认</option>
                      {mics.map((m, i) => (
                        <option key={m.deviceId} value={m.deviceId}>
                          {m.label || `麦克风 ${i + 1}`}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
              ) : null}
              <label className="settings-check">
                <input type="checkbox" checked={opts.systemAudio} onChange={(e) => patch({ systemAudio: e.target.checked })} />
                录系统声音（只在录「整个屏幕」时有效）
              </label>

              <h4 className="settings-subtitle">画面</h4>
              <div className="settings-row">
                <label className="tutorial-field">
                  <span>{postMode ? '录屏清晰度' : '清晰度'}</span>
                  <select
                    value={postMode ? opts.postQuality ?? 'source' : opts.quality}
                    onChange={(e) => {
                      const value = e.target.value === 'source' ? 'source' : e.target.value === '720' ? '720' : '1080'
                      patch(postMode ? { postQuality: value } : { quality: value })
                    }}
                  >
                    <option value="source">原始像素（最高 4K，放大推荐）</option>
                    <option value="1080">最高 1080p</option>
                    <option value="720">最高 720p（文件小）</option>
                  </select>
                </label>
                <label className="tutorial-field">
                  <span>帧率</span>
                  <select value={opts.fps} onChange={(e) => patch({ fps: e.target.value === '60' ? 60 : 30 })}>
                    <option value={30}>30</option>
                    <option value={60}>60（更顺，更吃 CPU）</option>
                  </select>
                </label>
                <label className="tutorial-field">
                  <span>倒数</span>
                  <select value={opts.countdown} onChange={(e) => patch({ countdown: Number(e.target.value) })}>
                    <option value={0}>不倒数</option>
                    <option value={3}>3 秒</option>
                    <option value={5}>5 秒</option>
                  </select>
                </label>
              </div>
              {postMode ? null : (
                <>
                  <label className="settings-check">
                    <input type="checkbox" checked={opts.keepRaw} onChange={(e) => patch({ keepRaw: e.target.checked })} />
                    同时保留一份没放大的原始录像（以后想重新剪放大的位置时用）
                  </label>
                  <label className="settings-check">
                    <input type="checkbox" checked={opts.mp4} onChange={(e) => patch({ mp4: e.target.checked })} />
                    另存一份 MP4（H.264，发到别处、播放器不认 WebM 时用；停止后要多等一会儿转码）
                  </label>
                </>
              )}

              {postMode ? (
                <p className="hint">
                  开始后这个面板会关掉，屏幕顶上出现一条浮动条（暂停 / 停止 / 取消，它不会被录进去）。停止后录像进素材库「教程录屏」文件夹，
                  同时新建一条「教程录屏-日期」时间线，后期已经做好，直接导出就是成片。
                </p>
              ) : (
                <p className="hint">
                  开始后这个面板会关掉，屏幕顶上出现一条浮动条（暂停 / 停止 / 取消，它不会被录进去）。录完的 WebM 自动导进素材库，
                  文件在资产目录的「教程录屏」里；勾了另存 MP4 的话，MP4 放在同一个文件夹（素材库里用的还是 WebM，原始录像只存 WebM）。
                </p>
              )}
              <div className="settings-row">
                <button ref={startRef} type="button" className="btn btn--primary" onClick={start}>
                  开始录制
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
