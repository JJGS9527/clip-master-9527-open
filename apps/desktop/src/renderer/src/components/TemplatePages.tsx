/**
 * 工程窗口的「视频模板」「封面预设」两页：模板库（资产目录「模板」下，见 main/templateLibrary.ts）的列表、
 * 保存、套用、改名、导出（一个 .kbtpl / .kbcover 文件，可选带不带素材）、导入、移到回收站。
 *
 * 旧版模板（存在 localStorage 里）：视频模板只记了片段时间和素材路径，单列在下面「旧版模板」里照旧能套用；
 * 封面预设第一次打开这一页时自动迁移成文件模板（lib/coverTemplates.migrateLegacyCoverPresets）。
 *
 * 封面预设页分两栏：「内置预设」是程序自带、代码里写的几十款（lib/coverPresets，套用见 lib/coverPresetUse），
 * 「我的模板」是模板库里自己存的 / 导入的。
 */
import { useEffect, useMemo, useRef, useState, type ReactElement } from 'react'
import { formatTemplateBytes as formatBytes, type TemplateKind, type TemplateSummary } from '../../../shared/templates'
import { applyCoverTemplate, migrateLegacyCoverPresets } from '../lib/coverTemplates'
import { getTimeline } from '@kb/project-schema'
import { revealCoverTab } from '../layout/flexLayout'
import { coverSize, drawCoverSpec, subscribeCoverImages } from '../lib/coverDraw'
import {
  COVER_PRESETS,
  COVER_PRESET_RATIOS,
  COVER_PRESET_TAGS,
  nativeRatio,
  nearestPresetRatio,
  type CoverPresetDef,
  type CoverPresetRatio,
  type CoverPresetTag
} from '../lib/coverPresets'
import { applyCoverPreset, coverPresetThumb } from '../lib/coverPresetUse'
import { uiAction, uiFail } from '../lib/uiLog'
import { applyLegacyVideoTemplate, applyVideoTemplate, saveVideoTemplate } from '../lib/videoTemplates'
import { useEditor } from '../store'
import { usePresets, type CoverPreset } from '../store/presetStore'
import { useTemplates } from '../store/templateStore'
import { coverFavoriteId, parseCoverFavoriteId, useFavorites } from '../store/favoriteStore'
import { FavStar } from './CategoryRail'
import { ContextMenu, type ContextMenuItem } from './ContextMenu'

const COVER_FAV_HINT = '收藏：放进「收藏」页签；AI 自动设计封面时先从收藏里挑模板'

/** 卡片上那一行打包说明 */
function packNote(item: TemplateSummary): string {
  const parts = [
    item.media ? `已打包 ${item.files} 个文件（${formatBytes(item.bytes)}）` : item.kind === 'video' ? '素材没打包（记着原路径）' : '',
    item.scenes ? `${item.scenes} 个 MG 场景` : '',
    item.docs ? `${item.docs} 份自定义效果` : '',
    item.missing ? `缺 ${item.missing} 个文件` : ''
  ]
  return parts.filter(Boolean).join(' · ')
}

/** 旧版封面预设的缩略图（还没迁移成功的那些） */
function LegacyCoverThumb({ preset, projectW, projectH }: { preset: CoverPreset; projectW: number; projectH: number }): ReactElement {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const paint = (): void => {
      const canvas = canvasRef.current
      const ctx = canvas?.getContext('2d')
      if (!canvas || !ctx) return
      const size = coverSize(preset.spec.aspect, projectW, projectH)
      const scale = Math.min(1, 220 / Math.max(1, size.W))
      canvas.width = Math.max(2, Math.round(size.W * scale))
      canvas.height = Math.max(2, Math.round(size.H * scale))
      drawCoverSpec(ctx, preset.spec, canvas.width, canvas.height)
    }
    paint()
    return subscribeCoverImages(paint)
  }, [preset, projectW, projectH])
  return <canvas ref={canvasRef} className="cover-preset__thumb" />
}

type CardMenu = { x: number; y: number; id: string; kind: 'more' | 'export' }

