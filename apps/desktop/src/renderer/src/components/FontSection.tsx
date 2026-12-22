import { fontAvailability, collapsedFontPairs, fontSpecOf, fontString, type FontAvailability } from '@kb/preview-engine'
import { useCallback, useEffect, useRef, useState } from 'react'
import {
  FONT_PACK_GROUPS,
  formatFontBytes,
  type FontDownloadProgress,
  type FontPackStatus
} from '../../../shared/fontPacks'
import { syncInstalledFonts } from '../lib/fontInstall'
import { desktopCall, uiAction, uiFail } from '../lib/uiLog'

/**
 * 设置 → 字体。
 *
 * 要回答用户两个问题，而且要用**本机实测**回答，不是列一张静态表：
 *
 * 1. 「我现在这台机器上，每一档字体实际用的是什么？」—— `fontAvailability()` 是量出来的
 *    （逐个候选做宽度对比），不是猜的。圆体档在没装圆体的 Windows 上会显示回退成黑体。
 * 2. 「想让各台机器长一样、还能商用，要装什么？」—— 下面的下载列表，全是 OFL 1.1。
 *
 * 下载走的是和本地模型**完全同一条链路**（`downloadToFile`：多源换源、断点续传、
 * content-length 校验），不是另写一套 —— 否则两处的落盘与校验行为迟早不一致。
 */

/** 改造之前就有的五档，单独一块讲「实际落到哪个字体」；后加的档位放在下面「更多字体」里 */
const BASE_KEYS = new Set(['sans', 'serif', 'round', 'kai', 'mono'])

function progressText(progress: FontDownloadProgress): string {
  if (progress.phase === 'verify') return progress.message || '检查文件…'
  if (progress.phase === 'error') return progress.message || '失败'
  if (progress.total > 0) {
    return `${progress.percent}% · ${formatFontBytes(progress.received)} / ${formatFontBytes(progress.total)}`
  }
  return progress.message || '下载中…'
}

/** 一行字的实际渲染样张。用真实的 `fontString` 拼，和画面上用的是同一个解析入口。 */
function Sample({ faceKey, text = '剪辑高手 9527 · Aa Gg 123' }: { faceKey: string; text?: string }): React.ReactElement {
  const ref = useRef<HTMLCanvasElement | null>(null)
  useEffect(() => {
    const canvas = ref.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    const w = canvas.width
    const h = canvas.height
    ctx.clearRect(0, 0, w, h)
    ctx.fillStyle = '#e8e8ea'
    ctx.textBaseline = 'middle'
    ctx.font = fontString({ family: faceKey, size: 22, weight: 500 })
    ctx.fillText(text, 4, h / 2)
  })
  return <canvas ref={ref} width={320} height={34} className="font-sample" role="img" aria-label={`字体样张：${text}`} />
}

/** 后加的档位：自己那个字体在不在（stack 第一个）。没在时画出来的是回退字体 */
function extraState(item: FontAvailability): { own: boolean; text: string } {
  const spec = fontSpecOf(item.key)
  const own = Boolean(item.probes[0]?.available)
  if (own) return { own, text: spec?.download ? '已下载' : '随程序自带' }
  return { own, text: spec?.download ? '未下载 · 现在画出来是回退字体' : '随包文件缺失 · 回退' }
}

