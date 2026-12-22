import { useEffect, useState } from 'react'
import { CANVAS_PARAM_DEFAULTS, CROP_ASPECTS, useCanvas, type CanvasNode, type CropAspect } from '../store/canvasStore'
import { CONTROLNET_PACKS, controlTypeOfPreprocess, type ControlNetType, type SdStyleAssets } from '../../../shared/canvasImage'
import { sdSupportsControlNet, sdSupportsIpAdapter, sdUnetBase } from '../../../shared/sdFolders'
import { uiAction, uiFail } from '../lib/uiLog'

/**
 * 节点自己的控件条，浮在节点底部。
 *
 * 分工规则（这条是硬规则，别再往卡片里塞）：
 * - **整条管线的东西在卡片底部的配置行**：引擎、主模型、配套模型（文本编码器 / VAE）。
 *   它们回答「我在用哪条管线」，一张画布只有一套。
 * - **这个节点自己的模型和参数在节点上**：LoRA 文件与权重、放大倍率、
 *   线稿方式与阈值、ControlNet 强度、IP-Adapter 强度、蒙版笔刷。
 *   它们逐节点不同，放进卡片就会出现「我改的是哪个节点的」这种含糊。
 * - 卡片展开区只放**通用采样参数**（尺寸/步数/CFG/种子/重绘强度/高清修复）
 *   和提示词 + 生成。
 *
 * 只在节点被选中或悬停时显示：常显会把画布糊成一片控件。
 */

/**
 * 风格资产几个节点共用一份，避免每个节点都发一次 IPC。
 * 缓存 15 秒：节点上点「下载」或在 API 配置里下完组件之后，警告要能自己消掉（原来读一次就再也不刷新）。
 */
let cachedAssets: SdStyleAssets | null = null
let cachedAt = 0
let assetsPromise: Promise<SdStyleAssets> | null = null
const assetListeners = new Set<(assets: SdStyleAssets) => void>()
function refreshStyleAssets(force = false): Promise<SdStyleAssets> {
  if (!force && cachedAssets && Date.now() - cachedAt < 15_000) return Promise.resolve(cachedAssets)
  if (!force && assetsPromise) return assetsPromise
  assetsPromise = window.desktop
    .listSdStyleAssets()
    .then((result) => {
      cachedAssets = result
      cachedAt = Date.now()
      for (const listener of assetListeners) listener(result)
      return result
    })
    .finally(() => {
      assetsPromise = null
    })
  return assetsPromise
}
function useStyleAssets(enabled: boolean): SdStyleAssets | null {
  const [assets, setAssets] = useState<SdStyleAssets | null>(cachedAssets)
  useEffect(() => {
    if (!enabled) return
    let alive = true
    const listener = (next: SdStyleAssets): void => {
      if (alive) setAssets(next)
    }
    assetListeners.add(listener)
    void refreshStyleAssets()
      .then(listener)
      .catch((error: unknown) => uiFail('canvas', '读取风格资产目录失败', error))
    return () => {
      alive = false
      assetListeners.delete(listener)
    }
  }, [enabled])
  return assets
}