/** 一类模板的卡片网格（视频 / 封面共用）：缩略图、名字（双击改名）、打包说明、套用 / 导出 / 更多 */
function TemplateGrid({
  kind,
  items,
  busy,
  onApply,
  setBusy
}: {
  kind: TemplateKind
  items: TemplateSummary[]
  busy: boolean
  onApply: (item: TemplateSummary) => Promise<void>
  setBusy: (busy: boolean) => void
}): ReactElement {
  const setStatus = useEditor((state) => state.setStatus)
  const refresh = useTemplates((state) => state.refresh)
  const [renaming, setRenaming] = useState<string | null>(null)
  const [menu, setMenu] = useState<CardMenu | null>(null)

  const run = async (label: string, job: () => Promise<string>): Promise<void> => {
    setBusy(true)
    try {
      const message = await job()
      if (message) setStatus(message)
    } catch (error) {
      setStatus(uiFail('template', `${label}失败`, error, { kind }))
    } finally {
      setBusy(false)
    }
  }

  const rename = (item: TemplateSummary, name: string): void => {
    setRenaming(null)
    const clean = name.trim()
    if (!clean || clean === item.name) return
    void run('模板改名', async () => {
      const result = await window.desktop.templatesRename(kind, item.id, clean)
      await refresh(kind)
      return result.message
    })
  }

  const remove = (item: TemplateSummary): void => {
    void run('删除模板', async () => {
      const choice = await window.desktop.confirmDialog({
        title: '删除模板',
        message: `删除模板「${item.name}」？`,
        detail: '模板文件夹会移到回收站（需要的话可以还原）。已经套用到工程里的内容不受影响。',
        buttons: ['移到回收站', '取消'],
        defaultId: 1,
        cancelId: 1,
        type: 'question'
      })
      if (choice !== 0) return ''
      uiAction('template', '删除模板', { kind, id: item.id, name: item.name })
      const result = await window.desktop.templatesRemove(kind, item.id)
      await refresh(kind)
      return result.message
    })
  }

  const exportAs = (item: TemplateSummary, media: boolean): void => {
    void run('导出模板', async () => {
      setStatus(media ? '导出模板（带素材文件，文件大的话要等一会儿）…' : '导出模板（不带素材文件）…')
      uiAction('template', '导出模板', { kind, id: item.id, 带素材: media })
      const result = await window.desktop.templatesExport({ kind, id: item.id, media })
      return result.ok ? result.message : result.canceled ? '' : result.message
    })
  }

  const menuItems = (): ContextMenuItem[] => {
    const item = menu ? items.find((entry) => entry.id === menu.id) : undefined
    if (!menu || !item) return []
    if (menu.kind === 'export') {
      return [
        { kind: 'title', label: `导出「${item.name}」` },
        {
          label: kind === 'video' ? '带素材文件（换电脑直接能用）' : '带图片（换电脑直接能用）',
          title: kind === 'video' ? '素材文件、MG 场景代码、自定义效果都打进一个 .kbtpl 文件' : '图片、自制贴纸 / 动效都打进一个 .kbcover 文件',
          onClick: () => exportAs(item, true)
        },
        {
          label: kind === 'video' ? '不带素材文件（只要结构、包装和动效）' : '不带图片（只要排版）',
          title:
            kind === 'video'
              ? 'MG 场景代码和自定义效果照样带上；素材只记原路径，在别的电脑上打开是离线的真实片段，指个文件夹就能重新链接'
              : '图片只记原路径，在别的电脑上打开是灰块，换图即可',
          onClick: () => exportAs(item, false)
        }
      ]
    }
    return [
      { kind: 'title', label: item.name },
      { label: '重命名', onClick: () => setRenaming(item.id) },
      { label: '在资源管理器中显示', onClick: () => void window.desktop.templatesReveal(kind, item.id) },
      { kind: 'sep' },
      { label: '删除（移到回收站）', onClick: () => remove(item) }
    ]
  }

  return (
    <>
      <div className="cover-preset-grid tpl-grid">
        {items.map((item) => (
          <div className={`cover-preset tpl-card${kind === 'cover' ? ' cover-fav-host' : ''}`} key={item.id} title={item.info}>
            {kind === 'cover' ? <FavStar scope="cover" id={coverFavoriteId('template', item.id)} name={item.name} hint={COVER_FAV_HINT} /> : null}
            {item.thumb ? (
              <img className="cover-preset__thumb" src={window.desktop.toMediaUrl(item.thumb)} alt="" loading="lazy" />
            ) : (
              <div className="cover-preset__thumb tpl-card__nothumb">{kind === 'video' ? '视频模板' : '封面模板'}</div>
            )}
            {renaming === item.id ? (
              <input
                className="seq-item-edit"
                defaultValue={item.name}
                autoFocus
                maxLength={80}
                aria-label="模板名字"
                onFocus={(event) => event.currentTarget.select()}
                onBlur={(event) => rename(item, event.currentTarget.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') event.currentTarget.blur()
                  if (event.key === 'Escape') setRenaming(null)
                }}
              />
            ) : (
              <div className="cover-preset__name" title="双击改名" onDoubleClick={() => setRenaming(item.id)}>
                {item.name}
              </div>
            )}
            {item.info ? <div className="cover-preset__meta">{item.info}</div> : null}
            {packNote(item) ? <div className="cover-preset__meta tpl-card__pack">{packNote(item)}</div> : null}
            <div className="cover-preset__actions">
              <button
                type="button"
                className="sub-mini sub-mini--primary"
                disabled={busy}
                title={kind === 'video' ? '新建一条时间线，按模板放好全部片段' : '换掉当前封面（可撤销），然后在「模板填空」里换图改字'}
                onClick={() => void onApply(item)}
              >
                套用
              </button>
              <button
                type="button"
                className="sub-mini"
                disabled={busy}
                onClick={(event) => setMenu({ x: event.clientX, y: event.clientY, id: item.id, kind: 'export' })}
              >
                导出
              </button>
              <button
                type="button"
                className="sub-mini"
                aria-label={`「${item.name}」更多操作`}
                onClick={(event) => setMenu({ x: event.clientX, y: event.clientY, id: item.id, kind: 'more' })}
              >
                ⋯
              </button>
            </div>
          </div>
        ))}
      </div>
      <ContextMenu
        anchor={menu ? { x: menu.x, y: menu.y, key: `${menu.kind}:${menu.id}` } : null}
        items={menuItems()}
        onClose={() => setMenu(null)}
      />
    </>
  )
}

