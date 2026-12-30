/**
 * 预览测速探针：给端到端测速台（tmp-audit/timeline-perf.cjs）用的自动化入口。
 *
 * 只有浏览器处在自动化控制下（带 --enable-automation 启动，navigator.webdriver 为真）才挂到
 * `window.__kbPreview`，平时启动不会有这个对象 —— 和钢琴卷帘的 `__kbPianoRoll` 同一个约定。
 *
 * 它不改任何业务逻辑，只做三件事：
 * - 暴露 store / 设置 / 当前预览引擎，测速台能直接搭工程、切代理、播放、拖动；
 * - 走和界面完全相同的导入链（主进程 ffprobe → completeAssets），代理也走同一个队列；
 * - 记录每一次真正出图的时刻与帧号（引擎的 onPaint），算刷新率、帧间隔、落后播放头多少帧。
 */
import type { PreviewEngine } from '@kb/preview-engine'
import {
  MOTION_ASSETS,
  objectControls,
  STICKER_ASSETS,
  TRANSITION_ASSETS,
  drawMotionAsset,
  drawStickerAsset,
  loadModelAsset,
  modelError,
  paintTransition,
  previewLog
} from '@kb/preview-engine'
import type { Asset, Scene3d } from '@kb/project-schema'
import type { VideoSample } from 'mediabunny'
import { trialEdit, useEditor } from '../store'
import { useSettings, type BeatMethod } from '../store/settingsStore'
import { useScene3d } from '../store/scene3dStore'
import { currentScene3dSession } from '../components/scene3d/session'
import { completeAssets } from './completeAsset'
import { commitGraph } from './scene3dActions'
import { captureCompositeFrames } from './compositeFrame'
import { ensureProxiesFor } from './proxyQueue'
import { historyDiagnostics, redo, undo } from './history'

import type { ToolSession } from './toolSession'
let activeEngine: PreviewEngine | null = null
/** agentTool(…, { session: true }) 用的那个「内置对话」会话（一直是同一个，像同一场对话里连着调） */
let probeSession: ToolSession | null = null
let stopPaintTap: (() => void) | null = null

type PaintSample = { t: number; frame: number; clock: number; reason: string; playing: boolean; lag: number }
const paints: PaintSample[] = []
const traces: Array<Record<string, unknown>> = []
const MAX_PAINTS = 20000

/** 引擎换了（节目预览重建 / 关掉）时要知道的面板：示波器挂在当前引擎的 onPaint 上，换了引擎得重新挂 */
const engineListeners = new Set<(engine: PreviewEngine | null) => void>()

/** 订阅「当前节目预览引擎换了」，返回取消订阅。订阅时不回调，先自己读一次 currentPreviewEngine() */
export function subscribePreviewEngine(listener: (engine: PreviewEngine | null) => void): () => void {
  engineListeners.add(listener)
  return () => {
    engineListeners.delete(listener)
  }
}

/** Preview 建好 / 销毁引擎时登记。没有处在自动化下时只是存一个引用。 */
export function registerPreviewEngine(engine: PreviewEngine | null): void {
  activeEngine = engine
  for (const listener of engineListeners) listener(engine)
  stopPaintTap?.()
  stopPaintTap = null
  if (!engine || !automation()) return
  stopPaintTap = engine.onPaint((frame, reason, standInLag) => {
    paints.push({
      t: performance.now(),
      frame,
      clock: engine.clock.frame,
      reason,
      playing: engine.clock.playing,
      lag: standInLag
    })
    if (paints.length > MAX_PAINTS) paints.splice(0, paints.length - MAX_PAINTS)
  })
}

/**
 * 当前节目预览的引擎（预览面板没开时是 null）。
 *
 * 快捷键跳转（逐帧步进、跳剪辑点、Home / End）要用它：播放中预览不理会总线上的跳转
 * （那时帧号本来就是引擎自己发的），得先让引擎的时钟同步停下来，跳转才落得到画面上。
 */
export function currentPreviewEngine(): PreviewEngine | null {
  return activeEngine
}

function automation(): boolean {
  return typeof navigator !== 'undefined' && Boolean(navigator.webdriver)
}

