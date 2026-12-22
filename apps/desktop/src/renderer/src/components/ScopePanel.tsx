import { useEffect, useRef, useState, type ReactElement } from 'react'
import { previewLog, type PreviewEngine } from '@kb/preview-engine'
import { currentPreviewEngine, subscribePreviewEngine } from '../lib/perfProbe'
import { SCOPE_KINDS, drawScope, sampleFrame, type ScopeData, type ScopeKind } from '../lib/scopes'
import { persistRead, persistWrite } from '../lib/storeLog'

const PREFS_KEY = 'kb.scopes.v1'
/**
 * 两次取样之间至少隔多久（毫秒）。一次刷新（缩到约 10 万像素取样 + 四种各画一遍）主线程十毫秒上下：
 * 停着拖播放头、调参数时每秒 15 次左右；播放时引擎每帧都通知，压到每秒 8 次，不和解码、合成抢时间
 */
const MIN_GAP_MS = 66
const PLAYING_GAP_MS = 125

type Prefs = { show: Record<ScopeKind, boolean>; vecZoom: 1 | 2 }

const DEFAULT_PREFS: Prefs = { show: { histogram: true, parade: true, waveform: true, vector: true }, vecZoom: 1 }

function readPrefs(): Prefs {
  const saved = persistRead<{ show?: unknown; vecZoom?: unknown } | null>('scopes', PREFS_KEY, null)
  const show = { ...DEFAULT_PREFS.show }
  const raw = saved?.show && typeof saved.show === 'object' ? (saved.show as Record<string, unknown>) : {}
  for (const { id } of SCOPE_KINDS) if (typeof raw[id] === 'boolean') show[id] = raw[id] as boolean
  return { show, vecZoom: saved?.vecZoom === 2 ? 2 : 1 }
}

/** 一种示波器：画布跟着格子的大小走（按屏幕像素比出图） */
function ScopeView({
  kind,
  label,
  hint,
  data,
  zoom,
  onZoom
}: {
  kind: ScopeKind
  label: string
  hint: string
  data: ScopeData | null
  zoom: 1 | 2
  onZoom?: () => void
}): ReactElement {
  const boxRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [size, setSize] = useState({ w: 0, h: 0 })

  useEffect(() => {
    const box = boxRef.current
    if (!box) return
    const update = (): void =>
      setSize((prev) => (Math.abs(prev.w - box.clientWidth) < 0.5 && Math.abs(prev.h - box.clientHeight) < 0.5 ? prev : { w: box.clientWidth, h: box.clientHeight }))
    update()
    const observer = new ResizeObserver(update)
    observer.observe(box)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas || size.w < 4 || size.h < 4) return
    const dpr = Math.min(2, window.devicePixelRatio || 1)
    const W = Math.max(1, Math.round(size.w * dpr))
    const H = Math.max(1, Math.round(size.h * dpr))
    if (canvas.width !== W) canvas.width = W
    if (canvas.height !== H) canvas.height = H
    const ctx = canvas.getContext('2d')
    if (ctx) drawScope(ctx, kind, data, W, H, dpr, zoom)
  }, [data, kind, size, zoom])

  return (
    <section className="scope-view" aria-label={label}>
      <div className="scope-view__head">
        <span className="scope-view__label" title={hint}>
          {label}
        </span>
        {onZoom ? (
          <button
            type="button"
            className={`kf-tool kf-tool--toggle scope-view__zoom${zoom === 2 ? ' is-on' : ''}`}
            title={zoom === 2 ? '恢复 ×1（看到 100% 饱和度）' : '放大 ×2：只看饱和度一半以内的部分，低饱和的画面看得更清楚'}
            aria-pressed={zoom === 2}
            onClick={onZoom}
          >
            ×2
          </button>
        ) : null}
      </div>
      <div className="scope-view__box" ref={boxRef}>
        <canvas ref={canvasRef} className="scope-view__canvas" />
      </div>
    </section>
  )
}

/**
 * 示波器窗口（波形监视器）：读「节目预览」当前显示的画面，上下排开四种示波器 ——
 * 直方图、RGB 分量、亮度波形、矢量示波器（取样与绘制见 lib/scopes.ts）。
 *
 * 引擎每画完一帧都会通知（播放、拖播放头、改参数后的重画都算），这里收到后限流取样；
 * 窗口藏在别的页签后面时不取样，切回来再补一次。第一行的按钮开关各个示波器，开着的平分高度。
 */