/** 列表加载 + 导入按钮（两页共用） */
function useTemplateList(kind: TemplateKind): { items: TemplateSummary[]; loaded: boolean; importFile: () => Promise<string> } {
  const items = useTemplates((state) => state[kind])
  const loaded = useTemplates((state) => state.loaded[kind])
  const refresh = useTemplates((state) => state.refresh)
  useEffect(() => {
    void refresh(kind)
  }, [kind, refresh])
  const importFile = async (): Promise<string> => {
    uiAction('template', '导入模板', { kind })
    const result = await window.desktop.templatesImport(kind)
    if (result.ok) await refresh(kind)
    return result.ok ? result.message : result.canceled ? '' : result.message
  }
  return { items, loaded, importFile }
}

export function VideoTemplatesPage(): ReactElement {
  const project = useEditor((state) => state.project)
  const editorBusy = useEditor((state) => state.busy)
  const setStatus = useEditor((state) => state.setStatus)
  const legacy = usePresets((state) => state.templates)
  const removeLegacy = usePresets((state) => state.removeTemplate)
  const refresh = useTemplates((state) => state.refresh)
  const { items, loaded, importFile } = useTemplateList('video')
  const [busy, setBusy] = useState(false)
  const [name, setName] = useState('')
  const [pack, setPack] = useState(true)
  const timeline = getTimeline(project)

  const guard = async (label: string, job: () => Promise<string>): Promise<void> => {
    if (busy) return
    setBusy(true)
    try {
      const message = await job()
      if (message) setStatus(message)
    } catch (error) {
      setStatus(uiFail('template', `${label}失败`, error))
    } finally {
      setBusy(false)
    }
  }

  const save = (): void => {
    void guard('保存视频模板', async () => {
      setStatus(pack ? '正在保存视频模板（复制素材文件）…' : '正在保存视频模板…')
      const result = await saveVideoTemplate(name.trim() || timeline.name, pack)
      if (result.ok) {
        setName('')
        await refresh('video')
      }
      return result.message
    })
  }

  return (
    <>
      <div className="asset-header">
        <div className="asset-bar">
          <input
            className="asset-search"
            value={name}
            maxLength={80}
            placeholder={`模板名字（默认「${timeline.name}」）`}
            aria-label="视频模板名字"
            onChange={(event) => setName(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') save()
            }}
          />
          <button
            type="button"
            className="btn btn--primary"
            onClick={save}
            disabled={busy || editorBusy || timeline.clips.length === 0}
            title={timeline.clips.length ? `把「${timeline.name}」存成模板：轨道、片段、转场、包装、复合片段、MG 场景代码都存下来` : '当前时间线是空的'}
          >
            {busy ? '处理中…' : '存当前时间线'}
          </button>
        </div>
        <div className="asset-bar">
          <label className="tpl-check" title="把用到的视频 / 图片 / 音频文件复制进模板：原文件挪走、换电脑都能用（占空间）。不打包就只记原路径">
            <input type="checkbox" checked={pack} onChange={(event) => setPack(event.target.checked)} />
            打包素材文件
          </label>
          <span className="asset-page-hint">MG 场景代码、自定义效果总是一起存</span>
          <button type="button" className="btn" disabled={busy} onClick={() => void guard('导入模板', importFile)} title="导入别人导出的 .kbtpl 模板文件">
            导入…
          </button>
          <button type="button" className="btn" onClick={() => void window.desktop.templatesReveal('video')} title="打开模板库文件夹（资产目录「模板\视频模板」）">
            文件夹
          </button>
        </div>
      </div>
      <div className="asset-scroll">
        {!loaded ? <p className="asset-note">正在读模板库…</p> : null}
        {loaded && items.length === 0 ? (
          <p className="asset-note">还没有视频模板：把一条时间线剪好，在上面起个名字点「存当前时间线」。套用时会新建一条时间线，原来的不动。</p>
        ) : null}
        <TemplateGrid
          kind="video"
          items={items}
          busy={busy || editorBusy}
          setBusy={setBusy}
          onApply={(item) =>
            guard('套用视频模板', async () => {
              setStatus(`正在套用「${item.name}」（复制模板素材进工程）…`)
              uiAction('template', '套用视频模板', { id: item.id, name: item.name })
              return (await applyVideoTemplate(item)).message
            })
          }
        />
        {legacy.length ? (
          <>
            <div className="tpl-legacy__head">旧版模板（只记了素材路径和片段时间，没有轨道、包装和转场；新存的模板没有这些限制）</div>
            <div className="cover-preset-grid">
              {legacy.map((template) => (
                <div className="cover-preset" key={template.id}>
                  <div className="cover-preset__name">{template.name}</div>
                  <div className="cover-preset__meta">
                    {template.clips.length} 个片段 · {template.width}×{template.height}
                  </div>
                  <div className="cover-preset__actions">
                    <button
                      type="button"
                      className="sub-mini"
                      disabled={busy || editorBusy}
                      onClick={() => void guard('套用旧版模板', async () => (await applyLegacyVideoTemplate(template)).message)}
                    >
                      套用到当前时间线
                    </button>
                    <button type="button" className="sub-mini" onClick={() => removeLegacy(template.id)}>
                      删除
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </>
        ) : null}
      </div>
    </>
  )
}

/** 内置预设卡片的缩略图：滚到看得见才排队去画（画过的有缓存） */
function BuiltinCoverThumb({ def, ratio }: { def: CoverPresetDef; ratio: CoverPresetRatio }): ReactElement {
  const ref = useRef<HTMLDivElement>(null)
  const [src, setSrc] = useState<string | null>(null)
  const [visible, setVisible] = useState(false)
  useEffect(() => {
    const node = ref.current
    if (!node || visible) return
    if (typeof IntersectionObserver === 'undefined') {
      setVisible(true)
      return
    }
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) setVisible(true)
    }, { rootMargin: '200px' })
    observer.observe(node)
    return () => observer.disconnect()
  }, [visible])
  useEffect(() => {
    if (!visible) return
    let alive = true
    setSrc(null)
    void coverPresetThumb(def, ratio).then((url) => {
      if (alive) setSrc(url)
    })
    return () => {
      alive = false
    }
  }, [def, ratio, visible])
  const aspect = ratio.replace(':', ' / ')
  return (
    <div ref={ref} className="cover-builtin__thumb" style={{ aspectRatio: aspect }}>
      {src ? <img src={src} alt="" draggable={false} /> : <span>…</span>}
    </div>
  )
}

