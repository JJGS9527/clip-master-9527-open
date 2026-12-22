import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { activeLyricIndex, formatClock, nowAndNextLyric, parseLyrics } from '../lib/musicLyrics'
import { musicThumbUrl } from '../lib/musicThumb'
import {
  IconBack,
  IconDisc,
  IconImport,
  IconList,
  IconLyrics,
  IconNext,
  IconOrder,
  IconPause,
  IconPlay,
  IconPrev,
  IconRepeat,
  IconRepeatOne,
  IconShuffle,
  IconShuffleImage,
  IconTrash,
  IconVolume,
  MusicEq,
  VinylTonearm
} from './MusicIcons'
import { useMusic, type MusicRepeatMode, type MusicTrack } from '../store/musicStore'

const REPEAT_MODES: Array<{
  id: MusicRepeatMode
  label: string
  title: string
  Icon: (props: { size?: number }) => React.ReactElement
}> = [
    { id: 'order', label: '顺序播放', title: '按列表顺序播，播到最后一首就停', Icon: IconOrder },
    { id: 'all', label: '列表循环', title: '按列表顺序播，播完回到第一首', Icon: IconRepeat },
    { id: 'one', label: '单曲循环', title: '当前这首一直重复', Icon: IconRepeatOne },
    { id: 'shuffle', label: '随机播放', title: '每次随机挑下一首', Icon: IconShuffle }
  ]

/** 副标题：有署名就用署名，没有就退回风格描述 —— 总要有一行说明这是什么 */
function subtitleOf(track: MusicTrack): string {
  const credits = [track.composer ? `作曲 ${track.composer}` : '', track.writer ? `作词 ${track.writer}` : '']
    .filter(Boolean)
    .join(' · ')
  return credits || track.style || '未署名'
}

/**
 * 歌词状态：解析 + 算出该亮第几句。
 *
 * 抽成 hook 是因为歌词模式和黑胶模式都要用 —— 各算一份的话，
 * 同一时刻两种预览可能停在不同的句子上。
 * `offsetSec` 为正表示歌词整体延后，等价于拿「更早的进度」去查。
 */
function useActiveLyrics(lyrics: string, durationSec: number, currentTime: number, offsetSec: number) {
  const parsed = useMemo(() => parseLyrics(lyrics, durationSec), [lyrics, durationSec])
  const active = activeLyricIndex(parsed.lines, currentTime - offsetSec)
  return { ...parsed, active }
}

