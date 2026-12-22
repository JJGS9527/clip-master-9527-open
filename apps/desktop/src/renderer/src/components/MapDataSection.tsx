import { useCallback, useEffect, useState } from 'react'
import type { MgDataProgress, MgDataStatus } from '../../../shared/mgData'
import { desktopCall, uiAction, uiFail } from '../lib/uiLog'

/**
 * 设置 → 地图数据。
 *
 * MG 场景（平面地图 / 太空地球、地图讲解）用到的数据包：不随软件分发，用户在这里看清
 * 来源、许可、大小之后自己点下载（AI 也能用 mg_data 下载，但要先问用户）。
 * 下载走主进程 mgData.ts（多源换源、断点续传、内容校验），这里只是入口和状态。
 */

const mb = (bytes: number): string => (bytes >= 1048576 ? `${Math.round((bytes / 1048576) * 10) / 10} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`)

function sizeText(pack: MgDataStatus): string {
  if (pack.id === 'earth-hd') return `装包约 ${mb(pack.bytes)}，渲染时按需补瓦片`
  if (pack.id === 'history') return `全部 ${pack.totalFiles} 个年份约 ${mb(pack.bytes)}，可以只下需要的年份`
  return mb(pack.bytes)
}

function stateText(pack: MgDataStatus): string {
  if (pack.id === 'history') return pack.years?.length ? `已下 ${pack.years.length} 个年份` : '没下载'
  if (pack.id === 'earth-hd') return pack.installed ? '已装（缺的瓦片渲染时自动补）' : '没下载'
  if (pack.installed) return '已装'
  return pack.installedFiles ? `下了 ${pack.installedFiles}/${pack.totalFiles} 个文件` : '没下载'
}

export function MapDataSection(): React.ReactElement {
  const [packs, setPacks] = useState<MgDataStatus[]>([])
  const [busy, setBusy] = useState('')
  const [progress, setProgress] = useState<MgDataProgress | null>(null)
  const [message, setMessage] = useState('')
  /** 历史疆域：勾选要下的年份（空 = 全部） */
  const [years, setYears] = useState<number[]>([])

  const refresh = useCallback(async (): Promise<void> => {
    const list = await desktopCall('mgData', 'list', () => window.desktop.mgDataList())
    setPacks(list ?? [])
  }, [])

  useEffect(() => {
    void refresh()
  }, [refresh])

  useEffect(() => window.desktop.onMgDataProgress((p) => setProgress(p)), [])

  const install = async (pack: MgDataStatus): Promise<void> => {
    if (busy) return
    setBusy(pack.id)
    setProgress(null)
    const pick = pack.id === 'history' && years.length ? years : undefined
    setMessage(`开始下载「${pack.name}」…`)
    uiAction('mgData', '下载地图数据包', { pack: pack.id, years: pick })
    try {
      const result = await window.desktop.mgDataInstall({ pack: pack.id, years: pick })
      if (result.ok) setMessage(result.files ? `「${pack.name}」下载完成：${result.files} 个文件，${mb(result.bytes)}` : `「${pack.name}」要的文件之前都下好了`)
      else {
        setMessage(result.message)
        uiFail('mgData', '地图数据包下载未成功', undefined, { pack: pack.id, message: result.message })
      }
      await refresh()
    } catch (error) {
      setMessage(uiFail('mgData', '地图数据包下载异常', error, { pack: pack.id }))
    } finally {
      setBusy('')
      setProgress(null)
    }
  }

  const toggleYear = (y: number): void => setYears((prev) => (prev.includes(y) ? prev.filter((v) => v !== y) : [...prev, y].sort((a, b) => a - b)))

  return (
    <>
      <h3 className="settings-title">地图数据</h3>
      <p className="hint">
        地图类的 MG 场景（平面地图讲历史、太空地球介绍，以及手写的地图场景）要用到下面这些数据。它们
        <strong>不随软件分发</strong>：来源和许可各不相同，看清之后再下载。世界各国的现代边界已经内置，不用下载。
        下载到程序数据目录，之后离线就能用。
      </p>
      <div className="msc-dl">
        {packs.map((pack) => {
          const running = busy === pack.id
          const pct = running && progress && progress.pack === pack.id && progress.total > 0 ? Math.min(100, Math.round((progress.received / progress.total) * 100)) : 0
          return (
            <div key={pack.id} className="msc-dl__row" style={{ flexWrap: 'wrap' }}>
              <div className="msc-dl__text">
                <strong>
                  {pack.name}
                  <span className="font-license"> {stateText(pack)}</span>
                </strong>
                <em>
                  {running && progress && progress.pack === pack.id
                    ? `第 ${progress.index + 1} / ${progress.count} 个文件 · ${pct}%`
                    : `${sizeText(pack)} · ${pack.summary}`}
                </em>
                <em>许可：{pack.license}</em>
                <em>
                  来源：
                  <a href={pack.source} target="_blank" rel="noreferrer">
                    {pack.source}
                  </a>
                </em>
                {pack.notes.map((n) => (
                  <em key={n}>· {n}</em>
                ))}
                {pack.id === 'history' && pack.availableYears?.length ? (
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginTop: 4 }}>
                    {pack.availableYears.map((y) => {
                      const have = pack.years?.includes(y)
                      const on = years.includes(y)
                      return (
                        <button
                          key={y}
                          type="button"
                          className={`btn btn--mini${on ? ' is-on' : ''}`}
                          disabled={have || Boolean(busy)}
                          title={have ? '已下载' : on ? '取消勾选' : '勾选后只下这些年份'}
                          onClick={() => toggleYear(y)}
                        >
                          {y < 0 ? `前${-y}` : y}
                          {have ? ' ✓' : ''}
                        </button>
                      )
                    })}
                  </div>
                ) : null}
              </div>
              <button
                type="button"
                className="btn"
                disabled={Boolean(busy) || (pack.installed && pack.id !== 'history' && pack.installedFiles === pack.totalFiles)}
                onClick={() => void install(pack)}
              >
                {running
                  ? '下载中…'
                  : pack.id === 'history'
                    ? years.length
                      ? `下载选中的 ${years.length} 个年份`
                      : pack.years?.length === pack.totalFiles
                        ? '已全部下载'
                        : '下载全部年份'
                    : pack.installed && pack.installedFiles === pack.totalFiles
                      ? '已下载'
                      : pack.installedFiles
                        ? '补齐'
                        : '下载'}
              </button>
              {running && pct > 0 ? <div className="msc-dl__bar" style={{ width: `${pct}%` }} /> : null}
            </div>
          )
        })}
      </div>
      {message ? <p className="msc-gen__msg">{message}</p> : null}
    </>
  )
}