if (automation()) {
  ; (window as unknown as Record<string, unknown>).__kbPreview = {
    state: () => useEditor.getState(),
    // Run the actual edit actions without committing test edits or autosaving.
    trialEdit,
    objectControls,
    settings: () => useSettings.getState(),
    /** 自检：AI 对话的 store（选技能、填草稿、发送、读会话；tmp-audit/agent-style-e2e.mjs）。动态 import，免得和 agentStore 成环 */
    agent: async () => (await import('../store/agentStore')).useAgent.getState(),
    /** 自检：AI 画布 / 故事板的 store（tmp-audit/canvas-audit/ui.mjs） */
    canvas: async () => (await import('../store/canvasStore')).useCanvas.getState(),
    storyboard: async () => (await import('../store/storyboardStore')).useStoryboard.getState(),
    /** 自检：某个动效注册后的默认参数（插件版式的图片默认值有没有换成绝对路径、元件参数有没有撞名） */
    motionDefaults: async (id: string) => {
      const engine = await import('@kb/preview-engine')
      const def = engine.motionAssetById(id)
      return def ? { params: engine.defaultMotionParams(def), imagePaths: (def as { imagePaths?: string[] }).imagePaths ?? [] } : null
    },
    /** 自检：插件技能 / 风格（tmp-audit/plugin-mcp-audit/e2e.mjs）：技能预览格子、选定风格的认法、风格闸门、每轮带哪些工具 */
    pluginAi: async () => {
      const plugin = await import('./pluginTools')
      const picked = await import('./pickedStyle')
      const subset = await import('./agentToolSubset')
      const tools = await import('./agentTools')
      return {
        styles: () => plugin.usePluginAi.getState().styles,
        skills: () => plugin.usePluginAi.getState().skills,
        previewItem: plugin.pluginPreviewItem,
        picked: (history: Array<{ role: 'user'; content: string }>, skillId: string) => {
          const style = picked.pickedStyleOf(history, skillId)
          return style ? { skill: style.skill.slug, ref: style.ref?.name ?? null, tool: style.tool, name: style.name, prompt: picked.pickedStylePrompt(style) } : null
        },
        exportBlock: (history: Array<{ role: 'user'; content: string }>, skillId: string, messages: Parameters<typeof picked.styleExportBlock>[1]) =>
          picked.styleExportBlock(picked.pickedStyleOf(history, skillId), messages),
        requestTools: (messages: Parameters<typeof subset.toolsForRequest>[1], skillId: string) => {
          const pool = tools.agentToolsWithPluginPool()
          return subset.toolsForRequest(pool.all, messages, skillId, pool.pinned).map((tool) => tool.name)
        }
      }
    },
    /** 自检：保存 / 打开 / 新建工程（和菜单同一个入口，带工作区状态：对话、画布、故事板） */
    projectIO: async () => {
      const io = await import('./projectFile')
      return { saveTo: io.saveProjectToPath, open: io.openProjectAtPath, newProject: io.newProjectSafely }
    },
    /** 自检：切到某个页签（'preview' = 节目预览）。见 layout/flexLayout.ts selectPanelTab */
    tutorialPanel: async (id: string): Promise<boolean> => {
      const { revealTutorialPanel } = await import('../layout/flexLayout')
      return revealTutorialPanel(id)
    },
    showPanel: async (id: string): Promise<boolean> => {
      const { selectPanelTab } = await import('../layout/flexLayout')
      return selectPanelTab(id)
    },
    /** 自检：撤销 / 重做（和 Ctrl+Z / 菜单同一个入口）与历史概况（tmp-audit/ui-stress.cjs） */
    undo: () => undo(),
    redo: () => redo(),
    history: () => historyDiagnostics(),
    /** 3D合成页的界面状态（页签、选中节点、片段内帧号、拖动中的草稿） */
    scene3d: () => useScene3d.getState(),
    /** 3D合成页输出画面最近一帧的各层图（图像节点 id → 画布）：自检看素材层在不在走 */
    scene3dImages: () => currentScene3dSession()?.images() ?? new Map<string, HTMLCanvasElement>(),
    /** 自检：把 3D 页正打开的那个 3D合成的节点图整份换掉（和界面上改一样走 commitGraph，一步撤销） */
    scene3dSetGraph: (graph: Scene3d, label = '自检改节点图'): boolean => {
      const id = useScene3d.getState().target?.childTimelineId
      return id ? commitGraph(id, graph, label) : false
    },
    /** 自检：往 3D 页正打开的 3D合成里导入一个模型文件（和素材库「导入模型…」、拖文件进来同一个入口） */
    scene3dImportModel: async (path: string) => {
      const id = useScene3d.getState().target?.childTimelineId
      if (!id) return { ok: false, message: '3D 页没打开' }
      const { importModelToScene3d } = await import('./scene3dModel')
      return importModelToScene3d(id, path)
    },
    /** 自检：读好的模型文件里有什么（部件、贴图、灯）；还没读 / 读失败返回 error */
    scene3dModelInfo: async (path: string) => {
      const asset = await loadModelAsset(path)
      if (!asset) return { error: modelError(path) ?? '没读到' }
      return {
        format: asset.format,
        parts: asset.partOrder.map((id) => ({ id, name: asset.parts.get(id)?.name ?? '' })),
        nodes: asset.nodes.length,
        textures: asset.textures.length,
        animations: asset.animations
      }
    },
    engine: () => activeEngine,
    /**
     * 自检：配乐分析（musicFit.analyzeMusic，配乐适配和卡点技能共用的那一份）。
     * 返回节拍来源、速度、拍点、小节线（不带逐帧特征）；同一路径有缓存，要重测换个文件路径。
     */
    analyzeMusic: async (path: string) => {
      const { analyzeMusic } = await import('./musicFit')
      const started = performance.now()
      const a = await analyzeMusic(path)
      return {
        ms: Math.round(performance.now() - started),
        beatSource: a.beatSource,
        bpm: a.bpm,
        beatSec: a.beatSec,
        barSec: a.barSec,
        beatsPerBar: a.beatsPerBar,
        beatConfidence: a.beatConfidence,
        beats: a.beats,
        bars: a.bars,
        durationSec: a.durationSec,
        soundStartSec: a.soundStartSec,
        soundEndSec: a.soundEndSec
      }
    },
    /** 自检：节拍检测弹窗 / detect_audio_anchors 用的同一个 detectBeats（AI 方式读原文件，其余在页面里解码） */
    detectBeats: async (path: string, options: { method: BeatMethod; sensitivity?: number; minInterval?: number; bpm?: number }) => {
      const { detectBeats } = await import('./beatDetect')
      const started = performance.now()
      const r = await detectBeats(window.desktop.toMediaUrl(path), {
        method: options.method,
        sensitivity: options.sensitivity ?? 1,
        minInterval: options.minInterval ?? 0.2,
        bpm: options.bpm ?? 120,
        path
      })
      return { ...r, ms: Math.round(performance.now() - started) }
    },
    /**
     * 自检 / 技能预览：存一份手绘动画（和「手绘动画」窗口保存同一个入口：校验 → 注册进动效面板「手绘动画」分类 → 落盘），
     * 之后 add_motion 用它的 id 放上时间线（scripts/skill-previews 的手绘动画样片用）
     */
    saveAnimDoc: async (doc: unknown) => {
      const { parseAnimDoc } = await import('@kb/preview-engine')
      const parsed = parseAnimDoc(doc)
      if (!parsed.ok) return { ok: false, message: parsed.message }
      const { saveAnimDocToDisk } = await import('./animDocs')
      const saved = await saveAnimDocToDisk(parsed.doc)
      return { ...saved, id: parsed.doc.id, fixes: parsed.fixes }
    },
    /**
     * 自检：直接跑一个 AI 工具（和对话里同一个入口 runAgentTool：一步撤销、画面改动记账），返回工具结果。
     * session:true = 当成内置剪辑对话里的一次调用（有 toolSession，风格组件核对这类只管 AI 会话的逻辑会生效）；
     * 不传 = 脚本直接调（没有会话）。
     */
    agentTool: async (name: string, args: Record<string, unknown> | string = {}, channel: 'agent' | 'mcp' = 'agent', opts?: { session?: boolean; timelineId?: string }) => {
      const { runAgentTool } = await import('./agentTools')
      const rawArgs = typeof args === 'string' ? args : JSON.stringify(args)
      if (!opts?.session && !opts?.timelineId) return runAgentTool(name, rawArgs, { channel })
      const { withToolSession } = await import('./toolSession')
      if (opts.timelineId) {
        const scope: ToolSession = { skillSlug: null, genreId: null, messages: [], dialog: [],
          sessionId: 'test-' + opts.timelineId, timelineId: opts.timelineId,
          projectEpoch: useEditor.getState().projectEpoch, restrictTimeline: true }
        return withToolSession(scope, () => runAgentTool(name, rawArgs, { channel }))
      }
      probeSession ??= { skillSlug: null, genreId: null, messages: [], dialog: [] }
      return withToolSession(probeSession, () => runAgentTool(name, rawArgs, { channel }))
    },
    /** 自检：剪辑前先出效果图的试剪会话（state / simulateTurn / captureMessages / act / captured） */
    preEdit: async () => (await import('./preEdit/preEditSession')).preEditDebug(),
    /**
     * 按导出的口径渲染时间线的几帧（离屏引擎 + 原始素材 + renderExportFrame，和导出同一条路），PNG base64。
     * 验收「剪辑页播的 = 导出的」时拿它和预览画布逐像素比。
     */
    compositeFrames: (frames: number[], timelineId?: string) => captureCompositeFrames({ frames, timelineId, mime: 'image/png' }),
    /**
     * 自检：在播放头建一个空的 3D合成，把几个模型（本机路径或 builtin:planet-earth 这种内置模型）导进去，
     * 返回 3D合成片段 id 和子时间线 id（和「模型」页点一下同一个入口；scripts/skill-previews/eb7-review.mjs 用）
     */
    scene3dWithModels: async (files: string[], atSec = 0) => {
      const { createEmptyScene3d } = await import('./scene3dActions')
      const { importModelToScene3d } = await import('./scene3dModel')
      const made = createEmptyScene3d(Math.round(atSec * useEditor.getState().project.fps))
      if (!made.ok || !made.timelineId) return made
      const imported = []
      for (const [i, file] of files.entries()) imported.push(await importModelToScene3d(made.timelineId, file, { x: 0, y: i * 240 }))
      return { ...made, imported }
    },
    /** 自检：插件加载状态（tmp-audit/plugin-e2e.cjs）。重新加载走和设置页「重新加载」同一个入口 */
    plugins: async () => {
      const { usePlugins, missingPluginsOf } = await import('./plugins')
      const state = usePlugins.getState()
      return {
        loadedAt: state.loadedAt,
        loading: state.loading,
        plugins: state.plugins.map((item) => ({
          id: item.id,
          key: item.key,
          source: item.source,
          enabled: item.enabled,
          active: item.active,
          version: item.manifest?.version ?? null,
          errors: item.errors,
          warnings: item.warnings,
          injectionHints: item.injectionHints,
          loaded: item.loaded
        })),
        missing: missingPluginsOf(useEditor.getState().project)
      }
    },
    reloadPlugins: async (reason = 'e2e') => {
      const { loadPlugins } = await import('./plugins')
      await loadPlugins(reason)
    },
    /** 自检：脚本插件宿主、开放给 AI 的插件工具、插件技能的状态 */
    pluginRuntime: async () => {
      const [{ pluginHostSnapshot }, { usePluginAi }, { taintStatus }, mcp] = await Promise.all([
        import('./pluginHost'),
        import('./pluginTools'),
        import('./agentTaint'),
        import('../../../shared/mcp')
      ])
      const ai = usePluginAi.getState()
      return {
        host: pluginHostSnapshot(),
        tools: ai.tools.map((tool) => ({ name: tool.name, enabled: tool.enabled, flagged: tool.flagged, pinned: tool.pinned, risky: tool.risky, description: tool.def.description })),
        skills: ai.skills.map((skill) => ({ key: skill.key, slug: skill.slug, enabled: skill.enabled, errors: skill.errors })),
        recent: ai.recent,
        taint: { agent: taintStatus('agent'), mcp: taintStatus('mcp') },
        mcpForwardable: ai.tools.map((tool) => [tool.name, mcp.isMcpForwardable(tool.name)])
      }
    },
    /** 自检：按用户身份跑一个插件命令（和「插件」菜单同一个入口，结果原样返回） */
    pluginCommand: async (pluginId: string, commandId: string, args: Record<string, unknown> = {}) => {
      const { invokePluginCommand } = await import('./pluginHost')
      return invokePluginCommand(pluginId, commandId, args, 'user')
    },
    openPluginPanel: async (pluginId: string, panelId: string) => {
      const { openPluginPanel } = await import('./pluginHost')
      return openPluginPanel(pluginId, panelId)
    },
    /** 自检：模拟用户发了一条消息（污染档位往下走一档，见 agentTaint.ts） */
    noteUserTurn: async () => {
      const { noteUserTurn } = await import('./agentTaint')
      noteUserTurn()
    },
    /** 走界面同一条导入链：主进程识别（会顺带登记 kb-media 白名单）→ 浏览器补读。不入库、不排代理。 */
    importPaths: async (paths: string[]): Promise<{ assets: Asset[]; errors: string[] }> => {
      const fps = useEditor.getState().project.fps
      const raw = await window.desktop.importMediaPaths(paths, fps)
      const assets = await completeAssets(raw.assets, fps)
      return { assets, errors: raw.errors }
    },
    /** 给一批素材准备代理并等它结束，返回 assetId → 代理路径（没生成的不在表里）。 */
    buildProxies: async (assets: Asset[]): Promise<Record<string, string>> => {
      await ensureProxiesFor(assets, { force: true })
      const out: Record<string, string> = {}
      for (const asset of useEditor.getState().project.assets) {
        if (asset.proxyPath) out[asset.id] = asset.proxyPath
      }
      return out
    },
    /** 出图记录（自 since 起）。 */
    paints: (since = 0): PaintSample[] => paints.filter((item) => item.t >= since),
    /** 取帧逐次跟踪：开 / 关，取回记录（自 since 起）。 */
    trace: (on: boolean): void => {
      traces.length = 0
      activeEngine?.setFrameTrace(on ? (entry) => {
        traces.push(entry)
        if (traces.length > 5000) traces.splice(0, 1000)
      } : null)
    },
    traces: (since = 0): Array<Record<string, unknown>> => traces.filter((item) => Number(item.t) >= since),
    clearPaints: () => {
      paints.length = 0
    },
    /** 预览日志统计 + 分段耗时 + 计数器 + 取帧管线快照。 */
    stats: () => ({
      stats: { ...previewLog.stats },
      spans: previewLog.topSpans(60).map((span) => ({ ...span })),
      counters: previewLog.counterEntries(120),
      frames: activeEngine?.frameSourceDiagnostics() ?? null
    }),
    resetStats: () => previewLog.resetSession(),
    transitionBlendCheck,
    overlayCostCheck,
    benchDecode,
    benchPool,
    benchReader,
    compareFrames
  }
}

