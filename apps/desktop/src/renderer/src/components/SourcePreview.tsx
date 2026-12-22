import { GPU_2D, PreviewClock } from '@kb/preview-engine'
import { createId } from '@kb/project-schema'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { insertAssetRangeAtPlayhead } from '../lib/appendAsset'
import { ASPECT_AUTO, containRect, presetFromKey } from '../lib/aspect'
import { withShortcut } from '../lib/shortcuts/dispatcher'
import { registerSourcePreview, touchSourcePreview, type SourcePreviewControl } from '../lib/sourcePreviewControl'
import { isSubtitleFileAsset } from '../lib/subtitleFile'
import { persistRead, persistWrite } from '../lib/storeLog'
import { formatTimecode } from '../lib/time'
import { useEditor } from '../store'
import { useShortcuts } from '../store/shortcutStore'
import { uiAction, uiThrottled } from '../lib/uiLog'
import { ContextMenu, type ContextMenuItem } from './ContextMenu'
import { MonitorStage } from './MonitorStage'
import { SourceWaveform, segmentsOf, type SourceMarker } from './SourceWaveform'
import { ARM_DOWN, ARM_UP, easeArm, paintVinyl, vinylAngle } from './sourceVinyl'
import { TransportBar } from './TransportBar'

/** 波形条开关记在本机（不进工程）：喜欢开着的人每次打开都是开着的 */
const WAVE_STORAGE_KEY = 'kb.source.waveform.v1'

function WaveIcon() {
  return (
    <svg className="src-tool-icon" viewBox="0 0 16 16" aria-hidden>
      <path
        d="M1.5 8h1.4M4 5.5v5M6.5 3v10M9 5v6M11.5 2.5v11M14 6.5v3"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
    </svg>
  )
}

function MarkerIcon() {
  return (
    <svg className="src-tool-icon" viewBox="0 0 16 16" aria-hidden>
      <path d="M4.5 2h7v8.5L8 14l-3.5-3.5Z" fill="currentColor" stroke="none" />
    </svg>
  )
}

function paintContain(
  canvas: HTMLCanvasElement,
  source: CanvasImageSource,
  sourceW: number,
  sourceH: number
): void {
  const ctx = canvas.getContext('2d', GPU_2D)
  if (!ctx) return
  ctx.fillStyle = '#000'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  if (sourceW <= 0 || sourceH <= 0) return
  const box = containRect(sourceW, sourceH, canvas.width, canvas.height)
  try {
    ctx.drawImage(source, box.x, box.y, box.w, box.h)
  } catch (error) {
    // 界面上会显示「无法绘制画面」，但原因（源未就绪 / 跨源污染画布）完全看不见。
    // 这里可能逐帧触发，所以按 key 节流。
    uiThrottled('source-draw-fail', 3000, 'source', '素材预览绘制失败', {
      源尺寸: `${sourceW}x${sourceH}`,
      画布: `${canvas.width}x${canvas.height}`,
      detail: error instanceof Error ? `${error.name}: ${error.message}` : String(error)
    })
    ctx.fillStyle = '#8b8b8b'
    ctx.font = '14px sans-serif'
    ctx.fillText('无法绘制画面', 16, 28)
  }
}