/** 滚动歌词。当前句左侧带律动条，整块靠 transform 平移 */
function LyricsScroll({
  lyrics,
  estimatedLines = 0,
  durationSec,
  currentTime,
  playing,
  offsetSec
}: {
  lyrics: string
  estimatedLines?: number
  durationSec: number
  currentTime: number
  playing: boolean
  /** 正数 = 歌词整体延后。等价于拿「更早的进度」去查该亮哪一句 */
  offsetSec: number
}) {
  const parsed = useActiveLyrics(lyrics, durationSec, currentTime, offsetSec)
  const estimated = Math.max(estimatedLines, parsed.estimated ?? 0)
  const active = parsed.active
  const viewportRef = useRef<HTMLDivElement>(null)
  const listRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const viewport = viewportRef.current
    const list = listRef.current
    if (!viewport || !list) return
    const row = list.children[Math.max(0, active)] as HTMLElement | undefined
    if (!row) return
    /**
     * 把当前句推到视口正中。
     *
     * 直接写 style.transform 而不是过 React state：这个 effect 每次 timeupdate
     * （约 4 次/秒）都会跑，走 state 等于每次都重渲染整块歌词。
     * 过渡动画交给 CSS 的 transition，位移看着是平滑滑动。
     */
    const center = (): void => {
      const offset = row.offsetTop + row.offsetHeight / 2 - viewport.clientHeight / 2
      list.style.transform = `translateY(${-Math.max(0, offset)}px)`
    }
    center()
    const ro = new ResizeObserver(center)
    ro.observe(viewport)
    ro.observe(row)
    return () => ro.disconnect()
  }, [active, parsed.lines])

  if (!parsed.lines.length) {
    return <div className="msc-lyrics msc-lyrics--empty">这首歌没有歌词</div>
  }

  return (
    <div className="msc-lyrics-view">
      <div className="msc-lyrics" ref={viewportRef}>
        <div className="msc-lyrics__list" ref={listRef}>
          {parsed.lines.map((line, index) => (
            <button
              type="button"
              disabled={line.section || !durationSec}
              title={line.section ? undefined : `跳到 ${formatClock(Math.max(0, line.time + offsetSec))}`}
              onClick={() => useMusic.getState().seek(line.time + offsetSec)}
              key={`${line.time}-${index}`}
              className={`msc-lyrics__line${index === active ? ' is-on' : ''}${line.section ? ' msc-lyrics__line--section' : ''
                }`}
            >
              {index === active && !line.section ? <MusicEq playing={playing} /> : null}
              <span>{line.text}</span>
            </button>
          ))}
        </div>
      </div>
      {parsed.timed ? (
        <div className="msc-lyrics__hint">{estimated ? `含 ${estimated} 行估算` : '按时间戳显示'} · 点击歌词定位</div>
      ) : (
        // 裸歌词没有时间信息，滚动位置是按音节数估的。不标出来用户会以为模型跑偏了
        <div className="msc-lyrics__hint">
          按音节估算 · 点击歌词定位
          {offsetSec !== 0 ? ` · 已偏移 ${offsetSec > 0 ? '+' : ''}${offsetSec.toFixed(1)}s` : ''}
        </div>
      )}
    </div>
  )
}

/**
 * 黑胶唱机：底座 + 转盘 + 唱臂，下方带一行滚动歌词。
 *
 * 唱片播放时转、暂停时停在原角度（用 animation-play-state，不是重置角度）。
 * 唱臂随播放进度缓慢往内圈移，和真唱机一致。
 */
function VinylStage({
  track,
  playing,
  currentTime,
  durationSec,
  offsetSec
}: {
  track: MusicTrack
  playing: boolean
  currentTime: number
  durationSec: number
  offsetSec: number
}) {
  const thumb = musicThumbUrl(track.thumbPath)
  const parsed = useActiveLyrics(track.lyricsLrc || track.lyrics, durationSec, currentTime, offsetSec)
  const { now, next } = nowAndNextLyric(parsed.lines, parsed.active)
  // 进度 0→1 映射成唱臂 2°→12°：真唱机的角行程本来就很小，转太多会假
  const progress = durationSec > 0 ? Math.min(1, Math.max(0, currentTime / durationSec)) : 0
  const armAngle = 2 + progress * 10

  return (
    <div className="msc-vinyl">
      <div className="msc-vinyl__deck">
        <div className="msc-vinyl__platter">
          <div className={`msc-vinyl__disc${playing ? ' is-spinning' : ''}`}>
            <div className="msc-vinyl__label">
              {thumb ? <img src={thumb} alt="" draggable={false} /> : null}
              <span className="msc-vinyl__label-text">{track.title}</span>
            </div>
          </div>
        </div>
        <VinylTonearm angle={armAngle} />
        {/* 底座左下角的旋钮，纯装饰 —— 少了它底座会像一块空板 */}
        <div className="msc-vinyl__knob" />
      </div>
      <div className="msc-vinyl__lyrics">
        <div className="msc-vinyl__now">{now || '　'}</div>
        <div className="msc-vinyl__next">{next}</div>
      </div>
    </div>
  )
}