export function ScopePanel(): ReactElement {
  const [prefs, setPrefs] = useState<Prefs>(readPrefs)
  const [engine, setEngine] = useState<PreviewEngine | null>(() => currentPreviewEngine())
  const [data, setData] = useState<ScopeData | null>(null)
  const rootRef = useRef<HTMLDivElement>(null)
  const zoomRef = useRef(prefs.vecZoom)
  zoomRef.current = prefs.vecZoom
  /** 有没有打开的示波器（全关时不取样） */
  const anyShownRef = useRef(true)
  anyShownRef.current = SCOPE_KINDS.some((item) => prefs.show[item.id])
  /** 当前引擎那一套取样排期：切 ×2 时要立刻按新倍数重新取样 */
  const kickRef = useRef<(() => void) | null>(null)

  useEffect(() => {
    persistWrite('scopes', PREFS_KEY, JSON.stringify(prefs))
  }, [prefs])

  useEffect(() => {
    const off = subscribePreviewEngine(setEngine)
    // 第一次渲染到订阅之间引擎可能刚换过
    setEngine(currentPreviewEngine())
    return off
  }, [])

  useEffect(() => {
    if (!engine) {
      setData(null)
      kickRef.current = null
      return
    }
    let timer = 0
    let last = 0
    let dirty = true
    let frame = engine.clock.frame
    const visible = (): boolean => {
      const el = rootRef.current
      return Boolean(el && el.offsetParent !== null && el.clientHeight > 0)
    }
    const run = (): void => {
      timer = 0
      // 看不见、或者四种示波器全关了：不取样（取样要回读画面，白白拖慢预览）
      if (!visible() || !anyShownRef.current) {
        dirty = true
        return
      }
      dirty = false
      last = performance.now()
      try {
        setData(sampleFrame(engine.canvas, { vecZoom: zoomRef.current, frame }))
      } catch (error) {
        // 画布被跨域图片污染时 getImageData 会抛 SecurityError：不能每次画面更新都冒一个未捕获异常
        setData(null)
        previewLog.warnOnce('scope-sample', 'scope', '示波器取样失败（画面可能含有跨域内容），已停在空白', {
          detail: error instanceof Error ? `${error.name}: ${error.message}` : String(error)
        })
      }
    }
    const schedule = (): void => {
      if (timer) return
      const gap = engine.clock.playing ? PLAYING_GAP_MS : MIN_GAP_MS
      timer = window.setTimeout(run, Math.max(0, last + gap - performance.now()))
    }
    kickRef.current = schedule
    const off = engine.onPaint((painted) => {
      frame = painted
      schedule()
    })
    schedule()
    // 页签切回来（display:none → 有尺寸）时补一次：藏着的时候漏掉的画面更新
    const root = rootRef.current
    const observer = new ResizeObserver(() => {
      if (dirty && visible()) schedule()
    })
    if (root) observer.observe(root)
    return () => {
      off()
      observer.disconnect()
      if (timer) window.clearTimeout(timer)
      if (kickRef.current === schedule) kickRef.current = null
    }
  }, [engine])

  useEffect(() => {
    kickRef.current?.()
  }, [prefs.vecZoom, prefs.show])

  const toggle = (id: ScopeKind): void => setPrefs((prev) => ({ ...prev, show: { ...prev.show, [id]: !prev.show[id] } }))
  const shown = SCOPE_KINDS.filter((item) => prefs.show[item.id])

  return (
    <div className="panel-fill scope-panel" ref={rootRef}>
      <div className="kf-head scope-head">
        <span className="kf-title">
          示波器
          <span className="kf-sub">{engine ? (data ? `节目预览 · 第 ${data.frame} 帧` : '节目预览 · 等待画面') : '节目预览没有打开'}</span>
        </span>
        <div className="scope-toggles" role="group" aria-label="显示哪些示波器">
          {SCOPE_KINDS.map((item) => (
            <button
              type="button"
              key={item.id}
              className={`btn btn--mini${prefs.show[item.id] ? ' is-on' : ''}`}
              aria-pressed={prefs.show[item.id]}
              title={`${prefs.show[item.id] ? '隐藏' : '显示'}${item.label}：${item.hint}`}
              onClick={() => toggle(item.id)}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>
      {!engine ? <p className="hint">示波器读的是「节目预览」的画面：在菜单栏「视图」里勾上「节目预览」就能看到。</p> : null}
      {shown.length ? (
        <div className="scope-stack">
          {shown.map((item) => (
            <ScopeView
              key={item.id}
              kind={item.id}
              label={item.label}
              hint={item.hint}
              data={data}
              zoom={prefs.vecZoom}
              onZoom={item.id === 'vector' ? () => setPrefs((prev) => ({ ...prev, vecZoom: prev.vecZoom === 2 ? 1 : 2 })) : undefined}
            />
          ))}
        </div>
      ) : (
        <p className="hint">四种示波器都关掉了：点上面的按钮打开。</p>
      )}
    </div>
  )
}
