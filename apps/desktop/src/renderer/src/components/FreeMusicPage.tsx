import { useEffect, useMemo, useRef, useState, type DragEvent } from 'react'
import type { FreeMusicFile, FreeMusicListing } from '../../../shared/freeMusic'
import type { SfxTagWriteResult } from '../../../shared/sfxTags'
import { musicStyleLabel } from '../../../shared/musicChannel'
import { captureImportTarget } from '../lib/ingestMedia'
import { appendAssetToTimeline } from '../lib/appendAsset'
import { setTimelineDragGhost } from '../lib/assetThumb'
import { writeExternalDrag } from '../lib/dnd'
import { ensureExternalAssets } from '../lib/externalAssets'
import type { MenuAnchor } from '../lib/floatingMenu'
import { formatMusicDuration, freeMusicName, freeMusicNow, loadFreeMusic, onFreeMusicChange } from '../lib/freeMusic'
import { stopPreview } from '../lib/sfx/client'
import { desktopCall, uiFail } from '../lib/uiLog'
import { useEditor } from '../store'
import { pickFavorites, useFavorites } from '../store/favoriteStore'
import { useSfx } from '../store/sfxStore'
import { CategoryRail, FAVORITES_CATEGORY, FavStar } from './CategoryRail'
import { ContextMenu, type ContextMenuItem } from './ContextMenu'
import { FREE_MUSIC_TEXT, useFreeLibraryFull } from './FreeLibraryFull'
import { SfxMetaDialog } from './SfxMetaDialog'

const ALL = 'all'
/** 时间线上音频片段的颜色（.clip.audio），拖拽预览用同一个色 */
const MUSIC_COLOR = '#16a34a'

/**
 * 试听：一次只放一首，HTMLAudioElement 流式播（整首解码太占内存），可以拖进度。
 * 换页 / 关窗口时停掉。
 */
function useMusicAudition(volume: number, onError: (message: string) => void) {
  const audioRef = useRef<HTMLAudioElement | null>(null)
  const [playing, setPlaying] = useState<string | null>(null)
  const [progress, setProgress] = useState({ at: 0, total: 0 })

  const stop = (): void => {
    const el = audioRef.current
    if (el) {
      el.pause()
      el.removeAttribute('src')
      el.load()
    }
    setPlaying(null)
    setProgress({ at: 0, total: 0 })
  }

  useEffect(() => () => stop(), [])
  useEffect(() => {
    if (audioRef.current) audioRef.current.volume = volume
  }, [volume])

  const toggle = (file: FreeMusicFile): void => {
    if (playing === file.id) {
      stop()
      return
    }
    stopPreview()
    let el = audioRef.current
    if (!el) {
      el = new Audio()
      audioRef.current = el
      el.addEventListener('timeupdate', () => setProgress({ at: el?.currentTime ?? 0, total: el && Number.isFinite(el.duration) ? el.duration : 0 }))
      el.addEventListener('ended', () => {
        setPlaying(null)
        setProgress({ at: 0, total: 0 })
      })
    }
    el.volume = volume
    el.src = window.desktop.toMediaUrl(file.path)
    setPlaying(file.id)
    setProgress({ at: 0, total: file.durationSec ?? 0 })
    void el.play().catch((error: unknown) => {
      setPlaying(null)
      onError(uiFail('sfx', `试听「${freeMusicName(file)}」失败`, error, { path: file.path }))
    })
  }

  const seek = (ratio: number): void => {
    const el = audioRef.current
    if (!el || !Number.isFinite(el.duration)) return
    el.currentTime = Math.max(0, Math.min(el.duration - 0.05, ratio * el.duration))
  }

  return { playing, progress, toggle, stop, seek }
}

/**
 * 音效窗口「无版权音乐」页：CC0 背景音乐（素材\无版权音乐，见 main/freeMusic.ts）。
 * 左边分类（= 一级文件夹），右边一首一行：中文名、说明、风格、时长。曲子长，所以用列表、不画波形卡片。
 * 安装包只带一部分曲子（listing.subset）时提示还有完整曲库，右上「完整曲库…」选曲库位置 / 打开默认解压位置。
 * AI 配乐渠道选「无版权音乐」时，AI 也从这里挑（lib/musicChannel.ts）。
 */