/** 右栏队列项：小封面 + 歌名/作者两行 + 右侧时长，当前播放的那首高亮并显示律动条 */
function QueueRow({ track, index }: { track: MusicTrack; index: number }) {
  const currentId = useMusic((s) => s.currentId)
  const playing = useMusic((s) => s.playing)
  const select = useMusic((s) => s.select)
  const play = useMusic((s) => s.play)
  const pause = useMusic((s) => s.pause)
  const removeTrack = useMusic((s) => s.removeTrack)
  const rerollThumb = useMusic((s) => s.rerollThumb)
  const addToAssets = useMusic((s) => s.addToAssets)

  const active = currentId === track.id
  const missing = useMusic((s) => s.missing[track.id])
  const thumb = musicThumbUrl(track.thumbPath)

  return (
    <div
      className={`msc-q__row${active ? ' is-on' : ''}`}
      onClick={() => select(track.id)}
      onDoubleClick={(event) => { if (!(event.target as HTMLElement).closest('button')) play(track.id) }}
    >
      <div className="msc-q__lead">
        {/* 序号平时占位，悬停或正在播时换成播放/暂停按钮 */}
        <span className="msc-q__index">{index + 1}</span>
        <button
          type="button"
          className="msc-q__play"
          title={active && playing ? '暂停' : '播放'}
          aria-label={active && playing ? '暂停' : '播放'}
          onClick={(event) => {
            event.stopPropagation()
            if (active && playing) pause()
            else play(track.id)
          }}
        >
          {active && playing ? <IconPause size={13} /> : <IconPlay size={13} />}
        </button>
      </div>
      <div className="msc-q__thumb">
        {thumb ? <img src={thumb} alt="" draggable={false} /> : <span />}
      </div>
      <div className="msc-q__text">
        <strong title={track.title}>{missing && <span className="msc-item__tag is-missing">文件缺失</span>}{track.title}</strong>
        <em
          title={
            track.modelId === 'piano-roll' ? '钢琴卷帘 · WAV' : track.providerId
              ? `云端 ${track.providerId} · ${track.modelId}`
              : [track.modelId || '引擎默认模型', track.steps > 0 && `${track.steps} 步`].filter(Boolean).join(' · ')
          }
        >
          {subtitleOf(track)}
        </em>
      </div>
      <div className="msc-q__tail">
        <span className="msc-q__dur">{formatClock(track.durationSec)}</span>
        {active ? <MusicEq playing={playing} /> : null}
        <span className="msc-q__tools">
          <button
            type="button"
            title="换一张封面"
            aria-label="换一张封面"
            onClick={(event) => {
              event.stopPropagation()
              void rerollThumb(track.id)
            }}
          >
            <IconShuffleImage size={14} />
          </button>
          <button
            type="button"
            title="加入素材库"
            aria-label="加入素材库"
            onClick={(event) => {
              event.stopPropagation()
              void addToAssets(track.id)
            }}
          >
            <IconImport size={14} />
          </button>
          <button
            type="button"
            className="is-danger"
            title="从列表移除（不删文件）"
            aria-label="从列表移除"
            onClick={(event) => {
              event.stopPropagation()
              removeTrack(track.id)
            }}
          >
            <IconTrash size={14} />
          </button>
        </span>
      </div>
    </div>
  )
}