type CoverTab = 'builtin' | 'mine' | 'fav'

/** 记住上次看的是哪一页 / 哪个筛选（这次会话里） */
const builtinView: { tab: CoverTab; tag: CoverPresetTag | 'all' | null; ratio: CoverPresetRatio | null } = {
  tab: 'builtin',
  tag: null,
  ratio: null
}

type BuiltinFilter = {
  tag: CoverPresetTag | 'all'
  setTag: (tag: CoverPresetTag | 'all') => void
  ratio: CoverPresetRatio
  setRatio: (ratio: CoverPresetRatio) => void
  list: CoverPresetDef[]
}

const RATIO_VALUE: Record<CoverPresetRatio, number> = { '9:16': 9 / 16, '3:4': 3 / 4, '4:3': 4 / 3, '16:9': 16 / 9 }

/** 内置预设的筛选：比例默认跟着工程画面（四种里最接近的），这次会话里记住 */
function useBuiltinFilter(): BuiltinFilter {
  const width = useEditor((state) => state.project.width)
  const height = useEditor((state) => state.project.height)
  const [tag, setTag] = useState<CoverPresetTag | 'all'>(builtinView.tag ?? 'all')
  const [ratio, setRatio] = useState<CoverPresetRatio>(builtinView.ratio ?? nearestPresetRatio(width, height))
  useEffect(() => {
    builtinView.tag = tag
    builtinView.ratio = ratio
  }, [tag, ratio])
  const list = useMemo(() => (tag === 'all' ? COVER_PRESETS : COVER_PRESETS.filter((def) => def.tags.includes(tag))), [tag])
  // 「3:4 笔记」是照 3:4 排的、「横版 16:9」是照 16:9 排的：点开时顺手切到那个比例，看到的就是原样（之后还能自己切）
  const pickTag = (next: CoverPresetTag | 'all'): void => {
    setTag(next)
    if (next === 'note') setRatio('3:4')
    if (next === 'wide') setRatio('16:9')
  }
  return { tag, setTag: pickTag, ratio, setRatio, list }
}

