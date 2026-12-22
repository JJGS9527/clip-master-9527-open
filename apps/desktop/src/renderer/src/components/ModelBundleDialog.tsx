import { useEffect, useRef, useState, type ReactElement } from 'react'
import { isInstalledModel, type ApiModelInfo, type ApiModelListResult, type ApiProviderId, type ApiSettings } from '../../../shared/apiSettings'
import { BUNDLE_DEFAULTS, MODEL_BUNDLES, bundleItemApplies, type BundleItem, type BundleProvider, type ModelBundleId } from '../../../shared/modelBundles'
import { formatDownloadBytes } from '../../../shared/localModelPacks'
import { uiAction, uiFail } from '../lib/uiLog'

/**
 * API 配置页搜索框右边的「一键下载模型」：选一档（基础 / 完整），列出每一项装没装、要下多大、这台电脑用不用得上，
 * 确认后按顺序一项项下（已装的跳过；某一项失败不影响后面的，最后列出来可以重试），下完把空着的默认模型填上、打开对应的本机服务。
 * 下载全部走软件已有的通道（模型 / 智能抠像 / 对口型 / 引擎），装到 libRoot 或用户设置的模型目录。
 */
type ItemState = { state: 'installed' | 'todo' | 'skip' | 'running' | 'ok' | 'fail'; msg?: string }
const keyOf = (it: BundleItem): string => `${it.kind}:${'provider' in it ? it.provider + ':' : ''}${it.id}`
const PROVIDERS: BundleProvider[] = ['whisper', 'sherpa', 'matting', 'sd', 'yue']
const STATE_TEXT: Record<ItemState['state'], string> = { installed: '已装', todo: '要下载', skip: '这台电脑用不上', running: '下载中', ok: '已下好', fail: '失败' }
const mb = (n: number): string => (n >= 1024 ? `${(n / 1024).toFixed(1)} GB` : `${n} MB`)