/** 缺的组件就地一键下载（和「API 配置 → Stable Diffusion.cpp」里点「下载」是同一个入口） */
function DownloadFix({ packs }: { packs: Array<{ id: string; label: string }> }): React.JSX.Element | null {
  const [busy, setBusy] = useState('')
  const [note, setNote] = useState('')
  useEffect(() => {
    if (!busy) return
    return window.desktop.onLocalModelDownload((progress) => {
      if (progress.modelId === busy && progress.phase === 'download') setNote(`${Math.round(progress.percent)}%`)
    })
  }, [busy])
  if (!packs.length) return null
  return (
    <>
      {packs.map((pack) => (
        <button
          key={pack.id}
          type="button"
          className="icv-nodectl__go"
          disabled={Boolean(busy)}
          title={`下载「${pack.label}」到出图模型目录（下好自动认）`}
          onClick={() => {
            setBusy(pack.id)
            setNote('')
            uiAction('canvas', '节点上下载缺的组件', { 组件: pack.id })
            void window.desktop
              .downloadLocalModel('sd', pack.id)
              .then((result) => setNote(result.ok ? '已下好' : result.message || '下载失败'))
              .catch((error: unknown) => {
                uiFail('canvas', '下载组件失败', error, { 组件: pack.id })
                setNote(error instanceof Error ? error.message : '下载失败')
              })
              .finally(() => {
                setBusy('')
                void refreshStyleAssets(true)
              })
          }}
        >
          {busy === pack.id ? `下载中 ${note}` : `下载${pack.label.replace(/^组件·/, '')}`}
        </button>
      ))}
      {!busy && note ? <span className="icv-nodectl__val">{note}</span> : null}
    </>
  )
}

/**
 * 风格参考 / 构图控制 / LoRA 现在能不能真的生效（和主进程 sdGenerate 的拦截规则同一套，见 shared/sdFolders.ts）。
 * 返回空 = 能用；否则是节点上那条红字 + 能就地补的下载包。
 */
function styleProblem(
  kind: CanvasNode['kind'],
  ctx: { engine: string; model: string; assets: SdStyleAssets | null; controlType?: ControlNetType }
): { text: string; packs: Array<{ id: string; label: string }> } | null {
  const { engine, model, assets } = ctx
  if (kind === 'lora') {
    if (engine === 'cloud') return { text: '云端出图不认 LoRA：底部引擎切回「本地 CLI」', packs: [] }
    return null
  }
  if (kind === 'style') {
    if (engine === 'cloud') return { text: '云端没有 IP-Adapter：参考图会当多图参考发，强度不起作用', packs: [] }
    if (engine === 'server') return { text: '常驻服务端不支持风格参考：底部引擎切回「本地 CLI」', packs: [] }
    if (model && !sdSupportsIpAdapter(model)) return { text: `主模型 ${model} 用不了风格参考：只支持 SD1.5 / SDXL 系（sd15、juggernaut-xl-v9…）`, packs: [] }
    if (!assets) return null
    const sdxl = sdUnetBase(model) === 'sdxl'
    const packs: Array<{ id: string; label: string }> = []
    if (!(sdxl ? assets.ipAdapterSdxl : assets.ipAdapterSd15) && !assets.ipAdapter) {
      packs.push(sdxl ? { id: 'comp-ip-adapter-plus-sdxl', label: '组件·IP-Adapter Plus SDXL' } : { id: 'comp-ip-adapter-sd15', label: '组件·IP-Adapter SD1.5' })
    }
    if (!assets.clipVision) packs.push({ id: 'comp-clip-vision-ipa', label: '组件·CLIP Vision（IP-Adapter 用）' })
    return packs.length ? { text: `缺 ${packs.map((item) => item.label.replace(/^组件·/, '')).join(' 和 ')}，生成会报错`, packs } : null
  }
  if (kind === 'control') {
    if (engine === 'cloud') return { text: '云端出图不认构图控制：底部引擎切回「本地 CLI」', packs: [] }
    if (engine === 'server') return { text: '常驻服务端不支持构图控制：底部引擎切回「本地 CLI」', packs: [] }
    if (model && !sdSupportsControlNet(model)) return { text: `主模型 ${model} 用不了构图控制：引擎的 ControlNet 只支持 SD1.5 系（sd15、realistic-vision-51…）`, packs: [] }
    if (!assets) return null
    const type = ctx.controlType ?? 'canny'
    if (assets.controlNets?.[type]) return null
    const pack = CONTROLNET_PACKS[type]
    if (assets.controlNet) return { text: `没有配 ${type} 的 ControlNet，会拿 ${assets.controlNet.split(/[\\/]/).pop()} 凑合，构图可能跟不准`, packs: [{ id: pack.id, label: pack.label }] }
    return { text: `缺 ControlNet（${type}），生成会报错`, packs: [{ id: pack.id, label: pack.label }] }
  }
  return null
}