export function SourcePreview() {
  const project = useEditor((s) => s.project)
  const selectedAssetId = useEditor((s) => s.selectedAssetId)
  const asset = project.assets.find((item) => item.id === selectedAssetId) ?? project.assets[0] ?? null
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const clockRef = useRef<PreviewClock | null>(null)
  const frameRef = useRef(0)
  /** 音频素材的黑胶唱片：唱臂当前角度（播放时落下、暂停时抬起，中间缓动） */
  const vinylArmRef = useRef(ARM_UP)
  const [frame, setFrame] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [volume, setVolume] = useState(1)
  const [aspectValue, setAspectValue] = useState(ASPECT_AUTO)
  const [waveOn, setWaveOn] = useState<boolean>(() => persistRead<boolean>('source', WAVE_STORAGE_KEY, false) === true)
  const [selectedMarker, setSelectedMarker] = useState<string | null>(null)
  const [selectedSegment, setSelectedSegment] = useState<string | null>(null)
  const [menu, setMenu] = useState<{ x: number; y: number; kind: 'marker' | 'segment' | 'blank'; id?: string; frame: number } | null>(null)
  const rootRef = useRef<HTMLDivElement>(null)
  const keyOverrides = useShortcuts((s) => s.overrides)
  const duration = asset?.durationFrames ?? 0
  const fps = project.fps
  /** 标记只对视频 / 音频有意义（图片是静帧、复合片段在这里放不了） */
  const markable = Boolean(asset && (asset.kind === 'video' || asset.kind === 'audio'))
  const markers: SourceMarker[] = useMemo(() => (markable ? asset?.sourceMarkers ?? [] : []), [asset?.sourceMarkers, markable])
  const nativeAspect = asset?.width && asset.height ? asset.width / asset.height : project.width / project.height
  const frameSize = useMemo(() => {
    if (aspectValue !== ASPECT_AUTO) {
      const preset = presetFromKey(aspectValue)
      if (preset) return { width: preset.width, height: preset.height, aspect: preset.width / preset.height }
    }
    return {
      width: asset?.width ?? project.width,
      height: asset?.height ?? project.height,
      aspect: nativeAspect
    }
  }, [aspectValue, asset?.height, asset?.width, nativeAspect, project.height, project.width])

  useEffect(() => {
    const video = document.createElement('video')
    video.playsInline = true
    video.preload = 'auto'
    video.muted = false
    video.crossOrigin = 'anonymous'
    video.volume = volume
    videoRef.current = video
    frameRef.current = 0
    setFrame(0)
    setPlaying(false)
    const clock = new PreviewClock(
      fps,
      (next) => {
        frameRef.current = next
        setFrame(next)
      },
      () => setPlaying(false)
    )
    clock.setMaxFrame(duration)
    clockRef.current = clock
    return () => {
      clock.dispose()
      video.pause()
      video.removeAttribute('src')
      video.load()
      videoRef.current = null
      clockRef.current = null
    }
    // Recreate when the selected source changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [asset?.id, fps])

  useEffect(() => {
    clockRef.current?.setMaxFrame(duration)
    clockRef.current && (clockRef.current.fps = fps)
  }, [duration, fps])

  useEffect(() => {
    const video = videoRef.current
    if (video) {
      video.volume = volume
      video.muted = volume === 0
    }
  }, [volume])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    canvas.width = frameSize.width
    canvas.height = frameSize.height
    // 复合片段没有源文件可播：源预览里给个说明，画面去节目预览里看；导入的字幕文件同理，给一句怎么用
    // （时间线上一条条的内置字幕 kb-caption: 也是 subtitle 素材，那些不提示）
    if (!asset || asset.kind === 'compound' || isSubtitleFileAsset(asset)) {
      const ctx = canvas.getContext('2d', GPU_2D)
      if (ctx) {
        ctx.fillStyle = '#000'
        ctx.fillRect(0, 0, canvas.width, canvas.height)
        if (asset) {
          ctx.fillStyle = '#8b8b8b'
          ctx.font = '14px sans-serif'
          if (asset.kind === 'subtitle') {
            ctx.fillText(`字幕文件：${asset.name}`, 16, 28)
            ctx.fillText('拖到时间线（或双击）会按时间码展开成一条条字幕', 16, 50)
          } else {
            ctx.fillText(`复合片段：${asset.name}`, 16, 28)
            ctx.fillText('在时间线上双击它进入编辑，画面在节目预览里看', 16, 50)
          }
        }
      }
    }
  }, [asset, frameSize.height, frameSize.width])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas || !asset || asset.kind !== 'image') return
    const image = new Image()
    image.crossOrigin = 'anonymous'
    const src = window.desktop.toMediaUrl(asset.proxyPath ?? asset.path)
    image.onload = () => paintContain(canvas, image, image.naturalWidth, image.naturalHeight)
    image.onerror = () => {
      const ctx = canvas.getContext('2d', GPU_2D)
      if (!ctx) return
      ctx.fillStyle = '#000'
      ctx.fillRect(0, 0, canvas.width, canvas.height)
      ctx.fillStyle = '#8b8b8b'
      ctx.font = '14px sans-serif'
      ctx.fillText('无法加载图片', 16, 28)
    }
    image.src = src
  }, [asset, frameSize.height, frameSize.width])

  useEffect(() => {
    const video = videoRef.current
    const canvas = canvasRef.current
    if (!video || !canvas || !asset) return
    if (asset.kind !== 'video' && asset.kind !== 'audio') return
    const src = window.desktop.toMediaUrl(asset.proxyPath ?? asset.path)
    if (video.dataset.kbSrc !== src) {
      video.dataset.kbSrc = src
      video.crossOrigin = 'anonymous'
      video.src = src
      video.load()
    }
  }, [asset])

  useEffect(() => {
    const video = videoRef.current
    const canvas = canvasRef.current
    if (!video || !canvas || !asset) return
    if (asset.kind !== 'video' && asset.kind !== 'audio') return
    if (playing) return

    const time = frame / fps
    // 音频：黑胶唱片停在当前时间对应的角度；刚暂停时唱臂缓缓抬回支架
    let armRaf = 0
    const paint = (): void => {
      if (asset.kind === 'audio') {
        const ctx = canvas.getContext('2d', GPU_2D)
        if (!ctx) return
        cancelAnimationFrame(armRaf)
        let last = performance.now()
        const step = (): void => {
          const now = performance.now()
          vinylArmRef.current = easeArm(vinylArmRef.current, ARM_UP, (now - last) / 1000)
          last = now
          paintVinyl(canvas, ctx, asset.name, vinylAngle(time), vinylArmRef.current)
          if (vinylArmRef.current !== ARM_UP) armRaf = requestAnimationFrame(step)
        }
        step()
        return
      }
      paintContain(canvas, video, video.videoWidth, video.videoHeight)
    }

    const onReady = (): void => paint()
    video.addEventListener('loadeddata', onReady)
    video.addEventListener('canplay', onReady)
    video.addEventListener('seeked', onReady)
    const onError = (): void => {
      const ctx = canvas.getContext('2d', GPU_2D)
      if (!ctx) return
      ctx.fillStyle = '#000'
      ctx.fillRect(0, 0, canvas.width, canvas.height)
      ctx.fillStyle = '#8b8b8b'
      ctx.font = '14px sans-serif'
      ctx.fillText(`无法预览：${asset.name}`, 16, 28)
    }
    video.addEventListener('error', onError)
    // 唱片不用等音频解码：选中就先画出来
    if (asset.kind === 'audio') paint()
    if (video.readyState >= 2) {
      if (Math.abs(video.currentTime - time) > 0.02) {
        video.currentTime = Math.max(0, time)
      } else {
        paint()
      }
    } else if (Math.abs(video.currentTime - time) > 0.02 && video.readyState >= 1) {
      video.currentTime = Math.max(0, time)
    }
    return () => {
      cancelAnimationFrame(armRaf)
      video.removeEventListener('loadeddata', onReady)
      video.removeEventListener('canplay', onReady)
      video.removeEventListener('seeked', onReady)
      video.removeEventListener('error', onError)
    }
  }, [asset, frame, fps, playing, frameSize.height, frameSize.width])

  useEffect(() => {
    const clock = clockRef.current
    if (!clock) return
    if (playing) clock.play()
    else clock.pause()
  }, [playing])

  useEffect(() => {
    const video = videoRef.current
    const canvas = canvasRef.current
    if (!video || !canvas || !asset) return
    if (asset.kind !== 'video' && asset.kind !== 'audio') return
    if (!playing) {
      video.pause()
      return
    }
    const time = frameRef.current / fps
    if (video.readyState >= 1 && Math.abs(video.currentTime - time) > 0.08) {
      video.currentTime = Math.max(0, time)
    }
    void video.play().catch(() => undefined)
    const onCanPlay = (): void => {
      void video.play().catch(() => undefined)
    }
    video.addEventListener('canplay', onCanPlay)
    let raf = 0
    const vinylCtx = asset.kind === 'audio' ? canvas.getContext('2d', GPU_2D) : null
    let last = performance.now()
    const loop = (): void => {
      if (asset.kind === 'video') {
        paintContain(canvas, video, video.videoWidth, video.videoHeight)
      } else if (vinylCtx) {
        // 音频：唱臂落到唱片上，唱片按播放时间转（拖动 / 跳转后角度跟着对上）
        const now = performance.now()
        vinylArmRef.current = easeArm(vinylArmRef.current, ARM_DOWN, (now - last) / 1000)
        last = now
        const seconds = video.readyState >= 1 ? video.currentTime : frameRef.current / fps
        paintVinyl(canvas, vinylCtx, asset.name, vinylAngle(seconds), vinylArmRef.current)
      }
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => {
      cancelAnimationFrame(raf)
      video.removeEventListener('canplay', onCanPlay)
      video.pause()
    }
  }, [asset, fps, playing])

  const seek = (next: number): void => {
    const clamped = Math.max(0, Math.min(duration, Math.floor(next)))
    frameRef.current = clamped
    setFrame(clamped)
    clockRef.current?.seek(clamped)
    setPlaying(false)
  }

  // 换了素材：选中的标记 / 片段、右键菜单都不再对应
  useEffect(() => {
    setSelectedMarker(null)
    setSelectedSegment(null)
    setMenu(null)
  }, [asset?.id])

  // ── 标记 ──
  const setStatus = (message: string): void => useEditor.getState().setStatus(message)
  const writeMarkers = useCallback(
    (next: SourceMarker[], label: string, coalesceKey?: string): void => {
      if (!asset) return
      useEditor.getState().setAssetSourceMarkers(asset.id, next, { label, coalesceKey })
    },
    [asset]
  )
  const secOf = (value: number): number => value / Math.max(1, fps)
  const frameOfSec = (sec: number): number => Math.round(sec * fps)

  const addMarkerAt = (at: number): void => {
    if (!asset || !markable) {
      setStatus('只有视频 / 音频素材能打标记')
      return
    }
    const target = Math.max(0, Math.min(duration, Math.round(at)))
    // 同一帧已经有标记就不重复打，选中它
    const same = markers.find((marker) => frameOfSec(marker.sec) === target)
    if (same) {
      setSelectedMarker(same.id)
      setSelectedSegment(null)
      return
    }
    const marker = { id: createId('smk'), sec: secOf(target) }
    const next = [...markers, marker].sort((a, b) => a.sec - b.sec)
    writeMarkers(next, '素材预览：打标记')
    setSelectedMarker(marker.id)
    setSelectedSegment(null)
    const index = next.findIndex((item) => item.id === marker.id)
    uiAction('source', '打标记', { asset: asset.name, 帧: target, 第几个: index + 1 })
    setStatus(
      index % 2 === 1
        ? `已打标记（${formatTimecode(target, fps)}），和前一个标记连成一段，可以拖到时间线`
        : `已打标记（${formatTimecode(target, fps)}）${next.length % 2 === 1 ? '，再打一个就连成一段' : ''}`
    )
  }

  const deleteMarker = (id: string): void => {
    writeMarkers(
      markers.filter((marker) => marker.id !== id),
      '素材预览：删除标记'
    )
    if (selectedMarker === id) setSelectedMarker(null)
    setSelectedSegment(null)
  }

  const deleteSegment = (id: string): void => {
    const segment = segmentsOf(markers).find((item) => item.id === id)
    if (!segment) return
    writeMarkers(
      markers.filter((marker) => marker.id !== segment.a.id && marker.id !== segment.b.id),
      '素材预览：删除标记片段'
    )
    setSelectedSegment(null)
    setSelectedMarker(null)
  }

  const clearMarkers = (): void => {
    if (!markers.length) return
    writeMarkers([], '素材预览：删除全部标记')
    setSelectedMarker(null)
    setSelectedSegment(null)
    setStatus('已删除这个素材的全部标记')
  }

  /** 删除全部片段 = 删掉所有成对的标记；落单的最后一个标记留着 */
  const clearSegments = (): void => {
    const paired = new Set(segmentsOf(markers).flatMap((segment) => [segment.a.id, segment.b.id]))
    if (!paired.size) return
    writeMarkers(
      markers.filter((marker) => !paired.has(marker.id)),
      '素材预览：删除全部标记片段'
    )
    setSelectedMarker(null)
    setSelectedSegment(null)
    setStatus('已删除全部标记片段')
  }

  const moveMarker = (id: string, sec: number, done: boolean): void => {
    writeMarkers(
      markers.map((marker) => (marker.id === id ? { ...marker, sec: Math.max(0, Math.min(secOf(duration), sec)) } : marker)),
      '素材预览：移动标记',
      `src-marker:${asset?.id ?? ''}:${id}`
    )
    if (done) {
      const marker = markers.find((item) => item.id === id)
      if (marker) setStatus(`标记移到 ${formatTimecode(frameOfSec(sec), fps)}`)
    }
  }

  /** 选中的片段；没选就取播放头所在的那一段 */
  const currentSegment = () => {
    const segments = segmentsOf(markers)
    return (
      segments.find((segment) => segment.id === selectedSegment) ??
      segments.find((segment) => frame >= frameOfSec(segment.a.sec) && frame <= frameOfSec(segment.b.sec)) ??
      null
    )
  }

  const insertSegment = (): void => {
    if (!asset) return
    const segment = currentSegment()
    if (!segment) {
      setStatus('先打两个标记连成一段（或选中一段标记片段）')
      return
    }
    const inFrame = frameOfSec(segment.a.sec)
    const outFrame = Math.max(inFrame + 1, frameOfSec(segment.b.sec))
    if (insertAssetRangeAtPlayhead(asset.id, inFrame, outFrame - inFrame)) {
      setStatus(`已把标记片段（${formatTimecode(inFrame, fps)} – ${formatTimecode(outFrame, fps)}）放进时间线`)
    }
  }

  const jumpMarker = (direction: 1 | -1): void => {
    const frames = markers.map((marker) => frameOfSec(marker.sec)).sort((a, b) => a - b)
    const target = direction > 0 ? frames.find((value) => value > frameRef.current) : [...frames].reverse().find((value) => value < frameRef.current)
    if (target === undefined) return
    seek(target)
    const marker = markers.find((item) => frameOfSec(item.sec) === target)
    if (marker) {
      setSelectedMarker(marker.id)
      setSelectedSegment(null)
    }
  }

  const toggleWaveform = (): void => {
    setWaveOn((on) => {
      persistWrite('source', WAVE_STORAGE_KEY, JSON.stringify(!on))
      return !on
    })
  }

  // 快捷键：同一批命令（空格、←→、Shift+M、Delete…）在素材预览里按就作用在素材上（见 lib/sourcePreviewControl.ts）
  // 每次渲染换成最新的闭包；登记出去的是一层转发，只登记一次
  const controlRef = useRef<SourcePreviewControl | null>(null)
  controlRef.current = {
    togglePlay: () => setPlaying((value) => !value),
    step: (frames) => seek(frameRef.current + frames),
    seekStart: () => seek(0),
    seekEnd: () => seek(duration),
    addMarker: () => addMarkerAt(frameRef.current),
    deleteSelection: () => {
      if (selectedSegment) {
        deleteSegment(selectedSegment)
        return true
      }
      if (selectedMarker) {
        deleteMarker(selectedMarker)
        return true
      }
      return false
    },
    clearMarkers,
    jumpMarker,
    toggleWaveform,
    insertSegment
  }
  useEffect(() => {
    const root = rootRef.current
    if (!root) return
    return registerSourcePreview(root, {
      togglePlay: () => controlRef.current?.togglePlay(),
      step: (frames) => controlRef.current?.step(frames),
      seekStart: () => controlRef.current?.seekStart(),
      seekEnd: () => controlRef.current?.seekEnd(),
      addMarker: () => controlRef.current?.addMarker(),
      deleteSelection: () => controlRef.current?.deleteSelection() ?? false,
      clearMarkers: () => controlRef.current?.clearMarkers(),
      jumpMarker: (direction) => controlRef.current?.jumpMarker(direction),
      toggleWaveform: () => controlRef.current?.toggleWaveform(),
      insertSegment: () => controlRef.current?.insertSegment()
    })
  }, [])

  const menuItems = (): ContextMenuItem[] => {
    if (!menu) return []
    if (menu.kind === 'marker' && menu.id) {
      const id = menu.id
      return [
        { kind: 'title', label: '标记' },
        { label: '删除该标记', onClick: () => deleteMarker(id) },
        { label: '删除所有标记', disabled: !markers.length, onClick: clearMarkers }
      ]
    }
    if (menu.kind === 'segment' && menu.id) {
      const id = menu.id
      const segment = segmentsOf(markers).find((item) => item.id === id)
      return [
        {
          kind: 'title',
          label: segment
            ? `标记片段 ${formatTimecode(frameOfSec(segment.a.sec), fps)} – ${formatTimecode(frameOfSec(segment.b.sec), fps)}`
            : '标记片段'
        },
        {
          label: withShortcut('放进时间线（播放头处）', 'source.insertSegment', keyOverrides),
          onClick: () => {
            setSelectedSegment(id)
            const target = segmentsOf(markers).find((item) => item.id === id)
            if (!asset || !target) return
            const inFrame = frameOfSec(target.a.sec)
            const outFrame = Math.max(inFrame + 1, frameOfSec(target.b.sec))
            if (insertAssetRangeAtPlayhead(asset.id, inFrame, outFrame - inFrame)) setStatus('已把标记片段放进时间线')
          }
        },
        { label: '跳到片段开头', onClick: () => segment && seek(frameOfSec(segment.a.sec)) },
        { kind: 'sep' },
        { label: '删除该片段', onClick: () => deleteSegment(id) },
        { label: '删除所有片段', onClick: clearSegments }
      ]
    }
    return [
      { label: withShortcut('在这里打标记', 'source.addMarker', keyOverrides), disabled: !markable, onClick: () => addMarkerAt(menu.frame) },
      { label: '删除所有标记', disabled: !markers.length, onClick: clearMarkers },
      { label: '删除所有片段', disabled: segmentsOf(markers).length === 0, onClick: clearSegments }
    ]
  }

  const extraControls = (
    <>
      <button
        type="button"
        className={`tl-btn src-tool${waveOn ? ' is-on' : ''}`}
        title={withShortcut(waveOn ? '隐藏波形' : '显示波形（画面和播放控件之间多一条 50 像素的波形）', 'source.toggleWaveform', keyOverrides)}
        aria-pressed={waveOn}
        disabled={!markable}
        onClick={toggleWaveform}
      >
        <WaveIcon />
      </button>
      <button
        type="button"
        className="tl-btn src-tool"
        title={withShortcut('在播放头打标记（两个标记连成一段，可拖到时间线）', 'source.addMarker', keyOverrides)}
        disabled={!markable}
        onClick={() => {
          addMarkerAt(frameRef.current)
          // 打了标记却看不见：顺手把波形条打开（标记画在波形条上）
          if (!waveOn) toggleWaveform()
        }}
      >
        <MarkerIcon />
      </button>
    </>
  )

  return (
    <div
      ref={rootRef}
      className="monitor monitor--source"
      data-source-preview=""
      tabIndex={-1}
      onPointerDownCapture={() => rootRef.current && touchSourcePreview(rootRef.current)}
    >
      <MonitorStage aspect={frameSize.aspect}>
        <canvas ref={canvasRef} />
      </MonitorStage>
      {waveOn && asset && markable ? (
        <SourceWaveform
          asset={asset}
          frame={frame}
          durationFrames={duration}
          fps={fps}
          markers={markers}
          selectedMarker={selectedMarker}
          selectedSegment={selectedSegment}
          onSeek={(next) => seek(next)}
          onSelectMarker={(id) => {
            setSelectedMarker(id)
            setSelectedSegment(null)
          }}
          onSelectSegment={(id) => {
            setSelectedSegment(id)
            setSelectedMarker(null)
          }}
          onMoveMarker={moveMarker}
          onContextMenu={(target, x, y) => setMenu({ ...target, x, y })}
        />
      ) : null}
      <TransportBar
        frame={frame}
        duration={duration}
        fps={fps}
        playing={playing}
        volume={volume}
        onSeek={seek}
        onPlay={setPlaying}
        onVolume={setVolume}
        includeAutoAspect
        aspectValue={aspectValue}
        onAspectValue={setAspectValue}
        extraControls={extraControls}
      />
      <ContextMenu
        anchor={menu ? { x: menu.x, y: menu.y, key: `${menu.kind}:${menu.id ?? ''}:${menu.frame}` } : null}
        items={menuItems()}
        onClose={() => setMenu(null)}
      />
    </div>
  )
}