export function MusicPlayerView() {
  const tracks = useMusic((s) => s.tracks)
  const checkMissing = useMusic((s) => s.checkMissing)
  const message = useMusic((s) => s.message)
  const [query, setQuery] = useState('')
  const [showStage, setShowStage] = useState(false)
  const visible = useMemo(() => {
    const terms = query.trim().toLowerCase().split(/\s+/)
    return tracks.filter((t) => {
      const text = [t.title, t.style, t.composer, t.writer, t.lyrics, t.modelId].join(' ').toLowerCase()
      return terms.every((word) => text.includes(word))
    })
  }, [tracks, query])
  useEffect(() => { void checkMissing() }, [checkMissing, tracks.length])
  const currentId = useMusic((s) => s.currentId)
  const playing = useMusic((s) => s.playing)
  const currentTime = useMusic((s) => s.currentTime)
  const duration = useMusic((s) => s.duration)
  const volume = useMusic((s) => s.volume)
  const lastVolume = useRef(volume || 0.9)
  useEffect(() => { if (volume > 0) lastVolume.current = volume }, [volume])
  const previewMode = useMusic((s) => s.previewMode)
  const repeat = useMusic((s) => s.repeat)
  const setTab = useMusic((s) => s.setTab)
  const setPreviewMode = useMusic((s) => s.setPreviewMode)
  const setRepeat = useMusic((s) => s.setRepeat)
  const nudgeLyricOffset = useMusic((s) => s.nudgeLyricOffset)
  const aligningId = useMusic((s) => s.aligningId)
  const alignLyrics = useMusic((s) => s.alignLyrics)
  const clearAlignment = useMusic((s) => s.clearAlignment)
  const toggle = useMusic((s) => s.toggle)
  const next = useMusic((s) => s.next)
  const prev = useMusic((s) => s.prev)
  const seek = useMusic((s) => s.seek)
  const setVolume = useMusic((s) => s.setVolume)

  const track = tracks.find((item) => item.id === currentId) ?? null
  // 元数据读出来的时长更准，没读到就用列表里记的
  const total = duration > 0 ? duration : (track?.durationSec ?? 0)
  const cover = track ? musicThumbUrl(track.thumbPath) : ''
  // 进度条和音量条的已填充比例。走 CSS 变量而不是两层 div，滑块拖起来不会掉帧
  const seekPct = total > 0 ? Math.min(100, (currentTime / total) * 100) : 0

  return (
    <div className="msc-player" data-pane={showStage && track ? 'stage' : 'queue'} tabIndex={-1} onKeyDown={(event) => {
      if ((event.target as HTMLElement).closest('input,select,textarea,button') || event.ctrlKey || event.metaKey || event.altKey) return
      if (event.code === 'Space') { if (!event.repeat) toggle() }
      else if (event.key === 'ArrowLeft') seek(currentTime - 5)
      else if (event.key === 'ArrowRight') seek(currentTime + 5)
      else return
      event.preventDefault()
      event.stopPropagation()
    }}>
      {/* ── 左：封面铺底的预览台 ── */}
      <div className="msc-stage">
        {cover ? (
          <div className="msc-stage__bg" style={{ backgroundImage: `url("${cover}")` }} />
        ) : (
          <div className="msc-stage__bg msc-stage__bg--none" />
        )}
        <div className="msc-stage__scrim" />

        {/* 顶部一行：返回箭头 + 当前曲封面与署名。
            不再单独放一条「音乐播放器」标题 —— 面板第一行的页面切换已经是标题了 */}
        <div className="msc-stage__title">
          <button
            type="button"
            className="msc-ghost"
            title="回到音乐生成"
            aria-label="回到音乐生成"
            onClick={() => setTab('generate')}
          >
            <IconBack size={17} />
          </button>
          {track ? (
            <>
              <div className="msc-stage__cover">
                {cover ? <img src={cover} alt="" draggable={false} /> : <span />}
              </div>
              <div className="msc-stage__meta">
                <strong title={track.title}>{track.title}</strong>
                <em title={subtitleOf(track)}>{subtitleOf(track)}</em>
              </div>
            </>
          ) : (
            <div className="msc-stage__meta">
              <strong>音乐播放器</strong>
              <em>双击列表中的歌曲开始播放</em>
            </div>
          )}
        </div>

        <div className="msc-stage__body">
          {!track ? (
            <button type="button" className="btn btn--mini" onClick={() => setTab('generate')}>去生成音乐</button>
          ) : previewMode === 'vinyl' ? (
            <VinylStage
              track={track}
              playing={playing}
              currentTime={currentTime}
              durationSec={total}
              offsetSec={track.lyricOffsetSec}
            />
          ) : (
            <LyricsScroll
              /* 对齐过就用带时间戳的 LRC，parseLyrics 会自动走真同步分支 */
              lyrics={track.lyricsLrc || track.lyrics}
              estimatedLines={track.lyricEstimatedLines}
              durationSec={total}
              currentTime={currentTime}
              playing={playing}
              offsetSec={track.lyricOffsetSec}
            />
          )}
        </div>
      </div>

      {/* ── 右：播放列表 ── */}
      <div className="msc-q">
        <div className="msc-q__head">
          <IconList size={16} />
          <span>播放列表</span>
          <span className="msc-q__count">{query ? `${visible.length}/` : ''}{tracks.length} 首</span>
          <button type="button" className="btn btn--mini" onClick={() => void checkMissing()} title="重新检查曲库中的文件是否存在">查缺失</button>
        </div>
        <input className="msc-q__search" type="search" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="搜索曲库" placeholder="搜索歌名、歌词、风格或署名" />
        {/* 播放顺序按钮行 */}
        <div className="msc-q__modes" role="group" aria-label="播放顺序">
          {REPEAT_MODES.map((item) => (
            <button
              key={item.id}
              type="button"
              className={`msc-chip${repeat === item.id ? ' is-on' : ''}`}
              aria-pressed={repeat === item.id}
              title={item.title}
              onClick={() => setRepeat(item.id)}
            >
              <item.Icon size={14} />
              <span>{item.label}</span>
            </button>
          ))}
        </div>
        <div className="msc-q__list">
          {visible.length ? (
            visible.map((item, index) => <QueueRow key={item.id} track={item} index={index} />)
          ) : tracks.length ? (
            <div className="msc-empty">没有匹配的歌曲。<button type="button" className="btn btn--mini" onClick={() => setQuery('')}>清除搜索</button></div>
          ) : (
            <div className="msc-empty">
              还没有生成过歌曲。去「音乐生成」写好歌词和风格，点「生成歌曲」。
            </div>
          )}
        </div>
        {message && <div className="msc-player-message" role="status" title={message}>{message}</div>}
      </div>

      {/* ── 底部通栏控件行 ── */}
      <div className="msc-bar">
        <div className="msc-bar__now">
          <div className="msc-bar__cover">{cover ? <img src={cover} alt="" draggable={false} /> : <span />}</div>
          <div className="msc-bar__meta">
            <strong title={track?.title ?? ''}>{track ? track.title : '未选择歌曲'}</strong>
            <em>{track ? subtitleOf(track) : ''}</em>
          </div>
        </div>

        <div className="msc-bar__center">
          <div className="msc-bar__keys">
            <button
              type="button"
              className="msc-ghost"
              title="上一首"
              aria-label="上一首"
              onClick={prev}
              disabled={!tracks.length}
            >
              <IconPrev size={19} />
            </button>
            <button
              type="button"
              className="msc-play"
              title={playing ? '暂停' : '播放'}
              aria-label={playing ? '暂停' : '播放'}
              onClick={toggle}
              disabled={!tracks.length}
            >
              {playing ? <IconPause size={17} /> : <IconPlay size={17} />}
            </button>
            <button
              type="button"
              className="msc-ghost"
              title="下一首"
              aria-label="下一首"
              onClick={next}
              disabled={!tracks.length}
            >
              <IconNext size={19} />
            </button>
          </div>
          <div className="msc-bar__seek">
            <span className="msc-clock">{formatClock(currentTime)}</span>
            <input
              className="msc-range"
              style={{ '--pct': `${seekPct}%` } as CSSProperties}
              type="range"
              min={0}
              max={Math.max(0.01, total)}
              step={0.01}
              value={Math.min(currentTime, total)}
              disabled={!track || total <= 0}
              aria-label="播放进度"
              onChange={(event) => seek(Number(event.target.value))}
            />
            <span className="msc-clock">{formatClock(total)}</span>
          </div>
        </div>

        <div className="msc-bar__side">
          {/* 强制对齐：拿真时间戳，比手动偏移根治。只在歌词模式下出现 */}
          {track?.lyrics.trim() && previewMode === 'lyrics' ? (
            <div className="msc-nudge">
              <button
                type="button"
                className={`msc-nudge__align${track.lyricsLrc ? ' is-on' : ''}`}
                disabled={Boolean(aligningId)}
                title={
                  aligningId === track.id
                    ? '正在对齐…'
                    : track.lyricsLrc
                      ? '已是真时间戳歌词。点一下重新对齐'
                      : '用强制对齐拿真逐字时间戳（需要下载对齐模型，耗时较久）'
                }
                onClick={() => void alignLyrics(track.id)}
              >
                {aligningId === track.id ? '对齐中…' : track.lyricsLrc ? '已对齐' : '对齐歌词'}
              </button>
              {track.lyricsLrc ? (
                <button
                  type="button"
                  title="丢掉对齐结果，回到按音节估算"
                  aria-label="丢掉对齐结果"
                  onClick={() => clearAlignment(track.id)}
                >
                  ✕
                </button>
              ) : null}
            </div>
          ) : null}
          {/* 手动微调：对齐过就不需要了，所以只在没有 LRC 时出现 */}
          {track?.lyrics.trim() && previewMode === 'lyrics' && !track.lyricsLrc ? (
            <div className="msc-nudge" title="歌词和人声对不上时用这里对齐，每首歌单独记住">
              <button
                type="button"
                aria-label="歌词提前 0.5 秒"
                title="歌词提前 0.5 秒（当前句落后于人声时按）"
                onClick={() => nudgeLyricOffset(track.id, -0.5)}
              >
                −
              </button>
              <button
                type="button"
                className="msc-nudge__val"
                aria-label="歌词偏移，点击归零"
                title="点一下归零"
                onClick={() => nudgeLyricOffset(track.id, null)}
              >
                {track.lyricOffsetSec === 0
                  ? '对齐'
                  : `${track.lyricOffsetSec > 0 ? '+' : ''}${track.lyricOffsetSec.toFixed(1)}s`}
              </button>
              <button
                type="button"
                aria-label="歌词延后 0.5 秒"
                title="歌词延后 0.5 秒（当前句超前人声时按）"
                onClick={() => nudgeLyricOffset(track.id, 0.5)}
              >
                ＋
              </button>
            </div>
          ) : null}
          {/* 预览模式切换按要求放在控件行里 */}
          <div className="msc-seg">
            <button
              type="button"
              className="msc-queue-toggle"
              aria-label="显示播放列表"
              onClick={() => setShowStage(false)}
            >
              <IconList size={16} />
              <span>列表</span>
            </button>
            <button
              type="button"
              className={previewMode === 'lyrics' ? 'is-on' : ''}
              title="左侧显示滚动歌词"
              aria-label="歌词模式"
              onClick={() => { setPreviewMode('lyrics'); setShowStage(true) }}
            >
              <IconLyrics size={16} />
              <span>歌词</span>
            </button>
            <button
              type="button"
              className={previewMode === 'vinyl' ? 'is-on' : ''}
              title="左侧显示黑胶唱片"
              aria-label="黑胶唱片模式"
              onClick={() => { setPreviewMode('vinyl'); setShowStage(true) }}
            >
              <IconDisc size={16} />
              <span>黑胶</span>
            </button>
          </div>
          <div className="msc-bar__vol">
            <button
              type="button"
              className="msc-ghost"
              title={volume > 0 ? '静音' : '恢复音量'}
              aria-label={volume > 0 ? '静音' : '恢复音量'}
              onClick={() => setVolume(volume > 0 ? 0 : lastVolume.current)}
            >
              <IconVolume size={17} muted={volume <= 0} />
            </button>
            <input
              className="msc-range msc-range--vol"
              style={{ '--pct': `${Math.round(volume * 100)}%` } as CSSProperties}
              type="range"
              min={0}
              max={100}
              value={Math.round(volume * 100)}
              aria-label="音量"
              onChange={(event) => setVolume(Number(event.target.value) / 100)}
            />
          </div>
        </div>
      </div>
    </div>
  )
}