export function ModelBundleButton({
  draft,
  disabled,
  onModels,
  onDefaults
}: {
  draft: ApiSettings
  disabled?: boolean
  /** 下载完把这家的模型清单交回对话框（和单个下载一样刷新已装状态） */
  onModels: (id: ApiProviderId, result: ApiModelListResult) => void
  /** 下完把空着的默认模型填上、打开对应服务（只改草稿，用户点「保存」才生效） */
  onDefaults: (patch: (current: ApiSettings) => ApiSettings) => void
}): ReactElement {
  const [open, setOpen] = useState(false)
  const [tier, setTier] = useState<ModelBundleId>('basic')
  const [states, setStates] = useState<Record<string, ItemState>>({})
  const [nvidia, setNvidia] = useState<{ ok: boolean; name: string }>({ ok: false, name: '' })
  const [disk, setDisk] = useState<{ dir: string; freeBytes: number }>({ dir: '', freeBytes: -1 })
  const [loading, setLoading] = useState(false)
  const [running, setRunning] = useState(false)
  const [progress, setProgress] = useState('')
  const [summary, setSummary] = useState('')
  /** 「provider:清单 id」→ 实际装着的那个版本（例：voxcpm2 → voxcpm2-q8_0），填默认模型用 */
  const [installedAs, setInstalledAs] = useState<Record<string, string>>({})
  const stopRef = useRef(false)
  const bundle = MODEL_BUNDLES.find((b) => b.id === tier) ?? MODEL_BUNDLES[0]!

  /** 查一遍每一项装没装 */
  const scan = async (): Promise<void> => {
    setLoading(true)
    try {
      const [engines, free, sam, lip, spk] = await Promise.all([window.desktop.engineList(), window.desktop.engineDiskFree(), window.desktop.samStatus(), window.desktop.lipSyncStatus(), window.desktop.speakerModelsStatus()])
      const lists: Partial<Record<BundleProvider, ApiModelInfo[]>> = {}
      for (const p of PROVIDERS) {
        try {
          lists[p] = (await window.desktop.listApiModels(p, draft)).models
        } catch {
          lists[p] = []
        }
      }
      setNvidia(engines.nvidia)
      setDisk({ dir: free.dir, freeBytes: free.freeBytes })
      const next: Record<string, ItemState> = {}
      const got: Record<string, string> = {}
      for (const b of MODEL_BUNDLES)
        for (const it of b.items) {
          let installed = false
          if (it.kind === 'engine') {
            // 程序下载的包装好了，或者别处已经有能用的（自编的 sherpa、随生图引擎来的 CUDA 运行库）
            installed = Boolean(engines.packs.find((p) => p.id === it.id)?.installed) || (it.id === 'sherpa-cpu' && Boolean(free.have?.sherpaBinary)) || (it.id === 'cuda12-runtime' && Boolean(free.have?.cudaRuntime))
          } else if (it.kind === 'model') {
            const hit = [it.id, ...(it.alts ?? [])].find((id) => lists[it.provider]?.some((m) => m.id === id && isInstalledModel(m)))
            installed = Boolean(hit)
            if (hit) got[`${it.provider}:${it.id}`] = hit
          }
          else if (it.kind === 'sam') installed = sam.installed
          else if (it.kind === 'speakers') installed = spk.installed
          else installed = lip.musetalk.installed
          next[keyOf(it)] = { state: !bundleItemApplies(it, engines.nvidia.ok) ? 'skip' : installed ? 'installed' : 'todo' }
        }
      setStates(next)
      setInstalledAs(got)
    } catch (error) {
      setSummary(uiFail('modelBundle', '查模型安装状态失败', error))
    } finally {
      setLoading(false)
    }
  }
  useEffect(() => {
    if (!open) return
    setSummary('')
    void scan()
    // 四个下载通道的进度都显示在同一行
    const offs = [
      window.desktop.onLocalModelDownload((p) => setProgress(`${p.modelId} ${p.percent >= 0 ? Math.round(p.percent) + '%' : ''} ${p.message ?? ''}`)),
      window.desktop.onEngineDownload((p) => setProgress(`${p.id} ${Math.round(p.percent)}% ${p.message ?? ''}`)),
      window.desktop.onSamDownloadProgress((p) => setProgress(`SAM2.1 ${Math.round(p.percent)}% ${p.message ?? ''}`)),
      window.desktop.onLipSyncDownloadProgress((p) => setProgress(`MuseTalk ${Math.round(p.percent)}% ${p.message ?? ''}`)),
      window.desktop.onSpeakerModelsProgress((p) => setProgress(`旁人说话检测 ${Math.round(p.percent)}% ${p.message ?? ''}`))
    ]
    return () => offs.forEach((off) => off())
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  const todo = bundle.items.filter((it) => ['todo', 'fail'].includes(states[keyOf(it)]?.state ?? 'todo') && bundleItemApplies(it, nvidia.ok))
  const totalMB = todo.reduce((a, it) => a + it.approxMB, 0)
  const freeMB = disk.freeBytes >= 0 ? Math.floor(disk.freeBytes / 1048576) : -1
  const tight = freeMB >= 0 && freeMB < totalMB * 1.1

  const runOne = async (it: BundleItem): Promise<{ ok: boolean; message: string }> => {
    if (it.kind === 'engine') return window.desktop.engineDownload(it.id)
    if (it.kind === 'sam') return window.desktop.samDownload()
    if (it.kind === 'musetalk') return window.desktop.lipSyncDownload()
    if (it.kind === 'speakers') return window.desktop.speakerModelsDownload()
    const r = await window.desktop.downloadLocalModel(it.provider, it.id, draft)
    if (r.models?.length) onModels(it.provider, r)
    return r
  }
  const start = async (): Promise<void> => {
    stopRef.current = false
    setRunning(true)
    setSummary('')
    uiAction('modelBundle', '一键下载模型开始', { 档: tier, 项数: todo.length, 约: mb(totalMB) })
    const done: BundleItem[] = []
    const failed: string[] = []
    for (const it of todo) {
      if (stopRef.current) break
      const k = keyOf(it)
      setStates((s) => ({ ...s, [k]: { state: 'running' } }))
      setProgress(`${it.name}：准备下载…`)
      try {
        const r = await runOne(it)
        setStates((s) => ({ ...s, [k]: { state: r.ok ? 'ok' : 'fail', msg: r.ok ? undefined : r.message } }))
        if (r.ok) done.push(it)
        else failed.push(it.name)
      } catch (error) {
        setStates((s) => ({ ...s, [k]: { state: 'fail', msg: uiFail('modelBundle', `下载 ${it.name} 失败`, error) } }))
        failed.push(it.name)
      }
    }
    // 下好了（或本来就装着）的模型：把空着的默认模型填上、打开对应服务
    const have = new Set(bundle.items.filter((it) => it.kind === 'model' && (['installed', 'ok'].includes(states[keyOf(it)]?.state ?? '') || done.includes(it))).map((it) => `${(it as { provider: string }).provider}:${it.id}`))
    onDefaults((current) => {
      const providers = { ...current.providers }
      for (const p of PROVIDERS) {
        const want = Object.entries(BUNDLE_DEFAULTS[p]).filter(([, id]) => have.has(`${p}:${id}`))
        if (!want.length) continue
        const cfg = { ...providers[p], fields: { ...providers[p].fields } }
        cfg.enabled = true
        for (const [field, id] of want) if (!cfg.fields[field]) cfg.fields[field] = installedAs[`${p}:${id}`] ?? id
        providers[p] = cfg
      }
      return { ...current, providers }
    })
    setRunning(false)
    setProgress('')
    const stopped = stopRef.current ? '已停止。' : ''
    setSummary(`${stopped}下好 ${done.length} 项${failed.length ? `，${failed.length} 项失败（${failed.join('、')}），可以点「重试失败的」` : ''}。空着的默认模型已经填好，点 API 配置的「保存」后生效。`)
    uiAction('modelBundle', '一键下载模型结束', { 下好: done.length, 失败: failed })
  }

  const row = (it: BundleItem): ReactElement => {
    const st = states[keyOf(it)] ?? { state: 'todo' as const }
    const color = st.state === 'fail' ? '#e5484d' : st.state === 'ok' || st.state === 'installed' ? '#30a46c' : st.state === 'skip' ? '#888' : undefined
    return (
      <tr key={keyOf(it)}>
        <td style={{ padding: '3px 8px' }}>{it.name}</td>
        <td style={{ padding: '3px 8px', opacity: 0.75 }}>{it.use}</td>
        <td style={{ padding: '3px 8px', textAlign: 'right', whiteSpace: 'nowrap' }}>约 {mb(it.approxMB)}</td>
        <td style={{ padding: '3px 8px', whiteSpace: 'nowrap', color }} title={st.msg}>
          {STATE_TEXT[st.state]}
        </td>
      </tr>
    )
  }
  return (
    <>
      <button type="button" className="btn" onClick={() => setOpen(true)} disabled={disabled} title="把剪辑用到的本机 AI 模型和引擎一次下好（分基础 / 完整两档）">
        一键下载模型
      </button>
      {open ? (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.45)', zIndex: 4000, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <div style={{ background: 'var(--panel-bg, #1f2126)', color: 'var(--text, #e8e8ea)', borderRadius: 10, padding: 18, width: 760, maxHeight: '86vh', overflow: 'auto', boxShadow: '0 12px 40px rgba(0,0,0,0.5)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 10 }}>
              <strong style={{ fontSize: 16 }}>一键下载模型</strong>
              {MODEL_BUNDLES.map((b) => (
                <button key={b.id} type="button" className={b.id === tier ? 'btn btn--primary' : 'btn'} disabled={running} onClick={() => setTier(b.id)}>
                  {b.name}
                </button>
              ))}
            </div>
            <div style={{ opacity: 0.8, marginBottom: 8 }}>{bundle.note}</div>
            <div style={{ marginBottom: 8 }}>
              {loading ? '正在查这台电脑上装了哪些…' : `还要下载 ${todo.length} 项，约 ${mb(totalMB)}；`}
              {!loading && freeMB >= 0 ? `装到 ${disk.dir}，那个盘还剩 ${formatDownloadBytes(disk.freeBytes)}。` : ''}
              {!loading ? (nvidia.ok ? `显卡：${nvidia.name}（走 CUDA）。` : '没检测到 NVIDIA 显卡：CUDA 运行库不下，生图用 Vulkan 版，配音转写会慢一些。') : ''}
            </div>
            {tight ? <div style={{ color: '#e5484d', marginBottom: 8 }}>磁盘空间不够：先清理一下，或者在各服务里把模型目录改到空间大的盘。</div> : null}
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
              <tbody>{bundle.items.map(row)}</tbody>
            </table>
            <div style={{ minHeight: 20, margin: '10px 0', opacity: 0.85 }}>{running ? progress : summary}</div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              {running ? (
                <button type="button" className="btn" onClick={() => (stopRef.current = true)}>
                  停止（下完当前这一项）
                </button>
              ) : (
                <>
                  <button type="button" className="btn" onClick={() => void scan()} disabled={loading}>
                    重新检查
                  </button>
                  <button type="button" className="btn btn--primary" onClick={() => void start()} disabled={loading || !todo.length || tight}>
                    {Object.values(states).some((s) => s.state === 'fail') ? '重试失败的' : `开始下载（约 ${mb(totalMB)}）`}
                  </button>
                  <button type="button" className="btn" onClick={() => setOpen(false)}>
                    关闭
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      ) : null}
    </>
  )
}