export function FreeMusicPage() {
  const [listing, setListing] = useState<FreeMusicListing | null>(freeMusicNow)
  const [loadError, setLoadError] = useState('')
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<string>(ALL)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [menu, setMenu] = useState<{ anchor: MenuAnchor; file: FreeMusicFile } | null>(null)
  const [editing, setEditing] = useState<FreeMusicFile | null>(null)
  const favIds = useFavorites((s) => s.lists.sfx)
  const toggleFavorite = useFavorites((s) => s.toggle)
  const volume = useSfx((s) => s.previewVolume)
  const setVolume = useSfx((s) => s.setPreviewVolume)
  const setStatus = useEditor((s) => s.setStatus)
  const audition = useMusicAudition(volume, setStatus)

  useEffect(() => {
    const off = onFreeMusicChange(() => setListing(freeMusicNow()))
    void loadFreeMusic()
      .then((next) => {
        setListing(next)
        setLoadError('')
      })
      .catch((error: unknown) => setLoadError(uiFail('sfx', '读取无版权音乐失败', error)))
    return off
  }, [])

  const files = useMemo(() => listing?.files ?? [], [listing])
  const railItems = useMemo(
    () => [
      { id: ALL, label: '全部', count: files.length },
      ...(listing?.categories ?? []).map((cat) => ({ id: cat.name, label: cat.name, count: cat.count, title: cat.use ? `${cat.name}：${cat.use}` : cat.name }))
    ],
    [files.length, listing]
  )
  const favorites = useMemo(() => pickFavorites(favIds, files, (file) => file.id), [favIds, files])
  const base = useMemo(
    () => (filter === FAVORITES_CATEGORY ? favorites : files.filter((file) => filter === ALL || file.category === filter)),
    [favorites, files, filter]
  )
  /** 空格隔开的几个词都要对上（中文名、描述、原曲名、作者、风格、相对路径） */
  const items = useMemo(() => {
    const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean)
    if (!terms.length) return base
    return base.filter((file) => {
      const hay = `${file.title ?? ''} ${file.description ?? ''} ${file.originalTitle ?? ''} ${file.author ?? ''} ${(file.styles ?? []).map(musicStyleLabel).join(' ')} ${file.rel}`.toLowerCase()
      return terms.every((term) => hay.includes(term))
    })
  }, [base, query])

  /** 接到配乐轨末尾（和外部资产窗口双击音乐一样） */
  const append = async (file: FreeMusicFile): Promise<void> => {
    if (busyId) return
    setBusyId(file.id)
    try {
      const timelineId = useEditor.getState().project.activeTimelineId
      const current = captureImportTarget(timelineId)
      const [asset] = await ensureExternalAssets([file.path], current)
      if (!current()) return
      if (asset && appendAssetToTimeline(asset.id, { timelineId, audioRole: 'music' })) setStatus(`已把「${freeMusicName(file)}」接到配乐轨末尾`)
    } catch (error) {
      setStatus(uiFail('sfx', `「${freeMusicName(file)}」放到时间线失败`, error, { path: file.path }))
    } finally {
      setBusyId(null)
    }
  }

  /** 从 0 秒铺满整条片子，按小节适配到画面长度（lib/musicFit.ts） */
  const fillWhole = async (file: FreeMusicFile): Promise<void> => {
    if (busyId) return
    setBusyId(file.id)
    try {
      // 和 AI 配乐同一条落轨规则：进配乐轨、从 0 帧起、按小节适配到画面结束
      const { activeTimelineId: timelineId, fps } = useEditor.getState().project
      const current = captureImportTarget(timelineId)
      const { importAndPlaceAudio } = await import('../lib/agentTools')
      if (!current()) return
      const placed = await importAndPlaceAudio(file.path, fps, { timelineId, startFrame: 0, volume: 0.25 }, '配乐', 'music', { fit: 'full' })
      setStatus(placed.ok === false ? String(placed.message ?? '放上时间线失败') : `已用「${freeMusicName(file)}」铺满整片（按小节适配到画面长度），音量 25%`)
    } catch (error) {
      setStatus(uiFail('sfx', `「${freeMusicName(file)}」铺满整片失败`, error, { path: file.path }))
    } finally {
      setBusyId(null)
    }
  }

  const onDragStart = (event: DragEvent<HTMLDivElement>, file: FreeMusicFile): void => {
    writeExternalDrag(event.dataTransfer, [file.path])
    setTimelineDragGhost(event.dataTransfer, { thumb: null, label: '配乐', color: MUSIC_COLOR })
  }

  const reveal = (file: FreeMusicFile): void => {
    void desktopCall('sfx', 'freeMusicReveal', () => window.desktop.freeMusicReveal(file.path))
      .then((ok) => {
        if (!ok) setStatus('这个文件已经不在了')
      })
      .catch((error: unknown) => setStatus(uiFail('sfx', '在资源管理器中显示失败', error)))
  }

  const openDir = (): void => {
    void desktopCall('sfx', 'freeMusicOpenDir', () => window.desktop.freeMusicOpenDir())
      .then((problem) => {
        if (problem) setStatus(`打不开无版权音乐文件夹：${problem}`)
      })
      .catch((error: unknown) => setStatus(uiFail('sfx', '打开无版权音乐文件夹失败', error)))
  }

  const onSaved = (result: SfxTagWriteResult): void => {
    setEditing(null)
    audition.stop()
    setStatus(result.message)
    void loadFreeMusic(true).catch((error: unknown) => setLoadError(uiFail('sfx', '重新读取无版权音乐失败', error)))
  }

  // 「安装包只带了 224 首」的提示和右上「完整曲库…」（和无版权音效页共用，见 FreeLibraryFull.tsx）
  const fullLibrary = useFreeLibraryFull({
    listing,
    text: FREE_MUSIC_TEXT,
    ipc: 'freeMusic',
    api: {
      pickDir: () => window.desktop.freeMusicPickDir(),
      resetDir: () => window.desktop.freeMusicResetDir(),
      openUnpackDir: () => window.desktop.freeMusicOpenUnpackDir()
    },
    reload: () => loadFreeMusic(true),
    beforeReload: () => audition.stop(),
    setStatus,
    setLoadError
  })

  const menuItems = (file: FreeMusicFile): ContextMenuItem[] => {
    const favored = favIds.includes(file.id)
    return [
      { kind: 'title', label: freeMusicName(file) },
      { label: audition.playing === file.id ? '停止试听' : '试听', onClick: () => audition.toggle(file) },
      { label: '接到配乐轨末尾', onClick: () => void append(file), disabled: Boolean(busyId) },
      { label: '铺满整片（按小节适配片长）', onClick: () => void fillWhole(file), disabled: Boolean(busyId) },
      {
        label: '编辑名称和描述',
        title: '写进音频文件自带的信息（不重新编码）',
        onClick: () => {
          audition.stop()
          setEditing(file)
        }
      },
      { kind: 'sep' },
      { label: favored ? '取消收藏' : '收藏', onClick: () => toggleFavorite('sfx', file.id) },
      { label: '在资源管理器中显示', onClick: () => reveal(file) }
    ]
  }

  let note = ''
  if (loadError) note = `读不出无版权音乐：${loadError}`
  else if (!listing) note = '正在读取无版权音乐…'
  else if (filter === FAVORITES_CATEGORY && !favorites.length) note = '还没有收藏的无版权音乐。鼠标移到一行上点 ☆ 收藏，再点一次取消。'
  else if (!items.length && query.trim()) note = `没有名称、描述或风格包含「${query.trim()}」的曲子（几个词用空格隔开时要全部对上）。`
  else if (!items.length && files.length) note = '这个分类里没有曲子。'
  else note = '单击试听（再点停止）· 双击接到配乐轨末尾 · 拖到时间线 · 右键铺满整片 / 编辑名称和描述。全部是 CC0，可商用、不用署名。'

  const progressRatio = audition.progress.total > 0 ? Math.min(1, audition.progress.at / audition.progress.total) : 0

  return (
    <div className="asset-library sfx-page free-music-page">
      <div className="asset-header">
        <div className="asset-bar">
          <input
            className="asset-search"
            placeholder="搜索无版权音乐：轻快、钢琴、悬疑、科技、爵士…（空格隔开多个词）"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
          <button type="button" className="btn btn--mini" onClick={openDir} title="在资源管理器里打开无版权音乐文件夹">
            打开文件夹
          </button>
          {fullLibrary.button}
        </div>
        <div className="asset-bar sfx-sliders">
          <label className="sfx-slider">
            <span>音量</span>
            <input type="range" min={0.05} max={1} step={0.01} value={volume} onChange={(event) => setVolume(Number(event.target.value))} />
          </label>
        </div>
      </div>
      <div className="asset-body">
        <CategoryRail label="无版权音乐分类" items={railItems} active={filter} favoriteCount={favorites.length} onSelect={setFilter} />
        <div className="sfx-main">
          <div className="asset-scroll">
            <p className="asset-note">{note}</p>
            {listing?.error ? <p className="asset-note ext-warn">{listing.error}</p> : null}
            {fullLibrary.note}
            {items.length ? (
              <div className="free-music-list" role="list">
                {items.map((file) => {
                  const name = freeMusicName(file)
                  const isPlaying = audition.playing === file.id
                  const detail = [
                    name,
                    file.description,
                    file.originalTitle ? `原名：${file.originalTitle}${file.author ? ` · ${file.author}` : ''}` : file.author,
                    `分类：${file.category}${file.durationSec ? ` · ${formatMusicDuration(file.durationSec)}` : ''}`,
                    '单击试听 · 双击接到配乐轨末尾 · 可拖到时间线 · 右键更多'
                  ]
                    .filter(Boolean)
                    .join('\n')
                  return (
                    <div
                      key={file.id}
                      role="listitem"
                      className={['free-music-row', isPlaying ? 'free-music-row--playing' : '', busyId === file.id ? 'free-music-row--busy' : ''].filter(Boolean).join(' ')}
                      draggable
                      title={detail}
                      data-free-music-rel={file.rel}
                      onDragStart={(event) => onDragStart(event, file)}
                      onClick={() => audition.toggle(file)}
                      onDoubleClick={() => void append(file)}
                      onContextMenu={(event) => {
                        event.preventDefault()
                        setMenu({ anchor: { x: event.clientX, y: event.clientY, key: file.id }, file })
                      }}
                    >
                      <span className="free-music-play" aria-hidden>
                        {isPlaying ? '■' : '▶'}
                      </span>
                      <div className="free-music-main">
                        <div className="free-music-title">
                          <span className="free-music-name">{name}</span>
                          {file.originalTitle ? <span className="free-music-orig">{file.originalTitle}</span> : null}
                        </div>
                        {file.description ? <div className="free-music-desc">{file.description}</div> : null}
                        {isPlaying ? (
                          <div
                            className="free-music-progress"
                            onClick={(event) => {
                              event.stopPropagation()
                              const box = event.currentTarget.getBoundingClientRect()
                              audition.seek((event.clientX - box.left) / Math.max(1, box.width))
                            }}
                          >
                            <div className="free-music-progress-bar" style={{ width: `${progressRatio * 100}%` }} />
                          </div>
                        ) : null}
                      </div>
                      <div className="free-music-tags">
                        {(file.styles ?? []).slice(0, 2).map((id) => (
                          <span key={id} className="free-music-tag">
                            {musicStyleLabel(id)}
                          </span>
                        ))}
                      </div>
                      <span className="free-music-time">
                        {isPlaying && audition.progress.at > 0 ? `${formatMusicDuration(audition.progress.at)} / ` : ''}
                        {formatMusicDuration(file.durationSec)}
                      </span>
                      <FavStar scope="sfx" id={file.id} name={name} />
                    </div>
                  )
                })}
              </div>
            ) : null}
          </div>
        </div>
      </div>
      <ContextMenu anchor={menu?.anchor ?? null} items={menu ? menuItems(menu.file) : []} onClose={() => setMenu(null)} />
      {fullLibrary.menu}
      {editing ? (
        <SfxMetaDialog
          path={editing.path}
          fileName={editing.name}
          title={freeMusicName(editing)}
          description={editing.description ?? ''}
          onClose={() => setEditing(null)}
          onSaved={onSaved}
        />
      ) : null}
    </div>
  )
}
