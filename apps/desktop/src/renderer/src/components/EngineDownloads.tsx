import { useCallback, useEffect, useState, type ReactElement } from 'react'
import type {
  EngineCatalogStatus,
  EngineDownloadProgress,
  EnginePackStatus,
  EngineProviderId
} from '../../../shared/enginePacks'
import { formatDownloadBytes } from '../../../shared/localModelPacks'
import { desktopCall, uiAction, uiFail } from '../lib/uiLog'

/**
 * 「API 配置 → 本地引擎 → 引擎配置」里的「下载引擎」：
 * sherpa 是官方 CPU 版；sd.cpp 是 CUDA 12 版（连 CUDA 运行库一起）；audio.cpp 是 CUDA 12 运行库。
 *
 * 下载在主进程里跑（main/engineDownload.ts），关了设置窗口也接着下；
 * 再打开时清单里 running 为真，进度事件照样推到这个窗口，接着显示。
 */

type Live = EngineDownloadProgress & { at: number }

function progressText(progress: EngineDownloadProgress): string {
  if (progress.phase === 'download' && progress.total > 0) {
    return `${progress.step ? `${progress.step} · ` : ''}${progress.percent}% · ${formatDownloadBytes(progress.received)} / ${formatDownloadBytes(progress.total)}`
  }
  return progress.message || '处理中…'
}

export function EngineDownloads({ provider }: { provider: EngineProviderId }): ReactElement | null {
  const [catalog, setCatalog] = useState<EngineCatalogStatus | null>(null)
  const [progress, setProgress] = useState<Record<string, Live>>({})
  const [busy, setBusy] = useState('')
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null)

  const refresh = useCallback(async (): Promise<void> => {
    try {
      setCatalog(await desktopCall('engines', 'engineList', () => window.desktop.engineList()))
    } catch (error) {
      setResult({ ok: false, text: uiFail('engines', '读引擎清单失败', error) })
    }
  }, [])

  useEffect(() => {
    void refresh()
  }, [refresh])

  useEffect(
    () =>
      window.desktop.onEngineDownload((item) => {
        setProgress((prev) => ({ ...prev, [item.id]: { ...item, at: Date.now() } }))
        // 依赖（CUDA 运行库）装完、或者别的窗口点的下载结束：重新拉一次清单
        if (item.phase === 'done' || item.phase === 'error') void refresh()
      }),
    [refresh]
  )

  const packs = (catalog?.packs ?? []).filter((pack) => pack.providers.includes(provider))
  if (!catalog || !packs.length) return null
  const byId = new Map(catalog.packs.map((pack) => [pack.id, pack]))
  const needsGpu = packs.some((pack) => pack.needsNvidia && !pack.installed)

  const download = async (pack: EnginePackStatus): Promise<void> => {
    if (busy) return
    setBusy(pack.id)
    setResult(null)
    uiAction('engines', '下载引擎', { id: pack.id, 字节: pack.downloadBytes })
    try {
      const done = await desktopCall('engines', 'engineDownload', () => window.desktop.engineDownload(pack.id), {
        data: { id: pack.id },
        slowMs: 3_600_000
      })
      setResult({ ok: done.ok, text: done.ok ? `${done.message}。点下面「测试连接」确认一下` : done.message })
      if (!done.ok) uiFail('engines', '引擎没装好', undefined, { id: pack.id, message: done.message })
    } catch (error) {
      setResult({ ok: false, text: uiFail('engines', '下载引擎出错', error, { id: pack.id }) })
    } finally {
      setBusy('')
      await refresh()
    }
  }

  return (
    <div className="api-dialog__defaults engine-dl">
      <div className="api-dialog__defaults-title">下载引擎</div>
      <p className="api-dialog__catalog-note">
        只从官方发布页下载（GitHub / NVIDIA），每个包都核对大小和 sha256。装到 <code>{catalog.libRoot}</code>，
        装好不用改下面的路径，重装软件也不会丢。
        {needsGpu && !catalog.nvidia.ok ? ' 这台电脑没检测到 N 卡：CUDA 相关的包装了也用不了。' : ''}
      </p>
      <div className="msc-dl">
        {packs.map((pack) => {
          const deps = pack.requires.map((id) => byId.get(id)).filter((dep): dep is EnginePackStatus => Boolean(dep))
          const missingDeps = deps.filter((dep) => !dep.installed)
          const extraBytes = missingDeps.reduce((sum, dep) => sum + dep.downloadBytes, 0)
          const ownLive = progress[pack.id]
          // 正在被当作依赖装（点的是 sd、先装运行库）时，这一行也算「在下载」，显示它自己的进度
          const running =
            busy === pack.id || pack.running || Boolean(ownLive && ownLive.phase !== 'done' && ownLive.phase !== 'error')
          // 在装依赖的时候，这一行显示依赖的进度（谁的事件新显示谁）
          const live = running
            ? [progress[pack.id], ...missingDeps.map((dep) => progress[dep.id])]
              .filter((item): item is Live => Boolean(item))
              .sort((a, b) => b.at - a.at)[0]
            : undefined
          const size = `下载 ${formatDownloadBytes(pack.downloadBytes)}${extraBytes ? ` + ${missingDeps.map((dep) => dep.name).join('、')} ${formatDownloadBytes(extraBytes)}` : ''
            }`
          return (
            <div key={pack.id} className="msc-dl__row">
              <div className="msc-dl__text">
                <strong title={pack.dir}>
                  {pack.name} · {pack.version}
                  <button
                    type="button"
                    className="engine-dl__license"
                    title={pack.license.url}
                    onClick={() => void window.desktop.openExternal(pack.license.url)}
                  >
                    {pack.license.name}
                  </button>
                </strong>
                <em>{live ? progressText(live) : pack.installed ? pack.dir : `${size} · ${pack.note}`}</em>
              </div>
              {pack.installed ? (
                <span className="msc-dl__done" title={pack.dir}>
                  已安装
                </span>
              ) : (
                <button
                  type="button"
                  className="btn"
                  disabled={Boolean(busy) || running}
                  title={`${size}，装到 ${pack.dir}`}
                  onClick={() => void download(pack)}
                >
                  {running ? '下载中…' : '下载'}
                </button>
              )}
              {live && live.phase === 'download' && live.total > 0 ? (
                <div className="msc-dl__bar" style={{ width: `${Math.min(100, live.percent)}%` }} />
              ) : null}
            </div>
          )
        })}
      </div>
      {result ? <p className={`engine-dl__result${result.ok ? ' is-ok' : ' is-bad'}`}>{result.text}</p> : null}
    </div>
  )
}
