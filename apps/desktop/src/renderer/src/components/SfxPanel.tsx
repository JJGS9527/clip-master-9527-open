import { useEffect, useMemo, useRef, useState, type CSSProperties, type DragEvent } from 'react'
import {
  SFX_ASSETS,
  SFX_CATEGORIES,
  fileEntry,
  presetItem,
  sfxMatches,
  synthEntry,
  type SfxCategory,
  type SfxEntry
} from '../lib/sfxCatalog'
import { MOTION_GAP, keepMotionGridMetrics, motionGridMetrics, observeMotionGrid, type MotionGridMetrics } from '../lib/motionGrid'
import { decodeAudioFile, drawBufferWaveform, drawPeaks, playAudioBuffer, playRender, renderSfx, sfxPeaks, stopPreview, unlockAudio } from '../lib/sfx/client'
import { freshSeed } from '../lib/sfx/rng'
import { SFX_MODEL_GROUPS } from '../lib/sfx/models'
import type { SfxPreset } from '../lib/sfx/types'
import { setTimelineDragGhost } from '../lib/assetThumb'
import { writeSfxDrag } from '../lib/dnd'
import { placeSfx } from '../lib/sfxPlace'
import { useSfx } from '../store/sfxStore'
import { useSfxPresets } from '../store/sfxPresetStore'
import { playheadOf, useEditor } from '../store'
import { pickFavorites, useFavorites } from '../store/favoriteStore'
import { uiFail } from '../lib/uiLog'
import { CategoryRail, FAVORITES_CATEGORY, FavStar } from './CategoryRail'
import { SfxEditor, blankPreset, type SfxDraft } from './SfxEditor'
import { SoundFontSfxPage } from './SoundFontSfxPage'
import { FreeMusicPage } from './FreeMusicPage'
import { FreeSfxPage } from './FreeSfxPage'
import { ClapScore, SfxClapToggle, clapNote, clapOrdered, useClapSearch } from './SfxClapToggle'

const FALLBACK = motionGridMetrics(739)

/** 时间线上音频片段的颜色（.clip.audio），拖拽预览用同一个色，落下之后对得上 */
const SFX_COLOR = '#16a34a'

type Page = 'synth' | 'soundfont' | 'free' | 'freeMusic'
const PAGE_KEY = 'kb.sfx.page.v1'

/**
 * 卡片上的波形缩略图。合成音效在 Worker 里渲一遍取包络（缓存），文件型解码 wav。
 * 只有滚进视野的卡片才去渲（几百张卡同时渲会把队列堵死，试听要排很久）。
 */
function SfxThumb({ entry, thumbW, thumbH }: { entry: SfxEntry; thumbW: number; thumbH: number }) {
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
    if (entry.kind === 'synth') {
      void sfxPeaks(entry.item.preset)
        .then((peaks) => {
          if (!cancelled && canvasRef.current) drawPeaks(canvasRef.current, peaks, entry.item.builtin ? undefined : '#a78bfa')
        })
        .catch(() => undefined)
    } else {
      void decodeAudioFile(entry.item.path).then((buffer) => {
        if (!cancelled && buffer && canvasRef.current) drawBufferWaveform(canvasRef.current, buffer, '#34d399')
      })
    }
    return () => {
      cancelled = true
    }
  }, [entry, visible, thumbH, thumbW])

  return (
    <div className="motion-thumb">
      <canvas ref={canvasRef} className="motion-canvas" width={thumbW * 2} height={thumbH * 2} />
    </div>
  )
}

type SfxFilter = SfxCategory | typeof FAVORITES_CATEGORY