/** 内置预设的筛选条：风格分组 + 比例（9:16 / 3:4 / 4:3 / 16:9，每款都能出这四种） */
function BuiltinFilterBar({ filter, ratioOnly = false }: { filter: BuiltinFilter; ratioOnly?: boolean }): ReactElement {
  return (
    <div className="cover-builtin__bar">
      {ratioOnly ? (
        <span className="asset-page-hint">收藏的内置预设按这个比例预览；AI 自动做封面时按设置里勾的比例各出一张。</span>
      ) : (
        <div className="asset-tabs asset-tabs--sub cover-builtin__tags">
          {[{ id: 'all' as const, label: '全部' }, ...COVER_PRESET_TAGS].map((item) => (
            <button
              type="button"
              key={item.id}
              className={`asset-tab asset-tab--sub${filter.tag === item.id ? ' asset-tab--active' : ''}`}
              onClick={() => filter.setTag(item.id)}
            >
              {item.label}
            </button>
          ))}
        </div>
      )}
      <div
        className="cover-builtin__ratio"
        role="group"
        aria-label="封面比例"
        title="每款预设都能出这四种比例：照原稿比例的是原样；竖版的出横屏时左右铺开底色 / 底图，横版的出竖屏时上下铺开"
      >
        {COVER_PRESET_RATIOS.map((item) => (
          <button
            type="button"
            key={item}
            className={`asset-tab asset-tab--sub${filter.ratio === item ? ' asset-tab--active' : ''}`}
            onClick={() => filter.setRatio(item)}
          >
            {item}
          </button>
        ))}
      </div>
    </div>
  )
}