export function FontSection(): React.ReactElement {
  const [packs, setPacks] = useState<FontPackStatus[]>([])
  const [busyId, setBusyId] = useState('')
  const [progress, setProgress] = useState<Record<string, FontDownloadProgress>>({})
  const [message, setMessage] = useState('')
  const [dir, setDir] = useState('')
  /** 装完字体后要让样张重画。改这个值来触发重渲染 */
  const [revision, setRevision] = useState(0)

  const refresh = useCallback(async (): Promise<void> => {
    const list = await desktopCall('fonts', 'listFontPacks', () => window.desktop.listFontPacks())
    setPacks(list ?? [])
  }, [])

  useEffect(() => {
    void refresh()
    void desktopCall('fonts', 'fontsDir', () => window.desktop.fontsDir()).then((value) => {
      if (value) setDir(value)
    })
  }, [refresh])

  useEffect(() => {
    return window.desktop.onFontDownload((item) => {
      setProgress((prev) => ({ ...prev, [item.packId]: item }))
    })
  }, [])

  const download = async (pack: FontPackStatus): Promise<void> => {
    if (busyId) return
    setBusyId(pack.id)
    setMessage(`开始下载 ${pack.label}（${formatFontBytes(pack.bytes)}）…`)
    uiAction('fonts', '下载字体', { packId: pack.id, bytes: pack.bytes })
    try {
      const result = await window.desktop.downloadFontPack(pack.id)
      setMessage(result.message || (result.ok ? '下载完成' : '下载失败'))
      if (result.ok) {
        /**
         * 立刻注册，不用重启。
         *
         * 注册完还要 bump 一次 revision 让样张重画 —— 不重画的话用户看到的
         * 还是旧的回退字体，会以为「下了没用」。
         */
        await syncInstalledFonts()
        setRevision((value) => value + 1)
      } else {
        uiFail('fonts', '字体下载未成功', undefined, { packId: pack.id, message: result.message })
      }
      await refresh()
    } catch (error) {
      setMessage(uiFail('fonts', '字体下载异常', error, { packId: pack.id }))
    } finally {
      setBusyId('')
      setProgress((prev) => {
        const next = { ...prev }
        delete next[pack.id]
        return next
      })
    }
  }

  const remove = async (pack: FontPackStatus): Promise<void> => {
    if (busyId) return
    uiAction('fonts', '删除字体', { packId: pack.id })
    const result = await window.desktop.removeFontPack(pack.id)
    setMessage(result.message)
    await refresh()
    setRevision((value) => value + 1)
  }

  const avail = fontAvailability()
  const baseAvail = avail.filter((item) => BASE_KEYS.has(item.key))
  const extraAvail = avail.filter((item) => !BASE_KEYS.has(item.key))
  const collapsed = collapsedFontPairs()
  const downloaded = packs.filter((item) => item.diskBytes > 0)
  const diskTotal = packs.reduce((sum, item) => sum + item.diskBytes, 0)

  const packRow = (pack: FontPackStatus): React.ReactElement => {
    const live = progress[pack.id]
    const running = busyId === pack.id
    return (
      <div key={pack.id} className="msc-dl__row">
        <div className="msc-dl__text">
          <strong>
            {pack.label}
            <span className="font-license"> {pack.license === 'ofl-1.1' ? 'OFL 1.1' : 'Apache 2.0'}</span>
          </strong>
          <em>
            {running && live
              ? progressText(live)
              : pack.bundled
                ? pack.note
                : `${formatFontBytes(pack.bytes)} · ${pack.note}`}
          </em>
        </div>
        {pack.bundled ? (
          <span className="font-bundled" title="这个字体的文件随安装包一起分发，启动时自动注册">
            随程序自带
          </span>
        ) : pack.installed ? (
          <button
            type="button"
            className="btn"
            disabled={Boolean(busyId)}
            title="删除后这一档会回退成别的字体，版式可能变化"
            onClick={() => void remove(pack)}
          >
            删除
          </button>
        ) : (
          <button
            type="button"
            className="btn"
            disabled={Boolean(busyId)}
            title={`下载 ${formatFontBytes(pack.bytes)} 到程序数据目录`}
            onClick={() => void download(pack)}
          >
            {running ? '下载中…' : pack.have > 0 ? `补齐（缺 ${pack.total - pack.have} 个）` : '下载'}
          </button>
        )}
        {running && live && live.total > 0 ? (
          <div className="msc-dl__bar" style={{ width: `${Math.min(100, live.percent)}%` }} />
        ) : null}
      </div>
    )
  }

  return (
    <>
      <h3 className="settings-title">字体</h3>
      <p className="hint">
        程序自带一套开源字体：思源黑体、思源宋体、JetBrains Mono、缝合像素 12px、站酷快乐体、龙藏体、霞鹜漫黑、抖音美好体，
        默认的黑体 / 宋体 / 等宽几档直接用它们，换台电脑打开同一个工程版式也一样。雅黑、苹方、宋体、楷体这些是随系统分发的商业字体，
        <strong>程序不带</strong>，只在开源字体缺字、或对应字体还没下载时兜底。下面列的字体全部是 <strong>SIL OFL 1.1</strong>：
        可商用、可嵌入闭源程序，成片也能商用；下载后在字幕、花字、封面的字体下拉里选。
      </p>

      <h4 className="settings-subtitle">这台电脑上，每一档实际用的是什么</h4>
      <div className="font-avail" key={revision}>
        {baseAvail.map((item) => (
          <div className="font-avail__row" key={item.key}>
            <div className="font-avail__head">
              <strong>{item.label}</strong>
              <span className={item.faithful ? 'font-ok' : 'font-warn'}>
                {item.resolved || '（系统默认）'}
                {item.faithful ? '' : ' · 回退'}
              </span>
            </div>
            <Sample faceKey={item.key} />
            <em className="font-avail__probe">
              {item.probes.map((p) => `${p.family}${p.available ? '✓' : '✗'}`).join('　')}
            </em>
          </div>
        ))}
      </div>
      {collapsed.length ? (
        <p className="hint font-warn">
          ⚠ 这几档在本机会画出<strong>同一个字</strong>（面板上是不同选项，实际同一字体）：
          {collapsed.map((pair) => `「${pair.a}」与「${pair.b}」都落到 ${pair.resolved}`).join('；')}
          。装上对应字体就能区分开。
        </p>
      ) : null}

      <h4 className="settings-subtitle">更多字体档（字体下拉里直接选）</h4>
      <div className="font-avail" key={`extra-${revision}`}>
        {extraAvail.map((item) => {
          const state = extraState(item)
          return (
            <div className="font-avail__row" key={item.key}>
              <div className="font-avail__head">
                <strong>{item.label}</strong>
                <span className={state.own ? 'font-ok' : 'font-warn'}>{state.text}</span>
              </div>
              <Sample faceKey={item.key} text={item.key.startsWith('pixel') || item.key === 'silkscreen' ? 'PIXEL 像素字 2026 · Lv.99' : '剪辑高手 9527 · 春风十里'} />
            </div>
          )
        })}
      </div>

      <h4 className="settings-subtitle">开源字体</h4>
      <p className="hint">
        下到 {dir || '程序数据目录'}，随程序走、不装进系统，也<strong>不会</strong>被「清理缓存」删掉。
        下载完立即生效，不用重启。
      </p>
      {FONT_PACK_GROUPS.map((group) => {
        const list = packs.filter((pack) => pack.group === group.id)
        if (!list.length) return null
        return (
          <div key={group.id} className="font-group">
            <h5 className="font-group__title">{group.label}</h5>
            <div className="msc-dl">{list.map(packRow)}</div>
          </div>
        )
      })}
      <p className="hint">
        已下载 {downloaded.length} 个，占用 {formatFontBytes(diskTotal)}。
        「等宽」这一档只有西文开源字体，中文用思源黑体 —— 等宽中文没有成熟的开源可商用选项。
      </p>
      {message ? <p className="msc-gen__msg">{message}</p> : null}
    </>
  )
}