/** 第一页：自研音效引擎（内置 377 条 + 我的音效 + AI 生成）+ 生成器 */
function SynthSfxPage() {
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<SfxFilter>('all')
  const [playing, setPlaying] = useState<string | null>(null)
  const [metrics, setMetrics] = useState<MotionGridMetrics>(FALLBACK)
  const [renaming, setRenaming] = useState<string | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [draft, setDraft] = useState<SfxDraft | null>(null)
  const [newModel, setNewModel] = useState('')
  const scrollRef = useRef<HTMLDivElement>(null)
  const playTimer = useRef<number>(0)
  const favIds = useFavorites((s) => s.lists.sfx)

  const volume = useSfx((s) => s.previewVolume)
  const setVolume = useSfx((s) => s.setPreviewVolume)
  const random = useSfx((s) => s.variation)
  const setRandom = useSfx((s) => s.setVariation)
  const customItems = useSfx((s) => s.items)
  const removeCustom = useSfx((s) => s.remove)
  const renameCustom = useSfx((s) => s.rename)
  const setPreviewSeed = useSfx((s) => s.setPreviewSeed)
  const minePresets = useSfxPresets((s) => s.presets)
  const addMine = useSfxPresets((s) => s.add)
  const updateMine = useSfxPresets((s) => s.update)
  const removeMine = useSfxPresets((s) => s.remove)
  const setStatus = useEditor((s) => s.setStatus)

  useEffect(() => {
    const el = scrollRef.current
    if (!el) return
    // 藏起来（宽 0）、没变都不更新，见 observeMotionGrid
    return observeMotionGrid(el, (next) => setMetrics(keepMotionGridMetrics(next)))
  }, [])

  useEffect(() => () => window.clearTimeout(playTimer.current), [])

  /** 我的音效、AI 生成的放最前（用户自己做的比几百条内置更值得先看到）。SoundFont 渲的在第二页 */
  const entries = useMemo<SfxEntry[]>(
    () => [
      ...minePresets.map((preset) => synthEntry(presetItem(preset, false))),
      ...customItems.filter((item) => item.family !== 'soundfont').map(fileEntry),
      ...SFX_ASSETS.map(synthEntry)
    ],
    [customItems, minePresets]
  )

  const categoryOf = (entry: SfxEntry): string => (entry.kind === 'file' ? 'custom' : entry.item.builtin ? entry.item.category : 'mine')

  const railItems = useMemo(() => {
    const counts = new Map<string, number>()
    for (const entry of entries) counts.set(categoryOf(entry), (counts.get(categoryOf(entry)) ?? 0) + 1)
    return SFX_CATEGORIES.map((tab) => ({ id: tab.id, label: tab.label, count: tab.id === 'all' ? entries.length : (counts.get(tab.id) ?? 0) }))
  }, [entries])

  const favorites = useMemo(() => pickFavorites(favIds, entries, (entry) => entry.id), [entries, favIds])

  const base = useMemo(
    () => (filter === FAVORITES_CATEGORY ? favorites : entries.filter((entry) => filter === 'all' || categoryOf(entry) === filter)),
    [entries, favorites, filter]
  )
  // 「按声音」只排有音频文件的条目（AI 生成的）；合成音效没有文件可比，照旧文字匹配排在后面
  const clapCandidates = useMemo(
    () => base.flatMap((entry) => (entry.kind === 'file' && entry.item.path ? [{ path: entry.item.path, name: entry.name, description: entry.item.prompt }] : [])),
    [base]
  )
  const clap = useClapSearch(query, clapCandidates)

  const shownItems = useMemo(() => {
    const q = query.trim()
    const textMatch = (entry: SfxEntry): boolean => {
      if (!q) return true
      if (entry.kind === 'synth') return sfxMatches(entry.item, q)
      const lower = q.toLowerCase()
      return entry.name.toLowerCase().includes(lower) || entry.item.prompt.toLowerCase().includes(lower)
    }
    const ordered = q && clapCandidates.length ? clapOrdered(clap, base, (entry) => (entry.kind === 'file' ? entry.item.path : ''), textMatch) : null
    return ordered ?? base.filter(textMatch).map((item): { item: SfxEntry; cos?: number } => ({ item }))
  }, [base, clap, clapCandidates.length, query])
  const items = useMemo(() => shownItems.map((row) => row.item), [shownItems])
  const cosOf = useMemo(() => new Map(shownItems.map((row) => [row.item.id, row.cos])), [shownItems])

  const flash = (id: string, seconds: number): void => {
    setPlaying(id)
    window.clearTimeout(playTimer.current)
    playTimer.current = window.setTimeout(() => setPlaying(null), seconds * 1000 + 80)
  }

  const play = async (entry: SfxEntry): Promise<void> => {
    await unlockAudio()
    try {
      if (entry.kind === 'synth') {
        // 开了随机变体：每次试听抽一版新的，并记下来 —— 拖进去 / 双击放入的就是这一版
        const seed = random > 0 ? freshSeed() : undefined
        setPreviewSeed(entry.id, seed)
        const res = await renderSfx(entry.item.preset, { seed, variation: random }, true)
        flash(entry.id, playRender(res, volume))
      } else {
        const buffer = await decodeAudioFile(entry.item.path)
        if (!buffer) {
          setStatus(`音效文件读不到了：${entry.item.path}`)
          return
        }
        flash(entry.id, playAudioBuffer(buffer, volume))
      }
    } catch (error) {
      setStatus(uiFail('sfx', `音效「${entry.name}」试听失败`, error, { sfxId: entry.id }))
    }
  }

  const insert = async (entry: SfxEntry, seed?: number): Promise<void> => {
    if (busyId) return
    setBusyId(entry.id)
    setStatus(`正在放入音效「${entry.name}」…`)
    try {
      const result = await placeSfx(entry, {
        startFrame: playheadOf(useEditor.getState()),
        volume,
        variation: random,
        seed: seed ?? useSfx.getState().previewSeeds[entry.id]
      })
      setStatus(result.message)
    } catch (error) {
      setStatus(uiFail('sfx', `音效「${entry.name}」放入失败`, error, { sfxId: entry.id }))
    } finally {
      setBusyId(null)
    }
  }

  const onDragStart = (event: DragEvent<HTMLDivElement>, entry: SfxEntry): void => {
    writeSfxDrag(event.dataTransfer, entry.id)
    const thumb = event.currentTarget.querySelector('canvas')
    setTimelineDragGhost(event.dataTransfer, { thumb: thumb instanceof HTMLCanvasElement ? thumb : null, label: '音效', color: SFX_COLOR })
  }

  const openEditor = (entry: SfxEntry): void => {
    if (entry.kind !== 'synth') return
    setDraft({ preset: entry.item.preset, mineId: entry.item.builtin ? undefined : entry.item.id })
  }

  const saveDraft = (preset: SfxPreset, mode: 'new' | 'update'): void => {
    try {
      if (mode === 'update') {
        updateMine(preset)
        setStatus(`已更新「${preset.name}」`)
      } else {
        const saved = addMine({ ...preset, name: preset.name.trim() || '我的音效' })
        setDraft({ preset: saved, mineId: saved.id })
        setFilter('mine')
        setStatus(`已存进「我的音效」：${saved.name}（可以拖到时间线，AI 也能用）`)
      }
    } catch (error) {
      setStatus(uiFail('sfx', '保存音效失败', error))
    }
  }

  const placeDraft = (preset: SfxPreset, seed: number | undefined): void => {
    const item = presetItem(preset, false)
    void insert(synthEntry({ ...item, id: preset.id.startsWith('usfx-') ? preset.id : `draft-${preset.id}` }), seed)
  }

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
          <input className="asset-search" placeholder="搜索音效：电车、魔法、铃铛、爆炸…" value={query} onChange={(event) => setQuery(event.target.value)} />
          <SfxClapToggle clap={clap} />
          <select
            className="sfx-new"
            value={newModel}
            title="从一个声音模型新建，在生成器里调参"
            onChange={(event) => {
              const id = event.target.value
              setNewModel('')
              if (id) setDraft({ preset: blankPreset(id) })
            }}
          >
            <option value="">＋ 新建</option>
            {SFX_MODEL_GROUPS.map((group) => (
              <optgroup key={group.label} label={group.label}>
                {group.models.map((model) => (
                  <option key={model.id} value={model.id}>
                    {model.label}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </div>
        <div className="asset-bar sfx-sliders">
          <label className="sfx-slider">
            <span>音量</span>
            <input type="range" min={0.05} max={1} step={0.01} value={volume} onChange={(event) => setVolume(Number(event.target.value))} />
          </label>
          <label className="sfx-slider" title="0 = 每次都一样；往右拖，每次试听 / 放入都是参数略有不同的新一版">
            <span>随机</span>
            <input type="range" min={0} max={0.7} step={0.01} value={random} onChange={(event) => setRandom(Number(event.target.value))} />
          </label>
        </div>
      </div>
      <div className="asset-body">
        <CategoryRail label="音效分类" items={railItems} active={filter} favoriteCount={favorites.length} onSelect={(id) => setFilter(id as SfxFilter)} />
        <div className="sfx-main">
          <div className="asset-scroll" ref={scrollRef}>
            <p className="asset-note">
              {filter === FAVORITES_CATEGORY
                ? '收藏的音效（最近收藏的在前）。鼠标移到卡片上点左上角的 ☆ 收藏，再点一次取消。'
                : '单击试听 · 双击放到播放头 · 拖到时间线 · 点「调」在生成器里改参数。全部由自研引擎现场合成。'}
            </p>
            {clap.active && clapCandidates.length ? <p className="asset-note">{clapNote(clap)}</p> : null}
            {filter === 'mine' && !minePresets.length ? (
              <p className="asset-note">还没有「我的音效」。点任意音效卡片右上角的「调」，改好参数后点「存为我的音效」。</p>
            ) : null}
            {filter === 'custom' && !customItems.some((item) => item.family !== 'soundfont') ? (
              <p className="asset-note">
                还没有 AI 生成的音效。打开「AI音乐 → 音效生成」，写一句英文提示词（例如<em> footsteps on gravel, close perspective</em>）就能生成。
              </p>
            ) : null}
            {items.length === 0 && filter !== 'mine' && filter !== 'custom' ? <p className="asset-note">没有匹配的音效。</p> : null}
            {items.length ? (
              <div className="motion-grid">
                {items.map((entry) => {
                  const mine = entry.kind === 'synth' && !entry.item.builtin
                  const detail =
                    entry.kind === 'file'
                      ? `${entry.name}\n${entry.item.prompt || '(没有提示词记录)'}\n${entry.item.modelId || entry.item.family} · ${entry.item.durationSec.toFixed(2)}s\n单击试听 · 双击放到播放头 · 可拖到时间线 · 右键删除`
                      : `${entry.name}${mine ? '（我的音效）' : ''}\n${[...new Set(entry.item.preset.layers.map((layer) => layer.model))].join(' + ')}\n单击试听 · 双击放到播放头 · 可拖到时间线${mine ? ' · 右键删除' : ''}`
                  return (
                    <div
                      key={entry.id}
                      className={[
                        'motion-item',
                        'sfx-item',
                        playing === entry.id ? 'sfx-item--playing' : '',
                        busyId === entry.id ? 'sfx-item--busy' : '',
                        entry.kind === 'file' ? 'sfx-item--custom' : '',
                        mine ? 'sfx-item--mine' : ''
                      ]
                        .filter(Boolean)
                        .join(' ')}
                      draggable
                      title={detail}
                      onDragStart={(event) => onDragStart(event, entry)}
                      onClick={() => void play(entry)}
                      onDoubleClick={() => void insert(entry)}
                      onContextMenu={(event) => {
                        if (entry.kind === 'file') {
                          event.preventDefault()
                          removeCustom(entry.id)
                          setStatus(`已从 AI 生成音效里移除「${entry.name}」（磁盘上的文件还在）`)
                        } else if (mine) {
                          event.preventDefault()
                          removeMine(entry.id)
                          if (draft?.mineId === entry.id) setDraft(null)
                          setStatus(`已删除我的音效「${entry.name}」`)
                        }
                      }}
                    >
                      <SfxThumb entry={entry} thumbW={metrics.thumbW} thumbH={metrics.thumbH} />
                      {renaming === entry.id && entry.kind === 'file' ? (
                        <input
                          className="sfx-rename"
                          defaultValue={entry.name}
                          autoFocus
                          onClick={(event) => event.stopPropagation()}
                          onDoubleClick={(event) => event.stopPropagation()}
                          onBlur={(event) => {
                            renameCustom(entry.id, event.currentTarget.value)
                            setRenaming(null)
                          }}
                          onKeyDown={(event) => {
                            if (event.key === 'Enter') event.currentTarget.blur()
                            if (event.key === 'Escape') setRenaming(null)
                          }}
                        />
                      ) : (
                        <span
                          className="motion-item-name"
                          onClick={(event) => {
                            if (entry.kind !== 'file') return
                            event.stopPropagation()
                            setRenaming(entry.id)
                          }}
                        >
                          {entry.name}
                        </span>
                      )}
                      <FavStar scope="sfx" id={entry.id} name={entry.name} />
                      <ClapScore cos={cosOf.get(entry.id)} />
                      {entry.kind === 'synth' ? (
                        <button
                          type="button"
                          className="sfx-tune"
                          title="在生成器里调参数"
                          onClick={(event) => {
                            event.stopPropagation()
                            stopPreview()
                            openEditor(entry)
                          }}
                          onDoubleClick={(event) => event.stopPropagation()}
                        >
                          调
                        </button>
                      ) : null}
                    </div>
                  )
                })}
              </div>
            ) : null}
          </div>
          {draft ? <SfxEditor draft={draft} volume={volume} onClose={() => setDraft(null)} onSave={saveDraft} onPlace={placeDraft} /> : null}
        </div>
      </div>
    </div>
  )
}

/**
 * 音效窗口。第一行是页签：
 * - 自研音效：自研通用音效引擎现场合成的音效库 + 生成器；
 * - 音色音效：用 SoundFont 音色库（内置自研音色 / 免费可商用音色库 / 导入的 sf2、sf3）里的音色做音效；
 * - 无版权音效：随安装包的 CC0 真实录音音效（素材\无版权音效，见 FreeSfxPage）；
 * - 无版权音乐：随安装包的 CC0 背景音乐（素材\无版权音乐，见 FreeMusicPage），AI 配乐渠道选「无版权音乐」时也从这里挑。
 */
export function SfxPanel() {
  const [page, setPageState] = useState<Page>(() => {
    const saved = localStorage.getItem(PAGE_KEY)
    return saved === 'soundfont' || saved === 'free' || saved === 'freeMusic' ? saved : 'synth'
  })
  const setPage = (next: Page): void => {
    setPageState(next)
    localStorage.setItem(PAGE_KEY, next)
    stopPreview()
  }
  return (
    <div className="sfx-panel">
      <div className="page-tabs">
        <button type="button" className={`page-tab${page === 'synth' ? ' page-tab--active' : ''}`} onClick={() => setPage('synth')} title="自研通用音效引擎：电流、交通、魔法、铃铛……现场合成，可在生成器里调参">
          自研音效
        </button>
        <button
          type="button"
          className={`page-tab${page === 'soundfont' ? ' page-tab--active' : ''}`}
          onClick={() => setPage('soundfont')}
          title="用 SoundFont 音色做音效：内置自研音色（GM 128 + 鼓组，可商用）、免费可商用音色库、或导入自己的 sf2 / sf3"
        >
          音色音效
        </button>
        <button
          type="button"
          className={`page-tab${page === 'free' ? ' page-tab--active' : ''}`}
          onClick={() => setPage('free')}
          title="随安装包的 CC0 真实录音音效（转场、点击、弹出、提示…），可商用"
        >
          无版权音效
        </button>
        <button
          type="button"
          className={`page-tab${page === 'freeMusic' ? ' page-tab--active' : ''}`}
          onClick={() => setPage('freeMusic')}
          title="随安装包的 CC0 背景音乐（轻快、商务、温暖、史诗、悬疑、科技、爵士…），可商用、不用署名"
        >
          无版权音乐
        </button>
      </div>
      {page === 'synth' ? <SynthSfxPage /> : page === 'soundfont' ? <SoundFontSfxPage /> : page === 'free' ? <FreeSfxPage /> : <FreeMusicPage />}
    </div>
  )
}
