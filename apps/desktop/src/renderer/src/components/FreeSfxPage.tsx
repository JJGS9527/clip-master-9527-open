import { useEffect, useMemo, useRef, useState, type CSSProperties, type DragEvent } from 'react'
import type { FreeSfxFile, FreeSfxListing } from '../../../shared/freeSfx'
import type { SfxTagWriteResult } from '../../../shared/sfxTags'
import { MOTION_GAP, keepMotionGridMetrics, motionGridMetrics, observeMotionGrid, type MotionGridMetrics } from '../lib/motionGrid'
import { decodeAudioFile, drawBufferWaveform, playAudioBuffer, stopPreview, unlockAudio } from '../lib/sfx/client'
import { setTimelineDragGhost } from '../lib/assetThumb'
import { writeSfxDrag } from '../lib/dnd'
import type { MenuAnchor } from '../lib/floatingMenu'
import { freeFileEntry, freeSfxName, freeSfxNow, loadFreeSfx, onFreeSfxChange } from '../lib/freeSfx'
import { placeSfx } from '../lib/sfxPlace'
import { desktopCall, uiFail } from '../lib/uiLog'
import { useSfx } from '../store/sfxStore'
import { playheadOf, useEditor } from '../store'
import { pickFavorites, useFavorites } from '../store/favoriteStore'
import { CategoryRail, FAVORITES_CATEGORY, FavStar } from './CategoryRail'
import { ContextMenu, type ContextMenuItem } from './ContextMenu'
import { FREE_SFX_TEXT, useFreeLibraryFull } from './FreeLibraryFull'
import { SfxMetaDialog } from './SfxMetaDialog'
import { SfxCaptionDialog, useCaptionReady, type CaptionFile } from './SfxCaptionDialog'
import { CAPTION_MENU_HINT } from '../../../shared/audioUnderstand'
import { ClapScore, SfxClapToggle, clapNote, clapOrdered, useClapSearch } from './SfxClapToggle'

const FALLBACK = motionGridMetrics(739)
/** 时间线上音频片段的颜色（.clip.audio），拖拽预览用同一个色 */
const SFX_COLOR = '#16a34a'
const ALL = 'all'

/** 卡片上的波形缩略图：滚进视野才解码（做法同 SfxPanel 的 SfxThumb 文件分支） */
function FreeSfxThumb({ path, thumbW, thumbH }: { path: string; thumbW: number; thumbH: number }) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const observer = new IntersectionObserver((items) => {
      if (items.some((item) => item.isIntersecting)) {
        setVisible(true)
        observer.disconnect()
      }
    })
    observer.observe(canvas)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    if (!visible) return
    let cancelled = false
    void decodeAudioFile(path).then((buffer) => {
      if (!cancelled && buffer && canvasRef.current) drawBufferWaveform(canvasRef.current, buffer, '#34d399')
    })
    return () => {
      cancelled = true
    }
  }, [path, visible, thumbH, thumbW])

  return (
    <div className="motion-thumb">
      <canvas ref={canvasRef} className="motion-canvas" width={thumbW * 2} height={thumbH * 2} />
    </div>
  )
}

/**
 * 音效窗口第三页「无版权音效」：CC0 真实录音音效（素材\无版权音效，见 main/freeSfx.ts）。
 * 布局同「自研音效」页：左边分类（= 一级文件夹），右边卡片。卡片名、搜索先用文件自带的名称 / 描述标签，
 * 右键「编辑名称和描述」直接写回文件。
 * 安装包只带一部分音效（listing.subset）时提示还有完整音效库，右上「完整音效库…」选位置 / 打开默认解压位置。
 */