/**
 * 动效 / 贴纸逐个测绘制开销：在一块工程尺寸的画布上，每个按若干进度各画一帧。
 *
 * 每帧画完读一个像素：Canvas 2D 的命令是延迟提交给 GPU 的，不读回的话只量到了录命令的时间，
 * 阴影模糊、滤镜这类真正贵的部分全在 GPU 上、量不到。读一个像素会强制把这一帧冲刷完。
 * 返回按平均耗时从高到低排好的列表。
 */
async function overlayCostCheck(
  kind: 'motion' | 'sticker',
  opts: { width?: number; height?: number; samples?: number; noShadow?: boolean; ids?: string[] } = {}
): Promise<Array<{ id: string; name: string; category: string; avgMs: number; maxMs: number }>> {
  const width = opts.width ?? 1920
  const height = opts.height ?? 1080
  const samples = opts.samples ?? 6
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) return []
  /**
   * 对照实验：把阴影模糊整个关掉（shadowBlur 恒为 0）再量一遍，看阴影占多少。
   * 改的是原型上的访问器，量完还原；只在自动化测速里用。
   */
  const restoreShadow: Array<() => void> = []
  if (opts.noShadow) {
    for (const proto of [CanvasRenderingContext2D.prototype, OffscreenCanvasRenderingContext2D.prototype]) {
      const desc = Object.getOwnPropertyDescriptor(proto, 'shadowBlur')
      if (!desc) continue
      Object.defineProperty(proto, 'shadowBlur', { configurable: true, get: () => 0, set: () => undefined })
      restoreShadow.push(() => Object.defineProperty(proto, 'shadowBlur', desc))
    }
  }
  const all = kind === 'motion' ? MOTION_ASSETS : STICKER_ASSETS
  const list = opts.ids ? all.filter((item) => opts.ids!.includes(item.id)) : all
  const out: Array<{ id: string; name: string; category: string; avgMs: number; maxMs: number }> = []
  for (const def of list) {
    const params = { __clipSec: 3 }
    const draw = (p: number): void => {
      ctx.setTransform(1, 0, 0, 1, 0, 0)
      ctx.clearRect(0, 0, width, height)
      if (kind === 'motion') drawMotionAsset(ctx, def.id, p, width, height, undefined, params, 1)
      else drawStickerAsset(ctx, def.id, p, width, height, params, 1)
      ctx.getImageData(0, 0, 1, 1)
    }
    // 先画一帧热身（字体、缓存的静态层），不计入
    draw(0.5)
    let total = 0
    let max = 0
    for (let i = 0; i < samples; i += 1) {
      const p = (i + 0.5) / samples
      const at = performance.now()
      draw(p)
      const ms = performance.now() - at
      total += ms
      if (ms > max) max = ms
    }
    out.push({ id: def.id, name: def.name, category: def.category, avgMs: Math.round((total / samples) * 100) / 100, maxMs: Math.round(max * 100) / 100 })
    // 让出主线程，免得整页卡死几秒
    await new Promise((resolve) => setTimeout(resolve, 0))
  }
  for (const restore of restoreShadow) restore()
  return out.sort((a, b) => b.avgMs - a.avgMs)
}

