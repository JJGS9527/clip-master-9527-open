import { useLayoutEffect, useRef, type ReactNode } from 'react'
import './musicPanel.css'
import { MusicGenerateView } from './MusicGenerateView'
import { MusicPlayerView } from './MusicPlayerView'
import { SfxGenerateView } from './SfxGenerateView'
import { PianoRollView } from './PianoRollView'
import { PianoVideoMidiView } from './PianoVideoMidiView'
import { useMusic, type MusicTab } from '../store/musicStore'
import { usePianoRoll } from '../store/pianoRollStore'
import { usePianoVideo } from '../store/pianoVideoStore'

/** 页签 → 页面。`Record<MusicTab, …>` 保证加了新页签就必须给它一个页面 */
const TAB_VIEWS: Record<MusicTab, ReactNode> = {
  generate: <MusicGenerateView />,
  sfx: <SfxGenerateView />,
  player: <MusicPlayerView />,
  roll: <PianoRollView />,
  video2midi: <PianoVideoMidiView />
}

/**
 * AI 音乐面板。
 *
 * 结构和 AI 画布（InfiniteCanvas）保持一致：第一行是设置行 ——
 * 左边切换页面，右边「停靠 / 弹出 / 关闭」；下面是页面主体。
 * 三个窗口按钮按 mode 互斥显示：浮窗态给「停靠」，停靠态给「弹出」。
 */
export function MusicPanel({
  mode,
  onDock,
  onFloat,
  onClose
}: {
  mode?: 'float' | 'docked'
  onDock?: () => void
  onFloat?: () => void
  onClose?: () => void
}) {
  const tab = useMusic((s) => s.tab)
  const panel = useRef<HTMLDivElement>(null)
  const focusOnSwitch = useRef(false)
  const focusPage = (): void => {
    panel.current?.querySelector<HTMLElement>('.msc-body > [tabindex]')?.focus({ preventScroll: true })
  }
  useLayoutEffect(() => {
    if (focusOnSwitch.current) focusPage()
    focusOnSwitch.current = false
  }, [tab])
  const setTab = (next: MusicTab): void => {
    // 重复点击不会触发重新渲染。新页面则在提交 DOM 后立刻接管空格和逐帧键。
    if (tab === next) {
      focusPage()
      return
    }
    focusOnSwitch.current = true
    useMusic.getState().setTab(next)
  }
  const busy = useMusic((s) => s.busy)
  const sfxBusy = useMusic((s) => s.sfxBusy)
  const playing = useMusic((s) => s.playing)
  const rollPlaying = usePianoRoll((s) => s.playing)
  const videoBusy = usePianoVideo((s) => Boolean(s.jobId))

  return (
    <div ref={panel} className="msc" data-shortcuts="local">
      <div className="icv-toolbar">
        <button
          type="button"
          className={`btn${tab === 'generate' ? ' is-on' : ''}`}
          title="写歌词、选模型、生成歌曲"
          onClick={() => setTab('generate')}
        >
          音乐生成{busy ? ' ·' : ''}
        </button>
        <button
          type="button"
          className={`btn${tab === 'sfx' ? ' is-on' : ''}`}
          title="写一句描述生成音效，结果直接进「音效」窗口的自定义音效"
          onClick={() => setTab('sfx')}
        >
          音效生成{sfxBusy ? ' ·' : ''}
        </button>
        <button
          type="button"
          className={`btn${tab === 'player' ? ' is-on' : ''}`}
          title="听生成好的歌，看滚动歌词"
          onClick={() => setTab('player')}
        >
          音乐播放器{playing ? ' ♪' : ''}
        </button>
        <button
          type="button"
          className={`btn${tab === 'roll' ? ' is-on' : ''}`}
          title="钢琴卷帘：用 SoundFont 音色（内置自研 GM 音色 / 免费可商用音色库 / 导入的 sf2、sf3）写多轨 MIDI 音乐，能让 AI 对话编曲"
          onClick={() => setTab('roll')}
        >
          钢琴卷帘{rollPlaying ? ' ♪' : ''}
        </button>
        <button
          type="button"
          className={`btn${tab === 'video2midi' ? ' is-on' : ''}`}
          title="视频扒谱：把「音符往下落到键盘上」的钢琴卷帘视频逐帧识别成 MIDI，可以标左右手，结果直接打开到钢琴卷帘"
          onClick={() => setTab('video2midi')}
        >
          视频扒谱{videoBusy ? ' ·' : ''}
        </button>
        <span className="icv-gap" />
        {onClose || onDock || onFloat ? <span className="icv-sep" /> : null}
        {mode === 'float' && onDock ? (
          <button type="button" className="btn" onClick={onDock}>
            停靠
          </button>
        ) : null}
        {mode === 'docked' && onFloat ? (
          <button type="button" className="btn" onClick={onFloat}>
            弹出
          </button>
        ) : null}
        {onClose ? (
          <button type="button" className="btn" onClick={onClose}>
            关闭
          </button>
        ) : null}
      </div>
      {/*
        用映射而不是三元：页签从两个涨到三个之后，三元会让新页悄悄掉进
        MusicGenerateView 的 else 分支 —— 点了按钮但内容没换，是最难自查的那种 bug。
        映射表加一页就是加一行，漏了 TS 会直接报缺键。
      */}
      <div className="msc-body">{TAB_VIEWS[tab]}</div>
    </div>
  )
}
