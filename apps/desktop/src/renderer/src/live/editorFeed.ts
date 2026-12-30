import { PreviewEngine } from '@kb/preview-engine'
import { getTimelineDurationFrames } from '@kb/composition-graph'
import { getTimeline, type Clip } from '@kb/project-schema'
import { useEditor, playheadOf } from '../store'
import { livePlayhead } from '../lib/playheadBus'
import { currentPreviewEngine } from '../lib/perfProbe'
import { ProgramAudio } from './programAudio'
import { defaults, intersect, type Box, type Command, type Feed } from './director'

let session: { key: string; dispose: () => void } | undefined
let generation = 0
export async function openAiLive(): Promise<void> {
  const token = ++generation
  try {
    const key = await window.desktop.aiLiveOpen()
    if (token !== generation || session?.key === key) return
    session?.dispose()
    session = { key, dispose: connect(key) }
  } catch (e) {
    useEditor.getState().setStatus('无法打开 AI 剪辑直播 · ' + String(e))
  }
}
export function stopAiLive(): void {
  generation++
  session?.dispose()
  session = undefined
  void window.desktop.aiLiveStop()
}

function bounds(el: Element | null): Box | undefined {
  if (!el) return
  const { x, y, width: w, height: h } = el.getBoundingClientRect()
  if (w < 2 || h < 2 || !el.checkVisibility({ visibilityProperty: true })) return
  return intersect({ x, y, w, h }, { x: 0, y: 0, w: innerWidth, h: innerHeight })
}
function changes(next: Clip[], prev: Clip[], selected: string | null): Clip | undefined {
  if (next === prev) return
  const old = new Map(prev.map((c) => [c.id, c]))
  const added = next.filter((c) => !old.has(c.id))
  const hits = added.length
    ? added
    : next.filter((c) => {
        const p = old.get(c.id)
        return (
          p &&
          p !== c &&
          (p.startFrame !== c.startFrame ||
            p.trackId !== c.trackId ||
            p.inFrame !== c.inFrame ||
            p.outFrame !== c.outFrame ||
            p.assetId !== c.assetId)
        )
      })
  return hits.find((c) => c.id === selected) ?? hits.at(-1)
}