/**
 * 转场混合体检：每个转场用纯红 A、纯蓝 B 画在纯绿的「下层画面」上，读 t 处画面中心和四角的颜色。
 *
 * 一侧全屏不透明的交叉过渡里**不该出现任何绿色**（绿色 = 下层画面从两侧中间透了出来），
 * 中心点 R+B 应接近 255（亮度不掉）。返回每个转场的读数，测速台据此列出「漏底」的转场。
 */
function transitionBlendCheck(at = 0.5, size = 96): Array<{ id: string; name: string; center: number[]; leakMax: number; sumMin: number }> {
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = Math.round((size * 9) / 16)
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) return []
  const w = canvas.width
  const h = canvas.height
  const points: Array<[number, number]> = [
    [w / 2, h / 2],
    [w * 0.25, h * 0.5],
    [w * 0.75, h * 0.5],
    [w * 0.5, h * 0.25],
    [w * 0.5, h * 0.75]
  ]
  const out: Array<{ id: string; name: string; center: number[]; leakMax: number; sumMin: number }> = []
  const render = (id: string, bg: string): Uint8ClampedArray[] => {
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.globalAlpha = 1
    ctx.globalCompositeOperation = 'source-over'
    ctx.fillStyle = bg
    ctx.fillRect(0, 0, w, h)
    paintTransition(
      ctx,
      w,
      h,
      id,
      at,
      1,
      (layer) => {
        layer.fillStyle = 'rgb(255,0,0)'
        layer.fillRect(0, 0, w, h)
      },
      (layer) => {
        layer.fillStyle = 'rgb(0,0,255)'
        layer.fillRect(0, 0, w, h)
      }
    )
    return points.map(([x, y]) => ctx.getImageData(Math.round(x), Math.round(y), 1, 1).data)
  }
  for (const def of TRANSITION_ASSETS) {
    // 同一个转场分别画在绿底和黑底上：两次读数的差 = 底下的画面透出来了多少（转场自带的闪白、彩光不算）
    const onGreen = render(def.id, 'rgb(0,255,0)')
    const onBlack = render(def.id, 'rgb(0,0,0)')
    let leakMax = 0
    let sumMin = 255 * 3
    for (let i = 0; i < points.length; i += 1) {
      leakMax = Math.max(leakMax, onGreen[i][1] - onBlack[i][1])
      sumMin = Math.min(sumMin, onBlack[i][0] + onBlack[i][2])
    }
    const c = onBlack[0]
    out.push({ id: def.id, name: def.name, center: [c[0], c[1], c[2]], leakMax, sumMin })
  }
  return out
}

