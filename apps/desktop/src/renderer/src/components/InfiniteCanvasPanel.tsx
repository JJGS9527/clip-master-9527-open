import { useEffect, useMemo, useState } from 'react'
import {
  CANVAS_GEN_KINDS,
  CANVAS_NODE_SPECS,
  CANVAS_PARAM_DEFAULTS,
  isStoryKind,
  useCanvas,
  type CanvasComponentRole
} from '../store/canvasStore'
import { StoryComposer } from './StoryNodeParts'
import { VideoComposer } from './VideoNodeParts'
import { modelsOfKind, isComponentModel, type ApiModelInfo } from '../../../shared/apiSettings'
import {
  SD_HIRES_UPSCALERS,
  SD_SAMPLERS,
  SD_SCHEDULERS,
  type SdStyleAssets
} from '../../../shared/canvasImage'
import { SD_ROLE_LABELS_CN, sdFamilyComponentsFor, sdModelSupportsAlpha } from '../../../shared/sdFolders'
import { parseChoiceKey, type CapabilityOption } from '../../../shared/capabilities'
import { cloudImageSpec } from '../../../shared/cloudMedia'
import { capabilityChoices } from '../lib/capabilityPick'
import { uiFail } from '../lib/uiLog'
import { useApiSettings } from '../lib/useApiSettings'

/**
 * 可选尺寸**必须都是 16 的倍数**。
 *
 * 引擎会把不合规的尺寸静默对齐上去，日志里是一条 warn：
 *   `align generation request up 1080x1920 to 1088x1920 (multiple=16)`
 * 也就是说原来列表里的 `1920x1080` / `1080x1920` 你要的是 1080，拿到的是 1088 ——
 * 出来的素材和 1080p 工程对不上，还得再缩一次，等于白糊一层。
 * 所以这里直接给 1088，标签上写清楚它对应哪个常见分辨率。
 */
const SIZES: Array<{ value: string; label: string }> = [
  { value: '512x512', label: '512×512' },
  { value: '768x1024', label: '768×1024' },
  { value: '1024x1024', label: '1024×1024' },
  { value: '1024x1536', label: '1024×1536' },
  { value: '1536x1024', label: '1536×1024' },
  { value: '1920x1088', label: '1920×1088（横屏 1080p 对齐）' },
  { value: '1088x1920', label: '1088×1920（竖屏 1080p 对齐）' }
]

/**
 * 画布底部的操作卡片。
 *
 * 两种形态，**底部那一行「模型配置行」两种形态下都在**：
 *
 * - 没选中节点（收起）：只有配置行 —— 引擎 / 主模型 / 配套模型。
 *   这些是「用哪条管线」，属于整张画布，不属于某个节点，所以没选中节点时也能改。
 * - 选中节点（展开）：配置行上方长出左右两栏，各自竖排
 *   · 左：这次生成的参数（尺寸、步数、种子、CFG、重绘强度；蒙版节点多一组涂抹工具）
 *   · 右：提示词 + 生成按钮 + 进度
 *
 * **卡片里没有「放大」「局部重绘」这类加工入口** —— 那些会派生出新节点，
 * 入口就该在节点上（右键节点菜单），在画布上看得见「谁派生出了谁」。
 * 藏在卡片按钮里的话，点一下画布上多出个节点，来源完全看不出来。
 * LoRA、深度、线框同理，将来都做成节点。
 */

/** 组件模型的 id 形如 `component:<子目录>/<文件名>`，这里取出后半段（相对模型目录的路径） */
function componentRelPath(model: ApiModelInfo): string {
  return model.id.startsWith('component:') ? model.id.slice('component:'.length) : model.id
}