/** 内置预设的卡片网格（选横的比例时卡片占两格宽） */
function BuiltinCoverGrid({
  filter,
  busy,
  onApply
}: {
  filter: BuiltinFilter
  busy: boolean
  onApply: (def: CoverPresetDef, ratio: CoverPresetRatio) => void
}): ReactElement {
  const ratio = filter.ratio
  const wideCard = RATIO_VALUE[ratio] > 1
  return (
    <div className="cover-preset-grid cover-builtin__grid">
      {filter.list.map((def) => (
        <div
          className={`cover-builtin cover-fav-host${wideCard ? ' cover-builtin--wide' : ''}`}
          key={def.id}
          title={`${def.name} · ${def.style} · 原稿按 ${nativeRatio(def)} 排（双击缩略图直接套用）`}
        >
          <FavStar scope="cover" id={coverFavoriteId('preset', def.id)} name={def.name} hint={COVER_FAV_HINT} />
          <div className="cover-builtin__pick" onDoubleClick={() => !busy && onApply(def, ratio)}>
            <BuiltinCoverThumb def={def} ratio={ratio} />
          </div>
          <div className="cover-preset__name">{def.name}</div>
          <div className="cover-builtin__foot">
            <span className="cover-preset__meta">{def.style}</span>
            <button
              type="button"
              className="sub-mini sub-mini--primary"
              disabled={busy}
              title="换掉当前封面（可撤销），然后在「模板填空」里换照片、改字"
              onClick={() => onApply(def, ratio)}
            >
              套用
            </button>
          </div>
        </div>
      ))}
    </div>
  )
}