/**
 * 分层对照：同一段素材、同一个起点，依次跑
 * - raw：mediabunny 原生循环（samples + 立刻 close），解码吞吐的上限；
 * - long：我们的 LevelReader 一次前滚 480 帧；
 * - steps：LevelReader 分 30 次、每次前滚 16 帧（不查关键帧）；
 * - stepsKey：同上，但每次先查关键帧（和取帧池一样）；
 * - pool：整个 FrameSourcePool（和拖动时一样的调用）。
 * 每一层的「每解一帧 ms」对比，哪一层突然变慢就是哪一层的问题。
 */
async function benchReader(
  filePath: string,
  opts: { startSec?: number; width?: number; height?: number } = {}
): Promise<Record<string, unknown>> {
  const { ALL_FORMATS, Input, UrlSource, VideoSampleSink } = await import('mediabunny')
  const { FrameSourcePool, LevelReader, MediaHandle, levelFor, frameProbeSec } = await import('@kb/frame-source')
  const url = window.desktop.toMediaUrl(filePath)
  const want = { width: opts.width ?? 1920, height: opts.height ?? 1080 }
  const out: Record<string, unknown> = {}
  const startSec = opts.startSec ?? 12
  // raw
  {
    const input = new Input({ formats: ALL_FORMATS, source: new UrlSource(url) })
    const track = await input.getPrimaryVideoTrack()
    if (!track) return { error: '没有视频轨' }
    const sink = new VideoSampleSink(track)
    let n = 0
    let t1 = 0
    const t0 = performance.now()
    for await (const sample of sink.samples(startSec)) {
      sample.close()
      if (n === 0) t1 = performance.now()
      n += 1
      if (n > 480) break
    }
    out.raw = { 首帧ms: Math.round(t1 - t0), 每帧ms: Number(((performance.now() - t1) / (n - 1)).toFixed(2)) }
    input.dispose()
  }
  const handle = await MediaHandle.open(url)
  if (!handle) return { error: '打不开' }
  const level = levelFor({ width: handle.facts.width, height: handle.facts.height }, want)
  const start = Math.round(startSec * handle.facts.fps)
  const noop = (frame: { image: CanvasImageSource }): void => {
    ; (frame.image as ImageBitmap).close?.()
  }
  const run = async (label: string, body: (reader: InstanceType<typeof LevelReader>) => Promise<{ decoded: number; waitMs: number }>): Promise<void> => {
    const reader = new LevelReader(handle, level)
    await reader.pull(start, noop)
    const t0 = performance.now()
    const r = await body(reader)
    const ms = performance.now() - t0
    out[label] = { 总ms: Math.round(ms), 解码: r.decoded, 每帧ms: Number((ms / Math.max(1, r.decoded)).toFixed(2)), 等解码每帧ms: Number((r.waitMs / Math.max(1, r.decoded)).toFixed(2)) }
    await reader.dispose()
  }
  await run('long', async (reader) => {
    const { stats } = await reader.pull(start + 480, noop, { keyIndex: start })
    return { decoded: stats.decoded, waitMs: stats.waitMs }
  })
  await run('steps', async (reader) => {
    let decoded = 0
    let waitMs = 0
    for (let i = 1; i <= 30; i += 1) {
      const { stats } = await reader.pull(start + i * 16, noop)
      decoded += stats.decoded
      waitMs += stats.waitMs
    }
    return { decoded, waitMs }
  })
  await run('stepsKey', async (reader) => {
    let decoded = 0
    let waitMs = 0
    for (let i = 1; i <= 30; i += 1) {
      const keyIndex = await handle.keyIndexAtOrBefore(start + i * 16)
      const { stats } = await reader.pull(start + i * 16, noop, { keyIndex })
      decoded += stats.decoded
      waitMs += stats.waitMs
    }
    return { decoded, waitMs }
  })
  handle.dispose()
  {
    const pool = new FrameSourcePool(1024 * 1024 * 1024)
    await pool.frameAt(url, start, want, { gridFps: 30 })
    const t0 = performance.now()
    for (let i = 1; i <= 30; i += 1) await pool.frameAt(url, start + i * 16, want, { gridFps: 30 })
    const ms = performance.now() - t0
    const s = pool.stats()
    out.pool = { 总ms: Math.round(ms), 解码: s.decoded, 每帧ms: Number((ms / Math.max(1, s.decoded)).toFixed(2)), 等解码每帧ms: Number((s.decodeWaitMs / Math.max(1, s.decoded)).toFixed(2)) }
    await pool.dispose()
  }
  void frameProbeSec
  return out
}