export function FreeSfxPage() {
  const [listing, setListing] = useState<FreeSfxListing | null>(freeSfxNow)
  const [loadError, setLoadError] = useState('')
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<string>(ALL)
  const [playing, setPlaying] = useState<string | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [metrics, setMetrics] = useState<MotionGridMetrics>(FALLBACK)
  const [menu, setMenu] = useState<{ anchor: MenuAnchor; file: FreeSfxFile } | null>(null)
  const [editing, setEditing] = useState<FreeSfxFile | null>(null)
  /** 右键「用 AI 写描述」：正在写的那几个文件 */
  const [captioning, setCaptioning] = useState<CaptionFile[] | null>(null)
  const [captionOk, refreshCaption] = useCaptionReady()
  const scrollRef = useRef<HTMLDivElement>(null)
  const playTimer = useRef<number>(0)
  const favIds = useFavorites((s) => s.lists.sfx)
  const toggleFavorite = useFavorites((s) => s.toggle)
  const volume = useSfx((s) => s.previewVolume)
  const setVolume = useSfx((s) => s.setPreviewVolume)
  const setStatus = useEditor((s) => s.setStatus)
  // 「安装包只带了一部分音效」的提示和右上「完整音效库…」（和无版权音乐页共用，见 FreeLibraryFull.tsx）
  const fullLibrary = useFreeLibraryFull({
    listing,
    text: FREE_SFX_TEXT,
    ipc: 'freeSfx',
    api: {
      pickDir: () => window.desktop.freeSfxPickDir(),
      resetDir: () => window.desktop.freeSfxResetDir(),
      openUnpackDir: () => window.desktop.freeSfxOpenUnpackDir()
    },
    reload: () => loadFreeSfx(true),
    beforeReload: () => {
      stopPreview()
      setPlaying(null)
    },
    setStatus,
    setLoadError
  })

  useEffect(() => {
    const el = scrollRef.current
    if (!el) return
    return observeMotionGrid(el, (next) => setMetrics(keepMotionGridMetrics(next)))
  }, [])

  useEffect(() => {
    const off = onFreeSfxChange(() => setListing(freeSfxNow()))
    void loadFreeSfx()
      .then((next) => {
        setListing(next)
        setLoadError('')
      })
      .catch((error: unknown) => setLoadError(uiFail('sfx', '读取无版权音效失败', error)))
    return off
  }, [])

  useEffect(() => () => window.clearTimeout(playTimer.current), [])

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
  const clapCandidates = useMemo(() => base.map((file) => ({ path: file.path, name: freeSfxName(file), description: file.description ?? '' })), [base])
  const clap = useClapSearch(query, clapCandidates)

  /** 空格隔开的几个词都要对上（名称、描述、相对路径）；开着「按声音」时按 CLAP 的顺序（不再要求每个词都对上） */
  const shownItems = useMemo(() => {
    const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean)
    const textMatch = (file: FreeSfxFile): boolean => {
      const hay = `${file.title ?? ''} ${file.description ?? ''} ${file.rel}`.toLowerCase()
      return terms.every((term) => hay.includes(term))
    }
    const plain = (list: FreeSfxFile[]): Array<{ item: FreeSfxFile; cos?: number }> => list.map((item) => ({ item }))
    if (!terms.length) return plain(base)
    return clapOrdered(clap, base, (file) => file.path, textMatch) ?? plain(base.filter(textMatch))
  }, [base, clap, query])
  const items = useMemo(() => shownItems.map((row) => row.item), [shownItems])
  const cosOf = useMemo(() => new Map(shownItems.map((row) => [row.item.id, row.cos])), [shownItems])

  const play = async (file: FreeSfxFile): Promise<void> => {
    await unlockAudio()
    try {
      const buffer = await decodeAudioFile(file.path)
      if (!buffer) {
        setStatus(`音效文件读不到了：${file.path}`)
        return
      }
      const seconds = playAudioBuffer(buffer, volume)
      setPlaying(file.id)
      window.clearTimeout(playTimer.current)
      playTimer.current = window.setTimeout(() => setPlaying(null), seconds * 1000 + 80)
    } catch (error) {
      setStatus(uiFail('sfx', `音效「${freeSfxName(file)}」试听失败`, error, { sfxId: file.id }))
    }
  }

  const insert = async (file: FreeSfxFile): Promise<void> => {
    if (busyId) return
    const entry = freeFileEntry(file)
    setBusyId(file.id)
    setStatus(`正在放入音效「${entry.name}」…`)
    try {
      const result = await placeSfx(entry, { startFrame: playheadOf(useEditor.getState()), volume })
      setStatus(result.message)
    } catch (error) {
      setStatus(uiFail('sfx', `音效「${entry.name}」放入失败`, error, { sfxId: file.id }))
    } finally {
      setBusyId(null)
    }
  }

  const onDragStart = (event: DragEvent<HTMLDivElement>, file: FreeSfxFile): void => {
    writeSfxDrag(event.dataTransfer, file.id)
    const thumb = event.currentTarget.querySelector('canvas')
    setTimelineDragGhost(event.dataTransfer, { thumb: thumb instanceof HTMLCanvasElement ? thumb : null, label: '音效', color: SFX_COLOR })
  }

  const reveal = (file: FreeSfxFile): void => {
    void desktopCall('sfx', 'freeSfxReveal', () => window.desktop.freeSfxReveal(file.path))
      .then((ok) => {
        if (!ok) setStatus('这个文件已经不在了')
      })
      .catch((error: unknown) => setStatus(uiFail('sfx', '在资源管理器中显示失败', error)))
  }

  const onSaved = (result: SfxTagWriteResult): void => {
    setEditing(null)
    stopPreview()
    setStatus(result.message)
    void loadFreeSfx(true).catch((error: unknown) => setLoadError(uiFail('sfx', '重新读取无版权音效失败', error)))
  }

  const captionFile = (file: FreeSfxFile): CaptionFile => ({ path: file.path, fileName: file.name, title: freeSfxName(file), description: file.description ?? '' })
  const startCaption = (list: FreeSfxFile[]): void => {
    stopPreview()
    setCaptioning(list.map(captionFile))
  }

  const menuItems = (file: FreeSfxFile): ContextMenuItem[] => {
    const favored = favIds.includes(file.id)
    return [
      { kind: 'title', label: freeSfxName(file) },
      { label: '放到播放头', onClick: () => void insert(file), disabled: Boolean(busyId) },
      {
        label: '编辑名称和描述',
        title: '写进音频文件自带的信息（不重新编码）',
        onClick: () => {
          stopPreview()
          setEditing(file)
        }
      },
      {
        label: '用 AI 写描述',
        title: captionOk ? '听一遍写描述，先给你看、可以改，确认后才写进文件' : CAPTION_MENU_HINT,
        disabled: !captionOk,
        onClick: () => startCaption([file])
      },
      ...(items.length > 1
        ? [
          {
            label: `用 AI 写描述（本页 ${items.length} 个）`,
            title: captionOk ? '给这个分类 / 搜索结果里显示着的音效都写描述，先给你看、可以改，确认后才写进文件' : CAPTION_MENU_HINT,
            disabled: !captionOk,
            onClick: () => startCaption(items)
          }
        ]
        : []),
      { kind: 'sep' },
      { label: favored ? '取消收藏' : '收藏', onClick: () => toggleFavorite('sfx', file.id) },
      { label: '在资源管理器中显示', onClick: () => reveal(file) }
    ]
  }

  let note = ''
  if (loadError) note = `读不出无版权音效：${loadError}`
  else if (!listing) note = '正在读取无版权音效…'
  else if (filter === FAVORITES_CATEGORY && !favorites.length) note = '还没有收藏的无版权音效。鼠标移到卡片上点左上角的 ☆ 收藏，再点一次取消。'
  else if (clap.active && clapNote(clap) && (items.length || !clap.rank)) note = clapNote(clap)
  else if (!items.length && query.trim()) note = `没有名称、描述或文件夹名包含「${query.trim()}」的音效（几个词用空格隔开时要全部对上）。`
  else if (!items.length && files.length) note = '这个分类里没有音效。'
  else note = '单击试听 · 双击放到播放头 · 拖到时间线 · 右键编辑名称和描述。全部是 CC0 真实录音，可商用。'

  return (
    <div
      className="asset-library sfx-page"
      style={
        {
          '--motion-grid-gap': `${MOTION_GAP}px`,
          '--motion-cols': String(metrics.cols),
          '--motion-card-w': `${metrics.cardW}px`,
          '--motion-thumb-w': `${metrics.thumbW}px`,
          '--motion-thumb-h': `${metrics.thumbH}px`
        } as CSSProperties
      }
    >
      <div className="asset-header">
        <div className="asset-bar">
          <input
            className="asset-search"
            placeholder="搜索无版权音效的名称 / 描述：嗖、点击、叮、纸…（空格隔开多个词）"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
          <SfxClapToggle clap={clap} />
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
        <CategoryRail label="无版权音效分类" items={railItems} active={filter} favoriteCount={favorites.length} onSelect={setFilter} />
        <div className="sfx-main">
          <div className="asset-scroll" ref={scrollRef}>
            <p className="asset-note">{note}</p>
            {listing?.error ? <p className="asset-note ext-warn">{listing.error}</p> : null}
            {fullLibrary.note}
            {items.length ? (
              <div className="motion-grid">
                {items.map((file) => {
                  const name = freeSfxName(file)
                  const detail = [
                    name,
                    file.description,
                    `分类：${file.category}${file.durationSec ? ` · ${file.durationSec.toFixed(2)}s` : ''}`,
                    '单击试听 · 双击放到播放头 · 可拖到时间线 · 右键编辑名称和描述'
                  ]
                    .filter(Boolean)
                    .join('\n')
                  return (
                    <div
                      key={file.id}
                      className={['motion-item', 'sfx-item', playing === file.id ? 'sfx-item--playing' : '', busyId === file.id ? 'sfx-item--busy' : '']
                        .filter(Boolean)
                        .join(' ')}
                      draggable
                      title={detail}
                      data-free-rel={file.rel}
                      onDragStart={(event) => onDragStart(event, file)}
                      onClick={() => void play(file)}
                      onDoubleClick={() => void insert(file)}
                      onContextMenu={(event) => {
                        event.preventDefault()
                        refreshCaption()
                        setMenu({ anchor: { x: event.clientX, y: event.clientY, key: file.id }, file })
                      }}
                    >
                      <FreeSfxThumb path={file.path} thumbW={metrics.thumbW} thumbH={metrics.thumbH} />
                      <span className="motion-item-name">{name}</span>
                      <FavStar scope="sfx" id={file.id} name={name} />
                      <ClapScore cos={cosOf.get(file.id)} />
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
          title={freeSfxName(editing)}
          description={editing.description ?? ''}
          onClose={() => setEditing(null)}
          onSaved={onSaved}
        />
      ) : null}
      {captioning ? (
        <SfxCaptionDialog
          files={captioning}
          onClose={() => setCaptioning(null)}
          onSaved={(results) => {
            setStatus(`已把 AI 描述写进 ${results.length} 个文件`)
            void loadFreeSfx(true).catch((error: unknown) => setLoadError(uiFail('sfx', '重新读取无版权音效失败', error)))
          }}
        />
      ) : null}
    </div>
  )
}