export function InfiniteCanvasPanel() {
  const nodes = useCanvas((s) => s.nodes)
  const selectedId = useCanvas((s) => s.selectedId)
  const patchParams = useCanvas((s) => s.patchParams)
  const generate = useCanvas((s) => s.generate)
  const cancelGenerate = useCanvas((s) => s.cancelGenerate)
  const setProgress = useCanvas((s) => s.setProgress)
  const runUpscale = useCanvas((s) => s.runUpscale)
  const runPreprocess = useCanvas((s) => s.runPreprocess)
  // 蒙版的笔刷 / 撤销 / 清空已经搬到节点上（NodeControls），这里不再需要
  const config = useCanvas((s) => s.config)
  const setConfig = useCanvas((s) => s.setConfig)
  const setComponent = useCanvas((s) => s.setComponent)

  /**
   * 本地 SD 模型 + 配套文件，一次拿全。
   *
   * 数据源是主进程扫模型目录（localRuntime.scanSdModels → IPC apiSettings:listModels），
   * 和「API 配置」弹窗读的是同一个源 —— 两边看到的模型列表必须一致，
   * 否则用户会遇到「配置里有、画布里没有」这种查不出原因的问题。
   */
  const [allModels, setAllModels] = useState<ApiModelInfo[]>([])
  const [modelsNote, setModelsNote] = useState('')
  // API 配置存盘后会自动重读（见 useApiSettings）：改了默认出图模型、刚配好云端厂商的 Key，不用重启
  const apiSettings = useApiSettings('canvas')
  /** 云端出图候选（千问 / 豆包 / MiniMax），没配 Key 的也列出来并写明 */
  const [cloudOptions, setCloudOptions] = useState<CapabilityOption[]>([])
  useEffect(() => {
    if (config.engine !== 'cloud') return
    let alive = true
    void capabilityChoices('image')
      .then((options) => {
        if (alive) setCloudOptions(options.filter((item) => !item.local))
      })
      .catch((error: unknown) => {
        if (alive) uiFail('canvas', '读取云端出图模型失败', error)
      })
    return () => {
      alive = false
    }
    // apiSettings 变了（存过 API 配置）要重列：哪家配好了 Key 可能变了
  }, [config.engine, apiSettings])
  const cloudChoice = parseChoiceKey(config.cloudKey ?? '')
  const cloudSpec = config.engine === 'cloud' ? cloudImageSpec(cloudChoice.providerId, cloudChoice.modelId) : null
  const cloudPicked = cloudOptions.find((item) => item.key === config.cloudKey)
  /**
   * 「引擎默认」到底是哪个模型（API 配置里的默认文生图模型）。
   * 主模型下拉留空时，透明背景开关要靠它判断能不能勾 —— 留空不等于不知道用的是谁。
   */
  const defaultModelId = apiSettings?.providers.sd?.fields?.defaultImageModel?.trim() ?? ''
  useEffect(() => {
    let alive = true
    void window.desktop
      .listApiModels('sd')
      .then((result) => {
        if (!alive) return
        setAllModels(result.models)
        const mains = modelsOfKind(result.models, 'image').filter((item) => !isComponentModel(item))
        setModelsNote(
          mains.length
            ? result.source === 'live'
              ? `扫到 ${mains.length} 个本地模型`
              : `模型目录里没扫到文件，列的是官方目录（${mains.length} 个）`
            : '模型目录里没有模型，先去「API 配置 → Stable Diffusion.cpp」下载'
        )
      })
      .catch((error: unknown) => {
        if (!alive) return
        uiFail('canvas', '读取 SD 模型列表失败', error)
        setModelsNote('读不到模型列表，可以留空用引擎默认模型')
      })
    return () => {
      alive = false
    }
  }, [])

  /**
   * 风格资产（LoRA / IP-Adapter / CLIP Vision）。
   *
   * 这些文件在**风格资产目录**下，不在模型目录里，所以要另走一条 IPC。
   * 拿到后 LoRA 下拉列真实文件名 —— 手填文件名填错了只会得到一句「没生效」。
   */
  /** 卡片是否被用户钉成收起（选中节点也不展开） */
  const [collapsed, setCollapsed] = useState(false)
  const [style, setStyle] = useState<SdStyleAssets | null>(null)
  useEffect(() => {
    let alive = true
    void window.desktop
      .listSdStyleAssets()
      .then((result) => {
        if (alive) setStyle(result)
      })
      .catch((error: unknown) => {
        if (alive) uiFail('canvas', '读取风格资产目录失败', error)
      })
    return () => {
      alive = false
    }
  }, [])

  /** 主进程推来的出图进度 + 采样预览帧，落到对应节点上 */
  useEffect(() => {
    return window.desktop.onCanvasImageProgress((progress) => {
      const target = useCanvas.getState().nodes.find((node) => node.requestId === progress.requestId)
      if (!target) return
      // 主进程给的是文件路径，转 url 是渲染层的事（主进程不该知道 media:// 协议）
      const previewUrl = progress.previewPath ? window.desktop.toMediaUrl(progress.previewPath) : undefined
      setProgress(target.id, progress.ratio, previewUrl, progress.label)
    })
  }, [setProgress])

  const node = nodes.find((item) => item.id === selectedId) ?? null

  const mainModels = useMemo(() => {
    const list = modelsOfKind(allModels, 'image').filter((item) => !isComponentModel(item))
    // 用户填的是列表里没有的名字也要留着，不然一进面板就被清掉
    const current = config.modelId.trim()
    if (current && !list.some((item) => item.id === current)) {
      return [{ id: current, name: `${current}（手填）`, kind: 'image' as const }, ...list]
    }
    return list
  }, [allModels, config.modelId])

  const componentFiles = useMemo(() => allModels.filter(isComponentModel), [allModels])

  /**
   * 当前主模型属于哪个家族、需要哪些角色的配套模型。
   *
   * 只显示这个家族真正需要的角色 —— SD1.5 是单文件，给它列一排 VAE / T5 下拉
   * 只会让人以为「是不是还缺东西」。
   */
  const effectiveModelId = config.modelId.trim() || '(引擎默认)'
  const family = useMemo(() => sdFamilyComponentsFor(config.modelId.trim()), [config.modelId])
  const roles = useMemo(
    () => Object.keys(family.roles) as CanvasComponentRole[],
    [family]
  )

  const params = { ...CANVAS_PARAM_DEFAULTS, ...(node?.params ?? {}) }
  const running = node?.status === 'running'
  /**
   * 这次实际用哪个模型出图（节点上的老覆盖 > 画布选的 > 引擎默认），能不能出透明背景。
   * 透明与否只有 Qwen-Image 2.1 / Turbo 做得到；别的模型勾上只会被主进程拒掉，所以直接灰掉、说清楚换哪个。
   */
  const effectiveForAlpha = params.modelId?.trim() || config.modelId.trim() || defaultModelId
  const alphaCapable = sdModelSupportsAlpha(effectiveForAlpha)

  /**
   * 家族官方推荐的 cfg / 步数，以及「用户设的值偏得太远」的警告。
   *
   * 为什么要有这一段：flux2-klein 这类**蒸馏模型**官方就是 cfg 1.0 / 4 步，
   * 给它 cfg 7~10 会直接把人像画坏（脸蜡质化、手指融合、肢体重影），
   * 而且慢五倍。实测同 seed：cfg 10 / 20 步 61.8s 且明显变形，
   * cfg 1.0 / 4 步 11.3s 且结构正常。所以偏离必须当场说清楚后果，
   * 不能只在配置行末尾放一行小字。
   */
  const famCfg = family.defaults?.cfg ?? null
  const famSteps = family.defaults?.steps ?? null
  const cfgHint = params.cfg > 0 ? '' : famCfg != null ? `自动 ${famCfg}` : '自动'
  const stepsHint = params.steps > 0 ? '' : famSteps != null ? `自动 ${famSteps}` : '自动'
  const paramWarning = ((): string => {
    const notes: string[] = []
    // 蒸馏模型（官方 cfg ≤ 2）最怕高 cfg，阈值收紧到 +1
    if (famCfg != null && params.cfg > 0 && params.cfg > famCfg + (famCfg <= 2 ? 1 : 2.5)) {
      notes.push(
        famCfg <= 2
          ? `CFG ${params.cfg} 对「${family.label}」太高了：这是蒸馏模型，官方就是 ${famCfg}。高 CFG 会让人脸蜡质化、手指融合、肢体重影，而且明显变慢。填 0 用自动值。`
          : `CFG ${params.cfg} 高于「${family.label}」的官方推荐 ${famCfg}，容易过饱和。填 0 用自动值。`
      )
    }
    if (famSteps != null && params.steps > 0 && params.steps > famSteps * 3) {
      notes.push(`步数 ${params.steps} 远超「${family.label}」的官方 ${famSteps} 步，多花时间但通常不会更好。填 0 用自动值。`)
    }
    return notes.join(' ')
  })()
  /** 这个图像节点已经有图了（导入的或自己生成的），才谈得上「在这张上改」 */
  const hasImage = node?.kind === 'image' && Boolean(node.imagePath)
  /**
   * 是否拿本节点的图当输入重绘。用户没表态就按图的来路定：
   * 导入进来的默认在它上面改，自己生成的默认重新摇一张。
   */
  const redraw = hasImage && (node?.params?.useSelfAsInput ?? node?.imageOrigin === 'imported')
  const isMask = node?.kind === 'mask'
  const isUpscale = node?.kind === 'upscale'
  const isNote = node?.kind === 'note'
  const isRedraw = node?.kind === 'redraw'
  const isLora = node?.kind === 'lora'
  const isStyle = node?.kind === 'style'
  const isPre = node?.kind === 'preprocess'
  const isControl = node?.kind === 'control'
  /** 出图类节点（要提示词、要采样参数）；放大和便签都不是 */
  const isGen = node !== null && CANVAS_GEN_KINDS.includes(node.kind)
  const strokeCount = node?.strokes?.length ?? 0
  const canGenerate =
    isGen &&
    Boolean(node?.text?.trim()) &&
    !(isMask && !strokeCount) &&
    !(isLora && !params.loraModel?.trim()) &&
    // 风格节点没有 IP-Adapter / CLIP Vision 就一定跑不起来，别让人白等一轮
    !(isStyle && !(style?.ipAdapter && style?.clipVision)) &&
    // 控制节点同理：没有 ControlNet 模型，--control-net 根本下发不出去
    !(isControl && !style?.controlNet)

  /** 底部那一行：引擎 + 主模型 + 配套模型。两种形态共用，所以抽出来 */
  const configRow = (
    <div className="icv-composer__config">
      <label className="icv-field">
        <span>引擎</span>
        <select
          value={config.engine}
          title={
            config.engine === 'server'
              ? '常驻服务端：模型只加载一次，每次出图省约 1.5s。代价是没有按步进度和采样预览（服务端不提供），也不支持风格参考和构图控制'
              : '本地 CLI：每次起一个进程，有按步进度和采样预览'
          }
          onChange={(event) => {
            const value = event.target.value
            setConfig({ engine: value === 'server' ? 'server' : value === 'cloud' ? 'cloud' : 'local' })
          }}
        >
          <option value="local">本地 CLI · 有进度和预览</option>
          {/* 常驻服务端：sd-server.exe 就在发行包里。快，但没有按步进度也没有预览帧 */}
          <option value="server">常驻服务端 · 快但无进度预览</option>
          {/* 云端：main/cloudImage.ts（千问 / 万相 / Z-Image / 可灵、豆包 Seedream、MiniMax image-01），按张计费 */}
          <option value="cloud">云端 API · 千问 / 豆包 / MiniMax</option>
        </select>
      </label>
      {config.engine === 'cloud' ? (
        <>
          <label className="icv-field icv-field--wide">
            <span>云端模型</span>
            <select
              value={config.cloudKey ?? ''}
              title={cloudSpec?.note ?? '选一个云端出图模型'}
              onChange={(event) => setConfig({ cloudKey: event.target.value })}
            >
              <option value="">（选一个）</option>
              {cloudOptions.map((item) => (
                <option key={item.key} value={item.key}>
                  {item.providerName} · {item.label}
                  {item.ready ? '' : '（未配置）'}
                </option>
              ))}
            </select>
          </label>
          <span className="icv-composer__idle">
            {cloudPicked && !cloudPicked.ready
              ? `不可用：${cloudPicked.note || '这家厂商还没配好'}（去「菜单栏 → API 配置」）`
              : cloudSpec
                ? `${cloudSpec.note}。节点的输入图 / 风格参考图会当参考图发（最多 ${cloudSpec.maxRefs} 张）；LoRA、构图控制、蒙版、透明背景云端不认`
                : cloudOptions.length
                  ? '按张计费；结果链接 24 小时有效，出完自动下载进素材库'
                  : '没有云端出图模型：去「API 配置」填千问 / 豆包 / MiniMax 的 Key'}
          </span>
        </>
      ) : null}
      {config.engine === 'cloud' ? null : (
        <label className="icv-field icv-field--wide">
          <span>主模型</span>
          <select
            value={config.modelId}
            title={modelsNote}
            onChange={(event) => setConfig({ modelId: event.target.value })}
          >
            <option value="">引擎默认（API 配置里的默认模型）</option>
            {mainModels.map((model) => (
              <option key={model.id} value={model.id}>
                {model.name}
              </option>
            ))}
          </select>
        </label>
      )}
      {config.engine === 'cloud' ? null : roles.length ? (
        roles.map((role) => (
          <label key={role} className="icv-field icv-field--wide">
            <span>{SD_ROLE_LABELS_CN[role] ?? role}</span>
            <select
              value={config.components[role] ?? ''}
              title={`留空 = 按家族自动挑选（官配：${family.need}）`}
              onChange={(event) => setComponent(role, event.target.value)}
            >
              <option value="">自动挑选</option>
              {componentFiles.map((model) => (
                <option key={model.id} value={componentRelPath(model)}>
                  {/* 同名文件可能同时躺在根目录和 components/，带上目录才分得清是哪一份 */}
                  {model.folder ? `${model.name}（${model.folder}）` : model.name}
                </option>
              ))}
            </select>
          </label>
        ))
      ) : (
        <span className="icv-composer__idle">
          {config.modelId.trim() ? `${family.label}：不需要额外配套文件` : '选了主模型后这里会列出它需要的配套模型'}
        </span>
      )}
      {/* 服务端模式的代价要摆在台面上，别让人以为进度条坏了 */}
      {config.engine === 'server' ? (
        <span className="icv-composer__idle">
          常驻服务端：模型只加载一次，第二次起每次省约 2.4 秒。代价是没有按步进度和采样预览、
          不支持风格参考 / 构图控制；而且同一个种子在这条通道出的图和「本地 CLI」不一样
          （各自可复现，互相不一致）
        </span>
      ) : null}
      {config.engine === 'cloud' ? null : (
        <span className="icv-composer__fam" title={family.need}>
          {family.label}
          {family.defaults
            ? ` · 官方推荐 ${family.defaults.cfg != null ? `cfg ${family.defaults.cfg}` : ''}${family.defaults.steps != null ? ` / ${family.defaults.steps} 步` : ''
            }`
            : ''}
        </span>
      )}
    </div>
  )

  if (!node) {
    return (
      <div className="icv-composer">
        {configRow}
        <span className="icv-composer__idle">
          选中节点后向上展开提示词与参数 · 画布共 {nodes.length} 个节点 · 当前模型 {effectiveModelId}
        </span>
      </div>
    )
  }

  /**
   * 视频节点 / 故事板节点：卡片里是它们自己的整套参数（原来 AI 视频、AI 故事板窗口里的内容），
   * 不显示底部那行出图配置 —— 视频走云端生视频模型，故事板用剧本节点上自己的出图参数。
   */
  if (node.kind === 'video' || isStoryKind(node.kind)) {
    const title =
      node.kind === 'video'
        ? '「视频」节点'
        : node.kind === 'sbScript'
          ? '「故事板」· 原文拆解与全片参数'
          : node.kind === 'sbCharacter'
            ? '「角色」· 外观锚点与定妆图'
            : node.kind === 'sbScene'
              ? '「场景」· 环境锚点与定调图'
              : '「分镜」· 这一镜的镜头与出图'
    return (
      <div className={`icv-composer${collapsed ? '' : ' is-open'} icv-composer--wide`}>
        <div className="icv-composer__bar">
          <span className="icv-composer__idle">{title}</span>
          <button type="button" className="icv-composer__toggle" onClick={() => setCollapsed(!collapsed)}>
            {collapsed ? '展开 ▴' : '收起 ▾'}
          </button>
        </div>
        {collapsed ? null : (
          <div className="icv-composer__scroll">
            {node.kind === 'video' ? <VideoComposer node={node} /> : <StoryComposer node={node} />}
          </div>
        )}
      </div>
    )
  }

  /**
   * 折叠开关。
   *
   * 选中节点会展开这张卡片，而卡片一展开就盖住画布下半部分。
   * 只想挪节点、看连线的时候这很烦，所以给一个能钉住收起的开关
   * （拖拽本身已经不再触发选中，这里是第二道保险：选中了也能保持收起）。
   */
  if (collapsed) {
    return (
      <div className="icv-composer">
        <div className="icv-composer__bar">
          <span className="icv-composer__idle">
            已选中「{CANVAS_NODE_SPECS[node.kind].label}」节点 · 参数在节点上，提示词展开后填
          </span>
          <button type="button" className="icv-composer__toggle" onClick={() => setCollapsed(false)}>
            展开 ▴
          </button>
        </div>
        {configRow}
      </div>
    )
  }

  return (
    <div className="icv-composer is-open">
      <div className="icv-composer__bar">
        <span className="icv-composer__idle">「{CANVAS_NODE_SPECS[node.kind].label}」节点</span>
        <button type="button" className="icv-composer__toggle" onClick={() => setCollapsed(true)}>
          收起 ▾
        </button>
      </div>
      <div className="icv-composer__body">
        {/* ── 左：这次生成的参数（竖排） ── */}
        <div className="icv-pane icv-pane--left">
          <div className="icv-pane__title">
            {isUpscale ? '放大' : isPre ? '提取控制图' : isNote ? '便签' : '参数'}
          </div>
          {/**
           * 每个输入槽现在接了什么、进哪条通道。
           *
           * 不能再按节点类型写死一句话：一个风格节点可以同时接「风格参考图」和
           * 「输入图」，只说「上游那张图 = 风格参考」就是错的。所以逐槽如实列出来，
           * 顺带把「接了但这次不用」这种容易困惑的情况说清楚。
           */}
          {CANVAS_NODE_SPECS[node.kind].slots.length ? (
            <span className="icv-composer__idle">
              {CANVAS_NODE_SPECS[node.kind].slots
                .map((slot) => {
                  if (!node.inputs?.[slot.id]) return `${slot.label}：${slot.required ? '缺（必填）' : '未接'}`
                  if (slot.id === 'source' && isLora && !params.useUpstream) {
                    return `${slot.label}：已接，但这次不用（节点上没勾「用上游图」）`
                  }
                  return `${slot.label} → ${slot.id === 'control'
                    ? '构图控制（ControlNet）'
                    : slot.id === 'style'
                      ? '风格参考（IP-Adapter）'
                      : '输入图（在它上面重绘）'
                    }`
                })
                .join('　·　')}
            </span>
          ) : null}
          {isGen ? (
            <>
              <label className="icv-field">
                <span>尺寸</span>
                <select value={params.size} onChange={(event) => patchParams(node.id, { size: event.target.value })}>
                  {/* 老画布可能存着 1080x1920 这种不合规尺寸，留着它免得选中项被清掉 */}
                  {!SIZES.some((item) => item.value === params.size) ? (
                    <option value={params.size}>{params.size}（引擎会对齐到 16 的倍数，Qwen-Image 2.1 是 32）</option>
                  ) : null}
                  {SIZES.map((size) => (
                    <option key={size.value} value={size.value}>
                      {size.label}
                    </option>
                  ))}
                </select>
              </label>
              <label
                className="icv-field"
                title={`0 = 自动，用模型家族的官方推荐值${famSteps != null ? `（当前模型是 ${famSteps} 步）` : ''}`}
              >
                <span>步数</span>
                <input
                  type="number"
                  min={0}
                  max={80}
                  value={params.steps}
                  onChange={(event) =>
                    patchParams(node.id, { steps: Math.max(0, Math.min(80, Math.round(Number(event.target.value) || 0))) })
                  }
                />
                <em className="icv-composer__val">{stepsHint}</em>
              </label>
              <label
                className="icv-field"
                title={`0 = 自动，用模型家族的官方推荐值${famCfg != null ? `（当前模型是 ${famCfg}）` : '（蒸馏模型 1.0，普通模型 5~7）'}`}
              >
                <span>CFG</span>
                <input
                  type="number"
                  min={0}
                  max={20}
                  step={0.5}
                  value={params.cfg}
                  onChange={(event) =>
                    patchParams(node.id, { cfg: Math.max(0, Math.min(20, Number(event.target.value) || 0)) })
                  }
                />
                <em className="icv-composer__val">{cfgHint}</em>
              </label>
              {/**
               * 参数偏离家族推荐值时**在输入框旁边**明确警告。
               *
               * 这条是从一次真实事故来的：用户对 flux2-klein-4b（蒸馏模型，官方 cfg 1.0）
               * 设了 cfg 10 / 20 步，出来的人像脸蜡质化、手指融合、手臂重影。
               * 同 seed 同提示词换成 cfg 1.0 / 4 步，画面完全正常，而且快 5.5 倍
               * （61.8s → 11.3s）。当时家族推荐值只在配置行末尾一个很小的 <em> 里，
               * 等于没人看见 —— 所以现在把警告放在改坏它的那个输入框旁边。
               */}
              {paramWarning ? <span className="icv-composer__err">{paramWarning}</span> : null}
              <label className="icv-field" title="-1 = 每次随机">
                <span>种子</span>
                <input
                  type="number"
                  value={params.seed}
                  onChange={(event) => patchParams(node.id, { seed: Math.round(Number(event.target.value) || -1) })}
                />
              </label>
              <label
                className="icv-field"
                title="一次出几张，都会进节点下面的历史轮播。模型加载只付一次，第二张起快得多（实测 2.67s → 0.76s）"
              >
                <span>数量</span>
                <select
                  value={String(params.batch)}
                  onChange={(event) => patchParams(node.id, { batch: Number(event.target.value) })}
                >
                  {[1, 2, 3, 4, 6, 8].map((n) => (
                    <option key={n} value={n}>
                      {n} 张
                    </option>
                  ))}
                </select>
              </label>
              <label className="icv-field" title="留空 = 引擎按模型家族自己选（Flux/SD3 用 euler，其余 euler_a）">
                <span>采样器</span>
                <select
                  value={params.sampler}
                  onChange={(event) => patchParams(node.id, { sampler: event.target.value })}
                >
                  <option value="">自动（按模型家族）</option>
                  {SD_SAMPLERS.map((name) => (
                    <option key={name} value={name}>
                      {name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="icv-field" title="留空 = 引擎按模型自己选。normal 是 discrete 的别名">
                <span>调度器</span>
                <select
                  value={params.scheduler}
                  onChange={(event) => patchParams(node.id, { scheduler: event.target.value })}
                >
                  <option value="">自动（按模型家族）</option>
                  {SD_SCHEDULERS.map((name) => (
                    <option key={name} value={name}>
                      {name}
                    </option>
                  ))}
                </select>
              </label>
              {/**
               * 这张图已经在节点上了，那「生成」到底是重新摇一张、还是在这张上改？
               * 光看节点分不出来，所以显式给个开关，别让人点第二次才发现引擎
               * 在拿上一张当底子越改越远。
               */}
              {hasImage ? (
                <label className="icv-check" title="勾上 = 以本节点现有的图为输入做 img2img；不勾 = 照提示词重新生成一张">
                  <input
                    type="checkbox"
                    checked={redraw}
                    onChange={(event) => patchParams(node.id, { useSelfAsInput: event.target.checked })}
                  />
                  <span>以本图为输入重绘</span>
                </label>
              ) : null}
              {/**
               * 透明背景：Qwen-Image 2.1 / Turbo 才能出（透明与否看提示词，主进程按官方 RGBA 句式包好）。
               * 蒙版节点不给 —— 局部重绘只改涂抹的那块，透明了就是在原图上抠个洞。
               * 出来的 PNG 进素材库时主进程会量透明像素，真透明的自动标成叠加层（放上时间线不挡下面的画面）。
               */}
              {!isMask ? (
                <label
                  className={`icv-check${alphaCapable ? '' : ' is-disabled'}`}
                  title={
                    alphaCapable
                      ? '勾上 = 只出主体、背景透明的 PNG（贴纸 / 物件 / 图标）。提示词只写主体本身：单个物体、无背景、不要地面和投影'
                      : `当前模型「${effectiveForAlpha || '引擎默认'}」出不了透明背景。换成 Qwen-Image 2.1 / 2.1 Turbo（API 配置 → Stable Diffusion.cpp 里下载，要 1d0a58a 版引擎）`
                  }
                >
                  <input
                    type="checkbox"
                    disabled={!alphaCapable}
                    checked={alphaCapable && Boolean(params.transparent)}
                    onChange={(event) => patchParams(node.id, { transparent: event.target.checked })}
                  />
                  <span>透明背景（只出主体）{alphaCapable ? '' : ' · 当前模型不支持'}</span>
                </label>
              ) : null}
              {/**
               * ── 高清修复 ──
               *
               * 是生成的选项，不是节点：第二遍采样必须和第一遍在同一次进程里接着 latent 跑。
               * 和画布上的「放大节点」区别要写在界面上 —— 那个是事后插值/超分，不重新扩散。
               */}
              <div className="icv-pane__sep">高清修复</div>
              <label
                className="icv-check"
                title="出图后放大再采样一遍，真的补细节。和「放大节点」不同：那个是事后插值/超分，不重新扩散"
              >
                <input
                  type="checkbox"
                  checked={Boolean(params.hires)}
                  onChange={(event) => patchParams(node.id, { hires: event.target.checked })}
                />
                <span>开启（出图后再采样一遍）</span>
              </label>
              {params.hires ? (
                <>
                  <label className="icv-field" title="放大倍率。1024 出图 × 2 = 2048，显存和耗时都会明显上去">
                    <span>倍率</span>
                    <select
                      value={String(params.hiresScale)}
                      onChange={(event) => patchParams(node.id, { hiresScale: Number(event.target.value) })}
                    >
                      <option value="1.5">1.5×</option>
                      <option value="2">2×</option>
                      <option value="3">3×</option>
                      <option value="4">4×</option>
                    </select>
                  </label>
                  <label
                    className="icv-field"
                    title="0 = 沿用主步数。注意引擎会按重绘强度再推一次，实际步数可能和这里不一样（实测填 6 实跑 7）"
                  >
                    <span>二次步数</span>
                    <input
                      type="number"
                      min={0}
                      max={80}
                      value={params.hiresSteps}
                      onChange={(event) =>
                        patchParams(node.id, {
                          hiresSteps: Math.max(0, Math.min(80, Math.round(Number(event.target.value) || 0)))
                        })
                      }
                    />
                  </label>
                  <label className="icv-field" title="第二遍改多少。0.7 是引擎默认；调低更保守，调高细节变化更大">
                    <span>二次强度</span>
                    <input
                      type="number"
                      min={0}
                      max={1}
                      step={0.05}
                      value={params.hiresDenoise}
                      onChange={(event) =>
                        patchParams(node.id, {
                          hiresDenoise: Math.max(0, Math.min(1, Number(event.target.value) || 0.7))
                        })
                      }
                    />
                  </label>
                  <label className="icv-field" title="放大方式，全部是引擎内置的，不需要下载模型">
                    <span>放大方式</span>
                    <select
                      value={params.hiresUpscaler}
                      onChange={(event) => patchParams(node.id, { hiresUpscaler: event.target.value })}
                    >
                      {SD_HIRES_UPSCALERS.map((name) => (
                        <option key={name} value={name}>
                          {name}
                        </option>
                      ))}
                    </select>
                  </label>
                </>
              ) : null}
              {/* 重绘强度：以某张图为输入时才有意义 */}
              {redraw || isMask || isRedraw ? (
                <label className="icv-field" title="0 = 几乎保留原图，1 = 几乎重画">
                  <span>重绘强度</span>
                  <input
                    type="number"
                    min={0}
                    max={1}
                    step={0.05}
                    value={params.strength}
                    onChange={(event) =>
                      patchParams(node.id, { strength: Math.max(0, Math.min(1, Number(event.target.value) || 0.75)) })
                    }
                  />
                </label>
              ) : null}
            </>
          ) : isUpscale ? (
            <label className="icv-field" title="模型目录里有 ESRGAN 就走真超分，否则 lanczos 插值">
              <span>倍率</span>
              <select
                value={String(params.factor)}
                onChange={(event) => patchParams(node.id, { factor: Number(event.target.value) })}
              >
                <option value="1.5">1.5×</option>
                <option value="2">2×</option>
                <option value="4">4×</option>
              </select>
            </label>
          ) : isPre ? (
            <>
              <label
                className="icv-field"
                title="线稿 / 软边缘 / 线框由 ffmpeg 内置滤镜完成，不需要模型；深度图用 Depth Anything V2 Small（26MB，「API 配置 → AI 抠像」里下载，和万物生长共用）"
              >
                <span>方式</span>
                <select
                  value={params.edgeMode}
                  onChange={(event) =>
                    patchParams(node.id, { edgeMode: event.target.value as typeof params.edgeMode })
                  }
                >
                  <option value="canny">线稿（Canny）</option>
                  <option value="sobel">软边缘（Sobel）</option>
                  <option value="wires">线框（Wires）</option>
                  <option value="depth">深度图（Depth Anything，近白远黑）</option>
                </select>
              </label>
              {params.edgeMode === 'canny' ? (
                <>
                  <label className="icv-field" title="低阈值：越小抓到的细节越多，太小会一片麻点">
                    <span>低阈值</span>
                    <input
                      type="number"
                      min={0.01}
                      max={0.9}
                      step={0.01}
                      value={params.edgeLow}
                      onChange={(event) =>
                        patchParams(node.id, {
                          edgeLow: Math.max(0.01, Math.min(0.9, Number(event.target.value) || 0.08))
                        })
                      }
                    />
                  </label>
                  <label className="icv-field" title="高阈值：越大只留主轮廓">
                    <span>高阈值</span>
                    <input
                      type="number"
                      min={0.02}
                      max={1}
                      step={0.01}
                      value={params.edgeHigh}
                      onChange={(event) =>
                        patchParams(node.id, {
                          edgeHigh: Math.max(0.02, Math.min(1, Number(event.target.value) || 0.22))
                        })
                      }
                    />
                  </label>
                </>
              ) : null}
              <label
                className="icv-check"
                title="只为了看着顺眼。canny 原始输出是黑底白线，那才是 ControlNet 要的极性，喂模型时别开"
              >
                <input
                  type="checkbox"
                  checked={Boolean(params.edgeInvert)}
                  onChange={(event) => patchParams(node.id, { edgeInvert: event.target.checked })}
                />
                <span>反色（仅方便查看）</span>
              </label>
            </>
          ) : (
            <span className="icv-composer__idle">便签只是注释，不参与生成</span>
          )}
        </div>

        {/* ── 右：提示词 + 生成（竖排） ── */}
        <div className="icv-pane icv-pane--right">
          <div className="icv-pane__title">
            {isUpscale
              ? '放大这张图'
              : isPre
                ? '提取构图控制图'
                : isNote
                  ? '便签内容'
                  : isMask
                    ? '重绘涂抹区'
                    : isRedraw
                      ? '整张重绘'
                      : isLora
                        ? 'LoRA 生成'
                        : isStyle
                          ? '按参考风格生成'
                          : isControl
                            ? '按控制图生成'
                            : redraw
                              ? '以本图重绘'
                              : '文生图'}
          </div>
          {isGen ? (
            <>
              <label className="icv-prompt">
                <span>正向提示词</span>
                <textarea
                  rows={3}
                  value={node.text ?? ''}
                  placeholder={
                    isMask
                      ? '描述涂抹区域要变成什么…'
                      : redraw
                        ? '描述要怎么改这张图…'
                        : '描述要生成的画面…'
                  }
                  onChange={(event) => patchParams(node.id, { prompt: event.target.value })}
                />
              </label>
              <label className="icv-prompt">
                <span>反向提示词</span>
                <textarea
                  rows={2}
                  value={params.negative}
                  placeholder="不想出现的东西：文字、水印、多余的手…"
                  onChange={(event) => patchParams(node.id, { negative: event.target.value })}
                />
              </label>
              <div className="icv-pane__run">
                <button
                  type="button"
                  className="btn btn--primary icv-run"
                  disabled={running || !canGenerate}
                  title={isMask && !strokeCount ? '先在图上涂出要重绘的区域' : undefined}
                  onClick={() => void generate(node.id)}
                >
                  {running
                    ? '生成中…'
                    : isMask
                      ? '重绘涂抹区'
                      : isRedraw
                        ? '重绘'
                        : redraw
                          ? '重绘'
                          : hasImage
                            ? '重新生成'
                            : '生成'}
                </button>
                {running ? (
                  <button type="button" className="btn" onClick={() => cancelGenerate(node.id)}>
                    取消
                  </button>
                ) : null}
              </div>
              {/* 结果就落在这个节点上，会盖掉现在这张 —— 说清楚，别让人点完才发现 */}
              {hasImage && !running ? (
                <span className="icv-composer__idle">
                  {redraw ? '在这张图上改，结果替换本节点的图' : '照提示词重新生成，结果替换本节点的图'}
                </span>
              ) : null}
            </>
          ) : isUpscale ? (
            <>
              <span className="icv-composer__idle">
                放大上游那张图，结果就显示在这个节点里。改倍率后可以再放大一次。
              </span>
              <div className="icv-pane__run">
                <button
                  type="button"
                  className="btn btn--primary icv-run"
                  disabled={running}
                  onClick={() => void runUpscale(node.id)}
                >
                  {running ? '放大中…' : `放大 ${params.factor}×`}
                </button>
              </div>
            </>
          ) : isPre ? (
            <>
              <span className="icv-composer__idle">
                从上游那张图提出构图控制图。不需要模型，改参数可以反复提。
                提完从这个节点派生一个「构图控制节点」就能用它约束构图。
              </span>
              <div className="icv-pane__run">
                <button
                  type="button"
                  className="btn btn--primary icv-run"
                  disabled={running}
                  onClick={() => void runPreprocess(node.id)}
                >
                  {running ? '提取中…' : '提取'}
                </button>
              </div>
            </>
          ) : (
            <label className="icv-prompt">
              <span>内容</span>
              <textarea
                rows={5}
                value={node.text ?? ''}
                placeholder="记点什么…"
                onChange={(event) => patchParams(node.id, { prompt: event.target.value })}
              />
            </label>
          )}
          {/* 进度：拿不到步数时只显示「加载模型…」，不假装有百分比 */}
          {running && isGen ? (
            <div className="icv-progress">
              <div
                className={`icv-progress__bar${node.progress == null ? ' is-idle' : ''}`}
                style={node.progress != null ? { width: `${Math.round(node.progress * 100)}%` } : undefined}
              />
              <span className="icv-progress__text">
                {/* 有引擎给的标签就用它（带「第 2/4 张」），否则退回百分比 */}
                {node.progressLabel
                  ? `${node.progressLabel}${node.progress != null && node.progress > 0 ? ` · ${Math.round(node.progress * 100)}%` : ''}`
                  : node.progress != null && node.progress > 0
                    ? `${Math.round(node.progress * 100)}%`
                    : '加载模型…'}
              </span>
            </div>
          ) : null}
          {node.error ? <div className="icv-composer__err">上次失败：{node.error}</div> : null}
          {!node.error && isGen && !mainModels.length && modelsNote ? (
            <div className="icv-composer__err">{modelsNote}</div>
          ) : null}
        </div>
      </div>
      {/* 底部配置行：展开与否都在 */}
      {configRow}
    </div>
  )
}