/**
 * 取帧池顺序取帧基准：主线程空闲时，按「快扫」的步长一次取一帧（等上一帧回来再取下一帧）。
 * 和拖动时测到的每帧耗时对照，就能分清慢在池子本身还是慢在主线程被别的事情占着。
 */
async function benchPool(
  filePath: string,
  opts: { startSec?: number; step?: number; count?: number; width?: number; height?: number; gridFps?: number } = {}
): Promise<Record<string, unknown>> {
  const { FrameSourcePool } = await import('@kb/frame-source')
  const url = window.desktop.toMediaUrl(filePath)
  const pool = new FrameSourcePool(1024 * 1024 * 1024)
  const facts = await pool.facts(url)
  if (!facts) return { error: '打不开' }
  const want = { width: opts.width ?? 1920, height: opts.height ?? 1080 }
  const start = Math.round((opts.startSec ?? 12) * facts.fps)
  const step = opts.step ?? 16
  const count = opts.count ?? 30
  const times: number[] = []
  const traces: Array<Record<string, unknown>> = []
  pool.setTrace((entry) => traces.push(entry))
  // 先落到起点（这一次是 seek，不计入）
  await pool.frameAt(url, start, want, { gridFps: opts.gridFps ?? 30 })
  for (let i = 1; i <= count; i += 1) {
    const t0 = performance.now()
    await pool.frameAt(url, start + i * step, want, { gridFps: opts.gridFps ?? 30 })
    times.push(performance.now() - t0)
  }
  const s = pool.stats()
  await pool.dispose()
  const sorted = [...times].sort((a, b) => a - b)
  return {
    fps: Number(facts.fps.toFixed(2)),
    step,
    每次ms均: Number((times.reduce((a, b) => a + b, 0) / times.length).toFixed(1)),
    每次ms中位: Number(sorted[Math.floor(sorted.length / 2)].toFixed(1)),
    每次ms最大: Number(sorted[sorted.length - 1].toFixed(1)),
    每解一帧ms: Number((s.decodeWaitMs / Math.max(1, s.decoded)).toFixed(2)),
    解码: s.decoded,
    转换: s.converted,
    seek: s.seeks,
    跟踪: traces.slice(0, 6)
  }
}

