import { useEffect, useState } from 'react'
import { isDownloading, useSoundFonts } from '../store/soundfontStore'
import { formatFontBytes } from '../../../shared/fontPacks'
import { SOUNDFONT_CATALOG_GROUPS, type SoundFontCatalogStatus, type SoundFontDownloadProgress } from '../../../shared/soundfontCatalog'
import { uiAction } from '../lib/uiLog'

function progressText(p: SoundFontDownloadProgress): string {
  if (p.phase === 'error') return `⚠ ${p.message}`
  if (p.phase === 'verify') return p.message || '正在校验文件…'
  if (p.phase === 'extract') return p.message || '正在解压…'
  if (p.total > 0) return `${formatFontBytes(p.received)} / ${formatFontBytes(p.total)} · ${p.percent}%`
  return p.message || '正在连接…'
}

/** 体积：压缩包写「下载多少、解开多少」 */
function sizeText(item: SoundFontCatalogStatus): string {
  return item.archiveFormat ? `下载 ${formatFontBytes(item.downloadBytes)}（${item.archiveFormat} 压缩包），解开 ${formatFontBytes(item.bytes)}` : formatFontBytes(item.bytes)
}

/**
 * 免费可商用音色库（下载目录）。音效窗口「音色音效」页和钢琴卷帘的音色菜单都能打开它。
 *
 * 每一项都写明许可、作者、体积；点了才下载，存进资产目录「音色库」并附一份许可说明。
 * 要求署名的（CC BY）标「需署名」，给出署名文字和复制按钮 —— 用它做的视频发布时写在简介或片尾。
 * 下载好的音色库马上出现在音色库下拉里（onInstalled 把它递给调用方，方便直接切过去）。
 */