// 独立子引擎只负责落片试听和回看。正常监看直接用编辑器原始画布，不用录屏里的小预览。
function connect(key: string): () => void {
  const bus = new BroadcastChannel('edit-' + key)
  let pipeSound = false
  const audio = new ProgramAudio(
    (packet) => {
      if (!disposed && pipeSound && !cfg.privacy) bus.postMessage(packet)
    },
    () => {
      error = '工程声音读取失败，伴侣仅收到画面'
    }
  )
  let cfg = defaults
  const surface = document.createElement('canvas'),
    scaled = document.createElement('canvas')
  const ctx = scaled.getContext('2d')!
  let player: PreviewEngine | undefined,
    ready = false,
    reviewing = false,
    endAt = 0,
    attempt = 0
  let hit: Clip | undefined,
    serial = 0,
    epoch = 0,
    reveal = false,
    error = ''
  let busy = false,
    sent = 0,
    disposed = false,
    scheduled = 0
  const stop = () => {
    attempt++
    player?.clock.pause()
    ready = reviewing = false
    clearTimeout(scheduled)
  }
  function release() {
    stop()
    player?.dispose()
    player = undefined
  }
  async function play(review: boolean) {
    stop()
    const request = attempt
    const { project, playing } = useEditor.getState()
    const id = project.activeTimelineId
    const duration = getTimelineDurationFrames(project, id)
    if (playing || duration < 2 || cfg.privacy) return
    const at = Math.min(hit?.startFrame ?? playheadOf(useEditor.getState()), duration - 2)
    try {
      if (!player)
        player = new PreviewEngine(
          surface,
          project,
          window.desktop.toMediaUrl,
          () => {},
          () => {
            reviewing = false
          },
          id,
          { depth: 0, audible: true, liveReview: true }
        )
      player.setProject(project, id)
      player.setVolume(review && cfg.sound ? useEditor.getState().previewVolume : 0)
      player.clock.frame = at
      await player.drawFrame(at)
      if (request !== attempt || disposed || cfg.privacy) return
      ready = true
      reviewing = review
      error = ''
      endAt = Math.min(duration - 1, at + Math.round(project.fps * (review ? cfg.duration : 2.8)))
      player.clock.play()
    } catch {
      if (request === attempt) {
        release()
        error = '片段预览暂不可用，已切回编辑器画布'
      }
    }
  }
  const unsubscribe = useEditor.subscribe((s, p) => {
    const id = s.project.activeTimelineId
    if (s.projectEpoch !== p.projectEpoch || id !== p.project.activeTimelineId || s.project.fps !== p.project.fps) {
      release()
      hit = undefined
      epoch++
      serial = 0
      error = ''
      return
    }
    if ((s.playing && !p.playing) || (s.scrubbing && !p.scrubbing)) stop()
    if (s.project === p.project) return
    const tl = getTimeline(s.project, id)
    const changed = changes(tl.clips, getTimeline(p.project, id).clips, s.selectedClipId)
    if (!changed) {
      if (hit && !tl.clips.some((c) => c.id === hit?.id)) {
        hit = undefined
        serial = 0
        stop()
      }
      if (player && ready) player.setProject(s.project, id)
      return
    }
    stop()
    hit = changed
    serial++
    reveal = true
    if (!s.playing && !cfg.privacy) scheduled = window.setTimeout(() => void play(false), 120)
  })
  bus.onmessage = ({ data }: MessageEvent<Command>) => {
    if (data.kind === 'pipeAudio') {
      pipeSound = data.enabled
      if (!pipeSound) audio.set()
    }
    if (data.kind === 'ack') busy = false
    if (data.kind === 'settings') {
      cfg = data.value
      if (cfg.privacy) stop()
      if (player && reviewing) player.setVolume(cfg.sound ? useEditor.getState().previewVolume : 0)
    }
    if (data.kind === 'review') void play(true)
    if (data.kind === 'stopReview') stop()
  }
  function emit() {
    if (disposed) return
    if (player && ready && player.clock.frame >= endAt) {
      player.clock.pause()
      reviewing = false
    }
    const playingNow = useEditor.getState().playing
    audio.set(
      pipeSound && !cfg.privacy
        ? playingNow
          ? currentPreviewEngine()?.programAudio
          : reviewing && cfg.sound
            ? player?.programAudio
            : undefined
        : undefined
    )
    if (busy && performance.now() - sent < 900) return
    const state = useEditor.getState()
    const { project, playing } = state,
      id = project.activeTimelineId
    const root = document.querySelector<HTMLElement>('.tl-lanes-scroll')
    const lanes = bounds(root)
    const el = hit && root ? root.querySelector<HTMLElement>('[data-clip-id="' + CSS.escape(hit.id) + '"]') : null
    if (reveal && root && el && lanes && cfg.follow && !cfg.privacy) {
      const b = el.getBoundingClientRect()
      if (b.left < lanes.x || b.right > lanes.x + lanes.w)
        root.scrollLeft += b.x - lanes.x + Math.min(b.width, lanes.w) * 0.5 - lanes.w * 0.5
      if (b.top < lanes.y || b.bottom > lanes.y + lanes.h)
        root.scrollTop += b.y - lanes.y + b.height * 0.5 - lanes.h * 0.5
      reveal = false
    }
    const b = bounds(el)
    const tl = getTimeline(project, id)
    const track = tl.tracks.find((t) => t.id === hit?.trackId)
    const chat =
      cfg.source === 'internal'
        ? bounds(document.querySelector('.agent-float .agent-thread') ?? document.querySelector('.agent-thread'))
        : undefined
    const frame = livePlayhead(id, playheadOf(state))
    const separate = ready && player && !playing && !state.scrubbing
    const monitor = separate ? surface : document.querySelector<HTMLCanvasElement>('#kb-preview-canvas')
    const data: Feed = {
      kind: 'feed',
      width: innerWidth,
      height: innerHeight,
      lanes,
      chat,
      epoch,
      serial,
      error,
      clip: b && lanes ? intersect(b, lanes) : undefined,
      track: track?.name ?? hit?.trackId ?? '',
      start: (hit?.startFrame ?? frame) / project.fps,
      time: (separate && player ? player.clock.frame : frame) / project.fps,
      playing,
      reviewing
    }
    if (monitor && monitor.width && monitor.height && !cfg.privacy) {
      const ratio = Math.min(1, 960 / Math.max(monitor.width, monitor.height))
      const w = Math.round(monitor.width * ratio),
        h = Math.round(monitor.height * ratio)
      if (scaled.width !== w || scaled.height !== h) {
        scaled.width = w
        scaled.height = h
      }
      ctx.drawImage(monitor, 0, 0, w, h)
      busy = true
      sent = performance.now()
      const version = attempt
      void createImageBitmap(scaled)
        .then((image) => {
          try {
            if (!disposed && version === attempt) bus.postMessage({ ...data, image })
            else busy = false
          } finally {
            image.close()
          }
        })
        .catch(() => {
          busy = false
          if (!disposed) bus.postMessage(data)
        })
    } else bus.postMessage(data)
  }
  const timer = window.setInterval(emit, 1000 / 24)
  const off = window.desktop.aiLiveClosed(() => {
    if (session?.key === key) {
      session.dispose()
      session = undefined
    }
  })
  return () => {
    disposed = true
    audio.set()
    clearInterval(timer)
    off()
    unsubscribe()
    release()
    bus.close()
  }
}