/**
 * 正确性对照：新取帧管线（FrameSourcePool）给出的第 N 帧 vs mediabunny CanvasSink 直接取的同一帧，
 * 逐像素比平均差（0~255）。顺带验证「往回拖整组缓存」「前滚只转换目标帧」之后拿到的仍是同一帧。
 *
 * 取帧顺序刻意打乱：先往后跳、再往回一帧一帧退（走整组缓存那条路）、再顺序前滚。
 */
async function compareFrames(
  filePath: string,
  seconds: number[],
  want: { width: number; height: number }
): Promise<Array<{ t: number; index: number; diff: number; size: string }>> {
  const { ALL_FORMATS, CanvasSink, Input, UrlSource } = await import('mediabunny')
  const { FrameSourcePool, levelFor, indexOfTimestamp, frameProbeSec } = await import('@kb/frame-source')
  const url = window.desktop.toMediaUrl(filePath)
  const pool = new FrameSourcePool(512 * 1024 * 1024)
  const facts = await pool.facts(url)
  if (!facts) return []
  const level = levelFor({ width: facts.width, height: facts.height }, want)
  const input = new Input({ formats: ALL_FORMATS, source: new UrlSource(url) })
  const track = await input.getPrimaryVideoTrack()
  if (!track) return []
  const sink = new CanvasSink(track, { width: level.width, height: level.height, fit: 'fill', alpha: true })
  const a = document.createElement('canvas')
  const b = document.createElement('canvas')
  for (const canvas of [a, b]) {
    canvas.width = level.width
    canvas.height = level.height
  }
  const actx = a.getContext('2d', { willReadFrequently: true })!
  const bctx = b.getContext('2d', { willReadFrequently: true })!
  const out: Array<{ t: number; index: number; diff: number; size: string }> = []
  for (const t of seconds) {
    const frame = await pool.frameAtTime(url, t, want, { gridFps: 30 })
    const index = indexOfTimestamp(t, facts.fps)
    const ref = await sink.getCanvas(frameProbeSec(index, facts.fps))
    if (!frame || !ref) {
      out.push({ t, index, diff: -1, size: '-' })
      continue
    }
    actx.clearRect(0, 0, a.width, a.height)
    bctx.clearRect(0, 0, b.width, b.height)
    actx.drawImage(frame.image, 0, 0, a.width, a.height)
    bctx.drawImage(ref.canvas, 0, 0, b.width, b.height)
    const pa = actx.getImageData(0, 0, a.width, a.height).data
    const pb = bctx.getImageData(0, 0, b.width, b.height).data
    let sum = 0
    let n = 0
    // 抽样比（每 7 个像素取一个），够判断是不是同一帧
    for (let i = 0; i < pa.length; i += 28) {
      sum += Math.abs(pa[i] - pb[i]) + Math.abs(pa[i + 1] - pb[i + 1]) + Math.abs(pa[i + 2] - pb[i + 2])
      n += 3
    }
    out.push({ t, index, diff: Number((sum / Math.max(1, n)).toFixed(3)), size: `${frame.width}x${frame.height}` })
  }
  input.dispose()
  await pool.dispose()
  return out
}