/** 控件条里的所有交互都要拦住指针，否则一点就变成拖节点 */
function stop(event: React.PointerEvent | React.MouseEvent): void {
  event.stopPropagation()
}

export function NodeControls({ node }: { node: CanvasNode }): React.JSX.Element | null {
  const patchParams = useCanvas((s) => s.patchParams)
  const runUpscale = useCanvas((s) => s.runUpscale)
  const runPreprocess = useCanvas((s) => s.runPreprocess)
  const runCrop = useCanvas((s) => s.runCrop)
  const undoStroke = useCanvas((s) => s.undoStroke)
  const clearStrokes = useCanvas((s) => s.clearStrokes)
  const params = { ...CANVAS_PARAM_DEFAULTS, ...(node.params ?? {}) }
  const running = node.status === 'running'
  // 只有 LoRA 和风格节点要读资产目录，别的节点不必为此发 IPC
  const assets = useStyleAssets(node.kind === 'lora' || node.kind === 'style' || node.kind === 'control')
  const engine = useCanvas((s) => s.config.engine)
  const configModel = useCanvas((s) => s.config.modelId)
  // 控制图是哪种：看「控制图」口接的是不是线稿 / 边缘节点、它用的哪种提取方式
  const controlType = useCanvas((s) => {
    const upstream = node.inputs?.control ? s.nodes.find((item) => item.id === node.inputs?.control) : undefined
    return upstream?.kind === 'preprocess' ? controlTypeOfPreprocess(upstream.params?.edgeMode ?? 'canny') : undefined
  })
  const model = (node.params?.modelId?.trim() || configModel.trim() || assets?.defaultImageModel || '').trim()
  const problem = styleProblem(node.kind, { engine, model, assets, controlType })

  // 视频节点、故事板节点的参数都在底部卡片里（参数多，节点上的小条放不下）
  if (
    node.kind === 'image' ||
    node.kind === 'note' ||
    node.kind === 'video' ||
    node.kind === 'sbScript' ||
    node.kind === 'sbCharacter' ||
    node.kind === 'sbScene' ||
    node.kind === 'sbShot'
  ) {
    return null
  }

  return (
    <div className="icv-nodectl" onPointerDown={stop} onDoubleClick={stop}>
      {node.kind === 'upscale' ? (
        <>
          <span className="icv-nodectl__tag">放大</span>
          <select
            value={String(params.factor)}
            title="模型目录里有 ESRGAN 就走真超分，否则 lanczos 插值"
            onChange={(event) => patchParams(node.id, { factor: Number(event.target.value) })}
          >
            <option value="1.5">1.5×</option>
            <option value="2">2×</option>
            <option value="4">4×</option>
          </select>
          <button type="button" className="icv-nodectl__go" disabled={running} onClick={() => void runUpscale(node.id)}>
            {running ? '放大中…' : '放大'}
          </button>
        </>
      ) : null}

      {node.kind === 'crop' ? (
        <>
          <span className="icv-nodectl__tag">裁剪</span>
          <select
            value={params.cropAspect}
            title="裁成什么比例：原比例 = 只按「大小」等比缩"
            onChange={(event) => patchParams(node.id, { cropAspect: event.target.value as CropAspect })}
          >
            {CROP_ASPECTS.map((item) => (
              <option key={item} value={item}>
                {item === 'free' ? '原比例' : item}
              </option>
            ))}
          </select>
          <label className="icv-nodectl__num" title="框有多大：100% = 这个比例下能放下的最大框">
            大小
            <input
              className="icv-nodectl__range"
              type="range"
              min={0.1}
              max={1}
              step={0.01}
              value={params.cropScale}
              onChange={(event) => patchParams(node.id, { cropScale: Number(event.target.value) })}
            />
          </label>
          <label className="icv-nodectl__num" title="框的水平位置（0 = 靠左，1 = 靠右）">
            左右
            <input
              className="icv-nodectl__range"
              type="range"
              min={0}
              max={1}
              step={0.01}
              value={params.cropX}
              onChange={(event) => patchParams(node.id, { cropX: Number(event.target.value) })}
            />
          </label>
          <label className="icv-nodectl__num" title="框的垂直位置（0 = 靠上，1 = 靠下）">
            上下
            <input
              className="icv-nodectl__range"
              type="range"
              min={0}
              max={1}
              step={0.01}
              value={params.cropY}
              onChange={(event) => patchParams(node.id, { cropY: Number(event.target.value) })}
            />
          </label>
          <button type="button" className="icv-nodectl__go" disabled={running} onClick={() => void runCrop(node.id)}>
            {running ? '裁剪中…' : node.imageUrl ? '重新裁' : '裁剪'}
          </button>
          {node.imageUrl ? (
            <button
              type="button"
              className="icv-nodectl__go"
              title="在原图上看框 / 回到裁好的结果（已裁的几版都在历史里）"
              onClick={() => patchParams(node.id, { cropEdit: !params.cropEdit })}
            >
              {params.cropEdit ? '看结果' : '调框'}
            </button>
          ) : null}
        </>
      ) : null}

      {node.kind === 'preprocess' ? (
        <>
          <span className="icv-nodectl__tag">线稿</span>
          <select
            value={params.edgeMode}
            title="线稿 / 软边 / 线框由 ffmpeg 内置滤镜完成，不需要模型；深度图用 Depth Anything V2（26MB，在 API 配置 → AI 抠像 下载）"
            onChange={(event) => patchParams(node.id, { edgeMode: event.target.value as typeof params.edgeMode })}
          >
            <option value="canny">Canny 线稿</option>
            <option value="sobel">Sobel 软边</option>
            <option value="wires">Wires 线框</option>
            <option value="depth">深度图（Depth Anything）</option>
          </select>
          {params.edgeMode === 'canny' ? (
            <>
              <label className="icv-nodectl__num" title="低阈值：越小抓到的细节越多">
                低
                <input
                  type="number"
                  min={0.01}
                  max={0.9}
                  step={0.01}
                  value={params.edgeLow}
                  onChange={(event) =>
                    patchParams(node.id, { edgeLow: Math.max(0.01, Math.min(0.9, Number(event.target.value) || 0.08)) })
                  }
                />
              </label>
              <label className="icv-nodectl__num" title="高阈值：越大只留主轮廓">
                高
                <input
                  type="number"
                  min={0.02}
                  max={1}
                  step={0.01}
                  value={params.edgeHigh}
                  onChange={(event) =>
                    patchParams(node.id, { edgeHigh: Math.max(0.02, Math.min(1, Number(event.target.value) || 0.22)) })
                  }
                />
              </label>
            </>
          ) : null}
          <label
            className="icv-nodectl__check"
            title="只为了看着顺眼。canny 原始输出是黑底白线，那才是 ControlNet 要的极性，喂模型时别开"
          >
            <input
              type="checkbox"
              checked={Boolean(params.edgeInvert)}
              onChange={(event) => patchParams(node.id, { edgeInvert: event.target.checked })}
            />
            反色
          </label>
          <button
            type="button"
            className="icv-nodectl__go"
            disabled={running}
            onClick={() => void runPreprocess(node.id)}
          >
            {running ? '提取中…' : '提取'}
          </button>
        </>
      ) : null}

      {node.kind === 'lora' ? (
        <>
          <span className="icv-nodectl__tag">LoRA</span>
          <select
            className="icv-nodectl__wide"
            value={params.loraModel}
            title={assets?.loras.length ? `来自 ${assets.loraDir}` : 'LoRA 目录里没有文件'}
            onChange={(event) => patchParams(node.id, { loraModel: event.target.value })}
          >
            <option value="">（未选 LoRA）</option>
            {(assets?.loras ?? []).map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
          <label className="icv-nodectl__num" title="官方示例常用 0.6~1.0；太高会盖掉提示词">
            权重
            <input
              type="number"
              min={0}
              max={2}
              step={0.05}
              value={params.loraWeight}
              onChange={(event) =>
                patchParams(node.id, { loraWeight: Math.max(0, Math.min(2, Number(event.target.value) || 0.8)) })
              }
            />
          </label>
          <label className="icv-nodectl__check" title="不勾 = 纯文生图 + LoRA；勾上 = 在上游那张图上重画并挂 LoRA">
            <input
              type="checkbox"
              checked={Boolean(params.useUpstream)}
              onChange={(event) => patchParams(node.id, { useUpstream: event.target.checked })}
            />
            用上游图
          </label>
          {problem ? <span className="icv-nodectl__warn">{problem.text}</span> : null}
          {assets && !assets.loras.length ? (
            <span className="icv-nodectl__warn">
              LoRA 目录空：把 .safetensors 放到 {assets.loraDir || '（风格资产目录/lora，还没配）'}
            </span>
          ) : null}
        </>
      ) : null}

      {node.kind === 'style' ? (
        <>
          <span className="icv-nodectl__tag">风格</span>
          <label className="icv-nodectl__num" title="IP-Adapter 强度 0~1.5，越高越贴参考图">
            强度
            <input
              type="number"
              min={0}
              max={1.5}
              step={0.05}
              value={params.ipStrength}
              onChange={(event) =>
                patchParams(node.id, { ipStrength: Math.max(0, Math.min(1.5, Number(event.target.value) || 0.8)) })
              }
            />
          </label>
          {problem ? (
            <>
              <span className="icv-nodectl__warn">{problem.text}</span>
              <DownloadFix packs={problem.packs} />
            </>
          ) : null}
        </>
      ) : null}

      {node.kind === 'control' ? (
        <>
          <span className="icv-nodectl__tag">控制</span>
          <label className="icv-nodectl__num" title="ControlNet 强度，官方默认 0.9；1.0 = 完全按控制图的构图">
            强度
            <input
              type="number"
              min={0}
              max={1.5}
              step={0.05}
              value={params.controlStrength}
              onChange={(event) =>
                patchParams(node.id, {
                  controlStrength: Math.max(0, Math.min(1.5, Number(event.target.value) || 0.9))
                })
              }
            />
          </label>
          {problem ? (
            <>
              <span className="icv-nodectl__warn">{problem.text}</span>
              <DownloadFix packs={problem.packs} />
            </>
          ) : null}
        </>
      ) : null}

      {node.kind === 'mask' ? (
        <>
          <span className="icv-nodectl__tag">笔刷</span>
          <input
            className="icv-nodectl__range"
            type="range"
            min={0.01}
            max={0.4}
            step={0.005}
            value={params.brush}
            title="笔刷大小（相对图片短边的比例）"
            onChange={(event) => patchParams(node.id, { brush: Number(event.target.value) })}
          />
          <span className="icv-nodectl__val">{Math.round((params.brush ?? 0.08) * 100)}%</span>
          <button
            type="button"
            className={`icv-nodectl__go${params.erase ? ' is-on' : ''}`}
            onClick={() => patchParams(node.id, { erase: !params.erase })}
          >
            {params.erase ? '擦除中' : '擦除'}
          </button>
          <button
            type="button"
            className="icv-nodectl__go"
            disabled={!node.strokes?.length}
            onClick={() => undoStroke(node.id)}
          >
            撤销
          </button>
          <button
            type="button"
            className="icv-nodectl__go"
            disabled={!node.strokes?.length}
            onClick={() => clearStrokes(node.id)}
          >
            清空
          </button>
        </>
      ) : null}
    </div>
  )
}
