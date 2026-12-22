import { useEffect, useMemo, useRef, useState, type ReactElement } from 'react'
import { PROJECT_EXT, normalizeFrameSize } from '@kb/project-schema'
import { projectFileStem, type RecentProject } from '../../../shared/projectFile'
import {
  clearRecent,
  forgetRecent,
  loadRecentThumb,
  newProjectWith,
  openProjectAtPath,
  openProjectDialog,
  refreshAutosaves,
  refreshRecent,
  dropAutosaveDraft,
  useProjectFile
} from '../lib/projectFile'
import { useEditor } from '../store'
import { useSettings } from '../store/settingsStore'
import { uiAction } from '../lib/uiLog'
// 应用图标的小尺寸版（packaging/make-icon.cjs 生成）：开始页标题旁边只有 22px，母版上的字缩到这么小会糊成一团
import appIcon from '../../../../build/icon-small.svg'

/**
 * 开始页：新建工程 + 最近项目 + 自动保存恢复。
 *
 * 之前这三件事都没有入口：启动直接落在一个空工程里，想接着上次的活只能 Ctrl+O
 * 再翻一遍文件对话框；崩溃之后更是没有任何补救途径（自动保存本身也不存在）。
 *
 * 这个弹窗刻意做成「可跳过但默认显示」：它不接管启动流程（背后的空工程已经可用），
 * 点「直接开始」就走。所以哪怕它出问题，也不会把人挡在软件外面。
 */

type AspectPreset = {
  id: string
  label: string
  /** 宽高比的两个分量，不是像素 */
  wRatio: number
  hRatio: number
  note: string
}

/**
 * 画幅比例。
 *
 * 只记比例不记像素：具体分辨率由下面的清晰度档位决定。
 * 把两件事分开是因为它们是独立的选择 —— 同样的竖屏 9:16，
 * 做抖音投稿用 1080p、做素材中间件可能要 4K，没必要为每个组合列一张卡片。
 */
const ASPECTS: AspectPreset[] = [
  { id: '9x16', label: '竖屏 9:16', wRatio: 9, hRatio: 16, note: '抖音 / 视频号 / Reels' },
  { id: '16x9', label: '横屏 16:9', wRatio: 16, hRatio: 9, note: 'B站 / YouTube' },
  { id: '1x1', label: '方形 1:1', wRatio: 1, hRatio: 1, note: '朋友圈 / 小红书' },
  { id: '4x5', label: '竖屏 4:5', wRatio: 4, hRatio: 5, note: '小红书图文视频' },
  { id: '3x4', label: '竖屏 3:4', wRatio: 3, hRatio: 4, note: '淘宝 / 电商详情' },
  { id: '21x9', label: '宽幅 21:9', wRatio: 21, hRatio: 9, note: '电影感横幅' }
]

type QualityPreset = {
  id: string
  label: string
  /** 短边像素数 */
  shortSide: number
  note: string
}

/**
 * 清晰度档位，按**短边**定义。
 *
 * 短边而不是长边：行业习惯里「1080p」对横屏是 1920×1080、对竖屏是 1080×1920，
 * 两者的共同点正是短边 1080。按长边算的话竖屏 1080p 会变成 608×1080，
 * 和所有人的预期都不一样。
 */
const QUALITIES: QualityPreset[] = [
  { id: '480', label: '480p', shortSide: 480, note: '草稿 / 快速预览' },
  { id: '720', label: '720p', shortSide: 720, note: '体积小，够用' },
  { id: '1080', label: '1080p', shortSide: 1080, note: '投稿主流' },
  { id: '1440', label: '2K', shortSide: 1440, note: '画质优先' },
  { id: '2160', label: '4K', shortSide: 2160, note: '素材中间件 / 大屏' }
]

/** 比例 + 短边 → 实际画幅（收敛成偶数，视频编码的硬要求）。 */
function sizeFromPreset(aspect: AspectPreset, shortSide: number): { width: number; height: number } {
  const portrait = aspect.hRatio >= aspect.wRatio
  const width = portrait ? shortSide : (shortSide * aspect.wRatio) / aspect.hRatio
  const height = portrait ? (shortSide * aspect.hRatio) / aspect.wRatio : shortSide
  return {
    width: normalizeFrameSize(width, 1080),
    height: normalizeFrameSize(height, 1920)
  }
}