/**
 * 解码 / 转换基准：同一段素材用几种方式各跑一遍，回答「瓶颈在解码还是在转换」。
 *
 * - decode：只解码，拿到帧立刻 close（顺序前滚能有多快的上限）
 * - drawBitmap：画到池化画布再 createImageBitmap（取帧层现在的做法，不含 mipmap）
 * - frameBitmap：VideoFrame 直接 createImageBitmap 并缩放（少一次画布中转）
 * - canvasSink：mediabunny 的 CanvasSink + createImageBitmap（改造前的原样）
 * - seek：随机跳 8 个位置，每次从「开始迭代」到「拿到第一帧」的耗时
 */
async function benchDecode(
  filePath: string,
  opts: { frames?: number; startSec?: number; width?: number; height?: number } = {}
): Promise<Record<string, unknown>> {
  const { ALL_FORMATS, CanvasSink, Input, UrlSource, VideoSampleSink } = await import('mediabunny')
  const frames = Math.max(10, opts.frames ?? 90)
  const start = Math.max(0, opts.startSec ?? 10)
  const input = new Input({ formats: ALL_FORMATS, source: new UrlSource(window.desktop.toMediaUrl(filePath)) })
  const track = await input.getPrimaryVideoTrack()
  if (!track) {
    input.dispose()
    return { error: '没有视频轨' }
  }
  const srcW = await track.getDisplayWidth()
  const srcH = await track.getDisplayHeight()
  const width = Math.max(2, (opts.width ?? srcW) & ~1)
  const height = Math.max(2, (opts.height ?? srcH) & ~1)
  const out: Record<string, unknown> = {
    codec: await track.getCodec(),
    source: `${srcW}x${srcH}`,
    target: `${width}x${height}`,
    frames
  }
  const run = async (label: string, body: (sample: VideoSample) => Promise<void>): Promise<void> => {
    const sink = new VideoSampleSink(track)
    const t0 = performance.now()
    let n = 0
    let firstMs = 0
    for await (const sample of sink.samples(start)) {
      if (!n) firstMs = performance.now() - t0
      await body(sample)
      n += 1
      if (n >= frames) break
    }
    const ms = performance.now() - t0
    out[label] = { 首帧ms: Math.round(firstMs), 每帧ms: Number(((ms - firstMs) / Math.max(1, n - 1)).toFixed(2)), 帧每秒: Math.round(((n - 1) * 1000) / Math.max(1, ms - firstMs)) }
  }
  await run('decode', async (sample) => {
    sample.close()
  })
  const pool = [document.createElement('canvas'), document.createElement('canvas')]
  for (const canvas of pool) {
    canvas.width = width
    canvas.height = height
  }
  let flip = 0
  const bitmaps: ImageBitmap[] = []
  const keep = (bitmap: ImageBitmap): void => {
    bitmaps.push(bitmap)
    if (bitmaps.length > 8) bitmaps.shift()?.close()
  }
  await run('drawBitmap', async (sample) => {
    const canvas = pool[(flip = 1 - flip)]
    const ctx = canvas.getContext('2d', { alpha: true })
    if (ctx) sample.drawWithFit(ctx, { fit: 'fill' })
    sample.close()
    keep(await createImageBitmap(canvas))
  })
  await run('frameBitmap', async (sample) => {
    const frame = sample.toVideoFrame()
    try {
      keep(await createImageBitmap(frame, { resizeWidth: width, resizeHeight: height, resizeQuality: 'medium' }))
    } finally {
      frame.close()
      sample.close()
    }
  })
  {
    const sink = new CanvasSink(track, { width, height, fit: 'fill', poolSize: 2, alpha: true })
    const t0 = performance.now()
    let n = 0
    let firstMs = 0
    for await (const wrapped of sink.canvases(start)) {
      if (!n) firstMs = performance.now() - t0
      keep(await createImageBitmap(wrapped.canvas))
      n += 1
      if (n >= frames) break
    }
    const ms = performance.now() - t0
    out.canvasSink = { 首帧ms: Math.round(firstMs), 每帧ms: Number(((ms - firstMs) / Math.max(1, n - 1)).toFixed(2)), 帧每秒: Math.round(((n - 1) * 1000) / Math.max(1, ms - firstMs)) }
  }
  const duration = await track.computeDuration()
  const seeks: number[] = []
  for (let i = 0; i < 8; i += 1) {
    const at = ((i * 0.37 + 0.11) % 1) * Math.max(1, duration - 2)
    const sink = new VideoSampleSink(track)
    const t0 = performance.now()
    for await (const sample of sink.samples(at)) {
      sample.close()
      break
    }
    seeks.push(Math.round(performance.now() - t0))
  }
  out.seek = { 每次ms: seeks, 均ms: Math.round(seeks.reduce((s, v) => s + v, 0) / seeks.length) }
  for (const bitmap of bitmaps) bitmap.close()
  input.dispose()
  return out
}