export function CoverTemplatesPage(): ReactElement {
  const project = useEditor((state) => state.project)
  const setStatus = useEditor((state) => state.setStatus)
  const legacy = usePresets((state) => state.covers)
  const removeLegacy = usePresets((state) => state.removeCover)
  const requestApply = usePresets((state) => state.requestApply)
  const { items, loaded, importFile } = useTemplateList('cover')
  const [busy, setBusy] = useState(false)
  const [tab, setTab] = useState<CoverTab>(builtinView.tab)
  const filter = useBuiltinFilter()
  useEffect(() => {
    builtinView.tab = tab
  }, [tab])
  // 「收藏」页签：收藏的内置预设 + 收藏的自己的模板（按收藏顺序，最近收藏的在前；预设 / 模板已经没了的跳过）
  const favIds = useFavorites((state) => state.lists.cover)
  const favPresets = useMemo(() => {
    const byId = new Map(COVER_PRESETS.map((def) => [def.id, def] as const))
    return favIds.flatMap((fav) => {
      const parsed = parseCoverFavoriteId(fav)
      const def = parsed?.kind === 'preset' ? byId.get(parsed.id) : undefined
      return def ? [def] : []
    })
  }, [favIds])
  const favTemplates = useMemo(() => {
    const byId = new Map(items.map((item) => [item.id, item] as const))
    return favIds.flatMap((fav) => {
      const parsed = parseCoverFavoriteId(fav)
      const item = parsed?.kind === 'template' ? byId.get(parsed.id) : undefined
      return item ? [item] : []
    })
  }, [favIds, items])
  const favCount = favPresets.length + favTemplates.length
  const applyPreset = (def: CoverPresetDef, ratio: CoverPresetRatio): void =>
    void guard('套用封面预设', async () => {
      setStatus(`正在套用「${def.name}」…`)
      return applyCoverPreset(def, ratio)
    })
  const applyTemplate = (item: TemplateSummary): Promise<void> =>
    guard('套用封面模板', async () => {
      uiAction('template', '套用封面模板', { id: item.id, name: item.name })
      return (await applyCoverTemplate(item)).message
    })

  // 旧版封面预设（localStorage）→ 文件模板：每次会话只迁一次，成功的从旧列表里拿掉
  useEffect(() => {
    if (!usePresets.getState().covers.length) return
    void migrateLegacyCoverPresets().then((moved) => {
      if (moved) setStatus(`已把 ${moved} 个旧版封面预设转成封面模板（图片一起存进了模板库）`)
    })
  }, [setStatus])

  const guard = async (label: string, job: () => Promise<string>): Promise<void> => {
    if (busy) return
    setBusy(true)
    try {
      const message = await job()
      if (message) setStatus(message)
    } catch (error) {
      setStatus(uiFail('template', `${label}失败`, error))
    } finally {
      setBusy(false)
    }
  }

  const mine = items.length + legacy.length
  return (
    <>
      <div className="asset-header">
        <div className="asset-tabs cover-tpl-tabs" role="tablist" aria-label="封面预设">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'builtin'}
            className={`asset-tab${tab === 'builtin' ? ' asset-tab--active' : ''}`}
            title="程序自带的封面预设：套用后换成自己的照片、改字"
            onClick={() => setTab('builtin')}
          >
            内置预设（{COVER_PRESETS.length}）
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'mine'}
            className={`asset-tab${tab === 'mine' ? ' asset-tab--active' : ''}`}
            title="自己存的、导入的封面模板"
            onClick={() => setTab('mine')}
          >
            我的模板{loaded ? `（${mine}）` : ''}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'fav'}
            className={`asset-tab${tab === 'fav' ? ' asset-tab--active' : ''}`}
            title="点卡片左上角的 ☆ 收藏：内置预设和自己的模板都能收藏。AI 自动设计封面时先从这里挑"
            onClick={() => setTab('fav')}
          >
            ★ 收藏（{favCount}）
          </button>
        </div>
        {tab === 'builtin' ? (
          <BuiltinFilterBar filter={filter} />
        ) : tab === 'fav' ? (
          <BuiltinFilterBar filter={filter} ratioOnly />
        ) : (
          <div className="asset-bar">
            <span className="asset-page-hint">在「封面」窗口做好后点底栏「存模板」；套用后在「模板填空」里换图、改字。</span>
            <button type="button" className="btn" disabled={busy} onClick={() => void guard('导入封面模板', importFile)} title="导入别人导出的 .kbcover 封面模板">
              导入…
            </button>
            <button type="button" className="btn" onClick={() => void window.desktop.templatesReveal('cover')} title="打开模板库文件夹（资产目录「模板\封面模板」）">
              文件夹
            </button>
          </div>
        )}
      </div>
      {tab === 'builtin' ? (
        <div className="asset-scroll">
          <p className="asset-note">套用后在封面窗口右侧「模板填空」里把占位插画换成自己的照片、改字；装饰的颜色、大小在图层属性里改。</p>
          <BuiltinCoverGrid filter={filter} busy={busy} onApply={applyPreset} />
        </div>
      ) : tab === 'fav' ? (
        <div className="asset-scroll">
          {favCount === 0 ? (
            <p className="asset-note">
              还没有收藏：在「内置预设」或「我的模板」里点卡片左上角的 ☆。开了「设置 → AI 剪辑 → 封面 → AI 剪辑时自动设计封面」后，
              AI 会先从这里挑模板；一个都没收藏时它自己挑一款对题的内置预设。
            </p>
          ) : (
            <p className="asset-note">AI 自动设计封面时先从这里挑：内置预设每个比例都能出；自己的模板最好在它原本的比例下用（换比例版面会被拉伸）。</p>
          )}
          {favPresets.length ? (
            <>
              <div className="tpl-legacy__head">内置预设（{favPresets.length}）</div>
              <BuiltinCoverGrid filter={{ ...filter, list: favPresets }} busy={busy} onApply={applyPreset} />
            </>
          ) : null}
          {favTemplates.length ? (
            <>
              <div className="tpl-legacy__head">我的模板（{favTemplates.length}）</div>
              <TemplateGrid kind="cover" items={favTemplates} busy={busy} setBusy={setBusy} onApply={applyTemplate} />
            </>
          ) : null}
        </div>
      ) : (
        <div className="asset-scroll">
          {!loaded ? <p className="asset-note">正在读模板库…</p> : null}
          {loaded && mine === 0 ? (
            <p className="asset-note">还没有自己的封面模板：在「封面」窗口做好后点底栏「存模板」，或者先从「内置预设」套一款改起。</p>
          ) : null}
          <TemplateGrid kind="cover" items={items} busy={busy} setBusy={setBusy} onApply={applyTemplate} />
          {legacy.length ? (
            <>
              <div className="tpl-legacy__head">还没转成模板的旧版封面预设（图片只记了路径）</div>
              <div className="cover-preset-grid">
                {legacy.map((preset) => (
                  <div className="cover-preset" key={preset.id}>
                    <LegacyCoverThumb preset={preset} projectW={project.width} projectH={project.height} />
                    <div className="cover-preset__name">{preset.name}</div>
                    <div className="cover-preset__actions">
                      <button
                        type="button"
                        className="sub-mini"
                        onClick={() => {
                          requestApply(preset.spec)
                          revealCoverTab()
                          setStatus('已套用旧版封面预设')
                        }}
                      >
                        套用
                      </button>
                      <button type="button" className="sub-mini" onClick={() => removeLegacy(preset.id)}>
                        删除
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </>
          ) : null}
        </div>
      )}
    </>
  )
}