const FPS_CHOICES = [24, 25, 30, 50, 60]

function sizeLabel(bytes?: number): string {
  if (!bytes) return ''
  if (bytes >= 1048576) return `${(bytes / 1048576).toFixed(1)} MB`
  return `${Math.max(1, Math.round(bytes / 1024))} KB`
}

/** 「3 分钟前 / 昨天 14:20 / 2026-09-01」—— 近期用相对时间，远期用日期。 */
function whenLabel(iso?: string, fallback?: number): string {
  const at = iso ? Date.parse(iso) : fallback
  if (!at || !Number.isFinite(at)) return '时间未知'
  const diff = Date.now() - at
  if (diff < 60_000) return '刚刚'
  if (diff < 3_600_000) return `${Math.round(diff / 60_000)} 分钟前`
  if (diff < 86_400_000) return `${Math.round(diff / 3_600_000)} 小时前`
  if (diff < 7 * 86_400_000) return `${Math.round(diff / 86_400_000)} 天前`
  return new Date(at).toLocaleDateString('zh-CN')
}

function durationLabel(sec?: number): string {
  if (!sec || sec <= 0) return '空时间线'
  const total = Math.round(sec)
  const m = Math.floor(total / 60)
  const s = total % 60
  return m > 0 ? `${m} 分 ${s} 秒` : `${s} 秒`
}