export function SoundFontCatalog({ onClose, onInstalled }: { onClose?: () => void; onInstalled?: (bankId: string) => void }) {
  const catalog = useSoundFonts((s) => s.catalog)
  const downloads = useSoundFonts((s) => s.downloads)
  const hidden = useSoundFonts((s) => s.hidden)
  const refresh = useSoundFonts((s) => s.refresh)
  const refreshCatalog = useSoundFonts((s) => s.refreshCatalog)
  const download = useSoundFonts((s) => s.download)
  const unhide = useSoundFonts((s) => s.unhide)
  const [message, setMessage] = useState('')

  // 打开时两份清单都重新拉：清单显示「已下载」的，音色库下拉里也得有（别的窗口刚下完的也算）
  useEffect(() => {
    void refreshCatalog()
    void refresh()
  }, [refreshCatalog, refresh])

  const isHidden = (path: string | undefined): boolean => Boolean(path) && hidden.some((p) => p.toLowerCase() === path!.toLowerCase())
  const installedCount = catalog.filter((item) => item.installed).length

  const start = async (id: string, bytes: number): Promise<void> => {
    uiAction('soundfont', '下载免费音色库', { id, bytes })
    setMessage('')
    const result = await download(id)
    setMessage(result.message)
    if (result.ok && result.bankId) onInstalled?.(result.bankId)
  }

  const copyAttribution = async (text: string): Promise<void> => {
    try {
      await navigator.clipboard.writeText(text)
      setMessage(`已复制署名：${text}`)
    } catch {
      setMessage(`复制失败，手动复制这句：${text}`)
    }
  }

  const row = (item: SoundFontCatalogStatus) => {
    const live = downloads[item.id]
    const running = isDownloading(live)
    const attribution = item.license.attribution
    const licenseUrl = item.license.url
    return (
      <div key={item.id} className="msc-dl__row sf-catalog__row">
        <div className="msc-dl__text">
          <strong title={item.label}>{item.label}</strong>
          {/* 许可角标单独一行：窄面板里也不会被标题挤掉；点许可名打开许可原文 */}
          <span className="sf-catalog__tags">
            {licenseUrl ? (
              <button type="button" className="sf-license sf-license--link" onClick={() => void window.desktop.openExternal(licenseUrl)} title={`${item.license.summary}\n点一下用浏览器打开许可原文`}>
                {item.license.name}
              </button>
            ) : (
              <span className="sf-license" title={item.license.summary}>
                {item.license.name}
              </span>
            )}
            {item.license.commercial ? <span className="sf-license sf-license--ok">可商用</span> : null}
            {attribution ? (
              <span className="sf-license sf-license--warn" title={`发布作品时要署名：${attribution}`}>
                需署名
              </span>
            ) : null}
            <em>{sizeText(item)}</em>
          </span>
          <em title={item.note}>{live ? progressText(live) : item.note}</em>
          <em className="sf-catalog__meta" title={`作者：${item.license.author ?? '—'}\n来源：${item.source}\n${item.license.summary}`}>
            作者：{item.license.author ?? '—'} · 来源：{item.source}
          </em>
          {attribution ? (
            <em className="sf-catalog__meta sf-catalog__credit" title={attribution}>
              署名
              <button type="button" className="sf-catalog__link" onClick={() => void copyAttribution(attribution)} title="复制署名文字（发布视频时贴到简介或片尾）">
                复制
              </button>
              ：<code>{attribution}</code>
            </em>
          ) : null}
          {item.pendingArchive && !item.installed && !live ? (
            <em className="sf-catalog__meta sf-catalog__pending" title="压缩包已下载，但这台电脑没能自动解开：可以点「重试解压」，或打开文件夹用 7-Zip 解出 .sf2 后「导入音色库」">
              压缩包已下载，但这台电脑没能自动解开：点「重试解压」，或用 7-Zip 解出 .sf2 后「导入音色库」
            </em>
          ) : null}
        </div>
        {item.installed && isHidden(item.path) ? (
          <button
            type="button"
            className="btn btn--mini"
            onClick={() => {
              uiAction('soundfont', '恢复隐藏的音色库', { id: item.id })
              void unhide([item.path!]).then(() => {
                setMessage(`「${item.label}」已放回音色库列表`)
                if (item.path) onInstalled?.(`file:${item.path}`)
              })
            }}
            title={`${item.path}\n以前在列表里隐藏了，点一下放回来`}
          >
            已隐藏 · 恢复
          </button>
        ) : item.installed ? (
          <button type="button" className="btn btn--mini" onClick={() => void window.desktop.storageOpen('asset', 'soundfont')} title={`${item.path}\n点一下打开资产目录「音色库」`}>
            已下载
          </button>
        ) : (
          <>
            {item.pendingArchive && !running ? (
              <button type="button" className="btn btn--mini" onClick={() => void window.desktop.storageOpen('asset', 'soundfont')} title={item.pendingArchive}>
                文件夹
              </button>
            ) : null}
            <button
              type="button"
              className="btn btn--mini btn--primary"
              disabled={running}
              onClick={() => void start(item.id, item.downloadBytes)}
              title={item.pendingArchive ? '压缩包已经下载好了：再试一次自动解压' : `下载 ${formatFontBytes(item.downloadBytes)} 到资产目录「音色库」`}
            >
              {running ? (live?.phase === 'extract' ? '解压中…' : '下载中…') : item.pendingArchive ? '重试解压' : live?.phase === 'error' ? '重试' : '下载'}
            </button>
          </>
        )}
        {running && live && live.total > 0 ? <div className="msc-dl__bar" style={{ width: `${Math.min(100, live.percent)}%` }} /> : null}
      </div>
    )
  }

  return (
    <div className="sf-catalog" role="dialog" aria-label="免费可商用音色库">
      <div className="sf-catalog__head">
        <b>免费可商用音色库</b>
        {catalog.length ? (
          <span className="sf-catalog__count">
            {catalog.length} 个 · 已下载 {installedCount}
          </span>
        ) : null}
        <span className="icv-gap" />
        {onClose ? (
          <button type="button" className="btn btn--mini" onClick={onClose}>
            收起
          </button>
        ) : null}
      </div>
      <p className="hint">
        内置音色是本软件自研合成的（GM 全部 128 个音色 + 标准 / 808 两套鼓组），不含第三方采样，可以直接商用。
        想要真实乐器的采样音色，可以下载下面这些第三方音色库 —— 许可都允许把用它做出的音乐商用，标「需署名」的发布时要在简介或片尾写上署名。
        点了才下载，存进资产目录「音色库」，旁边附一份许可说明。
      </p>
      <div className="sf-catalog__list">
        {SOUNDFONT_CATALOG_GROUPS.map((group) => {
          const items = catalog.filter((item) => item.group === group.id)
          if (!items.length) return null
          return (
            <section key={group.id} className="sf-catalog__group">
              <h4 className="sf-catalog__group-title">
                {group.label}
                <em>{group.note}</em>
              </h4>
              <div className="msc-dl">{items.map(row)}</div>
            </section>
          )
        })}
        {!catalog.length ? <p className="hint">正在读取清单…</p> : null}
      </div>
      {message ? <p className="hint sf-catalog__msg">{message}</p> : null}
      <p className="hint">
        也可以点「导入音色库」用自己的 sf2 / sf3 —— 软件不知道它的许可，商用前请确认来源允许（不少网上的免费音色库仅限非商用，或者没写许可）。
      </p>
    </div>
  )
}