/** 缩略图角上的时长：2:27 */
function clockLabel(sec?: number): string {
  if (!sec || sec <= 0) return ''
  const total = Math.round(sec)
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`
}

const DEFAULT_PROJECT_NAME = '未命名工程'

/** 最近工程只显示名称，兼容老版本保存的重复后缀。 */
function fileStem(path: string): string {
  return projectFileStem(path) || (path.split(/[\\/]/).pop() ?? path)
}

function folderOf(path: string): string {
  const parts = path.split(/[\\/]/).filter(Boolean)
  return parts.length >= 2 ? parts[parts.length - 2] : ''
}

/**
 * 列表里显示的名字用**文件名**：那是用户在保存对话框里起的名字。
 * 工程名（新建时填的，大多一直是「未命名工程」）只在另外起过、又和文件名不同时附在后面 ——
 * 以前只显示工程名，十几条全叫「未命名工程」，存过的工程根本认不出来。
 */
function recentTitle(item: RecentProject): { title: string; alias: string } {
  const title = fileStem(item.path)
  const name = (item.name ?? '').trim()
  return { title, alias: name && name !== title && name !== DEFAULT_PROJECT_NAME ? name : '' }
}

/** 没有缩略图时画一个工程画幅比例的小框（横竖方一眼分得出） */
function AspectShape({ width, height }: { width?: number; height?: number }): ReactElement {
  const long = 26
  const ratio = width && height ? width / height : 16 / 9
  const w = ratio >= 1 ? long : Math.round(long * ratio)
  const h = ratio >= 1 ? Math.round(long / ratio) : long
  return <span className="startup__thumb-shape" style={{ width: `${w}px`, height: `${h}px` }} />
}

/**
 * 最近项目的缩略图：滚进视野才向主进程要（主进程从工程画面抽一帧，按文件修改时间缓存）。
 * 取的是素材原画面，不含字幕和包装。没有画面 / 素材找不到 / 文件丢了时画画幅框占位。
 */
function RecentThumb({ item, badge }: { item: RecentProject; badge?: boolean }): ReactElement {
  const hostRef = useRef<HTMLSpanElement>(null)
  // undefined = 还没要到；null = 要过了，没有图
  const [url, setUrl] = useState<string | null | undefined>(undefined)
  const { path, savedAt, sizeBytes, missing } = item
  useEffect(() => {
    setUrl(undefined)
    const host = hostRef.current
    if (missing || !host) return
    let alive = true
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return
        observer.disconnect()
        void loadRecentThumb(item).then((value) => {
          if (alive) setUrl(value)
        })
      },
      { rootMargin: '160px' }
    )
    observer.observe(host)
    return () => {
      alive = false
      observer.disconnect()
    }
    // item 每次刷新列表都是新对象，按决定缩略图的那几项重跑
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [path, savedAt, sizeBytes, missing])
  const clock = badge ? clockLabel(item.stats?.durationSec) : ''
  return (
    <span ref={hostRef} className={`startup__thumb${!missing && url === undefined ? ' is-loading' : ''}`}>
      {url ? (
        <img src={url} alt="" draggable={false} />
      ) : missing ? (
        <span className="startup__thumb-empty">文件已丢失</span>
      ) : url === null ? (
        <span className="startup__thumb-empty">
          <AspectShape width={item.width} height={item.height} />
          没有画面
        </span>
      ) : null}
      {clock && !missing ? <span className="startup__thumb-badge">{clock}</span> : null}
    </span>
  )
}

function GridIcon(): ReactElement {
  return (
    <svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true">
      <rect x="1" y="1" width="4.2" height="4.2" rx="0.8" />
      <rect x="6.8" y="1" width="4.2" height="4.2" rx="0.8" />
      <rect x="1" y="6.8" width="4.2" height="4.2" rx="0.8" />
      <rect x="6.8" y="6.8" width="4.2" height="4.2" rx="0.8" />
    </svg>
  )
}

function ListIcon(): ReactElement {
  return (
    <svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true">
      <rect x="1" y="1.5" width="10" height="2" rx="0.6" />
      <rect x="1" y="5" width="10" height="2" rx="0.6" />
      <rect x="1" y="8.5" width="10" height="2" rx="0.6" />
    </svg>
  )
}

export function StartupDialog() {
  const open = useEditor((state) => state.startupOpen)
  const setOpen = useEditor((state) => state.setStartupOpen)
  const recent = useProjectFile((state) => state.recent)
  const autosaves = useProjectFile((state) => state.autosaves)
  const settings = useSettings((state) => state.project)
  const setProjectSettings = useSettings((state) => state.setProjectSettings)
  const timelineDefaults = useSettings((state) => state.timeline)
  const view = settings.recentView

  const [name, setName] = useState('未命名工程')
  const [fps, setFps] = useState(timelineDefaults.defaultFps)
  const [width, setWidth] = useState(timelineDefaults.defaultWidth)
  const [height, setHeight] = useState(timelineDefaults.defaultHeight)
  const [busy, setBusy] = useState(false)

  // 每次打开都按设置里的默认值重置（上一次在这里选的画幅已经写回设置了）
  useEffect(() => {
    if (!open) return
    const current = useSettings.getState().timeline
    setName('未命名工程')
    setFps(current.defaultFps)
    setWidth(current.defaultWidth)
    setHeight(current.defaultHeight)
    void refreshRecent()
    void refreshAutosaves()
  }, [open])

  /**
   * 反查当前宽高命中哪个「比例 + 清晰度」组合。
   *
   * 反查而不是用两个 state 记住选择：用户可以直接改宽高输入框，
   * 那时两张卡片都该变成未选中（而不是继续高亮一个已经不对的组合）。
   */
  const activePreset = useMemo(() => {
    for (const aspect of ASPECTS) {
      for (const quality of QUALITIES) {
        const size = sizeFromPreset(aspect, quality.shortSide)
        if (size.width === width && size.height === height) {
          return { aspect: aspect.id, quality: quality.id }
        }
      }
    }
    // 比例对得上但清晰度是自定义的（比如从旧工程带过来的 1200×2133）
    const ratio = height > 0 ? width / height : 1
    const near = ASPECTS.find((item) => Math.abs(item.wRatio / item.hRatio - ratio) < 0.01)
    return { aspect: near?.id ?? 'custom', quality: 'custom' }
  }, [width, height])

  /**
   * 只在「有比最近一次正式保存更新的草稿」时才提示恢复。
   *
   * 每次正常保存都会顺手写草稿的话，这个横幅会一直挂着、变成噪音。
   * 判据放宽一点：只要存在草稿就提示，但把时间写清楚，让用户自己判断值不值得恢复。
   */
  const latestDraft = autosaves[0]

  if (!open) return null

  /** 当前短边。换比例时保持清晰度不变，所以要先把它读出来。 */
  const currentShortSide = Math.min(width, height)

  const applyAspect = (preset: AspectPreset): void => {
    // 换比例保留清晰度：从竖屏 1080p 切到横屏，用户要的是横屏 1080p，不是回到默认档
    const size = sizeFromPreset(preset, currentShortSide)
    setWidth(size.width)
    setHeight(size.height)
  }

  const applyQuality = (preset: QualityPreset): void => {
    const aspect =
      ASPECTS.find((item) => item.id === activePreset.aspect) ??
      // 宽高是自定义比例时，按当前比例等比换算，而不是强行套一个预设比例
      ({ id: 'custom', label: '', wRatio: width, hRatio: height, note: '' } as AspectPreset)
    const size = sizeFromPreset(aspect, preset.shortSide)
    setWidth(size.width)
    setHeight(size.height)
  }

  const setView = (next: 'grid' | 'list'): void => {
    if (next === view) return
    uiAction('startup', '切换最近项目的显示方式', { 方式: next === 'grid' ? '网格' : '列表' })
    setProjectSettings({ recentView: next })
  }

  const openRecent = (item: RecentProject): void => {
    if (item.missing || busy) return
    uiAction('startup', '打开最近项目', { path: item.path })
    setBusy(true)
    void openProjectAtPath(item.path)
      .then((ok) => {
        if (ok) setOpen(false)
      })
      .finally(() => setBusy(false))
  }

  /** 「定位 / 移除」：做成 span 而不是 button，因为外层整张卡片 / 整行就是一个 button（button 里不能再套 button） */
  const recentActions = (item: RecentProject, className: string): ReactElement => (
    <span className={className}>
      {item.missing ? null : (
        <span
          className="startup__icon-btn"
          role="button"
          tabIndex={-1}
          title="在文件管理器里显示"
          onClick={(event) => {
            event.stopPropagation()
            void window.desktop.revealProjectFile(item.path)
          }}
        >
          定位
        </span>
      )}
      <span
        className="startup__icon-btn"
        role="button"
        tabIndex={-1}
        title="从最近列表里移除（不删文件）"
        onClick={(event) => {
          event.stopPropagation()
          void forgetRecent(item.path)
        }}
      >
        移除
      </span>
    </span>
  )

  const recentTooltip = (item: RecentProject, alias: string): string =>
    item.missing ? `文件已不在这个位置：${item.path}` : `${item.path}${alias ? `\n工程名：${alias}` : ''}`

  const create = (): void => {
    setBusy(true)
    void newProjectWith({
      name,
      fps,
      width: normalizeFrameSize(width, 1080),
      height: normalizeFrameSize(height, 1920)
    })
      .then((ok) => {
        if (ok) setOpen(false)
      })
      .finally(() => setBusy(false))
  }

  return (
    <div className="startup-backdrop" role="dialog" aria-modal="true" aria-label="开始">
      <div className="startup">
        <div className="startup__head">
          <img className="startup__logo" src={appIcon} alt="" aria-hidden="true" />
          <span className="startup__brand">剪辑高手9527 · 开源版</span>
          <span className="startup__sub">新建一个工程，或者接着上次的活干</span>
        </div>

        <div className="startup__body">
          <div className="startup__left">
            <p className="startup__section">新建工程</p>

            <label className="startup__field">
              <span>工程名</span>
              <input
                type="text"
                value={name}
                placeholder="未命名工程"
                onChange={(event) => setName(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' && !busy) create()
                }}
              />
            </label>

            <p className="startup__section">画幅比例</p>
            <div className="startup__aspects">
              {ASPECTS.map((item) => {
                // 缩略图按比例缩到 22px 的长边，横竖方一眼能分出来
                const long = 22
                const landscape = item.wRatio >= item.hRatio
                const w = landscape ? long : Math.round((item.wRatio / item.hRatio) * long)
                const h = landscape ? Math.round((item.hRatio / item.wRatio) * long) : long
                const size = sizeFromPreset(item, currentShortSide)
                return (
                  <button
                    key={item.id}
                    type="button"
                    className={`startup__aspect${activePreset.aspect === item.id ? ' is-on' : ''}`}
                    title={`${size.width} × ${size.height} · ${item.note}`}
                    onClick={() => applyAspect(item)}
                  >
                    <span
                      className="startup__aspect-shape"
                      style={{ width: `${w}px`, height: `${h}px` }}
                    />
                    <span>{item.label}</span>
                  </button>
                )
              })}
            </div>

            <p className="startup__section">分辨率</p>
            <div className="startup__qualities">
              {QUALITIES.map((item) => {
                const aspect = ASPECTS.find((entry) => entry.id === activePreset.aspect)
                const size = aspect
                  ? sizeFromPreset(aspect, item.shortSide)
                  : sizeFromPreset({ id: '', label: '', wRatio: width, hRatio: height, note: '' }, item.shortSide)
                return (
                  <button
                    key={item.id}
                    type="button"
                    className={`startup__quality${activePreset.quality === item.id ? ' is-on' : ''}`}
                    title={`${size.width} × ${size.height} · ${item.note}`}
                    onClick={() => applyQuality(item)}
                  >
                    <strong>{item.label}</strong>
                    <span>
                      {size.width}×{size.height}
                    </span>
                  </button>
                )
              })}
            </div>

            <div className="startup__size-row">
              <label className="startup__field">
                <span>宽</span>
                <input
                  type="number"
                  min={128}
                  max={7680}
                  step={2}
                  value={width}
                  onChange={(event) => setWidth(Number(event.target.value))}
                  onBlur={() => setWidth(normalizeFrameSize(width, 1080))}
                />
              </label>
              <span className="startup__size-x">×</span>
              <label className="startup__field">
                <span>高</span>
                <input
                  type="number"
                  min={128}
                  max={7680}
                  step={2}
                  value={height}
                  onChange={(event) => setHeight(Number(event.target.value))}
                  onBlur={() => setHeight(normalizeFrameSize(height, 1920))}
                />
              </label>
            </div>
            {/* 导出用 yuv420p，奇数宽高会被 ffmpeg 直接拒，所以在入口就收敛成偶数 */}
            <p className="startup__sub">宽高会自动收敛成偶数，这是视频编码的硬要求。</p>

            <label className="startup__field">
              <span>帧率</span>
              <select value={fps} onChange={(event) => setFps(Number(event.target.value))}>
                {FPS_CHOICES.map((item) => (
                  <option key={item} value={item}>
                    {item} fps
                  </option>
                ))}
              </select>
            </label>
            <p className="startup__sub">
              帧率决定工程里所有时间的刻度。建好之后再改会重算每一个帧号，所以现在选定最省事。
            </p>

            <div className="settings-row" style={{ marginTop: 12 }}>
              <button type="button" className="btn btn--primary" disabled={busy} onClick={create}>
                新建并开始
              </button>
            </div>
          </div>

          <div className="startup__right">
            {latestDraft ? (
              <div className="startup__draft">
                <div className="startup__draft-main">
                  上次有一份自动保存的草稿：
                  <strong>{latestDraft.originPath ? fileStem(latestDraft.originPath) : latestDraft.name}</strong>（
                  {whenLabel(latestDraft.savedAt)}
                  {latestDraft.stats ? ` · ${latestDraft.stats.clips} 个片段` : ''}）
                  {latestDraft.originPath ? null : ' · 这个工程还没有保存位置'}
                </div>
                <button
                  type="button"
                  className="btn btn--primary"
                  onClick={() => {
                    uiAction('startup', '恢复自动保存草稿', { path: latestDraft.path })
                    void openProjectAtPath(latestDraft.path, { asDraft: true }).then((ok) => {
                      if (ok) setOpen(false)
                    })
                  }}
                >
                  恢复
                </button>
                <button
                  type="button"
                  className="startup__icon-btn"
                  title="删掉这份草稿"
                  onClick={() => void dropAutosaveDraft(latestDraft.path)}
                >
                  忽略
                </button>
              </div>
            ) : null}

            <div className="startup__section-row">
              <p className="startup__section">
                最近项目
                {recent.length ? `（${recent.length}）` : ''}
              </p>
              {recent.length ? (
                <div className="startup__view" role="group" aria-label="最近项目的显示方式">
                  <button
                    type="button"
                    className={view === 'grid' ? 'is-on' : ''}
                    aria-pressed={view === 'grid'}
                    title="缩略图网格"
                    onClick={() => setView('grid')}
                  >
                    <GridIcon />
                    网格
                  </button>
                  <button
                    type="button"
                    className={view === 'list' ? 'is-on' : ''}
                    aria-pressed={view === 'list'}
                    title="列表（带完整路径和工程信息）"
                    onClick={() => setView('list')}
                  >
                    <ListIcon />
                    列表
                  </button>
                </div>
              ) : null}
            </div>

            {recent.length === 0 ? (
              <p className="startup__empty">
                还没有打开过工程。
                <br />
                可以在左侧新建工程，或点「打开其它工程…」选择 <code>{PROJECT_EXT}</code> 文件。旧版工程也可打开。
              </p>
            ) : view === 'grid' ? (
              <div className="startup__grid">
                {recent.map((item) => {
                  const { title, alias } = recentTitle(item)
                  return (
                    <button
                      key={item.path}
                      type="button"
                      className={`startup__card${item.missing ? ' is-missing' : ''}`}
                      disabled={busy}
                      title={recentTooltip(item, alias)}
                      onClick={() => openRecent(item)}
                    >
                      <RecentThumb item={item} badge />
                      <span className="startup__card-body">
                        <span className="startup__card-name">{title}</span>
                        <span className="startup__card-meta">
                          {whenLabel(item.savedAt, item.touchedAt)}
                          {item.width && item.height ? ` · ${item.width}×${item.height}` : ''}
                        </span>
                        <span className="startup__card-meta">{alias ? `${alias} · ${folderOf(item.path)}` : folderOf(item.path)}</span>
                      </span>
                      {recentActions(item, 'startup__card-actions')}
                    </button>
                  )
                })}
              </div>
            ) : (
              <div className="startup__list">
                {recent.map((item) => {
                  const { title, alias } = recentTitle(item)
                  return (
                    <button
                      key={item.path}
                      type="button"
                      className={`startup__item${item.missing ? ' is-missing' : ''}`}
                      disabled={busy}
                      title={recentTooltip(item, alias)}
                      onClick={() => openRecent(item)}
                    >
                      <RecentThumb item={item} />
                      <div className="startup__item-main">
                        <span className="startup__item-name">
                          {title}
                          {alias ? <span className="startup__item-alias">工程名：{alias}</span> : null}
                          {item.missing ? ' · 文件已丢失' : ''}
                        </span>
                        <span className="startup__item-meta">
                          {whenLabel(item.savedAt, item.touchedAt)}
                          {item.width && item.height ? ` · ${item.width}×${item.height}` : ''}
                          {item.fps ? ` · ${item.fps}fps` : ''}
                          {item.stats ? ` · ${durationLabel(item.stats.durationSec)}` : ''}
                          {item.stats ? ` · ${item.stats.clips} 片段` : ''}
                          {item.sizeBytes ? ` · ${sizeLabel(item.sizeBytes)}` : ''}
                        </span>
                        <span className="startup__item-path">{item.path}</span>
                      </div>
                      {recentActions(item, 'startup__item-actions')}
                    </button>
                  )
                })}
              </div>
            )}
          </div>
        </div>

        <div className="startup__foot">
          <button
            type="button"
            className="btn"
            disabled={busy}
            onClick={() => {
              setBusy(true)
              void openProjectDialog()
                .then((ok) => {
                  if (ok) setOpen(false)
                })
                .finally(() => setBusy(false))
            }}
          >
            打开其它工程…
          </button>
          {recent.length ? (
            <button type="button" className="startup__icon-btn" onClick={() => void clearRecent()}>
              清空最近列表
            </button>
          ) : null}
          <span className="startup__foot-spacer" />
          <label className="settings-check">
            <input
              type="checkbox"
              checked={settings.showStartupDialog}
              onChange={(event) => setProjectSettings({ showStartupDialog: event.target.checked })}
            />
            <span>启动时显示这一页</span>
          </label>
          <button type="button" className="btn" onClick={() => setOpen(false)}>
            直接开始
          </button>
        </div>
      </div>
    </div>
  )
}
